// ----------------------------------------------------------------
// [檔案] os_wg_shelf.js
// 路徑：os_phone/os/os_wg_shelf.js（只有網頁版載；酒館的藏書開的是 StoryExtractor）
// 職責：世界門窗「藏書」那格點進去的每一頁——一本書（書封＋篇章＋設定）、角色卡的開場白、
//   自由劇情、撰寫新書、匯入角色卡、刪書確認。長相一律照世界門的滿屏片頭（wgcine：左上返回、
//   右上分頁、左邊大字、右邊一塊暗紙、右下主鈕），樣式 css/os_wg_shelf.css 只補世界門沒有的。
//   書架清單本身在 os_worldgate.js 的 _renderShelf；這支由它的 _openShelf 叫 OS_WG_SHELF.open(ctx, …)。
//   邏輯（踏入故事、接舊篇章、撰寫新書那幾通、開場白美化與取代）從舊書架 qb_bookshelf.js 原樣搬來，
//   資料照舊讀寫同一批 localStorage 鍵：aurelia_custom_worlds、vn_story_index、os_vn_gen_presets、
//   vn_free_history、aurelia_greet_replace_rules，表情模式走 VN_FREE_MODE。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    let C = null;            // 世界門給的那組：body()、winEl()、back()、close()、toast()、modal()
    let _leave = null;       // 離開開場白頁要收的東西（卡片面板 iframe、正則主人）

    const A = () => win.AUI || window.AUI;
    const G = (k) => win[k] || window[k];
    function _esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])); }
    function _lsSet(key, value, what) { const a = A(); return a && a.lsSet ? a.lsSet(key, value, what) : false; }
    function _ls(key, dflt) { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? dflt : v; } catch (e) { return dflt; } }
    function _phone() { try { return win.matchMedia('(max-width:760px)').matches; } catch (e) { return false; } }

    // 書架清單寫回：走匯入角色卡那支配額安全寫入（空間滿先把舊封面瘦身）
    function _persistWorlds() {
        const list = G('AURELIA_CUSTOM_WORLDS') || [];
        const CI = G('OS_CARD_IMPORT');
        let r;
        if (CI && typeof CI.saveWorlds === 'function') r = CI.saveWorlds(list);
        else r = { ok: _lsSet('aurelia_custom_worlds', JSON.stringify(list), '書架') };
        const T = A() && A().toastr;
        try {
            if (!r.ok) T && T.error('本機儲存空間滿了，書架這次的修改存不下來', '藏書');
            else if (r.droppedCovers) T && T.warning('本機空間不夠，把幾本書的封面拿掉騰出空間', '藏書');
        } catch (e) {}
        return r.ok;
    }
    function _saveField(w, key) {
        const list = G('AURELIA_CUSTOM_WORLDS') || [];
        const i = list.findIndex(x => x.id === w.id);
        if (i !== -1) { list[i][key] = w[key]; _persistWorlds(); }
    }

    // ── 共用的頁殼：照世界門片頭（wgcine）──
    //   tabs：[[鍵, 字]]，第一個是手機才有的「書封」就寫 phoneOnly
    function _page(o) {
        const b = C.body(); const box = C.winEl();
        if (!b || !box) return null;
        _leaveGreet();
        box.classList.add('wgbp', 'wgbp-sub', 'wgcine', 'wgs-on');
        box.classList.remove('wgc-in', 'wgc-gather');
        b.classList.remove('wgc-fullmap');
        b.innerHTML =
            '<div class="wgc-bg">' + (o.art ? '<img src="' + _esc(o.art) + '" alt="" onerror="this.remove()">' : '') + '</div>' +
            '<div class="wgc-shade' + (o.art ? '' : ' wgs-noart') + '"></div>' +
            '<button class="wgc-back" type="button" data-wgs="back"><i class="fa-solid fa-arrow-left-long"></i>返回</button>' +
            (o.tabs ? '<div class="wg-steps wgs-tabs">' + o.tabs.map(t =>
                '<span class="wg-step' + (t[2] ? ' wgs-phone' : '') + '" data-wgs-t="' + t[0] + '">' + t[1] + '</span>').join('') + '</div>' : '') +
            (o.tools || '') +
            '<div class="wgs-page' + (o.cls ? ' ' + o.cls : '') + '">' +
              (o.hero || '') +
              '<div class="wgc-panel wgc-dark wgs-panel">' + (o.panel || '') + '</div>' +
            '</div>' +
            '<div class="wg-btn-row wg-steps-foot">' + (o.foot || '') + '</div>';
        b.querySelector('[data-wgs="back"]').addEventListener('click', () => (o.onBack || C.back)());
        requestAnimationFrame(() => requestAnimationFrame(() => { if (C.body() === b) box.classList.add('wgc-in'); }));
        return b;
    }
    function _hero(kicker, title, desc, meta) {
        return '<div class="wgc-hero wgc-side wgs-hero">' +
            '<div class="wgc-kicker">' + _esc(kicker) + '</div>' +
            '<div class="wgc-title">' + _esc(title) + '</div>' +
            (desc ? '<div class="wgc-desc">' + _esc(desc) + '</div>' : '') +
            (meta && meta.length ? '<div class="wgc-meta">' + meta.map(x => '<span>' + x + '</span>').join('') + '</div>' : '') +
            '</div>';
    }
    function _go(label, act) { return '<button class="wg-btn wgc-go" data-wgs="' + act + '"><span>' + _esc(label) + '</span><i class="fa-solid fa-arrow-right-long"></i></button>'; }
    function _setTab(b, t) {
        const pg = b.querySelector('.wgs-page');
        if (pg) pg.dataset.t = t;
        b.querySelectorAll('[data-wgs-t]').forEach(x => x.classList.toggle('on', x.dataset.wgsT === t));
    }

    // ══════════════════════════════════════════════════════════════
    // 📖 一本書：書封（左）＋篇章／設定（右邊那塊紙，分頁）；手機三格分頁切
    // ══════════════════════════════════════════════════════════════
    function _storyIndex() { return _ls('vn_story_index', {}) || {}; }
    function _kindOf(w) { return w.cardImport ? '角色卡' : w.custom ? '自己寫的' : '藏書'; }

    function openBook(w, tab) {
        const isCard = !!(w.cardImport && Array.isArray(w.greetings) && w.greetings.length);
        if (!Array.isArray(w.wbPacks)) w.wbPacks = w.cardImport ? [w.title] : [];
        const d = Math.max(0, Math.min(5, w.danger | 0));
        const meta = [];
        if (!isCard && d) meta.push('危險度 <b class="wgs-dg">' + '▮'.repeat(d) + '<i>' + '▯'.repeat(5 - d) + '</i></b>');
        if (isCard) meta.push('開場白 ' + w.greetings.length + ' 則');
        const t0 = tab || (_phone() ? 'cover' : 'toc');
        const b = _page({
            art: w.cover,
            tabs: [['cover', '書封', 1], ['toc', '篇章'], ['set', '設定']],
            hero: _hero(_kindOf(w), w.title || '', w.desc || '', meta),
            panel: '<div class="wgs-sec" data-sec="toc">' +
                    '<div class="wg-section-head"><span class="wg-section-title">篇章</span><span class="wg-section-note" data-wgs-n></span>' +
                    '<button class="wg-mgr-btn" data-wgs="branch">開新線</button></div>' +
                    '<div class="wgs-seg wgs-lines"><button class="wg-mgr-btn on" data-filter="">全部</button>' +
                    G('OS_LINES').lines.map(l => '<button class="wg-mgr-btn" data-filter="' + l.id + '">' + l.name + '</button>').join('') + '</div>' +
                    '<div class="wgs-list" data-wgs-toc><div class="wgt-empty">讀取中…</div></div></div>' +
                   '<div class="wgs-sec" data-sec="set">' + _setHtml() + '</div>',
            foot: (w.custom ? '<button class="wg-btn ghost" data-wgs="del">下架</button>' : '') +
                  _go(isCard ? '翻閱開場白' : '踏入故事', 'go'),
        });
        if (!b) return;
        _setTab(b, t0);
        b.querySelectorAll('[data-wgs-t]').forEach(x => x.addEventListener('click', () => _setTab(b, x.dataset.wgsT)));
        b.querySelector('[data-wgs="go"]').addEventListener('click', () => { if (isCard) openGreetings(w); else _dive(w, {}); });
        b.querySelector('[data-wgs="del"]')?.addEventListener('click', () => _confirmDelete(w));
        const branch = b.querySelector('[data-wgs="branch"]');
        branch.onclick = async () => {
            branch.disabled = true;
            try { await _branchStory(w, b); }
            catch (e) {
                console.error('[藏書] 開線失敗', e);
                A().alert('這次開線沒有完成，請回篇章確認存檔。');
            } finally { branch.disabled = false; }
        };
        _renderToc(w, b);
        _bindSet(w, b);
    }

    function lineSaves() {
        const idx = _storyIndex(), cur = G('VN_Core')._currentStoryId || localStorage.getItem('vn_current_story_id');
        return Object.entries(idx).map(([sid, meta]) => ({
            sid, worldId: meta.worldId, line: G('OS_LINES').lineOf(meta.line).id,
            label: meta.title || sid, origin: idx[meta.parentStoryId]?.title, time: meta.createdAt, current: sid === cur
        })).sort((a, b) => b.time - a.time);
    }
    function branchCurrent(row, job) { return _branchStory({ id: row.worldId }, null, job); }
    async function _branchStory(w, b, job) {
        const core = G('VN_Core'), db = G('OS_DB'), lines = G('OS_LINES');
        const from = core._currentStoryId || localStorage.getItem('vn_current_story_id');
        const parent = _storyIndex()[from];
        if (parent?.worldId !== w.id || lines.lineOf(parent.line).id !== 'main') {
            return A().alert('請先打開這本書裡要分出的主線篇章。');
        }
        const line = await lines.choose(parent.title || from, job);
        if (!line) return;
        const greeting = await G('OS_WORLDGATE').lineOpening(line);
        const title = lines.lineOf(line).name;
        if (!greeting) return A().alert('世界書缺少「' + title + '」的開場，請先補上。');
        const summary = (await db.getGrandSummaries(from)).at(-1);
        if ((b && (!b.isConnected || !b.querySelector('[data-wgs-toc]'))) || from !== (core._currentStoryId || localStorage.getItem('vn_current_story_id'))) return;
        const lineStoryId = core.newStoryId(title, w.id, line, from);
        if (!_storyIndex()[lineStoryId]) {
            core._setStoryId(from, parent.title);
            return;
        }
        if (summary?.content?.trim()) await db.saveGrandSummary({
            storyId: lineStoryId, count: 1, content: summary.content, coveredChapterIds: []
        });
        localStorage.removeItem('vn_pending_first_mes');
        await G('VN_FREE_MODE')?.applyForCurrent?.(true);
        if (b) C.close();
        await _openLine(w, lineStoryId, greeting, title);
    }

    function _openLine(w, lineStoryId, greeting, title) {
        return G('VN_PLAYER').runCardDive({ worldId: w.id, lineStoryId, greeting, title, autoPackId: w.autoPackId });
    }

    async function _renderToc(w, b) {
        const listEl = b.querySelector('[data-wgs-toc]'); if (!listEl) return;
        const idx = _storyIndex();
        const mine = Object.keys(idx).filter(sid => (idx[sid] || {}).worldId === w.id);
        let chapters = [];
        try { chapters = (await G('OS_DB')?.getAllVnChapters?.()) || []; } catch (e) {}
        if (!listEl.isConnected) return;
        const byStory = {};
        chapters.forEach(c => { if (c.storyId) (byStory[c.storyId] = byStory[c.storyId] || []).push(c); });
        const rows = mine.map(sid => {
            const meta = idx[sid] || {}, chs = byStory[sid] || [];
            const last = chs.length ? Math.max(...chs.map(c => c.createdAt || 0)) : (meta.createdAt || 0);
            const line = G('OS_LINES').lineOf(meta.line);
            const origin = meta.parentStoryId && (idx[meta.parentStoryId]?.title || meta.parentStoryId);
            return { sid, title: meta.title || sid, n: chs.length, last, line, origin };
        }).sort((a, c) => c.last - a.last);
        const strip = b.querySelector('.wgs-lines');
        const show = choice => {
            for (const item of strip.children) item.classList.toggle('on', item === choice);
            const filter = choice.dataset.filter;
            listEl.scrollTop = 0;
            _showToc(w, b, listEl, rows.filter(r => !filter || r.line.id === filter), filter);
        };
        strip.onclick = ev => {
            const choice = ev.target.closest('[data-filter]');
            if (choice) show(choice);
        };
        show(strip.querySelector('.on'));
    }

    function _showToc(w, b, listEl, rows, filter) {
        const n = b.querySelector('[data-wgs-n]'); if (n) n.textContent = rows.length ? rows.length + ' 條' : '';
        if (!rows.length && filter) { listEl.innerHTML = '<div class="wgt-empty">這條線還沒有篇章。</div>'; return; }
        if (!rows.length) { listEl.innerHTML = '<div class="wgt-empty">這本書還沒有篇章。按「' + (w.cardImport ? '翻閱開場白' : '踏入故事') + '」開第一條。</div>'; return; }
        const cur = G('VN_Core')?._currentStoryId || localStorage.getItem('vn_current_story_id') || '';
        listEl.innerHTML = rows.map((r, i) => {
            const when = r.last ? new Date(r.last).toLocaleString('zh-TW', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
            return '<div class="wgs-row' + (r.sid === cur ? ' now' : '') + '">' +
                '<span class="wgs-row-main" data-i="' + i + '"><b>' + _esc(r.title) + '</b>' +
                  '<small class="wgs-line">' + r.line.name + (r.origin ? '　來自「' + _esc(r.origin) + '」' : '') + '</small>' +
                  '<small>' + (r.n ? r.n + ' 章' : '尚未開始') + (when ? '　' + when : '') + '</small></span>' +
                (r.sid === cur ? '<span class="wgs-row-now">進行中</span>' : '') +
                '<button class="wgs-row-x" data-x="' + i + '" title="刪除這條篇章"><i class="fa-solid fa-trash"></i></button></div>';
        }).join('');
        listEl.querySelectorAll('[data-i]').forEach(el => el.addEventListener('click', () => _resumeStory(rows[+el.dataset.i], w, b)));
        listEl.querySelectorAll('[data-x]').forEach(el => el.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            const r = rows[+el.dataset.x];
            // 整條刪掉＝章節、記憶、人物檔案、追蹤數值全走；問清楚再動手
            if (!await A().confirm('刪除篇章「' + r.title + '」？\n\n這條的章節、記憶、人物檔案與追蹤數值都會一起刪掉，救不回來。', { danger: true })) return;
            try { await G('VN_Core')?.deleteStoryLine?.(r.sid); }
            catch (e) { console.warn('[藏書] 刪除篇章失敗:', e); A().alert('刪除失敗，請看 console'); return; }
            _renderToc(w, b);
        }));
    }

    // 接著玩某一條：切分艙鑰匙 → 把那條當初掛的書與世界書帶回來 → 載入最新一章開播
    async function activateStory(r, w) {
        const meta = _storyIndex()[r.sid];
        if (!meta) return false;
        const title = meta.title || r.sid;
        if (meta.worldId && !_lsSet('vn_current_world_id', meta.worldId, '這次選的書')) return false;
        if (!_lsSet('vn_active_wb_packs', JSON.stringify(meta.wbPacks || w?.wbPacks || []), '這本書掛的世界書')) return false;
        G('VN_Core')._setStoryId(r.sid, title);
        try { await G('VN_FREE_MODE')?.applyForCurrent?.(true); } catch (e) {}
        try { G('AureliaControlCenter')?.setChatTitle?.(title); } catch (e) {}
        return true;
    }
    async function _resumeStory(r, w, b) {
        try {
            if (!await activateStory(r, w)) return;
            let chs = [];
            try { chs = ((await G('OS_DB')?.getAllVnChapters?.()) || []).filter(c => c.storyId === r.sid); } catch (e) {}
            chs.sort((a, c) => (a.createdAt || 0) - (c.createdAt || 0));
            // 失敗後從書架回來，讀回同一條線的指令，不另建篇章。
            if (!chs.length && r.line.id !== 'main') {
                const greeting = await G('OS_WORLDGATE').lineOpening(r.line.id);
                if (!greeting) return A().alert('找不到這條線的開場指令。');
                if (!await A().confirm('存檔已建立，開場還沒寫好。', { okText: '重寫開場' })) return;
                if (G('VN_Core')._currentStoryId !== r.sid) return;
                C.close();
                return _openLine(w, r.sid, greeting, r.line.name);
            }
            // 空篇章（踏進去沒生成成功）→ 只切過去，玩家從主鈕重來
            if (!chs.length) { _renderToc(w, b); C.toast('已切到「' + r.title + '」，這條還沒有章節'); return; }
            C.close();
            win._lobbyPendingChapter = window._lobbyPendingChapter = chs[chs.length - 1];
            G('AureliaControlCenter')?.showVnPanel?.('autoload');
        } catch (e) { console.warn('[藏書] 切換篇章失敗:', e); }
    }

    // ── 設定：擴充館藏、表情 ──
    const EXPR = [['main', '主模型寫', '主模型寫劇情時每句台詞自己帶表情（多幾個字）'],
        ['side', '副模型補', '主模型不寫；副模型本來就要讀一次劇本，順便替有表情圖的角色挑表情'],
        ['off', '不寫', '不要表情：立繪一直用同一張，主模型也省字']];
    function _setHtml() {
        return '<div class="wg-section-head"><span class="wg-section-title">擴充館藏</span><span class="wg-section-note">掛上的書包跟著這本書一起讀</span></div>' +
            '<div class="wg-chips" data-wgs-packs></div>' +
            '<select class="wg-input wgs-sel" data-wgs-add></select>' +
            '<div class="wg-section-head wgs-gap"><span class="wg-section-title">表情</span></div>' +
            '<div class="wgs-seg" data-wgs-expr>' + EXPR.map(x => '<button class="wg-mgr-btn" data-m="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
            '<div class="wgs-tip" data-wgs-tip></div>';
    }
    function _bindSet(w, b) {
        const tags = b.querySelector('[data-wgs-packs]'), sel = b.querySelector('[data-wgs-add]');
        const paintPacks = () => {
            tags.innerHTML = (w.wbPacks || []).length
                ? w.wbPacks.map((p, i) => '<span class="wg-chip"><span>' + _esc(p) + '</span><i data-rm="' + i + '" title="拿掉">✕</i></span>').join('')
                : '<span class="wgs-tip">還沒掛</span>';
            tags.querySelectorAll('[data-rm]').forEach(el => el.addEventListener('click', () => {
                w.wbPacks = w.wbPacks.filter((_, j) => j !== +el.dataset.rm);
                _saveField(w, 'wbPacks'); paintPacks();
            }));
            const avail = (G('OS_WORLDBOOK')?.getAvailablePacks?.() || []).filter(p => !w.wbPacks.includes(p));
            sel.innerHTML = '<option value="">' + (avail.length ? '掛一個書包' : '沒有別的書包可掛') + '</option>' +
                avail.map(p => '<option value="' + _esc(p) + '">' + _esc(p) + '</option>').join('');
            sel.disabled = !avail.length;
        };
        sel.addEventListener('change', () => {
            if (!sel.value || w.wbPacks.includes(sel.value)) return;
            w.wbPacks.push(sel.value); _saveField(w, 'wbPacks'); paintPacks();
        });
        paintPacks();
        // 表情三選一（VN_FREE_MODE.exprMode，按書記）
        const FM = G('VN_FREE_MODE');
        const seg = b.querySelector('[data-wgs-expr]'), tip = b.querySelector('[data-wgs-tip]');
        if (!FM) { seg.previousElementSibling.remove(); seg.remove(); tip.remove(); return; }
        const paint = () => {
            const m = FM.exprMode ? FM.exprMode(w.id) : (FM.isFree(w.id) ? 'off' : 'main');
            seg.querySelectorAll('[data-m]').forEach(x => x.classList.toggle('on', x.dataset.m === m));
            tip.textContent = (EXPR.find(x => x[0] === m) || [])[2] || '';
        };
        seg.querySelectorAll('[data-m]').forEach(x => x.addEventListener('click', async () => {
            if (FM.setExprMode) await FM.setExprMode(x.dataset.m, w.id);
            paint();
        }));
        paint();
    }

    // ── 踏入故事（一般書走自由劇情那條生成路、角色卡帶選好的開場白）──
    async function _dive(w, o) {
        o = o || {};
        const CC = G('AureliaControlCenter');
        if (w.cardImport) {
            // 書和世界書寫不進去就不往下開：後面建聊天室、切世界書都照這兩格認書（提示 lsSet 會跳）
            if (!_lsSet('vn_current_world_id', w.id, '這次選的書')) return;
            localStorage.removeItem('vn_pending_first_mes');
            if (!_lsSet('vn_active_wb_packs', JSON.stringify(w.wbPacks || []), '這本書掛的世界書')) return;
            try { G('VN_Core')?.newStoryId?.(w.title, w.id); } catch (e) {}     // 這一刻＝建立聊天室
            // 🚨 一定要等：這支會撥 VN 指令的總綱開關（固定版/自由版二選一），沒等完第一輪讀到的是舊總綱
            try { await G('VN_FREE_MODE')?.applyForCurrent?.(true); } catch (e) {}
            C.close();
            const dv = { worldId: w.id, greeting: o.greeting || '', title: w.title, userReply: o.userReply || '' };
            CC?.switchPage?.('nav-story');
            // 🚨 VN 舞台 DOM 是 showVnPanel → launchApp 當場建的；沒先建，生成完開播會讀到 null 停在白底
            CC?.showVnPanel?.();
            setTimeout(() => {
                const P = G('VN_PLAYER') || G('VN_Core');   // 🚨 生成器掛在 VN_PLAYER
                if (P && P.runCardDive) P.runCardDive(dv); else console.warn('[藏書] 生成器還沒就緒，這次沒跑起來');
            }, 0);
            return;
        }
        if (!_lsSet('vn_active_wb_packs', JSON.stringify(w.wbPacks || []), '這本書掛的世界書')) return;
        if (!_lsSet('vn_current_world_id', w.id, '這次選的書')) return;
        // 🚨 故事線的 id 要在這裡就生出來：下面的變數包、AVS、記憶、手機資料都按 storyId 分艙
        try { G('VN_Core')?.newStoryId?.(w.title, w.id); } catch (e) {}
        try { await G('VN_FREE_MODE')?.applyForCurrent?.(true); } catch (e) {}
        // 這本書自帶的追蹤欄位範本 → 倒進剛生出來的這條篇章（newStoryId 要在前面）
        const DB = G('OS_DB'), ENG = G('_AVS_ENGINE');
        if (w.autoPackId && DB && ENG) {
            DB.getAllVarPacks?.().then(packs => {
                const pack = (packs || []).find(p => p.id === w.autoPackId);
                if (pack) { ENG.initFromPack(pack); G('OS_AVS')?.activateTemplateForPack?.(w.autoPackId); }
            }).catch(e => console.warn('[藏書] 追蹤欄位初始化失敗:', e));
        }
        C.close();
        const req = '世界背景：' + w.title + '（' + (w.desc || '') + '）';
        CC?.switchPage?.('nav-story');
        CC?.showVnPanel?.();
        setTimeout(() => {
            const P = G('VN_PLAYER') || G('VN_Core');
            if (P && P.runFreeDive) P.runFreeDive({ title: w.title, request: req }); else console.warn('[藏書] 生成器還沒就緒，這次沒跑起來');
        }, 0);
    }

    // ══════════════════════════════════════════════════════════════
    // 💬 角色卡的開場白（第二層）：一次只畫現在這一則；最後一頁「讓 AI 自由發揮」
    // ══════════════════════════════════════════════════════════════
    function _leaveGreet() { if (_leave) { const f = _leave; _leave = null; try { f(); } catch (e) {} } }

    function openGreetings(w, start) {
        const me = (G('OS_PERSONA')?.getName?.()) || 'User';
        const raw = (i) => String(w.greetings[i] || '').replace(/\{\{\s*user\s*\}\}/gi, me).replace(/\{\{\s*char\s*\}\}/gi, w.title || '');
        const total = () => w.greetings.length + 1;   // 最後一頁＝讓 AI 自由發揮
        let cur = Math.max(0, Math.min(start | 0, total() - 1));
        let beautify = false, editing = false, styles = [];
        const CR = G('OS_CARD_REGEX');
        const b = _page({
            art: w.cover, cls: 'wgs-read',
            onBack: () => openBook(w, 'toc'),
            tools: '<div class="wg-steps wgs-tabs wgs-tools">' +
                '<button type="button" class="wg-step" data-wgs="beauty" hidden title="這張卡自帶的美化面板"></button>' +
                '<div class="wgs-styles" role="group" aria-label="開場白樣式" hidden></div>' +
                '<span class="wg-step" data-wgs="repl" title="全部開場白一起取代文字">取代</span></div>',
            panel: '<div class="wgs-ghead"><span class="wg-section-title" data-wgs-gt></span>' +
                     '<button class="wg-mgr-btn" data-wgs="edit">編輯</button></div>' +
                   '<div class="wgs-gtext" data-wgs-gx></div>' +
                   '<textarea class="wg-input area wgs-gedit" data-wgs-ge hidden></textarea>' +
                   '<div class="wgs-erow" data-wgs-er hidden><button class="wg-mgr-btn" data-wgs="ecancel">取消</button><button class="wg-mgr-btn on" data-wgs="esave">儲存</button></div>',
            foot: '<div class="wgs-pager"><button class="wgs-pg" data-wgs="prev" title="上一則"><i class="fa-solid fa-chevron-left"></i></button>' +
                    '<span class="wgs-dots" data-wgs-dots></span>' +
                    '<button class="wgs-pg" data-wgs="next" title="下一則"><i class="fa-solid fa-chevron-right"></i></button></div>' +
                  _go('與TA相遇', 'meet'),
        });
        if (!b) return;
        const tx = b.querySelector('[data-wgs-gx]'), ed = b.querySelector('[data-wgs-ge]'), er = b.querySelector('[data-wgs-er]');
        const editBtn = b.querySelector('[data-wgs="edit"]'), bt = b.querySelector('[data-wgs="beauty"]');
        const isFree = () => cur >= w.greetings.length;
        const menu = b.querySelector('.wgs-styles');
        function closeStyles() {
            menu.hidden = true;
            bt.setAttribute('aria-expanded', 'false');
            b.ownerDocument.removeEventListener('pointerdown', outside, true);
            b.ownerDocument.removeEventListener('keydown', escape, true);
        }
        function outside(e) {
            if (!menu.contains(e.target) && !bt.contains(e.target)) closeStyles();
        }
        function escape(e) {
            if (e.key !== 'Escape') return;
            e.stopPropagation(); closeStyles(); bt.focus();
        }
        function syncStyles() {
            closeStyles();
            if (bt.hidden) return;
            styles = isFree() ? [] : CR.openingStyles(raw(cur), w.id);
            const selected = beautify && styles.find(s => s.enabled);
            const on = styles.length ? !!selected : beautify;
            bt.classList.toggle('on', on);
            bt.textContent = on ? '美化' : '原文';
            if (!styles.length) { bt.removeAttribute('aria-expanded'); return; }
            bt.insertAdjacentHTML('beforeend', '<i class="fa-solid fa-chevron-down" aria-hidden="true"></i>');
            menu.innerHTML = [{ index: -1, title: '原文' }, ...styles].map(s =>
                '<button type="button" data-style="' + s.index + '" aria-pressed="' + (s.index === (selected?.index ?? -1)) + '">' +
                '<i class="fa-solid fa-check" aria-hidden="true"></i>' + _esc(s.title) + '</button>').join('');
        }
        // 卡片面板裡「切換開場白」「送出一句話」的主人（os_card_regex 的酒館助手替身找這個）
        const host = {
            charName: () => w.title,
            greetings: () => w.greetings.map((g, i) => raw(i)),
            current: () => Math.min(cur, w.greetings.length - 1),
            select: (i) => { i = Number(i); if (i >= 0 && i < w.greetings.length && i !== cur) { cur = i; paint(); } },
            send: (text) => { const t = String(text || '').trim(); if (t) _embark(w, isFree() ? -1 : cur, t); },
        };
        // 🔇 卡片的音樂面板會自己播：換頁、離開一律把 iframe 拆掉（只 pause 擋不住之後才叫的 .play()）
        const stop = () => { try { if (CR && CR.stopMedia) CR.stopMedia(tx, true); } catch (e) {} };
        _leave = () => { closeStyles(); stop(); try { if (CR && CR.getHost && CR.getHost() === host) CR.setHost(null); } catch (e) {} };
        function paint() {
            stop();
            syncStyles();
            if (editing) exitEdit(false);
            b.querySelector('[data-wgs-gt]').textContent = isFree() ? '讓 AI 自由發揮' : '開場白 ' + (cur + 1) + ' / ' + w.greetings.length;
            editBtn.hidden = isFree();
            b.querySelector('[data-wgs-dots]').innerHTML = Array.from({ length: total() }, (_, i) =>
                '<i class="' + (i === cur ? 'on' : '') + (i === total() - 1 ? ' free' : '') + '" data-d="' + i + '"></i>').join('');
            b.querySelectorAll('[data-d]').forEach(el => el.addEventListener('click', () => { cur = +el.dataset.d; paint(); }));
            b.querySelector('[data-wgs="prev"]').style.visibility = cur > 0 ? '' : 'hidden';
            b.querySelector('[data-wgs="next"]').style.visibility = cur < total() - 1 ? '' : 'hidden';
            tx.classList.toggle('wgs-free', isFree());
            if (isFree()) { tx.innerHTML = '<i class="fa-solid fa-dice"></i><b>沒有預設的開場</b><span>直接踏進這個世界，讓 AI 從頭寫</span>'; return; }
            const t = raw(cur);
            if (beautify && CR) {
                try { if (CR.setHost) CR.setHost(host); } catch (e) {}
                try {
                    const html = CR.renderRichHtml(t, _esc, w.id);
                    if (html) { tx.innerHTML = html; if (CR.fitCardFrames) CR.fitCardFrames(tx); tx.scrollTop = 0; return; }
                } catch (e) { console.warn('[藏書] 開場白美化失敗，退回原文', e); }
            }
            tx.innerHTML = _esc(t); tx.scrollTop = 0;
        }
        function exitEdit(save) {
            if (save) { w.greetings[cur] = ed.value; _saveField(w, 'greetings'); }
            editing = false; ed.hidden = true; er.hidden = true; tx.hidden = false; editBtn.hidden = isFree();
            if (save) paint();
        }
        editBtn.addEventListener('click', () => { editing = true; stop(); ed.value = w.greetings[cur] || ''; tx.hidden = true; ed.hidden = false; er.hidden = false; editBtn.hidden = true; ed.focus({ preventScroll: true }); });
        b.querySelector('[data-wgs="ecancel"]').addEventListener('click', () => { exitEdit(false); paint(); });
        b.querySelector('[data-wgs="esave"]').addEventListener('click', () => exitEdit(true));
        b.querySelector('[data-wgs="prev"]').addEventListener('click', () => { if (cur > 0) { cur--; paint(); } });
        b.querySelector('[data-wgs="next"]').addEventListener('click', () => { if (cur < total() - 1) { cur++; paint(); } });
        b.querySelector('[data-wgs="meet"]').addEventListener('click', () => _embark(w, isFree() ? -1 : cur, ''));
        b.querySelector('[data-wgs="repl"]').addEventListener('click', () => _openReplace(w, () => paint()));
        // 手機左右滑換一則
        let sx = 0;
        tx.addEventListener('touchstart', e => { sx = e.changedTouches[0].screenX; }, { passive: true });
        tx.addEventListener('touchend', e => {
            const dx = sx - e.changedTouches[0].screenX;
            if (dx > 50 && cur < total() - 1) { cur++; paint(); } else if (dx < -50 && cur > 0) { cur--; paint(); }
        }, { passive: true });
        // 這張卡帶了美化正則才出現「美化／原文」；這個開關同時是劇情播放時要不要套（寫回正則庫）
        async function choose(on, index) {
            closeStyles();
            bt.disabled = true;
            const saved = index == null ? await CR.setEnabled(w.id, on) : await CR.setOpeningStyle(w.id, raw(cur), index);
            bt.disabled = false;
            if (!bt.isConnected) return;
            if (!saved) return C.toast('美化設定沒有存下來');
            beautify = on;
            paint();
        }
        if (CR && CR.getPack) {
            CR.getPack(w.id).then(pack => {
                if (!pack || !Array.isArray(pack.scripts) || !pack.scripts.length || !bt.isConnected) return;
                bt.hidden = false; beautify = pack.enabled !== false; paint();
            }).catch(() => {});
            bt.addEventListener('click', () => {
                if (!styles.length) return choose(!beautify);
                if (!menu.hidden) return closeStyles();
                menu.hidden = false;
                bt.setAttribute('aria-expanded', 'true');
                b.ownerDocument.addEventListener('pointerdown', outside, true);
                b.ownerDocument.addEventListener('keydown', escape, true);
                menu.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
            });
            menu.addEventListener('click', e => {
                const option = e.target.closest('[data-style]');
                if (!option) return;
                const index = +option.dataset.style;
                choose(index >= 0, index >= 0 ? index : null);
            });
        }
        paint();
    }

    // 啟程：寫第一句（可以留空），按了才真的開故事
    function _embark(w, idx, prefill) {
        _leaveGreet();
        const m = C.modal('啟程',
            '<div class="wgs-mnote">寫下你踏入故事的第一步——行動、對白或心聲都可以，也可以留空。</div>' +
            '<textarea class="wg-input area tall" data-wgs-reply placeholder="在這裡寫下你的第一句…"></textarea>',
            '與TA相遇',
            (mm) => {
                const reply = (mm.querySelector('[data-wgs-reply]').value || '').trim();
                const g = (idx >= 0 && Array.isArray(w.greetings) && w.greetings[idx]) ? w.greetings[idx] : '';
                _dive(w, { greeting: g, userReply: reply });
            }, '[data-wgs-reply]');
        if (m && prefill) m.querySelector('[data-wgs-reply]').value = prefill;
    }

    // 全部開場白一起取代＋存規則（最多 30 條，點規則直接套用）
    const RULES_KEY = 'aurelia_greet_replace_rules';
    function _openReplace(w, after) {
        const m = C.modal('全部開場白一起取代',
            '<input class="wg-input" data-wgs-find placeholder="要找的字">' +
            '<input class="wg-input" data-wgs-repl placeholder="換成（留空＝刪掉這段字）">' +
            '<div class="wgs-mnote" data-wgs-msg></div>' +
            '<div class="wg-chips" data-wgs-rules></div>',
            '取代全部',
            (mm) => { run(mm.querySelector('[data-wgs-find]').value || '', mm.querySelector('[data-wgs-repl]').value || ''); return false; },
            '[data-wgs-find]');
        if (!m) return;
        const msg = m.querySelector('[data-wgs-msg]');
        const rules = () => { const r = _ls(RULES_KEY, []); return Array.isArray(r) ? r : []; };
        const paintRules = () => {
            const box = m.querySelector('[data-wgs-rules]'); const list = rules();
            box.innerHTML = list.length ? list.map((r, i) => '<span class="wg-chip"><span data-use="' + i + '">' + _esc(r.find) + ' → ' + _esc(r.repl || '（刪掉）') + '</span><i data-rm="' + i + '" title="刪掉這條規則">✕</i></span>').join('') : '';
            box.querySelectorAll('[data-use]').forEach(el => el.addEventListener('click', () => { const r = rules()[+el.dataset.use]; if (r) run(r.find, r.repl); }));
            box.querySelectorAll('[data-rm]').forEach(el => el.addEventListener('click', () => { const r = rules(); r.splice(+el.dataset.rm, 1); _lsSet(RULES_KEY, JSON.stringify(r), '開場白的取代規則'); paintRules(); }));
        };
        function run(find, repl) {
            if (!find) { msg.textContent = '先填要找的字'; return; }
            let count = 0;
            w.greetings = w.greetings.map(g => { const u = String(g).split(find).join(repl); if (u !== g) count++; return u; });
            if (!count) { msg.textContent = '沒有找到這段字'; return; }
            _saveField(w, 'greetings');
            const r = rules(); const k = r.findIndex(x => x.find === find);
            if (k !== -1) r[k].repl = repl; else r.unshift({ find, repl });
            if (r.length > 30) r.length = 30;
            const saved = _lsSet(RULES_KEY, JSON.stringify(r), '開場白的取代規則');   // 存不下來 lsSet 會跳提示
            msg.textContent = '已取代 ' + count + ' 則開場白' + (saved ? '，規則存好了' : '（規則沒存下來）');
            paintRules(); after && after();
        }
        paintRules();
    }

    // ══════════════════════════════════════════════════════════════
    // 🗑 刪書（只給自己寫的、匯入的）：預設只刪書；完整清除把會清的列清楚
    // ══════════════════════════════════════════════════════════════
    async function _confirmDelete(w) {
        const name = w.title || w.id;
        let nEntries = 0, nRules = 0;
        try { nEntries = ((await G('OS_DB')?.getAllWorldbookEntries?.()) || []).filter(e => e.category === name).length; } catch (e) {}
        try { nRules = (_ls('avs_condition_rules', []) || []).filter(r => r.worldId === w.id).length; } catch (e) {}
        const clears = ['書架上的這本書'];
        if (w.autoPackId) clears.push('這本書的追蹤欄位範本');
        clears.push('世界書裡分類「' + name + '」的條目' + (nEntries ? '（' + nEntries + ' 條）' : '（目前沒有）'));
        if (nRules) clears.push('這本書的條件規則（' + nRules + ' 條）');
        if (w.cardImport) clears.push('這張卡自帶的美化面板');
        C.modal('刪除《' + _esc(name) + '》',
            '<label class="wgs-opt on"><input type="radio" name="wgs-del" value="book" checked><span><b>只刪書</b><small>書從書架拿掉，世界書條目、追蹤欄位、規則都留著</small></span></label>' +
            '<label class="wgs-opt"><input type="radio" name="wgs-del" value="all"><span><b>完整清除</b><small>會刪掉：<br>・' + clears.map(_esc).join('<br>・') + '</small></span></label>' +
            '<div class="wgs-mnote">已經寫的篇章不會刪，要刪在書的「篇章」裡一條條刪。</div>',
            '確認刪除',
            async (mm) => {
                const scope = (mm.querySelector('input[name="wgs-del"]:checked') || {}).value || 'book';
                win.AURELIA_CUSTOM_WORLDS = window.AURELIA_CUSTOM_WORLDS = (G('AURELIA_CUSTOM_WORLDS') || []).filter(x => x.id !== w.id);
                _persistWorlds();
                if (scope === 'all') {
                    const DB = G('OS_DB');
                    if (w.autoPackId && DB?.deleteVarPack) { try { await DB.deleteVarPack(w.autoPackId); G('OS_AVS').furnacePresets.replace([w.autoPackId]); } catch (e) { console.warn('[藏書] 追蹤欄位沒刪掉', e); } }
                    if (DB?.getAllWorldbookEntries && DB?.deleteWorldbookEntry) {
                        try { for (const e of ((await DB.getAllWorldbookEntries()) || []).filter(e => e.category === name)) await DB.deleteWorldbookEntry(e.id).catch(() => {}); }
                        catch (e) { console.warn('[藏書] 世界書條目沒刪掉', e); }
                    }
                    try { const all = _ls('avs_condition_rules', []) || []; _lsSet('avs_condition_rules', JSON.stringify(all.filter(r => r.worldId !== w.id)), '刪掉這本書的條件規則這一步'); } catch (e) {}
                    try { const CR = G('OS_CARD_REGEX'); if (CR && CR.removePack) await CR.removePack(w.id); } catch (e) { console.warn('[藏書] 美化規則沒清掉', e); }
                }
                C.toast('《' + name + '》已下架');
                C.back();
            });
        // 選到哪個框亮哪個
        const host = C.winEl();
        host?.querySelectorAll('input[name="wgs-del"]').forEach(r => r.addEventListener('change', () =>
            host.querySelectorAll('.wgs-opt').forEach(l => l.classList.toggle('on', !!l.querySelector('input:checked')))));
    }

    // ══════════════════════════════════════════════════════════════
    // ✒️ 自由劇情：標題、指令，收藏的開場白、過往開場
    // ══════════════════════════════════════════════════════════════
    const GEN_PRESETS_KEY = 'os_vn_gen_presets', HIST_KEY = 'vn_free_history';
    function _presets() { const a = _ls(GEN_PRESETS_KEY, []); return Array.isArray(a) ? a : []; }
    function _hist() { const a = _ls(HIST_KEY, []); return Array.isArray(a) ? a : []; }

    function openFree() {
        const b = _page({
            cls: 'wgs-form',
            hero: _hero('藏書', '自由劇情', '不挑世界，自己寫一段開場就開始'),
            panel: '<div class="wgs-fixed">' +
                     '<input class="wg-input" data-wgs-title maxlength="40" placeholder="故事標題（可留空）">' +
                     '<textarea class="wg-input area" data-wgs-req rows="4" placeholder="想要的開場情境、角色設定、世界觀…"></textarea></div>' +
                   '<div class="wgs-list">' +
                     '<div class="wg-section-head" data-wgs-ph><span class="wg-section-title">收藏的開場白</span><span class="wg-section-note">有標題的會收進來</span></div>' +
                     '<div class="wg-chips" data-wgs-pre></div>' +
                     '<div class="wg-section-head wgs-gap"><span class="wg-section-title">過往開場</span></div>' +
                     '<div data-wgs-hist></div></div>',
            foot: _go('踏入故事', 'go'),
        });
        if (!b) return;
        const ti = b.querySelector('[data-wgs-title]'), rq = b.querySelector('[data-wgs-req]');
        const fill = (t, r) => { ti.value = t || ''; rq.value = r || ''; rq.focus({ preventScroll: true }); };
        const paint = () => {
            const ps = _presets().filter(p => p && p.title);
            b.querySelector('[data-wgs-ph]').hidden = !ps.length;
            b.querySelector('[data-wgs-pre]').innerHTML = ps.map((p, i) => '<span class="wg-chip" title="' + _esc(String(p.request || '').slice(0, 120)) + '"><span data-p="' + i + '">' + _esc(p.title) + '</span><i data-pd="' + i + '" title="不收藏了">✕</i></span>').join('');
            b.querySelectorAll('[data-p]').forEach(el => el.addEventListener('click', () => { const p = ps[+el.dataset.p]; fill(p.title, p.request); }));
            b.querySelectorAll('[data-pd]').forEach(el => el.addEventListener('click', () => {
                const t = ps[+el.dataset.pd].title;
                _lsSet(GEN_PRESETS_KEY, JSON.stringify(_presets().filter(p => p && p.title !== t)), '刪掉收藏開場白這一步'); paint();
            }));
            const hs = _hist();
            const he = b.querySelector('[data-wgs-hist]');
            he.innerHTML = hs.length ? hs.map((h, i) => '<div class="wgs-row"><span class="wgs-row-main" data-h="' + i + '">' +
                    (h.title ? '<b>' + _esc(h.title) + '</b>' : '') + '<small class="wgs-clamp">' + _esc(h.request || '') + '</small>' +
                    '<small>' + (h.ts ? new Date(h.ts).toLocaleDateString('zh-TW') : '') + '</small></span>' +
                    '<button class="wgs-row-x" data-hd="' + i + '" title="刪掉這筆"><i class="fa-solid fa-xmark"></i></button></div>').join('')
                : '<div class="wgt-empty">還沒有過往開場</div>';
            he.querySelectorAll('[data-h]').forEach(el => el.addEventListener('click', () => { const h = hs[+el.dataset.h]; fill(h.title, h.request); }));
            he.querySelectorAll('[data-hd]').forEach(el => el.addEventListener('click', () => {
                const id = hs[+el.dataset.hd].id;
                _lsSet(HIST_KEY, JSON.stringify(_hist().filter(h => h.id !== id)), '刪掉過往開場這一步'); paint();
            }));
        };
        paint();
        b.querySelector('[data-wgs="go"]').addEventListener('click', () => {
            const title = ti.value.trim(), request = rq.value.trim();
            if (!request) { rq.classList.add('wgs-bad'); setTimeout(() => rq.classList.remove('wgs-bad'), 1500); rq.focus({ preventScroll: true }); return; }
            // 過往開場（同指令去重、留 30 筆）；有標題才收藏（同名覆蓋）
            const key = request.slice(0, 40);
            const hs = _hist().filter(h => (h.request || '').slice(0, 40) !== key);
            hs.unshift({ id: 'fh_' + Date.now(), title, request, ts: Date.now() });
            _lsSet(HIST_KEY, JSON.stringify(hs.slice(0, 30)), '過往開場紀錄');
            if (title) { const ps = _presets().filter(p => p && p.title !== title); ps.unshift({ title, request, savedAt: Date.now() }); _lsSet(GEN_PRESETS_KEY, JSON.stringify(ps), '收藏的開場白'); }
            localStorage.removeItem('vn_active_wb_packs');
            localStorage.removeItem('vn_current_world_id');
            // 自由劇情不屬於任何一本書，但一樣是一條新故事線 → 這裡就生 id
            try { G('VN_Core')?.newStoryId?.(title || '自由劇情', ''); } catch (e) {}
            C.close();
            G('AureliaControlCenter')?.showVnPanel?.();
            setTimeout(() => {
                const P = G('VN_PLAYER') || G('VN_Core');
                if (P && P.runFreeDive) P.runFreeDive({ title, request }); else console.warn('[藏書] 生成器還沒就緒，這次自由劇情沒跑起來');
            }, 0);
        });
        setTimeout(() => rq.focus({ preventScroll: true }), 60);   // 頁剛換上：別把外層一起捲歪
    }

    // ══════════════════════════════════════════════════════════════
    // 🖋 撰寫新書：一段描述（可加勾世界書條目）→ 世界描述、追蹤欄位、條件規則、封面
    // ══════════════════════════════════════════════════════════════
    async function _askAI(msg) {
        try {
            const E = G('OS_API_ENGINE');
            if (E && typeof E.generateText === 'function') return await E.generateText('general_assistant', msg, { task: 'world_gen' });
            console.warn('[藏書] 尚未掛載獨立 API 引擎 (OS_API_ENGINE)。'); return null;
        } catch (e) { console.error('[藏書] API 崩潰:', e); return null; }
    }
    async function createCustomWorld(keyword, lorebookContext) {
        if (!keyword && !lorebookContext) return null;
        const loreBlock = lorebookContext ? `\n\n以下是已知的世界書資料，請參考融入設計：\n${lorebookContext.slice(0, 2000)}` : '';
        // 1. 世界觀描述
        const promptMsg = keyword
            ? `請根據關鍵字「${keyword}」設計一個視差宇宙的RPG世界。${loreBlock}\n請直接輸出一段50字以內的精簡描述，不要任何多餘的對話或格式。`
            : `請根據以下世界書資料，用50字以內總結這個世界的氛圍與背景，直接輸出描述，不要任何格式：${loreBlock}`;
        const desc = await _askAI(promptMsg) || `這是一個由「${keyword || '世界書'}」構成的奇妙世界，充滿未知的挑戰與機遇。`;
        // 2. 追蹤欄位（AVS 變數包）＋條件規則
        let autoPackId = null, worldId = null;
        try {
            const varPrompt = `根據這個世界觀：「${desc}」${loreBlock}
請列出 5～8 個在這個世界跑團時最值得追蹤的數值變數，每行一個，格式為「變數名 = 預設值」。
規則：
- 變數名用英文或中文都可以，簡短清楚
- 預設值只能是數字或帶引號的字串
- 不要任何說明文字，主體只輸出清單

範例格式：
hp = 100
gold = 0
好感度 = 0
status = "正常"`;
            const presets = G('OS_AVS').furnacePresets;
            const { body: varRaw, styles } = presets.split(await _askAI(varPrompt + '\n\n' + presets.prompt));
            const variables = [];
            varRaw.split('\n').forEach(line => {
                const m = line.trim().match(/^([^\s=]+)\s*=\s*(.+)$/);
                if (!m) return;
                const name = m[1].trim();
                if (name) variables.push({ name, defaultValue: m[2].trim().replace(/^["']|["']$/g, '') });
            });
            const DB = G('OS_DB');
            if (variables.length > 0 && DB?.saveVarPack) {
                autoPackId = 'pack_' + Date.now();
                worldId = 'custom_' + Date.now();   // 規則和書用同一個 id
                await DB.saveVarPack({ id: autoPackId, name: keyword || '自訂世界', notes: `由 AI 根據《${keyword || '世界書條目'}》世界觀自動生成`, variables });
                presets.replace([autoPackId], styles);
                const R = G('OS_AVS_RULES');
                if (R?.generateRulesForWorld) {
                    await R.generateRulesForWorld({
                        worldId, worldTitle: keyword || '自訂世界',
                        worldDesc: desc.replace(/<[^>]*>/g, '').trim() + (loreBlock ? loreBlock.slice(0, 500) : ''),
                        variables,
                        callApi: (k, m) => G('OS_API_ENGINE')?.generateText?.(k, m, { task: 'avs_design' }),   // 帶 task 才進得了任務分流和假回覆
                    });
                }
            }
        } catch (e) { console.warn('[AVS] 自動建立變數包失敗（不影響建世界）:', e); }
        // 3. 封面
        let coverUrl = '';
        const IM = G('OS_IMAGE_MANAGER');
        if (IM && typeof IM.generateItem === 'function') {
            try { coverUrl = await IM.generateItem(`book cover, ${keyword}, cinematic lighting, highly detailed, masterpiece, no text`, { width: 512, height: 768, use: 'item' }); }
            catch (e) { console.warn('書封生成失敗', e); }
        }
        const worldTitle = keyword || desc.slice(0, 12).replace(/[，。！？\s]/g, '') || '自訂世界';
        const newWorld = {
            id: worldId || ('custom_' + Date.now()), title: worldTitle, icon: 'fa-book',
            desc: desc.replace(/<[^>]*>/g, '').trim(), danger: Math.floor(Math.random() * 5) + 3,
            cover: coverUrl || 'https://files.catbox.moe/3ub4va.png', custom: true, autoPackId,
        };
        const list = G('AURELIA_CUSTOM_WORLDS') || [];
        list.push(newWorld);
        win.AURELIA_CUSTOM_WORLDS = window.AURELIA_CUSTOM_WORLDS = list;
        _persistWorlds();
        G('VoidTerminal')?.playSequence?.(`[Char|瀅瀅|smile|「寫好了！這本《${worldTitle}》絕對是我本月的得意之作，快打開看看吧${autoPackId ? '，變數包也幫你備好了！' : '！'}」]`);
        return newWorld;
    }

    function openWrite() {
        const b = _page({
            cls: 'wgs-form',
            hero: _hero('藏書', '撰寫新書', '描述你想前往的世界，瀅瀅照著寫一本放上書架'),
            panel: '<div class="wgs-fixed"><input class="wg-input" data-wgs-kw maxlength="60" placeholder="想去什麼樣的世界"></div>' +
                   '<div class="wg-section-head wgs-gap"><span class="wg-section-title">參考世界書條目</span><span class="wg-section-note">勾了的內容會給 AI 當設定參考</span></div>' +
                   '<div class="wgs-list" data-wgs-wb><div class="wgt-empty">讀取中…</div></div>',
            foot: _go('寫這本書', 'go'),
        });
        if (!b) return;
        const kw = b.querySelector('[data-wgs-kw]'), box = b.querySelector('[data-wgs-wb]');
        let entries = [];
        (async () => {
            try { entries = (await G('OS_DB')?.getAllWorldbookEntries?.()) || []; } catch (e) { entries = null; }
            if (!box.isConnected) return;
            if (entries === null) { box.innerHTML = '<div class="wgt-empty">世界書讀不出來</div>'; return; }
            box.innerHTML = entries.length ? entries.map((e, i) =>
                '<label class="wgs-row wgs-check"><input type="checkbox" data-e="' + i + '"><span class="wgs-row-main"><b>' + _esc(e.title || '未命名') + '</b>' +
                (e.keys ? '<small>' + _esc(String(e.keys).slice(0, 30)) + '</small>' : '') + '</span></label>').join('')
                : '<div class="wgt-empty">世界書目前沒有條目</div>';
        })();
        const go = b.querySelector('[data-wgs="go"]');
        const run = async () => {
            if (go.disabled) return;
            const keyword = kw.value.trim();
            const lore = Array.from(box.querySelectorAll('input[data-e]:checked')).map(cb => { const e = entries[+cb.dataset.e] || {}; return '【' + (e.title || '') + '】\n' + (e.content || ''); }).join('\n\n');
            if (!keyword && !lore) { kw.classList.add('wgs-bad'); setTimeout(() => kw.classList.remove('wgs-bad'), 1500); kw.focus({ preventScroll: true }); return; }
            go.disabled = true; go.querySelector('span').textContent = '撰寫中…';
            await createCustomWorld(keyword || lore.slice(0, 20), lore);
            if (C.body() === b) C.back();
        };
        go.addEventListener('click', run);
        kw.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) run(); });
        setTimeout(() => kw.focus({ preventScroll: true }), 60);
    }

    // ══════════════════════════════════════════════════════════════
    // 📥 匯入角色卡：解析、存書都在 os_card_import.js，這裡只給它一塊紙和返回
    // ══════════════════════════════════════════════════════════════
    function openImport() {
        const CI = G('OS_CARD_IMPORT');
        if (!CI || !CI.openImportPanel) { C.toast('匯入角色卡還沒載好，等一下再按一次'); return; }
        const b = _page({
            cls: 'wgs-form',
            hero: _hero('藏書', '匯入角色卡', '支援 SillyTavern PNG 角色卡（V1／V2／V3）；卡裡的世界書和開場白一起收進來'),
            panel: '<div class="wgs-imp" data-wgs-imp></div>',
        });
        if (!b) return;
        CI.openImportPanel({ host: b.querySelector('[data-wgs-imp]'), onDone: () => C.back() });
    }

    // ── 入口：世界門那格叫這個（w＝某一本；act＝free-story／write-book／import-card）──
    function open(ctx, o) {
        C = ctx;
        o = o || {};
        if (o.book) return o.book.isFreeScript ? openFree() : openBook(o.book);
        if (o.act === 'free-story') return openFree();
        if (o.act === 'write-book') return openWrite();
        if (o.act === 'import-card') return openImport();
    }
    // 世界門換頁、關窗時叫：卡片面板拆乾淨
    function leave() { _leaveGreet(); }

    win.OS_WG_SHELF = window.OS_WG_SHELF = { open, leave, createCustomWorld, lineSaves, activateStory, branchCurrent };
})();
