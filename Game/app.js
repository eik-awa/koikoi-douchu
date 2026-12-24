// こいこい道中 — 画面・演出・音・保存
'use strict';
const $ = (id) => document.getElementById(id);
const { P, CARDS, MONTHS, CHARMS, LORDS } = HN;
const uiIcon = key => `<img class="uiInk" src="art/ui/${key}.webp" width="22" height="22" alt="">`;

// ---------- 保存 ----------
const SAVE_KEY = 'hana_v1';
function load() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { return null; } }
const save = Object.assign({ sound: true, tut: 0, best: 0, bestMultiplier: 1, runs: 0, yaku: {}, run: null, diff: 'normal', bestBy: {}, clearBy: {} }, load() || {});
if (!HN.DIFFS[save.diff]) save.diff = 'normal';
const diffKey = s => (s && HN.DIFFS[s.diff] ? s.diff : 'normal');
save.collection = Object.assign({ cards: {}, lords: {}, charms: {} }, save.collection);
let st = null;

// ---------- 広告と計測(アプリのときだけ。ブラウザでは ?fakeads=1 で試せる) ----------
const FAKE_ADS = /[?&]fakeads=1/.test(location.search);
const RETRY_AD_LIMIT = 3, INTERSTITIAL_EVERY = 3;
const jstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const adsOn = () => FAKE_ADS || typeof window.adBreak === 'function';
// 計測(アプリのときだけ届く)。週報の集計はイベントの名前ごとなので、判断に使う区切りは名前に入れる。
const track = (event, params) => { try { window.nativeApp?.track(event, params || {}); } catch (e) { /* 計測できなくても遊べる */ } };
function trackOnce(event, params) { save.sent = save.sent || {}; if (save.sent[event]) return; save.sent[event] = 1; track(event, params); }
const pad2 = n => String(n).padStart(2, '0');
function retryAdsLeft() { if (diffKey(st) !== 'normal') return 0; /* 難しい・鬼は測った率を保つため動画のやり直しなし */ const r = save.retryAds; return !r || r.day !== jstDay() ? RETRY_AD_LIMIT : Math.max(0, RETRY_AD_LIMIT - r.n); }
function useRetryAd() { const d = jstDay(), r = save.retryAds; save.retryAds = { day: d, n: (r && r.day === d ? r.n : 0) + 1 }; }
let lastRewardAt = 0;
// 動画を見せる。onDone(true) = 最後まで見た
function watchAd(name, onDone) {
  let finished = false;
  const end = ok => { if (finished) return; finished = true; clearTimeout(guard); if (master) master.gain.value = 0.55; if (ok) lastRewardAt = Date.now(); onDone(ok); };
  // 見張り(ネイティブから返事が来ないときの保険)。広告が始まったら止める。再生時間まで数えると、
  // 長い動画を最後まで見ている最中に打ち切られ、ごほうびが付かない(深海戦航で実際に起きた)。
  let guard = setTimeout(() => end(false), 120000);
  if (FAKE_ADS) { if (master) master.gain.value = 0; setTimeout(() => end(true), 1500); return; }
  try {
    window.adBreak({ type: 'reward', name,
      beforeReward(show) { show(); },
      beforeAd() { clearTimeout(guard); guard = null; if (master) master.gain.value = 0; },
      adViewed() { end(true); },
      adBreakDone() { end(false); } });
  } catch (e) { end(false); }
}
// 区切りの広告(茶屋へ入るとき、3回に1回。動画を見た直後は出さない)
function maybeInterstitial(next) {
  save.shopVisits = (save.shopVisits || 0) + 1;
  const due = save.shopVisits % INTERSTITIAL_EVERY === 0 && Date.now() - lastRewardAt > 90000;
  if (!due || !window.nativeApp?.interstitial) { next(); return; }
  if (master) master.gain.value = 0;
  window.nativeApp.interstitial(() => { if (master) master.gain.value = 0.55; next(); });
}
function persist() { if (save.tut > 0) trackOnce('tut_' + save.tut); try { save.run = st && ['draft', 'play', 'decide', 'shop', 'result', 'opp'].includes(st.phase) ? st : null; localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 保存できなくても遊べる */ } }
const clone = (o) => JSON.parse(JSON.stringify(o));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 大きな数は 万・億・兆・京 で縮める(桁が育つのが見えるように)
const fmt = number => {
  const n = Math.floor(Number(number) || 0);
  if (n < 100000) return n.toLocaleString('ja-JP');
  const units = [[1e16, '京'], [1e12, '兆'], [1e8, '億'], [1e4, '万']];
  for (const [v, u] of units) if (n >= v) { const x = n / v; return (x >= 1000 ? Math.floor(x).toLocaleString('ja-JP') : x >= 100 ? x.toFixed(0) : x.toFixed(1)) + u; }
  return String(n);
};
const CHARM_KIND = { take: '札取り', points: '役・加点', mult: '掛け算', koi: 'こいこい', coin: '小判', rule: '決まり' };
// お守りの種類の印(art/kinds)と、系統の紋(art/families)。難しいでは主が本気の姿(art/lords-hard)、鬼では鬼の姿(art/lords-oni)
const kindIcon = kind => `<img class="kindIcon" src="art/kinds/${kind}.webp" width="18" height="18" alt="" onerror="this.remove()">`;
const FAM_NAME = { hikari: '光', tan: '短冊', tane: 'タネ', kasu: 'カス', cup: '盃', koi: 'こいこい', coin: '小判', lantern: '提灯', lord: '主封じ',
  season: '四季', shun: '旬', month: '月めぐり', field: '場札', take: '札取り', tempo: '手番', dual: '両取り', collect: '集め', yaku: '大役' };
const famCrest = (fam, cls = 'famCrest') => fam ? `<img class="${cls}" src="art/families/${fam}.webp" width="24" height="24" alt="${FAM_NAME[fam] || ''}の系統" onerror="this.remove()">` : '';
const LORD_FOLDER = { hard: 'lords-hard', oni: 'lords-oni' }; // 難しい・鬼では主が本気の姿・鬼の姿
const lordFolder = () => LORD_FOLDER[st?.diff] || 'lords';
const lordImg = nn => `art/${lordFolder()}/${nn}.webp?v=4`;
const windArt = key => key ? `<img class="windArt" src="art/winds/${key}.webp" width="768" height="512" alt="" onerror="this.remove()">` : '';
// 珍しさ: 星の数(★1〜★4)とお盆の色(白木・朱・紫・金)
const rarOf = key => CHARMS[key]?.rar || 1;
// 星は絵(art/rarity/star-r1〜r4.webp。珍しさごとに白木・朱・紫・金)を数だけ並べる
const rarStars = r => `<span class="rarStars" role="img" aria-label="星${r}つ">${`<img src="art/rarity/star-r${r}.webp" width="16" height="16" alt="">`.repeat(r)}</span>`;
const rarName = key => rarStars(rarOf(key));
const RAR_INFO = [null,
  { often: 'よく並ぶ', what: '文や小判を足す' },
  { often: 'ときどき並ぶ', what: '条件つきで ×2〜×3' },
  { often: 'まれに並ぶ', what: '×4〜×9か、決まりを大きく変える' },
  { often: 'ごくまれに並ぶ', what: '累乗で伸びるか、×12以上' },
];
const KIND_INFO = { take: '札を取りやすくする', points: '役の文を足す', mult: '最後の文に掛ける', koi: 'こいこいするほど伸びる', coin: '小判を増やす', rule: '花札の決まりを変える' };
const trayImg = (r, rest = 'tray') => `<img class="legendTray" src="art/room/tea-${rest}-r${r}.webp" width="352" height="132" alt="">`;
// お守りの見かた: 遊び方と茶屋の「?」で同じものを出す
function charmLegendHtml() {
  return `<div class="charmLegend">
    <h3>珍しさ(星とお盆の色)</h3>
    <p>星が多いお守りほど強く、茶屋に並びにくくなります。</p>
    <ul class="legendRar">${[1, 2, 3, 4].map(r => `<li class="r${r}">${trayImg(r)}<div><b><i class="rarBadge r${r}">${rarStars(r)}</i>${HN.RARITY[r]}</b>
      <span>${RAR_INFO[r].what}</span><small>${RAR_INFO[r].often}</small></div></li>`).join('')}</ul>
    <h3>種類の印</h3>
    <ul class="legendKinds">${Object.keys(CHARM_KIND).map(k => `<li>${kindIcon(k)}<b>${CHARM_KIND[k]}</b><span>${KIND_INFO[k]}</span></li>`).join('')}</ul>
    <h3>系統の紋と育て方</h3>
    <ul class="legendKinds">
      <li>${famCrest('hikari')}<b>系統</b><span>持っているお守りと同じ系統の品は、茶屋に並びやすくなります</span></li>
      <li><span class="legendLv">Lv2</span><b>育てる</b><span>持っているお守りをもう一度買うと Lv が上がり、効き目が伸びます</span></li>
      <li><span class="legendLv">所持</span><b>育たない</b><span>1つで効き目がそろうお守りです</span></li>
    </ul>
  </div>`;
}
// 育ち方: once=育たない(1つで完成) max=最大まで育った grow=まだ育つ
const growState = (key, level) => CHARMS[key]?.max === 1 ? 'once' : CHARMS[key]?.max && level >= CHARMS[key].max ? 'max' : 'grow';
const growNote = key => CHARMS[key]?.max === 1 ? '育たない' : CHARMS[key]?.max ? `Lv${CHARMS[key].max}まで` : '';
const windOf = s => (s && HN.EVENTS[s.event]) || null;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- 効果音(都節の音階) ----------
let AC = null, master = null;
function audio() { if (AC) return AC; try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = 0.55; master.connect(AC.destination); } catch (e) { AC = null; } return AC; }
function tone(f, d, type = 'triangle', v = 0.15, at = 0, slide = 0) {
  if (!save.sound || !audio()) return;
  const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, v = 0.2, f0 = 800, at = 0, type = 'highpass') {
  if (!save.sound || !audio()) return;
  const t = AC.currentTime + at, len = Math.floor(AC.sampleRate * d), b = AC.createBuffer(1, len, AC.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  f.type = type; f.frequency.value = f0; s.buffer = b; g.gain.value = v; s.connect(f); f.connect(g); g.connect(master); s.start(t);
}
const SC = [0, 1, 5, 7, 8, 12, 13, 17, 19, 20, 24];
const koto = (k, at = 0, v = 0.09) => { const f = 293.66 * Math.pow(2, SC[Math.max(0, Math.min(SC.length - 1, k))] / 12); tone(f, 0.9, 'triangle', v, at, 0.995); tone(f * 2, 0.25, 'sine', v * 0.3, at); };
const SE = {
  take(n = 0) { koto(4 + n, 0.02); koto(6 + n, 0.09); },
  sel() { koto(3, 0, 0.05); },
  yaku(tier) {
    tone(130.81, .33, 'sine', .12);
    [5, 7, 8, 10].forEach((k, i) => koto(k, .035 + i * .059, .09));
    if (tier) { koto(7, .28, .09); tone(1568, .26, 'sine', .05, .31); }
    if (tier > 1) { koto(10, .36, .095); tone(2093, .29, 'sine', .046, .42); }
  },
  koi() { for (let k = 0; k < 4; k++) { tone(70, 0.25, 'sine', 0.35, k * 0.13, 0.6); noise(0.08, 0.15, 300, k * 0.13, 'lowpass'); } },
  win() { [5, 7, 8, 10, 12, 10].forEach((k, i) => koto(Math.min(10, k), i * 0.11, 0.1)); },
  lose() { [6, 4, 3, 1, 0].forEach((k, i) => koto(k, i * 0.16, 0.09)); },
  coin() { tone(1568, 0.08, 'triangle', 0.07); tone(2093, 0.12, 'triangle', 0.05, 0.05); },
  // 買うたびに音が上がる(Lv が高いほど高い音)
  levelUp(lv = 1) { const k = Math.min(10, 3 + lv); koto(k, 0, 0.1); koto(Math.min(10, k + 2), 0.07, 0.09); tone(1568 * Math.pow(2, Math.min(lv, 8) / 12), 0.1, 'triangle', 0.06, 0.12); },
  tick(n = 0) { tone(900 + Math.min(n, 30) * 40, 0.03, 'square', 0.025); },
  big() { tone(98, 1.2, 'sine', 0.25); [5, 7, 8, 10, 12, 10, 12].forEach((k, i) => koto(Math.min(10, k), i * 0.07, 0.11)); noise(0.4, 0.12, 3000, 0.3); },
  no() { tone(196, 0.12, 'square', 0.06); },
  shun() { koto(9, 0, 0.07); },
  flip() { noise(0.05, 0.12, 4000, 0, 'highpass'); tone(600, 0.05, 'triangle', 0.04); },
  place() { noise(0.05, 0.2, 900, 0, 'bandpass'); tone(180, 0.06, 'sine', 0.12, 0, 0.6); },
};
// ---------- 曲: 箏・尺八・鼓。季節で音階と速さを変え、茶屋では静かにする ----------
// 春夏は明るい陽音階、秋冬は物寂しい都節。曲は8分音符32個(4小節)を1節として、決めた旋律の型を組み合わせる
const SCALES = { yo: [0, 2, 5, 7, 9], miyako: [0, 1, 5, 7, 8] };
const SEASON_MUSIC = [ // 【季節ごとの曲】 春・夏・秋・冬
  { scale: 'yo', root: 293.66, bpm: 74, flute: .45 },
  { scale: 'yo', root: 329.63, bpm: 82, flute: .3 },
  { scale: 'miyako', root: 293.66, bpm: 66, flute: .6 },
  { scale: 'miyako', root: 261.63, bpm: 58, flute: .75 },
];
// 旋律の型(音階の何番目か。null は休み)
const MOTIFS = [
  [0, null, 2, null, 3, 2, null, null], [4, null, 3, 2, null, 1, 0, null], [2, 3, 4, null, 5, null, 4, null],
  [5, null, 4, null, 2, null, 3, null], [0, 1, 2, null, 1, null, 0, null], [3, null, null, 2, 4, null, null, null],
  [7, null, 5, 4, null, null, 2, null], [1, null, 2, null, 0, null, null, null],
];
const BASS_STEPS = [0, 0, -1, 1]; // 小節ごとの低い支え(音階の何番目か)
let musicBus = null, mStep = 0, mNext = 0, mPhrase = [], mMode = '';
const degFreq = (cfg, deg) => { const sc = SCALES[cfg.scale], n = sc.length, o = Math.floor(deg / n); return cfg.root * 2 ** (o + sc[((deg % n) + n) % n] / 12); };
function musicOut() {
  if (musicBus) return musicBus;
  // 曲だけに薄い残響を掛ける(効果音には掛けない)
  musicBus = AC.createGain(); musicBus.gain.value = 1.3; // 【曲の音量】効果音より控えめに
  const wet = AC.createConvolver(), len = Math.floor(AC.sampleRate * 2.6), ir = AC.createBuffer(2, len, AC.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  wet.buffer = ir; const wg = AC.createGain(); wg.gain.value = .32;
  musicBus.connect(master); musicBus.connect(wet); wet.connect(wg); wg.connect(master);
  return musicBus;
}
// 箏: はじいた瞬間が明るく、すぐ丸くなる
function mKoto(f, at, v, d = 1.6) {
  const t = AC.currentTime + at, out = musicOut();
  for (const [mul, type, vol, dec] of [[1, 'triangle', 1, d], [2, 'sine', .35, d * .35], [3, 'sine', .12, d * .18]]) {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.setValueAtTime(f * mul * 1.004, t); o.frequency.exponentialRampToValueAtTime(f * mul, t + .05);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * vol, t + .003); g.gain.exponentialRampToValueAtTime(.0005, t + dec);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dec + .05);
  }
}
// 尺八: 息の音を混ぜ、少し下からすくい上げて、後半に揺らす
function mFlute(f, at, d, v) {
  const t = AC.currentTime + at, out = musicOut();
  const o = AC.createOscillator(), g = AC.createGain(), lfo = AC.createOscillator(), lg = AC.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(f * .965, t); o.frequency.exponentialRampToValueAtTime(f, t + .16);
  lfo.frequency.value = 4.8; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * .011, t + d * .7);
  lfo.connect(lg); lg.connect(o.frequency);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .22); g.gain.setValueAtTime(v * .9, t + d * .75); g.gain.linearRampToValueAtTime(.0001, t + d);
  o.connect(g); g.connect(out); o.start(t); lfo.start(t); o.stop(t + d + .05); lfo.stop(t + d + .05);
  const len = Math.floor(AC.sampleRate * d), b = AC.createBuffer(1, len, AC.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
  const n = AC.createBufferSource(), bf = AC.createBiquadFilter(), ng = AC.createGain();
  n.buffer = b; bf.type = 'bandpass'; bf.frequency.value = f * 2; bf.Q.value = 6;
  ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(v * .5, t + .08); ng.gain.linearRampToValueAtTime(v * .12, t + .4); ng.gain.linearRampToValueAtTime(0, t + d);
  n.connect(bf); bf.connect(ng); ng.connect(out); n.start(t);
}
// 鼓: ぽん、と低く鳴って落ちる
function mDrum(at, v, f = 190) {
  const t = AC.currentTime + at, out = musicOut(), o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .55, t + .18);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + .35);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + .4);
}
// 低い支え: 小節の頭で長く鳴らす
function mDrone(f, at, d, v) {
  const t = AC.currentTime + at, out = musicOut();
  for (const mul of [1, 1.5]) {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = 'sine'; o.frequency.value = f * mul;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v / mul, t + d * .3); g.gain.linearRampToValueAtTime(0, t + d);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .05);
  }
}
function newPhrase() {
  const pick = () => MOTIFS[Math.floor(Math.random() * MOTIFS.length)];
  const a = pick(), b = pick();
  mPhrase = [a, b, a, Math.random() < .5 ? b : pick()]; // A B A (B か新しい型)
}
function musicMode() {
  if (!st || $('ovc').classList.contains('titleBox')) return 'title';
  return st.phase === 'shop' ? 'shop' : 'play';
}
function music() {
  if (!save.sound || document.hidden || !AC || AC.state !== 'running') return;
  const mode = musicMode(), season = mode === 'title' ? 0 : Math.floor(((st?.month) || 0) / 3);
  const cfg = SEASON_MUSIC[season], quiet = mode === 'shop';
  if (mode + season !== mMode) { mMode = mode + season; mStep = 0; }
  const step8 = 60 / (cfg.bpm * (quiet ? .8 : 1)) / 2;
  if (mNext < AC.currentTime) mNext = AC.currentTime + .1;
  while (mNext < AC.currentTime + .5) {
    const at = mNext - AC.currentTime, i = mStep % 32, bar = Math.floor(i / 8), pos = i % 8;
    if (i === 0) newPhrase();
    const phraseNo = Math.floor(mStep / 32), motif = mPhrase[bar], deg = motif[pos];
    // 低い支えと、箏の伴奏(小節ごとにゆっくり分散和音)
    const base = BASS_STEPS[bar];
    if (pos === 0) mDrone(degFreq(cfg, base - 5) / 2, at, step8 * 8.5, quiet ? .022 : .03);
    if (!quiet && pos % 2 === 0) mKoto(degFreq(cfg, base - 5 + [0, 2, 4, 2][pos / 2]), at, .028, 1.2);
    // 旋律: 3小節目は尺八に渡す(節によっては箏のまま)
    const fluteBar = bar === 2 && (phraseNo % 2 === 1 || Math.random() < cfg.flute);
    if (deg != null) {
      if (fluteBar) {
        let len = 1; while (pos + len < 8 && motif[pos + len] == null) len++;
        mFlute(degFreq(cfg, deg + 5), at, step8 * len * 1.05, quiet ? .03 : .045);
      } else if (!quiet || Math.random() < .55) mKoto(degFreq(cfg, deg), at, quiet ? .04 : .055);
    }
    // 鼓: 節の頭と3拍目のうらで
    if (!quiet && (i === 0 || i === 20) && phraseNo % 2 === 0) mDrum(at, i === 0 ? .1 : .06, i === 0 ? 190 : 260);
    // 茶屋: ときどき風鈴
    if (quiet && pos === 4 && Math.random() < .25) mKoto(degFreq(cfg, 10 + Math.floor(Math.random() * 3)), at, .018, 2.4);
    mStep++; mNext += step8;
  }
}

