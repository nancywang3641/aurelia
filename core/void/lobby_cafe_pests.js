// ----------------------------------------------------------------
// [檔案] core/void/lobby_cafe_pests.js
// 職責：🐀🪳 書咖店況的圖和規則：髒汙六種（STAIN）、老鼠和蟑螂（ART）、髒度幾分畫幾塊（stainPlan）。
//   照書咖存檔的 shop.hyg（os_cafe_hire.js 的 HYG）；畫在浮島的書咖（lobby_isle.js 的 cafeNow 交過去），素顏企劃房間地上的髒汙也用這套。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const W = window.parent || window;

    // ── 向量小圖（朝右；往左走整個翻過來）──
    const RAT = '<svg viewBox="0 0 64 32" width="100%" height="100%"><path class="lcp-tail" d="M12 21 C4 22 2 14 6 9" fill="none" stroke="#d6a3a0" stroke-width="2.2" stroke-linecap="round"/>' +
        '<ellipse cx="27" cy="20" rx="17" ry="9.5" fill="#8d857e" stroke="#4d443e" stroke-width="1.4"/><ellipse cx="29" cy="24" rx="11" ry="4" fill="#a9a199"/>' +
        '<path d="M38 13 C46 11 54 16 58 21 C54 24 46 26 40 25 Z" fill="#958d86" stroke="#4d443e" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<circle cx="41" cy="11" r="5" fill="#e6b9b3" stroke="#4d443e" stroke-width="1.3"/><circle cx="41" cy="11.5" r="2.4" fill="#d09592"/>' +
        '<circle cx="49" cy="17.5" r="1.6" fill="#1f1a17"/><circle cx="58.2" cy="21" r="1.7" fill="#d98b8f"/>' +
        '<path d="M55 20 L62 17 M55 21.5 L63 21.5 M55 23 L61 25.5" stroke="#5d544e" stroke-width=".6" stroke-linecap="round"/>' +
        '<g class="lcp-legs"><ellipse cx="18" cy="29" rx="3.4" ry="1.8" fill="#d6a3a0"/><ellipse cx="36" cy="29" rx="3.4" ry="1.8" fill="#d6a3a0"/></g></svg>';
    const ROACH = '<svg viewBox="0 0 30 16" width="100%" height="100%"><g class="lcp-legs" stroke="#3d2412" stroke-width="1" stroke-linecap="round" fill="none">' +
        '<path d="M10 5 L6 1 M14 4.5 L13 0.5 M18 5 L21 1"/><path d="M10 11 L6 15 M14 11.5 L13 15.5 M18 11 L21 15"/></g>' +
        '<path d="M24 6 C27 3 28.5 1.5 29.5 0.8 M24 10 C27 13 28.5 14.5 29.5 15.2" stroke="#3d2412" stroke-width=".7" fill="none"/>' +
        '<ellipse cx="13.5" cy="8" rx="9.5" ry="4.8" fill="#6e3f1d" stroke="#3a210f" stroke-width=".9"/><path d="M5 8 L22 8" stroke="#4a2914" stroke-width=".7"/>' +
        '<ellipse cx="11" cy="6.4" rx="5" ry="1.4" fill="#9a6338" opacity=".7"/><ellipse cx="23.5" cy="8" rx="2.6" ry="2.4" fill="#3a210f"/></svg>';
    const STAIN = {
        crumbs: { w: 30, h: 12, svg: '<svg viewBox="0 0 30 12" width="100%" height="100%"><g fill="#b98d5c"><ellipse cx="4" cy="7" rx="1.8" ry="1.1"/><ellipse cx="10" cy="4" rx="1.3" ry=".9"/><ellipse cx="14" cy="9" rx="2.2" ry="1.3"/><ellipse cx="21" cy="5" rx="1.5" ry="1"/><ellipse cx="26" cy="8.5" rx="1.2" ry=".8"/></g><g fill="#8e6a43"><ellipse cx="8" cy="9.5" rx="1" ry=".7"/><ellipse cx="18" cy="6.5" rx=".9" ry=".6"/></g></svg>' },
        smudge: { w: 42, h: 16, svg: '<svg viewBox="0 0 42 16" width="100%" height="100%"><path d="M3 9 C8 3 20 4 27 6 C34 8 40 7 39 11 C37 15 22 14 14 13 C7 12 0 13 3 9 Z" fill="rgba(92,78,66,.2)"/><path d="M9 9 C15 8 24 9 31 10" stroke="rgba(80,66,55,.22)" stroke-width="2" fill="none" stroke-linecap="round"/></svg>' },
        prints: { w: 46, h: 14, svg: '<svg viewBox="0 0 46 14" width="100%" height="100%"><g fill="rgba(96,78,62,.28)"><ellipse cx="5" cy="9" rx="3.4" ry="2"/><ellipse cx="15" cy="5" rx="3.4" ry="2"/><ellipse cx="26" cy="9.5" rx="3.4" ry="2"/><ellipse cx="37" cy="5.5" rx="3.4" ry="2"/></g></svg>' },
        spill: { w: 58, h: 22, svg: '<svg viewBox="0 0 58 22" width="100%" height="100%"><path d="M5 12 C3 6 14 3 22 5 C30 2 44 3 50 8 C57 11 54 18 45 18 C38 21 26 20 19 18 C10 20 2 18 5 12 Z" fill="rgba(104,62,32,.5)"/><path d="M13 11 C17 8 28 8 36 9 C42 10 44 13 38 15 C30 16 18 16 13 11 Z" fill="rgba(140,88,48,.38)"/><ellipse cx="20" cy="9" rx="5" ry="1.4" fill="rgba(255,255,255,.28)"/><circle cx="52" cy="5" r="1.6" fill="rgba(104,62,32,.45)"/></svg>' },
        napkin: { w: 18, h: 14, svg: '<svg viewBox="0 0 18 14" width="100%" height="100%"><path d="M2 8 L4 3 L9 1.5 L14 2.5 L16.5 7 L14 12 L8 13 L3.5 11.5 Z" fill="#f3eee4" stroke="#b8ab97" stroke-width=".9" stroke-linejoin="round"/><path d="M5 5 L9 7 L12 4 M7 10 L10 8 L13 10" stroke="#c9bda9" stroke-width=".8" fill="none"/></svg>' },
        cup: { w: 38, h: 20, svg: '<svg viewBox="0 0 38 20" width="100%" height="100%"><path d="M17 14 C20 18 33 19 36 16 C38 13 30 12 25 13 Z" fill="rgba(104,62,32,.45)"/><path d="M3 6 L19 3 L21 14 L6 15 Z" fill="#faf6ee" stroke="#9d8f7c" stroke-width="1" stroke-linejoin="round"/><path d="M10 4.6 L11.6 14.6" stroke="#b98a5e" stroke-width="3"/><ellipse cx="20" cy="8.5" rx="2" ry="5.5" fill="#e9e1d3" stroke="#9d8f7c" stroke-width=".9"/></svg>' },
    };
    // 上面的寬高是向量圖的原尺寸；書咖人物縮 0.7、整個畫面又縮一半，照原尺寸畫在手機上只有幾 px，統一放大
    const STAIN_K = 2.4;
    for (const k of Object.keys(STAIN)) { STAIN[k].w *= STAIN_K; STAIN[k].h *= STAIN_K; }
    // 髒度 → 幾塊、哪幾種
    function _stainPlan(dirt) {
        if (dirt < 30) return [];
        const n = dirt < 45 ? 2 : dirt < 60 ? 4 : dirt < 80 ? 7 : 11;
        const kinds = [];
        for (let i = 0; i < n; i++) {
            if (dirt >= 80 && (i === 3 || i === 7)) kinds.push('cup');
            else if (dirt >= 80 && (i === 5 || i === 9 || i === 10)) kinds.push('napkin');
            else if (dirt >= 60 && (i === 2 || i === 6)) kinds.push('spill');
            else kinds.push(['crumbs', 'smudge', 'prints'][i % 3]);
        }
        return kinds;
    }
    // 固定亂數：同一個編號每次都同一個位置
    function _rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

    window.LobbyCafePests = {
        refresh: () => { if (window.LobbyIsle) window.LobbyIsle.cafeRefresh(); },   // 書咖叫完清潔公司馬上換畫面
        ART: { rat: RAT, roach: ROACH }, STAIN, stainPlan: _stainPlan, rng: _rng,   // 素顏企劃房間地上的髒汙照這套畫（os_raw_rooms.js，12-13）
    };
})();
