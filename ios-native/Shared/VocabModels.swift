import Foundation

public enum AppConfig {
    public static let appGroupID = "group.com.trilingo.se3"
    public static let urlScheme = "trilingo"
    public static let stateFilename = "trilingo_state_v1.json"
    public static let externalPoolFilename = "trilingo_external_pool_v1.json"
    public static let defaultWordBankURL = "https://raw.githubusercontent.com/yoyobreaker/tango/main/public/wordbanks/trilingo-highfreq-v1.json"
}

public enum Language: String, Codable, CaseIterable, Identifiable, Sendable {
    case en
    case ja
    case fr

    public var id: String { rawValue }

    public var shortLabel: String {
        rawValue.uppercased()
    }

    public var localeCode: String {
        switch self {
        case .en: return "en-US"
        case .ja: return "ja-JP"
        case .fr: return "fr-FR"
        }
    }

    public var displayName: String {
        switch self {
        case .en: return "英文 English"
        case .ja: return "日文 日本語"
        case .fr: return "法文 Français"
        }
    }

    public var shortNameZh: String {
        switch self {
        case .en: return "英文"
        case .ja: return "日文"
        case .fr: return "法文"
        }
    }

    public var levelLabel: String {
        switch self {
        case .fr: return "A1–A2 生活常用"
        case .ja: return "B2 生活進階"
        case .en: return "B1–B2 生活・數學"
        }
    }
}

public enum FrenchGender: String, Codable, CaseIterable, Sendable {
    case m
    case f
    case none
}

public enum CardStatus: String, Codable, Sendable {
    case new
    case learning
    case mastered

    public var labelZh: String {
        switch self {
        case .new: return "未背"
        case .learning: return "學習中"
        case .mastered: return "已熟記"
        }
    }
}

public enum ReviewRating: String, Codable, CaseIterable, Sendable {
    case again
    case hard
    case good
    case easy

    public var labelZh: String {
        switch self {
        case .again: return "忘記"
        case .hard: return "模糊"
        case .good: return "記得"
        case .easy: return "簡單"
        }
    }
}

public enum ThemeMode: String, Codable, CaseIterable, Sendable {
    case light
    case dark
    case system

    public var labelZh: String {
        switch self {
        case .light: return "淺色"
        case .dark: return "深色"
        case .system: return "跟隨系統"
        }
    }
}

public struct SRSData: Codable, Equatable, Sendable {
    public var repetitions: Int
    public var intervalDays: Int
    public var easeFactor: Double
    public var dueAt: Double
    public var lastReviewedAt: Double?
    public var lapses: Int

    public init(
        repetitions: Int = 0,
        intervalDays: Int = 0,
        easeFactor: Double = 2.5,
        dueAt: Double = 0,
        lastReviewedAt: Double? = nil,
        lapses: Int = 0
    ) {
        self.repetitions = repetitions
        self.intervalDays = intervalDays
        self.easeFactor = easeFactor
        self.dueAt = dueAt
        self.lastReviewedAt = lastReviewedAt
        self.lapses = lapses
    }
}

public struct VocabCard: Codable, Identifiable, Equatable, Sendable {
    public var id: String
    public var language: Language
    public var word: String
    public var meaningZh: String
    public var pos: String
    public var example: String
    public var exampleZh: String
    public var article: String?
    public var gender: FrenchGender?
    public var reading: String?
    public var furigana: String?
    public var phonetic: String?
    public var difficulty: Int?
    public var topic: String?
    public var srs: SRSData
    public var createdAt: Double
    public var updatedAt: Double

    public init(
        id: String,
        language: Language,
        word: String,
        meaningZh: String,
        pos: String = "",
        example: String = "",
        exampleZh: String = "",
        article: String? = nil,
        gender: FrenchGender? = nil,
        reading: String? = nil,
        furigana: String? = nil,
        phonetic: String? = nil,
        difficulty: Int? = nil,
        topic: String? = nil,
        srs: SRSData = SRSData(),
        createdAt: Double = Date().timeIntervalSince1970 * 1000,
        updatedAt: Double = Date().timeIntervalSince1970 * 1000
    ) {
        self.id = id
        self.language = language
        self.word = word
        self.meaningZh = meaningZh
        self.pos = pos
        self.example = example
        self.exampleZh = exampleZh
        self.article = article
        self.gender = gender
        self.reading = reading
        self.furigana = furigana
        self.phonetic = phonetic
        self.difficulty = difficulty
        self.topic = topic
        self.srs = srs
        self.createdAt = createdAt
        self.updatedAt = updatedAt
    }