// ---------- 札の絵(100×160 の中に描く) ----------
const DPR = Math.min(window.devicePixelRatio || 1, 2);
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function petals(c, x, y, r, n, col, inner) { c.fillStyle = col; for (let k = 0; k < n; k++) { const a = k * Math.PI * 2 / n; c.beginPath(); c.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, r * 0.36, a, 0, 7); c.fill(); } if (inner) { c.fillStyle = inner; c.beginPath(); c.arc(x, y, r * 0.25, 0, 7); c.fill(); } }
const { drawCard, drawLordFace, SUBJECTS: CARD_SUBJECTS } = HanaCardArt;
const cardEls = {};
function cardCanvas(id, width = 100, height = 160) {
  return iconCanvas(width, height, context => {
    function repaint() {
      context.clearRect(0, 0, width, height);
      context.save();
      context.scale(width / 100, height / 160);
      const status = drawCard(context, id, repaint);
      context.restore();
      context.canvas.dataset.artwork = status;
    }
    repaint();
  });
}
function cardSubject(card) {
  return CARD_SUBJECTS[card.tag] || (card.m === 11 && card.k === 'kasu' ? '雷' : KIND_NAME[card.k]);
}
function cardEl(id) {
  if (cardEls[id]) return cardEls[id];
  const C = CARDS[id], M = MONTHS[C.m - 1];
  const d = document.createElement('button'); d.type = 'button'; d.className = 'card'; d.dataset.id = id;
  const kind = KIND_NAME[C.k], subject = cardSubject(C);
  const label = `${M.name} ${M.flower}、${kind}${subject === kind ? '' : ' ' + subject}`;
  d.setAttribute('aria-label', label); d.title = label; d.tabIndex = -1;
  d.appendChild(cardCanvas(id)); cardEls[id] = d;
  d.addEventListener('click', () => {
    if (d.parentNode?.id === 'handRow') tapHand(id);
    else if (d.parentNode?.id === 'field') tapField(id);
  });
  return d;
}
function renderLordFace(month) {
  const canvas = $('lordFace');
  const tag = `${month}-${st?.diff === 'oni' ? 'oni' : ''}`;
  if (canvas.dataset.month === tag) return;
  canvas.dataset.month = tag;
  const context = canvas.getContext('2d');
  context.setTransform(canvas.width / 46, 0, 0, canvas.height / 46, 0, 0);
  function repaint() {
    if (canvas.dataset.month === tag) drawLordFace(context, month, repaint, lordFolder());
  }
  repaint();
}
function koban(c, x, y, s) { c.fillStyle = '#b07800'; c.beginPath(); c.ellipse(x, y + s * 0.06, s * 0.38, s * 0.5, 0, 0, 7); c.fill(); c.fillStyle = '#ffc21f'; c.beginPath(); c.ellipse(x, y, s * 0.38, s * 0.5, 0, 0, 7); c.fill(); c.strokeStyle = '#d99a00'; c.lineWidth = s * 0.06; for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(x - s * 0.2, y + k * s * 0.18); c.lineTo(x + s * 0.2, y + k * s * 0.18); c.stroke(); } }
function lantern(c, x, y, s, on = true) { c.fillStyle = on ? LANTERN_COLORS[lanternColor()].fill : '#5a4a40'; c.beginPath(); c.ellipse(x, y, s * 0.36, s * 0.42, 0, 0, 7); c.fill(); c.fillStyle = '#1a1410'; c.fillRect(x - s * 0.22, y - s * 0.5, s * 0.44, s * 0.1); c.fillRect(x - s * 0.22, y + s * 0.4, s * 0.44, s * 0.1); if (on) { c.fillStyle = '#ffd35a88'; c.beginPath(); c.ellipse(x, y, s * 0.18, s * 0.3, 0, 0, 7); c.fill(); } }
function charmIcon(c, k, s) {
  c.save(); c.scale(s / 40, s / 40); c.lineCap = 'round'; c.lineJoin = 'round';
  switch (k) {
    case 'ougi': c.fillStyle = '#d8383f'; c.beginPath(); c.moveTo(20, 34); c.arc(20, 34, 26, -2.6, -0.54); c.closePath(); c.fill(); c.strokeStyle = '#ffd35a'; c.lineWidth = 1.5; for (let a = -2.5; a <= -0.6; a += 0.38) { c.beginPath(); c.moveTo(20, 34); c.lineTo(20 + Math.cos(a) * 25, 34 + Math.sin(a) * 25); c.stroke(); } break;
    case 'sode': c.fillStyle = '#4a6ad8'; rr(c, 6, 8, 28, 26, 6); c.fill(); c.fillStyle = '#fff'; for (const [a, b] of [[14, 16], [26, 24], [16, 28]]) { c.beginPath(); c.arc(a, b, 3, 0, 7); c.fill(); } break;
    case 'hanabusa': for (const [a, b] of [[12, 12], [28, 16], [18, 28], [30, 32], [8, 32]]) petals(c, a, b, 8, 5, '#ff8fb0', '#fff'); break;
    case 'amagoi': c.fillStyle = '#ffc21f'; c.beginPath(); c.moveTo(10, 30); c.quadraticCurveTo(10, 8, 20, 8); c.quadraticCurveTo(30, 8, 30, 30); c.closePath(); c.fill(); c.fillStyle = '#b07800'; c.beginPath(); c.arc(20, 32, 4, 0, 7); c.fill(); c.strokeStyle = '#4a9a6a'; c.lineWidth = 2; c.beginPath(); c.moveTo(20, 8); c.lineTo(20, 3); c.stroke(); break;
    case 'sakazuki': HanaCardArt.cup(c, 20, 19, .52); break;
    case 'kasu': c.fillStyle = '#c98a4b'; rr(c, 8, 18, 24, 16, 4); c.fill(); for (const [a, b, col] of [[14, 14, '#e8602a'], [24, 12, '#c9302a'], [20, 18, '#e8a21f']]) { c.fillStyle = col; c.beginPath(); c.ellipse(a, b, 6, 4, 0.5, 0, 7); c.fill(); } break;
    case 'tanzaku': c.fillStyle = '#8a5a2a'; rr(c, 6, 14, 28, 20, 3); c.fill(); for (const [x, col] of [[12, '#d8383f'], [19, '#2a4ab8'], [26, '#d8383f']]) { c.fillStyle = col; c.fillRect(x, 4, 5, 22); } break;
    case 'koi': c.fillStyle = '#d8383f'; c.beginPath(); c.moveTo(6, 14); c.quadraticCurveTo(20, 6, 32, 14); c.lineTo(36, 10); c.lineTo(36, 22); c.lineTo(32, 18); c.quadraticCurveTo(20, 26, 6, 18); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(11, 15, 2.5, 0, 7); c.fill(); c.fillStyle = '#4a6ad8'; c.beginPath(); c.moveTo(6, 26); c.quadraticCurveTo(20, 20, 30, 27); c.quadraticCurveTo(20, 34, 6, 30); c.fill(); break;
    case 'maneki': c.fillStyle = '#fff'; c.beginPath(); c.arc(20, 24, 13, 0, 7); c.fill(); c.beginPath(); c.moveTo(9, 16); c.lineTo(11, 5); c.lineTo(17, 12); c.moveTo(31, 16); c.lineTo(29, 5); c.lineTo(23, 12); c.fill(); c.strokeStyle = '#1a1410'; c.lineWidth = 1.5; c.beginPath(); c.arc(20, 24, 13, 0, 7); c.stroke(); c.fillStyle = '#d8383f'; c.fillRect(10, 30, 20, 3); c.fillStyle = '#ffc21f'; c.beginPath(); c.arc(20, 34, 3, 0, 7); c.fill(); c.fillStyle = '#1a1410'; c.beginPath(); c.arc(15, 22, 1.5, 0, 7); c.arc(25, 22, 1.5, 0, 7); c.fill(); break;
    case 'shun': c.strokeStyle = '#8a7a6a'; c.lineWidth = 2; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(14 + k * 6, 30); c.quadraticCurveTo(10 + k * 6, 20, 16 + k * 6, 12); c.quadraticCurveTo(20 + k * 6, 6, 16 + k * 6, 2); c.stroke(); } c.fillStyle = '#5a4a40'; rr(c, 8, 30, 24, 8, 3); c.fill(); break;
    default: {
      const seals = { seedbox:'種', ink:'墨', bouquet:'旬', crane:'鶴', mirror:'鏡', calendar:'暦', starlight:'光', festival:'祭', mooncup:'盃', thunder:'雷', phoenix:'鳳', brocade:'錦', beasts:'獣', leafstorm:'葉', lastleaf:'残', fireworks:'火' };
      c.fillStyle = { points:'#4d6455', mult:'#8e4a43', koi:'#594967' }[CHARMS[k]?.kind] || '#66523e';
      rr(c, 3, 3, 34, 34, 6); c.fill();
      c.strokeStyle = '#e3c288'; c.lineWidth = 1; rr(c, 6, 6, 28, 28, 5); c.stroke();
      c.fillStyle = '#fff0cb'; c.font = 'bold 17px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(seals[k] || '守', 20, 21);
    }
  }
  c.restore();
}
function iconCanvas(w, h, fn) { const cv = document.createElement('canvas'); cv.width = w * DPR; cv.height = h * DPR; const k = cv.getContext('2d'); k.scale(DPR, DPR); fn(k); return cv; }

// ---------- 季節の風景と舞うもの ----------
const ROOMS = ['winter', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'autumn', 'winter', 'winter'];
const PARTICLES = ['snow', 'plum', 'sakura', 'fuji', 'rain', 'chou', 'hagi', 'hotaru', 'kiku', 'momiji', 'rain', 'snow'];
const bg = $('bg'), bgc = bg.getContext('2d'); let parts = [];
function bgResize() { bg.width = innerWidth * DPR; bg.height = innerHeight * DPR; fxc.width = innerWidth * DPR; fxc.height = innerHeight * DPR; }
function drawBg(dt, t) {
  const particle = PARTICLES[st ? Math.min(11, st.month) : 0];
  const W = innerWidth, H = innerHeight, c = bgc;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.clearRect(0, 0, W, H);
  if (reduceMotion.matches) return;
  while (parts.length < 26) parts.push({ x: Math.random() * W, y: Math.random() * H - H, v: 20 + Math.random() * 40, a: Math.random() * 7, s: 0.6 + Math.random() * 0.8 });
  for (const p of parts) {
    p.y += p.v * dt * (particle === 'rain' ? 8 : 1); p.x += Math.sin(t + p.a) * dt * 12; p.a += dt;
    if (p.y > H + 20) { p.y = -20; p.x = Math.random() * W; }
    c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.globalAlpha = 0.45;
    switch (particle) {
      case 'snow': c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 2.2 * p.s, 0, 7); c.fill(); break;
      case 'plum': c.fillStyle = '#ff6a7a'; c.beginPath(); c.ellipse(0, 0, 4 * p.s, 2.6 * p.s, 0, 0, 7); c.fill(); break;
      case 'sakura': c.fillStyle = '#ffc0d4'; c.beginPath(); c.ellipse(0, 0, 5 * p.s, 3 * p.s, 0, 0, 7); c.fill(); break;
      case 'fuji': c.fillStyle = '#b49aef'; c.beginPath(); c.arc(0, 0, 3 * p.s, 0, 7); c.fill(); break;
      case 'rain': c.rotate(-p.a + 0.2); c.strokeStyle = '#aac4ff88'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 14); c.stroke(); break;
      case 'chou': c.fillStyle = '#ffd35a'; c.beginPath(); c.ellipse(-3, 0, 3 * p.s, 2 * p.s * Math.abs(Math.sin(p.a * 6)), 0, 0, 7); c.ellipse(3, 0, 3 * p.s, 2 * p.s * Math.abs(Math.sin(p.a * 6)), 0, 0, 7); c.fill(); break;
      case 'hagi': c.fillStyle = '#e86a7a'; c.beginPath(); c.arc(0, 0, 2 * p.s, 0, 7); c.fill(); break;
      case 'hotaru': { const gl = 0.5 + 0.5 * Math.sin(t * 3 + p.a * 5); c.globalAlpha = gl * 0.65; c.fillStyle = '#d8ff7a'; c.beginPath(); c.arc(0, 0, 2.5, 0, 7); c.fill(); c.fillStyle = '#d8ff7a33'; c.beginPath(); c.arc(0, 0, 8, 0, 7); c.fill(); p.y -= p.v * dt * 1.5; break; }
      case 'kiku': c.fillStyle = '#ffd35a'; c.beginPath(); c.ellipse(0, 0, 4 * p.s, 1.6 * p.s, 0, 0, 7); c.fill(); break;
      case 'momiji': c.fillStyle = '#ff6a2a'; c.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, r = k % 2 ? 2.5 : 6; c.lineTo(Math.cos(a) * r * p.s, Math.sin(a) * r * p.s); } c.fill(); break;
    }
    c.restore();
  }
}

// ---------- 演出 ----------
const fxEl = $('fx'), fxc = fxEl.getContext('2d'); let sparks = [], pops = [];
function burstAt(el, col = '#ffd35a', n = 14) {
  if (reduceMotion.matches || !el?.isConnected) return;
  const b = el.getBoundingClientRect();
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2, v = 55 + Math.random() * 135;
    sparks.push({ x: b.left + b.width / 2, y: b.top + b.height / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, col });
  }
}
function popAt(el, txt, col = '#ffd35a') { const b = el.getBoundingClientRect(); pops.push({ x: b.left + b.width / 2, y: b.top, txt, col, t: 0 }); }
function drawFx(dt) {
  const c = fxc; c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight);
  for (const p of sparks) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
    c.globalAlpha = Math.max(0, 1 - p.t / .45); c.fillStyle = p.col;
    c.beginPath(); c.moveTo(p.x - 2.4, p.y); c.lineTo(p.x, p.y - 3.8);
    c.lineTo(p.x + 2.4, p.y); c.lineTo(p.x, p.y + 3.8); c.fill();
  }
  sparks = sparks.filter(p => p.t < .45);
  c.font = '900 18px "Hiragino Maru Gothic ProN",sans-serif'; c.textAlign = 'center';
  for (const p of pops) { p.t += dt; const k = p.t / 1; c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; c.lineWidth = 4; c.strokeStyle = '#1a1410'; c.strokeText(p.txt, p.x, p.y - k * 30); c.fillStyle = p.col; c.fillText(p.txt, p.x, p.y - k * 30); }
  pops = pops.filter((p) => p.t < 1); c.globalAlpha = 1;
}
let sayT = 0;
function say(txt, sec = 2.2) {
  const el = $('say'); if (!txt) { el.classList.remove('on'); sayT = 0; return; }
  el.textContent = txt; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); sayT = sec;
  const p = $('player').getBoundingClientRect(), a = $('app').getBoundingClientRect();
  el.style.top = 'auto'; el.style.bottom = (a.bottom - p.top + 6) + 'px';
}
function banner(a, b) { const el = $('banner'); el.innerHTML = `<b>${a}</b>${b ? `<br><small>${b}</small>` : ''}`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }

