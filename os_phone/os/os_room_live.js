// ----------------------------------------------------------------
// [檔案] os_room_live.js（房間即時畫法）
//   整間房（殼＋家具＋前面矮牆＋打光）進房間時只排一次、烤成點陣圖；
//   之後每一格只重畫「人」和「正在被人用的那幾件家具」，其餘照前後順序切成幾段固定的點陣圖快取起來，疊回去。
//
// 跟誰接：
//   os_room_svg.js 的 makeRoom 產生房間物件 R（R.svg／R.project／R.dims／R.cam／R.viewBox）。
//   家具物件 ob（房間家具檔產生）：{ svg, depth, footprint:[[畫面x,畫面y]…], flat? }，以 id 為 key 放在 objs。
//   人：{ svg, x, z, after:[一定畫在他後面的家具 id], before:[一定畫在他前面的家具 id] }（x、z 是房間公尺）。
//
// 前後規則（order）：家具照 depth 由遠到近排；前面那道矮牆從房間殼尾端抽出來當最近的一件；
//   每個人插在「最後一件在他後面的家具」之後——家具壓在地上那塊離他最近的一點比他離鏡頭遠，就算在他後面。
//   after／before 強制指定（坐著的人在椅子後面、穿門的人在門框中間）。這條規則跟整張重畫的版本一字不差，
//   所以 frame().svg 跟整張重畫逐字相同，可以拿來對答案。
//
// 快取規則：order 排好的一串裡，連續幾件都是靜態家具＝一段（run），key＝那幾件 id 串起來；
//   同一個 key 只烤一次。人走動只會改變切點，切點附近的段數有限，所以快取很快就收斂。
//   動態的（人、正在用的家具）每格照當下的 svg 現烤。
// ----------------------------------------------------------------
(function () {
    'use strict';

    // ── 時間：一串段落（走過去 → 坐下 → 本體 → 站起來…）在第 t 秒走到哪一段
    //   stages：[{ id, len }]（len 秒；最後一段可以是 Infinity＝停在那）→ { i, id, t:段內秒數, u:段內 0～1, done }
    function stageAt(stages, t) {
        var acc = 0;
        for (var i = 0; i < stages.length; i++) {
            var L = stages[i].len;
            if (t < acc + L || i === stages.length - 1) {
                var lt = Math.max(0, Math.min(t - acc, L));
                return { i: i, id: stages[i].id, t: lt, u: L > 0 && isFinite(L) ? lt / L : 0, done: t >= acc + L };
            }
            acc += L;
        }
        return { i: -1, id: null, t: 0, u: 0, done: true };
    }

    // 動作播放時間：e＝動作開始後過了幾秒、len＝整段長。
    //   stay 'once'＝播一次停最後一格；stay [a,b]（整段幾成）＝開頭播一次後只在 a～b 之間繞，
    //   有 endAt（動作開始後第幾秒要結束）就提早一圈開始收：繞到 b 不再回頭，直接播到最後。沒有 stay＝整段繞（每圈中間停 0.8 秒）。
    //   a、b 要挑前後姿勢一樣的兩格，繞回去才不會跳。
    function loopTime(len, stay, e, endAt) {
        if (!stay) return e % (len + 0.8);
        if (stay === 'once') return Math.min(e, len - 1e-3);
        var A = stay[0] * len, B = stay[1] * len, outro = len - B;
        if (e < A) return e;
        var wind = endAt != null ? endAt - outro - (B - A) : Infinity;
        if (e >= wind) { var k = wind > A ? Math.floor((wind - A) / (B - A)) : 0; return Math.min(len - 1e-3, A + (e - A) - k * (B - A)); }
        return A + ((e - A) % (B - A));
    }

    // ── 幾何
    function camD(R, x, z) { var c = R.cam; return Math.hypot(x - c[0], c[1], z - c[2]); }
    function segNear(p, a, b) { var dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz, u = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L)) : 0; return { x: a.x + dx * u, z: a.z + dz * u }; }
    function inPoly(p, P) { var c = false; for (var i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].z > p.z) !== (P[j].z > p.z) && p.x < (P[j].x - P[i].x) * (p.z - P[i].z) / (P[j].z - P[i].z) + P[i].x) c = !c; return c; }
    // 多邊形 P 上離 p 最近的一點（p 在裡面就是 p）
    function nearOn(P, p) { if (inPoly(p, P)) return p; var best = null, bd = 1e9; for (var i = 0; i < P.length; i++) { var q = segNear(p, P[i], P[(i + 1) % P.length]), d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = q; } } return best; }
    // 畫面座標 → 地板公尺：R.project 沒有反函數，用牛頓法解（30 步內收斂到 1e-6 公尺等級）
    function floorAt(R, sx, sy) {
        var D = R.dims, x = (D.iL + D.iR) / 2, z = (D.iF + D.iB) / 2;
        for (var i = 0; i < 30; i++) {
            var p = R.project(x, 0, z), px = R.project(x + .01, 0, z), pz = R.project(x, 0, z + .01);
            var a = (px[0] - p[0]) / .01, b = (pz[0] - p[0]) / .01, c = (px[1] - p[1]) / .01, d = (pz[1] - p[1]) / .01, det = a * d - b * c;
            if (!det) break;
            var ex = sx - p[0], ey = sy - p[1];
            x += (d * ex - b * ey) / det; z += (-c * ex + a * ey) / det;
            if (Math.abs(ex) + Math.abs(ey) < 1e-4) break;
        }
        return { x: x, z: z };
    }
    // 每件家具壓在地上那塊換成地板公尺（o._foot），排前後和找路都用
    function feet(R, objs) { Object.keys(objs).forEach(function (k) { var o = objs[k]; o._foot = (o.footprint || []).map(function (q) { return floorAt(R, q[0], q[1]); }); }); }

    // 房間殼最後一段 <g> 是前面那道矮牆（漸層 gLipF）：抽出來當最靠前的一件排，靠前的人腳才會被它擋住
    function splitLip(R) {
        var base = R.svg.replace(/<\/svg>\s*$/, ''), cut = base.lastIndexOf('</g>') + 4, lip = base.slice(cut);
        if (cut > 4 && /gLipF/.test(lip)) return { base: base.slice(0, cut), lip: lip };
        return { base: base, lip: '' };
    }
    function lipFoot(R) { var D = R.dims; return [{ x: -D.w / 2, z: 0 }, { x: D.w / 2, z: 0 }, { x: D.w / 2, z: D.iF }, { x: -D.w / 2, z: D.iF }]; }

    // 排前後：回傳 { base:房間殼（沒有 </svg>）, seq:[{ id, svg, person? }] }。objs 要先 feet() 過。
    //   people 不會被改動（照遠到近排的是複本）；同距離的人保持傳進來的順序（Array.prototype.sort 是穩定排序）。
    function order(R, objs, people) {
        var seq = Object.keys(objs).map(function (id) { return [id, objs[id]]; })
            .sort(function (a, b) { return (b[1].depth || 0) - (a[1].depth || 0); })
            .map(function (e) { return { id: isNaN(+e[0]) ? e[0] : +e[0], o: e[1], svg: e[1].svg }; });
        var sp = splitLip(R);
        if (sp.lip) seq.push({ id: 'lip', o: { depth: 0, _foot: lipFoot(R) }, svg: sp.lip });
        people.slice().sort(function (a, b) { return camD(R, b.x, b.z) - camD(R, a.x, a.z); }).forEach(function (p) {
            var dp = camD(R, p.x, p.z), at = 0, after = p.after || [], before = p.before || null;
            seq.forEach(function (e, i) {
                var behind;
                if (e.o) {
                    var q = e.o._foot && e.o._foot.length ? nearOn(e.o._foot, p) : null;
                    behind = q ? camD(R, q.x, q.z) >= dp - 1e-6 : (e.o.depth || 0) >= dp;
                    if (after.indexOf(e.id) >= 0) behind = true;
                    if (before && before.indexOf(e.id) >= 0) behind = false;
                } else behind = camD(R, e.x, e.z) >= dp;
                if (behind) at = i + 1;
            });
            if (before && before.length) { var bi = seq.findIndex(function (e) { return before.some(function (k) { return String(k) === String(e.id); }); }); if (bi >= 0 && at > bi) at = bi; }
            seq.splice(at, 0, { x: p.x, z: p.z, svg: p.svg, person: p });
        });
        return { base: sp.base, seq: seq };
    }

    // ── 走路：地板切成 cell 公尺的格子，家具（外擴 pr）和牆邊算擋住，A* 走 8 方向，再拉直成幾段
    // 同一份地面索引供找路、試放與坐下使用。格子只篩候選，距離用家具的真實邊線。
    function occupancy(R, objs, CELL, PR) {
        const D = R.dims, nx = Math.max(1, Math.round((D.iR - D.iL) / CELL)), nz = Math.max(1, Math.round((D.iB - D.iF) / CELL));
        const cw = (D.iR - D.iL) / nx, ch = (D.iB - D.iF) / nz;
        const ctr = (i, j) => ({ x: D.iL + (i + .5) * cw, z: D.iF + (j + .5) * ch });
        const cellOf = p => [Math.max(0, Math.min(nx - 1, Math.floor((p.x - D.iL) / cw))), Math.max(0, Math.min(nz - 1, Math.floor((p.z - D.iF) / ch)))];
        const block = new Uint8Array(nx * nz), bins = [];
        function visit(box, fn) {
            const [i0, j0] = cellOf({ x: box[0], z: box[2] }), [i1, j1] = cellOf({ x: box[1], z: box[3] });
            for (let j = j0; j <= j1; ++j) for (let i = i0; i <= i1; ++i) fn(i + j * nx, i, j);
        }
        visit([D.iL, D.iR, D.iF, D.iB], (k, i, j) => {
            const c = ctr(i, j);
            if (Math.min(c.x - D.iL, D.iR - c.x, D.iB - c.z) < PR * .8) block[k] = 1;
        });
        for (const [id, ob] of Object.entries(objs)) {
            const poly = ob._foot;
            if (ob.flat || !poly || poly.length < 3) continue;
            const xs = poly.map(p => p.x), zs = poly.map(p => p.z);
            visit([Math.min(...xs) - PR, Math.max(...xs) + PR, Math.min(...zs) - PR, Math.max(...zs) + PR], (k, i, j) => {
                (bins[k] ||= []).push(id);
                if (block[k]) return;
                const c = ctr(i, j), q = nearOn(poly, c);
                if (Math.hypot(q.x - c.x, q.z - c.z) < PR) block[k] = 1;
            });
        }
        function nearby(box) {
            const ids = new Set();
            visit(box, k => bins[k]?.forEach(id => ids.add(id)));
            return ids;
        }
        return { nx, nz, ctr, block, cellOf, nearby };
    }
    function findPath(R, objs, from, to, nearestFree, opt) {
        opt = opt || {};
        var CELL = opt.cell || .06, PR = opt.pr || .13, i, j;
        const { nx, nz, ctr, block, cellOf } = opt.grid || occupancy(R, objs, CELL, PR);
        var free = function (a, b) { return a >= 0 && b >= 0 && a < nx && b < nz && !block[a + b * nx]; };
        var s0 = cellOf(from), g0 = cellOf(to), si = s0[0], sj = s0[1], gi = g0[0], gj = g0[1];
        // 讀檔或家具移位後，起點可能落在障礙內。先退出最近的空格再尋路。
        const recover = !free(si, sj);
        if (recover) {
            let best = Infinity;
            for (i = 0; i < nx; ++i) for (j = 0; j < nz; ++j) if (free(i, j)) {
                const q = ctr(i, j), dist = Math.hypot(from.x-q.x, from.z-q.z);
                if (dist < best) { best = dist; si = i; sj = j; }
            }
        }
        if (!free(gi, gj) || nearestFree) {
            var toBlocked = !free(gi, gj), bd = 1e9, bi = gi, bj = gj;
            for (i = 0; i < nx; i++) for (j = 0; j < nz; j++) if (free(i, j)) { var cc = ctr(i, j), d = Math.hypot(cc.x - to.x, cc.z - to.z); if (d < bd) { bd = d; bi = i; bj = j; } }
            gi = bi; gj = bj; if (nearestFree || toBlocked) to = ctr(gi, gj);
        }
        var N = nx * nz, g = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), open = [si + sj * nx];
        g[si + sj * nx] = 0;
        var goal = gi + gj * nx, h = function (k) { return Math.hypot((k % nx) - gi, Math.floor(k / nx) - gj); };
        var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
        while (open.length) {
            var b0 = 0; for (var k = 1; k < open.length; k++) if (g[open[k]] + h(open[k]) < g[open[b0]] + h(open[b0])) b0 = k;
            var cur = open.splice(b0, 1)[0]; if (cur === goal) break; if (done[cur]) continue; done[cur] = 1;
            var ci = cur % nx, cj = Math.floor(cur / nx);
            for (var di = 0; di < DIRS.length; di++) {
                var ddx = DIRS[di][0], ddz = DIRS[di][1], ni = ci + ddx, nj = cj + ddz; if (!free(ni, nj)) continue;
                if (ddx && ddz && (!free(ci + ddx, cj) || !free(ci, cj + ddz))) continue;   // 斜走不切家具角
                var kk = ni + nj * nx, ng = g[cur] + (ddx && ddz ? 1.414 : 1);
                if (ng < g[kk]) { g[kk] = ng; prev[kk] = cur; open.push(kk); }
            }
        }
        if (g[goal] === Infinity || !free(gi, gj)) return opt.strict ? null : [from, to];
        var cells = []; for (var kq = goal; kq >= 0; kq = prev[kq]) cells.unshift(ctr(kq % nx, Math.floor(kq / nx)));
        var clear = function (a, b) { var n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL / 3)); for (var m = 1; m < n; m++) { var c2 = cellOf({ x: a.x + (b.x - a.x) * m / n, z: a.z + (b.z - a.z) * m / n }); if (!free(c2[0], c2[1])) return false; } return true; };
        var pts = [cells[0]], ii = 0;
        while (ii < cells.length - 1) { var jj = cells.length - 1; while (jj > ii + 1 && !clear(cells[ii], cells[jj])) jj--; pts.push(cells[jj]); ii = jj; }
        var path = [from].concat(pts.slice(recover ? 0 : 1), [to]);
        // 最後一小截轉彎點拿掉：到點前一下突然轉向很明顯
        return path.filter(function (q, m) { return !m || m === path.length - 1 || Math.hypot(q.x - path[m + 1].x, q.z - path[m + 1].z) > 0.08; });
    }
    function pathLen(path) { var L = 0; for (var k = 1; k < path.length; k++) L += Math.hypot(path[k].x - path[k - 1].x, path[k].z - path[k - 1].z); return L; }
    // 走了 e 秒在哪、往哪個方向（dx,dz 是 0.1 公尺長的方向向量，給判斷正面／側面／背面用）
    function walkAt(path, e, speed) {
        var d = Math.max(0, e * (speed || 0.55));
        for (var k = 1; k < path.length; k++) {
            var a = path[k - 1], b = path[k], L = Math.hypot(b.x - a.x, b.z - a.z);
            if (d <= L || k === path.length - 1) { var u = L ? Math.min(1, d / L) : 1; return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, dx: (b.x - a.x) / (L || 1) * .1, dz: (b.z - a.z) / (L || 1) * .1 }; }
            d -= L;
        }
        var e0 = path[path.length - 1]; return { x: e0.x, z: e0.z, dx: 0, dz: -.1 };
    }
    // 走的方向 → 衣櫥的面向：橫向為主＝側面（往右走要鏡像）、往鏡頭＝正面、往裡面＝背面
    function walkView(R, w) {
        var q0 = R.project(w.x, 0, w.z), q1 = R.project(w.x + w.dx, 0, w.z + w.dz), sx = q1[0] - q0[0], sy = q1[1] - q0[1];
        var view = Math.abs(sx) > Math.abs(sy) * 1.1 ? 'side' : sy > 0 ? 'front' : 'back';
        return { view: view, mirror: view === 'side' && sx > 0 };
    }

    // ── 打光那層：office-walls 的 light() 會用 mix-blend-mode（screen／multiply）。
    //   分開烤再疊會失去混色，所以照混色模式拆成幾張，canvas 用同名的 globalCompositeOperation 疊，結果跟整張一起畫一樣。
    //   拆法：<defs>、<clipPath>…這些容器裡的東西全部保留；容器外的自閉合圖形只留這一張的模式。
    var KEEP = { defs: 1, clipPath: 1, mask: 1, filter: 1, radialGradient: 1, linearGradient: 1, pattern: 1 };
    function splitBlend(svg) {
        var modes = {}, re = /mix-blend-mode:\s*([\w-]+)/g, m;
        while ((m = re.exec(svg))) modes[m[1]] = 1;
        var list = ['normal'].concat(Object.keys(modes));
        // 包在有 clip-path／mask／filter／opacity 的 <g> 裡＝瀏覽器把那組當獨立一層（isolation），
        //   裡面的混色只跟同組透明底混，等於一般疊色：這種歸 normal 那張
        var ISO = /\s(clip-path|mask|filter|opacity)=/;
        return list.map(function (mode) {
            var out = '', depth = 0, last = 0, gs = [], tag = /<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g, t;
            while ((t = tag.exec(svg))) {
                var close = !!t[1], name = t[2], self = !!t[4];
                if (KEEP[name] && !self) { depth += close ? -1 : 1; continue; }
                if (name === 'g' && !self) { if (close) gs.pop(); else gs.push(ISO.test(t[3])); continue; }
                if (depth > 0 || !self || name === 'svg') continue;
                var bm = gs.indexOf(true) >= 0 ? 'normal' : (/mix-blend-mode:\s*([\w-]+)/.exec(t[3]) || [0, 'normal'])[1];
                if (bm !== mode) { out += svg.slice(last, t.index); last = t.index + t[0].length; }
            }
            out += svg.slice(last);
            return { mode: mode, svg: out.replace(/;?\s*mix-blend-mode:\s*[\w-]+/g, '') };
        });
    }

    // ── 外部圖片換成 data URL：SVG 當 <img>／Image 載入時，裡面 <image href="https://…"> 一律不會去抓（不報錯、只是空白），
    //   所以烤成點陣圖之前，先把 http(s) 的 href 抓下來換成 data URL。同一個網址整頁只抓一次；抓不到就照原樣留著（那張圖不顯示）。
    //   素材走 GitHub raw（有回 Access-Control-Allow-Origin *），fetch 用 cors 模式。
    var _imgData = {};
    function fetchDataUrl(u) {
        if (!_imgData[u]) _imgData[u] = fetch(u, { mode: 'cors' }).then(function (r) {
            if (!r.ok) throw new Error(r.status);
            return r.blob();
        }).then(function (b) {
            return new Promise(function (ok, no) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = no; fr.readAsDataURL(b); });
        }).catch(function () { return null; });
        return _imgData[u];
    }
    function inlineImages(svg) {
        var rx = /(\shref|\sxlink:href)="(https?:\/\/[^"]+)"/g, urls = [], m;
        while ((m = rx.exec(svg))) if (urls.indexOf(m[2]) < 0) urls.push(m[2]);
        if (!urls.length) return Promise.resolve(svg);
        return Promise.all(urls.map(fetchDataUrl)).then(function (ds) {
            return svg.replace(rx, function (all, attr, u) { var d = ds[urls.indexOf(u)]; return d ? attr + '="' + d + '"' : all; });
        });
    }

    // ── 場景
    //   R：房間；opt.viewBox＝最後要用的 [x,y,w,h]（房門、電視比牆高時往上加高；沒給＝R.svg 原本的）；
    //   opt.light＝蓋在最上面的打光 svg 片段（可空）；opt.scale＝點陣圖每單位幾 px（預設 1）。
    function scene(R, opt) {
        opt = opt || {};
        var vb0 = (/viewBox="([^"]+)"/.exec(R.svg) || [0, '0 0 100 100'])[1].split(/\s+/).map(Number);
        var vb = opt.viewBox || vb0, SC = opt.scale || 1;
        var W = Math.round(vb[2] * SC), H = Math.round(vb[3] * SC);
        var head = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb.join(' ') + '" width="' + W + '" height="' + H + '">';
        var sp = splitLip(R);
        // 房間殼裡的 <defs>（地板、牆的漸層、矮牆的 gLipF）：每一段都要帶，被抽出去的矮牆才找得到它的漸層
        var defs = (sp.base.match(/<defs[\s\S]*?<\/defs>/g) || []).join('');
        var shellBody = sp.base.replace(/^<svg[^>]*>/, '');
        var lightParts = opt.light ? splitBlend(opt.light) : [];
        var statics = {}, cache = {}, stats = { hit: 0, miss: 0 };

        function rasterize(body) {
            return inlineImages(head + defs + body + '</svg>').then(function (src) { return new Promise(function (ok, no) {
                var url = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' }));
                var im = new Image();
                im.onload = function () { URL.revokeObjectURL(url); ok(im); };
                im.onerror = function () { URL.revokeObjectURL(url); no(new Error('svg raster failed')); };
                im.src = url;
            }); });
        }
        // 快取存成點陣（canvas）：SVG 來源的 Image 每次 drawImage 都會重新算向量，存成點陣後疊上去只是貼圖
        function toBitmap(im) {
            var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
            cv.getContext('2d').drawImage(im, 0, 0, W, H);
            return cv;
        }
        function cached(key, body) {
            if (cache[key]) { stats.hit++; return cache[key]; }
            stats.miss++;
            return (cache[key] = rasterize(body).then(toBitmap));
        }

        // 帶 key 的動態圖最多留 maxDyn 張，先進先丟（動作一直繞圈時會一直命中，不會一直長）
        var MAXDYN = opt.maxDyn || 400, dynKeys = [];
        function trim() {
            Object.keys(cache).forEach(function (k) { if (k.charAt(0) === '@' && dynKeys.indexOf(k) < 0) dynKeys.push(k); });
            while (dynKeys.length > MAXDYN) delete cache[dynKeys.shift()];
        }

        var api = {
            R: R, width: W, height: H, viewBox: vb, stats: stats,
            // 進房間：記下這間所有家具（沒人用時的樣子），烤底圖（房間殼）和打光
            enter: function (objs) {
                statics = objs; feet(R, statics);
                var jobs = [cached('#shell', shellBody)];
                lightParts.forEach(function (L, i) { jobs.push(cached('#light' + i, L.svg)); });
                return Promise.all(jobs);
            },
            // 家具擺法改了（搬家具、開關燈這種持久的改變）：換掉那幾件、丟掉含它們的段
            update: function (objs) {
                feet(R, objs);
                Object.keys(objs).forEach(function (id) {
                    statics[id] = objs[id];
                    Object.keys(cache).forEach(function (k) { if (k.charAt(0) !== '#' && ('|' + k + '|').indexOf('|' + id + '|') >= 0) delete cache[k]; });
                });
            },
            // 這一格：dyn＝這一格正在動的家具（id → ob，會蓋掉同 id 的靜態那件；值為 null＝這一格不畫那件）；people＝人
            //   回傳 { svg:整張（對答案用）, runs:[{ key? , svg }] }：有 key 的是靜態段（可快取）
            frame: function (dyn, people) {
                dyn = dyn || {};
                feet(R, dyn);
                var objs = {}, dynIds = {};
                Object.keys(statics).forEach(function (id) { if (!(id in dyn)) objs[id] = statics[id]; });
                Object.keys(dyn).forEach(function (id) { if (dyn[id]) { objs[id] = dyn[id]; dynIds[id] = 1; } });
                var od = order(R, objs, people || []), runs = [], cur = null;
                od.seq.forEach(function (e) {
                    var isStatic = !e.person && !dynIds[String(e.id)];
                    if (isStatic) {
                        if (!cur) { cur = { ids: [], svg: '' }; runs.push(cur); }
                        cur.ids.push(String(e.id)); cur.svg += e.svg;
                    } else {
                        // 動態的也可以帶 key（呼叫端保證同一個 key 畫出來一樣，例如「誰＋動作＋時間取 1/10 秒」）：有 key 就進快取
                        cur = null;
                        var dk = e.person ? e.person.key : (e.o && e.o.key);
                        runs.push(dk != null ? { svg: e.svg, dyn: true, key: '@' + dk } : { svg: e.svg, dyn: true });
                    }
                });
                runs.forEach(function (r) { if (!r.dyn) r.key = r.ids.join('|'); });
                trim();
                var full = od.base + od.seq.map(function (e) { return e.svg; }).join('') + (opt.light || '') + '</svg>';
                return { svg: full, runs: runs };
            },
            // 畫到 canvas：底圖 → 每段（靜態段走快取）→ 打光（照混色模式）
            paint: function (ctx, fr) {
                var jobs = [cached('#shell', shellBody)].concat(fr.runs.map(function (r) { return r.key ? cached(r.key, r.svg) : rasterize(r.svg); }));
                var lj = lightParts.map(function (L, i) { return cached('#light' + i, L.svg); });
                return Promise.all(jobs.concat(lj)).then(function (ims) {
                    ctx.clearRect(0, 0, W, H);
                    for (var i = 0; i < jobs.length; i++) ctx.drawImage(ims[i], 0, 0, W, H);
                    lightParts.forEach(function (L, k) {
                        ctx.globalCompositeOperation = L.mode === 'normal' ? 'source-over' : L.mode;
                        ctx.drawImage(ims[jobs.length + k], 0, 0, W, H);
                    });
                    ctx.globalCompositeOperation = 'source-over';
                });
            },
            // 前景：站在 (x,z) 的人前面那幾件靜態家具＋矮牆（一張圖蓋在人上面就好，給只疊一個人的畫法用）
            foreground: function (x, z) {
                var fr = api.frame({}, [{ x: x, z: z, svg: '' }]), k = fr.runs.findIndex(function (r) { return r.dyn; });
                var front = fr.runs.slice(k + 1).filter(function (r) { return r.key; });
                var key = front.map(function (r) { return r.key; }).join('|');
                return { key: key, svg: front.map(function (r) { return r.svg; }).join(''), image: key ? cached(key, front.map(function (r) { return r.svg; }).join('')) : Promise.resolve(null) };
            },
            clear: function () { cache = {}; }
        };
        return api;
    }

    var API = {
        stageAt: stageAt, loopTime: loopTime,
        camD: camD, nearOn: nearOn, inPoly: inPoly, floorAt: floorAt, feet: feet,
        splitLip: splitLip, order: order, splitBlend: splitBlend,
        occupancy: occupancy, findPath: findPath, pathLen: pathLen, walkAt: walkAt, walkView: walkView,
        scene: scene
    };
    window.OS_ROOM_LIVE = API;
    try { if (window.parent && window.parent !== window) window.parent.OS_ROOM_LIVE = API; } catch (e) { /* 跨網域的外層讀不到，略過 */ }
})();
