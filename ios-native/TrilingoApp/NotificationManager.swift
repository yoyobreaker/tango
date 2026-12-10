import Foundation
import UserNotifications

@MainActor
final class NotificationManager: ObservableObject {
    static let shared = NotificationManager()

    @Published private(set) var authStatus: UNAuthorizationStatus = .notDetermined

    private let center = UNUserNotificationCenter.current()
    private let dailyPrefix = "trilingo-daily-"

    func refreshAuthorizationStatus() async {
        let settings = await center.notificationSettings()
        authStatus = settings.authorizationStatus
    }

    func requestAuthorization() async -> Bool {
        do {
            let granted = try await center.requestAuthorization(options: [.alert, .sound, .badge])
            await refreshAuthorizationStatus()
            return granted
        } catch {
            return false
        }
    }

    /// Pre-schedules the next 7 days of morning Lock Screen notifications using real
    /// upcoming FR/JA/EN words from the bank so words arrive on the Lock Screen
    /// even before the user opens the app.
    func rescheduleUpcomingDailyNotifications(
        state: PersistedState,
        bank: [DailyBankItem]
    ) async {
        let pending = await center.pendingNotificationRequests()
        let oldIds = pending
            .map(\.identifier)
            .filter { $0.hasPrefix(dailyPrefix) }
        if !oldIds.isEmpty {
            center.removePendingNotificationRequests(withIdentifiers: oldIds)
        }

        guard state.settings.dailyNotifyEnabled else { return }

        let settings = await center.notificationSettings()
        authStatus = settings.authorizationStatus
        if settings.authorizationStatus != .authorized && settings.authorizationStatus != .provisional {
            return
        }

        let calendar = Calendar.current
        let now = Date()
        let todayStart = calendar.startOfDay(for: now)

        for dayOffset in 0..<7 {
            guard let targetDay = calendar.date(byAdding: .day, value: dayOffset, to: todayStart) else { continue }
            var comps = calendar.dateComponents([.year, .month, .day], from: targetDay)
            comps.hour = state.settings.dailyNotifyHour
            comps.minute = state.settings.dailyNotifyMinute
            comps.second = 0

            guard let fireDate = calendar.date(from: comps), fireDate > now else { continue }

            let fireMs = fireDate.timeIntervalSince1970 * 1000
            let dueReviewCount = state.cards.filter { $0.srs.dueAt <= fireMs }.count
            let batch = DailyDropEngine.previewUpcomingDailyBatch(
                cards: state.cards,
                deliveredIds: state.dailyDrop.deliveredIds,
                bank: bank,
                countPerLang: state.settings.dailyNewPerLang,
                dayOffset: dayOffset
            )
            let totalCount = dueReviewCount + batch.count
            guard totalCount > 0 else { continue }

            let frSample = batch.first(where: { $0.language == .fr })
            let jaSample = batch.first(where: { $0.language == .ja })
            let enSample = batch.first(where: { $0.language == .en })

            var lines: [String] = ["複習 \(dueReviewCount) 題 + 今日新字 \(batch.count) 題"]
            if let fr = frSample {
                let art = fr.article.map { $0.hasSuffix("'") ? $0 : "\($0) " } ?? ""
                lines.append("🇫🇷 \(art)\(fr.word)：\(fr.meaningZh)")
            }
            if let ja = jaSample {
                lines.append("🇯🇵 \(ja.word)（\(ja.reading ?? "")）：\(ja.meaningZh)")
            }
            if let en = enSample {
                lines.append("🇺🇸 \(en.word)：\(en.meaningZh)")
            }

            let content = UNMutableNotificationContent()
            content.title = "⏰ 08:00 小考包已打包完成（共 \(totalCount) 題）"
            content.body = lines.joined(separator: "\n")
            content.sound = .default

            let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
            let id = "\(dailyPrefix)\(DailyDropEngine.getLocalDateKey(date: targetDay))"
            let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
            try? await center.add(request)
        }
    }

    func sendTestNotificationIn5Seconds(sampleCard: VocabCard?) async -> Bool {
        let granted = await requestAuthorization()
        guard granted else { return false }

        let content = UNMutableNotificationContent()
        if let card = sampleCard {
            content.title = "三語單字鎖屏提醒 · \(card.language.shortLabel)"
            content.body = "\(card.primaryDisplayLine) — \(card.meaningZh)"
        } else {
            content.title = "三語單字鎖屏提醒"
            content.body = "每天早上準時把法／日／英新單字送到你的鎖定畫面！"
        }
        content.sound = .default

        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 5, repeats: false)
        let req = UNNotificationRequest(
            identifier: "trilingo-test-\(Int(Date().timeIntervalSince1970))",
            content: content,
            trigger: trigger
        )
        try? await center.add(req)
        return true
    }
}
