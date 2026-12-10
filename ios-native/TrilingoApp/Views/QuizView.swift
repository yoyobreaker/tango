import SwiftUI

struct QuizResultItem: Identifiable {
    let id = UUID()
    let card: VocabCard
    let isCorrect: Bool
    let wasDue: Bool
    let isMasteredRecall: Bool
    let nextSrs: SRSData
    let summaryZh: String
}

struct QuizView: View {
    @ObservedObject var store: VocabStore
    @ObservedObject var speech = SpeechManager.shared

    @State private var mode: QuizMode = .wordToZh
    @State private var questions: [QuizQuestion]? = nil
    @State private var currentIndex = 0
    @State private var selectedOptionId: String? = nil
    @State private var currentOutcome: SRSEngine.QuizGradeResult? = nil
    @State private var results: [QuizResultItem] = []
    @State private var isFinished = false

    private var breakdown: StageBreakdown {
        QuizEngine.stageBreakdown(cards: store.languageCards)
    }

    private var currentQuestion: QuizQuestion? {
        guard let questions, !isFinished, currentIndex < questions.count else { return nil }
        return questions[currentIndex]
    }

    var body: some View {
        VStack(spacing: 8) {
            headerBar
                .padding(.horizontal, 14)
                .padding(.top, 4)

            if questions != nil && isFinished {
                summaryView
            } else if let q = currentQuestion {
                activeQuestionView(q)
            } else {
                lobbyView
            }
        }
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .onChange(of: store.activeLanguage) { _ in
            exitSession()
        }
        .onChange(of: currentIndex) { _ in
            autoPlayListenIfNeeded()
        }
    }

