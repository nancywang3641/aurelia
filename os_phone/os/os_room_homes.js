// ----------------------------------------------------------------
// [檔案] os_room_homes.js（整間擺好的房間：辦公室第 1～3 級、練習室、宿舍）
// 四段照順序：牆皮＋光（OFFICE_WALLS）→ 辦公室（OFFICE_LV 1～3）→ 練習室（OFFICE_LV.rehearsal）→ 宿舍（DORM_HOME）。
// 後面的段借前面的件和牆皮，所以順序不能換。依賴 os_room_svg.js、os_room_kit*.js、os_room_blocks.js（要先載）。
// ----------------------------------------------------------------
// ----------------------------------------------------------------
// [檔案段] 辦公室的牆皮＋光（os_room_homes.js）
// 牆的形狀照舊用 os_room_svg.makeRoom；這裡只在牆面上「貼」東西（同 os_room_kit.js 的 dressBathroom 的插法：
//   插在地板那組 <g clip-path="url(#clipFloor…"> 前面，每面牆用自己的形狀裁）。
//   dress(room, look)  → 回一份新 room（svg 換掉）：上半牆漆、下半腰牆＋收邊＋踢腳、掉漆、水漬、裂縫
//   light(room, look)  → 一段 SVG，compose 完蓋在最上面：燈光暈、暖色、四角壓暗（pointer-events none）
// 掉漆、水漬目前是程式生的不規則圈；之後換成平面小圖（正面畫、不帶透視）也走同一個 wallQuad 貼上去。
// look：{ paint, paintSide, wain, wainSide, trim, base, wainH, windows:[{u0,u1,y0,y1,sky}], peel:[{u,y,rw,rh,seed}], stains:[{u,y0,y1,w}], cracks:[[[u,y],…]], glows:[{at:[x,y,z], r, color, op}], warm, vignette }
//   u＝後牆從左角量幾公尺、y＝離地高度（公尺）。
// ----------------------------------------------------------------
(function () {
  'use strict';
  var UID = 0;
  // look.finish 的牆面小圖（tex/plaster、wood、fabric）放在素材庫，鎖 commit 走 GitHub raw（同下面舊痕 TEX_BASE：素材庫超過 jsDelivr 上限會隨機 403）
  var HERE = 'https://raw.githubusercontent.com/nancywang3641/sound-files/10aa4b10814ff4e0a2c70b05a0afd3ec4ab7592f/room_kit_v1/';
  function f(n) { return Math.round(n * 10) / 10; }
  function polyD(pts) { return 'M' + pts.map(function (p) { return f(p[0]) + ' ' + f(p[1]); }).join('L') + 'Z'; }
  function smoothD(pts) {   // 閉合的圓滑曲線（中點二次貝茲）
    var n = pts.length, d = '';
    for (var i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      d += (i === 0 ? 'M' + f(m[0]) + ' ' + f(m[1]) : '') ;
      var c = b, m2 = [(b[0] + pts[(i + 2) % n][0]) / 2, (b[1] + pts[(i + 2) % n][1]) / 2];
      d += 'Q' + f(c[0]) + ' ' + f(c[1]) + ' ' + f(m2[0]) + ' ' + f(m2[1]);
    }
    return d + 'Z';
  }
  function rnd(seed) { var s = seed * 9301 + 49297; return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
  // 不規則圈：橢圓一圈 n 點、半徑亂跳（掉漆的邊）
  function blob(cu, cy, rw, rh, seed, n, jit) {
    var r = rnd(seed), out = [];
    n = n || 11; jit = jit == null ? 0.35 : jit;
    for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2, k = 1 - jit / 2 + r() * jit; out.push([cu + Math.cos(a) * rw * k, cy + Math.sin(a) * rh * k]); }
    return out;
  }

  var DEFAULT = {
    paint: '#e3cba6', paintSide: '#d4b993', wain: '#8b4a4e', wainSide: '#7a3f44', trim: '#c9a07c', base: '#5a3034', wainH: 0.2,
    plaster: '#ecd9b7', plasterEdge: '#c2a27c', under: '#b49c7e', rim: null, stain: '#8a6a45', crack: '#8f7154',
    peel: [], stains: [], cracks: [], glows: [], warm: 0, vignette: 0
  };

  function walls(room) {
    var D = room.dims, FRONTH = 0.20, S = room.project;
    return [
      { key: 'back', poly: [S(D.iL, 0, D.iB), S(D.iR, 0, D.iB), S(D.iR, D.wallH, D.iB), S(D.iL, D.wallH, D.iB)], at: function (u, y) { return S(D.iL + u, y, D.iB); }, len: D.iR - D.iL },
      { key: 'left', poly: [S(D.iL, 0, D.iF), S(D.iL, 0, D.iB), S(D.iL, D.wallH, D.iB), S(D.iL, FRONTH, D.iF)], at: function (u, y) { return S(D.iL, y, D.iB - u); }, len: D.iB - D.iF },
      { key: 'right', poly: [S(D.iR, 0, D.iF), S(D.iR, 0, D.iB), S(D.iR, D.wallH, D.iB), S(D.iR, FRONTH, D.iF)], at: function (u, y) { return S(D.iR, y, D.iB - u); }, len: D.iB - D.iF }
    ];
  }

  function dress(room, look) {
    var L = Object.assign({}, DEFAULT, look || {}), id = 'ow' + (++UID), pxm = room.personH / 1.7, out = '';
    var F = L.finish ? Object.assign({}, FINISH, L.finish) : null;
    var lw = Math.max(0.8, pxm * 0.006);
    walls(room).forEach(function (w) {
      var side = w.key !== 'back', cid = id + w.key;
      out += '<clipPath id="' + cid + '"><path d="' + polyD(w.poly) + '"/></clipPath><g clip-path="url(#' + cid + ')">';
      // 上半牆漆（整面先塗，腰牆再蓋下面）；上面稍微暗一點
      var gid = cid + 'g', top = w.at(0, room.dims.wallH), bot = w.at(0, 0);
      out += '<linearGradient id="' + gid + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + f(top[1]) + '" x2="0" y2="' + f(bot[1]) + '"><stop offset="0" stop-color="' + shade(side ? L.paintSide : L.paint, -0.08) + '"/><stop offset="1" stop-color="' + (side ? L.paintSide : L.paint) + '"/></linearGradient>';
      out += '<path d="' + polyD(w.poly) + '" fill="url(#' + gid + ')"/>';
      // look.panels＝整面牆直條護牆板的間距（公尺）；沒帶就不畫
      if (F) out += '<path d="' + polyD(w.poly) + '" fill="url(#' + id + 'tx)" opacity="' + F.texOp + '"/>';
      // look.panels＝整面牆直條護牆板的間距（公尺）；沒帶就不畫
      if (L.panels) for (var ps = L.panels; ps < w.len - 0.02; ps += L.panels) { var pa = w.at(ps, L.wainH), pb = w.at(ps, room.dims.wallH); out += '<line x1="' + f(pa[0]) + '" y1="' + f(pa[1]) + '" x2="' + f(pb[0]) + '" y2="' + f(pb[1]) + '" stroke="' + shade(side ? L.paintSide : L.paint, -0.3) + '" stroke-width="' + f(lw * 1.2) + '" opacity="0.5"/><line x1="' + f(pa[0] + lw * 1.2) + '" y1="' + f(pa[1]) + '" x2="' + f(pb[0] + lw * 1.2) + '" y2="' + f(pb[1]) + '" stroke="' + shade(side ? L.paintSide : L.paint, 0.12) + '" stroke-width="' + f(lw * 0.8) + '" opacity="0.35"/>'; }
      // 腰牆＋收邊條＋踢腳
      var H = L.wainH, q = function (y0, y1) { return [w.at(0, y0), w.at(w.len, y0), w.at(w.len, y1), w.at(0, y1)]; };
      out += '<path d="' + polyD(q(0, H)) + '" fill="' + (side ? L.wainSide : L.wain) + '"/>';
      // 腰牆直條板縫
      for (var s = 0.16; s < w.len - 0.02; s += 0.16) { var a = w.at(s, 0.03), b = w.at(s, H - 0.02); out += '<line x1="' + f(a[0]) + '" y1="' + f(a[1]) + '" x2="' + f(b[0]) + '" y2="' + f(b[1]) + '" stroke="' + shade(L.wain, -0.25) + '" stroke-width="' + f(lw) + '" opacity="0.45"/>'; }
      out += '<path d="' + polyD(q(H - 0.004, H + 0.022)) + '" fill="' + L.trim + '"/>';
      out += '<path d="' + polyD(q(0, 0.03)) + '" fill="' + L.base + '"/>';
      if (!side) out += decor(w, L, id, lw);
      if (L.slats) out += slats(w, L, lw);
      // 遮罩：後牆當一個 frame（u 從左角、v 離牆、y 高），跟家具的貼花同一套
      // 窗：wn.wall 沒寫＝後牆；'left'／'right'＝側牆（u 從後端量）
      if (L.windows) L.windows.forEach(function (wn, i) { if ((wn.wall || 'back') === w.key) out += windowPane(w, wn, cid + 'w' + i, lw); });
      // look.cones＝嵌燈往下打在後牆的光束（u 中心、y0 燈的高度→y1 淡掉、w0 上寬→w1 下寬）；screen 疊，深色牆才不會變灰
      if (!side && L.cones) L.cones.forEach(function (c, i) {
        var kid = cid + 'k' + i, t0 = w.at(c.u, c.y0), t1 = w.at(c.u, c.y1);
        out += '<linearGradient id="' + kid + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + f(t0[1]) + '" x2="0" y2="' + f(t1[1]) + '"><stop offset="0" stop-color="' + c.color + '" stop-opacity="' + c.op + '"/><stop offset="0.35" stop-color="' + c.color + '" stop-opacity="' + (c.op * 0.55) + '"/><stop offset="1" stop-color="' + c.color + '" stop-opacity="0"/></linearGradient>';
        out += '<path d="' + polyD([w.at(c.u - c.w0 / 2, c.y0), w.at(c.u + c.w0 / 2, c.y0), w.at(c.u + c.w1 / 2, c.y1), w.at(c.u - c.w1 / 2, c.y1)]) + '" fill="url(#' + kid + ')" style="mix-blend-mode:screen"/>';
      });
      if (!side && L.tex && L.tex.length) { var D0 = room.dims, WF = { at: function (u, v, y) { return [D0.iL + u, y, D0.iB - v]; } }; out += decals(room, WF, L.tex.map(function (t) { return Object.assign({ type: 'tex', plane: 'v', at: 0 }, t); })); }
      if (F)
      out += wallShade(w, F, cid, room.dims.wallH);
      out += '</g>';
    });
    var svg = room.svg, iW = svg.indexOf('<g clip-path="url(#clipFloor');
    // 牆頂那圈和前面矮牆換色（look.rim＝[頂亮, 頂暗, 前面亮, 前面暗]）：只換 makeRoom 那兩組漸層的四個色
    if (L.rim) [['#faf7f0', L.rim[0]], ['#ece5d8', L.rim[1]], ['#eae2d3', L.rim[2]], ['#ddd3c1', L.rim[3]]].forEach(function (c) { svg = svg.split('stop-color="' + c[0] + '"').join('stop-color="' + c[1] + '"'); });
    if (L.floorCol) [['#c88f52', '#6f4a2f', 0], ['#d9a869', '#875f3f', 1], ['#a9743c', '#4a3020', 2]].forEach(function (c) { [c[0], c[1]].forEach(function (k) { svg = svg.split('"' + k + '"').join('"' + L.floorCol[c[2]] + '"'); }); });
    if (iW < 0) return room;   // 房間 SVG 長得不一樣了：不改
    if (F) {
      var fin = finishRoom(room, svg, F, id, lw);
      out = fin.defs + out + fin.rims;
      var iE = svg.indexOf('</g>', iW);   // 地板那組（clipFloor）的結尾：牆腳在地板上的暗影插這裡，才會被地板形狀裁
      svg = svg.slice(0, iE) + fin.floor + svg.slice(iE).replace(/<\/svg>\s*$/, fin.lip + '</svg>');   // 前面矮牆那幾片在最後一段，蓋在它們後面
      var iFl = F.floor ? svg.indexOf('fill="url(#gFloor', iW) : -1;
      if (iFl > 0) { iFl = svg.indexOf('/>', iFl) + 2; svg = svg.slice(0, iFl) + (F.floor.pattern ? floorTiles : floorBoards)(room, svg, F, id, lw) + svg.slice(iFl); }
    }   // 房間 SVG 長得不一樣了：不改
    return Object.assign({}, room, { svg: svg.slice(0, iW) + out + svg.slice(iW) });
  }

  // ── look.finish：牆面質感（同一張無縫小圖當細紋、牆角牆腳軟暗影、牆頂亮邊）。全部是靜態 SVG，畫進房間底圖一次，沒有濾鏡。
  //   有帶才畫，沒帶的房間畫出來跟以前逐字一樣。
  var FINISH = { tile: null, tileSize: 200, texOp: 0.22, rimTexOp: 0.2, lipTexOp: 0.24, shadow: '#3d1830', hi: '#ffe6ea',
    corner: 0.22, cornerOp: 0.42, baseH: 0.16, baseOp: 0.38, sideFall: 0.14, floorW: 0.24, floorOp: 0.3, edgeOp: 0.7, outerOp: 0.35, lipBotOp: 0.32 };

  // 後牆的舊痕：水漬（從牆頂往下淡掉）→ 掉漆（外圈新灰泥、裡面露底）→ 裂縫
  function tilePat(pid, url, S, tf) {   // 一張無縫小圖鋪滿（userSpace；tf＝壓扁之類的 patternTransform）
    return '<pattern id="' + pid + '" patternUnits="userSpaceOnUse" width="' + S + '" height="' + S + '"' + (tf ? ' patternTransform="' + tf + '"' : '') + '><image href="' + url + '" width="' + S + '" height="' + S + '" preserveAspectRatio="none"/></pattern>';
  }
  // 地板（look.finish.floor）：makeRoom 的板縫是整排橫線；這裡把每排切成一片片長短不一、錯開的木板，
  //   每片深淺、偏色差一點，接縫一條短線，最上面鋪一層壓扁的木紋小圖。全部在地板那組 clip 裡。
  // 地板換花樣（look.finish.floor.pattern）：不畫木板，先拿地板那塊整片塗底色（蓋掉 makeRoom 的地板漸層），再照地板座標鋪：
  //   'tile' 方磚（size 邊長、每塊深淺差一點、grout 磚縫）／'checker' 黑白棋盤格（alt 另一色）／
  //   'chevron' 人字拼木地板（一欄 col 寬、左右兩半斜著接在中線、plank 板寬）／'terrazzo' 水磨石（底色上灑碎石 chips，density 每平方公尺幾顆）。
  //   全部在地板那組 clip 裡，超出地板的部分會被裁掉；房間用 floor:'carpet'（makeRoom 不畫板縫）才不會有線疊在上面。
  function floorTiles(room, svg, F, id, lw) {
    var D = room.dims, P = room.project, W = F.floor, r = rnd(W.seed || 5), o = '', pat = W.pattern;
    var poly = function (pts) { return polyD(pts.map(function (q) { return P(q[0], 0, q[1]); })); };
    var line = function (a, b) { var p = P(a[0], 0, a[1]), q = P(b[0], 0, b[1]); return '<line x1="' + f(p[0]) + '" y1="' + f(p[1]) + '" x2="' + f(q[0]) + '" y2="' + f(q[1]) + '"/>'; };
    var m = /<path d="([^"]+)" fill="url\(#gFloor[\w-]*\)"\/>/.exec(svg);
    if (m) o += '<path d="' + m[1] + '" fill="' + (W.base || '#ece8e0') + '"/>';
    var x0 = D.iL, x1 = D.iR, z0 = D.iF, z1 = D.iB;
    if (pat === 'tile' || pat === 'checker') {
      var s = W.size || 0.4, nx = Math.ceil((x1 - x0) / s), nz = Math.ceil((z1 - z0) / s), alt = '', tone = '', grout = '';
      for (var i = 0; i < nx; i++) for (var j = 0; j < nz; j++) {
        var a = x0 + i * s, b = Math.min(a + s, x1), c = z0 + j * s, d = Math.min(c + s, z1), q = poly([[a, c], [b, c], [b, d], [a, d]]);
        if (pat === 'checker' && (i + j) % 2) alt += '<path d="' + q + '"/>';
        var op = r() * (W.tone || 0.05);
        if (op > 0.004) tone += '<path d="' + q + '" fill="' + (r() < 0.5 ? F.shadow : (W.light || '#ffffff')) + '" opacity="' + f(op * 1000) / 1000 + '"/>';
      }
      for (i = 1; i < nx; i++) grout += line([x0 + i * s, z0], [x0 + i * s, z1]);
      for (j = 1; j < nz; j++) grout += line([x0, z0 + j * s], [x1, z0 + j * s]);
      o += (alt ? '<g fill="' + (W.alt || '#2c2c31') + '">' + alt + '</g>' : '') + tone;
      o += '<g stroke="' + (W.grout || '#c9c2b6') + '" stroke-width="' + f(lw * (W.groutW || 0.8)) + '" opacity="' + (W.groutOp || 0.85) + '">' + grout + '</g>';
    } else if (pat === 'chevron') {
      var cw = W.col || 0.6, pw = W.plank || 0.13, h = cw / 2, planks = '', seams = '', cols = [W.light || '#e8c08a', W.mid || '#c99561', W.dark || '#a8743f'];
      for (var x = x0 - r() * cw; x < x1; x += cw) {
        var xc = x + h, xr = x + cw;
        for (var z = z0 - h - r() * pw; z < z1 + pw; z += pw) {
          var L = [[x, z], [xc, z + h], [xc, z + h + pw], [x, z + pw]], R = [[xc, z + h], [xr, z], [xr, z + pw], [xc, z + h + pw]];
          [L, R].forEach(function (pp) { var v = r(), k = v < 0.42 ? 1 : v < 0.75 ? 0 : 2; planks += '<path d="' + poly(pp) + '" fill="' + cols[k] + '"/>'; seams += '<path d="' + poly(pp) + '"/>'; });
        }
      }
      o += planks + '<g fill="none" stroke="' + (W.seam || '#7a5230') + '" stroke-width="' + f(lw * 0.7) + '" opacity="' + (W.seamOp || 0.5) + '" stroke-linejoin="round">' + seams + '</g>';
    } else if (pat === 'terrazzo') {
      var n = Math.round((x1 - x0) * (z1 - z0) * (W.density || 36)), chips = {}, CH = W.chips || ['#b8a796', '#7f8f8b', '#d9a690', '#8d8279', '#f7f3ec', '#5f6a70'];
      for (var k = 0; k < n; k++) {
        var cx = x0 + r() * (x1 - x0), cz = z0 + r() * (z1 - z0), rr = 0.012 + r() * r() * 0.04, col = CH[Math.floor(r() * CH.length)], pts = [];
        for (var t = 0; t < 5; t++) { var ang = (t / 5 + r() * 0.12) * Math.PI * 2, rad = rr * (0.6 + r() * 0.5); pts.push([cx + Math.cos(ang) * rad, cz + Math.sin(ang) * rad]); }
        chips[col] = (chips[col] || '') + '<path d="' + poly(pts) + '"/>';
      }
      Object.keys(chips).forEach(function (col) { o += '<g fill="' + col + '">' + chips[col] + '</g>'; });
    }
    return o;
  }
  function floorBoards(room, svg, F, id, lw) {
    var D = room.dims, P = room.project, W = F.floor, r = rnd(W.seed || 3), NP = Math.max(4, Math.round(D.d * 3)), o = '', seams = '';
    var cols = [F.shadow, W.light || '#fff1d6', W.warm || '#a4471c'];
    for (var i = 0; i < NP; i++) {
      var z0 = D.iF + (D.iB - D.iF) * i / NP, z1 = D.iF + (D.iB - D.iF) * (i + 1) / NP, x = D.iL - r() * 1.3;
      while (x < D.iR) {
        var len = (W.min || 0.9) + r() * (W.span || 0.9), a = Math.max(x, D.iL), b = Math.min(x + len, D.iR), v = r(), k = v < 0.45 ? 0 : v < 0.8 ? 1 : 2;
        var op = (k === 2 ? 0.05 : 0.04) + r() * (W.tone || 0.07);
        o += '<path d="' + polyD([P(a, 0, z0), P(b, 0, z0), P(b, 0, z1), P(a, 0, z1)]) + '" fill="' + cols[k] + '" opacity="' + f(op * 100) / 100 + '"/>';
        if (x + len < D.iR - 0.02) { var s0 = P(x + len, 0, z0), s1 = P(x + len, 0, z1); seams += '<line x1="' + f(s0[0]) + '" y1="' + f(s0[1]) + '" x2="' + f(s1[0]) + '" y2="' + f(s1[1]) + '" stroke="' + F.shadow + '" stroke-width="' + f(lw * 1.1) + '" opacity="' + (W.seamOp || 0.3) + '"/>'; }
        x += len;
      }
    }
    var m = /<path d="([^"]+)" fill="url\(#gFloor[\w-]*\)"\/>/.exec(svg);
    return o + seams + (m ? '<path d="' + m[1] + '" fill="url(#' + id + 'wd)" opacity="' + (W.grain || 0.35) + '"/>' : '');
  }
  // 家具在地板上的影子（look.finish.cast）：接觸陰影（碰地的零件，窄、深、兩層疊出一點軟邊）＋投影（硬邊、半透明，
  //   光從鏡子那排燈往前打：零件每個角往前推 高度×k 落到地上，整塊取外圍）。全部同一個 <g> 的 opacity，疊到的地方不會變更黑。
  //   items＝BF.build 回來、帶 spec 的那些（用 ob.frame）；掛牆、平鋪、放在別件上、noShadow 的跳過。
  function castShadows(room, items, F) {
    var C = Object.assign({ k: 0.55, op: 0.24, soft: 0.028, softOp: 0.2, inner: 0.008, innerOp: 0.34 }, F.cast === true ? {} : F.cast);
    var hull = window.ROOM_FURNITURE._kit.hull, cast = '', c1 = '', c2 = '';
    items.forEach(function (ob) {
      var sp = ob.spec; if (!sp || !ob.frame || sp.wall || sp.flat || sp.on || sp.noShadow) return;
      (sp.parts || []).forEach(function (o) {
        var c = (o.rotY || 0) * Math.PI / 180, cc = Math.cos(c), sc = Math.sin(c), X = o.x || 0, Z = o.z || 0, y0 = o.y || 0, y1 = y0 + (o.h || 0);
        var cor = function (e) { return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (q) { var u = q[0] * ((o.w || 0) / 2 + e), v = q[1] * ((o.d || 0) / 2 + e); return ob.frame.at(X + u * cc - v * sc, Z + u * sc + v * cc, 0); }); };
        var drop = function (w, y) { return room.project(w[0], 0, w[2] - y * C.k); }, pts = [];
        cor(0).forEach(function (w) { pts.push(drop(w, y0), drop(w, y1)); });
        cast += '<path d="' + polyD(hull(pts)) + '"/>';
        if (y0 < 0.03) {
          c1 += '<path d="' + polyD(cor(C.soft).map(function (w) { return room.project(w[0], 0, w[2]); })) + '"/>';
          c2 += '<path d="' + polyD(cor(C.inner).map(function (w) { return room.project(w[0], 0, w[2]); })) + '"/>';
        }
      });
    });
    return '<g fill="' + F.shadow + '" opacity="' + C.op + '">' + cast + '</g><g fill="' + F.shadow + '" opacity="' + C.softOp + '">' + c1 + '</g><g fill="' + F.shadow + '" opacity="' + C.innerOp + '">' + c2 + '</g>';
  }
  // 一段 SVG 插進房間底圖的地板那組（clipFloor）最後面：被地板形狀裁、畫在所有家具和人底下
  function toFloor(room, frag) {
    var svg = room.svg, i0 = svg.indexOf('<g clip-path="url(#clipFloor'), i1 = i0 < 0 ? -1 : svg.indexOf('</g>', i0);
    if (i1 < 0 || !frag) return room;
    return Object.assign({}, room, { svg: svg.slice(0, i1) + frag + svg.slice(i1) });
  }
  function gradU(gid, a, b, stops) {   // userSpace 線性漸層：a→b，stops＝[[位置, 顏色, 不透明]]
    return '<linearGradient id="' + gid + '" gradientUnits="userSpaceOnUse" x1="' + f(a[0]) + '" y1="' + f(a[1]) + '" x2="' + f(b[0]) + '" y2="' + f(b[1]) + '">' +
      stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '" stop-opacity="' + s[2] + '"/>'; }).join('') + '</linearGradient>';
  }
  // 斜的邊（側牆牆腳、側牆在地板上那條線）要讓漸層的等高線跟那條邊平行：漸層從 pt 投到 A→B 線上的垂足走到 pt。
  //   pt 取窄的那頭（離鏡頭遠），寬的那頭只是淡得早一點，不會在半路斷成一條硬邊。
  function perp(A, B, pt) {
    var ux = B[0] - A[0], uy = B[1] - A[1], n = Math.hypot(ux, uy) || 1; ux /= n; uy /= n;
    var t = (pt[0] - A[0]) * ux + (pt[1] - A[1]) * uy;
    return [[A[0] + ux * t, A[1] + uy * t], pt];
  }
  // 每面牆（已在牆形狀的 clip 裡）：靠牆角那頭一條軟暗影、牆腳一條軟暗影；側牆越往前（離鏡子那排燈越遠）越暗一點
  function wallShade(w, F, cid, wallH) {
    var o = '', side = w.key !== 'back', k = Math.min(0.45, F.corner / w.len);
    var q = function (u0, u1, y0, y1) { return polyD([w.at(u0, y0), w.at(u1, y0), w.at(u1, y1), w.at(u0, y1)]); };
    var ga = w.at(0, wallH * 0.5), gb = w.at(w.len, wallH * 0.5);
    if (side) gb = [gb[0], ga[1]];   // 側牆：漸層走水平，等高線才是直的（跟牆角那條直線平行）
    var st = side ? [[0, F.shadow, F.cornerOp], [k, F.shadow, 0], [0.55, F.shadow, 0], [1, F.shadow, F.sideFall]]
                  : [[0, F.shadow, F.cornerOp], [k, F.shadow, 0], [1 - k, F.shadow, 0], [1, F.shadow, F.cornerOp]];
    o += gradU(cid + 'sa', ga, gb, st) + '<path d="' + q(0, w.len, 0, wallH) + '" fill="url(#' + cid + 'sa)"/>';
    var bp = perp(w.at(0, 0), w.at(w.len, 0), w.at(0, F.baseH));
    o += gradU(cid + 'sb', bp[0], bp[1], [[0, F.shadow, F.baseOp], [0.4, F.shadow, F.baseOp * 0.35], [1, F.shadow, 0]]) + '<path d="' + q(0, w.len, 0, F.baseH) + '" fill="url(#' + cid + 'sb)"/>';
    return o;
  }
  // 牆頂（三條＋前面矮牆頂）、前面矮牆正面、地板靠牆那圈。牆頂、矮牆的形狀直接拿 makeRoom 畫的那幾條 path（含圓角），不自己重算。
  function finishRoom(room, svg, F, id, lw) {
    var D = room.dims, P = room.project, FRONTH = 0.20, L = -D.w / 2, R = D.w / 2, d = D.d, H = D.wallH, fw = F.floorW;
    var grab = function (re) { var m, o = []; while ((m = re.exec(svg))) o.push({ d: m[1], at: m.index }); return o; };
    var rims = grab(/<path d="([^"]+)" fill="url\(#gRim[\w-]*\)"\/>/g), lips = grab(/<path d="([^"]+)" fill="url\(#gLipF[\w-]*\)"\/>/g);   // makeRoom 的 UID 是字母數字（k2）
    var iCut = svg.lastIndexOf('</g>');   // 這之前的牆頂＝三面牆的頂；之後的＝前面矮牆頂（最後一段）
    var rimA = rims.filter(function (r) { return r.at < iCut; }), rimB = rims.filter(function (r) { return r.at > iCut; });
    var tx = 'url(#' + id + 'tx)', ln = function (a, b, col, wd, op) { return '<line x1="' + f(a[0]) + '" y1="' + f(a[1]) + '" x2="' + f(b[0]) + '" y2="' + f(b[1]) + '" stroke="' + col + '" stroke-width="' + f(wd) + '" stroke-linecap="round" opacity="' + op + '"/>'; };
    var defs = '<defs>' + tilePat(id + 'tx', F.tile || HERE + 'tex/plaster.png', F.tileSize) +
      (F.floor ? tilePat(id + 'wd', HERE + 'tex/wood.png', F.floor.tileSize || 220, 'scale(1 ' + (F.floor.squash || 0.45) + ')') : '') + '</defs>';
    // 牆頂：細紋＋裡面那條邊亮（燈在房裡）＋外面那條邊暗一點（轉到看不到的外側面）；用牆頂自己的形狀裁，線畫在邊上只露一半
    var clipA = '<clipPath id="' + id + 'ra">' + rimA.map(function (r) { return '<path d="' + r.d + '"/>'; }).join('') + '</clipPath>';
    var rimsOut = clipA + rimA.map(function (r) { return '<path d="' + r.d + '" fill="' + tx + '" opacity="' + F.rimTexOp + '"/>'; }).join('') +
      '<g clip-path="url(#' + id + 'ra)">' +
      ln(P(D.iL, H, D.iB), P(D.iR, H, D.iB), F.hi, lw * 2.8, F.edgeOp) + ln(P(D.iL, FRONTH, D.iF), P(D.iL, H, D.iB), F.hi, lw * 2.8, F.edgeOp) + ln(P(D.iR, FRONTH, D.iF), P(D.iR, H, D.iB), F.hi, lw * 2.8, F.edgeOp) +
      ln(P(L, H, d), P(R, H, d), F.shadow, lw * 2.4, F.outerOp) + ln(P(L, FRONTH, 0), P(L, H, d), F.shadow, lw * 2.4, F.outerOp) + ln(P(R, FRONTH, 0), P(R, H, d), F.shadow, lw * 2.4, F.outerOp) +
      '</g>';
    // 前面矮牆：正面細紋＋上亮下暗（下緣貼地那條最暗）；頂面細紋＋前緣一條亮邊（轉角倒圓的反光）＋裡面那條亮邊
    var lip = '<linearGradient id="' + id + 'lf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + F.hi + '" stop-opacity="0.12"/><stop offset="0.3" stop-color="' + F.hi + '" stop-opacity="0"/><stop offset="0.6" stop-color="' + F.shadow + '" stop-opacity="0"/><stop offset="1" stop-color="' + F.shadow + '" stop-opacity="' + F.lipBotOp + '"/></linearGradient>';
    lips.forEach(function (r) { lip += '<path d="' + r.d + '" fill="' + tx + '" opacity="' + F.lipTexOp + '"/><path d="' + r.d + '" fill="url(#' + id + 'lf)"/>'; });
    if (rimB.length) {
      lip += '<clipPath id="' + id + 'rb">' + rimB.map(function (r) { return '<path d="' + r.d + '"/>'; }).join('') + '</clipPath>';
      lip += rimB.map(function (r) { return '<path d="' + r.d + '" fill="' + tx + '" opacity="' + F.rimTexOp + '"/>'; }).join('');
      // 這段會進「最後一個 </g> 之後」那段（前牆抽出來最後畫靠那個切點），所以這裡不能有 </g>：clip 直接掛在線上
      var cb = ' clip-path="url(#' + id + 'rb)"/>';
      lip += (ln(P(L, FRONTH, 0), P(R, FRONTH, 0), F.hi, lw * 3, F.edgeOp) + ln(P(L, FRONTH, D.iF), P(R, FRONTH, D.iF), F.hi, lw * 2.4, F.edgeOp * 0.6)).split('/>').join(cb);
    }
    // 地板靠後牆、左右牆那圈：從牆腳往房裡淡掉（兩條在牆角疊起來，角落自然最暗）
    var xm = (D.iL + D.iR) / 2, fl = '', st = [[0, F.shadow, F.floorOp], [0.35, F.shadow, F.floorOp * 0.4], [1, F.shadow, 0]];
    var strip = function (k, pts, a, b) { fl += gradU(id + 'f' + k, a, b, st) + '<path d="' + polyD(pts) + '" fill="url(#' + id + 'f' + k + ')"/>'; };
    var pl = perp(P(D.iL, 0, D.iF), P(D.iL, 0, D.iB), P(D.iL + fw, 0, D.iB)), pr = perp(P(D.iR, 0, D.iF), P(D.iR, 0, D.iB), P(D.iR - fw, 0, D.iB));
    strip('b', [P(D.iL, 0, D.iB), P(D.iR, 0, D.iB), P(D.iR, 0, D.iB - fw), P(D.iL, 0, D.iB - fw)], P(xm, 0, D.iB), P(xm, 0, D.iB - fw));
    strip('l', [P(D.iL, 0, D.iF), P(D.iL, 0, D.iB), P(D.iL + fw, 0, D.iB), P(D.iL + fw, 0, D.iF)], pl[0], pl[1]);
    strip('r', [P(D.iR, 0, D.iF), P(D.iR, 0, D.iB), P(D.iR - fw, 0, D.iB), P(D.iR - fw, 0, D.iF)], pr[0], pr[1]);
    return { defs: defs, rims: rimsOut, lip: lip, floor: fl };
  }

  // 後牆的舊痕：水漬（從牆頂往下淡掉）→ 掉漆（外圈新灰泥、裡面露底）→ 裂縫
  function decor(w, L, id, lw) {
    var g = '';
    L.stains.forEach(function (st, i) {
      var sid = id + 'st' + i, a = w.at(st.u, st.y0), b = w.at(st.u, st.y1);
      g += '<linearGradient id="' + sid + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + f(a[1]) + '" x2="0" y2="' + f(b[1]) + '"><stop offset="0" stop-color="' + L.stain + '" stop-opacity="0.32"/><stop offset="1" stop-color="' + L.stain + '" stop-opacity="0"/></linearGradient>';
      var pts = [], r = rnd(st.seed || i + 3), n = 7;
      for (var k = 0; k <= n; k++) { var t = k / n; pts.push(w.at(st.u - st.w / 2 + (r() - 0.5) * 0.03, st.y0 - (st.y0 - st.y1) * t)); }
      for (var k2 = n; k2 >= 0; k2--) { var t2 = k2 / n, wid = st.w * (1 - 0.5 * t2); pts.push(w.at(st.u - st.w / 2 + wid + (r() - 0.5) * 0.03, st.y0 - (st.y0 - st.y1) * t2)); }
      g += '<path d="' + smoothD(pts) + '" fill="url(#' + sid + ')"/>';
    });
    L.peel.forEach(function (p) {
      var outer = blob(p.u, p.y, p.rw, p.rh, p.seed, 12, 0.45).map(function (q) { return w.at(q[0], q[1]); });
      var inner = blob(p.u + p.rw * 0.08, p.y - p.rh * 0.06, p.rw * 0.55, p.rh * 0.5, p.seed + 7, 9, 0.5).map(function (q) { return w.at(q[0], q[1]); });
      g += '<path d="' + smoothD(outer) + '" fill="' + L.plaster + '" stroke="' + L.plasterEdge + '" stroke-width="' + f(lw) + '" stroke-opacity="0.7"/>';
      g += '<path d="' + smoothD(inner) + '" fill="' + L.under + '" opacity="0.6"/>';
      // 翹起來的一小片漆
      var r = rnd(p.seed + 11), fl = blob(p.u + p.rw * (0.6 + r() * 0.3), p.y + p.rh * (r() - 0.3), p.rw * 0.16, p.rh * 0.14, p.seed + 3, 6, 0.4).map(function (q) { return w.at(q[0], q[1]); });
      g += '<path d="' + smoothD(fl) + '" fill="' + L.plaster + '" stroke="' + L.plasterEdge + '" stroke-width="' + f(lw * 0.8) + '" stroke-opacity="0.6"/>';
    });
    L.cracks.forEach(function (c) {
      g += '<path d="M' + c.map(function (q) { var s = w.at(q[0], q[1]); return f(s[0]) + ' ' + f(s[1]); }).join('L') + '" fill="none" stroke="' + L.crack + '" stroke-width="' + f(lw) + '" stroke-linecap="round" stroke-linejoin="round" opacity="0.7"/>';
    });
    return g;
  }

  // 後牆的窗：只畫玻璃裡的景（黃昏天空、遠山、城堡剪影、水面、點點燈），窗框是積木（os_room_homes.js 的 deco 窗框）。
  //   wn：{ u0, u1, y0, y1, sky:[上, 中, 下], hill, hill2, water, lamp }，u＝後牆從左角量、y＝離地高
  function windowPane(w, wn, cid, lw) {
    var u0 = wn.u0, U = wn.u1 - wn.u0, y0 = wn.y0, H = wn.y1 - wn.y0;
    var sky = wn.sky || ['#3d3a6e', '#9a6491', '#eaa275'], P = function (a, b) { return w.at(u0 + a * U, y0 + b * H); };
    var pts = function (arr) { return polyD(arr.map(function (q) { return P(q[0], q[1]); })); };
    var top = P(0, 1), bot = P(0, 0), o = '';
    if (wn.scene === 'city') return cityPane(wn, P, pts, top, bot, cid, lw, U, H);
    if (wn.scene === 'mirror') return mirrorPane(wn, P, pts, top, bot, cid, U);
    o += '<clipPath id="' + cid + 'c"><path d="' + pts([[0, 0], [1, 0], [1, 1], [0, 1]]) + '"/></clipPath><g clip-path="url(#' + cid + 'c)">';
    o += '<linearGradient id="' + cid + 's" gradientUnits="userSpaceOnUse" x1="0" y1="' + f(top[1]) + '" x2="0" y2="' + f(bot[1]) + '"><stop offset="0" stop-color="' + sky[0] + '"/><stop offset="0.55" stop-color="' + sky[1] + '"/><stop offset="0.8" stop-color="' + sky[2] + '"/></linearGradient>';
    o += '<path d="' + pts([[0, 0], [1, 0], [1, 1], [0, 1]]) + '" fill="url(#' + cid + 's)"/>';
    // 遠山（後）、近丘＋城堡（前）
    o += '<path d="' + pts([[0, 0.3], [0, 0.48], [0.12, 0.56], [0.26, 0.5], [0.42, 0.6], [0.58, 0.52], [0.74, 0.58], [0.9, 0.5], [1, 0.54], [1, 0.3]]) + '" fill="' + (wn.hill || '#6b4f7c') + '" opacity="0.85"/>';
    o += '<path d="' + pts([[0, 0.22], [0, 0.36], [0.2, 0.42], [0.46, 0.4], [0.6, 0.47], [0.64, 0.47], [0.645, 0.56], [0.66, 0.6], [0.675, 0.56], [0.68, 0.5], [0.72, 0.5], [0.725, 0.62], [0.74, 0.67], [0.755, 0.62], [0.76, 0.52], [0.8, 0.48], [1, 0.4], [1, 0.22]]) + '" fill="' + (wn.hill2 || '#4a3757') + '"/>';
    // 水面＋倒影條
    o += '<path d="' + pts([[0, 0], [1, 0], [1, 0.24], [0, 0.24]]) + '" fill="' + (wn.water || '#5e4f84') + '"/>';
    [[0.08, 0.16, 0.18], [0.3, 0.12, 0.1], [0.55, 0.18, 0.15], [0.78, 0.1, 0.12]].forEach(function (r) { o += '<path d="' + pts([[r[0], r[1]], [r[0] + r[2], r[1]], [r[0] + r[2], r[1] + 0.012], [r[0], r[1] + 0.012]]) + '" fill="#e9b98a" opacity="0.45"/>'; });
    // 點點燈（丘上、城堡窗）
    var rr = Math.max(0.6, lw * 0.9);
    [[0.1, 0.33], [0.18, 0.37], [0.27, 0.35], [0.36, 0.38], [0.5, 0.41], [0.55, 0.36], [0.66, 0.52], [0.7, 0.45], [0.74, 0.58], [0.83, 0.42], [0.9, 0.37], [0.95, 0.33], [0.42, 0.33], [0.62, 0.4]].forEach(function (q) { var c = P(q[0], q[1]); o += '<circle cx="' + f(c[0]) + '" cy="' + f(c[1]) + '" r="' + f(rr) + '" fill="' + (wn.lamp || '#ffd98a') + '"/>'; });
    // 玻璃反光兩道斜條
    o += '<path d="' + pts([[0.12, 1], [0.24, 1], [0.08, 0], [-0.04, 0]]) + '" fill="#ffffff" opacity="0.1"/>';
    o += '<path d="' + pts([[0.3, 1], [0.34, 1], [0.18, 0], [0.14, 0]]) + '" fill="#ffffff" opacity="0.08"/>';
    return o + '</g>';
  }

  // 落地窗的城市夜景（wn.scene:'city'）：黃昏天空→遠山→一排高樓（亮窗點點）→海灣水面＋倒影。
  //   a＝窗寬方向 0～1、b＝離窗底 0～1；樓的寬照公尺算（U），長窗多排幾棟。wn.seed 換一組樓高。
  function cityPane(wn, P, pts, top, bot, cid, lw, U, H) {
    var sky = wn.sky || ['#29285a', '#7d4f8f', '#f09a78'], r = rnd(wn.seed || 5), o = '', WL = 0.34;
    o += '<clipPath id="' + cid + 'c"><path d="' + pts([[0, 0], [1, 0], [1, 1], [0, 1]]) + '"/></clipPath><g clip-path="url(#' + cid + 'c)">';
    o += '<linearGradient id="' + cid + 's" gradientUnits="userSpaceOnUse" x1="0" y1="' + f(top[1]) + '" x2="0" y2="' + f(bot[1]) + '"><stop offset="0" stop-color="' + sky[0] + '"/><stop offset="0.42" stop-color="' + sky[1] + '"/><stop offset="0.62" stop-color="' + sky[2] + '"/><stop offset="0.66" stop-color="#4a3f78"/><stop offset="1" stop-color="#2f2a5a"/></linearGradient>';
    o += '<path d="' + pts([[0, 0], [1, 0], [1, 1], [0, 1]]) + '" fill="url(#' + cid + 's)"/>';
    // 遠山
    var hill = [[0, WL]]; for (var i = 0; i <= 10; i++) hill.push([i / 10, WL + 0.07 + r() * 0.08]); hill.push([1, WL]);
    o += '<path d="' + pts(hill) + '" fill="' + (wn.hill || '#5d4a80') + '" opacity="0.8"/>';
    // 高樓：寬 0.05～0.11 公尺，中間一段比較高
    var a = 0, lit = '', bw;
    while (a < 1) {
      bw = (0.05 + r() * 0.06) / U;
      var mid = 1 - Math.abs(a + bw / 2 - 0.55) * 1.3, h = 0.06 + r() * 0.12 + Math.max(0, mid) * r() * 0.22, col = r() < 0.5 ? '#352c5c' : '#41356a';
      o += '<path d="' + pts([[a, WL], [a + bw * 0.92, WL], [a + bw * 0.92, WL + h], [a, WL + h]]) + '" fill="' + col + '"/>';
      if (h > 0.2 && r() < 0.5) { var sp = P(a + bw * 0.46, WL + h), sp2 = P(a + bw * 0.46, WL + h + 0.05); o += '<line x1="' + f(sp[0]) + '" y1="' + f(sp[1]) + '" x2="' + f(sp2[0]) + '" y2="' + f(sp2[1]) + '" stroke="' + col + '" stroke-width="' + f(lw) + '"/>'; }
      for (var yy = WL + 0.025; yy < WL + h - 0.02; yy += 0.035) for (var xx = a + bw * 0.2; xx < a + bw * 0.8; xx += bw * 0.3) if (r() < 0.45) { var c = P(xx, yy); lit += '<circle cx="' + f(c[0]) + '" cy="' + f(c[1]) + '" r="' + f(Math.max(0.5, lw * 0.6)) + '"/>'; }
      a += bw;
    }
    o += '<g fill="' + (wn.lamp || '#ffd98a') + '" opacity="0.9">' + lit + '</g>';
    // 海灣水面＋岸邊一條光＋倒影
    o += '<path d="' + pts([[0, 0], [1, 0], [1, WL], [0, WL]]) + '" fill="' + (wn.water || '#3e3770') + '" opacity="0.92"/>';
    o += '<path d="' + pts([[0, WL - 0.008], [1, WL - 0.008], [1, WL], [0, WL]]) + '" fill="#f3b884" opacity="0.6"/>';
    for (var k = 0; k < Math.round(U * 9); k++) { var ra = r(), rb = 0.04 + r() * (WL - 0.08), rl = (0.02 + r() * 0.05) / U; o += '<path d="' + pts([[ra, rb], [ra + rl, rb], [ra + rl, rb + 0.008], [ra, rb + 0.008]]) + '" fill="' + (r() < 0.5 ? '#f0b98a' : '#d98ab0') + '" opacity="0.45"/>'; }
    // 玻璃反光斜條（照公尺間距排）
    for (var g2 = 0.1; g2 < U; g2 += 0.55) { var q0 = g2 / U, qw = 0.08 / U; o += '<path d="' + pts([[q0 + qw, 1], [q0 + qw * 2.2, 1], [q0 + qw * 1.2 - 0.12 / U, 0], [q0 - 0.12 / U, 0]]) + '" fill="#ffffff" opacity="0.07"/>'; }
    return o + '</g>';
  }

  // 鏡牆（wn.scene:'mirror'）：不真的照出房間，只畫「像鏡子」的東西——銀灰漸層、下緣映出的地板色、
  //   每盞燈（wn.lights＝[u…] 後牆從左角量）在鏡裡的一條直光、兩道斜反光。框是積木。
  function mirrorPane(wn, P, pts, top, bot, cid, U) {
    var C = wn.colors || {}, o = '', u0 = wn.u0;
    o += '<clipPath id="' + cid + 'c"><path d="' + pts([[0, 0], [1, 0], [1, 1], [0, 1]]) + '"/></clipPath><g clip-path="url(#' + cid + 'c)">';
    o += '<linearGradient id="' + cid + 's" gradientUnits="userSpaceOnUse" x1="0" y1="' + f(top[1]) + '" x2="0" y2="' + f(bot[1]) + '"><stop offset="0" stop-color="' + (C.top || '#cbb9bd') + '"/><stop offset="0.6" stop-color="' + (C.mid || '#ad959b') + '"/><stop offset="0.78" stop-color="' + (C.floor || '#8d6052') + '"/><stop offset="1" stop-color="' + (C.floor2 || '#a4705c') + '"/></linearGradient>';
    o += '<path d="' + pts([[0, 0], [1, 0], [1, 1], [0, 1]]) + '" fill="url(#' + cid + 's)"/>';
    (wn.lights || []).forEach(function (u, i) {
      var a = (u - u0) / U, hw = 0.13 / U, gid = cid + 'l' + i;
      o += '<linearGradient id="' + gid + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + f(top[1]) + '" x2="0" y2="' + f(bot[1]) + '"><stop offset="0" stop-color="#fff3df" stop-opacity="0.55"/><stop offset="0.7" stop-color="#ffe2c0" stop-opacity="0.2"/><stop offset="1" stop-color="#ffe2c0" stop-opacity="0.35"/></linearGradient>';
      o += '<path d="' + pts([[a - hw * 0.5, 1], [a + hw * 0.5, 1], [a + hw, 0], [a - hw, 0]]) + '" fill="url(#' + gid + ')"/>';
    });
    for (var g2 = 0.15; g2 < U; g2 += 0.62) { var q0 = g2 / U, qw = 0.07 / U; o += '<path d="' + pts([[q0 + qw, 1], [q0 + qw * 2.4, 1], [q0 + qw * 1.4 - 0.16 / U, 0], [q0 - 0.16 / U, 0]]) + '" fill="#ffffff" opacity="0.13"/>'; }
    return o + '</g>';
  }

  // 牆上一排直條吸音板（look.slats＝[{ wall:'back'|'left'|'right', u0, u1, y0, y1, step, w }]）：
  //   畫在牆面上（不是積木薄片）；每條＝深色條＋一邊亮線
  function slats(w, L, lw) {
    var g = '';
    (L.slats || []).forEach(function (s) {
      if ((s.wall || 'back') !== w.key) return;
      var step = s.step || 0.07, sw = s.w || 0.035, base = w.key === 'back' ? L.paint : L.paintSide;
      for (var u = s.u0; u + sw <= s.u1 + 1e-6; u += step) {
        g += '<path d="' + polyD([w.at(u, s.y0), w.at(u + sw, s.y0), w.at(u + sw, s.y1), w.at(u, s.y1)]) + '" fill="' + shade(base, -0.28) + '"/>';
        var a = w.at(u + sw, s.y0), b = w.at(u + sw, s.y1);
        g += '<line x1="' + f(a[0]) + '" y1="' + f(a[1]) + '" x2="' + f(b[0]) + '" y2="' + f(b[1]) + '" stroke="' + shade(base, 0.18) + '" stroke-width="' + f(lw) + '" opacity="0.6"/>';
      }
    });
    return g;
  }

  // 光：燈的光暈（screen 疊加）＋整間暖色（multiply）＋四角壓暗
  function light(room, look) {
    var L = Object.assign({}, DEFAULT, look || {}), vb = room.viewBox, id = 'ol' + (++UID), pxm = room.personH / 1.7, g = '';
    // 光只落在房間裡（三面牆＋地板），不暈到外面的黑底
    var D = room.dims, P = room.project, cl = walls(room).map(function (w) { return '<path d="' + polyD(w.poly) + '"/>'; }).join('') + '<path d="' + polyD([P(D.iL, 0, D.iF), P(D.iR, 0, D.iF), P(D.iR, 0, D.iB), P(D.iL, 0, D.iB)]) + '"/>';
    g += '<g pointer-events="none" class="office-light">';
    g += '<defs><filter id="' + id + 'b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="' + f(pxm * 0.12) + '"/></filter>';
    g += '<radialGradient id="' + id + 'v" cx="0.5" cy="0.46" r="0.72"><stop offset="0.45" stop-color="#1c0c08" stop-opacity="0"/><stop offset="1" stop-color="#1c0c08" stop-opacity="' + L.vignette + '"/></radialGradient></defs>';
    g += '<clipPath id="' + id + 'c">' + cl + '</clipPath><g clip-path="url(#' + id + 'c)">';
    L.glows.forEach(function (o) {
      var c = room.project(o.at[0], o.at[1], o.at[2]), r = o.r * pxm;
      g += '<ellipse cx="' + f(c[0]) + '" cy="' + f(c[1]) + '" rx="' + f(r) + '" ry="' + f(r * (o.flat || 0.55)) + '" fill="' + (o.color || '#ffd99a') + '" opacity="' + (o.op || 0.4) + '" filter="url(#' + id + 'b)" style="mix-blend-mode:screen"/>';
    });
    g += '</g>';
    if (L.warm) g += '<rect x="0" y="0" width="' + vb[0] + '" height="' + vb[1] + '" fill="#e9b47a" opacity="' + L.warm + '" style="mix-blend-mode:multiply"/>';
    if (L.vignette) g += '<rect x="0" y="0" width="' + vb[0] + '" height="' + vb[1] + '" fill="url(#' + id + 'v)"/>';
    return g + '</g>';
  }



  // ── 舊痕黑白遮罩 PNG 的位置（TEX_BASE：素材庫鎖 commit 的 raw 網址；sound-files 超過 jsDelivr 上限會隨機 403，所以不走 jsDelivr）；素材清單抄進來：[寬 px, 高 px, 整張含黑邊幾公尺寬]
  //   灰階當遮罩上色：白＝最重、黑＝沒有。peel 有兩層：灰（約 0.5）＝翹起的漆邊、白＝露出的底層 → edge／color 兩個顏色。
  //   貼法：圖的正中心放在那一面的 c:[a, b]，寬＝realW × s，圖的上＝b 變大那邊；三個角投影成 matrix（小塊的面用仿射就夠）。
  var TEX_BASE = 'https://raw.githubusercontent.com/nancywang3641/sound-files/678154a9f39caea99fda53fc57cef99935b67639/room_kit_v1/office_wear_v1/';
  var TEX = { 'peel-01': [512, 512, 0.4], 'peel-02': [512, 512, 0.36], 'peel-03': [512, 512, 0.28], 'peel-04': [512, 512, 0.25], 'peel-05': [512, 512, 0.18], 'peel-06': [512, 512, 0.16], 'stain-01': [256, 512, 0.21], 'stain-02': [256, 512, 0.16], 'stain-03': [256, 512, 0.23], 'scratch-01': [512, 512, 0.23], 'scratch-02': [512, 512, 0.19], 'scratch-03': [512, 512, 0.13], 'scratch-04': [512, 512, 0.12], 'scratch-05': [512, 512, 0.21], 'scratch-06': [512, 512, 0.16], 'scratch-07': [512, 512, 0.19], 'scratch-08': [512, 512, 0.15], 'rust-01': [512, 512, 0.22], 'rust-02': [512, 512, 0.26], 'rust-03': [512, 512, 0.23], 'rust-04': [512, 512, 0.23], 'rust-05': [512, 512, 0.17], 'rust-06': [512, 512, 0.15], 'grime-01': [1024, 256, 1.14], 'grime-02': [1024, 256, 1.36], 'crack-01': [512, 512, 0.42], 'crack-02': [512, 512, 0.34], 'crack-03': [512, 512, 0.49], 'wear-01': [512, 512, 0.29], 'wear-02': [512, 512, 0.37] };
  function texDecal(P, d, id) {
    var T = TEX[d.file]; if (!T) return '';
    var W = T[0], H = T[1], rw = T[2] * (d.s || 1), rh = rw * H / W, t = (d.rot || 0) * Math.PI / 180, ca = d.c[0], cb = d.c[1];
    var at = function (px, py) { var x = (px / W - 0.5) * rw, y = (0.5 - py / H) * rh; return P(ca + x * Math.cos(t) - y * Math.sin(t), cb + x * Math.sin(t) + y * Math.cos(t)); };
    var o = at(0, 0), ax = at(W, 0), ay = at(0, H);
    var m = 'matrix(' + [(ax[0] - o[0]) / W, (ax[1] - o[1]) / W, (ay[0] - o[0]) / H, (ay[1] - o[1]) / H, o[0], o[1]].map(function (n) { return Math.round(n * 10000) / 10000; }).join(' ') + ')';
    var href = TEX_BASE + d.file + '.png', g = '<g transform="' + m + '" opacity="' + (d.op == null ? 0.85 : d.op) + '">';
    var layer = function (k, table, col) {
      var mid = id + k;
      return (table ? '<filter id="' + mid + 'f" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncR type="discrete" tableValues="' + table + '"/><feFuncG type="discrete" tableValues="' + table + '"/><feFuncB type="discrete" tableValues="' + table + '"/></feComponentTransfer></filter>' : '') +
        '<mask id="' + mid + '" maskUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '"><image href="' + href + '" x="0" y="0" width="' + W + '" height="' + H + '"' + (table ? ' filter="url(#' + mid + 'f)"' : '') + '/></mask>' +
        '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="' + col + '" mask="url(#' + mid + ')"/>';
    };
    if (/^peel/.test(d.file)) g += layer('e', '0 1 1 1', d.edge || '#efe0c2') + layer('c', '0 0 0 1', d.color || '#b49c7e');
    else g += layer('m', null, d.color || '#ffffff');
    return g + '</g>';
  }

  // ── 貼花：家具某一面上的補丁、刮痕、鏽斑（照那件的 frame 投影，跟著家具換牆）
  //   frame.at(u, v, y)：u＝沿牆、v＝離牆、y＝高（積木的 x、z、y；os_room_kit.js 的 _frame 同一套）
  //   d：{ type: 'patch'|'scratch'|'rust', plane: 'u'|'v'|'y', at: 那一面的座標, a: [起, 迄], b: [起, 迄], … }
  //     plane 'u'＝側面（a＝v、b＝y）、'v'＝正面（a＝u、b＝y）、'y'＝頂面（a＝u、b＝v）
  //     patch：color、stitch（縫線色）、rot（轉幾度）｜scratch：n 條、seed、color｜rust：n 點、seed、color
  //     door：那扇門／抽屜開著就不畫（貼在門板上的跟著關著的門）
  //   tex：黑白遮罩（file、c:[a,b] 中心、s 縮放、rot、color、peel 另有 edge、op），見 texDecal
  function decals(room, F, list, open) {
    var pxm = room.personH / 1.7, lw = Math.max(0.6, pxm * 0.005), g = '';
    (list || []).forEach(function (d) {
      if (d.door && open && open[d.door] > 0.01) return;
      var P = function (a, b) { var w = d.plane === 'u' ? F.at(d.at, a, b) : d.plane === 'v' ? F.at(a, d.at, b) : F.at(a, b, d.at); return room.project(w[0], w[1], w[2]); };
      var r = rnd(d.seed || 1), A = d.a, B = d.b;
      if (d.type === 'tex') { g += texDecal(P, d, 'tx' + (++UID)); return; }
      if (d.type === 'line') { var l0 = F.at(d.p[0][0], d.p[0][1], d.p[0][2]), l1 = F.at(d.p[1][0], d.p[1][1], d.p[1][2]); l0 = room.project(l0[0], l0[1], l0[2]); l1 = room.project(l1[0], l1[1], l1[2]);
        g += '<line x1="' + f(l0[0]) + '" y1="' + f(l0[1]) + '" x2="' + f(l1[0]) + '" y2="' + f(l1[1]) + '" stroke="' + (d.color || '#fff') + '" stroke-width="' + f(lw * (d.w || 1)) + '" stroke-linecap="round" opacity="' + (d.op || 0.8) + '"/>'; return; }
      if (d.type === 'grain') { var gq = [[A[0], B[0]], [A[1], B[0]], [A[1], B[1]], [A[0], B[1]]].map(function (q) { return P(q[0], q[1]); }), gpid = 'gr' + (++UID);
        g += '<defs>' + tilePat(gpid, HERE + 'tex/' + (d.tile || 'fabric') + '.png', d.size || 60) + '</defs><path d="' + polyD(gq) + '" fill="url(#' + gpid + ')" opacity="' + (d.op || 0.4) + '"/>'; return; }
      if (d.type === 'patch') {
        var ca = (A[0] + A[1]) / 2, cb = (B[0] + B[1]) / 2, ha = (A[1] - A[0]) / 2, hb = (B[1] - B[0]) / 2, t = (d.rot || 0) * Math.PI / 180;
        var corner = function (k) { var x = k[0] * ha, y = k[1] * hb; return P(ca + x * Math.cos(t) - y * Math.sin(t), cb + x * Math.sin(t) + y * Math.cos(t)); };
        var q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(corner), qi = [[-0.78, -0.72], [0.78, -0.72], [0.78, 0.72], [-0.78, 0.72]].map(corner);
        g += '<path d="' + polyD(q) + '" fill="' + d.color + '" stroke="' + shade(d.color, -0.3) + '" stroke-width="' + f(lw) + '" stroke-linejoin="round"/>';
        if (d.stitch !== 'none') g += '<path d="' + polyD(qi) + '" fill="none" stroke="' + (d.stitch || '#efe2c4') + '" stroke-width="' + f(lw * 1.1) + '" stroke-dasharray="' + f(pxm * 0.012) + ' ' + f(pxm * 0.01) + '" stroke-linecap="round"/>';
      } else if (d.type === 'scratch') {
        for (var i = 0; i < (d.n || 5); i++) {
          var a0 = A[0] + r() * (A[1] - A[0]), b0 = B[0] + r() * (B[1] - B[0]), L = 0.02 + r() * 0.05, ang = (-25 - r() * 40 + (r() < 0.3 ? 70 : 0)) * Math.PI / 180, bend = (r() - 0.5) * 0.01;
          var p0 = P(a0, b0), p1 = P(a0 + Math.cos(ang) * L * 0.5 + bend, b0 + Math.sin(ang) * L * 0.5), p2 = P(a0 + Math.cos(ang) * L, b0 + Math.sin(ang) * L);
          var dd = 'M' + f(p0[0]) + ' ' + f(p0[1]) + 'Q' + f(p1[0]) + ' ' + f(p1[1]) + ' ' + f(p2[0]) + ' ' + f(p2[1]);
          g += '<path d="' + dd + '" fill="none" stroke="' + shade(d.color || '#7b7889', -0.35) + '" stroke-width="' + f(lw * 1.3) + '" stroke-linecap="round" opacity="0.5" transform="translate(0 ' + f(lw * 0.7) + ')"/>';
          g += '<path d="' + dd + '" fill="none" stroke="' + shade(d.color || '#7b7889', 0.55) + '" stroke-width="' + f(lw) + '" stroke-linecap="round" opacity="0.85"/>';
        }
      } else if (d.type === 'rust') {
        for (var j = 0; j < (d.n || 4); j++) {
          var ra = A[0] + r() * (A[1] - A[0]), rb = B[0] + r() * (B[1] - B[0]), rr = 0.008 + r() * 0.014;
          var pts = blob(ra, rb, rr * 1.4, rr, (d.seed || 1) * 7 + j, 8, 0.5).map(function (q) { return P(q[0], q[1]); });
          g += '<path d="' + smoothD(pts) + '" fill="' + (d.color || '#9a5f3a') + '" opacity="0.55"/>';
        }
      }
    });
    return g;
  }

  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
    var m = function (c) { return Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k))); };
    return '#' + ((1 << 24) + (m(r) << 16) + (m(gg) << 8) + m(b)).toString(16).slice(1);
  }

  window.OFFICE_WALLS = { dress: dress, light: light, walls: walls, decals: decals, castShadows: castShadows, toFloor: toFloor };
})();

