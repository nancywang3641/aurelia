// ----------------------------------------------------------------
// [檔案] os_room_blocks.js（積木家具）
// 家具寫成一份「積木清單」（JSON），照房間的鏡頭投影畫成 SVG。之後給模型生新家具：模型只寫清單、不寫 SVG，
//   換牆、換房間大小、換顏色都在這裡重算，不用再叫模型。畫風跟 os_room_kit.js 的 softBox 同一套：
//   3D 網格投影 → 看得到的小面照朝向分三種深淺（朝上亮、側面中、朝鏡頭深）＋外輪廓描邊；一塊零件的小面連著畫，零件之間看隔開它們的平面排前後（見 paint）。牆、影子借 os_room_kit.js 的 _kit。
//
// 清單格式（單位公尺）：
//   { name, w, d, h,                     // 整件的寬（沿牆）、深（離牆）、高
//     place: 'leftWall'|'rightWall'|'back', along: 離牆角多遠（省略＝置中）, gap: 離牆多遠（預設 0.03）,
//     colors: { 名字: '#hex' },           // 零件的 color 可以寫這裡的名字，換色只改這一份
//     parts: [ 零件… ] }
//   座標：x＝沿牆（0～w）、z＝離牆（0 貼牆、往房間變大）、y＝離地高度。
//   零件共用：color、x z（中心）、y（底部）、w d h（大小）、
//            tiltU（往房間倒幾度，負＝往牆倒）、tiltV（往 +x 歪幾度）、rotY（原地轉幾度）；轉軸在零件底部中心。
//   shape：
//     box    方塊；round 0～1 圓角
//     cyl    圓柱；axis y 直立｜u 沿牆躺｜v 朝房間躺；top＝頂端是底端的幾倍（0＝圓錐、>1＝上寬下窄）；round 上下邊圓不圓
//     ball   球、橢圓球（w d h 三個直徑）
//     lathe  輪廓轉一圈（花瓶、燈罩、碗）：profile [[半徑, 高], …] 從下到上；w d 有給就把最寬處撐到那麼寬；open:true 頂端開口
//     extrude 側面輪廓拉長（弧形沙發、斜椅背、拱門）：profile [[z, y], …] 一圈側面剪影（座標直接用家具的 z、y），
//            x＝中心、w＝拉多長；bend＝往房間彎幾度（兩頭往前收，弧形沙發）；sharp:true 不自動磨圓轉角
//   門、抽屜：零件寫 door:"名字" 的歸成一扇（門板＋把手）；spec.doors[名字] = { hinge: 'left'|'right'|'auto', angle: 100 }＝繞門軸轉開，
//           或 { slide: 0.3 }＝抽屜往房間拉出幾公尺，或 { slideX: -0.4 }＝拉門沿著家具 x 滑幾公尺（負＝往 x 小那頭）。門軸是那一組的 x 最小（left）／最大（right）、z 最小那條直線；auto＝離鏡頭遠的那頭（同 os_room_kit.js 的冰箱）。
//            把手：組裡寫 handle:true 的那塊中心；沒寫就用門的活動邊（離門軸最遠那邊）中間高度、最外面。
//            opt.open 0～1＝整件的門一起開多少（跟 os_room_kit.js 的 opt.open 同一個意思），或 { 門名: 0～1 } 各開各的；回傳 it.handles[名字]＝這一刻把手的世界座標。
//            handlesAt(room, spec, opt)＝只算把手位置（不投影面，動畫每格用）；doorSeg(evs, 秒, 門名們)＝共用段「開門／關門」的時間軸。
// 用法：const it = BLOCK_FURNITURE.build(room, spec, { place: 'rightWall', colors: {…} });  it.svg / it.depth（直接丟 ROOM_FURNITURE.compose）
// ----------------------------------------------------------------
(function () {
    'use strict';
    var win = window, UID = 0, RAD = Math.PI / 180;
    function kit() { var RF = win.ROOM_FURNITURE; if (!RF || !RF._kit) throw new Error('要先載 os_room_kit.js（有 _kit）'); return RF._kit; }
    function sgnpow(c, e) { return (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e); }
    function f2(n) { return Math.round(n * 100) / 100; }
    function colOf(spec, c) { var v = (spec.colors && spec.colors[c]) || c; return /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#f6efe2'; }
    function lit(K, c, ek) { return { top: c, side: K.shade(c, -0.1), front: K.shade(c, -0.24), edge: K.shade(c, ek || -0.38) }; }
    function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
    function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
    function nrm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

    // 一圈 2D 點磨圓轉角（Chaikin 兩次）：模型給幾個點就好，轉角自動變圓（預設圓角）
    function chaikin(pts, closed, n) {
        for (var k = 0; k < n; k++) {
            var out = [], L = pts.length;
            if (!closed) out.push(pts[0]);
            for (var i = 0; i < (closed ? L : L - 1); i++) {
                var a = pts[i], b = pts[(i + 1) % L];
                out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
            }
            if (!closed) out.push(pts[L - 1]);
            pts = out;
        }
        return pts;
    }

    // ── 各種積木 → 區域座標的網格 G[i][j]＝[u, y, v]（原點＝零件底部中心）＋法線 N[i][j]；closedJ＝j 繞一圈 ──
    function gridBox(o) {
        var hu = o.w / 2, hv = o.d / 2, hy = o.h / 2, r = Math.max(0.004, Math.min(hu, hv, hy) * (o.round == null ? 0.25 : Math.max(0.02, Math.min(1, o.round))) - 1e-4);
        var iu = hu - r, iv = hv - r, iy = hy - r, M = 12, NN = 20, G = [], N = [];
        var tw = o.topW == null ? 1 : Math.max(0.05, +o.topW), td = o.topD == null ? 1 : Math.max(0.05, +o.topD), tz = +o.topZ || 0;
        function cl(x) { return Math.max(-1, Math.min(1, x * 60)); }
        for (var i = 0; i <= M; i++) {
            var ph = -Math.PI / 2 + Math.PI * i / M, row = [], nr = [];
            for (var j = 0; j < NN; j++) {
                var th = Math.PI * 2 * j / NN, nu = Math.cos(ph) * Math.cos(th), ny = Math.sin(ph), nv = Math.cos(ph) * Math.sin(th);
                var py = hy + iy * cl(ny) + r * ny, f = hy > 0 ? py / (2 * hy) : 0;   // 頂面縮放（o.topW／o.topD＝頂面是底面的幾倍寬、幾倍深；o.topZ＝頂面往房間挪幾公尺）：上窄下寬的楔形靠墊、梯形櫃
                row.push([(iu * cl(nu) + r * nu) * (1 + (tw - 1) * f), py, (iv * cl(nv) + r * nv) * (1 + (td - 1) * f) + tz * f]); nr.push([nu, ny, nv]);
            }
            G.push(row); N.push(nr);
        }
        return { G: G, N: N, closedJ: true };
    }
    // 軟墊（shape 'cushion'）：借軟形狀工具 ROOM_SOFT.soft（手做沙發的抱枕、坐墊同一套）：中間鼓、四邊圓、整塊沒有平面。
    //   w d h＝寬、深、高；stand:true＝靠墊（立著，鼓的那面朝房間）、沒寫＝坐墊（鼓的那面朝上）；crown＝鼓多少公尺（預設最薄那邊的 1/4）；lean＝往牆仰幾度。
    //   方塊（box）的平面跟隔壁貼得很近會一排鋸齒、留縫又一條深色陰影；軟墊並排貼著放，交界只剩一條圓弧的縫。沒載軟形狀工具就退回圓角方塊。
    function gridCushion(o) {
        var RS = win.ROOM_SOFT; if (!RS || !RS.soft) return gridBox(o);
        var a = o.w / 2, b = o.h / 2, c = o.d / 2, F0 = { U: [1, 0], V: [0, 1], at: function (u, v, y) { return [u, y, v]; } };
        var s = RS.soft(F0, { u: 0, v: 0, y: 0, a: a, b: b, c: c, thin: o.stand ? 'v' : 'y', e1: o.e1 == null ? 0.6 : +o.e1, e2: o.e2 == null ? 0.4 : +o.e2,
            crown: o.crown == null ? Math.min(a, b, c) * 0.25 : +o.crown, lean: (+o.lean || 0) * RAD, nu: 24, nv: 12 });
        var G = [], N = [];
        s.grid.forEach(function (row) { var gr = [], nr = []; row.forEach(function (k) { var q = s.pts[k]; gr.push([q.p[0], q.p[1] + b, q.p[2]]); nr.push(q.n.slice()); }); G.push(gr); N.push(nr); });
        return { G: G, N: N, closedJ: true };
    }
    function gridQuad(o, e1, e2) {   // 圓柱、球、圓錐（超橢球＋收頂）
        var NU = Math.max(o.w, o.axis === 'y' || !o.axis ? o.d : o.h) > 0.3 ? 72 : 36, NV = 22, a = o.w / 2, b = o.h / 2, c = o.d / 2, top = o.top == null ? 1 : Math.max(0, o.top), axis = o.axis || 'y', G = [];
        for (var i = 0; i <= NV; i++) {
            var lat = -Math.PI / 2 + Math.PI * i / NV, row = [];
            for (var j = 0; j < NU; j++) {
                var lon = Math.PI * 2 * j / NU, r = sgnpow(Math.cos(lat), e1), t = sgnpow(Math.sin(lat), e1);
                var k = 1 + (top - 1) * (t + 1) / 2, p = r * sgnpow(Math.cos(lon), e2) * k, q = r * sgnpow(Math.sin(lon), e2) * k, L;
                if (axis === 'u') L = [t * a, p * b, q * c]; else if (axis === 'v') L = [p * a, q * b, t * c]; else L = [p * a, t * b, q * c];
                row.push([L[0], L[1] + b, L[2]]);
            }
            G.push(row);
        }
        return { G: G, N: null, closedJ: true, center: [0, b, 0], soft: true };
    }
    function gridLathe(o) {
        var pr = chaikin((o.profile || [[0, 0], [0.1, 0], [0.1, 0.2], [0, 0.2]]).map(function (q) { return [+q[0], +q[1]]; }), false, 2), NU = 28, G = [], N = []; if (Math.max.apply(0, pr.map(function (q) { return q[0]; })) > 0.15 || o.w > 0.3) NU = 64;   // 大的圓多幾段，不然看得出稜角
        var rmax = Math.max.apply(0, pr.map(function (q) { return q[0]; })) || 1, sx = o.w ? o.w / 2 / rmax : 1, sz = o.d ? o.d / 2 / rmax : sx;
        for (var i = 0; i < pr.length; i++) {
            var a = pr[Math.max(0, i - 1)], b = pr[Math.min(pr.length - 1, i + 1)], er = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(er, ey) || 1, nr0 = ey / l, ny = -er / l, row = [], nr = [];
            for (var j = 0; j < NU; j++) { var th = Math.PI * 2 * j / NU, cs = Math.cos(th), sn = Math.sin(th); row.push([pr[i][0] * cs * sx, pr[i][1], pr[i][0] * sn * sz]); nr.push(nrm([nr0 * cs / sx, ny, nr0 * sn / sz])); }
            G.push(row); N.push(nr);
        }
        return { G: G, N: N, closedJ: true, open: true, cap: o.open ? null : 'top', soft: true };
    }
    function gridExtrude(o) {   // 側面剪影（z, y）沿 u 拉長；u 置中（−w/2～w/2），v＝家具的 z（不再減中心）
        var pr = (o.profile || [[0, 0], [0.5, 0], [0.5, 0.4], [0, 0.4]]).map(function (q) { return [+q[0], +q[1]]; }), area = 0;
        for (var i = 0; i < pr.length; i++) { var a = pr[i], b = pr[(i + 1) % pr.length]; area += a[0] * b[1] - b[0] * a[1]; }
        if (area < 0) pr.reverse();   // 統一逆時針（z 往右、y 往上）→ 外法線＝邊向量轉 −90°
        if (!o.sharp) pr = chaikin(pr, true, 2);
        var bend = (o.bend || 0) * RAD, NU = bend ? 18 : 2, w = o.w, R = bend ? w / bend : 0, G = [], N = [], caps = [];
        function bendP(u, y, v) { if (!bend) return [u, y, v]; var th = u / R; return [(R - v) * Math.sin(th), y, R - (R - v) * Math.cos(th)]; }
        function bendN(u, n) { if (!bend) return n; var th = u / R; return [n[0] * Math.cos(th) - n[2] * Math.sin(th), n[1], n[0] * Math.sin(th) + n[2] * Math.cos(th)]; }
        for (var s = 0; s <= NU; s++) {
            var u = -w / 2 + w * s / NU, row = [], nr = [];
            for (var k = 0; k < pr.length; k++) {
                var p0 = pr[(k - 1 + pr.length) % pr.length], p1 = pr[(k + 1) % pr.length], ez = p1[0] - p0[0], ey = p1[1] - p0[1], l = Math.hypot(ez, ey) || 1;
                row.push(bendP(u, pr[k][1], pr[k][0])); nr.push(bendN(u, [0, -ez / l, ey / l]));
            }
            G.push(row); N.push(nr);
        }
        [0, NU].forEach(function (s2) { var u = -w / 2 + w * s2 / NU, nn = bendN(u, [s2 ? 1 : -1, 0, 0]); caps.push({ pts: G[s2], n: nn }); });
        return { G: G, N: N, closedJ: true, open: true, caps: caps, pivotV: 0 };
    }

    // 區域點 → 家具座標系的世界點：彎曲（extrude 自己做了）→ 傾斜、轉 → 平移到 (x, y, z) → F.at
    function moveXZ(mv, x, z) {   // 家具座標 (x, z) 繞門軸轉、再往房間平移 mv.slide
        if (!mv) return [x, z];
        var dx = x - mv.ax, dz = z - mv.az;
        return [mv.ax + dx * mv.c - dz * mv.s + (mv.dx || 0), mv.az + dx * mv.s + dz * mv.c + mv.slide];   // dx：拉門沿著家具 x 滑（slideX）
    }
    function placer(F, o, pivotV, mv) {
        var a = (o.tiltU || 0) * RAD, b = (o.tiltV || 0) * RAD, c = (o.rotY || 0) * RAD, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
        var X = o.x || 0, Y = o.y || 0, Z = pivotV === 0 ? 0 : (o.z || 0);
        function rot(p) { var u = p[0], y = p[1], v = p[2], t; t = y * ca - v * sa; v = y * sa + v * ca; y = t; t = y * cb - u * sb; u = y * sb + u * cb; y = t; t = u * cc - v * sc; v = u * sc + v * cc; u = t; return [u, y, v]; }
        return {
            pt: function (p) { var q = rot(p), m = moveXZ(mv, X + q[0], Z + q[2]); return F.at(m[0], m[1], Y + q[1]); },
            nv: function (n) { var q = rot(n); if (mv) q = [q[0] * mv.c - q[2] * mv.s, q[1], q[0] * mv.s + q[2] * mv.c]; return nrm([F.U[0] * q[0] + F.V[0] * q[2], q[1], F.U[1] * q[0] + F.V[1] * q[2]]); }
        };
    }

    // 網格 → 這塊零件的小面（看得到的才留）。每個小面記下它哪幾條邊是外輪廓（隔壁那面看不到或沒有隔壁）：
    //   外輪廓線跟著小面一起畫，被前面的東西擋住時線也一起被擋（兩塊插在一起時交界不會多一圈線，懶骨頭兩顆球會融成一袋）。
    function meshFaces(room, mesh, P, col) {
        var G = mesh.G, I = G.length, J = G[0].length, cam = room.cam, W = [], FJ = mesh.closedJ ? J : J - 1;
        for (var i = 0; i < I; i++) W.push(G[i].map(P.pt));
        var cen = mesh.center ? P.pt(mesh.center) : null, vis = [], info = [];
        function mk(ps, n) {
            var c = [0, 0, 0]; ps.forEach(function (p) { c[0] += p[0] / ps.length; c[1] += p[1] / ps.length; c[2] += p[2] / ps.length; });
            if (!n) { n = cross(sub(ps[2], ps[0]), sub(ps[3] || ps[1], ps[1])); if (Math.hypot(n[0], n[1], n[2]) < 1e-12) return null; n = nrm(n); if (cen && dot(n, sub(c, cen)) < 0) n = [-n[0], -n[1], -n[2]]; }
            // 看不看得到用這一格真正的朝向（四個點算的），不用磨圓過的法線 n（n 只拿來分亮暗）：
            //   圓角處磨圓的法線比實際更往外轉，很斜看時明明看得到的格子會被丟掉，凸包外框墊底的粗線就整截露出來
            var g = cross(sub(ps[2], ps[0]), sub(ps[3] || ps[1], ps[1])), gl = Math.hypot(g[0], g[1], g[2]);
            if (gl < 1e-12) g = n; else { g = [g[0] / gl, g[1] / gl, g[2] / gl]; if (dot(g, n) < 0) g = [-g[0], -g[1], -g[2]]; }
            return { ps: ps, n: n, c: c, v: dot(g, sub(cam, c)) > 0 };
        }
        for (var a = 0; a < I - 1; a++) { vis.push([]); for (var b = 0; b < FJ; b++) {
            var b2 = (b + 1) % J, q = [W[a][b], W[a][b2], W[a + 1][b2], W[a + 1][b]], n = null;
            if (mesh.N) { var s = [0, 0, 0];[mesh.N[a][b], mesh.N[a][b2], mesh.N[a + 1][b2], mesh.N[a + 1][b]].forEach(function (m) { s[0] += m[0]; s[1] += m[1]; s[2] += m[2]; }); n = P.nv(s); }
            vis[a].push(mk(q, n));
        } }
        var caps = (mesh.caps || []).map(function (cp) { return mk(cp.pts.map(P.pt), P.nv(cp.n)); });
        // 整塊零件所有的點（含看不到的格子）：凸包外框要用這個圍。只用看得到的格子，很斜看時圓角邊那幾格被判成看不到，外框會凹進去一塊
        var allW = [].concat.apply([], W); caps.forEach(function (cf) { if (cf) allW = allW.concat(cf.ps); });
        var topCap = mesh.cap === 'top' ? mk(W[I - 1].slice(), P.nv([0, 1, 0])) : null;
        function seen(f) { return f && f.v; }
        var out = [];
        function push(f, edges) {
            if (!seen(f)) return;
            f.edges = edges; f.col = col; f.all = allW; f.k = f.n[1] > 0.5 ? 'top' : (mesh.soft ? (f.n[1] < -0.05 ? 'front' : 'side') : (f.n[2] < -0.45 ? 'front' : 'side')); out.push(f);   // 圓的（球、圓柱、轉一圈）照抱枕那套：上亮、中、下暗，界線順著網格走不會一格一格
        }
        for (var a2 = 0; a2 < I - 1; a2++) for (var b3 = 0; b3 < FJ; b3++) {
            var f = vis[a2][b3]; if (!seen(f)) continue;
            var up = a2 > 0 ? vis[a2 - 1][b3] : (caps[0] || null), dn = a2 < I - 2 ? vis[a2 + 1][b3] : (caps[1] || topCap || null);
            var rt = mesh.closedJ || b3 < FJ - 1 ? vis[a2][(b3 + 1) % FJ] : null, lf = mesh.closedJ || b3 > 0 ? vis[a2][(b3 - 1 + FJ) % FJ] : null;
            push(f, [!seen(up), !seen(rt), !seen(dn), !seen(lf)]);
        }
        caps.forEach(function (cf, ci) {
            if (!seen(cf)) return; var row = ci === 0 ? 0 : I - 2, L = cf.ps.length, e = [];
            for (var k = 0; k < L; k++) e.push(!seen(vis[row] && vis[row][k % FJ]));
            push(cf, e);
        });
        if (seen(topCap)) { var e2 = []; for (var k2 = 0; k2 < topCap.ps.length; k2++) e2.push(!seen(vis[I - 2] && vis[I - 2][k2 % FJ])); push(topCap, e2); }
        return out;
    }
    // 大的四邊形切小（畫家排序是一面一面比遠近，太大的面會跟隔壁小面比錯）；外輪廓邊跟著分到貼在那條邊上的小面
    function splitFace(f, maxLen) {
        if (f.ps.length !== 4) return [f];
        var A = f.ps[0], B = f.ps[1], C = f.ps[2], D = f.ps[3], L = function (p, q) { return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
        var nu = Math.min(8, Math.ceil(Math.max(L(A, B), L(D, C)) / maxLen)), nv = Math.min(8, Math.ceil(Math.max(L(A, D), L(B, C)) / maxLen));
        if (nu <= 1 && nv <= 1) return [f];
        function at(s, t) { var p = [], q = []; for (var k = 0; k < 3; k++) { p[k] = A[k] + (B[k] - A[k]) * s; q[k] = D[k] + (C[k] - D[k]) * s; } return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; }
        var out = [];
        for (var i = 0; i < nv; i++) for (var j = 0; j < nu; j++) {
            var ps = [at(j / nu, i / nv), at((j + 1) / nu, i / nv), at((j + 1) / nu, (i + 1) / nv), at(j / nu, (i + 1) / nv)], c = [0, 0, 0];
            ps.forEach(function (p) { c[0] += p[0] / 4; c[1] += p[1] / 4; c[2] += p[2] / 4; });
            out.push({ ps: ps, n: f.n, c: c, col: f.col, k: f.k, pid: f.pid, lp: f.lp, hl: f.hl, all: f.all, first: f.first, deco: f.deco, edges: [f.edges[0] && i === 0, f.edges[1] && j === nu - 1, f.edges[2] && i === nv - 1, f.edges[3] && j === 0] });
        }
        return out;
    }

    // 菱格、直縫這類表面花紋：用線畫在方塊的面上（跟著圓角彎、跟著傾斜），不另外堆小零件。俯視看靠背很窄，菱格放坐墊、靠背只放直縫。
    //   零件寫 quilt: { n: 沿牆幾格, m: 前後幾格 }＝坐面壓菱格；seams: 幾道＝靠背的直縫，從頂上翻過來、往下收。
    //   畫好的線跟著那塊零件一起出去（faces[].deco），前面的抱枕、扶手照樣蓋得住。
    function tuftOf(room, F, spec, o, K, mv) {
        var P = placer(F, o, null, mv), cam = room.cam, hu = o.w / 2, hv = o.d / 2, hy = o.h / 2, r = Math.max(0.004, Math.min(hu, hv, hy) * (o.round == null ? 0.25 : Math.max(0.02, Math.min(1, o.round))) - 1e-4);
        var S = function (p) { var s = room.project(p[0], p[1], p[2]); return f2(s[0]) + ' ' + f2(s[1]); }, path = function (q) { return 'M' + q.map(S).join('L'); };
        var base = colOf(spec, o.color), sw = Math.max(0.9, room.personH / 1.7 * 0.0085), D = '', q = o.quilt, i, j, k;
        if (q) {
            var top = function (u, v) { var du = Math.max(0, Math.abs(u) - (hu - r)), dv = Math.max(0, Math.abs(v) - (hv - r)); return P.pt([u, o.h - r + Math.sqrt(Math.max(0, r * r - du * du - dv * dv)) + 0.001, v]); };
            var U = o.w - r * 0.9, V = o.d - r * 0.9, n = q.n || 4, m = q.m || 2, G = function (a, b) { return [-U / 2 + U * a / n, -V / 2 + V * b / m]; };
            var seg = function (a, b) { var L = []; for (k = 0; k <= 6; k++) L.push(top(a[0] + (b[0] - a[0]) * k / 6, a[1] + (b[1] - a[1]) * k / 6)); return path(L); };
            for (i = 0; i < n; i++) for (j = 0; j < m; j++) {   // 每一格一個 X，接起來就是整片菱格
                D += seg(G(i, j), G(i + 1, j + 1)) + seg(G(i + 1, j), G(i, j + 1));
            }
        }
        if (o.seams) {
            var over = function (u, t) {   // t 0～1：頂面正中 → 前緣圓角 → 正面往下
                var L1 = hv - r, L2b = r * Math.PI / 2, L3 = Math.max(0, o.h - r) * 0.8, s = t * (L1 + L2b + L3);
                if (s < L1) return P.pt([u, o.h + 0.001, s]);
                if (s < L1 + L2b) { var h = (s - L1) / r; return P.pt([u, o.h - r + Math.cos(h) * (r + 0.001), L1 + Math.sin(h) * (r + 0.001)]); }
                return P.pt([u, o.h - r - (s - L1 - L2b), hv + 0.001]);
            };
            for (i = 1; i <= o.seams; i++) { var u = -hu + o.w * i / (o.seams + 1), Lq = []; for (k = 0; k <= 16; k++) Lq.push(over(u, 0.3 + 0.7 * k / 16)); D += path(Lq); }
        }
        var g = '" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="';   // 底下偏一點點的淡線＝布被縫線壓下去的邊
        return '<path transform="translate(' + f2(sw * 0.7) + ' ' + f2(sw * 0.9) + ')" d="' + D + g + K.shade(base, 0.12) + '" stroke-width="' + f2(sw) + '"/><path d="' + D + g + K.shade(base, -0.3) + '" stroke-width="' + f2(sw * 1.1) + '"/>';
    }

    // 抱枕（cushion 加 drawn:true）：小顆的軟東西用網格算，從上面側著看會像石頭，所以用畫的——四角微微翹、中間鼓、一圈縫邊。
    //   站在哪、多大、誰前誰後照那塊軟墊的網格，只有長相是畫的；靠側牆時窄一點、往靠背斜。
    function pillowArt(room, F, o, P, col, K, lineK) {
        var c = P.pt([0, o.h * 0.5, 0]), s = room.project(c[0], c[1], c[2]), q = room.project(c[0] + 1, c[1], c[2]), px = Math.hypot(q[0] - s[0], q[1] - s[1]), side = Math.abs(F.V[0]) > 0.5 ? (F.V[0] > 0 ? 1 : -1) : 0;
        var kx = px * o.w * (side ? 0.44 : 0.56), ky = px * o.h * (side ? 0.62 : 0.56), a = (side * -9 + (o.rotY || 0)) * RAD, ca = Math.cos(a), sa = Math.sin(a), sw = Math.max(1.2, room.personH / 1.7 * 0.012) * (lineK || 1.6);
        var T = function (d) { return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, function (m, x, y) { x *= kx; y *= ky; return f2(s[0] + x * ca - y * sa) + ' ' + f2(s[1] + x * sa + y * ca); }); };
        var low = 'C .85 .52 .9 .66 .95 .78 Q 1 .98 .8 .94 C .4 .86 -.4 .86 -.8 .94 Q -1 .98 -.95 .78 C -.9 .66 -.85 .52 -.84 .34 Z';
        var body = 'M -.8 -.94 C -.4 -.84 .4 -.84 .8 -.94 Q 1 -.98 .95 -.78 C .82 -.35 .82 .35 .95 .78 Q 1 .98 .8 .94 C .4 .86 -.4 .86 -.8 .94 Q -1 .98 -.95 .78 C -.82 .35 -.82 -.35 -.95 -.78 Q -1 -.98 -.8 -.94 Z';
        var ln = '" fill="none" stroke-linecap="round" stroke="';
        return '<path d="' + T(body) + '" fill="' + col.top + '" stroke="' + col.edge + '" stroke-width="' + f2(sw) + '" stroke-linejoin="round"/><path d="' + T('M -.84 .34 C -.4 .68 .4 .68 .84 .34 ' + low) + '" fill="' + col.side + '"/>' +
            '<path d="' + T('M -.5 -.42 C -.3 -.62 .1 -.64 .34 -.54') + ln + K.shade(col.top, 0.3) + '" stroke-width="' + f2(sw * 1.7) + '" opacity=".75"/>' +
            '<path d="' + T('M .84 -.82 C .72 -.72 .66 -.62 .62 -.5 M -.84 -.82 C -.74 -.74 -.7 -.68 -.66 -.58 M .84 .82 C .74 .74 .68 .66 .64 .56 M -.84 .82 C -.74 .74 -.68 .66 -.64 .56') + ln + col.edge + '" stroke-width="' + f2(sw * 0.75) + '"/>' +
            '<path d="' + T(body) + ln + col.edge + '" stroke-width="' + f2(sw) + '" stroke-linejoin="round"/>';
    }

    function part(room, F, spec, o, K, mv) {
        var col = lit(K, colOf(spec, o.color), spec.edgeK), sh = o.shape || 'box', mesh;
        if (sh === 'art') {   // 平面圖小物（花瓶、地球儀）：整張當一個「面」，跟積木一起排前後 → 放在櫃子格子裡會被上面那塊板子擋住，不會凸到板子前面
            var a2 = o.make && o.make(room, F); if (!a2) return [];
            return [{ ps: a2.quad, all: a2.pts, scr: a2.scr, c: a2.pts[0], n: [0, 1, 0], v: true, edges: [], col: col, k: 'side', svg: a2.svg }];
        }
        if (o.flatShade) col = Object.assign({}, col, { front: col.side });   // 朝鏡頭那面不另外壓暗（薄板幾乎側看時，厚度那面會變成一大條深色）
        if (sh === 'box') mesh = gridBox(o);
        else if (sh === 'ball') mesh = gridQuad(o, 1, 1);
        else if (sh === 'cushion') mesh = gridCushion(o);
        else if (sh === 'cyl') mesh = gridQuad(o, o.round == null ? 0.3 : Math.max(0.12, o.round), 1);
        else if (sh === 'lathe') mesh = gridLathe(o);
        else if (sh === 'extrude') mesh = gridExtrude(o);
        else return [];
        if (sh === 'cushion' && mesh.G && win.ROOM_SOFT && win.ROOM_SOFT.draw) {   // 軟墊整塊交給軟形狀那支畫（亮面、暗面是滑順的兩片，不是一格一格的小面），當成一個「面」跟別塊排前後
            var P = placer(F, o, mesh.pivotV, mv), pts = [], cen = [0, 0, 0];
            mesh.G.forEach(function (row, i) { row.forEach(function (g, j) { var w = P.pt(g); pts.push({ p: w, n: P.nv(mesh.N[i][j]) }); cen[0] += w[0]; cen[1] += w[1]; cen[2] += w[2]; }); });
            cen = cen.map(function (v) { return v / pts.length; });
            var cam = room.cam, near = pts.reduce(function (m, q) { var d = Math.hypot(q.p[0] - cam[0], q.p[1] - cam[1], q.p[2] - cam[2]); return d < m[0] ? [d, q.p] : m; }, [1e9, cen])[1];   // 排前後拿離鏡頭最近那一點：墊子整塊壓在底座、靠背上面（拿中心排的話底座、靠背的小面會一片片蓋回墊子，交界一排鋸齒）
            var svg = o.drawn ? pillowArt(room, F, o, P, col, K, spec.lineK) : win.ROOM_SOFT.draw(room, { pts: pts, kind: 'cushion', seam: [] }, { top: col.top, body: col.side, front: col.front, edge: col.edge }, { edgeW: 0.012 * (spec.lineK || 1.6) });
            return [{ ps: [cen], all: pts.map(function (q) { return q.p; }), grid: mesh.G[0].length, c: near, n: [0, 1, 0], v: true, edges: [], col: col, k: 'side', svg: svg }];
        }
        return meshFaces(room, mesh, placer(F, o, mesh.pivotV, mv), col);
    }

    // ── 零件排前後 ──
    // 一塊零件的小面全部連著畫，零件跟零件之間才排前後。以前整件家具的小面混在一起照遠近排，兩塊零件貼著或插進去一點點，
    //   小面就互相蓋來蓋去：座墊跟靠背的交界一排鋸齒、貼在板子上的薄片破一格一格的洞。
    // 誰在前面不看遠近，看「隔開兩塊的那個平面」：鏡頭在平面的哪一邊，那一邊的零件就不會被另一塊擋住（一定對，跟鏡頭角度、靠哪面牆無關）。
    //   插進去一點的，拿插得最淺那個方向當隔開的平面；插得很深、整塊分不出前後的才退回小面混著畫（paintMix）。
    function convexProfile(pr) { var L = pr.length, pos = 0, neg = 0; for (var i = 0; i < L; i++) { var a = pr[i], b = pr[(i + 1) % L], c = pr[(i + 2) % L], k = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (k > 1e-7) pos++; else if (k < -1e-7) neg++; } return !(pos && neg); }
    function geoOf(F, o, mv, pts) {
        var sh = o.shape || 'box', turned = o.tiltU || o.tiltV || o.rotY || (mv && Math.abs(mv.s) > 1e-6), P = turned ? placer(F, o, 0, mv) : null;
        var convex = sh === 'extrude' ? !o.bend && convexProfile((o.profile || []).map(function (q) { return [+q[0], +q[1]]; })) : sh === 'lathe' ? !o.open && convexProfile([[0, +((o.profile || [[0, 0]])[0][1])]].concat(o.profile || []).concat([[0, +((o.profile || [[0, 0]]).slice(-1)[0][1])]])) : true;
        return { pts: pts, flat: sh === 'box' || sh === 'extrude', ax: P ? [P.nv([1, 0, 0]), P.nv([0, 1, 0]), P.nv([0, 0, 1])] : null, convex: convex };
    }
    function span(pts, n) { var a = 1e9, b = -1e9; for (var i = 0; i < pts.length; i++) { var v = pts[i][0] * n[0] + pts[i][1] * n[1] + pts[i][2] * n[2]; if (v < a) a = v; if (v > b) b = v; } return [a, b]; }
    var HITM = 0.6;
    function polyHit(A, B) {   // 兩個凸多邊形在畫面上有沒有疊到
        var T = [A, B];
        for (var t = 0; t < 2; t++) for (var i = 0, P = T[t]; i < P.length; i++) {
            var p = P[i], q = P[(i + 1) % P.length], nx = q[1] - p[1], ny = p[0] - q[0], l = Math.hypot(nx, ny); if (l < 1e-9) continue;
            var a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9, k, v;
            for (k = 0; k < A.length; k++) { v = (A[k][0] * nx + A[k][1] * ny) / l; if (v < a0) a0 = v; if (v > a1) a1 = v; }
            for (k = 0; k < B.length; k++) { v = (B[k][0] * nx + B[k][1] * ny) / l; if (v < b0) b0 = v; if (v > b1) b1 = v; }
            if (a1 < b0 - HITM || b1 < a0 - HITM) return false;   // 外框線有粗細，只差一條線寬的也要排（不排的話，檯面下的門板外框會壓到檯面邊上）
        }
        return true;
    }
    // a、b 兩塊誰在前：1＝a 蓋住 b、−1＝b 蓋住 a、0＝互不相干、2＝插太深分不出來
    var TOUCH = 0.003;
    function frontOf(a, b, cam, base, room) {
        var axes = base.slice(), ga = a.geo, gb = b.geo;
        if (ga.ax || gb.ax) {
            var A = ga.ax || base, B = gb.ax || base; axes = axes.concat(ga.ax || [], gb.ax || []);
            A.forEach(function (x) { B.forEach(function (y) { var c = cross(x, y); if (Math.hypot(c[0], c[1], c[2]) > 0.05) axes.push(nrm(c)); }); });
        }
        var canA = true, canB = true, best = null;
        for (var i = 0; i < axes.length; i++) {
            var n = axes[i], sa = i < 3 ? a.sp[i] : span(ga.pts, n), sb = i < 3 ? b.sp[i] : span(gb.pts, n), c = dot(cam, n), aLow = sb[0] - sa[1] > sa[0] - sb[1];
            var lo = aLow ? sa[1] : sb[1], hi = aLow ? sb[0] : sa[0], g = hi - lo;   // lo＝低的那塊的頂、hi＝高的那塊的底
            if (g >= -TOUCH) {
                if (c >= lo - TOUCH) { if (aLow) canA = false; else canB = false; }   // 鏡頭在高的那邊：低的擋不到高的
                if (c <= hi + TOUCH) { if (aLow) canB = false; else canA = false; }
            } else if (!best || g > best.g) best = { g: g, front: (c > (lo + hi) / 2) === aLow ? -1 : 1, k: -g / Math.max(1e-6, Math.min(sa[1] - sa[0], sb[1] - sb[0])) };
        }
        if (!canA || !canB) return canA ? 1 : canB ? -1 : 0;
        if (best.k < 0.3 && ga.convex && gb.convex) return best.front;
        var p = vote(a, b, room); if (!p) return 0;
        return p.lose < (ga.flat && gb.flat ? FLAT : SMALL) || a.faces[0].svg || b.faces[0].svg ? (p.win > 0.5 ? 1 : -1) : 2;
    }
    // 插得深的兩塊：在畫面上疊到的地方取點，比兩塊各自離鏡頭多近。win＝a 在前面的比例、lose＝排輸那邊有多大一塊會畫錯、hit＝疊到多大（都跟小的那塊比）；沒疊到回 null
    //   方塊、直線剪影：交界寧可是一條乾淨的線，容許多一點（FLAT）；球、圓墊這種軟的，交界的弧線本身就是造型，照實算（SMALL）
    var SMALL = 0.04, FLAT = 0.16;
    function area(h) { var s = 0; for (var i = 0; i < h.length; i++) { var a = h[i], b = h[(i + 1) % h.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
    function vote(a, b, room) {
        var bb = [1e9, -1e9, 1e9, -1e9], A = flat(a, room), B = flat(b, room), box = function (h) { return [Math.min.apply(null, h.map(function (q) { return q[0]; })), Math.max.apply(null, h.map(function (q) { return q[0]; })), Math.min.apply(null, h.map(function (q) { return q[1]; })), Math.max.apply(null, h.map(function (q) { return q[1]; }))]; };
        var x = box(a.hull), y = box(b.hull); bb = [Math.max(x[0], y[0]), Math.min(x[1], y[1]), Math.max(x[2], y[2]), Math.min(x[3], y[3])];
        var win1 = 0, all = 0, N = 14;
        for (var i = 0; i < N; i++) for (var j = 0; j < N; j++) {
            var px = bb[0] + (bb[1] - bb[0]) * (i + 0.5) / N, py = bb[2] + (bb[3] - bb[2]) * (j + 0.5) / N, da = nearAt(A, px, py), db = nearAt(B, px, py);
            if (da == null || db == null || Math.abs(da - db) < 0.001) continue;
            all++; if (da < db) win1++;
        }
        if (!all) return null;
        var one = (bb[1] - bb[0]) * (bb[3] - bb[2]) / N / N / Math.max(1, Math.min(area(a.hull), area(b.hull)));
        return { win: win1 / all, lose: Math.min(win1, all - win1) * one, hit: all * one };
    }
    function flat(g, room) {   // 看得到的小面投影到畫面，留著各點的遠近
        if (g.fl) return g.fl;
        var cam = room.cam, tri = [], put = function (ps) { var q = ps.map(function (p) { var s = room.project(p[0], p[1], p[2]); return [s[0], s[1], Math.hypot(p[0] - cam[0], p[1] - cam[1], p[2] - cam[2])]; }); for (var k = 2; k < q.length; k++) tri.push([q[0], q[k - 1], q[k]]); };
        g.faces.forEach(function (f) { if (f.grid) for (var i = 0; i < f.all.length / f.grid - 1; i++) for (var j = 0; j < f.grid; j++) { var a = i * f.grid + j, b = i * f.grid + (j + 1) % f.grid; put([f.all[a], f.all[b], f.all[b + f.grid], f.all[a + f.grid]]); } else put(f.ps); });
        return g.fl = tri;
    }
    function nearAt(tri, x, y) {
        var best = null;
        for (var i = 0; i < tri.length; i++) {
            var a = tri[i][0], b = tri[i][1], c = tri[i][2], D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(D) < 1e-9) continue;
            var u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D, w = 1 - u - v;
            if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
            var d = u * a[2] + v * b[2] + w * c[2]; if (best == null || d < best) best = d;
        }
        return best;
    }
    function findRing(rel, top) {   // 找一圈互相等的，回那一圈的每一條 [先畫, 後畫]；沒有回 null
        var G = {}, state = {}, path = [], hit = null;
        rel.forEach(function (q) { var a = top(q[0]), b = top(q[1]); if (a !== b) (G[a] = G[a] || []).push([b, q]); });
        function go(v) {
            state[v] = 1; var es = G[v] || [];
            for (var i = 0; i < es.length && !hit; i++) { var w = es[i][0]; path.push([v, es[i][1]]); if (state[w] === 1) { var at = path.length - 1; while (path[at][0] !== w) at--; hit = path.slice(at).map(function (p) { return p[1]; }); return; } if (!state[w]) go(w); if (!hit) path.pop(); }
            state[v] = 2;
        }
        Object.keys(G).forEach(function (v) { if (!hit && !state[v]) go(+v); });
        return hit;
    }
    function paint(room, F, faces, perPart, lineK) {
        var by = {}, L = [], cam = room.cam, base = [[F.U[0], 0, F.U[1]], [0, 1, 0], [F.V[0], 0, F.V[1]]], i, j; HITM = Math.max(0.6, room.personH / 1.7 * 0.012 * (lineK || 1.6) * 1.1);
        faces.forEach(function (f) { var g = by[f.pid]; if (!g) { g = by[f.pid] = { faces: [], geo: f.geo, first: !!f.first, hl: f.hl && perPart === 'hull' }; L.push(g); } g.faces.push(f); });
        L.forEach(function (g) {
            g.hull = g.geo.scr || hull2(g.geo.pts.map(function (p) { return room.project(p[0], p[1], p[2]); }));
            g.sp = base.map(function (n) { return span(g.geo.pts, n); });
            var d = 0; g.geo.pts.forEach(function (p) { d += Math.hypot(p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]); }); g.d = d / g.geo.pts.length;
        });
        var N = L.length, own = L.map(function (g, k) { return k; }), rel = [];
        function top(k) { while (own[k] !== k) k = own[k]; return k; }
        for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) {
            if (L[i].first !== L[j].first) { rel.push(L[i].first ? [i, j] : [j, i]); continue; }   // 零件寫 drawFirst（嵌在框裡的玻璃）：整塊先畫
            if (!polyHit(L[i].hull, L[j].hull)) continue;
            var w = frontOf(L[i], L[j], cam, base, room);
            if (w === 2) own[top(i)] = top(j); else if (w === 1) rel.push([j, i]); else if (w === -1) rel.push([i, j]);   // [先畫, 後畫]
        }
        // 繞成一圈排不出來的：圈裡疊得最少的那一對，只疊到一點點就不理它；疊得多就併成一組，退回小面混著畫
        for (;;) {
            var ring = findRing(rel, top); if (!ring) break;
            var least = null; ring.forEach(function (q) { if (q[2] == null) { var v = vote(L[q[0]], L[q[1]], room); q[2] = v ? v.hit : 0; } if (!least || q[2] < least[2]) least = q; });
            if (least[2] < (L[least[0]].geo.flat && L[least[1]].geo.flat ? FLAT : SMALL)) rel.splice(rel.indexOf(least), 1); else own[top(least[0])] = top(least[1]);
        }
        var C = {}, keys = [];
        L.forEach(function (g, k) { var t = top(k); if (!C[t]) { C[t] = { m: [], d: 0, wait: {}, next: {} }; keys.push(t); } C[t].m.push(g); C[t].d = Math.max(C[t].d, g.d); });
        rel.forEach(function (q) { var a = top(q[0]), b = top(q[1]); if (a !== b) { C[b].wait[a] = 1; C[a].next[b] = 1; } });
        var out = '', left = keys.slice();
        while (left.length) {
            // 後面的都畫完的才輪得到；同時有好幾塊就先畫遠的
            var pick = null, pw = 1e9;
            left.forEach(function (k) { var w2 = Object.keys(C[k].wait).length; if (pick == null || w2 < pw || (w2 === pw && C[k].d > C[pick].d)) { pick = k; pw = w2; } });
            left.splice(left.indexOf(pick), 1); Object.keys(C[pick].next).forEach(function (b) { delete C[b].wait[pick]; });
            var m = C[pick].m;
            out += m.length === 1 && (m[0].hl || m[0].faces[0].svg) ? paintPart(room, m[0], lineK) : paintMix(room, [].concat.apply([], m.map(function (g) { return g.faces; })), perPart, lineK);
        }
        return out;
    }
    // 一塊凸的零件：先描一圈外框（凸包，底色補圓角的缺角），再照顏色一次填完——自己的面互相不會擋，不用切小、不用排
    function paintPart(room, g, lineK) {
        var f0 = g.faces[0]; if (f0.svg) return f0.svg;
        var sw = Math.max(1.2, room.personH / 1.7 * 0.012) * (lineK || 1.6), col = f0.col, D = {}, ord = [];
        g.faces.forEach(function (f) { var c = col[f.k]; if (!D[c]) { D[c] = ''; ord.push(c); } D[c] += 'M' + f.ps.map(function (p) { var s = room.project(p[0], p[1], p[2]); return f2(s[0]) + ' ' + f2(s[1]); }).join('L') + 'Z'; });
        return '<path d="M' + g.hull.map(function (s) { return f2(s[0]) + ' ' + f2(s[1]); }).join('L') + 'Z" fill="' + col.side + '" stroke="' + col.edge + '" stroke-width="' + f2(sw * 2) + '" stroke-linejoin="round"/>' + ord.map(function (c) { return '<path d="' + D[c] + '" fill="' + c + '" stroke="' + c + '" stroke-width="0.7" stroke-linejoin="round"/>'; }).join('') + (f0.deco || '');
    }
    // 幾塊零件的小面混在一起由遠到近畫：只給插得很深、整塊分不出前後的零件用（見 paint）
    // perPart（spec.linesPerPart）：每塊零件的外輪廓線，等那塊零件自己最後一個小面畫完才一起畫。
    //   圓角盒切成很多小面，邊線一小段一小段夾在面中間畫，會被同一塊後畫的小面蓋掉半截，剩下的圓頭排成一顆一顆的鋸齒（房門門框、門板最明顯）。
    //   零件都是凸的，自己的面擋不到自己的外輪廓；之後才畫的別塊零件照樣蓋得住這些線。沒帶＝照舊一面一面畫。
    //   零件寫 linesPerFace 的照舊（房門門檻：壓在門板下面，線晚畫會透到門板上）。
    // perPart === 'hull'（spec.hullLines）：方塊、圓柱、球這種凸的零件，外框改成「畫面上所有點的凸包」一整圈。
    //   毛刺的來源：圓角處的網格照（磨圓過的）法線一格一格決定看不看得到，真正的外輪廓斜斜穿過網格，
    //   丟掉的格子讓填色缺一角一角、外框線沿著格子邊一階一階走，再加上逐段畫的粗圓頭線 → 一顆一顆的毛刺。
    //   凸的東西投影出來還是凸的，外輪廓＝凸包：零件第一個小面之前先畫凸包（底色補缺角＋兩倍寬的外框），零件自己的面蓋掉裡面那半條線，
    //   外面那半條就是外框；之後更近的零件照樣蓋得住。（等零件畫完才描的話，堆疊的零件會被下面那塊的外框線劃過去。）
    //   lathe、extrude 可能凹，照舊一面一面描。預設開；spec.hullLines:false 退回 linesPerPart／一面一面。
    var HULLN = 0;
    function hull2(P) {
        P = P.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
        if (P.length < 3) return P;
        function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
        var lo = [], up = [], i;
        for (i = 0; i < P.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], P[i]) <= 0) lo.pop(); lo.push(P[i]); }
        for (i = P.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], P[i]) <= 0) up.pop(); up.push(P[i]); }
        return lo.slice(0, -1).concat(up.slice(0, -1));
    }
    function paintMix(room, faces, perPart, lineK) {   // lineK＝spec.lineK：描邊粗細倍率（沒寫＝1.6，積木家具原本的粗細；跟手刻家具一樣粗寫 1）
        var lines = {}, lastOf = {}, firstOf = {}, hulls = {}, masks = {};
        var cam = room.cam, pxm = room.personH / 1.7, sw = f2(Math.max(1.2, pxm * 0.012) * (lineK || 1.6)), out = '', cur = null, buf = '';
        var S = function (p) { var s = room.project(p[0], p[1], p[2]); return f2(s[0]) + ' ' + f2(s[1]); };
        faces = [].concat.apply([], faces.map(function (f) { return f.svg ? [f] : splitFace(f, 0.05); }));
        faces.forEach(function (f) { f.d = Math.hypot(f.c[0] - cam[0], f.c[1] - cam[1], f.c[2] - cam[2]) + (f.first ? 100 : 0); });   // first：零件寫 drawFirst（嵌在框裡的玻璃），整塊先畫、框條後畫
        faces.sort(function (x, y) { return y.d - x.d; });
        var decoAt = {}; faces.forEach(function (f, i) { if (f.deco) decoAt[f.pid] = i; });   // 混著畫的時候：那塊零件最後一個小面畫完才畫花紋
        if (perPart === true) faces.forEach(function (f, i) { if (f.lp) lastOf[f.pid] = i; });
        if (perPart === 'hull') {
            faces.forEach(function (f, i) {
                if (!f.hl) return;
                if (firstOf[f.pid] == null) firstOf[f.pid] = i;
                lastOf[f.pid] = i;
                var h = hulls[f.pid] = hulls[f.pid] || [];
                if (f.all) { if (!h.allDone) { h.allDone = true; f.all.forEach(function (p) { h.push(room.project(p[0], p[1], p[2])); }); } }   // 整塊的點（見 meshFaces allW）
                else f.ps.forEach(function (p) { h.push(room.project(p[0], p[1], p[2])); });
            });
            var hp = {};
            Object.keys(hulls).forEach(function (k) { hp[k] = hull2(hulls[k]); hulls[k] = 'M ' + hp[k].map(function (s) { return f2(s[0]) + ' ' + f2(s[1]); }).join(' L ') + ' Z'; });
            // 貼在別塊前面的小零件（整個落在另一塊更早開始畫的零件凸包裡：機身上的門框、旋鈕）：那塊的小面會晚一點蓋過來把外框吃掉，
            //   所以這種零件畫完再補描一次外框（late）。大塊的（機身、頂蓋）不補，補了會劃過疊在上面的零件。
            function inside(pt, poly) { var pos = 0, neg = 0; for (var i = 0; i < poly.length; i++) { var a = poly[i], b = poly[(i + 1) % poly.length], c = (b[0] - a[0]) * (pt[1] - a[1]) - (b[1] - a[1]) * (pt[0] - a[0]); if (c > 0.5) pos++; else if (c < -0.5) neg++; } return !(pos && neg); }
            Object.keys(hp).forEach(function (k) {
                hp[k].late = Object.keys(hp).some(function (q) { return q !== k && firstOf[q] < firstOf[k] && hp[k].every(function (pt) { return inside(pt, hp[q]); }); });
            });
            Object.keys(hp).forEach(function (k) { if (hp[k].late) lastOf[k] = -lastOf[k] - 1; });   // 負的＝要補描（-1 起算，0 也分得出來）
            // 補描的外框是最後才畫：擋在它前面的零件（書櫃頂板、層板蓋住裡面的書）那幾塊要遮掉，不然線會穿過去。
            //   每塊零件（含 lathe、extrude）算凸包＋平均遠近，比它近的整塊用 mask 挖掉。
            var allP = {}, dSum = {}, dN = {};
            faces.forEach(function (f) { var a2 = allP[f.pid] = allP[f.pid] || []; f.ps.forEach(function (p) { a2.push(room.project(p[0], p[1], p[2])); }); dSum[f.pid] = (dSum[f.pid] || 0) + f.d; dN[f.pid] = (dN[f.pid] || 0) + 1; });
            Object.keys(hp).forEach(function (k) {
                if (!hp[k].late) return;
                var me = dSum[k] / dN[k], cover = Object.keys(allP).filter(function (q) { return q !== k && dSum[q] / dN[q] < me; });
                if (!cover.length) return;
                var mid = 'bfm' + (++HULLN);
                masks[k] = { id: mid, svg: '<mask id="' + mid + '" maskUnits="userSpaceOnUse" x="-10000" y="-10000" width="20000" height="20000"><rect x="-10000" y="-10000" width="20000" height="20000" fill="#fff"/>' + cover.map(function (q) { return '<path d="M ' + hull2(allP[q]).map(function (s2) { return f2(s2[0]) + ' ' + f2(s2[1]); }).join(' L ') + ' Z" fill="#000"/>'; }).join('') + '</mask>' };
            });
        }
        function flush() { if (buf) out += '<path d="' + buf + '" fill="' + cur.split('|')[0] + '" stroke="' + cur.split('|')[0] + '" stroke-width="0.7" stroke-linejoin="round"/>'; buf = ''; }
        faces.forEach(function (f, fi) {
            if (f.svg) { flush(); cur = null; out += f.svg; return; }   // 軟墊：整塊畫好的
            if (f.hl && hulls[f.pid] && firstOf[f.pid] === fi) { flush(); cur = null; out += '<path d="' + hulls[f.pid] + '" fill="' + f.col.side + '" stroke="' + f.col.edge + '" stroke-width="' + f2(sw * 2) + '" stroke-linejoin="round"/>'; }
            var key = f.col[f.k] + '|', d = 'M ' + f.ps.map(S).join(' L ') + ' Z ';
            if (key !== cur) { flush(); cur = key; }
            buf += d;
            var ln = '', L = f.ps.length;
            for (var e = 0; e < L; e++) if (f.edges[e]) { var p0 = room.project(f.ps[e][0], f.ps[e][1], f.ps[e][2]), p1 = room.project(f.ps[(e + 1) % L][0], f.ps[(e + 1) % L][1], f.ps[(e + 1) % L][2]); if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.3) ln += 'M ' + S(f.ps[e]) + ' L ' + S(f.ps[(e + 1) % L]) + ' '; }   // 長度 0 的邊（球頂點）不畫，不然變一個黑點
            if (f.hl && hulls[f.pid]) {
                // 外框已經在第一個小面之前描好（見上）；貼在前面的小零件畫完再補描一次
                if (lastOf[f.pid] === -fi - 1) { flush(); cur = null; var mk2 = masks[f.pid]; out += (mk2 ? mk2.svg : '') + '<path d="' + hulls[f.pid] + '" fill="none" stroke="' + f.col.edge + '" stroke-width="' + sw + '" stroke-linejoin="round"' + (mk2 ? ' mask="url(#' + mk2.id + ')"' : '') + '/>'; }
            } else if (perPart === true && f.lp) {
                if (ln) lines[f.pid] = (lines[f.pid] || '') + ln;
                if (lastOf[f.pid] === fi && lines[f.pid]) { flush(); cur = null; out += '<path d="' + lines[f.pid] + '" fill="none" stroke="' + f.col.edge + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
            } else if (ln) { flush(); cur = null; out += '<path d="' + ln + '" fill="none" stroke="' + f.col.edge + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
            if (f.deco && decoAt[f.pid] === fi) { flush(); cur = null; out += f.deco; }
        });
        flush();
        return out;
    }

    // 零件在家具座標的框 [x0, x1, z0, z1, y0, y1]（沒算斜放；門軸、把手夠用）
    function partBox(o) {
        if (o.shape === 'lathe') { var R = Math.max.apply(null, o.profile.map(function (q) { return +q[0]; })), H = Math.max.apply(null, o.profile.map(function (q) { return +q[1]; })); return [o.x - R, o.x + R, o.z - R, o.z + R, o.y || 0, (o.y || 0) + H]; }
        if (o.shape === 'extrude') { var zs = o.profile.map(function (q) { return +q[0]; }), ys = o.profile.map(function (q) { return +q[1]; }); return [o.x - o.w / 2, o.x + o.w / 2, Math.min.apply(null, zs), Math.max.apply(null, zs), Math.min.apply(null, ys), Math.max.apply(null, ys)]; }
        return [o.x - o.w / 2, o.x + o.w / 2, o.z - o.d / 2, o.z + o.d / 2, o.y || 0, (o.y || 0) + o.h];
    }
    // 每扇門：{ mv（這一刻怎麼動）, handle（家具座標，動完之後）}
    function doorNames(spec) {
        var defs = spec.doors || {}, seen = {};
        (spec.parts || []).forEach(function (o) { if (o.door != null && defs[o.door]) seen[o.door] = 1; });
        return Object.keys(seen);
    }
    function openOf(opt) {
        var o = opt && opt.open;
        return function (nm) { var v = o && typeof o === 'object' ? o[nm] : o; return Math.max(0, Math.min(1, +v || 0)); };
    }
    function doorMoves(room, F, spec, openFn, K) {
        var out = {}, defs = spec.doors || {}, groups = {};
        (spec.parts || []).forEach(function (o) { if (o.door == null || !defs[o.door]) return; (groups[o.door] = groups[o.door] || []).push(o); });
        Object.keys(groups).forEach(function (nm) {
            var def = defs[nm], ps = groups[nm], B = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
            ps.forEach(function (o) { var b = partBox(o); for (var i = 0; i < 6; i++) B[i] = i % 2 ? Math.max(B[i], b[i]) : Math.min(B[i], b[i]); });
            var hinge = def.hinge, slide = +def.slide || 0, mv, open = openFn(nm);
            if (slide) mv = { ax: 0, az: 0, c: 1, s: 0, slide: slide * open, kind: 'slide' };
            else if (+def.slideX) mv = { ax: 0, az: 0, c: 1, s: 0, slide: 0, dx: +def.slideX * open, kind: 'slideX' };   // 拉門：沿牆（家具 x）滑開，正＝往 +x
            else {
                if (hinge !== 'left' && hinge !== 'right') hinge = K.camDist(room, F.at(B[0], B[3], (B[4] + B[5]) / 2)) > K.camDist(room, F.at(B[1], B[3], (B[4] + B[5]) / 2)) ? 'left' : 'right';
                // 左邊門軸：活動邊（+x）往房間（+z）轉＝正角度；右邊門軸反過來
                var a = (hinge === 'left' ? 1 : -1) * Math.max(0, Math.min(170, def.angle == null ? 100 : +def.angle)) * open * RAD;
                mv = { ax: hinge === 'left' ? B[0] : B[1], az: B[2], c: Math.cos(a), s: Math.sin(a), slide: 0, kind: 'door', hinge: hinge };
            }
            var hp = ps.filter(function (o) { return o.handle; })[0], h;
            if (hp) { var hb = partBox(hp); h = [(hb[0] + hb[1]) / 2, (hb[2] + hb[3]) / 2, (hb[4] + hb[5]) / 2]; }
            else h = [mv.kind === 'door' ? (mv.hinge === 'left' ? B[1] - 0.04 : B[0] + 0.04) : (B[0] + B[1]) / 2, B[3], (B[4] + B[5]) / 2];
            var m = moveXZ(mv, h[0], h[1]);
            out[nm] = { mv: mv, handle: [m[0], m[1], h[2]], open: open };
        });
        return out;
    }

    function wallLen(room, place) { var D = room.dims; return place === 'back' ? D.iR - D.iL : D.iB - D.iF; }

    function frameOf(room, spec, opt) {
        var K = kit();
        if (opt.frame) return { K: K, place: 'free', F: opt.frame };   // 落地自由擺（例：洗衣籃）：呼叫端給好框（turnFrame，原點＝家具 x0 z0 那角）；快取靠 opt.frameKey 分
        var place = opt.place || spec.place || 'back', gap = opt.gap != null ? opt.gap : (spec.gap != null ? spec.gap : 0.03);
        var W = +spec.w, along = opt.along != null ? opt.along : (spec.along != null ? spec.along : Math.max(0.02, (wallLen(room, place) - W) / 2 - gap));
        return { K: K, place: place, F: K.wallLine(room, place, along, W, gap) };
    }
    function handlesAt(room, spec, opt) {
        opt = opt || {};
        var fr = frameOf(room, spec, opt), DM = doorMoves(room, fr.F, spec, openOf(opt), fr.K), out = {};
        Object.keys(DM).forEach(function (nm) { out[nm] = fr.F.at(DM[nm].handle[0], DM[nm].handle[1], DM[nm].handle[2]); });
        return out;
    }
    // ── 共用段「開門／關門」的時間軸 ──
    //   evs：[{ t: 秒, door: '門名'（'' 或沒寫＝全部的門）, to: 1 開／0 關 }]；回這一刻 { open: { 門名: 0～1 }, hand: { door, w 手搭在把手上多少 0～1, to } 或 null }。
    //   手在門開始動之前 reach 秒伸過去、拉／推 pull 秒（門跟著手動）、放手 let 秒收回；第一個事件是「關」的門一開始算開著。
    var DOOR_SEG = { reach: 0.35, pull: 0.7, let: 0.3 };
    function doorSeg(evs, t, names) {
        var S = DOOR_SEG, sm = function (x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
        evs = (evs || []).slice().sort(function (a, b) { return a.t - b.t; });
        var open = {}, hand = null, hw = 0;
        (names || []).forEach(function (nm) {
            var mine = evs.filter(function (e) { return !e.door || e.door === nm; });
            var v = mine.length && !mine[0].to ? 1 : 0;
            mine.forEach(function (e) { if (t >= e.t) v = v + ((e.to ? 1 : 0) - v) * sm((t - e.t) / S.pull); });
            open[nm] = v;
        });
        evs.forEach(function (e) {
            var w = 0;
            if (t >= e.t - S.reach && t < e.t) w = sm((t - e.t + S.reach) / S.reach);
            else if (t >= e.t && t <= e.t + S.pull) w = 1;
            else if (t > e.t + S.pull && t < e.t + S.pull + S.let) w = 1 - sm((t - e.t - S.pull) / S.let);
            if (w > hw) { hw = w; hand = { door: e.door || '', w: w, to: e.to ? 1 : 0, who: e.who }; }
        });
        return { open: open, hand: hand };
    }

    // 投影一次要 10～40ms（幾千個小面）：畫面每 60ms 整間重畫，放幾件就卡死。
    //   同一個房間鏡頭（用投影兩個點當指紋）＋同一份清單＋同一組擺法／開門 → 直接回上次的結果（淺複製，呼叫的人會改 svg 字串）。
    var CACHE = new Map(), CACHE_MAX = 120;
    function build(room, spec, opt) {
        opt = opt || {};
        var p0 = room.project(0, 0, 0), p1 = room.project(1, 1, 1), key;
        try { key = JSON.stringify([p0, p1, room.personH, spec, opt.place, opt.along, opt.gap, opt.open, opt.colors, !!opt.splitDoors, opt.frame ? (opt.frameKey || null) : 0, !!room.crispShadow]); } catch (e) { key = null; }
        if (opt.frame && !opt.frameKey) key = null;   // 自由擺沒給 frameKey＝不快取（不然換位置拿到舊的）
        var hit = key && CACHE.get(key);
        if (hit) {
            CACHE.delete(key); CACHE.set(key, hit);
            // opt.fast（每格重畫的呼叫端）：同一個樣子用到第二次就轉成一張圖，之後只貼圖；幾千個小面每格塞進頁面才是最慢的
            if (opt.fast) { hit.hits = (hit.hits || 0) + 1; if (hit.hits >= 2) rasterize(hit); if (hit.imgSvg) return Object.assign({}, hit, { svg: hit.imgSvg }); }
            return Object.assign({}, hit);
        }
        var r = buildRaw(room, spec, opt);
        if (key) { CACHE.set(key, r); if (CACHE.size > CACHE_MAX) CACHE.delete(CACHE.keys().next().value); }
        return Object.assign({}, r);
    }
    function rasterize(r) {
        if (r.rasterBusy || r.imgSvg || typeof document === 'undefined' || !win.URL || !win.Blob) return;
        r.rasterBusy = true;
        try {
            var NS = 'http://www.w3.org/2000/svg', tmp = document.createElementNS(NS, 'svg'), bb;
            tmp.setAttribute('style', 'position:absolute;left:-9999px;top:0;width:10px;height:10px;visibility:hidden');
            tmp.innerHTML = r.svg; document.body.appendChild(tmp);
            try { bb = tmp.firstElementChild.getBBox(); } finally { tmp.remove(); }
            if (!bb || !(bb.width > 0 && bb.height > 0)) return;
            var pad = 4, x = bb.x - pad, y = bb.y - pad, w = bb.width + 2 * pad, h = bb.height + 2 * pad, S = 3;
            var src = '<svg xmlns="' + NS + '" viewBox="' + [x, y, w, h].join(' ') + '" width="' + Math.ceil(w * S) + '" height="' + Math.ceil(h * S) + '">' + r.svg + '</svg>';
            var img = new Image(), url = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' }));
            img.onload = function () {
                try {
                    var cv = document.createElement('canvas'); cv.width = Math.ceil(w * S); cv.height = Math.ceil(h * S);
                    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
                    cv.toBlob(function (b) {
                        if (!b) return;
                        var head = (r.svg.match(/^<g [^>]*>/) || ['<g>'])[0], bu = URL.createObjectURL(b), pre = new Image();
                        // 先解碼完才換成貼圖：不然第一次貼上去那一格還沒解碼、整件空白一下（門關好那一刻會閃）
                        pre.src = bu; r._pre = pre;
                        (pre.decode ? pre.decode() : Promise.resolve()).catch(function () { }).then(function () {
                        r.imgSvg = head + '<image href="' + bu + '" x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" width="' + w.toFixed(2) + '" height="' + h.toFixed(2) + '" preserveAspectRatio="none"/></g>';
                        });
                    });
                } finally { URL.revokeObjectURL(url); }
            };
            img.onerror = function () { URL.revokeObjectURL(url); };
            img.src = url;
        } catch (e) { /* 轉不了就一直用向量 */ }
    }
    function buildRaw(room, spec, opt) {
        opt = opt || {};
        var fr = frameOf(room, spec, opt), K = fr.K, place = fr.place, F = fr.F, W = +spec.w, Dp = +spec.d;
        var sp = Object.assign({}, spec, { colors: Object.assign({}, spec.colors || {}, opt.colors || {}) });
        var id = 'bf' + (++UID), faces = [];
        var DM = doorMoves(room, F, spec, openOf(opt), K), handles = {}, open = {};
        Object.keys(DM).forEach(function (nm) { open[nm] = DM[nm].open; });
        Object.keys(DM).forEach(function (nm) { handles[nm] = F.at(DM[nm].handle[0], DM[nm].handle[1], DM[nm].handle[2]); });
        // opt.splitDoors：開著的門另外畫成一層（doorLayers，各帶自己的地上那塊＋遠近），呼叫的人拿去跟小人排前後。
        //   不拆的話整件只有關門時貼牆那一條地上範圍，門開進房間擋在小人前面，小人還是畫在門上面。
        var split = !!opt.splitDoors, dFaces = {}, dParts = {}, lFaces = {}, lParts = {};   // 零件寫 layer:'名字' 的也拆成自己一層（房門：門後那間的顏色、左右門框、門楣），穿門的人才能夾在中間排前後
        var pp = spec.hullLines === false ? !!spec.linesPerPart : 'hull';   // 所有積木預設凸包外框（見 paint 上面）；寫 hullLines:false 退回逐面描線
        (spec.parts || []).forEach(function (o, pi) {
            var dm = o.door != null && DM[o.door], mv = dm && dm.open > 0 ? dm.mv : null, fs = part(room, F, sp, o, K, mv), out = faces;
            var geo = fs.length ? geoOf(F, o, mv, fs[0].all) : null; if (geo && fs[0].scr) geo.scr = fs[0].scr;
            if ((o.quilt || o.seams) && fs.length) { var dc = tuftOf(room, F, sp, o, K, mv); fs.forEach(function (f) { f.deco = dc; }); }
            fs.forEach(function (f) { f.pid = pi; f.geo = geo; f.lp = !o.linesPerFace; if (o.drawFirst) f.first = true;f.hl = pp === 'hull' && !o.linesPerFace && /^(box|cyl|ball)$/.test(o.shape || 'box'); });
            if (split && o.layer) { out = lFaces[o.layer] = lFaces[o.layer] || []; (lParts[o.layer] = lParts[o.layer] || []).push(o); }
            else if (split && dm && dm.open > 0.01) { out = dFaces[o.door] = dFaces[o.door] || []; (dParts[o.door] = dParts[o.door] || []).push(o); }
            fs.forEach(function (f) { out.push(f); });
        });
        var g = (spec.noShadow ? '' : K.shadowUnder(room, F, W, Dp, id, 0.2)) + paint(room, F, faces, pp, spec.lineK);
        var fp = [[0, 0], [W, 0], [W, Dp], [0, Dp]].map(function (q) { var w = F.at(q[0], q[1], 0); return room.project(w[0], w[1], w[2]); });
        var nmTag = String(spec.name || 'block').replace(/"/g, ''), doorLayers = [];
        Object.keys(dFaces).forEach(function (nm) {
            var B = [1e9, -1e9, 1e9, -1e9], mv = DM[nm].mv;
            dParts[nm].forEach(function (o) { var b = partBox(o); B[0] = Math.min(B[0], b[0]); B[1] = Math.max(B[1], b[1]); B[2] = Math.min(B[2], b[2]); B[3] = Math.max(B[3], b[3]); });
            var ws = [[B[0], B[2]], [B[1], B[2]], [B[1], B[3]], [B[0], B[3]]].map(function (q) { var m = moveXZ(mv, q[0], q[1]); return F.at(m[0], m[1], 0); });
            var c = ws.reduce(function (a, w) { return [a[0] + w[0] / 4, 0, a[2] + w[2] / 4]; }, [0, 0, 0]);
            doorLayers.push({ name: nm, svg: '<g class="rf-block rf-block-door" data-furniture="' + nmTag + '" data-door="' + String(nm).replace(/"/g, '') + '">' + paint(room, F, dFaces[nm], pp, spec.lineK) + '</g>', footprint: ws.map(function (w) { return room.project(w[0], w[1], w[2]); }), depth: K.camDist(room, c) });
        });
        return { name: spec.name, place: place, svg: '<g class="rf-block" data-furniture="' + nmTag + '">' + g + '</g>', footprint: fp, depth: K.camDist(room, F.at(W / 2, Dp / 2, 0)), frame: F, open: open, handles: handles, hasDoors: Object.keys(DM).length > 0, doorLayers: doorLayers, partLayers: Object.keys(lFaces).map(function (nm) {
            // 地上那塊＋遠近照這層零件的框；'under'（貼牆的門後那間）沒有地上範圍、遠近推到牆後面，永遠在人後面
            var B = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; lParts[nm].forEach(function (o) { var b = partBox(o); for (var i = 0; i < 6; i++) B[i] = i % 2 ? Math.max(B[i], b[i]) : Math.min(B[i], b[i]); });
            var under = nm === 'under', c = under ? F.at((B[0] + B[1]) / 2, -0.3, 0) : F.at((B[0] + B[1]) / 2, (B[2] + B[3]) / 2, (B[4] + B[5]) / 2);
            var foot = under ? null : [[B[0], B[2]], [B[1], B[2]], [B[1], B[3]], [B[0], B[3]]].map(function (q) { var w = F.at(q[0], q[1], 0); return room.project(w[0], w[1], w[2]); });
            return { name: nm, svg: '<g class="rf-block rf-block-layer" data-furniture="' + nmTag + '" data-layer="' + nm + '">' + paint(room, F, lFaces[nm], pp, spec.lineK) + '</g>', depth: K.camDist(room, c), footprint: foot };
        }) };
    }

    // ── 房門（牆上的門）：一樣是一份積木清單，開關照上面 doors／doorSeg 那套，不另寫開門 ──
    //   roomDoorSpec(room, opt) → spec；opt：place（back／leftWall／rightWall）、along、hinge（left／right，預設 left）、to（門後通往哪個房型）。
    //   牆是切開的矮牆（0.68 左右），小人 1.15：門跟牆一起切到牆頂會比小人矮一截、看起來像矮櫃，所以門洞固定 1.32 高、加門楣，高出牆頂。
    //   門後貼一塊「下一間」的牆色＋地板色（照 to 換色），門打開才看得到。spec.to 留給之後多房間切換：走進這扇門＝換到那個房型。
    var ROOM_DOOR_BEYOND = {   // 門後那間的顏色：[牆, 地板]
        bathroom: ['#b9cfcb', '#dfe6e3'], living: ['#e3d5bf', '#c79b6c'], standard: ['#e6ddcb', '#c9a06e'], balcony: ['#d3e6ef', '#d6ac7a'],
        entry: ['#ece3d2', '#cfcfd3'], outside: ['#c8cfd2', '#a7a9a8']   // 玄關（磁磚地）、大門外（樓梯間）
    };
    // 大門（opt.main）：跟房門同一份積木，只換深色門板＋金色把手（門洞大小、開法、進出都一樣）
    var MAIN_DOOR_COLORS = { door: '#8f6547', panel: '#7c563b', knob: '#d8b45a' };
    // 落地拉門（opt.glass，陽台）：門洞、門框、門楣、門後那間、門檻（滑軌）跟房門同一套，門板換成兩片玻璃拉門：
    //   門軸那頭（hinge）是固定那片（靠牆、在後），另一片在前面（靠房間），開門＝沿牆滑到固定那片前面（doors slideX），開口留在不是門軸那頭。
    //   側牆預設 hinge 跟房門一樣在靠後那頭 → 開口在靠鏡頭那頭，穿門的人看得到。passU＝開口正中（穿門的人走這條線、開門站這裡）。
    //   玻璃不做半透明（paint 照顏色合批、凸包墊底都是不透明的）：玻璃色＝淡藍混門後那間的牆色，看起來像透過玻璃看到裡面。
    //   兩片前後錯開 1.4 公分：開著的那片另成一層（splitDoors）畫在固定那片前面，關著時只在中間那條直框重疊。
    function mixHex(a, b, t) { var p = function (h, i) { return parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); }; return '#' + [0, 1, 2].map(function (i) { var v = Math.round(p(a, i) * (1 - t) + p(b, i) * t); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
    function glassDoorSpec(room, opt) {
        var D = room && room.dims, place = opt.place || 'back', W = 1.0, Dp = 0.07, J = 0.05, PW = W - J * 2, OV = 0.035, P = (PW + OV) / 2;   // OV＝直框寬：關著時中間兩根直框剛好前後疊成一根，玻璃不跟另一片的框重疊
        var H = opt.h != null ? +opt.h : 1.32, TOP = 0.06;
        var dflt = place === 'back' && D ? Math.max(0.02, (D.iR - D.iL) - W - 0.3) : 0.12;
        var along = opt.along != null ? opt.along : dflt;
        var hinge = opt.hinge === 'right' || opt.hinge === 'left' ? opt.hinge : place === 'rightWall' ? 'right' : 'left';
        var bd = ROOM_DOOR_BEYOND[opt.to] || ['#8d7d6b', '#a8916f'], FH = Math.min(0.13, H * 0.1);
        var fx0 = hinge === 'left' ? J : W - J - P, mx0 = hinge === 'left' ? W - J - P : J;   // 固定那片、拉的那片左邊緣
        var slideX = (hinge === 'left' ? -1 : 1) * (P - OV), passU = hinge === 'left' ? (J + P + W - J) / 2 : (J + W - J - P) / 2;
        var y0 = 0.012, hh = H - y0 - 0.004, S = 0.035, RB = 0.06, RT = 0.04, PD = 0.018, zF = 0.022, zM = 0.05, flat = place !== 'back';
        function pane(x0, z, door) {
            var x1 = x0 + P, cx = (x0 + x1) / 2, iw = P - S * 2, o = function (q) { if (door) q.door = door; q.flatShade = true; return q; };   // 細框、玻璃都不另壓暗（壓暗後框變灰、玻璃變深灰藍）
            return [
                o({ shape: 'box', x: cx, z: z, y: y0 + RB, w: iw, d: PD, h: hh - RB - RT, color: 'glass', round: 0.05, drawFirst: true }),   // 玻璃跟直框、橫框貼齊：照遠近排會交錯成一條一條鋸齒 → 玻璃整塊先畫
                o({ shape: 'box', x: x0 + S / 2, z: z, y: y0, w: S, d: PD, h: hh, color: 'pane', round: 0.15 }),
                o({ shape: 'box', x: x1 - S / 2, z: z, y: y0, w: S, d: PD, h: hh, color: 'pane', round: 0.15 }),
                o({ shape: 'box', x: cx, z: z, y: y0, w: iw, d: PD, h: RB, color: 'pane', round: 0.15 }),
                o({ shape: 'box', x: cx, z: z, y: y0 + hh - RT, w: iw, d: PD, h: RT, color: 'pane', round: 0.15 })
            ];
        }
        var hx = hinge === 'left' ? mx0 + P - S / 2 : mx0 + S / 2;   // 把手在拉的那片離門軸遠的那根直框上
        var parts = [
            { shape: 'box', x: W / 2, z: 0.004, y: FH, w: PW + 0.01, d: 0.006, h: H - FH, color: 'beyond', layer: 'under' },
            { shape: 'box', x: W / 2, z: 0.004, y: 0, w: PW + 0.01, d: 0.006, h: FH, color: 'beyondFloor', layer: 'under' },
            { shape: 'box', x: J / 2, z: Dp / 2, y: 0, w: J, d: Dp, h: H, color: 'frame', round: 0.2, layer: 'jambL' },
            { shape: 'box', x: W - J / 2, z: Dp / 2, y: 0, w: J, d: Dp, h: H, color: 'frame', round: 0.2, layer: 'jambR' },
            { shape: 'box', x: W / 2, z: Dp / 2, y: H, w: W + 0.02, d: Dp + 0.01, h: TOP, color: 'frame', round: 0.25, layer: 'top' },
            { shape: 'box', x: W / 2, z: Dp / 2, y: 0, w: PW, d: Dp, h: 0.012, color: 'sill', round: 0.2, layer: 'under' }   // 滑軌
        ].concat(pane(fx0, zF, null), pane(mx0, zM, '門'), [
            { shape: 'box', x: hx, z: zM + PD / 2 + 0.0145, y: 0.36, w: 0.018, d: 0.025, h: 0.17, color: 'knob', round: 0.4, door: '門', handle: true }
        ]);
        return {
            name: '落地拉門', w: W, d: Dp, h: H + TOP, place: place, gap: 0, along: along, noShadow: true, linesPerPart: true, hullLines: true, to: opt.to || '', glass: true, passU: passU,
            colors: { frame: '#f3ead9', sill: '#cfc8bb', pane: '#f6f3ec', glass: mixHex('#cde9f3', bd[0], 0.3), knob: '#a9b3b8', beyond: bd[0], beyondFloor: bd[1] },
            doors: { '門': { slideX: slideX, hinge: hinge } },
            parts: parts
        };
    }
    function roomDoorSpec(room, opt) {
        opt = opt || {};
        if (opt.glass) return glassDoorSpec(room, opt);
        var D = room && room.dims, place = opt.place || 'back', W = 0.7, Dp = 0.07, J = 0.05, PW = W - J * 2;
        var H = opt.h != null ? +opt.h : 1.32, TOP = 0.06;   // 門洞高（比小人 1.15 高一點，會高過矮牆）、門楣厚
        var dflt = place === 'back' && D ? Math.max(0.02, (D.iR - D.iL) - W - 0.3) : 0.25;   // 後牆預設靠右、讓開中間的窗；側牆預設靠後
        var along = opt.along != null ? opt.along : dflt;
        // 門軸預設：側牆放在靠後牆那頭（門往裡面開，站把手旁的人在門前面看得到；放靠鏡頭那頭會整個擋住人）。左牆家具座標 x=0 是靠後那頭、右牆 x=W 是靠後那頭
        var hinge = opt.hinge === 'right' || opt.hinge === 'left' ? opt.hinge : place === 'rightWall' ? 'right' : 'left', act = hinge === 'left' ? W - J - 0.07 : J + 0.07;   // 把手在活動邊
        var hy = 0.42, bd = ROOM_DOOR_BEYOND[opt.to] || ['#8d7d6b', '#a8916f'];
        var dz = 0.036, dd = 0.03, dy = 0.012, dh = H - dy - 0.004, FH = Math.min(0.13, H * 0.1);   // FH＝門後那間地板那條的高
        var parts = [
            // 門洞後面：下一間的牆＋地板（貼牆一層薄片）
            { shape: 'box', x: W / 2, z: 0.004, y: FH, w: PW + 0.01, d: 0.006, h: H - FH, color: 'beyond', layer: 'under' },
            { shape: 'box', x: W / 2, z: 0.004, y: 0, w: PW + 0.01, d: 0.006, h: FH, color: 'beyondFloor', layer: 'under' },
            // 門框：左右兩根＋門檻
            { shape: 'box', x: J / 2, z: Dp / 2, y: 0, w: J, d: Dp, h: H, color: 'frame', round: 0.2, layer: 'jambL' },
            { shape: 'box', x: W - J / 2, z: Dp / 2, y: 0, w: J, d: Dp, h: H, color: 'frame', round: 0.2, layer: 'jambR' },
            { shape: 'box', x: W / 2, z: Dp / 2, y: H, w: W + 0.02, d: Dp + 0.01, h: TOP, color: 'frame', round: 0.25, layer: 'top' },
            // 門檻跟門後那片同一層（最先畫）：平躺在門板底下，跟門板一起排小面時窄房間斜看會被排到門板前面、蓋掉門板下角
            { shape: 'box', x: W / 2, z: Dp / 2, y: 0, w: PW, d: Dp, h: 0.01, color: 'sill', round: 0.2, layer: 'under' },
            // 門板＋把手（掛在「門」上）。貼在門板上的薄片（凹板、把手底座）不要加：離門板太近，小面排前後會交錯成一條一條鋸齒
            // 側牆的門板：正面算 side、3 公分厚的那面朝鏡頭算 front（最暗），斜看時厚度那面跟正面差不多寬、圓角處還突然換色 → 一坨深色。側牆門板整塊同色，只靠外框分形狀
            { shape: 'box', x: W / 2, z: dz, y: dy, w: PW - 0.008, d: dd, h: dh, color: 'door', round: 0.12, door: '門', flatShade: place !== 'back' },
            { shape: 'ball', x: act, z: dz + dd / 2 + 0.018, y: hy - 0.014, w: 0.045, d: 0.03, h: 0.028, color: 'knob', door: '門', handle: true }
        ];
        return {
            // hullLines：窄房間的側牆門幾乎側面朝鏡頭，圓角門板、門框的網格一格一格判看不看得到，外框和填色會一階一階變成鋸齒；改描凸包一整圈（門檻 linesPerFace 照舊）
            name: '房門', w: W, d: Dp, h: H + TOP, place: place, gap: 0, along: along, noShadow: true, linesPerPart: true, hullLines: true, to: opt.to || '',
            colors: Object.assign({ frame: '#f3ead9', sill: '#d8c7a8', door: '#d9a877', panel: '#c99764', plate: '#b08a4a', knob: '#c9a24f', beyond: bd[0], beyondFloor: bd[1] }, opt.main ? MAIN_DOOR_COLORS : {}),
            doors: { '門': { hinge: hinge, angle: 95 } },
            parts: parts
        };
    }

    win.BLOCK_FURNITURE = { build: build, handlesAt: handlesAt, doorNames: doorNames, doorSeg: doorSeg, DOOR_SEG: DOOR_SEG, roomDoorSpec: roomDoorSpec, ROOM_DOOR_BEYOND: ROOM_DOOR_BEYOND };
})();


// ── BLOCK_SAMPLES ──────────────────────────────────────────────
// 積木家具範例三件（手寫，畫風範例；也可當生成清單的參考範例）
window.BLOCK_SAMPLES = [
  { name: '三人座絨布沙發', w: 1.5, d: 0.62, h: 0.5, place: 'rightWall',
    colors: { frame: '#4f7a5c', cushion: '#5e8c6a', leg: '#8d8f96', pillow: '#e6b85c' },
    parts: [
      { shape: 'cyl', x: 0.09, z: 0.09, y: 0, w: 0.04, d: 0.04, h: 0.07, color: 'leg' },
      { shape: 'cyl', x: 1.41, z: 0.09, y: 0, w: 0.04, d: 0.04, h: 0.07, color: 'leg' },
      { shape: 'cyl', x: 0.09, z: 0.53, y: 0, w: 0.04, d: 0.04, h: 0.07, color: 'leg' },
      { shape: 'cyl', x: 1.41, z: 0.53, y: 0, w: 0.04, d: 0.04, h: 0.07, color: 'leg' },
      { shape: 'box', x: 0.75, z: 0.10, y: 0.06, w: 1.5, d: 0.18, h: 0.44, color: 'frame', round: 0.3 },
      { shape: 'box', x: 0.75, z: 0.41, y: 0.06, w: 1.18, d: 0.42, h: 0.10, color: 'frame', round: 0.3 },
      { shape: 'box', x: 0.08, z: 0.405, y: 0.06, w: 0.16, d: 0.43, h: 0.26, color: 'frame', round: 0.35 },
      { shape: 'box', x: 1.42, z: 0.405, y: 0.06, w: 0.16, d: 0.43, h: 0.26, color: 'frame', round: 0.35 },
      { shape: 'box', x: 0.357, z: 0.455, y: 0.16, w: 0.385, d: 0.32, h: 0.085, color: 'cushion', round: 0.6 },
      { shape: 'box', x: 0.750, z: 0.455, y: 0.16, w: 0.385, d: 0.32, h: 0.085, color: 'cushion', round: 0.6 },
      { shape: 'box', x: 1.143, z: 0.455, y: 0.16, w: 0.385, d: 0.32, h: 0.085, color: 'cushion', round: 0.6 },
      { shape: 'box', x: 0.357, z: 0.242, y: 0.16, w: 0.385, d: 0.104, h: 0.30, color: 'cushion', round: 0.6 },
      { shape: 'box', x: 0.750, z: 0.242, y: 0.16, w: 0.385, d: 0.104, h: 0.30, color: 'cushion', round: 0.6 },
      { shape: 'box', x: 1.143, z: 0.242, y: 0.16, w: 0.385, d: 0.104, h: 0.30, color: 'cushion', round: 0.6 },
      { shape: 'cushion', stand: true, lean: 13, drawn: true, x: 0.30, z: 0.33, y: 0.23, w: 0.24, d: 0.1, h: 0.22, color: 'pillow' } ] },

  { name: '木頭書櫃', w: 0.8, d: 0.3, h: 0.92, place: 'back',
    colors: { wood: '#c98e58', back: '#e8d2b4', b1: '#d9776a', b2: '#7aa3c9', b3: '#e6c15c', b4: '#8fbf8a', b5: '#b48ec9' },
    parts: [
      { shape: 'box', x: 0.40, z: 0.015, y: 0.02, w: 0.76, d: 0.02, h: 0.88, color: 'back', round: 0.1 },
      { shape: 'box', x: 0.02, z: 0.15, y: 0, w: 0.04, d: 0.30, h: 0.92, color: 'wood', round: 0.3 },
      { shape: 'box', x: 0.78, z: 0.15, y: 0, w: 0.04, d: 0.30, h: 0.92, color: 'wood', round: 0.3 },
      { shape: 'box', x: 0.40, z: 0.15, y: 0, w: 0.76, d: 0.30, h: 0.05, color: 'wood', round: 0.3 },
      { shape: 'box', x: 0.40, z: 0.15, y: 0.30, w: 0.72, d: 0.28, h: 0.03, color: 'wood', round: 0.3 },
      { shape: 'box', x: 0.40, z: 0.15, y: 0.59, w: 0.72, d: 0.28, h: 0.03, color: 'wood', round: 0.3 },
      { shape: 'box', x: 0.40, z: 0.15, y: 0.88, w: 0.80, d: 0.30, h: 0.04, color: 'wood', round: 0.3 },
      { shape: 'box', x: 0.09, z: 0.14, y: 0.05, w: 0.05, d: 0.20, h: 0.21, color: 'b1', round: 0.2 },
      { shape: 'box', x: 0.145, z: 0.14, y: 0.05, w: 0.045, d: 0.20, h: 0.18, color: 'b2', round: 0.2 },
      { shape: 'box', x: 0.195, z: 0.14, y: 0.05, w: 0.04, d: 0.20, h: 0.22, color: 'b3', round: 0.2 },
      { shape: 'box', x: 0.60, z: 0.14, y: 0.05, w: 0.24, d: 0.18, h: 0.06, color: 'b4', round: 0.2 },
      { shape: 'box', x: 0.60, z: 0.14, y: 0.11, w: 0.22, d: 0.17, h: 0.05, color: 'b5', round: 0.2 },
      { shape: 'box', x: 0.50, z: 0.14, y: 0.33, w: 0.05, d: 0.20, h: 0.22, color: 'b4', round: 0.2 },
      { shape: 'box', x: 0.555, z: 0.14, y: 0.33, w: 0.045, d: 0.20, h: 0.19, color: 'b5', round: 0.2 },
      { shape: 'box', x: 0.605, z: 0.14, y: 0.33, w: 0.045, d: 0.20, h: 0.23, color: 'b1', round: 0.2 },
      { shape: 'box', x: 0.66, z: 0.14, y: 0.33, w: 0.05, d: 0.20, h: 0.2, color: 'b2', round: 0.2 },
      { shape: 'ball', x: 0.20, z: 0.15, y: 0.33, w: 0.14, d: 0.14, h: 0.13, color: 'b3' },
      { shape: 'box', x: 0.13, z: 0.14, y: 0.62, w: 0.045, d: 0.2, h: 0.2, color: 'b2', round: 0.2 },
      { shape: 'box', x: 0.18, z: 0.14, y: 0.62, w: 0.05, d: 0.2, h: 0.23, color: 'b3', round: 0.2 },
      { shape: 'lathe', x: 0.58, z: 0.15, y: 0.62, color: '#7aa3c9', open: true, profile: [[0, 0], [0.045, 0], [0.065, 0.05], [0.05, 0.11], [0.028, 0.15], [0.034, 0.19]] },
      { shape: 'ball', x: 0.555, z: 0.15, y: 0.78, w: 0.05, d: 0.05, h: 0.06, color: '#e9a6b3' }, { shape: 'ball', x: 0.605, z: 0.15, y: 0.79, w: 0.05, d: 0.05, h: 0.06, color: '#f5e7a8' } ] },

  { name: '貓咪落地燈', w: 0.32, d: 0.32, h: 1.02, place: 'back', along: 0.1,
    colors: { base: '#c98e58', head: '#fbf3e2', ear: '#f2c7b8', eye: '#4a3a30' },
    parts: [
      { shape: 'cyl', x: 0.16, z: 0.16, y: 0, w: 0.26, d: 0.26, h: 0.04, color: 'base', round: 0.35 },
      { shape: 'cyl', x: 0.16, z: 0.16, y: 0.03, w: 0.03, d: 0.03, h: 0.72, color: 'base' },
      { shape: 'ball', x: 0.16, z: 0.17, y: 0.72, w: 0.32, d: 0.28, h: 0.25, color: 'head' },
      { shape: 'cyl', x: 0.085, z: 0.13, y: 0.85, w: 0.11, d: 0.05, h: 0.12, color: 'head', top: 0.08, round: 0.25, tiltV: -20 },
      { shape: 'cyl', x: 0.235, z: 0.13, y: 0.85, w: 0.11, d: 0.05, h: 0.12, color: 'head', top: 0.08, round: 0.25, tiltV: 20 },
      { shape: 'ball', x: 0.115, z: 0.305, y: 0.83, w: 0.03, d: 0.02, h: 0.035, color: 'eye' },
      { shape: 'ball', x: 0.205, z: 0.305, y: 0.83, w: 0.03, d: 0.02, h: 0.035, color: 'eye' },
      { shape: 'ball', x: 0.16, z: 0.31, y: 0.805, w: 0.025, d: 0.015, h: 0.018, color: 'ear' } ] },

  { name: '復古捲扶手沙發', w: 1.4, d: 0.66, h: 0.56, place: 'leftWall',
    colors: { body: '#8e3b46', leg: '#5a3a28' },
    parts: [
      { shape: 'cyl', x: 0.1, z: 0.1, y: 0, w: 0.045, d: 0.045, h: 0.1, color: 'leg', top: 1.6, round: 0.2 },
      { shape: 'cyl', x: 1.3, z: 0.1, y: 0, w: 0.045, d: 0.045, h: 0.1, color: 'leg', top: 1.6, round: 0.2 },
      { shape: 'cyl', x: 0.1, z: 0.58, y: 0, w: 0.045, d: 0.045, h: 0.1, color: 'leg', top: 1.6, round: 0.2 },
      { shape: 'cyl', x: 1.3, z: 0.58, y: 0, w: 0.045, d: 0.045, h: 0.1, color: 'leg', top: 1.6, round: 0.2 },
      { shape: 'box', x: 0.7, z: 0.44, y: 0.09, w: 1.0, d: 0.4, h: 0.12, color: 'body', round: 0.3 },
      { shape: 'box', x: 0.7, z: 0.12, y: 0.09, w: 1.4, d: 0.2, h: 0.43, color: 'body', round: 0.3, tiltU: -6, seams: 5 },
      { shape: 'box', x: 0.1, z: 0.44, y: 0.09, w: 0.2, d: 0.4, h: 0.16, color: 'body', round: 0.3 },
      { shape: 'box', x: 1.3, z: 0.44, y: 0.09, w: 0.2, d: 0.4, h: 0.16, color: 'body', round: 0.3 },
      { shape: 'cyl', axis: 'v', x: 0.08, z: 0.445, y: 0.24, w: 0.24, d: 0.45, h: 0.2, color: 'body', round: 0.6 },
      { shape: 'cyl', axis: 'v', x: 1.32, z: 0.445, y: 0.24, w: 0.24, d: 0.45, h: 0.2, color: 'body', round: 0.6 },
      { shape: 'box', x: 0.7, z: 0.44, y: 0.21, w: 1.0, d: 0.4, h: 0.09, color: 'body', round: 0.7, quilt: { n: 5, m: 2 } } ] },

  { name: '懶骨頭', w: 0.8, d: 0.78, h: 0.56, place: 'rightWall',
    colors: { bag: '#e0a943', pillow: '#e9a6b3' },
    parts: [
      { shape: 'ball', x: 0.4, z: 0.42, y: 0, w: 0.8, d: 0.74, h: 0.36, color: 'bag' },
      { shape: 'ball', x: 0.4, z: 0.24, y: 0.1, w: 0.68, d: 0.34, h: 0.44, color: 'bag', tiltU: -18 },
      { shape: 'ball', x: 0.52, z: 0.5, y: 0.28, w: 0.2, d: 0.1, h: 0.18, color: 'pillow', tiltU: -25, rotY: 15 } ] },

  { name: '弧形沙發', w: 1.9, d: 0.9, h: 0.52, place: 'back',
    colors: { body: '#efe4d2', seat: '#f7efe3', base: '#b89a7a', p1: '#e9a6b3', p2: '#9ec5b8' },
    parts: [
      { shape: 'extrude', x: 0.95, w: 1.9, bend: 70, sharp: true, color: 'base', profile: [[0.06, 0], [0.66, 0], [0.66, 0.06], [0.06, 0.06]] },
      { shape: 'extrude', x: 0.95, w: 1.9, bend: 70, color: 'body', profile: [[0.02, 0.06], [0.7, 0.06], [0.7, 0.2], [0.02, 0.2]] },
      { shape: 'extrude', x: 0.95, w: 1.9, bend: 70, color: 'body', profile: [[0.02, 0.2], [0.22, 0.2], [0.16, 0.5], [0.02, 0.52]] },
      { shape: 'extrude', x: 0.95, w: 1.76, bend: 70, color: 'seat', profile: [[0.23, 0.2], [0.69, 0.2], [0.7, 0.27], [0.24, 0.28]] },
      { shape: 'cushion', stand: true, lean: 13, drawn: true, x: 0.515, z: 0.38, y: 0.26, w: 0.24, d: 0.1, h: 0.22, color: 'p1' },
      { shape: 'cushion', stand: true, lean: 13, drawn: true, x: 1.385, z: 0.38, y: 0.26, w: 0.24, d: 0.1, h: 0.22, color: 'p2' } ] }
,
  // 有門有抽屜的櫃子：櫃身用板子拼成空心（背板、左右側板、底板、層板、頂板），門開了才看得到裡面；門板和把手寫同一個 door 名字
  { name: '雙門木頭小櫥櫃', w: 0.6, d: 0.3, h: 0.56, place: 'back',
    colors: { wood: '#c98e58', door: '#e2bf8f', inner: '#efe1c8', knob: '#8a5a33', jar: '#7aa3c9', mug: '#d9776a', box: '#8fbf8a' },
    doors: { L: { hinge: 'left' }, R: { hinge: 'right' }, drawer: { slide: 0.18 } },
    parts: [
      { shape: 'box', x: 0.30, z: 0.015, y: 0.02, w: 0.56, d: 0.02, h: 0.5, color: 'inner', round: 0.1 },
      { shape: 'box', x: 0.02, z: 0.15, y: 0, w: 0.04, d: 0.30, h: 0.54, color: 'wood', round: 0.3 },
      { shape: 'box', x: 0.58, z: 0.15, y: 0, w: 0.04, d: 0.30, h: 0.54, color: 'wood', round: 0.3 },
      { shape: 'box', x: 0.30, z: 0.15, y: 0, w: 0.56, d: 0.30, h: 0.05, color: 'wood', round: 0.3 },
      { shape: 'box', x: 0.30, z: 0.14, y: 0.21, w: 0.52, d: 0.26, h: 0.025, color: 'wood', round: 0.3 },
      { shape: 'box', x: 0.30, z: 0.15, y: 0.40, w: 0.52, d: 0.28, h: 0.03, color: 'wood', round: 0.3 },
      { shape: 'box', x: 0.30, z: 0.15, y: 0.52, w: 0.62, d: 0.32, h: 0.04, color: 'wood', round: 0.3 },
      { shape: 'lathe', x: 0.14, z: 0.13, y: 0.05, color: 'jar', profile: [[0, 0], [0.045, 0], [0.05, 0.08], [0.035, 0.12], [0.038, 0.14]] },
      { shape: 'box', x: 0.40, z: 0.13, y: 0.05, w: 0.16, d: 0.14, h: 0.08, color: 'box', round: 0.3 },
      { shape: 'cyl', x: 0.40, z: 0.13, y: 0.235, w: 0.07, d: 0.07, h: 0.07, color: 'mug', round: 0.3 },
      { shape: 'box', x: 0.30, z: 0.17, y: 0.435, w: 0.50, d: 0.22, h: 0.07, color: 'inner', round: 0.2, door: 'drawer' },
      { shape: 'box', x: 0.30, z: 0.29, y: 0.43, w: 0.52, d: 0.02, h: 0.085, color: 'door', round: 0.3, door: 'drawer' },
      { shape: 'ball', x: 0.30, z: 0.305, y: 0.46, w: 0.05, d: 0.02, h: 0.025, color: 'knob', door: 'drawer', handle: true },
      { shape: 'box', x: 0.165, z: 0.29, y: 0.05, w: 0.265, d: 0.02, h: 0.345, color: 'door', round: 0.3, door: 'L' },
      { shape: 'ball', x: 0.265, z: 0.305, y: 0.2, w: 0.025, d: 0.02, h: 0.05, color: 'knob', door: 'L', handle: true },
      { shape: 'box', x: 0.435, z: 0.29, y: 0.05, w: 0.265, d: 0.02, h: 0.345, color: 'door', round: 0.3, door: 'R' },
      { shape: 'ball', x: 0.335, z: 0.305, y: 0.2, w: 0.025, d: 0.02, h: 0.05, color: 'knob', door: 'R', handle: true } ] }
];
