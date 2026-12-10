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
    @Published var externalPool: [DailyBankItem]
    @Published var activeTab: AppTab = .study
    @Published var isFlipped = false
    @Published var isPracticeMode = false
    @Published var practiceIndex = 0
    @Published var dropToast: String? = nil
    @Published var isSyncingWordBank = false
    @Published var wordBankSyncMessage: String? = nil

    private let storage = SharedStorage.shared
    private var toastDismissTask: Task<Void, Never>?

    init() {
        let pool = storage.loadExternalPool()
        self.externalPool = pool
        let loaded = storage.loadAndPackMorningQuizIfNeeded()
        self.state = loaded.state
        if let pack = loaded.newlyPacked {
            showToast(
                "⏰ 08:00 小考包已打包：共 \(pack.cardIds.count) 題（複習 \(pack.reviewCardIds.count) + 新字 \(pack.newCardIds.count)）"
            )
            WidgetCenter.shared.reloadAllTimelines()
        } else if let counts = loaded.droppedCounts {
            showToast(
                "今日隨機新單字已送達：FR +\(counts[.fr] ?? 0) · JA +\(counts[.ja] ?? 0) · EN +\(counts[.en] ?? 0)"
            )
            WidgetCenter.shared.reloadAllTimelines()
        }
        let needsUpgrade = state.settings.wordBankUrl == AppConfig.defaultWordBankURL &&
            (pool.count < 900 || pool.first?.topic == nil)
        Task {
            if pool.isEmpty || needsUpgrade {
                await syncExternalWordBank(silent: true)
            }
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
            bank: externalPool
        )
    }

    var remainingTotalBankCount: Int {
        remainingBankCounts.values.reduce(0, +)
    }

    var bankTotalsByLang: [Language: Int] {
        DailyDropEngine.bankTotalsByLang(bank: externalPool)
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
        externalPool = storage.loadExternalPool()
        let result = storage.loadAndPackMorningQuizIfNeeded()
        state = result.state
        let needsUpgrade = state.settings.wordBankUrl == AppConfig.defaultWordBankURL &&
            (externalPool.count < 900 || externalPool.first?.topic == nil)
        if let pack = result.newlyPacked {
            showToast(
                "⏰ 08:00 小考包已打包：共 \(pack.cardIds.count) 題（複習 \(pack.reviewCardIds.count) + 新字 \(pack.newCardIds.count)）"
            )
            WidgetCenter.shared.reloadAllTimelines()
            Task { await syncNotifications() }
        } else if let counts = result.droppedCounts {
            showToast(
                "今日隨機新單字已送達：FR +\(counts[.fr] ?? 0) · JA +\(counts[.ja] ?? 0) · EN +\(counts[.en] ?? 0)"
            )
            WidgetCenter.shared.reloadAllTimelines()
            Task { await syncNotifications() }
        } else if externalPool.isEmpty || needsUpgrade {
            Task { await syncExternalWordBank(silent: true) }
        }
    }

    func repackMorningQuizNow() {
        let result = storage.loadAndPackMorningQuizIfNeeded(date: Date(), force: true)
        state = result.state
        if let pack = result.newlyPacked {
            showToast(
                "⏰ 08:00 小考包已更新：共 \(pack.cardIds.count) 題（複習 \(pack.reviewCardIds.count) + 新字 \(pack.newCardIds.count)）"
            )
            WidgetCenter.shared.reloadAllTimelines()
            Task { await syncNotifications() }
        }
    }

    var quizPackMarkdown: String? {
        guard let pack = state.morningQuizPack else { return nil }
        return storage.formatQuizPackMarkdown(pack: pack, cards: state.cards)
    }

    func quizPackRemainingCount(for language: Language? = nil) -> Int {
        guard let pack = state.morningQuizPack else { return 0 }
        let completed = Set(pack.completedIds)
        let cardMap = Dictionary(uniqueKeysWithValues: state.cards.map { ($0.id, $0) })
        return pack.cardIds.filter { id in
            guard !completed.contains(id), let card = cardMap[id] else { return false }
            return language == nil || card.language == language
        }.count
    }

    func syncExternalWordBank(customURL: String? = nil, silent: Bool = false) async {
        let targetUrl = (customURL ?? state.settings.wordBankUrl).trimmingCharacters(in: .whitespacesAndNewlines)
        guard !targetUrl.isEmpty else {
            wordBankSyncMessage = "請輸入有效的單字庫網址"
            return
        }

        isSyncingWordBank = true
        wordBankSyncMessage = nil
        defer { isSyncingWordBank = false }

        do {
            let result = try await ExternalWordBankLoader.fetchRemote(urlString: targetUrl)
            storage.saveExternalPool(result.items)
            externalPool = result.items
            state.settings.wordBankUrl = targetUrl
            state.settings.wordBankName = result.name
            storage.saveState(state)

            let dropResult = storage.loadAndAutoDropIfNeeded()
            state = dropResult.state
            WidgetCenter.shared.reloadAllTimelines()
            await syncNotifications()

            wordBankSyncMessage = "已同步「\(result.name)」共 \(result.items.count) 字"
            if !silent {
                showToast(wordBankSyncMessage!)
            }
        } catch {
            let msg = error.localizedDescription
            wordBankSyncMessage = msg
            if !silent {
                showToast(msg)
            }
        }
    }

    func importExternalPoolData(_ data: Data, filename: String, replace: Bool) {
        let fallbackName = filename.replacingOccurrences(of: #"\.[^.]+$"#, with: "", options: .regularExpression)
        do {
            let parsed = try ExternalWordBankLoader.parseData(data, fallbackName: fallbackName.isEmpty ? "自訂外部單字庫" : fallbackName)
            let merged = ExternalWordBankLoader.mergePools(existing: externalPool, incoming: parsed.items, replace: replace)
            storage.saveExternalPool(merged)
            externalPool = merged
            state.settings.wordBankName = replace ? parsed.name : "\(state.settings.wordBankName) + \(parsed.name)"
            persistAndReloadWidget()
            wordBankSyncMessage = "已\(replace ? "載入" : "追加")「\(parsed.name)」\(parsed.items.count) 字（池共 \(merged.count) 字）"
            showToast(wordBankSyncMessage!)
            Task { await syncNotifications() }
        } catch {
            wordBankSyncMessage = error.localizedDescription
            showToast(error.localizedDescription)
        }
    }

    func resetDeliveredHistory() {
        state.dailyDrop.lastDropDate = nil
        state.dailyDrop.deliveredIds = []
        persistAndReloadWidget()
        showToast("已重置抽發紀錄，池中未背單字可再次隨機抽發")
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
        let score: Double = rating == .again ? 0 : (rating == .hard ? 0.5 : 1.0)
        if let idx = state.cards.firstIndex(where: { $0.id == card.id }) {
            var nextSRS = SRSEngine.computeNextSRS(card.srs, rating: rating, nowMs: nowMs)
            if rating == .again {
                nextSRS.dueAt = nowMs + 1
            }
            state.cards[idx].srs = nextSRS
            state.cards[idx].updatedAt = nowMs
        }
        state.dailyLogs = DailyDropEngine.incrementDailyLog(state.dailyLogs, language: card.language)
        state.recentOutcomes = DailyDropEngine.appendRecentOutcome(
            state.recentOutcomes,
            language: card.language,
            record: RecentAnswerRecord(
                score: score,
                difficulty: card.difficulty ?? 2,
                topic: card.topic ?? "綜合",
                at: nowMs
            )
        )

        if var pack = state.morningQuizPack, pack.cardIds.contains(card.id) {
            if rating == .again {
                pack.completedIds.removeAll { $0 == card.id }
            } else if !pack.completedIds.contains(card.id) {
                pack.completedIds.append(card.id)
            }
            state.morningQuizPack = pack
        }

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
        var diff = 2
        var topic = "綜合"
        if let idx = state.cards.firstIndex(where: { $0.id == cardId }) {
            cardLang = state.cards[idx].language
            diff = state.cards[idx].difficulty ?? 2
            topic = state.cards[idx].topic ?? "綜合"
            state.cards[idx].srs = outcome.nextSrs
            state.cards[idx].updatedAt = nowMs
        }
        state.dailyLogs = DailyDropEngine.incrementDailyLog(state.dailyLogs, language: cardLang)
        state.recentOutcomes = DailyDropEngine.appendRecentOutcome(
            state.recentOutcomes,
            language: cardLang,
            record: RecentAnswerRecord(
                score: isCorrect ? 1.0 : 0.0,
                difficulty: diff,
                topic: topic,
                at: nowMs
            )
        )
        if var pack = state.morningQuizPack, pack.cardIds.contains(cardId) {
            if isCorrect {
                if !pack.completedIds.contains(cardId) {
                    pack.completedIds.append(cardId)
                }
            } else {
                pack.completedIds.removeAll { $0 == cardId }
            }
            state.morningQuizPack = pack
        }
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
        guard !externalPool.isEmpty else {
            showToast("尚未載入外部單字庫，請先在「設定」同步網址或匯入字庫")
            return
        }
        let langs = targetLanguage.map { [$0] } ?? [.fr, .ja, .en]
        let result = DailyDropEngine.pullDailyWords(
            cards: state.cards,
            deliveredIds: state.dailyDrop.deliveredIds,
            bank: externalPool,
            countPerLang: state.settings.dailyNewPerLang,
            targetLanguages: langs,
            recentOutcomes: state.recentOutcomes
        )

        guard !result.addedCards.isEmpty else {
            showToast("目前外部抽發池已全數抽發完畢！")
            return
        }

        state.cards.append(contentsOf: result.addedCards)
        state.dailyDrop.deliveredIds.append(contentsOf: result.addedIds)
        if state.dailyDrop.lastDropDate == nil {
            state.dailyDrop.lastDropDate = DailyDropEngine.getLocalDateKey()
        }

        if let lang = targetLanguage {
            showToast("已隨機抽發 \(lang.shortLabel) +\(result.countsByLang[lang] ?? 0) 個新單字")
        } else {
            showToast(
                "已隨機抽發新單字：FR +\(result.countsByLang[.fr] ?? 0) · JA +\(result.countsByLang[.ja] ?? 0) · EN +\(result.countsByLang[.en] ?? 0)"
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
            bank: externalPool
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
