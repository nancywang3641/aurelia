// ----------------------------------------------------------------
// [檔案] zone_painter.js
// 路徑：os_phone/map/zone_painter.js
// 職責：地圖「進到一區」那一層由程式畫：街道、街廓、小房子、每個設施一棟有特色的建築，一張圖都不生。
//   世界地圖（world_painter）、積木地圖（block_map）畫的是「一整個世界、每個地方一塊陸地」的比例，
//   這支畫的是一區裡面的街：設施＝一個街廓裡的地標，其他街廓塞民房、樹、空地。
//   位置（積木規則，跟 block_map 一樣）：放過的設施記住在哪一格（saved），之後多一個設施只往空格放，舊的不動。
//   亂數照「區＋設施名」各用各的，同一份資料每次畫出來一模一樣。
//   paintZone(zone, opt) → { svg, pins:[{ key, x, y }], cells, vw, vh }；x、y 是圖寬高的比例（0～1），跟 map_image 的圖釘同一種。
//   opt.portrait＝畫成直的（手機直拿）：同一張翻過對角線，寬高對調。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const VW = 1600, VH = 900;
    const WP = () => win.WORLD_PAINTER || window.WORLD_PAINTER;
    function hashStr(s) { const P = WP(); if (P && P.hashStr) return P.hashStr(s); let h = 2166136261; s = String(s || ''); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function rngOf(seed) { const P = WP(); if (P && P.rngOf) return P.rngOf(seed); let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    const r1 = n => Math.round(n * 10) / 10;
    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    function shade(hex, k) {
        const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v + k)));
        return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('');
    }

    // 每區的長相：地面、路、街廓、人行道、屋頂幾色、樹、水（有水的區畫一條河或一邊海）
    const THEMES = {
        A: { ground: '#d9d4c7', road: '#8d8a84', line: '#f2efe6', walk: '#ece7da', block: '#e4dfd2', roofs: ['#f4f1ea', '#c9d3dc', '#9fb2c4', '#d8c8a8', '#7e93a8'], tree: '#7fa36a', water: null, hi: '#d4a640' },
        B: { ground: '#2b2236', road: '#1d1726', line: '#e45cc0', walk: '#3a2f48', block: '#342a42', roofs: ['#4e3f66', '#5b4a78', '#3f5a78', '#7a3f6a', '#2f6b6b'], tree: '#3d6b5a', water: null, hi: '#ff6ad5' },
        C: { ground: '#cfdcbc', road: '#a39d8c', line: '#f6f1e2', walk: '#e7e1cc', block: '#dbe3c8', roofs: ['#c8735a', '#e0b07a', '#a9b98e', '#d99b6c', '#9c8a7a'], tree: '#6f9e58', water: 'river', hi: '#d98a3d' },
        D: { ground: '#e8e1d2', road: '#bdb3a0', line: '#ffffff', walk: '#f3ede0', block: '#efe8d8', roofs: ['#f7f3ea', '#c9b48a', '#8fa3b3', '#e2d3b8', '#b08f6a'], tree: '#7d9e6e', water: 'sea', hi: '#c9a24a' },
        E: { ground: '#3e3934', road: '#3e3934', line: '#c9a86a', walk: '#57504a', block: '#665d53', roofs: ['#6f9094', '#a8714f', '#8f918a', '#a58c66', '#72808c', '#8f5a4a', '#7d8a7a'], tree: '#6c7a45', water: null, hi: '#e0a050' },
        F: { ground: '#c9c2b3', road: '#7b7468', line: '#efe6d2', walk: '#ddd5c4', block: '#d3cbba', roofs: ['#b4583e', '#5d7f99', '#d0a25c', '#8e8a7d', '#3f6e88'], tree: '#7f9468', water: 'sea', hi: '#e0903a' },
        G: { ground: '#2a2330', road: '#1b1620', line: '#e8c46a', walk: '#3b3242', block: '#352c3c', roofs: ['#6b4a8a', '#b8943e', '#3e5f8a', '#8a3e5a', '#d9c27a'], tree: '#3f6a54', water: null, hi: '#f0cc6a' },
        _: { ground: '#d8d0c0', road: '#8f877a', line: '#f3eee2', walk: '#e8e1d2', block: '#e0d8c8', roofs: ['#c47a5a', '#8aa0b4', '#d8b47a', '#9a9486'], tree: '#7a9a62', water: null, hi: '#c9963a' },
    };

    // ── 路網：直的、橫的大路切出街廓。格數照設施多少（設施只佔一部分，其他塞民房）；每欄寬窄不一
    function grid(rng, n, water) {
        const bottom = water === 'sea' ? VH - 150 : VH;
        const need = Math.max(18, Math.ceil(n * 2));
        const ny = n <= 12 ? 3 : n <= 22 ? 4 : 5, nx = Math.ceil(need / ny);
        const cut = (len, k, jit) => { const w = Array.from({ length: k }, () => 1 - jit + rng() * jit * 2), sum = w.reduce((a, b) => a + b, 0); const out = [0]; let t = 0; w.forEach(v => { t += v / sum * len; out.push(Math.round(t)); }); return out; };
        const xs = cut(VW, nx, 0.3), ys = cut(bottom, ny, 0.18);
        const cells = [];
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) cells.push({ id: i + ',' + j, i, j, x0: xs[i], x1: xs[i + 1], y0: ys[j], y1: ys[j + 1] });
        return { xs, ys, nx, ny, cells, bottom };
    }
    const RW = 30, WALK = 8;   // 大路寬、人行道
    const inner = c => ({ x: c.x0 + RW / 2 + WALK, y: c.y0 + RW / 2 + WALK, w: c.x1 - c.x0 - RW - WALK * 2, h: c.y1 - c.y0 - RW - WALK * 2 });

    // ── 設施放哪一格（積木）：存過的照舊 → 有座標的（舊圖的圖釘）放最近的空格 → 都沒有的（新長出來的）照名字挑一格空的
    //   有座標的一律先放，新的才不會搶走舊設施原本那一格
    //   fixed（{ 鍵: { fix:[x,y], span } }）：指定放哪的先放（span 2＝連右邊那格一起佔），存過的格子被佔走的改放那格附近；spans 記佔兩格的第二格
    function place(facs, cells, saved, fixed, spans) {
        const out = {}, used = new Set();
        const cx = c => (c.x0 + c.x1) / 2 / VW, cy = c => (c.y0 + c.y1) / 2 / VH;
        const byId = id => cells.find(c => c.id === id), right = c => cells.find(n => n.j === c.j && n.i === c.i + 1);
        if (fixed) facs.forEach(f => {
            const fx = fixed[f.key]; if (!fx) return;
            const ok = c => !used.has(c.id) && (fx.span !== 2 || (right(c) && !used.has(right(c).id)));
            const dd = c => Math.hypot(cx(c) + (fx.span === 2 ? (c.x1 - c.x0) / 2 / VW : 0) - fx.fix[0], cy(c) - fx.fix[1]);
            const c = cells.filter(ok).sort((a, b) => dd(a) - dd(b))[0];
            if (!c) return;
            out[f.key] = c.id; used.add(c.id);
            if (fx.span === 2) { const n = right(c); used.add(n.id); if (spans) spans[f.key] = n.id; }
        });
        const moved = [];
        facs.forEach(f => { if (out[f.key]) return; const s = saved && saved[f.key]; if (s && byId(s)) { if (!used.has(s)) { out[f.key] = s; used.add(s); } else moved.push([f, byId(s)]); } });
        const nearest = (x, y) => cells.filter(c => !used.has(c.id)).sort((a, b) => Math.hypot(cx(a) - x, cy(a) - y) - Math.hypot(cx(b) - x, cy(b) - y))[0];
        const put = (f, x, y) => { const c = nearest(x, y); if (c) { out[f.key] = c.id; used.add(c.id); } };
        moved.forEach(([f, c]) => put(f, cx(c), cy(c)));
        facs.forEach(f => { if (!out[f.key] && f.x != null && f.y != null) put(f, f.x, f.y); });
        facs.forEach(f => { if (out[f.key]) return; const r = rngOf(hashStr('pos|' + f.key)); put(f, 0.15 + r() * 0.7, 0.15 + r() * 0.7); });
        return out;
    }

    // ── 一棟（俯視，右下一片影子當高度）：屋頂、屋脊線
    function house(x, y, w, h, roof, ht, ridge) {
        let s = `<rect x="${r1(x + ht)}" y="${r1(y + ht)}" width="${r1(w)}" height="${r1(h)}" fill="#000" opacity=".22"/>`;
        s += `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${roof}" stroke="${shade(roof, -45)}" stroke-width="1.2"/>`;
        if (ridge) s += w > h ? `<path d="M${r1(x + 2)} ${r1(y + h / 2)}H${r1(x + w - 2)}" stroke="${shade(roof, -30)}" stroke-width="1.4"/>` : `<path d="M${r1(x + w / 2)} ${r1(y + 2)}V${r1(y + h - 2)}" stroke="${shade(roof, -30)}" stroke-width="1.4"/>`;
        return s;
    }
    const tree = (x, y, r, c) => `<circle cx="${r1(x + 2)}" cy="${r1(y + 3)}" r="${r1(r)}" fill="#000" opacity=".18"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${c}"/><circle cx="${r1(x - r * 0.3)}" cy="${r1(y - r * 0.3)}" r="${r1(r * 0.45)}" fill="${shade(c, 22)}"/>`;

    // ── 一般街廓：房子沿著四邊的街排一圈（臨街面寬窄不一、進深不一），中間是天井：樹、小棚、空地
    function roofBits(x, y, w, h, rng) {   // 屋頂上的水塔、冷氣
        let s = '';
        const n = rng() < 0.55 ? 1 + Math.floor(rng() * 2) : 0;
        for (let i = 0; i < n; i++) {
            const bx = x + 3 + rng() * Math.max(1, w - 12), by = y + 3 + rng() * Math.max(1, h - 12);
            s += rng() < 0.5 ? `<circle cx="${r1(bx + 3)}" cy="${r1(by + 3)}" r="3.2" fill="#d8d4cc" stroke="#6d6a64" stroke-width=".8"/>` : `<rect x="${r1(bx)}" y="${r1(by)}" width="7" height="5" fill="#cfcac0" stroke="#6d6a64" stroke-width=".8"/>`;
        }
        return s;
    }
    function row(x, y, len, depth, horiz, T, rng, end) {   // end＝貼齊外側那一邊（下排、右排），進深不一時臨街那面才會整齊
        let s = '', t = 0;
        while (t < len - 10) {
            const w = Math.min(len - t, 24 + rng() * 30), d = depth * (0.72 + rng() * 0.28), roof = T.roofs[Math.floor(rng() * T.roofs.length)];
            if (rng() < 0.08) { t += w; continue; }   // 一塊空地
            const hx = horiz ? x + t : (end ? x + depth - d : x), hy = horiz ? (end ? y + depth - d : y) : y + t, hw = horiz ? w - 2 : d, hh = horiz ? d : w - 2;
            s += house(hx, hy, hw, hh, roof, 3 + rng() * 5, rng() < 0.6) + roofBits(hx, hy, hw, hh, rng);
            t += w;
        }
        return s;
    }
    function filler(b, T, rng) {
        const d = Math.min(46, Math.min(b.w, b.h) * 0.3);
        let s = row(b.x, b.y, b.w, d, true, T, rng);
        s += row(b.x, b.y + b.h - d, b.w, d, true, T, rng, true);
        s += row(b.x, b.y + d + 4, b.h - d * 2 - 8, d, false, T, rng);
        s += row(b.x + b.w - d, b.y + d + 4, b.h - d * 2 - 8, d, false, T, rng, true);
        const ix = b.x + d + 8, iy = b.y + d + 8, iw = b.w - d * 2 - 16, ih = b.h - d * 2 - 16;
        if (iw > 20 && ih > 20) {
            s += `<rect x="${r1(ix)}" y="${r1(iy)}" width="${r1(iw)}" height="${r1(ih)}" rx="4" fill="${shade(T.block, -10)}"/>`;
            const n = Math.round(iw * ih / 1800);
            for (let i = 0; i < n; i++) {
                const x = ix + 8 + rng() * (iw - 16), y = iy + 8 + rng() * (ih - 16);
                s += rng() < 0.65 ? tree(x, y, 7 + rng() * 6, T.tree) : house(x - 8, y - 6, 16, 12, T.roofs[Math.floor(rng() * T.roofs.length)], 2, false);
            }
        }
        return s;
    }
    // ── 設施的地標：照圖示挑一種樣子（塔、圓頂、廠房、車庫、街、聚落、一般大樓）
    // 設施長什麼樣：先看名字（俱樂部、市集、百貨、廣場、商店街、公寓…），名字看不出來再看圖示
    function kindOf(f) {
        const n = String(f.name || ''), i = String(f.icon || '');
        if (/俱樂部|夜店|酒吧|酒館|窖|會所|club|bar|pub/i.test(n)) return 'club';
        if (/夜市|市集|攤|market/i.test(n)) return 'market';
        if (/百貨|商場|購物|mall/i.test(n)) return 'mall';
        if (/廣場|藝術|square|plaza/i.test(n)) return 'plaza';
        if (/高層|大樓|塔/.test(n)) return 'tower';
        if (/公寓|庇所|鐵皮|老宅|聚落|貧民/.test(n)) return 'cluster';
        if (/街|長廊|商業/.test(n)) return 'street';
        if (/巨蛋|圓頂|dome/i.test(n)) return 'dome';
        if (/tower|spire|landmark|building-columns|star/.test(i)) return 'tower';
        if (/dome|bolt|masks|theater|globe|earth/.test(i)) return 'dome';
        if (/fire|industry|furnace/.test(i)) return 'factory';
        if (/(^|-)(car|truck|wrench|ship|plane|helicopter|train|subway)($|-)/.test(i)) return 'garage';
        if (/music|wine|glass|martini/.test(i)) return 'club';
        if (/cart|store|bag/.test(i)) return 'mall';
        if (/heart|city|market/.test(i)) return 'street';
        if (/palette/.test(i)) return 'plaza';
        if (/house|chimney|bed/.test(i)) return 'cluster';
        return 'hall';
    }
    function landmark(b, f, T, rng, ord) {   // ord＝同一區裡第幾個同種的地標：輪流換樣子，同區的街、大樓才不會長一樣
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2, k = kindOf(f);
        const hi = T.hi, main = T.roofs[Math.floor(rng() * T.roofs.length)];
        let s = `<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" rx="6" fill="${shade(T.block, 14)}"/>`;
        if (k === 'tower') {
            const w = Math.min(b.w, b.h) * 0.56;
            s += house(cx - w / 2, cy - w / 2, w, w, main, 16, false);
            s += `<rect x="${r1(cx - w * 0.32)}" y="${r1(cy - w * 0.32)}" width="${r1(w * 0.64)}" height="${r1(w * 0.64)}" fill="${shade(main, 18)}" stroke="${shade(main, -40)}"/>`;
            s += `<rect x="${r1(cx - w * 0.14)}" y="${r1(cy - w * 0.14)}" width="${r1(w * 0.28)}" height="${r1(w * 0.28)}" fill="${hi}" stroke="${shade(hi, -50)}"/>`;
        } else if (k === 'dome') {
            const r = Math.min(b.w, b.h) * 0.34;
            s += `<circle cx="${r1(cx + 10)}" cy="${r1(cy + 10)}" r="${r1(r)}" fill="#000" opacity=".25"/><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${shade(main, 25)}" stroke="${shade(main, -45)}" stroke-width="2"/>`;
            for (let a = 0; a < 6; a++) { const t = a * Math.PI / 6; s += `<path d="M${r1(cx - Math.cos(t) * r)} ${r1(cy - Math.sin(t) * r)}L${r1(cx + Math.cos(t) * r)} ${r1(cy + Math.sin(t) * r)}" stroke="${shade(main, -25)}" stroke-width="1.2"/>`; }
            s += `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.18)}" fill="${hi}"/>`;
        } else if (k === 'factory') {
            const w = b.w * 0.74, h = b.h * 0.5, x = cx - w / 2, y = cy - h / 2;
            s += house(x, y, w, h, main, 9, false);
            for (let i = 1; i < 6; i++) s += `<path d="M${r1(x + w * i / 6)} ${r1(y)}V${r1(y + h)}" stroke="${shade(main, -35)}" stroke-width="2"/>`;
            s += `<circle cx="${r1(x + w * 0.86)}" cy="${r1(y - 10)}" r="9" fill="${shade(main, -40)}"/><circle cx="${r1(x + w * 0.86 - 4)}" cy="${r1(y - 26)}" r="10" fill="#bdb6aa" opacity=".55"/>`;
        } else if (k === 'garage') {
            const w = b.w * 0.7, h = b.h * 0.46, x = cx - w / 2, y = cy - h / 2 - 6;
            s += house(x, y, w, h, main, 8, true);
            for (let i = 0; i < 3; i++) s += `<rect x="${r1(x + 8 + i * (w - 16) / 3)}" y="${r1(y + h + 2)}" width="${r1((w - 16) / 3 - 6)}" height="10" fill="${shade(T.block, -25)}"/>`;
            s += `<rect x="${r1(x + 6)}" y="${r1(y + h + 18)}" width="22" height="12" rx="3" fill="${hi}"/><rect x="${r1(x + 36)}" y="${r1(y + h + 20)}" width="18" height="10" rx="3" fill="${T.roofs[0]}"/>`;
        } else if (k === 'market') {   // 市集：一格格攤位，每攤一條雨棚
            const st = 26;
            for (let y = b.y + 10; y < b.y + b.h - st; y += st + 10) for (let x = b.x + 10; x < b.x + b.w - st; x += st + 6) {
                const c = T.roofs[Math.floor(rng() * T.roofs.length)];
                s += `<rect x="${r1(x + 2)}" y="${r1(y + 3)}" width="${st}" height="${st - 6}" fill="#000" opacity=".2"/><rect x="${r1(x)}" y="${r1(y)}" width="${st}" height="${st - 6}" fill="${c}"/><path d="M${r1(x)} ${r1(y + 5)}h${st}" stroke="${hi}" stroke-width="3"/>`;
            }
        } else if (k === 'plaza') {   // 廣場：中間噴水池，上下兩排店
            const r = Math.min(b.w, b.h) * 0.2;
            s += `<rect x="${r1(b.x + 40)}" y="${r1(b.y + 40)}" width="${r1(b.w - 80)}" height="${r1(b.h - 80)}" fill="${shade(T.walk, 10)}"/>`;
            s += `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${shade(T.walk, -12)}"/><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.7)}" fill="#86b4c6"/><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.18)}" fill="${hi}"/>`;
            s += row(b.x, b.y, b.w, 34, true, T, rng) + row(b.x, b.y + b.h - 34, b.w, 34, true, T, rng, true);
        } else if (k === 'club') {   // 俱樂部、酒吧：一棟暗色的樓，屋頂一圈霓虹、門口一條排隊的人
            const w = b.w * 0.62, h = b.h * 0.5, x = cx - w / 2, y = cy - h / 2 - 8, dark = shade(main, -45);
            s += house(x, y, w, h, dark, 10, false);
            s += `<rect x="${r1(x + 8)}" y="${r1(y + 8)}" width="${r1(w - 16)}" height="${r1(h - 16)}" rx="4" fill="none" stroke="${hi}" stroke-width="3" opacity=".9"/>`;
            s += `<circle cx="${r1(cx)}" cy="${r1(y + h / 2)}" r="${r1(Math.min(w, h) * 0.18)}" fill="${shade(dark, 20)}" stroke="${hi}" stroke-width="2"/>`;
            s += `<rect x="${r1(cx - 14)}" y="${r1(y + h - 2)}" width="28" height="8" fill="${hi}"/>`;
            for (let i = 0; i < 9; i++) s += `<circle cx="${r1(cx + 26 + i * 9)}" cy="${r1(y + h + 16 + (i % 2) * 2)}" r="3.2" fill="${T.roofs[i % T.roofs.length]}"/>`;
        } else if (k === 'mall') {   // 百貨、商場：一大棟、中間玻璃天井，旁邊停車場
            const w = b.w * 0.72, h = b.h * 0.5, x = cx - w / 2, y = b.y + 14;
            s += house(x, y, w, h, main, 12, false);
            s += `<rect x="${r1(x + w * 0.3)}" y="${r1(y + h * 0.25)}" width="${r1(w * 0.4)}" height="${r1(h * 0.5)}" fill="#a9cbd8" stroke="${shade(main, -40)}"/><path d="M${r1(x + w * 0.5)} ${r1(y + h * 0.25)}V${r1(y + h * 0.75)}M${r1(x + w * 0.3)} ${r1(y + h / 2)}H${r1(x + w * 0.7)}" stroke="#e8f2f5" stroke-width="2"/>`;
            const py = y + h + 22, pw = w;
            s += `<rect x="${r1(x)}" y="${r1(py)}" width="${r1(pw)}" height="${r1(b.y + b.h - py - 10)}" fill="${shade(T.road, 12)}"/>`;
            for (let i = 1; i < 10; i++) s += `<path d="M${r1(x + pw * i / 10)} ${r1(py)}v14" stroke="${T.line}" stroke-width="1.5" opacity=".7"/>`;
            for (let i = 0; i < 5; i++) if (rng() < 0.7) s += `<rect x="${r1(x + pw * (i * 2 + 0.2) / 10)}" y="${r1(py + 2)}" width="${r1(pw / 10 - 6)}" height="11" rx="2" fill="${T.roofs[i % T.roofs.length]}"/>`;
        } else if (k === 'street') {
            const n = 5, gap = b.w / n;
            s += `<rect x="${r1(b.x + 6)}" y="${r1(cy - 7)}" width="${r1(b.w - 12)}" height="14" fill="${T.walk}"/>`;
            for (let i = 0; i < n; i++) {
                const c = T.roofs[(i + 1) % T.roofs.length];
                s += house(b.x + i * gap + 5, b.y + 8, gap - 10, b.h / 2 - 22, c, 4, true);
                s += house(b.x + i * gap + 5, cy + 14, gap - 10, b.h / 2 - 22, T.roofs[(i + 3) % T.roofs.length], 4, true);
                s += `<rect x="${r1(b.x + i * gap + 8)}" y="${r1(cy - 18)}" width="${r1(gap - 16)}" height="8" fill="${hi}" opacity=".85"/>`;
            }
        } else if (k === 'cluster') {   // 擠成一團的聚落：小屋一間挨一間、歪歪的
            const st = 22;
            for (let y = b.y + 4; y < b.y + b.h - st; y += st - 3) for (let x = b.x + 4; x < b.x + b.w - st; x += st - 2) {
                if (rng() < 0.1) continue;
                s += house(x + (rng() - 0.5) * 4, y + (rng() - 0.5) * 4, st - 3 + rng() * 6, st - 6 + rng() * 5, T.roofs[Math.floor(rng() * T.roofs.length)], 2, rng() < 0.4);
            }
        } else {   // 一般大樓：照名字挑一種（中庭圍一圈、L 形、兩棟並排），同一區的大樓才不會長一樣
            const w = b.w * 0.62, h = b.h * 0.58, x = cx - w / 2, y = cy - h / 2, v = ord % 3;
            if (v === 0) {
                s += house(x, y, w, h, main, 12, false);
                s += `<rect x="${r1(x + w * 0.28)}" y="${r1(y + h * 0.28)}" width="${r1(w * 0.44)}" height="${r1(h * 0.44)}" fill="${shade(T.block, 18)}"/>` + tree(cx, cy, Math.min(w, h) * 0.12, T.tree);
            } else if (v === 1) {
                s += house(x, y, w, h * 0.42, main, 12, true) + house(x, y + h * 0.42, w * 0.42, h * 0.58, main, 12, true);
                s += `<rect x="${r1(x + w * 0.55)}" y="${r1(y + h * 0.58)}" width="${r1(w * 0.4)}" height="${r1(h * 0.3)}" rx="4" fill="${hi}" opacity=".85"/>`;
            } else {
                s += house(x, y, w * 0.46, h, main, 12, true) + house(x + w * 0.54, y, w * 0.46, h, shade(main, 14), 12, true);
                s += `<rect x="${r1(x + w * 0.46)}" y="${r1(cy - 6)}" width="${r1(w * 0.08)}" height="12" fill="${hi}"/>`;
            }
        }
        if (!/^(street|cluster|market|plaza|mall)$/.test(k)) {   // 地標四周：沿著街廓邊種一圈樹
            const gap = 30;
            for (let x = b.x + 14; x < b.x + b.w - 8; x += gap) { s += tree(x, b.y + 12, 8 + rng() * 3, T.tree); s += tree(x, b.y + b.h - 12, 8 + rng() * 3, T.tree); }
            for (let y = b.y + 14 + gap; y < b.y + b.h - gap; y += gap) { s += tree(b.x + 12, y, 8 + rng() * 3, T.tree); s += tree(b.x + b.w - 12, y, 8 + rng() * 3, T.tree); }
        }
        return s;
    }

    // 路上的車（照區名固定）：只停在真的有路的那幾段
    function cars(segs, rng) {
        const C = ['#d9d2c4', '#b94a3a', '#3f6e88', '#e0b050', '#5a5f66'];
        let s = '';
        segs.forEach(([x1, y1, x2, y2]) => {
            const n = Math.floor(Math.hypot(x2 - x1, y2 - y1) / 220 + rng());
            for (let i = 0; i < n; i++) {
                const t = 0.1 + rng() * 0.8, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t, side = rng() < 0.5 ? -7 : 7, c = C[Math.floor(rng() * C.length)];
                s += x1 === x2 ? `<rect x="${r1(x + side - 4)}" y="${r1(y)}" width="8" height="15" rx="2.5" fill="${c}" stroke="#0005" stroke-width=".8"/>` : `<rect x="${r1(x)}" y="${r1(y + side - 4)}" width="15" height="8" rx="2.5" fill="${c}" stroke="#0005" stroke-width=".8"/>`;
            }
        });
        return s;
    }

    // zone＝{ id, theme, facilities:[{ key, icon, x?, y? }] }；opt.saved＝上次的 cells（{ 設施key: 格id }）
    // 街廓怎麼切、設施在哪一格、哪幾格併成一塊：俯視（這支）和斜角（city_painter.js）共用同一份，存檔 zone_cells:: 才對得上
    function layout(zone, opt) {
        opt = opt || {};
        const T = THEMES[zone.theme] || THEMES._;
        const seed = 'zone|' + (zone.id || zone.name || '');
        const rng = rngOf(hashStr(seed));
        const facs = zone.facilities || [];
        const g = grid(rng, facs.length, T.water);
        const spans = {};
        const at = place(facs, g.cells, opt.saved, opt.fixed, spans);
        const byCell = {}; Object.keys(at).forEach(k => { byCell[at[k]] = k; });
        // 兩格都是一般民房的，有些併成一大塊（左右併），街廓才不會每塊一樣大
        const cellAt = (i, j) => g.cells[j * g.nx + i];
        const merged = new Set();
        const blocks = [];
        const spanOf = {}; Object.keys(spans).forEach(k2 => { spanOf[at[k2]] = spans[k2]; });
        const spanned = new Set(Object.values(spans));
        for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
            const c = cellAt(i, j);
            if (merged.has(c.id)) continue;
            const n = i + 1 < g.nx ? cellAt(i + 1, j) : null;
            if (n && spanOf[c.id] === n.id) { merged.add(n.id); blocks.push({ id: c.id, x0: c.x0, x1: n.x1, y0: c.y0, y1: c.y1, join: i }); continue; }
            if (n && spanned.has(n.id)) { blocks.push(c); continue; }
            if (n && !byCell[c.id] && !byCell[n.id] && rng() < 0.45) { merged.add(n.id); blocks.push({ id: c.id, x0: c.x0, x1: n.x1, y0: c.y0, y1: c.y1, join: i }); }
            else blocks.push(c);
        }
        return { T, seed, rng, facs, g, at, byCell, cellAt, merged, blocks, spans };
    }
    function paintZone(zone, opt) {
        opt = opt || {};
        const { T, seed, facs, g, at, byCell, cellAt, merged, blocks } = layout(zone, opt);
        // 直的（opt.portrait，手機直拿）：同一張街區沿對角線翻過來（x↔y），街廓、設施位置、存的格子都同一份，只是橫的路變直的；
        //   俯視的影子本來往右下，翻過來還是右下，不用改畫法
        const tall = !!opt.portrait;
        let s = tall
            ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VH} ${VW}" preserveAspectRatio="xMidYMid slice"><g transform="matrix(0 1 1 0 0 0)">`
            : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMid slice">`;
        s += `<rect width="${VW}" height="${VH}" fill="${T.road}"/>`;
        if (T.water === 'sea') s += `<path d="M0 ${g.bottom + 10}C${VW * 0.3} ${g.bottom - 10} ${VW * 0.6} ${g.bottom + 30} ${VW} ${g.bottom + 4}V${VH}H0Z" fill="#7fa9bd"/><path d="M0 ${g.bottom + 12}C${VW * 0.3} ${g.bottom - 8} ${VW * 0.6} ${g.bottom + 32} ${VW} ${g.bottom + 6}" fill="none" stroke="#e8f1f3" stroke-width="5" opacity=".7"/>`;
        // 有路的那幾段：橫的整條；直的除了被併掉的那幾格
        const segs = [];
        g.ys.slice(1, -1).forEach(y => segs.push([0, y, VW, y]));
        for (let j = 0; j < g.ny; j++) for (let i = 1; i < g.nx; i++) if (!merged.has(cellAt(i, j).id)) segs.push([g.xs[i], g.ys[j], g.xs[i], g.ys[j + 1]]);
        blocks.forEach(c => { s += `<rect x="${r1(c.x0 + RW / 2)}" y="${r1(c.y0 + RW / 2)}" width="${r1(c.x1 - c.x0 - RW)}" height="${r1(c.y1 - c.y0 - RW)}" rx="10" fill="${T.walk}"/>`; });
        s += `<path d="${segs.map(q => `M${q[0]} ${q[1]}L${q[2]} ${q[3]}`).join('')}" stroke="${T.line}" stroke-width="2" stroke-dasharray="14 12" opacity=".55" fill="none"/>`;
        if (T.water === 'river' && g.ys.length > 2) {   // 河沿著一條橫的大路流，直的路變成橋
            const y = g.ys[1];
            s += `<path d="M0 ${y}C${VW * 0.3} ${y - 12} ${VW * 0.7} ${y + 12} ${VW} ${y}" fill="none" stroke="#86b4c6" stroke-width="40"/>`;
            g.xs.slice(1, -1).forEach(x => { s += `<rect x="${x - 15}" y="${y - 26}" width="30" height="52" fill="${T.road}" stroke="${shade(T.road, -30)}" stroke-width="2"/>`; });
        }
        s += cars(segs, rngOf(hashStr(seed + '|cars')));
        const pins = [], ords = {};
        blocks.forEach(c => {
            const b = inner(c), key = byCell[c.id];
            s += `<rect x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" rx="6" fill="${T.block}"/>`;
            if (key) {
                const f = facs.find(x => x.key === key);
                const kind = kindOf(f); ords[kind] = (ords[kind] || 0) + 1;
                s += landmark(b, f, T, rngOf(hashStr(seed + '|' + key)), ords[kind] - 1);
                pins.push({ key, x: (b.x + b.w / 2) / VW, y: (b.y + b.h / 2) / VH });
            } else s += filler(b, T, rngOf(hashStr(seed + '|cell|' + c.id)));
        });
        s += tall ? '</g></svg>' : '</svg>';
        if (tall) return { svg: s, pins: pins.map(p => ({ key: p.key, x: p.y, y: p.x })), cells: at, vw: VH, vh: VW };
        return { svg: s, pins, cells: at, vw: VW, vh: VH };
    }

    win.ZONE_PAINTER = { paintZone, layout, kindOf, inner, THEMES, VW, VH, RW, WALK };
    if (win !== window) window.ZONE_PAINTER = win.ZONE_PAINTER;
})();
