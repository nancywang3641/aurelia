// ----------------------------------------------------------------
// [檔案] city_painter.js
// 路徑：os_phone/map/city_painter.js
// 職責：奧瑞亞預設世界的大地圖全部由程式畫成斜角 2.5D SVG（全城總覽＋進到一區的街區），放多大都利。
//   畫法照 Vproject 的住宅區 LAB（CITY_DISTRICT_SVG_LAB/src/district.js）：同一套比例（房子 9.5、街廓 84×44、巷 9、大路 15）、
//   同一套房子、屋頂、樹、公園、公寓、鐘樓、圓頂的畫法；這裡把它鋪到整座城（七區各自的個性）、加時段、加夜裡的燈。
//   投影：正交，yaw 30°、pitch 42°，光從左前上；平行的邊畫出來一定平行。
//   細節兩級：f＝看全城的大小（房子、屋頂、樹、路、大路虛線）、n＝放大（窗、門、煙囪、籬笆、巷子虛線、斑馬線）。
//     同一次產生、輸出兩份 SVG（svgs.far／svgs.mid），舞台照放大倍數換。
//   時段五種：同一份幾何，顏色照時段換；夜裡底色轉冷、窗戶一格格隨機亮、路燈一盞盞、霓虹、塔燈。
//   會動的（車、船、塔燈閃、噴泉）交給 map_image.js 的活動層：這裡輸出 live 座標表。
//   paintCity({ time }) → { svgs:{ far, mid }, w, h, pins:[{ id, x, y }], live }
//   paintDistrict(zone, { saved, portrait, time }) → { svgs:{ far, mid }, pins:[{ key, x, y }], cells, vw, vh, live }
//   設施放哪一格照 zone_painter 的積木規則（ZONE_PAINTER.layout，存檔 zone_cells:: 共用），只換畫法。
// ----------------------------------------------------------------
(function CITY_PAINTER_MAIN() {
    'use strict';
    const win = window.parent || window;
    const D2R = Math.PI / 180;

    // ---------- 小工具 ----------
    function hashStr(s) { let h = 2166136261; s = String(s || ''); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function rngOf(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    const h2r = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    const r2h = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
    const mix = (a, b, t) => { const A = h2r(a), B = h2r(b); return r2h(A.map((v, i) => v + (B[i] - v) * t)); };
    const mul = (h, f) => r2h(h2r(h).map(v => v * f));
    const f1 = v => Math.round(v * 10) / 10;
    const pip = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    function smooth(pts, closed, per) {   // Catmull-Rom 取樣
        const out = [], n = pts.length, k = per || 6;
        const P = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
        for (let i = 0; i < (closed ? n : n - 1); i++) {
            const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
            for (let s = 0; s < k; s++) {
                const t = s / k, t2 = t * t, t3 = t2 * t;
                out.push([0, 1].map(d => 0.5 * ((2 * p1[d]) + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
            }
        }
        if (!closed) out.push(pts[n - 1].slice());
        return out;
    }
    function offsetLine(pts, d, closed) {   // 折線往一側推 d（沿兩邊法線平均）
        const n = pts.length, out = [];
        for (let i = 0; i < n; i++) {
            const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[i], c = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
            let nx = 0, ny = 0;
            for (const [p, q] of [[a, b], [b, c]]) { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); if (!l) continue; nx += -dy / l; ny += dx / l; }
            const l = Math.hypot(nx, ny) || 1;
            out.push([b[0] + nx / l * d, b[1] + ny / l * d]);
        }
        return out;
    }
    // 多邊形掃描成格子遮罩（每 step 一格）：之後問「在不在裡面」只查表，不用每次跑 pip
    function mask(poly, step) {
        const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
        const x0 = Math.floor(Math.min(...xs)) - step, y0 = Math.floor(Math.min(...ys)) - step, W = Math.ceil((Math.max(...xs) - x0) / step) + 2, H = Math.ceil((Math.max(...ys) - y0) / step) + 2;
        const m = new Uint8Array(W * H);
        for (let r = 0; r < H; r++) {
            const y = y0 + (r + 0.5) * step, hits = [];
            for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y)) hits.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }
            hits.sort((a, b) => a - b);
            for (let h = 0; h + 1 < hits.length; h += 2) { const c0 = Math.max(0, Math.ceil((hits[h] - x0) / step - 0.5)), c1 = Math.min(W - 1, Math.floor((hits[h + 1] - x0) / step - 0.5)); for (let c = c0; c <= c1; c++) m[r * W + c] = 1; }
        }
        return (x, y) => { const c = Math.floor((x - x0) / step), r = Math.floor((y - y0) / step); return c >= 0 && r >= 0 && c < W && r < H && m[r * W + c] === 1; };
    }
    const area = pp => { let a = 0; for (let i = 0; i < pp.length; i++) { const p = pp[i], q = pp[(i + 1) % pp.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
    function alongPts(pts, step, phase) {
        const out = []; let acc = phase || 0;
        for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
            while (acc <= l) { const t = l ? acc / l : 0; out.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / (l || 1), dy: (b[1] - a[1]) / (l || 1) }); acc += step; }
            acc -= l;
        }
        return out;
    }

    // ---------- 時段 ----------
    //   白天是底；別的時段：先乘亮度、再往天色混。夜裡往冷的藍混得多（底色真的變冷，不是蓋一層黑），燈另外畫、不調色。
    const GRADE = {
        day: { k: 1, tint: '#ffffff', t: 0, sun: 1, lit: 0, lamp: 0 },
        morning: { k: 1, tint: '#ffd9b0', t: 0.12, sun: 0.92, lit: 0.05, lamp: 0 },
        dusk: { k: 0.84, tint: '#ff9a62', t: 0.24, sun: 0.7, lit: 0.22, lamp: 0.6 },
        night: { k: 0.6, tint: '#1b2c5c', t: 0.46, sun: 0.3, lit: 0.48, lamp: 1 },
        predawn: { k: 0.5, tint: '#262a58', t: 0.52, sun: 0.25, lit: 0.16, lamp: 0.85 },
    };
    const WATER = { day: ['#1f7fb4', '#1a6d9c', '#3a93c4'], morning: ['#3486b4', '#2c78a6', '#62a5c8'], dusk: ['#36628f', '#2d5580', '#cc8f6c'], night: ['#0f2a4c', '#0b2342', '#1d4170'], predawn: ['#152748', '#112140', '#283f66'] };
    const LAMP = '#ffc978', WINLIT = ['#ffcf7a', '#ffd88f', '#ffc56a', '#ffe0a6', '#ffcf7a', '#cfe1ff'];

    // ---------- 色票（照 LAB 住宅區取的；七區各自 5～6 個主色） ----------
    const PAL = {
        water: '#1f7fb4', grass: '#8ebd5c', lawn: '#9ac868', park: '#86b95a', hill: ['#86b85a', '#7cb054', '#72a64d'],
        asphalt: '#b4b7ba', asphaltDk: '#a9acb0', line: '#eef0f0', sidewalk: '#dcd8cf', curb: '#c9c5bb', plaza: '#e4ddcd', path: '#e9e1cf', pond: '#4fa3c9', hedge: '#6f9d4a',
        sand: '#e9dcb9', rock: '#9b9384', rockDk: '#7f786b', seawall: '#b9b2a3', seawallDk: '#8c8576',
        wall: ['#efe4cf', '#e6ddd0', '#f2ead9', '#dcd6cc'], glass: '#5f7f9e', door: '#7a5a43', chimney: '#b98d72',
        treeDk: ['#3d7a35', '#447f3a', '#36702f'], treeLt: ['#6aa648', '#73ac4c', '#62a043'], conifer: '#2f6b3a', trunk: '#6d5a44',
        outline: '#2a3038', shadow: 'rgba(28,48,40,0.24)',
    };
    const DIST = {
        A: { walls: ['#efe6d6', '#e6dac6', '#f4f1ea', '#d8c8b0', '#c99b7e'], roofs: ['#b3ada2', '#a8a296', '#9ea5ac'], glass: ['#4f86b8', '#3f74a6', '#5b95c6', '#3f8f9e'], podium: '#d9d3c6', hi: '#d4a640', midGlass: ['#5f7f9e', '#6b8aa6'] },
        B: { walls: ['#f2e0e7', '#e6ddf0', '#dcecec', '#f4e7d5'], roofs: ['#8a6f9e', '#c06c84', '#5e8aa8', '#d58a6a'], glass: ['#6a78a8'], hi: '#ff6ad5', neon: ['#ff4fb8', '#a66bff', '#3fd8ff', '#ffcf4f'] },
        C: { walls: ['#f3ead8', '#efe4cf', '#e9dfcc'], roofs: ['#d8744a', '#c8735a', '#b9603f', '#d99b6c'], glass: ['#6f8fae'], hi: '#d98a3d' },
        D: { walls: ['#faf7f0', '#f3eee4', '#f1e8d6'], roofs: ['#b8643f', '#c47a4a', '#a85a3a', '#9a6a48'], glass: ['#6f9ac4'], hi: '#c9a24a' },   // 象牙高地：米白石牆、暖色屋頂
        E: { walls: PAL.wall, roofs: ['#d8744a', '#6d8fb3', '#7f8b99', '#6f9aa0'], glass: [PAL.glass], hi: '#e0a050' },
        F: { walls: ['#dcdad4', '#e6e2d8'], roofs: ['#8ea3b8', '#6f8fa8', '#b4583e', '#9aaabb'], glass: ['#5d7f99'], hi: '#e0903a', box: ['#c0533c', '#3f6e88', '#d9a441', '#5f8a5a', '#c97a3a', '#4f6fa0'] },
        G: { walls: ['#f6f1e4', '#efe6cf'], roofs: ['#d9c27a', '#e9dcc0', '#b8943e'], glass: ['#7fa3cf', '#5e86c2'], hi: '#f0cc6a', neon: ['#ffd36a', '#ffe9a8'] },
    };

    // ---------- 相機 ----------
    function makeCam(yaw, pitch, s, ox, oy) {
        const t = yaw * D2R, p = pitch * D2R, c = Math.cos(t), sn = Math.sin(t), cP = Math.cos(p), sP = Math.sin(p);
        const W = [sn * cP, c * cP, sP], L0 = [-0.62, 0.38, 0.72], ln = Math.hypot(...L0), L = L0.map(v => v / ln);
        s = s || 1; ox = ox || 0; oy = oy || 0;
        return {
            c, sn, cP, sP, W, L, s,
            pr(x, y, z) { return [ox + s * (x * c - y * sn), oy + s * ((x * sn + y * c) * sP - (z || 0) * cP)]; },
            inv(X, Y) { const u = (X - ox) / s, v = (Y - oy) / (s * sP); return [u * c + v * sn, -u * sn + v * c]; },
            depth(x, y) { return x * W[0] + y * W[1]; },
            vis(n) { return n[0] * W[0] + n[1] * W[1] + n[2] * W[2] > 1e-6; },
            lit(n) { const l = Math.hypot(...n) || 1; return (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / l; },
            sh(h) { return [-L[0] / L[2] * h, -L[1] / L[2] * h]; },
        };
    }

    // 活動層用的擋車外框：只留車道附近那幾個（換算成 0～1 座標），其他用不到
    function occFor(S, cars, toN, pad) {
        const mk = list => (bx0, by0, bx1, by1) => list.some(([a, b]) => {
            const x0 = Math.min(a[0], b[0]) - pad, x1 = Math.max(a[0], b[0]) + pad, y0 = Math.min(a[1], b[1]) - pad, y1 = Math.max(a[1], b[1]) + pad;
            if (bx1 < x0 || bx0 > x1 || by1 < y0 || by0 > y1) return false;
            const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-9, cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2;
            const u = Math.max(0, Math.min(1, ((cx - a[0]) * dx + (cy - a[1]) * dy) / L2)), px = a[0] + dx * u, py = a[1] + dy * u;
            return Math.abs(px - cx) <= (bx1 - bx0) / 2 + pad && Math.abs(py - cy) <= (by1 - by0) / 2 + pad;
        });
        const segs = [], esegs = [];
        for (const c of cars) for (let i = 0; i + 1 < c.pts.length; i++) (c.elev ? esegs : segs).push([c.pts[i], c.pts[i + 1]]);
        const near = mk(segs), elevNear = mk(esegs);
        const out = [];
        for (const o of S.occ) {
            const h = o.h, n = h.map(p => toN(p[0], p[1]));
            const xs = n.map(p => p[0]), ys = n.map(p => p[1]);
            if (near(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)) || elevNear(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys))) out.push({ h: n.map(p => [Math.round(p[0] * 1e4) / 1e4, Math.round(p[1] * 1e4) / 1e4]), d: Math.round(o.d * 10) / 10 });
        }
        return out;
    }

    // ---------- 一張圖：圖層、深度排序、細節分級、時段調色 ----------
    function makeScene(cam, time, over) {
        const G = Object.assign({}, GRADE[time] || GRADE.day, over || {});   // over：區圖夜裡把底色調亮一點（不加光暈）
        const night = G.lit >= 0.3;
        const layers = { ground: [], road: [], lot: [], mark: [], lamp: [], shadow: [], obj: [], top: [] };   // lot＝街廓裡的地面（人行道、草地、廣場），蓋在柏油上
        const memo = new Map();
        const S = {
            nr: rngOf(hashStr('night-lights')),   // 只有夜裡才抽的（哪扇窗、哪個門亮）走這支；用擺房子那支抽，後面整條街就會跟白天不一樣
            cam, time, G, night, lamps: G.lamp, defs: [], ow: 0.22, occ: [],
            g(c) { if (!c || c[0] !== '#') return c; let v = memo.get(c); if (v) return v; v = mix(mul(c, G.k), G.tint, G.t); memo.set(c, v); return v; },
            P(x, y, z) { const q = cam.pr(x, y, z); return f1(q[0]) + ',' + f1(q[1]); },
            pts(arr) { return arr.map(p => S.P(p[0], p[1], p[2])).join(' '); },
            dpath(arr) { return 'M' + arr.map(p => S.P(p[0], p[1], p[2])).join('L') + 'Z'; },
            poly(arr, fill, extra) { return `<polygon points="${S.pts(arr)}" fill="${fill}"${extra || ''}/>`; },
            // 一面的顏色：照那面朝哪、太陽多亮
            shade(base, n, k) { const l = Math.max(0, cam.lit(n)); return S.g(mul(base, (k || 0.66) + 0.42 * l * (0.5 + 0.5 * G.sun))); },
            add(layer, s, lod) { if (s) layers[layer].push({ s, lod: lod || '' }); },
            obj(d, s, lod) { if (s) layers.obj.push({ d, s, lod: lod || '' }); },
            render(lod, box, bg) {
                const keep = it => !it.lod || it.lod === lod;
                const join = arr => arr.filter(keep).map(it => it.s).join('');
                const objs = layers.obj.filter(keep).sort((a, b) => a.d - b.d).map(o => o.s).join('');
                const W = f1(box.w), H = f1(box.h);
                return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f1(box.x)} ${f1(box.y)} ${W} ${H}" width="${W}" height="${H}">`
                    + `<defs>${S.defs.join('')}</defs>` + (bg || '')
                    + `<g>${join(layers.ground)}</g><g>${join(layers.road)}</g><g>${join(layers.lot)}</g><g>${join(layers.mark)}</g><g>${join(layers.lamp)}</g><g>${join(layers.shadow)}</g>`
                    + `<g stroke="${night ? '#0a1024' : PAL.outline}" stroke-opacity="${night ? 0.45 : 0.5}" stroke-width="${S.ow}" stroke-linejoin="round">${objs}</g>`
                    + `<g>${join(layers.top)}</g></svg>`;
            },
        };
        return S;
    }

    // ================================================================
    // 畫法（照 LAB）：方盒、斜屋頂、房子、樹、樹叢、窗
    // ================================================================
    function Kit(S) {
        const { cam } = S, g = c => S.g(c);
        const rect = (x0, y0, x1, y1, z) => [[x0, y0, z || 0], [x1, y0, z || 0], [x1, y1, z || 0], [x0, y1, z || 0]];
        const FACES = (x0, y0, x1, y1, z0, z1) => [
            { n: [0, -1, 0], p: [[x1, y0, z0], [x0, y0, z0], [x0, y0, z1], [x1, y0, z1]], L: x1 - x0 },
            { n: [0, 1, 0], p: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], L: x1 - x0 },
            { n: [-1, 0, 0], p: [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], L: y1 - y0 },
            { n: [1, 0, 0], p: [[x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [x1, y1, z1]], L: y1 - y0 },
        ];
        const onFace = (f, s0, s1, t0, t1) => { const [A, B, , Dp] = f.p; const at = (s, t) => [0, 1, 2].map(i => A[i] + (B[i] - A[i]) * s + (Dp[i] - A[i]) * t); return [at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)]; };
        function hull(points) {
            const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
            const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
            const lo = [], up = [];
            for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
            for (const q of p.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
            return lo.slice(0, -1).concat(up.slice(0, -1));
        }
        const SHC = () => S.night ? 'rgba(4,8,22,0.3)' : PAL.shadow;
        function shadow(x0, y0, x1, y1, h, z0, lod) {
            const [dx, dy] = cam.sh(h), pp = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
            S.add('shadow', S.poly(hull(pp.concat(pp.map(p => [p[0] + dx, p[1] + dy]))).map(p => [p[0], p[1], z0 || 0]), SHC(), ' stroke="none"'), lod);
        }
        // 窗：一面牆一格格（白天玻璃，南面稍亮；夜裡隨機亮，亮的是暖色）。全部併成兩三條 path、不描邊
        //   o：{ floor 層高, first 第一層窗的底, col 窗距, ww 窗寬, wh 窗高比例, lit 亮的機率倍數, glass, litC, onlyLit, rng }
        //   兩種畫法：
        //   ・房子（o.house）：白天一格格窗；夜裡只亮一兩扇，沒亮的不畫（看到的是牆）
        //   ・其他樓（塔樓整天、矮樓夜裡）：一層一條虛線（短橫段＋空隙），夜裡亮的段是暖色、沒亮的就是缺段，底下是一面深色玻璃
        function windows(seen, z0, z1, o) {
            const rnd = o.rng || Math.random, litP = S.G.lit * (o.lit == null ? 1 : o.lit);
            const nightMode = !!(S.night && S.G.lit);
            const glass = o.glass || PAL.glass;
            const d = arr => arr.map(q => S.dpath(q)).join('');
            const H = z1 - z0;
            if (o.house) {
                const fl = o.floor || 3.4, first = o.first || 1.1, n = Math.max(1, Math.floor((H - first + 0.4) / fl));
                const dayG = [], dayS = [], litQ = [];
                const want = nightMode ? (rnd() < Math.min(0.9, litP) ? 1 + (rnd() < 0.45 ? 1 : 0) : 0) : 0, cc = WINLIT[(rnd() * 4) | 0];
                const cells = [];
                for (const f of seen) {
                    const cols = Math.max(1, Math.round(f.L / (o.col || 3.4)));
                    for (let s2 = 0; s2 < n; s2++) for (let c = 0; c < cols; c++) {
                        const a = (c + 0.5) / cols, w = (o.ww || 1.3) / f.L, zb = s2 * fl + first, zt = zb + fl * (o.wh || 0.47);
                        if (zt > H - 0.2) continue;
                        cells.push({ f, q: onFace(f, a - w / 2, a + w / 2, zb / H, zt / H) });
                    }
                }
                const pickI = new Set(); for (let t = 0; t < want && cells.length; t++) pickI.add((rnd() * cells.length) | 0);
                cells.forEach((cl, i) => { if (pickI.has(i)) litQ.push(cl.q); else if (!o.onlyLit && !nightMode) (cl.f.n[1] > 0 ? dayS : dayG).push(cl.q); });
                let s = '';
                if (dayG.length) s += `<path d="${d(dayG)}" fill="${g(glass)}" stroke="none"/>`;
                if (dayS.length) s += `<path d="${d(dayS)}" fill="${g(mix(glass, '#ffffff', 0.12))}" stroke="none"/>`;
                if (litQ.length) s += `<path d="${d(litQ)}" fill="${cc}" stroke="none"/>`;
                return s;
            }
            const fl = (o.floor || 3.4) * (o.coarse || nightMode ? 1.45 : 1), first = o.first || 1.1;
            const n = Math.max(1, Math.floor((H - first + 0.4) / fl));
            if (!o.coarse && !nightMode) {   // 矮樓白天：照舊一格格窗
                const dayG = [], dayS = [];
                for (const f of seen) {
                    const cols = Math.max(1, Math.round(f.L / (o.col || 3.4)));
                    for (let s2 = 0; s2 < n; s2++) for (let c = 0; c < cols; c++) {
                        const a = (c + 0.5) / cols, w = (o.ww || 1.3) / f.L, zb = s2 * fl + first, zt = zb + fl * (o.wh || 0.47);
                        if (zt > H - 0.2) continue;
                        if (!o.onlyLit) (f.n[1] > 0 ? dayS : dayG).push(onFace(f, a - w / 2, a + w / 2, zb / H, zt / H));
                    }
                }
                let s = '';
                if (dayG.length) s += `<path d="${d(dayG)}" fill="${g(glass)}" stroke="none"/>`;
                if (dayS.length) s += `<path d="${d(dayS)}" fill="${g(mix(glass, '#ffffff', 0.12))}" stroke="none"/>`;
                return s;
            }
            // 虛線：樓層亮法整棟一份（兩面同一層一起亮、轉角接得上）；亮的連 2～4 層，有幾層全暗
            const target = Math.min(0.4, 0.5 * litP), base = (rnd() * 1e9) | 0;
            const mode = []; let runLeft = 0;
            for (let s2 = 0; s2 < n; s2++) {
                if (runLeft > 0) { mode.push('lit'); runLeft--; continue; }
                const r = rnd();
                if (r < target * 0.45) { mode.push('lit'); runLeft = 1 + ((rnd() * 3) | 0); }
                else mode.push(r < target * 0.45 + 0.42 ? 'dark' : 'mix');
            }
            const floorC = mode.map(() => rnd() < 0.1 ? '#cfe1ff' : WINLIT[(base % 4)]);
            const DL = o.coarse ? 2.3 : 2.1, GP = DL / 2.5, rowH = Math.min(1.5, fl * 0.34);
            const lit = {}, rows = [], back = [];
            for (const f of seen) {
                const m0 = 0.9 / f.L, span = f.L - 1.8, k = Math.max(1, Math.floor((span + GP) / (DL + GP)));
                const used = k * DL + (k - 1) * GP, off = (span - used) / 2 / f.L + m0;
                if (nightMode && !o.onlyLit) back.push(onFace(f, m0 * 0.6, 1 - m0 * 0.6, (first * 0.5) / H, Math.min(1, ((n - 1) * fl + first + rowH + 0.6) / H)));
                for (let s2 = 0; s2 < n; s2++) {
                    const zb = s2 * fl + first, zt = zb + rowH;
                    if (zt > H - 0.2) continue;
                    const fr = rngOf(base + s2 * 7919);   // 每層一支：兩面同一層長得一樣
                    let on = fr() < 0.5;
                    for (let j = 0; j < k; j++) {
                        const r = fr();
                        const a0 = off + j * (DL + GP) / f.L, a1 = a0 + DL / f.L;
                        const q = onFace(f, a0, a1, zb / H, zt / H);
                        if (!nightMode) { if (!o.onlyLit) rows.push(q); continue; }
                        let isLit = false;
                        if (mode[s2] === 'lit') isLit = r > 0.1;
                        else if (mode[s2] === 'mix') { on = on ? r < 0.62 : r < target * 0.55; isLit = on; }
                        if (isLit) (lit[floorC[s2]] = lit[floorC[s2]] || []).push(q);
                    }
                }
            }
            let s = '';
            if (rows.length) s += `<path d="${d(rows)}" fill="${g(mix(glass, '#e8f4ff', 0.28))}" stroke="none"/>`;
            if (back.length) {
                // 夜裡的深色玻璃：一面一道由上往下的淡反光
                const id = 'ngl' + hashStr(glass);
                if (!S._ngl) S._ngl = {};
                if (!S._ngl[id]) { S._ngl[id] = 1; const top = mix(mix(g(glass), '#0a1430', 0.5), '#8aa0c0', 0.18), bot = mix(g(glass), '#0a1430', 0.72); S.defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".55" stop-color="${mix(top, bot, 0.6)}"/><stop offset="1" stop-color="${bot}"/></linearGradient>`); }
                for (const q of back) s += `<path d="${S.dpath(q)}" fill="url(#${id})" stroke="none"/>`;
            }
            for (const c in lit) s += `<path d="${d(lit[c])}" fill="${c}" stroke="none"/>`;
            return s;
        }
        // 方盒：看得到的牆＋頂（top：null＝不畫頂）；回 { s, seen }
        function boxF(x0, y0, x1, y1, z0, z1, color, top) {
            let s = '';
            const seen = [];
            for (const f of FACES(x0, y0, x1, y1, z0, z1)) if (cam.vis(f.n)) { s += S.poly(f.p, S.shade(color, f.n)); seen.push(f); }
            if (top !== null) s += S.poly(rect(x0, y0, x1, y1, z1), S.shade(top || color, [0, 0, 1], 0.6));
            if (z1 - z0 >= 3.5) occBox(x0, y0, x1, y1, z0, z1);
            return { s, seen };
        }
        const box = (x0, y0, x1, y1, z0, z1, color, top) => boxF(x0, y0, x1, y1, z0, z1, color, top).s;
        // 斜屋頂（LAB 原樣）
        // 擋車的外框：樓的投影外框（凸包）記下來，活動層的車開到樓後面時照它擦掉（車永遠不會畫在牆上）
        function occBox(x0, y0, x1, y1, z0, z1) {
            const pts = [];
            for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) pts.push(cam.pr(x, y, z));
            S.occ.push({ h: hull(pts), d: cam.depth((x0 + x1) / 2, (y0 + y1) / 2) });
        }
        function roof(x0, y0, x1, y1, zb, rh, ov, along, kind, color, wallC) {
            occBox(x0 - ov, y0 - ov, x1 + ov, y1 + ov, zb, zb + rh);
            const X0 = x0 - ov, X1 = x1 + ov, Y0 = y0 - ov, Y1 = y1 + ov, zt = zb + rh, faces = [];
            if (along === 'x') {
                const ym = (y0 + y1) / 2, ins = kind === 'hip' ? Math.min((Y1 - Y0) / 2, (X1 - X0) / 2 - 0.5) : 0, rx0 = X0 + ins, rx1 = X1 - ins;
                if (kind === 'gable') { faces.push({ n: [-1, 0, 0], p: [[x0, y0, zb], [x0, y1, zb], [x0, ym, zt]], wall: 1 }); faces.push({ n: [1, 0, 0], p: [[x1, y1, zb], [x1, y0, zb], [x1, ym, zt]], wall: 1 }); }
                else { faces.push({ n: [-rh, 0, ins || 1], p: [[X0, Y0, zb], [X0, Y1, zb], [rx0, ym, zt]] }); faces.push({ n: [rh, 0, ins || 1], p: [[X1, Y1, zb], [X1, Y0, zb], [rx1, ym, zt]] }); }
                faces.push({ n: [0, -rh, ym - Y0], p: [[X1, Y0, zb], [X0, Y0, zb], [rx0, ym, zt], [rx1, ym, zt]] });
                faces.push({ n: [0, rh, Y1 - ym], p: [[X0, Y1, zb], [X1, Y1, zb], [rx1, ym, zt], [rx0, ym, zt]] });
            } else {
                const xm = (x0 + x1) / 2, ins = kind === 'hip' ? Math.min((X1 - X0) / 2, (Y1 - Y0) / 2 - 0.5) : 0, ry0 = Y0 + ins, ry1 = Y1 - ins;
                if (kind === 'gable') { faces.push({ n: [0, -1, 0], p: [[x1, y0, zb], [x0, y0, zb], [xm, y0, zt]], wall: 1 }); faces.push({ n: [0, 1, 0], p: [[x0, y1, zb], [x1, y1, zb], [xm, y1, zt]], wall: 1 }); }
                else { faces.push({ n: [0, -rh, ins || 1], p: [[X1, Y0, zb], [X0, Y0, zb], [xm, ry0, zt]] }); faces.push({ n: [0, rh, ins || 1], p: [[X0, Y1, zb], [X1, Y1, zb], [xm, ry1, zt]] }); }
                faces.push({ n: [-rh, 0, xm - X0], p: [[X0, Y0, zb], [X0, Y1, zb], [xm, ry1, zt], [xm, ry0, zt]] });
                faces.push({ n: [rh, 0, X1 - xm], p: [[X1, Y1, zb], [X1, Y0, zb], [xm, ry0, zt], [xm, ry1, zt]] });
            }
            const cd = f => { const c = f.p.reduce((a, q) => [a[0] + q[0], a[1] + q[1], a[2] + q[2]], [0, 0, 0]); return cam.depth(c[0], c[1]) + c[2] * 0.001; };
            let s = '';
            for (const f of faces.filter(f => f.wall)) if (cam.vis(f.n)) s += S.poly(f.p, S.shade(wallC || PAL.wall[0], f.n));
            for (const f of faces.filter(f => !f.wall).sort((a, b) => cd(a) - cd(b))) if (cam.vis(f.n)) s += S.poly(f.p, S.shade(color, f.n, 0.7));
            return s;
        }
        // 口字樓：四面翼樓圍一塊中庭，屋頂是接成一圈的斜頂（四個角斜接，屋脊一圈不斷）。回四段，由後到前：北、側、側、南
        //   每段 { x, y, dz, seen, wall, roof, z0, z1 }，dz 要一起交給排序。
        //   四段不能各自拿中心點排前後：長翼的中心在正中間、側翼的中心偏一邊，樓一長側翼就會排到前排的上面。側翼一律夾在北、南之間
        function ring(x0, y0, x1, y1, t, z0, h, rh, ov, wallC, roofC) {
            const zb = z0 + h, zt = zb + rh, rn = t / 2 + ov, n = 0, s = 1, w = 2, e = 3;
            const O = [x0 - ov, y0 - ov, x1 + ov, y1 + ov], M = [x0 + t / 2, y0 + t / 2, x1 - t / 2, y1 - t / 2], I = [x0 + t + ov, y0 + t + ov, x1 - t - ov, y1 - t - ov];
            const out = FACES(x0, y0, x1, y1, z0, zb), P = (b, i, j, z) => [b[i], b[j], z];
            const slope = (b, i0, j0, i1, j1, nn) => ({ n: nn, p: [P(b, i0, j0, zb), P(b, i1, j1, zb), P(M, i1, j1, zt), P(M, i0, j0, zt)] });
            const side = (box, oi, ii, a, slopes) => {
                const oc = a ? [x0, box[1], x1, box[3]] : box;   // 擋車的外框：南北兩段含四個角
                const seen = [out[oi], FACES(...box, z0, zb)[ii]].filter(f => cam.vis(f.n));
                occBox(...oc, z0, zb); occBox(oc[0] - ov, oc[1] - ov, oc[2] + ov, oc[3] + ov, zb, zt);
                return { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2, dz: 0, seen, wall: seen.map(f => S.poly(f.p, S.shade(wallC, f.n))).join(''), z0, z1: zb,
                    roof: slopes.filter(f => cam.vis(f.n)).sort((f1a, f2a) => (f1a.n[a] - f2a.n[a]) * cam.W[a]).map(f => S.poly(f.p, S.shade(roofC, f.n, 0.7))).join('') };
            };
            const N = side([x0 + t, y0, x1 - t, y0 + t], n, s, 1, [slope(O, 0, 1, 2, 1, [0, -rh, rn]), slope(I, 0, 1, 2, 1, [0, rh, rn])]);
            const So = side([x0 + t, y1 - t, x1 - t, y1], s, n, 1, [slope(I, 0, 3, 2, 3, [0, -rh, rn]), slope(O, 0, 3, 2, 3, [0, rh, rn])]);
            const We = side([x0, y0 + t, x0 + t, y1 - t], w, e, 0, [slope(O, 0, 1, 0, 3, [-rh, 0, rn]), slope(I, 0, 1, 0, 3, [rh, 0, rn])]);
            const Ea = side([x1 - t, y0 + t, x1, y1 - t], e, w, 0, [slope(I, 2, 1, 2, 3, [-rh, 0, rn]), slope(O, 2, 1, 2, 3, [rh, 0, rn])]);
            const lo = cam.depth(N.x, N.y) + 0.02, hi = cam.depth(So.x, So.y) - 0.02;
            for (const q of [We, Ea]) { const d = cam.depth(q.x, q.y); q.dz = Math.max(lo, Math.min(hi, d)) - d; }
            return [N, We, Ea, So];
        }
        const yard = rg => { const d = rg.map(q => cam.depth(q.x, q.y) + q.dz).sort((a, b) => a - b); return [d[1], d[2]]; };   // 中庭裡的東西：後兩段之後、前兩段之前
        // 一棟住家（LAB 那棟）：牆、窗門（n）、斜頂、煙囪（n）、影子。door＝門開在哪一面（'S'/'N'/'E'/'W'）
        //   回 { f, n }：f＝看全城大小那份（夜裡只畫亮的窗），n＝放大那份
        function house(x0, y0, x1, y1, o) {
            const z = o.z || 0, st = o.stories || 1, wh = 3.4 * st + 0.6, w = x1 - x0, d = y1 - y0;
            const along = o.along || (w >= d ? 'x' : 'y'), kind = o.kind || 'gable', rh = o.rh || (kind === 'gable' ? 3.4 : 2.8);
            const rnd = o.rng || Math.random;
            const walls = boxF(x0, y0, x1, y1, z, z + wh, o.wall, null);
            const rf = roof(x0, y0, x1, y1, z + wh, rh, 0.55, along, kind, o.roof, o.wall);
            const seed = (rnd() * 1e9) | 0;
            const winF = windows(walls.seen, z, z + wh, { floor: 3.4, first: 1.2, col: 3.4, ww: 1.3, rng: rngOf(seed), onlyLit: true, lit: o.lit, house: true });
            let det = windows(walls.seen, z, z + wh, { floor: 3.4, first: 1.2, col: 3.4, ww: 1.3, rng: rngOf(seed), lit: o.lit, house: true });
            const nd = { S: [0, 1, 0], N: [0, -1, 0], E: [1, 0, 0], W: [-1, 0, 0] }[o.door || 'S'];
            for (const f of walls.seen) if (f.n[0] === nd[0] && f.n[1] === nd[1]) { const L = f.L; det += S.poly(onFace(f, 0.18, 0.18 + 1.4 / L, 0, 2.6 / wh), S.night ? '#3a2a20' : g(PAL.door), ' stroke="none"'); }
            let chim = '';
            if (o.chimney) {
                const cx = x0 + w * (0.25 + rnd() * 0.5), cy = (y0 + y1) / 2 + d * 0.18;
                const cz = z + wh + rh * (1 - 0.18 * d / (d / 2 + 0.55));
                chim = box(cx - 0.6, cy - 0.6, cx + 0.6, cy + 0.6, cz - 0.6, z + wh + rh + 0.9, PAL.chimney);
            }
            if (o.shadow !== false) shadow(x0, y0, x1, y1, wh + rh * 0.6, z);
            return { f: walls.s + winF + rf, n: walls.s + det + rf + chim };
        }
        // 樹叢：一群樹併成幾條 path（影、樹幹、暗冠、亮冠、放大才有的亮點和暗點），元件少、長相照 LAB 的樹
        function grove(list) {
            if (!list.length) return { f: '', n: '' };
            let sh = '', tr = '', dk = '', lt = '', hl = '', lo = '', cn = '', cnl = '', pt = '', pf = '', pl = '';
            const C = (cx, cy, R) => `M${f1(cx - R)},${f1(cy)}a${f1(R)},${f1(R)} 0 1,0 ${f1(R * 2)},0a${f1(R)},${f1(R)} 0 1,0 ${f1(-R * 2)},0`;
            const s = cam.s;
            for (const t of list) {
                const z = t.z || 0, r = t.r, th = r * 0.9, zc = z + th + r * 0.85, b = cam.pr(t.x, t.y, z), c = cam.pr(t.x, t.y, zc), R = r * s;
                const [sx, sy] = cam.sh((zc - z) * 0.8), sp = cam.pr(t.x + sx, t.y + sy, z);
                if (!t.dense || t.edge) sh += `M${f1(sp[0] - R * 1.05)},${f1(sp[1])}a${f1(R * 1.05)},${f1(R * 1.05 * cam.sP)} 0 1,0 ${f1(R * 2.1)},0a${f1(R * 1.05)},${f1(R * 1.05 * cam.sP)} 0 1,0 ${f1(-R * 2.1)},0`;
                if (t.kind === 'conifer') {
                    const top = cam.pr(t.x, t.y, zc + r * 1.6), base = cam.pr(t.x, t.y, z + th * 0.7), w = R * 0.95;
                    cn += `M${f1(top[0])},${f1(top[1])}L${f1(base[0] + w)},${f1(base[1])}Q${f1(base[0])},${f1(base[1] + w * 0.35)} ${f1(base[0] - w)},${f1(base[1])}Z`;
                    cnl += `M${f1(top[0])},${f1(top[1])}L${f1(base[0] - w)},${f1(base[1])}L${f1(base[0] - w * 0.15)},${f1(base[1] + w * 0.12)}Z`;
                    continue;
                }
                if (t.kind === 'palm') {   // 棕櫚：細長微彎的樹幹＋頂上一圈往下垂的葉子
                    const tp = cam.pr(t.x, t.y, z + r * 3.4), my = (b[1] + tp[1]) / 2, lean = R * 0.22;
                    pt += `M${f1(b[0] - R * 0.11)},${f1(b[1])}Q${f1(b[0] + lean - R * 0.08)},${f1(my)} ${f1(tp[0] - R * 0.07)},${f1(tp[1])}L${f1(tp[0] + R * 0.07)},${f1(tp[1])}Q${f1(b[0] + lean + R * 0.1)},${f1(my)} ${f1(b[0] + R * 0.11)},${f1(b[1])}Z`;
                    const a0 = (t.x * 0.37 + t.y * 0.21) % 1 * Math.PI;
                    for (let q = 0; q < 7; q++) {
                        const a = a0 + q / 7 * Math.PI * 2, ux = Math.cos(a), uy = Math.sin(a) * 0.62, L = R * 1.35, tx = tp[0] + ux * L, ty = tp[1] + uy * L + R * 0.5;
                        const mx = tp[0] + ux * L * 0.5, myy = tp[1] + uy * L * 0.5 - R * 0.32, px = -uy * R * 0.3, py = ux * R * 0.3;
                        const leaf = `M${f1(tp[0])},${f1(tp[1])}Q${f1(mx + px)},${f1(myy + py)} ${f1(tx)},${f1(ty)}Q${f1(mx - px * 0.4)},${f1(myy - py * 0.4 + R * 0.14)} ${f1(tp[0])},${f1(tp[1])}Z`;
                        if (q % 2) pl += leaf; else pf += leaf;
                    }
                    continue;
                }
                if (t.dense) { dk += C(c[0], c[1], R); if (t.lt) lt += C(c[0] - R * 0.2, c[1] - R * 0.24, R * 0.72); continue; }   // 密林裡面：只畫樹冠（看不到樹幹和影子），元件和字數都省
                tr += `M${f1(b[0] - R * 0.12)},${f1(c[1])}h${f1(R * 0.24)}V${f1(b[1])}h${f1(-R * 0.24)}Z`;
                dk += C(c[0], c[1], R);
                lt += C(c[0] - R * 0.2, c[1] - R * 0.24, R * 0.72);
                hl += C(c[0] - R * 0.36, c[1] - R * 0.42, R * 0.3);
                lo += C(c[0] + R * 0.42, c[1] + R * 0.18, R * 0.34);
            }
            const dark = PAL.treeDk[1], light = PAL.treeLt[1];
            const base = `<path d="${sh}" fill="${S.night ? 'rgba(4,8,22,0.25)' : 'rgba(28,48,40,0.15)'}" stroke="none"/>` + (tr ? `<path d="${tr}" fill="${g(PAL.trunk)}" stroke="none"/>` : '')
                + (cn ? `<path d="${cn}" fill="${g(PAL.conifer)}"/><path d="${cnl}" fill="${g(mul(PAL.conifer, 1.28))}" stroke="none"/>` : '')
                + (dk ? `<path d="${dk}" fill="${g(dark)}"/><path d="${lt}" fill="${g(light)}" stroke="none"/>` : '')
                + (pt ? `<path d="${pt}" fill="${g('#9a7b55')}" stroke="none"/><path d="${pf}" fill="${g('#3f7a3a')}"/><path d="${pl}" fill="${g('#5e9a48')}" stroke="none"/>` : '');
            const near = dk ? `<path d="${hl}" fill="${g(mix(light, '#ffffff', 0.18))}" stroke="none"/><path d="${lo}" fill="${g(mul(dark, 0.9))}" stroke="none"/>` : '';
            return { f: base, n: base + near };
        }
        // 放一群樹：照位置切成小塊各自排深度
        //   t.btw＝[後, 前]：中庭裡的樹，夾在後排樓和前排樓的深度中間（樓一長，靠邊的樹照自己的位置排會跑到前排樓上面）
        function trees(list, cell) {
            const by = new Map(), cs = cell || 30;
            for (const t of list) { const k = Math.floor(t.x / cs) + ',' + Math.floor(t.y / cs) + (t.btw ? '|' + t.btw.join() : ''); if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
            for (const arr of by.values()) {
                arr.sort((a, b) => cam.depth(a.x, a.y) - cam.depth(b.x, b.y));
                const m = arr.reduce((a, t) => [a[0] + t.x, a[1] + t.y], [0, 0]), bt = arr[0].btw;
                let d = cam.depth(m[0] / arr.length, m[1] / arr.length) + 0.02;
                if (bt) d = Math.max(bt[0] + 0.01, Math.min(bt[1] - 0.01, d));
                const gv = grove(arr);
                S.obj(d, gv.f, 'f'); S.obj(d, gv.n, 'n');
            }
        }
        return { rect, FACES, onFace, hull, shadow, windows, boxF, box, roof, ring, yard, house, grove, trees, SHC, occBox };
    }

    // ================================================================
    // 街廓（照 LAB）：住宅、公園、公寓、鐘樓廣場、圓頂；再加各區的：辦公、娛樂、市政、倉庫、貨櫃、吊車、宅邸
    //   b：街廓（含人行道）{ x0, y0, x1, y1 }；T：那一區的色票；R：亂數
    // ================================================================
    function Blocks(S, k, R) {
        const { cam } = S, g = c => S.g(c);
        const pick = arr => arr[Math.floor(R() * arr.length)];
        const SW = 3;
        const R4 = (x0, y0, x1, y1, z) => S.dpath(k.rect(x0, y0, x1, y1, z));
        const acc = { side: '', lawn: '', park: '', plaza: '', path: '', hedge: '', pave: '', concrete: '' };
        const trees = [];
        function base(b, fill) {   // 人行道一圈＋裡面
            acc.side += R4(b.x0, b.y0, b.x1, b.y1, b.z);
            const i = { x0: b.x0 + SW, y0: b.y0 + SW, x1: b.x1 - SW, y1: b.y1 - SW, z: b.z };
            if (fill) acc[fill] += R4(i.x0, i.y0, i.x1, i.y1, b.z);
            return i;
        }
        function obj(x, y, v, dz) { const d = cam.depth(x, y) + (dz || 0); if (typeof v === 'string') S.obj(d, v); else { S.obj(d, v.f, 'f'); S.obj(d, v.n, 'n'); } }
        // 住宅街廓：兩排、每排 4～6 塊地、同一排屋頂一個主色（75%）、退縮留前院、兩成有車庫、四成後院一棵樹、地塊之間矮籬（n）
        function homes(b, T, o) {
            o = o || {};
            const i = base(b, 'lawn'), LOT_D = (i.y1 - i.y0) / 2;
            for (const side of [0, 1]) {
                const main = pick(T.roofs), alt = pick(T.roofs.filter(c => c !== main));
                const ly0 = side ? i.y0 + LOT_D : i.y0, ly1 = ly0 + LOT_D;
                const nl = Math.max(2, Math.round((i.x1 - i.x0) / 13) - (R() < 0.45 ? 1 : 0) - (R() < 0.2 ? 1 : 0)), LW = (i.x1 - i.x0) / nl, big = LW / 13;
                const rowStories = R() < 0.35 ? 2 : 1;
                for (let q = 0; q < nl; q++) {
                    const lx0 = i.x0 + q * LW, lx1 = lx0 + LW;
                    if (q) acc.hedge += R4(lx0 - 0.25, ly0 + 1, lx0 + 0.25, ly1 - 1);
                    const w = Math.min(LW - 1.6, (8.5 + R() * 1.6) * Math.min(big, 1.45)), d = Math.min(LOT_D - 5.2, (9 + R() * 2) * Math.min(1 + (big - 1) * 0.4, 1.2));
                    const hx0 = lx0 + (LW - w) / 2 + (R() - 0.5) * 0.8, hx1 = hx0 + w, setback = Math.min(4.2, LOT_D - d - 1);
                    const hy0 = side ? ly1 - setback - d : ly0 + setback, hy1 = hy0 + d;
                    const stories = R() < 0.82 ? rowStories : 3 - rowStories, kind = R() < 0.65 ? 'gable' : 'hip';
                    obj((hx0 + hx1) / 2, (hy0 + hy1) / 2, k.house(hx0, hy0, hx1, hy1, { wall: pick(T.walls), roof: R() < 0.75 ? main : alt, stories, kind, along: 'x', door: side ? 'S' : 'N', chimney: R() < 0.45, rng: R, lit: 1.5 }));
                    if (R() < 0.2 && LW - w > 5.5) {   // 車庫（平頂矮房）
                        const gx0 = hx1 + 0.2, gx1 = Math.min(lx1 - 0.6, gx0 + 4), gy0 = side ? hy1 - 6 : hy0, gy1 = gy0 + 6;
                        obj((gx0 + gx1) / 2, (gy0 + gy1) / 2, k.box(gx0, gy0, gx1, gy1, 0, 2.8, T.walls[0], mul('#7f8b99', 1.1)));
                        k.shadow(gx0, gy0, gx1, gy1, 2.8);
                    }
                    if (R() < 0.4) trees.push({ x: (lx0 + lx1) / 2 + (R() - 0.5) * LW * 0.3, y: side ? ly0 + 3 : ly1 - 3, r: 2 + R() * 0.6 });
                }
            }
        }
        // 公園：十字步道＋水池，四個象限各一群樹（互距 ≥5、不壓步道水池）
        function park(b, o) {
            o = o || {};
            const i = base(b, 'park'), cx = (i.x0 + i.x1) / 2, cy = (i.y0 + i.y1) / 2;
            acc.path += R4(i.x0, cy - 1.5, i.x1, cy + 1.5) + R4(cx - 1.5, i.y0, cx + 1.5, i.y1);
            const pc = cam.pr(cx, cy, 0), s = cam.s, pr = o.big ? Math.min(20, (i.y1 - i.y0) * 0.22) : Math.min(9, (i.y1 - i.y0) * 0.24);
            S.add('lot', `<ellipse cx="${f1(pc[0])}" cy="${f1(pc[1])}" rx="${f1((pr + (o.fountain ? 4 : 0)) * s)}" ry="${f1((pr + (o.fountain ? 4 : 0)) * s * cam.sP)}" fill="${g(o.fountain ? PAL.plaza : PAL.path)}"/><ellipse cx="${f1(pc[0])}" cy="${f1(pc[1])}" rx="${f1((pr - 2) * s)}" ry="${f1((pr - 2) * s * cam.sP)}" fill="${S.night ? '#2f7fb4' : g(PAL.pond)}"/>`);
            if (o.fountain) { const t = cam.pr(cx, cy, 3); S.obj(cam.depth(cx, cy), `<ellipse cx="${f1(pc[0])}" cy="${f1(pc[1])}" rx="${f1(2.4 * s)}" ry="${f1(2.4 * s * cam.sP)}" fill="${g('#d8d2c4')}"/><path d="M${f1(pc[0] - 0.8 * s)},${f1(pc[1])}L${f1(t[0])},${f1(t[1])}L${f1(pc[0] + 0.8 * s)},${f1(pc[1])}Z" fill="${g('#e9eef2')}"/>`); }
            const placed = [], per = o.n || 7;
            for (const [qx, qy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
                const gx = cx + qx * (i.x1 - i.x0) / 4, gy = cy + qy * (i.y1 - i.y0) / 4;
                let tries = 0, n = 0;
                while (n < per && tries++ < 90) {
                    const tx = gx + (R() - 0.5) * (i.x1 - i.x0) * 0.4, ty = gy + (R() - 0.5) * (i.y1 - i.y0) * 0.34;
                    if (Math.abs(tx - cx) < 4.5 || Math.abs(ty - cy) < 4.5) continue;
                    if (Math.hypot(tx - cx, (ty - cy) * 1.2) < pr + 4) continue;
                    if (tx < i.x0 + 2.5 || tx > i.x1 - 2.5 || ty < i.y0 + 2.5 || ty > i.y1 - 2.5) continue;
                    if (placed.some(p => Math.hypot(p[0] - tx, p[1] - ty) < 5)) continue;
                    placed.push([tx, ty]); n++;
                    trees.push({ x: tx, y: ty, r: 2.2 + R() * 0.9, kind: R() < 0.3 ? 'conifer' : 'round' });
                }
            }
            return [cx, cy];
        }
        // 公寓、市政樓（LAB 的公寓街廓）：兩棟平頂樓、中庭步道兩排樹、頂樓機房（n）
        function apts(b, T, o) {
            o = o || {};
            const i = base(b, 'lawn'), D = i.y1 - i.y0, slab = Math.min(13, D * 0.34);
            acc.path += R4(i.x0 + 4, i.y0 + slab + 3, i.x1 - 4, i.y1 - slab - 3);
            for (const side of [0, 1]) {
                const ay0 = side ? i.y1 - slab - 2 : i.y0 + 2, ay1 = ay0 + slab, ax0 = i.x0 + 5, ax1 = i.x1 - 5;
                const H = (o.h || 13) + (side ? 0 : 3.4) + (R() < 0.3 ? 3.4 : 0), wall = pick(T.walls), rc = o.roof || mix(pick(T.roofs), '#c9ced3', 0.4);
                const bf = k.boxF(ax0, ay0, ax1, ay1, 0, H, wall, rc);
                const top = S.poly(k.rect(ax0 + 0.6, ay0 + 0.6, ax1 - 0.6, ay1 - 0.6, H), g(mul(rc, 0.86)), ' stroke="none"');
                const seed = (R() * 1e9) | 0, wo = { floor: 3.4, first: 1.1, col: 3, ww: 1.5, rng: rngOf(seed), glass: pick(T.glass) };
                const mech = k.box(ax0 + 5, ay0 + 4, ax0 + 11, ay0 + 9, H, H + 2.4, '#c9ced3') + k.box(ax1 - 14, ay0 + 5, ax1 - 9, ay0 + 8, H, H + 1.6, '#c9ced3');
                obj((ax0 + ax1) / 2, (ay0 + ay1) / 2, { f: bf.s + top + k.windows(bf.seen, 0, H, Object.assign({ onlyLit: true }, wo)), n: bf.s + k.windows(bf.seen, 0, H, wo) + top + mech });
                k.shadow(ax0, ay0, ax1, ay1, H);
            }
            const mx = (i.x0 + i.x1) / 2, btw = [cam.depth(mx, i.y0 + 2 + slab / 2), cam.depth(mx, i.y1 - 2 - slab / 2)];
            for (let q = 0; q < 6; q++) { const x = i.x0 + 8 + q * (i.x1 - i.x0 - 16) / 5; trees.push({ x, y: i.y0 + slab + 4.6, r: 2.1, btw }, { x, y: i.y1 - slab - 4.6, r: 2.1, btw }); }
        }
        // 鐘樓廣場（LAB 原樣）
        function clockTower(b, o) {
            o = o || {};
            const i = base(b, 'plaza'), cx = (i.x0 + i.x1) / 2, cy = (i.y0 + i.y1) / 2;
            for (const [px, py] of [[i.x0 + 6, i.y0 + 6], [i.x1 - 6, i.y0 + 6], [i.x0 + 6, i.y1 - 6], [i.x1 - 6, i.y1 - 6]]) { acc.lawn += R4(px - 4, py - 4, px + 4, py + 4); trees.push({ x: px, y: py, r: 2.6 }); }
            S.add('lot', `<path d="${R4(cx - 14, cy - 10, cx + 14, cy + 10)}" fill="${g(mul(PAL.plaza, 0.95))}"/>`);
            const tw = '#cfc8bb', td = '#a89f90';
            S.obj(cam.depth(cx, cy - 2), k.box(cx - 9, cy - 6, cx + 9, cy + 6, 0, 7, tw, td) + k.roof(cx - 9, cy - 6, cx + 9, cy + 6, 7, 3, 0.5, 'x', 'hip', '#7f8b99', tw));
            const t1 = k.boxF(cx - 4, cy - 4, cx + 4, cy + 4, 0, 30, tw, td);
            let t = t1.s + k.box(cx - 4.6, cy - 4.6, cx + 4.6, cy + 4.6, 30, 31.2, td);
            const t2 = k.boxF(cx - 3.2, cy - 3.2, cx + 3.2, cy + 3.2, 31.2, 37, tw, null);
            t += t2.s;
            for (const f of t2.seen) {
                const pts = Array.from({ length: 20 }, (_, q) => { const gg = q / 20 * Math.PI * 2, s2 = 0.5 + Math.cos(gg) * 1.9 / 6.4, tt = 0.5 + Math.sin(gg) * 1.9 / 5.8; return k.onFace(f, s2, s2, tt, tt)[0]; });
                const c = k.onFace(f, 0.2, 0.8, 0.2, 0.8).reduce((m, q) => [m[0] + q[0] / 4, m[1] + q[1] / 4, m[2] + q[2] / 4], [0, 0, 0]), pc = cam.pr(...c);
                t += S.poly(pts, S.night ? '#ffe7b0' : g('#f7f1e1'), ` stroke="${PAL.outline}" stroke-width="${f1(0.2 * cam.s)}"`) + `<circle cx="${f1(pc[0])}" cy="${f1(pc[1])}" r="${f1(0.25 * cam.s)}" fill="${PAL.outline}" stroke="none"/>`;
            }
            t += k.roof(cx - 3.2, cy - 3.2, cx + 3.2, cy + 3.2, 37, 5, 0.3, 'x', 'hip', '#7f8b99', tw);
            for (const f of t1.seen) for (let q = 0; q < 4; q++) t += S.poly(k.onFace(f, 0.38, 0.62, 0.18 + q * 0.19, 0.3 + q * 0.19), S.night && q % 2 ? WINLIT[0] : g(PAL.glass), ' stroke="none"');
            k.shadow(cx - 9, cy - 6, cx + 9, cy + 6, 8); k.shadow(cx - 4, cy - 4, cx + 4, cy + 4, 40);
            S.obj(cam.depth(cx, cy) + 0.01, t);
            return [cx, cy];
        }
        // 圓頂（LAB 原樣）＋外圍一圈樹
        function domeShape(cx, cy, r, hb, o) {
            o = o || {};
            const z0 = o.z || 0, s = cam.s, R = r * s, ry = R * cam.sP, c0 = cam.pr(cx, cy, z0), c1 = cam.pr(cx, cy, z0 + hb), fl = o.flat || 1, Rz = R * fl;
            const glass = o.glass || '#7fa9cf', baseC = o.base || '#d9d3c7', rib = o.rib || '#e8eef4';
            let out = `<path d="M${f1(c0[0] - R)},${f1(c0[1])}A${f1(R)},${f1(ry)} 0 0 0 ${f1(c0[0] + R)},${f1(c0[1])}L${f1(c1[0] + R)},${f1(c1[1])}A${f1(R)},${f1(ry)} 0 0 1 ${f1(c1[0] - R)},${f1(c1[1])}Z" fill="${g(baseC)}"/>`;
            if (o.band) out += `<path d="M${f1(c0[0] - R)},${f1((c0[1] + c1[1]) / 2)}A${f1(R)},${f1(ry)} 0 0 0 ${f1(c0[0] + R)},${f1((c0[1] + c1[1]) / 2)}" fill="none" stroke="${o.band}" stroke-width="${f1(Math.max(0.5, hb * 0.22 * s))}" stroke-opacity="1"/>`;
            out += `<path d="M${f1(c1[0] - R)},${f1(c1[1])}A${f1(R)},${f1(Rz)} 0 0 1 ${f1(c1[0] + R)},${f1(c1[1])}A${f1(R)},${f1(ry)} 0 0 1 ${f1(c1[0] - R)},${f1(c1[1])}Z" fill="${o.glassRaw || g(glass)}"/>`;
            out += `<path d="M${f1(c1[0] - R * 0.82)},${f1(c1[1] - Rz * 0.2)}A${f1(R * 0.9)},${f1(Rz * 0.9)} 0 0 1 ${f1(c1[0] - R * 0.05)},${f1(c1[1] - Rz * 0.92)}A${f1(R * 0.7)},${f1(Rz * 0.9)} 0 0 0 ${f1(c1[0] - R * 0.82)},${f1(c1[1] - Rz * 0.2)}Z" fill="rgba(255,255,255,${S.night ? 0.1 : 0.28})" stroke="none"/>`;
            const sph = (a, e) => [cx + r * Math.cos(e) * Math.cos(a), cy + r * Math.cos(e) * Math.sin(a), z0 + hb + r * fl * Math.sin(e)];
            const visP = (a, e) => cam.vis([Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e) / fl]);
            let d = '';
            const ribs = o.ribs || 16;
            for (let m = 0; m < ribs; m++) {
                const a = m / ribs * Math.PI * 2, pp = [];
                for (let e = 0; e <= 14; e++) { const el = e / 14 * Math.PI / 2; if (visP(a, el)) pp.push(cam.pr(...sph(a, el))); }
                if (pp.length > 1) d += 'M' + pp.map(p => f1(p[0]) + ',' + f1(p[1])).join('L');
            }
            for (const el of [0.35, 0.7, 1.05]) {
                let seg = [];
                const flush = () => { if (seg.length > 1) d += 'M' + seg.map(p => f1(p[0]) + ',' + f1(p[1])).join('L'); seg = []; };
                for (let q = 0; q <= 40; q++) { const a = q / 40 * Math.PI * 2; if (visP(a, el)) seg.push(cam.pr(...sph(a, el))); else flush(); }
                flush();
            }
            const lw = (o.lw || 0.35) * s;
            out += `<path d="${d}" fill="none" stroke="${o.ribC || g(rib)}" stroke-width="${f1(lw)}" stroke-opacity="1"/>`;
            const tp = cam.pr(cx, cy, z0 + hb + r * fl);
            out += `<circle cx="${f1(tp[0])}" cy="${f1(tp[1])}" r="${f1(Math.max(0.9, r * 0.075) * s)}" fill="${g(o.hi || rib)}"/>`;
            const [dx, dy] = cam.sh(r * fl), sc = cam.pr(cx + dx * 0.6, cy + dy * 0.6, z0);
            S.add('shadow', `<ellipse cx="${f1(sc[0])}" cy="${f1(sc[1])}" rx="${f1(R * 1.1)}" ry="${f1(R * 1.1 * cam.sP)}" fill="${k.SHC()}"/>`);
            return out;
        }
        function dome(b, o) {
            o = o || {};
            const i = base(b, 'lawn'), cx = (i.x0 + i.x1) / 2, cy = (i.y0 + i.y1) / 2, r = o.r || Math.min(14, (i.y1 - i.y0) * 0.37), hb = o.hb || 3.2;
            const pc = cam.pr(cx, cy, 0), s = cam.s;
            S.add('lot', `<ellipse cx="${f1(pc[0])}" cy="${f1(pc[1])}" rx="${f1((r + 4) * s)}" ry="${f1((r + 4) * s * cam.sP)}" fill="${g(PAL.plaza)}"/>`);
            const ring = 26;
            for (let q = 0; q < ring; q++) { const gg = q / ring * Math.PI * 2, tx = cx + Math.cos(gg) * Math.min((i.x1 - i.x0) / 2 - 4, r + 19), ty = cy + Math.sin(gg) * Math.min((i.y1 - i.y0) / 2 - 2.5, r + 1); if (tx > i.x0 + 2 && tx < i.x1 - 2 && ty > i.y0 + 2 && ty < i.y1 - 2) trees.push({ x: tx, y: ty, r: 2 }); }
            S.obj(cam.depth(cx, cy), domeShape(cx, cy, r, hb, o));
            return [cx, cy, r];
        }
        // 高樓：底座（石材＋玻璃大廳）＋塔身（窗框色牆、玻璃一格格）＋退縮＋頂冠＋頂樓機房；夜裡窗隨機亮
        function tower(cx, cy, w, d, h, o) {
            o = o || {};
            const z0 = o.z || 0, glass = o.glass || '#4f86b8', frame = o.frame || mix(glass, '#e3e9ef', 0.62), seed = (R() * 1e9) | 0;
            let f = '', n = '';
            const both = s => { f += s; n += s; };
            let zb = z0, pw = w, pd = d;
            if (o.podium !== false) {
                const pw2 = w + 5, pd2 = d + 5, ph = 6.5, pc = o.podiumC || '#d9d3c6';
                const pb = k.boxF(cx - pw2 / 2, cy - pd2 / 2, cx + pw2 / 2, cy + pd2 / 2, z0, z0 + ph, pc, mix(pc, '#8a9099', 0.2));
                let lob = '';
                for (const ff of pb.seen) lob += S.poly(k.onFace(ff, 0.07, 0.93, 0.08, 0.62), S.night ? '#f3d9a0' : g(mix(glass, '#cfe6f2', 0.5)), ' stroke="none"');
                both(pb.s + lob);
                k.shadow(cx - pw2 / 2, cy - pd2 / 2, cx + pw2 / 2, cy + pd2 / 2, ph, z0);
                zb = z0 + ph;
            }
            let ti = 0;
            for (const [kk, hk] of (o.tiers || [[1, 1]])) {
                const tw = w * kk, td = d * kk, top = zb + h * hk;
                const bf = k.boxF(cx - tw / 2, cy - td / 2, cx + tw / 2, cy + td / 2, zb, top, frame, null);
                both(bf.s);
                const wo = { floor: o.floor || 3.6, first: 0.5, col: o.col || 2.4, ww: (o.col || 2.4) * 0.74, wh: 0.66, rng: rngOf(seed + ti), glass, lit: o.lit == null ? 1.25 : o.lit, coarse: true };
                const ws = k.windows(bf.seen, zb, top, wo);
                both(ws);
                if (!S.night) for (const ff of bf.seen) both(S.poly(k.onFace(ff, 0.1, 0.2, 0.02, 0.98), 'rgba(255,255,255,0.13)', ' stroke="none"'));
                both(S.poly(k.rect(cx - tw / 2, cy - td / 2, cx + tw / 2, cy + td / 2, top), S.shade(mix(frame, '#9aa6b2', 0.25), [0, 0, 1], 0.6)) + S.poly(k.rect(cx - tw / 2 + 0.6, cy - td / 2 + 0.6, cx + tw / 2 - 0.6, cy + td / 2 - 0.6, top), g(mul(frame, 0.8)), ' stroke="none"'));
                zb = top; pw = tw; pd = td; ti++;
            }
            const crown = o.crown || 'flat', hi = o.hi || '#d4a640';
            if (crown === 'spire') {
                const r = Math.min(pw, pd) * 0.34, top = zb + (o.spire || h * 0.4);
                const a = cam.pr(cx - r, cy, zb), b2 = cam.pr(cx + r, cy, zb), c2 = cam.pr(cx, cy + r * 0.7, zb), t = cam.pr(cx, cy, top);
                both(`<path d="M${f1(a[0])},${f1(a[1])}L${f1(c2[0])},${f1(c2[1])}L${f1(b2[0])},${f1(b2[1])}L${f1(t[0])},${f1(t[1])}Z" fill="${g(hi)}"/><path d="M${f1(a[0])},${f1(a[1])}L${f1(c2[0])},${f1(c2[1])}L${f1(t[0])},${f1(t[1])}Z" fill="${g(mul(hi, 1.18))}" stroke="none"/>`);
                S.occ.push({ h: k.hull([a, b2, c2, t, cam.pr(cx, cy + r * 0.7, zb), cam.pr(cx, cy - r, zb)]), d: cam.depth(cx, cy) });
                if (o.tip) o.tip(cx, cy, top);
            } else if (crown === 'crown') {
                both(k.box(cx - pw * 0.34, cy - pd * 0.34, cx + pw * 0.34, cy + pd * 0.34, zb, zb + 3.2, hi) + k.box(cx - pw * 0.18, cy - pd * 0.18, cx + pw * 0.18, cy + pd * 0.18, zb + 3.2, zb + 7, hi));
                if (o.tip) o.tip(cx, cy, zb + 9);
            } else if (crown === 'slant') {
                const x0 = cx - pw / 2, x1 = cx + pw / 2, y0 = cy - pd / 2, y1 = cy + pd / 2, rh = pw * 0.55;
                both(S.poly([[x1, y1, zb], [x1, y0, zb], [x1, y0, zb + rh]], S.shade(frame, [1, 0, 0])) + S.poly([[x0, y1, zb], [x1, y1, zb], [x1, y1, zb + rh]], S.shade(frame, [0, 1, 0])) + S.poly([[x0, y0, zb], [x0, y1, zb], [x1, y1, zb + rh], [x1, y0, zb + rh]], S.shade(mix(glass, '#dfe6ee', 0.4), [-rh, 0, pw], 0.7)));
                if (o.tip) o.tip(x1, cy, zb + rh);
            } else {
                n += k.box(cx - pw * 0.3, cy - pd * 0.26, cx + pw * 0.04, cy + pd * 0.08, zb, zb + 2.4, '#c9ced3') + cylTank(cx + pw * 0.2, cy + pd * 0.18, Math.min(pw, pd) * 0.1, zb, zb + 2.6);
                if (o.tip) o.tip(cx, cy, zb + 2.6);
            }
            if (S.lamps && (zb - z0) > 50) both(`<circle cx="${f1(cam.pr(cx, cy, zb + 0.5)[0])}" cy="${f1(cam.pr(cx, cy, zb + 0.5)[1])}" r="${f1(0.7 * cam.s)}" fill="#ff5a4a" stroke="none"/>`);
            k.shadow(cx - w / 2, cy - d / 2, cx + w / 2, cy + d / 2, (zb - z0) * 0.7, z0);
            return { f, n, top: zb };
        }
        function cylTank(x, y, r, z0, z1) {
            const a = cam.pr(x, y, z0), b = cam.pr(x, y, z1), Rr = r * cam.s, ry = Rr * cam.sP;
            return `<path d="M${f1(a[0] - Rr)},${f1(a[1])}A${f1(Rr)},${f1(ry)} 0 0 0 ${f1(a[0] + Rr)},${f1(a[1])}L${f1(b[0] + Rr)},${f1(b[1])}A${f1(Rr)},${f1(ry)} 0 0 1 ${f1(b[0] - Rr)},${f1(b[1])}Z" fill="${g('#cfd3d6')}"/><ellipse cx="${f1(b[0])}" cy="${f1(b[1])}" rx="${f1(Rr)}" ry="${f1(ry)}" fill="${g('#e4e7ea')}"/>`;
        }
        // 平頂中層樓：一樓店面一圈玻璃、上面一格格窗、頂樓機房（n）；sign＝直立招牌（夜裡霓虹）、billboard＝屋頂看板
        function midrise(x0, y0, x1, y1, h, T, o) {
            o = o || {};
            const wall = o.wall || pick(T.walls), rc = o.roof || pick(T.roofs), seed = (R() * 1e9) | 0, z = o.z || 0;
            const bf = k.boxF(x0, y0, x1, y1, z, z + h, wall, rc);
            const wo = { floor: 3.4, first: 4.1, col: 3, ww: 1.5, rng: rngOf(seed), glass: pick(T.midGlass || T.glass) };
            let shop = '';
            for (const ff of bf.seen) shop += S.poly(k.onFace(ff, 0.06, 0.94, 0.05, 3.1 / h), (gc => S.night ? '#f1d39b' : g(mix(gc, '#d6ecf4', 0.45)))(pick(T.glass)), ' stroke="none"');
            const top = S.poly(k.rect(x0 + 0.6, y0 + 0.6, x1 - 0.6, y1 - 0.6, z + h), g(mul(rc, 0.88)), ' stroke="none"');
            let mech = k.box(x0 + 2, y0 + 2, x0 + 2 + (x1 - x0) * 0.25, y0 + 2 + (y1 - y0) * 0.3, z + h, z + h + 2.2, '#c9ced3') + (R() < 0.5 ? cylTank(x1 - 3, y0 + 3, 1.3, z + h, z + h + 3) : '');
            let set = '';
            if (!o.flatTop && h > 11 && R() < 0.32) {   // 退縮的頂樓（玻璃多一點）
                const ix = (x1 - x0) * 0.18, iy = (y1 - y0) * 0.18, sb = k.boxF(x0 + ix, y0 + iy, x1 - ix, y1 - iy, z + h, z + h + 3.6, mix(wall, '#ffffff', 0.2), rc);
                set = sb.s + k.windows(sb.seen, z + h, z + h + 3.6, { floor: 3.4, first: 0.5, col: 2.6, ww: 1.9, wh: 0.7, rng: rngOf(seed + 7), glass: pick(T.midGlass || T.glass) });
                mech = '';
            }
            let sign = '';
            if (o.sign) {
                const nc = pick(T.neon || [T.hi]), ff = bf.seen.find(f => f.n[1] > 0) || bf.seen[0];
                if (ff) {
                    const q = k.onFace(ff, 0.05, 0.05 + Math.min(0.14, 2.2 / ff.L), 0.3, 0.88);
                    sign += S.poly(q, (S.night || S.time === 'dusk') ? nc : g(mix(nc, '#ffffff', 0.3)), ' stroke="none"');
                }
            }
            if (o.billboard) {
                const bx0 = x0 + (x1 - x0) * 0.3, bx1 = x0 + (x1 - x0) * 0.78, by = (y0 + y1) / 2, nc = pick(T.neon || [T.hi]);
                sign += `<path d="M${S.P(bx0 + 1, by, z + h)}L${S.P(bx0 + 1, by, z + h + 2.5)}M${S.P(bx1 - 1, by, z + h)}L${S.P(bx1 - 1, by, z + h + 2.5)}" stroke="${g('#6b6f78')}" stroke-width="${f1(0.5 * cam.s)}" fill="none"/>`
                    + S.poly([[bx0, by, z + h + 2.5], [bx1, by, z + h + 2.5], [bx1, by, z + h + 6.5], [bx0, by, z + h + 6.5]], (bc => S.night ? nc : g(bc))(pick(['#f4d35e', '#ee6c4d', '#3d8eb9', '#e8eef2'])));
            }
            k.shadow(x0, y0, x1, y1, h, z);
            return { f: bf.s + shop + k.windows(bf.seen, z, z + h, Object.assign({ onlyLit: true }, wo)) + top + set + sign, n: bf.s + shop + k.windows(bf.seen, z, z + h, wo) + top + set + mech + sign };
        }
        // 辦公街廓（A）：切成兩三格，高樓（有底座）、中層樓、小廣場；街廓前兩邊行道樹
        function offices(b, T, o) {
            o = o || {};
            const i = base(b, R() < 0.55 ? 'lawn' : 'pave'), w = i.x1 - i.x0, d = i.y1 - i.y0;
            const nx = Math.max(1, Math.round(w / 36)), ny = Math.max(1, Math.round(d / 30)), cw = w / nx, ch = d / ny;
            for (let a = 0; a < nx; a++) for (let c = 0; c < ny; c++) {
                const x0 = i.x0 + a * cw + 3, y0 = i.y0 + c * ch + 3, x1 = x0 + cw - 6, y1 = y0 + ch - 6, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = R();
                if (r < (o.parkP == null ? 0.14 : o.parkP)) { acc.lawn += R4(x0, y0, x1, y1); for (let t = 0; t < 4; t++) trees.push({ x: x0 + 2.5 + R() * (x1 - x0 - 5), y: y0 + 2.5 + R() * (y1 - y0 - 5), r: 2 + R() * 0.7 }); continue; }
                if (r < (o.towerP == null ? 0.62 : o.towerP)) {
                    const H = (o.hmin || 28) + R() * ((o.hmax || 70) - (o.hmin || 28)), tw = Math.min(x1 - x0, y1 - y0) * (0.6 + R() * 0.12);
                    obj(cx, cy, tower(cx, cy, tw, tw * (0.82 + R() * 0.28), H, { glass: pick(T.glass), tiers: H > 55 && R() < 0.5 ? [[1, 0.72], [0.8, 0.28]] : [[1, 1]], crown: R() < 0.22 ? 'slant' : 'flat', podiumC: T.podium }));
                } else obj(cx, cy, midrise(x0 + 1.5, y0 + 1.5, x1 - 1.5, y1 - 1.5, 10 + R() * 12, T, { wall: pick(T.walls) }));
                trees.push({ x: x1 + 1.5, y: y1 + 1.5, r: 1.9 + R() * 0.5 });
            }
            for (const p of alongPts([[b.x0 + 2, b.y1 - 1.5], [b.x1 - 2, b.y1 - 1.5]], 9, 4)) trees.push({ x: p.x, y: p.y, r: 1.8 });
            for (const p of alongPts([[b.x1 - 1.5, b.y0 + 2], [b.x1 - 1.5, b.y1 - 2]], 9, 4)) trees.push({ x: p.x, y: p.y, r: 1.8 });
        }
        // 娛樂街廓（B）：中間一條步行街，兩排彩色中層樓、直立招牌、頂樓看板
        function fun(b, T) {
            const i = base(b, 'pave'), w = i.x1 - i.x0, mid = (i.y0 + i.y1) / 2;
            acc.plaza += R4(i.x0, mid - 2.5, i.x1, mid + 2.5);
            for (const side of [0, 1]) {
                const n = Math.max(2, Math.round(w / 20)), lw = w / n;
                for (let q = 0; q < n; q++) {
                    const x0 = i.x0 + q * lw + 1, x1 = x0 + lw - 2, y0 = side ? mid + 3.5 : i.y0 + 1, y1 = side ? i.y1 - 1 : mid - 3.5;
                    obj((x0 + x1) / 2, (y0 + y1) / 2, midrise(x0, y0, x1, y1, 8 + R() * 14, T, { sign: R() < 0.75, billboard: R() < 0.3 }));
                }
            }
            for (const p of alongPts([[i.x0 + 3, mid], [i.x1 - 3, mid]], 10, 4)) trees.push({ x: p.x, y: p.y, r: 1.6 });
        }
        // 市政口字樓（C）：四面翼樓圍一塊綠地、四坡頂
        function courtyard(b, T, o) {
            o = o || {};
            const i = base(b, 'lawn'), m = 2.5, t = 8, h = (o.h || 10) + R() * 3.4, rc = pick(T.roofs), wall = pick(T.walls);
            const x0 = i.x0 + m, x1 = i.x1 - m, y0 = i.y0 + m, y1 = i.y1 - m;
            acc.park += R4(x0 + t, y0 + t, x1 - t, y1 - t);
            const rg = k.ring(x0, y0, x1, y1, t, 0, h, 3, 0.45, wall, rc), btw = k.yard(rg);
            trees.push({ x: (x0 + x1) / 2 - 5, y: (y0 + y1) / 2, r: 2.4, btw }, { x: (x0 + x1) / 2 + 6, y: (y0 + y1) / 2 + 1, r: 2.2, btw });
            for (const q of rg) {
                const seed = (R() * 1e9) | 0, wo = { floor: 3.4, first: 1.2, col: 3, ww: 1.4, rng: rngOf(seed), glass: pick(T.glass) };
                obj(q.x, q.y, { f: q.wall + k.windows(q.seen, 0, h, Object.assign({ onlyLit: true }, wo)) + q.roof, n: q.wall + k.windows(q.seen, 0, h, wo) + q.roof }, q.dz);
            }
            k.shadow(x0, y0, x1, y1, h);
            return [(x0 + x1) / 2, (y0 + y1) / 2, h];
        }
        // 倉庫（F）：長長一棟、低人字頂、捲門、屋頂肋條（n）
        function warehouse(x0, y0, x1, y1, T) {
            const h = 8 + R() * 3, wall = pick(T.walls), rc = pick(T.roofs), along = (x1 - x0) >= (y1 - y0);
            const bf = k.boxF(x0, y0, x1, y1, 0, h, wall, null), rf = k.roof(x0, y0, x1, y1, h, 3, 0.6, along ? 'x' : 'y', 'gable', rc, wall);
            let doors = '';
            for (const ff of bf.seen) { const n = Math.max(1, Math.floor(ff.L / 10)); for (let q = 0; q < n; q++) { const a = (q + 0.5) / n, w2 = 3.6 / ff.L; doors += S.poly(k.onFace(ff, a - w2 / 2, a + w2 / 2, 0, 4.2 / h), S.night ? (S.nr() < 0.45 ? '#ffd38a' : '#2a3040') : g('#9aa3ab'), ' stroke="none"'); } }
            let ribs = '';
            for (let q = 1; q < 9; q++) { if (along) { const x = x0 + (x1 - x0) * q / 9; ribs += `M${S.P(x, y0 - 0.6, h)}L${S.P(x, (y0 + y1) / 2, h + 3)}L${S.P(x, y1 + 0.6, h)}`; } else { const y = y0 + (y1 - y0) * q / 9; ribs += `M${S.P(x0 - 0.6, y, h)}L${S.P((x0 + x1) / 2, y, h + 3)}L${S.P(x1 + 0.6, y, h)}`; } }
            k.shadow(x0, y0, x1, y1, h + 2);
            return { f: bf.s + doors + rf, n: bf.s + doors + rf + `<path d="${ribs}" fill="none" stroke="${g(mul(rc, 0.82))}" stroke-width="${f1(0.22 * cam.s)}" stroke-opacity="1"/>` };
        }
        // 貨櫃場：一排排長的（一段 3～4 個貨櫃連在一起），顏色只用兩三色加灰，遠看才是整齊的一條條
        function containers(x0, y0, x1, y1, T) {
            // 貨櫃堆場：兩排一組的長列、組跟組中間留走道；一組一個顏色（多半灰），偶爾斷一截
            const cols = ['#b5583f', '#4f7791', '#c9a24a'], grey = ['#9aa3a9', '#a9b0b5'], U6 = 6.6, BW = 2.5;
            const run = (x, y, len, hgt, c) => {
                const bf = k.boxF(x, y, x + len, y + BW, 0, hgt, c, null);
                const sv = bf.s + S.poly(k.rect(x, y, x + len, y + BW, hgt), S.shade(c, [0, 0, 1], 0.62));
                let ln = '';
                for (let q = U6; q < len - 1; q += U6) ln += `M${S.P(x + q, y + BW, 0)}L${S.P(x + q, y + BW, hgt)}L${S.P(x + q, y, hgt)}`;
                S.obj(cam.depth(x + len / 2, y + 1.2), sv);
                if (ln) S.obj(cam.depth(x + len / 2, y + 1.2) + 0.001, `<path d="${ln}" fill="none" stroke="${g(mul(c, 0.7))}" stroke-width="${f1(0.2 * cam.s)}" stroke-opacity="1"/>`, 'n');
                k.shadow(x, y, x + len, y + BW, hgt);
            };
            const full = Math.floor((x1 - x0) / U6) * U6;
            if (full < 13) return;
            let y = y0 + 0.5, row = 0;
            while (y + BW * 2 + 0.3 <= y1) {
                if (row > 0 && R() < 0.22) { y += BW * 2 + 5.5; row++; continue; }
                const c = R() < 0.6 ? grey[row % 2] : cols[Math.floor(R() * cols.length)];
                for (let r2 = 0; r2 < 2; r2++) {
                    const yy = y + r2 * (BW + 0.3), hgt = r2 === 0 ? 5.2 : (R() < 0.5 ? 5.2 : 2.6);
                    if (R() < 0.3 && full >= 33) {   // 中間斷一截
                        const cut = Math.max(2, Math.floor(R() * (full / U6 - 3)) + 1) * U6;
                        run(x0, yy, cut, hgt, c); run(x0 + cut + U6, yy, full - cut - U6, hgt, R() < 0.5 ? c : grey[0]);
                    } else run(x0, yy, full, hgt, c);
                }
                y += BW * 2 + 0.3 + 5.5; row++;
            }
        }
        // 碼頭吊車：四腳門型、頂上機房、往海伸的吊臂
        function crane(x, y, dir) {
            const col = '#e0862a', h = 18, s = cam.s;
            let o = '';
            for (const [lx, ly] of [[x - 3, y - 3], [x + 3, y - 3], [x - 3, y + 3], [x + 3, y + 3]]) o += k.box(lx - 0.5, ly - 0.5, lx + 0.5, ly + 0.5, 0, h, col);
            o += k.box(x - 3.6, y - 3.6, x + 3.6, y + 3.6, h, h + 1.8, col) + k.box(x - 1.6, y - 2, x + 1.6, y + 2, h + 1.8, h + 4.6, '#f2f2ee');
            const a = cam.pr(x - 9 * dir[0], y - 9 * dir[1], h + 1), b2 = cam.pr(x + 24 * dir[0], y + 24 * dir[1], h + 1), hk0 = cam.pr(x + 17 * dir[0], y + 17 * dir[1], h + 1), hk1 = cam.pr(x + 17 * dir[0], y + 17 * dir[1], 7);
            o += `<path d="M${f1(a[0])},${f1(a[1])}L${f1(b2[0])},${f1(b2[1])}" stroke="${g(mul(col, 0.8))}" stroke-width="${f1(1.6 * s)}" stroke-opacity="1" stroke-linecap="round"/><path d="M${f1(a[0])},${f1(a[1])}L${f1(b2[0])},${f1(b2[1])}" stroke="${g(col)}" stroke-width="${f1(1 * s)}" stroke-opacity="1" stroke-linecap="round"/><path d="M${f1(hk0[0])},${f1(hk0[1])}L${f1(hk1[0])},${f1(hk1[1])}" stroke="${g('#3a3f48')}" stroke-width="${f1(0.3 * s)}" stroke-opacity="1"/>`;
            if (S.lamps) o += `<circle cx="${f1(b2[0])}" cy="${f1(b2[1])}" r="${f1(0.7 * s)}" fill="#ff5a4a" stroke="none"/>`;
            k.shadow(x - 3.6, y - 3.6, x + 3.6, y + 3.6, h);
            S.obj(cam.depth(x, y) + 0.05, o);
        }
        // 宅邸（D）：兩層、四坡頂、院子、泳池（n）、一棵樹一棵杉
        function villa(x, y, z, T, big) {
            const w = (big ? 15 : 11) + R() * 3, d = (big ? 11 : 8.5) + R() * 1.5;
            const yard = { x0: x - w / 2 - 5, y0: y - d / 2 - 4, x1: x + w / 2 + 5, y1: y + d / 2 + 8 };
            S.add('lot', `<path d="${R4(yard.x0, yard.y0, yard.x1, yard.y1, z)}" fill="${g(PAL.lawn)}"/>`);
            S.add('lot', `<path d="${R4(yard.x0 + 0.6, yard.y0 + 0.6, yard.x1 - 0.6, yard.y1 - 0.6, z)}" fill="none" stroke="${g(PAL.hedge)}" stroke-width="${f1(0.5 * cam.s)}"/>`, 'n');
            S.add('lot', `<path d="${R4(x + w / 2 - 7, y + d / 2 + 2, x + w / 2 + 1, y + d / 2 + 6.4, z)}" fill="${S.night ? '#3d8fd0' : g('#5fc0e8')}" stroke="${g('#f2efe6')}" stroke-width="${f1(0.4 * cam.s)}"/>`);
            obj(x, y, k.house(x - w / 2, y - d / 2, x + w / 2, y + d / 2, { wall: pick(T.walls), roof: pick(T.roofs), stories: 2, kind: 'hip', door: 'S', chimney: R() < 0.5, rng: R, z }));
            trees.push({ x: yard.x0 + 2.2, y: yard.y1 - 2.2, r: 2.2, z }, { x: yard.x1 - 2.2, y: yard.y0 + 2.2, r: 2.3, z, kind: 'conifer' });
        }
        // 一次收：人行道、草地、廣場、步道、籬笆（n）、樹
        function flush() {
            S.add('lot', `<path d="${acc.side}" fill="${g(PAL.sidewalk)}"/>`);
            S.add('lot', `<path d="${acc.side}" fill="none" stroke="${g(PAL.curb)}" stroke-width="${f1(0.25 * cam.s)}"/>`, 'n');
            if (acc.pave) S.add('lot', `<path d="${acc.pave}" fill="${g(PAL.plaza)}"/>`);
            if (acc.concrete) S.add('lot', `<path d="${acc.concrete}" fill="${g('#d0ccc2')}"/>`);
            if (acc.lawn) S.add('lot', `<path d="${acc.lawn}" fill="${g(PAL.lawn)}"/>`);
            if (acc.park) S.add('lot', `<path d="${acc.park}" fill="${g(PAL.park)}"/>`);
            if (acc.plaza) S.add('lot', `<path d="${acc.plaza}" fill="${g(mul(PAL.plaza, 0.96))}"/>`);
            if (acc.path) S.add('lot', `<path d="${acc.path}" fill="${g(PAL.path)}"/>`);
            if (acc.hedge) S.add('lot', `<path d="${acc.hedge}" fill="${g(PAL.hedge)}"/>`, 'n');
            k.trees(trees.splice(0), 26);
            for (const key in acc) acc[key] = '';
        }
        return { base, homes, park, apts, clockTower, dome, domeShape, tower, midrise, offices, fun, courtyard, warehouse, containers, crane, villa, flush, trees, acc, R4, cylTank, obj, pick };
    }

    // ================================================================
    // 路：格子路網（每一格從路中心到路中心鋪柏油）、大路虛線、巷子虛線（n）、斑馬線（n）、彎路（帶狀）、路燈
    // ================================================================
    function Roads(S, k, o) {
        const { cam } = S, g = c => S.g(c), AC = (o && o.asphalt) || PAL.asphalt;
        let asph = '', dash = '', dashN = '', zebra = '';
        const lamps = [];
        const R4 = (x0, y0, x1, y1) => S.dpath(k.rect(x0, y0, x1, y1, 0));
        const api = {
            rect(x0, y0, x1, y1) { asph += R4(x0, y0, x1, y1); },
            dashes(along, c, a, b, major) {   // 直路中線：along 'x'＝沿 x 走
                let s = '';
                for (let t = a + 2; t < b - 2; t += 6) { const e = Math.min(t + 3, b - 2); s += along === 'x' ? R4(t, c - 0.25, e, c + 0.25) : R4(c - 0.25, t, c + 0.25, e); }
                if (major) dash += s; else dashN += s;
            },
            zebra(cx0, cy0, wx, wy) {   // 路口四邊的斑馬線（cx0,cy0＝路口左上角，wx/wy＝兩條路的寬）
                const n = Math.max(3, Math.floor((Math.min(wx, wy) - 2) / 2.1));
                for (let q = 0; q < n; q++) {
                    const ox = 1.2 + q * (wx - 2.4) / n, oy = 1.2 + q * (wy - 2.4) / n;
                    zebra += R4(cx0 + ox, cy0 - 2.6, cx0 + ox + 1.1, cy0 - 0.4) + R4(cx0 + ox, cy0 + wy + 0.4, cx0 + ox + 1.1, cy0 + wy + 2.6) + R4(cx0 - 2.6, cy0 + oy, cx0 - 0.4, cy0 + oy + 1.1) + R4(cx0 + wx + 0.4, cy0 + oy, cx0 + wx + 2.6, cy0 + oy + 1.1);
                }
            },
            curve(pts, w, closed, major, nodash) {   // 彎路：中心線 pts、寬 w；nodash＝私人車道不畫中線
                const L = offsetLine(pts, w / 2, closed), Rr = offsetLine(pts, -w / 2, closed);
                const d = closed ? `M${L.map(p => S.P(p[0], p[1], 0)).join('L')}ZM${Rr.slice().reverse().map(p => S.P(p[0], p[1], 0)).join('L')}Z` : `M${L.concat(Rr.slice().reverse()).map(p => S.P(p[0], p[1], 0)).join('L')}Z`;
                S.add('road', `<path d="${d}" fill="${g(AC)}" fill-rule="evenodd"/>`);
                if (S.lamps) S.add('lamp', `<path d="${d}" fill="none" stroke="#ffd58c" stroke-width="${f1(0.9 * cam.s)}" stroke-opacity="${0.55 * S.lamps}"/>`);
                if (nodash) return [L, Rr];
                let s = '';
                for (const p of alongPts(closed ? pts.concat([pts[0]]) : pts, 6, 1)) { const nx = -p.dy * 0.25, ny = p.dx * 0.25, ex = p.dx * 3, ey = p.dy * 3; s += S.dpath([[p.x + nx, p.y + ny, 0], [p.x + ex + nx, p.y + ey + ny, 0], [p.x + ex - nx, p.y + ey - ny, 0], [p.x - nx, p.y - ny, 0]]); }
                if (major) dash += s; else dashN += s;
                return [L, Rr];
            },
            lamp(x, y) { lamps.push([x, y]); },
            flush() {
                S.add('road', `<path d="${asph}" fill="${g(AC)}"/>`);
                // 夜裡路面沿邊一條暖光（路燈照的），比一圈圈光斑自然
                // 全城（S.cityGlow）遠看要看得出一條條暖色的路網：外面寬淡光＋裡面一條亮線；進區照原本那層淡光
                // 夜裡路邊一條細的暖線（不畫外面那圈淡光：糊）
                if (S.lamps) S.add('lamp', `<path d="${asph}" fill="none" stroke="#ffd58c" stroke-width="${f1(0.7 * cam.s)}" stroke-opacity="${0.55 * S.lamps}"/>`);
                const lc = S.night ? '#cfd2cc' : g(PAL.line);
                if (dash) S.add('mark', `<path d="${dash}" fill="${lc}"/>`);
                if (dashN) S.add('mark', `<path d="${dashN}" fill="${lc}"/>`, 'n');
                if (zebra) S.add('mark', `<path d="${zebra}" fill="${lc}"/>`, 'n');
                if (!lamps.length) return;
                let pool = '', dot = '', pole = '';
                const s = cam.s;
                for (const [x, y] of lamps) {
                    const q = cam.pr(x, y, 0), t = cam.pr(x, y, 4.4), r = 3.6 * s;
                    pool += `M${f1(q[0] - r)},${f1(q[1])}a${f1(r)},${f1(r * cam.sP)} 0 1,0 ${f1(2 * r)},0a${f1(r)},${f1(r * cam.sP)} 0 1,0 ${f1(-2 * r)},0`;
                    dot += `M${f1(t[0] - 0.5 * s)},${f1(t[1])}a${f1(0.5 * s)},${f1(0.5 * s)} 0 1,0 ${f1(s)},0a${f1(0.5 * s)},${f1(0.5 * s)} 0 1,0 ${f1(-s)},0`;
                    pole += `M${f1(q[0])},${f1(q[1])}L${f1(t[0])},${f1(t[1])}`;
                }
                // 燈桿和燈頭跟樓一起照深度排（以前畫在最上層，樓後面的燈會浮在牆上）
                const dotC = S.lamps ? '#fff0c4' : g('#eef1f3'), poleC = S.lamps ? '#262b36' : g('#5d6470');
                for (const [x, y] of lamps) {
                    const q = cam.pr(x, y, 0), t = cam.pr(x, y, 4.4), r = 0.5 * s, dp = `M${f1(t[0] - r)},${f1(t[1])}a${f1(r)},${f1(r)} 0 1,0 ${f1(2 * r)},0a${f1(r)},${f1(r)} 0 1,0 ${f1(-2 * r)},0`;
                    const dd = cam.depth(x, y) + 0.02;
                    S.obj(dd, `<path d="M${f1(q[0])},${f1(q[1])}L${f1(t[0])},${f1(t[1])}${dp}" fill="${dotC}" stroke="${poleC}" stroke-width="${f1(0.24 * s)}" stroke-opacity="1"/>`, 'n');
                    if (S.lamps) S.obj(dd, `<path d="${dp}" fill="${dotC}" stroke="none"/>`, 'f');
                }
            },
        };
        return api;
    }

    // ================================================================
    // 全城總覽
    // ================================================================
    //   地形照舊全城圖的構圖（圖上的點換回地面座標）：主島（C 西北、B 西、A 填海金融區、E 西南舊城、F 東南港）、
    //   東北的 D 半島（山坡宅邸）、右邊浮在海上的 G 天城；A 到 D、D 到 G 有空軌。街廓、路寬、房子跟 LAB 同一個比例。
    const CW0 = 1774, CH0 = 887;   // 描點用的座標系（ISLAND、PENINSULA、各處描的點都照這張）
    // 畫布四周多留一圈海：D 半島整座畫得完、拖到邊也只看到海（描點的座標不變，鏡頭整個平移）
    const ML = 40, MT = 230, MR = 250, MB = 40, CW = CW0 + ML + MR, CH = CH0 + MT + MB;
    const ISLAND = [[205, 172], [268, 140], [345, 114], [432, 104], [520, 110], [585, 130], [640, 158], [690, 196], [720, 250], [735, 330], [748, 400], [790, 450], [860, 488], [940, 512], [1030, 540], [1120, 566], [1185, 588], [1215, 640], [1195, 705], [1140, 762], [1060, 800], [965, 826], [880, 800], [815, 778], [740, 790], [640, 800], [540, 828], [440, 818], [345, 805], [262, 790], [190, 752], [118, 700], [74, 640], [52, 566], [44, 480], [58, 410], [92, 352], [118, 296], [140, 246], [170, 204]];
    const PENINSULA = [[1190, 160], [1238, 128], [1300, 98], [1372, 66], [1440, 34], [1500, 8], [1572, -28], [1650, -82], [1740, -118], [1840, -122], [1922, -84], [1966, -12], [1972, 72], [1948, 150], [1890, 206], [1812, 230], [1738, 238], [1676, 270], [1600, 306], [1520, 330], [1440, 344], [1372, 372], [1312, 372], [1270, 340], [1236, 292], [1212, 236]];
    const REGION = {
        C: [[190, 170], [330, 112], [470, 100], [600, 132], [660, 210], [600, 290], [470, 300], [300, 305], [150, 290], [120, 230]],
        B: [[100, 290], [300, 305], [470, 300], [620, 290], [700, 340], [700, 440], [600, 480], [430, 500], [250, 500], [110, 470], [60, 400]],
        E: [[60, 470], [250, 500], [430, 500], [600, 480], [700, 470], [770, 540], [760, 650], [720, 790], [540, 830], [340, 810], [190, 760], [90, 690]],
        F: [[700, 470], [790, 452], [900, 500], [1200, 580], [1240, 700], [1160, 790], [970, 840], [770, 790], [760, 650], [770, 540]],
    };
    const BW = 84, BD = 44;
    const wx = k => (((k % 4) + 4) % 4 === 0 ? 15 : 9), wy = j => (((j % 3) + 3) % 3 === 0 ? 15 : 9);

    function paintCity(opt) {
        opt = opt || {};
        const time = GRADE[opt.time] ? opt.time : 'day';
        const cam = makeCam(30, 42, 1, ML, MT);
        const S = makeScene(cam, time), k = Kit(S), g = c => S.g(c);
        S.ow = 0.2; S.cityGlow = true;
        if (S.night) S.G = Object.assign({}, S.G, { lit: 0.58 });   // 全城遠看：窗多亮一些
        const R = rngOf(hashStr('aurealis-city-v2'));
        const B = Blocks(S, k, R), RD = Roads(S, k);
        const pick = arr => arr[Math.floor(R() * arr.length)];
        const W2 = p => cam.inv(p[0] + ML, p[1] + MT);   // 描點座標 → 世界
        const N2 = (x, y) => [(x * CW0 + ML) / CW, (y * CH0 + MT) / CH];   // 舊畫布的 0～1 → 新畫布的 0～1
        const live = { cars: [], boats: [], beacons: [], water: [], fountain: null };
        const pinAt = {};
        const toR = (x, y, z) => { const q = cam.pr(x, y, z); return [q[0] / CW, q[1] / CH]; };
        const tipBeacon = (c, r, sp) => (x, y, z) => { const q = toR(x, y, z); live.beacons.push({ x: Math.round(q[0] * 1e4) / 1e4, y: Math.round(q[1] * 1e4) / 1e4, c, r, sp, ph: live.beacons.length * 0.7 }); };

        // ---------- 海岸線：描的點再細分、中點推一點（固定亂數），平滑 ----------
        const rough = (pts, amp, seed) => { const r = rngOf(hashStr(seed)); let a = pts; for (let it = 0; it < 3; it++) { const o = []; for (let i = 0; i < a.length; i++) { const p = a[i], q = a[(i + 1) % a.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, m = (r() - 0.5) * amp * (it === 0 ? 1 : it === 1 ? 0.55 : 0.3) * Math.min(1, l / 40); o.push(p, [(p[0] + q[0]) / 2 - dy / l * m, (p[1] + q[1]) / 2 + dx / l * m]); } a = o; } return a; };
        // ---------- 格子：路中心線 ----------
        const xs = {}, ys = {};
        { xs[0] = 0; for (let k2 = 0; k2 < 40; k2++) xs[k2 + 1] = xs[k2] + wx(k2) / 2 + BW + wx(k2 + 1) / 2; for (let k2 = 0; k2 > -40; k2--) xs[k2 - 1] = xs[k2] - wx(k2) / 2 - BW - wx(k2 - 1) / 2; }
        { ys[0] = 0; for (let j = 0; j < 40; j++) ys[j + 1] = ys[j] + wy(j) / 2 + BD + wy(j + 1) / 2; for (let j = 0; j > -40; j--) ys[j - 1] = ys[j] - wy(j) / 2 - BD - wy(j - 1) / 2; }
        const cellRect = (i, j) => ({ x0: xs[i] + wx(i) / 2, x1: xs[i + 1] - wx(i + 1) / 2, y0: ys[j] + wy(j) / 2, y1: ys[j + 1] - wy(j + 1) / 2 });
        const aC = W2([840, 300]), fC = W2([1030, 660]);
        const inA = (cx, cy) => Math.abs(cx - aC[0]) < 150 && Math.abs(cy - aC[1]) < 82;
        // A 填海平台：先照格子算出那塊地，島的輪廓再繞過它（平台跟島連成一塊、只有朝海那兩邊是直的岸壁）
        const A = (() => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = -30; i < 30; i++) for (let j = -30; j < 30; j++) { const r = cellRect(i, j); if (!inA((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2)) continue; x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i + 1]); y0 = Math.min(y0, ys[j]); y1 = Math.max(y1, ys[j + 1]); } return { x0: x0 - wx(0) / 2 - 3, x1: x1 + wx(0) / 2 + 3, y0: y0 - 10, y1: y1 + 10 }; })();
        const island = (() => {
            const base = smooth(rough(ISLAND, 40, 'isl').map(W2), true, 3);
            const near = (x, y) => { let bi = 0, bd = 1e9; base.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; bi = i; } }); return bi; };
            const i1 = near(A.x0, A.y0), i2 = near(A.x1, A.y1);
            if (i2 <= i1) return base;
            return base.slice(0, i1 + 1).concat([[A.x0 + 4, A.y0], [A.x1, A.y0], [A.x1, A.y1]], base.slice(i2));
        })();
        const pen = smooth(rough(PENINSULA, 30, 'pen').map(W2), true, 3);
        const IN = area(offsetLine(island, 10, true)) * Math.sign(area(island)) < Math.abs(area(island)) ? 1 : -1;   // 往內是 +d 還是 −d
        const inward = (poly, d) => offsetLine(poly, IN * d, true);

        const ringC = inward(island, 13);   // 環島路中心線
        const inRing = mask(ringC, 3), inIsl = mask(island, 2);
        const deepIn = (x, y, m) => inIsl(x, y) && [[m, 0], [-m, 0], [0, m], [0, -m], [m * 0.7, m * 0.7], [-m * 0.7, -m * 0.7], [m * 0.7, -m * 0.7], [-m * 0.7, m * 0.7]].every(([a, b]) => inIsl(x + a, y + b));
        const regionOf = (x, y) => { const q0 = cam.pr(x, y, 0), q = [q0[0] - ML, q0[1] - MT]; for (const id of ['F', 'C', 'B', 'E']) if (pip(q, REGION[id])) return id; return null; };
        const cells = new Map();
        for (let i = -30; i < 30; i++) for (let j = -30; j < 30; j++) {
            const r = cellRect(i, j), cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
            if (cx < -300 || cx > 2600 || cy < -1000 || cy > 1300) continue;
            let d = null;
            let port = false;
            if (inA(cx, cy)) { d = 'A'; port = true; }
            else if (Math.abs(cx - fC[0]) < 165 && Math.abs(cy - fC[1]) < 70) { d = 'F'; port = true; }
            else if ([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]].every(p => deepIn(p[0], p[1], 20))) d = regionOf(cx, cy);
            if (d) cells.set(i + ',' + j, Object.assign({ i, j, d, cx, cy, port }, r));
        }
        // A 平台、F 港區的地：那幾格外擴到路外一點（直的海堤）
        const landRect = id => { const cs = [...cells.values()].filter(c => c.d === id && c.port); return { x0: Math.min(...cs.map(c => xs[c.i])) - wx(0) / 2 - 3, x1: Math.max(...cs.map(c => xs[c.i + 1])) + wx(0) / 2 + 3, y0: Math.min(...cs.map(c => ys[c.j])) - 10, y1: Math.max(...cs.map(c => ys[c.j + 1])) + 10 }; };
        const F = landRect('F');
        const piers = [];
        for (let q = 0; q < 3; q++) { const y = F.y0 + 14 + q * 38; piers.push({ x0: F.x1 - 4, x1: F.x1 + 62 + (q % 2) * 18, y0: y, y1: y + 12 }); }
        const rectPoly = r => [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]];
        const onLand = (x, y) => inIsl(x, y) || (x > A.x0 && x < A.x1 && y > A.y0 && y < A.y1) || (x > F.x0 && x < F.x1 && y > F.y0 && y < F.y1) || piers.some(p => x > p.x0 && x < p.x1 && y > p.y0 && y < p.y1);

        // ---------- 海 ----------
        const WC = WATER[time];
        S.defs.push(`<linearGradient id="cw" x1="0" y1="0" x2="0.25" y2="1"><stop offset="0" stop-color="${WC[2]}"/><stop offset=".5" stop-color="${WC[0]}"/><stop offset="1" stop-color="${WC[1]}"/></linearGradient>`);
        let bg = `<rect x="-40" y="-40" width="${CW + 80}" height="${CH + 80}" fill="url(#cw)"/>`;
        if (!S.night) bg += `<ellipse cx="${1420 + ML}" cy="${660 + MT}" rx="430" ry="160" fill="${WC[2]}" opacity=".16"/><ellipse cx="${320 + ML}" cy="${50 + MT}" rx="380" ry="80" fill="${WC[2]}" opacity=".12"/>`;   // 夜裡海面一片平的，不放淡色反光塊

        // ---------- 海岸：浪花、岩壁兩層、沙灘一條（寬窄不一）、草地；岩石一顆顆 ----------
        const ring = (poly, z) => S.dpath(poly.map(p => [p[0], p[1], z]));
        const foam = S.night ? 'rgba(160,200,235,.35)' : 'rgba(255,255,255,.6)';
        const sandIn = (poly, seed) => { const r = rngOf(hashStr(seed)); let ph = r() * 6; return poly.map((p, i, a) => { ph += 0.13; const w = 2.5 + 3.5 * (0.5 + 0.5 * Math.sin(ph + Math.sin(ph * 0.37) * 2)); const q = offsetLine([a[(i - 1 + a.length) % a.length], p, a[(i + 1) % a.length]], IN * w, false)[1]; return q; }); };
        let coast = '';
        for (const p of [island, pen]) coast += `<path d="${ring(p, -10)}" fill="${g(PAL.rockDk)}" stroke="${foam}" stroke-width="1.5"/><path d="${ring(p, -5)}" fill="${g(PAL.rock)}"/>`;
        // A、F：直的岸壁（朝海那幾面看得到；朝島那面被島的地蓋掉）
        for (const r of [A, F].concat(piers)) coast += `<path d="${ring(rectPoly(r), -10)}" fill="${g(PAL.seawallDk)}" stroke="${foam}" stroke-width="1.2"/><path d="${ring(rectPoly(r), -5)}" fill="${g(PAL.seawall)}"/>`;
        coast += `<path d="${ring(island, 0)}" fill="${g(PAL.sand)}"/><path d="${ring(sandIn(island, 'si'), 0)}" fill="${g(PAL.grass)}"/>`;
        coast += `<path d="${ring(pen, 0)}" fill="${g(PAL.rock)}"/><path d="${ring(sandIn(pen, 'sp'), 0)}" fill="${g('#6f9e4c')}"/>`;   // D：岩岸（沒有沙灘），草色深一點
        coast += `<path d="${ring(rectPoly(A), 0)}" fill="${g(PAL.plaza)}"/><path d="${ring(rectPoly(F), 0)}" fill="${g('#d3cfc5')}"/>`;
        for (const r of piers) coast += `<path d="${ring(rectPoly(r), 0)}" fill="${g('#cdc8bd')}"/>`;
        // 海邊的岩石：沿岸外一顆顆（併一條 path）
        {
            let rocks = '', rr = rngOf(hashStr('rocks'));
            for (const p of alongPts(offsetLine(island, -IN * 1.5, true).concat([island[0]]), 7)) {
                if (rr() < 0.55) continue;
                const q = cam.pr(p.x, p.y, -9), r = 1 + rr() * 1.6;
                rocks += `M${f1(q[0] - r)},${f1(q[1])}a${f1(r)},${f1(r * 0.6)} 0 1,0 ${f1(2 * r)},0a${f1(r)},${f1(r * 0.6)} 0 1,0 ${f1(-2 * r)},0`;
            }
            coast += `<path d="${rocks}" fill="${g('#a39b8b')}" stroke="${g(PAL.rockDk)}" stroke-width=".3"/>`;
        }
        S.add('ground', coast);

        // 木棧橋＋小船：沙灘那幾段伸進海裡
        {
            const spots = [[120, 610], [330, 800], [610, 806], [300, 132]];
            for (const sp of spots) {
                const w = W2(sp);
                let best = null, bd = 1e9;
                for (let i = 0; i < island.length; i++) { const d = Math.hypot(island[i][0] - w[0], island[i][1] - w[1]); if (d < bd) { bd = d; best = i; } }
                const a = island[(best - 2 + island.length) % island.length], c = island[(best + 2) % island.length], p = island[best];
                const tx = c[0] - a[0], ty = c[1] - a[1], tl = Math.hypot(tx, ty) || 1, nx = -ty / tl * -IN, ny = tx / tl * -IN;   // 往海那邊
                const L0 = -3, L1 = 20, hw = 1.2, ux = tx / tl, uy = ty / tl;
                const quad = [[p[0] + nx * L0 - ux * hw, p[1] + ny * L0 - uy * hw, -1], [p[0] + nx * L1 - ux * hw, p[1] + ny * L1 - uy * hw, -1], [p[0] + nx * L1 + ux * hw, p[1] + ny * L1 + uy * hw, -1], [p[0] + nx * L0 + ux * hw, p[1] + ny * L0 + uy * hw, -1]];
                S.obj(cam.depth(p[0] + nx * 10, p[1] + ny * 10) - 200, S.poly(quad, g('#b08b62')));
                const bt = cam.pr(p[0] + nx * 17 + ux * 4, p[1] + ny * 17 + uy * 4, -9);
                S.add('ground', `<ellipse cx="${f1(bt[0])}" cy="${f1(bt[1])}" rx="3.2" ry="1.3" fill="${g('#f6f4ee')}" stroke="${g('#7d8794')}" stroke-width=".3"/>`);
            }
        }

        // ---------- D 半島：一層層的坡，路沿著坡繞 ----------
        const TZ = 13;   // 坡一層多高
        // 坡邊是鋸齒的岸線，直接往內推會在轉角打結（畫成一片交錯的細線和路）；先抽稀抹順再推，一次推太多也會打結，寬的那層分三步
        const simp = poly => smooth(poly.filter((_, i) => i % 8 === 0), true, 3);
        const terraces = [pen];
        for (let i = 1; i <= 3; i++) terraces.push(i === 1 ? inward(simp(pen), 21) : i === 2 ? inward(inward(terraces[1], 28), 28) : inward(terraces[i - 1], 21));   // 第二層坡特別寬（莊園蓋在這一圈）；一次往內推太多轉角會打結，分三步推
        {
            let s = '';
            for (let i = 1; i < terraces.length; i++) {
                const z = i * TZ, hc = PAL.hill[Math.min(2, i - 1)];
                // 坡面是米白石砌的擋土牆（上下兩道暗縫），頂面是深綠的坡地
                s += `<path d="${ring(terraces[i], z - TZ)}" fill="${g('#b9ad95')}"/><path d="${ring(terraces[i], z - TZ * 0.62)}" fill="${g('#cfc4ab')}"/><path d="${ring(terraces[i], z - TZ * 0.3)}" fill="${g('#ddd3bc')}"/><path d="${ring(terraces[i], z)}" fill="${g(mix(hc, '#c4dc80', 0.1 + 0.14 * i))}"/><path d="${ring(terraces[i], z)}" fill="none" stroke="${g(mix(hc, '#eef2b0', 0.55))}" stroke-width="1.6" stroke-linejoin="round"/>`;
            }
            S.add('ground', s);
        }
        const inFrame = (x, y, z) => { const q = cam.pr(x, y, z); return q[0] < CW + 30 && q[1] > -30; };
        const penRoads = [inward(simp(pen), 10.5), inward(simp(terraces[1]), 9), inward(simp(terraces[2]), 10.5)].map((rd, i) => rd.filter(p => inFrame(p[0], p[1], i * TZ)));
        penRoads.forEach((rd, i) => {
            const L = offsetLine(rd, 4.2, false), Rr = offsetLine(rd, -4.2, false);
            S.add('ground', `<path d="M${L.concat(Rr.slice().reverse()).map(p => S.P(p[0], p[1], i * TZ + 0.1)).join('L')}Z" fill="${g(PAL.asphalt)}"/>`);
            let s = '';
            for (const p of alongPts(rd, 6, 1)) { const nx = -p.dy * 0.25, ny = p.dx * 0.25; s += S.dpath([[p.x + nx, p.y + ny, i * TZ + 0.1], [p.x + p.dx * 3 + nx, p.y + p.dy * 3 + ny, i * TZ + 0.1], [p.x + p.dx * 3 - nx, p.y + p.dy * 3 - ny, i * TZ + 0.1], [p.x - nx, p.y - ny, i * TZ + 0.1]]); }
            S.add('mark', `<path d="${s}" fill="${S.night ? '#cfd2cc' : g(PAL.line)}"/>`, 'n');
            if (S.lamps) { S.add('lamp', `<path d="M${rd.map(p => S.P(p[0], p[1], i * TZ)).join('L')}" fill="none" stroke="#ffd58c" stroke-width="0.7" stroke-opacity="${0.55 * S.lamps}" stroke-linejoin="round"/>`); let dd = ''; for (const p of alongPts(rd, 16)) { const q = cam.pr(p.x - p.dy * 4.6, p.y + p.dx * 4.6, i * TZ + 4); dd += `M${f1(q[0] - 0.5)},${f1(q[1])}a.5,.5 0 1,0 1,0a.5,.5 0 1,0 -1,0`; } S.add('top', `<path d="${dd}" fill="#fff0c4"/>`); }
        });

        // ---------- 地標 ----------
        const take = (img, kind, pred) => { const w = W2(img); let best = null, bd = 1e9; for (const c of cells.values()) { if (c.taken || (pred && !pred(c))) continue; const d = Math.hypot(c.cx - w[0], c.cy - w[1]); if (d < bd) { bd = d; best = c; } } if (best) best.taken = kind; return best; };
        const takeBig = (img, kind, id) => {   // 同區相鄰四格併成一塊（中間的路不畫）
            const w = W2(img); let best = null, bd = 1e9;
            for (const c of cells.values()) {
                if (c.d !== id || c.taken) continue;
                const n = [[1, 0], [0, 1], [1, 1]].map(([a, b]) => cells.get((c.i + a) + ',' + (c.j + b)));
                if (!n.every(x => x && x.d === id && !x.taken)) continue;
                const d = Math.hypot(xs[c.i + 1] - w[0], ys[c.j + 1] - w[1]);
                if (d < bd) { bd = d; best = [c].concat(n); }
            }
            if (!best) return null;
            best.forEach(c => { c.taken = kind; c.merged = true; });
            const r = { x0: best[0].x0, y0: best[0].y0, x1: best[3].x1, y1: best[3].y1, cells: best };
            r.cx = (r.x0 + r.x1) / 2; r.cy = (r.y0 + r.y1) / 2;
            return r;
        };
        // B：路克薩巨蛋（四格併一塊、外面一圈圓環路）、NOVA 環形百貨
        const luxa = takeBig([300, 400], 'luxa', 'B');
        const nova = take([510, 430], 'nova', c => c.d === 'B');
        // C：噴泉公園、公民廳（口字樓＋圓頂）、醫院
        const fount = take([352, 232], 'fountain', c => c.d === 'C');
        const hall = take([450, 170], 'hall', c => c.d === 'C');
        const hosp = take([520, 250], 'hosp', c => c.d === 'C');
        // E：殘塔、錯位圓頂
        const ruin = take([330, 600], 'ruin', c => c.d === 'E');
        const odd = take([505, 610], 'odd', c => c.d === 'E');
        // A：日耀尖塔、總部、金融塔、轉運站
        const spire = take([810, 255], 'spire', c => c.d === 'A');
        const hq = take([900, 250], 'hq', c => c.d === 'A');
        const orion = take([745, 320], 'orion', c => c.d === 'A');
        const hub = take([935, 360], 'hub', c => c.d === 'A');

        // ---------- 路：每一格從路中心到路中心鋪柏油；相鄰兩格之間畫中線 ----------
        // 舊城兩條彎彎曲曲的老街（不照格子走）：路經過的那幾格不放房子，留給路和路邊的樹
        const oldStreets = [[[95, 575], [220, 610], [330, 655], [450, 690], [560, 745], [680, 770]], [[300, 505], [345, 575], [318, 650], [352, 730], [330, 800]]].map(l => smooth(l.map(W2), false, 8));
        const nearCurve = (x, y, m) => oldStreets.some(l => l.some(p => Math.abs(p[0] - x) < m && Math.abs(p[1] - y) < m && Math.hypot(p[0] - x, p[1] - y) < m));
        for (const [key, c] of cells) {
            if (c.taken || c.d === 'A' || c.d === 'F') continue;
            const pts = [[c.x0, c.y0], [c.x1, c.y0], [c.x1, c.y1], [c.x0, c.y1], [c.cx, c.cy], [c.cx, c.y0], [c.cx, c.y1], [c.x0, c.cy], [c.x1, c.cy]];
            if (oldStreets.some(l => l.some(p => p[0] > c.x0 - 8 && p[0] < c.x1 + 8 && p[1] > c.y0 - 8 && p[1] < c.y1 + 8))) cells.delete(key);
        }
        // 大一點的公園：C 一座、E 一座（四格併一塊）
        const cpark = takeBig([430, 215], 'cpark', 'C'), epark = takeBig([610, 700], 'epark', 'E');
        const blocks = [...cells.values()];
        for (const c of blocks) {
            if (c.taken === 'luxa') continue;   // 巨蛋那四格：廣場鋪在地上、圓環路蓋在上面
            RD.rect(xs[c.i], ys[c.j], xs[c.i + 1], ys[c.j + 1]);
            const L = cells.get((c.i - 1) + ',' + c.j), T = cells.get(c.i + ',' + (c.j - 1));
            if (L && !(c.merged && L.merged && c.taken === L.taken)) RD.dashes('y', xs[c.i], ys[c.j], ys[c.j + 1], wx(c.i) === 15);
            if (T && !(c.merged && T.merged && c.taken === T.taken)) RD.dashes('x', ys[c.j], xs[c.i], xs[c.i + 1], wy(c.j) === 15);
            if (wx(c.i) === 15 && wy(c.j) === 15 && L && T && cells.get((c.i - 1) + ',' + (c.j - 1))) RD.zebra(xs[c.i] - 7.5, ys[c.j] - 7.5, 15, 15);
            if (R() < 0.7) RD.lamp(c.x0 - 1.5, c.y1 + 1.5);
            if (R() < 0.5) RD.lamp(c.x1 + 1.5, (c.y0 + c.y1) / 2);
        }
        // 併起來的大塊：中間的路蓋回地面（巨蛋廣場）
        // 大路往外接到環島路：沿大路走，在環島路裡面的那幾段鋪路、畫線
        const arterialRuns = [];
        for (let i = -30; i < 30; i++) if (wx(i) === 15) {
            const x = xs[i]; let run = null;
            for (let y = -1000; y <= 1300; y += 4) {
                const ok = inRing(x, y) && !(x > A.x0 - 2 && x < A.x1 + 2 && y > A.y0 && y < A.y1);
                if (ok && !run) run = [y, y]; else if (ok) run[1] = y; else if (run) { if (run[1] - run[0] > 30) arterialRuns.push(['y', x, run[0] - 4, run[1] + 4]); run = null; }
            }
        }
        for (let j = -30; j < 30; j++) if (wy(j) === 15) {
            const y = ys[j]; let run = null;
            for (let x = -300; x <= 2600; x += 4) {
                const ok = inRing(x, y) && !(x > A.x0 && x < A.x1 && y > A.y0 - 2 && y < A.y1 + 2);
                if (ok && !run) run = [x, x]; else if (ok) run[1] = x; else if (run) { if (run[1] - run[0] > 30) arterialRuns.push(['x', y, run[0] - 4, run[1] + 4]); run = null; }
            }
        }
        for (const [ax, c, a, b] of arterialRuns) {
            if (ax === 'y') RD.rect(c - 7.5, a, c + 7.5, b); else RD.rect(a, c - 7.5, b, c + 7.5);
            RD.dashes(ax === 'y' ? 'y' : 'x', c, a, b, true);
            for (let t = a + 10; t < b - 5; t += 22) RD.lamp(ax === 'y' ? c + 8.5 : t, ax === 'y' ? t : c + 8.5);
        }
        // 環島路（彎的）＋兩邊行道樹
        RD.curve(ringC, 9, true, true);
        for (const l of oldStreets) { const lr = l.filter(p => onLand(p[0], p[1])); if (lr.length > 4) { RD.curve(lr, 11, false, true); for (const p of alongPts(lr, 16, 4)) RD.lamp(p.x - p.dy * 7, p.y + p.dx * 7); } }
        for (const p of alongPts(ringC.concat([ringC[0]]), 20, 5)) RD.lamp(p.x - p.dy * 5.5 * IN, p.y + p.dx * 5.5 * IN);
        // 巨蛋外的圓環路
        if (luxa) {
            const rr = 44, cc = []; for (let q = 0; q < 48; q++) { const t = q / 48 * Math.PI * 2; cc.push([luxa.cx + Math.cos(t) * rr, luxa.cy + Math.sin(t) * rr * 0.72]); }
            RD.curve(cc, 8, true, true);
            for (const p of alongPts(cc.concat([cc[0]]), 14)) RD.lamp(p.x - p.dy * 5, p.y + p.dx * 5);
        }
        RD.flush();

        // ---------- 海岸帶的樹：環島路兩邊一排、海邊零散、空地一片片 ----------
        {
            const list = [], rr = rngOf(hashStr('coastTrees'));
            for (const off of [7, -7]) for (const p of alongPts(offsetLine(ringC, IN * off, true), 6.5, rr() * 3)) {
                const x = p.x, y = p.y;
                if (!onLand(x, y) || (x > A.x0 - 3 && x < A.x1 + 3 && y > A.y0 - 3 && y < A.y1 + 3) || (x > F.x0 - 3 && x < F.x1 + 3 && y > F.y0 - 3 && y < F.y1 + 3)) continue;
                if (rr() < 0.15) continue;
                list.push({ x, y, r: 2.1 + rr() * 0.6 });
            }
            // 海和環島路之間、環島路和街廓之間的空地：一片片樹林（照 5 的格子撒、抖一點）
            const nearRoad = (x, y) => arterialRuns.some(([ax, c, a2, b2]) => ax === 'y' ? Math.abs(x - c) < 10 && y > a2 && y < b2 : Math.abs(y - c) < 10 && x > a2 && x < b2);
            const ringSet = new Set(ringC.map(p => Math.floor(p[0] / 12) + ',' + Math.floor(p[1] / 12)));
            const nearRing = (x, y) => { for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (ringSet.has((Math.floor(x / 12) + dx) + ',' + (Math.floor(y / 12) + dy))) { return ringC.some(p => Math.abs(p[0] - x) < 9.5 && Math.abs(p[1] - y) < 9.5); } return false; };
            const bx = island.map(p => p[0]), by = island.map(p => p[1]);
            const idx = (arr, v) => { for (let q = -30; q < 30; q++) if (v >= arr[q] && v < arr[q + 1]) return q; return -99; };
            const blockAt = (x, y) => { for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (cells.has(idx(xs, x + dx) + ',' + idx(ys, y + dy))) return true; return false; };
            for (let x = Math.min(...bx); x < Math.max(...bx); x += 5.2) for (let y = Math.min(...by); y < Math.max(...by); y += 5.2) {
                if (rr() < 0.22) continue;
                const tx = x + (rr() - 0.5) * 2.6, ty = y + (rr() - 0.5) * 2.6;
                if (!deepIn(tx, ty, 6.5)) continue;
                if (tx > A.x0 - 4 && tx < A.x1 + 4 && ty > A.y0 - 4 && ty < A.y1 + 4) continue;
                if (tx > F.x0 - 4 && tx < F.x1 + 4 && ty > F.y0 - 4 && ty < F.y1 + 4) continue;
                if (nearRing(tx, ty) || nearRoad(tx, ty) || blockAt(tx, ty) || nearCurve(tx, ty, 9)) continue;
                list.push({ x: tx, y: ty, r: 2.2 + rr() * 1, kind: rr() < 0.22 ? 'conifer' : 'round' });
            }
            k.trees(list, 34);
        }

        // ---------- 各區的街廓 ----------
        for (const c of blocks) {
            if (c.taken) continue;
            const T = DIST[c.d], r = R();
            if (c.d === 'E') { if (r < 0.07) B.park(c); else if (r < 0.15) B.apts(c, T); else if (r < 0.5) { const m = (c.x0 + c.x1) / 2; B.homes({ x0: c.x0, y0: c.y0, x1: m - 3.5, y1: c.y1 }, T); B.homes({ x0: m + 3.5, y0: c.y0, x1: c.x1, y1: c.y1 }, T); } else B.homes(c, T); }
            else if (c.d === 'C') { if (r < 0.2) B.park(c); else if (r < 0.5) B.courtyard(c, T); else if (r < 0.62) B.apts(c, T); else B.homes(c, T); }
            else if (c.d === 'B') { if (r < 0.08) B.park(c); else if (r < 0.62) B.fun(c, T); else if (r < 0.78) B.apts(c, T, { h: 16 }); else B.homes(c, T); }
            else if (c.d === 'A') B.offices(c, T, { hmin: 34, hmax: 95, towerP: 0.82, parkP: 0.08 });
            else if (c.d === 'F') {
                const i = B.base(c, 'concrete');
                if (r < 0.45) B.containers(i.x0 + 2, i.y0 + 2, i.x1 - 2, i.y1 - 2, T);
                else { const mid = (i.x0 + i.x1) / 2; B.obj((i.x0 + mid) / 2, (i.y0 + i.y1) / 2, B.warehouse(i.x0 + 2, i.y0 + 3, mid - 2, i.y1 - 3, T)); if (R() < 0.6) B.obj((mid + i.x1) / 2, (i.y0 + i.y1) / 2, B.warehouse(mid + 2, i.y0 + 3, i.x1 - 2, i.y1 - 3, T)); else B.containers(mid + 2, i.y0 + 2, i.x1 - 2, i.y1 - 2, T); }
            }
        }
        // 大路兩側的行道樹（LAB：固定間距 11，種在人行道上）
        for (const c of blocks) {
            if (c.d === 'F' || c.d === 'A' || c.merged) continue;
            const T = [];
            if (wx(c.i) === 15) for (const p of alongPts([[c.x0 + 1.4, c.y0 + 3], [c.x0 + 1.4, c.y1 - 3]], 11)) T.push({ x: p.x, y: p.y, r: 2.1 });
            if (wx(c.i + 1) === 15) for (const p of alongPts([[c.x1 - 1.4, c.y0 + 3], [c.x1 - 1.4, c.y1 - 3]], 11)) T.push({ x: p.x, y: p.y, r: 2.1 });
            if (wy(c.j) === 15) for (const p of alongPts([[c.x0 + 3, c.y0 + 1.4], [c.x1 - 3, c.y0 + 1.4]], 11)) T.push({ x: p.x, y: p.y, r: 2.1 });
            if (wy(c.j + 1) === 15) for (const p of alongPts([[c.x0 + 3, c.y1 - 1.4], [c.x1 - 3, c.y1 - 1.4]], 11)) T.push({ x: p.x, y: p.y, r: 2.1 });
            B.trees.push(...T);
        }
        for (const pk of [cpark, epark]) if (pk) B.park({ x0: pk.x0, y0: pk.y0, x1: pk.x1, y1: pk.y1 }, { n: 34, big: true });
        // 地標
        const glowB = S.night || time === 'dusk';
        if (luxa) {
            const i = { x0: luxa.x0, y0: luxa.y0, x1: luxa.x1, y1: luxa.y1 };
            S.add('ground', `<path d="${S.dpath(k.rect(xs[luxa.cells[0].i] - 2, ys[luxa.cells[0].j] - 2, xs[luxa.cells[3].i + 1] + 2, ys[luxa.cells[3].j + 1] + 2, 0))}" fill="${g(PAL.plaza)}"/>`);
            // 圓環裡是草地、外面四個角廣場種樹
            const lawnE = []; for (let q = 0; q < 40; q++) { const t = q / 40 * Math.PI * 2; lawnE.push([luxa.cx + Math.cos(t) * 39.5, luxa.cy + Math.sin(t) * 27.5, 0]); }
            S.add('lot', `<path d="${S.dpath(lawnE)}" fill="${g(PAL.lawn)}"/>`);
            for (const [ax, ay] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let q = 0; q < 4; q++) B.trees.push({ x: luxa.cx + ax * (52 + R() * 8), y: luxa.cy + ay * (40 + R() * 4), r: 2.2 });
            S.obj(cam.depth(luxa.cx, luxa.cy), B.domeShape(luxa.cx, luxa.cy, 30, 8, { glass: glowB ? '#6b55d0' : '#c7cbd8', base: '#e3dbe4', rib: '#ffffff', ribs: 24, flat: 0.62, band: glowB ? '#ff4fb8' : '#c06c84', ribC: glowB ? '#e2b8ff' : null, glow: glowB ? '#b47cff' : null, lw: 0.45 }));
            for (const [ax, ay] of [[-34, -6], [34, -10], [-28, 18], [30, 20]]) S.obj(cam.depth(luxa.cx + ax, luxa.cy + ay), B.domeShape(luxa.cx + ax, luxa.cy + ay, 5.5, 5, { glass: glowB ? '#5568d8' : '#8fa3c9', base: '#ece4ea', ribs: 8 }));
            pinAt.B = toR(luxa.cx, luxa.cy, 26);
        }
        if (nova) {
            const i = B.base(nova, 'plaza'), cx = (i.x0 + i.x1) / 2, cy = (i.y0 + i.y1) / 2, R1 = 17, R0 = 8;
            const ringP = (r, z) => { const a = cam.pr(cx, cy, z); return `M${f1(a[0] - r)},${f1(a[1])}a${f1(r)},${f1(r * cam.sP)} 0 1,0 ${f1(2 * r)},0a${f1(r)},${f1(r * cam.sP)} 0 1,0 ${f1(-2 * r)},0`; };
            const a0 = cam.pr(cx, cy, 0), a1 = cam.pr(cx, cy, 12), ry = R1 * cam.sP;
            let s = `<path d="M${f1(a0[0] - R1)},${f1(a0[1])}A${R1},${f1(ry)} 0 0 0 ${f1(a0[0] + R1)},${f1(a0[1])}L${f1(a1[0] + R1)},${f1(a1[1])}A${R1},${f1(ry)} 0 0 1 ${f1(a1[0] - R1)},${f1(a1[1])}Z" fill="${g('#efe3ea')}"/>`;
            for (let fl = 0; fl < 3; fl++) { const za = 1.2 + fl * 3.6, zb = za + 2, p = cam.pr(cx, cy, za), q = cam.pr(cx, cy, zb); s += `<path d="M${f1(p[0] - R1 * 0.99)},${f1(p[1])}A${f1(R1 * 0.99)},${f1(ry * 0.99)} 0 0 0 ${f1(p[0] + R1 * 0.99)},${f1(p[1])}L${f1(q[0] + R1 * 0.99)},${f1(q[1])}A${f1(R1 * 0.99)},${f1(ry * 0.99)} 0 0 1 ${f1(q[0] - R1 * 0.99)},${f1(q[1])}Z" fill="${glowB ? (fl === 1 ? '#ff8ad8' : '#ffd99a') : g('#7f8fb6')}" stroke="none"/>`; }
            s += `<path d="M${f1(a0[0] + R1 * 0.2)},${f1(a0[1] + ry)}A${R1},${f1(ry)} 0 0 0 ${f1(a0[0] + R1)},${f1(a0[1])}L${f1(a1[0] + R1)},${f1(a1[1])}A${R1},${f1(ry)} 0 0 1 ${f1(a1[0] + R1 * 0.2)},${f1(a1[1] + ry)}Z" fill="rgba(10,20,40,.16)" stroke="none"/>`;
            s += `<path d="${ringP(R1, 12) + ringP(R0, 12)}" fill="${g('#d8c4d2')}" fill-rule="evenodd"/><path d="${ringP(R0, 3)}" fill="${g(PAL.lawn)}" stroke="none"/><path d="${ringP(R1 - 2, 12.2)}" fill="none" stroke="${glowB ? '#ff4fb8' : g('#b48aa8')}" stroke-width="${glowB ? 1 : 0.5}"/>`;
            S.obj(cam.depth(cx, cy) + 1, s);
            k.shadow(cx - R1, cy - R1 * 0.5, cx + R1, cy + R1 * 0.5, 12);
        }
        if (fount) { const [cx, cy] = B.park(fount, { fountain: true, n: 5 }); const q = toR(cx, cy, 0); live.fountain = { x: Math.round(q[0] * 1e4) / 1e4, y: Math.round(q[1] * 1e4) / 1e4 }; pinAt.C = toR(cx, cy, 2); }
        if (hall) { const [cx, cy, h] = B.courtyard(hall, DIST.C, { h: 12 }); S.obj(cam.depth(cx, cy) + 0.3, B.domeShape(cx, cy, 9, 15, { glass: '#a9c1d8', base: '#f3ead8', ribs: 12 })); }
        if (hosp) {
            const i = B.base(hosp, 'lawn'), x0 = i.x0 + 6, x1 = i.x1 - 6, y0 = i.y0 + 5, y1 = i.y1 - 8, H = 20;
            B.obj((x0 + x1) / 2, (y0 + y1) / 2, B.midrise(x0, y0, x1, y1, H, { walls: ['#f7f6f2'], roofs: ['#e8e9ea'], glass: ['#7fa8c8'] }, { wall: '#f7f6f2', roof: '#e3e6e8' }));
            const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
            S.obj(cam.depth(cx, cy) + 0.2, S.poly(k.rect(cx - 1.4, cy - 5, cx + 1.4, cy + 5, H + 0.1), '#e04848', ' stroke="none"') + S.poly(k.rect(cx - 5, cy - 1.4, cx + 5, cy + 1.4, H + 0.1), '#e04848', ' stroke="none"'));
        }
        if (ruin) { const [cx, cy] = B.clockTower(ruin); pinAt.E = toR(cx, cy, 30); }
        if (odd) B.dome(odd, { glass: S.night ? '#3f72b8' : '#7fa9cf', ribC: S.night ? '#9fe8ff' : null });
        // A：平台邊的行道樹、尖塔群
        const At = DIST.A;
        if (spire) { B.base(spire, 'pave'); const v = B.tower(spire.cx, spire.cy, 26, 24, 150, { glass: '#4c86bd', tiers: [[1, 0.42], [0.8, 0.36], [0.58, 0.22]], crown: 'spire', spire: 95, hi: '#e0b24a', podiumC: At.podium, tip: tipBeacon('251,191,36', 1.25, 2.1) }); B.obj(spire.cx, spire.cy, v, 0.5); pinAt.A = toR(spire.cx, spire.cy, 110); }
        if (hq) { B.base(hq, 'pave'); B.obj(hq.cx, hq.cy, B.tower(hq.cx - 4, hq.cy - 2, 26, 20, 118, { glass: '#5b95c6', tiers: [[1, 0.7], [0.82, 0.3]], crown: 'slant', podiumC: At.podium })); }
        if (orion) { B.base(orion, 'pave'); B.obj(orion.cx, orion.cy, B.tower(orion.cx, orion.cy, 24, 24, 128, { glass: '#3f74a6', tiers: [[1, 0.6], [0.86, 0.25], [0.7, 0.15]], crown: 'crown', podiumC: At.podium, tip: tipBeacon('239,68,68', 0.9, 2.4) })); }
        if (hub) {
            const i = B.base(hub, 'pave'), x0 = i.x0 + 3, x1 = i.x1 - 3, y0 = i.y0 + 6, y1 = i.y1 - 6;
            const bf = k.boxF(x0, y0, x1, y1, 0, 8, '#eef1f4', null);
            let lob = ''; for (const ff of bf.seen) lob += S.poly(k.onFace(ff, 0.04, 0.96, 0.1, 0.8), S.night ? '#f3d9a0' : g('#a9cfe6'), ' stroke="none"');
            B.obj((x0 + x1) / 2, (y0 + y1) / 2, bf.s + lob + k.roof(x0, y0, x1, y1, 8, 7, 1, 'x', 'gable', '#c9d6e0', '#eef1f4'));
            k.shadow(x0, y0, x1, y1, 12);
        }
        for (const p of alongPts([[A.x0 + 3, A.y1 - 4], [A.x1 - 3, A.y1 - 4]], 8, 2)) B.trees.push({ x: p.x, y: p.y, r: 2 });
        for (const p of alongPts([[A.x1 - 4, A.y0 + 3], [A.x1 - 4, A.y1 - 3]], 8, 2)) B.trees.push({ x: p.x, y: p.y, r: 2 });
        // F：碼頭吊車、一艘貨櫃船、五座通訊塔
        {
            for (const p of piers) for (const fx of [0.3, 0.62]) B.crane(p.x0 + (p.x1 - p.x0) * fx, p.y0 + 4, [0, -1]);
            for (let q = 0; q < 3; q++) B.crane(F.x1 - 8, F.y0 + 30 + q * 38, [1, 0]);
            // 貨櫃船：停在第二座碼頭北邊
            const sp = piers[1], sx0 = sp.x0 + 8, sx1 = sp.x1 - 4, sy0 = sp.y0 - 15, sy1 = sp.y0 - 4;
            let ship = k.box(sx0, sy0, sx1, sy1, -9, -4, '#3a4a66', '#c94b3c');
            const bow = [[sx1, sy0, -4], [sx1 + 8, (sy0 + sy1) / 2, -4], [sx1, sy1, -4]];
            ship += S.poly(bow, g('#c94b3c')) + S.poly([[sx1, sy1, -9], [sx1 + 8, (sy0 + sy1) / 2, -9], [sx1 + 8, (sy0 + sy1) / 2, -4], [sx1, sy1, -4]], S.shade('#3a4a66', [1, 1, 0]));
            for (let x = sx0 + 10; x < sx1 - 4; x += 6.4) for (let y = sy0 + 1; y < sy1 - 2; y += 3) { const hh = 1 + Math.floor(R() * 2); for (let z = 0; z < hh; z++) ship += k.box(x, y, x + 6, y + 2.6, -4 + z * 2.6, -4 + z * 2.6 + 2.5, pick(DIST.F.box)); }
            ship += k.box(sx0 + 1, sy0 + 1, sx0 + 8, sy1 - 1, -4, 5, '#f2f0ea', '#d8d4cc');
            S.obj(cam.depth((sx0 + sx1) / 2, (sy0 + sy1) / 2) - 1, ship);
            for (let q = 0; q < 5; q++) {
                const x = F.x0 + 34 + q * 44, y = F.y0 + 6, h = 62;
                const b0 = cam.pr(x - 2.2, y, 0), b1 = cam.pr(x + 2.2, y, 0), t0 = cam.pr(x - 0.6, y, h), t1 = cam.pr(x + 0.6, y, h);
                let s = `<path d="M${f1(b0[0])},${f1(b0[1])}L${f1(t0[0])},${f1(t0[1])}L${f1(t1[0])},${f1(t1[1])}L${f1(b1[0])},${f1(b1[1])}Z" fill="${g('#f2f2f0')}"/>`;
                for (const zz of [0.5, 0.7, 0.88]) { const a = cam.pr(x - 2.2 + 1.6 * zz, y, h * zz), b2 = cam.pr(x + 2.2 - 1.6 * zz, y, h * zz), a2 = cam.pr(x - 2.2 + 1.6 * (zz + 0.06), y, h * (zz + 0.06)), b3 = cam.pr(x + 2.2 - 1.6 * (zz + 0.06), y, h * (zz + 0.06)); s += `<path d="M${f1(a[0])},${f1(a[1])}L${f1(b2[0])},${f1(b2[1])}L${f1(b3[0])},${f1(b3[1])}L${f1(a2[0])},${f1(a2[1])}Z" fill="${g('#d8473b')}" stroke="none"/>`; }
                const pl = cam.pr(x, y, h * 0.62); s += `<ellipse cx="${f1(pl[0])}" cy="${f1(pl[1])}" rx="3.4" ry="1.5" fill="${g('#e6e6e2')}"/>`;
                S.obj(cam.depth(x, y) + 0.2, s);
                k.shadow(x - 1, y - 1, x + 1, y + 1, h);
                tipBeacon('239,68,68', 1, 2.6)(x, y, h + 1);
            }
            pinAt.F = toR((F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2 + 6, 0);
            // 港區夜裡的探照燈
        }
        // D 象牙高地的地標（照參考圖的位置：右邊私人機場、中間高爾夫＋馬場、左中黑曜會所、左邊守望塔酒店、
        //   左下沿岸商店長廊和高架軌道、靠天城那側的遊艇港＋防波堤）。都蓋在最上一層坪上，畫之前先量放不放得下
        const Z3 = 3 * TZ, topT = terraces[3];
        const reserved = [];
        const fitsTop = (cx, cy, hw, hd) => [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]].every(([a, b]) => pip([cx + a * (hw + 4), cy + b * (hd + 4)], topT));
        const placeTop = (sx, sy, hw, hd) => {   // 從描點那一點往外找第一個放得下、不壓到別的地標的地方
            const c0 = W2([sx, sy]);
            for (let r = 0; r < 160; r += 6) for (let a = 0; a < (r ? 16 : 1); a++) {
                const x = c0[0] + Math.cos(a / 16 * Math.PI * 2) * r, y = c0[1] + Math.sin(a / 16 * Math.PI * 2) * r;
                if (fitsTop(x, y, hw, hd) && !reserved.some(o => Math.abs(o.x - x) < o.hw + hw + 6 && Math.abs(o.y - y) < o.hd + hd + 6)) { const o = { x, y, hw, hd }; reserved.push(o); return o; }
            }
            return null;
        };
        const estPolys = [];   // 總覽第二層坡上各家莊園佔的那一段（普通大宅和樹不蓋進去）
        const inReserved = (x, y, m) => reserved.some(o => Math.abs(o.x - x) < o.hw + (m || 0) && Math.abs(o.y - y) < o.hd + (m || 0)) || estPolys.some(pp => pip([x, y], pp));
        const lawnAt = (o, z, c) => S.add('lot', `<path d="${S.dpath(k.rect(o.x - o.hw, o.y - o.hd, o.x + o.hw, o.y + o.hd, z))}" fill="${g(c || '#86b85a')}"/>`);
        const Dtrees = [];
        {
            // 私人機場：跑道（虛線、兩端白條）、滑行道、停機坪、航廈、三架小飛機
            const af = placeTop(1800, 30, 118, 44);
            if (af) {
                const { x: X0, y: Y0 } = af, z = Z3 + 0.05, K = 1.75, x = X0, y = Y0;
                const sx = v => X0 + (v - X0) * K, sy = v => Y0 + (v - Y0) * K;
                lawnAt(af, z, '#9ac868');
                S.add('lot', `<path d="${S.dpath(k.rect(x - 64 * K, y + 6 * K, x + 64 * K, y + 18 * K, z))}" fill="${g('#8e9298')}"/><path d="${S.dpath(k.rect(x - 50 * K, y - 6 * K, x + 30 * K, y + 6 * K, z))}" fill="${g('#c9c6bd')}"/>`);
                let dsh = ''; for (let q = x - 56 * K; q < x + 52 * K; q += 10) dsh += S.dpath(k.rect(q, y + 11.6 * K, q + 5.5, y + 12.4 * K, z));
                for (const e of [x - 62 * K, x + 58 * K]) for (let q = 0; q < 4; q++) dsh += S.dpath(k.rect(e, y + 7.5 * K + q * 2.6, e + 4, y + 8.5 * K + q * 2.6, z));
                S.add('mark', `<path d="${dsh}" fill="${g('#f4f4ef')}"/>`);
                const bf = k.boxF(x - 46 * K, y - 22 * K, x - 6 * K, y - 9 * K, Z3, Z3 + 6, '#f3eee4', null);
                let lob = ''; for (const ff of bf.seen) lob += S.poly(k.onFace(ff, 0.03, 0.97, 0.15, 0.85), S.night ? '#f3d9a0' : g('#a9cfe6'), ' stroke="none"');
                B.obj(x - 26 * K, y - 15 * K, bf.s + lob + k.roof(x - 46 * K, y - 22 * K, x - 6 * K, y - 9 * K, Z3 + 6, 4, 0.8, 'x', 'gable', '#cfd8e0', '#f3eee4'));
                for (const [px, py] of [[x - 36 * K, y - 1 * K], [x - 18 * K, y - 2 * K], [x + 2 * K, y - 1 * K]]) {
                    const pl = [[px - 4.6 * K, py, z + 0.5], [px + 4.6 * K, py, z + 0.5]], wg = [[px - 0.6 * K, py - 4.6 * K, z + 0.5], [px + 1 * K, py - 4.6 * K, z + 0.5], [px + 1 * K, py + 4.6 * K, z + 0.5], [px - 0.6 * K, py + 4.6 * K, z + 0.5]];
                    S.obj(cam.depth(px, py), `<path d="M${S.P(...pl[0])}L${S.P(...pl[1])}" stroke="${g('#f6f6f2')}" stroke-width="1.3" stroke-linecap="round"/>` + S.poly(wg, g('#f6f6f2'), ` stroke="${g('#8b95a0')}" stroke-width=".15"`));
                }
                for (let q = x - 64 * K; q < x + 64 * K; q += 9) Dtrees.push({ x: q, y: y + 23 * K, r: 1.8, z: Z3, kind: 'conifer' });
            }
            // 高爾夫球場（淺綠球道、沙坑、果嶺旗、小池塘）＋馬場（沙色橢圓跑道、白圍欄、馬廄）
            const gf = placeTop(1640, 120, 84, 52);
            if (gf) {
                const { x, y } = gf, z = Z3 + 0.05, K = 1.7;
                const blob = (cx, cy, rx, ry, c, lyr, dz) => { const pts = []; for (let q = 0; q < 18; q++) { const t = q / 18 * Math.PI * 2; pts.push([cx + Math.cos(t) * rx * (0.85 + 0.15 * Math.sin(t * 3)), cy + Math.sin(t) * ry * (0.85 + 0.15 * Math.cos(t * 2)), z + (dz || 0)]); } S.add(lyr || 'lot', `<path d="${S.dpath(pts)}" fill="${c}"/>`); };
                blob(x, y, 50 * K, 30 * K, g('#8cc35a')); blob(x - 18 * K, y - 6 * K, 24 * K, 10 * K, g('#a6d470')); blob(x + 16 * K, y + 6 * K, 22 * K, 9 * K, g('#a6d470'));
                blob(x + 30 * K, y + 10 * K, 5 * K, 3.4 * K, g('#c3e58a')); blob(x - 34 * K, y - 10 * K, 5 * K, 3.4 * K, g('#c3e58a'));
                for (const [bx, by] of [[x - 8 * K, y + 2 * K], [x + 6 * K, y - 4 * K], [x + 24 * K, y + 2 * K]]) blob(bx, by, 3.2 * K, 2 * K, g('#ece0b4'), 'mark');
                blob(x + 2 * K, y + 18 * K, 7 * K, 4 * K, S.night ? '#1d4f7a' : g('#4fa3c9'), 'mark');
                for (const [fx, fy] of [[x + 30 * K, y + 10 * K], [x - 34 * K, y - 10 * K]]) { const a = cam.pr(fx, fy, z), b2 = cam.pr(fx, fy, z + 4); S.obj(cam.depth(fx, fy), `<path d="M${f1(a[0])},${f1(a[1])}L${f1(b2[0])},${f1(b2[1])}" stroke="${g('#f4f4ef')}" stroke-width=".3"/><path d="M${f1(b2[0])},${f1(b2[1])}l1.6,.5l-1.6,.7Z" fill="#e0453a"/>`, 'n'); }
                const eq = placeTop(1540, 50, 26, 18);
                if (eq) {
                    const pts = []; for (let q = 0; q < 24; q++) { const t = q / 24 * Math.PI * 2; pts.push([eq.x + Math.cos(t) * 22, eq.y + Math.sin(t) * 14, Z3 + 0.06]); }
                    S.add('lot', `<path d="${S.dpath(pts)}" fill="${g('#d9c49a')}" stroke="${g('#f6f4ee')}" stroke-width=".6"/>`);
                    B.obj(eq.x, eq.y - 17, k.house(eq.x - 12, eq.y - 21, eq.x + 12, eq.y - 15, { wall: '#efe4cf', roof: '#8a5a3a', kind: 'gable', door: 'S', z: Z3, rng: R }));
                }
                for (let q = 0; q < 26; q++) { const t = q / 26 * Math.PI * 2; Dtrees.push({ x: x + Math.cos(t) * 86, y: y + Math.sin(t) * 55, r: 2.1, z: Z3, kind: q % 2 ? 'conifer' : 'round' }); }
            }
            // 黑曜會所（拍賣會）：深色多角的建築、斜切屋頂、前面一池倒影水
            const ob = placeTop(1480, 175, 34, 34);
            if (ob) {
                const { x, y } = ob, z = Z3, OS = 1.55;
                S.add('lot', `<path d="${S.dpath(k.rect(x - 31, y - 31, x + 31, y + 31, z + 0.04))}" fill="${g('#e8e0cc')}"/>`);
                const oct = (r, zz) => Array.from({ length: 8 }, (_, q) => { const t = (q + 0.5) / 8 * Math.PI * 2; return [x + Math.cos(t) * r, y - 5 + Math.sin(t) * r, zz]; });
                const lo = oct(12 * OS, z), hi = oct(12 * OS, z + 12), top = [x, y - 5, z + 22];
                let s2 = '';
                for (let q = 0; q < 8; q++) {
                    const a = lo[q], b2 = lo[(q + 1) % 8], c = hi[(q + 1) % 8], dd = hi[q], n = [(a[0] + b2[0]) / 2 - x, (a[1] + b2[1]) / 2 - (y - 5), 0];
                    if (!cam.vis(n)) continue;
                    s2 += S.poly([a, b2, c, dd], S.shade('#3a3d46', n)) + S.poly([[a[0], a[1], z + 2.5], [b2[0], b2[1], z + 2.5], [b2[0], b2[1], z + 3.6], [a[0], a[1], z + 3.6]], S.night ? '#f3c97a' : g('#55607a'), ' stroke="none"');
                }
                for (let q = 0; q < 8; q++) { const a = hi[q], b2 = hi[(q + 1) % 8], n = [(a[0] + b2[0]) / 2 - x, (a[1] + b2[1]) / 2 - (y - 5), 9]; if (!cam.vis(n)) continue; s2 += S.poly([a, b2, top], S.shade('#2a2c33', n, 0.7)); }
                B.obj(x, y - 5, s2); k.shadow(x - 19, y - 24, x + 19, y + 14, 22, z);
                S.add('lot', `<path d="${S.dpath(k.rect(x - 14, y + 15, x + 14, y + 28, z + 0.05))}" fill="${g('#f1ece1')}"/><path d="${S.dpath(k.rect(x - 12.4, y + 16.4, x + 12.4, y + 26.6, z + 0.06))}" fill="${S.night ? '#1d3f66' : g('#3f86b8')}"/>`);
            }
        }
        // D：九家本家（照方位：洛爾德正中最高一階、卡萊爾東、蘭開斯特西邊山脊、克特羅斯北岸、貝爾德南、白家東南靠天城、林家西南靠 C 區、維斯頓和雲家在拍賣會那一帶藝文區；雲家最小最矮）
        {
            const MN = Manors(S, k, B, R, cam, 1);
            const inL = terraces.map(t => inward(t, 4)), upL = terraces.map((t, i) => i < 3 ? offsetLine(terraces[i + 1], -IN * 6, true) : null);
            const fitsLvl = (x, y, hw, hd, lv) => [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]].every(([a, b]) => { const p = [x + a * (hw + 3), y + b * (hd + 3)]; return pip(p, inL[lv]) && (lv === 3 || !pip(p, upL[lv])); }) && [-1, 0, 1].every(a => pip([x + a * hw, y - hd - 18], inL[lv]) && pip([x + a * (hw + 6), y + hd + 8], inL[lv])) && inFrame(x, y + hd, lv * TZ);   // 後緣多留一段：太貼坡邊，低一層那條路的標線會畫到地上
            const placeLvl = (sx, sy, hw, hd, lvs) => {
                const c0 = W2([sx, sy]);
                for (let r = 0; r < 140; r += 5) for (let a = 0; a < (r ? 20 : 1); a++) for (const lv of lvs) {
                    const x = c0[0] + Math.cos(a / 20 * Math.PI * 2) * r, y = c0[1] + Math.sin(a / 20 * Math.PI * 2) * r;
                    if (fitsLvl(x, y, hw, hd, lv) && !reserved.some(o => Math.abs(o.x - x) < o.hw + hw + 5 && Math.abs(o.y - y) < o.hd + hd + 5)) { const o = { x, y, hw, hd, lv }; reserved.push(o); return o; }
                }
                return null;
            };
            // 最上一層：洛爾德（正中最高）、維斯頓
            const estPlot = (o, z) => {   // 莊園輪廓：主宅外一圈修過的草地＋一圈樹（林帶）
                const m = o.lv === 1 ? 4 : 6, r = { x0: o.x - o.hw - m, y0: o.y - o.hd - m, x1: o.x + o.hw + m, y1: o.y + o.hd + m }, cc = Math.min(o.hw, o.hd) * 0.6;
                if (o.lv !== 1) S.add('lot', `<path d="${S.dpath([[r.x0 + cc, r.y0, z + 0.03], [r.x1 - cc, r.y0, z + 0.03], [r.x1, r.y0 + cc, z + 0.03], [r.x1, r.y1 - cc, z + 0.03], [r.x1 - cc, r.y1, z + 0.03], [r.x0 + cc, r.y1, z + 0.03], [r.x0, r.y1 - cc, z + 0.03], [r.x0, r.y0 + cc, z + 0.03]])}" fill="${g('#9ccd68')}" stroke="${g('#e2d6bc')}" stroke-width="${f1(0.5 * cam.s)}"/>`);   // 切角的地＋一圈矮石牆
                for (const p of alongPts([[r.x0, r.y1], [r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1]], 4.2)) if (p.y < o.y + o.hd * 0.5) Dtrees.push({ x: p.x + (R() - 0.5), y: p.y + (R() - 0.5), r: 1.9 + R() * 0.6, z, kind: R() < 0.4 ? 'conifer' : 'round' });
            };
            const drawEst = (key, o, z, hs) => {   // hs：主宅整棟放大（不圍樹籬方框）
                estPlot(o, z);
                const SV = scaledView(S, o.x, o.y, z, hs || 1), MNs = Manors(SV.S, SV.k, B, R, SV.cam, 1, SV), h2 = hs || 1;
                MNs.draw(key, { x0: o.x - o.hw / h2, y0: o.y - o.hd / h2, x1: o.x + o.hw / h2, y1: o.y + o.hd / h2 }, z, { bare: true });
                if (opt.__dbg) { const q = cam.pr(o.x, o.y, z); (opt.__dbg.manors = opt.__dbg.manors || []).push({ key, lv: o.lv, x: Math.round(q[0]), y: Math.round(q[1]) }); }
            };
            for (const [key, sx, sy, hw, hd] of [['Lorde_Manor', 1590, 205, 40, 26], ['Weston_Dancehall', 1420, 150, 28, 22]]) {
                const o = placeLvl(sx, sy, hw + 6, hd + 6, [3]) || placeLvl(sx, sy, hw + 1, hd + 1, [3]); if (!o) continue;
                drawEst(key, { x: o.x, y: o.y, hw, hd, lv: 3 }, 3 * TZ, 1.25);
            }
            // 第二層那一圈寬坡：沿海七家照方位（畫面上的角度，0＝右、往下為正）放，放不下就縮一點再找
            // 量離第二層坡邊多遠（大距離往內推多邊形會打結，改量點到邊的距離）
            const t1s = terraces[1].filter((_, i) => i % 2 === 0);
            const dEdge = (x, y) => { let m = 1e9; for (const q of t1s) { const d = (q[0] - x) * (q[0] - x) + (q[1] - y) * (q[1] - y); if (d < m) m = d; } return Math.sqrt(m); };
            const inBand = (x, y) => { if (!pip([x, y], terraces[1])) return false; const d = dEdge(x, y); return d >= 16 && d <= 53; };
            const fitsBand = (x, y, hw, hd) => [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]].every(([a, b]) => inBand(x + a * (hw + 1), y + b * (hd + 1))) && inFrame(x, y + hd, TZ);
            const c3 = terraces[3].reduce((a, p) => [a[0] + p[0] / terraces[3].length, a[1] + p[1] / terraces[3].length], [0, 0]), cS = cam.pr(c3[0], c3[1], 0);
            const mid = alongPts(inward(terraces[1], 34).concat([inward(terraces[1], 34)[0]]), 4).map((p, i) => ({ p, i })).filter(o => inBand(o.p.x, o.p.y)).map(({ p, i }) => { const q = cam.pr(p.x, p.y, TZ); return { x: p.x, y: p.y, dx: p.dx, dy: p.dy, i, a: Math.atan2(q[1] - cS[1], q[0] - cS[0]) * 180 / Math.PI }; });
            const angD = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
            for (const [key, ang, hw, hd] of [['Carlisle_Keep', -8, 15, 11], ['Lancaster_Lumen', 180, 16, 10], ['Ktros_Stronghold', -140, 13, 10], ['Baird_Clearhall', 100, 14, 11], ['Bai_Cloudtop', 62, 14, 11], ['Lin_Manor', 132, 16, 8], ['Yun_Courtyard', 156, 11, 9]]) {
                const cand = mid.slice().sort((p, q) => angD(p.a, ang) - angD(q.a, ang)).slice(0, 90);
                let o = null;
                for (const sc of [1, 0.85, 0.7]) { for (const c of cand) { const w2 = hw * sc + 4, d2 = hd * sc + 4; if (fitsBand(c.x, c.y, w2, d2) && !reserved.some(r => (Math.abs(r.x - c.x) < r.hw + w2 + 3 && Math.abs(r.y - c.y) < r.hd + d2 + 3) || (r.lv === 1 && Math.hypot(r.x - c.x, r.y - c.y) < 100))) { o = { x: c.x, y: c.y, hw: w2, hd: d2, lv: 1, i: c.i }; break; } } if (o) break; }
                if (!o) continue;
                reserved.push(o);
                // 這一家佔的那段坡：主宅前後各一段，坡外緣（路那側）到坡內緣；修剪過的草地、樹籬一圈、上坡那邊和兩頭一排樹
                const near = mid.filter(c => Math.hypot(c.x - o.x, c.y - o.y) < 50 && Math.abs(c.i - o.i) < 30).sort((a, b) => a.i - b.i);
                if (near.length > 3) {
                    const outer = near.map(c => [c.x + c.dy * IN * 16, c.y - c.dx * IN * 16]), inner = near.map(c => [c.x - c.dy * IN * 17, c.y + c.dx * IN * 17]);
                    const pp = outer.concat(inner.slice().reverse());
                    S.add('lot', `<path d="${S.dpath(pp.map(p => [p[0], p[1], TZ + 0.025]))}" fill="${g('#9ccd68')}" stroke="${g('#e2d6bc')}" stroke-width="${f1(0.5 * cam.s)}"/>`);
                    estPolys.push(pp);
                    for (const p of alongPts([outer[0]].concat(inner).concat([outer[outer.length - 1]]), 4)) if (Math.hypot(p.x - o.x, p.y - o.y) > Math.max(o.hw, o.hd) + 2) Dtrees.push({ x: p.x + (R() - 0.5), y: p.y + (R() - 0.5), r: 2 + R() * 0.6, z: TZ, kind: R() < 0.4 ? 'conifer' : 'round' });
                }
                drawEst(key, { x: o.x, y: o.y, hw: o.hw - 3, hd: o.hd - 3, lv: 1 }, TZ, 1.2);
            }
        }
        // D：坡上的宅邸（沿路兩邊）、頂上一片樹林、守望塔醫院
        {
            const T = DIST.D, spots = [];
            for (let i = 0; i < 3; i++) for (const p of alongPts(penRoads[i], 20, 8)) {
                const off = (R() < 0.5 ? 1 : -1) * 13, x = p.x - p.dy * off, y = p.y + p.dx * off, z = i * TZ;
                if (!inFrame(x, y, z) || !pip([x, y], terraces[i]) || !pip([x, y], inward(terraces[i], 4)) || (terraces[i + 1] && pip([x, y], offsetLine(terraces[i + 1], -IN * 6, true)))) continue;
                if (spots.some(s => Math.hypot(s.x - x, s.y - y) < 30) || inReserved(x, y, 32)) continue;
                if (R() < 0.8) continue;   // 普通大宅少一點，空出來的是林子
                spots.push({ x, y, z });
            }
            const xs2 = topT.map(p => p[0]), ys2 = topT.map(p => p[1]);
            if (opt.__dbg) { opt.__dbg.top = topT.map(p => cam.pr(p[0], p[1], 0)).map(q => [Math.round(q[0] - ML), Math.round(q[1] - MT)]); opt.__dbg.t1 = terraces[1].map(p => cam.pr(p[0], p[1], 0)).map(q => [Math.round(q[0] - ML), Math.round(q[1] - MT)]); }
            const forest = [];
            for (let n = 0; n < 4200; n++) {
                const x = Math.min(...xs2) + R() * (Math.max(...xs2) - Math.min(...xs2)), y = Math.min(...ys2) + R() * (Math.max(...ys2) - Math.min(...ys2));
                if (!pip([x, y], topT) || !pip([x, y], inward(topT, 4)) || !inFrame(x, y, 3 * TZ) || inReserved(x, y, 4)) continue;
                if (R() < 0.015 && !inReserved(x, y, 16) && !spots.some(s => Math.hypot(s.x - x, s.y - y) < 38)) { spots.push({ x, y, z: 3 * TZ, big: true }); continue; }
                if (spots.some(s => Math.hypot(s.x - x, s.y - y) < 16)) continue;
                if (forest.some(t => Math.abs(t.x - x) < 4.2 && Math.abs(t.y - y) < 4.2)) continue;
                forest.push({ x, y, r: 2.4 + R() * 1.1, z: 3 * TZ, kind: R() < 0.48 ? 'conifer' : 'round' });   // 柏樹多一點
            }
            // 坡面（每一層的邊）也種一圈
            for (let i = 1; i <= 3; i++) for (const p of alongPts(inward(terraces[i], 3), 6)) if (inFrame(p.x, p.y, i * TZ) && R() < 0.14 && !spots.some(s => Math.hypot(s.x - p.x, s.y - p.y) < 12) && !inReserved(p.x, p.y, 4)) forest.push({ x: p.x, y: p.y, r: 2.3 + R() * 0.8, z: i * TZ });
            k.trees(forest.concat(Dtrees), 30);
            let hospS = null, hd = 1e9;
            for (const s of spots) { const q = cam.pr(s.x, s.y, s.z), d = Math.hypot(q[0] - 1340, q[1] - 140); if (d < hd) { hd = d; hospS = s; } }
            for (const s of spots) {
                if (s === hospS) {
                    S.add('lot', `<path d="${S.dpath(k.rect(s.x - 16, s.y - 10, s.x + 16, s.y + 12, s.z))}" fill="${g(PAL.plaza)}"/>`);
                    // 守望塔酒店：米白高樓＋兩翼裙樓＋門廊
                    B.obj(s.x, s.y, B.tower(s.x, s.y, 12, 11, 78, { z: s.z, glass: '#7fa9cf', frame: '#f3ecdc', tiers: [[1, 0.78], [0.82, 0.22]], crown: 'crown', hi: '#d8c49a', podiumC: '#f6f2ea' }));
                    B.obj(s.x - 13, s.y + 4, B.midrise(s.x - 20, s.y - 3, s.x - 8, s.y + 10, 9, T, { z: s.z, wall: '#f3ecdc', roof: '#b8643f' }));
                    B.obj(s.x + 13, s.y + 4, B.midrise(s.x + 8, s.y - 3, s.x + 20, s.y + 10, 9, T, { z: s.z, wall: '#f3ecdc', roof: '#b8643f' }));
                    continue;
                }
                B.villa(s.x, s.y, s.z, T, s.big);
            }
            B.flush();
            const dc = W2([1467, 182]); pinAt.D = toR(dc[0], dc[1], 27);
        }
        B.flush();

        // ---------- 空軌（A→D、D→G） ----------
        const G0 = W2([1545, 487]), GH = 86;
        // 橋兩頭一定落在岸上的路：A 那頭接 A 填海地的沿岸路、D 那頭接半島的環岸路；中間照描的點，兩端各一段引道從路面爬上去
        const nearOn = (poly, p, closed) => {
            let best = null, bd = 1e9;
            const n = poly.length, m = closed ? n : n - 1;
            for (let i = 0; i < m; i++) {
                const a = poly[i], b = poly[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-9;
                const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)), q = [a[0] + dx * u, a[1] + dy * u], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
                if (d < bd) { bd = d; best = q; best.t = [dx, dy]; }
            }
            return best;
        };
        // 從路面垂直開出去一段再轉向對岸（不然引道會在岸邊打個勾）
        const leadOut = (q, toward, len) => { const l = Math.hypot(q.t[0], q.t[1]) || 1; let nx = -q.t[1] / l, ny = q.t[0] / l; if ((toward[0] - q[0]) * nx + (toward[1] - q[1]) * ny < 0) { nx = -nx; ny = -ny; } return [q[0] + nx * len, q[1] + ny * len]; };
        // A 朝海的兩面：y0 那面（朝北、上面那座橋）、x1 那面（朝東、下面那座橋）；路在岸壁內側一條
        const aH = wx(0) / 2 + 3, aNorth = [[A.x0 + aH + 40, A.y0 + 10], [A.x1 - aH, A.y0 + 10]], aEast = [[A.x1 - aH, A.y0 + 10], [A.x1 - aH, A.y1 - 10]];
        const dRoad = inward(pen, 15);
        // ends: [道路, 描的點]；zTop＝橋面高；zEnd＝函式時照比例給高度（往天城那條）
        function bridge(startRoad, mids, endRoad, zTop, zFn) {
            // 描的點只留海上的：上了對岸就從第一個落地點接路；離岸邊太近的點也拿掉（會打勾）
            const wet = p => !onLand(p[0], p[1]) && !pip(p, pen);
            const firstDry = endRoad ? mids.findIndex((p, i) => i > 0 && !wet(p)) : -1;
            const a = nearOn(startRoad, mids[0], startRoad.length > 2), b = endRoad ? nearOn(endRoad, mids[firstDry > 0 ? firstDry : mids.length - 1], true) : null;
            const inner = mids.slice(1, endRoad ? (firstDry > 0 ? firstDry : -1) : mids.length).filter(p => !endRoad || wet(p)).filter(p => Math.hypot(p[0] - a[0], p[1] - a[1]) > 55 && (!b || Math.hypot(p[0] - b[0], p[1] - b[1]) > 55));
            const pts = [a, leadOut(a, inner[0] || mids[mids.length - 1], 30)].concat(inner).concat(b ? [leadOut(b, inner[inner.length - 1] || a, 30), b] : []);
            const sm = smooth(pts, false, 6);
            const cum = [0]; for (let i = 1; i < sm.length; i++) cum.push(cum[i - 1] + Math.hypot(sm[i][0] - sm[i - 1][0], sm[i][1] - sm[i - 1][1]));
            const Lt = cum[cum.length - 1], Lr = 48, ez = t => t * t * (3 - 2 * t);
            const zs = cum.map((c, i) => zFn ? 0.3 + (zFn(i / (sm.length - 1)) - 0.3) * ez(Math.min(1, c / Lr)) : 0.3 + (zTop - 0.3) * ez(Math.min(1, c / Lr, (Lt - c) / Lr)));
            rail(sm, zs);
            return [a, b];
        }
        function rail(sm, zs) {
            const L = sm.length;
            const deck = sm.map((p, i) => [p[0], p[1], zs[i]]);
            let s = '';
            for (let i = 3; i < L - 2; i += 3) { const p = deck[i]; if (p[2] < 4) continue; const land = onLand(p[0], p[1]) || pip([p[0], p[1]], pen); s += k.box(p[0] - 1.1, p[1] - 1.1, p[0] + 1.1, p[1] + 1.1, land ? 0 : -9, p[2] - 1.6, '#cfcbc1'); }
            const line = 'M' + deck.map(p => S.P(p[0], p[1], p[2])).join('L'), under = 'M' + deck.map(p => S.P(p[0], p[1], p[2] - 1.6)).join('L');
            s += `<path d="${under}" fill="none" stroke="${g('#8f8b83')}" stroke-width="4.4" stroke-opacity="1" stroke-linecap="round"/><path d="${line}" fill="none" stroke="${g('#ebe8e0')}" stroke-width="3.6" stroke-opacity="1" stroke-linecap="round"/><path d="${line}" fill="none" stroke="${g('#b9b5ab')}" stroke-width=".4" stroke-opacity="1"/>`;
            if (S.lamps) s += `<path d="${line}" fill="none" stroke="#fff0c4" stroke-width="1.6" stroke-dasharray="1 4" stroke-linecap="round" stroke-opacity="${S.lamps}"/>`;
            const mid = sm[Math.floor(L / 2)];
            S.obj(cam.depth(mid[0], mid[1]) + 2, s);
            live.cars.push({ pts: deck.filter((p, i) => i % 3 === 0 || i === L - 1).map(p => toR(p[0], p[1], p[2] + 1).map(v => Math.round(v * 1e4) / 1e4).concat([Math.round(cam.depth(p[0], p[1]) * 10) / 10])), n: Math.max(3, Math.round(L / 6)), v: 0.04, elev: true });
        }
        const brU = bridge(aNorth, [[985, 238], [1060, 216], [1140, 200], [1236, 190]].map(W2), dRoad, 16);
        const brL = bridge(aEast, [[1000, 372], [1010, 398], [1110, 390], [1210, 352], [1290, 320]].map(W2), dRoad, 14);
        {   // D → 天城：從 D 的環岸路爬上去，落在天城平台邊上（平台是 G0 為中心、150×80 的橢圓，高 GH）
            const d0 = W2([1392, 362]), ga = Math.atan2((d0[1] - G0[1]) / 80, (d0[0] - G0[0]) / 150), gEnd = [G0[0] + Math.cos(ga) * 150 * 0.9, G0[1] + Math.sin(ga) * 80 * 0.9];
            const mid = [(d0[0] + gEnd[0]) / 2, (d0[1] + gEnd[1]) / 2];
            bridge(dRoad, [d0, mid, gEnd], null, 0, t => 22 + (GH - 22) * Math.pow(t, 1.2));
        }
        // D 沿岸：兩座橋落地點之間，岸邊一條高架軌道（照參考圖左下那條）＋內側一排有拱廊的商店長廊（白金長廊）
        if (brU[1] && brL[1]) {
            const near = q => { let bi = 0, bd = 1e9; dRoad.forEach((p, i) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; bi = i; } }); return bi; };
            let i0 = near(brU[1]), i1 = near(brL[1]);
            const n = dRoad.length, fwd = (i1 - i0 + n) % n, back = (i0 - i1 + n) % n;
            const seg = []; if (fwd <= back) for (let q = 0; q <= fwd; q++) seg.push(dRoad[(i0 + q) % n]); else for (let q = 0; q <= back; q++) seg.push(dRoad[(i0 - q + n) % n]);
            if (seg.length > 6) {
                const out = offsetLine(seg, -IN * 9, false).slice(2, -2);   // 往海那邊推一點，沿著岸
                const sm = smooth(out.filter((_, q) => q % 2 === 0), false, 4);
                rail(sm, sm.map(() => 10));
                const inner = offsetLine(seg, IN * 15, false).slice(3, -3);
                let last = null;
                for (const p of alongPts(inner, 15, 8)) {
                    if (last && Math.hypot(p.x - last[0], p.y - last[1]) < 14) continue;
                    if (!pip([p.x, p.y], pen) || pip([p.x, p.y], terraces[1])) continue;
                    last = [p.x, p.y];
                    const x0 = p.x - 6, x1 = p.x + 6, y0 = p.y - 4.5, y1 = p.y + 4.5, h = 7;
                    const bf = k.boxF(x0, y0, x1, y1, 0, h, '#f3ecdc', '#c9b48a');
                    let arc = '';
                    for (const ff of bf.seen) { const m = Math.max(2, Math.round(ff.L / 3)); for (let q = 0; q < m; q++) { const a = (q + 0.2) / m, b2 = (q + 0.8) / m; arc += S.poly(k.onFace(ff, a, b2, 0, 0.42), S.night ? '#f3c97a' : g('#8a7a62'), ' stroke="none"'); } }
                    B.obj(p.x, p.y, bf.s + arc + S.poly(k.rect(x0 + 0.5, y0 + 0.5, x1 - 0.5, y1 - 0.5, h + 0.05), g('#e2d6bc'), ' stroke="none"'));
                }
            }
        }
        // 遊艇港的防波堤：從岸邊伸出去一道彎的岩石堤，堤內停幾艘白色遊艇（遠看也看得到）
        {
            const mt = W2([1760, 300]); let ci = 0, cd = 1e9; pen.forEach((p, i) => { const d = Math.hypot(p[0] - mt[0], p[1] - mt[1]); if (d < cd) { cd = d; ci = i; } });   // 港在 D 南岸偏右（天城東邊）
            const pa = pen[(ci - 3 + pen.length) % pen.length], pb = pen[(ci + 3) % pen.length], pc = pen[ci], tl = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) || 1;
            let nx = -(pb[1] - pa[1]) / tl, ny = (pb[0] - pa[0]) / tl; if (pip([pc[0] + nx * 10, pc[1] + ny * 10], pen)) { nx = -nx; ny = -ny; }
            const c = [pc[0] + nx * 20, pc[1] + ny * 20];   // 岸邊往海那側 20：港池中心
            const ux = -ny, uy = nx, cc = [pc[0] + nx * 4, pc[1] + ny * 4];
            const arm = []; for (let q = 0; q <= 12; q++) { const t = q / 12 * Math.PI * 0.82; arm.push([cc[0] + ux * Math.cos(t) * 52 + nx * Math.sin(t) * 44, cc[1] + uy * Math.cos(t) * 52 + ny * Math.sin(t) * 44]); }
            let pont = '';   // 三條浮橋從岸邊伸進港池
            for (const o of [-24, -8, 8, 24]) { const a = [pc[0] + ux * o + nx * 4, pc[1] + uy * o + ny * 4], b2 = [a[0] + nx * 28, a[1] + ny * 28]; pont += S.dpath([[a[0] - ux * 0.8, a[1] - uy * 0.8, -8.6], [b2[0] - ux * 0.8, b2[1] - uy * 0.8, -8.6], [b2[0] + ux * 0.8, b2[1] + uy * 0.8, -8.6], [a[0] + ux * 0.8, a[1] + uy * 0.8, -8.6]]); }
            S.add('ground', `<path d="${pont}" fill="${g('#efece4')}"/>`);
            const L2 = offsetLine(arm, 2.6, false), R2 = offsetLine(arm, -2.6, false);
            const poly = z => L2.concat(R2.slice().reverse()).map(p => [p[0], p[1], z]);
            S.obj(cam.depth(c[0], c[1]) - 60, S.poly(poly(-9), g(PAL.rockDk)) + S.poly(poly(-5.5), g(PAL.rock), ` stroke="${S.night ? 'rgba(160,200,235,.5)' : 'rgba(255,255,255,.7)'}" stroke-width=".5"`));
            let yachts = '';
            for (const [du, dn, L] of [[-16, 12, 6.5], [0, 18, 8], [-16, 24, 5.5], [16, 10, 6], [0, 30, 7], [16, 26, 5], [32, 14, 7.5]]) { const p = cam.pr(pc[0] + ux * du + nx * dn, pc[1] + uy * du + ny * dn, -9); yachts += `<path d="M${f1(p[0] - L)},${f1(p[1])}q${f1(L)},-2.4 ${f1(L * 2)},0q${f1(-L)},2.2 ${f1(-L * 2)},0Z" fill="${g('#fbfbf7')}" stroke="${g('#7d8794')}" stroke-width=".25"/>`; }
            S.add('ground', `<path d="" />` + yachts.replace(/<path d="" \/>/, ''));
        }
        // 大路上的車（活動層）：挑最長的幾條
        arterialRuns.slice().sort((a, b) => (b[3] - b[2]) - (a[3] - a[2])).slice(0, 4).forEach(([ax, c, a, b]) => {
            const p0 = ax === 'y' ? [c, a + 10] : [a + 10, c], p1 = ax === 'y' ? [c, b - 10] : [b - 10, c];
            live.cars.push({ pts: [toR(p0[0], p0[1], 1), toR(p1[0], p1[1], 1)].map(q => q.map(v => Math.round(v * 1e4) / 1e4)), n: 4, v: 0.025 });
        });

        // ---------- G：浮在港上的天城（區圖那座圓平台的縮小版：一樣的圓台、三層圓鼓宮殿、花園環、步道水池、平台邊店屋、酒店、貝殼劇院） ----------
        {
            const T = DIST.G, cx = G0[0], cy = G0[1], rx = 150, ry = 80, N = 64, z = GH, D0 = cam.depth(cx, cy), Gb = rngOf(7), sc0 = 0.55;   // sc0：區圖的尺寸換到這裡乘多少
            const pt = (f, t, zz) => [cx + Math.cos(t) * rx * f, cy + Math.sin(t) * ry * f, GH + (zz || 0)];
            const ell = (f, zz, n) => Array.from({ length: n || N }, (_, i) => pt(f, i / (n || N) * Math.PI * 2, zz));
            const nrm = t => [Math.cos(t) / rx, Math.sin(t) / ry, 0];
            const dIn = (x, y) => D0 + 5.2 + (cam.depth(x, y) - D0) * 0.001;   // 平台上各件照前後排，整團壓在附近海面、橋的東西上面
            const gold = S.night ? '#ffd36a' : g('#d4a640'), pave = '#f3ecdc', water = S.night ? '#2f7fbf' : g('#5fc0e8'), wEdge = g('#f4efe2');
            const [sx, sy] = cam.sh(GH * 0.5), sc = cam.pr(cx + sx, cy + sy, -9);
            S.defs.push(`<radialGradient id="gsh"><stop offset="0" stop-color="#06162c" stop-opacity="${S.night ? 0.45 : 0.3}"/><stop offset="1" stop-color="#06162c" stop-opacity="0"/></radialGradient>`);
            S.add('ground', `<ellipse cx="${f1(sc[0])}" cy="${f1(sc[1])}" rx="${f1(rx * 1.2)}" ry="${f1(ry * 0.8)}" fill="${S.night ? 'rgba(4,10,26,0.35)' : 'url(#gsh)'}"/>`);
            const top = ell(1, 0), bot = ell(1, -9), under = Array.from({ length: N }, (_, i) => { const t = i / N * Math.PI * 2; return [cx + Math.cos(t) * rx * 0.5, cy + Math.sin(t) * ry * 0.5, GH - 17]; });
            let s = `<polygon points="${k.hull(bot.concat(under).map(p => cam.pr(p[0], p[1], p[2]))).map(p => f1(p[0]) + ',' + f1(p[1])).join(' ')}" fill="${g('#8b8679')}"/>`;
            s += `<polygon points="${k.hull(top.concat(bot).map(p => cam.pr(p[0], p[1], p[2]))).map(p => f1(p[0]) + ',' + f1(p[1])).join(' ')}" fill="${g('#ebe4d2')}"/>`;
            s += `<path d="${S.dpath(ell(1, -4.5))}" fill="none" stroke="${S.lamps ? '#ffd98a' : g('#d4b35a')}" stroke-width="${S.lamps ? 1.4 : 0.9}" stroke-opacity="1"/>`;
            // 側牆：右前方兩間休息室底下的大玻璃窗、正前方紅色大門
            const inL = t => { const tl = t > Math.PI ? t - Math.PI * 2 : t; return (tl > Math.PI * 0.12 && tl < Math.PI * 0.34) || (tl > -Math.PI * 0.03 && tl < Math.PI * 0.06); };
            for (let q = 0; q < N; q++) { const tq = (q + 0.5) / N * Math.PI * 2; if (!inL(tq) || !cam.vis(nrm(tq))) continue; const a = top[q], b2 = top[(q + 1) % N], m = (w, zz) => [a[0] * (1 - w) + b2[0] * w, a[1] * (1 - w) + b2[1] * w, GH + zz]; s += S.poly([m(0.15, -2.2), m(0.85, -2.2), m(0.85, -6.5), m(0.15, -6.5)], S.night ? '#ffe3a0' : g('#7fa3c0'), ' stroke="none"'); }
            { const p = pt(1, Math.PI / 2, 0); s += S.poly([[p[0] - 1.8, p[1], GH - 2.5], [p[0] + 1.8, p[1], GH - 2.5], [p[0] + 1.8, p[1], GH - 6.5], [p[0] - 1.8, p[1], GH - 6.5]], S.night ? '#c8283c' : g('#8f1f30'), ` stroke="${gold}" stroke-width="0.25"`); }
            // 頂面：米白底、花園環、步道、水池
            s += S.poly(top, g('#efe8d6')) + `<path d="${S.dpath(ell(0.93, 0.04))}${S.dpath(ell(0.6, 0.04))}" fill="${g(PAL.lawn)}" fill-rule="evenodd"/><path d="${S.dpath(ell(0.985, 0.05))}" fill="none" stroke="${gold}" stroke-width="0.5"/>`;
            const fOf = (x, y) => Math.hypot((x - cx) / rx, (y - cy) / ry), xy = p => [p[0], p[1]], segs = [], obst = [];
            const addLine = (line, hw, closed) => { for (let i = 0; i + 1 < line.length + (closed ? 1 : 0); i++) { const a = line[i], b2 = line[(i + 1) % line.length]; segs.push([a[0], a[1], b2[0], b2[1], hw]); } };
            const clear = (x, y, m) => { for (const q of segs) { const dx = q[2] - q[0], dy = q[3] - q[1], L2 = dx * dx + dy * dy || 1e-9; let u = ((x - q[0]) * dx + (y - q[1]) * dy) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u; const ex = q[0] + dx * u - x, ey = q[1] + dy * u - y, rr = q[4] + m; if (ex * ex + ey * ey < rr * rr) return false; } for (const o of obst) if (Math.hypot(x - o[0], y - o[1]) < o[2] + m) return false; return true; };
            const hotP = pt(0.74, -0.15, 0), thP = pt(0.68, Math.PI + 0.25, 0);
            obst.push([hotP[0], hotP[1], 12], [thP[0] + 3, thP[1] + 2, 16]);
            const inner = Array.from({ length: 120 }, (_, q) => { const t = q / 120 * Math.PI * 2; return xy(pt(0.69 + 0.014 * Math.sin(6 * t + 0.4), t, 0)); });
            const conns = Array.from({ length: 12 }, (_, q) => { const tq = (q + 0.5) / 12 * Math.PI * 2, sg = q % 2 ? 1 : -1; return Array.from({ length: 13 }, (_, j) => xy(pt(0.585 + j / 12 * 0.3, tq + sg * 0.075 * Math.sin(j / 12 * Math.PI * 2), 0))); });
            const ax0 = pt(0.58, Math.PI / 2, 0), ax1 = pt(0.85, Math.PI / 2, 0), AW = 3.3;
            const zp = pp => pp.map(p => [p[0], p[1], GH + 0.06]);
            const band = (line, hw, closed) => { const a = offsetLine(line, hw, closed), b2 = offsetLine(line, -hw, closed); return closed ? S.dpath(zp(a)) + S.dpath(zp(b2)) : S.dpath(zp(a.concat(b2.reverse()))); };
            s += `<path d="${band(inner, 1.3, true)}${S.dpath(ell(0.93, 0.06))}${S.dpath(ell(0.875, 0.06))}" fill="${g(pave)}" fill-rule="evenodd"/>`;
            for (const c of conns) s += `<path d="${band(c, 0.95, false)}" fill="${g(pave)}"/>`;
            s += S.poly([[ax0[0] - AW, ax0[1], GH + 0.06], [ax0[0] + AW, ax0[1], GH + 0.06], [ax1[0] + AW, ax1[1], GH + 0.06], [ax1[0] - AW, ax1[1], GH + 0.06]], g(pave), ' stroke="none"');
            addLine(inner, 1.3, true); conns.forEach(c => addLine(c, 0.95, false)); addLine([xy(ax0), xy(ax1)], AW, false);
            addLine(Array.from({ length: 90 }, (_, q) => xy(pt(0.902, q / 90 * Math.PI * 2, 0))), 0.028 * ry, true);
            const circle = (x, y, r, zz, n) => Array.from({ length: n || 16 }, (_, j) => [x + Math.cos(j / (n || 16) * Math.PI * 2) * r, y + Math.sin(j / (n || 16) * Math.PI * 2) * r, GH + zz]);
            const fz = pt(0.625, Math.PI / 2, 0), plazas = conns.map((c, q) => ({ x: c[5][0], y: c[5][1], q }));
            s += `<path d="${S.dpath(circle(fz[0], fz[1], 5.5, 0.07, 24))}${plazas.map(p => S.dpath(circle(p.x, p.y, 2.8, 0.07))).join('')}" fill="${g(pave)}"/>`;
            obst.push([fz[0], fz[1], 5.5]); plazas.forEach(p => obst.push([p.x, p.y, 2.8]));
            const pyA = pt(0.665, Math.PI / 2, 0)[1], pyB = pt(0.815, Math.PI / 2, 0)[1];
            let pools = '';
            for (const sg of [-1, 1]) { const x0 = ax0[0] + sg * (AW + 0.7), x1 = x0 + sg * 2.3; pools += S.dpath([[x0, pyA, GH + 0.09], [x1, pyA, GH + 0.09], [x1, pyB, GH + 0.09], [x0, pyB, GH + 0.09]]); addLine([[(x0 + x1) / 2, pyA], [(x0 + x1) / 2, pyB]], 1.5, false); }
            const sect = [];
            for (let q = 0; q < 12; q++) { const t = q / 12 * Math.PI * 2, p = pt(0.785, t, 0); if (Math.abs(Math.atan2(Math.sin(t - Math.PI / 2), Math.cos(t - Math.PI / 2))) < 0.3) continue; const o = { x: p[0], y: p[1], kind: q % 3 }; if (o.kind === 0 && clear(o.x, o.y, 3.6)) { pools += S.dpath(circle(o.x, o.y, 3.3, 0.09, 20)); obst.push([o.x, o.y, 3.6]); } else if (o.kind === 1 && clear(o.x, o.y, 2.2)) { obst.push([o.x, o.y, 2.2]); o.gaz = true; } else o.kind = 2; sect.push(o); }
            s += `<path d="${pools}" fill="${water}" stroke="${wEdge}" stroke-width="0.35"/>`;
            // 圓台兩層＋上層宮殿兩旁的花圃
            const terrace = (f, z0, z1, c) => { let s2 = ''; const lo = ell(f, z0, 48), hi = ell(f, z1, 48); for (let q = 0; q < 48; q++) { const n = nrm((q + 0.5) / 48 * Math.PI * 2); if (cam.vis(n)) s2 += S.poly([lo[q], lo[(q + 1) % 48], hi[(q + 1) % 48], hi[q]], S.shade('#e6dcc6', n)); } return s2 + S.poly(hi, g(c)) + `<path d="${S.dpath(ell(f, z1 + 0.05, 48))}" fill="none" stroke="${gold}" stroke-width="0.3"/>`; };
            const ZT1 = 1.3, ZT2 = 2.5, m0 = Math.min(rx, ry) * 0.4;
            s += terrace(0.58, 0, ZT1, pave) + terrace(0.42, ZT1, ZT2, '#f6f1e4');
            for (const sg of [-1, 1]) { const fx = cx + sg * (m0 + (rx * 0.42 - m0) * 0.5); for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s += S.poly([[fx + ox * 1.5, cy + oy * 1.3, GH + ZT2 + 0.05], [fx + ox * 6.2, cy + oy * 1.3, GH + ZT2 + 0.05], [fx + ox * 6.2, cy + oy * 4.6, GH + ZT2 + 0.05], [fx + ox * 1.5, cy + oy * 4.6, GH + ZT2 + 0.05]], g(PAL.lawn), ' stroke="none"'); }
            S.obj(D0 + 5, s);
            // 物件：噴泉、涼亭、圓台上的弧形樓、平台邊店屋、休息室、宮殿、酒店、貝殼劇院、樹、燈
            const cylS = (x, y, r, z0, z1, c, topC) => { const a = cam.pr(x, y, GH + z0), b2 = cam.pr(x, y, GH + z1), Rr = r * cam.s, rY = Rr * cam.sP; return `<path d="M${f1(a[0] - Rr)},${f1(a[1])}A${f1(Rr)},${f1(rY)} 0 0 0 ${f1(a[0] + Rr)},${f1(a[1])}L${f1(b2[0] + Rr)},${f1(b2[1])}A${f1(Rr)},${f1(rY)} 0 0 1 ${f1(b2[0] - Rr)},${f1(b2[1])}Z" fill="${g(c)}"/><ellipse cx="${f1(b2[0])}" cy="${f1(b2[1])}" rx="${f1(Rr)}" ry="${f1(rY)}" fill="${topC || g(mul(c, 0.95))}"/>`; };
            const fountain = (x, y, s2, zz = 0) => { const j0 = cam.pr(x, y, GH + zz + 1.9 * s2), j1 = cam.pr(x, y, GH + zz + 3.2 * s2); S.obj(dIn(x, y), cylS(x, y, 3.2 * s2, zz, zz + 0.5 * s2, '#efe7d4', water) + cylS(x, y, 0.45 * s2, zz + 0.5 * s2, zz + 1.4 * s2, '#e9e0cb') + cylS(x, y, 1.6 * s2, zz + 1.4 * s2, zz + 1.7 * s2, '#efe7d4', water) + `<path d="M${f1(j0[0])},${f1(j0[1])}L${f1(j1[0])},${f1(j1[1])}" stroke="${S.night ? '#cfe6ff' : '#ffffff'}" stroke-width="${f1(0.3 * s2)}" stroke-linecap="round"/>`); };
            fountain(fz[0], fz[1], 0.85);
            plazas.forEach(p => { if (p.q % 2 === 0) fountain(p.x, p.y, 0.35); });
            for (const sg of [-1, 1]) fountain(cx + sg * (m0 + (rx * 0.42 - m0) * 0.5), cy, 0.42, ZT2);
            const gazebo = (x, y) => S.obj(dIn(x, y), B.domeShape(x, y, 1.4, 1.3, { z: GH, glass: '#f6f1e4', base: '#e3dac6', ribs: 8, flat: 0.7, hi: '#ffffff' }));
            sect.forEach(o => { if (o.gaz) gazebo(o.x, o.y); }); plazas.forEach(p => { if (p.q % 4 === 1) gazebo(p.x, p.y); });
            const arcBld = (fa, fb, ta, tb, z0, h, wall, roof, awn) => {
                const nS = Math.max(1, Math.ceil((tb - ta) / 0.09)), dt = (tb - ta) / nS;
                for (let q = 0; q < nS; q++) {
                    const t0 = ta + q * dt, t1 = t0 + dt, tm = (t0 + t1) / 2, no = nrm(tm), ni = [-no[0], -no[1], 0];
                    let o2 = '';
                    for (const [f, n, sd] of [[fb, no, 1], [fa, ni, -1]]) {
                        if (!cam.vis(n)) continue;
                        o2 += S.poly([pt(f, t0, z0), pt(f, t1, z0), pt(f, t1, z0 + h), pt(f, t0, z0 + h)], S.shade(wall, n));
                        o2 += S.poly([pt(f, t0 + dt * 0.08, z0 + h * 0.18), pt(f, t1 - dt * 0.08, z0 + h * 0.18), pt(f, t1 - dt * 0.08, z0 + h * 0.5), pt(f, t0 + dt * 0.08, z0 + h * 0.5)], S.night ? '#ffd98f' : g(awn ? '#7c6f5c' : '#9fbcd4'), ' stroke="none"');
                        if (awn) for (let a = 0; a < 2; a++) { const u0 = t0 + dt * a / 2, u1 = u0 + dt / 2, fo = f + sd * 0.014; o2 += S.poly([pt(f, u0, z0 + h * 0.6), pt(f, u1, z0 + h * 0.6), pt(fo, u1, z0 + h * 0.46), pt(fo, u0, z0 + h * 0.46)], g(['#efe2c2', '#a8383c', '#d4a640', '#2f5f7a'][(q * 2 + a) % 4]), ' stroke="none"'); }
                    }
                    o2 += S.poly([pt(fa, t0, z0 + h), pt(fb, t0, z0 + h), pt(fb, t1, z0 + h), pt(fa, t1, z0 + h)], g(roof));
                    const mp = pt((fa + fb) / 2, tm, 0);
                    S.obj(dIn(mp[0], mp[1]), o2);
                }
            };
            for (let q = 0; q < 4; q++) arcBld(0.45, 0.555, q * Math.PI / 2 + 0.22, (q + 1) * Math.PI / 2 - 0.22, ZT1, 4.4, '#f4efe2', '#d9c27a');
            // 平台邊店屋：後半圈，D 過來的橋落地那段空出來
            const dg = W2([1392, 362]), ga = Math.atan2((dg[1] - cy) / ry, (dg[0] - cx) / rx), awayBr = t => Math.abs(Math.atan2(Math.sin(t - ga), Math.cos(t - ga))) > 0.2;
            for (const [a0, a1] of [[Math.PI * 1.05, Math.PI * 1.32], [Math.PI * 1.42, Math.PI * 1.58], [Math.PI * 1.68, Math.PI * 1.95]]) { let st = a0; for (let t = a0; t <= a1 + 1e-9; t += 0.02) { const ok = awayBr(t) && t < a1; if (!ok) { if (t - st > 0.08) arcBld(0.93, 0.985, st, t, 0, 3.9, '#f6f1e4', '#c9a24a', true); st = t + 0.02; } } }
            if (awayBr(Math.PI * 0.75)) arcBld(0.83, 0.868, Math.PI * 0.62, Math.PI * 0.88, 2.3, '#f6f1e4', '#d9c27a', true);
            const lounge = (ta, tb) => {
                const fa = 0.935, fb = 0.99, fm = (fa + fb) / 2, hw = (fb - fa) / 2, rr = hw * ry * 0.9, h0 = 1;
                for (let q = 0, nS = Math.max(1, Math.ceil((tb - ta) / 0.08)), dt = (tb - ta) / nS; q < nS; q++) {
                    const t0 = ta + q * dt, t1 = t0 + dt, no = nrm(t0 + dt / 2), nl = Math.hypot(no[0], no[1]); let o2 = '';
                    if (cam.vis(no)) o2 += S.poly([pt(fb, t0, 0), pt(fb, t1, 0), pt(fb, t1, h0), pt(fb, t0, h0)], S.shade('#efe8d6', no));
                    for (let j = 0; j < 4; j++) { const p0 = j / 4 * Math.PI, p1 = (j + 1) / 4 * Math.PI, pm = (p0 + p1) / 2, n = [no[0] / nl * Math.cos(pm), no[1] / nl * Math.cos(pm), Math.sin(pm)]; if (!cam.vis(n)) continue; o2 += S.poly([pt(fm + hw * Math.cos(p0), t0, h0 + rr * Math.sin(p0)), pt(fm + hw * Math.cos(p0), t1, h0 + rr * Math.sin(p0)), pt(fm + hw * Math.cos(p1), t1, h0 + rr * Math.sin(p1)), pt(fm + hw * Math.cos(p1), t0, h0 + rr * Math.sin(p1))], S.night ? '#ffe3a0' : S.shade('#a9cde4', n), ' stroke="none"'); }
                    const mp = pt(fm, t0 + dt / 2, 0); S.obj(dIn(mp[0], mp[1]), o2);
                }
            };
            if (awayBr(Math.PI * 0.23)) lounge(Math.PI * 0.12, Math.PI * 0.34);
            if (awayBr(Math.PI * 0.015)) lounge(-Math.PI * 0.03, Math.PI * 0.06);
            // 宮殿：三層圓鼓＋四個金色小圓頂＋金頂＋玻璃尖冠
            const H0 = m0 * 0.42, z1a = ZT2 + H0, z2a = z1a + H0 * 0.8, z3a = z2a + H0 * 0.7;
            const cyl = (r2, z0, z1, c) => {
                let o2 = cylS(cx, cy, r2, z0, z1, c, g(mul(c, 0.94)));
                const nW = Math.max(10, Math.round(r2 * 0.9)), zw0 = z0 + (z1 - z0) * 0.22, zw1 = z0 + (z1 - z0) * 0.62; let wn = '', wd = '';
                for (let q = 0; q < nW; q++) { const t = (q + 0.5) / nW * Math.PI; if (!cam.vis([Math.cos(t), Math.sin(t), 0])) continue; const w2 = Math.PI / nW * 0.45, P3 = (a, zz) => [cx + Math.cos(a) * r2, cy + Math.sin(a) * r2, GH + zz]; const d4 = S.dpath([P3(t - w2 / 2, zw0), P3(t + w2 / 2, zw0), P3(t + w2 / 2, zw1), P3(t, zw1 + (zw1 - zw0) * 0.18), P3(t - w2 / 2, zw1)]); if (S.night && q % 2) wd += d4; else wn += d4; }
                o2 += `<path d="${wn}" fill="${S.night ? '#ffd98f' : g('#8fb0cc')}" stroke="none"/>` + (wd ? `<path d="${wd}" fill="#3a4a66" stroke="none"/>` : '');
                const b2 = cam.pr(cx, cy, GH + z1); o2 += `<ellipse cx="${f1(b2[0])}" cy="${f1(b2[1])}" rx="${f1(r2 * cam.s)}" ry="${f1(r2 * cam.s * cam.sP)}" fill="none" stroke="${gold}" stroke-width="0.35"/>`;
                return o2;
            };
            let pal = cyl(m0, ZT2, z1a, '#f4efe2') + cyl(m0 * 0.74, z1a, z2a, '#efe2c2') + cyl(m0 * 0.52, z2a, z3a, '#f6f2ea');
            for (let q = 0; q < 4; q++) { const t = (q + 0.5) / 4 * Math.PI * 2; pal += B.domeShape(cx + Math.cos(t) * m0 * 0.63, cy + Math.sin(t) * m0 * 0.63, m0 * 0.07, 1, { z: GH + z2a, glass: '#e7b84f', base: '#f6f2ea', ribs: 8, hi: '#fff3c0' }); }
            pal += B.domeShape(cx, cy, m0 * 0.34, 1, { z: GH + z3a, glass: S.night ? '#f0c560' : '#d9b24a', base: '#f6f2ea', ribs: 12, hi: '#fff3c0', flat: 0.9 });
            for (let q = 0; q < 10; q++) { const t = q / 10 * Math.PI * 2, t2 = t + 0.32, rb = m0 * 0.36, rt = m0 * 0.2, zb = GH + z3a + 0.5, zt = zb + m0 * 0.9, n = [Math.cos(t + 0.16), Math.sin(t + 0.16), 0.3]; if (!cam.vis(n)) continue; pal += S.poly([[cx + Math.cos(t) * rb, cy + Math.sin(t) * rb, zb], [cx + Math.cos(t2) * rb, cy + Math.sin(t2) * rb, zb], [cx + Math.cos(t + 0.16) * rt, cy + Math.sin(t + 0.16) * rt, zt]], S.night ? '#cfe6ff' : S.shade('#bcd6ea', n), ` stroke="${gold}" stroke-width="0.2"`); }
            { const a = cam.pr(cx, cy, GH + z3a + m0 * 0.4), b2 = cam.pr(cx, cy, GH + z3a + m0 * 1.35); pal += `<path d="M${f1(a[0])},${f1(a[1])}L${f1(b2[0])},${f1(b2[1])}" stroke="${gold}" stroke-width="0.4"/>`; }
            S.obj(dIn(cx, cy) + 0.003, pal);
            // 酒店（右邊）、貝殼劇院（左邊），位置跟區圖一樣
            { const v = B.tower(hotP[0], hotP[1], 30 * sc0, 20 * sc0, 84 * sc0, { z: GH, glass: '#7f9fc0', frame: '#efe7da', tiers: [[1, 0.72], [0.86, 0.28]], crown: 'flat', podiumC: '#efe8d6' }); S.obj(dIn(hotP[0], hotP[1]), v.f, 'f'); S.obj(dIn(hotP[0], hotP[1]), v.n, 'n'); }
            S.obj(dIn(thP[0], thP[1]), B.domeShape(thP[0], thP[1], 22 * sc0, 1.1, { z: GH, glass: '#f4f1ea', base: '#e8e2d4', ribs: 7, flat: 0.55, hi: '#ffffff' }) + B.domeShape(thP[0] + 12 * sc0, thP[1] + 9 * sc0, 14 * sc0, 0.9, { z: GH, glass: '#efe9dc', base: '#e8e2d4', ribs: 6, flat: 0.5 }));
            // 樹：小路兩邊、裡圈外側、水池涼亭外圍、平台邊一排、草地一叢叢
            const tl = [];
            const tree = (x, y, r, kind, zz) => { if (zz == null) { const f = fOf(x, y); if (f < 0.6 || f > 0.868 || !clear(x, y, r * 0.8 + 0.25)) return; obst.push([x, y, r * 0.8]); } tl.push({ x, y, z: GH + (zz || 0), r, kind }); };
            conns.forEach((c, q) => { let n = 0; for (const p of alongPts(c, 4.5, 2)) for (const sg of [1, -1]) tree(p.x - p.dy * 2.4 * sg, p.y + p.dx * 2.4 * sg, 0.8, (n++ + q) % 2 ? 'palm' : 'conifer'); });
            for (const p of alongPts(inner.concat([inner[0]]), 5.5, 1)) { tree(p.x - p.dy * 2.7, p.y + p.dx * 2.7, 0.85, 'palm'); tree(p.x + p.dy * 2.6, p.y - p.dx * 2.6, 0.7, 'conifer'); }
            for (const o of sect) { const rg = o.kind === 0 ? 5 : o.kind === 1 ? 3.6 : 0; if (rg) for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2 + 0.2; tree(o.x + Math.cos(a) * rg, o.y + Math.sin(a) * rg, o.kind === 0 ? 0.85 : 1, o.kind === 0 ? 'palm' : undefined); } else for (let j = 0; j < 12; j++) { const a = Gb() * Math.PI * 2, d = Math.sqrt(Gb()) * 6; tree(o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, 1 + Gb() * 0.6, Gb() < 0.2 ? 'conifer' : undefined); } }
            for (const p of alongPts(Array.from({ length: 91 }, (_, q) => xy(pt(0.862, q / 90 * Math.PI * 2, 0))), 4.5)) tree(p.x, p.y, 0.85, Gb() < 0.55 ? 'palm' : undefined);
            for (let q = 0; q < 140; q++) { const t = Gb() * Math.PI * 2, p = pt(0.61 + Gb() * 0.25, t, 0), n = 1 + (Gb() * 4 | 0), r0 = 0.85 + Gb() * 0.7; for (let j = 0; j < n; j++) tree(p[0] + (Gb() - 0.5) * 3.5, p[1] + (Gb() - 0.5) * 3.5, r0 + Gb() * 0.25, Gb() < 0.15 ? 'conifer' : undefined); }
            for (let q = 0; q < 4; q++) for (const dt2 of [-0.12, 0.12]) for (const f of [0.47, 0.535]) { const p = pt(f, q * Math.PI / 2 + dt2, 0); tree(p[0], p[1], 0.7, q % 2 ? 'palm' : 'conifer', ZT1); }
            for (const sg of [-1, 1]) { const fx = cx + sg * (m0 + (rx * 0.42 - m0) * 0.5); for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2 + Math.PI / 8; tree(fx + Math.cos(a) * 8, cy + Math.sin(a) * 6, 0.7, j % 2 ? 'palm' : 'conifer', ZT2); } }
            for (let q = 0; q < 40; q++) { const p = pt(0.405, q / 40 * Math.PI * 2, 0); if (Math.hypot(p[0] - cx, p[1] - cy) > m0 + 2) tree(p[0], p[1], 0.55, 'conifer', ZT2); }
            const byC = new Map(); for (const t of tl) { const key = Math.floor(t.x / 20) + ',' + Math.floor(t.y / 20); if (!byC.has(key)) byC.set(key, []); byC.get(key).push(t); }
            for (const arr of byC.values()) { arr.sort((a, b) => cam.depth(a.x, a.y) - cam.depth(b.x, b.y)); const m = arr.reduce((a, t) => [a[0] + t.x, a[1] + t.y], [0, 0]), d = dIn(m[0] / arr.length, m[1] / arr.length) + 0.00002, gv = k.grove(arr); S.obj(d, gv.f, 'f'); S.obj(d, gv.n, 'n'); }
            // 夜裡步道邊一排清楚的小燈點（不暈）
            if (S.lamps) {
                const lp = [];
                for (const p of alongPts(inner.concat([inner[0]]), 5.5)) lp.push([p.x - p.dy * 1.7, p.y + p.dx * 1.7]);
                conns.forEach(c => { for (const p of alongPts(c, 5.5, 2)) lp.push([p.x - p.dy * 1.3, p.y + p.dx * 1.3]); });
                for (const p of alongPts(Array.from({ length: 91 }, (_, q) => xy(pt(0.879, q / 90 * Math.PI * 2, 0))), 5)) lp.push([p.x, p.y]);
                for (let y = ax0[1] + 2; y < ax1[1]; y += 3.5) for (const sg of [-1, 1]) lp.push([ax0[0] + sg * (AW - 0.4), y]);
                const byL = new Map(); for (const [x, y] of lp) { const key = Math.floor(x / 20) + ',' + Math.floor(y / 20); if (!byL.has(key)) byL.set(key, { d: '', sx: 0, sy: 0, n: 0 }); const o = byL.get(key), q = cam.pr(x, y, GH + 1.9); o.d += `M${f1(q[0] - 0.4)},${f1(q[1])}a.4,.4 0 1,0 .8,0a.4,.4 0 1,0 -.8,0`; o.sx += x; o.sy += y; o.n++; }
                for (const o of byL.values()) S.obj(dIn(o.sx / o.n, o.sy / o.n) + 0.00003, `<path d="${o.d}" fill="#fff4d6" stroke="none" opacity="${S.lamps}"/>`);
            }
            tipBeacon('251,211,106', 1.1, 1.6)(cx, cy, GH + z3a + m0 * 1.35);
            pinAt.G = toR(cx, cy, z + 12);
        }

        // ---------- 夜裡的光暈（亮的地方往外暈開一點）＋港區岸邊一排燈 ----------
        if (S.lamps) {
            // 港區岸邊、碼頭一排燈
            let dots = '', halo = '';
            for (const seg of [[[F.x1, F.y0], [F.x1, F.y1]], [[F.x0, F.y1], [F.x1, F.y1]]].concat(piers.map(p => [[p.x0, p.y0], [p.x1, p.y0], [p.x1, p.y1], [p.x0, p.y1]]))) for (const p of alongPts(seg, 9)) { const q = cam.pr(p.x, p.y, 3); dots += `M${f1(q[0] - 0.7)},${f1(q[1])}a.7,.7 0 1,0 1.4,0a.7,.7 0 1,0 -1.4,0`; halo += `M${f1(q[0] - 4)},${f1(q[1])}a4,4 0 1,0 8,0a4,4 0 1,0 -8,0`; }
            S.add('top', `<path d="${dots}" fill="#fff4d6" opacity="${S.lamps}"/>`);
        }

        // ---------- 夜裡：海面倒影（A 岸邊、天城底下）：一段段橫的碎光，越往下越短越淡 ----------
        if (S.lamps) {
            const rr = rngOf(3), lines = [[], [], []];
            // 碎光是畫面上往下排的橫線：只留兩端底下都是海的那幾條（不然會壓到岸上的路）
            const dryS = (sx, sy) => { const w = cam.inv(sx, sy); return onLand(w[0], w[1]) || pip(w, pen); };
            const put = (n, xx, yy, w) => { if (!dryS(xx - w, yy) && !dryS(xx + w, yy)) lines[n].push(`M${f1(xx - w)},${f1(yy)}h${f1(w * 2)}`); };
            const rip = (x, y, z) => { const q = cam.pr(x, y, z); for (let n = 0; n < 4; n++) { const w = (4 - n) * (0.9 + rr() * 0.8), yy = q[1] + 3 + n * (2.4 + rr() * 1.6), xx = q[0] + (rr() - 0.5) * 2; put(Math.min(2, n >> 1), xx, yy, w); } };
            for (const p of alongPts([[A.x0, A.y1], [A.x1, A.y1], [A.x1, A.y0]], 7)) if (rr() < 0.75) rip(p.x, p.y, -10);
            for (const p of alongPts([[F.x1, F.y0], [F.x1, F.y1], [F.x0, F.y1]], 8)) if (rr() < 0.7) rip(p.x, p.y, -10);
            for (const p of piers) for (const q of alongPts([[p.x0, p.y1], [p.x1, p.y1]], 8)) rip(q.x, q.y, -10);
            // 天城浮在空中：正下方海面一團暖光，塔和圓頂各拉一條直的碎光
            for (const [dx, dy, n] of [[60, -28, 9], [0, 0, 7], [-50, 30, 6], [70, 40, 5]]) { const q = cam.pr(G0[0] + dx, G0[1] + dy, -10); for (let j = 0; j < n; j++) { const w = (n - j) * (0.6 + rr() * 0.5), yy = q[1] - 10 + j * (3 + rr() * 1.5), xx = q[0] + (rr() - 0.5) * 2.5; put(j < 3 ? 0 : 1, xx, yy, w); } }
            S.add('ground', `<path d="${lines[0].join('')}" stroke="#ffd48a" stroke-width="1.4" stroke-linecap="round" opacity="${0.7 * S.lamps}" fill="none"/><path d="${lines[1].join('')}" stroke="#ffd48a" stroke-width="1" stroke-linecap="round" opacity="${0.4 * S.lamps}" fill="none"/>`);
        }

        // ---------- 船道、海面反光區（活動層） ----------
        const water = (x, y) => { const w = cam.inv(x * CW, y * CH); return !onLand(w[0], w[1]) && !pip(w, pen); };
        [[[0.88, 0.72], [0.755, 0.685]], [[0.64, 0.95], [0.89, 0.84]], [[0.54, 0.075], [0.66, 0.12]], [[0.03, 0.2], [0.05, 0.42]]].map(ln => ln.map(q => N2(q[0], q[1]).map(v => Math.round(v * 1e4) / 1e4))).forEach((ln, i) => { if (water(...ln[0]) && water(...ln[1])) live.boats.push({ a: ln[0], b: ln[1], v: 0.008 + i * 0.0015, p: (i * 0.37) % 1 }); });
        live.water = [[0.02, 0.1, 0.05, 0.3], [0.5, 0.72, 0.47, 0.55], [0.74, 0.96, 0.66, 0.94], [0.53, 0.66, 0.03, 0.14]].map(z => { const a = N2(z[0], z[2]), b = N2(z[1], z[3]); return [a[0], b[0], a[1], b[1]].map(v => Math.round(v * 1e4) / 1e4); });
        live.intro = N2(0.54, 0.36);   // 入場鏡頭拉遠的中心（舊畫布 0.54,0.36）
        live.bg = WATER[time][0];

        const box = { x: 0, y: 0, w: CW, h: CH };
        const pins = Object.keys(pinAt).map(id => ({ id, x: Math.round(pinAt[id][0] * 1e4) / 1e4, y: Math.round(pinAt[id][1] * 1e4) / 1e4 }));
        live.carLen = 4; live.clouds = false;
        live.occ = occFor(S, live.cars, (x, y) => [x / CW, y / CH], 0.012);
        return { svgs: { far: S.render('f', box, bg), mid: S.render('n', box, bg) }, w: CW, h: CH, pins, live, time };
    }

    // ================================================================
    // 進到一區：照 zone_painter 的街廓（同一套格子、同一份 zone_cells 存檔），畫成跟全城同一套
    // ================================================================
    //   平面圖單位是 zone_painter 的 1600×900；除以 U＝3 換成世界座標：大路 10、一格街廓約 74×85，跟 LAB 同一個比例。
    //   一般的格子切成兩三條街廓（中間一條巷子），每條街廓都面向路；設施那一格整格給地標。
    //   框：整個區塊投影後的外框；框裡區塊外面的角落照樣畫「隔壁的街」（不罩霧），區塊邊界畫一圈金色虛線。
    //   直的（手機直拿）：平面翻過對角線、深度拉長，鏡頭轉到 yaw 14（還看得到兩面牆），斜 30 度的長方形塞不進直的畫面。
    // 放大畫一棟：同一張圖、同一組圖層，只是以 (cx,cy,zb) 為中心整棟（長寬高）放大 s 倍。莊園的主宅照原本的畫法、只是變大
    function scaledView(S, cx, cy, zb, s) {
        const c0 = S.cam, X = x => cx + (x - cx) * s, Y = y => cy + (y - cy) * s, Z = z => zb + ((z || 0) - zb) * s;
        const cam = Object.assign({}, c0, {
            s: c0.s * s,
            pr(x, y, z) { return c0.pr(X(x), Y(y), Z(z)); },
            depth(x, y) { return c0.depth(X(x), Y(y)); },
            inv(a, b) { const p = c0.inv(a, b); return [cx + (p[0] - cx) / s, cy + (p[1] - cy) / s]; },
        });
        const S2 = Object.assign({}, S, { cam });
        S2.P = (x, y, z) => { const q = cam.pr(x, y, z); return f1(q[0]) + ',' + f1(q[1]); };
        S2.pts = arr => arr.map(p => S2.P(p[0], p[1], p[2])).join(' ');
        S2.dpath = arr => 'M' + arr.map(p => S2.P(p[0], p[1], p[2])).join('L') + 'Z';
        S2.poly = (arr, fill, extra) => `<polygon points="${S2.pts(arr)}" fill="${fill}"${extra || ''}/>`;
        return { S: S2, k: Kit(S2), cam, X, Y, Z, s };
    }
    // ---------- 象牙高地九家本家（區圖、全城共用）：一家一塊地、一根圖釘 ----------
    //   縮到一個街廓大也要分得出是哪家：靠佔地形狀、屋頂顏色、一個從上面看得到的招牌東西、院子。
    //   每家：一塊墊高的地（米白石擋土牆）＋樹籬，再照那家的樣子蓋；地的前緣（y1）朝路、朝鏡頭。
    //   key＝map_data 的設施鍵；fix＝區圖裡放哪一格（0～1，格子中心最近的那格）、span＝佔兩格；z＝墊多高
    const MANOR_KEYS = {
        Lorde_Manor: { style: 'lorde', fix: [0.5, 0.42], span: 2, z: 5.2 },
        Carlisle_Keep: { style: 'carlisle', fix: [0.94, 0.42], z: 3.4 },
        Lancaster_Lumen: { style: 'lancaster', fix: [0.03, 0.4], z: 4 },
        Ktros_Stronghold: { style: 'ktros', fix: [0.66, 0.04], z: 2.2 },
        Baird_Clearhall: { style: 'baird', fix: [0.48, 0.96], z: 2.6 },
        Weston_Dancehall: { style: 'weston', fix: [0.3, 0.12], z: 2.8 },
        Bai_Cloudtop: { style: 'bai', fix: [0.88, 0.96], z: 2.8 },
        Yun_Courtyard: { style: 'yun', fix: [0.22, 0.66], z: 1 },
        Lin_Manor: { style: 'lin', fix: [0.08, 0.96], z: 2.4 },
    };
    // ---------- 象牙高地的九片莊園（區圖）：一家一整片地，彎路和林帶隔開，公共地點照原本的格子 ----------
    //   地界是整區配置的折點（zone_painter 的平面座標：左上原點、海岸 y≈750）。超出原本 1600×750 的部分往內收一點
    //   （x<0、x>1600 乘 0.85，y<0 乘 0.75），整區畫幅約 1.5 倍。蘭開斯特東尾、林家東端、南緣幾家收進來讓出路和海岸路。
    const EST_SQ = p => [p[0] < 0 ? p[0] * 0.85 : p[0] > 1600 ? 1600 + (p[0] - 1600) * 0.85 : p[0], p[1] < 0 ? p[1] * 0.75 : p[1]];
    const EST_LOT = {
        Lorde_Manor: [[464, -353], [756, -353], [784, -325], [784, 160], [768, 193], [768, 467], [452, 467], [452, 193], [436, 160], [436, -325]],
        Carlisle_Keep: [[1320, -385], [1701, -385], [1754, -346], [1754, -65], [1700, -21], [1320, -21]],
        Lancaster_Lumen: [[-262, 62], [-160, 40], [-60, -10], [40, -70], [204, -114], [380, -78], [380, -20], [229, -19], [229, 220], [157, 257], [-205, 241], [-267, 182], [-276, 37]],
        Ktros_Stronghold: [[-301, -552], [-78, -562], [60, -495], [91, -390], [49, -350], [51, -235], [-31, -163], [-181, -143], [-234, -194], [-279, -252], [-310, -358], [-337, -461]],
        Baird_Clearhall: [[1322, 422], [1425, 401], [1632, 401], [1696, 451], [1696, 681], [1666, 714], [1525, 728], [1321, 728], [1310, 671], [1310, 476]],
        Weston_Dancehall: [[18, 299], [126, 267], [282, 268], [391, 302], [411, 402], [387, 501], [335, 579], [78, 587], [22, 542], [-7, 396]],
        Bai_Cloudtop: [[1811, 386], [2094, 396], [2176, 456], [2171, 632], [2108, 722], [1970, 728], [1889, 708], [1755, 710], [1730, 622], [1742, 509]],
        Lin_Manor: [[-253, 628], [-154, 605], [-42, 605], [-17, 622], [330, 622], [340, 640], [340, 728], [-218, 728], [-254, 714]],
        Yun_Courtyard: [[-252, 263], [-86, 263], [-46, 290], [-34, 541], [-63, 584], [-231, 586], [-268, 552], [-271, 310]],
    };
    // 每家：主宅那一塊放哪（地界外框裡的比例）、多大（世界座標）、大門在哪條路上（平面座標）、車道經過哪、林帶多寬、整片密林
    // w／d＝交給 Manors 的大小（放大前）、hs＝整棟放大幾倍（地放不下會自己縮）、z＝整塊地墊多高、zh＝主宅再高多少、rock＝崖是岩壁
    const EST_SPEC = {
        Lorde_Manor: { at: [0.5, 0], w: 80, d: 50, hs: 1.35, z: 1.2, zh: 3.2, gate: [760, 488], to: [770, -200], belt: 10 },
        Carlisle_Keep: { at: [0.5, 0.2], w: 50, d: 40, hs: 1.3, gate: [1537, -6], belt: 10, noRow: true, lawn: true },
        Lancaster_Lumen: { at: [0.2, 0.5], w: 60, d: 32, hs: 1.6, gate: [-70, 254], belt: 12 },
        Ktros_Stronghold: { at: [0.6, 0.45], w: 40, d: 30, hs: 1.45, z: 11, rock: true, gate: [22, -198], belt: 7, noRow: true },
        Baird_Clearhall: { at: [0.5, 0.42], w: 56, d: 46, hs: 1.7, gate: [1503, 738], belt: 12 },
        Weston_Dancehall: { at: [0.5, 0.3], w: 54, d: 42, hs: 1.7, gate: [200, 596], belt: 10, noRow: true },
        Bai_Cloudtop: { at: [0.66, 0.36], w: 52, d: 44, hs: 1.7, gate: [2000, 738], belt: 10 },
        Lin_Manor: { at: [0.86, 0.5], w: 46, d: 28, hs: 1.5, gate: [262, 738], belt: 6 },
        Yun_Courtyard: { at: [0.5, 0.55], w: 36, d: 32, hs: 1.5, gate: [-20, 430], belt: 9 },
    };
    // 彎路（平面座標，跟地界同一套）：繞著莊園和林子走，接回公共地點那幾條直路
    const EST_ROADS = [
        [[349, 596], [280, 612], [190, 600], [110, 584], [20, 598], [-60, 612], [-150, 596], [-230, 586], [-272, 598]],
        [[-20, 598], [-40, 520], [-28, 430], [-2, 350], [-14, 260]],
        [[-276, 256], [-190, 244], [-100, 252], [-14, 262], [80, 282], [170, 270], [250, 250], [330, 266], [404, 252]],
        [[404, 252], [426, 150], [412, 60], [390, -30], [410, -128]],
        [[32, -190], [70, -150], [150, -144], [300, -118], [410, -128], [414, -250], [428, -372], [520, -390], [700, -378], [806, -370]],
        [[806, 0], [820, -120], [794, -250], [806, -370]],
        [[806, -210], [940, -252], [1080, -215], [1200, -120], [1290, -50], [1300, 0]],
        [[1413, 95], [1490, 42], [1580, 14], [1680, 10], [1782, -40], [1800, -200], [1790, -420]],
        [[1713, 740], [1698, 600], [1726, 470], [1720, 397]],
        [[1197, 330], [1250, 374], [1330, 394], [1450, 384], [1580, 394], [1720, 397], [1850, 368], [2000, 374], [2200, 420]],
        [[1782, -40], [1870, 120], [1900, 250], [1850, 368]],
        [[806, 490], [620, 496], [460, 488], [400, 522], [349, 592]],
    ];
    // 克特羅斯崖下的海灣（從西岸灌進來）：崖朝鏡頭那一面直接落到海裡，碼頭從崖腳伸出去
    const EST_BAY = [[-306, -268], [-266, -232], [-238, -196], [-196, -152], [-150, -140], [-80, -150], [-20, -162], [14, -150], [6, -112], [-50, -64], [-120, -26], [-200, 4], [-292, 14]];   // 岸線（從灣口北邊繞到南邊）
    // 林子裡的小湖（中心、半徑（世界座標）、從哪條路岔過去的步道）
    const EST_LAKES = [
        [1040, -300, 13, [[1080, -215], [1060, -260]]],
        [1990, 170, 11, [[1880, 140], [1940, 160]]],
        [250, -330, 10, [[300, -124], [270, -230]]],
    ];
    // 西邊海岸（北→南）：克特羅斯那段往外凸成海岬
    const EST_COAST = [[-330, -900], [-340, -620], [-366, -500], [-362, -420], [-336, -340], [-306, -250], [-300, -150], [-294, -50], [-298, 40], [-289, 180], [-287, 300], [-285, 450], [-280, 600], [-274, 700], [-272, 800]];
    const EST = (() => {
        const P = {}; let x0 = 1e9, y0 = 1e9, x1 = -1e9;
        for (const kk in EST_LOT) { P[kk] = EST_LOT[kk].map(EST_SQ); for (const p of P[kk]) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); } }
        const coast = EST_COAST.map(EST_SQ);
        const coastX = y => { for (let i = 1; i < coast.length; i++) if (y <= coast[i][1]) { const a = coast[i - 1], b = coast[i], t = (y - a[1]) / ((b[1] - a[1]) || 1); return a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, t)); } return coast[coast.length - 1][0]; };
        return { P, coast, coastX, roads: EST_ROADS.map(r => r.map(EST_SQ)), at: p => EST_SQ(p), x0: x0 - 26, y0: y0 - 34, x1: x1 + 34 };
    })();
    function Manors(S, k, B, R, cam, hk, sc) {   // sc：scaledView 的放大（主宅整棟放大畫；排深度、種樹要換回真座標）
        const g = c => S.g(c), H = v => v * (hk || 1);
        const lot = (x0, y0, x1, y1, zz, c) => S.add('lot', S.poly(k.rect(x0, y0, x1, y1, zz), g(c), ' stroke="none"'));
        // dz：排序微調，跟 cam.depth 同一把尺（放大畫的時候 cam.depth 已經換算好）
        const put = sc ? (x, y, s, dz) => B.obj(sc.X(x), sc.Y(y), s, dz) : (x, y, s, dz) => B.obj(x, y, s, dz);
        const tree = sc ? (x, y, r, z, kind) => B.trees.push({ x: sc.X(x), y: sc.Y(y), r: r * sc.s, z: sc.Z(z), kind }) : (x, y, r, z, kind) => B.trees.push({ x, y, r, z, kind });
        const water = () => S.night ? '#2f7fbf' : g('#5fc0e8');
        const circ = (x, y, r, z, n) => Array.from({ length: n || 18 }, (_, q) => [x + Math.cos(q / (n || 18) * Math.PI * 2) * r, y + Math.sin(q / (n || 18) * Math.PI * 2) * r, z]);
        const cylS = (x, y, r, z0, z1, c, topC) => { const a = cam.pr(x, y, z0), b2 = cam.pr(x, y, z1), Rr = r * cam.s, ry = Rr * cam.sP; return `<path d="M${f1(a[0] - Rr)},${f1(a[1])}A${f1(Rr)},${f1(ry)} 0 0 0 ${f1(a[0] + Rr)},${f1(a[1])}L${f1(b2[0] + Rr)},${f1(b2[1])}A${f1(Rr)},${f1(ry)} 0 0 1 ${f1(b2[0] - Rr)},${f1(b2[1])}Z" fill="${g(c)}"/><ellipse cx="${f1(b2[0])}" cy="${f1(b2[1])}" rx="${f1(Rr)}" ry="${f1(ry)}" fill="${topC || g(mul(c, 0.95))}"/>`; };
        // 墊高的地：頂面、看得到的擋土牆、四周樹籬（前緣中間留門口）
        let ZB = 0, BARE = false;   // ZB：這塊地原本的地面高（全城那邊坡上有高度）；BARE：莊園版只蓋主宅那一塊，樹林、海、碼頭由外面整片畫
        function plinth(L, z, top, gate) {
            if (BARE) return;   // 莊園版：主宅不墊高、不圍樹籬方框（地界在外面照折點畫）
            let s = S.poly(k.rect(L.x0, L.y0, L.x1, L.y1, z), g(top || '#7fb257'));
            for (const f of k.FACES(L.x0, L.y0, L.x1, L.y1, ZB, z)) if (cam.vis(f.n)) s += S.poly(f.p, S.shade('#e2d6bc', f.n));
            S.add('lot', s);
            if (gate === false) return;
            const hz = z + 1.2, hc = '#4f7d39', cx = (L.x0 + L.x1) / 2, gw = gate || 4;
            put(cx, L.y1 - 0.8, k.box(L.x0 + 0.4, L.y1 - 1.2, cx - gw, L.y1 - 0.4, z, hz, hc) + k.box(cx + gw, L.y1 - 1.2, L.x1 - 0.4, L.y1 - 0.4, z, hz, hc) + k.box(cx - gw - 1, L.y1 - 1.5, cx - gw, L.y1 - 0.3, z, z + 2.2, '#e2d6bc') + k.box(cx + gw, L.y1 - 1.5, cx + gw + 1, L.y1 - 0.3, z, z + 2.2, '#e2d6bc'));
            put(L.x0 + 0.8, (L.y0 + L.y1) / 2, k.box(L.x0 + 0.4, L.y0 + 0.4, L.x0 + 1.2, L.y1 - 1.2, z, hz, hc));
            put(L.x1 - 0.8, (L.y0 + L.y1) / 2, k.box(L.x1 - 1.2, L.y0 + 0.4, L.x1 - 0.4, L.y1 - 1.2, z, hz, hc));
            put(cx, L.y0 + 0.8, k.box(L.x0 + 0.4, L.y0 + 0.4, L.x1 - 0.4, L.y0 + 1.2, z, hz, hc));
        }
        // 一圈樹（後面和兩側），busy(x,y) 是房子、院子佔的地方
        function edgeTrees(L, z, busy, o) {
            o = o || {};
            if (BARE) return;
            const ok = (x, y) => x > L.x0 + 1.8 && x < L.x1 - 1.8 && y > L.y0 + 1.8 && y < L.y1 - 2.4 && !busy(x, y);
            const tr = (x, y, r, kind) => { if (ok(x, y)) tree(x, y, r, z, kind); };
            const rows = o.rows || 2, rr = o.r || 2.4;
            for (let x = L.x0 + 3; x < L.x1 - 2; x += 3.4 + R() * 1.2) for (let q = 0; q < rows; q++) tr(x + q * 1.6, L.y0 + 3 + q * 4 + R() * 1.4, rr + R() * 0.7, o.kind && o.kind(x));
            for (let y = L.y0 + 6; y < L.y1 - 4; y += 3.8 + R() * 1.2) { tr(L.x0 + 3 + R(), y, rr * 0.95 + R() * 0.5, o.kind && o.kind(y)); tr(L.x1 - 3 - R(), y, rr * 0.95 + R() * 0.5, o.kind && o.kind(y + 1)); }
        }
        // 窄窗一排（只畫看得到的牆）
        const slits = (bf, z0, z1, c, n) => { let s = ''; for (const f of bf.seen) { const m = Math.max(1, Math.round(f.L / (n || 3.2))); for (let q = 0; q < m; q++) s += S.poly(k.onFace(f, (q + 0.4) / m, (q + 0.6) / m, 0.35, 0.7), c, ' stroke="none"'); } return s; };
        const winBand = (bf, a, b, c) => { let s = ''; for (const f of bf.seen) s += S.poly(k.onFace(f, 0.05, 0.95, a, b), c, ' stroke="none"'); return s; };
        const lit = (day, night) => S.night ? night : g(day);
        // 城垛：牆頂四邊一格格凸起（只畫朝鏡頭的兩邊和頂；step＝一格多寬，th＝牆厚）
        const crenel = (x0, y0, x1, y1, zt, c, step, th, mh) => {
            let s = ''; const m = mh || 1, tk = th || 0.6, sd = step || 1.6;
            for (const [ax, ay, bx, by, ix, iy] of [[x0, y1, x1, y1, 0, -1], [x1, y0, x1, y1, -1, 0], [x0, y0, x1, y0, 0, 1], [x0, y0, x0, y1, 1, 0]]) {
                const L2 = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(L2 / sd)), ux = (bx - ax) / L2, uy = (by - ay) / L2;
                for (let q = 0; q < n; q += 2) { const a0 = q * L2 / n, a1 = (q + 1) * L2 / n, p0 = [ax + ux * a0, ay + uy * a0], p1 = [ax + ux * a1 + ix * tk, ay + uy * a1 + iy * tk]; s += box(Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]) + (ix ? 0 : 0), Math.max(p0[1], p1[1]), zt, zt + m, c); }
            }
            return s;
        };
        const box = (a, b, c, e, z0, z1, col, top) => k.box(a, b, c, e, z0, z1, col, top);

        const M = {
            // 洛爾德主府：最大一塊、最高一階。灰藍石板頂的「凹」字形對稱長翼、正面白柱廊＋山牆；前面往下一層階梯花園：四塊對稱花圃、中軸一條水道
            lorde(L, z) {
                const w = L.x1 - L.x0, d = L.y1 - L.y0, cx = (L.x0 + L.x1) / 2, zl = ZB + (z - ZB) * 0.55, yb = L.y0 + d * 0.58;
                plinth(L, zl, '#86b85a', 5);
                // 上層台（後六成）再墊高
                if (!BARE) {
                    let up = S.poly(k.rect(L.x0 + 1.4, L.y0 + 1.4, L.x1 - 1.4, yb, z), g('#7fb257'));
                    for (const f of k.FACES(L.x0 + 1.4, L.y0 + 1.4, L.x1 - 1.4, yb, zl, z)) if (cam.vis(f.n)) up += S.poly(f.p, S.shade('#e9dfc8', f.n));
                    S.add('lot', up);
                }
                const slate = '#6f7d96', wall = '#f6f1e6', W = Math.min(w * 0.36, 46), cd = Math.min(d * 0.2, 12), wx = Math.min(w * 0.12, 13), wy1 = yb - 1.6, ty = L.y0 + d * 0.14;
                // 中棟＋兩翼（翼往前伸）
                const st = 2, hh = H(3.4 * st + 0.6);
                put(cx, ty + cd / 2, k.house(cx - W, ty, cx + W, ty + cd, { wall, roof: slate, stories: st, kind: 'hip', door: 'S', z, rng: R, rh: H(3.6) }));
                for (const sg of [-1, 1]) { const x0 = sg < 0 ? cx - W - wx * 0.15 : cx + W - wx * 0.85, x1 = x0 + wx; put((x0 + x1) / 2, (ty + wy1) / 2, k.house(x0, ty - 0.6, x1, wy1, { wall, roof: slate, stories: st, kind: 'hip', door: 'S', z, rng: R, rh: H(3.6) })); }
                // 白柱廊：中棟正面一排白柱＋上面平簷＋三角山牆
                const px0 = cx - W * 0.34, px1 = cx + W * 0.34, py = ty + cd, pd = 3.2;
                let po = k.box(px0, py, px1, py + pd, z, z + 0.5, '#efe9dc');
                const nC = Math.max(4, Math.round((px1 - px0) / 2.6));
                for (let q = 0; q < nC; q++) { const x = px0 + 0.6 + q * (px1 - px0 - 1.2) / (nC - 1); po += k.box(x - 0.35, py + pd - 0.9, x + 0.35, py + pd - 0.2, z + 0.5, z + hh - 0.5, '#fbf8f0'); }
                po += k.box(px0, py, px1, py + pd, z + hh - 0.5, z + hh + 0.4, '#f4efe2') + k.roof(px0, py, px1, py + pd, z + hh + 0.4, H(2.6), 0.2, 'y', 'gable', slate, '#f6f1e6');
                put(cx, py + pd, po);
                // 往下的台階
                let stp = ''; for (let q = 0; q < 4; q++) stp += k.box(cx - 3.2, yb + q * 0.9 - 0.4, cx + 3.2, yb + q * 0.9 + 0.5, zl, zl + (z - zl) * (1 - q / 4), q % 2 ? '#e6dcc6' : '#f1ebdd');
                put(cx, yb + 2, stp);
                // 下層花園：中軸水道＋左右各兩塊花圃（矮樹籬圍邊、中間一棵圓樹）
                const g0 = yb + 4.5, g1 = L.y1 - 3.5;
                S.add('lot', S.poly(k.rect(cx - 1.6, g0, cx + 1.6, g1, zl + 0.05), g('#f1ebdd'), ' stroke="none"') + S.poly(k.rect(cx - 1, g0 + 0.6, cx + 1, g1 - 0.6, zl + 0.08), water(), ' stroke="none"'));
                for (const sg of [-1, 1]) for (const fy of [0, 1]) {
                    const x0 = sg < 0 ? cx - 3.4 - Math.min(w * 0.2, 18) : cx + 3.4, x1 = x0 + Math.min(w * 0.2, 18), y0 = g0 + fy * (g1 - g0) / 2 + 0.6, y1 = y0 + (g1 - g0) / 2 - 1.2;
                    lot(x0, y0, x1, y1, zl + 0.04, '#9fcf6a');
                    put((x0 + x1) / 2, (y0 + y1) / 2, k.box(x0, y0, x1, y0 + 0.5, zl, zl + 0.8, '#4f7d39') + k.box(x0, y1 - 0.5, x1, y1, zl, zl + 0.8, '#4f7d39'));
                    tree((x0 + x1) / 2, (y0 + y1) / 2, 1.3, zl, 'conifer');
                }
                const busy = (x, y) => y > ty - 2 && y < yb + 2 && x > cx - W - wx && x < cx + W + wx;
                edgeTrees(L, z, busy, { rows: 1 });
                return { x: cx, y: ty + cd / 2, z: z + hh + H(3) };
            },
            // 卡萊爾堡苑：米灰砂岩的城堡。四面高牆圍一個方中庭（牆頂一圈城垛）、前面兩角兩座更高的方塔（塔頂城垛）、後面兩角矮一點的塔；
            //   正面中間一座門樓（拱門、往下的台階）；牆上兩排窄窗。前面的大片條紋草坪在莊園版另外畫（estExtras）
            carlisle(L, z) {
                const w = L.x1 - L.x0, d = L.y1 - L.y0, cx = (L.x0 + L.x1) / 2;
                plinth(L, z, '#8cc35a', 3);
                const stone = '#c4b9a5', stoneT = '#d6cdbb', dk = '#a99d88';
                const q = Math.min(w * 0.74, d * (BARE ? 0.9 : 0.62), 46), qd = q * 0.8, x0 = cx - q / 2, x1 = cx + q / 2, y0 = L.y0 + (BARE ? (d - qd) * 0.3 : d * 0.08), y1 = y0 + qd, t = q * 0.16, h = H(7.5);
                lot(x0 + t, y0 + t, x1 - t, y1 - t, z + 0.05, '#d9cfbd');   // 中庭石板
                const rng = (a, b, c, e, hh) => { const bf = k.boxF(a, b, c, e, z, z + hh, stone, stoneT); let s2 = bf.s + slits(bf, z + hh * 0.18, z + hh * 0.45, lit('#5a5348', '#f0c37a'), 2.4) + slits(bf, z + hh * 0.55, z + hh * 0.82, lit('#5a5348', '#f0c37a'), 2.4); s2 += crenel(a, b, c, e, z + hh, dk, 1.4, 0.55, 0.9); put((a + c) / 2, (b + e) / 2, s2); };
                rng(x0, y0, x1, y0 + t, h); rng(x0, y0 + t, x0 + t, y1 - t, h); rng(x1 - t, y0 + t, x1, y1 - t, h); rng(x0, y1 - t, x1, y1, h * 0.92);
                // 四角的塔：前兩座最高
                const tower = (a, b, ts, th) => { const c = a + ts, e = b + ts, bf = k.boxF(a, b, c, e, z, z + th, stone, stoneT); let s2 = bf.s; for (const fr of [0.3, 0.52, 0.74]) s2 += slits(bf, z + th * fr, z + th * (fr + 0.1), lit('#4f493f', '#f0c37a'), 2); s2 += box(a - 0.3, b - 0.3, c + 0.3, e + 0.3, z + th - 0.6, z + th, dk, stoneT) + crenel(a - 0.3, b - 0.3, c + 0.3, e + 0.3, z + th, stone, 1.2, 0.6, 1.1); put((a + c) / 2, (b + e) / 2 + 0.3, s2); };
                const ts = q * 0.27, tb = ts * 0.8;
                for (const sg of [-1, 1]) tower(sg < 0 ? x0 - tb * 0.3 : x1 - tb * 0.7, y0 - tb * 0.3, tb, H(10));
                for (const sg of [-1, 1]) tower(sg < 0 ? x0 - ts * 0.25 : x1 - ts * 0.75, y1 - ts * 0.75, ts, H(14));
                // 門樓：正面正中、比牆高一點，拱門＋台階
                const gw2 = q * 0.13, ga = cx - gw2, gc = cx + gw2, gb = y1 - t * 0.9, ge = y1 + 1.2, gh = h * 1.12;
                const gf = k.boxF(ga, gb, gc, ge, z, z + gh, stone, stoneT); let gs = gf.s;
                const ff = gf.seen.find(f => f.n[1] > 0); if (ff) gs += S.poly(k.onFace(ff, 0.3, 0.7, 0, 0.45), lit('#4a3a2c', '#f3c97a'), ' stroke="none"');
                gs += crenel(ga, gb, gc, ge, z + gh, dk, 1.2, 0.5, 0.9);
                for (let m = 0; m < 3; m++) gs += box(cx - gw2 * 0.8 - m * 0.4, ge + m * 0.9, cx + gw2 * 0.8 + m * 0.4, ge + (m + 1) * 0.9, z - 0.01, z + 0.6 * (1 - m / 3), '#e6dcc6');
                put(cx, ge + 1, gs);
                if (!BARE) {
                    lot(cx - 1.6, y1 + 3.5, cx + 1.6, L.y1 - 1.2, z + 0.05, '#e9e1cf');
                    for (let y = y1 + 5, m = 0; y < L.y1 - 2; y += 2.6, m++) lot(L.x0 + 2, y, L.x1 - 2, Math.min(y + 1.3, L.y1 - 2), z + 0.04, '#9fd070');
                    for (let y = y1 + 4; y < L.y1 - 3; y += 3.4) for (const sg of [-1, 1]) tree(cx + sg * (q * 0.55), y, 1.25, z, 'conifer');
                    edgeTrees(L, z, (x, y) => y > y0 - 2 && x > x0 - 3 && x < x1 + 3, { rows: 1 });
                }
                return { x: cx, y: (y0 + y1) / 2, z: z + H(14) + 2 };
            },
            // 蘭開斯特光府：寬扁、一角懸出坡外（懸臂露台＋細柱）。金框藍色太陽能玻璃大廳、旁邊一座更低的平頂車庫；前面一條紅白路緣的小賽道，寬車道、樹少
            lancaster(L, z) {
                const w = L.x1 - L.x0, d = L.y1 - L.y0, cx = (L.x0 + L.x1) / 2;
                const Lp = { x0: L.x0 + w * 0.16, y0: L.y0, x1: L.x1, y1: L.y1 };
                plinth(Lp, z, '#92c962', 5);
                // 懸臂露台：左前一角伸出去、底下細柱
                const ox0 = L.x0 + 0.6, ox1 = Lp.x0 + 6, oy0 = L.y0 + d * 0.52, oy1 = L.y1 - 1.2;
                let ov = k.box(ox0, oy0, ox1, oy1, z - 0.6, z, '#ece6d8', '#e9e1cf');
                for (const [px, py] of [[ox0 + 1, oy1 - 1], [ox0 + 1, oy0 + 1], [(ox0 + Lp.x0) / 2, oy1 - 1]]) ov = k.box(px - 0.3, py - 0.3, px + 0.3, py + 0.3, ZB - 2, z - 0.6, '#cfc8b8') + ov;
                ov += k.box(ox0, oy1 - 0.4, ox1, oy1, z, z + 0.9, '#dfe9ee');
                put((ox0 + ox1) / 2, (oy0 + oy1) / 2, ov);
                // 大廳：玻璃牆＋一片往前斜的太陽能玻璃屋頂（金框格子）
                const hx0 = Lp.x0 + 2.4, hx1 = Lp.x0 + (Lp.x1 - Lp.x0) * 0.76, hy0 = L.y0 + d * 0.08, hy1 = L.y0 + d * 0.46, hf = H(3.8), hb = H(7.6);
                const bf = k.boxF(hx0, hy0, hx1, hy1, z, z + hf, '#e9edf0', null);
                let hs = bf.s + winBand(bf, 0.12, 0.92, lit('#7fb0d8', '#ffe3a0'));
                const back = k.boxF(hx0, hy0, hx1, hy0 + 0.6, z + hf, z + hb, '#e9edf0', null).s;
                const rp = [[hx0, hy1, z + hf], [hx1, hy1, z + hf], [hx1, hy0, z + hb], [hx0, hy0, z + hb]];
                hs += back + S.poly(rp, lit('#3f6fa8', '#5a86c4'), ` stroke="${S.night ? '#ffd36a' : g('#d4a640')}" stroke-width="${f1(0.45 * cam.s)}"`);
                let grid = ''; const nx = 7, ny = 3;
                for (let q = 1; q < nx; q++) { const t = q / nx; grid += `M${S.P(hx0 + (hx1 - hx0) * t, hy1, z + hf)}L${S.P(hx0 + (hx1 - hx0) * t, hy0, z + hb)}`; }
                for (let q = 1; q < ny; q++) { const t = q / ny; grid += `M${S.P(hx0, hy1 + (hy0 - hy1) * t, z + hf + (hb - hf) * t)}L${S.P(hx1, hy1 + (hy0 - hy1) * t, z + hf + (hb - hf) * t)}`; }
                hs += `<path d="${grid}" fill="none" stroke="${S.night ? '#ffd36a' : g('#d4a640')}" stroke-width="${f1(0.25 * cam.s)}"/>`;
                put((hx0 + hx1) / 2, (hy0 + hy1) / 2, hs);
                // 車庫：更低更小的平頂
                const gx0 = hx1 + 0.6, gx1 = Math.min(Lp.x1 - 3, gx0 + (hx1 - hx0) * 0.3), gb = k.boxF(gx0, hy0 + (hy1 - hy0) * 0.35, gx1, hy1, z, z + H(2.6), '#d9dbdd', '#c4c7ca');
                put((gx0 + gx1) / 2, hy1 - 2, gb.s + S.poly(k.onFace(gb.seen.find(f => f.n[1] > 0) || gb.seen[0], 0.2, 0.8, 0, 0.75), lit('#9aa0a6', '#d8c08a'), ' stroke="none"'));
                // 寬車道＋露台
                lot(hx0, hy1, gx1, hy1 + 4, z + 0.05, '#ece6d8');
                lot(cx - 2, hy1 + 4, cx + 2, L.y1 - 1, z + 0.05, '#e3ddd0');
                // 小賽道：一圈不對稱的彎（S 彎＋髮夾彎），深灰柏油、紅白路緣
                if (!BARE) {   // 莊園版：賽道另外畫在地的另一塊
                const ty0 = hy1 + 6, ty1 = L.y1 - 3.5, tx0 = Lp.x0 + 3, tx1 = Lp.x1 - 3, tw = tx1 - tx0, td = ty1 - ty0;
                const P0 = [[0.08, 0.5], [0.2, 0.12], [0.42, 0.18], [0.5, 0.48], [0.62, 0.2], [0.9, 0.18], [0.94, 0.62], [0.72, 0.88], [0.45, 0.72], [0.22, 0.9]].map(([u, v]) => [tx0 + u * tw, ty0 + v * td]);
                const tr = smooth(P0, true, 6), zt = z + 0.07;
                const lo = offsetLine(tr, 1.1, true), li = offsetLine(tr, -1.1, true);
                S.add('lot', `<path d="${S.dpath(lo.map(p => [p[0], p[1], zt]))}${S.dpath(li.map(p => [p[0], p[1], zt]))}" fill="${g('#3c3f45')}" fill-rule="evenodd"/>`);
                const kerb = pp => `M${pp.map(p => S.P(p[0], p[1], zt + 0.02)).join('L')}Z`;
                S.add('mark', `<path d="${kerb(lo)}${kerb(li)}" fill="none" stroke="#f4f1ea" stroke-width="${f1(0.45 * cam.s)}"/><path d="${kerb(lo)}${kerb(li)}" fill="none" stroke="${g('#d23a2f')}" stroke-width="${f1(0.45 * cam.s)}" stroke-dasharray="${f1(1.2 * cam.s)} ${f1(1.2 * cam.s)}"/>`);
                }
                for (const x of [Lp.x1 - 4, Lp.x0 + 4]) tree(x, L.y0 + 4, 2.2, z);
                tree(Lp.x1 - 4, L.y1 - 5, 2, z); tree(Lp.x1 - 4, (L.y0 + L.y1) / 2, 2, z);
                return { x: (hx0 + hx1) / 2, y: (hy0 + hy1) / 2, z: z + hb + 2 };
            },
            // 克特羅斯石堡：黑玄武岩（帶一點暗紅）的哥德城堡。一圈有城垛的厚牆、四角方塔頂著細尖頂；中間一座陡屋頂的主殿，
            //   正面兩座高尖塔夾一道發著光的尖拱門、主殿上再一座最高的尖塔。莊園版：崖、海灣、碼頭、密林由外面整片畫
            ktros(L, z) {
                const w = L.x1 - L.x0, d = L.y1 - L.y0;
                plinth(L, z, '#4f7a3a', false);
                let poly = [], dkx = 0, dky = 0;
                if (!BARE) {
                const sx = L.x0 + w * 0.26, sy = L.y0 + d * 0.3;
                const cove = [[L.x0, L.y0], [L.x1, L.y0], [L.x1, sy - d * 0.08], [L.x0 + w * 0.7, sy + 1], [sx + 4, sy - 1], [sx + 1, sy + d * 0.2], [sx - 2, L.y1 - d * 0.15], [L.x0 + 2, L.y1], [L.x0, L.y1]];
                const cv = smooth(cove.slice(2, 8), false, 5);
                poly = [[L.x0, L.y0], [L.x1, L.y0]].concat(cv).concat([[L.x0, L.y1]]);
                S.add('lot', S.poly(poly.map(p => [p[0], p[1], z + 0.04]), S.night ? '#1a3a66' : g('#2f6f9e'), ' stroke="none"'));
                let rk = '';
                for (const p of alongPts(cv, 2.2)) { const r = 0.7 + R() * 0.9; rk += k.box(p.x - r, p.y - r * 0.7, p.x + r, p.y + r * 0.7, z, z + 0.6 + R() * 1.2, R() < 0.5 ? '#3a3638' : '#2c292b'); }
                put(sx, sy, rk);
                const dk0 = cv[Math.floor(cv.length * 0.55)]; dkx = dk0[0]; dky = dk0[1];
                let dk = k.box(dkx - 9, dky - 0.9, dkx, dky + 0.9, z - 0.2, z + 0.3, '#8a6a4a', '#9a7a56');
                for (let q = 1; q < 4; q++) dk = k.box(dkx - q * 3 - 0.25, dky - 1, dkx - q * 3 + 0.25, dky - 0.5, z - 0.8, z + 0.3, '#5a4632') + dk;
                put(dkx - 4, dky, dk);
                }
                const basalt = '#2f2a2c', top = '#3a3436', redC = '#3e2a2d', glow = lit('#5a2226', '#e04a3a');
                const cx = BARE ? (L.x0 + L.x1) / 2 : L.x0 + w * 0.63, cy = BARE ? (L.y0 + L.y1) / 2 : L.y0 + d * 0.6;
                const hw = BARE ? w * 0.44 : Math.min(w * 0.3, 18), hd = BARE ? d * 0.42 : Math.min(d * 0.24, 13);
                const X0 = cx - hw, X1 = cx + hw, Y0 = cy - hd, Y1 = cy + hd, t = Math.min(hw, hd) * 0.12, wh = H(4.2);
                const spire = (x, y, b, zb, zt, c1) => { let sp = ''; const base = [[x - b, y - b, zb], [x + b, y - b, zb], [x + b, y + b, zb], [x - b, y + b, zb]], ap = [x, y, zt]; for (let q = 0; q < 4; q++) { const a = base[q], c = base[(q + 1) % 4], n = [(a[0] + c[0]) / 2 - x, (a[1] + c[1]) / 2 - y, 0.4]; if (cam.vis(n)) sp += S.poly([a, c, ap], S.shade(q % 2 ? basalt : (c1 || redC), n, 0.75)); } return sp; };
                // 外牆（前面那段最後畫）
                const wall2 = (a, b, c, e) => { const bf = k.boxF(a, b, c, e, z, z + wh, basalt, top); put((a + c) / 2, (b + e) / 2, bf.s + slits(bf, z + wh * 0.3, z + wh * 0.6, glow, 3) + crenel(a, b, c, e, z + wh, '#3a3436', 1.2, 0.45, 0.8)); };
                wall2(X0, Y0, X1, Y0 + t); wall2(X0, Y0 + t, X0 + t, Y1 - t); wall2(X1 - t, Y0 + t, X1, Y1 - t);
                lot(X0 + t, Y0 + t, X1 - t, Y1 - t, z + 0.05, '#4a4547');
                // 主殿：陡的雙坡頂（沿 x），兩側一排尖窗
                const kx0 = cx - hw * 0.55, kx1 = cx + hw * 0.55, ky0 = Y0 + t + hd * 0.12, ky1 = cy + hd * 0.32, kh = H(7.5);
                const kb = k.boxF(kx0, ky0, kx1, ky1, z, z + kh, basalt, null);
                put(cx, (ky0 + ky1) / 2, kb.s + slits(kb, z + kh * 0.35, z + kh * 0.78, glow, 2.4) + k.roof(kx0, ky0, kx1, ky1, z + kh, H(6), 0.3, 'x', 'gable', redC, basalt));
                // 主殿正面：兩座高方塔＋尖頂，中間尖拱門
                const fb = Math.min(hw, hd) * 0.17;
                for (const sg of [-1, 1]) {
                    const x = cx + sg * hw * 0.3, y = ky1 + fb * 0.2, zt = z + kh + H(3);
                    const tb2 = k.boxF(x - fb, y - fb, x + fb, y + fb, z, zt, basalt, top);
                    put(x, y + 0.3, tb2.s + slits(tb2, zt - H(3.4), zt - H(1.4), glow, 1.6) + spire(x, y, fb * 1.05, zt, zt + H(11)));
                }
                const gf = k.boxF(cx - hw * 0.18, ky1 - 0.4, cx + hw * 0.18, ky1 + fb * 0.8, z, z + kh * 0.8, basalt, top);
                const ff = gf.seen.find(f => f.n[1] > 0); let gs = gf.s;
                if (ff) { const r2 = k.onFace(ff, 0.3, 0.7, 0, 0.55), ap = k.onFace(ff, 0.5, 0.5, 0.78, 0.78)[0]; gs += S.poly([r2[0], r2[1], r2[2], ap, r2[3]], lit('#7a2a26', '#ff8a4a'), ' stroke="none"'); }
                put(cx, ky1 + fb, gs + spire(cx, (ky1 - 0.4 + ky1 + fb * 0.8) / 2, hw * 0.12, z + kh * 0.8, z + kh * 0.8 + H(4)));
                // 中央最高的尖塔（主殿屋脊上）
                { const x = cx, y = (ky0 + ky1) / 2, b = fb * 0.8, zb = z + kh + H(4); put(x, y + 0.1, k.box(x - b, y - b, x + b, y + b, z + kh, zb, basalt, top) + spire(x, y, b, zb, zb + H(14))); }
                // 四角方塔＋細尖頂
                const ct = t * 1.9;
                for (const [x, y, hh] of [[X0, Y0, 6], [X1, Y0, 6], [X0, Y1, 7], [X1, Y1, 7]]) { const zt = z + H(hh), cb = k.boxF(x - ct, y - ct, x + ct, y + ct, z, zt, basalt, top); put(x, y + 0.2, cb.s + slits(cb, zt - H(2.4), zt - H(1.2), glow, 1.5) + spire(x, y, ct * 1.05, zt, zt + H(7))); }
                wall2(X0, Y1 - t, X1, Y1);
                const busy = (x, y) => x > X0 - 4 && x < X1 + 4 && y > Y0 - 4 && y < Y1 + 4 || pip([x, y], poly) || Math.hypot(x - dkx + 4, y - dky) < 6;
                if (!BARE) for (let y = L.y0 + 2; y < L.y1 - 1.5; y += 3.1) for (let x = L.x0 + 2; x < L.x1 - 1.5; x += 3.1) { const jx = x + (R() - 0.5) * 1.6, jy = y + (R() - 0.5) * 1.6; if (!busy(jx, jy)) tree(jx, jy, 1.9 + R() * 0.8, z, R() < 0.55 ? 'conifer' : undefined); }
                return { x: cx, y: cy, z: z + kh + H(4) + H(14) };
            },
            // 貝爾德清館：好幾棟白色平頂小屋圍成田字，三四個小中庭各一棵大樹，正中一棟沒窗的白盒子
            baird(L, z) {
                const w = L.x1 - L.x0, d = L.y1 - L.y0, cx = (L.x0 + L.x1) / 2;
                plinth(L, z, '#8cc35a', 3);
                const q = Math.min(w * 0.84, d * 0.8, 48), x0 = cx - q / 2, y0 = L.y0 + (d - q) * 0.35, half = q / 2, t = q * 0.09, h = H(3.6), white = '#f4f4f0', roofC = '#fbfbf8';
                for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
                    const X0 = x0 + a * half + (a ? 0.8 : 0), Y0 = y0 + b * half + (b ? 0.8 : 0), X1 = X0 + half - 0.8, Y1 = Y0 + half - 0.8;
                    lot(X0 + t, Y0 + t, X1 - t, Y1 - t, z + 0.05, '#a6d470');
                    for (const [p0, p1, p2, p3] of [[X0, Y0, X1, Y0 + t], [X0, Y1 - t, X1, Y1], [X0, Y0 + t, X0 + t, Y1 - t], [X1 - t, Y0 + t, X1, Y1 - t]]) { const bf = k.boxF(p0, p1, p2, p3, z, z + h, white, roofC); put((p0 + p2) / 2, (p1 + p3) / 2, bf.s + winBand(bf, 0.35, 0.62, lit('#8fb6d0', '#ffe3a0'))); }
                    tree((X0 + X1) / 2, (Y0 + Y1) / 2, Math.min(3.2, (half - t * 2) * 0.32), z);
                }
                const c = q * 0.14, cy = y0 + half + 0.4, cb = k.boxF(cx - c, cy - c, cx + c, cy + c, z, z + H(10), '#fafaf6', '#ffffff');
                put(cx, cy + 0.5, cb.s);
                lot(cx - 1.4, y0 + q + 1, cx + 1.4, L.y1 - 1.2, z + 0.05, '#e9e1cf');
                edgeTrees(L, z, (x, y) => x > x0 - 3 && x < x0 + q + 3 && y > y0 - 3 && y < y0 + q + 3, { rows: 1 });
                return { x: cx, y: cy, z: z + H(8.5) + 2 };
            },
            // 維斯頓舞館：圓弧形正面、奶油白＋金邊；正門大階梯；前面噴泉、雕像、宴會草坪；夜裡整棟打亮（實的亮色，不暈）
            weston(L, z) {
                const w = L.x1 - L.x0, d = L.y1 - L.y0, cx = (L.x0 + L.x1) / 2;
                plinth(L, z, '#8cc35a', 4);
                const ccy = L.y0 + d * 0.1, Ro = Math.min(w * 0.47, d * 0.58, 34), Ri = Ro * 0.7, h = H(8), cream = S.night ? '#ffe9bf' : '#f6efdc', gold = S.night ? '#ffd36a' : g('#d4a640');
                const nS = 14, a0 = Math.PI * 0.08, a1 = Math.PI * 0.92;
                const P = (r, a, zz) => [cx + Math.cos(a) * r, ccy + Math.sin(a) * r * 0.85, zz];
                for (let q = 0; q < nS; q++) {
                    const t0 = a0 + (a1 - a0) * q / nS, t1 = t0 + (a1 - a0) / nS, tm = (t0 + t1) / 2, no = [Math.cos(tm), Math.sin(tm) / 0.85, 0], ni = [-no[0], -no[1], 0];
                    let o = '';
                    for (const [r, n] of [[Ro, no], [Ri, ni]]) { if (!cam.vis(n)) continue; o += S.poly([P(r, t0, z), P(r, t1, z), P(r, t1, z + h), P(r, t0, z + h)], S.night ? cream : S.shade(cream, n)); o += S.poly([P(r, t0 + (t1 - t0) * 0.25, z + h * 0.22), P(r, t1 - (t1 - t0) * 0.25, z + h * 0.22), P(r, t1 - (t1 - t0) * 0.25, z + h * 0.62), P(r, tm, z + h * 0.72), P(r, t0 + (t1 - t0) * 0.25, z + h * 0.62)], lit('#8fb0cc', '#fff4cf'), ' stroke="none"'); }
                    o += S.poly([P(Ri, t0, z + h), P(Ro, t0, z + h), P(Ro, t1, z + h), P(Ri, t1, z + h)], g('#efe6cf'));
                    o += `<path d="M${S.P(...P(Ro, t0, z + h + 0.05))}L${S.P(...P(Ro, t1, z + h + 0.05))}" stroke="${gold}" stroke-width="${f1(0.55 * cam.s)}"/>`;
                    const mp = P((Ro + Ri) / 2, tm, 0); put(mp[0], mp[1], o);
                }
                // 正門大階梯（弧的正中、往前）
                const sy = ccy + Ro * 0.85;
                let st = ''; for (let q = 0; q < 5; q++) st += k.box(cx - 5 + q * 0.4, sy - 0.6 + q * 0.9, cx + 5 - q * 0.4, sy + 0.3 + q * 0.9, z, z + 1.6 * (1 - q / 5), q % 2 ? '#ece3cf' : '#f6efdc');
                put(cx, sy + 2, st);
                // 宴會草坪、噴泉、雕像
                const fy = sy + (L.y1 - sy) * 0.55;
                lot(L.x0 + 4, sy + 4, L.x1 - 4, L.y1 - 2.5, z + 0.04, '#a6d470');
                S.add('lot', `<path d="${S.dpath(circ(cx, fy, 6, z + 0.06, 24))}" fill="${g('#efe7d4')}"/>`);
                put(cx, fy, cylS(cx, fy, 3.4, z, z + 0.6, '#efe7d4', water()) + cylS(cx, fy, 0.45, z + 0.6, z + 1.9, '#e9e0cb') + cylS(cx, fy, 1.5, z + 1.9, z + 2.2, '#efe7d4', water()));
                for (const sg of [-1, 1]) for (const yy of [sy + 4, L.y1 - 5]) { const x = cx + sg * (w * 0.32); put(x, yy, k.box(x - 0.7, yy - 0.7, x + 0.7, yy + 0.7, z, z + 1.4, '#e6dcc6') + cylS(x, yy, 0.45, z + 1.4, z + 3, '#f8f4ea')); }
                edgeTrees(L, z, (x, y) => y > L.y0 + 2 && y < L.y1 - 1 && Math.abs(x - cx) < Ro + 2, { rows: 1 });
                return { x: cx, y: ccy + Ro * 0.5, z: z + h + 3 };
            },
            // 白家雲頂府：一圈中式院子（白牆、黑瓦頂的迴廊三面圍起來，前面一道白牆黑瓦壓頂＋月洞門，前兩角各一座小亭），
            //   院子正中一棟青藍玻璃的現代階梯大樓（一層層往後退、每層白色樓板、露台上一排綠植），頂上一個圓的接駁台；前院一池錦鯉
            bai(L, z) {
                const w = L.x1 - L.x0, d = L.y1 - L.y0, cx = (L.x0 + L.x1) / 2;
                plinth(L, z, '#86b85a', false);
                const tile = '#4b515c', wall = '#f4f1e8', post = '#8a3a2a';
                const X0 = L.x0 + 0.8, X1 = L.x1 - 0.8, Y0 = L.y0 + 0.8, Y1 = L.y1 - 0.8, t = Math.min(2.6, w * 0.055);
                lot(X0, Y0, X1, Y1, z + 0.04, '#a8d77a');
                // 迴廊：後面、兩側（白牆、紅柱、黑瓦四坡頂）
                const corr = (a, b, c, e, al) => { const bf = k.boxF(a, b, c, e, z, z + H(2.4), wall, null); let s2 = bf.s; for (const f of bf.seen) { const m = Math.max(2, Math.round(f.L / 2.6)); for (let q = 0; q <= m; q++) s2 += S.poly(k.onFace(f, q / m - 0.012, q / m + 0.012, 0, 1), g(post), ' stroke="none"'); } s2 += k.roof(a, b, c, e, z + H(2.4), H(1.5), 0.45, al, 'hip', tile, wall); put((a + c) / 2, (b + e) / 2, s2); };
                corr(X0, Y0, X1, Y0 + t, 'x'); corr(X0, Y0 + t, X0 + t, Y1 - t * 1.4, 'y'); corr(X1 - t, Y0 + t, X1, Y1 - t * 1.4, 'y');
                // 玻璃階梯大樓（院子後半）
                const gx0 = cx - w * 0.24, gx1 = cx + w * 0.24, gy0 = Y0 + t + 2.5, gy1 = L.y0 + d * 0.58, Wg = gx1 - gx0, Dg = gy1 - gy0;
                let zz = z, topP = null, tw = '';
                for (const [fr, hh] of [[0, 7], [0.17, 7.5], [0.33, 7.5]]) {
                    const a = gx0 + Wg * fr, c = gx1 - Wg * fr, b = gy0 + Dg * fr * 0.8, e = gy1 - Dg * fr * 1.1, zt = zz + H(hh);
                    const bf = k.boxF(a, b, c, e, zz + 0.6, zt, '#6fb6dc', '#cfe2d2');
                    let s2 = k.box(a - 0.3, b - 0.3, c + 0.3, e + 0.3, zz, zz + 0.6, '#f6f6f2', '#fbfbf8') + bf.s + winBand(bf, 0.06, 0.94, lit('#7ec3df', '#e6f7ff'));
                    for (const f of bf.seen) { const m = Math.max(2, Math.round(f.L / 3)); for (let q = 1; q < m; q++) s2 += S.poly(k.onFace(f, q / m - 0.008, q / m + 0.008, 0.04, 0.96), g('#f4f7f8'), ' stroke="none"'); }
                    // 露台前緣一排綠植
                    if (fr < 0.3) { for (let x = a + 1; x < c - 0.8; x += 2.2) s2 += k.box(x - 0.6, e - 0.9, x + 0.6, e - 0.2, zt, zt + 0.7, '#4f8a3c', '#6aa84f'); for (let y = b + 1.5; y < e - 1.5; y += 2.4) for (const xx of [a + 0.6, c - 0.6]) s2 += k.box(xx - 0.35, y - 0.6, xx + 0.35, y + 0.6, zt, zt + 0.7, '#4f8a3c', '#6aa84f'); }
                    tw += s2; zz = zt; topP = { x: (a + c) / 2, y: (b + e) / 2, r: Math.min(c - a, e - b) * 0.36 };
                }
                let pad = cylS(topP.x, topP.y, topP.r, zz, zz + 0.5, '#dcdfe2', g('#e8eaec'));
                const ring = cam.pr(topP.x, topP.y, zz + 0.52);
                pad += `<ellipse cx="${f1(ring[0])}" cy="${f1(ring[1])}" rx="${f1(topP.r * cam.s * 0.86)}" ry="${f1(topP.r * cam.s * cam.sP * 0.86)}" fill="none" stroke="${g('#7f93a6')}" stroke-width="${f1(0.4 * cam.s)}"/>`;
                let dots = ''; for (let q = 0; q < 12; q++) { const an = q / 12 * Math.PI * 2, p = cam.pr(topP.x + Math.cos(an) * topP.r * 0.7, topP.y + Math.sin(an) * topP.r * 0.7, zz + 0.55); dots += `M${f1(p[0] - 0.3 * cam.s)},${f1(p[1])}a${f1(0.3 * cam.s)},${f1(0.3 * cam.s)} 0 1,0 ${f1(0.6 * cam.s)},0a${f1(0.3 * cam.s)},${f1(0.3 * cam.s)} 0 1,0 ${f1(-0.6 * cam.s)},0`; }
                pad += `<path d="${dots}" fill="${S.night ? '#fff4d6' : g('#f6efdc')}" stroke="none"/>`;
                put(cx, gy1, tw + pad);   // 一層層疊上去：整棟一起排深度，下層的頂才不會蓋住上層的玻璃
                // 前院：一池錦鯉（石邊）、兩棵樹
                const py = (gy1 + Y1 - t) / 2 + 0.6, pw2 = Math.min(w * 0.3, 16), ph = Math.min((Y1 - t - gy1) * 0.32, 6);
                const pond = smooth([[cx - pw2, py], [cx - pw2 * 0.5, py - ph], [cx + pw2 * 0.3, py - ph * 0.8], [cx + pw2, py - ph * 0.1], [cx + pw2 * 0.6, py + ph * 0.9], [cx - pw2 * 0.4, py + ph * 0.8]], true, 4);
                S.add('lot', S.poly(pond.map(p => [p[0], p[1], z + 0.08]), water(), ` stroke="${g('#d8d2c4')}" stroke-width="${f1(0.5 * cam.s)}"`));
                let koi = ''; for (const [ox, oy] of [[-0.5, 0], [0.2, -0.3], [0, 0.35], [0.55, 0.1], [-0.25, 0.4]]) { const p = cam.pr(cx + ox * pw2, py + oy * ph, z + 0.1); koi += `M${f1(p[0] - 0.5 * cam.s)},${f1(p[1])}a${f1(0.5 * cam.s)},${f1(0.3 * cam.s)} 0 1,0 ${f1(1 * cam.s)},0a${f1(0.5 * cam.s)},${f1(0.3 * cam.s)} 0 1,0 ${f1(-1 * cam.s)},0`; }
                S.add('mark', `<path d="${koi}" fill="#f08a3c"/>`);
                for (const sg of [-1, 1]) tree(cx + sg * (pw2 + 5), py - ph * 0.3, 2.2, z);
                // 前牆：白牆＋黑瓦壓頂＋月洞門；前兩角小亭
                const fw = k.boxF(X0, Y1 - 0.9, X1, Y1, z, z + H(2.6), wall, null), front = fw.seen.find(f => f.n[1] > 0);
                let fs = fw.s + k.roof(X0, Y1 - 0.9, X1, Y1, z + H(2.6), H(0.9), 0.35, 'x', 'hip', tile, wall);
                if (front) { const r2 = Math.min(1.9, (X1 - X0) * 0.05), hc = z + H(1.35), mx = cx; fs += S.poly(Array.from({ length: 18 }, (_, q) => [mx + Math.cos(q / 18 * Math.PI * 2) * r2, Y1 + 0.02, hc + Math.sin(q / 18 * Math.PI * 2) * r2]), lit('#5f6a58', '#f3c97a'), ' stroke="none"'); }
                put(cx, Y1, fs);
                for (const sg of [-1, 1]) { const x = sg < 0 ? X0 + t * 0.7 : X1 - t * 0.7, y = Y1 - t * 0.9, r2 = t * 0.8; let pv = ''; for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) pv += k.box(x + ox * r2 * 0.8 - 0.2, y + oy * r2 * 0.8 - 0.2, x + ox * r2 * 0.8 + 0.2, y + oy * r2 * 0.8 + 0.2, z, z + H(2.6), post); pv += k.roof(x - r2, y - r2, x + r2, y + r2, z + H(2.6), H(1.8), 0.4, 'x', 'hip', tile, wall); put(x, y + r2, pv); }
                edgeTrees(L, z, (x, y) => (x > gx0 - 2 && x < gx1 + 2 && y < gy1 + 2) || y > py - ph - 2, { rows: 1 });
                return { x: topP.x, y: topP.y, z: zz + 2 };
            },
            // 雲家雲府：最小最矮。低矮口字合院、灰瓦、圓弧鑊耳山牆；院子正中一棵特別大的老榕樹；右前一間低矮的鑑定展廳（一排展窗）
            yun(L0, z) {
                const iw = (L0.x1 - L0.x0) * 0.1, id = (L0.y1 - L0.y0) * 0.08, L = { x0: L0.x0 + iw, y0: L0.y0 + id, x1: L0.x1 - iw, y1: L0.y1 - id };
                const w = L.x1 - L.x0, d = L.y1 - L.y0, cx = (L.x0 + L.x1) / 2;
                plinth(L, z, '#86b85a', 2.6);
                const qx0 = L.x0 + 2.4, qx1 = L.x1 - w * 0.24, qy0 = L.y0 + 2.4, qy1 = L.y1 - 3.4, t = Math.min(4.8, (qx1 - qx0) * 0.2), tile = '#6a6e74', wall = '#efebe2', h = H(2.8);
                lot(qx0 + t, qy0 + t, qx1 - t, qy1 - t, z + 0.05, '#aaa498');   // 青磚地
                const wing = (a, b, c, e, al) => put((a + c) / 2, (b + e) / 2, k.house(a, b, c, e, { wall, roof: tile, stories: 1, kind: 'gable', along: al, door: 'S', z, rng: R, rh: H(2) }));
                wing(qx0, qy0, qx1, qy0 + t, 'x'); wing(qx0, qy0 + t, qx0 + t, qy1, 'y'); wing(qx1 - t, qy0 + t, qx1, qy1, 'y');
                put((qx0 + qx1) / 2, qy1 - 0.5, k.box(qx0 + t, qy1 - 1, qx1 - t, qy1, z, z + H(2.2), wall, '#62666c'));
                // 鑊耳山牆：兩側廂房朝前的那面，牆頭是兩個圓弧耳朵
                for (const [a, c] of [[qx0, qx0 + t], [qx1 - t, qx1]]) {
                    const pts = [], e0 = z + h, e1 = e0 + H(2.6);
                    for (let q = 0; q <= 20; q++) { const u = q / 20, x = a + (c - a) * u, hp = 0.5 + 0.5 * Math.pow(Math.abs(Math.sin(u * Math.PI * 2)), 0.6); pts.push([x, qy1 + 0.05, e0 + (e1 - e0) * hp]); }
                    const sh = [[c, qy1 + 0.05, z], [a, qy1 + 0.05, z]].concat(pts);
                    put((a + c) / 2, qy1 + 0.1, S.poly(sh, lit('#f4f0e6', '#f7e8c8')) + `<path d="M${pts.map(p => S.P(...p)).join('L')}" fill="none" stroke="${g('#4a4d52')}" stroke-width="${f1(0.5 * cam.s)}"/>`);
                }
                // 大榕樹＋盆景
                const tx = (qx0 + qx1) / 2, ty = (qy0 + qy1) / 2 + 0.6;
                tree(tx, ty, Math.min(7, (qx1 - qx0 - t * 2) * 0.5), z);
                for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = tx + ox * (qx1 - qx0 - t * 2) * 0.38, y = ty + oy * (qy1 - qy0 - t * 2) * 0.34; const dR = cam.depth(qx1 - t / 2, (qy0 + t + qy1) / 2), dz = Math.min(0, dR - 0.04 - cam.depth(x, y)); put(x, y, k.box(x - 0.5, y - 0.5, x + 0.5, y + 0.5, z, z + 0.6, '#8a5a3a'), dz);   // 右邊兩盆靠著廂房，要排在它後面
                    tree(x, y, 0.6, z + 0.6); if (dz) B.trees[B.trees.length - 1].btw = [-1e9, dR]; }
                // 鑑定展廳：右前一間低的，一排展窗
                const ex0 = qx1 + 1.2, ex1 = L.x1 - 2.4, ey0 = qy1 - (qy1 - qy0) * 0.45, ey1 = qy1;
                const eb = k.boxF(ex0, ey0, ex1, ey1, z, z + H(2.2), wall, null);
                let es = eb.s; const ef = eb.seen.find(f => f.n[1] > 0);
                if (ef) for (let q = 0; q < 4; q++) es += S.poly(k.onFace(ef, 0.1 + q * 0.21, 0.25 + q * 0.21, 0.2, 0.75), lit('#8fb0cc', '#ffe3a0'), ' stroke="none"');
                es += k.roof(ex0, ey0, ex1, ey1, z + H(2.2), H(1.4), 0.35, 'x', 'hip', tile, wall);
                put((ex0 + ex1) / 2, (ey0 + ey1) / 2, es);
                edgeTrees(L, z, (x, y) => (x > qx0 - 1 && x < qx1 + 1 && y > qy0 - 1) || (x > ex0 - 1 && y > ey0 - 1), { rows: 1, r: 2 });
                return { x: tx, y: ty, z: z + H(9) };
            },
            // 林家老宅：長方大洋樓、中間天井；紅磚牆＋紅瓦四坡頂、屋頂中間開一個天井口；一樓一圈拱廊；前面修得整整齊齊的矮樹籬花圃
            lin(L, z) {
                const w = L.x1 - L.x0, d = L.y1 - L.y0, cx = (L.x0 + L.x1) / 2;
                plinth(L, z, '#8cc35a', 3);
                const x0 = cx - Math.min(w * 0.4, 26), x1 = cx + Math.min(w * 0.4, 26), y0 = L.y0 + d * 0.08, y1 = y0 + Math.min(d * 0.56, (x1 - x0) * 0.72), t = (y1 - y0) * 0.3, brick = '#b5654a', tileC = '#a8452f', h = H(8);
                lot(x0 + t, y0 + t, x1 - t, y1 - t, z + 0.05, '#e3d8c2');   // 天井地面
                const range = q => { let s = q.wall; const ff = q.seen.find(f => f.n[1] > 0 && Math.abs(f.n[0]) < 1e-6);
                    if (ff) { const n = Math.max(3, Math.round(ff.L / 3.2)); for (let q = 0; q < n; q++) { const u0 = (q + 0.18) / n, u1 = (q + 0.82) / n, r = k.onFace(ff, u0, u1, 0, 0.34), ap = k.onFace(ff, (u0 + u1) / 2, (u0 + u1) / 2, 0.44, 0.44)[0]; s += S.poly([r[0], r[1], r[2], ap, r[3]], lit('#f1e4cc', '#ffd98f'), ' stroke="none"'); s += S.poly(k.onFace(ff, u0 + 0.05 / n, u1 - 0.05 / n, 0.58, 0.82), lit('#e9e0cc', '#ffe3a0'), ' stroke="none"'); } }
                    s += q.roof; put(q.x, q.y, s, q.dz); };
                for (const q of k.ring(x0, y0, x1, y1, t, z, h, H(2.8), 0.4, brick, tileC)) range(q);
                // 前面花圃：兩塊方的矮樹籬
                const fy0 = y1 + 3, fy1 = Math.min(L.y1 - 3, fy0 + 7);
                lot(cx - 1.6, y1, cx + 1.6, L.y1 - 1, z + 0.05, '#e9e1cf');
                for (const sg of [-1, 1]) { const a = sg < 0 ? cx - 3 - (x1 - x0) * 0.3 : cx + 3, c = a + (x1 - x0) * 0.3; lot(a, fy0, c, fy1, z + 0.05, '#a6d470'); put((a + c) / 2, (fy0 + fy1) / 2, k.box(a, fy0, c, fy0 + 0.6, z, z + 0.9, '#4f7d39') + k.box(a, fy1 - 0.6, c, fy1, z, z + 0.9, '#4f7d39') + k.box(a, fy0, a + 0.6, fy1, z, z + 0.9, '#4f7d39') + k.box(c - 0.6, fy0, c, fy1, z, z + 0.9, '#4f7d39')); }
                edgeTrees(L, z, (x, y) => x > x0 - 2 && x < x1 + 2 && y > y0 - 2 && y < fy1 + 1, { rows: 1 });
                return { x: cx, y: (y0 + y1) / 2, z: z + h + H(4) };
            },
        };
        return { draw: (key, L, z0, o) => {
            const m = MANOR_KEYS[key]; if (!m) return null;
            ZB = z0 || 0; BARE = !!(o && o.bare);
            const z = ZB + (BARE ? 0 : m.z), w = L.x1 - L.x0, d = L.y1 - L.y0;
            // 手機直拿時街廓很深：房子照正常比例蓋在前段，後段同一塊墊高的地種滿樹
            if (d > w * 1.3 && !BARE) {
                const cut = L.y1 - w * 1.15, Lb = { x0: L.x0, y0: L.y0, x1: L.x1, y1: cut + 0.4 };
                plinth(Lb, z, '#7fb257', false);
                for (let y = Lb.y0 + 2.4; y < Lb.y1 - 1; y += 3.6) for (let x = Lb.x0 + 2.4; x < Lb.x1 - 1.6; x += 3.6) tree(x + (R() - 0.5) * 1.4, y + (R() - 0.5) * 1.4, 2 + R() * 0.8, z, R() < 0.35 ? 'conifer' : undefined);
                L = { x0: L.x0, y0: cut, x1: L.x1, y1: L.y1 };
            }
            const r = M[m.style](L, z); ZB = 0; BARE = false; return r;
        } };
    }

    const U = 3;
    function kindOf2(f) {
        const n = String(f.name || ''), i = String(f.icon || '');
        if (/尖塔|spire/i.test(n) || i === 'star') return 'spire';
        if (/公寓/.test(n)) return 'cluster';
        if (/拳/.test(n)) return 'gym';
        if (/殘塔/.test(n)) return 'ruin';
        if (/塔群/.test(n)) return 'towers';
        if (/loft/i.test(n)) return 'loft';
        if (/食堂|餐|food/i.test(n)) return 'canteen';
        if (/轉運|車站|站$|station/i.test(n) || /train|subway/.test(i)) return 'station';
        if (/醫院|hospital/i.test(n) || /hospital/.test(i)) return 'hospital';
        if (/學|school|university/i.test(n) || /school|graduation/.test(i)) return 'school';
        if (/酒店|旅館|hotel/i.test(n) || /hotel|user-secret/.test(i)) return 'hotel';
        if (/機場|airport/i.test(n) || /plane|helicopter/.test(i)) return 'airport';
        if (/碼頭|港口|dock|port/i.test(n) || /(^|-)ship($|-)/.test(i)) return 'dock';
        if (/老宅|府|宅|estate/i.test(n) || /chess-rook/.test(i)) return 'estate';
        if (/賭|層|casino/i.test(n) || /dice/.test(i)) return 'casino';
        if (/總部|大樓|中心|廳|局|議會|headquarter/i.test(n) || /^building/.test(i)) return 'hall';
        const ZP = win.ZONE_PAINTER || window.ZONE_PAINTER;
        return ZP && ZP.kindOf ? ZP.kindOf(f) : 'hall';
    }

    function paintDistrict(zone, opt) {
        opt = opt || {};
        const ZP = win.ZONE_PAINTER || window.ZONE_PAINTER;
        // 象牙高地：九家本家照方位放（主府佔兩格）；有九家的（奧瑞亞那張）畫成九片莊園，公共地點固定在原本那幾格（不照舊存檔，莊園的地界才對得上）
        const EST_ON = zone.theme === 'D' && (zone.facilities || []).some(f => f.key === 'Lorde_Manor');
        const L = ZP.layout(zone, zone.theme === 'D' ? Object.assign({}, opt, { fixed: MANOR_KEYS }, EST_ON ? { saved: null } : null) : opt);
        const time = GRADE[opt.time] ? opt.time : 'day', tall = !!opt.portrait;
        const id = DIST[zone.theme] ? zone.theme : 'A', T = DIST[id];
        const VW = ZP.VW, VH = ZP.VH, RW = ZP.RW;
        const DK = tall ? 1.9 : 1;
        const cam = makeCam(tall ? 14 : 30, tall ? 50 : 42, 1, 0, 0);
        // 區圖夜裡：底色、屋頂調亮一點（一塊塊看得出來），一樣乾淨、不加光暈
        const NO = (time === 'night' || time === 'predawn') ? { k: GRADE[time].k + 0.14, t: GRADE[time].t - 0.1 } : null;
        const S = makeScene(cam, time, NO), k = Kit(S), g = c => S.g(c);
        const R = rngOf(hashStr(L.seed + '|slant2'));
        const B = Blocks(S, k, R), RD = Roads(S, k, id === 'E' ? { asphalt: '#6f6a61' } : null), MN = Manors(S, k, B, R, cam, tall ? 0.7 : 1);
        const pick = arr => arr[Math.floor(R() * arr.length)];
        const pw = (px, py) => tall ? [py / U, px / U * DK] : [px / U, py / U];
        const pr = (x0, y0, x1, y1) => { const a = pw(x0, y0), b = pw(x1, y1); return { x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]) }; };
        const plan = EST_ON ? pr(EST.x0, EST.y0, EST.x1, L.g.bottom) : pr(0, 0, VW, L.g.bottom);
        // 莊園版：畫幅只框九家＋公共地點那一帶（長方形斜過去，四個角外面會多出一大片同樣的林子）
        const corners = EST_ON ? Object.values(EST.P).flat().map(p => [p[0] + (p[0] > 800 ? 26 : -26), p[1] + (p[1] > 300 ? 34 : -26)]).concat([[0, 0], [VW, 0], [VW, L.g.bottom + 30], [EST.coastX(L.g.bottom), L.g.bottom + 30], EST.at([-440, -480])]).map(p => { const w = pw(p[0], p[1]); return cam.pr(w[0], w[1], 0); }).concat([[1e9, 1e9]]).filter(q => q[0] < 1e8)
            : [[plan.x0, plan.y0], [plan.x1, plan.y0], [plan.x1, plan.y1], [plan.x0, plan.y1]].map(p => cam.pr(p[0], p[1], 0));
        const bx0 = Math.min(...corners.map(p => p[0])), bx1 = Math.max(...corners.map(p => p[0])), by0 = Math.min(...corners.map(p => p[1])), by1 = Math.max(...corners.map(p => p[1]));
        let topY = by0 - 30;
        const tallMark = (x, y, z) => { const q = cam.pr(x, y, z); if (q[1] - 8 < topY) topY = q[1] - 8; };
        const pinsW = [], liveCars = [], liveBoats = [];
        const HK = tall ? 0.7 : 1;

        // ---------- 格子（含框外隔壁的街）：路中心線就是平面的 xs／ys，往外照平均格距延伸 ----------
        const pxs = VW / L.g.nx, pys = L.g.bottom / L.g.ny;
        const gx = i => i < 0 ? i * pxs : i > L.g.nx ? VW + (i - L.g.nx) * pxs : L.g.xs[i];
        const gy = j => j < 0 ? j * pys : j > L.g.ny ? L.g.bottom + (j - L.g.ny) * pys : L.g.ys[j];
        const cells = [];
        const sea = L.T.water === 'sea' || id === 'A';   // A：下緣是海（海邊車站）
        const canalY = L.T.water === 'river' && L.g.ys.length > 2 ? L.g.ys[1] : null;   // C 區：一條橫的大路換成運河，直的路變橋
        const sky = id === 'G';   // 幻冠天城：整區是一塊浮在海上的平台，框外沒有隔壁的街
        for (let i = sky ? 0 : -3; i < L.g.nx + (sky ? 0 : 3); i++) for (let j = sky ? 0 : -3; j < L.g.ny + (sea || sky ? 0 : 3); j++) {
            const c = { x0: gx(i), x1: gx(i + 1), y0: gy(j), y1: gy(j + 1), i, j, inside: i >= 0 && j >= 0 && i < L.g.nx && j < L.g.ny };
            const r = pr(c.x0, c.y0, c.x1, c.y1), q = [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]].map(p => cam.pr(p[0], p[1], 0));
            if (Math.max(...q.map(p => p[0])) < bx0 - 10 || Math.min(...q.map(p => p[0])) > bx1 + 10 || Math.max(...q.map(p => p[1])) < by0 - 120 || Math.min(...q.map(p => p[1])) > by1 + 10) continue;
            cells.push(c);
        }
        // 區塊裡的格子照 layout 的併法（兩格併成一塊的用併好的那塊）
        const inside = L.blocks.map(b => Object.assign({ inside: true }, b));
        const outside = EST_ON ? [] : cells.filter(c => !c.inside);
        const all = inside.concat(outside);
        // 柏油：每一塊從路中心到路中心
        // 天城（G）不是街區：整塊是圓的浮空平台，不鋪格子路（skyPlatform 自己畫）
        if (!sky && !EST_ON) for (const c of all) { const r = pr(c.x0, c.y0, c.x1, c.y1); RD.rect(r.x0, r.y0, r.x1, r.y1); }
        // 路中線、斑馬線：一般街區才有；象牙高地是私人車道、空塔街坊是泥巴路，不畫
        const plain = id === 'D' || id === 'E' || sky;
        const ext = sky ? 0 : 3;
        if (!plain) {
            L.g.ys.slice(1, -1).forEach(y => { if (y === canalY) return; const a = pw(-ext * pxs, y), b = pw(VW + ext * pxs, y); if (tall) RD.dashes('y', a[0], a[1], b[1], true); else RD.dashes('x', a[1], a[0], b[0], true); });
            L.g.xs.slice(1, -1).forEach(x => { const a = pw(x, -ext * pys), b = pw(x, L.g.bottom + (sea || sky ? 0 : 3 * pys)); if (tall) RD.dashes('x', a[1], a[0], b[0], true); else RD.dashes('y', a[0], a[1], b[1], true); });
            for (const x of L.g.xs.slice(1, -1)) for (const y of L.g.ys.slice(1, -1)) { if (y === canalY) continue; const c = pw(x, y), w = RW / U, w2 = tall ? w : w; RD.zebra(c[0] - w2 / 2, c[1] - (tall ? w * DK : w) / 2, w2, tall ? w * DK : w); }
        }
        // 活動層的車：區塊裡的大路
        if (!sky && !EST_ON) {
            L.g.ys.slice(1, -1).forEach(y => { if (y !== canalY) liveCars.push([pw(0, y), pw(VW, y)]); });
            L.g.xs.slice(1, -1).forEach(x => liveCars.push([pw(x, 0), pw(x, L.g.bottom)]));
        }
        let botY = by1;   // 畫到最低的那一點（天城平台的底往下收）

        // ---------- 一格切成幾條街廓（中間巷子），各自面向路 ----------
        const AL = 9;   // 巷寬
        function split(r) {
            const w = r.x1 - r.x0, d = r.y1 - r.y0, out = [];
            const ny = Math.max(1, Math.round((d + AL) / (44 + AL))), nx = Math.max(1, Math.round((w + AL) / (96 + AL)));
            const bw = (w - (nx - 1) * AL) / nx, bd = (d - (ny - 1) * AL) / ny;
            for (let a = 0; a < nx; a++) for (let c = 0; c < ny; c++) out.push({ x0: r.x0 + a * (bw + AL), y0: r.y0 + c * (bd + AL), x1: r.x0 + a * (bw + AL) + bw, y1: r.y0 + c * (bd + AL) + bd });
            // 巷子的中線（放大才看得到）、巷口路燈
            for (let a = 1; a < nx; a++) { const x = r.x0 + a * (bw + AL) - AL / 2; RD.dashes('y', x, r.y0, r.y1, false); }
            for (let c = 1; c < ny; c++) { const y = r.y0 + c * (bd + AL) - AL / 2; RD.dashes('x', y, r.x0, r.x1, false); RD.lamp(r.x0 + 2, y + AL / 2 + 1.5); }
            return out;
        }
        const roadHalf = RW / 2 / U;
        const blockOf = c => { const r = pr(c.x0, c.y0, c.x1, c.y1); return { x0: r.x0 + roadHalf, y0: r.y0 + roadHalf * (tall ? 1 : 1), x1: r.x1 - roadHalf, y1: r.y1 - roadHalf }; };
        function fill(r, inside) {
            if (id === 'D') { DE.lot(r); return; }
            if (id === 'E') {   // 空塔街坊：整塊一片鐵皮屋，窄巷照亂數切；偶爾一棟爛尾樓
                B.acc.side += B.R4(r.x0, r.y0, r.x1, r.y1);
                const i = { x0: r.x0 + 1.5, y0: r.y0 + 1.5, x1: r.x1 - 1.5, y1: r.y1 - 1.5 };
                if (R() < 0.16) { const h = (26 + R() * 22) * HK, cx = i.x0 + (i.x1 - i.x0) * (0.25 + R() * 0.5), cy = (i.y0 + i.y1) / 2, hw = 10, hd = 8; SL.ground(i); SL.field({ x0: i.x0, y0: i.y0, x1: cx - hw - 2, y1: i.y1 }, inside); SL.field({ x0: cx + hw + 2, y0: i.y0, x1: i.x1, y1: i.y1 }, inside); SL.derelict(cx, cy, hw, hd, h); }
                else { SL.ground(i); SL.field(i, inside); }
                return;
            }
            const subs = split(r);
            for (const b of subs) {
                const v = R();
                if (id === 'A') B.offices(b, T, { hmin: 16 * HK, hmax: 46 * HK, towerP: 0.38, parkP: 0.16 });
                else if (id === 'G') {   // 天城：米白宮殿樓、金色屋頂、小圓頂、棕櫚
                    if (v < 0.14) B.park(b, { fountain: true });
                    else { const i = B.base(b, 'plaza'), n = Math.max(1, Math.round((i.x1 - i.x0) / 30)), lw = (i.x1 - i.x0) / n;
                        for (let q = 0; q < n; q++) { const x0 = i.x0 + q * lw + 2, x1 = x0 + lw - 4, y0 = i.y0 + 3, y1 = i.y1 - 3, h = (12 + R() * 16) * HK;
                            at((x0 + x1) / 2, (y0 + y1) / 2, B.midrise(x0, y0, x1, y1, h, T, { wall: pick(['#f6f1e4', '#efe6cf', '#f3ead6']), roof: pick(['#d9c27a', '#c9a24a', '#e9dcc0']) }));
                            if (R() < 0.35) S.obj(cam.depth((x0 + x1) / 2, (y0 + y1) / 2) + 0.05, B.domeShape((x0 + x1) / 2, (y0 + y1) / 2, Math.min(x1 - x0, y1 - y0) * 0.22, 3, { z: h, glass: S.night ? '#e7b84f' : '#d9c27a', base: '#f4efe2', ribs: 10 })); }
                        for (let x = i.x0 + 3; x < i.x1 - 2; x += 9) B.trees.push({ x, y: i.y1 - 1.5, r: 1.6, kind: 'conifer' }); }
                }
                else if (id === 'E') {   // 空塔街坊：鏽色鐵皮屋擠成一片、偶爾一棟爛尾樓、地上是黑泥地
                    const i = B.base(b, 'pave');
                    S.add('mark', `<path d="${S.dpath(k.rect(i.x0, i.y0, i.x1, i.y1, 0.02))}" fill="${g('#7a7266')}"/>`);
                    if (v < 0.12) { const h = (24 + R() * 20) * HK, cx = (i.x0 + i.x1) / 2, cy = (i.y0 + i.y1) / 2, hw = Math.min(14, (i.x1 - i.x0) / 3), hd = Math.min(11, (i.y1 - i.y0) / 3);
                        at(cx, cy, B.midrise(cx - hw, cy - hd, cx + hw, cy + hd, h, T, { wall: '#8f877a', roof: '#5d5a54' }) );
                        S.obj(cam.depth(cx, cy) + 0.04, k.box(cx - hw, cy - hd, cx - hw * 0.2, cy + hd, h, h + 5, '#8f877a') + k.box(cx + hw * 0.3, cy - hd, cx + hw, cy - hd * 0.3, h, h + 2.5, '#8f877a')); }
                    else for (let y = i.y0 + 1.5; y < i.y1 - 4; y += 7.5 + R() * 2) for (let x = i.x0 + 1.5; x < i.x1 - 4; x += 6.5 + R() * 3) {
                        const w2 = 4.5 + R() * 3, d2 = 4 + R() * 3, h = 2.6 + R() * (R() < 0.25 ? 6 : 2.5), wall = pick(['#8a7a6a', '#6f655a', '#9a8470', '#7d6f62', '#8f6f5a']), roof = pick(['#8f5a3a', '#6f7a80', '#a0683f', '#5d6268', '#7a4a3a', '#6f9094']);
                        const x1 = Math.min(i.x1 - 1, x + w2), y1 = Math.min(i.y1 - 1, y + d2);
                        const bf = k.boxF(x, y, x1, y1, 0, h, wall, null);
                        let win2 = ''; if (S.night && S.nr() < 0.35) for (const ff of bf.seen) { if (ff.n[1] <= 0) continue; win2 += S.poly(k.onFace(ff, 0.35, 0.6, 0.35, 0.65), '#f3b860', ' stroke="none"'); }
                        at((x + x1) / 2, (y + y1) / 2, bf.s + win2 + S.poly(k.rect(x - 0.3, y - 0.3, x1 + 0.3, y1 + 0.3, h + 0.05), g(roof)));
                    }
                }
                else if (id === 'B') { if (v < 0.75) B.fun(b, T); else B.apts(b, T, { h: 16 }); }
                else if (id === 'F') { const i = B.base(b, 'concrete'); if (v < 0.5) B.containers(i.x0 + 2, i.y0 + 2, i.x1 - 2, i.y1 - 2, T); else B.obj((i.x0 + i.x1) / 2, (i.y0 + i.y1) / 2, B.warehouse(i.x0 + 2, i.y0 + 3, i.x1 - 2, i.y1 - 3, T)); }
                else if (id === 'C') { if (v < 0.18) B.park(b); else if (v < 0.4) B.courtyard(b, T); else B.homes(b, T); }
                else if (id === 'D') {   // 象牙高地：大宅（游泳池、柏樹）、前緣一道石砌擋土牆；偶爾一塊高爾夫球道或馬場
                    if (v < 0.1) DX.golf(b);
                    else if (v < 0.15) DX.ring(b);
                    else { B.base(b, 'lawn'); const n = Math.max(1, Math.round((b.x1 - b.x0) / 40)), lw = (b.x1 - b.x0) / n; for (let q = 0; q < n; q++) B.villa(b.x0 + lw * (q + 0.5), (b.y0 + b.y1) / 2 - 3, 0, T, R() < 0.45); DX.wall(b); for (let q = 0; q < 3; q++) B.trees.push({ x: b.x0 + 3 + R() * (b.x1 - b.x0 - 6), y: b.y0 + 3, r: 1.8, kind: 'conifer' }); }
                }
                else { if (v < 0.1) B.park(b); else if (v < 0.2) B.apts(b, T); else B.homes(b, T); }
            }
            for (const b of subs) { RD.lamp(b.x0 - 1.6, b.y1 + 1.6); if (R() < 0.6) RD.lamp(b.x1 + 1.6, (b.y0 + b.y1) / 2); }
        }

        // ---------- 各種設施的長相（整格一個；跟全城同一套積木） ----------
        const at = (x, y, v, dz) => B.obj(x, y, v, dz);
        const lawnR = (x0, y0, x1, y1) => { B.acc.lawn += B.R4(x0, y0, x1, y1); };
        const winBox = (x0, y0, x1, y1, z0, z1, wall, roof, glass) => { const bf = k.boxF(x0, y0, x1, y1, z0, z1, wall, roof); return bf.s + k.windows(bf.seen, z0, z1, { floor: 3.4, first: 1.4, col: 3, ww: 1.5, rng: rngOf((R() * 1e9) | 0), glass: glass || pick(T.glass) }); };
        const flatOn = (x0, y0, x1, y1, z, c) => S.poly(k.rect(x0, y0, x1, y1, z), c, ' stroke="none"');
        const DX = {   // 象牙高地（D）專用的幾樣
            wall(b) {   // 街廓前緣一道米白石牆（看起來像一層層的坡）
                const bf = k.boxF(b.x0, b.y1 - 1.2, b.x1, b.y1, -0.2, 1.6, '#e2d6bc', '#efe7d4');
                S.obj(cam.depth((b.x0 + b.x1) / 2, b.y1) + 0.5, bf.s);
            },
            golf(b) {   // 一塊球道：深淺兩種綠、沙坑、果嶺旗、小池
                const i = B.base(b, 'lawn'), cx = (i.x0 + i.x1) / 2, cy = (i.y0 + i.y1) / 2, w = i.x1 - i.x0, d = i.y1 - i.y0;
                const blob = (x, y, rx, ry, c, lyr) => { const pts = []; for (let q = 0; q < 18; q++) { const t = q / 18 * Math.PI * 2; pts.push([x + Math.cos(t) * rx * (0.86 + 0.14 * Math.sin(t * 3)), y + Math.sin(t) * ry * (0.86 + 0.14 * Math.cos(t * 2)), 0.05]); } S.add(lyr || 'lot', `<path d="${S.dpath(pts)}" fill="${c}"/>`); };
                blob(cx, cy, w * 0.44, d * 0.36, g('#a6d470')); blob(cx + w * 0.32, cy - d * 0.1, w * 0.08, d * 0.14, g('#c3e58a'));
                blob(cx - w * 0.1, cy + d * 0.12, w * 0.05, d * 0.07, g('#ece0b4'), 'mark'); blob(cx + w * 0.15, cy - d * 0.16, w * 0.04, d * 0.06, g('#ece0b4'), 'mark');
                blob(cx - w * 0.3, cy - d * 0.05, w * 0.07, d * 0.1, S.night ? '#1d4f7a' : g('#4fa3c9'), 'mark');
                const fx = cx + w * 0.32, fy = cy - d * 0.1, a = cam.pr(fx, fy, 0), t = cam.pr(fx, fy, 4.5);
                S.obj(cam.depth(fx, fy), `<path d="M${f1(a[0])},${f1(a[1])}L${f1(t[0])},${f1(t[1])}" stroke="${g('#f4f4ef')}" stroke-width=".35"/><path d="M${f1(t[0])},${f1(t[1])}l2,.6l-2,.9Z" fill="#e0453a"/>`);
                for (let q = 0; q < 8; q++) B.trees.push({ x: i.x0 + 3 + q * (w - 6) / 7, y: i.y0 + 2.5, r: 1.9, kind: 'conifer' });
            },
            ring(b) {   // 馬場：沙色橢圓跑道、白圍欄、一棟馬廄
                const i = B.base(b, 'lawn'), cx = (i.x0 + i.x1) / 2, cy = (i.y0 + i.y1) / 2 + 3, rx = (i.x1 - i.x0) * 0.34, ry = (i.y1 - i.y0) * 0.3;
                const pts = []; for (let q = 0; q < 28; q++) { const t = q / 28 * Math.PI * 2; pts.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry, 0.05]); }
                S.add('lot', `<path d="${S.dpath(pts)}" fill="${g('#d9c49a')}" stroke="${g('#f6f4ee')}" stroke-width="${f1(0.5 * cam.s)}"/>`);
                B.obj(i.x0 + 8, i.y0 + 4, k.house(i.x0 + 2, i.y0 + 1, i.x0 + 16, i.y0 + 7, { wall: '#efe4cf', roof: '#8a5a3a', kind: 'gable', door: 'S', rng: R }));
            },
        };
        // 象牙高地（D）的一塊街廓：照參考圖是一座座獨立大宅，不是一排排小房子。
        //   一塊切成一兩塊地；每塊地墊高一層（米白石砌擋土牆），四周樹籬、從路口一條長車道彎進主屋前的迴車圈，
        //   主屋兩層加一翼、旁邊泳池，後面和兩側一大片樹林、車道兩邊一排柏樹
        const DE = {
            lot(r) {
                const w = r.x1 - r.x0, n = Math.max(1, Math.round(w / 120)), gw = 4, lw = (w - (n - 1) * gw) / n;
                S.add('lot', `<path d="${B.R4(r.x0, r.y0, r.x1, r.y1)}" fill="${g(PAL.sidewalk)}"/>`);   // 人行道自己先畫（B.acc 最後才收，會蓋掉墊高的草地）
                for (let q = 0; q < n; q++) DE.estate({ x0: r.x0 + q * (lw + gw) + 1.4, x1: r.x0 + q * (lw + gw) + lw - 1.4, y0: r.y0 + 1.4, y1: r.y1 - 1.4 }, 2.6);
            },
            estate(L0, z) {
                const w = L0.x1 - L0.x0, d = L0.y1 - L0.y0, stone = '#e2d6bc';
                // 高台：頂面草地、看得到的擋土牆面＋一道石縫
                let base = S.poly(k.rect(L0.x0, L0.y0, L0.x1, L0.y1, z), g('#7fb257'));
                for (const f of k.FACES(L0.x0, L0.y0, L0.x1, L0.y1, 0, z)) if (cam.vis(f.n)) base += S.poly(f.p, S.shade(stone, f.n));
                S.add('lot', base);
                S.add('lot', `<path d="M${S.P(L0.x0, L0.y1, z * 0.5)}L${S.P(L0.x1, L0.y1, z * 0.5)}" stroke="${g('#b9ab8d')}" stroke-width="${f1(0.18 * cam.s)}"/>`, 'n');
                // 主屋（兩層、四坡頂）＋一翼：放在地的後半
                const vw = Math.min(w * 0.5, 40), vd = Math.min(d * 0.36, 22), side = R() < 0.5 ? -1 : 1;
                const vx0 = L0.x0 + (w - vw) * (side < 0 ? 0.62 : 0.3), vy0 = L0.y0 + d * 0.16, vx1 = vx0 + vw, vy1 = vy0 + vd;
                const wall = pick(['#f6f0e2', '#f3ecdc', '#efe6d2', '#f8f4ea']), roof = pick(T.roofs);
                at((vx0 + vx1) / 2, (vy0 + vy1) / 2, k.house(vx0, vy0, vx1, vy1, { wall, roof, stories: 3, kind: 'hip', door: 'S', chimney: true, rng: R, z, rh: 4.4 }));
                const wx0 = side > 0 ? vx1 - 1 : vx0 - vw * 0.42 + 1, wx1 = wx0 + vw * 0.42, wy0 = vy0 + vd * 0.3, wy1 = vy1 + 3;
                at((wx0 + wx1) / 2, (wy0 + wy1) / 2, k.house(wx0, wy0, wx1, wy1, { wall, roof, stories: 2, kind: 'hip', door: 'S', rng: R, z }));
                // 泳池＋池畔
                const px0 = side > 0 ? vx0 - 2 : vx1 - 12, px1 = px0 + 13, py0 = vy1 + 5, py1 = py0 + 5.5;
                if (px0 > L0.x0 + 2 && px1 < L0.x1 - 2 && py1 < L0.y1 - 6) S.add('lot', S.poly(k.rect(px0 - 1.5, py0 - 1.5, px1 + 1.5, py1 + 1.5, z + 0.04), g('#f1ece0')) + S.poly(k.rect(px0, py0, px1, py1, z + 0.06), S.night ? '#3d8fd0' : g('#5fc0e8'), ' stroke="none"'));
                // 長車道：路口 → 彎進主屋前 → 迴車圈
                const gx = L0.x0 + w * (side > 0 ? 0.82 : 0.18), dx = (vx0 + vx1) / 2, dy = vy1 + 3.5;
                const drive = smooth([[gx, L0.y1 + 0.8], [gx, L0.y1 - d * 0.22], [(gx + dx) / 2, (L0.y1 - d * 0.22 + dy) / 2 + 2], [dx, dy + 4]], false, 6);
                const dl = offsetLine(drive, 1.7, false), dr = offsetLine(drive, -1.7, false);
                const lp = (r2) => { const p2 = []; for (let q = 0; q < 20; q++) { const t = q / 20 * Math.PI * 2; p2.push([dx + Math.cos(t) * r2, dy + 2 + Math.sin(t) * r2 * 0.7, z + 0.05]); } return p2; };
                S.add('lot', S.poly(dl.concat(dr.slice().reverse()).map(p => [p[0], p[1], z + 0.05]), g('#e9e1cf'), ' stroke="none"') + S.poly(lp(5), g('#e9e1cf'), ' stroke="none"') + S.poly(lp(2), g('#7fb257'), ' stroke="none"'));
                // 門柱＋樹籬（前緣留車道口）
                const hedge = '#4f7d39', hz = z + 1.3;
                let hg = k.box(gx - 3.4, L0.y1 - 1.6, gx - 2.2, L0.y1 - 0.4, z, z + 2.4, stone) + k.box(gx + 2.2, L0.y1 - 1.6, gx + 3.4, L0.y1 - 0.4, z, z + 2.4, stone);
                if (gx - 3.6 > L0.x0 + 0.5) hg += k.box(L0.x0 + 0.4, L0.y1 - 1.4, gx - 3.6, L0.y1 - 0.4, z, hz, hedge);
                if (gx + 3.6 < L0.x1 - 0.5) hg += k.box(gx + 3.6, L0.y1 - 1.4, L0.x1 - 0.4, L0.y1 - 0.4, z, hz, hedge);
                at((L0.x0 + L0.x1) / 2, L0.y1 - 1, hg);
                at(L0.x0 + 0.9, (L0.y0 + L0.y1) / 2, k.box(L0.x0 + 0.4, L0.y0 + 0.4, L0.x0 + 1.4, L0.y1 - 1.6, z, hz, hedge));
                at(L0.x1 - 0.9, (L0.y0 + L0.y1) / 2, k.box(L0.x1 - 1.4, L0.y0 + 0.4, L0.x1 - 0.4, L0.y1 - 1.6, z, hz, hedge));
                // 樹：後面一整排、兩側一條、前院幾棵大的；車道兩邊柏樹
                const busy = (x, y) => (x > vx0 - 2 && x < vx1 + 2 && y > vy0 - 2 && y < vy1 + 4) || (x > wx0 - 2 && x < wx1 + 2 && y > wy0 - 2 && y < wy1 + 2) || (x > px0 - 3 && x < px1 + 3 && y > py0 - 3 && y < py1 + 3) || Math.hypot(x - dx, y - dy - 2) < 7;
                const tr = (x, y, r2, kind) => { if (x > L0.x0 + 1.5 && x < L0.x1 - 1.5 && y > L0.y0 + 1.5 && y < L0.y1 - 2.5 && !busy(x, y)) B.trees.push({ x, y, r: r2, z, kind }); };
                for (let x = L0.x0 + 3; x < L0.x1 - 2; x += 3.2 + R() * 1.2) { tr(x, L0.y0 + 3 + R() * 1.5, 2.8 + R() * 0.9); tr(x + 1.6, L0.y0 + 7.5 + R() * 2, 2.6 + R() * 0.8); if (R() < 0.5) tr(x + 0.8, L0.y0 + 11.5 + R() * 2, 2.4 + R() * 0.7); }
                for (let y = L0.y0 + 8; y < L0.y1 - 6; y += 3.6 + R() * 1.4) { tr(L0.x0 + 3.2 + R(), y, 2.6 + R() * 0.6); tr(L0.x0 + 7.4 + R(), y + 1.8, 2.3 + R() * 0.6); tr(L0.x1 - 3.2 - R(), y, 2.6 + R() * 0.6); tr(L0.x1 - 7.4 - R(), y + 1.8, 2.3 + R() * 0.6); }
                for (let q = 0; q < 6; q++) tr(L0.x0 + w * (0.1 + R() * 0.8), L0.y1 - d * (0.1 + R() * 0.3), 2.8 + R());
                for (const p of alongPts(drive, 4.2, 2)) { tr(p.x - p.dy * 3, p.y + p.dx * 3, 1.3, 'conifer'); tr(p.x + p.dy * 3, p.y - p.dx * 3, 1.3, 'conifer'); }
            },
        };
        // 空塔街坊（E）：照參考圖是一片擠在一起的鐵皮屋——鏽色、褐、青綠的浪板屋頂（斜一邊）、補丁牆、窄巷、黑泥地；夜裡零星幾扇暖燈
        const SL = {
            roofs: ['#8f5a3a', '#a0683f', '#7a4a3a', '#6f9094', '#5f8a86', '#9a6a4a', '#6d4a34', '#8a5f45', '#57787a'],
            walls: ['#6f655a', '#7d6f62', '#5d554c', '#8a7a6a', '#6a5d52', '#77695c', '#5f6466'],
            patches: ['#4f6f74', '#8f5a3a', '#9a8f7a', '#5d6268', '#7f8a6a'],
            ground(i) {
                S.add('mark', `<path d="${S.dpath(k.rect(i.x0, i.y0, i.x1, i.y1, 0.02))}" fill="${g('#4f4a42')}"/>`);
                for (let q = 0; q < 2; q++) { const x = i.x0 + (i.x1 - i.x0) * R(), y = i.y0 + (i.y1 - i.y0) * R(), c = cam.pr(x, y, 0.03); S.add('mark', `<ellipse cx="${f1(c[0])}" cy="${f1(c[1])}" rx="${f1((2 + R() * 3) * cam.s)}" ry="${f1((1 + R()) * cam.s * cam.sP)}" fill="${S.night ? '#22324a' : g('#5d6870')}"/>`); }
            },
            field(i, rich) {
                let y = i.y0 + 0.6;
                while (y < i.y1 - 2.5) {
                    const rowD = 4.6 + R() * 2.8;
                    let x = i.x0 + 0.5 + R();
                    while (x < i.x1 - 2.5) {
                        if (R() < 0.05) { x += 1.5 + R() * 2; continue; }
                        const w2 = 3.4 + R() * 3.4, x1 = Math.min(i.x1 - 0.5, x + w2), y0 = y + R() * 0.7, y1 = Math.min(i.y1 - 0.5, y0 + Math.min(rowD - 0.3, 3 + R() * 2.6));
                        if (x1 - x > 1.8 && y1 - y0 > 1.8) SL.shack(x, y0, x1, y1, 1.9 + R() * 2.3, rich);
                        x = x1 + 0.25 + (R() < 0.12 ? 1.4 : 0);
                    }
                    y += rowD + (R() < 0.28 ? 2 : 0.5);   // 偶爾一條窄巷
                }
            },
            shack(x0, y0, x1, y1, h, rich) {
                const wall = pick(SL.walls), roof = pick(SL.roofs), tilt = 0.4 + R() * 0.7;
                const bf = k.boxF(x0, y0, x1, y1, 0, h, wall, null);
                let s2 = bf.s, nn = '';
                if (rich) for (const f of bf.seen) if (R() < 0.4) { const a = 0.1 + R() * 0.4, b2 = 0.1 + R() * 0.4; s2 += S.poly(k.onFace(f, a, a + 0.25 + R() * 0.25, b2, b2 + 0.3), g(pick(SL.patches)), ' stroke="none"'); }
                // 斜一邊的鐵皮屋頂（後高前低），兩側補三角
                s2 += S.poly([[x0 - 0.3, y0 - 0.3, h + tilt], [x1 + 0.3, y0 - 0.3, h + tilt], [x1 + 0.3, y1 + 0.3, h], [x0 - 0.3, y1 + 0.3, h]], g(roof));
                if (rich) for (const sx of [x0, x1]) if (cam.vis([sx === x0 ? -1 : 1, 0, 0])) s2 += S.poly([[sx, y0, h], [sx, y0, h + tilt], [sx, y1, h]], S.shade(wall, [sx === x0 ? -1 : 1, 0, 0]));
                if (rich) { let cr = ''; for (let xx = x0 + 0.5; xx < x1; xx += 0.9) cr += `M${S.P(xx, y0, h + tilt)}L${S.P(xx, y1, h)}`; nn += `<path d="${cr}" stroke="${g(mul(roof, 0.72))}" stroke-width="${f1(0.1 * cam.s)}" fill="none"/>`; }
                // 二樓加蓋
                if (rich && R() < 0.16) { const ux0 = x0 + (x1 - x0) * 0.2, ux1 = x1 - (x1 - x0) * 0.15, uy0 = y0 + 0.4, uy1 = y0 + (y1 - y0) * 0.6, uz = h + tilt; s2 += k.boxF(ux0, uy0, ux1, uy1, uz, uz + 2, pick(SL.walls), g(pick(SL.roofs))).s; }
                if (S.night && S.nr() < 0.22) for (const f of bf.seen) { if (f.n[1] <= 0) continue; s2 += S.poly(k.onFace(f, 0.35, 0.55, 0.35, 0.65), '#f3b860', ' stroke="none"'); }
                at((x0 + x1) / 2, (y0 + y1) / 2, { f: s2, n: s2 + nn });
            },
            derelict(cx, cy, hw, hd, h) {   // 爛尾樓：灰水泥、窗洞一格格、頂上斷一截、外面一圈鷹架
                const v = B.midrise(cx - hw, cy - hd, cx + hw, cy + hd, h, T, { wall: '#8f877a', roof: '#5d5a54' });
                const jag = k.box(cx - hw, cy - hd, cx - hw * 0.2, cy + hd, h, h + 5, '#8f877a') + k.box(cx + hw * 0.3, cy - hd, cx + hw, cy - hd * 0.3, h, h + 2.5, '#8f877a');
                let sc = ''; for (let z2 = 3; z2 < h; z2 += 3.4) sc += `M${S.P(cx - hw - 0.8, cy + hd + 0.8, z2)}L${S.P(cx + hw + 0.8, cy + hd + 0.8, z2)}`;
                for (let x = cx - hw - 0.8; x <= cx + hw + 0.9; x += 4) sc += `M${S.P(x, cy + hd + 0.8, 0)}L${S.P(x, cy + hd + 0.8, h * 0.7)}`;
                const scaf = `<path d="${sc}" stroke="${g('#6d6a66')}" stroke-width="${f1(0.15 * cam.s)}" fill="none"/>`;
                at(cx, cy, { f: v.f + jag, n: v.n + jag + scaf }); tallMark(cx, cy, h + 6);
            },
            pit(o) {   // 環形坑（中樞）：一圈圈往下的台階坑、中間一座圓機器、放射的鋼樑；夜裡坑邊一圈橘燈
                const { cx, cy, m, i } = o, R0 = m * 0.4, lv = 5, dz = 1.5;
                SL.ground(i);
                const ring = (r2, z2) => Array.from({ length: 44 }, (_, q) => { const t = q / 44 * Math.PI * 2; return [cx + Math.cos(t) * r2, cy + Math.sin(t) * r2, z2]; });
                const rr = q => R0 * (1 - q * 0.16), zz = q => -q * dz;
                let s2 = S.poly(ring(rr(lv), zz(lv)), g('#3f3b36'));
                for (let q = lv - 1; q >= 0; q--) {
                    // 下一階的內牆（只看得到遠的那半圈）＋這一階的環面
                    const r1 = rr(q + 1), z0 = zz(q + 1), z1 = zz(q);
                    for (let a = 0; a < 44; a++) { const t0 = a / 44 * Math.PI * 2, t1 = (a + 1) / 44 * Math.PI * 2, n = [-Math.cos(t0 + Math.PI / 44), -Math.sin(t0 + Math.PI / 44), 0]; if (!cam.vis(n)) continue; s2 += S.poly([[cx + Math.cos(t0) * r1, cy + Math.sin(t0) * r1, z0], [cx + Math.cos(t1) * r1, cy + Math.sin(t1) * r1, z0], [cx + Math.cos(t1) * r1, cy + Math.sin(t1) * r1, z1], [cx + Math.cos(t0) * r1, cy + Math.sin(t0) * r1, z1]], S.shade('#6d665c', n)); }
                    s2 += `<path d="${S.dpath(ring(rr(q), z1))}${S.dpath(ring(r1, z1))}" fill="${g(q % 2 ? '#7a5a44' : '#8c8478')}" fill-rule="evenodd"/>`;
                }
                let beams = ''; for (let q = 0; q < 12; q++) { const t = q / 12 * Math.PI * 2; beams += `M${S.P(cx + Math.cos(t) * R0 * 0.2, cy + Math.sin(t) * R0 * 0.2, zz(lv) + 2.5)}L${S.P(cx + Math.cos(t) * rr(2), cy + Math.sin(t) * rr(2), zz(2) + 0.2)}`; }
                s2 += `<path d="${beams}" stroke="${g('#4a4640')}" stroke-width="${f1(0.6 * cam.s)}" fill="none"/>` + B.cylTank(cx, cy, R0 * 0.2, zz(lv), zz(lv) + 3) + B.cylTank(cx, cy, R0 * 0.1, zz(lv) + 3, zz(lv) + 5.5);
                if (S.night) { let dots = ''; for (let q = 0; q < 20; q++) { const t = q / 20 * Math.PI * 2, c = cam.pr(cx + Math.cos(t) * R0, cy + Math.sin(t) * R0, 0.4); dots += `M${f1(c[0] - 0.5)},${f1(c[1])}a.5,.5 0 1,0 1,0a.5,.5 0 1,0 -1,0`; } s2 += `<path d="${dots}" fill="#ffb45a"/>`; }
                S.add('mark', s2);   // mark 層：蓋在 landmark 鋪的地面上
                // 坑邊四角擠著鐵皮屋
                for (const [x0, y0, x1, y1] of [[i.x0, i.y0, cx - R0 - 1, cy], [cx + R0 + 1, i.y0, i.x1, cy], [i.x0, cy + R0 * 0.2, cx - R0 * 0.85, i.y1], [cx + R0 * 0.85, cy + R0 * 0.2, i.x1, i.y1]]) if (x1 - x0 > 4 && y1 - y0 > 4) SL.field({ x0, y0, x1, y1 }, true);
                o.pin(2);
            },
        };
        const LM = {
            hospital(o) {   // 白色兩翼＋屋頂紅十字＋前院直升機坪（D 的守望塔：米白高塔＋兩翼）
                if (id === 'D') {
                    const { cx, cy, w, d, m, i } = o;
                    const v = B.tower(cx, cy - d * 0.08, m * 0.3, m * 0.28, 96 * HK, { glass: '#7fa9cf', frame: '#f3ecdc', tiers: [[1, 0.76], [0.82, 0.24]], crown: 'crown', hi: '#d8c49a', podiumC: '#f6f2ea' });
                    at(cx, cy - d * 0.08, v); tallMark(cx, cy, v.top + 12);
                    at(cx - w * 0.3, cy + d * 0.12, B.midrise(i.x0 + 3, cy - d * 0.02, cx - m * 0.2, cy + d * 0.26, 10, T, { wall: '#f3ecdc', roof: '#b8643f' }));
                    at(cx + w * 0.3, cy + d * 0.12, B.midrise(cx + m * 0.2, cy - d * 0.02, i.x1 - 3, cy + d * 0.26, 10, T, { wall: '#f3ecdc', roof: '#b8643f' }));
                    o.pin(60 * HK); B.trees.push(...o.ring.filter((_, j) => j % 2).map(t => Object.assign(t, { kind: 'conifer' })));
                    return;
                }
                const { i } = o, x0 = i.x0 + 4, x1 = i.x1 - 4, y0 = i.y0 + 4, y1 = i.y1 - 4, ym = y0 + (y1 - y0) * 0.46, H = 20 * HK;
                at((x0 + x1) / 2, (y0 + ym) / 2, B.midrise(x0, y0, x1, ym, H, T, { wall: '#f6f7f8', roof: '#dfe4e8' }));
                at(x0 + (x1 - x0) * 0.18, (ym + y1) / 2, B.midrise(x0, ym, x0 + (x1 - x0) * 0.36, y1, H * 0.55, T, { wall: '#eef2f5', roof: '#d5dce2' }));
                const rx = x0 + (x1 - x0) * 0.62, ry = (y0 + ym) / 2;
                S.obj(cam.depth((x0 + x1) / 2, (y0 + ym) / 2) + 0.02, flatOn(rx - 4.5, ry - 1.3, rx + 4.5, ry + 1.3, H + 0.15, g('#e0453a')) + flatOn(rx - 1.3, ry - 4.5, rx + 1.3, ry + 4.5, H + 0.15, g('#e0453a')));
                const hx = x0 + (x1 - x0) * 0.7, hy = ym + (y1 - ym) * 0.55, hr = Math.min(9, (y1 - ym) * 0.38), q = cam.pr(hx, hy, 0);
                lawnR(x0 + (x1 - x0) * 0.4, ym + 2, x1, y1);
                S.add('lot', `<ellipse cx="${f1(q[0])}" cy="${f1(q[1])}" rx="${f1(hr * cam.s)}" ry="${f1(hr * cam.s * cam.sP)}" fill="${g('#9aa0a6')}" stroke="${g('#f2f2ee')}" stroke-width="${f1(0.5 * cam.s)}"/>`);
                S.add('mark', `<path d="${S.dpath([[hx - 2.6, hy - 3, 0], [hx - 1.6, hy - 3, 0], [hx - 1.6, hy + 3, 0], [hx - 2.6, hy + 3, 0]]) + S.dpath([[hx + 1.6, hy - 3, 0], [hx + 2.6, hy - 3, 0], [hx + 2.6, hy + 3, 0], [hx + 1.6, hy + 3, 0]]) + S.dpath([[hx - 1.6, hy - 0.5, 0], [hx + 1.6, hy - 0.5, 0], [hx + 1.6, hy + 0.5, 0], [hx - 1.6, hy + 0.5, 0]])}" fill="${g('#f2f2ee')}"/>`, 'n');
                o.pin(H); B.trees.push(...o.ring.filter((_, j) => j % 2));
            },
            school(o) {   // ㄇ字三層校舍圍中庭＋前面操場（跑道）
                const { i } = o, x0 = i.x0 + 3, x1 = i.x1 - 3, y0 = i.y0 + 3, y1 = i.y1 - 3, yb = y0 + (y1 - y0) * 0.5, D2 = 9, H = 11 * HK, wall = '#f1e6d2', roof = '#c46a4a';
                at((x0 + x1) / 2, y0 + D2 / 2, B.midrise(x0, y0, x1, y0 + D2, H, T, { wall, roof }));
                const dM = cam.depth((x0 + x1) / 2, y0 + D2 / 2) + 0.02, wing = (wx, v) => { const wy = (y0 + yb) / 2 + 3; at(wx, wy, v, Math.max(0, dM - cam.depth(wx, wy))); };   // 兩翼在主樓前面：左翼的中心偏左，照中心排會被主樓蓋掉
                wing(x0 + D2 / 2, B.midrise(x0, y0 + D2, x0 + D2, yb, H, T, { wall, roof }));
                wing(x1 - D2 / 2, B.midrise(x1 - D2, y0 + D2, x1, yb, H, T, { wall, roof }));
                lawnR(x0 + D2 + 1, y0 + D2 + 1, x1 - D2 - 1, yb);
                const tx0 = x0 + 2, tx1 = x1 - 2, ty0 = yb + 3, ty1 = y1 - 1, tcx = (tx0 + tx1) / 2, tcy = (ty0 + ty1) / 2;
                S.add('lot', `<path d="${S.dpath(k.rect(tx0, ty0, tx1, ty1, 0))}" fill="${g('#c4664a')}"/><path d="${S.dpath(k.rect(tx0 + 3, ty0 + 3, tx1 - 3, ty1 - 3, 0))}" fill="${g('#7fb556')}"/>`);
                S.add('mark', `<path d="${S.dpath(k.rect(tx0 + 1.4, ty0 + 1.4, tx1 - 1.4, ty1 - 1.4, 0))}" fill="none" stroke="${g('#f4efe6')}" stroke-width="${f1(0.3 * cam.s)}"/><path d="M${S.P(tcx, ty0 + 3, 0)}L${S.P(tcx, ty1 - 3, 0)}" stroke="${g('#f4efe6')}" stroke-width="${f1(0.3 * cam.s)}"/>`, 'n');
                o.pin(H);
            },
            hotel(o) {   // 細長的旅館塔＋前面泳池
                const { cx, cy, w, d, m, i } = o;
                const v = B.tower(cx - w * 0.12, cy - d * 0.12, m * 0.34, m * 0.24, 62 * HK, { glass: '#7f9fc0', frame: '#efe7da', tiers: [[1, 0.82], [0.86, 0.18]], crown: 'flat', podiumC: T.podium || '#e8dfcf' });
                at(cx - w * 0.12, cy - d * 0.12, v); tallMark(cx, cy, v.top + 6);
                const px0 = cx + w * 0.08, py0 = cy + d * 0.14, px1 = i.x1 - 5, py1 = i.y1 - 5;
                S.add('lot', `<path d="${S.dpath(k.rect(px0 - 1.2, py0 - 1.2, px1 + 1.2, py1 + 1.2, 0))}" fill="${g('#f1ece2')}"/><path d="${S.dpath(k.rect(px0, py0, px1, py1, 0))}" fill="${S.night ? '#2f7fbf' : g('#5fc0e8')}"/>`);
                o.pin(40 * HK); B.trees.push(...o.ring.filter((_, j) => j % 2));
            },
            airport(o) {   // 跑道＋航廈（弧頂長條）＋塔台＋停機坪上一架飛機
                const { i } = o, x0 = i.x0 + 2, x1 = i.x1 - 2, y0 = i.y0 + 2, y1 = i.y1 - 2, rw0 = y1 - (y1 - y0) * 0.34, rw1 = y1 - 3;
                S.add('lot', `<path d="${S.dpath(k.rect(x0, rw0, x1, rw1, 0))}" fill="${g('#8e9298')}"/>`);
                let dsh = ''; for (let x = x0 + 4; x < x1 - 6; x += 9) dsh += S.dpath(k.rect(x, (rw0 + rw1) / 2 - 0.4, x + 5, (rw0 + rw1) / 2 + 0.4, 0));
                S.add('mark', `<path d="${dsh}" fill="${g('#f4f4ef')}"/>`);
                const tx0 = x0 + 4, tx1 = x1 - 14, ty0 = y0 + 3, ty1 = y0 + (y1 - y0) * 0.36;
                const bf = k.boxF(tx0, ty0, tx1, ty1, 0, 7, '#eef1f4', null);
                let lob = ''; for (const ff of bf.seen) lob += S.poly(k.onFace(ff, 0.03, 0.97, 0.12, 0.85), S.night ? '#f3d9a0' : g('#a9cfe6'), ' stroke="none"');
                at((tx0 + tx1) / 2, (ty0 + ty1) / 2, bf.s + lob + k.roof(tx0, ty0, tx1, ty1, 7, 4, 0.8, 'x', 'gable', '#cfd8e0', '#eef1f4'));
                const cx2 = x1 - 6, cy2 = y0 + 8;
                at(cx2, cy2, k.box(cx2 - 1.4, cy2 - 1.4, cx2 + 1.4, cy2 + 1.4, 0, 20, '#e6e2d8') + k.box(cx2 - 2.6, cy2 - 2.6, cx2 + 2.6, cy2 + 2.6, 20, 23.5, S.night ? '#f3d9a0' : '#6f9ac4') + k.box(cx2 - 2.2, cy2 - 2.2, cx2 + 2.2, cy2 + 2.2, 23.5, 24.4, '#d8d4ca'));
                const ax = (x0 + x1) / 2, ay = (ty1 + rw0) / 2, pl = [[ax - 7, ay, 0.6], [ax + 7, ay, 0.6]], wg = [[ax - 1, ay - 7, 0.6], [ax + 1.5, ay - 7, 0.6], [ax + 1.5, ay + 7, 0.6], [ax - 1, ay + 7, 0.6]];
                S.obj(cam.depth(ax, ay), `<path d="M${S.P(...pl[0])}L${S.P(...pl[1])}" stroke="${g('#f6f6f2')}" stroke-width="${f1(1.8 * cam.s)}" stroke-linecap="round"/>` + S.poly(wg, g('#f6f6f2')) + S.poly([[ax - 6.5, ay - 2.5, 0.6], [ax - 5, ay - 2.5, 0.6], [ax - 5, ay + 2.5, 0.6], [ax - 6.5, ay + 2.5, 0.6]], g('#e8e8e2')));
                o.pin(10);
            },
            dock(o) {   // D：遊艇會館＋小港池；F：吊車＋貨櫃
                const { i, cx, cy } = o;
                if (id === 'D') {
                    const bx0 = i.x0 + 4, bx1 = i.x0 + (i.x1 - i.x0) * 0.5, by0 = i.y0 + 4, by1 = i.y0 + (i.y1 - i.y0) * 0.42;
                    at((bx0 + bx1) / 2, (by0 + by1) / 2, k.house(bx0, by0, bx1, by1, { wall: '#fbf8f1', roof: '#2f5f8f', stories: 2, kind: 'hip', door: 'S', rng: R }));
                    const px0 = i.x0 + 3, px1 = i.x1 - 3, py0 = (by1 + i.y1) / 2 - 8, py1 = i.y1 - 3;
                    S.add('lot', `<path d="${S.dpath(k.rect(px0 - 1.4, py0 - 1.4, px1 + 1.4, py1 + 1.4, 0))}" fill="${g('#d8d2c4')}"/><path d="${S.dpath(k.rect(px0, py0, px1, py1, -0.4))}" fill="${S.night ? '#1d4f7a' : g('#3d93c6')}"/>`);
                    for (let x = px0 + 3; x < px1 - 4; x += 8) { S.add('lot', `<path d="${S.dpath(k.rect(x, py0, x + 0.9, py0 + (py1 - py0) * 0.6, 0.1))}" fill="${g('#efe9dc')}"/>`); const q = cam.pr(x + 4, py0 + (py1 - py0) * 0.35, 0.2); S.add('lot', `<ellipse cx="${f1(q[0])}" cy="${f1(q[1])}" rx="${f1(1.2 * cam.s)}" ry="${f1(2.4 * cam.s * cam.sP)}" fill="${g('#fbfbf7')}" stroke="${g('#8b95a0')}" stroke-width="${f1(0.12 * cam.s)}"/>`); }
                    o.pin(9);
                } else {
                    B.containers(i.x0 + 3, i.y0 + 3, i.x1 - 3, cy - 2, T);
                    B.crane(i.x0 + (i.x1 - i.x0) * 0.3, cy + 8, [0, 1]); B.crane(i.x0 + (i.x1 - i.x0) * 0.7, cy + 8, [0, 1]);
                    o.pin(20);
                }
            },
            loft(o) {   // 港邊紅磚倉庫改的 Loft：大窗、屋頂一排天窗
                const { i } = o, x0 = i.x0 + 4, x1 = i.x1 - 4, y0 = i.y0 + 6, y1 = i.y1 - 6;
                at((x0 + x1) / 2, (y0 + y1) / 2, B.midrise(x0, y0, x1, y1, 14 * HK, T, { wall: '#b0613f', roof: '#7a6b5f', glass: ['#3f5f78'] }));
                o.pin(14 * HK); B.trees.push(...o.ring.filter((_, j) => j % 3 === 0));
            },
            canteen(o) {   // 港邊食堂：一層長屋、紅白遮雨棚、戶外桌
                const { i, cy } = o, x0 = i.x0 + 5, x1 = i.x1 - 5, y0 = i.y0 + 5, y1 = cy + 4;
                at((x0 + x1) / 2, (y0 + y1) / 2, B.midrise(x0, y0, x1, y1, 6, T, { wall: '#f2e6d2', roof: '#9c4a3a', sign: true }));
                const awn = S.poly([[x0 + 0.5, y1, 4.6], [x1 - 0.5, y1, 4.6], [x1 - 0.5, y1 + 3, 3.2], [x0 + 0.5, y1 + 3, 3.2]], g('#d9503f'));
                S.obj(cam.depth((x0 + x1) / 2, y1 + 1.5), awn);
                for (let x = x0 + 4; x < x1 - 3; x += 7) for (const y of [y1 + 7, y1 + 13]) at(x, y, k.box(x - 1.3, y - 1.3, x + 1.3, y + 1.3, 0, 1.1, '#e7dccb'));
                o.pin(7);
            },
            estate(o) {   // 十家老宅：一格裡幾棟大宅、圍牆、老樹
                const { i } = o;
                lawnR(i.x0, i.y0, i.x1, i.y1);
                const nx = 2, ny = 2, lw = (i.x1 - i.x0) / nx, ld = (i.y1 - i.y0) / ny;
                for (let a = 0; a < nx; a++) for (let c = 0; c < ny; c++) B.villa(i.x0 + lw * (a + 0.5), i.y0 + ld * (c + 0.5) - 2, 0, T, true);
                o.pin(10);
            },
            casino(o) {   // 一層層往上縮的賭場（金邊）＋頂上招牌
                const { cx, cy, w, d, i } = o, wall = id === 'G' ? '#efe2c2' : '#e8dcf0', trim = id === 'G' ? '#d4a640' : '#c06c84';
                let z = 0, s2 = '', top = 0;
                const tiers = [[0.86, 9], [0.66, 8], [0.46, 8]];
                for (const [kk, h] of tiers) {
                    const hw = (i.x1 - i.x0) * kk / 2, hd = (i.y1 - i.y0) * kk / 2;
                    s2 += winBox(cx - hw, cy - hd, cx + hw, cy + hd, z, z + h, wall, mix(wall, '#9a8a6a', 0.25), '#7d6a9a');
                    s2 += `<path d="${S.dpath(k.rect(cx - hw, cy - hd, cx + hw, cy + hd, z + h + 0.05))}" fill="none" stroke="${S.night ? (id === 'G' ? '#ffd36a' : '#ff6ad5') : g(trim)}" stroke-width="${f1(0.9 * cam.s)}" stroke-opacity="1"/>`;   // 每層頂邊一圈金邊（夜裡是實心亮色的細線，不暈開）
                    z += h; top = z;
                }
                const sw = (i.x1 - i.x0) * 0.2;
                s2 += k.box(cx - sw, cy - 0.5, cx + sw, cy + 0.5, top, top + 4.5, S.night ? trim : '#f6efe0');
                at(cx, cy, s2); k.shadow(i.x0 + 2, i.y0 + 2, i.x1 - 2, i.y1 - 2, top);
                o.pin(top);
            },
            mall(o) {   // 環形百貨：一圈圓樓、中間有天井
                const { cx, cy, m } = o, R1 = m * 0.36 * cam.s, R0 = R1 * 0.45, H = 13, glow = S.night || time === 'dusk';
                const ringP = (r, z) => { const a = cam.pr(cx, cy, z); return `M${f1(a[0] - r)},${f1(a[1])}a${f1(r)},${f1(r * cam.sP)} 0 1,0 ${f1(2 * r)},0a${f1(r)},${f1(r * cam.sP)} 0 1,0 ${f1(-2 * r)},0`; };
                const a0 = cam.pr(cx, cy, 0), a1 = cam.pr(cx, cy, H), ry = R1 * cam.sP;
                let s2 = `<path d="M${f1(a0[0] - R1)},${f1(a0[1])}A${f1(R1)},${f1(ry)} 0 0 0 ${f1(a0[0] + R1)},${f1(a0[1])}L${f1(a1[0] + R1)},${f1(a1[1])}A${f1(R1)},${f1(ry)} 0 0 1 ${f1(a1[0] - R1)},${f1(a1[1])}Z" fill="${g('#efe3ea')}"/>`;
                for (let fl = 0; fl < 3; fl++) { const za = 1.4 + fl * 3.9, zb = za + 2.1, p2 = cam.pr(cx, cy, za), q = cam.pr(cx, cy, zb); s2 += `<path d="M${f1(p2[0] - R1 * 0.99)},${f1(p2[1])}A${f1(R1 * 0.99)},${f1(ry * 0.99)} 0 0 0 ${f1(p2[0] + R1 * 0.99)},${f1(p2[1])}L${f1(q[0] + R1 * 0.99)},${f1(q[1])}A${f1(R1 * 0.99)},${f1(ry * 0.99)} 0 0 1 ${f1(q[0] - R1 * 0.99)},${f1(q[1])}Z" fill="${glow ? (fl === 1 ? '#ff8ad8' : '#ffd99a') : g('#7f8fb6')}" stroke="none"/>`; }
                s2 += `<path d="${ringP(R1, H) + ringP(R0, H)}" fill="${g('#d8c4d2')}" fill-rule="evenodd"/><path d="${ringP(R0, 3)}" fill="${g(PAL.lawn)}" stroke="none"/><path d="${ringP(R1 - 2, H + 0.2)}" fill="none" stroke="${glow ? '#ff4fb8' : g('#b48aa8')}" stroke-width="${glow ? 1 : 0.5}"/>`;
                S.obj(cam.depth(cx, cy) + 1, s2); k.shadow(cx - R1, cy - R1 * 0.5, cx + R1, cy + R1 * 0.5, H);
                S.occ.push({ h: k.hull([[a0[0] - R1, a0[1]], [a0[0] + R1, a0[1]], [a1[0] - R1, a1[1] - ry], [a1[0] + R1, a1[1] - ry], [a0[0], a0[1] + ry], [a1[0], a1[1] - ry]]), d: cam.depth(cx, cy) });
                o.pin(H);
            },
            club(o) {   // 夜店：深色方盒、一圈霓虹帶、門口直立招牌（D 的貴族會所：米白兩層大宅＋兩翼、前庭）
                if (id === 'D') {
                    const { i, cx, cy, w, d } = o;
                    at(cx, cy - d * 0.08, k.house(cx - w * 0.22, cy - d * 0.26, cx + w * 0.22, cy + d * 0.08, { wall: '#f6f0e2', roof: '#a85a3a', stories: 2, kind: 'hip', door: 'S', rng: R }));
                    for (const sg of [-1, 1]) at(cx + sg * w * 0.32, cy, k.house(cx + sg * w * 0.22 - (sg > 0 ? 0 : w * 0.18), cy - d * 0.16, cx + sg * w * 0.22 + (sg > 0 ? w * 0.18 : 0), cy + d * 0.12, { wall: '#f3ecdc', roof: '#b8643f', stories: 1, kind: 'hip', door: 'S', rng: R }));
                    lawnR(i.x0 + 3, cy + d * 0.16, i.x1 - 3, i.y1 - 3);
                    B.trees.push(...o.ring.map(t => Object.assign(t, { kind: 'conifer' })));
                    o.pin(10); return;
                }
                const { i, cx, cy } = o, x0 = i.x0 + 6, x1 = i.x1 - 6, y0 = i.y0 + 8, y1 = i.y1 - 8, H = 12, nc = (T.neon || ['#ff4fb8'])[(R() * (T.neon || [1]).length) | 0];
                const v = B.midrise(x0, y0, x1, y1, H, T, { wall: id === 'D' ? '#f3eee4' : '#3b3346', roof: id === 'D' ? '#8a7a5a' : '#2a2433', sign: true });
                const bf = k.FACES(x0, y0, x1, y1, H - 2.2, H - 1.2).filter(ff => cam.vis(ff.n)).map(ff => S.poly(ff.p, S.night || id !== 'D' ? nc : g('#c9a24a'), ' stroke="none"')).join('');
                at(cx, cy, { f: v.f + bf, n: v.n + bf });
                o.pin(H);
            },
            gym(o) {   // 拳館：老廠房改的方盒、大招牌
                const { i, cx, cy } = o, x0 = i.x0 + 14, x1 = i.x1 - 14, y0 = i.y0 + 12, y1 = i.y1 - 12;
                at(cx, cy, B.midrise(x0, y0, x1, y1, 9, T, { wall: '#d9cfc0', roof: '#9a8f80', sign: true, billboard: true }));
                B.acc.pave += B.R4(i.x0 + 2, y1 + 2, i.x1 - 2, i.y1 - 2);
                o.pin(10);
            },
            plaza(o) { const [x, y] = B.park(o.r, { fountain: true, n: 6 }); o.pin(2); },
            market(o) {   // 市集／夜市：一排排小攤（彩色棚頂）、夜裡一串串燈點
                const { i } = o, cols = ['#e07a5f', '#3d8eb9', '#f2c14e', '#81b29a', '#c06c84', '#f4f1ea'];
                B.acc.plaza += B.R4(i.x0, i.y0, i.x1, i.y1);
                let lights = '';
                for (let y = i.y0 + 4; y < i.y1 - 6; y += 11) {
                    for (let x = i.x0 + 3; x < i.x1 - 6; x += 7) {
                        const c = cols[(R() * cols.length) | 0];
                        at(x + 2.6, y + 2, k.box(x, y, x + 5.2, y + 4, 0, 2.4, '#d9d2c4', null) + k.roof(x, y, x + 5.2, y + 4, 2.4, 1.4, 0.3, 'x', 'gable', c, '#d9d2c4'));
                    }
                    if (S.lamps) for (let x = i.x0 + 3; x < i.x1 - 3; x += 2.2) { const q = cam.pr(x, y + 7.5, 4); lights += `M${f1(q[0] - 0.4)},${f1(q[1])}a.4,.4 0 1,0 .8,0a.4,.4 0 1,0 -.8,0`; }
                }
                if (lights) S.add('top', `<path d="${lights}" fill="#ffe4a0"/>`);
                o.pin(4);
            },
            cluster(o) {   // 老公寓／違建群：擠在一起高高低低（E 是一片鐵皮屋中間一棟補丁公寓）
                if (id === 'E') { const { i, cx, cy } = o; SL.ground(i); SL.field({ x0: i.x0, y0: i.y0, x1: i.x1, y1: cy - 9 }, true); SL.field({ x0: i.x0, y0: cy + 9, x1: i.x1, y1: i.y1 }, true); SL.field({ x0: i.x0, y0: cy - 8, x1: cx - 12, y1: cy + 8 }, true); SL.field({ x0: cx + 12, y0: cy - 8, x1: i.x1, y1: cy + 8 }, true); at(cx, cy, B.midrise(cx - 10, cy - 7, cx + 10, cy + 7, 13 * HK, T, { wall: pick(SL.walls), roof: '#5d5a54', sign: R() < 0.5 })); o.pin(13 * HK); return; }
                const { i } = o;
                for (let y = i.y0 + 2; y < i.y1 - 6; y += 13) for (let x = i.x0 + 2; x < i.x1 - 6; x += 12) {
                    const w2 = 9 + R() * 2, d2 = 9 + R() * 3, h = (6 + R() * (id === 'E' ? 10 : 18)) * HK;
                    at(x + w2 / 2, y + d2 / 2, B.midrise(x, y, Math.min(i.x1 - 1, x + w2), Math.min(i.y1 - 1, y + d2), h, T, { sign: R() < 0.2 }));
                }
                o.pin(14);
            },
            factory(o) {   // 鏽蝕中樞：大廠房＋兩根紅白煙囪＋圓槽（E 是環形坑）
                if (id === 'E') { SL.pit(o); return; }
                const { i, cx, cy } = o;
                at(cx - 4, cy + 4, B.warehouse(i.x0 + 4, i.y0 + 14, i.x1 - 18, i.y1 - 4, T));
                for (const [x, y] of [[i.x1 - 10, i.y0 + 8], [i.x1 - 4, i.y0 + 14]]) { let st = ''; for (let b2 = 0; b2 < 5; b2++) st += k.box(x - 1.3, y - 1.3, x + 1.3, y + 1.3, b2 * 6, b2 * 6 + 6, b2 % 2 ? '#e8e4dc' : '#b5583f', b2 === 4 ? undefined : null); at(x, y, st); }
                at(i.x0 + 10, i.y0 + 7, B.cylTank(i.x0 + 10, i.y0 + 7, 4.5, 0, 9));
                o.pin(16);
            },
            garage(o) {   // 車庫：一排鐵捲門、外面停幾台車
                const { i, cy } = o, x0 = i.x0 + 4, x1 = i.x1 - 4, y0 = i.y0 + 5, y1 = cy + 2, H = 6;
                const bf = k.boxF(x0, y0, x1, y1, 0, H, '#c9cdd0', '#8e959b');
                let doors = ''; for (const ff of bf.seen) { if (ff.n[1] <= 0) continue; const n = Math.max(2, Math.floor(ff.L / 7)); for (let q = 0; q < n; q++) { const a = (q + 0.5) / n, w2 = 4.6 / ff.L; doors += S.poly(k.onFace(ff, a - w2 / 2, a + w2 / 2, 0, 0.7), S.night ? (S.nr() < 0.5 ? '#ffd38a' : '#3a4250') : g('#9aa3ab'), ' stroke="none"'); } }
                at((x0 + x1) / 2, (y0 + y1) / 2, bf.s + doors);
                const cc = ['#d64545', '#3d6fb6', '#e8e8e2', '#2f2f35', '#f2c14e'];
                for (let x = x0 + 3; x < x1 - 4; x += 7) { const y = y1 + 6, c = cc[(R() * cc.length) | 0]; at(x + 2, y, k.box(x, y - 1.2, x + 4, y + 1.2, 0, 1.5, c) + k.box(x + 1, y - 1, x + 3, y + 1, 1.5, 2.4, mix(c, '#cfe3f0', 0.5))); }
                o.pin(H);
            },
            ruin(o) {   // 殘塔：高樓頂上斷掉一截、斷口參差
                const { cx, cy, m } = o;
                const v = B.tower(cx, cy, m * 0.3, m * 0.28, 78 * HK, { glass: '#6f8a8f', frame: '#a8a29a', tiers: [[1, 1]], crown: 'flat', podiumC: '#8f877a', lit: 0.4 });
                at(cx, cy, v);
                const top = v.top, hw = m * 0.15, hd = m * 0.14;
                const jag = k.box(cx - hw, cy - hd, cx - hw * 0.2, cy + hd, top, top + 7, '#a8a29a') + k.box(cx - hw * 0.2, cy - hd, cx + hw * 0.4, cy - hd * 0.2, top, top + 3.5, '#a8a29a');
                S.obj(cam.depth(cx, cy) + 0.03, jag); tallMark(cx, cy, top + 8);
                o.pin(top * 0.6);
            },
            towers(o) {   // 以太塔群：三棟高樓一組
                const { cx, cy, m } = o;
                for (const [dx, dy, hk] of [[-0.22, -0.18, 1], [0.2, -0.1, 0.8], [-0.02, 0.22, 0.65]]) { const x = cx + dx * m, y = cy + dy * m, v = B.tower(x, y, m * 0.22, m * 0.22, 80 * HK * hk, { glass: pick(T.glass), tiers: [[1, 0.8], [0.8, 0.2]], crown: 'flat', podium: false }); at(x, y, v); tallMark(x, y, v.top + 6); }
                o.pin(50 * HK);
            },
        };

        // ---------- 設施的地標（整格一個） ----------
        function landmark(r, f) {
            const kd = kindOf2(f), cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, w = r.x1 - r.x0, d = r.y1 - r.y0, m = Math.min(w, d);
            const i = B.base(r, 'pave');
            const ring = [];
            for (const [a, c] of [[[i.x0 + 3, i.y0 + 3], [i.x1 - 3, i.y0 + 3]], [[i.x0 + 3, i.y1 - 3], [i.x1 - 3, i.y1 - 3]], [[i.x0 + 3, i.y0 + 3], [i.x0 + 3, i.y1 - 3]], [[i.x1 - 3, i.y0 + 3], [i.x1 - 3, i.y1 - 3]]]) for (const p of alongPts([a, c], 8)) ring.push({ x: p.x, y: p.y, r: 2.1 });
            const pin = (z) => pinsW.push({ key: f.key, x: cx, y: cy, z });
            if (kd === 'spire') {
                B.acc.lawn += B.R4(cx - m * 0.4, cy - m * 0.4, cx + m * 0.4, cy + m * 0.4);
                const v = B.tower(cx, cy, m * 0.3, m * 0.28, 120 * HK, { glass: '#4c86bd', tiers: [[1, 0.42], [0.8, 0.36], [0.58, 0.22]], crown: 'spire', spire: 75 * HK, hi: '#e0b24a', podiumC: T.podium });
                B.obj(cx, cy, v); tallMark(cx, cy, v.top + 75 * HK); pin(50 * HK);
                B.trees.push(...ring);
            } else if (kd === 'tower') {
                const v = B.tower(cx, cy, m * 0.34, m * 0.32, 100 * HK, { glass: '#3f74a6', tiers: [[1, 0.6], [0.86, 0.25], [0.7, 0.15]], crown: 'crown', podiumC: T.podium });
                B.obj(cx, cy, v); tallMark(cx, cy, v.top + 10); pin(45 * HK);
                B.trees.push(...ring);
            } else if (kd === 'hall' && id === 'D') {   // 黑曜會所：深色八角、尖頂、前面一池倒影水
                const z = 0, OS = m * 0.02;
                B.acc.plaza += B.R4(i.x0 + 2, i.y0 + 2, i.x1 - 2, i.y1 - 2);
                const R8 = m * 0.24, oy = cy - d * 0.1;
                const oct = (r, zz) => Array.from({ length: 8 }, (_, q) => { const t = (q + 0.5) / 8 * Math.PI * 2; return [cx + Math.cos(t) * r, oy + Math.sin(t) * r, zz]; });
                const lo = oct(R8, z), hi = oct(R8, z + 10), top = [cx, oy, z + 19];
                let s2 = '';
                for (let q = 0; q < 8; q++) { const a = lo[q], b2 = lo[(q + 1) % 8], c = hi[(q + 1) % 8], dd = hi[q], n = [(a[0] + b2[0]) / 2 - cx, (a[1] + b2[1]) / 2 - oy, 0]; if (!cam.vis(n)) continue; s2 += S.poly([a, b2, c, dd], S.shade('#3a3d46', n)) + S.poly([[a[0], a[1], 2.4], [b2[0], b2[1], 2.4], [b2[0], b2[1], 3.6], [a[0], a[1], 3.6]], S.night ? '#f3c97a' : g('#55607a'), ' stroke="none"'); }
                for (let q = 0; q < 8; q++) { const a = hi[q], b2 = hi[(q + 1) % 8], n = [(a[0] + b2[0]) / 2 - cx, (a[1] + b2[1]) / 2 - oy, 9]; if (!cam.vis(n)) continue; s2 += S.poly([a, b2, top], S.shade('#2a2c33', n, 0.7)); }
                at(cx, oy, s2); k.shadow(cx - R8, oy - R8, cx + R8, oy + R8, 19);
                const py0 = oy + R8 + 3, py1 = i.y1 - 4;
                S.add('lot', `<path d="${S.dpath(k.rect(cx - R8, py0, cx + R8, py1, 0.05))}" fill="${S.night ? '#1d3f66' : g('#3f86b8')}" stroke="${g('#f1ece1')}" stroke-width="${f1(0.8 * cam.s)}"/>`);
                pin(12); B.trees.push(...ring.filter((_, j) => j % 2).map(t => Object.assign(t, { kind: 'conifer' })));
            } else if (kd === 'hall' && id !== 'A') {   // 公家機關：兩層石造大樓、正面一排柱子、前廣場、旗桿
                const x0 = i.x0 + 6, x1 = i.x1 - 6, y0 = i.y0 + 5, y1 = cy + d * 0.12, H = 12 * HK, wall = '#f1ece1';
                at(cx, (y0 + y1) / 2, B.midrise(x0, y0, x1, y1, H, T, { wall, roof: '#b9b2a3' }));
                let col = ''; const nc = Math.max(4, Math.round((x1 - x0) / 5)); for (let q = 0; q <= nc; q++) { const x = x0 + 2 + q * (x1 - x0 - 4) / nc; col += k.box(x - 0.6, y1 + 1.4, x + 0.6, y1 + 2.6, 0, H * 0.82, '#f7f4ec'); }
                col += k.box(x0 + 1, y1, x1 - 1, y1 + 3.4, H * 0.82, H * 0.82 + 1.4, '#e8e2d4');
                S.obj(cam.depth(cx, y1 + 2) , col);
                B.acc.plaza += B.R4(x0, y1 + 4, x1, i.y1 - 2);
                const fx = cx, fy = i.y1 - 6, q1 = cam.pr(fx, fy, 0), q2 = cam.pr(fx, fy, 14);
                S.obj(cam.depth(fx, fy), `<path d="M${f1(q1[0])},${f1(q1[1])}L${f1(q2[0])},${f1(q2[1])}" stroke="${g('#d8d8d2')}" stroke-width="${f1(0.3 * cam.s)}"/><path d="M${f1(q2[0])},${f1(q2[1])}l${f1(4 * cam.s)},${f1(1 * cam.s)}l${f1(-4 * cam.s)},${f1(1.6 * cam.s)}Z" fill="${g('#c9a24a')}"/>`);
                pin(H); B.trees.push(...ring.filter((_, j) => j % 2));
            } else if (kd === 'hall') {   // 總部：斜頂高樓＋旁邊一棟玻璃大廳
                const v = B.tower(cx - w * 0.1, cy - d * 0.12, m * 0.38, m * 0.3, 88 * HK, { glass: '#5b95c6', tiers: [[1, 0.72], [0.82, 0.28]], crown: 'slant', podiumC: T.podium });
                B.obj(cx - w * 0.1, cy - d * 0.12, v); tallMark(cx, cy, v.top + 20);
                B.obj(cx + w * 0.22, cy + d * 0.22, B.midrise(cx + w * 0.06, cy + d * 0.1, cx + w * 0.38, cy + d * 0.36, 10, T, { wall: '#eef1f4', roof: '#c9d3dc' }));
                pin(40 * HK); B.trees.push(...ring);
            } else if (kd === 'station') {   // 轉運站：長條弧頂站體、兩條高架軌道穿過、月台
                const x0 = i.x0 + 3, x1 = i.x1 - 3, y0 = cy - d * 0.2, y1 = cy + d * 0.2;
                const bf = k.boxF(x0, y0, x1, y1, 0, 8, '#eef1f4', null);
                let lob = ''; for (const ff of bf.seen) lob += S.poly(k.onFace(ff, 0.04, 0.96, 0.1, 0.8), S.night ? '#f3d9a0' : g('#a9cfe6'), ' stroke="none"');
                B.obj(cx, cy, bf.s + lob + k.roof(x0, y0, x1, y1, 8, 7, 1, 'x', 'gable', '#c9d6e0', '#eef1f4'));
                k.shadow(x0, y0, x1, y1, 12);
                for (const yy of [y0 - 6, y1 + 6]) {
                    let s = '';
                    for (let x = r.x0 - 40; x <= r.x1 + 40; x += 13) s += k.box(x - 0.8, yy - 0.8, x + 0.8, yy + 0.8, 0, 11, '#c9c5bb');
                    const a = cam.pr(r.x0 - 44, yy, 12), c = cam.pr(r.x1 + 44, yy, 12), a2 = cam.pr(r.x0 - 44, yy, 10.6), c2 = cam.pr(r.x1 + 44, yy, 10.6);
                    s += `<path d="M${f1(a2[0])},${f1(a2[1])}L${f1(c2[0])},${f1(c2[1])}" stroke="${g('#8f8b83')}" stroke-width="3.2" stroke-opacity="1"/><path d="M${f1(a[0])},${f1(a[1])}L${f1(c[0])},${f1(c[1])}" stroke="${g('#ebe8e0')}" stroke-width="2.6" stroke-opacity="1"/>`;
                    S.obj(cam.depth(cx, yy) + 0.3, s);
                    liveCars.push([[r.x0 - 44, yy, 13], [r.x1 + 44, yy, 13]]);
                }
                pin(14);
            } else if (kd === 'street' && id === 'D') {   // 白金長廊：兩排米白拱廊（一樓一排拱門）、中間石板步道、遮陽傘
                const mid = cy;
                B.acc.plaza += B.R4(i.x0, mid - 6, i.x1, mid + 6);
                for (const side of [0, 1]) {
                    const y0 = side ? mid + 7 : i.y0 + 3, y1 = side ? i.y1 - 3 : mid - 7, x0 = i.x0 + 3, x1 = i.x1 - 3, h = 9;
                    const bf = k.boxF(x0, y0, x1, y1, 0, h, '#f3ecdc', '#c9b48a');
                    let arc = ''; for (const ff of bf.seen) { const n = Math.max(3, Math.round(ff.L / 3.2)); for (let q = 0; q < n; q++) arc += S.poly(k.onFace(ff, (q + 0.18) / n, (q + 0.82) / n, 0, 0.42), S.night ? '#f3c97a' : g('#8a7a62'), ' stroke="none"'); }
                    const top = S.poly(k.rect(x0 + 0.6, y0 + 0.6, x1 - 0.6, y1 - 0.6, h + 0.05), g('#b8643f'), ' stroke="none"');
                    at((x0 + x1) / 2, (y0 + y1) / 2, bf.s + arc + top);
                }
                for (let x = i.x0 + 6; x < i.x1 - 4; x += 8) { const q = cam.pr(x, mid, 3); S.obj(cam.depth(x, mid), `<ellipse cx="${f1(q[0])}" cy="${f1(q[1])}" rx="${f1(2.2 * cam.s)}" ry="${f1(1.1 * cam.s)}" fill="${g(['#f4f1ea', '#c9a24a', '#b8643f'][(x | 0) % 3])}"/>`); }
                pin(10);
            } else if (kd === 'street') {   // 商店街：中間步行街、兩排店面（遮雨棚、招牌）
                const mid = cy;
                B.acc.plaza += B.R4(i.x0, mid - 4, i.x1, mid + 4);
                const n = Math.max(3, Math.round((i.x1 - i.x0) / 12)), lw = (i.x1 - i.x0) / n, colors = ['#e07a5f', '#3d8eb9', '#f2c14e', '#81b29a', '#c06c84'];
                for (const side of [0, 1]) for (let q = 0; q < n; q++) {
                    const x0 = i.x0 + q * lw + 0.4, x1 = x0 + lw - 0.8, y0 = side ? mid + 5 : i.y0 + 2, y1 = side ? i.y1 - 2 : mid - 5, h = 8 + R() * 8;
                    const v = B.midrise(x0, y0, x1, y1, h, T, { wall: pick(PAL.wall), sign: R() < 0.4 });
                    const aw = colors[(q + side * 2) % colors.length], ay = side ? y0 : y1, dir = side ? -1 : 1;
                    const awn = S.poly([[x0 + 0.4, ay, 4.2], [x1 - 0.4, ay, 4.2], [x1 - 0.4, ay + dir * 2.2, 3], [x0 + 0.4, ay + dir * 2.2, 3]], g(aw));
                    B.obj((x0 + x1) / 2, (y0 + y1) / 2, { f: v.f + awn, n: v.n + awn });
                }
                for (const p of alongPts([[i.x0 + 4, mid], [i.x1 - 4, mid]], 12, 4)) B.trees.push({ x: p.x, y: p.y, r: 1.7 });
                pin(12);
            } else if (kd === 'dome') {
                const [x, y, rr] = B.dome(r, { r: m * 0.3, hb: 5 }); pin(rr);
            } else if (LM[kd]) {
                LM[kd]({ r, i, cx, cy, w, d, m, f, pin, ring });
            } else {   // 其他：一棟有特色的中層樓
                B.obj(cx, cy, B.midrise(i.x0 + 6, i.y0 + 6, i.x1 - 6, i.y1 - 6, 18, T, { sign: true }));
                pin(18); B.trees.push(...ring);
            }
        }

        // ---------- 幻冠天城（G）：照參考圖是一塊圓的浮空平台，不是街區 ----------
        //   米白厚牆一圈往下收（金色燈帶、舷窗）、頂面一圈金欄杆；外圈花園（放射步道、水池、柏樹），中間兩層圓台，
        //   正中宮殿是三層圓鼓（白銀、黃金、鑽石三層賭場各一層）＋金頂＋一圈玻璃尖冠；右邊酒店高樓、左邊貝殼劇院、
        //   正前方平台邊一道往下的大階梯和紅色大門（地下拳賽）、左後一條單軌高架接進平台邊的車站。
        //   設施照種類放；新長出來、種類對不上的設施沿花園那圈排
        function skyPlatform() {
            const P = pr(0, 0, VW, L.g.bottom), cx = (P.x0 + P.x1) / 2, cy = (P.y0 + P.y1) / 2, RX = (P.x1 - P.x0) / 2, RY = (P.y1 - P.y0) / 2, NS = 96;
            const pt = (f, t, z) => [cx + Math.cos(t) * RX * f, cy + Math.sin(t) * RY * f, z];
            const ell = (f, z, n) => Array.from({ length: n || NS }, (_, q) => pt(f, q / (n || NS) * Math.PI * 2, z));
            const nrm = t => [Math.cos(t) / RX, Math.sin(t) / RY, 0];
            const gold = S.night ? '#ffd36a' : g('#d4a640'), cream = '#efe8d6', pave = '#f3ecdc';
            // 平台側面
            const top = ell(1, 0), mid = ell(1, -12), bot = ell(0.86, -24);
            let side = '';
            for (let q = 0; q < NS; q++) {
                const q2 = (q + 1) % NS, n = nrm((q + 0.5) / NS * Math.PI * 2);
                if (!cam.vis(n)) continue;
                side += S.poly([top[q], top[q2], mid[q2], mid[q]], S.shade('#ece4d2', n)) + S.poly([mid[q], mid[q2], bot[q2], bot[q]], S.shade('#b9ae98', n));
                side += S.poly([[top[q][0], top[q][1], -3], [top[q2][0], top[q2][1], -3], [top[q2][0], top[q2][1], -4.2], [top[q][0], top[q][1], -4.2]], gold, ' stroke="none"');
                const tq = (q + 0.5) / NS * Math.PI * 2, tl = tq > Math.PI ? tq - Math.PI * 2 : tq;
                if ((tl > Math.PI * 0.12 && tl < Math.PI * 0.34) || (tl > -Math.PI * 0.03 && tl < Math.PI * 0.06)) { const a = top[q], b2 = top[q2], m = (w, z) => [a[0] * (1 - w) + b2[0] * w, a[1] * (1 - w) + b2[1] * w, z]; side += S.poly([m(0.12, -5.6), m(0.88, -5.6), m(0.88, -10.5), m(0.12, -10.5)], S.night ? '#ffe3a0' : g('#7fa3c0'), ` stroke="${gold}" stroke-width="${f1(0.3 * cam.s)}"`); continue; }
                if (q % 4 === 0) { const a = top[q], b2 = top[q2]; side += S.poly([[a[0] * 0.7 + b2[0] * 0.3, a[1] * 0.7 + b2[1] * 0.3, -6.5], [a[0] * 0.3 + b2[0] * 0.7, a[1] * 0.3 + b2[1] * 0.7, -6.5], [a[0] * 0.3 + b2[0] * 0.7, a[1] * 0.3 + b2[1] * 0.7, -9.5], [a[0] * 0.7 + b2[0] * 0.3, a[1] * 0.7 + b2[1] * 0.3, -9.5]], S.night ? '#ffe3a0' : g('#7fa3c0'), ' stroke="none"'); }
            }
            for (const p of bot) { const q = cam.pr(p[0], p[1], p[2]); if (q[1] + 6 > botY) botY = q[1] + 6; }
            // 平台底下海面一團影子
            { const c = cam.pr(cx + 10, cy + 14, -46); S.add('ground', `<ellipse cx="${f1(c[0])}" cy="${f1(c[1])}" rx="${f1(RX * 0.9 * cam.s)}" ry="${f1(RY * 0.9 * cam.s * cam.sP)}" fill="rgba(4,12,28,0.28)"/>`); if (c[1] + RY * cam.s * cam.sP > botY) botY = c[1] + RY * cam.s * cam.sP; }
            S.add('ground', S.poly(top, g(cream)));
            S.add('lot', side);
            S.add('lot', `<path d="${S.dpath(ell(0.985, 0.05))}" fill="none" stroke="${gold}" stroke-width="${f1(0.7 * cam.s)}"/>`);
            // 外圈花園：草地上鋪米白石的步道（裡一圈彎的、外圈一條寬的環形步道、中間彎彎的小路接起來、正前方一條大道），
            //   步道交會的小廣場放噴泉或涼亭，草地上幾個圓水池、成叢的棕櫚柏樹圓樹，步道邊一排路燈，廣場上幾個人
            S.add('lot', `<path d="${S.dpath(ell(0.93, 0.04))}${S.dpath(ell(0.6, 0.04))}" fill="${g(PAL.lawn)}" fill-rule="evenodd"/>`);
            const water = S.night ? '#2f7fbf' : g('#5fc0e8'), wEdge = g('#f4efe2'), fOf = (x, y) => Math.hypot((x - cx) / RX, (y - cy) / RY);
            const segs = [], obst = [];   // 步道中線（半寬）、圓形的佔位：種樹、擺東西都要避開
            const addLine = (line, hw, closed) => { for (let i = 0; i + 1 < line.length + (closed ? 1 : 0); i++) { const a = line[i], b2 = line[(i + 1) % line.length]; segs.push([a[0], a[1], b2[0], b2[1], hw]); } };
            const clear = (x, y, m) => {
                for (const s of segs) { const dx = s[2] - s[0], dy = s[3] - s[1], L2 = dx * dx + dy * dy || 1e-9; let u = ((x - s[0]) * dx + (y - s[1]) * dy) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u; const ex = s[0] + dx * u - x, ey = s[1] + dy * u - y, rr = s[4] + m; if (ex * ex + ey * ey < rr * rr) return false; }
                for (const o of obst) if (Math.hypot(x - o[0], y - o[1]) < o[2] + m) return false;
                return true;
            };
            const xy = p => [p[0], p[1]];
            // 設施的位置先佔起來（跟下面放設施同一套算法），樹和水池不壓到
            {
                const l0 = L.facs.slice(), tk = kd => { const j = l0.findIndex(f => kindOf2(f) === kd); return j < 0 ? null : l0.splice(j, 1)[0]; };
                for (let q = 0; q < 3; q++) tk('casino');
                if (tk('hotel')) { const p = pt(0.74, -0.15, 0); obst.push([p[0], p[1], 22]); }
                if (tk('dome')) { const p = pt(0.68, Math.PI + 0.25, 0); obst.push([p[0] + 5, p[1] + 4, 30]); }
                tk('gym');
                l0.forEach((f, j) => { const p = pt(0.76, Math.PI * (1.15 + j * 0.24), 0); obst.push([p[0], p[1], 20]); });
            }
            // 步道
            const inner = Array.from({ length: 160 }, (_, q) => { const t = q / 160 * Math.PI * 2; return xy(pt(0.69 + 0.014 * Math.sin(6 * t + 0.4), t, 0)); });
            const conns = [];
            for (let q = 0; q < 12; q++) {
                const tq = (q + 0.5) / 12 * Math.PI * 2, sg = q % 2 ? 1 : -1;
                conns.push(Array.from({ length: 17 }, (_, j) => xy(pt(0.585 + j / 16 * 0.3, tq + sg * 0.075 * Math.sin(j / 16 * Math.PI * 2), 0))));
            }
            const ax0 = pt(0.58, Math.PI / 2, 0), ax1 = pt(0.845, Math.PI / 2, 0), AW = 6;   // 正前方大道（宮殿台階到平台邊的大階梯）
            const zp = pp => pp.map(p => [p[0], p[1], 0.06]);
            const band = (line, hw, closed) => { const a = offsetLine(line, hw, closed), b2 = offsetLine(line, -hw, closed); return closed ? S.dpath(zp(a)) + S.dpath(zp(b2)) : S.dpath(zp(a.concat(b2.reverse()))); };
            let pv = `<path d="${band(inner, 2.4, true)}${S.dpath(ell(0.93, 0.06))}${S.dpath(ell(0.875, 0.06))}" fill="${g(pave)}" fill-rule="evenodd"/>`;
            for (const c of conns) pv += `<path d="${band(c, 1.7, false)}" fill="${g(pave)}"/>`;
            pv += `<path d="${S.dpath([[ax0[0] - AW, ax0[1], 0.06], [ax0[0] + AW, ax0[1], 0.06], [ax1[0] + AW, ax1[1], 0.06], [ax1[0] - AW, ax1[1], 0.06]])}" fill="${g(pave)}"/>`;
            addLine(inner, 2.4, true); conns.forEach(c => addLine(c, 1.7, false)); addLine([xy(ax0), xy(ax1)], AW, false);
            addLine(Array.from({ length: 120 }, (_, q) => xy(pt(0.902, q / 120 * Math.PI * 2, 0))), 0.028 * Math.min(RX, RY), true);
            // 小廣場：小路跟裡圈交會的地方
            const plazas = conns.map((c, q) => ({ x: c[6][0], y: c[6][1], q }));
            for (const p of plazas) { pv += `<path d="${S.dpath(Array.from({ length: 20 }, (_, j) => [p.x + Math.cos(j / 20 * Math.PI * 2) * 5, p.y + Math.sin(j / 20 * Math.PI * 2) * 5, 0.07]))}" fill="${g(pave)}" stroke="${g('#e2d6bc')}" stroke-width="${f1(0.3 * cam.s)}"/>`; obst.push([p.x, p.y, 5]); }
            // 大道前端：一個圓廣場＋大噴泉；兩邊兩條長的倒影池，池裡一排小噴泉
            const fz = pt(0.625, Math.PI / 2, 0);
            pv += `<path d="${S.dpath(Array.from({ length: 28 }, (_, j) => [fz[0] + Math.cos(j / 28 * Math.PI * 2) * 10, fz[1] + Math.sin(j / 28 * Math.PI * 2) * 10, 0.07]))}" fill="${g(pave)}" stroke="${g('#e2d6bc')}" stroke-width="${f1(0.3 * cam.s)}"/>`;
            obst.push([fz[0], fz[1], 10]);
            const pyA = pt(0.665, Math.PI / 2, 0)[1], pyB = pt(0.815, Math.PI / 2, 0)[1], rp = [];
            let pools = '';
            for (const sx of [-1, 1]) { const x0 = ax0[0] + sx * (AW + 1.2), x1 = x0 + sx * 4.2; pools += S.dpath([[x0, pyA, 0.09], [x1, pyA, 0.09], [x1, pyB, 0.09], [x0, pyB, 0.09]]); addLine([[(x0 + x1) / 2, pyA], [(x0 + x1) / 2, pyB]], 2.6, false); for (let j = 1; j <= 3; j++) rp.push([(x0 + x1) / 2, pyA + (pyB - pyA) * j / 4]); }
            // 草地上的圓水池（每隔兩格一個，避開大道和設施）
            const sect = [];
            for (let q = 0; q < 12; q++) { const t = q / 12 * Math.PI * 2, p = pt(0.785, t, 0); if (Math.abs(Math.atan2(Math.sin(t - Math.PI / 2), Math.cos(t - Math.PI / 2))) < 0.3) continue; sect.push({ x: p[0], y: p[1], q }); }
            for (const s of sect) {
                s.kind = s.q % 3;
                if (s.kind === 0 && clear(s.x, s.y, 6.5)) { pools += S.dpath(Array.from({ length: 24 }, (_, j) => [s.x + Math.cos(j / 24 * Math.PI * 2) * 6, s.y + Math.sin(j / 24 * Math.PI * 2) * 6, 0.09])); obst.push([s.x, s.y, 6.5]); }
                else if (s.kind === 1 && clear(s.x, s.y, 4)) { obst.push([s.x, s.y, 4]); s.gaz = true; pv += `<path d="${S.dpath(Array.from({ length: 20 }, (_, j) => [s.x + Math.cos(j / 20 * Math.PI * 2) * 4, s.y + Math.sin(j / 20 * Math.PI * 2) * 4, 0.07]))}" fill="${g(pave)}"/>`; }
                else s.kind = 2;
            }
            S.add('lot', pv + `<path d="${pools}" fill="${water}" stroke="${wEdge}" stroke-width="${f1(0.55 * cam.s)}"/>`);
            // 噴泉：一層層的圓盆＋中間一根往上的水柱
            const cylS = (x, y, r, z0, z1, c, topC) => { const a = cam.pr(x, y, z0), b2 = cam.pr(x, y, z1), Rr = r * cam.s, ry = Rr * cam.sP; return `<path d="M${f1(a[0] - Rr)},${f1(a[1])}A${f1(Rr)},${f1(ry)} 0 0 0 ${f1(a[0] + Rr)},${f1(a[1])}L${f1(b2[0] + Rr)},${f1(b2[1])}A${f1(Rr)},${f1(ry)} 0 0 1 ${f1(b2[0] - Rr)},${f1(b2[1])}Z" fill="${g(c)}"/><ellipse cx="${f1(b2[0])}" cy="${f1(b2[1])}" rx="${f1(Rr)}" ry="${f1(ry)}" fill="${topC || g(mul(c, 0.95))}"/>`; };
            const fountain = (x, y, s2, z = 0) => {
                let o2 = cylS(x, y, 3.2 * s2, z, z + 0.7, '#efe7d4', water) + cylS(x, y, 0.45 * s2, z + 0.7, z + 1.9, '#e9e0cb') + cylS(x, y, 1.6 * s2, z + 1.9, z + 2.3, '#efe7d4', water) + cylS(x, y, 0.28 * s2, z + 2.3, z + 3.2, '#e9e0cb') + cylS(x, y, 0.75 * s2, z + 3.2, z + 3.45, '#efe7d4', water);
                const j0 = cam.pr(x, y, z + 3.45), j1 = cam.pr(x, y, z + 3.45 + 2.2 * s2);
                o2 += `<path d="M${f1(j0[0])},${f1(j0[1])}L${f1(j1[0])},${f1(j1[1])}" stroke="${S.night ? '#cfe6ff' : '#ffffff'}" stroke-width="${f1(0.35 * cam.s * s2)}" stroke-linecap="round"/>`;
                S.obj(cam.depth(x, y), o2);
            };
            fountain(fz[0], fz[1], 1.5);
            for (const p of rp) fountain(p[0], p[1], 0.42);
            plazas.forEach(p => { if (p.q % 2 === 0) fountain(p.x, p.y, 0.6); });
            // 涼亭：白柱子圓頂
            const gazebo = (x, y) => S.obj(cam.depth(x, y), cylS(x, y, 2.6, 0, 0.35, '#efe7d4') + B.domeShape(x, y, 2.4, 2.4, { z: 0.35, glass: '#f6f1e4', base: '#e3dac6', ribs: 8, flat: 0.7, hi: '#ffffff' }));
            sect.forEach(s => { if (s.gaz) gazebo(s.x, s.y); });
            plazas.forEach(p => { if (p.q % 4 === 1) gazebo(p.x, p.y); });
            // 樹：小路兩邊棕櫚和柏樹輪流、裡圈外側一排棕櫚、水池和涼亭外圍一圈、草地上一叢叢圓樹
            const tree = (x, y, r, kind) => { const f = fOf(x, y); if (f < 0.6 || f > 0.868) return false; if (!clear(x, y, r * 0.8 + 0.4)) return false; B.trees.push({ x, y, r, kind }); obst.push([x, y, r * 0.8]); return true; };
            conns.forEach((c, q) => { let n = 0; for (const p of alongPts(c, 6.5, 3)) for (const sd of [1, -1]) { const o2 = 1.7 + 2.2; tree(p.x - p.dy * o2 * sd, p.y + p.dx * o2 * sd, 1.25, (n++ + q) % 2 ? 'palm' : 'conifer'); } });
            for (const p of alongPts(inner.concat([inner[0]]), 8.5, 2)) { tree(p.x - p.dy * 4.6, p.y + p.dx * 4.6, 1.3, 'palm'); tree(p.x + p.dy * 4.4, p.y - p.dx * 4.4, 1.1, 'conifer'); }
            for (const s of sect) { const ring = s.kind === 0 ? 9 : s.kind === 1 ? 6.5 : 0; if (ring) for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2 + 0.2; tree(s.x + Math.cos(a) * ring, s.y + Math.sin(a) * ring, s.kind === 0 ? 1.4 : 1.6, s.kind === 0 ? 'palm' : undefined); } else for (let j = 0; j < 16; j++) { const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 11; tree(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 1.7 + R() * 1.1, R() < 0.2 ? 'conifer' : undefined); } }
            for (const p of alongPts(Array.from({ length: 121 }, (_, q) => xy(pt(0.862, q / 120 * Math.PI * 2, 0))), 7)) tree(p.x, p.y, 1.4, R() < 0.55 ? 'palm' : undefined);
            for (let q = 0; q < 220; q++) { const t = R() * Math.PI * 2, f = 0.61 + R() * 0.25, p = pt(f, t, 0); const n = 1 + (R() * 4 | 0), r0 = 1.4 + R() * 1.2; for (let j = 0; j < n; j++) tree(p[0] + (R() - 0.5) * 6, p[1] + (R() - 0.5) * 6, r0 + R() * 0.4, R() < 0.15 ? 'conifer' : undefined); }
            // 路燈、人：照位置切小塊，夜裡燈頭是清楚的小亮點（不暈）
            const bits = new Map(), circ = (x, y, r) => `M${f1(x - r)},${f1(y)}a${f1(r)},${f1(r)} 0 1,0 ${f1(r * 2)},0a${f1(r)},${f1(r)} 0 1,0 ${f1(-r * 2)},0`;
            const bit = (x, y) => { const key = Math.floor(x / 30) + ',' + Math.floor(y / 30); let b2 = bits.get(key); if (!b2) bits.set(key, b2 = { post: '', head: '', ppl: ['', '', ''], hd: '', sx: 0, sy: 0, n: 0 }); b2.sx += x; b2.sy += y; b2.n++; return b2; };
            const lamp = (x, y) => { const b2 = bit(x, y), a = cam.pr(x, y, 0), h = cam.pr(x, y, 3.4); b2.post += `M${f1(a[0])},${f1(a[1])}L${f1(h[0])},${f1(h[1])}`; b2.head += circ(h[0], h[1], (S.night ? 0.55 : 0.42) * cam.s); };
            const person = (x, y) => { const b2 = bit(x, y), a = cam.pr(x, y, 0.2), h = cam.pr(x, y, 1.45), hh = cam.pr(x, y, 1.85); b2.ppl[R() * 3 | 0] += `M${f1(a[0])},${f1(a[1])}L${f1(h[0])},${f1(h[1])}`; b2.hd += circ(hh[0], hh[1], 0.3 * cam.s); };
            for (const p of alongPts(inner.concat([inner[0]]), 9)) { lamp(p.x - p.dy * 2.9, p.y + p.dx * 2.9); }
            for (const p of alongPts(inner.concat([inner[0]]), 9, 4.5)) lamp(p.x + p.dy * 2.9, p.y - p.dx * 2.9);
            conns.forEach(c => { for (const p of alongPts(c, 9, 4)) lamp(p.x - p.dy * 2.2, p.y + p.dx * 2.2); });
            for (const p of alongPts(Array.from({ length: 121 }, (_, q) => xy(pt(0.879, q / 120 * Math.PI * 2, 0))), 8)) { const f = Math.atan2((p.y - cy) / RY, (p.x - cx) / RX); if (Math.abs(f - Math.PI / 2) > 0.06) lamp(p.x, p.y); }
            for (let y = ax0[1] + 4; y < ax1[1]; y += 6) for (const sx of [-1, 1]) lamp(ax0[0] + sx * (AW - 0.6), y);
            for (const p of plazas) for (let j = 0; j < 3; j++) { const a = R() * Math.PI * 2; person(p.x + Math.cos(a) * 3.6, p.y + Math.sin(a) * 3.6); }
            for (let j = 0; j < 16; j++) person(ax0[0] + (R() - 0.5) * (AW * 1.6), ax0[1] + 12 + R() * (ax1[1] - ax0[1] - 14));
            for (let j = 0; j < 7; j++) { const a = R() * Math.PI * 2; person(fz[0] + Math.cos(a) * 7.5, fz[1] + Math.sin(a) * 7.5); }
            for (let j = 0; j < 40; j++) { const t = R() * Math.PI * 2, p = pt(0.885 + R() * 0.035, t, 0); person(p[0], p[1]); }
            for (let j = 0; j < 18; j++) { const p = inner[R() * inner.length | 0]; person(p[0] + (R() - 0.5) * 2.4, p[1] + (R() - 0.5) * 2.4); }
            // 中間兩層圓台
            const terrace = (f, z0, z1, c) => {
                let s2 = S.poly(ell(f, z1, 64), g(c));
                const lo = ell(f, z0, 64), hi = ell(f, z1, 64);
                for (let q = 0; q < 64; q++) { const n = nrm((q + 0.5) / 64 * Math.PI * 2); if (cam.vis(n)) s2 = S.poly([lo[q], lo[(q + 1) % 64], hi[(q + 1) % 64], hi[q]], S.shade('#e6dcc6', n)) + s2; }
                S.add('lot', s2 + `<path d="${S.dpath(ell(f, z1 + 0.05, 64))}" fill="none" stroke="${gold}" stroke-width="${f1(0.45 * cam.s)}"/>`);
            };
            terrace(0.58, 0, 2.4, pave); terrace(0.42, 2.4, 4.6, '#f6f1e4');
            // 上層圓台宮殿兩旁：四塊草地花圃圍一座噴泉，外圍一圈花盆種棕櫚，台邊一排小柏樹
            {
                const mR = Math.min(RX, RY) * 0.4, ZT = 4.6;
                let beds = '';
                for (const sx of [-1, 1]) {
                    const fx = cx + sx * (mR + (RX * 0.42 - mR) * 0.5), fy = cy;
                    for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x0 = fx + ox * 2.6, y0 = fy + oy * 2.2, x1 = fx + ox * 10, y1 = fy + oy * 7.5; beds += S.dpath([[x0, y0, ZT + 0.05], [x1, y0, ZT + 0.05], [x1, y1, ZT + 0.05], [x0, y1, ZT + 0.05]]); }
                    fountain(fx, fy, 0.75, ZT);
                    for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2 + Math.PI / 8, x = fx + Math.cos(a) * 13, y = fy + Math.sin(a) * 9.5; at(x, y, k.box(x - 0.8, y - 0.8, x + 0.8, y + 0.8, ZT, 0.9, '#e3d8bf')); B.trees.push({ x, y, z: ZT + 0.9, r: 1.15, kind: j % 2 ? 'palm' : 'conifer' }); }
                    for (let j = 0; j < 5; j++) { const a = R() * Math.PI * 2; person(fx + Math.cos(a) * 5, fy + Math.sin(a) * 4); }
                }
                S.add('lot', `<path d="${beds}" fill="${g(PAL.lawn)}" stroke="${g('#d8cdb2')}" stroke-width="${f1(0.3 * cam.s)}"/>`);
                for (let q = 0; q < 56; q++) { const t = q / 56 * Math.PI * 2, p = pt(0.405, t, 0); if (Math.hypot(p[0] - cx, p[1] - cy) < mR + 3) continue; B.trees.push({ x: p[0], y: p[1], z: ZT, r: 0.9, kind: 'conifer' }); }
            }
            const PPL = ['#2f3a56', '#a8383c', '#ece4d2'];
            for (const b2 of bits.values()) {
                let s2 = '';
                if (b2.post) s2 += `<path d="${b2.post}" fill="none" stroke="${S.night ? '#3a3f4e' : g('#6f6656')}" stroke-width="${f1(0.26 * cam.s)}"/><path d="${b2.head}" fill="${S.night ? '#fff4d6' : g('#f7f0dc')}" stroke="none"/>`;
                b2.ppl.forEach((d, j) => { if (d) s2 += `<path d="${d}" fill="none" stroke="${g(PPL[j])}" stroke-width="${f1(0.7 * cam.s)}" stroke-linecap="round"/>`; });
                if (b2.hd) s2 += `<path d="${b2.hd}" fill="${g('#e2b893')}" stroke="none"/>`;
                S.obj(cam.depth(b2.sx / b2.n, b2.sy / b2.n) + 0.03, s2);
            }
            // 一圈弧形的樓（一段段，各自排深度）：外牆、內牆看得到的那面、屋頂、一條窗帶
            const arcBld = (f0, f1, ta, tb, z0, h, wall, roof) => {
                const nS = Math.max(1, Math.ceil((tb - ta) / 0.07)), dt = (tb - ta) / nS;
                for (let q = 0; q < nS; q++) {
                    const t0 = ta + q * dt, t1 = t0 + dt, tm = (t0 + t1) / 2, no = nrm(tm), ni = [-no[0], -no[1], 0];
                    let o2 = '';
                    const face = (f, n) => { if (!cam.vis(n)) return; o2 += S.poly([pt(f, t0, z0), pt(f, t1, z0), pt(f, t1, z0 + h), pt(f, t0, z0 + h)], S.shade(wall, n)); o2 += S.poly([pt(f, t0 + dt * 0.1, z0 + h * 0.3), pt(f, t1 - dt * 0.1, z0 + h * 0.3), pt(f, t1 - dt * 0.1, z0 + h * 0.62), pt(f, t0 + dt * 0.1, z0 + h * 0.62)], S.night ? '#ffd98f' : g('#9fbcd4'), ' stroke="none"'); };
                    face(f1, no); face(f0, ni);
                    o2 += S.poly([pt(f0, t0, z0 + h), pt(f1, t0, z0 + h), pt(f1, t1, z0 + h), pt(f0, t1, z0 + h)], g(roof));
                    const mp = pt((f0 + f1) / 2, tm, 0);
                    S.obj(cam.depth(mp[0], mp[1]), o2);
                }
            };
            for (let q = 0; q < 4; q++) { const a0 = q * Math.PI / 2 + 0.22, a1 = (q + 1) * Math.PI / 2 - 0.22; arcBld(0.45, 0.555, a0, a1, 2.4, 8, '#f4efe2', '#d9c27a'); }
            // 圓台上的花盆（樓跟樓之間的缺口）＋正前方往下的台階
            for (let q = 0; q < 4; q++) for (const dt2 of [-0.12, 0.12]) for (const f of [0.47, 0.535]) { const p = pt(f, q * Math.PI / 2 + dt2, 0); at(p[0], p[1], k.box(p[0] - 1, p[1] - 1, p[0] + 1, p[1] + 1, 2.4, 1, '#e3d8bf')); B.trees.push({ x: p[0], y: p[1], z: 3.4, r: 1.2, kind: q % 2 ? 'palm' : 'conifer' }); }
            { const yt = pt(0.58, Math.PI / 2, 0)[1]; let st = ''; for (let j = 0; j < 4; j++) st += k.box(ax0[0] - AW + 1, yt - 1 + j * 1.1, ax0[0] + AW - 1, yt + 0.1 + j * 1.1, 0, 2.4 * (4 - j) / 4.4, j % 2 ? '#e8dfca' : '#f1ebdd'); S.obj(cam.depth(ax0[0], yt + 2), st); }
            // 平台邊一排店：拱廊、條紋遮陽棚、棚下戶外桌（棚和桌子朝看得到的那面）
            const AWN = ['#efe2c2', '#a8383c', '#d4a640', '#2f5f7a'];
            const shopRow = (fa, fb, ta, tb, h, wall, roof) => {
                const nS = Math.max(1, Math.ceil((tb - ta) / 0.06)), dt = (tb - ta) / nS;
                for (let q = 0; q < nS; q++) {
                    const t0 = ta + q * dt, t1 = t0 + dt, tm = (t0 + t1) / 2, no = nrm(tm), out = cam.vis(no), fv = out ? fb : fa, n = out ? no : [-no[0], -no[1], 0], sd = out ? 1 : -1;
                    let o2 = '', fr = '';
                    if (cam.vis(n)) {
                        o2 += S.poly([pt(fv, t0, 0), pt(fv, t1, 0), pt(fv, t1, h), pt(fv, t0, h)], S.shade(wall, n));
                        for (let a = 0; a < 3; a++) {   // 拱廊：三個拱門
                            const u0 = t0 + dt * (a + 0.18) / 3, u1 = t0 + dt * (a + 0.82) / 3, um = (u0 + u1) / 2;
                            o2 += S.poly([pt(fv, u0, 0.2), pt(fv, u1, 0.2), pt(fv, u1, h * 0.42), pt(fv, um, h * 0.54), pt(fv, u0, h * 0.42)], S.night ? '#ffd98f' : g('#7c6f5c'), ' stroke="none"');
                            o2 += S.poly([pt(fv, u0, h * 0.68), pt(fv, u1, h * 0.68), pt(fv, u1, h * 0.84), pt(fv, u0, h * 0.84)], S.night && a % 2 ? '#ffd98f' : g('#9fbcd4'), ' stroke="none"');
                        }
                        const fo = fv + sd * 0.014, fo2 = fv + sd * 0.03;
                        for (let a = 0; a < 2; a++) {   // 遮陽棚兩段不同顏色
                            const u0 = t0 + dt * a / 2, u1 = u0 + dt / 2;
                            fr += S.poly([pt(fv, u0, h * 0.6), pt(fv, u1, h * 0.6), pt(fo, u1, h * 0.46), pt(fo, u0, h * 0.46)], g(AWN[(q * 2 + a) % AWN.length]), ` stroke="${g('#8a7a5a')}" stroke-width="${f1(0.15 * cam.s)}"`);
                            const p = pt(fo2, (u0 + u1) / 2, 0), pp = cam.pr(p[0], p[1], 0), pu = cam.pr(p[0], p[1], 1.7), Ru = 1.1 * cam.s;
                            fr += `<path d="M${f1(pp[0])},${f1(pp[1])}L${f1(pu[0])},${f1(pu[1])}" stroke="${g('#6f6656')}" stroke-width="${f1(0.2 * cam.s)}"/><path d="M${f1(pu[0] - Ru)},${f1(pu[1] + Ru * 0.25)}Q${f1(pu[0])},${f1(pu[1] - Ru * 0.55)} ${f1(pu[0] + Ru)},${f1(pu[1] + Ru * 0.25)}Z" fill="${g(a ? '#f4efe2' : '#a8383c')}" stroke="none"/>`;
                        }
                    }
                    const nb = out ? [-no[0], -no[1], 0] : no;
                    if (cam.vis(nb)) o2 = S.poly([pt(out ? fa : fb, t0, 0), pt(out ? fa : fb, t1, 0), pt(out ? fa : fb, t1, h), pt(out ? fa : fb, t0, h)], S.shade(wall, nb)) + o2;
                    o2 += S.poly([pt(fa, t0, h), pt(fb, t0, h), pt(fb, t1, h), pt(fa, t1, h)], g(roof));
                    const mp = pt((fa + fb) / 2, tm, 0);
                    S.obj(cam.depth(mp[0], mp[1]), o2 + fr);
                }
            };
            // 後半圈是高一點的店屋（拱廊朝裡、桌子擺在環形步道上），左前方一排矮的咖啡店（朝外、桌子擺在平台邊）
            for (const [a0, a1] of [[Math.PI * 1.05, Math.PI * 1.15], [Math.PI * 1.29, Math.PI * 1.34], [Math.PI * 1.42, Math.PI * 1.58], [Math.PI * 1.68, Math.PI * 1.95]]) shopRow(0.93, 0.985, a0, a1, 7, '#f6f1e4', '#c9a24a');
            shopRow(0.83, 0.868, Math.PI * 0.62, Math.PI * 0.88, 4.2, '#f6f1e4', '#d9c27a');
            // 平台邊嵌進去的玻璃頂休息室（右前方兩間）：矮牆＋一道玻璃拱頂，夜裡裡面亮
            const lounge = (ta, tb) => {
                const fa = 0.935, fb = 0.99, fm = (fa + fb) / 2, nS = Math.max(1, Math.ceil((tb - ta) / 0.05)), dt = (tb - ta) / nS, hw = (fb - fa) / 2, K = 6, h0 = 1.8;
                for (let q = 0; q < nS; q++) {
                    const t0 = ta + q * dt, t1 = t0 + dt, tm = (t0 + t1) / 2, no = nrm(tm), nl = Math.hypot(no[0], no[1]);
                    let o2 = '';
                    for (const [f, n] of [[fa, [-no[0], -no[1], 0]], [fb, no]]) if (cam.vis(n)) o2 += S.poly([pt(f, t0, 0), pt(f, t1, 0), pt(f, t1, h0), pt(f, t0, h0)], S.shade('#efe8d6', n));
                    const rr = hw * Math.min(RX, RY) * 0.9;
                    for (let j = 0; j < K; j++) {
                        const p0 = j / K * Math.PI, p1 = (j + 1) / K * Math.PI, pm = (p0 + p1) / 2, n = [no[0] / nl * Math.cos(pm), no[1] / nl * Math.cos(pm), Math.sin(pm)];
                        if (!cam.vis(n)) continue;
                        o2 += S.poly([pt(fm + hw * Math.cos(p0), t0, h0 + rr * Math.sin(p0)), pt(fm + hw * Math.cos(p0), t1, h0 + rr * Math.sin(p0)), pt(fm + hw * Math.cos(p1), t1, h0 + rr * Math.sin(p1)), pt(fm + hw * Math.cos(p1), t0, h0 + rr * Math.sin(p1))], S.night ? '#ffe3a0' : S.shade('#a9cde4', n), ` stroke="${gold}" stroke-width="${f1(0.2 * cam.s)}"`);
                    }
                    const mp = pt(fm, tm, 0);
                    S.obj(cam.depth(mp[0], mp[1]), o2);
                }
            };
            lounge(Math.PI * 0.12, Math.PI * 0.34); lounge(-Math.PI * 0.03, Math.PI * 0.06);
            // 宮殿：三層圓鼓
            const m0 = Math.min(RX, RY) * 0.4, cyl = (r2, z0, z1, c, lit) => {
                const a = cam.pr(cx, cy, z0), b2 = cam.pr(cx, cy, z1), Rr = r2 * cam.s, ry = Rr * cam.sP;
                let o2 = `<path d="M${f1(a[0] - Rr)},${f1(a[1])}A${f1(Rr)},${f1(ry)} 0 0 0 ${f1(a[0] + Rr)},${f1(a[1])}L${f1(b2[0] + Rr)},${f1(b2[1])}A${f1(Rr)},${f1(ry)} 0 0 1 ${f1(b2[0] - Rr)},${f1(b2[1])}Z" fill="${g(c)}"/>`;
                // 一排拱窗（窗高大約一層的四成），夜裡一半亮
                let wn = '', wd = ''; const nW = Math.max(10, Math.round(r2 * 0.9)), zw0 = z0 + (z1 - z0) * 0.22, zw1 = z0 + (z1 - z0) * 0.62;
                for (let q = 0; q < nW; q++) { const t = (q + 0.5) / nW * Math.PI; if (!cam.vis([Math.cos(t), Math.sin(t), 0])) continue; const w2 = Math.PI / nW * 0.45, d4 = S.dpath([[cx + Math.cos(t - w2 / 2) * r2, cy + Math.sin(t - w2 / 2) * r2, zw0], [cx + Math.cos(t + w2 / 2) * r2, cy + Math.sin(t + w2 / 2) * r2, zw0], [cx + Math.cos(t + w2 / 2) * r2, cy + Math.sin(t + w2 / 2) * r2, zw1], [cx + Math.cos(t) * r2, cy + Math.sin(t) * r2, zw1 + (zw1 - zw0) * 0.18], [cx + Math.cos(t - w2 / 2) * r2, cy + Math.sin(t - w2 / 2) * r2, zw1]]); if (S.night && q % 2) wd += d4; else wn += d4; }
                o2 += `<path d="${wn}" fill="${S.night ? (lit || '#ffd98f') : g('#8fb0cc')}" stroke="none"/>` + (wd ? `<path d="${wd}" fill="#3a4a66" stroke="none"/>` : '');
                o2 += `<ellipse cx="${f1(b2[0])}" cy="${f1(b2[1])}" rx="${f1(Rr)}" ry="${f1(ry)}" fill="${g(mul(c, 0.94))}"/><ellipse cx="${f1(b2[0])}" cy="${f1(b2[1])}" rx="${f1(Rr)}" ry="${f1(ry)}" fill="none" stroke="${gold}" stroke-width="${f1(0.5 * cam.s)}"/>`;
                return o2;
            };
            const H0 = m0 * 0.42, z1a = 4.6 + H0, z2a = z1a + H0 * 0.8, z3a = z2a + H0 * 0.7;
            const TZ = [[1, 4.6, z1a, '#f4efe2'], [0.74, z1a, z2a, '#efe2c2'], [0.52, z2a, z3a, '#f6f2ea']];
            let pal = '';
            for (const [f, z0, z1, c] of TZ) pal += cyl(m0 * f, z0, z1, c);
            for (let q = 0; q < 4; q++) { const t = (q + 0.5) / 4 * Math.PI * 2, x = cx + Math.cos(t) * m0 * 0.63, y = cy + Math.sin(t) * m0 * 0.63; pal += B.domeShape(x, y, m0 * 0.07, 1, { z: z2a, glass: '#e7b84f', base: '#f6f2ea', ribs: 8, hi: '#fff3c0' }); }
            pal += B.domeShape(cx, cy, m0 * 0.34, 1.5, { z: z3a, glass: S.night ? '#f0c560' : '#d9b24a', base: '#f6f2ea', ribs: 12, hi: '#fff3c0', flat: 0.9 });
            // 玻璃尖冠：一圈細長的三角面
            let crown = '';
            for (let q = 0; q < 10; q++) { const t = q / 10 * Math.PI * 2, t2 = t + 0.32, rb = m0 * 0.36, rt = m0 * 0.2, zb = z3a + 0.5, zt = z3a + 0.5 + m0 * 0.9; const n = [Math.cos(t + 0.16), Math.sin(t + 0.16), 0.3]; if (!cam.vis(n)) continue; crown += S.poly([[cx + Math.cos(t) * rb, cy + Math.sin(t) * rb, zb], [cx + Math.cos(t2) * rb, cy + Math.sin(t2) * rb, zb], [cx + Math.cos(t + 0.16) * rt, cy + Math.sin(t + 0.16) * rt, zt]], S.night ? '#cfe6ff' : S.shade('#bcd6ea', n), ` stroke="${gold}" stroke-width="${f1(0.25 * cam.s)}"`); }
            const sp0 = cam.pr(cx, cy, z3a + m0 * 0.4), sp1 = cam.pr(cx, cy, z3a + m0 * 1.35);
            crown += `<path d="M${f1(sp0[0])},${f1(sp0[1])}L${f1(sp1[0])},${f1(sp1[1])}" stroke="${gold}" stroke-width="${f1(0.5 * cam.s)}"/>`;
            S.obj(cam.depth(cx, cy) + 3, pal + crown); tallMark(cx, cy, z3a + m0 * 1.4);
            // 設施照種類放
            const left = L.facs.slice(), take = (kind) => { const j = left.findIndex(f => kindOf2(f) === kind); return j < 0 ? null : left.splice(j, 1)[0]; };
            const tierPos = [[cx - m0 * 0.75, cy + m0 * 0.55, z1a * 0.6], [cx + m0 * 0.62, cy + m0 * 0.4, (z1a + z2a) / 2], [cx, cy, z3a + m0 * 1.2]];
            for (let q = 0; q < 3; q++) { const f = take('casino'); if (f) pinsW.push({ key: f.key, x: tierPos[q][0], y: tierPos[q][1], z: tierPos[q][2] }); }
            const hot = take('hotel');
            if (hot) { const p = pt(0.74, -0.15, 0), v = B.tower(p[0], p[1], 30, 20, 84 * HK, { glass: '#7f9fc0', frame: '#efe7da', tiers: [[1, 0.72], [0.86, 0.28]], crown: 'flat', podiumC: '#efe8d6' }); at(p[0], p[1], v); tallMark(p[0], p[1], v.top + 6); pinsW.push({ key: hot.key, x: p[0], y: p[1], z: 56 * HK }); }
            const dm = take('dome');
            if (dm) { const p = pt(0.68, Math.PI + 0.25, 0); S.obj(cam.depth(p[0], p[1]), B.domeShape(p[0], p[1], 22, 2, { glass: '#f4f1ea', base: '#e8e2d4', ribs: 7, flat: 0.55, hi: '#ffffff' }) + B.domeShape(p[0] + 12, p[1] + 9, 14, 1.6, { glass: '#efe9dc', base: '#e8e2d4', ribs: 6, flat: 0.5 })); pinsW.push({ key: dm.key, x: p[0], y: p[1], z: 8 }); }
            const gy = take('gym');
            if (gy) {   // 正前方：平台邊一道往下的大階梯、側牆上一扇紅色大門
                const t = Math.PI / 2, p = pt(0.97, t, 0), q2 = pt(0.84, t, 0), hw = 5;
                let st = ''; for (let j = 0; j < 6; j++) { const f0 = 0.84 + j * 0.022, z2 = -j * 0.7, a = pt(f0, t, z2), b2 = pt(f0 + 0.022, t, z2); st += S.poly([[a[0] - hw, a[1], z2], [a[0] + hw, a[1], z2], [b2[0] + hw, b2[1], z2], [b2[0] - hw, b2[1], z2]], g(j % 2 ? '#e3dac6' : '#f1ebdd')); }
                st += S.poly([[p[0] - 3, p[1], -4.5], [p[0] + 3, p[1], -4.5], [p[0] + 3, p[1], -11], [p[0] - 3, p[1], -11]], S.night ? '#c8283c' : g('#8f1f30'), ` stroke="${gold}" stroke-width="${f1(0.35 * cam.s)}"`);
                S.add('lot', st); pinsW.push({ key: gy.key, x: q2[0], y: q2[1], z: 0 });
            }
            left.forEach((f, j) => { const t = Math.PI * (1.15 + j * 0.24), p = pt(0.76, t, 0), r2 = { x0: p[0] - 16, y0: p[1] - 11, x1: p[0] + 16, y1: p[1] + 11 }; landmark(r2, f); });
            // 單軌：左後方一條高架從遠處接進平台邊的小站
            const t0 = Math.PI * 1.22, s0 = pt(1.0, t0, 0), dir = [Math.cos(t0) * 1.4 - 0.3, Math.sin(t0) * 0.9 - 0.6], dl = Math.hypot(dir[0], dir[1]), far = [s0[0] + dir[0] / dl * 420, s0[1] + dir[1] / dl * 420];
            let rl = '';
            for (let q = 1; q * 26 < 420; q++) { const x = s0[0] + dir[0] / dl * q * 26, y = s0[1] + dir[1] / dl * q * 26; rl += k.box(x - 0.9, y - 0.9, x + 0.9, y + 0.9, -46, 6, '#d8d2c4'); }
            const A1 = cam.pr(s0[0], s0[1], 7), A2 = cam.pr(far[0], far[1], 7), B1 = cam.pr(s0[0], s0[1], 5.6), B2 = cam.pr(far[0], far[1], 5.6);
            rl += `<path d="M${f1(B1[0])},${f1(B1[1])}L${f1(B2[0])},${f1(B2[1])}" stroke="${g('#8f8b83')}" stroke-width="${f1(3.2 * cam.s)}"/><path d="M${f1(A1[0])},${f1(A1[1])}L${f1(A2[0])},${f1(A2[1])}" stroke="${g('#ebe8e0')}" stroke-width="${f1(2.6 * cam.s)}"/>`;
            S.obj(cam.depth(s0[0], s0[1]) - 40, rl);
            // 單軌落地的車站：順著軌道的一棟長樓，玻璃窗帶＋白色弧形拱頂（半圓一條條），兩頭半圓山牆
            {
                const u = [dir[0] / dl, dir[1] / dl], v = [-u[1], u[0]], c = [s0[0] - u[0] * 13, s0[1] - u[1] * 13], Lh = 17, Wh = 7, zb = 7.2, rr = 5.6;
                const P2 = (a, b2, z) => [c[0] + u[0] * a + v[0] * b2, c[1] + u[1] * a + v[1] * b2, z];
                let o2 = '';
                for (const [n, A, B2] of [[[u[0], u[1], 0], [Lh, -Wh], [Lh, Wh]], [[-u[0], -u[1], 0], [-Lh, Wh], [-Lh, -Wh]], [[v[0], v[1], 0], [-Lh, Wh], [Lh, Wh]], [[-v[0], -v[1], 0], [Lh, -Wh], [-Lh, -Wh]]]) {
                    if (!cam.vis(n)) continue;
                    o2 += S.poly([P2(A[0], A[1], 0), P2(B2[0], B2[1], 0), P2(B2[0], B2[1], zb), P2(A[0], A[1], zb)], S.shade('#f1ece0', n));
                    const m = (a, z) => P2(A[0] + (B2[0] - A[0]) * a, A[1] + (B2[1] - A[1]) * a, z);
                    o2 += S.poly([m(0.06, zb * 0.32), m(0.94, zb * 0.32), m(0.94, zb * 0.78), m(0.06, zb * 0.78)], S.night ? '#ffe3a0' : g('#8fb0cc'), ' stroke="none"');
                }
                const K = 8;
                for (let j = 0; j < K; j++) {
                    const p0 = j / K * Math.PI, p1 = (j + 1) / K * Math.PI, pm = (p0 + p1) / 2, n = [v[0] * Math.cos(pm), v[1] * Math.cos(pm), Math.sin(pm)];
                    if (!cam.vis(n)) continue;
                    o2 += S.poly([P2(-Lh, Wh * Math.cos(p0), zb + rr * Math.sin(p0)), P2(Lh, Wh * Math.cos(p0), zb + rr * Math.sin(p0)), P2(Lh, Wh * Math.cos(p1), zb + rr * Math.sin(p1)), P2(-Lh, Wh * Math.cos(p1), zb + rr * Math.sin(p1))], j === 3 || j === 4 ? (S.night ? '#cfe6ff' : S.shade('#bcd6ea', n)) : S.shade('#f4f1ea', n));
                }
                for (const [sg, n] of [[1, [u[0], u[1], 0]], [-1, [-u[0], -u[1], 0]]]) { if (!cam.vis(n)) continue; o2 += S.poly(Array.from({ length: 9 }, (_, j) => P2(sg * Lh, Wh * Math.cos(j / 8 * Math.PI), zb + rr * Math.sin(j / 8 * Math.PI))), S.night ? '#ffe3a0' : S.shade('#bcd6ea', n), ` stroke="${gold}" stroke-width="${f1(0.25 * cam.s)}"`); }
                at(c[0], c[1], o2);
                const hp = []; for (const a2 of [-Lh, Lh]) for (const b2 of [-Wh, Wh]) for (const z of [0, zb]) hp.push(cam.pr(...P2(a2, b2, z))); for (const a2 of [-Lh, Lh]) hp.push(cam.pr(...P2(a2, 0, zb + rr)));
                S.occ.push({ h: k.hull(hp), d: cam.depth(c[0], c[1]) });   // 單軌車開進站裡就被擋住
            }
            liveCars.push([[far[0], far[1], 8], [s0[0], s0[1], 8]]);
        }

        // ---------- 象牙高地九片莊園（EST_ON）：整片地、西岸、公共街廓和直路、彎路、九家、林子 ----------
        //   公共地點照 layout 原本那幾格（格子裡被莊園蓋住的不畫）；其他空地全是林子（成片樹冠，只畫樹冠不畫樹幹）。
        //   佔位用一張 1.5 一格的世界座標格子：路、街廓、主宅、車道、院子佔的不種樹；莊園裡離地界多遠＝林帶寬。
        function estates() {
            const RWw = RW / U, bottom = L.g.bottom, h = RW / 2;
            const Wp = p => pw(p[0], p[1]);
            const toPlan = (x, y) => tall ? [y * U / DK, x * U] : [x * U, y * U];
            const keys = Object.keys(EST.P).filter(kk => L.facs.some(f => f.key === kk));
            const polysP = keys.map(kk => EST.P[kk]), polysW = polysP.map(pp => pp.map(Wp));
            const inEstP = (x, y) => polysP.findIndex(pp => pip([x, y], pp));
            const bxs = [[bx0, by0 - 80], [bx1, by0 - 80], [bx1, by1], [bx0, by1]].map(q => cam.inv(q[0], q[1]));
            const WX0 = Math.min(...bxs.map(p => p[0])) - 4, WX1 = Math.max(...bxs.map(p => p[0])) + 4, WY0 = Math.min(...bxs.map(p => p[1])) - 4, WY1 = Math.max(...bxs.map(p => p[1])) + 4;
            const CS = 1.5, GW = Math.ceil((WX1 - WX0) / CS), GH = Math.ceil((WY1 - WY0) / CS);
            const occ = new Uint8Array(GW * GH), est = new Int8Array(GW * GH).fill(-1);
            const gi = (x, y) => { const c = Math.floor((x - WX0) / CS), r = Math.floor((y - WY0) / CS); return c < 0 || r < 0 || c >= GW || r >= GH ? -1 : r * GW + c; };
            const cellRange = (x0, y0, x1, y1, fn) => { const c0 = Math.max(0, Math.floor((x0 - WX0) / CS)), c1 = Math.min(GW - 1, Math.floor((x1 - WX0) / CS)), r0 = Math.max(0, Math.floor((y0 - WY0) / CS)), r1 = Math.min(GH - 1, Math.floor((y1 - WY0) / CS)); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(r * GW + c, WX0 + (c + 0.5) * CS, WY0 + (r + 0.5) * CS); };
            const occRect = (x0, y0, x1, y1, m) => { m = m || 0; cellRange(x0 - m, y0 - m, x1 + m, y1 + m, i => { occ[i] = 1; }); };
            const occLine = (pts, hw) => { for (let q = 1; q < pts.length; q++) { const a = pts[q - 1], b = pts[q], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-9; cellRange(Math.min(a[0], b[0]) - hw, Math.min(a[1], b[1]) - hw, Math.max(a[0], b[0]) + hw, Math.max(a[1], b[1]) + hw, (i, x, y) => { const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)); if (Math.hypot(x - a[0] - dx * u, y - a[1] - dy * u) <= hw) occ[i] = 1; }); } };
            const occPoly = (poly, fn) => { const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]); cellRange(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (i, x, y) => { if (pip([x, y], poly)) fn(i); }); };
            polysW.forEach((pp, e) => occPoly(pp, i => { est[i] = e; }));
            // 莊園裡每一格離地界幾格（四鄰 BFS）
            const dist = new Uint8Array(GW * GH).fill(255), qu = new Int32Array(GW * GH); let qh = 0, qt = 0;
            for (let i = 0; i < GW * GH; i++) if (est[i] < 0) { dist[i] = 0; qu[qt++] = i; }
            while (qh < qt) {
                const i = qu[qh++], dd = dist[i] + 1; if (dd > 60) continue;
                const c = i % GW;
                if (c > 0 && dist[i - 1] > dd) { dist[i - 1] = dd; qu[qt++] = i - 1; }
                if (c < GW - 1 && dist[i + 1] > dd) { dist[i + 1] = dd; qu[qt++] = i + 1; }
                if (i >= GW && dist[i - GW] > dd) { dist[i - GW] = dd; qu[qt++] = i - GW; }
                if (i + GW < GW * GH && dist[i + GW] > dd) { dist[i + GW] = dd; qu[qt++] = i + GW; }
            }
            const SEA_Y = bottom - h - 2;
            const isLand = (x, y) => { const p = toPlan(x, y); return p[1] < SEA_Y && p[0] > EST.coastX(p[1]) + 4; };
            const lot = (x0, y0, x1, y1, z, c) => S.add('lot', S.poly(k.rect(x0, y0, x1, y1, z), g(c), ' stroke="none"'));
            const lotP = (pp, z, c) => S.add('lot', S.poly(pp.map(p => [p[0], p[1], z]), g(c), ' stroke="none"'));
            const ribbon = (pts, w, z, c, layer) => { const a = offsetLine(pts, w / 2, false), b = offsetLine(pts, -w / 2, false); S.add(layer || 'lot', S.poly(a.concat(b.slice().reverse()).map(p => [p[0], p[1], z]), g(c), ' stroke="none"')); };

            // 整片地（北、東拉到畫幅外）＋西岸：一條礁岩、一道白浪
            const E = bottom + h + 16, far = 2600;
            const coastS = smooth(EST.coast, false, 4).filter(p => p[1] < E);
            const landP = [[coastS[0][0], EST.y0 - far]].concat(coastS).concat([[EST.coastX(E), E], [EST.x1 + far, E], [EST.x1 + far, EST.y0 - far]]);
            S.add('ground', S.poly(landP.map(p => { const w = Wp(p); return [w[0], w[1], 0]; }), g('#86b65a')));
            const band = coastS.map(p => [p[0] + 8, p[1]]);
            S.add('ground', S.poly(coastS.concat(band.slice().reverse()).map(p => { const w = Wp(p); return [w[0], w[1], 0.02]; }), g(PAL.rock), ' stroke="none"'));
            S.add('ground', `<path d="M${coastS.map(p => { const w = Wp([p[0] - 5, p[1]]); return S.P(w[0], w[1], 0); }).join('L')}" fill="none" stroke="${S.night ? 'rgba(160,200,235,.45)' : 'rgba(255,255,255,.75)'}" stroke-width="${f1(0.6 * cam.s)}"/>`);
            let rk = ''; for (const p of alongPts(coastS, 22, 6)) { const w = Wp([p.x - 2 - R() * 4, p.y]), q = cam.pr(w[0], w[1], -0.3); rk += `<ellipse cx="${f1(q[0])}" cy="${f1(q[1])}" rx="${f1((1.2 + R() * 1.4) * cam.s)}" ry="${f1((0.7 + R() * 0.8) * cam.s)}" fill="${g(PAL.rockDk)}"/>`; }
            S.add('ground', rk);
            // 莊園的草地（修剪過、比野地亮）
            polysW.forEach(pp => S.add('ground', S.poly(pp.map(p => [p[0], p[1], 0.01]), g('#9ccd68'), ' stroke="none"')));

            // 公共地點照 layout 原本那幾格。連在一起的幾格（加上夾在三格中間的空格當綠地）是一個小鎮：
            //   鎮裡兩格公共地點中間一條直街；鎮的外圈一條轉角圓的環路（貼海那邊靠海岸路）；單獨一格的（拍賣會）只靠海岸路。
            //   其他沒被莊園蓋到的空格不蓋東西，全是林子（不再切成一格格街廓）
            const core = new Set(), what = {};
            const cov = c => { let n = 0; for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) if (inEstP(c.x0 + (c.x1 - c.x0) * (a + 0.5) / 6, c.y0 + (c.y1 - c.y0) * (b + 0.5) / 6) >= 0) n++; return n / 36; };
            for (const c of L.g.cells) { const key = L.byCell[c.id], f = key && !MANOR_KEYS[key] ? L.facs.find(x => x.key === key) : null; if (f) { core.add(c.id); what[c.id] = f; } }
            const cellAt = (i, j) => i >= 0 && j >= 0 && i < L.g.nx && j < L.g.ny ? L.cellAt(i, j) : null;
            const isCore = (i, j) => { const c = cellAt(i, j); return !!c && core.has(c.id); };
            const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            L.g.cells.filter(c => !core.has(c.id) && !L.byCell[c.id] && cov(c) < 0.08 && N4.filter(([a, b]) => isCore(c.i + a, c.j + b)).length >= 3).forEach(c => { core.add(c.id); what[c.id] = 'green'; });
            // 連通塊：兩格以上的才是鎮
            const town = new Map(); let tn = 0;
            for (const c of L.g.cells) {
                if (!core.has(c.id) || town.has(c.id)) continue;
                const st2 = [c], grp = []; town.set(c.id, tn);
                while (st2.length) { const q = st2.pop(); grp.push(q); for (const [a, b] of N4) { const n2 = cellAt(q.i + a, q.j + b); if (n2 && core.has(n2.id) && !town.has(n2.id)) { town.set(n2.id, tn); st2.push(n2); } } }
                if (grp.length < 2) grp.forEach(q => town.set(q.id, -1));
                tn++;
            }
            const inTown = c => c && core.has(c.id) && town.get(c.id) >= 0;
            const strips = [], rings = [];
            // 鎮裡的直街：相鄰兩格都是公共地點（綠地不切）
            for (const c of L.g.cells) {
                if (!inTown(c) || what[c.id] === 'green') continue;
                const e2 = cellAt(c.i + 1, c.j), s2 = cellAt(c.i, c.j + 1);
                if (inTown(e2) && what[e2.id] !== 'green') strips.push([c.x1, c.y0, c.x1, c.y1]);
                if (inTown(s2) && what[s2.id] !== 'green') strips.push([c.x0, c.y1, c.x1, c.y1]);
            }
            // 鎮的外圈：每格四條邊（順時針）抵銷掉相鄰的，剩下的接成一圈，拿掉貼海那幾段，轉角改成圓弧
            {
                const eg = new Map(), K2 = (x, y) => x + ',' + y;
                for (const c of L.g.cells) {
                    if (!inTown(c)) continue;
                    for (const [a, b] of [[[c.x0, c.y0], [c.x1, c.y0]], [[c.x1, c.y0], [c.x1, c.y1]], [[c.x1, c.y1], [c.x0, c.y1]], [[c.x0, c.y1], [c.x0, c.y0]]]) {
                        const rev = K2(...b) + '>' + K2(...a);
                        if (eg.has(rev)) eg.delete(rev); else eg.set(K2(...a) + '>' + K2(...b), [a, b]);
                    }
                }
                const from = new Map(); for (const [kk2, e2] of eg) from.set(K2(...e2[0]), e2);
                const used = new Set(), coastE = e2 => e2[0][1] >= bottom - 1 && e2[1][1] >= bottom - 1;
                for (const [, e0] of eg) {
                    if (used.has(e0)) continue;
                    const loop = []; let e2 = e0;
                    while (e2 && !used.has(e2)) { used.add(e2); loop.push(e2); e2 = from.get(K2(...e2[1])); }
                    // 從貼海那段後面開始走，貼海的段落切開
                    const s0 = loop.findIndex((q, i2) => coastE(loop[(i2 - 1 + loop.length) % loop.length]) && !coastE(q));
                    const ord = s0 > 0 ? loop.slice(s0).concat(loop.slice(0, s0)) : loop;
                    let cur = [];
                    const flush = () => { if (cur.length > 1) rings.push({ pts: cur, closed: false }); cur = []; };
                    for (const q of ord) { if (coastE(q)) { flush(); continue; } if (!cur.length) cur.push(q[0]); cur.push(q[1]); }
                    if (s0 < 0 && cur.length > 2 && K2(...cur[0]) === K2(...cur[cur.length - 1])) { cur.pop(); rings.push({ pts: cur, closed: true }); cur = []; }
                    flush();
                }
            }
            // 同一直線上的點併掉，轉角換成圓弧（外凸的轉大彎，內凹的小彎，直街接上去才不會斷）
            const roundPts = (pts, closed) => {
                const P0 = pts.filter((p, i2) => { if (!closed && (i2 === 0 || i2 === pts.length - 1)) return true; const a = pts[(i2 - 1 + pts.length) % pts.length], b = pts[(i2 + 1) % pts.length]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-6; });
                const out = [], n2 = P0.length;
                for (let i2 = 0; i2 < n2; i2++) {
                    const b = P0[i2];
                    if (!closed && (i2 === 0 || i2 === n2 - 1)) { out.push(b); continue; }
                    const a = P0[(i2 - 1 + n2) % n2], c = P0[(i2 + 1) % n2], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
                    const cr2 = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);   // 順時針走：>0 外凸
                    const r2 = Math.min(cr2 > 0 ? 70 : 26, la * 0.45, lc * 0.45), p1 = [b[0] + (a[0] - b[0]) / la * r2, b[1] + (a[1] - b[1]) / la * r2], p2 = [b[0] + (c[0] - b[0]) / lc * r2, b[1] + (c[1] - b[1]) / lc * r2];
                    for (let q = 0; q <= 6; q++) { const t = q / 6, u = 1 - t; out.push([u * u * p1[0] + 2 * u * t * b[0] + t * t * p2[0], u * u * p1[1] + 2 * u * t * b[1] + t * t * p2[1]]); }
                }
                return { pts: out, corners: P0 };
            };
            for (const [x0, y0, x1, y1] of strips) { const r = pr(x0 - h, y0 - h, x1 + h, y1 + h); RD.rect(r.x0, r.y0, r.x1, r.y1); occRect(r.x0, r.y0, r.x1, r.y1, 1); }
            const ringRuns = [];
            for (const rg of rings) {
                const rp = roundPts(rg.pts, rg.closed), wp = rp.pts.map(Wp);
                RD.curve(rg.closed ? wp.concat([wp[0]]) : wp, RWw, false, false, true); occLine(rg.closed ? wp.concat([wp[0]]) : wp, RWw / 2 + 1.2);
                const cs = rp.corners; for (let q = 1; q < cs.length + (rg.closed ? 1 : 0); q++) { const a = cs[q - 1], b = cs[q % cs.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 160) { const t0 = 75 / l; ringRuns.push([[a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], [b[0] - (b[0] - a[0]) * t0, b[1] - (b[1] - a[1]) * t0], l]); } }
            }
            { const r = pr(EST.coastX(bottom), bottom - h, EST.x1 + 700, bottom); RD.rect(r.x0, r.y0, r.x1, r.y1); occRect(r.x0, r.y0, r.x1, r.y1, 1.5); }
            liveCars.push([pw(EST.coastX(bottom) + 60, bottom), pw(EST.x1 - 60, bottom)]);
            strips.map(s2 => [[s2[0], s2[1]], [s2[2], s2[3]], Math.hypot(s2[2] - s2[0], s2[3] - s2[1])]).concat(ringRuns).sort((a, b) => b[2] - a[2]).slice(0, 6).forEach(s2 => liveCars.push([pw(s2[0][0], s2[0][1]), pw(s2[1][0], s2[1][1])]));
            let gn = 0;
            for (const c of L.g.cells) {
                if (!core.has(c.id)) continue;
                const r = blockOf(c), kd = what[c.id];
                occRect(r.x0, r.y0, r.x1, r.y1, 1);
                if (typeof kd === 'object') landmark(r, kd);
                else B.park(r, { fountain: !gn++ });
            }
            // 彎路：繞莊園、穿林子（私人路不畫中線）
            for (const rd of EST.roads) { const pts = smooth(rd.map(Wp), false, 5); RD.curve(pts, RWw, false, false, true); occLine(pts, RWw / 2 + 1.2); }
            // 林子裡的變化：幾個小湖（岸邊一圈淺色）、從路岔進去的林間步道
            for (const [lx, ly, lr, trail] of EST_LAKES) {
                const c = Wp(EST.at([lx, ly])), rr = rngOf(hashStr('lake|' + lx + ',' + ly)), pts = [];
                for (let q = 0; q < 9; q++) { const t = q / 9 * Math.PI * 2, f = 0.75 + rr() * 0.4; pts.push([c[0] + Math.cos(t) * lr * f * 1.25, c[1] + Math.sin(t) * lr * f]); }
                const sm = smooth(pts, true, 4);
                S.add('lot', S.poly(sm.map(p => [c[0] + (p[0] - c[0]) * 1.18, c[1] + (p[1] - c[1]) * 1.18, 0.02]), g('#b9d98a'), ' stroke="none"') + S.poly(sm.map(p => [p[0], p[1], 0.04]), S.night ? '#2a6aa6' : g('#5fb3dc'), ` stroke="${g('#e7efe0')}" stroke-width="${f1(0.4 * cam.s)}"`));
                occPoly(sm.map(p => [c[0] + (p[0] - c[0]) * 1.3, c[1] + (p[1] - c[1]) * 1.3]), i => { occ[i] = 1; });
                if (trail) { const tp = smooth(trail.map(p => Wp(EST.at(p))).concat([c]), false, 5); ribbon(tp, 1.8, 0.03, '#cdbf9f'); occLine(tp, 1.6); }
            }

            // 克特羅斯崖下的海灣：海色、岸邊一圈白浪
            const shoreW = smooth(EST_BAY.map(p => Wp(EST.at(p))), false, 5), mouth = [EST_BAY[EST_BAY.length - 1], EST_BAY[0]].map(p => Wp(EST.at([p[0] - 40, p[1]])));
            const bayW = shoreW.concat(mouth);
            {
                const sea0 = WATER[time] ? WATER[time][0] : '#2f6f9e', inS = area(bayW) > 0 ? 1 : -1;
                S.add('lot', S.poly(bayW.map(p => [p[0], p[1], 0.03]), sea0, ' stroke="none"') + `<path d="M${offsetLine(shoreW, -0.9 * inS, false).map(p => S.P(p[0], p[1], 0.05)).join('L')}" fill="none" stroke="${S.night ? 'rgba(160,200,235,.5)' : 'rgba(255,255,255,.85)'}" stroke-width="${f1(0.7 * cam.s)}" stroke-linecap="round"/>`);
                occPoly(bayW, i => { occ[i] = 1; }); occLine(shoreW, 3.5);   // 岸邊留一圈草地（樹冠才不會蓋住水面）
            }

            // 九家：地界照折點（墊高的兩家畫崖、其他一圈矮石牆），主宅照原本的畫法整棟放大（scaledView），車道、前庭、花圃、招牌院子
            const specs = keys.map(kk => EST_SPEC[kk] || {});
            const estZ = specs.map(sp => sp.z || 0);
            const XT = estExtras({ lot, lotP, ribbon, occRect, occLine, Wp, toPlan, bayW });
            const gravel = '#e9e1cf';
            keys.forEach((kk, e) => {
                const sp = specs[e], pp = polysW[e], Z0 = estZ[e];
                // 墊高的地（洛爾德最高、克特羅斯貼崖）：照地界整塊墊高，看得到的那幾面是石牆／岩壁
                if (Z0 > 0) {
                    let top = S.poly(pp.map(p => [p[0], p[1], Z0]), g(sp.rock ? '#56654a' : '#9ccd68'), ' stroke="none"'), jag = '';
                    const sgA = area(pp) > 0 ? 1 : -1;
                    for (let q = 0; q < pp.length; q++) {
                        const a2 = pp[q], b2 = pp[(q + 1) % pp.length], nn = [(b2[1] - a2[1]) * sgA, -(b2[0] - a2[0]) * sgA, 0]; if (!cam.vis(nn)) continue;
                        if (!sp.rock) { top = S.poly([[a2[0], a2[1], 0], [b2[0], b2[1], 0], [b2[0], b2[1], Z0], [a2[0], a2[1], Z0]], S.shade('#e2d6bc', nn)) + top; continue; }
                        // 岩壁：深灰黑、一層層岩層（上下三段深淺不同），崖頂一排參差的岩塊
                        const ZS = [0, 0.3, 0.62, 1], RC = ['#3a3537', '#4a4446', '#413c3e'];
                        let f2 = ''; for (let m = 0; m < 3; m++) f2 += S.poly([[a2[0], a2[1], Z0 * ZS[m]], [b2[0], b2[1], Z0 * ZS[m]], [b2[0], b2[1], Z0 * ZS[m + 1]], [a2[0], a2[1], Z0 * ZS[m + 1]]], S.shade(RC[m], nn), ' stroke="none"');
                        top = f2 + top;
                        const L2 = Math.hypot(b2[0] - a2[0], b2[1] - a2[1]), ln = Math.hypot(nn[0], nn[1]) || 1, ox = nn[0] / ln, oy = nn[1] / ln;
                        for (let t = 2 + R() * 2; t < L2 - 1; t += 2.6 + R() * 2.2) { const x = a2[0] + (b2[0] - a2[0]) * t / L2 - ox * 1.2, y = a2[1] + (b2[1] - a2[1]) * t / L2 - oy * 1.2, r2 = 0.8 + R() * 0.9, hh = 0.6 + R() * 1.6; jag += k.box(x - r2, y - r2 * 0.8, x + r2, y + r2 * 0.8, Z0 - 0.6, Z0 + hh, R() < 0.5 ? '#4a4446' : '#3a3537', '#5a5456'); }
                    }
                    S.add('lot', top);
                    if (jag) S.add('lot', jag);
                }
                // 地界：一圈矮石牆（大門那裡留口）；墊高的那兩家牆蓋在崖邊上（岩崖那家不圍）
                if (!sp.rock) {
                    const gw = Wp(EST.at(sp.gate || [0, 0]));
                    let wl = '';
                    const ring = pp.concat([pp[0]]);
                    for (const pt of alongPts(ring, 1.6)) {
                        if (Math.hypot(pt.x - gw[0], pt.y - gw[1]) < 5) continue;
                        const x0 = pt.x, y0 = pt.y, x1 = pt.x + pt.dx * 1.6, y1 = pt.y + pt.dy * 1.6, nx = -pt.dy * 0.35, ny = pt.dx * 0.35;
                        wl += S.dpath([[x0 + nx, y0 + ny, Z0 + 0.9], [x1 + nx, y1 + ny, Z0 + 0.9], [x1 - nx, y1 - ny, Z0 + 0.9], [x0 - nx, y0 - ny, Z0 + 0.9]]);
                    }
                    const ed = ring.map(p => S.P(p[0], p[1], Z0 + 0.45)).join('L');
                    S.add('lot', `<path d="M${ed}" fill="none" stroke="${g('#cfc4ab')}" stroke-width="${f1(0.9 * cam.s)}" stroke-linejoin="round"/><path d="${wl}" fill="${g('#efe7d4')}"/>`);
                }
                const ex = pp.map(p => p[0]), ey = pp.map(p => p[1]), ex0 = Math.min(...ex), ex1 = Math.max(...ex), ey0 = Math.min(...ey), ey1 = Math.max(...ey);
                let w = sp.w || 50, d = sp.d || 40, hs = sp.hs || 1.5;
                const bw = (ex1 - ex0) * 0.9, bh = (ey1 - ey0) * 0.9;
                if (w * hs > bw && d * hs <= bw && w * hs <= bh) { const t = w; w = d; d = t; }   // 手機直拿時窄長的地：主宅轉個方向放得下
                hs = Math.max(1, Math.min(hs, bw / w, bh / d));
                const VW2 = w * hs, VD2 = d * hs;
                const at2 = sp.at || [0.5, 0.5], fx = tall ? at2[1] : at2[0], fy = tall ? at2[0] : at2[1];
                const cx = Math.max(ex0 + VW2 / 2 + 3, Math.min(ex1 - VW2 / 2 - 3, ex0 + (ex1 - ex0) * fx)), cy = Math.max(ey0 + VD2 / 2 + 3, Math.min(ey1 - VD2 / 2 - 3, ey0 + (ey1 - ey0) * fy));
                const Vr = { x0: cx - VW2 / 2, y0: cy - VD2 / 2, x1: cx + VW2 / 2, y1: cy + VD2 / 2 };   // 放大後佔的地
                const Lr = { x0: cx - w / 2, y0: cy - d / 2, x1: cx + w / 2, y1: cy + d / 2 };          // 交給 Manors 的（放大前）
                const zh = Z0 + (sp.zh || 0);
                // 車道：大門 → 經過的點 → 前庭；前庭一塊碎石圓場，車道兩旁一排柏樹
                const gate = Wp(EST.at(sp.gate || [0, 0])), front = [cx, Vr.y1 + 2.5];
                const drive = sp.to ? [gate, Wp(EST.at(sp.to))] : [gate, [(gate[0] + front[0]) / 2 + (gate[1] - front[1]) * 0.12, (gate[1] + front[1]) / 2 + (front[0] - gate[0]) * 0.12], front];
                const dv = smooth(drive, false, 6);
                ribbon(dv, 3.6, Z0 + 0.04, gravel);
                occLine(dv, 2.8);
                if (!sp.to && !sp.lawn) {
                    const cr = Math.min(VW2 * 0.22, 9);
                    lotP(Array.from({ length: 22 }, (_, q) => [front[0] + Math.cos(q / 22 * Math.PI * 2) * cr, front[1] + 1 + Math.sin(q / 22 * Math.PI * 2) * cr * 0.6]), Z0 + 0.045, gravel);
                    lotP(Array.from({ length: 16 }, (_, q) => [front[0] + Math.cos(q / 16 * Math.PI * 2) * cr * 0.4, front[1] + 1 + Math.sin(q / 16 * Math.PI * 2) * cr * 0.24]), Z0 + 0.05, '#a6d470');
                    occRect(front[0] - cr - 1, front[1] - cr * 0.6, front[0] + cr + 1, front[1] + 2 + cr * 0.6);
                    if (!sp.noRow) for (const pt of alongPts(dv, 4.5, 3)) { if (Math.hypot(pt.x - front[0], pt.y - front[1]) < cr + 3 || Math.hypot(pt.x - gate[0], pt.y - gate[1]) < 6) continue; for (const sg of [-1, 1]) {
                        const tx = pt.x - pt.dy * 3.4 * sg, ty = pt.y + pt.dx * 3.4 * sg;
                        if (tx > Vr.x0 && tx < Vr.x1 && ty > Vr.y0 && ty < Vr.y1) continue;   // 車道擦過主宅那塊地時，不種在房子裡
                        B.trees.push({ x: tx, y: ty, r: 1.2, z: Z0, kind: 'conifer' }); } }
                    // 前庭兩側兩塊花圃（矮樹籬圍、中間一片花色）
                    const fw = Math.min(VW2 * 0.2, 12), fd = 5;
                    for (const sg of [-1, 1]) {
                        const x0 = sg < 0 ? front[0] - cr - 3 - fw : front[0] + cr + 3, r2 = { x0, y0: front[1] - 1, x1: x0 + fw, y1: front[1] - 1 + fd };
                        if (r2.x0 < Vr.x0 - 6 || r2.x1 > Vr.x1 + 6) continue;
                        lot(r2.x0, r2.y0, r2.x1, r2.y1, Z0 + 0.05, '#a6d470'); lot(r2.x0 + 1, r2.y0 + 1, r2.x1 - 1, r2.y1 - 1, Z0 + 0.06, sg < 0 ? '#e7a0b8' : '#f2d77a');
                        B.obj((r2.x0 + r2.x1) / 2, r2.y1, k.box(r2.x0, r2.y1 - 0.5, r2.x1, r2.y1, Z0, Z0 + 0.8, '#4f7d39'));
                        occRect(r2.x0, r2.y0, r2.x1, r2.y1, 0.5);
                    }
                }
                occRect(Vr.x0, Vr.y0, Vr.x1, Vr.y1, 2);
                const SV = scaledView(S, cx, cy, zh, hs), MNs = Manors(SV.S, SV.k, B, R, SV.cam, tall ? 0.7 : 1, SV);
                const xf = XT[MANOR_KEYS[kk].style]; if (xf) xf(Vr, pp, sp, { Z0, zh });
                const pn = MNs.draw(kk, Lr, zh, { bare: true });
                if (pn) { const px = SV.X(pn.x), py = SV.Y(pn.y), pz = SV.Z(pn.z); pinsW.push({ key: kk, x: px, y: py, z: pz }); tallMark(px, py, pz); }
            });

            // 林子：空地全種滿、莊園只種地界那一圈（克特羅斯整片密林）；樹冠成片畫
            // 野地的林子不是一整片：用一張很粗的雜訊挖出幾塊草坡（也省元件）；莊園林帶照地界往內量
            const NG = 46, nv = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
            const noise = (x, y) => { const a = Math.floor(x / NG), b = Math.floor(y / NG), u = x / NG - a, v = y / NG - b, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v); return (nv(a, b) * (1 - su) + nv(a + 1, b) * su) * (1 - sv) + (nv(a, b + 1) * (1 - su) + nv(a + 1, b + 1) * su) * sv; };
            const beltK = tall ? 1.4 : 1;
            const sp0 = 5.6, rowH = sp0 * 0.87;
            let row = 0;
            for (let y = WY0 + 2; y < WY1; y += rowH, row++) for (let x = WX0 + 2 + (row % 2) * sp0 / 2; x < WX1; x += sp0) {
                const jx = x + (R() - 0.5) * 1.8, jy = y + (R() - 0.5) * 1.8, i = gi(jx, jy);
                if (i < 0 || occ[i] || !isLand(jx, jy)) continue;
                const e = est[i];
                if (e >= 0 && specs[e].rock && dist[i] * CS < 7) continue;   // 岩崖那家：崖邊一圈光秃的岩頂，樹往裡種（不擋崖壁）
                if (e >= 0 && !specs[e].dense && dist[i] * CS > ((specs[e].belt || 8) + (specs[e].rock ? 7 : 0)) * beltK) { if (R() < 0.07) B.trees.push({ x: jx, y: jy, r: 2.1 + R() * 0.7, z: estZ[e] }); continue; }
                if (e < 0 && noise(jx, jy) > 0.64) { if (R() < 0.05) B.trees.push({ x: jx, y: jy, r: 2.4 + R() * 0.8, kind: R() < 0.4 ? 'conifer' : undefined }); continue; }
                B.trees.push({ x: jx, y: jy, r: 2.7 + R(), z: e >= 0 ? estZ[e] : 0, kind: R() < (e >= 0 ? 0.34 : 0.2) ? 'conifer' : undefined, dense: true, lt: true });
            }
        }
        // 九家各自的招牌院子（只在莊園版畫）：洛爾德的階梯花園＋中軸水道、蘭開斯特的賽道和機庫、維斯頓的雕像步道、白家的假山池、林家的花圃、克特羅斯的崖下碼頭
        function estExtras(o) {
            const { lot, lotP, ribbon, occRect, occLine, Wp } = o;
            const PR = (x0, y0, x1, y1) => { const a = EST.at([x0, y0]), b = EST.at([x1, y1]); return pr(a[0], a[1], b[0], b[1]); };   // 整區配置座標的長方形 → 世界
            const water = () => S.night ? '#2f7fbf' : g('#5fc0e8');
            const put = (x, y, v) => B.obj(x, y, v), H2 = v => v * HK;
            const hedgeBox = (r, z, hz, c) => k.box(r.x0, r.y0, r.x1, r.y0 + 0.5, z, hz, c) + k.box(r.x0, r.y1 - 0.5, r.x1, r.y1, z, hz, c) + k.box(r.x0, r.y0, r.x0 + 0.5, r.y1, z, hz, c) + k.box(r.x1 - 0.5, r.y0, r.x1, r.y1, z, hz, c);
            return {
                // 洛爾德：主宅那一階往下四層花園台地，中軸一條水道一路流到大門；兩邊花圃（矮樹籬圍邊、中間菱形花紋）、水道兩旁柏樹
                lorde(Vr, pp, sp, inf) {
                    const cp = [[Vr.x0, Vr.y0], [Vr.x1, Vr.y1]].map(p => o.toPlan(p[0], p[1]));
                    const top = Math.min(...EST.P.Lorde_Manor.map(p => p[1])) + 8, hy1 = Math.max(cp[0][1], cp[1][1]) + 14;
                    const X0 = 470, X1 = 754, CX = 612, t1 = 456, n = 4, Zb = inf.Z0, Zh = inf.zh;
                    const terr = (ya, yb, z, c) => { const r = pr(X0, ya, X1, yb); let s2 = S.poly(k.rect(r.x0, r.y0, r.x1, r.y1, z), g(c)); for (const f of k.FACES(r.x0, r.y0, r.x1, r.y1, Zb, z)) if (cam.vis(f.n)) s2 += S.poly(f.p, S.shade('#e9dfc8', f.n)); S.add('lot', s2); return r; };
                    terr(top, hy1, Zh, '#97cb62');   // 主宅那一階（最高）
                    const t0 = hy1;
                    if (t1 - t0 < 60) return;
                    for (let q = 0; q < n; q++) {
                        const ya = t0 + (t1 - t0) * q / n, yb = t0 + (t1 - t0) * (q + 1) / n, z = Zh - (Zh - Zb - 0.4) * (q + 1) / n;
                        terr(ya, yb, z, q % 2 ? '#9fd06a' : '#97cb62');
                        const cw = pr(CX - 13, ya, CX + 13, yb), wt = pr(CX - 8, ya + 2, CX + 8, yb - 2);
                        lot(cw.x0, cw.y0, cw.x1, cw.y1, z + 0.04, '#f1ebdd');
                        S.add('lot', S.poly(k.rect(wt.x0, wt.y0, wt.x1, wt.y1, z + 0.07), water(), ' stroke="none"'));
                        for (const [a2, b2] of [[X0 + 12, CX - 26], [CX + 26, X1 - 12]]) {
                            const bd = pr(a2, ya + 12, b2, yb - 12); if (bd.x1 - bd.x0 < 3 || bd.y1 - bd.y0 < 3) continue;
                            lot(bd.x0, bd.y0, bd.x1, bd.y1, z + 0.04, '#b5dc80');
                            const mx = (bd.x0 + bd.x1) / 2, my = (bd.y0 + bd.y1) / 2;
                            lotP([[mx, bd.y0 + 1.2], [bd.x1 - 1.2, my], [mx, bd.y1 - 1.2], [bd.x0 + 1.2, my]], z + 0.06, '#7fb257');
                            lotP([[mx, my - (bd.y1 - bd.y0) * 0.18], [mx + (bd.x1 - bd.x0) * 0.18, my], [mx, my + (bd.y1 - bd.y0) * 0.18], [mx - (bd.x1 - bd.x0) * 0.18, my]], z + 0.07, q % 2 ? '#e7a0b8' : '#f2d77a');
                            put(mx, my, hedgeBox(bd, z, z + 0.8, '#4f7d39'));
                            for (const [px, py] of [[bd.x0, bd.y0], [bd.x1, bd.y0], [bd.x0, bd.y1], [bd.x1, bd.y1]]) B.trees.push({ x: px, y: py, r: 1.1, z, kind: 'conifer' });
                        }
                        // 往上一階的台階（水道兩邊各一道）
                        for (const sx of [CX - 20, CX + 20]) { const st = pr(sx - 5, ya - 4, sx + 5, ya + 4), zu = q ? Zh - (Zh - Zb - 0.4) * q / n : Zh; let sb = ''; for (let m = 0; m < 3; m++) sb += k.box(st.x0, st.y0, st.x1, st.y1, Zb, z + (zu - z) * (1 - m / 3), m % 2 ? '#e6dcc6' : '#f1ebdd'); put((st.x0 + st.x1) / 2, (st.y0 + st.y1) / 2 + 0.5, sb); }
                    }
                    const all2 = pr(X0, top, X1, t1); occRect(all2.x0, all2.y0, all2.x1, all2.y1, 1.5);
                },
                // 卡萊爾：城堡前面一大片剪成條紋的草坪（深淺兩種綠一條條），兩邊一排柏樹，中間碎石車道
                carlisle(Vr, pp, sp) {
                    const cx = (Vr.x0 + Vr.x1) / 2, y0 = Vr.y1 - (Vr.y1 - Vr.y0) * 0.17, fy = Math.max(...pp.filter(p => Math.abs(p[0] - cx) < (Vr.x1 - Vr.x0)).map(p => p[1]).concat([Vr.y1 + 8])), y1 = fy - 6, hw = (Vr.x1 - Vr.x0) * 0.5;
                    if (y1 - y0 < 6) return;
                    lot(cx - hw, y0, cx + hw, y1, 0.035, '#8cc65a');
                    let st = ''; for (let y = y0 + 0.4, m = 0; y < y1 - 0.4; y += 2.4, m++) if (m % 2) st += S.dpath(k.rect(cx - hw + 0.6, y, cx + hw - 0.6, Math.min(y + 2.4, y1 - 0.4), 0.045));
                    S.add('lot', `<path d="${st}" fill="${g('#a9dc78')}"/>`);
                    lot(cx - 1.8, y0, cx + 1.8, fy, 0.05, '#e9e1cf');
                    for (let y = y0 + 1.5; y < y1 - 1; y += 3) for (const sg of [-1, 1]) B.trees.push({ x: cx + sg * (hw + 1.6), y, r: 1.25, kind: 'conifer' });
                    for (const sg of [-1, 1]) for (let y = y0 + 3; y < y1 - 2; y += 6) B.trees.push({ x: cx + sg * 4.2, y, r: 0.9, kind: 'conifer' });
                    occRect(cx - hw - 3, y0, cx + hw + 3, y1 + 1);
                },
                // 蘭開斯特：另一塊放賽道（S 彎＋髮夾、紅白路緣）和低的機庫
                lancaster() {
                    const loop = smooth([[100, 40], [200, 20], [290, 40], [300, 90], [250, 110], [230, 160], [180, 190], [110, 180], [80, 130], [120, 90]].map(p => Wp(EST.at(p))), true, 6);
                    const a = offsetLine(loop, 2.1, true), b = offsetLine(loop, -2.1, true);
                    S.add('lot', `<path d="M${a.map(p => S.P(p[0], p[1], 0.05)).join('L')}ZM${b.slice().reverse().map(p => S.P(p[0], p[1], 0.05)).join('L')}Z" fill="${g('#4a4d52')}" fill-rule="evenodd"/>`);
                    const kerb = pp => `M${pp.map(p => S.P(p[0], p[1], 0.08)).join('L')}Z`;
                    S.add('mark', `<path d="${kerb(a)}${kerb(b)}" fill="none" stroke="#f4f1ea" stroke-width="${f1(0.6 * cam.s)}"/><path d="${kerb(a)}${kerb(b)}" fill="none" stroke="${g('#d23a2f')}" stroke-width="${f1(0.6 * cam.s)}" stroke-dasharray="${f1(1.6 * cam.s)} ${f1(1.6 * cam.s)}"/>`);
                    occLine(loop.concat([loop[0]]), 3.2);
                    const hg = PR(250, -62, 372, -30), ap = PR(240, -30, 380, -18);
                    lot(ap.x0, ap.y0, ap.x1, ap.y1, 0.04, '#d0ccc2');
                    const bf = k.boxF(hg.x0, hg.y0, hg.x1, hg.y1, 0, H2(4.2), '#dfe3e6', null);
                    let s = bf.s; for (const f of bf.seen) if (f.n[1] > 0 || f.n[0] > 0) s += S.poly(k.onFace(f, 0.12, 0.88, 0.05, 0.8), g('#9aa3ab'), ' stroke="none"');
                    s += k.roof(hg.x0, hg.y0, hg.x1, hg.y1, H2(4.2), H2(1.6), 0.05, (hg.x1 - hg.x0) >= (hg.y1 - hg.y0) ? 'x' : 'y', 'gable', '#a7b0b8', '#dfe3e6');
                    put((hg.x0 + hg.x1) / 2, (hg.y0 + hg.y1) / 2, s); k.shadow(hg.x0, hg.y0, hg.x1, hg.y1, H2(5));
                    occRect(hg.x0, hg.y0, hg.x1, ap.y1 > hg.y1 ? ap.y1 : hg.y1, 2); occRect(ap.x0, ap.y0, ap.x1, ap.y1, 1);
                },
                // 維斯頓：主宅前那條車道兩旁一排雕像（白石像＋座），旁邊一片宴會草坪
                weston(Lr, pp, sp) {
                    const gate = Wp(EST.at(sp.gate)), fr = [(Lr.x0 + Lr.x1) / 2, Lr.y1 + 1.6], L2 = Math.hypot(gate[0] - fr[0], gate[1] - fr[1]);
                    if (L2 < 8) return;
                    const ux = (gate[0] - fr[0]) / L2, uy = (gate[1] - fr[1]) / L2;
                    for (let t = 6; t < L2 - 4; t += 7) for (const sg of [-1, 1]) { const x = fr[0] + ux * t - uy * 4.2 * sg, y = fr[1] + uy * t + ux * 4.2 * sg; put(x, y, k.box(x - 0.6, y - 0.6, x + 0.6, y + 0.6, 0, 1.1, '#e6dcc6') + k.box(x - 0.3, y - 0.3, x + 0.3, y + 0.3, 1.1, 2.6, '#f8f4ea')); }
                    const bx = fr[0] + ux * L2 * 0.5 + uy * 13, by = fr[1] + uy * L2 * 0.5 - ux * 13;
                    const pts = Array.from({ length: 20 }, (_, q) => [bx + Math.cos(q / 20 * Math.PI * 2) * 8, by + Math.sin(q / 20 * Math.PI * 2) * 5.5]);
                    lotP(pts, 0.04, '#b5e08a'); occRect(bx - 9, by - 6.5, bx + 9, by + 6.5);
                },
                // 白家：主宅西邊一座假山池（不規則水池、一堆灰石、小涼亭）
                bai(Lr) {
                    const c = Wp(EST.at([1812, 610])), px = c[0], py = c[1];
                    const pond = smooth([[px - 10, py], [px - 5, py - 5], [px + 3, py - 4.5], [px + 9, py - 1], [px + 6, py + 4.5], [px - 4, py + 4]], true, 5);
                    S.add('lot', S.poly(pond.map(p => [p[0], p[1], 0.05]), water(), ` stroke="${g('#d8d2c4')}" stroke-width="${f1(0.4 * cam.s)}"`));
                    for (const [ox, oy, hh] of [[-9, -5, 2.6], [-6, -6.5, 3.8], [-3, -6, 2], [8, -4, 3], [10, 2, 2.2], [-10, 4, 1.8], [2, 6, 1.4]]) { const x = px + ox, y = py + oy, r = 1 + (hh / 4); put(x, y, k.box(x - r, y - r * 0.7, x + r, y + r * 0.7, 0, hh, '#8f8f8a', '#a3a39d') + k.box(x - r * 0.5, y - r * 0.4, x + r * 0.4, y + r * 0.3, hh, hh + 1, '#a3a39d')); }
                    const gx = px + 4, gy = py + 9;
                    let pv = ''; for (const [ox, oy] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) pv += k.box(gx + ox - 0.2, gy + oy - 0.2, gx + ox + 0.2, gy + oy + 0.2, 0, 2.4, '#7a3a2a');
                    pv += k.roof(gx - 2.4, gy - 2.4, gx + 2.4, gy + 2.4, 2.4, 1.6, 0.1, 'x', 'hip', '#4a4f58', '#7a3a2a');
                    put(gx, gy, pv);
                    occRect(px - 12, py - 9, px + 12, gy + 4);
                },
                // 林家：主宅西邊沿海一整排修得整整齊齊的花圃（矮樹籬方格、中間一棵剪圓的柏樹），碎石走道，沒人走過
                lin() {
                    const gz = PR(-210, 636, 180, 718); lot(gz.x0, gz.y0, gz.x1, gz.y1, 0.03, '#e9e1cf'); occRect(gz.x0, gz.y0, gz.x1, gz.y1, 1);
                    const nx = 5, ny = 2;
                    for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
                        const x0 = -210 + (390 / nx) * a + 8, x1 = -210 + (390 / nx) * (a + 1) - 8, y0 = 636 + (82 / ny) * b + 6, y1 = 636 + (82 / ny) * (b + 1) - 6, bd = PR(x0, y0, x1, y1);
                        lot(bd.x0, bd.y0, bd.x1, bd.y1, 0.05, '#a6d470');
                        put((bd.x0 + bd.x1) / 2, (bd.y0 + bd.y1) / 2, hedgeBox(bd, 0, 0.9, '#4f7d39'));
                        B.trees.push({ x: (bd.x0 + bd.x1) / 2, y: (bd.y0 + bd.y1) / 2, r: 1.2, kind: 'conifer' });
                    }
                },
                // 克特羅斯：石堡往下一條小徑到崖邊，鑿在崖壁上的石階下到崖腳，一座木碼頭伸進海灣、一艘小船；崖腳一排黑礁石
                ktros(Vr, pp, sp, inf) {
                    const Zp = inf.Z0, cape = Wp(EST.at([-212, -176])), sea2 = Wp(EST.at([-232, -116]));
                    const path = smooth([[(Vr.x0 + Vr.x1) / 2 - 2, Vr.y1 + 1], Wp(EST.at([-170, -200])), cape], false, 6);
                    ribbon(path, 2, Zp + 0.05, '#8f8a80'); occLine(path, 2.2);
                    const dx = sea2[0] - cape[0], dy = sea2[1] - cape[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx2 = -uy * 1.2, ny2 = ux * 1.2;
                    let s2 = '';
                    const nSt = 7; for (let m = 0; m < nSt; m++) { const x = cape[0] + ux * m * 1.2, y = cape[1] + uy * m * 1.2; s2 += k.box(x - 1.1, y - 1.1, x + 1.1, y + 1.1, 0, Zp * (1 - m / nSt) + 0.2, m % 2 ? '#6d6862' : '#7d776f'); }   // 崖壁上鑿出來的石階
                    const st = [cape[0] + ux * nSt * 1.2, cape[1] + uy * nSt * 1.2];
                    for (let t = 1; t < l - nSt * 1.2; t += 2.6) { const x = st[0] + ux * t, y = st[1] + uy * t; for (const sg of [-1, 1]) s2 += k.box(x + nx2 * sg - 0.25, y + ny2 * sg - 0.25, x + nx2 * sg + 0.25, y + ny2 * sg + 0.25, -2, 0.35, '#4a3a2a'); }
                    s2 += S.poly([[st[0] + nx2, st[1] + ny2, 0.35], [sea2[0] + nx2, sea2[1] + ny2, 0.35], [sea2[0] - nx2, sea2[1] - ny2, 0.35], [st[0] - nx2, st[1] - ny2, 0.35]], g('#9a7a56'));
                    const bxp = sea2[0] + nx2 * 3.2 - ux * 2.5, byp = sea2[1] + ny2 * 3.2 - uy * 2.5;
                    s2 += k.box(bxp - 2.6, byp - 1, bxp + 2.6, byp + 1, -0.4, 0.45, '#f4f2ec', '#e2ddd2') + k.box(bxp - 0.7, byp - 0.55, bxp + 1, byp + 0.55, 0.45, 1.4, '#e2ddd2', '#7f93a6');
                    put((cape[0] + sea2[0]) / 2, (cape[1] + sea2[1]) / 2 + 3, s2);
                    // 崖腳泡在海裡的那段：一排黑礁石＋白浪
                    let rk = '';
                    for (const pt of alongPts(pp.concat([pp[0]]), 2.4)) { if (!pip([pt.x, pt.y], o.bayW)) continue; const q = cam.pr(pt.x - 1.2 + R() * 2.4, pt.y + 0.6 + R() * 1.8, 0.05); rk += `<ellipse cx="${f1(q[0])}" cy="${f1(q[1])}" rx="${f1((0.9 + R() * 1.3) * cam.s)}" ry="${f1((0.5 + R() * 0.7) * cam.s)}" fill="${g('#2f2b2d')}" stroke="${S.night ? 'rgba(160,200,235,.45)' : 'rgba(255,255,255,.8)'}" stroke-width="${f1(0.25 * cam.s)}"/>`; }
                    S.add('lot', rk);
                },
            };
        }

        // ---------- 放 ----------
        let aSta = null; const dFree = [];
        if (EST_ON) estates();
        else for (const c of all) {
            const r = blockOf(c), key = c.inside ? L.byCell[c.id] : null;
            const f = key ? L.facs.find(x => x.key === key) : null;
            if (sky) continue;
            if (f && id === 'A' && sea && kindOf2(f) === 'station') { aSta = f; fill(r, true); continue; }
            if (f && id === 'D' && MANOR_KEYS[f.key]) {   // 九家本家：一家一塊地、一根圖釘
                S.add('lot', `<path d="${B.R4(r.x0, r.y0, r.x1, r.y1)}" fill="${g(PAL.sidewalk)}"/>`);
                const pn = MN.draw(f.key, { x0: r.x0 + 1.4, y0: r.y0 + 1.4, x1: r.x1 - 1.4, y1: r.y1 - 1.4 });
                if (pn) { pinsW.push({ key: f.key, x: pn.x, y: pn.y, z: pn.z }); tallMark(pn.x, pn.y, pn.z); }
                continue;
            }   // 轉運站搬到海邊（照參考圖），那一格照一般街廓
            if (f) landmark(r, f);
            else if (id === 'D' && c.inside) dFree.push(r);
            else fill(r, c.inside);
        }
        // 象牙高地：區裡空的格子第二塊是高爾夫、第四塊是馬場，其他都是大宅
        dFree.forEach((r, j) => { if (j === 1) DX.golf(r); else if (j === 3) DX.ring(r); else fill(r, true); });
        if (sky) skyPlatform();
        const WC = WATER[time];
        // 運河（C）：路面那條換成石岸＋水，直的路過河變成橋
        if (canalY != null) {
            const st = pr(-4 * pxs, canalY - RW / 2, VW + 4 * pxs, canalY + RW / 2), wt = pr(-4 * pxs, canalY - RW / 2 + 3, VW + 4 * pxs, canalY + RW / 2 - 3);
            S.add('mark', `<path d="${S.dpath(k.rect(st.x0, st.y0, st.x1, st.y1, 0))}" fill="${g('#b9b2a3')}"/><path d="${S.dpath(k.rect(wt.x0, wt.y0, wt.x1, wt.y1, -1.2))}" fill="${WC[0]}"/>`);
            for (const x of L.g.xs.slice(1, -1)) {
                const bd = pr(x - RW / 2 + 2, canalY - RW / 2 - 1, x + RW / 2 - 2, canalY + RW / 2 + 1), c = [(bd.x0 + bd.x1) / 2, (bd.y0 + bd.y1) / 2];
                const along = tall ? 'x' : 'y';   // 橋面沿著直的路
                let sb = S.poly(k.rect(bd.x0, bd.y0, bd.x1, bd.y1, 0.35), g(PAL.asphalt));
                if (along === 'y') sb += k.box(bd.x0, bd.y0, bd.x0 + 0.5, bd.y1, 0.35, 1.3, '#e8e2d4') + k.box(bd.x1 - 0.5, bd.y0, bd.x1, bd.y1, 0.35, 1.3, '#e8e2d4');
                else sb += k.box(bd.x0, bd.y0, bd.x1, bd.y0 + 0.5, 0.35, 1.3, '#e8e2d4') + k.box(bd.x0, bd.y1 - 0.5, bd.x1, bd.y1, 0.35, 1.3, '#e8e2d4');
                S.obj(cam.depth(c[0], c[1]) - 30, sb);
            }
        }
        // 海（D、F）：最下面那條路外面一條濱海步道、行道樹、岸壁，再出去是海；整張底色也是海（不會露黑角）
        let seaBg = '';
        if (sky) seaBg = `<rect x="-99999" y="-99999" width="199999" height="199999" fill="${WC[0]}"/>`;   // 天城：整張底是海（平台在 skyPlatform 畫）
        if (sea) {
            const SX0 = EST_ON ? EST.coastX(L.g.bottom) - 2 : -14 * pxs, SX1 = EST_ON ? EST.x1 + 700 : VW + 14 * pxs;   // 莊園版：西邊從海岸開始、東邊拉到畫幅外
            const E = L.g.bottom + RW / 2 + 16, half = pr(SX0, L.g.bottom, SX1, L.g.bottom + RW / 2), walk = pr(SX0, L.g.bottom + RW / 2, SX1, E);
            S.add('lot', `<path d="${S.dpath(k.rect(half.x0, half.y0, half.x1, half.y1, 0))}" fill="${g(PAL.asphalt)}"/><path d="${S.dpath(k.rect(walk.x0, walk.y0, walk.x1, walk.y1, 0))}" fill="${g(id === 'D' ? '#6f9e4c' : PAL.sidewalk)}"/>`);
            const a = pw(SX0, E), b = pw(SX1, E), sr = pr(SX0, E, SX1, VH + 30 * pys);
            S.add('ground', `<path d="${S.dpath(k.rect(sr.x0, sr.y0, sr.x1, sr.y1, -8))}" fill="${WC[0]}"/>`);
            if (id === 'D') {   // 岩岸：不規則的岩壁一段段往下，岸邊一排石頭
                let cl = '', rk = '';
                for (let x = SX0; x < SX1; x += 18) {
                    const j1 = 2 + R() * 5, j2 = 2 + R() * 5, p0 = pw(x, E + j1), p1 = pw(x + 18, E + j2);
                    cl += S.poly([[p0[0], p0[1], 0], [p1[0], p1[1], 0], [p1[0], p1[1], -8], [p0[0], p0[1], -8]], g(R() < 0.5 ? PAL.rock : PAL.rockDk), ' stroke="none"');
                    const r0 = pw(x + 9, E + 9 + R() * 6), q = cam.pr(r0[0], r0[1], -8);
                    rk += `<ellipse cx="${f1(q[0])}" cy="${f1(q[1])}" rx="${f1((1.6 + R() * 1.6) * cam.s)}" ry="${f1((0.9 + R()) * cam.s)}" fill="${g(PAL.rockDk)}"/>`;
                }
                S.add('lot', cl); S.add('ground', rk);
                // 遊艇港的防波堤：整區偏右那段海上
                const mx = VW * 0.66, mc = pw(mx, E + 46), arm = [];
                for (let q = 0; q <= 12; q++) { const t = q / 12 * Math.PI * 0.85; arm.push(pw(mx - Math.cos(t) * 150, E + Math.sin(t) * 120)); }
                const L2 = offsetLine(arm, 2.6, false), R2 = offsetLine(arm, -2.6, false), poly = z => L2.concat(R2.slice().reverse()).map(p => [p[0], p[1], z]);
                S.add('lot', S.poly(poly(-8), g(PAL.rockDk)) + S.poly(poly(-4.5), g(PAL.rock), ` stroke="${S.night ? 'rgba(160,200,235,.5)' : 'rgba(255,255,255,.7)'}" stroke-width="${f1(0.5 * cam.s)}"`));
                let pont = '', yt = '';
                for (let q = 0; q < 4; q++) { const x = mx - 110 + q * 60, a2 = pw(x, E), b2 = pw(x, E + 70); pont += S.dpath([[a2[0] - 0.8, a2[1] - 0.8, -7.6], [b2[0] - 0.8, b2[1] - 0.8, -7.6], [b2[0] + 0.8, b2[1] + 0.8, -7.6], [a2[0] + 0.8, a2[1] + 0.8, -7.6]]); for (let w2 = 0; w2 < 3; w2++) { const yp = pw(x + 18, E + 14 + w2 * 20), qq = cam.pr(yp[0], yp[1], -8); yt += `<path d="M${f1(qq[0] - 6)},${f1(qq[1])}q6,-2 12,0q-6,1.8 -12,0Z" fill="${g('#fbfbf7')}" stroke="${g('#7d8794')}" stroke-width=".25"/>`; } }
                S.add('lot', `<path d="${pont}" fill="${g('#efece4')}"/>` + yt);
                // 沿岸高架軌道：柱子＋軌道面，上面跑一列車
                let rl = ''; const za = 10;
                for (let x = SX0; x <= SX1; x += 40) { const q = pw(x, E - 6); rl += k.box(q[0] - 0.9, q[1] - 0.9, q[0] + 0.9, q[1] + 0.9, 0, za, '#d8d2c4'); }
                const r0 = pw(SX0, E - 6), r1 = pw(SX1, E - 6), A1 = cam.pr(r0[0], r0[1], za + 1), A2 = cam.pr(r1[0], r1[1], za + 1), B1 = cam.pr(r0[0], r0[1], za - 0.4), B2 = cam.pr(r1[0], r1[1], za - 0.4);
                rl += `<path d="M${f1(B1[0])},${f1(B1[1])}L${f1(B2[0])},${f1(B2[1])}" stroke="${g('#8f8b83')}" stroke-width="${f1(3.4 * cam.s)}"/><path d="M${f1(A1[0])},${f1(A1[1])}L${f1(A2[0])},${f1(A2[1])}" stroke="${g('#ebe8e0')}" stroke-width="${f1(2.8 * cam.s)}"/>`;
                if (S.lamps) rl += `<path d="M${f1(A1[0])},${f1(A1[1])}L${f1(A2[0])},${f1(A2[1])}" stroke="#fff0c4" stroke-width="${f1(0.9 * cam.s)}" stroke-dasharray="1 5"/>`;
                S.obj(cam.depth((r0[0] + r1[0]) / 2, (r0[1] + r1[1]) / 2) + 5, rl);
                liveCars.unshift([[r0[0], r0[1], za + 1.5], [r1[0], r1[1], za + 1.5]]);
            } else S.add('lot', S.poly([[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], -8], [a[0], a[1], -8]], g(PAL.seawallDk), ` stroke="${S.night ? 'rgba(160,200,235,.5)' : 'rgba(255,255,255,.7)'}" stroke-width="${f1(0.6 * cam.s)}"`));
            if (id === 'A' && aSta) {   // 日暉區的轉運站：岸邊伸出去的一座站台、葉子形的玻璃大頂、高架軌道沿岸進站再兩條跨海出去（照參考圖）
                const sx = VW * 0.68, pier = pr(sx - 230, E - 4, sx + 230, E + 150);
                let pb = S.poly(k.rect(pier.x0, pier.y0, pier.x1, pier.y1, 0), g('#cfcac0'));
                for (const f of k.FACES(pier.x0, pier.y0, pier.x1, pier.y1, -8, 0)) if (cam.vis(f.n)) pb += S.poly(f.p, S.shade(PAL.seawallDk, f.n));
                S.add('lot', pb);
                const along = (pier.x1 - pier.x0) >= (pier.y1 - pier.y0) ? 'x' : 'y', pc = [(pier.x0 + pier.x1) / 2, (pier.y0 + pier.y1) / 2];
                const Lh = (along === 'x' ? pier.x1 - pier.x0 : pier.y1 - pier.y0) * 0.46, Wh = (along === 'x' ? pier.y1 - pier.y0 : pier.x1 - pier.x0) * 0.34;
                const P2 = (u, v, z2) => along === 'x' ? [pc[0] + u, pc[1] + v, z2] : [pc[0] + v, pc[1] + u, z2];
                // 站體：低的一長條、一圈玻璃
                const hb = along === 'x' ? k.boxF(pc[0] - Lh * 0.7, pc[1] - Wh * 0.55, pc[0] + Lh * 0.7, pc[1] + Wh * 0.55, 0, 6, '#eef1f4', null) : k.boxF(pc[0] - Wh * 0.55, pc[1] - Lh * 0.7, pc[0] + Wh * 0.55, pc[1] + Lh * 0.7, 0, 6, '#eef1f4', null);
                let st = hb.s; for (const f of hb.seen) st += S.poly(k.onFace(f, 0.03, 0.97, 0.12, 0.85), S.night ? '#f3d9a0' : g('#a9cfe6'), ' stroke="none"');
                // 葉子形玻璃頂：兩頭尖、中間拱起，一條條肋
                const N2 = 28, lt = [], rt = [];
                const ridge = [];
                for (let q = 0; q <= N2; q++) { const tt = q / N2, u = (tt - 0.5) * 2 * Lh, hw2 = Wh * Math.pow(Math.sin(Math.PI * tt), 0.8), z2 = 7 + 9 * Math.sin(Math.PI * tt); lt.push(P2(u, -hw2, z2 - 2)); rt.push(P2(u, hw2, z2 - 2)); ridge.push(P2(u, 0, z2 + 3 * Math.sin(Math.PI * tt))); }
                // 兩片玻璃（中間一條脊往上拱），前緣一條金屬厚邊
                st += S.poly(lt.concat(ridge.slice().reverse()), S.night ? '#8fb2da' : g('#6f9ccc'), ` stroke="${g('#e8eef4')}" stroke-width="${f1(0.35 * cam.s)}"`);
                st += S.poly(ridge.concat(rt.slice().reverse()), S.night ? '#b7d2ee' : g('#9cc3e6'), ` stroke="${g('#e8eef4')}" stroke-width="${f1(0.35 * cam.s)}"`);
                const lo = rt.map(p => [p[0], p[1], p[2] - 1.4]);
                st += S.poly(rt.concat(lo.slice().reverse()), g('#d9dee3'), ' stroke="none"');
                let rib = ''; for (let q = 2; q < N2 - 1; q += 2) rib += `M${S.P(...lt[q])}L${S.P(...ridge[q])}L${S.P(...rt[q])}`;
                st += `<path d="${rib}" stroke="${g('#e8eef4')}" stroke-width="${f1(0.22 * cam.s)}" fill="none"/>`;
                S.obj(cam.depth(pc[0], pc[1]) + 2, st); k.shadow(pc[0] - 20, pc[1] - 10, pc[0] + 20, pc[1] + 10, 12);
                pinsW.push({ key: aSta.key, x: pc[0], y: pc[1], z: 12 });
                // 高架軌道：沿岸從左邊進站；兩條跨海往右、往下出去（柱子落到海裡）
                const zr = 9, E2 = pw(0, E - 10), rails = [[[pw(-14 * pxs, E - 10)[0], pw(-14 * pxs, E - 10)[1]], P2(-Lh, 0, zr)], [P2(Lh, -Wh * 0.3, zr), pw(VW + 14 * pxs, E + 140)], [P2(Lh * 0.6, Wh * 0.4, zr), pw(VW * 0.95, E + 420)]];
                for (const [ra, rb] of rails) {
                    const len = Math.hypot(rb[0] - ra[0], rb[1] - ra[1]); let rs = '';
                    for (let d2 = 14; d2 < len; d2 += 18) { const x = ra[0] + (rb[0] - ra[0]) * d2 / len, y = ra[1] + (rb[1] - ra[1]) * d2 / len, wet = !(x > pier.x0 && x < pier.x1 && y > pier.y0 && y < pier.y1) && (along === 'x' ? y > pw(0, E)[1] : x > pw(0, E)[0]); rs += k.box(x - 0.9, y - 0.9, x + 0.9, y + 0.9, wet ? -8 : 0, zr - 0.8, '#d8d2c4'); }
                    const A1 = cam.pr(ra[0], ra[1], zr + 0.6), A2 = cam.pr(rb[0], rb[1], zr + 0.6), B1 = cam.pr(ra[0], ra[1], zr - 0.6), B2 = cam.pr(rb[0], rb[1], zr - 0.6);
                    rs += `<path d="M${f1(B1[0])},${f1(B1[1])}L${f1(B2[0])},${f1(B2[1])}" stroke="${g('#8f8b83')}" stroke-width="${f1(3.2 * cam.s)}"/><path d="M${f1(A1[0])},${f1(A1[1])}L${f1(A2[0])},${f1(A2[1])}" stroke="${g('#ebe8e0')}" stroke-width="${f1(2.6 * cam.s)}"/>`;
                    S.obj(cam.depth((ra[0] + rb[0]) / 2, (ra[1] + rb[1]) / 2) + 6, rs);
                    liveCars.unshift([[ra[0], ra[1], zr + 1], [rb[0], rb[1], zr + 1]]);
                }
            }
            const tr = (L.g.bottom + RW / 2 + E) / 2;
            for (let x = SX0 + 10; x < SX1; x += 30) { const q = pw(x, tr); B.trees.push({ x: q[0], y: q[1], r: 2 }); }
            if (id === 'F') {   // 蒸穹港：一排吊車、往海伸出去的長條碼頭（突堤）、靠著幾艘貨輪、岸邊幾座紅白無線電塔
                for (let x = 40; x < VW; x += 210) { const q = pw(x, E - 4); B.crane(q[0], q[1], tall ? [1, 0] : [0, 1]); }
                let piers = '';
                for (let x = 120; x < VW - 40; x += 300) {
                    const p0 = pr(x, E - 2, x + 70, E + 190), sh = [];
                    piers += S.poly([[p0.x0, p0.y0, 0], [p0.x1, p0.y0, 0], [p0.x1, p0.y1, 0], [p0.x0, p0.y1, 0]], g('#cfc8b8')) + S.poly(tall ? [[p0.x1, p0.y0, 0], [p0.x1, p0.y1, 0], [p0.x1, p0.y1, -8], [p0.x1, p0.y0, -8]] : [[p0.x0, p0.y1, 0], [p0.x1, p0.y1, 0], [p0.x1, p0.y1, -8], [p0.x0, p0.y1, -8]], g(PAL.seawallDk));
                    const sp = pr(x + 80, E + 30, x + 120, E + 170), hullC = pick(['#b5583f', '#3f6e88', '#2f3a48']);
                    const hb = k.boxF(sp.x0, sp.y0, sp.x1, sp.y1, -8, -4, hullC, '#e8e4dc');
                    let deck = ''; const cs = ['#b5583f', '#4f7791', '#c9a24a', '#9aa3a9'];
                    for (let q = 0; q < 4; q++) { const t0 = 0.12 + q * 0.17, a = tall ? [sp.x0 + (sp.x1 - sp.x0) * t0, sp.y0 + 2] : [sp.x0 + 2, sp.y0 + (sp.y1 - sp.y0) * t0]; deck += tall ? k.box(a[0], sp.y0 + 2, a[0] + (sp.x1 - sp.x0) * 0.14, sp.y1 - 2, -4, -2, cs[q]) : k.box(sp.x0 + 2, a[1], sp.x1 - 2, a[1] + (sp.y1 - sp.y0) * 0.14, -4, -2, cs[q]); }
                    const br = tall ? k.box(sp.x1 - (sp.x1 - sp.x0) * 0.14, sp.y0 + 1, sp.x1 - 1, sp.y1 - 1, -4, 1.5, '#f2efe6') : k.box(sp.x0 + 1, sp.y1 - (sp.y1 - sp.y0) * 0.14, sp.x1 - 1, sp.y1 - 1, -4, 1.5, '#f2efe6');
                    S.obj(cam.depth((sp.x0 + sp.x1) / 2, (sp.y0 + sp.y1) / 2) - 20, hb.s + deck + br);
                }
                S.add('lot', piers);
                for (let x = 260; x < VW; x += 420) { const q = pw(x, L.g.bottom + RW / 2 + 9); let m = ''; for (let b2 = 0; b2 < 6; b2++) m += k.box(q[0] - 0.7 + b2 * 0.08, q[1] - 0.7 + b2 * 0.08, q[0] + 0.7 - b2 * 0.08, q[1] + 0.7 - b2 * 0.08, b2 * 4, b2 * 4 + 4, b2 % 2 ? '#f2efe6' : '#c9483a'); B.obj(q[0], q[1], m); }
            }
            const bxy = pw(VW * 0.5, E + 60), q0 = cam.pr(bxy[0], bxy[1], -8);
            seaBg = `<rect x="-99999" y="-99999" width="199999" height="199999" fill="${WC[0]}"/>`;
            liveBoats.push([pw(-2 * pxs, E + 50), pw(VW + 2 * pxs, E + 90)], [pw(VW + 2 * pxs, E + 140), pw(-2 * pxs, E + 120)]);
        }
        B.flush();
        RD.flush();

        const box = { x: bx0, y: Math.min(topY, by0), w: bx1 - bx0, h: Math.max(by1, botY) - Math.min(topY, by0) };
        const toR = (x, y, z) => { const q = cam.pr(x, y, z); return [(q[0] - box.x) / box.w, (q[1] - box.y) / box.h]; };
        const rnd4 = v => Math.round(v * 1e4) / 1e4;
        const pins = pinsW.map(p => { const q = toR(p.x, p.y, p.z); return { key: p.key, x: rnd4(q[0]), y: rnd4(q[1]) }; });
        const cars = liveCars.slice(0, 8).map(([a, b]) => ({ pts: [toR(a[0], a[1], a[2] || 0.8).map(rnd4).concat(a[2] ? [Math.round(cam.depth(a[0], a[1]) * 10) / 10] : []), toR(b[0], b[1], b[2] || 0.8).map(rnd4).concat(a[2] ? [Math.round(cam.depth(b[0], b[1]) * 10) / 10] : [])], n: a[2] ? 2 : 3, v: a[2] ? 0.07 : 0.03, elev: !!a[2] }));
        const svg = S.render('n', box, seaBg);
        const boats = liveBoats.map(([a, b], j) => ({ a: toR(a[0], a[1], -8).map(rnd4), b: toR(b[0], b[1], -8).map(rnd4), v: 0.012 + j * 0.004, p: j * 0.43 }));
        const occ = occFor(S, cars, (x, y) => [(x - box.x) / box.w, (y - box.y) / box.h], 0.012);
        return { svgs: { far: svg, mid: svg }, pins, cells: L.at, vw: Math.round(box.w), vh: Math.round(box.h), live: { cars, boats, beacons: [], water: [], fountain: null, carLen: 4, clouds: false, occ, bg: sea || sky ? WC[0] : g(PAL.sidewalk) }, time };
    }

    // ================================================================
    // 點陣化＋快取：大張 SVG（全城遠 1.5 萬、近 2 萬個元件）每次縮放都要在主執行緒重排重畫，拖曳縮放會卡。
    //   所以畫好的 SVG 只拿來「印」點陣圖：整張 1× 一張（底圖），放大用 2×／4×／8× 的 512px 切塊（閒著才印、一次印一塊）。
    //   舞台上只擺點陣圖（map_image.js 的 raster 模式），拖曳縮放只動圖片。
    //   全城：一個時段畫一次，幾何（圖釘、活動層座標）、SVG 字串、底圖、切塊都存在獨立的 IndexedDB（不進備份、不升主資料庫版本）。
    //   PAINT_VER：畫法改了就換，舊的整批作廢；區圖照 SVG 內容的雜湊當鑰匙，設施一變就是新的一組。
    // ================================================================
    const PAINT_VER = '20261222b', MEM = new Map();
    const TILE = 512, LEVELS = [2, 4, 8], KEEP_DAYS = 14;
    let dbP = null;
    function cacheDb() {
        if (dbP) return dbP;
        dbP = new Promise(res => {
            try {
                const rq = indexedDB.open('aurelia_map_cache', 2);
                rq.onupgradeneeded = () => { const db = rq.result; ['city', 'tiles'].forEach(n => { if (!db.objectStoreNames.contains(n)) db.createObjectStore(n); }); };
                rq.onsuccess = () => { const db = rq.result; res(db); setTimeout(() => prune(db), 4000); };
                rq.onerror = rq.onblocked = () => res(null);
            } catch (e) { res(null); }
        });
        return dbP;
    }
    const idbGet = (db, store, key) => new Promise(res => { try { const rq = db.transaction(store).objectStore(store).get(key); rq.onsuccess = () => res(rq.result || null); rq.onerror = () => res(null); } catch (e) { res(null); } });
    const idbPut = (db, store, key, val) => { try { db.transaction(store, 'readwrite').objectStore(store).put(val, key); } catch (e) {} };
    // 別的畫法版本留下的整批刪；切塊、底圖超過兩週沒再印過的也刪（區圖的設施改過，舊那組就用不到了）
    function prune(db) {
        try {
            const tx = db.transaction(['city', 'tiles'], 'readwrite'), old = Date.now() - KEEP_DAYS * 864e5;
            const c = tx.objectStore('city').openCursor();
            c.onsuccess = () => { const cur = c.result; if (!cur) return; if (String(cur.key).split('|')[0] !== PAINT_VER) cur.delete(); cur.continue(); };
            const t = tx.objectStore('tiles').openCursor();
            t.onsuccess = () => { const cur = t.result; if (!cur) return; const v = cur.value; if (String(cur.key).split('|')[1] !== PAINT_VER || !v || !(v.t > old)) cur.delete(); cur.continue(); };
        } catch (e) {}
    }
    const nap = ms => new Promise(r => setTimeout(r, ms));
    // 點陣圖存 webp（Safari 不支援就照它給的 PNG）。
    //   canvas.toBlob 要在主執行緒等 GPU 把整塊畫完再讀回像素（一塊 40ms 上下），所以交給一支共用的小 worker：
    //   主執行緒只拍一張 ImageBitmap（不用等）丟過去，讀回、壓縮都在 worker 做。沒有 OffscreenCanvas／worker 被擋就照舊在主執行緒壓。
    //   整頁一支，一分鐘沒用就收掉
    let encW = null, encN = 0, encT = 0;
    const encQ = new Map();
    function encoder() {
        if (encW !== null) return encW;
        encW = false;
        try {
            if (typeof OffscreenCanvas === 'undefined' || !window.Worker || !window.createImageBitmap) return encW;
            const src = 'onmessage=async e=>{const d=e.data;let b=null;try{const c=new OffscreenCanvas(d.bm.width,d.bm.height);c.getContext("2d").drawImage(d.bm,0,0);d.bm.close();b=await c.convertToBlob({type:"image/webp",quality:0.92});}catch(err){}postMessage({id:d.id,b});};';
            const u = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
            const w = new Worker(u);
            URL.revokeObjectURL(u);
            w.onmessage = e => { const f = encQ.get(e.data.id); encQ.delete(e.data.id); if (f) f(e.data.b || null); };
            w.onerror = () => { encQ.forEach(f => f(null)); encQ.clear(); try { w.terminate(); } catch (e) {} encW = false; };
            encW = w;
        } catch (e) { encW = false; }
        return encW;
    }
    const blobMain = cv => new Promise(res => { try { cv.toBlob(b => res(b || null), 'image/webp', 0.92); } catch (e) { res(null); } });
    async function blobOf(cv) {
        const w = encoder();
        if (w) {
            clearTimeout(encT);
            encT = setTimeout(() => { if (encW && !encQ.size) { try { encW.terminate(); } catch (e) {} encW = null; } }, 60000);
            try {
                const bm = await createImageBitmap(cv), id = ++encN;
                const b = await new Promise(res => { encQ.set(id, res); w.postMessage({ id, bm }, [bm]); });
                if (b) return b;
            } catch (e) {}
        }
        return blobMain(cv);
    }
    function svgImage(svg) {
        const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), im = new Image();
        im.decoding = 'async'; im.src = u;
        const ok = im.decode ? im.decode() : new Promise((res, rej) => { im.onload = res; im.onerror = rej; });
        return ok.then(() => { URL.revokeObjectURL(u); return im; }, e => { URL.revokeObjectURL(u); throw e; });
    }
    // ---- SVG 切區索引：印一塊切塊只解碼「外框碰到那塊」的元件 ----
    //   整張「近」的 SVG 有兩萬個元件，解碼一次是一整段 0.2 秒（CPU 慢四倍時 0.9 秒）卡住的主執行緒；
    //   畫出來的 SVG 很單純（開頭 defs＋底色、八個 <g> 圖層、圖層裡全是單一元件），所以照每個元件的外框分區，
    //   一塊切塊只拼出它那一小塊的 SVG 來解碼。索引在閒著時分段建（一段 6ms），不會一口氣卡住。
    const NUM = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
    const ATR = {};
    const ARGN = { M: 2, L: 2, T: 2, H: 1, V: 1, Q: 4, S: 4, C: 6, A: 7, Z: 0 };
    function boxOf(el) {   // 一個元件的外框 [x0,y0,x1,y1]；看不懂的回 null（那就每一塊都放）
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, pad = 0;
        const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
        const at = (n) => { const m = (ATR[n] || (ATR[n] = new RegExp(' ' + n + '="([^"]*)"'))).exec(el); return m ? m[1] : null; };
        const tag = el.slice(1, 8);
        if (tag.startsWith('polygon') || tag.startsWith('polylin')) {
            const v = (at('points') || '').match(NUM) || [];
            for (let i = 0; i + 1 < v.length; i += 2) add(+v[i], +v[i + 1]);
        } else if (tag.startsWith('path')) {
            const d = at('d') || '', re = /([MLHVQSCATZmlhvqscatz])([^MLHVQSCATZmlhvqscatz]*)/g;
            let m, cx = 0, cy = 0, sx = 0, sy = 0;
            while ((m = re.exec(d))) {
                const c = m[1], C = c.toUpperCase(), rel = c !== C, a = (m[2].match(NUM) || []).map(Number), n = ARGN[C];
                if (C === 'Z') { cx = sx; cy = sy; continue; }
                if (!n) return null;
                for (let i = 0; i + n <= a.length; i += n) {
                    const ox = rel ? cx : 0, oy = rel ? cy : 0;
                    if (C === 'H') { cx = a[i] + ox; add(cx, cy); continue; }
                    if (C === 'V') { cy = a[i] + oy; add(cx, cy); continue; }
                    if (C === 'A') { pad = Math.max(pad, a[i], a[i + 1]); cx = a[i + 5] + ox; cy = a[i + 6] + oy; add(cx, cy); continue; }
                    for (let j = 0; j < n; j += 2) add(a[i + j] + ox, a[i + j + 1] + oy);
                    cx = a[i + n - 2] + ox; cy = a[i + n - 1] + oy;
                    if (C === 'M' && i === 0) { sx = cx; sy = cy; }
                }
            }
        } else if (tag.startsWith('ellipse') || tag.startsWith('circle')) {
            const x = +at('cx'), y = +at('cy'), r = +(at('r') || 0), rx = +(at('rx') || r), ry = +(at('ry') || r);
            add(x - rx, y - ry); add(x + rx, y + ry);
        } else if (tag.startsWith('rect')) {
            const x = +at('x'), y = +at('y'); add(x, y); add(x + +at('width'), y + +at('height'));
        } else if (tag.startsWith('line')) { add(+at('x1'), +at('y1')); add(+at('x2'), +at('y2')); }
        else return null;
        if (!(x1 >= x0) || !isFinite(x0 + y0 + x1 + y1)) return null;
        const sw = +(at('stroke-width') || 0) || 0;
        pad += sw + 2;
        return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
    }
    // 很長的 path（海岸線、台地邊、一整串石頭／樹叢合成一條）每一區都會被整條帶進去，解碼的大頭都花在它們身上。
    //   能精確切的才切（切完那一區裡的像素一模一樣）：
    //   ① 好幾段子路徑（每段都用大寫 M 起頭）→ 只留外框碰到這區的那幾段（不碰到的段對區內每一點的填色、描邊都沒有貢獻）
    //   ② 只有 M／L／Z 的一整段：有填色、有封口＝多邊形，照區的範圍＋邊距裁（Sutherland–Hodgman）；沒填色的線＝照範圍剪成幾段
    //   切出來的新邊都在邊距外（邊距比描邊寬），印的時候本來就裁掉。有虛線的不切（虛線的起點會跑掉）
    const CUT_MIN = 1200, CUT_PAD = 8;
    const r1 = v => Math.round(v * 10) / 10;
    function splitterOf(el, box) {
        const m = / d="([^"]*)"/.exec(el);
        if (!m || / stroke-dasharray=/.test(el)) return null;
        const d = m[1], pre = el.slice(0, m.index + 4), post = el.slice(m.index + 4 + d.length);
        const fill = (/ fill="([^"]*)"/.exec(el) || [])[1];
        if (/^M/.test(d) && !/m/.test(d) && (d.match(/M/g) || []).length > 1) {
            const subs = d.split(/(?=M)/).map(t => ({ t, b: boxOf('<path d="' + t + '"' + post) }));
            if (subs.some(x => !x.b)) return null;
            return (x0, y0, x1, y1) => { let o = ''; for (const x of subs) if (x.b[2] >= x0 && x.b[0] <= x1 && x.b[3] >= y0 && x.b[1] <= y1) o += x.t; return o ? pre + o + post : ''; };
        }
        if (!/^M[-\d.,\sLe]*Z?\s*$/.test(d)) return null;
        const v = (d.match(NUM) || []).map(Number), P = [];
        for (let i = 0; i + 1 < v.length; i += 2) P.push([v[i], v[i + 1]]);
        if (P.length < 3) return null;
        const closed = /Z\s*$/.test(d);
        if (closed && fill !== 'none') {
            return (x0, y0, x1, y1) => {
                const X0 = x0 - CUT_PAD, Y0 = y0 - CUT_PAD, X1 = x1 + CUT_PAD, Y1 = y1 + CUT_PAD;
                if (box[0] >= X0 && box[2] <= X1 && box[1] >= Y0 && box[3] <= Y1) return el;
                let pts = P;
                const clip = (inside, cut) => { const out = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b); if (ia) out.push(a); if (ia !== ib) out.push(cut(a, b)); } pts = out; };
                const ix = (a, b, x) => [x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])], iy = (a, b, y) => [a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y];
                clip(p => p[0] >= X0, (a, b) => ix(a, b, X0)); if (pts.length) clip(p => p[0] <= X1, (a, b) => ix(a, b, X1));
                if (pts.length) clip(p => p[1] >= Y0, (a, b) => iy(a, b, Y0)); if (pts.length) clip(p => p[1] <= Y1, (a, b) => iy(a, b, Y1));
                if (pts.length < 3) return '';
                return pre + 'M' + pts.map(p => r1(p[0]) + ',' + r1(p[1])).join('L') + 'Z' + post;
            };
        }
        if (fill === 'none' || !closed) {
            if (fill !== 'none') return null;   // 沒封口但有填色：照填色規則會自己補一條邊，剪了就不一樣
            const Q = closed ? P.concat([P[0]]) : P;
            return (x0, y0, x1, y1) => {
                const X0 = x0 - CUT_PAD, Y0 = y0 - CUT_PAD, X1 = x1 + CUT_PAD, Y1 = y1 + CUT_PAD;
                if (box[0] >= X0 && box[2] <= X1 && box[1] >= Y0 && box[3] <= Y1) return el;
                let o = '', open = false;
                for (let i = 0; i + 1 < Q.length; i++) {   // Liang–Barsky 一段段剪，連著的接成同一段
                    const a = Q[i], b = Q[i + 1], dx = b[0] - a[0], dy = b[1] - a[1];
                    let t0 = 0, t1 = 1, ok = true;
                    for (const [pp, qq] of [[-dx, a[0] - X0], [dx, X1 - a[0]], [-dy, a[1] - Y0], [dy, Y1 - a[1]]]) {
                        if (pp === 0) { if (qq < 0) { ok = false; break; } continue; }
                        const t = qq / pp;
                        if (pp < 0) { if (t > t1) { ok = false; break; } if (t > t0) t0 = t; } else { if (t < t0) { ok = false; break; } if (t < t1) t1 = t; }
                    }
                    if (!ok) { open = false; continue; }
                    const s0 = [a[0] + dx * t0, a[1] + dy * t0], s1 = [a[0] + dx * t1, a[1] + dy * t1];
                    if (!open || t0 > 0) o += 'M' + r1(s0[0]) + ',' + r1(s0[1]);
                    o += 'L' + r1(s1[0]) + ',' + r1(s1[1]);
                    open = t1 >= 1;
                }
                return o ? pre + o + post : '';
            };
        }
        return null;
    }
    async function svgIndex(svg, alive) {
        const g0 = svg.indexOf('<g');
        if (g0 < 0) return null;
        const head = svg.slice(0, g0), groups = [];
        let i = g0, t = performance.now();
        while (i >= 0 && svg.startsWith('<g', i)) {
            const oe = svg.indexOf('>', i), close = svg.indexOf('</g>', oe);
            if (oe < 0 || close < 0) return null;
            const gp = { open: svg.slice(i, oe + 1), items: [], box: [], cut: [] };
            let j = oe + 1;
            while (j < close) {
                if (svg.charCodeAt(j) !== 60) { j++; continue; }   // '<'
                const e = svg.indexOf('/>', j);
                if (e < 0 || e > close) return null;   // 有非自閉合的元件（目前畫法沒有）：不切區
                const el = svg.slice(j, e + 2);
                const bx = boxOf(el);
                gp.items.push(el); gp.box.push(bx); gp.cut.push(bx && el.length > CUT_MIN && el.startsWith('<path') ? splitterOf(el, bx) : null);
                j = e + 2;
                if (performance.now() - t > 6) { await nap(0); if (alive && !alive()) return null; t = performance.now(); }
            }
            groups.push(gp);
            i = close + 4;
        }
        const tail = svg.slice(i);
        // 圖座標（0～寬）→ SVG 自己的座標：區圖的 viewBox 不是從 0,0 起
        const vb = (/viewBox="([^"]*)"/.exec(head) || [])[1], wd = +((/ width="([^"]*)"/.exec(head) || [])[1]), hd = +((/ height="([^"]*)"/.exec(head) || [])[1]);
        const v = vb ? vb.split(/[\s,]+/).map(Number) : [0, 0, wd, hd];
        const kx = wd ? v[2] / wd : 1, ky = hd ? v[3] / hd : 1;
        return {
            // 那一塊（圖座標）的 SVG：同一個 viewBox，只放外框碰到的元件
            region(px0, py0, px1, py1) {
                const x0 = v[0] + px0 * kx, x1 = v[0] + px1 * kx, y0 = v[1] + py0 * ky, y1 = v[1] + py1 * ky;
                let out = head;
                for (const gp of groups) {
                    out += gp.open;
                    for (let k = 0; k < gp.items.length; k++) { const b = gp.box[k]; if (!b || (b[2] >= x0 && b[0] <= x1 && b[3] >= y0 && b[1] <= y1)) out += gp.cut[k] ? gp.cut[k](x0, y0, x1, y1) : gp.items[k]; }
                    out += '</g>';
                }
                return out + tail;
            },
        };
    }
    // rasterSrc(鑰匙, 拿 SVG 的函式, 寬, 高) → { base(), tile(lod, 倍數, tx, ty), tileSize, levels, release() }
    //   底圖（整張 1×）解碼整份「遠」的 SVG 一次（開圖時、還在 LOADING）；切塊照上面的索引只解碼那一小塊。
    //   SVG 字串、解好的圖、索引 60 秒沒再印就放掉，要再印才重新讀
    function rasterSrc(key, getSvgs, W, H) {
        const mem = new Map();
        let relT = 0, svgP = null, idx = {}, gen = 0;
        function release() { clearTimeout(relT); svgP = null; idx = {}; gen++; }
        const touch = () => { clearTimeout(relT); relT = setTimeout(release, 60000); };
        const svgs = () => svgP || (svgP = Promise.resolve(getSvgs()));
        function indexOf(lod) {
            touch();
            if (!idx[lod]) { const my = gen; idx[lod] = svgs().then(s => svgIndex(s[lod] || s.far, () => my === gen)).catch(() => null); }
            return idx[lod];
        }
        async function draw(svg, L, x0, y0, w, h) {
            const im = await svgImage(svg);
            const cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.ceil(w * L)); cv.height = Math.max(1, Math.ceil(h * L));
            const g = cv.getContext('2d');
            g.setTransform(L, 0, 0, L, -x0 * L, -y0 * L);
            g.drawImage(im, 0, 0, W, H);
            im.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
            const b = await blobOf(cv);
            cv.width = cv.height = 0;
            return b;
        }
        // 一塊大的（2 倍那級一塊 256 圖單位）分成 2×2 小塊各自解碼、各自裁進同一張畫布：一次解碼的元件少，主執行緒一段不超過十幾 ms
        //   每小塊照自己的範圍裁（clip），跨兩塊的半透明元件（影子）才不會畫兩次變深
        const SUB = 130;
        async function print(lod, L, x0, y0, w, h) {
            touch();
            const ix = await indexOf(lod);
            if (!ix) { const s = await svgs(); return draw(s[lod] || s.far, L, x0, y0, w, h); }
            const nx = Math.max(1, Math.ceil(w / SUB)), ny = Math.max(1, Math.ceil(h / SUB));
            if (nx * ny === 1) return draw(ix.region(x0, y0, x0 + w, y0 + h), L, x0, y0, w, h);
            const cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.ceil(w * L)); cv.height = Math.max(1, Math.ceil(h * L));
            const g = cv.getContext('2d');
            const sw = Math.ceil(w / nx), sh = Math.ceil(h / ny);
            for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
                const sx = x0 + i * sw, sy = y0 + j * sh, ex = Math.min(x0 + w, sx + sw), ey = Math.min(y0 + h, sy + sh);
                if (ex <= sx || ey <= sy) continue;
                const im = await svgImage(ix.region(sx, sy, ex, ey));
                g.save();
                g.setTransform(1, 0, 0, 1, 0, 0);
                g.beginPath(); g.rect(Math.round((sx - x0) * L), Math.round((sy - y0) * L), Math.round((ex - x0) * L) - Math.round((sx - x0) * L), Math.round((ey - y0) * L) - Math.round((sy - y0) * L)); g.clip();
                g.setTransform(L, 0, 0, L, -x0 * L, -y0 * L);
                g.drawImage(im, 0, 0, W, H);
                g.restore();
                im.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
                await nap(0);
            }
            const b = await blobOf(cv);
            cv.width = cv.height = 0;
            return b;
        }
        async function cached(k, make) {
            if (mem.has(k)) { const b = mem.get(k); mem.delete(k); mem.set(k, b); return b; }
            const db = await cacheDb();
            const v = db ? await idbGet(db, 'tiles', k) : null;
            let b = v && v.b;
            if (!b) { b = await make(); if (b && db) idbPut(db, 'tiles', k, { b, t: Date.now() }); }
            if (b) { mem.set(k, b); if (mem.size > 120) mem.delete(mem.keys().next().value); }
            return b || null;
        }
        // 切塊：倍數 L 一塊 TILE 像素＝TILE/L 圖單位；多印 1 圖單位跟右邊、下面那塊疊著，放大時接縫不露底
        const u = L => TILE / L;
        function tile(lod, L, tx, ty) {
            const x0 = tx * u(L), y0 = ty * u(L);
            if (x0 >= W || y0 >= H) return Promise.resolve(null);
            return cached(key + '|' + lod + L + '|' + tx + ',' + ty, () => print(lod, L, x0, y0, Math.min(u(L) + 1, W - x0), Math.min(u(L) + 1, H - y0)));
        }
        const base = () => cached(key + '|base', async () => { touch(); const s = await svgs(); return draw(s.far, 1, 0, 0, W, H); });
        // 預先建好切區索引（測試腳本用；舞台不預先建：沒放大就不讀 SVG、不花這段）
        const warm = () => indexOf('far').then(() => indexOf('mid'));
        return { base, tile, warm, tileSize: TILE, levels: LEVELS, w: W, h: H, release };
    }
    // 區圖（paintDistrict 的結果）：同一套點陣化，鑰匙照 SVG 內容
    function rasterFor(r) {
        const s = r.svgs || {}, far = s.far || s.mid || '', mid = s.mid || far;
        const key = 'd|' + PAINT_VER + '|' + hashStr(mid).toString(36) + (far === mid ? '' : hashStr(far).toString(36)) + '|' + mid.length;
        return rasterSrc(key, () => ({ far, mid }), r.vw || r.w, r.vh || r.h);
    }
    // 在 worker 裡畫全城（約 0.6 秒、手機更久，畫的時候主執行緒不卡、LOADING 照動）：
    //   這支檔整份的原始碼（CITY_PAINTER_MAIN）丟進一支一次性的 worker 跑 paintCity，畫完就收掉；只用字串和數學，不碰畫面。
    //   worker 建不起來（被擋、太舊）就照舊在這裡畫
    function paintOff(time) {
        return new Promise(res => {
            let w = null, done = false;
            const fin = (r) => { if (done) return; done = true; if (w) { try { w.terminate(); } catch (e) {} } if (r && r.svgs) res(r); else nap(30).then(() => res(paintCity({ time }))); };
            try {
                if (!window.Worker) throw 0;
                const src = 'self.window=self;(' + CITY_PAINTER_MAIN.toString() + ')();onmessage=function(e){var r=null;try{r=self.CITY_PAINTER.paintCity(e.data);}catch(err){}postMessage(r);};';
                const u = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
                w = new Worker(u);
                URL.revokeObjectURL(u);
                w.onmessage = e => fin(e.data);
                w.onerror = () => fin(null);
                w.postMessage({ time });
            } catch (e) { fin(null); }
        });
    }
    // 全城：一個時段畫一次（約 0.6 秒、手機更久）。打開地圖只要讀幾何＋一張底圖；SVG 字串等要印切塊才讀
    async function cityFor(time) {
        const t = GRADE[time] ? time : 'day', key = PAINT_VER + '|' + t;
        if (MEM.has(key)) return MEM.get(key);
        const db = await cacheDb();
        let meta = db ? await idbGet(db, 'city', key) : null, fresh = null;
        if (!meta || !meta.pins) {
            const r = await paintOff(t);
            fresh = r.svgs;
            meta = { time: r.time, w: r.w, h: r.h, pins: r.pins, live: r.live };
            if (db) { idbPut(db, 'city', key, meta); idbPut(db, 'city', key + '|svg', r.svgs); }
        }
        const getSvgs = async () => {
            if (fresh) { const s = fresh; fresh = null; return s; }   // 剛畫好的那份用一次就放掉（之後從資料庫讀）
            const s = db ? await idbGet(db, 'city', key + '|svg') : null;
            return s && s.far ? s : paintCity({ time: t }).svgs;
        };
        const r = Object.assign({}, meta, { raster: rasterSrc('c|' + key, getSvgs, meta.w, meta.h) });
        for (const [k, v] of MEM) { if (v.raster) v.raster.release(); MEM.delete(k); }   // 記憶體只留現在這個時段
        MEM.set(key, r);
        return r;
    }

    win.CITY_PAINTER_KIT = { paintOff, hashStr, rngOf, mix, mul, f1, pip, smooth, offsetLine, area, alongPts, GRADE, WATER, PAL, DIST, makeCam, makeScene, Kit, Blocks, Roads };
    win.CITY_PAINTER = { paintCity, paintDistrict, cityFor, rasterFor, kindOf: kindOf2, CW, CH, VER: PAINT_VER, THEMES: Object.keys(DIST) };
    if (win !== window) { window.CITY_PAINTER = win.CITY_PAINTER; window.CITY_PAINTER_KIT = win.CITY_PAINTER_KIT; }
})();
