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
  shopSize: 4, reroll: 1,   // 【茶屋の品数】【品ぞろえを変える小判】
  priceGrow: 1.6,           // 【同じお守りを買い足すたびに上がる値段(倍)】
  lanternPrice: 5, lanternGrow: 2, // 【提灯の値段】【提灯を1つ買うごとに上がる小判】
  baseCoin: 2,              // 【勝った月にもらえる小判】
};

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
const CHARMS = {
  ougi: { name: '先見の扇', text: '山札が2枚先まで見える', up: 'さらに1枚先まで(Lv2まで)', price: 4, kind: 'take', max: 2 },
  sode: { name: '大きな袖', text: '手札が1枚ふえる', up: '手札さらに+1(Lv3まで)', price: 6, kind: 'take', max: 3 },
  hanabusa: { name: '花吹雪', text: '場札が2枚ふえる', up: '場札さらに+2(Lv2まで)', price: 5, kind: 'take', max: 2 },
  amagoi: { name: '雨乞いの鈴', text: '柳の札はどの月とも合う', up: '', price: 7, kind: 'take', max: 1 },
  sakazuki: { name: '朱の盃', text: '「〜で一杯」がそれぞれ +5文', up: '+5文ずつ', price: 5, kind: 'points' },
  kasu: { name: '落ち葉かご', text: 'カスの役が8枚から', up: 'さらに2枚少なく(Lv2まで)', price: 5, kind: 'points', max: 2 },
  tanzaku: { name: '短冊箱', text: '短冊の役が4枚から', up: 'さらに1枚少なく(Lv2まで)', price: 4, kind: 'points', max: 2 },
  koi: { name: '鯉のぼり', text: 'こいこいの基本倍率が +2ずつ', up: 'こいこい1回の倍率 +1', price: 6, kind: 'koi' },
  maneki: { name: '招き猫', text: '勝った月の小判 +2', up: '小判 +2ずつ', price: 4, kind: 'coin' },
  shun: { name: '旬の香', text: '旬の札が1枚につき +2文（通常は+1文）', up: '旬 +1文ずつ', price: 4, kind: 'points' },
  seedbox: { name: '種まき袋', text: 'タネの役が4枚から', up: 'さらに1枚少なく(Lv2まで)', price: 4, kind: 'points', max: 2 },
  ink: { name: '金墨の筆', text: '赤短・青短がそれぞれ +4文', up: '+4文ずつ', price: 6, kind: 'points' },
  bouquet: { name: '旬花の束', text: '旬の札を取るたび、さらに +3文', up: '+3文ずつ', price: 5, kind: 'points' },
  crane: { name: '折り鶴', text: '光の役が +2文。五光なら +6文', up: '+2文ずつ', price: 5, kind: 'points' },
  mirror: { name: '合わせ鏡', text: '手札とめくりの両方で取れた回数だけ ×2（最大4回）', up: '1回ごとの倍率 +1', price: 8, kind: 'mult', factor: (s, n) => (1 + n) ** Math.min(s.duals, 4) },
  calendar: { name: '花暦', text: '6か月以上の札を取ると ×3、9か月以上で ×6', up: '×が +2 / +5ずつ', price: 6, kind: 'mult', factor: (s, n) => s.months >= 9 ? grow(6, n) : s.months >= 6 ? grow(3, n) : 1 },
  starlight: { name: '天の光', text: '光札3枚で ×5、4枚で ×9、5枚で ×15', up: '×がそれぞれ伸びる', price: 10, kind: 'mult', factor: (s, n) => s.lights === 5 ? grow(15, n) : s.lights === 4 ? grow(9, n) : s.lights === 3 ? grow(5, n) : 1 },
  festival: { name: '百花祭', text: '役が2種類で ×3、3種類以上で ×6', up: '×が +2 / +5ずつ', price: 7, kind: 'mult', factor: (s, n) => s.yaku.size >= 3 ? grow(6, n) : s.yaku.size >= 2 ? grow(3, n) : 1 },
  mooncup: { name: '月夜の大盃', text: '「〜で一杯」を片方そろえると ×4、両方で ×9', up: '×が +3 / +8ずつ', price: 8, kind: 'mult', factor: (s, n) => s.cups === 2 ? grow(9, n) : s.cups === 1 ? grow(4, n) : 1 },
  thunder: { name: '雷鯉', text: 'こいこい1回につき ×3（例：2回で ×9）', up: '1回ごとの倍率 +2', price: 9, kind: 'koi', factor: (s, n) => (1 + 2 * n) ** s.calls },
  phoenix: { name: '残り火の鳳凰', text: '提灯が2つ以下で ×2、最後の1つで ×5', up: '×が +1 / +4ずつ', price: 6, kind: 'mult', factor: (s, n) => s.lanterns <= 1 ? grow(5, n) : s.lanterns === 2 ? grow(2, n) : 1 },
  brocade: { name: '錦の短冊', text: '赤短か青短で ×3、両方そろうと ×8', up: '×が +2 / +7ずつ', price: 7, kind: 'mult', factor: (s, n) => s.ribbons === 2 ? grow(8, n) : s.ribbons === 1 ? grow(3, n) : 1 },
  beasts: { name: '三獣の印', text: '猪鹿蝶をそろえると ×7', up: '×が +6ずつ', price: 8, kind: 'mult', factor: (s, n) => s.yaku.has('inoshika') ? grow(7, n) : 1 },
  leafstorm: { name: '落葉千枚', text: 'カスが10枚で ×4、16枚で ×8', up: '×が +3 / +7ずつ', price: 6, kind: 'mult', factor: (s, n) => s.plain >= 16 ? grow(8, n) : s.plain >= 10 ? grow(4, n) : 1 },
  lastleaf: { name: '最後の花びら', text: '残り手札が2枚以下で ×3、最後の一手で ×8', up: '×が +2 / +7ずつ', price: 6, kind: 'koi', factor: (s, n) => s.hand === 0 ? grow(8, n) : s.hand <= 2 ? grow(3, n) : 1 },
  fireworks: { name: '迎春花火', text: '旬の札2枚で ×2、その月の4枚すべてで ×8', up: '×が +1 / +7ずつ', price: 8, kind: 'mult', factor: (s, n) => s.seasonal >= 4 ? grow(8, n) : s.seasonal >= 2 ? grow(2, n) : 1 },
};
const CHARM_ORDER = Object.keys(CHARMS);

