// こいこい道中 のビルドの偏りを見る。node tools/sim_hana_build.js [難しさ] [回数]
// お守りごとに「持っていた旅の割合」と「持っていた旅の踏破率」、旅の風ごとの踏破率を出す
const { fork } = require('child_process');
const os = require('os');
const H = require('../Game/game.js');
const S = require('./sim_hana.js');
const FAM_PREF = ['yaku', 'season', 'kasu', 'tan', 'tane', 'hikari', 'koi', 'cup', 'dual', 'month', 'tempo', 'shun', 'collect', 'lantern', 'coin', 'lord', 'field'];
function runOne(diff, seed) {
  const st = H.newRun(seed, diff), r = H.rng(seed * 3 + 1);
  st.phase = 'draft';
  while (st.phase === 'draft') H.chooseOpening(st, H.openingOffers(st).filter(k => !H.has(st, k)).sort((a, b) => FAM_PREF.indexOf(H.CHARMS[a].fam) - FAM_PREF.indexOf(H.CHARMS[b].fam))[0]);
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
  process.on('message', ({ diff, from, to }) => {
    const out = [];
    for (let seed = from; seed < to; seed++) { const st = runOne(diff, seed); out.push({ m: st.month, ev: st.event, ch: st.charms, op: st.opening }); }
    process.send(out, () => process.exit(0));
  });
} else {
  const diff = process.argv[2] || 'hard', N = +(process.argv[3] || 6000), W = os.cpus().length;
  const all = []; let done = 0; const per = Math.ceil(N / W);
  for (let w = 0; w < W; w++) {
    const c = fork(__filename, [], { env: { ...process.env, HANA_WORKER: 1 } });
    c.send({ diff, from: 1 + w * per, to: Math.min(N + 1, 1 + (w + 1) * per) });
    c.on('message', d => all.push(...d));
    c.on('exit', () => { if (++done === W) report(); });
  }
  function report() {
    const base = all.filter(x => x.m >= 12).length / all.length;
    console.log(`${H.DIFFS[diff].name} ${all.length}回 踏破 ${(base * 100).toFixed(1)}%`);
    const rows = H.CHARM_ORDER.map(k => {
      const own = all.filter(x => x.ch.includes(k));
      return [k, H.CHARMS[k].name, H.RARITY[H.CHARMS[k].rar], own.length / all.length, own.length ? own.filter(x => x.m >= 12).length / own.length : 0];
    }).sort((a, b) => b[3] - a[3]);
    console.log('お守り(持っていた割合・その旅の踏破率)');
    for (const [k, n, r, p, c] of rows) console.log(`  ${(n + ' ' + r).padEnd(12, '　')} ${(p * 100).toFixed(0).padStart(3)}%  踏破 ${(c * 100).toFixed(0).padStart(3)}%  ${k}`);
    console.log('旅の風');
    for (const e of H.EVENT_ORDER) { const g = all.filter(x => x.ev === e); console.log(`  ${H.EVENTS[e].name.padEnd(6, '　')} 踏破 ${(100 * g.filter(x => x.m >= 12).length / g.length).toFixed(1)}%  平均 ${(g.reduce((a, x) => a + x.m, 0) / g.length).toFixed(1)}か月`); }
    console.log('最初のお守り');
    const ops = {}; for (const x of all) (ops[x.op] = ops[x.op] || []).push(x);
    for (const [k, g] of Object.entries(ops).sort((a, b) => b[1].length - a[1].length)) console.log(`  ${H.CHARMS[k].name.padEnd(7, '　')} ${g.length}回 踏破 ${(100 * g.filter(x => x.m >= 12).length / g.length).toFixed(1)}%`);
  }
}
