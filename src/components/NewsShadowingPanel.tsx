import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eye,
  EyeOff,
  Headphones,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import type { JapaneseNewsArticle, NewsReviewProgress } from '../types/news';
import {
  computeShadowingPauseMs,
  estimateSentenceAudioMs,
  splitNewsSentences,
} from '../utils/newsPractice';
import { parseRubySegments } from '../utils/rubyParser';
import { speakText, stopSpeech } from '../utils/speech';

type PlaybackMode = 'step' | 'loop' | 'continuous';
type ScriptMode = 'blind' | 'kanji' | 'furigana';
type PlayPhase = 'idle' | 'speaking' | 'shadowing';

interface NewsShadowingPanelProps {
  article: JapaneseNewsArticle;
  reviewProgress: NewsReviewProgress | null;
  preferredVoiceName: string;
  preferOnlineAudio: boolean;
  onToggleMasteredSentence: (sentenceIndex: number) => void;
  onCompleteReview: (outcome: 'pass' | 'again', masteredSentences: number[]) => void;
}

const SPEED_OPTIONS = [0.75, 0.85, 1.0, 1.15] as const;
const BUFFER_OPTIONS = [
  { ms: 1000, label: '+1s' },
  { ms: 1500, label: '+1.5s' },
  { ms: 2500, label: '+2.5s' },
  { ms: 4000, label: '+4s' },
] as const;

function RubySentence({ text }: { text: string }) {
  const segments = parseRubySegments(text);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.type === 'text' ? (
          <span key={idx}>{seg.text}</span>
        ) : (
          <ruby key={idx}>
            {seg.base}
            <rp>(</rp>
            <rt>{seg.rt}</rt>
            <rp>)</rp>
          </ruby>
        )
      )}
    </>
  );
}

