// ----------------------------------------------------------------
// [檔案] os_room_kit_kitchen.js：廚房的家具和動作。
// 共用的投影、畫法工具、動作播放在 os_room_kit.js（核心），要先載核心再載這支。
// 只有這間用的家具和動作寫在這支；其他場景也用得到的動作放衣櫥。
// 全域：ROOM_FURNITURE 上的 fridge、kitchenCounter、trashBin、islandCart、diningTable、diningChair；動作掛在 ACTIONS。
// ----------------------------------------------------------------
(function () {
    'use strict';
    var win = window;
    var RF = win.ROOM_FURNITURE, _rfCore = RF && RF._core;
    if (!_rfCore) { console.warn('[os_room_kit_kitchen.js] 要先載 os_room_kit.js（核心）'); return; }
    if (_rfCore.parts.kitchen) return;
    var _rfState = _rfCore.S,
        _f = _rfCore._f, roundPath = _rfCore.roundPath, shade = _rfCore.shade, turnFrame = _rfCore.turnFrame, box = _rfCore.box, slab = _rfCore.slab, _polyD = _rfCore._polyD, tone = _rfCore.tone, _camDist = _rfCore._camDist, _endCollect = _rfCore._endCollect, isSmall = _rfCore.isSmall, wallFrame = _rfCore.wallFrame, cyl = _rfCore.cyl, wallLine = _rfCore.wallLine, _shadowUnder = _rfCore._shadowUnder, _F0 = _rfCore._F0, slantLeg = _rfCore.slantLeg, ACTIONS = _rfCore.ACTIONS, actionStir = _rfCore.actionStir, _sampleOnce = _rfCore._sampleOnce;


    // 冰箱：
    //   上冷凍、下冷藏兩扇門；opt.open（0～1）＝下面那扇門開多少（最多轉 100°），開了看得到裡面兩層層板和食物。
    //   門軸放在離鏡頭遠的那一頭 → 門往遠處轉開，不會擋住看裡面。
    // 大小：0.52 寬×0.50 深、高 1.10（小房 0.46×0.46×0.95；矮牆上限牆高×2＋0.05）；預設 leftWall，place 跟衣櫃同一套。
    //   spots.use＝開冰箱時小人站哪、朝哪一面（給 ACTIONS.openFridge 用）。
    function fridge(room, opt) {
        opt = opt || {};
        if (!room || typeof room.project !== 'function' || !room.dims) throw new Error('房間要用新版 makeRoom 產生（要有 project／dims）');
        var D = room.dims, small = isSmall(room, opt);
        var W = opt.width || (small ? 0.46 : 0.52), L = opt.depth || (small ? 0.46 : 0.50);
        var H = Math.min(opt.height || (small ? 0.95 : 1.10), D.wallH * 2 + 0.05);
        var wf = wallFrame(room, opt, W, small, 'leftWall'), F = wf.F;
        var C = Object.assign({ body: '#d9ede6', inside: '#f4fbfd', back: '#dcebf1', handle: '#9aa7a3', food: ['#fffaf1', '#e5485e', '#8fbf8a', '#f2c46d', '#f6b3c4', '#9cc3e6'] }, opt.colors || {});
        var body = tone(C.body, -0.42), inT = tone(C.inside, -0.3), hd = tone(C.handle, -0.35);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), cam = room.cam;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var open = Math.max(0, Math.min(1, +opt.open || 0));
        var BASE = 0.035, T = 0.035, SPLIT = BASE + (H - BASE) * 0.64, VB = L - T;   // VB＝櫃身正面（門貼在它外面）
        var g = '';
        _rfState._collect = [];
        var sh = [F.at(-0.03, -0.01, 0), F.at(W + 0.03, -0.01, 0), F.at(W + 0.03, L + 0.06, 0), F.at(-0.03, L + 0.06, 0)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.035) + '"/></filter></defs>';
        g += '<path d="' + roundPath(sh, pxm * 0.05) + '" fill="#2b1a0c" opacity="0.24" filter="url(#' + id + 'b)"/>';
        g += box(room, F, 0.03, W - 0.03, 0.02, VB - 0.02, 0, BASE, tone(shade(C.body, -0.35), -0.4), { round: 0.012 });
        var bodyP = box(room, F, 0, W, 0, VB, BASE, H, body, { round: 0.045 }), g0 = g; g = '';
        // 門軸：離鏡頭遠的那一頭
        var hingeU = _camDist(room, F.at(0, L, H / 2)) > _camDist(room, F.at(W, L, H / 2)) ? 0 : W, dir = hingeU === 0 ? 1 : -1;
        // 裡面（門開了才看得到）：只畫在開口那一塊裡（clip），從裡往外：底色 → 背板 → 下層食物 → 層板 → 上層食物
        if (open > 0.01) {
            var m = 0.03, oy0 = BASE + 0.03, oy1 = SPLIT - 0.03;
            var hole = [F.at(m, VB + 0.001, oy0), F.at(W - m, VB + 0.001, oy0), F.at(W - m, VB + 0.001, oy1), F.at(m, VB + 0.001, oy1)].map(S);
            g += '<clipPath id="' + id + 'h"><path d="' + _polyD(hole) + '"/></clipPath>';
            var ins = '<path d="' + _polyD(hole) + '" fill="' + inT.side + '"/>';
            var bk = [F.at(m, 0.05, oy0), F.at(W - m, 0.05, oy0), F.at(W - m, 0.05, oy1), F.at(m, 0.05, oy1)].map(S);
            ins += '<path d="' + _polyD(bk) + '" fill="' + C.back + '"/>';
            var seed = 5;
            var rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
            var lv = [oy0, oy0 + (oy1 - oy0) * 0.5], sT = 0.012;
            var items = function (y, clear) {
                var u = m + 0.03, out = '';
                while (u < W - m - 0.08) {
                    var kind = Math.floor(rnd() * 4), col = C.food[Math.floor(rnd() * C.food.length)], vv = 0.12 + rnd() * 0.12;
                    if (kind === 0) { out += box(room, F, u, u + 0.06, vv, vv + 0.06, y, y + clear * 0.75, tone('#fffaf1', -0.3), { round: 0.008 }); u += 0.08; }       // 牛奶盒
                    else if (kind === 1) { out += cyl(room, F, u + 0.025, vv + 0.03, 0.025, 0.02, y, y + clear * 0.82, tone(col === '#fffaf1' ? '#8fbf8a' : col, -0.35)); u += 0.07; }   // 瓶子
                    else if (kind === 2) { out += cyl(room, F, u + 0.035, vv + 0.035, 0.035, 0.03, y, y + 0.06, tone(col, -0.35)); u += 0.085; }   // 水果
                    else { out += box(room, F, u, u + 0.09, vv, vv + 0.07, y, y + 0.045, tone(col, -0.3), { round: 0.012 }); u += 0.11; }    // 盒子（蛋糕、便當）
                }
                return out;
            };
            ins += items(lv[0], lv[1] - lv[0] - sT);
            ins += box(room, F, m, W - m, 0.05, VB, lv[1], lv[1] + sT, tone('#ffffff', -0.25), { round: 0.004 });
            ins += items(lv[1] + sT, oy1 - lv[1] - sT);
            g += '<g clip-path="url(#' + id + 'h)">' + ins + '</g>';
        }
        var handle = function (Fh, uu, y0, y1) { return box(room, Fh, uu - 0.012, uu + 0.012, T, T + 0.022, y0, y1, hd, { round: 0.008 }); };
        // 上面冷凍那扇（不開）的座標
        var Ff = turnFrame(F, hingeU, VB, 0), fu0 = dir > 0 ? 0 : -W, fu1 = fu0 + W, freeU = dir * (W - 0.06);
        // 下面冷藏那扇：以門軸轉 open×100°，往外（房間那邊）轉
        var ang = open * 100 * Math.PI / 180, sg = 1;
        var t1 = turnFrame(F, hingeU, VB, ang), fe = [t1.U[0] * dir, t1.U[1] * dir];
        if (fe[0] * F.V[0] + fe[1] * F.V[1] < 0) sg = -1;
        var Fd = turnFrame(F, hingeU, VB, sg * ang);
        var dc = Fd.at((fu0 + fu1) / 2, T, (BASE + SPLIT) / 2), outVis = Fd.V[0] * (cam[0] - dc[0]) + Fd.V[1] * (cam[2] - dc[2]) > 0;
        var dH = handle(Fd, freeU, SPLIT - 0.24, SPLIT - 0.06), dB = box(room, Fd, fu0, fu1, 0, T, BASE + 0.006, SPLIT - 0.006, body, { round: 0.035 });
        g += outVis ? dB + dH : dH + dB;
        // 上面冷凍那扇在上、鏡頭從上面看下來：最後畫，蓋住下門的上緣（下門開著也一樣）
        g += _rfCore.frontPart(room, F, VB, box(room, Ff, fu0, fu1, 0, T, SPLIT + 0.006, H - 0.008, body, { round: 0.035 }), handle(Ff, freeU, SPLIT + 0.04, SPLIT + 0.14));
        g = g0 + _rfCore.frontPart(room, F, VB, bodyP, g);
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, L, 0), F.at(0, L, 0)].map(S);
        // 開冰箱站哪：側牆＝站在門把那頭外面（靠鏡頭那邊）、離冰箱正面 0.18，才不會擋住門和裡面（站正前面會整個擋掉）；
        // 後牆＝站在門把那一側、冰箱外面一點（Q 版頭比冰箱還寬，站正前面整台擋掉），背對鏡頭、伸手過去拉。側面：左牆臉朝左、右牆鏡射。
        // 後牆站貼著門把旁邊（外面 0.12）；門開好走到正前面（peek）看，擋住裡面沒關係。
        var st = wf.place === 'back' ? F.at(hingeU === 0 ? W + 0.12 : -0.12, L + 0.22, 0) : F.at(hingeU === 0 ? W + 0.26 : -0.26, L + 0.18, 0);
        var pk = F.at(W / 2, L + (wf.place === 'back' ? 0.22 : 0.18), 0);
        // hand＝門把在小人畫面的哪一邊（+1 右、-1 左）：背面那份動作照它決定用哪隻手、往哪邊拉
        var hpx = S(F.at(hingeU === 0 ? W - 0.06 : 0.06, L, 0.5))[0], spx = S(st)[0];
        var use = { x: st[0], z: st[2], view: wf.place === 'back' ? 'back' : 'side', mirror: wf.place === 'rightWall', hand: hpx >= spx ? 1 : -1, peek: { x: pk[0], z: pk[2] } };
        return { name: '冰箱', place: wf.place, size: { w: W, l: L, h: _f(H) }, open: open, svg: '<g class="rf-fridge" data-furniture="fridge">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect(), spots: { use: use } };
    }

    // 廚房檯面：水槽＋爐台＋抽屜櫃連成一整條＋煮東西：
    // 一整條＝一塊檯面、一個櫃身，正面照模組分門／抽屜。配色：奶油白檯面、鼠尾草綠櫃身、木頭把手。
    //   靠牆擺（預設 back＝後牆、從左邊牆角排過去；leftWall／rightWall 從後牆角往前排）；opt.along＝離牆角多遠。
    //   opt.modules：從左到右（側牆＝從後往前）預設 ['sink','stove','drawers']；放不下會從尾巴拿掉。
    //   大小照小人：檯面高 0.42（書桌 0.40 在胸口；0.50 會頂到肩膀），深 0.46；水槽 0.62、爐台 0.56、抽屜櫃 0.44 寬（小房 0.50／0.46／0.36、深 0.40、高 0.40）。
    //   opt.cook：煮東西那一刻 { fire:0～1（爐火）, stir:角度或 null（湯杓轉到哪）, steam:秒（蒸氣往上飄） }；沒給＝關著火、鍋子放著。
    //   spots.cook＝小人站哪煮（給 ACTIONS.cookStir 用）。
    function kitchenCounter(room, opt) {
        opt = opt || {};
        if (!room || typeof room.project !== 'function' || !room.dims) throw new Error('房間要用新版 makeRoom 產生（要有 project／dims）');
        var D = room.dims, small = isSmall(room, opt), gap = opt.gap != null ? opt.gap : 0.04;
        var place = opt.place || 'back', along = opt.along || 0;
        var MW = small ? { sink: 0.50, stove: 0.46, drawers: 0.36, prep: 0.50 } : { sink: 0.62, stove: 0.56, drawers: 0.44, prep: 0.66 };   // prep＝備料櫃（第 3 段：放微波爐、碗盤架，上面是調味架）
        var L = opt.depth || (small ? 0.40 : 0.46), H = small ? 0.40 : 0.42;
        var wallLen = place === 'back' ? D.iR - D.iL : D.iB - D.iF;
        var room4 = wallLen - gap * 2 - along - (opt.reserve != null ? opt.reserve : 0);
        var mods = (opt.modules || ['sink', 'stove', 'drawers', 'prep']).slice();
        var sum = function () { return mods.reduce(function (s, m) { return s + (MW[m] || 0.4); }, 0); };
        while (mods.length > 1 && sum() > room4) mods.pop();
        var W = sum();
        var O, U, V;
        if (place === 'leftWall') { O = [D.iL + gap, D.iB - gap - along]; U = [0, -1]; V = [1, 0]; }
        else if (place === 'rightWall') { O = [D.iR - gap, D.iB - gap - along - W]; U = [0, 1]; V = [-1, 0]; }
        else { place = 'back'; O = [D.iL + gap + along, D.iB - gap]; U = [1, 0]; V = [0, -1]; }
        // 右牆從後往前排：u 是從前往後，模組順序倒過來才會「水槽在最後面」
        if (place === 'rightWall') mods.reverse();
        var F = { U: U, V: V, at: function (u, v, y) { return [O[0] + U[0] * u + V[0] * v, y, O[1] + U[1] * u + V[1] * v]; } };
        var C = Object.assign({ top: '#f3ead8', body: '#b7cba8', door: '#d3e0c6', base: '#8ea683', handle: '#c98e58', steel: '#cfd6d9', hob: '#46464f', pot: '#f6efe2', soup: '#e9a04c', flame: '#58a8ff' }, opt.colors || {});
        var topC = tone(C.top, -0.4), bodyC = tone(C.body, -0.42), baseC = tone(C.base, -0.4), steel = tone(C.steel, -0.42), hob = tone(C.hob, -0.4);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), cam = room.cam;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        function quad(u0, u1, v0, v1, y) { return [F.at(u0, v0, y), F.at(u1, v0, y), F.at(u1, v1, y), F.at(u0, v1, y)].map(S); }
        function fquad(u0, u1, y0, y1, v) { return [F.at(u0, v, y0), F.at(u1, v, y0), F.at(u1, v, y1), F.at(u0, v, y1)].map(S); }
        function line(a, b, col, w, extra) { return '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + col + '" stroke-width="' + _f(w) + '" stroke-linecap="round"' + (extra || '') + '/>'; }
        var TOP = 0.035, BASE = 0.05, VB = L - 0.025;   // VB＝櫃身正面（檯面往前凸 2.5 公分）
        var g = '';
        _rfState._collect = [];
        var sh = [F.at(-0.03, -0.01, 0), F.at(W + 0.03, -0.01, 0), F.at(W + 0.03, L + 0.06, 0), F.at(-0.03, L + 0.06, 0)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.035) + '"/></filter></defs>';
        g += '<path d="' + roundPath(sh, pxm * 0.05) + '" fill="#2b1a0c" opacity="0.24" filter="url(#' + id + 'b)"/>';
        // 底座（往內縮的踢腳）→ 櫃身
        g += box(room, F, 0.02, W - 0.02, 0.01, VB - 0.04, 0, BASE, baseC, { round: 0.012 });
        g += box(room, F, 0, W, 0, VB, BASE, H - TOP + 0.005, bodyC, { round: 0.025 });
        // 正面：每個模組各自的門／抽屜（跟衣櫃門同一招：淺一點的板＋細框）
        var mu = [], u = 0;
        mods.forEach(function (m) { mu.push({ m: m, u0: u, u1: u + (MW[m] || 0.4) }); u += MW[m] || 0.4; });
        var v = VB + 0.003, py0 = BASE + 0.025, py1 = H - TOP - 0.025, sw = Math.max(1, pxm * 0.007);
        function panel(u0, u1, y0, y1) { return '<path d="' + roundPath(fquad(u0, u1, y0, y1, v), pxm * 0.022) + '" fill="' + C.door + '" stroke="' + bodyC.edge + '" stroke-width="' + _f(sw) + '" stroke-opacity="0.5"/>'; }
        function knob(uu, yy) { var k = S(F.at(uu, v + 0.004, yy)); return '<circle cx="' + _f(k[0]) + '" cy="' + _f(k[1]) + '" r="' + _f(Math.max(1.8, pxm * 0.014)) + '" fill="' + C.handle + '"/>'; }
        function bar(u0, u1, yy) { return line(S(F.at(u0, v + 0.004, yy)), S(F.at(u1, v + 0.004, yy)), C.handle, Math.max(2, pxm * 0.018)); }
        // 烤箱（opt.oven:true）：爐台下面那格換成烤箱——奶油白面板、上面三顆旋鈕、玻璃門＋橫把手。
        //   opt.ovenOpen 0～1＝門往下翻開（門軸在下緣），裡面暗暗的爐腔、烤盤上三片餅乾；opt.ovenOn＝烤著（窗／爐腔暖橘光）。
        function ovenFront(a, b) {
            var face = tone(C.ovenFace || '#f6efe2', -0.35), oo = Math.max(0, Math.min(1, opt.ovenOpen || 0)), on = !!opt.ovenOn, out = '';
            out += '<path d="' + roundPath(fquad(a, b, py0, py1, v), pxm * 0.022) + '" fill="' + face.top + '" stroke="' + face.edge + '" stroke-width="' + _f(sw) + '" stroke-opacity="0.6"/>';
            [0.3, 0.5, 0.7].forEach(function (f) { var k = S(F.at(a + (b - a) * f, v + 0.004, py1 - 0.03)); out += '<circle cx="' + _f(k[0]) + '" cy="' + _f(k[1]) + '" r="' + _f(Math.max(2, pxm * 0.017)) + '" fill="' + shade(face.top, -0.22) + '" stroke="' + face.edge + '" stroke-width="' + _f(sw) + '"/>'; });
            var da = a + 0.02, db = b - 0.02, dy0 = py0 + 0.012, dy1 = py1 - 0.06, dh = dy1 - dy0;
            if (oo > 0.01) {
                var cav = fquad(da, db, dy0, dy1, v), cid = id + 'ov';
                out += '<clipPath id="' + cid + '"><path d="' + _polyD(cav) + '"/></clipPath><path d="' + _polyD(cav) + '" fill="#3a3036"/>';
                var ins = '<path d="' + _polyD(fquad(da + 0.03, db - 0.03, dy0 + 0.025, dy1 - 0.025, v - 0.28)) + '" fill="#2a2228"/>';
                var ty = dy0 + dh * 0.42;
                ins += box(room, F, da + 0.035, db - 0.035, v - 0.27, v - 0.03, ty, ty + 0.012, tone('#a7a7b0', -0.35), { round: 0.006 });
                [0.28, 0.5, 0.72].forEach(function (f) { ins += cyl(room, F, da + (db - da) * f, v - 0.15, 0.03, 0.028, ty + 0.012, ty + 0.024, tone('#e6b36e', -0.3)); });
                if (on) ins += '<path d="' + _polyD(cav) + '" fill="#ffb347" opacity="0.22"/>';
                out += '<g clip-path="url(#' + cid + ')">' + ins + '</g>';
                // 門往下翻：門軸在 dy0，轉 oo×88°
                var th = oo * 88 * Math.PI / 180, dp = function (uu, hh) { return S(F.at(uu, v + hh * Math.sin(th), dy0 + hh * Math.cos(th))); };
                out += '<path d="' + roundPath([dp(da, 0), dp(db, 0), dp(db, dh), dp(da, dh)], pxm * 0.018) + '" fill="' + shade(face.top, -0.04) + '" stroke="' + face.edge + '" stroke-width="' + _f(sw) + '"/>';
                out += '<path d="' + roundPath([dp(da + 0.03, 0.03), dp(db - 0.03, 0.03), dp(db - 0.03, dh - 0.045), dp(da + 0.03, dh - 0.045)], pxm * 0.012) + '" fill="#4a4f58" opacity="0.85"/>';
                if (oo < 0.5) out += line(dp(da + 0.03, dh - 0.02), dp(db - 0.03, dh - 0.02), steel.side, Math.max(2, pxm * 0.016));
            } else {
                out += '<path d="' + roundPath(fquad(da, db, dy0, dy1, v + 0.002), pxm * 0.018) + '" fill="' + shade(face.top, -0.04) + '" stroke="' + face.edge + '" stroke-width="' + _f(sw) + '"/>';
                out += '<path d="' + roundPath(fquad(da + 0.03, db - 0.03, dy0 + 0.03, dy1 - 0.045, v + 0.003), pxm * 0.012) + '" fill="#4a4f58"/>';
                out += '<path d="' + _polyD(fquad(da + 0.04, (da + db) / 2, dy1 - 0.075, dy1 - 0.055, v + 0.004)) + '" fill="#8a94a0" opacity="0.35"/>';
                if (on) out += '<path d="' + roundPath(fquad(da + 0.03, db - 0.03, dy0 + 0.03, dy1 - 0.045, v + 0.004), pxm * 0.012) + '" fill="#ffb347" opacity="0.45"/>';
                out += line(S(F.at(da + 0.03, v + 0.012, dy1 - 0.02)), S(F.at(db - 0.03, v + 0.012, dy1 - 0.02)), steel.side, Math.max(2, pxm * 0.016));
            }
            return out;
        }
        mu.forEach(function (q) {
            var a = q.u0 + 0.025, b = q.u1 - 0.025, mid = (q.u0 + q.u1) / 2, sg = 0.006;
            if (q.m === 'stove' && opt.oven) { g += ovenFront(a, b); return; }
            if (q.m === 'drawers') {
                var n = 3, hh = (py1 - py0 - sg * (n - 1)) / n;
                for (var i = 0; i < n; i++) { var y0 = py0 + i * (hh + sg); g += panel(a, b, y0, y0 + hh); g += bar(mid - 0.05, mid + 0.05, y0 + hh * 0.55); }
            } else {
                var ky = q.m === 'stove' ? py1 - 0.075 : py1 - 0.05, dy1 = q.m === 'stove' ? py1 - 0.05 : py1;
                g += panel(a, mid - sg, py0, dy1); g += panel(mid + sg, b, py0, dy1);
                g += knob(mid - 0.03, ky); g += knob(mid + 0.03, ky);
                if (q.m === 'stove') {   // 爐子的旋鈕排在門上面那一條
                    [0.3, 0.7].forEach(function (f) { var k = S(F.at(q.u0 + (q.u1 - q.u0) * f, v + 0.004, py1 - 0.022)); g += '<circle cx="' + _f(k[0]) + '" cy="' + _f(k[1]) + '" r="' + _f(Math.max(2.2, pxm * 0.019)) + '" fill="' + hob.side + '" stroke="' + hob.edge + '" stroke-width="' + _f(sw) + '"/>'; });
                }
            }
        });
        // 檯面（一整塊、往前凸）
        g += box(room, F, -0.012, W + 0.012, 0, L, H - TOP, H, topC, { round: 0.015 });
        // 後擋板：房間牆很矮（標準 0.68），吊櫃掛不到牆上 → 檯面後緣立一塊板子，吊櫃、抽油煙機掛在板子上，
        // 整組像一座「櫥櫃」家具（跟冰箱高過牆一樣）。板子上一格一格的淺磁磚線。opt.upper:false＝不要上面那層（只有檯面）。
        var upper = opt.upper !== false, TOPY = H + (small ? 0.46 : 0.52), BS = 0.025;
        if (upper) {
            var tile = tone(C.tile || '#efe7d6', -0.4);
            g += box(room, F, -0.012, W + 0.012, 0, BS, H, TOPY, tile, { round: 0.012 });
            var tl = '', tsw = Math.max(0.8, pxm * 0.005), ts = 0.09;
            for (var ty = H + ts; ty < TOPY - 0.03; ty += ts) tl += line(S(F.at(0.005, BS + 0.001, ty)), S(F.at(W - 0.005, BS + 0.001, ty)), tile.edge, tsw);
            for (var tu = ts; tu < W - 0.02; tu += ts) tl += line(S(F.at(tu, BS + 0.001, H + 0.005)), S(F.at(tu, BS + 0.001, TOPY - 0.02)), tile.edge, tsw);
            g += '<g opacity="0.22">' + tl + '</g>';
        }
        var cook = opt.cook || {}, potAt = null, faucet = null;
        mu.forEach(function (q) {
            var w = q.u1 - q.u0, mid = (q.u0 + q.u1) / 2;
            if (q.m === 'sink') {
                // 水槽：不鏽鋼框 → 挖下去的洞 → 槽底（只畫在洞裡）→ 排水孔
                var su0 = q.u0 + 0.07, su1 = q.u1 - 0.07, sv0 = 0.1, sv1 = L - 0.07, dep = 0.075;
                g += '<path d="' + roundPath(quad(su0, su1, sv0, sv1, H + 0.001), pxm * 0.03) + '" fill="' + steel.top + '" stroke="' + steel.edge + '" stroke-width="' + _f(sw) + '" stroke-opacity="0.7"/>';
                var hole = quad(su0 + 0.018, su1 - 0.018, sv0 + 0.018, sv1 - 0.018, H + 0.001);
                g += '<clipPath id="' + id + 's"><path d="' + roundPath(hole, pxm * 0.025) + '"/></clipPath>';
                g += '<path d="' + roundPath(hole, pxm * 0.025) + '" fill="' + steel.front + '"/>';
                g += '<g clip-path="url(#' + id + 's)"><path d="' + roundPath(quad(su0 + 0.018, su1 - 0.018, sv0 + 0.018, sv1 - 0.018, H - dep), pxm * 0.025) + '" fill="' + shade(C.steel, -0.06) + '"/>';
                var dr = S(F.at(mid, (sv0 + sv1) / 2, H - dep));
                g += '<ellipse cx="' + _f(dr[0]) + '" cy="' + _f(dr[1]) + '" rx="' + _f(pxm * 0.022) + '" ry="' + _f(pxm * 0.014) + '" fill="' + steel.edge + '" opacity="0.6"/></g>';
                faucet = { u: mid, w: w, su0: su0, su1: su1, sv0: sv0, sv1: sv1, dep: dep };
            } else if (q.m === 'stove') {
                // 爐台：深色爐面 → 兩個爐口（外圈鐵架、裡面爐頭）→ 鍋子放靠小人那一口
                g += box(room, F, q.u0 + 0.04, q.u1 - 0.04, 0.05, L - 0.05, H, H + 0.012, hob, { round: 0.012 });
                var burn = [q.u0 + w * 0.3, q.u0 + w * 0.7].map(function (bu) { return { u: bu, v: L * 0.5 }; });
                burn.forEach(function (bn) {
                    g += cyl(room, F, bn.u, bn.v, 0.075, 0.075, H + 0.012, H + 0.02, tone('#2e2e36', -0.3), { top: '#2e2e36' });
                    g += cyl(room, F, bn.u, bn.v, 0.035, 0.03, H + 0.012, H + 0.03, tone('#8a8a94', -0.45));
                });
                potAt = burn[place === 'leftWall' ? 1 : 0]; potAt.mid = mid;   // 後牆：鍋子放左邊那口；小人站爐子正前面（擋住是預期的）
                if (opt.potSide === 'lo') potAt = burn[0]; else if (opt.potSide === 'hi') potAt = burn[1];
            }
        });
        // 水龍頭（後面中間）：底座 → 直管 → 往前彎的出水口 → 把手（opt.wash 時加出水柱與水槽泡泡；平時不傳維持原基準）
        if (faucet) {
            var fu = faucet.u, fv = 0.055, fy = H, tall = small ? 0.15 : 0.17, sp = small ? 0.11 : 0.13;
            g += cyl(room, F, fu, fv, 0.022, 0.02, fy, fy + 0.02, steel);
            g += box(room, F, fu - 0.011, fu + 0.011, fv - 0.011, fv + 0.011, fy + 0.015, fy + tall, steel, { round: 0.008 });
            g += box(room, F, fu - 0.011, fu + 0.011, fv - 0.011, fv + sp, fy + tall - 0.022, fy + tall, steel, { round: 0.01 });
            g += box(room, F, fu - 0.01, fu + 0.01, fv + sp - 0.022, fv + sp, fy + tall - 0.05, fy + tall - 0.01, steel, { round: 0.008 });
            g += box(room, F, fu + 0.012, fu + 0.06, fv - 0.008, fv + 0.008, fy + tall * 0.55, fy + tall * 0.55 + 0.014, steel, { round: 0.006 });
            if (opt.wash) {
                var wWa = Math.max(0, Math.min(1, opt.wash.water || 0)), wSd = Math.max(0, Math.min(1, opt.wash.suds || 0));
                if (wSd > 0.01) {
                    var sdg = '<g class="rf-wash-suds" opacity="' + _f(0.92 * wSd) + '">';
                    [[-0.08, 0.03, 0.036], [0.06, 0.05, 0.032], [-0.02, 0.08, 0.042], [0.09, -0.02, 0.026], [-0.09, -0.03, 0.028]].forEach(function (sb) {
                        var sp2 = S(F.at(fu + sb[0], (faucet.sv0 + faucet.sv1) / 2 + sb[1], H - faucet.dep * 0.45));
                        sdg += '<ellipse cx="' + _f(sp2[0]) + '" cy="' + _f(sp2[1]) + '" rx="' + _f(pxm * sb[2]) + '" ry="' + _f(pxm * sb[2] * 0.65) + '" fill="#ffffff" stroke="#a6d6ec" stroke-width="' + _f(Math.max(0.8, sw * 0.7)) + '"/>';
                    });
                    sdg += '</g>';
                    g += '<g clip-path="url(#' + id + 's)">' + sdg + '</g>';
                }
                if (wWa > 0.01) {
                    var ww0 = S(F.at(fu, fv + sp - 0.011, fy + tall - 0.05)), ww1 = S(F.at(fu, fv + sp - 0.011, H - faucet.dep + 0.015));
                    g += '<g class="rf-wash-water" clip-path="url(#' + id + 's)" opacity="' + _f(0.85 * Math.min(1, wWa * 2)) + '"><ellipse cx="' + _f(ww1[0]) + '" cy="' + _f(ww1[1]) + '" rx="' + _f(pxm * 0.055 * wWa) + '" ry="' + _f(pxm * 0.024 * wWa) + '" fill="#dff2fb" stroke="#7ec8e8" stroke-width="' + _f(sw) + '"/></g>';
                    g += '<g class="rf-wash-stream">' + line(ww0, ww1, '#7ec8e8', Math.max(2.2, pxm * 0.02 * wWa), ' opacity="0.86"') + line(ww0, ww1, '#e8f7ff', Math.max(1, pxm * 0.007 * wWa), ' opacity="0.92"') + '</g>';
                }
            }
        }
        // 鍋子：爐火 → 鍋身 → 湯面 → 湯杓 → 兩側把手 → 蒸氣
        if (potAt) {
            var pu = potAt.u, pv = potAt.v, py = H + 0.02, PR = small ? 0.075 : 0.085, PH = small ? 0.08 : 0.09;
            var fire = cook.fire == null ? 0 : Math.max(0, Math.min(1, cook.fire));
            if (fire > 0.01) {
                var fl = '';
                for (var i2 = 0; i2 < 10; i2++) {
                    var an = i2 / 10 * Math.PI * 2, r1 = 0.05, cu = pu + Math.cos(an) * r1, cv = pv + Math.sin(an) * r1;
                    var b0 = S(F.at(cu - Math.sin(an) * 0.012, cv + Math.cos(an) * 0.012, py - 0.004)), b1 = S(F.at(cu + Math.sin(an) * 0.012, cv - Math.cos(an) * 0.012, py - 0.004));
                    var tp = S(F.at(pu + Math.cos(an) * (r1 + 0.03), pv + Math.sin(an) * (r1 + 0.03), py + 0.02 * fire + 0.008));
                    fl += '<path d="M ' + _f(b0[0]) + ' ' + _f(b0[1]) + ' Q ' + _f(tp[0]) + ' ' + _f(tp[1]) + ' ' + _f(b1[0]) + ' ' + _f(b1[1]) + ' Z"/>';
                }
                g += '<g fill="' + C.flame + '" opacity="' + _f(0.85 * fire) + '">' + fl + '</g>';
            }
            var potC = tone(C.pot, -0.42);
            g += cyl(room, F, pu, pv, PR * 0.92, PR, py, py + PH, potC, { top: potC.front });
            // 湯面（比鍋口低一點，只看得到鍋裡那塊）
            var rimPts = [], soupPts = [];
            for (var k3 = 0; k3 < 24; k3++) {
                var a3 = k3 / 24 * Math.PI * 2;
                rimPts.push(S(F.at(pu + Math.cos(a3) * (PR - 0.008), pv + Math.sin(a3) * (PR - 0.008), py + PH)));
                soupPts.push(S(F.at(pu + Math.cos(a3) * (PR - 0.01), pv + Math.sin(a3) * (PR - 0.01), py + PH - 0.02)));
            }
            g += '<clipPath id="' + id + 'p"><path d="' + _polyD(rimPts) + '"/></clipPath>';
            g += '<g clip-path="url(#' + id + 'p)"><path d="' + _polyD(soupPts) + '" fill="' + C.soup + '"/>';
            // 做飯吃：鍋裡的紅蘿蔔片＋綠蔥花（cook.veg＝還剩多少 0～1，攪的時候跟著轉）；沒給＝不畫
            if (cook.veg > 0.01) {
                var vr = (cook.stir == null ? 0 : cook.stir * 0.5), nV = Math.max(1, Math.round(cook.veg * 7));
                for (var vi = 0; vi < 7; vi++) {
                    if (vi >= nV) break;
                    var va = vr + vi * 2.4, vd = PR * (0.2 + 0.45 * ((vi * 37) % 10) / 10), vp = S(F.at(pu + Math.cos(va) * vd, pv + Math.sin(va) * vd, py + PH - 0.018));
                    g += '<ellipse cx="' + _f(vp[0]) + '" cy="' + _f(vp[1]) + '" rx="' + _f(Math.max(2.2, pxm * 0.016)) + '" ry="' + _f(Math.max(1.5, pxm * 0.009)) + '" fill="#f6a15a" stroke="#a5521c" stroke-width="' + _f(Math.max(0.8, sw)) + '"/>';
                }
                [0.9, 3.1, 5.0].forEach(function (ga) { var gp = S(F.at(pu + Math.cos(vr + ga) * PR * 0.5, pv + Math.sin(vr + ga) * PR * 0.5, py + PH - 0.018)); g += '<circle cx="' + _f(gp[0]) + '" cy="' + _f(gp[1]) + '" r="' + _f(Math.max(1.2, pxm * 0.006)) + '" fill="#6fb35a"/>'; });
            }
            // 湯杓：杓子泡在湯裡、柄斜斜伸出鍋外；stir＝繞鍋中間轉到哪
            var st = cook.stir == null ? -0.9 : cook.stir, lr = PR * 0.42;
            var lu = pu + Math.cos(st) * lr, lvv = pv + Math.sin(st) * lr, bowl = S(F.at(lu, lvv, py + PH - 0.02));
            // cook.ladleOut＝湯杓拿在手上（盛盤），鍋裡不畫
            g += (cook.ladleOut ? '' : '<ellipse cx="' + _f(bowl[0]) + '" cy="' + _f(bowl[1]) + '" rx="' + _f(pxm * 0.022) + '" ry="' + _f(pxm * 0.012) + '" fill="' + shade(C.soup, -0.25) + '" opacity="0.7"/>') + '</g>';
            // 柄的頭往房間那邊（小人站的那邊）斜出來、跟著杓子小小晃，攪的時候正好在拳頭裡
            var hTop = S(F.at(pu + Math.cos(st) * PR * 0.3, pv + PR * 0.95 + Math.sin(st) * PR * 0.15, py + PH + 0.06));
            var hBot = S(F.at(lu, lvv, py + PH - 0.015));
            if (!cook.ladleOut) {
                g += line(hBot, hTop, '#8a5a34', Math.max(2.6, pxm * 0.022));
                g += line(hBot, hTop, '#c98e58', Math.max(1.4, pxm * 0.012));
            }
            [0, Math.PI].forEach(function (a4) {   // 兩側把手
                g += box(room, F, pu + Math.cos(a4) * (PR + 0.004) - 0.012, pu + Math.cos(a4) * (PR + 0.004) + 0.012 + Math.cos(a4) * 0.02, pv - 0.012, pv + 0.012, py + PH - 0.03, py + PH - 0.015, tone(shade(C.pot, -0.3), -0.45), { round: 0.006 });
            });
            // 蒸氣：三縷，從湯面往上飄、越高越淡（steam＝秒）
            if (cook.steam != null) {
                var stm = '';
                for (var s4 = 0; s4 < 3; s4++) {
                    var ph = ((cook.steam * 0.55 + s4 / 3) % 1), base = S(F.at(pu + (s4 - 1) * PR * 0.4, pv, py + PH + 0.01));
                    var rise = pxm * (0.05 + ph * 0.22), wob = pxm * 0.02 * Math.sin((cook.steam * 3 + s4 * 2.1));
                    var x0 = base[0] + wob, y0 = base[1] - rise, hgt = pxm * 0.08;
                    stm += '<path d="M ' + _f(x0) + ' ' + _f(y0) + ' q ' + _f(pxm * 0.025) + ' ' + _f(-hgt * 0.5) + ' 0 ' + _f(-hgt) + '" fill="none" stroke="#ffffff" stroke-width="' + _f(Math.max(2.4, pxm * 0.02)) + '" stroke-linecap="round" opacity="' + _f(0.85 * Math.sin(ph * Math.PI) * (fire > 0.01 ? 1 : 0.5)) + '"/>';
                }
                g += stm;
            }
        }
        // 檯面上的小家電：大小照小人縮（檯面 0.42 對參考圖 0.50 ≈ 0.84 倍）。
        //   抽屜櫃上面＝電鍋（左）＋熱水壺（右）；備料櫃上面＝碗盤架（左）＋微波爐（右）；調味架掛在備料櫃上方的擋板（那格不掛吊櫃）。
        //   畫在吊櫃前面（吊櫃會擋住家電的後上角，所以吊櫃最後畫）。opt.appliances:false＝不放。
        //   所有沿牆排列的物件一律照 _camDist 遠→近排，右牆（u=0 靠鏡頭、u=W 靠後牆）才不會全部反過來。
        var muOrd = mu.slice().sort(function (a, b) { return _camDist(room, F.at((b.u0 + b.u1) / 2, L / 2, H)) - _camDist(room, F.at((a.u0 + a.u1) / 2, L / 2, H)); });
        var kettleAt = null;
        if (opt.appliances !== false) {
            var cream = tone('#fbf6ea', -0.38), mint = tone('#cfe3c8', -0.42), glass = '#46505a';
            muOrd.forEach(function (q) {
                var w = q.u1 - q.u0;
                if (q.m === 'drawers' || (q.m === 'sink' && opt.kettleShelf && !mods.includes('drawers'))) {
                    // 電鍋與熱水壺照離鏡頭遠近排（右牆時電鍋在熱水壺前面）
                    var ru = q.u0 + Math.min(0.13, w * 0.3), rv = 0.2, R = small ? 0.085 : 0.1, RH = small ? 0.13 : 0.15;
                    var ku = q.u1 - Math.min(0.11, w * 0.25), kv = 0.2, KR = small ? 0.055 : 0.065, KH = small ? 0.16 : 0.19;
                    var compact = q.m === 'sink';
                    if (compact) { ku = q.u0 + 0.19; kv = 0.05; KR = 0.042; KH = 0.13; }
                    kettleAt = { u: ku, v: kv, mid: W / 2 };
                    var drawRice = function () {
                        var s = '';
                        s += cyl(room, F, ru, rv, R * 0.9, R, H, H + RH * 0.75, cream);
                        s += cyl(room, F, ru, rv, R, R * 0.92, H + RH * 0.75, H + RH * 0.9, mint);
                        s += cyl(room, F, ru, rv, R * 0.7, R * 0.3, H + RH * 0.9, H + RH * 1.08, mint);
                        s += cyl(room, F, ru, rv, 0.014, 0.012, H + RH * 1.05, H + RH * 1.14, tone('#9db897', -0.4));
                        var pp = fquad(ru - R * 0.38, ru + R * 0.38, H + RH * 0.2, H + RH * 0.5, rv + R * 0.92);
                        s += '<path d="' + roundPath(pp, pxm * 0.012) + '" fill="' + shade('#cfe3c8', -0.12) + '" stroke="' + mint.edge + '" stroke-width="' + _f(sw) + '" stroke-opacity="0.6"/>';
                        var lamp = S(F.at(ru + R * 0.18, rv + R * 0.95, H + RH * 0.42));
                        s += '<circle cx="' + _f(lamp[0]) + '" cy="' + _f(lamp[1]) + '" r="' + _f(Math.max(1.4, pxm * 0.009)) + '" fill="#f29b4b"/>';
                        return s;
                    };
                    var drawKettle = function () {
                        var s = '';
                        var hA = S(F.at(ku + KR * 0.9, kv, H + KH * 0.85)), hB = S(F.at(ku + KR * 1.9, kv, H + KH * 0.55)), hC = S(F.at(ku + KR * 0.95, kv, H + KH * 0.25));
                        var handle = '<path d="M ' + _f(hA[0]) + ' ' + _f(hA[1]) + ' Q ' + _f(hB[0]) + ' ' + _f(hB[1]) + ' ' + _f(hC[0]) + ' ' + _f(hC[1]) + '" fill="none" stroke="' + mint.edge + '" stroke-width="' + _f(Math.max(3.6, pxm * 0.03)) + '" stroke-linecap="round"/>' +
                            '<path d="M ' + _f(hA[0]) + ' ' + _f(hA[1]) + ' Q ' + _f(hB[0]) + ' ' + _f(hB[1]) + ' ' + _f(hC[0]) + ' ' + _f(hC[1]) + '" fill="none" stroke="' + mint.top + '" stroke-width="' + _f(Math.max(2, pxm * 0.018)) + '" stroke-linecap="round"/>';
                        var handleBehind = _camDist(room, F.at(ku + KR * 1.5, kv, H)) > _camDist(room, F.at(ku, kv, H));
                        if (handleBehind) s += handle;
                        s += cyl(room, F, ku, kv, KR * 1.15, KR * 1.1, H, H + 0.025, mint);
                        var sp0 = S(F.at(ku - KR * 0.6, kv + KR * 0.3, H + KH * 0.86)), sp1 = S(F.at(ku - KR * 1.45, kv + KR * 0.3, H + KH * 0.92)), sp2 = S(F.at(ku - KR * 0.75, kv + KR * 0.3, H + KH * 0.45));
                        s += '<path d="M ' + _f(sp0[0]) + ' ' + _f(sp0[1]) + ' L ' + _f(sp1[0]) + ' ' + _f(sp1[1]) + ' L ' + _f(sp2[0]) + ' ' + _f(sp2[1]) + ' Z" fill="' + cream.top + '" stroke="' + cream.edge + '" stroke-width="' + _f(sw * 1.6) + '" stroke-linejoin="round"/>';
                        s += cyl(room, F, ku, kv, KR, KR * 0.78, H + 0.022, H + KH, cream);
                        s += cyl(room, F, ku, kv, 0.012, 0.01, H + KH, H + KH + 0.02, mint);
                        if (!handleBehind) s += handle;
                        return s;
                    };
                    if (compact) g += drawKettle(); else [{ d: _camDist(room, F.at(ru, rv, H + RH / 2)), fn: drawRice }, { d: _camDist(room, F.at(ku, kv, H + KH / 2)), fn: drawKettle }]
                        .sort(function (a, b) { return b.d - a.d; }).forEach(function (it) { g += it.fn(); });
                    // ☕ 泡咖啡／熱茶沖泡中：熱水壺旁放一個珊瑚暖橘馬克杯＋冒熱氣（平時不畫，維持原基準）
                    if (compact && opt.mug !== false && !opt.brew && !opt.noMug) g += cyl(room, F, ku - 0.096, kv, 0.029, 0.033, H, H + 0.084, tone('#e89c8a', -0.4));
                    if (opt.brew && opt.brew.mug) {
                        var mgu = ku - (compact ? 0.096 : KR * 1.45), mgv = kv + (compact ? 0 : 0.09), mgR = 0.04, mgH = 0.095, bt = opt.brew.t || 0, mugC = tone('#e89c8a', -0.4);
                        var mg = '<g class="rf-mug-counter">' + cyl(room, F, mgu, mgv, mgR * 0.92, mgR, H, H + mgH, mugC);
                        mg += cyl(room, F, mgu, mgv, mgR * 0.78, mgR * 0.78, H + mgH - 0.008, H + mgH + 0.002, tone(opt.brew.water ? '#87d8ec' : '#7a482c', -0.2));
                        if (opt.brew.pour) {
                            var lip = S(F.at(ku - KR * 1.2, kv, H + KH * .87)), rim = S(F.at(mgu, mgv, H + mgH));
                            mg += '<path class="rf-pour" d="M '+lip.join(' ')+' Q '+rim[0]+' '+lip[1]+' '+rim.join(' ')+'" fill="none" stroke="#92def5" stroke-width="2.4"/>';
                        }
                        if (opt.brew.pour && !opt.brew.water) {
                            var s0 = S(F.at(mgu, mgv, H + mgH + 0.01));
                            [-4, 4].forEach(function (dx, si) {
                                var ph = Math.sin(bt * 4 + si * 2) * 2.5;
                                mg += '<path class="rf-brew-steam" d="M ' + _f(s0[0] + dx) + ' ' + _f(s0[1]) + ' Q ' + _f(s0[0] + dx + ph) + ' ' + _f(s0[1] - 12) + ' ' + _f(s0[0] + dx - ph) + ' ' + _f(s0[1] - 24) + '" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity="0.85"/>';
                            });
                        }
                        g += mg + '</g>';
                    }
                } else if (q.m === 'prep') {
                    // 碗盤架與微波爐照離鏡頭遠近排（右牆時碗盤架在微波爐前面）
                    var MWd = small ? 0.28 : 0.34, MD = small ? 0.22 : 0.26, MH = small ? 0.18 : 0.21, mu1 = q.u1 - 0.03, mu0 = mu1 - MWd, mv0 = 0.04, mv1 = mv0 + MD;
                    var ru0 = q.u0 + 0.035, RW = Math.min(0.28, (q.u1 - 0.03 - MWd) - ru0 - 0.025), rv0 = 0.06, RD = 0.17, wood = tone('#d9a26b', -0.42);
                    var drawRack = function () {
                        var s = box(room, F, ru0, ru0 + RW, rv0, rv0 + RD, H, H + 0.022, wood, { round: 0.008 });
                        var PRr = small ? 0.06 : 0.07, plateC = tone('#fbf7ef', -0.3);
                        var posts = [ru0, ru0 + RW - 0.022].map(function (pu3) { return { u: pu3, d: _camDist(room, F.at(pu3 + 0.011, rv0 + RD / 2, H + 0.08)) }; }).sort(function (a, b) { return b.d - a.d; });
                        // 遠側木柱先畫 → 盤子照遠近排 → 前排橫桿與兩個碗照遠近排 → 近側木柱最後畫
                        s += box(room, F, posts[0].u, posts[0].u + 0.022, rv0, rv0 + RD, H + 0.02, H + 0.14, wood, { round: 0.008 });
                        [0, 1, 2, 3].map(function (pi2) {
                            var pu2 = ru0 + 0.04 + PRr * 0.75 + pi2 * (RW - 0.08 - PRr * 1.5) / 3, pv2 = rv0 + 0.03 + pi2 * 0.022;
                            return { pu2: pu2, pv2: pv2, d: _camDist(room, F.at(pu2, pv2, H + 0.02 + PRr)) };
                        }).sort(function (a, b) { return b.d - a.d; }).forEach(function (pl0) {
                            var pl = [];
                            for (var aj = 0; aj < 20; aj++) { var a6 = aj / 20 * Math.PI * 2; pl.push([pl0.pu2 + Math.cos(a6) * PRr, H + 0.02 + PRr + Math.sin(a6) * PRr]); }
                            s += slab(room, F, pl, pl0.pv2, pl0.pv2 + 0.008, plateC, { smooth: 0, capFill: shade('#fbf7ef', -0.03) });
                        });
                        s += box(room, F, ru0, ru0 + RW, rv0 + RD - 0.016, rv0 + RD, H + 0.06, H + 0.075, wood, { round: 0.005 });
                        [0.33, 0.67].map(function (f) { return { f: f, d: _camDist(room, F.at(ru0 + RW * f, rv0 + RD * 0.72, H + 0.04)) }; })
                            .sort(function (a, b) { return b.d - a.d; }).forEach(function (bw) {
                                var f = bw.f;
                                s += cyl(room, F, ru0 + RW * f, rv0 + RD * 0.72, 0.05, 0.03, H + 0.022, H + 0.06, tone(f < 0.5 ? '#f6b3c4' : '#cfe3c8', -0.4), { top: shade(f < 0.5 ? '#f6b3c4' : '#cfe3c8', -0.06) });
                            });
                        s += box(room, F, posts[1].u, posts[1].u + 0.022, rv0, rv0 + RD, H + 0.02, H + 0.14, wood, { round: 0.008 });
                        return s;
                    };
                    var drawMicro = function () {
                        var s = '';
                        s += box(room, F, mu0 + 0.02, mu1 - 0.02, mv0 + 0.02, mv1 - 0.02, H, H + 0.012, tone('#bdb5a6', -0.4), { round: 0.006 });
                        s += box(room, F, mu0, mu1, mv0, mv1, H + 0.01, H + MH, cream, { round: 0.022 });
                        var dv = mv1 + 0.002, du1 = mu0 + MWd * 0.68;
                        s += '<path d="' + roundPath(fquad(mu0 + 0.025, du1, H + 0.035, H + MH - 0.025, dv), pxm * 0.018) + '" fill="' + mint.side + '" stroke="' + mint.edge + '" stroke-width="' + _f(sw) + '" stroke-opacity="0.6"/>';
                        s += '<path d="' + roundPath(fquad(mu0 + 0.045, du1 - 0.02, H + 0.055, H + MH - 0.045, dv + 0.001), pxm * 0.014) + '" fill="' + glass + '" opacity="0.85"/>';
                        s += line(S(F.at(mu0 + 0.06, dv + 0.002, H + MH - 0.06)), S(F.at(mu0 + 0.11, dv + 0.002, H + MH - 0.06)), '#ffffff', Math.max(1.2, pxm * 0.008), ' opacity="0.45"');
                        var cu0 = du1 + 0.018, cu1 = mu1 - 0.02, cmid = (cu0 + cu1) / 2;
                        s += '<path d="' + roundPath(fquad(cu0, cu1, H + MH - 0.07, H + MH - 0.035, dv), pxm * 0.008) + '" fill="#6f8a7a"/>';
                        [H + MH * 0.42, H + MH * 0.2].forEach(function (yy) { var k = S(F.at(cmid, dv + 0.002, yy)); s += '<circle cx="' + _f(k[0]) + '" cy="' + _f(k[1]) + '" r="' + _f(Math.max(2.2, pxm * 0.02)) + '" fill="' + cream.top + '" stroke="' + cream.edge + '" stroke-width="' + _f(sw * 1.2) + '"/>'; });
                        return s;
                    };
                    [{ d: _camDist(room, F.at(ru0 + RW / 2, rv0 + RD / 2, H + 0.08)), fn: drawRack }, { d: _camDist(room, F.at((mu0 + mu1) / 2, (mv0 + mv1) / 2, H + MH / 2)), fn: drawMicro }]
                        .sort(function (a, b) { return b.d - a.d; }).forEach(function (it) { g += it.fn(); });
                }
            });
        }
        // 吊櫃＋抽油煙機：爐台上面掛抽油煙機，其他模組上面各掛一座吊櫃（兩扇門）。
        //   吊櫃底 = 檯面上 0.24（鍋子＋湯杓 0.2 剛好在下面）、頂 = 擋板頂下 2 公分、深 0.24（小房 0.20）。
        //   opt.upperOpen：0～1，吊櫃門開多少（兩扇往外轉、最多 100°），開了看得到裡面兩層：下層一疊盤子、上層杯子碗。
        var cabs = [];
        if (upper) {
            var CB = H + 0.24, CT = TOPY - 0.02, CD = small ? 0.20 : 0.24, CV = BS + CD, DT = 0.022;
            var uo = Math.max(0, Math.min(1, +opt.upperOpen || 0)), cabC = tone(C.body, -0.42);
            muOrd.forEach(function (q) {
                if (q.m === 'stove') {
                    // 抽油煙機：下面寬的罩子（梯形厚板）＋上面窄的煙囪；前面一條按鈕
                    var w = q.u1 - q.u0, mid = (q.u0 + q.u1) / 2, hb = H + 0.28, hw = w / 2 - 0.02, cw = Math.min(0.11, w * 0.2);
                    var hood = tone(C.hood || '#f1ebe0', -0.42);
                    g += box(room, F, mid - cw, mid + cw, BS, BS + 0.12, hb + 0.08, CT, hood, { round: 0.012 });
                    g += slab(room, F, [[mid - hw, hb], [mid + hw, hb], [mid + hw, hb + 0.025], [mid + cw + 0.02, hb + 0.09], [mid - cw - 0.02, hb + 0.09], [mid - hw, hb + 0.025]], BS, BS + (small ? 0.24 : 0.28), hood, { smooth: 1 });
                    [-1, 0, 1].forEach(function (k) { var b = S(F.at(mid + k * 0.03, BS + (small ? 0.24 : 0.28) + 0.002, hb + 0.013)); g += '<circle cx="' + _f(b[0]) + '" cy="' + _f(b[1]) + '" r="' + _f(Math.max(1.4, pxm * 0.009)) + '" fill="' + hood.edge + '" opacity="0.7"/>'; });
                    return;
                }
                if (q.m === 'prep' && opt.appliances !== false) {
                    // 調味架：備料櫃上面不掛吊櫃，改掛一條木頭層板（兩個托架）＋三罐調味料＋一小盆綠色植物（全部照遠近排）
                    var sa = q.u0 + 0.05, sb = q.u1 - 0.05, sy0 = H + 0.33, wood2 = tone('#d9a26b', -0.42), SD = 0.11;
                    [sa + 0.03, sb - 0.05].map(function (bu) { return { u: bu, d: _camDist(room, F.at(bu + 0.01, BS + SD / 2, sy0 - 0.025)) }; })
                        .sort(function (a, b) { return b.d - a.d; }).forEach(function (br) { g += box(room, F, br.u, br.u + 0.02, BS, BS + SD - 0.02, sy0 - 0.05, sy0, wood2, { round: 0.006 }); });
                    g += box(room, F, sa, sb, BS, BS + SD, sy0, sy0 + 0.018, wood2, { round: 0.008 });
                    var jy = sy0 + 0.018, jv = BS + SD * 0.5, jars = ['#c75b3a', '#e8c25a', '#7e9d5a'], gu = sb - 0.07;
                    var shelfItems = jars.map(function (jc, ji) {
                        var ju = sa + 0.05 + ji * 0.065;
                        return { d: _camDist(room, F.at(ju, jv, jy + 0.04)), fn: function () {
                            return cyl(room, F, ju, jv, 0.025, 0.025, jy, jy + 0.045, tone(jc, -0.4), { top: shade(jc, 0.1) }) +
                                cyl(room, F, ju, jv, 0.026, 0.026, jy + 0.045, jy + 0.07, tone('#eef3f4', -0.35)) +
                                cyl(room, F, ju, jv, 0.027, 0.027, jy + 0.07, jy + 0.082, tone('#d9a26b', -0.42));
                        } };
                    });
                    shelfItems.push({ d: _camDist(room, F.at(gu, jv, jy + 0.04)), fn: function () {
                        var s = cyl(room, F, gu, jv, 0.03, 0.038, jy, jy + 0.05, tone('#e98f5b', -0.4));
                        [[-0.035, 0.07, 0.03], [0.03, 0.08, 0.028], [0, 0.1, 0.032], [0.045, 0.035, 0.024], [-0.04, 0.025, 0.022]].forEach(function (lf) {
                            var c = S(F.at(gu + lf[0], jv + 0.02, jy + 0.05 + lf[1] - 0.04)), rr = pxm * lf[2];
                            s += '<ellipse cx="' + _f(c[0]) + '" cy="' + _f(c[1]) + '" rx="' + _f(rr) + '" ry="' + _f(rr * 0.72) + '" fill="#7fae6a" stroke="#4f7a43" stroke-width="' + _f(sw * 1.2) + '"/>';
                        });
                        return s;
                    } });
                    shelfItems.sort(function (a, b) { return b.d - a.d; }).forEach(function (it) { g += it.fn(); });
                    return;
                }
                var a = q.u0 + 0.012, b = q.u1 - 0.012;
                cabs.push({ u0: a, u1: b });
                g += box(room, F, a, b, BS, CV, CB, CT, cabC, { round: 0.02 });
                // 裡面（門開了才看得到）：只畫在開口裡
                if (uo > 0.01) {
                    var m = 0.018, hole = fquad(a + m, b - m, CB + m, CT - m, CV + 0.001), cid = id + 'c' + cabs.length;
                    g += '<clipPath id="' + cid + '"><path d="' + _polyD(hole) + '"/></clipPath>';
                    var ins = '<path d="' + _polyD(hole) + '" fill="' + shade(C.body, -0.3) + '"/>';
                    ins += '<path d="' + _polyD(fquad(a + m, b - m, CB + m, CT - m, BS + 0.01)) + '" fill="' + shade(C.door, -0.08) + '"/>';
                    var sy = (CB + CT) / 2, plate = tone('#fbf7ef', -0.35), cup = tone('#9cc3e6', -0.4), bowl = tone('#f6b3c4', -0.4);
                    // 下層：一疊盤子＋一個碗照遠近排
                    var pu = a + (b - a) * 0.32, bu2 = a + (b - a) * 0.72, pv = BS + CD * 0.5;
                    [{ d: _camDist(room, F.at(pu, pv, CB + 0.04)), fn: function () { var s = ''; for (var pi = 0; pi < 5; pi++) s += cyl(room, F, pu, pv, 0.07, 0.075, CB + m + pi * 0.012, CB + m + pi * 0.012 + 0.01, plate); return s; } },
                     { d: _camDist(room, F.at(bu2, pv, CB + 0.04)), fn: function () { return cyl(room, F, bu2, pv, 0.035, 0.055, CB + m, CB + m + 0.045, bowl); } }]
                        .sort(function (x, y) { return y.d - x.d; }).forEach(function (it) { ins += it.fn(); });
                    ins += box(room, F, a + m, b - m, BS + 0.01, CV, sy, sy + 0.012, tone('#ffffff', -0.25), { round: 0.004 });
                    // 上層：兩個杯子照遠近排
                    [0.3, 0.6].map(function (f) { return { u: a + (b - a) * f, d: _camDist(room, F.at(a + (b - a) * f, pv, sy + 0.04)) }; })
                        .sort(function (x, y) { return y.d - x.d; }).forEach(function (cp) { ins += cyl(room, F, cp.u, pv, 0.028, 0.032, sy + 0.012, sy + 0.07, cup); });
                    g += '<g clip-path="url(#' + cid + ')">' + ins + '</g>';
                }
                // 兩扇門：門軸在外側兩邊，往房間那邊轉開，照離鏡頭遠近排（遠門先畫、近門最後畫）
                var dw = (b - a) / 2 - 0.003, ang = uo * 100 * Math.PI / 180;
                [[a, 1], [b, -1]].map(function (hd) {
                    var t1 = turnFrame(F, hd[0], CV, ang), fe = [t1.U[0] * hd[1], t1.U[1] * hd[1]], sg = (fe[0] * F.V[0] + fe[1] * F.V[1] < 0) ? -1 : 1;
                    var Fd = turnFrame(F, hd[0], CV, sg * ang), du0 = hd[1] > 0 ? 0 : -dw, du1 = du0 + dw;
                    var dc = Fd.at((du0 + du1) / 2, DT, (CB + CT) / 2), outVis = Fd.V[0] * (cam[0] - dc[0]) + Fd.V[1] * (cam[2] - dc[2]) > 0;
                    var door = box(room, Fd, du0, du1, 0, DT, CB + 0.004, CT - 0.004, tone(C.door, -0.42), { round: 0.016 });
                    var ku = hd[1] * (dw - 0.03), knobB = box(room, Fd, ku - 0.012, ku + 0.012, DT, DT + 0.016, CB + 0.03, CB + 0.055, tone(C.handle, -0.4), { round: 0.01 });
                    return { d: _camDist(room, dc), svg: outVis ? door + knobB : knobB + door };
                }).sort(function (x, y) { return y.d - x.d; }).forEach(function (dr) { g += dr.svg; });
            });
        }
        // 切菜（opt.chop＝{ cut:0～1 切了多少, knife:true＝刀放在砧板上 }）：沒給＝不畫。
        //   砧板放抽屜櫃那格的前半（電鍋熱水壺前面）、沒有那格就放最後一格；最後畫＝檯面上最靠鏡頭的東西。
        var chopMod = mu.filter(function (q) { return q.m === 'drawers'; })[0] || mu.filter(function (q) { return q.m === 'prep'; })[0] || mu[mu.length - 1];
        var BW = Math.min(small ? 0.24 : 0.28, chopMod.u1 - chopMod.u0 - 0.06), BD = small ? 0.12 : 0.14, BT = 0.018;
        var boardAt = { u: (chopMod.u0 + chopMod.u1) / 2, v: L - 0.035 - BD / 2 };
        if (opt.chop) {
            var bu0 = boardAt.u - BW / 2, bu1 = boardAt.u + BW / 2, bv0 = boardAt.v - BD / 2, bv1 = boardAt.v + BD / 2, BY = H + BT;
            var wood = tone('#e9c995', -0.38), cut = Math.max(0, Math.min(1, opt.chop.cut || 0));
            g += '<g class="rf-chop">';
            g += box(room, F, bu0, bu1, bv0, bv1, H, BY, wood, { round: 0.012 });
            // 紅蘿蔔躺在砧板上（沿 u）：粗的那頭在左、綠葉；切了多少＝從細的那頭吃掉多少
            var cr0 = 0.026, cLen = BW * 0.62, cs = bu0 + 0.03, cv = boardAt.v - BD * 0.12, ce = cs + cLen * (1 - 0.72 * cut);
            var ax0 = S(F.at(cs, cv, BY + cr0)), ax1 = S(F.at(ce, cv, BY + cr0 * (0.35 + 0.65 * cut)));
            var dxp = ax1[0] - ax0[0], dyp = ax1[1] - ax0[1], dl = Math.hypot(dxp, dyp) || 1, nx = -dyp / dl, ny = dxp / dl, rp0 = cr0 * pxm, rp1 = rp0 * (0.25 + 0.6 * cut);
            [[-0.9, -1.2], [0, -1.5], [0.9, -1.1]].forEach(function (lf) {   // 葉子
                var lx = ax0[0] - dxp / dl * rp0 * 0.6, ly = ax0[1] - dyp / dl * rp0 * 0.6;
                g += '<path d="M ' + _f(lx) + ' ' + _f(ly) + ' q ' + _f(-dxp / dl * rp0 * 1.6 + nx * rp0 * lf[0]) + ' ' + _f(-dyp / dl * rp0 * 1.6 + ny * rp0 * lf[0] + rp0 * lf[1] * 0.4) + ' ' + _f(-dxp / dl * rp0 * 2.6 + nx * rp0 * lf[0] * 1.6) + ' ' + _f(-dyp / dl * rp0 * 2.6 + ny * rp0 * lf[0] * 1.6 + rp0 * lf[1]) + '" fill="none" stroke="#5f9e4f" stroke-width="' + _f(Math.max(2, rp0 * 0.55)) + '" stroke-linecap="round"/>';
            });
            g += '<path d="M ' + _f(ax0[0] + nx * rp0) + ' ' + _f(ax0[1] + ny * rp0) + ' L ' + _f(ax1[0] + nx * rp1) + ' ' + _f(ax1[1] + ny * rp1) + ' Q ' + _f(ax1[0] + dxp / dl * rp1 * 1.4) + ' ' + _f(ax1[1] + dyp / dl * rp1 * 1.4) + ' ' + _f(ax1[0] - nx * rp1) + ' ' + _f(ax1[1] - ny * rp1) + ' L ' + _f(ax0[0] - nx * rp0) + ' ' + _f(ax0[1] - ny * rp0) + ' Q ' + _f(ax0[0] - dxp / dl * rp0 * 0.9) + ' ' + _f(ax0[1] - dyp / dl * rp0 * 0.9) + ' ' + _f(ax0[0] + nx * rp0) + ' ' + _f(ax0[1] + ny * rp0) + ' Z" fill="#f08a3c" stroke="#a5521c" stroke-width="' + _f(Math.max(1.4, sw * 1.4)) + '" stroke-linejoin="round"/>';
            if (cut > 0.02) {   // 切口那面淡一點
                g += '<ellipse cx="' + _f(ax1[0]) + '" cy="' + _f(ax1[1]) + '" rx="' + _f(Math.max(1.2, rp1 * 0.45)) + '" ry="' + _f(Math.max(1.6, rp1)) + '" fill="#ffc48a" stroke="#a5521c" stroke-width="' + _f(Math.max(1, sw)) + '"/>';
            }
            // 切下來的圓片：靠砧板另一頭排一小堆（切越多片越多）
            var nS = opt.chop.slices === false ? 0 : Math.floor(cut * 8 + 0.001);   // slices:false＝切片已經下鍋了
            for (var si = 0; si < nS; si++) {
                var su = bu1 - 0.035 - (si % 4) * 0.022, sv = boardAt.v - BD * 0.18 + Math.floor(si / 4) * 0.035 + (si % 2) * 0.006, sp = S(F.at(su, sv, BY + 0.003));
                g += '<ellipse cx="' + _f(sp[0]) + '" cy="' + _f(sp[1]) + '" rx="' + _f(Math.max(2.6, pxm * 0.018)) + '" ry="' + _f(Math.max(1.9, pxm * 0.012)) + '" fill="#f6a15a" stroke="#a5521c" stroke-width="' + _f(Math.max(1, sw)) + '"/>';
                g += '<ellipse cx="' + _f(sp[0]) + '" cy="' + _f(sp[1]) + '" rx="' + _f(Math.max(0.9, pxm * 0.005)) + '" ry="' + _f(Math.max(0.7, pxm * 0.0035)) + '" fill="#ffd29e"/>';
            }
            if (opt.chop.knife) {   // 刀平放在砧板前緣：木柄＋銀刀身
                var ku0 = bu0 + 0.03, kv0 = bv1 - 0.028, KB = 0.11, KHd = 0.05;
                var kq = function (a, b, w0, w1, y) { return [S(F.at(a, kv0 - w0, y)), S(F.at(b, kv0 - w1, y)), S(F.at(b, kv0 + 0.006, y)), S(F.at(a, kv0 + 0.006, y))]; };
                g += '<path d="' + roundPath(kq(ku0 + KHd, ku0 + KHd + KB, 0.022, 0.006, BY + 0.003), pxm * 0.006) + '" fill="#dfe6ea" stroke="#6b7780" stroke-width="' + _f(Math.max(1.2, sw * 1.3)) + '" stroke-linejoin="round"/>';
                g += '<path d="' + roundPath(kq(ku0, ku0 + KHd, 0.012, 0.012, BY + 0.006), pxm * 0.008) + '" fill="#9a6338" stroke="#5c3518" stroke-width="' + _f(Math.max(1.2, sw * 1.3)) + '"/>';
            }
            g += '</g>';
        }
        // 盛盤（opt.plate＝{ fill:0～1 盛了多少 }）：白盤子放砧板那一格（盛盤時砧板已經收起來），越盛越滿＋冒熱氣；沒給＝不畫
        if (opt.plate) {
            g += '<g class="rf-plate-counter">' + _platePile(room, F, boardAt.u, boardAt.v, H, small ? 0.062 : 0.07, opt.plate.fill, opt.plate.t, C.soup, sw) + '</g>';
        }
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, L, 0), F.at(0, L, 0)].map(S);
        // 煮東西站哪：鍋子前面、往房間中間偏一點（Q 版大頭站正前面會把鍋子擋掉）；後牆＝背對鏡頭，側牆＝側面朝牆
        var spots = {};
        if (potAt) {
            var off = place === 'back' ? potAt.mid - potAt.u : 0.2;
            var stp = place === 'back' ? F.at(potAt.u + off, L + 0.2, 0) : F.at(potAt.u + (place === 'rightWall' ? -off : off), L + 0.16, 0);
            var ppx = S(F.at(potAt.u, potAt.v, H))[0], spx = S(stp)[0];
            spots.cook = { x: stp[0], z: stp[2], view: place === 'back' ? 'back' : 'side', mirror: place === 'rightWall', hand: ppx >= spx ? 1 : -1, pot: S(F.at(potAt.u, potAt.v, H + 0.11)) };
        }
        var bAt = kettleAt || potAt || { u: W * 0.5, v: L * 0.45, mid: W / 2 };
        var boff = place === 'back' ? (opt.kettleShelf ? .45 : .24) : .22;
        var bstp = place === 'back' ? F.at(Math.min(W - 0.16, bAt.u + boff), L + 0.2, 0) : F.at(bAt.u + (place === 'rightWall' ? -boff : boff), L + 0.18, 0);
        var bpx = S(F.at(bAt.u, bAt.v, H))[0], bspx = S(bstp)[0];
        if (kettleAt && opt.mug !== false) spots.brew = { x: bstp[0], z: bstp[2], view: place === 'back' ? 'back' : 'side', mirror: place === 'rightWall', hand: bpx >= bspx ? 1 : -1 };
        if (faucet) {
            if (opt.drain) {
                var x = faucet.su1 - .055, y = .049;
                g += '<g class="rf-drainer">';
                g += cyl(room, F, x, y, .067, .067, H, H+.025, tone('#829b98', -.3));
                for (var n = 0; n < 3; n++) g += cyl(room, F, x, y, .048, .062, H + .025 + n*.022, H + .045 + n*.022, tone('#e7f3ff', -.28));
                g += '</g>';
            }
            var woff = place === 'back' ? (opt.kettleShelf ? .40 : .28) : 0.22;
            var wstp = place === 'back' ? F.at(Math.max(0.16, Math.min(W - 0.16, faucet.u + woff)), L + 0.2, 0) : F.at(faucet.u + (place === 'rightWall' ? -woff : woff), L + 0.18, 0);
            var wpx = S(F.at(faucet.u, L * 0.45, H))[0], wspx = S(wstp)[0];
            spots.wash = { basin: S(F.at(faucet.u,L*.45,H+.04)), x: wstp[0], z: wstp[2], view: place === 'back' ? 'back' : 'side', mirror: place === 'rightWall', hand: wpx >= wspx ? 1 : -1 };
        }
        // 切菜站哪：側牆站砧板「離鏡頭遠」那側（站近鏡頭那側 Q 版大頭會把砧板整個擋掉）、臉朝檯面；後牆站旁邊遠一點，手從頭旁邊伸出去
        var coff = place === 'back' ? 0.36 : 0.22;
        var cstp = place === 'back' ? F.at(Math.min(W - 0.12, boardAt.u + coff), L + 0.2, 0) : F.at(boardAt.u + (place === 'rightWall' ? coff : -coff), L + 0.18, 0);
        var cpx = S(F.at(boardAt.u, boardAt.v, H))[0], cspx = S(cstp)[0];
        spots.chop = { x: cstp[0], z: cstp[2], view: place === 'back' ? 'back' : 'side', mirror: place === 'rightWall', hand: cpx >= cspx ? 1 : -1 };
        // 盛盤站哪：後牆站盤子（砧板那格）旁邊 0.42、靠鍋子那邊——鍋子被大頭擋住沒關係（煮東西一樣），盤子在拿湯杓那隻手外側看得到；
        //   hand＝盤子在哪邊（背面用盤子那側的手拿湯杓）。側牆站切菜那點（鍋子、盤子都在前面）
        if (potAt) {
            var pstp = place === 'back' ? F.at(boardAt.u + (boardAt.u > potAt.u ? -0.42 : 0.42), L + 0.2, 0) : cstp, plx2 = S(F.at(boardAt.u, boardAt.v, H))[0];
            spots.plate = { x: pstp[0], z: pstp[2], view: spots.chop.view, mirror: spots.chop.mirror, hand: plx2 >= S(pstp)[0] ? 1 : -1 };
        }
        return { name: '廚房檯面', place: place, modules: mods, size: { w: _f(W), l: L, h: H }, svg: '<g class="rf-kitchen" data-furniture="kitchenCounter">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect(), spots: spots, _frame: F, _small: small };
    }
    // 垃圾桶（腳踏式）：奶油白桶身、淡綠圓蓋（往前凸一點）、前面下緣一塊灰色踏板。0.19×0.19 高 0.27（小房 0.17×0.17×0.25）
    // 預設靠左牆、推車前面（小房間緊接檯面）。開蓋由 actionTrash 帶進來。
    function trashBin(room, opt) {
        opt = opt || {};
        var small = isSmall(room, opt), W = small ? 0.17 : 0.19, L = W, H = small ? 0.25 : 0.27, gap = opt.gap != null ? opt.gap : 0.04;
        var place = opt.place || 'leftWall', along = opt.along != null ? opt.along : (small ? 0.46 : 0.52 + 0.55 + 0.1);   // 小房間（不擺推車）緊接檯面；其他擺在推車前面（推車比較高，放後面會把垃圾桶擋掉）
        var F = wallLine(room, place, along, W, gap);
        var C = Object.assign({ body: '#f6efe2', lid: '#c9dcbc', pedal: '#9a9aa2' }, opt.colors || {});
        var id = 'rf' + (++_rfState.UIDN), g = '';
        function S(p) { return room.project(p[0], p[1], p[2]); }
        _rfState._collect = [];
        g += _shadowUnder(room, F, W, L, id, 0.2);
        g += _rfCore.frontPart(room, F, L, box(room, F, 0.006, W - 0.006, 0.006, L - 0.006, 0, H - 0.045, tone(C.body, -0.32), { round: 0.03 }), box(room, F, W / 2 - 0.045, W / 2 + 0.045, L - 0.01, L + 0.028, 0.012, 0.034, tone(C.pedal, -0.35), { round: 0.01 }));
        var lid = Math.max(0, Math.min(1, +opt.lid || 0));
        if (lid > 0.01) {
            var pxm = room.personH / 1.7, mouth = [F.at(0.02, 0.02, H - 0.045), F.at(W - 0.02, 0.02, H - 0.045), F.at(W - 0.02, L - 0.02, H - 0.045), F.at(0.02, L - 0.02, H - 0.045)].map(S);
            g += '<path d="' + roundPath(mouth, pxm * 0.015) + '" fill="#59544e"/>';
            if (opt.bag !== false) {
                var bc = S(F.at(W / 2, L / 2, H - 0.02)), br = pxm * 0.055;
                g += '<ellipse class="rf-trash-in" cx="' + _f(bc[0]) + '" cy="' + _f(bc[1]) + '" rx="' + _f(br) + '" ry="' + _f(br * 0.72) + '" fill="#fbf9f3" stroke="#a5a096" stroke-width="' + _f(Math.max(1.2, pxm * 0.01)) + '"/>';
            }
            var la = lid * 0.78, cs = Math.cos(la), sn = Math.sin(la), lp = function (u, v, dy) { return S(F.at(u, 0.01 + v * cs - dy * sn, H - 0.045 + v * sn + dy * cs)); };
            var lidC = tone(C.lid, -0.36);
            var lTop = [lp(-0.004, 0, 0.045), lp(W + 0.004, 0, 0.045), lp(W + 0.004, L + 0.01, 0.045), lp(-0.004, L + 0.01, 0.045)];
            var lFront = [lp(-0.004, L + 0.01, 0), lp(W + 0.004, L + 0.01, 0), lp(W + 0.004, L + 0.01, 0.045), lp(-0.004, L + 0.01, 0.045)];
            g += '<path d="' + roundPath(lFront, pxm * 0.01) + '" fill="' + lidC.front + '" stroke="' + lidC.edge + '" stroke-width="' + _f(Math.max(1.1, pxm * 0.01)) + '" stroke-linejoin="round"/>';
            g += '<path d="' + roundPath(lTop, pxm * 0.02) + '" fill="' + lidC.top + '" stroke="' + lidC.edge + '" stroke-width="' + _f(Math.max(1.1, pxm * 0.01)) + '" stroke-linejoin="round"/>';
        } else {
            g += box(room, F, -0.004, W + 0.004, 0, L + 0.01, H - 0.05, H, tone(C.lid, -0.36), { round: 0.04 });
        }
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, L, 0), F.at(0, L, 0)].map(S);
        var tst = F.at(W * 0.5, L + 0.30, 0), tSide = place === 'leftWall' || place === 'rightWall';
        return { name: '垃圾桶', place: place, size: { w: W, l: L, h: H }, svg: '<g class="rf-trash" data-furniture="trashBin">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect(),
            spots: { use: { x: tst[0], z: tst[2], view: tSide ? 'side' : 'back', mirror: place === 'rightWall' } } };
    }
    // 中島推車：四根奶油白柱子＋小輪子、淺木桌面、中層兩個收納盒、下層一個藤編籃、一頭一支木頭推把。
    // 0.55×0.32 高 0.42（跟檯面一樣高；小房 0.46×0.28×0.40）。預設靠左牆、緊接檯面前面。可選收倉庫（放了會擋走道）。
    function islandCart(room, opt) {
        opt = opt || {};
        var small = isSmall(room, opt), W = small ? 0.46 : 0.55, L = small ? 0.28 : 0.32, H = small ? 0.40 : 0.42, gap = opt.gap != null ? opt.gap : 0.04;
        var place = opt.place || 'leftWall', along = opt.along != null ? opt.along : (small ? 0.46 : 0.52);   // 緊接檯面前面
        var F = wallLine(room, place, along, W, gap);
        var C = Object.assign({ frame: '#f6efe2', top: '#d9a26b', wood: '#c98e58', bin: '#fbf7ee', basket: '#c8955a', wheel: '#5a5a62' }, opt.colors || {});
        var frame = tone(C.frame, -0.32), topC = tone(C.top), wood = tone(C.wood), bin = tone(C.bin, -0.3), bask = tone(C.basket, -0.38), wheel = tone(C.wheel, -0.3);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), g = '', P = 0.035, TOP = 0.035, WH = 0.035;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        function line(a, b, col, w) { return '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + col + '" stroke-width="' + _f(w) + '" stroke-linecap="round"/>'; }
        _rfState._collect = [];
        g += _shadowUnder(room, F, W, L, id, 0.22);
        var corners = [[0.01, 0.01], [W - 0.01 - P, 0.01], [0.01, L - 0.01 - P], [W - 0.01 - P, L - 0.01 - P]].map(function (c) { return { u: c[0], v: c[1], d: _camDist(room, F.at(c[0] + P / 2, c[1] + P / 2, 0.2)) }; }).sort(function (a, b) { return b.d - a.d; });
        corners.forEach(function (c) { g += cyl(room, F, c.u + P / 2, c.v + P / 2, 0.016, 0.016, 0, WH, wheel); });
        var post = function (c) { return box(room, F, c.u, c.u + P, c.v, c.v + P, WH, H - TOP, frame, { round: 0.01 }); };
        g += post(corners[0]) + post(corners[1]);
        // 下層板＋藤籃（前面幾條編織線）
        g += box(room, F, 0.012, W - 0.012, 0.012, L - 0.012, 0.07, 0.085, frame, { round: 0.008 });
        var bu0 = 0.06, bu1 = W - 0.06, bv1 = L - 0.035;
        g += box(room, F, bu0, bu1, 0.045, bv1, 0.085, 0.165, bask, { round: 0.02 });
        [0.108, 0.128, 0.148].forEach(function (yy) { g += line(S(F.at(bu0 + 0.015, bv1 + 0.002, yy)), S(F.at(bu1 - 0.015, bv1 + 0.002, yy)), bask.edge, Math.max(0.8, pxm * 0.006)); });
        // 中層板＋兩個收納盒（前面一個把手洞）
        g += box(room, F, 0.012, W - 0.012, 0.012, L - 0.012, 0.215, 0.23, frame, { round: 0.008 });
        [[0.045, W / 2 - 0.012], [W / 2 + 0.012, W - 0.045]].forEach(function (r) {
            g += box(room, F, r[0], r[1], 0.045, L - 0.035, 0.23, 0.315, bin, { round: 0.02 });
            var m = (r[0] + r[1]) / 2;
            g += line(S(F.at(m - 0.025, L - 0.033, 0.29)), S(F.at(m + 0.025, L - 0.033, 0.29)), bin.edge, Math.max(1.6, pxm * 0.014));
        });
        g += post(corners[2]) + post(corners[3]);
        // 推把（u＝W 那一頭）：兩個小托架＋一支橫桿
        g += box(room, F, W - 0.005, W + 0.035, 0.05, 0.07, H - 0.095, H - 0.07, wood, { round: 0.008 });
        g += box(room, F, W - 0.005, W + 0.035, L - 0.07, L - 0.05, H - 0.095, H - 0.07, wood, { round: 0.008 });
        g += box(room, F, W + 0.025, W + 0.045, 0.04, L - 0.04, H - 0.1, H - 0.07, wood, { round: 0.01 });
        g += box(room, F, -0.015, W + 0.015, -0.005, L + 0.015, H - TOP, H, topC, { round: 0.015 });
        var fp = [F.at(0, 0, 0), F.at(W + 0.05, 0, 0), F.at(W + 0.05, L, 0), F.at(0, L, 0)].map(S);
        return { name: '中島推車', place: place, size: { w: W, l: L, h: H }, svg: '<g class="rf-cart" data-furniture="islandCart">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect() };
    }
    // opt.at＝{x, z} 桌子中心（房間公尺）；不給＝房間左右正中、檯面前面和前牆中間偏後
    // 一盤菜（檯面盛盤、餐桌上吃的那盤共用）：F 座標 (u,v) 放在高度 y，PLR＝盤子半徑，fillP＝盛了多少（0～1），st＝冒熱氣的時間
    function _platePile(room, F, u, v, y, PLR, fillP, st, soup, sw) {
        var pxm = room.personH / 1.7, pl = { u: u, v: v }, plY = y, pg = '', C = { soup: soup };
        fillP = Math.max(0, Math.min(1, fillP || 0));
        function S(p) { return room.project(p[0], p[1], p[2]); }
            pg += cyl(room, F, pl.u, pl.v, PLR * 0.7, PLR, plY, plY + 0.014, tone('#fbf8f1', -0.32), { top: '#fbf8f1' });
            var pc = S(F.at(pl.u, pl.v, plY + 0.015));
            pg += '<ellipse cx="' + _f(pc[0]) + '" cy="' + _f(pc[1]) + '" rx="' + _f(pxm * PLR * 0.68) + '" ry="' + _f(pxm * PLR * 0.36) + '" fill="none" stroke="#7cb4e0" stroke-width="' + _f(Math.max(1, sw * 1.2)) + '" opacity="0.8"/>';
            if (fillP > 0.01) {
                pg += '<ellipse cx="' + _f(pc[0]) + '" cy="' + _f(pc[1] - pxm * 0.006 * fillP) + '" rx="' + _f(pxm * PLR * 0.55 * Math.sqrt(fillP)) + '" ry="' + _f(pxm * PLR * 0.3 * Math.sqrt(fillP)) + '" fill="' + C.soup + '" stroke="' + shade(C.soup, -0.35) + '" stroke-width="' + _f(Math.max(0.8, sw)) + '"/>';
                var nP = Math.round(fillP * 6);
                for (var pi2 = 0; pi2 < nP; pi2++) {
                    var pa = pi2 * 2.3, pd = PLR * 0.32 * Math.sqrt(fillP) * (0.4 + 0.6 * ((pi2 * 3) % 5) / 5), pp = S(F.at(pl.u + Math.cos(pa) * pd, pl.v + Math.sin(pa) * pd, plY + 0.02));
                    pg += '<ellipse cx="' + _f(pp[0]) + '" cy="' + _f(pp[1]) + '" rx="' + _f(Math.max(2.2, pxm * 0.016)) + '" ry="' + _f(Math.max(1.5, pxm * 0.009)) + '" fill="#f6a15a" stroke="#a5521c" stroke-width="' + _f(Math.max(0.8, sw)) + '"/>';
                }
                if (fillP > 0.4) [0.6, 2.5, 4.4].forEach(function (ga) { var gp = S(F.at(pl.u + Math.cos(ga) * PLR * 0.25, pl.v + Math.sin(ga) * PLR * 0.25, plY + 0.022)); pg += '<circle cx="' + _f(gp[0]) + '" cy="' + _f(gp[1]) + '" r="' + _f(Math.max(1.2, pxm * 0.006)) + '" fill="#6fb35a"/>'; });
                var pst = st || 0;
                for (var ps = 0; ps < 2; ps++) {
                    var pph = ((pst * 0.55 + ps / 2) % 1), px0 = pc[0] + (ps - 0.5) * pxm * 0.04 + pxm * 0.015 * Math.sin(pst * 3 + ps), py0 = pc[1] - pxm * (0.04 + pph * 0.15);
                    pg += '<path d="M ' + _f(px0) + ' ' + _f(py0) + ' q ' + _f(pxm * 0.02) + ' ' + _f(-pxm * 0.03) + ' 0 ' + _f(-pxm * 0.06) + '" fill="none" stroke="#ffffff" stroke-width="' + _f(Math.max(2, pxm * 0.016)) + '" stroke-linecap="round" opacity="' + _f(0.8 * Math.sin(pph * Math.PI) * fillP) + '"/>';
                }
            }
        return pg;
    }
    var PLATE_OFF = 0.5;
    function diningTable(room, opt) {
        opt = opt || {};
        if (!room || typeof room.project !== 'function' || !room.dims) throw new Error('房間要用新版 makeRoom 產生（要有 project／dims）');
        var D = room.dims, small = isSmall(room, opt);
        var R = (opt.diameter || (small ? 0.50 : 0.58)) / 2, H = 0.36, TT = 0.04;
        var at = opt.at || { x: (D.iL + D.iR) / 2, z: D.iF + (D.iB - 0.5 - D.iF) * 0.5 };
        var F = turnFrame(_F0, at.x, at.z, 0);
        var C = Object.assign({ wood: '#c98e58', top: '#d9a26b' }, opt.colors || {});
        var wood = tone(C.wood), top = tone(C.top);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN);
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var g = '';
        _rfState._collect = [];
        // 影子：桌子底下一圈糊開
        // opt.shape＝'square'：方桌（邊長＝圓桌直徑，_R 照舊是半邊長：椅子離桌緣、盤子位置、坐著的人被桌面蓋住那層都跟圓桌同一套）；沒給＝圓桌
        var sq = opt.shape === 'square';
        var sh = []; for (var i = 0; i < 40; i++) { var an = i / 40 * Math.PI * 2; sh.push(S(F.at(Math.cos(an) * R * 0.95, Math.sin(an) * R * 0.95, 0))); }
        if (sq) sh = [F.at(-R * 0.95, -R * 0.95, 0), F.at(R * 0.95, -R * 0.95, 0), F.at(R * 0.95, R * 0.95, 0), F.at(-R * 0.95, R * 0.95, 0)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.035) + '"/></filter></defs>';
        g += '<path d="' + _polyD(sh) + '" fill="#2b1a0c" opacity="0.22" filter="url(#' + id + 'b)"/>';
        // 四支腳：頂在桌面下 0.5R、往外斜到地上 0.8R；離鏡頭遠的先畫
        var legs = [0.25, 0.75, 1.25, 1.75].map(function (k) {
            var an = k * Math.PI, cs = Math.cos(an), sn = Math.sin(an);
            return { a: [cs * R * 0.8, sn * R * 0.8], b: [cs * R * 0.5, sn * R * 0.5], d: _camDist(room, F.at(cs * R * 0.65, sn * R * 0.65, H / 2)) };
        }).sort(function (p, q) { return q.d - p.d; });
        var legS = legs.map(function (l) { return slantLeg(room, F, l.a, l.b, 0.018, 0.024, 0, H - TT, wood); });
        if (sq) {   // 方桌：四角直腳（離鏡頭遠的先畫）
            var LG = 0.034, IN = 0.035;
            legS = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (q) {
                var u = q[0] < 0 ? -R + IN : R - IN - LG, v = q[1] < 0 ? -R + IN : R - IN - LG;
                return { s: box(room, F, u, u + LG, v, v + LG, 0, H - TT, wood, { round: 0.008 }), d: _camDist(room, F.at(u + LG / 2, v + LG / 2, H / 2)) };
            }).sort(function (p, q) { return q.d - p.d; }).map(function (o) { return o.s; });
        }
        g += legS.join('');
        // 厚圓桌面＋上面淡一圈木紋光
        var ring = []; for (var j = 0; j < 80; j++) { var aj = j / 80 * Math.PI * 2; ring.push(S(F.at(Math.cos(aj) * (R - 0.045), Math.sin(aj) * (R - 0.045), H))); }
        var topS = cyl(room, F, 0, 0, R, R, H - TT, H, top) + '<path d="' + _polyD(ring) + '" fill="' + shade(C.top, 0.1) + '" opacity="0.55"/>';
        if (sq) {   // 方桌面（圓角）＋上面淡一圈內框光
            var ri = R - 0.045, inner = [F.at(-ri, -ri, H), F.at(ri, -ri, H), F.at(ri, ri, H), F.at(-ri, ri, H)].map(S);
            topS = box(room, F, -R, R, -R, R, H - TT, H, top, { round: 0.02 }) + '<path d="' + roundPath(inner, pxm * 0.02) + '" fill="' + shade(C.top, 0.1) + '" opacity="0.55"/>';
        }
        g += topS;
        // opt.plates＝[{ side:'right'|'left', fill:0～1, t }]：坐那張餐椅的人面前一盤菜（端去餐桌那段動作用；跟檯面盛盤同一個畫法）；沒給＝不畫
        // 盤子中心在桌子中心往那側 PLATE_OFF×半徑（衣櫥「叉子吃一口」叉子點下去那裡）
        var platesS = (opt.plates || []).map(function (pq) {
            var sgp = pq.side === 'left' ? -1 : 1;
            return '<g class="rf-plate-table" data-side="' + (pq.side === 'left' ? 'left' : 'right') + '">' + _platePile(room, F, sgp * R * PLATE_OFF, 0, H, small ? 0.062 : 0.07, pq.fill, pq.t, '#e9a04c', Math.max(1, pxm * 0.007)) + '</g>';
        }).join('');
        g += platesS;
        // 前景層：完整圓桌面＋前面兩支腳，坐在旁邊的人畫好之後蓋上去（完整圓弧自然遮住桌下腿部，不會水平腰斬身體；雙手再補畫在桌面上）
        var front = '<g class="rf-dtable-front">' + legS.slice(2).join('') + topS + platesS + '</g>';
        var fp = []; for (var q = 0; q < 8; q++) { var aq = q / 8 * Math.PI * 2; fp.push(S(F.at(Math.cos(aq) * R, Math.sin(aq) * R, 0))); }
        if (sq) fp = [F.at(-R, -R, 0), F.at(R, -R, 0), F.at(R, R, 0), F.at(-R, R, 0)].map(S);
        return { name: sq ? '小方餐桌' : '小圓餐桌', size: { d: R * 2, h: H }, svg: '<g class="rf-dtable" data-furniture="diningTable">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(0, 0, 0)), boxes: _endCollect(),
            layers: { front: front }, _c: at, _R: R, _H: H, _small: small };
    }
    // 餐椅：一定跟著一張餐桌（diningTable 回傳的那個），side＝'right'｜'left'（桌子右邊／左邊，面向桌子）。
    //   椅子前緣塞進桌面底下一點點（0.03），坐好手剛好放得到桌上。畫的順序：椅子先、桌子後（桌面蓋住塞進去那一截）。
    //   spots.sit：seat＝屁股坐的那點、stand＝跳上去前站的地方（椅子前面靠鏡頭）、from＝走過來的起點；側面坐，左邊那張臉朝右（mirror）。
    function diningChair(room, tableObj, opt) {
        opt = opt || {};
        if (!tableObj || !tableObj._c) throw new Error('餐椅要給一張餐桌（ROOM_FURNITURE.diningTable 回傳的那個）');
        var side = opt.side === 'left' ? 'left' : 'right', sg = side === 'right' ? 1 : -1;
        var small = opt.size ? opt.size === 'compact' : tableObj._small;
        var CW = small ? 0.27 : 0.30, CD = small ? 0.27 : 0.30, SEAT = 0.20, ST = 0.03, CUSH = 0.04, LEG = 0.032, BACK = 0.50;
        // 椅子離桌緣多拉開一點（12-13）：小圓桌兩人對坐，原本坐好時兩顆頭在桌面正上方撞在一起、下巴落在桌面後面被桌緣蓋住（衣櫥的頭那一組不含下半臉，補畫到桌面上也蓋不回來）
        var CHAIR_OUT = 0.10;
        var cx = tableObj._c.x + sg * (tableObj._R - 0.03 + CD / 2 + CHAIR_OUT), cz = tableObj._c.z;
        var F = turnFrame(_F0, cx, cz, -sg * Math.PI / 2);   // v＝從桌子往椅背（右邊那張 v 朝 +x）
        var C = Object.assign({ wood: '#c98e58', cushion: '#f6ecd6' }, opt.colors || {});
        var wood = tone(C.wood), cush = tone(C.cushion, -0.3);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN);
        function S(p) { return room.project(p[0], p[1], p[2]); }
        var u0 = -CW / 2, u1 = CW / 2, v0 = -CD / 2, v1 = CD / 2, g = '';
        _rfState._collect = [];
        var sh = [F.at(u0 - 0.02, v0 - 0.01, 0), F.at(u1 + 0.02, v0 - 0.01, 0), F.at(u1 + 0.02, v1 + 0.02, 0), F.at(u0 - 0.02, v1 + 0.02, 0)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.025) + '"/></filter></defs>';
        g += '<path d="' + roundPath(sh, pxm * 0.03) + '" fill="#2b1a0c" opacity="0.2" filter="url(#' + id + 'b)"/>';
        // 四隻腳＋兩邊橫檔（離鏡頭遠的先畫）→ 椅框 →（遠端背柱／椅墊／近端背柱 照離鏡頭遠近排）→ 背板
        var low = [];
        [[u0 + 0.012, v0 + 0.012], [u1 - 0.012 - LEG, v0 + 0.012],
         [u0 + 0.012, v1 - 0.012 - LEG], [u1 - 0.012 - LEG, v1 - 0.012 - LEG]].forEach(function (p) {
            low.push({ s: box(room, F, p[0], p[0] + LEG, p[1], p[1] + LEG, 0, SEAT - ST, wood, { round: 0.01 }), d: _camDist(room, F.at(p[0] + LEG / 2, p[1] + LEG / 2, 0.1)) });
        });
        [u0 + 0.018, u1 - 0.018 - 0.02].forEach(function (uu) {
            low.push({ s: box(room, F, uu, uu + 0.02, v0 + 0.03, v1 - 0.03, 0.06, 0.085, wood, { round: 0.008 }), d: _camDist(room, F.at(uu + 0.01, 0, 0.07)) });
        });
        var byD = function (p, q) { return q.d - p.d; };
        low.sort(byD).forEach(function (o) { g += o.s; });
        g += box(room, F, u0, u1, v0, v1, SEAT - ST, SEAT, wood, { round: 0.014 });
        var upper = [
            // opt.cushion＝'round'：圓椅墊（同一塊位置換成圓的軟墊）；沒給＝方的
            { s: opt.cushion === 'round' ? cyl(room, F, 0, (v0 + v1 - 0.04) / 2, (CW - 0.03) / 2, (CW - 0.05) / 2, SEAT, SEAT + CUSH, cush) : box(room, F, u0 + 0.015, u1 - 0.015, v0 + 0.01, v1 - 0.05, SEAT, SEAT + CUSH, cush, { round: 0.035 }), d: _camDist(room, F.at(0, (v0 + v1 - 0.04) / 2, SEAT + CUSH / 2)) }
        ];
        [[u0 + 0.012, v1 - 0.012 - LEG], [u1 - 0.012 - LEG, v1 - 0.012 - LEG]].forEach(function (p) {
            upper.push({ s: box(room, F, p[0], p[0] + LEG, p[1], p[1] + LEG, SEAT, BACK - 0.02, wood, { round: 0.01 }), d: _camDist(room, F.at(p[0] + LEG / 2, p[1] + LEG / 2, SEAT + CUSH / 2)) });
        });
        upper.sort(byD).forEach(function (o) { g += o.s; });
        g += box(room, F, u0 - 0.006, u1 + 0.006, v1 - 0.04, v1 - 0.01, BACK - 0.14, BACK, wood, { round: 0.03 });
        var fp = [F.at(u0, v0, 0), F.at(u1, v0, 0), F.at(u1, v1, 0), F.at(u0, v1, 0)].map(S);
        var seat = F.at(0, v0 + 0.105, SEAT + CUSH), st = F.at(0, -0.02, 0);
        var me = { name: '餐椅', side: side, size: { w: CW, l: CD, h: BACK }, svg: '<g class="rf-dchair" data-furniture="diningChair">' + g + '</g>', footprint: fp,
            depth: tableObj.depth + 0.01 + (side === 'left' ? 0.001 : 0), boxes: _endCollect(),
            spots: { sit: { chair: function () { return me.svg; }, seat: seat, stand: { x: st[0], z: st[2] - 0.24 }, from: { x: st[0], z: st[2] - 0.62 }, view: 'side', mirror: side === 'left' } } };
        return me;
    }
    // 垃圾桶這一刻蓋子開多少、裡面袋子還在不在 → 直接丟 trashBin(room, actionTrash(id,t))
    function actionTrash(id, t) {
        var A = ACTIONS[id]; if (!A || !A.lid) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { lid: _sampleOnce(A.lid, u, function (k) { return k.v; }), bag: !(A.bagHeld && u >= A.bagHeld[0] && u <= A.bagHeld[1]) };
    }
        // 開窗站太遠看著怪：站門把旁邊近一點；打開後再靠過去看沒關係；不用停留很多秒展示裡面，打開後可以直接遮住走過去。
        // 站門把旁邊近一點；門開好就走到冰箱正前面看（擋住裡面沒關係）、看一下就走回門把旁邊關門。move＝從站的位置走到正前面（spots.use.peek）走多少。
        ACTIONS.openFridge = { name: '開冰箱', len: 4.6, view: 'side', keys: [
            { t: 0 },
            { t: .12, head: { rot: -4 }, fists: [{}, { dx: -70, dy: -40, rot: -20 }] },                       // 伸手握門把（遠的那隻手）
            { t: .2, head: { rot: -4 }, fists: [{}, { dx: -74, dy: -42, rot: -20 }] },
            { t: .34, body: { rot: 3 }, head: { rot: -2 }, fists: [{}, { dx: -8, dy: -36, rot: -10 }] },      // 往後拉，門跟著轉開
            { t: .42, head: { rot: -4 }, fists: [{}, { dx: -20, dy: -14 }] },                                 // 放手
            { t: .5, body: { rot: -6, dy: 2 }, head: { rot: -12, dy: 3 }, fists: [{}, { dx: -24, dy: -16 }], expr: 'happy' },   // 走到正前面、探頭看
            { t: .64, body: { rot: -6, dy: 2 }, head: { rot: -12, dy: 3 }, fists: [{}, { dx: -24, dy: -16 }], expr: 'happy' },
            { t: .72, head: { rot: -4 }, fists: [{}, { dx: -10, dy: -40, rot: -10 }] },                       // 走回門把旁邊、手去推門
            { t: .76, head: { rot: -4 }, fists: [{}, { dx: -10, dy: -40, rot: -10 }] },
            { t: .88, head: { rot: -3 }, fists: [{}, { dx: -72, dy: -40, rot: -20 }] },                       // 推回去關上
            { t: 1 } ],
          // 背面（冰箱靠後牆、小人背對鏡頭）：fists[0]＝拉門把那隻手；dx 正＝往門把那邊（裝的時候照 hand 翻）、dy 負＝往上。
          //   門往鏡頭這邊轉開，門把會往門軸那邊、往下（靠近鏡頭）移，手跟著。
          keysBack: [
            { t: 0 },
            { t: .12, body: { rot: 3 }, head: { rot: 5 }, fists: [{ dx: 38, dy: -100, rot: 15 }, {}] },          // 舉手握門把（站近了，手不用伸那麼遠）
            { t: .2, body: { rot: 3 }, head: { rot: 5 }, fists: [{ dx: 40, dy: -102, rot: 15 }, {}] },
            { t: .34, body: { rot: 5 }, head: { rot: 6 }, fists: [{ dx: 78, dy: -80, rot: 10 }, {}] },           // 門往鏡頭轉開，手跟著拉
            { t: .42, body: { rot: 2 }, head: { rot: 3 }, fists: [{ dx: 12, dy: -24 }, {}] },                    // 放手
            { t: .5, body: { dy: 2 }, head: { dy: 4 }, expr: 'happy' },                                          // 走到冰箱正前面、往裡面看
            { t: .64, body: { dy: 2 }, head: { dy: 4 }, expr: 'happy' },
            { t: .72, body: { rot: 5 }, head: { rot: 6 }, fists: [{ dx: 78, dy: -80, rot: 10 }, {}] },           // 走回門把旁邊、手去推門
            { t: .76, body: { rot: 5 }, head: { rot: 6 }, fists: [{ dx: 78, dy: -80, rot: 10 }, {}] },
            { t: .88, body: { rot: 3 }, head: { rot: 5 }, fists: [{ dx: 40, dy: -100, rot: 15 }, {}] },
            { t: 1 } ],
          door: [{ t: 0, v: 0 }, { t: .2, v: 0 }, { t: .34, v: .7 }, { t: .42, v: 1 }, { t: .76, v: 1 }, { t: .88, v: 0 }, { t: 1, v: 0 }],
          move: [{ t: 0, v: 0 }, { t: .42, v: 0 }, { t: .5, v: 1 }, { t: .64, v: 1 }, { t: .72, v: 0 }, { t: 1, v: 0 }] };
        // 冰箱偷吃點心：拉開冰箱門 → 探頭伸手拿一塊草莓奶油小蛋糕／點心 → 關上冰箱門 → 舉到嘴邊偷咬兩口、咬出缺口掉小餅乾屑、滿臉幸福大笑吃完。
        ACTIONS.eatSnack = { name: '偷吃點心', len: 7.2, view: 'side', keys: [
            { t: 0 },
            { t: .08, head: { rot: -4 }, fists: [{}, { dx: -70, dy: -40, rot: -20 }] },                                       // 伸手握門把
            { t: .18, body: { rot: 3 }, head: { rot: -2 }, fists: [{}, { dx: -8, dy: -36, rot: -10 }] },                      // 拉開冰箱門
            { t: .26, body: { rot: -5, dy: 2 }, head: { rot: -10, dy: 3 }, fists: [{ dx: -56, dy: -22 }, { dx: -20, dy: -14 }], expr: 'beam' },  // 探頭拿點心
            { t: .34, head: { rot: -4 }, fists: [{ dx: -26, dy: -16 }, { dx: -10, dy: -40, rot: -10 }], expr: 'happy' },      // 退回門旁推門
            { t: .42, head: { rot: -2 }, fists: [{ dx: -22, dy: -16 }, { dx: -70, dy: -40, rot: -20 }], expr: 'happy' },      // 關上冰箱門
            { t: .50, head: { rot: 2 }, fists: [{}, { dx: -10, dy: -8 }], expr: 'happy' },                                    // 捧著點心準備偷吃
            { t: .58, body: { rot: -2, dy: 1 }, head: { rot: -5, dy: 1 }, fists: [{}, { dx: -12, dy: -10 }], expr: 'beam' },  // 咬第一口！
            { t: .66, body: { rot: 1, dy: 0 }, head: { rot: 3, dy: -1 }, fists: [{}, { dx: -10, dy: -8 }], expr: 'happy' },   // 嚼嚼嚼
            { t: .74, body: { rot: -2, dy: 1 }, head: { rot: -5, dy: 1 }, fists: [{}, { dx: -12, dy: -10 }], expr: 'beam' },  // 再咬第二口！
            { t: .84, body: { rot: 2, dy: -1 }, head: { rot: 5, dy: -1 }, fists: [{ dx: -16, dy: -14 }, { dx: 12, dy: -12 }], expr: 'beam' },    // 吃完超滿足
            { t: 1, expr: 'happy' } ],
          keysBack: [
            { t: 0 },
            { t: .08, body: { rot: 3 }, head: { rot: 5 }, fists: [{ dx: 38, dy: -100, rot: 15 }, {}] },
            { t: .18, body: { rot: 5 }, head: { rot: 6 }, fists: [{ dx: 78, dy: -80, rot: 10 }, {}] },
            { t: .26, body: { dy: 2 }, head: { dy: 4 }, expr: 'beam' },
            { t: .34, body: { rot: 5 }, head: { rot: 6 }, fists: [{ dx: 78, dy: -80, rot: 10 }, {}] },
            { t: .42, body: { rot: 3 }, head: { rot: 5 }, fists: [{ dx: 40, dy: -100, rot: 15 }, {}] },
            { t: 1 } ],
          door: [{ t: 0, v: 0 }, { t: .10, v: 0 }, { t: .18, v: .8 }, { t: .22, v: 1 }, { t: .34, v: 1 }, { t: .42, v: 0 }, { t: 1, v: 0 }],
          move: [{ t: 0, v: 0 }, { t: .20, v: 0 }, { t: .25, v: 1 }, { t: .30, v: 1 }, { t: .34, v: 0 }, { t: 1, v: 0 }],
          toMouth: [{ t: 0, v: 0 }, { t: .46, v: 0 }, { t: .52, v: .72 }, { t: .58, v: 1 }, { t: .66, v: .68 }, { t: .74, v: 1 }, { t: .82, v: 0 }, { t: 1, v: 0 }],
          mouthOff: [-14, 22],
          tap: { u0: .56, u1: .78, hz: 3.0, amp: 2.2 },
          snackHeld: [.26, .82],
          snackBite: .60 };
        // 煮東西：點火 → 伸手握湯杓 → 攪幾圈（手跟湯杓一起轉圈）→ 放手 → 關火。
        //   stir＝攪的那段（u0～u1 之間轉 turns 圈；手在關鍵格那點附近畫小圈 rx×ry）；fire＝爐火大小；蒸氣一直冒。
        ACTIONS.cookStir = { name: '煮東西', len: 6.0, view: 'side', keys: [
            { t: 0 },
            { t: .08, head: { rot: -3 }, fists: [{ dx: -40, dy: -10 }, {}] },                                 // 轉旋鈕點火
            { t: .14, head: { rot: -6 }, fists: [{ dx: -92, dy: -68, rot: -15 }, {}] },                      // 伸手握湯杓
            { t: .2, body: { rot: -4, dy: 1 }, head: { rot: -8, dy: 2 }, fists: [{ dx: -92, dy: -68, rot: -15 }, {}], expr: 'happy' },
            { t: .84, body: { rot: -4, dy: 1 }, head: { rot: -8, dy: 2 }, fists: [{ dx: -92, dy: -68, rot: -15 }, {}], expr: 'happy' },
            { t: .9, head: { rot: -3 }, fists: [{ dx: -40, dy: -10 }, {}] },                                 // 放手、關火
            { t: 1 } ],
          keysBack: [
            { t: 0 },
            { t: .08, body: { rot: 2 }, head: { rot: 3 }, fists: [{ dx: 30, dy: -40 }, {}] },
            { t: .14, body: { rot: 4 }, head: { rot: 6 }, fists: [{ dx: 46, dy: -112, rot: 10 }, {}] },
            { t: .2, body: { rot: 5, dy: 1 }, head: { rot: 8, dy: 2 }, fists: [{ dx: 46, dy: -112, rot: 10 }, {}] },
            { t: .84, body: { rot: 5, dy: 1 }, head: { rot: 8, dy: 2 }, fists: [{ dx: 46, dy: -112, rot: 10 }, {}] },
            { t: .9, body: { rot: 2 }, head: { rot: 3 }, fists: [{ dx: 30, dy: -40 }, {}] },
            { t: 1 } ],
          stir: { u0: .2, u1: .84, turns: 5, rx: 9, ry: 5 },
          // 爐子正前面那版的手會跑到身體後面，應該在頭前面（往前伸了，所以可能只看得到一點）
          // → 背面：往爐子伸的那隻手在這段標 fore（衣櫥背面的規矩：往前伸＝畫在身體和頭後面，只露出頭旁邊那一點）
          foreBack: [.1, .92],
          fire: [{ t: 0, v: 0 }, { t: .06, v: 0 }, { t: .1, v: 1 }, { t: .9, v: 1 }, { t: .94, v: 0 }, { t: 1, v: 0 }] };
        // 切菜：站砧板旁 → 拿起刀、另一手按住紅蘿蔔 → 一下一下切（chop：拿刀那隻上下剁）→ 刀放回砧板。
        // cut＝紅蘿蔔切了多少（檯面 opt.chop.cut），knifeHeld＝刀在手上那段（砧板上就不畫刀）。做完接著去爐子煮（由呼叫端串接）。
        ACTIONS.chopVeg = { name: '切菜', len: 6.0, view: 'side', keys: [
            { t: 0 },
            { t: .1, head: { rot: -4 }, fists: [{ dx: -54, dy: -20, rot: -8 }, {}] },                                         // 伸手拿刀
            { t: .17, body: { rot: -4, dy: 1 }, head: { rot: -9, dy: 2 }, fists: [{ dx: -58, dy: -26, rot: -12 }, { dx: -80, dy: -22 }], expr: 'calm' },   // 一手刀、一手按住紅蘿蔔
            { t: .5, body: { rot: -4, dy: 1 }, head: { rot: -9, dy: 2 }, fists: [{ dx: -62, dy: -26, rot: -12 }, { dx: -82, dy: -22 }], expr: 'happy' },
            { t: .84, body: { rot: -4, dy: 1 }, head: { rot: -9, dy: 2 }, fists: [{ dx: -66, dy: -26, rot: -12 }, { dx: -84, dy: -22 }], expr: 'happy' },
            { t: .9, head: { rot: -4 }, fists: [{ dx: -54, dy: -20, rot: -8 }, {}] },                                         // 刀放回砧板
            { t: 1, expr: 'happy' } ],
          keysBack: [
            { t: 0 },
            { t: .1, body: { rot: 2 }, head: { rot: 3 }, fists: [{ dx: 50, dy: -60 }, {}] },
            { t: .17, body: { rot: 4, dy: 1 }, head: { rot: 6, dy: 2 }, fists: [{ dx: 82, dy: -96, rot: 10 }, {}] },
            { t: .84, body: { rot: 4, dy: 1 }, head: { rot: 6, dy: 2 }, fists: [{ dx: 82, dy: -96, rot: 10 }, {}] },
            { t: .9, body: { rot: 2 }, head: { rot: 3 }, fists: [{ dx: 50, dy: -60 }, {}] },
            { t: 1 } ],
          foreBack: [.08, .92],
          chop: { u0: .18, u1: .83, hz: 2.6, amp: 10 },
          cut: [{ t: 0, v: 0 }, { t: .18, v: 0 }, { t: .83, v: 1 }, { t: 1, v: 1 }],
          knifeHeld: [.11, .89] };
        // 下鍋：站爐子前（spots.cook）、手裡一把紅蘿蔔片 → 舉到鍋子上面 → 手一翻倒進去（片片掉進鍋）→ 收手。
        //   handful＝手裡還有菜那段、drop＝掉下去那段、potVeg＝鍋裡有多少菜（檯面 opt.cook.veg）。之後接原本的煮東西。
        ACTIONS.toPot = { name: '下鍋', len: 3.2, view: 'side', keys: [
            { t: 0, fists: [{ dx: -30, dy: -28, rot: -10 }, {}] },
            { t: .2, head: { rot: -6 }, fists: [{ dx: -86, dy: -82, rot: -10 }, {}] },
            { t: .38, body: { rot: -4, dy: 1 }, head: { rot: -8, dy: 2 }, fists: [{ dx: -88, dy: -80, rot: -50 }, {}] },
            { t: .58, body: { rot: -4, dy: 1 }, head: { rot: -8, dy: 2 }, fists: [{ dx: -88, dy: -80, rot: -50 }, {}] },
            { t: .74, head: { rot: -3 }, fists: [{ dx: -36, dy: -12 }, {}], expr: 'happy' },
            { t: 1, expr: 'happy' } ],
          keysBack: [
            { t: 0, fists: [{ dx: 20, dy: -50 }, {}] },
            { t: .2, body: { rot: 4 }, head: { rot: 6 }, fists: [{ dx: 46, dy: -118, rot: 10 }, {}] },
            { t: .58, body: { rot: 4 }, head: { rot: 6 }, fists: [{ dx: 46, dy: -118, rot: 40 }, {}] },
            { t: .74, fists: [{ dx: 24, dy: -40 }, {}] },
            { t: 1 } ],
          foreBack: [.1, .76],
          handful: [0, .42], drop: [.36, .6],
          potVeg: [{ t: 0, v: 0 }, { t: .4, v: 0 }, { t: .6, v: 1 }, { t: 1, v: 1 }] };
        // 盛盤：站 spots.plate → 拿起湯杓 → 舀一杓 → 移到砧板那格的盤子上倒 → 再一杓 → 湯杓放回鍋裡 → 開心。
        //   ladleOut＝湯杓在手上那段（鍋裡不畫）、scoop＝杓子裡有菜那兩段、fill＝盤子滿多少、potVeg＝鍋裡還剩多少。
        ACTIONS.plateUp = { name: '盛盤', len: 5.6, view: 'side', keys: [
            { t: 0 },
            { t: .1, head: { rot: -6 }, fists: [{ dx: -92, dy: -68, rot: -15 }, {}] },                               // 握湯杓（跟煮東西同一個位置）
            { t: .18, body: { rot: -3 }, head: { rot: -8, dy: 2 }, fists: [{ dx: -92, dy: -80, rot: -10 }, {}] },    // 舀起來
            { t: .3, body: { rot: -5 }, head: { rot: -10, dy: 2 }, fists: [{ dx: -62, dy: -66, rot: -5 }, {}] },  // 移到盤子上（盤子在砧板那格）
            { t: .38, body: { rot: -5 }, head: { rot: -10, dy: 2 }, fists: [{ dx: -62, dy: -66, rot: 30 }, {}] }, // 倒
            { t: .48, body: { rot: -3 }, head: { rot: -8, dy: 2 }, fists: [{ dx: -92, dy: -80, rot: -10 }, {}] },   // 回鍋子再舀
            { t: .6, body: { rot: -5 }, head: { rot: -10, dy: 2 }, fists: [{ dx: -62, dy: -66, rot: -5 }, {}] },
            { t: .68, body: { rot: -5 }, head: { rot: -10, dy: 2 }, fists: [{ dx: -62, dy: -66, rot: 30 }, {}] },
            { t: .8, head: { rot: -6 }, fists: [{ dx: -92, dy: -68, rot: -15 }, {}] },                              // 湯杓放回鍋裡
            { t: .88, head: { rot: -2 }, fists: [{ dx: -30, dy: -8 }, {}], expr: 'beam' },
            { t: 1, expr: 'happy' } ],
          keysBack: [
            { t: 0 },
            { t: .1, body: { rot: 4 }, head: { rot: 6 }, fists: [{ dx: -153, dy: -112, rot: 10 }, {}] },
            { t: .3, body: { rot: -3 }, head: { rot: -4 }, fists: [{ dx: 33, dy: -164, rot: 0 }, {}] },
            { t: .38, body: { rot: -3 }, head: { rot: -4 }, fists: [{ dx: 33, dy: -164, rot: -30 }, {}] },
            { t: .48, body: { rot: 4 }, head: { rot: 6 }, fists: [{ dx: -153, dy: -112, rot: 10 }, {}] },
            { t: .6, body: { rot: -3 }, head: { rot: -4 }, fists: [{ dx: 33, dy: -164, rot: 0 }, {}] },
            { t: .68, body: { rot: -3 }, head: { rot: -4 }, fists: [{ dx: 33, dy: -164, rot: -30 }, {}] },
            { t: .8, body: { rot: 4 }, head: { rot: 6 }, fists: [{ dx: -153, dy: -112, rot: 10 }, {}] },
            { t: .88, expr: 'beam' },
            { t: 1 } ],
          foreBack: [.06, .84],
          ladleOut: [.14, .8], scoop: [[.16, .36], [.46, .66]],
          fill: [{ t: 0, v: 0 }, { t: .34, v: 0 }, { t: .4, v: .5 }, { t: .64, v: .5 }, { t: .7, v: 1 }, { t: 1, v: 1 }],
          potVeg: [{ t: 0, v: 1 }, { t: .16, v: 1 }, { t: .2, v: .55 }, { t: .46, v: .55 }, { t: .5, v: .12 }, { t: 1, v: .12 }] };
        // 泡咖啡／熱茶：站熱水壺前 → 伸手沖熱水（檯面出現奶油白馬克杯冒熱氣）→ 端起來小口啜飲暖呼呼（STAY 循環喝）→ 放下滿意微笑。
        ACTIONS.brewDrink = { name: '泡咖啡', len: 7.0, view: 'side', keys: [
            { t: 0 },
            { t: .12, head: { rot: -4 }, fists: [{ dx: -64, dy: -28, rot: -12 }, {}] },                                        // 伸手去沖熱水
            { t: .22, body: { rot: -3, dy: 1 }, head: { rot: -7, dy: 2 }, fists: [{ dx: -68, dy: -36, rot: -20 }, {}], expr: 'calm' },
            { t: .36, body: { rot: -2, dy: 1 }, head: { rot: -6, dy: 1 }, fists: [{ dx: -62, dy: -26, rot: -10 }, {}], expr: 'happy' },
            { t: .42, head: { rot: -4 }, fists: [{ dx: -44, dy: -22 }, {}], expr: 'happy' },                                   // 端起馬克杯
            { t: .48, head: { rot: -3 }, fists: [{}, { dx: -14, dy: -8 }], expr: 'happy' },                                    // 捧著熱飲聞香
            { t: .58, body: { rot: 2 }, head: { rot: 4, dy: -1 }, fists: [{}, { dx: -16, dy: -10 }], expr: 'beam' },           // 小口啜飲
            { t: .68, body: { rot: 0 }, head: { rot: -2 }, fists: [{}, { dx: -12, dy: -8 }], expr: 'hum' },                    // 暖呼呼哼歌
            { t: .78, head: { rot: -3 }, fists: [{}, { dx: -14, dy: -8 }], expr: 'happy' },                                    // 接回 .48 循環
            { t: .86, head: { rot: -2 }, fists: [{ dx: -42, dy: -18 }, {}], expr: 'happy' },                                   // 放下杯子
            { t: 1, expr: 'happy' } ],
          keysBack: [
            { t: 0 },
            { t: .14, body: { rot: 2 }, head: { rot: 3 }, fists: [{ dx: 34, dy: -76 }, {}] },
            { t: .36, body: { rot: 3, dy: 1 }, head: { rot: 4, dy: 2 }, fists: [{ dx: 38, dy: -82 }, {}] },
            { t: .48, body: { rot: 0 }, head: { rot: -2 }, fists: [{ dx: 24, dy: -52 }, {}] },
            { t: .58, body: { rot: -2 }, head: { rot: 4, dy: -2 }, fists: [{ dx: 18, dy: -66 }, {}] },
            { t: .78, body: { rot: 0 }, head: { rot: -2 }, fists: [{ dx: 24, dy: -52 }, {}] },
            { t: .88, body: { rot: 1 }, fists: [{ dx: 30, dy: -60 }, {}] },
            { t: 1 } ],
          foreBack: [.08, .88],
          toMouth: [{ t: 0, v: 0 }, { t: .40, v: 0 }, { t: .48, v: .72 }, { t: .58, v: 1 }, { t: .68, v: .68 }, { t: .78, v: .72 }, { t: .86, v: 0 }, { t: 1, v: 0 }],
          mouthOff: [-14, 24],
          mugHeld: [.40, .86] };
        // 站在飲水機前用保特瓶喝水：瓶子湊到出水口裝水 → 舉到嘴邊仰頭喝 → 放下。站姿、手的軌道照 brewDrink；瓶子由下面的 addDecorator 畫
        //   bottleRot＝瓶身轉幾成（1＝側面瓶口朝嘴、瓶底朝上），bottleWater＝瓶裡水位，pour＝出水口有水柱的那段
        ACTIONS.drinkBottle = { name: '喝保特瓶水', len: 6.0, view: 'side', keys: [
            { t: 0 },
            { t: .10, body: { rot: -4, dy: 1 }, head: { rot: -5 }, fists: [{ dx: -66, dy: 30, rot: -6 }, {}], expr: 'calm' },
            { t: .30, body: { rot: -4, dy: 1 }, head: { rot: -5 }, fists: [{ dx: -66, dy: 30, rot: -6 }, {}], expr: 'calm' },
            { t: .38, body: { rot: -1 }, head: { rot: 0 }, fists: [{ dx: -34, dy: -26 }, {}], expr: 'happy' },
            { t: .48, body: { rot: 3 }, head: { rot: 9 }, fists: [{ dx: -30, dy: -30 }, {}], expr: 'calm' },
            { t: .60, body: { rot: 3 }, head: { rot: 11, dy: .6 }, fists: [{ dx: -30, dy: -30 }, {}], expr: 'calm' },
            { t: .72, body: { rot: 3 }, head: { rot: 9 }, fists: [{ dx: -30, dy: -30 }, {}], expr: 'calm' },
            { t: .82, body: { rot: 0 }, head: { rot: 0 }, fists: [{ dx: -20, dy: -12 }, {}], expr: 'beam' },
            { t: .92, fists: [{ dx: -12, dy: -6 }, {}], expr: 'happy' },
            { t: 1, expr: 'happy' } ],
          keysBack: [
            { t: 0 },
            { t: .10, body: { rot: 2, dy: 1 }, head: { rot: 2 }, fists: [{ dx: 30, dy: -40 }, {}] },
            { t: .30, body: { rot: 2, dy: 1 }, head: { rot: 2 }, fists: [{ dx: 30, dy: -40 }, {}] },
            { t: .38, fists: [{ dx: 26, dy: -62 }, {}] },
            { t: .48, head: { dy: 2 }, fists: [{ dx: 56, dy: -120 }, {}] },
            { t: .72, head: { dy: 2 }, fists: [{ dx: 56, dy: -120 }, {}] },
            { t: .84, fists: [{ dx: 18, dy: -40 }, {}] },
            { t: 1 } ],
          foreBack: [.08, .86],
          toMouth: [{ t: 0, v: 0 }, { t: .38, v: 0 }, { t: .48, v: 1 }, { t: .72, v: 1 }, { t: .82, v: 0 }, { t: 1, v: 0 }],
          mouthOff: [-45, -45],
          bottleRot: [{ t: 0, v: 0 }, { t: .38, v: 0 }, { t: .48, v: 1 }, { t: .72, v: 1 }, { t: .82, v: 0 }, { t: 1, v: 0 }],
          bottleWater: [{ t: 0, v: .3 }, { t: .12, v: .3 }, { t: .30, v: .92 }, { t: .48, v: .92 }, { t: .72, v: .5 }, { t: 1, v: .5 }],
          pour: [.12, .30] };
        // 洗碗收拾：站流理台水槽前 → 伸手開水龍頭 → 捧著瓷盤拿黃色菜瓜布畫圈刷洗（水槽起泡泡＋手邊飄泡泡、邊洗邊哼歌）→ 沖水閃亮微笑 → 關水甩手滿意大笑。
        ACTIONS.washDishes = { name: '洗碗收拾', len: 7.5, view: 'side', keys: [
            { t: 0 },
            { t: .10, head: { rot: -4 }, fists: [{ dx: -68, dy: -28, rot: -14 }, {}] },                                        // 伸手開水龍頭
            { t: .18, body: { rot: -3, dy: 1 }, head: { rot: -7, dy: 2 }, fists: [{ dx: -52, dy: -16, rot: -6 }, { dx: -36, dy: -14 }], expr: 'calm' },   // 拿盤子與菜瓜布開刷（STAY 起點）
            { t: .34, body: { rot: -4, dy: 2 }, head: { rot: -8, dy: 2 }, fists: [{ dx: -56, dy: -20, rot: -10 }, { dx: -38, dy: -16 }], expr: 'calm' },  // 畫圈刷洗起泡泡
            { t: .50, body: { rot: -2, dy: 1 }, head: { rot: -5, dy: 1 }, fists: [{ dx: -54, dy: -18, rot: -8 }, { dx: -36, dy: -14 }], expr: 'hum' },    // 邊洗邊哼歌
            { t: .64, body: { rot: -3, dy: 1 }, head: { rot: -4, dy: 1 }, fists: [{ dx: -50, dy: -22, rot: -12 }, { dx: -34, dy: -16 }], expr: 'happy' }, // 沖水亮晶晶
            { t: .72, body: { rot: -3, dy: 1 }, head: { rot: -7, dy: 2 }, fists: [{ dx: -52, dy: -16, rot: -6 }, { dx: -36, dy: -14 }], expr: 'calm' },   // 接回 .18 循環
            { t: .80, head: { rot: -4 }, fists: [{ dx: -68, dy: -28, rot: -14 }, {}], expr: 'happy' },                        // 關水龍頭
            { t: .88, body: { rot: 1 }, head: { rot: -2 }, fists: [{ dx: -24, dy: 6 }, { dx: -16, dy: 6 }], expr: 'happy' },  // 甩甩水珠
            { t: .96, head: { rot: 3 }, expr: 'beam' },                                                                       // 收拾完滿意大笑
            { t: 1, expr: 'happy' } ],
          keysBack: [
            { t: 0 },
            { t: .10, body: { rot: 2 }, head: { rot: 3 }, fists: [{ dx: 34, dy: -74 }, {}] },
            { t: .18, body: { rot: -2, dy: 1 }, head: { rot: -3, dy: 2 }, fists: [{ dx: 26, dy: -62 }, { dx: -20, dy: -56 }] },
            { t: .36, body: { rot: 3, dy: 1 }, head: { rot: 4, dy: 2 }, fists: [{ dx: 32, dy: -66 }, { dx: -16, dy: -60 }] },
            { t: .54, body: { rot: -3, dy: 1 }, head: { rot: -4, dy: 1 }, fists: [{ dx: 24, dy: -60 }, { dx: -22, dy: -58 }] },
            { t: .72, body: { rot: -2, dy: 1 }, head: { rot: -3, dy: 2 }, fists: [{ dx: 26, dy: -62 }, { dx: -20, dy: -56 }] },
            { t: .82, body: { rot: 2 }, fists: [{ dx: 34, dy: -74 }, {}] },
            { t: .92, body: { rot: 0 }, head: { rot: 2 }, expr: 'beam' },
            { t: 1 } ],
          backBoth: true, foreBoth: [.08, .84],
          stir: { u0: .18, u1: .68, turns: 6, rx: 8, ry: 5 },
          water: [{ t: 0, v: 0 }, { t: .09, v: 0 }, { t: .14, v: 1 }, { t: .78, v: 1 }, { t: .83, v: 0 }, { t: 1, v: 0 }],
          suds: [{ t: 0, v: 0 }, { t: .18, v: 0 }, { t: .26, v: 1 }, { t: .70, v: 1 }, { t: .80, v: 0 }, { t: 1, v: 0 }],
          dishHeld: [.16, .74],
          shake: { u0: .84, u1: .92, hz: 6, amp: 6 } };
        // 坐餐椅：走到椅子前面 → 跳上去（落座壓一下）→ 兩手放桌上、坐著呼吸、開心 → 手收回大腿 → 跳下來 → 走開。
        // 身體用衣櫥本來的坐姿（p.sit，跟「坐下（側面）」同一套）、只是不畫衣櫥自帶的椅子；手放桌上的位置借衣櫥「坐在桌前」那格（tableSpot）。
        //   sit＝坐了多少、hands＝手放桌上多少、land＝落座壓一下那段；人站哪／多高照 actionSeat。

        // 手沿用開冰箱、仰喝、沖泡及刷洗的關鍵格。移動、入座、離座由房間串接。
        var bottle = ACTIONS.drinkBottle, snack = ACTIONS.eatSnack, brew = ACTIONS.brewDrink;
        function fridgeKeys(k) {
            var reach = snack[k].filter(function (v) { return v.t <= .30; });
            return reach.concat(bottle[k].filter(function (v) { return v.t >= .38 && v.t <= .72; }),
                reach.slice().reverse().map(function (v) { return Object.assign({}, v, { t: 1 - v.t * .8 }); }));
        }
        ACTIONS.fridgeSip = Object.assign({}, bottle, { name: '開冰箱拿瓶喝水', len: 8,
            mouthOff: [-49,-44], keys: fridgeKeys('keys'), keysBack: fridgeKeys('keysBack'), pour: null,
            door: [{t:0,v:0},{t:.10,v:0},{t:.22,v:1},{t:.30,v:1},{t:.39,v:0},{t:.72,v:0},{t:.81,v:1},{t:.89,v:1},{t:1,v:0}],
            move: [{t:0,v:0},{t:.20,v:0},{t:.26,v:1},{t:.38,v:0},{t:.73,v:0},{t:.81,v:1},{t:.88,v:0},{t:1,v:0}],
            bottleWater: [{t:0,v:.92},{t:.48,v:.92},{t:.72,v:.45},{t:1,v:.45}] });
        ACTIONS.pourWater = Object.assign({}, brew, { name: '倒水喝', mugHeld: null, cup: [.4,.87], waterCup: true, mouthOff: [15,38] });
        ACTIONS.fillCup = Object.assign({}, ACTIONS.pourWater, { name: '飲水機接水喝', cup: [.05,.92],keysBack:brew.keysBack.map(function(q){
            return q.t===.14 || q.t===.36 ? Object.assign({},q,{fists:[{dx:31,dy:-3},{}]}) : q;
        }) });
        ACTIONS.takeCoffee = { name: '沖好端起', len: 3.1, view: 'side',
            keys: brew.keys.slice(0,5).map(function (q) { return Object.assign({},q,{ t:q.t/.42 }); }),
            keysBack: brew.keysBack.slice(0,3).map(function (q) { return Object.assign({},q,{ t:q.t/.36 }); }),
            foreBack: [.15,1], cup: [.945,1] };
        ACTIONS.sipCoffee = { name: '坐著喝咖啡', len: 5, view:'side', cup:[0,1], sit:[{t:0,v:1},{t:1,v:1}],
            keys: [{t:0,fists:[{dx:-36,dy:-19},{}]}, {t:.34,head:{rot:4},expr:'happy'}, {t:.55,head:{rot:2},expr:'hum'}, {t:.76,head:{rot:5},expr:'happy'}, {t:1,fists:[{dx:-36,dy:-19},{}]}],
            keysBack: [{t:0,fists:[{dx:38,dy:-34},{}]}, {t:.34,fists:[{dx:54,dy:-74},{}]}, {t:.55,fists:[{dx:44,dy:-40},{}]}, {t:.76,fists:[{dx:54,dy:-74},{}]}, {t:1,fists:[{dx:38,dy:-34},{}]}],
            toMouth:[{t:0,v:0},{t:.34,v:1},{t:.55,v:.5},{t:.76,v:1},{t:1,v:0}], mouthOff:[27,54] };
        ACTIONS.dropDish = { name:'放入水槽', len:1.7, view:'side',
            keys:[{t:0,fists:[{dx:-41,dy:-29},{}]}, {t:.48,body:{rot:-4},head:{rot:-5},fists:[{dx:-69,dy:-10},{}]}, {t:1}],
            keysBack:[{t:0,fists:[{dx:21,dy:-46},{}]}, {t:.48,fists:[{dx:39,dy:-58},{}]}, {t:1}],foreBack:[0,.65] };
        ACTIONS.rinseCup = Object.assign({}, ACTIONS.washDishes, {name:'洗杯子',len:4.3,dishHeld:null,cup:[0,.8]});
        // 工坊的正背共用同一份軌道。正面啜飲時，讓握杯手收向這位角色的嘴。
        RF.kitchenMotion = function(c,id,view,hand) {
            var k=RF.installAction(c,id,{hand:hand}), A=ACTIONS[id], M=c.M;
            if (view==='back' && ['dropDish','washDishes','rinseCup','takeCoffee','pourWater'].includes(id)) {
                var rear=k+'_atCounter';
                if (!M.MOTIONS[rear]) M.MOTIONS[rear]=Object.assign({},M.MOTIONS[k],{at:function(t){
                    var p=M.MOTIONS[k].at(t), u=t/A.len;
                    var w=Math.min(1,u*8,(1-u)*7), both=id==='washDishes' || id==='rinseCup';
                    p.fists.forEach(function(f,i){
                        if (both || i===(hand>0?0:1)) f.y-=w*(id==='dropDish'?80:62);
                    });
                    return p;
                }});
                return rear;
            }
            if (view!=='front' || !A.toMouth) return k;
            var front=k+'_sipFront';
            if (!M.MOTIONS[front]) M.MOTIONS[front]=Object.assign({},M.MOTIONS[k],{at:function(t){
                var p=M.MOTIONS[k].at(t), w=_trk(A,'toMouth',t/A.len), m=M.mouthAt('front',p), f=p.fists[0];
                f.fore=false;
                f.x+=(m.x-(id==='fridgeSip'?46:36)-f.x)*w;
                f.y+=(m.y+(id==='fridgeSip'?-45:24)-f.y)*w;
                return p;
            }});
            return front;
        };
        function kitchenCup(water) {
            return '<g class="rf-kitchen-cup" stroke="#895947" stroke-width="2.5"><path d="M13 -9 Q36 -11 28 6 Q24 12 12 10" fill="none" stroke-width="5"/><rect x="-19" y="-18" width="38" height="37" rx="8" fill="#ed9984"/><path d="M-17 2h34" stroke="#fff1d7" stroke-width="7"/><ellipse cy="-15" rx="17" ry="5" fill="'+(water?'#96deed':'#73442c')+'"/></g>';
        }
        RF.addDecorator(function(c,id,t,svg,view,extra) {
            var A = ACTIONS[id], u = A ? t/A.len : 0, dish = id === 'dropDish' && u <= .5;
            var scrub = id === 'washDishes' && view !== 'side' && _inR(A.dishHeld,u);
            if (scrub) dish=true;
            if (!dish && id !== 'seatCup' && !(A && _inR(A.cup,u))) return svg;
            var fa = _fistAt(svg,view,(extra || {}).hand || 1); if (!fa) return svg;
            var prop = dish ? '<ellipse cx="-26" cy="-9" rx="41" ry="12" fill="#fffbf0" stroke="#9a9388" stroke-width="3"/><ellipse cx="-26" cy="-9" rx="28" ry="7" fill="#dbe5ed"/>' :
                '<g transform="translate('+(view==='front'?34:-34)+' -7)'+(view==='front'?' scale(-1 1)':'')+'">'+kitchenCup(A && A.waterCup)+'</g>';
            if (view==='side' && A && A.cup && A.toMouth) prop='<g transform="translate(0 '+_f(-14*_trk(A,'toMouth',u))+')">'+prop+'</g>';
            if (scrub) prop += '<g fill="#e0f6ff" stroke="#65add6" stroke-width="2"><circle cx="-44" cy="-26" r="9"/><circle cx="-30" cy="-33" r="6"/></g>';
            if (id === 'fillCup' && u > .14 && u < .36) prop += '<path d="M'+(view==='front'?34:-34)+' -60v36" stroke="#94def9" stroke-width="5" stroke-linecap="round"/>';
            return svg.slice(0,fa.at)+'<g class="rf-kitchen-hand" transform="translate('+fa.x+' '+fa.y+')'+fa.flip+'">'+prop+'</g>'+svg.slice(fa.at);
        });

        ACTIONS.sitChair = { name: '坐餐椅', len: 7.0, view: 'side', keys: [
            { t: 0 },
            { t: .3 },
            { t: .36, head: { rot: -3 }, expr: 'happy' },
            { t: .72, head: { rot: -3 }, expr: 'happy' },
            { t: .78 },
            { t: 1 } ],
          sit: [{ t: 0, v: 0 }, { t: .16, v: 0 }, { t: .25, v: 1 }, { t: .8, v: 1 }, { t: .88, v: 0 }, { t: 1, v: 0 }],
          hands: [{ t: 0, v: 0 }, { t: .3, v: 0 }, { t: .36, v: 1 }, { t: .72, v: 1 }, { t: .78, v: 0 }, { t: 1, v: 0 }],
          land: [.25, .3],
          move: [{ t: 0, v: 0 }, { t: .14, v: 1 }, { t: .88, v: 1 }, { t: 1, v: 0 }] };
        // 打包倒垃圾：站垃圾桶前 → 踩踏板掀蓋 → 彎腰伸手把綁好的白色垃圾袋拎起來 → 鬆腳蓋上蓋子 → 拎著袋子滿意微笑。
        ACTIONS.trashOut = { name: '倒垃圾', len: 4.5, view: 'side', keys: [
            { t: 0 },
            { t: .14, head: { rot: -5 }, fists: [{ dx: -16, dy: 4 }, {}] },                                                   // 踩踏板、蓋子彈開
            { t: .30, body: { rot: -9, dy: 6 }, head: { rot: -14, dy: 6 }, fists: [{ dx: -68, dy: 30, rot: 14 }, {}] },       // 彎腰伸手抓垃圾袋
            { t: .40, body: { rot: -9, dy: 6 }, head: { rot: -14, dy: 6 }, fists: [{ dx: -68, dy: 28, rot: 14 }, {}] },       // 抓緊拎起來
            { t: .56, body: { rot: 1, dy: -1 }, head: { rot: -2 }, fists: [{ dx: -42, dy: -4, rot: -4 }, {}] },               // 起身拎起鼓鼓的垃圾袋
            { t: .72, body: { rot: 0 }, head: { rot: 2 }, fists: [{ dx: -36, dy: 2 }, {}], expr: 'happy' },                   // 蓋子闔上、滿意微笑
            { t: .92, head: { rot: 2 }, fists: [{ dx: -36, dy: 2 }, {}], expr: 'happy' },
            { t: 1 } ],
          keysBack: [
            { t: 0 },
            { t: .14, body: { dy: 2 } },
            { t: .34, body: { dy: 7 }, head: { dy: 6 }, fists: [{ dx: 26, dy: -12 }, {}] },
            { t: .56, body: { dy: 0 }, fists: [{ dx: 28, dy: 4 }, {}] },
            { t: .85, expr: 'happy' },
            { t: 1 } ],
          lid: [{ t: 0, v: 0 }, { t: .10, v: 0 }, { t: .20, v: 1 }, { t: .56, v: 1 }, { t: .66, v: 0 }, { t: 1, v: 0 }],
          bagHeld: [.38, .94] };
    // 家具那邊這一刻要畫成什麼（爐火、湯杓、蒸氣），給 kitchenCounter({cook}) 直接用
    function actionCook(id, t) {
        var A = ACTIONS[id]; if (!A) return null;
        var u = Math.max(0, Math.min(1, t / A.len)), st = actionStir(id, t);
        return { fire: A.fire ? _sampleOnce(A.fire, u, function (k) { return k.v; }) : 0, stir: st == null ? null : -0.9 + st, steam: t };
    }
    // 泡咖啡／熱茶這一刻檯面要畫什麼：沖泡期間熱水壺旁放馬克杯＋冒熱氣，端起來後消失
    function actionBrew(id, t) {
        var A = ACTIONS[id]; if (!A) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { brew: u >= 0.12 && u < 0.42 ? { mug: true, pour: u >= 0.16 && u <= 0.38 ? 1 : 0, t: t } : null };
    }
    // 切菜這一刻砧板要畫什麼：紅蘿蔔切了多少、刀在不在砧板上 → 直接丟 kitchenCounter(room, actionChop(id,t))
    function actionChop(id, t) {
        var A = ACTIONS[id]; if (!A) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { chop: { cut: A.cut ? _sampleOnce(A.cut, u, function (k) { return k.v; }) : 0, knife: !(A.knifeHeld && u >= A.knifeHeld[0] && u <= A.knifeHeld[1]), t: t } };
    }
    // 洗碗收拾這一刻水槽要畫什麼：水龍頭出水＋水槽起泡泡 → 直接丟 kitchenCounter(room, actionWash(id,t))
    function actionWash(id, t) {
        var A = ACTIONS[id]; if (!A) return {};
        var u = Math.max(0, Math.min(1, t / A.len)), sm = function (k) { return k.v; };
        var wa = A.water ? _sampleOnce(A.water, u, sm) : 0, sd = A.suds ? _sampleOnce(A.suds, u, sm) : 0;
        return (wa > 0.01 || sd > 0.01) ? { wash: { water: wa, suds: sd } } : {};
    }

    // 接到 ROOM_FURNITURE 上
    RF.fridge = fridge;
    RF.kitchenCounter = kitchenCounter;
    RF.diningTable = diningTable;
    RF.diningChair = diningChair;
    RF.trashBin = trashBin;
    RF.islandCart = islandCart;
    RF.actionTrash = actionTrash;
    RF.actionCook = actionCook;
    RF.actionBrew = actionBrew;
    RF.actionWash = actionWash;
    RF.actionChop = actionChop;
    // 下鍋／盛盤這一刻爐子要畫什麼 → kitchenCounter(room, {cook, plate})
    function _trk(A, k, u) { return A[k] ? _sampleOnce(A[k], u, function (q) { return q.v; }) : 0; }
    function _inR(r, u) { return r && u >= r[0] && u <= r[1]; }
    RF.actionToPot = function (id, t) {
        var A = ACTIONS[id]; if (!A) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { cook: { fire: 0, stir: null, veg: _trk(A, 'potVeg', u) } };
    };
    RF.actionPlate = function (id, t) {
        var A = ACTIONS[id]; if (!A) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { cook: { fire: 0, stir: null, veg: _trk(A, 'potVeg', u), ladleOut: _inR(A.ladleOut, u), steam: t }, plate: { fill: _trk(A, 'fill', u), t: t } };
    };
    // 手上的東西：下鍋那把紅蘿蔔片、盛盤的湯杓。側面＝近手 fist-left；背面＝照 hand（>0 fist-right、<0 fist-left，同切菜拿刀）
    function _fistAt(svg, view, hand) {
        var nm = view === 'back' && hand > 0 ? 'fist-right' : 'fist-left', at = svg.indexOf('<g data-mochi="' + nm + '"');
        if (at < 0) return null;
        var j = svg.indexOf('translate(', at), k = svg.indexOf(')', j);
        if (j < 0 || j > at + 80) return null;
        var xy = svg.slice(j + 10, k).split(/[ ,]+/);
        return { at: at, x: +xy[0], y: +xy[1], flip: view === 'back' && hand > 0 ? ' scale(-1 1)' : '' };
    }
    function _slice(x, y, r) { return '<ellipse cx="' + _f(x) + '" cy="' + _f(y) + '" rx="' + _f(r) + '" ry="' + _f(r * 0.62) + '" fill="#f6a15a" stroke="#a5521c" stroke-width="1.8"/>'; }
    RF.addDecorator(function (c, id, t, svg, view, extra) {
        if ((id !== 'toPot' && id !== 'plateUp') || (view !== 'side' && view !== 'back')) return svg;
        var A = ACTIONS[id], u = Math.max(0, Math.min(0.9999, t / A.len)), fa = _fistAt(svg, view, (extra || {}).hand || 1);
        if (!fa) return svg;
        var s = '';
        if (id === 'toPot') {
            if (_inR(A.handful, u)) s += [[-8, -6], [2, -10], [-14, 2], [6, -2]].map(function (q) { return _slice(q[0] - 16, q[1], 7); }).join('');
            if (_inR(A.drop, u) && view === 'side') {   // 一片一片往下掉（背面鍋子被頭擋住，掉的片會畫到櫃門上，不畫）
                var dp = (u - A.drop[0]) / (A.drop[1] - A.drop[0]);
                [0, .18, .36, .54].forEach(function (d0, i) { var f = Math.max(0, Math.min(1, (dp - d0) / 0.45)); if (f > 0 && f < 1) s += _slice(-22 + i * 5, 8 + f * 46, 6.5); });
            }
        } else if (_inR(A.ladleOut, u)) {   // 湯杓：木柄從拳頭往前下斜、杓子在下面（舀到菜那段杓子裡有菜）
            s += '<path d="M 4 -4 L -24 34" stroke="#8a5a34" stroke-width="7" stroke-linecap="round"/><path d="M 4 -4 L -24 34" stroke="#c98e58" stroke-width="3.6" stroke-linecap="round"/>';
            s += '<ellipse cx="-27" cy="40" rx="12" ry="7" fill="#f6efe2" stroke="#7b6a58" stroke-width="2.4"/>';
            if (A.scoop.some(function (r) { return _inR(r, u); })) s += '<ellipse cx="-27" cy="37" rx="9" ry="4.6" fill="#e9a04c"/>' + _slice(-30, 35, 4.6) + _slice(-23, 37, 4);
        }
        if (!s) return svg;
        return svg.slice(0, fa.at) + '<g class="rf-' + id + '-held" transform="translate(' + _f(fa.x) + ' ' + _f(fa.y) + ')' + fa.flip + '">' + s + '</g>' + svg.slice(fa.at);
    });
    // 端去餐桌吃：小人用衣櫥現成的端盤（tray／trayWalk）和叉子吃一口（biteFork），這裡只換手上的東西：
    //   carryPlate＝托盤上那組杯碟換成一盤菜（照杯碟那張碟子的位置和大小畫）；eatMeal＝叉子上那塊蛋糕染成紅蘿蔔色
    function _gAttr(src, attr) {   // 找 <g attr…> 整組（照 <g>／</g> 配對），回傳 [開頭, 結尾]
        var idx = src.indexOf('<g ' + attr); if (idx < 0) return null;
        var dep = 1, k = src.indexOf('>', idx) + 1;
        while (dep > 0 && k < src.length) {
            var o = src.indexOf('<g', k), cz = src.indexOf('</g>', k); if (cz < 0) return null;
            if (o >= 0 && o < cz) { dep++; k = o + 2; } else { dep--; k = cz + 4; }
        }
        return [idx, k];
    }
    function _dishOnTray(grp, id) {
        var m = /\sd="([^"]+)"/.exec(grp); if (!m) return '';
        var n = (m[1].match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number), xs = [], ys = [];
        for (var i = 0; i + 1 < n.length; i += 2) { xs.push(n[i]); ys.push(n[i + 1]); }
        var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
        var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2 * 1.06, ry = Math.max(4, (y1 - y0) / 2 * 1.2);
        var g = '<g data-prop="meal-plate-tray">';
        g += '<ellipse cx="' + _f(cx) + '" cy="' + _f(cy + ry * 0.35) + '" rx="' + _f(rx) + '" ry="' + _f(ry) + '" fill="#d9d2c4"/>';
        g += '<ellipse cx="' + _f(cx) + '" cy="' + _f(cy) + '" rx="' + _f(rx) + '" ry="' + _f(ry) + '" fill="#fbf8f1" stroke="#b9a98f" stroke-width="2"/>';
        g += '<ellipse cx="' + _f(cx) + '" cy="' + _f(cy) + '" rx="' + _f(rx * 0.7) + '" ry="' + _f(ry * 0.62) + '" fill="none" stroke="#7cb4e0" stroke-width="1.6" opacity="0.8"/>';
        if (id === 'carryEmpty') return g + '</g>';
        if (id === 'carryCup') return g + '<g transform="translate(' + cx + ' ' + (cy - 17) + ')">' + kitchenCup(false) + '</g></g>';
        g += '<path d="M ' + _f(cx - rx * 0.6) + ' ' + _f(cy) + ' Q ' + _f(cx - rx * 0.5) + ' ' + _f(cy - ry * 2.2) + ' ' + _f(cx) + ' ' + _f(cy - ry * 2.3) + ' Q ' + _f(cx + rx * 0.5) + ' ' + _f(cy - ry * 2.2) + ' ' + _f(cx + rx * 0.6) + ' ' + _f(cy) + ' Q ' + _f(cx) + ' ' + _f(cy + ry * 0.55) + ' ' + _f(cx - rx * 0.6) + ' ' + _f(cy) + ' Z" fill="#e9a04c" stroke="#b7742f" stroke-width="1.6"/>';
        [[-0.32, -0.9], [0.05, -1.55], [0.34, -0.8], [-0.08, -0.45], [0.2, -1.2]].forEach(function (q) { g += _slice(cx + q[0] * rx, cy + q[1] * ry, Math.max(4, rx * 0.15)); });
        [[-0.18, -1.3], [0.3, -0.35], [-0.42, -0.4]].forEach(function (q) { g += '<circle cx="' + _f(cx + q[0] * rx) + '" cy="' + _f(cy + q[1] * ry) + '" r="' + _f(Math.max(1.6, rx * 0.05)) + '" fill="#6fb35a"/>'; });
        return g + '</g>';
    }
    // 📦 手上改拿紙箱（carryBox）或外賣紙袋（carryBag）：衣櫥端盤那隻手的托盤和杯碟整組拿掉，換成放在掌心上的東西。
    //   座標＝拳頭自己的座標，掌心在 y≈-16；托盤三個面向的中心各不一樣，東西往掌心靠一點才不會懸在外面
    var LOAD_AT = { front: [6, -16], side: [34, -14], back: [-11, -16] };
    function _loadInHand(id, v) {
        var at = LOAD_AT[v] || LOAD_AT.front, g = '<g data-prop="' + id + '" transform="translate(' + at[0] + ' ' + at[1] + ')" stroke-linejoin="round" stroke-linecap="round">', L = ' stroke="#8a5a35" stroke-width="2.4"';
        if (id === 'carryBox') return g + '<path d="M-50 -56 L-40 -70 L40 -70 L50 -56 Z" fill="#edcb98"' + L + '/><path d="M-50 -56 H50 V-4 Q50 0 46 0 H-46 Q-50 0 -50 -4 Z" fill="#dcae74"' + L + '/>'
            + '<path d="M-48 -8 H48 V-4 Q48 -1.5 45 -1.5 H-45 Q-48 -1.5 -48 -4 Z" fill="#c99659"/><path d="M-8 -69 L8 -69 L9 -56 V-38 L4.5 -41 L0 -38 L-4.5 -41 L-9 -38 V-56 Z" fill="#f7e6c4" stroke="#c99a62" stroke-width="1.4"/><path d="M22 -27 H38 M22 -20 H33" fill="none" stroke="#a8733f" stroke-width="2.2"/></g>';
        return g + '<path d="M-14 -68 C-14 -86 14 -86 14 -68" fill="none" stroke="#a8733f" stroke-width="3"/><path d="M-33 -66 H33 L37 -4 Q37 0 33 0 H-33 Q-37 0 -37 -4 Z" fill="#e6c08a"' + L + '/><path d="M20 -65 H33 L37 -4 Q37 -1 33 -1 H23 Z" fill="#d1a266"/>'
            + '<path d="M-33 -66 H33 L33.8 -53 H-33.8 Z" fill="#f2d8ab" stroke="#8a5a35" stroke-width="1.8"/><circle cx="-4" cy="-29" r="12" fill="#fff6e2" stroke="#d98a5a" stroke-width="2"/><path d="M-11 -28 H3 Q2 -20 -4 -20 Q-10 -20 -11 -28 Z" fill="#e58a5c"/><path d="M-7 -32 Q-9 -35 -7 -38 M-1 -32 Q-3 -35 -1 -38" fill="none" stroke="#e58a5c" stroke-width="1.8"/></g>';
    }
    RF.addDecorator(function (c, id, t, svg, view, extra) {
        if (id === 'carryBox' || id === 'carryBag') {
            var cs = _gAttr(svg, 'data-prop="cup-saucer-'); if (cs) svg = svg.slice(0, cs[0]) + svg.slice(cs[1]);
            var tr = _gAttr(svg, 'data-prop="tray-'); return tr ? svg.slice(0, tr[0]) + _loadInHand(id, view) + svg.slice(tr[1]) : svg;
        }
        if (id === 'carryPlate' || id === 'carryEmpty' || id === 'carryCup') {
            var r = _gAttr(svg, 'data-prop="cup-saucer-'); if (!r) return svg;
            return svg.slice(0, r[0]) + _dishOnTray(svg.slice(r[0], r[1]), id) + svg.slice(r[1]);
        }
        if (id === 'eatMeal') {
            var q = _gAttr(svg, 'data-prop="eat-prop-fork-cake-'); if (!q) return svg;
            var MAP = { '#f6dfa7': '#f6a15a', '#e9cb8a': '#e0843d', '#fff8e7': '#ffc488', '#c3a475': '#a5521c' };
            return svg.slice(0, q[0]) + svg.slice(q[0], q[1]).replace(/#(f6dfa7|e9cb8a|fff8e7|c3a475)/gi, function (h) { return MAP[h.toLowerCase()]; }) + svg.slice(q[1]);
        }
        if (id === 'eatLap') return _lapPlate(svg, extra && extra.fill != null ? extra.fill : 1);
        return svg;
    });
    // 🛋 端盤坐沙發吃（習慣差版，12-14）：衣櫥「叉子吃一口」「坐在桌前」那幾格自己帶書咖的桌椅和蛋糕盤 → 桌椅拿掉、只留那個盤子
    //   （盤子在胸前、叉子點得到＝端著吃），盤子裡換成這盤菜；fill＝還剩幾成（0～1，吃一口少一份，跟餐桌那盤同一套）
    function _lapPlate(svg, fill) {
        var cut = function (s, attr) { var r; while ((r = _gAttr(s, attr))) s = s.slice(0, r[0]) + s.slice(r[1]); return s; };
        var pr = _gAttr(svg, 'data-mochi="plate"'), pl = '';
        if (pr) { var grp = svg.slice(pr[0], pr[1]), open = grp.slice(0, grp.indexOf('>') + 1); pl = open + '<g transform="translate(0 -4) scale(1.5) translate(0 4)">' + _lapDish(fill) + '</g></g>'; }   // 盤子比蛋糕盤大一圈：一整盤菜
        var s = cut(cut(svg, 'data-mochi="chair"'), 'data-mochi="table"').replace(/<ellipse data-mochi="table-shadow"[^>]*\/>/g, '');   // 桌子的影子是一顆橢圓（不是一組），坐沙發時會落在沙發前的地上
        var nr = _gAttr(s, 'data-mochi="table-near"');
        return nr ? s.slice(0, nr[0]) + pl + s.slice(nr[1]) : s;
    }
    // 盤子本身（衣櫥蛋糕盤那組的座標：中心 (0,-4)、半寬 21）
    function _lapDish(fill) {
        fill = Math.max(0, Math.min(1, fill));
        var g = '<ellipse cx="0" cy="-2" rx="24" ry="6.5" fill="#d9d2c4"/>';
        g += '<ellipse cx="0" cy="-4.5" rx="24" ry="6.5" fill="#fbf8f1" stroke="#b9a98f" stroke-width="1.6"/>';
        g += '<ellipse cx="0" cy="-4.5" rx="16" ry="4" fill="none" stroke="#7cb4e0" stroke-width="1.2" opacity="0.8"/>';
        if (fill > 0.01) {
            var k = Math.sqrt(fill);
            g += '<ellipse cx="0" cy="-6" rx="' + _f(14 * k) + '" ry="' + _f(4.4 * k) + '" fill="#f0c27a" stroke="#c98a3c" stroke-width="1"/>';
            [[-7, -7], [3, -8.5], [8, -5.5], [-2, -4.5], [-10, -5], [5, -4]].slice(0, Math.round(fill * 6)).forEach(function (q) {
                g += '<ellipse cx="' + q[0] + '" cy="' + q[1] + '" rx="3" ry="1.8" fill="#f6a15a" stroke="#a5521c" stroke-width="0.8"/>';
            });
            if (fill > 0.4) [[-4, -8], [6, -6.5]].forEach(function (q) { g += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="1.3" fill="#6fb35a"/>'; });
        }
        return g;
    }
    // drinkBottle 手上的保特瓶：插在拿瓶那隻拳頭前一層（拳頭蓋在瓶身上＝握住）。原點＝拳頭中心＝瓶身下半 (0,8)，放大 1.4 倍，瓶口離拳頭約 64
    //   側面轉 rot×135°（瓶口朝右下＝嘴、瓶底朝左上）；背面也轉 rot×135°，左右照 _fistAt 的 flip
    function _bottle(rot, water, pour) {
        var s = '<g transform="rotate(' + _f(rot) + ') scale(1.4) translate(0 -8)">';
        s += '<path d="M -11 -18 Q -11 -24 -6 -28 L -5 -33 L 5 -33 L 6 -28 Q 11 -24 11 -18 L 11 18 Q 11 24 5 24 L -5 24 Q -11 24 -11 18 Z" fill="#dff1fb" fill-opacity="0.9" stroke="#5f8fb5" stroke-width="2.4" stroke-linejoin="round"/>';
        var top = rot > 60, h = 44 * Math.max(0, Math.min(1, water));   // 瓶底朝上時水在瓶口那頭
        s += top ? '<rect x="-9" y="-26" width="18" height="' + _f(h) + '" rx="5" fill="#86c8ee" fill-opacity="0.8"/>'
                 : '<rect x="-9" y="' + _f(22 - h) + '" width="18" height="' + _f(h) + '" rx="5" fill="#86c8ee" fill-opacity="0.8"/>';
        s += '<rect x="-11" y="-4" width="22" height="11" fill="#ffffff" stroke="#5f8fb5" stroke-width="1.6"/>';
        s += '<path d="M -8 2 Q -4 -1 0 2 T 8 2" fill="none" stroke="#4f8fd0" stroke-width="1.8" stroke-linecap="round"/>';
        s += '<rect x="-6.5" y="-38" width="13" height="6" rx="2" fill="#4f8fd0" stroke="#2f5f93" stroke-width="1.6"/>';
        s += '<path d="M -6 -16 L -6 14" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity="0.75"/>';
        if (pour) s += '<path d="M 0 -64 L 0 -40" stroke="#8fd0f2" stroke-width="4" stroke-linecap="round" opacity="0.9"/>';
        return s + '</g>';
    }
    RF.addDecorator(function (c, id, t, svg, view, extra) {
        if (id !== 'drinkBottle' && id !== 'fridgeSip') return svg;
        if (id === 'drinkBottle' && view !== 'side' && view !== 'back') return svg;
        if (id === 'fridgeSip' && (t < .24 * ACTIONS[id].len || t > .88 * ACTIONS[id].len)) return svg;
        var A = ACTIONS[id], u = Math.max(0, Math.min(0.9999, t / A.len)), hd = (extra || {}).hand || 1;
        // 背面跟拿刀同一隻（_fistAt 慣例：hand>0＝fist-right）；那隻畫在頭後面，瓶口那頭被頭擋住、看得到翹起來的瓶底
        var nm = view === 'back' && hd > 0 ? 'fist-right' : 'fist-left', at = svg.lastIndexOf('<g data-mochi="' + nm + '"');
        var m = at < 0 ? null : svg.slice(at, at + 120).match(/translate\(([-\d.]+)[ ,]+([-\d.]+)\)/);
        if (!m) return svg;
        var fa = { at: at, x: +m[1], y: +m[2], flip: view === 'back' && hd > 0 ? ' scale(-1 1)' : '' };
        var r = _trk(A, 'bottleRot', u) * 135;
        return svg.slice(0, fa.at) + '<g class="rf-bottle-held" transform="translate(' + _f(fa.x) + ' ' + _f(fa.y) + ')' + fa.flip + '">' + _bottle(r, _trk(A, 'bottleWater', u), _inR(A.pour, u)) + '</g>' + svg.slice(fa.at);
    });
    _rfCore.done('kitchen');
})();
