import Foundation

public struct AdaptiveProfile: Sendable {
    public let mode: AdaptiveMode
    public let labelZh: String
    public let descriptionZh: String
    public let sampleCount: Int
    public let recentAccuracy: Double
    public let difficultyWeights: [Int: Double]
}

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

    public static func computeAdaptiveProfile(outcomes: [RecentAnswerRecord]) -> AdaptiveProfile {
        let window = Array(outcomes.suffix(20))
        let sampleCount = window.count
        let recentAccuracy = sampleCount > 0
            ? window.reduce(0.0) { $0 + $1.score } / Double(sampleCount)
            : 0.75

        if sampleCount >= 5 && recentAccuracy >= 0.80 {
            return AdaptiveProfile(
                mode: .expand,
                labelZh: "廣度拓展",
                descriptionZh: "近期表現穩定，優先跨主題拓展進階廣度字",
                sampleCount: sampleCount,
                recentAccuracy: recentAccuracy,
                difficultyWeights: [1: 0.15, 2: 0.40, 3: 0.45]
            )
        }

        if sampleCount >= 5 && recentAccuracy < 0.60 {
            return AdaptiveProfile(
                mode: .consolidate,
                labelZh: "基礎鞏固",
                descriptionZh: "近期答錯偏多，自動調降難度並補強核心高頻字",
                sampleCount: sampleCount,
                recentAccuracy: recentAccuracy,
                difficultyWeights: [1: 0.65, 2: 0.30, 3: 0.05]
            )
        }

        return AdaptiveProfile(
            mode: .balanced,
            labelZh: "均衡擴充",
            descriptionZh: "穩步累積高頻詞彙並分散不同生活主題",
            sampleCount: sampleCount,
            recentAccuracy: recentAccuracy,
            difficultyWeights: [1: 0.30, 2: 0.45, 3: 0.25]
        )
    }

    public static func topicCoverageStats(
        cards: [VocabCard],
        pool: [DailyBankItem],
        language: Language
    ) -> (coveredTopics: Int, totalTopics: Int) {
        let poolTopics = Set(
            pool
                .filter { $0.language == language }
                .compactMap { $0.topic?.trimmingCharacters(in: .whitespacesAndNewlines) }
                .filter { !$0.isEmpty }
        )
        guard !poolTopics.isEmpty else { return (0, 0) }

        let covered = Set(
            cards
                .filter { $0.language == language }
                .compactMap { $0.topic?.trimmingCharacters(in: .whitespacesAndNewlines) }
                .filter { poolTopics.contains($0) }
        )
        return (covered.count, poolTopics.count)
    }

    public static func appendRecentOutcome(
        _ outcomes: [String: [RecentAnswerRecord]],
        language: Language,
        record: RecentAnswerRecord
    ) -> [String: [RecentAnswerRecord]] {
        var next = outcomes
        var list = next[language.rawValue] ?? []
        list.append(record)
        if list.count > 20 {
            list = Array(list.suffix(20))
        }
        next[language.rawValue] = list
        return next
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

    private static func pickWeightedBreadthBatch(
        langPool: [DailyBankItem],
        count: Int,
        existingLangCards: [VocabCard],
        profile: AdaptiveProfile
    ) -> [DailyBankItem] {
        var candidates = langPool
        var picks: [DailyBankItem] = []
        var topicCounts: [String: Int] = [:]

        for card in existingLangCards {
            let t = card.topic?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let key = t.isEmpty ? "綜合" : t
            topicCounts[key, default: 0] += 1
        }

        var pickedTopicsInBatch: Set<String> = []
        let targetCount = min(max(0, count), candidates.count)

        for _ in 0..<targetCount {
            let weights: [Double] = candidates.map { item in
                let diff = (1...3).contains(item.difficulty ?? 2) ? (item.difficulty ?? 2) : 2
                let rawTopic = item.topic?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                let topic = rawTopic.isEmpty ? "綜合" : rawTopic
                let diffWeight = profile.difficultyWeights[diff] ?? 0.35
                let cov = Double(topicCounts[topic] ?? 0)

                let breadthBoost: Double
                switch profile.mode {
                case .expand:
                    breadthBoost = 1.0 / (1.0 + cov * 0.8)
                case .balanced:
                    breadthBoost = 1.0 / (1.0 + cov * 0.35)
                case .consolidate:
                    breadthBoost = 1.0
                }

                let batchPenalty: Double
                if pickedTopicsInBatch.contains(topic) {
                    switch profile.mode {
                    case .expand: batchPenalty = 0.25
                    case .balanced: batchPenalty = 0.4
                    case .consolidate: batchPenalty = 0.6
                    }
                } else {
                    batchPenalty = 1.0
                }

                return max(0.01, diffWeight * breadthBoost * batchPenalty)
            }

            let totalWeight = weights.reduce(0.0, +)
            var r = Double.random(in: 0..<max(totalWeight, 0.0001))
            var chosenIdx = candidates.count - 1
            for (idx, w) in weights.enumerated() {
                r -= w
                if r <= 0 {
                    chosenIdx = idx
                    break
                }
            }

            let chosen = candidates.remove(at: chosenIdx)
            picks.append(chosen)
            let rawTopic = chosen.topic?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let chosenTopic = rawTopic.isEmpty ? "綜合" : rawTopic
            pickedTopicsInBatch.insert(chosenTopic)
            topicCounts[chosenTopic, default: 0] += 1
        }

        return picks
    }

    public static func pullDailyWords(
        cards: [VocabCard],
        deliveredIds: [String],
        bank: [DailyBankItem],
        countPerLang: Int,
        targetLanguages: [Language] = [.fr, .ja, .en],
        nowMs: Double = Date().timeIntervalSince1970 * 1000,
        recentOutcomes: [String: [RecentAnswerRecord]] = [:]
    ) -> (addedCards: [VocabCard], addedIds: [String], countsByLang: [Language: Int]) {
        let remaining = remainingBankItems(cards: cards, deliveredIds: deliveredIds, bank: bank)
        var addedCards: [VocabCard] = []
        var addedIds: [String] = []
        var countsByLang: [Language: Int] = [.fr: 0, .ja: 0, .en: 0]

        var offset: Double = 0
        for lang in targetLanguages {
            let langPool = remaining.filter { $0.language == lang }
            let existingLangCards = cards.filter { $0.language == lang }
            let profile = computeAdaptiveProfile(outcomes: recentOutcomes[lang.rawValue] ?? [])
            let picks = pickWeightedBreadthBatch(
                langPool: langPool,
                count: countPerLang,
                existingLangCards: existingLangCards,
                profile: profile
            )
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
                        difficulty: item.difficulty,
                        topic: item.topic,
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
