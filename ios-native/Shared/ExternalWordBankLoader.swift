import Foundation

public enum ExternalWordBankLoader {
    public enum LoaderError: LocalizedError {
        case invalidURL
        case badResponse
        case emptyBank(String)

        public var errorDescription: String? {
            switch self {
            case .invalidURL:
                return "請輸入有效的單字庫 JSON 或 CSV 網址"
            case .badResponse:
                return "無法讀取外部單字庫，請確認網址與網路連線"
            case .emptyBank(let detail):
                return detail
            }
        }
    }

    public static func parseData(
        _ data: Data,
        fallbackName: String = "外部單字庫"
    ) throws -> (name: String, items: [DailyBankItem]) {
        guard let rawText = String(data: data, encoding: .utf8) else {
            throw LoaderError.emptyBank("無法以 UTF-8 解析單字庫內容")
        }

        let trimmed = rawText.replacingOccurrences(of: "\u{FEFF}", with: "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            throw LoaderError.emptyBank("單字庫內容為空")
        }

        var resolvedName = fallbackName
        var parsedItems: [DailyBankItem] = []

        if trimmed.hasPrefix("{") || trimmed.hasPrefix("[") {
            let cleanData = Data(trimmed.utf8)
            let decoder = JSONDecoder()

            if let env = try? decoder.decode(ExternalWordBankEnvelope.self, from: cleanData) {
                if let n = env.name?.trimmingCharacters(in: .whitespacesAndNewlines), !n.isEmpty {
                    resolvedName = n
                }
                parsedItems = env.items
            } else if let list = try? decoder.decode([DailyBankItem].self, from: cleanData) {
                parsedItems = list
            } else if let backup = try? decoder.decode(BackupEnvelope.self, from: cleanData) {
                parsedItems = backup.cards.map {
                    DailyBankItem(
                        id: $0.id,
                        language: $0.language,
                        word: $0.word,
                        meaningZh: $0.meaningZh,
                        pos: $0.pos,
                        example: $0.example,
                        exampleZh: $0.exampleZh,
                        article: $0.article,
                        gender: $0.gender,
                        reading: $0.reading,
                        furigana: $0.furigana,
                        phonetic: $0.phonetic
                    )
                }
            } else {
                throw LoaderError.emptyBank("JSON 格式無效，需為單字陣列或包含 items / cards 欄位")
            }
        } else {
            parsedItems = parseCSV(trimmed)
        }

        var seenKeys: Set<String> = []
        var deduped: [DailyBankItem] = []
        for (idx, item) in parsedItems.enumerated() {
            let word = item.word.trimmingCharacters(in: .whitespacesAndNewlines)
            let meaningZh = item.meaningZh.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !word.isEmpty, !meaningZh.isEmpty else { continue }

            let key = "\(item.language.rawValue):\(word.lowercased())"
            guard !seenKeys.contains(key) else { continue }
            seenKeys.insert(key)

            let cleanId = item.id.trimmingCharacters(in: .whitespacesAndNewlines)
            let finalId = cleanId.isEmpty ? "ext-\(item.language.rawValue)-\(idx + 1)" : cleanId
            deduped.append(
                DailyBankItem(
                    id: finalId,
                    language: item.language,
                    word: word,
                    meaningZh: meaningZh,
                    pos: item.pos.trimmingCharacters(in: .whitespacesAndNewlines),
                    example: item.example.trimmingCharacters(in: .whitespacesAndNewlines),
                    exampleZh: item.exampleZh.trimmingCharacters(in: .whitespacesAndNewlines),
                    article: item.article?.trimmingCharacters(in: .whitespacesAndNewlines),
                    gender: item.gender,
                    reading: item.reading?.trimmingCharacters(in: .whitespacesAndNewlines),
                    furigana: item.furigana?.trimmingCharacters(in: .whitespacesAndNewlines),
                    phonetic: item.phonetic?.trimmingCharacters(in: .whitespacesAndNewlines),
                    difficulty: (item.difficulty.map { (1...3).contains($0) ? $0 : 2 }),
                    topic: item.topic?.trimmingCharacters(in: .whitespacesAndNewlines)
                )
            )
        }

        guard !deduped.isEmpty else {
            throw LoaderError.emptyBank("單字庫中沒有有效的單字資料")
        }
        return (resolvedName, deduped)
    }

