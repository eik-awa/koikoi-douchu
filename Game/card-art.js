// 対局とリザルトに使う花札48枚、月の主の似顔絵。
const HanaCardArt = (() => {
  const { CARDS, MONTHS, LORDS } = HN;
  const INK = '#4b3441';
  const GOLD = '#ffd778';
  const CREAM = '#fff8e8';
  const LEAF = '#4d9e72';
  const JADE = '#277b6d';
  const PALE_LEAF = '#92cc83';
  const THEMES = [
    ['#e1f3d9', '#acdba2', '#226958'],
    ['#ffe3e1', '#f5a6a7', '#9f3e58'],
    ['#ffe5ef', '#f6abd1', '#a84470'],
    ['#eee4ff', '#c7b2f3', '#674b9c'],
    ['#dfe8ff', '#b3c7f6', '#4e58a0'],
    ['#ffe1ee', '#f7b0c6', '#a43969'],
    ['#ffe9d7', '#f6bdac', '#9d4e5a'],
    ['#e6e1f8', '#b9bbe9', '#525183'],
    ['#fff2ce', '#ffda8d', '#925521'],
    ['#ffe4cd', '#ffbd88', '#9f4a38'],
    ['#def3ef', '#aadbd4', '#2f746c'],
    ['#eee3fb', '#cdaee8', '#744c94'],
  ];
  const SUBJECTS = {
    tsuru: '鶴', uguisu: '鶯', maku: '幕', hototogisu: '杜鵑', yatsuhashi: '八橋',
    chou: '蝶', ino: '猪', tsuki: '月', kari: '雁', sakazuki: '盃',
    shika: '鹿', ame: '雨', tsubame: '燕', houou: '鳳凰', aka: '赤短', ao: '青短', kusa: '短冊',
  };
  const GRADES = { hikari: ['光', '#a34a2e'], tane: ['種', '#246d62'], tan: ['短', '#af4d5f'], kasu: ['カ', '#705666'] };
  const FRAMES = {
    hikari: { lacquer: '#74421c', light: '#ffdfa0', foil: '#d49a4e', shadow: '#4b2d20' },
    tane: { lacquer: '#28493c', light: '#b8caab', foil: '#70a18c', shadow: '#182f28' },
    tan: { lacquer: '#77374b', light: '#f0b4bd', foil: '#b06675', shadow: '#492437' },
    blue: { lacquer: '#333765', light: '#bdc8f1', foil: '#818ac3', shadow: '#252945' },
    kasu: { lacquer: '#845e4b', light: '#e9cdae', foil: '#bc9b7b', shadow: '#593f35' },
  };
  const cornerWire = new Path2D('M0 9.4V5.1Q0 0 5.1 0H9.4 M1.7 7V5.6Q1.7 1.7 5.6 1.7H7');
  const cornerMark = new Path2D('M3.2 4.7L4.7 3.2L6.2 4.7L4.7 6.2Z');
  const artwork = new Map();
  const monthFont = '"Zen Old Mincho", serif';
  const monthFontListeners = new Set();
  let monthFontPending = Boolean(document.fonts);
  if (monthFontPending) {
    const redrawLabels = () => {
      monthFontPending = false;
      for (const repaint of monthFontListeners) repaint();
      monthFontListeners.clear();
    };
    const monthText = '0123456789月' + MONTHS.map(month => month.flower).join('');
    document.fonts.load(`700 24px ${monthFont}`, monthText).then(redrawLabels, redrawLabels);
  }

  const artQueue = [];
  let activeArt = 0;

  function loadQueuedArt() {
    while (activeArt < 4 && artQueue.length) {
      const entry = artQueue.shift();
      activeArt++;
      const finish = loaded => {
        activeArt--;
        if (!loaded && entry.attempt === 0) {
          entry.attempt++;
          artQueue.push(entry);
          loadQueuedArt();
          return;
        }
        entry.status = loaded ? 'illustration' : 'fallback';
        const listeners = [...entry.listeners];
        entry.listeners.clear();
        loadQueuedArt();
        for (const listener of listeners) listener();
      };
      entry.image.onload = () => finish(true);
      entry.image.onerror = () => finish(false);
      const suffix = entry.url.includes('?') ? '&' : '?';
      entry.image.src = entry.attempt ? entry.url + suffix + 'retry=1' : entry.url;
    }
  }

  function loadImage(url, repaint) {
    let entry = artwork.get(url);
    if (!entry) {
      const image = new Image();
      image.decoding = 'async';
      entry = { url, image, status: 'loading', attempt: 0, listeners: new Set() };
      artwork.set(url, entry);
      artQueue.push(entry);
      loadQueuedArt();
    }
    if (entry.status === 'illustration') return entry.image;
    if (repaint && entry.status === 'loading') entry.listeners.add(repaint);
    return null;
  }

  const artworkUrl = id => `art/moe/${String(id).padStart(2, '0')}.webp?v=3`;
  const loadArtwork = (id, repaint) => loadImage(artworkUrl(id), repaint);

  function oval(c, x, y, rx, ry, color, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  function fill(c, color, path, edge) {
    const shape = new Path2D(path);
    c.fillStyle = color;
    c.fill(shape);
    if (edge) {
      c.lineWidth = edge;
      c.strokeStyle = INK;
      c.stroke(shape);
    }
  }
  function line(c, color, width, path) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(new Path2D(path));
  }
  function box(c, x, y, w, h, radius, color) {
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    c.fillStyle = color;
    c.fill();
  }
  function at(c, x, y, scale, draw, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    draw(c);
    c.restore();
  }
  function sparkle(c, x, y, size, color = CREAM) {
    at(c, x, y, size, ctx => fill(ctx, color, 'M0 -8 Q1 -1 7 0 Q1 1 0 8 Q-1 1 -7 0 Q-1 -1 0 -8 Z'));
  }
  function blossom(c, x, y, radius, color, type = 'ume', center = GOLD) {
    const count = type === 'kiku' ? 12 : 5;
    at(c, x, y, radius, ctx => {
      for (let i = 0; i < count; i++) {
        ctx.save();
        ctx.rotate(i * Math.PI * 2 / count);
        if (type === 'sakura') fill(ctx, color, 'M0 .13 C-.5 -.14 -.43 -.74 -.2 -.96 L0 -.82 L.2 -.96 C.43 -.74 .5 -.14 0 .13Z');
        else oval(ctx, 0, -.49, type === 'kiku' ? .16 : .36, .48, color);
        ctx.restore();
      }
      oval(ctx, 0, 0, .23, .23, center);
      oval(ctx, -.062, -.05, .058, .058, CREAM);
    }, -.15);
  }
  function leaf(c, x, y, size, color = LEAF, tilt = 0) {
    at(c, x, y, size, ctx => fill(ctx, color, 'M0 1 C-.68 .45 -.56 -.46 0 -1 C.63 -.47 .69 .45 0 1Z'), tilt);
  }
  function pine(c, x, y, size, color) {
    at(c, x, y, size, ctx => {
      fill(ctx, color, 'M-26 6 Q-27 -2 -18 -5 Q-16 -13 -6 -11 Q0 -19 8 -12 Q18 -15 20 -7 Q29 -6 26 5 Q1 10 -26 6Z');
      line(ctx, color === JADE ? '#57ad83' : '#b2d98e', 1.6, 'M-15 2L-18 -2 M-5 1L-8 -5 M7 1L7 -6 M16 1L19 -3');
    });
  }
  function maple(c, x, y, size, color, angle) {
    at(c, x, y, size, ctx => {
      fill(ctx, color, 'M0 -20 L5 -9 L12 -15 L10 -6 L21 -8 L15 0 L20 4 L10 7 L7 13 L0 8 L-7 13 L-10 7 L-20 4 L-15 0 L-21 -8 L-10 -6 L-12 -15 L-5 -9Z');
      line(ctx, '#9e494b', 1.25, 'M0 16L0 -12 M0 6L12 0 M0 6L-12 0');
    }, angle);
  }

  const plants = [
    c => {
      line(c, '#774748', 7, 'M28 124Q37 95 54 76Q63 61 58 39 M40 92Q33 74 23 63 M53 75Q69 73 79 60');
      pine(c, 25, 64, .83, JADE); pine(c, 74, 67, .81, LEAF); pine(c, 54, 45, 1.14, JADE); pine(c, 47, 89, .88, LEAF);
    },
    c => {
      line(c, '#895259', 5.5, 'M83 122Q59 88 22 52 M51 82Q56 61 73 49 M43 76Q25 77 16 91');
      blossom(c, 24, 55, 16, '#ec5e7a'); blossom(c, 47, 76, 19, '#f78f9e');
      blossom(c, 72, 50, 13, '#fd8196'); blossom(c, 17, 90, 10, '#f8a0ae'); blossom(c, 71, 99, 12, '#e9657c');
    },
    c => {
      line(c, '#aa676d', 5, 'M14 109Q28 89 75 50 M41 82L37 54 M55 71Q73 75 89 91');
      blossom(c, 34, 58, 18, '#ec7faf', 'sakura'); blossom(c, 72, 49, 19, '#ef8db7', 'sakura');
      blossom(c, 55, 80, 22, '#f8a6c9', 'sakura'); blossom(c, 78, 93, 13, '#f187ab', 'sakura');
      leaf(c, 27, 102, 12, PALE_LEAF, .8);
    },
    c => {
      line(c, JADE, 4, 'M15 36Q39 51 55 39T88 35');
      for (const [x, y, length] of [[30, 43, 5], [52, 42, 7], [73, 37, 5]]) {
        leaf(c, x+1, y-3, 11, LEAF, .9);
        for (let i = 0; i < length; i++) {
          oval(c, x - 3 + i % 2 * 7, y + 8 + i * 8, 8 - i * .8, 6 - i * .48, i % 2 ? '#9468cf' : '#ae7cdd', .28);
        }
      }
    },
    c => {
      for (const [x, y] of [[27, 74], [51, 51], [75, 70]]) {
        line(c, JADE, 4, `M${x-6} 123Q${x+1} 94 ${x} ${y}`);
        leaf(c, x-7, 100, 22, LEAF, -.45); leaf(c, x+6, 106, 18, PALE_LEAF, .48);
        at(c,x,y,.8,ctx => {
          fill(ctx, '#7776da', 'M0 9C-25 14 -18 -7 -5 -4C-15 -22 9 -22 7 -4C20 -14 27 10 0 9Z');
          oval(ctx, 0, 1, 5, 3.5, GOLD);
        });
      }
    },
    c => {
      leaf(c, 74, 91, 24, JADE, .85); leaf(c, 27, 92, 25, LEAF, -.62);
      for (const [x, y, size] of [[46,66,27], [75,80,18]]) {
        blossom(c, x, y, size, '#df668a');
        blossom(c, x, y, size * .72, '#f18ea9', 'ume', '#f7b6c6');
        blossom(c, x, y, size * .43, '#fad4d9', 'ume', GOLD);
      }
    },
    c => {
      for (const [x, top] of [[25, 46], [48, 53], [74, 41]]) {
        line(c, '#845364', 3, `M${x-12} 120Q${x-13} ${top+18} ${x+9} ${top}`);
        for (let i = 0; i < 5; i++) {
          const y = top + i * 10, side = x+8-i*4;
          leaf(c, side - 9, y + 8, 6.8, LEAF, -.8);
          oval(c, side+5, y+1, 4.7, 5.6, i % 2 ? '#d46c96' : '#ed88a4', .7);
          oval(c, side+11, y+5, 4.2, 5.3, '#e7809f', .6);
        }
      }
    },
    c => {
      fill(c, '#85769f', 'M-3 118Q19 82 45 97Q70 109 102 86L102 121H-3Z');
      for (const [x, y] of [[24, 63],[41, 51],[56, 68],[71, 49],[83, 72]]) {
        line(c, '#986549', 2.2, `M${x-12} 121Q${x-10} 93 ${x} ${y}`);
        oval(c, x+4, y-6, 5, 13, '#f8c888', .58);
        oval(c, x+3, y-8, 2, 8, '#ffe4b0', .58);
      }
    },
    c => {
      line(c, JADE, 4, 'M41 124Q43 96 39 66 M59 118L73 79');
      leaf(c, 34, 97, 20, LEAF, -.72); leaf(c, 61, 97, 17, PALE_LEAF, .88);
      blossom(c, 40, 60, 24, '#eda652', 'kiku', '#fff0ad');
      blossom(c, 73, 79, 17, '#f8bb56', 'kiku', '#fff0ad');
    },
    c => {
      line(c, '#9a5b53', 4.5, 'M17 118Q38 88 54 62L74 46 M37 91L23 68 M51 72L76 86');
      maple(c, 66, 50, 1.13, '#e57959', .37); maple(c, 29, 65, .82, '#ed9861', -.35);
      maple(c, 73, 87, .95, '#ec694c', .5); maple(c, 42, 91, .9, '#ffac69', -.4);
    },
    c => {
      line(c, '#488d79', 4.5, 'M5 49Q40 29 79 38');
      for (const [x, start, length] of [[18,43,57],[32,39,76],[47,37,65],[65,37,55],[79,39,67]]) {
        line(c, JADE, 2.4, `M${x} ${start}Q${x+12} ${start+30} ${x-3} ${start+length}`);
        for (let i = 0; i < 4; i++) leaf(c, x+3+i%2*4, start+12+i*12, 7.4, i % 2 ? PALE_LEAF : LEAF, .36+i*.13);
      }
    },
    c => {
      for (const [x, top] of [[29,56],[51,44],[71,60]]) {
        line(c, JADE, 3, `M${x} 117L${x} ${top+6}`);
        for (let j=0; j<4; j++) oval(c, x + (j%2 ? 4 : -5), top+j*8, 5+j*.5, 7, j%2 ? '#bf8ad9' : '#9f70ca', j%2 ? .35 : -.35);
      }
      fill(c, LEAF, 'M47 112C23 117 7 90 26 89Q34 79 49 92Q65 75 77 90C94 101 63 119 47 112Z');
      line(c, '#afe19a', 1.8, 'M48 111L30 94 M48 111L66 91');
    },
  ];

  function eye(c, x, y) {
    oval(c, x, y, 2.6, 3, INK);
    oval(c, x-.7, y-.8, .8, .9, CREAM);
  }
  function bird(c, x, y, size, body, wing, bill, tail) {
    at(c, x, y, size, ctx => {
      fill(ctx, wing, tail ? 'M-10 4L-32 -3L-25 8L-33 14L-5 12Z' : 'M-12 6Q-30 -2 -27 9Q-22 19 -8 15Z', 1.8);
      fill(ctx, body, 'M-22 6C-21 -3 -8 -6 -4 -8C-1 -24 23 -22 23 -4C32 7 16 22 0 19C-14 18 -21 14 -22 6Z', 2);
      fill(ctx, wing, 'M-15 8Q-8 -5 8 1Q5 12 -8 15Q-14 15 -15 8Z');
      fill(ctx, bill, 'M22 -7L31 -3L23 2Z', 1.2);
      eye(ctx, 16, -7); oval(ctx, 15, 1, 4, 2.4, '#f39a98');
    });
  }

  function cup(c, x, y, size) {
    at(c, x, y, size, ctx => {
      oval(ctx, 0, 18, 29, 5, '#633d5366');
      fill(ctx, '#d95060', 'M-31 -5Q-27 12 -6 13L-8 19Q0 23 8 19L6 13Q27 12 31 -5Z', 2);
      oval(ctx, 0, -5, 31, 9, '#ab394f');
      oval(ctx, 0, -5, 26, 6, '#f7c771');
      line(ctx, CREAM, 1.6, 'M-17 -6Q-12 -9 -6 -8');
      ctx.fillStyle = '#ffe4a2'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 11px serif'; ctx.fillText('寿', 0, 8);
    });
  }

  const heroes = {
    tsuru(c) {
      oval(c, 71, 45, 19, 19, '#f39179');
      fill(c, '#fffaf0', 'M21 87Q10 64 21 58Q32 77 50 75Q60 74 64 62Q64 49 75 53Q84 57 79 66Q71 66 70 76Q66 96 46 97Q28 99 21 87Z', 2.2);
      fill(c, '#53647a', 'M27 78Q40 76 51 82Q40 98 27 87Z');
      oval(c, 74, 53, 5, 4, '#e96572'); fill(c, '#f5b55e', 'M80 61L94 65L80 67Z', 1.4);
      eye(c, 77, 61); line(c, INK, 1.8, 'M47 96L43 111L35 111 M52 96L55 109L63 109');
    },
    uguisu(c) {
      line(c, '#92676a', 4.5, 'M15 94Q43 84 83 89');
      bird(c, 49, 71, 1.04, '#b4d77f', '#6aa76d', '#eac067');
    },
    maku(c) {
      box(c, 17, 63, 66, 36, 6, '#fffaf0');
      c.save(); c.beginPath(); c.roundRect(17, 63, 66, 36, 6); c.clip();
      for (let k=0; k<5; k++) box(c, 19+k*14, 63, 8, 36, 3, '#e76988');
      c.restore();
      line(c, '#8d485c', 2, 'M15 63Q33 60 50 63T85 63 M17 99H83');
      blossom(c, 49, 80, 9, '#fff0d1', 'sakura');
    },
    hototogisu(c) {
      oval(c, 72, 46, 18, 18, '#fff0ae'); oval(c, 77, 41, 16, 17, '#ece6fa');
      bird(c, 46, 78, .98, '#a9a3dc', '#686eaa', '#f5bc68');
      line(c, CREAM, 2, 'M40 82L48 84 M38 86L44 88');
    },
    yatsuhashi(c) {
      fill(c, '#92d1d8', 'M7 89Q28 79 50 86T93 91V109H7Z');
      line(c, '#8f574d', 4, 'M19 89v12 M41 79v15 M61 85v12 M79 69v18');
      line(c, '#8f574d', 10, 'M12 91L36 77L58 85L86 68');
      line(c, '#f7c58b', 6, 'M12 89L36 75L58 83L86 66');
    },
    chou(c) {
      for (const side of [-1, 1]) {
        c.save();c.translate(51,72);c.scale(side,1);
        fill(c, '#ae8eee', 'M0 1C0 -22 23 -30 31 -17C39 -5 26 9 0 11Z', 1.8);
        fill(c, '#ffd09c', 'M1 8C18 1 27 14 19 23C10 27 2 19 1 8Z', 1.8);
        oval(c, 18, -10, 6, 6, '#ffbae1'); oval(c, 23, 1, 3, 3, CREAM);
        c.restore();
      }
      oval(c, 51, 77, 4.3, 12, INK); oval(c, 51, 66, 5, 5, INK);
      line(c, INK, 1.5, 'M49 64Q44 54 41 56 M53 64Q58 54 61 56');
    },
    ino(c) {
      line(c, '#794f5a', 2, 'M22 80Q11 80 16 71Q19 68 21 72');
      box(c, 29, 89, 9, 14, 4, '#a16b69'); box(c, 55, 90, 9, 13, 4, '#a16b69');
      oval(c, 44, 81, 26, 17, '#cf8a7f');
      fill(c, '#db9a8d', 'M43 68L49 52Q58 56 62 64Q71 62 79 68L85 77Q92 91 80 94L57 95Q39 91 43 68Z', 2);
      oval(c, 76, 84, 11, 8, '#f4b2a5'); oval(c, 72, 84, 1.6, 2, INK); oval(c, 79, 83, 1.6, 2, INK);
      eye(c, 65, 75); oval(c, 63, 81, 4, 2.5, '#ee8891');
      fill(c, CREAM, 'M73 90Q68 87 71 84L76 89Z');
      line(c, '#af766e', 2.6, 'M25 78L29 84 M33 74L37 81');
    },
    tsuki(c) {
      oval(c, 51, 59, 31, 31, '#ffe2a0');
      oval(c, 40, 49, 6, 5, '#f6c589'); oval(c, 62, 61, 4, 4, '#f8ca8c');
      fill(c, '#625b85', 'M4 103Q31 76 60 88Q79 94 96 79L96 113H4Z');
      line(c, '#ffe5ae', 2, 'M17 108Q20 98 28 94 M25 110Q29 99 37 96 M70 109Q71 100 77 97');
      sparkle(c, 16, 48, .55); sparkle(c, 86, 53, .57);
    },
    kari(c) {
      bird(c, 31, 67, .52, '#abb7ca', '#626f9a', '#f6bc70');
      bird(c, 55, 52, .57, '#c8d3d9', '#717da5', '#f6bc70');
      bird(c, 73, 76, .46, '#aab6ca', '#6776a1', '#f6bc70');
    },
    sakazuki(c) { cup(c, 50, 76, 1); sparkle(c, 81, 57, .72); },
    shika(c) {
      line(c, '#815566', 3.3, 'M45 58L37 37L25 35 M38 42L31 31 M55 58L62 37L73 33 M63 39L68 28');
      fill(c, '#da9571', 'M33 59Q22 48 18 58Q23 69 37 67 M64 59Q80 46 84 57Q78 68 64 67Z', 2);
      box(c, 35, 96, 9, 11, 4, '#a16c62'); box(c, 58, 96, 9, 11, 4, '#a16c62');
      oval(c, 49, 90, 23, 12, '#da9571');
      oval(c, 50, 73, 22, 21, INK); oval(c, 50, 72, 20, 19, '#edba85');
      oval(c, 50, 83, 13, 8, '#fbe1b2'); oval(c, 50, 80, 4, 3, '#7c535b');
      eye(c, 42, 71);eye(c, 58, 71); oval(c, 38, 77, 4, 2.3, '#ec9b94'); oval(c,62,77,4,2.3,'#ec9b94');
      for (const [x,y] of [[34,88],[31,94],[64,91]]) oval(c,x,y,2.4,1.8,CREAM);
    },
    ame(c) {
      for (const [x,y] of [[21,51],[33,53],[78,49],[88,65],[14,73],[74,75],[28,93]]) {
        line(c, '#73aebe', 2.2, `M${x} ${y}l-4 10`);
      }
      line(c, '#7c4e59', 2.7, 'M49 57L49 92Q47 97 44 96');
      fill(c, '#e87d91', 'M20 72Q27 46 49 45Q73 46 82 72Q72 68 62 72Q49 68 39 72Q31 67 20 72Z', 2);
      line(c, '#ffe3aa', 1.5, 'M48 46Q40 57 39 70 M50 46Q60 56 62 70');
      fill(c, '#706fb1', 'M57 84Q68 82 72 101L49 101Z', 2);
      oval(c, 60, 80, 8, 8, '#fcc4a6'); eye(c, 57.5, 80);
      oval(c, 27, 101, 11, 6, '#79bf83'); oval(c, 22, 96, 4, 4, '#96d28c'); oval(c, 31, 96, 4, 4, '#96d28c');
      oval(c, 22, 96, 1.4, 1.5, INK); oval(c, 31, 96, 1.4, 1.5, INK);
    },
    tsubame(c) { bird(c, 53, 69, 1.02, '#728ac1', '#4e638e', '#ed8a86', true); },
    houou(c) {
      for (const [x,y,color,angle] of [[30,89,'#72bba8',-.94],[40,94,'#e7758b',-.72],[50,96,'#f0a054',-.49],[58,91,'#9a82d2',-.26]]) {
        at(c,x,y,1,ctx => fill(ctx,color,'M0 -5Q21 -10 9 5Q-1 24 -18 19Q-6 11 0 -5Z'),angle);
      }
      bird(c, 55, 68, .95, '#ffc678', '#ec7d81', '#e0716d');
      fill(c, '#ef8b82', 'M55 51Q47 41 49 37Q54 44 60 45Q64 31 69 33Q65 43 64 51Z', 1.5);
      sparkle(c, 80, 49, .72, GOLD);
    },
  };

  function paper(c, theme, variant) {
    c.fillStyle = theme[0];
    c.fillRect(0, 0, 100, 126);
    oval(c, 48 + variant * 2, 69, 40, 39, '#fff8e978', .1);
    for (const [x,y] of [[13,43],[84,62],[17,94],[76,109],[62,33],[31,111]]) {
      oval(c, x + (variant - 1)*2, y, 2.7, 2.7, theme[1]);
    }
    line(c, '#fff8e9d0', 2.5, 'M7 82Q13 76 19 82T31 82T43 82 M71 98Q77 92 83 98T95 98');
    sparkle(c, 85, 41, .63); sparkle(c, 17, 77, .48);
  }

  function ribbon(c, tag, month) {
    const blue = tag === 'ao';
    at(c, 51, 71, 1, ctx => {
      box(ctx,-13,-32,26,65,5,blue ? '#8584c8' : '#d48197');
      box(ctx,-15,-34,26,65,5,blue ? '#615abd' : '#d75776');
      line(ctx, '#fff0d6', 1.2, 'M-10 -29H6 M-10 26H6');
      if (tag === 'aka') {
        ctx.fillStyle = CREAM; ctx.font = 'bold 10px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        [...(month === 3 ? 'みよしの' : 'あかよろし')].forEach((letter,i) => ctx.fillText(letter,-2,-22+i*10));
      } else for (const y of [-14, -2, 10]) sparkle(ctx,-2,y,.5,blue ? '#dcd0ff' : '#ffd391');
    }, -.16);
  }

  function frameStroke(c, inset, radius, color, width) {
    c.beginPath();
    c.roundRect(inset, inset, 100 - inset * 2, 160 - inset * 2, radius);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  function paintFrame(c, frame, isLight) {
    const gloss = c.createLinearGradient(6, 0, 94, 160);
    gloss.addColorStop(0, frame.light);
    gloss.addColorStop(.16, frame.foil);
    gloss.addColorStop(.44, frame.lacquer);
    gloss.addColorStop(.67, frame.foil);
    gloss.addColorStop(.84, frame.light);
    gloss.addColorStop(1, frame.shadow);
    box(c, 0, 0, 100, 160, 8, frame.shadow);
    box(c, 1, 1, 98, 158, 7.2, gloss);
    frameStroke(c, 2.4, 6, frame.shadow, .75);
    frameStroke(c, 3.2, 5.6, frame.light, .65);
    // 金箔と紙の繊維は札を描き直しても同じ位置に残す。
    c.fillStyle = frame.light;
    c.globalAlpha = .55;
    for (let y = 14; y < 148; y += 5) {
      c.fillRect(1 + y % 3 * .43, y, .75, .7 + y % 4 * .25);
      c.fillRect(97.4 + y % 3 * .42, y + 2, .65, 1);
    }
    c.globalAlpha = 1;
    if (!isLight) return;
    for (const [x, y, sx, sy] of [[2.6, 2.6, 1, 1], [97.4, 2.6, -1, 1], [2.6, 157.4, 1, -1], [97.4, 157.4, -1, -1]]) {
      c.save();
      c.translate(x, y);
      c.scale(sx, sy);
      c.strokeStyle = frame.light;
      c.lineWidth = .8;
      c.stroke(cornerWire);
      c.fillStyle = frame.light;
      c.fill(cornerMark);
      c.restore();
    }
  }

  function drawCard(c, id, repaint) {
    const card = CARDS[id], month = MONTHS[card.m - 1], theme = THEMES[card.m - 1];
    const [grade, gradeInk] = GRADES[card.k], variant = id % 4;
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round';
    const frame = FRAMES[card.tag === 'ao' ? 'blue' : card.k];
    paintFrame(c, frame, card.k === 'hikari');
    c.save();
    c.beginPath(); c.roundRect(4.8, 4.8, 90.4, 150.4, 4.8); c.clip();
    const illustration = loadArtwork(id, repaint);
    if (illustration) {
      c.drawImage(illustration, 0, 0, 100, 160);
    } else {
      paper(c, theme, variant);
      drawFallback(c, card, variant);
    }
    paintLabels(c, card, month, grade, gradeInk, frame, repaint);
    c.restore();
    frameStroke(c, 4.55, 4.9, frame.shadow, .85);
    frameStroke(c, 5.25, 4.5, frame.light + 'b8', .6);
    c.restore();
    return artwork.get(artworkUrl(id)).status;
  }

  function drawFallback(c, card, variant) {
    const hero = heroes[card.tag];
    if (hero) {
      if (card.tag !== 'tsuki') {
        at(c, -6, 37, .48, plants[card.m - 1], -.13);
        at(c, 60, 48, .52, plants[card.m - 1], .17);
      }
      oval(c, 51, 102, 33, 7, '#81507323');
      hero(c);
    } else if (card.m === 11 && card.k === 'kasu') {
      box(c, 14, 32, 72, 73, 17, '#6477a4');
      oval(c, 37, 53, 15, 9, '#a1b5d4'); oval(c, 62, 56, 17, 11, '#a1b5d4');
      fill(c, GOLD, 'M52 50L37 74H50L44 102L66 69H53Z', 1.8);
    } else {
      const plain = card.k === 'kasu';
      at(c, plain ? [-5, 2, 1, 9][variant] : 0, plain && variant === 3 ? -6 : 0, plain && variant === 3 ? .93 : 1,
        plants[card.m - 1], plain ? [-.08, .04, -.03, .045][variant] : 0);
      if (card.k === 'tan') ribbon(c, card.tag, card.m);
      else sparkle(c, 81 - variant*3, 49 + variant*2, .64);
    }
  }

  function paintLabels(c, card, month, grade, gradeInk, frame, repaint) {
    if (monthFontPending && repaint) monthFontListeners.add(repaint);
    const plate = loadImage('art/effects/plate.webp', repaint);
    box(c, 6, 7, 56, 24, 5, '#f6ecd8');
    if (plate) c.drawImage(plate, 5, 5, 58, 28);
    c.save();
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = '#33251e'; c.textBaseline = 'middle'; c.textAlign = 'center';
    c.font = `700 26px ${monthFont}`; c.fillText(String(card.m).padStart(2, '0'), 26, 20);
    c.font = `700 14px ${monthFont}`; c.fillText('月', 48, 21);
    c.restore();
    box(c, 72, 8, 20, 21, 7, frame.light);
    box(c, 73.1, 9.05, 17.8, 18.9, 6, card.tag === 'ao' ? '#393a82' : gradeInk);
    const shade = c.createLinearGradient(0, 120, 0, 156);
    shade.addColorStop(0, '#221a2200'); shade.addColorStop(.55, frame.shadow + 'cc'); shade.addColorStop(1, '#1e1517f5');
    c.fillStyle = shade; c.fillRect(4, 120, 92, 36);
    c.fillStyle = '#fff9ea'; c.textBaseline = 'middle'; c.textAlign = 'center';
    c.font = '800 15px sans-serif'; c.fillText(grade, 82, 19);
    c.font = `700 19px ${monthFont}`; c.fillText(month.flower, 50, 144);
    line(c, frame.light + 'bd', .65, 'M11 145H22 M78 145H89');
    fill(c, frame.light, 'M22 143.5L23.5 145L22 146.5L20.5 145Z M78 143.5L79.5 145L78 146.5L76.5 145Z');
  }

  function drawLordFace(c, month, repaint, folder = 'lords') {
    c.save();
    c.clearRect(0, 0, 46, 46);
    const theme = THEMES[month];
    oval(c, 23, 23, 22.5, 22.5, theme[2]);
    c.beginPath(); c.arc(23, 23, 20, 0, Math.PI*2); c.clip();
    c.fillStyle = theme[0]; c.fillRect(0,0,46,46);
    // 主の肖像(art/lords/NN.webp、難しいでは art/lords-hard、鬼では art/lords-oni)。まだ無い月は、その月の札の絵で代える
    const portraitUrl = `art/${folder}/${String(month + 1).padStart(2, '0')}.webp?v=2`;
    const portrait = loadImage(portraitUrl, repaint);
    const portraitState = artwork.get(portraitUrl)?.status;
    const motif = LORDS[month].animal;
    const id = CARDS.find(card => card.tag === motif)?.id;
    if (portrait) {
      const w = portrait.naturalWidth, h = portrait.naturalHeight; // 顔のあたり(上の中ほど)を丸く切り抜く
      c.drawImage(portrait, w * .17, h * .1, w * .66, h * .66, 2, 2, 42, 42);
    }
    else if (portraitState === 'fallback') {
      const illustration = id == null ? null : loadArtwork(id, repaint);
      if (illustration) c.drawImage(illustration, 15, 5, 370, 370, 2, 2, 42, 42);
      else at(c, -4, -15, .54, heroes[motif]);
    }
    c.restore();
  }

  return { SUBJECTS, drawCard, drawLordFace, cup };
})();