    public var status: CardStatus {
        if srs.repetitions == 0 && srs.lastReviewedAt == nil {
            return .new
        }
        if srs.intervalDays >= 7 {
            return .mastered
        }
        return .learning
    }

    public func isDue(nowMs: Double = Date().timeIntervalSince1970 * 1000) -> Bool {
        srs.dueAt <= nowMs
    }

    public func isMasteredRecallDue(nowMs: Double = Date().timeIntervalSince1970 * 1000) -> Bool {
        status == .mastered && isDue(nowMs: nowMs)
    }

    public var srsStageLabel: String {
        SRSEngine.stageLabel(srs)
    }

    public var frenchDisplayWord: String {
        let art = (article ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !art.isEmpty else { return word }
        if art.hasSuffix("'") || art.hasSuffix("’") {
            return "\(art)\(word)"
        }
        return "\(art) \(word)"
    }

    public var primaryDisplayLine: String {
        switch language {
        case .fr: return frenchDisplayWord
        case .ja, .en: return word
        }
    }

    public var speechText: String {
        switch language {
        case .fr:
            return frenchDisplayWord
        case .ja:
            let r = (reading ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            return r.isEmpty ? word : r
        case .en:
            return word
        }
    }

    public var widgetMetaLine: String {
        switch language {
        case .fr:
            if let g = gender, g != .none {
                return "FR · \(g == .m ? "陽性 m." : "陰性 f.")"
            }
            return pos.isEmpty ? "FR" : "FR · \(pos)"
        case .ja:
            if let r = reading, !r.isEmpty {
                return "JA · \(r)"
            }
            return "JA"
        case .en:
            if let p = phonetic, !p.isEmpty {
                return "EN · \(p)"
            }
            return "EN"
        }
    }
}

public struct DailyBankItem: Codable, Identifiable, Equatable, Sendable {
    public var id: String
    public var language: Language
    public var word: String
    public var meaningZh: String
    public var pos: String
    public var example: String
    public var exampleZh: String
    public var article: String?
    public var gender: FrenchGender?
    public var reading: String?
    public var furigana: String?
    public var phonetic: String?
    public var difficulty: Int?
    public var topic: String?

    public init(
        id: String,
        language: Language,
        word: String,
        meaningZh: String,
        pos: String = "",
        example: String = "",
        exampleZh: String = "",
        article: String? = nil,
        gender: FrenchGender? = nil,
        reading: String? = nil,
        furigana: String? = nil,
        phonetic: String? = nil,
        difficulty: Int? = nil,
        topic: String? = nil
    ) {
        self.id = id
        self.language = language
        self.word = word
        self.meaningZh = meaningZh
        self.pos = pos
        self.example = example
        self.exampleZh = exampleZh
        self.article = article
        self.gender = gender
        self.reading = reading
        self.furigana = furigana
        self.phonetic = phonetic
        self.difficulty = difficulty
        self.topic = topic
    }
}

public struct ExternalWordBankEnvelope: Codable, Sendable {
    public var name: String?
    public var version: Int?
    public var items: [DailyBankItem]

    public init(name: String? = nil, version: Int? = nil, items: [DailyBankItem]) {
        self.name = name
        self.version = version
        self.items = items
    }
}

public struct WordBankBundle: Codable, Sendable {
    public var version: Int
    public var defaultWordBankUrl: String?
    public var seedCards: [VocabCard]
    public var dailyBank: [DailyBankItem]

    public init(
        version: Int,
        defaultWordBankUrl: String? = nil,
        seedCards: [VocabCard],
        dailyBank: [DailyBankItem] = []
    ) {
        self.version = version
        self.defaultWordBankUrl = defaultWordBankUrl
        self.seedCards = seedCards
        self.dailyBank = dailyBank
    }
}

public struct AppSettings: Codable, Equatable, Sendable {
    public var theme: ThemeMode
    public var showJaFurigana: Bool
    public var speechRate: Double
    public var autoSpeak: Bool
    public var activeLanguage: Language
    public var preferredVoices: [String: String]
    public var autoDailyDrop: Bool
    public var dailyNewPerLang: Int
    public var dailyNotifyEnabled: Bool
    public var dailyNotifyHour: Int
    public var dailyNotifyMinute: Int
    public var wordBankUrl: String
    public var wordBankName: String

    public init(
        theme: ThemeMode = .system,
        showJaFurigana: Bool = true,
        speechRate: Double = 1.0,
        autoSpeak: Bool = false,
        activeLanguage: Language = .fr,
        preferredVoices: [String: String] = ["en": "", "ja": "", "fr": ""],
        autoDailyDrop: Bool = true,
        dailyNewPerLang: Int = 3,
        dailyNotifyEnabled: Bool = true,
        dailyNotifyHour: Int = 8,
        dailyNotifyMinute: Int = 0,
        wordBankUrl: String = AppConfig.defaultWordBankURL,
        wordBankName: String = "GitHub 外部高頻單字庫"
    ) {
        self.theme = theme
        self.showJaFurigana = showJaFurigana
        self.speechRate = speechRate
        self.autoSpeak = autoSpeak
        self.activeLanguage = activeLanguage
        self.preferredVoices = preferredVoices
        self.autoDailyDrop = autoDailyDrop
        self.dailyNewPerLang = dailyNewPerLang
        self.dailyNotifyEnabled = dailyNotifyEnabled
        self.dailyNotifyHour = dailyNotifyHour
        self.dailyNotifyMinute = dailyNotifyMinute
        self.wordBankUrl = wordBankUrl
        self.wordBankName = wordBankName
    }

    private enum CodingKeys: String, CodingKey {
        case theme, showJaFurigana, speechRate, autoSpeak, activeLanguage
        case preferredVoices, autoDailyDrop, dailyNewPerLang
        case dailyNotifyEnabled, dailyNotifyHour, dailyNotifyMinute
        case wordBankUrl, wordBankName
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.theme = try c.decodeIfPresent(ThemeMode.self, forKey: .theme) ?? .system
        self.showJaFurigana = try c.decodeIfPresent(Bool.self, forKey: .showJaFurigana) ?? true
        self.speechRate = try c.decodeIfPresent(Double.self, forKey: .speechRate) ?? 1.0
        self.autoSpeak = try c.decodeIfPresent(Bool.self, forKey: .autoSpeak) ?? false
        self.activeLanguage = try c.decodeIfPresent(Language.self, forKey: .activeLanguage) ?? .fr
        self.preferredVoices = try c.decodeIfPresent([String: String].self, forKey: .preferredVoices) ?? ["en": "", "ja": "", "fr": ""]
        self.autoDailyDrop = try c.decodeIfPresent(Bool.self, forKey: .autoDailyDrop) ?? true
        self.dailyNewPerLang = try c.decodeIfPresent(Int.self, forKey: .dailyNewPerLang) ?? 3
        self.dailyNotifyEnabled = try c.decodeIfPresent(Bool.self, forKey: .dailyNotifyEnabled) ?? true
        self.dailyNotifyHour = try c.decodeIfPresent(Int.self, forKey: .dailyNotifyHour) ?? 8
        self.dailyNotifyMinute = try c.decodeIfPresent(Int.self, forKey: .dailyNotifyMinute) ?? 0
        self.wordBankUrl = try c.decodeIfPresent(String.self, forKey: .wordBankUrl) ?? AppConfig.defaultWordBankURL
        self.wordBankName = try c.decodeIfPresent(String.self, forKey: .wordBankName) ?? "GitHub 外部高頻單字庫"
    }
}

public struct DailyLanguageLog: Codable, Equatable, Sendable {
    public var total: Int
    public var en: Int
    public var ja: Int
    public var fr: Int

    public init(total: Int = 0, en: Int = 0, ja: Int = 0, fr: Int = 0) {
        self.total = total
        self.en = en
        self.ja = ja
        self.fr = fr
    }
}

public struct DailyDropState: Codable, Equatable, Sendable {
    public var lastDropDate: String?
    public var deliveredIds: [String]

    public init(lastDropDate: String? = nil, deliveredIds: [String] = []) {
        self.lastDropDate = lastDropDate
        self.deliveredIds = deliveredIds
    }
}

public struct MorningQuizPack: Codable, Equatable, Sendable {
    public var packDate: String
    public var packedAt: Double
    public var cardIds: [String]
    public var newCardIds: [String]
    public var reviewCardIds: [String]
    public var completedIds: [String]

    public init(
        packDate: String,
        packedAt: Double,
        cardIds: [String],
        newCardIds: [String],
        reviewCardIds: [String],
        completedIds: [String] = []
    ) {
        self.packDate = packDate
        self.packedAt = packedAt
        self.cardIds = cardIds
        self.newCardIds = newCardIds
        self.reviewCardIds = reviewCardIds
        self.completedIds = completedIds
    }
}

public enum AdaptiveMode: String, Codable, Sendable {
    case consolidate
    case balanced
    case expand
}

public struct RecentAnswerRecord: Codable, Equatable, Sendable {
    public var score: Double
    public var difficulty: Int
    public var topic: String
    public var at: Double

    public init(score: Double, difficulty: Int, topic: String, at: Double) {
        self.score = score
        self.difficulty = difficulty
        self.topic = topic
        self.at = at
    }
}

public struct PersistedState: Codable, Equatable, Sendable {
    public var version: Int
    public var cards: [VocabCard]
    public var settings: AppSettings
    public var dailyLogs: [String: DailyLanguageLog]
    public var dailyDrop: DailyDropState
    public var morningQuizPack: MorningQuizPack?
    public var recentOutcomes: [String: [RecentAnswerRecord]]

    public init(
        version: Int = 4,
        cards: [VocabCard],
        settings: AppSettings = AppSettings(),
        dailyLogs: [String: DailyLanguageLog] = [:],
        dailyDrop: DailyDropState = DailyDropState(),
        morningQuizPack: MorningQuizPack? = nil,
        recentOutcomes: [String: [RecentAnswerRecord]] = [:]
    ) {
        self.version = version
        self.cards = cards
        self.settings = settings
        self.dailyLogs = dailyLogs
        self.dailyDrop = dailyDrop
        self.morningQuizPack = morningQuizPack
        self.recentOutcomes = recentOutcomes
    }

    private enum CodingKeys: String, CodingKey {
        case version, cards, settings, dailyLogs, dailyDrop, morningQuizPack, recentOutcomes
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.version = try c.decodeIfPresent(Int.self, forKey: .version) ?? 1
        self.cards = try c.decode([VocabCard].self, forKey: .cards)
        self.settings = try c.decodeIfPresent(AppSettings.self, forKey: .settings) ?? AppSettings()
        self.dailyLogs = try c.decodeIfPresent([String: DailyLanguageLog].self, forKey: .dailyLogs) ?? [:]
        self.dailyDrop = try c.decodeIfPresent(DailyDropState.self, forKey: .dailyDrop) ?? DailyDropState()
        self.morningQuizPack = try c.decodeIfPresent(MorningQuizPack.self, forKey: .morningQuizPack)
        self.recentOutcomes = try c.decodeIfPresent([String: [RecentAnswerRecord]].self, forKey: .recentOutcomes) ?? [:]
    }
}

public enum SRSEngine {
    public static let dayMs: Double = 24 * 60 * 60 * 1000
    public static let masteredReturnFirstDays = 14
    public static let masteredReturnCycleDays = 21

    public static func morningEightAMMs(
        daysOffset: Int,
        nowMs: Double = Date().timeIntervalSince1970 * 1000,
        calendar: Calendar = .current
    ) -> Double {
        let baseDate = Date(timeIntervalSince1970: nowMs / 1000)
        let startOfBase = calendar.startOfDay(for: baseDate)
        let targetDay = calendar.date(byAdding: .day, value: daysOffset, to: startOfBase) ?? startOfBase
        var comps = calendar.dateComponents([.year, .month, .day], from: targetDay)
        comps.hour = 8
        comps.minute = 0
        comps.second = 0
        let eightAM = calendar.date(from: comps) ?? targetDay
        return eightAM.timeIntervalSince1970 * 1000
    }

    public struct QuizGradeResult: Sendable {
        public let nextSrs: SRSData
        public let scheduleChanged: Bool
        public let summaryZh: String
    }

    public static func currentRung(_ srs: SRSData) -> Int {
        if srs.repetitions <= 0 { return 0 }
        if srs.intervalDays <= 1 { return 1 }
        if srs.intervalDays <= 3 { return 2 }
        if srs.intervalDays <= 7 { return 3 }
        if srs.intervalDays <= 14 { return 4 }
        return 5
    }

    public static func strictStage(for srs: SRSData) -> Int {
        min(4, currentRung(srs))
    }

    public static func stageLabel(_ srs: SRSData) -> String {
        switch currentRung(srs) {
        case 0:
            return srs.lastReviewedAt == nil ? "未背" : "待重考"
        case 1:
            return "1天階"
        case 2:
            return "3天階"
        case 3:
            return "7天階 · 熟記"
        case 4:
            return "熟記回訪 · 14天"
        default:
            return "熟記回訪 · 21天"
        }
    }

    public static func computeNextSRS(
        _ srs: SRSData,
        rating: ReviewRating,
        nowMs: Double = Date().timeIntervalSince1970 * 1000
    ) -> SRSData {
        let rung = currentRung(srs)
        var repetitions = srs.repetitions
        var intervalDays = srs.intervalDays
        var easeFactor = srs.easeFactor
        var lapses = srs.lapses

        switch rating {
        case .again:
            repetitions = 0
            intervalDays = 0
            easeFactor = max(1.3, ((easeFactor - 0.2) * 100).rounded() / 100)
            lapses += 1
            return SRSData(
                repetitions: repetitions,
                intervalDays: intervalDays,
                easeFactor: easeFactor,
                dueAt: nowMs,
                lastReviewedAt: nowMs,
                lapses: lapses
            )

        case .hard:
            if rung <= 1 {
                repetitions = 1
                intervalDays = 1
            } else if rung == 2 {
                repetitions = 1
                intervalDays = 1
            } else if rung == 3 {
                repetitions = 2
                intervalDays = 3
            } else {
                repetitions = 3
                intervalDays = 7
            }
            easeFactor = max(1.3, ((easeFactor - 0.15) * 100).rounded() / 100)
            return SRSData(
                repetitions: repetitions,
                intervalDays: intervalDays,
                easeFactor: easeFactor,
                dueAt: morningEightAMMs(daysOffset: intervalDays, nowMs: nowMs),
                lastReviewedAt: nowMs,
                lapses: lapses
            )

        case .good:
            if rung == 0 {
                repetitions = 1
                intervalDays = 1
            } else if rung == 1 {
                repetitions = 2
                intervalDays = 3
            } else if rung == 2 {
                repetitions = 3
                intervalDays = 7
            } else if rung == 3 {
                repetitions = 4
                intervalDays = masteredReturnFirstDays
            } else {
                repetitions += 1
                intervalDays = masteredReturnCycleDays
            }
            return SRSData(
                repetitions: repetitions,
                intervalDays: intervalDays,
                easeFactor: easeFactor,
                dueAt: morningEightAMMs(daysOffset: intervalDays, nowMs: nowMs),
                lastReviewedAt: nowMs,
                lapses: lapses
            )

        case .easy:
            if rung == 0 {
                repetitions = 2
                intervalDays = 3
            } else if rung == 1 {
                repetitions = 3
                intervalDays = 7
            } else if rung == 2 {
                repetitions = 4
                intervalDays = masteredReturnFirstDays
            } else {
                repetitions += 1
                intervalDays = masteredReturnCycleDays
            }
            easeFactor = min(3.0, ((easeFactor + 0.15) * 100).rounded() / 100)
            return SRSData(
                repetitions: repetitions,
                intervalDays: intervalDays,
                easeFactor: easeFactor,
                dueAt: morningEightAMMs(daysOffset: intervalDays, nowMs: nowMs),
                lastReviewedAt: nowMs,
                lapses: lapses
            )
        }
    }

    public static func applyQuizResult(
        _ srs: SRSData,
        isCorrect: Bool,
        wasDue: Bool,
        nowMs: Double = Date().timeIntervalSince1970 * 1000
    ) -> QuizGradeResult {
        if !isCorrect {
            var failed = computeNextSRS(srs, rating: .again, nowMs: nowMs)
            failed.dueAt = nowMs + 1
            return QuizGradeResult(
                nextSrs: failed,
                scheduleChanged: true,
                summaryZh: "答錯 → 退回起點，重新走 1-3-7"
            )
        }

        if !wasDue {
            var updated = srs
            updated.lastReviewedAt = nowMs
            return QuizGradeResult(
                nextSrs: updated,
                scheduleChanged: false,
                summaryZh: "提前複習答對 · 維持原排程（\(srs.intervalDays) 天階）"
            )
        }

        let nextSrs = computeNextSRS(srs, rating: .good, nowMs: nowMs)
        let summaryZh: String
        switch nextSrs.intervalDays {
        case 1:
            summaryZh = "答對 → 進入第 1 階（1 天後小考）"
        case 3:
            summaryZh = "答對 → 晉升第 2 階（3 天後小考）"
        case 7:
            summaryZh = "答對 → 晉升第 3 階（7 天後小考 · 已熟記）"
        case 14:
            summaryZh = "熟記回訪通過 → 14 天後再回來"
        default:
            summaryZh = "熟記回訪通過 → 21 天後定期再回來"
        }
        return QuizGradeResult(nextSrs: nextSrs, scheduleChanged: true, summaryZh: summaryZh)
    }

    public static func previewIntervals(_ srs: SRSData) -> [ReviewRating: String] {
        let nowMs = Date().timeIntervalSince1970 * 1000
        var result: [ReviewRating: String] = [:]
        for rating in ReviewRating.allCases {
            let days = computeNextSRS(srs, rating: rating, nowMs: nowMs).intervalDays
            result[rating] = days == 0 ? "重來" : "\(days)天"
        }
        return result
    }
}
