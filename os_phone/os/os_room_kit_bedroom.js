// ----------------------------------------------------------------
// [檔案] os_room_kit_bedroom.js（臥室的家具和動作）
// 掛在核心（os_room_kit.js）的 ROOM_FURNITURE 上。共用的投影、畫法工具、動作播放在核心；這支放臥室家具（床、書桌、椅子、書櫃、衣櫃、床頭櫃…）
// 和只有臥室用的動作（ACTIONS）。載入順序：先 os_room_kit.js，再這支；其他房間也用得到的動作放衣櫥。
// ----------------------------------------------------------------
(function () {
    'use strict';
    var win = window;
    var RF = win.ROOM_FURNITURE, _rfCore = RF && RF._core;
    if (!_rfCore) { console.warn('[os_room_kit_bedroom.js] 要先載 os_room_kit.js（核心）'); return; }
    if (_rfCore.parts.bedroom) return;
    var _rfState = _rfCore.S,
        _f = _rfCore._f, roundPath = _rfCore.roundPath, hull = _rfCore.hull, shade = _rfCore.shade, frameOf = _rfCore.frameOf, turnFrame = _rfCore.turnFrame, box = _rfCore.box, slab = _rfCore.slab, _polyD = _rfCore._polyD, tone = _rfCore.tone, personOnSpot = _rfCore.personOnSpot, _camDist = _rfCore._camDist, _endCollect = _rfCore._endCollect, isSmall = _rfCore.isSmall, wallFrame = _rfCore.wallFrame, cyl = _rfCore.cyl, ACTIONS = _rfCore.ACTIONS, _sampleOnce = _rfCore._sampleOnce;
   // 有值時 box() 會把方塊記進來（boxes 欄位）
    // ── 被子：一塊真的布。先決定布上每一點在床的哪裡（床面、圓邊、垂下去的那截、被人頂起來的地方），投影後挑看得到的格子連成外框，
    //   平鋪、有人躺、掀亂、正在鋪四種狀態是同一塊布，縫線和亮面都跟著布走。
    //   座標：a＝橫的（0～w 在床面上，負的和超過 w 是兩側垂下去的長度），b＝從床尾往床頭量（負的是床尾垂下去的長度）。
    function _cuts(lo, hi, step, marks) {   // lo～hi 每 step 一條格線，marks 裡的一定要有，太擠的拿掉
        var M = marks.filter(function (v) { return v > lo + 0.004 && v < hi - 0.004; }).concat([lo, hi]).sort(function (a, b) { return a - b; }), o = [M[0]];
        for (var i = 1; i < M.length; i++) { var n = Math.max(1, Math.round((M[i] - M[i - 1]) / step)); for (var k = 1; k <= n; k++) { var v = M[i - 1] + (M[i] - M[i - 1]) * k / n; if (v - o[o.length - 1] > 0.002) o.push(v); } }
        return o;
    }
    function _smoothLoop(p) {   // 封閉的外框磨順（每段中點當端點、原本的點當控制點）
        var n = p.length, m = function (i) { var a = p[i % n], b = p[(i + 1) % n]; return _f((a[0] + b[0]) / 2) + ' ' + _f((a[1] + b[1]) / 2); }, d = 'M' + m(0);
        for (var i = 1; i <= n; i++) d += 'Q' + _f(p[i % n][0]) + ' ' + _f(p[i % n][1]) + ' ' + m(i);
        return d + 'Z';
    }
    function _bedCloth(room, F, A, B, at, px) {
        var N = B.length, nA = A.length - 1, nB = N - 1, W3 = [], S = [], C = [], i, j;
        var P3 = function (a, b) { var q = at(a, b); return F.at(q[0], q[1], q[2]); }, P2 = function (a, b) { var q = P3(a, b); return room.project(q[0], q[1], q[2]); };
        for (i = 0; i <= nA; i++) { W3.push(B.map(function (b) { return P3(A[i], b); })); S.push(W3[i].map(function (q) { return room.project(q[0], q[1], q[2]); })); }
        // 畫面上順時針還是逆時針才是正面：拿水平的床面當標準（a 往 +u、b 往 -v）
        var o = F.at(0, 0, 0.4), x = F.at(0.1, 0, 0.4), y = F.at(0, -0.1, 0.4), so = room.project(o[0], o[1], o[2]), sx = room.project(x[0], x[1], x[2]), sy = room.project(y[0], y[1], y[2]);
        var sg = Math.sign((sx[0] - so[0]) * (sy[1] - so[1]) - (sx[1] - so[1]) * (sy[0] - so[0])), up = Math.sign((x[2] - o[2]) * (y[0] - o[0]) - (x[0] - o[0]) * (y[2] - o[2])) || 1;
        for (i = 0; i < nA; i++) for (j = 0; j < nB; j++) {
            var p = S[i][j], q = S[i + 1][j + 1], r = S[i + 1][j], s = S[i][j + 1];
            if (((q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0])) * sg < 0.04) continue;
            var a = W3[i][j], c = W3[i + 1][j + 1], b = W3[i + 1][j], e = W3[i][j + 1], m = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], k = [e[0] - b[0], e[1] - b[1], e[2] - b[2]];
            var n = [m[1] * k[2] - m[2] * k[1], m[2] * k[0] - m[0] * k[2], m[0] * k[1] - m[1] * k[0]], l = Math.hypot(n[0], n[1], n[2]) * up || 1;
            C.push({ i: i, j: j, a: (A[i] + A[i + 1]) / 2, b: (B[j] + B[j + 1]) / 2, n: [n[0] / l, n[1] / l, n[2] / l] });
        }
        function loops(pred) {   // 符合條件的格子連成一塊一塊的外框：相鄰兩格共用的邊方向相反，剛好抵消
            var E = new Map(), out = [], add = function (p, q) { var L = E.get(q); if (L && L.has(p)) { L.delete(p); return; } if (!E.has(p)) E.set(p, new Set()); E.get(p).add(q); };
            C.forEach(function (c) { if (pred && !pred(c.a, c.b, c.n)) return; var p = c.i * N + c.j; add(p, p + N); add(p + N, p + N + 1); add(p + N + 1, p + 1); add(p + 1, p); });
            E.forEach(function (L, s) { while (L.size) { var path = [], v = s; for (;;) { var M = E.get(v); if (!M || !M.size) break; var w = M.values().next().value; M.delete(w); path.push(S[Math.floor(v / N)][v % N]); v = w; if (v === s) break; } if (path.length > 2) out.push(path); } });
            return out;
        }
        // 布上這一點是不是朝著鏡頭（線畫到背面那截要斷開）
        function seen(a, b) { var h = 0.006, o = P2(a, b), x = P2(a + h, b), y = P2(a, b + h); return ((x[0] - o[0]) * (y[1] - o[1]) - (x[1] - o[1]) * (y[0] - o[0])) * sg > 0.0004; }
        var rim = []; for (i = 0; i < nA; i++) rim.push(S[i][0]); for (j = 0; j < nB; j++) rim.push(S[nA][j]); for (i = nA; i > 0; i--) rim.push(S[i][nB]); for (j = nB; j > 0; j--) rim.push(S[0][j]);
        return {
            at: P2, seen: seen,
            // 底色＋外框線：先描線再整塊填滿，線只留在最外圈
            base: function (c, e, w) { return '<path d="' + [rim].concat(loops()).map(_smoothLoop).join('') + '" fill="' + c + '" stroke="' + e + '" stroke-width="' + _f(w * 2) + '" stroke-linejoin="round" paint-order="stroke"/>'; },
            // 太小的一塊不畫（只有一兩格，磨順之後像一顆髒點）
            fill: function (pred, c, op) { var d = loops(pred).filter(function (p) { return Math.abs(p.reduce(function (s, q, i) { var n = p[(i + 1) % p.length]; return s + q[0] * n[1] - n[0] * q[1]; }, 0)) > px * px * 0.02; }).map(_smoothLoop).join(''); return d ? '<path d="' + d + '" fill="' + c + '"' + (op < 1 ? ' opacity="' + op + '"' : '') + '/>' : ''; },
            // 一條沿著布走的線 → 看得到的那幾截（點給 null＝這裡斷開）
            run: function (pts) { var d = '', on = false; pts.forEach(function (q) { if (!q || !seen(q[0], q[1])) { on = false; return; } var p = P2(q[0], q[1]); d += (on ? 'L' : 'M') + _f(p[0]) + ' ' + _f(p[1]); on = true; }); return d; }
        };
    }
    function _seq(n, f) { var o = []; for (var i = 0; i < n; i++) o.push(f(i)); return o; }
    // s＝{ W, L 床多大、MT 床墊頂、chin 有人躺時被頭在哪、b0 平鋪時被頭在哪、occ 躺著的人各自的中線、HW 一個鼓包的半寬、lie、mess 掀得多亂 0～1、lift 鋪床時被頭提多高、colors、px 一公尺幾點、sw 線寬 }
    function _bedQuilt(room, F, s) {
        var TK = 0.055, R = 0.075, DROP = 0.14, FOOT = 0.14, OUT = 0.03, CELL = 0.245;   // 厚、邊有多圓、兩側垂多長、床尾垂多長、下襬往外澎、一格多大
        var W = s.W, w = W - 0.03, v1 = s.L - 0.04, clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
        var edge = function (u) {   // 被頭：平鋪是一直線，掀亂是斜斜的波浪（鋪床的手照這幾個點放）
            if (s.lie) return s.chin; if (!s.mess) return s.b0;
            var P = [[0, -0.18], [0.42, 0.17], [0.75, -0.08], [1, -0.12]], x = clamp(u / W, 0, 1), i = 1; while (i < 3 && x > P[i][0]) i++;
            var t = (1 - Math.cos((x - P[i - 1][0]) / (P[i][0] - P[i - 1][0]) * Math.PI)) / 2; return s.b0 + (P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t) * s.mess;
        };
        var top = function (u, v) {   // 布面多高：沒人躺＝平的，有人躺＝照身體鼓起來；被頭那一段壓薄，才不會蓋到眼睛
            if (!s.lie) return s.MT + TK;
            var t = clamp((v - s.chin) / (v1 - s.chin), 0, 1), l = 0.18 * (1 - t) + 0.88 * Math.sin(Math.pow(t, 0.78) * Math.PI), h = 0;
            s.occ.forEach(function (c) { h = Math.max(h, Math.pow(Math.max(0, Math.cos(clamp((u - c) / s.HW, -1, 1) * Math.PI / 2)), 1.15)); });
            return s.MT + TK * (0.25 + 0.75 * clamp((v - s.chin) / 0.35, 0, 1)) + 0.21 * l * h;
        };
        // 縫線：橫的從床的正中間往兩邊排、直的從床尾往床頭排，邊邊那格剛好包過圓邊
        var sa = _seq(2 * Math.ceil(w / 2 / CELL) + 1, function (i) { return w / 2 + (i - Math.ceil(w / 2 / CELL)) * CELL; }), sb = _seq(8, function (i) { return 0.17 + i * CELL; });
        var puff = function (x, x0) { return Math.sqrt(Math.abs(Math.sin((x - x0) / CELL * Math.PI))); };   // 離縫線越遠越澎
        var at = function (a, b) {
            var u = 0.015 + clamp(a, 0, w), e = edge(u), v = Math.max(Math.min(e, v1 - 0.1), v1 - Math.max(0, b)), oa = a < 0 ? -a : a > w ? a - w : 0, ob = b < 0 ? -b : 0, dn = Math.max(oa, ob);
            var x = clamp((R - Math.min(u - 0.015, 0.015 + w - u)) / R, 0, 1), z = clamp((R - (v1 - v)) / R, 0, 1), m = Math.min(1, Math.hypot(x, z)), pf = oa && ob ? 0.9 : oa ? puff(b, 0.17) : puff(a, w / 2);
            var g = function (d) { return OUT * (0.45 + 0.75 * pf) * Math.sin(Math.min(1, d / 0.08) * Math.PI / 2); };
            return [u + (oa ? (a < 0 ? -1 : 1) * g(oa) : 0), v + (ob ? g(ob) : 0), top(u, v) - R * (1 - Math.sqrt(1 - m * m)) - dn * (0.84 + 0.2 * pf) + s.lift * clamp(1 - (v - e) / 0.12, 0, 1)];
        };
        var len = v1 - (s.lie ? s.chin : Math.min.apply(null, _seq(9, function (i) { return edge(0.015 + w * i / 8); }))), mid = function (l) { return l.map(function (v) { return v + CELL / 2; }); };
        var C = _bedCloth(room, F, _cuts(-DROP, w + DROP, 0.06, [0, R * 0.35, R, w - R, w - R * 0.35, w].concat(sa)), _cuts(-FOOT, len, 0.06, [0, R * 0.35, R].concat(sb)), at, s.px);
        var c = s.colors.blanket, ink = shade(c, -0.44), dark = '#2b1a14', hang = function (a, b) { return a < 0 || a > w || b < 0; }, line = function (d, col, k, op) { return d ? '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + _f(s.sw * k) + '" stroke-linecap="round" stroke-linejoin="round" opacity="' + op + '"/>' : ''; };
        // 整塊先上「垂下去那面」的深色，床面朝上的部分再蓋一塊本色
        var g = C.base(shade(c, -0.17), ink, s.sw * 1.35) + C.fill(function (a, b, n) { return !hang(a, b) && n[1] >= 0.72; }, c, 1);
        // 每一格澎起來的亮面：往左上縮進去的一塊圓角方形
        var topOf = function (a) { return v1 - edge(0.015 + clamp(a, 0, w)); }, lights = '', glint = '';
        sa.forEach(function (a0) { sb.concat([sb[0] - CELL]).forEach(function (b0) {
            var x0 = Math.max(a0, 0.012), x1 = Math.min(a0 + CELL, w - 0.012), y0 = Math.max(b0, 0.012), y1 = Math.min(b0 + CELL, topOf(a0 + CELL / 2) - 0.03); if (x1 - x0 < 0.07 || y1 - y0 < 0.06) return;
            var cx = (x0 + x1) / 2 - 0.006, cy = (y0 + y1) / 2 + 0.012, rx = (x1 - x0) * 0.39, ry = (y1 - y0) * 0.37; if (!C.seen(cx, cy)) return;
            var blob = function (t, z) { var k = z * Math.pow(Math.pow(Math.abs(Math.cos(t)), 3) + Math.pow(Math.abs(Math.sin(t)), 3), -1 / 3); return [cx + Math.cos(t) * k * rx, cy + Math.sin(t) * k * ry]; };
            if (x1 - x0 > 0.15 && y1 - y0 > 0.13) glint += C.run(_seq(6, function (i) { return blob((0.92 - 0.34 * i / 5) * Math.PI, 0.94); }));
            lights += _smoothLoop(_seq(10, function (i) { var q = blob(i / 5 * Math.PI, 1); return C.at(q[0], q[1]); }));
        }); });
        g += '<path d="' + lights + '" fill="' + shade(c, 0.2) + '" opacity="0.42"/>';
        g += line(glint, shade(c, 0.5), 1.3, 0.6);
        // 身體旁邊往下斜的地方淺淺一層暗面
        g += C.fill(function (a, b, n) { return !hang(a, b) && n[1] >= 0.72 && n[1] < (s.lie ? 0.86 : 0.93); }, dark, 0.07);
        var SA = _cuts(-DROP, w + DROP, 0.07, [0, R * 0.2, R * 0.5, R, w - R, w - R * 0.5, w - R * 0.2, w]), seams = sa.map(function (a) { return a > 0.02 && a < w - 0.02 ? C.run(_seq(18, function (i) { return [a, -FOOT + (topOf(a) + FOOT) * i / 17]; })) : ''; }).join('')
            + sb.map(function (b) { return C.run(SA.map(function (a) { return b < topOf(a) - 0.02 ? [a, b] : null; })); }).join('');
        g += line(seams, shade(c, -0.3), 0.95, 0.75);
        // 被頭反折的那一截，底下壓一道影子
        var h = s.lie ? 0.115 : 0.16, dr = 0.085, fold = s.colors.fold, FA = _cuts(-dr, w + dr, 0.05, [0, R * 0.35, R, w - R, w - R * 0.35, w]);
        g += line(C.run(FA.map(function (a) { return [a, topOf(a) - h - 0.012]; })), dark, s.px * 0.03 / s.sw, 0.16);
        var K = _bedCloth(room, F, FA, [0, 0.012, h * 0.5, h - 0.012, h], function (a, t) { var q = at(a, topOf(a) - h + t), rim = t < 0.006 || t > h - 0.006; return [q[0] + (a < 0 ? -0.008 : a > w ? 0.008 : 0), q[1], q[2] + (rim ? 0.008 : 0.028)]; }, s.px);
        g += K.base(fold, shade(fold, -0.4), s.sw * 1.2) + K.fill(function (a, t, n) { return a < 0 || a > w || n[1] < 0.72; }, dark, 0.13);
        g += line(K.run(FA.map(function (a) { return [a, 0.03]; })), shade(fold, -0.24), 0.9, 0.8);
        return s.mess || s.lift ? '<g class="rf-rumpled">' + g + '</g>' : g;
    }
    var _quiltKeep = new WeakMap();   // 睡著的人每換一格就重算一次床，被子其實沒變：同一間房、同樣條件只畫一次（正在鋪的每格都不同，不記）

    // 🛏 單人床
    function singleBed(room, opt) {
        opt = opt || {};
        if (!room || typeof room.project !== 'function' || !room.dims) throw new Error('房間要用新版 makeRoom 產生（要有 project／dims）');
        var D = room.dims, place = opt.place || 'backLeft', gap = opt.gap != null ? opt.gap : 0.04;
        // 小房間自動換小床：
        //   房內寬不到 2.4 或深不到 2.0（小套房、拉桿拉很小的房）→ 0.80×1.35，小人照樣躺得下；其他房間照舊 0.92×1.55。
        //   opt.size：'compact'｜'normal' 硬指定；不給＝照房間大小自動。
        var small = isSmall(room, opt);
        // 🛏🛏 雙人床（opt.double，RF.doubleBed 走這裡）：同一套畫法加寬，兩個枕頭、一條共用被子、兩個躺位（spots.lies）。
        var dbl = !!opt.double;
        //   Q 版頭跟單人床差不多寬，兩人並排頭會疊在一起 → 床寬 1.60（小房 1.30），兩個躺位往兩邊靠（0.23／0.77）。
        var W = opt.width || (dbl ? (small ? 1.30 : 1.60) : (small ? 0.80 : 0.92)), L = opt.length || (small ? 1.35 : 1.55);
        var UC = dbl ? [W * 0.23, W * 0.77] : [W / 2];   // 每個躺位的中線（沿床寬 u）
        // 房間太短放不下就把床縮短一點（最多縮到 1.25），不讓床穿牆
        var room_len = (place === 'leftWall' || place === 'rightWall') ? (D.iR - D.iL - gap * 2) : (D.iB - D.iF - gap * 2);
        if (L > room_len) L = Math.max(1.25, room_len);
        var F = frameOf(room, place, W, L, gap, opt.along);
        var C = Object.assign({ wood: '#c98e58', mattress: '#fbf6ec', blanket: '#9cc3e6', pillow: '#fffaf1', fold: '#fffdf7' }, opt.colors || {});
        var wood = tone(C.wood), mat = tone(C.mattress, -0.28), pil = tone(C.pillow, -0.24);
        // 床頭板不可以比牆高（矮牆房只剩一條邊，床頭板衝出去會像插在牆上）
        var HB = Math.min(0.56, D.wallH - 0.04);
        var BASE = 0.22, MT = 0.36, TH = 0.05;   // 床架頂、床墊頂、床頭板厚
        var id = 'rf' + (++_rfState.UIDN);
        var pxm = room.personH / 1.7;
        var g = '';
        _rfState._collect = [];
        // 影子：床壓著的那塊地板往外一點點、糊開
        var sh = [F.at(-0.04, -0.02, 0), F.at(W + 0.04, -0.02, 0), F.at(W + 0.04, L + 0.06, 0), F.at(-0.04, L + 0.06, 0)].map(function (p) { return room.project(p[0], p[1], p[2]); });
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.035) + '"/></filter></defs>';
        g += '<path d="' + roundPath(sh, pxm * 0.05) + '" fill="#2b1a0c" opacity="0.28" filter="url(#' + id + 'b)"/>';
        // 床頭板（靠牆，最先畫）
        g += box(room, F, 0, W, 0, TH, 0, HB, wood, { round: 0.04 });
        // 床頭板上的一塊淺色鑲板（只露在床墊上面那截）
        (function () {
            var y0 = MT + 0.05, y1 = HB - 0.06;
            if (y1 - y0 < 0.04) return;
            var q = [F.at(0.12, TH + 0.002, y0), F.at(W - 0.12, TH + 0.002, y0), F.at(W - 0.12, TH + 0.002, y1), F.at(0.12, TH + 0.002, y1)].map(function (p) { return room.project(p[0], p[1], p[2]); });
            g += '<path d="' + roundPath(q, pxm * 0.03) + '" fill="' + shade(C.wood, 0.22) + '" opacity="0.85"/>';
        })();
        // 床架
        g += box(room, F, 0, W, TH, L, 0, BASE, wood, { round: 0.03 });
        // 床墊
        g += box(room, F, 0.03, W - 0.03, TH + 0.02, L - 0.03, BASE, MT, mat, { round: 0.04 });
        // 枕頭（胖胖的）：單人一個；雙人每個躺位一個，寬照兩個躺位的間距縮、中間留縫，遠的先畫
        var spotAt = function (uc) { return { head: F.at(uc, TH + 0.19, MT + 0.07), feet: F.at(uc, L - 0.1, MT + 0.04), chin: F.at(uc, TH + 0.315, MT + 0.05) }; };
        if (!dbl) g += box(room, F, 0.16, W - 0.16, TH + 0.06, TH + 0.36, MT, MT + 0.09, pil, { round: 0.07 });
        else {
            var ph = Math.min(0.30, (UC[1] - UC[0]) / 2 - 0.035, UC[0] - 0.06);   // 枕頭不超出床墊
            UC.slice().sort(function (a, b) { return _camDist(room, F.at(b, 0.2, MT)) - _camDist(room, F.at(a, 0.2, MT)); })
                .forEach(function (uc) { g += box(room, F, uc - ph, uc + ph, TH + 0.06, TH + 0.36, MT, MT + 0.09, pil, { round: 0.07 }); });
        }
        // 🛌 有人躺（opt.lying＝{inner, box}，inner＝人那格的 SVG 內容、box＝那個人站著那格的框）：
        //   頭放枕頭上、身體塞在被子底下 → 床拆兩層：被子以下（under）→ 人 → 被子（over）；被子拉到下巴（離床頭 0.30）。
        //   雙人床 opt.lying 可以是陣列，每個帶 slot（躺第幾格）；離鏡頭遠的那個先畫。
        // 床頭兩側挑朝走道的一邊，床邊與枕側手機沿用同一局部座標。
        var left = F.at(-.22, TH+.14+(L-TH)*.36, 0), right = F.at(W+.22, TH+.14+(L-TH)*.36, 0);
        var clearance = function (q) { return Math.min(q[0]-D.iL,D.iR-q[0],q[2]-D.iF,D.iB-q[2]); };
        var foldLow = opt.aisle ? opt.aisle === 'low' : clearance(left) > clearance(right);
        var sidePt = foldLow ? left : right;
        var under = g, lies = (Array.isArray(opt.lying) ? opt.lying : opt.lying ? [opt.lying] : []).filter(function (q) { return q && q.inner; });
        var lie = lies[0], occ = lies.map(function (q) { return UC[Math.max(0, Math.min(UC.length - 1, q.slot || 0))]; });
        g = '';
        lies.map(function (q, i) { return { q: q, uc: occ[i] }; })
            .sort(function (a, b) { return _camDist(room, F.at(b.uc, 0.2, MT)) - _camDist(room, F.at(a.uc, 0.2, MT)); })
            .forEach(function (e) {
            var lie = e.q, spot = spotAt(e.uc);
            // 人不跟床面一起壓扁（臉正對鏡頭、頭是圓的），
            //   身體藏在被子底下；不壓扁會比床長，所以只畫在床墊那塊裡面，床頭那邊往外放寬讓頭露出來。
            var hd = room.project(spot.head[0], spot.head[1], spot.head[2]), ft = room.project(spot.feet[0], spot.feet[1], spot.feet[2]);
            var ux = hd[0] - ft[0], uy = hd[1] - ft[1], ul = Math.hypot(ux, uy) || 1; ux = ux / ul * 600; uy = uy / ul * 600;
            var S = function (q) { return room.project(q[0], q[1], q[2]); }, b0c = TH + 0.30;
            var c0 = S(F.at(-0.02, TH, MT)), c1 = S(F.at(W + 0.02, TH, MT)), m0 = S(F.at(0.06, b0c, MT)), m1 = S(F.at(W - 0.06, b0c, MT)), c2 = S(F.at(W - 0.06, L - 0.08, BASE)), c3 = S(F.at(0.06, L - 0.08, BASE));
            var wx = c1[0] - c0[0], wy = c1[1] - c0[1], wl = Math.hypot(wx, wy) || 1, ex = wx / wl * 300, ey = wy / wl * 300;
            var lie2 = Object.assign({ flat: false, clip: [[c0[0] + ux - ex, c0[1] + uy - ey], [c1[0] + ux + ex, c1[1] + uy + ey], [m1[0] + ex, m1[1] + ey], m1, c2, c3, m0, [m0[0] - ex, m0[1] - ey]] }, lie);
            if (lie.rise) {
                var lift = lie.rise;
                // 橫放的床只裁床墊以下，坐起來後頭部已超過原本躺姿的側邊。
                if (F.V[0]) {
                    var limit = S(F.at(e.uc,.4,MT+.02))[1];
                    lie2.clip = [[hd[0]-pxm,hd[1]-2*pxm],[hd[0]+pxm,hd[1]-2*pxm],[hd[0]+pxm,limit],[hd[0]-pxm,limit]];
                }
                spot.chin = F.at(e.uc, .365 + .12 * lift, MT + .05 + .43 * lift);
                spot.head = F.at(e.uc, .24 + .12 * lift, MT + .07 + .5 * lift);
                spot.feet = F.at(e.uc, .48 + (L - .58) * (1 - lift), MT - .56 * lift);
            }
            if (lie.alarm > 1.15 && lie.alarm < 2.88) {
                var hand = _extractFist(lie.inner, foldLow ? 'fist-left' : 'fist-right');
                if (hand) lie2.inner = lie.inner.replace(hand.svg,'');
            }
            g += personOnSpot(room, spot, lie2);
        });
        var mid = g; g = '';
        // 被子：蓋住床尾那六成五、兩邊和床尾垂下來蓋住床墊側面（有人躺＝拉到下巴，照身體鼓起來）
        (function () {
            var lying = !!(lie && lie.inner), busy = !lying && opt.folding != null, a = Math.min(1, Math.max(0, ((opt.folding || 0) - .24) / .46)), mess = !lying && (opt.rumpled || busy) ? 1 - a : 0;
            var key = !busy && [place, gap, opt.along, W, L, occ, lying, mess, C.blanket, C.fold].join('|'), M = _quiltKeep.get(room); if (!M) _quiltKeep.set(room, M = new Map());
            var q = key && M.get(key);
            if (!q) q = _bedQuilt(room, F, { W: W, L: L, MT: MT, chin: TH + 0.295, b0: TH + 0.02 + (L - TH) * 0.36, occ: occ, HW: dbl ? (UC[1] - UC[0]) * 0.55 : (W - 0.07) / 2, lie: lying, mess: mess, lift: busy ? 0.015 * mess + Math.sin(Math.PI * a) * .125 : 0.015 * mess, colors: C, px: pxm, sw: Math.max(1.2, pxm * 0.012) });
            if (key) { if (M.size > 12) M.clear(); M.set(key, q); }
            g += q;
        })();
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, L, 0), F.at(0, L, 0)].map(function (p) { return room.project(p[0], p[1], p[2]); });
        var spots = { lie: spotAt(UC[0]) };
        spots.fold = { x: sidePt[0], z: sidePt[2], slot: dbl && !foldLow ? 1 : 0 };
        if (lie && lie.alarm != null) {
            var sec = lie.alarm, ring = sec < 2, sc = pxm / 150;
            var phone = room.project.apply(room, F.at(occ[0]+(foldLow ? -1 : 1)*(dbl ? .32 : W/2-.075),.36,MT+.09));
            var x = phone[0], y = phone[1], jitter = ring ? Math.sin(sec*38)*5 : 0;
            g += '<g class="rf-alarm" transform="translate('+_f(x)+' '+_f(y)+') scale('+_f(sc)+') rotate('+_f(-12+jitter)+')">';
            g += '<rect x="-11" y="-14" width="22" height="30" rx="5" fill="#f3a2aa" stroke="#813f54" stroke-width="2"/><rect x="-8" y="-10" width="16" height="21" rx="3" fill="'+(ring?'#fff9ca':'#5e5469')+'"/>';
            if (ring) g += '<circle cy="-1" r="6" fill="#fff8ea" stroke="#df735a" stroke-width="1.6"/><path d="M0 -5V-1L3 1 M-16 -9Q-22 0 -16 8 M16 -9Q22 0 16 8 M-21 -14Q-31 0 -21 12 M21 -14Q31 0 21 12" fill="none" stroke="#ec8341" stroke-width="2.8" stroke-linecap="round"/>';
            g += '</g>';
            // 與床上滑手機相同，握拳圖層從原格取出，落指時貼在螢幕。
            var fist = _extractFist(lie.inner, foldLow ? 'fist-left' : 'fist-right');
            var reach = Math.max(0, Math.min(1,(sec-1.15)/.8,(2.88-sec)/.64));
            if (reach && fist) {
                var base = room.project.apply(room, F.at(occ[0]+(foldLow?-.13:.13),.53,MT+.2));
                var sy = (room.project(0,0,0)[1]-room.project(0,1.1475,0)[1])/(lie.box.h-16);
                g += '<g class="rf-alarm-tap" transform="translate('+_f(base[0]+(x-base[0])*reach)+' '+_f(base[1]+(y-base[1])*reach)+') scale('+sy+') translate('+(-fist.cx)+' '+(-fist.cy)+')">'+fist.svg+'</g>';
            }
        }   // 互動點（房間公尺）
        if (dbl) {
            // 雙人床兩個躺位：from＝走過去站哪。先試那格自己那一側的床邊，那邊貼牆（站不進房間）就改站床尾那格前面
            var inRoom = function (q) { var m = 0.15; return q[0] > Math.min(D.iL, D.iR) + m && q[0] < Math.max(D.iL, D.iR) - m && q[2] > Math.min(D.iF, D.iB) + m && q[2] < Math.max(D.iF, D.iB) - m; };
            spots.lies = UC.map(function (uc, s) {
                var side = F.at(s === 0 ? -0.24 : W + 0.24, L * 0.55, 0), foot = F.at(uc, L + 0.26, 0), q = inRoom(side) ? side : foot;
                return Object.assign(spotAt(uc), { from: { x: q[0], z: q[2] } });
            });
        }
        return {
            name: dbl ? '雙人床' : '單人床', place: place, size: { w: W, l: L },
            svg: '<g class="rf-bed" data-furniture="' + (dbl ? 'doubleBed' : 'singleBed') + '">' + under + mid + g + '</g>',
            layers: { under: under, over: g },   // 被子以下／被子：要自己插東西（人、貓）在中間用
            spots: spots,
            footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect(),
            _frame: F, _lieU: UC, _small: small   // 給床頭矮櫃對位用
        };
    }

    // 🪑 書桌：背靠牆、桌腳四支、一側掛一個兩層抽屜。
    //   大小照小人：0.80 寬×0.45 深、桌面 0.40 高；小房間 0.60×0.40。
    //   預設擺 backRight（跟床 backLeft 對面），place 用法跟床一樣：v＝從牆往房裡。
    function desk(room, opt) {
        opt = opt || {};
        if (!room || typeof room.project !== 'function' || !room.dims) throw new Error('房間要用新版 makeRoom 產生（要有 project／dims）');
        var place = opt.place || 'backRight', gap = opt.gap != null ? opt.gap : 0.04;
        var small = isSmall(room, opt);
        var W = opt.width || (small ? 0.60 : 0.80), L = opt.depth || (small ? 0.40 : 0.45);
        // 桌面高 0.40：小人站著肩膀約 0.50（衣櫥身體頂 247.6、腳底 355.6、全高約 247 → 肩膀在 0.44 身高），
        //   0.50 的桌子會頂到肩膀；0.40 在胸口、比床面 0.36 高一點。抽屜跟著縮成 0.15。
        var H = 0.40, TOP = 0.035, LEG = 0.045;
        var F = frameOf(room, place, W, L, gap, opt.along);
        var C = Object.assign({ wood: '#c98e58', top: '#d9a26b', knob: '#7a4d2a' }, opt.colors || {});
        var wood = tone(C.wood), top = tone(C.top);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN);
        var DW = Math.min(0.28, W * 0.42);          // 抽屜那一格多寬
        var dSide = (place === 'backLeft' || place === 'leftWall') ? 'hi' : 'lo';   // 抽屜放靠房間中間那一側
        var du0 = dSide === 'hi' ? W - DW : 0, du1 = du0 + DW;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var g = '';
        _rfState._collect = [];
        var sh = [F.at(-0.03, -0.01, 0), F.at(W + 0.03, -0.01, 0), F.at(W + 0.03, L + 0.05, 0), F.at(-0.03, L + 0.05, 0)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.03) + '"/></filter></defs>';
        g += '<path d="' + roundPath(sh, pxm * 0.04) + '" fill="#2b1a0c" opacity="0.22" filter="url(#' + id + 'b)"/>';
        // 靠牆那兩支腳先畫
        g += box(room, F, 0.02, 0.02 + LEG, 0.02, 0.02 + LEG, 0, H - TOP, wood, { round: 0.012 });
        g += box(room, F, W - 0.02 - LEG, W - 0.02, 0.02, 0.02 + LEG, 0, H - TOP, wood, { round: 0.012 });
        // 抽屜櫃（掛在桌面下）
        var dy0 = H - TOP - 0.15, dy1 = H - TOP;
        g += box(room, F, du0 + 0.015, du1 - 0.015, 0.03, L - 0.02, dy0, dy1, wood, { round: 0.015 });
        // 抽屜正面：中間一條縫、兩顆圓把手
        (function () {
            var v = L - 0.02 + 0.002, uc = (du0 + du1) / 2, ym = (dy0 + dy1) / 2;
            var a = S(F.at(du0 + 0.03, v, ym)), b = S(F.at(du1 - 0.03, v, ym));
            g += '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + wood.edge + '" stroke-width="' + _f(Math.max(1, pxm * 0.008)) + '" stroke-linecap="round" opacity="0.8"/>';
            [(dy0 + ym) / 2, (ym + dy1) / 2].forEach(function (yy) {
                var k = S(F.at(uc, v, yy));
                g += '<circle cx="' + _f(k[0]) + '" cy="' + _f(k[1]) + '" r="' + _f(Math.max(1.6, pxm * 0.012)) + '" fill="' + C.knob + '"/>';
            });
        })();
        // 前面兩支腳（抽屜那側的腳藏在抽屜櫃下面，照畫沒關係）
        g += box(room, F, 0.02, 0.02 + LEG, L - 0.02 - LEG, L - 0.02, 0, H - TOP, wood, { round: 0.012 });
        g += box(room, F, W - 0.02 - LEG, W - 0.02, L - 0.02 - LEG, L - 0.02, 0, H - TOP, wood, { round: 0.012 });
        // 桌面最後畫，蓋住腳的頂
        g += box(room, F, 0, W, 0, L, H - TOP, H, top, { round: 0.02 });
        // 📓 有人坐書桌寫手帳時（opt.writing）：桌上多放一本攤開的奶油白手帳本（平時不畫，維持原書桌基準）
        if (opt.writing) {
            var nu = dSide === 'hi' ? (W - DW) / 2 : DW + (W - DW) / 2, nv = L * 0.54, nw = 0.125, nl = 0.085, ny = H + 0.002;
            var cov = [F.at(nu - nw - 0.008, nv - nl - 0.006, ny), F.at(nu + nw + 0.008, nv - nl - 0.006, ny), F.at(nu + nw + 0.008, nv + nl + 0.006, ny), F.at(nu - nw - 0.008, nv + nl + 0.006, ny)].map(S);
            var pgL = [F.at(nu - nw, nv - nl, ny + 0.002), F.at(nu - 0.003, nv - nl, ny + 0.002), F.at(nu - 0.003, nv + nl, ny + 0.002), F.at(nu - nw, nv + nl, ny + 0.002)].map(S);
            var pgR = [F.at(nu + 0.003, nv - nl, ny + 0.002), F.at(nu + nw, nv - nl, ny + 0.002), F.at(nu + nw, nv + nl, ny + 0.002), F.at(nu + 0.003, nv + nl, ny + 0.002)].map(S);
            var rib = [F.at(nu + 0.008, nv + nl - 0.005, ny + 0.003), F.at(nu + 0.022, nv + nl - 0.005, ny + 0.003), F.at(nu + 0.026, nv + nl + 0.035, ny + 0.002), F.at(nu + 0.012, nv + nl + 0.032, ny + 0.002)].map(S);
            g += '<g class="rf-notebook">';
            g += '<path d="' + roundPath(cov, pxm * 0.01) + '" fill="#a9c793" stroke="#6f8d5b" stroke-width="' + _f(Math.max(1, pxm * 0.008)) + '"/>';
            g += '<path d="' + roundPath(pgL, pxm * 0.006) + '" fill="#fffaf1" stroke="#c8bcab" stroke-width="' + _f(Math.max(0.8, pxm * 0.006)) + '"/>';
            g += '<path d="' + roundPath(pgR, pxm * 0.006) + '" fill="#f9f2e4" stroke="#c8bcab" stroke-width="' + _f(Math.max(0.8, pxm * 0.006)) + '"/>';
            [-0.045, -0.01, 0.025, 0.055].forEach(function (dv) {
                var la = S(F.at(nu - nw + 0.018, nv + dv, ny + 0.003)), lb = S(F.at(nu - 0.018, nv + dv, ny + 0.003));
                var ra = S(F.at(nu + 0.018, nv + dv, ny + 0.003)), rb = S(F.at(nu + nw - 0.018, nv + dv, ny + 0.003));
                g += '<line x1="' + _f(la[0]) + '" y1="' + _f(la[1]) + '" x2="' + _f(lb[0]) + '" y2="' + _f(lb[1]) + '" stroke="#c7bcb0" stroke-width="' + _f(Math.max(0.9, pxm * 0.007)) + '" stroke-linecap="round"/>';
                g += '<line x1="' + _f(ra[0]) + '" y1="' + _f(ra[1]) + '" x2="' + _f(rb[0]) + '" y2="' + _f(rb[1]) + '" stroke="#c7bcb0" stroke-width="' + _f(Math.max(0.9, pxm * 0.007)) + '" stroke-linecap="round"/>';
            });
            g += '<path d="' + _polyD(rib) + '" fill="#e58a8a"/>';
            g += '</g>';
        }
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, L, 0), F.at(0, L, 0)].map(S);
        return { name: '書桌', place: place, size: { w: W, l: L, h: H }, svg: '<g class="rf-desk" data-furniture="desk">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect(),
            // 給椅子對位用：椅子塞在不放抽屜那一側（放腿的空位）正中間
            _frame: F, _kneeU: dSide === 'hi' ? (W - DW) / 2 : DW + (W - DW) / 2, _small: small };
    }

    // 🪑 書桌椅子：一定跟著一張書桌（desk() 回傳的那個），
    //   擺在書桌放腿那一側的正前面、拉出來 2 公分（塞進桌下前後會畫錯）；椅背在離桌子遠的那邊。
    //   大小照小人：椅面 0.32×0.30、高 0.22（桌面 0.40，坐下來桌面在胸口下面）、椅背頂 0.48；小房間 0.28×0.26。
    //   椅墊顏色預設跟床的被子同一個藍，一組看起來是成套的。
    // 書桌跟椅子誰在前：鏡頭在椅子那側→椅子在前；鏡頭在書桌那側（房間在鏡頭右邊、書桌靠左牆）→桌面比椅面高，椅子要排在桌子後面，不然椅墊會浮在桌面上
    function seatDepth(room, deskObj, d) { return _rfCore.facesCam(room, deskObj._frame, deskObj.size.l) ? Math.min(d, deskObj.depth - 0.001) : Math.max(d, deskObj.depth + 0.001); }
    // 坐著的人整個排在桌子後面畫不行（頭和手要在桌面上），所以人畫完再補靠他那一條桌緣，蓋住腿、肚子和椅子。class 借餐桌那個，personSeated 看到就會把頭和手畫回桌緣上面
    function deskEdge(room, deskObj) {
        var F = deskObj._frame, W = deskObj.size.w, L = deskObj.size.l, H = deskObj.size.h, P = [], id = 'rfde' + (++_rfState.UIDN);
        if (deskObj.place !== 'leftWall' && deskObj.place !== 'rightWall' || _rfCore.facesCam(room, F, L)) return '';
        [0, W].forEach(function (u) { [L - 0.07, L].forEach(function (v) { [H - 0.035, H].forEach(function (y) { var q = F.at(u, v, y); P.push(room.project(q[0], q[1], q[2])); }); }); });
        P.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
        var half = function (A) { var o = []; A.forEach(function (q) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (q[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (q[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(q); }); return o.slice(0, -1); };
        var hull = half(P).concat(half(P.slice().reverse()));
        return '<g class="rf-dtable-front"><clipPath id="' + id + '"><path d="M' + hull.map(function (q) { return _f(q[0]) + ' ' + _f(q[1]); }).join('L') + 'Z"/></clipPath><g clip-path="url(#' + id + ')">' + String(deskObj.svg).replace(/ data-(id|furniture)="[^"]*"/g, '') + '</g></g>';
    }
    function deskChair(room, deskObj, opt) {
        opt = opt || {};
        if (!deskObj || !deskObj._frame) throw new Error('椅子要給一張書桌（ROOM_FURNITURE.desk 回傳的那個）');
        var F = deskObj._frame, small = opt.size ? opt.size === 'compact' : deskObj._small;
        var CW = small ? 0.28 : 0.32, CD = small ? 0.26 : 0.30, SEAT = 0.22, ST = 0.035, LEG = 0.035, BACK = 0.48, BT = 0.03;
        var tuck = opt.tuck != null ? opt.tuck : -0.02;   // 負的＝拉出來一點；塞進桌下要把椅子拆兩半跟桌子交錯畫，先不做
        var u0 = deskObj._kneeU - CW / 2, u1 = u0 + CW, v0 = deskObj.size.l - tuck, v1 = v0 + CD;
        var C = Object.assign({ wood: '#c98e58', cushion: '#9cc3e6' }, opt.colors || {});
        var wood = tone(C.wood), cush = tone(C.cushion);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN);
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var g = '';
        _rfState._collect = [];
        var sh = [F.at(u0 - 0.02, v0 - 0.01, 0), F.at(u1 + 0.02, v0 - 0.01, 0), F.at(u1 + 0.02, v1 + 0.03, 0), F.at(u0 - 0.02, v1 + 0.03, 0)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.025) + '"/></filter></defs>';
        g += '<path d="' + roundPath(sh, pxm * 0.03) + '" fill="#2b1a0c" opacity="0.2" filter="url(#' + id + 'b)"/>';
        // 靠桌子那兩支腳 → 椅面 → 椅墊 → 外側兩支腳＋椅背（離鏡頭近的最後畫）
        var ps = [], add = function (a0, a1, c0, c1, y0, y1, col, r) { ps.push({ b: [a0, a1, c0, c1, y0, y1], svg: box(room, F, a0, a1, c0, c1, y0, y1, col, { round: r }) }); return ps[ps.length - 1].svg; };   // 前後照鏡頭排：鏡頭在旁邊的時候，椅墊要蓋住椅背柱子的下半截
        add(u0 + 0.015, u0 + 0.015 + LEG, v0 + 0.015, v0 + 0.015 + LEG, 0, SEAT - ST, wood, 0.01);
        add(u1 - 0.015 - LEG, u1 - 0.015, v0 + 0.015, v0 + 0.015 + LEG, 0, SEAT - ST, wood, 0.01);
        add(u0, u1, v0, v1, SEAT - ST, SEAT, wood, 0.015);
        add(u0 + 0.025, u1 - 0.025, v0 + 0.02, v1 - BT - 0.01, SEAT, SEAT + 0.03, cush, 0.03);
        add(u0 + 0.015, u0 + 0.015 + LEG, v1 - 0.015 - LEG, v1 - 0.015, 0, SEAT - ST, wood, 0.01);
        add(u1 - 0.015 - LEG, u1 - 0.015, v1 - 0.015 - LEG, v1 - 0.015, 0, SEAT - ST, wood, 0.01);
        // 椅背：兩根柱子＋上面一塊圓圓的背板
        var by0 = BACK - 0.13;
        var b1 = add(u0 + 0.02, u0 + 0.02 + LEG, v1 - BT, v1, SEAT, by0, wood, 0.01);
        var b2 = add(u1 - 0.02 - LEG, u1 - 0.02, v1 - BT, v1, SEAT, by0, wood, 0.01);
        var b3 = add(u0, u1, v1 - BT - 0.003, v1 + 0.003, by0, BACK, wood, 0.03);
        g += _rfCore.boxOrder(room, F, ps);
        var fp = [F.at(u0, v0, 0), F.at(u1, v0, 0), F.at(u1, v1, 0), F.at(u0, v1, 0)].map(S);
        var isSide = deskObj.place === 'leftWall' || deskObj.place === 'rightWall';
        var sideSign = deskObj.place === 'backRight' ? -1 : 1;
        var seatP = F.at(deskObj._kneeU, (v0 + v1) / 2 + (isSide ? 0.05 : -0.02), SEAT + 0.03);   // 側坐往椅背靠：坐太前面，頭和上半身會整個壓在桌面上
        var stP = F.at(deskObj._kneeU + sideSign * (CW / 2 + 0.16), (v0 + v1) / 2, 0);
        var fmP = F.at(deskObj._kneeU + sideSign * (CW / 2 + 0.26), v1 + 0.08, 0);
        var me = { name: '書桌椅子', place: deskObj.place, size: { w: CW, l: CD, h: BACK }, svg: '<g class="rf-chair" data-furniture="deskChair">' + g + '</g>', footprint: fp, depth: seatDepth(room, deskObj, _camDist(room, F.at((u0 + u1) / 2, (v0 + v1) / 2, 0))),   // 椅子一律排在自己那張書桌前面（書桌靠側牆時桌子中心反而離鏡頭近，整張桌子連後桌腳蓋到椅墊上） boxes: _endCollect(),
            layers: { front: isSide ? deskEdge(room, deskObj) : (b1 + b2 + b3) },
            spots: { sit: { chair: function () { return me.svg; }, seat: seatP, stand: { x: stP[0], z: stP[2] }, from: { x: fmP[0], z: fmP[2] }, view: isSide ? 'side' : 'back', mirror: deskObj.place === 'rightWall' } } };
        return me;
    }

    // 🎮 電競椅：跟書桌椅子一樣跟著一張書桌、擺在放腿那側正前面。
    //   零件：五爪腳＋輪子（轉角度的方塊）、升降桿、厚椅墊、高椅背＋兩側包覆、頭枕、腰枕、扶手；黑配紅（colors 可換）。
    //   大小照小人：椅面 0.36×0.32、高 0.25、椅背頂 0.72；小房間整張縮成 0.88 倍。
    //   零件很多又方向不一，畫的順序照「離鏡頭遠的先畫」：腳那一層先排、上面那一層再排。
    function gamingChair(room, deskObj, opt) {
        opt = opt || {};
        if (!deskObj || !deskObj._frame) throw new Error('電競椅要給一張書桌（ROOM_FURNITURE.desk 回傳的那個）');
        var small = opt.size ? opt.size === 'compact' : deskObj._small, k = small ? 0.88 : 1;
        var SW = 0.36 * k, SD = 0.32 * k;
        var C = Object.assign({ body: '#3c3c48', accent: '#e5485e', metal: '#62626e' }, opt.colors || {});
        var body = tone(C.body, -0.45), acc = tone(C.accent), metal = tone(C.metal, -0.4);
        var DF = deskObj._frame, cu = deskObj._kneeU, cv = deskObj.size.l + 0.03 + SD / 2;
        var Fc = turnFrame(DF, cu, cv, opt.turn || 0);   // 椅子自己的座標：中心在椅面正下方，v 往椅背
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN);
        function S(p) { return room.project(p[0], p[1], p[2]); }
        _rfState._collect = [];
        var layers = { base: [], top: [] };
        // 每塊記：地上佔哪一塊（xz 範圍）、高低、水平離鏡頭多遠
        //   排法：地上佔的範圍有疊到 → 低的先畫（扶手墊在椅面上面）；沒疊到 → 水平離鏡頭遠的先畫。
        // 🚨 不能照「直線離鏡頭多遠」排：鏡頭在上面，高的零件會被當成比較近（頭枕會蓋到椅背上）
        function B(layer, F, u0, u1, v0, v1, y0, y1, col, round, noStack) {
            var cs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(function (q) { return F.at(q[0] * k, q[1] * k, 0); });
            var xs = cs.map(function (p) { return p[0]; }), zs = cs.map(function (p) { return p[2]; });
            var cx = (Math.min.apply(0, xs) + Math.max.apply(0, xs)) / 2, cz = (Math.min.apply(0, zs) + Math.max.apply(0, zs)) / 2;
            layers[layer].push({
                x0: Math.min.apply(0, xs), x1: Math.max.apply(0, xs), z0: Math.min.apply(0, zs), z1: Math.max.apply(0, zs), y0: y0 * k, noStack: !!noStack,
                hd: Math.hypot(cx - room.cam[0], cz - room.cam[2]),
                svg: box(room, F, u0 * k, u1 * k, v0 * k, v1 * k, y0 * k, y1 * k, col, { round: (round || 0.02) * k })
            });
        }
        function order(a, b) {
            var T = 0.012, ov = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > T && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > T;
            if (ov && !a.noStack && !b.noStack && Math.abs(a.y0 - b.y0) > 1e-6) return a.y0 - b.y0;   // 側翼斜插在椅背邊上，不算「疊在上面」
            return b.hd - a.hd;
        }
        var g = '';
        var sh = [Fc.at(-0.24 * k, -0.24 * k, 0), Fc.at(0.24 * k, -0.24 * k, 0), Fc.at(0.24 * k, 0.26 * k, 0), Fc.at(-0.24 * k, 0.26 * k, 0)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.035) + '"/></filter></defs>';
        g += '<path d="' + roundPath(sh, pxm * 0.12) + '" fill="#2b1a0c" opacity="0.2" filter="url(#' + id + 'b)"/>';
        // 五爪腳＋輪子（一支朝正前方）
        for (var i = 0; i < 5; i++) {
            var Fl = turnFrame(Fc, 0, 0, Math.PI / 2 + i * Math.PI * 2 / 5);
            B('base', Fl, 0.02, 0.2, -0.016, 0.016, 0.045, 0.072, metal, 0.012);
            B('base', Fl, 0.165, 0.215, -0.022, 0.022, 0, 0.045, body, 0.02);
        }
        B('base', Fc, -0.04, 0.04, -0.04, 0.04, 0.04, 0.085, metal, 0.02);       // 中間的轂
        B('base', Fc, -0.018, 0.018, -0.018, 0.018, 0.08, 0.2, metal, 0.008);    // 升降桿
        B('top', Fc, -0.08, 0.08, -0.08, 0.08, 0.17, 0.2, metal, 0.015);         // 椅面下的底座
        // 椅面（黑）＋中間一條紅
        B('top', Fc, -SW / 2 / k, SW / 2 / k, -SD / 2 / k, SD / 2 / k, 0.19, 0.25, body, 0.045);
        // 扶手：柱子＋扶手墊
        [-1, 1].forEach(function (sd) {
            var a = sd < 0 ? -0.205 : 0.175, b2 = a + 0.03;
            B('top', Fc, a, b2, -0.02, 0.02, 0.2, 0.33, metal, 0.01);
            B('top', Fc, a - 0.004, b2 + 0.004, -0.11, 0.06, 0.33, 0.355, body, 0.012);
        });
        // 椅背：
        //   整片椅背照賽車椅外形一塊擠出來（寬肩膀→收脖子→上面一顆頭），黑；前後各嵌一整塊同外形、小一圈的紅。
        //   不拆成紅條、兩片側翼、頭枕、腰枕那幾塊獨立零件。
        function Pz(layer, F, outline, v0, v1, col) {
            var o = outline.map(function (p) { return [p[0] * k, p[1] * k]; });
            var us = o.map(function (p) { return p[0]; }), ys = o.map(function (p) { return p[1]; });
            var cs = [[Math.min.apply(0, us), v0], [Math.max.apply(0, us), v0], [Math.max.apply(0, us), v1], [Math.min.apply(0, us), v1]].map(function (q) { return F.at(q[0], q[1] * k, 0); });
            var xs = cs.map(function (p) { return p[0]; }), zs = cs.map(function (p) { return p[2]; });
            var cx = (Math.min.apply(0, xs) + Math.max.apply(0, xs)) / 2, cz = (Math.min.apply(0, zs) + Math.max.apply(0, zs)) / 2;
            layers[layer].push({
                x0: Math.min.apply(0, xs), x1: Math.max.apply(0, xs), z0: Math.min.apply(0, zs), z1: Math.max.apply(0, zs), y0: Math.min.apply(0, ys),
                hd: Math.hypot(cx - room.cam[0], cz - room.cam[2]),
                svg: slab(room, F, o, v0 * k, v1 * k, col)
            });
        }
        var half = [[0.15, 0.24], [0.163, 0.36], [0.166, 0.5], [0.148, 0.565], [0.095, 0.592], [0.08, 0.61], [0.1, 0.632], [0.108, 0.7], [0.07, 0.73]];
        var seatBack = half.concat(half.slice().reverse().map(function (p) { return [-p[0], p[1]]; }));   // 右半邊由下往上、再左半邊由上往下
        var inset = seatBack.map(function (p) { return [p[0] * 0.74, 0.475 + (p[1] - 0.475) * 0.84]; });
        var bv0 = 0.14, bv1 = 0.2;
        var backStart = layers.top.length;
        Pz('top', Fc, seatBack, bv0, bv1, body);
        Pz('top', Fc, inset, bv0 - 0.012, bv0 + 0.001, acc);     // 前面那一大塊紅
        Pz('top', Fc, inset, bv1 - 0.001, bv1 + 0.01, acc);      // 背後那一大塊紅
        var backParts = layers.top.slice(backStart);
        var armParts = layers.top.slice(2, 6);
        ['base', 'top'].forEach(function (L) {
            // 規則兩兩比不一定前後一致，直接丟 sort 會亂（頭枕、側翼會蓋到椅背上）→ 兩兩定好誰先、再一個一個拿「沒人要排在它前面」的
            var ps = layers[L].slice(), out = [];
            while (ps.length) {
                var free = ps.filter(function (a) { return !ps.some(function (b) { return b !== a && order(b, a) < 0; }); });
                if (!free.length) free = ps.slice();   // 繞成圈就退回照遠近
                free.sort(function (a, b) { return b.hd - a.hd; });
                out.push(free[0]); ps.splice(ps.indexOf(free[0]), 1);
            }
            out.forEach(function (p) { g += p.svg; });
        });
        var fp = [Fc.at(-0.22 * k, -0.22 * k, 0), Fc.at(0.22 * k, -0.22 * k, 0), Fc.at(0.22 * k, 0.24 * k, 0), Fc.at(-0.22 * k, 0.24 * k, 0)].map(S);
        var isSide = deskObj.place === 'leftWall' || deskObj.place === 'rightWall';
        var frontSvg = isSide ? armParts.slice().sort(function (a, b) { return a.hd - b.hd; }).slice(0, 2).map(function (p) { return p.svg; }).join('') + deskEdge(room, deskObj) : backParts.map(function (p) { return p.svg; }).join('');
        var sideSign = deskObj.place === 'backRight' ? -1 : 1;
        var seatP = Fc.at(0, -0.02 * k, 0.25 * k), stP = Fc.at(sideSign * 0.34 * k, 0.05 * k, 0), fmP = Fc.at(sideSign * 0.44 * k, 0.18 * k, 0);
        var me = { name: '電競椅', place: deskObj.place, size: { w: _f(SW), l: _f(SD), h: _f(0.72 * k) }, svg: '<g class="rf-gaming" data-furniture="gamingChair">' + g + '</g>', footprint: fp, depth: seatDepth(room, deskObj, _camDist(room, Fc.at(0, 0, 0))), boxes: _endCollect(),
            layers: { front: frontSvg },
            spots: { sit: { chair: function () { return me.svg; }, seat: seatP, stand: { x: stP[0], z: stP[2] }, from: { x: fmP[0], z: fmP[2] }, view: isSide ? 'side' : 'back', mirror: deskObj.place === 'rightWall' } } };
        return me;
    }

    // 🎩 圓圓的頂蓋（衣櫃、大書櫃共用）：比櫃身寬一點、往前凸一點，上緣兩角磨圓（slab，從牆擠到前面）
    function roundCap(room, F, W, L, H, CAP, col) {
        var o = -0.02, y0 = H - CAP, r = 0.045, n = 6;
        var out = [[o, y0], [W - o, y0]];
        for (var j = 0; j <= n; j++) { var a1 = j / n * Math.PI / 2; out.push([W - o - r + r * Math.cos(a1), H - r + r * Math.sin(a1)]); }
        for (var k2 = 0; k2 <= n; k2++) { var a2 = Math.PI / 2 + k2 / n * Math.PI / 2; out.push([o + r + r * Math.cos(a2), H - r + r * Math.sin(a2)]); }
        return slab(room, F, out, 0, L + 0.025, col, { smooth: 0 });
    }

    // 📖 一層的書（桌上書櫃、大書櫃共用）：從一頭排過去站著的 n 本，stack＝另一頭再躺一疊三本。
    //   K＝{ F, W, SIDE, HD, BACK, C(books 色票), rnd, front(書靠前面排；大書櫃比較深，靠背板會被上一層擋掉) }
    function bookRow(room, K, y, clear, n, fromLow, stack) {
        var F = K.F, W = K.W, SIDE = K.SIDE, HD = K.HD, BACK = K.BACK, rnd = K.rnd, cam = room.cam, g = '';
        var u = 0.02 + SIDE, out = [];
        for (var i = 0; i < n; i++) {
            var tw = 0.022 + rnd() * 0.02, th = clear * (0.62 + rnd() * 0.3), td = K.front ? 0.14 + rnd() * 0.03 : HD - BACK - 0.03 - rnd() * 0.02;
            out.push({ u0: u, u1: u + tw, h: th, d: td, col: K.C.books[Math.floor(rnd() * K.C.books.length)] });
            u += tw + 0.003;
        }
        if (stack) {   // 另一頭躺一疊（三本，上面的小一點）
            var su1 = W - SIDE - 0.03, sw = Math.min(0.13, (W - SIDE * 2) * 0.32), yy = y;
            for (var k = 0; k < 3; k++) {
                var shrink = k * 0.012, bh = 0.022 + rnd() * 0.008;
                out.push({ u0: su1 - sw + shrink, u1: su1 - shrink * 0.5, h: bh, d: K.front ? 0.15 - shrink : HD - BACK - 0.035 - shrink, col: K.C.books[Math.floor(rnd() * K.C.books.length)], y: yy });
                yy += bh;
            }
        }
        if (!fromLow) out.forEach(function (b) { var a = W - b.u1, c = W - b.u0; b.u0 = a; b.u1 = c; });   // 整排翻到另一頭（躺的那疊跟著換邊）
        // 書：離鏡頭遠的那頭先畫
        out.sort(function (a, b) {
            var pa = F.at((a.u0 + a.u1) / 2, 0, 0), pb = F.at((b.u0 + b.u1) / 2, 0, 0);
            return Math.hypot(pb[0] - cam[0], pb[2] - cam[2]) - Math.hypot(pa[0] - cam[0], pa[2] - cam[2]);
        });
        out.forEach(function (b) {
            var by = b.y != null ? b.y : y, v0 = K.front ? HD - 0.02 - b.d : BACK + 0.008;
            g += box(room, F, b.u0, b.u1, v0, v0 + b.d, by, by + b.h, tone(b.col, -0.42), { round: 0.004 });
        });
        return g;
    }

    function wardrobe(room, opt) {
        opt = opt || {};
        if (!room || typeof room.project !== 'function' || !room.dims) throw new Error('房間要用新版 makeRoom 產生（要有 project／dims）');
        var D = room.dims, gap = opt.gap != null ? opt.gap : 0.04;
        var small = isSmall(room, opt);
        var W = opt.width || (small ? 0.62 : 0.80), L = opt.depth || (small ? 0.34 : 0.40);
        var H = Math.min(opt.height || (small ? 1.05 : 1.22), D.wallH * 2 + 0.05);
        var wf = wallFrame(room, opt, W, small, 'rightWall'), F = wf.F, place = wf.place;
        var C = Object.assign({ wood: '#c98e58', door: '#d9a26b', knob: '#7a4d2a' }, opt.colors || {});
        var wood = tone(C.wood), door = tone(C.door);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN);
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var g = '';
        _rfState._collect = [];
        var sh = [F.at(-0.03, -0.01, 0), F.at(W + 0.03, -0.01, 0), F.at(W + 0.03, L + 0.07, 0), F.at(-0.03, L + 0.07, 0)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.035) + '"/></filter></defs>';
        g += '<path d="' + roundPath(sh, pxm * 0.05) + '" fill="#2b1a0c" opacity="0.26" filter="url(#' + id + 'b)"/>';
        var BASE = 0.06, CAP = 0.07;
        // 底座：比櫃身往內縮、暗一點
        g += box(room, F, 0.03, W - 0.03, 0.01, L - 0.03, 0, BASE, tone(shade(C.wood, -0.22)), { round: 0.015 });
        // 櫃身
        var body = box(room, F, 0, W, 0, L, BASE, H - CAP + 0.01, wood, { round: 0.03 }), g0 = g; g = '';
        // 門：櫃身正面上兩片淺一點的板，中間一條縫，靠縫各一支直把手；opt.open > 0 時露出裡面掛衣桿與衣服、兩扇門往外轉開
        var wOpen = Math.max(0, Math.min(1, +opt.open || 0)), frontDoor = '';
        if (wOpen > 0.01) {
            var v0 = L + 0.002, y0 = BASE + 0.035, y1 = H - CAP - 0.035, m = 0.035, dw = W / 2 - m - 0.006;
            // 深色櫃內背板＋掛衣桿＋四件彩色掛衣
            var cav = [F.at(m, v0, y0), F.at(W - m, v0, y0), F.at(W - m, v0, y1), F.at(m, v0, y1)].map(S);
            g += '<path d="' + roundPath(cav, pxm * 0.02) + '" fill="#6b4b31" stroke="' + wood.edge + '" stroke-width="' + _f(Math.max(1, pxm * 0.008)) + '"/>';
            var rodY = y1 - 0.09, rA = S(F.at(m + 0.02, v0 + 0.004, rodY)), rB = S(F.at(W - m - 0.02, v0 + 0.004, rodY));
            g += '<line x1="' + _f(rA[0]) + '" y1="' + _f(rA[1]) + '" x2="' + _f(rB[0]) + '" y2="' + _f(rB[1]) + '" stroke="#d6cfc6" stroke-width="' + _f(Math.max(1.8, pxm * 0.016)) + '" stroke-linecap="round"/>';
            var hCols = ['#b8d4a7', '#f2c46d', '#9cc3e6', '#e58a8a'];
            hCols.forEach(function (hc, hi) {
                var hu = m + 0.07 + (W - m * 2 - 0.14) * (hi / (hCols.length - 1)), hw = 0.055;
                var shQ = [F.at(hu - hw, v0 + 0.006, rodY - 0.38), F.at(hu + hw, v0 + 0.006, rodY - 0.38), F.at(hu + hw * 0.85, v0 + 0.006, rodY - 0.04), F.at(hu - hw * 0.85, v0 + 0.006, rodY - 0.04)].map(S);
                g += '<path d="' + roundPath(shQ, pxm * 0.018) + '" fill="' + hc + '" stroke="' + shade(hc, -0.35) + '" stroke-width="' + _f(Math.max(1, pxm * 0.008)) + '"/>';
            });
            // 兩扇門繞左右門軸往外轉開（遠的先畫；靠鏡頭那扇存進 layers.front 蓋在人前面、拳頭除外）
            var ang = wOpen * 1.15;
            var doors = [{ u: m, s: 1 }, { u: W - m, s: -1 }].map(function (d) {
                var Df = turnFrame(F, d.u, L, d.s > 0 ? ang : -ang);
                var u0 = d.s > 0 ? 0 : -dw, u1 = d.s > 0 ? dw : 0;
                var dSvg = box(room, Df, u0, u1, -0.01, 0.014, y0, y1, door, { round: 0.012 });
                return { svg: dSvg, d: _camDist(room, Df.at((u0 + u1) / 2, 0, (y0 + y1) / 2)) };
            }).sort(function (a, b) { return b.d - a.d; });
            doors.forEach(function (q) { g += q.svg; });
            frontDoor = doors[doors.length - 1].svg;
        } else {
        (function () {
            var v = L + 0.003, y0 = BASE + 0.035, y1 = H - CAP - 0.035, sg = 0.006, m = 0.035;
            var doorFill = door.side;
            [[m, W / 2 - sg], [W / 2 + sg, W - m]].forEach(function (uu) {
                var q = [F.at(uu[0], v, y0), F.at(uu[1], v, y0), F.at(uu[1], v, y1), F.at(uu[0], v, y1)].map(S);
                g += '<path d="' + roundPath(q, pxm * 0.03) + '" fill="' + doorFill + '" stroke="' + wood.edge + '" stroke-width="' + _f(Math.max(1, pxm * 0.007)) + '" stroke-opacity="0.55"/>';
                // 門上一塊再淺一點的鑲板（跟床頭板那塊同一招）
                var p0 = uu[0] + 0.045, p1 = uu[1] - 0.045, py0 = y0 + 0.08, py1 = y1 - 0.09;
                var qi = [F.at(p0, v, py0), F.at(p1, v, py0), F.at(p1, v, py1), F.at(p0, v, py1)].map(S);
                g += '<path d="' + roundPath(qi, pxm * 0.035) + '" fill="' + shade(C.door, 0.16) + '" opacity="0.7"/>';
            });
            var a = S(F.at(W / 2, v, y0)), b = S(F.at(W / 2, v, y1));
            g += '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + wood.edge + '" stroke-width="' + _f(Math.max(1.2, pxm * 0.012)) + '" stroke-linecap="round"/>';
            // 把手：小人手的高度附近（0.50～0.64）
            [W / 2 - 0.045, W / 2 + 0.045].forEach(function (uu) {
                var h0 = S(F.at(uu, v + 0.004, 0.5)), h1 = S(F.at(uu, v + 0.004, 0.64));
                g += '<line x1="' + _f(h0[0]) + '" y1="' + _f(h0[1]) + '" x2="' + _f(h1[0]) + '" y2="' + _f(h1[1]) + '" stroke="' + C.knob + '" stroke-width="' + _f(Math.max(2.2, pxm * 0.022)) + '" stroke-linecap="round"/>';
            });
        })();
        }
        // 頂蓋：比櫃身寬一點、往前凸一點，上緣兩角磨得圓圓的（slab，從牆擠到前面）
        g = g0 + _rfCore.frontPart(room, F, L, body, g); if (!_rfCore.facesCam(room, F, L)) frontDoor = '';
        g += roundCap(room, F, W, L, H, CAP, wood);
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, L, 0), F.at(0, L, 0)].map(S);
        var wst = F.at(W * 0.5, L + 0.34, 0), wSide = place === 'leftWall' || place === 'rightWall';
        return { name: '衣櫃', place: place, size: { w: W, l: L, h: _f(H) }, svg: '<g class="rf-wardrobe" data-furniture="wardrobe">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect(),
            layers: { front: frontDoor },
            spots: { use: { x: wst[0], z: wst[2], view: wSide ? 'side' : 'back', mirror: place === 'rightWall' } } };
    }

    // 📚 書櫃：跟書桌一組＝架在書桌後緣上的開放書架（兩層、沒有門）＋幾本書。
    //   為什麼放桌上：後牆中間是窗、右牆有衣櫃、左牆有床，地上沒有空位再擺一座落地書櫃；架在桌上也跟書桌成套，書桌換擺法它跟著走。
    //   大小：寬＝書桌寬、深 0.17（小房 0.15）、從桌面 0.40 往上 0.40（頂 0.80，牆再矮也不超過牆高＋0.25）。
    //   畫的順序：背板 → 背對鏡頭那片側板 → 下層的書 → 中間層板 → 上層的書 → 頂板 → 朝鏡頭那片側板（擋在書前面）。
    //   opt.books：每層幾本（預設照寬度：下層排六成、上層四成，上層另一頭再躺一疊）；opt.seed 換一組書的顏色高低。
    function bookshelf(room, deskObj, opt) {
        opt = opt || {};
        if (!deskObj || !deskObj._frame) throw new Error('書櫃要給一張書桌（ROOM_FURNITURE.desk 回傳的那個）');
        var F = deskObj._frame, W = deskObj.size.w, Y0 = deskObj.size.h, small = deskObj._small;
        var HD = small ? 0.15 : 0.17, TOP = Math.min(Y0 + 0.40, room.dims.wallH + 0.25);
        var T = 0.018, SIDE = 0.022, BACK = 0.012;
        var C = Object.assign({ wood: '#c98e58', back: '#b47c4b', books: ['#e5485e', '#9cc3e6', '#f2c46d', '#8fbf8a', '#b48ad6', '#fffaf1', '#e98f5b', '#6f8fc8'] }, opt.colors || {});
        var wood = tone(C.wood), back = tone(C.back);
        var pxm = room.personH / 1.7;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var seed = opt.seed || 7;
        function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
        var mid = Y0 + T + (TOP - T - (Y0 + T)) / 2;   // 中間層板的底
        var g = '';
        _rfState._collect = [];
        // 哪片側板朝鏡頭：u=0 那片的外面（-U）朝鏡頭 → 它最後畫
        var c0 = F.at(0, HD / 2, (Y0 + TOP) / 2), cam = room.cam;
        var lowFacesCam = (-F.U[0]) * (cam[0] - c0[0]) + (-F.U[1]) * (cam[2] - c0[2]) > 0;
        function side(atLow) { return atLow ? box(room, F, 0, SIDE, 0, HD, Y0, TOP, wood, { round: 0.008 }) : box(room, F, W - SIDE, W, 0, HD, Y0, TOP, wood, { round: 0.008 }); }
        // 背板（裡面暗一點，看起來是凹進去的）
        g += box(room, F, SIDE * 0.5, W - SIDE * 0.5, 0, BACK, Y0, TOP - T * 0.5, back, { round: 0.006 });
        g += side(!lowFacesCam);
        // 底板
        g += box(room, F, SIDE, W - SIDE, BACK, HD, Y0, Y0 + T, wood, { round: 0.006 });
        var K = { F: F, W: W, SIDE: SIDE, HD: HD, BACK: BACK, C: C, rnd: rnd };
        function row(y, clear, n, fromLow, stack) { g += bookRow(room, K, y, clear, n, fromLow, stack); }
        var inner = W - SIDE * 2, nb = opt.books || [Math.round(inner * 0.62 / 0.034), Math.round(inner * 0.4 / 0.034)];   // 下層排滿六成、上層四成＋一疊躺的
        var bookFromLow = lowFacesCam ? false : true;   // 書靠「背對鏡頭」那片側板排，空位留在朝鏡頭那邊才看得到書
        row(Y0 + T, mid - (Y0 + T), nb[0], bookFromLow, false);
        g += box(room, F, SIDE, W - SIDE, BACK, HD, mid, mid + T, wood, { round: 0.006 });
        row(mid + T, TOP - T - (mid + T), nb[1], !bookFromLow, true);
        // 頂板（往前凸一點點）
        g += box(room, F, -0.005, W + 0.005, 0, HD + 0.01, TOP - T, TOP, wood, { round: 0.01 });
        g += side(lowFacesCam);
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, HD, 0), F.at(0, HD, 0)].map(S);
        // 排序：要比書桌晚畫（桌面不能蓋到書架底），所以深度比書桌小一點點
        return { name: '書櫃', place: deskObj.place, size: { w: W, l: HD, h: _f(TOP - Y0) }, svg: '<g class="rf-bookshelf" data-furniture="bookshelf">' + g + '</g>', footprint: fp, depth: deskObj.depth - 0.0005, boxes: _endCollect() };
    }

    // 🖥️ 桌上電腦組（螢幕＋主機＋鍵盤滑鼠，獨立的擺件）：一定跟著一張書桌（desk() 回傳的那個），擺在桌面上。
    //   主機擺在抽屜那側、寬螢幕擺在放腿那側正對椅子、前面放鍵盤與滑鼠；opt.on 0～1＝開機（螢幕亮遊戲畫面＋桌面藍紫光暈＋主機燈條亮）。
    function deskPC(room, deskObj, opt) {
        opt = opt || {};
        if (!deskObj || !deskObj._frame) throw new Error('電腦組要給一張書桌（ROOM_FURNITURE.desk 回傳的那個）');
        var F = deskObj._frame, W = deskObj.size.w, L = deskObj.size.l, H = deskObj.size.h, small = deskObj._small;
        var C = Object.assign({ body: '#3c3c48', screen: '#2c3138', accent: '#e5485e', glow: '#9ea8ff' }, opt.colors || {});
        var body = tone(C.body, -0.42), pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN);
        var on = Math.max(0, Math.min(1, +opt.on || 0)), t = opt.t || 0;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        _rfState._collect = [];
        var g = '';
        var mu = deskObj._kneeU, mv = 0.11;
        var MW = small ? 0.28 : 0.34, MH = small ? 0.17 : 0.20, my0 = H + 0.055, my1 = my0 + MH;
        var TW = small ? 0.11 : 0.13, TL = small ? 0.23 : 0.27, TH = small ? 0.20 : 0.23;
        var towerHi = mu < W / 2, tu0 = towerHi ? W - TW - 0.03 : 0.03, tu1 = tu0 + TW, tv0 = 0.06, tv1 = tv0 + TL;
        var KW = small ? 0.19 : 0.23, KL = 0.085, kv0 = 0.23, kv1 = kv0 + KL;
        var ku0 = Math.max(0.03, Math.min(W - KW - 0.07, mu - KW / 2)), ku1 = ku0 + KW;
        var mx0 = Math.min(W - 0.06, ku1 + 0.02), mx1 = mx0 + 0.032, mv0 = kv0 + 0.015, mv1 = mv0 + 0.055;

        if (on > 0.01) {
            g += '<defs><radialGradient id="' + id + 'g"><stop offset="0" stop-color="' + C.glow + '" stop-opacity="1"/><stop offset="0.5" stop-color="#8b95ff" stop-opacity="0.45"/><stop offset="1" stop-color="#8b95ff" stop-opacity="0"/></radialGradient></defs>';
            var gDesk = [F.at(mu - MW * 0.55, mv + 0.02, H + 0.002), F.at(mu + MW * 0.55, mv + 0.02, H + 0.002), F.at(mu + MW * 0.65, L - 0.02, H + 0.002), F.at(mu - MW * 0.65, L - 0.02, H + 0.002)].map(S);
            g += '<path d="' + _polyD(gDesk) + '" class="rf-glow" fill="url(#' + id + 'g)" opacity="' + _f(0.45 * on) + '"/>';
        }

        // 三個獨立區塊（主機、螢幕、鍵盤滑鼠）照離鏡頭遠近排，避免任何一面牆出現穿線
        var parts = [];
        // 1) 主機塔
        (function () {
            var s = box(room, F, tu0, tu1, tv0, tv1, H, H + TH, body, { round: 0.016 });
            // 主機前面板細框＋電源燈條（關機淡紅點、開機藍紫燈條）
            var fv = tv1 + 0.002, pQ = [F.at(tu0 + 0.016, fv, H + 0.025), F.at(tu1 - 0.016, fv, H + 0.025), F.at(tu1 - 0.016, fv, H + TH - 0.025), F.at(tu0 + 0.016, fv, H + TH - 0.025)].map(S);
            s += '<path d="' + roundPath(pQ, pxm * 0.008) + '" fill="#2e2f3a" stroke="' + body.edge + '" stroke-width="' + _f(Math.max(0.8, pxm * 0.006)) + '" opacity="0.85"/>';
            var led0 = S(F.at(tu0 + 0.028, fv + 0.001, H + TH - 0.045)), led1 = S(F.at(tu1 - 0.028, fv + 0.001, H + TH - 0.045));
            if (on > 0.01) {
                s += '<line x1="' + _f(led0[0]) + '" y1="' + _f(led0[1]) + '" x2="' + _f(led1[0]) + '" y2="' + _f(led1[1]) + '" stroke="#7de2ff" stroke-width="' + _f(Math.max(2, pxm * 0.016)) + '" stroke-linecap="round" opacity="' + _f(on) + '"/>';
                var stripA = S(F.at(tu0 + 0.024, fv + 0.001, H + 0.04)), stripB = S(F.at(tu0 + 0.024, fv + 0.001, H + TH - 0.07));
                s += '<line x1="' + _f(stripA[0]) + '" y1="' + _f(stripA[1]) + '" x2="' + _f(stripB[0]) + '" y2="' + _f(stripB[1]) + '" stroke="#ff8ab5" stroke-width="' + _f(Math.max(1.6, pxm * 0.012)) + '" stroke-linecap="round" opacity="' + _f(0.85 * on) + '"/>';
            } else {
                s += '<circle cx="' + _f(led0[0]) + '" cy="' + _f(led0[1]) + '" r="' + _f(Math.max(1.3, pxm * 0.01)) + '" fill="' + C.accent + '" opacity="0.65"/>';
            }
            parts.push({ svg: s, d: _camDist(room, F.at((tu0 + tu1) / 2, (tv0 + tv1) / 2, H + TH / 2)) });
        })();
        // 2) 寬螢幕（底座＋脖子＋螢幕外框＋畫面）
        (function () {
            var s = '';
            s += box(room, F, mu - 0.06, mu + 0.06, mv - 0.04, mv + 0.04, H, H + 0.014, body, { round: 0.008 });
            s += box(room, F, mu - 0.018, mu + 0.018, mv - 0.018, mv + 0.012, H + 0.01, my0 + 0.015, body, { round: 0.006 });
            if (on > 0.01) {
                var hc = S(F.at(mu, mv + 0.02, (my0 + my1) / 2));
                s += '<circle cx="' + _f(hc[0]) + '" cy="' + _f(hc[1]) + '" r="' + _f(pxm * 0.22) + '" class="rf-glow" fill="url(#' + id + 'g)" opacity="' + _f(0.48 * on) + '"/>';
            }
            s += box(room, F, mu - MW / 2, mu + MW / 2, mv - 0.015, mv + 0.022, my0, my1, body, { round: 0.015 });
            var sv = mv + 0.023, i0 = mu - MW / 2 + 0.016, i1 = mu + MW / 2 - 0.016, j0 = my0 + 0.016, j1 = my1 - 0.016;
            function sq(a, b) { return S(F.at(i0 + (i1 - i0) * a, sv, j1 - (j1 - j0) * b)); }
            var scr = [sq(0, 0), sq(1, 0), sq(1, 1), sq(0, 1)];
            s += '<path d="' + roundPath(scr, pxm * 0.008) + '" fill="' + (on > 0.01 ? '#2d325c' : C.screen) + '"/>';
            if (on > 0.01) {
                var fl = 0.88 + 0.12 * Math.sin(t * 9.5), bx = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 4.2));
                s += '<g class="rf-game-screen" opacity="' + _f(on * fl) + '">';
                s += '<path d="' + _polyD([sq(0.08, 0.14), sq(0.52, 0.14), sq(0.52, 0.24), sq(0.08, 0.24)]) + '" fill="#7de2ff"/>';
                s += '<path d="' + _polyD([sq(0.62, 0.14), sq(0.92, 0.14), sq(0.92, 0.24), sq(0.62, 0.24)]) + '" fill="#ff8ab5"/>';
                s += '<path d="' + _polyD([sq(bx - 0.1, 0.46), sq(bx + 0.1, 0.46), sq(bx + 0.1, 0.72), sq(bx - 0.1, 0.72)]) + '" fill="#ffe07d"/>';
                s += '<path d="' + _polyD([sq(0.08, 0.80), sq(0.92, 0.80), sq(0.92, 0.90), sq(0.08, 0.90)]) + '" fill="#9c8cff"/>';
                s += '</g>';
            } else {
                s += '<path d="' + _polyD([sq(0.08, 0.12), sq(0.32, 0.12), sq(0.14, 0.65), sq(0.0, 0.65)]) + '" fill="#ffffff" opacity="0.09"/>';
            }
            parts.push({ svg: s, d: _camDist(room, F.at(mu, mv, (my0 + my1) / 2)) });
        })();
        // 3) 鍵盤＋滑鼠
        (function () {
            var s = box(room, F, ku0, ku1, kv0, kv1, H, H + 0.013, body, { round: 0.008 });
            if (on > 0.01) {
                var kLineA = S(F.at(ku0 + 0.012, kv1 + 0.001, H + 0.008)), kLineB = S(F.at(ku1 - 0.012, kv1 + 0.001, H + 0.008));
                s += '<line x1="' + _f(kLineA[0]) + '" y1="' + _f(kLineA[1]) + '" x2="' + _f(kLineB[0]) + '" y2="' + _f(kLineB[1]) + '" stroke="#9c8cff" stroke-width="' + _f(Math.max(1.2, pxm * 0.01)) + '" stroke-linecap="round" opacity="' + _f(0.8 * on) + '"/>';
            }
            s += box(room, F, mx0, mx1, mv0, mv1, H, H + 0.012, body, { round: 0.012 });
            parts.push({ svg: s, d: _camDist(room, F.at((ku0 + ku1) / 2, (kv0 + kv1) / 2, H + 0.01)) });
        })();
        parts.sort(function (a, b) { return b.d - a.d; }).forEach(function (q) { g += q.svg; });
        var fp = [F.at(0.02, 0.04, 0), F.at(W - 0.02, 0.04, 0), F.at(W - 0.02, L - 0.04, 0), F.at(0.02, L - 0.04, 0)].map(S);
        var k = small ? 0.88 : 1, isSide = deskObj.place === 'leftWall' || deskObj.place === 'rightWall';
        var sideSign = deskObj.place === 'backRight' ? -1 : 1, cv = L + 0.03 + 0.16 * k;
        var seatP = F.at(mu, cv - 0.02 * k, 0.25 * k), stP = F.at(mu + sideSign * 0.34 * k, cv + 0.05 * k, 0), fmP = F.at(mu + sideSign * 0.44 * k, cv + 0.18 * k, 0);
        return { name: '電腦組', place: deskObj.place, on: on, size: { w: _f(W - 0.04), l: _f(L - 0.08), h: _f(my1 - H) }, svg: '<g class="rf-deskpc" data-furniture="deskPC">' + g + '</g>', footprint: fp, depth: deskObj.depth - 0.0005, boxes: _endCollect(),
            spots: { sit: { seat: seatP, stand: { x: stP[0], z: stP[2] }, from: { x: fmP[0], z: fmP[2] }, view: isSide ? 'side' : 'back', mirror: deskObj.place === 'rightWall' } } };
    }

    // 📚 大書櫃（可以只放進倉庫、不一定擺出來）：
    //   落地、開放、四層，跟衣櫃同一個身形（同高、同一個圓頂蓋、同一個暗底座）＝放一起是一套。
    //   大小：0.80 寬×0.30 深、高跟衣櫃一樣 1.22（小房 0.62×0.26、1.05；矮牆上限一樣是牆高×2＋0.05）。
    //   place 跟衣櫃同一套（wallFrame）：預設 leftWall＝床尾前面（右牆留給衣櫃）；蝸居小套房太淺會擠到床尾，小房間建議收倉庫。
    //   書靠前面排（櫃子深，靠背板會被上一層層板擋掉）；每層排多滿、哪層有一疊躺的照 opt.rows。
    function bigBookcase(room, opt) {
        opt = opt || {};
        if (!room || typeof room.project !== 'function' || !room.dims) throw new Error('房間要用新版 makeRoom 產生（要有 project／dims）');
        var D = room.dims, small = isSmall(room, opt);
        var W = opt.width || (small ? 0.62 : 0.80), L = opt.depth || (small ? 0.26 : 0.30);
        var H = Math.min(opt.height || (small ? 1.05 : 1.22), D.wallH * 2 + 0.05);
        var wf = wallFrame(room, opt, W, small, 'leftWall'), F = wf.F;
        var C = Object.assign({ wood: '#c98e58', back: '#b47c4b', books: ['#e5485e', '#9cc3e6', '#f2c46d', '#8fbf8a', '#b48ad6', '#fffaf1', '#e98f5b', '#6f8fc8'] }, opt.colors || {});
        var wood = tone(C.wood), back = tone(C.back);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), cam = room.cam;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var seed = opt.seed || 11;
        function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
        var BASE = 0.06, CAP = 0.07, T = 0.022, SIDE = 0.03, BACK = 0.015, TOPIN = H - CAP;
        var g = '';
        _rfState._collect = [];
        var sh = [F.at(-0.03, -0.01, 0), F.at(W + 0.03, -0.01, 0), F.at(W + 0.03, L + 0.07, 0), F.at(-0.03, L + 0.07, 0)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.035) + '"/></filter></defs>';
        g += '<path d="' + roundPath(sh, pxm * 0.05) + '" fill="#2b1a0c" opacity="0.26" filter="url(#' + id + 'b)"/>';
        var c0 = F.at(0, L / 2, H / 2);
        var lowFacesCam = (-F.U[0]) * (cam[0] - c0[0]) + (-F.U[1]) * (cam[2] - c0[2]) > 0;
        function side(atLow) { return atLow ? box(room, F, 0, SIDE, 0, L, BASE, TOPIN + 0.01, wood, { round: 0.01 }) : box(room, F, W - SIDE, W, 0, L, BASE, TOPIN + 0.01, wood, { round: 0.01 }); }
        // 底座（跟衣櫃一樣往內縮、暗一點）→ 背板 → 背對鏡頭那片側板
        g += box(room, F, 0.03, W - 0.03, 0.01, L - 0.03, 0, BASE, tone(shade(C.wood, -0.22)), { round: 0.015 });
        var backP = box(room, F, SIDE * 0.5, W - SIDE * 0.5, 0, BACK, BASE, TOPIN, back, { round: 0.008 }), g0 = g + side(!lowFacesCam); g = '';
        // 一層一層：層板 → 這層的書（下一層的層板會蓋在上一層的書上面，順序要這樣）
        var rows = opt.rows || [[0.65, false], [0.4, true], [0.7, false], [0.35, true]];
        var N = rows.length, step = (TOPIN - BASE) / N, inner = W - SIDE * 2;
        var K = { F: F, W: W, SIDE: SIDE, HD: L, BACK: BACK, C: C, rnd: rnd, front: true };
        var bookFromLow = !lowFacesCam;   // 書靠背對鏡頭那片側板排，空位留在朝鏡頭那頭
        for (var i = 0; i < N; i++) {
            var y = BASE + step * i;
            g += box(room, F, SIDE, W - SIDE, BACK, L, y, y + T, wood, { round: 0.008 });
            var nBooks = Math.max(0, Math.round(inner * rows[i][0] / 0.034) - (i === 2 && opt.taken ? 1 : 0));
            g += bookRow(room, K, y + T, step - T * 2, nBooks, i % 2 ? !bookFromLow : bookFromLow, rows[i][1]);
        }
        g = g0 + _rfCore.frontPart(room, F, L, backP, g) + side(lowFacesCam);
        g += roundCap(room, F, W, L, H, CAP, wood);
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, L, 0), F.at(0, L, 0)].map(S);
        var st = F.at(W * 0.5, L + 0.30, 0), isSide = wf.place === 'leftWall' || wf.place === 'rightWall';
        return { name: '大書櫃', place: wf.place, size: { w: W, l: L, h: _f(H) }, svg: '<g class="rf-bigcase" data-furniture="bigBookcase">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect(),
            spots: { use: { x: st[0], z: st[2], view: isSide ? 'side' : 'back', mirror: wf.place === 'rightWall' } } };
    }

    // 🛋 床頭矮櫃＋檯燈：一定跟著一張床（singleBed 回傳的那個），
    //   擺在床頭旁邊靠房間那一側、背貼床頭那面牆。高度跟床墊面差不多（0.32；床墊 0.36），兩層抽屜。
    //   大小：0.30 寬×0.26 深（小房 0.26×0.24×0.30）；底座、木頭色、圓把手跟衣櫃／書桌一套，桌面同書桌的淺木色。
    //   檯燈：圓底座＋細桿＋上窄下寬的燈罩，燈罩開口暖黃（不做打光）；opt.lamp:false 不放燈。
    //   畫的順序：要比床晚畫（檯燈會蓋到枕頭角），深度設成比床小一點點。
    function nightstand(room, bedObj, opt) {
        opt = opt || {};
        if (!bedObj || !bedObj._frame) throw new Error('床頭矮櫃要給一張床（ROOM_FURNITURE.singleBed 回傳的那個）');
        var F = bedObj._frame, small = opt.size ? opt.size === 'compact' : bedObj._small, BW = bedObj.size.w;
        var NW = small ? 0.26 : 0.30, ND = small ? 0.24 : 0.26, H = small ? 0.30 : 0.32;
        // 放床的哪一邊：靠牆那邊放不下，放靠房間中間那邊（跟書桌抽屜同一個判斷）
        var side = opt.side || ((bedObj.place === 'backRight' || bedObj.place === 'rightWall') ? 'lo' : 'hi');
        var u0 = side === 'hi' ? BW + 0.03 : -0.03 - NW, u1 = u0 + NW;
        var C = Object.assign({ wood: '#c98e58', top: '#d9a26b', knob: '#7a4d2a', shade: '#fdf0d5', glow: '#ffd77a', lampBase: '#e98f5b' }, opt.colors || {});
        var wood = tone(C.wood), topc = tone(C.top);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN);
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var g = '';
        _rfState._collect = [];
        var sh = [F.at(u0 - 0.03, -0.01, 0), F.at(u1 + 0.03, -0.01, 0), F.at(u1 + 0.03, ND + 0.05, 0), F.at(u0 - 0.03, ND + 0.05, 0)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.03) + '"/></filter></defs>';
        g += '<path d="' + roundPath(sh, pxm * 0.04) + '" fill="#2b1a0c" opacity="0.24" filter="url(#' + id + 'b)"/>';
        var BASE = 0.04, TOPT = 0.025;
        g += box(room, F, u0 + 0.02, u1 - 0.02, 0.01, ND - 0.02, 0, BASE, tone(shade(C.wood, -0.22)), { round: 0.012 });
        g += box(room, F, u0, u1, 0, ND, BASE, H - TOPT + 0.005, wood, { round: 0.02 });
        // 兩層抽屜：中間一條縫、各一顆圓把手（跟書桌抽屜同一招）
        (function () {
            var v = ND + 0.002, y0 = BASE + 0.02, y1 = H - TOPT - 0.015, ym = (y0 + y1) / 2, uc = (u0 + u1) / 2;
            [[y0, ym - 0.006], [ym + 0.006, y1]].forEach(function (yy) {
                var q = [F.at(u0 + 0.025, v, yy[0]), F.at(u1 - 0.025, v, yy[0]), F.at(u1 - 0.025, v, yy[1]), F.at(u0 + 0.025, v, yy[1])].map(S);
                g += '<path d="' + roundPath(q, pxm * 0.018) + '" fill="' + topc.side + '" stroke="' + wood.edge + '" stroke-width="' + _f(Math.max(1, pxm * 0.007)) + '" stroke-opacity="0.55"/>';
                var k = S(F.at(uc, v + 0.003, (yy[0] + yy[1]) / 2));
                g += '<circle cx="' + _f(k[0]) + '" cy="' + _f(k[1]) + '" r="' + _f(Math.max(1.8, pxm * 0.014)) + '" fill="' + C.knob + '"/>';
            });
        })();
        // 檯面（淺木色、往外凸一點點）
        g += box(room, F, u0 - 0.008, u1 + 0.008, 0, ND + 0.01, H - TOPT, H, topc, { round: 0.015 });
        // 檯燈：放在檯面中間偏後（opt.on 0～1＝開夜燈，床上滑手機時自動點亮暖黃微光；平時不傳維持原樣）
        if (opt.lamp !== false) {
            var lu = (u0 + u1) / 2, lv = ND * 0.45, k2 = small ? 0.9 : 1, on = Math.max(0, Math.min(1, +opt.on || 0));
            var baseC = tone(C.lampBase), shadeC = on > 0.01 ? { top: '#fff6d8', side: '#fff0c6', front: '#ffe9b4', edge: shade('#e9c47a', -0.15) } : { top: C.shade, side: C.shade, front: C.shade, edge: shade(C.shade, -0.45) };
            if (on > 0.01) {
                g += '<defs><radialGradient id="' + id + 'g"><stop offset="0" stop-color="#ffe2a0" stop-opacity="1"/><stop offset="0.48" stop-color="#ffe2a0" stop-opacity="0.45"/><stop offset="1" stop-color="#ffe2a0" stop-opacity="0"/></radialGradient></defs>';
                var tc = S(F.at(lu, lv, H + 0.005)), tr = pxm * 0.19 * k2;
                g += '<ellipse cx="' + _f(tc[0]) + '" cy="' + _f(tc[1]) + '" rx="' + _f(tr) + '" ry="' + _f(tr * 0.62) + '" class="rf-glow" fill="url(#' + id + 'g)" opacity="' + _f(0.48 * on) + '"/>';
                var hc = S(F.at(lu, lv, H + 0.19 * k2)), hr = pxm * 0.29 * k2;
                g += '<circle cx="' + _f(hc[0]) + '" cy="' + _f(hc[1]) + '" r="' + _f(hr) + '" class="rf-glow" fill="url(#' + id + 'g)" opacity="' + _f(0.78 * on) + '"/>';
            }
            g += cyl(room, F, lu, lv, 0.05 * k2, 0.04 * k2, H, H + 0.03 * k2, baseC);
            g += box(room, F, lu - 0.008, lu + 0.008, lv - 0.008, lv + 0.008, H + 0.025 * k2, H + 0.16 * k2, tone('#d8c3a0', -0.45), { round: 0.004 });
            g += cyl(room, F, lu, lv, 0.085 * k2, 0.055 * k2, H + 0.13 * k2, H + 0.24 * k2, shadeC, { top: on > 0.01 ? '#fffbe8' : C.glow });
        }
        var fp = [F.at(u0, 0, 0), F.at(u1, 0, 0), F.at(u1, ND, 0), F.at(u0, ND, 0)].map(S);
        return { name: '床頭矮櫃', place: bedObj.place, size: { w: NW, l: ND, h: H }, svg: '<g class="rf-nightstand" data-furniture="nightstand">' + g + '</g>', footprint: fp, depth: bedObj.depth - 0.0005, boxes: _endCollect() };
    }
    // 大書櫃這一刻書有沒有被抽走：bookHeld 期間少一本 → 直接丟 bigBookcase(room, actionBookcase(id,t))
    function actionBookcase(id, t) {
        var A = ACTIONS[id]; if (!A || !A.bookHeld) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { taken: u >= A.bookHeld[0] && u <= A.bookHeld[1] };
    }
    // 書桌這一刻電競螢幕亮多少 → 直接丟 desk(room, { gaming: actionGame(id,t) })
    function actionGame(id, t) {
        var A = ACTIONS[id]; if (!A || !A.game) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { on: _sampleOnce(A.game, u, function (k) { return k.v; }), t: t };
    }
    // 衣櫃這一刻門開多少 → 直接丟 wardrobe(room, actionWardrobe(id,t))
    function actionWardrobe(id, t) {
        var A = ACTIONS[id]; if (!A || !A.door) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { open: _sampleOnce(A.door, u, function (k) { return k.v; }) };
    }
    // 換衣服這一刻穿哪套：'home'＝綠色居家帽T＋短褲；null＝角色原本外出服（轉圈到一半 u=0.50 瞬間切換）
    function actionOutfit(id, t, dir) {
        var A = ACTIONS[id]; if (!A) return null;
        var u = Math.max(0, Math.min(1, t / A.len));
        return dir === 'out' ? (u < 0.50 ? 'home' : null) : (u >= 0.50 ? 'home' : null);
    }
    // 暫時換掉衣櫥小人的衣服（不動鞋子，讓 withShoes 獨立運作），畫完 fn() 立刻換回
    function withOutfit(c, outfit, fn) {
        var O = c && c.M && c.M.OUTFIT; if (!O || !outfit) return fn();
        var keep = { top: O.top, outer: O.outer, bottom: O.bottom, acc: O.acc, colors: O.colors ? Object.assign({}, O.colors) : null, shoes: O.shoes, emblem: O.emblem, print: O.print }, U = c.M.ui, dress = U ? U.dress : null;
        // 'bare'＝光身體（洗澡）：衣櫥身體面板的「穿衣服」關掉，衣服、鞋、帽子都不畫（跟衣櫥 LoRA 裸體三視圖同一個開關）
        if (outfit === 'bare' || outfit.kind === 'bare') { if (U) U.dress = false; }
        // 'practice'＝練習服：衣櫥圓領 T（素面）＋長褲＋奶油球鞋；顏色 top／bottom 可帶，預設黑 T、灰褲
        if (outfit === 'practice' || outfit.kind === 'practice') {
            O.top = 'tee-round'; O.outer = 'none'; O.bottom = outfit.bottom || 'long'; O.shoes = 'sneaker'; O.emblem = 'none'; O.print = undefined;
            O.colors = Object.assign({}, O.colors || {}, { top: outfit.top || '#2f3035', bottom: outfit.pants || '#8a8f96' }); delete O.colors.outer; delete O.colors.shoes;
        }
        if (outfit === 'pajamas') {
            O.top = 'tee-round'; O.outer = 'none'; O.bottom = 'long'; O.shoes = 'slide'; O.emblem = 'none'; O.print = undefined;
            O.colors = Object.assign({}, O.colors, { top: '#c3b7ea', bottom: '#8275af', shoes: '#eee4ff' });
        }
        if (outfit === 'home') {
            O.top = 'hoodie'; O.outer = 'none'; O.bottom = 'shorts';
            O.colors = Object.assign({}, O.colors || {}, { top: '#b8d4a7', bottom: '#7b8794' });
        }
        // 'bath' 或 {kind:'bath', robe, hat}（浴室掛勾用）：衣櫥上衣 bathrobe＋頭上裝飾 showercap（身體面板照 OUTFIT.acc 畫帽子、收頭髮）。
        //   褲子換 shorts（浴袍及膝，原本的長褲會從下襬露出來）；robe／hat＝改色，沒給就用衣櫥預設色（原本衣服的 top 色要拿掉，不然浴袍會染成外套的顏色）。
        if (outfit === 'bath' || outfit.kind === 'bath') {
            O.top = 'bathrobe'; O.outer = 'none'; O.bottom = 'shorts'; O.acc = ['showercap'];
            O.colors = Object.assign({}, O.colors || {}); delete O.colors.top; delete O.colors.bottom; delete O.colors.hat;
            if (outfit.robe) O.colors.top = outfit.robe;
            if (outfit.hat) O.colors.hat = outfit.hat;
        }
        try { return fn(); } finally { O.top = keep.top; O.outer = keep.outer; O.bottom = keep.bottom; O.acc = keep.acc; O.colors = keep.colors; O.shoes = keep.shoes; O.emblem = keep.emblem; O.print = keep.print; if (U) U.dress = dress; }
    }
        // 📖 抽書來看：站大書櫃前 → 伸手抽一本書（架上少一本）→ 攤開捧在胸前看、翻兩頁、偶爾微笑 → 合起來插回書櫃。
        ACTIONS.alarmOff = { name: '起身關鬧鐘', len: 3.2, view: 'front', keys: [
            { t: 0 }, { t: .24, head: { rot: -6, dy: 4 } },
            { t: .46, head: { rot: 5 }, body: { dy: -6 }, fists: [{}, { dx: 13, dy: -15 }] },
            { t: .62, head: { rot: 8 }, fists: [{}, { dx: 30, dy: -8 }] },
            { t: .7, head: { rot: 9 }, fists: [{}, { dx: 30, dy: -4 }] },
            { t: 1, head: { rot: -2 } }
        ] };
        ACTIONS.foldQuilt = { name: '摺被子', len: 4.2, view: 'side', backBoth: true, keys: [
            { t: 0 },
            { t: .24, body: { rot: -12, dy: 9 }, head: { rot: -10 }, fists: [{ dx: -91, dy: -40 }, { dx: -116, dy: -39 }] },
            { t: .46, body: { rot: -6 }, head: { rot: -4 }, fists: [{ dx: -78, dy: -69 }, { dx: -105, dy: -68 }] },
            { t: .66, body: { rot: -14, dy: 9 }, head: { rot: -12 }, fists: [{ dx: -98, dy: -41 }, { dx: -123, dy: -42 }] },
            { t: .83, body: { rot: -9, dy: 6 }, head: { rot: -6 }, fists: [{ dx: -81, dy: -41 }, { dx: -109, dy: -41 }] },
            { t: 1, expr: 'happy' }
        ], keysBack: [
            { t: 0 }, { t: .24, body: { dy: 10 }, fists: [{ dx: -16, dy: -46 }, { dx: 16, dy: -46 }] },
            { t: .46, body: { dy: -2 }, fists: [{ dx: -58, dy: -64 }, { dx: 18, dy: -70 }] },
            { t: .66, body: { dy: 11 }, fists: [{ dx: -20, dy: -46 }, { dx: 20, dy: -46 }] },
            { t: .83, body: { dy: 6 }, fists: [{dy:-42}, {dy:-42}] }, { t: 1 }
        ] };
        ACTIONS.readBook = { name: '抽書來看', len: 9.0, view: 'side', keys: [
            { t: 0 },
            { t: .09, head: { rot: -3 }, fists: [{ dx: -84, dy: -56, rot: -16 }, {}] },                                        // 伸手摸第三層書
            { t: .15, body: { rot: 2 }, head: { rot: -4 }, fists: [{ dx: -66, dy: -44, rot: -10 }, {}] },                     // 抽出來
            { t: .23, body: { rot: -2 }, head: { rot: -9, dy: 2 }, fists: [{ dx: -44, dy: -12, rot: 8 }, { dx: -82, dy: -22, rot: -10 }], expr: 'calm' },   // 雙手捧書（遠手托前面、近手托近側）
            { t: .42, body: { rot: -2, dy: 1 }, head: { rot: -10, dy: 2 }, fists: [{ dx: -44, dy: -12, rot: 8 }, { dx: -82, dy: -22, rot: -10 }], expr: 'calm' },
            { t: .50, body: { rot: -1 }, head: { rot: -8, dy: 1 }, fists: [{ dx: -48, dy: -15, rot: 4 }, { dx: -82, dy: -22, rot: -10 }], expr: 'happy' },  // 翻頁看到有趣處
            { t: .62, body: { rot: -2, dy: 1 }, head: { rot: -10, dy: 2 }, fists: [{ dx: -44, dy: -12, rot: 8 }, { dx: -82, dy: -22, rot: -10 }], expr: 'calm' },
            { t: .72, body: { rot: -1 }, head: { rot: -8, dy: 1 }, fists: [{ dx: -48, dy: -15, rot: 4 }, { dx: -82, dy: -22, rot: -10 }], expr: 'happy' },
            { t: .80, head: { rot: -4 }, fists: [{ dx: -68, dy: -44, rot: -10 }, {}] },                                       // 合起書準備放回
            { t: .87, head: { rot: -3 }, fists: [{ dx: -84, dy: -56, rot: -16 }, {}] },                                       // 插回書櫃
            { t: .94, head: { rot: 2 }, expr: 'happy' },
            { t: 1 } ],
          keysBack: [
            { t: 0 },
            { t: .1, body: { rot: 3 }, head: { rot: 4 }, fists: [{ dx: 42, dy: -96, rot: 12 }, {}] },
            { t: .22, body: { dy: 1 }, head: { dy: 3 }, fists: [{ dx: 24, dy: -32 }, { dx: -24, dy: -32 }] },
            { t: .78, body: { dy: 1 }, head: { dy: 3 }, fists: [{ dx: 24, dy: -32 }, { dx: -24, dy: -32 }] },
            { t: .87, body: { rot: 3 }, head: { rot: 4 }, fists: [{ dx: 42, dy: -96, rot: 12 }, {}] },
            { t: 1 } ],
          foreBack: [.08, .92],
          bookHeld: [.13, .87],
          bookOpen: [.21, .79],
          pageFlip: [[.45, .51], [.67, .73]] };
        // 🎮 坐電競椅打電動：走到電競椅旁 → 跳上去坐 → 螢幕亮起藍紫光 → 雙手握著手把交錯猛按、身體微前傾、表情在 grit／hype／annoyed／beam 切換 → 關機起身。
        ACTIONS.playGame = { name: '打電動', len: 10.0, view: 'side', keys: [
            { t: 0 },
            { t: .22 },
            { t: .28, body: { rot: -4, dy: 1 }, head: { rot: -4 }, fists: [{ dx: -44, dy: -22, rot: -10 }, { dx: -74, dy: -26, rot: -10 }], expr: 'grit' },
            { t: .36, body: { rot: -6, dy: 2 }, head: { rot: -6 }, fists: [{ dx: -46, dy: -28, rot: -14 }, { dx: -72, dy: -20, rot: -6 }], expr: 'grit' },
            { t: .44, body: { rot: -5, dy: 1 }, head: { rot: -2 }, fists: [{ dx: -42, dy: -18, rot: -6 }, { dx: -76, dy: -30, rot: -14 }], expr: 'hype' },
            { t: .52, body: { rot: -7, dy: 2 }, head: { rot: -7 }, fists: [{ dx: -48, dy: -28, rot: -14 }, { dx: -72, dy: -20, rot: -6 }], expr: 'hype' },
            { t: .60, body: { rot: 2, dy: 1 }, head: { rot: 6 }, fists: [{ dx: -40, dy: -16, rot: 4 }, { dx: -70, dy: -24, rot: 0 }], expr: 'annoyed' },
            { t: .68, body: { rot: -6, dy: 2 }, head: { rot: -5 }, fists: [{ dx: -46, dy: -28, rot: -14 }, { dx: -74, dy: -22, rot: -8 }], expr: 'grit' },
            { t: .76, body: { rot: -2, dy: -1 }, head: { rot: 5 }, fists: [{ dx: -44, dy: -32, rot: -16 }, { dx: -74, dy: -34, rot: -16 }], expr: 'beam' },
            { t: .82, expr: 'happy' },
            { t: .88 },
            { t: 1 } ],
          keysBack: [
            { t: 0 },
            { t: .22 },
            { t: .28, body: { rot: -2, dy: 1 }, head: { rot: -4 }, fists: [{ dx: -16, dy: -36 }, { dx: 16, dy: -36 }] },
            { t: .38, body: { rot: 3, dy: 2 }, head: { rot: 5 }, fists: [{ dx: -14, dy: -42 }, { dx: 18, dy: -32 }] },
            { t: .48, body: { rot: -3, dy: 1 }, head: { rot: -6 }, fists: [{ dx: -18, dy: -32 }, { dx: 14, dy: -44 }] },
            { t: .60, body: { rot: 4, dy: 2 }, head: { rot: 7 }, fists: [{ dx: -12, dy: -40 }, { dx: 16, dy: -34 }] },
            { t: .72, body: { rot: -2, dy: 0 }, head: { rot: -4, dy: -2 }, fists: [{ dx: -16, dy: -44 }, { dx: 16, dy: -44 }] },
            { t: .82 },
            { t: 1 } ],
          backBoth: true, foreBoth: [.24, .82],
          sit: [{ t: 0, v: 0 }, { t: .12, v: 0 }, { t: .20, v: 1 }, { t: .88, v: 1 }, { t: .96, v: 0 }, { t: 1, v: 0 }],
          land: [.20, .25],
          move: [{ t: 0, v: 0 }, { t: .10, v: 1 }, { t: .96, v: 1 }, { t: 1, v: 0 }],
          game: [{ t: 0, v: 0 }, { t: .24, v: 0 }, { t: .28, v: 1 }, { t: .82, v: 1 }, { t: .86, v: 0 }, { t: 1, v: 0 }],
          gamepadHeld: [.26, .82] };
        // 👕 衣櫃換衣服：站衣櫃前 → 伸手拉開兩扇門（露出裡面彩色掛衣）→ 轉一圈冒金星光瞬間換穿居家服（再按一次換回外出服）→ 關門 → 開心擺姿勢。
        ACTIONS.changeClothes = { name: '換衣服', len: 5.0, view: 'side', keys: [
            { t: 0 },
            { t: .10, head: { rot: -2 }, fists: [{ dx: -76, dy: -26, rot: -15 }, {}] },                       // 伸手握門把
            { t: .24, body: { rot: 3 }, head: { rot: -2 }, fists: [{ dx: -20, dy: -24, rot: -6 }, {}] },      // 拉開兩扇門
            { t: .34, body: { dy: 2 }, fists: [{ dx: -12, dy: -10 }, { dx: 12, dy: -10 }] },                  // 準備轉圈
            { t: .44, body: { dy: -8 }, head: { rot: 4 }, fists: [{ dx: -24, dy: -26 }, { dx: 24, dy: -26 }], expr: 'happy' },
            { t: .54, body: { dy: -10 }, head: { rot: -4 }, fists: [{ dx: -28, dy: -32 }, { dx: 28, dy: -32 }], expr: 'beam' },   // 轉圈換裝瞬間！
            { t: .64, body: { dy: 0 }, expr: 'beam' },
            { t: .72, head: { rot: -2 }, fists: [{ dx: -24, dy: -24, rot: -6 }, {}] },                        // 伸手關門
            { t: .82, head: { rot: -2 }, fists: [{ dx: -76, dy: -26, rot: -15 }, {}] },
            { t: .90, body: { dy: -2 }, head: { rot: 6 }, fists: [{ dx: -16, dy: -14 }, { dx: 16, dy: -14 }], expr: 'beam' },     // 得意展示新衣服
            { t: 1, expr: 'happy' } ],
          keysBack: [
            { t: 0 },
            { t: .12, body: { rot: 2 }, fists: [{ dx: 36, dy: -84 }, {}] },
            { t: .24, body: { rot: 4 }, fists: [{ dx: 64, dy: -66 }, {}] },
            { t: .48, body: { dy: -10 }, fists: [{ dx: -26, dy: -32 }, { dx: 26, dy: -32 }], expr: 'beam' },
            { t: .72, body: { rot: 4 }, fists: [{ dx: 64, dy: -66 }, {}] },
            { t: .82, body: { rot: 2 }, fists: [{ dx: 36, dy: -84 }, {}] },
            { t: .92, body: { dy: -2 }, expr: 'beam' },
            { t: 1 } ],
          door: [{ t: 0, v: 0 }, { t: .12, v: 0 }, { t: .26, v: 1 }, { t: .70, v: 1 }, { t: .82, v: 0 }, { t: 1, v: 0 }],
          sparkle: [.40, .64] };
        // ✍️ 坐書桌寫手帳：走到書桌椅旁 → 跳上去坐 → 桌上攤開奶油白手帳本 → 低頭握筆沙沙寫字（stir 手腕小圈）、中途停下來想一下再笑著寫完 → 起身。
        ACTIONS.writeDesk = { name: '寫手帳', len: 9.0, view: 'side', keys: [
            { t: 0 },
            { t: .22 },
            { t: .28, body: { rot: -4, dy: 2 }, head: { rot: -10, dy: 2 }, fists: [{ dx: -64, dy: -22, rot: -12 }, { dx: -44, dy: -16 }], expr: 'calm' },
            { t: .48, body: { rot: -5, dy: 2 }, head: { rot: -11, dy: 3 }, fists: [{ dx: -68, dy: -22, rot: -12 }, { dx: -44, dy: -16 }], expr: 'calm' },
            { t: .56, body: { rot: -2, dy: 1 }, head: { rot: -3, dy: 0 }, fists: [{ dx: -56, dy: -32, rot: -22 }, { dx: -44, dy: -16 }], expr: 'calm' },    // 抬頭想一下
            { t: .64, body: { rot: -5, dy: 2 }, head: { rot: -10, dy: 2 }, fists: [{ dx: -66, dy: -22, rot: -12 }, { dx: -44, dy: -16 }], expr: 'happy' },  // 想到了繼續寫
            { t: .78, body: { rot: -4, dy: 2 }, head: { rot: -9, dy: 2 }, fists: [{ dx: -64, dy: -22, rot: -12 }, { dx: -44, dy: -16 }], expr: 'happy' },
            { t: .84, expr: 'happy' },
            { t: .88 },
            { t: 1 } ],
          keysBack: [
            { t: 0 },
            { t: .22 },
            { t: .28, body: { rot: -2, dy: 2 }, head: { rot: -3, dy: 3 }, fists: [{ dx: -14, dy: -36 }, { dx: 18, dy: -38 }] },
            { t: .52, body: { rot: 2, dy: 2 }, head: { rot: 3, dy: 3 }, fists: [{ dx: -14, dy: -36 }, { dx: 24, dy: -36 }] },
            { t: .60, body: { dy: 0 }, head: { rot: 4, dy: -1 }, fists: [{ dx: -14, dy: -36 }, { dx: 18, dy: -46 }] },
            { t: .78, body: { rot: -1, dy: 2 }, head: { rot: -2, dy: 3 }, fists: [{ dx: -14, dy: -36 }, { dx: 22, dy: -38 }] },
            { t: .86 },
            { t: 1 } ],
          backBoth: true, foreBoth: [.24, .82],
          sit: [{ t: 0, v: 0 }, { t: .12, v: 0 }, { t: .20, v: 1 }, { t: .88, v: 1 }, { t: .96, v: 0 }, { t: 1, v: 0 }],
          land: [.20, .25],
          move: [{ t: 0, v: 0 }, { t: .10, v: 1 }, { t: .96, v: 1 }, { t: 1, v: 0 }],
          stir: { u0: .28, u1: .78, turns: 6, rx: 10, ry: 4 },
          penHeld: [.26, .82] };
        // 📱 坐書桌滑手機：走到書桌椅旁 → 跳上去坐 → 掏出手機微靠椅背悠閒滑（toMouth 舉在臉前、tap 拇指點點點、看到好笑的會笑）→ 收起手機起身。
        ACTIONS.phoneDesk = { name: '滑手機', len: 9.0, view: 'side', keys: [
            { t: 0 },
            { t: .22 },
            { t: .28, body: { rot: 2, dy: 1 }, head: { rot: -8, dy: 2 }, fists: [{}, { dx: -30, dy: -16 }], expr: 'calm' },
            { t: .42, body: { rot: 1, dy: 1 }, head: { rot: -6, dy: 1 }, fists: [{}, { dx: -32, dy: -18 }], expr: 'happy' },
            { t: .54, body: { rot: 3, dy: 0 }, head: { rot: -4, dy: 0 }, fists: [{}, { dx: -28, dy: -16 }], expr: 'beam' },
            { t: .66, body: { rot: 2, dy: 1 }, head: { rot: -7, dy: 2 }, fists: [{}, { dx: -30, dy: -16 }], expr: 'happy' },
            { t: .78, body: { rot: 2, dy: 1 }, head: { rot: -8, dy: 2 }, fists: [{}, { dx: -30, dy: -16 }], expr: 'calm' },
            { t: .84, expr: 'happy' },
            { t: .88 },
            { t: 1 } ],
          keysBack: [
            { t: 0 },
            { t: .22 },
            { t: .28, body: { rot: -1, dy: 1 }, head: { rot: -3, dy: 3 }, fists: [{ dx: -12, dy: -36 }, { dx: 14, dy: -36 }] },
            { t: .46, body: { rot: 2, dy: 1 }, head: { rot: 3, dy: 2 }, fists: [{ dx: -10, dy: -38 }, { dx: 16, dy: -36 }] },
            { t: .62, body: { rot: -2, dy: 0 }, head: { rot: -4, dy: 1 }, fists: [{ dx: -14, dy: -38 }, { dx: 12, dy: -38 }] },
            { t: .78, body: { rot: -1, dy: 1 }, head: { rot: -3, dy: 3 }, fists: [{ dx: -12, dy: -36 }, { dx: 14, dy: -36 }] },
            { t: .86 },
            { t: 1 } ],
          backBoth: true, foreBoth: [.24, .82],
          sit: [{ t: 0, v: 0 }, { t: .12, v: 0 }, { t: .20, v: 1 }, { t: .88, v: 1 }, { t: .96, v: 0 }, { t: 1, v: 0 }],
          land: [.20, .25],
          move: [{ t: 0, v: 0 }, { t: .10, v: 1 }, { t: .96, v: 1 }, { t: 1, v: 0 }],
          toMouth: [{ t: 0, v: 0 }, { t: .23, v: 0 }, { t: .28, v: 1 }, { t: .78, v: 1 }, { t: .84, v: 0 }, { t: 1, v: 0 }],
          mouthOff: [-34, 34],
          phone: [.25, .82],
          tap: { u0: .30, u1: .76, hz: 2.2, amp: 1.8 } };
        // 🛌📱 床上滑手機：蓋著被子靠枕頭滑手機，眼睛張開微微點頭笑、床頭夜燈同步亮起暖黃微光，被子上面畫雙手舉著粉紅發光手機（personBedPhoneOver）。
        ACTIONS.bedPhone = { name: '床上滑手機', len: 8.0, view: 'front', keys: [
            { t: 0, body: { rot: -1, dy: 0 }, head: { rot: -3, dy: 0 }, expr: 'calm' },
            { t: .22, body: { rot: 0, dy: -1.5 }, head: { rot: 2, dy: -1 }, expr: 'happy' },
            { t: .42, body: { rot: 1.5, dy: -2.5 }, head: { rot: 5, dy: -2 }, expr: 'beam' },
            { t: .56, body: { rot: -1, dy: -1 }, head: { rot: -4, dy: -1 }, expr: 'happy' },
            { t: .74, body: { rot: 1, dy: -2 }, head: { rot: 3, dy: -1.5 }, expr: 'beam' },
            { t: .88, body: { rot: 0, dy: -0.5 }, head: { rot: -1, dy: 0 }, expr: 'happy' },
            { t: 1, body: { rot: -1, dy: 0 }, head: { rot: -3, dy: 0 }, expr: 'calm' } ] };

    // 從衣櫥小人 SVG 裡原封不動抽出單隻原裝拳頭（fist-left / fist-right）的內部形狀並歸零中心，不另外手畫
    function _extractFist(svg, name) {
        if (!svg) return null;
        var tag = '<g data-mochi="' + name + '"', st = svg.indexOf(tag);
        if (st < 0) return null;
        var gt = svg.indexOf('>', st);
        if (gt < 0) return null;
        var depth = 1, i = gt + 1, inner = '';
        while (depth > 0 && i < svg.length) {
            var nO = svg.indexOf('<g', i), nC = svg.indexOf('</g>', i);
            if (nC < 0) break;
            if (nO >= 0 && nO < nC) { depth++; i = nO + 2; }
            else { depth--; if (depth === 0) { inner = svg.slice(gt + 1, nC); break; } i = nC + 4; }
        }
        if (!inner) return null;
        var xs = [], ys = [];
        inner.replace(/\bcx="([-\d.]+)"/g, function (_, v) { xs.push(+v); });
        inner.replace(/\bcy="([-\d.]+)"/g, function (_, v) { ys.push(+v); });
        inner.replace(/\bd="([^"]+)"/g, function (_, d) {
            var nums = d.match(/-?\d+(?:\.\d+)?/g);
            if (nums) for (var k = 0; k + 1 < nums.length; k += 2) { xs.push(+nums[k]); ys.push(+nums[k + 1]); }
        });
        var cx = xs.length ? (Math.min.apply(0, xs) + Math.max.apply(0, xs)) / 2 : 0;
        var cy = ys.length ? (Math.min.apply(0, ys) + Math.max.apply(0, ys)) / 2 : 0;
        return { svg: inner, cx: cx, cy: cy };
    }

    // 📱 床上滑手機的被子前景層：畫在被子上面（直接沿用小人原裝雙手捧著粉紅手機＋淡藍螢幕微光＋右手輕滑），隨床的擺法角度與房間縮放對齊
    function personBedPhoneOver(room, bedObj, t, opt) {
        opt = opt || {};
        if (!bedObj || !bedObj._frame || !bedObj.spots || !bedObj.spots.lie) return { svg: '', x: 0, z: 0 };
        var F = bedObj._frame, W = bedObj.size.w, TH = 0.05, MT = 0.36;
        var spot = bedObj.spots.lie;
        var hp = room.project(spot.head[0], spot.head[1], spot.head[2]);
        var fp = room.project(spot.feet[0], spot.feet[1], spot.feet[2]);
        var ang = Math.atan2(fp[1] - hp[1], fp[0] - hp[0]) * 180 / Math.PI - 90;
        var p3 = F.at(bedObj._lieU ? bedObj._lieU[opt.slot || 0] : W / 2, TH + 0.50, MT + 0.14);   // 雙人床：手跟著他躺的那一格，不是床的正中間
        var pt = room.project(p3[0], p3[1], p3[2]);
        var sc = (room.personH / 1.7) / 145;
        var skin = opt.skin || '#fce6d4', skinStroke = '#9a6f5a';
        var bob = Math.sin(t * 2.4) * 1.4, tap = Math.sin(t * 14) * 1.6, pulse = 0.28 + 0.08 * Math.sin(t * 3.2);
        var id = 'rfbp' + (++_rfState.UIDN);
        var g = '<g class="rf-bed-phone" transform="translate(' + _f(pt[0]) + ' ' + _f(pt[1] + bob * sc) + ') rotate(' + _f(ang) + ') scale(' + _f(sc) + ')">';
        g += '<defs>' +
            '<linearGradient id="' + id + 'beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#c8ecff" stop-opacity="0.72"/><stop offset="0.52" stop-color="#bfe6ff" stop-opacity="0.34"/><stop offset="1" stop-color="#bfe6ff" stop-opacity="0"/></linearGradient>' +
            '<radialGradient id="' + id + 'face"><stop offset="0" stop-color="#d8f2ff" stop-opacity="0.58"/><stop offset="0.58" stop-color="#bfe6ff" stop-opacity="0.22"/><stop offset="1" stop-color="#bfe6ff" stop-opacity="0"/></radialGradient>' +
            '</defs>';
        // 螢幕朝小人臉那面：從手機上緣往上往臉上灑出一道柔和冷藍螢幕光＋臉頰映光
        g += '<path d="M -11 -16 L -34 -64 Q 0 -76 34 -64 L 11 -16 Z" fill="url(#' + id + 'beam)" opacity="' + _f(0.75 + pulse * 0.6) + '"/>';
        g += '<ellipse cx="0" cy="-42" rx="34" ry="24" fill="url(#' + id + 'face)" opacity="' + _f(0.75 + pulse * 0.5) + '"/>';
        // 粉紅圓角手機「背面」朝鏡頭（鏡頭模組＋小鏡頭＋閃光燈＋上緣微露螢幕冷藍反光）
        g += '<g transform="rotate(-4)">';
        g += '<rect x="-11" y="-17" width="22" height="32" rx="5.2" fill="#f2a7b8" stroke="#a8606f" stroke-width="2.1"/>';
        // 手機上緣露出的一條淡淡螢幕冷藍反光邊
        g += '<path d="M -7 -16.6 L 7 -16.6" stroke="#dff5ff" stroke-width="2.2" stroke-linecap="round" opacity="0.9"/>';
        // 背蓋微高光
        g += '<rect x="-8.5" y="-14" width="17" height="26" rx="3.5" fill="#f7bac8" opacity="0.45"/>';
        // 左上角圓角方形鏡頭模組（雙鏡頭＋小閃光燈）
        g += '<rect x="-8.2" y="-13.6" width="9.2" height="10.4" rx="2.6" fill="#df899d" stroke="#a8606f" stroke-width="1.1"/>';
        g += '<circle cx="-5.6" cy="-10.8" r="1.8" fill="#4f323c"/><circle cx="-6.1" cy="-11.3" r="0.55" fill="#ffffff" opacity="0.85"/>';
        g += '<circle cx="-5.6" cy="-6.0" r="1.8" fill="#4f323c"/><circle cx="-6.1" cy="-6.5" r="0.55" fill="#ffffff" opacity="0.85"/>';
        g += '<circle cx="-1.5" cy="-8.4" r="1.05" fill="#fff5d6"/>';
        // 背蓋中間一顆小小奶油白圓點標誌
        g += '<circle cx="0" cy="2.5" r="2.2" fill="#fff3f6" opacity="0.72"/>';
        g += '</g>';
        // 兩隻探出被窩捧手機兩側的小手：直接用衣櫥小人原裝的 fist-left / fist-right，歸零中心後照小人同比例縮放
        var fL = _extractFist(opt.inner, 'fist-left'), fR = _extractFist(opt.inner, 'fist-right');
        if (fL && fR && opt.box) {
            var H = 1.7 * 135 / 200, h3 = spot.head, pa = room.project(h3[0], 0, h3[2]), pt2 = room.project(h3[0], H, h3[2]);
            var k = (pa[1] - pt2[1]) / (opt.box.h - 16), fs = k / sc;
            g += '<g transform="translate(-14.5 5) rotate(-12) scale(' + _f(fs) + ') translate(' + _f(-fL.cx) + ' ' + _f(-fL.cy) + ')">' + fL.svg + '</g>';
            g += '<g transform="translate(14.5 ' + _f(4 + tap * 0.45) + ') rotate(12) scale(' + _f(fs) + ') translate(' + _f(-fR.cx) + ' ' + _f(-fR.cy) + ')">' + fR.svg + '</g>';
        } else {
            g += '<ellipse cx="-12.5" cy="4" rx="6.2" ry="5.2" transform="rotate(-18 -12.5 4)" fill="' + skin + '" stroke="' + skinStroke + '" stroke-width="1.8"/>';
            g += '<ellipse cx="12.5" cy="' + _f(3 + tap * 0.45) + '" rx="6.2" ry="5.2" transform="rotate(18 12.5 ' + _f(3 + tap * 0.45) + ')" fill="' + skin + '" stroke="' + skinStroke + '" stroke-width="1.8"/>';
        }
        g += '</g>';
        return { svg: g, x: p3[0], z: p3[2] };
    }

    // 接到 ROOM_FURNITURE 上
    RF.singleBed = singleBed;
    RF.doubleBed = function (room, opt) { return singleBed(room, Object.assign({}, opt, { double: true })); };
    RF.desk = desk;
    RF.deskChair = deskChair;
    RF.gamingChair = gamingChair;
    RF.wardrobe = wardrobe;
    RF.bookshelf = bookshelf;
    RF.deskPC = deskPC;
    RF.bigBookcase = bigBookcase;
    RF.nightstand = nightstand;
    RF.personBedPhoneOver = personBedPhoneOver;
    RF.actionBookcase = actionBookcase;
    RF.actionGame = actionGame;
    RF.actionWardrobe = actionWardrobe;
    RF.actionOutfit = actionOutfit;
    RF.withOutfit = withOutfit;
    _rfCore.done('bedroom');
})();
