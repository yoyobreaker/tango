import type { FrenchGender, Language } from '../types/vocab';

export interface DailyBankItem {
  id: string;
  language: Language;
  word: string;
  meaningZh: string;
  pos: string;
  example: string;
  exampleZh: string;
  article?: string;
  gender?: FrenchGender;
  reading?: string;
  furigana?: string;
  phonetic?: string;
}

export const LANGUAGE_LEVEL_LABELS: Record<Language, string> = {
  fr: 'A1–A2 生活常用',
  ja: 'B2 生活進階',
  en: 'B1–B2 生活・數學',
};

const fr = (
  id: string,
  article: string,
  gender: FrenchGender,
  word: string,
  pos: string,
  meaningZh: string,
  example: string,
  exampleZh: string
): DailyBankItem => ({
  id: `bank-fr-${id}`,
  language: 'fr',
  article: article || undefined,
  gender,
  word,
  pos,
  meaningZh,
  example,
  exampleZh,
});

const ja = (
  id: string,
  word: string,
  reading: string,
  furigana: string,
  pos: string,
  meaningZh: string,
  example: string,
  exampleZh: string
): DailyBankItem => ({
  id: `bank-ja-${id}`,
  language: 'ja',
  word,
  reading,
  furigana,
  pos,
  meaningZh,
  example,
  exampleZh,
});

const en = (
  id: string,
  word: string,
  phonetic: string,
  pos: string,
  meaningZh: string,
  example: string,
  exampleZh: string
): DailyBankItem => ({
  id: `bank-en-${id}`,
  language: 'en',
  word,
  phonetic,
  pos,
  meaningZh,
  example,
  exampleZh,
});

