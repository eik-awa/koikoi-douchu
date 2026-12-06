// こいこい道中 の難しさごとの踏破率。node tools/sim_hana_diff.js [難しさ] [回数] [並列数] ['{"targetMul":2}']
// 物差し: 「よく考える」自動プレイ(sim_hana.js の smart/smart/smart + 最初のお守り選び)が十二か月を越える率
const { fork } = require('child_process');
const os = require('os');
const H = require('../Game/game.js');
const S = require('./sim_hana.js');

// 最初のお守り: 系統の好み(役が作りやすい系統から)
const FAM_PREF = ['yaku', 'season', 'kasu', 'tan', 'tane', 'hikari', 'koi', 'cup', 'dual', 'month', 'tempo', 'shun', 'collect', 'lantern', 'coin', 'lord', 'field'];
const pickOpening = (st) => H.openingOffers(st).filter(k => !H.has(st, k)).sort((a, b) => FAM_PREF.indexOf(H.CHARMS[a].fam) - FAM_PREF.indexOf(H.CHARMS[b].fam))[0];
function runOne(diff, seed) {
  const st = H.newRun(seed, diff), r = H.rng(seed * 3 + 1);
  st.phase = 'draft';
  while (st.phase === 'draft') H.chooseOpening(st, pickOpening(st));
  let guard = 0;
  while (guard++ < 3000) {
    if (st.phase === 'play') H.play(st, S.PLAY.smart(st, r));
    else if (st.phase === 'opp') H.oppPlay(st);
    else if (st.phase === 'decide') { S.remember(st); H.decide(st, S.KOI.smart(st)); }
    else if (st.phase === 'result') { const k = H.afterMonth(st); if (k === 'over' || k === 'clear') break; }
    else if (st.phase === 'shop') { S.SHOP.smart(st); H.leaveShop(st); }
    else break;
  }
  return st;
}

if (process.env.HANA_WORKER) {
  process.on('message', ({ diff, from, to, over }) => {
    if (over) Object.assign(H.DIFFS[diff], over);
    const dist = new Array(13).fill(0);
    for (let seed = from; seed < to; seed++) { const st = runOne(diff, seed); dist[st.month]++; }
    process.send(dist, () => process.exit(0));
  });
} else {
  const diff = process.argv[2] || 'normal', N = +(process.argv[3] || 2000), W = +(process.argv[4] || os.cpus().length);
  const over = process.argv[5] ? JSON.parse(process.argv[5]) : null;
  const dist = new Array(13).fill(0); let done = 0; const t0 = Date.now();
  const per = Math.ceil(N / W);
  for (let w = 0; w < W; w++) {
    const from = 1 + w * per, to = Math.min(N + 1, from + per);
    if (from >= to) { done++; continue; }
    const c = fork(__filename, [], { env: { ...process.env, HANA_WORKER: 1 } });
    c.send({ diff, from, to, over });
    c.on('message', d => { d.forEach((n, i) => dist[i] += n); });
    c.on('exit', () => { if (++done === W) report(); });
  }
  function report() {
    const D = { ...H.DIFFS[diff], ...(over || {}) };
    const rate = dist[12] / N;
    const avg = dist.reduce((a, n, m) => a + n * m, 0) / N;
    console.log(`${D.name} ${JSON.stringify(over || {})}  ${N}回  十二か月 ${dist[12]}回 = ${(rate * 100).toFixed(rate < 0.01 ? 3 : 1)}%  平均到達 ${avg.toFixed(1)}か月  (${((Date.now() - t0) / 1000).toFixed(0)}秒)`);
    console.log('  到達の分布(0〜12か月)', dist.join(' '));
  }
}
