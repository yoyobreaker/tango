import AppIntents
import SwiftUI
import WidgetKit

@available(iOS 17.0, *)
struct NextWidgetWordIntent: AppIntent {
    static var title: LocalizedStringResource = "切換下一個單字"
    static var description = IntentDescription("在三語背單字小工具切換下一個待複習單字")

    func perform() async throws -> some IntentResult {
        let defaults = UserDefaults(suiteName: AppConfig.appGroupID)
        let current = defaults?.integer(forKey: "widget_word_offset") ?? 0
        defaults?.set(current + 1, forKey: "widget_word_offset")
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

struct TrilingoWidgetEntry: TimelineEntry {
    let date: Date
    let card: VocabCard
    let dueCount: Int
    let indexInRotation: Int
    let totalRotation: Int
}

struct TrilingoWidgetProvider: TimelineProvider {
    func placeholder(in context: Context) -> TrilingoWidgetEntry {
        TrilingoWidgetEntry(
            date: Date(),
            card: VocabCard(
                id: "fr-soleil",
                language: .fr,
                word: "soleil",
                meaningZh: "太陽；陽光",
                pos: "n.m.",
                example: "Le soleil brille doucement ce matin.",
                exampleZh: "今天早上的陽光溫柔地照耀著。",
                article: "le",
                gender: .m
            ),
            dueCount: 9,
            indexInRotation: 0,
            totalRotation: 9
        )
    }

    func getSnapshot(in context: Context, completion: @escaping (TrilingoWidgetEntry) -> Void) {
        let entries = buildEntries(startingAt: Date(), limit: 1)
        completion(entries.first ?? placeholder(in: context))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TrilingoWidgetEntry>) -> Void) {
        let now = Date()
        let entries = buildEntries(startingAt: now, limit: 16)
        // Wake up right at 08:00 AM (or in 4 hours, whichever comes first) to pack morning quiz words immediately
        let calendar = Calendar.current
        let todayEightAM = Date(
            timeIntervalSince1970: SRSEngine.morningEightAMMs(daysOffset: 0, nowMs: now.timeIntervalSince1970 * 1000) / 1000
        )
        let tomorrowEightAM = Date(
            timeIntervalSince1970: SRSEngine.morningEightAMMs(daysOffset: 1, nowMs: now.timeIntervalSince1970 * 1000) / 1000
        )
        let nextEightAM = now < todayEightAM ? todayEightAM : tomorrowEightAM
        let fourHoursLater = calendar.date(byAdding: .hour, value: 4, to: now) ?? nextEightAM
        let refreshAt = min(nextEightAM, fourHoursLater)
        let timeline = Timeline(entries: entries, policy: .after(refreshAt))
        completion(timeline)
    }

    private func buildEntries(startingAt now: Date, limit: Int) -> [TrilingoWidgetEntry] {
        // Automatically delivers & packs today's 08:00 AM quiz words even before the user opens the app!
        let (state, _, _) = SharedStorage.shared.loadAndPackMorningQuizIfNeeded(date: now)
        let nowMs = now.timeIntervalSince1970 * 1000

        let todayKey = DailyDropEngine.getLocalDateKey(date: now)
        var packedPending: [VocabCard] = []
        if let pack = state.morningQuizPack, pack.packDate == todayKey {
            let completed = Set(pack.completedIds)
            let map = Dictionary(uniqueKeysWithValues: state.cards.map { ($0.id, $0) })
            packedPending = pack.cardIds.compactMap { id in
                guard !completed.contains(id) else { return nil }
                return map[id]
            }
        }

        let due = !packedPending.isEmpty
            ? packedPending
            : state.cards
                .filter { $0.isDue(nowMs: nowMs) }
                .sorted { $0.createdAt > $1.createdAt }

        let pool = due.isEmpty ? state.cards : due
        guard !pool.isEmpty else {
            return []
        }

        let offset = UserDefaults(suiteName: AppConfig.appGroupID)?.integer(forKey: "widget_word_offset") ?? 0
        var entries: [TrilingoWidgetEntry] = []

        for step in 0..<limit {
            let entryDate = Calendar.current.date(byAdding: .minute, value: step * 15, to: now) ?? now
            let idx = (step + offset) % pool.count
            entries.append(
                TrilingoWidgetEntry(
                    date: entryDate,
                    card: pool[idx],
                    dueCount: due.count,
                    indexInRotation: idx,
                    totalRotation: pool.count
                )
            )
        }
        return entries
    }
}

struct TrilingoWidgetEntryView: View {
    @Environment(\.widgetFamily) private var family
    let entry: TrilingoWidgetEntry

    var body: some View {
        Group {
            switch family {
            case .accessoryRectangular:
                accessoryRectangularView
            case .accessoryInline:
                accessoryInlineView
            case .accessoryCircular:
                accessoryCircularView
            case .systemMedium:
                mediumHomeView
            default:
                smallHomeView
            }
        }
        .widgetURL(URL(string: "\(AppConfig.urlScheme)://card/\(entry.card.id)"))
    }