// ----------------------------------------------------------------
// [檔案段] 辦公室第 1～3 級的積木家具（OFFICE_LV）
// 格式照積木清單 JSON，畫法走 os_room_homes.js 內的 BLOCK_FURNITURE.build。
// 每件多兩個欄位給辦公室頁用（積木本身不看）：
//   at   { place, along, gap }：擺哪（同 build 的 opt）
// entry / label：這件是哪個入口
//   wall:true＝掛牆（不擋走路、不算占地）；on:'id'＝放在哪件上面（排前後時畫在那件之後）
// 房間：寬 4.2 深 3.0（內側 x -1.94～1.94、z 0.16 前～2.84 後），along 從後牆左角／側牆後端量。
// 靠後牆的 gap 也會往 +x 推（wallLine 的原點＝iL+gap+along）：左緣 x＝-1.94＋gap＋along。
// ----------------------------------------------------------------
(function () {
  'use strict';
  var DESK = { place: 'back', along: -0.02, gap: 1.36 };   // 辦公桌：房間中間、正面朝鏡頭（人坐在桌子和後牆中間）

  window.OFFICE_L1 = [
    // ── 牆上：白板（本週通告）
    { id: 'whiteboard', entry: 'notice', label: '白板 · 本週通告', wall: true,
      at: { place: 'back', along: 0.22, gap: 0 },
      stack: true, name: '白板', w: 0.78, d: 0.04, h: 0.62, noShadow: true,
      colors: { frame: '#b9bcc2', board: '#f4f1ea', red: '#d0675f', blue: '#6f7fb8', tray: '#a3a6ad', eraser: '#5b5f6b' },
      parts: [
        { shape: 'box', x: 0.39, z: 0.012, y: 0.27, w: 0.78, d: 0.022, h: 0.34, color: 'frame', round: 0.15 },
        { shape: 'box', x: 0.39, z: 0.022, y: 0.285, w: 0.74, d: 0.012, h: 0.31, color: 'board', round: 0.1 },
        // 筆跡：左邊三個紅點＋三條藍線、右邊一個流程圖、右下長條圖
        { shape: 'ball', x: 0.07, z: 0.03, y: 0.52, w: 0.025, d: 0.006, h: 0.025, color: 'red' },
        { shape: 'ball', x: 0.07, z: 0.03, y: 0.465, w: 0.025, d: 0.006, h: 0.025, color: 'red' },
        { shape: 'ball', x: 0.07, z: 0.03, y: 0.41, w: 0.025, d: 0.006, h: 0.025, color: 'red' },
        { shape: 'box', x: 0.16, z: 0.03, y: 0.528, w: 0.12, d: 0.005, h: 0.008, color: 'blue', round: 0.5 },
        { shape: 'box', x: 0.16, z: 0.03, y: 0.473, w: 0.12, d: 0.005, h: 0.008, color: 'blue', round: 0.5 },
        { shape: 'box', x: 0.15, z: 0.03, y: 0.418, w: 0.10, d: 0.005, h: 0.008, color: 'blue', round: 0.5 },
        { shape: 'box', x: 0.47, z: 0.03, y: 0.51, w: 0.06, d: 0.005, h: 0.04, color: 'blue', round: 0.2 },
        { shape: 'box', x: 0.41, z: 0.03, y: 0.43, w: 0.06, d: 0.005, h: 0.04, color: 'blue', round: 0.2 },
        { shape: 'box', x: 0.53, z: 0.03, y: 0.43, w: 0.06, d: 0.005, h: 0.04, color: 'blue', round: 0.2 },
        { shape: 'box', x: 0.47, z: 0.03, y: 0.475, w: 0.012, d: 0.005, h: 0.035, color: 'blue', round: 0.3 },
        { shape: 'box', x: 0.47, z: 0.03, y: 0.47, w: 0.12, d: 0.005, h: 0.008, color: 'blue', round: 0.3 },
        { shape: 'box', x: 0.63, z: 0.03, y: 0.31, w: 0.022, d: 0.005, h: 0.03, color: 'red', round: 0.2 },
        { shape: 'box', x: 0.66, z: 0.03, y: 0.31, w: 0.022, d: 0.005, h: 0.05, color: 'red', round: 0.2 },
        { shape: 'box', x: 0.69, z: 0.03, y: 0.31, w: 0.022, d: 0.005, h: 0.07, color: 'red', round: 0.2 },
        // 下緣筆槽＋板擦
        { shape: 'box', x: 0.39, z: 0.03, y: 0.262, w: 0.5, d: 0.04, h: 0.016, color: 'tray', round: 0.3 },
        { shape: 'box', x: 0.48, z: 0.035, y: 0.276, w: 0.09, d: 0.025, h: 0.022, color: 'eraser', round: 0.4 } ] },

    // ── 牆上：軟木板（名片盒／認識的人）
    { id: 'corkboard', entry: 'contacts', label: '軟木板 · 聯絡簿', wall: true,
      at: { place: 'back', along: 1.85, gap: 0 },
      stack: true, name: '軟木板', w: 0.66, d: 0.04, h: 0.62, noShadow: true,
      colors: { frame: '#8a5a36', cork: '#c99a63', paper: '#f3ead8', photo: '#e9d9bf', pinR: '#d9574f', pinB: '#5f86c4', pinY: '#e5bd4a' },
      parts: [
        { shape: 'box', x: 0.33, z: 0.012, y: 0.28, w: 0.66, d: 0.024, h: 0.32, color: 'frame', round: 0.15 },
        { shape: 'box', x: 0.33, z: 0.024, y: 0.295, w: 0.61, d: 0.01, h: 0.29, color: 'cork', round: 0.1 },
        // 上排四張大頭照、下排三張便條
        { shape: 'box', x: 0.10, z: 0.031, y: 0.47, w: 0.09, d: 0.004, h: 0.10, color: 'photo', round: 0.1 },
        { shape: 'box', x: 0.24, z: 0.031, y: 0.47, w: 0.09, d: 0.004, h: 0.10, color: 'photo', round: 0.1 },
        { shape: 'box', x: 0.42, z: 0.031, y: 0.47, w: 0.09, d: 0.004, h: 0.10, color: 'photo', round: 0.1 },
        { shape: 'box', x: 0.56, z: 0.031, y: 0.47, w: 0.09, d: 0.004, h: 0.10, color: 'photo', round: 0.1 },
        { shape: 'box', x: 0.12, z: 0.031, y: 0.32, w: 0.12, d: 0.004, h: 0.12, color: 'paper', round: 0.08, tiltV: -5 },
        { shape: 'box', x: 0.33, z: 0.031, y: 0.33, w: 0.11, d: 0.004, h: 0.11, color: 'paper', round: 0.08, tiltV: 4 },
        { shape: 'box', x: 0.53, z: 0.031, y: 0.32, w: 0.13, d: 0.004, h: 0.12, color: 'paper', round: 0.08 },
        { shape: 'ball', x: 0.10, z: 0.036, y: 0.555, w: 0.022, d: 0.014, h: 0.022, color: 'pinR' },
        { shape: 'ball', x: 0.24, z: 0.036, y: 0.555, w: 0.022, d: 0.014, h: 0.022, color: 'pinY' },
        { shape: 'ball', x: 0.42, z: 0.036, y: 0.555, w: 0.022, d: 0.014, h: 0.022, color: 'pinB' },
        { shape: 'ball', x: 0.56, z: 0.036, y: 0.555, w: 0.022, d: 0.014, h: 0.022, color: 'pinR' },
        { shape: 'ball', x: 0.12, z: 0.036, y: 0.43, w: 0.022, d: 0.014, h: 0.022, color: 'pinB' },
        { shape: 'ball', x: 0.33, z: 0.036, y: 0.43, w: 0.022, d: 0.014, h: 0.022, color: 'pinY' },
        { shape: 'ball', x: 0.53, z: 0.036, y: 0.43, w: 0.022, d: 0.014, h: 0.022, color: 'pinR' } ] },

    // ── 紙箱（左後角一大疊、旁邊一小疊）
    { id: 'boxes', at: { place: 'back', along: 0, gap: 0.04 },
      name: '紙箱堆', w: 0.46, d: 0.36, h: 0.5,
      colors: { box: '#d2a874', box2: '#c39563', tape: '#e8d3a8' },
      parts: [
        { shape: 'box', x: 0.23, z: 0.18, y: 0, w: 0.44, d: 0.34, h: 0.2, color: 'box', round: 0.12 },
        { shape: 'box', x: 0.23, z: 0.348, y: 0.08, w: 0.1, d: 0.006, h: 0.05, color: 'tape', round: 0.2 },
        { shape: 'box', x: 0.21, z: 0.17, y: 0.2, w: 0.34, d: 0.28, h: 0.16, color: 'box2', round: 0.12 },
        { shape: 'box', x: 0.21, z: 0.308, y: 0.26, w: 0.08, d: 0.006, h: 0.04, color: 'tape', round: 0.2 },
        { shape: 'box', x: 0.24, z: 0.16, y: 0.36, w: 0.24, d: 0.22, h: 0.13, color: 'box', round: 0.12, rotY: 8 },
        { shape: 'box', x: 0.24, z: 0.16, y: 0.488, w: 0.24, d: 0.03, h: 0.006, color: 'tape', round: 0.2, rotY: 8 } ] },
    { id: 'boxes-small', at: { place: 'back', along: 0.44, gap: 0.12 },
      name: '紙箱小疊', w: 0.3, d: 0.26, h: 0.34,
      colors: { box: '#d2a874', box2: '#c39563', tape: '#e8d3a8' },
      parts: [
        { shape: 'box', x: 0.15, z: 0.13, y: 0, w: 0.28, d: 0.24, h: 0.13, color: 'box2', round: 0.12 },
        { shape: 'box', x: 0.15, z: 0.13, y: 0.13, w: 0.24, d: 0.2, h: 0.11, color: 'box', round: 0.12, rotY: -6 },
        { shape: 'box', x: 0.15, z: 0.13, y: 0.24, w: 0.17, d: 0.15, h: 0.09, color: 'box2', round: 0.12, rotY: 5 },
        { shape: 'box', x: 0.15, z: 0.245, y: 0.04, w: 0.08, d: 0.006, h: 0.04, color: 'tape', round: 0.2 } ] },

    // ── 飲水機
    { id: 'water', at: { place: 'back', along: 2.62, gap: 0.04 },
      name: '飲水機', w: 0.2, d: 0.2, h: 0.62,
      colors: { body: '#efeae0', jug: '#9cc3e6', cap: '#5b7fb0', red: '#d0675f', blue: '#5f86c4', tray: '#8d8f96' },
      parts: [
        { shape: 'box', x: 0.1, z: 0.1, y: 0, w: 0.18, d: 0.18, h: 0.4, color: 'body', round: 0.25 },
        { shape: 'box', x: 0.1, z: 0.19, y: 0.2, w: 0.1, d: 0.01, h: 0.08, color: 'tray', round: 0.3 },
        { shape: 'ball', x: 0.07, z: 0.195, y: 0.3, w: 0.02, d: 0.015, h: 0.02, color: 'red' },
        { shape: 'ball', x: 0.13, z: 0.195, y: 0.3, w: 0.02, d: 0.015, h: 0.02, color: 'blue' },
        { shape: 'lathe', x: 0.1, z: 0.1, y: 0.4, profile: [[0.02, 0], [0.04, 0.01], [0.085, 0.05], [0.09, 0.14], [0.07, 0.19], [0.03, 0.2]], color: 'jug' },
        { shape: 'cyl', x: 0.1, z: 0.1, y: 0.395, w: 0.05, d: 0.05, h: 0.02, color: 'cap' } ] },

    // ── 檔案櫃：三格抽屜，會拉開
    { id: 'filing', entry: 'trainees', label: '檔案櫃 · 練習生資料', at: { place: 'back', along: 2.94, gap: 0.12 },
      name: '舊鐵檔案櫃', w: 0.38, d: 0.32, h: 0.6,
      colors: { metal: '#8fb5a8', inner: '#5f8378', handle: '#f0d79a', folder: '#f2d27a', folder2: '#a6cde6', foot: '#4f6a62' },
      doors: { top: { slide: 0.2 }, mid: { slide: 0.2 }, bot: { slide: 0.2 } },
      decals: [
        { type: 'tex', file: 'scratch-01', plane: 'u', at: -0.002, c: [0.16, 0.4], s: 1.44, color: '#ffffff', op: 0.9 },
        { type: 'tex', file: 'scratch-05', plane: 'u', at: -0.002, c: [0.2, 0.2], s: 0.96, color: '#ffffff', op: 0.9 },
        { type: 'tex', file: 'rust-04', plane: 'u', at: -0.002, c: [0.24, 0.09], s: 0.83, color: '#b0643a', op: 0.8 },
        { type: 'tex', file: 'rust-05', plane: 'u', at: -0.002, c: [0.07, 0.46], s: 0.90, color: '#b0643a', op: 0.8 },
        { type: 'tex', file: 'scratch-03', plane: 'y', at: 0.602, c: [0.2, 0.16], s: 1.44, color: '#ffffff', op: 0.9 },
        { type: 'tex', file: 'scratch-07', plane: 'v', at: 0.322, c: [0.19, 0.49], s: 0.96, color: '#ffffff', op: 0.9, door: 'top' },
        { type: 'tex', file: 'scratch-04', plane: 'v', at: 0.322, c: [0.12, 0.31], s: 0.96, color: '#ffffff', op: 0.9, door: 'mid' },
        { type: 'tex', file: 'rust-01', plane: 'v', at: 0.322, c: [0.26, 0.1], s: 0.68, color: '#b0643a', op: 0.8, door: 'bot' } ],
      parts: [
        { shape: 'box', x: 0.19, z: 0.015, y: 0.03, w: 0.38, d: 0.03, h: 0.57, color: 'metal', round: 0.15 },
        { shape: 'box', x: 0.012, z: 0.16, y: 0.03, w: 0.024, d: 0.32, h: 0.57, color: 'metal', round: 0.15 },
        { shape: 'box', x: 0.368, z: 0.16, y: 0.03, w: 0.024, d: 0.32, h: 0.57, color: 'metal', round: 0.15 },
        { shape: 'box', x: 0.19, z: 0.16, y: 0.575, w: 0.38, d: 0.32, h: 0.025, color: 'metal', round: 0.2 },
        { shape: 'box', x: 0.19, z: 0.16, y: 0.03, w: 0.36, d: 0.3, h: 0.02, color: 'inner', round: 0.1 },
        { shape: 'box', x: 0.04, z: 0.04, y: 0, w: 0.04, d: 0.04, h: 0.03, color: 'foot', round: 0.3 },
        { shape: 'box', x: 0.34, z: 0.04, y: 0, w: 0.04, d: 0.04, h: 0.03, color: 'foot', round: 0.3 },
        { shape: 'box', x: 0.04, z: 0.28, y: 0, w: 0.04, d: 0.04, h: 0.03, color: 'foot', round: 0.3 },
        { shape: 'box', x: 0.34, z: 0.28, y: 0, w: 0.04, d: 0.04, h: 0.03, color: 'foot', round: 0.3 },
        // 上格（拉開看得到兩疊資料夾）
        { shape: 'box', x: 0.19, z: 0.17, y: 0.405, w: 0.32, d: 0.26, h: 0.012, color: 'inner', door: 'top' },
        { shape: 'box', x: 0.035, z: 0.17, y: 0.405, w: 0.012, d: 0.26, h: 0.13, color: 'inner', door: 'top' },
        { shape: 'box', x: 0.345, z: 0.17, y: 0.405, w: 0.012, d: 0.26, h: 0.13, color: 'inner', door: 'top' },
        { shape: 'box', x: 0.13, z: 0.2, y: 0.417, w: 0.12, d: 0.16, h: 0.1, color: 'folder', round: 0.1, door: 'top' },
        { shape: 'box', x: 0.26, z: 0.2, y: 0.417, w: 0.1, d: 0.16, h: 0.09, color: 'folder2', round: 0.1, door: 'top' },
        { shape: 'box', x: 0.19, z: 0.31, y: 0.40, w: 0.35, d: 0.02, h: 0.165, color: 'metal', round: 0.2, door: 'top' },
        { shape: 'box', x: 0.19, z: 0.325, y: 0.5, w: 0.1, d: 0.016, h: 0.022, color: 'handle', round: 0.4, door: 'top', handle: true },
        // 中格
        { shape: 'box', x: 0.19, z: 0.17, y: 0.225, w: 0.32, d: 0.26, h: 0.012, color: 'inner', door: 'mid' },
        { shape: 'box', x: 0.035, z: 0.17, y: 0.225, w: 0.012, d: 0.26, h: 0.13, color: 'inner', door: 'mid' },
        { shape: 'box', x: 0.345, z: 0.17, y: 0.225, w: 0.012, d: 0.26, h: 0.13, color: 'inner', door: 'mid' },
        { shape: 'box', x: 0.19, z: 0.2, y: 0.237, w: 0.2, d: 0.16, h: 0.09, color: 'folder2', round: 0.1, door: 'mid' },
        { shape: 'box', x: 0.19, z: 0.31, y: 0.225, w: 0.35, d: 0.02, h: 0.165, color: 'metal', round: 0.2, door: 'mid' },
        { shape: 'box', x: 0.19, z: 0.325, y: 0.32, w: 0.1, d: 0.016, h: 0.022, color: 'handle', round: 0.4, door: 'mid', handle: true },
        // 下格
        { shape: 'box', x: 0.19, z: 0.17, y: 0.05, w: 0.32, d: 0.26, h: 0.012, color: 'inner', door: 'bot' },
        { shape: 'box', x: 0.035, z: 0.17, y: 0.05, w: 0.012, d: 0.26, h: 0.13, color: 'inner', door: 'bot' },
        { shape: 'box', x: 0.345, z: 0.17, y: 0.05, w: 0.012, d: 0.26, h: 0.13, color: 'inner', door: 'bot' },
        { shape: 'box', x: 0.19, z: 0.31, y: 0.05, w: 0.35, d: 0.02, h: 0.165, color: 'metal', round: 0.2, door: 'bot' },
        { shape: 'box', x: 0.19, z: 0.325, y: 0.145, w: 0.1, d: 0.016, h: 0.022, color: 'handle', round: 0.4, door: 'bot', handle: true } ] },

    // ── 落地鏡（右牆靠後，斜靠著）
    { id: 'mirror', at: { place: 'rightWall', along: 0.12, gap: 0.03 },
      name: '落地鏡', w: 0.3, d: 0.14, h: 0.62,
      colors: { frame: '#c89464', glass: '#dbe8ef', shine: '#f7fbfd' },
      parts: [
        { shape: 'box', x: 0.15, z: 0.1, y: 0, w: 0.28, d: 0.03, h: 0.6, color: 'frame', round: 0.25, tiltU: -10 },
        { shape: 'box', x: 0.15, z: 0.118, y: 0.025, w: 0.23, d: 0.006, h: 0.55, color: 'glass', round: 0.15, tiltU: -10 },
        { shape: 'box', x: 0.1, z: 0.124, y: 0.2, w: 0.04, d: 0.004, h: 0.3, color: 'shine', round: 0.4, tiltU: -10, tiltV: 18 } ] },

    // ── 保險箱（帳本）：門軸在左
    { id: 'safe', entry: 'ledger', label: '保險箱 · 帳本', at: { place: 'back', along: 2.8, gap: 0.62 },
      name: '小保險箱', w: 0.3, d: 0.28, h: 0.32,
      colors: { body: '#7f9cc0', door: '#93afd2', dial: '#e7c77e', inner: '#5b6a80', book: '#d06a5a', cash: '#a6d394', foot: '#4f5c70' },
      doors: { door: { hinge: 'left', angle: 105 } },
      decals: [
        { type: 'tex', file: 'scratch-02', plane: 'u', at: -0.002, c: [0.14, 0.18], s: 1.12, color: '#ffffff', op: 0.9 },
        { type: 'tex', file: 'rust-03', plane: 'u', at: -0.002, c: [0.06, 0.27], s: 0.68, color: '#b0643a', op: 0.8 },
        { type: 'tex', file: 'rust-06', plane: 'u', at: -0.002, c: [0.24, 0.12], s: 0.68, color: '#b0643a', op: 0.8 },
        { type: 'tex', file: 'scratch-06', plane: 'y', at: 0.322, c: [0.15, 0.14], s: 0.96, color: '#ffffff', op: 0.9 },
        { type: 'tex', file: 'scratch-08', plane: 'v', at: 0.284, c: [0.19, 0.18], s: 0.80, color: '#ffffff', op: 0.9, door: 'door' } ],
      parts: [
        { shape: 'box', x: 0.15, z: 0.02, y: 0.02, w: 0.3, d: 0.04, h: 0.3, color: 'body', round: 0.2 },
        { shape: 'box', x: 0.015, z: 0.14, y: 0.02, w: 0.03, d: 0.28, h: 0.3, color: 'body', round: 0.2 },
        { shape: 'box', x: 0.285, z: 0.14, y: 0.02, w: 0.03, d: 0.28, h: 0.3, color: 'body', round: 0.2 },
        { shape: 'box', x: 0.15, z: 0.14, y: 0.02, w: 0.3, d: 0.28, h: 0.03, color: 'body', round: 0.2 },
        { shape: 'box', x: 0.15, z: 0.14, y: 0.29, w: 0.3, d: 0.28, h: 0.03, color: 'body', round: 0.2 },
        { shape: 'box', x: 0.15, z: 0.14, y: 0.05, w: 0.24, d: 0.22, h: 0.01, color: 'inner' },
        { shape: 'box', x: 0.12, z: 0.15, y: 0.06, w: 0.14, d: 0.16, h: 0.05, color: 'book', round: 0.2 },
        { shape: 'box', x: 0.2, z: 0.15, y: 0.11, w: 0.1, d: 0.12, h: 0.04, color: 'cash', round: 0.2 },
        { shape: 'box', x: 0.04, z: 0.06, y: 0, w: 0.04, d: 0.04, h: 0.02, color: 'foot', round: 0.3 },
        { shape: 'box', x: 0.26, z: 0.06, y: 0, w: 0.04, d: 0.04, h: 0.02, color: 'foot', round: 0.3 },
        { shape: 'box', x: 0.15, z: 0.27, y: 0.025, w: 0.29, d: 0.025, h: 0.29, color: 'door', round: 0.15, door: 'door' },
        { shape: 'cyl', x: 0.13, z: 0.29, y: 0.15, w: 0.07, d: 0.016, h: 0.07, axis: 'v', color: 'dial', door: 'door' },
        { shape: 'box', x: 0.23, z: 0.29, y: 0.13, w: 0.02, d: 0.02, h: 0.08, color: 'dial', round: 0.4, door: 'door', handle: true } ] },

    // ── 舊辦公桌：桌面＋鐵腳＋正面擋板（朝鏡頭）；人坐在後面
    { id: 'desk', at: DESK,
      name: '舊木辦公桌', w: 1.04, d: 0.5, h: 0.42,
      colors: { top: '#d4a476', panel: '#b98656', leg: '#6f6875', brace: '#8a8490' },
      parts: [
        { shape: 'box', x: 0.06, z: 0.06, y: 0, w: 0.04, d: 0.04, h: 0.39, color: 'leg', round: 0.2 },
        { shape: 'box', x: 0.98, z: 0.06, y: 0, w: 0.04, d: 0.04, h: 0.39, color: 'leg', round: 0.2 },
        { shape: 'box', x: 0.52, z: 0.44, y: 0.2, w: 0.9, d: 0.02, h: 0.18, color: 'panel', round: 0.15 },
        { shape: 'box', x: 0.06, z: 0.44, y: 0, w: 0.04, d: 0.04, h: 0.39, color: 'leg', round: 0.2 },
        { shape: 'box', x: 0.98, z: 0.44, y: 0, w: 0.04, d: 0.04, h: 0.39, color: 'leg', round: 0.2 },
        { shape: 'box', x: 0.06, z: 0.25, y: 0.05, w: 0.025, d: 0.36, h: 0.02, color: 'brace', round: 0.3 },
        { shape: 'box', x: 0.98, z: 0.25, y: 0.05, w: 0.025, d: 0.36, h: 0.02, color: 'brace', round: 0.3 },
        { shape: 'box', x: 0.52, z: 0.25, y: 0.385, w: 1.04, d: 0.5, h: 0.035, color: 'top', round: 0.25 } ] },

    // ── 辦公椅：桌子後面、面朝鏡頭
    { id: 'chair', at: { place: 'back', along: 0.72, gap: 0.98 },
      name: '舊辦公椅', w: 0.32, d: 0.3, h: 0.5,
      colors: { seat: '#a83e52', base: '#5e5864', wheel: '#3e3a44' },
      seat: { x: 0.16, z: 0.2, y: 0.22 },
      parts: [
        { shape: 'cyl', x: 0.16, z: 0.15, y: 0, w: 0.26, d: 0.26, h: 0.025, color: 'base', top: 0.4 },
        { shape: 'ball', x: 0.05, z: 0.15, y: 0, w: 0.035, d: 0.035, h: 0.03, color: 'wheel' },
        { shape: 'ball', x: 0.27, z: 0.15, y: 0, w: 0.035, d: 0.035, h: 0.03, color: 'wheel' },
        { shape: 'ball', x: 0.16, z: 0.26, y: 0, w: 0.035, d: 0.035, h: 0.03, color: 'wheel' },
        { shape: 'cyl', x: 0.16, z: 0.15, y: 0.02, w: 0.03, d: 0.03, h: 0.15, color: 'base' },
        { shape: 'box', x: 0.16, z: 0.16, y: 0.16, w: 0.3, d: 0.28, h: 0.06, color: 'seat', round: 0.7 },
        { shape: 'box', x: 0.16, z: 0.04, y: 0.2, w: 0.28, d: 0.06, h: 0.29, color: 'seat', round: 0.7, tiltU: -8 },
        { shape: 'box', x: 0.02, z: 0.15, y: 0.22, w: 0.035, d: 0.2, h: 0.06, color: 'seat', round: 0.6 },
        { shape: 'box', x: 0.3, z: 0.15, y: 0.22, w: 0.035, d: 0.2, h: 0.06, color: 'seat', round: 0.6 } ] },

    // ── 桌上：二手筆電。螢幕朝坐的人（朝後牆），鏡頭看到上蓋背面
    { id: 'laptop', entry: 'laptop', label: '筆電 · 論壇與週報', on: 'desk', at: { place: 'back', along: 0.06, gap: 1.5 },
      name: '二手筆電', w: 0.3, d: 0.24, h: 0.62,
      colors: { shell: '#8f95a6', key: '#5d6272', screen: '#8fc6e2', sticker: '#f2c94f' },
      parts: [
        { shape: 'box', x: 0.15, z: 0.1, y: 0.42, w: 0.28, d: 0.18, h: 0.016, color: 'shell', round: 0.3 },
        { shape: 'box', x: 0.15, z: 0.09, y: 0.436, w: 0.23, d: 0.11, h: 0.004, color: 'key', round: 0.2 },
        { shape: 'box', x: 0.15, z: 0.195, y: 0.425, w: 0.28, d: 0.014, h: 0.18, color: 'shell', round: 0.25, tiltU: 12 },
        { shape: 'box', x: 0.15, z: 0.187, y: 0.44, w: 0.24, d: 0.004, h: 0.15, color: 'screen', round: 0.2, tiltU: 12 },
        { shape: 'ball', x: 0.15, z: 0.215, y: 0.5, w: 0.035, d: 0.006, h: 0.035, color: 'sticker', tiltU: 12 } ] },

    // ── 桌上：市話
    { id: 'phone', entry: 'phone', label: '電話', on: 'desk', at: { place: 'back', along: 0.46, gap: 1.6 },
      name: '市話', w: 0.18, d: 0.16, h: 0.52,
      colors: { body: '#e8d9b8', hand: '#dccaa4', keys: '#b9a77f', cord: '#cdbb93' },
      parts: [
        { shape: 'box', x: 0.09, z: 0.08, y: 0.42, w: 0.15, d: 0.13, h: 0.04, color: 'body', round: 0.5 },
        { shape: 'box', x: 0.09, z: 0.11, y: 0.452, w: 0.07, d: 0.05, h: 0.008, color: 'keys', round: 0.3, tiltU: 15 },
        { shape: 'cyl', x: 0.09, z: 0.06, y: 0.46, w: 0.17, d: 0.04, h: 0.035, axis: 'u', color: 'hand', round: 0.8 },
        { shape: 'ball', x: 0.015, z: 0.06, y: 0.455, w: 0.05, d: 0.05, h: 0.045, color: 'hand' },
        { shape: 'ball', x: 0.165, z: 0.06, y: 0.455, w: 0.05, d: 0.05, h: 0.045, color: 'hand' } ] }
  ];
  // ── 牆上的氣氛件（deco:true；牆皮和光在 look 裡）：腳邊兩條舊銅管＋右邊一支往上的管、牆頂燈管、左右牆壁燈
  window.OFFICE_L1.push(
    { id: 'pipes', deco: true, wall: true, at: { place: 'back', along: 0, gap: 0 },
      name: '腳邊管線', w: 3.88, d: 0.08, h: 0.68, noShadow: true,
      colors: { pipe: '#d99a62', pipe2: '#97aba3', clip: '#7a6a5e' },
      parts: [
        { shape: 'cyl', axis: 'u', x: 1.94, z: 0.05, y: 0.03, w: 3.88, d: 0.05, h: 0.05, color: 'pipe' },
        { shape: 'cyl', axis: 'u', x: 1.94, z: 0.035, y: 0.09, w: 3.88, d: 0.032, h: 0.032, color: 'pipe2' },
        { shape: 'box', x: 0.5, z: 0.03, y: 0.025, w: 0.02, d: 0.06, h: 0.09, color: 'clip', round: 0.3 },
        { shape: 'box', x: 1.3, z: 0.03, y: 0.025, w: 0.02, d: 0.06, h: 0.09, color: 'clip', round: 0.3 },
        { shape: 'box', x: 2.1, z: 0.03, y: 0.025, w: 0.02, d: 0.06, h: 0.09, color: 'clip', round: 0.3 },
        { shape: 'box', x: 2.9, z: 0.03, y: 0.025, w: 0.02, d: 0.06, h: 0.09, color: 'clip', round: 0.3 },
        { shape: 'cyl', x: 3.72, z: 0.04, y: 0.05, w: 0.036, d: 0.036, h: 0.63, color: 'pipe' },
        { shape: 'ball', x: 3.72, z: 0.04, y: 0.02, w: 0.05, d: 0.05, h: 0.05, color: 'pipe' },
        { shape: 'box', x: 3.72, z: 0.03, y: 0.4, w: 0.06, d: 0.06, h: 0.02, color: 'clip', round: 0.3 } ] },
    { id: 'tube', deco: true, wall: true, at: { place: 'back', along: 1.83, gap: 0 },
      name: '燈管', w: 0.7, d: 0.05, h: 0.68, noShadow: true,
      colors: { fix: '#b9a894', tube: '#fffaea' },
      parts: [
        { shape: 'box', x: 0.35, z: 0.015, y: 0.645, w: 0.7, d: 0.03, h: 0.025, color: 'fix', round: 0.3 },
        { shape: 'cyl', axis: 'u', x: 0.35, z: 0.035, y: 0.622, w: 0.64, d: 0.024, h: 0.024, color: 'tube' } ] },
    { id: 'sconceL', deco: true, wall: true, at: { place: 'leftWall', along: 0.9, gap: 0 },
      name: '壁燈', w: 0.08, d: 0.1, h: 0.55, noShadow: true,
      colors: { brass: '#a88152', glass: '#f6dca6' },
      parts: [
        { shape: 'box', x: 0.04, z: 0.01, y: 0.38, w: 0.06, d: 0.02, h: 0.1, color: 'brass', round: 0.3 },
        { shape: 'cyl', x: 0.04, z: 0.055, y: 0.39, w: 0.07, d: 0.07, h: 0.09, color: 'glass', top: 0.75, round: 0.4 } ] },
    { id: 'sconceR', deco: true, wall: true, at: { place: 'rightWall', along: 0.9, gap: 0 },
      name: '壁燈', w: 0.08, d: 0.1, h: 0.55, noShadow: true,
      colors: { brass: '#a88152', glass: '#f6dca6' },
      parts: [
        { shape: 'box', x: 0.04, z: 0.01, y: 0.38, w: 0.06, d: 0.02, h: 0.1, color: 'brass', round: 0.3 },
        { shape: 'cyl', x: 0.04, z: 0.055, y: 0.39, w: 0.07, d: 0.07, h: 0.09, color: 'glass', top: 0.75, round: 0.4 } ] }
  );
  // ── 門口小地墊（出門）：平鋪在門口內側，不擋路（flat）；點了＝出門
  window.OFFICE_L1.push(
    { id: 'window', deco: true, wall: true, at: { place: 'back', along: 1.1, gap: 0 },
      name: '窗框', w: 0.65, d: 0.07, h: 0.64, noShadow: true,
      colors: { wood: '#c98f5a', sill: '#dba56e' },
      parts: [
        { shape: 'box', x: 0.325, z: 0.016, y: 0.6, w: 0.65, d: 0.032, h: 0.035, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.325, z: 0.03, y: 0.262, w: 0.7, d: 0.06, h: 0.03, color: 'sill', round: 0.3 },
        { shape: 'box', x: 0.018, z: 0.016, y: 0.29, w: 0.036, d: 0.032, h: 0.31, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.632, z: 0.016, y: 0.29, w: 0.036, d: 0.032, h: 0.31, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.325, z: 0.014, y: 0.29, w: 0.022, d: 0.024, h: 0.31, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.325, z: 0.014, y: 0.44, w: 0.58, d: 0.024, h: 0.02, color: 'wood', round: 0.3 } ] }
  );
  // ── 門口小地墊（出門）：平鋪在門口內側，不擋路（flat）；點了＝出門
  window.OFFICE_L1.push(
    { id: 'doormat', entry: 'out', label: '出門', flat: true, at: { place: 'back', along: -0.62, gap: 2.24 },
      name: '門口地墊', w: 0.64, d: 0.34, h: 0.02, noShadow: true,
      colors: { mat: '#7a5a3c', edge: '#5e4330', stripe: '#c9a56e' },
      // 只有一塊薄墊（太薄的方塊疊好幾層，圓角的面會互相透出斜線）；裡面那塊和條紋用貼花畫
      parts: [ { shape: 'box', x: 0.32, z: 0.17, y: 0, w: 0.64, d: 0.34, h: 0.016, color: 'edge', round: 0.1 } ],
      decals: [
        { type: 'patch', plane: 'y', at: 0.017, a: [0.04, 0.6], b: [0.04, 0.3], color: '#7a5a3c', stitch: 'none' },
        { type: 'patch', plane: 'y', at: 0.018, a: [0.1, 0.54], b: [0.1, 0.125], color: '#c9a56e', stitch: 'none' },
        { type: 'patch', plane: 'y', at: 0.018, a: [0.1, 0.54], b: [0.158, 0.183], color: '#c9a56e', stitch: 'none' },
        { type: 'patch', plane: 'y', at: 0.018, a: [0.1, 0.54], b: [0.216, 0.241], color: '#c9a56e', stitch: 'none' } ] }
  );
  // 牆皮＋光（look）：後牆 u＝從左角量（白板 0.22～1.0、軟木板 1.52～2.18、檔案櫃 3.06～3.44）
  window.OFFICE_L1_LOOK = {
    // 白天卡通光：奶油白牆＋淺磚粉腰牆、白色亮邊、淺蜂蜜地板；影子淡、偏藍紫；不打暖色、不壓四角。舊痕照舊，顏色淡一點。
    paint: '#ecdcc2', paintSide: '#e2cfb2', wain: '#cf9883', wainSide: '#c38b77', trim: '#f4e4ca', base: '#b68770',
    // 遮罩（c＝[u 從左角, y 高]）；舊的 peel／stains／cracks（程式生的圈）不用了
    tex: [
      { file: 'peel-01', c: [2.58, 0.45], s: 1.02, edge: '#fbf2df', color: '#d4bd9c' },
      { file: 'peel-04', c: [1.8, 0.45], s: 1.19, edge: '#fbf2df', color: '#d4bd9c' },
      { file: 'peel-05', c: [3.66, 0.52], s: 1.53, edge: '#fbf2df', color: '#d4bd9c' },
      { file: 'peel-06', c: [0.1, 0.58], s: 1.36, edge: '#fbf2df', color: '#d4bd9c' },
      { file: 'peel-06', c: [1.9, 0.17], s: 0.85, edge: '#eebcaa', color: '#f3e3c6' },
      { file: 'stain-01', c: [2.96, 0.45], s: 1.25, color: '#b8966c', op: 0.45 },
      { file: 'stain-02', c: [0.6, 0.55], s: 1.12, color: '#b8966c', op: 0.45 },
      { file: 'crack-02', c: [1.04, 0.5], s: 0.68, color: '#a6856a', op: 0.85 },
      { file: 'crack-03', c: [3.55, 0.36], s: 0.60, color: '#a6856a', op: 0.85 },
      { file: 'grime-01', c: [0.9, 0.13], s: 1.00, color: '#9c6e5c', op: 0.4 },
      { file: 'grime-02', c: [2.9, 0.13], s: 1.00, color: '#9c6e5c', op: 0.4 } ],
    glows: [],   // 不要模糊光暈（會讓畫面糊）
    rim: ['#f9efdf', '#ecdcc4', '#f4e7d2', '#dfcbae'],
    windows: [{ u0: 1.136, u1: 1.714, y0: 0.29, y1: 0.6, sky: ['#8ec9ee', '#c4e6f7', '#eef6ee'], hill: '#b3d6a0', hill2: '#86b77a', water: '#9fd0e6', lamp: '#fff4d0' }],
    floorCol: ['#bd9067', '#cfa57b', '#a27852'],
    // 清楚不糊：牆面細紋、牆角牆腳的漸層暗影都關掉，只留牆頂亮邊和硬邊影子
    finish: { shadow: '#6a5a86', hi: '#fff3e0', texOp: 0, rimTexOp: 0, lipTexOp: 0, corner: 0.22, cornerOp: 0, baseOp: 0, sideFall: 0,
      floorW: 0.12, floorOp: 0, edgeOp: 0.7, outerOp: 0.18, lipBotOp: 0.14,
      floor: { light: '#fff1dc', warm: '#b9764a', tone: 0.03, grain: 0.001, seamOp: 0.45 },   // 木紋小圖幾乎不用、板縫清楚
      cast: { k: 0.5, op: 0.17, softOp: 0, innerOp: 0.3 } },
    warm: 0, vignette: 0
  };
  // 現成家具（os_room_kit.js）：破沙發（左牆、換成舊酒紅）
  window.OFFICE_L1_RF = [
    { id: 'sofa', type: 'sofa', opt: { place: 'leftWall', along: 1.2, edgeK: -0.1, colors: { frame: '#a8424f', seat: '#b9505d', back: '#b04856', leg: '#7a4c34', pillow: '#f0cf98', trim: '#8e3646' } },
      // 補丁（sofa 的 _frame：u 沿牆 0～1.15、v 離牆 0～0.58；扶手寬 0.14 高 0.37、坐墊頂 0.25、靠墊正面 v 0.3）
      decals: [
        { type: 'tex', file: 'wear-01', plane: 'u', at: 1.151, c: [0.4, 0.27], s: 0.77, color: '#f7cfcf', op: 0.35 },
        { type: 'tex', file: 'wear-02', plane: 'y', at: 0.251, c: [0.4, 0.42], s: 0.70, color: '#f7cfcf', op: 0.35 },
        { type: 'patch', plane: 'u', at: 1.152, a: [0.2, 0.36], b: [0.12, 0.24], color: '#c9a77a', stitch: '#f1e2c2', rot: -6 },
        { type: 'patch', plane: 'y', at: 0.252, a: [0.72, 0.86], b: [0.36, 0.48], color: '#8d8a6a', stitch: '#efe2c4', rot: 10 },
        { type: 'patch', plane: 'v', at: 0.302, a: [0.7, 0.82], b: [0.33, 0.42], color: '#b98d63', stitch: '#f1e2c2', rot: 4 } ] }
  ];

  // ================================================================
  // 第 2 級：乾淨牆＋後牆右邊一扇窗、左後角盆栽、新木檔案櫃、
  //   米白保險箱、新書桌（實心側板）、皮革辦公椅、銀色筆電、深灰電話；右邊朝鏡頭的雙人沙發＋圓角地毯＋茶几。
  //   沒舊痕、沒管線燈管；光正常（暖色、壓暗都小）。白板、軟木板、地墊沿用第 1 級那件。
  // ================================================================
  var L1 = {}; window.OFFICE_L1.forEach(function (s) { L1[s.id] = s; });
  function re(id, over) { return Object.assign({}, L1[id], over || {}); }
  var BRASS = '#c9a15c';

  window.OFFICE_L2 = [
    re('whiteboard', { at: { place: 'back', along: 0.8, gap: 0 } }),   // 檔案櫃高到牆頂，白板往右讓開
    re('corkboard', { at: { place: 'back', along: 1.68, gap: 0 } }),
    // ── 窗框（掛牆 deco；玻璃裡的景在 look.windows，u0～u1 要跟這裡對上：along 2.45、寬 0.95）
    { id: 'window', deco: true, wall: true, at: { place: 'back', along: 2.45, gap: 0 },
      name: '窗框', w: 0.95, d: 0.07, h: 0.64, noShadow: true,
      colors: { wood: '#6e3d33', sill: '#7d4a3c' },
      parts: [
        { shape: 'box', x: 0.475, z: 0.016, y: 0.6, w: 0.95, d: 0.032, h: 0.035, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.475, z: 0.03, y: 0.262, w: 1.0, d: 0.06, h: 0.03, color: 'sill', round: 0.3 },
        { shape: 'box', x: 0.018, z: 0.016, y: 0.29, w: 0.036, d: 0.032, h: 0.31, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.932, z: 0.016, y: 0.29, w: 0.036, d: 0.032, h: 0.31, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.33, z: 0.014, y: 0.29, w: 0.022, d: 0.024, h: 0.31, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.62, z: 0.014, y: 0.29, w: 0.022, d: 0.024, h: 0.31, color: 'wood', round: 0.3 } ] },
    // ── 檔案櫃（練習生資料）：同第 1 級三格抽屜，換成新的梅紅木＋銅把手，靠左後、白板左下
    re('filing', { at: { place: 'back', along: 0.3, gap: 0.05 }, name: '木檔案櫃', decals: null,
      colors: { metal: '#6f3c4b', inner: '#4f2b37', handle: BRASS, folder: '#e9c870', folder2: '#9cc0d8', foot: '#3e2430' } }),
    // ── 保險箱（帳本）：米白新款、銅轉盤，檔案櫃右前方
    re('safe', { at: { place: 'back', along: -0.5, gap: 1.05 }, name: '保險箱', decals: null,
      colors: { body: '#d8ccb4', door: '#e5dac4', dial: '#c39a52', inner: '#6b6356', book: '#b85c4e', cash: '#9dc08b', foot: '#5a5048' } }),
    // ── 飲水機：右後角（窗的右邊）
    re('water', { at: { place: 'back', along: 3.52, gap: 0.04 } }),
    // ── 新書桌：同第 1 級的位置；實心側板＋前擋板（有一圈內框）、銅腳套
    { id: 'desk', at: DESK,
      name: '木辦公桌', w: 1.04, d: 0.5, h: 0.42,
      colors: { top: '#9a5f4a', panel: '#7d4636', front: '#86503f', inset: '#93594a', brass: BRASS },
      parts: [
        { shape: 'box', x: 0.045, z: 0.25, y: 0.02, w: 0.05, d: 0.46, h: 0.365, color: 'panel', round: 0.15 },
        { shape: 'box', x: 0.995, z: 0.25, y: 0.02, w: 0.05, d: 0.46, h: 0.365, color: 'panel', round: 0.15 },
        { shape: 'box', x: 0.52, z: 0.455, y: 0.08, w: 0.9, d: 0.025, h: 0.305, color: 'front', round: 0.15 },
        { shape: 'box', x: 0.52, z: 0.47, y: 0.12, w: 0.78, d: 0.006, h: 0.22, color: 'inset', round: 0.12 },
        { shape: 'box', x: 0.045, z: 0.07, y: 0, w: 0.06, d: 0.06, h: 0.022, color: 'brass', round: 0.3 },
        { shape: 'box', x: 0.995, z: 0.07, y: 0, w: 0.06, d: 0.06, h: 0.022, color: 'brass', round: 0.3 },
        { shape: 'box', x: 0.045, z: 0.44, y: 0, w: 0.06, d: 0.06, h: 0.022, color: 'brass', round: 0.3 },
        { shape: 'box', x: 0.995, z: 0.44, y: 0, w: 0.06, d: 0.06, h: 0.022, color: 'brass', round: 0.3 },
        { shape: 'box', x: 0.52, z: 0.25, y: 0.385, w: 1.04, d: 0.5, h: 0.035, color: 'top', round: 0.25 } ] },
    // ── 皮革辦公椅：同第 1 級的椅子，椅背高一點、梅紅皮
    re('chair', { name: '皮革辦公椅', h: 0.58,
      colors: { seat: '#7a3a52', base: '#3f3a44', wheel: '#2a272e' },
      parts: L1.chair.parts.map(function (p, i) { return i === 6 ? Object.assign({}, p, { h: 0.36 }) : p; }) }),
    re('laptop', { name: '筆電', colors: { shell: '#c8cbd2', key: '#8f939c', screen: '#86c0dc', sticker: '#b9bdc6' } }),
    re('phone', { name: '辦公室電話', colors: { body: '#4b4853', hand: '#3a3741', keys: '#9a96a4', cord: '#3a3741' } }),
    // ── 雙人沙發：房間右邊、朝鏡頭（積木）
    { id: 'sofa', at: { place: 'back', along: 1.59, gap: 1.15 },
      name: '梅紅雙人沙發', w: 1.1, d: 0.6, h: 0.5,
      colors: { frame: '#7b3d55', cushion: '#93506a', leg: BRASS },
      parts: [
        { shape: 'cyl', x: 0.08, z: 0.08, y: 0, w: 0.04, d: 0.04, h: 0.07, color: 'leg' },
        { shape: 'cyl', x: 1.02, z: 0.08, y: 0, w: 0.04, d: 0.04, h: 0.07, color: 'leg' },
        { shape: 'cyl', x: 0.08, z: 0.52, y: 0, w: 0.04, d: 0.04, h: 0.07, color: 'leg' },
        { shape: 'cyl', x: 1.02, z: 0.52, y: 0, w: 0.04, d: 0.04, h: 0.07, color: 'leg' },
        { shape: 'box', x: 0.55, z: 0.1, y: 0.06, w: 1.06, d: 0.18, h: 0.44, color: 'frame', round: 0.3 },
        { shape: 'box', x: 0.55, z: 0.4, y: 0.06, w: 0.8, d: 0.4, h: 0.1, color: 'frame', round: 0.3 },
        { shape: 'box', x: 0.08, z: 0.31, y: 0.06, w: 0.16, d: 0.6, h: 0.26, color: 'frame', round: 0.35 },
        { shape: 'box', x: 1.02, z: 0.31, y: 0.06, w: 0.16, d: 0.6, h: 0.26, color: 'frame', round: 0.35 },
        { shape: 'box', x: 0.355, z: 0.41, y: 0.15, w: 0.385, d: 0.4, h: 0.085, color: 'cushion', round: 0.6 },
        { shape: 'box', x: 0.745, z: 0.41, y: 0.15, w: 0.385, d: 0.4, h: 0.085, color: 'cushion', round: 0.6 },
        { shape: 'box', x: 0.355, z: 0.24, y: 0.2, w: 0.385, d: 0.11, h: 0.26, color: 'cushion', round: 0.6 },
        { shape: 'box', x: 0.745, z: 0.24, y: 0.2, w: 0.385, d: 0.11, h: 0.26, color: 'cushion', round: 0.6 } ] },
    // ── 壁燈（左右牆，沿用第 1 級）
    re('sconceL'), re('sconceR'),
    re('doormat')
  ];
  // 現成家具：地毯（沙發底下）、茶几（沙發前）、盆栽（左後角）
  window.OFFICE_L2_RF = [
    { id: 'rug', type: 'livingRug', opt: { at: { x: 1.3, z: 1.18 }, colors: { mat: '#8f7884', edge: '#6b4a5c' } } },
    { id: 'ctable', type: 'coffeeTable', opt: { at: { x: 1.02, z: 0.74 }, remote: false, colors: { wood: '#6e3a2e', top: '#8a4e3c' } } },
    { id: 'plant', type: 'pottedPlant', opt: { at: { x: -1.75, z: 2.62 }, colors: { pot: '#e8dccb', rim: '#efe3d2' } } }
  ];
  window.OFFICE_L2_LOOK = {
    paint: '#efd6c6', paintSide: '#e0c4b2', wain: '#6f3b4f', wainSide: '#603345', trim: '#d1a37e', base: '#4a2433', wainH: 0.22,
    windows: [{ u0: 2.486, u1: 3.364, y0: 0.29, y1: 0.6 }],
    glows: [],
    rim: ['#ecd3c4', '#d9bcaa', '#dcbfad', '#c6a593'],
    floorCol: ['#b98a62', '#cb9f76', '#9c7350'],
    // 清楚不糊（同第 1 級）：沒有模糊光暈、暖色濾層、暗角；牆面細紋和牆角霧影關掉；地板一片片木板＋清楚板縫；硬邊影子
    finish: { shadow: '#5a4a78', hi: '#fff3e8', texOp:0, rimTexOp: 0, lipTexOp: 0, corner: 0.22, cornerOp: 0, baseOp: 0, sideFall: 0,
      floorW: 0.12, floorOp: 0, edgeOp: 0.7,
      floor: { light: '#fff1dc', warm: '#b9764a', tone: 0.03, grain: 0.001, seamOp: 0.45 },
      cast:
            { k: 0.5, op: 0.17, softOp: 0, innerOp: 0.3 } },
    warm: 0, vignette: 0
  };

  // ================================================================
  // 第 3 級：房間放大成 4.8×3.3（內側 x -2.24～2.24、z 0.16～3.14；
  //   後牆長 4.48、側牆長 2.98），深酒紅護牆板＋銅柱、後牆右段到右牆整面落地窗（城市夜景）、牆頂嵌燈、左牆長條壁燈。
  //   家具：左後角盆栽、深色檔案櫃、白板、軟木板、左邊深灰保險箱、中間大辦公桌（兩邊抽屜櫃＋前擋板）、
  //   右後接待台（橢圓）＋電話、右牆盆栽、右前朝鏡頭的直條紋大沙發＋圓地毯＋小茶几、門口地墊。
  //   along 都照 gap 坑算過：左緣 x＝-2.24＋gap＋along、前緣 z＝3.14－gap－d。
  // ================================================================
  var L2 = {}; window.OFFICE_L2.forEach(function (s) { L2[s.id] = s; });
  var COPPER = '#c58a5e';
  // 整件零件往上抬（市話原本放在 0.42 高的桌上，接待台檯面 0.45）
  function lift(parts, dy) { return parts.map(function (p) { return Object.assign({}, p, { y: p.y + dy }); }); }
  // 側牆高度：牆頂從後端 0.68 斜到前端 0.20（makeRoom 的 FRONTH），u＝從後端量
  function sideTop(u) { return 0.68 - 0.48 * u / 2.98; }

  window.OFFICE_L3 = [
    re('whiteboard', { at: { place: 'back', along: 0.85, gap: 0 } }),
    re('corkboard', { at: { place: 'back', along: 2.0, gap: 0 } }),
    // ── 銅柱：後牆左角、落地窗左邊、右角
    { id: 'pillars', deco: true, wall: true, at: { place: 'back', along: 0, gap: 0 },
      name: '銅柱', w: 4.48, d: 0.06, h: 0.68, noShadow: true,
      colors: { cu: '#b7774f', cap: '#d9a37a' },
      parts: [
        { shape: 'box', x: 0.035, z: 0.025, y: 0, w: 0.07, d: 0.05, h: 0.68, color: 'cu', round: 0.4 },
        { shape: 'box', x: 3.09, z: 0.03, y: 0, w: 0.07, d: 0.06, h: 0.68, color: 'cu', round: 0.4 },
        { shape: 'box', x: 4.445, z: 0.025, y: 0, w: 0.07, d: 0.05, h: 0.68, color: 'cu', round: 0.4 } ] },
    // ── 後牆落地窗的框（玻璃裡的景在 look.windows，u 3.12～4.48）
    { id: 'windowB', deco: true, wall: true, at: { place: 'back', along: 3.125, gap: 0 },
      name: '落地窗框', w: 1.32, d: 0.05, h: 0.68, noShadow: true,
      colors: { frame: '#3b2a2e', sill: '#b7774f' },
      parts: [
        { shape: 'box', x: 0.66, z: 0.025, y: 0.018, w: 1.32, d: 0.05, h: 0.027, color: 'sill', round: 0.3 },
        { shape: 'box', x: 0.66, z: 0.016, y: 0.652, w: 1.32, d: 0.032, h: 0.028, color: 'frame', round: 0.3 },
        { shape: 'box', x: 0.445, z: 0.014, y: 0.045, w: 0.022, d: 0.028, h: 0.607, color: 'frame', round: 0.3 },
        { shape: 'box', x: 0.89, z: 0.014, y: 0.045, w: 0.022, d: 0.028, h: 0.607, color: 'frame', round: 0.3 } ] },
    // ── 右牆整面落地窗的框（牆頂是斜的，直框照那一點的牆高）
    //   右牆積木的 x 是從前端往後量（跟左牆相反），所以 x＝u 那根的牆高要用 sideTop(2.98－u)
    { id: 'windowR', deco: true, wall: true, at: { place: 'rightWall', along: 0, gap: 0 },
      name: '右牆落地窗框', w: 2.98, d: 0.05, h: 0.68, noShadow: true,
      colors: { frame: '#3b2a2e', sill: '#b7774f' },
      parts: [{ shape: 'box', x: 1.49, z: 0.025, y: 0.018, w: 2.98, d: 0.05, h: 0.027, color: 'sill', round: 0.3 }].concat(
        [0.6, 1.2, 1.8, 2.4].map(function (u) { return { shape: 'box', x: u, z: 0.014, y: 0.045, w: 0.022, d: 0.028, h: sideTop(2.98 - u) - 0.05, color: 'frame', round: 0.3 }; })) },
    // ── 牆頂嵌燈（後牆左段四盞；光暈在 look.glows）
    { id: 'spots', deco: true, wall: true, at: { place: 'back', along: 0, gap: 0 },
      name: '嵌燈', w: 3.0, d: 0.06, h: 0.68, noShadow: true,
      colors: { can: '#b7774f', glass: '#fff6dc' },
      parts: [].concat.apply([], [0.5, 1.25, 1.95, 2.65].map(function (u) { return [
        { shape: 'cyl', x: u, z: 0.03, y: 0.645, w: 0.055, d: 0.055, h: 0.03, color: 'can' },
        { shape: 'ball', x: u, z: 0.034, y: 0.614, w: 0.046, d: 0.046, h: 0.034, color: 'glass' } ]; })) },
    // ── 左牆兩支長條壁燈（左牆越前面越矮，燈要在牆頂下面）
    { id: 'barL', deco: true, wall: true, at: { place: 'leftWall', along: 0, gap: 0 },
      name: '長條壁燈', w: 2.98, d: 0.05, h: 0.6, noShadow: true,
      colors: { cu: '#b7774f', glass: '#ffeec8' },
      parts: [].concat.apply([], [0.55, 1.3].map(function (u) { return [
        { shape: 'box', x: u, z: 0.01, y: 0.27, w: 0.05, d: 0.02, h: 0.17, color: 'cu', round: 0.4 },
        { shape: 'box', x: u, z: 0.035, y: 0.285, w: 0.03, d: 0.03, h: 0.14, color: 'glass', round: 0.6 } ]; })) },
    // ── 檔案櫃（練習生資料）：深色木、銅把手，白板左邊
    re('filing', { at: { place: 'back', along: 0.3, gap: 0.06 }, name: '深色木檔案櫃', decals: null,
      colors: { metal: '#55263a', inner: '#3a1826', handle: COPPER, folder: '#e9c870', folder2: '#9cc0d8', foot: '#2e1420' } }),
    // ── 保險箱（帳本）：深灰、銅轉盤，房間左邊中段
    re('safe', { at: { place: 'back', along: -1.37, gap: 1.66 }, name: '深灰保險箱', decals: null,
      colors: { body: '#4a4650', door: '#5a5562', dial: COPPER, inner: '#2e2b33', book: '#b85c4e', cash: '#9dc08b', foot: '#2a272e' } }),
    // ── 大辦公桌：中間、朝鏡頭；兩邊抽屜櫃＋中間前擋板，擋板內框和抽屜縫用貼花（不貼薄片，薄片疊面會透線）
    { id: 'desk', at: { place: 'back', along: -0.14, gap: 1.35 },
      name: '主管辦公桌', w: 1.3, d: 0.56, h: 0.42,
      colors: { top: '#8c5a54', panel: '#5a2a3a', front: '#62304a', brass: COPPER },
      parts: [
        { shape: 'box', x: 0.1, z: 0.28, y: 0, w: 0.21, d: 0.53, h: 0.022, color: 'brass', round: 0.2 },
        { shape: 'box', x: 1.2, z: 0.28, y: 0, w: 0.21, d: 0.53, h: 0.022, color: 'brass', round: 0.2 },
        { shape: 'box', x: 0.1, z: 0.28, y: 0.022, w: 0.2, d: 0.52, h: 0.365, color: 'panel', round: 0.15 },
        { shape: 'box', x: 1.2, z: 0.28, y: 0.022, w: 0.2, d: 0.52, h: 0.365, color: 'panel', round: 0.15 },
        { shape: 'box', x: 0.65, z: 0.5, y: 0.08, w: 0.9, d: 0.03, h: 0.307, color: 'front', round: 0.15 },
        { shape: 'box', x: 0.65, z: 0.28, y: 0.387, w: 1.3, d: 0.56, h: 0.035, color: 'top', round: 0.25 } ],
      decals: [
        { type: 'patch', plane: 'v', at: 0.516, a: [0.3, 1.0], b: [0.13, 0.34], color: '#6f3a52', stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.517, a: [0.3, 1.0], b: [0.355, 0.365], color: COPPER, stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.541, a: [0.02, 0.18], b: [0.255, 0.262], color: '#3e1c28', stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.541, a: [0.02, 0.18], b: [0.135, 0.142], color: '#3e1c28', stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.541, a: [1.12, 1.28], b: [0.255, 0.262], color: '#3e1c28', stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.541, a: [1.12, 1.28], b: [0.135, 0.142], color: '#3e1c28', stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.542, a: [0.07, 0.13], b: [0.31, 0.322], color: COPPER, stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.542, a: [0.07, 0.13], b: [0.19, 0.202], color: COPPER, stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.542, a: [0.07, 0.13], b: [0.07, 0.082], color: COPPER, stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.542, a: [1.17, 1.23], b: [0.31, 0.322], color: COPPER, stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.542, a: [1.17, 1.23], b: [0.19, 0.202], color: COPPER, stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.542, a: [1.17, 1.23], b: [0.07, 0.082], color: COPPER, stitch: 'none' } ] },
    // ── 辦公椅：第 2 級那張（高椅背），換酒紅皮；桌子正後面
    Object.assign({}, L2.chair, { at: { place: 'back', along: 0.73, gap: 0.97 }, name: '酒紅皮辦公椅',
      colors: { seat: '#7a2638', base: '#3a3038', wheel: '#241f26' } }),
    re('laptop', { name: '筆電', at: { place: 'back', along: 0.0, gap: 1.49 }, colors: { shell: '#c8cbd2', key: '#8f939c', screen: '#86c0dc', sticker: '#b9bdc6' } }),
    // ── 接待台：右後、橢圓形（積木 cyl 寬深不同＝橢圓）；銅踢腳＋檯面下一圈銅條
    { id: 'reception', at: { place: 'back', along: 2.41, gap: 0.88 },
      name: '接待台', w: 1.1, d: 0.42, h: 0.45,
      colors: { body: '#5e2c3e', top: '#8c5a54', cu: COPPER },
      parts: [
        { shape: 'cyl', x: 0.55, z: 0.21, y: 0, w: 1.04, d: 0.36, h: 0.03, color: 'cu' },
        { shape: 'cyl', x: 0.55, z: 0.21, y: 0.03, w: 1.1, d: 0.42, h: 0.37, color: 'body' },
        { shape: 'cyl', x: 0.55, z: 0.21, y: 0.4, w: 1.13, d: 0.45, h: 0.02, color: 'cu' },
        { shape: 'cyl', x: 0.55, z: 0.21, y: 0.42, w: 1.18, d: 0.5, h: 0.03, color: 'top' } ] },
    // ── 電話：放在接待台右邊（第 1 級那台的零件抬到檯面 0.45）
    re('phone', { name: '接待台電話', on: 'reception', at: { place: 'back', along: 3.04, gap: 0.98 }, parts: lift(L1.phone.parts, 0.03),
      colors: { body: '#2f2a33', hand: '#24212a', keys: COPPER, cord: '#24212a' } }),
    // ── 大沙發：右前、朝鏡頭；椅背六條直條紋（一條一條圓柱靠墊，不是貼在面上的薄片）
    { id: 'sofa', at: { place: 'back', along: 1.3, gap: 1.74 },
      name: '酒紅直條紋沙發', w: 1.3, d: 0.62, h: 0.5,
      colors: { frame: '#6e2436', cushion: '#86304a', roll: '#8a334c', leg: COPPER },
      parts: [
        { shape: 'cyl', x: 0.1, z: 0.1, y: 0, w: 0.04, d: 0.04, h: 0.06, color: 'leg' },
        { shape: 'cyl', x: 1.2, z: 0.1, y: 0, w: 0.04, d: 0.04, h: 0.06, color: 'leg' },
        { shape: 'cyl', x: 0.1, z: 0.54, y: 0, w: 0.04, d: 0.04, h: 0.06, color: 'leg' },
        { shape: 'cyl', x: 1.2, z: 0.54, y: 0, w: 0.04, d: 0.04, h: 0.06, color: 'leg' },
        { shape: 'box', x: 0.65, z: 0.32, y: 0.06, w: 1.26, d: 0.6, h: 0.1, color: 'frame', round: 0.3 },
        { shape: 'box', x: 0.65, z: 0.08, y: 0.06, w: 1.26, d: 0.16, h: 0.16, color: 'frame', round: 0.3 },
        { shape: 'box', x: 0.085, z: 0.31, y: 0.06, w: 0.17, d: 0.6, h: 0.28, color: 'frame', round: 0.8 },
        { shape: 'box', x: 1.215, z: 0.31, y: 0.06, w: 0.17, d: 0.6, h: 0.28, color: 'frame', round: 0.8 },
        { shape: 'box', x: 0.65, z: 0.4, y: 0.16, w: 0.96, d: 0.42, h: 0.085, color: 'cushion', round: 0.6 } ].concat(
        [0, 1, 2, 3, 4, 5].map(function (i) { return { shape: 'box', x: 0.233 + i * 0.1667, z: 0.1, y: 0.15, w: 0.16, d: 0.13, h: 0.33, color: 'roll', round: 0.9 }; })) },
    re('doormat', { at: { place: 'back', along: -0.68, gap: 2.6 } })
  ];
  // 圓地毯（os_room_kit.js 的地毯是圓角方）：外圈銅色、裡面灰紫、一圈細線；平鋪最先畫
  function roundRug(room, opt) {
    var at = opt.at, rx = opt.rx, rz = opt.rz, C = opt.colors, pxm = room.personH / 1.7;
    var ring = function (k, y) { var o = []; for (var i = 0; i < 48; i++) { var a = i / 48 * Math.PI * 2, p = room.project(at.x + Math.cos(a) * rx * k, y, at.z + Math.sin(a) * rz * k); o.push(Math.round(p[0] * 10) / 10 + ' ' + Math.round(p[1] * 10) / 10); } return 'M' + o.join('L') + 'Z'; };
    var g = '<path d="' + ring(1, 0.003) + '" fill="' + C.edge + '" stroke="' + C.line + '" stroke-width="' + Math.max(1, pxm * 0.007).toFixed(1) + '"/>' +
      '<path d="' + ring(0.9, 0.005) + '" fill="' + C.mat + '"/>' +
      '<path d="' + ring(0.8, 0.006) + '" fill="none" stroke="' + C.edge + '" stroke-width="' + Math.max(1, pxm * 0.008).toFixed(1) + '" opacity="0.8"/>';
    return { name: '圓地毯', svg: '<g class="rf-rug" data-furniture="roundRug">' + g + '</g>', footprint: [], depth: window.ROOM_FURNITURE._kit.camDist(room, [at.x, 0, at.z]) + 100, flat: true };
  }
  window.OFFICE_L3_RF = [
    { id: 'rug', make: roundRug, opt: { at: { x: 1.45, z: 0.82 }, rx: 0.78, rz: 0.55, colors: { edge: '#b98262', mat: '#8a6f7d', line: '#6e4a3a' } } },
    { id: 'ctable', type: 'coffeeTable', opt: { at: { x: 0.62, z: 0.45 }, remote: false, colors: { wood: '#5a2a2a', top: '#b98262' } } },
    { id: 'plant', type: 'pottedPlant', opt: { at: { x: -2.06, z: 2.98 }, colors: { pot: '#c99a72', rim: '#d8ad85' } } },
    { id: 'plant-east', type: 'pottedPlant', opt: { at: { x: 2.06, z: 1.6 }, colors: { pot: '#c99a72', rim: '#d8ad85' } } }
  ];
  window.OFFICE_L3_LOOK = {
    paint: '#6b2836', paintSide: '#5e2230', wain: '#4a1824', wainSide: '#40141f', trim: COPPER, base: '#2a0d14', wainH: 0.2, panels: 0.32,
    windows: [{ u0: 3.125, u1: 4.48, y0: 0.045, y1: 0.66, scene: 'city', seed: 3 },
              { wall: 'right', u0: 0, u1: 2.98, y0: 0.045, y1: 0.66, scene: 'city', seed: 8 }],
    cones: [0.5, 1.25, 1.95, 2.65].map(function (u) { return { u: u, y0: 0.63, y1: 0.12, w0: 0.06, w1: 0.5, color: '#ffb35a', op: 0.55 }; }),
    glows: [{ at: [-1.74, 0.62, 3.12], r: 0.14, color: '#ffc46e', op: 0.8 }, { at: [-0.99, 0.62, 3.12], r: 0.14, color: '#ffc46e', op: 0.8 },
            { at: [-0.29, 0.62, 3.12], r: 0.14, color: '#ffc46e', op: 0.8 }, { at: [0.41, 0.62, 3.12], r: 0.14, color: '#ffc46e', op: 0.8 },
            { at: [-2.22, 0.36, 2.59], r: 0.28, flat: 1.5, color: '#ffae4a', op: 0.7 }, { at: [-2.22, 0.36, 1.84], r: 0.28, flat: 1.5, color: '#ffae4a', op: 0.7 }],
    rim: ['#c48a62', '#a8704e', '#b37b57', '#94603f'],
    floorCol: ['#9a6a48', '#ad7c57', '#7d5338'],
    // 清楚不糊（同第 1 級）：沒有模糊光暈、暖色濾層、暗角；牆面細紋和牆角霧影關掉；地板一片片木板＋清楚板縫；硬邊影子
    finish: { shadow: '#3a2040', hi: '#ffd9b0', texOp:0, rimTexOp: 0, lipTexOp: 0, corner: 0.22, cornerOp: 0, baseOp: 0, sideFall: 0,
      floorW: 0.12, floorOp: 0, edgeOp: 0.7,
      floor: { light: '#fff1dc', warm: '#b9764a', tone: 0.03, grain: 0.001, seamOp: 0.45 },
      cast: { k: 0.5, op: 0.17, softOp: 0, innerOp: 0.3 } },
    warm: 0, vignette: 0
  };

  // 各級一覽：room＝房間大小（沒寫＝4.2×3.0）、people＝小人站哪
  window.OFFICE_LV = {
    1: { room: { floor: 'oak' }, bg: '#d6c3a8', edgeK: -0.48, blocks: window.OFFICE_L1, rf: window.OFFICE_L1_RF, look: window.OFFICE_L1_LOOK, people: [{ x: 0.78, z: 0.95 }] },
    2: { room: { floor: 'oak' }, bg: '#dcc8b8', edgeK: -0.48, blocks: window.OFFICE_L2, rf: window.OFFICE_L2_RF, look: window.OFFICE_L2_LOOK, people: [{ x: 0.42, z: 0.5 }] },
    3: { room: { w: 4.8, d: 3.3, floor: 'oak' }, bg: '#cdb39c', edgeK: -0.48, blocks: window.OFFICE_L3, rf: window.OFFICE_L3_RF, look: window.OFFICE_L3_LOOK, people: [{ x: 0.4, z: 1.0 }] }
  };
})();

