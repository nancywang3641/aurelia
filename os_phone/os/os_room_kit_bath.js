// ----------------------------------------------------------------
// [檔案] os_room_kit_bath.js（浴室的家具和動作）
// 共用的投影、畫法工具、動作播放在 os_room_kit.js（核心），載入順序：先核心再這支，掛在全域 ROOM_FURNITURE 上。
// 這間新的家具、只有這間用的動作寫在這支；其他場景也用得到的動作放衣櫥。
// ----------------------------------------------------------------
(function () {
    'use strict';
    var win = window;
    var RF = win.ROOM_FURNITURE, _rfCore = RF && RF._core;
    if (!_rfCore) { console.warn('[os_room_kit_bath.js] 要先載 os_room_kit.js（核心）'); return; }
    if (_rfCore.parts.bath) return;
    var _rfState = _rfCore.S,
        _f = _rfCore._f, roundPath = _rfCore.roundPath, hull = _rfCore.hull, shade = _rfCore.shade, turnFrame = _rfCore.turnFrame, box = _rfCore.box, _polyD = _rfCore._polyD, tone = _rfCore.tone, _camDist = _rfCore._camDist, _endCollect = _rfCore._endCollect, isSmall = _rfCore.isSmall, cyl = _rfCore.cyl, wallLine = _rfCore.wallLine, _shadowUnder = _rfCore._shadowUnder, personSeated = _rfCore.personSeated, ACTIONS = _rfCore.ACTIONS, _sampleOnce = _rfCore._sampleOnce;


    // 🍽 廚房：小圓餐桌＋兩張餐椅＋坐下
    // 照參考圖兩格：圓桌＝厚圓木桌面＋四支往外斜的腳；餐椅＝木框、奶油白厚椅墊、後腳往上長成椅背柱、上面一片橫背板、腳之間有橫檔。
    // 高度照衣櫥坐在桌前那格量的：側面坐好屁股在腳底上 38px、桌面比屁股高 36.5px（≈0.12 公尺）
    // → 椅墊面 0.24（椅框 0.20＋墊 0.04）、桌面 0.36；腳垂在椅子前面不碰地（Q 版腿短）。
    //   桌子 0.58 圓（小房 0.50）；椅子 0.30×0.30（小房 0.27），椅背頂 0.50。
    // ================= 🛁 浴室 =================
    // 尺寸、顏色照參考圖的交付說明；配色跟廚房同一套：奶油白＋鼠尾草綠＋淺木。
    // 分段：磁磚地板＋腰牆（dressBathroom）、洗手台＋鏡櫃＋牙刷杯（bathSink）、毛巾架（towelRack）。
    // 🧱 浴室裝修：奶油白大磁磚地板＋三面牆下半鼠尾草綠小磁磚腰牆。
    // 房間（os_room_svg）只有幾種地板、牆不能換材質 → 這裡把房間那張 SVG 改一份回傳（原本那個 room 不動）：
    //   地板插在房間地板的裁切群組裡（AO 暗角照樣蓋在上面）、腰牆插在牆和地板之間（前緣那道矮牆照樣蓋在最上面）。
    //   用法：room = ROOM_FURNITURE.dressBathroom(OS_ROOM_SVG.makeRoom(spec)); 之後家具、compose 照舊。
    function dressBathroom(room, opt) {
        opt = opt || {};
        var D = room.dims, FRONTH = 0.20, WH = opt.wainscot != null ? opt.wainscot : Math.min(0.34, D.wallH * 0.5);
        var C = Object.assign({ floorBack: '#e6d9c0', floorFront: '#f4ebda', floorLine: '#c9b693', wall: '#bdd2b1', wallSide: '#afc6a3', wallLine: '#8fa983', trim: '#f3ecdd' }, opt.colors || {});
        var pxm = room.personH / 1.7, id = 'rfb' + (++_rfState.UIDN), vb = room.viewBox;
        function S(x, y, z) { return room.project(x, y, z); }
        function ln(a, b, col, w, op) { return '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + col + '" stroke-width="' + _f(w) + '"' + (op != null ? ' stroke-opacity="' + op + '"' : '') + '/>'; }
        // 地板：奶油白漸層（後面暗一點）＋ 0.32 公尺一格的磁磚縫（連玄關那塊一起，裁切群組會切掉外面）
        var yB = S(0, 0, D.iB)[1], yF = S(0, 0, -0.6)[1], T = 0.32, lw = Math.max(1, pxm * 0.006), fl = '';
        fl += '<defs><linearGradient id="' + id + 'f" gradientUnits="userSpaceOnUse" x1="0" y1="' + _f(yB) + '" x2="0" y2="' + _f(yF) + '"><stop offset="0" stop-color="' + C.floorBack + '"/><stop offset="1" stop-color="' + C.floorFront + '"/></linearGradient></defs>';
        fl += '<rect x="0" y="0" width="' + vb[0] + '" height="' + vb[1] + '" fill="url(#' + id + 'f)"/>';
        var gl = '';
        for (var x = D.iL + T; x < D.iR - 0.02; x += T) gl += ln(S(x, 0, -0.8), S(x, 0, D.iB), C.floorLine, lw);
        for (var z = D.iB - T; z > -0.8; z -= T) gl += ln(S(D.iL - 1, 0, z), S(D.iR + 1, 0, z), C.floorLine, lw);
        fl += '<g opacity="0.55">' + gl + '</g>';
        // 腰牆：每面牆一塊（側牆前面比較矮，用牆的形狀裁）＋ 0.1 一格的小磁磚縫＋上緣一條奶油白收邊
        var wl = '', walls = [
            { wall: [S(D.iL, 0, D.iB), S(D.iR, 0, D.iB), S(D.iR, D.wallH, D.iB), S(D.iL, D.wallH, D.iB)], at: function (s, y) { return S(D.iL + (D.iR - D.iL) * s, y, D.iB); }, len: D.iR - D.iL, fill: C.wall },
            { wall: [S(D.iL, 0, D.iF), S(D.iL, 0, D.iB), S(D.iL, D.wallH, D.iB), S(D.iL, FRONTH, D.iF)], at: function (s, y) { return S(D.iL, y, D.iF + (D.iB - D.iF) * s); }, len: D.iB - D.iF, fill: C.wallSide },
            { wall: [S(D.iR, 0, D.iF), S(D.iR, 0, D.iB), S(D.iR, D.wallH, D.iB), S(D.iR, FRONTH, D.iF)], at: function (s, y) { return S(D.iR, y, D.iF + (D.iB - D.iF) * s); }, len: D.iB - D.iF, fill: C.wallSide }
        ];
        walls.forEach(function (w, i) {
            var cid = id + 'w' + i, q = [w.at(0, 0), w.at(1, 0), w.at(1, WH), w.at(0, WH)];
            wl += '<clipPath id="' + cid + '"><path d="' + _polyD(w.wall) + '"/></clipPath><g clip-path="url(#' + cid + ')">';
            wl += '<path d="' + _polyD(q) + '" fill="' + w.fill + '"/>';
            var tl = '', ts = 0.1;
            for (var y = ts; y < WH - 0.03; y += ts) tl += ln(w.at(0, y), w.at(1, y), C.wallLine, lw);
            for (var s = ts; s < w.len - 0.01; s += ts) tl += ln(w.at(s / w.len, 0), w.at(s / w.len, WH - 0.025), C.wallLine, lw);
            wl += '<g opacity="0.5">' + tl + '</g>';
            wl += '<path d="' + _polyD([w.at(0, WH - 0.025), w.at(1, WH - 0.025), w.at(1, WH), w.at(0, WH)]) + '" fill="' + C.trim + '"/>';
            wl += ln(w.at(0, WH - 0.025), w.at(1, WH - 0.025), C.wallLine, lw, 0.6) + '</g>';
        });
        var svg = room.svg, iW = svg.indexOf('<g clip-path="url(#clipFloor'), mA = svg.match(/<rect x="0" y="0" width="[^"]*" height="[^"]*" fill="url\(#gAO/);
        if (iW < 0 || !mA) return room;   // 房間 SVG 長得不一樣了：不改，照原本的畫
        svg = svg.slice(0, mA.index) + fl + svg.slice(mA.index);
        svg = svg.slice(0, iW) + wl + svg.slice(iW);
        return Object.assign({}, room, { svg: svg, bathroom: { wainscot: WH } });
    }
    // 🚰 洗手台＋鏡櫃＋牙刷杯：0.55×0.36 檯面高 0.42。鼠尾草綠櫃身兩扇門＋木圓把手、奶油白檯面＋淺木前緣、橢圓洗手盆、水龍頭。
    //   鏡櫃 0.50×0.13×0.40：牆太矮（0.68）掛不到 → 跟廚房吊櫃同一招，檯面後緣立一塊磁磚擋板、鏡櫃掛在板子上；兩扇鏡門門軸在外側。
    //   opt.mirrorOpen 0～1＝鏡門轉開（裡面牙膏、小瓶子、杯子）；opt.water 0～1＝水龍頭出水；opt.brushes＝杯子裡幾支牙刷（預設 2，拿走一支＝1）。
    // spots.brush＝刷牙站哪（洗手台前面偏右、側面朝左）；spots.wash＝洗手站哪（正前面、背對鏡頭）。
    function bathSink(room, opt) {
        opt = opt || {};
        var gap = opt.gap != null ? opt.gap : 0.04, place = opt.place || 'back', along = opt.along != null ? opt.along : 0.12;
        var W = 0.55, L = 0.36, H = 0.42, TOP = 0.035, BASE = 0.05, VB = L - 0.02;
        var F = wallLine(room, place, along, W, gap);
        var C = Object.assign({ top: '#f6efe2', body: '#b7cba8', door: '#d3e0c6', base: '#8ea683', handle: '#c98e58', wood: '#e2bf8f', steel: '#cfd6d9', mirror: '#cfe2e8', tile: '#efe7d6', water: '#8fcdf0' }, opt.colors || {});
        var topC = tone(C.top, -0.38), bodyC = tone(C.body, -0.42), baseC = tone(C.base, -0.4), steel = tone(C.steel, -0.42), wood = tone(C.wood, -0.4);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), cam = room.cam, g = '';
        function S(p) { return room.project(p[0], p[1], p[2]); }
        function fquad(u0, u1, y0, y1, v, Fx) { Fx = Fx || F; return [Fx.at(u0, v, y0), Fx.at(u1, v, y0), Fx.at(u1, v, y1), Fx.at(u0, v, y1)].map(S); }
        function line(a, b, col, w, extra) { return '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + col + '" stroke-width="' + _f(w) + '" stroke-linecap="round"' + (extra || '') + '/>'; }
        function oval(cu, cv, ru, rv, y) { var o = []; for (var i = 0; i < 64; i++) { var a = i / 64 * Math.PI * 2; o.push(S(F.at(cu + Math.cos(a) * ru, cv + Math.sin(a) * rv, y))); } return o; }
        var sw = Math.max(1, pxm * 0.007);
        _rfState._collect = [];
        g += _shadowUnder(room, F, W, L, id, 0.22);
        // 底座 → 櫃身 → 兩扇門＋木圓把手（門內側下角）
        g += box(room, F, 0.025, W - 0.025, 0.01, VB - 0.035, 0, BASE, baseC, { round: 0.012 });
        var bodyP = box(room, F, 0, W, 0, VB, BASE, H - TOP + 0.005, bodyC, { round: 0.025 }), g0 = g; g = '';
        var v = VB + 0.003, py0 = BASE + 0.025, py1 = H - TOP - 0.025, mid = W / 2;
        [[0.025, mid - 0.006], [mid + 0.006, W - 0.025]].forEach(function (d, i) {
            g += '<path d="' + roundPath(fquad(d[0], d[1], py0, py1, v), pxm * 0.022) + '" fill="' + C.door + '" stroke="' + bodyC.edge + '" stroke-width="' + _f(sw) + '" stroke-opacity="0.5"/>';
            var k = S(F.at(i ? d[0] + 0.035 : d[1] - 0.035, v + 0.004, py1 - 0.05));
            g += '<circle cx="' + _f(k[0]) + '" cy="' + _f(k[1]) + '" r="' + _f(Math.max(2, pxm * 0.016)) + '" fill="' + C.handle + '" stroke="' + wood.edge + '" stroke-width="' + _f(sw * 0.8) + '"/>';
        });
        g = g0 + _rfCore.frontPart(room, F, VB, bodyP, g);
        // 檯面（往前凸一點）＋正面一條淺木前緣
        g += box(room, F, -0.012, W + 0.012, 0, L, H - TOP, H, topC, { round: 0.015 });
        g += '<path d="' + roundPath(fquad(-0.006, W + 0.006, H - TOP + 0.006, H - 0.008, L + 0.001), pxm * 0.008) + '" fill="' + C.wood + '"/>';
        // 擋板（檯面後緣立起來、掛鏡櫃）：奶油白磁磚
        var BS = 0.022, TOPY = H + 0.6, tile = tone(C.tile, -0.4);
        g += box(room, F, 0, W, 0, BS, H, TOPY, tile, { round: 0.012 });
        var tl = '', tsw = Math.max(0.8, pxm * 0.005), ts = 0.09;
        for (var ty = H + ts; ty < TOPY - 0.03; ty += ts) tl += line(S(F.at(0.008, BS + 0.001, ty)), S(F.at(W - 0.008, BS + 0.001, ty)), tile.edge, tsw);
        for (var tu = ts; tu < W - 0.02; tu += ts) tl += line(S(F.at(tu, BS + 0.001, H + 0.005)), S(F.at(tu, BS + 0.001, TOPY - 0.02)), tile.edge, tsw);
        g += '<g opacity="0.22">' + tl + '</g>';
        // 洗手盆：檯面上一圈奶油白盆緣 → 挖下去的洞 → 盆底（只畫在洞裡）→ 排水孔
        var bu = mid, bv = L * 0.56, ru = 0.17, rv = 0.105, dep = 0.07;
        g += '<path d="' + _polyD(oval(bu, bv, ru + 0.018, rv + 0.016, H + 0.001)) + '" fill="' + shade(C.top, 0.3) + '" stroke="' + topC.edge + '" stroke-width="' + _f(sw) + '" stroke-opacity="0.45"/>';
        var hole = oval(bu, bv, ru, rv, H + 0.001);
        g += '<clipPath id="' + id + 'h"><path d="' + _polyD(hole) + '"/></clipPath><path d="' + _polyD(hole) + '" fill="' + shade(C.top, -0.14) + '"/>';
        var dr = S(F.at(bu, bv + 0.01, H - dep));
        g += '<g clip-path="url(#' + id + 'h)"><path d="' + _polyD(oval(bu, bv + 0.01, ru * 0.86, rv * 0.8, H - dep)) + '" fill="' + shade(C.top, -0.05) + '"/>';
        g += '<ellipse cx="' + _f(dr[0]) + '" cy="' + _f(dr[1]) + '" rx="' + _f(pxm * 0.018) + '" ry="' + _f(pxm * 0.011) + '" fill="' + steel.edge + '" opacity="0.55"/></g>';
        // 牙刷杯（檯面左後角）：奶油白杯身、淡綠底；牙刷斜斜插著（淡綠、蜜桃兩支）
        var cu = 0.075, cv = 0.085, nB = opt.brushes == null ? 2 : opt.brushes;
        g += cyl(room, F, cu, cv, 0.034, 0.034, H, H + 0.026, tone('#b7cfaa', -0.4));
        g += cyl(room, F, cu, cv, 0.034, 0.038, H + 0.022, H + 0.1, tone('#f8f2e6', -0.32), { top: '#e9dfcc' });
        // 牙刷畫在杯子之後，杯口以下那截要被杯壁擋住：只在「杯子外形以外」或「杯口橢圓裡」露出來（clipPath 兩塊聯集）。
        //   柄往下延到 H+0.03（同方向），從杯口看進去才像插到杯底，不會在杯口裡斷頭。clip id 用 id+'c'，不動 UIDN（其他家具 id 不變）。
        if (nB > 0) {
            var cupSil = [], cupMouth = [];
            for (var ci = 0; ci < 24; ci++) {
                var ca = ci / 24 * Math.PI * 2, co = Math.cos(ca), cs = Math.sin(ca);
                cupSil.push(S(F.at(cu + co * 0.034, cv + cs * 0.034, H)));
                cupMouth.push(S(F.at(cu + co * 0.038, cv + cs * 0.038, H + 0.1)));
            }
            g += '<clipPath id="' + id + 'c"><path clip-rule="evenodd" d="M -100000 -100000 L 100000 -100000 L 100000 100000 L -100000 100000 Z ' + _polyD(hull(cupSil.concat(cupMouth))) + '"/><path d="' + _polyD(cupMouth) + '"/></clipPath><g clip-path="url(#' + id + 'c)">';
        }
        [[-0.012, '#9cc08e', -0.035], [0.013, '#f0a98a', 0.03]].slice(0, nB).forEach(function (b) {
            var A3 = F.at(cu + b[0], cv, H + 0.06), T3 = F.at(cu + b[0] + b[2], cv + 0.005, H + 0.14), k = 0.375;
            var a = S([A3[0] + (A3[0] - T3[0]) * k, A3[1] + (A3[1] - T3[1]) * k, A3[2] + (A3[2] - T3[2]) * k]), t = S(T3);
            g += line(a, t, shade(b[1], -0.35), Math.max(2.6, pxm * 0.02)) + line(a, t, b[1], Math.max(1.6, pxm * 0.012));
            var hh = S(F.at(cu + b[0] + b[2] * 1.08, cv + 0.005, H + 0.152));
            g += '<ellipse cx="' + _f(hh[0]) + '" cy="' + _f(hh[1]) + '" rx="' + _f(pxm * 0.011) + '" ry="' + _f(pxm * 0.017) + '" fill="#ffffff" stroke="' + shade(b[1], -0.35) + '" stroke-width="' + _f(sw) + '"/>';
        });
        if (nB > 0) g += '</g>';
        // 水龍頭（後面中間）：底座 → 直管 → 往前彎的出水口 → 上面一支把手
        var fu = mid, fv = 0.05, fy = H, tall = 0.15, sp = 0.1;
        g += cyl(room, F, fu, fv, 0.022, 0.02, fy, fy + 0.02, steel);
        g += box(room, F, fu - 0.011, fu + 0.011, fv - 0.011, fv + 0.011, fy + 0.015, fy + tall, steel, { round: 0.008 });
        g += box(room, F, fu - 0.011, fu + 0.011, fv - 0.011, fv + sp, fy + tall - 0.022, fy + tall, steel, { round: 0.01 });
        g += box(room, F, fu - 0.01, fu + 0.01, fv + sp - 0.022, fv + sp, fy + tall - 0.045, fy + tall - 0.01, steel, { round: 0.008 });
        g += box(room, F, fu - 0.008, fu + 0.008, fv - 0.03, fv + 0.004, fy + tall + 0.002, fy + tall + 0.016, steel, { round: 0.006 });
        // 出水：一條淡藍水柱＋盆底一圈水花（water 0～1 粗細）
        var wa = Math.max(0, Math.min(1, opt.water || 0));
        if (wa > 0.01) {
            var w0 = S(F.at(fu, fv + sp - 0.011, fy + tall - 0.045)), w1 = S(F.at(fu, fv + sp - 0.011, H - dep + 0.01));
            g += '<g clip-path="url(#' + id + 'h)" opacity="' + _f(0.85 * Math.min(1, wa * 2)) + '"><ellipse cx="' + _f(w1[0]) + '" cy="' + _f(w1[1]) + '" rx="' + _f(pxm * 0.05 * wa) + '" ry="' + _f(pxm * 0.022 * wa) + '" fill="#dff2fb" stroke="' + C.water + '" stroke-width="' + _f(sw) + '"/></g>';
            g += line(w0, w1, C.water, Math.max(2, pxm * 0.018 * wa), ' opacity="0.85"') + line(w0, w1, '#e8f7ff', Math.max(1, pxm * 0.006 * wa), ' opacity="0.9"');
        }
        // 🪞 鏡櫃：掛在擋板上（底＝檯面＋0.17），奶油白櫃身；兩扇鏡門（奶油白細框＋鏡面＋兩道斜反光）、木圓把手在門內側下角
        var MB = H + 0.17, MT = MB + 0.4, MD = 0.13, MV = BS + MD, DT = 0.018, a0 = 0.025, b0 = W - 0.025;
        var cabC = tone(C.top, -0.36), mo = Math.max(0, Math.min(1, opt.mirrorOpen || 0));
        g += box(room, F, a0, b0, BS, MV, MB, MT, cabC, { round: 0.02 });
        if (mo > 0.01) {
            var m = 0.016, mh = fquad(a0 + m, b0 - m, MB + m, MT - m, MV + 0.001), cid = id + 'm';
            var ins = '<path d="' + _polyD(mh) + '" fill="' + shade(C.top, -0.3) + '"/>';
            ins += '<path d="' + _polyD(fquad(a0 + m, b0 - m, MB + m, MT - m, BS + 0.01)) + '" fill="' + shade(C.top, -0.12) + '"/>';
            var sy = (MB + MT) / 2, pv = BS + MD * 0.5;
            ins += box(room, F, a0 + m, b0 - m, BS + 0.01, MV, sy, sy + 0.01, tone('#ffffff', -0.25), { round: 0.004 });
            // 下層：牙膏（橫躺）＋乳液瓶；上層：漱口杯＋小圓罐
            ins += box(room, F, a0 + 0.06, a0 + 0.2, pv - 0.025, pv + 0.025, MB + m, MB + m + 0.035, tone('#ffffff', -0.3), { round: 0.012 });
            ins += box(room, F, a0 + 0.15, a0 + 0.2, pv - 0.026, pv + 0.026, MB + m + 0.004, MB + m + 0.031, tone('#8ec3e0', -0.35), { round: 0.008 });
            ins += cyl(room, F, b0 - 0.1, pv, 0.03, 0.026, MB + m, MB + m + 0.12, tone('#c6dcb8', -0.4));
            ins += cyl(room, F, b0 - 0.1, pv, 0.012, 0.012, MB + m + 0.12, MB + m + 0.145, tone('#f6efe2', -0.4));
            ins += cyl(room, F, a0 + 0.12, pv, 0.03, 0.034, sy + 0.01, sy + 0.08, tone('#f0c2b0', -0.4));
            ins += cyl(room, F, b0 - 0.12, pv, 0.035, 0.035, sy + 0.01, sy + 0.045, tone('#fbf7ef', -0.35));
            g += '<clipPath id="' + cid + '"><path d="' + _polyD(mh) + '"/></clipPath><g clip-path="url(#' + cid + ')">' + ins + '</g>';
        }
        var dw = (b0 - a0) / 2 - 0.003, ang = mo * 100 * Math.PI / 180;
        [[a0, 1], [b0, -1]].forEach(function (hd) {
            var t1 = turnFrame(F, hd[0], MV, ang), fe = [t1.U[0] * hd[1], t1.U[1] * hd[1]], sg = (fe[0] * F.V[0] + fe[1] * F.V[1] < 0) ? -1 : 1;
            var Fd = turnFrame(F, hd[0], MV, sg * ang), du0 = hd[1] > 0 ? 0 : -dw, du1 = du0 + dw;
            var dc = Fd.at((du0 + du1) / 2, DT, (MB + MT) / 2), outVis = Fd.V[0] * (cam[0] - dc[0]) + Fd.V[1] * (cam[2] - dc[2]) > 0;
            var door = box(room, Fd, du0, du1, 0, DT, MB + 0.004, MT - 0.004, cabC, { round: 0.014 });
            if (outVis) {
                var e = 0.022, x0 = du0 + e, x1 = du1 - e, y0 = MB + 0.004 + e, y1 = MT - 0.004 - e, ww = x1 - x0, hh2 = y1 - y0;
                door += '<path d="' + roundPath(fquad(x0, x1, y0, y1, DT + 0.001, Fd), pxm * 0.01) + '" fill="' + C.mirror + '" stroke="' + shade(C.mirror, -0.3) + '" stroke-width="' + _f(sw) + '"/>';
                [[0.5, 0.72, 0.45], [0.8, 0.86, 0.3]].forEach(function (s2) {
                    var st = [Fd.at(x0 + ww * s2[0], DT + 0.002, y0 + hh2 * 0.12), Fd.at(x0 + ww * s2[1], DT + 0.002, y0 + hh2 * 0.12), Fd.at(x0 + ww * (s2[1] - 0.36), DT + 0.002, y0 + hh2 * 0.9), Fd.at(x0 + ww * (s2[0] - 0.36), DT + 0.002, y0 + hh2 * 0.9)].map(S);
                    door += '<path d="' + _polyD(st) + '" fill="#ffffff" opacity="' + s2[2] + '"/>';
                });
            }
            var ku = hd[1] * (dw - 0.03), knobB = box(room, Fd, ku - 0.013, ku + 0.013, DT, DT + 0.018, MB + 0.03, MB + 0.056, tone(C.handle, -0.4), { round: 0.012 });
            g += outVis ? door + knobB : knobB + door;
        });
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, L, 0), F.at(0, L, 0)].map(S);
        var spots = {}, fc = S(F.at(fu, bv, H)), bp = F.at(W * 0.92, L + 0.2, 0), wp = F.at(mid + 0.22, L + 0.2, 0);
        spots.brush = { x: bp[0], z: bp[2], view: 'side', mirror: place === 'rightWall', faucet: fc };
        spots.wash = { x: wp[0], z: wp[2], view: place === 'back' ? 'back' : 'side', mirror: place === 'rightWall', hand: 1, faucet: fc };
        return { name: '洗手台', place: place, size: { w: W, l: L, h: H }, svg: '<g class="rf-bathsink" data-furniture="bathSink">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect(), spots: spots, _frame: F };
    }
    // 🧺 毛巾架（壁掛）：暖灰金屬橫桿＋兩個壁座，掛一條淡綠毛巾（下緣一條奶油白線）。0.50 寬、離牆 0.08。
    //   預設掛左牆、離後牆 0.62（洗手台旁邊）；桿子高度 0.44，側牆前面比較矮的地方自動放低。opt.towel:false＝毛巾拿走了。
    function towelRack(room, opt) {
        opt = opt || {};
        var D = room.dims, W = 0.5, place = opt.place || 'leftWall', along = opt.along != null ? opt.along : 0.62;
        var F = wallLine(room, place, along, W, 0);
        var C = Object.assign({ metal: '#c4bdb3', towel: '#c3dab4', stripe: '#f6efe2' }, opt.colors || {});
        var met = tone(C.metal, -0.4), tw = tone(C.towel, -0.38), g = '';
        function S(p) { return room.project(p[0], p[1], p[2]); }
        // 這面牆在這裡多高（側牆從前緣 0.20 斜上到後牆高）
        var c = F.at(W / 2, 0, 0), wallTop = place === 'back' ? D.wallH : 0.2 + (D.wallH - 0.2) * (c[2] - D.iF) / (D.iB - D.iF);
        var BY = opt.y != null ? opt.y : Math.min(0.44, wallTop - 0.05), BV = 0.075, towel = opt.towel !== false;
        _rfState._collect = [];
        // 壁座 → 毛巾後片 → 橫桿 → 桿上圓圓的折邊 → 毛巾前片＋下緣奶油白線
        [0.03, W - 0.03].forEach(function (u) {
            g += box(room, F, u - 0.022, u + 0.022, 0, 0.012, BY - 0.03, BY + 0.03, met, { round: 0.012 });
            g += box(room, F, u - 0.009, u + 0.009, 0.01, BV, BY - 0.009, BY + 0.009, met, { round: 0.008 });
        });
        var a = 0.06, b = W - 0.06, ty = BY - 0.3;
        g += box(room, F, 0.01, W - 0.01, BV - 0.01, BV + 0.008, BY - 0.009, BY + 0.009, met, { round: 0.009 });
        if (towel) {
            // 毛巾＝一整塊厚板（側面剖面：後片短、折過桿子、前片長），沿牆擠出 a～b。
            //   以前後片、折邊是三個 box，各自一圈外框，前後片之間就多一條線；slab 只描最外一圈，裡面的面接在一起。
            //   slab 是沿 F.U 畫剖面、沿 F.V 擠出 → 換一個 U、V 對調的座標系（剖面在「離牆 v × 高度 y」）。
            var Ft = { U: F.V, V: F.U, at: function (u, v, y) { return F.at(v, u, y); } };
            var prof = [[BV - 0.03, BY - 0.24], [BV - 0.03, BY - 0.004], [BV - 0.022, BY + 0.013], [BV - 0.006, BY + 0.016], [BV + 0.006, BY + 0.014], [BV + 0.018, BY - 0.004],
                [BV + 0.018, ty], [BV + 0.006, ty], [BV + 0.006, BY - 0.24]];
            // 角旁邊各補一點（離角 ≤0.006）再 Chaikin：角只磨一點點圓，長邊不會被磨成斜的
            var dense = [];
            prof.forEach(function (p, i) {
                var q = prof[(i + 1) % prof.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), d = Math.min(0.006, L / 3) / (L || 1);
                dense.push(p, [p[0] + (q[0] - p[0]) * d, p[1] + (q[1] - p[1]) * d], [q[0] + (p[0] - q[0]) * d, q[1] + (p[1] - q[1]) * d]);
            });
            g += _rfCore.slab(room, Ft, dense, a, b, tw, { smooth: 2 });
            var sq = [F.at(a + 0.004, BV + 0.019, ty + 0.035), F.at(b - 0.004, BV + 0.019, ty + 0.035), F.at(b - 0.004, BV + 0.019, ty + 0.052), F.at(a + 0.004, BV + 0.019, ty + 0.052)].map(S);
            g += '<path d="' + _polyD(sq) + '" fill="' + C.stripe + '" opacity="0.9"/>';
            // 毛巾整塊畫在壁座、橫桿之後 → 靠鏡頭那頭的壁座和露出來那截桿子會被毛巾蓋掉。
            //   鏡頭在毛巾那頭的切面外側（沿 U 看）＝那頭的壁座和桿子在毛巾前面，毛巾畫完再補畫一次（不重複記進 3D 盒子）。
            var cam = room.cam, keep = _rfState._collect;
            _rfState._collect = null;
            [[b, 1, W - 0.03, b - 0.004, W - 0.01], [a, -1, 0.03, 0.01, a + 0.004]].forEach(function (e) {
                var p = F.at(e[0], BV, BY);
                if (((cam[0] - p[0]) * F.U[0] + (cam[2] - p[2]) * F.U[1]) * e[1] <= 0) return;
                g += box(room, F, e[2] - 0.022, e[2] + 0.022, 0, 0.012, BY - 0.03, BY + 0.03, met, { round: 0.012 });
                g += box(room, F, e[2] - 0.009, e[2] + 0.009, 0.01, BV, BY - 0.009, BY + 0.009, met, { round: 0.008 });
                g += box(room, F, e[3], e[4], BV - 0.01, BV + 0.008, BY - 0.009, BY + 0.009, met, { round: 0.009 });
            });
            _rfState._collect = keep;
        }
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, 0.1, 0), F.at(0, 0.1, 0)].map(S);
        // spots.dry＝擦手站哪：毛巾正前面、臉朝牆（側牆＝側面，右牆左右翻；後牆＝背面）
        var dp = F.at(W / 2, 0.3, 0);
        var spots = { dry: { x: dp[0], z: dp[2], view: place === 'back' ? 'back' : 'side', mirror: place === 'rightWall', hand: 1 } };
        return { name: '毛巾架', place: place, size: { w: W, l: 0.1, h: BY }, svg: '<g class="rf-towel" data-furniture="towelRack">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, 0.06, 0)), boxes: _endCollect(), wall: true, spots: spots };
    }
    // 🧥 浴袍掛勾：牆上一個金屬掛勾（跟毛巾架同色），掛一件浴袍。
    //   浴袍樣子照衣櫥上衣 bathrobe（mochi-clothes.js robeTop）：交叉領（左片壓右片）、腰帶前面打結垂兩條、兩個貼袋、毛巾布點點、下襬車線；
    //   小人沒手臂，身上那件沒袖子，掛著的也沒有。顏色預設也是那件的 fabric／line；領子腰帶＝fabric 往 line 混 0.28（跟 robeTop 的 B 一樣）。
    //   預設掛後牆、洗手台和浴缸中間（洗手台 along 0.12＋0.55、浴缸靠右角，兩個的預設算出來的空檔正中間）。
    //   側牆也能掛：前面矮的地方掛勾自動放低、浴袍跟著等比例縮短。
    //   opt.robe:false＝只剩掛勾（浴袍拿去穿了）；opt.colors.robe＝浴袍主色（線色有衣櫥 MOCHI_CLOTHES.relColor 就照衣櫥推，沒有就 shade）。
    //   浴袍在牆面上畫成平的（每個點各自投影，上緣掛在勾子上離牆 0.05、下襬貼回牆邊 0.022），後面一層模糊牆影。
    function robeHook(room, opt) {
        opt = opt || {};
        var D = room.dims, W = 0.30, place = opt.place || 'back', tubW = isSmall(room, {}) ? 1.15 : 1.30;
        var along = opt.along != null ? opt.along : place === 'back' ? Math.max(0, ((D.iL + 0.71) + (D.iR - tubW - 0.02)) / 2 - W / 2 - D.iL) : 0.25;
        var F = wallLine(room, place, along, W, 0);
        var robe = opt.robe !== false;
        var C = Object.assign({ metal: '#c4bdb3', robe: '#f8f5ef' }, opt.colors || {}), RC = _robeCols(C.robe);
        var Fc = RC.F, Lc = RC.L, Bc = RC.B, Ic = RC.I, met = tone(C.metal, -0.4);
        var pxm = room.personH / 1.7, id = 'rfr' + (++_rfState.UIDN), g = '';
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var cc = F.at(W / 2, 0, 0), wallTop = place === 'back' ? D.wallH : 0.2 + (D.wallH - 0.2) * (cc[2] - D.iF) / (D.iB - D.iF);
        var HY = opt.y != null ? opt.y : Math.min(0.62, wallTop - 0.06);
        // 浴袍設計座標：x -50～50（左右）、y 0（掛勾）往下到 135（下襬）；k＝矮牆縮小倍率
        var k = Math.max(0.45, Math.min(1, (HY - 0.12) / 0.40)), RL = 0.40 * k, sx = W * k / 100, sy = RL / 135;
        function Q3(x, yy, dv) { return F.at(W / 2 + x * sx, (dv || 0) + 0.05 - 0.028 * Math.max(0, Math.min(1, yy / 135)), HY - yy * sy); }
        function P(x, yy) { var s = S(Q3(x, yy)); return _f(s[0]) + ' ' + _f(s[1]); }
        // 路徑小語法：[['M',x,y],['Q',cx,cy,x,y],['L',x,y],['Z']] → 投影後的 d
        function d(cmds) {
            return cmds.map(function (c) {
                if (c[0] === 'Z') return 'Z';
                var out = c[0];
                for (var i = 1; i < c.length; i += 2) out += (i > 1 ? ' ' : '') + P(c[i], c[i + 1]);
                return out;
            }).join(' ');
        }
        var sw = Math.max(0.7, pxm * sx * 1.15);   // 線寬照設計座標一格多大
        _rfState._collect = [];
        // 掛勾底座（貼牆圓角小方塊）
        g += box(room, F, W / 2 - 0.022, W / 2 + 0.022, 0, 0.01, HY - 0.025, HY + 0.035, met, { round: 0.01 });
        if (robe) {
            var sil = [['M', -9, 2], ['Q', 0, -2, 9, 2], ['Q', 30, 4, 38, 18], ['L', 46, 127], ['Q', 47, 135, 40, 135], ['L', -40, 135], ['Q', -47, 135, -46, 127], ['L', -38, 18], ['Q', -30, 4, -9, 2], ['Z']];
            // 牆上的影子：輪廓往牆貼、往下偏一點、模糊
            var shD = sil.map(function (c) {
                if (c[0] === 'Z') return 'Z';
                var out = c[0];
                for (var i = 1; i < c.length; i += 2) { var s = S(F.at(W / 2 + c[i] * sx + 0.008, 0.003, HY - c[i + 1] * sy - 0.018)); out += (i > 1 ? ' ' : '') + _f(s[0]) + ' ' + _f(s[1]); }
                return out;
            }).join(' ');
            g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.012) + '"/></filter>' +
                '<clipPath id="' + id + 'c"><path d="' + d(sil) + '"/></clipPath>' +
                // 上面那片前襟的右邊（下面那片的領子和裡面只露在這邊，跟 robeTop 的 right clip 一樣）
                '<clipPath id="' + id + 'r"><path d="' + d([['M', -6, 3], ['Q', -4, 28, 13, 57], ['L', 80, 57], ['L', 80, -20], ['L', -6, -20], ['Z']]) + '"/></clipPath></defs>';
            g += '<path d="' + shD + '" fill="#2b1a0c" opacity="0.2" filter="url(#' + id + 'b)"/>';
            g += '<path d="' + d(sil) + '" fill="' + Fc + '" stroke="' + shade(Lc, -0.22) + '" stroke-width="' + _f(sw * 1.3) + '" stroke-linejoin="round"/>';   // 外框比細節線深一點，白浴袍在奶油白牆上才分得開
            // 毛巾布點點、垂下來的兩條皺褶、下襬車線（都裁在浴袍裡）
            var dots = '';
            for (var yy = 8, r = 0; yy < 134; yy += 5.5, r++) for (var x = -48 + (r % 2 ? 2.75 : 0); x < 48; x += 5.5) dots += 'M' + P(x, yy) + 'h.01';
            g += '<g clip-path="url(#' + id + 'c)"><path d="' + dots + '" fill="none" stroke="' + Lc + '" stroke-width="' + _f(sw * 1.4) + '" stroke-linecap="round" opacity=".4"/>' +
                '<path d="' + d([['M', -24, 68], ['Q', -27, 100, -25, 133]]) + ' ' + d([['M', 30, 70], ['Q', 33, 100, 32, 133]]) + '" fill="none" stroke="' + Lc + '" stroke-width="' + _f(sw) + '" stroke-linecap="round" opacity=".45"/>' +
                '<path d="' + d([['M', -48, 130], ['L', 48, 130]]) + '" fill="none" stroke="' + Lc + '" stroke-width="' + _f(sw * 0.85) + '" stroke-dasharray="' + _f(sw * 2.2) + ' ' + _f(sw * 1.7) + '" opacity=".75"/></g>';
            // 腰帶以下的前襟
            g += '<path d="' + d([['M', 12, 63], ['L', 16, 134]]) + '" fill="none" stroke="' + Lc + '" stroke-width="' + _f(sw * 1.25) + '" stroke-linecap="round"/>';
            // 兩個貼袋（上緣一條領子色）
            [[-34, -15], [20, 37]].forEach(function (pk) {
                var x0 = pk[0], x1 = pk[1], a = 74, b = 92;
                g += '<path d="' + d([['M', x0, a], ['L', x1, a], ['L', x1, b - 3], ['Q', x1, b, x1 - 3, b], ['L', x0 + 3, b], ['Q', x0, b, x0, b - 3], ['Z']]) + '" fill="' + Fc + '" stroke="' + Lc + '" stroke-width="' + _f(sw) + '" stroke-linejoin="round"/>';
                g += '<path d="' + d([['M', x0, a], ['L', x1, a], ['L', x1, a + 3], ['L', x0, a + 3], ['Z']]) + '" fill="' + Bc + '" stroke="' + Lc + '" stroke-width="' + _f(sw * 0.85) + '" stroke-linejoin="round"/>';
            });
            // 領口裡面（空的浴袍看進去是後片內側，比布料深一點）＋下面那片領子 → 上面那片領子
            g += '<g clip-path="url(#' + id + 'r)"><path d="' + d([['M', -10, 3], ['L', 10, 3], ['L', 4, 52], ['Z']]) + '" fill="' + Ic + '"/>' +
                '<path d="' + d([['M', 6, 3], ['L', 14, 3], ['Q', 13, 28, 4, 49], ['L', -2, 46], ['Q', 8, 25, 6, 3], ['Z']]) + '" fill="' + Bc + '" stroke="' + Lc + '" stroke-width="' + _f(sw * 1.1) + '" stroke-linejoin="round"/></g>';
            g += '<path d="' + d([['M', -15, 3], ['Q', -12, 30, 5, 57], ['L', 13, 57], ['Q', -4, 28, -6, 3], ['Z']]) + '" fill="' + Bc + '" stroke="' + Lc + '" stroke-width="' + _f(sw * 1.1) + '" stroke-linejoin="round"/>';
            // 腰帶（中間微微往下垂）＋結＋垂下來兩條
            g += '<g clip-path="url(#' + id + 'c)"><path d="' + d([['M', -50, 56], ['Q', 0, 59, 50, 56], ['L', 50, 63], ['Q', 0, 66, -50, 63], ['Z']]) + '" fill="' + Bc + '" stroke="' + Lc + '" stroke-width="' + _f(sw) + '" stroke-linejoin="round"/></g>';
            g += '<path d="' + d([['M', 7, 61], ['L', 3, 88], ['Q', 5.5, 91.5, 8.5, 88.5], ['L', 11, 62], ['Z']]) + ' ' + d([['M', 12, 61], ['L', 18, 85], ['Q', 21, 87.5, 22, 83.5], ['L', 16, 60], ['Z']]) + '" fill="' + Bc + '" stroke="' + Lc + '" stroke-width="' + _f(sw) + '" stroke-linejoin="round"/>';
            var kc = S(Q3(10.5, 60)), ke = S(Q3(16.5, 60)), kt = S(Q3(10.5, 55.5));
            g += '<ellipse cx="' + _f(kc[0]) + '" cy="' + _f(kc[1]) + '" rx="' + _f(Math.hypot(ke[0] - kc[0], ke[1] - kc[1])) + '" ry="' + _f(Math.hypot(kt[0] - kc[0], kt[1] - kc[1])) + '" fill="' + Bc + '" stroke="' + Lc + '" stroke-width="' + _f(sw * 1.1) + '"/>';
        }
        // 勾子（畫在浴袍後領上面＝浴袍掛在它上面）：往外伸一截、尾巴往上翹
        g += box(room, F, W / 2 - 0.008, W / 2 + 0.008, 0.006, 0.056, HY - 0.006, HY + 0.01, met, { round: 0.007 });
        g += box(room, F, W / 2 - 0.009, W / 2 + 0.009, 0.044, 0.058, HY - 0.006, HY + 0.03, met, { round: 0.008 });
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, 0.08, 0), F.at(0, 0.08, 0)].map(S);
        // spots.take＝拿浴袍站哪：掛勾正前面、臉朝牆（後牆＝背面；側牆＝側面，右牆左右翻）。
        // 後牆站 0.7 出來：前後排序（誰先畫）是看家具離小人最近那一點，貼牆站在浴缸（缸深 0.65）旁邊時，缸的左緣比小人更靠鏡頭中線 → 浴缸蓋到頭。
        //   站到缸前緣再前面就不會；人背對鏡頭，掛勾本來就被頭擋住，手從頭旁伸上去（robeOn keysBack）。
        var tp = F.at(W / 2, place === 'back' ? 0.7 : 0.3, 0);
        var spots = { take: { x: tp[0], z: tp[2], view: place === 'back' ? 'back' : 'side', mirror: place === 'rightWall', hand: 1 } };
        return { name: '浴袍掛勾', place: place, size: { w: W, l: 0.08, h: HY }, svg: '<g class="rf-robehook" data-furniture="robeHook">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, 0.05, 0)), boxes: _endCollect(), wall: true, spots: spots };
    }
    // 橢圓柱（cyl 的橢圓版）：底 ru0×rv0、頂 ru1×rv1；opt.top＝頂面顏色
    function ovalCyl(room, F, cu, cv, ru0, rv0, ru1, rv1, y0, y1, col, opt) {
        opt = opt || {};
        var pxm = room.personH / 1.7, n = 64, bot = [], top = [];
        for (var i = 0; i < n; i++) {
            var a = i / n * Math.PI * 2, pb = F.at(cu + Math.cos(a) * ru0, cv + Math.sin(a) * rv0, y0), pt = F.at(cu + Math.cos(a) * ru1, cv + Math.sin(a) * rv1, y1);
            bot.push(room.project(pb[0], pb[1], pb[2])); top.push(room.project(pt[0], pt[1], pt[2]));
        }
        if (_rfState._collect) { var c = F.at(cu, cv, (y0 + y1) / 2); _rfState._collect.push({ cx: c[0], cy: c[1], cz: c[2], w: Math.max(ru0, ru1) * 2, h: y1 - y0, d: Math.max(rv0, rv1) * 2, rot: Math.atan2(F.U[1], F.U[0]), color: col.top, r: Math.min(ru0, rv0) * 0.8 }); }
        var sw = Math.max(1.1, pxm * 0.011);
        return '<path d="' + _polyD(hull(bot.concat(top))) + '" fill="' + col.side + '" stroke="' + col.edge + '" stroke-width="' + _f(sw) + '" stroke-linejoin="round"/>' +
            '<path d="' + _polyD(top) + '" fill="' + (opt.top || col.top) + '" stroke="' + col.edge + '" stroke-width="' + _f(sw * 0.8) + '" stroke-linejoin="round"/>';
    }
    // 🚽 馬桶：0.32 寬×0.5 深×0.42 高，座面 0.165（照小人的腿長，比餐椅矮；坐下借餐椅那套）。
    //   奶油白：水箱（上面一顆灰色沖水鈕）、底座、往上開的馬桶身、座圈；鼠尾草綠馬桶蓋。
    //   opt.lid 0～1＝蓋子掀起來（門軸在座圈後緣、往水箱那邊翻）；opt.flush 0～1＝沖水那段（按鈕壓下、馬桶裡藍色漩渦轉）。
    //   預設靠右牆、離後牆 0.8（之後浴缸放後牆右邊），臉朝房間；spots.sit 跟餐椅同格式（seat／stand／from），丟 actionSeat／personSeated。
    function toilet(room, opt) {
        opt = opt || {};
        var gap = opt.gap != null ? opt.gap : 0.03, place = opt.place || 'rightWall', along = opt.along != null ? opt.along : 0.8;
        var W = 0.32, L = 0.5, TH = 0.42, SEAT = 0.165, TD = 0.13;   // TD＝水箱多深
        var F = wallLine(room, place, along, W, gap);
        var C = Object.assign({ body: '#f6efe2', lid: '#b7cba8', button: '#bdb6ad', water: '#bfe2f2', swirl: '#5aa9d6' }, opt.colors || {});
        if (opt.unflushed) C.water = '#e3cf73';   // 上完沒沖（習慣差的人留下的）：水是黃的、蓋子掀著，下一個人用完沖掉才恢復
        var bodyC = tone(C.body, -0.36), lidC = tone(C.lid, -0.42), btn = tone(C.button, -0.4);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), g = '', sw = Math.max(1, pxm * 0.008);
        function S(p) { return room.project(p[0], p[1], p[2]); }
        function oval(cu, cv, ru, rv, y) { var o = []; for (var i = 0; i < 64; i++) { var a = i / 64 * Math.PI * 2; o.push(F.at(cu + Math.cos(a) * ru, cv + Math.sin(a) * rv, y)); } return o; }
        var lid = Math.max(0, Math.min(1, opt.lid != null ? opt.lid : opt.unflushed ? 1 : 0)), fl = Math.max(0, Math.min(1, opt.flush || 0));
        var cu = W / 2, cv = 0.295, ru = 0.135, rv = 0.145;
        _rfState._collect = [];
        g += _shadowUnder(room, F, W, L, id, 0.2);
        // 底座 → 馬桶身（下窄上寬）
        g += ovalCyl(room, F, cu, cv - 0.03, 0.08, 0.095, 0.09, 0.105, 0, SEAT * 0.44, bodyC);
        // 水箱底下的托座：馬桶身（座圈下那圈圓形本體）往後延伸托住水箱底，不落地（底下懸空，跟真的分體馬桶一樣）。
        // 高度跟馬桶身同一段（0.1 起）、往上變寬到水箱底 0.205；畫在馬桶身之前，前半被馬桶身蓋住。不加的話水箱底下是空的、像浮在半空。
        g += ovalCyl(room, F, cu, TD + 0.03, 0.09, 0.08, 0.125, 0.12, SEAT * 0.4, SEAT * 0.82, bodyC);
        g += ovalCyl(room, F, cu, cv, 0.095, 0.107, ru, rv, SEAT * 0.4, SEAT - 0.02, bodyC);
        // 水箱＋水箱蓋＋沖水鈕
        g += box(room, F, 0.015, W - 0.015, 0, TD, SEAT * 0.8, TH - 0.03, bodyC, { round: 0.03 });
        g += box(room, F, 0.005, W - 0.005, -0.005, TD + 0.01, TH - 0.035, TH, tone(shade(C.body, 0.25), -0.36), { round: 0.02 });
        var press = fl > 0 && fl < 0.25 ? 0.006 : 0;
        g += cyl(room, F, cu, TD / 2, 0.022, 0.02, TH, TH + 0.012 - press, btn, { top: shade(C.button, 0.2) });
        // 座圈（奶油白一圈）＋裡面的水；沖水＝藍色漩渦轉幾圈
        var ringO = oval(cu, cv, ru, rv, SEAT - 0.02).map(S), ringT = oval(cu, cv, ru, rv, SEAT).map(S), hole = oval(cu, cv + 0.02, ru * 0.62, rv * 0.6, SEAT).map(S);
        g += '<path d="' + _polyD(hull(ringO.concat(ringT))) + '" fill="' + bodyC.side + '" stroke="' + bodyC.edge + '" stroke-width="' + _f(sw) + '"/>';
        g += '<path d="' + _polyD(ringT) + '" fill="' + shade(C.body, 0.35) + '" stroke="' + bodyC.edge + '" stroke-width="' + _f(sw) + '"/>';
        g += '<clipPath id="' + id + 'h"><path d="' + _polyD(hole) + '"/></clipPath><path d="' + _polyD(hole) + '" fill="' + shade(C.body, -0.12) + '" stroke="' + bodyC.edge + '" stroke-width="' + _f(sw) + '" stroke-opacity="0.6"/>';
        var wIn = '<path d="' + _polyD(oval(cu, cv + 0.05, ru * 0.42, rv * 0.36, SEAT - 0.07).map(S)) + '" fill="' + C.water + '"/>';
        if (fl > 0.02) {
            var tt = opt.t != null ? opt.t : fl * 6;
            [0, 1, 2].forEach(function (k) {
                var r0 = 0.9 - k * 0.28, pts = [];
                for (var j = 0; j <= 14; j++) { var a = tt * 7 + k * 2.1 + j / 14 * Math.PI * 1.3, rr = r0 * (1 - j / 40); pts.push(S(F.at(cu + Math.cos(a) * ru * 0.42 * rr, cv + 0.05 + Math.sin(a) * rv * 0.36 * rr, SEAT - 0.07))); }
                wIn += '<path d="M ' + pts.map(function (p) { return _f(p[0]) + ' ' + _f(p[1]); }).join(' L ') + '" fill="none" stroke="' + C.swirl + '" stroke-width="' + _f(Math.max(1.4, pxm * 0.012)) + '" stroke-linecap="round" opacity="' + _f(Math.min(1, fl * 4) * (1 - Math.max(0, fl - 0.8) * 5)) + '"/>';
            });
        }
        g += '<g clip-path="url(#' + id + 'h)">' + wIn + '</g>';
        // 蓋子：門軸在座圈後緣（v＝0.16）往上翻 lid×88°；蓋著看到綠色上面、掀起來看到比較淡的背面
        var hv = TD - 0.005, hy = SEAT + 0.004, th = lid * 88 * Math.PI / 180, LT = 0.016;
        function lidPts(yo) { return oval(cu, cv, ru + 0.008, rv + 0.01, 0).map(function (p, i) { var a = i / 64 * Math.PI * 2, dv = cv + Math.sin(a) * (rv + 0.01) - hv, du = Math.cos(a) * (ru + 0.008); return S(F.at(cu + du, hv + dv * Math.cos(th) - yo * Math.sin(th), hy + dv * Math.sin(th) + yo * Math.cos(th))); }); }
        var lo = lidPts(0), lt = lidPts(LT);
        g += '<path d="' + _polyD(hull(lo.concat(lt))) + '" fill="' + lidC.side + '" stroke="' + lidC.edge + '" stroke-width="' + _f(sw) + '" stroke-linejoin="round"/>';
        g += '<path d="' + _polyD(th < Math.PI / 3 ? lt : lo) + '" fill="' + (th < Math.PI / 3 ? C.lid : shade(C.lid, 0.3)) + '" stroke="' + lidC.edge + '" stroke-width="' + _f(sw) + '" stroke-linejoin="round"/>';
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, L, 0), F.at(0, L, 0)].map(S);
        // 小人腿短：坐太後面腳會落在馬桶洞裡（像蹲著），坐在偏前面、屁股陷進座圈一點，腳垂到前緣外面
        var seat = F.at(cu, 0.345, SEAT - 0.02), st = F.at(cu, L + 0.12, 0), fr = F.at(cu - 0.35, L + 0.45, 0);
        var spots = { sit: { seat: seat, stand: { x: st[0], z: st[2] }, from: { x: fr[0], z: fr[2] }, view: 'side', mirror: place === 'leftWall' } };
        return { name: '馬桶', place: place, size: { w: W, l: L, h: TH }, svg: '<g class="rf-toilet" data-furniture="toilet">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect(), spots: spots, _frame: F };
    }

    // 🛁 浴缸兼淋浴：1.30×0.65 缸緣 0.30（小房 1.15×0.60）。鼠尾草綠外壁、奶油白缸緣和裡面。
    //   牆太矮（0.68）掛不到蓮蓬頭和浴簾 → 跟廚房吊櫃、鏡櫃同一招：缸後面和右邊各立一塊磁磚牆（高 1.45；下半鼠尾草綠小磁磚＝跟腰牆同高、上半奶油白大磁磚），
    //   左前角一根細金屬柱撐 L 型浴簾桿（左邊一條＋前面一條，高 1.30＝小人站在缸裡頭也不會冒出來）。蓮蓬頭和水龍頭在後牆右邊；後牆左邊一塊淺木小層板放兩瓶。
    //   opt.fill 0～1＝水放多滿（0＝空缸）；opt.bubbles＝泡泡浴（預設有水就有）；opt.curtain 0～1＝浴簾拉上多少（0＝收在右邊一小束、1＝左邊＋前面都遮住）；
    //   opt.shower 0～1＝蓮蓬頭出水；opt.steam 0～1＝熱氣；opt.t＝時間（水線、泡泡、熱氣會動）。預設靠後牆右邊角落。
    //   人要泡在裡面：用 personBathing（缸 → 人後面那半水 → 人（只畫在缸口往上那塊）→ 人前面那半水 → 浴簾），浴簾拉上時人在簾子上變淡淡的剪影。
    function bathtub(room, opt) {
        opt = opt || {};
        var D = room.dims, small = isSmall(room, opt), W = small ? 1.15 : 1.30, L = small ? 0.60 : 0.65, PT = 0.04, TW = W - PT, RIM = 0.30, FLOOR = 0.07, PH = 1.45, ROD = 1.30;
        // opt.stall＝玻璃淋浴間（宿舍淋浴間）：缸身換成矮地台（止水邊 4.5 公分），浴簾換成兩片玻璃（左邊整片＋前面右半片，左前留開口），
        //   磁磚牆、層板、蓮蓬頭、出水、熱氣、人站進去那套（personBathing／actionTubPos）全部照舊；只有「淋浴」，不能泡澡。
        var stall = !!opt.stall;
        if (stall) { W = opt.w || 0.95; L = opt.l || 0.85; TW = W - PT; RIM = 0.045; FLOOR = 0.03; }
        var gap = opt.gap != null ? opt.gap : 0.02, place = opt.place || 'back', along = opt.along != null ? opt.along : Math.max(0, (D.iR - D.iL) - W - gap * 2);
        var F = wallLine(room, place, along, W, gap);
        var C = Object.assign({ body: '#b7cba8', rim: '#f6efe2', inner: '#efe6d4', tile: '#f3ecdd', tileLow: '#bdd2b1', tileLine: '#8fa983', tileLine2: '#d8cbb2', metal: '#c4bdb3', wood: '#e2bf8f', water: '#d6edf5', curtain: '#f6efe2', hem: '#c3dab4', bottleA: '#f6efe2', bottleB: '#c3dab4' }, opt.colors || {});
        var bodyC = tone(C.body, -0.42), panelC = tone(C.tile, -0.3), met = tone(C.metal, -0.4), wood = tone(C.wood, -0.4), rimC = tone(C.rim, -0.36);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), sw = Math.max(1, pxm * 0.008), lw = Math.max(1, pxm * 0.006), t = opt.t || 0;
        var WH = (room.bathroom && room.bathroom.wainscot) || Math.min(0.34, D.wallH * 0.5);
        function cl(x) { return Math.max(0, Math.min(1, x || 0)); }
        var fill = stall ? 0 : cl(opt.fill), cur = stall ? 0 : cl(opt.curtain), shw = cl(opt.shower), stm = cl(opt.steam), bub = opt.bubbles != null ? !!opt.bubbles : fill > 0.05;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        function P(u, v, y) { return S(F.at(u, v, y)); }
        function quad(u0, u1, v0, v1, y) { return [P(u0, v0, y), P(u1, v0, y), P(u1, v1, y), P(u0, v1, y)]; }
        function line(a, b, col, w, extra) { return '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + col + '" stroke-width="' + _f(w) + '" stroke-linecap="round"' + (extra || '') + '/>'; }
        // 一面磁磚牆的正面：at(s,y)→畫面點，s＝沿著牆走幾公尺
        function tileFace(at, len, H) {
            var q = function (s0, s1, y0, y1) { return _polyD([at(s0, y0), at(s1, y0), at(s1, y1), at(s0, y1)]); }, o = '', tl = '';
            o += '<path d="' + q(0, len, 0, H) + '" fill="' + C.tile + '"/><path d="' + q(0, len, 0, WH) + '" fill="' + C.tileLow + '"/>';
            for (var y = 0.1; y < WH - 0.03; y += 0.1) tl += line(at(0, y), at(len, y), C.tileLine, lw);
            for (var s = 0.1; s < len - 0.01; s += 0.1) tl += line(at(s, 0), at(s, WH - 0.025), C.tileLine, lw);
            for (var y2 = WH + 0.2; y2 < H - 0.03; y2 += 0.2) tl += line(at(0, y2), at(len, y2), C.tileLine2, lw);
            for (var s2 = 0.2; s2 < len - 0.01; s2 += 0.2) tl += line(at(s2, WH), at(s2, H - 0.01), C.tileLine2, lw);
            o += '<g opacity="0.55">' + tl + '</g>';
            o += '<path d="' + q(0, len, WH - 0.025, WH) + '" fill="' + C.rim + '"/>' + line(at(0, WH - 0.025), at(len, WH - 0.025), C.tileLine, lw, ' stroke-opacity="0.6"');
            return o;
        }
        var tb = PT, tf = PT + L, hu = TW - 0.22, u = '';
        _rfState._collect = [];
        u += _shadowUnder(room, F, W, tf, id, 0.18);
        // 後面那塊磁磚牆 → 右邊那塊（面朝左、鏡頭看得到）
        u += box(room, F, 0, W, 0, PT, 0, PH, panelC, { round: 0.008 });
        u += tileFace(function (s, y) { return P(s, PT + 0.001, y); }, TW, PH);
        u += box(room, F, TW, W, PT, tf, 0, PH, panelC, { round: 0.008 });
        u += tileFace(function (s, y) { return P(TW - 0.001, PT + s, y); }, L, PH);
        // 小層板＋兩瓶（洗髮精、沐浴乳）
        u += box(room, F, 0.1, 0.45, PT, PT + 0.12, 0.64, 0.665, wood, { round: 0.008 });
        u += cyl(room, F, 0.2, PT + 0.06, 0.036, 0.034, 0.665, 0.83, tone(C.bottleA, -0.36), { top: C.bottleA });
        u += cyl(room, F, 0.2, PT + 0.06, 0.016, 0.016, 0.83, 0.87, tone(C.bottleB, -0.4), { top: C.bottleB });
        u += box(room, F, 0.2, 0.25, PT + 0.05, PT + 0.07, 0.86, 0.875, tone(C.bottleB, -0.4), { round: 0.005 });
        u += cyl(room, F, 0.33, PT + 0.06, 0.034, 0.032, 0.665, 0.81, tone(C.bottleB, -0.4), { top: C.bottleB });
        u += cyl(room, F, 0.33, PT + 0.06, 0.024, 0.024, 0.81, 0.84, tone(C.bottleA, -0.36), { top: C.bottleA });
        // 蓮蓬頭：直管從水龍頭上去、上面一支斜臂、圓圓的花灑；下面一個水龍頭（調溫把手＋出水口）
        var pw = Math.max(2, pxm * 0.022);
        u += line(P(hu, PT + 0.015, 0.48), P(hu, PT + 0.015, 1.3), met.edge, pw + 2) + line(P(hu, PT + 0.015, 0.48), P(hu, PT + 0.015, 1.3), C.metal, pw);
        u += line(P(hu, PT + 0.015, 1.3), P(hu, PT + 0.13, 1.37), met.edge, pw + 2) + line(P(hu, PT + 0.015, 1.3), P(hu, PT + 0.13, 1.37), C.metal, pw);
        u += cyl(room, F, hu, PT + 0.15, 0.055, 0.06, 1.34, 1.37, met, { top: shade(C.metal, 0.2) });
        u += box(room, F, hu - 0.075, hu + 0.075, PT, PT + 0.045, 0.42, 0.5, met, { round: 0.015 });
        u += box(room, F, hu - 0.02, hu + 0.02, PT + 0.03, PT + 0.08, 0.455, 0.475, met, { round: 0.008 });
        u += box(room, F, hu - 0.24, hu - 0.19, PT, PT + 0.1, 0.36, 0.39, met, { round: 0.01 });
        if (stall) {
        // 淋浴地台：矮矮一圈止水邊 → 裡面的地磚（縫 0.15）→ 排水孔；hole＝人站的那塊（clip 用，前面止水邊擋住腳底一點點）
        u += box(room, F, 0, TW, tb, tf, 0, RIM, tone(C.rim, -0.3), { round: 0.01 });
        var hole = quad(0.035, TW - 0.035, tb + 0.01, tf - 0.035, RIM), holeD = roundPath(hole, pxm * 0.02), tg = '';
        u += '<clipPath id="' + id + 'h"><path d="' + holeD + '"/></clipPath>';
        u += '<path d="' + holeD + '" fill="' + C.inner + '" stroke="' + rimC.edge + '" stroke-width="' + _f(sw) + '" stroke-opacity="0.7"/>';
        for (var gu = 0.035 + 0.15; gu < TW - 0.05; gu += 0.15) tg += line(P(gu, tb + 0.01, RIM), P(gu, tf - 0.035, RIM), C.tileLine, lw);
        for (var gv = tb + 0.01 + 0.15; gv < tf - 0.05; gv += 0.15) tg += line(P(0.035, gv, RIM), P(TW - 0.035, gv, RIM), C.tileLine, lw);
        var dr = P(TW * 0.55, tb + L * 0.5, RIM);
        u += '<g clip-path="url(#' + id + 'h)" opacity="0.5">' + tg + '</g>' +
            '<ellipse cx="' + _f(dr[0]) + '" cy="' + _f(dr[1]) + '" rx="' + _f(pxm * 0.035) + '" ry="' + _f(pxm * 0.018) + '" fill="' + met.side + '" stroke="' + met.edge + '" stroke-width="' + _f(lw) + '"/>';
        } else {
        // 缸身（鼠尾草綠）→ 奶油白缸緣（頂面＋前面一條收邊）→ 缸口（裡面）
        u += box(room, F, 0, TW, tb, tf, 0, RIM, bodyC, { round: 0.03 });
        u += '<path d="' + roundPath(quad(0, TW, tb, tf, RIM), pxm * 0.03) + '" fill="' + C.rim + '" stroke="' + rimC.edge + '" stroke-width="' + _f(sw) + '"/>';
        u += '<path d="' + _polyD([P(0.01, tf, RIM - 0.035), P(TW - 0.01, tf, RIM - 0.035), P(TW - 0.01, tf, RIM), P(0.01, tf, RIM)]) + '" fill="' + C.rim + '"/>';
        var hole = quad(0.055, TW - 0.055, tb + 0.05, tf - 0.055, RIM), holeD = roundPath(hole, pxm * 0.06);
        u += '<clipPath id="' + id + 'h"><path d="' + holeD + '"/></clipPath>';
        u += '<path d="' + holeD + '" fill="' + shade(C.inner, -0.1) + '" stroke="' + rimC.edge + '" stroke-width="' + _f(sw) + '" stroke-opacity="0.7"/>';
        var dr = P(hu - 0.2, tb + 0.2, FLOOR);
        u += '<g clip-path="url(#' + id + 'h)"><path d="' + roundPath(quad(0.1, TW - 0.1, tb + 0.09, tf - 0.06, FLOOR), pxm * 0.06) + '" fill="' + C.inner + '"/>' +
            '<ellipse cx="' + _f(dr[0]) + '" cy="' + _f(dr[1]) + '" rx="' + _f(pxm * 0.022) + '" ry="' + _f(pxm * 0.012) + '" fill="' + met.side + '"/></g>';
        }
        // 水面（一條 v 範圍；人泡在裡面要拆成人後面／人前面兩半）＋泡泡
        var lev = FLOOR + (RIM - 0.07 - FLOOR) * fill, seed = 7;
        function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
        var BUB = [];
        for (var bi = 0; bi < 40; bi++) {
            var edge = bi < 24, sd = bi % 4, bu = 0.1 + rnd() * (TW - 0.2), bv = tb + 0.1 + rnd() * (L - 0.2);   // 前 24 顆貼著缸邊一圈、後面散在水面
            if (edge) { if (sd === 0) bv = tb + 0.08; else if (sd === 1) bv = tf - 0.08; else if (sd === 2) bu = 0.08; else bu = TW - 0.08; }
            BUB.push([bu, bv, (edge ? 0.03 : 0.022) + rnd() * 0.025, rnd() * 6.28]);
        }
        function water(v0, v1) {
            if (fill <= 0.01) return '';
            var a = Math.max(tb + 0.04, v0), b = Math.min(tf - 0.04, v1); if (b <= a) return '';
            var o = '<g clip-path="url(#' + id + 'h)"><path d="' + _polyD(quad(0.04, TW - 0.04, a, b, lev)) + '" fill="' + C.water + '" opacity="' + (bub ? 0.95 : 0.7) + '"/>';
            if (a <= tb + 0.05) o += line(P(0.1, tb + 0.06, lev), P(TW - 0.1, tb + 0.06, lev), '#ffffff', Math.max(1.2, pxm * 0.01), ' opacity="0.7"');
            if (bub) BUB.forEach(function (q) {
                if (q[1] < a || q[1] >= b) return;
                var c = P(q[0] + Math.sin(t * 0.9 + q[3]) * 0.008, q[1], lev + 0.012 + Math.sin(t * 1.7 + q[3]) * 0.004);
                o += '<circle cx="' + _f(c[0]) + '" cy="' + _f(c[1]) + '" r="' + _f(q[2] * pxm) + '" fill="#ffffff" stroke="#b9d3df" stroke-width="' + _f(Math.max(1, pxm * 0.006)) + '"/>';
            });
            return o + '</g>';
        }
        // ── 上面那層：蓮蓬頭出水 → 浴簾 → 桿子、柱子、掛環 → 熱氣
        var ov = '';
        if (shw > 0.01) {
            var nz = [hu, PT + 0.15, 1.335], yb = fill > 0.01 ? lev : FLOOR;
            for (var wk = 0; wk < 7; wk++) {
                var du = (wk - 3) * 0.018, dv = ((wk % 3) - 1) * 0.02;
                ov += line(P(nz[0] + du, nz[1] + dv, nz[2]), P(nz[0] + du * 4.5, nz[1] + dv * 4 + 0.06, yb), '#7cc3ea', Math.max(1.3, pxm * 0.009), ' stroke-dasharray="' + _f(pxm * 0.06) + ' ' + _f(pxm * 0.035) + '" stroke-dashoffset="' + _f(-t * pxm * 1.4 - wk * 9) + '" opacity="' + _f(0.85 * shw) + '"');
            }
            ov = '<g class="rf-shower">' + ov + '</g>';
        }
        if (stall) {
        // 兩片玻璃畫在人前面（鏡頭在淋浴間左前方，左片、前片都隔在鏡頭和人中間）：淡藍半透明＋兩條斜反光＋金屬細框；遠的左片先畫
        var GT = 1.42, GV = tf - 0.012;
        var pane = function (a, b) {
            var q = [P(a[0], a[1], RIM), P(b[0], b[1], RIM), P(b[0], b[1], GT), P(a[0], a[1], GT)], o = '';
            o += '<path d="' + _polyD(q) + '" fill="#e2f2f7" fill-opacity="0.22"/>';
            [[0.18, 0.1], [0.34, 0.05]].forEach(function (k) {
                var at = function (f, y) { return P(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, y); };
                o += line(at(k[0], GT - 0.12), at(k[0] + 0.22, GT - 0.62), '#ffffff', Math.max(1.5, pxm * k[1] * 0.3), ' opacity="0.45"');
            });
            o += '<path d="' + _polyD(q) + '" fill="none" stroke="' + met.edge + '" stroke-width="' + _f(sw * 2.4) + '" stroke-linejoin="round"/>' +
                '<path d="' + _polyD(q) + '" fill="none" stroke="' + C.metal + '" stroke-width="' + _f(sw * 1.1) + '" stroke-linejoin="round"/>';
            return o;
        };
        ov += pane([0.012, tb], [0.012, GV]) + pane([TW * 0.45, GV], [TW, GV]);
        } else {
        var CU = 0.06, CV = tf - 0.035, LS = CV - tb, FS = TW - 0.008 - CU, RL = LS + FS, BUN = 0.17, s0 = (1 - cur) * (RL - BUN), NF = 18;
        var rp = function (s, y) { return s <= LS ? P(CU, tb + s, y) : P(CU + (s - LS), CV, y); };   // var：熱氣在這個 else 外面也要用（strict 模式區塊裡的 function 出不去）
        var YB = RIM + 0.035, YT = ROD - 0.02, HEM = 0.13, cc = tone(C.curtain, -0.3), hc = tone(C.hem, -0.4), clipD = '', curt = '';
        function seg(a, b) {   // 浴簾 a～b 那段（同一面，不跨轉角）
            if (b - a < 0.005) return '';
            var n = Math.max(1, Math.round((b - a) / (RL - s0) * NF)), o = '', top = [], bot = [];
            for (var i = 0; i <= n; i++) { var s = a + (b - a) * i / n; top.push(rp(s, YT)); bot.push(rp(s, YB + (i % 2 ? 0.018 : 0))); }
            clipD += '<path d="' + _polyD(top.concat(bot.slice().reverse())) + '"/>';
            for (var j = 0; j < n; j++) {
                var sa = a + (b - a) * j / n, sb = a + (b - a) * (j + 1) / n, dk = j % 2 ? -0.07 : 0;
                o += '<path d="' + _polyD([rp(sa, YT), rp(sb, YT), rp(sb, YB + HEM), rp(sa, YB + HEM)]) + '" fill="' + shade(C.curtain, dk) + '"/>';
                o += '<path d="' + _polyD([rp(sa, YB + HEM), rp(sb, YB + HEM), rp(sb, YB + (j % 2 ? 0 : 0.018)), rp(sa, YB + (j % 2 ? 0.018 : 0))]) + '" fill="' + shade(C.hem, dk) + '"/>';
                if (j) o += line(rp(sa, YT), rp(sa, YB + (j % 2 ? 0.018 : 0)), cc.edge, Math.max(0.8, pxm * 0.005), ' stroke-opacity="0.35"');
            }
            o += '<path d="' + _polyD(top.concat(bot.slice().reverse())) + '" fill="none" stroke="' + cc.edge + '" stroke-width="' + _f(sw) + '" stroke-linejoin="round"/>';
            for (var r = 0; r <= n; r++) { var rr = rp(a + (b - a) * r / n, ROD); o += '<circle cx="' + _f(rr[0]) + '" cy="' + _f(rr[1] + pxm * 0.012) + '" r="' + _f(Math.max(1.5, pxm * 0.012)) + '" fill="none" stroke="' + met.edge + '" stroke-width="' + _f(Math.max(1, pxm * 0.006)) + '"/>'; }
            return o;
        }
        curt += seg(s0, Math.min(RL, LS)) + seg(Math.max(s0, LS), RL);
        ov += curt;
        // L 型浴簾桿兩頭鎖在牆上：後牆、右牆各一個圓固定座（不用左前角立柱撐：從前面看會跟左邊那段桿子疊成一直線，看不出是什麼）
        //   固定座是貼牆的圓盤（牆面一圈、往外 0.012 一圈，外框＝兩圈的 hull，正面＝外圈）。桿子離後牆左邊緣 0.06（CU），圓盤整個落在磁磚上，不會半個掛在牆邊外。
        function flange(at) {
            var back = [], front = [];
            for (var k = 0; k < 20; k++) { var fa = k / 20 * Math.PI * 2; back.push(at(Math.cos(fa) * 0.03, Math.sin(fa) * 0.03, 0)); front.push(at(Math.cos(fa) * 0.026, Math.sin(fa) * 0.026, 0.014)); }
            return '<path d="' + _polyD(hull(back.concat(front))) + '" fill="' + met.side + '" stroke="' + met.edge + '" stroke-width="' + _f(sw) + '" stroke-linejoin="round"/>' +
                '<path d="' + _polyD(front) + '" fill="' + shade(C.metal, 0.15) + '" stroke="' + met.edge + '" stroke-width="' + _f(sw * 0.8) + '"/>';
        }
        ov += flange(function (a, b, d) { return P(CU + a, tb + d, ROD + b); });
        ov += flange(function (a, b, d) { return P(TW - d, CV + a, ROD + b); });
        var rw = Math.max(2, pxm * 0.016), rodPts = [rp(0, ROD), rp(LS, ROD), rp(RL + 0.008, ROD)];
        // 轉角撐柱：從桿子轉角直直立到缸緣（兩頭鎖牆之外，轉角也要有柱子撐）
        ov += line(rp(LS, RIM), rp(LS, ROD), met.edge, rw + 2) + line(rp(LS, RIM), rp(LS, ROD), C.metal, rw);
        ov += '<path d="M ' + rodPts.map(function (q) { return _f(q[0]) + ' ' + _f(q[1]); }).join(' L ') + '" fill="none" stroke="' + met.edge + '" stroke-width="' + _f(rw + 2) + '" stroke-linejoin="round" stroke-linecap="round"/>';
        ov += '<path d="M ' + rodPts.map(function (q) { return _f(q[0]) + ' ' + _f(q[1]); }).join(' L ') + '" fill="none" stroke="' + C.metal + '" stroke-width="' + _f(rw) + '" stroke-linejoin="round" stroke-linecap="round"/>';
        }
        var steamS = '';   // 熱氣：人泡在裡面時畫在人後面（畫在前面會像臉上掛兩條淚）
        if (stm > 0.01) {
            [0.2, 0.62, 0.85].forEach(function (f, k) {
                var base = cur > 0.5 ? rp(LS + FS * f, ROD + 0.03) : P(TW * f, tb + L * 0.55, lev + 0.03), ph = t * 1.3 + k * 2.1, pts = [];
                for (var j = 0; j <= 10; j++) { var y = j / 10; pts.push([base[0] + Math.sin(ph + y * 5) * pxm * 0.035 * y, base[1] - (0.05 + y * 0.32 + (t * 0.08 + k * 0.33) % 0.12) * pxm]); }
                steamS += '<path d="M ' + pts.map(function (q) { return _f(q[0]) + ' ' + _f(q[1]); }).join(' L ') + '" fill="none" stroke="#ffffff" stroke-width="' + _f(Math.max(2, pxm * 0.025)) + '" stroke-linecap="round" opacity="' + _f(0.6 * stm) + '"/>';
            });
        }
        var clipUp = hull(hole.concat(hole.map(function (q) { return [q[0], q[1] - 900]; })));
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, tf, 0), F.at(0, tf, 0)].map(S);
        var st = F.at(TW * (stall ? 0.22 : 0.36), tf + (stall ? 0.25 : 0.28), 0);   // 淋浴間：站在左前開口前面
        var spots = { bath: { stand: { x: st[0], z: st[2] }, in: F.at(TW * 0.36, tb + L * 0.5, FLOOR), shower: F.at(hu - 0.04, tb + L * 0.42, FLOOR), soak: 0.28, view: 'front' } };
        if (stall) spots.bath.hopH = 0.06;   // 跨過矮止水邊，不用像跨缸緣那樣跳 0.42
        return { name: stall ? '淋浴間' : '浴缸', place: place, size: { w: W, l: tf, h: PH }, svg: '<g class="rf-tub" data-furniture="bathtub">' + u + water(-9, 9) + ov + steamS + '</g>',
            layers: { under: u, over: ov, steam: steamS }, footprint: fp, depth: _camDist(room, F.at(W / 2, tf / 2, 0)), boxes: _endCollect(), spots: spots,
            _frame: F, _water: water, _clip: clipUp, _curtainClip: clipD, _curtain: cur, _mat: { u: TW * 0.36, v: tf }, _small: small };
    }
    // 🧽 浴室踏墊：0.55×0.40 貼地，奶油白中間＋鼠尾草綠一圈邊。擺在浴缸前面（小人跨出來剛好踩上去）。
    //   平貼地板：depth 給很遠＝最先畫（人和其他家具都蓋在它上面）。
    function bathMat(room, tubObj, opt) {
        opt = opt || {};
        var F = tubObj._frame, W = tubObj._small ? 0.5 : 0.55, Lm = tubObj._small ? 0.36 : 0.4, cu = tubObj._mat.u, v0 = tubObj._mat.v + 0.06;
        var C = Object.assign({ mat: '#f6efe2', edge: '#c3dab4' }, opt.colors || {});
        var pxm = room.personH / 1.7, g = '';
        function S(p) { return room.project(p[0], p[1], p[2]); }
        function quad(u0, u1, a, b, y) { return [F.at(u0, a, y), F.at(u1, a, y), F.at(u1, b, y), F.at(u0, b, y)].map(S); }
        var ed = tone(C.edge, -0.4);
        g += '<path d="' + roundPath(quad(cu - W / 2, cu + W / 2, v0, v0 + Lm, 0.004), pxm * 0.05) + '" fill="' + C.edge + '" stroke="' + ed.edge + '" stroke-width="' + _f(Math.max(1, pxm * 0.007)) + '"/>';
        g += '<path d="' + roundPath(quad(cu - W / 2 + 0.05, cu + W / 2 - 0.05, v0 + 0.05, v0 + Lm - 0.05, 0.006), pxm * 0.035) + '" fill="' + C.mat + '"/>';
        for (var i = 1; i < 6; i++) { var a = S(F.at(cu - W / 2 + 0.07, v0 + 0.05 + (Lm - 0.1) * i / 6, 0.007)), b = S(F.at(cu + W / 2 - 0.07, v0 + 0.05 + (Lm - 0.1) * i / 6, 0.007)); g += '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + C.edge + '" stroke-width="' + _f(Math.max(1, pxm * 0.006)) + '" stroke-dasharray="' + _f(pxm * 0.012) + ' ' + _f(pxm * 0.012) + '" opacity="0.8"/>'; }
        var fp = quad(cu - W / 2, cu + W / 2, v0, v0 + Lm, 0);
        return { name: '踏墊', size: { w: W, l: Lm, h: 0.01 }, svg: '<g class="rf-mat" data-furniture="bathMat">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(cu, v0, 0)) + 100, flat: true };
    }
    // 🛁 人在浴缸這一刻（泡澡／淋浴）：pos＝actionTubPos 回傳的；p＝{inner（那格 SVG 內容，正面）, box, personH}
    //   還在缸外（跨進去之前、跨出來之後）＝缸整個畫完、人蓋在上面；在缸裡＝缸 → 人後面那半水 → 人（只畫在缸口往上那塊，缸前壁擋住腳）→ 人前面那半水（泡泡蓋住身體）→ 浴簾；
    //   浴簾拉上時，人在簾子上變一個淡淡的鼠尾草綠剪影。回傳的那段直接當浴缸的 svg 丟 compose。
    function personBathing(room, tub, pos, p) {
        var inner = Math.abs(pos.y) > 0.005 ? p.inner.replace(/<ellipse data-mochi="shadow"[^>]*\/>/, '') : p.inner;
        var person = personSeated(room, { x: pos.x, z: pos.z, y: pos.y, sit: 0 }, { inner: inner, box: p.box, personH: p.personH, mirror: p.mirror });
        if (!pos.inside) return tub.svg + person;
        var F = tub._frame, o = F.at(0, 0, 0), v = (pos.x - o[0]) * F.V[0] + (pos.z - o[2]) * F.V[1], cid = 'rf-clip-' + (++_rfState._clipN);
        var out = '<g class="rf-tub" data-furniture="bathtub">' + tub.layers.under + tub._water(-9, v) + (tub._curtain > 0.5 ? '' : tub.layers.steam) +
            '<clipPath id="' + cid + '"><path d="' + _polyD(tub._clip) + '"/></clipPath><g clip-path="url(#' + cid + ')">' + person + '</g>' + tub._water(v, 9) + tub.layers.over + (tub._curtain > 0.5 ? tub.layers.steam : '');
        if (tub._curtain > 0.02 && tub._curtainClip) {
            var sid = 'rf-sil-' + (++_rfState._clipN);
            out += '<defs><filter id="' + sid + 'f" x="-20%" y="-20%" width="140%" height="140%"><feFlood flood-color="#7d9174"/><feComposite in2="SourceAlpha" operator="in"/><feGaussianBlur stdDeviation="2.5"/></filter><clipPath id="' + sid + 'c">' + tub._curtainClip + '</clipPath></defs>' +
                '<g clip-path="url(#' + sid + 'c)" opacity="' + _f(0.22 * Math.min(1, tub._curtain * 1.4)) + '"><g filter="url(#' + sid + 'f)">' + person + '</g></g>';
        }
        return out + '</g>';
    }
    // 浴缸這一刻要畫成什麼（水、浴簾、蓮蓬頭、熱氣）→ 直接丟 bathtub(room, actionBath(id,t))
    function actionBath(id, t) {
        var A = ACTIONS[id]; if (!A) return {};
        var u = Math.max(0, Math.min(1, t / A.len)), g = function (k) { var a = A[k]; return a == null ? 0 : (typeof a === 'number' ? a : _sampleOnce(a, u, function (q) { return q.v; })); };
        return { fill: g('fill'), curtain: g('curtain'), shower: g('shower'), steam: g('steam'), t: t };
    }
    // 這一刻人在哪：hop 0→1＝從踏墊跨進缸裡（中間跳過缸緣）、sink 0→1＝蹲進水裡只露頭（泡澡）；inside＝已經在缸裡（要照缸的前後畫）
    function actionTubPos(id, t, spot) {
        var A = ACTIONS[id], u = Math.max(0, Math.min(1, t / A.len)), sm = function (q) { return q.v; };
        var h = A.hop ? _sampleOnce(A.hop, u, sm) : 0, sk = A.sink ? _sampleOnce(A.sink, u, sm) : 0, tg = A.tubSpot === 'shower' ? spot.shower : spot.in;
        return { x: spot.stand.x + (tg[0] - spot.stand.x) * h, z: spot.stand.z + (tg[2] - spot.stand.z) * h, y: tg[1] * h + Math.sin(Math.PI * h) * (spot.hopH != null ? spot.hopH : 0.42) - sk * (spot.soak || 0.28), inside: h > 0.55 };
    }
        // 🪥 刷牙：站洗手台右前方、側面朝洗手台 → 伸手拿杯子裡的牙刷 → 送到嘴邊（toMouth：手黏到嘴前面）
        //   → 刷（stir 軌：手前後小小來回）、嘴邊冒泡泡（foam）→ 彎腰到洗手盆、開水沖（water）→ 牙刷插回杯子 → 開心。
        //   牙刷和泡泡不是衣櫥的手：decorateFrame 照這一格拳頭和嘴的位置畫上去（held＝牙刷在手上那段，杯子裡就少一支）。
        ACTIONS.brushTeeth = { name: '刷牙', len: 7.0, view: 'side', keys: [
            { t: 0 },
            { t: .08, head: { rot: -3 }, fists: [{ dx: -80, dy: -18, rot: -10 }, {}] },                     // 伸手拿牙刷
            { t: .12, head: { rot: -3 }, fists: [{ dx: -80, dy: -18, rot: -10 }, {}] },
            { t: .2, head: { rot: -2 } },                                                                   // 送到嘴邊（toMouth 接手）
            { t: .66, head: { rot: -2 } },
            { t: .72, body: { rot: -4, dy: 1 }, head: { rot: -9, dy: 3 }, fists: [{ dx: -80, dy: -18, rot: -10 }, {}] },   // 彎腰到洗手盆沖一沖
            { t: .84, body: { rot: -4, dy: 1 }, head: { rot: -9, dy: 3 }, fists: [{ dx: -80, dy: -18, rot: -10 }, {}] },
            { t: .9, head: { rot: -3 }, fists: [{ dx: -80, dy: -18, rot: -10 }, {}] },                      // 插回杯子
            { t: .95, expr: 'happy' },
            { t: 1 } ],
          toMouth: [{ t: 0, v: 0 }, { t: .12, v: 0 }, { t: .2, v: 1 }, { t: .66, v: 1 }, { t: .72, v: 0 }, { t: 1, v: 0 }],
          mouthOff: [-50, 10],
          stir: { u0: .22, u1: .64, turns: 18, rx: 5, ry: 1.5 },
          held: [.11, .89],
          foam: [{ t: 0, v: 0 }, { t: .24, v: 0 }, { t: .34, v: 1 }, { t: .68, v: 1 }, { t: .74, v: 0 }, { t: 1, v: 0 }],
          water: [{ t: 0, v: 0 }, { t: .72, v: 0 }, { t: .74, v: 1 }, { t: .84, v: 1 }, { t: .86, v: 0 }, { t: 1, v: 0 }] };
        // 🧼 洗手：站洗手台正前面、背對鏡頭（面對鏡子）→ 開水、兩手往前伸進洗手盆 → 搓手（rub：兩手一上一下）
        //   → 關水、手收回 → 甩一甩（shake）→ 開心。背面兩隻手都往前伸＝畫在身體和頭後面（foreBoth），只露出身體兩邊一點。
        //   keysBack 兩隻手都寫、用畫面上的方向（fists[0]＝畫面右手；dx＋＝往畫面右），backBoth＝兩隻都照寫的翻。
        ACTIONS.washHands = { name: '洗手', len: 6.0, view: 'back', keys: [{ t: 0 }, { t: 1 }],
          keysBack: [
            { t: 0 },
            { t: .1, body: { rot: -3, dy: 1 }, head: { rot: -4, dy: 3 }, fists: [{ dx: -40, dy: -74 }, { dx: -34, dy: -70 }] },
            { t: .66, body: { rot: -3, dy: 1 }, head: { rot: -4, dy: 3 }, fists: [{ dx: -40, dy: -74 }, { dx: -34, dy: -70 }] },
            { t: .74, fists: [{ dx: 10, dy: -30 }, { dx: -10, dy: -30 }] },
            { t: .9, fists: [{ dx: 10, dy: -30 }, { dx: -10, dy: -30 }], expr: 'happy' },
            { t: 1 } ],
          backBoth: true, foreBoth: [.06, .7],
          rub: { u0: .16, u1: .62, hz: 3, amp: 5 },
          shake: { u0: .75, u1: .89, hz: 6, amp: 6 },
          water: [{ t: 0, v: 0 }, { t: .06, v: 0 }, { t: .1, v: 1 }, { t: .66, v: 1 }, { t: .7, v: 0 }, { t: 1, v: 0 }] };
        // 🫧 洗臉（12-14）：跟洗手同一個站位（背對鏡頭、面對鏡子）→ 開水、兩手伸進洗手盆捧水 → 低頭把水捧到臉上，兩次
        //   → 關水、手放下 → 開心。背面兩隻手照洗手那套（backBoth、foreBoth）；捧到臉上那幾格手在頭前面＝被頭擋住
        ACTIONS.washFace = { name: '洗臉', len: 6.0, view: 'back', keys: [   // 側面（洗手台在側牆）：彎腰兩手伸進洗手盆 → 捧到臉前
            { t: 0 },
            { t: .1, body: { rot: -5, dy: 2 }, head: { rot: -8, dy: 4 }, fists: [{ dx: -64, dy: -40 }, { dx: -58, dy: -38 }] },
            { t: .2, body: { rot: -3, dy: 1 }, head: { rot: -10, dy: 6 }, fists: [{ dx: -40, dy: -150, rot: 30 }, { dx: -34, dy: -146, rot: 30 }] },
            { t: .3, body: { rot: -5, dy: 2 }, head: { rot: -8, dy: 4 }, fists: [{ dx: -64, dy: -40 }, { dx: -58, dy: -38 }] },
            { t: .4, body: { rot: -3, dy: 1 }, head: { rot: -10, dy: 6 }, fists: [{ dx: -40, dy: -150, rot: 30 }, { dx: -34, dy: -146, rot: 30 }] },
            { t: .56, body: { rot: -3, dy: 1 }, head: { rot: -10, dy: 6 }, fists: [{ dx: -40, dy: -150, rot: 30 }, { dx: -34, dy: -146, rot: 30 }] },
            { t: .66 },
            { t: .9, expr: 'happy' },
            { t: 1 } ],
          keysBack: [
            { t: 0 },
            { t: .1, body: { rot: -3, dy: 1 }, head: { rot: -4, dy: 3 }, fists: [{ dx: -40, dy: -74 }, { dx: -34, dy: -70 }] },
            { t: .2, body: { rot: -5, dy: 2 }, head: { rot: -6, dy: 9 }, fists: [{ dx: -26, dy: -118 }, { dx: -20, dy: -114 }] },
            { t: .3, body: { rot: -3, dy: 1 }, head: { rot: -4, dy: 3 }, fists: [{ dx: -40, dy: -74 }, { dx: -34, dy: -70 }] },
            { t: .4, body: { rot: -5, dy: 2 }, head: { rot: -6, dy: 9 }, fists: [{ dx: -26, dy: -118 }, { dx: -20, dy: -114 }] },
            { t: .56, body: { rot: -5, dy: 2 }, head: { rot: -6, dy: 9 }, fists: [{ dx: -26, dy: -118 }, { dx: -20, dy: -114 }] },
            { t: .66, fists: [{ dx: 10, dy: -30 }, { dx: -10, dy: -30 }] },
            { t: .9, fists: [{ dx: 10, dy: -30 }, { dx: -10, dy: -30 }], expr: 'happy' },
            { t: 1 } ],
          backBoth: true, foreBoth: [.06, .62],
          water: [{ t: 0, v: 0 }, { t: .06, v: 0 }, { t: .1, v: 1 }, { t: .56, v: 1 }, { t: .6, v: 0 }, { t: 1, v: 0 }] };
        // 🧺 擦手：站毛巾架正前面、臉朝牆 → 兩手舉高抓毛巾 → 拿下來到肚子前面（架上毛巾不見）
        //   → 毛巾包著兩手搓一搓（rub）→ 舉回去掛好 → 開心。毛巾在手上那段（towelHeld）由 decorateFrame 畫在近手後面、遠手前面。
        // 呼叫端可以在洗手做完、房間有毛巾架時接著走過去擦手（擦完就站著）。
        ACTIONS.dryHands = { name: '擦手', len: 5.0, view: 'side', keys: [
            { t: 0 },
            { t: .1, head: { rot: 2 }, fists: [{ dx: -58, dy: -34, rot: -15 }, { dx: -52, dy: -30, rot: -15 }] },   // 舉手抓毛巾
            { t: .17, head: { rot: 2 }, fists: [{ dx: -58, dy: -34, rot: -15 }, { dx: -52, dy: -30, rot: -15 }] },
            { t: .27, head: { rot: -6, dy: 2 }, fists: [{ dx: -34, dy: -22 }, { dx: -28, dy: -20 }] },                        // 拿到肚子前面、低頭看
            { t: .68, head: { rot: -6, dy: 2 }, fists: [{ dx: -34, dy: -22 }, { dx: -28, dy: -20 }] },
            { t: .78, head: { rot: 2 }, fists: [{ dx: -58, dy: -34, rot: -15 }, { dx: -52, dy: -30, rot: -15 }] },   // 舉回去掛
            { t: .84, head: { rot: 2 }, fists: [{ dx: -58, dy: -34, rot: -15 }, { dx: -52, dy: -30, rot: -15 }] },
            { t: .92, expr: 'happy' },
            { t: 1 } ],
          keysBack: [
            { t: 0 },
            { t: .1, head: { rot: -4, dy: -2 }, fists: [{ dx: 26, dy: -96 }, { dx: -26, dy: -96 }] },
            { t: .17, head: { rot: -4, dy: -2 }, fists: [{ dx: 26, dy: -96 }, { dx: -26, dy: -96 }] },
            { t: .27, head: { rot: 0, dy: 3 }, fists: [{ dx: -12, dy: -40 }, { dx: 12, dy: -40 }] },
            { t: .68, head: { rot: 0, dy: 3 }, fists: [{ dx: -12, dy: -40 }, { dx: 12, dy: -40 }] },
            { t: .78, head: { rot: -4, dy: -2 }, fists: [{ dx: 26, dy: -96 }, { dx: -26, dy: -96 }] },
            { t: .84, head: { rot: -4, dy: -2 }, fists: [{ dx: 26, dy: -96 }, { dx: -26, dy: -96 }] },
            { t: .92, expr: 'happy' },
            { t: 1 } ],
          backBoth: true, foreBoth: [.06, .88],
          towelHeld: [.16, .8],
          rub: { u0: .3, u1: .66, hz: 3, amp: 5 } };
        // 💇 擦頭髮（12-14 淋浴完接著做）：站毛巾架正前面 → 舉手拿毛巾（架上毛巾不見，同擦手 towelHeld）→ 蓋到頭上、兩手隔著毛巾在頭頂搓（towelHead 那段
        //   由 decorateFrame 畫成蓋在頭上的毛巾，rub 讓手和毛巾一起晃）→ 拿下來掛回去 → 甩甩頭、開心。工作台：淋浴完、房間有毛巾架＝自己走過去擦。
        ACTIONS.dryHair = { name: '擦頭髮', len: 8.0, view: 'side', keys: [
            { t: 0 },
            { t: .08, head: { rot: 2 }, fists: [{ dx: -58, dy: -34, rot: -15 }, { dx: -52, dy: -30, rot: -15 }] },   // 舉手抓毛巾
            { t: .14, head: { rot: 2 }, fists: [{ dx: -58, dy: -34, rot: -15 }, { dx: -52, dy: -30, rot: -15 }] },
            { t: .22, head: { rot: -8, dy: 4 }, fists: [{ dx: 4, dy: -252, rot: -30 }, { dx: 22, dy: -258, rot: 20 }], expr: 'hum' },   // 蓋到頭上、低一點頭（手在毛巾底下）
            { t: .70, head: { rot: -8, dy: 4 }, fists: [{ dx: 4, dy: -252, rot: -30 }, { dx: 22, dy: -258, rot: 20 }], expr: 'hum' },
            { t: .78, head: { rot: 2 }, fists: [{ dx: -58, dy: -34, rot: -15 }, { dx: -52, dy: -30, rot: -15 }] },   // 掛回去
            { t: .84, head: { rot: 2 }, fists: [{ dx: -58, dy: -34, rot: -15 }, { dx: -52, dy: -30, rot: -15 }] },
            { t: .89, head: { rot: -7 } }, { t: .92, head: { rot: 7 } }, { t: .95, head: { rot: 0 }, expr: 'happy' },   // 甩甩頭
            { t: 1 } ],
          keysBack: [
            { t: 0 },
            { t: .08, head: { rot: -4, dy: -2 }, fists: [{ dx: 26, dy: -96 }, { dx: -26, dy: -96 }] },
            { t: .14, head: { rot: -4, dy: -2 }, fists: [{ dx: 26, dy: -96 }, { dx: -26, dy: -96 }] },
            { t: .22, head: { dy: 4 }, fists: [{ dx: 50, dy: -228 }, { dx: -50, dy: -228 }], expr: 'hum' },
            { t: .70, head: { dy: 4 }, fists: [{ dx: 50, dy: -228 }, { dx: -50, dy: -228 }], expr: 'hum' },
            { t: .78, head: { rot: -4, dy: -2 }, fists: [{ dx: 26, dy: -96 }, { dx: -26, dy: -96 }] },
            { t: .84, head: { rot: -4, dy: -2 }, fists: [{ dx: 26, dy: -96 }, { dx: -26, dy: -96 }] },
            { t: .89, head: { rot: -7 } }, { t: .92, head: { rot: 7 } }, { t: .95, head: { rot: 0 }, expr: 'happy' },
            { t: 1 } ],
          backBoth: true, foreBoth: [.06, .88],
          towelHeld: [.12, .82], towelHead: [.2, .74],
          rub: { u0: .24, u1: .68, hz: 3, amp: 9 } };
        // 💨 吹頭髮（12-14 淋浴完接著做，習慣好、愛漂亮的比較常吹）：站洗手台前（同洗手站位）→ 近手拿吹風機舉到頭側、遠手在頭頂撥頭髮
        //   （dryerHeld 那段由 decorateFrame 畫吹風機＋往頭吹的風；rub 讓撥頭髮的手晃）→ 放下、摸摸頭髮、開心。
        ACTIONS.blowDry = { name: '吹頭髮', len: 9.0, view: 'back', keys: [
            { t: 0 },
            { t: .1, fists: [{ dx: 168, dy: -112, rot: -10 }, { dx: -10, dy: -250, rot: 20 }], expr: 'hum' },
            { t: .45, head: { rot: -6 }, fists: [{ dx: 172, dy: -102, rot: -10 }, { dx: -10, dy: -250, rot: 20 }], expr: 'hum' },
            { t: .55, head: { rot: 6 }, fists: [{ dx: 158, dy: -158, rot: -10 }, { dx: -26, dy: -256, rot: 20 }], expr: 'hum' },
            { t: .84, head: { rot: 0 }, fists: [{ dx: 158, dy: -158, rot: -10 }, { dx: -26, dy: -256, rot: 20 }], expr: 'hum' },
            { t: .9, fists: [{ dx: 130, dy: -30 }, { dx: -10, dy: -200 }] },
            { t: .96, expr: 'happy' },
            { t: 1 } ],
          keysBack: [
            { t: 0 },
            { t: .1, fists: [{ dx: 98, dy: -100 }, { dx: -40, dy: -230 }], expr: 'hum' },
            { t: .45, head: { rot: -6 }, fists: [{ dx: 102, dy: -90 }, { dx: -40, dy: -230 }], expr: 'hum' },
            { t: .55, head: { rot: 6 }, fists: [{ dx: 94, dy: -140 }, { dx: -20, dy: -238 }], expr: 'hum' },
            { t: .84, head: { rot: 0 }, fists: [{ dx: 94, dy: -140 }, { dx: -20, dy: -238 }], expr: 'hum' },
            { t: .9, fists: [{ dx: 84, dy: -30 }, { dx: -20, dy: -200 }] },
            { t: .96, expr: 'happy' },
            { t: 1 } ],
          backBoth: true, foreBoth: [.06, .92],
          dryerHeld: [.08, .9], dryerOn: [.12, .84],
          rub: { u0: .14, u1: .82, hz: 2.2, amp: 7 } };
        // 🚽 上廁所：穿著衣服坐著滑手機、腿上一塊粉彩方格馬賽克（自繪圖樣）。
        //   走過來 → 手往後掀蓋（lid）→ 跳上去坐（sit／land，跟坐餐椅同一套 actionSeat／personSeated）→ 掏手機滑（toMouth 把近手舉到臉前、tap 拇指點點點、
        //   phone＝手機在手上那段、mosaic＝坐著就有馬賽克）→ 站起來 → 手往後按沖水（flush：馬桶裡藍色漩渦）→ 蓋上蓋子。
        ACTIONS.useToilet = { name: '上廁所', len: 10.0, view: 'side', keys: [
            { t: 0 },
            { t: .1 },
            { t: .13, fists: [{ dx: 44, dy: -36, rot: 20 }, {}] },                                         // 手往後掀蓋子
            { t: .17, fists: [{ dx: 44, dy: -60, rot: 20 }, {}] },
            { t: .21 },
            { t: .3, head: { rot: -8, dy: 2 } },                                                            // 坐好、低頭看手機
            { t: .4, head: { rot: -8, dy: 2 }, expr: 'happy' },
            { t: .68, head: { rot: -8, dy: 2 }, expr: 'happy' },
            { t: .74 },
            { t: .81, fists: [{ dx: 40, dy: -88, rot: 20 }, {}] },                                         // 站起來、手往後按沖水
            { t: .85, fists: [{ dx: 40, dy: -82, rot: 20 }, {}] },
            { t: .9, fists: [{ dx: 44, dy: -60, rot: 20 }, {}] },                                          // 蓋上蓋子
            { t: .96, fists: [{ dx: 44, dy: -36, rot: 20 }, {}] },
            { t: 1 } ],
          move: [{ t: 0, v: 0 }, { t: .1, v: 1 }, { t: 1, v: 1 }],
          lid: [{ t: 0, v: 0 }, { t: .13, v: 0 }, { t: .17, v: 1 }, { t: .9, v: 1 }, { t: .96, v: 0 }, { t: 1, v: 0 }],
          sit: [{ t: 0, v: 0 }, { t: .2, v: 0 }, { t: .28, v: 1 }, { t: .72, v: 1 }, { t: .8, v: 0 }, { t: 1, v: 0 }],
          land: [.28, .32],
          toMouth: [{ t: 0, v: 0 }, { t: .28, v: 0 }, { t: .34, v: 1 }, { t: .68, v: 1 }, { t: .73, v: 0 }, { t: 1, v: 0 }],
          mouthOff: [-30, 46],
          phone: [.27, .74],
          tap: { u0: .36, u1: .66, hz: 2.5, amp: 1.6 },
          mosaic: true, mosaicSize: [9, 5], mosaicOff: [82, 78],                                          // 腰到腳整塊蓋住
          flush: [{ t: 0, v: 0 }, { t: .83, v: 0 }, { t: .98, v: 1 }, { t: 1, v: 1 }] };
        // 🚽 上完不沖水（習慣差版，12-14）：前面跟上廁所一樣，站起來就走——不往後按沖水、不蓋蓋子（蓋子一直掀著、沒有漩渦）
        ACTIONS.useToiletLazy = Object.assign({}, ACTIONS.useToilet, { name: '上廁所不沖水',
          keys: ACTIONS.useToilet.keys.filter(function (k) { return k.t <= .74; }).concat([{ t: 1 }]),
          lid: [{ t: 0, v: 0 }, { t: .13, v: 0 }, { t: .17, v: 1 }, { t: 1, v: 1 }],
          flush: [{ t: 0, v: 0 }, { t: 1, v: 0 }] });
        // 🛁 泡澡：站踏墊上、面向鏡頭 → 蹲一下跨進缸裡（hop：手舉起來平衡）→ 蹲進泡泡水裡只露頭（sink）
        //   → 笑瞇瞇左右晃、哼歌 → 站起來 → 跨出來回踏墊。水一直是滿的、熱氣一直冒；浴簾收在右邊。人在哪照 actionTubPos、缸照 actionBath。
        ACTIONS.soakBath = { name: '泡澡', len: 10.0, view: 'front', keys: [
            { t: 0 },
            { t: .06, body: { dy: 3 }, fists: [{ dy: -8 }, { dy: -8 }] },
            { t: .12, body: { dy: -3 }, fists: [{ dy: -30 }, { dy: -30 }] },
            { t: .2 },
            { t: .3, head: { rot: -5 }, expr: 'beam' },
            { t: .44, head: { rot: 5 }, expr: 'beam' },
            { t: .56, head: { rot: -5 }, expr: 'hum' },
            { t: .7, head: { rot: 5 }, expr: 'hum' },
            { t: .8, expr: 'beam' },
            { t: .86, body: { dy: 3 }, fists: [{ dy: -8 }, { dy: -8 }] },
            { t: .91, body: { dy: -3 }, fists: [{ dy: -30 }, { dy: -30 }] },
            { t: 1 } ],
          hop: [{ t: 0, v: 0 }, { t: .08, v: 0 }, { t: .18, v: 1 }, { t: .86, v: 1 }, { t: .96, v: 0 }, { t: 1, v: 0 }],
          sink: [{ t: 0, v: 0 }, { t: .18, v: 0 }, { t: .27, v: 1 }, { t: .79, v: 1 }, { t: .86, v: 0 }, { t: 1, v: 0 }],
          fill: 1,
          steam: [{ t: 0, v: .6 }, { t: .3, v: 1 }, { t: .85, v: 1 }, { t: 1, v: .6 }],
          bare: [.13, .91], sparkles: [[.05, .21], [.83, .98]] };   // 跳進缸那一下冒星光換成光身體、跳出來那一下換回（actionBare）；光身體正面腰上貼馬賽克（decorateFrame）
        // 🚿 淋浴：跨進空缸、站在蓮蓬頭下 → 拉上浴簾（curtain）→ 開水（shower）→ 兩手在頭上搓洗頭（rub；簾子上看得到剪影）、哼歌、冒熱氣
        //   → 關水 → 拉開浴簾 → 跨出來回踏墊。
        ACTIONS.takeShower = { name: '淋浴', len: 10.0, view: 'front', tubSpot: 'shower', keys: [
            { t: 0 },
            { t: .05, body: { dy: 3 }, fists: [{ dy: -8 }, { dy: -8 }] },
            { t: .1, body: { dy: -3 }, fists: [{ dy: -30 }, { dy: -30 }] },
            { t: .16 },
            { t: .3, fists: [{ dx: 40, dy: -112 }, { dx: -40, dy: -112 }], expr: 'hum' },
            { t: .66, fists: [{ dx: 40, dy: -112 }, { dx: -40, dy: -112 }], expr: 'hum' },
            { t: .74, expr: 'beam' },
            { t: .88, body: { dy: 3 }, fists: [{ dy: -8 }, { dy: -8 }] },
            { t: .93, body: { dy: -3 }, fists: [{ dy: -30 }, { dy: -30 }] },
            { t: 1 } ],
          hop: [{ t: 0, v: 0 }, { t: .06, v: 0 }, { t: .16, v: 1 }, { t: .88, v: 1 }, { t: .97, v: 0 }, { t: 1, v: 0 }],
          curtain: [{ t: 0, v: 0 }, { t: .17, v: 0 }, { t: .25, v: 1 }, { t: .78, v: 1 }, { t: .86, v: 0 }, { t: 1, v: 0 }],
          shower: [{ t: 0, v: 0 }, { t: .26, v: 0 }, { t: .29, v: 1 }, { t: .74, v: 1 }, { t: .77, v: 0 }, { t: 1, v: 0 }],
          steam: [{ t: 0, v: 0 }, { t: .3, v: 0 }, { t: .45, v: 1 }, { t: .8, v: 1 }, { t: .95, v: 0 }, { t: 1, v: 0 }],
          rub: { u0: .32, u1: .64, hz: 2.5, amp: 6 },
          bare: [.11, .925], sparkles: [[.03, .19], [.86, .99]] };
    // 🧥 穿浴袍：站掛勾前（後牆＝背對鏡頭，掛勾被頭擋住）→ 伸手拿（robeGrab 起掛勾空了）→ 轉過來面向鏡頭、浴袍抱在胸前（robeHeld）
    //   → 轉一圈冒星光（sparkle，跟衣櫃換衣服同一套）→ robeSwap 那一下換上浴袍＋浴帽 → 面向鏡頭開心。
    //   脫浴袍＝倒過來：先轉一圈換回原本的衣服 → 抱著浴袍 → 轉身掛回去（robeHang 起掛勾上有）。
    // 誰在什麼時候穿哪套＝actionRobe；衣服本身怎麼換＝臥室檔（os_room_kit_bedroom.js）withOutfit 的 'bath'；抱著的那團＝下面 addDecorator。
    ACTIONS.robeOn = { name: '穿浴袍', len: 5.0, view: 'back', keys: [
        { t: 0 },
        { t: .10, head: { rot: -4 }, fists: [{ dx: -56, dy: -100, rot: -20 }, {}] },                      // 伸手到掛勾（側牆站位才看得到）
        { t: .22, head: { rot: -4 }, fists: [{ dx: -56, dy: -100, rot: -20 }, {}] },
        { t: .28, fists: [{ dx: 22, dy: -44 }, { dx: -22, dy: -44 }], expr: 'happy' },                       // 抱在胸前
        { t: .38, body: { dy: 2 }, head: { rot: 5 }, fists: [{ dx: 22, dy: -42 }, { dx: -22, dy: -42 }], expr: 'beam' },
        { t: .46, body: { dy: -8 }, head: { rot: 4 }, fists: [{ dx: -24, dy: -26 }, { dx: 24, dy: -26 }], expr: 'happy' },
        { t: .56, body: { dy: -10 }, head: { rot: -4 }, fists: [{ dx: -28, dy: -32 }, { dx: 28, dy: -32 }], expr: 'beam' },   // 換上的瞬間
        { t: .66, body: { dy: 0 }, expr: 'beam' },
        { t: .82, body: { dy: -2 }, head: { rot: 6 }, fists: [{ dx: -16, dy: -14 }, { dx: 16, dy: -14 }], expr: 'beam' },
        { t: 1, expr: 'happy' } ],
      keysBack: [
        { t: 0 },
        { t: .10, body: { rot: 2 }, head: { rot: -3 }, fists: [{ dx: 58, dy: -150, rot: 20 }, {}] },
        { t: .22, body: { rot: 2 }, head: { rot: -3 }, fists: [{ dx: 58, dy: -150, rot: 20 }, {}] },
        { t: .28 },
        { t: .52, body: { dy: -10 }, fists: [{ dx: -26, dy: -32 }, { dx: 26, dy: -32 }], expr: 'beam' },
        { t: .66 },
        { t: 1 } ],
      sparkle: [.42, .66], robeGrab: .22, robeHeld: [.24, .52], robeSwap: .52, spin: [.40, .66] };
    ACTIONS.robeOff = { name: '脫浴袍', len: 5.0, view: 'back', keys: [
        { t: 0 },
        { t: .06, body: { dy: 2 }, fists: [{ dx: -12, dy: -10 }, { dx: 12, dy: -10 }] },
        { t: .16, body: { dy: -8 }, head: { rot: 4 }, fists: [{ dx: -24, dy: -26 }, { dx: 24, dy: -26 }], expr: 'happy' },
        { t: .26, body: { dy: -10 }, head: { rot: -4 }, fists: [{ dx: -28, dy: -32 }, { dx: 28, dy: -32 }], expr: 'beam' },   // 換回原本衣服的瞬間
        { t: .36, body: { dy: 0 }, fists: [{ dx: 22, dy: -44 }, { dx: -22, dy: -44 }], expr: 'happy' },       // 浴袍抱在胸前
        { t: .50, fists: [{ dx: 22, dy: -44 }, { dx: -22, dy: -44 }], expr: 'happy' },
        { t: .60, head: { rot: -4 }, fists: [{ dx: -56, dy: -100, rot: -20 }, {}] },                      // 掛回去
        { t: .72, head: { rot: -4 }, fists: [{ dx: -56, dy: -100, rot: -20 }, {}] },
        { t: .82 },
        { t: .92, body: { dy: -2 }, expr: 'happy' },
        { t: 1 } ],
      keysBack: [
        { t: 0 },
        { t: .22, body: { dy: -10 }, fists: [{ dx: -26, dy: -32 }, { dx: 26, dy: -32 }], expr: 'beam' },
        { t: .36 },
        { t: .60, body: { rot: 2 }, head: { rot: -3 }, fists: [{ dx: 58, dy: -150, rot: 20 }, {}] },
        { t: .72, body: { rot: 2 }, head: { rot: -3 }, fists: [{ dx: 58, dy: -150, rot: 20 }, {}] },
        { t: .82 },
        { t: 1 } ],
      sparkle: [.08, .34], robeSwap: .24, robeHeld: [.24, .70], robeHang: .70, spin: [.06, .34] };
    // 穿／脫浴袍這一刻：浴袍在不在掛勾上（onHook）、身上是不是浴袍（dressed）、臉朝哪（view：轉圈那段正→背→正；抱著浴袍正面；其他照站位 spot＝null）
    function actionRobe(id, t) {
        var A = ACTIONS[id]; if (!A) return {};
        var u = Math.max(0, Math.min(1, t / A.len)), sp = A.spin, k = (u - sp[0]) / (sp[1] - sp[0]), view = null;
        if (u >= sp[0] && u < sp[1]) view = k < 0.3 || k >= 0.7 ? 'front' : 'back';
        else if (id === 'robeOn' ? u >= A.robeHeld[0] : (u >= sp[1] && u < 0.54) || u >= 0.86) view = 'front';
        return id === 'robeOff' ? { onHook: u >= A.robeHang, dressed: u < A.robeSwap, view: view } : { onHook: u < A.robeGrab, dressed: u >= A.robeSwap, view: view };
    }
    // 浴袍的顏色：主色 → 線色（衣櫥 relColor 推，沒載衣櫥就 shade）、領子腰帶色（往線色混 0.28，跟 robeTop 一樣）。掛勾和抱著那團共用
    function _robeCols(Fc) {
        Fc = Fc || '#f8f5ef';
        var MC = win.MOCHI_CLOTHES, Lc = Fc.toLowerCase() === '#f8f5ef' ? '#cdc3b4' : MC && MC.relColor ? MC.relColor('#cdc3b4', '#f8f5ef', Fc) : shade(Fc, -0.18);
        function mix(a, b, k) {
            var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
            return '#' + [16, 8, 0].map(function (s) { var v = Math.round((x >> s & 255) * (1 - k) + (y >> s & 255) * k); return ('0' + v.toString(16)).slice(-2); }).join('');
        }
        return { F: Fc, L: Lc, B: mix(Fc, Lc, 0.28), I: mix(Fc, Lc, 0.5) };
    }
    // 抱著的那團浴袍：正面／側面才畫（背面在身體前面看不到）；兩個拳頭中間、插在拳頭前面＝拳頭蓋在上面像抱著。extra.robe＝主色
    RF.addDecorator(function (c, id, t, svg, view, extra) {
        if ((id !== 'robeOn' && id !== 'robeOff') || view === 'back') return svg;
        var A = ACTIONS[id], u = Math.max(0, Math.min(0.9999, t / A.len));
        if (u < A.robeHeld[0] || u > A.robeHeld[1]) return svg;
        var fs = ['fist-left', 'fist-right'].map(function (nm) {
            var at = svg.indexOf('<g data-mochi="' + nm + '"'); if (at < 0) return null;
            var j = svg.indexOf('translate(', at), k = svg.indexOf(')', j); if (j < 0 || j > at + 80) return null;
            var xy = svg.slice(j + 10, k).split(/[ ,]+/); return { at: at, x: +xy[0], y: +xy[1] };
        }).filter(Boolean);
        if (!fs.length) return svg;
        var C = _robeCols(extra && extra.robe), at = Math.min.apply(null, fs.map(function (f) { return f.at; }));
        var cx = fs.reduce(function (a, f) { return a + f.x; }, 0) / fs.length, cy = fs.reduce(function (a, f) { return a + f.y; }, 0) / fs.length - 14;
        var w = 150, h = 66, x0 = cx - w / 2, y0 = cy - 30 - h / 2, P = function (x, y) { return _f(x0 + x) + ' ' + _f(y0 + y); }, ol = shade(C.L, -0.3);
        var g = '<g class="rf-robe-held">';
        // 折好的一疊：下面一層（厚度、腰帶色）露一條邊 → 上面一層圓角布塊＋毛巾布點點＋一道折痕＋翻出來的領子角；比身體寬一點，一看就是手上抱著的東西
        var pad = function (dx, dy, ww, hh, fill) { return '<path d="M' + P(dx + 10, dy) + ' L' + P(dx + ww - 10, dy) + ' Q' + P(dx + ww, dy) + ' ' + P(dx + ww, dy + 10) + ' L' + P(dx + ww, dy + hh - 12) + ' Q' + P(dx + ww, dy + hh) + ' ' + P(dx + ww - 12, dy + hh) + ' L' + P(dx + 12, dy + hh) + ' Q' + P(dx, dy + hh) + ' ' + P(dx, dy + hh - 12) + ' L' + P(dx, dy + 10) + ' Q' + P(dx, dy) + ' ' + P(dx + 10, dy) + 'Z" fill="' + fill + '" stroke="' + ol + '" stroke-width="3" stroke-linejoin="round"/>'; };
        g += pad(4, 14, w - 8, h - 8, C.B);
        g += pad(0, 0, w, h - 12, C.F);
        var dots = ''; for (var yy = 10, r = 0; yy < h - 18; yy += 9, r++) for (var xx = 10 + (r % 2 ? 4.5 : 0); xx < w - 8; xx += 9) dots += 'M' + P(xx, yy) + 'h.01';
        g += '<path d="' + dots + '" fill="none" stroke="' + C.L + '" stroke-width="2.6" stroke-linecap="round" opacity=".5"/>';
        g += '<path d="M' + P(14, (h - 12) * 0.55) + ' L' + P(w - 14, (h - 12) * 0.55) + '" fill="none" stroke="' + C.L + '" stroke-width="2.2" stroke-linecap="round"/>';
        g += '<path d="M' + P(w * 0.62, 0) + ' L' + P(w * 0.80, 0) + ' L' + P(w * 0.70, (h - 12) * 0.5) + 'Z" fill="' + C.B + '" stroke="' + C.L + '" stroke-width="2" stroke-linejoin="round"/>';
        g += '</g>';
        return svg.slice(0, at) + g + svg.slice(at);
    });
    // 馬桶這一刻要畫成什麼：蓋子掀多少、沖水到哪 → 直接丟 toilet(room, actionToilet(id,t))
    function actionToilet(id, t) {
        var A = ACTIONS[id]; if (!A) return {};
        var u = Math.max(0, Math.min(1, t / A.len)), sm = function (k) { return k.v; };
        var fl = A.flush ? _sampleOnce(A.flush, u, sm) : 0;
        return { lid: A.lid ? _sampleOnce(A.lid, u, sm) : 0, flush: fl > 0.999 ? 0 : fl, t: t };
    }
    // 洗手台這一刻要畫成什麼：出水多少、杯子裡剩幾支牙刷 → 直接丟 bathSink(room, actionSink(id,t))
    function actionSink(id, t) {
        var A = ACTIONS[id]; if (!A) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { water: A.water ? _sampleOnce(A.water, u, function (k) { return k.v; }) : 0, brushes: A.held && u >= A.held[0] && u <= A.held[1] ? 1 : 2 };
    }
    // 毛巾架這一刻要畫成什麼：毛巾在手上＝架上沒有 → 直接丟 towelRack(room, actionTowel(id,t))
    function actionTowel(id, t) {
        var A = ACTIONS[id]; if (!A || !A.towelHeld) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { towel: !(u >= A.towelHeld[0] && u <= A.towelHeld[1]) };
    }

    // 接到 ROOM_FURNITURE 上（名字跟拆之前一樣）
    RF.dressBathroom = dressBathroom;
    RF.bathSink = bathSink;
    RF.towelRack = towelRack;
    RF.robeHook = robeHook;
    RF.actionRobe = actionRobe;
    RF.toilet = toilet;
    RF.actionToilet = actionToilet;
    RF.bathtub = bathtub;
    RF.bathMat = bathMat;
    RF.personBathing = personBathing;
    RF.actionBath = actionBath;
    // 洗澡這一刻是不是光身體（A.bare 那段）：衣服怎麼脫＝臥室檔 withOutfit 的 'bare'
    RF.actionBare = function (id, t) { var A = ACTIONS[id]; if (!A || !A.bare) return false; var u = t / A.len; return u >= A.bare[0] && u < A.bare[1]; };
    RF.actionTubPos = actionTubPos;
    RF.actionSink = actionSink;
    RF.actionTowel = actionTowel;
    _rfCore.done('bath');
})();
