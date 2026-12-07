import SwiftUI
import UniformTypeIdentifiers

struct BackupDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var data: Data

    init(data: Data) {
        self.data = data
    }

    init(configuration: ReadConfiguration) throws {
        self.data = configuration.file.regularFileContents ?? Data()
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}

struct LibraryView: View {
    @ObservedObject var store: VocabStore

    @State private var query = ""
    @State private var statusFilter: StatusFilter = .all
    @State private var isPresentingAdd = false
    @State private var editingCard: VocabCard? = nil
    @State private var isExporting = false
    @State private var isImporting = false
    @State private var exportDoc: BackupDocument? = nil

    enum StatusFilter: String, CaseIterable, Identifiable {
        case all = "全部"
        case new = "未背"
        case learning = "學習中"
        case mastered = "已熟記"
        var id: String { rawValue }
    }

    private var languageCards: [VocabCard] {
        store.state.cards.filter { $0.language == store.activeLanguage }
    }

    private var filteredCards: [VocabCard] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return languageCards.filter { card in
            switch statusFilter {
            case .all: break
            case .new: if card.status != .new { return false }
            case .learning: if card.status != .learning { return false }
            case .mastered: if card.status != .mastered { return false }
            }
            if q.isEmpty { return true }
            let hay = [
                card.word,
                card.article ?? "",
                card.reading ?? "",
                card.phonetic ?? "",
                card.meaningZh,
                card.example,
            ]
            .joined(separator: " ")
            .lowercased()
            return hay.contains(q)
        }
    }

    private func count(for filter: StatusFilter) -> Int {
        switch filter {
        case .all: return languageCards.count
        case .new: return languageCards.filter { $0.status == .new }.count
        case .learning: return languageCards.filter { $0.status == .learning }.count
        case .mastered: return languageCards.filter { $0.status == .mastered }.count
        }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 8) {
                // Status Filter Pills
                HStack(spacing: 6) {
                    ForEach(StatusFilter.allCases) { filter in
                        let selected = statusFilter == filter
                        Button {
                            statusFilter = filter
                        } label: {
                            HStack(spacing: 3) {
                                Text(filter.rawValue)
                                Text("\(count(for: filter))")
                                    .opacity(selected ? 0.9 : 0.6)
                            }
                            .font(.system(size: 12, weight: .semibold))
                            .frame(maxWidth: .infinity, minHeight: 32)
                            .background(selected ? Color.accentColor : Color(uiColor: .secondarySystemGroupedBackground))
                            .foregroundColor(selected ? .white : .secondary)
                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 14)

                List {
                    if filteredCards.isEmpty {
                        Text("沒有符合條件的單字，點擊右上角「＋」新增。")
                            .font(.system(size: 14))
                            .foregroundColor(.secondary)
                            .frame(maxWidth: .infinity, alignment: .center)
                            .padding(.vertical, 24)
                            .listRowBackground(Color.clear)
                    } else {
                        ForEach(filteredCards) { card in
                            HStack(spacing: 10) {
                                VStack(alignment: .leading, spacing: 3) {
                                    headline(for: card)
                                    HStack(spacing: 6) {
                                        Text(card.status.labelZh)
                                            .font(.system(size: 10.5, weight: .semibold))
                                            .padding(.horizontal, 6)
                                            .padding(.vertical, 2)
                                            .background(statusTint(card.status).opacity(0.14))
                                            .foregroundColor(statusTint(card.status))
                                            .clipShape(RoundedRectangle(cornerRadius: 5, style: .continuous))
                                        if card.srs.intervalDays > 0 {
                                            Text("\(card.srs.intervalDays)天")
                                                .font(.system(size: 10.5, weight: .semibold))
                                                .padding(.horizontal, 6)
                                                .padding(.vertical, 2)
                                                .background(Color.accentColor.opacity(0.12))
                                                .foregroundColor(.accentColor)
                                                .clipShape(RoundedRectangle(cornerRadius: 5, style: .continuous))
                                        }
                                        if let topic = card.topic, !topic.isEmpty {
                                            let lvl = card.difficulty.map { "·L\($0)" } ?? ""
                                            Text("\(topic)\(lvl)")
                                                .font(.system(size: 10, weight: .medium))
                                                .padding(.horizontal, 5)
                                                .padding(.vertical, 2)
                                                .background(Color.primary.opacity(0.06))
                                                .foregroundColor(.secondary)
                                                .clipShape(RoundedRectangle(cornerRadius: 5, style: .continuous))
                                        }
                                        if !card.pos.isEmpty {
                                            Text(card.pos)
                                                .font(.system(size: 11))
                                                .foregroundColor(.secondary)
                                        }
                                        Text(card.meaningZh)
                                            .font(.system(size: 13.5))
                                            .foregroundColor(.secondary)
                                            .lineLimit(1)
                                    }
                                }
                                Spacer()
                                Button {
                                    store.speakWord(card)
                                } label: {
                                    Image(systemName: "speaker.wave.2.fill")
                                        .font(.system(size: 14))
                                        .frame(width: 36, height: 36)
                                        .background(Color(uiColor: .systemGroupedBackground))
                                        .foregroundColor(.accentColor)
                                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                                }
                                .buttonStyle(.plain)
                            }
                            .contentShape(Rectangle())
                            .onTapGesture {
                                editingCard = card
                            }
                            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                Button(role: .destructive) {
                                    store.deleteCard(id: card.id)
                                } label: {
                                    Label("刪除", systemImage: "trash")
                                }
                            }
                        }
                    }
                }
                .listStyle(.insetGrouped)
            }
            .background(Color(uiColor: .systemGroupedBackground))
            .navigationTitle("\(store.activeLanguage.shortLabel) 單字庫")
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, prompt: "搜尋單字或中文...")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Picker("語言", selection: Binding(
                        get: { store.activeLanguage },
                        set: { store.selectLanguage($0) }
                    )) {
                        ForEach(Language.allCases) { lang in
                            Text(lang.shortLabel).tag(lang)
                        }
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 150)
                }

                ToolbarItemGroup(placement: .topBarTrailing) {
                    Menu {
                        Button {
                            if let data = try? store.exportJSONData() {
                                exportDoc = BackupDocument(data: data)
                                isExporting = true
                            }
                        } label: {
                            Label("匯出 JSON 備份", systemImage: "square.and.arrow.up")
                        }
                        Button {
                            isImporting = true
                        } label: {
                            Label("匯入 JSON 單字庫", systemImage: "square.and.arrow.down")
                        }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                    }

                    Button {
                        isPresentingAdd = true
                    } label: {
                        Image(systemName: "plus")
                    }
                }
            }
            .sheet(isPresented: $isPresentingAdd) {
                CardFormSheet(defaultLanguage: store.activeLanguage, editingCard: nil) { saved in
                    store.saveCard(saved)
                }
            }
            .sheet(item: $editingCard) { card in
                CardFormSheet(defaultLanguage: card.language, editingCard: card) { saved in
                    store.saveCard(saved)
                }
            }
            .fileExporter(
                isPresented: $isExporting,
                document: exportDoc,
                contentType: .json,
                defaultFilename: "trilingo-backup"
            ) { _ in }
            .fileImporter(
                isPresented: $isImporting,
                allowedContentTypes: [.json]
            ) { result in
                if case .success(let url) = result,
                   url.startAccessingSecurityScopedResource() {
                    defer { url.stopAccessingSecurityScopedResource() }
                    if let data = try? Data(contentsOf: url),
                       let imported = try? store.parseImportedJSON(data: data) {
                        store.importCards(imported, replace: false)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func headline(for card: VocabCard) -> some View {
        switch card.language {
        case .fr:
            let art = (card.article ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let sep = (art.hasSuffix("'") || art.hasSuffix("’")) ? "" : " "
            let color: Color = card.gender == .m ? .blue : (card.gender == .f ? .pink : .secondary)
            if art.isEmpty {
                Text(card.word).font(.system(size: 17, weight: .bold))
            } else {
                (Text("\(art)\(sep)").foregroundColor(color).fontWeight(.heavy) + Text(card.word).fontWeight(.bold))
                    .font(.system(size: 17))
            }
        case .ja:
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(card.word).font(.system(size: 17, weight: .bold))
                if let r = card.reading, !r.isEmpty {
                    Text(r).font(.system(size: 12.5, weight: .medium)).foregroundColor(.accentColor)
                }
            }
        case .en:
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(card.word).font(.system(size: 17, weight: .bold))
                if let p = card.phonetic, !p.isEmpty {
                    Text(p).font(.system(size: 12, design: .monospaced)).foregroundColor(.secondary)
                }
            }
        }
    }

    private func statusTint(_ status: CardStatus) -> Color {
        switch status {
        case .new: return .secondary
        case .learning: return .orange
        case .mastered: return .green
        }
    }
}
