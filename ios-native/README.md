# Trilingo SE3 原生 iOS App + 鎖定螢幕 WidgetKit 小工具

這是專為 **iPhone SE 3（375 × 667 pt）** 設計的原生 SwiftUI + WidgetKit iOS 應用程式。
包含 **15 個內建範例單字** + **外部單字庫自適應隨機抽發池**（預設同步 GitHub 上 **900 個三語單字：法／日／英各 300 字**，橫跨 10 大主題與 3 級難度，依近期答題情況自動調整難度並往廣度分散主題，也支援自訂 JSON/CSV 網址或本機檔案匯入）、嚴格 **1-3-7 記憶階梯（含 14 / 21 天熟記回訪）與專屬「小考區」**、iOS 原生 `AVSpeechSynthesizer` 發音，以及**不用打開 App 就能在早上自動把當天抽發的新單字送到鎖定畫面的 WidgetKit + 本地推播**。

---

## 安裝到你的 iPhone SE 3（約 5 分鐘）

### 1. 準備 Xcode
這台 Mac 目前只裝了 Command Line Tools，請先從 **Mac App Store** 安裝 **Xcode**（免費）。
安裝完成後打開一次 Xcode 同意條款，或在終端機執行：
```bash
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
```

### 2. 開啟 Xcode 專案
直接雙擊打開本資料夾裡的：
- `TrilingoSE3.xcodeproj`

### 3. 登入你的 Apple 開發者帳號與設定 App Group
因每個開發者的 Team ID 與 App Group 名稱必須唯一，請在 Xcode 左側點擊最上層藍色專案 `TrilingoSE3`：
1. 選擇 Target **`TrilingoSE3` → Signing & Capabilities**：
   - `Team` 選你的付費 **Apple Developer 帳號**。
   - 把 `Bundle Identifier` 改成你自己的唯一名稱（例如 `com.yourname.trilingo.se3`）。
   - 在 `App Groups` 底下，如果你改了 Bundle ID 或看到紅色驚嘆號，可改成 `group.com.yourname.trilingo.se3`。
2. 選擇 Target **`TrilingoWidgetExtension` → Signing & Capabilities**：
   - `Team` 同樣選你的帳號。
   - `Bundle Identifier` 必須在主 App 底下（例如 `com.yourname.trilingo.se3.widget`）。
   - `App Groups` 勾選與主 App **完全相同** 的群組 ID。
3. 若有修改 App Group ID，請同步更新 [Shared/VocabModels.swift](Shared/VocabModels.swift) 第 4 行的 `AppConfig.appGroupID`（確保主 App 與小工具讀寫同一份資料庫）。

### 4. 插上 iPhone SE 3 一鍵安裝
1. 用 Lightning 線連接 iPhone SE 3（需在手機開啟「設定 → 隱私權與安全性 → 開發者模式」）。
2. Xcode 上方裝置選擇你的 **iPhone SE 3**，按下 **⌘R** 編譯並安裝。
   - 因為使用付費開發者帳號簽章，App **可用滿一年不會 7 天過期**。

### 5. 加入原生鎖定螢幕小工具
1. 長按 iPhone SE 3 鎖定畫面 → 點「**自訂**」→ 選「**鎖定畫面**」。
2. 點擊時鐘下方的空白小工具框（或時鐘上方文字區）→ 搜尋「**三語背單字**」→ 加入矩形（或行內／圓形）小工具。
3. 之後每天早上**即使還沒打開 App**，WidgetKit 也會自動把今天的新單字送進你的鎖定畫面！

### （加分）下載高品質 iPhone 離線人聲
在 iPhone 打開「**設定 → 輔助使用 → 語音內容 → 聲音**」下載法文（例如 `Audrey` / `Amélie` / `Thomas`）、日文（`Kyoko` / `O-Ren` / `Siri`）、英文（`Ava` / `Samantha` / `Siri`）的加強版／Siri 語音，App 會自動優先採用。
