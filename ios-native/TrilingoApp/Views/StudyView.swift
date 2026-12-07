import SwiftUI

struct StudyView: View {
    @ObservedObject var store: VocabStore
    @ObservedObject var speech = SpeechManager.shared

    var body: some View {
        VStack(spacing: 8) {
            headerBar
                .padding(.horizontal, 14)
                .padding(.top, 4)

            if let card = store.currentCard {
                statusStrip
                    .padding(.horizontal, 16)

                FlashcardView(
                    card: card,
                    isFlipped: store.isFlipped,
                    showJaFurigana: store.state.settings.showJaFurigana,
                    speakingTarget: speech.speakingTarget,
                    onFlip: {
                        withAnimation(.easeInOut(duration: 0.16)) {
                            store.isFlipped.toggle()
                        }
                    },
                    onSpeakExample: { store.speakExample(card) }
                )
                .padding(.horizontal, 16)
                .frame(maxHeight: .infinity)

                thumbZone(for: card)
                    .padding(.horizontal, 16)
                    .padding(.bottom, 10)
            } else {
                completedView
                    .padding(.horizontal, 16)
                    .padding(.bottom, 12)
            }
        }
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .onChange(of: store.currentCard?.id) { newId in
            guard newId != nil, store.activeTab == .study, store.state.settings.autoSpeak,
                  let card = store.currentCard else { return }
            store.speakWord(card)
        }
    }

