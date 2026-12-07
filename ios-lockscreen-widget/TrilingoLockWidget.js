// Trilingo SE3 - iOS 鎖定螢幕小工具 (Scriptable)
// 匯入方式：在 iPhone App Store 安裝免費 Scriptable -> 新增腳本貼上此程式碼 -> 鎖定螢幕加入 Scriptable 小工具
// 也可在網頁 App 的「鎖屏工具 -> 鎖屏小工具」分頁匯出包含你自訂單字庫的專屬版本。

const WORDS = [
  { lang: "FR", word: "le soleil", sub: "m.", gender: "m", zh: "太陽；陽光", ex: "Le soleil brille doucement ce matin." },
  { lang: "FR", word: "la lumière", sub: "f.", gender: "f", zh: "光線；燈光", ex: "La lumière entre par la fenêtre." },
  { lang: "FR", word: "le voyage", sub: "m.", gender: "m", zh: "旅行；旅程", ex: "Bon voyage et profite bien de Lyon !" },
  { lang: "FR", word: "la boulangerie", sub: "f.", gender: "f", zh: "麵包店", ex: "Je passe à la boulangerie acheter un croissant." },
  { lang: "FR", word: "l'habitude", sub: "f.", gender: "f", zh: "習慣", ex: "J'ai l'habitude de réviser cinq minutes par jour." },
  { lang: "JA", word: "習慣", sub: "しゅうかん", gender: "none", zh: "習慣", ex: "毎朝単語を覚える習慣をつけました。" },
  { lang: "JA", word: "図書館", sub: "としょかん", gender: "none", zh: "圖書館", ex: "静かな図書館でフランス語を勉強します。" },
  { lang: "JA", word: "準備", sub: "じゅんび", gender: "none", zh: "準備", ex: "明日の会議の準備はもう終わりました。" },
  { lang: "JA", word: "約束", sub: "やくそく", gender: "none", zh: "約定；承諾", ex: "友達と週末にカフェで会う約束をした。" },
  { lang: "JA", word: "風景", sub: "ふうけい", gender: "none", zh: "風景；景色", ex: "電車の窓から見える夕方の風景が好きです。" },
  { lang: "EN", word: "schedule", sub: "/ˈskedʒ.uːl/", gender: "none", zh: "行程表；時間表；安排時間", ex: "Let's check the train schedule before we leave." },
  { lang: "EN", word: "average", sub: "/ˈæv.ər.ɪdʒ/", gender: "none", zh: "平均數；平均值；普通的", ex: "The average score on the math quiz was eighty-two." },
  { lang: "EN", word: "receipt", sub: "/rɪˈsiːt/", gender: "none", zh: "收據；發票", ex: "Please keep your receipt in case you need a refund." },
  { lang: "EN", word: "equation", sub: "/ɪˈkweɪ.ʒən/", gender: "none", zh: "方程式；等式", ex: "Solve this linear equation to find the value of x." },
  { lang: "EN", word: "remind", sub: "/rɪˈmaɪnd/", gender: "none", zh: "提醒；使想起", ex: "Could you remind me to bring my notebook tomorrow?" }
];

const slot = Math.floor(Date.now() / (1000 * 60 * 15));
const item = WORDS[slot % WORDS.length];

const widget = new ListWidget();
const family = config.widgetFamily || "accessoryRectangular";

if (family === "accessoryInline") {
  widget.addText(`[${item.lang}] ${item.word} · ${item.zh}`);
} else if (family === "accessoryCircular") {
  const t1 = widget.addText(item.lang);
  t1.font = Font.boldSystemFont(12);
  t1.centerAlignText();
  const t2 = widget.addText(String(WORDS.length));
  t2.font = Font.boldSystemFont(18);
  t2.centerAlignText();
} else if (family === "accessoryRectangular") {
  widget.addAccessoryWidgetBackground = true;
  const header = widget.addText(`${item.lang}${item.sub ? " · " + item.sub : ""}`);
  header.font = Font.semiboldSystemFont(10);
  header.textOpacity = 0.8;

  const wordTxt = widget.addText(item.word);
  wordTxt.font = Font.boldSystemFont(15);
  wordTxt.minimumScaleFactor = 0.65;
  wordTxt.lineLimit = 1;

  const zhTxt = widget.addText(item.zh);
  zhTxt.font = Font.mediumSystemFont(12);
  zhTxt.textOpacity = 0.9;
  zhTxt.lineLimit = 1;
} else {
  widget.backgroundColor = new Color("#1C1C1E");
  widget.setPadding(14, 14, 14, 14);
  const badge = widget.addText(`${item.lang}${item.sub ? " · " + item.sub : ""}`);
  badge.font = Font.boldSystemFont(11);
  badge.textColor =
    item.lang === "FR"
      ? item.gender === "f"
        ? new Color("#FF2D55")
        : new Color("#0A84FF")
      : item.lang === "JA"
        ? new Color("#FF9500")
        : new Color("#0A84FF");

  widget.addSpacer(4);
  const wordTxt = widget.addText(item.word);
  wordTxt.font = Font.boldSystemFont(20);
  wordTxt.textColor = Color.white();
  wordTxt.minimumScaleFactor = 0.7;

  widget.addSpacer(4);
  const zhTxt = widget.addText(item.zh);
  zhTxt.font = Font.mediumSystemFont(14);
  zhTxt.textColor = new Color("#E5E5EA");
  zhTxt.lineLimit = 2;
}

if (!config.runsInWidget) {
  await widget.presentAccessoryRectangular();
}
Script.setWidget(widget);
Script.complete();
