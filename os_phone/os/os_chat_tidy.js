// 酒館版聊天存檔。藏書和設置共用一個視圖，名稱只寫入奧瑞亞。
(function () {
    'use strict';
    const win = window.parent || window;
    const doc = win.document || document;
    const IMG_STORES = ['bg_cache', 'avatar_cache', 'item_cache', 'scene_cache', 'sprite_cache'];
    const SHORT_MAX = 10;                       // 幾樓以下算「很短」
    const KEEP_WORLDS = { '': 1, 'lobby_default': 1, '__lobby__': 1 };   // 不屬於任何酒館聊天的圖，永遠不當遺留

    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    // 跟 VN_Cache.deleteByWorld、OS_STORY_TOOLS.getChatId 同一種正規化：只留檔名、去副檔名、空白換底線
    const norm = w => !w ? '' : String(w).split(/[\\/]/).pop().replace(/\.jsonl?$/i, '').trim().replace(/\s+/g, '_');
    const stCtx = () => { try { return win.SillyTavern && win.SillyTavern.getContext && win.SillyTavern.getContext() || null; } catch (e) { return null; } };
    const AUI = () => win.AUI || window.AUI;
    function available() { const c = stCtx(); return !win.OS_API?.isStandalone?.() && !!(c && typeof c.getRequestHeaders === 'function' && Array.isArray(c.characters)); }

    async function stPost(path, body) {
        const ctx = stCtx();
        const f = win.fetch || fetch;
        const resp = await f(path, { method: 'POST', headers: ctx.getRequestHeaders(), body: JSON.stringify(body) });
        if (!resp.ok) throw new Error(path + ' ' + resp.status);
        return resp.json();
    }

    // ── 把最後一樓的原文變成人看得懂的一句 ──
    // 酒館給的是最後一樓的尾巴，通常整段都是狀態欄與選項的標籤。標籤拿掉、狀態欄整塊丟掉，剩下的才是句子。
    function readable(raw) {
        let t = String(raw || '');
        t = t.replace(/<os_status>[\s\S]*?(<\/os_status>|$)/gi, ' ')
             .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
             .replace(/<\/?[a-zA-Z][^>]*>/g, ' ')
             .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
        t = t.replace(/^[.…\s]+/, '');
        return t.length > 120 ? t.slice(0, 120) + '…' : t;
    }
    // 酒館的聊天檔名＝「卡名 - 2026-09-18@04h12m44s057ms」→ 拿得到開聊的那一天
    function startedAt(name) {
        const m = /(\d{4})-(\d{1,2})-(\d{1,2})\s*@\s*(\d{1,2})h\s*(\d{1,2})m/.exec(name || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : 0;
    }
    function toTime(v) {
        if (!v) return 0;
        if (typeof v === 'number') return v;
        const d = Date.parse(v); if (!isNaN(d)) return d;
        return startedAt(String(v));
    }
    // 畫面上不出現檔名原樣：「卡名 - 2026-09-18@04h12m44s057ms」→「9/18 04:12 開的聊天」（遺留那塊沒有分區，前面帶卡名）
    function niceName(name, withCard) {
        const ts = startedAt(name);
        if (!ts) return String(name || '').replace(/_/g, ' ');
        const d = new Date(ts), p2 = n => (n < 10 ? '0' : '') + n;
        const when = dayText(ts) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ' 開始';
        const card = String(name).replace(/[\s_]*-?[\s_]*\d{4}-\d{1,2}-\d{1,2}[\s_]*@.*$/, '').replace(/_/g, ' ').trim();
        return (withCard && card) ? card + '　' + when : when;
    }
    function dayText(ts) { if (!ts) return ''; const d = new Date(ts); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }
    function sizeText(v) {
        if (typeof v === 'string' && v) return v;
        const n = +v || 0; if (!n) return '';
        return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
    }

    const db = () => win.OS_DB || window.OS_DB;
    const cache = () => win.VN_Cache || window.VN_Cache;
    const current = ctx => String(ctx.getCurrentChatId?.() || ctx.chatId || '').replace(/\.jsonl?$/i, '');
    const metaOf = async key => await db().getAppData('chat_saves', 'card', key) || {};
    const saveMeta = (key, value) => db().saveAppData('chat_saves', 'card', value, key);
    // 兩端共用存檔分類。酒館的附加資料在 IndexedDB，讀取一律等 current()。
    const lines = [
        { id: 'main', name: '主線', tag: '線:主線' },
        { id: 'raw', name: '素顏企劃', tag: '線:素顏企劃' },
        { id: 'inv', name: '警探', tag: '線:警探' }
    ];
    const lineOf = id => lines.find(l => l.id === id) || lines[0];
    const pendingText = '這份存檔尚未寫好開場，請從存檔庫重新開啟。';
    const pendingOpening = () => {
        const chat = stCtx()?.chat;
        return chat?.length === 1 && chat[0].is_system && chat[0].mes === pendingText;
    };
    async function currentLine() {
        if (win.OS_API?.isStandalone?.()) {
            const id = win.VN_Core?._currentStoryId || localStorage.getItem('vn_current_story_id');
            const index = JSON.parse(localStorage.getItem('vn_story_index') || '{}');
            return lineOf(index[id]?.line).id;
        }
        const key = norm(current(stCtx() || {}));
        return key ? lineOf((await metaOf(key)).line).id : 'main';
    }
    // null 交回原有開關；開場是取用一次的素材、序章由線的面板自己帶（經營開始就不帶），都不靠條目的燈注入。
    function matchLine(comment, id) {
        const text = String(comment || '').replace(/線\s*[:：]\s*/g, '線:');
        if (/^\[線(開場|序章)\]/.test(text.trimStart())) return false;
        if (text.includes(lineOf(id).tag)) return true;
        return lines.some(l => text.includes(l.tag)) ? false : null;
    }
    function chooseLine(source, job) {
        const card = doc.createElement('dialog');
        card.className = 'act-branch pxb-win pxb-lobby';
        card.setAttribute('aria-label', '開新線');
        card.innerHTML = `<form method="dialog">
            ${win.PxBase.title('開新線')}
            <div class="pxb-tabs">${lines.slice(1).filter(l => !job || l.id === job).map(l =>
                `<button type="button" class="pxb-tab" data-line="${l.id}">${l.name}</button>`).join('')}</div>
            <strong></strong>
            <p>主線會停在原地。新存檔只帶走現有的大總結，時間和狀態重新開始。</p>
            <div class="act-source">從「${esc(source)}」分出</div>
            <footer><button type="button" class="pxb-btn">取消</button><button type="submit" class="pxb-btn is-main">開線</button></footer>
        </form>`;
        doc.body.append(card);
        const tabs = card.querySelector('.pxb-tabs');
        const pick = id => {
            for (const b of tabs.children) {
                if (!b.dataset.line) continue;
                b.classList.toggle('is-on', b.dataset.line === id);
                b.setAttribute('aria-pressed', b.dataset.line === id);
            }
            card.querySelector('strong').textContent = id === 'raw' ? '以經理身分經營企劃' : '以調查員身分偵辦案件';
            card.querySelector('[type=submit]').value = id;
            win.PxBase.tabsPlace(tabs, true);
        };
        tabs.onclick = e => { if (e.target.dataset.line) pick(e.target.dataset.line); };
        card.querySelector('footer button').onclick = () => card.close();
        card.showModal();
        pick(job || 'raw');
        win.PxBase.mountNet(card, 71);
        return new Promise(resolve => {
            card.onclose = () => { card.remove(); resolve(card.returnValue || ''); };
        });
    }
    function rawDialog(title, body, wire) {
        const card = doc.createElement('dialog');
        card.className = 'act-branch act-raw pxb-win pxb-lobby';
        card.setAttribute('aria-label', title);
        card.innerHTML = `<form method="dialog">
            <header>${win.PxBase.title(title)}<button type="button" aria-label="關閉">×</button></header>
            ${body}</form>`;
        card.querySelector('header button').onclick = () => card.close();
        wire?.(card);
        doc.body.append(card);
        card.showModal();
        win.PxBase.mountNet(card, 71);
        return new Promise(resolve => {
            card.onclose = () => { card.remove(); resolve(card.returnValue); };
        });
    }
    async function pickSave(title, list) {
        const value = await rawDialog(title, '<div class="act-raw-list">' + list.map((row, i) => {
            const when = row.time ? new Date(row.time).toLocaleString('zh-TW', { hour12: false }) : '';
            return `<button class="act-source" value="${i}"><b>${esc(row.label)}</b>
                <small>${esc([row.origin, when].filter(Boolean).join('　'))}</small></button>`;
        }).join('') + '</div>');
        return value && list[Number(value)];
    }
    // 素顏企劃原入口保留選線。從招聘單來時只確認該職缺，後續共用開線流程。
    function rawEntry(job) { return jobEntry('raw', job); }
    function invEntry() { return jobEntry('inv', 'inv'); }
    async function jobEntry(id, job) {
        const name = lineOf(id).name;
        const web = win.OS_API.isStandalone();
        const data = web ? null : await loadAll(null, true);
        const rows = web ? win.OS_WG_SHELF.lineSaves() : data.chats.filter(c => !side(c)).map(c => ({
            chat: c, line: lineOf(c.meta.line).id, current: c.isCur && inCard(stCtx(), c.avatar),
            label: c.journal?.storyTitle || c.meta.title || niceName(c.name),
            origin: c.card, time: c.start || c.last
        }));
        const saves = rows.filter(r => r.line === id);
        const action = await rawDialog(name, `
            <strong>${name}是另一條線</strong>
            <p>${id === 'raw' ? '每個存檔都有自己的團員、課表和經營進度。' : '以調查員身分偵辦案件。主線會停在原地。'}</p>
            <button class="pxb-btn is-main" value="new">開這條線</button>
            ${saves.length ? '<button class="pxb-btn" value="switch">切到' + name + '存檔</button>' : ''}`);
        if (!action) return false;
        if (action === 'switch') {
            const row = await pickSave('切到' + name + '存檔', saves);
            if (!row) return false;
            return web ? win.OS_WG_SHELF.activateStory(row) : switchChat(row.chat);
        }
        const mains = rows.filter(r => r.line === 'main');
        if (!mains.length) {
            AUI().alert('請先開一本主線存檔，再從主線分出' + name + '。');
            return false;
        }
        const parent = mains.find(r => r.current) || await pickSave('選擇要分出的主線', mains);
        if (!parent) return false;
        if (web) {
            if (parent.current || await win.OS_WG_SHELF.activateStory(parent)) await win.OS_WG_SHELF.branchCurrent(parent, job);
        } else if (parent.current || await switchChat(parent.chat)) {
            await branch(null, data, job);
        }
        // 開線先播放第一章。只有明確選了既有存檔才接著打開經營畫面。
        return false;
    }
    win.OS_LINES = window.OS_LINES = { rawEntry, invEntry, lines, lineOf, current: currentLine, match: matchLine, choose: chooseLine, pendingOpening };

    const short = c => c.count <= SHORT_MAX;
    const side = c => !c.journal && c.meta.side;
    const begun = c => !c.journal && !c.meta.side;
    const tiny = c => begun(c) && short(c) && !c.scenes.length;
    const titleOf = c => c.journal?.storyTitle || c.meta.title || c.opening || (c.read ? c.text.slice(0, 22) || '還沒開始' : '…');
    const protectedSave = c => c.isCur || c.journal || c.meta.star || c.shared || KEEP_WORLDS[c.key];
    const imageTotal = list => list.reduce((n, c) => n + c.images, 0);
    const castOf = c => c.heads.map(e => cache().bareKeyOf(e));
    const tabs = [
        ['all', '全部', () => true],
        ...lines.map(l => [l.id, l.name, c => !side(c) && lineOf(c.meta.line).id === l.id]),
        ['begun', '開了頭', begun], ['side', '小劇場', side], ['star', '收藏', c => c.meta.star]
    ];
    const filters = {
        all: ['不限', () => true], short: ['很短', short], tiny: ['很短・沒插圖', tiny],
        nojournal: ['沒大總結', c => !c.journal], hasimg: ['有圖', c => c.images > 0]
    };

    // search 回的是末樓。只有看見卡片而且需要開頭或插畫順序時，才借原文一看。
    // 和 chapterPics 一樣，照劇本列出的順序找第一張有圖的。跨存檔一定用完整鑰匙。
    async function readOpening(c) {
        if (c.read || ((c.meta.title || c.journal?.storyTitle) && c.scenes.length < 2)) return;
        const rows = await stPost('/api/chats/get', { ch_name: c.card, avatar_url: c.avatar, file_name: c.name });
        if (!Array.isArray(rows)) { c.read = true; return; }
        const order = new Map();
        for (const r of rows) {
            if (!r.mes || r.is_system) continue;
            if (!c.opening) c.opening = readable(r.mes).slice(0, 22);
            if (c.scenes.length < 2) { if (c.opening) break; continue; }
            for (const m of String(r.mes).matchAll(/\[Scene\|([^|\]]+)[^\]]*\]|<scene>([\s\S]*?)<\/scene>/g)) {
                const id = m[1] || win.VN_Core?._parseSceneBlock?.(m[2].split('\n'))?.cacheId;
                if (id && !order.has(id)) order.set(id, order.size);
            }
        }
        const rank = e => order.get(cache().bareKeyOf(e)) ?? Infinity;
        c.scenes.sort((a, b) => rank(a) - rank(b) || (a.lastUsed || 0) - (b.lastUsed || 0));
        c.read = true;
    }

    const currentAvatar = ctx => ctx.groupId ? '' : ctx.characters[ctx.characterId]?.avatar || '';
    const inCard = (ctx, avatar) => currentAvatar(ctx) === avatar;
    // 看送出狀態（大廳會遮住停止鈕）和劇情寫作幕。酒館切卡時可能直接返回；同一張卡開新聊天則不擋，正在寫的那句會落到新的那份。
    function writing() {
        const stream = stCtx().streamingProcessor;
        const on = doc.body.dataset.generating === 'true' || doc.getElementById('mes_stop')?.style.display === 'flex' ||
            (stream && !stream.isFinished && !stream.isStopped) || win.VN_Core?._writerCurtain;
        if (on) AUI().toast('等這一句寫完再換');
        return !!on;
    }
    async function chooseCard(avatar) {
        const ctx = stCtx();
        const idx = ctx.characters.findIndex(c => c?.avatar === avatar);
        if (idx < 0) throw Error('角色卡已不在');
        if (!inCard(ctx, avatar)) {
            if (writing()) return null;
            await ctx.selectCharacterById(idx);
        }
        const next = stCtx();
        if (!inCard(next, avatar)) throw Error('角色卡沒有切換');
        return next;
    }
    function leave(st) {
        st.busy = false;
        close();
        st.opts.onPlay?.();
        win.OS_SETTINGS_WINDOW?.close();
        win.PhoneSystem?.hide();
    }
    async function switchChat(c, st) {
        const ctx = await chooseCard(c.avatar);
        if (!ctx || (st && S !== st)) return false;
        if (current(ctx) !== c.name) await ctx.openCharacterChat(c.name);
        const now = stCtx();
        if (!inCard(now, c.avatar) || current(now) !== c.name) throw Error('存檔沒有切換');
        await win.OS_WORLDGATE.syncLine();
        if (pendingOpening()) {
            const line = c.meta.line;
            const greeting = await win.OS_WORLDGATE.lineOpening(line);
            if (!greeting) {
                await AUI().alert('找不到這條線的開場指令。');
                return false;
            }
            if (await AUI().confirm('存檔已建立，開場還沒寫好。', { okText: '重寫開場' })) {
                if (st) leave(st);
                await writeOpening(c.avatar, c.name, line, greeting);
            }
            return false;
        }
        return true;
    }
    // 開場白只有還沒開始的那份用得到（主線、只有第一則）；開始跑的直接到章節選擇。
    async function play(st, c) {
        const same = current(stCtx()) === c.name;
        if (!await switchChat(c, st) || S !== st) return;
        leave(st);
        if (!same) win._pendingAutoScript = null;   // 暫存的劇本是上一份的，別在這一份裡播
        const running = lineOf(c.meta.line).id !== 'main' || stCtx().chat.length > 1;
        if (running) win.AureliaControlCenter.showVnPanel('chapter');
        else win.AureliaControlCenter.showVnPanel('story', () => {});
    }
    // 開始新聊天：先問一次，可以順便刪掉現在這份。有大總結或收藏的不給刪，跟清單同一條規矩。
    async function newChat(st) {
        const ctx = stCtx(), avatar = st.avatar || currentAvatar(ctx);
        const ch = ctx.characters.find(c => c?.avatar === avatar);
        if (!ch) { AUI().toast('先選一張角色卡'); return; }
        if (writing()) return;
        const name = inCard(ctx, avatar) ? current(ctx) : '', key = norm(name);
        let old = '', drop = '';
        if (name) {
            const known = st.data?.chats.find(c => c.key === key && c.avatar === avatar);
            const meta = await metaOf(key), summary = await db().getTavernSummary(key);
            const shown = known ? titleOf(known) : '';
            const title = shown && shown !== '…' ? shown : summary?.title || meta.title || niceName(name);
            const keep = summary || known?.journal ? '有大總結，會留在清單裡。' : meta.star ? '已收藏，會留在清單裡。' : '';
            const size = [ctx.chat.length + ' 樓', known?.images && known.images + ' 張圖'].filter(Boolean).join('、');
            old = `<p>「${esc(title)}」會留在清單裡，隨時切得回來。</p>`;
            drop = `<label class="act-drop"><input type="checkbox" ${keep ? 'disabled' : ''}><span>同時刪除現在這份
                <small>${keep || esc(size) + '和相關資料一起刪掉，無法復原。'}</small></span></label>`;
        }
        const answer = await rawDialog('開始新聊天', `<strong>${esc(ch.name || ch.avatar)}</strong>${old}${drop}
            <footer><button type="button" class="pxb-btn" data-no>取消</button><button type="submit" class="pxb-btn is-main" value="keep">開始</button></footer>`, card => {
            const box = card.querySelector('.act-drop input'), go = card.querySelector('[type=submit]');
            card.querySelector('[data-no]').onclick = () => card.close();
            if (box) box.onchange = () => { go.value = box.checked ? 'drop' : 'keep'; };
        });
        if (!answer || S !== st) return;
        // 新的那份開好、畫面也過去了才刪舊的；沒開成就不動它。
        if (await start(st, false) && answer === 'drop') dropSave(avatar, name).catch(e => {
            console.error('[OS_CHAT_TIDY]', e);
            AUI().toast('舊的那份沒刪掉，還在清單裡', { type: 'warn' });
        });
    }
    async function dropSave(avatar, name) {
        const c = (await loadAll()).chats.find(x => x.avatar === avatar && x.name === name);
        if (!c || !await removeSave(c)) throw Error('沒有刪掉 ' + name);
        AUI().toast('舊的那份刪掉了', { type: 'success' });
    }
    async function branch(st, data = st.data, job) {
        const ctx = stCtx(), from = norm(current(ctx)), avatar = currentAvatar(ctx);
        const parent = data.chats.find(c => c.key === from && c.avatar === avatar);
        if (!parent || (st?.avatar && avatar !== st.avatar) || side(parent) || lineOf(parent.meta.line).id !== 'main') {
            return AUI().toast('請先打開要分出的主線存檔');
        }
        const line = await chooseLine(parent.journal?.storyTitle || parent.meta.title || parent.opening || niceName(parent.name), job);
        if (!line || S !== st) return;
        const greeting = await win.OS_WORLDGATE.lineOpening(line);
        if (!greeting) return AUI().alert('世界書缺少「' + lineOf(line).name + '」的開場，請先補上。');
        const summary = await db().getTavernSummary(from);
        if (S !== st || !inCard(stCtx(), avatar) || norm(current(stCtx())) !== from) return;
        await start(st, false, { from, line, greeting, content: summary?.content }, data);
    }
    // 酒館用同一份預設組 quiet 的 system 指令。假回覆只取試組的封包，不進實際送出。
    async function tavernOpening(ctx, directive) {
        if (win.OS_MOCK?.on()) {
            let messages;
            const event = ctx.eventTypes.GENERATE_AFTER_DATA;
            const capture = (data, dry) => {
                if (!dry) return;
                const prompt = data.prompt ?? data.input;
                if (prompt) messages = Array.isArray(prompt) ? prompt : [{ role: 'system', content: prompt }];
            };
            ctx.eventSource.on(event, capture);
            try {
                await ctx.generate('quiet', { quiet_prompt: directive, quietToLoud: true, force_name2: true }, true);
            } finally {
                ctx.eventSource.removeListener(event, capture);
            }
            if (!messages) throw Error('酒館沒有組出開場指令');
            const reply = await win.OS_MOCK.ask({ task: 'story', label: '線開場', lineDirective: directive, messages });
            if (reply.mode === 'fake') return reply.text;
            if (reply.mode !== 'real') throw Error('這次沒有生成開場');
        }
        return ctx.generateQuietPrompt({ quietPrompt: directive, quietToLoud: true });
    }

    async function writeOpening(avatar, file, line, directive) {
        const active = () => inCard(stCtx(), avatar) && current(stCtx()) === file;
        if (!active() || !pendingOpening()) return;
        const retry = () => writeOpening(avatar, file, line, directive);
        const ui = win.VN_Generator.lineLoading(lineOf(line).name, retry);
        let text;
        try {
            text = await tavernOpening(stCtx(), directive);
            if (!active() || !pendingOpening()) return ui.done();
            const bad = win.VN_Generator.checkReply(text);
            if (bad.bad) throw Error(bad.kind === 'trunc' ? '只收到部分正文。' : bad.reason);
            await win.TavernHelper.setChatMessages([{ message_id: 0, role: 'assistant', message: text, is_hidden: false }]);
        } catch (e) {
            if (!active()) return ui.done();
            return ui.fail(e.message);
        }
        ui.done();
        if (!active()) return;
        win.VN_Core._lastRawText = text;
        win.VN_Core._startWithLoader(text, 0);
    }

    async function start(st, asSide, fork, data = st.data) {
        const ctx0 = stCtx();
        const avatar = st?.avatar || (!ctx0.groupId && ctx0.characters[ctx0.characterId]?.avatar);
        if (!avatar) { AUI().toast('先選一張角色卡'); return; }
        const topic = asSide ? (await AUI().prompt('寫一句這一場的題目', '', {
            title: '開小劇場', placeholder: '這一場的題目', okText: '開始'
        }))?.trim() : '';
        if (S !== st || (asSide && !topic)) return;
        if (topic?.startsWith('/')) { AUI().toast('請用一句話當題目，開頭不要用斜線'); return; }
        if (writing()) return;
        const ctx = await chooseCard(avatar);
        if (!ctx || S !== st) return;
        const before = current(ctx);
        if (fork && norm(before) !== fork.from) return;
        // 固定命令，絕不把題目拼成酒館指令。開好之後重新取 context 再核對。
        await ctx.executeSlashCommandsWithOptions('/newchat');
        const next = stCtx(), file = current(next), key = norm(file);
        if (!inCard(next, avatar) || !file || norm(before) === key || data?.chats.some(c => c.key === key)) {
            throw Error('沒有開到新的存檔');
        }
        const meta = { line: fork?.line || 'main', from: fork?.from || '' };
        if (topic) Object.assign(meta, { side: true, title: topic });
        await saveMeta(key, meta);
        if (fork) {
            const live = stCtx(), th = win.TavernHelper;
            if (!inCard(live, avatar) || current(live) !== file || live.chat.length > 1 || live.chat[0]?.is_user) throw Error('無法寫入開場');
            // 隱藏第 0 則會從酒館的生成歷史排除，失敗後仍可由同一則定位重寫。
            const opening = { role: 'assistant', message: pendingText, is_hidden: true };
            if (live.chat.length) await th.setChatMessages([{ message_id: 0, ...opening }]);
            else await th.createChatMessages([opening]);
            if (fork.content?.trim()) await db().saveTavernSummary(key, {
                content: fork.content, summaryCount: 1, lastId: 0, rawChatId: file, storyId: key
            });
        }
        if (current(stCtx()) !== file) return;
        await win.OS_WORLDGATE.syncLine();
        if (S !== st) return;
        if (st) leave(st);
        if (fork) return writeOpening(avatar, file, fork.line, fork.greeting);
        win.AureliaControlCenter.showVnPanel('story', () => {
            if (!topic) return;
            const live = stCtx();
            if (!inCard(live, avatar) || current(live) !== file || live.chat.length > 1 ||
                !win.StoryEntryWizard.sendOpening(topic)) {
                AUI().alert('題目已存好，但沒有送出。請回小劇場確認。');
            }
        });
        return true;
    }


    // 每個世界（＝哪條聊天生的）各有幾張圖。只看鑰匙與小帳，不讀任何一張圖。
    async function imageCounts() {
        const C = win.VN_Cache || window.VN_Cache;
        const byWorld = new Map();   // 正規化世界 → { n, raws:Set(原本的世界寫法) }
        if (!C || !C.getAllMeta) return byWorld;
        for (const store of IMG_STORES) {
            const all = await C.getAllMeta(store, { partial: true });
            for (const e of all) {
                const raw = C.worldOf(e) || '';
                const k = norm(raw);
                let rec = byWorld.get(k); if (!rec) byWorld.set(k, rec = { n: 0, raws: new Set(), scenes: [], heads: [] });
                rec.n++; rec.raws.add(raw);
                if (store === 'scene_cache' && e.hasUrl !== false) rec.scenes.push(e);
                if (store === 'avatar_cache') rec.heads.push(e);
            }
        }
        return byWorld;
    }
    async function journalIndex() {
        const map = new Map();
        // 索引失敗不可當作「都沒總結」繼續清理。
        for (const e of await db().getAllLobbySummaryIndex()) {
            const k = norm(e.chatId);
            if (k && !map.has(k)) map.set(k, e);
        }
        return map;
    }
    // view＝開著的清單：正在看的那張卡先讀、讀完先畫，其他卡在後面接著讀；換卡就插隊，關窗就停。
    async function loadAll(onStep, linesOnly = false, view) {
        const ctx = stCtx();
        const chars = (ctx.characters || []).filter(c => c && c.avatar);
        const cur = norm(current(ctx));
        const [imgs, jr] = linesOnly ? [new Map(), new Map()] : await Promise.all([imageCounts(), journalIndex()]);
        const cards = [], exist = new Set(), shared = new Set(), read = new Set(), todo = chars.slice(); let failed = 0;
        async function fill(list) {
            await Promise.all(list.map(async c => {
                c.meta ||= await metaOf(c.key);
                // 大總結先寫正文才寫日誌。舊資料或索引未寫成時仍然保護正文。
                if (!linesOnly && !c.journal) {
                    const rec = await db().getTavernSummary(c.key);
                    if (rec) c.journal = { storyTitle: rec.title };
                }
            }));
        }
        function gather() {
            const chats = cards.flatMap(card => card.chats).sort((a, b) => b.last - a.last);
            chats.forEach((c, id) => { c.id = id; c.shared = shared.has(c.key); });
            const byKey = new Map(chats.map(c => [c.key, c]));
            for (const c of chats) if (c.meta.from) c.parent = byKey.get(c.meta.from);
            return chats;
        }
        while (todo.length) {
            if (view && !view.on()) return null;
            const ch = todo.splice(Math.max(0, todo.findIndex(c => c.avatar === view?.avatar())), 1)[0];
            if (onStep) onStep(chars.length - todo.length, chars.length);
            let rows = null;
            try { rows = await stPost('/api/chats/search', { query: '', avatar_url: ch.avatar, group_id: null }); } catch (e) { rows = null; }
            if (!Array.isArray(rows)) { failed++; continue; }
            const chats = rows.map(r => {
                const name = String(r.file_name || r.file_id || '').replace(/\.jsonl?$/i, '');
                const key = norm(name); if (exist.has(key)) shared.add(key); exist.add(key);
                const j = jr.get(key) || null;
                return {
                    avatar: ch.avatar, card: ch.name, name, key, isCur: key === cur,
                    scenes: imgs.get(key)?.scenes || [], heads: imgs.get(key)?.heads || [],
                    count: +r.message_count || +r.chat_items || 0,
                    size: sizeText(r.file_size), last: toTime(r.last_mes) || startedAt(name), start: startedAt(name),
                    text: readable(r.preview_message || r.mes), journal: j,
                    images: (imgs.get(key) || { n: 0 }).n
                };
            }).filter(c => c.name).sort((a, b) => b.last - a.last);
            await fill(chats);
            if (chats.length) cards.push({ name: ch.name || ch.avatar, avatar: ch.avatar, chats });
            read.add(ch.avatar);
            if (view && todo.length && ch.avatar === view.avatar()) await view.show(() => ({ chats: gather(), cards, orphans: [], sure: false, failed: 0, lined: true, read, partial: true }));
        }
        // 群聊的聊天也算「還在」，不然它們的圖會被當成遺留
        for (const g of ctx.groups || []) {
            for (const id of [...(g?.chats || []), g?.chat_id].filter(Boolean)) {
                const k = norm(id);
                if (exist.has(k)) shared.add(k);
                exist.add(k);
            }
        }
        // 對帳：清單的檔名寫法要是跟圖庫記的對不起來（酒館改了回傳格式之類），每條聊天都會被誤判成「不在了」。
        //   ① 現在開著的這條聊天一定要在清單裡找得到（找到了＝寫法對得上，這樣就夠）
        //   ② 沒開著聊天、沒得對的時候：圖庫裡有聊天的圖，就至少要有一條對得上
        const curListed = !cur || exist.has(cur) || !!ctx.groupId;
        const proven = !!cur && exist.has(cur);
        let matched = 0, chatWorlds = 0;
        imgs.forEach((rec, k) => { if (KEEP_WORLDS[k]) return; chatWorlds++; if (exist.has(k)) matched++; });
        const lined = curListed && (proven || chatWorlds === 0 || matched > 0);
        if (cur) exist.add(cur);
        cards.sort((a, b) => b.chats.length - a.chats.length);

        const orphans = [];
        imgs.forEach((rec, k) => { if (!KEEP_WORLDS[k] && !exist.has(k)) orphans.push({ key: k, raws: Array.from(rec.raws), images: rec.n, journal: jr.get(k) || null }); });
        orphans.sort((a, b) => b.images - a.images);
        // 任何一張卡的聊天清單讀不到，就沒辦法肯定「這條聊天真的不在了」→ 這次不給清
        const sure = failed === 0 && chars.length > 0 && exist.size > 0 && lined;
        await fill(orphans);
        return { cards, chats: gather(), orphans, sure, failed, lined };
    }

    // 刪一條聊天綁的所有奧瑞亞資料（含圖）。raws＝這條聊天在圖庫裡出現過的世界寫法
    async function wipeAurelia(key, raws, journal, expected) {
        const D = win.OS_DB || window.OS_DB, C = win.VN_Cache || window.VN_Cache;
        let storyId = '', rawChatId = '';
        try { const rec = D && D.getTavernSummary ? (await D.getTavernSummary(key)) : null; if (rec) { storyId = rec.storyId || ''; rawChatId = rec.rawChatId || ''; } } catch (e) {}
        const raw = rawChatId || (raws && raws[0]) || key;
        if (D && D.deleteAllByChatId) {
            const report = await D.deleteAllByChatId(key, { storyId, vnWorld: raw, rawChatId: raw });
            if (report && (Object.values(report).some(v => String(v).startsWith('err:')) ||
                report['圖片快取'] === 'skip(無VN_Cache)' || report['圖片快取'] < expected)) throw Error('清理未完成');
        }
        else if (C && C.deleteByWorld) await C.deleteByWorld(raw);
        try { if (journal && win.OS_SUMMARY_INJECT && win.OS_SUMMARY_INJECT.invalidate) win.OS_SUMMARY_INJECT.invalidate(key); } catch (e) {}
    }

    let S = null;
    const icon = name => `<i class="fa-solid fa-${name}" aria-hidden="true"></i>`;
    const tool = (act, label, glyph, extra = '') => `<button type="button" class="act-tool" title="${label}" aria-label="${label}" data-save="${act}" ${extra}>${icon(glyph)}</button>`;

    // 清單隨藏書窗建立一次。換卡只替換右邊的 .wg-body 內容，保留頭像、搜尋與捲動位置。
    function mountShelf(box, showSaves) {
        box.classList.add('act-has-cards');
        const body = box.querySelector('.wg-body');
        const layout = doc.createElement('div');
        layout.className = 'act-layout pxb-win pxb-lobby';
        const cards = stCtx().characters.filter(c => c?.avatar)
            .sort((a, b) => (Number(b.date_last_chat) || 0) - (Number(a.date_last_chat) || 0));
        const row = (avatar, name, face) => `<button type="button" class="act-person" data-avatar="${esc(avatar)}"
            title="${esc(name)}" aria-pressed="false"><span class="act-portrait">${face}</span><span>${esc(name)}</span></button>`;
        layout.innerHTML = `<nav class="act-rail" aria-label="角色卡">
            <div class="act-caption">${icon('address-book')} 角色卡</div>
            ${cards.length >= 10 ? `<label class="act-lookup">${icon('magnifying-glass')}<input type="search" placeholder="搜尋角色卡" aria-label="搜尋角色卡"></label>` : ''}
            <div class="act-people">
                ${row('', '全部角色卡', icon('users'))}
                ${cards.map(c => row(c.avatar, c.name || c.avatar, `<img loading="lazy" alt="" src="/thumbnail?type=avatar&amp;file=${encodeURIComponent(c.avatar)}">`)).join('')}
                <span class="act-no-match">找不到角色卡</span>
            </div></nav>`;
        body.before(layout);
        layout.appendChild(body);
        const people = layout.querySelector('.act-people');
        const rows = [...people.querySelectorAll('[data-avatar]')];
        const input = layout.querySelector('.act-lookup input');
        function filterCards() {
            const term = input.value.trim().toLowerCase();
            for (const el of rows) el.classList.toggle('act-miss', !!el.dataset.avatar && !el.title.toLowerCase().includes(term));
            people.scrollTop = 0;
        }
        input?.addEventListener('input', filterCards);
        function sync(avatar = currentAvatar(stCtx())) {
            const active = rows.find(el => el.dataset.avatar === avatar);
            if (active?.classList.contains('act-miss')) {
                input.value = '';
                filterCards();
            }
            people.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
            active?.setAttribute('aria-pressed', 'true');
            active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
        people.addEventListener('click', async ev => {
            const btn = ev.target.closest('[data-avatar]');
            if (!btn || layout.inert || S?.busy || btn.getAttribute('aria-pressed') === 'true') return;
            const avatar = btn.dataset.avatar;
            // 空值只切換存檔範圍。其餘沿用開存檔的切卡和核對，酒館完成前不先改畫面。
            if (avatar) {
                layout.inert = true;
                try {
                    if (!await chooseCard(avatar)) return;
                } catch (e) {
                    AUI().toast('換角色卡沒成功，請稍後再試。', { type: 'warn' });
                    return;
                } finally {
                    layout.inert = false;
                }
                if (!layout.isConnected) return;
            }
            if (S?.opts.mount === body) {
                S.avatar = avatar;
                S.sel.clear();
                if (S.data) render(S); else waitList(S);
            } else showSaves();
            sync(avatar);
        });
        return sync;
    }

    async function open(opts = {}) {
        if (!available() || !close()) return;
        const root = doc.createElement('div'), ctx = stCtx();
        root.className = 'act-root' + (opts.mount ? ' act-inline' : '');
        root.setAttribute('role', opts.mount ? 'tabpanel' : 'dialog');
        root.setAttribute('aria-label', '聊天存檔');
        root.innerHTML = `<div class="act-win pxb-win pxb-lobby">
            ${opts.mount ? '' : `<div class="act-head">${win.PxBase.title('聊天存檔')}${tool('close', '關閉', 'xmark')}</div>`}
            <div class="act-top"><div class="act-tabs pxb-tabs"></div><div class="act-tabs act-extra pxb-tabs"></div>
                <button type="button" class="pxb-btn is-main" data-save="branch">開新線</button></div>
            <div class="act-find" hidden><input type="search" placeholder="搜尋名稱、人物或內容" aria-label="搜尋存檔">${tool('reset', '清除搜尋', 'xmark')}</div>
            <div class="act-scope"></div>
            <div class="act-body"></div>
            <div class="act-bar"></div></div>`;
        (opts.mount || doc.body).appendChild(root);
        const q = selector => root.querySelector(selector);
        const st = S = { root, q, opts, sel: new Set(), tab: 'all', filter: 'all', query: '', busy: false,
            avatar: opts.mount ? currentAvatar(ctx) : '', body: q('.act-body') };
        const px = win.PxBase;
        st.resize = new win.ResizeObserver(() => {
            px.mountNet(q('.act-win'), 71);
            root.querySelectorAll('.act-tabs').forEach(el => px.tabsPlace(el, false));
        });
        st.resize.observe(q('.act-win'));
        st.observer = new win.IntersectionObserver(entries => {
            for (const { target, isIntersecting } of entries) {
                if (isIntersecting && target.isConnected) {
                    st.queue.add(target);
                } else {
                    st.queue.delete(target);
                    target.querySelectorAll('.act-art img, .act-faces img').forEach(img => img.remove());
                    target.loaded = false;
                }
            }
            pump(st);
        }, { root: st.body });
        st.queue = new Set();
        st.active = 0;
        root.addEventListener('click', onClick);
        root.addEventListener('change', onChange);
        q('input').addEventListener('input', () => search(st));
        win.addEventListener('keydown', onKey, true);
        await reload(st);
    }
    function close(unmount = false) {
        if (!S) return true;
        const st = S;
        if (st.busy && !unmount) return false;
        S = null;
        win.removeEventListener('keydown', onKey, true);
        st.observer.disconnect();
        st.resize.disconnect();
        clearTimeout(st.searchTimer);
        st.queue.clear();
        st.root.remove();
        return true;
    }
    function onKey(ev) {
        if (ev.key !== 'Escape' || !S || doc.querySelector('.aud-mask.on, .act-branch[open]')) return;
        ev.preventDefault(); ev.stopImmediatePropagation();
        if (S.busy) return;
        if (S.sel.size) { S.sel.clear(); selection(S); }
        else if (S.opts.onBack) S.opts.onBack();
        else close();
    }
    const waitHtml = () => `<div class="act-empty act-wait">${win.AureliaSeek?.html('mid') || ''}<span>正在讀取存檔</span></div>`;
    function waitList(st) { st.body.innerHTML = newHtml(st) + waitHtml(); }
    async function reload(st) {
        const turn = st.turn = {};
        const on = () => S === st && st.turn === turn;
        // 手上有動作（改名、刪除、問話）就等它做完再換資料，免得做到一半清單變了。
        async function show(make) {
            while (on() && st.busy && !st.loading) await new Promise(r => setTimeout(r, 200));
            if (!on()) return;
            const first = !st.data;
            st.data = make();
            for (const c of st.sel) if (protectedSave(c)) st.sel.delete(c);
            render(st, !first);
        }
        st.sel.clear();
        st.data = null;
        st.loading = st.busy;   // 刪完、清完自己叫的重讀：那個動作在等我，不能反過來等它
        st.q('.act-bar').replaceChildren();
        waitList(st);
        try {
            const all = await loadAll((i, n) => {
                const note = st.body.querySelector('.act-wait span');
                if (note) note.textContent = `正在讀取存檔　${i} / ${n}`;
            }, false, { on, avatar: () => st.avatar, show });
            if (all) await show(() => all);
        } catch (e) {
            if (!on()) return;
            console.error('[OS_CHAT_TIDY]', e);
            st.body.innerHTML = '<div class="act-empty">讀不到存檔或大總結。<button class="pxb-btn" data-save="retry">重試</button></div>';
        }
    }

    // 有上限的可視區佇列。離開可視區就放掉圖；關窗、切頁後的舊結果不回填。
    function pump(st) {
        while (st === S && st.active < 4 && st.queue.size) {
            const el = st.queue.values().next().value;
            st.queue.delete(el);
            if (!el.isConnected || el.loaded || el.loading) continue;
            st.active++;
            el.loading = true;
            loadCard(el, st.data.chats[+el.dataset.id]).finally(() => {
                el.loading = false;
                st.active--;
                pump(st);
            });
        }
    }
    async function loadCard(el, c) {
        el.loaded = true;
        try { await readOpening(c); } catch (e) { c.read = true; }
        if (!el.loaded || !el.isConnected) return;
        el.querySelector('.act-name').textContent = titleOf(c);
        el.querySelector('.act-pick input')?.setAttribute('aria-label', '勾選 ' + titleOf(c));
        const C = cache();
        function place(box, url, name) {
            if (typeof url !== 'string' || !url || url.startsWith('blob:')) return false;
            const img = doc.createElement('img');
            img.alt = name; img.decoding = 'async';
            img.onerror = () => img.remove();
            img.src = url;
            box.appendChild(img);
            return true;
        }
        for (const e of c.scenes) {
            const rec = await C.getRaw('scene_cache', e.key);
            if (!el.isConnected || !el.loaded) return;
            if (place(el.querySelector('.act-art'), rec?.url, '')) break;
        }
        for (const e of c.heads.slice(0, 3)) {
            if (!el.isConnected || !el.loaded) return;
            const rec = await C.getRaw('avatar_cache', e.key);
            if (!el.isConnected || !el.loaded) return;
            place(el.querySelector('.act-faces'), C.headOf(rec), C.bareKeyOf(e));
        }
    }

    function cardHtml(c) {
        const tag = side(c) ? '小劇場' : lineOf(c.meta.line).name;
        const origin = c.meta.from && (c.parent?.journal?.storyTitle || c.parent?.meta.title || niceName(c.meta.from));
        const lock = protectedSave(c);
        const title = titleOf(c);
        const named = c.journal?.storyTitle || c.meta.title;
        const detail = [c.card, c.size, c.images + ' 張圖', ...castOf(c), c.journal?.brief || c.text].filter(Boolean).join(' · ');
        return `<article class="act-card${c.isCur ? ' act-cur' : ''}" data-id="${c.id}">
            <button type="button" class="act-play" data-save="play" title="${esc(detail)}">
                <span class="act-art">
                    ${c.isCur ? '<b class="act-current">正在玩</b>' : '<span class="act-go">切過去 ↗</span>'}
                </span>
                <span class="act-name${named ? '' : ' act-faint'}">${esc(title)}</span>
                ${origin ? `<span class="act-origin" title="${esc(origin)}">來自 ${esc(origin)}</span>` : ''}
                <span class="act-info"><span class="act-faces"></span><span>${c.count} 樓</span></span>
                <span class="act-date">${dayText(c.last)}</span>
            </button>
            <div class="act-tools">
                ${tool('rename', '改名', 'pen', c.shared ? 'disabled' : '')}
                ${tool('star', c.meta.star ? '取消收藏' : '收藏', 'star', `aria-pressed="${!!c.meta.star}" ${c.shared ? 'disabled' : ''}`)}
            </div>
            <button class="act-tag" type="button" data-save="info" aria-label="${tag}，查看詳情，${c.images} 張圖">${tag} ${icon('circle-info')}</button>
            ${lock ? '' : `<label class="act-pick"><input type="checkbox" aria-label="勾選 ${esc(title)}"></label>`}
        </article>`;
    }
    // 第一格固定是新的。分類、搜尋收窄清單時不放，免得以為新的會進那一類。
    function newHtml(st) {
        const ctx = stCtx(), ch = ctx.characters.find(c => c?.avatar === (st.avatar || currentAvatar(ctx)));
        if (!ch || !['all', 'main', 'begun'].includes(st.tab) || st.filter !== 'all' || st.query) return '';
        return `<button type="button" class="act-new" data-save="new"><span class="act-new-art">${icon('plus')}</span>
            <span class="act-name">開始新聊天</span>
            <span class="act-info"><span class="act-faces"><img alt="" src="/thumbnail?type=avatar&amp;file=${encodeURIComponent(ch.avatar)}"></span><span>${esc(ch.name || ch.avatar)}</span></span>
            <span class="act-new-note">選開場白，從頭開始</span></button>`;
    }
    function render(st, keep = false) {
        const { q, body, data: d } = st;
        st.observer.disconnect(); st.queue.clear();
        const top = keep ? body.scrollTop : 0;
        // 讀取全部存檔途中也能換卡。顯示、勾選保護都以現在這條為準。
        const cur = norm(current(stCtx()));
        for (const c of d.chats) c.isCur = c.key === cur;
        const scope = d.chats.filter(c => (!st.avatar || st.avatar === c.avatar) &&
            filters[st.filter][1](c) && (!st.query || st.matches?.has(c) || [c.card, titleOf(c), c.meta.title, c.text, c.journal?.brief, ...castOf(c)]
                .some(v => v?.toLowerCase().includes(st.query))));
        const buttons = tabs.map(([key, label, test]) =>
            `<button type="button" class="pxb-tab${key === st.tab ? ' is-on' : ''}" data-save="tab" data-tab="${key}" aria-pressed="${key === st.tab}">${label}<span>${scope.filter(test).length}</span></button>`
        );
        q('.act-tabs').innerHTML = buttons.slice(0, lines.length + 1).join('');
        q('.act-extra').innerHTML = buttons.slice(lines.length + 1).join('') + tool('search', '搜尋', 'magnifying-glass');
        st.root.querySelectorAll('.act-tabs').forEach(el => win.PxBase.tabsPlace(el, false));
        const list = scope.filter(tabs.find(t => t[0] === st.tab)[2]);
        const orphanCount = imageTotal(d.orphans);
        const picker = st.opts.mount ? '' : `<select aria-label="角色卡" data-scope="avatar">
            <option value="">全部角色卡</option>${stCtx().characters.filter(c => c?.avatar).map(c =>
                `<option value="${esc(c.avatar)}" ${c.avatar === st.avatar ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`;
        q('.act-scope').innerHTML = `${picker}<select aria-label="篩選" data-scope="filter">${Object.entries(filters).map(([key, [label]]) =>
                `<option value="${key}" ${key === st.filter ? 'selected' : ''}>${label}</option>`).join('')}</select>
            <button class="act-link" data-save="pick">全選</button>
            <button class="act-link" data-save="orphan">${d.failed || !d.lined ? '清單不全' : '遺留圖 ' + orphanCount}</button>`;
        st.groups = new Map([['visible', list]]);
        const group = (name, rows, key) => {
            if (!rows.length) return '';
            st.groups.set(key, rows);
            return `<div class="act-group"><b>${name}　${rows.length}</b><button type="button" class="act-link" data-save="sweep" data-group="${key}" ${rows.some(c => !protectedSave(c)) ? '' : 'disabled'}>${icon('broom')} 清掉這一格</button></div>` + rows.map(cardHtml).join('');
        };
        const waiting = d.partial && !(st.avatar && d.read.has(st.avatar));
        body.innerHTML = newHtml(st) + (!list.length ? (waiting ? '' : '<div class="act-empty">這裡還沒有符合的存檔</div>')
            : st.tab === 'side' ? group('小劇場', list, 'side')
            : st.tab === 'begun' || st.filter === 'tiny'
                ? group('開了頭', list.filter(c => !tiny(c)), 'begun') + group('很短・沒插圖', list.filter(tiny), 'tiny')
            : list.map(cardHtml).join('')) + (waiting ? waitHtml() : '');
        body.scrollTop = top;
        body.querySelectorAll('.act-card').forEach(el => st.observer.observe(el));
        selection(st);
    }
    function selection(st, progress) {
        const { q, sel } = st;
        if (!progress) {
            st.body.querySelectorAll('.act-pick input').forEach(cb => {
                const el = cb.closest('.act-card');
                cb.checked = sel.has(st.data.chats[+el.dataset.id]);
                el.classList.toggle('act-selected', cb.checked);
            });
            const all = st.groups.get('visible').filter(c => !protectedSave(c));
            const pick = q('[data-save="pick"]');
            pick.disabled = !all.length;
            pick.textContent = all.length && all.every(c => sel.has(c)) ? '取消全選' : '全選';
        }
        q('.act-bar').innerHTML = progress ? esc(progress) : sel.size ?
            `<b>已選 ${sel.size} 條</b><button class="pxb-btn" data-save="clear">取消</button><button class="pxb-btn is-main act-danger" data-save="delete">刪掉</button>` :
            `<button class="pxb-btn is-main" data-save="start">${icon('masks-theater')}開小劇場</button>`;
    }
    function search(st) {
        if (!st.data || st.busy) return;
        const query = st.query = st.q('input[type=search]').value.trim().toLowerCase();
        clearTimeout(st.searchTimer);
        st.matches = null;
        st.sel.clear(); render(st);
        if (!query) return;
        // 尚未捲到的開頭也搜得到，不需要下載所有原文。
        const data = st.data;
        st.searchTimer = setTimeout(async () => {
            const matches = new Set();
            for (const card of data.cards) {
                if (S !== st || data !== st.data || query !== st.query) return;
                const rows = await stPost('/api/chats/search', { query, avatar_url: card.avatar, group_id: null }).catch(() => []);
                const found = new Set(rows.map(r => norm(r.file_name || r.file_id)));
                card.chats.forEach(c => { if (found.has(c.key)) matches.add(c); });
            }
            if (S !== st || data !== st.data || query !== st.query || st.busy || st.sel.size) return;
            st.matches = matches;
            if ([...matches].some(c => !st.groups.get('visible').includes(c))) render(st, true);
        }, 350);
    }
    function onChange(ev) {
        const st = S, cb = ev.target;
        if (!st?.data || st.busy) return;
        if (cb.dataset.scope) {
            st[cb.dataset.scope] = cb.value;
            st.sel.clear(); render(st);
        } else if (cb.matches('.act-pick input')) {
            const c = st.data.chats[+cb.closest('.act-card').dataset.id];
            if (cb.checked && !protectedSave(c)) st.sel.add(c); else st.sel.delete(c);
            selection(st);
        }
    }
    async function onClick(ev) {
        const b = ev.target.closest('[data-save]'), st = S;
        if (!b || !st || st.busy) return;
        const act = b.dataset.save;
        if (act === 'close') return close();
        if (act === 'retry') return reload(st);
        if (!st.data && act !== 'new') return;
        if (act === 'tab') { st.tab = b.dataset.tab; st.sel.clear(); render(st); return; }
        if (act === 'search' || act === 'reset') {
            const box = st.q('.act-find'), input = box.firstChild;
            box.hidden = act === 'reset' || !box.hidden;
            if (box.hidden) { input.value = ''; search(st); } else input.focus();
            return;
        }
        if (act === 'clear') { st.sel.clear(); selection(st); return; }
        if (act === 'pick' || act === 'sweep') {
            const rows = st.groups.get(b.dataset.group || 'visible').filter(c => !protectedSave(c));
            const off = act === 'pick' && rows.every(c => st.sel.has(c));
            st.sel = new Set(off ? [] : rows);
            selection(st);
            if (act === 'pick') return;
        }
        const c = st.data?.chats[+b.closest('.act-card')?.dataset.id];
        if (act === 'info') {
            return AUI().alert([c.card, c.meta.from && ('來自 ' + niceName(c.meta.from)), c.journal && '有大總結', c.meta.title, castOf(c).join('、'), c.journal?.brief || c.text,
                [dayText(c.last), c.count + ' 樓', c.size, c.images + ' 張圖'].filter(Boolean).join(' · ')].filter(Boolean).join('\n'),
                { title: titleOf(c), modal: true });
        }
        st.busy = true;
        st.root.inert = true;
        try {
            if (act === 'branch') return await branch(st);
            if (act === 'orphan') return await cleanOrphans(st);
            if (act === 'delete' || act === 'sweep') return await deletePicked(st);
            if (act === 'play') return await play(st, c);
            if (act === 'new') return await newChat(st);
            if (act === 'start') return await start(st, true);
            if (act === 'star' || act === 'rename') {
                const value = await metaOf(c.key);
                if (act === 'star') value.star = !value.star;
                else {
                    const name = await AUI().prompt('改名', value.title || '', { okText: '儲存', placeholder: titleOf(c),
                        hint: c.journal?.storyTitle ? '卡面優先顯示大總結標題，改的名字也可以搜尋。' : '留空就用開頭的文字。' });
                    if (name == null || st !== S) return;
                    value.title = name.trim();
                }
                await saveMeta(c.key, value);
                c.meta = value;
                st.sel.delete(c);
                if (st === S) render(st, true);
            }
        } catch (e) {
            console.error('[OS_CHAT_TIDY]', e);
            AUI().alert('這次沒完成，請確認存檔後再試。', { type: 'warn' });
        } finally {
            st.busy = false;
            st.root.inert = false;
        }
    }


    async function cleanOrphans(st) {
        const d = st.data;
        if (!d.sure) return AUI().alert(d.failed ? '有角色卡讀不到，暫時不能清遺留圖。' : '存檔和圖庫對不上，暫時不能清遺留圖。');
        const list = d.orphans.filter(o => !protectedSave(o));
        if (!list.length) return AUI().alert(d.orphans.length ? '有收藏或大總結的遺留圖會保留。' : '沒有遺留圖。');
        const names = list.slice(0, 6).map(o => (o.meta.title || niceName(o.raws[0], true)) + '　' + o.images + ' 張');
        if (list.length > 6) names.push('還有 ' + (list.length - 6) + ' 條');
        const ok = await AUI().confirm(`這 ${list.length} 條存檔已經不在酒館了。清掉留下的 ${imageTotal(list)} 張圖和相關資料？\n\n${names.join('\n')}`, { okText: '清掉', danger: true });
        if (!ok || S !== st) return;
        // 確認期間可能換卡或還原了存檔，重新對帳。
        const fresh = await loadAll();
        if (!fresh.sure || list.some(o => !fresh.orphans.some(x => x.key === o.key && x.images === o.images && !protectedSave(x)))) {
            AUI().toast('存檔有變動，已停止清理');
            return reload(st);
        }
        let failed = 0;
        for (const [i, o] of list.entries()) {
            selection(st, `清理中　${i + 1} / ${list.length}`);
            if (norm(current(stCtx())) === o.key || (await metaOf(o.key)).star || await db().getTavernSummary(o.key)) { failed++; continue; }
            try { await wipeAurelia(o.key, o.raws, o.journal, o.images); }
            catch (e) { failed++; console.error('[OS_CHAT_TIDY]', e); }
        }
        AUI().toast(failed ? `有 ${failed} 條沒清完` : `清掉了 ${imageTotal(list)} 張圖`, { type: failed ? 'warn' : 'success' });
        await reload(st);
    }

    // 刪一份：以酒館刪除成功為準，再清奧瑞亞這邊的資料。
    async function removeSave(c) {
        if (protectedSave(c) || (await metaOf(c.key)).star || await db().getTavernSummary(c.key) || norm(current(stCtx())) === c.key) return false;
        // 名稱本身可以有句點，明確帶副檔名。
        const result = await stPost('/api/chats/delete', { chatfile: c.name + '.jsonl', avatar_url: c.avatar });
        if (!result.ok) return false;
        await wipeAurelia(c.key, [c.name], c.journal, c.images);
        return true;
    }
    async function deletePicked(st) {
        const list = [...st.sel].filter(c => !protectedSave(c));
        if (!list.length) return;
        const ok = await AUI().confirm(`刪掉這 ${list.length} 條存檔？\n連${list.length === 1 ? '這條' : '這些存檔'}的圖一起清，共 ${imageTotal(list)} 張。相關資料也會刪掉，無法復原。`,
            { okText: '刪掉', danger: true });
        if (!ok || S !== st) return;
        // 保護狀態或圖數改變，確認就失效。
        const fresh = await loadAll();
        if (list.some(c => !fresh.chats.some(x => x.name === c.name && x.avatar === c.avatar &&
            !protectedSave(x) && x.images === c.images && x.count === c.count))) {
            AUI().toast('存檔有變動，已停止刪除');
            return reload(st);
        }
        let failed = 0;
        for (const [i, c] of list.entries()) {
            selection(st, `刪除中　${i + 1} / ${list.length}`);
            try {
                if (!await removeSave(c)) failed++;
            } catch (e) { failed++; console.error('[OS_CHAT_TIDY]', e); }
        }
        if (failed) AUI().alert(`有 ${failed} 條未完成，請查看剩下的存檔和遺留圖。`, { type: 'warn' });
        else AUI().toast(`刪掉了 ${list.length} 條存檔`, { type: 'success' });
        await reload(st);
    }
    win.OS_CHAT_TIDY = { open, close, available, mountShelf, _test: { readable, norm, startedAt } };
    if (win !== window) window.OS_CHAT_TIDY = win.OS_CHAT_TIDY;
})();