// 月の主: 好きな役(その札を優先して取る)
const LORDS = [
  { name: '鶴の主', animal: 'tsuru', yaku: ['sanko'], likes: ['tsuru', 'maku', 'tsuki', 'houou', 'ame'], smart: 0 },
  { name: '鶯の主', animal: 'uguisu', yaku: ['akatan'], likes: ['aka'], smart: 0 },
  { name: '桜の主', animal: 'maku', yaku: ['hanami'], likes: ['maku', 'sakazuki'], smart: 0.2 },
  { name: '杜鵑の主', animal: 'hototogisu', yaku: ['tane'], likes: ['tane'], smart: 0.3 },
  { name: '八橋の主', animal: 'yatsuhashi', yaku: ['tan'], likes: ['tan'], smart: 0.4 },
  { name: '蝶の主', animal: 'chou', yaku: ['inoshika'], likes: ['ino', 'shika', 'chou'], smart: 0.5 },
  { name: '猪の主', animal: 'ino', yaku: ['inoshika', 'tane'], likes: ['ino', 'shika', 'chou', 'tane'], smart: 0.6 },
  { name: '月の主', animal: 'tsuki', yaku: ['tsukimi', 'sanko'], likes: ['tsuki', 'sakazuki', 'tsuru', 'maku', 'houou'], smart: 0.7 },
  { name: '盃の主', animal: 'sakazuki', yaku: ['hanami', 'tsukimi', 'aotan'], likes: ['sakazuki', 'maku', 'tsuki', 'ao'], smart: 0.8 },
  { name: '鹿の主', animal: 'shika', yaku: ['inoshika', 'aotan', 'tane'], likes: ['ino', 'shika', 'chou', 'ao', 'tane'], smart: 0.9 },
  { name: '雨の主', animal: 'ame', yaku: ['sanko', 'akatan', 'tan', 'tane'], likes: ['ame', 'tsuru', 'maku', 'tsuki', 'houou', 'aka', 'tan', 'tane'], smart: 1 },
  { name: '鳳凰の主', animal: 'houou', yaku: ['sanko', 'inoshika', 'akatan', 'aotan', 'hanami', 'tsukimi', 'tane', 'tan', 'kasu'], likes: ['houou', 'tsuru', 'maku', 'tsuki', 'ame', 'ino', 'shika', 'chou', 'aka', 'ao', 'sakazuki'], smart: 1 },
];
const LIGHTS = ['goko', 'shiko', 'ameshiko', 'sanko'];
// 主があがれる役か
const lordYaku = (st, ys) => ys.filter((y) => LORDS[st.month].yaku.includes(LIGHTS.includes(y.key) ? 'sanko' : y.key));

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lvOf = (st, k) => (st.lv && st.lv[k]) || (st.charms && st.charms.includes(k) ? 1 : 0);
const has = (st, k) => lvOf(st, k) > 0;
// 役の計算に渡す「お守りの Lv」(配列でも { key: Lv } でも受ける)
const lvMap = (charms) => Array.isArray(charms) ? Object.fromEntries(charms.map(k => [k, 1])) : (charms || {});

