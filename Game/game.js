// こいこい道中 — ルールだけ(画面に触らない)。node でも読める。
(function (root) {
'use strict';

const P = {
  hand: 8, field: 8,        // 【手札の枚数】【場札の枚数】
  lanterns: 3,              // 【提灯(やり直せる回数)】
  startCoins: 4,            // 【はじめの小判】
  targets: [2, 3, 4, 6, 10, 16, 26, 45, 75, 130, 220, 400], // 【月ごとの目標(文)】
  cycleGrow: 10,            // 【二巡目からの目標の倍率(巡ごと)】
  shunBonus: 1,             // 【旬の札を取ったときの文】
  shopSize: 4, reroll: 2, rerollGrow: 2, // 【茶屋の品数】【品替えの小判】【同じ茶屋で品替えするたびに上がる小判】
  priceGrow: 1.6,           // 【同じお守りを買い足すたびに上がる値段(倍)】
  lanternPrice: 5, lanternGrow: 2, // 【提灯の値段】【提灯を1つ買うごとに上がる小判】
  baseCoin: 2,              // 【勝った月にもらえる小判】
  rarWeight: [0, 10, 6, 2.5, 0.8], // 【珍しさ★1〜★4ごとの茶屋での出やすさ】
  rarGrow: [0, 1, 1.5, 2.5, 4],     // 【珍しさ★1〜★4ごとの、育てたときの伸び(Lv2からの1段の効き目に掛かる)】
};

// 難しさ: 物差しは tools/sim_hana_diff.js の「よく考える」自動プレイ(お守り101種・旅の風16種込み)が十二か月を越える率。
// ふつう 約80% / 難しい 約5% / 鬼 約0.01%
const DIFFS = {
  normal: { name: 'ふつう', targetMul: 1, targetRamp: 0.88, lanterns: P.lanterns, startCoins: P.startCoins, lordSmart: 0 },
  hard: { name: '難しい', targetMul: 1, targetRamp: 2.9, lanterns: P.lanterns, startCoins: P.startCoins, lordSmart: 0 }, // 【目標の倍率】【月ごとに目標へ掛かる倍率】【提灯】【はじめの小判】【主の賢さ+】
  oni: { name: '鬼', targetMul: 1, targetRamp: 9.3, lanterns: 2, startCoins: P.startCoins, lordSmart: 0.5 },
};
const DIFF_ORDER = ['normal', 'hard', 'oni'];
const diffOf = st => DIFFS[st && st.diff] || DIFFS.normal;

// 札: m=月(1〜12), k=種類, tag=特別な札
const KIND_VAL = { hikari: 4, tane: 3, tan: 2, kasu: 1 };
const MONTHS = [
  { name: '一月', flower: '松', col: '#2f8f4a', cards: [['hikari', 'tsuru'], ['tan', 'aka'], ['kasu'], ['kasu']] },
  { name: '二月', flower: '梅', col: '#e8455a', cards: [['tane', 'uguisu'], ['tan', 'aka'], ['kasu'], ['kasu']] },
  { name: '三月', flower: '桜', col: '#ff8fb0', cards: [['hikari', 'maku'], ['tan', 'aka'], ['kasu'], ['kasu']] },
  { name: '四月', flower: '藤', col: '#8f6ad8', cards: [['tane', 'hototogisu'], ['tan', 'kusa'], ['kasu'], ['kasu']] },
  { name: '五月', flower: '菖蒲', col: '#4a6ad8', cards: [['tane', 'yatsuhashi'], ['tan', 'kusa'], ['kasu'], ['kasu']] },
  { name: '六月', flower: '牡丹', col: '#d83a7a', cards: [['tane', 'chou'], ['tan', 'ao'], ['kasu'], ['kasu']] },
  { name: '七月', flower: '萩', col: '#c94a5a', cards: [['tane', 'ino'], ['tan', 'kusa'], ['kasu'], ['kasu']] },
  { name: '八月', flower: '芒', col: '#8a7a4a', cards: [['hikari', 'tsuki'], ['tane', 'kari'], ['kasu'], ['kasu']] },
  { name: '九月', flower: '菊', col: '#e8a21f', cards: [['tane', 'sakazuki'], ['tan', 'ao'], ['kasu'], ['kasu']] },
  { name: '十月', flower: '紅葉', col: '#e8602a', cards: [['tane', 'shika'], ['tan', 'ao'], ['kasu'], ['kasu']] },
  { name: '十一月', flower: '柳', col: '#4a9a6a', cards: [['hikari', 'ame'], ['tane', 'tsubame'], ['tan', 'kusa'], ['kasu']] },
  { name: '十二月', flower: '桐', col: '#6a5ab8', cards: [['hikari', 'houou'], ['kasu'], ['kasu'], ['kasu']] },
];
const CARDS = [];
MONTHS.forEach((M, i) => M.cards.forEach(([k, tag], j) => CARDS.push({ id: i * 4 + j, m: i + 1, k, tag: tag || null })));

// お守り: 同じものを買い足すと Lv が上がって効き目が伸びる(max があるものだけ上限)。
// text は Lv1 の説明、up は Lv が1上がるごとの伸び。
const grow = (v, n) => n > 0 ? 1 + (v - 1) * n : 1;   // ×v を Lvn で 1+(v-1)n に
// rar: 珍しさ★1〜★4。強さで決める(★1 加点・小判 / ★2 条件つき×2〜×3 / ★3 ×4〜×9・決まりを大きく変える / ★4 累乗で伸びる・×12以上)。出やすさと育てたときの伸びは P.rarWeight と P.rarGrow。fam: 系統(茶屋は持っている系統の品を出しやすい)。seal: 絵の無いお守りの印の字。
// factor(f, n) = 掛け算、add(f, n) = 文の足し算(役があるときだけ)、coin(f, n, st) = 勝った月の小判。f は factsOf の中身。
// kind: take=札取り points=役・加点 mult=掛け算 koi=こいこい coin=小判 rule=決まり(ルールそのものを変える)
const CHARMS = {
  // ---- はじめからの24種 ----
  ougi: { name: '先見の扇', text: '山札が2枚先まで見える', up: 'さらに1枚先まで(Lv2まで)', price: 4, kind: 'take', max: 2, rar: 1, fam: 'take' },
  sode: { name: '大きな袖', text: '手札が1枚ふえる', up: '手札さらに+1(Lv3まで)', price: 6, kind: 'take', max: 3, rar: 2, fam: 'take' },
  hanabusa: { name: '花吹雪', text: '場札が2枚ふえる', up: '場札さらに+2(Lv2まで)', price: 5, kind: 'take', max: 2, rar: 1, fam: 'field' },
  amagoi: { name: '雨乞いの鈴', text: '柳の札はどの月とも合う', up: '', price: 7, kind: 'take', max: 1, rar: 2, fam: 'take' },
  sakazuki: { name: '朱の盃', text: '「〜で一杯」がそれぞれ +5文', up: '+5文ずつ', price: 5, kind: 'points', rar: 1, fam: 'cup' },
  kasu: { name: '落ち葉かご', text: 'カスの役が8枚から', up: 'さらに2枚少なく(Lv2まで)', price: 5, kind: 'points', max: 2, rar: 1, fam: 'kasu' },
  tanzaku: { name: '短冊箱', text: '短冊の役が4枚から', up: 'さらに1枚少なく(Lv2まで)', price: 4, kind: 'points', max: 2, rar: 1, fam: 'tan' },
  koi: { name: '鯉のぼり', text: 'こいこいの基本倍率が +2ずつ', up: 'こいこい1回の倍率 +1', price: 6, kind: 'koi', rar: 2, fam: 'koi' },
  maneki: { name: '招き猫', text: '勝った月の小判 +2', up: '小判 +2ずつ', price: 4, kind: 'coin', rar: 1, fam: 'coin' },
  shun: { name: '旬の香', text: '旬の札が1枚につき +2文（通常は+1文）', up: '旬 +1文ずつ', price: 4, kind: 'points', rar: 1, fam: 'shun' },
  seedbox: { name: '種まき袋', text: 'タネの役が4枚から', up: 'さらに1枚少なく(Lv2まで)', price: 4, kind: 'points', max: 2, rar: 1, fam: 'tane' },
  ink: { name: '金墨の筆', text: '赤短・青短がそれぞれ +4文', up: '+4文ずつ', price: 6, kind: 'points', rar: 1, fam: 'tan' },
  bouquet: { name: '旬花の束', text: '旬の札を取るたび、さらに +3文', up: '+3文ずつ', price: 5, kind: 'points', rar: 1, fam: 'shun' },
  crane: { name: '折り鶴', text: '光の役が +2文。五光なら +6文', up: '+2文ずつ', price: 5, kind: 'points', rar: 1, fam: 'hikari' },
  mirror: { name: '合わせ鏡', text: '手札とめくりの両方で取れた回数だけ ×2（最大4回）', up: '1回ごとの倍率 +1', price: 8, kind: 'mult', rar: 4, fam: 'dual', open: 1, factor: (s, n) => (1 + n) ** Math.min(s.duals, 4) },
  calendar: { name: '花暦', text: '6か月以上の札を取ると ×3、9か月以上で ×6', up: '×が +2 / +5ずつ', price: 6, kind: 'mult', rar: 3, fam: 'season', open: 1, factor: (s, n) => s.months >= 9 ? grow(6, n) : s.months >= 6 ? grow(3, n) : 1 },
  starlight: { name: '天の光', text: '光札3枚で ×5、4枚で ×9、5枚で ×15', up: '×がそれぞれ伸びる', price: 10, kind: 'mult', rar: 4, fam: 'hikari', open: 1, factor: (s, n) => s.lights === 5 ? grow(15, n) : s.lights === 4 ? grow(9, n) : s.lights === 3 ? grow(5, n) : 1 },
  festival: { name: '百花祭', text: '役が2種類で ×3、3種類以上で ×6', up: '×が +2 / +5ずつ', price: 7, kind: 'mult', rar: 3, fam: 'yaku', open: 1, factor: (s, n) => s.yaku.size >= 3 ? grow(6, n) : s.yaku.size >= 2 ? grow(3, n) : 1 },
  mooncup: { name: '月夜の大盃', text: '「〜で一杯」を片方そろえると ×4、両方で ×9', up: '×が +3 / +8ずつ', price: 8, kind: 'mult', rar: 3, fam: 'cup', open: 1, factor: (s, n) => s.cups === 2 ? grow(9, n) : s.cups === 1 ? grow(4, n) : 1 },
  thunder: { name: '雷鯉', text: 'こいこい1回につき ×3（例：2回で ×9）', up: '1回ごとの倍率 +2', price: 9, kind: 'koi', rar: 4, fam: 'koi', open: 1, factor: (s, n) => (1 + 2 * n) ** s.calls },
  phoenix: { name: '残り火の鳳凰', text: '提灯が2つ以下で ×2、最後の1つで ×5', up: '×が +1 / +4ずつ', price: 6, kind: 'mult', rar: 2, fam: 'lantern', open: 1, factor: (s, n) => s.lanterns <= 1 ? grow(5, n) : s.lanterns === 2 ? grow(2, n) : 1 },
  brocade: { name: '錦の短冊', text: '赤短か青短で ×3、両方そろうと ×8', up: '×が +2 / +7ずつ', price: 7, kind: 'mult', rar: 3, fam: 'tan', open: 1, factor: (s, n) => s.ribbons === 2 ? grow(8, n) : s.ribbons === 1 ? grow(3, n) : 1 },
  beasts: { name: '三獣の印', text: '猪鹿蝶をそろえると ×7', up: '×が +6ずつ', price: 8, kind: 'mult', rar: 3, fam: 'tane', open: 1, factor: (s, n) => s.yaku.has('inoshika') ? grow(7, n) : 1 },
  leafstorm: { name: '落葉千枚', text: 'カスが10枚で ×4、16枚で ×8', up: '×が +3 / +7ずつ', price: 6, kind: 'mult', rar: 3, fam: 'kasu', open: 1, factor: (s, n) => s.plain >= 16 ? grow(8, n) : s.plain >= 10 ? grow(4, n) : 1 },
  lastleaf: { name: '最後の花びら', text: '残り手札が2枚以下で ×3、最後の一手で ×8', up: '×が +2 / +7ずつ', price: 6, kind: 'koi', rar: 3, fam: 'tempo', open: 1, factor: (s, n) => s.hand === 0 ? grow(8, n) : s.hand <= 2 ? grow(3, n) : 1 },
  fireworks: { name: '迎春花火', text: '旬の札2枚で ×2、その月の4枚すべてで ×8', up: '×が +1 / +7ずつ', price: 8, kind: 'mult', rar: 3, fam: 'shun', open: 1, factor: (s, n) => s.seasonal >= 4 ? grow(8, n) : s.seasonal >= 2 ? grow(2, n) : 1 },

  // ---- 光 ----
  tsukiakari: { name: '月明かり', seal: '明', text: '光札1枚につき +3文', up: '+3文ずつ', price: 4, kind: 'points', rar: 1, fam: 'hikari', add: (f, n) => 3 * n * f.lights },
  kagerou: { name: '陽炎の鏡', seal: '陽', text: '光札を1枚でも取っていれば ×2', up: '×+1ずつ', price: 6, kind: 'mult', rar: 2, fam: 'hikari', factor: (f, n) => f.lights >= 1 ? grow(2, n) : 1 },
  gokan: { name: '五光の冠', seal: '冠', text: '五光で ×30', up: '×+20ずつ', price: 9, kind: 'mult', rar: 4, fam: 'hikari', factor: (f, n) => f.lights >= 5 ? 10 + 20 * n : 1 },
  ameyadori: { name: '雨宿りの傘', seal: '傘', text: '雨の光札(柳)を取っていれば ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'hikari', factor: (f, n) => f.tags.has('ame') ? grow(3, n) : 1 },
  hikarinoki: { name: '光の木', seal: '樹', text: '光札3枚以上で勝つと 小判 +4', up: '小判 +4ずつ', price: 5, kind: 'coin', rar: 2, fam: 'hikari', coin: (f, n) => f.lights >= 3 ? 4 * n : 0 },
  ametou: { name: '雨夜の灯', seal: '夜', text: '雨の光札も三光・四光に数える', up: '', price: 6, kind: 'rule', max: 1, rar: 2, fam: 'hikari' },
  kinkan: { name: '金の冠', seal: '金', text: '光札3枚と短冊3枚以上で ×6', up: '×+5ずつ', price: 9, kind: 'mult', rar: 3, fam: 'hikari', open: 1, factor: (f, n) => f.lights >= 3 && f.tan >= 3 ? grow(6, n) : 1 },
  hagoromo: { name: '天の羽衣', seal: '羽', text: '鶴と鳳凰の両方を取っていれば ×6', up: '×+5ずつ', price: 7, kind: 'mult', rar: 3, fam: 'hikari', factor: (f, n) => f.tags.has('tsuru') && f.tags.has('houou') ? grow(6, n) : 1 },
  // ---- 短冊 ----
  akaito: { name: '赤い糸', seal: '糸', text: '短冊1枚につき +2文', up: '+2文ずつ', price: 4, kind: 'points', rar: 1, fam: 'tan', add: (f, n) => 2 * n * f.tan },
  aizome: { name: '藍染めの布', seal: '藍', text: '青短の札1枚につき ×1.5', up: '1枚ごと ×+0.5', price: 7, kind: 'mult', rar: 2, fam: 'tan', factor: (f, n) => (1 + 0.5 * n) ** f.ao },
  tanzakuren: { name: '短冊の簾', seal: '簾', text: '短冊が5枚以上で ×4', up: '×+3ずつ', price: 6, kind: 'mult', rar: 3, fam: 'tan', open: 1, factor: (f, n) => f.tan >= 5 ? grow(4, n) : 1 },
  tanabata: { name: '星合いの笹', seal: '星', text: '赤短・青短が2枚でそろう', up: '', price: 9, kind: 'rule', max: 1, rar: 3, fam: 'tan' },
  fudezutsu: { name: '筆筒', seal: '筆', text: '短冊の役で勝つと 小判 +3', up: '小判 +3ずつ', price: 4, kind: 'coin', rar: 1, fam: 'tan', coin: (f, n) => ['tan', 'akatan', 'aotan'].some(k => f.yaku.has(k)) ? 3 * n : 0 },
  // ---- タネ ----
  kotori: { name: '小鳥の巣', seal: '巣', text: 'タネ1枚につき +2文', up: '+2文ずつ', price: 4, kind: 'points', rar: 1, fam: 'tane', add: (f, n) => 2 * n * f.tane },
  mushikago: { name: '虫かご', seal: '虫', text: 'タネが5枚以上で ×4', up: '×+3ずつ', price: 6, kind: 'mult', rar: 3, fam: 'tane', open: 1, factor: (f, n) => f.tane >= 5 ? grow(4, n) : 1 },
  kemonomichi: { name: '獣の径', seal: '径', text: '猪鹿蝶が2枚でそろう', up: '', price: 9, kind: 'rule', max: 1, rar: 3, fam: 'tane' },
  tsubame: { name: '燕の便り', seal: '燕', text: '燕(柳のタネ)を取っていれば ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'tane', factor: (f, n) => f.tags.has('tsubame') ? grow(3, n) : 1 },
  karigane: { name: '雁が音', seal: '雁', text: '雁(芒のタネ)を取っていれば ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'tane', factor: (f, n) => f.tags.has('kari') ? grow(3, n) : 1 },
  mitsunosuzu: { name: '三つの鈴', seal: '鈴', text: '猪・鹿・蝶 1枚につき +4文', up: '+4文ずつ', price: 4, kind: 'points', rar: 1, fam: 'tane', add: (f, n) => 4 * n * f.beasts },
  yamabito: { name: '山人の土産', seal: '山', text: '猪鹿蝶で勝つと 小判 +5', up: '小判 +5ずつ', price: 5, kind: 'coin', rar: 2, fam: 'tane', coin: (f, n) => f.yaku.has('inoshika') ? 5 * n : 0 },
  // ---- カス ----
  hakidashi: { name: '掃き出しの箒', seal: '箒', text: 'カス1枚につき +1文', up: '+1文ずつ', price: 4, kind: 'points', rar: 1, fam: 'kasu', add: (f, n) => n * f.plain },
  kirinoha: { name: '桐の葉', seal: '桐', text: '桐のカスは2枚分に数える', up: '', price: 5, kind: 'rule', max: 1, rar: 2, fam: 'kasu' },
  kikunotsuyu: { name: '菊の露', seal: '露', text: '菊の盃をカスにも数える', up: '', price: 4, kind: 'rule', max: 1, rar: 1, fam: 'kasu' },
  ochibaodori: { name: '落ち葉踊り', seal: '踊', text: 'カスが12枚以上で ×6', up: '×+5ずつ', price: 7, kind: 'mult', rar: 3, fam: 'kasu', factor: (f, n) => f.plain >= 12 ? grow(6, n) : 1 },
  mushiro: { name: '大きな筵', seal: '筵', text: '取り札が20枚以上で ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'kasu', factor: (f, n) => f.taken >= 20 ? grow(3, n) : 1 },
  // ---- 一杯 ----
  tokkuri: { name: '徳利', seal: '徳', text: '菊の盃を取っていれば ×2', up: '×+1ずつ', price: 5, kind: 'mult', rar: 1, fam: 'cup', factor: (f, n) => f.tags.has('sakazuki') ? grow(2, n) : 1 },
  yoizuki: { name: '宵月の膳', seal: '宵', text: '「〜で一杯」1つにつき 勝った月の小判 +2', up: '小判 +2ずつ', price: 4, kind: 'coin', rar: 1, fam: 'cup', coin: (f, n) => 2 * n * f.cups },
  hanayoi: { name: '花酔い', seal: '酔', text: '「〜で一杯」があれば、こいこい1回につき ×2', up: '1回ごと ×+1', price: 7, kind: 'koi', rar: 3, fam: 'cup', factor: (f, n) => f.cups ? (1 + n) ** f.calls : 1 },
  kikuzake: { name: '菊酒', seal: '菊', text: '菊の札はどの月とも合う', up: '', price: 9, kind: 'rule', max: 1, rar: 3, fam: 'cup' },
  // ---- こいこい ----
  bakuchi: { name: '博打の賽', seal: '賽', text: 'こいこい1回につき +6文', up: '+6文ずつ', price: 4, kind: 'points', rar: 1, fam: 'koi', add: (f, n) => 6 * n * f.calls },
  daruma: { name: '起き上がり達磨', seal: '達', text: 'こいこいのあと役ができずに終わっても、半分の文が残る', up: '', price: 7, kind: 'rule', max: 1, rar: 3, fam: 'koi' },
  nobori: { name: '昇り竜', seal: '竜', text: 'こいこい2回以上で ×6', up: '×+5ずつ', price: 9, kind: 'koi', rar: 3, fam: 'koi', open: 1, factor: (f, n) => f.calls >= 2 ? grow(6, n) : 1 },
  kiai: { name: '気合いの鉢巻', seal: '気', text: 'こいこいを1回でもしていれば ×3', up: '×+2ずつ', price: 7, kind: 'koi', rar: 2, fam: 'koi', open: 1, factor: (f, n) => f.calls >= 1 ? grow(3, n) : 1 },
  sugoroku: { name: '道中双六', seal: '六', text: 'こいこいして勝った月は 小判 +3', up: '小判 +3ずつ', price: 4, kind: 'coin', rar: 1, fam: 'koi', coin: (f, n) => f.calls ? 3 * n : 0 },
  // ---- 季節・旬 ----
  haru: { name: '春霞', seal: '春', text: '春(一〜三月)の札が5枚以上で ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'season', factor: (f, n) => f.seasons[0] >= 5 ? grow(3, n) : 1 },
  natsu: { name: '夏祭りの団扇', seal: '夏', text: '夏(四〜六月)の札が5枚以上で ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'season', factor: (f, n) => f.seasons[1] >= 5 ? grow(3, n) : 1 },
  aki: { name: '秋の実り', seal: '秋', text: '秋(七〜九月)の札が5枚以上で ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'season', factor: (f, n) => f.seasons[2] >= 5 ? grow(3, n) : 1 },
  fuyu: { name: '冬籠り', seal: '冬', text: '冬(十〜十二月)の札が5枚以上で ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'season', factor: (f, n) => f.seasons[3] >= 5 ? grow(3, n) : 1 },
  shikiori: { name: '四季折々', seal: '四', text: '春・夏・秋・冬の札をどれも取っていれば ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'season', factor: (f, n) => f.seasons.every(v => v > 0) ? grow(3, n) : 1 },
  shunnokaze: { name: '旬の風', seal: '風', text: '前後の月の札も旬になる', up: '', price: 6, kind: 'rule', max: 1, rar: 2, fam: 'shun' },
  kaika: { name: '満開', seal: '咲', text: 'ひと月の4枚をすべて取るたび ×2', up: '1回ごと ×+1', price: 7, kind: 'mult', rar: 3, fam: 'season', factor: (f, n) => (1 + n) ** f.full },
  hatsuyume: { name: '初夢', seal: '夢', text: '一月〜三月の対局で ×4', up: '×+3ずつ', price: 5, kind: 'mult', rar: 2, fam: 'month', factor: (f, n) => f.month <= 2 && !f.cycle ? grow(4, n) : 1 },
  sakuramochi: { name: '桜餅', seal: '餅', text: '桜(三月)の札1枚につき +3文', up: '+3文ずつ', price: 4, kind: 'points', rar: 1, fam: 'season', add: (f, n) => 3 * n * f.byMonth[3] },
  kaeru: { name: '柳の蛙', seal: '蛙', text: '柳(十一月)の札が2枚以上で ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'season', factor: (f, n) => f.byMonth[11] >= 2 ? grow(3, n) : 1 },
  // ---- 両取り ----
  futago: { name: '双子星', seal: '双', text: '両取り1回につき +4文', up: '+4文ずつ', price: 4, kind: 'points', rar: 1, fam: 'dual', add: (f, n) => 4 * n * f.duals },
  tomoe: { name: '三つ巴', seal: '巴', text: '両取りが3回以上で ×5', up: '×+4ずつ', price: 7, kind: 'mult', rar: 3, fam: 'dual', open: 1, factor: (f, n) => f.duals >= 3 ? grow(5, n) : 1 },
  // ---- 小判 ----
  kura: { name: '小判の蔵', seal: '蔵', text: '手持ちの小判10枚ごとに ×1.5(5回まで)', up: '1回ごと ×+0.5', price: 7, kind: 'mult', rar: 3, fam: 'coin', open: 1, factor: (f, n) => (1 + 0.5 * n) ** Math.min(5, Math.floor(f.coins / 10)) },
  risoku: { name: '利子の帳面', seal: '利', text: '勝った月、手持ち5枚ごとに小判 +1(5枚まで)', up: '上限 +5ずつ', price: 4, kind: 'coin', rar: 1, fam: 'coin', coin: (f, n) => Math.min(5 * n, Math.floor(f.coins / 5)) },
  nebiki: { name: '値切りの算盤', seal: '値', text: '茶屋の値段が2割引き', up: '3割引きに(Lv2まで)', price: 6, kind: 'coin', max: 2, rar: 2, fam: 'coin' },
  shinagae: { name: '品替えの札', seal: '替', text: '茶屋ごとに1回、品替えが無料', up: '', price: 3, kind: 'coin', max: 1, rar: 1, fam: 'coin' },
  tana: { name: '継ぎ足しの棚', seal: '棚', text: '茶屋の棚が1つ増える', up: 'さらに1つ(Lv2まで)', price: 4, kind: 'coin', max: 2, rar: 1, fam: 'coin' },
  takarabune: { name: '宝船', seal: '宝', text: '勝った月の小判が1.5倍', up: '+0.5倍ずつ', price: 9, kind: 'coin', rar: 4, fam: 'coin' },
  zenigame: { name: '銭亀', seal: '亀', text: '前の茶屋で小判を使わなかったら、勝った月の小判 +4', up: '小判 +4ずつ', price: 4, kind: 'coin', rar: 1, fam: 'coin', coin: (f, n, st) => st.noSpend ? 4 * n : 0 },
  // ---- 提灯・やり直し ----
  toumyou: { name: '灯明', seal: '灯', text: '提灯1つにつき +4文', up: '+4文ずつ', price: 4, kind: 'points', rar: 1, fam: 'lantern', add: (f, n) => 4 * n * f.lanterns },
  migawari: { name: '身代わり人形', seal: '身', text: '主に負けても提灯を使わない(1巡に1回)', up: '', price: 6, kind: 'rule', max: 1, rar: 3, fam: 'lantern' },
  yoake: { name: '夜明けの鶏', seal: '暁', text: 'やり直しの月は ×3', up: '×+2ずつ', price: 5, kind: 'mult', rar: 2, fam: 'lantern', factor: (f, n) => f.retry ? grow(3, n) : 1 },
  renshou: { name: '連勝の鉢巻', seal: '勝', text: 'やり直さずに勝ち続けた月1つにつき ×+0.5', up: '1つごと +0.5', price: 7, kind: 'mult', rar: 3, fam: 'lantern', open: 1, factor: (f, n) => 1 + 0.5 * n * f.streak },
  // ---- 場 ----
  niwa: { name: '枯山水', seal: '庭', text: '場札が4枚以下で ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'field', factor: (f, n) => f.field <= 4 ? grow(3, n) : 1 },
  hiroba: { name: '広小路', seal: '広', text: '場に残っている札1枚につき +1文', up: '+1文ずつ', price: 4, kind: 'points', rar: 1, fam: 'field', add: (f, n) => n * f.field },
  sakidori: { name: '先取りの網', seal: '網', text: '月の始めに、場のいちばん良い札を1枚取る', up: '', price: 10, kind: 'take', max: 1, rar: 4, fam: 'field' },
  sutefuda: { name: '捨て札の妙', seal: '捨', text: '取れずに場に置いた札1枚につき +2文', up: '+2文ずつ', price: 4, kind: 'points', rar: 1, fam: 'field', add: (f, n) => 2 * n * f.lays },
  // ---- 主 ----
  oiharai: { name: '追い払いの鈴', seal: '払', text: '主の手札が1枚少ない', up: 'さらに1枚(Lv2まで)', price: 7, kind: 'take', max: 2, rar: 2, fam: 'lord' },
  jama: { name: '邪魔立て', seal: '邪', text: '主の取り札が6枚以下なら ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'lord', factor: (f, n) => f.ocaps <= 6 ? grow(3, n) : 1 },
  kekkai: { name: '結界の注連縄', seal: '結', text: '主の役を月に1度だけ見逃させる', up: '', price: 10, kind: 'rule', max: 1, rar: 4, fam: 'lord' },
  hebi: { name: '蛇の目', seal: '蛇', text: '主が役まであと1枚のときにあがると ×4', up: '×+3ずつ', price: 6, kind: 'mult', rar: 3, fam: 'lord', factor: (f, n) => f.lordNear ? grow(4, n) : 1 },
  uchitori: { name: '討ち取りの印', seal: '討', text: '主の好きな札を取るたび +3文', up: '+3文ずつ', price: 4, kind: 'points', rar: 1, fam: 'lord', add: (f, n) => 3 * n * f.denies },
  // ---- 勢い ----
  hayaashi: { name: '早足の草鞋', seal: '速', text: '手札が5枚以上残っていれば ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'tempo', open: 1, factor: (f, n) => f.hand >= 5 ? grow(3, n) : 1 },
  shinobi: { name: '忍び足', seal: '忍', text: '取り札が10枚以下なら ×4', up: '×+3ずつ', price: 6, kind: 'mult', rar: 3, fam: 'tempo', factor: (f, n) => f.taken <= 10 ? grow(4, n) : 1 },
  ichigeki: { name: '一撃の札', seal: '一', text: '役が1種類だけなら ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'tempo', factor: (f, n) => f.yaku.size === 1 ? grow(3, n) : 1 },
  // ---- 集める・絞る ----
  shoujin: { name: '精進の数珠', seal: '精', text: 'お守りが4つ以下なら ×5', up: '×+4ずつ', price: 7, kind: 'mult', rar: 3, fam: 'collect', open: 1, factor: (f, n) => f.charms <= 4 ? grow(5, n) : 1 },
  hyakki: { name: '百鬼の行列', seal: '百', text: 'お守り1つにつき ×+0.25', up: '1つごと +0.25', price: 9, kind: 'mult', rar: 4, fam: 'collect', factor: (f, n) => 1 + 0.25 * n * f.charms },
  tsuzura: { name: '葛籠', seal: '葛', text: 'お守りの Lv の合計1につき +2文', up: '+2文ずつ', price: 4, kind: 'points', rar: 1, fam: 'collect', add: (f, n) => 2 * n * f.lvSum },
  hanaguruma: { name: '花車', seal: '車', text: '光・タネ・短冊・カスを全部取っていれば ×2', up: '×+1ずつ', price: 5, kind: 'mult', rar: 1, fam: 'yaku', factor: (f, n) => f.kinds >= 4 ? grow(2, n) : 1 },
  // ---- 月日・お題 ----
  tsukihi: { name: '月日の砂時計', seal: '日', text: '月が進むほど伸びる(1か月ごとに ×+0.3)', up: '1か月ごと +0.3', price: 7, kind: 'mult', rar: 3, fam: 'month', open: 1, factor: (f, n) => 1 + 0.3 * n * (f.month + 12 * f.cycle) },
  shiwasu: { name: '師走の太鼓', seal: '師', text: '十二月の対局で ×12', up: '×+11ずつ', price: 6, kind: 'mult', rar: 4, fam: 'month', factor: (f, n) => f.month === 11 ? grow(12, n) : 1 },
  negai: { name: '願い札', seal: '願', text: '月のお題を満たしていれば ×3', up: '×+2ずつ', price: 6, kind: 'mult', rar: 2, fam: 'month', open: 1, factor: (f, n) => f.wish ? grow(3, n) : 1 },
  ema: { name: '絵馬', seal: '絵', text: 'お題の小判が2倍', up: '+1倍ずつ', price: 4, kind: 'coin', rar: 1, fam: 'month' },
};
const CHARM_ORDER = Object.keys(CHARMS);
// 珍しさ: 星の数とお盆の色で見分ける
const RARITY = ['', '白木の盆', '朱の盆', '紫の盆', '金の盆'];

// 旅の風: 旅ごとに1つ吹く特別な決まり(旅の種で決まる)
const EVENTS = {
  mangetsu: { name: '満月の宵', text: '光札の入った役があれば ×3' },
  nagaame: { name: '長雨', text: '柳の札はどの月とも合う。提灯が1つ少なく、旬の加点がなく、目標は1.5倍' },
  hanami: { name: '花見の季節', text: '「〜で一杯」がそれぞれ +10文' },
  ooichi: { name: '大市', text: '茶屋の棚が3つ多い' },
  fukunokami: { name: '福の神', text: 'はじめの小判 +8。勝った月の小判は1枚少ない' },
  tanabata: { name: '七夕', text: '短冊の役が1枚少なくできる。短冊1枚につき +1文' },
  momiji: { name: '紅葉の便り', text: '七月〜十月の札はいつでも旬' },
  bakuchi: { name: '博打の夜', text: 'こいこい1回につき ×2。こいこいに失敗すると提灯をもう1つ失う' },
  shunran: { name: '旬の嵐', text: '旬の札 +2文。前後の月の札も旬' },
  chinpin: { name: '珍品の旅', text: '茶屋の棚に★4(金の盆)のお守りが1つ足される' },
  karugaru: { name: '身軽な旅', text: 'お守りは8つまで。合計倍率 ×4' },
  futago: { name: '双子の月', text: '両取り1回につき +4文' },
  yudan: { name: '主の油断', text: '主はじゃまをせず、手札が1枚少ない。目標は1.25倍' },
  ochiba: { name: '落ち葉の道', text: 'カスの役が2枚少なくできる' },
  houou: { name: '鳳凰の舞', text: '最初のお守りを2つ選べる' },
  kenyaku: { name: '倹約の旅', text: '茶屋ごとに1回品替えが無料で、お守りは1割引き。提灯の値段が2倍' },
};
const EVENT_ORDER = Object.keys(EVENTS);
const evIs = (st, k) => !!st && st.event === k;

// 月の主: 好きな役(その札を優先して取る)
const LORDS = [
  { name: '鶴の主', animal: 'tsuru', yaku: ['sanko'], likes: ['tsuru', 'maku', 'tsuki', 'houou', 'ame'], smart: 0, quirk: { oppHand: -1, label: '主の手札が1枚少ない' } },
  { name: '鶯の主', animal: 'uguisu', yaku: ['akatan'], likes: ['aka'], smart: 0, quirk: { field: 2, label: '場の札が2枚多い' } },
  { name: '桜の主', animal: 'maku', yaku: ['hanami'], likes: ['maku', 'sakazuki'], smart: 0.2, quirk: { peek: 1, label: '春の宵: 山札が2枚先まで見える' } },
  { name: '杜鵑の主', animal: 'hototogisu', yaku: ['tane'], likes: ['tane'], smart: 0.3, quirk: { oppHand: 1, label: '早鳴き: 主の手札が1枚多い' } },
  { name: '八橋の主', animal: 'yatsuhashi', yaku: ['tan'], likes: ['tan'], smart: 0.4, quirk: { both: true, label: '渡り: 同じ月が2枚あれば主は両方取る' } },
  { name: '蝶の主', animal: 'chou', yaku: ['inoshika'], likes: ['ino', 'shika', 'chou'], smart: 0.5, quirk: { deny: 1, label: 'ひらり: あなたの役に近い札を先に奪う' } },
  { name: '猪の主', animal: 'ino', yaku: ['inoshika', 'tane'], likes: ['ino', 'shika', 'chou', 'tane'], smart: 0.6, quirk: { oppHand: 1, field: -2, label: '猛進: 主の手札+1、場の札-2' } },
  { name: '月の主', animal: 'tsuki', yaku: ['tsukimi', 'sanko'], likes: ['tsuki', 'sakazuki', 'tsuru', 'maku', 'houou'], smart: 0.7, quirk: { peek: 1, deny: 0.5, label: '月明かり: 山札が2枚見える。主のじゃまも強い' } },
  { name: '盃の主', animal: 'sakazuki', yaku: ['hanami', 'tsukimi', 'aotan'], likes: ['sakazuki', 'maku', 'tsuki', 'ao'], smart: 0.8, quirk: { field: 2, both: true, label: '宴: 場の札+2、主は同じ月2枚を両方取る' } },
  { name: '鹿の主', animal: 'shika', yaku: ['inoshika', 'aotan', 'tane'], likes: ['ino', 'shika', 'chou', 'ao', 'tane'], smart: 0.9, quirk: { oppHand: 1, deny: 0.5, label: '振り向き: 主の手札+1、じゃまが強い' } },
  { name: '雨の主', animal: 'ame', yaku: ['sanko', 'akatan', 'tan', 'tane'], likes: ['ame', 'tsuru', 'maku', 'tsuki', 'houou', 'aka', 'tan', 'tane'], smart: 1, quirk: { oppHand: 1, both: true, label: '通り雨: 主の手札+1、同じ月2枚を両方取る' } },
  { name: '鳳凰の主', animal: 'houou', yaku: ['sanko', 'inoshika', 'akatan', 'aotan', 'hanami', 'tsukimi', 'tane', 'tan', 'kasu'], likes: ['houou', 'tsuru', 'maku', 'tsuki', 'ame', 'ino', 'shika', 'chou', 'aka', 'ao', 'sakazuki'], smart: 1, quirk: { oppHand: 1, both: true, deny: 0.5, label: '鳳凰: 手札+1・両取り・じゃま、すべて' } },
];
// 主の癖(月ごとに1つ)。oppHand: 主の手札の増減 / field: 場の札の増減 / peek: 山札の見える枚数の増減 / both: 同じ月2枚を両方取る / deny: じゃまの強さの上乗せ
const quirk = st => (LORDS[st.month] || {}).quirk || {};
const LIGHTS = ['goko', 'shiko', 'ameshiko', 'sanko'];
// 主があがれる役か
const lordYaku = (st, ys) => ys.filter((y) => LORDS[st.month].yaku.includes(LIGHTS.includes(y.key) ? 'sanko' : y.key));

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lvOf = (st, k) => (st.lv && st.lv[k]) || (st.charms && st.charms.includes(k) ? 1 : 0);
// 効き目の Lv: Lv1 はそのまま。Lv2 からの1段ごとの伸びに、珍しさの倍率(P.rarGrow)が掛かる
const powerOf = (k, lv) => lv > 1 ? 1 + (lv - 1) * P.rarGrow[(CHARMS[k] && CHARMS[k].rar) || 1] : lv;
const effLv = (st, k) => powerOf(k, lvOf(st, k));
const has = (st, k) => lvOf(st, k) > 0;
// 役の計算に渡す「お守りの Lv」(配列でも { key: Lv } でも受ける)
const lvMap = (charms) => Array.isArray(charms) ? Object.fromEntries(charms.map(k => [k, 1])) : (charms || {});
// お守りの Lv と旅の風をまとめた「この旅の決まり」(役の計算に渡す)
function rulesOf(st) {
  const r = { ...lvMap(st.charms || []), ...(st.lv || {}) };
  if (st.event) r['ev_' + st.event] = 1;
  return r;
}

// ---------- 旅(ラン) ----------
function newRun(seed, diff = 'normal') {
  const D = DIFFS[diff] || DIFFS.normal;
  const st = { seed: seed == null ? (Date.now() & 0x7fffffff) : seed, diff: DIFFS[diff] ? diff : 'normal', month: 0, cycle: 0, coins: D.startCoins, lanterns: D.lanterns, charms: [], lv: {}, lanternsBought: 0, deals: 0,
    best: [], log: { yaku: {}, koiWin: 0, koiLose: 0 }, streak: 0, retry: false, picks: 0 };
  st.event = EVENT_ORDER[Math.floor(rng(st.seed * 61 + 7)() * EVENT_ORDER.length)];
  if (evIs(st, 'nagaame')) st.lanterns = Math.max(1, st.lanterns - 1);
  if (evIs(st, 'fukunokami')) st.coins += 8;
  dealMonth(st);
  return st;
}
// 最初のお守り: 系統の違う掛け算のお守りから3つ(旅の種で決まる)
function openingOffers(st) {
  const r = rng(st.seed * 19 + 71837);
  const pool = CHARM_ORDER.filter(k => CHARMS[k].open);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const out = [], fams = new Set();
  for (const k of pool) { if (out.length >= 3) break; if (fams.has(CHARMS[k].fam)) continue; fams.add(CHARMS[k].fam); out.push(k); }
  return out;
}
const openingPicks = st => evIs(st, 'houou') ? 2 : 1;
function chooseOpening(st, key) {
  if (st.phase !== 'draft' || !openingOffers(st).includes(key) || has(st, key)) return false;
  if (!st.opening) st.opening = key;
  st.lv[key] = 1;
  st.charms.push(key);
  st.picks = (st.picks || 0) + 1;
  if (st.picks >= openingPicks(st)) st.phase = 'play';
  return true;
}

function rnd(st) { st._r = (st._r || st.seed) + 1; return rng(st._r * 9973 + st.deals * 7)(); }
function shuffle(st, a) { const r = rng(st.seed * 31 + st.deals * 1009 + st.month * 17); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function dealMonth(st) {
  st.deals++;
  let deck = shuffle(st, CARDS.map((c) => c.id));
  const nh = P.hand + lvOf(st, 'sode'), nf = P.field + 2 * lvOf(st, 'hanabusa');
  const no = Math.max(3, P.hand - lvOf(st, 'oiharai') - (evIs(st, 'yudan') ? 1 : 0));
  st.hand = deck.splice(0, nh).sort((a, b) => a - b);
  st.opp = deck.splice(0, Math.max(3, no + (quirk(st).oppHand || 0))).sort((a, b) => a - b);
  st.field = deck.splice(0, Math.max(4, nf + (quirk(st).field || 0)));
  // 場に同じ月が4枚そろったら配り直し(ふつうの決まり)
  const cnt = {}; for (const id of st.field) cnt[CARDS[id].m] = (cnt[CARDS[id].m] || 0) + 1;
  if (Object.values(cnt).some((v) => v >= 4)) { return dealMonth(st); }
  st.deck = deck; st.caps = []; st.ocaps = []; st.turn = 'you'; st.yakuPts = 0; st.mult = 1; st.koi = false; st.koiCount = 0; st.dualTakes = 0;
  st.total = 0; st.phase = 'play'; st.bonus = 0; st.bank = 0; st.lastYaku = []; st.finalScore = null; st.oyaku = [];
  st.lays = 0; st.denies = 0; st.lordIgnore = 0; st.kekkaiUsed = false; st.koiBust = false;
  // 先取りの網: 場のいちばん良い札を1枚取る
  if (has(st, 'sakidori') && st.field.length) {
    const best = st.field.reduce((a, b) => cardWorth(st, b) > cardWorth(st, a) ? b : a);
    st.field = st.field.filter(f => f !== best); st.caps.push(best);
    if (shun(st, best)) st.bonus += seasonalValue(st);
  }
}
const target = (st) => { const D = diffOf(st); return Math.round(P.targets[st.month] * D.targetMul * Math.pow(D.targetRamp, st.month) * (evIs(st, 'yudan') ? 1.25 : evIs(st, 'nagaame') ? 1.5 : 1)) * Math.pow(P.cycleGrow, st.cycle || 0); };
// 旬: その月の花。旬の風・旬の嵐で前後の月も、紅葉の便りで七〜十月はいつでも
function shun(st, id) {
  const m = CARDS[id].m, cur = st.month + 1;
  if (m === cur) return true;
  if (evIs(st, 'momiji') && m >= 7 && m <= 10) return true;
  if (has(st, 'shunnokaze') || evIs(st, 'shunran')) { const d = Math.abs(m - cur); return Math.min(d, 12 - d) === 1; }
  return false;
}
const peek = (st) => st.deck.slice(-(1 + lvOf(st, 'ougi') + (quirk(st).peek || 0))).reverse();
const seasonalValue = st => evIs(st, 'nagaame') ? 0 : P.shunBonus + lvOf(st, 'shun') + 3 * lvOf(st, 'bouquet') + (evIs(st, 'shunran') ? 2 : 0);

// 月のお題の並びは旅の種と巡目で決まり、同じ月に挑戦し直しても変わらない。
const countKind = kind => (_, cards) => cards.filter(card => card.k === kind).length;
const MOON_WISHES = [
  ['光札', 2, 3, countKind('hikari')],
  ['短冊札', 3, 3, countKind('tan')],
  ['タネ札', 3, 3, countKind('tane')],
  ['カス札', 6, 3, countKind('kasu')],
  ['旬の札', 2, 2, (st, cards) => cards.filter(card => card.m === st.month + 1).length],
  ['取った月の種類', 5, 3, (_, cards) => new Set(cards.map(card => card.m)).size],
  ['手札と山札の両取り', 1, 2, st => st.dualTakes || 0],
  ['役の種類', 2, 4, st => yakuOf(st.caps, rulesOf(st)).length],
  ['こいこい', 1, 4, st => koiCalls(st)],
  ['取り札', 12, 3, (_, cards) => cards.length],
  ['光・タネ・短冊・カス', 4, 3, (_, cards) => new Set(cards.map(card => card.k)).size],
  ['赤短か青短の札', 3, 3, (_, cards) => cards.filter(card => card.tag === 'aka' || card.tag === 'ao').length],
];
function moonWish(st) {
  if (!st.opening || !MONTHS[st.month]) return null;
  const order = MOON_WISHES.slice();
  const r = rng(st.seed * 47 + (st.cycle || 0) * 41041 + 1519);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const [label, need, coins, count] = order[st.month];
  const have = count(st, st.caps.map(id => CARDS[id]));
  return { label, need, coins, have, done: have >= need };
}

// ---------- 役 ----------
// カスの枚数(桐の葉: 桐のカスは2枚分、菊の露: 菊の盃もカス)
function kasuCount(C, L) {
  let ks = C.filter((c) => c.k === 'kasu').length;
  if (L('kirinoha')) ks += C.filter((c) => c.k === 'kasu' && c.m === 12).length;
  if (L('kikunotsuyu') && C.some((c) => c.tag === 'sakazuki')) ks++;
  return ks;
}
const needs = L => ({
  ribbon: L('tanabata') ? 2 : 3, beast: L('kemonomichi') ? 2 : 3,
  tane: 5 - L('seedbox'), tan: 5 - L('tanzaku') - L('ev_tanabata'), kasu: 10 - 2 * L('kasu') - 2 * L('ev_ochiba'),
});
function yakuOf(caps, charms = []) {
  const lv = lvMap(charms), L = k => lv[k] || 0, N = needs(L);
  const C = caps.map((id) => CARDS[id]), out = [];
  const tag = (t) => C.some((c) => c.tag === t);
  const n = (k) => C.filter((c) => c.k === k).length;
  const hik = n('hikari'), rain = tag('ame') && !L('ametou');
  if (hik === 5) out.push({ key: 'goko', name: '五光', pts: 10 });
  else if (hik === 4 && !rain) out.push({ key: 'shiko', name: '四光', pts: 8 });
  else if (hik === 4) out.push({ key: 'ameshiko', name: '雨四光', pts: 7 });
  else if (hik === 3 && !rain) out.push({ key: 'sanko', name: '三光', pts: 5 });
  if (out.length && L('crane')) out[0].pts += (hik === 5 ? 6 : 2) * L('crane');
  const tn = n('tane'), tz = n('tan'), ks = kasuCount(C, L);
  if (['ino', 'shika', 'chou'].filter(tag).length >= N.beast) out.push({ key: 'inoshika', name: '猪鹿蝶', pts: 5 });
  const aka = C.filter((c) => c.tag === 'aka').length, ao = C.filter((c) => c.tag === 'ao').length;
  const ribbonPoints = 5 + 4 * L('ink');
  if (aka >= N.ribbon) out.push({ key: 'akatan', name: '赤短', pts: ribbonPoints });
  if (ao >= N.ribbon) out.push({ key: 'aotan', name: '青短', pts: ribbonPoints });
  const ip = 5 * L('sakazuki') + 10 * L('ev_hanami');
  if (tag('sakazuki') && tag('maku')) out.push({ key: 'hanami', name: '花見で一杯', pts: 5 + ip });
  if (tag('sakazuki') && tag('tsuki')) out.push({ key: 'tsukimi', name: '月見で一杯', pts: 5 + ip });
  if (tn >= N.tane) out.push({ key: 'tane', name: 'タネ', pts: 1 + tn - N.tane });
  if (tz >= N.tan) out.push({ key: 'tan', name: '短冊', pts: 1 + tz - N.tan });
  if (ks >= N.kasu) out.push({ key: 'kasu', name: 'カス', pts: 1 + ks - N.kasu });
  return out;
}
const sumPts = (ys) => ys.reduce((a, y) => a + y.pts, 0);
// 役までの道のり(画面の「あと○枚」用)
function progress(caps, charms = []) {
  const lv = lvMap(charms), L = k => lv[k] || 0, N = needs(L);
  const C = caps.map((id) => CARDS[id]);
  const tag = (t) => C.some((c) => c.tag === t);
  const n = (k) => C.filter((c) => c.k === k).length;
  const hikNoRain = C.filter((c) => c.k === 'hikari' && (c.tag !== 'ame' || L('ametou'))).length;
  return [
    { key: 'sanko', name: '三光', have: Math.min(3, hikNoRain), need: 3, tags: L('ametou') ? ['tsuru', 'maku', 'tsuki', 'houou', 'ame'] : ['tsuru', 'maku', 'tsuki', 'houou'] },
    { key: 'inoshika', name: '猪鹿蝶', have: ['ino', 'shika', 'chou'].filter(tag).length, need: N.beast, tags: ['ino', 'shika', 'chou'] },
    { key: 'akatan', name: '赤短', have: C.filter((c) => c.tag === 'aka').length, need: N.ribbon, tags: ['aka'] },
    { key: 'aotan', name: '青短', have: C.filter((c) => c.tag === 'ao').length, need: N.ribbon, tags: ['ao'] },
    { key: 'hanami', name: '花見で一杯', have: Number(tag('sakazuki')) + Number(tag('maku')), need: 2, tags: ['sakazuki', 'maku'] },
    { key: 'tsukimi', name: '月見で一杯', have: Number(tag('sakazuki')) + Number(tag('tsuki')), need: 2, tags: ['sakazuki', 'tsuki'] },
    { key: 'tane', name: 'タネ', have: n('tane'), need: N.tane, kind: 'tane' },
    { key: 'tan', name: '短冊', have: n('tan'), need: N.tan, kind: 'tan' },
    { key: 'kasu', name: 'カス', have: kasuCount(C, L), need: N.kasu, kind: 'kasu' },
  ];
}

// ---------- 合わせる ----------
// どの月とも合う札: 雨乞いの鈴・長雨は柳、菊酒は菊
function wild(st, id) {
  const m = CARDS[id].m;
  return (m === 11 && (has(st, 'amagoi') || evIs(st, 'nagaame'))) || (m === 9 && has(st, 'kikuzake'));
}
function matchesOf(st, id, field = st.field) {
  const m = CARDS[id].m;
  if (wild(st, id)) return field.slice();
  return field.filter((f) => CARDS[f].m === m || wild(st, f));
}
// 同じ月が3枚あればすべて取る。それ以外は候補から1枚を選ぶ。
function takeOptions(st, id, field = st.field) {
  const matches = matchesOf(st, id, field);
  const same = matches.filter(card => CARDS[card].m === CARDS[id].m);
  return same.length >= 3 ? [same] : matches.map(card => [card]);
}
function takeOf(st, id, field = st.field, choice) {
  const options = takeOptions(st, id, field);
  if (options.length < 2) return options[0] || [];
  return options.find(([card]) => card === choice) ||
    options.reduce((best, option) => cardWorth(st, option[0]) > cardWorth(st, best[0]) ? option : best);
}
function cardWorth(st, id) { return KIND_VAL[CARDS[id].k] * 10 + (CARDS[id].tag ? 5 : 0) + (shun(st, id) ? 3 : 0); }
// 主の好きな札か(討ち取りの印)
const lordLikes = (st, id) => { const L = LORDS[st.month], c = CARDS[id]; return !!((c.tag && L.likes.includes(c.tag)) || L.likes.includes(c.k)); };

// 1枚を場に出す(またはめくる)。取れたら取り札へ
function lay(st, id, ev, src, who = 'you', choice) {
  const take = who === 'you' ? takeOf(st, id, st.field, choice) : oppTakeOf(st, id);
  if (take.length) {
    st.field = st.field.filter((f) => !take.includes(f));
    const got = [id, ...take];
    let sb = 0;
    if (who === 'you') {
      st.caps.push(...got); sb = got.filter((g) => shun(st, g)).length * seasonalValue(st); st.bonus += sb;
      st.denies = (st.denies || 0) + got.filter(g => lordLikes(st, g)).length;
    }
    else st.ocaps.push(...got);
    if (ev) ev.push({ k: 'take', src, id, take, shun: sb, who });
  } else {
    st.field.push(id);
    if (who === 'you') st.lays = (st.lays || 0) + 1;
    if (ev) ev.push({ k: 'lay', src, id, who });
  }
}
function resolveHand(st, hi, ev, picks) {
  const id = st.hand[hi];
  const start = ev.length;
  st.hand.splice(hi, 1);
  lay(st, id, ev, 'hand', 'you', picks.hand);
  const d = st.deck.pop(), deckOptions = d == null ? [] : takeOptions(st, d);
  if (d != null) lay(st, d, ev, 'deck', 'you', picks.deck);
  if (ev.length - start === 2 && ev[start].k === 'take' && ev[start + 1].k === 'take') st.dualTakes = (st.dualTakes || 0) + 1;
  return deckOptions;
}
// 手札の1枚を出す → 山札を1枚めくる → 役を調べる
function play(st, hi, ev = [], picks = {}) {
  if (st.phase !== 'play' || st.hand[hi] == null) return ev;
  resolveHand(st, hi, ev, picks);
  const ys = yakuOf(st.caps, rulesOf(st)), tot = sumPts(ys) + st.bonus;
  st.total = tot; st.lastYaku = ys;
  const newY = sumPts(ys) > st.yakuPts;
  st.yakuPts = sumPts(ys);
  if (newY) { ev.push({ k: 'yaku', ys, total: tot }); st.phase = 'decide'; }
  else { st.turn = 'opp'; st.phase = 'opp'; }
  return ev;
}
// 主の札の値打ち: 好きな役の札を強く、あなたの役に要る札を取ること(じゃま)も少し
function lordWant(st, id) {
  const L = LORDS[st.month], c = CARDS[id];
  let v = KIND_VAL[c.k];
  if (c.tag && L.likes.includes(c.tag)) v += 6;
  if (L.likes.includes(c.k)) v += 4;
  return v;
}
function oppTakeOf(st, id) {
  const m = CARDS[id].m, ms = st.field.filter((f) => CARDS[f].m === m);
  if (!ms.length) return [];
  if (ms.length >= 3 || ms.length === 2 && quirk(st).both) return ms;
  return [ms.slice().sort((a, b) => lordWant(st, b) - lordWant(st, a))[0]];
}
function oppChoose(st) {
  const L = LORDS[st.month]; let best = 0, bv = -1e9;
  // 賢い主は、あなたの役に近い札をじゃまする(主の油断ではしない)
  const smart = evIs(st, 'yudan') ? 0 : L.smart + diffOf(st).lordSmart;
  st.opp.forEach((id, i) => {
    const take = oppTakeOf(st, id);
    let v = take.length ? [id, ...take].reduce((a, x) => a + lordWant(st, x), 0) : -lordWant(st, id) * 0.5;
    // 賢い主は、あなたの役に近い札をじゃまする(主の癖でさらに強く)
    const deny = smart + (evIs(st, 'yudan') ? 0 : quirk(st).deny || 0);
    if (deny && take.length) for (const x of [id, ...take]) v += deny * denyVal(st, x);
    if (v > bv) { bv = v; best = i; }
  });
  return best;
}
function denyVal(st, id) {
  const c = CARDS[id]; let v = 0;
  for (const p of progress(st.caps, rulesOf(st))) { if (p.have >= p.need) continue; const fits = p.tags ? p.tags.includes(c.tag) : p.kind === c.k; if (fits && p.need - p.have <= 1) v += 4; else if (fits) v += 1; }
  return v;
}
// 主の番(画面では1手ずつ見せる)
function oppPlay(st, ev = []) {
  if (st.phase !== 'opp') return ev;
  if (!st.opp.length) { st.turn = 'you'; st.phase = 'play'; if (!st.hand.length) endHand(st, ev); return ev; }
  const i = oppChoose(st), id = st.opp[i]; st.opp.splice(i, 1);
  lay(st, id, ev, 'opp', 'opp');
  const d = st.deck.pop(); if (d != null) lay(st, d, ev, 'deck', 'opp');
  const ys = lordYaku(st, yakuOf(st.ocaps, []));
  if (ys.length > (st.lordIgnore || 0)) {
    // 結界の注連縄: 主の役を月に1度だけ見逃させる
    if (has(st, 'kekkai') && !st.kekkaiUsed) { st.kekkaiUsed = true; st.lordIgnore = ys.length; ev.push({ k: 'kekkai', ys }); }
    else { st.oyaku = ys; st.bank = 0; st.finalScore = null; st.phase = 'result'; st.won = false; st.lost = 'lord'; if (st.koi) st.log.koiLose++; ev.push({ k: 'lordYaku', ys }); ev.push({ k: 'month', ok: false, bank: 0, target: target(st), lord: true }); return ev; }
  }
  st.turn = 'you'; st.phase = 'play';
  if (!st.hand.length) endHand(st, ev);
  return ev;
}
// 役ができたとき: あがる / こいこい
const koiStep = st => 1 + effLv(st, 'koi');
const koiCalls = st => st.koiCount ?? Math.max(0, Math.floor(((st.mult || 1) - 1) / koiStep(st)));
// お守りの条件を調べるための、いまの取り札と旅のようす
function factsOf(st, ys, calls) {
  const yaku = new Set(ys.map(y => y.key));
  const cards = st.caps.map(id => CARDS[id]);
  const L = k => rulesOf(st)[k] || 0;
  const byMonth = new Array(13).fill(0); for (const c of cards) byMonth[c.m]++;
  const seasons = [0, 0, 0, 0]; for (const c of cards) seasons[Math.floor((c.m - 1) / 3)]++;
  const lordKeys = LORDS[st.month].yaku;
  const lordNear = progress(st.ocaps || [], []).some(p => lordKeys.includes(p.key) && p.have < p.need && p.need - p.have <= 1);
  const wish = moonWish(st);
  return {
    calls, yaku, hand: st.hand.length, lanterns: st.lanterns, duals: st.dualTakes || 0,
    months: new Set(cards.map(c => c.m)).size, lights: cards.filter(c => c.k === 'hikari').length,
    plain: kasuCount(cards, L), seasonal: cards.filter(c => c.m === st.month + 1).length,
    cups: Number(yaku.has('hanami')) + Number(yaku.has('tsukimi')),
    ribbons: Number(yaku.has('akatan')) + Number(yaku.has('aotan')),
    tane: cards.filter(c => c.k === 'tane').length, tan: cards.filter(c => c.k === 'tan').length,
    ao: cards.filter(c => c.tag === 'ao').length, tags: new Set(cards.map(c => c.tag).filter(Boolean)),
    beasts: cards.filter(c => ['ino', 'shika', 'chou'].includes(c.tag)).length,
    taken: cards.length, kinds: new Set(cards.map(c => c.k)).size, byMonth, seasons, full: byMonth.filter(v => v >= 4).length,
    coins: st.coins || 0, charms: (st.charms || []).length, lvSum: (st.charms || []).reduce((a, k) => a + lvOf(st, k), 0),
    month: st.month, cycle: st.cycle || 0, ocaps: (st.ocaps || []).length, field: (st.field || []).length,
    retry: !!st.retry, streak: st.streak || 0, lays: st.lays || 0, denies: st.denies || 0, wish: !!(wish && wish.done), lordNear,
  };
}
// 旅の風の掛け算と足し算
const EVENT_FX = {
  mangetsu: { factor: f => [...f.yaku].some(k => LIGHTS.includes(k)) ? 3 : 1 },
  bakuchi: { factor: f => 2 ** f.calls },
  karugaru: { factor: () => 4 },
  tanabata: { add: f => f.tan },
  futago: { add: f => 4 * f.duals },
};
function score(st, ys = yakuOf(st.caps, rulesOf(st)), next = false) {
  if (!ys.length) { const points = sumPts(ys) + st.bonus; return { points, base: 1, factors: [], adds: [], mult: 1, extra: 0, bank: points }; }
  const base = (st.mult || 1) + (next ? koiStep(st) : 0);
  const facts = factsOf(st, ys, koiCalls(st) + Number(next));
  const fx = EVENT_FX[st.event], evName = st.event && EVENTS[st.event] ? EVENTS[st.event].name : '';
  const adds = st.charms.flatMap(key => {
    const value = Math.floor(CHARMS[key]?.add?.(facts, effLv(st, key)) || 0);
    return value > 0 ? [{ key, value }] : [];
  });
  if (fx && fx.add) { const value = Math.floor(fx.add(facts)); if (value > 0) adds.push({ key: '@' + st.event, name: evName, value }); }
  const factors = st.charms.flatMap(key => {
    const value = CHARMS[key]?.factor?.(facts, effLv(st, key)) || 1;
    return value > 1 ? [{ key, value }] : [];
  });
  if (fx && fx.factor) { const value = fx.factor(facts); if (value > 1) factors.push({ key: '@' + st.event, name: evName, value }); }
  const points = sumPts(ys) + st.bonus + adds.reduce((a, x) => a + x.value, 0);
  const mult = factors.reduce((n, factor) => n * factor.value, base);
  return { points, base, factors, adds, mult, extra: 0, bank: Math.floor(points * mult) };
}
const bankNow = st => score(st).bank;
// 勝った月の小判: 基本+招き猫+目標を超えた分(何倍超えたかで、対数で伸びる)+お守り。宝船で最後に倍
const coinReward = st => {
  const tg = target(st), extra = Math.max(0, st.bank - tg);
  const wish = moonWish(st), bonus = wish?.done && st.bank >= tg ? wish.coins * (1 + lvOf(st, 'ema')) : 0;
  const ys = st.lastYaku || [], facts = factsOf(st, ys, koiCalls(st));
  const charmCoins = st.charms.reduce((a, key) => a + (CHARMS[key]?.coin?.(facts, effLv(st, key), st) || 0), 0);
  const raw = Math.max(0, P.baseCoin - (evIs(st, 'fukunokami') ? 1 : 0)) + 2 * lvOf(st, 'maneki') + Math.min(3, Math.floor(extra)) + Math.floor(3 * Math.log2(1 + extra / tg)) + bonus + charmCoins;
  return Math.floor(raw * (1 + 0.5 * effLv(st, 'takarabune')));
};
function decide(st, koikoi, ev = []) {
  if (st.phase !== 'decide') return ev;
  if (koikoi && st.hand.length) {
    st.koiCount = koiCalls(st) + 1; st.mult = (st.mult || 1) + koiStep(st); st.koi = true; st.phase = 'opp'; st.turn = 'opp'; ev.push({ k: 'koi', mult: score(st).mult });
  } else {
    st.finalScore = score(st); st.bank = st.finalScore.bank; if (st.koi) st.log.koiWin++;
    st.log.peakMult = Math.max(st.log.peakMult || 1, st.finalScore.mult);
    for (const y of st.lastYaku) st.log.yaku[y.key] = (st.log.yaku[y.key] || 0) + 1;
    finishMonth(st, ev);
  }
  return ev;
}
function endHand(st, ev) {
  // こいこいしたのに次の役ができなかった → 0(起き上がり達磨なら半分残る。博打の夜は提灯をもう1つ失う)
  if (st.koi) {
    st.log.koiLose++;
    if (has(st, 'daruma')) { st.finalScore = score(st); st.bank = Math.floor(st.finalScore.bank / 2); ev.push({ k: 'koiFail', half: true }); }
    else { st.bank = 0; st.koiBust = evIs(st, 'bakuchi'); ev.push({ k: 'koiFail' }); }
  }
  else { st.finalScore = score(st); st.bank = st.finalScore.bank; }
  finishMonth(st, ev);
}
function finishMonth(st, ev) {
  const ok = st.bank >= target(st);
  st.phase = 'result'; st.won = ok; st.lost = ok ? null : 'short';
  ev.push({ k: 'month', ok, bank: st.bank, target: target(st) });
}
// 負けたときに使う提灯の数(身代わり人形・博打の夜)
function lanternCost(st) {
  if (st.won) return 0;
  if (st.lost === 'lord' && has(st, 'migawari') && st.migawariUsed !== (st.cycle || 0)) return 0;
  return 1 + (st.koiBust ? 1 : 0);
}
// 結果のあと: 勝てば小判を足して茶屋へ、負ければ提灯を使ってやり直し
function afterMonth(st) {
  if (st.phase !== 'result') return st.phase;
  if (st.won) {
    if (moonWish(st)?.done) st.log.wishesWon = (st.log.wishesWon || 0) + 1;
    st.earned = coinReward(st); st.coins += st.earned;
    st.streak = st.retry ? 0 : (st.streak || 0) + 1; st.retry = false;
    st.month++;
    if (st.month >= 12) { st.phase = 'clear'; st.log.cleared = (st.log.cleared || 0) + 1; return 'clear'; }
    st.phase = 'shop'; st.spent = false; st.shopRolls = 0; st.shop = rollShop(st); return 'shop';
  }
  const cost = lanternCost(st);
  if (!cost) { st.migawariUsed = st.cycle || 0; st.log.migawari = (st.log.migawari || 0) + 1; }
  st.lanterns -= cost; st.retry = true; st.streak = 0;
  if (st.lanterns <= 0) { st.lanterns = 0; st.phase = 'over'; return 'over'; }
  dealMonth(st); return 'retry';
}
// 値段: Lv ごとに上がる。値切りの算盤で割引、大市で割増
function priceOf(st, key) {
  const C = CHARMS[key];
  if (C.max && lvOf(st, key) >= C.max) return null;
  const off = [1, 0.8, 0.7][Math.min(2, lvOf(st, 'nebiki'))] * (evIs(st, 'kenyaku') ? 0.9 : 1);
  return Math.max(1, Math.round(C.price * Math.pow(P.priceGrow, lvOf(st, key)) * (key === 'nebiki' ? 1 : off)));
}
const lanternPrice = st => (P.lanternPrice + P.lanternGrow * (st.lanternsBought || 0)) * (evIs(st, 'kenyaku') ? 2 : 1);
// 品替え: 同じ茶屋で替えるたびに値上がり(2→4→6…)。品替えの札・倹約の旅はそれぞれ茶屋ごとに1回無料
const freeRerolls = st => (has(st, 'shinagae') ? 1 : 0) + (evIs(st, 'kenyaku') ? 1 : 0);
const rerollPrice = st => { const n = (st.shopRolls || 0) - freeRerolls(st); return n < 0 ? 0 : P.reroll + P.rerollGrow * n; };
const shopSize = st => P.shopSize + lvOf(st, 'tana') + (evIs(st, 'ooichi') ? 3 : 0) + (evIs(st, 'chinpin') ? 1 : 0) + (st.extraShopOffer === true ? 1 : 0); // 図鑑のご褒美で棚+1
const charmLimit = st => evIs(st, 'karugaru') ? 8 : Infinity;
// 棚: 珍しさで出やすさが変わる(P.rarWeight)。持っているお守りと同じ系統は出やすい
function rollShop(st) {
  const r = rng(st.seed * 13 + (st.cycle || 0) * 7919 + st.month * 101 + (st.rerolls || 0) * 7);
  const pool = CHARM_ORDER.filter((k) => priceOf(st, k) != null && !has(st, k));
  const fams = new Set(st.charms.map(k => CHARMS[k].fam));
  const weight = k => P.rarWeight[CHARMS[k].rar] * (fams.has(CHARMS[k].fam) ? 2.5 : 1);
  const draw = cands => {
    if (!cands.length) return null;
    let t = r() * cands.reduce((a, k) => a + weight(k), 0);
    for (const k of cands) { t -= weight(k); if (t <= 0) return k; }
    return cands[cands.length - 1];
  };
  const slots = [['mult'], ['points'], ['koi', 'mult'], ['take', 'rule'], ['coin']];
  const out = [];
  for (let i = 0; i < shopSize(st); i++) {
    const kinds = slots[i % slots.length];
    let k = draw(pool.filter(x => kinds.includes(CHARMS[x].kind))) || draw(pool);
    if (!k) break;
    out.push(k); pool.splice(pool.indexOf(k), 1);
  }
  if (evIs(st, 'chinpin')) {
    const k = draw(pool.filter(x => CHARMS[x].rar === 4)) || draw(pool); if (k) out[out.length - 1] = k;
  }
  return out;
}
// 買う: 棚の品か、もう持っているお守りなら何度でも(値段は Lv ごとに上がる)
function buy(st, key) {
  const C = Object.hasOwn(CHARMS, key) && CHARMS[key], price = C && priceOf(st, key);
  if (st.phase !== 'shop' || !C || price == null || st.coins < price || !(st.shop.includes(key) || has(st, key))) return false;
  if (!has(st, key) && st.charms.length >= charmLimit(st)) return false;
  st.lv = { ...Object.fromEntries((st.charms || []).map(k => [k, 1])), ...(st.lv || {}) };
  st.coins -= price; st.lv[key] = lvOf(st, key) + 1; st.spent = true;
  if (!st.charms.includes(key)) st.charms.push(key);
  return true;
}
// 棚が品切れ(並んだ品をみな迎えた)なら品替えはできない。あとは手持ちを育てるだけ
const soldOut = st => !(st.shop || []).some(k => Object.hasOwn(CHARMS, k) && !has(st, k));
function reroll(st) {
  const price = rerollPrice(st);
  if (st.phase !== 'shop' || st.coins < price || soldOut(st)) return false;
  if (price) { st.coins -= price; st.spent = true; }
  st.shopRolls = (st.shopRolls || 0) + 1; st.rerolls = (st.rerolls || 0) + 1; st.shop = rollShop(st); return true;
}
function buyLantern(st) { const price = lanternPrice(st); if (st.phase !== 'shop' || st.coins < price) return false; st.coins -= price; st.spent = true; st.lanterns++; st.lanternsBought = (st.lanternsBought || 0) + 1; return true; }
function leaveShop(st) { st.noSpend = !st.spent; st.phase = 'play'; dealMonth(st); }
// 十二か月を越えたら、目標×10の次の巡へ(お守りも小判もそのまま)
function nextCycle(st) { if (st.phase !== 'clear') return false; st.cycle = (st.cycle || 0) + 1; st.month = 0; st.phase = 'shop'; st.spent = false; st.shopRolls = 0; st.shop = rollShop(st); return true; }

// 予告: 手札 hi を出したら何が取れて、めくりで何が起きて、役はどうなるか(山札の上は見えている)
function preview(st, hi, picks = {}) {
  const c = JSON.parse(JSON.stringify(st)); const ev = [];
  if (c.hand[hi] == null) return null;
  const deckOptions = resolveHand(c, hi, ev, picks);
  const ys = yakuOf(c.caps, rulesOf(c));
  return { ev, ys, deckOptions, pts: sumPts(ys) + c.bonus, newYaku: sumPts(ys) > (st.yakuPts || 0), caps: c.caps, score: score(c, ys) };
}

const API = { P, quirk, DIFFS, DIFF_ORDER, diffOf, CARDS, MONTHS, KIND_VAL, CHARMS, CHARM_ORDER, RARITY, EVENTS, EVENT_ORDER, LORDS, lordYaku, LIGHTS, lay, oppChoose, target, oppPlay, oppTakeOf, lordWant, newRun, openingOffers, openingPicks, chooseOpening, moonWish, dealMonth, shun, peek, yakuOf, sumPts, progress, matchesOf, takeOptions, takeOf, rulesOf, factsOf,
  play, decide, score, bankNow, coinReward, seasonalValue, afterMonth, lanternCost, buy, reroll, rerollPrice, soldOut, buyLantern, leaveShop, nextCycle, preview, has, lvOf, powerOf, effLv, priceOf, lanternPrice, shopSize, charmLimit, rng };
if (typeof module !== 'undefined') module.exports = API; else root.HN = API;
})(this);