// ----------------------------------------------------------------
// [檔案段] 練習室（OFFICE_LV.rehearsal）
// 跟辦公室同一套：積木清單 JSON 格式、牆皮和光走 look，由畫房間的那一層呼叫（?lv=rehearsal 對應這間）。
// 要排在辦公室那段之後（飲水機、壁燈、門口地墊借辦公室那幾件）。
// 房間 4.8×3.3（內側 x -2.24～2.24、z 0.16 前～3.14 後；後牆長 4.48、側牆長 2.98）。
// 靠後牆的 gap 也會往 +x 推：左緣 x＝-2.24＋gap＋along。
// 中間地板（大約 x -1.4～1.2、z 0.5～2.5）不放東西，留給五個人站位跳舞。
// ----------------------------------------------------------------
(function () {
  'use strict';
  var L1 = {}; (window.OFFICE_L1 || []).forEach(function (s) { L1[s.id] = s; });
  var L3 = {}; (window.OFFICE_L3 || []).forEach(function (s) { L3[s.id] = s; });
  function re(src, over) { return Object.assign({}, src, over || {}); }
  var CU = '#c58a5e', ROSE = '#8e5a64', DARK = '#4a2630';
  var MIR = { u0: 0.83, u1: 3.63, y0: 0.06, y1: 0.5 };          // 鏡牆（後牆中間，三片）
  var SPOT = [1.3, 2.23, 3.17];                                  // 軌道燈三盞（對著三片鏡子中間）

  // 音響：深酒紅木箱、正面一顆大喇叭＋一顆高音、四角銅護角；stack＝照零件順序疊（喇叭圈只差 1 公分厚，不疊會一節一節）
  function speaker(id, along, rot) {
    return { id: id, entry: 'music', label: '音響 · 放歌', at: { place: 'back', along: along, gap: 0.06 },
      stack: true, name: '落地音響', w: 0.3, d: 0.26, h: 0.4,
      colors: { box: '#4a2630', ring: CU, cone: '#2a1a20', cap: '#5a3a42', tw: '#3a262c' },
      parts: [
        { shape: 'box', x: 0.15, z: 0.13, y: 0, w: 0.3, d: 0.26, h: 0.4, color: 'box', round: 0.15, rotY: rot },
        { shape: 'cyl', axis: 'v', x: 0.15, z: 0.265, y: 0.06, w: 0.21, d: 0.012, h: 0.21, color: 'ring', rotY: rot },
        { shape: 'cyl', axis: 'v', x: 0.15, z: 0.275, y: 0.075, w: 0.18, d: 0.012, h: 0.18, color: 'cone', top: 0.7, rotY: rot },
        { shape: 'ball', x: 0.15, z: 0.282, y: 0.14, w: 0.05, d: 0.02, h: 0.05, color: 'cap', rotY: rot },
        { shape: 'cyl', axis: 'v', x: 0.15, z: 0.265, y: 0.29, w: 0.08, d: 0.012, h: 0.08, color: 'ring', rotY: rot },
        { shape: 'cyl', axis: 'v', x: 0.15, z: 0.275, y: 0.3, w: 0.06, d: 0.012, h: 0.06, color: 'tw', rotY: rot } ] };
  }

  var BLOCKS = [
    // ── 鏡牆的框（鏡面本身在 look.windows 的 mirror）：銅框四邊＋兩根分隔
    { id: 'mirror', entry: 'practice', label: '鏡子 · 練舞', wall: true, deco: true, at: { place: 'back', along: MIR.u0 - 0.02, gap: 0 },
      name: '鏡牆框', w: 2.84, d: 0.04, h: 0.5, noShadow: true,
      colors: { cu: CU },
      parts: [
        { shape: 'box', x: 1.42, z: 0.018, y: MIR.y0 - 0.02, w: 2.84, d: 0.036, h: 0.022, color: 'cu', round: 0.3 },
        { shape: 'box', x: 1.42, z: 0.016, y: MIR.y1, w: 2.84, d: 0.032, h: 0.02, color: 'cu', round: 0.3 },
        { shape: 'box', x: 0.01, z: 0.016, y: MIR.y0, w: 0.02, d: 0.032, h: MIR.y1 - MIR.y0, color: 'cu', round: 0.3 },
        { shape: 'box', x: 2.83, z: 0.016, y: MIR.y0, w: 0.02, d: 0.032, h: MIR.y1 - MIR.y0, color: 'cu', round: 0.3 },
        { shape: 'box', x: 0.953, z: 0.012, y: MIR.y0, w: 0.012, d: 0.024, h: MIR.y1 - MIR.y0, color: 'cu', round: 0.3 },
        { shape: 'box', x: 1.887, z: 0.012, y: MIR.y0, w: 0.012, d: 0.024, h: MIR.y1 - MIR.y0, color: 'cu', round: 0.3 } ] },
    // ── 後牆兩個角的圓柱（玫瑰色、上下銅環）
    { id: 'pillars', deco: true, wall: true, at: { place: 'back', along: 0, gap: 0 },
      name: '角柱', w: 4.48, d: 0.1, h: 0.68, noShadow: true,
      colors: { col: '#9a6670', cu: CU },
      parts: [].concat.apply([], [0.05, 4.43].map(function (x) { return [
        { shape: 'cyl', x: x, z: 0.05, y: 0, w: 0.1, d: 0.1, h: 0.68, color: 'col' },
        { shape: 'cyl', x: x, z: 0.05, y: 0, w: 0.115, d: 0.115, h: 0.03, color: 'cu' },
        { shape: 'cyl', x: x, z: 0.05, y: 0.645, w: 0.115, d: 0.115, h: 0.035, color: 'cu' } ]; })) },
    // ── 牆頂軌道燈：一條銅軌＋三盞往下照鏡子的燈（光束在 look.cones）
    { id: 'track', deco: true, wall: true, at: { place: 'back', along: 0, gap: 0 },
      name: '軌道燈', w: 4.48, d: 0.1, h: 0.68, noShadow: true,
      colors: { rail: '#6a4a3e', can: '#3a2a2c', glass: '#fff3d6' },
      parts: [{ shape: 'cyl', axis: 'u', x: 2.25, z: 0.03, y: 0.655, w: 2.9, d: 0.022, h: 0.022, color: 'rail' }].concat(
        [].concat.apply([], SPOT.map(function (u) { return [
          { shape: 'box', x: u, z: 0.045, y: 0.62, w: 0.012, d: 0.012, h: 0.04, color: 'rail', round: 0.3 },
          { shape: 'cyl', x: u, z: 0.06, y: 0.575, w: 0.06, d: 0.06, h: 0.055, color: 'can', top: 0.75 },
          { shape: 'ball', x: u, z: 0.06, y: 0.565, w: 0.05, d: 0.05, h: 0.022, color: 'glass' } ]; }))),
      decals: [{ type: 'line', p: [[0.82, 0.038, 0.664], [3.68, 0.038, 0.664]], color: '#ffdcb4', w: 1.1, op: 0.75 }] },
    // ── 壁燈：後牆兩角各一盞＋左右牆各一盞（辦公室第 1 級那款）
    re(L1.sconceL, { id: 'sconceBL', at: { place: 'back', along: 0.14, gap: 0 } }),
    re(L1.sconceL, { id: 'sconceBR', at: { place: 'back', along: 4.26, gap: 0 } }),
    re(L1.sconceL, { id: 'sconceL', at: { place: 'leftWall', along: 1.0, gap: 0 } }),
    re(L1.sconceR, { id: 'sconceR', at: { place: 'rightWall', along: 1.0, gap: 0 } }),
    // ── 兩台音響：靠後牆、鏡子兩邊，各往中間轉一點
    speaker('speakerL', 0.38, -12),
    speaker('speakerR', 3.64, 12),
    // ── 麥克風架：左邊中段；三腳平攤在地上＋直桿＋往前斜的麥克風
    { id: 'mic', entry: 'vocal', label: '麥克風 · 開嗓', at: { place: 'back', along: -0.83, gap: 1.1 },
      name: '麥克風架', w: 0.3, d: 0.3, h: 0.6,
      colors: { metal: '#2c2428', mic: '#4a4048', grill: '#b9b2b6', cu: CU },
      parts: [
        // 三支腳各從中心往外一半長（rotY 是繞零件自己的中心轉，所以中心要先挪出去）
        { shape: 'box', x: 0.15, z: 0.08, y: 0.005, w: 0.016, d: 0.14, h: 0.014, color: 'metal', round: 0.5 },
        { shape: 'box', x: 0.2106, z: 0.185, y: 0.005, w: 0.016, d: 0.14, h: 0.014, color: 'metal', round: 0.5, rotY: 60 },
        { shape: 'box', x: 0.0894, z: 0.185, y: 0.005, w: 0.016, d: 0.14, h: 0.014, color: 'metal', round: 0.5, rotY: -60 },
        { shape: 'cyl', x: 0.15, z: 0.15, y: 0.01, w: 0.04, d: 0.04, h: 0.04, color: 'cu' },
        { shape: 'cyl', x: 0.15, z: 0.15, y: 0.05, w: 0.016, d: 0.016, h: 0.48, color: 'metal' },
        { shape: 'cyl', x: 0.15, z: 0.15, y: 0.5, w: 0.026, d: 0.026, h: 0.02, color: 'cu' },
        { shape: 'cyl', x: 0.15, z: 0.17, y: 0.52, w: 0.03, d: 0.03, h: 0.07, color: 'mic', top: 1.3, tiltU: 30 },
        { shape: 'ball', x: 0.15, z: 0.195, y: 0.585, w: 0.045, d: 0.045, h: 0.045, color: 'grill' } ],
      decals: [{ type: 'line', p: [[0.146, 0.158, 0.07], [0.146, 0.158, 0.49]], color: '#efe6ec', w: 1.1, op: 0.8 }] },
    // ── 器材箱：右後；酒紅箱身＋上蓋、四角銅護角、正面兩個銅扣、底下四顆輪子（銅邊條用貼花）
    { id: 'case', at: { place: 'back', along: 3.08, gap: 0.66 },
      name: '器材箱', w: 0.52, d: 0.34, h: 0.36,
      colors: { body: '#5e2c3e', lid: '#6e3448', cu: CU, wheel: '#2a2228' },
      parts: [
        { shape: 'cyl', axis: 'v', x: 0.06, z: 0.05, y: 0, w: 0.05, d: 0.03, h: 0.05, color: 'wheel' },
        { shape: 'cyl', axis: 'v', x: 0.46, z: 0.05, y: 0, w: 0.05, d: 0.03, h: 0.05, color: 'wheel' },
        { shape: 'cyl', axis: 'v', x: 0.06, z: 0.29, y: 0, w: 0.05, d: 0.03, h: 0.05, color: 'wheel' },
        { shape: 'cyl', axis: 'v', x: 0.46, z: 0.29, y: 0, w: 0.05, d: 0.03, h: 0.05, color: 'wheel' },
        { shape: 'box', x: 0.26, z: 0.17, y: 0.045, w: 0.52, d: 0.34, h: 0.24, color: 'body', round: 0.12 },
        { shape: 'box', x: 0.26, z: 0.17, y: 0.285, w: 0.52, d: 0.34, h: 0.075, color: 'lid', round: 0.2 },
        { shape: 'box', x: 0.15, z: 0.35, y: 0.26, w: 0.05, d: 0.025, h: 0.05, color: 'cu', round: 0.3 },
        { shape: 'box', x: 0.37, z: 0.35, y: 0.26, w: 0.05, d: 0.025, h: 0.05, color: 'cu', round: 0.3 } ],
      decals: [
        { type: 'patch', plane: 'v', at: 0.341, a: [0, 0.52], b: [0.275, 0.29], color: CU, stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.341, a: [0, 0.05], b: [0.05, 0.36], color: CU, stitch: 'none' },
        { type: 'patch', plane: 'v', at: 0.341, a: [0.47, 0.52], b: [0.05, 0.36], color: CU, stitch: 'none' },
        { type: 'patch', plane: 'u', at: 0.521, a: [0, 0.34], b: [0.275, 0.29], color: CU, stitch: 'none' },
        { type: 'patch', plane: 'y', at: 0.361, a: [0.02, 0.5], b: [0.02, 0.32], color: '#7a3a50', stitch: 'none' } ] },
    // ── 飲水機：右牆邊（辦公室那台換香檳色機身）
    re(L1.water, { id: 'water', entry: 'water', label: '飲水機 · 喝水', at: { place: 'back', along: 3.12, gap: 1.1 },
      colors: Object.assign({}, L1.water.colors, { body: '#e6d6c4' }) }),
    // ── 長凳：右前、長邊朝鏡頭；木腳＋木框＋粉玫瑰坐墊
    { id: 'bench', entry: 'rest', label: '長凳 · 休息', at: { place: 'back', along: 1.8, gap: 1.76 },
      name: '長凳', w: 0.8, d: 0.24, h: 0.27,
      seats: [{ x: 0.22 }, { x: 0.58 }],   // 兩個坐位（沿長邊的 x）；呼叫端照這個算站位／屁股點，臉朝鏡頭坐
      colors: { wood: '#8a5a3c', cushion: '#b9737f', piping: '#9a5a66' },
      parts: [
        { shape: 'box', x: 0.05, z: 0.04, y: 0, w: 0.035, d: 0.035, h: 0.2, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.75, z: 0.04, y: 0, w: 0.035, d: 0.035, h: 0.2, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.05, z: 0.2, y: 0, w: 0.035, d: 0.035, h: 0.2, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.75, z: 0.2, y: 0, w: 0.035, d: 0.035, h: 0.2, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.4, z: 0.12, y: 0.06, w: 0.72, d: 0.18, h: 0.02, color: 'wood', round: 0.3 },
        { shape: 'box', x: 0.4, z: 0.12, y: 0.2, w: 0.8, d: 0.24, h: 0.025, color: 'wood', round: 0.25 },
        { shape: 'box', x: 0.4, z: 0.12, y: 0.225, w: 0.78, d: 0.23, h: 0.045, color: 'cushion', round: 0.6 } ],
      decals: [
        { type: 'grain', tile: 'fabric', plane: 'y', at: 0.27, a: [0.05, 0.75], b: [0.03, 0.21], op: 0.3, size: 40 },
        { type: 'grain', tile: 'fabric', plane: 'v', at: 0.236, a: [0.05, 0.75], b: [0.232, 0.262], op: 0.28, size: 40 } ] },
    // ── 門口小地墊（出門）：前面門口正中間（辦公室第 3 級同一塊、同大小房間）
    re(L3.doormat, { id: 'doormat' })
  ];

  var LOOK = {
    paint: ROSE, paintSide: '#7f4f59', wain: '#6e3f49', wainSide: '#623843', trim: CU, base: '#3e2228', wainH: 0.05,
    windows: [{ u0: MIR.u0, u1: MIR.u1, y0: MIR.y0, y1: MIR.y1, scene: 'mirror', lights: SPOT, colors: { floor: '#b4804f', floor2: '#c99961' } }],
    slats: [{ u0: 0.2, u1: 0.74, y0: 0.06, y1: 0.62 }, { u0: 3.74, u1: 4.28, y0: 0.06, y1: 0.62 },
            { wall: 'left', u0: 0.15, u1: 0.75, y0: 0.06, y1: 0.55 }, { wall: 'right', u0: 0.15, u1: 0.75, y0: 0.06, y1: 0.55 }],
    cones: SPOT.map(function (u) { return { u: u, y0: 0.57, y1: 0.06, w0: 0.08, w1: 0.6, color: '#ffc98a', op: 0.4 }; }),
    glows: [
      { at: [-2.1, 0.43, 3.1], r: 0.25, color: '#ffd28a', op: 0.55 }, { at: [2.02, 0.43, 3.1], r: 0.25, color: '#ffd28a', op: 0.55 },
      { at: [-2.22, 0.43, 2.14], r: 0.25, flat: 1.4, color: '#ffd28a', op: 0.55 }, { at: [2.22, 0.43, 2.14], r: 0.25, flat: 1.4, color: '#ffd28a', op: 0.55 }],
    rim: ['#b98088', '#a06a73', '#a87079', '#8e5a63'],
    // 牆面質感（OFFICE_WALLS 的 look.finish）：細紋小圖＋牆角牆腳偏深紫紅的軟暗影＋牆頂亮邊；只有練習室開
    // 清楚不糊：牆角／牆腳／側牆漸暗／地上牆腳那圈的霧影關掉、投影外圈那層軟影關掉；牆面細紋、木板、硬邊投影＋接觸陰影留著
    finish: { shadow: '#3d1830', hi: '#ffe6ea', cornerOp:0, baseOp: 0, sideFall: 0, floorW: 0.13, floorOp: 0,
      floor: { light: '#fff1d6', warm: '#a4471c', tone: 0.05, grain: 0.32, seamOp: 0.45 },   // 木板一片片深淺＋木紋小圖；板縫清楚
      cast: { k: 0.55, op: 0.24, softOp: 0, innerOp: 0.3 } },
    warm: 0, vignette: 0
  };

  // 坐長凳＝共用坐下段（RF.actionSeat／installAction 的 sit、land），時間軸同廚房那份 sitChair（餐椅），
  // 差在：正面坐（臉朝鏡頭）、手放大腿（沒有 hands→不伸上桌）、沒有 move（走過去由呼叫端自己走到站位）。
  // 這支不依賴 os_room_kit_kitchen.js，所以在這裡宣告；坐好循環段 [.36, .72]、站起來從 .78 播到底。
  var RF = window.ROOM_FURNITURE;
  if (RF && RF.ACTIONS && !RF.ACTIONS.sitBench) RF.ACTIONS.sitBench = { name: '坐長凳', len: 7.0, view: 'front', stay: [.36, .72], up: .78,
    keys: [{ t: 0 }, { t: .3 }, { t: .36, head: { rot: -3 } }, { t: .72, head: { rot: -3 } }, { t: .78 }, { t: 1 }],
    sit: [{ t: 0, v: 0 }, { t: .16, v: 0 }, { t: .25, v: 1 }, { t: .8, v: 1 }, { t: .88, v: 0 }, { t: 1, v: 0 }],
    land: [.25, .3] };

  // 📱 坐著滑手機（正面，12-13）：坐下、坐好繞的那段、站起來全照 sitBench（同一條 sit／land／stay／up，benchAt 照 sitBench 算時間）；
  //   只多兩件：坐好後兩隻拳頭捧在胸口（keys 的 fists，拳頭 dx／dy 從坐姿那格算，同定點舞的寫法；舉到下巴會整片蓋住嘴）、頭低下來看手機、拇指那隻上下點，
  //   phone＝這段時間在兩拳中間畫手機（os_room_acts 的 phoneFront）。表情照床上滑手機那套（calm／happy／beam）。
  if (RF && RF.ACTIONS && !RF.ACTIONS.benchPhone) RF.ACTIONS.benchPhone = { name: '坐著滑手機', len: 7.0, view: 'front', stay: [.36, .72], up: .78,
    keys: [{ t: 0 }, { t: .3 },
      { t: .36, body: { rot: 0, dy: 1 }, head: { rot: -11, dy: 7 }, fists: [{ dx: 44, dy: -13 }, { dx: -44, dy: -13 }], expr: 'calm' },
      { t: .45, body: { rot: 0, dy: 1 }, head: { rot: -10, dy: 7 }, fists: [{ dx: 44, dy: -13 }, { dx: -44, dy: -16 }], expr: 'happy' },
      { t: .54, body: { rot: 0, dy: 1 }, head: { rot: -12, dy: 8 }, fists: [{ dx: 44, dy: -13 }, { dx: -44, dy: -13 }], expr: 'happy' },
      { t: .63, body: { rot: 0, dy: 1 }, head: { rot: -9, dy: 6 }, fists: [{ dx: 44, dy: -13 }, { dx: -44, dy: -16 }], expr: 'beam' },
      { t: .72, body: { rot: 0, dy: 1 }, head: { rot: -11, dy: 7 }, fists: [{ dx: 44, dy: -13 }, { dx: -44, dy: -13 }], expr: 'calm' },
      { t: .78 }, { t: 1 }],
    sit: [{ t: 0, v: 0 }, { t: .16, v: 0 }, { t: .25, v: 1 }, { t: .8, v: 1 }, { t: .88, v: 0 }, { t: 1, v: 0 }],
    land: [.25, .3], phone: [.35, .74] };

  // 定點舞第 1 批（原地跳、不走位）：一圈 4 拍、120 BPM＝2 秒。每拍身體往下彈（膝蓋微彎）再回來，
  //   兩個拳頭在胸前一上一下、每拍換手；身體、頭跟著每兩拍左右小晃。用 installAction 的 keys（body/head dy、rot，fists dx/dy/rot）。
  //   拳頭的 dx/dy 是從站著那格（正面 x 100／280、y 318）算：clap 拍手時兩拳在 x 157／223、y 260＝胸前。
  if (RF && RF.ACTIONS && !RF.ACTIONS.dance1) RF.ACTIONS.dance1 = (function () {
    var BEAT = 0.25, DOWN = 7, keys = [];
    // 頭很大：拳頭太高（dy -70）會蓋到嘴，上面那隻停在下巴下面、下面那隻在肚子前；往下彈時拳頭跟著身體一起下去
    var hi = { dx: 46, dy: -40, rot: 10 }, lo = { dx: 42, dy: -8, rot: -6 };
    var f = function (o, s) { return { dx: o.dx * s, dy: o.dy + DOWN, rot: o.rot * s }; };
    for (var i = 0; i <= 4; i++) {
      var odd = i % 2, sw = odd ? 2 : -2;
      keys.push({ t: i * BEAT, body: { dy: DOWN, rot: sw }, head: { dy: DOWN, rot: -sw * 1.5 },
        fists: odd ? [f(lo, 1), f(hi, -1)] : [f(hi, 1), f(lo, -1)] });
      if (i < 4) keys.push({ t: i * BEAT + BEAT * 0.5, body: { dy: -1, rot: 0 }, head: { dy: -1, rot: 0 },
        fists: [{ dx: 44, dy: -25, rot: 2 }, { dx: -44, dy: -25, rot: -2 }] });
    }
    return { name: '定點舞・彈拳', len: 2.0, view: 'front', bpm: 120, beats: 4, keys: keys };
  })();

  // 定點舞第 2 批：一圈 8 拍、120 BPM＝4 秒。前 4 拍＝胸前拍手（每拍兩拳合到中間、往下彈），
  //   後 4 拍＝單手往斜上指（頭旁邊），另一隻收在腰邊，每拍換手、身體頭往舉手那邊歪。
  //   頭尾那格跟第 1 批第一格同一個姿勢，兩批接著跳才不會跳格。
  if (RF && RF.ACTIONS && !RF.ACTIONS.dance2) RF.ACTIONS.dance2 = (function () {
    var BEAT = 1 / 8, DOWN = 7, k0 = RF.ACTIONS.dance1.keys[0], keys = [{ t: 0, body: k0.body, head: k0.head, fists: k0.fists }];
    var C = function (dx, dy, rot) { return [{ dx: dx, dy: dy, rot: rot }, { dx: -dx, dy: dy, rot: -rot }]; };
    for (var i = 0; i < 4; i++) {   // 拍手：拍點兩拳在中間碰到，半拍打開
      keys.push({ t: i * BEAT + BEAT * 0.35, body: { dy: DOWN }, head: { dy: DOWN, rot: i % 2 ? 3 : -3 }, fists: C(72, -42 + DOWN, 18) });
      keys.push({ t: i * BEAT + BEAT * 0.8, body: { dy: -1 }, head: { dy: -1 }, fists: C(34, -30, 4) });
    }
    // 指天：舉手那隻到頭旁邊斜上（站著那格 y 318 → 約 y 63，頭頂斜上；-198 只到耳朵旁），另一隻收到腰邊；fists[0]＝畫面左手
    var up = { dx: -48, dy: -255, rot: -35 }, hip = { dx: 24, dy: -6, rot: 0 };
    var P = function (left, d) {
      var a = left ? [up, hip] : [hip, up];
      return a.map(function (o, j) { var s = j ? -1 : 1; return { dx: o.dx * s, dy: o.dy + d, rot: o.rot * s }; });
    };
    for (var j = 0; j < 4; j++) {
      var L = j % 2 === 0, lean = L ? -4 : 4;
      keys.push({ t: 0.5 + j * BEAT + BEAT * 0.3, body: { dy: DOWN, rot: lean }, head: { dy: DOWN, rot: lean * 1.5 }, fists: P(L, DOWN) });
      keys.push({ t: 0.5 + j * BEAT + BEAT * 0.75, body: { dy: 0, rot: lean * 0.5 }, head: { dy: 0, rot: lean }, fists: P(L, 0) });
    }
    keys.push({ t: 1, body: k0.body, head: k0.head, fists: k0.fists });
    return { name: '定點舞・拍手指天', len: 4.0, view: 'front', bpm: 120, beats: 8, keys: keys };
  })();

  // 定點舞第 3 批：一圈 8 拍 4 秒。前 4 拍＝交叉：拍點兩手在胸前交叉成 X、一隻腳踩到另一隻前面（每拍換腳），半拍兩手往兩邊打開；
  //   後 4 拍＝抬腳：拍點抬一隻腳（膝蓋往上）、另一邊的拳頭往下打到那隻膝蓋前，另一手甩到旁邊，半拍放下往下彈。
  //   動腳要 feet:true（installAction 才會讀 keys 的 feet[i].dx/dy；feet[0]＝畫面左腳）。頭尾＝dance1 第一格、腳放平。
  if (RF && RF.ACTIONS && !RF.ACTIONS.dance3) RF.ACTIONS.dance3 = (function () {
    var BEAT = 1 / 8, DOWN = 7, CROSS = 24, LIFT = 18, KICK = 26, k0 = RF.ACTIONS.dance1.keys[0], F0 = [{ dx: 0, dy: 0 }, { dx: 0, dy: 0 }];
    var keys = [{ t: 0, body: k0.body, head: k0.head, fists: k0.fists, feet: F0 }];
    var M2 = function (a, b) { return [a, { dx: -b.dx, dy: b.dy, rot: -b.rot }]; };   // 第二隻照第一隻左右翻
    var X = M2({ dx: 100, dy: -54 + DOWN, rot: 36 }, { dx: 100, dy: -34 + DOWN, rot: 36 });   // 交叉：畫面左拳跑到右邊、右拳到左邊，一高一低斜著疊（同高會疊成一團、看不出交叉）
    var OPEN = M2({ dx: -34, dy: -66, rot: -22 }, { dx: -34, dy: -66, rot: -22 });
    for (var i = 0; i < 4; i++) {
      var ft = i % 2 ? [{ dx: 0, dy: 0 }, { dx: -CROSS, dy: 2 }] : [{ dx: CROSS, dy: 2 }, { dx: 0, dy: 0 }];
      keys.push({ t: i * BEAT + BEAT * 0.35, body: { dy: DOWN, rot: i % 2 ? 2 : -2 }, head: { dy: DOWN, rot: i % 2 ? -3 : 3 }, fists: X, feet: ft });
      keys.push({ t: i * BEAT + BEAT * 0.8, body: { dy: -1 }, head: { dy: -1 }, fists: OPEN, feet: F0 });
    }
    for (var j = 0; j < 4; j++) {
      var Lf = j % 2 === 0, s = Lf ? 1 : -1;   // Lf＝抬畫面左腳；拳頭用另一邊那隻往下打到左膝前
      var lift = Lf ? [{ dx: -KICK, dy: -LIFT }, { dx: 0, dy: 0 }] : [{ dx: 0, dy: 0 }, { dx: KICK, dy: -LIFT }];   // 往外側斜上踢：腳往正上抬會躲進褲子後面看不見
      var punch = { dx: -82 * s, dy: -16, rot: -20 * s }, fling = { dx: -36 * s, dy: -92, rot: -30 * s };   // punch＝另一邊那隻（往這隻膝蓋，停在大腿高；再低會蓋住抬起來的腳），fling＝同邊那隻甩到外上
      var fs = Lf ? [fling, punch] : [punch, fling];
      keys.push({ t: 0.5 + j * BEAT + BEAT * 0.35, body: { dy: -3, rot: -3 * s }, head: { dy: -3, rot: -4 * s }, fists: fs, feet: lift });
      keys.push({ t: 0.5 + j * BEAT + BEAT * 0.85, body: { dy: DOWN }, head: { dy: DOWN }, fists: [{ dx: 40, dy: -30 + DOWN, rot: 0 }, { dx: -40, dy: -30 + DOWN, rot: 0 }], feet: F0 });
    }
    keys.push({ t: 1, body: k0.body, head: k0.head, fists: k0.fists, feet: F0 });
    return { name: '定點舞・交叉抬腳', len: 4.0, view: 'front', bpm: 120, beats: 8, feet: true, keys: keys };
  })();

  var SHOW_V = [[-0.85, 1.55], [-0.1, 1.0], [0.65, 1.55], [-1.5, 2.1], [1.3, 2.1]];
  window.OFFICE_LV = window.OFFICE_LV || {};
  window.OFFICE_LV.rehearsal = { room: { w: 4.8, d: 3.3, floor: 'oak' }, bg: '#d9c0bd', edgeK: -0.48, blocks: BLOCKS, rf: [], look: LOOK,
    // 第 1 位用 cast 第一位（同辦公室）；其他幾位寫 cast＝rt.cast() 的 id
    people: [{ x: -0.1, z: 1.4 }, { x: -1.15, z: 0.75, cast: 'traveler-man' }, { x: 0.95, z: 0.7, cast: 'fashion-man' },
             { x: -0.75, z: 2.35, cast: 'street-man' }, { x: 0.85, z: 2.2, cast: 'student-boy' }],
    // 點鏡子＝照這份走位檔（格式見 os_room_dance.js）走位、跳舞；再點＝停。to 照 people 順序。
    // 示範：V 字（第 2 位站最前中間）跳第 1 套 → 一橫排跳第 2 套 → 倒 V（第 2 位站最後）跳第 3 套 → 回 V 跳第 1 套 → 換 C 位跳第 2 套 → 轉回 V 字從頭重複（loop 0：換過格子的人直接回原位，接一橫排會有人斜穿整間）
    show: { bpm: 120, loop: 0, steps: [
      { walk: 6, to: SHOW_V, dance: 'dance1', beats: 8 },
      { walk: 4, to: [[-0.75, 1.45], [-0.1, 1.45], [0.55, 1.45], [-1.4, 1.45], [1.2, 1.45]], dance: 'dance2', beats: 8 },
      { walk: 4, to: [[-0.85, 1.75], [-0.1, 2.15], [0.65, 1.75], [-1.5, 1.2], [1.3, 1.2]], center: 1, dance: 'dance3', beats: 8 },
      { walk: 4, to: SHOW_V, dance: 'dance1', beats: 8 },
      // 換 C 位：沿著 V 字順時針轉一格（兩人對換會在半路撞在一起）。左二排那位進 C 位、原本的 C 位往右挪（都面向正面），
      //   最右後那位從後排橫走到最左後（走得遠＝轉身走；後排沒人擋）
      { walk: 8, to: [[-0.1, 1.0], [0.65, 1.55], [1.3, 2.1], [-0.85, 1.55], [-1.5, 2.1]], dance: 'dance2', beats: 8 }] },
    // 靠牆坐地上：後牆鏡子前那條地板（x0～x1、離牆 gap 內），點了走過去背靠牆坐；lift＝屁股點離地多高（0＝屁股貼地、鞋在前面一點）
    floorSit: { x0: -1.55, x1: 1.2, gap: 0.2, lift: 0,
      // 左右牆：z0～z1 那段（避開麥克風、飲水機、長凳），背靠牆、臉朝房間中間，用側面坐姿
      sides: { left: [0.45, 1.6], right: [0.45, 1.0], gap: 0.2, lift: 0 } },
    tip: '點鏡子＝大家走位跳舞（V 字→一橫排→倒 V）、再點＝停；點音響、麥克風、飲水機、長凳；點鏡子前、左右牆邊的地板＝靠牆坐下、點別的地板＝走過去／站起來；門口地墊＝出門' };
})();

