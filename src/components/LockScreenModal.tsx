import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  LayoutGrid,
  Pause,
  Play,
  Radio,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AutoAdvanceSeconds } from '../hooks/useLockScreenSession';
import type { Language, LockScreenTab, VocabCard } from '../types/vocab';
import type { DeviceProfile } from '../utils/deviceProfile';
import {
  downloadTextFile,
} from '../utils/importExport';
import {
  generateScriptableWidgetCode,
  getCardPrimaryLine,
  getCardSecondaryLine,
  renderCardArtworkDataUrl,
  renderLockScreenWallpaper,
} from '../utils/lockScreenTools';

interface LockScreenModalProps {
  cards: VocabCard[];
  isDark: boolean;
  deviceProfile: DeviceProfile;
  lockSession: {
    isActive: boolean;
    currentCard: VocabCard | null;
    currentIndex: number;
    totalCount: number;
    autoAdvanceSec: AutoAdvanceSeconds;
    setAutoAdvanceSec: (sec: AutoAdvanceSeconds) => void;
    autoSpeakOnLock: boolean;
    setAutoSpeakOnLock: (v: boolean) => void;
    errorMsg: string | null;
    start: () => Promise<void>;
    stop: () => void;
    nextCard: () => void;
    prevCard: () => void;
  };
  onClose: () => void;
}

const INTERVAL_OPTIONS: Array<{ sec: AutoAdvanceSeconds; label: string }> = [
  { sec: 0, label: '手動' },
  { sec: 5, label: '5秒' },
  { sec: 8, label: '8秒' },
  { sec: 12, label: '12秒' },
];