    // MARK: - Top Language Selector + Theme Toggle
    private var headerBar: some View {
        HStack(spacing: 8) {
            HStack(spacing: 2) {
                ForEach(Language.allCases) { lang in
                    let isSelected = store.activeLanguage == lang
                    let due = store.dueCountsByLanguage[lang] ?? 0
                    Button {
                        store.selectLanguage(lang)
                    } label: {
                        HStack(spacing: 4) {
                            Text(lang.shortLabel)
                                .font(.system(size: 13, weight: .semibold))
                            if due > 0 {
                                Text("\(due)")
                                    .font(.system(size: 10.5, weight: .bold))
                                    .padding(.horizontal, 5)
                                    .padding(.vertical, 1)
                                    .background(
                                        isSelected
                                        ? Color.accentColor.opacity(0.16)
                                        : Color.primary.opacity(0.08)
                                    )
                                    .foregroundColor(isSelected ? .accentColor : .secondary)
                                    .clipShape(Capsule())
                            }
                        }
                        .frame(maxWidth: .infinity, minHeight: 34)
                        .background(
                            RoundedRectangle(cornerRadius: 10, style: .continuous)
                                .fill(isSelected ? Color(uiColor: .secondarySystemGroupedBackground) : .clear)
                                .shadow(color: isSelected ? Color.black.opacity(0.08) : .clear, radius: 2, y: 1)
                        )
                        .foregroundColor(isSelected ? .primary : .secondary)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(3)
            .background(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(Color.primary.opacity(0.07))
            )

            Button {
                store.toggleTheme()
            } label: {
                Image(systemName: store.state.settings.theme == .dark ? "sun.max.fill" : "moon.fill")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundColor(store.state.settings.theme == .dark ? .yellow : .primary)
                    .frame(width: 38, height: 38)
                    .background(Color.primary.opacity(0.07))
                    .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
            }
            .buttonStyle(.plain)
        }
    }

    // MARK: - Lobby
    private var lobbyView: some View {
        VStack(spacing: 12) {
            ScrollView(showsIndicators: false) {
                VStack(spacing: 12) {
                    // 1-3-7 Ladder Card
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Label("嚴格 1-3-7 記憶階梯", systemImage: "checkmark.seal.fill")
                                .font(.system(size: 14.5, weight: .bold))
                                .foregroundColor(.primary)
                            Spacer()
                            Text("共 \(store.languageCards.count) 字")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundColor(.secondary)
                        }

                        // 08:00 AM Quiz Pack Status Strip
                        let todayKey = DailyDropEngine.getLocalDateKey()
                        let isPackedToday = store.state.morningQuizPack?.packDate == todayKey
                        let langPackRemaining = store.quizPackRemainingCount(for: store.activeLanguage)
                        let allPackRemaining = store.quizPackRemainingCount(for: nil)

                        HStack(spacing: 8) {
                            Text(
                                isPackedToday
                                ? "⏰ 08:00 考包：本語剩 \(langPackRemaining) · 全部剩 \(allPackRemaining) 題"
                                : "將於 08:00 自動打包今日小考單字"
                            )
                            .font(.system(size: 11.5, weight: .semibold))
                            .foregroundColor(.accentColor)
                            .lineLimit(1)
                            Spacer()
                            Button(isPackedToday ? "重整考包" : "立即打包") {
                                store.repackMorningQuizNow()
                            }
                            .font(.system(size: 11, weight: .bold))
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(Color(uiColor: .secondarySystemGroupedBackground))
                            .foregroundColor(.accentColor)
                            .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 7)
                        .background(Color.accentColor.opacity(0.1))
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))

                        HStack(spacing: 6) {
                            stageTile("新字/重來", count: breakdown.stage0, tint: .secondary)
                            stageTile("1天階", count: breakdown.stage1, tint: .orange)
                            stageTile("3天階", count: breakdown.stage2, tint: .pink)
                            stageTile("7天熟記", count: breakdown.stage3, tint: .blue)
                            stageTile("14–21天", count: breakdown.stage4, tint: .green)
                        }

                        Text("嚴格依 1 → 3 → 7 天推進；熟記後仍會於 14 天與每 21 天自動回來回訪，答錯即退回重走 1-3-7。")
                            .font(.system(size: 11.5))
                            .foregroundColor(.secondary)

                        let profile = DailyDropEngine.computeAdaptiveProfile(
                            outcomes: store.state.recentOutcomes[store.activeLanguage.rawValue] ?? []
                        )
                        let accStr = profile.sampleCount > 0
                            ? " · 近 \(profile.sampleCount) 題 \(Int((profile.recentAccuracy * 100).rounded()))%"
                            : ""
                        HStack {
                            Text("抽發策略：\(profile.labelZh)\(accStr)")
                                .font(.system(size: 11, weight: .semibold))
                            Spacer()
                            Text(
                                profile.mode == .expand
                                ? "優先跨主題拓展"
                                : (profile.mode == .consolidate ? "補強基礎高頻" : "均衡分散主題")
                            )
                            .font(.system(size: 11))
                            .foregroundColor(.secondary)
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(Color(uiColor: .systemGroupedBackground))
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                    }
                    .padding(14)
                    .background(Color(uiColor: .secondarySystemGroupedBackground))
                    .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))

                    if breakdown.masteredRecallDue > 0 {
                        HStack {
                            Image(systemName: "arrow.uturn.backward.circle.fill")
                            Text("有 \(breakdown.masteredRecallDue) 個已熟記單字到回訪日，回來接受複習考驗囉！")
                                .font(.system(size: 13, weight: .semibold))
                        }
                        .foregroundColor(.green)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12)
                        .background(Color.green.opacity(0.14))
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }

                    VStack(alignment: .leading, spacing: 8) {
                        Text("選擇小考題型")
                            .font(.system(size: 12.5, weight: .semibold))
                            .foregroundColor(.secondary)
                        Picker("題型", selection: $mode) {
                            ForEach(QuizMode.allCases) { m in
                                Text(m.labelZh).tag(m)
                            }
                        }
                        .pickerStyle(.segmented)
                    }
                    .padding(14)
                    .background(Color(uiColor: .secondarySystemGroupedBackground))
                    .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
                .padding(.horizontal, 16)
            }

