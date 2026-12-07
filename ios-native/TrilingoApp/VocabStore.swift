import Foundation
import SwiftUI
import WidgetKit

enum AppTab: Int, Hashable {
    case study = 0
    case quiz = 1
    case library = 2
    case settings = 3
}

@MainActor
final class VocabStore: ObservableObject {
    @Published var state: PersistedState
    @Published var activeTab: AppTab = .study
    @Published var isFlipped = false
    @Published var isPracticeMode = false
    @Published var practiceIndex = 0
    @Published var dropToast: String? = nil

    private let storage = SharedStorage.shared
    private var toastDismissTask: Task<Void, Never>?

    init() {
        let loaded = storage.loadAndAutoDropIfNeeded()
        self.state = loaded.state
        if let counts = loaded.droppedCounts {
            showToast(
                "今日新單字已送達：FR +\(counts[.fr] ?? 0) · JA +\(counts[.ja] ?? 0) · EN +\(counts[.en] ?? 0)"
            )
            WidgetCenter.shared.reloadAllTimelines()
        }
        Task {
            await NotificationManager.shared.refreshAuthorizationStatus()
            await syncNotifications()
        }
    }

    var activeLanguage: Language {
        state.settings.activeLanguage
    }

    var wordBank: WordBankBundle {
        storage.loadWordBank()
    }

    var remainingBankCounts: [Language: Int] {
        DailyDropEngine.remainingBankCounts(
            cards: state.cards,
            deliveredIds: state.dailyDrop.deliveredIds,
            bank: wordBank.dailyBank
        )
    }

    var remainingTotalBankCount: Int {
        remainingBankCounts.values.reduce(0, +)
    }

    var bankTotalsByLang: [Language: Int] {
        DailyDropEngine.bankTotalsByLang(bank: wordBank.dailyBank)
    }

    var dueCountsByLanguage: [Language: Int] {
        let nowMs = Date().timeIntervalSince1970 * 1000
        var counts: [Language: Int] = [.en: 0, .ja: 0, .fr: 0]
        for card in state.cards where card.isDue(nowMs: nowMs) {
            counts[card.language, default: 0] += 1
        }
        return counts
    }

    var languageCards: [VocabCard] {
        state.cards.filter { $0.language == activeLanguage }
    }

    var dueQueue: [VocabCard] {
        let nowMs = Date().timeIntervalSince1970 * 1000
        return languageCards
            .filter { $0.isDue(nowMs: nowMs) }
            .sorted { $0.srs.dueAt < $1.srs.dueAt }
    }

    var currentCard: VocabCard? {
        if !dueQueue.isEmpty && !isPracticeMode {
            return dueQueue[0]
        }
        if isPracticeMode && !languageCards.isEmpty {
            return languageCards[practiceIndex % languageCards.count]
        }
        return nil
    }

    var todayReviewedCount: Int {
        state.dailyLogs[DailyDropEngine.getLocalDateKey()]?.total ?? 0
    }

    var streakDays: Int {
        DailyDropEngine.calculateStreakDays(state.dailyLogs)
    }

    var preferredColorScheme: ColorScheme? {
        switch state.settings.theme {
        case .light: return .light
        case .dark: return .dark
        case .system: return nil
        }
    }

    func refreshOnForeground() {
        let result = storage.loadAndAutoDropIfNeeded()
        state = result.state
        if let counts = result.droppedCounts {
            showToast(
                "今日新單字已送達：FR +\(counts[.fr] ?? 0) · JA +\(counts[.ja] ?? 0) · EN +\(counts[.en] ?? 0)"
            )
            WidgetCenter.shared.reloadAllTimelines()
            Task { await syncNotifications() }
        }
    }

    func selectLanguage(_ lang: Language) {
        SpeechManager.shared.stop()
        isFlipped = false
        isPracticeMode = false
        practiceIndex = 0
        state.settings.activeLanguage = lang
        persistAndReloadWidget()
    }

    func toggleTheme() {
        state.settings.theme = state.settings.theme == .dark ? .light : .dark
        persistAndReloadWidget()
    }

    func rateCurrentCard(_ rating: ReviewRating) {
        guard let card = currentCard else { return }
        SpeechManager.shared.stop()
        isFlipped = false

        let nowMs = Date().timeIntervalSince1970 * 1000
        if let idx = state.cards.firstIndex(where: { $0.id == card.id }) {
            var nextSRS = SRSEngine.computeNextSRS(card.srs, rating: rating, nowMs: nowMs)
            if rating == .again {
                nextSRS.dueAt = nowMs + 1
            }
            state.cards[idx].srs = nextSRS
            state.cards[idx].updatedAt = nowMs
        }
        state.dailyLogs = DailyDropEngine.incrementDailyLog(state.dailyLogs, language: card.language)

        if isPracticeMode {
            practiceIndex += 1
        }
        persistAndReloadWidget()
    }

    @discardableResult
    func submitQuizAnswer(cardId: String, isCorrect: Bool, wasDue: Bool) -> SRSEngine.QuizGradeResult {
        let nowMs = Date().timeIntervalSince1970 * 1000
        let existingSrs = state.cards.first(where: { $0.id == cardId })?.srs ?? SRSData()
        let outcome = SRSEngine.applyQuizResult(
            existingSrs,
            isCorrect: isCorrect,
            wasDue: wasDue,
            nowMs: nowMs
        )

        var cardLang = activeLanguage
        if let idx = state.cards.firstIndex(where: { $0.id == cardId }) {
            cardLang = state.cards[idx].language
            state.cards[idx].srs = outcome.nextSrs
            state.cards[idx].updatedAt = nowMs
        }
        state.dailyLogs = DailyDropEngine.incrementDailyLog(state.dailyLogs, language: cardLang)
        persistAndReloadWidget()
        return outcome
    }

