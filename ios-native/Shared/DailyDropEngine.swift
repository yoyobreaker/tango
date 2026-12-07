import Foundation

public enum DailyDropEngine {
    public static func getLocalDateKey(date: Date = Date(), calendar: Calendar = .current) -> String {
        let comps = calendar.dateComponents([.year, .month, .day], from: date)
        let year = comps.year ?? 2026
        let month = String(format: "%02d", comps.month ?? 1)
        let day = String(format: "%02d", comps.day ?? 1)
        return "\(year)-\(month)-\(day)"
    }

    private static func wordKey(language: Language, word: String) -> String {
        "\(language.rawValue):\(word.trimmingCharacters(in: .whitespacesAndNewlines).lowercased())"
    }

    public static func remainingBankItems(
        cards: [VocabCard],
        deliveredIds: [String],
        bank: [DailyBankItem]
    ) -> [DailyBankItem] {
        let deliveredSet = Set(deliveredIds)
        let existingKeys = Set(cards.map { wordKey(language: $0.language, word: $0.word) })

        return bank.filter { item in
            !deliveredSet.contains(item.id) &&
            !existingKeys.contains(wordKey(language: item.language, word: item.word))
        }
    }

    public static func remainingBankCounts(
        cards: [VocabCard],
        deliveredIds: [String],
        bank: [DailyBankItem]
    ) -> [Language: Int] {
        let remaining = remainingBankItems(cards: cards, deliveredIds: deliveredIds, bank: bank)
        var counts: [Language: Int] = [.fr: 0, .ja: 0, .en: 0]
        for item in remaining {
            counts[item.language, default: 0] += 1
        }
        return counts
    }

    public static func bankTotalsByLang(bank: [DailyBankItem]) -> [Language: Int] {
        var totals: [Language: Int] = [.fr: 0, .ja: 0, .en: 0]
        for item in bank {
            totals[item.language, default: 0] += 1
        }
        return totals
    }

    public static func pullDailyWords(
        cards: [VocabCard],
        deliveredIds: [String],
        bank: [DailyBankItem],
        countPerLang: Int,
        targetLanguages: [Language] = [.fr, .ja, .en],
        nowMs: Double = Date().timeIntervalSince1970 * 1000
    ) -> (addedCards: [VocabCard], addedIds: [String], countsByLang: [Language: Int]) {
        let remaining = remainingBankItems(cards: cards, deliveredIds: deliveredIds, bank: bank)
        var addedCards: [VocabCard] = []
        var addedIds: [String] = []
        var countsByLang: [Language: Int] = [.fr: 0, .ja: 0, .en: 0]

        var offset: Double = 0
        for lang in targetLanguages {
            let langPool = remaining.filter { $0.language == lang }.shuffled()
            let picks = langPool.prefix(max(0, countPerLang))
            for item in picks {
                addedIds.append(item.id)
                countsByLang[lang, default: 0] += 1
                addedCards.append(
                    VocabCard(
                        id: item.id,
                        language: item.language,
                        word: item.word,
                        meaningZh: item.meaningZh,
                        pos: item.pos,
                        example: item.example,
                        exampleZh: item.exampleZh,
                        article: item.article,
                        gender: item.gender,
                        reading: item.reading,
                        furigana: item.furigana,
                        phonetic: item.phonetic,
                        srs: SRSData(dueAt: 0),
                        createdAt: nowMs + offset,
                        updatedAt: nowMs + offset
                    )
                )
                offset += 1
            }
        }

        return (addedCards, addedIds, countsByLang)
    }

    /// Preview upcoming words for dayOffset (0 = next drop, 1 = day after, etc.)
    /// so local iOS notifications can show real FR/JA/EN words for the next 7 mornings.
    public static func previewUpcomingDailyBatch(
        cards: [VocabCard],
        deliveredIds: [String],
        bank: [DailyBankItem],
        countPerLang: Int,
        dayOffset: Int
    ) -> [DailyBankItem] {
        let remaining = remainingBankItems(cards: cards, deliveredIds: deliveredIds, bank: bank)
        let startIndex = max(0, dayOffset) * max(1, countPerLang)
        var picks: [DailyBankItem] = []

        for lang in [Language.fr, .ja, .en] {
            let langPool = remaining.filter { $0.language == lang }
            if startIndex < langPool.count {
                let end = min(langPool.count, startIndex + countPerLang)
                picks.append(contentsOf: langPool[startIndex..<end])
            }
        }
        return picks
    }

    public static func incrementDailyLog(
        _ logs: [String: DailyLanguageLog],
        language: Language,
        date: Date = Date()
    ) -> [String: DailyLanguageLog] {
        let key = getLocalDateKey(date: date)
        var next = logs
        var entry = next[key] ?? DailyLanguageLog()
        entry.total += 1
        switch language {
        case .en: entry.en += 1
        case .ja: entry.ja += 1
        case .fr: entry.fr += 1
        }
        next[key] = entry
        return next
    }

    public static func calculateStreakDays(
        _ logs: [String: DailyLanguageLog],
        today: Date = Date(),
        calendar: Calendar = .current
    ) -> Int {
        var streak = 0
        var cursor = calendar.startOfDay(for: today)
        let todayKey = getLocalDateKey(date: cursor, calendar: calendar)
        if (logs[todayKey]?.total ?? 0) == 0 {
            cursor = calendar.date(byAdding: .day, value: -1, to: cursor) ?? cursor
        }

        while true {
            let key = getLocalDateKey(date: cursor, calendar: calendar)
            if (logs[key]?.total ?? 0) > 0 {
                streak += 1
                cursor = calendar.date(byAdding: .day, value: -1, to: cursor) ?? cursor
            } else {
                break
            }
        }
        return streak
    }
}
