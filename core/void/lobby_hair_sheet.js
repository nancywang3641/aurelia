// ----------------------------------------------------------------
// [檔案] core/void/lobby_hair_sheet.js
// 職責：把一張「三欄髮片圖」變成衣櫥小人自己的一頂頭髮（不轉頭，一整片）。
//   三欄＝左：裝上新髮型的正面小人頭／中：同一片前髮（額頭透明）／右：同一片實心後髮；三欄同一個比例、同一個位置。
//   版型和提示詞照 參考資料/HAIR_SPRITE_LAB.js 的「三欄」（四格那種要分清左右鬢，模型常拆不準，這裡不用）。
//   1. kit(常客 id)：拿那位常客的角色包、頭髮四塊換成一塊記號方塊畫一次，量方塊＝頭髮座標對畫面哪裡，拿掉方塊＝光頭；
//      光頭正面裁成一張「無髮小人頭」參考圖（bald），給模型抓頭寬、額頭、耳位。
//   2. fromTrio(圖, kit)：左欄的皮膚（臉＋耳朵）對光頭的皮膚範圍（左右最寬、最下緣）算縮放和位置，中、右欄照同一個換算；
//      每欄挑頭髮（不透明、不白、不是膚色），顏色分三群描成外框。中欄＝前髮（畫在臉上面），右欄＝後髮（畫在頭後面），
//      右欄左右翻過來＝背面那片。側面沒有，lobby_ember.js 拿常客的側面頭髮染成這頂的主色。
//      回 { front, back, backFront, src(主色), colored:true }，交給 LobbyEmber.setHair。
//   要排在 lobby_ember.js 後面。拿不到衣櫥就回 null，叫的那邊照舊用常客的頭髮。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const E = () => win.LobbyEmber || window.LobbyEmber;

    // 量光頭用的畫布大小和範圍（小人畫面座標）；長寬比一樣
    const CW = 480, CH = 512;
    const BOX = { x: 0, y: -30, w: 380, h: 405 };
    const MARK = 'ff00fe';
    const MARK_SVG = '<rect x="100" y="100" width="100" height="100" fill="#' + MARK + '"/>';
    const DRESS = 'student-boy';   // 量光頭時穿的衣服（領子蓋住脖子）

    // ── 提示詞：照 參考資料/HAIR_SPRITE_LAB.js 的三欄（第一張＝照片、第二張＝無髮小人頭）
    const P_HEAD = '第一張圖只決定髮型與髮色。第二張圖是無髮小人頭型的尺寸基準。若第二張有多視圖，只看最左側的正面。以同一個頭寬、額頭高度、耳位和下巴位置決定各髮片的大小和落點。左欄使用第二張圖的正面頭型與五官，保留原表情。中右欄的髮片維持左欄的相對尺寸。';
    const P_SHAPE = '第一張圖是髮型輪廓、髮束方向、長度、髮色與挑染位置的唯一來源。轉成正面 Q 版，保留原髮型的髮縫、頭頂高度、兩側長度及不對稱。照片看不到的後髮，沿可見的頭頂、耳側和後頸輪廓自然補齊。忽略照片中的臉、衣服、髮飾、背景及光照。';
    const P_STYLE = '只畫少數寬髮塊，使用平塗主色和低對比大片陰影，細線只沿外輪廓及主要髮塊交界。簡化髮絲細節，保留髮型的大輪廓。禁止單根髮絲、飛絲、排線、線狀高光、髮絲紋理與細碎髮束。原圖若有挑染，保留在同一側，畫成一塊連續色塊。';
    const P_TRIO = '輸出橫向等寬三欄。左欄是一張裝上新髮型的正面小人頭。中欄是左欄所用的同一片完整前髮，含原有的左右鬢髮，露出的額頭區為透明。右欄是左欄所用的同一片實心後髮，從同一正面方向看，補齊被臉遮住的區域，沒有臉洞。中右兩欄只有頭髮。';
    const P_SHEET = '各件使用同一個頭型比例和正面角度，輪廓完整，格間及四周留寬透明間距。輸出一張真正帶透明 alpha 的 PNG。禁止額外物件、文字、分隔線、棋盤格與投影。';
    const prompt = () => [P_HEAD, P_SHAPE, P_STYLE, P_TRIO, P_SHEET].join('\n\n');

    // ── 小工具
    function loadImg(src) {
        return new Promise((ok, no) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => no(new Error('圖讀不進來')); im.src = src; });
    }
    async function svgCanvas(svg, w, h) {
        const s = svg.replace('<svg ', '<svg width="' + w + '" height="' + h + '" ');
        const url = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' }));
        try {
            const im = await loadImg(url);
            const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
            const cx = cv.getContext('2d', { willReadFrequently: true });
            cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h);
            cx.drawImage(im, 0, 0, w, h);
            return cv;
        } finally { URL.revokeObjectURL(url); }
    }
    // 小人畫面座標 → 頭髮座標：同一張圖量記號方塊（頭髮座標 100,100～200,200）在畫面上的位置
    function measure(svg) {
        const host = document.createElement('div');
        host.style.cssText = 'position:fixed;left:-9999px;top:0;width:' + CW + 'px;height:' + CH + 'px;visibility:hidden';
        host.innerHTML = svg.replace('<svg ', '<svg width="' + CW + '" height="' + CH + '" ');
        document.body.appendChild(host);
        try {
            const sv = host.querySelector('svg'), r = sv && sv.querySelector('[fill="#' + MARK + '"]');
            if (!r) return null;
            const m = sv.getScreenCTM().inverse().multiply(r.getScreenCTM());
            return { a: m.a, d: m.d, e: m.e, f: m.f };
        } finally { host.remove(); }
    }

    // ── 像素分類
    const isSkin = (r, g, b) => r > 170 && g > 120 && r - b > 18 && r >= g && g >= b - 6;
    const lumOf = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
    function maskOf(data, w, h, fn) { const m = new Uint8Array(w * h); for (let i = 0, k = 0; i < m.length; i++, k += 4) m[i] = fn(data[k], data[k + 1], data[k + 2], data[k + 3]) ? 1 : 0; return m; }

    // 連在一起的塊（四連通）：回每格塊號、每塊面積
    function label(m, w, h) {
        const lab = new Int32Array(w * h).fill(-1), area = [], stack = [];
        for (let i = 0; i < m.length; i++) {
            if (!m[i] || lab[i] >= 0) continue;
            const id = area.length; let n = 0;
            lab[i] = id; stack.push(i);
            while (stack.length) {
                const p = stack.pop(); n++;
                const x = p % w, y = (p / w) | 0;
                if (x > 0 && m[p - 1] && lab[p - 1] < 0) { lab[p - 1] = id; stack.push(p - 1); }
                if (x < w - 1 && m[p + 1] && lab[p + 1] < 0) { lab[p + 1] = id; stack.push(p + 1); }
                if (y > 0 && m[p - w] && lab[p - w] < 0) { lab[p - w] = id; stack.push(p - w); }
                if (y < h - 1 && m[p + w] && lab[p + w] < 0) { lab[p + w] = id; stack.push(p + w); }
            }
            area.push(n);
        }
        return { lab, area };
    }
    // 只留夠大的塊（比最大那塊的 frac 還小、或小於 min 格的丟掉）
    function keepBig(m, w, h, frac, min) {
        const { lab, area } = label(m, w, h), big = Math.max(0, ...area), out = new Uint8Array(w * h);
        for (let i = 0; i < m.length; i++) if (lab[i] >= 0 && area[lab[i]] >= Math.max(min, big * frac)) out[i] = 1;
        return out;
    }
    // 補洞：從邊緣灌，灌不到的空格＝洞（面積小於 maxHole 才補，大洞是真的空隙；null＝全補）
    function fillHoles(m, w, h, maxHole) {
        const inv = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) inv[i] = m[i] ? 0 : 1;
        const { lab, area } = label(inv, w, h), edge = new Set();
        for (let x = 0; x < w; x++) { edge.add(lab[x]); edge.add(lab[(h - 1) * w + x]); }
        for (let y = 0; y < h; y++) { edge.add(lab[y * w]); edge.add(lab[y * w + w - 1]); }
        const out = m.slice();
        for (let i = 0; i < m.length; i++) if (!m[i] && !edge.has(lab[i]) && (maxHole == null || area[lab[i]] <= maxHole)) out[i] = 1;
        return out;
    }
    function morph(m, w, h, r, dil) {
        const t = new Uint8Array(w * h), o = new Uint8Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            let v = dil ? 0 : 1;
            for (let i = -r; i <= r; i++) { const X = x + i; const s = X < 0 || X >= w ? 0 : m[y * w + X]; if (dil ? s : !s) { v = dil ? 1 : 0; break; } }
            t[y * w + x] = v;
        }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            let v = dil ? 0 : 1;
            for (let i = -r; i <= r; i++) { const Y = y + i; const s = Y < 0 || Y >= h ? 0 : t[Y * w + x]; if (dil ? s : !s) { v = dil ? 1 : 0; break; } }
            o[y * w + x] = v;
        }
        return o;
    }
    const open = (m, w, h, r) => morph(morph(m, w, h, r, false), w, h, r, true);
    const close = (m, w, h, r) => morph(morph(m, w, h, r, true), w, h, r, false);
    function bbox(m, w) {
        let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
        for (let i = 0; i < m.length; i++) if (m[i]) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        return x1 < 0 ? null : { x0, x1, y0, y1 };
    }

    // ── 描外框：格子邊上的有向邊連成圈（裡面在右手邊），外圈順時針、洞逆時針，填色用 evenodd
    function loops(m, w, h) {
        const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x];
        const from = new Map(), edges = [];
        const add = (x0, y0, x1, y1) => { const e = { x0, y0, x1, y1, used: false }; edges.push(e); const k = x0 + ',' + y0; (from.get(k) || from.set(k, []).get(k)).push(e); };
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if (!m[y * w + x]) continue;
            if (!at(x, y - 1)) add(x, y, x + 1, y);
            if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1);
            if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1);
            if (!at(x - 1, y)) add(x, y + 1, x, y);
        }
        const out = [];
        for (const e0 of edges) {
            if (e0.used) continue;
            const pts = []; let e = e0;
            while (e && !e.used) {
                e.used = true; pts.push([e.x0, e.y0]);
                const cand = (from.get(e.x1 + ',' + e.y1) || []).filter(n => !n.used);
                if (cand.length <= 1) { e = cand[0]; continue; }
                // 兩個圈在一個角上碰到：往右轉那條，圈才不會串在一起
                const dx = e.x1 - e.x0, dy = e.y1 - e.y0;
                e = cand.find(n => n.x1 - n.x0 === -dy && n.y1 - n.y0 === dx) || cand[0];
            }
            if (pts.length >= 8) out.push(pts);
        }
        return out;
    }
    // Douglas-Peucker（閉合）：一圈切成兩段（起點、離起點最遠那點），各自簡化；不用遞迴（大圈幾千點會爆堆疊）
    function simplify(pts, eps) {
        if (pts.length < 4) return pts;
        let far = 0, fd = -1;
        for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; far = i; } }
        const ring = pts.concat([pts[0]]);
        const half = (a, b) => {
            const keep = new Uint8Array(b - a + 1); keep[0] = 1;
            const st = [[a, b]];
            while (st.length) {
                const [s, e] = st.pop();
                const [x0, y0] = ring[s], [x1, y1] = ring[e], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
                let best = -1, bi = -1;
                for (let i = s + 1; i < e; i++) { const d = Math.abs((ring[i][0] - x0) * dy - (ring[i][1] - y0) * dx) / L; if (d > best) { best = d; bi = i; } }
                if (best > eps) { keep[bi - a] = 1; st.push([s, bi], [bi, e]); }
            }
            const out = []; for (let i = a; i < b; i++) if (keep[i - a]) out.push(ring[i]);
            return out;
        };
        return half(0, far).concat(half(far, ring.length - 1));
    }
    const area2 = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
    // 一圈點 → 圓滑的閉合曲線（經過每段中點，點本身當控制點）
    function pathOf(rings, map) {
        let d = '';
        const f = (v) => (Math.round(v * 10) / 10).toString();
        for (const r of rings) {
            const p = r.map(map), n = p.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            const m0 = mid(p[n - 1], p[0]);
            d += 'M' + f(m0[0]) + ' ' + f(m0[1]);
            for (let i = 0; i < n; i++) { const c = p[i], m1 = mid(c, p[(i + 1) % n]); d += 'Q' + f(c[0]) + ' ' + f(c[1]) + ' ' + f(m1[0]) + ' ' + f(m1[1]); }
            d += 'Z';
        }
        return d;
    }
    // layers：[[色, 遮罩], …]，照順序疊
    function layerSvg(layers, w, h, map, eps) {
        let s = '';
        for (const [hex, m] of layers) {
            if (!m) continue;
            const rings = loops(m, w, h).map(r => simplify(r, eps)).filter(r => r.length >= 3 && area2(r) >= eps * eps * 6);
            if (rings.length) s += '<path d="' + pathOf(rings, map) + '" fill="' + hex + '" fill-rule="evenodd"/>';
        }
        return s ? '<g data-hair-sheet="1">' + s + '</g>' : '';
    }
    const hexOf = (c) => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

    // 頭髮的顏色分三群（主色、陰影、描線那類），回 [{ c:[r,g,b], n }]，照數量多到少
    function palette(data, mask) {
        const px = [];
        const step = Math.max(1, Math.floor(mask.reduce((s, v) => s + v, 0) / 20000));
        for (let i = 0, k = 0, n = 0; i < mask.length; i++, k += 4) if (mask[i] && (n++ % step === 0)) px.push([data[k], data[k + 1], data[k + 2]]);
        if (!px.length) return [];
        px.sort((a, b) => lumOf(...a) - lumOf(...b));
        let cs = [0.1, 0.5, 0.9].map(q => px[Math.min(px.length - 1, Math.floor(q * px.length))].slice());
        let counts = [0, 0, 0];
        for (let it = 0; it < 10; it++) {
            const sum = cs.map(() => [0, 0, 0]); counts = [0, 0, 0];
            for (const p of px) {
                let bi = 0, bd = Infinity;
                cs.forEach((c, j) => { const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (d < bd) { bd = d; bi = j; } });
                sum[bi][0] += p[0]; sum[bi][1] += p[1]; sum[bi][2] += p[2]; counts[bi]++;
            }
            cs = cs.map((c, j) => counts[j] ? sum[j].map(v => v / counts[j]) : c);
        }
        return cs.map((c, j) => ({ c, n: counts[j] })).filter(x => x.n > 0).sort((a, b) => b.n - a.n);
    }

    // ── 光頭小人一套：正面、背面的座標換算和頭的範圍、正面光頭參考圖。同一個頭（常客 id）做一次就留著
    const _kits = new Map();
    function kit(base) {
        base = base || 'student-boy';
        if (_kits.has(base)) return _kits.get(base);
        const p = (async () => {
            if (!E() || !E().headPack || !E().packChar) return null;
            const head = await E().headPack(base);
            if (!head) return null;
            // 衣服一律穿男學生那套、配件拿掉：開領的衣服脖子胸口跟臉連成一塊皮膚，下巴會量到胸口（整頂頭髮被放大往下挪）
            const dress = base === DRESS ? head : (await E().headPack(DRESS)) || head;
            const outfit = dress.outfit ? Object.assign({}, dress.outfit, { acc: [] }) : dress.outfit;
            const pack = Object.assign({}, head, { outfit, front: MARK_SVG, back: '', sideHair: { back: '', front: MARK_SVG }, backHair: { back: '', front: MARK_SVG } });
            const c = await E().packChar(pack, 'cream');
            if (!c) return null;
            const views = {};
            try {
                for (const view of ['front', 'back', 'side']) {
                    const svg = c.frame({ view, t: 0, motion: 'idle', blink: 0, box: BOX });
                    const cal = measure(svg);
                    if (!cal) return null;
                    views[view] = { cal, bald: svg.replace(new RegExp('<rect[^>]*#' + MARK + '[^>]*?(/>|></rect>)', 'gi'), '') };
                }
            } finally { try { c.dispose(); } catch (e) {} }
            const sx = BOX.w / CW, sy = BOX.h / CH;
            for (const view of Object.keys(views)) {
                const v = views[view], cv = await svgCanvas(v.bald, CW, CH), cx = cv.getContext('2d', { willReadFrequently: true });
                const id = cx.getImageData(0, 0, CW, CH), skin = maskOf(id.data, CW, CH, isSkin);
                const { lab, area } = label(skin, CW, CH);
                let best = -1; area.forEach((a, i) => { if (best < 0 || a > area[best]) best = i; });
                let bottom = 0;
                for (let i = 0; i < lab.length; i++) if (lab[i] === best) bottom = Math.max(bottom, (i / CW) | 0);
                // 頭＝最大那塊皮膚＋最下緣以上的其他皮膚塊（耳朵跟臉中間隔著描線，連不起來）；下面的手不算
                const lowOf = new Map(); for (let i = 0; i < lab.length; i++) if (lab[i] >= 0) { const y = (i / CW) | 0; lowOf.set(lab[i], Math.max(lowOf.get(lab[i]) || 0, y)); }
                let hm = new Uint8Array(CW * CH);
                for (let i = 0; i < hm.length; i++) { const l = lab[i]; if (l >= 0 && (l === best || (area[l] >= 150 && lowOf.get(l) <= bottom))) hm[i] = 1; }
                const b = bbox(hm, CW);
                // 皮膚範圍換成小人畫面座標（左右最寬＝耳朵外緣、最下緣＝下巴）
                v.skin = { x0: BOX.x + b.x0 * sx, x1: BOX.x + (b.x1 + 1) * sx, y1: BOX.y + (b.y1 + 1) * sy };
                if (view === 'front') {
                    // 正面光頭參考圖：頭以外塗白，裁成正方形（頭寬 1.5 倍）
                    const keep = morph(fillHoles(close(hm, CW, CH, 3), CW, CH, null), CW, CH, 3, true), d = id.data;
                    for (let i = 0; i < keep.length; i++) if (!keep[i]) { const k4 = i * 4; d[k4] = d[k4 + 1] = d[k4 + 2] = 255; }
                    cx.putImageData(id, 0, 0);
                    const side = Math.round((b.x1 - b.x0) * 1.5), mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2;
                    const out = document.createElement('canvas'); out.width = out.height = 640;
                    const ox = out.getContext('2d'); ox.fillStyle = '#fff'; ox.fillRect(0, 0, 640, 640);
                    ox.drawImage(cv, mx - side / 2, my - side / 2, side, side, 0, 0, 640, 640);
                    v.ref = out.toDataURL('image/png');
                }
                delete v.bald;
            }
            return { base, views, bald: views.front.ref };
        })().catch(e => { console.warn('[LobbyHairSheet] 光頭小人沒做成', e); _kits.delete(base); return null; });
        _kits.set(base, p);
        return p;
    }

    // ── 三欄圖 → 頭髮
    async function fromTrio(url, k) {
        if (!k) return null;
        const im = await loadImg(url);
        const W = im.naturalWidth, H = im.naturalHeight, pw = Math.floor(W / 3);
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(im, 0, 0);
        const panel = (i) => cx.getImageData(i * pw, 0, pw, H).data;
        // 對位：左欄的皮膚（臉＋耳朵）左右最寬、最下緣，對光頭正面的同一組
        const L = panel(0), skin = keepBig(maskOf(L, pw, H, (r, g, b, a) => a > 128 && isSkin(r, g, b)), pw, H, 0.02, 60);
        const sb = bbox(skin, pw);
        if (!sb || sb.x1 - sb.x0 < pw * 0.15) throw new Error('左欄找不到小人的臉，對不了位置');
        const F = k.views.front, B = k.views.back;
        const s = (F.skin.x1 - F.skin.x0) / (sb.x1 + 1 - sb.x0);
        const toFrame = ([px, py]) => [F.skin.x0 + (px - sb.x0) * s, F.skin.y1 + (py - (sb.y1 + 1)) * s];
        const toHair = (cal) => ([x, y]) => [(x - cal.e) / cal.a, (y - cal.f) / cal.d];
        const front = toHair(F.cal), back = toHair(B.cal);
        // 背面＝後髮左右翻過來，翻的中線是頭的中線；上下照背面頭的下緣
        const cf = (F.skin.x0 + F.skin.x1) / 2, cb = (B.skin.x0 + B.skin.x1) / 2, dyB = B.skin.y1 - F.skin.y1;
        const eps = Math.max(0.8, 0.9 / s);   // 簡化誤差約 0.9 個小人單位，換成這張圖的像素（再細檔案大、小人每格重畫會慢，看不出差別）
        const hairOf = (data) => {
            let m = maskOf(data, pw, H, (r, g, b, a) => a > 128 && !(Math.min(r, g, b) > 236) && !isSkin(r, g, b));
            m = keepBig(open(close(m, pw, H, 1), pw, H, 1), pw, H, 0.03, 80);
            return fillHoles(m, pw, H, 40);
        };
        const layersOf = (data, m) => {
            const pal = palette(data, m);
            if (!pal.length) return { layers: [], main: null };
            const lab = new Uint8Array(m.length);
            for (let i = 0, kk = 0; i < m.length; i++, kk += 4) {
                if (!m[i]) continue;
                let bi = 0, bd = Infinity;
                pal.forEach((p, j) => { const d = (data[kk] - p.c[0]) ** 2 + (data[kk + 1] - p.c[1]) ** 2 + (data[kk + 2] - p.c[2]) ** 2; if (d < bd) { bd = d; bi = j; } });
                lab[i] = bi + 1;
            }
            // 數量最多那色鋪滿整片，其他照亮到暗疊上去
            const rest = pal.slice(1).map((p, j) => ({ p, j: j + 1 })).sort((a, b) => lumOf(...b.p.c) - lumOf(...a.p.c));
            const layers = [[hexOf(pal[0].c), m]];
            for (const { p, j } of rest) {
                const mm = new Uint8Array(m.length); for (let i = 0; i < m.length; i++) if (lab[i] === j + 1) mm[i] = 1;
                layers.push([hexOf(p.c), keepBig(mm, pw, H, 0, 25)]);
            }
            return { layers, main: hexOf(pal[0].c) };
        };
        const mid = panel(1), right = panel(2);
        const fm = hairOf(mid), bm = hairOf(right);
        const fl = layersOf(mid, fm), bl = layersOf(right, bm);
        if (!fl.layers.length && !bl.layers.length) throw new Error('中欄、右欄都找不到頭髮');
        const out = {
            colored: true,
            src: bl.main || fl.main,
            front: layerSvg(fl.layers, pw, H, (p) => front(toFrame(p)), eps),
            back: layerSvg(bl.layers, pw, H, (p) => front(toFrame(p)), eps),
            backFront: layerSvg(bl.layers, pw, H, (p) => { const [x, y] = toFrame(p); return back([cb + (cf - x), y + dyB]); }, eps),
        };
        return out;
    }

    // ── 四格（實驗中，參考資料/HAIR_SPRITE_LAB.js 的「四格・綠臉」）：正面臉（綠）／前髮／背髮／側臉（綠）
    //   綠色臉是定位點：純綠不會跟髮色、膚色混，臉＋耳朵的範圍量得準（三欄靠膚色，髮色近膚色或瀏海蓋大半張臉就會歪）。
    //   正面：綠臉左右最寬、最下緣對光頭正面的耳朵外緣、下巴；前髮那格、背髮那格照同一個換算（提示詞要四格同一個頭大小、同一個高度）。
    //   側面：綠臉最前緣（鼻尖那邊）、最下緣對光頭側面的同一組，縮放沿用正面；臉朝右就先左右翻（衣櫥的側面臉朝左）。
    //   背髮那格＝從後面看。第三格自己量頭頂和中線，對正後左右翻過來當正面的後髮。
    const QUAD_EXAMPLE = 'https://raw.githubusercontent.com/nancywang3641/sound-files/36825ccfe6a8d80ed7edc9daad08602ea2810944/hair_quad_v1/example.webp';
    const P_QUAD = '輸出橫向等寬四欄，四欄的頭一樣大、頭頂和下巴在同一個高度。第一欄「正面臉」：裝上新髮型的正面小人頭，臉和兩邊耳朵塗成一整片純綠色 #00FF00（不畫五官、不畫陰影；綠臉和耳朵不描邊、沒有外框線，邊緣直接就是純綠色），頭髮照常畫在綠臉上面。第二欄「前髮面」：第一欄那片完整前髮（含左右鬢髮），露出額頭的地方透明。第三欄「背髮面」：同一頭髮從正後方看，整片實心，沒有臉。第四欄「側臉」：同一頭髮的正側面，臉朝畫面左邊，臉和耳朵一樣塗成純綠色 #00FF00，一樣不描邊。除了兩欄的綠臉，四欄都只有頭髮，不畫脖子和身體。頭髮貼著第二張光頭的頭型長：頭頂只比光頭的頭頂高出一點，兩側只比耳朵寬出一點；照片裡本來就很蓬的髮型才照照片畫蓬。';
    const P_QUAD_REF = '第三張圖只示範四欄的排法和綠色臉的畫法，不要沿用它的髮型、髮色和頭的大小。';
    const promptQuad = () => [P_HEAD, P_SHAPE, P_STYLE, P_QUAD, P_QUAD_REF, P_SHEET].join('\n\n');
    const isGreen = (r, g, b, a) => a > 128 && g > 170 && r < 120 && b < 120 && g - Math.max(r, b) > 90;
    async function fromQuad(url, k) {
        if (!k || !k.views.side) return null;
        const im = await loadImg(url);
        const W = im.naturalWidth, H = im.naturalHeight, pw = Math.floor(W / 4);
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(im, 0, 0);
        const panel = (i) => cx.getImageData(i * pw, 0, pw, H).data;
        const greenBox = (data, name) => {
            const g = keepBig(maskOf(data, pw, H, isGreen), pw, H, 0.02, 60), b = bbox(g, pw);
            if (!b || b.x1 - b.x0 < pw * 0.12) throw new Error(name + '找不到綠色的臉，對不了位置');
            // 模型常給綠臉描一圈深色外框（提示詞叫它別描，還是可能描）：框線算臉的一部分，不然量到的臉變小、頭髮被放大。
            //   左右耳朵外面接的常是頭髮（也是深色），分不出框線和頭髮，所以只從下巴往下量框線多粗（下面通常是透明），左右、下面都補同一個粗細
            const lumAt = (x, y) => { const k = (y * pw + x) * 4; return data[k + 3] > 128 ? lumOf(data[k], data[k + 1], data[k + 2]) : 255; };
            let line = 0;
            const cols = []; for (let x = b.x0; x <= b.x1; x++) if (g[b.y1 * pw + x]) cols.push(x);
            if (cols.length) {
                const x = cols[Math.floor(cols.length / 2)], cap = Math.max(2, Math.round(pw * 0.015));
                for (let y = b.y1 + 1; y < H && line <= cap && lumAt(x, y) < 120; y++) line++;
                if (line > cap) line = 0;   // 一路深下去＝不是框線（例如下面接著頭髮），不補
            }
            return { b: { x0: b.x0 - line, x1: b.x1 + line, y0: b.y0, y1: b.y1 + line }, m: g, line };
        };
        // 頭髮：不透明、不白、不綠；綠臉邊上那圈反鋸齒（綠混髮色）也不算
        const hairOf = (data, face) => {
            let m = maskOf(data, pw, H, (r, g, b, a) => a > 128 && !(Math.min(r, g, b) > 236) && !(g > 150 && g - Math.max(r, b) > 50));
            m = keepBig(open(close(m, pw, H, 1), pw, H, 1), pw, H, 0.03, 80);
            const hair = fillHoles(m, pw, H, 40);
            // 補縫會填回髮束之間的窄綠邊，分色前扣掉已確認的臉和耳朵。
            if (face) for (let i = 0; i < hair.length; i++) if (face[i]) hair[i] = 0;
            return hair;
        };
        const layersOf = (data, m) => {
            const pal = palette(data, m);
            if (!pal.length) return { layers: [], main: null };
            const lab = new Uint8Array(m.length);
            for (let i = 0, kk = 0; i < m.length; i++, kk += 4) {
                if (!m[i]) continue;
                let bi = 0, bd = Infinity;
                pal.forEach((p, j) => { const d = (data[kk] - p.c[0]) ** 2 + (data[kk + 1] - p.c[1]) ** 2 + (data[kk + 2] - p.c[2]) ** 2; if (d < bd) { bd = d; bi = j; } });
                lab[i] = bi + 1;
            }
            const rest = pal.slice(1).map((p, j) => ({ p, j: j + 1 })).sort((a, b) => lumOf(...b.p.c) - lumOf(...a.p.c));
            const layers = [[hexOf(pal[0].c), m]];
            for (const { p, j } of rest) {
                const mm = new Uint8Array(m.length); for (let i = 0; i < m.length; i++) if (lab[i] === j + 1) mm[i] = 1;
                layers.push([hexOf(p.c), keepBig(mm, pw, H, 0, 25)]);
            }
            return { layers, main: hexOf(pal[0].c) };
        };
        const F = k.views.front, B = k.views.back, S = k.views.side;
        const toHair = (cal) => ([x, y]) => [(x - cal.e) / cal.a, (y - cal.f) / cal.d];
        // 正面：綠臉 → 光頭正面
        const G0 = greenBox(panel(0), '正面臉那格'), g0 = G0.b;
        const s = (F.skin.x1 - F.skin.x0) / (g0.x1 + 1 - g0.x0);
        // 左右照耳朵外緣、上下照下巴（量過：模型畫的綠臉「耳朵到下巴」跟小人的比例幾乎一樣，0.238 對 0.247，照耳朵或照下巴差不到 3 個單位）
        const toFrame = ([px, py]) => [F.skin.x0 + (px - g0.x0) * s, F.skin.y1 + (py - (g0.y1 + 1)) * s];
        const cf = (F.skin.x0 + F.skin.x1) / 2, cb = (B.skin.x0 + B.skin.x1) / 2, dyB = B.skin.y1 - F.skin.y1;
        const eps = Math.max(0.8, 0.9 / s);
        const front = toHair(F.cal), backC = toHair(B.cal), sideC = toHair(S.cal);
        const P1 = panel(1), P2 = panel(2), P3 = panel(3);
        const fm = hairOf(P1), bm = hairOf(P2);
        const fl = layersOf(P1, fm), bl = layersOf(P2, bm);
        if (!fl.layers.length && !bl.layers.length) throw new Error('前髮、背髮那兩格都找不到頭髮');
        const out = {
            colored: true,
            src: bl.main || fl.main,
            front: layerSvg(fl.layers, pw, H, (p) => front(toFrame(p)), eps),
            back: '', backFront: '',
        };
        // 各欄留白不一定相同。只量背髮頭頂到耳朵附近的寬度，避免偏一邊的長髮拉歪中線。
        const rear = bbox(bm, pw);
        if (rear) {
            const faceHair = bbox(hairOf(panel(0), G0.m), pw), top = faceHair ? faceHair.y0 : rear.y0;
            const headW = g0.x1 + 1 - g0.x0, rearH = rear.y1 + 1 - rear.y0;
            const crown = bbox(bm.subarray(0, (rear.y0 + Math.round(headW * 0.7)) * pw), pw);
            const midB = (crown.x0 + crown.x1 + 1) / 2, topY = toFrame([0, top])[1];
            // 第一格沒有過下巴的髮尾、背髮也只差一點才算短髮。正面後髮等比收在兩耳內，下巴留出弧面。
            // 真長髮和背面照原比例，不切掉髮尾。
            const short = faceHair && faceHair.y1 <= g0.y1 && rearH <= g0.y1 + 1 - top + headW * 0.1;
            const fitH = F.skin.y1 - topY - headW * s * 0.05;
            const rearScale = short ? Math.min(s, headW * s / (crown.x1 + 1 - crown.x0), fitH / rearH) : s;
            const rearY = short ? topY + (fitH - rearScale * rearH) / 2 : topY;
            out.back = layerSvg(bl.layers, pw, H, ([x, y]) => front([cf - (x - midB) * rearScale, rearY + (y - rear.y0) * rearScale]), eps);
            out.backFront = layerSvg(bl.layers, pw, H, ([x, y]) => backC([cb + (x - midB) * s, topY + dyB + (y - rear.y0) * s]), eps);
        }
        // 側面：臉朝哪邊（綠臉中心在頭髮中心的哪一邊）；朝右先翻
        const gS = greenBox(P3, '側臉那格'), hm3 = hairOf(P3, gS.m), hb = bbox(hm3, pw);
        if (hb) {
            const gc = (gS.b.x0 + gS.b.x1) / 2, hc = (hb.x0 + hb.x1) / 2, flip = gc > hc;
            const fx = (px) => flip ? pw - 1 - px : px;
            const noseX = flip ? pw - 1 - gS.b.x1 : gS.b.x0;   // 翻完之後最前緣（左邊）
            const toSide = ([px, py]) => [S.skin.x0 + (fx(px) - noseX) * s, S.skin.y1 + (py - (gS.b.y1 + 1)) * s];
            // 下巴那條橫線以上整片放頭前面（蓋住整顆頭），以下才放身體後面（長髮垂在背後）。
            //   以前照「落在光頭上／頭外面」切：切口貼著頭的輪廓，修整時一縮放、一挪動，切口離開頭的邊就露出一圈頭皮。
            //   兩片同一套顏色（整頂一起分色再切），重疊幾列免得初始接縫透光
            const all = layersOf(P3, hm3), cut = gS.b.y1 + 1, OV = 3;
            const rows = (keep) => all.layers.map(([hex, mm]) => {
                const o = new Uint8Array(mm.length);
                for (let i = 0; i < mm.length; i++) if (mm[i] && keep((i / pw) | 0)) o[i] = 1;
                return [hex, o];
            });
            out.sideFront = layerSvg(rows(y => y <= cut + OV), pw, H, (p) => sideC(toSide(p)), eps);
            out.sideBack = layerSvg(rows(y => y > cut), pw, H, (p) => sideC(toSide(p)), eps);
            out.sideCut = sideC([0, S.skin.y1])[1];
        }
        return out;
    }

    const api = { kit, prompt, fromTrio, SIZE: '1536x1024', promptQuad, fromQuad, QUAD_EXAMPLE, QUAD_SIZE: '1536x1024' };
    win.LobbyHairSheet = api;
    window.LobbyHairSheet = api;
})();
