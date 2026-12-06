// 花あわせ十二か月 の自動プレイ。node tools/sim_hana.js
// 遊び方ごとに、何月まで進めるかを見る
const H = require('../Game/game.js');

// 盤面の良さ: できた役の点を大きく、役に近いほど少し
function evalCaps(st, caps, bonus) {
  const ys = H.yakuOf(caps, st.lv); let v = H.sumPts(ys) * 10 + bonus * 10;
  for (const p of H.progress(caps, st.lv)) { if (p.have >= p.need) continue; const k = p.have / p.need; v += k * k * (p.key === 'kasu' || p.key === 'tan' || p.key === 'tane' ? 4 : 9); }
  return v;
}
const PLAY = {
  random(st, r) { return Math.floor(r() * st.hand.length); },
  // 目先: いちばん値打ちの高い札が取れる手
  greedy(st) {
    let best = 0, bv = -1;
    st.hand.forEach((id, i) => { const pv = H.preview(st, i); const v = pv.ev.filter((e) => e.k === 'take').reduce((a, e) => a + [e.id, ...e.take].reduce((b, x) => b + H.KIND_VAL[H.CARDS[x].k], 0), 0); if (v > bv) { bv = v; best = i; } });
    return best;
  },
  // よく考える: めくりまで含めた結果を、役の点と役への近さで比べる。取れない手は、めくりと合わない札を捨てる
  smart(st) {
    let best = 0, bv = -1e9;
    st.hand.forEach((id, i) => {
      const pv = H.preview(st, i); let v = evalCaps(st, pv.caps, 0) + pv.pts * 10;
      // 場に置く札は、価値の低いものほど良い(あとで取り返せる月だとなお良い)
      const laid = pv.ev.find((e) => e.k === 'lay' && e.src === 'hand');
      if (laid) { v -= H.KIND_VAL[H.CARDS[laid.id].k] * 2; if (st.hand.some((h, j) => j !== i && H.CARDS[h].m === H.CARDS[laid.id].m)) v += 6; }
      // 主に取られる札: 結果の場で、主の手札と同じ月の札の値打ち(主の好み込み)
      const field = st.field.filter((f) => !pv.caps.includes(f)); for (const e of pv.ev) if (e.k === 'lay') field.push(e.id);
      let threat = 0; for (const o of st.opp) { let best = 0; for (const f of field) if (H.CARDS[f].m === H.CARDS[o].m) best = Math.max(best, H.lordWant(st, f) + H.lordWant(st, o)); threat = Math.max(threat, best); }
      v -= threat * 1.5;
      if (v > bv) { bv = v; best = i; }
    });
    return best;
  },
};
const KOI = {
  never() { return false; },
  // 目標に届いていなければ続ける、届いたらあがる
  reach(st) { return H.bankNow(st) < H.target(st) && st.hand.length > 0; },
  // よく考える: 目標に届いていても、手札が多く役に近ければこいこい
  smart(st) {
    if (H.bankNow(st) < H.target(st)) return st.hand.length > 0;
    if (st.hand.length < 4) return false;
    // 主が役に近いならあがる
    const oc = H.yakuOf(st.ocaps, []); const op = H.progress(st.ocaps, []).filter((p) => p.have < p.need && p.need - p.have <= 1).length; if (op) return false;
    const near = H.progress(st.caps, st.lv).filter((p) => p.have < p.need && p.need - p.have <= 1).length;
    return near >= 2 && st.hand.length >= 4 && st.mult < 3;
  },
};
// 文や倍率で測れないお守りの目安(1つで何割くらい伸びるか、の対数)
const GUESS = { sode: .35, ougi: .15, hanabusa: .12, amagoi: .3, sakidori: .35, oiharai: .3, kikuzake: .3, daruma: .2, migawari: .25, kekkai: .45,
  shunnokaze: .12, koi: .15, maneki: .2, risoku: .15, nebiki: .3, tana: .1, shinagae: .05, takarabune: .4, zenigame: .1, ema: .1 };
