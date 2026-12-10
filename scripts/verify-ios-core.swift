import Foundation

@main
struct VerifyIOSCore {
    static func assertTrue(_ cond: Bool, _ msg: String) {
        if !cond {
            fputs("FAIL: \(msg)\n", stderr)
            exit(1)
        }
    }

    static func main() {
        let cwd = FileManager.default.currentDirectoryPath
        let bankURL = URL(fileURLWithPath: cwd).appendingPathComponent("ios-native/Shared/Resources/TrilingoWordBank.json")
        let externalJSONURL = URL(fileURLWithPath: cwd).appendingPathComponent("public/wordbanks/trilingo-highfreq-v1.json")
        let tempStateURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("trilingo_verify_\(UUID().uuidString).json")
        let tempPoolURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("trilingo_pool_\(UUID().uuidString).json")
        defer {
            try? FileManager.default.removeItem(at: tempStateURL)
            try? FileManager.default.removeItem(at: tempPoolURL)
        }

        let storage = SharedStorage(
            stateFileURL: tempStateURL,
            wordBankFileURL: bankURL,
            externalPoolFileURL: tempPoolURL
        )
        let bundle = storage.loadWordBank()

        // 1. Verify 15 seed cards + decoupled external 900-word bank (300 FR / 300 JA / 300 EN) + CSV parser
        assertTrue(bundle.seedCards.count == 15, "Expected 15 seedCards, got \(bundle.seedCards.count)")
        assertTrue(bundle.dailyBank.isEmpty, "Built-in dailyBank should be empty (decoupled from bundle)")

        let extData = try! Data(contentsOf: externalJSONURL)
        let parsedExt = try! ExternalWordBankLoader.parseData(extData)
        let externalPool = parsedExt.items
        assertTrue(externalPool.count == 900, "Expected 900 external pool items, got \(externalPool.count)")
        let totals = DailyDropEngine.bankTotalsByLang(bank: externalPool)
        assertTrue(totals[.fr] == 300 && totals[.ja] == 300 && totals[.en] == 300, "Expected 300 per language, got \(totals)")

        for lang in Language.allCases {
            let langItems = externalPool.filter { $0.language == lang }
            let topics = Set(langItems.compactMap(\.topic).filter { !$0.isEmpty })
            assertTrue(topics.count == 10, "Expected 10 topics for \(lang), got \(topics.count)")
            assertTrue(langItems.allSatisfy { (1...3).contains($0.difficulty ?? 0) }, "Every item in \(lang) must have difficulty 1..3")
        }

        let allIds = bundle.seedCards.map(\.id) + externalPool.map(\.id)
        assertTrue(Set(allIds).count == allIds.count, "Duplicate IDs detected in word bank")
        let allWordKeys = bundle.seedCards.map { "\($0.language.rawValue):\($0.word.lowercased())" }
            + externalPool.map { "\($0.language.rawValue):\($0.word.lowercased())" }
        assertTrue(Set(allWordKeys).count == allWordKeys.count, "Duplicate words detected in word bank")

        let csvSample = "language,word,meaningZh,pos,article,gender,reading,furigana,phonetic,difficulty,topic,example,exampleZh\nen,sampleword,範例字,n.,,,,,/ˈsæm.pəl/,2,日常生活,This is a sample.,這是一個範例。"
        let parsedCSV = try! ExternalWordBankLoader.parseData(Data(csvSample.utf8), fallbackName: "CSV測試")
        assertTrue(parsedCSV.items.count == 1 && parsedCSV.items[0].word == "sampleword", "CSV external parser failed")
        assertTrue(parsedCSV.items[0].difficulty == 2 && parsedCSV.items[0].topic == "日常生活", "CSV difficulty/topic parser failed")

        storage.saveExternalPool(externalPool)
        assertTrue(storage.loadExternalPool().count == 900, "External pool persistence roundtrip failed")

        // 2. Verify strict 1-3-7 + mastered periodic return SRS (1 -> 3 -> 7 -> 14 -> 21)
        let fresh = SRSData()
        let firstPreviews = SRSEngine.previewIntervals(fresh)
        assertTrue(firstPreviews[.again] == "重來", "Again preview mismatch")
        assertTrue(firstPreviews[.hard] == "1天", "Hard preview mismatch")
        assertTrue(firstPreviews[.good] == "1天", "Good preview mismatch")
        assertTrue(firstPreviews[.easy] == "3天", "Easy preview mismatch")

        let afterGood1 = SRSEngine.computeNextSRS(fresh, rating: .good, nowMs: 1_000_000)
        assertTrue(afterGood1.intervalDays == 1 && afterGood1.repetitions == 1, "Strict 1d step failed")
        let afterGood2 = SRSEngine.computeNextSRS(afterGood1, rating: .good, nowMs: 2_000_000)
        assertTrue(afterGood2.intervalDays == 3 && afterGood2.repetitions == 2, "Strict 3d step failed")
        let afterGood3 = SRSEngine.computeNextSRS(afterGood2, rating: .good, nowMs: 3_000_000)
        assertTrue(afterGood3.intervalDays == 7 && afterGood3.repetitions == 3, "Strict 7d step failed")
        let afterGood4 = SRSEngine.computeNextSRS(afterGood3, rating: .good, nowMs: 4_000_000)
        assertTrue(afterGood4.intervalDays == 14 && afterGood4.repetitions == 4, "Mastered 14d return failed")
        let afterGood5 = SRSEngine.computeNextSRS(afterGood4, rating: .good, nowMs: 5_000_000)
        assertTrue(afterGood5.intervalDays == 21 && afterGood5.repetitions == 5, "Mastered 21d return failed")
        let afterGood6 = SRSEngine.computeNextSRS(afterGood5, rating: .good, nowMs: 6_000_000)
        assertTrue(afterGood6.intervalDays == 21 && afterGood6.repetitions == 6, "Mastered 21d cap failed")

        let hardFrom14 = SRSEngine.computeNextSRS(afterGood4, rating: .hard, nowMs: 6_500_000)
        assertTrue(hardFrom14.intervalDays == 7, "Hard step-back from 14d should be 7d")
        let hardFrom7 = SRSEngine.computeNextSRS(afterGood3, rating: .hard, nowMs: 6_600_000)
        assertTrue(hardFrom7.intervalDays == 3, "Hard step-back from 7d should be 3d")
        let hardFrom3 = SRSEngine.computeNextSRS(afterGood2, rating: .hard, nowMs: 6_700_000)
        assertTrue(hardFrom3.intervalDays == 1, "Hard step-back from 3d should be 1d")

        let resetFromMastered = SRSEngine.computeNextSRS(afterGood5, rating: .again, nowMs: 7_000_000)
        assertTrue(resetFromMastered.intervalDays == 0 && resetFromMastered.repetitions == 0, "Again from mastered must reset to 0")
        let resetCard = VocabCard(id: "test-reset", language: .en, word: "budget", meaningZh: "預算", srs: resetFromMastered)
        assertTrue(resetCard.status == .learning, "Reset mastered card should return to .learning")

        let masteredCardFuture = VocabCard(id: "test-mastered", language: .en, word: "ratio", meaningZh: "比率", srs: afterGood3)
        assertTrue(masteredCardFuture.status == .mastered, "7d card should be .mastered")
        assertTrue(!masteredCardFuture.isMasteredRecallDue(nowMs: 3_000_000 + SRSEngine.dayMs), "Mastered card should not be due at day 1")
        assertTrue(masteredCardFuture.isMasteredRecallDue(nowMs: 3_000_000 + 7 * SRSEngine.dayMs), "Mastered card should return at day 7")

        // 3. Verify auto daily drop on Day 1 + idempotency + Day 2
        let cal = Calendar(identifier: .gregorian)
        let day1 = cal.date(from: DateComponents(year: 2026, month: 12, day: 6, hour: 8))!
        let day1Same = cal.date(from: DateComponents(year: 2026, month: 12, day: 6, hour: 21))!
        let day2 = cal.date(from: DateComponents(year: 2026, month: 12, day: 7, hour: 8))!

        let drop1 = storage.loadAndAutoDropIfNeeded(date: day1)
        assertTrue(drop1.state.cards.count == 24, "Day 1 should have 15 + 9 = 24 cards, got \(drop1.state.cards.count)")
        assertTrue(drop1.droppedCounts?[.fr] == 3 && drop1.droppedCounts?[.ja] == 3 && drop1.droppedCounts?[.en] == 3, "Day 1 counts mismatch")

        let drop1Repeat = storage.loadAndAutoDropIfNeeded(date: day1Same)
        assertTrue(drop1Repeat.droppedCounts == nil, "Same-day repeat should not drop again")
        assertTrue(drop1Repeat.state.cards.count == 24, "Same-day card count should remain 24")

        let drop2 = storage.loadAndAutoDropIfNeeded(date: day2)
        assertTrue(drop2.state.cards.count == 33, "Day 2 should have 24 + 9 = 33 cards, got \(drop2.state.cards.count)")
        assertTrue(drop2.droppedCounts?[.fr] == 3 && drop2.droppedCounts?[.ja] == 3 && drop2.droppedCounts?[.en] == 3, "Day 2 counts mismatch")

        // 3b. Verify random daily drop order varies across independent draws
        var orderSet: Set<[String]> = []
        for _ in 0..<8 {
            let draw = DailyDropEngine.pullDailyWords(
                cards: bundle.seedCards,
                deliveredIds: [],
                bank: externalPool,
                countPerLang: 3,
                targetLanguages: [.en]
            )
            orderSet.insert(draw.addedIds)
        }
        assertTrue(orderSet.count > 1, "Daily drop from external pool should be randomized")

        // 4. Verify upcoming notification batch preview & speechText safeguard
        let upcoming = DailyDropEngine.previewUpcomingDailyBatch(
            cards: drop2.state.cards,
            deliveredIds: drop2.state.dailyDrop.deliveredIds,
            bank: externalPool,
            countPerLang: 3,
            dayOffset: 0
        )
        assertTrue(upcoming.count == 9, "Upcoming preview should return 9 cards, got \(upcoming.count)")

        let jaCard = bundle.seedCards.first(where: { $0.language == .ja })!
        assertTrue(jaCard.speechText == "しゅうかん", "JA speechText should use reading, got \(jaCard.speechText)")

        // 5. Verify JSON export/import roundtrip
        let exported = try! storage.exportJSONData(cards: drop2.state.cards)
        let imported = try! storage.parseImportedJSON(data: exported)
        assertTrue(imported.count == 33, "Imported count mismatch: \(imported.count)")

        // 6. Verify v1 -> v2 migration preserves FR/JA/custom cards and replaces legacy EN seed/bank cards
        let migrateStateURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("trilingo_migrate_\(UUID().uuidString).json")
        defer { try? FileManager.default.removeItem(at: migrateStateURL) }

        let v1Cards: [VocabCard] = [
            VocabCard(id: "fr-soleil", language: .fr, word: "soleil", meaningZh: "太陽；陽光", pos: "n.m.", article: "le", gender: .m),
            VocabCard(id: "en-custom-1", language: .en, word: "customword", meaningZh: "自訂單字", pos: "n."),
            VocabCard(id: "en-resilient", language: .en, word: "resilient", meaningZh: "有韌性的"),
            VocabCard(id: "en-ephemeral", language: .en, word: "ephemeral", meaningZh: "短暫的"),
            VocabCard(id: "en-articulate", language: .en, word: "articulate", meaningZh: "口齒清晰的"),
            VocabCard(id: "en-momentum", language: .en, word: "momentum", meaningZh: "動力"),
            VocabCard(id: "en-nuance", language: .en, word: "nuance", meaningZh: "細微差別"),
            VocabCard(id: "bank-en-pragmatic", language: .en, word: "pragmatic", meaningZh: "務實的"),
            VocabCard(id: "bank-en-ubiquitous", language: .en, word: "ubiquitous", meaningZh: "無所不在的"),
            VocabCard(id: "bank-en-candid", language: .en, word: "candid", meaningZh: "坦率的"),
        ]
        let v1State = PersistedState(
            version: 1,
            cards: v1Cards,
            dailyDrop: DailyDropState(
                lastDropDate: "2026-12-06",
                deliveredIds: ["bank-en-pragmatic", "bank-en-ubiquitous", "bank-en-candid"]
            )
        )
        let migrateStorage = SharedStorage(
            stateFileURL: migrateStateURL,
            wordBankFileURL: bankURL,
            externalPoolFileURL: tempPoolURL
        )
        migrateStorage.saveState(v1State)

        let migrated = migrateStorage.loadState()
        let migratedIds = Set(migrated.cards.map(\.id))
        assertTrue(migrated.version == 4, "Expected migrated version 4, got \(migrated.version)")
        assertTrue(migrated.cards.count == 10, "Expected 10 migrated cards, got \(migrated.cards.count)")
        assertTrue(migratedIds.contains("fr-soleil"), "FR card should be preserved")
        assertTrue(migratedIds.contains("en-custom-1"), "Custom EN card should be preserved")
        for legacyId in ["en-resilient", "en-ephemeral", "en-articulate", "en-momentum", "en-nuance", "bank-en-pragmatic", "bank-en-ubiquitous", "bank-en-candid"] {
            assertTrue(!migratedIds.contains(legacyId), "Legacy ID \(legacyId) should be removed")
        }
        for newSeedId in ["en-schedule", "en-average", "en-receipt", "en-equation", "en-remind"] {
            assertTrue(migratedIds.contains(newSeedId), "New EN seed \(newSeedId) should be present")
        }
        let externalEnIds = Set(externalPool.filter { $0.language == .en }.map(\.id))
        let replacementBankCards = migrated.cards.filter { externalEnIds.contains($0.id) }
        assertTrue(replacementBankCards.count == 3, "Expected 3 replacement EN bank cards, got \(replacementBankCards.count)")

        // 7. Verify QuizEngine stage breakdown, distractor fallback, mastered recall injection & applyQuizResult
        let baseNow: Double = 10_000_000
        let quizPool: [VocabCard] = [
            VocabCard(id: "q0", language: .en, word: "schedule", meaningZh: "行程表", srs: SRSData(repetitions: 0, intervalDays: 0, dueAt: 0)),
            VocabCard(id: "q1", language: .en, word: "average", meaningZh: "平均數", srs: SRSData(repetitions: 1, intervalDays: 1, dueAt: baseNow + SRSEngine.dayMs, lastReviewedAt: baseNow)),
            VocabCard(id: "q2", language: .en, word: "receipt", meaningZh: "收據", srs: SRSData(repetitions: 2, intervalDays: 3, dueAt: baseNow + 3 * SRSEngine.dayMs, lastReviewedAt: baseNow)),
            VocabCard(id: "q3", language: .en, word: "equation", meaningZh: "方程式", srs: SRSData(repetitions: 3, intervalDays: 7, dueAt: baseNow + 7 * SRSEngine.dayMs, lastReviewedAt: baseNow - 1000)),
            VocabCard(id: "q4", language: .en, word: "remind", meaningZh: "提醒", srs: SRSData(repetitions: 4, intervalDays: 14, dueAt: baseNow + 14 * SRSEngine.dayMs, lastReviewedAt: baseNow - 2000)),
        ]
        let sb = QuizEngine.stageBreakdown(cards: quizPool, nowMs: baseNow)
        assertTrue(sb.stage0 == 1 && sb.stage1 == 1 && sb.stage2 == 1 && sb.stage3 == 1 && sb.stage4 == 1, "Stage breakdown mismatch")
        assertTrue(sb.dueTotal == 1 && sb.masteredTotal == 2 && sb.masteredRecallDue == 0, "Breakdown due/mastered counts mismatch")

        let smallSet = Array(quizPool.prefix(2))
        let fallbackQuestions = QuizEngine.buildQuestions(
            languageCards: smallSet,
            language: .en,
            bank: externalPool,
            mode: .wordToZh,
            scope: .strictDue,
            maxQuestions: 10,
            nowMs: baseNow
        )
        assertTrue(fallbackQuestions.count == 1, "Strict due should pick 1 due question from smallSet")
        assertTrue(fallbackQuestions[0].options.count == 4, "Should supplement distractors from bank to reach 4 options")
        assertTrue(fallbackQuestions[0].options.filter(\.isCorrect).count == 1, "Must have exactly 1 correct option")

        let mixedQuestions = QuizEngine.buildQuestions(
            languageCards: quizPool,
            language: .en,
            bank: externalPool,
            mode: .zhToWord,
            scope: .mixedRecall,
            maxQuestions: 5,
            nowMs: baseNow
        )
        assertTrue(mixedQuestions.contains(where: { $0.isMasteredRecall }), "Mixed recall should inject mastered recall questions")

        let dueCorrect = SRSEngine.applyQuizResult(fresh, isCorrect: true, wasDue: true, nowMs: baseNow)
        assertTrue(dueCorrect.scheduleChanged && dueCorrect.nextSrs.intervalDays == 1, "Due correct from 0 should advance to 1d")
        let earlyCorrect = SRSEngine.applyQuizResult(quizPool[2].srs, isCorrect: true, wasDue: false, nowMs: baseNow)
        assertTrue(!earlyCorrect.scheduleChanged && earlyCorrect.nextSrs.intervalDays == 3, "Early correct must preserve strict 3d schedule")
        let wrongMastered = SRSEngine.applyQuizResult(quizPool[4].srs, isCorrect: false, wasDue: false, nowMs: baseNow)
        assertTrue(wrongMastered.scheduleChanged && wrongMastered.nextSrs.intervalDays == 0 && wrongMastered.nextSrs.repetitions == 0, "Wrong answer must reset mastered card to 0")

        // 8. Verify adaptive difficulty & breadth-first ("主要往廣") dispatch
        let highOutcomes = (0..<8).map { RecentAnswerRecord(score: 1.0, difficulty: 2, topic: "數學核心", at: Double($0)) }
        let lowOutcomes = (0..<8).map { RecentAnswerRecord(score: 0.0, difficulty: 2, topic: "數學核心", at: Double($0)) }
        let midOutcomes = [
            RecentAnswerRecord(score: 1.0, difficulty: 1, topic: "日常生活", at: 1),
            RecentAnswerRecord(score: 1.0, difficulty: 2, topic: "日常生活", at: 2),
            RecentAnswerRecord(score: 0.5, difficulty: 2, topic: "日常生活", at: 3),
            RecentAnswerRecord(score: 1.0, difficulty: 2, topic: "日常生活", at: 4),
            RecentAnswerRecord(score: 0.0, difficulty: 3, topic: "日常生活", at: 5),
        ]
        assertTrue(DailyDropEngine.computeAdaptiveProfile(outcomes: highOutcomes).mode == .expand, "Expected .expand for >=80% accuracy")
        assertTrue(DailyDropEngine.computeAdaptiveProfile(outcomes: lowOutcomes).mode == .consolidate, "Expected .consolidate for <60% accuracy")
        assertTrue(DailyDropEngine.computeAdaptiveProfile(outcomes: midOutcomes).mode == .balanced, "Expected .balanced for 70% accuracy")

        var expandL1 = 0
        var expandL23 = 0
        var expandDistinctTopicsSum = 0
        var consolidateL1 = 0
        for _ in 0..<30 {
            let expDraw = DailyDropEngine.pullDailyWords(
                cards: bundle.seedCards,
                deliveredIds: [],
                bank: externalPool,
                countPerLang: 5,
                targetLanguages: [.en],
                recentOutcomes: ["en": highOutcomes]
            )
            expandL1 += expDraw.addedCards.filter { ($0.difficulty ?? 2) == 1 }.count
            expandL23 += expDraw.addedCards.filter { ($0.difficulty ?? 2) >= 2 }.count
            expandDistinctTopicsSum += Set(expDraw.addedCards.compactMap(\.topic)).count

            let conDraw = DailyDropEngine.pullDailyWords(
                cards: bundle.seedCards,
                deliveredIds: [],
                bank: externalPool,
                countPerLang: 5,
                targetLanguages: [.en],
                recentOutcomes: ["en": lowOutcomes]
            )
            consolidateL1 += conDraw.addedCards.filter { ($0.difficulty ?? 2) == 1 }.count
        }
        assertTrue(consolidateL1 > expandL1, "Consolidate mode should pick more L1 cards (\(consolidateL1)) than expand (\(expandL1))")
        assertTrue(expandL23 > expandL1, "Expand mode should favor L2/L3 breadth words (\(expandL23)) over L1 (\(expandL1))")
        assertTrue(expandDistinctTopicsSum >= 105, "Expand mode should spread across topics (sum=\(expandDistinctTopicsSum)/150)")

        // 9. Verify 08:00 AM SRS snapping + 07:55 vs 08:00 AM MorningQuizPack + Markdown export
        let night2208 = cal.date(from: DateComponents(year: 2026, month: 12, day: 9, hour: 22, minute: 8))!
        let snapped1d = SRSEngine.computeNextSRS(fresh, rating: .hard, nowMs: night2208.timeIntervalSince1970 * 1000)
        let dueDate = Date(timeIntervalSince1970: snapped1d.dueAt / 1000)
        let dueComps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: dueDate)
        assertTrue(dueComps.hour == 8 && dueComps.minute == 0 && dueComps.second == 0, "1d dueAt should snap to 08:00:00 AM, got \(dueComps)")

