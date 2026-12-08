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

    const api = { net, mountNet, title, foot, list, listPlace, tabsPlace };
    win.PxBase = api;
    if (win !== window) window.PxBase = api;
})();