// ---------- 描く ----------
let sel = -1, choosingDeck, busy = false;
const KIND_NAME = { hikari: '光', tane: 'タネ', tan: '短冊', kasu: 'カス' };
function rects() { const m = {}; for (const id in cardEls) { const e = cardEls[id]; if (e.isConnected) m[id] = e.getBoundingClientRect(); } return m; }
function animateFrom(first) {
  const deckR = $('deckTop').getBoundingClientRect();
  for (const id in cardEls) {
    const e = cardEls[id]; if (!e.isConnected) continue;
    const l = e.getBoundingClientRect(), f = first[id] || (e.dataset.fromDeck ? deckR : null);
    if (!f || (Math.abs(f.left - l.left) < 1 && Math.abs(f.top - l.top) < 1 && Math.abs(f.width - l.width) < 1)) continue;
    const sx = f.width / l.width, sy = f.height / l.height;
    e.animate([{ transform: `translate(${f.left - l.left}px,${f.top - l.top}px) scale(${sx},${sy})`, transformOrigin: '0 0', zIndex: 10 }, { transform: 'none', transformOrigin: '0 0', zIndex: 10 }], { duration: 100, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }
}
let quirkTimer;
function showLordQuirk(open) {
  clearTimeout(quirkTimer);
  $('lordQuirkNote').hidden = !open;
  $('lordQuirk').setAttribute('aria-expanded', open);
  if (open) quirkTimer = setTimeout(() => showLordQuirk(false), 2000);
}

function render(S = st, anim = false) {
  const first = anim && !reduceMotion.matches ? rects() : null;
  const m = Math.min(11, S.month), M = MONTHS[m], L = LORDS[m];
  document.documentElement.style.setProperty('--mc', M.col);
  const trail = $('seasonTrail');
  if (trail.dataset.step !== `${S.cycle || 0}:${m + 1}`) {
    $('room').dataset.season = ROOMS[m];
    trail.dataset.step = `${S.cycle || 0}:${m + 1}`;
    trail.setAttribute('aria-valuenow', m + 1);
    trail.setAttribute('aria-valuetext', `${(S.cycle || 0) + 1}巡目、十二か月のうち${M.name}`);
    for (const [index, segment] of [...trail.children].entries()) {
      segment.className = index === m ? 'current' : index < m ? 'visited' : '';
    }
  }
  $('monNumber').textContent = String(m + 1).padStart(2, '0');
  $('monName').textContent = M.flower;
  $('goal').textContent = fmt(HN.target(S)) + '文';
  const cycle = (diffKey(S) !== 'normal' ? `${HN.DIFFS[diffKey(S)].name} · ` : '') + (windOf(S) ? `${windOf(S).name} · ` : '') + (S.cycle ? `${S.cycle + 1}巡 · ` : '');
  $('monSub').textContent = windOf(S) ? cycle.replace(/ · $/, '') : `${cycle}旬 +${HN.seasonalValue(S)}`;
  $('monSub').title = `${cycle}旬の札で ${HN.seasonalValue(S)}文加点`;
  $('lanterns').innerHTML = lanternIcon() + fmt(S.lanterns);
  $('lanterns').setAttribute('aria-label', `提灯 ${fmt(S.lanterns)}`);
  $('coins').innerHTML = uiIcon('coin') + fmt(S.coins);
  $('coins').setAttribute('aria-label', `小判 ${fmt(S.coins)}`);
  // 主
  $('lordName').textContent = L.name;
  const quirkNote = $('lordQuirkNote');
  if (quirkNote.textContent !== L.quirk.label) {
    showLordQuirk(false);
    quirkNote.textContent = L.quirk.label;
    $('lordQuirk').textContent = L.quirk.label.split(':')[0];
  }
  const lp = HN.progress(S.ocaps, []); const want = [];
  for (const yk of L.yaku) { const p = lp.find((q) => q.key === yk); if (!p) continue; want.push(`<i class="${p.need - p.have <= 1 ? 'hot' : ''}">${p.name} ${Math.min(p.have, p.need)}/${p.need}</i>`); }
  $('lordWant').innerHTML = want.join('');
  renderLordFace(m);
  $('lord').classList.toggle('turn', S.phase === 'opp');
  place($('lordHand'), S.opp);
  place($('lordCaps'), S.ocaps.slice(-4));
  for (const id of [...S.opp, ...S.ocaps]) cardEl(id).classList.remove('danger', 'lwant', 'sel', 'can', 'dim');
  // 場
  place($('field'), S.field);
  fitField();
  const lordMonths = new Set(S.opp.map((id) => CARDS[id].m));
  for (const id of S.field) { const e = cardEl(id); e.style.setProperty('--tilt', ((id * 37) % 7 - 3) * 0.8 + 'deg'); e.classList.toggle('danger', lordMonths.has(CARDS[id].m)); e.classList.toggle('lwant', HN.lordWant(S, id) >= 7); e.classList.remove('pickable'); }
  const pk = HN.peek(S);
  place($('deckTop'), pk.slice(0, 1)); place($('deckTop2'), pk.slice(1, 2));
  $('deckTop2').hidden = pk.length < 2;
  for (const id of pk) { const e = cardEl(id); e.classList.remove('danger', 'lwant'); }
  $('deckN').textContent = fmt(S.deck.length);
  $('deckN').setAttribute('aria-label', `山札 残り ${S.deck.length}枚`);
  // 取り札
  const caps = $('caps'); const groups = {}; for (const k of ['hikari', 'tane', 'tan', 'kasu']) groups[k] = [];
  for (const id of S.caps) groups[CARDS[id].k].push(id);
  caps.innerHTML = '';
  for (const k of ['hikari', 'tane', 'tan', 'kasu']) {
    const g = document.createElement('div'); g.className = 'grp'; g.innerHTML = `<span class="gl">${KIND_NAME[k]}${groups[k].length}</span>`;
    for (const id of groups[k].slice(-4)) { const e = cardEl(id); e.classList.remove('danger', 'lwant', 'sel', 'can', 'held'); e.tabIndex = -1; e.removeAttribute('aria-pressed'); g.appendChild(e); }
    caps.appendChild(g);
  }
  // 役の道のり
  const pr = HN.progress(S.caps, HN.rulesOf(S)).filter((p) => p.have > 0).sort((a, b) => (b.have / b.need) - (a.have / a.need));
  const ys = HN.yakuOf(S.caps, HN.rulesOf(S));
  const ykKey = pr.slice(0, 4).map(p => p.key + p.have + p.need).join() + (pr.length ? '' : 'none');
  if ($('yk').dataset.k !== ykKey) {
    $('yk').dataset.k = ykKey;
    $('yk').innerHTML = pr.length ? pr.slice(0, 4).map((p) => `<button type="button" data-yaku="${p.key}" class="${p.have >= p.need ? 'done' : p.need - p.have <= 1 ? 'near' : ''}">${p.name}<b>${Math.min(p.have, p.need)}/${p.need}</b></button>`).join('')
      : '';
  }
  const score = HN.score(S, ys), meter = $('scoreMeter');
  const points = S.phase === 'result' ? S.bank : score.bank, tg = HN.target(S);
  $('scoreNow').innerHTML = `${fmt(points)}<small>/${fmt(tg)}文</small>`;
  const mult = S.finalScore?.mult || score.mult;
  $('scoreFactor').textContent = `×${fmt(mult)}`;
  $('scoreFactor').dataset.surge = mult >= 100;
  $('scoreLeft').textContent = points >= tg ? '達成' : ys.length ? `あと ${fmt(tg - points)}文` : '';
  $('scoreLeft').classList.toggle('ok', points >= tg);
  const wish = HN.moonWish(S), wishEl = $('moonWish');
  wishEl.hidden = !wish;
  if (wish) {
    const progress = `${Math.min(wish.have, wish.need)}/${wish.need}`;
    wishEl.textContent = `${wish.label} ${progress}`;
    wishEl.classList.toggle('complete', wish.done);
    wishEl.title = `月のお題。達成して勝つと小判 +${wish.coins}`;
    wishEl.setAttribute('aria-label', `月のお題 ${wish.label} ${progress}。勝利時に小判 ${wish.coins}枚`);
  }
  meter.max = tg; meter.value = Math.min(points, tg);
  // 手札
  const hand = $('handRow');
  hand.style.setProperty('--cols', Math.max(4, Math.ceil(S.hand.length / 2)));
  place(hand, S.hand);
  S.hand.forEach((id, i) => {
    const e = cardEl(id), selected = S === st && i === sel;
    const matches = S.phase === 'play' && HN.matchesOf(S, id).length > 0;
    e.classList.toggle('sel', selected); e.classList.toggle('can', matches);
    if (matches) e.setAttribute('aria-description', '場札と合わせられます');
    else e.removeAttribute('aria-description');
    e.classList.remove('danger', 'lwant'); e.classList.toggle('dim', S.phase !== 'play');
    e.setAttribute('aria-pressed', selected); e.setAttribute('aria-disabled', String(busy || S.phase !== 'play'));
  });
  if (first) animateFrom(first);
  renderPreview(S);
}
// 場札の大きさ: 画面ごとに固定する。8枚までは4列×2段、9枚からは5列。段が足りないときは札を上下に重ねて収め、大きさは変えない
const FIELD_MAX = 84; // 【場札のいちばん大きい幅(px)】
const FIELD_OVERLAP_DENSE = .2; // 【9枚からの5列で、3段を収めるときに重ねる割合】
const CARD_RATIO = 8 / 5; // 【札の縦横比】
const FIELD_TILT = .94; // 【札の傾きに備えた幅の係数】
function fitField() {
  const field = $('field'), wrap = field.parentElement, n = field.children.length;
  if (!wrap.clientHeight) return;
  const style = getComputedStyle(field);
  const W = field.clientWidth - 2 * parseFloat(style.paddingLeft);
  const H = wrap.clientHeight - 2 * parseFloat(style.paddingTop);
  const g = parseFloat(style.columnGap);
  const w4 = Math.min(FIELD_MAX, (W - g * 3) / 4 * FIELD_TILT, (H - g) / 2 / CARD_RATIO * FIELD_TILT);
  const dense = n > 8;
  const w = Math.floor(dense ? Math.min(w4, (W - g * 4) / 5 * FIELD_TILT, H / ((2 * (1 - FIELD_OVERLAP_DENSE) + 1) * CARD_RATIO) * FIELD_TILT) : w4);
  const cols = dense ? 5 : 4, rows = Math.max(1, Math.ceil(n / cols)), h = w * CARD_RATIO;
  // まず段の隙間を詰め、それでも足りなければ上下を重ねる
  const step = rows > 1 ? Math.min(h + g, (H - h) / (rows - 1)) : h + g;
  const rowH = Math.min(h, step);
  field.style.setProperty('--fit-cols', cols);
  field.style.setProperty('--fit-w', w + 'px');
  field.style.setProperty('--fit-rowh', rowH + 'px');
  field.style.setProperty('--fit-gap', (step - rowH) + 'px');
  field.style.setProperty('--fit-extra', (h - rowH) + 'px');
}
new ResizeObserver(() => {
  fitField();
  placeHand();
}).observe(document.querySelector('.fieldwrap'));
function place(box, ids) {
  const want = ids.map((id) => cardEl(id));
  const held = box.id === 'handRow';
  [...box.children].forEach((e) => { if (!want.includes(e)) e.remove(); });
  want.forEach((e, i) => {
    e.classList.toggle('held', held); e.classList.remove('pickable');
    e.tabIndex = held ? 0 : -1;
    if (!held) { e.removeAttribute('aria-pressed'); e.removeAttribute('aria-description'); e.setAttribute('aria-disabled', 'true'); }
    if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null);
  });
}
function showFieldChoices(options) {
  for (const id of options.flat()) {
    const card = cardEl(id);
    card.classList.add('pickable');
    card.setAttribute('aria-disabled', 'false');
    card.tabIndex = 0;
  }
}
function tapField(id) {
  if ($('ov').classList.contains('on')) return;
  if (choosingDeck) {
    if (!choosingDeck.options.some(([card]) => card === id)) return;
    const { options, resolve } = choosingDeck;
    choosingDeck = null;
    for (const [card] of options) {
      const el = cardEl(card);
      el.classList.remove('pickable');
      el.setAttribute('aria-disabled', 'true');
      el.tabIndex = -1;
    }
    $('deckTop').classList.remove('deckPicking');
    $('pv').textContent = '';
    resolve(id);
    return;
  }
  if (busy || !st || st.phase !== 'play' || sel < 0) return;
  const options = HN.takeOptions(st, st.hand[sel]);
  if (options.some(cards => cards.includes(id))) playCard(sel, id);
}
function chooseDeckCard(options) {
  return new Promise(resolve => {
    choosingDeck = { options, resolve };
    showFieldChoices(options);
    $('deckTop').classList.add('deckPicking');
    cardEl(options[0][0]).focus();
  });
}
function renderPreview(S) {
  const pv = $('pv'), btn = $('bPlayCard');
  const ready = !busy && S === st && sel >= 0 && st.phase === 'play';
  btn.hidden = true;
  btn.disabled = true;
  $('player').dataset.state = ready ? 'sel' : S.phase === 'play' && !busy ? 'pick' : 'wait';
  if (!ready) {
    pv.textContent = '';
    return;
  }
  const options = HN.takeOptions(st, st.hand[sel]);
  showFieldChoices(options);
  btn.hidden = options.length > 0;
  btn.disabled = btn.hidden;

  pv.textContent = '';
  if (options.length > 1) return;

  const preview = HN.preview(st, sel);
  const bank = preview.score.bank;
  if (preview.deckOptions.length > 1 || bank === HN.score(st).bank) return;
  const role = preview.newYaku && preview.ys.find(y => !st.lastYaku?.some(o => o.key === y.key && o.pts >= y.pts));
  pv.insertAdjacentHTML('beforeend', `<small class="playForecast">${role ? `${role.name} · ` : ''}${fmt(bank)}文</small>`);
}

// ---------- 手番 ----------
function tapHand(id) {
  audio(); if (AC && AC.state === 'suspended') AC.resume();
  if (busy || !st || st.phase !== 'play' || $('ov').classList.contains('on')) return;
  const i = st.hand.indexOf(id); if (i < 0) return;
  $('banner').classList.remove('on');
  if (sel === i) { playCard(i); return; }
  sel = i; SE.sel(); render();
  if (save.tut === 1 || save.tut === 2) { save.tut = 2; tutor(); }
}
$('bYaku').onclick = () => { if (busy || $('ov').classList.contains('on')) return; audio(); SE.sel(); showGuide(() => setOverlay(false), 'yaku'); };
$('yk').onclick = e => {
  const b = e.target.closest('[data-yaku]'); if (!b || busy || $('ov').classList.contains('on')) return;
  SE.sel();
  yakuSheet(b.dataset.yaku);
};
$('bPlayCard').onclick = () => { if (!busy && st?.phase === 'play' && sel >= 0) playCard(sel); };
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if ($('cutin').classList.contains('on')) { $('cutin').querySelector('button').click(); return; }
  if ($('ov').classList.contains('on')) { $('ovc').firstElementChild?.__dismiss?.(); return; }
  if (sel >= 0 && !busy) {
    sel = -1; render();
    if (save.tut === 2) { save.tut = 1; tutor(); }
  }
});
// ---------- 札を出す演出 ----------
// 合った札は止めずに、まとめて得点欄へ送る。
function flyClone(id, from) {
  const src = cardEls[id]?.querySelector('canvas');
  const c = document.createElement('canvas');
  c.width = src ? src.width : 200; c.height = src ? src.height : 320;
  if (src) c.getContext('2d').drawImage(src, 0, 0);
  c.className = 'flyCard';
  Object.assign(c.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' });
  $('flyer').append(c);
  return c;
}
function flyTo(card, from, to, duration, fade = false) {
  const dx = to.left - from.left, dy = to.top - from.top, scale = to.width / from.width;
  return card.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${dx}px,${dy}px) scale(${scale})`, opacity: fade ? 0 : 1 },
  ], { duration, easing: 'cubic-bezier(.22,.65,.35,1)', fill: 'forwards' }).finished.catch(() => {});
}
async function throwCard(id, take, gatherTo, who) {
  const source = cardEls[id];
  const targets = take.map(key => [key, cardEls[key]]).filter(([, el]) => el?.isConnected);
  if (!targets.length) { SE.place(); return; }
  if (reduceMotion.matches || !source?.isConnected) { SE.take(take.length); return; }

  const from = source.getBoundingClientRect(), to = targets[0][1].getBoundingClientRect();
  const match = { left: to.left + 3, top: to.top - 4, width: to.width };
  const played = flyClone(id, from);
  source.style.visibility = 'hidden';
  await flyTo(played, from, match, 78);
  const ring = document.createElement('div');
  ring.className = 'impact';
  Object.assign(ring.style, { left: to.left + to.width / 2 + 'px', top: to.top + to.height / 2 + 'px', '--c': who === 'opp' ? '#ff9a8a' : '#ffe08a' });
  $('flyer').append(ring);
  ring.addEventListener('animationend', () => ring.remove(), { once: true });

  const matched = targets.map(([key, el]) => {
    const rect = el.getBoundingClientRect();
    el.style.visibility = 'hidden';
    return { card: flyClone(key, rect), rect };
  });
  played.getAnimations().forEach(animation => animation.cancel());
  Object.assign(played.style, { left: match.left + 'px', top: match.top + 'px', width: match.width + 'px', height: match.width * 1.6 + 'px' });
  const dest = gatherTo.getBoundingClientRect();
  const small = { left: dest.left + dest.width / 2 - 9, top: dest.top + dest.height / 2 - 14, width: 18 };
  const flying = [{ card: played, rect: match }, ...matched];
  SE.take(take.length);
  await Promise.all(flying.map(({ card, rect }) => flyTo(card, rect, small, 112, true)));
  for (const { card } of flying) card.remove();
  for (const el of [source, ...targets.map(([, el]) => el)]) el.style.visibility = '';
  burstAt(gatherTo, who === 'opp' ? '#ffb18b' : '#ffd87a', take.length > 1 ? 11 : 5);
}
async function revealDeckCard(top) {
  SE.flip();
  if (reduceMotion.matches || !cardEls[top]?.isConnected) return;
  await cardEls[top].animate([
    { transform: 'none', opacity: 1 },
    { transform: 'scaleX(.58)', opacity: .82, offset: .44 },
    { transform: 'none', opacity: 1 },
  ], { duration: 170, easing: 'ease-in-out' }).finished.catch(() => {});
}
async function playCard(i, handChoice) {
  if (busy || st?.phase !== 'play' || st.hand[i] == null) return;
  const id = st.hand[i], options = HN.takeOptions(st, id);
  if (options.length > 1 && !options.some(([card]) => card === handChoice)) return;
  busy = true; sel = -1; say('');
  const before = HN.yakuOf(st.caps, HN.rulesOf(st));
  const scoreBefore = HN.score(st, before).bank;
  const preview = HN.preview(st, i, { hand: handChoice });
  if (preview.newYaku) for (const y of changedYaku(preview.ys, before)) warmYakuArt(y.key);
  const wishWasDone = HN.moonWish(st)?.done;
  render();
  await throwCard(id, HN.takeOf(st, id, st.field, handChoice), $('scoreNow'), 'you');
  const s1 = clone(st); s1.hand.splice(i, 1); const ev1 = [];
  HN.lay(s1, id, ev1, 'hand', 'you', handChoice);
  render(s1, true); afterTake(ev1);
  const top = HN.peek(st)[0];
  let deckChoice;
  if (top != null) {
    await revealDeckCard(top);
    const options = HN.takeOptions(s1, top);
    if (options.length > 1) deckChoice = await chooseDeckCard(options);
    await throwCard(top, HN.takeOf(s1, top, s1.field, deckChoice), $('scoreNow'), 'you');
  }
  const ev = HN.play(st, i, [], { hand: handChoice, deck: deckChoice });
  for (const id of takenIds(ev)) save.collection.cards[id] = true;
  for (const { key } of st.lastYaku) {
    if (!before.some(y => y.key === key)) save.yaku[key] = (save.yaku[key] || 0) + 1;
  }
  if (st.lastYaku.length) rememberMultiplier(HN.score(st).mult);
  render(st, true); afterTake(ev.filter(e => e.src === 'deck'));
  if (!wishWasDone && HN.moonWish(st)?.done) {
    burstAt($('moonWish'), '#ffe2a0', 10);
    koto(9, 0, .075);
  }
  const takes = ev.filter(e => e.k === 'take');
  if (takes.length > 1 && !reduceMotion.matches) {
    burstAt($('scoreFactor'), '#ffe39f', 12);
    $('scoreFactor').animate([
      { transform: 'none' }, { transform: 'scale(1.16)', offset: .33 }, { transform: 'none' },
    ], { duration: 230, easing: 'ease-out' });
  }
  persist();
  if (save.tut === 2) { save.tut = 3; tutor(); }
  if (st.phase === 'decide') {
    const fresh = changedYaku(st.lastYaku, before);
    await yakuCutIn(fresh.length ? fresh : st.lastYaku, 'you', scoreBefore, takenIds(ev));
    busy = false; showDecide(); return;
  }
  if (st.phase === 'opp') await oppTurn();
  else afterPhase();
}
function afterTake(ev) {
  for (const e of ev) {
    if (e.k !== 'take') continue;
    if (e.shun && e.who !== 'opp') { popAt($('scoreNow'), `旬 +${e.shun}`, '#ffd0dc'); SE.shun(); }
  }
}
async function oppTurn() {
  busy = true; render();
  if (!reduceMotion.matches) await wait(60);
  if (st.phase !== 'opp') { busy = false; afterPhase(); return; }
  let s1 = st;
  if (st.opp.length) {
    s1 = clone(st);
    const i = HN.oppChoose(s1), id = s1.opp[i];
    const take = HN.oppTakeOf(s1, id);
    await throwCard(id, take, $('lordFace'), 'opp');
    s1.opp.splice(i, 1); const ev1 = []; HN.lay(s1, id, ev1, 'opp', 'opp');
    render(s1, true); afterTake(ev1);
  }
  const top = HN.peek(st)[0];
  if (top != null) {
    const dt = HN.oppTakeOf(s1, top);
    await revealDeckCard(top);
    await throwCard(top, dt, $('lordFace'), 'opp');
  }
  const ev = HN.oppPlay(st);
  render(st, true);
  persist();
  const ly = ev.find(e => e.k === 'lordYaku');
  if (ly) await yakuCutIn(ly.ys, 'opp', 0, takenIds(ev));
  if (ev.some(e => e.k === 'kekkai')) { banner('結界の注連縄', '主の役を一度だけ見逃させた'); SE.koi(); if (!reduceMotion.matches) await wait(900); }
  busy = false;
  afterPhase(ev);
}

// ---------- 役 ----------
// 役ごとの説明と、その役になる札
const tagIds = tags => CARDS.filter(c => tags.includes(c.tag)).map(c => c.id);
const kindIds = k => CARDS.filter(c => c.k === k).map(c => c.id);
const YAKU_INFO = {
  goko: { name: '五光', pts: '10文', desc: '光札5枚すべて。花札でいちばん大きな役', ids: () => kindIds('hikari') },
  shiko: { name: '四光', pts: '8文', desc: '雨(柳)を除く光札4枚', ids: () => kindIds('hikari').filter(id => CARDS[id].tag !== 'ame') },
  ameshiko: { name: '雨四光', pts: '7文', desc: '雨(柳に小野道風)を含む光札4枚', ids: () => kindIds('hikari') },
  sanko: { name: '三光', pts: '5文', desc: '雨を除く光札3枚。鶴・幕・月・鳳凰から', ids: () => kindIds('hikari').filter(id => CARDS[id].tag !== 'ame') },
  inoshika: { name: '猪鹿蝶', pts: '5文', desc: '萩の猪・紅葉の鹿・牡丹の蝶の3枚', ids: () => tagIds(['ino', 'shika', 'chou']) },
  akatan: { name: '赤短', pts: '5文', desc: '松・梅・桜の「あかよろし」の短冊3枚', ids: () => tagIds(['aka']) },
  aotan: { name: '青短', pts: '5文', desc: '牡丹・菊・紅葉の青い短冊3枚', ids: () => tagIds(['ao']) },
  hanami: { name: '花見で一杯', pts: '5文', desc: '桜の幕と菊の盃。桜の下でお酒を一杯', ids: () => tagIds(['maku', 'sakazuki']) },
  tsukimi: { name: '月見で一杯', pts: '5文', desc: '芒の月と菊の盃。月を眺めて一杯', ids: () => tagIds(['tsuki', 'sakazuki']) },
  tane: { name: 'タネ', pts: '1文〜', desc: 'タネ札(生き物や道具の札)5枚。1枚増えるごとに+1文', ids: () => kindIds('tane') },
  tan: { name: '短冊', pts: '1文〜', desc: '短冊札5枚。1枚増えるごとに+1文', ids: () => kindIds('tan') },
  kasu: { name: 'カス', pts: '1文〜', desc: 'カス札10枚。1枚増えるごとに+1文', ids: () => kindIds('kasu') },
};
const YAKU_ORDER = ['goko', 'shiko', 'ameshiko', 'sanko', 'inoshika', 'akatan', 'aotan', 'hanami', 'tsukimi', 'tane', 'tan', 'kasu'];
// その役を作った札(取り札のうち、役に入る札)
function yakuCardsIn(key, caps) { const ids = YAKU_INFO[key].ids(); return caps.filter(id => ids.includes(id)); }
function miniRow(ids, w = 34, cls = '') {
  const row = document.createElement('div'); row.className = 'miniRow ' + cls;
  for (const id of ids) { const c = cardCanvas(id, w, w * 1.6); c.style.width = w + 'px'; c.style.height = w * 1.6 + 'px'; c.dataset.id = id; row.append(c); }
  return row;
}
// 役の絵を開くとき、花弁が両脇から広がる。
const BLOWN_PETAL = new Path2D('M0 5.2C-4.8 2.5 -6.6 -2.1 -3.6 -5.6Q-1.4 -6.5 0 -3.9Q1.4 -6.5 3.6 -5.6C6.6 -2.1 4.8 2.5 0 5.2Z');
const PETAL_FOLD = new Path2D('M0 5.2Q4 -2.5 0 -3.9Q1.4 -6.5 3.6 -5.6C6.6 -2.1 4.8 2.5 0 5.2Z');
const FOIL_GLEAM = new Path2D('M0 -6L1.1 -1.4L4.8 0L1.1 1.4L0 6L-1.1 1.4L-4.8 0L-1.1 -1.4Z');
const YAKU_COLORS = {
  hanami: ['#ffd1df', '#f58ba3', '#fff0ea'],
  tsukimi: ['#c9c4fb', '#a8b3f0', '#fff1c2'],
  aotan: ['#9cb5ed', '#cfcbfb', '#e6f0ff'],
  ameshiko: ['#b4c9eb', '#d7b8df', '#fff1d0'],
  inoshika: ['#ffad90', '#e17156', '#ffe0a3'],
};
function blowPetals(canvas, band, palette, count, duration, copy) {
  const rect = band.getBoundingClientRect(), w = canvas.clientWidth, h = canvas.clientHeight;
  const copyRect = copy?.getBoundingClientRect();
  const resolution = Math.min(1.5, DPR);
  canvas.width = Math.round(w * resolution);
  canvas.height = Math.round(h * resolution);
  const c = canvas.getContext('2d');
  c.setTransform(resolution, 0, 0, resolution, 0, 0);
  const flakes = Array.from({ length: count }, (_, i) => {
    const side = i % 2 ? 1 : -1, speed = Math.min(280, w * .53);
    const launch = copyRect ? .28 + Math.random() * .27 : .32 + Math.random() * .44;
    return {
      x: rect.left + rect.width * (.5 + side * (.07 + Math.random() * .27)),
      y: rect.top + rect.height * launch,
      vx: side * speed * (.08 + Math.random() * .97),
      vy: -(140 + Math.random() * 320),
      size: .43 + Math.random() * 1.22,
      angle: Math.random() * 6.28, spin: (Math.random() - .5) * 11,
      delay: Math.random() * .18, life: .53 + Math.random() * .42,
      tint: palette[i % palette.length], gold: i % 6 === 0,
    };
  });
  const start = performance.now();
  let frame;
  const tick = now => {
    c.setTransform(resolution, 0, 0, resolution, 0, 0);
    c.clearRect(0, 0, w, h);
    if (!canvas.isConnected || reduceMotion.matches || now - start >= duration) return;
    for (const f of flakes) {
      const t = (now - start) / 1000 - f.delay;
      if (t < 0 || t >= f.life) continue;
      const x = f.x + f.vx * t + Math.sin(t * 9 + f.angle) * 15 * t;
      const y = f.y + f.vy * t + 255 * t * t;
      let opacity = Math.min(1, t * 22, (f.life - t) * 5);
      if (copyRect && x >= rect.left && x <= rect.right && y < rect.bottom + 9) {
        opacity *= Math.max(0, Math.min(1, (copyRect.top - y - 8) / 14));
      }
      if (opacity <= 0) continue;
      c.save();
      c.translate(x, y);
      c.rotate(f.angle + f.spin * t);
      c.scale(f.size * (.24 + .76 * Math.abs(Math.cos(f.angle + t * 15))), f.size);
      c.globalAlpha = opacity;
      c.fillStyle = f.gold ? '#ffe1a0' : f.tint;
      c.fill(f.gold ? FOIL_GLEAM : BLOWN_PETAL);
      if (!f.gold) {
        c.globalAlpha = opacity * .36;
        c.fillStyle = '#fff2dc';
        c.fill(PETAL_FOLD);
      }
      c.restore();
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
let stopAward;
function awardPetals(anchor, count, palette) {
  if (reduceMotion.matches || !anchor) return;
  stopAward?.();
  const canvas = document.createElement('canvas');
  canvas.className = 'cutPetals awardPetals';
  canvas.setAttribute('aria-hidden', 'true');
  $('ov').append(canvas);
  const duration = 1100, cancel = blowPetals(canvas, anchor, palette, count, duration);
  const timer = setTimeout(() => { canvas.remove(); stopAward = null; }, duration);
  stopAward = () => { clearTimeout(timer); cancel(); canvas.remove(); };
}
const yakuArt = key => `art/effects/yaku-${key}.webp`;
const warmedYaku = new Set();
function warmYakuArt(key) {
  if (warmedYaku.has(key)) return;
  warmedYaku.add(key);
  const image = new Image();
  image.onerror = () => warmedYaku.delete(key);
  image.src = yakuArt(key);
}
function changedYaku(after, before) {
  return after.filter(y => !before.some(old => old.key === y.key && old.pts >= y.pts));
}
function takenIds(events) { return events.filter(e => e.k === 'take').flatMap(e => [e.id, ...e.take]); }
function cutInCards(roles, caps, captured) {
  const ids = [...new Set(roles.flatMap(y => yakuCardsIn(y.key, caps)))];
  const fresh = ids.filter(id => captured.includes(id));
  const took = new Set(fresh);
  return [...fresh, ...ids.filter(id => !took.has(id))].slice(0, 5);
}
function rollCutTotal(el, from, to) {
  if (reduceMotion.matches || !(from < to) || !Number.isFinite(to)) return;
  const started = performance.now();
  el.textContent = fmt(from);
  const step = now => {
    if (!el.isConnected) return;
    const progress = Math.min(1, (now - started) / 500);
    const eased = 1 - (1 - progress) ** 2.5;
    el.textContent = fmt(progress === 1 ? to : from + (to - from) * eased);
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function yakuCutIn(ys, who, scoreBefore = 0, captured = []) {
  if (!ys.length) return Promise.resolve();
  const roles = [...ys].sort((a, b) => b.pts - a.pts || YAKU_ORDER.indexOf(a.key) - YAKU_ORDER.indexOf(b.key));
  const lead = roles[0], mine = who === 'you';
  const subtotal = HN.sumPts(roles);
  const { points, mult, bank } = mine ? HN.score(st, st.lastYaku)
    : { points: subtotal, mult: 1, bank: subtotal };
  const bankText = fmt(bank);
  const tier = !mine ? 0 : lead.key === 'goko' || mult >= 100 ? 2
    : roles.length > 1 || mult >= 10 || ['shiko', 'ameshiko', 'inoshika'].includes(lead.key) ? 1 : 0;
  const duration = reduceMotion.matches || !mine ? 950 : [1160, 1300, 1460][tier];
  const otherRoles = roles.slice(1).map(y => y.name).join('・');
  return new Promise(resolve => {
    const el = $('cutin');
    const previousFocus = document.activeElement;
    const interactive = [...$('app').children].filter(child => child !== el && !child.inert);
    let stopPetals, timer, finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      stopPetals?.();
      for (const child of interactive) child.inert = false;
      el.onclick = null;
      el.className = '';
      el.replaceChildren();
      previousFocus?.focus({ preventScroll: true });
      resolve();
    };
    el.innerHTML = `<button class="band" type="button" aria-label="${roles.map(y => y.name).join('、')}、${bankText}文。演出を閉じる">
      <span class="cutScene" aria-hidden="true"><img class="cutArt" src="${yakuArt(lead.key)}" alt="" width="640" height="360" fetchpriority="high"></span>
      <span class="cutFan" aria-hidden="true"></span>
      <span class="cutCopy">
        <span class="cutRole"><small>${mine ? roles.length > 1 ? `${roles.length}役同時` : '役成立' : LORDS[Math.min(11, st.month)].name + 'の役'}</small>
          <strong>${lead.name}</strong>
          ${otherRoles ? `<span class="cutSideRoles">${otherRoles}</span>` : ''}
        </span>
        <span class="cutAward">
          ${mult > 1 ? `<span class="cutMath">${fmt(points)}文 <b class="cutMult">×${fmt(mult)}</b></span>` : ''}
          <b class="cutPts${bankText.length > 6 ? ' compact' : ''}"><span class="cutBank">${bankText}</span><small>文</small></b>
        </span>
      </span>
    </button>`;
    const band = el.querySelector('.band'), fan = el.querySelector('.cutFan');
    const ids = cutInCards(roles, mine ? st.caps : st.ocaps, captured);
    ids.forEach((id, index) => {
      const card = cardCanvas(id, 35, 56);
      const offset = index - (ids.length - 1) / 2;
      card.dataset.id = id;
      card.style.setProperty('--tilt-card', `${offset * 10}deg`);
      card.style.setProperty('--rise-card', `${Math.abs(offset) * 3}px`);
      card.style.setProperty('--lag-card', `${30 + index * 29}ms`);
      fan.append(card);
    });
    const palette = YAKU_COLORS[lead.key] || (tier === 2 ? ['#fff0b7', '#f7b95e', '#fff1d6'] : ['#f6abc0', '#f6cfb3', '#fff0d4']);
    el.style.setProperty('--cut-tint', palette[0]);
    for (const child of interactive) child.inert = true;
    el.onclick = finish;
    el.className = 'on ' + who + (tier ? ' rare' : '') + (tier === 2 ? ' grand' : '');
    band.focus({ preventScroll: true });
    if (!reduceMotion.matches) {
      const canvas = document.createElement('canvas');
      canvas.className = 'cutPetals';
      canvas.setAttribute('aria-hidden', 'true');
      el.append(canvas);
      stopPetals = blowPetals(canvas, band, palette, mine ? [65, 95, 120][tier] : 34, duration, el.querySelector('.cutCopy'));
      if (mine) rollCutTotal(el.querySelector('.cutBank'), scoreBefore, bank);
    }
    if (mine) SE.yaku(tier); else koto(5, 0, .075);
    timer = setTimeout(finish, duration);
  });
}
const yakuThumb = key => `<img class="yakuThumb" src="${yakuArt(key)}" alt="" width="160" height="90" loading="lazy">`;
// 進み具合の札をタップ: 必要な札と、それが今どこにあるか
function yakuSheet(key) {
  const info = YAKU_INFO[key]; if (!info || !st) return;
  const p = HN.progress(st.caps, HN.rulesOf(st)).find(q => q.key === key);
  const where = id => st.caps.includes(id) ? ['got', '取った'] : st.field.includes(id) ? ['field', '場'] : st.hand.includes(id) ? ['hand', '手札'] : st.ocaps.includes(id) ? ['lord', '主が取った'] : st.opp.includes(id) ? ['lordhand', '主の手札'] : ['deck', '山'];
  const ids = info.ids();
  const box = $('ovc'); box.className = 'box yakuBox';
  box.innerHTML = `<div class="guideHeading"><h2>${info.name}</h2><button class="closeX" id="bSheetBack" aria-label="閉じる" title="閉じる">×</button></div>
    <img class="yakuSheetArt" src="art/effects/yaku-${key}.webp" alt="" width="640" height="360">
    <p class="yakuDesc">${info.desc}　<b>${info.pts}</b></p>
    ${p ? `<p class="yakuNow">いま <b>${Math.min(p.have, p.need)}/${p.need}</b>${p.have >= p.need ? ' できている！' : ` あと${p.need - p.have}枚`}</p>` : ''}
    <div class="whereGrid">${ids.map(id => { const [k, label] = where(id); return `<figure class="w-${k}" data-id="${id}"><span></span><figcaption>${label}</figcaption></figure>`; }).join('')}</div>`;
  for (const f of box.querySelectorAll('.whereGrid figure')) { const id = +f.dataset.id, c = cardCanvas(id, 46, 74); f.querySelector('span').replaceWith(c); }
  setOverlay(true);
  $('bSheetBack').onclick = () => setOverlay(false);
  dismissible(() => setOverlay(false));
}
// 遊び方の「役」: 札の絵つきで
function yakuGuideHtml() {
  return `<div class="yakuGuide">${YAKU_ORDER.map(key => {
    const info = YAKU_INFO[key];
    return `<section data-yaku="${key}"><div class="yakuEntry">${yakuThumb(key)}<div><header><b>${info.name}</b><span>${info.pts}</span></header><p>${info.desc}</p></div></div><div class="slot"></div></section>`;
  }).join('')}</div>`;
}
function fillYakuGuide(root) {
  for (const s of root.querySelectorAll('[data-yaku]')) {
    const k = s.dataset.yaku, ids = YAKU_INFO[k].ids();
    s.querySelector('.slot').replaceWith(miniRow(['tane', 'tan', 'kasu'].includes(k) ? ids.slice(0, 6) : ids, 30));
  }
}
function afterPhase(ev = []) {
  if (st.phase === 'result') { showMonthResult(ev); return; }
  if (st.phase === 'play') { render(); if (save.tut === 3) { save.tut = 4; tutor(); } }
}

let overlaySource;
// 閉じられる画面: 周りの暗い所をタップ(または Esc)で閉じる。中身を描き直すと自然に外れる(印は中身の先頭の要素に付ける)
function dismissible(close) {
  const head = $('ovc').firstElementChild; if (!head) return;
  head.__dismiss = close; head.dataset.dismiss = '';
}
$('ov').addEventListener('click', e => {
  if (e.target !== $('ov')) return;
  const close = $('ovc').firstElementChild?.__dismiss;
  if (close) { SE.sel(); close(); }
});
function setOverlay(open) {
  stopAward?.(); stopAward = null;
  const ov = $('ov'), box = $('ovc'), wasOpen = ov.classList.contains('on');
  if (open && !wasOpen) overlaySource = document.activeElement;
  ov.classList.toggle('on', open);
  for (const child of $('app').children) if (child !== ov) child.inert = open;
  if (open) {
    box.scrollTop = 0;
    box.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  } else {
    box.className = 'box';
    overlaySource?.focus({ preventScroll: true });
    overlaySource = null;
  }
}

// ---------- 月の始めに主が顔を見せる ----------
// 肖像・一言・狙う役(札の絵)だけ。文字は1行。どこを押しても始まる。
// 月ごとの主の人物(二つ名)。絵の設定は art/lords/prompts.json
const LORD_TITLE = ['初詣の巫女', '梅見茶屋の看板娘', '花見の宴の舞い手', '夜の歌詠み', '八橋の書き手', '芝居小屋の花形', '山里の猟師の娘', '月見の語り部', '酒蔵の娘', '神鹿の守り人', '雨の宿場の傘屋', '宮中の女王'];
const LORD_SAY = [
  '光る札を三枚。それだけあれば十分です',
  '赤い短冊、ひとつも渡しませんよ',
  '桜の下で一杯。ご一緒にいかが？',
  '生き物の札は、ぜんぶわたしのもの',
  '短冊を五枚。橋を渡るように、こつこつと',
  '猪と鹿と蝶。ひらりと揃えてみせます',
  '力くらべだ！ 猪も鹿も、まとめていただく！',
  '月を見上げて一杯……光もいただきましょう',
  '盃はひとつ。花も月も、わたしが飲み干します',
  '振り向いたときには、もう揃っていますよ',
  '雨の札は、何にでもなる。お気をつけて',
  'よくぞここまで。すべての役で、お相手します',
];
function lordEntrance(month, done) {
  const m = Math.min(11, month), L = LORDS[m], box = $('ovc');
  rememberLord();
  const nn = String(m + 1).padStart(2, '0');
  box.className = 'box lordIntro';
  box.innerHTML = `<figure class="introPortrait"><img src="${lordImg(nn)}" alt="${L.name}" onerror="this.parentElement.classList.add('noimg')"></figure>
    <p class="introMonth">${MONTHS[m].name}${st.cycle ? `・${st.cycle + 1}巡` : ''}</p>
    <p class="introTitle">${LORD_TITLE[m]}</p>
    <h2>${L.name}</h2>
    <p class="introSay">「${LORD_SAY[m]}」</p>
    <section class="introRule"><p class="introRuleHead">主があがれるのは、この役だけ</p><div class="introWants"></div><p class="introRuleNote">先に取ってじゃますれば、主はあがれない</p></section>
    ${L.quirk ? `<p class="introQuirk">${L.quirk.label}</p>` : ''}
    <button class="btn" id="bDuel" type="button">勝負する</button>`;
  const wants = box.querySelector('.introWants');
  const keys = L.yaku.length > 4 ? null : L.yaku;
  if (!keys) { wants.innerHTML = '<p class="introAll"><b>どの役でも</b>あがれる</p>'; box.querySelector('.introRuleHead').textContent = '最後の主は手ごわい'; box.querySelector('.introRuleNote').textContent = 'すべての役が主の狙い'; }
  else for (const k of keys) {
    const info = YAKU_INFO[k], ids = info.ids(), many = ids.length > 3;
    const item = document.createElement('div'); item.className = 'introWant';
    item.append(miniRow(many ? ids.slice(0, 3) : ids, 26));
    item.insertAdjacentHTML('beforeend', `<small>${info.name}${many ? '…' : ''}</small>`);
    wants.append(item);
  }
  let closed = false;
  const go = () => { if (closed) return; closed = true; SE.sel(); setOverlay(false); done?.(); };
  $('bDuel').onclick = go;
  box.querySelector('.introPortrait').onclick = go;
  SE.shun();
  setOverlay(true);
}

// 数字を数え上げる(大きいほど速く、最後に止める)
function countUp(el, to, ms = 700, prefix = '', suffix = '') {
  if (!el) return;
  if (reduceMotion.matches || to <= 0) { el.textContent = prefix + fmt(to) + suffix; return; }
  const start = performance.now(); let lastTick = -1;
  const step = (now) => {
    if (!el.isConnected) return;
    const k = Math.min(1, (now - start) / ms), e = 1 - Math.pow(1 - k, 3);
    el.textContent = prefix + fmt(to * e) + suffix;
    const t = Math.floor(k * 12); if (t !== lastTick) { lastTick = t; SE.tick(t); }
    if (k < 1) requestAnimationFrame(step); else el.textContent = prefix + fmt(to) + suffix;
  };
  requestAnimationFrame(step);
}

// ---------- 役ができた ----------
function scoreLines(s) {
  return `<div class="scoreLines"><div><span>こいこいの基本倍率</span><b>×${fmt(s.base)}</b></div>
    ${(s.adds || []).map(({ key, name, value }) => `<div class="factor add"><span>${name || CHARMS[key]?.name}</span><b>+${fmt(value)}文</b></div>`).join('')}
    ${s.factors.map(({ key, name, value }) => `<div class="factor"><span>${name || CHARMS[key]?.name}</span><b>×${fmt(value)}</b></div>`).join('')}
    <div><span>役・旬・お守りの点 × 合計倍率${s.extra ? ' ＋ 招き猫' : ''}</span><b>${fmt(s.points)} × ${fmt(s.mult)}${s.extra ? ' + ' + s.extra : ''}</b></div></div>`;
}
function showDecide() {
  const ys = st.lastYaku, score = HN.score(st, ys), next = HN.score(st, ys, true);
  const nowBank = score.bank, tg = HN.target(st), canKoi = st.hand.length > 0, enough = nowBank >= tg;
  $('ovc').className = 'box decideBox';
  const names = ys.slice(0,3).map(y => y.name).join('・');
  $('ovc').innerHTML = `<h2>役ができた！</h2><p class="yakuNames">${names}${ys.length > 3 ? ` <small>ほか${ys.length - 3}役</small>` : ''}</p>
    <div class="sum big"><span id="sumN">${fmt(nowBank)}</span>文 <small>/ 目標 ${fmt(tg)}</small></div>
    <div class="multRow"><span class="scoreMult">×${fmt(score.mult)}</span>${enough ? `<span class="okTag">目標の ${fmt(Math.floor(nowBank / tg))}倍</span>` : `<span class="ngTag">あと ${fmt(tg - nowBank)}文</span>`}</div>
    <div class="decisionActions">
      ${canKoi ? `<button class="btn koi" id="bKoi">こいこい<small>×${fmt(score.mult)} → ×${fmt(next.mult)}</small></button>` : ''}
      <button class="btn" id="bAgari" ${enough || !canKoi ? '' : 'disabled'}>あがる<small>${enough ? `小判 +${fmt(HN.coinReward({ ...st, bank: nowBank }))}` : canKoi ? `目標まで あと${fmt(tg - nowBank)}文` : 'この月は届かない'}</small></button>
    </div>
    ${canKoi ? `<p class="koiNote">主が先に役を作ると <b>0文</b><small>手札　主 ${st.opp.length}枚 · あなた ${st.hand.length}枚</small></p>` : ''}
    <details class="breakdown decideRoles"><summary>できた役と札</summary>
      <div class="yakuList">${ys.map((y) => `<section data-key="${y.key}"><div class="yakuEntry">${yakuThumb(y.key)}<div><header><b>${y.name}</b><span>${fmt(y.pts)}文</span></header><p>${YAKU_INFO[y.key]?.desc || ''}</p></div></div></section>`).join('')}${st.bonus ? `<section><header><b>旬の札</b><span>${st.bonus}文</span></header></section>` : ''}</div>
    </details>
    <details class="breakdown"><summary>倍率のうちわけ</summary>${scoreLines(score)}</details>`;
  for (const sec of $('ovc').querySelectorAll('.yakuList [data-key]')) sec.append(miniRow(yakuCardsIn(sec.dataset.key, st.caps).slice(0, 10), 26));
  setOverlay(true);
  $('bAgari').onclick = () => { setOverlay(false); const ev = HN.decide(st, false); persist(); afterPhase(ev); };
  if ($('bKoi')) $('bKoi').onclick = async () => { setOverlay(false); HN.decide(st, true); rememberMultiplier(HN.score(st).mult); SE.koi(); banner('こいこい！', `倍率 ×${fmt(HN.score(st).mult)}`); persist(); render(); await oppTurn(); };
}

// ---------- 月の終わり ----------
function showMonthResult(ev = []) {
  const won = st.won, M = MONTHS[st.month], L = LORDS[st.month], tg = HN.target(st);
  if (st.recordedDeal !== st.deals) {
    st.recordedDeal = st.deals;
    if (st.finalScore) rememberMultiplier(st.finalScore.mult);
    save.bestScore = Math.max(save.bestScore || 0, st.bank);
    if (won && st.koi) save.koiWins = (save.koiWins || 0) + 1;
    persist();
  }
  const times = won ? st.bank / tg : 0;
  const surge = times >= 10, wish = won ? HN.moonWish(st) : null;
  const record = won && (st.finalScore?.mult || 1) > (save.bestShown || 1);
  if (won) {
    if (surge) SE.big(); else SE.win();
    banner(`${M.name} 勝ち`, `${fmt(st.bank)}文 / 目標 ${fmt(tg)}`);
  }
  else { SE.lose(); banner(st.lost === 'lord' ? `${L.name}の勝ち` : '届かなかった', st.lost === 'lord' ? (st.oyaku || []).map((y) => y.name).join('・') : `${st.bank}文 / 目標 ${tg}`); }
  setTimeout(() => {
    const earn = won ? HN.coinReward(st) : 0, adKey = `${st.cycle || 0}-${st.month}`;
    if (!st.tracked) {
      st.tracked = 1;
      track('month_end', { diff: diffKey(st), month: st.month + 1, cycle: st.cycle || 0, result: won ? 'win' : st.lost === 'lord' ? 'lord' : 'short', koi: st.koi ? 1 : 0 });
      // どこまで届いたか(はじめて勝った月・巡)と、1巡目のどの月で負けるか
      const cyc = st.cycle || 0;
      if (won && cyc === 0) trackOnce('best_m' + pad2(st.month + 1));
      if (won && cyc > 0 && cyc < 10 && st.month === 11) trackOnce('best_c' + (cyc + 1));
      if (!won && cyc === 0) track('lose_m' + pad2(st.month + 1), { why: st.lost === 'lord' ? 'lord' : 'short' });
      if (adsOn() && earn > 0 && st.adDouble !== adKey) track('rwd_offer_coin_double');
      if (!won && adsOn() && retryAdsLeft() > 0) track('rwd_offer_month_retry');
    }
    let h;
    if (won) {
      if (record) save.bestShown = st.finalScore.mult;
      persist();
      const factors = (st.finalScore?.factors || []).filter(({ key }) => Object.hasOwn(CHARMS, key));
      h = `<h2>${M.name} 勝ち！</h2><div class="sum big"><span id="sumN">0</span>文 <small>/ 目標 ${fmt(tg)}</small></div>
        <div class="multRow">${st.finalScore ? `<span class="scoreMult">×${fmt(st.finalScore.mult)}</span>` : ''}${times >= 2 ? `<span class="okTag">目標の ${fmt(Math.floor(times))}倍！</span>` : ''}${record ? '<span class="newTag">最高倍率！</span>' : ''}</div>
        ${factors.length >= 2 ? `<div class="earnedFactors" aria-label="発動したお守り">${factors.slice(0,3).map(({ key, value }) =>
          `<span title="${CHARMS[key].name}"><span class="srOnly">${CHARMS[key].name}</span>${charmArt(key)}×${fmt(value)}</span>`).join('')}</div>` : ''}
        <div class="coinGain"><span>小判</span><b id="coinN">+0</b></div>
        ${adsOn() && earn > 0 && st.adDouble !== adKey ? `<button class="btn2" id="bAdCoin">動画を見て 小判 +${fmt(earn)}</button>` : ''}
        ${wish?.done ? `<div class="wishClear"><span>お題達成 · ${wish.label}</span><b>${uiIcon('coin')}+${wish.coins}</b></div>` : ''}
        <button class="btn gold" id="bGo">${st.month >= 11 ? '十二月を越える' : '茶屋へ'}</button>${st.finalScore ? `<details class="breakdown"><summary>点のうちわけ</summary>${scoreLines(st.finalScore)}</details>` : ''}`;
    } else {
      const cost = HN.lanternCost(st), left = st.lanterns - cost;
      const why = st.lost === 'lord' ? `${L.name}が「${(st.oyaku || []).map((y) => y.name).join('・')}」を作った${st.koi ? '(こいこいの途中)' : ''}` : `目標 ${tg}文に ${tg - st.bank}文 足りなかった`;
      h = `<h2>${st.lost === 'lord' ? '主に先を越された' : '届かなかった'}</h2><p>${why}</p>${st.lost === 'lord' ? `<div class="cards" id="oy"></div>` : ''}
        <div class="lan" id="lanRow"></div>
        ${cost === 0 ? '<p class="lanNote">身代わり人形が提灯を守った</p>' : cost > 1 ? '<p class="lanNote">博打の夜: 提灯を2つ失う</p>' : ''}
        ${adsOn() && retryAdsLeft() > 0 ? `<button class="btn gold" id="bAdRetry">動画を見て やり直す<small>提灯は減らない · 今日あと${retryAdsLeft()}回</small></button>` : ''}
        <button class="btn${adsOn() && retryAdsLeft() > 0 ? '2' : ''}" id="bGo">${left > 0 ? (cost === 0 ? 'もう一度 挑む' : cost > 1 ? '提灯を2つ使って やり直す' : '提灯をひとつ使って やり直す') : '旅のおわり'}</button>`;
    }
    // 主の肖像(まだ絵の無い月は出さない)
    const portrait = `<figure class="lordPortrait${won ? ' beaten' : ' winner'}"><img src="${lordImg(String(st.month + 1).padStart(2, '0'))}" alt="${L.name}" onerror="this.parentElement.remove()"><figcaption>${L.name}</figcaption></figure>`;
    h = portrait + h + collectionProgress();
    $('ovc').className = 'box resultBox' + (won ? ' won' : '') + (surge ? ' surge' : '');
    $('ovc').innerHTML = h; setOverlay(true);
    if (won) {
      if (surge || record || wish?.done) {
        awardPetals($('sumN').parentElement, surge ? 104 : record ? 74 : 48,
          surge ? ['#fff0b7', '#f7b951', '#ffe1b5'] : ['#fff1d6', '#f5b8c7', '#efd097']);
      }
      const coin = $('coinN');
      countUp($('sumN'), st.bank, surge ? 700 : 480);
      setTimeout(() => {
        if (!coin.isConnected) return;
        countUp(coin, earn, 340, '+');
        SE.coin();
      }, 110);
    }
    if ($('oy')) {
      const visible = st.ocaps.filter(id => CARDS[id].tag || ['tane', 'tan'].includes(CARDS[id].k));
      for (const id of visible.slice(0, 12)) {
        const item = document.createElement('div');
        item.className = 'card';
        item.appendChild(cardCanvas(id, 30, 48));
        $('oy').appendChild(item);
      }
    }
    if ($('lanRow')) for (let k = 0; k < Math.max(HN.diffOf(st).lanterns, st.lanterns); k++) $('lanRow').appendChild(iconCanvas(26, 26, (c) => lantern(c, 13, 13, 24, k < st.lanterns - HN.lanternCost(st))));
    if ($('bAdCoin')) $('bAdCoin').onclick = e => {
      const b = e.currentTarget; b.disabled = true; b.textContent = '動画を読み込み中…';
      watchAd('coin_double', ok => {
        if (!ok || !st || st.adDouble === adKey) { b.disabled = false; b.textContent = '今は動画がありません'; return; }
        st.adDouble = adKey; st.coins += earn; persist(); SE.coin(); track('rwd_get_coin_double');
        b.remove(); const coin = $('coinN'); if (coin) coin.textContent = '+' + fmt(earn * 2);
      });
    };
    if ($('bAdRetry')) $('bAdRetry').onclick = e => {
      const b = e.currentTarget; b.disabled = true; b.firstChild.textContent = '動画を読み込み中…';
      watchAd('month_retry', ok => {
        if (!ok || !st || st.phase !== 'result') { b.disabled = false; b.firstChild.textContent = '今は動画がありません'; return; }
        useRetryAd(); st.lanterns++; setOverlay(false); track('rwd_get_month_retry');
        HN.afterMonth(st); delete st.tracked; sel = -1; render(); banner(MONTHS[st.month].name, 'もう一度'); persist();
      });
    };
    $('bGo').onclick = () => {
      setOverlay(false);
      applyCollectionRewards();
      const r = HN.afterMonth(st);
      if (r === 'retry') delete st.tracked;
      if (r === 'shop') { SE.coin(); maybeInterstitial(showShop); }
      else if (r === 'retry') { sel = -1; render(); banner(MONTHS[st.month].name, 'もう一度'); persist(); }
      else if (r === 'clear') { if (!st.cycle && !save.endingSeen) showEnding(showCycleClear); else showCycleClear(); }
      else endRun(false);
    };
  }, 300);
}

// ---------- 茶屋 ----------
// 絵のあるお守り(art/effects/cutouts/<key>.webp)。無い物は系統の色の守り袋を描く
const ART_KEYS = new Set(HN.CHARM_ORDER);
const charmArt = (key, resting = false) => ART_KEYS.has(key)
  ? `<img class="charmArt" src="art/effects/${resting ? 'resting' : 'cutouts'}/${key}.webp" alt="" width="224" height="224" loading="lazy">`
  : `<img class="charmArt" src="${omamoriURL(key)}" alt="" width="224" height="224">`;
// 系統の色
const FAM_COL = { hikari: '#c79a2e', tan: '#b8352f', tane: '#4f7a3a', kasu: '#8a6a3a', cup: '#9a3a5a', koi: '#33589a', season: '#d0607e', shun: '#d9803e', dual: '#5a4a9a',
  coin: '#c08a14', lantern: '#c4442a', field: '#3f7a68', lord: '#3b3a4c', tempo: '#2a7896', collect: '#6a4a8a', month: '#7a5a3a', yaku: '#a0522d', take: '#56687a' };
const omamoriCache = {};
function omamoriURL(key) {
  if (omamoriCache[key]) return omamoriCache[key];
  const C = CHARMS[key], col = FAM_COL[C?.fam] || '#66523e', rar = C?.rar || 1;
  const cv = document.createElement('canvas'); cv.width = cv.height = 224;
  const c = cv.getContext('2d');
  c.translate(112, 118);
  // ★3・★4は後光
  if (rar >= 3) {
    const g = c.createRadialGradient(0, 0, 20, 0, 0, 108); g.addColorStop(0, '#fff3c4'); g.addColorStop(.55, '#f6c95a88'); g.addColorStop(1, '#f6c95a00');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 108, 0, 7); c.fill();
    c.strokeStyle = '#ffe29a99'; c.lineWidth = 3;
    for (let a = 0; a < 16; a++) { const t = a * Math.PI / 8; c.beginPath(); c.moveTo(Math.cos(t) * 70, Math.sin(t) * 70); c.lineTo(Math.cos(t) * 104, Math.sin(t) * 104); c.stroke(); }
  }
  // 影
  c.fillStyle = '#00000033'; c.beginPath(); c.ellipse(4, 88, 56, 9, 0, 0, 7); c.fill();
  // 袋
  const bag = () => { c.beginPath(); c.moveTo(-50, -54); c.quadraticCurveTo(-50, -70, -34, -72); c.lineTo(34, -72); c.quadraticCurveTo(50, -70, 50, -54); c.lineTo(52, 72); c.quadraticCurveTo(52, 84, 40, 84); c.lineTo(-40, 84); c.quadraticCurveTo(-52, 84, -52, 72); c.closePath(); };
  const body = c.createLinearGradient(-52, 0, 52, 0); body.addColorStop(0, col); body.addColorStop(.5, shade(col, 28)); body.addColorStop(1, shade(col, -22));
  bag(); c.fillStyle = body; c.fill();
  // 錦の模様
  c.save(); bag(); c.clip(); c.strokeStyle = '#ffffff22'; c.lineWidth = 2;
  for (let y = -80; y < 90; y += 14) for (let x = -60; x < 60; x += 14) { c.beginPath(); c.moveTo(x, y + 7); c.lineTo(x + 7, y); c.lineTo(x + 14, y + 7); c.lineTo(x + 7, y + 14); c.closePath(); c.stroke(); }
  c.restore();
  bag(); c.strokeStyle = rar >= 2 ? '#f3d27a' : '#e9d9b8'; c.lineWidth = rar >= 2 ? 6 : 4; c.stroke();
  // 口の結び紐
  c.strokeStyle = rar >= 3 ? '#ffd65a' : '#f4ead2'; c.lineWidth = 6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-34, -66); c.quadraticCurveTo(0, -56, 34, -66); c.stroke();
  c.beginPath(); c.ellipse(-14, -86, 13, 9, -.5, 0, 7); c.stroke(); c.beginPath(); c.ellipse(14, -86, 13, 9, .5, 0, 7); c.stroke();
  c.fillStyle = rar >= 3 ? '#ffd65a' : '#f4ead2'; c.beginPath(); c.arc(0, -78, 7, 0, 7); c.fill();
  // 名札と印の字
  c.fillStyle = '#fbf3df'; c.strokeStyle = rar >= 3 ? '#c9952a' : '#8a6a4a'; c.lineWidth = 3;
  c.beginPath(); c.roundRect(-30, -40, 60, 96, 6); c.fill(); c.stroke();
  c.fillStyle = '#2a1712'; c.font = '900 50px "Zen Old Mincho", serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(C?.seal || C?.name?.[0] || '守', 0, -4);
  c.fillStyle = col; c.beginPath(); c.arc(0, 38, 7, 0, 7); c.fill();
  return (omamoriCache[key] = cv.toDataURL('image/png'));
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, v + amt));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function charmDisplay(root, key) {
  root.querySelector('.charmArt').addEventListener('error', event => {
    const fallback = iconCanvas(96, 96, c => charmIcon(c, key, 96));
    fallback.className = 'charmArt';
    fallback.setAttribute('aria-hidden', 'true');
    event.currentTarget.replaceWith(fallback);
  }, { once: true });
}
const DISPLAY_RESTS = new Set([
  'beasts', 'brocade', 'calendar', 'crane', 'festival', 'fireworks', 'hanabusa',
  'ink', 'koi', 'lastleaf', 'leafstorm', 'mirror', 'ougi', 'phoenix', 'sode', 'starlight',
]);
// 見た目の下端ではなく、脚や持ち手が台に着く位置で揃える。
const DISPLAY_FITS = {
  amagoi: { foot: .67, contact: .47, scale: 1.19, shadow: .68 },
  beasts: { scale: .92, shadow: .42 },
  bouquet: { contact: .47, scale: .95 },
  calendar: { foot: .831, shadow: .66 },
  crane: { contact: .47, tilt: 4, shadow: .25 },
  festival: { foot: .908, contact: .41, scale: .88, tilt: -3 },
  fireworks: { scale: .92, shadow: .39 },
  hanabusa: { foot: .916, contact: .59, scale: .9, tilt: -3 },
  ink: { foot: .943, contact: .37, shadow: .25, scale: 1.05 },
  kasu: { scale: .94, shadow: .47 },
  koi: { tilt: 3, shadow: .32 },
  lastleaf: { contact: .42, tilt: -4, shadow: .27 },
  leafstorm: { foot: .915, contact: .42, scale: .94, tilt: -3 },
  maneki: { scale: .89, shadow: .55 },
  mirror: { contact: .46, shadow: .41 },
  mooncup: { foot: .777, contact: .55, scale: .92, shadow: .45 },
  ougi: { foot: .807, contact: .58, shadow: .30 },
  phoenix: { contact: .47, scale: .92, tilt: 2, shadow: .45 },
  sakazuki: { foot: .735, contact: .45, scale: .94, shadow: .44 },
  seedbox: { scale: .92, shadow: .48 },
  shun: { scale: .94, shadow: .48 },
  sode: { contact: .51, shadow: .44 },
  starlight: { contact: .54, tilt: -3, shadow: .49 },
  tanzaku: { foot: .898, contact: .45, scale: .94, shadow: .57 },
  thunder: { foot: .65, contact: .50, scale: 1.19, shadow: .68 },
};
function charmShowcase(key, showCharm = true) {
  const resting = key === 'amagoi' || key === 'thunder';
  const rest = DISPLAY_RESTS.has(key) ? 'cradle' : 'tray';
  const { foot = .95, contact = .5, tilt = 0, scale = 1, shadow = .38 } = DISPLAY_FITS[key] || {};
  return `<span class="charmShowcase" data-rest="${rest}"
    style="--display-foot:${foot};--display-contact:${contact};--display-tilt:${tilt}deg;--display-scale:${scale};--display-shadow:${shadow}">
    <img class="charmSupport" src="art/room/tea-${rest}-r${rarOf(key)}.webp" width="352" height="132" alt="">
    ${showCharm ? charmArt(key, resting) : ''}
  </span>`;
}
function shelfCharm(key) {
  const charm = CHARMS[key], level = HN.lvOf(st, key), price = HN.priceOf(st, key);
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'teaTile';
  tile.dataset.charm = key;
  const grow = growState(key, level), owned = level > 0;
  tile.dataset.affordable = price == null || st.coins >= price;
  if (owned && grow !== 'grow') tile.dataset.done = grow;
  tile.setAttribute('aria-haspopup', 'dialog');
  tile.setAttribute('aria-label', [charm.name, owned && grow === 'once' ? '持っている、育たない' : owned && grow === 'max' ? `Lv${level}、最大` : level && `Lv${level}`,
    price == null ? '' : `小判 ${fmt(price)}枚`, price != null && st.coins < price && `あと${fmt(price - st.coins)}枚で買える`].filter(Boolean).join('、'));
  tile.title = charm.name;
  const full = !owned && price != null && st.charms.length >= HN.charmLimit(st);
  const short = price != null && st.coins < price ? price - st.coins : 0;
  if (full) tile.dataset.affordable = 'false';
  tile.innerHTML = `${charmShowcase(key)}<span class="rarBadge r${charm.rar || 1}">${rarName(key)}</span>${famCrest(charm.fam, 'famCrest tileCrest')}
    <span class="teaPrice">${owned && grow === 'once' ? '<b>所持</b>' : owned && grow === 'max' ? `<small>Lv${level}</small><b>最大</b>`
      : `${level ? `<small>Lv${level}</small>` : ''}${uiIcon('coin')}<b>${fmt(price)}</b>`}</span>
    ${full ? '<span class="teaShort">上限</span>' : short ? `<span class="teaShort">あと${fmt(short)}</span>` : ''}`;
  charmDisplay(tile, key);
  return tile;
}
function showShop() {
  persist();
  const box = $('ovc');
  box.className = 'box shopBox';
  box.innerHTML = `<header class="teaWelcome">
      <div><h2>花守の茶屋</h2></div>
      <button class="teaHelpBtn" id="bTeaHelp" type="button" aria-label="お守りの見かた" title="お守りの見かた">?</button>
    </header>
    <div class="teaLedger">
      <span>${st.cycle ? `${st.cycle + 1}巡目` : '次の対局'} <strong class="monthName">${MONTHS[st.month].name}</strong> <b>${fmt(HN.target(st))}文</b></span>
      <div class="purse"><span id="purseCoin"></span><span id="purseLan"></span></div>
    </div>
    ${windOf(st) ? `<div class="windStrip">${windArt(st.event)}<b>${windOf(st).name}</b><span>${windOf(st).text}</span></div>` : ''}
    <div class="teaCounter">
      <div class="teaCounterHead">
        <div class="teaTabs" role="group" aria-label="棚の切り替え">
          <button id="teaOffersTab" type="button" aria-pressed="true">棚</button>
          <button id="teaOwnedTab" type="button" aria-pressed="false">${uiIcon('pouch')}<span class="srOnly">旅のお守り</span><span id="ownedCount"></span></button>
        </div>
        <button class="teaTool teaIconTool" id="bReroll" type="button" aria-label="品替え" title="品替え">${uiIcon('refresh')}<small></small></button>
        <div class="teaPages" id="teaPages" hidden>
          <button id="teaPrev" type="button" aria-label="前のページ">‹</button><span id="teaPage"></span><button id="teaAfter" type="button" aria-label="次のページ">›</button>
        </div>
      </div>
      <div class="teaFilter" id="teaFilter" role="group" aria-label="お守りの種類で絞る" hidden></div>
      <div class="teaShelf" id="shopL" aria-label="棚のお守り"></div>
      <div class="teaShelf" id="owned" aria-label="旅のお守り" hidden></div>
    </div>
    <div class="teaAside"><p id="shopNotice" role="status"></p>
      <button class="teaTool teaIconTool" id="bLan" type="button" title="提灯を足す">${uiIcon('lantern')}<small></small></button>
    </div>
    <div class="shopFoot"><button class="teaJourney" id="bNext" type="button">旅を続ける <span>${LORDS[st.month].name}</span>${uiIcon('arrow')}</button></div>
    <dialog class="teaDetail" id="charmDetail" aria-labelledby="charmName"></dialog>
    <dialog class="teaDetail teaHelp" id="teaHelp" aria-label="お守りの見かた"><button class="teaClose" type="button" aria-label="閉じる">×</button><article class="teaSheet"><h2>お守りの見かた</h2>${charmLegendHtml()}</article></dialog>`;
  const help = $('teaHelp');
  $('bTeaHelp').onclick = () => { SE.sel(); help.showModal(); };
  help.querySelector('.teaClose').onclick = () => help.close();
  help.addEventListener('click', e => { if (e.target === help) help.close(); });

  const detail = $('charmDetail'), shelf = $('shopL'), owned = $('owned'), notice = $('shopNotice');
  let opener, returnShelf, showingOwned = false, page = 0, kindFilter = 'all';
  const pageSize = 4;
  const openTile = key => {
    const tile = shelfCharm(key);
    tile.onclick = () => { opener = tile; returnShelf = tile.parentElement; inspect(key); };
    return tile;
  };
  function refreshStock() {
    $('purseCoin').innerHTML = uiIcon('coin') + fmt(st.coins);
    $('purseCoin').title = `小判 ${fmt(st.coins)}枚`;
    $('purseLan').innerHTML = lanternIcon() + fmt(st.lanterns);
    $('purseLan').title = `提灯 ${fmt(st.lanterns)}個`;

    const stock = st.shop.filter(key => Object.hasOwn(CHARMS, key)), soldOut = HN.soldOut(st);
    if (soldOut && st.charms.length) showingOwned = true;
    if (!soldOut) {
    shelf.classList.toggle('teaShelfWide', stock.length > P.shopSize);
      shelf.replaceChildren(...stock.map(key => {
        if (!HN.has(st, key)) return openTile(key);
        const space = document.createElement('span');
        space.className = 'teaTile teaVacancy';
        space.setAttribute('aria-hidden', 'true');
        space.innerHTML = charmShowcase(key, false);
        return space;
      }));
    } else shelf.innerHTML = '<p class="teaEmpty">本日の棚は品切れです。手持ちのお守りを育てられます。</p>';
    const allKeys = st.charms.filter(key => Object.hasOwn(CHARMS, key));
    const kinds = Object.keys(CHARM_KIND).filter(k => allKeys.some(key => CHARMS[key].kind === k));
    if (kindFilter !== 'all' && !kinds.includes(kindFilter)) kindFilter = 'all';
    const keys = allKeys.filter(key => kindFilter === 'all' || CHARMS[key].kind === kindFilter);
    const filterBox = $('teaFilter');
    filterBox.hidden = !showingOwned || kinds.length < 2;
    filterBox.innerHTML = ['all', ...kinds].map(k => `<button type="button" data-kind="${k}" aria-pressed="${kindFilter === k}">${k === 'all' ? 'すべて' : kindIcon(k) + CHARM_KIND[k]}<small>${fmt(k === 'all' ? allKeys.length : allKeys.filter(key => CHARMS[key].kind === k).length)}</small></button>`).join('');
    filterBox.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { kindFilter = b.dataset.kind; page = 0; refreshStock(); });
    const pages = Math.max(1, Math.ceil(keys.length / pageSize));
    page = Math.min(page, pages - 1);
    $('ownedCount').textContent = fmt(allKeys.length);
    $('teaOffersTab').setAttribute('aria-pressed', !showingOwned);
    $('teaOwnedTab').setAttribute('aria-pressed', showingOwned);
    $('teaOwnedTab').hidden = !allKeys.length;
    $('teaOffersTab').disabled = soldOut;
    $('teaOffersTab').textContent = soldOut ? '品切れ' : '棚';
    owned.replaceChildren(...keys.slice(page * pageSize, (page + 1) * pageSize).map(openTile));
    owned.hidden = !showingOwned;
    shelf.hidden = showingOwned;
    $('bReroll').hidden = showingOwned || soldOut;
    const rp = HN.rerollPrice(st);
    $('bReroll').disabled = st.coins < rp || soldOut;
    $('bReroll').querySelector('small').innerHTML = rp ? uiIcon('coin') + rp : '無料';
    $('bReroll').setAttribute('aria-label', rp ? `品替え、小判${rp}枚` : '品替え、無料');
    $('teaPages').hidden = !showingOwned || pages <= 1;
    $('teaPage').textContent = `${page + 1}/${pages}`;
    $('teaPrev').disabled = page === 0;
    $('teaAfter').disabled = page === pages - 1;
    const lampPrice = HN.lanternPrice(st), lampButton = $('bLan');
    lampButton.disabled = st.coins < lampPrice;
    lampButton.querySelector('small').innerHTML = uiIcon('coin') + fmt(lampPrice);
    lampButton.setAttribute('aria-label', `提灯を足す、小判 ${fmt(lampPrice)}枚`);
  }

  function inspect(key) {
    const charm = CHARMS[key], level = HN.lvOf(st, key), price = HN.priceOf(st, key);
    const affordable = price != null && st.coins >= price, grow = growState(key, level);
    const lvTag = grow === 'once' ? ' · <b class="growTag">育たない</b>' : grow === 'max' && level ? ` · Lv${level} <b class="growTag">最大</b>` : level ? ` · Lv${level}` : '';
    detail.innerHTML = `<button class="teaClose" type="button" aria-label="棚へ戻る" autofocus>×</button><article class="teaSheet">
      <div class="teaPortrait">${charmShowcase(key)}</div>
      <div class="teaSheetCopy">
        <span class="teaTileKind"><i class="rarBadge r${charm.rar || 1}">${rarName(key)}</i> ${HN.RARITY[rarOf(key)]} · ${kindIcon(charm.kind)}${CHARM_KIND[charm.kind]}${lvTag}</span>
        ${charm.fam ? `<span class="famLine">${famCrest(charm.fam)}<b>${FAM_NAME[charm.fam] || ''}の系統</b><small>持っていると、同じ系統が茶屋に出やすい</small></span>` : ''}
        <h2 id="charmName">${charm.name}</h2>
        <dl class="teaEffect">
          <div><dt>${level > 1 ? 'Lv1の効き目' : '効き目'}</dt><dd>${charm.text}</dd></div>
          ${grow === 'once' ? '<div><dt>育てると</dt><dd>育たないお守り。1つで効き目がそろう</dd></div>'
            : grow === 'max' ? `<div><dt>育てると</dt><dd>Lv${level}で最大まで育った</dd></div>`
            : charm.up ? `<div><dt>${level ? `Lv${level} → Lv${level + 1}` : '育てると'}</dt><dd>${charm.up}</dd></div>` : ''}
        </dl>
        <div class="teaCost"><span>${price == null ? (grow === 'once' ? '旅に迎え済み' : `Lv${level} 最大`) : `小判 <b>${fmt(price)}</b>`}</span><span>${price != null && !affordable ? `あと ${fmt(price - st.coins)}枚` : `手持ち ${fmt(st.coins)}枚`}</span></div>
        ${price == null ? '' : !level && st.charms.length >= HN.charmLimit(st) ? `<button class="teaConfirm" type="button" disabled>お守りは${HN.charmLimit(st)}つまで</button>`
          : `<button class="teaConfirm" id="teaBuy" type="button" ${affordable ? '' : 'disabled'}>${level ? 'お守りを育てる' : '旅に迎える'}</button>`}
      </div>
    </article>`;
    charmDisplay(detail, key);
    const close = detail.querySelector('.teaClose');
    close.onclick = () => detail.close();
    if (detail.open) close.focus({ preventScroll: true });
    else { SE.sel(); detail.showModal(); }

    const buy = $('teaBuy');
    if (buy) buy.onclick = () => {
      if (buy.disabled) return;
      buy.disabled = true;
      if (!HN.buy(st, key)) { SE.no(); inspect(key); return; }
      save.collection.charms[key] = true;
      track('charm_buy', { charm: key });
      const newLevel = HN.lvOf(st, key);
      SE.levelUp(newLevel); persist();
      refreshStock();
      detail.close();
      const receipt = newLevel === 1 ? `${charm.name}を迎えました。` : `${charm.name}が Lv${newLevel} に育ちました。`;
      notice.innerHTML = `<i class="teaStamp" aria-hidden="true">${newLevel === 1 ? '迎' : '育'}</i><span>${receipt}</span>`;
    };
  }

  detail.addEventListener('click', e => { if (e.target === detail) detail.close(); });
  detail.addEventListener('close', () => {
    const target = opener?.isConnected ? opener
      : returnShelf?.querySelector(`[data-charm="${opener?.dataset.charm}"]`) || returnShelf?.querySelector('button') || $('bNext');
    target?.focus({ preventScroll: true });
  });
  $('teaOffersTab').onclick = () => { showingOwned = false; refreshStock(); };
  $('teaOwnedTab').onclick = () => { showingOwned = true; refreshStock(); };
  $('teaPrev').onclick = () => {
    page--; refreshStock();
    if ($('teaPrev').disabled) $('teaAfter').focus({ preventScroll: true });
  };
  $('teaAfter').onclick = () => {
    page++; refreshStock();
    if ($('teaAfter').disabled) $('teaPrev').focus({ preventScroll: true });
  };
  $('bReroll').onclick = () => {
    applyCollectionRewards();
    if (!HN.reroll(st)) return;
    SE.coin(); persist(); refreshStock();
    notice.textContent = '棚を入れ替えました。';
    if ($('bReroll').disabled) (shelf.querySelector('button') || $('bNext')).focus({ preventScroll: true });
  };
  $('bLan').onclick = () => {
    if (!HN.buyLantern(st)) return;
    SE.coin(); persist(); refreshStock();
    notice.textContent = '提灯をひとつ足しました。';
    if ($('bLan').disabled) $('bNext').focus({ preventScroll: true });
  };
  $('bNext').onclick = () => {
    setOverlay(false); HN.leaveShop(st); sel = -1; render(); persist();
    lordEntrance(st.month, () => banner(MONTHS[st.month].name, `${LORDS[st.month].name}との勝負`));
  };
  refreshStock();
  setOverlay(true);
}

// ---------- 旅のおわり ----------
function endRun(clear) {
  const reached = (st.cycle || 0) * 12 + (clear ? 12 : st.month);
  const dk = diffKey(st), dName = HN.DIFFS[dk].name;
  const prev = save.bestBy[dk] ?? (dk === 'normal' ? save.best : 0);
  save.bestBy[dk] = Math.max(prev, reached); if (dk === 'normal') save.best = Math.max(save.best, reached);
  save.runs++; const got = Object.keys(save.yaku).length;
  const stOpening = st.opening, wishWins = st.log.wishesWon || 0, stWind = windOf(st);
  track('run_end', { reached, clear: clear ? 1 : 0, diff: dk });
  st = null; persist();
  $('ovc').className = 'box resultBox';
  $('ovc').innerHTML = `<h2>${clear ? '旅をやりきった！' : '旅のおわり'}</h2><div class="sum">${dk !== 'normal' ? `<span class="diffTag diff-${dk}">${dName}</span> ` : ''}通算 ${reached}か月</div>
    <p>${reached > prev ? '最高記録！' : `${dName}の最高 ${prev}か月`}　集めた役 ${got}種類<br>最高倍率 ×${fmt(save.bestMultiplier)}
    ${stOpening ? `<br>${CHARMS[stOpening].name}で出発 · お題達成 ${wishWins}回` : ''}${stWind ? `<br>旅の風「${stWind.name}」` : ''}</p>
    <div class="row"><button class="btn2" id="bHome">タイトル</button><button class="btn" id="bAgain">もう一回</button></div>`;
  setOverlay(true); if (clear) SE.win(); else SE.lose();
  $('bAgain').onclick = () => { startRun(); };
  $('bHome').onclick = showHome;
}
// 一巡目を越えたときだけ、夜明けの一枚絵と余韻(タップで送る。3行)
const ENDING_LINES = [
  '十二の月の主が、夜明けの茶屋に集まってきた。',
  '「よくぞ、すべての月を渡りましたね」 鳳凰の主が盃を差し出す。',
  '桜と紅葉がいっしょに舞う。旅は、まだ続けられる。',
];
function showEnding(done) {
  save.endingSeen = true; persist();
  const box = $('ovc');
  box.className = 'box endingBox';
  box.innerHTML = `<figure class="endingArt"><img src="art/ending/dawn.webp?v=1" alt="夜明けの茶屋の花見" onerror="this.parentElement.classList.add('noimg')"></figure>
    <p class="endingLine" aria-live="polite"></p><p class="endingNext">タップで進む</p>`;
  let i = 0;
  const line = box.querySelector('.endingLine');
  const show = () => { line.classList.remove('on'); void line.offsetWidth; line.textContent = ENDING_LINES[i]; line.classList.add('on'); };
  show(); SE.big(); setOverlay(true);
  box.onclick = () => { i++; if (i < ENDING_LINES.length) { SE.sel(); show(); } else { box.onclick = null; done(); } };
}
function showCycleClear() {
  const cyc = (st.cycle || 0) + 1;
  save.bestCycle = Math.max(save.bestCycle || 0, cyc);
  const dk = diffKey(st); if (cyc === 1) save.clearBy[dk] = (save.clearBy[dk] || 0) + 1; persist();
  $('ovc').className = 'box resultBox won';
  $('ovc').innerHTML = `<h2>十二か月 めぐりきった！</h2><div class="sum big">${dk !== 'normal' ? `<span class="diffTag diff-${dk}">${HN.DIFFS[dk].name}</span> ` : ''}${cyc}巡目 クリア</div>
    <p>お守りと小判を持ったまま、次の巡へ進める。目標は ×${P.cycleGrow}。どこまで倍率を育てられるか。</p>
    <div class="coinGain"><span>最高倍率</span><b>×${fmt(save.bestMultiplier)}</b></div>
    <button class="btn gold" id="bCycle">${cyc + 1}巡目へ(目標 ×${fmt(Math.pow(P.cycleGrow, cyc))})</button>
    <button class="btn2" id="bEnd">ここで旅を終える</button>`;
  setOverlay(true); SE.big(); burstAt($('ovc').querySelector('h2'), '#ffd35a', 40);
  $('bCycle').onclick = () => { setOverlay(false); applyCollectionRewards(); HN.nextCycle(st); showShop(); };
  $('bEnd').onclick = () => { setOverlay(false); endRun(true); };
}
function startRun() {
  track('run_start', { runs: save.runs || 0, diff: save.diff });
  st = HN.newRun(undefined, save.diff);
  st.phase = 'draft';
  sel = -1; busy = false;
  render(); persist(); showOpening();
}
function showOpening() {
  const box = $('ovc');
  box.className = 'box openingBox';
  const wind = windOf(st), need = HN.openingPicks(st) - (st.picks || 0);
  box.innerHTML = `<header class="openingGate"><h2>旅支度</h2>
    ${wind ? `<div class="windCard">${windArt(st.event)}<small>今回の旅の風</small><b>${wind.name}</b><span>${wind.text}</span></div>` : ''}
    <p>${HN.openingPicks(st) > 1 ? `最初のお守りを選ぶ(あと${need}つ)` : '最初のお守りをひとつ選ぶ'}</p></header>
    <div id="openingChoices" class="openingChoices">${HN.openingOffers(st).filter(key => !HN.has(st, key)).map(key => {
      const charm = CHARMS[key];
      return `<button type="button" class="openingChoice" data-opening="${key}">
        ${charmArt(key)}<span><b>${charm.name} <i class="rarBadge r${charm.rar || 1}">${rarName(key)}</i>${famCrest(charm.fam, 'famCrest inlineCrest')}</b><small>${charm.text}</small></span>${uiIcon('arrow')}
      </button>`;
    }).join('')}</div>`;
  for (const choice of box.querySelectorAll('[data-opening]')) {
    const key = choice.dataset.opening;
    charmDisplay(choice, key);
    choice.onclick = () => {
      if (!HN.chooseOpening(st, key)) return;
      SE.levelUp(1);
      if (st.phase === 'draft') { persist(); showOpening(); return; }
      setOverlay(false); render(); persist();
      lordEntrance(0, () => { banner(MONTHS[0].name, `${LORDS[0].name}との勝負`); setTimeout(tutor, 800); });
    };
  }
  setOverlay(true);
}

// ---------- 案内 ----------
const handCv = $('hand');
(function () { const c = handCv.getContext('2d'); c.scale(2, 2); c.lineJoin = 'round'; c.fillStyle = '#fff'; c.strokeStyle = '#1a1410'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(14, 4); c.quadraticCurveTo(18, 2, 19, 6); c.lineTo(20, 20); c.quadraticCurveTo(30, 18, 38, 24); c.quadraticCurveTo(42, 30, 38, 40); c.lineTo(20, 44); c.quadraticCurveTo(12, 38, 8, 28); c.quadraticCurveTo(8, 24, 12, 24); c.lineTo(13, 6); c.closePath(); c.fill(); c.stroke(); })();
let handEl = null;
function pointAt(el) { handEl = el; handCv.classList.toggle('on', !!el); placeHand(); }
function placeHand() { if (!handEl) return; const a = handEl.getBoundingClientRect(), b = $('app').getBoundingClientRect(); handCv.style.left = (a.left - b.left + a.width / 2 - 12) + 'px'; handCv.style.top = (a.top - b.top + a.height / 2 - 4) + 'px'; }
function tutor() {
  if (!st || st.month !== 0) { pointAt(null); return; }
  if (save.tut === 0) { save.tut = 1; }
  if (save.tut === 1) {
    const id = st.hand.find(h => HN.matchesOf(st, h).length);
    const first = id ?? st.hand[0];
    say(id == null ? '' : '金の印が付いた手札は、場の札と合わせられます。', 3.8);
    pointAt(first == null ? null : cardEl(first));
  } else if (save.tut === 2) {
    const match = $('field').querySelector('.pickable');
    const seal = $('bPlayCard');
    say('');
    pointAt(match || (seal.hidden ? null : seal));
  }
  else if (save.tut === 3) { say('主は手札を見せている。赤い印は主に取られる札', 3.6); pointAt($('lord')); setTimeout(() => { if (save.tut === 3) { pointAt(null); } }, 3600); }
  else if (save.tut === 4) { pointAt(null); say(`主は「${LORDS[0].yaku.map((k) => (k === 'sanko' ? '光' : k)).join('')}」の役だけを狙う。先に取ってじゃましよう`, 3.8); save.tut = 5; persist(); }
  else pointAt(null);
  persist();
}

// 遊び方: 初めての人が上から順に読めば遊べる順に並べる。3つ目は絵(data-card の札は描いて差し込む)
const gCards = ids => ids.map(id => `<span class="gCard" data-card="${id}"></span>`).join('');
const PLAY_GUIDE = [
  ['目指すこと', '一月から十二月まで、月ごとに待つ主と勝負します。手札を出し切るまでに「目標の文」に届けば、その月は勝ちです。',
    () => `<img class="gLord" src="art/lords/01.webp?v=4" alt="" width="64" height="64" onerror="this.remove()"><span class="gChip">目標 <b>2文</b></span><span class="gArrow">→</span><span class="gChip ok">勝ち</span>`],
  ['札の取り方', '手札を1枚出し、同じ月の場札があれば2枚とも取ります。合う札がなければ、出した札は場に残ります。続けて山札が1枚めくられ、同じように合わせます。金色に光る手札は場札と合わせられるので、選んでから金の縁が付いた場札を押してください。札の月は「札一覧」で確かめられます。',
    () => `<figure><span class="gTag">手札</span>${gCards([4])}</figure><span class="gArrow">＋</span><figure><span class="gTag">場札</span>${gCards([6])}</figure><span class="gArrow">→</span><span class="gChip">梅どうしで<br>2枚とも取る</span>`],
  ['役で文を稼ぐ', '取った札で役がそろうと文が入り、役の一覧は「役」の項目に絵つきで並んでいます。その月の花の札（旬の札）は取るだけで1枚1文です。',
    () => `${gCards([1, 5, 9])}<span class="gArrow">→</span><span class="gChip">赤短<br><b>5文</b></span>`],
  ['あがる・こいこい', '役ができたら、あがるか、こいこいかを選びます。「あがる」は今の文で月を終え、「こいこい」は倍率を1上げて次の役を狙います。こいこいのあと、次の役ができないまま手札がなくなると0文です。目標に届いていないときは、こいこいしか選べません。',
    () => `<span class="gBtn">あがる<small>今の文で終える</small></span><span class="gBtn koi">こいこい<small>×1 → ×2</small></span>`],
  ['主のじゃまをする', '主は手札を見せていて、好きな役だけを狙います。狙う役と進み具合は上段に出ます。主がその役を作ると、その月は負けです。赤い印の場札は主が取れる札なので、先に取ってじゃましましょう。',
    () => `<img class="gLord" src="art/lords/02.webp?v=4" alt="" width="64" height="64" onerror="this.remove()"><span class="gChip">鶯の主の狙い<br><b>赤短</b></span><span class="gArrow">→</span>${gCards([1])}<span class="gChip">先に取る</span>`],
  ['文の計算', '最後の文は「役の文＋旬の札の文」に倍率を掛けたものです。倍率は1から始まり、こいこいのたびに上がります。お守りはこの文と倍率の両方を増やします。',
    () => `<span class="gFormula">( 役 <b>5</b> ＋ 旬 <b>2</b> ) × 倍率 <b>3</b> ＝ <b class="big">21文</b></span>`],
  ['勝ち・負け', '勝つと小判がもらえ、目標を大きく超えたときや月のお題を果たしたときは多くなります。負けたら提灯を1つ使って、同じ月をやり直します。提灯がなくなると旅は終わりです。',
    () => `<span class="gChip ok">勝ち ${uiIcon('coin')}小判</span><span class="gChip ng">負け ${lanternIcon()}−1</span>`],
  ['茶屋でお守りを買う', '勝つたびに茶屋へ寄り、小判でお守りや提灯を買えます。同じお守りを重ねて買うと効き目が伸びます。お守りは101種あり、星の数とお盆の色で珍しさが分かります。旅の初めには最初のお守りを1つ選べます。',
    () => ['maneki', 'starlight'].map(key => `<figure><span class="gShow">${charmShowcase(key)}</span><span class="gTag"><i class="rarBadge r${rarOf(key)}">${rarName(key)}</i> ${CHARMS[key].name}</span></figure>`).join('')],
  ['お守りの見かた', '茶屋の右上の「?」でも、同じ見かたを確かめられます。', () => charmLegendHtml()],
  ['旅の風', '旅ごとに16種の風のうち1つが吹き、決まりが少し変わります。今の風は月の名前の下と茶屋に出ます。',
    () => `${windArt('mangetsu')}<span class="gChip">満月の宵<br><small>光札の入った役があれば ×3</small></span>`],
  ['十二か月のあと', '十二月を越えると、お守りと小判を持ったまま次の巡へ進めます。目標は巡ごとに10倍です。',
    () => `<span class="gChip">十二月</span><span class="gArrow">→</span><span class="gChip">二巡目 一月<br><b>目標 ×10</b></span>`],
];
const playGuideHtml = () => `<div class="guideBody playGuide">${PLAY_GUIDE.map(([title, info, art]) =>
  `<article><b>${title}</b><p>${info}</p>${art ? `<div class="gArt">${art()}</div>` : ''}</article>`).join('')}</div>`;
// 手引きの「旅の風」: 16種を絵つきで。今の旅の風には印
const windGuideHtml = () => `<div class="guideBody windGallery">${HN.EVENT_ORDER.map(k => `<article class="windEntry${st?.event === k ? ' now' : ''}">${windArt(k)}<div><b>${HN.EVENTS[k].name}${st?.event === k ? ' <small class="kind">今回の風</small>' : ''}</b><p>${HN.EVENTS[k].text}</p></div></article>`).join('')}</div>`;
function showGuide(back, tab = 'play', filter = 'all') {
  const cards = tab === 'charms' ? HN.CHARM_ORDER.filter(key => filter === 'all' || CHARMS[key].kind === filter).map(key => {
    const charm = CHARMS[key], owned = st?.charms.includes(key);
    return [charm.name + (owned ? '（所持）' : ''), charm.text, [rarName(key) + ' ' + HN.RARITY[rarOf(key)], CHARM_KIND[charm.kind], FAM_NAME[charm.fam] && FAM_NAME[charm.fam] + 'の系統', growNote(key)].filter(Boolean).join(' · '), key];
  }) : PLAY_GUIDE;
  const box = $('ovc');
  box.className = back === showHome ? 'box homeGuide' : 'box';
  box.innerHTML = `<div class="guideDock"><div class="guideHeading"><h2>花札の手引き</h2><button class="closeX" id="bGuideBack" aria-label="閉じる" title="閉じる">×</button></div><div class="guideNav">
    ${[['play','遊び方'],['cards','札一覧'],['yaku','役'],['charms','お守り'],['winds','旅の風']].map(([id, label]) => `<button class="btn2" data-guide="${id}" aria-pressed="${id === tab}">${label}</button>`).join('')}
    </div>${tab === 'charms' ? `<div class="guideFilters">${Object.entries({ all: 'すべて', ...CHARM_KIND }).map(([id, label]) =>
      `<button class="btn2" data-filter="${id}" aria-pressed="${filter === id}">${id === 'all' ? '' : kindIcon(id)}${label}</button>`).join('')}</div>` : ''}</div>
    ${tab === 'cards' ? '<div class="cardGallery" aria-label="月ごとの花札"></div>' : tab === 'yaku' ? yakuGuideHtml() : tab === 'winds' ? windGuideHtml() : tab === 'play' ? playGuideHtml() : `<div class="guideBody">${cards.map(([title, info, kind, key]) => `<article${key ? ' class="charmEntry"' : ''}>${key ? charmArt(key) : ''}<div><b>${title}</b>${kind ? ` <small class="kind">${kind}</small>` : ''}<p>${info}</p></div></article>`).join('')}</div>`}`;
  if (tab === 'yaku') fillYakuGuide(box);
  if (tab === 'play') {
    for (const slot of box.querySelectorAll('.gCard')) { const c = cardCanvas(+slot.dataset.card, 44, 70); c.style.width = '44px'; c.style.height = '70px'; c.setAttribute('aria-hidden', 'true'); slot.append(c); }
  }
  if (tab === 'cards') {
    const gallery = box.querySelector('.cardGallery');
    MONTHS.forEach((month, i) => {
      const group = document.createElement('section');
      group.innerHTML = `<h3><span class="monthBadge"><b>${String(i + 1).padStart(2, '0')}</b><small>月</small></span><span class="flowerName">${month.flower}</span></h3><div></div>`;
      const row = group.lastElementChild;
      for (const card of CARDS.slice(i * 4, i * 4 + 4)) {
        const figure = document.createElement('figure');
        const canvas = cardCanvas(card.id);
        canvas.setAttribute('aria-hidden', 'true');
        const caption = document.createElement('figcaption');
        caption.textContent = cardSubject(card);
        figure.append(canvas, caption);
        row.append(figure);
      }
      gallery.append(group);
    });
  }
  box.querySelectorAll('[data-guide]').forEach(button => button.onclick = () => showGuide(back, button.dataset.guide));
  box.querySelectorAll('[data-filter]').forEach(button => button.onclick = () => showGuide(back, tab, button.dataset.filter));
  $('bGuideBack').onclick = back;
  setOverlay(true);
  dismissible(back);
  box.querySelector('[data-filter][aria-pressed="true"],[data-guide][aria-pressed="true"]')?.focus({ preventScroll: true });
}
function showLicense() {
  const box = $('ovc');
  box.className = 'box';
  box.innerHTML = `<div class="guideHeading"><h2>ライセンス</h2><button class="closeX" id="bLicClose" aria-label="閉じる" title="閉じる">×</button></div><p>Zen Old Mincho(SIL Open Font License 1.1)</p><pre class="licenseText">読み込み中…</pre><button class="btn2" id="bLicBack">もどる</button>`;
  dismissible(showHome);
  $('bLicBack').onclick = showHome;
  $('bLicClose').onclick = showHome;
  fetch('art/fonts/OFL-ZenOldMincho.txt').then(r => r.text()).then(t => { const el = box.querySelector('.licenseText'); if (el) el.textContent = t; })
    .catch(() => { const el = box.querySelector('.licenseText'); if (el) el.textContent = '読み込めませんでした'; });
}
// 同じ開発者のほかのゲーム。タップで App Store のページを開く(アプリは nativeApp.openURL、ブラウザは新しいタブ)
function showOtherApps() {
  const box = $('ovc');
  box.className = 'box';
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  box.innerHTML = `<div class="guideHeading"><h2>ほかのゲーム</h2><button class="closeX" id="bOaClose" aria-label="閉じる" title="閉じる">×</button></div>
    <p>同じ開発者のゲームです。タップすると App Store が開きます。</p>
    ${(window.KD_OTHER_APPS || []).map(a => `<button type="button" class="oa" data-app="${esc(a.slug)}">
      <div class="oa-head"><img src="${a.icon}" alt=""><div><span class="oa-name">${esc(a.name)}</span><span class="oa-genre">${esc(a.genre)}</span></div></div>
      <div class="oa-catch">${esc(a.catch)}</div>
      <div class="oa-body${a.shotShape === 'wide' ? ' wide' : ''}"><div class="oa-points">${a.points.map(t => `<span>・${esc(t)}</span>`).join('')}</div><img class="oa-shot" src="${a.shot}" alt=""></div>
      <div class="oa-go">App Store で見る</div></button>`).join('')}
    <button class="btn2" id="bOaBack">もどる</button>`;
  dismissible(showHome);
  $('bOaBack').onclick = showHome;
  $('bOaClose').onclick = showHome;
  for (const b of box.querySelectorAll('[data-app]')) b.onclick = () => {
    const app = (window.KD_OTHER_APPS || []).find(x => x.slug === b.dataset.app); if (!app) return;
    const url = 'https://apps.apple.com/jp/app/id' + app.id;
    track('other_app_open', { app: app.slug, from: 'title' });
    if (window.nativeApp) window.nativeApp.openURL(url); else window.open(url, '_blank', 'noopener');
  };
}
// 同意の設定が要る地域かどうかは、読み込みのあとでアプリから届く
window.addEventListener('nativeconsent', () => { if ($('ovc').classList.contains('titleBox')) showHome(); });
// ---------- 図鑑と記録 ----------
const LANTERN_COLORS = {
  red: { name: '朱の提灯', fill: '#d8383f', hue: 0 },
  gold: { name: '山吹の提灯', fill: '#df9b33', hue: 42 },
  green: { name: '若竹の提灯', fill: '#559b70', hue: 133 },
  purple: { name: '藤の提灯', fill: '#956cb7', hue: 275 },
};
const COLLECTION_REWARDS = [
  { count: 20, color: 'gold' },
  { count: 45, color: 'green', extraOffer: true },
  { count: 70, color: 'purple' },
];
const COLLECTION_BOOKS = [
  { id: 'cards', name: '札', keys: CARDS.map(c => c.id), found: save.collection.cards },
  { id: 'yaku', name: '役', keys: YAKU_ORDER, found: save.yaku },
  { id: 'lords', name: '主', keys: LORDS.map((_, i) => i), found: save.collection.lords },
  { id: 'charms', name: 'お守り', keys: HN.CHARM_ORDER, found: save.collection.charms },
];
const collectedIn = book => book.keys.filter(key => book.found[key]).length;
const collectedCount = () => COLLECTION_BOOKS.reduce((sum, book) => sum + collectedIn(book), 0);
function unlockedRewards() {
  const count = collectedCount();
  return COLLECTION_REWARDS.filter(reward => count >= reward.count);
}
function lanternColor() {
  const color = save.lanternColor;
  return unlockedRewards().some(reward => reward.color === color) ? color : 'red';
}
function lanternIcon() {
  const { hue } = LANTERN_COLORS[lanternColor()];
  return `<span class="lanternIcon" style="--lantern-hue:${hue}deg">${uiIcon('lantern')}</span>`;
}
function applyCollectionRewards() {
  st.extraShopOffer = unlockedRewards().some(reward => reward.extraOffer);
}
function rememberLord() {
  save.collection.lords[st.month] = true;
  save.bestCycleReached = Math.max(save.bestCycleReached || 0, (st.cycle || 0) + 1);
  persist();
}
function rememberMultiplier(mult) {
  save.bestMultiplier = Math.max(save.bestMultiplier, mult);
}
function collectionProgress() {
  const count = collectedCount();
  const next = COLLECTION_REWARDS.find(reward => reward.count > count);
  const label = next ? `${LANTERN_COLORS[next.color].name}${next.extraOffer ? '・茶屋の棚＋1品' : ''}　あと${next.count - count}で解放` : 'ご褒美をすべて解放';
  const max = next?.count || COLLECTION_REWARDS.at(-1).count;
  return `<div class="collectionProgress"><small>${label}</small><progress max="${max}" value="${Math.min(count, max)}" aria-label="${label}"></progress></div>`;
}
function showCollection(tab = 'cards') {
  const box = $('ovc');
  box.className = 'box homeGuide collectionBox';
  const available = unlockedRewards();
  const cycle = Math.max(save.bestCycleReached || 0, save.bestCycle || 0, Math.ceil(save.best / 12));
  box.innerHTML = `<div class="guideDock">
    <div class="guideHeading"><h2>図鑑</h2><button class="closeX" id="bCollectionBack" aria-label="閉じる" title="閉じる">×</button></div>
    <div class="guideNav" role="group" aria-label="つづりの切り替え">${COLLECTION_BOOKS.map(book =>
      `<button class="btn2" data-book="${book.id}" aria-pressed="${book.id === tab}">${book.name}<small>${collectedIn(book)}/${book.keys.length}</small></button>`).join('')}</div>
    </div>
    <details class="collectionRecords"><summary>記録</summary><dl>
      <div><dt>最高の巡</dt><dd>${fmt(cycle)}巡</dd></div>
      <div><dt>最高の倍率</dt><dd>×${fmt(save.bestMultiplier)}</dd></div>
      <div><dt>一回の最高得点</dt><dd>${fmt(save.bestScore)}文</dd></div>
      <div><dt>こいこいでの勝ち</dt><dd>${fmt(save.koiWins)}回</dd></div>
    </dl></details>
    <details class="collectionRecords"><summary>ご褒美</summary>${collectionProgress()}
      <div class="lanternChoices" role="group" aria-label="提灯の色">${Object.entries(LANTERN_COLORS).map(([key, color]) => {
        const reward = COLLECTION_REWARDS.find(item => item.color === key);
        const locked = reward && !available.includes(reward);
        return `<button class="btn2" data-lantern="${key}" style="--lantern-hue:${color.hue}deg" aria-pressed="${key === lanternColor()}" ${locked ? 'disabled' : ''}>
          ${uiIcon('lantern')}<span>${color.name.replace('の提灯', '')}</span>${locked ? `<small>${reward.count}種</small>` : ''}
        </button>`;
      }).join('')}</div>
      <p>45種類で茶屋の棚＋1品</p>
    </details><div id="collectionPages"></div>`;
  const page = $('collectionPages');
  if (tab === 'cards') {
    page.className = 'cardGallery collectionCards';
    MONTHS.forEach((month, i) => {
      const group = document.createElement('section');
      group.innerHTML = `<h3>${month.name} <span class="flowerName">${month.flower}</span></h3><div></div>`;
      for (const card of CARDS.slice(i * 4, i * 4 + 4)) {
        const item = document.createElement('figure');
        if (save.collection.cards[card.id]) {
          const art = cardCanvas(card.id);
          art.setAttribute('role', 'img');
          art.setAttribute('aria-label', cardSubject(card));
          item.append(art);
        } else item.innerHTML = '<span class="cardShadow" role="img" aria-label="まだ取っていない札"></span>';
        group.lastElementChild.append(item);
      }
      page.append(group);
    });
  } else if (tab === 'lords') {
    page.className = 'collectionLords';
    page.innerHTML = LORDS.map((lord, i) => save.collection.lords[i]
      ? `<figure><img src="art/lords/${String(i + 1).padStart(2, '0')}.webp?v=4" alt="" loading="lazy"><figcaption><small class="lordTitle">${LORD_TITLE[i]}</small><b>${lord.name}</b><p>「${LORD_SAY[i]}」</p><small>${lord.quirk.label}</small></figcaption></figure>`
      : `<figure><span class="lordShadow" aria-hidden="true"></span><figcaption><b>${MONTHS[i].name}</b><p>まだ会っていない</p></figcaption></figure>`).join('');
  } else {
    const book = COLLECTION_BOOKS.find(item => item.id === tab);
    const keys = book.keys.filter(key => book.found[key]);
    page.className = 'collectionItems ' + (tab === 'yaku' ? 'collectionYaku' : 'collectionCharms');
    page.innerHTML = keys.length ? keys.map(key => tab === 'yaku'
      ? `<figure>${yakuThumb(key)}<figcaption>${YAKU_INFO[key].name} <small>${fmt(save.yaku[key])}回</small></figcaption></figure>`
      : `<figure>${charmArt(key)}<figcaption>${CHARMS[key].name}</figcaption></figure>`).join('')
      : `<p>${tab === 'yaku' ? 'まだ役を作っていない' : 'まだお守りを買っていない'}</p>`;
  }
  $('bCollectionBack').onclick = () => { showHome(); $('bCollection').focus(); };
  dismissible(() => $('bCollectionBack').click());
  for (const button of box.querySelectorAll('[data-book]')) button.onclick = () => {
    showCollection(button.dataset.book);
    box.querySelector('[data-book][aria-pressed="true"]').focus({ preventScroll: true });
  };
  for (const button of box.querySelectorAll('[data-lantern]:not(:disabled)')) button.onclick = () => {
    save.lanternColor = button.dataset.lantern;
    persist();
    for (const choice of box.querySelectorAll('[data-lantern]')) choice.setAttribute('aria-pressed', choice === button);
  };
  setOverlay(true);
}

// 難しさの札の下の一言(まだ記録がないとき)
const DIFF_HINT = { normal: '提灯3つ', hard: '目標が月ごとに重い', oni: '提灯2つ・主が手強い' };
function showHome() {
  pointAt(null);
  const box = $('ovc');
  box.className = 'box titleBox';
  box.innerHTML = `<img class="titleArt" src="art/moon-teahouse.webp" alt="満月の下、桜と紅葉に囲まれた茶屋">
    <h2>こいこい道中</h2><p class="titleSub">月ごとの主を訪ね、役をそろえて季節をめぐる花札の旅。</p>
    ${save.best || save.bestMultiplier > 1 ? `<p>最高 ${save.best}か月　最高倍率 ×${fmt(save.bestMultiplier)}</p>` : ''}
    <div class="diffPick" role="radiogroup" aria-label="難しさ">${HN.DIFF_ORDER.map(k => {
      const best = save.bestBy[k] ?? (k === 'normal' ? save.best : 0), clears = save.clearBy[k] || 0;
      return `<button type="button" role="radio" class="diff-${k}" data-diff="${k}" aria-checked="${save.diff === k}">
        <img class="diffEmblem" src="art/diff/${k}.webp" width="40" height="40" alt="" onerror="this.remove()"><b>${HN.DIFFS[k].name}</b><small>${clears ? `踏破 ${clears}回` : best ? `最高 ${best}か月` : DIFF_HINT[k]}</small></button>`;
    }).join('')}</div>
    <button class="btn" id="bStart">旅に出る</button>
    <div class="row"><button class="btn2" id="bCollection">図鑑</button><button class="btn2" id="bTitleGuide">遊び方・お守り</button></div>
    ${collectionProgress()}
    <div class="titleLinks">${window.nativeApp?.consentApplicable ? '<button id="bPrivacySet">プライバシーの設定</button>' : ''}<button id="bPolicy">プライバシーポリシー</button><button id="bLicense">ライセンス</button>${(window.KD_OTHER_APPS || []).length ? '<button id="bOtherApps">ほかのゲーム</button>' : ''}</div>`;
  $('bPrivacySet')?.addEventListener('click', () => window.nativeApp.privacy());
  $('bPolicy').onclick = () => { const url = 'https://eik-awa.github.io/privacy_policy/'; if (window.nativeApp) window.nativeApp.openURL(url); else window.open(url, '_blank', 'noopener'); };
  $('bLicense').onclick = showLicense;
  if ($('bOtherApps')) $('bOtherApps').onclick = showOtherApps;
  for (const b of box.querySelectorAll('[data-diff]')) b.onclick = () => {
    save.diff = b.dataset.diff; persist();
    for (const o of box.querySelectorAll('[data-diff]')) o.setAttribute('aria-checked', o === b);
  };
  $('bStart').onclick = async () => { audio(); if (AC?.state === 'suspended') await AC.resume(); startRun(); };
  $('bCollection').onclick = () => showCollection();
  $('bTitleGuide').onclick = () => showGuide(showHome);
  setOverlay(true);
}

// ---------- 始める ----------
let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  drawBg(dt, now / 1000); drawFx(dt); music();
  if (sayT > 0) { sayT -= dt; if (sayT <= 0) $('say').classList.remove('on'); }
  requestAnimationFrame(loop);
}
function boot() {
  $('lordQuirk').onclick = () => showLordQuirk($('lordQuirkNote').hidden);
  $('bSound').innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8c2 2 2 6 0 8M18.5 5.5c3.5 3.5 3.5 9.5 0 13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  $('bSound').classList.toggle('off', !save.sound);
  $('bSound').setAttribute('aria-pressed', save.sound);
  $('bSound').onclick = () => { save.sound = !save.sound; $('bSound').classList.toggle('off', !save.sound); $('bSound').setAttribute('aria-pressed', save.sound); persist(); };
  $('bHelp').onclick = () => { if (!busy && st?.phase === 'play' && !$('ov').classList.contains('on')) showGuide(() => setOverlay(false)); };
  $('seasonTrail').replaceChildren(...MONTHS.map(() => document.createElement('span')));
  bgResize();
  if (save.run && save.run.hand) {
    st = save.run;
    if (st.phase !== 'draft' && st.phase !== 'shop') rememberLord();
    render();
    if (st.phase === 'draft') showOpening();
    else if (st.phase === 'decide') showDecide();
    else if (st.phase === 'opp') oppTurn();
    else if (st.phase === 'result') showMonthResult();
    else if (st.phase === 'shop') showShop();
  } else {
    render(HN.newRun());
    showHome();
  }
  requestAnimationFrame(loop);
}
window.addEventListener('resize', () => { bgResize(); placeHand(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
window.__hn = { get st() { return st; }, set st(v) { st = v; }, save, render, HN, playCard, showShop, startRun, showDecide, showMonthResult, showCycleClear };
requestAnimationFrame(boot);
