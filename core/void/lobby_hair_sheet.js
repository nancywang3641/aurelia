// ----------------------------------------------------------------
// [檔案] core/void/lobby_hair_sheet.js
// 職責：照一張「頭髮四面圖」給衣櫥小人做一頂自己的頭髮（不轉頭，正面、側面、背面各一張整片）。
//   1. template(照片)：左邊放照片，右邊 2×2 放衣櫥光頭小人的頭（正面、背面、朝左側面、朝右側面），交給帶圖生圖照照片畫頭髮。
//      光頭是拿常客的角色包、把頭髮四塊換成一塊記號方塊畫出來的：同一張圖量記號方塊的位置＝頭髮座標對到畫面哪裡，再把方塊拿掉就是光頭。
//   2. parts(畫回來的圖, kit)：每格把灰階頭髮挑出來，描成外框（主色、陰影、描線三層），換回頭髮座標。
//      正面、側面各兩塊：整頂（畫在頭後面）＋蓋在頭上的那部分（畫在臉上面）；背面一塊蓋在後腦上。
//      回 { front, back, sideFront, sideBack, backFront, src }，交給 LobbyEmber.setHair；src＝主色，染色照它推。
//   頭髮一律請模型畫灰階（主色淺灰、陰影深灰、黑描線），顏色交給 lobby_ember.js 的染髮。
//   要排在 lobby_ember.js 後面。拿不到衣櫥就回 null，叫的那邊照舊用常客的頭髮。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const E = () => win.LobbyEmber || window.LobbyEmber;

    // 整張 1536×1024：左邊 576 寬放照片，右邊兩欄兩列各 480×512
    const SW = 1536, SH = 1024, LEFT = 576, CW = 480, CH = 512;
    // 每格畫小人的範圍（小人畫面座標）；長寬比跟格子一樣
    const BOX = { x: 0, y: -30, w: 380, h: 405 };
    const CELLS = [
        { view: 'front', x: LEFT, y: 0 },
        { view: 'back', x: LEFT + CW, y: 0 },
        { view: 'side', x: LEFT, y: CH },
        { view: 'side', x: LEFT + CW, y: CH, mirror: true },
    ];
    const MARK = 'ff00fe';
    const MARK_SVG = '<rect x="100" y="100" width="100" height="100" fill="#' + MARK + '"/>';
    // 陰影比模型畫的 #505050 亮：染色是照跟主色的明暗比例推，照原樣深色頭髮的陰影會黑成一片
    const COL = { fill: '#b0b0b0', shade: '#7c7c7c', ink: '#2e2e2e' };
    const BODY = [207, 227, 255];   // 範本裡身體剪影的淺藍（#cfe3ff）

    // ── 小工具
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    function loadImg(src) {
        return new Promise((ok, no) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => no(new Error('圖讀不進來')); im.src = src; });
    }
    async function svgCanvas(svg, w, h, mirror) {
        const s = svg.replace('<svg ', '<svg width="' + w + '" height="' + h + '" ');
        const url = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' }));
        try {
            const im = await loadImg(url);
            const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
            const cx = cv.getContext('2d', { willReadFrequently: true });
            cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h);
            if (mirror) { cx.translate(w, 0); cx.scale(-1, 1); }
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
    const isHair = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = lumOf(r, g, b); return (mx - mn < 42 && l < 230) || l < 70; };
    function maskOf(data, w, h, fn) { const m = new Uint8Array(w * h); for (let i = 0, k = 0; i < m.length; i++, k += 4) m[i] = fn(data[k], data[k + 1], data[k + 2]) ? 1 : 0; return m; }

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
    // 補洞：從格子邊緣灌白，灌不到的空格＝洞（面積小於 maxHole 才補，大洞是真的空隙）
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
    const and = (a, b) => { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] && b[i] ? 1 : 0; return o; };
    function shift(m, w, h, dx, dy) {
        if (!dx && !dy) return m;
        const o = new Uint8Array(w * h);
        for (let y = 0; y < h; y++) { const Y = y - dy; if (Y < 0 || Y >= h) continue; for (let x = 0; x < w; x++) { const X = x - dx; if (X >= 0 && X < w) o[y * w + x] = m[Y * w + X]; } }
        return o;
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
    // Douglas-Peucker（閉合）
    //   一圈切成兩段（起點、離起點最遠那點），各自簡化；不用遞迴（大圈幾千點會爆堆疊）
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
            let m0 = mid(p[n - 1], p[0]);
            d += 'M' + f(m0[0]) + ' ' + f(m0[1]);
            for (let i = 0; i < n; i++) { const c = p[i], m1 = mid(c, p[(i + 1) % n]); d += 'Q' + f(c[0]) + ' ' + f(c[1]) + ' ' + f(m1[0]) + ' ' + f(m1[1]); }
            d += 'Z';
        }
        return d;
    }
    function layerSvg(masks, w, h, map) {
        let s = '';
        for (const [k, m] of masks) {
            if (!m) continue;
            const rings = loops(m, w, h).map(r => simplify(r, 0.9)).filter(r => r.length >= 3 && area2(r) >= 6);
            if (rings.length) s += '<path d="' + pathOf(rings, map) + '" fill="' + COL[k] + '" fill-rule="evenodd"/>';
        }
        return s ? '<g data-hair-sheet="1">' + s + '</g>' : '';
    }

    // ── 光頭小人一套：每格的光頭圖、頭的範圍、座標換算。同一個頭（常客 id）做一次就留著
    const _kits = new Map();
    function kit(base) {
        base = base || 'student-boy';
        if (_kits.has(base)) return _kits.get(base);
        const p = (async () => {
            if (!E() || !E().headPack || !E().packChar) return null;
            const head = await E().headPack(base);
            if (!head) return null;
            // 配件（眼鏡那類）拿掉：碰到頭髮的深色框會被當成描線
            const outfit = head.outfit ? Object.assign({}, head.outfit, { acc: [] }) : head.outfit;
            const pack = Object.assign({}, head, { outfit, front: MARK_SVG, back: '', sideHair: { back: '', front: MARK_SVG }, backHair: { back: '', front: MARK_SVG } });
            const c = await E().packChar(pack, 'cream');
            if (!c) return null;
            const views = {};
            try {
                for (const view of ['front', 'back', 'side']) {
                    const svg = c.frame({ view, t: 0, motion: 'idle', blink: 0, box: BOX });
                    const cal = measure(svg);
                    if (!cal) return null;
                    const bald = svg.replace(new RegExp('<rect[^>]*#' + MARK + '[^>]*?(/>|></rect>)', 'gi'), '');
                    views[view] = { cal, bald };
                }
            } finally { try { c.dispose(); } catch (e) {} }
            // 每格的光頭：頭那一大塊皮膚（補掉五官的洞）＝頭的範圍；頭以下（身體、手）塗白
            for (const view of Object.keys(views)) {
                const v = views[view], cv = await svgCanvas(v.bald, CW, CH, false), cx = cv.getContext('2d', { willReadFrequently: true });
                const id = cx.getImageData(0, 0, CW, CH), skin = maskOf(id.data, CW, CH, isSkin);
                const { lab, area } = label(skin, CW, CH);
                let best = -1; area.forEach((a, i) => { if (best < 0 || a > area[best]) best = i; });
                let bottom = 0, top = CH;
                for (let i = 0; i < lab.length; i++) if (lab[i] === best) { const y = (i / CW) | 0; bottom = Math.max(bottom, y); top = Math.min(top, y); }
                // 頭＝最大那塊皮膚＋最下緣以上的其他皮膚塊（耳朵跟臉中間隔著描線，連不起來）；下面的手不算
                const lowOf = new Map(); for (let i = 0; i < lab.length; i++) if (lab[i] >= 0) { const y = (i / CW) | 0; lowOf.set(lab[i], Math.max(lowOf.get(lab[i]) || 0, y)); }
                let head = new Uint8Array(CW * CH);
                for (let i = 0; i < head.length; i++) { const l = lab[i]; if (l >= 0 && (l === best || (area[l] >= 150 && lowOf.get(l) <= bottom))) head[i] = 1; }
                const skinHead = head;
                head = fillHoles(close(head, CW, CH, 3), CW, CH, null);
                // 五官（眼睛、眉毛、嘴）＝頭裡面不是皮膚的地方，扣掉頭的外框線那圈。瀏海碰到睫毛會連成一塊，拆的時候這裡不算頭髮
                const inner = morph(head, CW, CH, 4, false), feat = new Uint8Array(CW * CH);
                for (let i = 0; i < feat.length; i++) if (inner[i] && !skinHead[i]) feat[i] = 1;
                v.feat = keepBig(feat, CW, CH, 0, 20);
                // 頭的外框線留著；頭中間以下、頭外面的東西（衣領、身體、手）塗成一塊淺藍剪影：
                //   模型要看得到肩膀、腰在哪，「到肩」「到腰」的長度才有東西對；淺藍彩度夠高，拆的時候不會被當成灰頭髮
                const keep = morph(head, CW, CH, 3, true), mid = Math.round((top + bottom) / 2), d = id.data;
                for (let y = mid; y < CH; y++) for (let x = 0; x < CW; x++) {
                    const i = y * CW + x;
                    const k4 = i * 4;
                    // 頭外框線（膚色系）留著；貼著下巴的衣領線（深灰、深藍）會被當成描線，一樣塗掉
                    if (keep[i] && y <= bottom + 2 && (head[i] || !isHair(d[k4], d[k4 + 1], d[k4 + 2]))) continue;
                    const white = d[k4] > 240 && d[k4 + 1] > 240 && d[k4 + 2] > 240;
                    if (white) d[k4] = d[k4 + 1] = d[k4 + 2] = 255;
                    else { d[k4] = BODY[0]; d[k4 + 1] = BODY[1]; d[k4 + 2] = BODY[2]; }
                }
                cx.putImageData(id, 0, 0);
                v.head = head; v.bottom = bottom; v.canvas = cv;
            }
            return { base, views };
        })().catch(e => { console.warn('[LobbyHairSheet] 光頭小人沒做成', e); _kits.delete(base); return null; });
        _kits.set(base, p);
        return p;
    }

    // ── 範本：左邊照片、右邊四個光頭
    async function template(photoUrl, opt) {
        const k = await kit(opt && opt.base);
        if (!k) return null;
        const cv = document.createElement('canvas'); cv.width = SW; cv.height = SH;
        const cx = cv.getContext('2d');
        cx.fillStyle = '#fff'; cx.fillRect(0, 0, SW, SH);
        if (photoUrl) {
            const im = await loadImg(photoUrl), s = Math.min((LEFT - 32) / im.width, (SH - 64) / im.height);
            const w = im.width * s, h = im.height * s;
            cx.drawImage(im, (LEFT - w) / 2, (SH - h) / 2, w, h);
        }
        for (const c of CELLS) {
            const src = k.views[c.view].canvas;
            cx.save();
            if (c.mirror) { cx.translate(c.x + CW, c.y); cx.scale(-1, 1); cx.drawImage(src, 0, 0); }
            else cx.drawImage(src, c.x, c.y);
            cx.restore();
        }
        return { image: cv.toDataURL('image/png'), kit: k };
    }

    function prompt(opt) {
        const who = opt && opt.girl ? 'young woman' : 'young man';
        return [
            'This sheet has the reference photo of a ' + who + ' on the left, and four bald chibi doll heads on the right: top left FRONT view, top right BACK view, bottom left SIDE view facing left, bottom right SIDE view facing right.',
            'Paint the exact hairstyle from the photo onto all four bald heads, as one consistent hairstyle seen from each angle: same length, parting, bangs, layers, ponytail or tied parts.',
            'The flat pale blue shape under each head is the doll\'s small body, shown only for scale. Judge hair length against it: hair that reaches the shoulders or the waist in the photo should reach the doll\'s shoulders or waist. Long hair may hang over the pale blue body. Keep the pale blue body as it is.',
            'Hair colors must be flat grayscale only: main hair color light gray #B0B0B0, shading dark gray #505050, outlines pure black. No other hair colors, no gradients, no highlights.',
            'Keep every head, face, eye, ear, its position and size exactly as given. Do not draw clothes, hats, hair accessories or text. Keep the left photo unchanged. Plain white background.',
        ].join('\n\n');
    }

    // ── 畫回來的圖 → 頭髮四塊
    async function parts(sheetUrl, k) {
        if (!k) return null;
        const im = await loadImg(sheetUrl);
        const cv = document.createElement('canvas'); cv.width = SW; cv.height = SH;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(im, 0, 0, SW, SH);
        const out = { src: COL.fill };
        let any = false, frontShift = [0, 0];
        for (const c of CELLS) {
            if (c.mirror) continue;
            const v = k.views[c.view], data = cx.getImageData(c.x, c.y, CW, CH).data;
            // 對位：畫回來的頭可能挪了幾格。照「頭下半部」那段皮膚的中心和最下緣，跟光頭比。
            //   背面看不到臉（皮膚只剩耳朵、後頸一點點，會量歪）：照正面那格的位移
            const skin = keepBig(maskOf(data, CW, CH, isSkin), CW, CH, 0.3, 200);
            let dx = 0, dy = 0;
            if (c.view === 'back') [dx, dy] = frontShift;
            else {
                const lowTop = v.bottom - Math.round((v.bottom - 0) * 0.25);
                let sx = 0, n = 0, sxT = 0, nT = 0, gb = 0;
                for (let y = lowTop; y <= v.bottom; y++) for (let x = 0; x < CW; x++) {
                    const i = y * CW + x;
                    if (skin[i]) { sx += x; n++; }
                    if (v.head[i]) { sxT += x; nT++; }
                }
                for (let i = 0; i < skin.length; i++) if (skin[i]) gb = Math.max(gb, (i / CW) | 0);
                if (n > 200 && nT > 200) dx = Math.round(sx / n - sxT / nT);
                if (gb) dy = gb - v.bottom;
                if (Math.abs(dx) > 40) dx = 0;
                if (Math.abs(dy) > 40) dy = 0;
                if (c.view === 'front') frontShift = [dx, dy];
            }
            const head = morph(shift(v.head, CW, CH, dx, dy), CW, CH, 1, true);
            const feat = v.feat ? morph(shift(v.feat, CW, CH, dx, dy), CW, CH, 3, true) : null;
            let hair = maskOf(data, CW, CH, isHair);
            if (feat) for (let i = 0; i < hair.length; i++) if (feat[i]) hair[i] = 0;
            hair = keepBig(open(close(hair, CW, CH, 2), CW, CH, 1), CW, CH, 0.04, 150);
            // 碰不到頭的灰色塊（模型多畫的東西、雜點）不是頭髮
            {
                const near = morph(head, CW, CH, 12, true), { lab } = label(hair, CW, CH), ok = new Set();
                for (let i = 0; i < lab.length; i++) if (lab[i] >= 0 && near[i]) ok.add(lab[i]);
                for (let i = 0; i < lab.length; i++) if (lab[i] >= 0 && !ok.has(lab[i])) hair[i] = 0;
            }
            hair = fillHoles(hair, CW, CH, 60);
            if (!hair.some(Boolean)) continue;
            // 陰影、描線：頭髮裡暗的部分。陰影門檻取頭髮亮度的中間（大津法）
            const hist = new Array(256).fill(0);
            for (let i = 0, kk = 0; i < hair.length; i++, kk += 4) if (hair[i]) { const l = lumOf(data[kk], data[kk + 1], data[kk + 2]) | 0; if (l >= 70) hist[l]++; }
            let tot = 0, sum = 0; hist.forEach((n, l) => { tot += n; sum += n * l; });
            let wB = 0, sB = 0, best = 0, thr = 120;
            for (let l = 0; l < 256; l++) { wB += hist[l]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += l * hist[l]; const mB = sB / wB, mF = (sum - sB) / wF, bt = wB * wF * (mB - mF) * (mB - mF); if (bt > best) { best = bt; thr = l; } }
            let shade = new Uint8Array(CW * CH), ink = new Uint8Array(CW * CH);
            for (let i = 0, kk = 0; i < hair.length; i++, kk += 4) {
                if (!hair[i]) continue;
                const l = lumOf(data[kk], data[kk + 1], data[kk + 2]);
                if (l < 70) ink[i] = 1; else if (l < thr) shade[i] = 1;
            }
            shade = keepBig(open(shade, CW, CH, 1), CW, CH, 0, 30);
            ink = keepBig(ink, CW, CH, 0, 12);
            // 格子像素 → 小人畫面座標 → 頭髮座標
            const cal = v.cal, sx = BOX.w / CW, sy = BOX.h / CH;
            const map = ([px, py]) => [((BOX.x + (px - dx) * sx) - cal.e) / cal.a, ((BOX.y + (py - dy) * sy) - cal.f) / cal.d];
            const whole = layerSvg([['fill', hair], ['shade', shade], ['ink', ink]], CW, CH, map);
            if (c.view === 'back') out.backFront = whole;
            else {
                const over = layerSvg([['fill', and(hair, head)], ['shade', and(shade, head)], ['ink', and(ink, head)]], CW, CH, map);
                if (c.view === 'front') { out.back = whole; out.front = over; } else { out.sideBack = whole; out.sideFront = over; }
            }
            any = true;
        }
        return any ? out : null;
    }

    const api = { template, parts, prompt, kit, CELLS, SIZE: SW + 'x' + SH };
    win.LobbyHairSheet = api;
    window.LobbyHairSheet = api;
})();
