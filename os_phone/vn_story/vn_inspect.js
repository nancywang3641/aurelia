// ----------------------------------------------------------------
// [檔案] vn_inspect.js
// 路徑：os_phone/vn_story/vn_inspect.js
// 職責：VN 視覺小說播放器 - 獨立模式（PWA）的資料中心 (VN_StandaloneArchive)
//       ＝酒館版「資訊中心」(core/html_extractor.js) 的 PWA 對應：
//       卡片自帶的美化面板（一個面板一個分頁）＋ AVS 狀態檢視、回朔上一章、選項選擇器、變數歷史 diff
// 自 vn_core.js V8.6 拆分出獨立模組
// 依賴：(運行期) VN_Core, OS_DB, OS_CARD_REGEX, OS_API, _AVS_ENGINE
// 暴露：window.VN_StandaloneArchive
// ----------------------------------------------------------------
(function () {
    'use strict';
    console.log('[PhoneOS] 載入 VN 存檔查閱模組 (vn_inspect.js)...');
    const win = window.parent || window;

    // 兩版資料中心共用。相紙連原圖一起移到遮罩，原欄只留等大的空位，避免重載或推動另一張。
    function focusChapterPic(overlay, card) {
        const img = card.querySelector('img');
        if (!img.naturalWidth) return;
        const doc = overlay.ownerDocument;
        const root = overlay.querySelector('#ue-root-wrapper');
        const slot = card.cloneNode(false);
        slot.append(img.parentElement.cloneNode(false), card.querySelector('figcaption').cloneNode(true));
        slot.style.visibility = 'hidden';
        card.replaceWith(slot);
        root.inert = true;
        const layer = doc.createElement('div');
        layer.className = 'ue-pics-focus';
        layer.style.setProperty('--ratio', img.naturalWidth / img.naturalHeight);
        layer.append(card);
        overlay.append(layer);

        // 用中心對齊斜放的原位。縮放維持等比，另外調整相紙高度，讓縮圖裁掉的部分逐漸露出。
        const timing = { duration: 520, easing: 'cubic-bezier(.2,.8,.3,1)' };
        const fly = back => {
            const a = slot.getBoundingClientRect(), b = card.getBoundingClientRect();
            const dx = a.left + a.width / 2 - b.left - b.width / 2;
            const dy = a.top + a.height / 2 - b.top - b.height / 2;
            const style = getComputedStyle(card);
            const s = slot.offsetWidth / parseFloat(style.width);
            const caption = getComputedStyle(slot.lastElementChild);
            // 寬度依題字大小算出，飛行時鎖住量好的值，避免跟著字級二次縮放。
            const small = {
                transform: `translate(${dx}px,${dy}px) ${getComputedStyle(slot).transform} scale(${s})`,
                width: style.width, height: slot.offsetHeight / s + 'px', fontSize: parseFloat(caption.fontSize) / s + 'px'
            };
            const big = { transform: 'none', width: style.width, height: style.height, fontSize: style.fontSize };
            return card.animate(back ? [big, small] : [small, big], timing);
        };
        const fx = localStorage.getItem('aurelia_reveal_fx') !== '0';
        const shade = fx && layer.animate([{ backgroundColor: 'transparent' }, {}], timing);
        const opening = fx && fly(false);
        const restore = () => {
            slot.replaceWith(card);
            root.inert = false;
            layer.remove();
        };
        layer.addEventListener('click', () => {
            if (!fx) return restore();
            shade.reverse();
            if (opening.playState === 'running') {
                opening.onfinish = restore;
                opening.reverse();
            } else {
                fly(true).onfinish = restore;
            }
        }, { once: true });
    }

    const focusedPic = () => document.querySelector('#aurelia-extractor-phone-overlay.show > .ue-pics-focus');
    window.AUI?.escLayer?.(focusedPic, () => focusedPic()?.click());

    const VN_StandaloneArchive = {
        _pendingChoices: null,  // [Choice|] 帶入的選項陣列
        _choiceCallback: null,  // 選項選定後的回調
        // opt.tab：'card'＝開到角色卡作者做的第一頁、'avs'＝狀態（線索不在這裡，在章末那一欄 VN_EndBrief.openSide('threads')）
        show(opt) {
            this._wantTab = (opt && opt.tab) || null;
            const parentEl = document.getElementById('page-game') || document.body;
            let overlay = document.getElementById('aurelia-extractor-phone-overlay');
            if (!overlay) {
                overlay = document.createElement('div');
                overlay.id = 'aurelia-extractor-phone-overlay';
                parentEl.appendChild(overlay);
            }
            const gameBg = document.getElementById('game-bg');
            if (gameBg) overlay.style.backgroundImage = gameBg.style.backgroundImage;

            overlay.innerHTML = `
                <div id="ue-root-wrapper">
                    <div id="ue-toolbar">
                        <div style="display:flex;align-items:center;gap:5px;">
                            <button class="ue-icon-btn" id="ue-btn-close" style="font-size:28px;line-height:1;margin-left:-8px;">‹</button>
                            <div class="ue-title">Aurealis Core</div>
                        </div>
                        <div class="ue-controls">
                            <button class="ue-icon-btn" id="ue-btn-refresh" title="重新讀取">↻</button>
                        </div>
                    </div>
                    <div id="ue-tab-bar"></div>
                    <div id="ue-content-area"></div>
                </div>`;

            overlay.querySelector('#ue-btn-close').onclick = () => this.hide();
            overlay.querySelector('#ue-btn-refresh').onclick = () => this._renderContent(overlay);
            this._pxbDress(overlay);
            this.placeChapterPics(overlay);
            void overlay.offsetWidth;
            overlay.classList.add('show');
            this._renderContent(overlay);
        },

        // 視差底黑金皮（12-12）：標題換軸標題、窗底一條狀態列、網格跟著窗大小重鋪；換分頁時狀態列中間寫那一頁的名字
        //   （分頁可以把數字記在自己的 dataset.pxbMid）。酒館版 core/html_extractor.js 有同樣兩支
        _pxbDress(overlay) {
            const P = (window.parent || window).PxBase || window.PxBase;
            if (!P || !overlay) return;
            overlay.classList.add('pxb-win', 'pxb-noir');
            const w = overlay.querySelector('#ue-root-wrapper');
            const t = overlay.querySelector('.ue-title');
            if (t) t.innerHTML = P.title('資料中心', 'Aurealis Core');
            if (w && !w.querySelector(':scope > .ue-foot')) w.insertAdjacentHTML('beforeend', '<div class="pxb-foot ue-foot" aria-hidden="true"><span class="plus">+</span><b>AUREALIS CORE</b><span class="on">ONLINE</span><span class="ue-foot-mid"></span><span class="plus">+</span></div>');
            if (w && P.keepNet) P.keepNet(w);
        },
        // 這一章的劇情插畫：兩張照片（VN_Core.chapterPics：這章劇本裡、相簿有圖的第一張和最後一張）。沒有就整塊不放、不留空框；
        //   圖載不到那張自己拿掉。網頁版與酒館的 html_extractor.js 共用這個入口。
        async placeChapterPics(overlay) {
            const w = overlay && overlay.querySelector('#ue-root-wrapper');
            if (!w) return;
            const old = w.querySelector(':scope > .ue-pics');
            if (old) old.remove();
            w.classList.remove('ue-has-pics');
            const V = (window.parent || window).VN_Core || window.VN_Core;
            let pics = [];
            try { pics = (V && V.chapterPics) ? await V.chapterPics() : []; } catch (e) {}
            if (!pics.length || !w.isConnected || w.querySelector(':scope > .ue-pics')) return;
            const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
            const cap = pics.length > 1 ? ['開頭', '最後'] : ['這一章'];
            const box = overlay.ownerDocument.createElement('div');
            box.className = 'ue-pics';
            box.innerHTML = '<div class="ue-pics-h"><b>本章插畫</b><i>SCENES</i></div><div class="ue-pics-ps">'
                + pics.map((p, i) => '<figure class="ue-pics-p"><div class="ue-pics-img"><img alt="" draggable="false" src="' + esc(p.url) + '"></div><figcaption>' + cap[i] + '</figcaption></figure>').join('')
                + '</div>';
            box.addEventListener('click', e => {
                const card = e.target.closest('.ue-pics-p');
                if (card) focusChapterPic(overlay, card);
            });
            box.querySelectorAll('img').forEach(im => im.addEventListener('error', () => {
                const f = im.closest('.ue-pics-p');
                if (f) f.remove();
                if (!box.querySelector('.ue-pics-p')) { box.remove(); w.classList.remove('ue-has-pics'); }
            }, { once: true }));
            const tabBar = w.querySelector('#ue-tab-bar');
            if (tabBar) tabBar.after(box); else w.prepend(box);
            w.classList.add('ue-has-pics');
        },
        _pxbMid(overlay, name, pane) {
            const m = overlay && overlay.querySelector('.ue-foot-mid');
            if (m) m.textContent = String(name || '').trim() + (pane && pane.dataset.pxbMid ? ' · ' + pane.dataset.pxbMid : '');
        },

        hide() {
            if (this._avsListener) {
                win.removeEventListener('AVS_VARS_UPDATED', this._avsListener);
                this._avsListener = null;
            }
            this._rerollHandler = null;
            const overlay = document.getElementById('aurelia-extractor-phone-overlay');
            if (overlay) {
                // 🔇 卡片自帶 BGM 的面板：關窗動畫還有 0.36 秒，等 remove 才停會繼續響。
                //    只 pause 擋不住晚一步的 play() → 直接把 iframe 拆掉（同藏書開場白的離場處理）
                try {
                    const CR = win.OS_CARD_REGEX || window.OS_CARD_REGEX;
                    if (CR && CR.stopMedia) CR.stopMedia(overlay, true);
                } catch (e) {}
                overlay.querySelectorAll('.ue-tab-pane[data-card="1"]').forEach(p => { p.innerHTML = ''; });
                overlay.classList.remove('show');
                setTimeout(() => overlay.remove(), 360);
            }
        },

        async _renderContent(overlay) {
            const tabBar = overlay.querySelector('#ue-tab-bar');
            const contentArea = overlay.querySelector('#ue-content-area');
            tabBar.innerHTML = '';
            contentArea.innerHTML = '';
            // 非卡片頁也要拆卡片：自帶音樂的面板被切走＝看不見，但還在響
            const _dropCards = () => this._teardownCards(contentArea, null);
            // 若有待處理選擇，優先顯示選擇頁（空陣列＝章末簡報卡按了「繼續」但這章沒寫選項：照樣開，只有輸入框）
            const hasChoices = Array.isArray(this._pendingChoices);
            if (hasChoices) {
                this._addTab(tabBar, contentArea, 'choices', '做出選擇', this._choicesHtml(), true, _dropCards);
            }
            // 狀態排在選擇後面的第一頁、沒有選擇時預設開它（跟酒館資料中心的「狀態面板」一樣）
            this._addTab(tabBar, contentArea, 'avs',      '狀態',      await this._avsHtml(),       !hasChoices, _dropCards);
            this._avsHeads(contentArea.querySelector('#tab-pane-avs'));
            // 🎴 卡片自帶的美化面板：一個面板一個分頁、名字取卡片的 <title>（跟酒館資訊中心同一條規則）
            const cards = await this._cardPanels();
            cards.forEach((c, i) => {
                this._addTab(tabBar, contentArea, 'card' + i, c.title, '', false,
                    (pane) => this._mountCard(contentArea, pane, c.html));
            });
            // 📜 章末簡報卡指名要的那頁（11-09）：'card'＝角色卡作者做的第一頁、'avs'＝狀態
            if (this._wantTab === 'card' || this._wantTab === 'avs') {
                const b = tabBar.querySelector(this._wantTab === 'card' ? '[data-tab^="card"]' : '[data-tab="avs"]');
                if (b) b.click();
            }
            this._wantTab = null;
            // 💰 錢包分頁已移除：OS_ECONOMY 早就退役到 _archive/dead-code、任何載入清單都不再載它，
            //    這頁在畫面上永遠只有一行「OS_ECONOMY 未載入」。經濟現在是 OS_PT（視差城市 PT）那一套。

            // AVS_VARS_UPDATED 事件 → 自動刷新狀態 tab
            const _avsRefresh = async () => {
                const pane = overlay.querySelector('#tab-pane-avs');
                if (pane) { pane.innerHTML = await this._avsHtml(); this._avsHeads(pane); }
            };
            win.removeEventListener('AVS_VARS_UPDATED', this._avsListener);
            this._avsListener = _avsRefresh;
            win.addEventListener('AVS_VARS_UPDATED', this._avsListener);

            // 回朔按鈕（事件委派，動態插入後仍可觸發）
            if (this._rerollHandler) overlay.removeEventListener('click', this._rerollHandler);
            this._rerollHandler = async (e) => {
                const _btn = e.target && e.target.closest ? e.target.closest('button') : null;   // 按鈕裡有圖示時 e.target 會是 <i>
                if (_btn && _btn.classList.contains('avs-upd-btn')) {
                    win.OS_AVS?.openUpdates?.(overlay);
                } else if (_btn && _btn.id === 'avs-reroll-btn' && !_btn.disabled) {
                    _btn.disabled = true;
                    _btn.textContent = '回朔中...';
                    await this._avsReroll();
                    const pane = overlay.querySelector('#tab-pane-avs');
                    if (pane) { pane.innerHTML = await this._avsHtml(); this._avsHeads(pane); }
                } else if (_btn && _btn.id === 'avs-copy-extract-btn') {
                    // 匯出全部診斷數據(引擎當前狀態 + 本輪抽取 + 持久化 patches/base) → 貼給工程師查覆蓋根因
                    try {
                        const dump = {
                            engineState: win._AVS_ENGINE?.read?.() || null,
                            lastExtract: win.OS_STATE_RUNTIME?.getLastExtract?.() || null,
                            persisted: (win.OS_STATE_RUNTIME?.getStateDataDump) ? await win.OS_STATE_RUNTIME.getStateDataDump() : null
                        };
                        await navigator.clipboard.writeText(JSON.stringify(dump, null, 2));
                        _btn.textContent = '已複製';
                    } catch (err) {
                        _btn.textContent = '複製失敗（手動選取下方文字）';
                    }
                    setTimeout(() => { _btn.innerHTML = '<i class="fa-solid fa-clipboard"></i> 複製全部診斷數據（貼給工程師看）'; }, 1800);
                }
            };
            overlay.addEventListener('click', this._rerollHandler);
        },

        // onShow：切到這頁時才呼叫（卡片面板靠它「翻到哪張才掛哪張 iframe」，見 _mountCard）
        _addTab(tabBar, contentArea, id, name, html, active, onShow) {
            const btn = document.createElement('div');
            btn.className = 'ue-tab-item' + (active ? ' active' : '');
            btn.dataset.tab = id;
            btn.textContent = name;
            const pane = document.createElement('div');
            pane.className = 'ue-tab-pane' + (active ? ' active' : '');
            pane.id = `tab-pane-${id}`;
            pane.innerHTML = html;
            btn.onclick = () => {
                tabBar.querySelectorAll('.ue-tab-item').forEach(b => b.classList.remove('active'));
                contentArea.querySelectorAll('.ue-tab-pane').forEach(p => p.classList.remove('active'));
                btn.classList.add('active');
                contentArea.querySelector(`#tab-pane-${id}`)?.classList.add('active');
                this._pxbMid(tabBar.closest('#aurelia-extractor-phone-overlay'), name, pane);
                if (onShow) onShow(pane);
            };
            tabBar.appendChild(btn);
            contentArea.appendChild(pane);
            if (active) this._pxbMid(tabBar.closest('#aurelia-extractor-phone-overlay'), name, pane);
            if (active && onShow) onShow(pane);
        },

        // ── 🎴 卡片自帶的美化面板（PWA 版「資訊中心」）────────────────────────
        //   酒館版是去聊天視窗抓 TavernHelper 煮好的 .TH-render 節點；PWA 沒有酒館可問，
        //   來源改成「這一章的原文 + 匯入角色卡時收下的正則庫」，跟藏書開場白那條美化路同一支引擎。
        //   （區塊內容在 loadScript 就被未知區塊過濾器刪掉了，所以一定要讀 _scriptRawText 這份原文）
        async _cardPanels() {
            const CR = win.OS_CARD_REGEX || window.OS_CARD_REGEX;
            if (!CR || typeof CR.cardsIn !== 'function') return [];
            const raw = (window.VN_Core && window.VN_Core._scriptRawText) || '';
            if (!raw) return [];
            const worldId = CR.currentWorldId();
            try { await CR.getPack(worldId); } catch (e) {}   // cardsIn 是同步取用 → 先確定正則庫已從 IDB 讀進記憶體
            try { return CR.cardsIn(raw, worldId) || []; } catch (e) { console.warn('[Archive] 卡片面板解析失敗', e); return []; }
        },
        // 📜 章末簡報卡問：這一章角色卡作者做了哪幾頁（名字給「角色卡畫面」那塊小牌子；原文拿來認哪一頁是選項卡）
        async peekCardPanels() {
            try { return (await this._cardPanels()).map(c => ({ title: String(c.title || '').trim() || '自定義面板', text: String(c.html || '') })); } catch (e) { return []; }
        },
        // 📜 章末簡報卡的「繼續」（11-13）要整份：選項卡搬進那一欄
        async cardPanels() {
            try { return (await this._cardPanels()) || []; } catch (e) { return []; }
        },

        // 只掛「現在在看的那一張」：面板是完整 HTML 文件(iframe)，自帶 BGM 的卡片
        //   光是切分頁把它藏起來並不會停（display:none 不停媒體）→ 其餘的一律整個拆掉。
        //   keepPane 以外的卡片頁一律整個拆掉。切到「狀態／錢包」那些非卡片頁時也要拆（keepPane 傳 null）——
        //   不然自帶音樂的面板會在背景繼續響。
        _teardownCards(contentArea, keepPane) {
            const CR = win.OS_CARD_REGEX || window.OS_CARD_REGEX;
            contentArea.querySelectorAll('.ue-tab-pane[data-card="1"]').forEach(p => {
                if (p === keepPane) return;
                if (!p.querySelector('iframe, audio, video')) return;
                try { if (CR && CR.stopMedia) CR.stopMedia(p, true); } catch (e) {}
                p.innerHTML = '';
            });
        },

        _mountCard(contentArea, pane, html) {
            const CR = win.OS_CARD_REGEX || window.OS_CARD_REGEX;
            pane.dataset.card = '1';
            this._teardownCards(contentArea, pane);
            if (pane.querySelector('iframe, audio, video')) return;   // 已經掛好了就別重畫
            // 卡片正則套出來的片段（卡片作者的版型＋模型寫的字）先消毒；整份文件包成的 iframe 原樣放（同 VN_Core._safeRegexCard）
            const _V = window.VN_Core;
            const _safe = (_V && typeof _V._safeRegexCard === 'function') ? _V._safeRegexCard(html)
                : String(html == null ? '' : html).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            pane.innerHTML = `<div class="native-render-wrapper">${_safe}</div>`;
            try { if (CR && CR.fitCardFrames) CR.fitCardFrames(pane); } catch (e) {}
        },

        _choicesHtml() {
            const options = this._pendingChoices || [];
            const cb = this._choiceCallback;
            const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

            const btns = options.map((opt, i) =>
                `<button id="ue-choice-btn-${i}" style="display:block;width:100%;text-align:left;
                    background:rgba(var(--vt-rgb, 212,175,55),0.06);border:1px solid rgba(var(--vt-rgb, 212,175,55),0.22);
                    color:#c8b87a;padding:11px 15px;margin-bottom:8px;border-radius:4px;
                    font-size:0.87rem;cursor:pointer;line-height:1.5;transition:all 0.2s;"
                    onmouseover="this.style.background='rgba(var(--vt-rgb, 212,175,55),0.13)'"
                    onmouseout="this.style.background='rgba(var(--vt-rgb, 212,175,55),0.06)'"
                >${esc(opt.replace(/「|」/g,''))}</button>`
            ).join('');

            // 選項點擊 → 貼入輸入框；發送按鈕 → 觸發 callback + loading
            setTimeout(() => {
                const inp = document.getElementById('ue-choice-input');
                const sendBtn = document.getElementById('ue-choice-send');

                options.forEach((opt, i) => {
                    const b = document.getElementById(`ue-choice-btn-${i}`);
                    if (!b) return;
                    b.onclick = () => {
                        try { (win.VN_UiSfx || window.VN_UiSfx)?.play('click'); } catch (e) {}   // 挑了一個（還沒送出）
                        if (inp) { inp.value = opt; inp.focus({ preventScroll: true }); }
                        // 高亮選中
                        options.forEach((_, j) => {
                            const bj = document.getElementById(`ue-choice-btn-${j}`);
                            if (bj) { bj.style.borderColor = 'rgba(var(--vt-rgb, 212,175,55),0.22)'; bj.style.background = 'rgba(var(--vt-rgb, 212,175,55),0.06)'; }
                        });
                        b.style.borderColor = 'rgba(var(--vt-rgb, 212,175,55),0.7)';
                        b.style.background  = 'rgba(var(--vt-rgb, 212,175,55),0.16)';
                    };
                });

                // 📌 還沒結算的地圖委託：選項上面一排「結算委託・名字」。點了只是亮起來，送出時接在她那句後面一行
                //    （[結算委託] 名字），送完就清；不碰輸入框。這行是什麼意思寫在每輪帶給 AI 的「進行中的委託」那段裡。
                //    10-09：委託做完 AI 沒寫收款那行 → 選項那裡多一顆提醒鈕，提醒黏在 user 那句後面注入比較醒目。
                const settle = new Set();
                const chipBox = document.getElementById('ue-mission-chips');
                const M = win.AUREALIS_MAP || window.AUREALIS_MAP;
                if (chipBox && M && M.missionsRunning) {
                    Promise.resolve(M.missionsRunning()).then(list => {
                        if (!list || !list.length || !document.body.contains(chipBox)) return;
                        chipBox.innerHTML = list.map((m, i) => `<button type="button" class="ue-mission-chip" data-i="${i}"><i class="fa-solid fa-stamp"></i>結算委託・${esc(m.title)}</button>`).join('');
                        chipBox.classList.add('on');
                        chipBox.querySelectorAll('.ue-mission-chip').forEach(btn => {
                            btn.onclick = () => {
                                const t = list[+btn.dataset.i].title;
                                try { (win.VN_UiSfx || window.VN_UiSfx)?.play('click'); } catch (e) {}
                                if (settle.has(t)) settle.delete(t); else settle.add(t);
                                btn.classList.toggle('picked', settle.has(t));
                            };
                        });
                    }).catch(() => {});
                }

                const doSend = async () => {
                    let val = inp?.value?.trim();
                    // 沒打字直接按送出：地圖收著委託或搭話的話，那段就當這一句送出去（跟酒館空送出一樣）
                    if (!val && M && M.missionHeldText) { try { val = String((await M.missionHeldText()) || '').trim(); } catch (e) {} }
                    if (!val) return;
                    if (settle.size) val += '\n[結算委託] ' + [...settle].join('、');
                    this._pendingChoices = null;
                    try { (win.VN_UiSfx || window.VN_UiSfx)?.play('confirm'); } catch (e) {}   // 送出＝定案

                    // 生成中的進度畫面：卡片面板「送出一句話」也要一模一樣 → 收成 VN_Core 一支
                    const vc = window.VN_Core;
                    if (vc && vc._showSendingLoader) vc._showSendingLoader();

                    this.hide();    // Archive 滑走（0.4s 動畫）
                    cb && cb(val);  // 觸發 AI 生成
                };

                if (sendBtn) sendBtn.onclick = doSend;
                if (inp) inp.onkeydown = e => { if (e.key === 'Enter') doSend(); };
            }, 50);

            return `
                <div style="display:flex;flex-direction:column;justify-content:center;
                            height:100%;padding:20px 12px;box-sizing:border-box;gap:0;">
                    <div>${btns}</div>
                    <div id="ue-mission-chips" class="ue-mission-chips"></div>
                    <div style="display:flex;gap:8px;align-items:center;
                                margin-top:14px;padding-top:12px;
                                border-top:1px solid rgba(var(--vt-rgb, 212,175,55),0.12);">
                        <input id="ue-choice-input" type="text"
                            placeholder="點選項填入，或直接輸入..." maxlength="300"
                            style="flex:1;background:rgba(0,0,0,0.35);
                                   border:1px solid rgba(var(--vt-rgb, 212,175,55),0.3);border-radius:4px;
                                   color:#e0d4a8;padding:10px 12px;font-size:0.84rem;
                                   outline:none;font-family:inherit;">
                        <button id="ue-choice-send"
                            style="background:rgba(var(--vt-rgb, 212,175,55),0.18);
                                   border:1px solid rgba(var(--vt-rgb, 212,175,55),0.5);
                                   color:var(--vt-acc, #d4af37);padding:10px 20px;border-radius:4px;
                                   cursor:pointer;font-size:0.84rem;white-space:nowrap;
                                   transition:background 0.2s;font-family:inherit;"
                            onmouseover="this.style.background='rgba(var(--vt-rgb, 212,175,55),0.32)'"
                            onmouseout="this.style.background='rgba(var(--vt-rgb, 212,175,55),0.18)'">發送 <i class="fa-solid fa-caret-right"></i></button>
                    </div>
                </div>`;
        },

        // 狀態檔案那份（沒煉過面板時）角色卡上的頭像：放進畫面以後才去找
        _avsHeads(pane) {
            const S = win.OS_AVS_STATE;
            if (pane && S && typeof S.fillHeads === 'function') S.fillHeads(pane);
        },

        async _avsHtml() {
            const _txt = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
            const storyId = window.VN_Core?._currentStoryId || '';
            const stateKey = storyId ? `avs_state_${storyId}` : 'avs_current_state';
            let state = {};
            try { state = JSON.parse(localStorage.getItem(stateKey) || '{}'); } catch(e) {}
            const entries = Object.entries(state);

            // 讀取此故事所有章節（按時間升序）
            let storyChs = [];
            try {
                const allChs = await win.OS_DB?.getAllVnChapters?.() || [];
                storyChs = allChs.filter(c => c.storyId === storyId).sort((a, b) => (a.createdAt||0) - (b.createdAt||0));
            } catch(e) {}

            const lastChapter = storyChs.length ? storyChs[storyChs.length - 1] : null;
            const hasReroll = lastChapter && lastChapter.avsStateBefore !== undefined;
            const rerollBtn = `<button id="avs-reroll-btn" style="
                width:100%;padding:8px 0;margin-bottom:12px;border-radius:6px;
                background:rgba(var(--vt-rgb, 212,175,55),0.12);border:1px solid rgba(var(--vt-rgb, 212,175,55),0.3);
                color:${hasReroll ? 'var(--vt-acc, #d4af37)' : '#555'};font-size:12px;cursor:${hasReroll ? 'pointer' : 'not-allowed'};
                letter-spacing:1px;
            " ${hasReroll ? '' : 'disabled'}>回朔上一章節${hasReroll ? '' : '（無紀錄）'}</button>`;

            // 當前狀態面板（煉丹爐模板 or 原始變數）
            // 以 IDB 為準（面板本體幾百 KB，localStorage 那份只是鏡像、額度滿的時候會過期甚至寫不進去）；
            // 真的拿不到 OS_DB 才退回讀快取——不是「IDB 回空就退」，那會讓已取消啟用的面板從快取裡復活。
            let activeTpls = null;
            try { if (win.OS_DB?.getAllUITemplates) activeTpls = ((await win.OS_DB.getAllUITemplates()) || []).filter(t => t.isActive); }
            catch (e) { activeTpls = null; }
            if (!activeTpls) { try { activeTpls = JSON.parse(localStorage.getItem('avs_active_ui_templates') || '[]'); } catch (e) { activeTpls = []; } }

            let panelHtml = '';
            if (activeTpls.length > 0) {
                let rendered = '';
                // 面板＝AI 煉的模板＋劇情寫進去的數值（套模板時沒有轉義）→ 每塊 HTML 過 AUI.safeHtml（面板本來就只靠 CSS 互動：radio 分頁、<details>，消毒不影響）；
                //   模板的 CSS 照原樣留（@import 字體也留），只把裡面的 </style 拆開，跳不出 <style>
                const _A = win.AUI || window.AUI;
                const _safeHtml = (h) => (_A && typeof _A.safeHtml === 'function') ? _A.safeHtml(h) : _txt(String(h || '').replace(/<[^>]+>/g, ' '));
                const _safeCss = (c) => String(c || '').replace(/<\/(style)/gi, '<\\/$1');
                let _allPacks = [];
                try { _allPacks = await win.OS_DB?.getAllVarPacks?.() || []; } catch(e) {}
                const _fmt = win.OS_AVS_ADAPTER?.formatVarValue || (v => String(v == null ? '' : v));
                for (const tpl of activeTpls) {
                    const css = tpl.cssContent || '';
                    const _tplPack = _allPacks.find(p => p.id === tpl.packId);
                    const _packVars = _tplPack ? (_tplPack.variables || []) : [];
                    let _avatarMap = {};
                    try { _avatarMap = (await win.OS_AVS?.buildAvatarMap?.(state, _packVars)) || {}; } catch (e) {}
                    // 直接用展廳那支「共用渲染引擎」(os_avs.renderTemplate) → 跟展廳完全一致，不再各寫一份
                    let html = '';
                    try { html = (win.OS_AVS?.renderTemplate?.(tpl.htmlContent || '', state, _packVars, _fmt, _avatarMap)) || ''; }
                    catch (e) { html = ''; }
                    rendered += `<style>${_safeCss(css)}</style>${_safeHtml(html)}`;
                }
                // 🔬 右上角「本輪更新」鈕（os_avs 那份，跟酒館資訊中心同一份長相）；點了在下面的委派裡開小窗
                panelHtml = (win.OS_AVS?.updatesBtnHtml ? win.OS_AVS.updatesBtnHtml() : '') + `<div class="native-render-wrapper">${rendered}</div>`;
            } else if (win.OS_AVS_STATE && typeof win.OS_AVS_STATE.currentHtml === 'function') {
                // 沒煉過面板（例如用固定預設的狀態檔案）：畫狀態檔案「目前狀態」那份，同一支渲染
                panelHtml = '<div class="ue-avs-home">' + win.OS_AVS_STATE.currentHtml(state, { empty: '還沒有任何狀態紀錄。手環的「狀態檔案」打開「即時記錄」後，劇情推進時會自動記在這裡。',
                    hudRight: win.OS_AVS?.updatesBtnHtml ? win.OS_AVS.updatesBtnHtml() : '' }) + '</div>';
            } else if (entries.length === 0) {
                panelHtml = `<div style="padding:24px 0;text-align:center;color:#666;font-size:12px;">
                    目前沒有追蹤中的變數<br>
                    <span style="font-size:11px;color:#444;">AI 輸出 &lt;vars&gt; 後會自動出現<br>可在 變數工坊 AVS 用煉丹爐生成美化面板</span>
                </div>`;
            } else {
                const rows = entries.map(([k, v]) => {
                    const display = typeof v === 'object' ? JSON.stringify(v) : String(v);
                    // 變數名和值都是劇情（模型）寫的 → 轉義再放
                    return `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid rgba(var(--vt-rgb, 212,175,55),0.1);">
                        <span style="color:rgba(200,178,130,0.6);font-size:11px;font-family:monospace;">${_txt(k)}</span>
                        <span style="color:var(--vt-acc, #d4af37);font-size:13px;font-weight:bold;font-family:monospace;">${_txt(display)}</span>
                    </div>`;
                }).join('');
                panelHtml = `<div>
                    <div style="font-size:10px;color:#555;letter-spacing:2px;margin-bottom:12px;">RAW STATE</div>
                    ${rows}
                </div>`;
            }

            // 變數歷史：計算每章 diff
            let historyHtml = '';
            if (storyChs.length > 0) {
                const chDiffs = storyChs.map((ch, i) => {
                    const before = ch.avsStateBefore || {};
                    // after = 下一章的 before，最後一章用當前 state
                    const after = (i < storyChs.length - 1)
                        ? (storyChs[i + 1].avsStateBefore || {})
                        : state;
                    // 收集所有 key
                    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
                    const changes = [];
                    keys.forEach(k => {
                        const bv = before[k];
                        const av = after[k];
                        if (JSON.stringify(bv) !== JSON.stringify(av)) {
                            changes.push({ k, bv, av });
                        }
                    });
                    return { ch, changes };
                }).filter(d => d.changes.length > 0).reverse(); // 最新在上

                if (chDiffs.length > 0) {
                    const diffRows = chDiffs.map(({ ch, changes }) => {
                        const changeLines = changes.map(({ k, bv, av }) => {
                            const bStr = bv === undefined ? '—' : (typeof bv === 'object' ? JSON.stringify(bv) : String(bv));
                            const aStr = av === undefined ? '—' : (typeof av === 'object' ? JSON.stringify(av) : String(av));
                            const numB = parseFloat(bv), numA = parseFloat(av);
                            let delta = '';
                            if (!isNaN(numB) && !isNaN(numA)) {
                                const d = numA - numB;
                                delta = `<span style="color:${d >= 0 ? '#2ecc71' : '#e74c3c'};font-size:10px;margin-left:4px;">${d >= 0 ? '+' : ''}${d}</span>`;
                            }
                            return `<div style="display:flex;gap:6px;align-items:center;padding:3px 0;">
                                <span style="color:#888;font-size:10px;font-family:monospace;min-width:60px;">${_txt(k)}</span>
                                <span style="color:#666;font-size:10px;font-family:monospace;">${_txt(bStr)}</span>
                                <span style="color:#555;font-size:10px;">→</span>
                                <span style="color:var(--vt-acc, #d4af37);font-size:10px;font-family:monospace;">${_txt(aStr)}</span>
                                ${delta}
                            </div>`;
                        }).join('');
                        const chTitle = _txt(ch.title || '未命名章節');   // 章節名是模型寫的
                        return `<div style="padding:10px 0;border-bottom:1px solid rgba(var(--vt-rgb, 212,175,55),0.08);">
                            <div style="font-size:11px;color:#888;margin-bottom:6px;"><i class="fa-solid fa-book-open"></i> ${chTitle}</div>
                            ${changeLines}
                        </div>`;
                    }).join('');

                    historyHtml = `<details style="margin-top:16px;">
                        <summary style="cursor:pointer;font-size:11px;color:#888;letter-spacing:2px;list-style:none;display:flex;align-items:center;gap:6px;padding:8px 0;border-top:1px solid rgba(var(--vt-rgb, 212,175,55),0.15);">
                            <span>▼</span><span>變數歷史 (${chDiffs.length} 章有變化)</span>
                        </summary>
                        <div style="padding-top:4px;">${diffRows}</div>
                    </details>`;
                }
            }

            // 🔬 診斷區（永遠顯示）：當前完整狀態 + 本輪副模型抽取；複製鈕匯出全部給工程師查覆蓋根因
            let lastExtractHtml = '';
            try {
                const _esc = (s) => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
                const engState = win._AVS_ENGINE?.read?.() || {};
                const le = win.OS_STATE_RUNTIME?.getLastExtract?.() || null;
                const updStr = (le && le.updates) ? JSON.stringify(le.updates, null, 2)
                    : (le ? '（這輪副模型沒回狀態更新）' : '（本輪尚無副模型抽取資料——若你是用 <vars> 主模型寫狀態，這格會空；或重載後先生成一輪再看）');
                const rawStr = (le && le.raw) ? le.raw : '（無——代表這次狀態不是副模型抽取寫的）';
                const memN = (le && le.memories) ? `・記憶 ${le.memories.length} 條` : '';
                lastExtractHtml = `<details style="margin-top:16px;">
                    <summary style="cursor:pointer;font-size:11px;color:#888;letter-spacing:2px;list-style:none;display:flex;align-items:center;gap:6px;padding:8px 0;border-top:1px solid rgba(var(--vt-rgb, 212,175,55),0.15);">
                        <span>▼</span><span><i class="fa-solid fa-microscope"></i> 診斷：當前狀態 + 本次更新${le ? `（msg#${le.msgId ?? '—'}${memN}）` : ''}</span>
                    </summary>
                    <div style="padding-top:6px;">
                        <button id="avs-copy-extract-btn" style="width:100%;padding:7px 0;margin-bottom:8px;border-radius:6px;background:rgba(var(--vt-rgb, 212,175,55),0.12);border:1px solid rgba(var(--vt-rgb, 212,175,55),0.3);color:var(--vt-acc, #d4af37);font-size:12px;cursor:pointer;"><i class="fa-solid fa-clipboard"></i> 複製全部診斷數據（貼給工程師看）</button>
                        <div style="font-size:10px;color:#666;margin:6px 0 2px;">① 當前完整狀態（引擎裡實際有的——看舊角色在不在）：</div>
                        <pre style="white-space:pre-wrap;word-break:break-all;background:rgba(0,0,0,0.3);border-radius:6px;padding:8px;font-size:10px;color:#cbb;max-height:220px;overflow:auto;margin:0;">${_esc(JSON.stringify(engState, null, 2))}</pre>
                        <div style="font-size:10px;color:#666;margin:8px 0 2px;">② 本輪副模型 updates：</div>
                        <pre style="white-space:pre-wrap;word-break:break-all;background:rgba(0,0,0,0.3);border-radius:6px;padding:8px;font-size:10px;color:#cbb;max-height:160px;overflow:auto;margin:0;">${_esc(updStr)}</pre>
                        <div style="font-size:10px;color:#666;margin:8px 0 2px;">③ 副模型原始輸出（看格式/結合記憶有沒有亂）：</div>
                        <pre style="white-space:pre-wrap;word-break:break-all;background:rgba(0,0,0,0.3);border-radius:6px;padding:8px;font-size:10px;color:#9a9;max-height:200px;overflow:auto;margin:0;">${_esc(rawStr)}</pre>
                    </div>
                </details>`;
            } catch(e) {}

            return `<div id="avs-tab-root" data-story="${_txt(storyId)}" data-last-ch="${_txt(lastChapter?.id || '')}">
                ${rerollBtn}
                ${panelHtml}
                ${lastExtractHtml}
                ${historyHtml}
            </div>`;
        },

        async _avsReroll() {
            const storyId = window.VN_Core?._currentStoryId || '';
            if (!storyId) return;
            try {
                const allChs = await win.OS_DB?.getAllVnChapters?.() || [];
                const storyChs = allChs.filter(c => c.storyId === storyId).sort((a, b) => (b.createdAt||0) - (a.createdAt||0));
                if (!storyChs.length) return;
                const lastCh = storyChs[0];
                if (!lastCh.avsStateBefore) return;

                // 刪章的連動（數值退回這章開始前、記憶按章清、人物檔案以還活著的正文對帳）
                //   統一走 VN_READER.deleteChapter —— 閱讀器的刪章與這裡的回朔是同一件事，
                //   分兩份寫的話補了一邊漏一邊（人物檔案不對帳＝被刪掉的角色下一輪原樣復活）。
                const r = await win.VN_READER?.deleteChapter?.(lastCh.id);
                if (!r || !r.ok) { console.warn('[AVS] 回朔失敗:', r && r.why); return; }

                console.log('[AVS] ↩ 回朔成功，刪除章節:', lastCh.title || lastCh.id);
            } catch(e) {
                console.error('[AVS] 回朔失敗:', e);
            }
        },

    };
    window.VN_StandaloneArchive = VN_StandaloneArchive;
})();
