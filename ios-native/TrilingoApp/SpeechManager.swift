import AVFoundation
import Foundation

@MainActor
final class SpeechManager: NSObject, ObservableObject, AVSpeechSynthesizerDelegate {
    static let shared = SpeechManager()

    @Published private(set) var speakingTarget: String? = nil

    private let synthesizer = AVSpeechSynthesizer()

    private static let noveltyBlacklist: Set<String> = [
        "albert", "bad news", "bahh", "bells", "boing", "bubbles", "cellos", "wobble",
        "eddy", "flo", "fred", "good news", "grandma", "grandpa", "jacques", "jester",
        "junior", "kathy", "organ", "superstar", "ralph", "reed", "rocko", "sandy",
        "shelley", "trinoids", "whisper", "zarvox"
    ]

    private static let preferredBonus: [Language: [(String, Int)]] = [
        .en: [("ava", 70), ("zoe", 68), ("allison", 66), ("samantha", 64), ("nicky", 60), ("aaron", 58), ("daniel", 55)],
        .fr: [("audrey", 70), ("amélie", 68), ("amelie", 68), ("aurélie", 66), ("aurelie", 66), ("marie", 62), ("thomas", 60)],
        .ja: [("nanami", 70), ("o-ren", 68), ("kyoko", 64), ("hattori", 60), ("haruka", 58)]
    ]

    override init() {
        super.init()
        synthesizer.delegate = self
        configureAudioSession()
    }

    private func configureAudioSession() {
        #if os(iOS)
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
            try session.setActive(true)
        } catch {
            // Audio session fallback
        }
        #endif
    }

    private func isBlacklisted(_ voice: AVSpeechSynthesisVoice) -> Bool {
        let lower = voice.name.lowercased()
        let base = lower.split(separator: "(").first.map { String($0).trimmingCharacters(in: .whitespaces) } ?? lower
        return Self.noveltyBlacklist.contains(base)
    }

    private func matchesLanguage(_ voice: AVSpeechSynthesisVoice, language: Language) -> Bool {
        let prefix = language.rawValue.lowercased()
        let vLang = voice.language.lowercased().replacingOccurrences(of: "_", with: "-")
        return vLang == prefix || vLang.hasPrefix("\(prefix)-")
    }

    private func score(_ voice: AVSpeechSynthesisVoice, for language: Language) -> Int {
        guard matchesLanguage(voice, language: language) else { return -1000 }
        var total = 0
        let vLang = voice.language.lowercased().replacingOccurrences(of: "_", with: "-")
        if vLang == language.localeCode.lowercased() {
            total += 100
        } else {
            total += 50
        }

        switch voice.quality {
        case .premium:
            total += 120
        case .enhanced:
            total += 90
        default:
            break
        }

        let lowerName = voice.name.lowercased()
        if lowerName.contains("siri") {
            total += 80
        }
        for (token, bonus) in Self.preferredBonus[language] ?? [] {
            if lowerName.contains(token) {
                total += bonus
                break
            }
        }
        if isBlacklisted(voice) {
            total -= 500
        }
        return total
    }

    func availableVoices(for language: Language) -> [AVSpeechSynthesisVoice] {
        let matching = AVSpeechSynthesisVoice.speechVoices()
            .filter { matchesLanguage($0, language: language) }
            .sorted { score($0, for: language) > score($1, for: language) }

        let naturalOnly = matching.filter { !isBlacklisted($0) }
        return naturalOnly.isEmpty ? matching : naturalOnly
    }

    func resolvedVoice(for language: Language, preferredIdentifier: String? = nil) -> AVSpeechSynthesisVoice? {
        let pool = availableVoices(for: language)
        if let id = preferredIdentifier, !id.isEmpty,
           let matched = pool.first(where: { $0.identifier == id }) {
            return matched
        }
        return pool.first ?? AVSpeechSynthesisVoice(language: language.localeCode)
    }

    func speak(
        text: String,
        language: Language,
        rateMultiplier: Double = 1.0,
        preferredIdentifier: String? = nil,
        targetKey: String = "word"
    ) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }

        configureAudioSession()
        if synthesizer.isSpeaking {
            synthesizer.stopSpeaking(at: .immediate)
        }

        let utterance = AVSpeechUtterance(string: trimmed)
        let voice = resolvedVoice(for: language, preferredIdentifier: preferredIdentifier)
        utterance.voice = voice
        // Map 0.75 / 1.0 / 1.15 cleanly around AVSpeechUtteranceDefaultSpeechRate (~0.5)
        let clampedRate = Float(max(0.35, min(0.62, Double(AVSpeechUtteranceDefaultSpeechRate) * rateMultiplier)))
        utterance.rate = clampedRate
        utterance.pitchMultiplier = 1.0

        speakingTarget = targetKey
        synthesizer.speak(utterance)
    }

    func stop() {
        if synthesizer.isSpeaking {
            synthesizer.stopSpeaking(at: .immediate)
        }
        speakingTarget = nil
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in
            self.speakingTarget = nil
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        Task { @MainActor in
            self.speakingTarget = nil
        }
    }
}
