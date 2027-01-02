// ----------------------------------------------------------------
// [檔案] vn_end_panel.js — 🎴 劇情末尾的世界活動面板（2026-08-15）
// 職責：VN 章節演完 → 讀當前視差世界的面板資料，把 AI 生的外觀渲染成末尾主畫面。
//   拿不到世界、或這個世界還沒生成過面板 → 回 false，vn_core 照舊顯示原本那四顆按鈕。
//   舊世界與生成失敗一律走這條退路，末尾畫面不會因為新功能壞掉。
// 資料：world.panel {html,css}｜底圖優先用 launchArt(這趟隊伍的啟航群像)，退回 art(世界概念圖)
// 隔離：AI 生的 CSS 逐條 selector 前綴 #vn-end-panel（同煉丹預覽 os_avs.js 的做法）。
//   生成端已經要求 class 帶 wgp- 前綴，但模型照樣會寫出 .card/.btn 這種菜市場名，
//   而 VN 跟酒館兩邊都有同名樣式——前綴是程式端的保險，不靠模型守規矩。
// 功能鍵：面板裡的按鈕用 data-act 認（data/ctx/journal/map），行為由 vn_core 傳進來，
//   不在這裡重寫一份（開手機 app 要頂 z-index、還原頂欄那套只能有一個版本）。
//   11-15 起線索、繼續、日曆、日誌、CTX 點了各自開一個小窗（vn_end_brief.js 那一欄借來當小窗），不再跳資料中心；
//   「這一章的資料與狀態」（data）照舊開原版資料中心（狀態欄＋角色卡自己附帶的美化卡＋酒館最後一樓渲染的內容，核心，不做小窗）；
//   面板沒做的「線索」「繼續」照面板自己的一顆抄一份（_addExtras），不再用金框基本鍵補在正中間。
// 入口：VN_EndPanel.render(acts) / VN_EndPanel.clear()
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const PANEL_ID = 'vn-end-panel';

    function _wg() { return win.OS_WORLDGATE || window.OS_WORLDGATE; }
    function _el() { return document.getElementById(PANEL_ID); }

    // 這一輪末尾的號碼牌：底圖是非同步塞進去的（載圖／等插圖生完都要時間），
    // 期間玩家可能已經離開末尾或進了下一章 → clear()／render() 都會換號，
    // 對不上號的非同步結果一律丟掉。不然圖晚到會被塞進「已經清空的面板」，
    // 留下一層孤兒底圖＋has-bg（面板本體已經沒了，看起來就是一張莫名其妙的圖）。
    let _gen = 0;
    function _stale(root, my) { return my !== _gen || !root || !root.isConnected || _el() !== root; }

    // 逐條 selector 前綴 #vn-end-panel。整包包一層 #id{...} 的巢狀寫法在舊瀏覽器不成立，
    // 所以照煉丹預覽那條逐條改寫。
    // 🚨兩種東西長得像選擇器但不是，加了前綴會讓整段失效：
    //   ①@media/@supports/@keyframes 的條件行 → 變成 @#vn-end-panel media(...)，瀏覽器直接丟掉整塊，
    //     手機版型就這樣整組消失(實測)。②@keyframes 裡的 0%/from/to → 前綴後動畫不再套用。
    //   前面那個 [^{}@] 的寫法擋不住①：@ 被排除在第一個字元之外，正則只是往後挪一格從 media 開始配。
    // 🚨11-15 修：以前寫成 /(^|[{}])([^{}]+)\{/，要求選擇器前面「吃掉」一個大括號。@container／@media 那一行配對時
    //   已經把它後面的 { 吃掉了，區塊裡「第一條」規則前面沒有大括號可吃 → 整條沒加前綴，權重輸給外面加了前綴的同一條，
    //   手機版那條從來沒生效（實測某個世界面板在手機上標題框一直停在電腦版的位置）。
    //   改成不吃大括號：[^{}]+ 本來就只能從大括號後面（或開頭）開始配，跨不過宣告區塊的 }。
    //   🚨別改用 (?<=…) 往回看：iOS 16.4 以前的 Safari 不認得，整支檔案會載不起來
    // 🚨同一天也修：註解先整個拿掉。「/* 面板變窄 */ @container …」這種，以前開頭是 / 不是 @，被當成選擇器加了前綴，
    //   變成瀏覽器讀不懂的一行，整塊手機版排法直接被丟掉（實測另一個世界面板）；註解裡寫了大括號也會把整個對齊搞亂
    const _KEYFRAME_STEP = /^(?:\d+(?:\.\d+)?%|from|to)(?:\s*,\s*(?:\d+(?:\.\d+)?%|from|to))*$/i;
    function _scopeCss(css) {
        return String(css || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{/g, (m, sel) => {
            const s = sel.trim();
            if (!s || s.charAt(0) === '@' || _KEYFRAME_STEP.test(s)) return m;
            const lead = sel.slice(0, sel.length - sel.replace(/^\s+/, '').length);   // 前面的換行縮排照留
            return lead + s.split(',').map(x => '#' + PANEL_ID + ' ' + x.trim()).join(', ') + ' {';
        });
    }

    // 底圖：這趟隊伍的啟航群像優先，沒有就退回世界概念圖，兩個都沒有就純色底。
    // 🚨圖是動態網址(常常是 dataURL)，只能由 JS 設成 CSS 變數——寫進樣式表會被整份重新解析。
    // 🚨「有網址」不等於「畫得出來」：blob: 重載就死、dataURL 也可能是壞的，
    //   那時 CSS 不會報錯，只會靜靜地什麼都不畫 → 看起來就像沒有底圖。
    //   所以逐個候選真的載一次，載得起來才用；全都不行才退到漸層，並把原因印出來。
    function _applyBg(root, w) {
        root.style.setProperty('--vnep-fallback', _hueOf(w));   // 先鋪底，圖載好會蓋在上面
        const endCg = (function () { try { return _endSceneCg(); } catch (e) { return null; } })();
        const cands = [
            ['末尾插圖', (endCg && endCg.url) || ''],
            ['啟航群像', (w.launchArt && w.launchArt.url) || ''],
            ['世界概念圖', w.art || ''],
            ['本章場景背景', (function () { try { return _lastSceneBg(); } catch (e) { return ''; } })()],
        ].filter(x => x[1]);
        // 成功也印一行：不然「畫面怪怪的」時只能用猜的（沒有 log 到底是沒進來、還是進來但沒圖）
        console.log('[VN末尾面板] 底圖候選：' + (cands.length ? cands.map(x => x[0]).join('、') : '無')
            + (endCg && endCg.wait ? '（末尾插圖還在生，生好會淡入換上來）' : ''));
        const my = _gen;
        (async () => {
            for (const [name, url] of cands) {
                if (await _canLoad(url)) {
                    if (_stale(root, my)) return;
                    _setBgLayer(root, url);
                    root.classList.add('has-bg');
                    console.log('[VN末尾面板] 底圖用「' + name + '」（' + Math.round(url.length / 1024) + 'KB）');
                    return;
                }
                console.warn('[VN末尾面板] ' + name + '載不起來(' + url.slice(0, 40) + '…)，往下一個退');
            }
            if (_stale(root, my)) return;
            _setBgLayer(root, '');
            root.classList.remove('has-bg');
            console.warn('[VN末尾面板] 一張底圖都沒有(候選 ' + cands.length + ' 個)，先用世界底色撐著');
        })();
        // 末尾插圖還在生：不空等（面板先用啟航群像那組撐著），生好再淡入換上來。
        // 錨在最後一段的插圖幾乎都是這條路——玩家一句就走到底，圖還在路上。
        if (endCg && endCg.wait) {
            (async () => {
                const url = await _withTimeout(endCg.wait, END_CG_WAIT_MS);
                if (_stale(root, my)) return;
                if (!url) { console.warn('[VN末尾面板] 末尾插圖沒等到（失敗或逾時），維持原底圖'); return; }
                if (!(await _canLoad(url))) { console.warn('[VN末尾面板] 末尾插圖生好了但載不起來，維持原底圖'); return; }
                if (_stale(root, my)) return;   // _canLoad 又等了一段，再確認一次
                _setBgLayer(root, url, true);
                root.classList.add('has-bg');
                console.log('[VN末尾面板] 末尾插圖生好，底圖換成它（' + Math.round(url.length / 1024) + 'KB）');
            })();
        }
    }
    // 末尾插圖＝走到章節尾巴時場景插圖還鋪在畫面上。副模型很愛把錨點放在最後一段，
    //   而插圖是「鋪底停 3 句對話」的設計（vn_core `_sceneCgLinger`），剩不到 3 句就到底＝倒數走不完，
    //   然後末尾面板(z-index 15)整個蓋掉插圖(z-index 5)，剛生出來的圖等於沒出現過。
    //   → 這種情況把那張圖當末尾面板底圖，排在啟航群像前面：玩家剛看到的畫面直接留著當底。
    //   插圖已自然淡出（linger 歸零）＝使用者已經看完了，不介入、照原本的優先序。
    const END_CG_WAIT_MS = 25000;   // 還在生時最多等這麼久；超時就維持原底圖，不留半調子狀態
    function _endSceneCg() {
        const C = win.VN_Core || window.VN_Core;
        if (!C || !(C._sceneCgLinger > 0)) return null;
        if (C._sceneCgHold) return null;                      // 失敗佔位卡：根本沒有圖，別拿去當底圖
        const id = (C._sceneCgCur && C._sceneCgCur.cacheId) || '';
        if (!id) return null;
        const url = (C._sceneMemCache || {})[id] || '';
        if (url) return { url: url, wait: null };
        const p = (C._sceneInflight || {})[id];               // 還在生 → 交出 promise，讓上面等它
        return p ? { url: '', wait: p } : null;
    }
    function _withTimeout(p, ms) {
        return Promise.race([
            Promise.resolve(p).then(v => String(v || ''), () => ''),
            new Promise(res => setTimeout(() => res(''), ms)),
        ]);
    }
    // 🚨🚨底圖絕對不能塞進 CSS 自訂屬性：實測 Chrome 對 --var 的值有長度上限，
    //   1MB 進得去、2MB 直接被丟掉——setProperty 不報錯、讀回來是空的，
    //   於是 background-image 解析成 none，畫面就變成純底色（回報的黑屏或整片紫色就是這個）。
    //   啟航群像是 1344×768 的 dataURL，大多超過 2MB，所以每次都中。
    //   改成獨立一層 div 直接設 style.backgroundImage：那條沒有這個上限。
    function _setBgLayer(root, url, fade) {
        const layers = root.querySelectorAll(':scope > .vnep-bglayer');
        const cur = layers.length ? layers[layers.length - 1] : null;   // 淡入期間會有兩層並存，最後一層才是「現在這張」
        if (!url) { layers.forEach(l => l.remove()); return; }
        if (!cur) {
            const layer = document.createElement('div');
            layer.className = 'vnep-bglayer';
            layer.style.backgroundImage = _bgUrl(url);
            root.insertBefore(layer, root.firstChild);   // 要在 .vnep-ui 前面，不然蓋在面板上
            _enterBg(layer);                              // 圖晚到、面板還在進場：照樣從暗處推近
            return;
        }
        if (!fade) { cur.style.backgroundImage = _bgUrl(url); return; }
        // 換圖：新的一層疊在舊層上淡入、淡完拆舊的。同一層直接改 backgroundImage 是硬切，
        // 面板都亮著了底圖整張抽換會很跳。🚨新層要插在舊層「之後」——同層沒有 z-index，靠 DOM 序決定誰在上面。
        const next = document.createElement('div');
        next.className = 'vnep-bglayer vnep-bglayer-in';
        next.style.backgroundImage = _bgUrl(url);
        cur.insertAdjacentElement('afterend', next);
        requestAnimationFrame(() => requestAnimationFrame(() => next.classList.remove('vnep-bglayer-in')));
        setTimeout(() => { if (next.isConnected) cur.remove(); }, 900);   // 新層真的還在才拆舊的，免得換到一半被清掉留空底
    }
    function _bgUrl(u) { return 'url("' + String(u).replace(/"/g, '\\"') + '")'; }
    function _canLoad(url) {
        return new Promise(res => {
            const img = new Image();   // 🚨不設 crossOrigin：設了會變成另一份請求、快取全落空
            let done = false;
            const end = (v) => { if (!done) { done = true; res(v); } };
            img.onload = () => end(true);
            img.onerror = () => end(false);
            setTimeout(() => end(false), 6000);   // 卡住就當作沒有，不要讓底圖一直空著
            img.src = url;
        });
    }
    // 這一章正在用的場景背景（VN 自己的快取，不另外讀 IDB）
    function _lastSceneBg() {
        const C = win.VN_Core || window.VN_Core;
        if (!C) return '';
        const id = C._lastBgCacheId || '';
        const mem = C._bgMemCache || {};
        return (id && mem[id]) || '';
    }
    // 沒有任何圖時的底色：拿世界名字算一個色相，同一個世界每次進來都是同一種顏色
    function _hueOf(w) {
        const s = String((w && (w.name || w.concept)) || '視差');
        let h = 0;
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
        const a = h % 360, b = (a + 42) % 360;
        return 'linear-gradient(160deg, hsl(' + a + ' 32% 22%), hsl(' + b + ' 38% 9%))';
    }

    // 面板裡的按鈕綁既有行為。認不得的 data-act 不綁、也不刪:那是還沒做完的功能(成就)，
    // 整顆藏掉會讓版面破一個洞，留成能點卻沒反應又更糟 → 標成暗的、不吃點擊，看得出來「還沒開」。
    // 回傳真的綁上的那幾個：呼叫方要靠它決定哪些原生按鈕可以收起來（模型漏做的那顆不能收）。
    function _bindActs(root, acts) {
        const found = [];
        root.querySelectorAll('[data-act]').forEach(el => {
            const act = el.getAttribute('data-act');
            const fn = acts && acts[act];
            if (typeof fn !== 'function') { el.classList.add('vnep-dead'); return; }
            el.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
            el.classList.add('vnep-live');
            if (found.indexOf(act) < 0) found.push(act);
        });
        return found;
    }
    // ── 🧵 面板沒做的入口：照它自己的一顆抄一份（11-15）──
    //   面板是模型照當時的規則生的，「繼續」「線索」那時不在規則裡（11-09 章末那排的日曆換回線索，世界面板沒有跟著換）。
    //   以前漏做的那顆會用原本的金框基本鍵補在畫面正中間，跟這個世界的畫面完全不搭（線索按鈕直接露在中間）。
    //   → 抄面板自己的一顆（同 class、同外框、同 hover），換字換圖示，接在那一串的頭或尾：看起來就是這個世界的按鈕。
    //   🚨抄的那顆接在同一個父層的最後面，不插在它旁邊：模型可能用 :nth-child 排位置，插在中間會把後面每一顆往下擠一格。
    //   🚨位置：面板多半是一顆一顆用 absolute 釘死的（每顆自己一個 class 寫 top），抄出來會疊在原處 →
    //     照那一串的間距往頭尾各推一格，撞到別的東西就再找最近的空位（_placeExtras）。排在一般排版流裡的就交給排版。
    //   🚨11-15 實測面板 A：按鈕全裝在一個有 clip-path 的帳本盒裡，往上推一格出了盒子就被切掉、看不到；
    //     面板 B 手機版：一排本來就擠，再塞兩格原本的字全疊在一起 → 這兩種都把抄出來的搬出去、樣子照抄的那顆釘住（_freeze）。
    //     測試拿真實的三張面板跑：tmp/vne_world/her_panel.cjs（面板原始碼在 tmp/vne_world/her/，只放本機）
    const EXTRA_ACTS = [
        { act: 'threads', label: '線索', icon: 'fa-diagram-project' },
        { act: 'go', label: '繼續', icon: 'fa-play' },
    ];
    const MAIN_ACTS = ['data', 'ctx', 'journal', 'calendar', 'map', 'achv', 'regen'];
    const COPY_FROM = ['calendar', 'journal', 'ctx', 'map', 'data', 'regen'];   // 成就那顆可能是暗的（還沒有清單），不拿它當樣本
    function _visible(el) { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
    function _mainEntries(ui) {
        const out = [];
        MAIN_ACTS.forEach(a => ui.querySelectorAll('[data-act="' + a + '"]').forEach(el => { if (out.indexOf(el) < 0 && _visible(el)) out.push(el); }));
        // 照畫面上的順序（文件順序）排：頭尾才是那一串真正的頭尾
        return out.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1);
    }
    // 換字：有 [data-label] 就換它；不然換字最多（中文優先）的那一段，其他寫了字的（英文小標、編號）清掉，只剩符號的留著當裝飾
    function _relabel(el, text, icon) {
        el.querySelectorAll('i[class*="fa-"]').forEach(i => { i.className = 'fa-solid ' + icon; });
        // 小圖示是內嵌 SVG 的（畫的是日曆、筆記本）：換成同色的圖示；大塊的 SVG 是外框裝飾，留著
        const box = el.getBoundingClientRect();
        el.querySelectorAll('svg').forEach(s => {
            const r = s.getBoundingClientRect();
            if (!box.width || r.width * r.height > box.width * box.height * 0.3) return;
            const i = document.createElement('i');
            i.className = 'fa-solid ' + icon;
            s.replaceWith(i);
        });
        el.setAttribute('title', text);
        if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', text);
        const slot = el.querySelector('[data-label]');
        if (slot) { slot.textContent = text; return; }
        const nodes = [];
        const walk = n => n.childNodes.forEach(c => {
            if (c.nodeType === 3) { if (c.nodeValue.trim()) nodes.push(c); }
            else if (c.nodeType === 1 && !/^(svg|style|i)$/i.test(c.tagName)) walk(c);
        });
        walk(el);
        if (!nodes.length) { el.appendChild(document.createTextNode(text)); return; }
        const cjk = s => (s.match(/[一-鿿]/g) || []).length;
        const main = nodes.slice().sort((a, b) => (cjk(b.nodeValue) - cjk(a.nodeValue)) || (b.nodeValue.trim().length - a.nodeValue.trim().length))[0];
        nodes.forEach(n => {
            if (n === main) n.nodeValue = n.nodeValue.replace(/\S[\s\S]*\S|\S/, text);
            else if (/[\p{L}\p{N}]/u.test(n.nodeValue)) n.nodeValue = '';
        });
    }
    function _addExtras(root, acts) {
        const ui = root.querySelector('.vnep-ui');
        if (!ui) return [];
        const mains = _mainEntries(ui);
        let src = null;
        for (const a of COPY_FROM) { src = mains.find(el => el.getAttribute('data-act') === a); if (src) break; }
        if (!src) return [];
        const made = [];
        EXTRA_ACTS.forEach(x => {
            if (typeof (acts && acts[x.act]) !== 'function' || ui.querySelector('[data-act="' + x.act + '"]')) return;
            const el = src.cloneNode(true);
            el.setAttribute('data-act', x.act);
            el.removeAttribute('id');
            el.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
            el.classList.add('vnep-extra');
            src.parentNode.appendChild(el);
            _relabel(el, x.label, x.icon);
            // 記下抄的是哪一顆、原本放在哪、每一層原本的 style：面板一變大小就整個還原再重擺（_resetExtra）
            el._vnepSrc = src;
            el._vnepHome = src.parentNode;
            el._vnepSaved = [el].concat(Array.prototype.slice.call(el.querySelectorAll('*'))).map(n => [n, n.getAttribute('style')]);
            made.push(el);
        });
        _placeExtras(root);
        return made;
    }
    function _resetExtra(el) {
        if (el._vnepHome && el.parentNode !== el._vnepHome && el._vnepHome.isConnected) el._vnepHome.appendChild(el);
        (el._vnepSaved || []).forEach(([n, s]) => { if (s == null) n.removeAttribute('style'); else n.setAttribute('style', s); });
        el.classList.remove('vnep-lifted');
    }
    // 這顆所在的盒子實際看得到的範圍：一路往上，有 clip-path 的、或 overflow 不是 visible 的盒子都會把它切掉。
    //   🚨用 absolute 釘的那顆，overflow 只有「它的定位盒那一層、或更外面」才切得到它（clip-path 哪一層都切）
    function _clipBox(el, stop, pr) {
        let r = { left: pr.left, top: pr.top, right: pr.right, bottom: pr.bottom };
        const cb = getComputedStyle(el).position === 'absolute' ? el.offsetParent : null;
        let passed = !cb;
        for (let a = el.parentElement; a && a !== stop; a = a.parentElement) {
            if (a === cb) passed = true;
            const cs = getComputedStyle(a);
            const byPath = cs.clipPath && cs.clipPath !== 'none';
            const byFlow = passed && (cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || /paint|strict|content/.test(cs.contain || ''));
            if (!byPath && !byFlow) continue;
            const b = a.getBoundingClientRect();
            r = { left: Math.max(r.left, b.left), top: Math.max(r.top, b.top), right: Math.min(r.right, b.right), bottom: Math.min(r.bottom, b.bottom) };
        }
        return r;
    }
    // 把抄出來那顆搬出盒子：照抄的那顆「現在畫出來的樣子」一層一層釘成行內樣式（顏色、字、外框、clip-path、大小），
    //   搬到哪裡都長一樣。滑鼠移上去的變化、::before/::after 的小裝飾帶不走（只能這樣，盒子會切掉它）
    //   🚨11-16：修完之後每次到末尾都會卡一下，有一次整個 TauriTavern 卡死。以前這裡一條一條讀、一條一條寫：
    //     ①每寫一條瀏覽器就要重算一次樣式（讀寫交錯），一顆按鈕幾百條 × 每一層；
    //     ②瀏覽器列出來的清單連「整頁繼承下來的 CSS 變數」都算（酒館頁面有幾百個，有的值是一整張圖），每一層都抄一遍，
    //       按鈕身上掛了幾 MB 到幾十 MB 的行內樣式。
    //     → 先全部讀完、每一層只寫一次；變數只抄「搬出去之後會拿不到的」（跟新家、跟上一層一樣的本來就繼承得到，不抄）。
    //     量法：tmp/vne_world/end_perf2.cjs（頁面上掛 300 個變數＋幾張圖的時候寫了幾次、幾 MB、卡多久）
    function _freeze(dst, src, into) {
        const jobs = [];
        const read = (s, d, up) => {
            const cs = getComputedStyle(s);
            let text = '';
            const vars = [];
            for (let i = 0; i < cs.length; i++) {
                const p = cs[i], v = cs.getPropertyValue(p);
                if (p.charCodeAt(0) === 45 && p.charCodeAt(1) === 45) {       // --變數
                    if (up && up.getPropertyValue(p) !== v) vars.push([p, v]);
                } else if (v !== '') text += p + ':' + v + ';';
            }
            jobs.push([d, text, vars]);
            for (let i = 0; i < d.children.length && i < s.children.length; i++) {
                if (s.children[i].tagName === d.children[i].tagName) read(s.children[i], d.children[i], cs);
            }
        };
        read(src, dst, into ? getComputedStyle(into) : null);
        jobs.forEach(([d, text, vars]) => {
            const own = d.getAttribute('style') || '';     // 面板自己寫在這顆上的行內樣式照留（跟以前一樣墊在底下）
            d.style.cssText = (own ? own + ';' : '') + text;
            vars.forEach(([p, v]) => { try { d.style.setProperty(p, v); } catch (e) {} });
        });
        dst.style.transition = 'none';
        dst.style.animation = 'none';
        dst.style.transform = 'none';
        dst.style.margin = '0';
    }
    // 抄出來的那幾顆擺哪裡（面板一變寬變窄就重擺：模型的位置多半是照面板大小算的）：
    //   ①排在一般排版流裡、整顆看得到 → 跟著那一串排，不動
    //   ②用 absolute 釘的 → 照那一串的對齊和間距往頭尾推一格，要落在它那個盒子看得到的範圍裡
    //   ③盒子塞滿了（11-15 面板 A：按鈕全裝在一個有 clip-path 的帳本盒裡，往上推一格就出了盒子被切掉、看不到）
    //     → 搬出盒子、樣子照抄的那顆釘住，貼著盒子的邊、照同樣的間距接下去
    function _placeExtras(root) {
        const ui = root.querySelector('.vnep-ui');
        const extras = ui ? Array.prototype.slice.call(ui.querySelectorAll('.vnep-extra')) : [];
        if (!extras.length) return;
        const pr = root.getBoundingClientRect();
        if (!pr.width || !pr.height) return;
        extras.forEach(_resetExtra);
        const mains = _mainEntries(ui);
        if (!mains.length) { _placeBadge(root); return; }
        const R = el => el.getBoundingClientRect();
        const inside = (r, c) => r.left >= c.left - 1 && r.right <= c.right + 1 && r.top >= c.top - 1 && r.bottom <= c.bottom + 1;
        const clip = _clipBox(extras[0], ui, pr);
        const clipped = clip.left > pr.left + 1 || clip.top > pr.top + 1 || clip.right < pr.right - 1 || clip.bottom < pr.bottom - 1;
        const flow = getComputedStyle(extras[0]).position !== 'absolute';
        let lifted = false;
        // ③的動作：先藏起來（不然抄的那顆量到的是被擠過的樣子），照抄的那顆釘住樣子，搬到最外層
        const liftAll = () => {
            extras.forEach(el => el.classList.add('vnep-measure'));
            extras.forEach(el => { _freeze(el, el._vnepSrc, ui); el.classList.add('vnep-lifted'); ui.appendChild(el); el.style.position = 'absolute'; });
            extras.forEach(el => el.classList.remove('vnep-measure'));
            lifted = true;
        };
        if (flow) {
            // ①排版流：塞進去會把原本那幾顆擠小（11-15 面板 B 手機版：一排六格本來就擠，再塞兩格字全疊在一起）、或被盒子切掉 → 搬出去
            // 擠小一點、字還放得下（電腦版那排六格）照樣排在裡面，看起來就是它自己的；擠到字跑出格子外（含裡面那層字）才搬。
            //   跟「沒塞之前」比：本來就凸出去的裝飾不算
            const spill = list => list.reduce((n, el) => n + [el].concat(Array.prototype.slice.call(el.querySelectorAll('*')))
                .filter(x => x.clientWidth && (x.scrollWidth > x.clientWidth + 2 || x.scrollHeight > x.clientHeight + 2)).length, 0);
            extras.forEach(el => el.classList.add('vnep-measure'));
            const base = mains.map(R), spill0 = spill(mains);
            extras.forEach(el => el.classList.remove('vnep-measure'));
            const shrunk = mains.some((el, i) => { const r = R(el); return r.width < base[i].width * 0.92 || r.height < base[i].height * 0.92; });
            const squeezed = shrunk && (spill(mains) > spill0 || spill(extras) > 0);
            if (!squeezed && extras.every(el => inside(R(el), clip))) { _placeBadge(root); return; }
            liftAll();
        }
        // 跟哪一串對齊：抄的那顆所在的那一排（同一個父層）。入口分成兩排的面板（例如面板 B 的 A 面／B 面）拿全部一起算，會擺到兩排中間
        const home = extras[0]._vnepHome;
        const mates = mains.filter(el => el.parentNode === home);
        const line = mates.length >= 2 ? mates : mains;
        // 那一串是靠哪一邊對齊的（左緣、中線、右緣；上緣、中線、下緣）：寬窄不一的一排靠左條子，拿中心算會一格一格往旁邊歪
        const rs = line.map(R);
        const spread = arr => Math.max.apply(null, arr) - Math.min.apply(null, arr);
        const pickMode = (modes) => modes.reduce((best, m) => (spread(rs.map(m.f)) < spread(rs.map(best.f)) - 1 ? m : best));
        const xm = pickMode([{ k: 'l', f: r => r.left }, { k: 'c', f: r => r.left + r.width / 2 }, { k: 'r', f: r => r.right }]);
        const ym = pickMode([{ k: 't', f: r => r.top }, { k: 'c', f: r => r.top + r.height / 2 }, { k: 'b', f: r => r.bottom }]);
        // 一串的間距：相鄰兩顆（照對齊的那一邊量）的差，取中位數
        const dxs = [], dys = [];
        for (let i = 1; i < rs.length; i++) { dxs.push(xm.f(rs[i]) - xm.f(rs[i - 1])); dys.push(ym.f(rs[i]) - ym.f(rs[i - 1])); }
        const med = arr => { if (!arr.length) return 0; const s = arr.slice().sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
        let vx = med(dxs), vy = med(dys);
        if (!vx && !vy) vy = rs[0].height * 1.25;
        const across = Math.abs(vx) > Math.abs(vy);   // 那一串是橫的
        // 擋路的：每一顆入口、帶字的東西（標題、那句話）；整頁大的裝飾（底帶、外框）不算
        const area = pr.width * pr.height;
        const blocks = [];
        ui.querySelectorAll('*').forEach(el => {
            if (el.classList.contains('vnep-extra') || el.closest('.vnep-extra')) return;
            const isAct = el.hasAttribute('data-act');
            const hasText = Array.prototype.some.call(el.childNodes, n => n.nodeType === 3 && n.nodeValue.trim());
            // 有實心底、裡面有字的卡（標題卡）整塊算：只擋字的話，抄出來的會蓋在卡片的空白處（11-15 面板 A 手機版）。
            //   裝著入口的那種外框不算（不然盒子裡永遠擺不進去）
            const card = !isAct && !hasText && el.textContent.trim() && !el.querySelector('[data-act]') && !el.closest('[data-act]')
                && ((_rgb(getComputedStyle(el).backgroundColor) || { a: 0 }).a >= 0.5);
            if (!isAct && !hasText && !card) return;
            const r = R(el);
            if (!r.width || !r.height || (!isAct && r.width * r.height > area * 0.25)) return;
            blocks.push(r);
        });
        // 人物站在中央偏下：那一串本來就沒進那塊，抄的也別擺進去
        const zone = { left: pr.left + pr.width * 0.3, right: pr.left + pr.width * 0.7, top: pr.top + pr.height * 0.36, bottom: pr.bottom };
        const hit = (a, b, pad) => a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad;
        const useZone = !mains.some(el => hit(R(el), zone, 0));
        const first = rs[0], last = rs[rs.length - 1];
        const box = (x, y, w, h) => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h });
        const alignX = (x, s) => xm.k === 'l' ? x : (xm.k === 'r' ? x - s.w : x - s.w / 2);
        const alignY = (y, s) => ym.k === 't' ? y : (ym.k === 'b' ? y - s.h : y - s.h / 2);
        // 一串裡相鄰兩顆之間空多少（抄出來的照這個間距接）
        const sz = rs.reduce((a, r) => ({ w: a.w + r.width / rs.length, h: a.h + r.height / rs.length }), { w: 0, h: 0 });
        const gapX = Math.max(6, Math.abs(vx) - sz.w), gapY = Math.max(6, Math.abs(vy) - sz.h);
        // 找位置：region＝要整顆落在裡面的範圍；more＝多擋的東西；slot(k, s)＝頭上（k<0）／尾巴（k>0）往外第幾格。找不到的那顆給 null
        const plan = (region, more, slot) => {
            const free = (r, taken) => r.left >= Math.max(pr.left, region.left) + 2 && r.right <= Math.min(pr.right, region.right) - 2
                && r.top >= Math.max(pr.top, region.top) + 2 && r.bottom <= Math.min(pr.bottom, region.bottom) - 2
                && !blocks.some(b => hit(r, b, 3)) && !more.some(b => hit(r, b, 3)) && !taken.some(b => b && hit(r, b, 3)) && !(useZone && hit(r, zone, 0));
            const sizes = extras.map(el => { const r = R(el); return { w: r.width, h: r.height }; });
            // 先整組接在那一串的頭上（線索貼著那一串、繼續在最外面），擺不下就整組接在尾巴
            for (const dir of [-1, 1]) {
                const got = [];
                if (sizes.every((s, i) => { const r = slot(dir * (i + 1), s); if (!free(r, got)) return false; got.push(r); return true; })) return got;
            }
            // 頭尾都擺不下整組：一顆一顆找，頭尾輪流往外；再不行疊在尾巴（或剛擺好那顆）旁邊另起一行；再不行找離那一串最近的空位
            const got = [];
            const g = { x: (first.left + last.right) / 2, y: (first.top + last.bottom) / 2 };
            const beside = (a, sign, s) => across
                ? box(a.left, sign < 0 ? a.top - s.h - Math.max(6, a.height * 0.25) : a.bottom + Math.max(6, a.height * 0.25), s.w, s.h)
                : box(sign < 0 ? a.left - s.w - Math.max(6, a.width * 0.08) : a.right + Math.max(6, a.width * 0.08), a.top, s.w, s.h);
            sizes.forEach(s => {
                let pick = null;
                for (let k = 1; k <= extras.length + 2 && !pick; k++) pick = [slot(-k, s), slot(k, s)].find(r => free(r, got)) || null;
                // 前一顆擺好了：這顆緊貼著它、照同樣的間距（兩顆分在畫面兩頭很怪，11-15 面板 B 手機版）。先貼前面＝繼續排在線索前面
                const prev = got.filter(Boolean).slice(-1)[0];
                if (!pick && prev) {
                    const nextTo = sign => across ? box(sign < 0 ? prev.left - s.w - gapX : prev.right + gapX, prev.top, s.w, s.h)
                                                  : box(prev.left, sign < 0 ? prev.top - s.h - gapY : prev.bottom + gapY, s.w, s.h);
                    pick = [nextTo(-1), nextTo(1)].find(r => free(r, got)) || null;
                }
                if (!pick) {
                    const anchors = got.filter(Boolean).reverse().concat([last, first]);
                    for (const a of anchors) { pick = [beside(a, -1, s), beside(a, 1, s)].find(r => free(r, got)) || null; if (pick) break; }
                }
                if (!pick) {
                    let bd = Infinity;
                    for (let y = pr.top + 4; y + s.h <= pr.bottom - 4; y += Math.max(8, s.h / 2)) {
                        for (let x = pr.left + 4; x + s.w <= pr.right - 4; x += Math.max(8, s.w / 3)) {
                            const r = box(x, y, s.w, s.h);
                            if (!free(r, got)) continue;
                            const d = Math.hypot(x + s.w / 2 - g.x, y + s.h / 2 - g.y);
                            if (d < bd) { bd = d; pick = r; }
                        }
                    }
                }
                got.push(pick);
            });
            return got;
        };
        // ②盒子裡：照那一串往頭尾推（absolute 的才推得動；排版流的這步跳過）
        const inSlot = (k, s) => { const a = k < 0 ? first : last; return box(alignX(xm.f(a) + vx * k, s), alignY(ym.f(a) + vy * k, s), s.w, s.h); };
        let picks = lifted ? null : plan(clip, [], inSlot);
        if (!picks || picks.some(p => !p)) {
            // ③搬出盒子：盒子本身也算擋路，貼著盒子的邊、照那一串的間距接下去（沒有盒子切的＝貼著那一串外面那圈）
            if (!lifted) liftAll();
            const edge = clipped ? clip : rs.reduce((a, r) => ({ left: Math.min(a.left, r.left), top: Math.min(a.top, r.top), right: Math.max(a.right, r.right), bottom: Math.max(a.bottom, r.bottom) }),
                { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
            const ax = rs.reduce((a, r) => a + xm.f(r), 0) / rs.length, ay = rs.reduce((a, r) => a + ym.f(r), 0) / rs.length;
            // 那一串往哪個方向排：頭上＝反方向那條邊
            const startLow = across ? vx > 0 : vy > 0;
            const outSlot = (k, s) => {
                const n = Math.abs(k), atStart = (k < 0);
                if (across) {
                    const leftSide = atStart === startLow;
                    const x = leftSide ? edge.left - n * (s.w + gapX) : edge.right + gapX + (n - 1) * (s.w + gapX);
                    return box(x, alignY(ay, s), s.w, s.h);
                }
                const topSide = atStart === startLow;
                const y = topSide ? edge.top - n * (s.h + gapY) : edge.bottom + gapY + (n - 1) * (s.h + gapY);
                return box(alignX(ax, s), y, s.w, s.h);
            };
            picks = plan(pr, [edge], outSlot);
        }
        // 真的哪裡都塞不下：照間距接在尾巴、夾在面板裡（會疊到，總比點不到好）
        picks = picks.map((p, i) => {
            if (p) return p;
            const r0 = R(extras[i]), s = { w: r0.width, h: r0.height };
            const r = inSlot(i + 1, s);
            return box(Math.min(Math.max(r.left, pr.left + 2), pr.right - s.w - 2), Math.min(Math.max(r.top, pr.top + 2), pr.bottom - s.h - 2), s.w, s.h);
        });
        // 用 left/top 搬（模型可能用 right/bottom 釘的，一起放掉；寬高照抄出來的大小，免得放掉 right 之後縮水）
        const uiR = R(ui);
        extras.forEach((el, i) => {
            const pick = picks[i];
            if (lifted) {   // 已經搬到最外層，直接照面板的座標擺
                el.style.right = 'auto'; el.style.bottom = 'auto';
                el.style.left = Math.round(pick.left - uiR.left) + 'px';
                el.style.top = Math.round(pick.top - uiR.top) + 'px';
                return;
            }
            const cs = getComputedStyle(el), me = R(el);
            const ow = el.offsetWidth, oh = el.offsetHeight;
            const ol = el.offsetLeft - (parseFloat(cs.marginLeft) || 0), ot = el.offsetTop - (parseFloat(cs.marginTop) || 0);
            el.style.boxSizing = 'border-box';
            el.style.width = ow + 'px'; el.style.height = oh + 'px';
            el.style.right = 'auto'; el.style.bottom = 'auto';
            el.style.left = Math.round(ol + pick.left - me.left) + 'px';
            el.style.top = Math.round(ot + pick.top - me.top) + 'px';
        });
        _placeBadge(root);
    }
    // 線索那顆的紅色數字（還沒看過的新線）：抄出來的那顆可能有 clip-path，掛在它身上會被切掉 → 掛在面板上、對準它的右上角
    let _badgeN = 0;
    function _placeBadge(root) {
        root = root || _el();
        if (!root) return;
        const btn = root.querySelector('.vnep-ui [data-act="threads"]');
        let b = root.querySelector(':scope > .vnep-badge');
        if (!btn || !_badgeN) { if (b) b.remove(); return; }
        if (!b) { b = document.createElement('span'); b.className = 'vnep-badge'; root.appendChild(b); }
        b.textContent = String(_badgeN);
        const pr = root.getBoundingClientRect(), r = btn.getBoundingClientRect();
        b.style.left = Math.round(Math.min(r.right - pr.left, pr.width - 14)) + 'px';
        b.style.top = Math.round(Math.max(r.top - pr.top, 12)) + 'px';
        b.classList.toggle('vnep-badge-wait', Date.now() < _enterUntil);   // 那顆還在滑進來：數字等它停好再冒
        if (Date.now() < _enterUntil) setTimeout(() => { if (b.isConnected) _placeBadge(root); }, _enterUntil - Date.now() + 60);
    }
    function _refreshBadge() {
        const root = _el();
        if (!root || !root.classList.contains('active') || !root.querySelector('.vnep-ui [data-act="threads"]')) return;
        const T = win.OS_STORY_THREADS || window.OS_STORY_THREADS;
        if (!T || typeof T.unseenCount !== 'function') return;
        const my = _gen;
        T.unseenCount().then(n => { if (my !== _gen) return; _badgeN = n || 0; _placeBadge(root); }).catch(() => {});
    }
    try {
        win.addEventListener('aurelia:story-threads', _refreshBadge);
        win.addEventListener('aurelia:threads-seen', _refreshBadge);
    } catch (e) {}

    // 🚨系統鍵的文字鎖死：模型會忍不住把它們改寫成這個世界的說法（離艦／調律／終端），
    //   但那三顆是遊戲本身的功能，換了名字玩家會找不到自己的手機。
    //   只換 [data-label] 裡那幾個字，模型設計的外框與圖示原樣留著；沒照規則包 span 才整顆換掉。
    const SYS_LABEL = { phone: '手機', settings: '設定', home: '退出' };
    const SYS_NATIVE = { phone: 'btn-phone', settings: 'btn-settings', home: 'btn-home' };
    function _lockSysLabels(root) {
        Object.keys(SYS_LABEL).forEach(act => {
            const el = root.querySelector('[data-act="' + act + '"]');
            if (!el) return;
            const slot = el.querySelector('[data-label]');
            if (slot) slot.textContent = SYS_LABEL[act];
            else el.textContent = SYS_LABEL[act];
        });
    }
    // 面板自己做了哪顆，就收起哪顆原生系統鍵。模型漏做的那顆維持原本的金色框留在畫面上——
    // 醜歸醜，總比手機或退出整個消失好（重做一次面板就會補齊）。
    function _toggleNative(found) {
        Object.keys(SYS_NATIVE).forEach(act => {
            const b = document.getElementById(SYS_NATIVE[act]);
            if (b) b.classList.toggle('vnep-off', found.indexOf(act) >= 0);
        });
    }

    // ── 🩹 對比度守衛（原理同 story_extractor 偷學樣式那條）──
    //   實測最常見的壞法：模型給某個元素換了背景色卻沒給文字色，文字色就從 VN 繼承下來，
    //   白底配上淺色字＝整行看不見。規則裡有寫要成對指定，但寫了不等於做到 → 渲染後自己量一遍。
    function _rgb(s) {
        const m = String(s || '').match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\)/);
        return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
    }
    function _luma(c) { return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255; }
    // 往上找第一層夠實的底色。一路透明到面板本身＝底下是那張啟航圖，亮暗未知。
    function _bgUnder(el, root) {
        let cur = el;
        while (cur && cur !== root) {
            const c = _rgb(win.getComputedStyle ? getComputedStyle(cur).backgroundColor : '');
            if (c && c.a >= 0.5) return c;
            cur = cur.parentElement;
        }
        return null;
    }
    function _guardContrast(root) {
        let fixed = 0, outlined = 0;
        root.querySelectorAll('*').forEach(el => {
            if (el.tagName === 'STYLE') return;
            // 只管自己直接帶文字的元素：容器的文字色改了會連累它整棵子樹
            const hasText = Array.prototype.some.call(el.childNodes, n => n.nodeType === 3 && n.nodeValue.trim());
            if (!hasText) return;
            const cs = getComputedStyle(el);
            const fg = _rgb(cs.color);
            if (!fg) return;
            const bg = _bgUnder(el, root);
            // 🚨半透明卡片(規則禁了但它照做不誤)算出來的對比不作數：底圖會從後面透上來，
            //   而那張圖每個世界都不一樣。底不夠實、或一路透明到底，都補一圈反差描邊。
            const outline = () => {
                if (cs.textShadow && cs.textShadow !== 'none') return;
                el.style.textShadow = _luma(fg) > 0.5
                    ? '0 0 4px rgba(0,0,0,.85), 0 1px 2px rgba(0,0,0,.9)'
                    : '0 0 4px rgba(255,255,255,.85), 0 1px 2px rgba(255,255,255,.9)';
                outlined++;
            };
            if (!bg) { outline(); return; }   // 底是圖片，亮暗說不準 → 不動模型挑的顏色，只加描邊
            const lb = _luma(bg), lt = _luma(fg);
            if ((Math.max(lb, lt) + 0.05) / (Math.min(lb, lt) + 0.05) < 3) {
                el.style.color = lb > 0.5 ? '#14161c' : '#f2f4f8';   // 行內樣式贏過模型寫的任何選擇器
                fixed++;
            }
            if (bg.a < 0.9) outline();
        });
        if (fixed || outlined) console.log('[VN末尾面板] 對比守衛：改字色 ' + fixed + ' 處、加描邊 ' + outlined + ' 處');
        return { fixed: fixed, outlined: outlined };
    }

    // ── 🩹 溢出守衛：把飛出面板的元素拉回來 ──
    //   規則已經禁了 px 寫死與視窗單位，但模型照樣會照桌機尺寸排。面板本身 overflow:hidden，
    //   所以飛出去的東西不是擠壞版面而是「整顆被裁掉看不見」——按鈕消失比排版醜嚴重得多。
    //   用 transform 位移而不是改 left/top：模型可能是用 right/bottom 定位的，改錯邊會跑更遠。
    function _guardOverflow(root) {
        const pr = root.getBoundingClientRect();
        if (!pr.width || !pr.height) return 0;
        let moved = 0;
        const list = root.querySelectorAll('.vnep-ui *');
        // 🚨面板寬度會變（使用者會拉酒館的聊天欄），這支會重跑 → 先把上一次的位移全部清掉再量，
        //   不然 translate 會一次疊一次，元素愈跑愈遠。清完才量，因為清父層會連帶移動子層。
        list.forEach(el => {
            if (el.style.transform) el.style.transform = '';
            if (el.style.maxWidth) { el.style.maxWidth = ''; el.style.boxSizing = ''; }
        });
        // 依文件順序處理：父層先被拉回來，子層量到的位置已經含那次位移
        list.forEach(el => {
            const cs = getComputedStyle(el);
            if (cs.position !== 'absolute' && cs.position !== 'fixed') return;
            let r = el.getBoundingClientRect();
            if (!r.width || !r.height) return;
            // 元素本身就比面板寬時位移救不回來（推回左緣右邊照樣凸出去）→ 先把寬度夾住
            if (r.width > pr.width) {
                el.style.boxSizing = 'border-box';
                el.style.maxWidth = Math.round(pr.width) + 'px';
                r = el.getBoundingClientRect();
            }
            let dx = 0, dy = 0;
            if (r.right > pr.right) dx = pr.right - r.right;
            if (r.left + dx < pr.left) dx = pr.left - r.left;     // 比面板還寬 → 至少對齊左緣
            if (r.bottom > pr.bottom) dy = pr.bottom - r.bottom;
            if (r.top + dy < pr.top) dy = pr.top - r.top;
            if (!dx && !dy) return;
            const t = cs.transform && cs.transform !== 'none' ? cs.transform + ' ' : '';
            el.style.transform = t + 'translate(' + Math.round(dx) + 'px,' + Math.round(dy) + 'px)';
            moved++;
        });
        if (moved) console.warn('[VN末尾面板] 有 ' + moved + ' 個元素排到面板外面，已拉回可視範圍');
        return moved;
    }

    // 面板尺寸一變就重算溢出（酒館聊天欄是可以拖寬拖窄的）。只留一個觀察者，換世界時拆掉。
    // 🚨進場還在滑的時候不量：那時量到的是滑到一半的位置，會把正在進場的按鈕當成跑出去、拉歪一輩子
    // 🚨11-16：觀察者一掛上就會先回報一次（大小根本沒變），以前每次都整組還原、重抄、重擺 → 進場剛演完畫面就頓一下。
    //   現在先對「面板多大、原本那幾顆在哪」（_layoutSig）：跟上次擺好時一樣就不重擺，只照舊量一次有沒有東西跑出去。
    //   保險：同一種大小幾秒內又回來要重擺（重擺 → 大小變 → 又重擺，兩邊互相叫）、或短時間重擺太多次 → 這次不擺，維持現在的位置。
    let _ro = null, _placedSig = '';
    function _layoutSig(root) {
        const ui = root.querySelector('.vnep-ui');
        const pr = root.getBoundingClientRect();
        if (!ui) return '';
        return Math.round(pr.width) + 'x' + Math.round(pr.height) + '|' + _mainEntries(ui).filter(el => !el.classList.contains('vnep-extra')).map(el => {
            const r = el.getBoundingClientRect();
            return [Math.round(r.left - pr.left), Math.round(r.top - pr.top), Math.round(r.width), Math.round(r.height)].join(',');
        }).join(';');
    }
    function _watchResize(root) {
        _unwatch();
        if (typeof ResizeObserver !== 'function') return;
        let t = null, warned = false;
        const runs = [];   // 最近幾次重擺：[時間, 那時的大小]
        const my = _gen;
        _ro = new ResizeObserver(() => {
            clearTimeout(t);
            t = setTimeout(() => {
                if (_stale(root, my) || !root.classList.contains('active')) return;
                try {
                    const sig = _layoutSig(root);
                    if (sig !== _placedSig) {
                        const now = Date.now();
                        while (runs.length && now - runs[0][0] > 4000) runs.shift();
                        if (runs.length >= 6 || runs.filter(r => r[1] === sig).length >= 2) {
                            if (!warned) { warned = true; console.warn('[VN末尾面板] 面板大小一直在變，「繼續」「線索」先不重擺'); }
                        } else {
                            runs.push([now, sig]);
                            _placeExtras(root);
                        }
                    }
                    _guardOverflow(root);
                    _placedSig = _layoutSig(root);
                } catch (e) {}
            }, Math.max(120, _enterUntil - Date.now() + 40));
        });
        _ro.observe(root);
    }

    // ── 🎬 進場：滑進來（10-26 從三個小樣挑的 A，參考資料/vn_end_entrance_LAB.html）──
    //   底圖從暗處慢慢推近；標題、裝飾和每一顆入口從離它最近的那條邊滑進來，照閱讀順序一顆接一顆，
    //   右上的系統鍵最後。每章演完都會看到一次 → 整段壓在 1.3 秒內。
    //   面板是模型生的，程式只認得兩種東西：帶 data-act 的入口（生成規則規定一定有），和最外層的其他東西
    //   （標題、裝飾）；模型把整頁包在一個滿版外框裡的，往裡拆一層再找。
    //   🚨動的是 translate／opacity 這兩個獨立屬性（Web Animations），不碰模型自己寫的 transform——
    //     它歪一點、轉一點、溢出守衛拉回來的位移都還在。動畫一結束就整個拿掉，不留任何樣式。
    //   演出動畫關掉、或系統要求減少動態 → 不演，模型寫的待機小動作也一起停（.vnep-still）。
    const SYS_ACTS = ['phone', 'settings', 'home'];
    const ENTER_MS = 1300;
    let _enterUntil = 0;
    function _motionOk() {
        try {
            if (localStorage.getItem('aurelia_reveal_fx') === '0') return false;   // 大廳設置的「演出動畫」
            if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
            return typeof document.body.animate === 'function';
        } catch (e) { return false; }
    }
    function _enterPieces(root) {
        const ui = root.querySelector('.vnep-ui');
        const box = root.getBoundingClientRect();
        if (!ui || !box.width || !box.height) return null;
        const area = box.width * box.height;
        const items = [], holders = [];
        const walk = (parent, depth) => {
            Array.prototype.forEach.call(parent.children, el => {
                if (el.tagName === 'STYLE') return;
                const r = el.getBoundingClientRect();
                if (!r.width || !r.height) return;
                if (el.matches('[data-act]')) { items.push(el); return; }
                if (el.querySelector('[data-act]')) {
                    // 裝著入口的外框：滿版的往裡拆，一般大小的（像左邊那條入口列）淡入、裡面的入口各自滑
                    if (depth < 2 && r.width * r.height > area * 0.6) walk(el, depth + 1);
                    else { holders.push(el); el.querySelectorAll('[data-act]').forEach(b => items.push(b)); }
                    return;
                }
                items.push(el);
            });
        };
        walk(ui, 0);
        const list = items.map(el => {
            const r = el.getBoundingClientRect();
            const cx = (r.left + r.width / 2 - box.left) / box.width, cy = (r.top + r.height / 2 - box.top) / box.height;
            const d = { left: cx, right: 1 - cx, top: cy, bottom: 1 - cy };
            return {
                el: el, cx: cx, cy: cy,
                edge: Object.keys(d).sort((a, b) => d[a] - d[b])[0],          // 從離它最近的那條邊進來
                sys: SYS_ACTS.indexOf(el.getAttribute('data-act')) >= 0,
                big: r.width * r.height > area * 0.35,                         // 大片裝飾滑起來像整頁在晃：只淡入
            };
        });
        // 閱讀順序：上到下、左到右；系統鍵最後
        list.sort((a, b) => (a.sys - b.sys) || ((a.cy - b.cy) * 3 + (a.cx - b.cx)));
        return { list: list, holders: holders };
    }
    const _OFF = { left: '-28px 0', right: '28px 0', top: '0 -28px', bottom: '0 28px' };
    function _enter(root) {
        const p = _enterPieces(root);
        if (!p) return;
        _enterUntil = Date.now() + ENTER_MS;
        const bg = root.querySelector(':scope > .vnep-bglayer');
        if (bg) _enterBg(bg);
        p.holders.forEach(h => h.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 150, fill: 'backwards' }));
        p.list.forEach((x, i) => x.el.animate(
            x.big ? [{ opacity: 0 }, { opacity: 1 }]
                  : [{ opacity: 0, translate: _OFF[x.edge] }, { opacity: 1, translate: '0 0' }],
            { duration: 420, delay: 200 + Math.min(i * 55, 650), easing: 'cubic-bezier(.2,.9,.3,1.15)', fill: 'backwards' }));
    }
    // 底圖：從暗處慢慢推近。面板已經演到一半才掛上的（圖晚到），用剩下的時間演完，最少半秒
    function _enterBg(layer) {
        const left = _enterUntil - Date.now();
        if (left <= 0 || typeof layer.animate !== 'function') return;
        layer.animate([{ opacity: 0, scale: 1.08, filter: 'brightness(.5)' }, { opacity: 1, scale: 1, filter: 'brightness(1)' }],
                      { duration: Math.max(500, left), easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
    }
    // 不演的時候：模型寫的待機小動作也停（CSS 那邊用 .vnep-still 蓋掉，SVG 自己的動畫另外暫停）
    function _holdStill(root) {
        root.classList.add('vnep-still');
        root.querySelectorAll('svg').forEach(s => { try { s.pauseAnimations(); } catch (e) {} });
    }
    function _unwatch() { try { _ro && _ro.disconnect(); } catch (e) {} _ro = null; }

    // ── 🏅 成就頁 ──
    //   刻意不交給生成端做：這是資料清單，每個世界長不一樣會很難讀，而且隱藏成就要遮。
    //   系統性的東西維持固定樣子（同系統鍵那條理由），變化留給面板本身。
    function _esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])); }
    function _achvRows(list, done, hidden) {
        return (list || []).map(x => {
            const ok = !!(done && done[x.name]);
            // 隱藏成就沒達成前連名字都不給：給了就不叫隱藏了
            const n = (hidden && !ok) ? '？？？' : x.name;
            const d = (hidden && !ok) ? '還沒被碰到的事' : (x.desc || '');
            return '<div class="vnep-ac-row' + (ok ? ' done' : '') + '">' +
                   '<span class="vnep-ac-n">' + _esc(n) + '</span>' +
                   '<span class="vnep-ac-d">' + _esc(d) + '</span></div>';
        }).join('');
    }
    function _hasAchv(w) { const a = w && w.achv; return !!(a && ((a.normal || []).length || (a.bond || []).length || (a.hidden || []).length)); }
    function _hasPlan(w) { const p = w && w.plan; return !!(p && ((p.nodes || []).length || (p.endings || []).length)); }
    // 白板企劃展開的世界多一個分頁「岔路圖」，預設先看它；兩樣只有一樣就不出分頁
    function _openAchv(root, w) {
        root.querySelector('.vnep-achv')?.remove();
        const a = w.achv || {}, done = w.achvDone || {};
        const all = [].concat(a.normal || [], a.bond || [], a.hidden || []);
        const got = all.filter(x => done[x.name]).length;
        const sec = (title, list, hidden) => (list && list.length)
            ? '<div class="vnep-ac-sec">' + title + '</div>' + _achvRows(list, done, hidden) : '';
        const tabs = _hasPlan(w) && _hasAchv(w);
        let tab = _hasPlan(w) ? 'tree' : 'achv';
        const box = document.createElement('div');
        box.className = 'vnep-achv';
        // 📐 航行圖紙皮(同世界門檔案庫):深幕+白藍格紙,成就=測繪紀錄行,達成=紅色審查印章
        box.innerHTML =
            '<div class="vnep-ac-sheet">' +
              '<div class="vnep-ac-head">' +
                (tabs ? '<span class="vnep-ac-tabs"><span class="vnep-ac-tab" data-tab="tree">岔路圖</span><span class="vnep-ac-tab" data-tab="achv">成就</span></span>'
                      : '<span class="vnep-ac-title">' + (tab === 'tree' ? '這個世界的岔路圖' : '這個世界的成就') + '</span>') +
                '<span class="vnep-ac-count"></span>' +
                '<span class="vnep-ac-x">✕</span></div>' +
              '<div class="vnep-ac-body"></div>' +
            '</div>';
        const body = box.querySelector('.vnep-ac-body'), count = box.querySelector('.vnep-ac-count');
        const paint = () => {
            box.querySelectorAll('.vnep-ac-tab').forEach(t => t.classList.toggle('on', t.dataset.tab === tab));
            body.classList.toggle('is-tree', tab === 'tree');
            if (tab === 'achv') {
                count.textContent = '已測繪 ' + got + ' / ' + all.length;
                body.innerHTML = sec('一般', a.normal, false) + sec('與同行者之間', a.bond, false) + sec('隱藏', a.hidden, true);
                return;
            }
            const T = w.plan;
            const hn = T.nodes.filter(n => T.hit[n.code]).length, he = T.endings.filter(e => T.hit[e.code]).length;
            count.textContent = '岔路 ' + hn + ' / ' + T.nodes.length + '・結局 ' + he + ' / ' + T.endings.length;
            body.innerHTML = _treeHtml(T, w.name);
            const wrap = body.querySelector('.vnep-tr-wrap');   // 比圖紙寬（手機）：一打開先捲到正中間，最上面的開頭才看得到
            if (wrap) wrap.scrollLeft = Math.max(0, (wrap.scrollWidth - wrap.clientWidth) / 2);
            const S = win.VN_EndShow || window.VN_EndShow;      // 亮著的結局點一下＝重看片尾
            if (S && _motionOk()) body.querySelectorAll('.vnep-tr-n.is-end.is-on').forEach(g => {
                g.classList.add('can-replay');
                g.addEventListener('click', () => S.replay(g.getAttribute('data-c')));
            });
        };
        box.querySelectorAll('.vnep-ac-tab').forEach(t => t.addEventListener('click', () => { tab = t.dataset.tab; paint(); }));
        // 面板漏做的入口會用原本的基本鍵補（#vn-end-basic，跟面板同一層、排在後面）：圖紙開著時把面板墊高，不然那幾顆疊在圖紙上
        const close = () => { box.remove(); root.classList.remove('vnep-sheet-open'); };
        box.querySelector('.vnep-ac-x').addEventListener('click', close);
        // 點深幕空白處也能關(圖紙本體不關)
        box.addEventListener('click', (e) => { if (e.target === box) close(); });
        root.appendChild(box);
        root.classList.add('vnep-sheet-open');
        paint();
        // 10-29 以前的世界第一次打開：①企劃沒寫「接在誰後面」→ 叫世界門補線 ②岔路標記出來前就在玩 → 叫副模型讀前面的章節補亮走過的。
        //   各叫一次模型、一件做完重畫一次再做下一件；補不成照現在的樣子畫
        const WG = _wg();
        const jobs = [];
        if (_hasPlan(w) && !w.plan.linked && WG && typeof WG.fillPlanLinks === 'function') jobs.push(['這份企劃是舊的，正在把岔路連起來……', () => WG.fillPlanLinks()]);
        if (_hasPlan(w) && w.plan.backfill && WG && typeof WG.backfillPlan === 'function') jobs.push(['正在讀前面的章節，把已經走過的岔路補亮……', () => WG.backfillPlan()]);
        const note = t => { body.querySelector('.vnep-tr-note')?.remove(); if (t && tab === 'tree') body.insertAdjacentHTML('afterbegin', '<div class="vnep-tr-note">' + t + '</div>'); };
        (async () => {
            for (const [t, run] of jobs) {
                if (!box.isConnected) return;
                note(t);
                try { const T = await run(); if (T) w.plan = T; } catch (e) {}
                if (box.isConnected && tab === 'tree') paint();
            }
            note('');
            // 🎬 還沒在導覽裡演過的格子（新走到的、剛補亮的）→ 鏡頭沿路跟過去、新的那幾格火燒解鎖（vn_end_show.js，演完它會記下來）
            const S = win.VN_EndShow || window.VN_EndShow, T = w.plan;
            if (!box.isConnected || tab !== 'tree' || !S || typeof S.tour !== 'function' || !_hasPlan(w)) return;
            const fresh = Object.keys(T.hit || {}).filter(c => !(T.toured || {})[c]);
            if (!fresh.length) return;
            try {
                if (await S.tour({ tree: T, world: w.name, fresh })) {
                    T.toured = Object.assign({}, T.toured || {});
                    fresh.forEach(c => { T.toured[c] = Date.now(); });
                }
            } catch (e) { console.warn('[VN末尾面板] 岔路圖導覽沒演成：' + e.message); }
        })();
    }

    // ── 🌳 岔路圖 ──
    //   開頭在最上面，岔路照「接在誰後面」一層層往下，結局排在最底下一排（像遊戲的 BRANCH 圖）。
    //   走過的實線、寫第幾章；沒走過的虛線、？？？；結局沒走到只露好／壞／意外。最近走到的那一格標「目前」。
    //   太寬就在圖紙裡左右捲，不縮字（手機上縮到看不清比捲還糟）。
    const _TR = { W: 112, H: 46, GX: 18, GY: 34, PAD: 14 };
    const _EKIND = { good: '好結局', bad: '壞結局', surprise: '意外結局' };
    function _clip(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
    function _treeLayout(T) {
        const byCode = {};
        T.nodes.forEach(n => { byCode[n.code] = n; });
        const depth = {}, busy = {};
        const dep = c => {
            if (depth[c]) return depth[c];
            if (busy[c]) return 1;   // 接成一圈的：當成接在開頭，不然算不完
            busy[c] = true;
            const ps = byCode[c].after.filter(p => byCode[p]);
            const d = 1 + (ps.length ? Math.max.apply(null, ps.map(dep)) : 0);
            busy[c] = false;
            return (depth[c] = d);
        };
        T.nodes.forEach(n => dep(n.code));
        const maxD = T.nodes.length ? Math.max.apply(null, T.nodes.map(n => depth[n.code])) : 0;
        const rows = [['S']];
        for (let d = 1; d <= maxD; d++) rows.push(T.nodes.filter(n => depth[n.code] === d).map(n => n.code));
        if (T.endings.length) rows.push(T.endings.map(e => e.code));
        const parentsOf = c => {
            if (c === 'S') return [];
            if (c[0] === 'E') { const e = T.endings.find(x => x.code === c); return (e.from || []).length ? e.from : ['S']; }
            const ps = byCode[c].after.filter(p => byCode[p]);
            return ps.length ? ps : ['S'];
        };
        const { W, H, GX, GY, PAD } = _TR;
        const widest = Math.max.apply(null, rows.map(r => r.length));
        const width = PAD * 2 + widest * W + (widest - 1) * GX;
        const pos = {};
        rows.forEach((row, ri) => {
            // 照爸爸們的平均位置排，線才不會交叉成一團
            if (ri > 0) {
                const avg = c => { const ps = parentsOf(c).filter(p => pos[p]); return ps.length ? ps.reduce((s, p) => s + pos[p].x, 0) / ps.length : 0; };
                row.sort((a, b) => avg(a) - avg(b));
            }
            const rw = row.length * W + (row.length - 1) * GX;
            row.forEach((c, i) => { pos[c] = { x: (width - rw) / 2 + i * (W + GX), y: PAD + ri * (H + GY) }; });
        });
        return { rows, pos, parentsOf, width, height: PAD * 2 + rows.length * H + (rows.length - 1) * GY };
    }
    function _treeHtml(T, worldName) {
        const L = _treeLayout(T);
        const { W, H } = _TR;
        const hit = T.hit || {};
        const latest = Object.keys(hit).filter(c => c[0] === 'N' && hit[c].at).sort((a, b) => hit[b].at - hit[a].at)[0];
        const lit = c => c === 'S' || !!hit[c];
        // 只寫第幾章（10-30：當下走到的那格以前寫成「10/30」看不懂）；數不出章數的（補亮時模型沒給）就空著
        const when = c => { const h = hit[c] || {}; return h.ch ? '第 ' + h.ch + ' 章' : ''; };
        const edges = [];
        Object.keys(L.pos).forEach(c => L.parentsOf(c).forEach(p => {
            if (!L.pos[p]) return;
            const a = L.pos[p], b = L.pos[c];
            const x1 = a.x + W / 2, y1 = a.y + H, x2 = b.x + W / 2, y2 = b.y, my = (y1 + y2) / 2;
            edges.push('<path class="vnep-tr-edge' + (lit(p) && lit(c) ? ' on' : '') + '" d="M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + my + ' ' + x2 + ' ' + my + ' ' + x2 + ' ' + (y2 - 2) + '"/>');
        }));
        const box = (c, cls, t1, t2, tip) => {
            const p = L.pos[c];
            return '<g class="vnep-tr-n ' + cls + '" data-c="' + c + '">' + (tip ? '<title>' + _esc(tip) + '</title>' : '') +
                '<rect x="' + p.x + '" y="' + p.y + '" width="' + W + '" height="' + H + '" rx="4"/>' +
                '<text class="t1" x="' + (p.x + W / 2) + '" y="' + (p.y + (t2 ? 18 : H / 2 + 1)) + '">' + _esc(t1) + '</text>' +
                (t2 ? '<text class="t2" x="' + (p.x + W / 2) + '" y="' + (p.y + 34) + '">' + _esc(t2) + '</text>' : '') + '</g>';
        };
        const nodes = [box('S', 'is-start', _clip(worldName || '降生', 7), '降生', worldName)];
        T.nodes.forEach(n => {
            nodes.push(hit[n.code]
                ? box(n.code, 'is-on' + (n.code === latest ? ' is-now' : ''), _clip(n.name, 7), [when(n.code), n.code === latest ? '目前' : ''].filter(Boolean).join('・'), n.name)
                : box(n.code, 'is-off', '？？？', '', ''));
        });
        T.endings.forEach(e => {
            const k = _EKIND[e.kind] ? e.kind : 'other', label = _EKIND[e.kind] || '結局';
            nodes.push(hit[e.code]
                ? box(e.code, 'is-end is-on k-' + k, _clip(e.name, 7), label + (when(e.code) ? '・' + when(e.code) : ''), e.name)
                : box(e.code, 'is-end is-off k-' + k, label, '？？？', ''));
        });
        const replay = _motionOk() && T.endings.some(e => hit[e.code]) && (win.VN_EndShow || window.VN_EndShow);
        return '<div class="vnep-tr-wrap"><svg class="vnep-tr" width="' + L.width + '" height="' + L.height + '" viewBox="0 0 ' + L.width + ' ' + L.height + '">' +
            edges.join('') + nodes.join('') + '</svg></div>' +
            '<div class="vnep-tr-legend"><span class="on">走過的</span><span class="off">還鎖著</span>' + (T.linked ? '' : '<span class="flat">線照企劃順序排</span>') +
            (replay ? '<span class="flat">點亮著的結局重看片尾</span>' : '') + '</div>';
    }

    // ── 🎬 結局 ──
    //   劇情播到 [Ending|E1] 那一句時演（只演一次，世界門記 shown）：
    //   演出動畫開著＝片尾（vn_end_show.js：插圖回顧＋名單→結局圖→岔路圖導覽→選擇），關著或片尾拿不到料＝下面這張結局卡。
    //   「留下來」接著播；「撤離回奧瑞亞」也是先接著播，這一章演完世界門才撤
    //   （酒館撤離會重新載入聊天，播到一半撤會把劇情打斷）。
    function showEnding(h, onClose) {
        const S = win.VN_EndShow || window.VN_EndShow;
        if (S && typeof S.ending === 'function' && _motionOk()) {
            try { S.ending(h, onClose, () => _endingCard(h, onClose)); return; } catch (e) { console.warn('[VN末尾面板] 片尾沒開成：' + e.message); }
        }
        _endingCard(h, onClose);
    }
    function _endingCard(h, onClose) {
        document.getElementById('vnep-ending')?.remove();
        const k = _EKIND[h.kind] ? h.kind : 'other';
        const el = document.createElement('div');
        el.id = 'vnep-ending';
        el.className = 'vnep-ending' + (_motionOk() ? '' : ' still');
        el.innerHTML =
            '<div class="vnep-end-card k-' + k + '">' +
              '<div class="vnep-end-world">' + _esc(h.world || '') + '・結局</div>' +
              '<div class="vnep-end-name">' + _esc(h.name) + '</div>' +
              '<div class="vnep-end-kind">' + (_EKIND[h.kind] || '結局') + '</div>' +
              '<div class="vnep-end-meta">' + (h.ch ? '第 ' + h.ch + ' 章・' : '') + '走過 ' + h.nodesHit + ' / ' + h.nodesTotal + ' 個岔路</div>' +
              '<div class="vnep-end-btns"><button type="button" data-k="stay">留下來繼續過日子</button><button type="button" data-k="leave">撤離回奧瑞亞</button></div>' +
            '</div>';
        let closing = false;
        el.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
            if (closing) return;
            closing = true;
            if (b.dataset.k === 'leave') {
                const WG = _wg();
                if (WG && WG.leaveAfterChapter) WG.leaveAfterChapter(true);
                const A = win.AUI || window.AUI;
                if (A && A.toast) A.toast('這一章演完就送妳回奧瑞亞');
            }
            el.classList.add('out');
            setTimeout(() => {   // 等收起的動畫跑完（不靠 animationend：動畫被關掉時它不會來）
                el.remove();
                if (typeof onClose === 'function') { try { onClose(); } catch (e) {} }
            }, el.classList.contains('still') ? 0 : 260);
        }));
        document.body.appendChild(el);
    }

    // ── 🧭 內建的結束畫面：世界沒有自己那份（書的世界、生成失敗、被移除）時用這份，不退回奧瑞亞的章末簡報卡 ──
    //   按鈕散在四周、中間留給人物。這份只是墊著用的：每個世界真正的結束畫面由模型整頁自己排（os_worldgate.js 的 _expandPanel）。
    //   排法不准每個世界都一樣：廢土自己一種（BUILTIN_LAYOUT：標題左上、探索左側錯開），其他世界照編號從 LAYOUTS 抽一種。外觀是另一件事（SKINS）：
    //   waste＝鏽鐵牌（撿來的鐵皮、四角鉚釘、黃黑警示漆，繼續是黃色警示鐵牌）；其他題材先用 base＝準星（黑底金角框、小英文代號，
    //   繼續是鎖定框，跟世界門出發頁同一套黑金）。新題材＝SKINS 加一套＋_skinOf 加一條認法。
    //   照生成面板的同一份規則寫（wgp- 開頭、實色底、字色寫死、@container vnep、不用 @media／vw），走同一條 render：
    //   綁按鈕、補漏做、進場、量對比、手機收窄都照舊。沒接到的那顆（例如沒有成就清單）直接收起來，不留暗鈕。
    //   小樣在 參考資料/WG_END_PANEL_LAB.html。
    const BUILTIN_BTN = (cls, act, ic, t, code) => '<button type="button" class="wgp-b ' + cls + '" data-act="' + act + '"><small class="wgp-code">' + code + '</small>' +
        '<span class="wgp-t"><i class="fa-solid ' + ic + '"></i>' + t + '</span></button>';
    const BUILTIN_HTML = (name, line, skin) =>
        '<div class="wgp-root wgp-s-' + skin + '">' +
        '<div class="wgp-head wgp-face"><div class="wgp-kick">PARALLAX // 視差世界</div><div class="wgp-name">' + _esc(name) + '</div>' +
            (line ? '<div class="wgp-line">' + _esc(line) + '</div>' : '') + '</div>' +
        '<div class="wgp-sys">' +
            '<button type="button" class="wgp-sb wgp-face" data-act="phone"><i class="fa-solid fa-mobile-screen"></i><span data-label>手機</span></button>' +
            '<button type="button" class="wgp-sb wgp-face" data-act="settings"><i class="fa-solid fa-gear"></i><span data-label>設定</span></button>' +
            '<button type="button" class="wgp-sb wgp-face" data-act="home"><i class="fa-solid fa-right-from-bracket"></i><span data-label>退出</span></button></div>' +
        '<div class="wgp-meta">' +
            '<button type="button" class="wgp-mb wgp-face" data-act="ctx"><i class="fa-solid fa-gauge"></i><span>上下文</span></button>' +
            '<button type="button" class="wgp-mb wgp-face" data-act="regen"><i class="fa-solid fa-rotate-right"></i><span>這章重來</span></button></div>' +
        '<div class="wgp-left">' + BUILTIN_BTN('wgp-face', 'threads', 'fa-diagram-project', '線索', 'CLUES') + BUILTIN_BTN('wgp-face wgp-b2', 'map', 'fa-map-location-dot', '地圖', 'MAP') +
            BUILTIN_BTN('wgp-face wgp-b3', 'achv', 'fa-medal', '成就', 'BADGES') + '</div>' +
        '<div class="wgp-low">' + BUILTIN_BTN('wgp-face', 'journal', 'fa-book-open', '日誌', 'LOG') + BUILTIN_BTN('wgp-face', 'calendar', 'fa-calendar-days', '日曆', 'DAYS') + '</div>' +
        '<div class="wgp-right">' + BUILTIN_BTN('wgp-face wgp-data', 'data', 'fa-folder-open', '資料與狀態', 'STATUS') +
            '<button type="button" class="wgp-go" data-act="go"><span class="wgp-x"></span><span class="wgp-gt"><small>LOCK ON</small><b>繼續</b></span><i class="fa-solid fa-arrow-right-long"></i></button></div>' +
        '</div>';
    // 廢土以外的排法（接在 BUILTIN_LAYOUT 後面蓋過去）；🚨 置中別用 transform／translate：進場動畫會動到
    const LAYOUTS = [
        // 底列：標題上緣置中，探索那幾顆沿下緣排一排，紀錄疊在上面，上下文搬到左上
        ['@container vnep (min-width: 561px){',
        '.wgp-head{left:0;right:0;margin:0 auto;width:fit-content;max-width:46%;text-align:center;top:5%;}',
        '.wgp-meta{right:auto;left:3%;top:4%;align-items:flex-start;}',
        '.wgp-left{top:auto;bottom:6%;flex-direction:row;gap:.7em;}',
        '.wgp-b2,.wgp-b3{margin-left:0;}',
        '.wgp-low{bottom:calc(6% + 4.6em);}',
        '}',
        '@container vnep (min-width: 561px) and (max-width: 1000px){.wgp-head{top:calc(4% + 3.4em);}.wgp-line{display:none;}}'],
        // 右側階梯：標題壓在左下，探索沿右緣一階一階往內縮，紀錄和上下文在左上
        ['@container vnep (min-width: 561px){',
        '.wgp-head{top:auto;bottom:6%;max-width:min(40%,30em);}',
        '.wgp-left{left:auto;right:4%;top:22%;align-items:flex-end;}',
        '.wgp-b{align-items:flex-end;}',
        '.wgp-b2{margin-left:0;margin-right:2.2em;}',
        '.wgp-b3{margin-left:0;margin-right:4.4em;}',
        '.wgp-low{bottom:auto;top:6%;}',
        '.wgp-meta{right:auto;left:4%;top:calc(6% + 4.6em);flex-direction:row;}',
        '}',
        '@container vnep (max-width: 560px){',
        '.wgp-left{left:auto;flex-direction:column;align-items:flex-end;flex-wrap:nowrap;bottom:calc(6% + 11.2em);}',
        '}'],
        // 直書：世界名直排貼左緣，探索在右側排成一直列，紀錄和上下文收在左下
        ['@container vnep (min-width: 561px){',
        '.wgp-head{writing-mode:vertical-rl;left:3%;top:5%;max-width:none;max-height:58%;padding:1.3em .8em;}',
        '.wgp-line{margin-top:0;margin-right:.6em;max-height:20em;}',
        '.wgp-name{margin-top:0;margin-right:.25em;}',
        '.wgp-left{left:auto;right:4%;top:22%;align-items:stretch;}',
        '.wgp-b2,.wgp-b3{margin-left:0;}',
        '.wgp-meta{right:auto;left:4%;top:auto;bottom:calc(6% + 4.4em);flex-direction:row;}',
        '}',
        '@container vnep (max-width: 560px){',
        '.wgp-left{right:auto;flex-direction:column;flex-wrap:nowrap;}',
        '.wgp-low{left:auto;right:4%;flex-direction:column;align-items:flex-end;}',
        '}'],
    ];
    // 版面（廢土用這份；其他世界拿它打底）
    const BUILTIN_LAYOUT = [
        '.wgp-root{position:absolute;inset:0;}',
        '.wgp-root button{font:inherit;cursor:pointer;}',
        '.wgp-head{position:absolute;left:4%;top:6%;max-width:min(52%,34em);padding:.9em 1.4em 1em;}',
        '.wgp-kick{font-size:clamp(9px,1.1cqw,12px);letter-spacing:.3em;}',
        '.wgp-name{margin-top:.25em;font-size:clamp(20px,3.4cqw,34px);letter-spacing:.1em;line-height:1.2;}',
        '.wgp-line{margin-top:.45em;font-size:clamp(11px,1.35cqw,14px);line-height:1.7;letter-spacing:.06em;}',
        '.wgp-sys{position:absolute;right:3%;top:4%;display:flex;gap:.5em;}',
        '.wgp-meta{position:absolute;right:3%;top:calc(4% + 3.4em);display:flex;flex-direction:column;align-items:flex-end;gap:.45em;}',
        '.wgp-sb,.wgp-mb{display:flex;align-items:center;gap:.45em;padding:.45em .9em;border:0;font-size:clamp(11px,1.2cqw,13px);letter-spacing:.12em;}',
        '.wgp-mb{font-size:clamp(10px,1.1cqw,12px);padding:.35em .8em;}',
        '.wgp-b{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:.15em;border:0;font-size:clamp(12px,1.55cqw,15px);letter-spacing:.16em;}',
        '.wgp-t{display:flex;align-items:center;gap:.6em;}',
        '.wgp-t i{width:1.1em;text-align:center;}',
        '.wgp-left{position:absolute;left:4%;top:40%;display:flex;flex-direction:column;align-items:flex-start;gap:.9em;}',
        '.wgp-b2{margin-left:2.4em;}',
        '.wgp-b3{margin-left:1em;}',
        '.wgp-low{position:absolute;left:4%;bottom:6%;display:flex;gap:.8em;}',
        '.wgp-right{position:absolute;right:4%;bottom:6%;display:flex;flex-direction:column;align-items:flex-end;gap:.9em;}',
        '.wgp-go{position:relative;display:flex;align-items:center;gap:.9em;}',
        '.wgp-gt{display:flex;flex-direction:column;align-items:flex-start;}',
        '.wgp-gt b{font-size:clamp(18px,2.8cqw,26px);letter-spacing:.32em;}',
        '.wgp-b.vnep-dead,.wgp-mb.vnep-dead,.wgp-go.vnep-dead{display:none;}',
        // 窄（聊天欄縮起來、手機直立）：上下文那排接在系統鍵下面、標題放寬往下挪，探索那排改橫的（會折行）、紀錄接在資料上面，繼續整條
        '@container vnep (max-width: 560px){',
        '.wgp-head{left:4%;right:4%;max-width:none;top:calc(4% + 5.2em);padding:.7em 1em .8em;}',
        '.wgp-sys{left:4%;right:4%;justify-content:flex-end;}',
        '.wgp-line{display:none;}',
        '.wgp-left{top:auto;bottom:calc(6% + 11.2em);left:4%;right:4%;flex-direction:row;flex-wrap:wrap;gap:.55em;}',
        '.wgp-b2,.wgp-b3{margin-left:0;}',
        '.wgp-low{bottom:calc(6% + 7.6em);left:4%;}',
        '.wgp-meta{top:calc(4% + 2.6em);right:4%;flex-direction:row;}',
        '.wgp-right{left:4%;right:4%;align-items:stretch;}',
        '.wgp-data{align-self:flex-start;}',
        '.wgp-go{justify-content:center;}',
        '}',
    ];
    const SKINS = {
        // 準星：黑底、金色鎖定角框、小英文代號；繼續＝鎖定框＋十字準星
        base: [
            '.wgp-s-base .wgp-face{background:rgba(10,8,6,.9);color:#f3eadb;}',
            '.wgp-s-base .wgp-head::before,.wgp-s-base .wgp-head::after{content:"";position:absolute;width:14px;height:14px;border:2px solid #e2a85c;}',
            '.wgp-s-base .wgp-head::before{left:-4px;top:-4px;border-right:0;border-bottom:0;}',
            '.wgp-s-base .wgp-head::after{right:-4px;bottom:-4px;border-left:0;border-top:0;}',
            '.wgp-s-base .wgp-kick{font-family:ui-monospace,Consolas,monospace;color:#e2a85c;}',
            '.wgp-s-base .wgp-name{font-family:"Noto Serif TC","Songti TC",serif;color:#f3eadb;}',
            '.wgp-s-base .wgp-line{color:#d8c4a6;}',
            '.wgp-s-base .wgp-sb,.wgp-s-base .wgp-mb{border:1px solid rgba(226,168,92,.45);color:#e9dcc6;transition:background .2s,color .2s;}',
            '.wgp-s-base .wgp-mb{color:#d8c4a6;}',
            '.wgp-s-base .wgp-sb:hover,.wgp-s-base .wgp-mb:hover{background:#e2a85c;color:#1a120a;}',
            '.wgp-s-base .wgp-b{padding:.5em 1.3em .55em 1.1em;transition:background .2s,color .2s;}',
            '.wgp-s-base .wgp-code{font:9.5px/1 ui-monospace,Consolas,monospace;letter-spacing:.25em;color:#e2a85c;}',
            '.wgp-s-base .wgp-t i{color:#e2a85c;}',
            '.wgp-s-base .wgp-b::before,.wgp-s-base .wgp-b::after{content:"";position:absolute;width:9px;height:9px;border:1.5px solid #e2a85c;transition:all .2s;}',
            '.wgp-s-base .wgp-b::before{left:-3px;top:-3px;border-right:0;border-bottom:0;}',
            '.wgp-s-base .wgp-b::after{right:-3px;bottom:-3px;border-left:0;border-top:0;}',
            '.wgp-s-base .wgp-b:hover{background:#e2a85c;color:#1a120a;}',
            '.wgp-s-base .wgp-b:hover .wgp-code,.wgp-s-base .wgp-b:hover i{color:#1a120a;}',
            '.wgp-s-base .wgp-b:hover::before{left:-7px;top:-7px;}',
            '.wgp-s-base .wgp-b:hover::after{right:-7px;bottom:-7px;}',
            '.wgp-s-base .wgp-go{padding:.55em 1.5em;background:rgba(10,8,6,.92);color:#f3eadb;border:1.5px solid #e2a85c;transition:background .2s,color .2s;}',
            '.wgp-s-base .wgp-go > i{display:none;}',
            '.wgp-s-base .wgp-gt small{font:10px/1 ui-monospace,Consolas,monospace;letter-spacing:.25em;color:#e2a85c;}',
            '.wgp-s-base .wgp-x{position:relative;width:26px;height:26px;border:1.5px solid #e2a85c;border-radius:50%;flex:none;}',
            '.wgp-s-base .wgp-x::before,.wgp-s-base .wgp-x::after{content:"";position:absolute;left:50%;top:50%;background:#e2a85c;transform:translate(-50%,-50%);}',
            '.wgp-s-base .wgp-x::before{width:36px;height:1.5px;}',
            '.wgp-s-base .wgp-x::after{width:1.5px;height:36px;}',
            '.wgp-s-base .wgp-go:hover{background:#e2a85c;color:#1a120a;}',
            '.wgp-s-base .wgp-go:hover small{color:#1a120a;}',
        ],
        // 鏽鐵牌：鐵皮（鏽色漸層＋四角鉚釘）、左邊黃黑警示漆、模板字；繼續＝黃色警示鐵牌
        waste: [
            '.wgp-s-waste .wgp-face{color:#ecdcb8;box-shadow:inset 0 0 0 1px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,220,170,.12),0 6px 14px rgba(0,0,0,.5);background:' +
                'radial-gradient(circle at 7px 7px,#2a1a10 2.2px,#a07a55 2.6px,transparent 3.4px),radial-gradient(circle at calc(100% - 7px) 7px,#2a1a10 2.2px,#a07a55 2.6px,transparent 3.4px),' +
                'radial-gradient(circle at 7px calc(100% - 7px),#2a1a10 2.2px,#a07a55 2.6px,transparent 3.4px),radial-gradient(circle at calc(100% - 7px) calc(100% - 7px),#2a1a10 2.2px,#a07a55 2.6px,transparent 3.4px),' +
                'radial-gradient(ellipse at 30% 20%,rgba(150,80,30,.55),transparent 60%),radial-gradient(ellipse at 80% 90%,rgba(110,50,20,.6),transparent 55%),linear-gradient(160deg,#4f3524,#3a261a 60%,#4a2f1d);}',
            '.wgp-s-waste .wgp-head{padding-left:1.9em;}',
            '.wgp-s-waste .wgp-head::before,.wgp-s-waste .wgp-b::before{content:"";position:absolute;left:0;top:0;bottom:0;width:9px;background:repeating-linear-gradient(-45deg,#d9a521 0 8px,#1d1610 8px 16px);}',
            '.wgp-s-waste .wgp-b::before{width:5px;background:repeating-linear-gradient(-45deg,#d9a521 0 5px,#1d1610 5px 10px);}',
            '.wgp-s-waste .wgp-kick{letter-spacing:.4em;color:#d9a521;}',
            '.wgp-s-waste .wgp-name,.wgp-s-waste .wgp-gt b{font-family:Impact,"Arial Black","Noto Sans TC",sans-serif;font-weight:900;letter-spacing:.14em;}',
            '.wgp-s-waste .wgp-name{color:#f1e2c0;text-shadow:1px 1px 0 #1d1610;}',
            '.wgp-s-waste .wgp-line{color:#d4bf98;}',
            '.wgp-s-waste .wgp-code{display:none;}',
            '.wgp-s-waste .wgp-b{padding:.7em 1.4em .7em 1.6em;font-weight:700;letter-spacing:.22em;transition:transform .2s,filter .2s;}',
            '.wgp-s-waste .wgp-t i{color:#d9a521;}',
            '.wgp-s-waste .wgp-b:hover{transform:translateX(4px) rotate(-1deg);filter:brightness(1.18);}',
            '.wgp-s-waste .wgp-sb:hover,.wgp-s-waste .wgp-mb:hover{filter:brightness(1.2);}',
            '.wgp-s-waste .wgp-sb i,.wgp-s-waste .wgp-mb i{color:#d9a521;}',
            '.wgp-s-waste .wgp-go{padding:.55em 1.5em;color:#1d1610;border:3px solid #1d1610;outline:2px solid #d9a521;box-shadow:0 8px 16px rgba(0,0,0,.55);transform:rotate(-1.5deg);transition:transform .2s;background:' +
                'radial-gradient(circle at 8px 8px,#1d1610 2.4px,transparent 3px),radial-gradient(circle at calc(100% - 8px) 8px,#1d1610 2.4px,transparent 3px),' +
                'radial-gradient(circle at 8px calc(100% - 8px),#1d1610 2.4px,transparent 3px),radial-gradient(circle at calc(100% - 8px) calc(100% - 8px),#1d1610 2.4px,transparent 3px),linear-gradient(170deg,#e3b437,#c98f1e);}',
            '.wgp-s-waste .wgp-go:hover{transform:rotate(0) scale(1.04);}',
            '.wgp-s-waste .wgp-x,.wgp-s-waste .wgp-gt small{display:none;}',
            '.wgp-s-waste .wgp-go > i{font-size:1.2em;color:#1d1610;}',
        ],
    };
    // 這個世界穿哪套：先看題材、風格、名字。那句介紹只在沒有題材時才看，而且只認講得很死的字——
    //   「廢墟」「荒原」這種奇幻世界也常寫，認了會整個世界變鏽鐵
    function _skinOf(w) {
        const own = [w.name, w.genre, w.style].filter(Boolean).join(' ');
        if (/廢土|末日|末世|輻射|核戰|荒原|塵土|廢墟|屍潮/.test(own)) return 'waste';
        if (!w.genre && /廢土|末世|輻射|核戰|屍潮/.test(w.concept || '')) return 'waste';
        return 'base';
    }
    // 哪一種排法：照世界編號算，同一個世界每次都一樣
    function _layoutOf(w) {
        const s = String(w.id || w.name || ''); let h = 0;
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
        return h % LAYOUTS.length;
    }
    function _builtinPanel(w) {
        const skin = _skinOf(w);
        return { html: BUILTIN_HTML(w.name || '視差世界', w.concept || '', skin), css: BUILTIN_LAYOUT.concat(skin === 'waste' ? [] : LAYOUTS[_layoutOf(w)], SKINS[skin]).join('\n'), builtin: true, skin };
    }

    // ── 🎨 主題色票：結束畫面長什麼顏色，從它開的小窗（線索、日誌、日曆、做出選擇、上下文、資料中心、成就、岔路圖、劇情那套設置）就跟著什麼顏色。
    //   小窗的樣子只有一套，顏色讀 <html> 上的 --vt-*；沒有色票（不在視差世界裡）＝退回各自寫的原色（黑金）。
    //   每套皮只給三個顏色：base＝底（那塊牌子的顏色）、acc＝重點色、ink＝字；其他深淺由 _toneVars 算，新皮加一列就好。
    //   模型做的結束畫面沒有這一列 → 照它畫出來的按鈕量（_toneOfPanel），量過記在 _toneMemo。
    const TONES = {
        base: { base: '#0d0a07', acc: '#e2a85c', ink: '#f3eadb' },
        waste: { base: '#3a261a', acc: '#d9a521', ink: '#ecdcb8' },
    };
    const _toneMemo = {};
    const _hx = s => { const m = /^#([0-9a-f]{6})$/i.exec(s); return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : null; };
    const _mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    function _hsl(c) {
        const [r, g, b] = c.map(v => v / 255), x = Math.max(r, g, b), n = Math.min(r, g, b), l = (x + n) / 2, d = x - n;
        if (!d) return [0, 0, l];
        const h = x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4;
        return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
    }
    function _rgb(h, s, l) {
        const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
        return [f(0), f(8), f(4)];
    }
    const _lum = c => { const v = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const _ratio = (a, b) => { const x = _lum(a), y = _lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    // 底一律壓成很深的同色相（小窗疊在人物圖上，要壓得住）；重點色和字不夠亮就往上提，提到讀得清楚
    function _toneVars(t) {
        const H = _hsl(t.base), S = Math.min(0.42, H[1]), bg = _rgb(H[0], S, 0.085), bg2 = _rgb(H[0], S, 0.125), bg3 = _rgb(H[0], S, 0.17), white = [255, 255, 255];
        const up = (c, min) => { let k = c, i = 0; while (_ratio(k, bg3) < min && i++ < 24) k = _mix(k, white, 0.08); return k; };
        const acc = up(t.acc, 5), ink = up(t.ink || _mix(white, acc, 0.14), 9), ink2 = up(_mix(ink, bg, 0.36), 5), lit = _mix(acc, [255, 236, 190], 0.3);
        const o = { bg, bg2, bg3, acc, ink, ink2, lit, axis: _mix(acc, bg, 0.38), node: _mix(acc, ink, 0.22), 'acc-ink': bg, bad: up([224, 122, 104], 5), good: up([122, 190, 148], 5), odd: up([196, 156, 224], 5) };
        const v = {}; Object.keys(o).forEach(k => { v['--vt-' + k] = '#' + o[k].map(x => x.toString(16).padStart(2, '0')).join(''); });
        v['--vt-rgb'] = acc.join(', '); v['--vt-grid'] = _mix(acc, bg, 0.5).join(', '); ['bg', 'bg2', 'bg3', 'lit', 'bad'].forEach(k => { v['--vt-' + k + '-rgb'] = o[k].join(', '); });
        return v;
    }
    const _VT = Object.keys(_toneVars({ base: [13, 10, 7], acc: [226, 168, 92] }));
    function _paintTone(t) {
        const ds = [document]; try { if (win.document !== document) ds.push(win.document); } catch (e) {}
        const v = t ? _toneVars(t) : null;
        ds.forEach(d => {
            const el = d.documentElement; _VT.forEach(k => { if (v) el.style.setProperty(k, v[k]); else el.style.removeProperty(k); });
            if (v) el.setAttribute('data-vtone', ''); else el.removeAttribute('data-vtone');
        });
    }
    const _toneOfSkin = k => { const t = TONES[k] || TONES.base; return { base: _hx(t.base), acc: _hx(t.acc), ink: _hx(t.ink) }; };
    // 模型做的：底＝最多顆按鈕用的底色；重點＝字、圖示、框線、「繼續」的底裡面最鮮的那個
    function _toneOfPanel(root) {
        const rgba = s => { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return null; const a = m[1].split(',').map(parseFloat); return a.length > 3 && a[3] < 0.3 ? null : a.slice(0, 3).map(Math.round); };
        const bgOf = el => { const c = getComputedStyle(el); return rgba(c.backgroundColor) || rgba(c.backgroundImage); };
        const bases = {}, accs = []; let ink = null;
        root.querySelectorAll('.vnep-ui [data-act]').forEach(el => {
            const c = getComputedStyle(el), b = bgOf(el), ic = el.querySelector('i');
            if (b && el.dataset.act !== 'go') { const k = b.join(); bases[k] = (bases[k] || 0) + 1; }
            if (b && el.dataset.act === 'go') accs.push(b);
            accs.push(rgba(c.color), c.borderTopWidth !== '0px' ? rgba(c.borderTopColor) : null, ic ? rgba(getComputedStyle(ic).color) : null);
            if (!ink && el.dataset.act !== 'go') ink = rgba(c.color);
        });
        const base = Object.keys(bases).sort((a, b) => bases[b] - bases[a])[0];
        const vivid = accs.filter(Boolean).map(c => { const h = _hsl(c); return { c, v: h[1] * (1 - Math.abs(h[2] - 0.55) * 1.4) }; }).sort((a, b) => b.v - a.v)[0];
        if (!vivid || vivid.v < 0.12) return _toneOfSkin('base');      // 整張都是灰的：沒有重點色可以跟，用內建那組
        return { base: base ? base.split(',').map(Number) : vivid.c, acc: vivid.c, ink: ink && _hsl(ink)[2] > 0.6 ? ink : null };
    }
    function _toneFor(w, root) {
        if (!(w.panel && w.panel.html)) return _toneOfSkin(_skinOf(w));
        if (root) { try { _toneMemo[w.id] = _toneOfPanel(root); } catch (e) { console.warn('[VN末尾面板] 主題色沒量到：' + e.message); } }
        return _toneMemo[w.id] || _toneOfSkin(_skinOf(w));
    }
    // 換章時叫（vn_core）：劇情播到一半開的設置、日誌也是這個世界的顏色；離開世界就收掉
    async function syncTone() {
        const WG = _wg(); let w = null;
        try { const C = win.VN_Core || window.VN_Core; if (!(C && C.sidePlay && C.sidePlay()) && WG && WG.getWorldPanel) w = await WG.getWorldPanel(); } catch (e) { w = null; }
        _paintTone(w ? _toneFor(w) : null);
    }

    async function render(acts) {
        const root = _el();
        if (!root) return null;
        clear();
        const my = _gen;     // clear() 剛換過號：等面板資料這段期間又被 clear／render 一次，這一趟就作廢
        const WG = _wg();
        if (!WG || typeof WG.getWorldPanel !== 'function') return null;    // 舊版世界門＝優雅跳過
        let w = null;
        try { w = await WG.getWorldPanel(); } catch (e) { w = null; }
        if (_stale(root, my)) return null;                                 // 不擋的話兩趟都往同一個面板塞，內容疊兩層
        if (!w) { _paintTone(null); return null; }                         // 不在視差世界裡＝走奧瑞亞的章末簡報卡（黑金原色）
        const panel = (w.panel && w.panel.html) ? w.panel : _builtinPanel(w);   // 這個世界沒做過結束畫面＝用內建那份

        // 🚨面板是在「上一次演完」之後才可能被換掉的東西：每次都重建，不要沿用上一個世界的節點。
        const style = document.createElement('style');
        style.textContent = _scopeCss(panel.css);
        const ui = document.createElement('div');
        ui.className = 'vnep-ui';
        // 面板是模型生的 HTML：過 AUI.safeHtml 再放（樣式、class、data-act 照留，按鈕的行為本來就由下面 _bindActs 綁，不靠面板自己的程式）
        const _A = win.AUI || window.AUI;
        ui.innerHTML = (_A && typeof _A.safeHtml === 'function') ? _A.safeHtml(panel.html) : _esc(panel.html);
        if (panel.builtin) { ui.classList.add('vnep-builtin'); ui.dataset.skin = panel.skin; }
        root.appendChild(style);
        root.appendChild(ui);
        _applyBg(root, w);
        _lockSysLabels(root);
        // 成就頁的資料就在手上，不必繞回 vn_core 再拿一次；沒有清單（也沒有岔路圖）就不接，那顆維持暗的
        const acts2 = (_hasAchv(w) || _hasPlan(w))
            ? Object.assign({}, acts, { achv: () => _openAchv(root, w) }) : acts;
        root.classList.add('active');
        // 面板沒做「線索」「繼續」：照它自己的一顆抄（要先掛 active 才量得到位置；抄完才綁，抄出來的那幾顆也綁得到）
        _addExtras(root, acts2);
        const found = _bindActs(root, acts2);
        _toggleNative(found);
        _paintTone(_toneFor(w, root));   // 小窗跟著這張結束畫面的顏色走（模型做的要掛上 active 才量得到）
        _guardContrast(root);   // 要在掛上 active、文字也寫定之後才量，量的是最終畫面
        _guardOverflow(root);
        try { _placedSig = _layoutSig(root); } catch (e) { _placedSig = ''; }   // 擺好時的樣子記下來：之後大小沒變就不重擺（要在進場開始滑之前量）
        // 進場排在位置拉正之後：從最近的邊滑進來，要先知道它最後停在哪
        if (_motionOk()) { try { _enter(root); } catch (e) { console.warn('[VN末尾面板] 進場沒演成：' + e.message); } }
        else _holdStill(root);
        _watchResize(root);     // 聊天欄被拉寬拉窄時要重算，不然又跑出去
        _refreshBadge();        // 線索那顆：還沒看過的新線掛紅色數字
        const miss = Object.keys(acts2 || {}).filter(a => found.indexOf(a) < 0);
        console.log('[VN末尾面板] 已套用「' + (w.name || '未命名世界') + '」的活動面板' +
            (miss.length ? '；模型漏做了 ' + miss.join('、') + '，那幾顆維持原本的按鈕' : ''));
        return { found: found, missing: miss };
    }

    function clear() {
        const root = _el();
        _gen++;              // 換號：上一輪還在飛的底圖／插圖非同步結果全部作廢
        _unwatch();
        _placedSig = '';
        _badgeN = 0;
        _toggleNative([]);   // 原生系統鍵先還原，不然面板拆了按鈕也跟著不見
        // 面板按鈕開的小窗（vn_end_brief 那一欄借來當小窗）一起收：面板拆了小窗留著＝線索頁、CTX 浮窗沒還回去
        try { const EB = win.VN_EndBrief || window.VN_EndBrief; if (EB && EB.isFloat && EB.isFloat()) EB.closeSide(true); } catch (e) {}
        if (!root) return;
        root.classList.remove('active', 'has-bg', 'vnep-still', 'vnep-sheet-open');
        _enterUntil = 0;
        root.style.removeProperty('--vnep-bg');
        root.innerHTML = '';
    }

    // _b：岔路圖的排法和畫法借給片尾導覽（vn_end_show.js），兩邊畫出來是同一張圖
    win.VN_EndPanel = window.VN_EndPanel = { render, clear, showEnding, syncTone,
        _b: { treeLayout: _treeLayout, treeHtml: _treeHtml, TR: _TR, motionOk: _motionOk } };
    console.log('[VN末尾面板] 模組就緒');
})();
