import Foundation

public struct BackupEnvelope: Codable, Sendable {
    public var exportedAt: String
    public var app: String
    public var count: Int
    public var cards: [VocabCard]

    public init(cards: [VocabCard]) {
        self.exportedAt = ISO8601DateFormatter().string(from: Date())
        self.app = "trilingo-se3-ios"
        self.count = cards.count
        self.cards = cards
    }
}

public final class SharedStorage: @unchecked Sendable {
    public static let shared = SharedStorage()

    private let lock = NSLock()
    private let stateURLOverride: URL?
    private let wordBankURLOverride: URL?
    private let externalPoolURLOverride: URL?
    private var cachedWordBank: WordBankBundle?

    public init(
        stateFileURL: URL? = nil,
        wordBankFileURL: URL? = nil,
        externalPoolFileURL: URL? = nil
    ) {
        self.stateURLOverride = stateFileURL
        self.wordBankURLOverride = wordBankFileURL
        self.externalPoolURLOverride = externalPoolFileURL
    }

    private func resolveContainerFileURL(filename: String, override: URL?) -> URL {
        if let override {
            return override
        }
        if let groupURL = FileManager.default.containerURL(
            forSecurityApplicationGroupIdentifier: AppConfig.appGroupID
        ) {
            return groupURL.appendingPathComponent(filename)
        }
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        return docs.appendingPathComponent(filename)
    }

    private func resolveStateFileURL() -> URL {
        resolveContainerFileURL(filename: AppConfig.stateFilename, override: stateURLOverride)
    }

    private func resolveExternalPoolFileURL() -> URL {
        resolveContainerFileURL(filename: AppConfig.externalPoolFilename, override: externalPoolURLOverride)
    }

    public func loadWordBank() -> WordBankBundle {
        lock.lock()
        defer { lock.unlock() }

        if let cached = cachedWordBank {
            return cached
        }

        let candidateURL: URL? = wordBankURLOverride
            ?? Bundle.main.url(forResource: "TrilingoWordBank", withExtension: "json")
            ?? Bundle(for: SharedStorage.self).url(forResource: "TrilingoWordBank", withExtension: "json")

        if let url = candidateURL,
           let data = try? Data(contentsOf: url),
           let decoded = try? JSONDecoder().decode(WordBankBundle.self, from: data) {
            cachedWordBank = decoded
            return decoded
        }

        let empty = WordBankBundle(version: 1, seedCards: [], dailyBank: [])
        cachedWordBank = empty
        return empty
    }

    public func loadExternalPool() -> [DailyBankItem] {
        lock.lock()
        let fileURL = resolveExternalPoolFileURL()
        lock.unlock()

        if let data = try? Data(contentsOf: fileURL),
           let items = try? JSONDecoder().decode([DailyBankItem].self, from: data) {
            return items
        }
        return []
    }

    public func saveExternalPool(_ items: [DailyBankItem]) {
        lock.lock()
        let fileURL = resolveExternalPoolFileURL()
        lock.unlock()

        do {
            let parent = fileURL.deletingLastPathComponent()
            if !FileManager.default.fileExists(atPath: parent.path) {
                try FileManager.default.createDirectory(at: parent, withIntermediateDirectories: true)
            }
            let data = try JSONEncoder().encode(items)
            try data.write(to: fileURL, options: [.atomic])
        } catch {
            // Keep app resilient if container write fails
        }
    }

    public func makeInitialState() -> PersistedState {
        let bank = loadWordBank()
        return PersistedState(
            version: 4,
            cards: bank.seedCards,
            settings: AppSettings(),
            dailyLogs: [:],
            dailyDrop: DailyDropState(),
            recentOutcomes: [:]
        )
    }

