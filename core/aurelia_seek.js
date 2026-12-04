// ----------------------------------------------------------------
// [檔案] aurelia_seek.js — 全站共用的「等待中」小動畫（座標鎖定準星）
// 一圈缺兩段的細圈在轉＋四道刻度；光點從圈裡往中心收，對準時中心亮一下、外擴一圈淡光，再放開重找。
//
// 用法：AureliaSeek.html('tiny' | 'mid' | 'big', { cls, px }) 回一段 HTML 字串，直接塞進畫面（px＝tiny／mid 改大小）。
//   tiny＝聊天「正在輸入／思考中」、按鈕裡（預設 22px，外層可用 --seek-px 改）
//   mid ＝面板裡等待（預設 56px）
//   big ＝全畫面（大小交給外層 CSS 決定，寬高 100%）
// 顏色＝currentColor（跟著外層字色走，聊天主題換色會跟著換）；中心那顆亮點用 --seek-hot，沒設＝currentColor。
//
// 效能：純 SVG＋CSS 動畫，沒有 JS 計時器、沒有 rAF；元素被拆掉或 display:none 時瀏覽器自己停。
//   只動 transform／opacity，交給合成層畫。
// 🚨 光點最外只退到 Rin（外圈內緣－最大光點半徑－留白），放開時不准壓到外圈線上。
// 🚨 旋轉都掛在各自一層 <svg>（HTML 盒子，transform-origin 置中穩定）；SVG 內部的 <g> 只做平移，
//    光點變大用 transform-box: fill-box 以自己為中心縮放，不依賴 view-box 原點在各瀏覽器的解讀。
// 房間擴展（claude-codex-room）的 DOTS_HTML 照這份抄了同一個 tiny，改長相兩邊一起改。
// ----------------------------------------------------------------
(function () {
    const win = window.parent || window;
    if (win.AureliaSeek && win.AureliaSeek.v === 1) { window.AureliaSeek = win.AureliaSeek; return; }

    // 每種大小的幾何（單位＝viewBox 單位；tiny／mid 的 viewBox 就是預設 px）
    const SIZES = {
        tiny: { box: 22, R: 8.4, lw: 1.4, n: 3, dot: 1.4, dotMax: 2.0, core: 2.2, ticks: false },
        mid:  { box: 56, R: 21.3, lw: 1, n: 6, dot: 1.8, dotMax: 2.8, core: 3.2, ticks: true },
        big:  { box: 200, R: 72, lw: 1, n: 10, dot: 2.2, dotMax: 3.4, core: 3.8, ticks: true },
    };

    const f = (x) => (Math.round(x * 100) / 100).toString();

    function _build(size) {
        const G = SIZES[size] || SIZES.tiny;
        const h = G.box / 2, R = G.R;
        const vb = 'viewBox="' + f(-h) + ' ' + f(-h) + ' ' + f(G.box) + ' ' + f(G.box) + '"';
        const Rin = R - G.lw / 2 - G.dotMax - Math.max(2, R * 0.2);
        // 外圈：兩段弧，各留 0.35 rad 缺口
        const arc = (a0, a1) => 'M' + f(Math.cos(a0) * R) + ' ' + f(Math.sin(a0) * R)
            + 'A' + f(R) + ' ' + f(R) + ' 0 0 1 ' + f(Math.cos(a1) * R) + ' ' + f(Math.sin(a1) * R);
        const ring = '<path d="' + arc(0.35, Math.PI - 0.35) + arc(Math.PI + 0.35, 2 * Math.PI - 0.35) + '"/>';
        let ticks = '';
        if (G.ticks) {
            for (let k = 0; k < 4; k++) {
                const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
                ticks += '<line x1="' + f(c * R * 1.12) + '" y1="' + f(s * R * 1.12) + '" x2="' + f(c * R * 1.3) + '" y2="' + f(s * R * 1.3) + '"/>';
            }
        }
        let dots = '';
        for (let k = 0; k < G.n; k++) {
            const deg = k / G.n * 360;
            dots += '<g transform="rotate(' + f(deg) + ')"><g class="as-d"><circle class="as-dc" r="' + f(G.dot) + '"/></g></g>';
        }
        const sw = 'stroke-width="' + f(G.lw) + '"';
        return '<span class="au-seek au-seek-' + size + '" style="--as-rin:' + f(Rin) + 'px;--as-grow:' + f(G.dotMax / G.dot) + '" aria-hidden="true">'
            + '<svg class="as-ring" ' + vb + ' fill="none" stroke="currentColor" ' + sw + '>' + ring + '</svg>'
            + (ticks ? '<svg class="as-ticks" ' + vb + ' fill="none" stroke="currentColor" ' + sw + '>' + ticks + '</svg>' : '')
            + '<svg class="as-dots" ' + vb + ' fill="currentColor">' + dots + '</svg>'
            + '<svg class="as-lock" ' + vb + '><circle class="as-halo" r="' + f(R * 0.5) + '" fill="none" stroke="var(--seek-hot, currentColor)" ' + sw + '/>'
            + '<circle class="as-core" r="' + f(G.core) + '" fill="var(--seek-hot, currentColor)"/></svg>'
            + '</span>';
    }

    // 一輪 2.4 秒：0～60% 光點收進中心 → 停到 78% → 100% 放開退回 Rin。
    //   對準（中心亮、刻度內收、淡光外擴）＝55%～67% 亮起、80%～95% 熄掉。
    // SVG 元素上的 CSS transform 長度＝那層的 viewBox 單位（不是螢幕 px），所以 --as-rin 直接寫 viewBox 單位，
    //   外層 svg 縮放多少都跟著走。
    const CSS = [
        '.au-seek{position:relative;display:inline-block;flex:none;vertical-align:middle;width:var(--seek-px,22px);height:var(--seek-px,22px);',
        '--seek-line:.7;line-height:0;}',
        '.au-seek-mid{--seek-px:56px;}',
        '.au-seek-big{width:100%;height:100%;--seek-line:.5;}',
        '.au-seek>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;}',
        '.au-seek .as-ring,.au-seek .as-ticks{opacity:var(--seek-line);}',
        '.au-seek .as-ring{animation:as-spin 2.6s linear infinite;}',
        '.au-seek .as-ticks{animation:as-tick 2.4s infinite;}',
        '.au-seek .as-dots{animation:as-spin 6.5s linear infinite;}',
        '.au-seek .as-d{animation:as-pull 2.4s infinite;}',
        '.au-seek .as-dc{transform-box:fill-box;transform-origin:center;animation:as-grow 2.4s infinite;}',
        '.au-seek .as-core{opacity:0;animation:as-core 2.4s infinite;}',
        '.au-seek .as-halo{opacity:0;transform-box:fill-box;transform-origin:center;animation:as-halo 2.4s infinite;}',
        '@keyframes as-spin{to{transform:rotate(360deg);}}',
        '@keyframes as-pull{0%{transform:translateX(var(--as-rin));animation-timing-function:cubic-bezier(.45,0,.55,1);}',
        '60%,78%{transform:translateX(calc(var(--as-rin) * .08));animation-timing-function:cubic-bezier(.45,0,.55,1);}',
        '100%{transform:translateX(var(--as-rin));}}',
        '@keyframes as-grow{0%{transform:scale(1);opacity:.55;animation-timing-function:cubic-bezier(.45,0,.55,1);}',
        '60%,78%{transform:scale(var(--as-grow));opacity:1;animation-timing-function:cubic-bezier(.45,0,.55,1);}',
        '100%{transform:scale(1);opacity:.55;}}',
        '@keyframes as-core{0%,55%{opacity:0;animation-timing-function:cubic-bezier(.45,0,.55,1);}67%,80%{opacity:1;animation-timing-function:cubic-bezier(.45,0,.55,1);}95%,100%{opacity:0;}}',
        '@keyframes as-halo{0%,55%{opacity:0;transform:scale(.5);animation-timing-function:cubic-bezier(.45,0,.55,1);}',
        '67%,80%{opacity:.5;transform:scale(1);animation-timing-function:cubic-bezier(.45,0,.55,1);}95%,100%{opacity:0;transform:scale(.5);}}',
        '@keyframes as-tick{0%,55%{transform:scale(1);animation-timing-function:cubic-bezier(.45,0,.55,1);}67%,80%{transform:scale(.917);animation-timing-function:cubic-bezier(.45,0,.55,1);}95%,100%{transform:scale(1);}}',
        // 系統開「減少動態」：不轉不收，光點停在半路、中心亮著
        '@media (prefers-reduced-motion: reduce){',
        '.au-seek .as-ring,.au-seek .as-ticks,.au-seek .as-dots,.au-seek .as-d,.au-seek .as-dc,.au-seek .as-core,.au-seek .as-halo{animation:none;}',
        '.au-seek .as-d{transform:translateX(calc(var(--as-rin) * .6));}',
        '.au-seek .as-core{opacity:.8;}}',
    ].join('');

    function _ensureCss(doc) {
        doc = doc || document;
        if (doc.getElementById('aurelia-seek-style')) return;
        const st = doc.createElement('style');
        st.id = 'aurelia-seek-style';
        st.textContent = CSS;
        (doc.head || doc.documentElement).appendChild(st);
    }

    const _cache = {};
    function html(size, opts) {
        size = SIZES[size] ? size : 'tiny';
        _ensureCss(document);
        if (win.document !== document) { try { _ensureCss(win.document); } catch (e) {} }
        let s = _cache[size] || (_cache[size] = _build(size));
        if (opts && opts.cls) s = s.replace('class="au-seek ', 'class="au-seek ' + String(opts.cls).replace(/[^\w\- ]/g, '') + ' ');
        if (opts && opts.px > 0) s = s.replace(' style="', ' style="--seek-px:' + Math.round(opts.px) + 'px;');
        return s;
    }

    _ensureCss(document);
    const api = { v: 1, html, SIZES };
    win.AureliaSeek = api;
    window.AureliaSeek = api;
})();
