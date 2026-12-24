// ----------------------------------------------------------------
// [檔案] os_room_kit.js 的 ROOM_SOFT 段（軟的家具零件：抱枕、坐墊、靠墊、扶手；跟核心 ROOM_FURNITURE 同一層）
//
// 做法：軟的東西不用方塊磨圓角，從「一顆球壓扁」開始。每個形狀是一圈圈有座標的點（公尺）＋每個點朝哪（法線），
//   照房間的鏡頭（makeRoom 回傳的 project／cam）投到畫面上，最外圈包起來就是輪廓——不用眼睛描，
//   擺哪面牆、哪個位置都自動對。這幾種形狀都是不凹的，所以一條線就包得準。
//   亮面暗面也是算的：朝上的那片亮、朝鏡頭下半那片暗。
//
// 用法（F＝核心的座標系，frameOf／wallLine／turnFrame 回傳的那種 { U, V, at(u,v,y) }）：
//   var S = ROOM_SOFT;
//   var p = S.pillow(F, { u: 0.3, v: 0.3, y: 0.34, w: 0.24, h: 0.22, t: 0.09, lean: 0.25 });   // 抱枕：立著、往後靠
//   g += S.draw(room, p, S.tone('#fbf6ec'), { seam: '#a9c793' });                                 // 畫出來（seam＝滾邊顏色）
//   形狀：pillow 抱枕｜cushion 坐墊、靠墊（厚、頂面鼓）｜roll 扶手（橫躺的圓柱兩頭圓）｜soft(F, o) 自己給三個半徑和圓度
//   排前後：S.sortFar(room, [零件…]) 由遠到近；S.dist(room, 零件) 離鏡頭多遠
//   給三渲二對答案：S.mesh(零件) → { positions, indices, color }，toon.js 直接做成 BufferGeometry，形狀只有這一份
// ----------------------------------------------------------------
(function () {
    'use strict';
    var win = window;
    function _f(n) { return Math.round(n * 100) / 100; }
    function sgnpow(c, e) { return (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e); }
    function shade(hex, k) {   // k<0 變暗、k>0 變亮（跟核心的 shade 同一份）
        var n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255];
        c = c.map(function (v) { return Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); });
        return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
    }
    // 一個顏色→亮面、本體、暗面、描邊
    function tone(hex, edge) { return { top: shade(hex, 0.18), body: hex, front: shade(hex, -0.14), edge: shade(hex, edge == null ? -0.36 : edge) }; }

    function hull(pts) {
        var p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
        function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
        var lo = [], up = [];
        p.forEach(function (q) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); });
        p.slice().reverse().forEach(function (q) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); });
        return lo.slice(0, -1).concat(up.slice(0, -1));
    }
    // 一圈點→平滑的封閉曲線（每個點當控制點、線走過相鄰兩點的中間：一定是圓滑的、不會有直角）
    function smoothPath(pts) {
        var n = pts.length;
        if (n < 3) return '';
        var mid = function (a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
        var m0 = mid(pts[n - 1], pts[0]), d = 'M ' + _f(m0[0]) + ' ' + _f(m0[1]) + ' ';
        for (var i = 0; i < n; i++) {
            var m = mid(pts[i], pts[(i + 1) % n]);
            d += 'Q ' + _f(pts[i][0]) + ' ' + _f(pts[i][1]) + ' ' + _f(m[0]) + ' ' + _f(m[1]) + ' ';
        }
        return d + 'Z';
    }

    // ── 形狀：超橢球（球→圓角方塊→枕頭 都是它，差在兩個「圓度」）──
    //   o：{ u, v, y } 中心（F 的座標，公尺）；a、b、c＝沿 u（橫）、沿 y（高）、沿 v（前後）的半徑
    //   thin：哪一軸是「厚度」（'v'＝立著的枕頭、靠墊；'y'＝平放的坐墊；'u'＝少用）
    //   e1＝厚度方向的圓度（0.3 像方塊、1 像球、1.4 邊緣薄成一條縫）；e2＝正面輪廓的圓度（0.3 方、0.55 圓角方、1 圓）
    //   lean＝往後仰幾弧度（繞 u 軸；靠在椅背上的東西）；crown＝頂面中間再鼓多少公尺；pinch＝四邊往內縮多少（枕頭四角尖出來）
    function soft(F, o) {
        var NU = o.nu || 28, NV = o.nv || 14;
        var a = o.a, b = o.b, c = o.c, e1 = o.e1 == null ? 1 : o.e1, e2 = o.e2 == null ? 1 : o.e2, thin = o.thin || 'v';
        var lean = o.lean || 0, cs = Math.cos(lean), sn = Math.sin(lean), crown = o.crown || 0, pinch = o.pinch || 0;
        var pts = [], grid = [];
        // 區域座標 L＝[沿 u, 沿 y, 沿 v]
        function local(lat, lon) {
            var cl = sgnpow(Math.cos(lat), e1), sl = sgnpow(Math.sin(lat), e1);
            var p1 = cl * sgnpow(Math.cos(lon), e2), p2 = cl * sgnpow(Math.sin(lon), e2), th = sl;   // p1、p2＝正面那兩軸（−1～1），th＝厚度軸
            if (pinch) { var k1 = 1 - pinch * (1 - p2 * p2), k2 = 1 - pinch * (1 - p1 * p1); p1 *= k1; p2 *= k2; }
            var L;
            if (thin === 'y') { L = [a * p1, b * th, c * p2]; if (crown && th > 0) L[1] += crown * (1 - p1 * p1) * (1 - p2 * p2) * th; }
            else if (thin === 'u') L = [a * th, b * p2, c * p1];
            else { L = [a * p1, b * p2, c * th]; if (crown && th > 0) L[2] += crown * (1 - p1 * p1) * (1 - p2 * p2) * th; }
            // 往後仰：繞 u 軸轉（頂端往 −v＝往牆那邊倒）
            if (lean) L = [L[0], L[1] * cs + L[2] * sn, -L[1] * sn + L[2] * cs];
            return L;
        }
        function world(L) { return F.at(o.u + L[0], o.v + L[2], o.y + L[1]); }
        for (var i = 0; i <= NV; i++) {
            var lat = -Math.PI / 2 + Math.PI * i / NV, row = [];
            for (var j = 0; j < NU; j++) {
                var lon = 2 * Math.PI * j / NU;
                row.push(pts.length);
                pts.push({ p: world(local(lat, lon)), lat: i, lon: j });
            }
            grid.push(row);
        }
        // 法線：用隔壁的點算（形狀怎麼捏都對）
        var ctr = world([0, 0, 0]);
        function sub(x, y) { return [x[0] - y[0], x[1] - y[1], x[2] - y[2]]; }
        function cross(x, y) { return [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; }
        function norm(x) { var l = Math.hypot(x[0], x[1], x[2]) || 1; return [x[0] / l, x[1] / l, x[2] / l]; }
        for (var i2 = 0; i2 <= NV; i2++) for (var j2 = 0; j2 < NU; j2++) {
            var q = pts[grid[i2][j2]];
            var up = pts[grid[Math.min(NV, i2 + 1)][j2]].p, dn = pts[grid[Math.max(0, i2 - 1)][j2]].p;
            var rt = pts[grid[i2][(j2 + 1) % NU]].p, lf = pts[grid[i2][(j2 + NU - 1) % NU]].p;
            var n = norm(cross(sub(rt, lf), sub(up, dn)));
            var outw = sub(q.p, ctr);
            if (n[0] * outw[0] + n[1] * outw[1] + n[2] * outw[2] < 0) n = [-n[0], -n[1], -n[2]];
            if (!isFinite(n[0]) || (Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2])) < 1e-6) n = norm(outw);
            q.n = n;
        }
        // 滾邊那一圈（厚度軸中間那一圈＝枕頭的縫線）
        var seam = grid[Math.round(NV / 2)].map(function (k) { return pts[k]; });
        return { pts: pts, grid: grid, nu: NU, nv: NV, center: ctr, seam: seam, kind: o.kind || 'soft' };
    }
    // 抱枕：立著（面朝 +v＝朝房間），中間鼓、邊緣薄成一條縫、四個角尖出來。w 寬、h 高、t 最厚的地方多厚
    function pillow(F, o) {
        return soft(F, { kind: 'pillow', u: o.u, v: o.v, y: o.y, a: o.w / 2, b: o.h / 2, c: o.t / 2, thin: o.flat ? 'y' : 'v', e1: 1.35, e2: 0.5, pinch: o.pinch == null ? 0.1 : o.pinch, lean: o.lean || 0 });
    }
    // 坐墊／靠墊：厚的圓角墊子，頂面（坐墊＝朝上、靠墊＝朝房間）中間鼓。
    //   坐墊：cushion(F, { u0, u1, v0, v1, y0, y1 })；靠墊：再加 stand: true（厚度朝前後）、lean 往後靠
    function cushion(F, o) {
        var a = (o.u1 - o.u0) / 2, b = (o.y1 - o.y0) / 2, c = (o.v1 - o.v0) / 2;
        return soft(F, { kind: 'cushion', u: (o.u0 + o.u1) / 2, v: (o.v0 + o.v1) / 2, y: (o.y0 + o.y1) / 2, a: a, b: b, c: c, thin: o.stand ? 'v' : 'y',
            e1: o.e1 == null ? 0.6 : o.e1, e2: o.e2 == null ? 0.4 : o.e2, crown: o.crown == null ? Math.min(a, b, c) * 0.25 : o.crown, lean: o.lean || 0 });
    }
    // 扶手：橫躺的圓柱、兩頭圓。沿 v（前後）躺：roll(F, { u, y, v0, v1, r })；along: 'u' 就沿 u 躺。tall＝往下拉長成有高度的扶手（底到 y0）
    function roll(F, o) {
        var len = (o.v1 - o.v0) / 2, r = o.r;
        if (o.y0 != null) {   // 有高度的扶手：上面是圓的、下面一路到底
            var h = (o.y - o.y0 + r) / 2;
            return soft(F, { kind: 'arm', u: o.u, v: (o.v0 + o.v1) / 2, y: o.y0 + h, a: r, b: h, c: len, thin: 'v', e1: 0.35, e2: 0.62 });
        }
        return soft(F, { kind: 'roll', u: o.u, v: (o.v0 + o.v1) / 2, y: o.y, a: r, b: r, c: len, thin: 'v', e1: 0.45, e2: 1 });
    }

    // ── 畫 ──
    // 看得到的點裡，挑朝上的那片（亮）和朝鏡頭、偏下的那片（暗），各自包起來
    function draw(room, shape, col, opt) {
        opt = opt || {};
        var cam = room.cam, pxm = room.personH / 1.7;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var all = [], top = [], low = [];
        shape.pts.forEach(function (q) {
            var s = S(q.p);
            all.push(s);
            var toCam = [cam[0] - q.p[0], cam[1] - q.p[1], cam[2] - q.p[2]], l = Math.hypot(toCam[0], toCam[1], toCam[2]) || 1;
            var facing = (q.n[0] * toCam[0] + q.n[1] * toCam[1] + q.n[2] * toCam[2]) / l;
            if (facing <= 0.02) return;
            if (q.n[1] > (opt.topAt == null ? 0.55 : opt.topAt)) top.push(s);
            else if (q.n[1] < (opt.lowAt == null ? -0.05 : opt.lowAt)) low.push(s);
        });
        var sw = _f(Math.max(1.2, pxm * (opt.edgeW || 0.012)));
        var out = '<path d="' + smoothPath(hull(all)) + '" fill="' + col.body + '" stroke="' + col.edge + '" stroke-width="' + sw + '" stroke-linejoin="round"/>';
        if (low.length > 4 && !opt.flat) out += '<path d="' + smoothPath(hull(low)) + '" fill="' + col.front + '"/>';
        if (top.length > 4 && !opt.flat) out += '<path d="' + smoothPath(hull(top)) + '" fill="' + col.top + '"/>';
        if (opt.seam) out += line(room, shape.seam, opt.seam, { w: opt.seamW });
        return '<g class="rf-soft" data-soft="' + shape.kind + '">' + out + '</g>';
    }
    // 形狀上的一條線（滾邊、縫線）：只畫朝鏡頭那一段。pts＝shape.seam 或自己挑的 shape.pts
    function line(room, pts, color, opt) {
        opt = opt || {};
        var cam = room.cam, pxm = room.personH / 1.7, d = '', pen = false;
        var loop = pts.concat([pts[0]]);
        loop.forEach(function (q) {
            var toCam = [cam[0] - q.p[0], cam[1] - q.p[1], cam[2] - q.p[2]];
            var vis = q.n[0] * toCam[0] + q.n[1] * toCam[1] + q.n[2] * toCam[2] > 0;
            if (!vis) { pen = false; return; }
            var s = room.project(q.p[0], q.p[1], q.p[2]);
            d += (pen ? 'L ' : 'M ') + _f(s[0]) + ' ' + _f(s[1]) + ' ';
            pen = true;
        });
        return d ? '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + _f(Math.max(1, pxm * (opt.w || 0.012))) + '" stroke-linecap="round" stroke-linejoin="round"/>' : '';
    }
    // 只要輪廓（自己上色、做遮罩用）
    function outline(room, shape) { return smoothPath(hull(shape.pts.map(function (q) { return room.project(q.p[0], q.p[1], q.p[2]); }))); }

    function dist(room, shape) { var c = shape.center, cam = room.cam; return Math.hypot(c[0] - cam[0], c[1] - cam[1], c[2] - cam[2]); }
    // [{ shape, svg 或 draw 的參數… }] 由遠到近
    function sortFar(room, parts) { return parts.slice().sort(function (p, q) { return dist(room, q.shape || q) - dist(room, p.shape || p); }); }

    // 給三渲二：同一份點做成三角網（房間公尺座標）
    function mesh(shape, color) {
        var pos = [], idx = [], NU = shape.nu, NV = shape.nv, g = shape.grid;
        shape.pts.forEach(function (q) { pos.push(q.p[0], q.p[1], q.p[2]); });
        for (var i = 0; i < NV; i++) for (var j = 0; j < NU; j++) {
            var a = g[i][j], b = g[i][(j + 1) % NU], c = g[i + 1][j], d = g[i + 1][(j + 1) % NU];
            idx.push(a, c, b, b, c, d);
        }
        return { positions: pos, indices: idx, color: color || null };
    }

    win.ROOM_SOFT = { soft: soft, pillow: pillow, cushion: cushion, roll: roll, draw: draw, line: line, outline: outline, dist: dist, sortFar: sortFar, mesh: mesh, tone: tone, shade: shade, hull: hull, smoothPath: smoothPath };
})();