    func speakWord(_ card: VocabCard) {
        SpeechManager.shared.speak(
            text: card.speechText,
            language: card.language,
            rateMultiplier: state.settings.speechRate,
            preferredIdentifier: state.settings.preferredVoices[card.language.rawValue],
            targetKey: "word"
        )
    }

    func speakExample(_ card: VocabCard) {
        guard !card.example.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        SpeechManager.shared.speak(
            text: card.example,
            language: card.language,
            rateMultiplier: state.settings.speechRate,
            preferredIdentifier: state.settings.preferredVoices[card.language.rawValue],
            targetKey: "example"
        )
    }

    func claimBonusWords(targetLanguage: Language? = nil) {
        let langs = targetLanguage.map { [$0] } ?? [.fr, .ja, .en]
        let result = DailyDropEngine.pullDailyWords(
            cards: state.cards,
            deliveredIds: state.dailyDrop.deliveredIds,
            bank: wordBank.dailyBank,
            countPerLang: state.settings.dailyNewPerLang,
            targetLanguages: langs
        )

        guard !result.addedCards.isEmpty else {
            showToast("內建生活單字庫已全數領取完畢！")
            return
        }

        state.cards.append(contentsOf: result.addedCards)
        state.dailyDrop.deliveredIds.append(contentsOf: result.addedIds)
        if state.dailyDrop.lastDropDate == nil {
            state.dailyDrop.lastDropDate = DailyDropEngine.getLocalDateKey()
        }

        if let lang = targetLanguage {
            showToast("已補充 \(lang.shortLabel) +\(result.countsByLang[lang] ?? 0) 個生活新單字")
        } else {
            showToast(
                "已加領新單字：FR +\(result.countsByLang[.fr] ?? 0) · JA +\(result.countsByLang[.ja] ?? 0) · EN +\(result.countsByLang[.en] ?? 0)"
            )
        }

        persistAndReloadWidget()
        Task { await syncNotifications() }
    }

    func saveCard(_ card: VocabCard) {
        if let idx = state.cards.firstIndex(where: { $0.id == card.id }) {
            state.cards[idx] = card
        } else {
            state.cards.insert(card, at: 0)
        }
        state.settings.activeLanguage = card.language
        persistAndReloadWidget()
    }

    func deleteCard(id: String) {
        state.cards.removeAll { $0.id == id }
        persistAndReloadWidget()
    }

    func importCards(_ incoming: [VocabCard], replace: Bool) {
        if replace {
            state.cards = incoming
        } else {
            var map: [String: VocabCard] = [:]
            for c in state.cards {
                map["\(c.language.rawValue):\(c.word.lowercased())"] = c
            }
            for c in incoming {
                map["\(c.language.rawValue):\(c.word.lowercased())"] = c
            }
            state.cards = Array(map.values).sorted { $0.createdAt > $1.createdAt }
        }
        persistAndReloadWidget()
        showToast("已成功匯入 \(incoming.count) 個單字")
    }

    func updateSettings(_ mutate: (inout AppSettings) -> Void) {
        mutate(&state.settings)
        persistAndReloadWidget()
        Task { await syncNotifications() }
    }

    func resetDemo() {
        SpeechManager.shared.stop()
        isFlipped = false
        isPracticeMode = false
        practiceIndex = 0
        state = storage.makeInitialState()
        persistAndReloadWidget()
        Task { await syncNotifications() }
    }

    func handleDeepLink(_ url: URL) {
        guard url.scheme == AppConfig.urlScheme else { return }
        // Supports trilingo://card/<id>
        let parts = url.pathComponents.filter { $0 != "/" }
        let targetId: String? = url.host == "card" ? parts.first : (parts.first == "card" ? parts.dropFirst().first : nil)
        guard let cardId = targetId,
              let card = state.cards.first(where: { $0.id == cardId }) else {
            activeTab = .study
            return
        }

        activeTab = .study
        state.settings.activeLanguage = card.language
        isFlipped = false
        isPracticeMode = false
        // Move targeted card to front of due queue if due, or enter practice at its index
        let nowMs = Date().timeIntervalSince1970 * 1000
        if let idx = state.cards.firstIndex(where: { $0.id == card.id }) {
            if state.cards[idx].isDue(nowMs: nowMs) {
                state.cards[idx].srs.dueAt = 0
            } else {
                let langCards = state.cards.filter { $0.language == card.language }
                if let pIdx = langCards.firstIndex(where: { $0.id == card.id }) {
                    isPracticeMode = true
                    practiceIndex = pIdx
                }
            }
        }
    }

    func exportJSONData() throws -> Data {
        try storage.exportJSONData(cards: state.cards)
    }

    func parseImportedJSON(data: Data) throws -> [VocabCard] {
        try storage.parseImportedJSON(data: data)
    }

    func syncNotifications() async {
        await NotificationManager.shared.rescheduleUpcomingDailyNotifications(
            state: state,
            bank: wordBank.dailyBank
        )
    }

    func showToast(_ message: String) {
        dropToast = message
        toastDismissTask?.cancel()
        toastDismissTask = Task {
            try? await Task.sleep(nanoseconds: 4_200_000_000)
            if !Task.isCancelled {
                self.dropToast = nil
            }
        }
    }

    func persistAndReloadWidget() {
        storage.saveState(state)
        WidgetCenter.shared.reloadAllTimelines()
    }
}
