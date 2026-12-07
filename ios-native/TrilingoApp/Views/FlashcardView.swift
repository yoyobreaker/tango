import SwiftUI

struct FlashcardView: View {
    let card: VocabCard
    let isFlipped: Bool
    let showJaFurigana: Bool
    let speakingTarget: String?
    let onFlip: () -> Void
    let onSpeakExample: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            // Top Badges
            HStack(spacing: 6) {
                languagePill
                if card.language == .fr, let gender = card.gender, gender != .none {
                    genderPill(gender)
                }
                if let topic = card.topic, !topic.isEmpty {
                    let level = card.difficulty.map { " · L\($0)" } ?? ""
                    Text("\(topic)\(level)")
                        .font(.system(size: 10.5, weight: .semibold))
                        .padding(.horizontal, 7)
                        .padding(.vertical, 3)
                        .background(Color.primary.opacity(0.06))
                        .foregroundColor(.secondary)
                        .clipShape(Capsule())
                }
                Spacer()
                statusPill
            }

            Spacer(minLength: 8)

            if !isFlipped {
                frontBody
            } else {
                backBody
            }

            Spacer(minLength: 8)

            // Card Footer Hint
            Text(
                isFlipped
                ? "點擊卡片可翻回正面 · \(card.primaryDisplayLine)"
                : "點擊卡片翻面查看讀音與例句"
            )
            .font(.system(size: 11.5))
            .foregroundColor(.secondary)
            .lineLimit(1)
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(
            RoundedRectangle(cornerRadius: 24, style: .continuous)
                .fill(Color(uiColor: .secondarySystemGroupedBackground))
                .shadow(color: Color.black.opacity(0.06), radius: 12, x: 0, y: 4)
        )
        .overlay(
            RoundedRectangle(cornerRadius: 24, style: .continuous)
                .stroke(Color.primary.opacity(0.06), lineWidth: 1)
        )
        .contentShape(Rectangle())
        .onTapGesture {
            onFlip()
        }
    }

    // MARK: - Front
    @ViewBuilder
    private var frontBody: some View {
        VStack(spacing: 10) {
            switch card.language {
            case .fr:
                frenchHeadline(size: 32)
                    .multilineTextAlignment(.center)
            case .ja:
                if showJaFurigana {
                    FuriganaDisplayView(
                        word: card.word,
                        reading: card.reading,
                        furigana: card.furigana,
                        fontSize: 34
                    )
                } else {
                    Text(card.word)
                        .font(.system(size: 34, weight: .bold))
                        .multilineTextAlignment(.center)
                }
            case .en:
                Text(card.word)
                    .font(.system(size: 32, weight: .bold))
                    .multilineTextAlignment(.center)
                if let phonetic = card.phonetic, !phonetic.isEmpty {
                    Text(phonetic)
                        .font(.system(size: 16, design: .monospaced))
                        .foregroundColor(.secondary)
                }
            }
        }
        .padding(.horizontal, 8)
    }

    // MARK: - Back
    @ViewBuilder
    private var backBody: some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    switch card.language {
                    case .fr:
                        frenchHeadline(size: 22)
                    case .ja:
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(card.word)
                                .font(.system(size: 22, weight: .bold))
                            if let reading = card.reading, !reading.isEmpty {
                                Text(reading)
                                    .font(.system(size: 16, weight: .semibold))
                                    .foregroundColor(.accentColor)
                            }
                        }
                    case .en:
                        VStack(alignment: .leading, spacing: 2) {
                            Text(card.word)
                                .font(.system(size: 22, weight: .bold))
                            if let phonetic = card.phonetic, !phonetic.isEmpty {
                                Text(phonetic)
                                    .font(.system(size: 13, design: .monospaced))
                                    .foregroundColor(.secondary)
                            }
                        }
                    }

                    Spacer()

                    if !card.pos.isEmpty {
                        Text(card.pos)
                            .font(.system(size: 12, weight: .semibold))
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(Color.primary.opacity(0.06))
                            .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                    }
                }

                Divider()

                VStack(alignment: .leading, spacing: 3) {
                    Text("中文意思")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundColor(.secondary)
                    Text(card.meaningZh)
                        .font(.system(size: 21, weight: .bold))
                        .fixedSize(horizontal: false, vertical: true)
                }

                if !card.example.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack(alignment: .top, spacing: 8) {
                            Text(card.example)
                                .font(.system(size: 14, weight: .medium))
                                .fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 4)
                            Button(action: onSpeakExample) {
                                Image(systemName: "speaker.wave.2.fill")
                                    .font(.system(size: 14, weight: .semibold))
                                    .frame(width: 36, height: 36)
                                    .background(
                                        speakingTarget == "example"
                                        ? Color.accentColor
                                        : Color(uiColor: .secondarySystemGroupedBackground)
                                    )
                                    .foregroundColor(
                                        speakingTarget == "example" ? .white : .accentColor
                                    )
                                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                            }
                            .buttonStyle(.plain)
                        }

                        if !card.exampleZh.isEmpty {
                            Text(card.exampleZh)
                                .font(.system(size: 12.5))
                                .foregroundColor(.secondary)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .padding(12)
                    .background(
                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                            .fill(Color(uiColor: .systemGroupedBackground))
                    )
                }
            }
        }
    }

    // MARK: - Helpers
    private func frenchHeadline(size: CGFloat) -> Text {
        let article = (card.article ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let articleColor: Color = switch card.gender {
        case .m: Color(red: 0.0, green: 0.478, blue: 1.0)
        case .f: Color(red: 1.0, green: 0.176, blue: 0.333)
        default: .secondary
        }
        if article.isEmpty {
            return Text(card.word).font(.system(size: size, weight: .bold))
        }
        let sep = (article.hasSuffix("'") || article.hasSuffix("’")) ? "" : " "
        return Text("\(article)\(sep)")
            .font(.system(size: size, weight: .heavy))
            .foregroundColor(articleColor)
        + Text(card.word)
            .font(.system(size: size, weight: .bold))
    }

    private var languagePill: some View {
        let (title, tint): (String, Color) = switch card.language {
        case .fr: ("FR 法文", .indigo)
        case .ja: ("JA 日本語", .orange)
        case .en: ("EN English", .blue)
        }
        return Text(title)
            .font(.system(size: 11, weight: .bold))
            .padding(.horizontal, 9)
            .padding(.vertical, 4)
            .background(tint.opacity(0.14))
            .foregroundColor(tint)
            .clipShape(Capsule())
    }

    private func genderPill(_ gender: FrenchGender) -> some View {
        let isMasc = gender == .m
        let tint: Color = isMasc
            ? Color(red: 0.0, green: 0.478, blue: 1.0)
            : Color(red: 1.0, green: 0.176, blue: 0.333)
        return Text(isMasc ? "陽性 m." : "陰性 f.")
            .font(.system(size: 11, weight: .bold))
            .padding(.horizontal, 9)
            .padding(.vertical, 4)
            .background(tint.opacity(0.14))
            .foregroundColor(tint)
            .clipShape(Capsule())
    }

    private var statusPill: some View {
        let isRecallDue = card.isMasteredRecallDue()
        let tint: Color = switch card.status {
        case .new: .secondary
        case .learning: .orange
        case .mastered: .green
        }
        let label: String = if isRecallDue {
            "熟記回訪"
        } else if card.status == .learning && card.srs.intervalDays > 0 {
            "學習中 · \(card.srs.intervalDays)天階"
        } else {
            card.status.labelZh
        }
        return Text(label)
            .font(.system(size: 11, weight: .semibold))
            .padding(.horizontal, 9)
            .padding(.vertical, 4)
            .background(tint.opacity(0.14))
            .foregroundColor(tint)
            .clipShape(Capsule())
    }
}

