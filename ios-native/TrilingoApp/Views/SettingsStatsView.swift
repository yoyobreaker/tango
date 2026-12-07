import AVFoundation
import SwiftUI
import WidgetKit

struct SettingsStatsView: View {
    @ObservedObject var store: VocabStore
    @ObservedObject var notifier = NotificationManager.shared

    @State private var confirmReset = false
    @State private var notifyFeedback: String? = nil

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

                // 2. Daily Automatic Word Drip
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

                    ForEach([Language.fr, .ja, .en]) { lang in
                        let rem = store.remainingBankCounts[lang] ?? 0
                        let total = store.bankTotalsByLang[lang] ?? 0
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
                            Text("剩餘 \(rem)/\(total)")
                                .font(.system(size: 13))
                                .foregroundColor(.secondary)
                        }
                    }

                    Toggle("每日自動補充新單字", isOn: Binding(
                        get: { store.state.settings.autoDailyDrop },
                        set: { val in store.updateSettings { $0.autoDailyDrop = val } }
                    ))

                    Picker("每日每語配給量", selection: Binding(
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
                            store.remainingTotalBankCount == 0
                            ? "內建單字庫已全數領取完畢"
                            : "立即加領一組新單字（每語 +\(store.state.settings.dailyNewPerLang)）"
                        )
                        .font(.system(size: 14.5, weight: .semibold))
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(store.remainingTotalBankCount == 0 ? Color.gray.opacity(0.3) : Color.green)
                        .foregroundColor(.white)
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .disabled(store.remainingTotalBankCount == 0)
                } header: {
                    Text("每日固定新單字配給")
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
