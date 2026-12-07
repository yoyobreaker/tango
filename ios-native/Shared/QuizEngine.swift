import Foundation

public enum QuizMode: String, CaseIterable, Identifiable, Sendable {
    case wordToZh
    case zhToWord
    case listen

    public var id: String { rawValue }

    public var labelZh: String {
        switch self {
        case .wordToZh: return "看字選義"
        case .zhToWord: return "看義選字"
        case .listen: return "聽音辨字"
        }
    }
}

public enum QuizScope: String, Sendable {
    case strictDue
    case mixedRecall
}

public struct QuizOption: Identifiable, Sendable {
    public let id: String
    public let primary: String
    public let secondary: String?
    public let isCorrect: Bool
}

public struct QuizQuestion: Identifiable, Sendable {
    public var id: String { card.id }
    public let card: VocabCard
    public let wasDue: Bool
    public let isMasteredRecall: Bool
    public let options: [QuizOption]
}

public struct StageBreakdown: Sendable {
    public var stage0 = 0
    public var stage1 = 0
    public var stage2 = 0
    public var stage3 = 0
    public var stage4 = 0
    public var dueTotal = 0
    public var masteredRecallDue = 0
    public var masteredTotal = 0
}

public enum QuizEngine {
    public static func stageBreakdown(
        cards: [VocabCard],
        nowMs: Double = Date().timeIntervalSince1970 * 1000
    ) -> StageBreakdown {
        var result = StageBreakdown()
        for card in cards {
            switch SRSEngine.strictStage(for: card.srs) {
            case 0: result.stage0 += 1
            case 1: result.stage1 += 1
            case 2: result.stage2 += 1
            case 3: result.stage3 += 1
            default: result.stage4 += 1
            }

            let due = card.isDue(nowMs: nowMs)
            if due {
                result.dueTotal += 1
            }
            if card.status == .mastered {
                result.masteredTotal += 1
                if due {
                    result.masteredRecallDue += 1
                }
            }
        }
        return result
    }

    private static func sortDuePriority(_ a: VocabCard, _ b: VocabCard, nowMs: Double) -> Bool {
        let aMasteredDue = a.isMasteredRecallDue(nowMs: nowMs) ? 0 : 1
        let bMasteredDue = b.isMasteredRecallDue(nowMs: nowMs) ? 0 : 1
        if aMasteredDue != bMasteredDue { return aMasteredDue < bMasteredDue }

        let aReviewed = a.srs.lastReviewedAt != nil ? 0 : 1
        let bReviewed = b.srs.lastReviewedAt != nil ? 0 : 1
        if aReviewed != bReviewed { return aReviewed < bReviewed }

        if aReviewed == 0 && a.srs.intervalDays != b.srs.intervalDays {
            return a.srs.intervalDays < b.srs.intervalDays
        }
        if a.srs.dueAt != b.srs.dueAt {
            return a.srs.dueAt < b.srs.dueAt
        }
        return a.createdAt < b.createdAt
    }

    private struct ChoiceCandidate {
        let id: String
        let language: Language
        let word: String
        let meaningZh: String
        let pos: String
        let article: String?
        let reading: String?
        let phonetic: String?

        var frenchDisplay: String {
            let art = (article ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !art.isEmpty else { return word }
            if art.hasSuffix("'") || art.hasSuffix("’") {
                return "\(art)\(word)"
            }
            return "\(art) \(word)"
        }
    }

    private static func formatOption(
        _ cand: ChoiceCandidate,
        mode: QuizMode,
        isCorrect: Bool
    ) -> QuizOption {
        if mode == .wordToZh {
            return QuizOption(
                id: cand.id,
                primary: cand.meaningZh,
                secondary: cand.pos.isEmpty ? nil : cand.pos,
                isCorrect: isCorrect
            )
        }

        let primary = cand.language == .fr ? cand.frenchDisplay : cand.word
        let secondary: String?
        switch cand.language {
        case .ja:
            secondary = (cand.reading ?? "").isEmpty ? nil : cand.reading
        case .en:
            secondary = (cand.phonetic ?? "").isEmpty ? nil : cand.phonetic
        case .fr:
            secondary = nil
        }

        return QuizOption(
            id: cand.id,
            primary: primary,
            secondary: secondary,
            isCorrect: isCorrect
        )
    }

