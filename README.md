# Trilingo SE3 — 三語背單字軟體（Web PWA + iOS 原生 SwiftUI / WidgetKit）

專為 **iPhone SE 3（375 × 667）** 與日常碎片時間打造的三語（法文 FR / 日文 JA / 英文 EN）背單字工具。

## 核心特色

- **外部單字庫隨機抽發（900 字多元廣度抽發池 + 自訂 URL / JSON / CSV）**：
  - 預設連線至獨立外部單字庫 [public/wordbanks/trilingo-highfreq-v1.json](public/wordbanks/trilingo-highfreq-v1.json)（**900 字**：法文 A1–B1 300 字、日文 B2 300 字、英文 B1–B2 生活／數學／STEM 300 字，各語皆橫跨 10 大主題與 3 級難度），並內建 15 個跨平台範例單字。
  - 支援 **依近期答題表現自動調整難度並「主要往廣」分散主題**：答對率高時自動進入「廣度拓展」，優先跨主題挑選還沒背過的多元領域詞彙；近期答錯較多時則轉為「基礎鞏固」，補強核心高頻字。
- **嚴格 1-3-7 記憶階梯 + 熟記定期回訪**：
  - 依 `1 天 → 3 天 → 7 天（已熟記）` 嚴格推進，答錯即退回起點重走 `1-3-7`。
  - 已熟記的單字不會永遠消失，會於 **14 天後** 以及之後每 **21 天** 自動回來接受複習考驗。
- **專屬「小考區」**：
  - 支援 **看字選義 / 看義選字 / 聽音辨字** 三種題型。
  - 提供「嚴格 1-3-7 到期小考」與「綜合＋熟記回訪抽考」，並支援錯題立刻重考與即時階梯回饋。
- **Web PWA + iOS 原生 App & 鎖定螢幕 WidgetKit**：
  - Web PWA 支援離線快取、語音朗讀、JSON/CSV 匯入匯出、鎖屏音訊與桌布生成。
  - `ios-native/` 提供原生 SwiftUI App、WidgetKit 鎖屏小工具與每日早晨本地推播。

## 開發與建置

### Web PWA
```bash
npm install
npm run dev      # 本機開發伺服器
npm run build    # TypeScript 檢查與生產打包
```

### 同步 iOS 單字庫與核心測試
```bash
node scripts/export-ios-assets.mjs
swiftc ios-native/Shared/VocabModels.swift ios-native/Shared/DailyDropEngine.swift ios-native/Shared/QuizEngine.swift ios-native/Shared/SharedStorage.swift scripts/verify-ios-core.swift -o /tmp/verify-ios-core && /tmp/verify-ios-core && rm -f /tmp/verify-ios-core
```

### iOS 原生專案
請用 Xcode 開啟 [ios-native/TrilingoSE3.xcodeproj](ios-native/TrilingoSE3.xcodeproj)（詳細安裝步驟請見 [ios-native/README.md](ios-native/README.md)）。