// 役ができたときの局面を覚える(買い物の試算に使う)
const SNAPS = new WeakMap();
function remember(st) {
  const s = JSON.parse(JSON.stringify({ seed: st.seed, event: st.event, diff: st.diff, opening: st.opening, month: st.month, cycle: st.cycle, caps: st.caps, ocaps: st.ocaps,
    hand: st.hand, field: st.field, bonus: st.bonus, mult: st.mult, koiCount: st.koiCount, dualTakes: st.dualTakes, lays: st.lays, denies: st.denies, streak: st.streak, retry: st.retry }));
  SNAPS.set(st, [...(SNAPS.get(st) || []).slice(-7), s]);
}
const SHOP = {
  none() {},
  // 目先: 買える安い物から買う
  greedy(st) {
    for (let k = 0; k < 20; k++) {
      const opts = [...new Set([...st.shop, ...st.charms])].map(key => [key, H.priceOf(st, key)]).filter(([, p]) => p != null && p <= st.coins).sort((a, b) => a[1] - b[1]);
      if (!opts.length) break;
      H.buy(st, opts[0][0]);
    }
  },
  // よく考える: これまでの局面(役ができたとき)を覚えておき、そのお守りを持っていたら何倍になったかを試算して、値段あたりの伸びが大きい物から買う。
  // 文や倍率に効かない決まり・小判のお守りは、目安の値で比べる。提灯は2つを切らない
  smart(st) {
    if (st.lanterns < 2 && st.coins >= H.lanternPrice(st)) H.buyLantern(st);
    const snaps = SNAPS.get(st) || [];
    const left = (12 - st.month) / 12;
    const value = key => {
      const C = H.CHARMS[key];
      if (C.factor || C.add || ['points', 'rule'].includes(C.kind) && !GUESS[key]) {
        if (!snaps.length) return C.factor ? 0.4 : 0.1;
        let g = 0;
        for (const s of snaps) {
          s.charms = st.charms; s.lv = st.lv; s.coins = st.coins; s.lanterns = st.lanterns;
          const b0 = H.score(s).bank;
          s.charms = st.charms.includes(key) ? st.charms : [...st.charms, key]; s.lv = { ...st.lv, [key]: H.lvOf(st, key) + 1 };
          const b1 = H.score(s).bank;
          g += Math.log((b1 + 1) / (b0 + 1));
        }
        return g / snaps.length;
      }
      if (C.coin) return 0.12 * left;
      return (GUESS[key] ?? 0.1) * (C.kind === 'coin' ? left : 1);
    };
    const cand = [...new Set([...st.shop, ...st.charms])].filter(k => H.priceOf(st, k) != null);
    const scored = cand.map(k => [k, value(k)]).filter(([, v]) => v > 0.04).sort((a, b) => b[1] / H.priceOf(st, b[0]) - a[1] / H.priceOf(st, a[0]));
    for (const [k] of scored) if (H.priceOf(st, k) != null && H.priceOf(st, k) <= st.coins) H.buy(st, k);
  },
  // 前の版の決め打ちの買い物(比べる用)
  fixed(st) {
    if (st.lanterns < 2 && st.coins >= H.lanternPrice(st)) H.buyLantern(st);
    const first = ['amagoi', 'ougi', 'sode', 'kasu', 'tanzaku', 'seedbox'];
    const mult = ['festival', 'calendar', 'leafstorm', 'brocade', 'mooncup', 'starlight', 'koi', 'fireworks'];
    for (let k = 0; k < 30; k++) {
      const cand = [...new Set([...st.shop, ...st.charms])].filter(key => H.priceOf(st, key) != null && H.priceOf(st, key) <= st.coins);
      const pick = cand.find(key => first.includes(key) && !H.has(st, key))
        || cand.filter(key => mult.includes(key)).sort((a, b) => (H.lvOf(st, b) - H.lvOf(st, a)) || (H.priceOf(st, a) - H.priceOf(st, b)))[0]
        || (st.coins > 25 ? cand.find(key => ['shun', 'maneki', 'ink', 'sakazuki'].includes(key)) : null);
      if (!pick) break;
      H.buy(st, pick);
    }
  },
};
function run(play, koi, shop, seed) {
  const st = H.newRun(seed), r = H.rng(seed * 3 + 1);
  let guard = 0;
  while (guard++ < 2000) {
    if (st.phase === 'play') H.play(st, PLAY[play](st, r));
    else if (st.phase === 'opp') H.oppPlay(st);
    else if (st.phase === 'decide') { remember(st); H.decide(st, KOI[koi](st)); }
    else if (st.phase === 'result') { const k = H.afterMonth(st); if (k === 'over' || k === 'clear') break; }
    else if (st.phase === 'shop') { SHOP[shop](st); H.leaveShop(st); }
    else break;
  }
  return st;
}
module.exports = { PLAY, KOI, SHOP, run, evalCaps, remember };
if (require.main === module) for (const [p, k, s] of [['random', 'reach', 'none'], ['greedy', 'reach', 'none'], ['greedy', 'reach', 'greedy'], ['smart', 'reach', 'greedy'], ['smart', 'smart', 'smart']]) {
  const dist = new Array(13).fill(0); let koiW = 0, koiL = 0, peak = []; const N = 300;
  for (let seed = 1; seed <= N; seed++) { const st = run(p, k, s, seed); dist[st.month]++; koiW += st.log.koiWin; koiL += st.log.koiLose; peak.push(st.log.peakMult || 1); }
  peak.sort((a, b) => a - b);
  const avg = dist.reduce((a, n, m) => a + n * m, 0) / N;
  console.log(`${p}/${k}/${s}`.padEnd(22), '平均到達', avg.toFixed(1) + 'か月', '全12か月', (dist[12] / N * 100).toFixed(0) + '%', '最高倍率の中央値 ×' + peak[N >> 1], '分布', dist.join(' '));
}