    public static func fetchRemote(urlString: String) async throws -> (name: String, items: [DailyBankItem]) {
        let trimmed = urlString.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: trimmed),
              let scheme = url.scheme?.lowercased(),
              scheme == "https" || scheme == "http" else {
            throw LoaderError.invalidURL
        }

        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        request.setValue("application/json,text/csv,text/plain", forHTTPHeaderField: "Accept")
        let (data, response) = try await URLSession.shared.data(for: request)
        if let http = response as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
            throw LoaderError.badResponse
        }
        return try parseData(data)
    }

    public static func mergePools(
        existing: [DailyBankItem],
        incoming: [DailyBankItem],
        replace: Bool
    ) -> [DailyBankItem] {
        if replace { return incoming }
        var map: [String: DailyBankItem] = [:]
        var orderedKeys: [String] = []
        for item in existing {
            let key = "\(item.language.rawValue):\(item.word.trimmingCharacters(in: .whitespacesAndNewlines).lowercased())"
            if map[key] == nil { orderedKeys.append(key) }
            map[key] = item
        }
        for item in incoming {
            let key = "\(item.language.rawValue):\(item.word.trimmingCharacters(in: .whitespacesAndNewlines).lowercased())"
            if map[key] == nil { orderedKeys.append(key) }
            map[key] = item
        }
        return orderedKeys.compactMap { map[$0] }
    }

    // MARK: - RFC-4180 CSV Parsing
    private static func parseCSVRows(_ text: String) -> [[String]] {
        var rows: [[String]] = []
        var row: [String] = []
        var field = ""
        var inQuotes = false
        let chars = Array(text)
        var i = 0

        while i < chars.count {
            let ch = chars[i]
            if inQuotes {
                if ch == "\"" {
                    if i + 1 < chars.count && chars[i + 1] == "\"" {
                        field.append("\"")
                        i += 1
                    } else {
                        inQuotes = false
                    }
                } else {
                    field.append(ch)
                }
            } else if ch == "\"" {
                inQuotes = true
            } else if ch == "," {
                row.append(field)
                field = ""
            } else if ch == "\r" {
                if i + 1 < chars.count && chars[i + 1] == "\n" {
                    i += 1
                }
                row.append(field)
                rows.append(row)
                row = []
                field = ""
            } else if ch == "\n" {
                row.append(field)
                rows.append(row)
                row = []
                field = ""
            } else {
                field.append(ch)
            }
            i += 1
        }

        if !field.isEmpty || !row.isEmpty {
            row.append(field)
            rows.append(row)
        }

        return rows.filter { $0.contains { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty } }
    }

    private static func parseCSV(_ text: String) -> [DailyBankItem] {
        let rows = parseCSVRows(text)
        guard rows.count >= 2 else { return [] }
        let headers = rows[0].map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }

        var items: [DailyBankItem] = []
        for (idx, cells) in rows.dropFirst().enumerated() {
            var dict: [String: String] = [:]
            for (colIdx, header) in headers.enumerated() {
                dict[header] = colIdx < cells.count ? cells[colIdx] : ""
            }
            guard let langRaw = dict["language"]?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(),
                  let lang = Language(rawValue: langRaw),
                  let word = dict["word"]?.trimmingCharacters(in: .whitespacesAndNewlines), !word.isEmpty,
                  let meaningZh = dict["meaningZh"]?.trimmingCharacters(in: .whitespacesAndNewlines), !meaningZh.isEmpty else {
                continue
            }

            let genderRaw = dict["gender"]?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() ?? ""
            let gender = FrenchGender(rawValue: genderRaw)
            let opt = { (k: String) -> String? in
                let v = dict[k]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                return v.isEmpty ? nil : v
            }

            let diffRaw = Int(dict["difficulty"]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "")
            let validDifficulty = diffRaw.flatMap { (1...3).contains($0) ? $0 : nil }

            items.append(
                DailyBankItem(
                    id: opt("id") ?? "ext-\(lang.rawValue)-\(idx + 1)",
                    language: lang,
                    word: word,
                    meaningZh: meaningZh,
                    pos: dict["pos"]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "",
                    example: dict["example"]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "",
                    exampleZh: dict["exampleZh"]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "",
                    article: opt("article"),
                    gender: gender,
                    reading: opt("reading"),
                    furigana: opt("furigana"),
                    phonetic: opt("phonetic"),
                    difficulty: validDifficulty,
                    topic: opt("topic")
                )
            )
        }
        return items
    }
}
