import SwiftUI

struct CardFormSheet: View {
    @Environment(\.dismiss) private var dismiss

    let editingCard: VocabCard?
    let onSave: (VocabCard) -> Void

    @State private var language: Language
    @State private var word: String
    @State private var meaningZh: String
    @State private var pos: String
    @State private var article: String
    @State private var gender: FrenchGender
    @State private var reading: String
    @State private var furigana: String
    @State private var phonetic: String
    @State private var example: String
    @State private var exampleZh: String

    init(defaultLanguage: Language, editingCard: VocabCard?, onSave: @escaping (VocabCard) -> Void) {
        self.editingCard = editingCard
        self.onSave = onSave
        let lang = editingCard?.language ?? defaultLanguage
        _language = State(initialValue: lang)
        _word = State(initialValue: editingCard?.word ?? "")
        _meaningZh = State(initialValue: editingCard?.meaningZh ?? "")
        _pos = State(initialValue: editingCard?.pos ?? "")
        _article = State(initialValue: editingCard?.article ?? (lang == .fr ? "le" : ""))
        _gender = State(initialValue: editingCard?.gender ?? .m)
        _reading = State(initialValue: editingCard?.reading ?? "")
        _furigana = State(initialValue: editingCard?.furigana ?? "")
        _phonetic = State(initialValue: editingCard?.phonetic ?? "")
        _example = State(initialValue: editingCard?.example ?? "")
        _exampleZh = State(initialValue: editingCard?.exampleZh ?? "")
    }

    private var canSave: Bool {
        !word.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty &&
        !meaningZh.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("語言") {
                    Picker("語言", selection: $language) {
                        ForEach(Language.allCases) { lang in
                            Text(lang.displayName).tag(lang)
                        }
                    }
                    .pickerStyle(.segmented)
                }

                if language == .fr {
                    Section("法文陰陽性") {
                        TextField("冠詞 (le / la / l')", text: $article)
                            .textInputAutocapitalization(.never)
                        Picker("詞性性別", selection: $gender) {
                            Text("陽性 m.").tag(FrenchGender.m)
                            Text("陰性 f.").tag(FrenchGender.f)
                            Text("無").tag(FrenchGender.none)
                        }
                        .pickerStyle(.segmented)
                    }
                }

                Section("單字內容") {
                    TextField("單字 *", text: $word)
                        .textInputAutocapitalization(.never)
                    TextField("中文意思 *", text: $meaningZh)
                    TextField("詞性 (例：n.m. / 名詞 / adj.)", text: $pos)
                        .textInputAutocapitalization(.never)

                    if language == .ja {
                        TextField("假名讀音 (例：しゅうかん)", text: $reading)
                        TextField("振假名標記 (例：習[しゅう]慣[かん])", text: $furigana)
                    } else if language == .en {
                        TextField("KK / IPA 音標", text: $phonetic)
                            .textInputAutocapitalization(.never)
                    }
                }

                Section("例句") {
                    TextField("原文例句", text: $example, axis: .vertical)
                        .lineLimit(2...4)
                    TextField("例句中文翻譯", text: $exampleZh, axis: .vertical)
                        .lineLimit(2...4)
                }
            }
            .navigationTitle(editingCard == nil ? "新增單字" : "編輯單字")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("取消") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("儲存") {
                        saveAndClose()
                    }
                    .disabled(!canSave)
                }
            }
        }
    }

    private func saveAndClose() {
        let nowMs = Date().timeIntervalSince1970 * 1000
        let cleanWord = word.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanZh = meaningZh.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanArticle = article.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanReading = reading.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanFurigana = furigana.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanPhonetic = phonetic.trimmingCharacters(in: .whitespacesAndNewlines)

        let card = VocabCard(
            id: editingCard?.id ?? "\(language.rawValue)-\(Int(nowMs))-\(Int.random(in: 100...999))",
            language: language,
            word: cleanWord,
            meaningZh: cleanZh,
            pos: pos.trimmingCharacters(in: .whitespacesAndNewlines),
            example: example.trimmingCharacters(in: .whitespacesAndNewlines),
            exampleZh: exampleZh.trimmingCharacters(in: .whitespacesAndNewlines),
            article: language == .fr && !cleanArticle.isEmpty ? cleanArticle : nil,
            gender: language == .fr ? gender : nil,
            reading: language == .ja && !cleanReading.isEmpty ? cleanReading : nil,
            furigana: language == .ja && !cleanFurigana.isEmpty ? cleanFurigana : nil,
            phonetic: language == .en && !cleanPhonetic.isEmpty ? cleanPhonetic : nil,
            srs: editingCard?.srs ?? SRSData(),
            createdAt: editingCard?.createdAt ?? nowMs,
            updatedAt: nowMs
        )
        onSave(card)
        dismiss()
    }
}