export function NewsShadowingPanel({
  article,
  reviewProgress,
  preferredVoiceName,
  preferOnlineAudio,
  onToggleMasteredSentence,
  onCompleteReview,
}: NewsShadowingPanelProps) {
  const sentences = useMemo(
    () => splitNewsSentences(article.content_jp, article.content_zh),
    [article.content_jp, article.content_zh]
  );

  const [currentIdx, setCurrentIdx] = useState(0);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('step');
  const [speed, setSpeed] = useState<number>(0.85);
  const [scriptMode, setScriptMode] = useState<ScriptMode>('furigana');
  const [bufferMs, setBufferMs] = useState<number>(1500);
  const [isPlaying, setIsPlaying] = useState(false);
  const [phase, setPhase] = useState<PlayPhase>('idle');
  const [activePauseTotalMs, setActivePauseTotalMs] = useState(3000);
  const [shadowRemainingMs, setShadowRemainingMs] = useState(0);
  const [measuredAudioBySentence, setMeasuredAudioBySentence] = useState<Record<number, number>>({});
  const [blindPeek, setBlindPeek] = useState(false);
  const [showZhHint, setShowZhHint] = useState(false);

  // Voice recording self-check state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [recordingError, setRecordingError] = useState<string | null>(null);

  const runTokenRef = useRef(0);
  const pauseTimerRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingPlayerRef = useRef<HTMLAudioElement | null>(null);

  const masteredSet = useMemo(
    () => new Set<number>(reviewProgress?.masteredSentences ?? []),
    [reviewProgress?.masteredSentences]
  );

  const clearTimers = useCallback(() => {
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  const stopSession = useCallback(() => {
    runTokenRef.current += 1;
    clearTimers();
    stopSpeech();
    setIsPlaying(false);
    setPhase('idle');
    setShadowRemainingMs(0);
  }, [clearTimers]);

  const stopMicTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  // Reset when article changes
  useEffect(() => {
    stopSession();
    setCurrentIdx(0);
    setMeasuredAudioBySentence({});
    setBlindPeek(false);
    setShowZhHint(false);
  }, [article.date, stopSession]);

  // Clear measured audio durations if speech speed changes so estimates recalculate cleanly
  useEffect(() => {
    setMeasuredAudioBySentence({});
  }, [speed]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      runTokenRef.current += 1;
      clearTimers();
      stopSpeech();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      stopMicTracks();
      if (recordingPlayerRef.current) {
        recordingPlayerRef.current.pause();
      }
    };
  }, [clearTimers, stopMicTracks]);

  // Revoke previous recording blob URL when replaced or unmounted
  useEffect(() => {
    return () => {
      if (recordingUrl) {
        URL.revokeObjectURL(recordingUrl);
      }
    };
  }, [recordingUrl]);

  const playSentenceIndex = useCallback(
    (idx: number, modeOverride?: PlaybackMode) => {
      if (sentences.length === 0) return;
      const safeIdx = ((idx % sentences.length) + sentences.length) % sentences.length;
      const target = sentences[safeIdx];
      const activeMode = modeOverride ?? playbackMode;

      clearTimers();
      const token = ++runTokenRef.current;
      setCurrentIdx(safeIdx);
      setBlindPeek(false);
      setIsPlaying(true);
      setPhase('speaking');
      setShadowRemainingMs(0);

      const finishPlayback = (measuredAudioMs?: number) => {
        if (runTokenRef.current !== token) return;

        if (typeof measuredAudioMs === 'number' && measuredAudioMs >= 500) {
          setMeasuredAudioBySentence((prev) => ({
            ...prev,
            [safeIdx]: measuredAudioMs,
          }));
        }

        if (activeMode === 'continuous') {
          if (safeIdx + 1 < sentences.length) {
            pauseTimerRef.current = window.setTimeout(() => {
              if (runTokenRef.current === token) {
                playSentenceIndex(safeIdx + 1, activeMode);
              }
            }, 450);
          } else {
            stopSession();
          }
          return;
        }

        // 'step' or 'loop': dynamic pause = actual/estimated audio length + fixed buffer
        const dynamicPauseMs = computeShadowingPauseMs(
          target.plainText,
          speed,
          bufferMs,
          measuredAudioMs
        );
        setPhase('shadowing');
        setActivePauseTotalMs(dynamicPauseMs);
        setShadowRemainingMs(dynamicPauseMs);
        const startedAt = Date.now();

        countdownIntervalRef.current = window.setInterval(() => {
          if (runTokenRef.current !== token) return;
          const elapsed = Date.now() - startedAt;
          const left = Math.max(0, dynamicPauseMs - elapsed);
          setShadowRemainingMs(left);
        }, 100);

        pauseTimerRef.current = window.setTimeout(() => {
          if (runTokenRef.current !== token) return;
          clearTimers();
          if (activeMode === 'loop') {
            playSentenceIndex(safeIdx, activeMode);
          } else if (safeIdx + 1 < sentences.length) {
            playSentenceIndex(safeIdx + 1, activeMode);
          } else {
            stopSession();
          }
        }, dynamicPauseMs);
      };

      speakText(target.plainText, 'ja', {
        rate: speed,
        preferredVoiceName,
        preferOnlineAudio,
        onStart: () => {
          if (runTokenRef.current === token) {
            setPhase('speaking');
          }
        },
        onEnd: (durationMs) => finishPlayback(durationMs),
        onError: () => finishPlayback(),
      });
    },
    [
      sentences,
      playbackMode,
      bufferMs,
      speed,
      preferredVoiceName,
      preferOnlineAudio,
      clearTimers,
      stopSession,
    ]
  );

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopSession();
    } else {
      playSentenceIndex(currentIdx);
    }
  };

  const handleJumpSentence = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(sentences.length - 1, nextIdx));
    setBlindPeek(false);
    if (isPlaying) {
      playSentenceIndex(clamped);
    } else {
      setCurrentIdx(clamped);
    }
  };

  const handleToggleRecording = async () => {
    setRecordingError(null);
    if (isRecording) {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setRecordingError('目前瀏覽器不支援麥克風錄音功能。');
      return;
    }

    try {
      stopSession();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      recordedChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stopMicTracks();
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size > 0) {
          setRecordingUrl(URL.createObjectURL(blob));
        }
        setIsRecording(false);
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      stopMicTracks();
      setIsRecording(false);
      setRecordingError('無法啟用麥克風，請確認瀏覽器已允許麥克風權限。');
    }
  };

  const handlePlayRecording = () => {
    if (!recordingUrl) return;
    stopSession();
    if (!recordingPlayerRef.current) {
      recordingPlayerRef.current = new Audio();
    }
    recordingPlayerRef.current.src = recordingUrl;
    void recordingPlayerRef.current.play().catch(() => {
      setRecordingError('無法播放錄音檔，請再試一次。');
    });
  };

  const activeSentence = sentences[currentIdx] ?? null;
  const activeMeasuredMs = measuredAudioBySentence[currentIdx];
  const previewAudioMs = activeSentence
    ? activeMeasuredMs ?? estimateSentenceAudioMs(activeSentence.plainText, speed)
    : 0;
  const previewTotalPauseMs = activeSentence
    ? computeShadowingPauseMs(activeSentence.plainText, speed, bufferMs, activeMeasuredMs)
    : 0;
  const pausePct =
    phase === 'shadowing' && activePauseTotalMs > 0
      ? Math.max(0, Math.min(100, Math.round((shadowRemainingMs / activePauseTotalMs) * 100)))
      : 0;
  const isCurrentMastered = activeSentence ? masteredSet.has(activeSentence.index) : false;

  if (sentences.length === 0) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-6 text-center text-[13px] text-zinc-500">
        本篇新聞暫無可供跟讀的日文句子。
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Control Strip */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#1C1C1E] dark:text-white">
            <Headphones className="w-4 h-4 text-[#007AFF] dark:text-[#64D2FF]" />
            <span>Shadowing 跟讀工作室</span>
          </div>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#34C759]/14 text-[#248A3D] dark:text-[#30D158]">
            已掌握 {masteredSet.size}/{sentences.length} 句
          </span>
        </div>

        {/* Playback Mode */}
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E]">
          {(
            [
              { id: 'step', label: '逐句跟讀' },
              { id: 'loop', label: '單句循環' },
              { id: 'continuous', label: '連貫同步' },
            ] as Array<{ id: PlaybackMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setPlaybackMode(m.id);
                if (isPlaying) playSentenceIndex(currentIdx, m.id);
              }}
              className={`h-8 rounded-[9px] text-[12px] font-semibold transition-colors ${
                playbackMode === m.id
                  ? 'bg-white dark:bg-[#1C1C1E] text-[#1C1C1E] dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Speed + Script Visibility Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {SPEED_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setSpeed(rate)}
                className={`h-7 px-2 rounded-lg text-[11.5px] font-semibold transition-colors ${
                  speed === rate
                    ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white'
                    : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                { id: 'blind', label: '盲聽' },
                { id: 'kanji', label: '原文' },
                { id: 'furigana', label: '假名' },
              ] as Array<{ id: ScriptMode; label: string }>
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setScriptMode(s.id);
                  setBlindPeek(false);
                }}
                className={`h-7 px-2 rounded-lg text-[11.5px] font-semibold transition-colors ${
                  scriptMode === s.id
                    ? 'bg-[#5856D6] dark:bg-[#5E5CE6] text-white'
                    : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Shadowing Pause (Sentence Audio Length + Fixed Buffer) */}
        {playbackMode !== 'continuous' && activeSentence && (
          <div className="space-y-1 pt-0.5">
            <div className="flex items-center justify-between gap-2 text-[11.5px] text-zinc-500 dark:text-zinc-400">
              <span>跟讀預留（句長＋固定緩衝）：</span>
              <div className="flex items-center gap-1">
                {BUFFER_OPTIONS.map((opt) => (
                  <button
                    key={opt.ms}
                    type="button"
                    onClick={() => setBufferMs(opt.ms)}
                    className={`h-6 px-2 rounded-md font-semibold ${
                      bufferMs === opt.ms
                        ? 'bg-[#34C759]/18 text-[#248A3D] dark:text-[#30D158]'
                        : 'bg-[#F2F2F7] dark:bg-[#2C2C2E]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
              <span>
                本句音長{activeMeasuredMs ? '實測' : '預估'} {(previewAudioMs / 1000).toFixed(1)}s ＋{' '}
                {(bufferMs / 1000).toFixed(1)}s ＝{' '}
                <strong className="text-[#1C1C1E] dark:text-zinc-200">
                  {(previewTotalPauseMs / 1000).toFixed(1)}s
                </strong>
              </span>
              <span>{activeSentence.plainText.replace(/\s+/g, '').length} 字</span>
            </div>
          </div>
        )}
      </div>

      {/* Active Sentence Stage */}
      {activeSentence && (
        <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3.5 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold text-[#007AFF] dark:text-[#64D2FF]">
              第 {currentIdx + 1} / {sentences.length} 句
            </span>

            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                phase === 'speaking'
                  ? 'bg-[#007AFF]/14 text-[#0066CC] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF]'
                  : phase === 'shadowing'
                    ? 'bg-[#FF9500]/15 text-[#C93400] dark:bg-[#FF9F0A]/22 dark:text-[#FFB340]'
                    : 'bg-black/5 dark:bg-white/10 text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {phase === 'speaking'
                ? '示範朗讀中…'
                : phase === 'shadowing'
                  ? `輪到你跟讀 (${(shadowRemainingMs / 1000).toFixed(1)}s)`
                  : '準備就緒'}
            </span>
          </div>

          {phase === 'shadowing' && (
            <div className="h-1.5 rounded-full bg-[#FF9500]/18 overflow-hidden">
              <div
                className="h-full bg-[#FF9500] transition-all duration-100"
                style={{ width: `${pausePct}%` }}
              />
            </div>
          )}

          {/* Sentence Display Area */}
          <div className="rounded-xl bg-[#F8F8FA] dark:bg-[#2C2C2E]/75 border border-black/5 dark:border-white/8 p-3.5 min-h-[108px] flex flex-col justify-center">
            {scriptMode === 'blind' && !blindPeek ? (
              <button
                type="button"
                onClick={() => setBlindPeek(true)}
                className="flex flex-col items-center justify-center gap-1.5 py-2 text-zinc-500 dark:text-zinc-400"
              >
                <EyeOff className="w-5 h-5" />
                <span className="text-[13px] font-semibold">盲聽模式中（點擊偷看原文）</span>
              </button>
            ) : (
              <div className="space-y-2">
                <p className="text-[length:var(--news-body-size)] text-[#1C1C1E] dark:text-white news-ruby leading-[2.1] font-medium">
                  {scriptMode === 'furigana' ? (
                    <RubySentence text={activeSentence.rubyText} />
                  ) : (
                    activeSentence.plainText
                  )}
                </p>
                {scriptMode === 'blind' && blindPeek && (
                  <button
                    type="button"
                    onClick={() => setBlindPeek(false)}
                    className="text-[11px] font-semibold text-zinc-500 flex items-center gap-1"
                  >
                    <Eye className="w-3 h-3" />
                    <span>隱藏原文繼續盲聽</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Paragraph Chinese Hint Toggle */}
          {activeSentence.zhParagraph && (
            <div>
              <button
                type="button"
                onClick={() => setShowZhHint((v) => !v)}
                className="text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 hover:text-[#007AFF]"
              >
                {showZhHint ? '隱藏本段中文大意 ▲' : '查看本段中文大意 ▼'}
              </button>
              {showZhHint && (
                <p className="mt-1.5 text-[12.5px] text-zinc-600 dark:text-zinc-300 leading-relaxed rounded-lg bg-black/4 dark:bg-white/6 px-2.5 py-2">
                  {activeSentence.zhParagraph}
                </p>
              )}
            </div>
          )}

          {/* Main Transport Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => handleJumpSentence(currentIdx - 1)}
              aria-label="上一句"
              className="w-11 min-h-[var(--action-btn-h)] rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white disabled:opacity-35 flex items-center justify-center"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={handleTogglePlay}
              className={`flex-1 min-h-[var(--action-btn-h)] rounded-xl font-bold text-[14.5px] flex items-center justify-center gap-2 transition-colors ${
                isPlaying
                  ? 'bg-[#FF3B30] text-white'
                  : 'bg-[#007AFF] dark:bg-[#0A84FF] text-white'
              }`}
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  <span>暫停跟讀</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>{playbackMode === 'loop' ? '單句循環跟讀' : '開始跟讀這一句'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={currentIdx >= sentences.length - 1}
              onClick={() => handleJumpSentence(currentIdx + 1)}
              aria-label="下一句"
              className="w-11 min-h-[var(--action-btn-h)] rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white disabled:opacity-35 flex items-center justify-center"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Secondary Utility Row: Mark Mastered + Voice Self-Check */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleMasteredSentence(activeSentence.index)}
              className={`flex-1 h-9 px-2.5 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                isCurrentMastered
                  ? 'bg-[#34C759]/14 text-[#248A3D] border-[#34C759]/30 dark:bg-[#30D158]/20 dark:text-[#30D158]'
                  : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300 border-transparent'
              }`}
            >
              {isCurrentMastered ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Circle className="w-3.5 h-3.5" />
              )}
              <span>{isCurrentMastered ? '本句已熟練' : '標記本句熟練'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleRecording()}
              className={`h-9 px-3 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 ${
                isRecording
                  ? 'bg-[#FF3B30] text-white animate-pulse'
                  : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>停止錄音</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 text-[#FF2D55]" />
                  <span>錄音對比</span>
                </>
              )}
            </button>

            {recordingUrl && !isRecording && (
              <button
                type="button"
                onClick={handlePlayRecording}
                aria-label="播放我的錄音"
                className="h-9 px-2.5 rounded-xl bg-[#007AFF]/12 text-[#0066CC] dark:bg-[#0A84FF]/22 dark:text-[#64D2FF] text-[12px] font-semibold flex items-center gap-1"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>回放</span>
              </button>
            )}
          </div>

          {recordingError && (
            <p className="text-[11.5px] text-[#FF3B30] dark:text-[#FF6961]">{recordingError}</p>
          )}
        </div>
      )}

      {/* Compact Sentence Timeline */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3 shadow-xs space-y-2">
        <div className="text-[12.5px] font-bold text-[#1C1C1E] dark:text-white">
          分句列表（點擊可直接跳句跟讀）
        </div>
        <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-0.5">
          {sentences.map((s, idx) => {
            const active = idx === currentIdx;
            const done = masteredSet.has(s.index);
            return (
              <button
                key={s.index}
                type="button"
                onClick={() => handleJumpSentence(idx)}
                className={`w-full text-left rounded-xl px-2.5 py-2 text-[12.5px] flex items-start gap-2 transition-colors ${
                  active
                    ? 'bg-[#007AFF]/12 text-[#0066CC] dark:bg-[#0A84FF]/22 dark:text-white font-semibold'
                    : 'bg-[#F8F8FA] dark:bg-[#2C2C2E]/60 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <span className="shrink-0 w-5 text-[11px] font-bold opacity-70 pt-0.5">
                  {idx + 1}.
                </span>
                <span className="flex-1 min-w-0 line-clamp-2 leading-snug">
                  {s.plainText}
                </span>
                {done && (
                  <CheckCircle2 className="w-4 h-4 text-[#34C759] dark:text-[#30D158] shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1-3-7 News Review Check-in Footer */}
      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/6 dark:border-white/10 p-3.5 shadow-xs space-y-2">
        <div className="flex items-center justify-between text-[12px]">
          <span className="font-bold text-[#1C1C1E] dark:text-white">新聞跟讀複習打卡</span>
          <span className="text-zinc-500 dark:text-zinc-400">
            已跟讀 {reviewProgress?.shadowingPasses ?? 0} 次
            {reviewProgress?.intervalDays ? ` · 目前 ${reviewProgress.intervalDays}天階` : ''}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onCompleteReview('again', Array.from(masteredSet))}
            className="min-h-[42px] rounded-xl bg-[#FF9500]/14 text-[#C93400] dark:bg-[#FF9F0A]/22 dark:text-[#FFB340] text-[12.5px] font-bold flex items-center justify-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>還不熟 · 明天複習</span>
          </button>
          <button
            type="button"
            onClick={() => onCompleteReview('pass', Array.from(masteredSet))}
            className="min-h-[42px] rounded-xl bg-[#34C759] dark:bg-[#30D158] text-white text-[12.5px] font-bold flex items-center justify-center gap-1"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>完成跟讀 · 推進 1-3-7</span>
          </button>
        </div>
      </div>
    </div>
  );
}