    // MARK: - Top Header Bar (EN / JA / FR + Theme Toggle)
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
            .accessibilityLabel("切換淺色或深色模式")
        }
    }

    // MARK: - Progress Strip
    private var statusStrip: some View {
        let total = store.languageCards.count
        let due = store.dueQueue.count
        let done = max(0, total - due)
        let pct = total > 0 ? Double(done) / Double(total) : 1.0

        return HStack(spacing: 10) {
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.primary.opacity(0.09))
                    Capsule()
                        .fill(Color.accentColor)
                        .frame(width: max(0, geo.size.width * (store.isPracticeMode ? 1.0 : pct)))
                }
            }
            .frame(height: 6)

            HStack(spacing: 5) {
                if store.isPracticeMode {
                    Text("自由練習")
                        .font(.system(size: 11, weight: .semibold))
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(Color.orange.opacity(0.16))
                        .foregroundColor(.orange)
                        .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
                } else {
                    Text("待複習 \(due)")
                }
                Text("·")
                Text("今日 \(store.todayReviewedCount)")
            }
            .font(.system(size: 12, weight: .medium))
            .foregroundColor(.secondary)
            .fixedSize()
        }
        .frame(height: 20)
    }

    // MARK: - Thumb Zone (All buttons >= 48pt tall)
    @ViewBuilder
    private func thumbZone(for card: VocabCard) -> some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                Button {
                    store.speakWord(card)
                } label: {
                    Label("單字發音", systemImage: "speaker.wave.2.fill")
                        .font(.system(size: 15, weight: .semibold))
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .background(
                            speech.speakingTarget == "word"
                            ? Color.accentColor
                            : Color(uiColor: .secondarySystemGroupedBackground)
                        )
                        .foregroundColor(speech.speakingTarget == "word" ? .white : .primary)
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                .buttonStyle(.plain)

                if store.activeLanguage == .ja && !store.isFlipped {
                    Button {
                        store.updateSettings { $0.showJaFurigana.toggle() }
                    } label: {
                        Label(
                            store.state.settings.showJaFurigana ? "隱藏假名" : "顯示假名",
                            systemImage: store.state.settings.showJaFurigana ? "eye.slash" : "eye"
                        )
                        .font(.system(size: 14, weight: .semibold))
                        .padding(.horizontal, 14)
                        .frame(minHeight: 48)
                        .background(Color(uiColor: .secondarySystemGroupedBackground))
                        .foregroundColor(.primary)
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                    .buttonStyle(.plain)
                }

                if store.isFlipped && !card.example.isEmpty {
                    Button {
                        store.speakExample(card)
                    } label: {
                        Label("例句發音", systemImage: "speaker.wave.2.fill")
                            .font(.system(size: 15, weight: .semibold))
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .background(
                                speech.speakingTarget == "example"
                                ? Color.accentColor
                                : Color(uiColor: .secondarySystemGroupedBackground)
                            )
                            .foregroundColor(speech.speakingTarget == "example" ? .white : .primary)
                            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                    .buttonStyle(.plain)
                }
            }

            if !store.isFlipped {
                Button {
                    withAnimation(.easeInOut(duration: 0.16)) {
                        store.isFlipped = true
                    }
                } label: {
                    Text("顯示答案")
                        .font(.system(size: 17, weight: .semibold))
                        .frame(maxWidth: .infinity, minHeight: 54)
                        .background(Color.accentColor)
                        .foregroundColor(.white)
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                .buttonStyle(.plain)
            } else {
                let intervals = SRSEngine.previewIntervals(card.srs)
                HStack(spacing: 8) {
                    ratingButton(.again, interval: intervals[.again] ?? "重來", tint: .red)
                    ratingButton(.hard, interval: intervals[.hard] ?? "1天", tint: .orange)
                    ratingButton(.good, interval: intervals[.good] ?? "3天", tint: .blue)
                    ratingButton(.easy, interval: intervals[.easy] ?? "7天", tint: .green)
                }
            }
        }
    }

    private func ratingButton(_ rating: ReviewRating, interval: String, tint: Color) -> some View {
        Button {
            store.rateCurrentCard(rating)
        } label: {
            VStack(spacing: 2) {
                Text(rating.labelZh)
                    .font(.system(size: 15, weight: .bold))
                Text(interval)
                    .font(.system(size: 11, weight: .semibold))
                    .opacity(0.85)
            }
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(tint.opacity(0.14))
            .foregroundColor(tint)
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
    }

    // MARK: - Completed View
    private var completedView: some View {
        let totalLang = store.languageCards.count
        let remaining = store.remainingBankCounts[store.activeLanguage] ?? 0
        let batch = min(store.state.settings.dailyNewPerLang, remaining)

        return VStack {
            Spacer()
            VStack(spacing: 12) {
                Image(systemName: "checkmark.circle.fill")
                    .font(.system(size: 52))
                    .foregroundColor(.green)
                Text(totalLang == 0 ? "目前沒有單字" : "今日複習已完成！")
                    .font(.system(size: 22, weight: .bold))
                Text(
                    totalLang == 0
                    ? "請切換到「單字庫」新增或匯入單字開始背誦。"
                    : "今天已完成 \(store.todayReviewedCount) 次複習，間隔重複系統已排好下次複習時間。"
                )
                .font(.system(size: 14))
                .foregroundColor(.secondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 270)
            }
            Spacer()

            VStack(spacing: 8) {
                if remaining > 0 {
                    Button {
                        store.claimBonusWords(targetLanguage: store.activeLanguage)
                    } label: {
                        Label("從外部字庫隨機抽發 \(batch) 字（可抽 \(remaining)）", systemImage: "sparkles")
                            .font(.system(size: 15.5, weight: .semibold))
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .background(Color.green)
                            .foregroundColor(.white)
                            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                    .buttonStyle(.plain)
                }

                if totalLang > 0 {
                    Button {
                        store.isPracticeMode = true
                        store.practiceIndex = 0
                        store.isFlipped = false
                    } label: {
                        Label("自由複習全部 (\(totalLang))", systemImage: "arrow.counterclockwise")
                            .font(.system(size: 15.5, weight: .semibold))
                            .frame(maxWidth: .infinity, minHeight: 48)
                            .background(Color.accentColor)
                            .foregroundColor(.white)
                            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }
}