        let packStateURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("trilingo_pack_\(UUID().uuidString).json")
        defer { try? FileManager.default.removeItem(at: packStateURL) }
        let packStorage = SharedStorage(
            stateFileURL: packStateURL,
            wordBankFileURL: bankURL,
            externalPoolFileURL: tempPoolURL
        )
        let before8AM = Calendar.current.date(from: DateComponents(year: 2026, month: 12, day: 10, hour: 7, minute: 55))!
        let at8AM = Calendar.current.date(from: DateComponents(year: 2026, month: 12, day: 10, hour: 8, minute: 0))!
        let resBefore = packStorage.loadAndPackMorningQuizIfNeeded(date: before8AM)
        assertTrue(resBefore.newlyPacked == nil, "Should NOT auto-pack at 07:55 AM before 08:00 AM")
        let resAt8 = packStorage.loadAndPackMorningQuizIfNeeded(date: at8AM)
        assertTrue(resAt8.newlyPacked != nil && (resAt8.newlyPacked?.cardIds.count ?? 0) == 24, "Should immediately pack 15 + 9 = 24 cards at 08:00 AM, got \(resAt8.newlyPacked?.cardIds.count ?? -1)")
        let md = packStorage.formatQuizPackMarkdown(pack: resAt8.newlyPacked!, cards: resAt8.state.cards)
        assertTrue(md.contains("每日 08:00 三語小考卷") && md.contains("測驗題目") && md.contains("解答與例句"), "Markdown quiz sheet missing expected sections")

        print("PASS: All Swift core models, strict 1-3-7 SRS, 08:00 AM snap & auto-pack, QuizEngine, 900-word external pool, adaptive breadth dispatch, JSON/CSV roundtrip, and v1->v4 migration verified!")
    }
}
