// [檔案] core/void/lobby_cafe_prep.js
// ☕ 書咖店員備餐那幾秒：櫃檯上兩隻拳頭搓一團泡泡蓋住盤子，頭上小框播這道菜在後廚怎麼做出來的（做菜縮時），最後泡泡散開露出成品。
//   畫法照書咖第一輪交件「泡泡手 v3」（layout.html 的 prep／foam／bubble），座標以小樣那隻 184 寬的店員為 1、照這位的寬度縮。
//   誰叫：lobby_cafe_regulars.js 的送餐流程（prep／gprep 那段開始叫 start、離開那段叫 stop）。
//   資料：OS_CAFE_KITCHEN.replayOf(菜名)（後廚上架時存的那串小圖＋成品照）；找不到那道菜＝只有進度條、泡泡散開不露東西。
//   只演給人看：不扣料、不加錢、不改備餐秒數；一次只有一份，演完或被叫停就拆掉畫布、放掉圖。
(function () {
    'use strict';
    const W = window.parent || window;
    const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAIBTAA7';
    const U = 5;                        // 小樣的一段備餐＝5 秒；實際幾秒照呼叫的人給的，時間軸照比例縮放
    const BROWN = '#6b4027';
    const clamp = (x) => Math.min(1, Math.max(0, x));
    const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
    const lerp = (a, b, r) => a + (b - a) * r;

    let cur = null;   // { el, g, crew, t0, dur, frames:[Image], photo, fist, raf }

    function _kitchen() { return W.OS_CAFE_KITCHEN || window.OS_CAFE_KITCHEN; }
    const _img = (src) => new Promise(res => { if (!src) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });

    // 櫃檯檯面在哪（她擺的那張櫃檯）：店員腳底那條線往上一點；拿不到櫃檯就用店員自己的身高估
    function _counterY(crew) {
        const LS = window.LobbyStage, CFG = LS && LS._b && LS._b.CFG;
        const o = CFG && (CFG.layout || []).find(o => /_counter_/.test(o.file || '') && !o._plotOff);
        if (o) { const s = o.s || 1; return o.y + o.h * s * 0.3; }   // 書咖櫃檯那張圖：檯面靠店員那一側約在三成高
        return crew.y - (crew.h || 120) * 0.32;
    }

    function start(crew, item, ms) {
        stop();
        const LS = window.LobbyStage, S = LS && LS._S;
        if (!crew || !S || !S.world || !crew.el || !crew.el.isConnected) return;
        const el = document.createElement('canvas');
        el.className = 'lstage-prep';
        S.world.appendChild(el);
        const c = cur = { el, g: el.getContext('2d'), crew, t0: performance.now(), dur: Math.max(1500, ms || U * 1000), frames: [], photo: null, fist: null, raf: 0 };
        // 圖在背景讀：讀到之前框裡只有進度條
        const K = _kitchen();
        if (K && K.replayOf && item) {
            K.replayOf(item).then(async (rp) => {
                if (cur !== c || !rp) return;
                const [photo, ...frames] = await Promise.all([_img(rp.photo)].concat((rp.frames || []).map(_img)));
                if (cur !== c) return;
                c.photo = photo; c.frames = frames.filter(Boolean);
                if (!c.frames.length && photo) c.frames = [photo];
            }).catch(() => {});
        }
        const LE = window.LobbyEmber;
        if (LE && LE.fistImg) LE.fistImg(crew).then(im => { if (cur === c) c.fist = im; }).catch(() => {});
        const loop = () => {
            if (cur !== c) return;
            if (!el.isConnected || !crew.el || !crew.el.isConnected) { stop(); return; }
            const t = (performance.now() - c.t0) / c.dur;
            if (t >= 1) { stop(); return; }
            try { _paint(c, t * U); } catch (e) { console.warn('[CafePrep] 畫不出來', e); stop(); return; }
            c.raf = requestAnimationFrame(loop);
        };
        c.raf = requestAnimationFrame(loop);
    }

    function stop() {
        const c = cur;
        if (!c) return;
        cur = null;
        cancelAnimationFrame(c.raf);
        try { c.el.width = c.el.height = 0; c.el.remove(); } catch (e) {}
        c.frames.concat(c.photo ? [c.photo] : []).forEach(im => { try { im.src = BLANK; } catch (e) {} });   // 放掉解碼過的圖
        c.frames = []; c.photo = null;
    }

    // ── 一格：畫布蓋住「頭上小框」到「櫃檯檯面」那一塊，座標換成小樣那套（k＝這位的寬 ÷ 184）──
    function _paint(c, u) {
        const crew = c.crew, S = window.LobbyStage._S;
        const h = crew.h || 120, w = crew.frameW && crew.frameH ? h * crew.frameW / crew.frameH : h * 423 / 487;
        const k = w / 184;
        const cy = _counterY(crew), headY = crew.y - h * 0.93;
        const left = crew.x - 80 * k, top = Math.min(headY - 104 * k, cy - 260 * k), right = crew.x + 80 * k, bottom = cy + 18 * k;
        const cw = right - left, ch = bottom - top;
        const px = Math.min(3, (window.devicePixelRatio || 1) * ((S && S.scale) || 1));
        const el = c.el, W0 = Math.max(1, Math.round(cw * px)), H0 = Math.max(1, Math.round(ch * px));
        if (el.width !== W0 || el.height !== H0) { el.width = W0; el.height = H0; }
        el.style.left = left.toFixed(1) + 'px'; el.style.top = top.toFixed(1) + 'px';
        el.style.width = cw.toFixed(1) + 'px'; el.style.height = ch.toFixed(1) + 'px';
        const g = c.g;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W0, H0);
        g.setTransform(px * k, 0, 0, px * k, (crew.x - left) * px, (cy - top) * px);   // 原點＝店員正前方的檯面
        _prep(g, c, u, (headY - cy) / k);
    }

    // 以下照小樣 prep(u)：cx,cy 換成原點；頭上小框的位置改成跟著這位的頭頂
    function _prep(C, c, u, headY) {
        const busy = ease(u / .35) * ease((4.6 - u) / .45), z = ease(u / .17) * ease((5 - u) / .22);
        const r = u * 12.8 + .9 * Math.sin(u * 3.3);
        if (u >= 3.96 && c.photo) _group(C, 0, 0, z, () => _meal(C, c.photo, 0, -12, 60));
        _foam(C, u);
        const fist = (dir) => {
            const phase = r + (dir < 0 ? Math.PI : 0), strike = (1 + Math.sin(phase)) * .5;
            const s = dir > 0 ? 1 : -1;
            const x = s * lerp(41, 22 + 7 * Math.cos(phase) + 4 * Math.sin(u * 4.5), busy);
            const y = lerp(-32, -38 + 29 * strike + 2 * Math.sin(u * 5), busy);
            const turn = dir * (.25 + busy * (.42 * Math.cos(phase) - .28));
            const squash = Math.pow(strike, 5) * busy;
            if (busy > .05) {
                _ell(C, x, 0, 11 + 2 * strike, 3, 'rgba(150,83,28,.16)');
                if (strike > .77) _group(C, x + s * 14, y - 6, busy, () => _draw(C, 'M0 1L5 -3M1 6L8 6', null, '#fff3cf', 2.6), s * .22);
            }
            _group(C, x, y, 1, () => {
                C.scale(-s * (1 + .10 * squash), 1 - .10 * squash);
                if (c.fist) { const fw = 38, fh = fw * c.fist.naturalHeight / c.fist.naturalWidth; C.drawImage(c.fist, -fw / 2, -fh / 2, fw, fh); }
                else { _ell(C, 0, 0, 16, 15, '#d9a07e'); _ell(C, 0, 0, 14.5, 13.5, '#f8dcc4'); }
            }, turn);
        };
        fist(-1); fist(1);
        if (u > 4) { const a = ease((u - 4) / .18) * ease((4.99 - u) / .25); _sparkle(C, -25, -27, a * .96); _sparkle(C, 23, -34, a * .8); }
        const by = headY - 48;   // 小框的中心：框高 91，底邊貼頭頂
        _bubble(C, 4, by, 116, 91, z, 0, () => {
            const frac = clamp((u - .18) / 3.9);
            // 張與張之間淡過去：以前存的菜只有八張以內，硬切像在翻投影片
            const n = c.frames.length, p = frac * (n - 1), i = Math.min(n - 1, Math.floor(p)), t = p - i;
            if (n) _fit(C, c.frames[i], -51, -43, 102, 76.5);
            if (i < n - 1 && t > .35) { C.save(); C.globalAlpha *= Math.min(1, (t - .35) / .5); _fit(C, c.frames[i + 1], -51, -43, 102, 76.5); C.restore(); }
            _round(C, -38, 31, 76, 5, 2.5, '#e7d4b9');
            _round(C, -38, 31, Math.max(3, 76 * frac), 5, 2.5, '#538677');
        });
    }
    function _foam(C, u) {
        const open = ease((u - 4.02) / .48), z = ease(u / .22) * (1 - open), r = u * 12.8;
        if (z > 0) {
            _group(C, 0, 0, z, () => {
                _ell(C, 0, 6, 41, 7, 'rgba(135,86,52,.29)');
                const lumps = Array.from({ length: 8 }, (_, i) => { const a = i * .7854 + .14 * Math.cos(r + i); return [25 * Math.cos(a), -12 + 9 * Math.sin(a) + 2 * Math.cos(r + i), 13 + 2 * Math.sin(1.5 * r + i * 2)]; });
                for (const d of [1, 0]) {
                    for (const [a, b, h] of lumps) _ell(C, a, b + d, h + 1.15 * d, h + 1.15 * d, d ? '#ce905c' : '#fff1cf');
                    _ell(C, 0, -13, 32, 19, '#fff1cf');
                }
                for (const [a, b, h] of lumps) _ell(C, a, b - 3, h * .92, h * .88, '#fffdf0');
                _ell(C, 0, -16, 30, 16, '#fffdf0');
                for (const i of [-1, 1]) {
                    const q = Math.sin(r + i * 1.57);
                    _ell(C, i * (13 + 3 * q), -20 + 4 * q, 14, 14, '#ffe7c2');
                    _ell(C, i * (13 + 3 * q), -22 + 4 * q, 14, 13, '#fffbee');
                    _ell(C, i * 15 - 3, -29 + 4 * q, 4, 2, '#fff');
                }
                _ell(C, 0, -12, 16, 12, '#fffbee');
            });
        }
        for (let i = 0; i < 9; i++) {
            const q = (u * 1.31 + i * .31) % 1, dir = i % 2 ? 1 : -1;
            const a = dir * (9 + 21 * q + 11 * Math.cos(i * 3.4) + open * 21), b = -15 - q * (25 + i % 4 * 7) - open * 5;
            const h = (3.5 + i % 4) * Math.sin(q * Math.PI) * ease(u / .33) * ease((4.61 - u) / .3);
            if (h > .1) { _ell(C, a, b, h + 1, h + 1, '#dfad73'); _ell(C, a, b, h, h, '#fff4d9'); _ell(C, a - h * .3, b - h * .4, h * .42, h * .32, '#fff'); }
        }
    }
    function _bubble(C, x, y, w, h, z, tail, fn) {
        if (z < .01) return;
        _group(C, x, y, z, () => {
            C.save(); C.shadowColor = 'rgba(87,41,19,.31)'; C.shadowBlur = 14; C.shadowOffsetY = 6;
            _round(C, -w / 2, -h / 2, w, h, Math.min(27, h * .37), '#fffbec', BROWN, 2.1); C.restore();
            _draw(C, 'M' + (tail - 11) + ' ' + (h / 2 - 1) + ' q10 9 4 16 q16 -6 16 -16', '#fffbec', BROWN, 2);
            _round(C, -w / 2 + 5, -h / 2 + 5, w - 10, h - 10, Math.min(23, h * .3), '#fffbec', '#e8c694', 1.1);
            fn();
        });
    }
    function _sparkle(C, x, y, s) { if (s > .01) _group(C, x, y, s, () => _draw(C, 'M0 -9 Q1 -1 7 0Q1 1 0 9Q-1 1 -7 0Q-1 -1 0 -9', '#ffe080', '#aa6525', .95)); }
    function _meal(C, im, x, y, size) { const f = size * 1.14 / Math.max(im.naturalWidth, im.naturalHeight); C.drawImage(im, x - im.naturalWidth * f / 2, y - im.naturalHeight * f / 2, im.naturalWidth * f, im.naturalHeight * f); }
    function _fit(C, im, x, y, w, h) { const f = Math.min(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * f, dh = im.naturalHeight * f; C.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); }
    function _group(C, x, y, s, fn, rot) { C.save(); C.translate(x, y); if (rot) C.rotate(rot); C.scale(s, s); fn(); C.restore(); }
    function _ell(C, x, y, w, h, col) { C.fillStyle = col; C.beginPath(); C.ellipse(x, y, Math.max(0, w), Math.max(0, h), 0, 0, Math.PI * 2); C.fill(); }
    function _round(C, x, y, w, h, r, col, border, l) { C.fillStyle = col; C.beginPath(); C.roundRect(x, y, w, h, r); C.fill(); if (border) { C.strokeStyle = border; C.lineWidth = l || 1.5; C.stroke(); } }
    function _draw(C, d, col, stroke, w) { const p = new Path2D(d); if (col) { C.fillStyle = col; C.fill(p); } if (stroke) { C.lineCap = 'round'; C.lineJoin = 'round'; C.strokeStyle = stroke; C.lineWidth = w || 1.5; C.stroke(p); } }

    window.LobbyCafePrep = { start, stop, playing: () => !!cur };
})();