// ----------------------------------------------------------------
// [檔案] os_room_kit.js（房間預設家具的核心，含 ROOM_SOFT 軟零件）
// 各房間的家具和動作在 os_room_kit_<房間>.js；載入順序由外面的載入清單負責：先這支、再五間房檔
//
// 做法：不畫死一張圖。家具用公尺寫成幾個方塊（床架、床墊、枕頭、被子、床頭板），
//   借房間自己的鏡頭（os_room_svg.js makeRoom 回傳的 project）投影上去，
//   所以 9 種房型、之後拉桿調過寬深的房間，床都照同一個透視、同一個大小擺進去。
// 大小照小人：小人畫出來約 1.15 公尺人高（os_room_gen.js FIGURE_PX 135／PERSON_PX 200 × 1.7），
//   床 0.92×1.55、床墊面 0.36 高＝小人躺得下、坐得上去。最小的蝸居小套房（房內 1.88×1.68）也放得下。
//
// 用法：
//   const room = OS_ROOM_SVG.makeRoom(spec);
//   const bed = ROOM_FURNITURE.singleBed(room, { place: 'backLeft' });
//   bed.svg       → 一段 <g>…</g>，插在房間 </svg> 前面
//   bed.footprint → 床壓在地上的四角（SVG 座標），之後拿去當「走不過去」那塊
// place：backLeft（床頭靠後牆、貼左牆，預設）｜backRight｜leftWall（床頭靠左牆、貼後牆）｜rightWall
// ----------------------------------------------------------------
(function () {
    'use strict';
    var win = window;

    function _f(n) { return Math.round(n * 100) / 100; }
    function _sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
    function _add(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
    function _mul(a, s) { return [a[0] * s, a[1] * s]; }
    function _len(a) { return Math.hypot(a[0], a[1]); }
    function _norm(a) { var l = _len(a) || 1; return [a[0] / l, a[1] / l]; }

    // 跟房間同一種圓角畫法（os_room_svg.js 的 _roundPath）
    function roundPath(pts, r) {
        var n = pts.length, d = '';
        for (var i = 0; i < n; i++) {
            var prev = pts[(i - 1 + n) % n], cur = pts[i], next = pts[(i + 1) % n];
            var v1 = _norm(_sub(prev, cur)), v2 = _norm(_sub(next, cur));
            var rr = Math.min(typeof r === 'function' ? r(cur) : r, _len(_sub(prev, cur)) / 2, _len(_sub(next, cur)) / 2);
            var p1 = _add(cur, _mul(v1, rr)), p2 = _add(cur, _mul(v2, rr));
            d += (i === 0 ? 'M ' : 'L ') + _f(p1[0]) + ' ' + _f(p1[1]) + ' ';
            d += 'Q ' + _f(cur[0]) + ' ' + _f(cur[1]) + ' ' + _f(p2[0]) + ' ' + _f(p2[1]) + ' ';
        }
        return d + 'Z';
    }
    function hull(pts) {
        var p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
        function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
        var lo = [], up = [];
        p.forEach(function (q) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); });
        p.slice().reverse().forEach(function (q) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); });
        return lo.slice(0, -1).concat(up.slice(0, -1));
    }
    function shade(hex, k) {   // k<0 變暗、k>0 變亮
        var n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255];
        c = c.map(function (v) { return Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); });
        return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
    }

    // 一個「擺在房間裡的家具」的座標系：u＝橫跨床寬、v＝床頭→床尾、y＝往上（公尺）
    // along（可不給）：從角落沿牆再挪多遠（後牆兩角往房間中間、側牆往前）；不給＝貼角落
    function frameOf(room, place, W, L, gap, along) {
        var D = room.dims, a = along || 0;
        var O, U, V;
        if (place === 'backRight') { O = [D.iR - gap - W - a, D.iB - gap]; U = [1, 0]; V = [0, -1]; }
        else if (place === 'leftWall') { O = [D.iL + gap, D.iB - gap - a]; U = [0, -1]; V = [1, 0]; }
        else if (place === 'rightWall') { O = [D.iR - gap, D.iB - gap - W - a]; U = [0, 1]; V = [-1, 0]; }
        else { O = [D.iL + gap + a, D.iB - gap]; U = [1, 0]; V = [0, -1]; }   // backLeft
        return {
            U: U, V: V,
            at: function (u, v, y) {   // → 房間公尺座標
                return [O[0] + U[0] * u + V[0] * v, y, O[1] + U[1] * u + V[1] * v];
            }
        };
    }

    // 🔄 轉角度的座標系（電競椅的五爪腳要斜著散開）：以 F 裡的 (cu, cv) 為中心、在地面上轉 ang（弧度）。
    //   回傳的東西跟 frameOf 一樣（U、V、at），丟進 box() 就是一塊轉過的方塊；u、v 從中心算起。
    function turnFrame(F, cu, cv, ang) {
        var o = F.at(cu, cv, 0), cs = Math.cos(ang), sn = Math.sin(ang);
        function rot(a) { return [a[0] * cs - a[1] * sn, a[0] * sn + a[1] * cs]; }
        var U = rot(F.U), V = rot(F.V);
        return { U: U, V: V, at: function (u, v, y) { return [o[0] + U[0] * u + V[0] * v, y, o[2] + U[1] * u + V[1] * v]; } };
    }

    // 一個方塊：整塊輪廓先鋪一層（帶描邊＝軟軟的外框），看得到的面再一面一面疊上去
    // 家具的正面（V 那面，v＝多深）朝不朝鏡頭。好幾間房共用一顆鏡頭時，靠牆的家具會被看到背面：門、抽屜、把手這些畫在正面的東西要先問這個
    function facesCam(room, F, v) { var c = room.cam, p = F.at(0, v, 0); return F.V[0] * (c[0] - p[0]) + F.V[1] * (c[2] - p[2]) > 1e-6; }
    // 正面的細節接在櫃身後面畫；正面背對鏡頭就排到櫃身前面畫（整個被櫃身蓋住）
    function frontPart(room, F, v, body, front) { return facesCam(room, F, v) ? body + front : front + body; }
    // 一疊方塊照鏡頭排前後：兩塊之間找得到一刀切開的平面，跟鏡頭同一邊的後畫。list＝[{ b:[u0,u1,v0,v1,y0,y1], svg }]；回傳排好的 svg
    function boxOrder(room, F, list) {
        var c = room.cam, o = F.at(0, 0, 0), T = 0.004, cf = [(c[0] - o[0]) * F.U[0] + (c[2] - o[2]) * F.U[1], (c[0] - o[0]) * F.V[0] + (c[2] - o[2]) * F.V[1], c[1]];
        function first(a, b) { for (var i = 0; i < 3; i++) { var a0 = a.b[i * 2], a1 = a.b[i * 2 + 1], b0 = b.b[i * 2], b1 = b.b[i * 2 + 1]; if (a1 <= b0 + T && cf[i] > b0) return true; if (b1 <= a0 + T && cf[i] < a0) return true; } return false; }
        var ps = list.slice(), out = '';
        while (ps.length) { var k = 0; for (var i = 0; i < ps.length; i++) if (!ps.some(function (q, j) { return j !== i && first(q, ps[i]) && !first(ps[i], q); })) { k = i; break; } out += ps[k].svg; ps.splice(k, 1); }
        return out;
    }
    function box(room, F, u0, u1, v0, v1, y0, y1, col, opt) {
        opt = opt || {};
        var pxm = room.personH / 1.7;           // 這間房一公尺大約幾 px
        var r = (opt.round || 0.025) * pxm;
        var cam = room.cam;
        function P3(u, v, y) { return F.at(u, v, y); }
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var c = {};
        [[u0, 'a'], [u1, 'b']].forEach(function (uu) {
            [[v0, 'a'], [v1, 'b']].forEach(function (vv) {
                [[y0, 'a'], [y1, 'b']].forEach(function (yy) { c[uu[1] + vv[1] + yy[1]] = P3(uu[0], vv[0], yy[0]); });
            });
        });
        // 同一個方塊也記成「房間公尺座標的盒子」，給三渲二（three.js）那版拿去用：家具尺寸只有這一份
        if (_rfState._collect) {
            var A = c.aaa, B = c.bbb;
            // w＝沿 U、d＝沿 V（方塊自己的方向）；rot＝U 在房間地面上朝哪（轉過角度的方塊也對得上）
            _rfState._collect.push({ cx: (A[0] + B[0]) / 2, cy: (A[1] + B[1]) / 2, cz: (A[2] + B[2]) / 2, w: Math.abs(u1 - u0), h: Math.abs(y1 - y0), d: Math.abs(v1 - v0), rot: Math.atan2(F.U[1], F.U[0]), color: col.top, r: opt.round || 0.025 });
        }
        var faces = [
            { k: ['aab', 'bab', 'bbb', 'abb'], n: [0, 1, 0], fill: col.top },                                  // 頂
            { k: ['aaa', 'baa', 'bab', 'aab'], n: [-F.V[0], 0, -F.V[1]], fill: col.v0 || col.side },          // 床頭那面
            { k: ['aba', 'bba', 'bbb', 'abb'], n: [F.V[0], 0, F.V[1]], fill: col.v1 || col.front },           // 床尾那面
            { k: ['aaa', 'aba', 'abb', 'aab'], n: [-F.U[0], 0, -F.U[1]], fill: col.side },
            { k: ['baa', 'bba', 'bbb', 'bab'], n: [F.U[0], 0, F.U[1]], fill: col.side }
        ];
        var out = '', all = [];
        Object.keys(c).forEach(function (k) { all.push(S(c[k])); });
        // 只有外面的角磨圓；面跟面相接的角不磨。每面各自磨圓的話，相接的地方兩邊都縮進去，漏出墊底的深色，看起來像沒接上的缺口
        var seeN = {}, vis = faces.filter(function (fc) {
            var m = [0, 0, 0]; fc.k.forEach(function (k) { for (var d = 0; d < 3; d++) m[d] += c[k][d] / 4; });
            var see = fc.n[0] * (cam[0] - m[0]) + fc.n[1] * (cam[1] - m[1]) + fc.n[2] * (cam[2] - m[2]) > 1e-6;
            if (see) fc.k.forEach(function (k) { var s = S(c[k]), key = Math.round(s[0] * 10) + ',' + Math.round(s[1] * 10); seeN[key] = (seeN[key] || 0) + 1; });
            return see;
        }), rOf = function (R) { return function (s) { return seeN[Math.round(s[0] * 10) + ',' + Math.round(s[1] * 10)] > 1 ? R * 0.18 : R; }; };
        out += '<path d="' + roundPath(hull(all), rOf(r * 1.2)) + '" fill="' + col.edge + '" stroke="' + col.edge + '" stroke-width="' + _f(Math.max(1.2, pxm * 0.012)) + '" stroke-linejoin="round"/>';
        vis.forEach(function (fc) {
            var pts3 = fc.k.map(function (k) { return c[k]; });
            // 正面（朝鏡頭那一面）比較暗、側面次之、頂最亮——跟房間的牆一樣是前暗後亮
            var fill = fc.fill;
            if (fc.n[1] === 0) {
                var facing = Math.abs(fc.n[2]) > 0.5 && fc.n[2] < 0;   // 朝前（-z）＝正對鏡頭
                fill = facing ? (col.front || shade(col.top, -0.16)) : (col.side || shade(col.top, -0.08));
            }
            out += '<path d="' + roundPath(pts3.map(S), rOf(r)) + '" fill="' + fill + '"/>';
        });
        return out;
    }

    // 輪廓角磨圓（Chaikin 切角）：在公尺座標裡先磨，厚板的側面才跟著圓
    function chaikin(pts, n) {
        for (var t = 0; t < (n || 2); t++) {
            var o = [];
            for (var i = 0; i < pts.length; i++) {
                var a = pts[i], b = pts[(i + 1) % pts.length];
                o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
            }
            pts = o;
        }
        return pts;
    }
    // 🪧 照輪廓擠出來的厚板（例如電競椅椅背要一整塊頭形，不用四個板子拼）：
    //   outline＝站在家具正面看的外形 [[u, y], …]（公尺），從 v0 擠到 v1。前後兩面＋一圈側邊，看得到的才畫。
    function slab(room, F, outline, v0, v1, col, opt) {
        opt = opt || {};
        var pxm = room.personH / 1.7, cam = room.cam;
        var pts = chaikin(outline, opt.smooth == null ? 2 : opt.smooth);
        var area = 0;
        pts.forEach(function (p, i) { var q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; });
        var sgn = area > 0 ? 1 : -1;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var front = pts.map(function (p) { return F.at(p[0], v0, p[1]); }), back = pts.map(function (p) { return F.at(p[0], v1, p[1]); });
        function vis(n, ctr) { return n[0] * (cam[0] - ctr[0]) + n[1] * (cam[1] - ctr[1]) + n[2] * (cam[2] - ctr[2]) > 1e-6; }
        function mid(a) { var c = [0, 0, 0]; a.forEach(function (p) { c[0] += p[0] / a.length; c[1] += p[1] / a.length; c[2] += p[2] / a.length; }); return c; }
        if (_rfState._collect) _rfState._collect.push({ slab: true, pts: pts, v0: v0, v1: v1, U: F.U, V: F.V, o: F.at(0, 0, 0), color: col.top });
        var sw = Math.max(1.2, pxm * 0.012);
        var sides = [];
        for (var i = 0; i < pts.length; i++) {
            var j = (i + 1) % pts.length, du = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1];
            var nu = dy * sgn, ny = -du * sgn, l = Math.hypot(nu, ny) || 1; nu /= l; ny /= l;
            var n = [F.U[0] * nu, ny, F.U[1] * nu], quad = [front[i], front[j], back[j], back[i]], c = mid(quad);
            if (!vis(n, c)) continue;
            // 側邊：朝上的亮、朝旁邊的中間、朝下的暗
            var fill = ny > 0.5 ? col.top : (ny < -0.5 ? col.front : col.side);
            sides.push({ d: Math.hypot(c[0] - cam[0], c[1] - cam[1], c[2] - cam[2]), svg: '<path d="' + _polyD(quad.map(S)) + '" fill="' + fill + '" stroke="' + fill + '" stroke-width="0.8" stroke-linejoin="round"/>' });
        }
        var out = '';
        // 底：整塊（前後兩面＋側邊）用描邊色鋪一層粗一點的，當外框
        out += '<path d="' + _polyD(front.map(S)) + '" fill="' + col.edge + '" stroke="' + col.edge + '" stroke-width="' + _f(sw * 2) + '" stroke-linejoin="round"/>';
        out += '<path d="' + _polyD(back.map(S)) + '" fill="' + col.edge + '" stroke="' + col.edge + '" stroke-width="' + _f(sw * 2) + '" stroke-linejoin="round"/>';
        sides.forEach(function (s) { out += s.svg.replace(/fill="[^"]*" stroke="[^"]*" stroke-width="0.8"/, 'fill="' + col.edge + '" stroke="' + col.edge + '" stroke-width="' + _f(sw * 2) + '"'); });
        sides.sort(function (a, b) { return b.d - a.d; }).forEach(function (s) { out += s.svg; });
        // 看得到的那一面（前或後）最後畫
        var nF = [-F.V[0], 0, -F.V[1]], capF = vis(nF, mid(front)), cap = capF ? front : back;
        var nCap = capF ? nF : [F.V[0], 0, F.V[1]];
        var cfill = (nCap[2] < -0.5) ? col.front : col.side;
        if (opt.capFill) cfill = opt.capFill;
        out += '<path d="' + _polyD(cap.map(S)) + '" fill="' + cfill + '"/>';
        return out;
    }
    function _polyD(pts) { return 'M ' + pts.map(function (p) { return _f(p[0]) + ' ' + _f(p[1]); }).join(' L ') + ' Z'; }

    function tone(base, edgeK) {
        return { top: base, side: shade(base, -0.08), front: shade(base, -0.17), edge: shade(base, edgeK || -0.38) };
    }

    var _rfState = {};   // 會被改值的共用變數（家具 id 編號、人的裁切框編號、收方塊）：拆成五支後大家用同一份
    _rfState.UIDN = 0;
    _rfState._clipN = 0;   // 人的裁切框編號（同一張圖裡不重複）
    _rfState._collect = null;

    // 🧍 把一個人（衣櫥小人那一格）放到家具的互動點上（例如床＋躺床）：
    //   spot＝{head, feet}（房間公尺）；p＝{inner（那格 SVG 內容）, box（那個人站著那格的框 {x,y,w,h}）, headFrac（頭中心在框的幾成高，預設 .3）, personH（人高公尺，預設小人 1.1475）}
    //   寬＝站在頭那一點時的大小；身體方向（頭→腳）照床在畫面上被壓扁多少一起壓（平躺在床面上的樣子，跟床同一個透視）。
    //   有 spot.chin：下巴（框的 chinFrac 高，預設 .56）對到 chin＝被子邊，臉露在被子上面；沒有就頭中心對 head。
    function personOnSpot(room, spot, p) {
        var H = p.personH || 1.7 * 135 / 200, fb = p.box;
        var h = spot.head, a = room.project(h[0], 0, h[2]), t = room.project(h[0], H, h[2]);
        var k = (a[1] - t[1]) / (fb.h - 16);
        var hp = room.project(h[0], h[1], h[2]), fp = room.project(spot.feet[0], spot.feet[1], spot.feet[2]);
        var ang = Math.atan2(fp[1] - hp[1], fp[0] - hp[0]) * 180 / Math.PI - 90;   // 站著＝頭在上、腳往下（90°）
        // 壓扁：床面上沿著身體方向 1 公尺在畫面多長 ÷ 站著 1 公尺多高
        var dm = Math.hypot(spot.feet[0] - h[0], spot.feet[1] - h[1], spot.feet[2] - h[2]) || 1;
        var fs = p.flat === false ? 1 : Math.min(1, Math.hypot(fp[0] - hp[0], fp[1] - hp[1]) / dm / ((a[1] - t[1]) / H));
        var cx = fb.x + fb.w / 2, ap = hp, cy = fb.y + fb.h * (p.headFrac || 0.3);
        if (spot.chin) { ap = room.project(spot.chin[0], spot.chin[1], spot.chin[2]); cy = fb.y + fb.h * (p.chinFrac || 0.56); }
        var out = '<g class="rf-person" transform="translate(' + _f(ap[0]) + ' ' + _f(ap[1]) + ') rotate(' + _f(ang) + ') scale(' + (Math.round(k * 10000) / 10000) + ' ' + (Math.round(k * fs * 10000) / 10000) + ') translate(' + _f(-cx) + ' ' + _f(-cy) + ')">' + p.inner + '</g>';
        // p.clip＝畫面座標的多邊形：人只畫在這塊裡面（不壓扁的時候，身體會比床長，伸出床外那截切掉）
        if (p.clip && p.clip.length > 2) {
            var cid = 'rf-clip-' + (++_rfState._clipN);
            out = '<clipPath id="' + cid + '"><path d="M' + p.clip.map(function (q) { return _f(q[0]) + ' ' + _f(q[1]); }).join(' L') + ' Z"/></clipPath><g clip-path="url(#' + cid + ')">' + out + '</g>';
        }
        return out;
    }

    // 離鏡頭多遠：越遠越先畫（compose 照這個排）
    function _camDist(room, p) { var c = room.cam; return Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]); }

    function _endCollect() { var b = _rfState._collect || []; _rfState._collect = null; return b; }

    // 房間算不算小（跟單人床同一條：房內寬不到 2.4 或深不到 2.0）
    function isSmall(room, opt) {
        var D = room.dims;
        return opt && opt.size ? opt.size === 'compact' : ((D.iR - D.iL) < 2.4 || (D.iB - D.iF) < 2.0);
    }

    // 🚪 衣櫃：高高的兩扇門，背貼牆。
    //   大小照小人：0.80 寬×0.40 深、高 1.22（小人 1.15，頂比頭頂高一點）；小房間 0.62×0.34、高 1.05。
    //   矮牆房不能高出牆太多：高度最多＝牆高×2＋0.05（蝸居小套房牆 0.52 → 1.09）。
    //   零件：底座（往內縮一點、比較暗）→ 櫃身 → 門（兩片、中間一條縫、靠縫那邊各一支把手）→ 圓圓的頂蓋（slab）。
    //   place：
    //     'rightWall'（預設）＝背貼右牆、門朝房間中間，擺在書桌＋拉出來的椅子前面
    //     'leftWall'＝背貼左牆、擺在床尾前面
    //       along＝衣櫃後緣離後牆多遠（預設就是上面那兩個躲開的距離）；房間太淺就往後擠，不穿前牆
    //     'back'＝後牆、床跟書桌中間那段空位。後牆正中間 28%～72% 是窗戶（os_room_svg.js），
    //       先找窗戶左右哪邊塞得下；都塞不下才擺正中間（會擋到窗）；空位連衣櫃都塞不下就改 rightWall
    // 🧱 高家具靠牆擺的位置（衣櫃、大書櫃共用）：回傳 { F（u 沿牆、v 從牆往房裡）, place }
    //   'rightWall'／'leftWall'＝背貼側牆，along＝後緣離後牆多遠（右牆預設躲書桌＋椅子、左牆預設躲床尾），房間太淺就往後擠
    //   'back'＝後牆、床跟書桌中間；先找窗戶（後牆 28%～72%）左右塞得下的空位，都不行才擋窗；連空位都沒有就改 rightWall
    function wallFrame(room, opt, W, small, defPlace) {
        var D = room.dims, gap = opt.gap != null ? opt.gap : 0.04;
        var bedW = small ? 0.80 : 0.92, deskW = small ? 0.60 : 0.80, deskL = small ? 0.40 : 0.45;
        var place = opt.place || defPlace;
        var freeL = D.iL + gap + bedW + 0.06, freeR = D.iR - gap - deskW - 0.06;
        if (place === 'back' && freeR - freeL < W) place = 'rightWall';
        var O, U, V;
        if (place === 'back') {
            var wl = D.iL + (D.iR - D.iL) * 0.28 - 0.03, wr = D.iL + (D.iR - D.iL) * 0.72 + 0.03;   // 窗戶左右緣（留一點）
            var x0 = (freeL + freeR) / 2 - W / 2;
            if (wl - freeL >= W) x0 = (freeL + wl) / 2 - W / 2;
            else if (freeR - wr >= W) x0 = (wr + freeR) / 2 - W / 2;
            if (opt.along != null) x0 = D.iL + opt.along;
            O = [x0, D.iB - gap]; U = [1, 0]; V = [0, -1];
        } else if (place === 'leftWall') {
            var aL = opt.along != null ? opt.along : (small ? 1.35 : 1.55) + gap + 0.06;   // 躲開床尾
            aL = Math.min(aL, D.iB - D.iF - gap * 2 - W);
            O = [D.iL + gap, D.iB - gap - aL]; U = [0, -1]; V = [1, 0];
        } else {
            var aR = opt.along != null ? opt.along : deskL + 0.5;                           // 躲開書桌＋拉出來的椅子
            aR = Math.min(aR, D.iB - D.iF - gap * 2 - W);
            O = [D.iR - gap, D.iB - gap - aR - W]; U = [0, 1]; V = [-1, 0];
        }
        return { place: place, F: { U: U, V: V, at: function (u, v, y) { return [O[0] + U[0] * u + V[0] * v, y, O[1] + U[1] * u + V[1] * v]; } } };
    }

    // 圓要拼幾段才看不出稜角：照畫面上多大決定（大桌面 80 段左右、小杯子 20 幾段）
    function _roundN(room, r) { return Math.max(20, Math.min(96, Math.ceil(Math.PI * Math.sqrt(r * room.personH / 1.7 / 0.16)))); }
    // 🥫 圓柱／圓錐台（檯燈的底座、燈罩）：地上一圈投影成橢圓，側面＝上下兩圈的外包，頂＝上面那圈
    //   (cu, cv)＝圓心在 F 裡的位置；r0 底半徑、r1 頂半徑；opt.top＝頂面顏色（燈罩開口給暖色）
    function cyl(room, F, cu, cv, r0, r1, y0, y1, col, opt) {
        opt = opt || {};
        var pxm = room.personH / 1.7, n = _roundN(room, Math.max(r0, r1)), bot = [], top = [];
        for (var i = 0; i < n; i++) {
            var a = i / n * Math.PI * 2;
            var pb = F.at(cu + Math.cos(a) * r0, cv + Math.sin(a) * r0, y0), pt = F.at(cu + Math.cos(a) * r1, cv + Math.sin(a) * r1, y1);
            bot.push(room.project(pb[0], pb[1], pb[2])); top.push(room.project(pt[0], pt[1], pt[2]));
        }
        if (_rfState._collect) { var c = F.at(cu, cv, (y0 + y1) / 2), rr = Math.max(r0, r1) * 1.6; _rfState._collect.push({ cx: c[0], cy: c[1], cz: c[2], w: rr, h: y1 - y0, d: rr, rot: Math.atan2(F.U[1], F.U[0]), color: col.top, r: Math.min(r0, r1) * 0.8 }); }
        var sw = Math.max(1.1, pxm * 0.011), out = '';
        out += '<path d="' + _polyD(hull(bot.concat(top))) + '" fill="' + col.side + '" stroke="' + col.edge + '" stroke-width="' + _f(sw) + '" stroke-linejoin="round"/>';
        out += '<path d="' + _polyD(top) + '" fill="' + (opt.top || col.top) + '" stroke="' + col.edge + '" stroke-width="' + _f(sw * 0.8) + '" stroke-linejoin="round"/>';
        return out;
    }

    // 🗑 垃圾桶、中島推車（烤箱是檯面爐台下面那格：kitchenCounter({oven:true})）。
    // 尺寸照參考圖 × 0.84（參考檯面 0.50，這裡 0.42）。
    // 靠牆擺的座標系（跟廚房檯面同一套）：back＝後牆從左往右、leftWall／rightWall＝從後牆往前；u＝沿牆、v＝從牆往房裡
    function wallLine(room, place, along, W, gap) {
        var D = room.dims, O, U, V;
        if (place === 'leftWall') { O = [D.iL + gap, D.iB - gap - along]; U = [0, -1]; V = [1, 0]; }
        else if (place === 'rightWall') { O = [D.iR - gap, D.iB - gap - along - W]; U = [0, 1]; V = [-1, 0]; }
        else { O = [D.iL + gap + along, D.iB - gap]; U = [1, 0]; V = [0, -1]; }
        return { U: U, V: V, at: function (u, v, y) { return [O[0] + U[0] * u + V[0] * v, y, O[1] + U[1] * u + V[1] * v]; } };
    }
    function _shadowUnder(room, F, W, L, id, op) {
        var pxm = room.personH / 1.7, sh = [F.at(-0.02, -0.01, 0), F.at(W + 0.02, -0.01, 0), F.at(W + 0.02, L + 0.04, 0), F.at(-0.02, L + 0.04, 0)].map(function (p) { return room.project(p[0], p[1], p[2]); });
        return '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.025) + '"/></filter></defs>' +
            '<path d="' + roundPath(sh, pxm * 0.03) + '" fill="#2b1a0c" opacity="' + (op || 0.2) + '"' + (room.crispShadow ? '' : ' filter="url(#' + id + 'b)"') + '/>';
    }
    // 🖼 掛牆畫作透視貼圖小工具：把上傳圖片（dataURL）用仿射 matrix 貼進牆面四點梯形並裁切
    function _wallImgSvg(id, q0, q1, q2, q3, src) {
        var IW = 200, IH = 200;
        var a = (q1[0] - q0[0]) / IW, b = (q1[1] - q0[1]) / IW;
        var c = (q3[0] - q0[0]) / IH, d = (q3[1] - q0[1]) / IH;
        var safe = String(src).replace(/"/g, '&quot;');
        return '<clipPath id="' + id + 'im"><path d="' + _polyD([q0, q1, q2, q3]) + '"/></clipPath>' +
            '<g clip-path="url(#' + id + 'im)"><image href="' + safe + '" x="0" y="0" width="' + IW + '" height="' + IH + '" preserveAspectRatio="xMidYMid slice" transform="matrix(' + _f(a) + ' ' + _f(b) + ' ' + _f(c) + ' ' + _f(d) + ' ' + _f(q0[0]) + ' ' + _f(q0[1]) + ')"/></g>';
    }
    // 🖼 掛畫（壁掛木框畫）：支援 4 種尺寸（s／m／l／tall）、4 款預設插畫（opt.art 0~3）、自訂上傳圖片（opt.img）。
    //   靠後牆／左牆／右牆都自動跟牆高對齊（側牆矮處自動放低不穿出牆頂），wall:true 不擋走路。
    function wallArt(room, opt) {
        opt = opt || {};
        var D = room.dims, small = isSmall(room, opt), ks = small ? 0.86 : 1;
        var SZ = { s: [0.30, 0.30], m: [0.48, 0.36], l: [0.64, 0.42], tall: [0.34, 0.46] };
        var szKey = SZ[opt.size] ? opt.size : 'm';
        var W = SZ[szKey][0] * ks, HH = SZ[szKey][1] * ks;
        var place = opt.place || 'back', along = opt.along != null ? opt.along : 0.45;
        var F = wallLine(room, place, along, W, 0);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), g = '';
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var cc = F.at(W / 2, 0, 0), wallTop = place === 'back' ? D.wallH : 0.2 + (D.wallH - 0.2) * (cc[2] - D.iF) / (D.iB - D.iF);
        var maxH = Math.max(0.18, wallTop - 0.14);
        if (HH > maxH) { W = W * (maxH / HH); HH = maxH; F = wallLine(room, place, along, W, 0); }
        var y1 = Math.min(wallTop - 0.05, opt.y != null ? opt.y : Math.max(0.56 * ks, wallTop - 0.09)), y0 = Math.max(0.10, y1 - HH);
        var C = Object.assign({ frame: '#c98e58', mat: '#fbf6ec' }, opt.colors || {});
        var frC = tone(C.frame, -0.36), TD = 0.024, B = Math.min(0.028, W * 0.09), M = Math.min(0.032, W * 0.1);
        _rfState._collect = [];
        // 牆上柔和投影
        var sh = [F.at(0.012, 0.002, y0 - 0.014), F.at(W + 0.012, 0.002, y0 - 0.014), F.at(W + 0.012, 0.002, y1 - 0.014), F.at(0.012, 0.002, y1 - 0.014)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.018) + '"/></filter></defs>';
        g += '<path d="' + _polyD(sh) + '" fill="#2b1a0c" opacity="0.22" filter="url(#' + id + 'b)"/>';
        // 外木框（立體厚度）
        g += box(room, F, 0, W, 0, TD, y0, y1, frC, { round: 0.014 });
        // 奶油白卡紙襯底
        var matQ = [F.at(B, TD + 0.001, y1 - B), F.at(W - B, TD + 0.001, y1 - B), F.at(W - B, TD + 0.001, y0 + B), F.at(B, TD + 0.001, y0 + B)].map(S);
        g += '<path d="' + _polyD(matQ) + '" fill="' + C.mat + '" stroke="' + shade(C.frame, -0.25) + '" stroke-width="' + _f(Math.max(0.9, pxm * 0.008)) + '"/>';
        // 內畫區座標（fx:0~1 左→右, fy:0~1 上→下）
        var au0 = B + M, au1 = W - B - M, ay0 = y0 + B + M, ay1 = y1 - B - M, av = TD + 0.002;
        var sq = function (fx, fy) { return S(F.at(au0 + (au1 - au0) * fx, av, ay1 - (ay1 - ay0) * fy)); };
        var pg = function (pts) { return _polyD(pts.map(function (q) { return sq(q[0], q[1]); })); };
        var q0 = sq(0, 0), q1 = sq(1, 0), q2 = sq(1, 1), q3 = sq(0, 1);
        if (opt.img) {
            g += _wallImgSvg(id, q0, q1, q2, q3, opt.img);
        } else {
            var art = (+opt.art || 0) % 4;
            g += '<clipPath id="' + id + 'a"><path d="' + _polyD([q0, q1, q2, q3]) + '"/></clipPath><g clip-path="url(#' + id + 'a)">';
            if (art === 0) {
                // 0. 日落山海
                g += '<path d="' + pg([[0, 0], [1, 0], [1, 0.56], [0, 0.56]]) + '" fill="#f8c8a0"/>';
                g += '<path d="' + pg([[0, 0], [1, 0], [1, 0.28], [0, 0.28]]) + '" fill="#f3a698" opacity="0.55"/>';
                var sun = []; for (var i = 0; i < 16; i++) { var an = i / 16 * Math.PI * 2; sun.push([0.66 + Math.cos(an) * 0.14, 0.34 + Math.sin(an) * 0.16]); }
                g += '<path d="' + pg(sun) + '" fill="#fff2b8"/>';
                g += '<path d="' + pg([[0, 0.62], [0.24, 0.38], [0.5, 0.54], [0.78, 0.36], [1, 0.52], [1, 1], [0, 1]]) + '" fill="#6c8fa3"/>';
                g += '<path d="' + pg([[0, 0.72], [0.3, 0.52], [0.62, 0.66], [1, 0.58], [1, 1], [0, 1]]) + '" fill="#4e7087"/>';
                g += '<path d="' + pg([[0, 0.74], [1, 0.74], [1, 1], [0, 1]]) + '" fill="#82adc4"/>';
                g += '<path d="' + pg([[0.54, 0.82], [0.78, 0.82], [0.74, 0.87], [0.58, 0.87]]) + '" fill="#ffeeb0" opacity="0.8"/>';
            } else if (art === 1) {
                // 1. 奶油花瓶
                g += '<path d="' + pg([[0, 0], [1, 0], [1, 1], [0, 1]]) + '" fill="#dce8d6"/>';
                g += '<path d="' + pg([[0, 0.76], [1, 0.76], [1, 1], [0, 1]]) + '" fill="#e8cfa8"/>';
                g += '<path d="' + pg([[0.36, 0.86], [0.64, 0.86], [0.68, 0.64], [0.58, 0.52], [0.42, 0.52], [0.32, 0.64]]) + '" fill="#d98664" stroke="#8a4d34" stroke-width="1"/>';
                [[0.36, 0.34, '#f49aa8'], [0.54, 0.24, '#fff8e6'], [0.68, 0.38, '#f6c270']].forEach(function (fl) {
                    var c2 = []; for (var k = 0; k < 12; k++) { var a2 = k / 12 * Math.PI * 2; c2.push([fl[0] + Math.cos(a2) * 0.11, fl[1] + Math.sin(a2) * 0.12]); }
                    g += '<path d="' + pg([[0.5, 0.54], [fl[0], fl[1]]]) + '" stroke="#5c8a56" stroke-width="1.6"/>';
                    g += '<path d="' + pg(c2) + '" fill="' + fl[2] + '"/>';
                });
            } else if (art === 2) {
                // 2. 幾何暖色塊（極簡現代）
                g += '<path d="' + pg([[0, 0], [1, 0], [1, 1], [0, 1]]) + '" fill="#f5eadc"/>';
                g += '<path d="' + pg([[0.08, 0.12], [0.56, 0.12], [0.56, 0.66], [0.08, 0.66]]) + '" fill="#e59a7a"/>';
                var cr = []; for (var k2 = 0; k2 < 18; k2++) { var a3 = k2 / 18 * Math.PI * 2; cr.push([0.66 + Math.cos(a3) * 0.24, 0.54 + Math.sin(a3) * 0.28]); }
                g += '<path d="' + pg(cr) + '" fill="#5c7e96" opacity="0.88"/>';
                g += '<path d="' + pg([[0.18, 0.62], [0.84, 0.62], [0.84, 0.88], [0.18, 0.88]]) + '" fill="#a3c49d" opacity="0.9"/>';
            } else {
                // 3. 夜空月雲
                g += '<path d="' + pg([[0, 0], [1, 0], [1, 1], [0, 1]]) + '" fill="#2d3b5c"/>';
                var mn = []; for (var k3 = 0; k3 < 16; k3++) { var a4 = k3 / 16 * Math.PI * 2; mn.push([0.34 + Math.cos(a4) * 0.14, 0.34 + Math.sin(a4) * 0.16]); }
                g += '<path d="' + pg(mn) + '" fill="#ffe89c"/>';
                [[0.68, 0.24], [0.82, 0.42], [0.58, 0.48], [0.22, 0.62]].forEach(function (st) { var p2 = sq(st[0], st[1]); g += '<circle cx="' + _f(p2[0]) + '" cy="' + _f(p2[1]) + '" r="' + _f(Math.max(1.2, pxm * 0.012)) + '" fill="#fff6cc"/>'; });
                g += '<path d="' + pg([[0, 0.72], [0.28, 0.64], [0.52, 0.72], [0.78, 0.62], [1, 0.72], [1, 1], [0, 1]]) + '" fill="#4b5e85"/>';
            }
            g += '</g>';
        }
        g += '<path d="' + _polyD([q0, q1, q2, q3]) + '" fill="none" stroke="' + shade(C.frame, -0.3) + '" stroke-width="' + _f(Math.max(0.8, pxm * 0.007)) + '" stroke-opacity="0.55"/>';
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, 0.05, 0), F.at(0, 0.05, 0)].map(S);
        if (!facesCam(room, F, 0)) g = '';   // 鏡頭在這面牆的背後＝看不到牆上的東西
        return { name: '掛畫', place: place, size: { w: _f(W), l: TD, h: _f(y1) }, svg: '<g class="rf-wallart" data-furniture="wallArt">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, TD, 0)) + 0.05, boxes: _endCollect(), wall: true };
    }
    // 🎸 海報（年輕人房間壁掛無框海報＋四角和紙膠帶）：支援 4 種尺寸（s／m／l／wide）、4 款年輕潮風預設圖（opt.art 0~3）、自訂上傳圖片（opt.img）。
    function wallPoster(room, opt) {
        opt = opt || {};
        var D = room.dims, small = isSmall(room, opt), ks = small ? 0.86 : 1;
        var SZ = { s: [0.26, 0.36], m: [0.36, 0.48], l: [0.46, 0.60], wide: [0.54, 0.36] };
        var szKey = SZ[opt.size] ? opt.size : 'm';
        var W = SZ[szKey][0] * ks, HH = SZ[szKey][1] * ks;
        var place = opt.place || 'back', along = opt.along != null ? opt.along : 1.05;
        var F = wallLine(room, place, along, W, 0);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), g = '';
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var cc = F.at(W / 2, 0, 0), wallTop = place === 'back' ? D.wallH : 0.2 + (D.wallH - 0.2) * (cc[2] - D.iF) / (D.iB - D.iF);
        var maxH = Math.max(0.18, wallTop - 0.12);
        if (HH > maxH) { W = W * (maxH / HH); HH = maxH; F = wallLine(room, place, along, W, 0); }
        var y1 = Math.min(wallTop - 0.04, opt.y != null ? opt.y : Math.max(0.58 * ks, wallTop - 0.07)), y0 = Math.max(0.08, y1 - HH);
        var PV = 0.008;
        _rfState._collect = [];
        var sq = function (fx, fy) { return S(F.at(W * fx, PV, y1 - HH * fy)); };
        var pg = function (pts) { return _polyD(pts.map(function (q) { return sq(q[0], q[1]); })); };
        var q0 = sq(0, 0), q1 = sq(1, 0), q2 = sq(1, 1), q3 = sq(0, 1);
        // 微微翹起的紙張投影
        var sh = [F.at(0.008, 0.002, y0 - 0.008), F.at(W + 0.01, 0.002, y0 - 0.008), F.at(W + 0.01, 0.002, y1 - 0.006), F.at(0.008, 0.002, y1 - 0.006)].map(S);
        g += '<path d="' + _polyD(sh) + '" fill="#2b1a0c" opacity="0.18"/>';
        // 海報本體（白邊底紙）
        g += '<path d="' + _polyD([q0, q1, q2, q3]) + '" fill="#fffdf8" stroke="#8a7e72" stroke-width="' + _f(Math.max(1, pxm * 0.009)) + '"/>';
        var iq = function (fx, fy) { return S(F.at(W * (0.04 + 0.92 * fx), PV + 0.001, y1 - HH * (0.04 + 0.92 * fy))); };
        var ipg = function (pts) { return _polyD(pts.map(function (q) { return iq(q[0], q[1]); })); };
        var p0 = iq(0, 0), p1 = iq(1, 0), p2 = iq(1, 1), p3 = iq(0, 1);
        if (opt.img) {
            g += _wallImgSvg(id, p0, p1, p2, p3, opt.img);
        } else {
            var art = (+opt.art || 0) % 4;
            g += '<clipPath id="' + id + 'p"><path d="' + _polyD([p0, p1, p2, p3]) + '"/></clipPath><g clip-path="url(#' + id + 'p)">';
            if (art === 0) {
                // 0. 獨立樂團 LIVE（深靛＋珊瑚橘大圓＋閃電＋撞色排版）
                g += '<path d="' + ipg([[0, 0], [1, 0], [1, 1], [0, 1]]) + '" fill="#1f2544"/>';
                var c0 = []; for (var i = 0; i < 18; i++) { var a = i / 18 * Math.PI * 2; c0.push([0.5 + Math.cos(a) * 0.34, 0.44 + Math.sin(a) * 0.28]); }
                g += '<path d="' + ipg(c0) + '" fill="#f26b5b"/>';
                g += '<path d="' + ipg([[0.56, 0.18], [0.36, 0.48], [0.52, 0.48], [0.42, 0.72], [0.66, 0.40], [0.50, 0.40]]) + '" fill="#ffe46b"/>';
                g += '<path d="' + ipg([[0.12, 0.80], [0.88, 0.80], [0.88, 0.90], [0.12, 0.90]]) + '" fill="#7ce0e8"/>';
            } else if (art === 1) {
                // 1. 復古黑膠唱片（奶油底＋黑膠＋粉紅圓標＋色塊條）
                g += '<path d="' + ipg([[0, 0], [1, 0], [1, 1], [0, 1]]) + '" fill="#f7eedd"/>';
                g += '<path d="' + ipg([[0, 0], [1, 0], [1, 0.18], [0, 0.18]]) + '" fill="#e86f58"/>';
                var d1 = [], d2 = []; for (var j = 0; j < 20; j++) { var a2 = j / 20 * Math.PI * 2; d1.push([0.5 + Math.cos(a2) * 0.38, 0.56 + Math.sin(a2) * 0.31]); d2.push([0.5 + Math.cos(a2) * 0.14, 0.56 + Math.sin(a2) * 0.12]); }
                g += '<path d="' + ipg(d1) + '" fill="#282a34"/>';
                g += '<path d="' + ipg(d2) + '" fill="#ff9bb5"/>';
                g += '<path d="' + ipg([[0.12, 0.90], [0.68, 0.90], [0.68, 0.95], [0.12, 0.95]]) + '" fill="#282a34"/>';
            } else if (art === 2) {
                // 2. 復古電玩霓虹（深紫底＋粉青斜光條＋菱形星）
                g += '<path d="' + ipg([[0, 0], [1, 0], [1, 1], [0, 1]]) + '" fill="#2b1e4a"/>';
                g += '<path d="' + ipg([[0, 0.65], [1, 0.35], [1, 0.54], [0, 0.84]]) + '" fill="#ff5e9c"/>';
                g += '<path d="' + ipg([[0, 0.78], [1, 0.48], [1, 0.60], [0, 0.90]]) + '" fill="#5ce1e6"/>';
                g += '<path d="' + ipg([[0.5, 0.16], [0.60, 0.36], [0.80, 0.42], [0.60, 0.48], [0.5, 0.68], [0.40, 0.48], [0.20, 0.42], [0.40, 0.36]]) + '" fill="#ffe46b"/>';
            } else {
                // 3. 潮流貓咪插畫（薄荷綠底＋暖橘圈＋可愛黑貓剪影）
                g += '<path d="' + ipg([[0, 0], [1, 0], [1, 1], [0, 1]]) + '" fill="#b8e4cc"/>';
                var mc = []; for (var k = 0; k < 18; k++) { var a3 = k / 18 * Math.PI * 2; mc.push([0.5 + Math.cos(a3) * 0.36, 0.48 + Math.sin(a3) * 0.30]); }
                g += '<path d="' + ipg(mc) + '" fill="#ffbe6b"/>';
                g += '<path d="' + ipg([[0.30, 0.32], [0.38, 0.44], [0.62, 0.44], [0.70, 0.32], [0.72, 0.62], [0.62, 0.72], [0.38, 0.72], [0.28, 0.62]]) + '" fill="#2c2a35"/>';
                [sq(0.42, 0.54), sq(0.58, 0.54)].forEach(function (ey) { g += '<circle cx="' + _f(ey[0]) + '" cy="' + _f(ey[1]) + '" r="' + _f(Math.max(1.3, pxm * 0.015)) + '" fill="#ffe46b"/>'; });
                g += '<path d="' + ipg([[0.15, 0.84], [0.85, 0.84], [0.85, 0.92], [0.15, 0.92]]) + '" fill="#2c2a35"/>';
            }
            g += '</g>';
        }
        // 四角斜貼和紙膠帶（淡黃／薄荷／粉紅）
        var tpC = ['#f7dc88', '#f2a7b8', '#a9d8c9', '#f7dc88'];
        [[[-0.04, 0.05], [0.14, -0.04], [0.18, 0.04], [0.00, 0.13]],
         [[0.86, -0.04], [1.04, 0.05], [1.00, 0.13], [0.82, 0.04]],
         [[-0.04, 0.95], [0.14, 1.04], [0.18, 0.96], [0.00, 0.87]],
         [[0.86, 1.04], [1.04, 0.95], [1.00, 0.87], [0.82, 0.96]]].forEach(function (tp, ti) {
            g += '<path d="' + pg(tp) + '" fill="' + tpC[ti] + '" opacity="0.86" stroke="#b59c6b" stroke-width="0.6"/>';
        });
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, 0.04, 0), F.at(0, 0.04, 0)].map(S);
        if (!facesCam(room, F, 0)) g = '';
        return { name: '海報', place: place, size: { w: _f(W), l: PV, h: _f(y1) }, svg: '<g class="rf-wallposter" data-furniture="wallPoster">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, PV, 0)) + 0.05, boxes: _endCollect(), wall: true };
    }
    // 🪴 牆架（壁掛木層板＋可愛擺飾）：支援 3 種長度（s／m／l）與 4 種擺飾主題（mix 精選混搭／books 迷你書架／plants 綠意盆栽／tea 咖啡杯組）；
    //   靠後牆／左牆／右牆自動跟牆高對齊（側牆矮處自動放低不穿出牆頂），wall:true 不擋走路。
    function wallShelf(room, opt) {
        opt = opt || {};
        var D = room.dims, small = isSmall(room, opt), ks = small ? 0.86 : 1;
        var SZ = { s: 0.44, m: 0.64, l: 0.84 };
        var szKey = SZ[opt.size] ? opt.size : 'm';
        var W = SZ[szKey] * ks, D0 = 0.145 * ks, T = 0.026 * ks;
        var place = opt.place || 'back', along = opt.along != null ? opt.along : 0.55;
        var F = wallLine(room, place, along, W, 0);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), g = '';
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var cc = F.at(W / 2, 0, 0), wallTop = place === 'back' ? D.wallH : 0.2 + (D.wallH - 0.2) * (cc[2] - D.iF) / (D.iB - D.iF);
        var yTop = Math.max(0.24, Math.min(wallTop - 0.17 * ks, opt.y != null ? opt.y : Math.max(0.42 * ks, wallTop - 0.20 * ks)));
        var yBot = yTop - T, bH = 0.062 * ks, bW = 0.026 * ks, bD = D0 - 0.024 * ks;
        var C = Object.assign({ wood: '#d9a26b', bracket: '#b87d48' }, opt.colors || {});
        var wood = tone(C.wood), brk = tone(C.bracket, -0.35);
        var style = opt.style || 'mix';
        _rfState._collect = [];
        // 1) 牆面柔和投影
        var sh = [F.at(0.01, 0.002, yBot - 0.03), F.at(W + 0.01, 0.002, yBot - 0.03), F.at(W + 0.01, 0.002, yTop - 0.01), F.at(0.01, 0.002, yTop - 0.01)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.018) + '"/></filter></defs>';
        g += '<path d="' + _polyD(sh) + '" fill="#2b1a0c" opacity="0.22" filter="url(#' + id + 'b)"/>';
        // 2) 下方兩個木支架（離鏡頭遠的先畫）
        [W * 0.16 - bW / 2, W * 0.84 - bW / 2].map(function (bu) {
            return { s: box(room, F, bu, bu + bW, 0, bD, yBot - bH, yBot, brk, { round: 0.008 }), d: _camDist(room, F.at(bu + bW / 2, bD / 2, yBot - bH / 2)) };
        }).sort(function (a, b) { return b.d - a.d; }).forEach(function (q) { g += q.s; });
        // 3) 圓角原木層板（壓在支架上方）
        g += box(room, F, 0, W, 0, D0, yBot, yTop, wood, { round: 0.012 });

        // 4) 層板上的小擺飾（全部按離鏡頭遠近由遠到近排序，底面緊貼 yTop）
        var items = [], cv = D0 * 0.54;
        function addMiniPlant(u, potCol, leafCol, type) {
            var s = '', pr = 0.032 * ks, ph = 0.048 * ks;
            s += cyl(room, F, u, cv, pr * 0.78, pr, yTop, yTop + ph, tone(potCol, -0.35));
            var soil = []; for (var i = 0; i < 12; i++) { var a = i / 12 * Math.PI * 2; soil.push(S(F.at(u + Math.cos(a) * pr * 0.82, cv + Math.sin(a) * pr * 0.82, yTop + ph))); }
            s += '<path d="' + _polyD(soil) + '" fill="#6b4b36"/>';
            var lc = tone(leafCol, -0.35);
            if (type === 'cactus') {
                s += cyl(room, F, u, cv, pr * 0.65, pr * 0.55, yTop + ph, yTop + ph + 0.055 * ks, lc);
                var fl = S(F.at(u, cv, yTop + ph + 0.062 * ks));
                s += '<circle cx="' + _f(fl[0]) + '" cy="' + _f(fl[1]) + '" r="' + _f(Math.max(2.2, pxm * 0.018)) + '" fill="#f27988" stroke="#a64452" stroke-width="1"/>';
            } else {
                var lf = [[-0.022, 0.01, 0.038], [0.022, 0.008, 0.042], [0, -0.012, 0.056], [-0.012, 0.02, 0.052], [0.015, 0.018, 0.048]];
                lf.forEach(function (q2) {
                    var lp = S(F.at(u + q2[0] * ks, cv + q2[1] * ks, yTop + ph + q2[2] * ks));
                    s += '<circle cx="' + _f(lp[0]) + '" cy="' + _f(lp[1]) + '" r="' + _f(Math.max(3, pxm * 0.024 * ks)) + '" fill="' + leafCol + '" stroke="' + lc.edge + '" stroke-width="' + _f(Math.max(0.9, pxm * 0.008)) + '"/>';
                });
                if (type === 'ivy') {
                    // 兩條自然垂過層板前緣的小綠藤蔓
                    [-0.018, 0.016].forEach(function (du, vi) {
                        var vPts = [
                            S(F.at(u + du * ks, cv + pr * 0.5, yTop + ph)),
                            S(F.at(u + du * 1.4 * ks, D0 + 0.008, yTop + 0.01)),
                            S(F.at(u + du * 1.8 * ks, D0 + 0.012, yBot - (vi ? 0.045 : 0.072) * ks))
                        ];
                        s += '<path d="M' + _f(vPts[0][0]) + ' ' + _f(vPts[0][1]) + ' Q' + _f(vPts[1][0]) + ' ' + _f(vPts[1][1]) + ' ' + _f(vPts[2][0]) + ' ' + _f(vPts[2][1]) + '" fill="none" stroke="' + lc.edge + '" stroke-width="' + _f(Math.max(1.2, pxm * 0.01)) + '" stroke-linecap="round"/>';
                        [vPts[1], vPts[2]].forEach(function (vp) { s += '<circle cx="' + _f(vp[0]) + '" cy="' + _f(vp[1]) + '" r="' + _f(Math.max(2.4, pxm * 0.018 * ks)) + '" fill="' + leafCol + '" stroke="' + lc.edge + '" stroke-width="0.9"/>'; });
                    });
                }
            }
            items.push({ svg: s, d: _camDist(room, F.at(u, cv, yTop + 0.04)) });
        }
        function addBook(u, w, h, col) {
            var s = box(room, F, u, u + w, 0.018 * ks, D0 - 0.022 * ks, yTop, yTop + h, tone(col, -0.38), { round: 0.006 });
            items.push({ svg: s, d: _camDist(room, F.at(u + w / 2, cv, yTop + h / 2)) });
        }
        function addCatFigurine(u) {
            var s = '', r0 = 0.026 * ks, bh = 0.044 * ks, hr = 0.024 * ks;
            s += cyl(room, F, u, cv, r0, r0 * 0.78, yTop, yTop + bh, tone('#fffaf0', -0.26));
            var hc = S(F.at(u, cv, yTop + bh + hr * 0.55)), rad = Math.max(4.5, pxm * hr * 1.15);
            // 兩隻可愛小尖耳
            s += '<path d="M' + _f(hc[0] - rad * 0.75) + ' ' + _f(hc[1] - rad * 0.35) + ' L' + _f(hc[0] - rad * 0.65) + ' ' + _f(hc[1] - rad * 1.25) + ' L' + _f(hc[0] - rad * 0.12) + ' ' + _f(hc[1] - rad * 0.78) + ' Z" fill="#fffaf0" stroke="#9e8770" stroke-width="1.1" stroke-linejoin="round"/>';
            s += '<path d="M' + _f(hc[0] + rad * 0.75) + ' ' + _f(hc[1] - rad * 0.35) + ' L' + _f(hc[0] + rad * 0.65) + ' ' + _f(hc[1] - rad * 1.25) + ' L' + _f(hc[0] + rad * 0.12) + ' ' + _f(hc[1] - rad * 0.78) + ' Z" fill="#fffaf0" stroke="#9e8770" stroke-width="1.1" stroke-linejoin="round"/>';
            s += '<circle cx="' + _f(hc[0]) + '" cy="' + _f(hc[1]) + '" r="' + _f(rad) + '" fill="#fffaf0" stroke="#9e8770" stroke-width="1.2"/>';
            s += '<circle cx="' + _f(hc[0] - rad * 0.32) + '" cy="' + _f(hc[1] - rad * 0.05) + '" r="' + _f(Math.max(0.9, rad * 0.13)) + '" fill="#4a382c"/>';
            s += '<circle cx="' + _f(hc[0] + rad * 0.32) + '" cy="' + _f(hc[1] - rad * 0.05) + '" r="' + _f(Math.max(0.9, rad * 0.13)) + '" fill="#4a382c"/>';
            s += '<ellipse cx="' + _f(hc[0] - rad * 0.5) + '" cy="' + _f(hc[1] + rad * 0.2) + '" rx="' + _f(rad * 0.2) + '" ry="' + _f(rad * 0.12) + '" fill="#f5a5a5" opacity="0.65"/>';
            s += '<ellipse cx="' + _f(hc[0] + rad * 0.5) + '" cy="' + _f(hc[1] + rad * 0.2) + '" rx="' + _f(rad * 0.2) + '" ry="' + _f(rad * 0.12) + '" fill="#f5a5a5" opacity="0.65"/>';
            items.push({ svg: s, d: _camDist(room, F.at(u, cv, yTop + 0.05)) });
        }
        function addMug(u, col) {
            var mr = 0.025 * ks, mh = 0.048 * ks, mc = tone(col, -0.35);
            var s = cyl(room, F, u, cv, mr, mr, yTop, yTop + mh, mc);
            var h0 = S(F.at(u + mr, cv, yTop + mh * 0.72)), h1 = S(F.at(u + mr + 0.014 * ks, cv, yTop + mh * 0.45)), h2 = S(F.at(u + mr, cv, yTop + mh * 0.22));
            s += '<path d="M' + _f(h0[0]) + ' ' + _f(h0[1]) + ' Q' + _f(h1[0]) + ' ' + _f(h1[1]) + ' ' + _f(h2[0]) + ' ' + _f(h2[1]) + '" fill="none" stroke="' + mc.edge + '" stroke-width="' + _f(Math.max(1.5, pxm * 0.012)) + '" stroke-linecap="round"/>';
            items.push({ svg: s, d: _camDist(room, F.at(u, cv, yTop + mh / 2)) });
        }
        if (style === 'books') {
            var bCols = ['#e57a72', '#7ba4c9', '#f0c46c', '#8fbf8a', '#b894d6', '#e89b6a'];
            var cnt = szKey === 's' ? 4 : (szKey === 'l' ? 7 : 5), bw = 0.036 * ks, startU = W * 0.14;
            items.push({ svg: box(room, F, startU - 0.018 * ks, startU - 0.002 * ks, 0.025 * ks, D0 - 0.025 * ks, yTop, yTop + 0.08 * ks, brk, { round: 0.004 }), d: _camDist(room, F.at(startU - 0.01, cv, yTop + 0.04)) });
            for (var bi = 0; bi < cnt; bi++) {
                var bh2 = (0.095 + ((bi * 37) % 3) * 0.018) * ks;
                addBook(startU + bi * (bw + 0.004 * ks), bw, bh2, bCols[bi % bCols.length]);
            }
            addMiniPlant(W * 0.84, '#f6efe2', '#95bd86', 'round');
        } else if (style === 'plants') {
            addMiniPlant(W * 0.20, '#d98862', '#82b578', 'round');
            addMiniPlant(W * 0.50, '#f6efe2', '#6fa86a', 'ivy');
            addMiniPlant(W * 0.80, '#c3dab4', '#74ab6e', 'cactus');
        } else if (style === 'tea') {
            addMug(W * 0.20, '#eb8f67');
            addMug(W * 0.36, '#fbf3e4');
            // 咖啡豆小玻璃罐
            var ju = W * 0.58, jr = 0.028 * ks, jh = 0.072 * ks;
            var jar = cyl(room, F, ju, cv, jr, jr, yTop, yTop + jh * 0.72, tone('#7a5338', -0.35)) +
                cyl(room, F, ju, cv, jr * 1.04, jr * 1.04, yTop + jh * 0.72, yTop + jh * 0.92, tone('#dcecf2', -0.25)) +
                cyl(room, F, ju, cv, jr * 0.85, jr * 0.85, yTop + jh * 0.90, yTop + jh * 1.08, tone('#c9945d', -0.35));
            items.push({ svg: jar, d: _camDist(room, F.at(ju, cv, yTop + jh / 2)) });
            // 暖光香氛蠟燭
            var cu2 = W * 0.80, cr2 = 0.024 * ks, ch2 = 0.046 * ks;
            var cd = cyl(room, F, cu2, cv, cr2, cr2, yTop, yTop + ch2, tone('#fff6e5', -0.26));
            var flp = S(F.at(cu2, cv, yTop + ch2 + 0.018 * ks));
            cd += '<circle cx="' + _f(flp[0]) + '" cy="' + _f(flp[1]) + '" r="' + _f(Math.max(4, pxm * 0.032)) + '" class="rf-glow" fill="#ffe28a" opacity="0.35"/>';
            cd += '<ellipse cx="' + _f(flp[0]) + '" cy="' + _f(flp[1]) + '" rx="' + _f(Math.max(1.4, pxm * 0.011)) + '" ry="' + _f(Math.max(2.4, pxm * 0.019)) + '" fill="#ffb84d" stroke="#fff3c4" stroke-width="0.7"/>';
            items.push({ svg: cd, d: _camDist(room, F.at(cu2, cv, yTop + ch2 / 2)) });
        } else {
            // mix 精選混搭（預設）：左小盆栽＋中三本彩色精裝書＋右奶油小貓公仔
            addMiniPlant(W * 0.18, '#f6efe2', '#8ab87c', 'round');
            var bw0 = 0.036 * ks, midU = W * 0.50 - bw0 * 1.6;
            addBook(midU, bw0, 0.115 * ks, '#e57a72');
            addBook(midU + bw0 + 0.004 * ks, bw0, 0.098 * ks, '#7ba4c9');
            addBook(midU + (bw0 + 0.004 * ks) * 2, bw0, 0.108 * ks, '#f0c46c');
            addCatFigurine(W * 0.82);
        }
        items.sort(function (a, b) { return b.d - a.d; }).forEach(function (it) { g += it.svg; });
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, D0, 0), F.at(0, D0, 0)].map(S);
        return { name: '牆架', place: place, size: { w: _f(W), l: _f(D0), h: _f(yTop + 0.12 * ks) }, svg: '<g class="rf-wallshelf" data-furniture="wallShelf">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, D0, 0)) + 0.05, boxes: _endCollect(), wall: true };
    }

    var _F0 = { U: [1, 0], V: [0, 1], at: function (u, v, y) { return [u, y, v]; } };   // 房間本身的座標（u＝x、v＝z）
    // 斜的腳（圓柱，底和頂的中心不同點）：a＝底中心 [u,v]、b＝頂中心 [u,v]
    function slantLeg(room, F, a, b, r0, r1, y0, y1, col) {
        var pxm = room.personH / 1.7, n = 16, bot = [], top = [];
        for (var i = 0; i < n; i++) {
            var an = i / n * Math.PI * 2, cs = Math.cos(an), sn = Math.sin(an);
            var pb = F.at(a[0] + cs * r0, a[1] + sn * r0, y0), pt = F.at(b[0] + cs * r1, b[1] + sn * r1, y1);
            bot.push(room.project(pb[0], pb[1], pb[2])); top.push(room.project(pt[0], pt[1], pt[2]));
        }
        if (_rfState._collect) { var c = F.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (y0 + y1) / 2); _rfState._collect.push({ cx: c[0], cy: c[1], cz: c[2], w: r0 * 2, h: y1 - y0, d: r0 * 2, rot: 0, color: col.top, r: r0 * 0.8 }); }
        return '<path d="' + _polyD(hull(bot.concat(top))) + '" fill="' + col.side + '" stroke="' + col.edge + '" stroke-width="' + _f(Math.max(1.1, pxm * 0.011)) + '" stroke-linejoin="round"/>';
    }
    // 這一刻人在哪、坐了多少（ACTIONS 有 sit 的動作用）：move 0→1＝從 from 走到 stand；sit 0→1＝從 stand 跳上 seat（中間拱起來一點）
    function actionSeat(id, t, spot, arrival) {
        // 從實際可達的落腳點起步，終點仍是這個座位自己的椅墊。
        var start = arrival || spot.from;
        var A = ACTIONS[id], u = Math.max(0, Math.min(1, t / A.len));
        var m = A.move ? _sampleOnce(A.move, u, function (k) { return k.v; }) : 1, s = A.sit ? _sampleOnce(A.sit, u, function (k) { return k.v; }) : 0;
        var fx = start.x + (spot.stand.x - start.x) * m, fz = start.z + (spot.stand.z - start.z) * m;
        return { x: fx + (spot.seat[0] - fx) * s, z: fz + (spot.seat[2] - fz) * s, y: spot.seat[1] * s + Math.sin(Math.PI * s) * 0.09, sit: s, chair: spot.chair };
    }
    // 🪑 坐著（或正在跳上去）的人：pos＝actionSeat 回傳的；p.seatY＝那個人側面坐好時屁股在那格的 y（衣櫥 sitSide 那格椅子 image 的 y＋715×0.2）。
    //   大小照站在那一點的人高；站著＝腳底對地、坐好＝屁股對椅墊，中間照 sit 接。坐上去之後衣櫥自己的地上影子拿掉（不然影子浮在椅子上）。
    // 從衣櫥那格 SVG 字串裡挖出 <g data-mochi="name"> 整組（照 <g>／</g> 配對）
    function _grabG(src, name) {
        var idx = src.indexOf('<g data-mochi="' + name + '"');
        if (idx < 0) return '';
        var gt = src.indexOf('>', idx), dep = 1, k2 = gt + 1;
        while (dep > 0 && k2 < src.length) {
            var o2 = src.indexOf('<g', k2), c2 = src.indexOf('</g>', k2);
            if (c2 < 0) break;
            if (o2 >= 0 && o2 < c2) { dep++; k2 = o2 + 2; }
            else { dep--; if (dep === 0) return src.slice(idx, c2 + 4); k2 = c2 + 4; }
        }
        return '';
    }
    // 🪑 坐好之後，屁股線以下那截椅子（椅墊近的半邊、椅腳）要在腿的前面：座位帶著自己那張椅子（spots.sit.chair，回傳椅子當下的 svg，換皮也跟著），
    //   照原樣再畫一次、只留屁股線以下。側坐、背坐都走這裡；拍成圖的小人也是這裡疊，不用重拍。
    function _chairOverLegs(room, pos, at) {
        if (!pos.chair || pos.sit < 0.9) return '';
        var src = String(pos.chair() || '').replace(/<defs><filter[\s\S]*?<\/filter><\/defs>/g, '').replace(/<(path|ellipse|rect|polygon)\b[^>]*(filter="url\(|fill="#2b1a0c")[^>]*\/>/g, '').replace(/ data-(id|furniture)="[^"]*"/g, '');   // 地上的影子不重畫；編號拿掉，不然會被當成第二張椅子
        if (!src) return '';
        var id = 'rfcl' + Math.round(at[0]) + '_' + Math.round(at[1]), W = 400;
        return '<g class="rf-seat-over"><clipPath id="' + id + '"><rect x="' + _f(at[0] - W) + '" y="' + _f(at[1]) + '" width="' + W * 2 + '" height="' + W + '"/></clipPath><g clip-path="url(#' + id + ')">' + src + '</g></g>';
    }
    function personSeated(room, pos, p) {
        var H = p.personH || 1.7 * 135 / 200, fb = p.box, a = room.project(pos.x, 0, pos.z), h = room.project(pos.x, H, pos.z), at = room.project(pos.x, pos.y, pos.z);
        var k = Math.round((a[1] - h[1]) / (fb.h - 16) * 10000) / 10000, footY = fb.y + fb.h - 8, cx = fb.x + fb.w / 2;
        var fy = footY + ((p.seatY || footY - 38) - footY) * pos.sit, inner = pos.sit > 0.02 ? p.inner.replace(/<ellipse data-mochi="shadow"[^>]*\/>/, '') : p.inner;
        var tr = 'translate(' + _f(at[0]) + ' ' + _f(at[1]) + ') scale(' + (p.mirror ? -k : k) + ' ' + k + ') translate(' + _f(-cx) + ' ' + _f(-fy) + ')';
        var front = pos.sit > 0.5 && p.front;
        var table = front && !p.noHandFront && front.indexOf('rf-dtable-front') >= 0;
        var dineHands = table && p.table && p.table._c;
        // 滑手機不收手、不加桌面。只把拿手機的近手連手機交給同桌排序，免得被對座的桌面蓋住。
        var phone = p.phoneTable != null && inner.indexOf('<g class="rf-phone"') >= 0;
        var over0 = _chairOverLegs(room, pos, at);
        var ni = (front || phone || over0) && !p.noHandFront ? inner.lastIndexOf('<g data-mochi="fist-left"') : -1;
        var nearHand = ni >= 0 ? inner.slice(ni) : '';
        var body = (dineHands || phone) && nearHand ? inner.slice(0, ni) : inner;
        // 工坊 arrangePoseLayers 取最外層。側面 fist-right 已包在 fist-far，正面雙手都在 nearHand 那段。
        var farHand = table ? _grabG(inner, 'fist-far') : '';
        if (dineHands && farHand) body = body.replace(farHand, '');
        var out = '<g class="rf-person" transform="' + tr + '">' + body + '</g>';
        out += over0;
        if (front || phone || over0) {
            var over = nearHand;
            if (table) {
                var head = ['head', 'eyes', 'head-hair', 'back-veil', 'side-veil-top'].map(function (name) { return _grabG(inner, name); }).join('');
                // 同桌補畫會搬到另一個人的獨立 SVG。帶上衣櫥這格開頭的共用漸層，否則下巴填色透明，露出遠手。
                // 整張一起畫時，補畫的定義和引用也要跟原圖分開。
                var defs = /^<defs><\w+ id="([^"]+)"[\s\S]*?<\/defs>/.exec(inner);
                if (defs) head = (defs[0] + head).replace(/( id="|url\(#|href="#)/g, '$1tbl-' + defs[1] + '-');
                var dx = 0;
                if (dineHands) {
                    // 小圓桌太小：衣櫥「坐在桌前」的手位會伸進桌面三分之一（兩人對坐時像兩顆球擺在桌子中間）→ 雙手整組往後收，拳頭中心落在自己這側桌緣內一點
                    var fm = /data-mochi="fist-left" transform="translate\(([-\d.]+)[ ,]/.exec(nearHand);
                    if (fm) {
                        var tc = p.table._c, sg = pos.x >= tc.x ? 1 : -1;
                        var rim = room.project(tc.x + sg * p.table._R * 0.86, p.table._H, tc.z);
                        var lx = cx + (rim[0] - at[0]) / (p.mirror ? -k : k), fx = +fm[1], fwd = fx < cx ? -1 : 1;
                        if ((fx - lx) * fwd > 0) dx = lx - fx;   // 只在伸過桌緣時往回收；手還在腿上就不動
                    }
                }
                // 前後：遠手 → 頭 → 近手
                var mv = function (s) { return s && dx ? '<g transform="translate(' + _f(dx) + ' 0)">' + s + '</g>' : s; };
                over = mv(farHand) + head + mv(nearHand);
            }
            var tag = phone ? ' data-tbl="' + p.phoneTable + '"' : '';
            out += (front || '') + (over ? '<g class="rf-person-hand"' + tag + ' transform="' + tr + '">' + over + '</g>' : '');
        }
        return out;
    }
    // 🧸 軟方塊：3D 先做出實心的圓角方塊（跟 toon.js 的 roundedBox 同一個形狀：內縮 r 的方塊外面包一層半徑 r），
    //   每個頂點用房間的 project 投到畫面 → 外輪廓（hull）＝這塊的 SVG 形狀＋描邊；看得到的小面照朝向分三種深淺（頂亮、側中、朝鏡頭深）。
    //   不再用眼睛照 3D 重畫。回傳 {svg, x0,x1,z0,z1,y0,hd}（給電競椅那套排序用）。
    function softBox(room, F, u0, u1, v0, v1, y0, y1, col, r) {
        var hu = (u1 - u0) / 2, hv = (v1 - v0) / 2, hy = (y1 - y0) / 2, cu = u0 + hu, cv = v0 + hv, cy = y0 + hy;
        r = Math.min(r, hu - 1e-4, hv - 1e-4, hy - 1e-4);
        var iu = hu - r, iv = hv - r, iy = hy - r, N = 20, M = 12, cam = room.cam, pxm = room.personH / 1.7;
        function cl(x) { return Math.max(-1, Math.min(1, x * 60)); }
        var P = [], Nn = [];
        for (var i = 0; i <= M; i++) {
            P.push([]); Nn.push([]);
            var ph = -Math.PI / 2 + Math.PI * i / M;
            for (var j = 0; j < N; j++) {
                var th = Math.PI * 2 * j / N, nu = Math.cos(ph) * Math.cos(th), ny = Math.sin(ph), nv = Math.cos(ph) * Math.sin(th);
                var w = F.at(cu + iu * cl(nu) + r * nu, cv + iv * cl(nv) + r * nv, cy + iy * cl(ny) + r * ny);
                P[i].push(w); Nn[i].push([F.U[0] * nu + F.V[0] * nv, ny, F.U[1] * nu + F.V[1] * nv]);
            }
        }
        var all = [], buck = { top: '', side: '', front: '' };
        for (var i2 = 0; i2 <= M; i2++) for (var j2 = 0; j2 < N; j2++) all.push(room.project(P[i2][j2][0], P[i2][j2][1], P[i2][j2][2]));
        for (var a = 0; a < M; a++) for (var b = 0; b < N; b++) {
            var b2 = (b + 1) % N, q = [P[a][b], P[a][b2], P[a + 1][b2], P[a + 1][b]], n4 = [Nn[a][b], Nn[a][b2], Nn[a + 1][b2], Nn[a + 1][b]];
            var c = [0, 0, 0], n = [0, 0, 0];
            q.forEach(function (p, k) { for (var d = 0; d < 3; d++) { c[d] += p[d] / 4; n[d] += n4[k][d] / 4; } });
            if (n[0] * (cam[0] - c[0]) + n[1] * (cam[1] - c[1]) + n[2] * (cam[2] - c[2]) <= 0) continue;
            var k2 = n[1] > 0.5 ? 'top' : (n[2] < -0.45 ? 'front' : 'side');
            buck[k2] += _polyD(q.map(function (p) { return room.project(p[0], p[1], p[2]); })) + ' ';
        }
        var sw = Math.max(1.2, pxm * 0.012), out = '<path d="' + _polyD(hull(all)) + '" fill="' + col.edge + '" stroke="' + col.edge + '" stroke-width="' + _f(sw * 2) + '" stroke-linejoin="round"/>';
        ['side', 'front', 'top'].forEach(function (k3) { if (buck[k3]) out += '<path d="' + buck[k3] + '" fill="' + col[k3] + '" stroke="' + col[k3] + '" stroke-width="0.7" stroke-linejoin="round"/>'; });
        var cs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(function (q2) { return F.at(q2[0], q2[1], 0); }), xs = cs.map(function (p) { return p[0]; }), zs = cs.map(function (p) { return p[2]; });
        var A = F.at(u0, v0, y0), B = F.at(u1, v1, y1);
        if (_rfState._collect) _rfState._collect.push({ cx: (A[0] + B[0]) / 2, cy: (y0 + y1) / 2, cz: (A[2] + B[2]) / 2, w: u1 - u0, h: y1 - y0, d: v1 - v0, rot: Math.atan2(F.U[1], F.U[0]), color: col.top, r: r });
        var mx = (Math.min.apply(0, xs) + Math.max.apply(0, xs)) / 2, mz = (Math.min.apply(0, zs) + Math.max.apply(0, zs)) / 2;
        return { svg: out, x0: Math.min.apply(0, xs), x1: Math.max.apply(0, xs), z0: Math.min.apply(0, zs), z1: Math.max.apply(0, zs), y0: y0, hd: Math.hypot(mx - cam[0], mz - cam[2]) };
    }
    // 電競椅那套排序：地上範圍疊到＝低的先；沒疊到＝水平離鏡頭遠的先；兩兩定好再一個個拿「沒人要排在它前面」的
    //   沒疊到時不能比「中心點多遠」（長的椅背中心很近，會繞成圈：椅背→底座→坐墊→椅背）→ 看兩塊在 x 還是 z 分得開，
    //   在分開的那個方向離鏡頭遠的先（z 大＝遠；x 離鏡頭 x 遠＝遠）。疊到但一樣低（插在一起）才比中心點。
    function _stackOrder(list, cam) {
        function order(a, b) {
            var T = 0.012, ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
            if (ox > T && oz > T) return Math.abs(a.y0 - b.y0) > 1e-6 ? a.y0 - b.y0 : b.hd - a.hd;
            if (oz <= ox) return (b.z0 + b.z1) - (a.z0 + a.z1);   // z 方向分得開：z 大的先
            return Math.abs((b.x0 + b.x1) / 2 - cam[0]) - Math.abs((a.x0 + a.x1) / 2 - cam[0]);   // x 方向分得開：離鏡頭 x 遠的先
        }
        var ps = list.slice(), out = [];
        while (ps.length) {
            var free = ps.filter(function (a) { return !ps.some(function (b) { return b !== a && order(b, a) < 0; }); });
            if (!free.length) free = ps.slice();
            free.sort(function (a, b) { return b.hd - a.hd; });
            out.push(free[0]); ps.splice(ps.indexOf(free[0]), 1);
        }
        return out;
    }

    // 🎬 跟家具一起的動作：關鍵格寫「比站著多動多少」，
    //   t 是 0～1（整段的幾成）；door＝家具那邊同一條時間軸（開冰箱＝冰箱門開多少）。播一次停在最後。
    //   側面＝衣櫥側面本來的方向（臉朝左）：拳頭 dx 負＝往前伸、dy 負＝往上。
    var ACTIONS = {
        // 🧹 掃地／拖地：直接沿用衣櫥 ember-runtime 內建的 sweep（拿掃把）與 mop（拿拖把）正／側面動作，在地板來回打掃。
        sweepFloor: { name: '掃地', len: 6.0, view: 'front', keys: [{ t: 0 }, { t: 1 }] },
        mopFloor: { name: '拖地', len: 6.0, view: 'front', keys: [{ t: 0 }, { t: 1 }] }        // 放進去那格出現鞋、拿出來那格變空
    };
    // 👟 手上拎著一雙鞋（換鞋）：近手（fist-left）下面掛一雙側面的鞋，畫在拳頭後面＝被手握著。
    //   o＝{dir, own:[鞋身,鞋底], slipper:[…]}；第一段拿脫下來那雙、第二段拿要穿的那雙（出門反過來）。
    function _shoesInHand(svg, A, u, o) {
        var which = u >= A.carry[0][0] && u < A.carry[0][1] ? 0 : u >= A.carry[1][0] && u < A.carry[1][1] ? 1 : -1;
        if (which < 0) return svg;
        var at = svg.indexOf('<g data-mochi="fist-left"'), m = at < 0 ? null : svg.slice(at).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
        if (!m) return svg;
        var slip = (which === 0) === (o.dir === 'out'), col = slip ? (o.slipper || ['#7fb6e0', '#eef6fb']) : (o.own || ['#8a6a52', '#d8c3a0']);
        var fx = +m[1], fy = +m[2], g = '<g class="rf-shoes-held" transform="translate(' + _f(fx) + ' ' + _f(fy + 30) + ') rotate(-8) scale(1.3) translate(' + _f(-fx) + ' ' + _f(-fy - 10) + ')">';   // 掛在拳頭下面、大一點才看得到
        [[8, 4], [0, 0]].forEach(function (off) {   // 遠的那隻先畫、往後錯開一點
            var x0 = fx - 26 + off[0], y0 = fy + 10 - off[1], ed = shade(col[0], -0.4), so = shade(col[1], -0.25);
            g += '<rect x="' + _f(x0) + '" y="' + _f(y0 + 16) + '" width="46" height="7" rx="3.5" fill="' + col[1] + '" stroke="' + so + '" stroke-width="1.6"/>';   // 鞋底
            if (slip) g += '<path d="M ' + _f(x0 + 4) + ' ' + _f(y0 + 17) + ' Q ' + _f(x0 + 12) + ' ' + _f(y0 + 6) + ' ' + _f(x0 + 24) + ' ' + _f(y0 + 8) + ' L ' + _f(x0 + 24) + ' ' + _f(y0 + 17) + ' Z" fill="' + col[0] + '" stroke="' + ed + '" stroke-width="1.8" stroke-linejoin="round"/>';   // 拖鞋：前面一條寬帶
            else g += '<path d="M ' + _f(x0 + 2) + ' ' + _f(y0 + 17) + ' Q ' + _f(x0 + 1) + ' ' + _f(y0 + 3) + ' ' + _f(x0 + 16) + ' ' + _f(y0 + 2) + ' L ' + _f(x0 + 30) + ' ' + _f(y0 + 2) + ' Q ' + _f(x0 + 44) + ' ' + _f(y0 + 4) + ' ' + _f(x0 + 44) + ' ' + _f(y0 + 17) + ' Z" fill="' + col[0] + '" stroke="' + ed + '" stroke-width="1.8" stroke-linejoin="round"/>';   // 圓頭鞋身
        });
        g += '</g>';
        return svg.slice(0, at) + g + svg.slice(at);
    }
    // 🧺 手上的毛巾：兩隻拳頭中間一條淡綠毛巾往下垂（下緣奶油白線），搓的時候皺一皺；插在近手（fist-left）前面＝蓋住遠手、被近手握著
    function _towelInHands(svg, t, A, u) {
        var re = /<g data-mochi="fist-(left|right)" transform="translate\(([-\d.]+) ([-\d.]+)\)/g, m, pts = [];
        while ((m = re.exec(svg))) pts.push([+m[2], +m[3]]);
        if (!pts.length) return svg;
        var cx = pts.reduce(function (a, q) { return a + q[0]; }, 0) / pts.length, cy = pts.reduce(function (a, q) { return a + q[1]; }, 0) / pts.length;
        var rubbing = A.rub && u >= A.rub.u0 && u <= A.rub.u1, wob = rubbing ? Math.sin(Math.PI * 2 * A.rub.hz * t) : 0;
        var w = 62 + 6 * wob, h = 76 - 4 * Math.abs(wob), x0 = cx - w / 2, y0 = cy - 14, sk = 7 * wob;
        var col = '#c3dab4', ed = shade(col, -0.38), st = '#f6efe2';
        var d = 'M ' + _f(x0) + ' ' + _f(y0) + ' Q ' + _f(cx) + ' ' + _f(y0 - 7) + ' ' + _f(x0 + w) + ' ' + _f(y0) +
            ' L ' + _f(x0 + w + 3 + sk) + ' ' + _f(y0 + h - 6) + ' Q ' + _f(x0 + w + 2 + sk) + ' ' + _f(y0 + h) + ' ' + _f(x0 + w - 4 + sk) + ' ' + _f(y0 + h) +
            ' L ' + _f(x0 + 2 + sk) + ' ' + _f(y0 + h) + ' Q ' + _f(x0 - 3 + sk) + ' ' + _f(y0 + h) + ' ' + _f(x0 - 3 + sk) + ' ' + _f(y0 + h - 6) + ' Z';
        var g = '<g class="rf-towel-held"><path d="' + d + '" fill="' + col + '" stroke="' + ed + '" stroke-width="2.2" stroke-linejoin="round"/>';
        g += '<path d="M ' + _f(x0 - 1 + sk) + ' ' + _f(y0 + h - 16) + ' L ' + _f(x0 + w + 1 + sk) + ' ' + _f(y0 + h - 16) + '" stroke="' + st + '" stroke-width="6" stroke-linecap="round"/>';
        // 兩條皺褶
        [0.36, 0.64].forEach(function (k, i) {
            var fx = x0 + w * k + sk * 0.5 + (i ? 1 : -1) * 2 * wob;
            g += '<path d="M ' + _f(fx) + ' ' + _f(y0 + 6) + ' Q ' + _f(fx + 3 * (i ? 1 : -1)) + ' ' + _f(y0 + h * 0.45) + ' ' + _f(fx + sk * 0.6) + ' ' + _f(y0 + h - 18) + '" fill="none" stroke="' + ed + '" stroke-width="1.4" stroke-linecap="round" opacity="0.55"/>';
        });
        g += '</g>';
        var at = svg.indexOf('<g data-mochi="fist-left"');
        return at < 0 ? (/<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, g + '</svg>') : svg + g) : svg.slice(0, at) + g + svg.slice(at);
    }
    // 頭在這一格的哪裡：衣櫥的頭那一層 <g data-mochi="head" transform="translate(dx dy) rotate(r 轉軸x 轉軸y)…">，轉軸＝頭的中心偏下（脖子上面一點）。
    //   側面、正面、背面都有這層；回傳轉軸加上位移（畫面座標）、轉幾度。找不到＝null（呼叫的照舊不畫）
    function _headAt(svg) {
        var m = svg.match(/<g data-mochi="head" transform="translate\(([-\d.]+) ([-\d.]+)\) rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)/);
        return m ? { x: +m[4] + +m[1], y: +m[5] + +m[2], rot: +m[3] } : null;
    }
    // 疊在頭髮上面那一層插在哪：近手（fist-left）排在頭髮後面＝插在近手前（手蓋在毛巾上）；背面近手排在頭髮前面＝接在最後
    function _overHair(svg, g) {
        var hair = Math.max(svg.lastIndexOf('<g data-mochi="head-hair"'), svg.lastIndexOf('<g data-mochi="side-hair"')), at = svg.indexOf('<g data-mochi="fist-left"');
        if (at > hair && hair >= 0) return svg.slice(0, at) + g + svg.slice(at);
        return /<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, g + '</svg>') : svg + g;
    }
    // 💇 蓋在頭上的毛巾（擦頭髮 towelHead 那段）：一塊圓頂蓋住頭頂、兩邊垂下來，搓的時候整塊左右晃、皺褶跟著動。顏色同手上那條（_towelInHands）
    function _towelOnHead(svg, t, A, u) {
        var h = _headAt(svg); if (!h) return _towelInHands(svg, t, A, u);
        var rubbing = A.rub && u >= A.rub.u0 && u <= A.rub.u1, wob = rubbing ? Math.sin(Math.PI * 2 * A.rub.hz * t) : 0;
        var cx = h.x + 7 * wob, top = h.y - 214, col = '#c3dab4', ed = shade(col, -0.38), st = '#f6efe2';
        var L = cx - 134, R = cx + 134, low = h.y - 44;
        var d = 'M ' + _f(L) + ' ' + _f(low) + ' Q ' + _f(L - 14) + ' ' + _f(top + 30) + ' ' + _f(cx - 40) + ' ' + _f(top) +
            ' Q ' + _f(cx + 6 * wob) + ' ' + _f(top - 10) + ' ' + _f(cx + 40) + ' ' + _f(top) +
            ' Q ' + _f(R + 14) + ' ' + _f(top + 30) + ' ' + _f(R) + ' ' + _f(low) +
            ' Q ' + _f(R - 4) + ' ' + _f(low + 14) + ' ' + _f(R - 18) + ' ' + _f(low + 12) +
            ' Q ' + _f(cx + 60) + ' ' + _f(top + 116 + 4 * wob) + ' ' + _f(cx) + ' ' + _f(top + 122) +
            ' Q ' + _f(cx - 60) + ' ' + _f(top + 116 - 4 * wob) + ' ' + _f(L + 18) + ' ' + _f(low + 12) +
            ' Q ' + _f(L + 4) + ' ' + _f(low + 14) + ' ' + _f(L) + ' ' + _f(low) + ' Z';
        var g = '<g class="rf-towel-head" transform="rotate(' + _f(h.rot + 3 * wob) + ' ' + _f(h.x) + ' ' + _f(h.y) + ')"><path d="' + d + '" fill="' + col + '" stroke="' + ed + '" stroke-width="2.6" stroke-linejoin="round"/>';
        g += '<path d="M ' + _f(L + 10) + ' ' + _f(low - 4) + ' Q ' + _f(cx) + ' ' + _f(top + 70) + ' ' + _f(R - 10) + ' ' + _f(low - 4) + '" fill="none" stroke="' + st + '" stroke-width="7" stroke-linecap="round"/>';
        [-0.5, -0.12, 0.3].forEach(function (k, i) {   // 三條皺褶，搓的時候跟著擺
            var fx = cx + 150 * k + (i % 2 ? -1 : 1) * 5 * wob;
            g += '<path d="M ' + _f(fx) + ' ' + _f(top + 14) + ' Q ' + _f(fx + 10 * (k < 0 ? -1 : 1)) + ' ' + _f(top + 60) + ' ' + _f(fx + 4 * wob) + ' ' + _f(low - 20) + '" fill="none" stroke="' + ed + '" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>';
        });
        g += '</g>';
        return /<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, g + '</svg>') : svg + g;   // 蓋在最上面：兩隻手在毛巾底下搓（看得到的是毛巾在晃）
    }
    // 💨 手上的吹風機（吹頭髮 dryerHeld 那段）：拿在離頭比較遠（左右差最多）那隻手。原點＝拳頭：拳頭握在手把中間、機身在拳頭上方、風口朝頭髮；
    //   左右用翻面（scale）不用轉的，不然朝左時整支會倒過來、手把朝天；上下只微微仰俯。dryerOn 那段風口吹出三道會流動的風
    function _dryerInHand(svg, t, A, u) {
        var h = _headAt(svg); if (!h) return svg;
        var re = /<g data-mochi="(fist-left|fist-right)" transform="translate\(([-\d.]+) ([-\d.]+)\)/g, m, best = null;
        while ((m = re.exec(svg))) { var dx = Math.abs(+m[2] - h.x); if (!best || dx > best.dx) best = { name: m[1], x: +m[2], y: +m[3], dx: dx }; }
        if (!best) return svg;
        var dir = best.x > h.x ? -1 : 1, ang = Math.max(-24, Math.min(24, Math.atan2(h.y - 120 - (best.y - 80), Math.max(60, best.dx)) * 180 / Math.PI));
        var on = A.dryerOn && u >= A.dryerOn[0] && u <= A.dryerOn[1], buzz = on ? Math.sin(t * 90) * 1.2 : 0, ed = '#9c5a69';
        var tf = ' transform="translate(' + _f(best.x) + ' ' + _f(best.y + buzz) + ') scale(' + dir + ' 1) rotate(' + _f(ang) + ')">', g = '<g class="rf-dryer"' + tf, w = '';
        g += '<rect x="-13" y="-66" width="27" height="112" rx="12" fill="#e7a7b4" stroke="' + ed + '" stroke-width="4" transform="rotate(7)"/>';   // 手把（穿過拳頭）
        g += '<path d="M 54 -101 L 86 -107 Q 91 -107 91 -102 L 91 -58 Q 91 -53 86 -53 L 54 -59 Z" fill="#d98c9c" stroke="' + ed + '" stroke-width="4" stroke-linejoin="round"/>';   // 風口
        g += '<rect x="-42" y="-109" width="106" height="58" rx="28" fill="#f3bcc7" stroke="' + ed + '" stroke-width="4"/>';                         // 機身
        g += '<path d="M -14 -98 L 38 -98" stroke="#fff5f7" stroke-width="6" stroke-linecap="round" opacity="0.75"/>';
        g += '<circle cx="-16" cy="-78" r="9" fill="#fff5f7" stroke="' + ed + '" stroke-width="3"/>';
        if (on) [-98, -80, -62].forEach(function (oy, i) {
            var ph = ((t * 2.4 + i * 0.33) % 1), x0 = 102 + ph * 40, len = 34 + 18 * Math.sin(ph * Math.PI);
            w += '<path d="M ' + _f(x0) + ' ' + _f(oy) + ' q ' + _f(len / 2) + ' ' + _f(-9) + ' ' + _f(len) + ' ' + _f(0) + '" fill="none" stroke="#b6e4f7" stroke-width="5.5" stroke-linecap="round" opacity="' + _f(0.95 - ph * 0.6) + '"/>';
        });
        g += '</g>';
        var at = svg.indexOf('<g data-mochi="' + best.name + '"');
        svg = svg.slice(0, at) + g + svg.slice(at);
        return w ? _overHair(svg, '<g class="rf-dryer-wind"' + tf + w + '</g>') : svg;   // 風吹在頭髮上面（背面吹風機那隻手在頭髮後面，風跟著插會被頭髮蓋掉）
    }
    // 💧 頭髮濕的（淋浴完沒擦就走）：頭髮兩側往下滴水、頭頂幾點水光。k＝濕到什麼程度（1 剛洗完、0 乾了），越乾越淡、滴得越慢。
    //   接在這一格最上面一層（衣櫥那格整段 svg，走路、站著、坐著都一樣）
    function wetDrips(svg, t, k) {
        var h = _headAt(svg); if (!h || !(k > 0.02)) return svg;
        var g = '<g class="rf-wet" opacity="' + _f(Math.min(1, 0.35 + k)) + '">', hz = 0.7 + 0.6 * k;
        [[-134, -40, 0], [130, -50, 0.45], [-108, 8, 0.7], [112, 2, 0.2], [-60, 30, 0.85]].forEach(function (q, i) {
            var ph = (t * hz + q[2]) % 1, x = h.x + q[0], y = h.y + q[1] + ph * 84, a = ph < 0.8 ? 1 : (1 - ph) / 0.2;
            g += '<path d="M ' + _f(x) + ' ' + _f(y - 17) + ' Q ' + _f(x + 11) + ' ' + _f(y + 2) + ' ' + _f(x) + ' ' + _f(y + 8) + ' Q ' + _f(x - 11) + ' ' + _f(y + 2) + ' ' + _f(x) + ' ' + _f(y - 17) + ' Z" fill="#a8dcf5" stroke="#3d86b3" stroke-width="2.6" opacity="' + _f(a) + '"/>';
            g += '<circle cx="' + _f(x - 3) + '" cy="' + _f(y - 1) + '" r="2.6" fill="#ffffff" opacity="' + _f(a * 0.9) + '"/>';
        });
        [[-70, -196], [20, -224], [96, -170]].forEach(function (q, i) {   // 頭頂水光
            var tw = 0.55 + 0.45 * Math.sin(t * 3 + i * 2);
            g += '<path d="M ' + _f(h.x + q[0]) + ' ' + _f(h.y + q[1] - 5) + ' L ' + _f(h.x + q[0] + 1.6) + ' ' + _f(h.y + q[1]) + ' L ' + _f(h.x + q[0]) + ' ' + _f(h.y + q[1] + 5) + ' L ' + _f(h.x + q[0] - 1.6) + ' ' + _f(h.y + q[1]) + ' Z" fill="#ffffff" opacity="' + _f(tw * k) + '"/>';
        });
        g += '</g>';
        return /<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, g + '</svg>') : svg + g;
    }
    // 📺 手上的遙控器（看電視）：奶油白圓角遙控器從近手（fist-left）往前伸出去，插在近手後面＝被拳頭握著；按鍵瞬間尖端亮小紅點＋兩道紅外線弧
    function _remoteInHand(svg, A, u) {
        var at = svg.indexOf('<g data-mochi="fist-left"'), m = at < 0 ? null : svg.slice(at).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
        if (!m) return svg;
        var fx = +m[1], fy = +m[2], pressK = -1;
        (A.remotePress || []).forEach(function (w) { if (u >= w[0] && u <= w[1]) pressK = (u - w[0]) / (w[1] - w[0]); });
        var ang = pressK >= 0 ? 8 : (u < A.remoteHeld[0] + 0.015 || u > A.remoteHeld[1] - 0.015) ? -22 : -12;
        var g = '<g class="rf-remote" transform="translate(' + _f(fx) + ' ' + _f(fy) + ') rotate(' + ang + ')">';
        g += '<rect x="-82" y="-11" width="78" height="22" rx="9" fill="#fbf6ec" stroke="#8f897e" stroke-width="3"/>';
        g += '<circle cx="-66" cy="0" r="5" fill="#e58a8a"/>';
        g += '<circle cx="-50" cy="0" r="4" fill="#a7a3a0"/>';
        g += '<circle cx="-36" cy="0" r="4" fill="#a7a3a0"/>';
        if (pressK >= 0) {
            var op = Math.sin(Math.PI * pressK);
            g += '<g class="rf-remote-ir" opacity="' + _f(0.55 + 0.45 * op) + '">';
            g += '<circle cx="-83" cy="0" r="4.8" fill="#e58a8a"/>';
            g += '<path d="M -93 -12 Q -101 0 -93 12" fill="none" stroke="#e58a8a" stroke-width="4.2" stroke-linecap="round"/>';
            g += '<path d="M -106 -20 Q -118 0 -106 20" fill="none" stroke="#e58a8a" stroke-width="3.8" stroke-linecap="round" opacity="' + _f(0.5 + 0.5 * pressK) + '"/>';
            g += '</g>';
        }
        g += '</g>';
        return svg.slice(0, at) + g + svg.slice(at);
    }
    // 📖 手上的書（抽書來看）：抽出／放回時是合起的珊瑚紅精裝書；閱讀期間（bookOpen）畫成側向 3/4 攤開（封面朝外、書頁斜朝小人眼睛），插在近手（fist-left）後面＝遠手托前、近手握近側
    function _bookInHand(svg, A, u) {
        var at = svg.indexOf('<g data-mochi="fist-left"'), m = at < 0 ? null : svg.slice(at).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
        if (!m) return svg;
        var fx = +m[1], fy = +m[2], isOpen = A.bookOpen && u >= A.bookOpen[0] && u <= A.bookOpen[1];
        var flipK = -1;
        (A.pageFlip || []).forEach(function (w) { if (u >= w[0] && u <= w[1]) flipK = (u - w[0]) / (w[1] - w[0]); });
        var g = '';
        if (!isOpen) {
            // 合起的精裝書（側面薄書脊＋書頁厚度，插在近手後面＝被拳頭捏著）
            g = '<g class="rf-book-held" transform="translate(' + _f(fx - 20) + ' ' + _f(fy - 10) + ') rotate(-18)">';
            g += '<rect x="-32" y="-18" width="46" height="32" rx="5" fill="#e56b76" stroke="#8f3b44" stroke-width="2.6"/>';
            g += '<rect x="-26" y="-13" width="38" height="22" rx="3" fill="#fffaf1" stroke="#c8bcab" stroke-width="1.6"/>';
            g += '<rect x="-32" y="-18" width="11" height="32" rx="4" fill="#d15561" stroke="#8f3b44" stroke-width="2.4"/>';
            g += '</g>';
        } else {
            // 側向 3/4 攤開的書：左邊是朝外的紅封面與遠頁、右邊是斜朝小人眼睛的近頁；近手（fist-left）蓋在右下角握住書
            g = '<g class="rf-book-held" transform="translate(' + _f(fx - 20) + ' ' + _f(fy - 14) + ') rotate(12)">';
            // 遠側封面（偏左、略斜）
            g += '<path d="M -42 -22 L -6 -8 L -14 22 L -46 8 Z" fill="#d15561" stroke="#8f3b44" stroke-width="2.6" stroke-linejoin="round"/>';
            // 遠側書頁（微拱、露出內頁文字）
            g += '<path d="M -38 -25 Q -18 -26 -2 -8 L -10 17 Q -24 2 -42 3 Z" fill="#f7efe0" stroke="#b9ad9b" stroke-width="1.8" stroke-linejoin="round"/>';
            g += '<line x1="-31" y1="-14" x2="-14" y2="-7" stroke="#c7bcb0" stroke-width="2.1" stroke-linecap="round"/>';
            g += '<line x1="-33" y1="-6" x2="-16" y2="1" stroke="#c7bcb0" stroke-width="2.1" stroke-linecap="round"/>';
            // 近側書頁（斜朝小人眼睛、側面看得出厚度）
            g += '<path d="M -2 -8 Q 16 -18 32 -10 L 24 16 Q 8 10 -10 17 Z" fill="#fffaf1" stroke="#b9ad9b" stroke-width="1.8" stroke-linejoin="round"/>';
            g += '<line x1="5" y1="-6" x2="22" y2="-3" stroke="#c7bcb0" stroke-width="2.1" stroke-linecap="round"/>';
            g += '<line x1="2" y1="2" x2="19" y2="5" stroke="#c7bcb0" stroke-width="2.1" stroke-linecap="round"/>';
            // 近側封面下緣（托住近頁、露出書背厚感）
            g += '<path d="M -12 17 Q 8 11 26 16 L 23 23 Q 5 18 -15 24 Z" fill="#e56b76" stroke="#8f3b44" stroke-width="2.4" stroke-linejoin="round"/>';
            if (flipK >= 0) {
                var px = -30 + 52 * flipK, py = -26 - Math.sin(Math.PI * flipK) * 18;
                g += '<path class="rf-book-flip" d="M -2 -8 Q ' + _f(px * 0.5) + ' ' + _f(py) + ' ' + _f(px) + ' -14 L ' + _f(px - 6) + ' 12 Q ' + _f(px * 0.5 - 4) + ' ' + _f(py + 26) + ' -10 17 Z" fill="#ffffff" stroke="#b9ad9b" stroke-width="1.8" stroke-linejoin="round"/>';
            }
            g += '</g>';
        }
        return svg.slice(0, at) + g + svg.slice(at);
    }
    // 🎮 手上的遊戲手把（打電動側面）：圓潤深灰手把配珊瑚紅與天空藍按鍵，插在近手（fist-left）後面＝遠手握左端、近手握右端
    function _gamepadInHand(svg, A, u) {
        var at = svg.indexOf('<g data-mochi="fist-left"'), m = at < 0 ? null : svg.slice(at).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
        if (!m) return svg;
        var fx = +m[1], fy = +m[2], wob = Math.sin(u * 48) * 3;
        var g = '<g class="rf-gamepad" transform="translate(' + _f(fx - 22) + ' ' + _f(fy - 4) + ') rotate(' + _f(-10 + wob) + ')">';
        g += '<path d="M -30 -10 Q 0 -14 26 -8 Q 32 0 28 12 Q 20 18 12 10 L -14 10 Q -22 18 -30 12 Q -36 2 -30 -10 Z" fill="#464754" stroke="#262730" stroke-width="2.6" stroke-linejoin="round"/>';
        g += '<circle cx="-16" cy="-1" r="4.2" fill="#7de2ff"/>';
        g += '<circle cx="10" cy="-3" r="3.4" fill="#ff7d97"/>';
        g += '<circle cx="17" cy="2" r="3.4" fill="#ffe07d"/>';
        g += '</g>';
        return svg.slice(0, at) + g + svg.slice(at);
    }
    // 🪥 手上拿的東西（衣櫥的手沒有牙刷）：衣櫥畫好這一格以後，照那一格近手（fist-left）的位置和嘴的位置把牙刷、泡泡畫上去。
    //   牙刷從拳頭中心伸出去、刷頭朝嘴（畫在拳頭上面）；泡泡蓋在嘴邊。svg＝c.frame() 回傳的那段（整段 <svg> 或拿掉外框的都行）。
    function decorateFrame(c, id, t, svg, view) {
        var A = ACTIONS[id], M = c && c.M; if (!A || !M) return svg;
        var u = Math.max(0, Math.min(0.9999, t / A.len));
        if (A.towelHeld && u >= A.towelHeld[0] && u <= A.towelHeld[1]) svg = A.towelHead && u >= A.towelHead[0] && u <= A.towelHead[1] ? _towelOnHead(svg, t, A, u) : _towelInHands(svg, t, A, u);
        if (A.dryerHeld && u >= A.dryerHeld[0] && u <= A.dryerHeld[1]) svg = _dryerInHand(svg, t, A, u);
        if (A.carry) svg = _shoesInHand(svg, A, u, arguments[5] || {});
        if (view === 'side' && A.remoteHeld && u >= A.remoteHeld[0] && u <= A.remoteHeld[1]) svg = _remoteInHand(svg, A, u);
        if (view === 'side' && A.bookHeld && u >= A.bookHeld[0] && u <= A.bookHeld[1]) svg = _bookInHand(svg, A, u);
        if (view === 'side' && A.gamepadHeld && u >= A.gamepadHeld[0] && u <= A.gamepadHeld[1]) svg = _gamepadInHand(svg, A, u);
        // 🔪 手上的菜刀（切菜）：木柄握在拳頭裡、銀刀身往前下斜到砧板。側面＝近手（fist-left）；
        //   背面＝拿刀那隻（arguments[5].hand：>0 用 fist-right、<0 用 fist-left，照 installAction 背面搬的那隻），刀插在那隻拳頭前一層＝跟著拳頭一起躲在頭後面
        if ((view === 'side' || view === 'back') && A.knifeHeld && u >= A.knifeHeld[0] && u <= A.knifeHeld[1]) {
            var kh = (arguments[5] || {}).hand || 1, kname = view === 'back' && kh > 0 ? 'fist-right' : 'fist-left';
            var kat = svg.indexOf('<g data-mochi="' + kname + '"'), km = kat < 0 ? null : svg.slice(kat).match(/^<g data-mochi="[\w-]+" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
            if (km) {
                var kflip = view === 'back' && kh > 0 ? ' scale(-1 1)' : '';
                var kg = '<g class="rf-knife" transform="translate(' + _f(+km[1]) + ' ' + _f(+km[2]) + ')' + kflip + ' rotate(-18)">';
                kg += '<path d="M -8 -3 L -54 -5 Q -62 -4 -60 4 L -50 13 L -8 9 Z" fill="#e3eaee" stroke="#5f6b74" stroke-width="2.4" stroke-linejoin="round"/>';
                kg += '<path d="M -14 -1 L -50 -2" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>';
                kg += '<rect x="-10" y="-4.5" width="30" height="11" rx="5" fill="#9a6338" stroke="#5c3518" stroke-width="2.2"/>';
                kg += '</g>';
                svg = svg.slice(0, kat) + kg + svg.slice(kat);
            }
        }
        // ✒️ 手上的筆（寫手帳側面）：珊瑚紅圓筆身配奶油白筆尖，從近手（fist-left）往左下斜指向桌面手帳本
        if (view === 'side' && A.penHeld && u >= A.penHeld[0] && u <= A.penHeld[1]) {
            var pat = svg.indexOf('<g data-mochi="fist-left"'), pm = pat < 0 ? null : svg.slice(pat).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
            if (pm) {
                var pfx = +pm[1], pfy = +pm[2];
                var pg = '<g class="rf-pen" transform="translate(' + _f(pfx) + ' ' + _f(pfy) + ') rotate(-42)">';
                pg += '<rect x="-36" y="-4.5" width="48" height="9" rx="4.5" fill="#e58a8a" stroke="#8f3b44" stroke-width="2.2"/>';
                pg += '<path d="M -35 -4 L -48 0 L -35 4 Z" fill="#fffaf1" stroke="#8f3b44" stroke-width="2" stroke-linejoin="round"/>';
                pg += '<circle cx="-47" cy="0" r="1.8" fill="#4a4744"/>';
                pg += '</g>';
                svg = svg.slice(0, pat) + pg + svg.slice(pat);
            }
        }
        // 🍰 手上拿著偷吃的草莓奶油點心（偷吃點心側面）：金黃海綿蛋糕＋白奶油＋紅草莓，咬過後出現可愛缺口與掉屑，插在近手（fist-left）後面＝被拳頭拿著
        if (view === 'side' && A.snackHeld && u >= A.snackHeld[0] && u <= A.snackHeld[1]) {
            var sat = svg.indexOf('<g data-mochi="fist-left"'), sm = sat < 0 ? null : svg.slice(sat).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
            if (sm) {
                var sfx = +sm[1], sfy = +sm[2], bitten = A.snackBite && u >= A.snackBite;
                var sg = '<g class="rf-snack-held" transform="translate(' + _f(sfx - 22) + ' ' + _f(sfy - 10) + ') rotate(-8)">';
                if (!bitten) {
                    // 完整三角切片蛋糕：金黃海綿＋粉紅夾心＋厚白奶油＋紅草莓
                    sg += '<path d="M -22 14 L 22 14 L 22 -8 L -18 -14 Z" fill="#f5d38c" stroke="#9e6d36" stroke-width="2.4" stroke-linejoin="round"/>';
                    sg += '<path d="M -20 3 L 22 3" stroke="#f29aa8" stroke-width="5" stroke-linecap="round"/>';
                    sg += '<path d="M -20 -13 Q -6 -22 8 -14 Q 18 -18 23 -8 L 22 -4 Q 6 -10 -20 -8 Z" fill="#fffaf2" stroke="#b5a694" stroke-width="2" stroke-linejoin="round"/>';
                    sg += '<path d="M -2 -16 Q -8 -28 2 -30 Q 12 -28 6 -16 Z" fill="#e85a6b" stroke="#8f2d3a" stroke-width="2" stroke-linejoin="round"/>';
                    sg += '<path d="M -2 -29 L 2 -33 L 6 -29" fill="none" stroke="#6aa35b" stroke-width="2.4" stroke-linecap="round"/>';
                } else {
                    // 咬過一口的蛋糕（右上方缺一角＋兩顆掉屑）
                    sg += '<path d="M -22 14 L 20 14 L 20 -2 Q 10 0 8 -8 Q 0 -6 -4 -12 L -18 -14 Z" fill="#f5d38c" stroke="#9e6d36" stroke-width="2.4" stroke-linejoin="round"/>';
                    sg += '<path d="M -20 4 L 18 4" stroke="#f29aa8" stroke-width="4.6" stroke-linecap="round"/>';
                    sg += '<path d="M -20 -13 Q -10 -20 -2 -12 L -4 -8 Q -12 -10 -20 -8 Z" fill="#fffaf2" stroke="#b5a694" stroke-width="2" stroke-linejoin="round"/>';
                    sg += '<circle cx="14" cy="-16" r="2.6" fill="#f5d38c" stroke="#9e6d36" stroke-width="1"/>';
                    sg += '<circle cx="22" cy="-10" r="2.1" fill="#fffaf2" stroke="#b5a694" stroke-width="1"/>';
                }
                sg += '</g>';
                svg = svg.slice(0, sat) + sg + svg.slice(sat);
            }
        }
        // 🍽️ 手上洗著的藍邊白瓷盤＋黃色菜瓜布＋飄起泡泡（洗碗側面）：插在近手（fist-left）後面，放大撞色不融進奶油檯面
        if (view === 'side' && A.dishHeld && u >= A.dishHeld[0] && u <= A.dishHeld[1]) {
            var dat = svg.indexOf('<g data-mochi="fist-left"'), dm = dat < 0 ? null : svg.slice(dat).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
            if (dm) {
                var dfx = +dm[1], dfy = +dm[2], scb = Math.sin(t * 10) * 4.5;
                var dg = '<g class="rf-dish-held" transform="translate(' + _f(dfx - 34) + ' ' + _f(dfy - 16) + ')">';
                // 藍邊瓷盤（淡藍白盤面＋明顯藍框，在奶油檯面上也很清晰）
                dg += '<ellipse cx="0" cy="0" rx="28" ry="23" transform="rotate(-14)" fill="#f0f8ff" stroke="#547ca3" stroke-width="3"/>';
                dg += '<ellipse cx="0" cy="0" rx="19" ry="15" transform="rotate(-14)" fill="#ffffff" stroke="#7cb4e0" stroke-width="2.6"/>';
                // 亮黃色海綿＋綠刷面菜瓜布（刷洗中跟著輕晃）
                dg += '<g transform="translate(' + _f(6 + scb) + ' ' + _f(-3 - scb * 0.5) + ') rotate(16)">';
                dg += '<rect x="-13" y="-8" width="26" height="15" rx="4" fill="#ffe055" stroke="#a67c14" stroke-width="2.2"/>';
                dg += '<rect x="-13" y="2.8" width="26" height="5" rx="2" fill="#6ebd6e"/>';
                dg += '</g>';
                // 三顆往上飄的洗碗泡泡
                [[-16, -26, 7.2, 0], [6, -34, 5.6, 0.35], [-6, -42, 4.4, 0.7]].forEach(function (bb) {
                    var by = bb[1] - ((t * 1.6 + bb[3]) % 1) * 18, bx = bb[0] + Math.sin(t * 4 + bb[3] * 6) * 3.5;
                    dg += '<circle cx="' + _f(bx) + '" cy="' + _f(by) + '" r="' + _f(bb[2]) + '" fill="#dff4ff" fill-opacity="0.85" stroke="#6db3dc" stroke-width="1.8"/>';
                    dg += '<circle cx="' + _f(bx - bb[2] * 0.32) + '" cy="' + _f(by - bb[2] * 0.32) + '" r="' + _f(bb[2] * 0.28) + '" fill="#ffffff"/>';
                });
                // 沖完水亮晶晶階段加一顆顯眼的金色四角星光
                if (u >= 0.56) {
                    dg += '<path d="M -14 -24 Q -14 -12 -2 -12 Q -14 -12 -14 0 Q -14 -12 -26 -12 Q -14 -12 -14 -24 Z" fill="#ffe26a" stroke="#c98f1e" stroke-width="1.6"/>';
                }
                dg += '</g>';
                svg = svg.slice(0, dat) + dg + svg.slice(dat);
            }
        }
        // ☕ 手上捧著的馬克杯（泡咖啡／熱茶側面）：珊瑚暖橘杯身＋奶油白腰帶＋彎把手＋冒熱氣，插在近手（fist-left）後面＝拳頭握住把手
        if (view === 'side' && A.mugHeld && u >= A.mugHeld[0] && u <= A.mugHeld[1]) {
            var mat = svg.indexOf('<g data-mochi="fist-left"'), mm = mat < 0 ? null : svg.slice(mat).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
            if (mm) {
                var mfx = +mm[1], mfy = +mm[2], sw1 = Math.sin(t * 4.2) * 3.5, sw2 = Math.sin(t * 4.2 + 2.1) * 3.5;
                var mg = '<g class="rf-mug-held" transform="translate(' + _f(mfx - 28) + ' ' + _f(mfy - 8) + ')">';
                // 把手（靠右、被近手握著）
                mg += '<path d="M 16 -12 Q 34 -12 34 2 Q 34 16 16 16" fill="none" stroke="#8c4f42" stroke-width="6.2" stroke-linecap="round"/>';
                mg += '<path d="M 16 -12 Q 34 -12 34 2 Q 34 16 16 16" fill="none" stroke="#e89c8a" stroke-width="3.2" stroke-linecap="round"/>';
                // 杯身＋奶油白腰帶＋咖啡液面
                mg += '<rect x="-24" y="-22" width="42" height="46" rx="10" fill="#e89c8a" stroke="#8c4f42" stroke-width="2.8"/>';
                mg += '<rect x="-22" y="-3" width="38" height="12" rx="2" fill="#fbf6ec"/>';
                mg += '<ellipse cx="-3" cy="-20" rx="16" ry="5" fill="#7a482c" stroke="#5a331d" stroke-width="1.6"/>';
                // 兩道暖呼呼熱氣（帶淡邊更顯眼）
                mg += '<path d="M -10 -29 Q ' + _f(-10 + sw1) + ' -44 ' + _f(-10 - sw1) + ' -58" fill="none" stroke="#d9cfc0" stroke-width="4.6" stroke-linecap="round" opacity="0.55"/>';
                mg += '<path d="M -10 -29 Q ' + _f(-10 + sw1) + ' -44 ' + _f(-10 - sw1) + ' -58" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" opacity="0.9"/>';
                mg += '<path d="M 5 -31 Q ' + _f(5 + sw2) + ' -46 ' + _f(5 - sw2) + ' -60" fill="none" stroke="#d9cfc0" stroke-width="4.2" stroke-linecap="round" opacity="0.5"/>';
                mg += '<path d="M 5 -31 Q ' + _f(5 + sw2) + ' -46 ' + _f(5 - sw2) + ' -60" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>';
                mg += '</g>';
                svg = svg.slice(0, mat) + mg + svg.slice(mat);
            }
        }
        // 🛍️ 手上拎著的白色垃圾袋（倒垃圾側面）：兔耳打結＋鼓鼓的袋身，插在近手（fist-left）後面＝被拳頭提著
        if (view === 'side' && A.bagHeld && u >= A.bagHeld[0] && u <= A.bagHeld[1]) {
            var bat = svg.indexOf('<g data-mochi="fist-left"'), bm = bat < 0 ? null : svg.slice(bat).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
            if (bm) {
                var bfx = +bm[1], bfy = +bm[2], swg = Math.sin(t * 5) * 4;
                var bg = '<g class="rf-trashbag" transform="translate(' + _f(bfx) + ' ' + _f(bfy + 8) + ') rotate(' + _f(swg) + ')">';
                // 兔耳結
                bg += '<path d="M -3 -4 Q -14 -20 -4 -22 Q 2 -14 0 -4 Q 6 -20 14 -16 Q 10 -6 3 -4 Z" fill="#fbf9f3" stroke="#9e988e" stroke-width="2.2" stroke-linejoin="round"/>';
                // 鼓鼓的白色袋身＋兩道皺褶
                bg += '<path d="M -8 0 Q -34 18 -30 52 Q -26 70 0 70 Q 26 70 30 52 Q 34 18 8 0 Z" fill="#fbf9f3" stroke="#9e988e" stroke-width="2.4" stroke-linejoin="round"/>';
                bg += '<path d="M -10 18 Q -14 38 -8 56" fill="none" stroke="#d4cec4" stroke-width="2" stroke-linecap="round"/>';
                bg += '<path d="M 10 18 Q 14 36 8 54" fill="none" stroke="#d4cec4" stroke-width="2" stroke-linecap="round"/>';
                bg += '</g>';
                svg = svg.slice(0, bat) + bg + svg.slice(bat);
            }
        }
        // ✨ 換衣服轉圈瞬間：身體周圍冒出幾顆淡金色四角星光
        var SPK = (A.sparkles || (A.sparkle ? [A.sparkle] : [])).filter(function (w) { return u >= w[0] && u <= w[1]; })[0];   // sparkles＝好幾段（洗澡跳進、跳出各一次）
        if (SPK) {
            var sk = (u - SPK[0]) / (SPK[1] - SPK[0]), sop = Math.sin(Math.PI * sk);
            var sp = '<g class="rf-sparkle" opacity="' + _f(0.35 + 0.65 * sop) + '">';
            [[125, 255, 16], [260, 240, 14], [110, 325, 12], [272, 315, 15], [190, 200, 13]].forEach(function (q, qi) {
                var rr = q[2] * (0.65 + 0.55 * Math.sin(Math.PI * ((sk + qi * 0.17) % 1))), cx = q[0] + (qi % 2 ? 1 : -1) * sk * 14, cy = q[1] - sk * 18;
                sp += '<path d="M ' + _f(cx) + ' ' + _f(cy - rr) + ' Q ' + _f(cx) + ' ' + _f(cy) + ' ' + _f(cx + rr) + ' ' + _f(cy) + ' Q ' + _f(cx) + ' ' + _f(cy) + ' ' + _f(cx) + ' ' + _f(cy + rr) + ' Q ' + _f(cx) + ' ' + _f(cy) + ' ' + _f(cx - rr) + ' ' + _f(cy) + ' Q ' + _f(cx) + ' ' + _f(cy) + ' ' + _f(cx) + ' ' + _f(cy - rr) + ' Z" fill="#ffe68a" stroke="#d4a03c" stroke-width="1.4"/>';
            });
            sp += '</g>';
            svg = /<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, sp + '</svg>') : svg + sp;
        }
        // 甩手：每隻拳頭旁邊飛出幾滴水（往外、往下掉）
        if (A.shake && u >= A.shake.u0 && u <= A.shake.u1) {
            var dz = '', k0 = (u - A.shake.u0) / (A.shake.u1 - A.shake.u0);
            (svg.match(/<g data-mochi="fist-(?:left|right)" transform="translate\(([-\d.]+) ([-\d.]+)\)/g) || []).forEach(function (s0) {
                var mm = s0.match(/translate\(([-\d.]+) ([-\d.]+)\)/), x0 = +mm[1], y0 = +mm[2];
                [[-1, .0], [1, .33], [-0.4, .66], [0.6, .15]].forEach(function (q) {
                    var k = (k0 * 3 + q[1]) % 1, x = x0 + q[0] * (16 + k * 22), y = y0 - 8 + k * 30 - 22 * Math.sin(Math.PI * k);
                    dz += '<path d="M ' + _f(x) + ' ' + _f(y - 5) + ' Q ' + _f(x + 3.6) + ' ' + _f(y + 1) + ' ' + _f(x) + ' ' + _f(y + 2.4) + ' Q ' + _f(x - 3.6) + ' ' + _f(y + 1) + ' ' + _f(x) + ' ' + _f(y - 5) + ' Z" fill="#bfe6fa" stroke="#6fb3d8" stroke-width="1" opacity="' + _f(1 - k * 0.7) + '"/>';
                });
            });
            svg = /<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, dz + '</svg>') : svg + dz;
        }
        // 📱 手機（近手拿著，畫在拳頭上面）＋ 🟪 腿上的粉彩方格馬賽克（坐著才有，顏色慢慢換）
        // 🟪 光身體（洗澡 A.bare 那段）正面腰上一塊粉彩方格馬賽克：跟上廁所同一套格子和顏色，位置＝嘴往下 mosaicFront
        if (view === 'front' && A.bare && u >= A.bare[0] && u < A.bare[1]) {
            var kf = installAction(c, id, {}), pf = M.MOTIONS[kf].at(t), mf = M.mouthAt('front', pf), of = A.mosaicFront || [0, 96];
            var fx0 = mf.x + of[0], fy0 = mf.y + of[1], fcs = 15, fpal = ['#f9c6d3', '#c9e7d2', '#d8cdf2', '#fbe3a6', '#bfe1f5'], fsh = Math.floor(t * 3), fz = '<g class="rf-mosaic">';
            for (var fi = 0; fi < 4; fi++) for (var fj = 0; fj < 3; fj++) fz += '<rect x="' + _f(fx0 + (fi - 2) * fcs) + '" y="' + _f(fy0 + (fj - 1.5) * fcs) + '" width="' + fcs + '" height="' + fcs + '" rx="1.6" fill="' + fpal[(fi * 7 + fj * 3 + fsh) % 5] + '" stroke="#ffffff" stroke-width="1.2"/>';
            fz += '</g>';
            svg = /<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, fz + '</svg>') : svg + fz;
        }
        if (view === 'side' && (A.phone || A.mosaic)) {
            var add = '', mo2 = null, key2 = installAction(c, id, {}), p2 = M.SIDE_MOTIONS[key2].at(t);
            if (A.phone && u >= A.phone[0] && u <= A.phone[1]) {
                var fm = svg.match(/<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
                if (fm) {
                    var px = +fm[1] - 6, py = +fm[2] - 28;   // 手機放大到 2.3 倍（1.5 倍看起來像 BB 機）：下緣照舊落在拳頭裡，中心往上挪；螢幕微光那圈照 1.5 倍時的大小（跟著放大會整片蓋在拳頭上，像半透明的手）
                    add += '<g class="rf-phone" transform="translate(' + _f(px) + ' ' + _f(py) + ') rotate(-18) scale(2.3)">' +
                        '<ellipse cx="4.6" cy="0" rx="5.9" ry="9.8" fill="#bfe6ff" opacity="0.35"/>' +
                        '<rect x="-5" y="-15" width="10" height="30" rx="3.5" fill="#f2a7b8" stroke="#a8606f" stroke-width="1.5"/>' +
                        '<rect x="3" y="-12.5" width="2.4" height="25" rx="1.2" fill="#e6f6ff"/>' +
                        '<circle cx="-1.5" cy="-10" r="1.6" fill="#a8606f"/></g>';
                }
            }
            var sitV = A.sit ? _sampleOnce(A.sit, u, function (k) { return k.v; }) : 0;
            if (A.mosaic && sitV > 0.6) {
                mo2 = M.mouthAt('side', p2);
                var cx0 = mo2.x + (A.mosaicOff || [55, 59])[0], cy0 = mo2.y + (A.mosaicOff || [55, 59])[1], cs = 15, mw = (A.mosaicSize || [4, 3])[0], mh = (A.mosaicSize || [4, 3])[1], pal = ['#f9c6d3', '#c9e7d2', '#d8cdf2', '#fbe3a6', '#bfe1f5'], sh = Math.floor(t * 3);   // mosaicSize＝幾格寬、幾格高
                var mz = '<g class="rf-mosaic" opacity="' + _f(Math.min(1, (sitV - 0.6) * 5)) + '">';
                for (var mi = 0; mi < mw; mi++) for (var mj = 0; mj < mh; mj++) {
                    mz += '<rect x="' + _f(cx0 + (mi - mw / 2) * cs) + '" y="' + _f(cy0 + (mj - mh / 2) * cs) + '" width="' + cs + '" height="' + cs + '" rx="1.6" fill="' + pal[(mi * 7 + mj * 3 + sh) % 5] + '" stroke="#ffffff" stroke-width="1.2"/>';
                }
                add = mz + '</g>' + add;
            }
            if (add) svg = /<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, add + '</svg>') : svg + add;
        }
        if (!A.held || view !== 'side') return svg;
        if (u < A.held[0] || u > A.held[1]) return svg;
        var at = svg.indexOf('<g data-mochi="fist-left"'), m = svg.slice(at).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
        if (at < 0 || !m) return svg;
        var fx = +m[1], fy = +m[2], key = installAction(c, id, {}), p = M.SIDE_MOTIONS[key].at(t), mo = M.mouthAt('side', p);
        var wM = A.toMouth ? _sampleOnce(A.toMouth, u, function (k) { return k.v; }) : 0;
        // 刷頭朝哪：拿著的時候刷頭朝上偏前；送到嘴邊＝從拳頭指向嘴
        var d0 = [-0.35, -0.94], d1 = [mo.x - fx, mo.y - fy], l1 = Math.hypot(d1[0], d1[1]) || 1; d1 = [d1[0] / l1, d1[1] / l1];
        var dx = d0[0] + (d1[0] - d0[0]) * wM, dy = d0[1] + (d1[1] - d0[1]) * wM, dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
        var reach = 40 + (Math.max(40, l1 + 3) - 40) * wM, a = [fx - dx * 10, fy - dy * 10], b = [fx + dx * reach, fy + dy * reach], nx = -dy, ny = dx;
        var col = '#9cc08e', ed = shade(col, -0.4), g = '<g class="rf-held">';
        g += '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + ed + '" stroke-width="7" stroke-linecap="round"/>';
        g += '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + col + '" stroke-width="4.4" stroke-linecap="round"/>';
        // 刷毛：刷頭那一截側邊一排白色小方塊（朝上那一邊）
        var hb = [b[0] - dx * 11, b[1] - dy * 11], side = ny < 0 ? 1 : -1, ox = nx * side * 5, oy = ny * side * 5;
        g += '<path d="M ' + _f(hb[0] + ox * 0.5) + ' ' + _f(hb[1] + oy * 0.5) + ' L ' + _f(b[0] + ox * 0.5) + ' ' + _f(b[1] + oy * 0.5) + ' L ' + _f(b[0] + ox * 1.6) + ' ' + _f(b[1] + oy * 1.6) + ' L ' + _f(hb[0] + ox * 1.6) + ' ' + _f(hb[1] + oy * 1.6) + ' Z" fill="#ffffff" stroke="' + ed + '" stroke-width="1.4" stroke-linejoin="round"/>';
        g += '</g>';
        // 泡泡：嘴邊一團白泡泡＋兩顆小泡泡往上飄
        var fo = A.foam ? _sampleOnce(A.foam, u, function (k) { return k.v; }) : 0, fz = '';
        if (fo > 0.02) {
            [[-3, 1, 7.5], [5, 5, 6], [-1, 9, 5.5], [8, -2, 5], [-9, 6, 4.5], [2, -5, 4]].forEach(function (q) {
                fz += '<circle cx="' + _f(mo.x + q[0]) + '" cy="' + _f(mo.y + q[1]) + '" r="' + _f(q[2] * fo) + '" fill="#ffffff" stroke="#b9d3df" stroke-width="1.2"/>';
            });
            [0, 0.5].forEach(function (ph) {
                var k = (t * 0.8 + ph) % 1, bx = mo.x - 8 + Math.sin((t + ph) * 5) * 3, by = mo.y - 6 - k * 26;
                fz += '<circle cx="' + _f(bx) + '" cy="' + _f(by) + '" r="' + _f(2.4 * fo * (1 - k * 0.5)) + '" fill="#ffffff" stroke="#b9d3df" stroke-width="1" opacity="' + _f(1 - k) + '"/>';
            });
        }
        // 牙刷蓋在拳頭上面（拳頭比牙刷粗很多，放後面整支會被手吃掉）；拳頭是這一格最後畫的，所以直接接在最後
        return /<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, g + fz + '</svg>') : svg + g + fz;
    }
    // 攪拌那段：手跟湯杓同一個角度（家具那邊 kitchenCounter 的 cook.stir 用它）；不在攪的時候回傳 null
    function actionStir(id, t) {
        var A = ACTIONS[id], s = A && A.stir; if (!s) return null;
        var u = t / A.len; if (u < s.u0 || u > s.u1) return null;
        return (u - s.u0) / (s.u1 - s.u0) * s.turns * Math.PI * 2;
    }
    function _ease(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
    // 某一刻的數字（不繞圈）：前後兩格平滑接
    function _sampleOnce(keys, u, get) {
        var i = 0; for (var j = 0; j < keys.length; j++) if (keys[j].t <= u) i = j;
        var a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
        var w = b === a ? 0 : _ease((u - a.t) / (b.t - a.t));
        var va = get(a), vb = get(b); return va + (vb - va) * w;
    }
    // 這一刻站哪：spot（spots.use）走到 spot.peek 走了多少（ACTIONS.move）；沒有 move／peek＝原地
    function actionSpot(id, t, spot) {
        var A = ACTIONS[id]; if (!A || !A.move || !spot || !spot.peek) return { x: spot.x, z: spot.z };
        var u = Math.max(0, Math.min(1, t / A.len)), m = _sampleOnce(A.move, u, function (k) { return k.v; });
        return { x: spot.x + (spot.peek.x - spot.x) * m, z: spot.z + (spot.peek.z - spot.z) * m };
    }
    function actionDoor(id, t) { var A = ACTIONS[id]; if (!A || !A.door) return 0; var u = Math.max(0, Math.min(1, t / A.len)); return _sampleOnce(A.door, u, function (k) { return k.v; }); }
    // 這一刻的表情：最近一格（含自己）有寫 expr 的就用它；那一格沒寫＝回到平常
    function actionExpr(id, t) { var A = ACTIONS[id]; if (!A) return null; var u = t / A.len, last = null; A.keys.forEach(function (k) { if (k.t <= u) last = k; }); return last && last.expr ? last.expr : null; }
    // 把動作裝進衣櫥小人（ember-runtime 的角色 c；跟動作工坊 install 一樣塞進那個人的身體面板 M.MOTIONS／M.SIDE_MOTIONS）→ 回傳動作名，c.frame({motion: 名字}) 就能畫
    //   opt.hand（背面用，家具 spots.use.hand）：門把在畫面右邊＝+1、左邊＝-1；背面那份動作用 keysBack，照它翻手
    // 🚶 邊走邊做：端盤走（正面、背面；側面衣櫥本來就有 trayWalk）、掃地、拖地。手和道具照衣櫥原本那支，只補踏步的腳和一點點上下（腳的寫法同衣櫥 hop／walkSide），
    //   不然人在地上移動、腳卻釘著，看起來像平移。回傳動作名；拿不到底稿（照片版的替身）就只回名字
    var STEPS = { trayStep: ['tray', 0.9, 4], sweepStep: ['sweep', 1.8, 2], mopStep: ['mop', 1.8, 2] };
    function stepMotion(c, id) {
        var A = STEPS[id], M = c && c.M; if (!A || !M || M.MOTIONS[id]) return id;
        var make = function (T, side) {
            var src = T && T[A[0]]; if (!src || !src.at) return null;
            return { name: src.name + '（走）', len: A[1], at: function (t) {
                var p = src.at(t), h = (t / 0.45) % 1, step = (t / 0.9) % 1 < 0.5 ? 0 : 1, up = Math.sin(Math.PI * h), sw = Math.sin(Math.PI * 2 * t / 0.9);
                p.plant = true; p.body.dy = (p.body.dy || 0) - A[2] * up; p.fists.forEach(function (f) { if (A[0] === 'tray') f.y -= A[2] * 0.7 * up; });
                if (side) { p.feet[0].dx = -8 * sw; p.feet[0].dy = -4 * Math.max(0, sw) * up; p.feet[1].dx = 8 * sw; p.feet[1].dy = -4 * Math.max(0, -sw) * up; }
                else { p.feet[step].dy = -7 * up; p.feet[step].dx = (step ? 1 : -1) * 1.5 * up; }
                return p;
            } };
        };
        var f = make(M.MOTIONS, false), s = make(M.SIDE_MOTIONS, true); if (f) M.MOTIONS[id] = f; if (s) M.SIDE_MOTIONS[id] = s;
        return id;
    }
    function installAction(c, id, opt) {
        var A = ACTIONS[id], M = c && c.M; if (!A || !M) return null;
        opt = opt || {};
        var hand = opt.hand || 1, key = 'rf_' + id + (A.keysBack ? (hand > 0 ? '_r4' : '_l4') : '');
        if (M.MOTIONS[key]) return key;
        // 背面那份：背面＝正面姿勢左右翻著畫 → 畫面右手＝fists[0]、畫面左手＝fists[1]，往畫面某邊移＝正面座標的 dx 反過來
        var backKeys = A.keysBack ? A.keysBack.map(function (k) {
            var q = Object.assign({}, k);
            if (k.fists && A.backBoth) { q.fists = [0, 1].map(function (i) { var f = k.fists[i] ? Object.assign({}, k.fists[i]) : {}; if (f.dx != null) f.dx = -f.dx; return f; }); }   // 兩隻手都照寫（畫面方向）
            else if (k.fists) { var f0 = k.fists[0] ? Object.assign({}, k.fists[0]) : {}; if (f0.dx != null) f0.dx = -f0.dx * hand; var arr = [{}, {}]; arr[hand > 0 ? 0 : 1] = f0; q.fists = arr; }
            return q;
        }) : null;
        var n = function (o, k, d) { return o && isFinite(+o[k]) ? +o[k] : d; };
        var make = function (side) {
            return { name: A.name, len: A.len, at: function (t) {
                var p = side ? M.restSide() : M.rest(), u = Math.max(0, Math.min(0.9999, t / A.len)), K = side || !backKeys ? A.keys : backKeys;
                var V = function (path, k, d) { return _sampleOnce(K, u, function (q) { return n(path(q), k, d); }); };
                var bo = function (q) { return q.body; }, he = function (q) { return q.head; };
                p.plant = true;
                p.body.dy += V(bo, 'dy', 0); p.body.rot = (p.body.rot || 0) + V(bo, 'rot', 0);
                p.head.dy += V(he, 'dy', 0); p.head.rot = (p.head.rot || 0) + V(he, 'rot', 0);
                p.fists.forEach(function (f, i) {
                    var fi = function (q) { return q.fists && q.fists[i]; };
                    f.x += V(fi, 'dx', 0); f.y += V(fi, 'dy', 0); f.rot = (f.rot || 0) + V(fi, 'rot', 0);
                });
                // 腳（A.feet:true 才動；同衣櫥走路的 feet[i].dx/dy，dy 負＝抬起來）：舞步交叉、抬腳用
                if (A.feet && p.feet) p.feet.forEach(function (f, i) {
                    var fo = function (q) { return q.feet && q.feet[i]; };
                    f.dx += V(fo, 'dx', 0); f.dy += V(fo, 'dy', 0);
                });
                if (!side && backKeys && A.foreBack && u >= A.foreBack[0] && u <= A.foreBack[1]) p.fists[hand > 0 ? 0 : 1].fore = true;
                if (!side && backKeys && A.foreBoth && u >= A.foreBoth[0] && u <= A.foreBoth[1]) { p.fists[0].fore = true; p.fists[1].fore = true; }
                // 手黏到嘴前面（刷牙）：側面近手 fists[0] 往「嘴＋mouthOff」那點靠，toMouth＝靠多少
                if (side && A.toMouth && M.mouthAt) {
                    var wM = _sampleOnce(A.toMouth, u, function (q) { return q.v; });
                    if (wM > 0.001) { var mo = M.mouthAt('side', p), off = A.mouthOff || [-30, 8], fM = p.fists[0]; fM.x += (mo.x + off[0] - fM.x) * wM; fM.y += (mo.y + off[1] - fM.y) * wM; fM.rot = (fM.rot || 0) * (1 - wM); }
                }
                // 搓手：兩隻手一上一下；甩手：兩隻一起快速上下（只在那段、頭尾淡進淡出）
                [['rub', -1], ['shake', 1]].forEach(function (rs) {
                    var R = A[rs[0]]; if (!R || u < R.u0 || u > R.u1) return;
                    var ramp = Math.min(1, (u - R.u0) / 0.03, (R.u1 - u) / 0.03), s = Math.sin(Math.PI * 2 * R.hz * t) * R.amp * ramp;
                    p.fists[0].y += s; p.fists[1].y += s * rs[1];
                    if (rs[0] === 'rub') { p.fists[0].x += s * 0.4; p.fists[1].x += s * 0.4; }
                });
                // 滑手機：近手（拿手機那隻）拇指點點點＝小小快速上下
                if (A.tap && u >= A.tap.u0 && u <= A.tap.u1) p.fists[0].y += Math.max(0, Math.sin(Math.PI * 2 * A.tap.hz * t)) * A.tap.amp;
                // 切菜：拿刀那隻一下一下往上抬再剁下去（側面＝近手；背面＝照 hand 那隻）
                if (A.chop && u >= A.chop.u0 && u <= A.chop.u1) {
                    var cr = Math.min(1, (u - A.chop.u0) / 0.03, (A.chop.u1 - u) / 0.03), ci = side || !backKeys ? 0 : (hand > 0 ? 0 : 1);
                    p.fists[ci].y -= Math.abs(Math.sin(Math.PI * A.chop.hz * t)) * A.chop.amp * cr;
                }
                // 走路那幾段（move 正在變）：身體上下小跳兩步，不要整個人平平滑過去
                if (A.move) {
                    for (var mi = 0; mi < A.move.length - 1; mi++) {
                        var m0 = A.move[mi], m1 = A.move[mi + 1];
                        if (m0.v !== m1.v && u > m0.t && u < m1.t) { var bob = Math.abs(Math.sin((u - m0.t) / (m1.t - m0.t) * Math.PI * 2)) * 4; p.body.dy -= bob; p.head.dy -= bob; }
                    }
                }
                // 攪拌：握湯杓那隻手在原地畫小圈（側面＝fists[0]；背面＝照 hand 那隻、左右跟著翻）
                if (A.stir) {
                    var s = A.stir, an = actionStir(id, t);
                    if (an != null) {
                        var ramp = Math.min(1, (u - s.u0) / 0.03, (s.u1 - u) / 0.03);
                        var fi2 = side || !backKeys ? 0 : (hand > 0 ? 0 : 1), sgx = side || !backKeys ? 1 : -hand;
                        p.fists[fi2].x += sgx * s.rx * Math.cos(an) * ramp; p.fists[fi2].y += s.ry * Math.sin(an) * ramp;
                    }
                }
                // 坐下（sitChair）：衣櫥坐姿 p.sit＋坐好往下 8（跟「坐下（側面）」一樣）、落座壓一下、坐著呼吸；手：大腿上 ↔ 桌上（衣櫥 tableSpot）
                if (A.sit) {
                    var ss = _sampleOnce(A.sit, u, function (q) { return q.v; }), hd = A.hands ? _sampleOnce(A.hands, u, function (q) { return q.v; }) : 0, br = Math.sin(Math.PI * 2 * t / 2.4);
                    p.sit = ss; p.body.dy += 8 * ss;
                    p.body.sy = (p.body.sy || 1) + 0.02 * br * ss; p.body.sx = (p.body.sx || 1) - 0.015 * br * ss;
                    if (A.land && u >= A.land[0] && u <= A.land[1]) { var ld = Math.sin(Math.PI * (u - A.land[0]) / (A.land[1] - A.land[0])); p.body.sy -= 0.05 * ld; p.body.sx += 0.04 * ld; }
                    p.fists.forEach(function (f, i) {
                        var lx = f.x - (side ? 12 : 0) * ss, ly = f.y - 16 * ss, rr = side ? -10 : (i ? 1 : -1) * 8;
                        f.x = lx; f.y = ly; f.rot = (f.rot || 0) + rr * ss;
                        if (hd > 0 && M.tableSpot && M.TABLE_SPOTS) {
                            var q = M.tableSpot(side ? 'side' : 'front', M.TABLE_SPOTS.hands[side ? 1 - i : i]);
                            f.x = lx + (q.x - lx) * hd; f.y = ly + (q.y + 0.4 * br - ly) * hd;
                        }
                    });
                }
                return p;
            } };
        };
        M.MOTIONS[key] = make(false); M.SIDE_MOTIONS[key] = make(true);
        return key;
    }
    // 🧍 站著的人（腳底中心對到地上 (x,z)，大小照房間鏡頭在那一點的人高）；mirror＝左右翻（臉朝右的側面）；p.front＝要蓋在人前面的前景（像打開的近側櫃門），拳頭另補畫在最上面
    function personStanding(room, x, z, p) {
        var H = p.personH || 1.7 * 135 / 200, fb = p.box, a = room.project(x, 0, z), h = room.project(x, H, z);
        var k = Math.round((a[1] - h[1]) / (fb.h - 16) * 10000) / 10000, footY = fb.y + fb.h - 8, cx = fb.x + fb.w / 2;
        var tr = 'translate(' + _f(a[0]) + ' ' + _f(a[1]) + ') scale(' + (p.mirror ? -k : k) + ' ' + k + ') translate(' + _f(-cx) + ' ' + _f(-footY) + ')';
        var out = '<g class="rf-person" transform="' + tr + '">' + p.inner + '</g>';
        if (p.front) {
            var ni = p.inner.lastIndexOf('<g data-mochi="fist-left"');
            out += p.front + (ni >= 0 ? '<g class="rf-person-hand" transform="' + tr + '">' + p.inner.slice(ni) + '</g>' : '');
        }
        return out;
    }

    // 把家具插進房間那張 SVG（插在最後，蓋在地板和前緣上）。後面的先畫、前面的後畫，前面的家具才會擋住後面的
    function compose(room, items) {
        var list = (items || []).slice().sort(function (a, b) { return (b.depth || 0) - (a.depth || 0); });
        var add = list.map(function (it) { return it.svg; }).join('');
        return room.svg.replace(/<\/svg>\s*$/, add + '</svg>');
    }

    win.ROOM_FURNITURE = { _kit: { softBox: softBox, wallLine: wallLine, stackOrder: _stackOrder, shadowUnder: _shadowUnder, camDist: _camDist, shade: shade, hull: hull, polyD: _polyD }, personOnSpot: personOnSpot, wallArt: wallArt, wallPoster: wallPoster, wallShelf: wallShelf, decorateFrame: decorateFrame, actionSeat: actionSeat, personSeated: personSeated, ACTIONS: ACTIONS, actionSpot: actionSpot, actionStir: actionStir, installAction: installAction, stepMotion: stepMotion, actionDoor: actionDoor, actionExpr: actionExpr, personStanding: personStanding, turnFrame: turnFrame, compose: compose, isSmall: isSmall, PLACES: ['backLeft', 'backRight', 'leftWall', 'rightWall'] };
    win.ROOM_FURNITURE.wetDrips = wetDrips;

    // ── 核心與房間檔的分工：各房間的家具和動作在 os_room_kit_<房間>.js，這支是核心（投影、畫法工具、動作播放、各房間都用的）
    //   房間檔用 ROOM_FURNITURE._core 借核心的工具，用 RF.xxx = … 把自己的家具接上；載入順序（由外面的載入清單負責）：核心 → 臥室 → 廚房 → 浴室 → 客廳 → 陽台
    var _rfCore = { S: _rfState, parts: {}, _f: _f, roundPath: roundPath, hull: hull, shade: shade, frameOf: frameOf, turnFrame: turnFrame, box: box, facesCam: facesCam, frontPart: frontPart, boxOrder: boxOrder, slab: slab, _polyD: _polyD, tone: tone, personOnSpot: personOnSpot, _camDist: _camDist, _endCollect: _endCollect, isSmall: isSmall, wallFrame: wallFrame, cyl: cyl, ACTIONS: ACTIONS, _sampleOnce: _sampleOnce, wallLine: wallLine, _shadowUnder: _shadowUnder, _F0: _F0, slantLeg: slantLeg, actionStir: actionStir, personSeated: personSeated, softBox: softBox, _stackOrder: _stackOrder };
    win.ROOM_FURNITURE._core = _rfCore;
    // 手上拿的東西（新動作要畫道具）：房間檔用 RF.addDecorator(fn) 接，fn(c, id, t, svg, view, extra) 回傳新的 svg，排在原本那些之後
    var _decorators = [];
    win.ROOM_FURNITURE.decorateFrame = function (c, id, t, svg, view) {
        svg = decorateFrame.apply(null, arguments);
        for (var i = 0; i < _decorators.length; i++) svg = _decorators[i](c, id, t, svg, view, arguments[5]);
        return svg;
    };
    win.ROOM_FURNITURE.addDecorator = function (fn) { _decorators.push(fn); };
    // 房間檔全部到齊：五間房檔各自載完呼叫 _core.done(名字)，五間都到齊後 ready 才 resolve（動態載入的頁面要等這個；一般 <script> 依序載的頁面，核心後面的程式跑之前就到齊了）
    var _readyFn = null, _ROOM_FILES = ["os_room_kit_bedroom.js","os_room_kit_kitchen.js","os_room_kit_bath.js","os_room_kit_living.js","os_room_kit_balcony.js"];
    win.ROOM_FURNITURE.ready = new Promise(function (res) { _readyFn = res; });
    _rfCore.done = function (name) { _rfCore.parts[name] = true; if (Object.keys(_rfCore.parts).length >= _ROOM_FILES.length && _readyFn) _readyFn(win.ROOM_FURNITURE); };
})();