// ---------- 旅(ラン) ----------
function newRun(seed) {
  const st = { seed: seed == null ? (Date.now() & 0x7fffffff) : seed, month: 0, cycle: 0, coins: P.startCoins, lanterns: P.lanterns, charms: [], lv: {}, lanternsBought: 0, deals: 0,
    best: [], log: { yaku: {}, koiWin: 0, koiLose: 0 } };
  dealMonth(st);
  return st;
}
const OPENING_GROUPS = [
  ['starlight', 'crane', 'fireworks', 'calendar'],
  ['mooncup', 'brocade', 'beasts', 'festival'],
  ['mirror', 'thunder', 'lastleaf', 'leafstorm'],
];
const ALLIED_CHARMS = {
  starlight: ['crane', 'phoenix'], crane: ['starlight', 'sode'],
  fireworks: ['shun', 'bouquet'], calendar: ['ougi', 'hanabusa'],
  mooncup: ['sakazuki', 'starlight'], brocade: ['ink', 'tanzaku'],
  beasts: ['seedbox', 'festival'], festival: ['tanzaku', 'kasu', 'seedbox'],
  mirror: ['ougi', 'amagoi'], thunder: ['koi', 'phoenix'],
  lastleaf: ['koi', 'shun'], leafstorm: ['kasu', 'hanabusa'],
};
function openingOffers(st) {
  const r = rng(st.seed * 19 + 71837);
  return OPENING_GROUPS.map(group => group[Math.floor(r() * group.length)]);
}
function chooseOpening(st, key) {
  if (st.phase !== 'draft' || !openingOffers(st).includes(key)) return false;
  st.opening = key;
  st.lv[key] = 1;
  st.charms.push(key);
  st.phase = 'play';
  return true;
}

