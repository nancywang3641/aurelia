// ----------------------------------------------------------------
// [檔案] os_room_kit_living.js（客廳的家具和動作）
// 共用的投影、畫法工具、動作播放在 os_room_kit.js（核心），要先載核心再載這支。
// 這間的家具、只有這間用的動作寫在這支；其他場景也用得到的動作放衣櫥。
// ----------------------------------------------------------------
(function () {
    'use strict';
    var win = window;
    var RF = win.ROOM_FURNITURE, _rfCore = RF && RF._core;
    if (!_rfCore) { console.warn('[os_room_kit_living.js] 要先載 os_room_kit.js（核心）'); return; }
    if (_rfCore.parts.living) return;
    var _rfState = _rfCore.S,
        _f = _rfCore._f, roundPath = _rfCore.roundPath, shade = _rfCore.shade, turnFrame = _rfCore.turnFrame, box = _rfCore.box, _polyD = _rfCore._polyD, tone = _rfCore.tone, personOnSpot = _rfCore.personOnSpot, _camDist = _rfCore._camDist, _endCollect = _rfCore._endCollect, isSmall = _rfCore.isSmall, cyl = _rfCore.cyl, wallLine = _rfCore.wallLine, _shadowUnder = _rfCore._shadowUnder, _F0 = _rfCore._F0, slantLeg = _rfCore.slantLeg, softBox = _rfCore.softBox, _stackOrder = _rfCore._stackOrder, ACTIONS = _rfCore.ACTIONS, _sampleOnce = _rfCore._sampleOnce;


    // ═══ 客廳：沙發＋電視櫃＋茶几＋地毯＋看電視 ═══
    // 客廳的中線：沙發、電視櫃、茶几都對齊這條（房間深度中間偏後一點）
    function _livingZ(room) { var D = room.dims; return (D.iB + D.iF) / 2 + 0.1; }
    function _alongFor(room, W, gap) { var D = room.dims; return Math.max(0.05, D.iB - gap - W / 2 - _livingZ(room)); }
    // 抱枕：用 ROOM_SOFT.pillow（在 os_room_kit.js 內：中間鼓、邊緣薄成一條縫、四角尖、往後靠）。
    // ROOM_SOFT 不存在＝回 null，沙發退回 softBox 方枕。回傳跟 softBox 一樣的 {svg, x0,x1,z0,z1,y0,hd} 給 _stackOrder。
    //   側牆的沙發：抱枕靠在遠扶手上、面朝沙發另一頭（＝朝鏡頭那邊；面朝房間的話鏡頭只看到側邊一條縫）
    //   → 用 u、v 對調的座標系 Gp（Gp 的 v＝沿沙發往近的那頭，dir 決定是 +u 還是 −u）。uc＝抱枕厚度中心在 F 裡的 u。
    function _softPillow(room, F, uc, v, y, C, dir) {
        var RS = win.ROOM_SOFT; if (!RS) return null;
        var Gp = { U: F.V, V: [F.U[0] * dir, F.U[1] * dir], at: function (a, b, yy) { return F.at(dir * b, a, yy); } };
        var sh = RS.pillow(Gp, { u: v, v: dir * uc, y: y, w: 0.24, h: 0.21, t: 0.11, lean: 0.25 });
        var xs = sh.pts.map(function (q) { return q.p[0]; }), zs = sh.pts.map(function (q) { return q.p[2]; }), ys = sh.pts.map(function (q) { return q.p[1]; });
        var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), z0 = Math.min.apply(0, zs), z1 = Math.max.apply(0, zs), cam = room.cam;
        return { svg: RS.draw(room, sh, RS.tone(C.pillow), { seam: C.trim }), x0: x0, x1: x1, z0: z0, z1: z1, y0: Math.min.apply(0, ys), hd: Math.hypot((x0 + x1) / 2 - cam[0], (z0 + z1) / 2 - cam[2]) };
    }
    // 雙人沙發：奶油白椅背＋兩支圓滾滾扶手＋底座、兩個鼠尾草綠坐墊、兩個淺綠靠墊、遠的那頭一個抱枕、四支木頭短腳。
    //   1.15×0.58 座面 0.23（小房 0.95×0.52）。預設靠左牆、臉朝房間；只能靠左右側牆（坐的人是側面）。
    // 每塊都是 softBox（3D 圓角方塊投影）＋電競椅那套排序；不用眼睛照 3D 圖重畫。
    //   spots.sit 跟餐椅同格式（坐靠鏡頭那個位子）；layers.front＝靠鏡頭那支扶手（坐上去後蓋在人前面）。
    // 積木沙發（sofa 的 opt.block＝一份積木清單，格式同 BLOCK_FURNITURE）：樣子照清單畫，坐的位子、小睡、靠鏡頭那側扶手蓋在人前面照 sofa 這支算。
    //   扶手寬＝清單裡貼 x=0 那頭、比座面高的零件最外到哪；靠鏡頭那側扶手的零件拆成自己一層（layers.front）。
    function _blockArmW(spec, seat) {
        var w = 0;
        (spec.parts || []).forEach(function (o) { var x1 = +o.x + (+o.w || 0) / 2; if (x1 <= 0.3 && +o.y + (+o.h || 0) >= seat + 0.06) w = Math.max(w, x1); });
        return Math.max(0.08, Math.min(0.26, w || 0.14));
    }
    function _blockSofaSvg(room, spec, F, W, AW, nearW, key) {
        var s2 = JSON.parse(JSON.stringify(spec)); s2.noShadow = true; if (s2.lineK == null) s2.lineK = 1;
        (s2.parts || []).forEach(function (o) { var x0 = +o.x - (+o.w || 0) / 2, x1 = +o.x + (+o.w || 0) / 2; if (nearW ? x0 >= W - AW - 0.03 : x1 <= AW + 0.03) o.layer = 'armNear'; });
        var it = win.BLOCK_FURNITURE.build(room, s2, { frame: F, frameKey: key, splitDoors: true });
        var arm = (it.partLayers || []).filter(function (l) { return l.name === 'armNear'; })[0];
        return { body: it.svg, arm: arm ? arm.svg : '' };
    }
    function sofa(room, opt) {
        opt = opt || {};
        var blk = opt.block && win.BLOCK_FURNITURE && opt.block.parts ? opt.block : null;
        var small = isSmall(room, opt), W = small ? 0.95 : 1.15, L = small ? 0.52 : 0.58, gap = opt.gap != null ? opt.gap : 0.03;
        if (blk) { W = +blk.w; L = +blk.d; }
        var place = opt.place === 'rightWall' ? 'rightWall' : 'leftWall', along = opt.along != null ? opt.along : _alongFor(room, W, gap);
        var F = wallLine(room, place, along, W, gap);
        var C = Object.assign({ frame: '#f6efe2', seat: '#bcd3a8', back: '#d3e3c3', leg: '#c98e58', pillow: '#fbf6ec', trim: '#a9c793' }, opt.colors || {});
        var lit = function (c, e) { return { top: c, side: shade(c, -0.1), front: shade(c, -0.24), edge: shade(c, e + (opt.edgeK || 0)) }; };
        var fr = lit(C.frame, -0.36), seat = lit(C.seat, -0.4), back = lit(C.back, -0.38), leg = tone(C.leg), pil = { top: C.pillow, side: shade(C.pillow, -0.08), front: shade(C.pillow, -0.18), edge: shade(C.trim, -0.15) };
        var id = 'rf' + (++_rfState.UIDN), g = '', AW = small ? 0.12 : 0.14, LEG = 0.05, SEAT = 0.23, ARM = 0.37, BACK = 0.54;
        if (blk) { SEAT = blk.seat ? +blk.seat.y - 0.02 : SEAT; AW = _blockArmW(blk, SEAT); BACK = +blk.h; }
        function S(p) { return room.project(p[0], p[1], p[2]); }
        _rfState._collect = [];
        g += _shadowUnder(room, F, W, L, id, 0.22);
        [[0.05, 0.05], [W - 0.09, 0.05], [0.05, L - 0.09], [W - 0.09, L - 0.09]].sort(function (a, b) { return _camDist(room, F.at(b[0], b[1], 0)) - _camDist(room, F.at(a[0], a[1], 0)); })
            .forEach(function (p) { if (!blk) g += box(room, F, p[0], p[0] + 0.04, p[1], p[1] + 0.04, 0, LEG + 0.01, leg, { round: 0.012 }); });
        var nearW = _camDist(room, F.at(W, L / 2, 0.2)) < _camDist(room, F.at(0, L / 2, 0.2));
        var mid = W / 2, a0 = AW, a1 = W - AW, pu = nearW ? a0 + 0.02 : a1 - 0.24;
        var parts = [
            softBox(room, F, AW - 0.005, W - AW + 0.005, 0.2, L - 0.01, LEG, SEAT - 0.06, fr, 0.05),   // 底座：只在兩扶手中間、椅背前面（底座插進椅背那截的描邊會透出一條多餘的線）
            softBox(room, F, 0.02, W - 0.02, 0, 0.2, LEG, BACK, fr, 0.09),                           // 椅背
            softBox(room, F, 0, AW, 0, L, LEG, ARM, fr, AW / 2),                                     // 扶手（u=0 那頭）
            softBox(room, F, W - AW, W, 0, L, LEG, ARM, fr, AW / 2),                                 // 扶手（u=W 那頭）
            softBox(room, F, a0 + 0.005, mid - 0.004, 0.2, 0.31, SEAT - 0.075, 0.47, back, 0.055),     // 靠墊×2（靠墊、坐墊、椅背只准貼著，插進去前後就排不出來）
            softBox(room, F, mid + 0.004, a1 - 0.005, 0.2, 0.31, SEAT - 0.075, 0.47, back, 0.055),
            softBox(room, F, a0 + 0.005, mid - 0.004, 0.31, L - 0.005, SEAT - 0.075, SEAT + 0.02, seat, 0.05),   // 坐墊×2
            softBox(room, F, mid + 0.004, a1 - 0.005, 0.31, L - 0.005, SEAT - 0.075, SEAT + 0.02, seat, 0.05),
            _softPillow(room, F, nearW ? AW + 0.07 : W - AW - 0.07, 0.42, SEAT + 0.115, C, nearW ? 1 : -1) || softBox(room, F, pu, pu + 0.22, 0.3, 0.4, SEAT + 0.02, SEAT + 0.2, pil, 0.05)   // 抱枕（遠的那頭）
        ];
        ['底座', '椅背', '扶手0', '扶手W', '靠墊A', '靠墊B', '坐墊A', '坐墊B', '抱枕'].forEach(function (nm, i) { parts[i].nm = nm; });
        var armNear = nearW ? parts[3] : parts[2], ord = _stackOrder(parts, room.cam);
        var bk = blk ? _blockSofaSvg(room, blk, F, W, AW, nearW, 'sofa|' + place + '|' + along + '|' + gap) : null;
        var uHead = nearW ? AW + 0.12 : W - AW - 0.12, uFeet = nearW ? W - AW - 0.04 : AW + 0.04, vMid = 0.40;
        var napSpot = { head: F.at(uHead, vMid, SEAT + 0.18), feet: F.at(uFeet, vMid, SEAT + 0.08) };
        var lie = opt.lying;
        if (lie && lie.inner) {
            if (bk) g += bk.body; else ord.forEach(function (pt) { if (pt !== armNear) g += pt.svg; });
            var hd = S(napSpot.head), ft = S(napSpot.feet), ux = hd[0] - ft[0], uy = hd[1] - ft[1], ul = Math.hypot(ux, uy) || 1;
            var nx = ux / ul, ny = uy / ul, tx = -ny, ty = nx;
            var cNear = S(F.at(nearW ? W - 0.015 : 0.015, vMid, SEAT));
            var clip = [
                [cNear[0] - tx * 700, cNear[1] - ty * 700],
                [cNear[0] + tx * 700, cNear[1] + ty * 700],
                [cNear[0] + tx * 700 + nx * 900, cNear[1] + ty * 700 + ny * 900],
                [cNear[0] - tx * 700 + nx * 900, cNear[1] - ty * 700 + ny * 900]
            ];
            g += personOnSpot(room, napSpot, Object.assign({ flat: false, headFrac: 0.30, clip: clip }, lie));
            g += bk ? bk.arm : armNear.svg;
            // 淡淡的 Zzz 往上飄（照房間垂直方向，從頭頂上方飄出去不壓頭髮）
            var pxm = room.personH / 1.7, zt = lie.t || 0, zz = '<g class="rf-zzz" font-family="\'Microsoft JhengHei\',sans-serif" font-weight="700">';
            [0, 0.33, 0.66].forEach(function (ph, idx) {
                var k = (zt * 0.32 + ph) % 1, op = Math.sin(Math.PI * k) * 0.85, fs = pxm * (0.068 + 0.042 * k);
                var zx = hd[0] + (nearW ? 1 : -1) * pxm * (0.07 + 0.09 * k) + Math.sin((zt + ph) * 2.5) * pxm * 0.02;
                var zy = hd[1] - pxm * (0.30 + 0.25 * k);
                zz += '<text x="' + _f(zx) + '" y="' + _f(zy) + '" font-size="' + _f(fs) + '" fill="#7e94ad" stroke="#fbf6ec" stroke-width="' + _f(Math.max(1.5, fs * 0.22)) + '" paint-order="stroke" opacity="' + _f(op) + '">' + (idx === 2 ? 'Z' : 'z') + '</text>';
            });
            g += zz + '</g>';
        } else {
            if (bk) g += bk.body + bk.arm; else ord.forEach(function (pt) { g += pt.svg; });
        }
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, L, 0), F.at(0, L, 0)].map(S);
        // 坐的位子照長度切：兩扶手中間每 0.34 公尺一格；seats[0]＝靠鏡頭那格＝spots.sit
        //   兩格時往兩頭靠（靠鏡頭那格離扶手內側 0.14、遠的離 0.10）：人側坐、兩格沿深度一前一後排，格距太小後面那人整個被前面的頭擋住
        var inW = W - 2 * AW, nSeat = Math.max(1, Math.floor(inW / 0.34 + 1e-6)), seats = [];
        for (var si = 0; si < nSeat; si++) {
            var su = nSeat === 2 ? (si ? AW + 0.10 : W - AW - 0.14) : AW + (si + 0.5) * inW / nSeat;
            if (nSeat === 2 && !nearW) su = W - su;
            var sp_ = F.at(su, L - 0.11, SEAT), ss_ = F.at(su, L + 0.14, 0), sf_ = F.at(su, L + 0.5, 0);
            seats.push({ seat: sp_, stand: { x: ss_[0], z: ss_[2] }, from: { x: sf_[0], z: sf_[2] }, view: 'side', mirror: place === 'leftWall', chair: function () { return me.svg; }, _d: _camDist(room, sp_) });
        }
        seats.sort(function (a, b) { return a._d - b._d; });
        var me = { name: '雙人沙發', place: place, size: { w: W, l: L, h: BACK }, svg: '<g class="rf-sofa" data-furniture="sofa">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect(),
            layers: { front: bk ? bk.arm : armNear.svg }, _frame: F, _small: small, _order: ord.map(function (q) { return q.nm + ' y0=' + _f(q.y0) + ' hd=' + _f(q.hd) + ' x' + _f(q.x0) + '~' + _f(q.x1) + ' z' + _f(q.z0) + '~' + _f(q.z1); }),
            spots: { sit: seats[0], seats: seats,
                nap: { head: napSpot.head, feet: napSpot.feet, from: seats[0].from } } };
        return me;
    }
    // 電視櫃＋電視：奶油白櫃身、淺木檯面、前面兩格抽屜（木頭圓把手）、四支木頭短腳；上面一台暖深灰框電視（小底座＋脖子）。
    //   櫃 0.95×0.32 高 0.32（小房 0.78×0.30×0.30）；電視 0.66×0.40（小 0.56×0.34），比牆高沒關係（跟冰箱一樣凸出牆頂）。
    //   預設靠右牆、對著沙發。opt.on 0～1＝電視開（亮藍天＋草地小山＋太陽＋雲，地上一片藍光），opt.t＝閃一閃用的時間。
    function tvStand(room, opt) {
        opt = opt || {};
        var small = isSmall(room, opt), W = small ? 0.78 : 0.95, L = small ? 0.30 : 0.32, H = small ? 0.30 : 0.32, gap = opt.gap != null ? opt.gap : 0.03;
        var place = opt.place || 'rightWall', along = opt.along != null ? opt.along : _alongFor(room, W, gap);
        var F = wallLine(room, place, along, W, gap);
        var C = Object.assign({ body: '#f6efe2', top: '#d9a26b', knob: '#c98e58', tv: '#4a4744', screen: '#2c3138' }, opt.colors || {});
        var body = tone(C.body, -0.32), topC = tone(C.top), knob = tone(C.knob), tvc = tone(C.tv, -0.35);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), g = '', on = Math.max(0, Math.min(1, opt.on || 0)), t = opt.t || 0;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        _rfState._collect = [];
        // 開著：地上一片藍光（先畫，蓋在地板上、櫃子下面）
        if (on > 0.01) {
            var gl = [F.at(0.05, L, 0), F.at(W - 0.05, L, 0), F.at(W + 0.1, L + 0.7, 0), F.at(-0.1, L + 0.7, 0)].map(S);
            g += '<defs><filter id="' + id + 'g" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.08) + '"/></filter></defs>';
            g += '<path d="' + _polyD(gl) + '" fill="#f2fbff" opacity="' + _f(0.34 * on) + '" filter="url(#' + id + 'g)"/>';
        }
        g += _shadowUnder(room, F, W, L, id, 0.2);
        [[0.04, 0.04], [W - 0.08, 0.04], [0.04, L - 0.08], [W - 0.08, L - 0.08]].sort(function (a, b) { return _camDist(room, F.at(b[0], b[1], 0)) - _camDist(room, F.at(a[0], a[1], 0)); })
            .forEach(function (p) { g += box(room, F, p[0], p[0] + 0.035, p[1], p[1] + 0.035, 0, 0.06, knob, { round: 0.01 }); });
        var bodyP = box(room, F, 0, W, 0, L, 0.05, H - 0.03, body, { round: 0.025 }) + box(room, F, -0.01, W + 0.01, -0.005, L + 0.01, H - 0.03, H, topC, { round: 0.02 }), g0 = g; g = '';
        // 前面兩格抽屜：細線框＋中間一顆木頭圓把手
        var vf = L + 0.002;
        [[0.05, W / 2 - 0.02], [W / 2 + 0.02, W - 0.05]].forEach(function (q) {
            var d = [F.at(q[0], vf, 0.09), F.at(q[1], vf, 0.09), F.at(q[1], vf, H - 0.06), F.at(q[0], vf, H - 0.06)].map(S);
            g += '<path d="' + roundPath(d, pxm * 0.015) + '" fill="none" stroke="' + body.edge + '" stroke-width="' + _f(Math.max(1, pxm * 0.008)) + '" opacity="0.7"/>';
            var cu = (q[0] + q[1]) / 2;
            g += box(room, F, cu - 0.025, cu + 0.025, L, L + 0.02, (H + 0.03) / 2 - 0.02, (H + 0.03) / 2 + 0.02, knob, { round: 0.012 });
        });
        g = g0 + _rfCore.frontPart(room, F, L, bodyP, g);
        // 電視：底座 → 脖子 → 螢幕外框（厚 0.05）→ 螢幕面
        var TW = small ? 0.56 : 0.66, TH = small ? 0.34 : 0.40, cu2 = W / 2, sv = L * 0.5, y0 = H + 0.065, y1 = y0 + TH;
        g += box(room, F, cu2 - 0.12, cu2 + 0.12, sv - 0.07, sv + 0.07, H, H + 0.016, tvc, { round: 0.012 });
        g += box(room, F, cu2 - 0.03, cu2 + 0.03, sv - 0.03, sv + 0.01, H + 0.01, y0 + 0.02, tvc, { round: 0.01 });
        if (on > 0.01) {   // 開著：螢幕後面一圈淡藍光暈
            var hb = [F.at(cu2 - TW / 2 - 0.08, sv, y0 - 0.06), F.at(cu2 + TW / 2 + 0.08, sv, y0 - 0.06), F.at(cu2 + TW / 2 + 0.08, sv, y1 + 0.08), F.at(cu2 - TW / 2 - 0.08, sv, y1 + 0.08)].map(S);
            g += '<path d="' + roundPath(hb, pxm * 0.08) + '" fill="#c9ecff" opacity="' + _f(0.5 * on) + '" filter="url(#' + id + 'g)"/>';
        }
        g += box(room, F, cu2 - TW / 2, cu2 + TW / 2, sv - 0.02, sv + 0.03, y0, y1, tvc, { round: 0.02 });
        var vs = sv + 0.031, i0 = cu2 - TW / 2 + 0.025, i1 = cu2 + TW / 2 - 0.025, j0 = y0 + 0.025, j1 = y1 - 0.025;
        function sq(a, b) { return S(F.at(i0 + (i1 - i0) * a, vs, j1 - (j1 - j0) * b)); }   // 螢幕上的一點：a＝左→右、b＝上→下
        var scr = [sq(0, 0), sq(1, 0), sq(1, 1), sq(0, 1)];
        if (_rfCore.facesCam(room, F, sv + 0.03)) g += '<path d="' + roundPath(scr, pxm * 0.01) + '" fill="' + C.screen + '"/>';
        if (on > 0.01) {
            var fl = 0.9 + 0.1 * Math.sin(t * 7.3) * Math.sin(t * 2.1), cid = id + 's', pg = function (arr) { return _polyD(arr.map(function (q) { return sq(q[0], q[1]); })); };
            g += '<clipPath id="' + cid + '"><path d="' + _polyD(scr) + '"/></clipPath><g clip-path="url(#' + cid + ')" opacity="' + _f(on * fl) + '">';
            g += '<path d="' + _polyD(scr) + '" fill="#a8dcf4"/>';
            var hill = [], hill2 = [];
            for (var k = 0; k <= 12; k++) { var a = k / 12; hill.push([a, 0.62 - 0.22 * Math.sin(Math.PI * a)]); hill2.push([a, 0.78 - 0.14 * Math.sin(Math.PI * (a * 1.3 + 0.2))]); }
            g += '<path d="' + pg(hill.concat([[1, 1.05], [0, 1.05]])) + '" fill="#b9dc98"/>';
            g += '<path d="' + pg(hill2.concat([[1, 1.05], [0, 1.05]])) + '" fill="#9ccb7c"/>';
            var sun = []; for (var k2 = 0; k2 < 16; k2++) { var an = k2 / 16 * Math.PI * 2; sun.push([0.78 + Math.cos(an) * 0.08, 0.24 + Math.sin(an) * 0.13]); }
            g += '<path d="' + pg(sun) + '" fill="#ffe08a"/>';
            var cx0 = 0.2 + ((t * 0.04) % 0.7), cl = []; for (var k3 = 0; k3 < 18; k3++) { var an2 = k3 / 18 * Math.PI * 2; cl.push([cx0 + Math.cos(an2) * 0.12, 0.3 + Math.sin(an2) * 0.07 - Math.max(0, Math.sin(an2 * 3)) * 0.04]); }
            g += '<path d="' + pg(cl) + '" fill="#ffffff" opacity="0.92"/>';
            g += '</g>';
        } else {
            g += '<path d="' + _polyD([sq(0.08, 0.1), sq(0.3, 0.1), sq(0.12, 0.6), sq(-0.02, 0.6)]) + '" fill="#ffffff" opacity="0.08"/>';   // 關著：一道淡淡反光
        }
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, L, 0), F.at(0, L, 0)].map(S);
        return { name: '電視櫃＋電視', place: place, size: { w: W, l: L, h: _f(y1) }, svg: '<g class="rf-tv" data-furniture="tvStand">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect(), _frame: F };
    }
    // 茶几：淺木小圓桌 直徑 0.52（小房 0.44）、桌面 0.19（比沙發座面低）、四支斜腳；桌上一支奶油白遙控器。
    //   opt.at＝{x,z} 中心；不給＝沙發和電視櫃中間、對齊客廳中線。opt.remote:false＝遙控器拿走了。
    // 長方茶几（opt.style＝marble 岩板軟包／wood 木質收納／uframe U 型鐵腳）：長邊朝鏡頭（x 方向 0.86、z 方向 0.44、高 0.2），抽屜、層板、U 型腳畫在朝鏡頭那面才看得到。
    //   遙控器放在 +x 那頭（靠沙發）；size.d 給長邊：看電視去拿遙控器時站在桌子中心往人那邊 d/2＋0.17（os_room_acts.js remoteSpot），哪個方向來都站在桌外。
    function _coffeeRect(room, opt, D, small) {
        var L = small ? 0.74 : 0.86, W = small ? 0.38 : 0.44, H = small ? 0.18 : 0.2, hu = L / 2, hv = W / 2, style = opt.style;
        var at = opt.at || { x: (D.iL + (small ? 0.55 : 0.61) + D.iR - (small ? 0.33 : 0.35)) / 2, z: _livingZ(room) };
        // 長邊跟沙發平行、抽屜那面（v＝-hv）朝沙發：沙發靠右牆＝朝 -x 坐，所以預設轉 90°，-hv 朝 +x；opt.rot＝轉幾度（同晾衣架、洗衣籃，布置時每次加 90）
        var F = turnFrame(_F0, at.x, at.z, (opt.rot == null ? 90 : +opt.rot) * Math.PI / 180);
        var DEF = {
            marble: { top: '#f1efea', vein: '#b9b6b0', body: '#6c7075', drawer: '#73777c', leg: '#2c2c30', pull: '#2c2c30' },
            wood: { top: '#b67c4a', body: '#a86f40', inner: '#5a3a22', drawer: '#b98352', leg: '#c99a64', pull: '#6e4a2b', books: ['#c95b4c', '#e8d6b0', '#5f7d8c', '#d9a43c', '#7b9a6a'] },
            uframe: { top: '#ddb784', shelf: '#d2ab76', frame: '#232326' }
        }[style];
        var C = Object.assign({ remote: '#fbf6ec' }, DEF, opt.colors || {});
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), g = '', lw = _f(Math.max(1, pxm * 0.006));
        function S(p) { return room.project(p[0], p[1], p[2]); }
        function front(u0, u1, y0, y1, col, v) {   // 朝鏡頭那面（v＝-hv）上的扁片：抽屜面、門片
            var vv = v != null ? v : -hv - 0.002, q = [F.at(u0, vv, y0), F.at(u1, vv, y0), F.at(u1, vv, y1), F.at(u0, vv, y1)].map(S);
            return '<path d="' + roundPath(q, pxm * 0.008) + '" fill="' + col + '" stroke="' + tone(col, -0.4).edge + '" stroke-width="' + lw + '"/>';
        }
        function pull(u, y, v) { var vv = v != null ? v : -hv - 0.004, a = S(F.at(u - 0.035, vv, y)), b = S(F.at(u + 0.035, vv, y)); return '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + C.pull + '" stroke-width="' + _f(Math.max(1.4, pxm * 0.012)) + '" stroke-linecap="round"/>'; }
        _rfState._collect = [];
        var sh = [F.at(-hu * 0.96, -hv * 0.96, 0), F.at(hu * 0.96, -hv * 0.96, 0), F.at(hu * 0.96, hv * 0.96, 0), F.at(-hu * 0.96, hv * 0.96, 0)].map(S);
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.03) + '"/></filter></defs>';
        g += '<path d="' + roundPath(sh, pxm * 0.03) + '" fill="#2b1a0c" opacity="0.2" filter="url(#' + id + 'b)"/>';
        var corners = [[-1, 1], [1, 1], [-1, -1], [1, -1]].sort(function (a, b) { return _camDist(room, F.at(b[0] * hu, b[1] * hv, 0)) - _camDist(room, F.at(a[0] * hu, a[1] * hv, 0)); });   // 遠的先畫
        var faceVis = _camDist(room, F.at(0, -hv, H / 2)) < _camDist(room, F.at(0, hv, H / 2));   // 抽屜那面（-hv）鏡頭看不看得到；看不到就不畫面上的抽屜、門片（不然會透過桶身畫出來）
        if (style === 'marble') {
            var LH = 0.05, TT = 0.028, IN = 0.05;
            corners.forEach(function (q) { var u = q[0] * (hu - IN), v = q[1] * (hv - IN); g += slantLeg(room, F, [u + q[0] * 0.012, v + q[1] * 0.012], [u, v], 0.011, 0.016, 0, LH + 0.004, tone(C.leg)); });
            g += box(room, F, -hu + 0.012, hu - 0.012, -hv + 0.012, hv - 0.012, LH, H - TT, tone(C.body, -0.3), { round: 0.045 });   // 灰色軟包桶身（圓角）
            if (faceVis) [[-hu + 0.06, -0.01], [0.01, hu - 0.06]].forEach(function (r) { g += front(r[0], r[1], LH + 0.016, H - TT - 0.014, C.drawer, -hv + 0.01) + pull((r[0] + r[1]) / 2, (LH + H - TT) / 2 + 0.01, -hv + 0.008); });   // 朝鏡頭兩格抽屜
            g += box(room, F, -hu, hu, -hv, hv, H - TT, H, tone(C.top, -0.12), { round: 0.04 });   // 雪白岩板
            var vr = [[[-hu * 0.9, -hv * 0.5], [-hu * 0.4, -hv * 0.1], [-hu * 0.05, hv * 0.2], [hu * 0.35, hv * 0.75]], [[-hu * 0.2, -hv * 0.85], [hu * 0.15, -hv * 0.35], [hu * 0.7, -hv * 0.1]], [[hu * 0.45, hv * 0.4], [hu * 0.7, hv * 0.55], [hu * 0.9, hv * 0.9]]];
            vr.forEach(function (ln, k) { g += '<path d="M' + ln.map(function (p) { var s2 = S(F.at(p[0], p[1], H + 0.001)); return _f(s2[0]) + ' ' + _f(s2[1]); }).join('L') + '" fill="none" stroke="' + C.vein + '" stroke-width="' + _f(Math.max(0.8, pxm * (k ? 0.004 : 0.006))) + '" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"/>'; });
        } else if (style === 'wood') {
            var B0 = 0.04, B1 = H - 0.026, CAB = 0.26, DRW = 0.28, bodyC = tone(C.body, -0.3);
            if (!faceVis) {   // 開放格、抽屜都在背對鏡頭那面：看到的是整塊櫃身的背面
                corners.forEach(function (q) { var u = q[0] * (hu - 0.05), v = q[1] * (hv - 0.04); g += slantLeg(room, F, [u + q[0] * 0.02, v + q[1] * 0.02], [u, v], 0.012, 0.016, 0, B0 + 0.004, tone(C.leg)); });
                g += box(room, F, -hu + 0.01, hu - 0.01, -hv + 0.01, hv - 0.01, B0, B1, bodyC, { round: 0.008 });
                g += box(room, F, -hu - 0.012, hu + 0.012, -hv - 0.012, hv + 0.012, B1, H, tone(C.top, -0.12), { round: 0.02 });
            } else {
            corners.forEach(function (q) { var u = q[0] * (hu - 0.05), v = q[1] * (hv - 0.04); g += slantLeg(room, F, [u + q[0] * 0.02, v + q[1] * 0.02], [u, v], 0.012, 0.016, 0, B0 + 0.004, tone(C.leg)); });
            g += box(room, F, -hu + 0.01, hu - 0.01, hv - 0.02, hv - 0.01, B0, B1, tone(C.inner, -0.2), {});   // 背板（開放格看得到的那片）
            g += box(room, F, -hu + 0.01, hu - 0.01, -hv + 0.01, hv - 0.01, B0, B0 + 0.016, bodyC, { round: 0.004 });   // 底板
            var bu = -hu + 0.01 + CAB + 0.03; (C.books || []).forEach(function (col, i) { var u0 = bu + i * 0.034; g += box(room, F, u0, u0 + 0.026, -hv + 0.06, hv - 0.06, B0 + 0.016, B0 + 0.085 + (i % 3) * 0.012, tone(col, -0.3), { round: 0.004 }); });   // 中間開放格立著幾本書
            g += box(room, F, -hu + 0.01, -hu + 0.01 + CAB, -hv + 0.01, hv - 0.01, B0, B1, bodyC, { round: 0.008 });   // 左邊收納櫃
            g += front(-hu + 0.03, -hu + CAB - 0.01, B0 + 0.014, B1 - 0.012, C.drawer) + '<circle cx="' + _f(S(F.at(-hu + CAB - 0.04, -hv - 0.004, (B0 + B1) / 2))[0]) + '" cy="' + _f(S(F.at(-hu + CAB - 0.04, -hv - 0.004, (B0 + B1) / 2))[1]) + '" r="' + _f(Math.max(1.6, pxm * 0.01)) + '" fill="' + C.pull + '"/>';
            g += box(room, F, hu - 0.01 - DRW, hu - 0.01, -hv + 0.01, hv - 0.01, B0, (B0 + B1) / 2 + 0.01, bodyC, { round: 0.008 });   // 右下抽屜
            g += front(hu - DRW + 0.01, hu - 0.03, B0 + 0.012, (B0 + B1) / 2, C.drawer) + pull(hu - 0.01 - DRW / 2, (B0 + (B0 + B1) / 2) / 2 + 0.004);
            g += box(room, F, -hu - 0.012, hu + 0.012, -hv - 0.012, hv + 0.012, B1, H, tone(C.top, -0.12), { round: 0.02 });   // 桌面（四邊出一點簷）
            }
        } else {   // uframe：兩頭各一個 U 型鐵框（在 v-y 那面），中間下層板
            var FT = 0.028, SY = 0.05, ends = [-hu + 0.035, hu - 0.035], PV = hv - 0.018;
            var post = function (u, s2) { var v = s2 * PV; return box(room, F, u - FT / 2, u + FT / 2, v - FT / 2, v + FT / 2, 0.02, H - 0.018, tone(C.frame), { round: 0.01 }); };
            var bar = function (u, y0, y1) { return box(room, F, u - FT / 2, u + FT / 2, -PV - FT / 2, PV + FT / 2, y0, y1, tone(C.frame), { round: 0.012 }); };
            var nearS = faceVis ? -1 : 1;
            g += bar(ends[0], 0, 0.026) + bar(ends[1], 0, 0.026) + post(ends[0], -nearS) + post(ends[1], -nearS);   // 遠的那兩根柱子＋地上的橫條
            g += box(room, F, ends[0] + FT / 2, ends[1] - FT / 2, -hv + 0.03, hv - 0.03, SY, SY + 0.018, tone(C.shelf, -0.15), { round: 0.01 });   // 下層板（夾在兩個 U 框中間）
            g += post(ends[0], nearS) + post(ends[1], nearS) + bar(ends[0], H - 0.04, H - 0.018) + bar(ends[1], H - 0.04, H - 0.018);   // 朝鏡頭那兩根＋桌面底下的橫條
            g += box(room, F, -hu, hu, -hv, hv, H - 0.022, H, tone(C.top, -0.12), { round: 0.012 });   // 桌面
        }
        var RF2 = turnFrame(F, hu * 0.12, -hv * 0.4, 0.35);   // 遙控器：靠沙發那一側（-hv）
        if (opt.remote !== false) g += _remoteSvg(room, RF2, H, C.remote);
        var fp = [F.at(-hu, -hv, 0), F.at(hu, -hv, 0), F.at(hu, hv, 0), F.at(-hu, hv, 0)].map(S);
        return { name: '茶几', size: { d: L, w: L, l: W, h: H }, svg: '<g class="rf-ctable" data-furniture="coffeeTable" data-style="' + style + '">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(0, 0, 0)), boxes: _endCollect(), _c: at,
            _remote: { frame: RF2, y: H, color: C.remote, on: opt.remote !== false } };
    }
    function coffeeTable(room, opt) {
        opt = opt || {};
        if (opt.style === 'marble' || opt.style === 'wood' || opt.style === 'uframe') return _coffeeRect(room, opt, room.dims, isSmall(room, opt));
        var D = room.dims, small = isSmall(room, opt), R = (small ? 0.44 : 0.52) / 2, H = 0.19, TT = 0.035;
        var at = opt.at || { x: (D.iL + (small ? 0.55 : 0.61) + D.iR - (small ? 0.33 : 0.35)) / 2, z: _livingZ(room) };
        var F = turnFrame(_F0, at.x, at.z, 0);
        var C = Object.assign({ wood: '#c98e58', top: '#d9a26b', remote: '#fbf6ec' }, opt.colors || {});
        var wood = tone(C.wood), top = tone(C.top), pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), g = '';
        function S(p) { return room.project(p[0], p[1], p[2]); }
        _rfState._collect = [];
        var sh = []; for (var i = 0; i < 40; i++) { var an = i / 40 * Math.PI * 2; sh.push(S(F.at(Math.cos(an) * R * 0.95, Math.sin(an) * R * 0.95, 0))); }
        g += '<defs><filter id="' + id + 'b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.03) + '"/></filter></defs>';
        g += '<path d="' + _polyD(sh) + '" fill="#2b1a0c" opacity="0.2" filter="url(#' + id + 'b)"/>';
        [0.25, 0.75, 1.25, 1.75].map(function (k) {
            var an = k * Math.PI, cs = Math.cos(an), sn = Math.sin(an);
            return { a: [cs * R * 0.78, sn * R * 0.78], b: [cs * R * 0.5, sn * R * 0.5], d: _camDist(room, F.at(cs * R * 0.65, sn * R * 0.65, H / 2)) };
        }).sort(function (p, q) { return q.d - p.d; }).forEach(function (l) { g += slantLeg(room, F, l.a, l.b, 0.016, 0.02, 0, H - TT, wood); });
        var ring = []; for (var j = 0; j < 80; j++) { var aj = j / 80 * Math.PI * 2; ring.push(S(F.at(Math.cos(aj) * (R - 0.04), Math.sin(aj) * (R - 0.04), H))); }
        g += cyl(room, F, 0, 0, R, R, H - TT, H, top) + '<path d="' + _polyD(ring) + '" fill="' + shade(C.top, 0.1) + '" opacity="0.55"/>';
        var RF2 = turnFrame(F, R * 0.25, -R * 0.15, 0.5);   // 遙控器放的位置和方向（看電視伸手拿、放回都對這裡）
        if (opt.remote !== false) g += _remoteSvg(room, RF2, H, C.remote);
        var fp = []; for (var q = 0; q < 8; q++) { var aq = q / 8 * Math.PI * 2; fp.push(S(F.at(Math.cos(aq) * R, Math.sin(aq) * R, 0))); }
        return { name: '茶几', size: { d: R * 2, h: H }, svg: '<g class="rf-ctable" data-furniture="coffeeTable">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(0, 0, 0)), boxes: _endCollect(), _c: at,
            _remote: { frame: RF2, y: H, color: C.remote, on: opt.remote !== false } };
    }
    // 遙控器本體（茶几上那支、拿在手上那支都畫這個，只有一種長相）：F 的 V＝長邊（v 負那頭＝紅鍵、朝電視那頭），底面在 y
    // 放大 REMOTE_K 倍（照真實大小 0.05×0.14 比 Q 版拳頭還短，拿在手上整支會被拳頭蓋住）
    var REMOTE_K = 2;
    function _remoteSvg(room, F, y, col) {
        var K = REMOTE_K, pxm = room.personH / 1.7, g = box(room, F, -0.025 * K, 0.025 * K, -0.07 * K, 0.07 * K, y, y + 0.016 * K, tone(col || '#fbf6ec', -0.38), { round: 0.012 * K });
        [[0, -0.04, '#e58a8a'], [0, 0, '#a7a3a0'], [0, 0.03, '#a7a3a0']].forEach(function (b) { var c = room.project.apply(room, F.at(b[0] * K, b[1] * K, y + 0.016 * K + 0.001)); g += '<circle cx="' + _f(c[0]) + '" cy="' + _f(c[1]) + '" r="' + _f(Math.max(1, pxm * 0.008 * K)) + '" fill="' + b[2] + '"/>'; });
        return g;
    }
    // 地毯：奶油白、鼠尾草綠寬邊＋裡面一圈細綠線，平鋪在地上（flat：最先畫、走路不擋）。1.25×0.95（小房 1.0×0.8），中心預設跟茶几同一點。
    function livingRug(room, opt) {
        opt = opt || {};
        var D = room.dims, small = isSmall(room, opt), W = small ? 1.0 : 1.25, L = small ? 0.8 : 0.95;
        if ((((Math.round((+opt.rot || 0) / 90)) % 2) + 2) % 2 === 1) { var _w = W; W = L; L = _w; }   // opt.rot 轉 90／270 度：長寬對調（地毯前後左右對稱，轉 180 跟沒轉一樣）
        var at = opt.at || { x: (D.iL + (small ? 0.55 : 0.61) + D.iR - (small ? 0.33 : 0.35)) / 2, z: _livingZ(room) };
        var C = Object.assign({ mat: '#fbf6ec', edge: '#c3dab4', stripe: '#9fb7a8', trim: '#e2c48c', check: '#e9b9a2' }, opt.colors || {}), style = opt.style || 'plain';
        var pxm = room.personH / 1.7, g = '';
        function S(p) { return room.project(p[0], p[1], p[2]); }
        function quad(a, b, y) { return [[at.x - a, y, at.z - b], [at.x + a, y, at.z - b], [at.x + a, y, at.z + b], [at.x - a, y, at.z + b]].map(S); }
        var ed = tone(C.edge, -0.4), lw = _f(Math.max(1, pxm * 0.007)), fp = quad(W / 2, L / 2, 0);
        // opt.style：plain 素面（原本那款）／oval 橢圓／round 圓／star 星星／stripe 條紋／persian 波斯花紋／check 格紋；顏色照 opt.colors（mat 底、edge 邊、stripe 條紋、trim 花紋、check 格子）
        function rect(x0, z0, x1, z1, y) { return [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]].map(S); }
        function ell(a, b, y) { var pts = []; for (var i = 0; i < 72; i++) { var t = i / 72 * Math.PI * 2; pts.push(S([at.x + Math.cos(t) * a, y, at.z + Math.sin(t) * b])); } return pts; }
        function dia(cx, cz, a, b, y) { return [[cx - a, y, cz], [cx, y, cz - b], [cx + a, y, cz], [cx, y, cz + b]].map(S); }
        if (style === 'oval') {
            fp = ell(W / 2, L / 2, 0);
            g += '<path d="' + _polyD(ell(W / 2, L / 2, 0.003)) + '" fill="' + C.edge + '" stroke="' + ed.edge + '" stroke-width="' + lw + '" stroke-linejoin="round"/>';
            g += '<path d="' + _polyD(ell(W / 2 - 0.07, L / 2 - 0.07, 0.005)) + '" fill="' + C.mat + '"/>';
            g += '<path d="' + _polyD(ell(W / 2 - 0.13, L / 2 - 0.13, 0.006)) + '" fill="none" stroke="' + C.edge + '" stroke-width="' + _f(Math.max(1, pxm * 0.009)) + '" opacity="0.8"/>';
            g += '<path d="' + _polyD(ell(W / 2 - 0.25, L / 2 - 0.25, 0.006)) + '" fill="none" stroke="' + C.edge + '" stroke-width="' + _f(Math.max(1, pxm * 0.006)) + '" opacity="0.55"/>';
        } else if (style === 'round') {   // 正圓（地上是圓的，鏡頭斜看像橢圓）
            var rr = Math.min(W, L) / 2 + 0.06;
            fp = ell(rr, rr, 0);
            g += '<path d="' + _polyD(ell(rr, rr, 0.003)) + '" fill="' + C.edge + '" stroke="' + ed.edge + '" stroke-width="' + lw + '" stroke-linejoin="round"/>';
            g += '<path d="' + _polyD(ell(rr - 0.06, rr - 0.06, 0.005)) + '" fill="' + C.mat + '"/>';
            [0.16, 0.27, 0.38].forEach(function (k, i) { g += '<path d="' + _polyD(ell(rr - k, rr - k, 0.006)) + '" fill="none" stroke="' + (i % 2 ? C.trim : C.edge) + '" stroke-width="' + _f(Math.max(1, pxm * 0.008)) + '" opacity="0.85"/>'; });
        } else if (style === 'star') {   // 五角星：外圈邊色、往裡縮一圈底色、正中一顆小星
            var star = function (Ro, Ri, y) { var pts = []; for (var i = 0; i < 10; i++) { var t = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? Ri : Ro; pts.push(S([at.x + Math.cos(t) * r, y, at.z - Math.sin(t) * r])); } return pts; };
            var Ro = Math.min(W, L) / 2 + 0.16, Ri = Ro * 0.45;
            fp = star(Ro, Ri, 0);
            g += '<path d="' + _polyD(star(Ro, Ri, 0.003)) + '" fill="' + C.edge + '" stroke="' + ed.edge + '" stroke-width="' + lw + '" stroke-linejoin="round"/>';
            g += '<path d="' + _polyD(star(Ro - 0.09, Ri - 0.04, 0.005)) + '" fill="' + C.mat + '" stroke-linejoin="round"/>';
            g += '<path d="' + _polyD(star(Ro * 0.32, Ri * 0.32, 0.006)) + '" fill="' + C.trim + '"/>';
        } else if (style === 'stripe') {
            var x0 = at.x - W / 2, n = 9, bw = W / n;
            g += '<path d="' + roundPath(quad(W / 2, L / 2, 0.003), pxm * 0.02) + '" fill="' + C.mat + '" stroke="' + ed.edge + '" stroke-width="' + lw + '"/>';
            for (var i = 1; i < n; i += 2) g += '<path d="' + _polyD(rect(x0 + i * bw, at.z - L / 2, x0 + (i + 1) * bw, at.z + L / 2, 0.005)) + '" fill="' + (i % 4 === 1 ? C.stripe : C.edge) + '"/>';
            [at.x - W / 2, at.x + W / 2].forEach(function (xe, k) {   // 兩頭的流蘇
                for (var j = 1; j < 12; j++) { var z = at.z - L / 2 + L * j / 12, a = S([xe, 0.004, z]), b = S([xe + (k ? 0.04 : -0.04), 0.004, z]); g += '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + C.mat + '" stroke-width="' + lw + '" stroke-linecap="round"/>'; }
            });
        } else if (style === 'persian') {
            g += '<path d="' + _polyD(quad(W / 2, L / 2, 0.003)) + '" fill="' + C.edge + '" stroke="' + ed.edge + '" stroke-width="' + lw + '"/>';
            g += '<path d="' + _polyD(quad(W / 2 - 0.06, L / 2 - 0.06, 0.005)) + '" fill="' + C.trim + '"/>';
            g += '<path d="' + _polyD(quad(W / 2 - 0.08, L / 2 - 0.08, 0.006)) + '" fill="' + C.mat + '"/>';
            g += '<path d="' + _polyD(quad(W / 2 - 0.14, L / 2 - 0.14, 0.007)) + '" fill="none" stroke="' + C.trim + '" stroke-width="' + _f(Math.max(1, pxm * 0.007)) + '"/>';
            g += '<path d="' + _polyD(dia(at.x, at.z, W * 0.24, L * 0.26, 0.007)) + '" fill="' + C.edge + '" stroke="' + C.trim + '" stroke-width="' + _f(Math.max(1, pxm * 0.006)) + '"/>';
            g += '<path d="' + _polyD(dia(at.x, at.z, W * 0.1, L * 0.11, 0.008)) + '" fill="' + C.trim + '"/>';
            [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { g += '<path d="' + _polyD(dia(at.x + q[0] * (W / 2 - 0.23), at.z + q[1] * (L / 2 - 0.22), 0.06, 0.05, 0.008)) + '" fill="' + C.trim + '"/>'; });
            [at.x - W / 2, at.x + W / 2].forEach(function (xe, k) {   // 兩頭的流蘇
                for (var j = 1; j < 14; j++) { var z = at.z - L / 2 + L * j / 14, a = S([xe, 0.004, z]), b = S([xe + (k ? 0.045 : -0.045), 0.004, z]); g += '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + C.trim + '" stroke-width="' + lw + '" stroke-linecap="round"/>'; }
            });
        } else if (style === 'check') {
            var iw = W - 0.16, il = L - 0.16, nx = Math.max(4, Math.round(iw / 0.13)), nz = Math.max(3, Math.round(il / 0.13)), cw = iw / nx, cl = il / nz, cx0 = at.x - iw / 2, cz0 = at.z - il / 2, cells = '';
            g += '<path d="' + roundPath(quad(W / 2, L / 2, 0.003), pxm * 0.03) + '" fill="' + C.edge + '" stroke="' + ed.edge + '" stroke-width="' + lw + '"/>';
            g += '<path d="' + _polyD(quad(iw / 2, il / 2, 0.005)) + '" fill="' + C.mat + '"/>';
            for (var cx = 0; cx < nx; cx++) for (var cz = 0; cz < nz; cz++) if ((cx + cz) % 2) cells += '<path d="' + _polyD(rect(cx0 + cx * cw, cz0 + cz * cl, cx0 + (cx + 1) * cw, cz0 + (cz + 1) * cl, 0.006)) + '"/>';
            g += '<g fill="' + C.check + '">' + cells + '</g>';
        } else {
            g += '<path d="' + roundPath(quad(W / 2, L / 2, 0.003), pxm * 0.05) + '" fill="' + C.edge + '" stroke="' + ed.edge + '" stroke-width="' + lw + '"/>';
            g += '<path d="' + roundPath(quad(W / 2 - 0.08, L / 2 - 0.08, 0.005), pxm * 0.035) + '" fill="' + C.mat + '"/>';
            g += '<path d="' + roundPath(quad(W / 2 - 0.12, L / 2 - 0.12, 0.006), pxm * 0.03) + '" fill="none" stroke="' + C.edge + '" stroke-width="' + _f(Math.max(1, pxm * 0.009)) + '" opacity="0.9"/>';
        }
        return { name: '地毯', size: { w: W, l: L, h: 0.01 }, svg: '<g class="rf-rug" data-furniture="livingRug">' + g + '</g>', footprint: fp, depth: _camDist(room, [at.x, 0, at.z]) + 100, flat: true };
    }
    // ═══ 客廳：鞋櫃、落地燈、盆栽（進門換鞋／開燈的動作在後面）═══
    // 鞋櫃：奶油白櫃身、淺木檯面、底下一條踢腳、前面兩扇鼠尾草綠門（木頭圓把手）。0.65×0.28 高 0.62（小房 0.50×0.26×0.55）。
    //   預設靠右牆最前面（門口旁邊，進門就到）；place／along 跟電視櫃同一套。
    //   opt.open 0～1＝兩扇門從外側門軸往房間那邊轉開（跟吊櫃同一招），裡面兩層、每層兩雙鞋。spots.use＝換鞋時站哪。
    function shoeCabinet(room, opt) {
        opt = opt || {};
        var D = room.dims, small = isSmall(room, opt), W = small ? 0.50 : 0.65, L = small ? 0.26 : 0.28, H = small ? 0.55 : 0.62, gap = opt.gap != null ? opt.gap : 0.03;
        var place = opt.place || 'rightWall';
        var along = opt.along != null ? opt.along : (place === 'back' ? 0.1 : Math.max(0.05, D.iB - D.iF - gap - W - (small ? 0.02 : 0.1)));   // 小房：貼最前面，才不會撞到電視櫃
        var F = wallLine(room, place, along, W, gap);
        var C = Object.assign({ body: '#f6efe2', top: '#d9a26b', door: '#c3dab4', knob: '#c98e58', inner: '#e8dcc8' }, opt.colors || {});
        var body = tone(C.body, -0.32), topC = tone(C.top), knob = tone(C.knob, -0.4), door = tone(C.door, -0.42);
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), g = '', cam = room.cam, open = Math.max(0, Math.min(1, +opt.open || 0));
        function S(p) { return room.project(p[0], p[1], p[2]); }
        _rfState._collect = [];
        g += _shadowUnder(room, F, W, L, id, 0.22);
        var BASE = 0.05, TT = 0.025, CB = BASE + 0.012, CT = H - TT - 0.012, DT = 0.018, m = 0.022;
        g += box(room, F, 0.02, W - 0.02, 0.02, L - 0.03, 0, BASE + 0.005, tone(shade(C.body, -0.2), -0.35), { round: 0.01 });   // 踢腳（往裡縮一點）
        var bodyP = box(room, F, 0, W, 0, L, BASE, H - TT + 0.004, body, { round: 0.02 }), g0 = g; g = '';
        // 開著：櫃口裡面（深一點的米色）→ 下層板＋兩雙鞋 → 中層板＋兩雙鞋（上層在上面、後畫），全部裁在櫃口裡
        if (open > 0.01) {
            var oq = [F.at(m, L + 0.001, CB), F.at(W - m, L + 0.001, CB), F.at(W - m, L + 0.001, CT), F.at(m, L + 0.001, CT)].map(S), cid = id + 'c';
            var ins = '<path d="' + _polyD(oq) + '" fill="' + shade(C.inner, -0.22) + '"/>', shelfC = tone(C.inner, -0.3);
            var pairs = [['#e58a8a', '#ffffff'], ['#7f95b8', '#f4f1ea'], ['#f0cf72', '#fff8e6'], ['#8a6a52', '#d8c3a0']];
            [CB, (CB + CT) / 2].forEach(function (sy, si) {
                ins += box(room, F, m, W - m, 0.02, L, sy, sy + 0.012, shelfC, { round: 0.004 });
                var y0 = sy + 0.012, sl = 0.15, sw2 = 0.055, list = [];
                [0.27, 0.73].forEach(function (f, pi) {
                    var k2 = si * 2 + pi, sv = opt.slots && opt.slots[k2] !== undefined ? opt.slots[k2] : { c: pairs[k2] }, cu = m + (W - 2 * m) * f;
                    if (!sv) return;   // 空格（換鞋：鞋拿出來了）
                    [-1, 1].forEach(function (sd) { var u = cu + sd * (sw2 / 2 + 0.006); list.push({ u: u, c: sv.c, flat: sv.flat, d: _camDist(room, F.at(u, L - 0.03 - sl / 2, y0)) }); });
                });
                list.sort(function (a, b) { return b.d - a.d; }).forEach(function (s) {
                    var v1 = L - 0.025, v0 = v1 - sl;
                    ins += box(room, F, s.u - sw2 / 2, s.u + sw2 / 2, v0, v1, y0, y0 + 0.014, tone(s.c[1], -0.3), { round: 0.008 });   // 鞋底
                    if (s.flat) ins += box(room, F, s.u - sw2 / 2 + 0.002, s.u + sw2 / 2 - 0.002, v1 - 0.075, v1 - 0.012, y0 + 0.012, y0 + 0.03, tone(s.c[0], -0.38), { round: 0.014 });   // 拖鞋：前面一條寬帶
                    else ins += box(room, F, s.u - sw2 / 2 + 0.003, s.u + sw2 / 2 - 0.003, v0 + 0.005, v1 - 0.01, y0 + 0.012, y0 + 0.05, tone(s.c[0], -0.38), { round: 0.022 });   // 鞋身（圓頭）
                });
            });
            g += '<clipPath id="' + cid + '"><path d="' + _polyD(oq) + '"/></clipPath><g clip-path="url(#' + cid + ')">' + ins + '</g>';
        }
        // 兩扇門：門軸在外側兩邊；遠的那扇先畫
        var dw = W / 2 - 0.004, yc = (CB + CT) / 2, dOpen = opt.doors || [open, open];   // doors＝[近的那扇（u=0，靠房間前面）, 遠的那扇] 各開多少（換鞋只開遠的）
        [[0, 1], [W, -1]].map(function (hd, di) {
            var ang = Math.max(0, Math.min(1, +dOpen[di] || 0)) * 100 * Math.PI / 180, t1 = turnFrame(F, hd[0], L, ang), fe = [t1.U[0] * hd[1], t1.U[1] * hd[1]], sg = (fe[0] * F.V[0] + fe[1] * F.V[1] < 0) ? -1 : 1;
            var Fd = turnFrame(F, hd[0], L, sg * ang), du0 = hd[1] > 0 ? 0 : -dw, du1 = du0 + dw;
            var dc = Fd.at((du0 + du1) / 2, DT, yc), outVis = Fd.V[0] * (cam[0] - dc[0]) + Fd.V[1] * (cam[2] - dc[2]) > 0;
            var dr = box(room, Fd, du0, du1, 0, DT, CB, CT, door, { round: 0.016 });
            if (outVis) {   // 門面一圈淺淺的框線
                var pq = [Fd.at(du0 + 0.028, DT + 0.001, CB + 0.03), Fd.at(du1 - 0.028, DT + 0.001, CB + 0.03), Fd.at(du1 - 0.028, DT + 0.001, CT - 0.03), Fd.at(du0 + 0.028, DT + 0.001, CT - 0.03)].map(S);
                dr += '<path d="' + roundPath(pq, pxm * 0.012) + '" fill="none" stroke="' + door.edge + '" stroke-width="' + _f(Math.max(1, pxm * 0.007)) + '" opacity="0.45"/>';
            }
            var ku = hd[1] * (dw - 0.035), kb = box(room, Fd, ku - 0.013, ku + 0.013, DT, DT + 0.016, yc + 0.04, yc + 0.066, knob, { round: 0.011 });
            return { svg: outVis ? dr + kb : kb + dr, d: _camDist(room, dc) };
        }).sort(function (a, b) { return b.d - a.d; }).forEach(function (q) { g += q.svg; });
        g = g0 + _rfCore.frontPart(room, F, L, bodyP, g);
        g += box(room, F, -0.008, W + 0.008, -0.004, L + 0.02, H - TT, H, topC, { round: 0.015 });
        var fp = [F.at(0, 0, 0), F.at(W, 0, 0), F.at(W, L, 0), F.at(0, L, 0)].map(S), st = F.at(W / 2, L + 0.2, 0), st2 = F.at(W * 0.7, L + 0.19, 0);
        return { name: '鞋櫃', place: place, open: open, size: { w: W, l: L, h: H }, svg: '<g class="rf-shoes" data-furniture="shoeCabinet">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(W / 2, L / 2, 0)), boxes: _endCollect(), _frame: F,
            spots: { use: { x: st[0], z: st[2], view: place === 'back' ? 'back' : 'side', mirror: place === 'rightWall' }, shoes: { x: st2[0], z: st2[2], view: 'side', mirror: place === 'rightWall' } } };   // shoes＝換鞋站遠的那半前面（只開遠的那扇門，近的門才不會擋到人）
    }
    // 落地燈：木頭圓底盤＋淺木細桿＋奶油白筒狀燈罩（上窄下寬），高 0.85（1.00 凸出牆頂太多、太突兀）。小房 ×0.9。
    //   opt.at＝{x,z}；不給＝後牆左角（沙發遠的那頭旁邊）。opt.on 0～1＝開燈：燈罩亮暖黃、外面一圈光暈、地上一圈暖光。
    function floorLamp(room, opt) {
        opt = opt || {};
        var D = room.dims, small = isSmall(room, opt), k = small ? 0.9 : 1;
        var at = opt.at || { x: D.iL + 0.2, z: D.iB - 0.2 };
        var F = turnFrame(_F0, at.x, at.z, 0);
        var C = Object.assign({ base: '#c98e58', pole: '#d9a26b', shade: '#fbf3e3', glow: '#ffe2a0' }, opt.colors || {});
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), g = '', on = Math.max(0, Math.min(1, +opt.on || 0));
        function S(p) { return room.project(p[0], p[1], p[2]); }
        function ring(r, y, n) { var o = []; n = n || 56; for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; o.push(S(F.at(Math.cos(a) * r, Math.sin(a) * r, y))); } return o; }
        _rfState._collect = [];
        var SR0 = 0.115 * k, SR1 = 0.09 * k, SY0 = 0.64 * k, SY1 = 0.85 * k;
        // 光線用放射漸層（中間淡黃、邊緣淡到沒有），不靠模糊濾鏡（選中時濾鏡會被蓋掉、變成硬邊一圈）；燈矮一點（1.00→0.85）、燈罩小一點
        g += '<defs><filter id="' + id + 'b" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.03) + '"/></filter>' +
            '<radialGradient id="' + id + 'g"><stop offset="0" stop-color="' + C.glow + '" stop-opacity="1"/><stop offset="0.45" stop-color="' + C.glow + '" stop-opacity="0.45"/><stop offset="1" stop-color="' + C.glow + '" stop-opacity="0"/></radialGradient></defs>';
        if (on > 0.01) g += '<path d="' + _polyD(ring(0.5 * k, 0.002, 32)) + '" class="rf-glow" fill="url(#' + id + 'g)" opacity="' + _f(0.38 * on) + '"/>';   // 地上一圈暖光（燈腳那邊最亮、往外淡掉）
        g += '<path d="' + _polyD(ring(0.12 * k, 0)) + '" fill="#2b1a0c" opacity="0.22" filter="url(#' + id + 'b)"/>';
        if (on > 0.01) { var hc = S(F.at(0, 0, (SY0 + SY1) / 2)), hr = pxm * 0.24 * k; g += '<circle cx="' + _f(hc[0]) + '" cy="' + _f(hc[1]) + '" r="' + _f(hr) + '" class="rf-glow" fill="url(#' + id + 'g)" opacity="' + _f(0.5 * on) + '"/>'; }   // 燈罩外一圈淡淡光暈
        g += cyl(room, F, 0, 0, 0.11 * k, 0.1 * k, 0, 0.026, tone(C.base, -0.4));
        g += cyl(room, F, 0, 0, 0.013, 0.013, 0.026, SY0 + 0.04, tone(C.pole, -0.45));
        var sc = on > 0.01 ? { top: '#fff6d8', side: '#fff0c6', front: '#ffe9b4', edge: shade('#e9c47a', -0.15) } : tone(C.shade, -0.3);
        g += cyl(room, F, 0, 0, SR0, SR1, SY0, SY1, sc, { top: on > 0.01 ? '#fffbe8' : shade(C.shade, -0.14) });   // 上面開口看得到燈罩裡面
        var fp = []; for (var q = 0; q < 8; q++) { var aq = q / 8 * Math.PI * 2; fp.push(S(F.at(Math.cos(aq) * 0.12 * k, Math.sin(aq) * 0.12 * k, 0))); }
        var rightSide = at.x <= (D.iL + D.iR) / 2, sx = rightSide ? at.x + 0.35 * k : at.x - 0.35 * k, sz = Math.min(D.iB - 0.16, Math.max(D.iF + 0.16, at.z - 0.02));
        return { name: '落地燈', on: on, size: { d: 0.23 * k, h: SY1 }, svg: '<g class="rf-lamp" data-furniture="floorLamp">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(0, 0, 0)), boxes: _endCollect(), _c: at,
            spots: { use: { x: sx, z: sz, view: 'side', mirror: !rightSide } } };
    }
    // 盆栽：奶油白圓盆（上寬下窄＋一圈盆緣）、咖啡色土、九片鼠尾草綠橢圓葉從土裡往外散開、尾巴垂一點。寬 0.26 高 0.48（小房 ×0.9）。
    //   opt.at＝{x,z}；不給＝後牆靠右（電視櫃遠的那頭旁邊、別被電視擋）。葉子都長在盆口以上、一片片照離鏡頭遠近排（遠的先），背面朝鏡頭的那片暗一點。
    function pottedPlant(room, opt) {
        opt = opt || {};
        var D = room.dims, small = isSmall(room, opt), k = small ? 0.9 : 1;
        var at = opt.at || { x: D.iR - (small ? 0.36 : 0.44), z: D.iB - 0.18 };   // 後牆、右角往左一點（放角落會被電視切一半）
        var F = turnFrame(_F0, at.x, at.z, 0);
        var C = Object.assign({ pot: '#f6efe2', rim: '#efe3cd', soil: '#7a5638', leaf: '#a3c98f', leaf2: '#8bb877', vein: '#e3f0d6' }, opt.colors || {});
        var pxm = room.personH / 1.7, id = 'rf' + (++_rfState.UIDN), g = '', cam = room.cam;
        function S(p) { return room.project(p[0], p[1], p[2]); }
        function ring(r, y, n) { var o = []; n = n || 56; for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; o.push(S(F.at(Math.cos(a) * r, Math.sin(a) * r, y))); } return o; }
        _rfState._collect = [];
        var PR = 0.12 * k, PH = 0.2 * k, sw = Math.max(1, pxm * 0.009);
        g += '<defs><filter id="' + id + 'b" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="' + _f(pxm * 0.03) + '"/></filter></defs>';
        g += '<path d="' + _polyD(ring(PR * 1.05, 0)) + '" fill="#2b1a0c" opacity="0.22" filter="url(#' + id + 'b)"/>';
        g += cyl(room, F, 0, 0, PR * 0.74, PR * 0.96, 0, PH - 0.03 * k, tone(C.pot, -0.32));
        g += cyl(room, F, 0, 0, PR, PR + 0.006, PH - 0.035 * k, PH, tone(C.rim, -0.34));
        g += '<path d="' + _polyD(ring(PR - 0.012, PH - 0.006)) + '" fill="' + C.soil + '"/>';
        // 葉子：從土中間往外（az 方向）伸、仰角 el、往下垂 droop；寬度方向＝水平、扭一點點
        var seed = 11; function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
        var leaves = [];
        for (var i = 0; i < 9; i++) {
            var inner = i % 3 === 0, az = i / 9 * Math.PI * 2 + (rnd() - 0.5) * 0.5;
            var el = inner ? 1.15 + rnd() * 0.2 : 0.55 + rnd() * 0.3, Lf = (inner ? 0.27 : 0.2 + rnd() * 0.06) * k, Wd = (0.05 + rnd() * 0.012) * k, droop = inner ? 0.25 : 0.38, tw = (rnd() - 0.5) * 0.6;
            var dh = [Math.cos(az), Math.sin(az)], side = [-Math.sin(az) * Math.cos(tw), Math.sin(tw), Math.cos(az) * Math.cos(tw)];
            var B = [Math.cos(az) * 0.015, PH - 0.004, Math.sin(az) * 0.015], pl = 0.05 * k;
            var ctr = function (s) { var r = Math.cos(el) * Lf * s + 0.012, y = B[1] + pl + Math.sin(el) * Lf * s - droop * Lf * s * s; return [B[0] + dh[0] * r, y, B[2] + dh[1] * r]; };
            var L1 = [], R1 = [], mid = [];
            for (var j = 0; j <= 14; j++) {
                var s = j / 14, c = ctr(s), w = Wd * Math.sqrt(Math.max(0, 1 - Math.pow(2 * s - 1, 2))) * (1 - 0.2 * s);   // 橢圓葉、兩頭圓（預設一律圓角）
                L1.push(S(F.at(c[0] + side[0] * w, c[2] + side[2] * w, c[1] + side[1] * w))); R1.push(S(F.at(c[0] - side[0] * w, c[2] - side[2] * w, c[1] - side[1] * w)));
                if (j >= 1 && j <= 12) mid.push(S(F.at(c[0], c[2], c[1] + 0.001)));
            }
            var c5 = ctr(0.5), c6 = ctr(0.55), tg = [c6[0] - c5[0], c6[1] - c5[1], c6[2] - c5[2]];
            var nrm = [tg[1] * side[2] - tg[2] * side[1], tg[2] * side[0] - tg[0] * side[2], tg[0] * side[1] - tg[1] * side[0]];
            if (nrm[1] < 0) nrm = nrm.map(function (x) { return -x; });   // 朝上那面＝正面
            var w5 = F.at(c5[0], c5[2], c5[1]), face = nrm[0] * (cam[0] - w5[0]) + nrm[1] * (cam[1] - w5[1]) + nrm[2] * (cam[2] - w5[2]) > 0;
            var col = i % 2 ? C.leaf2 : C.leaf, fill = face ? col : shade(col, -0.16), p0 = S(F.at(B[0], B[2], B[1])), p1 = S(F.at(ctr(0)[0], ctr(0)[2], ctr(0)[1]));
            var svg = '<line x1="' + _f(p0[0]) + '" y1="' + _f(p0[1]) + '" x2="' + _f(p1[0]) + '" y2="' + _f(p1[1]) + '" stroke="' + shade(C.leaf2, -0.3) + '" stroke-width="' + _f(sw * 1.6) + '" stroke-linecap="round"/>';
            svg += '<path d="' + _polyD(L1.concat(R1.reverse())) + '" fill="' + fill + '" stroke="' + shade(col, -0.4) + '" stroke-width="' + _f(sw) + '" stroke-linejoin="round"/>';
            if (face) svg += '<path d="M ' + mid.map(function (p) { return _f(p[0]) + ' ' + _f(p[1]); }).join(' L ') + '" fill="none" stroke="' + C.vein + '" stroke-width="' + _f(sw * 0.9) + '" stroke-linecap="round" opacity="0.85"/>';
            leaves.push({ svg: svg, d: _camDist(room, w5) });
        }
        leaves.sort(function (a, b) { return b.d - a.d; }).forEach(function (l) { g += l.svg; });
        var fp = []; for (var q = 0; q < 8; q++) { var aq = q / 8 * Math.PI * 2; fp.push(S(F.at(Math.cos(aq) * PR, Math.sin(aq) * PR, 0))); }
        return { name: '盆栽', size: { d: _f(PR * 2), h: 0.48 * k }, svg: '<g class="rf-plant" data-furniture="pottedPlant">' + g + '</g>', footprint: fp, depth: _camDist(room, F.at(0, 0, 0)), boxes: _endCollect(), _c: at };
    }
    // 電視這一刻開多少 → 直接丟 tvStand(room, actionTV(id,t))
    function actionTV(id, t) {
        var A = ACTIONS[id]; if (!A || !A.tv) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { on: _sampleOnce(A.tv, u, function (k) { return k.v; }), t: t };
    }
    // 茶几這一刻有沒有遙控器：拿在手上那段（remoteHand）桌上沒有 → 直接丟 coffeeTable(room, actionCoffeeTable(id,t))
    function actionCoffeeTable(id, t) {
        var A = ACTIONS[id], w = A && (A.remoteHand || A.remoteHeld); if (!w) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return { remote: !(u >= w[0] && u <= w[1]) };
    }
    // 手上那支遙控器：跟茶几上同一個 _remoteSvg，用房間座標畫好再換算回衣櫥那一格的座標，放進近手（fist-left）那組＝被拳頭握著。
    //   inner＝衣櫥那一格；P＝{ pos（坐：actionSeat 回傳；站：{x,z,y:0,sit:0}）, box, seatY, mirror, personH, table（茶几物件，給位置和顏色）, tv（電視櫃物件，給方向）,
    //     w（0～1：近手拳頭伸到茶几上遙控器握把那點的份量）, held（這格在手上）, turn（0＝桌上那個方向、1＝紅鍵朝電視）, press（-1 或按鍵那一下 0～1）}
    function remoteHand(room, inner, P) {
        var pos = P.pos, fb = P.box;
        var at0 = inner.indexOf('<g data-mochi="fist-left"'), m = at0 < 0 ? null : inner.slice(at0).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+)[ ,]+([-\d.]+)\)/);
        if (!m || !fb) return inner;
        // 衣櫥那一格 ↔ 房間畫面：照 personSeated／personStanding 的 transform（at＋縮放 k、鏡像、以腳底／屁股那點對齊；站著＝sit 0）
        var H = P.personH || 1.7 * 135 / 200, pa = room.project(pos.x, 0, pos.z), ph = room.project(pos.x, H, pos.z), pat = room.project(pos.x, pos.y || 0, pos.z);
        var k = Math.round((pa[1] - ph[1]) / (fb.h - 16) * 10000) / 10000, footY = fb.y + fb.h - 8, cx = fb.x + fb.w / 2;
        var fyy = footY + ((P.seatY || footY - 38) - footY) * (pos.sit || 0), sx = P.mirror ? -k : k;
        function toFrame(s) { return [cx + (s[0] - pat[0]) / sx, fyy + (s[1] - pat[1]) / k]; }
        function toScreen(f) { return [pat[0] + sx * (f[0] - cx), pat[1] + k * (f[1] - fyy)]; }
        var tb = P.table && P.table._remote ? P.table._remote : null;
        // 朝電視的方向（地面上）：遙控器 V 軸反過來對著電視（紅鍵那頭朝電視）
        var seat = [pos.x, pos.z], tvc = null;
        if (P.tv && P.tv._frame && P.tv.size) { var tc = P.tv._frame.at(P.tv.size.w / 2, P.tv.size.l / 2, 0); tvc = [tc[0], tc[2]]; }
        var dx = tvc ? tvc[0] - seat[0] : (P.mirror ? 1 : -1), dz = tvc ? tvc[1] - seat[1] : 0, dl = Math.hypot(dx, dz) || 1;
        var aTV = Math.atan2(-dz / dl, -dx / dl);
        function frameAt(ang, o) { var V = [Math.cos(ang), Math.sin(ang)], U = [V[1], -V[0]]; return { U: U, V: V, at: function (a, b, y) { return [o[0] + U[0] * a + V[0] * b, y, o[1] + U[1] * a + V[1] * b]; } }; }
        var fist = [+m[1], +m[2]], w = tb ? (P.w || 0) : 0, grip = 0.035 * REMOTE_K, aTb = tb ? Math.atan2(tb.frame.V[1], tb.frame.V[0]) : aTV, svg = inner;
        if (w > 0) {   // 拳頭伸到桌上那支的握把那點
            var gp = toFrame(room.project.apply(room, tb.frame.at(0, grip, tb.y + 0.016 * REMOTE_K)));
            var nf = [fist[0] + (gp[0] - fist[0]) * w, fist[1] + (gp[1] - fist[1]) * w];
            svg = svg.slice(0, at0) + svg.slice(at0).replace(m[0], '<g data-mochi="fist-left" transform="translate(' + _f(nf[0]) + ' ' + _f(nf[1]) + ')');
            fist = nf;
        }
        if (!P.held) return svg;
        var turn = tb ? (P.turn == null ? 1 : P.turn) : 1, da = aTV - aTb; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
        var y0 = tb ? tb.y : 0.19, o0 = tb ? tb.frame.at(0, 0, 0) : [seat[0], 0, seat[1]], Fh = frameAt(aTb + da * turn, [o0[0], o0[2]]);
        var keep = _rfState._collect; _rfState._collect = null;   // 手上那支不進三渲二的盒子清單
        var rs = _remoteSvg(room, Fh, y0, tb ? tb.color : null);
        _rfState._collect = keep;
        var gs = room.project.apply(room, Fh.at(0, grip, y0 + 0.016 * REMOTE_K)), fs = toScreen(fist), ox = fs[0] - gs[0], oy = fs[1] - gs[1];
        // 按鍵那一下：尖端亮紅點＋兩道紅外線弧（照畫面上遙控器指的方向）
        var pressK = P.press == null ? -1 : P.press;
        if (pressK >= 0) {
            var tip = room.project.apply(room, Fh.at(0, -0.072 * REMOTE_K, y0 + 0.008 * REMOTE_K)), mid = room.project.apply(room, Fh.at(0, 0, y0 + 0.008 * REMOTE_K));
            var ux = tip[0] - mid[0], uy = tip[1] - mid[1], ul = Math.hypot(ux, uy) || 1, pxm = room.personH / 1.7, op = Math.sin(Math.PI * pressK);
            ux /= ul; uy /= ul;
            var arc = function (d, hw) { var c0 = [tip[0] + ux * d, tip[1] + uy * d], n = [-uy, ux]; return 'M ' + _f(c0[0] + n[0] * hw - ux * hw * 0.5) + ' ' + _f(c0[1] + n[1] * hw - uy * hw * 0.5) + ' Q ' + _f(c0[0] + ux * hw * 0.4) + ' ' + _f(c0[1] + uy * hw * 0.4) + ' ' + _f(c0[0] - n[0] * hw - ux * hw * 0.5) + ' ' + _f(c0[1] - n[1] * hw - uy * hw * 0.5); };
            rs += '<g class="rf-remote-ir" opacity="' + _f(0.55 + 0.45 * op) + '"><circle cx="' + _f(tip[0]) + '" cy="' + _f(tip[1]) + '" r="' + _f(pxm * 0.012) + '" fill="#e58a8a"/>' +
                '<path d="' + arc(pxm * 0.03, pxm * 0.022) + '" fill="none" stroke="#e58a8a" stroke-width="' + _f(pxm * 0.009) + '" stroke-linecap="round"/>' +
                '<path d="' + arc(pxm * 0.06, pxm * 0.036) + '" fill="none" stroke="#e58a8a" stroke-width="' + _f(pxm * 0.008) + '" stroke-linecap="round" opacity="' + _f(0.5 + 0.5 * pressK) + '"/></g>';
        }
        var g = '<g class="rf-remote" transform="translate(' + _f(cx) + ' ' + _f(fyy) + ') scale(' + (1 / sx).toFixed(5) + ' ' + (1 / k).toFixed(5) + ') translate(' + _f(-pat[0] + ox) + ' ' + _f(-pat[1] + oy) + ')">' + rs + '</g>';
        // 放進近手那組裡當第一個（拳頭蓋在它上面＝握著）：坐沙發時近手會在扶手之上補畫一次（personSeated），遙控器要跟著一起在扶手前面
        var at1 = svg.indexOf('<g data-mochi="fist-left"'), gt = svg.indexOf('>', at1), tag = svg.slice(at1, gt), ops = [], mm, re = /(translate|rotate|scale)\(([^)]*)\)/g;
        var tr = (/transform="([^"]*)"/.exec(tag) || [])[1] || '';
        while ((mm = re.exec(tr))) { var v = mm[2].trim().split(/[\s,]+/).map(Number); ops.unshift(mm[1] === 'translate' ? 'translate(' + _f(-v[0]) + ' ' + _f(-(v[1] || 0)) + ')' : mm[1] === 'rotate' ? 'rotate(' + _f(-v[0]) + ')' : 'scale(' + (1 / v[0]).toFixed(5) + ' ' + (1 / (v.length > 1 ? v[1] : v[0])).toFixed(5) + ')'); }
        return svg.slice(0, gt + 1) + '<g transform="' + ops.join(' ') + '">' + g + '</g>' + svg.slice(gt + 1);
    }
    // 0→1→0 的份量：r＝[a,b,c,d]（a→b 上去、b～c 停著、c→d 下來），兩頭放慢
    function _bump(u, r) { var q = u <= r[0] || u >= r[3] ? 0 : u < r[1] ? (u - r[0]) / (r[1] - r[0]) : u <= r[2] ? 1 : (r[3] - u) / (r[3] - r[2]); return q * q * (3 - 2 * q); }
    function _ease(q) { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); }
    // 看電視那一格的遙控器：P.hold＝'reach'（坐著伸手從茶几拿、看完放回去）／'hand'（一開始就在手上：沒茶几、桌上沒有、或先走去茶几拿過了）／'none'（這人不拿）
    function tvRemote(room, inner, t, P) {
        var A = ACTIONS.watchTV; if (!A || !P || P.hold === 'none') return inner;
        var u = Math.max(0, Math.min(1, t / A.len)), hand = P.hold === 'hand' || !(P.table && P.table._remote), r0 = A.reach[0], r1 = A.reach[1];
        var press = -1; (A.remotePress || []).forEach(function (r) { if (u >= r[0] && u <= r[1]) press = (u - r[0]) / (r[1] - r[0]); });
        var turn = hand ? 1 : u < r0[3] ? _ease((u - r0[2]) / (r0[3] - r0[2])) : u > r1[0] ? _ease((r1[1] - u) / (r1[1] - r1[0])) : 1;
        return remoteHand(room, inner, Object.assign({}, P, { w: hand ? 0 : Math.max(_bump(u, r0), _bump(u, r1)), held: hand || (u >= A.remoteHand[0] && u <= A.remoteHand[1]), turn: turn, press: press }));
    }
    // 走去茶几拿遙控器（remoteGet）／放回去（remoteBack）那一格：站在茶几旁、彎腰、拳頭貼到握把那點
    function remoteFetch(room, inner, id, t, P) {
        var A = ACTIONS[id]; if (!A || !A.pick) return inner;
        var u = Math.max(0, Math.min(1, t / A.len)), get = id === 'remoteGet';
        return remoteHand(room, inner, Object.assign({}, P, { w: _bump(u, A.reach), held: get ? u >= A.pick : u < A.pick, turn: get ? _ease((u - A.reach[2]) / (A.reach[3] - A.reach[2])) : _ease((A.reach[1] - u) / (A.reach[1] - A.reach[0])) }));
    }
    // 拿著遙控器走路那一格（走去沙發／走回茶几）
    function remoteWalk(room, inner, P) { return remoteHand(room, inner, Object.assign({}, P, { w: 0, held: true, turn: 1 })); }
    // 落地燈這一刻亮多少 → 直接丟 floorLamp(room, actionLamp(id,t,dir))；dir='off'＝關燈
    function actionLamp(id, t, dir) {
        var A = ACTIONS[id]; if (!A || !A.lamp) return {};
        var u = Math.max(0, Math.min(1, t / A.len)), v = _sampleOnce(A.lamp, u, function (k) { return k.v; });
        return { on: dir === 'off' ? 1 - v : v };
    }
        // 坐沙發看電視（含拿遙控器）：走到沙發前 → 跳上去坐（跟坐餐椅同一套 sit／land／move、actionSeat／personSeated）
        //   → 伸手從茶几拿遙控器（remoteHeld：茶几上消失、畫在近手裡）→ 舉起來對準電視按開關（remotePress 亮紅燈＋紅外線波紋，tv 開）
        //   → 握著遙控器看著笑兩次（頭往後仰一下、beam）→ 再舉起來按關掉 → 彎身放回茶几 → 跳下來。
        ACTIONS.watchTV = { name: '看電視', len: 12.0, view: 'side', keys: [
            { t: 0 },
            { t: .205 },
            { t: .235, body: { rot: -7, dy: 4 }, head: { rot: -8, dy: 4 }, fists: [{ dx: -72, dy: 16, rot: 14 }, {}] },   // 伸手從茶几拿遙控器
            { t: .278, fists: [{ dx: -68, dy: -36, rot: -18 }, {}] },                                                    // 舉起遙控器按開電視
            { t: .315 },
            { t: .36, expr: 'happy' },
            { t: .44, head: { rot: -2 }, expr: 'happy' },
            { t: .47, body: { rot: 3, dy: 1 }, head: { rot: 7, dy: 2 }, expr: 'beam' },    // 哈哈
            { t: .5, head: { rot: -1 }, expr: 'beam' },
            { t: .53, body: { rot: 3, dy: 1 }, head: { rot: 7, dy: 2 }, expr: 'beam' },
            { t: .58, expr: 'happy' },
            { t: .66, head: { rot: -3 }, expr: 'happy' },
            { t: .69, body: { rot: 3, dy: 1 }, head: { rot: 7, dy: 2 }, expr: 'beam' },
            { t: .73, expr: 'happy' },
            { t: .795 },
            { t: .83, fists: [{ dx: -68, dy: -36, rot: -18 }, {}] },                                                     // 舉起遙控器按關電視
            { t: .875, body: { rot: -7, dy: 4 }, head: { rot: -8, dy: 4 }, fists: [{ dx: -72, dy: 16, rot: 14 }, {}] },  // 放回茶几
            { t: .905 },
            { t: 1 } ],
          sit: [{ t: 0, v: 0 }, { t: .12, v: 0 }, { t: .2, v: 1 }, { t: .905, v: 1 }, { t: .96, v: 0 }, { t: 1, v: 0 }],
          land: [.2, .25],
          move: [{ t: 0, v: 0 }, { t: .1, v: 1 }, { t: .96, v: 1 }, { t: 1, v: 0 }],
          tv: [{ t: 0, v: 0 }, { t: .275, v: 0 }, { t: .286, v: 1 }, { t: .83, v: 1 }, { t: .845, v: 0 }, { t: 1, v: 0 }],
          remoteHand: [.24, .875],   // 手上這段遙控器由本檔 tvRemote 畫（跟茶几上同一支）；不叫 remoteHeld，核心那支另外畫的就不會出來
          reach: [[.205, .232, .248, .28], [.83, .862, .882, .905]],   // 拳頭伸到茶几上遙控器那點的份量：a→b 伸過去、b～c 貼著、c→d 收回
          remotePress: [[.265, .298], [.818, .85]] };
        // 一起看、不拿遙控器的那個人（沙發兩人坐）：時間軸、坐下站起來跟 watchTV 一模一樣（呼叫端照 watchTV 算坐好了沒），
        //   只拿掉伸手拿／舉遙控器／放回去那幾格的拳頭和彎腰，空手不會對著電視比。
        ACTIONS.watchTVBuddy = Object.assign({}, ACTIONS.watchTV, { name: '一起看電視', remoteHand: null, reach: null, remotePress: null,
            keys: ACTIONS.watchTV.keys.map(function (k) { var o = Object.assign({}, k); if (o.fists) { delete o.fists; delete o.body; delete o.head; } return o; }) });
        // 去茶几拿遙控器（茶几離沙發太遠、坐著伸手拿不到時，看電視前先來這裡）：站茶几旁 → 彎腰、近手伸到遙控器 → 拿起來（pick）→ 站直。
        //   拳頭貼到遙控器那點由 remoteFetch 照 reach 份量算（茶几擺哪都對得上），keys 只給身體彎下去和手大概的方向。remoteBack＝反過來放回原位。
        ACTIONS.remoteGet = { name: '拿遙控器', len: 2.0, view: 'side', keys: [
            { t: 0 },
            { t: .3, body: { rot: -9, dy: 5 }, head: { rot: -12, dy: 7 }, fists: [{ dx: -40, dy: 36, rot: 10 }, {}] },
            { t: .55, body: { rot: -9, dy: 5 }, head: { rot: -12, dy: 7 }, fists: [{ dx: -40, dy: 36, rot: 10 }, {}] },
            { t: .82, fists: [{ dx: -26, dy: -6, rot: -8 }, {}] },
            { t: 1, fists: [{ dx: -26, dy: -6, rot: -8 }, {}] } ],
          reach: [.1, .32, .48, .74], pick: .42 };
        ACTIONS.remoteBack = { name: '放回遙控器', len: 2.0, view: 'side', keys: [
            { t: 0, fists: [{ dx: -26, dy: -6, rot: -8 }, {}] },
            { t: .26, body: { rot: -9, dy: 5 }, head: { rot: -12, dy: 7 }, fists: [{ dx: -40, dy: 36, rot: 10 }, {}] },
            { t: .5, body: { rot: -9, dy: 5 }, head: { rot: -12, dy: 7 }, fists: [{ dx: -40, dy: 36, rot: 10 }, {}] },
            { t: .78 },
            { t: 1 } ],
          reach: [.08, .3, .52, .78], pick: .45 };
        // 開關落地燈：站燈旁邊 → 伸手到燈罩底下往下一拉 → 燈亮（或滅）→ 抬頭看一下、開心 → 放手。
        ACTIONS.toggleLamp = { name: '開關燈', len: 2.6, view: 'side', keys: [
            { t: 0 },
            { t: .18, body: { rot: -3 }, head: { rot: 6 }, fists: [{ dx: -86, dy: -88, rot: -20 }, {}] },                       // 伸手碰燈罩下的開關
            { t: .34, body: { rot: -3 }, head: { rot: 7 }, fists: [{ dx: -88, dy: -90, rot: -20 }, {}] },
            { t: .48, body: { rot: -4, dy: 1 }, head: { rot: 8 }, fists: [{ dx: -80, dy: -54, rot: -10 }, {}] },   // 往下一拉／按一下
            { t: .66, head: { rot: 10 }, expr: 'happy' },                                                     // 抬頭看燈亮起來
            { t: .86, head: { rot: 8 }, expr: 'happy' },
            { t: 1 } ],
          lamp: [{ t: 0, v: 0 }, { t: .42, v: 0 }, { t: .5, v: 1 }, { t: 1, v: 1 }] };
        // 沙發橫躺小睡：頭微歪枕抱枕、閉眼臉朝房間、兩隻小手收在胸前微微呼吸。
        ACTIONS.napSofa = { name: '沙發小睡', len: 4.0, view: 'front', keys: [
            { t: 0, body: { rot: -4, dy: 0 }, head: { rot: -11, dy: 0 }, fists: [{ dx: 38, dy: -36, rot: 18 }, { dx: -38, dy: -36, rot: -18 }] },
            { t: .5, body: { rot: -3, dy: -2.5 }, head: { rot: -9, dy: -2 }, fists: [{ dx: 38, dy: -40, rot: 18 }, { dx: -38, dy: -40, rot: -18 }] },
            { t: 1, body: { rot: -4, dy: 0 }, head: { rot: -11, dy: 0 }, fists: [{ dx: 38, dy: -36, rot: 18 }, { dx: -38, dy: -36, rot: -18 }] } ] };
        // 進門換鞋：站鞋櫃前、側面朝櫃子 → 拉開兩扇門 → 彎腰脫鞋（腳上換成光腳、鞋拿在手上）
        //   → 放進下層空格 → 拿出拖鞋 → 彎腰穿上（腳上換成藍拖鞋）→ 站起來關門 → 低頭看一下拖鞋、開心。
        //   穿著拖鞋再按一次＝反過來（出門：脫拖鞋放回去、拿自己的鞋穿上）。腳上穿哪雙照 actionShoes、櫃子裡哪格有鞋照 actionShoeCab。
        ACTIONS.changeShoes = { name: '換鞋', len: 8.0, view: 'side', keys: [
            { t: 0 },
            { t: .06, head: { rot: -2 }, fists: [{ dx: -60, dy: -26, rot: -15 }, {}] },                     // 握門把
            { t: .1, head: { rot: -2 }, fists: [{ dx: -60, dy: -26, rot: -15 }, {}] },
            { t: .18, body: { rot: 2 }, fists: [{ dx: -22, dy: -22, rot: -8 }, {}] },                       // 往後拉開
            { t: .21 },
            { t: .27, body: { rot: -10, dy: 6 }, head: { rot: -16, dy: 10 }, fists: [{ dx: -18, dy: 58, rot: -10 }, {}] },   // 彎腰、手到腳邊脫鞋
            { t: .32, body: { rot: -10, dy: 6 }, head: { rot: -16, dy: 10 }, fists: [{ dx: -18, dy: 58, rot: -10 }, {}] },
            { t: .4, body: { rot: -12, dy: 6 }, head: { rot: -16, dy: 10 }, fists: [{ dx: -62, dy: 40, rot: -15 }, {}] },   // 放進下層
            { t: .46, body: { rot: -12, dy: 6 }, head: { rot: -16, dy: 10 }, fists: [{ dx: -62, dy: 40, rot: -15 }, {}] },
            { t: .5, body: { rot: -5, dy: 2 }, head: { rot: -7, dy: 3 }, fists: [{ dx: -64, dy: 0, rot: -15 }, {}] },      // 站起來一點、從上層拿拖鞋
            { t: .53, body: { rot: -5, dy: 2 }, head: { rot: -7, dy: 3 }, fists: [{ dx: -64, dy: 0, rot: -15 }, {}] },
            { t: .58, body: { rot: -10, dy: 6 }, head: { rot: -16, dy: 10 }, fists: [{ dx: -18, dy: 58, rot: -10 }, {}] },   // 放到腳邊穿上
            { t: .65, body: { rot: -10, dy: 6 }, head: { rot: -16, dy: 10 }, fists: [{ dx: -18, dy: 58, rot: -10 }, {}] },
            { t: .72 },
            { t: .76, body: { rot: 2 }, fists: [{ dx: -22, dy: -22, rot: -8 }, {}] },                       // 推門關上
            { t: .84, head: { rot: -2 }, fists: [{ dx: -60, dy: -26, rot: -15 }, {}] },
            { t: .88 },
            { t: .92, head: { rot: -9, dy: 3 }, expr: 'happy' },                                            // 低頭看一下拖鞋
            { t: 1, expr: 'happy' } ],
          door: [{ t: 0, v: 0 }, { t: .1, v: 0 }, { t: .18, v: 1 }, { t: .76, v: 1 }, { t: .84, v: 0 }, { t: 1, v: 0 }],
          shoesAt: [.3, .63],        // 這兩個時間點：自己的鞋 → 光腳 → 拖鞋
          carry: [[.3, .42], [.5, .63]],   // 手上拿著：先是脫下來那雙、再是要穿的那雙
          slotAt: [.42, .5] };
    // 出門那份：放進去的是拖鞋（上層）、拿出來的是自己的鞋（下層）＝兩段手的位置對調
    ACTIONS.changeShoesOut = (function (A) {
        var lo = A.keys.filter(function (k) { return k.t === .4 || k.t === .46; }), hi = A.keys.filter(function (k) { return k.t === .5 || k.t === .53; });
        var keys = A.keys.filter(function (k) { return lo.indexOf(k) < 0 && hi.indexOf(k) < 0; });
        keys = keys.concat([Object.assign({}, hi[0], { t: .4 }), Object.assign({}, hi[1], { t: .46 }), Object.assign({}, lo[0], { t: .5 }), Object.assign({}, lo[1], { t: .53 })]).sort(function (a, b) { return a.t - b.t; });
        return Object.assign({}, A, { name: '換鞋（出門）', keys: keys });
    })(ACTIONS.changeShoes);
    // 換鞋這一刻：腳上穿哪雙（null＝自己那雙、'barefoot'、'slide'）。dir 'out'＝出門（拖鞋換回自己的鞋）
    // 門邊換鞋沿用鞋櫃的彎腰格與手持鞋。腳抬起時用既有 feet 軌，支撐腳留在地面。
    const bend = Object.assign({}, ACTIONS.changeShoes.keys.find(k => k.t === .27),
        { fists:[{dx:-27,dy:23,rot:-10},{}] });
    const reach = { body:{ rot:-12, dy:8 }, head:{ rot:-14, dy:9 }, fists:[{ dx:-149, dy:37, rot:-12 },{}] };
    const lift = Object.assign({}, bend, { feet:[{ dx:-12, dy:-10 },{}] });
    const beat = (t, pose) => Object.assign({ t }, pose);
    ACTIONS.lineShoes = { name:'脫鞋排好', len:2.15, view:'side', feet:true, shoesAt:[.32,.77],
        keys:[{t:0}, beat(.23,bend), beat(.32,lift), beat(.54,reach), beat(.63,reach), beat(.77,bend), {t:1}],
        carry:[[.32,.59],[1,1]] };
    ACTIONS.wearShoes = { name:'穿外出鞋', len:1.95, view:'side', feet:true, shoesAt:[.23,.68],
        keys:[{t:0}, beat(.23,bend), beat(.37,reach), beat(.46,reach), beat(.68,lift), beat(.77,bend), {t:1}],
        carry:[[1,1],[.41,.68]] };
    ACTIONS.kickShoes = { name:'踢掉鞋', len:1.24, view:'side', feet:true, shoesAt:[.33,.84],
        keys:[{t:0}, {t:.18,body:{rot:-4},feet:[{dx:8},{}]},
            {t:.33,body:{rot:7},fists:[{dx:24,dy:-12},{}],feet:[{dx:-31,dy:-15},{}]},
            {t:.51}, {t:.66,body:{rot:5},feet:[{},{dx:-27,dy:-12}]}, {t:.84}, {t:1}] };
    ACTIONS.findShoes = { name:'低頭找鞋', len:1.7, view:'side',
        keys:[{t:0},{t:.22,head:{rot:-15,dy:6},body:{rot:-6}}, {t:.46,head:{rot:7},body:{rot:4}},
            {t:.72,head:{rot:-16,dy:8},body:{rot:-9},fists:[{dx:-25,dy:24},{}]},beat(.87,reach),{t:1}] };

    // 正背面用較短的橫向距離，側向握點對準地墊旁的鞋尖。
    for (const A of [ACTIONS.lineShoes,ACTIONS.wearShoes,ACTIONS.findShoes]) {
        A.keysBack=A.keys.map(k=>k.fists ? {...k,fists:[{...k.fists[0],dx:8,dy:Math.min(30,k.fists[0].dy)},{}]} : k);
    }
    // 脫在門口的鞋：一雙低筒鞋的俯視樣子（鞋底、鞋面、鞋口、鞋帶、鞋頭縫線），V 是鞋尖的方向。
    // 鞋身用一層一層的鞋形往上疊：先把每一層連描邊畫一次、再不描邊蓋一次，外圈就只剩一條輪廓線
    const SHOE_V = [-.09, -.074, -.035, .005, .04, .07, .092], SHOE_W = [.012, .031, .029, .032, .041, .034, .012];
    RF.entryShoe = function (room, x, z, y, angle, col) {
        const V = [Math.cos(angle), Math.sin(angle)], U = [V[1], -V[0]], n = q => Math.round(q * 10) / 10, lw = n(Math.max(1, room.personH / 210));
        const P = (a, b, h) => room.project(x + U[0] * a + V[0] * b, h + y, z + U[1] * a + V[1] * b);
        const loop = pts => { const L = pts.length; let d = 'M' + n(pts[0][0]) + ' ' + n(pts[0][1]); for (let i = 0; i < L; i++) { const a = pts[(i + L - 1) % L], b = pts[i], c = pts[(i + 1) % L], e = pts[(i + 2) % L]; d += 'C' + [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map(n).join(' '); } return d + 'Z'; };
        // 鞋形的一層：k＝寬度倍率，toe＝鞋尖收到哪（越高收越多，鞋面才會往鞋頭斜下去）
        const layer = (h, k, toe) => { const q = (toe + .086) / .178, R1 = [], L1 = []; SHOE_V.forEach((v, i) => { const b = -.086 + (v + .09) / .182 * .178 * q, w = SHOE_W[i] * k; R1.push(P(w, b, h)); L1.unshift(P(-w, b, h)); }); return loop(R1.concat(L1)); };
        const sole = tone(col[1], -.3), up = tone(col[0], -.38), line = up.edge, S1 = [layer(0, 1.06, .094), layer(.009, 1.06, .094), layer(.017, 1.06, .094)], S2 = [];
        for (let i = 0; i <= 6; i++) { const f = i / 6; S2.push(layer(.018 + .048 * f, .97 - .13 * f, .088 - .092 * Math.pow(f, 1.25))); }
        const p = (d, c) => '<path d="' + d + '" fill="' + c + '"/>', o = (d, c) => '<path d="' + d + '" fill="' + c + '" stroke="' + line + '" stroke-width="' + lw * 2 + '" stroke-linejoin="round"/>';
        let g = '<path d="' + layer(-Math.min(y, .02), 1.25, .1) + '" fill="#2b1a0c" opacity=".16"/>';
        g += S1.map(d => o(d, sole.side)).join('') + S2.map(d => o(d, up.side)).join('') + S1.map((d, i) => p(d, i === 2 ? sole.top : sole.side)).join('') + S2.map((d, i) => p(d, i > 1 ? up.top : up.side)).join('');
        const arc = (b, w, h, bow) => { const a = P(-w, b, h), m = P(0, b + bow, h + .006), c = P(w, b, h); return 'M' + n(a[0]) + ' ' + n(a[1]) + 'Q' + n(m[0] * 2 - (a[0] + c[0]) / 2) + ' ' + n(m[1] * 2 - (a[1] + c[1]) / 2) + ' ' + n(c[0]) + ' ' + n(c[1]); };
        g += '<path d="' + arc(.052, .032, .03, .012) + '" fill="none" stroke="' + line + '" stroke-width="' + lw + '" stroke-opacity=".7" stroke-linecap="round"/>';
        const hole = (k, h) => { const q = []; for (let i = 0; i < 10; i++) { const t = i * Math.PI / 5; q.push(P(Math.cos(t) * .021 * k, -.046 + Math.sin(t) * .033 * k, h)); } return loop(q); };
        g += '<path d="' + hole(1, .067) + '" fill="' + sole.top + '" stroke="' + line + '" stroke-width="' + lw + '"/>' + p(hole(.72, .062), shade(col[0], -.5));
        g += [[.006, .054], [.022, .047], [.036, .04]].map(q => '<path d="' + arc(q[0], .015, q[1], .004) + '" fill="none" stroke="' + sole.top + '" stroke-width="' + n(lw * 1.5) + '" stroke-linecap="round"/>').join('');
        return '<g class="rf-entry-shoe">' + g + '</g>';
    };
    // 落地衣帽架。橫桿和掛點共用同一個投影座標。
    RF.coatRack = function(room,opt) {
        const D=room.dims, at=opt.at || {x:D.iR-.24,z:D.iB-.24}, F=turnFrame(_F0,at.x,at.z,0);
        const oak=tone('#d5a273',-.35), green=tone('#99b6a0',-.36);
        _rfState._collect=[];
        let g=cyl(room,F,0,0,.122,.108,0,.035,green)+cyl(room,F,0,0,.022,.018,.035,.55,oak);
        g+=box(room,F,-.16,.16,-.022,.022,.54,.584,oak,{round:.018});
        for (const u of [-.134,0,.134]) g+=cyl(room,F,u,0,.024,.024,.581,.62,green);
        const footprint=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>room.project(at.x+x*.105,0,at.z+z*.105));
        return {name:'玄關掛架',size:{w:.32,l:.24,h:.62},svg:'<g class="rf-coat-rack" data-furniture="coatRack">'+g+'</g>',
            footprint,depth:_camDist(room,F.at(0,0,0)),boxes:_endCollect(),spots:{hook:at}};
    };
    // 衣櫥會把舊套裝拆成內搭與外套。只認實際穿在 outer 格的款式。
    RF.coatOf = function(c,sofa) {
        const o=c && c.M.OUTFIT;
        if (!o || !o.outer || o.outer==='none' || !c.W.MOCHI_CLOTHES.isOuter(o.outer)) return null;
        return {id:o.outer,color:o.colors?.outer,sofa:!!sofa};
    };
    RF.coatLayer = function(c,off,draw) {
        if (!off) return draw();
        const o=c.M.OUTFIT, outer=o.outer;
        o.outer='none';
        try { return draw(); } finally { o.outer=outer; }
    };
    // 取衣櫥正面的外套原圖。保留裁切、滾邊、後片，拿掉開襟內側的內搭組。
    const coatImages=new Map();
    RF.coatArt = function(c,coat) {
        const key=coat.id+'|'+(coat.color || '');
        if (coatImages.has(key)) return coatImages.get(key);
        const M=c.M, o=M.OUTFIT, outer=o.outer, colors=o.colors;
        o.outer=coat.id; o.colors={...colors,outer:coat.color};
        let src;
        try { src=M.scene(M.rest(),'coat'+coatImages.size+'-',null)+M.backScene(M.rest(),'lining'+coatImages.size+'-'); }
        finally { o.outer=outer; o.colors=colors; }
        const doc=new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">'+src+'</svg>','image/svg+xml');
        const top=doc.querySelector('[data-cloth="top"][data-inner]');
        const inner=top.querySelector(':scope > g > [data-cloth="top"]') || top.querySelector(':scope > g > [data-cloth="neck"]');  // 西裝的背心襯衫沒有自己一層，跟領子同一塊
        inner.parentNode.remove();
        // 敞開的前襟中間原本會看見內搭，脫下後改墊同款背片。
        const back=doc.querySelector('[data-back-top]');
        const art='<g transform="translate(19 14) scale(.9 .95)">'+back.outerHTML+'</g>'+(doc.querySelector('[data-cloth="top-back"]')?.outerHTML || '')+top.outerHTML;
        coatImages.set(key,art);
        return art;
    };
    const collar={head:{rot:-6,dy:4},body:{rot:-3},fists:[{dx:-33,dy:-55,rot:-18},{dx:-45,dy:-43}]};
    const raise={head:{rot:5},body:{rot:-4},fists:[{dx:-102,dy:-95,rot:-13},{dx:-50,dy:-48}]};
    const toss={head:{rot:-10,dy:5},body:{rot:-9,dy:5},fists:[{dx:-108,dy:-28,rot:-14},{dx:-32,dy:-8}]};
    const scoop={head:{rot:-14,dy:9},body:{rot:-13,dy:9},fists:[{dx:-113,dy:-29,rot:-24},{dx:-38,dy:8}]};
    // 同一段軌跡倒放取衣，脫下、交到手中、到達掛點各有明確交界。
    function coatMotion(name,sofa,out) {
        let keys=[{t:0},beat(.19,collar),beat(.32,collar),
            beat(.47,{fists:[{dx:-68,dy:-54,rot:-8},{dx:-37,dy:-21}]}),
            beat(.64,sofa?(out?scoop:toss):raise),beat(.78,sofa?(out?scoop:{fists:[{dx:-65,dy:-12},{}]}):raise),{t:1}];
        if (out) keys=keys.reverse().map(k=>({...k,t:1-k.t}));
        const keysBack=keys.map(k=>k.fists?{...k,fists:[{...k.fists[0],dx:k.fists[0].dx===-33?-38:12},{}]}:k);
        return {name,len:sofa&&!out?1.65:2.05,view:'side',keys,keysBack,coat:true,sofa,out};
    }
    ACTIONS.hangCoat=coatMotion('脫下掛好',false,false);
    ACTIONS.wearCoat=coatMotion('取下穿上',false,true);
    ACTIONS.tossCoat=coatMotion('丟外套到沙發',true,false);
    ACTIONS.fetchCoat=coatMotion('撈外套穿上',true,true);
    RF.coatPose = function(kind,t) {
        const A=ACTIONS[kind], u=A.out?1-t/A.len:t/A.len;
        return {off:u>=.32,held:u>=.32 && u<.78,parked:u>=.78,k:Math.max(0,Math.min(1,(u-.62)/.16))};
    };
    RF.coatPiece = function(art,x,y,scale,angle,flat) {
        return '<g class="rf-coat" transform="translate('+_f(x)+' '+_f(y)+') rotate('+angle+') scale('+scale+' '+(scale*flat)+') translate(-190 -249)">'+art+'</g>';
    };
    RF.coatHand = function(inner,art,pose,goal,view) {
        if (!pose.held) return inner;
        const start=inner.indexOf(view==='back'?'<g data-mochi="fist-right"':'<g data-mochi="fist-left"');
        const hand=/^<g data-mochi="fist-\w+" transform="translate\(([-\d.]+) ([-\d.]+)\)/.exec(inner.slice(start));
        const k=goal?pose.k:0, mix=(a,b)=>a+(b-a)*k;
        const x=mix(+hand[1],goal?.x || 0), y=mix(+hand[2]+8,goal?.y || 0)-(goal?.toss?Math.sin(k*Math.PI)*36:0);
        const cloth=RF.coatPiece(art,x,y,mix(.86,goal?.scale || 1),mix(-8,goal?.angle || 0),mix(1,goal?.flat || 1));
        const fist=inner.slice(start);
        const grip=goal && !goal.toss && k>0 ? fist.replace(hand[0],hand[0].split('translate(')[0]+'translate('+_f(x)+' '+_f(y-8)+')') : fist;
        return inner.slice(0,start)+cloth+grip;
    };
    var HOME_SLIPPER = 'slide';
    function actionShoes(id, t, dir) {
        var A = ACTIONS[id]; if (!A || !A.shoesAt) return null;
        var u = t / A.len, home = dir === 'out' ? null : HOME_SLIPPER, from = dir === 'out' ? HOME_SLIPPER : null;
        return u < A.shoesAt[0] ? from : u < A.shoesAt[1] ? 'barefoot' : home;
    }
    // 鞋櫃這一刻：門開多少、下層兩格有沒有鞋（格 0＝放外出鞋、格 1＝放拖鞋）→ 直接丟 shoeCabinet(room, actionShoeCab(id,t,dir,colors))
    // colors＝{own:[鞋身,鞋底], slipper:[…]}（呼叫端照那個人的鞋色給）
    function actionShoeCab(id, t, dir, colors) {
        var A = ACTIONS[id]; if (!A || !A.slotAt) return {};
        var u = Math.max(0, Math.min(1, t / A.len)), cl = colors || {};
        var own = { c: cl.own || ['#8a6a52', '#d8c3a0'] }, sl = { c: cl.slipper || ['#7fb6e0', '#eef6fb'], flat: true };
        var put = u >= A.slotAt[0], took = u >= A.slotAt[1], slots = [undefined, null, undefined, null];   // 格 1＝下層遠格（外出鞋）、格 3＝上層遠格（拖鞋）；u=0 那頭靠房間前面＝近
        if (dir === 'out') { slots[3] = put ? sl : null; slots[1] = took ? null : own; }
        else { slots[1] = put ? own : null; slots[3] = took ? null : sl; }
        var dv = _sampleOnce(A.door, u, function (k) { return k.v; });
        return { open: dv, doors: [0, dv], slots: slots };
    }
    // 衣櫥那個人這一刻換一雙鞋畫（畫完換回去）：fn 裡面呼叫 c.frame / c.inner
    function withShoes(c, shoes, fn) {
        var O = c && c.M && c.M.OUTFIT; if (!O || !shoes) return fn();
        var keep = O.shoes; O.shoes = shoes;
        try { return fn(); } finally { O.shoes = keep; }
    }
    // 那個人某雙鞋的顏色 [鞋身, 鞋底]（從衣櫥側面那雙鞋最大那片拿）
    function shoeColorOf(c, shoes) {
        try {
            var W = c.W || (c.f && c.f.contentWindow), O = c.M.OUTFIT, id = shoes || O.shoes;
            var P = (W.MOCHI_SIDE_CLOTHES_DATA.shoes[id] || []).filter(function (q) { return q.fill && !/line/.test(q.id || ''); });
            P.sort(function (a, b) { return (b.d || '').length - (a.d || '').length; });
            var body = (!shoes && O.colors && O.colors.shoes) || (P[0] && P[0].fill) || '#8a6a52';
            return [body, shade(body, 0.55)];
        } catch (e) { return null; }
    }

    // 接到 ROOM_FURNITURE 上
    RF.sofa = sofa;
    RF.tvStand = tvStand;
    RF.coffeeTable = coffeeTable;
    RF.livingRug = livingRug;
    RF.shoeCabinet = shoeCabinet;
    RF.floorLamp = floorLamp;
    RF.pottedPlant = pottedPlant;
    RF.actionTV = actionTV;
    RF.actionCoffeeTable = actionCoffeeTable;
    RF.tvRemote = tvRemote;
    RF.remoteFetch = remoteFetch;
    RF.remoteWalk = remoteWalk;
    RF.actionLamp = actionLamp;
    RF.actionShoes = actionShoes;
    RF.actionShoeCab = actionShoeCab;
    RF.withShoes = withShoes;
    RF.shoeColorOf = shoeColorOf;
    _rfCore.done('living');
})();
