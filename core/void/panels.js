/**
 * core/void/panels.js — 成就面板 + 404 商店面板
 * 從 void_terminal.js 抽出。零橋接：只摸 DOM + window.OS_*。
 *
 * V1.4 (2026-05-16): 雙皮膚 + 情緒分流（資料共享，按大廳模式各看各的）
 *   - 預設模式 (瀅瀅票根)：顯示瀅瀅 emotion + 中性
 *   - .mode-404 (柴郡卡帶)：顯示柴郡 emotion + 中性
 *   - 中性 emotion 兩邊都看得到（避免成就懸空）
 *   - 無 emotion 的舊資料：兩邊都顯示
 *   - 商店之後另開分支
 */
(function (VoidPanels) {
    'use strict';

    // ────────────────────────────────────────────────
    // emotion → 角色分流表（情緒分配規則，與《規範》表情清單對齊）
    // 'cheshire' / 'yingying' / 'both'
    // ────────────────────────────────────────────────
    const EMOTION_TO_CHAR = {
        // 柴郡：異常觀察 → 黑市
        Smirk: 'cheshire', Annoyed: 'cheshire', Angry: 'cheshire', Teasing: 'cheshire',
        JumpScare: 'cheshire', Sex: 'cheshire', Dissatisfied: 'cheshire',
        // 瀅瀅：故事素材 → 菜單
        Happy: 'yingying', Excited: 'yingying', Sad: 'yingying', Embarrassed: 'yingying',
        Awkward: 'yingying', Sleepy: 'yingying', Amazed: 'yingying', Pout: 'yingying',
        // 中性：兩邊都收
        Neutral: 'both', Think: 'both', Surprised: 'both', Craving: 'both',
        Laughing: 'both', Tired: 'both', Confused: 'both', Distressed: 'both',
        Unhappy: 'both', Sighing: 'both'
    };

    /** 分類：異常(柴郡)/故事(瀅瀅)/日常(中性+舊資料)——收藏冊 tab 跟兌換分流都用這個 */
    function catOf(a) {
        const o = EMOTION_TO_CHAR[a.emotion];
        if (o === 'cheshire') return 'anomaly';
        if (o === 'yingying') return 'story';
        return 'daily';
    }

    // ===== 成就面板 =====
    function openAchievementPanel() {
        const overlay = document.getElementById('achievement-panel-overlay');
        if (!overlay) return;
        overlay.style.display = 'flex';
        // 外框＝共用的視差底（css/aurelia_pxbase.css 的 .pxb-win.pxb-lobby）：底下墊一層很淡的點線網格，每次打開換一組串接
        //   （12-09 以前是 core/void/frames.js 畫的花框，舊的那層還在就拿掉）
        try {
            overlay.querySelectorAll(':scope > .aurelia-vframe').forEach(x => x.remove());
            const PX = window.PxBase || (window.parent || window).PxBase;
            if (PX) PX.mountNet(overlay);
        } catch (e) { console.warn('[Panels] 成就窗網格沒畫上', e); }
        renderAchievementList();
        // 開窗：共用的串串開法（PxBase.winFx，播完自己收）
        try { const PX = window.PxBase || (window.parent || window).PxBase; if (PX && PX.winFx) PX.winFx(overlay, 'in'); } catch (e) {}
    }

    function closeAchievementPanel() {
        const overlay = document.getElementById('achievement-panel-overlay');
        if (!overlay || overlay.style.display === 'none') return;
        // 關窗倒著播完才藏；播到一半又被打開（winFx 回 false）就不藏
        const PX = window.PxBase || (window.parent || window).PxBase;
        if (PX && PX.winFx) PX.winFx(overlay, 'out').then(ok => { if (ok) overlay.style.display = 'none'; });
        else overlay.style.display = 'none';
    }

    function _escapeHtml(s) {
        return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    // ── 成就收藏冊（單本共用：tab 分類取代舊「雙皮膚各看各的」；兌換按票券類型分流）──
    let _achTab = 'all';

    function _achMsg(text, ok) {
        const el = document.getElementById('achv2-msg');
        if (!el) return;
        el.textContent = text || '';
        el.classList.toggle('ok', !!ok);
        clearTimeout(el._t);
        if (text) el._t = setTimeout(() => { el.textContent = ''; }, 6000);
    }

    function _achDate(ts) {
        const d = new Date(ts || 0);
        return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
    }

    // 兩個入口共用篩選、排序、票券與領取流程，分類只由 catOf 決定。
    function achievementRows(all, tab) {
        return all.filter(a => tab === 'all' || catOf(a) === tab)
            .sort((x, y) => (x.redeemed - y.redeemed) || ((y.timestamp || 0) - (x.timestamp || 0)));
    }

    // 只移除聊天時間戳，保留卡名裡的連字號。
    function sourceName(a) {
        const id = String(a.chatId || '').trim();
        if (id === 'lobby_default') return '大廳';
        return id.replace(/\s+-\s+\d{4}-\d{1,2}-\d{1,2}@.*$/, '').trim() || '未記錄';
    }

    // 異常高額票保留黑卡。已兌換票沿用收藏冊的高額星標門檻。
    function achievementSkin(a) {
        if (window.OS_ACHIEVEMENT.isLocked(a)) return 'locked';
        if (catOf(a) === 'anomaly') return 'cheshire-404';
        if (a.rare === true || a.rarity === 'rare' || highValue(a)) return 'rare';
        return 'standard';
    }
    function highValue(a) { return a.redeemed && (a.shards || 0) >= 100; }

    function achievementFoot(a, message = _achMsg) {
        const anomaly = catOf(a) === 'anomaly';
        const foot = document.createElement('div');
        foot.className = 'achv2-tk-foot';
        const status = document.createElement('span');
        status.className = 'achv2-tk-status';
        if (window.OS_ACHIEVEMENT.isLocked(a)) {
            status.textContent = '未解鎖';
        } else if (a.redeemed) {
            status.innerHTML = a.currency === 'pt'
                ? '<i class="fa-solid fa-coins"></i> ' + (a.shards || 0) + ' PT'
                : '<i class="fa-solid fa-gem"></i> ' + (a.shards || 0);
        } else {
            status.innerHTML = '<i class="fa-regular fa-hourglass-half"></i> 待兌換';
        }
        const date = document.createElement('span');
        date.className = 'achv2-tk-date';
        date.textContent = _achDate(a.timestamp);
        foot.append(status, date);
        if (window.OS_ACHIEVEMENT.isPending(a)) {
            const claim = document.createElement('button');
            claim.type = 'button';
            claim.className = 'achv2-tk-claim';
            claim.textContent = '領取';
            claim.addEventListener('click', async () => {
                if (claim.disabled) return;
                claim.disabled = true;
                claim.textContent = '估值中…';
                let r = { ok: false, msg: '兌換窗口沒開' };
                try {
                    r = anomaly
                        ? await window.OS_404_STORE.evaluateAchievements([a])
                        : await window.OS_PT.evaluateAchievementsPT([a]);
                } catch (e) { r = { ok: false, msg: '系統異常' }; }
                if (r.ok) {
                    const gain = anomaly ? (r.totalShards + ' 碎片') : (r.totalPT + ' PT');
                    const say = (r.results && r.results[0] && r.results[0].comment) ? '「' + r.results[0].comment + '」' : '';
                    message((anomaly ? '柴郡收下了，' : '白兔先生蓋章，') + '+' + gain + ' ' + say, true);
                    refreshAchievement();
                } else {
                    message(r.msg || '估值失敗，再試一次', false);
                    claim.disabled = false;
                    claim.textContent = '領取';
                }
            });
            foot.appendChild(claim);
        }
        return foot;
    }

    function achievementIcon(cat) {
        const icon = document.createElement('i');
        icon.className = 'fa-solid ' + (cat === 'anomaly' ? 'fa-cat' : (cat === 'story' ? 'fa-feather' : 'fa-star'));
        icon.setAttribute('aria-hidden', 'true');
        return icon;
    }

    function achievementStar(tag) {
        const star = document.createElement(tag);
        star.className = 'achv2-tk-star';
        return star;
    }

    // 方卡和細節依票面款式共用主圖。鎖卡優先於異常分類，只有黑卡需要畫布。
    function achievementMark(cat, skin, layout) {
        const tag = layout === 'square' ? 'span' : 'div';
        const mark = document.createElement(tag);
        if (layout !== 'ticket' && skin === 'cheshire-404') {
            mark.className = layout === 'square' ? 'lw-square-cube' : 'lw-detail-cube';
            if (layout === 'square') {
                const still = document.createElement('img');
                still.alt = '';
                mark.append(still);
            }
        } else {
            mark.className = 'achv2-tk-badge';
            mark.append(achievementIcon(cat));
            if (layout !== 'ticket') {
                if (skin === 'rare') mark.append(achievementStar(tag));
                if (skin === 'locked') mark.classList.add('is-locked');
            }
        }
        return mark;
    }

    // 票根、分類章與名稱共用；方卡的說明、評語與領取移到手環第二層。
    function renderAchievement(a, layout = 'ticket') {
        const square = layout === 'square';
        const cat = catOf(a), anomaly = cat === 'anomaly';
        const skin = achievementSkin(a), locked = skin === 'locked';
        const pending = window.OS_ACHIEVEMENT.isPending(a);
        const base = square ? 'lw-square' : 'achv2-tk';
        const tk = document.createElement(square ? 'button' : 'div');
        tk.className = base + (a.redeemed ? ' redeemed' : '');
        function part(cls) {
            const el = document.createElement(square ? 'span' : 'div');
            el.className = base + '-' + cls;
            return el;
        }
        const stub = part('stub'), main = part('main'), head = part('head');
        const badge = achievementMark(cat, skin, layout), name = part('name');
        name.textContent = a.name || '未命名成就';
        head.append(badge, name);
        main.append(head);
        tk.append(stub, main);
        if (square) {
            const source = sourceName(a);
            tk.type = 'button';
            tk.dataset.skin = skin;
            tk.classList.toggle('is-new', pending);
            tk.title = name.textContent + ' · ' + source;
            tk.setAttribute('aria-label', tk.title + (locked ? ' · 未解鎖' : pending ? ' · 待兌換' : ' · 已兌換'));
            const length = Array.from(source).length;
            stub.append(achievementIcon(cat), length <= 9 ? source : '');
            if (length > 6) stub.classList.add('long');
            const chars = Array.from(name.textContent), count = chars.length;
            // 短漢字標題按雙字節奏折行，避免從第三字切開詞組。保留原始 textContent 給姿勢計算。
            if ((count === 6 || count === 7) && /^[\p{Script=Han}]+$/u.test(name.textContent)) {
                const cut = count === 6 ? 2 : 4;
                const label = document.createElement('span');
                label.append(chars.slice(0, cut).join(''), document.createElement('br'), chars.slice(cut).join(''));
                name.replaceChildren(label);
            }
            if (count > 10) name.classList.add(count > 14 ? 'long' : 'medium');
            return tk;
        }
        tk.classList.add(anomaly ? 'anomaly' : 'std');
        tk.title = a.name + (a.desc ? ' — ' + a.desc : '');
        stub.textContent = locked ? 'LOCKED' : anomaly ? 'ANOMALY FILE' : (a.redeemed ? 'MEMORY SAVED' : 'UNCLAIMED');
        const desc = document.createElement('div');
        desc.className = 'achv2-tk-desc';
        desc.textContent = a.desc || '';
        // 估值當下的那句點評（白兔／柴郡）：兌換後蓋在票上，滑過看全文
        let note = null;
        if (a.redeemed && a.comment) {
            note = document.createElement('div');
            note.className = 'achv2-tk-note';
            note.title = a.comment;
            const nico = document.createElement('i');
            nico.className = 'fa-solid ' + (anomaly ? 'fa-cat' : 'fa-stamp');
            const ntxt = document.createElement('span');
            ntxt.textContent = a.comment;   // textContent 防注入
            note.append(nico, ntxt);
        }
        const foot = achievementFoot(a);
        // 高額紀念：兌換值 ≥100 貼稀有星星
        if (highValue(a)) tk.appendChild(achievementStar('div'));
        main.append(desc);
        if (note) main.appendChild(note);
        main.appendChild(foot);
        return tk;
    }

    function renderAchievementList() {
        const listEl = document.getElementById('ach-list');
        if (!listEl) return;

        const all = (window.OS_ACHIEVEMENT && window.OS_ACHIEVEMENT.getAll)
            ? window.OS_ACHIEVEMENT.getAll() : [];
        const pendingAll = window.OS_ACHIEVEMENT?.getPending() || [];

        const countEl = document.getElementById('achv2-count');
        const pendEl  = document.getElementById('achv2-pending');
        if (countEl) countEl.textContent = String(all.length);
        if (pendEl)  pendEl.textContent  = String(pendingAll.length);

        // 分類 tab（只綁一次）
        const tabsEl = document.getElementById('achv2-tabs');
        if (tabsEl && !tabsEl._bound) {
            tabsEl._bound = true;
            tabsEl.addEventListener('click', (e) => {
                const b = e.target.closest('.achv2-tab');
                if (!b) return;
                _achTab = b.dataset.cat || 'all';
                tabsEl._slide = true;   // 點的才滑，開窗、重畫直接放好
                renderAchievementList();
            });
        }
        if (tabsEl) {
            tabsEl.querySelectorAll('.achv2-tab').forEach(b => { const on = (b.dataset.cat || 'all') === _achTab; b.classList.toggle('on', on); b.classList.toggle('is-on', on); });
            try { const PX = window.PxBase || (window.parent || window).PxBase; if (PX && PX.tabsPlace) PX.tabsPlace(tabsEl, !!tabsEl._slide); } catch (e) {}
            tabsEl._slide = false;
        }
        const footMid = document.getElementById('achv2-foot-mid');
        if (footMid) footMid.textContent = 'COLLECTED ' + all.length + ' // PENDING ' + pendingAll.length;

        // 清空（只綁一次）
        const clearBtn = document.getElementById('ach-clear-btn');
        if (clearBtn) clearBtn.style.display = all.length > 0 ? '' : 'none';
        if (clearBtn && !clearBtn._bound) {
            clearBtn._bound = true;
            clearBtn.onclick = async () => {
                const n = (window.OS_ACHIEVEMENT?.getAll?.() || []).length;
                if (!await AUI.confirm(`確定要清空全部 ${n} 筆成就？此動作無法復原。`)) return;
                if (window.OS_DB && window.OS_DB.clearAchievements) await window.OS_DB.clearAchievements();
                if (window.OS_ACHIEVEMENT && window.OS_ACHIEVEMENT.load) await window.OS_ACHIEVEMENT.load();
                renderAchievementList();
            };
        }

        // 一鍵全兌：白兔跟柴郡各跑一輪（只綁一次）
        const redeemBtn = document.getElementById('ach-redeem-btn');
        if (redeemBtn) redeemBtn.style.display = pendingAll.length > 0 ? '' : 'none';
        if (redeemBtn && !redeemBtn._bound) {
            redeemBtn._bound = true;
            redeemBtn.onclick = async () => {
                if (redeemBtn.disabled) return;
                redeemBtn.disabled = true;
                const old = redeemBtn.innerHTML;
                redeemBtn.textContent = '估值中…';
                let pt = 0, shards = 0, fail = '';
                try {
                    const r1 = await window.OS_PT?.evaluateAchievementsPT?.();
                    if (r1?.ok) pt = r1.totalPT || 0; else if (r1 && !/沒有/.test(r1.msg || '')) fail = r1.msg || '';
                } catch (e) {}
                try {
                    const r2 = await window.OS_404_STORE?.evaluateAchievements?.();
                    if (r2?.ok) shards = r2.totalShards || 0; else if (r2 && !fail && !/沒有/.test(r2.msg || '')) fail = r2.msg || '';
                } catch (e) {}
                redeemBtn.disabled = false;
                redeemBtn.innerHTML = old;
                if (pt || shards) {
                    const parts = [];
                    if (pt) parts.push('+' + pt + ' PT');
                    if (shards) parts.push('+' + shards + ' 碎片');
                    _achMsg('兌換完成！' + parts.join('、'), true);
                    window.VoidUiSfx?.play('unlock');
                } else {
                    _achMsg(fail || '沒有成功兌換任何成就', false);
                    window.VoidUiSfx?.play('error');
                }
                refreshAchievement();
                renderAchievementList();
            };
        }

        // 入口紅點（全域 pending，不再按皮膚分）
        const dockAch = document.getElementById('lb-dock-ach');
        if (dockAch) dockAch.classList.toggle('has-pending', pendingAll.length > 0);

        // 過濾 + 排序：待兌換優先、新的在前
        const show = achievementRows(all, _achTab);

        listEl.innerHTML = '';
        if (!show.length) {
            const hint = _achTab === 'anomaly'
                ? '異常紀錄為零。把人玩崩了它們就會出現。'
                : '還沒有這一類的收藏。';
            listEl.innerHTML = `<div class="achv2-empty">── 這一頁還是空白 ──<br><span class="achv2-empty-hint">${_escapeHtml(hint)}</span></div>`;
            return;
        }
        show.forEach(a => listEl.appendChild(renderAchievement(a)));
    }

    // ===== 404 商店面板 =====
    function openStorePanel() {
        const overlay = document.getElementById('store-panel-overlay');
        if (!overlay) return;
        overlay.style.display = 'flex';
        _renderStoreContent(overlay);
    }

    function closeStorePanel() {
        const overlay = document.getElementById('store-panel-overlay');
        if (overlay) overlay.style.display = 'none';
    }

    function _renderStoreContent(overlay) {
        // 更新碎片顯示
        const shardsDisplay = overlay.querySelector('#store-shards-display');
        if (shardsDisplay && window.OS_404_STORE) {
            shardsDisplay.innerHTML = `<i class="fa-solid fa-gem"></i> ${window.OS_404_STORE.getShards()} FRAGMENTS`;
        }
        // 渲染商品列表
        const body = overlay.querySelector('#store-panel-body') || overlay;
        if (window.OS_404_STORE && window.OS_404_STORE.renderStorePanel) {
            // renderStorePanel 在 store-header 下方寫入內容
            // 先找到或建立內容容器
            let contentArea = overlay.querySelector('.store-content-area');
            if (!contentArea) {
                contentArea = document.createElement('div');
                contentArea.className = 'store-content-area';
                contentArea.style.cssText = 'display:contents;';
                overlay.appendChild(contentArea);
            }
            window.OS_404_STORE.renderStorePanel(contentArea);
            // 同步碎片顯示（renderStorePanel 可能更新）
            if (shardsDisplay) {
                shardsDisplay.innerHTML = `<i class="fa-solid fa-gem"></i> ${window.OS_404_STORE.getShards()} FRAGMENTS`;
            }
        }
    }

    // refreshAchievement：原 VoidTerminal.refreshAchievementPanel 的函式體（render + 按鈕圓點）
    // 收藏冊制：紅點按全域 pending 算（分類靠冊內 tab，不再按皮膚分）
    function refreshAchievement() {
        const overlay = document.getElementById('achievement-panel-overlay');
        if (overlay && overlay.style.display !== 'none') renderAchievementList();
        const dockAch = document.getElementById('lb-dock-ach');
        if (dockAch && window.OS_ACHIEVEMENT) {
            const hasPending = window.OS_ACHIEVEMENT.getPending().length > 0;
            if (dockAch) dockAch.classList.toggle('has-pending', hasPending);
        }
        window.LobbyWrist?.refreshAchievements?.();
    }

    VoidPanels.achievements = { rows: achievementRows, render: renderAchievement, mark: achievementMark, skin: achievementSkin, sourceName, foot: achievementFoot, catOf };
    VoidPanels.openAchievement       = openAchievementPanel;
    VoidPanels.closeAchievement      = closeAchievementPanel;
    VoidPanels.renderAchievementList = renderAchievementList;
    VoidPanels.refreshAchievement    = refreshAchievement;
    // 成就歸屬（兌換分流用）：'cheshire'=異常→404黑市換碎片；'yingying'=其餘(含中性/舊資料)→白兔交易所換PT
    VoidPanels.emotionOwner = (emotion) => (EMOTION_TO_CHAR[emotion] === 'cheshire' ? 'cheshire' : 'yingying');
    VoidPanels.openStore             = openStorePanel;
    VoidPanels.closeStore            = closeStorePanel;

    console.log('✅ VoidPanels（成就 + 商店面板）模組就緒');
})(window.VoidPanels = window.VoidPanels || {});
