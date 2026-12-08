// =========================================================
// [檔案] core/aurelia_pxbase.js
// 職責：各遊戲共用的「視差底」程式那半（PxBase）。樣式在 css/aurelia_pxbase.css（pxb-）。
//   net(W, H, seed)      很淡的點線網格＋兩條串接的 SVG 字串（同一個 seed 畫出同一張）
//   mountNet(host, seed) 量 host 的大小，把網格墊在最底下（舊的先拿掉）；回傳用掉的 seed
//   title(zh, en)        標題（左邊一根軸）的 HTML
//   foot(parts)          窗底狀態列的 HTML：{ name, mid, end }
//   list(rowsHtml)       清單外框：直軸、會滑的金點、直的螺旋
//   listPlace(list, o)   把金點放到 .pxb-li.is-on；o.from＝上一次的位置（數字）就從那裡滑過來、拖螺旋；回傳這次的位置
//   tabsPlace(tabs, anim) 分頁底下那段金線對到 .pxb-tab.is-on；anim＝滑過去（換格時），不給＝直接放好（剛打開）
// 不跑計時器、不常駐動畫：網格是一張靜態 SVG，金點和螺旋只在換列那一下動。
// =========================================================
(function () {
    const win = window.parent || window;

    // 同一個 seed 每次畫出一樣的串接（同一扇窗重畫內容時線不會亂跳）；新開一扇窗換一個 seed
    function rng(seed) { let s = (seed >>> 0) % 233280 || 1; return () => (s = (s * 9301 + 49297) % 233280) / 233280; }
    function net(W, H, seed) {
        W = Math.max(64, Math.round(W)); H = Math.max(64, Math.round(H));
        const C = 32, cols = Math.floor(W / C), rows = Math.floor(H / C), rnd = rng(seed);
        let g = '', d = '', ln = '', on = '';
        for (let x = 1; x <= cols; x++) g += `<line class="g" x1="${x * C}" y1="0" x2="${x * C}" y2="${H}"/>`;
        for (let y = 1; y <= rows; y++) g += `<line class="g" x1="0" y1="${y * C}" x2="${W}" y2="${y * C}"/>`;
        for (let x = 1; x <= cols; x++) for (let y = 1; y <= rows; y++) d += `<circle class="d" cx="${x * C}" cy="${y * C}" r="1.4"/>`;
        for (let k = 0; k < 2 && cols > 1 && rows > 0; k++) {
            let x = k === 0 ? 1 + Math.floor(rnd() * cols / 2) : Math.ceil(cols / 2) + 1 + Math.floor(rnd() * cols / 2), y = 1 + Math.floor(rnd() * rows);
            x = Math.min(cols, x);
            const pts = [[x, y]], n = 6 + Math.floor(rnd() * 4);
            for (let i = 0; i < n; i++) {
                const r = rnd();
                const dx = r < .35 ? 1 : r < .5 ? -1 : r < .7 ? 0 : (rnd() < .5 ? 1 : -1);
                const dy = r >= .35 && r < .7 ? (rnd() < .5 ? 1 : -1) : r >= .7 ? (rnd() < .5 ? 1 : -1) : 0;
                x = Math.max(1, Math.min(cols, x + dx)); y = Math.max(1, Math.min(rows, y + dy)); pts.push([x, y]);
            }
            ln += `<polyline class="ln" points="${pts.map(p => p[0] * C + ',' + p[1] * C).join(' ')}"/>`;
            pts.forEach((p, i) => { const hot = i === pts.length - 1 && k === 0; on += `<circle class="${hot ? 'hot' : 'on'}" cx="${p[0] * C}" cy="${p[1] * C}" r="${hot ? 3 : 2}"/>`; });
        }
        return `<svg class="pxb-net" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${g}${d}${ln}${on}</svg>`;
    }
    function mountNet(host, seed) {
        if (!host) return seed;
        if (!seed) seed = 1 + Math.floor(Math.random() * 233279);
        const old = host.querySelector(':scope > .pxb-net'); if (old) old.remove();
        host.insertAdjacentHTML('afterbegin', net(host.clientWidth, host.clientHeight, seed));
        return seed;
    }

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    function title(zh, en) { return `<span class="pxb-ttl"><b>${esc(zh)}</b>${en ? `<small>${esc(en)}<i>// LUNA-VII</i></small>` : ''}</span>`; }
    function foot(p) {
        p = p || {};
        return `<div class="pxb-foot" aria-hidden="true"><span class="plus">+</span><b>${esc(p.name)}</b><span class="on">ONLINE</span><span>${esc(p.mid)}</span><span class="end">${esc(p.end)}</span><span class="plus">+</span></div>`;
    }

    // 螺旋帶：沿著一條直軸繞幾圈的正弦帶子，寬度兩頭收到 0（尖頭）；直的那條把 x、y 對調
    function ribbon(W, H, periods, amp, maxW) {
        const n = 160, cy = H / 2, L = [], R = [];
        for (let i = 0; i <= n; i++) {
            const t = i / n, x = t * W, a = t * periods * 2 * Math.PI, y = cy + amp * Math.sin(a);
            const dy = amp * periods * 2 * Math.PI / W * Math.cos(a), l = Math.hypot(1, dy), nx = -dy / l, ny = 1 / l;
            const w = maxW / 2 * Math.pow(Math.sin(Math.PI * t), .7) * (.55 + .45 * Math.abs(Math.cos(a)));
            L.push([x + nx * w, y + ny * w]); R.push([x - nx * w, y - ny * w]);
        }
        const f = (q) => q[0].toFixed(1) + ' ' + q[1].toFixed(2);
        return 'M' + L.map(f).join('L') + 'L' + R.reverse().map(f).join('L') + 'Z';
    }
    let _hxv = '';
    const hxv = () => _hxv || (_hxv = `<svg class="pxb-hxv" viewBox="0 0 14 300" preserveAspectRatio="none" aria-hidden="true"><g transform="matrix(0 1 1 0 0 0)"><line class="ax" x1="0" y1="7" x2="300" y2="7"/><path d="${ribbon(300, 14, 4, 4.6, 3.2)}"/></g></svg>`);
    function list(rowsHtml, cls) { return `<div class="pxb-list${cls ? ' ' + cls : ''}">${hxv()}<i class="pxb-ink" aria-hidden="true"></i>${rowsHtml}</div>`; }

    function listPlace(el, o) {
        o = o || {};
        if (!el) return null;
        const on = el.querySelector(':scope > .pxb-li.is-on');
        el.classList.toggle('has-on', !!on);
        if (!on) return null;
        const anchor = o.anchor ? on.querySelector(o.anchor) : null;
        const ty = on.offsetTop + (anchor ? anchor.offsetTop : 0), th = anchor ? anchor.offsetHeight : on.offsetHeight;
        el.style.setProperty('--pxb-th', th + 'px');
        const from = typeof o.from === 'number' ? o.from : null;
        if (from === null || from === ty) { el.classList.add('no-anim'); el.style.setProperty('--pxb-ty', ty + 'px'); void el.offsetWidth; el.classList.remove('no-anim'); return ty; }
        el.classList.add('no-anim'); el.style.setProperty('--pxb-ty', from + 'px'); void el.offsetWidth; el.classList.remove('no-anim');
        el.dataset.dir = ty > from ? 'down' : 'up';
        el.classList.remove('is-moving'); void el.offsetWidth; el.classList.add('is-moving');
        el.style.setProperty('--pxb-ty', ty + 'px');
        return ty;
    }

    function tabsPlace(el, anim) {
        if (!el) return;
        const b = el.querySelector(':scope > .pxb-tab.is-on');
        let ink = el.querySelector(':scope > .pxb-tink');
        if (!ink) { el.insertAdjacentHTML('afterbegin', '<i class="pxb-tink" aria-hidden="true"></i>'); ink = el.firstElementChild; anim = false; }
        ink.hidden = !b;
        if (!b) return;
        el.classList.toggle('no-anim', !anim);
        el.style.setProperty('--pxb-tx', b.offsetLeft + 'px');
        el.style.setProperty('--pxb-tw', b.offsetWidth + 'px');
        if (!anim) { void el.offsetWidth; el.classList.remove('no-anim'); }
    }

    // ── 開關窗 winFx(el, 'in'|'out', { scrim }) → Promise（true＝播完；被同一扇窗下一次 winFx 搶走＝false）──
    //   左右各一串點線走 L 型：左邊從左下往上、到左上角轉進頂邊往右；右邊從右上往下、到右下角轉進底邊往左。
    //   走過的尾線照「金點經過多久」慢慢淡掉（不留在窗邊跟窗框疊）；金點經過哪一格，那格網格線就從路徑往窗裡長，
    //   長到一半白底浮出、再出內容，網格接成窗自己那張 .pxb-net。開 0.9 秒；播的時候點任何地方直接跳完。
    //   關 0.5 秒不倒著播（倒播要把整條 L 在 0.3 秒內收回去，金點一幀跳一百多 px，看起來卡）：兩條 L 沿窗邊亮起，
    //   再從兩頭往自己的轉角縮（左→左上角、右→右下角），點往轉角流，縮完金點在轉角亮一下就熄；網格線往窗邊收，內容和白底先淡掉。
    //   時間從第一幀畫完才開始算：窗第一次變半透明那幀會重畫整扇窗（慢），算在起跑前，動畫才不會一開始就跳一段。
    //   畫在一張只比窗大一圈的暫時 canvas（播完就拆，不常駐、不留計時器）。大廳設置「演出動畫」關掉或系統要求減少動態＝不演。
    //   內容和網格的淡入靠 .pxb-fx 底下的 --pxb-co／--pxb-no（css/aurelia_pxbase.css），網格中途重畫（ResizeObserver）也照樣吃得到。
    const FXC = { inMs: 900, outMs: 520, path: .62, panel: [.34, .7], co: .5, net: [.6, .9], fade: .8, gfade: [.72, .95], K: 2.3, life: .5, C: 32, M: 40 };
    const BLUE = '150,190,245', GOLD = '244,192,106';
    const _seg = (p, a, b) => Math.max(0, Math.min(1, (p - a) / (b - a)));
    const _eio = t => t <= 0 ? 0 : t >= 1 ? 1 : t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const _sp = {};
    function _sprite(doc, rgb) {
        if (_sp[rgb]) return _sp[rgb];
        const c = doc.createElement('canvas'); c.width = c.height = 64;
        const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(.16, `rgba(${rgb},1)`); gr.addColorStop(.26, `rgba(${rgb},.4)`); gr.addColorStop(.55, `rgba(${rgb},.1)`); gr.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return (_sp[rgb] = c);
    }
    function _pathOf(pts) {
        const segs = []; let len = 0;
        for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push([pts[i - 1], pts[i], l, len]); len += l; }
        const at = (d) => {
            d = Math.max(0, Math.min(len, d));
            for (let i = 0; i < segs.length; i++) { const [a, b, l, s0] = segs[i]; if (d <= s0 + l || i === segs.length - 1) { const t = l ? (d - s0) / l : 0; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; } }
            return pts[0];
        };
        return { len, at };
    }
    function _fxOff(w) {
        try { if (w.localStorage.getItem('aurelia_reveal_fx') === '0') return true; } catch (e) {}
        try { return !!(w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
    }
    function winFx(el, dir, o) {
        o = o || {};
        const open = dir !== 'out';
        if (!el || !el.ownerDocument) return Promise.resolve(true);
        if (el._pxbFx) el._pxbFx(false);   // 上一段還在播（開到一半就關）：先收掉
        const doc = el.ownerDocument, w = doc.defaultView || window;
        const r = el.getBoundingClientRect();
        if (_fxOff(w) || r.width < 40 || r.height < 40) return Promise.resolve(true);
        // 路徑走看得到的那一塊（窗比螢幕高時底邊在畫面外）；網格照窗自己的左上角對齊 .pxb-net
        const VW = w.innerWidth, VH = w.innerHeight;
        const vL = Math.max(0, r.left), vT = Math.max(0, r.top), vR = Math.min(VW, r.right), vB = Math.min(VH, r.bottom);
        if (vR - vL < 40 || vB - vT < 40) return Promise.resolve(true);
        const M = FXC.M, C = FXC.C, cw = vR - vL + 2 * M, ch = vB - vT + 2 * M, dpr = Math.min(w.devicePixelRatio || 1, 2);
        const cv = doc.createElement('canvas');
        cv.className = 'pxb-fxcv';
        cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
        cv.style.cssText = `position:fixed;left:${vL - M}px;top:${vT - M}px;width:${cw}px;height:${ch}px;pointer-events:none;z-index:2147483000`;
        (doc.fullscreenElement || doc.webkitFullscreenElement || doc.body).appendChild(cv);
        const cx = cv.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const X0 = M, X1 = M + vR - vL, top = M, bot = M + vB - vT, W = X1 - X0, H = bot - top;
        const gx = r.left - vL + M, gy = r.top - vT + M;   // 窗左上角在 canvas 上的位置（網格原點）
        const P0 = _pathOf([[X0, bot + 18], [X0, top], [X1 + 18, top]]), P1 = _pathOf([[X1, top - 18], [X1, bot], [X0 - 18, bot]]);
        const passP = (u) => { let lo = 0, hi = 1; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (_eio(m) < u) lo = m; else hi = m; } return lo * FXC.path; };
        const dot = (x, y, rr, rgb, a) => { if (a <= .01) return; const d = rr * 12.5; cx.globalAlpha = Math.min(1, a); cx.drawImage(_sprite(doc, rgb), x - d / 2, y - d / 2, d, d); cx.globalAlpha = 1; };
        const scrim = o.scrim || null;
        el.classList.add('pxb-fx');
        if (!open) el.style.pointerEvents = 'none';
        const D = open ? FXC.inMs : FXC.outMs;
        let t0 = 0;
        el.style.willChange = 'opacity';
        let raf = 0, skip = false, done = false, resolveFn;
        const onSkip = () => { skip = true; };
        doc.addEventListener('pointerdown', onSkip, true);
        const finish = (ok) => {
            if (done) return; done = true;
            if (raf) w.cancelAnimationFrame(raf);
            doc.removeEventListener('pointerdown', onSkip, true);
            try { cv.remove(); } catch (e) {}
            el.classList.remove('pxb-fx'); el.style.removeProperty('--pxb-co'); el.style.removeProperty('--pxb-no'); el.style.opacity = ''; el.style.willChange = '';
            if (open) el.style.pointerEvents = '';
            if (scrim) scrim.style.opacity = '';
            if (el._pxbFx === finish) el._pxbFx = null;
            resolveFn(ok !== false);
        };
        el._pxbFx = finish;
        // 關窗：q＝1 開著 → 0 關好
        const drawOut = (q, T) => {
            cx.clearRect(0, 0, cw, ch);
            const t = 1 - q;
            el.style.opacity = (1 - _eio(_seg(t, .15, .7))).toFixed(3);
            el.style.setProperty('--pxb-co', (1 - _seg(t, 0, .35)).toFixed(3));
            el.style.setProperty('--pxb-no', (1 - _seg(t, 0, .3)).toFixed(3));
            if (scrim) scrim.style.opacity = (1 - _seg(t, .45, 1)).toFixed(3);
            // 網格線從窗中間往四邊收（橫線收向左右、直線收向上下）
            const gk = 1 - _eio(_seg(t, 0, .6)), ga = .45 * (1 - _seg(t, .35, .7));
            if (gk > .01 && ga > .01) {
                cx.lineWidth = 1; cx.strokeStyle = `rgba(${BLUE},${ga.toFixed(3)})`; cx.beginPath();
                const hw = W / 2 * gk, hh = H / 2 * gk;
                for (let y = gy + C; y < bot - 2; y += C) { if (y <= top + 2) continue; cx.moveTo(X0, y); cx.lineTo(X0 + hw, y); cx.moveTo(X1, y); cx.lineTo(X1 - hw, y); }
                for (let x = gx + C; x < X1 - 2; x += C) { if (x <= X0 + 2) continue; cx.moveTo(x, top); cx.lineTo(x, top + hh); cx.moveTo(x, bot); cx.lineTo(x, bot - hh); }
                cx.stroke();
            }
            // 兩條 L 沿窗邊亮起，再從兩頭往自己的轉角縮（左邊那條收進左上角、右邊那條收進右下角），點往轉角流；
            //   縮完金點在轉角亮一下就熄。兩頭一起收，路程只有整條的一半，不會一幀跳一大段
            const a = _seg(t, 0, .1) * (1 - _seg(t, .86, 1));
            if (a <= .01) return;
            const c = _eio(_seg(t, .1, .84));
            for (const P of [P0, P1]) {
                const dc = H + 18, d0 = dc * c, d1 = dc + (P.len - dc) * (1 - c);
                if (d1 - d0 > 1) {
                    cx.lineWidth = 1.2; cx.lineJoin = 'round'; cx.strokeStyle = `rgba(${BLUE},${(.55 * a).toFixed(3)})`; cx.beginPath();
                    const s0 = P.at(d0), sc = P.at(dc), s1 = P.at(d1);
                    cx.moveTo(s0[0], s0[1]); cx.lineTo(sc[0], sc[1]); cx.lineTo(s1[0], s1[1]); cx.stroke();
                    const gap = 34, off = (T * 90) % gap;
                    for (let k = 0; ; k++) {
                        const dist = k * gap + gap - off, sa = dc - dist, sb = dc + dist;
                        if (sa < d0 && sb > d1) break;
                        if (sa >= d0) { const e = Math.min(1, (sa - d0) / 24); const q1 = P.at(sa); dot(q1[0], q1[1], 1.7, BLUE, a * e); }
                        if (sb <= d1) { const e = Math.min(1, (d1 - sb) / 24); const q2 = P.at(sb); dot(q2[0], q2[1], 1.7, BLUE, a * e); }
                    }
                    // 兩頭各一小段金線＝正在收的那一端
                    for (const [from, dir] of [[d0, 1], [d1, -1]]) {
                        cx.strokeStyle = `rgba(${GOLD},${(a * .8).toFixed(3)})`; cx.lineWidth = 2; cx.beginPath();
                        for (let k = 0; k <= 6; k++) { const q3 = P.at(from + dir * Math.min(40, Math.abs(dc - from)) * k / 6); k ? cx.lineTo(q3[0], q3[1]) : cx.moveTo(q3[0], q3[1]); }
                        cx.stroke();
                    }
                }
                const qc = P.at(dc), pop = 1 + .6 * Math.sin(Math.PI * _seg(t, .7, 1));
                dot(qc[0], qc[1], 3.8 * pop, GOLD, a);
            }
        };
        const draw = (p, T) => {
            if (!open) { drawOut(p, T); return; }
            cx.clearRect(0, 0, cw, ch);
            el.style.opacity = _eio(_seg(p, FXC.panel[0], FXC.panel[1])).toFixed(3);
            el.style.setProperty('--pxb-co', _seg(p, FXC.co, 1).toFixed(3));
            el.style.setProperty('--pxb-no', _seg(p, FXC.net[0], FXC.net[1]).toFixed(3));
            if (scrim) scrim.style.opacity = _seg(p, 0, .3).toFixed(3);
            const g = _eio(_seg(p, 0, FXC.path)), fade = 1 - _seg(p, FXC.fade, 1), gfade = 1 - _seg(p, FXC.gfade[0], FXC.gfade[1]);
            const grow = P0.len * g + _seg(p, FXC.path, 1) * W, K = FXC.K;
            // 網格線：橫線從左右兩邊長進來、直線從上下兩邊長進來；線頭一顆小亮點
            if (gfade > .01) {
                cx.lineWidth = 1; cx.strokeStyle = `rgba(${BLUE},${(.5 * gfade).toFixed(3)})`; cx.beginPath();
                const tips = [];
                for (let y = gy + C; y < bot - 2; y += C) {
                    if (y <= top + 2) continue;
                    const a = Math.max(0, Math.min(W, (grow - (18 + bot - y)) * K)), b = Math.max(0, Math.min(W, (grow - (18 + y - top)) * K));
                    if (a > 0) { cx.moveTo(X0, y); cx.lineTo(X0 + a, y); if (a < W) tips.push(X0 + a, y); }
                    if (b > 0) { cx.moveTo(X1, y); cx.lineTo(X1 - b, y); if (b < W) tips.push(X1 - b, y); }
                }
                for (let x = gx + C; x < X1 - 2; x += C) {
                    if (x <= X0 + 2) continue;
                    const a = Math.max(0, Math.min(H, (grow - (18 + H + x - X0)) * K)), b = Math.max(0, Math.min(H, (grow - (18 + H + X1 - x)) * K));
                    if (a > 0) { cx.moveTo(x, top); cx.lineTo(x, top + a); if (a < H) tips.push(x, top + a); }
                    if (b > 0) { cx.moveTo(x, bot); cx.lineTo(x, bot - b); if (b < H) tips.push(x, bot - b); }
                }
                cx.stroke();
                for (let i = 0; i < tips.length; i += 2) dot(tips[i], tips[i + 1], 1.1, BLUE, gfade);
            }
            // 兩串：走過的留尾線、照經過多久慢慢淡；金點＋身後一小段金線
            for (const P of [P0, P1]) {
                const dd = P.len * g; if (dd < 2 || fade <= .01) continue;
                const life = (s) => fade * Math.max(0, 1 - (p - passP(s / P.len)) / FXC.life);
                const N = Math.max(8, Math.ceil(dd / 14));
                cx.lineWidth = 1.2; cx.lineJoin = 'round';
                for (let k = 0; k < N; k++) {
                    const s0 = dd * k / N, s1 = dd * (k + 1) / N, a = life((s0 + s1) / 2); if (a <= .01) continue;
                    const q0 = P.at(s0), q1 = P.at(s1), m = P.at((s0 + s1) / 2);
                    cx.strokeStyle = `rgba(${BLUE},${(.55 * a).toFixed(3)})`; cx.beginPath(); cx.moveTo(q0[0], q0[1]); cx.lineTo(m[0], m[1]); cx.lineTo(q1[0], q1[1]); cx.stroke();
                }
                const gap = 34, off = (((T * 70 - dd) % gap) + gap) % gap;
                for (let s = off; s <= dd; s += gap) { const a = life(s); if (a > .01) { const q = P.at(s); dot(q[0], q[1], 1.7, BLUE, a); } }
                cx.strokeStyle = `rgba(${GOLD},${(fade * .85).toFixed(3)})`; cx.lineWidth = 2; cx.beginPath();
                for (let k = 0; k <= 10; k++) { const q = P.at(dd - 56 * k / 10); k ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1]); }
                cx.stroke();
                const q = P.at(dd); dot(q[0], q[1], 3.8, GOLD, fade);
            }
        };
        draw(open ? 0 : 1, 0);
        return new Promise((res) => {
            resolveFn = res;
            const step = (now) => {
                raf = 0;
                if (done) return;
                if (!t0) { t0 = now; raf = w.requestAnimationFrame(step); return; }   // 第一幀（重畫整扇窗那幀）不算時間
                const t = skip ? 1 : Math.min(1, (now - t0) / D);
                if (t >= 1) { finish(true); return; }
                draw(open ? t : 1 - t, (now - t0) / 1000);
                raf = w.requestAnimationFrame(step);
            };
            raf = w.requestAnimationFrame(step);
        });
    }

    const api = { net, mountNet, title, foot, list, listPlace, tabsPlace, winFx };
    win.PxBase = api;
    if (win !== window) window.PxBase = api;
})();