            VStack(spacing: 8) {
                Button {
                    startSession(scope: .strictDue)
                } label: {
                    Text(
                        breakdown.dueTotal == 0
                        ? "目前無到期單字（1-3-7 等待中）"
                        : "開始 1-3-7 嚴格小考（到期 \(breakdown.dueTotal) 題）"
                    )
                    .font(.system(size: 15, weight: .semibold))
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .background(breakdown.dueTotal == 0 ? Color.accentColor.opacity(0.4) : Color.accentColor)
                    .foregroundColor(.white)
                    .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                .buttonStyle(.plain)
                .disabled(breakdown.dueTotal == 0)

                if !store.languageCards.isEmpty {
                    Button {
                        startSession(scope: .mixedRecall)
                    } label: {
                        Text("綜合＋熟記回訪抽考（最多 \(min(10, store.languageCards.count)) 題）")
                            .font(.system(size: 14.5, weight: .semibold))
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .background(Color(uiColor: .secondarySystemGroupedBackground))
                            .foregroundColor(.primary)
                            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                    .buttonStyle(.plain)
                }

                let remaining = store.remainingBankCounts[store.activeLanguage] ?? 0
                if breakdown.dueTotal == 0 && remaining > 0 {
                    let batch = min(store.state.settings.dailyNewPerLang, remaining)
                    Button {
                        store.claimBonusWords(targetLanguage: store.activeLanguage)
                    } label: {
                        Label("從外部字庫隨機抽發 \(batch) 字（可抽 \(remaining)）", systemImage: "sparkles")
                            .font(.system(size: 14.5, weight: .semibold))
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .background(Color.green)
                            .foregroundColor(.white)
                            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 10)
        }
    }

    private func stageTile(_ label: String, count: Int, tint: Color) -> some View {
        VStack(spacing: 2) {
            Text("\(count)")
                .font(.system(size: 16, weight: .heavy))
                .foregroundColor(tint)
            Text(label)
                .font(.system(size: 9.5, weight: .semibold))
                .foregroundColor(tint)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .background(tint.opacity(0.12))
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }

    // MARK: - Active Question
    @ViewBuilder
    private func activeQuestionView(_ q: QuizQuestion) -> some View {
        let isAnswered = selectedOptionId != nil
        let stageText = q.isMasteredRecall ? "熟記回訪" : SRSEngine.stageLabel(q.card.srs)

        VStack(spacing: 10) {
            HStack {
                Text("第 \(currentIndex + 1)/\(questions?.count ?? 0) 題")
                    .font(.system(size: 13, weight: .bold))
                Text(stageText)
                    .font(.system(size: 11, weight: .semibold))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background((q.isMasteredRecall ? Color.green : Color.accentColor).opacity(0.14))
                    .foregroundColor(q.isMasteredRecall ? .green : .accentColor)
                    .clipShape(Capsule())
                Spacer()
                Button("結束") {
                    exitSession()
                }
                .font(.system(size: 12.5, weight: .semibold))
                .foregroundColor(.secondary)
            }
            .padding(.horizontal, 16)

            // Prompt Card
            VStack(spacing: 8) {
                switch mode {
                case .wordToZh:
                    promptWordBody(q.card)
                    Button {
                        store.speakWord(q.card)
                    } label: {
                        Label("發音提示", systemImage: "speaker.wave.2.fill")
                            .font(.system(size: 12.5, weight: .semibold))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 6)
                            .background(Color(uiColor: .systemGroupedBackground))
                            .foregroundColor(.accentColor)
                            .clipShape(Capsule())
                    }
                    .buttonStyle(.plain)

                case .zhToWord:
                    if !q.card.pos.isEmpty {
                        Text(q.card.pos)
                            .font(.system(size: 11.5, weight: .semibold))
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(Color.primary.opacity(0.07))
                            .foregroundColor(.secondary)
                            .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
                    }
                    Text(q.card.meaningZh)
                        .font(.system(size: 22, weight: .bold))
                        .multilineTextAlignment(.center)

                case .listen:
                    Button {
                        store.speakWord(q.card)
                    } label: {
                        Label("點擊重聽發音", systemImage: "speaker.wave.2.fill")
                            .font(.system(size: 15, weight: .bold))
                            .padding(.horizontal, 18)
                            .frame(minHeight: 48)
                            .background(
                                speech.speakingTarget == "word"
                                ? Color.accentColor
                                : Color.accentColor.opacity(0.14)
                            )
                            .foregroundColor(speech.speakingTarget == "word" ? .white : .accentColor)
                            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                    .buttonStyle(.plain)

                    Text("聽發音並選出正確單字\(isAnswered ? "：\(q.card.meaningZh)" : "")")
                        .font(.system(size: 12))
                        .foregroundColor(.secondary)
                }
            }
            .padding(16)
            .frame(maxWidth: .infinity, minHeight: 120)
            .background(Color(uiColor: .secondarySystemGroupedBackground))
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
            .padding(.horizontal, 16)

            // 4 Option Buttons
            VStack(spacing: 8) {
                ForEach(q.options) { opt in
                    let isSelected = selectedOptionId == opt.id
                    let bg: Color = {
                        guard isAnswered else { return Color(uiColor: .secondarySystemGroupedBackground) }
                        if opt.isCorrect { return Color.green.opacity(0.16) }
                        if isSelected { return Color.red.opacity(0.16) }
                        return Color(uiColor: .secondarySystemGroupedBackground).opacity(0.6)
                    }()
                    let fg: Color = {
                        guard isAnswered else { return .primary }
                        if opt.isCorrect { return .green }
                        if isSelected { return .red }
                        return .secondary
                    }()

                    Button {
                        selectOption(opt, question: q)
                    } label: {
                        HStack {
                            Text(opt.primary)
                                .font(.system(size: 15, weight: .bold))
                                .multilineTextAlignment(.leading)
                            Spacer()
                            if let sec = opt.secondary {
                                Text(sec)
                                    .font(.system(size: 12, weight: .medium))
                                    .opacity(0.75)
                            }
                        }
                        .padding(.horizontal, 14)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .background(bg)
                        .foregroundColor(fg)
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .disabled(isAnswered)
                }
            }
            .padding(.horizontal, 16)

            Spacer(minLength: 4)

            if isAnswered, let outcome = currentOutcome {
                let lastCorrect = results.last?.isCorrect ?? false
                VStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(outcome.summaryZh)
                            .font(.system(size: 12.5, weight: .semibold))
                            .foregroundColor(lastCorrect ? .green : .red)
                        if !q.card.example.isEmpty {
                            Text(q.card.example)
                                .font(.system(size: 11.5))
                                .foregroundColor(.secondary)
                                .lineLimit(1)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .background((lastCorrect ? Color.green : Color.red).opacity(0.12))
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))

                    Button {
                        advanceQuestion()
                    } label: {
                        Text(currentIndex + 1 >= (questions?.count ?? 0) ? "查看小考成績" : "下一題")
                            .font(.system(size: 15.5, weight: .semibold))
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .background(Color.accentColor)
                            .foregroundColor(.white)
                            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                    .buttonStyle(.plain)
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 10)
            }
        }
    }

    @ViewBuilder
    private func promptWordBody(_ card: VocabCard) -> some View {
        switch card.language {
        case .fr:
            let art = (card.article ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let sep = (art.hasSuffix("'") || art.hasSuffix("’")) ? "" : " "
            let color: Color = card.gender == .m ? .blue : (card.gender == .f ? .pink : .secondary)
            if art.isEmpty {
                Text(card.word).font(.system(size: 30, weight: .bold))
            } else {
                (Text("\(art)\(sep)").foregroundColor(color).fontWeight(.heavy) + Text(card.word).fontWeight(.bold))
                    .font(.system(size: 30))
            }
        case .ja:
            if store.state.settings.showJaFurigana {
                FuriganaDisplayView(
                    word: card.word,
                    reading: card.reading,
                    furigana: card.furigana,
                    fontSize: 30
                )
            } else {
                Text(card.word).font(.system(size: 30, weight: .bold))
            }
        case .en:
            Text(card.word).font(.system(size: 30, weight: .bold))
            if let p = card.phonetic, !p.isEmpty {
                Text(p)
                    .font(.system(size: 14, design: .monospaced))
                    .foregroundColor(.secondary)
            }
        }
    }

    // MARK: - Summary
    private var summaryView: some View {
        let correctCount = results.filter(\.isCorrect).count
        let totalCount = results.count
        let pct = totalCount > 0 ? Int((Double(correctCount) / Double(totalCount) * 100).rounded()) : 0
        let wrongCards = results.filter { !$0.isCorrect }.map(\.card)

        return VStack(spacing: 10) {
            VStack(spacing: 4) {
                Text("小考結算 · \(store.activeLanguage.shortLabel)")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundColor(.accentColor)
                Text("\(correctCount) / \(totalCount)  (\(pct)%)")
                    .font(.system(size: 28, weight: .heavy))
                Text(
                    wrongCards.isEmpty
                    ? "全對！已依 1-3-7 記憶曲線安排下次小考"
                    : "答對 \(correctCount) 題推進排程 · 答錯 \(wrongCards.count) 題退回重走 1-3-7"
                )
                .font(.system(size: 12))
                .foregroundColor(.secondary)
            }
            .frame(maxWidth: .infinity)
            .padding(14)
            .background(Color(uiColor: .secondarySystemGroupedBackground))
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            .padding(.horizontal, 16)

            List(results) { item in
                HStack {
                    Image(systemName: item.isCorrect ? "checkmark.circle.fill" : "xmark.circle.fill")
                        .foregroundColor(item.isCorrect ? .green : .red)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(item.card.primaryDisplayLine)
                            .font(.system(size: 15, weight: .bold))
                        Text(item.card.meaningZh)
                            .font(.system(size: 12))
                            .foregroundColor(.secondary)
                    }
                    Spacer()
                    Text(SRSEngine.stageLabel(item.nextSrs))
                        .font(.system(size: 11, weight: .semibold))
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background((item.isCorrect ? Color.green : Color.red).opacity(0.14))
                        .foregroundColor(item.isCorrect ? .green : .red)
                        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                }
            }
            .listStyle(.insetGrouped)

            VStack(spacing: 8) {
                if !wrongCards.isEmpty {
                    Button {
                        startSession(scope: .strictDue, forcedCards: wrongCards)
                    } label: {
                        Label("錯題立刻重考（\(wrongCards.count) 題）", systemImage: "arrow.counterclockwise")
                            .font(.system(size: 15, weight: .semibold))
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .background(Color.orange)
                            .foregroundColor(.white)
                            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                    .buttonStyle(.plain)
                }
                Button {
                    exitSession()
                } label: {
                    Text("返回小考區")
                        .font(.system(size: 15, weight: .semibold))
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .background(Color.accentColor)
                        .foregroundColor(.white)
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                .buttonStyle(.plain)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 10)
        }
    }

    // MARK: - Actions
    private func startSession(scope: QuizScope, forcedCards: [VocabCard]? = nil) {
        SpeechManager.shared.stop()
        let built = QuizEngine.buildQuestions(
            languageCards: store.languageCards,
            language: store.activeLanguage,
            bank: store.externalPool,
            mode: mode,
            scope: scope,
            maxQuestions: 10,
            forcedCards: forcedCards
        )
        guard !built.isEmpty else { return }
        questions = built
        currentIndex = 0
        selectedOptionId = nil
        currentOutcome = nil
        results = []
        isFinished = false
        autoPlayListenIfNeeded()
    }

    private func exitSession() {
        SpeechManager.shared.stop()
        questions = nil
        currentIndex = 0
        selectedOptionId = nil
        currentOutcome = nil
        results = []
        isFinished = false
    }

    private func selectOption(_ option: QuizOption, question: QuizQuestion) {
        guard selectedOptionId == nil else { return }
        selectedOptionId = option.id
        let outcome = store.submitQuizAnswer(
            cardId: question.card.id,
            isCorrect: option.isCorrect,
            wasDue: question.wasDue
        )
        currentOutcome = outcome
        results.append(
            QuizResultItem(
                card: question.card,
                isCorrect: option.isCorrect,
                wasDue: question.wasDue,
                isMasteredRecall: question.isMasteredRecall,
                nextSrs: outcome.nextSrs,
                summaryZh: outcome.summaryZh
            )
        )
    }

    private func advanceQuestion() {
        SpeechManager.shared.stop()
        guard let questions else { return }
        if currentIndex + 1 >= questions.count {
            isFinished = true
            return
        }
        currentIndex += 1
        selectedOptionId = nil
        currentOutcome = nil
    }

    private func autoPlayListenIfNeeded() {
        guard mode == .listen, selectedOptionId == nil, let q = currentQuestion else { return }
        store.speakWord(q.card)
    }
}
