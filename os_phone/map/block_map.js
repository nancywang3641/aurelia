// ----------------------------------------------------------------
// [檔案] block_map.js
// 路徑：os_phone/map/block_map.js
// 職責：積木地圖。書（世界門的大世界）的「地方」「路」兩節 → 一張能拖、能縮放的地圖：
//   拉遠＝地方名和路；拉近＝城裡的街；再拉近＝方塊房子、要走的路線、白兔的貨櫃。
//   底圖照舊交給 WORLD_PAINTER.paintWorld 畫（opt.stable：每個地方用自己的亂數），拖曳縮放用 AUREALIS_MAP_IMAGE.attach。
//   「積木」＝每個地方的位置放過就記住（layout 回傳的 pos，呼叫端存起來再傳回來），之後多一個地方只往空位放、舊的不動。
//   這支只畫和算，存檔、從哪本書讀由呼叫端（os_worldgate.js 的 _bookMap）負責。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const VW = 1000, VH = 680;          // 地圖板子（世界座標），pos 是它的百分比
    const LOD_AT = [1.8, 4];            // 放大到鋪滿畫面那時的幾倍換下一層細節

    const WP = () => win.WORLD_PAINTER || window.WORLD_PAINTER;
    const MI = () => win.AUREALIS_MAP_IMAGE || window.AUREALIS_MAP_IMAGE;
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function hashStr(s) { const P = WP(); if (P && P.hashStr) return P.hashStr(s); let h = 2166136261; s = String(s || ''); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function rngOf(seed) { const P = WP(); if (P && P.rngOf) return P.rngOf(seed); let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    const r1 = n => Math.round(n * 10) / 10;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    // ============================================================
    // 一、讀書：哪一節、某個地方那一行、路
    // ============================================================
    function section(text, head) {
        // 結尾用 (?![\s\S])＝整段文字的最後（開了 m 旗標的 $ 是這一行的尾巴）
        const m = String(text || '').match(new RegExp('^##\\s*' + head + '[^\\n]*\\n([\\s\\S]*?)(?=\\n##\\s|(?![\\s\\S]))', 'm'));
        return m ? m[1] : '';
    }
    // 「- 名字(註):說明」那一行的說明（整行，不截）
    function lineOf(text, name) {
        const lines = section(text, '地方').split('\n');
        for (const l of lines) {
            const m = l.match(/^\s*[-–—•・]\s*([^:：(（\n]+?)\s*(?:[(（][^)）]*[)）])?\s*[:：]\s*(.*)$/);
            if (m && m[1].trim() === name) return m[2].trim();
        }
        return '';
    }
    const ZH_N = { 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
    function zhNum(s) {
        if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s);
        if (s === '十') return 10;
        if (/^十./.test(s)) return 10 + (ZH_N[s[1]] || 0);
        if (/^.十/.test(s)) return (ZH_N[s[0]] || 1) * 10 + (ZH_N[s[2]] || 0);
        return ZH_N[s] || 1;
    }
    // 路上要走多久（天）。讀不出來＝1 天
    function daysOf(s) {
        s = String(s || '');
        if (/半天|半日|一晚|一夜|半夜/.test(s)) return 0.5;
        let m = s.match(/([\d.]+|[一兩二三四五六七八九十]+)\s*(?:個)?\s*(天|日|晚)/);
        if (m) return zhNum(m[1]);
        m = s.match(/([\d.]+|[一兩二三四五六七八九十]+)\s*(?:個)?\s*(小時|鐘頭)/);
        if (m) return Math.max(0.1, zhNum(m[1]) / 24);
        if (/幾分鐘|一下|旁邊|隔壁/.test(s)) return 0.1;
        return 1;
    }
    // 「- A→B:方式,時間,價錢。危險:…」一行一條。resolve(名字)＝認回書裡的地方名（認不出回 ''）
    function parseRoads(text, resolve) {
        const out = [], seen = {};
        section(text, '路').split('\n').forEach(line => {
            const m = line.match(/^\s*[-–—•・]\s*(.+?)\s*(?:→|->|－>|⇄|↔|⟶)\s*(.+?)\s*[:：]\s*(.*)$/);
            if (!m) return;
            const a = resolve(m[1].trim()), b = resolve(m[2].trim());
            if (!a || !b || a === b) return;
            const k = [a, b].sort().join('|');
            if (seen[k]) return;
            seen[k] = 1;
            const rest = m[3].trim();
            const risk = (rest.match(/危險\s*[:：]\s*(.*)$/) || [])[1] || '';
            const main = rest.replace(/危險\s*[:：].*$/, '').replace(/[。.\s]+$/, '');
            out.push({ a, b, how: main.split(/[,，;；]/)[0].trim(), info: main, risk: risk.replace(/[。.\s]+$/, ''), days: daysOf(main), sea: /船|渡|航|划/.test(main) });
        });
        return out;
    }

    // ============================================================
    // 二、地方長什麼樣：城鎮、廢墟、營地、荒地、島
    // ============================================================
    function kindOf(name, desc) {
        const t = name + ' ' + desc;
        if (/島|嶼/.test(name)) return 'island';
        if (/廢墟|遺跡|紅區/.test(t)) return 'ruins';
        if (/站|鎮|市集|聚落|避難所|村|港|城/.test(name)) return 'town';
        if (/營|車隊|黑市|部族|據點|地盤|棚/.test(t)) return 'camp';
        return 'wild';
    }
    function terrainOf(name, desc, kind) {
        if (kind === 'island') return 'island';
        if (kind === 'town') return /港|碼頭/.test(name) ? 'harbor' : 'city';
        if (kind === 'ruins') return 'ruins';
        const t = name + ' ' + desc;
        if (/峽谷|山|崖|嶺|岩/.test(name)) return 'mountain';
        if (/漠|沙|鹽殼/.test(name)) return 'desert';
        const P = WP();
        return P && P.guessTerrain ? P.guessTerrain(t) : 'plain';
    }

    // ============================================================
    // 三、排位置（積木：放過的不動，新的只往空位放）
    //   saved＝{ k, pos:{ 名字:[x%, y%] } }，k＝抽象距離 1 單位等於板子幾 %。
    //   第一次排：從降生地開始照路走（越遠的路拉越長），書裡寫的方向（「鹽漠北邊」、名字開頭「東方」）照寫的放，
    //   整片排好再縮放進板子。之後再排：已經有位置的一律照舊，只算新的。
    // ============================================================
    const DIR = { 東北: -45, 東南: 45, 西北: -135, 西南: 135, 東: 0, 南: 90, 西: 180, 北: -90 };
    function dirWord(s) { const m = String(s || '').match(/(東北|東南|西北|西南|東|南|西|北)/); return m ? DIR[m[1]] : null; }
    function distOf(days) { return 1 + 1.6 * Math.log2(1 + Math.max(0.1, days) * 2); }
    // 說明裡寫「某地方＋方向＋邊／方…」：{ ref, ang }
    function hintOf(p, names, alias) {
        const d = String(p.desc || '');
        for (const n of names) {
            if (n === p.name) continue;
            for (const a of alias(n)) {
                const m = d.match(new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*的?\\s*(東北|東南|西北|西南|東|南|西|北)\\s*(?:邊|方|面|側|部|角|頭|郊|外)'));
                if (m) return { ref: n, ang: DIR[m[1]] };
            }
        }
        if (/^(東北|東南|西北|西南|東|南|西|北)/.test(p.name)) return { ref: '', ang: dirWord(p.name) };
        return null;
    }
    function aliasOf(n) {
        const al = [n];
        if (n.length >= 4) al.push(n.slice(2));
        if (n.length >= 5) al.push(n.slice(0, 3));
        return al;
    }
    function layout(places, roads, saved, root) {
        const names = places.map(p => p.name);
        const byName = {}; places.forEach(p => { byName[p.name] = p; });
        const keep = {};
        if (saved && saved.pos) names.forEach(n => { if (Array.isArray(saved.pos[n])) keep[n] = saved.pos[n].slice(); });
        const isNew = n => !keep[n];
        const k0 = saved && saved.k > 0 ? saved.k : 0;
        const adj = {}; names.forEach(n => { adj[n] = []; });
        roads.forEach(r => { if (adj[r.a] && adj[r.b]) { adj[r.a].push({ to: r.b, r }); adj[r.b].push({ to: r.a, r }); } });
        root = byName[root] ? root : names[0];
        if (!root) return { k: k0 || 8, pos: {}, added: [] };

        // 抽象座標：舊的照存的位置倒算回來，新的照路長出來。板子是 1000×680，y 的 % 比 x 的 % 短，換算要乘 AR
        const AR = VW / VH, P = {}, sep = 2.2;
        const kA = k0 || 1;
        Object.keys(keep).forEach(n => { P[n] = [keep[n][0] / kA, keep[n][1] / (kA * AR)]; });
        const free = (x, y, me) => Object.keys(P).every(n => n === me || Math.hypot(P[n][0] - x, P[n][1] - y) >= sep);
        const inBoard = (x, y) => !k0 || (x * k0 >= 8 && x * k0 <= 92 && y * k0 * AR >= 10 && y * k0 * AR <= 90);
        function put(n, from, len, pref) {
            const base = pref != null ? pref : (hashStr(n) % 360) - 180;
            // 先照書寫的方向和距離放；那裡擠了或出了板子，就轉角度、再把路縮短（板子邊緣附近的新積木）
            const LEN = k0 ? [1, 0.75, 0.55, 0.4] : [1, 1.35];
            for (let i = 0; i < 14 * LEN.length; i++) {
                const j = i % 14, off = (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 22, ang = (base + off) * Math.PI / 180;
                const ll = len * LEN[Math.floor(i / 14)];
                const x = from[0] + Math.cos(ang) * ll, y = from[1] + Math.sin(ang) * ll;
                if (free(x, y, n) && inBoard(x, y)) { P[n] = [x, y]; return; }
            }
            const ang = base * Math.PI / 180;
            P[n] = [from[0] + Math.cos(ang) * len * (k0 ? 0.4 : 1.8), from[1] + Math.sin(ang) * len * (k0 ? 0.4 : 1.8)];
        }
        if (!P[root]) {
            if (k0) { const o = Object.keys(P)[0]; put(root, o ? P[o] : [50 / k0, 50 / (k0 * AR)], 4, null); }
            else P[root] = [0, 0];
        }
        // 照路一層層往外長（先把有方向提示的排好）
        const queue = [root], seenQ = { [root]: 1 };
        while (queue.length) {
            const cur = queue.shift();
            const nb = adj[cur].slice().sort((x, y) => x.to.localeCompare(y.to));
            nb.forEach(({ to, r }) => {
                if (!P[to]) {
                    const h = hintOf(byName[to], names, aliasOf);
                    let from = P[cur], pref = null;
                    if (h && h.ref && P[h.ref]) { from = P[h.ref]; pref = h.ang; }
                    else if (h && !h.ref) pref = h.ang;
                    put(to, from, distOf(r.days), pref);
                }
                if (!seenQ[to]) { seenQ[to] = 1; queue.push(to); }
            });
        }
        // 沒有路接到的：掛在降生地旁邊
        names.forEach(n => { if (!P[n]) { const h = hintOf(byName[n], names, aliasOf); put(n, (h && h.ref && P[h.ref]) || P[root], 4, h ? h.ang : null); } });

        let k = k0, pos = {};
        if (!k0) {
            // 第一次：整片縮放進板子中間（x 18～82、y 20～80），外圈留給之後加的積木；地方少的時候別拉太開
            const xs = names.map(n => P[n][0]), ys = names.map(n => P[n][1]);
            const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
            const w = Math.max(1, maxX - minX), h = Math.max(1, maxY - minY);
            k = Math.min(64 / w, 60 / (h * AR), 12);
            const ox = 50 - (minX + maxX) / 2 * k, oy = 50 - (minY + maxY) / 2 * k * AR;
            names.forEach(n => { pos[n] = [r1(P[n][0] * k + ox), r1(P[n][1] * k * AR + oy)]; });
            // 之後新地方：舊的 pos/k 倒算回抽象座標，往外長出去再 ×k。原點只是平移，不用另外存
            return { k, pos, added: names.slice() };
        }
        names.forEach(n => { pos[n] = keep[n] || [r1(clamp(P[n][0] * k, 8, 92)), r1(clamp(P[n][1] * k * AR, 10, 90))]; });
        return { k, pos, added: names.filter(isNew) };
    }

    // ============================================================
    // 四、畫：底圖（paintWorld）＋細節層（街、方塊房子）＋圖釘
    // ============================================================
    // 一棟方塊房子＝前面一片＋頂面一片（斜俯視：頂面往上抬 h）。同一排同一色併成一條 path，畫的元素才不會上千個。
    function blocksOf(z, kind, seed) {
        const rng = rngOf(hashStr(seed + '|houses|' + z.name));
        const R = z.R * (kind === 'town' ? 0.62 : kind === 'ruins' ? 0.7 : 0.45);
        const step = kind === 'town' ? 11 : kind === 'ruins' ? 14 : 18;
        const ang = (rng() - 0.5) * 0.5, ca = Math.cos(ang), sa = Math.sin(ang);
        const streets = [], houses = [];
        if (kind === 'town' || kind === 'ruins') {
            for (let g = -R; g <= R + 0.1; g += step * 2) {
                const half = Math.sqrt(Math.max(0, R * R - g * g));
                if (half < step) continue;
                const seg = (x1, y1, x2, y2) => streets.push([z.x + x1 * ca - y1 * sa, z.y + x1 * sa + y1 * ca, z.x + x2 * ca - y2 * sa, z.y + x2 * sa + y2 * ca]);
                seg(-half, g, half, g);
                seg(g, -half, g, half);
            }
        }
        const pal = kind === 'ruins' ? ['#8d8577', '#7c7569', '#9a9184'] : kind === 'camp' ? ['#c98f55', '#b97f4c', '#d9b384'] : ['#d6c2a0', '#c7ae88', '#b9a07c', '#a9b0b2'];
        for (let gx = -R; gx < R; gx += step) {
            for (let gy = -R; gy < R; gy += step) {
                const cx = gx + step / 2, cy = gy + step / 2;
                if (Math.hypot(cx, cy) > R) continue;
                const fill = kind === 'town' ? 0.82 : kind === 'ruins' ? 0.5 : kind === 'camp' ? 0.22 : 0.08;
                if (rng() > fill) continue;
                const jx = (rng() - 0.5) * 2, jy = (rng() - 0.5) * 2;
                const x = z.x + cx * ca - cy * sa + jx, y = z.y + cx * sa + cy * ca + jy;
                const w = step * (0.5 + rng() * 0.25), d = step * (0.4 + rng() * 0.2);
                const h = kind === 'ruins' ? 3 + rng() * 14 : kind === 'camp' ? 1.5 + rng() * 1.5 : 2 + rng() * (rng() < 0.15 ? 9 : 4);
                houses.push({ x, y, w, d, h, c: pal[Math.floor(rng() * pal.length)], broken: kind === 'ruins' && rng() < 0.4, tent: kind === 'camp' && rng() < 0.6 });
            }
        }
        houses.sort((a, b) => a.y - b.y);
        return { streets, houses, R };
    }
    function shade(hex, k) {
        const n = parseInt(hex.slice(1), 16);
        const f = v => clamp(Math.round(v + k), 0, 255);
        return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('');
    }
    function housesSvg(houses) {
        // 一排（同一個 y 區間）一組：先畫這排的前面、再畫頂面，下一排蓋上一排
        const rows = [];
        houses.forEach(h => { const ri = Math.floor(h.y / 6); (rows[ri] = rows[ri] || []).push(h); });
        let out = '';
        rows.forEach(row => {
            if (!row) return;
            const fronts = {}, tops = {}, tents = {};
            row.forEach(h => {
                const x0 = r1(h.x - h.w / 2), w = r1(h.w), yTop = r1(h.y - h.d / 2 - h.h), d = r1(h.d), yF = r1(h.y + h.d / 2 - h.h), hh = r1(h.h);
                if (h.tent) {
                    const k = h.c;
                    tents[k] = (tents[k] || '') + 'M' + x0 + ' ' + r1(h.y + h.d / 2) + 'L' + r1(h.x) + ' ' + r1(h.y - h.d / 2 - h.h * 2) + 'L' + r1(h.x + h.w / 2) + ' ' + r1(h.y + h.d / 2) + 'Z';
                    return;
                }
                const fk = shade(h.c, -40), tk = h.c;
                fronts[fk] = (fronts[fk] || '') + 'M' + x0 + ' ' + yF + 'h' + w + 'v' + hh + 'h-' + w + 'Z';
                if (h.broken) tops[tk] = (tops[tk] || '') + 'M' + x0 + ' ' + yTop + 'h' + r1(w * 0.6) + 'l' + r1(w * 0.4) + ' ' + r1(d * 0.7) + 'v' + r1(d * 0.3) + 'h-' + w + 'Z';
                else tops[tk] = (tops[tk] || '') + 'M' + x0 + ' ' + yTop + 'h' + w + 'v' + d + 'h-' + w + 'Z';
            });
            Object.keys(fronts).forEach(c => { out += '<path d="' + fronts[c] + '" fill="' + c + '"/>'; });
            Object.keys(tops).forEach(c => { out += '<path d="' + tops[c] + '" fill="' + c + '"/>'; });
            Object.keys(tents).forEach(c => { out += '<path d="' + tents[c] + '" fill="' + c + '"/>'; });
        });
        return out;
    }
    // 白兔的舊貨櫃（白色貨櫃＋棕色雨棚＋兩隻耳朵），放在那個地方的外緣
    function stallSvg(x, y) {
        return '<g class="bm-stall" transform="translate(' + r1(x) + ' ' + r1(y) + ')">' +
            '<path d="M-5 -1h10v4h-10Z" fill="#c9c3b6"/><path d="M-5 -7h10v6h-10Z" fill="#f4f0e6"/>' +
            '<path d="M-6 -8h12l-1 2h-10Z" fill="#7d5a3c"/>' +
            '<ellipse cx="-1.4" cy="-10.5" rx="0.7" ry="2.2" fill="#f4f0e6"/><ellipse cx="1.4" cy="-10.5" rx="0.7" ry="2.2" fill="#f4f0e6"/></g>';
    }

    // ============================================================
    // 四之二、霧：沒去過的地方蓋起來，只露出影子
    //   fog＝{ seen:[去過的], heard:[還沒去、但知道名字的], clear:[剛去過、霧還沒散給人看過的] }；沒給＝整張都亮。
    //   畫法跟底圖同一套（平塗＋描邊）：一大片圓拼成的雲，先整條描邊、再整條填色，只有最外圍露得出線。
    //   clear 那幾團另外一組（bm-fog-go），掛上畫面後由 CSS 慢慢散掉；全部是幾條靜止的 path，不耗電。
    // ============================================================
    const FOG_TONE = {
        light: { line: '#6f8f8b', shade: '#a9c1bc', main: '#c6d8d3', hi: '#d8e5e1', sil: '#86a39e' },
        dust: { line: '#574e3d', shade: '#84795f', main: '#9d9075', hi: '#ada084', sil: '#73684f' },
    };
    const SIL = {
        mountain: 'M-52 0L-26 -38L-14 -23L8 -56L28 -24L36 -33L56 0Z',
        city: 'M-48 0V-16L-38 -26L-28 -16V-22H-20V-46L-13 -58L-6 -46V-20L4 -30L14 -20V-34L21 -44L28 -34V-14L38 -23L48 -14V0Z',
        harbor: 'M-50 0V-12L-40 -21L-30 -12V-8H-20V-48L-14 -56L-8 -48V-8H2V-18L13 -28L24 -18V-6H32L36 -30L52 -6V0Z',
        ruins: 'M-50 0V-20L-42 -26V-14L-34 -10V-42L-26 -50L-22 -40L-18 -44V-12L-6 -6V-30L2 -26L8 -36V-8L20 -12V-48L26 -40L34 -46V-10L46 -16V0Z',
        island: 'M-50 0C-40 -16 -24 -18 -14 -30C-8 -40 4 -40 10 -28C18 -20 36 -18 50 0Z',
        forest: 'M-50 0L-40 -26L-34 -16L-24 -42L-14 -20L-6 -34L2 -18L12 -50L24 -20L32 -34L48 0Z',
        desert: 'M-54 0C-42 -22 -28 -24 -14 -10C-4 -34 16 -36 28 -12C38 -22 48 -14 56 0Z',
        camp: 'M-46 0L-28 -30L-10 0L-4 -6L16 -42L36 0L40 -8L50 0Z',
        plain: 'M-54 0C-44 -14 -30 -16 -22 -14C-26 -26 -14 -34 -8 -24C-2 -18 -6 -14 -8 -12C8 -20 18 -18 24 -16C22 -30 38 -32 38 -18C38 -14 36 -12 34 -11C44 -10 50 -6 54 0Z',
    };
    const ring = (x, y, r) => 'M' + r1(x - r) + ' ' + r1(y) + 'a' + r1(r) + ' ' + r1(r) + ' 0 1 0 ' + r1(2 * r) + ' 0a' + r1(r) + ' ' + r1(r) + ' 0 1 0 ' + r1(-2 * r) + ' 0Z';
    function segDist(px, py, a, b) {
        const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
        const t = clamp(((px - a.x) * dx + (py - a.y) * dy) / l, 0, 1);
        return Math.hypot(px - a.x - dx * t, py - a.y - dy * t);
    }
    function fogSvg(zs, edges, fog, style, seed) {
        const T = /waste|dust|apoc|ruin|post/i.test(style) ? FOG_TONE.dust : FOG_TONE.light;
        const seen = new Set(fog.seen || []), clear = new Set((fog.clear || []).filter(n => seen.has(n)));
        const before = new Set([...seen].filter(n => !clear.has(n)));
        // 這一點亮不亮：離亮的地方夠近，而且沒有更靠近某個還蓋著的地方；兩頭都去過的路，沿路也亮
        const litAt = (x, y, set) => {
            let a = 9, b = 9;
            zs.forEach(z => { const d = Math.hypot(z.x - x, z.y - y); if (set.has(z.name)) a = Math.min(a, d / (z.R * 1.55)); else b = Math.min(b, d / (z.R * 0.95)); });
            edges.forEach(e => { if (set.has(e.a.name) && set.has(e.b.name)) a = Math.min(a, segDist(x, y, e.a, e.b) / 42); });
            return a < 1 && a < b;
        };
        const rng = rngOf(hashStr(seed + '|fog')), step = 30, keep = [], go = [];
        for (let row = 0, y = -30; y < VH + 50; row++, y += step * 0.86) {
            for (let x = -40 + (row % 2) * step / 2; x < VW + 50; x += step) {
                const q = { x: x + (rng() - 0.5) * 11, y: y + (rng() - 0.5) * 9, r: 23 + rng() * 11, k: rng() };
                if (!litAt(q.x, q.y, seen)) keep.push(q);
                else if (clear.size && !litAt(q.x, q.y, before)) go.push(q);
            }
        }
        const layer = list => {
            if (!list.length) return '';
            const all = list.map(q => ring(q.x, q.y, q.r)).join('');
            const mid = list.map(q => ring(q.x - 1, q.y - 4, q.r * 0.86)).join('');
            return '<path d="' + all + '" fill="' + T.line + '" stroke="' + T.line + '" stroke-width="3.4"/><path d="' + all + '" fill="' + T.shade + '"/><path d="' + mid + '" fill="' + T.main + '"/>';
        };
        // 霧裡疊著的一堆堆雲（不然整片是平的）：只放在四周都還是霧、又不擋到影子的地方；上緣一道暗邊，底下化進霧裡
        const spots = [];
        for (let t = 0; t < 420 && spots.length < 26; t++) {
            const c = { x: rng() * VW, y: rng() * VH, k: 0.7 + rng() * 0.75, f: rng() < 0.5 ? -1 : 1 }, w = 62 * c.k;
            if (spots.some(o => Math.hypot((o.x - c.x) * 0.62, o.y - c.y) < 66)) continue;
            if (zs.some(z => Math.abs(z.x - c.x) < z.R * 0.55 + w && Math.abs(z.y - 18 - c.y) < z.R * 0.5 + 24 * c.k)) continue;
            if ([[-w, 0], [w, 0], [0, -34 * c.k], [0, 26], [-w, 24], [w, 24]].some(d => litAt(c.x + d[0] * 1.25, c.y + d[1] * 1.5, seen))) continue;
            spots.push(c);
        }
        const heap = c => {
            const at = l => l.map(o => ring(c.x + o[0] * c.k * c.f, c.y + o[1] * c.k, o[2] * c.k)).join('');
            const top = at([[-42, -3, 13], [-24, -11, 18], [2, -18, 24], [27, -9, 17], [44, -2, 11]]);
            return '<path d="' + top + '" fill="' + T.shade + '" stroke="' + T.shade + '" stroke-width="2.6"/><path d="' + top + '" fill="' + T.hi + '"/>' +
                '<path d="' + at([[-52, 13, 15], [-32, 15, 17], [-8, 14, 19], [16, 15, 18], [38, 14, 17], [55, 13, 13]]) + '" fill="' + T.main + '"/>';
        };
        // 影子：站在一排雲後面（雲要有自己的亮面和邊，只用底色去蓋會露出一排尖角）
        const shadow = z => {
            const k = z.R / 92, x = z.x, y = z.y - 6;
            const at = l => l.map(c => ring(x + c[0] * k, y + c[1] * k, c[2] * k)).join('');
            const top = at([[-60, 9, 11], [-44, 5, 15], [-20, 6, 17], [5, 3, 17], [29, 6, 16], [48, 5, 14], [63, 9, 10]]);
            return '<path transform="translate(' + r1(x) + ' ' + r1(y) + ') scale(' + r1(k * 1.08) + ')" d="' + (SIL[z.terrain] || SIL.plain) + '" fill="' + T.sil + '"/>' +
                '<path d="' + top + '" fill="' + T.shade + '" stroke="' + T.shade + '" stroke-width="2.6"/><path d="' + top + '" fill="' + T.hi + '"/>' +
                '<path d="' + at([[-70, 21, 13], [-50, 23, 15], [-26, 24, 17], [0, 23, 17], [26, 24, 17], [50, 23, 15], [71, 21, 13]]) + '" fill="' + T.main + '"/>';
        };
        // 要散掉的那幾團分四批，離那個地方越遠越晚走；描邊只有最外圈一條（每批各描一條會疊出一圈圈的紋路）
        const rings = l => l.map(q => ring(q.x, q.y, q.r)).join('');
        const near = q => Math.min(...zs.filter(z => clear.has(z.name)).map(z => Math.hypot(z.x - q.x, z.y - q.y) / z.R));
        const waves = [[], [], [], []];
        go.forEach(q => waves[clamp(Math.floor(near(q) / 0.42), 0, 3)].push(q));
        return '<svg class="bm-fog" viewBox="0 0 ' + VW + ' ' + VH + '" preserveAspectRatio="none">' +
            (go.length ? '<g class="bm-fog-go"><g class="bm-fw0"><path d="' + rings(go) + '" fill="' + T.line + '" stroke="' + T.line + '" stroke-width="3.4"/></g>' +
                waves.map((l, i) => '<g class="bm-fw' + i + '"><path d="' + rings(l) + '" fill="' + T.main + '"/></g>').reverse().join('') +
                '<g class="bm-fw0">' + zs.filter(z => clear.has(z.name)).map(shadow).join('') + '</g></g>' : '') +
            '<g>' + layer(keep) + spots.sort((a, b) => a.y - b.y).map(heap).join('') + zs.filter(z => !seen.has(z.name)).map(shadow).join('') + '</g></svg>';
    }

    // 每種地方多大（板子單位，寬 1000）：固定大小，旁邊多一塊積木也不會被擠小
    const SIZE = { town: 78, ruins: 96, camp: 104, wild: 110, island: 64 };
    // data＝{ name, text, style, places:[{name, desc, land}], roads, pos, at, counts:{地方:幾件事}, seed }
    function build(data) {
        const P = WP();
        if (!P) return null;
        const seed = String(data.seed || data.name || '');
        const style = data.style || (P.guessStyle ? P.guessStyle(data.text || data.name || '') : 'fantasy');
        const zones = data.places.map(p => {
            const kind = kindOf(p.name, p.desc || '');
            const xy = data.pos[p.name] || [50, 50];
            return { name: p.name, kind, terrain: terrainOf(p.name, p.desc || '', kind), x: xy[0], y: xy[1], R: SIZE[kind] || 90, places: [] };
        });
        const idx = {}; zones.forEach((z, i) => { idx[z.name] = i; });
        const edges = data.roads.filter(r => idx[r.a] != null && idx[r.b] != null).map(r => [idx[r.a], idx[r.b]]);
        const res = P.paintWorld({ name: seed, style, zones }, { w: VW, h: VH, title: false, stable: true, edges, river: false });
        let ground = '', l1 = '', l2 = '', stall = '';
        const dark = data.fog ? new Set(zones.map(z => z.name).filter(n => (data.fog.seen || []).indexOf(n) < 0)) : null;
        res.zones.forEach((z, i) => {
            const kind = zones[i].kind;
            if (dark && dark.has(z.name)) return;   // 霧底下看不到，街和房子不用畫
            const b = blocksOf(z, kind, seed);
            if (kind !== 'wild') ground += '<circle cx="' + r1(z.x) + '" cy="' + r1(z.y) + '" r="' + r1(b.R * 1.08) + '" class="bm-g-' + kind + '"/>';
            if (b.streets.length) l1 += '<path class="bm-st-' + kind + '" d="' + b.streets.map(s => 'M' + r1(s[0]) + ' ' + r1(s[1]) + 'L' + r1(s[2]) + ' ' + r1(s[3])).join('') + '"/>';
            l2 += housesSvg(b.houses);
            if (z.name === data.at) stall = stallSvg(z.x + z.R * 0.55, z.y + z.R * 0.35);
        });
        const roadsSvg = (res.roads || []).map(r => '<path data-a="' + esc(r.a) + '" data-b="' + esc(r.b) + '" d="' + r.d + '"/>').join('');
        const over = '<svg class="bm-over" viewBox="0 0 ' + VW + ' ' + VH + '" preserveAspectRatio="none">' +
            '<g class="bm-l1">' + ground + l1 + '</g>' +
            '<g class="bm-l2">' + l2 + stall + '</g>' +
            '<g class="bm-routes">' + roadsSvg + '</g>' +
            '</svg>';
        const zs = res.zones.map((z, i) => ({ name: z.name, kind: zones[i].kind, terrain: zones[i].terrain, x: z.x, y: z.y, R: z.R }));
        const fog = data.fog ? fogSvg(zs, edges.map(e => ({ a: zs[e[0]], b: zs[e[1]] })), data.fog, String(style), seed) : '';
        return { fog, base: res.svg.replace('preserveAspectRatio="xMidYMid slice"', 'preserveAspectRatio="none" class="bm-base"'), over, zones: zs };
    }

    // 從 a 走到 b 經過哪幾條路（最少換站）
    function routeOf(roads, a, b) {
        if (!a || !b || a === b) return [];
        const prev = { [a]: null }, q = [a];
        while (q.length) {
            const cur = q.shift();
            if (cur === b) break;
            roads.forEach(r => {
                const nx = r.a === cur ? r.b : r.b === cur ? r.a : '';
                if (nx && !(nx in prev)) { prev[nx] = { from: cur, r }; q.push(nx); }
            });
        }
        if (!(b in prev)) return null;
        const out = [];
        for (let n = b; prev[n]; n = prev[n].from) out.unshift(prev[n].r);
        return out;
    }

    // ============================================================
    // 五、掛上畫面
    //   mount(stage, data, { onPick(名字), jobLabel, onJob(名字, 委託id) })；回傳 { destroy, focus(名字), route(目的地) }
    //   data.fog（見上面「霧」那段）；opts.onClear([名字])＝那幾個地方的霧開始散了，呼叫端記下來、下次就不再演
    //   data.events[地方]＝[{ id, who, title, ended }]（委託＝住在那裡的人＋他的事）；data.job＝這一趟接下的那件
    // ============================================================
    function mount(stage, data, opts) {
        opts = opts || {};
        const g = build(data);
        const A = MI();
        if (!g || !A || !A.attach) { stage.innerHTML = '<div class="bm-empty">地圖還沒載好</div>'; return null; }
        stage.classList.add('bm-stage', 'bm-z0');
        stage.innerHTML = '<div class="bm-plane">' + g.base + g.over + g.fog + '</div><div class="bm-pins"></div>' +
            '<div class="bm-ui bm-zoom"><button type="button" data-z="in" aria-label="放大"><i class="fa-solid fa-plus"></i></button>' +
            '<button type="button" data-z="out" aria-label="縮小"><i class="fa-solid fa-minus"></i></button>' +
            (data.at ? '<button type="button" data-z="me" aria-label="我在的地方"><i class="fa-solid fa-location-crosshairs"></i></button>' : '') + '</div>' +
            '<div class="bm-ui bm-lv"></div><div class="bm-ui bm-card" hidden></div>';
        const plane = stage.querySelector('.bm-plane'), pinLayer = stage.querySelector('.bm-pins');
        const lvEl = stage.querySelector('.bm-lv'), card = stage.querySelector('.bm-card');
        const counts = data.counts || {};
        const fog = data.fog || null;
        const inFog = n => !!fog && (fog.seen || []).indexOf(n) < 0;
        const known = n => !inFog(n) || (fog.heard || []).indexOf(n) >= 0;   // 名字說得出來的
        const label = n => (known(n) ? n : '？');
        // 書裡的句子提到還不知道名字的地方：那幾個字也換成問號
        const hush = s => data.places.reduce((t, p) => (p.name.length > 1 && !known(p.name) ? t.split(p.name).join('？') : t), String(s || ''));
        const pins = g.zones.map(z => {
            const el = document.createElement('button');
            el.type = 'button';
            el.className = 'bm-pin bm-k-' + z.kind + (z.name === data.at ? ' here' : '') + (inFog(z.name) ? ' fog' : '');
            if (inFog(z.name)) el.setAttribute('aria-label', known(z.name) ? z.name + '（還沒去過）' : '還沒去過的地方');
            el.dataset.name = z.name;
            el.innerHTML = (z.name === data.at ? '<i class="fa-solid fa-location-dot"></i>' : '') + '<span>' + esc(label(z.name)) + '</span>' +
                (counts[z.name] ? '<b title="還沒收的事"><i class="fa-solid fa-scroll"></i>' + counts[z.name] + '</b>' : '');
            el.addEventListener('click', e => { e.stopPropagation(); pick(z.name); });
            pinLayer.appendChild(el);
            return { x: z.x / VW, y: z.y / VH, el };
        });
        let lod = -1;
        const LV = ['地方和路', '城裡的街', '房子和路線'];
        const pz = A.attach(stage, plane, VW, VH, {
            pins, pinSel: '.bm-pin, .bm-ui', maxK: 9, maxCover: 9,
            onScale(st) {
                // 照「鋪滿畫面」那時的大小算放大幾倍（手機直立時整張放進來太小，一打開就是鋪滿，那時候也算拉遠那層）
                const r = stage.getBoundingClientRect();
                const cover = Math.max(r.width / VW, r.height / VH) || st.minScale || 1;
                const k = st.scale / cover;
                const nl = k < LOD_AT[0] ? 0 : k < LOD_AT[1] ? 1 : 2;
                if (nl === lod) return;
                lod = nl;
                stage.classList.remove('bm-z0', 'bm-z1', 'bm-z2');
                stage.classList.add('bm-z' + nl);
                lvEl.textContent = LV[nl];
            }
        });
        pz.fit();
        if (data.at) focus(data.at, 1);   // 一打開＝鋪滿畫面、自己在的地方放中間（手機直立時整張放不下，不然一進來看不到自己）
        // 剛去過的地方：畫面站穩了，霧才開始散
        const goEl = stage.querySelector('.bm-fog-go');
        const goT = goEl ? setTimeout(() => { goEl.classList.add('off'); if (typeof opts.onClear === 'function') opts.onClear((fog.clear || []).slice()); }, 1100) : 0;
        const goT2 = goEl ? setTimeout(() => goEl.remove(), 6200) : 0;
        stage.querySelector('.bm-zoom').addEventListener('click', e => {
            const b = e.target.closest('[data-z]'); if (!b) return;
            const r = stage.getBoundingClientRect();
            if (b.dataset.z === 'me') { focus(data.at, 6); return; }
            pz.zoomAt(b.dataset.z === 'in' ? 1.6 : 1 / 1.6, r.width / 2, r.height / 2);
        });
        const routeG = stage.querySelector('.bm-routes');
        function showRoute(to) {
            routeG.querySelectorAll('path').forEach(p => p.classList.remove('on'));
            const rs = routeOf(data.roads, data.at, to);
            (rs || []).forEach(r => {
                routeG.querySelectorAll('path').forEach(p => {
                    if ((p.dataset.a === r.a && p.dataset.b === r.b) || (p.dataset.a === r.b && p.dataset.b === r.a)) p.classList.add('on');
                });
            });
            return rs;
        }
        function pick(name) {
            pins.forEach(p => p.el.classList.toggle('on', p.el.dataset.name === name));
            const p = data.places.find(x => x.name === name) || {};
            const rs = data.at && name !== data.at ? showRoute(name) : (showRoute(''), []);
            const here = data.roads.filter(r => r.a === name || r.b === name);
            if (inFog(name)) { fogCard(name); return; }
            card.innerHTML = '<div class="bm-card-hd"><b>' + esc(name) + '</b>' + (name === data.at ? '<i>' + esc(opts.atLabel || '妳在這裡') + '</i>' : '') +
                '<button type="button" class="bm-card-close" aria-label="關閉"><i class="fa-solid fa-xmark"></i></button></div>' +
                (p.desc ? '<p>' + esc(p.desc) + '</p>' : '') +
                (((data.events || {})[name] || []).length ? '<div class="bm-card-sub">' + (opts.jobLabel ? '這裡正在發生的事' : '住在這裡的人') + '</div>' + data.events[name].map(e => '<div class="bm-ev' + (e.ended ? ' done' : '') + (e.id && e.id === data.job ? ' job' : '') + '"><b>' + esc(e.who || '（沒寫名字）') + '</b>' + (e.title ? '<span>' + esc(e.title) + '</span>' : '') +
                    (e.ended ? '<small>這件事收了</small>' : e.id && e.id === data.job ? '<small class="bm-ev-on"><i class="fa-solid fa-check"></i>這一趟衝著這件來</small>' : opts.jobLabel && e.id ? '<button type="button" class="bm-ev-go" data-job="' + esc(e.id) + '">' + esc(opts.jobLabel) + '</button>' : '') + '</div>').join('') : '') +
                (rs && rs.length ? '<div class="bm-card-sub">從「' + esc(data.at) + '」過去</div>' + rs.map(r => '<div class="bm-road"><span>' + esc(label(r.a)) + ' → ' + esc(label(r.b)) + '</span><em>' + esc(hush(r.info)) + '</em>' + (r.risk ? '<small>危險：' + esc(hush(r.risk)) + '</small>' : '') + '</div>').join('')
                    : rs === null ? '<div class="bm-card-sub">書裡沒寫怎麼從「' + esc(data.at) + '」過去</div>'
                    : here.length ? '<div class="bm-card-sub">從這裡出發的路</div>' + here.map(r => '<div class="bm-road"><span>' + esc(label(r.a === name ? r.b : r.a)) + '</span><em>' + esc(hush(r.info)) + '</em>' + (r.risk ? '<small>危險：' + esc(hush(r.risk)) + '</small>' : '') + '</div>').join('') : '') +
                (opts.pickLabel && name !== data.at ? '<button type="button" class="bm-card-go">' + esc(opts.pickLabel) + '</button>' : '');
            cardOpen();
            const go = card.querySelector('.bm-card-go');
            if (go) go.onclick = () => { if (typeof opts.onPick === 'function') opts.onPick(name); };
            cardJobs(name);
        }
        function cardOpen() {
            card.hidden = false;
            card.querySelector('.bm-card-close').onclick = () => { card.hidden = true; pins.forEach(q => q.el.classList.remove('on')); showRoute(''); };
        }
        function cardJobs(name) {
            card.querySelectorAll('[data-job]').forEach(bt => { bt.onclick = () => { if (typeof opts.onJob === 'function') opts.onJob(name, bt.dataset.job); }; });
        }
        // 霧裡的影子：只給外面打聽得到的（那邊有誰在找人幫忙、從去過的地方怎麼過去）；都沒有就只寫還沒去過
        function fogCard(name) {
            const ev = ((data.events || {})[name] || []).filter(e => !e.ended && e.title);
            const ways = data.roads.filter(r => (r.a === name && !inFog(r.b)) || (r.b === name && !inFog(r.a)));
            card.innerHTML = '<div class="bm-card-hd"><b>' + esc(label(name)) + '</b>' + (name === data.at ? '<i>' + esc(opts.atLabel || '妳在這裡') + '</i>' : '') +
                '<button type="button" class="bm-card-close" aria-label="關閉"><i class="fa-solid fa-xmark"></i></button></div>' +
                '<p class="bm-card-fog">還沒去過</p>' +
                (ev.length ? '<div class="bm-card-sub">從霧裡傳來的消息</div>' + ev.map(e => '<div class="bm-ev' + (e.id && e.id === data.job ? ' job' : '') + '"><span>' + esc(hush(e.title)) + '</span>' +
                    (e.id && e.id === data.job ? '<small class="bm-ev-on"><i class="fa-solid fa-check"></i>這一趟衝著這件來</small>' : opts.jobLabel && e.id ? '<button type="button" class="bm-ev-go" data-job="' + esc(e.id) + '">' + esc(opts.jobLabel) + '</button>' : '') + '</div>').join('') : '') +
                (ways.length ? '<div class="bm-card-sub">怎麼過去</div>' + ways.map(r => '<div class="bm-road"><span>從「' + esc(r.a === name ? r.b : r.a) + '」</span><em>' + esc(hush(r.info)) + '</em>' + (r.risk ? '<small>危險：' + esc(hush(r.risk)) + '</small>' : '') + '</div>').join('') : '');
            cardOpen();
            cardJobs(name);
        }
        // k＝鋪滿畫面那時的幾倍（跟細節層同一把尺）
        function focus(name, k) {
            const z = g.zones.find(x => x.name === name);
            if (!z) return;
            const r = stage.getBoundingClientRect(), cover = Math.max(r.width / VW, r.height / VH);
            pz.center(z.x / VW, z.y / VH, cover * (k || 3) / (pz.st.minScale || cover));
        }
        // job＝接下的那件委託（id；空＝沒接，只是在這裡落地）
        function setAt(name, job) {
            const z = g.zones.find(x => x.name === name);
            if (!z) return;
            data.at = name;
            data.job = job || '';
            if (fog && inFog(name) && !known(name)) (fog.heard = fog.heard || []).push(name);   // 答應了那件事＝問到名字了，霧要等真的去過才散
            pins.forEach(p => {
                const nm = p.el.querySelector('span');
                if (nm) nm.textContent = label(p.el.dataset.name);
                const here = p.el.dataset.name === name;
                p.el.classList.toggle('here', here);
                const ic = p.el.querySelector('i.fa-location-dot');
                if (here && !ic) p.el.insertAdjacentHTML('afterbegin', '<i class="fa-solid fa-location-dot"></i>');
                if (!here && ic) ic.remove();
            });
            const sg = stage.querySelector('.bm-stall');
            if (sg) sg.setAttribute('transform', 'translate(' + r1(z.x + z.R * 0.55) + ' ' + r1(z.y + z.R * 0.35) + ')');
            pick(name);
        }
        return { destroy() { clearTimeout(goT); clearTimeout(goT2); pz.destroy(); stage.innerHTML = ''; stage.classList.remove('bm-stage', 'bm-z0', 'bm-z1', 'bm-z2'); }, focus, pick, setAt, st: pz.st };
    }

    win.BLOCK_MAP = { section, lineOf, parseRoads, daysOf, kindOf, terrainOf, layout, build, routeOf, mount, VW, VH };
    if (win !== window) window.BLOCK_MAP = win.BLOCK_MAP;
    console.log('[PhoneOS] 載入積木地圖 (block_map)');
})();