    private static func buildOptions(
        for target: VocabCard,
        languageCards: [VocabCard],
        language: Language,
        bank: [DailyBankItem],
        mode: QuizMode
    ) -> [QuizOption] {
        let targetWordKey = target.word.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let targetZhKey = target.meaningZh.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()

        var seenWords: Set<String> = [targetWordKey]
        var seenMeanings: Set<String> = [targetZhKey]
        var distractors: [ChoiceCandidate] = []

        for cand in languageCards.shuffled() {
            if distractors.count >= 3 { break }
            let wk = cand.word.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            let zk = cand.meaningZh.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            if seenWords.contains(wk) || seenMeanings.contains(zk) { continue }
            seenWords.insert(wk)
            seenMeanings.insert(zk)
            distractors.append(
                ChoiceCandidate(
                    id: cand.id,
                    language: cand.language,
                    word: cand.word,
                    meaningZh: cand.meaningZh,
                    pos: cand.pos,
                    article: cand.article,
                    reading: cand.reading,
                    phonetic: cand.phonetic
                )
            )
        }

        if distractors.count < 3 {
            for item in bank.filter({ $0.language == language }).shuffled() {
                if distractors.count >= 3 { break }
                let wk = item.word.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                let zk = item.meaningZh.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                if seenWords.contains(wk) || seenMeanings.contains(zk) { continue }
                seenWords.insert(wk)
                seenMeanings.insert(zk)
                distractors.append(
                    ChoiceCandidate(
                        id: item.id,
                        language: item.language,
                        word: item.word,
                        meaningZh: item.meaningZh,
                        pos: item.pos,
                        article: item.article,
                        reading: item.reading,
                        phonetic: item.phonetic
                    )
                )
            }
        }

        let targetCandidate = ChoiceCandidate(
            id: target.id,
            language: target.language,
            word: target.word,
            meaningZh: target.meaningZh,
            pos: target.pos,
            article: target.article,
            reading: target.reading,
            phonetic: target.phonetic
        )

        var options = [formatOption(targetCandidate, mode: mode, isCorrect: true)]
        options.append(contentsOf: distractors.prefix(3).map { formatOption($0, mode: mode, isCorrect: false) })
        return options.shuffled()
    }

    public static func buildQuestions(
        languageCards: [VocabCard],
        language: Language,
        bank: [DailyBankItem],
        mode: QuizMode,
        scope: QuizScope,
        maxQuestions: Int = 10,
        nowMs: Double = Date().timeIntervalSince1970 * 1000,
        forcedCards: [VocabCard]? = nil
    ) -> [QuizQuestion] {
        guard !languageCards.isEmpty, maxQuestions > 0 else { return [] }

        var selected: [VocabCard] = []

        if let forced = forcedCards, !forced.isEmpty {
            selected = Array(forced.prefix(maxQuestions))
        } else if scope == .strictDue {
            selected = Array(
                languageCards
                    .filter { $0.isDue(nowMs: nowMs) }
                    .sorted { sortDuePriority($0, $1, nowMs: nowMs) }
                    .prefix(maxQuestions)
            )
        } else {
            var pickedIds: Set<String> = []
            let dueSorted = languageCards
                .filter { $0.isDue(nowMs: nowMs) }
                .sorted { sortDuePriority($0, $1, nowMs: nowMs) }

            for card in dueSorted {
                if selected.count >= maxQuestions { break }
                selected.append(card)
                pickedIds.insert(card.id)
            }

            let spotLimit = min(3, Int(ceil(Double(maxQuestions) * 0.3)))
            let masteredCandidates = languageCards
                .filter { $0.status == .mastered && !pickedIds.contains($0.id) }
                .sorted { ($0.srs.lastReviewedAt ?? 0) < ($1.srs.lastReviewedAt ?? 0) }

            var spotCount = 0
            for card in masteredCandidates {
                if selected.count >= maxQuestions || spotCount >= spotLimit { break }
                selected.append(card)
                pickedIds.insert(card.id)
                spotCount += 1
            }

            if selected.count < maxQuestions {
                let rest = languageCards
                    .filter { !pickedIds.contains($0.id) }
                    .sorted { $0.srs.dueAt < $1.srs.dueAt }
                for card in rest {
                    if selected.count >= maxQuestions { break }
                    selected.append(card)
                    pickedIds.insert(card.id)
                }
            }
        }

        return selected.map { card in
            QuizQuestion(
                card: card,
                wasDue: card.isDue(nowMs: nowMs),
                isMasteredRecall: card.status == .mastered,
                options: buildOptions(
                    for: card,
                    languageCards: languageCards,
                    language: language,
                    bank: bank,
                    mode: mode
                )
            )
        }
    }
}