// ----------------------------------------------------------------
// [檔案段] 宿舍：寢室、客廳、淋浴間（DORM_HOME）
// special 是一組房型（make／def／light），呼叫端拿它換掉一般房型；擺法由呼叫端另存一份。
//   家具一律用現成那幾件（床、書桌椅、衣櫃、沙發、電視、廚房、冰箱、餐桌椅、洗手台、馬桶…），
// 點了做什麼也是現成的動作（躺床、寫手帳、換衣服、看電視、做飯、開冰箱、坐下吃飯、洗手、上廁所），這裡只給房間、擺法、門。
// 牆皮、光走 OFFICE_WALLS.dress／light，壁燈借辦公室第 1 級那兩盞（office-blocks.js），所以要在那兩支之後載入；都併在 os_room_homes.js。
// 房間（id → 哪一間）：
//   dormRoom1～5＝雙人寢室（同一份擺法，人多了才開下一間；一間住兩個人、最多 5 間 10 人）
//   dormCommon＝客廳（後牆兩道門：左＝淋浴間、右＝寢室清單 dormPick；前面門口地墊＝出門）
//   dormShower＝淋浴間
//   三間的入口都是前面門口正中間：門口地墊 dormExit＝從前面門口走出去（淡掉）→ 換到那間 → 從那間通回來的門走進來。
// ----------------------------------------------------------------
(function () {
  'use strict';
  var S = window.OS_ROOM_SVG, BF = window.BLOCK_FURNITURE;
  var L1 = {}; (window.OFFICE_L1 || []).forEach(function (s) { L1[s.id] = s; });
  function re(src, over) { return Object.assign({}, src, over || {}); }
  var CU = '#c58a5e';
  var MAX_ROOMS = 5, PER_ROOM = 2;

  // ── 牆皮：暖杏色牆＋玫瑰木細踢腳＋銅色牆頂（三間同一套）
  var LOOK = {
    paint: '#dcae8e', paintSide: '#cc9d80', wain: '#93584f', wainSide: '#834c45', wainH: 0.035, trim: CU, base: '#5e3430',
    rim: ['#c99080', '#b07868', '#b98274', '#9a6558'],
    // 清楚不糊（同辦公室、練習室 12/07）：不打暖色、不壓四角；牆面細紋和牆角牆腳霧影不開；地板一片片木板＋清楚板縫、牆頂亮邊
    finish: { shadow: '#4a2a2c', hi: '#fff0e0', texOp: 0, rimTexOp: 0, lipTexOp: 0, cornerOp: 0, baseOp: 0, sideFall: 0, floorOp: 0, edgeOp: 0.7,
      floor: { light: '#fff1dc', warm: '#b9764a', tone: 0.03, grain: 0.001, seamOp: 0.45 } },
    warm: 0, vignette: 0
  };
  function look(over) { return Object.assign({}, LOOK, over); }

  // ── 掛牆的小東西（畫進房間底圖，不擋路、不排前後）
  // 窗簾：窗兩側各一片垂下來的布＋上面一根銅桿（u0～u1＝窗的左右緣，沿後牆從左牆角量；y0～y1＝窗上下緣）
  //   零件的 y 是離地多高（積木從地上量），不是從窗下緣量：桿子架在窗上緣再高一點，兩片布從桿子垂到窗下緣再低一點
  function curtains(id, u0, u1, y0, y1, cloth) {
    var W = u1 - u0 + 0.3, P = 0.12, top = y1 + 0.04, bot = Math.max(0.02, y0 - 0.06);
    return { id: id, name: '窗簾', w: W, d: 0.06, h: top + 0.02, at: { place: 'back', along: u0 - 0.15, gap: 0 },
      colors: { cloth: cloth || '#9e4d58', rod: CU },
      parts: [
        { shape: 'cyl', axis: 'u', x: W / 2, z: 0.03, y: top, w: W, d: 0.018, h: 0.018, color: 'rod' },
        { shape: 'box', x: P / 2 + 0.02, z: 0.035, y: bot, w: P, d: 0.03, h: top - bot, color: 'cloth', round: 0.7 },
        { shape: 'box', x: W - P / 2 - 0.02, z: 0.035, y: bot, w: P, d: 0.03, h: top - bot, color: 'cloth', round: 0.7 } ] };
  }
  // 壁燈（辦公室第 1 級那兩盞；沒載 office-blocks.js 就不畫）
  function sconces(list) {
    return list.map(function (q, i) { var src = L1[q[0] === 'rightWall' ? 'sconceR' : 'sconceL']; return src ? re(src, { id: 'sc' + i, at: { place: q[0], along: q[1], gap: 0 } }) : null; }).filter(Boolean);
  }
  var decoCache = {};
  function bakeDeco(R, key, deco) {
    if (!deco || !deco.length || !BF) return R;
    if (decoCache[key] == null) decoCache[key] = deco.map(function (sp) { try { return BF.build(R, Object.assign({ noShadow: true }, sp), Object.assign({}, sp.at)).svg; } catch (e) { console.warn('dorm deco', sp.id, e); return ''; } }).join('');
    // 插在底圖最後一段（前牆 gLipF）前面：在牆上、在家具和人後面
    var base = R.svg.replace(/<\/svg>\s*$/, ''), cut = base.lastIndexOf('</g>') + 4;
    return Object.assign({}, R, { svg: base.slice(0, cut) + '<g class="dorm-deco" pointer-events="none">' + decoCache[key] + '</g>' + base.slice(cut) + '</svg>' });
  }
  function maker(key, spec, lk, deco, dress) {
    return function () {
      var R = S.makeRoom(Object.assign({ wallH: 0.68, window: false }, spec));   // 前面留門口（不 closedFront）：三間的入口都在前面正中
      if (dress) R = dress(R);   // 淋浴間：浴室那套磁磚牆（RF.dressBathroom）換色
      else if (window.OFFICE_WALLS) R = window.OFFICE_WALLS.dress(R, lk);
      R = bakeDeco(R, key, deco);
      R.crispShadow = true;   // 家具底下的影子不糊開（os_room_kit.js 的 _shadowUnder、os_room_blocks.js 的快取 key 認這個；各件家具自己畫的影子要由組裝房間的那層拿掉 blur）
      return R;
    };
  }
  function lighter(lk) { return function (R) { return window.OFFICE_WALLS ? window.OFFICE_WALLS.light(R, lk) : ''; }; }

  // ── 雙人寢室 4.2×3.2（內側 x -1.94～1.94、z 0.16 前～3.04 後；後牆長 3.88、側牆長 2.88）
  //   後牆：兩張單人床（粉被、米被）中間床頭櫃，正中一扇窗＋窗簾；左牆床尾前面書桌＋椅子；右牆衣櫃＋前面洗衣籃。
  var BED = { w: 4.2, d: 3.2, floor: 'walnut' };
  var BED_WIN = { u0: 1.62, u1: 2.26, y0: 0.4, y1: 0.63 };   // 窗開高一點：床頭板 0.56 會擋住下半
  var BED_LOOK = look({ windows: [{ u0: BED_WIN.u0, u1: BED_WIN.u1, y0: BED_WIN.y0, y1: BED_WIN.y1, scene: 'city', seed: 3 }],
    glows: [{ at: [-1.92, 0.43, 2.44], r: 0.22, flat: 1.4, color: '#ffd28a', op: 0.4 }, { at: [1.92, 0.43, 2.44], r: 0.22, flat: 1.4, color: '#ffd28a', op: 0.32 }] });
  var BED_DECO = [curtains('curtain', BED_WIN.u0, BED_WIN.u1, BED_WIN.y0, BED_WIN.y1)].concat(sconces([['leftWall', 0.6], ['rightWall', 0.6]]));   // 後牆的會被床頭板擋住，只掛兩側
  var WOOD = { wood: '#a8704a', top: '#c48a5c', knob: '#6e4228' };
  function bedDefault() {
    return [
      { id: 1, type: 'singleBed', opt: { place: 'backLeft', along: 0.75, aisle: 'high', colors: { wood: WOOD.wood, blanket: '#c97f88', pillow: '#f3dcd6', fold: '#e9c2bf' } } },
      { id: 2, type: 'nightstand', parent: 1, opt: { colors: WOOD } },
      { id: 3, type: 'singleBed', opt: { place: 'backRight', along: 0.75, aisle: 'low', colors: { wood: WOOD.wood, blanket: '#ecdcc2', pillow: '#fbf1e2', fold: '#b8737a' } } },
      { id: 4, type: 'desk', opt: { place: 'leftWall', along: 1.55, colors: WOOD } },
      { id: 5, type: 'deskChair', parent: 4, opt: { colors: { wood: WOOD.wood, cushion: '#c97f88' } } },
      { id: 6, type: 'wardrobe', opt: { place: 'rightWall', along: 1.45, colors: { wood: '#e8dcc6', door: '#f3e9d6', knob: '#a8865c' } } },
      { id: 7, type: 'laundryBasket', opt: { at: { x: 1.66, z: 0.48 } } },
      { id: 8, type: 'dormExit', opt: { to: 'dormCommon' } }
    ];
  }

  // ── 客廳 4.6×3.3（內側 x -2.14～2.14、z 0.16～3.14；後牆長 4.28、側牆長 2.98）
  //   後牆（從左量）：窗 0.16～0.72＋窗簾、左門 0.92（淋浴間）、右門 1.68（寢室清單）、冰箱 2.44、流理台 3.0（水槽＋爐子）。
  //   左牆沙發（沙發只能靠側牆、人側坐）＋茶几；電視櫃靠右牆對著沙發；右前方餐桌＋兩張椅子；前面門口地墊＝出門。
  var COM = { w: 4.6, d: 3.3, floor: 'walnut' };
  var COM_WIN = { u0: 0.16, u1: 0.72, y0: 0.24, y1: 0.56 };   // 窗簾右片到 0.87，左門從 0.92 起不疊到
  var COM_LOOK = look({ windows: [{ u0: COM_WIN.u0, u1: COM_WIN.u1, y0: COM_WIN.y0, y1: COM_WIN.y1, scene: 'city', seed: 5 }],
    glows: [{ at: [-2.12, 0.43, 2.6], r: 0.25, flat: 1.4, color: '#ffd28a', op: 0.5 }, { at: [2.12, 0.43, 2.6], r: 0.25, flat: 1.4, color: '#ffd28a', op: 0.5 }] });
  var COM_DECO = [curtains('curtain', COM_WIN.u0, COM_WIN.u1, COM_WIN.y0, COM_WIN.y1)].concat(sconces([['leftWall', 0.5], ['rightWall', 0.5]]));
  function commonDefault() {
    return [
      { id: 1, type: 'roomDoor', opt: { place: 'back', along: 0.92, to: 'dormShower' } },
      { id: 2, type: 'roomDoor', opt: { place: 'back', along: 1.68, to: 'dormPick' } },
      { id: 3, type: 'fridge', opt: { place: 'back', along: 2.44 } },
      // 檯面放得下幾格＝後牆長－兩邊 gap－along；水槽 0.62＋爐子 0.56＝1.18，along 要 ≤ 3.02 爐子才不會被擠掉
      { id: 4, type: 'kitchenCounter', opt: { place: 'back', along: 3.0, modules: ['sink', 'stove'], upper: false, appliances: true, kettleShelf: true } },
      // 電視櫃讓開爐子前面站的人（along 0.6 時站爐子前臉貼著電視）；沙發跟著往前，兩件中心對齊
      { id: 5, type: 'sofa', opt: { place: 'leftWall', along: 0.6, colors: { frame: '#b7727b', seat: '#c98690', back: '#b7727b', trim: '#a5636c', pillow: '#efe0cf', leg: WOOD.wood } } },
      { id: 6, type: 'coffeeTable', opt: { at: { x: -1.2, z: 1.1 }, colors: { top: '#c48a5c', leg: WOOD.wood } } },
      { id: 7, type: 'tvStand', opt: { place: 'rightWall', along: 1.0, colors: { body: '#a8704a', top: '#c48a5c', knob: '#6e4228' } } },
      { id: 8, type: 'diningTable', opt: { at: { x: 0.7, z: 0.95 }, colors: { top: '#c48a5c', leg: WOOD.wood } } },
      { id: 9, type: 'diningChair', parent: 8, opt: { side: 'left' } },
      { id: 10, type: 'diningChair', parent: 8, opt: { side: 'right' } },
      { id: 11, type: 'dormExit', opt: { to: 'outside' } },
      // 垃圾桶：右牆最前面（電視櫃前面那段空牆），在門口地墊旁、不擋從門口進來的路；倒垃圾、掃地、拖地都從這裡開始
      { id: 12, type: 'trashBin', opt: { place: 'rightWall', along: 2.55 } }
    ];
  }

  // ── 淋浴間 3.4×2.8（內側 x -1.54～1.54、z 0.16～2.64；後牆長 3.08、側牆長 2.48）
  //   牆、地板走浴室那套磁磚（RF.dressBathroom）換成米色牆磚＋玫瑰棕地磚；後牆右角玻璃淋浴間（showerStall＝RF.bathtub stall 模式）、
  //   左牆馬桶（靠後）＋洗手台鏡櫃、右牆毛巾架（淋浴間前面）、前面門口地墊＝回客廳。
  var SHW = { w: 3.4, d: 2.8, floor: 'tile' };
  var SHW_LOOK = look({ paint: '#efdcc6', paintSide: '#e3cfb8', glows: [] });
  var SHW_TILE = { floorBack: '#a8766d', floorFront: '#bb8d82', floorLine: '#8a5b52', wall: '#e9d2bb', wallSide: '#dcc3a9', wallLine: '#c9a88a', trim: '#f3e6d4' };
  function showerDress(R) { var RF = window.ROOM_FURNITURE; return RF && RF.dressBathroom ? RF.dressBathroom(R, { colors: SHW_TILE }) : R; }
  var STALL_COL = { tile: '#f3e6d4', tileLow: '#e9d2bb', tileLine: '#c9a88a', tileLine2: '#dcc6ac', rim: '#efe5d8', inner: '#b88a80', wood: '#c48a5c', bottleB: '#c97f88' };
  function showerDefault() {
    return [
      { id: 1, type: 'showerStall', opt: { colors: STALL_COL } },
      { id: 2, type: 'toilet', opt: { place: 'leftWall', along: 0.2, colors: { lid: '#f1e6d6' } } },
      { id: 3, type: 'bathSink', opt: { place: 'leftWall', along: 0.9, colors: { body: '#efe3d0', door: '#f6ecdd', base: '#c9ab8e', tile: '#f3e6d4' } } },
      { id: 4, type: 'towelRack', opt: { place: 'rightWall', along: 1.25, colors: { towel: '#b7727b' } } },
      { id: 5, type: 'dormExit', opt: { to: 'dormCommon' } }
    ];
  }

  var special = {};
  for (var n = 1; n <= MAX_ROOMS; n++) special['dormRoom' + n] = { make: maker('bed', BED, BED_LOOK, BED_DECO), def: bedDefault, key: 'dormRoom' + n + 'Layout', label: '宿舍・' + n + ' 號房', light: lighter(BED_LOOK), top: 0.1 };
  special.dormCommon = { make: maker('common', COM, COM_LOOK, COM_DECO), def: commonDefault, key: 'dormCommonLayout', label: '宿舍・客廳', light: lighter(COM_LOOK), top: 0.16 };
  special.dormShower = { make: maker('shower', SHW, SHW_LOOK, [], showerDress), def: showerDefault, key: 'dormShowerLayout', label: '宿舍・淋浴間', light: lighter(SHW_LOOK), top: 0.18 };

  // ── 門口地墊（出門）：平鋪在前面門口內側正中，不擋路；點了＝從前面門口走出去（房門那套 doorOut／doorIn，只是沒有門板）
  //   trip＝門口正中離前牆多遠（in）、走出去多遠（out）、最後幾公尺淡掉（fade）；tripFrame＝前牆那條線（V 朝房間裡）
  var MAT = { name: '門口地墊', w: 0.64, d: 0.34, h: 0.02, noShadow: true, colors: { edge: '#5e4330' },
    parts: [{ shape: 'box', x: 0.32, z: 0.17, y: 0, w: 0.64, d: 0.34, h: 0.016, color: 'edge', round: 0.1 }] };
  var MAT_DECALS = [
    { type: 'patch', plane: 'y', at: 0.017, a: [0.04, 0.6], b: [0.04, 0.3], color: '#7a5a3c', stitch: 'none' },
    { type: 'patch', plane: 'y', at: 0.018, a: [0.1, 0.54], b: [0.1, 0.125], color: '#c9a56e', stitch: 'none' } ];
  var TRIP = { in: 0.42, out: 0.42, fade: 0.32 };
  function dormExit(room, opt) {
    var D = room.dims, xc = (D.iL + D.iR) / 2, gap = (D.iB - D.iF) - MAT.d - 0.03, along = (D.iR - D.iL - MAT.w) / 2 - gap;
    var it = BF.build(room, MAT, { place: 'back', along: along, gap: gap });   // 不用 fast 貼圖：os_room_live 把 SVG 轉成圖時載不到 blob: 圖
    if (window.OFFICE_WALLS && it.frame) it.svg = it.svg.replace(/<\/g>$/, window.OFFICE_WALLS.decals(room, it.frame, MAT_DECALS) + '</g>');
    it.size = { w: MAT.w, l: MAT.d, h: MAT.h };
    it.flat = true; it.depth = 999; it.footprint = [];
    it.trip = TRIP; it.tripW = 0.6;
    it.tripFrame = { U: [1, 0], V: [0, 1], at: function (u, v, y) { return [xc - 0.3 + u, y, D.iF + v]; } };
    it.spots = { use: { x: xc, z: D.iF + TRIP.in, view: 'front', mirror: false } };
    return it;
  }

  // ── 住宿名單：st.dorm.residents＝角色 id，照順序兩人一間（1、2 號住 1 號房…），最多 10 人
  function residents(st) { st.dorm = st.dorm || { residents: [] }; return st.dorm.residents; }
  function assign(st, who) {
    var r = residents(st); if (r.indexOf(who) >= 0) return true;
    if (r.length >= MAX_ROOMS * PER_ROOM) return false;
    r.push(who); return true;
  }
  function roomCount(st) { return Math.max(1, Math.min(MAX_ROOMS, Math.ceil(residents(st).length / PER_ROOM))); }
  // 右門的清單：每間列出住的角色名，住幾個人就幾間（沒人住＝只有 1 號房、空的）
  function roomList(st, nameOf) {
    var r = residents(st), out = [];
    for (var i = 0; i < roomCount(st); i++) {
      var who = r.slice(i * PER_ROOM, i * PER_ROOM + PER_ROOM).map(nameOf);
      out.push({ key: 'dormRoom' + (i + 1), label: (i + 1) + ' 號房（' + (who.length ? who.join('、') : '空房') + '）' });
    }
    return out;
  }
  function initial() { return { type: 'dormCommon', nid: 20, parcels: [], items: commonDefault(), people: [], dorm: { residents: [] } }; }

  // 裝進房間頁：房門的通往選項多三個、門後顏色、門口地墊這種家具
  function install(W) {
    W.DOOR_TO.push(['dormCommon', '宿舍客廳'], ['dormShower', '淋浴間'], ['dormPick', '寢室（點了選房間）']);
    if (BF && BF.ROOM_DOOR_BEYOND) Object.assign(BF.ROOM_DOOR_BEYOND, { dormCommon: ['#dcae8e', '#b07848'], dormShower: ['#efdcc6', '#c9a89a'], dormPick: ['#dcae8e', '#b07848'] });
    W.BLK.dormExit = dormExit;
    // 玻璃淋浴間＝浴缸的 stall 模式：淋浴那套動作（走到開口前→跨進去→開水搓頭→出來）、人畫在玻璃後面都是浴缸現成的
    W.BLK.showerStall = function (R, o) { return window.ROOM_FURNITURE.bathtub(R, Object.assign({}, o, { stall: true })); };
    W.CAT.push({ type: 'showerStall', name: '玻璃淋浴間', kind: 'wall', walls: ['back'], acts: [['shower', '淋浴（完擦頭髮）'], ['showerBlow', '淋浴完吹頭髮'], ['showerLazy', '淋浴完頭髮濕著就走（習慣差）']] });
    W.CAT.push({ type: 'dormExit', name: '門口地墊（出門）', kind: 'free', block: MAT, acts: [['doorOut', '從門口出去'], ['doorIn', '從門口進來']] });
  }

  // ── 你的家・客廳（12-13，大廳房產「我的家」的預設房）：跟宿舍不同的一間——寬一點（5.0×3.6）、灰綠牆＋深綠腰牆、
  //   後牆左邊落地大書櫃、中間掛畫、右邊開窗；沙發靠右牆（芥末黃）、電視櫃靠左牆對著它、中間茶几＋地毯；左前方白桌面小圓餐桌兩張椅子；
  //   右後角落地燈、右前角盆栽（左前角留給自己家加蓋樓層那根柱子）；前面門口地墊＝出門（同宿舍那塊）。家具、坐法、動作全是工作台現成的。
  //   地板可換（MINE_FLOORS：原木／白方磚／黑白棋盤格／人字拼／水磨石，畫法在 office-walls.js 的 floorTiles）：setFloor(k) 之後重新 make 才換得到。
  var MINE = { w: 5.0, d: 3.6 };
  var MINE_WIN = { u0: 3.05, u1: 3.95, y0: 0.24, y1: 0.56 };
  var MINE_FLOORS = {
    wood: { label: '原木地板', room: 'oak', floorCol: ['#c6935f', '#d6a874', '#ad7c4c'], floor: { light: '#fff3e0', warm: '#b07a45', tone: 0.03, grain: 0.001, seamOp: 0.4 } },
    tile: { label: '白色方磚', room: 'carpet', floor: { pattern: 'tile', base: '#eeebe5', size: 0.42, tone: 0.05, light: '#ffffff', grout: '#cdc6ba' } },
    checker: { label: '黑白棋盤格', room: 'carpet', floor: { pattern: 'checker', base: '#efebe3', alt: '#2e2d33', size: 0.36, tone: 0.03, light: '#ffffff', grout: '#9c958b', groutOp: 0.6 } },
    chevron: { label: '人字拼木地板', room: 'carpet', floor: { pattern: 'chevron', base: '#c99561', col: 0.56, plank: 0.12, light: '#e2b47c', mid: '#c99561', dark: '#a9733f', seam: '#6e4a2b', seamOp: 0.55 } },
    terrazzo: { label: '水磨石', room: 'carpet', floor: { pattern: 'terrazzo', base: '#e9e4db', density: 38 } }
  };
  // 地毯可換（livingRug 的 opt.style＋顏色，畫法在 room-furniture-living.js）：setRug(k) 之後重新拿 def() 才換得到
  var MINE_RUGS = {
    plain: { label: '素面奶油', opt: { style: 'plain', colors: { mat: '#fbf6ec', edge: '#c3dab4' } } },
    round: { label: '圓形', opt: { style: 'round', colors: { mat: '#f2e4cc', edge: '#c9a46c', trim: '#e9cfa4' } } },
    oval: { label: '橢圓', opt: { style: 'oval', colors: { mat: '#efe7f2', edge: '#a98bb5' } } },
    star: { label: '星星', opt: { style: 'star', colors: { mat: '#fbe7a8', edge: '#e0a93e', trim: '#fff6d8' } } },
    stripe: { label: '條紋', opt: { style: 'stripe', colors: { mat: '#f4ede0', edge: '#3f5d57', stripe: '#9fb7a8' } } },
    persian: { label: '波斯花紋', opt: { style: 'persian', colors: { mat: '#9c3b34', edge: '#4a2a2e', trim: '#e2c48c' } } },
    check: { label: '格紋', opt: { style: 'check', colors: { mat: '#f6f1e6', edge: '#b5654a', check: '#e9b9a2' } } }
  };
  // 餐桌可換（diningTable 的 opt.shape、diningChair 的 opt.cushion，畫法在 room-furniture-kitchen.js）
  var MINE_TABLES = {
    round: { label: '圓桌・方椅墊', table: {}, chair: {} },
    roundRound: { label: '圓桌・圓椅墊', table: {}, chair: { cushion: 'round' } },
    square: { label: '方桌・方椅墊', table: { shape: 'square' }, chair: {} },
    squareRound: { label: '方桌・圓椅墊', table: { shape: 'square' }, chair: { cushion: 'round' } }
  };
  // 茶几可換（coffeeTable 的 opt.style：沒給＝小圓茶几；marble／wood／uframe＝長方，畫法在 room-furniture-living.js）
  var MINE_COFFEES = {
    round: { label: '小圓茶几', opt: { colors: { top: '#8a6448', leg: '#4a3324' } } },
    marble: { label: '岩板軟包', opt: { style: 'marble', at: { x: 0.9, z: 1.85 } } },
    wood: { label: '木質收納', opt: { style: 'wood', at: { x: 0.9, z: 1.85 } } },
    uframe: { label: 'U 型鐵腳', opt: { style: 'uframe', at: { x: 0.9, z: 1.85 } } }
  };
  // 沙發可換：classic＝原本手做那張（sofa 本身）；其他三款是積木清單（sofa 的 opt.block，畫法 BLOCK_FURNITURE，坐的位子照 sofa 算），原檔 D:/Vproject/SOFA_LAB/sofas.js
  var MINE_SOFAS = {
    classic: { label: '圓潤雙人沙發', opt: { colors: { frame: '#c08a3a', seat: '#d39d48', back: '#c08a3a', trim: '#a8742c', pillow: '#f2e6cf', leg: '#5b3d27' } } },
    wood: { label: '日式木框絨布', opt: { block: {"name":"日式實木框絨布沙發","w":1.26,"d":0.6,"h":0.52,"lineK":1,"colors":{"frame":"#7c4e2d","seat":"#4e7d47","back":"#477341","leg":"#6e4324","pillow":"#eadcc0"},"seat":{"x":0.63,"z":0.49,"y":0.25},"parts":[{"shape":"cyl","x":0.06,"z":0.1,"y":0,"w":0.045,"d":0.045,"h":0.34,"color":"leg","top":1.25,"round":0.25},{"shape":"cyl","x":1.2,"z":0.1,"y":0,"w":0.045,"d":0.045,"h":0.34,"color":"leg","top":1.25,"round":0.25},{"shape":"cyl","x":0.06,"z":0.53,"y":0,"w":0.045,"d":0.045,"h":0.34,"color":"leg","top":1.25,"round":0.25},{"shape":"cyl","x":1.2,"z":0.53,"y":0,"w":0.045,"d":0.045,"h":0.34,"color":"leg","top":1.25,"round":0.25},{"shape":"box","x":0.06,"z":0.315,"y":0.11,"w":0.04,"d":0.41,"h":0.05,"color":"frame","round":0.25},{"shape":"box","x":1.2,"z":0.315,"y":0.11,"w":0.04,"d":0.41,"h":0.05,"color":"frame","round":0.25},{"shape":"box","x":0.63,"z":0.53,"y":0.11,"w":1.12,"d":0.042,"h":0.05,"color":"frame","round":0.25},{"shape":"box","x":0.63,"z":0.31,"y":0.12,"w":1.1,"d":0.4,"h":0.04,"color":"frame","round":0.2},{"shape":"box","x":0.63,"z":0.11,"y":0.14,"w":1.12,"d":0.045,"h":0.12,"color":"frame","round":0.25},{"shape":"box","x":0.06,"z":0.315,"y":0.325,"w":0.12,"d":0.54,"h":0.04,"color":"frame","round":0.5},{"shape":"box","x":1.2,"z":0.315,"y":0.325,"w":0.12,"d":0.54,"h":0.04,"color":"frame","round":0.5},{"shape":"cushion","x":0.375,"z":0.39,"y":0.15,"w":0.53,"d":0.39,"h":0.1,"color":"seat"},{"shape":"cushion","x":0.885,"z":0.39,"y":0.15,"w":0.53,"d":0.39,"h":0.1,"color":"seat"},{"shape":"cushion","stand":true,"lean":13,"x":0.375,"z":0.22,"y":0.21,"w":0.53,"d":0.14,"h":0.3,"color":"back"},{"shape":"cushion","stand":true,"lean":13,"x":0.885,"z":0.22,"y":0.21,"w":0.53,"d":0.14,"h":0.3,"color":"back"},{"shape":"cushion","drawn":true,"stand":true,"lean":14,"x":0.3,"z":0.45,"y":0.24,"w":0.21,"d":0.09,"h":0.19,"crown":0.035,"color":"pillow"}]} } },
    chester: { label: '切斯特菲爾德皮沙發', opt: { block: {"name":"切斯特菲爾德油蠟皮沙發","w":1.38,"d":0.64,"h":0.51,"lineK":1,"colors":{"frame":"#925d37","seat":"#b0784b","back":"#a16940","leg":"#4e3322"},"seat":{"x":0.69,"z":0.54,"y":0.25},"parts":[{"shape":"lathe","x":0.11,"z":0.11,"y":0,"color":"leg","profile":[[0.022,0],[0.038,0.022],[0.034,0.045],[0.026,0.055]]},{"shape":"lathe","x":1.27,"z":0.11,"y":0,"color":"leg","profile":[[0.022,0],[0.038,0.022],[0.034,0.045],[0.026,0.055]]},{"shape":"lathe","x":0.11,"z":0.55,"y":0,"color":"leg","profile":[[0.022,0],[0.038,0.022],[0.034,0.045],[0.026,0.055]]},{"shape":"lathe","x":1.27,"z":0.55,"y":0,"color":"leg","profile":[[0.022,0],[0.038,0.022],[0.034,0.045],[0.026,0.055]]},{"shape":"box","x":0.69,"z":0.1,"y":0.045,"w":1.3,"d":0.19,"h":0.44,"color":"frame","round":0.45},{"shape":"box","x":0.69,"z":0.39,"y":0.045,"w":1.08,"d":0.47,"h":0.12,"color":"frame","round":0.3},{"shape":"cushion","x":0.095,"z":0.335,"y":0.045,"w":0.175,"d":0.6,"h":0.355,"crown":0.065,"color":"frame"},{"shape":"cushion","x":1.285,"z":0.335,"y":0.045,"w":0.175,"d":0.6,"h":0.355,"crown":0.065,"color":"frame"},{"shape":"cushion","stand":true,"lean":11,"x":0.34,"z":0.23,"y":0.2,"w":0.37,"d":0.16,"h":0.3,"color":"back"},{"shape":"cushion","stand":true,"lean":11,"x":0.69,"z":0.23,"y":0.2,"w":0.37,"d":0.16,"h":0.3,"color":"back"},{"shape":"cushion","stand":true,"lean":11,"x":1.04,"z":0.23,"y":0.2,"w":0.37,"d":0.16,"h":0.3,"color":"back"},{"shape":"cushion","x":0.435,"z":0.44,"y":0.15,"w":0.53,"d":0.39,"h":0.105,"color":"seat"},{"shape":"cushion","x":0.945,"z":0.44,"y":0.15,"w":0.53,"d":0.39,"h":0.105,"color":"seat"}]} } },
    cloud: { label: '奶油雲朵沙發', opt: { block: {"name":"意式奶油雲朵模組沙發","w":1.34,"d":0.64,"h":0.49,"lineK":1,"colors":{"frame":"#ecdcc3","seat":"#f8eedc","back":"#f4e7d1","leg":"#b59066","pillow":"#eab97b","pillow2":"#e9a89a"},"seat":{"x":0.67,"z":0.54,"y":0.25},"parts":[{"shape":"cyl","x":0.14,"z":0.14,"y":0,"w":0.06,"d":0.06,"h":0.025,"color":"leg","round":0.3},{"shape":"cyl","x":1.2,"z":0.14,"y":0,"w":0.06,"d":0.06,"h":0.025,"color":"leg","round":0.3},{"shape":"cyl","x":0.14,"z":0.52,"y":0,"w":0.06,"d":0.06,"h":0.025,"color":"leg","round":0.3},{"shape":"cyl","x":1.2,"z":0.52,"y":0,"w":0.06,"d":0.06,"h":0.025,"color":"leg","round":0.3},{"shape":"cushion","x":0.42,"z":0.34,"y":0.015,"w":0.52,"d":0.59,"h":0.14,"crown":0.03,"color":"frame"},{"shape":"cushion","x":0.92,"z":0.34,"y":0.015,"w":0.52,"d":0.59,"h":0.14,"crown":0.03,"color":"frame"},{"shape":"cushion","x":0.42,"z":0.44,"y":0.14,"w":0.52,"d":0.4,"h":0.11,"crown":0.035,"color":"seat"},{"shape":"cushion","x":0.92,"z":0.44,"y":0.14,"w":0.52,"d":0.4,"h":0.11,"crown":0.035,"color":"seat"},{"shape":"cushion","x":0.085,"z":0.34,"y":0.015,"w":0.16,"d":0.59,"h":0.2,"crown":0.035,"color":"frame"},{"shape":"cushion","x":0.085,"z":0.34,"y":0.195,"w":0.16,"d":0.57,"h":0.165,"crown":0.04,"color":"seat"},{"shape":"cushion","x":1.255,"z":0.34,"y":0.015,"w":0.16,"d":0.59,"h":0.2,"crown":0.035,"color":"frame"},{"shape":"cushion","x":1.255,"z":0.34,"y":0.195,"w":0.16,"d":0.57,"h":0.165,"crown":0.04,"color":"seat"},{"shape":"cushion","stand":true,"lean":11,"x":0.33,"z":0.19,"y":0.18,"w":0.36,"d":0.22,"h":0.31,"crown":0.05,"color":"back"},{"shape":"cushion","stand":true,"lean":11,"x":0.67,"z":0.19,"y":0.18,"w":0.36,"d":0.22,"h":0.31,"crown":0.05,"color":"back"},{"shape":"cushion","stand":true,"lean":11,"x":1.01,"z":0.19,"y":0.18,"w":0.36,"d":0.22,"h":0.31,"crown":0.05,"color":"back"},{"shape":"cushion","drawn":true,"stand":true,"lean":14,"x":0.31,"z":0.42,"y":0.24,"w":0.22,"d":0.1,"h":0.2,"crown":0.04,"color":"pillow2"},{"shape":"cushion","drawn":true,"stand":true,"lean":14,"x":0.86,"z":0.42,"y":0.24,"w":0.21,"d":0.1,"h":0.19,"crown":0.04,"color":"pillow"}]} } }
  };
  var mineFloor = 'wood', mineRug = 'plain', mineTable = 'round', mineCoffee = 'round', mineSofa = 'classic';
  function mineLook() {
    var F = MINE_FLOORS[mineFloor] || MINE_FLOORS.wood;
    return look({ paint: '#b9c6b4', paintSide: '#a8b6a3', wain: '#4d6a61', wainSide: '#425c54', wainH: 0.035, trim: '#c8a668', base: '#2e3f39',
      rim: ['#c9d3c4', '#aebaa8', '#b9c4b3', '#97a491'], floorCol: F.floorCol || null,
      finish: Object.assign({}, LOOK.finish, { shadow: '#26332f', floor: F.floor }),
      windows: [{ u0: MINE_WIN.u0, u1: MINE_WIN.u1, y0: MINE_WIN.y0, y1: MINE_WIN.y1, scene: 'city', seed: 9 }],
      glows: [{ at: [2.0, 0.5, 3.1], r: 0.3, flat: 1.4, color: '#ffd9a0', op: 0.45 }] });
  }
  var MINE_DECO = [curtains('curtain', MINE_WIN.u0, MINE_WIN.u1, MINE_WIN.y0, MINE_WIN.y1, '#e6d8bd')];
  function mineMake() { var F = MINE_FLOORS[mineFloor] || MINE_FLOORS.wood; return maker('mine', { w: MINE.w, d: MINE.d, floor: F.room }, mineLook(), MINE_DECO)(); }
  function mineDefault() {
    return [
      { id: 1, type: 'bigBookcase', opt: { place: 'back', along: 0.25 } },
      { id: 2, type: 'wallArt', opt: { place: 'back', along: 1.95 } },
      { id: 3, type: 'sofa', opt: Object.assign({ place: 'rightWall', along: 0.85 }, (MINE_SOFAS[mineSofa] || MINE_SOFAS.classic).opt) },
      { id: 4, type: 'livingRug', opt: Object.assign({ at: { x: 0.85, z: 1.85 } }, (MINE_RUGS[mineRug] || MINE_RUGS.plain).opt) },
      { id: 5, type: 'coffeeTable', opt: Object.assign({ at: { x: 0.9, z: 1.8 } }, (MINE_COFFEES[mineCoffee] || MINE_COFFEES.round).opt) },
      { id: 6, type: 'tvStand', opt: { place: 'leftWall', along: 1.05, colors: { body: '#3e4a47', top: '#57655f', knob: '#c8a668' } } },
      { id: 7, type: 'diningTable', opt: Object.assign({ at: { x: -1.0, z: 0.8 }, colors: { top: '#e9e2d4', leg: '#3a3a3e' } }, (MINE_TABLES[mineTable] || MINE_TABLES.round).table) },
      { id: 8, type: 'diningChair', parent: 7, opt: Object.assign({ side: 'left' }, (MINE_TABLES[mineTable] || MINE_TABLES.round).chair) },
      { id: 9, type: 'diningChair', parent: 7, opt: Object.assign({ side: 'right' }, (MINE_TABLES[mineTable] || MINE_TABLES.round).chair) },
      { id: 10, type: 'floorLamp', opt: { at: { x: 2.05, z: 3.15 }, on: true } },
      { id: 11, type: 'pottedPlant', opt: { at: { x: 2.05, z: 0.6 } } },
      { id: 12, type: 'dormExit', opt: { to: 'outside' } }
    ];
  }
  // 布置過的擺法（存在 aurelia_myhome_preset.items）換樣式：位置那幾個欄位照舊，樣式欄位換成現在選的那款，搬過的家具不會被樣式鈕洗掉
  var MINE_POS = ['place', 'along', 'gap', 'at', 'rot', 'side'];
  function mineStyleOf(type) {
    var T = MINE_TABLES[mineTable] || MINE_TABLES.round;
    return type === 'sofa' ? Object.assign({ place: 'rightWall', along: 0.85 }, (MINE_SOFAS[mineSofa] || MINE_SOFAS.classic).opt)
      : type === 'coffeeTable' ? Object.assign({ at: { x: 0.9, z: 1.8 } }, (MINE_COFFEES[mineCoffee] || MINE_COFFEES.round).opt)
      : type === 'livingRug' ? Object.assign({ at: { x: 0.85, z: 1.85 } }, (MINE_RUGS[mineRug] || MINE_RUGS.plain).opt)
      : type === 'diningTable' ? Object.assign({ at: { x: -1.0, z: 0.8 }, colors: { top: '#e9e2d4', leg: '#3a3a3e' } }, T.table)
      : type === 'diningChair' ? T.chair : null;
  }
  function mineRestyle(items) {
    return (items || []).map(function (it) {
      var s = mineStyleOf(it.type); if (!s) return it;
      var o = JSON.parse(JSON.stringify(s));
      MINE_POS.forEach(function (k) { if (it.opt && it.opt[k] !== undefined) o[k] = it.opt[k]; });
      return Object.assign({}, it, { opt: o });
    });
  }
  // 存檔只留位置欄位（樣式欄位進房時照樣式鈕重填；積木沙發的清單很長，不用每次存一份）
  function mineSlim(items) {
    return (items || []).map(function (it) {
      if (!mineStyleOf(it.type)) return it;
      var o = {}; MINE_POS.forEach(function (k) { if (it.opt && it.opt[k] !== undefined) o[k] = it.opt[k]; });
      return Object.assign({}, it, { opt: o });
    });
  }
  // 加蓋樓層的柱子（公寓有電梯時才擺）：原本是一張寫實的圖貼在房間上，跟積木家具畫風不搭 → 改成積木（木座、石台、黃銅環、淡藍水晶），
  //   擺法跟放地上的家具一樣（opt.at，布置時能搬），走到它旁邊開「加蓋樓層」由 os_landlord_room.js 照它的位置放觸發區
  var LIFT = { name: '加蓋樓層的柱子', w: 0.36, d: 0.36, h: 0.86, lineK: 1,
    colors: { wood: '#5e3d29', stone: '#efe8da', stone2: '#ddd3c0', brass: '#c9a35c', brass2: '#a5813f', ice: '#a9e2f7' },
    parts: [
      // 兩層方座：深木底＋淺石台階（台階直邊，斜邊跟木座貼太近會畫出鋸齒）
      { shape: 'box', x: 0.18, z: 0.18, y: 0, w: 0.34, d: 0.34, h: 0.04, color: 'wood', round: 0.2 },
      { shape: 'box', x: 0.18, z: 0.18, y: 0.035, w: 0.25, d: 0.25, h: 0.035, color: 'stone2', round: 0.3 },
      // 柱腳線腳（兩圈往上收）
      { shape: 'cyl', x: 0.18, z: 0.18, y: 0.065, w: 0.2, d: 0.2, h: 0.03, color: 'stone', round: 0.6 },
      { shape: 'cyl', x: 0.18, z: 0.18, y: 0.09, w: 0.165, d: 0.165, h: 0.025, color: 'stone2', top: 0.9, round: 0.5 },
      // 柱身＋兩圈黃銅箍（箍要比柱身粗一截，太貼會跟柱身的邊互咬成鋸齒）
      { shape: 'cyl', x: 0.18, z: 0.18, y: 0.11, w: 0.13, d: 0.13, h: 0.32, color: 'stone', top: 0.86, round: 0.15 },
      { shape: 'cyl', x: 0.18, z: 0.18, y: 0.17, w: 0.165, d: 0.165, h: 0.026, color: 'brass', round: 0.6 },
      { shape: 'cyl', x: 0.18, z: 0.18, y: 0.33, w: 0.155, d: 0.155, h: 0.026, color: 'brass', round: 0.6 },
      // 柱頭：收口一圈 → 往外開 → 黃銅頂板
      { shape: 'cyl', x: 0.18, z: 0.18, y: 0.425, w: 0.135, d: 0.135, h: 0.022, color: 'stone2', round: 0.5 },
      { shape: 'cyl', x: 0.18, z: 0.18, y: 0.442, w: 0.15, d: 0.15, h: 0.035, color: 'stone', top: 1.3, round: 0.3 },
      { shape: 'cyl', x: 0.18, z: 0.18, y: 0.475, w: 0.215, d: 0.215, h: 0.022, color: 'brass2', round: 0.5 },
      // 黃銅托座托一顆寶珠，四顆銅爪扣住下半圈，頂上小銅珠
      { shape: 'cyl', x: 0.18, z: 0.18, y: 0.495, w: 0.07, d: 0.07, h: 0.04, color: 'brass', top: 1.6, round: 0.4 },
      { shape: 'ball', x: 0.18, z: 0.18, y: 0.525, w: 0.17, d: 0.17, h: 0.2, color: 'ice' },
      { shape: 'ball', x: 0.1, z: 0.18, y: 0.54, w: 0.028, d: 0.028, h: 0.042, color: 'brass' },
      { shape: 'ball', x: 0.26, z: 0.18, y: 0.54, w: 0.028, d: 0.028, h: 0.042, color: 'brass' },
      { shape: 'ball', x: 0.18, z: 0.1, y: 0.54, w: 0.028, d: 0.028, h: 0.042, color: 'brass' },
      { shape: 'ball', x: 0.18, z: 0.26, y: 0.54, w: 0.028, d: 0.028, h: 0.042, color: 'brass' },
      { shape: 'ball', x: 0.18, z: 0.18, y: 0.716, w: 0.045, d: 0.045, h: 0.045, color: 'brass' }
    ] };
  function liftBeacon(room, opt) {
    opt = opt || {};
    var D = room.dims, at = opt.at || { x: D.iL + 0.35, z: D.iF + 0.45 };   // 左前角往裡一點：前面矮牆不擋
    var F = { U: [1, 0], V: [0, 1], at: function (u, v, y) { return [at.x - LIFT.w / 2 + u, y, at.z - LIFT.d / 2 + v]; } };   // 積木原點在角落，自由擺用中心（同洗衣籃）
    var it = BF.build(room, LIFT, { frame: F, frameKey: JSON.stringify([at.x, at.z]) });
    it.size = { w: LIFT.w, l: LIFT.d, h: LIFT.h }; it._c = at; it.lift = true;
    return it;
  }
  function installMine(W) {
    W.BLK.dormExit = dormExit;
    W.CAT.push({ type: 'dormExit', name: '門口地墊（出門）', kind: 'free', block: MAT, acts: [['doorOut', '從門口出去'], ['doorIn', '從門口進來']] });
    W.BLK.liftBeacon = liftBeacon;
    W.CAT.push({ type: 'liftBeacon', name: '加蓋樓層的柱子', kind: 'free' });
  }
  window.MY_HOME = {
    special: { myLiving: { make: mineMake, def: mineDefault, key: 'myLivingLayout', label: '你的家・客廳', light: function (R) { return lighter(mineLook())(R); }, top: 0.16,
      wins: [{ place: 'back', a0: MINE_WIN.u0 - 0.15, a1: MINE_WIN.u1 + 0.15 }] } },   // 窗戶連窗簾那段：掛畫、紀念品掛不了（擺放規則 winSpans）
    install: installMine,
    initial: function () { return { type: 'myLiving', nid: 20, parcels: [], items: mineDefault(), people: [] }; },
    FLOORS: MINE_FLOORS, floor: function () { return mineFloor; }, setFloor: function (k) { if (MINE_FLOORS[k]) mineFloor = k; },
    RUGS: MINE_RUGS, rug: function () { return mineRug; }, setRug: function (k) { if (MINE_RUGS[k]) mineRug = k; },
    TABLES: MINE_TABLES, table: function () { return mineTable; }, setTable: function (k) { if (MINE_TABLES[k]) mineTable = k; },
    COFFEES: MINE_COFFEES, coffee: function () { return mineCoffee; }, setCoffee: function (k) { if (MINE_COFFEES[k]) mineCoffee = k; },
    SOFAS: MINE_SOFAS, sofa: function () { return mineSofa; }, setSofa: function (k) { if (MINE_SOFAS[k]) mineSofa = k; },
    restyle: mineRestyle, slim: mineSlim, defaults: mineDefault,
    key: 'roomWorkbench.mine.v1'   // 房間工作台 ?home=mine 存擺法的那把
  };

  window.DORM_HOME = { special: special, install: install, initial: initial, assign: assign, roomList: roomList, roomCount: roomCount, residents: residents, MAX_ROOMS: MAX_ROOMS, PER_ROOM: PER_ROOM };
})();
