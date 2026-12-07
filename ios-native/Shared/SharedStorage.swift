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

    /// Loads persisted state and automatically delivers today's new words if autoDailyDrop is enabled
    /// and today's date hasn't been dropped yet. Safe to invoke from BOTH the App and WidgetKit.
    public func loadAndAutoDropIfNeeded(
        date: Date = Date()
    ) -> (state: PersistedState, droppedCounts: [Language: Int]?) {
        var state = loadState()
        let todayKey = DailyDropEngine.getLocalDateKey(date: date)

        guard state.settings.autoDailyDrop, state.dailyDrop.lastDropDate != todayKey else {
            return (state, nil)
        }

        let pool = loadExternalPool()
        guard !pool.isEmpty else {
            return (state, nil)
        }

        let result = DailyDropEngine.pullDailyWords(
            cards: state.cards,
            deliveredIds: state.dailyDrop.deliveredIds,
            bank: pool,
            countPerLang: state.settings.dailyNewPerLang,
            nowMs: date.timeIntervalSince1970 * 1000,
            recentOutcomes: state.recentOutcomes
        )

        if !result.addedCards.isEmpty {
            state.cards.append(contentsOf: result.addedCards)
            state.dailyDrop.deliveredIds.append(contentsOf: result.addedIds)
        }
        state.dailyDrop.lastDropDate = todayKey
        saveState(state)

        let totalAdded = result.addedCards.count
        return (state, totalAdded > 0 ? result.countsByLang : nil)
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