    // MARK: - Lock Screen Rectangular (below iPhone SE 3 clock)
    private var accessoryRectangularView: some View {
        VStack(alignment: .leading, spacing: 1.5) {
            HStack(spacing: 4) {
                Text(entry.card.widgetMetaLine)
                    .font(.system(size: 10.5, weight: .bold))
                    .foregroundColor(.secondary)
                    .lineLimit(1)
                Spacer(minLength: 2)
                if entry.dueCount > 0 {
                    Text("待\(entry.dueCount)")
                        .font(.system(size: 9.5, weight: .semibold))
                        .foregroundColor(.secondary)
                }
            }

            Text(entry.card.primaryDisplayLine)
                .font(.system(size: 15, weight: .bold))
                .minimumScaleFactor(0.7)
                .lineLimit(1)

            Text(entry.card.meaningZh)
                .font(.system(size: 12, weight: .medium))
                .foregroundColor(.secondary)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .widgetBackgroundCompat {
            Color.clear
        }
    }

    // MARK: - Lock Screen Top Inline (above clock)
    private var accessoryInlineView: some View {
        Text("[\(entry.card.language.shortLabel)] \(entry.card.primaryDisplayLine) · \(entry.card.meaningZh)")
            .lineLimit(1)
    }

    // MARK: - Lock Screen Circular
    private var accessoryCircularView: some View {
        ZStack {
            if #available(iOS 16.0, *) {
                AccessoryWidgetBackground()
            }
            VStack(spacing: 0) {
                Text(entry.card.language.shortLabel)
                    .font(.system(size: 10, weight: .bold))
                Text("\(entry.dueCount)")
                    .font(.system(size: 18, weight: .heavy))
            }
        }
        .widgetBackgroundCompat { Color.clear }
    }

    // MARK: - Home Screen Small
    private var smallHomeView: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(entry.card.widgetMetaLine)
                    .font(.system(size: 11, weight: .bold))
                    .foregroundColor(accentColor(for: entry.card))
                    .lineLimit(1)
                Spacer()
                if #available(iOS 17.0, *) {
                    Button(intent: NextWidgetWordIntent()) {
                        Image(systemName: "arrow.clockwise")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundColor(.secondary)
                    }
                    .buttonStyle(.plain)
                }
            }

            Spacer(minLength: 2)

            Text(entry.card.primaryDisplayLine)
                .font(.system(size: 20, weight: .bold))
                .minimumScaleFactor(0.65)
                .lineLimit(2)

            Text(entry.card.meaningZh)
                .font(.system(size: 13.5, weight: .medium))
                .foregroundColor(.secondary)
                .lineLimit(2)

            Spacer(minLength: 2)

            Text("待複習 \(entry.dueCount) 字")
                .font(.system(size: 10.5, weight: .semibold))
                .foregroundColor(.secondary)
        }
        .padding(14)
        .widgetBackgroundCompat {
            Color(uiColor: .secondarySystemGroupedBackground)
        }
    }

    // MARK: - Home Screen Medium
    private var mediumHomeView: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 5) {
                Text(entry.card.widgetMetaLine)
                    .font(.system(size: 11, weight: .bold))
                    .foregroundColor(accentColor(for: entry.card))
                Text(entry.card.primaryDisplayLine)
                    .font(.system(size: 22, weight: .bold))
                    .minimumScaleFactor(0.7)
                    .lineLimit(1)
                Text(entry.card.meaningZh)
                    .font(.system(size: 14, weight: .semibold))
                    .lineLimit(2)
                Spacer(minLength: 2)
                if !entry.card.example.isEmpty {
                    Text(entry.card.example)
                        .font(.system(size: 11.5))
                        .foregroundColor(.secondary)
                        .lineLimit(2)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            VStack(alignment: .trailing) {
                if #available(iOS 17.0, *) {
                    Button(intent: NextWidgetWordIntent()) {
                        Label("換一字", systemImage: "arrow.triangle.2.circlepath")
                            .font(.system(size: 11.5, weight: .semibold))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(Color.accentColor.opacity(0.14))
                            .foregroundColor(.accentColor)
                            .clipShape(Capsule())
                    }
                    .buttonStyle(.plain)
                }
                Spacer()
                Text("待複習\n\(entry.dueCount) 字")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundColor(.secondary)
                    .multilineTextAlignment(.trailing)
            }
        }
        .padding(14)
        .widgetBackgroundCompat {
            Color(uiColor: .secondarySystemGroupedBackground)
        }
    }

    private func accentColor(for card: VocabCard) -> Color {
        switch card.language {
        case .fr: return card.gender == .f ? .pink : .blue
        case .ja: return .orange
        case .en: return .blue
        }
    }
}

private extension View {
    @ViewBuilder
    func widgetBackgroundCompat<Background: View>(
        @ViewBuilder _ background: () -> Background
    ) -> some View {
        if #available(iOS 17.0, *) {
            self.containerBackground(for: .widget, content: background)
        } else {
            self.background(background())
        }
    }
}

struct TrilingoWidget: Widget {
    let kind = "TrilingoLockWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: TrilingoWidgetProvider()) { entry in
            TrilingoWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("三語背單字")
        .description("每天自動送入法／日／英新單字到鎖定畫面與主畫面，點擊直接開卡背誦。")
        .supportedFamilies([
            .accessoryRectangular,
            .accessoryInline,
            .accessoryCircular,
            .systemSmall,
            .systemMedium,
        ])
    }
}
