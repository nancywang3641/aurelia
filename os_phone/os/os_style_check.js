// ----------------------------------------------------------------
// [檔案] os_style_check.js
// 路徑：os_phone/os/os_style_check.js
// 職責：🩺 樣式體檢——不叫模型，把畫面一個個打開、量出來：
//   ① 字看不看得清：每一段看得到的字，照它真正疊著的那塊底（往上找到不透明那層，半透明的一層層疊上去）算對比；
//   ② 顏色有沒有跑掉：大廳那套（白藍）、劇情那套（黑金）照 docs/DESIGN.md 的色票比，手機照目前主題的格子比，
//      不在色票裡的顏色照「哪個顏色用了幾處」列出來；
//   ③ 字型有沒有跑掉：第一順位字型不在那套允許的清單裡就列。
//   ④⑤⑥ 手機手感：點擊區（HIG 44／WCAG 2.2 最小 24）、輸入框字小於 16px（iOS Safari 聚焦會整頁放大）、字小於 10px。
//   只量、只列，不自動改色（DESIGN.md：撞色要找結構問題，不准自動量對比換黑白字）。
//   給誰用：設置 → AI 模型 → 任務分流「樣式體檢」一顆鈕；別的 AI（小機、瀏覽器代理）也可以直接叫
//     OS_STYLECHECK.runAll() 拿報告、OS_STYLECHECK.scan(元素, { mark:true }) 把有問題的框起來截圖。
//   新的面板要進體檢：OS_STYLECHECK.addPanel({ id, name, open, close, root, surface })，一行就好。
// 暴露：window.OS_STYLECHECK = { scan, runAll, addPanel, panels, report, mount, unmark }
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const doc = win.document || document;

    // ── 色票（docs/DESIGN.md；改了那份記得回來改這裡）──
    const PAL = {
        lobby: ['#eaf0fb', '#ffffff', '#f4f7fd', '#23315e', '#4d5a78', '#2f5fc4', '#2853ad', '#fdf0d5', '#8a5a00', '#c0392b', '#121a34', '#000000'],
        story: ['#0a0a0c', '#08080a', '#e8e2d8', '#f5f6fa', '#a8a297', '#d4af37', '#f3e5ab', '#997a00', '#e98a7a', '#00d2d3', '#e67e22', '#ffffff', '#000000'],
    };
    const FONTS = {
        lobby: ['noto sans tc', 'noto serif tc', 'lxgw wenkai tc', '-apple-system', 'pingfang tc', 'microsoft jhenghei', 'sans-serif', 'serif', 'system-ui'],
        story: ['playfair display', 'noto serif tc', 'microsoft jhenghei', '-apple-system', 'sans-serif', 'serif', 'noto sans tc'],
    };
    const MONO = ['courier new', 'consolas', 'ui-monospace', 'monospace', 'menlo', 'cascadia code'];
    const SKIP_SEL = '.os-mock, .osc-box, .asw-vnpv, [data-osc-skip], script, style, noscript, [aria-hidden="true"], .fa, .fas, .far, .fab, .fa-solid, .fa-regular, .fa-brands';

    // ── 顏色小工具 ──
    function parseColor(s) {
        const m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+%?))?\s*\)/.exec(String(s || ''));
        if (!m) return null;
        let a = m[4] == null ? 1 : (String(m[4]).endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]);
        return { r: +m[1], g: +m[2], b: +m[3], a };
    }
    function hexToRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, c => c + c); return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 }; }
    function toHex(c) { return '#' + [c.r, c.g, c.b].map(v => Math.round(v).toString(16).padStart(2, '0')).join(''); }
    function over(top, under) {   // top 疊在不透明的 under 上面
        const a = top.a;
        return { r: top.r * a + under.r * (1 - a), g: top.g * a + under.g * (1 - a), b: top.b * a + under.b * (1 - a), a: 1 };
    }
    function lum(c) {
        const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    }
    function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    function lab(c) {
        const f = v => { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; };
        const r = f(c.r), g = f(c.g), b = f(c.b);
        let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = r * 0.2126 + g * 0.7152 + b * 0.0722, z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
        const h = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
        x = h(x); y = h(y); z = h(z);
        return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    }
    function dE(a, b) { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
    function colorsIn(str) { return (String(str || '').match(/rgba?\([^)]*\)/g) || []).map(parseColor).filter(Boolean); }

    // ── 這段字疊在哪塊底上 ──
    //   往上找：半透明的底一層層記下來，碰到不透明的停；碰到圖片＝量不出來；碰到漸層＝漸層每個顏色都試，取最差的
    function bgOf(el) {
        const layers = [];
        let n = el;
        while (n && n.nodeType === 1) {
            const cs = win.getComputedStyle(n);
            const bi = cs.backgroundImage;
            if (bi && bi !== 'none') {
                if (/url\(/.test(bi) && !/gradient/.test(bi)) return { image: true };
                const stops = colorsIn(bi);
                if (stops.length) {
                    const c = parseColor(cs.backgroundColor);
                    const under = c && c.a > 0.99 ? c : { r: 255, g: 255, b: 255, a: 1 };
                    return { bases: stops.map(s => s.a >= 0.99 ? s : over(s, under)), layers };
                }
            }
            const c = parseColor(cs.backgroundColor);
            if (c && c.a > 0.01) {
                if (c.a >= 0.99) return { bases: [c], layers };
                layers.push(c);
            }
            n = n.parentElement;
        }
        return { bases: [{ r: 255, g: 255, b: 255, a: 1 }], layers, guess: true };
    }
    function visible(el) {
        if (!el.getClientRects().length) return false;
        let n = el, op = 1;
        while (n && n.nodeType === 1) {
            const cs = win.getComputedStyle(n);
            if (cs.display === 'none' || cs.visibility === 'hidden') return false;
            op *= parseFloat(cs.opacity || '1');
            if (op < 0.1) return false;
            n = n.parentElement;
        }
        return true;
    }
    function pathOf(el) {
        const out = [];
        let n = el;
        for (let i = 0; n && n.nodeType === 1 && i < 4; i++, n = n.parentElement) {
            let s = n.tagName.toLowerCase();
            if (n.id) { s += '#' + n.id; out.unshift(s); break; }
            const cl = [...n.classList].slice(0, 2).join('.');
            if (cl) s += '.' + cl;
            out.unshift(s);
        }
        return out.join(' > ');
    }
    function surfaceOf(root) {
        const sk = root.closest && root.closest('[data-skin]');
        if (sk && sk.dataset.skin === 'story') return 'story';
        if (sk && sk.dataset.skin === 'lobby') return 'lobby';
        if (root.closest && root.closest('.aps-frame, #aps-app')) return 'phone';
        return 'lobby';
    }
    // 某個元素上看得到的 CSS 變數（名字照 re 篩）裡的顏色
    function varPalette(el, re) {
        const names = new Set();
        for (const sh of doc.styleSheets) {
            let rules; try { rules = sh.cssRules; } catch (e) { continue; }
            for (const r of rules || []) { if (!r.style) continue; for (let i = 0; i < r.style.length; i++) { const p = r.style[i]; if (re.test(p)) names.add(p); } }
        }
        const cs = win.getComputedStyle(el), out = [];
        names.forEach(p => { const v = cs.getPropertyValue(p).trim(); colorsIn(v).forEach(c => out.push(c)); if (/^#[0-9a-f]{3,6}$/i.test(v)) out.push(hexToRgb(v)); });
        return out;
    }
    // 手機：目前主題那組格子的顏色＝色票（app 的顏色一律借 --os-*）
    function phonePalette() {
        const names = new Set();
        for (const sh of doc.styleSheets) {
            let rules; try { rules = sh.cssRules; } catch (e) { continue; }
            for (const r of rules || []) {
                if (!r.selectorText || !/\.theme-|:root|\.aps-frame/.test(r.selectorText)) continue;
                for (let i = 0; i < r.style.length; i++) { const p = r.style[i]; if (/^--(os|aps)-/.test(p)) names.add(p); }
            }
        }
        const frame = doc.querySelector('.aps-frame') || doc.documentElement;
        const cs = win.getComputedStyle(frame), out = [];
        names.forEach(p => { colorsIn(cs.getPropertyValue(p)).forEach(c => out.push(c)); const v = cs.getPropertyValue(p).trim(); if (/^#[0-9a-f]{3,6}$/i.test(v)) out.push(hexToRgb(v)); });
        out.push(hexToRgb('#ffffff'), hexToRgb('#000000'));
        return out;
    }

    // ── 量一個畫面 ──
    function scan(root, opts) {
        opts = opts || {};
        root = root || doc.body;
        const surface = opts.surface || surfaceOf(root);
        let pal = (surface === 'phone' ? phonePalette() : (PAL[surface] || PAL.lobby).map(hexToRgb));
        if (surface !== 'phone') pal = pal.concat(varPalette(root.closest && root.closest('.asw-root') || root, /^--asw-/));
        const fontOk = FONTS[surface] || null;
        const bad = [], weak = [], unknown = [], seen = new Set();
        const offMap = new Map(), fontMap = new Map();
        // ① 字
        const tw = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: t => t.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
        const targets = [];
        for (let t = tw.nextNode(); t; t = tw.nextNode()) { const p = t.parentElement; if (p && !seen.has(p)) { seen.add(p); targets.push([p, t.nodeValue.trim()]); } }
        root.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=hidden]), textarea, select').forEach(el => { const v = el.value || (el.options && el.options[el.selectedIndex] && el.options[el.selectedIndex].text) || ''; if (v.trim()) targets.push([el, v.trim()]); });
        for (const [el, text] of targets) {
            if (el.closest(SKIP_SEL) || !visible(el)) continue;
            const cs = win.getComputedStyle(el);
            if (/text/.test(cs.webkitBackgroundClip || cs.backgroundClip || '')) continue;   // 漸層字
            const fg0 = parseColor(cs.color);
            if (!fg0 || fg0.a < 0.05) continue;
            const bg = bgOf(el);
            const item = { text: text.slice(0, 24), path: pathOf(el), fg: toHex(fg0) + (fg0.a < 1 ? '@' + fg0.a.toFixed(2) : '') };
            if (bg.image) { if (cs.textShadow === 'none') unknown.push(Object.assign(item, { why: '圖片背景上的文字未設定陰影' })); continue; }
            let worst = Infinity, worstBg = null;
            for (const b0 of bg.bases) {
                let b = b0;
                for (let i = bg.layers.length - 1; i >= 0; i--) b = over(bg.layers[i], b);
                const fg = fg0.a < 1 ? over(fg0, b) : fg0;
                const r = ratio(fg, b);
                if (r < worst) { worst = r; worstBg = b; }
            }
            const px = parseFloat(cs.fontSize) || 14, w = parseInt(cs.fontWeight, 10) || 400;
            const large = px >= 24 || (px >= 18.66 && w >= 700);
            let lv = worst < (large ? 2 : 3) ? 2 : worst < (large ? 3 : 4.5) ? 1 : 0;
            if (lv && cs.textShadow && cs.textShadow !== 'none') lv--;
            if (!lv) continue;
            Object.assign(item, { bg: toHex(worstBg), ratio: +worst.toFixed(2), px: Math.round(px) });
            if (bg.guess) item.guess = true;
            const list = lv === 2 ? bad : weak, dup = list.find(x => x.text === item.text && x.path === item.path && x.ratio === item.ratio);
            if (dup) dup.n = (dup.n || 1) + 1; else list.push(item);
            if (opts.mark) el.setAttribute('data-osc-mark', lv === 2 ? 'bad' : 'weak');
        }
        // ②③ 顏色、字型（看得到的元素）
        root.querySelectorAll('*').forEach(el => {
            if (el.closest(SKIP_SEL)) return;
            const cs = win.getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length) return;
            const cand = [cs.color, cs.backgroundColor];
            if (parseFloat(cs.borderTopWidth) > 0) cand.push(cs.borderTopColor);
            for (const s of cand) {
                const c = parseColor(s);
                if (!c || c.a < 0.35) continue;   // 很淡的線、陰影、玻璃不算
                let best = Infinity; for (const p of pal) { const d = dE(c, p); if (d < best) best = d; }
                if (best <= 12) continue;
                const k = toHex(c), o = offMap.get(k) || { color: k, count: 0, sample: pathOf(el) };
                o.count++; offMap.set(k, o);
            }
            if (fontOk && el.childNodes.length && [...el.childNodes].some(t => t.nodeType === 3 && t.nodeValue.trim())) {
                const first = String(cs.fontFamily || '').split(',')[0].replace(/["']/g, '').trim().toLowerCase();
                if (first && !fontOk.includes(first) && !MONO.includes(first) && !/awesome/.test(first)) {
                    const o = fontMap.get(first) || { font: first, count: 0, sample: pathOf(el) };
                    o.count++; fontMap.set(first, o);
                }
            }
        });
        if (opts.noPalette) offMap.clear();
        const off = [...offMap.values()].sort((a, b) => b.count - a.count).slice(0, 15);
        const fonts = [...fontMap.values()].sort((a, b) => b.count - a.count).slice(0, 8);
        const touch = opts.touch === false ? { small: [], tiny: [], zoom: [], micro: [] } : touchCheck(root);
        return Object.assign({ surface, bad, weak, unknown: unknown.slice(0, 10), off, fonts, texts: targets.length }, touch);
    }

    // ── ④⑤⑥ 手機手感（Apple HIG 點擊區 44pt、WCAG 2.2 2.5.8 最小 24px、iOS Safari 輸入框字小於 16px 會整頁放大）──
    //   點擊區：元素自己的框，加上絕對定位、往外撐的 ::before／::after（常見的「隱形撐大」寫法）取大的那個。
    //   同一個選擇路徑只記一次（列表裡幾十顆一樣的鈕算一筆，記幾顆）。
    const TAP_SEL = 'button, a[href], [role="button"], [onclick], select, input[type="checkbox"], input[type="radio"], summary, label[for]';
    function _hitBox(el) {
        const r = el.getBoundingClientRect();
        let w = r.width, h = r.height;
        ['::before', '::after'].forEach(ps => {
            const c = win.getComputedStyle(el, ps);
            if (!c || c.content === 'none' || c.content === 'normal' || c.position !== 'absolute') return;
            const px = (v) => { const n = parseFloat(v); return isFinite(n) ? n : null; };
            const t = px(c.top), b = px(c.bottom), l = px(c.left), rr = px(c.right);
            const pw = parseFloat(c.width), ph = parseFloat(c.height);
            const ew = l !== null && rr !== null ? r.width - l - rr : (isFinite(pw) ? pw : 0);
            const eh = t !== null && b !== null ? r.height - t - b : (isFinite(ph) ? ph : 0);
            w = Math.max(w, ew); h = Math.max(h, eh);
        });
        return { w, h };
    }
    function touchCheck(root) {
        const small = new Map(), zoom = new Map(), micro = new Map();
        root.querySelectorAll(TAP_SEL).forEach(el => {
            if (el.closest(SKIP_SEL) || !visible(el) || el.disabled) return;
            const cs = win.getComputedStyle(el);
            if (cs.pointerEvents === 'none') return;
            // 一整段文字裡的連結（行內 a）不算：規範也豁免句子裡的連結
            if (el.tagName === 'A' && cs.display === 'inline') return;
            // 被 label 包著的勾選框：label 才是點擊區
            if ((el.type === 'checkbox' || el.type === 'radio') && el.closest('label')) return;
            const { w, h } = _hitBox(el);
            if (w < 1 || h < 1) return;
            const m = Math.min(w, h);
            if (m >= 44) return;
            const k = pathOf(el), o = small.get(k) || { path: k, w: Math.round(w), h: Math.round(h), lv: m < 24 ? 2 : 1, n: 0, text: (el.getAttribute('aria-label') || el.title || el.textContent || '').trim().slice(0, 16) };
            o.n++; small.set(k, o);
        });
        root.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=hidden]):not([type=button]):not([type=submit]), textarea, select').forEach(el => {
            if (el.closest(SKIP_SEL) || !visible(el) || el.readOnly) return;
            const px = parseFloat(win.getComputedStyle(el).fontSize) || 16;
            if (px >= 16) return;
            const k = pathOf(el), o = zoom.get(k) || { path: k, px: Math.round(px * 10) / 10, n: 0 };
            o.n++; zoom.set(k, o);
        });
        const tw = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: t => t.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
        const seen = new Set();
        for (let t = tw.nextNode(); t; t = tw.nextNode()) {
            const el = t.parentElement;
            if (!el || seen.has(el) || el.closest(SKIP_SEL) || !visible(el)) continue;
            seen.add(el);
            const px = parseFloat(win.getComputedStyle(el).fontSize) || 14;
            if (px >= 10) continue;   // HIG 分頁列標籤就是 10pt，10 以下才算
            const k = pathOf(el), o = micro.get(k) || { path: k, px: Math.round(px * 10) / 10, text: t.nodeValue.trim().slice(0, 16), n: 0 };
            o.n++; micro.set(k, o);
        }
        const srt = (m) => [...m.values()].sort((a, b) => (b.lv || 0) - (a.lv || 0) || b.n - a.n);
        const s = srt(small);
        return { tiny: s.filter(x => x.lv === 2).slice(0, 20), small: s.filter(x => x.lv === 1).slice(0, 20), zoom: srt(zoom).slice(0, 15), micro: srt(micro).slice(0, 15) };
    }
    function unmark() { doc.querySelectorAll('[data-osc-mark]').forEach(e => e.removeAttribute('data-osc-mark')); }

    // ── 要體檢的畫面清單：新面板加一行 addPanel ──
    const panels = [];
    function addPanel(p) { if (p && p.id && !panels.some(x => x.id === p.id)) panels.push(p); }
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    function _phone() { return win.VoidPhoneShell || window.VoidPhoneShell; }
    function _sw() { return win.OS_SETTINGS_WINDOW || window.OS_SETTINGS_WINDOW; }
    function buildDefaults() {
        const list = [];
        // 設置窗：每一個分類、每一個子頁
        const SW = _sw();
        const secs = SW && SW.sections ? SW.sections() : [];
        secs.forEach(s => {
            const subs = s.subs && s.subs.length ? s.subs : [null];
            subs.forEach(sub => list.push({
                id: 'settings:' + s.id + (sub ? '/' + sub.id : ''), name: '設置・' + s.name + (sub ? '・' + sub.name : ''),
                open: async () => { _sw().open(s.id, sub ? { sub: sub.id } : undefined); await wait(900); },
                close: async () => { _sw().close(); await wait(350); },
                root: () => doc.querySelector('.asw-root'),
            }));
        });
        // 角色中心
        list.push({ id: 'gallery', name: '角色中心',
            open: async () => { const G = win.OS_CHAR_GALLERY; if (G) G.open(); await wait(1200); },
            close: async () => { const G = win.OS_CHAR_GALLERY; if (G) G.close(); await wait(350); },
            root: () => doc.querySelector('.acg-root') });
        // 大地圖（大廳「出門」那一格）：自己一套夜色皮（視差底），不比色票，只量字看不看得清、點擊範圍
        list.push({ id: 'map', name: '大地圖', ownSkin: true,
            open: async () => { const C = win.AureliaControlCenter; if (C) C.showOsApp('map'); await wait(2500); },
            close: async () => { const C = win.AureliaControlCenter; if (C && C.closePanel) C.closePanel(); await wait(900); },
            root: () => doc.querySelector('#aurelia-panel-container .am-container') });
        // SN 星聯創作樓層（大廳地點 sn32 那扇窗）：暮色底＋紙手記，自己一套皮
        list.push({ id: 'sn_board', name: 'SN 星聯創作樓層', ownSkin: true,
            open: async () => { const B = win.OS_SN_BOARD; if (B && B.open) B.open(); await wait(1200); },
            close: async () => { const B = win.OS_SN_BOARD; if (B && B.close) B.close(); await wait(350); },
            root: () => doc.querySelector('.snb-win') });
        // 藏書（網頁版）：世界門窗只有藏書那格，點第一本書進書的頁（滿屏片頭那套暗底金線，自己一套皮）
        if (win.OS_WG_SHELF) list.push({ id: 'wg_shelf', name: '藏書・一本書', ownSkin: true,
            open: async () => { const G = win.OS_WORLDGATE; if (G) await G.openGate({ tab: 'shelf' }); await wait(900); doc.querySelector('.wg-win .wgbp-blk[data-shelf-i]')?.click(); await wait(1600); },
            close: async () => { const G = win.OS_WORLDGATE; if (G) G.closeGate(); await wait(350); },
            root: () => doc.querySelector('.wg-win') });
        // 手機：主畫面＋每個在手機裡開的 app，目前主題＋深色主題各一次（只暫時換根上的 class，不動她選的主題）
        const P = _phone();
        const ids = P && P.appIds ? P.appIds().filter(id => !['farm', 'raw'].includes(id)) : [];
        const themes = ['', 'dark'];
        themes.forEach(th => {
            const tag = th ? '（深色主題）' : '';
            list.push({ id: 'phone:home' + (th ? '@' + th : ''), name: '手機・主畫面' + tag, theme: th,
                open: async () => { _phone().open(); await wait(900); _phone().home(); await wait(400); },
                close: async () => { _phone().close(); await wait(400); },
                root: () => doc.querySelector('#aps-home') });
            ids.forEach(id => list.push({ id: 'phone:' + id + (th ? '@' + th : ''), name: '手機・' + (P.appName ? P.appName(id) : id) + tag, theme: th, ownSkin: id === 'wx' || id === 'wb',
                open: async () => { _phone().open(); await wait(700); _phone().openApp(id); await wait(1600); },
                close: async () => { _phone().home(); await wait(300); _phone().close(); await wait(400); },
                root: () => doc.querySelector('#aps-app') }));
        });
        return list;
    }
    function _setTheme(th) {
        const r = doc.documentElement;
        const had = [...r.classList].filter(c => /^theme-/.test(c));
        if (!th) return () => {};
        had.forEach(c => r.classList.remove(c)); r.classList.add('theme-' + th);
        return () => { r.classList.remove('theme-' + th); had.forEach(c => r.classList.add(c)); };
    }

    let _last = null;
    async function runAll(opts) {
        opts = opts || {};
        const all = buildDefaults().concat(panels);
        const pick = opts.only ? all.filter(p => opts.only.some(o => p.id.indexOf(o) === 0)) : all;
        const out = [];
        for (let i = 0; i < pick.length; i++) {
            const p = pick[i];
            if (opts.onStep) try { opts.onStep(i, pick.length, p); } catch (e) {}
            const rec = { id: p.id, name: p.name };
            let undo = () => {};
            try {
                await p.open();
                if (p.theme) { undo = _setTheme(p.theme); await wait(300); }   // 開手機時會照她選的主題重掛一次，所以開完才換
                const root = typeof p.root === 'function' ? p.root() : p.root;
                if (!root) rec.err = '無法開啟或找不到指定畫面';
                else Object.assign(rec, scan(root, { surface: p.surface, noPalette: p.ownSkin }));
            } catch (e) { rec.err = String(e && e.message || e); }
            try { await p.close(); } catch (e) {}
            undo();
            out.push(rec);
        }
        _last = { at: new Date().toISOString(), list: out };
        return _last;
    }
    // 給人／給別的 AI 看的報告（markdown）
    function report(r) {
        r = r || _last;
        if (!r) return '尚未執行介面樣式檢測';
        const L = ['# 奧瑞亞介面樣式檢測 ' + r.at.slice(0, 16).replace('T', ' '), '',
            '說明：「看不清」＝字和底的對比低於 3（大字 2）；「偏淡」＝低於 4.5（大字 3）；「色票外」＝不在 docs/DESIGN.md（手機＝目前主題格子）裡的顏色。' +
            '「點不到」＝點擊區短邊小於 24px（WCAG 2.2）；「點擊區偏小」＝小於 44px（Apple HIG）；「iPhone 會放大」＝輸入框字小於 16px；「字太小」＝小於 10px。只列、不自動改。', ''];
        r.list.forEach(p => {
            const n = (p.bad || []).length, m = (p.weak || []).length, o = (p.off || []).length, f = (p.fonts || []).length;
            const t = ['tiny', 'small', 'zoom', 'micro'].reduce((s, k) => s + (p[k] || []).length, 0);
            L.push('## ' + p.name + '（' + p.id + '）' + (p.err ? '：' + p.err : n + m + o + f + t ? '' : '：沒問題'));
            (p.bad || []).slice(0, 12).forEach(x => L.push('- 看不清 ' + x.ratio + '：「' + x.text + '」' + (x.n ? '×' + x.n : '') + ' 字' + x.fg + ' 底' + x.bg + ' ' + x.px + 'px ｜ ' + x.path + (x.guess ? '（底是猜的）' : '')));
            (p.weak || []).slice(0, 8).forEach(x => L.push('- 偏淡 ' + x.ratio + '：「' + x.text + '」 字' + x.fg + ' 底' + x.bg + ' ｜ ' + x.path));
            (p.unknown || []).slice(0, 4).forEach(x => L.push('- 要用眼睛看：「' + x.text + '」' + x.why + ' ｜ ' + x.path));
            (p.off || []).slice(0, 8).forEach(x => L.push('- 色票外 ' + x.color + ' ×' + x.count + ' ｜ 例 ' + x.sample));
            (p.fonts || []).forEach(x => L.push('- 字型不在清單 ' + x.font + ' ×' + x.count + ' ｜ 例 ' + x.sample));
            (p.tiny || []).slice(0, 10).forEach(x => L.push('- 點不到 ' + x.w + '×' + x.h + '：「' + x.text + '」' + (x.n > 1 ? '×' + x.n : '') + ' ｜ ' + x.path));
            (p.small || []).slice(0, 8).forEach(x => L.push('- 點擊區偏小 ' + x.w + '×' + x.h + '：「' + x.text + '」' + (x.n > 1 ? '×' + x.n : '') + ' ｜ ' + x.path));
            (p.zoom || []).slice(0, 6).forEach(x => L.push('- iPhone 會放大（輸入框 ' + x.px + 'px）' + (x.n > 1 ? '×' + x.n : '') + ' ｜ ' + x.path));
            (p.micro || []).slice(0, 6).forEach(x => L.push('- 字太小 ' + x.px + 'px：「' + x.text + '」' + (x.n > 1 ? '×' + x.n : '') + ' ｜ ' + x.path));
        });
        return L.join('\n');
    }

    // ── 設置裡那一格（設置 → AI 模型 → 任務分流）──
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function mount(boxEl) {
        if (!boxEl) return;
        boxEl.innerHTML = '<div class="btn-test" id="osc-go"><i class="fa-solid fa-swatchbook"></i> 檢查所有畫面</div>';
        boxEl.querySelector('#osc-go').onclick = async () => {
            const A = win.AUI || window.AUI;
            const n = buildDefaults().length + panels.length;
            const ok = A && A.confirm ? await A.confirm('系統將依序檢查 ' + n + ' 個畫面，涵蓋設置視窗、角色中心，以及手機應用程式的一般與深色主題。\n\n檢測不會呼叫模型，預計需時 ' + Math.ceil(n * 2.5 / 60) + ' 分鐘。期間系統會自動切換畫面，請暫停操作。\n\n完成後可在右下角查看報告。', { title: '介面樣式檢測' }) : true;
            if (!ok) return;
            try { _sw() && _sw().close(); } catch (e) {}
            await wait(400);
            const box = _box();
            const r = await runAll({ onStep: (i, total, p) => { box.querySelector('.osc-body').textContent = '正在檢查第 ' + (i + 1) + '／' + total + ' 個：' + p.name + '…'; } });
            _paint(box, r);
        };
    }
    function _box() {
        let b = doc.querySelector('.osc-box');
        if (!b) {
            b = doc.createElement('div'); b.className = 'os-mock osc-box';
            b.innerHTML = '<div class="os-mock-hd"><b>介面樣式檢測</b></div><div class="osc-body os-chk"></div><div class="os-mock-acts"><button type="button" data-osc="copy">複製報告</button><button type="button" data-osc="close">關閉</button></div>';
            doc.body.appendChild(b);
            b.addEventListener('click', ev => {
                const t = ev.target.closest('[data-osc]'); if (!t) return;
                if (t.dataset.osc === 'close') { unmark(); b.remove(); }
                if (t.dataset.osc === 'copy') { try { navigator.clipboard.writeText(report()); t.textContent = '已複製報告'; } catch (e) { t.textContent = '複製失敗'; } }
            });
        }
        return b;
    }
    function _paint(b, r) {
        const body = b.querySelector('.osc-body');
        const sick = r.list.filter(p => p.err || (p.bad || []).length || (p.weak || []).length || (p.off || []).length || (p.fonts || []).length);
        body.innerHTML = '<div class="os-chk-sum ' + (sick.length ? 'bad' : 'good') + '">' + r.list.length + ' 個畫面，' + (sick.length ? sick.length + ' 個需確認' : '未發現問題') + '</div>' +
            r.list.map(p => {
                const n = (p.bad || []).length, m = (p.weak || []).length, o = (p.off || []).length + (p.fonts || []).length;
                const good = !p.err && !n && !m && !o;
                return '<details class="os-chk-row ' + (good ? 'good' : 'bad') + '"><summary><i class="fa-solid ' + (good ? 'fa-circle-check' : 'fa-circle-xmark') + '"></i><b>' + esc(p.name) + '</b><span>' +
                    (p.err ? esc(p.err) : '看不清 ' + n + '・偏淡 ' + m + '・色票外 ' + o) + '</span></summary>' +
                    (p.bad || []).slice(0, 8).map(x => '<div class="os-chk-why">「' + esc(x.text) + '」 ' + x.ratio + '　' + esc(x.path) + '</div>').join('') +
                    (p.weak || []).slice(0, 5).map(x => '<div class="os-chk-tasks">偏淡「' + esc(x.text) + '」 ' + x.ratio + '</div>').join('') +
                    (p.off || []).slice(0, 5).map(x => '<div class="os-chk-tasks">色票外 ' + esc(x.color) + ' ×' + x.count + '</div>').join('') +
                    (p.fonts || []).map(x => '<div class="os-chk-tasks">字型 ' + esc(x.font) + ' ×' + x.count + '</div>').join('') +
                    '</details>';
            }).join('');
    }

    win.OS_STYLECHECK = window.OS_STYLECHECK = { scan, runAll, addPanel, panels, report, mount, unmark, _buildDefaults: buildDefaults, _ratio: ratio };
})();
