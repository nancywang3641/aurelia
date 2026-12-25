// 整張地圖怎麼排、地面怎麼畫。單位 u＝1/150 公尺。圖都是雲上造城那套（outdoor.js），雲上 1 單位＝這裡 K 單位，全場同一個倍率，線才會一樣粗。
// 一家＝牧場在上、後院在下，左右同寬；規則裡的位置是百分比（farm_walk_core 的 SCENES），at() 直線換成世界座標，所以規則說站哪、畫面就站哪。
(function (root) {
  'use strict';
  const K = 4.5, SW = 2400, SH = 1350, GAP = 150, X0 = 260, Y0 = 200, LANE = 320, W = X0 * 2 + SW * 2 + LANE, H = Y0 + SH * 2 + GAP + 330, WHO = ['dan', 'aluo'], O = root.OUTDOOR, PAL = O.pal;
  const hx = w => X0 + WHO.indexOf(w) * (SW + LANE), sy = s => s === 'ranch' ? Y0 : Y0 + SH + GAP, at = (w, s, x, y) => [hx(w) + x * SW / 100, sy(s) + y * SH / 100];
  const back = (w, X, Y) => { const s = Y < Y0 + SH + GAP / 2 ? 'ranch' : 'yard'; return { s, x: (X - hx(w)) / SW * 100, y: (Y - sy(s)) / SH * 100 }; }, laneX = X0 + SW + LANE / 2, roadY = Y0 + SH * 2 + GAP + 130, stripY = Y0 + SH + GAP / 2 + 8;
  // 田的中心和前緣（百分比）；第 7、8 塊往外讓一點，不壓到隔壁
  const PLOT = [[29.6, 49], [48.8, 49], [68, 49], [29.6, 68.3], [48.8, 68.3], [68, 68.3], [11.6, 68.3], [86.4, 68.3]];
  const DOOR = { dan: 42.2, aluo: 37.6 };   // 門口在哪（百分比），走進走出和門前的小路都對這裡
  // 不會動的東西：[圖, 區, x%, 前緣 y%, 種類, 其他]。種類有寫的點得到；其他＝{ part 會變樣子的那幾樣, d 前後順序往後退多少, 其餘是圖的參數 }
  const COMMON = [['pond', 'yard', 15.5, 38, 0, { d: 230 }], ['y_shed', 'yard', 71, 32, 'shed'], ['y_bin', 'yard', 13.5, 48, 'bin', { part: 'bin' }], ['mailbox', 'yard', 58, 95.5], ['y_sign', 'yard', 39.6, 96, 'home', { part: 'sign' }], ['lamp', 'yard', 60.4, 33], ['y_trough', 'ranch', 20, 31, 'trough', { part: 'trough' }], ['y_water', 'ranch', 33, 28, 'water', { part: 'water' }], ['y_hay', 'ranch', 14, 68, 'hay', { part: 'hay' }], ['y_bin', 'ranch', 66, 80, 'bin', { part: 'bin' }], ['y_doghouse', 'ranch', 11.5, 47, 'doghouse', { part: 'doghouse' }], ['lamp', 'ranch', 74, 93.5]];
  const OWN = { dan: [['y_house_dan', 'yard', 45, 29.5, 'house', { part: 'house', d: 40 }], ['y_table', 'yard', 27, 92.6, 'house', { stage: 1, d: 66 }], ['y_table', 'yard', 27, 92.6, 'house', { stage: 2 }], ['y_cart', 'yard', 83, 23], ['bench', 'yard', 9, 90, 0, { d: 20 }], ['y_crates', 'yard', 80.2, 32]], aluo: [['y_house_aluo', 'yard', 45, 29.5, 'house', { part: 'house', d: 40 }], ['y_logs', 'yard', 27.4, 23], ['y_workbench', 'yard', 27.6, 33.5], ['y_fire', 'yard', 14.4, 92, 'house', { part: 'fire', d: 40 }], ['y_stump', 'yard', 6.8, 92], ['y_stump', 'yard', 22.2, 92, 0, { d: 30 }], ['y_crates', 'yard', 80.2, 32], ['bench', 'yard', 29.7, 93]] };
  const rng = s => () => { s = Math.imul(s ^ s >>> 15, 1 | s); s ^= s + Math.imul(s ^ s >>> 7, 61 | s); return ((s ^ s >>> 14) >>> 0) / 4294967296; }, hash = (x, y, z) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  // 籬笆：一整排一張圖；中間留門，門是花拱
  function fences(w, i) {
    const L = [], hor = (s, y, x0, x1) => { const p = at(w, s, (x0 + x1) / 2, y); L.push({ a: 'y_fenceh', o: { v: i, lv: Math.round((x1 - x0) * SW / 100 / K) }, x: p[0], y: p[1], r: (x1 - x0) * SW / 200 }); }, ver = (s, x, y0, y1) => { const p = at(w, s, x, y1); L.push({ a: 'y_fencev', o: { v: i, lv: Math.round((y1 - y0) * SH / 100 / K) }, x: p[0], y: p[1], d: 9999, up: (y1 - y0) * SH / 100 }); }, arch = (s, x, y, lv) => { const p = at(w, s, x, y); L.push({ a: 'y_arch', o: { lv }, x: p[0], y: p[1], d: 14 }); };
    hor('ranch', 4, 2, 98); ver('ranch', 2, 4, 97); ver('ranch', 98, 4, 97); hor('ranch', 97, 2, 44); hor('ranch', 97, 56, 98); arch('ranch', 50, 97, 2);
    hor('yard', 3, 2, 83); hor('yard', 3, 93, 98); arch('yard', 88, 3.4, 1); ver('yard', 2, 3, 97.5); ver('yard', 98, 3, 97.5); hor('yard', 97.5, 2, 45); hor('yard', 97.5, 55, 98); arch('yard', 50, 97.8, 1); return L;
  }
  const TR = { tree1: ['tree', 0], tree2: ['tree', 1], tree3: ['tree', 2], tree4: ['cherry', 0], pine: ['pine', 0], bush: ['bush', 1], bushF: ['bush', 0], rock: ['rock', 0] };
  const TREES = [['ranch', 5.5, 14, 'tree2'], ['ranch', 47, 13, 'tree1'], ['ranch', 94.6, 61, 'tree3', 94.6], ['ranch', 6, 90, 'bush'], ['ranch', 90, 92, 'bushF'], ['yard', 6, 14, 'tree1'], ['yard', 18, 13, 'tree4'], ['yard', 61.5, 14, 'pine'], ['yard', 5, 53, 'bushF'], ['yard', 95.5, 24, 'bush'], ['yard', 69.5, 93, 'bushF', 51.5], ['yard', 76, 95, 'tree3', 75]];
  function statics() {
    const L = [], r = rng(77), tree = (s, x, y, k) => L.push({ a: TR[s][0], o: { v: TR[s][1] }, x, y, k: k || 1, sw: 1 });
    WHO.forEach((w, i) => {
      COMMON.concat(OWN[w]).forEach(q => { const p = at(w, q[1], q[2], q[3]), e = q[5] || {}, o = { v: i }; if (e.stage) o.stage = e.stage; L.push({ a: q[0], o, part: e.part, x: p[0], y: p[1], d: e.d || 0, who: w, kind: q[4] || undefined, scene: q[1] }); }); fences(w, i).forEach(f => L.push(f));
      TREES.forEach((t, n) => { if (i && t[4] === 51.5) return; const p = at(w, t[0], i ? t[4] || 100 - t[1] : t[1], t[2]); if (i && ((t[0] === 'yard' && t[2] < 30 && t[1] !== 61.5) || (t[0] === 'ranch' && t[1] > 80 && t[2] < 80))) p[0] = at(w, t[0], t[1], 0)[0]; tree(i && t[3] === 'tree1' ? 'pine' : i && t[3] === 'tree4' ? 'tree2' : t[3], p[0], p[1], (.94 + r() * .14) * (t[1] === 95.5 ? .74 : 1)); });
    });
    // 外圍一圈樹、巷子裡的東西
    for (let x = 60; x < W; x += 250 + r() * 130) tree(['tree1', 'tree2', 'pine', 'tree3'][Math.floor(r() * 4)], x, 128 + r() * 30, .9 + r() * .2); for (let y = 420; y < H - 420; y += 330 + r() * 160) { tree(['tree2', 'tree1', 'bush'][Math.floor(r() * 3)], 110 + r() * 50, y, .9 + r() * .2); tree(['tree1', 'pine', 'bushF'][Math.floor(r() * 3)], W - 120 - r() * 50, y + 90, .9 + r() * .2); }
    const l = laneX; [['y_stall', l + 0, Y0 + SH + GAP + 420, 'stall'], ['lamp', l - 122, Y0 + 700], ['lamp', l + 122, Y0 + SH + GAP + 860], ['lamp', X0 + SW * .19, roadY - 84], ['lamp', X0 + SW * 1.75 + LANE, roadY - 84]].forEach(q => L.push({ a: q[0], o: {}, x: q[1], y: q[2], d: 0, kind: q[3], who: null })); [[l - 122, Y0 + 260, 'bush'], [l + 122, Y0 + 980, 'bushF'], [l - 122, Y0 + SH + GAP + 1000, 'bushF'], [l + 128, Y0 + 440, 'tree3']].forEach(q => tree(q[2], q[0], q[1], q[2] === 'tree3' ? .94 : .72));
    // 石頭有高度，跟大家一起排前後，不畫進地面（畫進地面的話，後面的柵欄會蓋到它身上）
    bedList().forEach(o => { if (o.id === 'rock') L.push({ a: 'rock', o: { v: o.v }, x: o.x, y: o.y, k: o.z, st: 1, d: 12 }); });
    // 樹、樹叢、石頭不騎在直的柵欄上：原本在哪一側就往那一側讓
    const clear = o => { const b = O.svg(o.a, { v: o.o.v, season: 0 }).box, l = b[0] * K * o.k, m = l + b[2] * K * o.k; for (const w of WHO) for (const f of [2, 98]) { const fx = at(w, 'yard', f, 0)[0]; if (o.y > Y0 && o.y < Y0 + SH * 2 + GAP && o.x + l < fx + 10 && o.x + m > fx - 10) o.x = o.x > fx ? fx + 10 - l : fx - 10 - m; } }; L.forEach(o => { if (o.sw || o.st) clear(o); });
    return L;
  }

  // ── 地面：照雲上 60-terrain.js 的顏色和畫法。g 已經套好鏡頭，只畫不會動的：草、路、散在草上的小東西
  const mix = O.mix, blob = (g, x, y, r, c, a) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, c + a); s.addColorStop(1, c + '00'); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); };
  // 路：全部的影子先畫、再畫邊、最後畫面，路口才不會有接縫。磚縫照座標亂數，跨塊也接得起來
  const N = []; WHO.forEach(w => { const p = (s, x, y) => at(w, s, x, y), dx = DOOR[w]; N.push([[p('ranch', 50, 82), [p('ranch', 50, 0)[0], stripY], [p('yard', 88, 0)[0], stripY], p('yard', 88, 30), p('yard', 80, 40)], 92], [[p('yard', 50, 112), p('yard', 50, 78), p('yard', 39.2, 78), p('yard', 39.2, 38), p('yard', dx, 33), p('yard', dx, 28)], 82], [[p('yard', 20.2, 44), p('yard', 20.2, 55), p('yard', 58.5, 55), p('yard', 78, 55), p('yard', 78, 42), p('yard', 72, 35)], 74], [[p('yard', 39.2, 78), p('yard', 14, 78)], 70], [[p('yard', 50, 78), p('yard', 85, 78), p('yard', 85, 83)], 70]); });
  N.push([[[-900, roadY], [W + 900, roadY]], 156], [[[laneX, roadY], [laneX, Y0 + 40]], 136]);
  function roads(g, se) {
    const C = PAL.road[se], run = (grow, dy, c) => { g.strokeStyle = c; N.forEach(r => { g.lineWidth = r[1] + grow; g.beginPath(); r[0].forEach((p, i) => i ? g.lineTo(p[0], p[1] + dy) : g.moveTo(p[0], p[1] + dy)); g.stroke(); }); };
    g.save(); g.lineCap = g.lineJoin = 'round'; run(26, 9, 'rgba(110,100,120,.16)'); run(20, 0, C[1]); run(0, 0, C[0]); g.strokeStyle = C[2]; g.lineWidth = 6; g.beginPath();
    N.forEach((r, k) => { for (let i = 1; i < r[0].length; i++) { const a = r[0][i - 1], b = r[0][i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L * r[1] / 6400); for (let j = 0; j < n; j++) { const t = (j + .5 + (hash(j, i, k) - .5) * .7) / n, o = (hash(j, i, k + 40) - .5) * (r[1] - 44), x = a[0] + (b[0] - a[0]) * t - (b[1] - a[1]) / L * o - 14, y = a[1] + (b[1] - a[1]) * t + (b[0] - a[0]) / L * o - 6; if (outb(x, y, 60)) continue; const w = 24 + hash(j, i, k + 80) * 20; g.moveTo(x, y); g.lineTo(x + w, y); g.moveTo(x + w * .5, y); g.lineTo(x + w * .5, y + 17); } } }); g.stroke(); g.restore();
  }
  // 小草、小花、小石頭：雲上的 tuft、wildflower、pebble。不長在路上和擺了東西的地方
  const seg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
  const busy = (x, y) => N.some(r => { for (let i = 1; i < r[0].length; i++) if (seg(x, y - 8, r[0][i - 1], r[0][i]) < r[1] / 2 + 26) return true; return false; }) || WHO.some(w => { const q = back(w, x, y); if (q.s !== 'yard' || q.x < 0 || q.x > 100) return false; return PLOT.some(p => Math.abs(q.x - p[0]) < 9.6 && q.y > p[1] - 15 && q.y < p[1] + 1.4) || (Math.abs(q.x - 45) < 13.6 && q.y < 30 && q.y > 4) || (q.x > 7 && q.x < 24 && q.y > 17 && q.y < 39); });
  let SC = null; const scatter = () => { if (SC) return SC; SC = []; const G2 = 150; for (let j = -4; j * G2 < H + 600; j++) for (let i = -5; i * G2 < W + 900; i++) for (let k = 0; k < 2; k++) { const h = hash(i * 3 + k, j * 5, 21), q = hash(i, j * 7 + k, 33); if (h > .36) continue; let x = (i + .1 + q * .8) * G2; const y = (j + .2 + hash(i + k, j, 5) * .7) * G2; if (busy(x, y)) continue; for (const w of WHO) for (const f of [2, 98]) { const fx = at(w, 'yard', f, 0)[0]; if (Math.abs(x - fx) < 54 && y > Y0 && y < Y0 + SH * 2 + GAP) x = fx + (x < fx ? -54 : 54); } const id = h < .18 ? 'tuft' : h < .31 ? 'wildflower' : 'pebble'; const v = Math.floor(q * 97) % (id === 'tuft' ? 4 : id === 'wildflower' ? 5 : 3); SC.push([x, front(id, v, 1, x, y), id, v]); } SC.sort((a, b) => a[1] - b[1]); return SC; };
  // 花叢：沿著籬笆的一叢叢野花。平常畫進地面；颱風時拿出來一叢一叢晃
  // 畫進地面的花草：站在橫柵欄前面的，往前挪到整叢都露出來（不然後面的柵欄會蓋到花）
  const HT = {}, front = (n, v, k, x, y) => { const h = (HT[n + v] || (HT[n + v] = -O.svg(n, { v, season: 0 }).box[1] * K)) * k; for (const w of WHO) if (x > at(w, 'yard', 2, 0)[0] - 40 && x < at(w, 'yard', 98, 0)[0] + 40) for (const [a, b] of [['ranch', 4], ['ranch', 97], ['yard', 3], ['yard', 97.5]]) { const f = at(w, a, 0, b)[1]; if (y > f && y - h < f) return f + h + 2; } return y; };
  let BL = null; const bedList = () => {
    if (BL) return BL; BL = []; const FL = { dan: [1, 0, 3, 2, 4, 1], aluo: [0, 3, 2, 'tuft', 'rock'] };
    WHO.forEach((w, wi) => { const r = rng(wi ? 41 : 23), put = (s, x, y) => { const p = at(w, s, x + (r() - .5) * 1.6, y + (r() - .5) * 1.4), c0 = FL[w][Math.floor(r() * FL[w].length)], c = c0 === 'rock' && s === 'yard' && y > 90 && x < 36 ? 'tuft' : c0, n = typeof c === 'number' ? 2 : 1; const q = []; for (let i = 0; i < n; i++) q.push({ x: p[0] + (i ? 34 + r() * 12 : -12), y: p[1] + (i ? -10 - r() * 10 : 0), id: n > 1 ? 'wildflower' : c, v: n > 1 ? c : Math.floor(r() * 3), z: 1.05 + r() * .3 }); // 整叢往院子裡挪，直的柵欄（2%、98%）不從身上穿過去
        const lo = at(w, s, 2, 0)[0] + 12, hi = at(w, s, 98, 0)[0] - 12, half = o => (o.id === 'rock' ? o.v === 2 ? 48 : 66 : 42) * o.z, L = Math.min(...q.map(o => o.x - half(o))), R = Math.max(...q.map(o => o.x + half(o))), dx = L < lo ? lo - L : R > hi ? hi - R : 0; q.forEach(o => { if (o.id === 'rock' && o.v === 2) o.z *= .7; o.x += dx; if (o.id !== 'rock') o.y = front(o.id, o.v, o.z, o.x, o.y); BL.push(o); }); };   // 高的那款石頭縮小，不擠到狗屋和乾草
      for (let x = 5; x < 96; x += wi ? 7 : 4.3) if ((x < 34 || x > 61) && !(x > 72 && x < 79)) put('yard', x, 94.6); [[4.6, 44], [4.4, 47], [4.6, 82], [95.6, 38], [95.8, 45], [95.6, 50], [95.6, 80], [95.4, 88]].forEach((q, i) => (!wi || i % 2) && put('yard', q[0], q[1])); for (let x = 9; x < 31; x += wi ? 8 : 5) put('yard', x, 9.6); for (let x = 65; x < 82; x += wi ? 8 : 5) put('yard', x, 9.4);
      for (let x = 9; x < 96; x += wi ? 10 : 6) if (Math.abs(x - 50) > 9 && Math.abs(x - 74) > 2.5) put('ranch', x, 94.4); for (let x = 9; x < 62; x += wi ? 12 : 8) put('ranch', x, 9); [[4.4, 24], [4.4, 60], [4.6, 76], [95.8, 46], [95.6, 72], [95.6, 82]].forEach(q => put('ranch', q[0], q[1])); });
    return BL.sort((a, b) => a.y - b.y);
  };
  // b＝這一塊的範圍，不在範圍裡的細碎東西就跳過；still(名字, 參數) 給拍好的小圖
  let VB = null; const outb = (x, y, m) => VB && (x < VB[0] - m || x > VB[2] + m || y < VB[1] - m || y > VB[3] + m);
  function ground(g, b, windy, se, still) {
    VB = b || null; g.fillStyle = PAL.grass[se]; g.fillRect(-9000, -9000, W + 18000, H + 18000);
    for (let j = -20; j * 230 < H + 4600; j++) for (let i = -5; i * 260 < W + 1200; i++) { const h = hash(i, j, 3), x = i * 260 + h * 300, y = j * 230 + hash(i, j, 4) * 160, r = 260 + h * 540; if (h > .34 || outb(x, y, r)) continue; blob(g, x, y, r, h < .17 ? '#ffffff' : '#7fa877', h < .17 ? '4a' : se === 3 ? '10' : '2a'); }
    // 牧場常踩的地方草比較淡
    WHO.forEach(w => [[40, 56, 620], [30, 38, 380], [74, 47, 420]].forEach(q => { const p = at(w, 'ranch', q[0], q[1]); if (outb(p[0], p[1], q[2])) return; g.save(); g.translate(p[0], p[1]); g.scale(1, .5); blob(g, 0, 0, q[2], mix(PAL.grass[se], se === 3 ? '#e3dccf' : '#f3e6b8', .75), 'aa'); g.restore(); }));
    roads(g, se); const put = (id, v, x, y, z) => { const p = still(id, v); if (p) g.drawImage(p.c, x + p.x * z, y + p.y * z, p.w * z, p.h * z); };
    scatter().forEach(s => { if (!outb(s[0], s[1], 90)) put(s[2], s[3], s[0], s[1], 1); }); bedList().forEach(o => { if (o.id !== 'rock' && !windy && !outb(o.x, o.y, 150)) put(o.id, o.v, o.x, o.y, o.z); });
  }
  const barnAt = w => at(w, 'ranch', 76, 37);
  root.WORLD = { K, DOOR, SW, SH, W, H, X0, Y0, GAP, LANE, WHO, hx, sy, at, back, PLOT, statics, ground, bedList, scatter, laneX, roadY, stripY, rng, hash, barnAt, STILL: [['tuft', 4], ['wildflower', 5], ['pebble', 3], ['rock', 3]] };
})(typeof window !== 'undefined' ? window : globalThis);
