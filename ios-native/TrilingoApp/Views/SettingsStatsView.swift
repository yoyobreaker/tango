import AVFoundation
import SwiftUI
import UniformTypeIdentifiers
import WidgetKit

struct SettingsStatsView: View {
    @ObservedObject var store: VocabStore
    @ObservedObject var notifier = NotificationManager.shared

    @State private var confirmReset = false
    @State private var notifyFeedback: String? = nil
    @State private var wordBankUrlInput = ""
    @State private var isImportingPool = false
    @State private var importPoolReplace = true

    private var notifyTimeBinding: Binding<Date> {
        Binding(
            get: {
                var comps = Calendar.current.dateComponents([.year, .month, .day], from: Date())
                comps.hour = store.state.settings.dailyNotifyHour
                comps.minute = store.state.settings.dailyNotifyMinute
                return Calendar.current.date(from: comps) ?? Date()
            },
            set: { date in
                let comps = Calendar.current.dateComponents([.hour, .minute], from: date)
                store.updateSettings {
                    $0.dailyNotifyHour = comps.hour ?? 8
                    $0.dailyNotifyMinute = comps.minute ?? 0
                }
            }
        )
    }

    var body: some View {
        NavigationStack {
            List {
                // 1. Lock Screen Widget & Daily Morning Notification
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        Label("鎖定螢幕小工具已內建", systemImage: "lock.rectangle.stack.fill")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundColor(.accentColor)
                        Text("長按 iPhone SE 3 鎖定畫面 → 自訂 → 點時間下方區域，即可加入「三語背單字」小工具。即使當天還沒打開 App，系統也會在背景自動更新今天的新單字。")
                            .font(.system(size: 12.5))
                            .foregroundColor(.secondary)

                        Button {
                            WidgetCenter.shared.reloadAllTimelines()
                            store.showToast("已通知鎖定螢幕小工具立即同步最新單字")
                        } label: {
                            Text("立即同步鎖屏小工具")
                                .font(.system(size: 14, weight: .semibold))
                                .frame(maxWidth: .infinity, minHeight: 40)
                                .background(Color.accentColor.opacity(0.14))
                                .foregroundColor(.accentColor)
                                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(.vertical, 4)

                    Toggle("每天早晨自動推送今日新單字到鎖屏", isOn: Binding(
                        get: { store.state.settings.dailyNotifyEnabled },
                        set: { enabled in
                            Task {
                                if enabled {
                                    let granted = await notifier.requestAuthorization()
                                    store.updateSettings { $0.dailyNotifyEnabled = granted }
                                    notifyFeedback = granted ? "已開啟每日鎖屏通知" : "請在 iPhone「設定 → 通知」允許權限"
                                } else {
                                    store.updateSettings { $0.dailyNotifyEnabled = false }
                                }
                            }
                        }
                    ))

                    if store.state.settings.dailyNotifyEnabled {
                        DatePicker("每日送達時間", selection: notifyTimeBinding, displayedComponents: .hourAndMinute)

                        Button {
                            Task {
                                let ok = await notifier.sendTestNotificationIn5Seconds(
                                    sampleCard: store.dueQueue.first ?? store.state.cards.first
                                )
                                notifyFeedback = ok
                                    ? "5 秒後推播，請按電源鍵鎖定螢幕測試！"
                                    : "通知權限尚未開啟，請到系統設定允許通知"
                            }
                        } label: {
                            Label("5 秒後測試鎖屏通知", systemImage: "bell.badge")
                                .font(.system(size: 14, weight: .semibold))
                        }
                    }

                    if let notifyFeedback {
                        Text(notifyFeedback)
                            .font(.system(size: 12))
                            .foregroundColor(.secondary)
                    }
                } header: {
                    Text("常駐鎖定螢幕 & 推播")
                }

                // 1.5 Morning 08:00 AM Quiz Pack
                Section {
                    let todayKey = DailyDropEngine.getLocalDateKey()
                    let isPackedToday = store.state.morningQuizPack?.packDate == todayKey
                    let totalPacked = store.state.morningQuizPack?.cardIds.count ?? 0
                    let completedPacked = store.state.morningQuizPack?.completedIds.count ?? 0

                    HStack {
                        Label("每日 08:00 小考自動打包", systemImage: "clock.badge.checkmark.fill")
                            .font(.system(size: 14, weight: .bold))
                            .foregroundColor(.accentColor)
                        Spacer()
                        Text(isPackedToday ? "08:00 已打包" : "將於 08:00 打包")
                            .font(.system(size: 11.5, weight: .semibold))
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background((isPackedToday ? Color.accentColor : Color.secondary).opacity(0.14))
                            .foregroundColor(isPackedToday ? .accentColor : .secondary)
                            .clipShape(Capsule())
                    }

                    if let pack = store.state.morningQuizPack {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text("進度：\(completedPacked) / \(totalPacked) 題")
                                    .font(.system(size: 13, weight: .semibold))
                                Spacer()
                                Text("複習 \(pack.reviewCardIds.count) + 新字 \(pack.newCardIds.count)")
                                    .font(.system(size: 12))
                                    .foregroundColor(.secondary)
                            }
                            ProgressView(value: totalPacked > 0 ? Double(completedPacked) / Double(totalPacked) : 0)
                        }
                    } else {
                        Text("每天早上 08:00 自動把所有到期複習單字與今日新字立即打包成考包，並對齊隔天 08:00 複習時間。")
                            .font(.system(size: 12))
                            .foregroundColor(.secondary)
                    }

                    Button {
                        store.repackMorningQuizNow()
                    } label: {
                        Text("立即打包目前待考單字")
                            .font(.system(size: 14, weight: .semibold))
                            .frame(maxWidth: .infinity, minHeight: 42)
                            .background(Color.accentColor)
                            .foregroundColor(.white)
                            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                    .buttonStyle(.plain)

                    if let markdown = store.quizPackMarkdown {
                        ShareLink(item: markdown, subject: Text("每日 08:00 三語小考卷")) {
                            Label("匯出／分享 08:00 小考卷", systemImage: "square.and.arrow.up")
                                .font(.system(size: 13.5, weight: .semibold))
                        }
                    }
                } header: {
                    Text("08:00 小考自動打包")
                }

                // 2. External Word Bank Random Dispatch
                Section {
                    let todayKey = DailyDropEngine.getLocalDateKey()
                    let droppedToday = store.state.dailyDrop.lastDropDate == todayKey

                    HStack {
                        Text("今日派發狀態")
                        Spacer()
                        Text(droppedToday ? "今日已派發" : "等待派發")
                            .font(.system(size: 12, weight: .semibold))
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background((droppedToday ? Color.green : Color.secondary).opacity(0.16))
                            .foregroundColor(droppedToday ? .green : .secondary)
                            .clipShape(Capsule())
                    }

                    VStack(alignment: .leading, spacing: 4) {
                        HStack {
                            Text("來源：\(store.state.settings.wordBankName)")
                                .font(.system(size: 13, weight: .semibold))
                                .lineLimit(1)
                            Spacer()
                            Text("共 \(store.externalPool.count) 字")
                                .font(.system(size: 12))
                                .foregroundColor(.secondary)
                        }
                        if let msg = store.wordBankSyncMessage {
                            Text(msg)
                                .font(.system(size: 11.5))
                                .foregroundColor(.secondary)
                        }
                    }

                    ForEach([Language.fr, .ja, .en]) { lang in
                        let rem = store.remainingBankCounts[lang] ?? 0
                        let total = store.bankTotalsByLang[lang] ?? 0
                        let profile = DailyDropEngine.computeAdaptiveProfile(
                            outcomes: store.state.recentOutcomes[lang.rawValue] ?? []
                        )
                        let topicStats = DailyDropEngine.topicCoverageStats(
                            cards: store.state.cards,
                            pool: store.externalPool,
                            language: lang
                        )
                        let modeTint: Color = profile.mode == .expand ? .green : (profile.mode == .consolidate ? .orange : .accentColor)

                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(lang.shortNameZh)
                                    .font(.system(size: 14, weight: .semibold))
                                Text(lang.levelLabel)
                                    .font(.system(size: 11))
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 2)
                                    .background(Color.primary.opacity(0.06))
                                    .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
                                Spacer()
                                Text("可抽 \(rem)/\(total)")
                                    .font(.system(size: 12.5))
                                    .foregroundColor(.secondary)
                            }
                            HStack {
                                let accText = profile.sampleCount > 0
                                    ? " · 近\(profile.sampleCount)題 \(Int((profile.recentAccuracy * 100).rounded()))%"
                                    : ""
                                Text("\(profile.labelZh)\(accText)")
                                    .font(.system(size: 10.5, weight: .semibold))
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 2)
                                    .background(modeTint.opacity(0.14))
                                    .foregroundColor(modeTint)
                                    .clipShape(RoundedRectangle(cornerRadius: 5, style: .continuous))
                                Spacer()
                                if topicStats.totalTopics > 0 {
                                    Text("已涉獵 \(topicStats.coveredTopics)/\(topicStats.totalTopics) 主題")
                                        .font(.system(size: 11))
                                        .foregroundColor(.secondary)
                                }
                            }
                        }
                        .padding(.vertical, 2)
                    }

                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text("外部字庫網址 (JSON / CSV)")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundColor(.secondary)
                            Spacer()
                            Button("恢復預設 GitHub") {
                                wordBankUrlInput = AppConfig.defaultWordBankURL
                                Task { await store.syncExternalWordBank(customURL: AppConfig.defaultWordBankURL) }
                            }
                            .font(.system(size: 12, weight: .semibold))
                        }

                        HStack(spacing: 8) {
                            TextField("https://.../wordbank.json", text: $wordBankUrlInput)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .font(.system(size: 12.5))
                                .textFieldStyle(.roundedBorder)

                            Button {
                                Task { await store.syncExternalWordBank(customURL: wordBankUrlInput) }
                            } label: {
                                if store.isSyncingWordBank {
                                    ProgressView()
                                        .controlSize(.small)
                                } else {
                                    Text("同步")
                                        .font(.system(size: 13, weight: .semibold))
                                }
                            }
                            .buttonStyle(.borderedProminent)
                            .disabled(store.isSyncingWordBank)
                        }
                    }

                    HStack(spacing: 8) {
                        Picker("匯入模式", selection: $importPoolReplace) {
                            Text("取代抽發池").tag(true)
                            Text("追加進抽發池").tag(false)
                        }
                        .pickerStyle(.segmented)

                        Button {
                            isImportingPool = true
                        } label: {
                            Label("匯入檔案", systemImage: "doc.badge.plus")
                                .font(.system(size: 12.5, weight: .semibold))
                        }
                        .buttonStyle(.bordered)
                    }

                    Toggle("每日自動隨機發配新單字", isOn: Binding(
                        get: { store.state.settings.autoDailyDrop },
                        set: { val in store.updateSettings { $0.autoDailyDrop = val } }
                    ))

                    Picker("每日每語隨機抽發量", selection: Binding(
                        get: { store.state.settings.dailyNewPerLang },
                        set: { val in store.updateSettings { $0.dailyNewPerLang = val } }
                    )) {
                        Text("每語 3 字/天").tag(3)
                        Text("每語 5 字/天").tag(5)
                        Text("每語 8 字/天").tag(8)
                    }
                    .pickerStyle(.segmented)

                    Button {
                        store.claimBonusWords(targetLanguage: nil)
                    } label: {
                        Text(
                            store.externalPool.isEmpty
                            ? "請先同步或匯入外部單字庫"
                            : store.remainingTotalBankCount == 0
                              ? "目前抽發池已全數抽發完畢"
                              : "立即隨機抽發一組（每語 +\(store.state.settings.dailyNewPerLang)）"
                        )
                        .font(.system(size: 14.5, weight: .semibold))
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(store.remainingTotalBankCount == 0 ? Color.gray.opacity(0.3) : Color.green)
                        .foregroundColor(.white)
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .disabled(store.remainingTotalBankCount == 0)

                    if !store.externalPool.isEmpty && store.remainingTotalBankCount == 0 {
                        Button("重置抽發紀錄（重新參與隨機抽發）") {
                            store.resetDeliveredHistory()
                        }
                        .font(.system(size: 13, weight: .semibold))
                    }
                } header: {
                    Text("外部單字庫隨機發配")
                }

                // 3. Study Statistics
                Section {
                    HStack {
                        Label("今日已複習 \(store.todayReviewedCount) 題", systemImage: "checkmark.seal.fill")
                            .foregroundColor(.accentColor)
                        Spacer()
                        Label("連續 \(store.streakDays) 天", systemImage: "flame.fill")
                            .foregroundColor(.orange)
                    }
                    .font(.system(size: 13.5, weight: .semibold))

                    ForEach([Language.fr, .ja, .en]) { lang in
                        let langCards = store.state.cards.filter { $0.language == lang }
                        let mastered = langCards.filter { $0.status == .mastered }.count
                        let learning = langCards.filter { $0.status == .learning }.count
                        let due = langCards.filter { $0.isDue() }.count
                        let total = langCards.count
                        let pct = total > 0 ? (Double(mastered) + Double(learning) * 0.4) / Double(total) : 0

                        VStack(alignment: .leading, spacing: 5) {
                            HStack {
                                Text(lang.displayName)
                                    .font(.system(size: 13.5, weight: .semibold))
                                Spacer()
                                Text("熟記 \(mastered)/\(total) · 待複習 \(due)")
                                    .font(.system(size: 12))
                                    .foregroundColor(.secondary)
                            }
                            ProgressView(value: min(1.0, pct))
                                .tint(lang == .fr ? .pink : (lang == .ja ? .orange : .blue))
                        }
                        .padding(.vertical, 2)
                    }
                } header: {
                    Text("學習統計")
                }

                // 4. Display & Native iOS Speech
                Section {
                    Picker("外觀模式", selection: Binding(
                        get: { store.state.settings.theme },
                        set: { val in store.updateSettings { $0.theme = val } }
                    )) {
                        ForEach(ThemeMode.allCases, id: \.self) { mode in
                            Text(mode.labelZh).tag(mode)
                        }
                    }
                    .pickerStyle(.segmented)

                    Toggle("日文正面預設顯示假名", isOn: Binding(
                        get: { store.state.settings.showJaFurigana },
                        set: { val in store.updateSettings { $0.showJaFurigana = val } }
                    ))

                    Toggle("切換單字卡自動發音", isOn: Binding(
                        get: { store.state.settings.autoSpeak },
                        set: { val in store.updateSettings { $0.autoSpeak = val } }
                    ))

                    Picker("語音朗讀速度", selection: Binding(
                        get: { store.state.settings.speechRate },
                        set: { val in store.updateSettings { $0.speechRate = val } }
                    )) {
                        Text("0.75x 慢速").tag(0.75)
                        Text("1.0x 標準").tag(1.0)
                        Text("1.15x 稍快").tag(1.15)
                    }
                    .pickerStyle(.segmented)

                    ForEach([Language.fr, .ja, .en]) { lang in
                        let voices = SpeechManager.shared.availableVoices(for: lang)
                        let autoVoice = SpeechManager.shared.resolvedVoice(for: lang)
                        let sample = lang == .fr ? "le soleil" : (lang == .ja ? "しゅうかん" : "average")

                        HStack(spacing: 8) {
                            Picker("\(lang.shortLabel) 發音人", selection: Binding(
                                get: { store.state.settings.preferredVoices[lang.rawValue] ?? "" },
                                set: { id in
                                    store.updateSettings { $0.preferredVoices[lang.rawValue] = id }
                                }
                            )) {
                                Text("自動最佳 (\(autoVoice?.name ?? "系統"))").tag("")
                                ForEach(voices, id: \.identifier) { voice in
                                    Text("\(voice.name) (\(voice.language))").tag(voice.identifier)
                                }
                            }

                            Button("試聽") {
                                SpeechManager.shared.speak(
                                    text: sample,
                                    language: lang,
                                    rateMultiplier: store.state.settings.speechRate,
                                    preferredIdentifier: store.state.settings.preferredVoices[lang.rawValue],
                                    targetKey: "preview"
                                )
                            }
                            .buttonStyle(.bordered)
                            .controlSize(.small)
                        }
                    }
                } header: {
                    Text("個人化與 iOS 原生語音")
                } footer: {
                    Text("提示：可在 iPhone「設定 → 輔助使用 → 語音內容 → 聲音」下載法／日／英文的 Siri 或加強版離線人聲，App 會自動優先採用。")
                }

                // 5. Reset
                Section {
                    Button(role: .destructive) {
                        confirmReset = true
                    } label: {
                        HStack {
                            Spacer()
                            Label("重置預設資料與學習進度", systemImage: "arrow.counterclockwise")
                            Spacer()
                        }
                    }
                }
            }
            .navigationTitle("設定與統計")
            .navigationBarTitleDisplayMode(.inline)
            .onAppear {
                if wordBankUrlInput.isEmpty {
                    wordBankUrlInput = store.state.settings.wordBankUrl
                }
            }
            .fileImporter(
                isPresented: $isImportingPool,
                allowedContentTypes: [.json, .commaSeparatedText]
            ) { result in
                if case .success(let url) = result,
                   url.startAccessingSecurityScopedResource() {
                    defer { url.stopAccessingSecurityScopedResource() }
                    if let data = try? Data(contentsOf: url) {
                        store.importExternalPoolData(data, filename: url.lastPathComponent, replace: importPoolReplace)
                    }
                }
            }
            .confirmationDialog(
                "確定要清除目前單字與學習紀錄並還原預設範例資料嗎？",
                isPresented: $confirmReset,
                titleVisibility: .visible
            ) {
                Button("確定重置", role: .destructive) {
                    store.resetDemo()
                }
                Button("取消", role: .cancel) {}
            }
        }
    }
}
