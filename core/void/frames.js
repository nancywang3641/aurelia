// ----------------------------------------------------------------
// [檔案] frames.js — 照窗的實際大小畫的外框（2026-10-06，window.AURELIA_FRAMES）
// 以前小劇場、成就收藏冊的外框是一張圖撐滿整個窗（阿洛畫的 PNG）：窗的長寬比一變，四角缺口、頂上的拱、花飾就跟著被拉扁拉長，
// 成就那顆大菱形還擋住標題。→ 改成 CSS 畫的框（比較頁 tmp/frames_compare.html，本地）。
// 做法：一層 svg 墊在窗的最底下（z-index:-1；窗本身有 transform＋z-index，自成一層，所以墊得進去），
//   ResizeObserver 照實際寬高重畫；角、拱、花飾固定大小，只有直線跟著伸長。形狀照原圖量的（原圖 794 寬、遊戲 340 寬＝0.43 倍）。
// 用法：AURELIA_FRAMES.mount(元素, 'chapterCard' | 'chapterEnter')；同一個元素再 mount 只會重畫，不會疊兩層。
//   svg 的定位寫在 vn_styles.css 的 .aurelia-vframe。
// 12-09 小劇場、成就收藏冊換成共用的視差底（css/aurelia_pxbase.css），這兩種框拿掉了；只剩章節卡片和「進入章節」鈕在用。
// 11-04 章節選擇的卡片和「進入章節」鈕也改這套（以前四角方塊、頂上大星、底下稜鏡、鈕兩端大寶石都是圖，卡片一縮放就對不齊）。
//   這兩種的顏色不寫死，只給 class（.chx-vf-*），由 vn_styles.css 吃 --chx-* 變數上色，404 換皮跟著轉綠。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const NS = 'http://www.w3.org/2000/svg';
    let _seq = 0;

    // 四角內凹的長方形；上下可以各帶一個拱：肩膀先內凹一小段＋平台＋圓頂（top / bot），或一道 S 形淺弧（bot.smooth）
    function outline(x0, y0, x1, y1, R, top, bot) {
        let p = `M${x0},${y0 + R} A${R},${R} 0 0 0 ${x0 + R},${y0}`;
        if (top) {
            const a = top.cx - top.hw, b = top.cx + top.hw, s = top.s, L = top.ledge;
            const rx = top.hw - s - L, ry = top.h - s;
            p += ` L${a},${y0} A${s},${s} 0 0 0 ${a + s},${y0 - s} L${a + s + L},${y0 - s}`
                + ` A${rx},${ry} 0 0 1 ${b - s - L},${y0 - s} L${b - s},${y0 - s} A${s},${s} 0 0 0 ${b},${y0}`;
        }
        p += ` L${x1 - R},${y0} A${R},${R} 0 0 0 ${x1},${y0 + R} L${x1},${y1 - R} A${R},${R} 0 0 0 ${x1 - R},${y1}`;
        if (bot && bot.smooth) {
            const a = bot.cx + bot.hw, b = bot.cx - bot.hw, k = bot.hw * 0.5, y2 = y1 + bot.h;
            p += ` L${a},${y1} C${a - k},${y1} ${bot.cx + k},${y2} ${bot.cx},${y2} C${bot.cx - k},${y2} ${b + k},${y1} ${b},${y1}`;
        }
        p += ` L${x0 + R},${y1} A${R},${R} 0 0 0 ${x0},${y1 - R} Z`;
        return p;
    }
    // 四角星（邊往內彎）
    function star(cx, cy, r, w) {
        const c = r * (w || 0.16);
        return `M${cx},${cy - r} Q${cx + c},${cy - c} ${cx + r},${cy} Q${cx + c},${cy + c} ${cx},${cy + r} Q${cx - c},${cy + c} ${cx - r},${cy} Q${cx - c},${cy - c} ${cx},${cy - r} Z`;
    }
    // 菱形寶石的輪廓（四邊微微往內彎）
    function kite(cx, cy, w, h) {
        return `M${cx},${cy - h} Q${cx + w * 0.22},${cy - h * 0.22} ${cx + w},${cy} Q${cx + w * 0.22},${cy + h * 0.22} ${cx},${cy + h}`
            + ` Q${cx - w * 0.22},${cy + h * 0.22} ${cx - w},${cy} Q${cx - w * 0.22},${cy - h * 0.22} ${cx},${cy - h} Z`;
    }

    // ── 章節選擇的卡片：內線往內 5、四角內凹 7，凹角裡一顆小四角星；
    //   選中那張頂邊、底邊正中間各一顆小菱形（跟成就同一種，換掉以前壓到 CHAPTER 字的大星飾和掛在卡外的稜鏡）
    const CC = { d: 5, R: 7, dot: 2.6 };
    function cardGem(cx, cy) {
        const w = 8, h = 10.5, wi = 4.4, hi = 6;
        return `<path class="chx-vf-gem-line" d="M${cx - 11},${cy} L${cx - 22},${cy} M${cx + 11},${cy} L${cx + 22},${cy}"/>`
            + `<path class="chx-vf-gem-dot" d="${star(cx - 25, cy, 2.6)} ${star(cx + 25, cy, 2.6)}"/>`
            + `<path class="chx-vf-gem-out" d="${kite(cx, cy, w, h)}"/>`
            + `<path class="chx-vf-gem-in" d="${kite(cx, cy, wi, hi)}"/>`
            + `<path class="chx-vf-gem-hi" d="M${cx},${cy - hi} Q${cx - wi * 0.22},${cy - hi * 0.22} ${cx - wi},${cy} L${cx},${cy} Z"/>`;
    }
    function chapterCard(W, H) {
        const { d, R, dot } = CC, x0 = d, y0 = d, x1 = W - d, y1 = H - d;
        const dots = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => star(x, y, dot)).join(' ');
        return `<path class="chx-vf-in" d="${outline(x0, y0, x1, y1, R)}"/>
            <path class="chx-vf-corner" d="${dots}"/>
            <g class="chx-vf-gem">${cardGem(W / 2, 0.5)}${cardGem(W / 2, H - 0.5)}</g>`;
    }

    // ── 「進入章節」鈕：兩端削尖的長條，外框金線、裡面一條白線、上半一抹亮光，兩端各一顆小四角星（以前是兩顆大寶石）──
    function hexBar(W, H, c, i) {   // 往內縮 i 的削角長條：兩條斜邊照法線往內平移，頂點才不會歪
        const m = H / 2, e = i * Math.sqrt(1 / (c * c) + 1 / (m * m));
        const xl = c * e, xt = c * (1 + e - i / m);
        return `M${xl},${m} L${xt},${i} L${W - xt},${i} L${W - xl},${m} L${W - xt},${H - i} L${xt},${H - i} Z`;
    }
    function chapterEnter(W, H, id) {
        const c = H * 0.36, m = H / 2, r = Math.min(5, H * 0.1);
        return `<defs>
              <linearGradient id="${id}-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" class="chx-vf-btn-top"/><stop offset="1" class="chx-vf-btn-bot"/>
              </linearGradient>
              <linearGradient id="${id}-hi" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" class="chx-vf-btn-hi"/><stop offset=".5" class="chx-vf-btn-hi" stop-opacity="0"/>
              </linearGradient>
            </defs>
            <path d="${hexBar(W, H, c, 0.75)}" fill="url(#${id}-fill)" class="chx-vf-btn-edge"/>
            <path d="${hexBar(W, H, c, 3)}" fill="url(#${id}-hi)"/>
            <path d="${hexBar(W, H, c, 4)}" class="chx-vf-btn-line"/>
            <path class="chx-vf-btn-star" d="${star(c * 0.62, m, r)} ${star(W - c * 0.62, m, r)}"/>`;
    }

    const DRAW = { chapterCard, chapterEnter };

    // ── 先全部量、再全部畫 ──
    // 🚨 11-25 她的酒館開章節窗口要 11.9 秒：以前每張卡 mount 完馬上量 clientWidth、再寫 svg，
    //    80 張卡＝量一次、寫一次、再量……每一次量都逼瀏覽器整頁重算（她的酒館 16 萬節點、一次約 145ms）。
    //    網頁版整頁才幾百個元素量不出來。現在：同一個視窗的框共用一個 ResizeObserver，它回報時版面剛算好，
    //    一批先把寬高全讀完、再一起畫；要強制重畫的（同一個元素再 mount）排到下一格一起做。
    const _pending = new Set();
    let _raf = 0;
    function _flush() {
        if (_raf) { try { cancelAnimationFrame(_raf); } catch (e) {} _raf = 0; }
        const list = Array.from(_pending); _pending.clear();
        const sizes = list.map(st => st.el.isConnected ? [st.el.clientWidth, st.el.clientHeight] : [0, 0]);   // 只讀
        list.forEach((st, i) => st.paint(sizes[i][0], sizes[i][1]));                                       // 只寫
    }
    function _later(st) {
        _pending.add(st);
        if (!_raf) _raf = requestAnimationFrame(_flush);
    }
    function _roOf(view) {
        if (!view || !view.ResizeObserver) return null;
        if (!view.__avfRO) {
            view.__avfRO = new view.ResizeObserver((entries) => {
                entries.forEach((e) => {
                    const st = e.target._avf;
                    if (!st) return;
                    // 元素被拿出畫面就不再看它：章節卡每開一次面板整批重建，不放的話舊卡一直留在記憶體裡。
                    //   還會再顯示的窗（小劇場、成就）每次打開都會再 mount，到時候重新接上
                    if (!e.target.isConnected) { view.__avfRO.unobserve(e.target); st.watching = false; return; }
                    _pending.add(st);
                });
                _flush();
            });
        }
        return view.__avfRO;
    }

    function mount(el, kind) {
        if (!el || !DRAW[kind]) return;
        if (el._avf && !el._avf.paint) {   // 舊版留下的（同一頁換新程式時）：拆掉重來
            const old = el.querySelector(':scope > svg.aurelia-vframe'); if (old) old.remove();
            el._avf = null;
        }
        if (el._avf) { el._avf.watch(); el._avf.force = true; _later(el._avf); return; }
        const doc = el.ownerDocument || document;
        const svg = doc.createElementNS(NS, 'svg');
        svg.setAttribute('class', 'aurelia-vframe');
        svg.setAttribute('aria-hidden', 'true');
        el.insertBefore(svg, el.firstChild);
        const id = 'avf' + (++_seq);
        let lastW = 0, lastH = 0;
        const st = {
            el, force: false, watching: false,
            paint(W, H) {
                const force = st.force; st.force = false;
                if (!W || !H) return;   // 還沒顯示（display:none）：等它出現、尺寸有了再畫
                if (!force && W === lastW && H === lastH) return;
                lastW = W; lastH = H;
                svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
                svg.innerHTML = DRAW[kind](W, H, id);
            },
            watch() {
                if (st.watching) return;
                const ro = _roOf(doc.defaultView) || _roOf(window);
                if (!ro) { _later(st); return; }   // 沒有 ResizeObserver：下一格畫一次
                st.watching = true;
                ro.observe(el);   // 一接上就會回報一次目前大小 → 畫第一次
            },
        };
        el._avf = st;
        st.watch();
    }

    const api = { mount };
    window.AURELIA_FRAMES = api;
    try { if (window.parent && window.parent !== window) window.parent.AURELIA_FRAMES = api; } catch (e) {}
})();