export function LockScreenModal({
  cards,
  isDark,
  deviceProfile,
  lockSession,
  onClose,
}: LockScreenModalProps) {
  const [activeTab, setActiveTab] = useState<LockScreenTab>('audio');
  const [widgetFilter, setWidgetFilter] = useState<Language | 'all'>('all');
  const [copied, setCopied] = useState(false);

  const [wallpaperFilter, setWallpaperFilter] = useState<Language | 'all'>('all');
  const [wallpaperTheme, setWallpaperTheme] = useState<'light' | 'dark'>(
    isDark ? 'dark' : 'light'
  );
  const [wallpaperDataUrl, setWallpaperDataUrl] = useState('');

  const artworkPreviewUrl = useMemo(() => {
    if (!lockSession.currentCard) return '';
    return renderCardArtworkDataUrl(lockSession.currentCard, isDark);
  }, [lockSession.currentCard, isDark]);

  const widgetCode = useMemo(
    () => generateScriptableWidgetCode(cards, widgetFilter),
    [cards, widgetFilter]
  );

  const widgetPreviewCard = useMemo(() => {
    const filtered = cards.filter(
      (c) => widgetFilter === 'all' || c.language === widgetFilter
    );
    return filtered[0] ?? cards[0] ?? null;
  }, [cards, widgetFilter]);

  useEffect(() => {
    if (activeTab !== 'wallpaper') return;
    const url = renderLockScreenWallpaper(cards, {
      theme: wallpaperTheme,
      languageFilter: wallpaperFilter,
      width: deviceProfile.physicalWidth,
      height: deviceProfile.physicalHeight,
      topHardware: deviceProfile.topHardware,
    });
    setWallpaperDataUrl(url);
  }, [
    activeTab,
    cards,
    wallpaperTheme,
    wallpaperFilter,
    deviceProfile.physicalWidth,
    deviceProfile.physicalHeight,
    deviceProfile.topHardware,
  ]);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(widgetCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadWallpaper = () => {
    const url =
      wallpaperDataUrl ||
      renderLockScreenWallpaper(cards, {
        theme: wallpaperTheme,
        languageFilter: wallpaperFilter,
        width: deviceProfile.physicalWidth,
        height: deviceProfile.physicalHeight,
        topHardware: deviceProfile.topHardware,
      });
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `trilingo-${deviceProfile.physicalWidth}x${deviceProfile.physicalHeight}-lockscreen-${wallpaperTheme}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="常駐鎖定螢幕工具"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center"
    >
      <div className="w-full max-w-[430px] max-h-[94dvh] bg-[#F2F2F7] dark:bg-[#1C1C1E] rounded-t-[26px] sm:rounded-[26px] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="shrink-0 px-4 py-3 flex items-center justify-between border-b border-black/8 dark:border-white/10 bg-white dark:bg-[#242426]">
          <div>
            <h3 className="text-[17px] font-bold text-[#1C1C1E] dark:text-white">
              常駐鎖定螢幕工具
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              三種方案讓 iPhone SE 3 鎖屏也能背單字
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className="w-8 h-8 rounded-full bg-black/6 dark:bg-white/10 flex items-center justify-center text-zinc-600 dark:text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Tab Segmented Switcher */}
        <div className="shrink-0 px-4 pt-3 pb-2">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-black/7 dark:bg-white/10">
            {[
              { id: 'audio' as const, label: '鎖屏播放', Icon: Radio },
              { id: 'widget' as const, label: '鎖屏小工具', Icon: LayoutGrid },
              { id: 'wallpaper' as const, label: '鎖屏桌布', Icon: ImageIcon },
            ].map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`h-[36px] rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1 transition-all ${
                    active
                      ? 'bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-5 space-y-3">
          {activeTab === 'audio' && (
            <>
              {/* Simulated iOS Lock Screen Now Playing Card */}
              <div className="rounded-3xl bg-zinc-900 text-white p-3.5 shadow-lg border border-white/10 space-y-3">
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span>iOS 鎖定畫面播放卡片預覽</span>
                  <span>
                    {lockSession.totalCount > 0
                      ? `${lockSession.currentIndex + 1} / ${lockSession.totalCount}`
                      : '0 / 0'}
                  </span>
                </div>

                {lockSession.currentCard ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={artworkPreviewUrl}
                      alt="鎖屏單字封面"
                      className="w-16 h-16 rounded-xl object-cover shrink-0 bg-zinc-800"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[16px] font-bold truncate">
                        {getCardPrimaryLine(lockSession.currentCard)}
                      </div>
                      <div className="text-[13px] text-zinc-300 truncate">
                        {getCardSecondaryLine(lockSession.currentCard)}
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        {lockSession.isActive ? '● 鎖屏卡片已同步' : '○ 尚未啟動鎖屏播放'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-[13px] text-zinc-400 py-3 text-center">
                    單字庫目前沒有單字
                  </div>
                )}

                <div className="flex items-center justify-center gap-6 pt-1">
                  <button
                    type="button"
                    onClick={lockSession.prevCard}
                    aria-label="上一個單字"
                    className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center active:bg-white/20"
                  >
                    <SkipBack className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      lockSession.isActive ? lockSession.stop() : void lockSession.start()
                    }
                    aria-label={lockSession.isActive ? '暫停鎖屏輪播' : '啟動鎖屏輪播'}
                    className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center active:opacity-90"
                  >
                    {lockSession.isActive ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={lockSession.nextCard}
                    aria-label="下一個單字"
                    className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center active:bg-white/20"
                  >
                    <SkipForward className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {lockSession.errorMsg && (
                <div className="px-3 py-2 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[12px]">
                  {lockSession.errorMsg}
                </div>
              )}

              {/* Settings for Lock Screen Player */}
              <div className="rounded-2xl bg-white dark:bg-[#242426] p-3.5 space-y-3 border border-black/5 dark:border-white/8">
                <div>
                  <div className="text-[12.5px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                    自動輪播間隔
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {INTERVAL_OPTIONS.map((opt) => (
                      <button
                        key={opt.sec}
                        type="button"
                        onClick={() => lockSession.setAutoAdvanceSec(opt.sec)}
                        className={`h-[36px] rounded-xl text-[12.5px] font-semibold ${
                          lockSession.autoAdvanceSec === opt.sec
                            ? 'bg-[#007AFF] text-white'
                            : 'bg-black/5 dark:bg-white/8 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-[14px] font-semibold text-[#1C1C1E] dark:text-white">
                      切換單字時自動發音
                    </div>
                    <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                      搭配耳機通勤時可直接用鎖屏「下一首」切字
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={lockSession.autoSpeakOnLock}
                    onChange={(e) => lockSession.setAutoSpeakOnLock(e.target.checked)}
                    className="w-5 h-5 accent-[#007AFF]"
                  />
                </label>

                <button
                  type="button"
                  onClick={() =>
                    lockSession.isActive ? lockSession.stop() : void lockSession.start()
                  }
                  className={`w-full min-h-[48px] rounded-2xl font-bold text-[15px] text-white ${
                    lockSession.isActive ? 'bg-[#FF3B30]' : 'bg-[#007AFF]'
                  }`}
                >
                  {lockSession.isActive ? '停止鎖屏播放卡片' : '啟動鎖屏播放卡片'}
                </button>
              </div>

              <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed px-1">
                原理：啟動後透過 HTML5 Audio + Media Session API 產生單字封面與字幕，按電源鍵鎖定螢幕後，即可直接從 iPhone 鎖定畫面看單字或按「上一首 / 下一首」切換。
              </p>
            </>
          )}

          {activeTab === 'widget' && (
            <>
              {/* Filter */}
              <div className="rounded-2xl bg-white dark:bg-[#242426] p-3.5 space-y-3 border border-black/5 dark:border-white/8">
                <div className="text-[12.5px] font-semibold text-zinc-500 dark:text-zinc-400">
                  匯出語系範圍（同步你目前單字庫）
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: 'all' as const, label: '全部' },
                    { id: 'fr' as const, label: 'FR 法' },
                    { id: 'ja' as const, label: 'JA 日' },
                    { id: 'en' as const, label: 'EN 英' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setWidgetFilter(opt.id)}
                      className={`h-[34px] rounded-xl text-[12.5px] font-semibold ${
                        widgetFilter === opt.id
                          ? 'bg-[#007AFF] text-white'
                          : 'bg-black/5 dark:bg-white/8 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Live iOS Accessory Rectangular Widget Preview */}
                {widgetPreviewCard && (
                  <div className="rounded-2xl bg-gradient-to-br from-slate-800 to-slate-950 p-3 text-white">
                    <div className="text-[10px] text-white/60 mb-1.5">
                      iOS 鎖定螢幕矩形小工具預覽（每 15 分鐘自動換字）
                    </div>
                    <div className="rounded-xl bg-white/15 backdrop-blur-md px-3 py-2 border border-white/15">
                      <div className="text-[10px] font-semibold text-white/80">
                        {widgetPreviewCard.language.toUpperCase()}
                        {widgetPreviewCard.language === 'fr' && widgetPreviewCard.gender !== 'none'
                          ? ` · ${widgetPreviewCard.gender}.`
                          : widgetPreviewCard.language === 'ja' && widgetPreviewCard.reading
                            ? ` · ${widgetPreviewCard.reading}`
                            : widgetPreviewCard.language === 'en' && widgetPreviewCard.phonetic
                              ? ` · ${widgetPreviewCard.phonetic}`
                              : ''}
                      </div>
                      <div className="text-[15px] font-bold leading-tight mt-0.5">
                        {getCardPrimaryLine(widgetPreviewCard)}
                      </div>
                      <div className="text-[12px] text-white/90 truncate">
                        {widgetPreviewCard.meaningZh}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyScript()}
                    className="min-h-[48px] rounded-2xl bg-[#007AFF] text-white font-semibold text-[14px] flex items-center justify-center gap-1.5"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copied ? '已複製腳本' : '複製腳本'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'TrilingoLockWidget.js',
                        widgetCode,
                        'application/javascript;charset=utf-8'
                      )
                    }
                    className="min-h-[48px] rounded-2xl bg-black/6 dark:bg-white/12 text-[#1C1C1E] dark:text-white font-semibold text-[14px] flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>下載 .js 檔</span>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#242426] p-3.5 border border-black/5 dark:border-white/8 space-y-1.5">
                <div className="text-[13.5px] font-bold text-[#1C1C1E] dark:text-white">
                  常駐鎖定畫面設定步驟（真正永久顯示於時間下方）
                </div>
                <ol className="text-[12px] text-zinc-600 dark:text-zinc-300 space-y-1 list-decimal list-inside leading-relaxed">
                  <li>因為 iOS 限制網頁無法直接註冊原生 WidgetKit，請先從 App Store 安裝免費的 <strong>Scriptable</strong>。</li>
                  <li>打開 Scriptable 點右上角「+」，貼上上方複製的腳本並命名為 <strong>Trilingo</strong>。</li>
                  <li>長按 {deviceProfile.shortLabel} 鎖定畫面 → 點「<strong>自訂</strong>」→ 選「<strong>鎖定畫面</strong>」→ 點時間下方小工具區。</li>
                  <li>加入 <strong>Scriptable</strong> 矩形小工具並指定執行 <strong>Trilingo</strong> 腳本即可！</li>
                </ol>
              </div>
            </>
          )}

          {activeTab === 'wallpaper' && (
            <>
              <div className="rounded-2xl bg-white dark:bg-[#242426] p-3.5 space-y-3 border border-black/5 dark:border-white/8">
                <div className="grid grid-cols-2 gap-2">
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-black/5 dark:bg-white/8">
                    {(['light', 'dark'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setWallpaperTheme(t)}
                        className={`h-[32px] rounded-lg text-[12px] font-semibold ${
                          wallpaperTheme === t
                            ? 'bg-white dark:bg-[#3A3A3C] text-[#1C1C1E] dark:text-white shadow-xs'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {t === 'light' ? '淺色桌布' : '深色桌布'}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-4 gap-1 p-0.5 rounded-xl bg-black/5 dark:bg-white/8">
                    {(['all', 'fr', 'ja', 'en'] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setWallpaperFilter(lang)}
                        className={`h-[32px] rounded-lg text-[11px] font-bold uppercase ${
                          wallpaperFilter === lang
                            ? 'bg-[#007AFF] text-white'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {lang === 'all' ? '全' : lang}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live iPhone Wallpaper Preview with iOS Clock Overlay Guide */}
                <div className="flex justify-center">
                  <div
                    className="relative w-[176px] rounded-[22px] overflow-hidden border-2 border-black/15 dark:border-white/20 shadow-md"
                    style={{
                      aspectRatio: `${deviceProfile.logicalWidth} / ${deviceProfile.logicalHeight}`,
                    }}
                  >
                    {wallpaperDataUrl && (
                      <img
                        src={wallpaperDataUrl}
                        alt={`${deviceProfile.physicalWidth}×${deviceProfile.physicalHeight} 鎖屏單字桌布預覽`}
                        className="w-full h-full object-cover"
                      />
                    )}
                    {/* Ghost iOS clock preview to prove zero overlap */}
                    <div className="pointer-events-none absolute inset-x-0 top-3 flex flex-col items-center">
                      <span
                        className={`text-[8px] font-semibold ${
                          wallpaperTheme === 'dark' ? 'text-white/50' : 'text-black/45'
                        }`}
                      >
                        星期日 12月6日
                      </span>
                      <span
                        className={`text-[28px] font-bold leading-none ${
                          wallpaperTheme === 'dark' ? 'text-white/55' : 'text-black/45'
                        }`}
                      >
                        09:41
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadWallpaper}
                  className="w-full min-h-[48px] rounded-2xl bg-[#007AFF] text-white font-semibold text-[15px] flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    下載 {deviceProfile.physicalWidth}×{deviceProfile.physicalHeight} 鎖屏桌布 (PNG)
                  </span>
                </button>
              </div>
              <p className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-relaxed px-1">
                已自動偵測為 {deviceProfile.modelName} 並預留頂部時鐘與底部安全區，長按下載圖片存入「照片」後設為鎖定畫面背景即可隨時掃視複習。
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