    private func migrateToCurrentVersion(_ state: PersistedState) -> PersistedState {
        var nextCards = state.cards
        var nextDeliveredIds = state.dailyDrop.deliveredIds

        if state.version < 2 {
            let legacyEnSeedIds: Set<String> = [
                "en-resilient",
                "en-ephemeral",
                "en-articulate",
                "en-momentum",
                "en-nuance",
            ]

            let pool = loadExternalPool()
            let currentEnBankIds = Set(pool.filter { $0.language == .en }.map(\.id))

            func isLegacyEnBankId(_ id: String) -> Bool {
                id.hasPrefix("bank-en-") && !currentEnBankIds.contains(id)
            }

            let replacedBankCount = nextCards.filter { isLegacyEnBankId($0.id) }.count

            nextCards = nextCards.filter { card in
                !legacyEnSeedIds.contains(card.id) && !isLegacyEnBankId(card.id)
            }
            nextDeliveredIds = nextDeliveredIds.filter { !isLegacyEnBankId($0) }

            let existingEnWords = Set(
                nextCards
                    .filter { $0.language == .en }
                    .map { $0.word.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
            )

            let bank = loadWordBank()
            let newEnSeeds = bank.seedCards.filter {
                $0.language == .en && !existingEnWords.contains($0.word.trimmingCharacters(in: .whitespacesAndNewlines).lowercased())
            }
            if !newEnSeeds.isEmpty {
                nextCards.append(contentsOf: newEnSeeds)
            }

            if replacedBankCount > 0 && !pool.isEmpty {
                let pulled = DailyDropEngine.pullDailyWords(
                    cards: nextCards,
                    deliveredIds: nextDeliveredIds,
                    bank: pool,
                    countPerLang: replacedBankCount,
                    targetLanguages: [.en]
                )
                if !pulled.addedCards.isEmpty {
                    nextCards.append(contentsOf: pulled.addedCards)
                    nextDeliveredIds.append(contentsOf: pulled.addedIds)
                }
            }
        }

        var next = state
        next.version = 4
        next.cards = nextCards
        next.dailyDrop.deliveredIds = nextDeliveredIds
        return next
    }

    public func loadState() -> PersistedState {
        lock.lock()
        let fileURL = resolveStateFileURL()
        lock.unlock()

        if let data = try? Data(contentsOf: fileURL),
           let decoded = try? JSONDecoder().decode(PersistedState.self, from: data) {
            if decoded.version < 4 {
                let migrated = migrateToCurrentVersion(decoded)
                saveState(migrated)
                return migrated
            }
            return decoded
        }
        return makeInitialState()
    }

    public func saveState(_ state: PersistedState) {
        lock.lock()
        let fileURL = resolveStateFileURL()
        lock.unlock()

        do {
            let parent = fileURL.deletingLastPathComponent()
            if !FileManager.default.fileExists(atPath: parent.path) {
                try FileManager.default.createDirectory(at: parent, withIntermediateDirectories: true)
            }
            let encoder = JSONEncoder()
            encoder.outputFormatting = [.prettyPrinted]
            let data = try encoder.encode(state)
            try data.write(to: fileURL, options: [.atomic])
        } catch {
            // Keep app resilient if container write fails
        }
    }

    /// Loads persisted state and, at or after 08:00 AM local time (or when forced),
    /// immediately delivers today's daily words and packs all due quiz words into MorningQuizPack.
    public func loadAndPackMorningQuizIfNeeded(
        date: Date = Date(),
        force: Bool = false,
        calendar: Calendar = .current
    ) -> (state: PersistedState, newlyPacked: MorningQuizPack?, droppedCounts: [Language: Int]?) {
        var state = loadState()
        let todayKey = DailyDropEngine.getLocalDateKey(date: date, calendar: calendar)
        let hour = calendar.component(.hour, from: date)

        guard force || (hour >= 8 && state.morningQuizPack?.packDate != todayKey) else {
            return (state, nil, nil)
        }

        let nowMs = date.timeIntervalSince1970 * 1000
        var newlyDroppedIds: [String] = []
        var droppedCounts: [Language: Int]? = nil

        if state.settings.autoDailyDrop && state.dailyDrop.lastDropDate != todayKey {
            let pool = loadExternalPool()
            if !pool.isEmpty {
                let result = DailyDropEngine.pullDailyWords(
                    cards: state.cards,
                    deliveredIds: state.dailyDrop.deliveredIds,
                    bank: pool,
                    countPerLang: state.settings.dailyNewPerLang,
                    nowMs: nowMs,
                    recentOutcomes: state.recentOutcomes
                )
                if !result.addedCards.isEmpty {
                    state.cards.append(contentsOf: result.addedCards)
                    state.dailyDrop.deliveredIds.append(contentsOf: result.addedIds)
                    newlyDroppedIds = result.addedIds
                    droppedCounts = result.countsByLang
                }
                state.dailyDrop.lastDropDate = todayKey
            }
        } else if state.morningQuizPack?.packDate == todayKey {
            newlyDroppedIds = state.morningQuizPack?.newCardIds ?? []
        }

        let eightAMMs = SRSEngine.morningEightAMMs(daysOffset: 0, nowMs: nowMs, calendar: calendar)
        let newSet = Set(newlyDroppedIds)
        let dueCards = state.cards
            .filter { $0.srs.dueAt <= eightAMMs || newSet.contains($0.id) }
            .sorted { a, b in
                let aNew = newSet.contains(a.id) ? 0 : 1
                let bNew = newSet.contains(b.id) ? 0 : 1
                if aNew != bNew { return aNew < bNew }
                return a.srs.dueAt < b.srs.dueAt
            }

        var seen = Set<String>()
        var cardIds: [String] = []
        var finalNewIds: [String] = []
        var reviewCardIds: [String] = []

        for card in dueCards where !seen.contains(card.id) {
            seen.insert(card.id)
            cardIds.append(card.id)
            if newSet.contains(card.id) {
                finalNewIds.append(card.id)
            } else {
                reviewCardIds.append(card.id)
            }
        }

        let pack = MorningQuizPack(
            packDate: todayKey,
            packedAt: nowMs,
            cardIds: cardIds,
            newCardIds: finalNewIds,
            reviewCardIds: reviewCardIds,
            completedIds: []
        )
        state.morningQuizPack = pack
        saveState(state)

        return (state, pack, droppedCounts)
    }

    /// Loads persisted state and automatically triggers 08:00 AM daily drop + quiz packing when due.
    public func loadAndAutoDropIfNeeded(
        date: Date = Date()
    ) -> (state: PersistedState, droppedCounts: [Language: Int]?) {
        let res = loadAndPackMorningQuizIfNeeded(date: date, force: false)
        return (res.state, res.droppedCounts)
    }

    public func formatQuizPackMarkdown(pack: MorningQuizPack, cards: [VocabCard]) -> String {
        let cardMap = Dictionary(uniqueKeysWithValues: cards.map { ($0.id, $0) })
        let packed = pack.cardIds.compactMap { cardMap[$0] }
        let newSet = Set(pack.newCardIds)

        var lines: [String] = [
            "# 每日 08:00 三語小考卷 (\(pack.packDate))",
            "",
            "- 打包題數：共 \(packed.count) 題（複習 \(pack.reviewCardIds.count) 題 + 新字 \(pack.newCardIds.count) 題）",
            "",
            "## 一、測驗題目",
            ""
        ]

        for lang in [Language.fr, .ja, .en] {
            let group = packed.filter { $0.language == lang }
            if group.isEmpty { continue }
            lines.append("### \(lang.displayName)")
            for (idx, card) in group.enumerated() {
                let tag = newSet.contains(card.id) ? "[新字]" : "[複習]"
                lines.append("\(idx + 1). \(tag) **\(card.primaryDisplayLine)** — ____________")
            }
            lines.append("")
        }

        lines.append("## 二、解答與例句")
        lines.append("")
        for lang in [Language.fr, .ja, .en] {
            let group = packed.filter { $0.language == lang }
            if group.isEmpty { continue }
            lines.append("### \(lang.displayName)")
            for (idx, card) in group.enumerated() {
                lines.append("\(idx + 1). **\(card.primaryDisplayLine)** [\(card.pos)]：**\(card.meaningZh)**")
                if !card.example.isEmpty {
                    lines.append("   - 例句：\(card.example)")
                }
            }
            lines.append("")
        }

        return lines.joined(separator: "\n")
    }

    public func exportJSONData(cards: [VocabCard]) throws -> Data {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return try encoder.encode(BackupEnvelope(cards: cards))
    }

    /// Supports both native `{ cards: [...] }` backup envelopes (same as Web PWA) and raw `[VocabCard]` arrays.
    public func parseImportedJSON(data: Data) throws -> [VocabCard] {
        let decoder = JSONDecoder()
        if let envelope = try? decoder.decode(BackupEnvelope.self, from: data) {
            return envelope.cards
        }
        if let cards = try? decoder.decode([VocabCard].self, from: data) {
            return cards
        }
        let state = try decoder.decode(PersistedState.self, from: data)
        return state.cards
    }
}