struct FuriganaDisplayView: View {
    let word: String
    let reading: String?
    let furigana: String?
    let fontSize: CGFloat

    private struct Segment: Identifiable {
        let id = UUID()
        let base: String
        let ruby: String?
    }

    private var segments: [Segment] {
        guard let furigana, furigana.contains("[") else {
            if let reading, !reading.isEmpty, reading != word {
                return [Segment(base: word, ruby: reading)]
            }
            return [Segment(base: word, ruby: nil)]
        }

        var result: [Segment] = []
        let pattern = #"([^\[\]\s]+)\[([^\]]+)\]"#
        guard let regex = try? NSRegularExpression(pattern: pattern) else {
            return [Segment(base: word, ruby: reading)]
        }

        let ns = furigana as NSString
        let matches = regex.matches(in: furigana, range: NSRange(location: 0, length: ns.length))
        var cursor = 0
        for m in matches {
            if m.range.location > cursor {
                let plain = ns.substring(with: NSRange(location: cursor, length: m.range.location - cursor))
                result.append(Segment(base: plain, ruby: nil))
            }
            let base = ns.substring(with: m.range(at: 1))
            let ruby = ns.substring(with: m.range(at: 2))
            result.append(Segment(base: base, ruby: ruby))
            cursor = m.range.location + m.range.length
        }
        if cursor < ns.length {
            result.append(Segment(base: ns.substring(from: cursor), ruby: nil))
        }
        return result
    }

    var body: some View {
        HStack(alignment: .bottom, spacing: 1) {
            ForEach(segments) { seg in
                VStack(spacing: 1) {
                    Text(seg.ruby ?? " ")
                        .font(.system(size: fontSize * 0.36, weight: .medium))
                        .foregroundColor(.secondary)
                        .opacity(seg.ruby == nil ? 0 : 1)
                    Text(seg.base)
                        .font(.system(size: fontSize, weight: .bold))
                }
            }
        }
    }
}
