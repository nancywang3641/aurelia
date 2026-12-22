// ----------------------------------------------------------------
// [檔案] os_cafe_cookie.js
// 路徑：os_phone/os/os_cafe_cookie.js
// 職責：🍪 書咖後廚的餅乾檯：自己畫餅乾模 → 用糖霜筆畫圖案 → 放上烤盤 → 進烤箱。
//   後廚引擎（os_cafe_kitchen.js 的 _engine）開窗時 create(E) 一份，切到「餅乾」才交給這裡畫和接手指；離開這一檯 off() 把圖層放掉。
//   輪廓平滑、擋交叉、壓模、餅乾和糖霜的畫法是「糖霜彩繪」小樣原樣搬進來的（座標也照小樣：工作台 520×396、一片餅乾 160 格寬），
//   這裡只把整片重畫的底先存成圖層：一片餅乾有五千多顆粉粒，每動一下都重畫會卡。
//   一片餅乾＝{ p 輪廓點, name 模的名字, art 一筆一筆 }；一筆＝{ id, col, w, p }（線）或 { id, ps:[[x,y,種子]] }（別檯的料，一塊一塊放）。
//   放上烤盤的點一下拿回來改，改完放回原位，別片不動；烤過就不能再改。
//   畫面零件的樣式在 css/os_cafe_cookie.css（ock-ck-），其他沿用後廚的 ock-。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const pi = Math.PI, DW = 520, DH = 396, MAX = 8;
    // 八色糖霜（id 對後廚的 TASTE）
    const ICE = [['ic_choco', '巧克力', '#52281e'], ['ic_milk', '牛奶', '#fffcdf'], ['ic_straw', '草莓', '#ff9098'], ['ic_rasp', '覆盆莓', '#dc3d54'],
        ['ic_lemon', '檸檬', '#ffdb53'], ['ic_matcha', '抹茶', '#79b865'], ['ic_blue', '藍莓', '#66b3de'], ['ic_taro', '芋泥', '#b391de']];
    const TRAY = ICE.map(([id, name, col]) => ({ id, name, kind: 'ice', col }));

    // ── 輪廓 ──
    const xy = (a, r) => [Math.cos(a) * r, Math.sin(a) * r], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const PRESETS = {
        '貓咪': [[-60, -26], [-59, -74], [-46, -77], [-17, -54], [0, -56], [17, -54], [46, -77], [59, -74], [60, -26], [72, 13], [51, 50], [0, 62], [-51, 50], [-72, 13]],
        '兔子': [[-49, -18], [-60, -68], [-48, -101], [-23, -89], [-8, -27], [8, -27], [23, -89], [48, -101], [60, -68], [49, -18], [70, 21], [49, 60], [0, 73], [-49, 60], [-70, 21]],
        '愛心': [[0, -35], [30, -57], [63, -50], [75, -14], [53, 28], [0, 73], [-53, 28], [-75, -14], [-63, -50], [-30, -57]],
        '小花': Array.from({ length: 18 }, (_, i) => xy(pi * i / 9 - pi / 2, i % 3 === 0 ? 48 : 73)),
        '星星': Array.from({ length: 10 }, (_, i) => xy(pi * i / 5 - pi / 2, i % 2 ? 39 : 84)),
    };
    const HAND = '手繪';
    function bounds(p) { const x = p.map(a => a[0]), y = p.map(a => a[1]), x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y); return [(x0 + x1) / 2, (y0 + y1) / 2, Math.max(1, x1 - x0), Math.max(1, y1 - y0)]; }
    function fit(p, w, h = w) { const [cx, cy, bw, bh] = bounds(p), z = Math.min(w / bw, h / bh); return p.map(([x, y]) => [(x - cx) * z, (y - cy) * z]); }
    const template = (n) => fit(PRESETS[n], 316, 265).map(([x, y]) => [260 + x, 198 + y]);
    function contour(p) {
        const z = new Path2D(), n = p.length; z.moveTo(...p[0]);
        for (let i = 0; i < n; i++) {
            const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n], k = Math.min(.155, dist(b, c) / Math.max(dist(a, c), dist(b, d), 1) * .46);
            z.bezierCurveTo(b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k, c[0] - (d[0] - b[0]) * k, c[1] - (d[1] - b[1]) * k, ...c);
        }
        z.closePath(); return z;
    }
    function segdist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], v = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return dist(p, [a[0] + dx * v, a[1] + dy * v]); }
    function reduce(p, eps) {
        let j = -1, m = eps; for (let i = 1; i < p.length - 1; i++) { const d = segdist(p[i], p[0], p[p.length - 1]); if (d > m) { j = i; m = d; } }
        return j < 0 ? [p[0], p[p.length - 1]] : reduce(p.slice(0, j + 1), eps).slice(0, -1).concat(reduce(p.slice(j), eps));
    }
    const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const areaOf = (p) => Math.abs(p.reduce((n, a, i) => n + cross([0, 0], a, p[(i + 1) % p.length]), 0));
    function valid(p) {
        if (p.length < 3) return false;
        for (let i = 0; i < p.length; i++) {
            const a = p[i], b = p[(i + 1) % p.length];
            for (let j = i + 2; j < p.length; j++) {
                const c = p[j], d = p[(j + 1) % p.length];
                if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return false;
            }
        }
        return areaOf(p) > 700;
    }

    // ── 畫法 ──
    let seed = 9; const rand = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
    function dot(c, x, y, r, f, h = r) { c.beginPath(); c.ellipse(x, y, r, h, 0, 0, pi * 2); c.fillStyle = f; c.fill(); }
    function ramp(c, y, yy, cols) { const g = c.createLinearGradient(0, y, 0, yy); cols.forEach((s, i) => g.addColorStop(i / (cols.length - 1), s)); return g; }
    function line(c, path, color, width) { c.strokeStyle = color; c.lineJoin = 'round'; c.lineWidth = width; c.stroke(path); }
    function fill(c, path, col) { c.fillStyle = col; c.fill(path); }
    function specks(c, n, w, h, col, r) { for (let i = 0; i < n; i++) dot(c, (rand() - .5) * w, (rand() - .5) * h, .25 + rand() * r, col); }
    function box(c, x, y, w, h, r, color) { c.beginPath(); c.roundRect(x, y, w, h, r); if (color) { c.fillStyle = color; c.fill(); } }
    function board(c) {   // 木桌＋擀開的麵團（原點在正中央）
        for (let i = -3; i < 3; i++) {
            const y = 66 * i; c.fillStyle = ramp(c, y, y + 66, [i % 2 ? '#bf8454' : '#c58f5f', '#dea86e', '#cf955c', '#bb8050']); c.fillRect(-260, y, 520, 66);
            for (let j = 0; j < 22; j++) { const a = y + rand() * 65; c.beginPath(); c.moveTo(-260, a); c.bezierCurveTo(-100, a - 9 * rand(), 130, a + rand() * 9, 260, a); c.strokeStyle = '#79432019'; c.lineWidth = .35 + rand(); c.stroke(); }
        }
        specks(c, 4900, 520, 396, '#fffbea40', .83);
        for (let j = 0; j < 12; j++) { const a = j * pi / 6; c.save(); c.translate(Math.cos(a) * 224, Math.sin(a) * 168); specks(c, 95, 93, 67, '#fffbee66', 1.4); c.restore(); }
        const dough = contour(Array.from({ length: 32 }, (_, i) => [Math.cos(i * pi / 16) * (220 + 10 * rand()), Math.sin(i * pi / 16) * (170 + 12 * rand())]));
        c.shadowColor = '#60341499'; c.shadowBlur = 16; c.shadowOffsetY = 15; fill(c, dough, '#a85d29'); c.shadowColor = 'transparent'; c.translate(0, -5); line(c, dough, '#a76532', 3); fill(c, dough, ramp(c, -180, 180, ['#f9cd82', '#e9a956'])); c.translate(0, -4);
        fill(c, dough, ramp(c, -172, 172, ['#ffe2a4', '#ffda8f', '#f2bc6c'])); line(c, dough, '#fff0c379', 2);
        c.clip(dough); specks(c, 12500, 480, 384, '#9553281c', .5); specks(c, 4800, 480, 386, '#fff8c84a', .85); specks(c, 480, 455, 365, '#ab59252e', 1.1);
    }
    function paper(c) {   // 畫糖霜時墊的烘焙紙
        c.fillStyle = '#b88252'; c.fillRect(-260, -198, 520, 396);
        for (let j = -8; j < 8; j++) { c.fillStyle = '#ffe4a514'; c.fillRect(-260, j * 27, 520, 1); }
        c.rotate(-.035); c.shadowColor = '#5c2c18a8'; c.shadowBlur = 14; c.shadowOffsetY = 5;
        box(c, -240, -183, 480, 366, 14, '#fff0cd'); c.shadowColor = 'transparent'; specks(c, 5900, 470, 361, '#9f5b2914', .53);
        c.setLineDash([4, 5]); c.strokeStyle = '#cc9a6899'; c.strokeRect(-231, -174, 462, 348); c.setLineDash([]);
        for (let i = 0; i < 52; i++) { const a = rand() * pi * 2, r = 177 + rand() * 44, [x, y] = xy(a, r); if (Math.abs(y) < 165) dot(c, x, y, rand() * 2.2 + .3, '#c48140a6'); }
    }
    function pipe(c, s) {   // 一筆糖霜：陰影、糖霜、上緣一道亮
        c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
        const path = new Path2D(), q = s.p; path.moveTo(...q[0]);
        for (let i = 1; i < q.length - 1; i++) { const a = q[i], b = q[i + 1]; path.quadraticCurveTo(...a, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
        path.lineTo(...q[q.length - 1]);
        const coat = (color, w, y, x = 0) => { c.save(); c.translate(x, y); if (q.length === 1) dot(c, ...q[0], w * .5, color); else line(c, path, color, w); c.restore(); };
        coat('#722b1860', s.w * 1.08, .8); coat(s.col, s.w, 0);
        if (q.length === 1) coat('#ffffff57', s.w * .25, -s.w * .23, -s.w * .18); else coat('#fff7da39', s.w * .24, -s.w * .22);
        c.restore();
    }
    const PK = .67;   // 別檯的料放到餅乾上：引擎一塊料的大小 → 餅乾座標
    function lay(c, items, E, baked) { for (const s of items) { if (s.p) pipe(c, s); else s.ps.forEach(q => E.drawAny(c, E.tool(s.id), q[0], q[1], PK, q[2], baked)); } }
    function cookie(c, pts, dim, art, E, baked) {   // 一片餅乾，中心在原點、長邊 dim
        c.save(); c.scale(dim / 160, dim / 160);
        const path = contour(fit(pts, 160)); c.shadowColor = '#66371d80'; c.shadowBlur = 10; c.shadowOffsetY = 8;
        const dark = baked === 'burnt'; fill(c, path, dark ? '#2f160a' : '#914719'); c.shadowColor = 'transparent';
        for (let i = 6; i >= 0; i--) { c.save(); c.translate(0, i); line(c, path, dark ? (i > 4 ? '#3a1c0e' : '#5b3018') : i > 4 ? '#a4541e' : '#ce7325', 4); c.restore(); }
        fill(c, path, ramp(c, -80, 80, ['#f5b558', '#e99839'])); c.clip(path); line(c, path, '#b9541544', 15); line(c, path, '#ac4a1366', 7); line(c, path, '#9b401382', 3);
        seed = 25; specks(c, 3200, 185, 185, '#a3451435', .66); specks(c, 1800, 180, 180, '#fff2a75e', .74);
        for (let i = 0; i < 85; i++) { const x = (rand() - .5) * 168, y = (rand() - .5) * 168, k = .48 + rand() * .86; dot(c, x, y + .8, k, '#ffe199a6'); dot(c, x, y, k, '#ae53198a'); }
        if (baked === 'raw') { c.globalAlpha = .42; fill(c, path, '#fff0cc'); c.globalAlpha = 1; }        // 沒熟：白白的
        if (baked === 'burnt') { c.globalAlpha = .6; fill(c, path, '#2c1409'); c.globalAlpha = 1; }        // 焦：整片發黑，糖霜也跟著變暗
        if (art && art.length) lay(c, art, E, baked);
        if (baked === 'burnt') { c.globalAlpha = .3; fill(c, path, '#2c1409'); c.globalAlpha = 1; }
        c.restore();
    }
    const SPOTS = [[], [[0, 0, 151]], [[-46, 0, 88], [46, 0, 88]], [[0, -41, 82], [-44, 33, 82], [44, 33, 82]], [[-40, -39, 76], [40, -39, 76], [-40, 39, 76], [40, 39, 76]]];
    function spots(n) { return SPOTS[n] || [[0, 0, 62]].concat(Array.from({ length: n - 1 }, (_, i) => [...xy(pi * 2 * i / (n - 1) - pi / 2, 67), n > 7 ? 54 : 60])); }
    function plate(c, list, E, baked) {   // 裝盤：盤子半徑 121
        dot(c, 0, 3, 121, '#b39571'); dot(c, 0, 0, 121, ramp(c, -110, 100, ['#fffef7', '#f5e9cd'])); dot(c, 0, 0, 114, '#78958a'); dot(c, 0, 0, 112, '#fffcf2');
        for (let i = 0; i < 64; i++) dot(c, ...xy(pi * i / 32, 106), 1.6, '#9aaa89');
        dot(c, 0, 0, 100, '#d2c6a9'); dot(c, 0, 0, 99, ramp(c, -100, 80, ['#e0d4bd', '#faf5e7', '#fffefb']));
        spots(list.length).forEach(([x, y, d], i) => { c.save(); c.translate(x, y); cookie(c, list[i].p, d, list[i].art, E, baked); c.restore(); });
        for (let i = 0; i < 14; i++) { const a = rand() * 6.28; dot(c, ...xy(a, 79 + rand() * 16), .6 + rand() * 1.57, '#cb863f'); }
    }
    function sheet(c, list, E) {   // 送進烤箱前：整盤排好（原點在正中央，400×300）
        box(c, -186, -124, 372, 256, 20, '#62412a'); box(c, -186, -130, 372, 256, 20, '#906040'); box(c, -176, -120, 352, 236, 13, '#e9cfa5');
        c.fillStyle = ramp(c, -120, 116, ['#f3dcb4', '#ffecc8']); box(c, -172, -115, 344, 229, 11); c.fill();
        const n = list.length, cols = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : 4, rows = Math.ceil(n / cols), w = 336 / cols, h = 220 / rows, d = Math.min(w, h, 190) * .84;
        list.forEach((k, i) => { const r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols); c.save(); c.translate((i % cols - (inRow - 1) / 2) * w, (r - (rows - 1) / 2) * h - 4); cookie(c, k.p, d, k.art, E); c.restore(); });
    }

    // ================================================================
    // 一個後廚窗口一份
    // ================================================================
    //   E：doc、$(id)、tools（工具列那一格）、W、H、dpr()、touch(ms)、hint(字)、tool(id)、surfTool(料)、drawAny、nouse(料)、slider(設定)、pick()、busy()、snapping()、tray()、act()
    function create(E) {
        const doc = E.doc, W = E.W, H = E.H, SX = DW / W, OY = (DH - H * SX) / 2;
        const el = E.$('cookie'), foot = E.$('ckTray'), side = el.parentElement;
        const PEN0 = 5;
        let phase, points, selected, mode, sym, op, hist;            // 壓模
        let art, past, live, mirror, width = PEN0;                   // 糖霜
        let list = [], cur = -1, dirty = false;                      // 烤盤；cur＝拿回來改的是第幾片，dirty＝手上這片還沒放上去
        const kept = new Map(), hit = doc.createElement('canvas').getContext('2d');   // kept＝換回壓模再回來，同一個形狀的圖案還在
        const L = { px: 0 };                                         // 圖層：board、paper、bare（紙＋素餅乾）、done（再加畫好的）、still（烤盤／裝盤那張）

        // ── 圖層 ──
        function layer(k, draw) {
            const px = E.dpr(); if (L.px !== px) { drop(); L.px = px; }
            if (!L[k]) { const cv = L[k] = doc.createElement('canvas'); cv.width = W * px; cv.height = H * px; const c = cv.getContext('2d'); c._px = px; draw(c, px); }
            return L[k];
        }
        function drop(...ks) { (ks.length ? ks : ['board', 'paper', 'bare', 'done', 'still']).forEach(k => { if (L[k]) { L[k].width = L[k].height = 0; L[k] = null; } }); }
        const desk = (c, px, dy = 198) => { c.scale(px / SX, px / SX); c.translate(260, dy - OY); };   // 小樣的座標，原點搬到正中央
        const slab = (c, px, draw) => {   // 工作台：圓角一塊板、底下露一點厚度
            c.save(); c.scale(px / SX, px / SX); box(c, 3, 12, 514, 376, 18, '#7a4629'); c.beginPath(); c.roundRect(3, 3, 514, 378, 18); c.clip();
            c.translate(260, 198 - OY); draw(c); c.restore();
        };
        const boardCv = () => layer('board', (c, px) => { seed = 9; slab(c, px, board); });
        const paperCv = () => layer('paper', (c, px) => { seed = 9; slab(c, px, paper); });
        const bareCv = () => layer('bare', (c, px) => { c.drawImage(paperCv(), 0, 0); c.save(); desk(c, px, 193); cookie(c, points, 310, null, E); c.restore(); });
        const doneCv = () => layer('done', (c, px) => { c.drawImage(bareCv(), 0, 0); inCookie(c, px, () => lay(c, live ? art.slice(0, -live.n) : art, E)); });
        function inCookie(c, px, draw) { c.save(); desk(c, px, 193); c.scale(310 / 160, 310 / 160); c.clip(contour(fit(points, 160))); draw(); c.restore(); }

        // ── 畫面 ──
        function render(c, baked) {
            const px = E.dpr();
            if (baked || phase === 'sheet') {
                c.drawImage(layer('still', (g) => { g.scale(px, px); g.translate(W / 2, H / 2 - 2); if (baked) { g.scale(1.17, 1.17); plate(g, list, E, baked); } else sheet(g, list, E); }), 0, 0, W, H); return;
            }
            if (phase === 'ice') {
                c.drawImage(doneCv(), 0, 0, W, H);
                if (live) inCookie(c, 1, () => lay(c, art.slice(-live.n), E));
                if (mirror && !live && !E.snapping()) { c.save(); desk(c, 1, 193); c.setLineDash([4, 5]); line(c, new Path2D('M0 -168V168'), '#73412760', 1); c.restore(); }
                return;
            }
            c.drawImage(boardCv(), 0, 0, W, H);
            c.save(); c.scale(1 / SX, 1 / SX); c.translate(0, -OY); mould(c); c.restore();
        }
        function mould(c) {
            const ui = !E.snapping();
            if (sym && ui) { c.save(); c.setLineDash([5, 6]); line(c, new Path2D('M260 14V380'), '#875c37a8', 1.8); c.restore(); }
            if (op && op.trace) {
                const t = op.trace; c.beginPath(); c.moveTo(...t[0]); for (const p of t) c.lineTo(...p); c.strokeStyle = '#79421e'; c.lineCap = 'round'; c.lineWidth = 4; c.stroke();
                if (sym) { c.beginPath(); for (const p of t) c.lineTo(520 - p[0], p[1]); c.strokeStyle = '#79421e88'; c.stroke(); } dot(c, ...t[0], 5, 'white'); return;
            }
            const path = contour(points);
            c.save(); if (mode === 'draw' && ui) c.globalAlpha = .37;
            c.save(); c.translate(0, 7); c.shadowOffsetY = 6; c.shadowBlur = 13; c.shadowColor = '#68330999'; line(c, path, '#713f26', 10); c.shadowColor = 'transparent'; line(c, path, '#c78b40', 6); c.restore();
            for (let i = 6; i > 0; i--) { c.save(); c.translate(0, i); line(c, path, ramp(c, 50, 350, ['#727779', '#bdb7ac', '#79756f', '#594f43']), 8); c.restore(); }
            line(c, path, '#735846', 10); line(c, path, '#fffde6', 8); line(c, path, ramp(c, 78, 310, ['#a8a99f', '#fafaff', '#a3b3b7', '#fffef3', '#a1998a']), 5);
            if (mode === 'edit' && ui) points.forEach(([x, y], i) => { dot(c, x, y + 1, 7, '#63371887'); dot(c, x, y, 6.5, '#71391f'); dot(c, x, y, 5, op && op.i === i ? '#ff9a39' : '#fffcdd'); });
            c.restore();
        }

        // ── 右邊（窄的時候在下面）那一欄 ──
        const SVG = {
            draw: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 15L17 2L22 7L9 20L2 22Z M14 5L19 10M4 15L9 20"/></svg>',
            edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="17" r="3"/><circle cx="19" cy="6" r="3"/><path d="M8 17Q17 17 18 9M5 14V4H15"/></svg>',
            sym: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M8 5L2 18H8ZM16 5L22 18H16Z"/></svg>',
        };
        const thumbCv = (p, a, w = 150, h = 144, d = 116) => { const cv = doc.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); c._px = 1; c.translate(w / 2, h / 2 - 4); cookie(c, p, d, a, E); return cv; };
        function firstBuild() {   // 五個預設模的小圖只畫一次
            el.innerHTML = '<div class="ock-ck-moulds"></div><div class="ock-ck-plate"><b>出爐預覽</b><canvas width="400" height="400" aria-hidden="true"></canvas></div>';
            const box5 = el.firstChild;
            Object.keys(PRESETS).forEach(n => { const b = doc.createElement('button'); b.type = 'button'; b.dataset.mould = n; b.append(thumbCv(template(n), null, 100, 96, 77), n); box5.append(b); });
            foot.innerHTML = '<div class="ock-ck-list"></div><button type="button" class="ock-ck-go"></button>';
        }
        function preview() {   // 電腦寬才有位子放的那張盤子；窄的時候不畫
            const cv = el.querySelector('.ock-ck-plate canvas'); if (phase !== 'mould' || !cv || !cv.offsetWidth || (op && op.trace)) return;
            const c = cv.getContext('2d'); c._px = 1; c.setTransform(1.6, 0, 0, 1.6, 200, 200); c.clearRect(-130, -130, 260, 260); plate(c, [{ p: points, art: null }], E);
        }
        function tools() {   // 手上這一步的工具
            const t = E.tools; t.innerHTML = ''; t.hidden = phase === 'sheet' || E.busy(); if (t.hidden) return;
            const btn = (k, name, on, svg) => '<button type="button" data-ck="' + k + '"' + (on == null ? '' : ' aria-pressed="' + on + '"') + '>' + (svg || '') + name + '</button>';
            if (phase === 'mould') t.innerHTML = '<div class="ock-noz">' + btn('draw', '徒手畫', mode === 'draw', SVG.draw) + btn('edit', '拉點修形', mode === 'edit', SVG.edit) + btn('sym', '對稱', sym, SVG.sym) + '</div>';
            else {
                t.innerHTML = '<div class="ock-noz">' + btn('pair', '對稱', mirror, SVG.sym) + btn('wipe', '擦乾淨') + btn('back', '換餅乾模') + '</div>';
                const r = E.tool(E.pick()), s = kindOf(r);
                if (s && s.line) E.slider({ name: r.name, what: '粗細', min: 1, max: 16, step: .5, w: 70, h: 36, reset: '重設', get: () => width, set: v => { width = v || PEN0; }, text: v => String(v),
                    draw: (c, v) => { c.translate(35, 18); c.scale(.92, .92); pipe(c, { col: s.col, w: v * 1.9, p: Array.from({ length: 15 }, (_, i) => [i * 3.6 - 25, Math.sin(i * .55) * 7]) }); } });
            }
            E.hint(tip());
        }
        function strip() {   // 烤盤那一排＋大按鈕
            const box8 = foot.firstChild, go = foot.lastChild, full = list.length >= MAX && cur < 0;
            box8.innerHTML = '';
            list.forEach((k, i) => {
                const b = doc.createElement('button'); b.type = 'button'; b.dataset.at = i; b.setAttribute('aria-label', '改第 ' + (i + 1) + ' 片'); b.setAttribute('aria-pressed', i === cur);
                b.append(k.cv || (k.cv = thumbCv(k.p, k.art)));
                if (i === cur) b.insertAdjacentHTML('beforeend', '<i class="fa-solid fa-xmark" data-off title="拿掉這片"></i>');
                box8.append(b);
            });
            const on = box8.children[cur < 0 ? list.length - 1 : cur]; if (on) box8.scrollLeft = on.offsetLeft - 40;
            go.innerHTML = phase === 'mould' ? '壓好，畫糖霜' : cur >= 0 ? '放回烤盤' : '放上烤盤';
            go.disabled = phase === 'ice' && full;
        }
        function ui(msg) {   // 換步驟、換形狀之後整欄重排
            side.dataset.ck = phase;
            el.querySelectorAll('[data-mould]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mould === selected));
            tools(); strip(); preview(); if (msg) E.hint(msg); E.touch();
        }
        function tip() {
            if (phase === 'mould') return mode === 'draw' ? (sym ? '從中線上方畫半邊，畫回中線就收口。' : '在麵團上畫一圈，放手就收口。') : (sym ? '拖白點修形，另一側跟著動。' : '拖白點修形，點銀邊加點。');
            const r = E.tool(E.pick()), s = kindOf(r), n = r ? (r.kind === 'ice' ? (r.id === 'ic_choco' ? '巧克力筆' : r.name + '糖霜筆') : r.name) : '';
            if (!s) return '先在下面點一種糖霜。';
            return n + (mirror ? '：畫半邊，另一半同步。' : s.line ? '：點一下畫眼睛，拖動就能畫線。' : s.many ? '：點一下撒幾顆，拖著繼續撒。' : '：點一下放一個。');
        }

        // ── 壓模：畫、拉點 ──
        const symmetric = () => points.every(([x, y]) => points.some(a => dist(a, [520 - x, y]) < .1));
        function save(p = points, n = selected) { hist.push([p, n, sym]); if (hist.length > 42) hist.shift(); }
        function change(p, n) { save(); points = p; selected = n; mode = 'edit'; ui(); }
        const at = ([x, y]) => [Math.min(507, Math.max(13, x * SX)), Math.min(383, Math.max(13, y * SX + OY))];
        function finishTrace(t) {
            if (t.length < 4) return ui('畫大一點，讓輪廓圍成一片餅乾。');
            let p; const eps = Math.max(3, Math.max(...bounds(t).slice(2)) * .022);
            if (sym) {
                const half0 = reduce(t.map(([x, y]) => [260 + Math.abs(x - 260), y]), eps); half0[0][0] = 260; half0[half0.length - 1][0] = 260;
                const half = half0.slice(1, -1).filter(q => q[0] > 266); p = [half0[0], ...half, half0[half0.length - 1], ...half.slice().reverse().map(([x, y]) => [520 - x, y])];
            } else { while (t.length > 4 && dist(t[0], t[t.length - 1]) < eps * 1.8) t.pop(); p = reduce([...t, t[0]], eps).slice(0, -1); }
            if (!valid(p)) return ui('輪廓太小或線條交叉了，再畫一圈試試。');
            change(fit(p, 308, 255).map(([x, y]) => [x + 260, y + 198]), HAND);
        }
        function mouldDown(q, id) {
            if (mode === 'draw') { op = { id, trace: [q] }; return true; }
            let best = 25, i = -1; points.forEach((a, j) => { if (dist(q, a) < best) { best = dist(q, a); i = j; } });
            const p = points.map(v => v.slice()), name = selected; let added = false;
            if (i < 0) {
                let edge = -1; points.forEach((a, j) => { const d = segdist(q, a, points[(j + 1) % points.length]); if (d < best) { best = d; edge = j; } });
                if (edge < 0) return false;
                i = edge + 1; points.splice(i, 0, q); added = true;
            }
            let twin = -1;
            if (sym) {
                const [x, y] = points[i], target = [520 - x, y];
                if (Math.abs(x - 260) < 3) { twin = i; points[i][0] = 260; }
                else if (added) { let k = -1, m = Infinity; points.forEach((a, j) => { const d = segdist(target, a, points[(j + 1) % points.length]); if (d < m) { m = d; k = j; } }); if (k >= 0) { points.splice(k + 1, 0, target); twin = k + 1; if (twin <= i) i++; } }
                else twin = points.findIndex((v, j) => j !== i && dist(v, target) < 8);
            }
            op = { id, i, twin, q, p, name, added, base: points[i] }; return true;
        }
        function mouldMove(q) {
            if (op.trace) { if (dist(q, op.trace[op.trace.length - 1]) > 2) op.trace.push(q); return; }
            if (!op.added && dist(q, op.q) < 1) return;
            let x = op.base[0] + q[0] - op.q[0], y = op.base[1] + q[1] - op.q[1]; if (op.twin === op.i) x = 260;
            const r = Math.max(1, Math.hypot((x - 260) / 208, (y - 190) / 155)); x = 260 + (x - 260) / r; y = 190 + (y - 190) / r;
            points[op.i] = [x, y]; if (op.twin >= 0 && op.twin !== op.i) points[op.twin] = [520 - x, y];
        }
        function mouldUp(cancel) {
            const a = op; op = null;
            if (cancel) { if (a.p) points = a.p; return ui(); }
            if (a.trace) return finishTrace(a.trace);
            if (!valid(points)) { points = a.p; return ui('兩段輪廓交叉了，已回到上一步。'); }
            if (a.added || dist(a.base, points[a.i]) > .1) { save(a.p, a.name); selected = HAND; }
            ui();
        }

        // ── 糖霜 ──
        function kindOf(r) {   // 手上那樣料在餅乾上怎麼用：畫線、撒、放；用不到＝null
            if (!r) return null;
            if (r.kind === 'ice') return { line: true, col: r.col };
            if (r.grain) return { many: false };
            const t = E.surfTool(r); if (!t) return null;
            return t.kind === 'sauce' || t.kind === 'pipe' ? { line: true, col: t.col } : { many: t.kind === 'scatter' };
        }
        const spot = ([x, y]) => [(x * SX - 260) * 160 / 310, (y * SX + OY - 193) * 160 / 310];
        const keyOf = () => JSON.stringify(points);
        const drops = (q, n, r) => Array.from({ length: n }, () => [q[0] + (Math.random() - .5) * r, q[1] + (Math.random() - .5) * r, Math.random() * 1000]);
        const flip = (s) => s.p ? Object.assign({}, s, { p: s.p.map(q => [-q[0], q[1]]) }) : { id: s.id, ps: s.ps.map(q => [-q[0], q[1], q[2]]) };
        function iceDown(q, id) {
            const r = E.tool(E.pick()), s = kindOf(r);
            if (!s) { E.hint(r ? E.nouse(r) : '先在下面點一種糖霜。'); return false; }
            if (!hit.isPointInPath(contour(fit(points, 160)), ...q)) return false;
            doneCv();   // 先把畫好的存成底，手上這筆才疊得上去
            const a = s.line ? { id: r.id, col: s.col, w: width, p: [q] } : { id: r.id, ps: s.many ? drops(q, 4, 16) : [[q[0], q[1], Math.random() * 1000]] };
            const b = mirror && !(a.ps && !s.many && Math.abs(q[0]) < 6) ? flip(a) : null;
            live = { id, a, b, s, n: b ? 2 : 1, last: q }; past.push(art); if (past.length > 80) past.shift();
            art = b ? [...art, a, b] : [...art, a]; dirty = true; return true;
        }
        function iceMove(q) {
            const { a, b, s } = live;
            if (s.line) { if (dist(a.p[a.p.length - 1], q) < .65) return; a.p.push(q); if (b) b.p.push([-q[0], q[1]]); return; }
            if (!s.many || dist(live.last, q) < 8) return;
            live.last = q; const more = drops(q, 3, 15); a.ps.push(...more); if (b) b.ps.push(...more.map(z => [-z[0], z[1], z[2]]));
        }
        function iceUp() { const n = live.n; live = null; if (L.done) inCookie(L.done.getContext('2d'), L.px, () => lay(L.done.getContext('2d'), art.slice(-n), E)); }
        function setArt(a) { past.push(art); art = a; dirty = true; drop('done'); }
        function toIce(a) { phase = 'ice'; live = null; mirror = false; art = a || kept.get(keyOf()) || []; past = art.length ? [[]] : []; drop('bare', 'done', 'board'); }

        // ── 按鈕 ──
        function press() {   // 大按鈕：壓好 → 畫糖霜；畫好 → 放上烤盤
            if (E.busy()) return;
            if (phase === 'mould') { toIce(); dirty = true; ui(); return; }
            const k = { p: points.map(q => q.slice()), name: selected, art: art.slice() }, was = cur;
            if (cur >= 0) list[cur] = k; else if (list.length < MAX) list.push(k); else return;
            cur = -1; dirty = false;
            ui(was >= 0 ? '第 ' + (was + 1) + ' 片改好了。' : list.length >= MAX ? '烤盤滿了，可以送進烤箱。' : '第 ' + list.length + ' 片收好囉！換個模再做，或送進烤箱。');
        }
        function backToMould() { kept.set(keyOf(), art); phase = 'mould'; mode = 'edit'; live = null; cur = -1; drop('bare', 'done', 'paper'); ui(); }
        function pickUp(i) {   // 點烤盤上的一片：拿回來接著畫
            if (i === cur) return; const k = list[i]; if (!k) return;
            if (phase === 'ice') kept.set(keyOf(), art);
            points = k.p.map(q => q.slice()); selected = k.name; sym = false; hist = []; cur = i; toIce(k.art.slice()); dirty = false; ui('第 ' + (i + 1) + ' 片拿回來了，改好按「放回烤盤」。');
        }
        E.tools.addEventListener('click', (e) => {
            const b = e.target.closest('[data-ck]'); if (!b || !side.dataset.ck || E.busy()) return; const k = b.dataset.ck;
            if (k === 'draw') mode = 'draw';
            else if (k === 'edit') { mode = 'edit'; if (!symmetric()) sym = false; }
            else if (k === 'sym') { sym = !sym; if (sym && !symmetric()) mode = 'draw'; }
            else if (k === 'pair') mirror = !mirror;
            else if (k === 'wipe') { if (!art.length) return; setArt([]); }
            else if (k === 'back') return backToMould();
            tools(); E.touch();
        });
        el.addEventListener('click', (e) => { const b = e.target.closest('[data-mould]'); if (b && !E.busy()) { sym = false; change(template(b.dataset.mould), b.dataset.mould); } });
        foot.addEventListener('click', (e) => {
            if (E.busy()) return;
            if (e.target.closest('.ock-ck-go')) return press();
            const b = e.target.closest('[data-at]'); if (!b) return;
            if (e.target.closest('[data-off]')) { list.splice(+b.dataset.at, 1); cur = -1; dirty = false; ui('拿掉了，烤盤上還有 ' + list.length + ' 片。'); return; }
            pickUp(+b.dataset.at);
        });

        // ── 給引擎 ──
        const all = () => phase === 'ice' && dirty ? (cur >= 0 ? list.map((k, i) => i === cur ? { p: points, name: selected, art } : k) : list.length < MAX ? list.concat({ p: points, name: selected, art }) : list) : list;   // 手上畫到一半的也算
        return {
            init() { if (!foot.firstChild) firstBuild(); phase = 'mould'; points = template('貓咪'); selected = '貓咪'; mode = 'edit'; sym = false; op = null; hist = []; art = []; past = []; live = null; mirror = false; list = []; cur = -1; dirty = false; kept.clear(); drop('bare', 'done', 'still'); ui(); },
            off() { if (!side.dataset.ck) return; delete side.dataset.ck; list = []; drop(); },
            render, tools, tip,
            down(q, id) { if (op || live) return false; return phase === 'mould' ? mouldDown(at(q), id) : phase === 'ice' ? iceDown(spot(q), id) : false; },
            move(q, id) { if (op && op.id === id) { mouldMove(at(q)); preview(); return true; } if (live && live.id === id) { iceMove(spot(q)); return true; } return false; },
            up(id, cancel) { if (op && op.id === id) mouldUp(cancel); else if (live && live.id === id) iceUp(); },
            undo() {
                if (op || live) return;
                if (phase === 'mould') { if (hist.length) { [points, selected, sym] = hist.pop(); mode = 'edit'; ui(); } }
                else if (past.length) { art = past.pop(); dirty = true; drop('done'); E.touch(); }
            },
            toOven() { list = all().map(k => ({ p: k.p.map(q => q.slice()), name: k.name, art: k.art.slice(), cv: k.cv })); cur = -1; dirty = false; phase = 'sheet'; drop(); ui(); },
            taken() { drop('still'); },   // 拿出烤箱：換成裝盤那張
            sum() {
                const ks = all(), ink = {}, pcs = {}; let heavy = 0;
                ks.forEach(k => {
                    let cov = 0;
                    k.art.forEach(s => {
                        if (!s.p) { pcs[s.id] = (pcs[s.id] || 0) + s.ps.length; return; }
                        let n = s.w; for (let i = 1; i < s.p.length; i++) n += dist(s.p[i], s.p[i - 1]);
                        ink[s.id] = (ink[s.id] || 0) + n; cov += n * s.w;
                    });
                    heavy = Math.max(heavy, cov / (areaOf(fit(k.p, 160)) / 2));
                });
                const names = Array.from(new Set(ks.map(k => k.name))), r = Math.round;
                const sig = (k) => k.p.map(q => r(q[0] / 4) + '.' + r(q[1] / 4)).join(' ') + '/' + k.art.map(s => s.id + (s.p ? s.w + ':' + s.p.filter((q, i) => i % 3 === 0).map(q => r(q[0] / 3) + '.' + r(q[1] / 3)).join(' ') : ':' + s.ps.map(q => r(q[0] / 4) + '.' + r(q[1] / 4)).join(' '))).join(';');
                const sigs = ks.map(sig);
                return { ink, pcs, key: sigs.join('|'), m: { n: ks.length, iced: ks.filter(k => k.art.length).length, kinds: new Set(sigs).size, heavy, hand: names.includes(HAND), noun: names.length > 1 ? '造型餅乾' : (names[0] === HAND ? '手作' : names[0] || '') + '餅乾' } };
            },
            icon(c, t) { c.save(); c.translate(20, 20); pipe(c, { col: t.col, w: 11, p: Array.from({ length: 13 }, (_, i) => [i * 2 - 12, Math.sin(i * .6) * 6]) }); c.restore(); },   // 料盤上的小圖（40×40）
        };
    }
    win.OS_CAFE_COOKIE = window.OS_CAFE_COOKIE = { create, TRAY, MAX, ICE };
})();