export const DAILY_WORD_BANK: DailyBankItem[] = [
  // ==========================================================
  // French (FR) - 45 everyday A1-A2 words
  // ==========================================================
  fr('matin', 'le', 'm', 'matin', 'n.m.', '早上；早晨', 'Je bois un thé chaud le matin.', '我早上會喝一杯熱茶。'),
  fr('cuisine', 'la', 'f', 'cuisine', 'n.f.', '廚房；料理', 'La cuisine est petite mais très lumineuse.', '廚房不大，但非常明亮。'),
  fr('quartier', 'le', 'm', 'quartier', 'n.m.', '街區；社區', 'Mon quartier est calme le soir.', '我住的街區晚上很安靜。'),
  fr('cle', 'la', 'f', 'clé', 'n.f.', '鑰匙', "Où est la clé de l'appartement ?", '公寓的鑰匙在哪裡？'),
  fr('metro', 'le', 'm', 'métro', 'n.m.', '地鐵', 'Je prends le métro pour aller travailler.', '我搭地鐵去上班。'),
  fr('addition', "l'", 'f', 'addition', 'n.f.', '帳單（餐廳結帳）', "L'addition, s'il vous plaît.", '麻煩請給我帳單。'),
  fr('temps', 'le', 'm', 'temps', 'n.m.', '時間；天氣', "Je n'ai pas beaucoup de temps aujourd'hui.", '我今天沒有太多時間。'),
  fr('fenetre', 'la', 'f', 'fenêtre', 'n.f.', '窗戶', 'Tu peux ouvrir la fenêtre ?', '你可以打開窗戶嗎？'),
  fr('billet', 'le', 'm', 'billet', 'n.m.', '車票；門票；鈔票', "J'ai acheté un billet de train en ligne.", '我在網路上買了一張火車票。'),
  fr('valise', 'la', 'f', 'valise', 'n.f.', '行李箱', 'Ma valise est déjà prête pour demain.', '我的行李箱已經為明天準備好了。'),
  fr('marche', 'le', 'm', 'marché', 'n.m.', '市集；傳統市場', 'Le dimanche, nous allons au marché.', '星期天我們會去逛市集。'),
  fr('recette', 'la', 'f', 'recette', 'n.f.', '食譜；做法', 'Cette recette de soupe est très facile.', '這道湯的食譜非常簡單。'),
  fr('rendezvous', 'le', 'm', 'rendez-vous', 'n.m.', '約會；預約', "J'ai rendez-vous chez le dentiste à midi.", '我中午有牙醫預約。'),
  fr('pluie', 'la', 'f', 'pluie', 'n.f.', '雨；雨水', 'Prends un parapluie à cause de la pluie.', '因為下雨，記得帶把傘。'),
  fr('voisin', 'le', 'm', 'voisin', 'n.m.', '鄰居（男性）', 'Mon voisin est très gentil.', '我的鄰居人非常好。'),
  fr('semaine', 'la', 'f', 'semaine', 'n.f.', '星期；週', 'Je fais du sport trois fois par semaine.', '我每週運動三次。'),
  fr('bureau', 'le', 'm', 'bureau', 'n.m.', '辦公室；書桌', 'Il reste au bureau jusqu’à dix-huit heures.', '他待在辦公室直到傍晚六點。'),
  fr('gare', 'la', 'f', 'gare', 'n.f.', '火車站', 'La gare se trouve à dix minutes à pied.', '火車站走路十分鐘就到。'),
  fr('repas', 'le', 'm', 'repas', 'n.m.', '一餐；餐點', 'Le repas du soir est prêt.', '晚餐已經準備好了。'),
  fr('monnaie', 'la', 'f', 'monnaie', 'n.f.', '零錢；貨幣', 'Avez-vous de la monnaie pour le bus ?', '請問您有搭公車的零錢嗎？'),
  fr('magasin', 'le', 'm', 'magasin', 'n.m.', '商店', 'Ce magasin ferme à vingt heures.', '這家商店晚上八點關門。'),
  fr('pharmacie', 'la', 'f', 'pharmacie', 'n.f.', '藥局', 'La pharmacie est juste en face de la poste.', '藥局就在郵局正對面。'),
  fr('fromage', 'le', 'm', 'fromage', 'n.m.', '起司；乳酪', 'J’aime manger du fromage avec du pain.', '我喜歡把起司配麵包一起吃。'),
  fr('boisson', 'la', 'f', 'boisson', 'n.f.', '飲料', 'Quelle boisson voulez-vous commander ?', '請問您想點什麼飲料？'),
  fr('chemin', 'le', 'm', 'chemin', 'n.m.', '路；路徑', 'C’est le chemin le plus court vers le parc.', '這是去公園最近的一條路。'),
  fr('adresse', "l'", 'f', 'adresse', 'n.f.', '地址', 'Peux-tu m’envoyer ton adresse ?', '你可以傳你的地址給我嗎？'),
  fr('prix', 'le', 'm', 'prix', 'n.m.', '價格；價錢', 'Le prix de ce manteau est raisonnable.', '這件外套的價格很合理。'),
  fr('sortie', 'la', 'f', 'sortie', 'n.f.', '出口；外出活動', 'La sortie du métro est à gauche.', '地鐵出口在左邊。'),
  fr('message', 'le', 'm', 'message', 'n.m.', '訊息', 'Je t’envoie un message dès que j’arrive.', '我一到就傳訊息給你。'),
  fr('heure', "l'", 'f', 'heure', 'n.f.', '小時；時間點', 'À quelle heure commence le film ?', '電影幾點開始？'),
  fr('chercher', '', 'none', 'chercher', 'v.', '尋找；去接（人）', 'Je cherche mes lunettes partout.', '我到處都在找我的眼鏡。'),
  fr('choisir', '', 'none', 'choisir', 'v.', '選擇', 'Prends ton temps pour choisir un dessert.', '慢慢挑選你要的甜點。'),
  fr('commander', '', 'none', 'commander', 'v.', '點餐；訂購', 'Nous sommes prêts à commander.', '我們準備好要點餐了。'),
  fr('payer', '', 'none', 'payer', 'v.', '付款；支付', 'Je voudrais payer par carte, merci.', '我想用刷卡付款，謝謝。'),
  fr('oublier', '', 'none', 'oublier', 'v.', '忘記', 'N’oublie pas ton sac avant de partir.', '出門前別忘了你的包包。'),
  fr('essayer', '', 'none', 'essayer', 'v.', '嘗試；試穿', 'Je peux essayer cette veste en taille M ?', '我可以試穿這件 M 號的外套嗎？'),
  fr('rentrer', '', 'none', 'rentrer', 'v.', '回家；回來', 'Je rentre chez moi vers dix-neuf heures.', '我大約晚上七點回家。'),
  fr('partager', '', 'none', 'partager', 'v.', '分享；分攤', 'On partage une pizza pour le dîner ?', '我們晚餐一起分一個披薩好嗎？'),
  fr('attendre', '', 'none', 'attendre', 'v.', '等待', 'J’attends le bus depuis cinq minutes.', '我等公車等了五分鐘。'),
  fr('comprendre', '', 'none', 'comprendre', 'v.', '理解；聽懂', 'Pouvez-vous parler plus lentement pour que je comprenne ?', '您能說慢一點好讓我聽懂嗎？'),
  fr('pratique', '', 'none', 'pratique', 'adj.', '實用的；方便的', 'Ce petit sac est vraiment pratique en voyage.', '這個小包旅行時真的很實用。'),
  fr('propre', '', 'none', 'propre', 'adj.', '乾淨的；自己的', 'La chambre est propre et bien rangée.', '房間乾淨又整齊。'),
  fr('gratuit', '', 'none', 'gratuit', 'adj.', '免費的', 'L’entrée du musée est gratuite ce dimanche.', '這週日博物館免費入場。'),
  fr('fatigue', '', 'none', 'fatigué', 'adj.', '疲倦的；累的', 'Je suis un peu fatigué après cette longue journée.', '忙碌一整天後我有點累了。'),
  fr('souvent', '', 'none', 'souvent', 'adv.', '經常；常常', 'Nous allons souvent au cinéma le vendredi.', '我們星期五常常去看電影。'),

  // ==========================================================
  // Japanese (JA) - 45 everyday B2 / N2 words
  // ==========================================================
  ja('kikubari', '気配り', 'きくばり', '気[き]配[くば]り', '名詞', '細心關照；體貼周到', '彼女のさりげない気配りにはいつも助けられている。', '我總是受到她不著痕跡的細心關照幫助。'),
  ja('tegoro', '手頃', 'てごろ', '手[て]頃[ごろ]', 'な形容詞', '（價格、大小）適中；合適', '駅の近くに手頃な値段の定食屋を見つけた。', '我在車站附近找到一家價錢實惠的定食店。'),
  ja('medo', '目処', 'めど', '目[め]処[ど]', '名詞', '眉目；著落；預計目標', '引っ越しの準備は週末までに目処が立ちそうだ。', '搬家的準備看來週末前就能有個眉目。'),
  ja('yarikuri', 'やりくり', 'やりくり', 'やりくり', '名詞・する動詞', '調度；精打細算安排（時間或金錢）', '忙しい中でも何とか時間をやりくりして運動している。', '即使很忙，我也設法擠出時間運動。'),
  ja('sashitsukae', '差し支え', 'さしつかえ', '差[さ]し支[つか]え', '名詞', '妨礙；不便之處', '差し支えなければ、ご予定を教えていただけますか。', '如果不方便的話沒關係，請問方便告知您的行程嗎？'),
  ja('miawaseru', '見合わせる', 'みあわせる', '見[み]合[あ]わせる', '他動詞', '暫緩；觀望；互相對看', '台風が近づいているため、外出は見合わせることにした。', '因為颱風接近，決定暫緩外出。'),
  ja('tachiyoru', '立ち寄る', 'たちよる', '立[た]ち寄[よ]る', '自動詞', '順道拜訪；順路去', '仕事帰りにスーパーへ立ち寄って夕食を買う。', '下班回家的路上順道去超市買晚餐。'),
  ja('tema', '手間', 'てま', '手[て]間[ま]', '名詞', '工夫；手續；麻煩', 'このアプリを使うと予約の手間が省ける。', '使用這個 App 可以省去預約的麻煩。'),
  ja('kokoroatari', '心当たり', 'こころあたり', '心[こころ]当[あ]たり', '名詞', '頭緒；印象；心裡有數', '鍵を置いた場所にまったく心当たりがない。', '我完全想不起來鑰匙放哪裡了。'),
  ja('ichidanraku', '一段落', 'いちだんらく', '一[いち]段[だん]落[らく]', '名詞・する動詞', '告一段落', '大きな仕事が一段落したので、少し休みたい。', '大工作告一段落了，想稍微休息一下。'),
  ja('kigane', '気兼ね', 'きがね', '気[き]兼[が]ね', '名詞・する動詞', '顧忌；客氣；拘束', '気兼ねなく何でも相談してくださいね。', '請不要客氣，什麼事都可以找我商量。'),
  ja('najimu', '馴染む', 'なじむ', '馴[な]染[じ]む', '自動詞', '適應；習慣；融洽相處', '新しい職場にもようやく馴染んできた。', '我總算逐漸適應新職場了。'),
  ja('hikaeme', '控えめ', 'ひかえめ', '控[ひか]えめ', 'な形容詞', '節制；低調；保守少量', '健康のために塩分は控えめにしている。', '為了健康，我盡量少吃鹽分。'),
  ja('tehai', '手配', 'てはい', '手[て]配[はい]', '名詞・する動詞', '安排；張羅；預訂', '旅行の前にホテルと電車のチケットを手配した。', '旅行前我先安排好了飯店和火車票。'),
  ja('miotosu', '見落とす', 'みおとす', '見[み]落[お]とす', '他動詞', '看漏；疏忽', '契約書の細かい注意書きを見落としていた。', '我漏看了合約書裡細小的注意事項。'),
  ja('hikiukeru', '引き受ける', 'ひきうける', '引[ひ]き受[う]ける', '他動詞', '承接；答應承擔', '急な頼みだったが、快く引き受けてくれた。', '雖然是臨時的請求，他還是爽快答應幫忙。'),
  ja('maniawaseru', '間に合わせる', 'まにあわせる', '間[ま]に合[あ]わせる', '他動詞', '湊合著用；趕在期限內完成', '傘がなかったので、駅の売店の折りたたみ傘で間に合わせた。', '因為沒帶傘，就先在車站商店買把摺疊傘應急。'),
  ja('ikichigai', '行き違い', 'いきちがい', '行[い]き違[ちが]い', '名詞', '誤會；溝通誤差；擦肩而過', '連絡の行き違いで、待ち合わせ時間がずれてしまった。', '因為聯絡上出了誤差，碰面時間錯開了。'),
  ja('warikiru', '割り切る', 'わりきる', '割[わ]り切[き]る', '他動詞', '想開；看開；乾脆地劃清', '失敗したことは仕方ないと割り切って次に進もう。', '已經失敗的事就想開一點，繼續往前走吧。'),
  ja('kirikaeru', '切り替える', 'きりかえる', '切[き]り替[か]える', '他動詞', '轉換（心情、模式）', 'コーヒーを飲んで気分を切り替えてから勉強しよう。', '喝杯咖啡轉換一下心情再來念書吧。'),
  ja('fumaeru', '踏まえる', 'ふまえる', '踏[ふ]まえる', '他動詞', '根據；基於（事實、經驗）', '前回の反省を踏まえて、やり方を少し変えた。', '基於上次的反省，我稍微調整了做法。'),
  ja('ochitsuku', '落ち着く', 'おちつく', '落[お]ち着[つ]く', '自動詞', '冷靜下來；安定；令人安心', 'このカフェは照明が優しくてとても落ち着く。', '這家咖啡廳燈光柔和，讓人非常放鬆安心。'),
  ja('kokorozuyoi', '心強い', 'こころづよい', '心[こころ]強[づよ]い', 'い形容詞', '讓人安心的；可靠的；有底氣', '経験豊富な先輩が一緒だと本当に心強い。', '有經驗豐富的前輩一起在真的令人很安心。'),
  ja('nanigenai', '何気ない', 'なにげない', '何[なに]気[げ]ない', 'い形容詞', '無意間的；不經意的；平常的', '友人の何気ない一言に励まされた。', '朋友不經意的一句話鼓勵了我。'),
  ja('monotarinai', '物足りない', 'ものたりない', '物[もの]足[た]りない', 'い形容詞', '總覺得不夠；美中不足', 'この味付けは少し物足りないので、胡椒を足そう。', '這道菜味道有點不夠，加點胡椒吧。'),
  ja('igokochi', '居心地', 'いごこち', '居[い]心[ごこ]地[ち]', '名詞', '待著的舒適感', '部屋を片付けたら、前より居心地がよくなった。', '整理完房間後，待起來比以前舒服多了。'),
  ja('ikinuki', '息抜き', 'いきぬき', '息[いき]抜[ぬ]き', '名詞・する動詞', '喘口氣；放鬆消遣', '週末は映画を見ていい息抜きになった。', '週末看場電影成了很好的放鬆。'),
  ja('aishou', '相性', 'あいしょう', '相[あい]性[しょう]', '名詞', '契合度；合得來程度', 'この靴は私の足と相性が良くて歩きやすい。', '這雙鞋跟我的腳很合，很好走。'),
  ja('yuuzuu', '融通', 'ゆうずう', '融[ゆう]通[ずう]', '名詞・する動詞', '通融；變通；彈性', 'シフトの時間をもう少し融通してもらえると助かる。', '如果班表時間能再稍微通融一下就幫大忙了。'),
  ja('sakinobashi', '先延ばし', 'さきのばし', '先[さき]延[の]ばし', '名詞・する動詞', '拖延；延後', '面倒な手続きほど先延ばしにしないほうがいい。', '越是麻煩的手續越不該拖延。'),
  ja('tegiwa', '手際', 'てぎわ', '手[て]際[ぎわ]', '名詞', '手法；俐落程度', '店員さんの手際が良くて、すぐ注文が出てきた。', '店員動作非常俐落，餐點很快就送來了。'),
  ja('mudazukai', '無駄遣い', 'むだづかい', '無[む]駄[だ]遣[づか]い', '名詞・する動詞', '浪費（金錢、時間）', 'セールだからといって無駄遣いはしないようにしよう。', '可別因為打折就亂花錢。'),
  ja('komameni', 'こまめに', 'こまめに', 'こまめに', '副詞', '勤快地；頻繁且細心地', '夏場はこまめに水分補給をすることが大切だ。', '夏天勤快補充水分很重要。'),
  ja('surechigau', 'すれ違う', 'すれちがう', 'すれ違[ちが]う', '自動詞', '擦身而過；（意見、時間）錯開', '朝の改札前で同じクラスの友人とすれ違った。', '早上在剪票口前跟同班朋友擦身而過。'),
  ja('toriyoseru', '取り寄せる', 'とりよせる', '取[と]り寄[よ]せる', '他動詞', '郵購；調貨訂購', '地元の人気のお菓子をネットでお取り寄せした。', '我在網路上訂購了家鄉的人氣點心寄過來。'),
  ja('minaosu', '見直す', 'みなおす', '見[み]直[なお]す', '他動詞', '重新檢視；刮目相看', '毎月の固定費を一度見直してみるつもりだ。', '我打算重新檢視一次每月的固定開銷。'),
  ja('kigakiku', '気が利く', 'きがきく', '気[き]が利[き]く', '慣用表現', '機靈；貼心；會看場合做事', '彼はいつも周囲をよく見ていて本当に気が利く。', '他總是很注意周遭情況，真的很貼心。'),
  ja('oriai', '折り合い', 'おりあい', '折[お]り合[あ]い', '名詞', '妥協點；折衷達成一致', 'お互いの希望を出して、ようやく折り合いがついた。', '雙方提出各自期望後，總算找到了折衷點。'),
  ja('konki', '根気', 'こんき', '根[こん]気[き]', '名詞', '毅力；耐性', '語学の習得には何よりも根気が必要だ。', '學好語言最需要的就是耐心與毅力。'),
  ja('todokooru', '滞る', 'とどこおる', '滞[とどこお]る', '自動詞', '停滯；延誤；積壓', '大雪の影響で荷物の配達が滞っている。', '受大雪影響，包裹配送延誤了。'),
  ja('sokonau', '損なう', 'そこなう', '損[そこ]なう', '他動詞', '損害；破壞（氣氛、健康）', '無理なダイエットはかえって健康を損なう。', '過度的節食反而會損害健康。'),
  ja('meboshi', '目星', 'めぼし', '目[め]星[ぼし]', '名詞', '大致鎖定的目標；頭緒', '次の旅行先はすでにいくつか目星をつけている。', '下一次的旅行地點我已經大致鎖定幾個目標了。'),
  ja('awatadashii', 'あわただしい', 'あわただしい', 'あわただしい', 'い形容詞', '匆忙的；慌忙的', '年末は何かとあわただしく過ぎていく。', '年底總是忙忙碌碌地一下就過去了。'),
  ja('katazuku', '片付く', 'かたづく', '片[かた]付[づ]く', '自動詞', '整理好；解決完畢', 'ようやく机の上が片付いてすっきりした。', '書桌終於收拾乾淨，整個人清爽多了。'),
  ja('tsugou', '都合', 'つごう', '都[つ]合[ごう]', '名詞', '時間方便與否；情況', '今週の金曜日なら午後から都合がつきます。', '這週五的話，我下午開始有空。'),

  // ==========================================================
  // English (EN) - 45 high-frequency B1-B2 everyday & math words
  // ==========================================================
  en('budget', 'budget', '/ˈbʌdʒ.ɪt/', 'n. / v.', '預算；編列預算', 'We set a monthly budget for groceries and eating out.', '我們為採買和外食訂了每個月的預算。'),
  en('fraction', 'fraction', '/ˈfræk.ʃən/', 'n.', '分數（數學）；一小部分', 'Write the decimal 0.25 as a simple fraction.', '把小數 0.25 寫成最簡分數。'),
  en('available', 'available', '/əˈveɪ.lə.bəl/', 'adj.', '有空的；可用的；買得到的', 'Are you available for a quick coffee this afternoon?', '你今天下午有空快速喝杯咖啡嗎？'),
  en('ratio', 'ratio', '/ˈreɪ.ʃi.oʊ/', 'n.', '比率；比例', 'The recipe uses a two-to-one ratio of water to rice.', '這份食譜的水米比例是二比一。'),
  en('delivery', 'delivery', '/dɪˈlɪv.ər.i/', 'n.', '外送；宅配；遞送', 'The package delivery arrived right before dinner.', '包裹宅配剛好在晚餐前送達。'),
  en('variable', 'variable', '/ˈver.i.ə.bəl/', 'n. / adj.', '變數；可變的', 'In this formula, x is the independent variable.', '在這個公式中，x 是自變數。'),
  en('appointment', 'appointment', '/əˈpɔɪnt.mənt/', 'n.', '預約；約定會面', 'I have a dentist appointment at three o’clock.', '我三點有牙醫預約。'),
  en('estimate', 'estimate', '/ˈes.tə.meɪt/', 'v. / n.', '估算；估計值', 'Try to estimate the total before using a calculator.', '用計算機前，先試著估算總和。'),
  en('refund', 'refund', '/ˈriː.fʌnd/', 'n. / v.', '退款；退費', 'The store gave me a full refund for the damaged cup.', '店家把破損的杯子全額退費給我了。'),
  en('angle', 'angle', '/ˈæŋ.ɡəl/', 'n.', '角度；角', 'A right triangle always has one ninety-degree angle.', '直角三角形一定有一個九十度角。'),
  en('commute', 'commute', '/kəˈmjuːt/', 'v. / n.', '通勤；上下班路程', 'My morning commute takes about twenty minutes by train.', '我早上搭火車通勤大約二十分鐘。'),
  en('percent', 'percent', '/pərˈsent/', 'n. / adv.', '百分比；百分之…', 'The jacket is twenty percent off this weekend.', '這件外套這週末打八折（減百分之二十）。'),
  en('grocery', 'grocery', '/ˈɡroʊ.sər.i/', 'n.', '雜貨；生鮮食品', 'I stopped by the grocery store to buy milk and eggs.', '我順路去超市買了牛奶和雞蛋。'),
  en('formula', 'formula', '/ˈfɔːr.mjə.lə/', 'n.', '公式；算式；配方', 'We used the area formula to find the size of the room.', '我們用面積公式算出房間的大小。'),
  en('confirm', 'confirm', '/kənˈfɜːrm/', 'v.', '確認；證實', 'Please confirm your seat number before boarding.', '登機前請先確認您的座位號碼。'),
  en('factor', 'factor', '/ˈfæk.tər/', 'n. / v.', '因數；因素；因式分解', 'Three and four are both factors of twelve.', '三和四都是十二的因數。'),
  en('luggage', 'luggage', '/ˈlʌɡ.ɪdʒ/', 'n.', '行李（不可數）', 'Keep your luggage close while waiting at the station.', '在車站等車時請把行李放在身邊。'),
  en('function', 'function', '/ˈfʌŋk.ʃən/', 'n. / v.', '函數；功能；運作', 'Graph the function y equals two x plus one.', '畫出函數 y = 2x + 1 的圖形。'),
  en('convenient', 'convenient', '/kənˈviːn.jənt/', 'adj.', '方便的；便利的', 'Living near the subway station is very convenient.', '住在捷運站附近非常方便。'),
  en('decimal', 'decimal', '/ˈdes.ə.məl/', 'n. / adj.', '小數；十進位的', 'Round your answer to two decimal places.', '請將答案四捨五入到小數點後兩位。'),
  en('arrange', 'arrange', '/əˈreɪndʒ/', 'v.', '安排；整理；排列', 'Let’s arrange a meeting sometime next week.', '我們下週找個時間安排開會吧。'),
  en('integer', 'integer', '/ˈɪn.tə.dʒər/', 'n.', '整數', 'Negative five, zero, and seven are all integers.', '負五、零和七都是整數。'),
  en('expense', 'expense', '/ɪkˈspens/', 'n.', '開銷；費用；支出', 'Rent is usually the biggest monthly expense.', '房租通常是每個月最大的開銷。'),
  en('parallel', 'parallel', '/ˈpær.ə.lel/', 'adj. / n.', '平行的；平行線', 'Two parallel lines on a plane never cross each other.', '平面上的兩條平行線永遠不會相交。'),
  en('routine', 'routine', '/ruːˈtiːn/', 'n. / adj.', '日常作息；例行公事', 'A short morning walk is part of my daily routine.', '早上短暫散步是我日常作息的一部分。'),
  en('probability', 'probability', '/ˌprɑː.bəˈbɪl.ə.ti/', 'n.', '機率；可能性', 'The probability of rolling a six on a fair die is one in six.', '擲一顆公正骰子擲出六點的機率是六分之一。'),
  en('compare', 'compare', '/kəmˈper/', 'v.', '比較；對照', 'Always compare prices before buying a new phone.', '買新手機前務必先比價。'),
  en('perimeter', 'perimeter', '/pəˈrɪm.ə.tər/', 'n.', '周長；外圍邊界', 'Add all four sides to find the perimeter of the rectangle.', '把四條邊相加就能求出長方形的周長。'),
  en('replace', 'replace', '/rɪˈpleɪs/', 'v.', '替換；更換；取代', 'It is time to replace the battery in this clock.', '該換掉這個時鐘的電池了。'),
  en('diameter', 'diameter', '/daɪˈæm.ə.tər/', 'n.', '直徑', 'The diameter of a circle is twice its radius.', '圓的直徑是半徑的兩倍。'),
  en('recommend', 'recommend', '/ˌrek.əˈmend/', 'v.', '推薦；建議', 'Can you recommend a quiet cafe near the station?', '你可以推薦車站附近一間安靜的咖啡廳嗎？'),
  en('radius', 'radius', '/ˈreɪ.di.əs/', 'n.', '半徑', 'Measure the radius from the center to the edge.', '從圓心量到邊緣就是半徑。'),
  en('cancel', 'cancel', '/ˈkæn.səl/', 'v.', '取消；作廢', 'We had to cancel the picnic because of heavy rain.', '因為下大雨，我們只好取消野餐。'),
  en('volume', 'volume', '/ˈvɑːl.juːm/', 'n.', '體積；容量；音量', 'Multiply length, width, and height to calculate the volume.', '把長、寬、高相乘就能算出體積。'),
  en('ingredient', 'ingredient', '/ɪnˈɡriː.di.ənt/', 'n.', '食材；原料；成分', 'Fresh basil is the key ingredient in this pasta sauce.', '新鮮羅勒是這道義大利麵醬的關鍵食材。'),
  en('slope', 'slope', '/sloʊp/', 'n.', '斜率；坡度', 'A positive slope means the line rises from left to right.', '正斜率代表直線由左往右上升。'),
  en('prefer', 'prefer', '/prɪˈfɜːr/', 'v.', '偏愛；較喜歡', 'I prefer studying in the morning when the house is quiet.', '我比較喜歡在早上家裡安靜的時候念書。'),
  en('median', 'median', '/ˈmiː.di.ən/', 'n. / adj.', '中位數；中間的', 'Sort the numbers in order to find the median.', '把數字依序排列就能找出中位數。'),
  en('neighbor', 'neighbor', '/ˈneɪ.bər/', 'n.', '鄰居', 'Our neighbor watered the plants while we were away.', '我們不在家時，鄰居幫忙澆了花。'),
  en('coordinate', 'coordinate', '/koʊˈɔːr.dən.ət/', 'n.', '座標', 'Plot the point at coordinate three comma four.', '在座標 (3, 4) 的位置標出這個點。'),
  en('deadline', 'deadline', '/ˈded.laɪn/', 'n.', '截止期限', 'We finished the group project two days before the deadline.', '我們在截止期限前兩天完成了分組報告。'),
  en('multiply', 'multiply', '/ˈmʌl.tə.plaɪ/', 'v.', '相乘；乘以；倍增', 'Multiply the price by three to get the total cost.', '把價格乘以三就能得出總費用。'),
  en('discount', 'discount', '/ˈdɪs.kaʊnt/', 'n. / v.', '折扣；打折', 'Students get a ten-percent discount at the bookstore.', '學生在這家書店可以享九折優惠。'),
  en('symmetry', 'symmetry', '/ˈsɪm.ə.tri/', 'n.', '對稱；對稱性', 'A square has four lines of symmetry.', '正方形有四條對稱軸。'),
  en('approximate', 'approximate', '/əˈprɑːk.sə.mət/', 'adj. / v.', '大約的；近似的；估算', 'The approximate travel time to the airport is forty minutes.', '前往機場的車程大約是四十分鐘。'),
];