function rnd(st) { st._r = (st._r || st.seed) + 1; return rng(st._r * 9973 + st.deals * 7)(); }
function shuffle(st, a) { const r = rng(st.seed * 31 + st.deals * 1009 + st.month * 17); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function dealMonth(st) {
  st.deals++;
  let deck = shuffle(st, CARDS.map((c) => c.id));
  const nh = P.hand + lvOf(st, 'sode'), nf = P.field + 2 * lvOf(st, 'hanabusa');
  st.hand = deck.splice(0, nh).sort((a, b) => a - b);
  st.opp = deck.splice(0, P.hand).sort((a, b) => a - b);
  st.field = deck.splice(0, nf);
  // 場に同じ月が4枚そろったら配り直し(ふつうの決まり)
  const cnt = {}; for (const id of st.field) cnt[CARDS[id].m] = (cnt[CARDS[id].m] || 0) + 1;
  if (Object.values(cnt).some((v) => v >= 4)) { return dealMonth(st); }
  st.deck = deck; st.caps = []; st.ocaps = []; st.turn = 'you'; st.yakuPts = 0; st.mult = 1; st.koi = false; st.koiCount = 0; st.dualTakes = 0;
  st.total = 0; st.phase = 'play'; st.bonus = 0; st.bank = 0; st.lastYaku = []; st.finalScore = null; st.oyaku = [];
}
const target = (st) => P.targets[st.month] * Math.pow(P.cycleGrow, st.cycle || 0);
const shun = (st, id) => CARDS[id].m === st.month + 1;
const peek = (st) => st.deck.slice(-(1 + lvOf(st, 'ougi'))).reverse();
const seasonalValue = st => P.shunBonus + lvOf(st, 'shun') + 3 * lvOf(st, 'bouquet');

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
  ['役の種類', 2, 4, st => yakuOf(st.caps, st.lv || st.charms).length],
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
function yakuOf(caps, charms = []) {
  const lv = lvMap(charms), L = k => lv[k] || 0;
  const C = caps.map((id) => CARDS[id]), out = [];
  const tag = (t) => C.some((c) => c.tag === t);
  const n = (k) => C.filter((c) => c.k === k).length;
  const hik = n('hikari'), rain = tag('ame');
  if (hik === 5) out.push({ key: 'goko', name: '五光', pts: 10 });
  else if (hik === 4 && !rain) out.push({ key: 'shiko', name: '四光', pts: 8 });
  else if (hik === 4) out.push({ key: 'ameshiko', name: '雨四光', pts: 7 });
  else if (hik === 3 && !rain) out.push({ key: 'sanko', name: '三光', pts: 5 });
  if (out.length && L('crane')) out[0].pts += (hik === 5 ? 6 : 2) * L('crane');
  const tn = n('tane'), tz = n('tan'), ks = n('kasu');
  if (tag('ino') && tag('shika') && tag('chou')) out.push({ key: 'inoshika', name: '猪鹿蝶', pts: 5 });
  const aka = C.filter((c) => c.tag === 'aka').length, ao = C.filter((c) => c.tag === 'ao').length;
  const ribbonPoints = 5 + 4 * L('ink');
  if (aka === 3) out.push({ key: 'akatan', name: '赤短', pts: ribbonPoints });
  if (ao === 3) out.push({ key: 'aotan', name: '青短', pts: ribbonPoints });
  const ip = 5 * L('sakazuki');
  if (tag('sakazuki') && tag('maku')) out.push({ key: 'hanami', name: '花見で一杯', pts: 5 + ip });
  if (tag('sakazuki') && tag('tsuki')) out.push({ key: 'tsukimi', name: '月見で一杯', pts: 5 + ip });
  const taneNeed = 5 - L('seedbox');
  if (tn >= taneNeed) out.push({ key: 'tane', name: 'タネ', pts: 1 + tn - taneNeed });
  const tzNeed = 5 - L('tanzaku');
  if (tz >= tzNeed) out.push({ key: 'tan', name: '短冊', pts: 1 + tz - tzNeed });
  const ksNeed = 10 - 2 * L('kasu');
  if (ks >= ksNeed) out.push({ key: 'kasu', name: 'カス', pts: 1 + ks - ksNeed });
  return out;
}
const sumPts = (ys) => ys.reduce((a, y) => a + y.pts, 0);
// 役までの道のり(画面の「あと○枚」用)
function progress(caps, charms = []) {
  const lv = lvMap(charms), L = k => lv[k] || 0;
  const C = caps.map((id) => CARDS[id]);
  const tag = (t) => C.some((c) => c.tag === t);
  const n = (k) => C.filter((c) => c.k === k).length;
  const hikNoRain = C.filter((c) => c.k === 'hikari' && c.tag !== 'ame').length;
  return [
    { key: 'sanko', name: '三光', have: Math.min(3, hikNoRain), need: 3, tags: ['tsuru', 'maku', 'tsuki', 'houou'] },
    { key: 'inoshika', name: '猪鹿蝶', have: ['ino', 'shika', 'chou'].filter(tag).length, need: 3, tags: ['ino', 'shika', 'chou'] },
    { key: 'akatan', name: '赤短', have: C.filter((c) => c.tag === 'aka').length, need: 3, tags: ['aka'] },
    { key: 'aotan', name: '青短', have: C.filter((c) => c.tag === 'ao').length, need: 3, tags: ['ao'] },
    { key: 'hanami', name: '花見で一杯', have: Number(tag('sakazuki')) + Number(tag('maku')), need: 2, tags: ['sakazuki', 'maku'] },
    { key: 'tsukimi', name: '月見で一杯', have: Number(tag('sakazuki')) + Number(tag('tsuki')), need: 2, tags: ['sakazuki', 'tsuki'] },
    { key: 'tane', name: 'タネ', have: n('tane'), need: 5 - L('seedbox'), kind: 'tane' },
    { key: 'tan', name: '短冊', have: n('tan'), need: 5 - L('tanzaku'), kind: 'tan' },
    { key: 'kasu', name: 'カス', have: n('kasu'), need: 10 - 2 * L('kasu'), kind: 'kasu' },
  ];
}

// ---------- 合わせる ----------
const wild = (st, id) => has(st, 'amagoi') && CARDS[id].m === 11;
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

// 1枚を場に出す(またはめくる)。取れたら取り札へ
function lay(st, id, ev, src, who = 'you', choice) {
  const take = who === 'you' ? takeOf(st, id, st.field, choice) : oppTakeOf(st, id);
  if (take.length) {
    st.field = st.field.filter((f) => !take.includes(f));
    const got = [id, ...take];
    let sb = 0;
    if (who === 'you') { st.caps.push(...got); sb = got.filter((g) => shun(st, g)).length * seasonalValue(st); st.bonus += sb; }
    else st.ocaps.push(...got);
    if (ev) ev.push({ k: 'take', src, id, take, shun: sb, who });
  } else {
    st.field.push(id);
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
  const ys = yakuOf(st.caps, st.lv || st.charms), tot = sumPts(ys) + st.bonus;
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
  if (ms.length >= 3) return ms;
  return [ms.slice().sort((a, b) => lordWant(st, b) - lordWant(st, a))[0]];
}
function oppChoose(st) {
  const L = LORDS[st.month]; let best = 0, bv = -1e9;
  st.opp.forEach((id, i) => {
    const take = oppTakeOf(st, id);
    let v = take.length ? [id, ...take].reduce((a, x) => a + lordWant(st, x), 0) : -lordWant(st, id) * 0.5;
    // 賢い主は、あなたの役に近い札をじゃまする
    if (L.smart && take.length) for (const x of [id, ...take]) v += L.smart * denyVal(st, x);
    if (v > bv) { bv = v; best = i; }
  });
  return best;
}
function denyVal(st, id) {
  const c = CARDS[id]; let v = 0;
  for (const p of progress(st.caps, st.lv || st.charms)) { if (p.have >= p.need) continue; const fits = p.tags ? p.tags.includes(c.tag) : p.kind === c.k; if (fits && p.need - p.have <= 1) v += 4; else if (fits) v += 1; }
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
  if (ys.length) { st.oyaku = ys; st.bank = 0; st.finalScore = null; st.phase = 'result'; st.won = false; st.lost = 'lord'; if (st.koi) st.log.koiLose++; ev.push({ k: 'lordYaku', ys }); ev.push({ k: 'month', ok: false, bank: 0, target: target(st), lord: true }); return ev; }
  st.turn = 'you'; st.phase = 'play';
  if (!st.hand.length) endHand(st, ev);
  return ev;
}
// 役ができたとき: あがる / こいこい
const koiStep = st => 1 + lvOf(st, 'koi');
const koiCalls = st => st.koiCount ?? Math.max(0, Math.floor(((st.mult || 1) - 1) / koiStep(st)));
function score(st, ys = yakuOf(st.caps, st.lv || st.charms), next = false) {
  const points = sumPts(ys) + st.bonus;
  if (!ys.length) return { points, base: 1, factors: [], mult: 1, extra: 0, bank: points };
  const base = (st.mult || 1) + (next ? koiStep(st) : 0);
  const calls = koiCalls(st) + Number(next);
  const yaku = new Set(ys.map(y => y.key));
  const cards = st.caps.map(id => CARDS[id]);
  const facts = {
    calls, yaku, hand: st.hand.length, lanterns: st.lanterns, duals: st.dualTakes || 0,
    months: new Set(cards.map(c => c.m)).size, lights: cards.filter(c => c.k === 'hikari').length,
    plain: cards.filter(c => c.k === 'kasu').length, seasonal: cards.filter(c => c.m === st.month + 1).length,
    cups: Number(yaku.has('hanami')) + Number(yaku.has('tsukimi')),
    ribbons: Number(yaku.has('akatan')) + Number(yaku.has('aotan')),
  };
  const factors = st.charms.flatMap(key => {
    const value = CHARMS[key]?.factor?.(facts, lvOf(st, key)) || 1;
    return value > 1 ? [{ key, value }] : [];
  });
  const mult = factors.reduce((n, factor) => n * factor.value, base);
  return { points, base, factors, mult, extra: 0, bank: points * mult };
}
const bankNow = st => score(st).bank;
// 勝った月の小判: 基本+招き猫+目標を超えた分(何倍超えたかで、対数で伸びる)
const coinReward = st => {
  const tg = target(st), extra = Math.max(0, st.bank - tg);
  const wish = moonWish(st), bonus = wish?.done && st.bank >= tg ? wish.coins : 0;
  return P.baseCoin + 2 * lvOf(st, 'maneki') + Math.min(3, Math.floor(extra)) + Math.floor(3 * Math.log2(1 + extra / tg)) + bonus;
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
  // こいこいしたのに次の役ができなかった → 0
  if (st.koi) { st.bank = 0; st.log.koiLose++; ev.push({ k: 'koiFail' }); }
  else { st.finalScore = score(st); st.bank = st.finalScore.bank; }
  finishMonth(st, ev);
}
function finishMonth(st, ev) {
  const ok = st.bank >= target(st);
  st.phase = 'result'; st.won = ok; st.lost = ok ? null : 'short';
  ev.push({ k: 'month', ok, bank: st.bank, target: target(st) });
}
// 結果のあと: 勝てば小判を足して茶屋へ、負ければ提灯を1つ使ってやり直し
function afterMonth(st) {
  if (st.phase !== 'result') return st.phase;
  if (st.won) {
    if (moonWish(st)?.done) st.log.wishesWon = (st.log.wishesWon || 0) + 1;
    st.earned = coinReward(st); st.coins += st.earned;
    st.month++;
    if (st.month >= 12) { st.phase = 'clear'; st.log.cleared = (st.log.cleared || 0) + 1; return 'clear'; }
    st.phase = 'shop'; st.shop = rollShop(st); return 'shop';
  }
  st.lanterns--;
  if (st.lanterns <= 0) { st.phase = 'over'; return 'over'; }
  dealMonth(st); return 'retry';
}
const priceOf = (st, key) => { const C = CHARMS[key]; return C.max && lvOf(st, key) >= C.max ? null : Math.round(C.price * Math.pow(P.priceGrow, lvOf(st, key))); };
const lanternPrice = st => P.lanternPrice + P.lanternGrow * (st.lanternsBought || 0);
function rollShop(st) {
  const r = rng(st.seed * 13 + (st.cycle || 0) * 7919 + st.month * 101 + (st.rerolls || 0) * 7);
  const pool = CHARM_ORDER.filter((k) => priceOf(st, k) != null && !has(st, k));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const allies = ALLIED_CHARMS[st.opening];
  const offered = ['take', 'points', 'mult', 'koi'].flatMap(kind => {
    const aligned = allies && r() < .55 ? pool.findIndex(key => CHARMS[key].kind === kind && allies.includes(key)) : -1;
    const index = aligned >= 0 ? aligned : pool.findIndex(key => CHARMS[key].kind === kind);
    return index < 0 ? [] : pool.splice(index, 1);
  });
  return [...offered, ...pool].slice(0, P.shopSize);
}
// 買う: 棚の品か、もう持っているお守りなら何度でも(値段は Lv ごとに上がる)
function buy(st, key) {
  const C = Object.hasOwn(CHARMS, key) && CHARMS[key], price = C && priceOf(st, key);
  if (st.phase !== 'shop' || !C || price == null || st.coins < price || !(st.shop.includes(key) || has(st, key))) return false;
  st.lv = { ...Object.fromEntries((st.charms || []).map(k => [k, 1])), ...(st.lv || {}) };
  st.coins -= price; st.lv[key] = lvOf(st, key) + 1;
  if (!st.charms.includes(key)) st.charms.push(key);
  return true;
}
function reroll(st) { if (st.phase !== 'shop' || st.coins < P.reroll) return false; st.coins -= P.reroll; st.rerolls = (st.rerolls || 0) + 1; st.shop = rollShop(st); return true; }
function buyLantern(st) { const price = lanternPrice(st); if (st.phase !== 'shop' || st.coins < price) return false; st.coins -= price; st.lanterns++; st.lanternsBought = (st.lanternsBought || 0) + 1; return true; }
function leaveShop(st) { st.phase = 'play'; dealMonth(st); }
// 十二か月を越えたら、目標×10の次の巡へ(お守りも小判もそのまま)
function nextCycle(st) { if (st.phase !== 'clear') return false; st.cycle = (st.cycle || 0) + 1; st.month = 0; st.phase = 'shop'; st.shop = rollShop(st); return true; }

// 予告: 手札 hi を出したら何が取れて、めくりで何が起きて、役はどうなるか(山札の上は見えている)
function preview(st, hi, picks = {}) {
  const c = JSON.parse(JSON.stringify(st)); const ev = [];
  if (c.hand[hi] == null) return null;
  const deckOptions = resolveHand(c, hi, ev, picks);
  const ys = yakuOf(c.caps, c.lv || c.charms);
  return { ev, ys, deckOptions, pts: sumPts(ys) + c.bonus, newYaku: sumPts(ys) > (st.yakuPts || 0), caps: c.caps, score: score(c, ys) };
}

const API = { P, CARDS, MONTHS, KIND_VAL, CHARMS, CHARM_ORDER, LORDS, lordYaku, LIGHTS, lay, oppChoose, target, oppPlay, oppTakeOf, lordWant, newRun, openingOffers, chooseOpening, moonWish, dealMonth, shun, peek, yakuOf, sumPts, progress, matchesOf, takeOptions, takeOf,
  play, decide, score, bankNow, coinReward, seasonalValue, afterMonth, buy, reroll, buyLantern, leaveShop, nextCycle, preview, has, lvOf, priceOf, lanternPrice, rng };
if (typeof module !== 'undefined') module.exports = API; else root.HN = API;
})(this);
