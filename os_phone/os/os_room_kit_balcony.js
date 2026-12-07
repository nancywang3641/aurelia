// ----------------------------------------------------------------
// [檔案] os_room_kit_balcony.js（陽台的房間和家具）
// 需先載 os_room_kit.js（核心）再載這支；用到核心的投影、畫法工具和動作播放。
// 放什麼：dressBalcony（木棧板地板＋後面欄杆＋欄杆外的外景＋側牆落地窗）、晾衣架、洗衣機、洗衣籃，和晾衣服、洗衣服的動作。
// ----------------------------------------------------------------
(function () {
    'use strict';
    var win = window;
    var RF = win.ROOM_FURNITURE, _rfCore = RF && RF._core;
    if (!_rfCore) { console.warn('[os_room_kit_balcony.js] 要先載 os_room_kit.js（核心）'); return; }
    if (_rfCore.parts.balcony) return;
    var _rfState = _rfCore.S, _f = _rfCore._f, roundPath = _rfCore.roundPath, shade = _rfCore.shade, _polyD = _rfCore._polyD,
        box = _rfCore.box, cyl = _rfCore.cyl, tone = _rfCore.tone, _camDist = _rfCore._camDist, _endCollect = _rfCore._endCollect, _F0 = _rfCore._F0, turnFrame = _rfCore.turnFrame;

    // 陽台裝修：橫長的淺房間，鏡頭從屋裡這側看出去：
    //   後牆拿掉換成短欄杆（欄杆外是外景）、地板換木棧板、一面側牆開落地窗通回屋裡；前面那道矮牆照舊（closedFront）。
    //   房間（os_room_svg 正式碼）不改 → 跟 dressBathroom 一樣把房間 SVG 改一份回傳：
    //   ① 拿掉後牆和後牆頂（第一個 gRim、gBack 那兩塊），原位放外景（之後可換成圖片 opt.outside）；
    //   ② 兩面側牆往後補到樓板後緣（z iB～d：原本是後牆厚度那截）；
    //   ③ 木棧板插在地板裁切群組裡，後牆那截地板另外補；
    //   ④ 地板群組之後：欄杆 → 落地窗（窗比欄杆近鏡頭，後畫）。這些都在房間底圖裡，家具和人一律畫在它們前面。
    // 前緣那段（最後一個 </g> 之後）原封不動：呼叫端 composeAll 切最後一個 </g> 之後當前牆，欄杆和落地窗一定要包在 <g> 裡，不然會被當成前牆畫到人前面。
    //   opt：railH 扶手頂高（0.36）、glass 落地窗在哪面牆（'leftWall'／'rightWall'／false）、outside 外景圖片網址、colors。
    // 回傳多 balcony.up＝落地窗、外景比牆高，畫面上緣要多留幾 px（呼叫端 drawRoom 用）。
    function dressBalcony(room, opt) {
        opt = opt || {};
        var D = room.dims, L = -D.w / 2, R = D.w / 2, iL = D.iL, iR = D.iR, iB = D.iB, BD = D.d, WH = D.wallH;
        var RH = opt.railH != null ? +opt.railH : 0.36, ZR = (iB + BD) / 2, glass = opt.glass === undefined ? 'leftWall' : opt.glass;
        var C = Object.assign({ deckBack: '#c99a68', deckFront: '#e4be90', deckLine: '#a5774a', rail: '#b7cba8', railEdge: '#7f9873', wood: '#d9a26b', woodTop: '#e8c597', woodEdge: '#a5774a',
            skyTop: '#a9d3ea', skyBot: '#e8f3f1', far: '#c9dcc0', near: '#a9c49a', frame: '#f6efe2', frameEdge: '#bcae95', inWall: '#e3d5bf', inFloor: '#c79b6c', glass: '#cfe6ef' }, opt.colors || {});
        var svg = room.svg;
        var mBack = svg.match(/<path d="[^"]*" fill="url\(#gBack(k\d+)\)"\/>/), mRimB = svg.match(/<path d="[^"]*" fill="url\(#gRim(k\d+)\)"\/>/);
        var mA = svg.match(/<rect x="0" y="0" width="[^"]*" height="[^"]*" fill="url\(#gAO/), iG = svg.indexOf('<g clip-path="url(#clipFloor');
        if (!mBack || !mRimB || !mA || iG < 0 || mRimB.index > mBack.index) return room;   // 房間 SVG 長得不一樣了：不改
        var UID = mBack[1], pxm = room.personH / 1.7, id = 'rfbl' + (++_rfState.UIDN), vb = room.viewBox;
        function S(x, y, z) { return room.project(x, y, z); }
        function ln(a, b, col, w, op) { return '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + col + '" stroke-width="' + _f(w) + '"' + (op != null ? ' stroke-opacity="' + op + '"' : '') + ' stroke-linecap="round"/>'; }
        var lw = Math.max(1, pxm * 0.006), sw = Math.max(0.8, pxm * 0.005);
        function clipAll(s, cid) { return s.replace(/<(rect|path|line|ellipse|image) /g, '<$1 clip-path="url(#' + cid + ')" '); }

        // ── 落地窗的範圍（先算，外景頂要對齊它）
        var GW = 0.76, GH = 1.32, TOP = 0.06, J = 0.05, gz1 = iB - 0.06, gz0 = gz1 - GW;
        var gx = glass === 'rightWall' ? iR - 0.004 : iL + 0.004;
        function G(z, y) { return S(gx, y, z); }
        var minY = 1e9;
        if (glass) [gz0, gz1].forEach(function (z) { minY = Math.min(minY, G(z, GH + TOP)[1]); });

        // ── ① 外景：後牆的位置往上一大片（天空、雲、遠山樹影；有 opt.outside 就貼圖片）
        var bl = S(L, WH, BD), br = S(R, WH, BD), skyBot = S(0, 0, BD)[1] + 4;
        var skyTop = Math.min(minY, S(0, 1.1, BD)[1]) - 6, sx0 = bl[0], sx1 = br[0];
        var skyQ = [[sx0, skyTop], [sx1, skyTop], [sx1, skyBot], [sx0, skyBot]];
        var sky = '<defs><linearGradient id="' + id + 's" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + C.skyTop + '"/><stop offset="1" stop-color="' + C.skyBot + '"/></linearGradient>'
            + '<clipPath id="' + id + 'k"><path d="' + roundPath(skyQ, pxm * 0.08) + '"/></clipPath></defs>';
        var out = '<rect x="' + _f(sx0) + '" y="' + _f(skyTop) + '" width="' + _f(sx1 - sx0) + '" height="' + _f(skyBot - skyTop) + '" fill="url(#' + id + 's)"/>';
        if (opt.outside) out += '<image href="' + String(opt.outside).replace(/"/g, '&quot;') + '" x="' + _f(sx0) + '" y="' + _f(skyTop) + '" width="' + _f(sx1 - sx0) + '" height="' + _f(skyBot - skyTop) + '" preserveAspectRatio="xMidYMid slice"/>';
        else {
            var sw0 = sx1 - sx0, hy = S(0, RH * 0.75, BD)[1];   // 地平線大約在扶手下面一點
            [[0.2, 0.18, 0.09], [0.62, 0.1, 0.07], [0.85, 0.3, 0.05]].forEach(function (c) {
                var cx = sx0 + sw0 * c[0], cy = skyTop + (hy - skyTop) * c[1], r = sw0 * c[2];
                out += '<ellipse cx="' + _f(cx) + '" cy="' + _f(cy) + '" rx="' + _f(r) + '" ry="' + _f(r * 0.32) + '" fill="#fff" opacity="0.75"/>';
                out += '<ellipse cx="' + _f(cx + r * 0.35) + '" cy="' + _f(cy - r * 0.16) + '" rx="' + _f(r * 0.5) + '" ry="' + _f(r * 0.3) + '" fill="#fff" opacity="0.75"/>';
            });
            var far = 'M ' + _f(sx0) + ' ' + _f(skyBot), near = far, n = 14;
            for (var i = 0; i <= n; i++) { var x = sx0 + sw0 * i / n; far += ' L ' + _f(x) + ' ' + _f(hy - (Math.sin(i * 1.7) * 0.5 + 0.9) * pxm * 0.09); near += ' L ' + _f(x) + ' ' + _f(hy + pxm * 0.02 - (Math.abs(Math.sin(i * 2.3 + 1)) * 0.8 + 0.3) * pxm * 0.07); }
            out += '<path d="' + far + ' L ' + _f(sx1) + ' ' + _f(skyBot) + ' Z" fill="' + C.far + '"/>';
            out += '<path d="' + near + ' L ' + _f(sx1) + ' ' + _f(skyBot) + ' Z" fill="' + C.near + '"/>';
        }
        sky += clipAll(out, id + 'k');

        // ── ② 側牆往後補到樓板後緣（內面＋牆頂）
        var sideExt = '';
        [[iL, L, 'gSideL'], [iR, R, 'gSideR']].forEach(function (s) {
            sideExt += '<path d="' + _polyD([S(s[0], 0, iB - 0.01), S(s[0], 0, BD), S(s[0], WH, BD), S(s[0], WH, iB - 0.01)]) + '" fill="url(#' + s[2] + UID + ')"/>';
            sideExt += '<path d="' + roundPath([S(s[0], WH, iB - 0.01), S(s[0], WH, BD), S(s[1], WH, BD), S(s[1], WH, iB - 0.01)], 4) + '" fill="url(#gRim' + UID + ')"/>';
        });

        // ── ③ 木棧板：板子沿著寬（左右）走，一條 0.12；接縫錯開（每排起點不同）。從樓板前緣排到後緣
        var B = 0.12, BL = 0.9, yB = S(0, 0, BD)[1], yF = S(0, 0, 0)[1], rows = '', seams = '', joints = '', k = 0;
        for (var z1 = BD; z1 > 0.001; z1 -= B, k++) {
            var z0 = Math.max(0, z1 - B);
            if (k % 2) rows += '<path d="' + _polyD([S(L, 0, z0), S(R, 0, z0), S(R, 0, z1), S(L, 0, z1)]) + '" fill="#fff" opacity="0.07"/>';
            if (z0 > 0.001) seams += ln(S(L - 1, 0, z0), S(R + 1, 0, z0), C.deckLine, lw * 1.3, 0.5);
            for (var jx = iL + ((k * 0.37) % BL); jx < iR - 0.05; jx += BL) if (jx > iL + 0.05) joints += ln(S(jx, 0, z0 + 0.008), S(jx, 0, z1 - 0.008), C.deckLine, lw, 0.38);
        }
        var grad = '<defs><linearGradient id="' + id + 'd" gradientUnits="userSpaceOnUse" x1="0" y1="' + _f(yB) + '" x2="0" y2="' + _f(yF) + '"><stop offset="0" stop-color="' + C.deckBack + '"/><stop offset="1" stop-color="' + C.deckFront + '"/></linearGradient></defs>';
        var deck = '<rect x="0" y="0" width="' + vb[0] + '" height="' + vb[1] + '" fill="url(#' + id + 'd)"/>' + rows + seams + joints;
        var floorIns = grad + deck;

        // ── ④ 欄杆（後牆那截）：底下補木棧板 → 細直條 → 下橫條 → 兩頭方柱 → 扶手
        var bk = '', band = [S(iL, 0, iB - 0.005), S(iR, 0, iB - 0.005), S(iR, 0, BD), S(iL, 0, BD)];
        bk += '<clipPath id="' + id + 'c"><path d="' + _polyD(band) + '"/></clipPath>';
        bk += clipAll(deck + '<path d="' + _polyD([S(iL, 0, ZR - 0.07), S(iR, 0, ZR - 0.07), S(iR, 0, ZR + 0.04), S(iL, 0, ZR + 0.04)]) + '" fill="#4a3020" opacity="0.10"/>', id + 'c');
        bk += ln(S(iL, 0, BD - 0.003), S(iR, 0, BD - 0.003), shade(C.deckBack, -0.25), lw * 1.2, 0.7);
        var HW = 0.022, HT = 0.03;
        function face(x0, x1, y0, y1, z, fill, edge, r) { return '<path d="' + roundPath([S(x0, y1, z), S(x1, y1, z), S(x1, y0, z), S(x0, y0, z)], r == null ? pxm * 0.006 : r) + '" fill="' + fill + '" stroke="' + edge + '" stroke-width="' + _f(sw) + '"/>'; }
        var x0 = iL + 0.024, x1 = iR - 0.024, nb = Math.max(2, Math.round((x1 - x0) / 0.1)), bw = 0.009;
        for (var b = 1; b < nb; b++) { var bx = x0 + (x1 - x0) * b / nb; bk += face(bx - bw, bx + bw, 0.0, RH - HT + 0.002, ZR, C.rail, C.railEdge, pxm * 0.008); }
        bk += face(x0, x1, 0.045, 0.07, ZR - 0.004, C.rail, C.railEdge);
        [x0, x1].forEach(function (px) { bk += face(px - 0.022, px + 0.022, 0.0, RH, ZR - 0.006, C.rail, C.railEdge, pxm * 0.01); });
        bk += '<path d="' + roundPath([S(iL + 0.005, RH, ZR + HW), S(iR - 0.005, RH, ZR + HW), S(iR - 0.005, RH, ZR - HW), S(iL + 0.005, RH, ZR - HW)], pxm * 0.012) + '" fill="' + C.woodTop + '" stroke="' + C.woodEdge + '" stroke-width="' + _f(sw) + '"/>';
        bk += face(iL + 0.005, iR - 0.005, RH - HT, RH, ZR - HW, C.wood, C.woodEdge, pxm * 0.01);
        bk += ln(S(iL + 0.03, RH - 0.004, ZR - HW - 0.001), S(iR - 0.03, RH - 0.004, ZR - HW - 0.001), shade(C.woodTop, 0.3), lw, 0.6);

        // ── ⑤ 落地窗（側牆、靠後）：門洞跟房門一樣 1.32 高＋門楣（比牆高）；窗後是屋裡（牆色＋地板色），兩片玻璃一片拉開一點
        var gl = '';
        if (glass) {
            var a0 = gz0 + J, a1 = gz1 - J, mid = (a0 + a1) / 2;
            function gq(z0, z1, y0, y1) { return [G(z0, y1), G(z1, y1), G(z1, y0), G(z0, y0)]; }
            gl += '<path d="' + _polyD([S(gx, 0.001, gz0), S(gx, 0.001, gz1), S(gx + (gx < 0 ? 0.05 : -0.05), 0.001, gz1), S(gx + (gx < 0 ? 0.05 : -0.05), 0.001, gz0)]) + '" fill="#d9d4ca" stroke="' + C.frameEdge + '" stroke-width="' + _f(sw) + '"/>';   // 地上的滑軌
            gl += '<path d="' + _polyD(gq(a0, a1, 0.02, GH)) + '" fill="' + C.inWall + '"/>';
            gl += '<path d="' + _polyD(gq(a0, a1, 0.02, 0.16)) + '" fill="' + C.inFloor + '"/>';
            gl += '<path d="' + _polyD(gq(a0, a1, 0.02, GH)) + '" fill="' + C.glass + '" opacity="0.45"/>';
            [[0.18, 0.35], [0.28, 0.12], [0.62, 0.3]].forEach(function (h) {   // 玻璃反光：斜斜幾條白
                var za = a0 + (a1 - a0) * h[0], dz = (a1 - a0) * h[1] * 0.5;
                gl += '<path d="' + _polyD([G(za, GH * 0.86), G(za + dz, GH * 0.86), G(za + dz - 0.12, GH * 0.38), G(za - 0.12, GH * 0.38)]) + '" fill="#fff" opacity="0.28"/>';
            });
            gl += face2(a0, mid + 0.012, 0.02, 0.05) + face2(mid - 0.012, a1, 0.02, 0.05);   // 兩片窗的下框
            gl += face2(mid - 0.014, mid + 0.01, 0.02, GH) + face2(mid + 0.004, mid + 0.028, 0.02, GH);   // 中間兩條直框（一前一後錯開＝拉門）
            var hz = mid + 0.05;
            gl += '<path d="' + roundPath(gq(hz - 0.008, hz + 0.008, 0.5, 0.66), pxm * 0.008) + '" fill="#b9c2c6" stroke="#8d979b" stroke-width="' + _f(sw) + '"/>';
            gl += face2(gz0, gz0 + J, 0, GH) + face2(gz1 - J, gz1, 0, GH) + face2(gz0 - 0.02, gz1 + 0.02, GH, GH + TOP);   // 門框兩邊＋門楣
        }
        function face2(z0, z1, y0, y1) { return '<path d="' + roundPath([G(z0, y1), G(z1, y1), G(z1, y0), G(z0, y0)], pxm * 0.008) + '" fill="' + C.frame + '" stroke="' + C.frameEdge + '" stroke-width="' + _f(sw) + '"/>'; }

        // 拼回去（照位置由後往前改，前面的 index 才不會跑掉）
        var gEnd = svg.indexOf('</g>', iG) + 4;
        svg = svg.slice(0, gEnd) + '<g class="rf-balcony-back">' + bk + gl + '</g>' + svg.slice(gEnd);
        svg = svg.slice(0, mA.index) + floorIns + svg.slice(mA.index);
        svg = svg.slice(0, iG) + sideExt + svg.slice(iG);
        svg = svg.slice(0, mBack.index) + svg.slice(mBack.index + mBack[0].length);
        svg = svg.slice(0, mRimB.index) + sky + svg.slice(mRimB.index + mRimB[0].length);
        var up = Math.max(0, 12 - Math.min(skyTop, minY));
        return Object.assign({}, room, { svg: svg, balcony: { railZ: ZR, railH: RH, glass: glass, up: up } });
    }

    // 晾衣架（落地）：兩支立柱（圓底座）＋一根橫桿（金屬色跟毛巾架同一套）。桿高 0.78（小人 1.15，舉手搆得到）、桿長 0.84。
    // 衣服照真實晾法：垂直桿子、一件一件排成一排。每件是一片薄片，立在桿子上某一點（u）、片面垂直桿子，照房間鏡頭投影。
    //   預設 opt.rot 25（度）＝桿子斜斜的：桿子前後走（90）從鏡頭看會縮成一條線、衣服全疊在一起；桿子平行欄杆（0）衣服只剩側邊一條。轉成別的角度衣服跟著轉。
    //   前後順序：柱子、每件衣服都照離鏡頭遠近排（遠的先畫），橫桿畫在所有衣服之前（勾子再勾過它）。
    // opt.clothes:false＝空架子（晾衣服動作用）；opt.at＝擺哪（預設陽台中間偏右）；opt.colors 換色。
    //   spots.hang＝晾衣服站哪（架子靠鏡頭那一側 0.34、臉朝架子；站另一側會被衣服擋住）。
    function dryingRack(room, opt) {
        opt = opt || {};
        var D = room.dims, at = opt.at || { x: 0.35, z: (D.iF + D.iB) / 2 };
        var F = turnFrame(_F0, at.x, at.z, (opt.rot == null ? 25 : opt.rot) * Math.PI / 180);
        var C = Object.assign({ metal: '#c4bdb3', shirt: '#c3dab4', shirt2: '#f2c4c4', shirt3: '#e8c597', towel: '#f6efe2', stripe: '#c3dab4', sock: '#f2c4c4', pin: '#d9a26b', hanger: '#d9a26b' }, opt.colors || {});
        var met = tone(C.metal, -0.4), pxm = room.personH / 1.7, id = 'rfdr' + (++_rfState.UIDN), g = '', clothes = opt.clothes !== false, cam = room.cam;
        var W = 0.84, HU = 0.41, H = 0.78, BR = 0.011, BY = H - BR, FL = 0.09, sw = Math.max(0.8, pxm * 0.006), k = 0.0024;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        function P(u, y, v) { return S(F.at(u, v || 0, y)); }
        function pd(pts) { return pts.map(function (q, i) { return (i ? 'L' : 'M') + _f(q[0]) + ' ' + _f(q[1]); }).join(' ') + ' Z'; }
        function dist(u) { var c = F.at(u, 0, BY); return Math.hypot(c[0] - cam[0], c[1] - cam[1], c[2] - cam[2]); }
        _rfState._collect = [];
        // 地上影子（底座兩團＋衣服底下一長條淡的）、圓底座
        g += '<defs><filter id="' + id + 'b" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.02) + '"/></filter></defs>';
        [-HU, HU].forEach(function (u) { g += '<path d="' + pd([P(u - FL, 0, -FL), P(u + FL, 0, -FL), P(u + FL, 0, FL), P(u - FL, 0, FL)]) + '" fill="#2b1a0c" opacity="0.16" filter="url(#' + id + 'b)"/>'; });
        if (clothes) g += '<path d="' + pd([P(-0.36, 0, -0.1), P(0.36, 0, -0.1), P(0.36, 0, 0.1), P(-0.36, 0, 0.1)]) + '" fill="#2b1a0c" opacity="0.08" filter="url(#' + id + 'b)"/>';
        [-HU, HU].sort(function (a, b) { return dist(b) - dist(a); }).forEach(function (u) {
            g += cyl(room, F, u, 0, 0.088, 0.08, 0, 0.022, met);
            g += cyl(room, F, u, 0, 0.026, 0.02, 0.022, 0.05, met);
        });
        // 一件一件的薄片：x＝橫過桿子（片面上左右）、y＝高度
        function Q(u, x, y) { return S(F.at(u, x, y)); }
        function hanger(u, ty) {   // 木衣架＋勾子（勾子在片面裡繞過桿子）
            var hg = tone(C.hanger, -0.4), o = '';
            o += '<path d="M' + [Q(u, -0.12, ty - 0.014), Q(u, 0, ty + 0.024), Q(u, 0.12, ty - 0.014)].map(function (q) { return _f(q[0]) + ' ' + _f(q[1]); }).join(' L') + '" fill="none" stroke="' + hg.edge + '" stroke-width="' + _f(sw * 2.4) + '" stroke-linejoin="round" stroke-linecap="round"/>';
            var a = Q(u, 0, ty + 0.024), b = Q(u, -0.004, BY + 0.016), c = Q(u, 0.006, BY + 0.03), d = Q(u, 0.02, BY + 0.012), e = Q(u, 0.016, BY - 0.004);
            o += '<path d="M' + _f(a[0]) + ' ' + _f(a[1]) + ' L' + _f(b[0]) + ' ' + _f(b[1]) + ' Q' + _f(c[0]) + ' ' + _f(c[1]) + ' ' + _f(d[0]) + ' ' + _f(d[1]) + ' L' + _f(e[0]) + ' ' + _f(e[1]) + '" fill="none" stroke="#9aa0a3" stroke-width="' + _f(sw * 1.4) + '" stroke-linecap="round"/>';
            return o;
        }
        var tee = [[-14, -2], [-40, 4], [-57, 27], [-45, 39], [-36, 31], [-36, 112], [36, 112], [36, 31], [45, 39], [57, 27], [40, 4], [14, -2], [0, 9]];
        function shirt(u, col) {
            var ty = BY - 0.062, sh = tone(col, -0.38), T = function (x, y) { return Q(u, x * k, ty - y * k); };
            var o = hanger(u, ty);
            o += '<path d="' + roundPath(tee.map(function (q) { return T(q[0], q[1]); }), pxm * 0.012) + '" fill="' + col + '" stroke="' + sh.edge + '" stroke-width="' + _f(sw) + '"/>';
            o += '<path d="M' + T(-14, -2).map(_f).join(' ') + ' Q' + T(0, 16).map(_f).join(' ') + ' ' + T(14, -2).map(_f).join(' ') + '" fill="none" stroke="' + sh.edge + '" stroke-width="' + _f(sw) + '"/>';
            o += '<path d="M' + T(-36, 100).map(_f).join(' ') + ' L' + T(36, 100).map(_f).join(' ') + '" stroke="' + sh.edge + '" stroke-width="' + _f(sw * 0.8) + '" stroke-opacity="0.45"/>';
            return o;
        }
        function towel(u) {   // 毛巾對折掛在衣架上：一片長方＋上面摺邊一條＋下緣兩條綠線
            var ty = BY - 0.062, tw = tone(C.towel, -0.38), T = function (x, y) { return Q(u, x * k, ty - y * k); };
            var o = hanger(u, ty);
            o += '<path d="' + roundPath([T(-46, -4), T(46, -4), T(46, 96), T(-46, 96)], pxm * 0.012) + '" fill="' + C.towel + '" stroke="' + tw.edge + '" stroke-width="' + _f(sw) + '"/>';
            o += '<path d="' + pd([T(-46, -4), T(46, -4), T(46, 12), T(-46, 12)]) + '" fill="#fff" opacity="0.4"/>';
            [76, 84].forEach(function (y) { o += '<path d="' + pd([T(-44, y), T(44, y), T(44, y + 4), T(-44, y + 4)]) + '" fill="' + C.stripe + '" opacity="0.9"/>'; });
            return o;
        }
        function sock(u, L) {   // 木夾子夾在桿上，腳尖朝 +x
            var sk = tone(C.sock, -0.38), top = BY - 0.004, o = '';
            var pts = [[-0.018, top], [0.018, top], [0.018, top - L + 0.03], [0.05, top - L + 0.022], [0.052, top - L], [-0.006, top - L], [-0.018, top - L + 0.02]];
            o += '<path d="' + roundPath(pts.map(function (q) { return Q(u, q[0], q[1]); }), pxm * 0.012) + '" fill="' + C.sock + '" stroke="' + sk.edge + '" stroke-width="' + _f(sw) + '"/>';
            o += '<path d="' + pd([Q(u, -0.018, top - 0.02), Q(u, 0.018, top - 0.02), Q(u, 0.018, top - 0.03), Q(u, -0.018, top - 0.03)]) + '" fill="#fff" opacity="0.55"/>';
            o += '<path d="' + roundPath([Q(u, -0.007, BY + 0.03), Q(u, 0.007, BY + 0.03), Q(u, 0.007, top - 0.03), Q(u, -0.007, top - 0.03)], pxm * 0.006) + '" fill="' + C.pin + '" stroke="' + tone(C.pin, -0.4).edge + '" stroke-width="' + _f(sw) + '"/>';
            return o;
        }
        // 柱子＋柱頂圓帽、每件衣服，照遠近排；橫桿最先（衣服的勾子勾過它）
        var list = [-HU, HU].map(function (u) { return { d: dist(u) + 0.001, svg: cyl(room, F, u, 0, 0.012, 0.012, 0.05, H + 0.01, met) + cyl(room, F, u, 0, 0.017, 0.017, H + 0.005, H + 0.025, met) }; });
        // 晾衣服（hangClothes）：中間那件綠 T 是晾上去的那件——opt.hold＝還在手上（架上不畫）；opt.one＝空架子晾過一件（只畫那件）
        var HANG_U = 0.01;
        if (clothes || opt.one) [[0.29, towel], [0.15, function (u) { return shirt(u, C.shirt2); }], [HANG_U, function (u) { return shirt(u, C.shirt); }], [-0.13, function (u) { return shirt(u, C.shirt3); }], [-0.26, function (u) { return sock(u, 0.11); }], [-0.32, function (u) { return sock(u, 0.1); }]]
            .filter(function (c) { return (clothes || c[0] === HANG_U) && !(opt.hold && c[0] === HANG_U); })
            .forEach(function (c) { list.push({ d: dist(c[0]), svg: c[1](c[0]) }); });
        g += box(room, F, -W / 2, W / 2, -BR, BR, BY - BR, BY + BR, met, { round: 0.01 });
        list.sort(function (a, b) { return b.d - a.d; }).forEach(function (e) { g += e.svg; });
        var fp = [F.at(-HU - FL, -FL, 0), F.at(HU + FL, -FL, 0), F.at(HU + FL, FL, 0), F.at(-HU - FL, FL, 0)].map(S);
        var hA = F.at(0, 0.34, 0), hB = F.at(0, -0.34, 0), hp = _camDist(room, hA) > _camDist(room, hB) ? hA : hB,   /* 晾衣服站架子後面、面向鏡頭（站前面背對鏡頭，大頭把架子和手整個擋住） */ fx = at.x - hp[0], fz = at.z - hp[2];
        var spots = { hang: Math.abs(fx) >= Math.abs(fz) ? { x: hp[0], z: hp[2], view: 'side', mirror: fx > 0 } : { x: hp[0], z: hp[2], view: fz > 0 ? 'back' : 'front', mirror: false } };
        var hq = F.at(0, hp === hA ? -0.5 : 0.5, 0); spots.out = { x: hq[0], z: hq[2] };   // 晾完走回架子靠鏡頭那側（站在架子後面不動，呼叫端照遠近排會把人排到架子前面）
        return { name: '晾衣架', size: { w: HU * 2 + FL * 2, l: FL * 2, h: H + 0.025 }, svg: '<g class="rf-dryrack" data-furniture="dryingRack">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(0, 0, 0)), boxes: _endCollect(), spots: spots, _frame: F };
    }

    RF.dryingRack = dryingRack;

    // 晾衣服（動作本體；走過去用共用段，站晾衣架 spots.hang）：彎腰從腳邊（洗衣籃）拿起一件 → 抱到胸前抖兩下 →
    //   舉到橫桿掛上去（shirtHang 那一下架上出現、手上沒了）→ 拍平 → 放手開心。shirtHeld＝手上有衣服那段（RF.shirtInHands 畫）。
    //   側面：臉朝左、dx 負＝往前、dy 負＝往上；fists[0] 近手、[1] 遠手。正面／背面照 keysBack（backBoth＝兩隻手對稱）。
    //   站位 spots.hang 在架子離鏡頭遠那側＝面向鏡頭晾，衣服在人前面（衣服是垂直桿子的薄片，從前面看很窄，擋不太到人）。
    var ACTIONS = _rfCore.ACTIONS;
    ACTIONS.hangClothes = { name: '晾衣服', len: 5.2, view: 'side', keys: [
        { t: 0 },
        { t: .10, body: { dy: 8 }, head: { rot: 8 }, fists: [{ dx: -34, dy: 26, rot: 20 }, { dx: -24, dy: 26, rot: 20 }] },      // 彎腰往腳邊拿
        { t: .18, body: { dy: 8 }, head: { rot: 8 }, fists: [{ dx: -34, dy: 26, rot: 20 }, { dx: -24, dy: 26, rot: 20 }] },
        { t: .28, fists: [{ dx: -30, dy: -34 }, { dx: -20, dy: -34 }], expr: 'happy' },                                          // 拿到胸前
        { t: .34, fists: [{ dx: -36, dy: -46, rot: -10 }, { dx: -26, dy: -46, rot: -10 }] },                                   // 抖一抖
        { t: .40, fists: [{ dx: -36, dy: -34, rot: 8 }, { dx: -26, dy: -34, rot: 8 }] },
        { t: .46, fists: [{ dx: -36, dy: -46, rot: -10 }, { dx: -26, dy: -46, rot: -10 }] },
        { t: .58, head: { rot: -8 }, fists: [{ dx: -44, dy: -72, rot: -20 }, { dx: -34, dy: -72, rot: -20 }] },              // 舉到橫桿（桿高 0.78＝小人下巴那邊）
        { t: .68, head: { rot: -8 }, fists: [{ dx: -44, dy: -72, rot: -20 }, { dx: -34, dy: -72, rot: -20 }] },
        { t: .76, head: { rot: -6 }, fists: [{ dx: -48, dy: -52, rot: -10 }, { dx: -38, dy: -52, rot: -10 }] },                // 往下拍平
        { t: .84, head: { rot: -6 }, fists: [{ dx: -48, dy: -40 }, { dx: -38, dy: -40 }] },
        { t: .92, expr: 'happy' },
        { t: 1, expr: 'happy' } ],
      keysBack: [
        { t: 0 },
        { t: .10, body: { dy: 8 }, fists: [{ dx: -26, dy: 24 }, { dx: 26, dy: 24 }] },
        { t: .18, body: { dy: 8 }, fists: [{ dx: -26, dy: 24 }, { dx: 26, dy: 24 }] },
        { t: .28, fists: [{ dx: -24, dy: -30 }, { dx: 24, dy: -30 }] },
        { t: .34, fists: [{ dx: -26, dy: -42 }, { dx: 26, dy: -42 }] },
        { t: .40, fists: [{ dx: -26, dy: -30 }, { dx: 26, dy: -30 }] },
        { t: .46, fists: [{ dx: -26, dy: -42 }, { dx: 26, dy: -42 }] },
        { t: .58, fists: [{ dx: -30, dy: -78 }, { dx: 30, dy: -78 }] },
        { t: .68, fists: [{ dx: -30, dy: -78 }, { dx: 30, dy: -78 }] },
        { t: .76, fists: [{ dx: -30, dy: -56 }, { dx: 30, dy: -56 }] },
        { t: .84, fists: [{ dx: -30, dy: -44 }, { dx: 30, dy: -44 }] },
        { t: .92 },
        { t: 1 } ],
      shirtHeld: [.16, .66], shirtHang: .66, backBoth: true };   // backBoth：正面／背面兩隻手都照寫（不然只有一隻會動）
    // 晾衣服這一刻：晾衣架要不要先藏中間那件（hold：拿起來之前和手上那段都藏，掛上去起才畫）
    function actionHang(id, t) {
        var A = ACTIONS[id]; if (!A) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { hold: u < A.shirtHang, held: u >= A.shirtHeld[0] && u < A.shirtHeld[1] };
    }
    // 手上那件 T 恤：兩隻拳頭中間往下垂（領口在拳頭那條線），照晾衣架同一個 T 恤輪廓縮小；插在 fist-left 前面＝被拳頭握著
    function shirtInHands(svg, col) {
        var re = /<g data-mochi="fist-(left|right)" transform="translate\(([-\d.]+) ([-\d.]+)\)/g, m, pts = [];
        while ((m = re.exec(svg))) pts.push([+m[2], +m[3]]);
        if (!pts.length) return svg;
        var cx = pts.reduce(function (a, q) { return a + q[0]; }, 0) / pts.length, cy = pts.reduce(function (a, q) { return a + q[1]; }, 0) / pts.length, k = 0.62;
        var tee = [[-14, -2], [-40, 4], [-57, 27], [-45, 39], [-36, 31], [-36, 112], [36, 112], [36, 31], [45, 39], [57, 27], [40, 4], [14, -2], [0, 9]];
        col = col || '#c3dab4'; var ed = shade(col, -0.38), T = function (q) { return [cx + q[0] * k, cy - 4 + q[1] * k]; };
        var g = '<g class="rf-shirt-held"><path d="' + roundPath(tee.map(T), 5) + '" fill="' + col + '" stroke="' + ed + '" stroke-width="2.2" stroke-linejoin="round"/>';
        var a = T([-14, -2]), b = T([0, 16]), c = T([14, -2]), d0 = T([-36, 100]), d1 = T([36, 100]);
        g += '<path d="M' + _f(a[0]) + ' ' + _f(a[1]) + ' Q' + _f(b[0]) + ' ' + _f(b[1]) + ' ' + _f(c[0]) + ' ' + _f(c[1]) + '" fill="none" stroke="' + ed + '" stroke-width="2"/>';
        g += '<path d="M' + _f(d0[0]) + ' ' + _f(d0[1]) + ' L' + _f(d1[0]) + ' ' + _f(d1[1]) + '" stroke="' + ed + '" stroke-width="1.6" stroke-opacity="0.45"/></g>';
        var at = svg.indexOf('<g data-mochi="fist-left"');
        return at < 0 ? svg + g : svg.slice(0, at) + g + svg.slice(at);
    }
    RF.actionHang = actionHang;
    RF.shirtInHands = shirtInHands;

    // 洗衣機（滾筒）：積木清單（os_room_blocks.js 的 BF.build 畫，呼叫端照房門那套用 blockItem 接，門會開）。
    //   小人尺寸：寬 0.44、深 0.42、高 0.48（廚房檯面 0.42，洗衣機略高）。奶油白機身＋淺一階的頂蓋、鼠尾草綠旋鈕和小螢幕、洗劑抽屜；
    //   正面一圈金屬門框＋淡藍玻璃（一起是門 D，門軸在左），門後一片灰色滾筒（開門看得到）。
    //   預設靠後面（滾筒門要正對鏡頭；靠側牆從鏡頭只看得到門的側邊、打開的門像倒在地上）。
    // 各層前後至少差 1.5～2 公分（積木規則：只差幾公釐的薄片會蓋成橫條）。
    function washerSpec(opt) {
        opt = opt || {};
        var c = Object.assign({ body: '#f6efe2', top: '#ede3d0', knob: '#c3dab4', screen: '#8fb39a', drawer: '#e6dac4', drum: '#8d979b', ring: '#c4bdb3', glass: '#b9d8e6', clothes: '#f2c4c4' }, opt.colors || {});
        return { name: '洗衣機', w: 0.44, d: 0.42, h: 0.48, place: opt.place || 'back', along: opt.along != null ? opt.along : 0.06,
            colors: c, doors: { D: { hinge: 'left', angle: 100 } }, hullLines: true,   // 外框用凸包（BF paint 的 hullLines），圓角邊才不會一顆一顆毛刺
            parts: [
                { shape: 'box', x: 0.22, z: 0.21, y: 0, w: 0.44, d: 0.42, h: 0.4, round: 0.3, color: 'body' },
                { shape: 'box', x: 0.22, z: 0.21, y: 0.4, w: 0.44, d: 0.42, h: 0.08, round: 0.3, color: 'top' },
                { shape: 'box', x: 0.085, z: 0.425, y: 0.418, w: 0.11, d: 0.03, h: 0.045, round: 0.3, color: 'drawer' },
                { shape: 'box', x: 0.235, z: 0.425, y: 0.422, w: 0.1, d: 0.03, h: 0.036, round: 0.3, color: 'screen' },
                { shape: 'cyl', axis: 'v', x: 0.36, z: 0.43, y: 0.415, w: 0.05, d: 0.04, h: 0.05, round: 0.5, color: 'knob' },
                { shape: 'cyl', axis: 'v', x: 0.22, z: 0.425, y: 0.1, w: 0.26, d: 0.02, h: 0.26, color: 'drum' },
                opt.clothes === false ? null : { shape: 'ball', x: 0.22, z: 0.43, y: 0.13, w: 0.16, d: 0.02, h: 0.09, color: 'clothes' },   // clothes:false＝滾筒是空的（洗衣服放進去之前）
                { shape: 'cyl', axis: 'v', x: 0.22, z: 0.452, y: 0.085, w: 0.29, d: 0.03, h: 0.29, round: 0.4, color: 'ring', door: 'D' },
                { shape: 'cyl', axis: 'v', x: 0.22, z: 0.472, y: 0.11, w: 0.23, d: 0.02, h: 0.24, round: 0.4, color: 'glass', door: 'D' },
                { shape: 'box', x: 0.345, z: 0.475, y: 0.195, w: 0.025, d: 0.03, h: 0.075, round: 0.5, color: 'ring', door: 'D', handle: true }
            ].filter(Boolean) };
    }

    RF.washerSpec = washerSpec;

    // 洗衣服（動作本體；走過去用共用段，站洗衣機 spots.use＝開門那個站位）：
    // 開門（門時間照 BF.doorSeg，跟積木開門同一套，拳頭由呼叫端 reachHandles 挪到把手）→ 彎腰從腳邊（洗衣籃）抱起一團 →
    //   抱到胸前 → 彎腰往前塞進滾筒（推兩下，loadIn 那一下滾筒裡出現、手上沒了）→ 關門 → 開心。
    //   （沒有按旋鈕：旋鈕在機身頂、側面站時整個被大頭擋住，伸手過去像摀嘴）
    //   側面：臉朝左（朝把手，滾筒在把手再過去）、dx 負＝往前、dy 正＝往下；fists[0] 近手、[1] 遠手。
    //   把手、滾筒都很低（0.23 公尺＝小人膝蓋），開關門都要彎腰。
    ACTIONS.loadWasher = { name: '洗衣服', len: 8.0, view: 'side', keys: [
        { t: 0 },
        { t: .03, body: { dy: 6 }, head: { rot: 6 }, fists: [{ dx: -30, dy: 30, rot: 10 }, { dx: -20, dy: 26 }] },               // 彎腰握把手開門
        { t: .17, body: { dy: 6 }, head: { rot: 6 }, fists: [{ dx: -30, dy: 30, rot: 10 }, { dx: -20, dy: 26 }] },
        { t: .21 },
        { t: .26, body: { dy: 9 }, head: { rot: 10 }, fists: [{ dx: -20, dy: 34, rot: 20 }, { dx: -10, dy: 34, rot: 20 }] },   // 彎腰往腳邊（洗衣籃）抱
        { t: .32, body: { dy: 9 }, head: { rot: 10 }, fists: [{ dx: -20, dy: 34, rot: 20 }, { dx: -10, dy: 34, rot: 20 }] },
        { t: .40, fists: [{ dx: -28, dy: -22 }, { dx: -18, dy: -22 }], expr: 'happy' },                                          // 抱到胸前
        { t: .46, fists: [{ dx: -28, dy: -22 }, { dx: -18, dy: -22 }] },
        { t: .53, body: { dy: 9 }, head: { rot: 8 }, fists: [{ dx: -48, dy: 26, rot: 10 }, { dx: -38, dy: 26, rot: 10 }] },     // 彎腰往前塞進滾筒
        { t: .57, body: { dy: 9 }, head: { rot: 8 }, fists: [{ dx: -56, dy: 28, rot: 10 }, { dx: -46, dy: 28, rot: 10 }] },
        { t: .60, body: { dy: 9 }, head: { rot: 8 }, fists: [{ dx: -46, dy: 26, rot: 10 }, { dx: -36, dy: 26, rot: 10 }] },
        { t: .63, body: { dy: 9 }, head: { rot: 8 }, fists: [{ dx: -56, dy: 28, rot: 10 }, { dx: -46, dy: 28, rot: 10 }] },
        { t: .66 },
        { t: .68, body: { dy: 6 }, head: { rot: 6 }, fists: [{ dx: -30, dy: 30, rot: 10 }, { dx: -20, dy: 26 }] },              // 彎腰關門
        { t: .81, body: { dy: 6 }, head: { rot: 6 }, fists: [{ dx: -30, dy: 30, rot: 10 }, { dx: -20, dy: 26 }] },
        { t: .87 },
        { t: .95, expr: 'happy' },
        { t: 1, expr: 'happy' } ],
      doorOpen: 0.5, doorClose: 5.6, picked: .30, loadIn: .60 };   // doorOpen／doorClose 是秒（BF.doorSeg 的事件時間）；其他是整段的幾成
    // 洗衣服這一刻：門開多少＋手要不要伸到把手（BF.doorSeg）、手上有沒有那團、滾筒裡有沒有、籃子空了沒、近手伸到籃子／滾筒多少
    function actionLaundry(id, t) {
        var A = ACTIONS[id], BF = win.BLOCK_FURNITURE; if (!A || !BF) return {};
        var u = Math.max(0, Math.min(1, t / A.len)), sm = function (x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
        var sg = BF.doorSeg([{ t: A.doorOpen, door: 'D', to: 1 }, { t: A.doorClose, door: 'D', to: 0 }], t, ['D']);
        // 近手伸到籃子／滾筒多少（呼叫端 reachHandles 把拳頭挪到那一點，手上那團跟著）：籃子和滾筒在哪看擺法，關鍵格寫死會伸錯地方。
        //   滾筒那段 w 在 1 和 0.78 之間來回＝往裡推兩下
        var pw = function (pts) { if (u <= pts[0][0] || u >= pts[pts.length - 1][0]) return 0; for (var i = 1; i < pts.length; i++) if (u <= pts[i][0]) { var a = pts[i - 1], b = pts[i]; return a[1] + (b[1] - a[1]) * sm((u - a[0]) / (b[0] - a[0])); } return 0; };
        var bw = pw([[.22, 0], [.27, 1], [.32, 1], [.38, 0]]), dw = pw([[.48, 0], [.53, 1], [.555, .78], [.58, 1], [.605, .78], [.63, 1], [.67, 0]]);
        return { open: sg.open, hand: sg.hand, held: u >= A.picked && u < A.loadIn, inDrum: u >= A.loadIn, picked: u >= A.picked,
            reach: bw > 0 ? { to: 'basket', w: bw } : dw > 0 ? { to: 'drum', w: dw } : null };
    }
    RF.WASHER_DRUM = [0.22, 0.44, 0.23];   // 滾筒口正中（積木座標）：洗衣服塞衣服手伸到這

    // 洗衣機運轉中：圓玻璃裡三團衣服跟著滾筒轉、往下掉（翻滾）＋泡泡，整台微微抖。
    // 不進積木清單：積木同一個樣子會快取成一張圖，每格都在轉的東西放進去就每格重算。這裡回傳疊在玻璃上的一層＋抖動位移，呼叫端包在洗衣機外面。
    // F＝洗衣機的積木座標（呼叫端 OBJS 的 frame）；玻璃正面 v 0.483、中心 (u 0.22, y 0.23)、半徑 0.105（框內緣）。t＝秒。
    function washerRun(room, F, t, uid) {
        var CU = 0.22, CY = 0.23, V = 0.484, RG = 0.105;
        function P(u, y) { var w = F.at(u, V, y); return room.project(w[0], w[1], w[2]); }
        function poly(pts) { return pts.map(function (q, i) { return (i ? 'L' : 'M') + _f(q[0]) + ' ' + _f(q[1]); }).join(' ') + ' Z'; }
        function ring(cu, cy, rx, ry, rot, n) { var o = []; for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry; o.push(P(cu + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot))); } return o; }
        var cid = 'wrun' + uid, th = t * Math.PI * 2 / 1.3, g = '<defs><clipPath id="' + cid + '"><path d="' + poly(ring(CU, CY, RG, RG, 0, 28)) + '"/></clipPath></defs><g clip-path="url(#' + cid + ')">';
        g += '<path d="' + poly(ring(CU, CY, RG, RG, 0, 28)) + '" fill="#6f7a80"/>';   // 滾筒裡（暗）
        g += '<path d="' + poly(ring(CU, CY - 0.035, RG * 1.1, RG * 0.75, 0, 20)) + '" fill="#9cc6d8" opacity="0.55"/>';   // 下半有水
        [['#f2c4c4', 0.044, 0.033, 0], ['#c3dab4', 0.039, 0.029, 2.1], ['#f6efe2', 0.036, 0.026, 4.2]].forEach(function (b) {
            var a = th + b[3], r = 0.046, cu = CU + Math.cos(a) * r, cy = CY + Math.sin(a) * r * 0.8 - 0.022;   // 往下壓一點＝衣服被甩上去又掉下來
            g += '<path d="' + roundPath(ring(cu, cy, b[1], b[2], a * 1.4, 7), 3) + '" fill="' + b[0] + '" stroke="' + shade(b[0], -0.38) + '" stroke-width="1.4"/>';
        });
        for (var i = 0; i < 5; i++) {   // 泡泡：從底下慢慢往上飄
            var k = ((t * 0.45 + i * 0.21) % 1), bu = CU - 0.06 + i * 0.03 + Math.sin(t * 2 + i) * 0.008, by = CY - 0.08 + k * 0.15, q = P(bu, by), q2 = P(bu + 0.007 + (i % 2) * 0.004, by);
            g += '<circle cx="' + _f(q[0]) + '" cy="' + _f(q[1]) + '" r="' + _f(Math.abs(q2[0] - q[0])) + '" fill="#ffffff" opacity="' + (0.75 * (1 - k)).toFixed(2) + '"/>';
        }
        g += '</g><path d="' + poly(ring(CU, CY, RG, RG, 0, 28)) + '" fill="#b9d8e6" opacity="0.32"/>';   // 玻璃那層淡藍
        var hl = []; for (var j = 0; j <= 8; j++) { var a2 = Math.PI * (0.6 + j / 8 * 0.35); hl.push(P(CU + Math.cos(a2) * RG * 0.78, CY + Math.sin(a2) * RG * 0.78)); }
        g += '<path d="' + hl.map(function (q, i) { return (i ? 'L' : 'M') + _f(q[0]) + ' ' + _f(q[1]); }).join(' ') + '" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.7"/>';   // 反光
        // 抖：0.4 公分左右，一快一慢兩個頻率疊、強弱慢慢變（脫水那種一陣一陣）
        var o = P(CU, 0), e = P(CU + 0.004, 0), amp = Math.hypot(e[0] - o[0], e[1] - o[1]) * (0.65 + 0.35 * Math.sin(t * 0.9));
        return { svg: '<g class="rf-washer-run">' + g + '</g>', shake: [amp * Math.sin(t * Math.PI * 2 * 7), amp * 0.6 * Math.sin(t * Math.PI * 2 * 11 + 1)] };
    }
    RF.washerRun = washerRun;
    // 手上那團衣服：兩隻拳頭中間一團（粉 T 恤＋一角綠的＋米色毛巾邊），插在 fist-left 前面＝被拳頭抱著
    function laundryInHands(svg) {
        var re = /<g data-mochi="fist-(left|right)" transform="translate\(([-\d.]+) ([-\d.]+)\)/g, m, pts = [];
        while ((m = re.exec(svg))) pts.push([+m[2], +m[3]]);
        if (!pts.length) return svg;
        var cx = pts.reduce(function (a, q) { return a + q[0]; }, 0) / pts.length, cy = pts.reduce(function (a, q) { return a + q[1]; }, 0) / pts.length;
        function blob(x, y, rx, ry, col) { var e = shade(col, -0.38); return '<ellipse cx="' + _f(cx + x) + '" cy="' + _f(cy + y) + '" rx="' + _f(rx) + '" ry="' + _f(ry) + '" fill="' + col + '" stroke="' + e + '" stroke-width="2.2"/>'; }
        cx -= 8; cy -= 6;   // 往前一點、往上一點：拳頭擋在那團前面但不蓋掉
        var g = '<g class="rf-laundry-held">' + blob(14, -12, 24, 17, '#c3dab4') + blob(-10, -2, 32, 23, '#f2c4c4') + blob(12, 12, 23, 14, '#f6efe2') + '</g>';
        var at = svg.indexOf('<g data-mochi="fist-left"');
        return at < 0 ? svg + g : svg.slice(0, at) + g + svg.slice(at);
    }
    RF.actionLaundry = actionLaundry;
    RF.laundryInHands = laundryInHands;

    // 洗衣籃：積木清單，落地自由擺（BF.build 的 opt.frame）。橢圓藤籃：寬 0.44、深 0.34、高 0.245（洗衣機 0.48 的一半）。
    //   籃身是 lathe，輪廓外壁往上 → 翻過籃口 → 內壁往下到籃底（open 的 lathe 沒有內壁，從上面看進去會穿到地板）；左右兩個小提把凸出 2 公分以上。
    //   clothes（預設有）：三團壓扁的球（粉、綠 T 恤＋米色毛巾），頂高出籃口一點。
    function laundryBasketSpec(opt) {
        opt = opt || {};
        var c = Object.assign({ basket: '#e3c08e', handle: '#d1a56c', cloth1: '#f2c4c4', cloth2: '#c3dab4', cloth3: '#f6efe2' }, opt.colors || {});
        var W = 0.44, Dp = 0.34, cx = W / 2, cz = Dp / 2;
        var parts = [
            { shape: 'lathe', x: cx, z: cz, y: 0, w: W, d: Dp, color: 'basket',
              profile: [[0, 0], [0.15, 0], [0.166, 0.02], [0.195, 0.205], [0.205, 0.232], [0.192, 0.245], [0.18, 0.232], [0.167, 0.045], [0, 0.045]] },
            { shape: 'box', x: cx - 0.222, z: cz, y: 0.165, w: 0.03, d: 0.09, h: 0.032, round: 0.5, color: 'handle' },
            { shape: 'box', x: cx + 0.222, z: cz, y: 0.165, w: 0.03, d: 0.09, h: 0.032, round: 0.5, color: 'handle' }
        ];
        if (opt.clothes !== false) parts.push(
            { shape: 'ball', x: cx - 0.06, z: cz - 0.03, y: 0.1, w: 0.2, d: 0.17, h: 0.17, color: 'cloth1' },
            { shape: 'ball', x: cx + 0.07, z: cz - 0.035, y: 0.11, w: 0.18, d: 0.15, h: 0.16, color: 'cloth2' },
            { shape: 'ball', x: cx + 0.005, z: cz + 0.05, y: 0.12, w: 0.17, d: 0.12, h: 0.14, color: 'cloth3' }
        );
        return { name: '洗衣籃', w: W, d: Dp, h: 0.3, place: 'free', colors: c, parts: parts };
    }
    function laundryBasket(room, opt) {
        opt = opt || {};
        var BF = win.BLOCK_FURNITURE, D = room.dims, at = opt.at || { x: 1.05, z: D.iF + 0.32 }   /* 預設洗衣機前面偏右（放後面會被晾衣架擋住） */, rot = opt.rot == null ? 0 : +opt.rot;
        var spec = laundryBasketSpec(opt), W = spec.w, Dp = spec.d, T = turnFrame(_F0, at.x, at.z, rot * Math.PI / 180);
        var F = { U: T.U, V: T.V, at: function (u, v, y) { return T.at(u - W / 2, v - Dp / 2, y); } };   // 積木座標原點在角落，自由擺用中心
        var r = BF.build(room, spec, { frame: F, frameKey: JSON.stringify([at.x, at.z, rot, opt.clothes !== false]) });   // 不用 fast 貼圖：os_room_live 把 SVG 轉成圖時載不到 blob: 圖
        return Object.assign(r, { name: '洗衣籃', size: { w: W, l: Dp, h: spec.h }, _frame: F });
    }
    RF.laundryBasketSpec = laundryBasketSpec;
    RF.laundryBasket = laundryBasket;

    RF.dressBalcony = dressBalcony;
    _rfCore.done('balcony');
})();
