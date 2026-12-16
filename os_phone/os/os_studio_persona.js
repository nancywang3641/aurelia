// ----------------------------------------------------------------
// [檔案] os_studio_persona.js — 創作室 🧑 我的角色（人設寫作）（2026-07-16 自 os_studio.js 拆出）
// 人設與「關於我」共用同一份資料，舊世界書只作為匯入來源。
// 依賴：window.OS_STUDIO._b 橋（_sgcEsc/renderMarkdown/_studioBadReply/_wbTH/_wbToast/_studioConfirmRetry）；
//       載入順序必須在 os_studio.js 之後（index.js PHONE_FILES）。入口＝win.OS_STUDIO_MC.renderPersonaPanel(host)。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const ST = win.OS_STUDIO;
    if (!ST || !ST._b) { console.warn('[StudioMC] OS_STUDIO 橋不存在，我的角色停用'); return; }
    const _b = ST._b;
    // 核心共用工具（過橋取用；全是穩定函式引用，毋需 getter）
    const _sgcEsc = _b._sgcEsc;
    const renderMarkdown = _b.renderMarkdown;
    const _studioBadReply = _b._studioBadReply;
    const _onPwa = () => !win.SillyTavern?.getContext;
    const _wbTH = () => _onPwa() ? win.OS_WORLDBOOK?.lorebookApi : _b._wbTH();
    const _wbToast = _b._wbToast;
    const _studioConfirmRetry = _b._studioConfirmRetry;

    const MC_BOOK = '我的角色';
    let _mcView = 'list';        // list | editor
    let _mcPane = 'chat';        // editor 內：chat | preview
    let _mcMoving = false;
    let _mcWorking = null;
    let _mcChat = [];            // [{role,content}]
    let _mcLastError = null;     // 人設聊天的錯誤狀態（畫在聊天尾巴、帶重試鈕，同世界書聊天）
    let _mcPendCount = 0;        // 自上次開預覽以來 AI 動到的區塊數
    let _mcModel = localStorage.getItem('mc_model') === 'sec' ? 'sec' : 'main';
    let _mcImportPick = null;     // 匯入時選中的那個酒館人設

    // 純函式：<seg> 解析 / 區塊組裝成條目內容 / 反解析回區塊（組裝⇄反解析互為逆運算）
    function _mcParseSegs(text) {
        const out = [];
        const re = /<seg\s+label="([^"]*)"\s*>([\s\S]*?)<\/seg>/gi;
        let m;
        while ((m = re.exec(String(text || ''))) !== null) out.push({ label: (m[1] || '').trim(), content: (m[2] || '').trim() });
        return out;
    }
    function _mcAssembleContent(blocks) {
        return (blocks || []).map(b => '【' + b.label + '】\n' + (b.content || '').trim()).join('\n\n');
    }
    function _mcParseEntryContent(content) {
        const text = String(content || '').replace(/\r\n?/g, '\n');
        if (!text.trim()) return [];
        const out = [];
        let offset = 0;
        for (const head of text.matchAll(/^【([^】\n]+)】[ \t]*(?:\n|$)/gm)) {
            const part = text.slice(offset, head.index).trim();
            if (out.length) out[out.length - 1].content = part;
            else if (part) out.push({ label: '設定', content: part });
            out.push({ label: head[1].trim(), content: '' });
            offset = head.index + head[0].length;
        }
        if (!out.length) return [{ label: '設定', content: text }];
        out[out.length - 1].content = text.slice(offset).trim();
        return out;
    }

    function renderPersonaPanel(host) {
        if (!host) return win.LobbyStage.openShelfBook('persona');
        host.classList.add('swb-host');
        if (!_mcWorking && _mcView !== 'list' && _mcView !== 'import' && _mcView !== 'importopts') _mcView = 'list';
        if (_mcView === 'import') return _mcRenderImport(host);
        if (_mcView === 'importopts') return _mcRenderImportOpts(host);
        if (_mcView === 'editor') return _mcPane === 'preview' ? _mcRenderPreview(host) : _mcRenderEditorChat(host);
        return _mcRenderList(host);
    }

    async function _mcLegacyEntries() {
        const books = _wbTH();
        if (!books) return [];
        const names = books.getWorldbookNames?.() ?? books.getLorebooks?.()
            ?? win.SillyTavern?.getContext().getWorldInfoNames?.();
        if (names && !names.includes(MC_BOOK)) return [];
        const rows = books.getWorldbook ? await books.getWorldbook(MC_BOOK) : await books.getLorebookEntries(MC_BOOK);
        return rows.map(row => ({
            name: String(row.comment || row.name || '').trim(),
            desc: String(row.content || '').replace(/^【用戶人設】這是玩家本人[^\r\n]*(?:\r?\n)+/, '')
        }));
    }

    async function _mcMigrate(host, btn) {
        if (_mcMoving) return;
        _mcMoving = btn.disabled = true;
        const skipped = [];
        const records = [];
        let count = 0;
        let moving = '';
        try {
            const api = win.OS_PERSONA;
            await api.ready();
            const rows = await _mcLegacyEntries();
            if (!rows.length) throw new Error('舊書已經沒有條目');
            if (rows.some(row => !row.name)) throw new Error('舊書裡有未命名條目，請先補上名字');
            for (const { name, desc } of rows) {
                moving = name;
                btn.textContent = '搬移中 ' + (records.length + 1) + ' / ' + rows.length;
                const found = api.getList().find(p => p.name.trim().toLowerCase() === name.toLowerCase());
                if (found) {
                    skipped.push(name);
                    records.push(found);
                    continue;
                }
                const id = await api.saveRecord(null, name, desc);
                records.push({ id, name, desc });
                count++;
            }
            moving = '';
            // 前次失敗可能只留下記憶體中的同名人設，解除常駐前連同跳過的項目一起確認。
            if (_onPwa()) {
                const books = _wbTH();
                const names = books.getGlobalWorldbookNames();
                if (names.includes(MC_BOOK)) {
                    const ok = await books.rebindGlobalWorldbooks(names.filter(n => n !== MC_BOOK));
                    if (ok === false || books.getGlobalWorldbookNames().includes(MC_BOOK)) throw new Error('舊書仍在常駐書包裡');
                }
            } else {
                const hostAPI = win.AureliaAPI.personaHost;
                await hostAPI.verify(records);
                await hostAPI.unbindBook(MC_BOOK);
            }
            AUI.alert('已搬入 ' + count + ' 位，舊書保留備份。' + (skipped.length ? '\n同名跳過 ' + skipped.join('、') : ''));
            if (_mcView === 'list') _mcRenderList(host, true);
        } catch (e) {
            AUI.alert('搬家未完成' + (moving ? '（' + moving + '）' : '') + '，' + e.message
                + '\n已搬入 ' + count + ' 位，舊書及條目都保留。' + (skipped.length ? '\n同名跳過 ' + skipped.join('、') : ''));
            if (_mcView === 'list') renderPersonaPanel(host);
        } finally {
            _mcMoving = false;
        }
    }

    function _mcOpenChar(host, id) {
        if (id) {
            const original = win.OS_PERSONA.readPersona(id);
            if (!original) { AUI.alert('這張人設已不存在，請重新整理清單'); return; }
            _mcWorking = { original, name: original.name, blocks: _mcParseEntryContent(original.desc) };
        } else {
            _mcWorking = { name: '', blocks: [] };
        }
        _mcChat = []; _mcLastError = null; _mcPendCount = 0; _mcView = 'editor'; _mcPane = 'chat';
        renderPersonaPanel(host);
    }

    async function _mcRenderList(host, justMoved = false) {
        host.innerHTML = `<div class="swb-page">
            <div class="swb-bar"><div class="swb-bar-title">我的角色<span class="swb-bar-sub" id="mc-count"></span></div></div>
            <div class="swb-list mc-list" id="mc-list"><div class="swb-psub">載入中…</div></div>
            <div class="swb-footbar"><button class="swb-primary" id="mc-new"><i class="fa-solid fa-plus"></i> 新增角色</button></div>
        </div>`;
        const list = host.querySelector('#mc-list');
        const api = win.OS_PERSONA;
        try {
            await api.ready();
            if (!host.contains(list)) return;
            const currentId = api.getCurrent().id;
            const chars = api.getList();
            host.querySelector('#mc-new').onclick = () => _mcNewChooser(host);
            host.querySelector('#mc-count').textContent = ' ' + chars.length + ' 個';
            list.innerHTML = chars.map(p => {
                const active = p.id === currentId;
                const summary = String(p.desc || '').replace(/【[^】]*】/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
                return `<div class="swb-card mc-charcard" data-uid="${_sgcEsc(p.id)}">
                    <div class="swb-card-main">
                        <div class="swb-card-title">${_sgcEsc(p.name)}${active ? '<span class="mc-active-tag">使用中</span>' : ''}</div>
                        <div class="swb-card-sum">${_sgcEsc(summary) || '（空）'}</div>
                    </div>
                    <button class="mc-usebtn ${active ? 'on' : ''}" data-use="${_sgcEsc(p.id)}" ${active ? 'disabled' : ''}>${active ? '使用中' : '設為使用中'}</button>
                    <span class="swb-chev"><i class="fa-solid fa-chevron-right"></i></span>
                </div>`;
            }).join('') || '<div class="swb-psub">還沒有角色。點下面「新增角色」開始寫你的主角。</div>';
            list.querySelectorAll('.mc-charcard').forEach(card => {
                card.onclick = () => _mcOpenChar(host, card.dataset.uid);
                const btn = card.querySelector('[data-use]');
                btn.onclick = async e => {
                    e.stopPropagation();
                    btn.disabled = true;
                    if (await api.switchPersona(card.dataset.uid) && host.contains(list)) renderPersonaPanel(host);
                    else btn.disabled = false;
                };
            });
        } catch (e) {
            list.textContent = '讀取人設失敗，' + e.message;
            return;
        }
        if (justMoved) return;
        try {
            if (!(await _mcLegacyEntries()).length || !host.contains(list)) return;
            const btn = document.createElement('button');
            btn.className = 'swb-secondary';
            btn.id = 'mc-migrate';
            btn.textContent = _onPwa() ? '把舊的角色搬進網頁版人設' : '把舊的角色搬進酒館人設';
            btn.onclick = () => _mcMigrate(host, btn);
            list.prepend(btn);
        } catch (e) {
            if (host.contains(list)) AUI.alert('無法讀取舊角色，' + e.message);
        }
    }

    function _mcNewChooser(host) {
        _mcSheet(host, '新增角色 — 從哪開始？', [
            { label: '<i class="fa-solid fa-plus"></i> 創建新的（從零跟 AI 寫）', onClick: () => _mcOpenChar(host, null) },
            { label: '<i class="fa-solid fa-address-card"></i> 複製現有人設再改寫', onClick: () => { _mcView = 'import'; renderPersonaPanel(host); } }
        ]);
    }
    // 匯入頁：列出 ST 酒館人設，選一個 → AI 拆塊落進編輯器（之後可直接「對標當前世界」）
    function _mcRenderImport(host) {
        const OP = (window.parent || window).OS_PERSONA || window.OS_PERSONA;
        host.innerHTML = `<div class="swb-page">
            <div class="swb-bar"><button class="swb-iconbtn" id="mc-iback"><i class="fa-solid fa-chevron-left"></i></button><div class="swb-bar-title">複製現有人設再改寫</div></div>
            <div class="swb-list mc-list" id="mc-implist"><div class="swb-psub">讀取中…</div></div>
        </div>`;
        host.querySelector('#mc-iback').onclick = () => { _mcView = 'list'; renderPersonaPanel(host); };
        const listEl = host.querySelector('#mc-implist');
        const paint = (arr) => {
            if (!arr || !arr.length) { listEl.innerHTML = '<div class="swb-psub">目前沒有可複製的人設，或人設尚未載入。</div>'; return; }
            listEl.innerHTML = arr.map((p, i) => `<div class="swb-card mc-charcard" data-i="${i}">
                ${p.avatar ? `<img class="mc-impavatar" src="${_sgcEsc(p.avatar)}" onerror="this.classList.add('mc-impavatar-broke')">` : '<div class="mc-impavatar mc-impavatar-ph"><i class="fa-solid fa-user"></i></div>'}
                <div class="swb-card-main"><div class="swb-card-title">${_sgcEsc(p.name)}</div><div class="swb-card-sum">${_sgcEsc(String(p.desc || '').replace(/\s+/g, ' ').slice(0, 40)) || 'ST 原生人設'}</div></div>
                <span class="swb-chev"><i class="fa-solid fa-chevron-right"></i></span>
            </div>`).join('');
            listEl.querySelectorAll('.mc-charcard').forEach(card => card.onclick = () => { const p = arr[parseInt(card.getAttribute('data-i'), 10)]; if (p) { _mcImportPick = p; _mcView = 'importopts'; renderPersonaPanel(host); } });
        };
        let list = [];
        try { list = (OP && OP.getList && OP.getList()) || []; } catch (e) {}
        paint(list);
        if (!list.length) setTimeout(() => { let l2 = []; try { l2 = (OP && OP.getList && OP.getList()) || []; } catch (e) {} if (_mcView === 'import') paint(l2); }, 450);
    }
    function _mcRenderImportOpts(host) {
        const p = _mcImportPick || {};
        host.innerHTML = `<div class="swb-page">
            <div class="swb-bar"><button class="swb-iconbtn" id="mc-oback"><i class="fa-solid fa-chevron-left"></i></button><div class="swb-bar-title">${_sgcEsc(p.name || '人設')}</div></div>
            <button class="mc-optbtn" id="mc-opt-world"><i class="fa-solid fa-earth-asia"></i> 對標當前世界（變這張卡的世界版）</button>
            <div class="mc-opt-or">或，照你的要求改</div>
            <textarea class="swb-field mc-optreq" id="mc-optreq" rows="3" placeholder="想怎麼改這份人設？（例：更陰沉一點、加一段職業背景）留空＝只整理分類"></textarea>
            <button class="mc-optbtn primary" id="mc-opt-refine"><i class="fa-solid fa-wand-magic-sparkles"></i> 改＋整理</button>
        </div>`;
        host.querySelector('#mc-oback').onclick = () => { _mcView = 'import'; renderPersonaPanel(host); };
        host.querySelector('#mc-opt-world').onclick = () => _mcImportToWorld(host, p);
        host.querySelector('#mc-opt-refine').onclick = () => { const req = (host.querySelector('#mc-optreq').value || '').trim(); _mcImportRefine(host, p, req); };
    }
    function _mcImportEnter(host, p, blocks, pane, nameOverride) {
        _mcWorking = { name: nameOverride != null ? nameOverride : ((p && p.name) || '我') + '（副本）', blocks };
        _mcChat = []; _mcLastError = null; _mcPendCount = blocks.length; _mcView = 'editor'; _mcPane = pane; renderPersonaPanel(host);
    }
    // 照使用者要求改寫＋整理成區塊（req 留空＝只整理）。落進編輯器預覽
    async function _mcImportRefine(host, p, req) {
        const desc = String((p && p.desc) || '').trim();
        if (!desc) { _mcImportEnter(host, p, [], 'chat'); return; }
        const api = (window.parent || window).OS_API || window.OS_API;
        if (!api || (typeof api.chatMain !== 'function' && typeof api.chatSecondary !== 'function')) {
            _wbToast('沒有可用 AI，先整段放著、可手動拆塊');
            _mcImportEnter(host, p, [{ label: '人設', content: desc, userEdited: true }], 'preview'); return;
        }
        _wbToast(req ? 'AI 改寫＋整理中…' : 'AI 整理中…');
        const task = req
            ? ('請依使用者要求改寫這份人設，並整理成區塊。沒被要求動到的部分保留原樣，別自己亂加設定。\n【使用者要求】' + req)
            : '請把這份人設整理成區塊，內容忠於原文、別自己加設定。';
        const sys = _MC_SYS + '\n\n【任務】下面是使用者現有的人設（一整段散文）。' + task + ' 結果用 <persona><seg> 輸出。\n\n【現有人設】\n' + desc;
        const messages = [{ role: 'system', content: sys }, { role: 'user', content: req || '整理成區塊。' }];
        const fallback = () => { _wbToast('先整段放著，可手動拆塊'); _mcImportEnter(host, p, [{ label: '人設', content: desc, userEdited: true }], 'preview'); };
        const done = (full) => {
            const _bad = _studioBadReply(String(full || ''));   // 錯誤頁/空/截斷 → 問重試（同創作室其他路徑）
            if (_bad.bad) { _studioConfirmRetry(_bad.reason, () => _mcImportRefine(host, p, req), fallback); return; }
            const segs = _mcParseSegs(String(full || ''));
            if (segs.length) _mcImportEnter(host, p, segs.map(s => ({ label: s.label, content: s.content, userEdited: false, aiNew: true })), 'preview');
            else { _wbToast('AI 沒整理成功，先整段放著'); _mcImportEnter(host, p, [{ label: '人設', content: desc, userEdited: true }], 'preview'); }
        };
        const errCb = (err) => _studioConfirmRetry((err && err.message) || err, () => _mcImportRefine(host, p, req), fallback);
        const useMain = _mcModel === 'main' && typeof api.chatMain === 'function';
        const callFn = useMain ? api.chatMain : (typeof api.chatSecondary === 'function' ? api.chatSecondary : api.chatMain);
        try { callFn.call(api, messages, () => {}, done, errCb, { stream: true, task: 'studio', label: '我的角色' }); } catch (e) { errCb(e); }   // 長輸出開串流防閘道504；名冊上算「創作室」
    }
    // 對標當前世界：一個 AI call 直接把現有人設改寫成這張卡世界的版本(現代→古代)，存成新變體
    async function _mcImportToWorld(host, p) {
        const desc = String((p && p.desc) || '').trim();
        if (!desc) { _wbToast('這個人設沒有描述內容，先整理一下'); _mcImportRefine(host, p, ''); return; }
        let ctx = await _mcWorldContext('card');
        let tag = '對標版';
        if (!ctx) {
            const d = await AUI.prompt('這張卡沒抓到綁定的世界書。\n用一句話描述要對標的世界（例：古風武俠）：');
            if (!d || !d.trim()) return;
            ctx = '世界觀：' + d.trim(); tag = d.trim().slice(0, 8);
        }
        const api = (window.parent || window).OS_API || window.OS_API;
        if (!api || (typeof api.chatMain !== 'function' && typeof api.chatSecondary !== 'function')) { AUI.alert('AI 不可用'); return; }
        _wbToast('AI 對標世界中…');
        const sys = _MC_SYS + '\n\n【任務】下面是使用者現有的人設（一整段散文）。請把它改寫成「貼合下面這個世界」的版本。原則：\n1. 保留核心個性／這個人是誰／與人相處的方式——性格本質不變。\n2. 外觀、說話習慣、出身背景這類「世界皮層」改寫成貼合該世界（例如現代身分改成古代身分）。\n3. ★取捨優先於硬凹：原設定裡若有「在新世界根本不存在或不合理」的東西（某些職業、物品、習慣、背景細節），就「直接捨棄那一項」，不要硬找個對應物去套。寧可這個人在新世界少幾條設定，也不要為了照搬而生出彆扭的拼湊對應。\n4. 只留／改「換了世界仍然成立」的部分；不合的就讓它消失、別硬交代它的去向。\n把結果拆成區塊用 <persona><seg> 輸出。\n\n【現有人設】\n' + desc + '\n\n' + ctx;
        const messages = [{ role: 'system', content: sys }, { role: 'user', content: '把我的人設改寫成這個世界的版本。' }];
        const done = (full) => {
            const _bad = _studioBadReply(String(full || ''));   // 錯誤頁/空/截斷 → 問重試
            if (_bad.bad) { _studioConfirmRetry(_bad.reason, () => _mcImportToWorld(host, p)); return; }
            const segs = _mcParseSegs(String(full || ''));
            if (!segs.length) { AUI.alert('AI 沒吐出區塊，再試一次'); return; }
            _mcImportEnter(host, p, segs.map(s => ({ label: s.label, content: s.content, userEdited: false, aiNew: true })), 'preview', ((p && p.name) || '我') + '（' + tag + '）');
            _wbToast('已生成世界版，按確定會存成「新的一份」、不動你原本的');
        };
        const errCb = (err) => _studioConfirmRetry((err && err.message) || err, () => _mcImportToWorld(host, p));
        const useMain = _mcModel === 'main' && typeof api.chatMain === 'function';
        const callFn = useMain ? api.chatMain : (typeof api.chatSecondary === 'function' ? api.chatSecondary : api.chatMain);
        try { callFn.call(api, messages, () => {}, done, errCb, { stream: true, task: 'studio', label: '我的角色' }); } catch (e) { errCb(e); }   // 長輸出開串流防閘道504；名冊上算「創作室」
    }

    const _MC_SYS = `你是「我的角色」人設寫作助手，幫使用者寫他自己在故事裡扮演的主角（MC/OC）。可能含成人/NSFW 設定，照常專業協助、不要拒絕、不要說教。
- 先用一兩句白話跟使用者討論。
- 要寫或改人設時，把人設拆成多個「區塊」，每個區塊用一個 <seg> 標籤包起來，整批放在 <persona>…</persona> 裡：
  <persona>
  <seg label="區塊名">這個區塊的內容</seg>
  <seg label="區塊名">這個區塊的內容</seg>
  </persona>
- 區塊名你依內容自取（例如：外觀、個性、說話習慣、背景、喜好、討厭的事物…），需要幾塊就給幾塊。
- 同一個「區塊名」代表同一塊；使用者只想改某一塊時，就只重出那一塊（同名會覆蓋舊的）。
- 只輸出你的對話與 <persona> 區塊，不要解釋格式本身。`;

    // 把 AI 吐的 segs 合進 _mcWorking.blocks：同名覆蓋，但使用者手改過(userEdited)的不蓋；回傳這輪動到幾塊
    function _mcMergeSegs(segs) {
        let touched = 0;
        (segs || []).forEach(s => {
            const ex = _mcWorking.blocks.find(b => b.label === s.label);
            if (!ex) { _mcWorking.blocks.push({ label: s.label, content: s.content, userEdited: false, aiNew: true }); touched++; }
            else if (!ex.userEdited) { ex.content = s.content; ex.aiNew = true; touched++; }
        });
        return touched;
    }
    function _mcRenderEditorChat(host) {
        const nm = _mcWorking.name || '新角色';
        host.innerHTML = `<div class="swb-page">
            <div class="swb-bar">
                <button class="swb-iconbtn" id="mc-back"><i class="fa-solid fa-chevron-left"></i></button>
                <div class="swb-bar-title">${_sgcEsc(nm)}</div>
                <button class="swb-iconbtn" id="mc-toworld" title="對標某個世界，把人設換皮成那個世界的版本"><i class="fa-solid fa-earth-asia"></i></button>
            </div>
            <div class="mc-chat" id="mc-chat"></div>
            <div class="mc-pendbar" id="mc-pendbar"></div>
            <div class="mc-inputrow">
                <textarea class="swb-field mc-input" id="mc-msg" rows="2" placeholder="${_mcWorking.blocks.length ? '想再加或修改哪裡，直接跟 AI 說…' : '跟 AI 說你的主角是什麼樣的人…'}"></textarea>
                <button class="swb-primary" id="mc-send">送出</button>
            </div>
        </div>`;
        host.querySelector('#mc-back').onclick = () => { _mcView = 'list'; _mcWorking = null; renderPersonaPanel(host); };
        const input = host.querySelector('#mc-msg');
        input.value = _mcWorking.message || '';
        input.oninput = () => { _mcWorking.message = input.value; };
        host.querySelector('#mc-send').onclick = () => _mcSend(host);
        host.querySelector('#mc-toworld').onclick = () => _mcAdaptToWorld(host);
        _mcPaintChat(host);
        _mcPaintPendBar(host);
    }
    function _mcPaintChat(host) {
        const box = host.querySelector('#mc-chat'); if (!box) return;
        let html = _mcChat.map(m => {
            const body = String(m.content || '').replace(/<persona>[\s\S]*?<\/persona>/gi, '').trim();   // 先剝人設機器標記，再渲染 markdown
            return `<div class="mc-msg ${m.role === 'user' ? 'me' : 'ai'}">${renderMarkdown(body) || '…'}</div>`;
        }).join('');
        // 錯誤泡泡＋重試（API錯誤頁/空回應/截斷不進歷史，同世界書聊天）
        if (_mcLastError) html += `<div class="mc-msg ai studio-error-bubble"><div class="studio-error-msg"><i class="fa-solid fa-circle-xmark"></i> 錯誤：${String(_mcLastError).replace(/</g, '&lt;').slice(0, 200)}</div><button class="studio-retry-btn"><i class="fa-solid fa-rotate"></i> 重試</button></div>`;
        box.innerHTML = html;
        const rb = box.querySelector('.studio-retry-btn');
        if (rb) rb.onclick = () => { _mcLastError = null; _mcPaintChat(host); _mcCall(host); };
        box.scrollTop = box.scrollHeight;
    }
    function _mcPaintPendBar(host) {
        const bar = host.querySelector('#mc-pendbar'); if (!bar) return;
        if (_mcWorking.blocks.length && _mcPendCount > 0) {
            bar.innerHTML = `<button class="mc-pend" id="mc-viewprev"><i class="fa-solid fa-eye"></i> 人設更新了 · 看預覽（${_mcWorking.blocks.length}）</button>`;
            bar.querySelector('#mc-viewprev').onclick = () => { _mcPane = 'preview'; renderPersonaPanel(host); };
        } else {
            bar.innerHTML = `<button class="mc-pend ghost" id="mc-viewprev2"><i class="fa-solid fa-eye"></i> ${_mcWorking.blocks.length ? '看預覽（' + _mcWorking.blocks.length + '）' : '手動編輯'}</button>`;
            bar.querySelector('#mc-viewprev2').onclick = () => { _mcPane = 'preview'; renderPersonaPanel(host); };
        }
    }
    async function _mcSend(host) {
        const ta = host.querySelector('#mc-msg'); const msg = (ta.value || '').trim();
        if (!msg) return;
        const api = (window.parent || window).OS_API || window.OS_API;
        if (!api || (typeof api.chatSecondary !== 'function' && typeof api.chatMain !== 'function')) { AUI.alert('AI 暫時無法使用，請檢查模型設定。'); return; }
        _mcChat.push({ role: 'user', content: msg }); _mcWorking.message = ta.value = '';
        _mcLastError = null;
        _mcPaintChat(host);
        _mcCall(host);
    }
    // 真正發 API——_mcSend 與錯誤泡泡「重試」共用（用當前 _mcChat 重打、不重複塞 user 訊息）
    function _mcCall(host) {
        const session = _mcChat;   // 切分頁仍是同一輪，換了角色或書就不接上一輪的回覆
        const api = (window.parent || window).OS_API || window.OS_API;
        if (!api) return;
        const sendBtn = host.querySelector('#mc-send'); if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = '生成中…'; }
        const existing = _mcWorking.blocks.length ? ('\n\n【目前人設區塊】\n' + _mcAssembleContent(_mcWorking.blocks)) : '';
        const messages = [{ role: 'system', content: _MC_SYS + existing }].concat(_mcChat.slice(-8));
        const done = (full) => {
            if (session !== _mcChat) return;
            if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = '送出'; }
            const reply = String(full || '');
            // 驗貨（同主聊天室 7d2b629）：錯誤頁/空回應/截斷別當正常回覆收
            const _bad = _studioBadReply(reply);
            if (_bad.bad) { _mcLastError = _bad.reason; _mcPaintChat(host); return; }
            _mcLastError = null;
            _mcChat.push({ role: 'assistant', content: reply });
            _mcPendCount += _mcMergeSegs(_mcParseSegs(reply));
            _mcPaintChat(host); _mcPaintPendBar(host);
        };
        const errCb = (err) => { if (session !== _mcChat) return; if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = '送出'; } _mcLastError = (err && err.message) || String(err || '未知錯誤'); _mcPaintChat(host); };
        const useMain = _mcModel === 'main' && typeof api.chatMain === 'function';
        const callFn = useMain ? api.chatMain : (typeof api.chatSecondary === 'function' ? api.chatSecondary : api.chatMain);
        try { callFn.call(api, messages, () => {}, done, errCb, { stream: true, task: 'studio', label: '我的角色' }); } catch (e) { errCb(e); }   // 長輸出開串流防閘道504；名冊上算「創作室」
    }

    function _mcRenderPreview(host) {
        _mcPendCount = 0;
        host.innerHTML = `<div class="swb-page">
            <div class="swb-bar">
                <button class="swb-iconbtn" id="mc-pback"><i class="fa-solid fa-chevron-left"></i></button>
                <div class="swb-bar-title"><i class="fa-solid fa-eye"></i> 人設預覽<span class="swb-bar-sub">${_mcWorking.blocks.length} 個區塊</span></div>
            </div>
            <input class="swb-field mc-namefield" id="mc-name" placeholder="角色名（例：冷面男主）" value="${_sgcEsc(_mcWorking.name)}">
            <div class="mc-blocks" id="mc-blocks"></div>
            <button class="mc-addblock" id="mc-addblock"><i class="fa-solid fa-plus"></i> 自己加一個區塊</button>
            <div class="swb-footbar">
                <button class="swb-secondary" id="mc-pcancel"><i class="fa-solid fa-chevron-left"></i> 返回對話</button>
                <button class="swb-primary" id="mc-save"><i class="fa-solid fa-floppy-disk"></i> 儲存人設</button>
            </div>
        </div>`;
        host.querySelector('#mc-pback').onclick = () => { _mcPane = 'chat'; renderPersonaPanel(host); };
        host.querySelector('#mc-pcancel').onclick = () => { _mcPane = 'chat'; renderPersonaPanel(host); };
        host.querySelector('#mc-name').oninput = (e) => { _mcWorking.name = e.target.value; };
        host.querySelector('#mc-addblock').onclick = () => { _mcWorking.blocks.push({ label: '新區塊', content: '', userEdited: true, editing: true }); renderPersonaPanel(host); };
        host.querySelector('#mc-save').onclick = () => _mcWriteEntry(host);
        _mcPaintBlocks(host);
    }
    function _mcPaintBlocks(host) {
        const box = host.querySelector('#mc-blocks'); if (!box) return;
        box.innerHTML = _mcWorking.blocks.map((b, i) => b.editing ? `
            <div class="mc-block editing" data-i="${i}">
                <input class="mc-block-label" data-label="${i}" value="${_sgcEsc(b.label)}" placeholder="區塊名">
                <textarea class="mc-block-text" data-text="${i}" rows="3" placeholder="這個區塊的內容">${_sgcEsc(b.content)}</textarea>
                <div class="mc-block-editrow"><button class="swb-secondary mc-bdone" data-done="${i}"><i class="fa-solid fa-check"></i> 完成</button></div>
            </div>` : `
            <div class="mc-block" data-i="${i}">
                <div class="mc-block-head">
                    <i class="fa-solid fa-grip-vertical mc-grip"></i>
                    <span class="mc-block-name">${_sgcEsc(b.label)}${b.aiNew ? '<span class="mc-ai-dot" title="AI 更新">·</span>' : ''}</span>
                    <span class="mc-block-spacer"></span>
                    <button class="mc-iconbtn" data-edit="${i}" aria-label="編輯"><i class="fa-solid fa-pen"></i></button>
                    <button class="mc-iconbtn danger" data-del="${i}" aria-label="刪除"><i class="fa-solid fa-trash"></i></button>
                </div>
                <div class="mc-block-body">${_sgcEsc(b.content).replace(/\n/g, '<br>') || '（空）'}</div>
                <div class="mc-block-move"><button class="mc-movebtn" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="上移"><i class="fa-solid fa-arrow-up"></i></button><button class="mc-movebtn" data-down="${i}" ${i === _mcWorking.blocks.length - 1 ? 'disabled' : ''} aria-label="下移"><i class="fa-solid fa-arrow-down"></i></button></div>
            </div>`).join('');
        box.querySelectorAll('[data-label], [data-text]').forEach(input => {
            input.oninput = () => {
                const b = _mcWorking.blocks[input.dataset.label ?? input.dataset.text];
                if (input.hasAttribute('data-label')) b.label = input.value.trim() || '未命名';
                else b.content = input.value;
                b.userEdited = true;
                b.aiNew = false;
            };
        });
        box.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { _mcWorking.blocks[+b.getAttribute('data-edit')].editing = true; renderPersonaPanel(host); });
        box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { _mcWorking.blocks.splice(+b.getAttribute('data-del'), 1); renderPersonaPanel(host); });
        box.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const i = +b.getAttribute('data-up'); const a = _mcWorking.blocks; const t = a[i - 1]; a[i - 1] = a[i]; a[i] = t; renderPersonaPanel(host); });
        box.querySelectorAll('[data-down]').forEach(b => b.onclick = () => { const i = +b.getAttribute('data-down'); const a = _mcWorking.blocks; const t = a[i + 1]; a[i + 1] = a[i]; a[i] = t; renderPersonaPanel(host); });
        box.querySelectorAll('[data-done]').forEach(b => b.onclick = () => {
            const i = +b.getAttribute('data-done');
            const lab = box.querySelector('[data-label="' + i + '"]').value.trim();
            const txt = box.querySelector('[data-text="' + i + '"]').value;
            _mcWorking.blocks[i].label = lab || '未命名'; _mcWorking.blocks[i].content = txt;
            _mcWorking.blocks[i].userEdited = true; _mcWorking.blocks[i].aiNew = false; _mcWorking.blocks[i].editing = false;
            renderPersonaPanel(host);
        });
    }
    async function _mcWriteEntry(host) {
        const draft = _mcWorking;
        const name = draft.name.trim();
        if (!name) { AUI.alert('先給角色取個名字'); return; }
        if (!draft.blocks.length) { AUI.alert('至少要有一個區塊'); return; }
        const save = host.querySelector('#mc-save');
        if (save.disabled) return;
        save.disabled = true;
        save.textContent = '儲存中…';
        const page = save.closest('.swb-page');
        page.inert = true;
        try {
            await win.OS_PERSONA.saveRecord(draft.original, name, _mcAssembleContent(draft.blocks));
            _wbToast('已儲存人設 ✓');
            if (_mcWorking === draft) {
                _mcView = 'list'; _mcWorking = null;
                renderPersonaPanel(host);
            }
        } catch (e) {
            if (e.createdPersona) {
                draft.original = e.createdPersona;
                draft.original.pending = { ...e.createdPersona };
            }
            AUI.alert('人設沒有確認存好，' + e.message);
        } finally {
            page.inert = false;
            save.disabled = false;
            save.textContent = '儲存人設';
        }
    }

    function _mcSheet(host, title, actions) {
        const ov = document.createElement('div');
        ov.className = 'swb-sheet-ov';
        ov.innerHTML = `<div class="swb-sheet"><div class="swb-sheet-title">${_sgcEsc(title)}</div></div>`;
        const sheet = ov.querySelector('.swb-sheet');
        actions.forEach(a => {
            const b = document.createElement('button');
            b.className = 'swb-sheet-btn' + (a.danger ? ' danger' : '');
            b.innerHTML = a.label;
            b.onclick = () => { ov.remove(); a.onClick && a.onClick(); };
            sheet.appendChild(b);
        });
        const cancel = document.createElement('button');
        cancel.className = 'swb-sheet-btn cancel'; cancel.textContent = '取消';
        cancel.onclick = () => ov.remove();
        sheet.appendChild(cancel);
        ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
        host.appendChild(ov);
    }
    function _mcAdaptToWorld(host) {
        if (!_mcWorking.blocks.length) { AUI.alert('先寫好一個底版人設，再對標世界'); return; }
        _mcSheet(host, '對標哪個世界？', [
            { label: '<i class="fa-solid fa-id-card"></i> 我現在這張卡的世界', onClick: () => _mcDoAdapt(host, 'card') },
            { label: '<i class="fa-solid fa-pen"></i> 我自己描述一個世界', onClick: async () => { const desc = await AUI.prompt('用一句話描述世界觀（例：古風武俠／賽博龐克…）'); if (desc && desc.trim()) _mcDoAdapt(host, 'desc', desc.trim()); } }
        ]);
    }
    async function _mcWorldContext(mode, desc) {
        if (mode === 'desc') return '世界觀：' + desc;
        const TH = _wbTH();
        try {
            const names = new Set();
            try { const cw = TH.getCharWorldbookNames && TH.getCharWorldbookNames('current'); if (cw) { if (cw.primary) names.add(cw.primary); (cw.additional || []).forEach(n => names.add(n)); } } catch (e) {}
            try { const chat = TH.getChatWorldbookName && TH.getChatWorldbookName('current'); if (chat) names.add(chat); } catch (e) {}
            // 網頁版沒有「卡綁的書」：這本故事掛的書包就是那張卡的世界
            if (_onPwa()) { try { ((win.OS_WORLDBOOK && win.OS_WORLDBOOK.getActivePacks && win.OS_WORLDBOOK.getActivePacks()) || []).forEach(n => names.add(n)); } catch (e) {} }
            names.delete(MC_BOOK);
            if (!names.size) return null;
            const parts = [];
            for (const name of names) {
                const entries = await TH.getLorebookEntries(name) || [];
                const txt = entries.filter(e => e.enabled !== false).map(e => '【' + (e.comment || '') + '】' + (e.content || '')).join('\n');
                if (txt) parts.push(txt);
            }
            const all = parts.join('\n').slice(0, 4000);
            return all ? ('目標世界設定：\n' + all) : null;
        } catch (e) { return null; }
    }
    async function _mcDoAdapt(host, mode, desc) {
        const ctx = await _mcWorldContext(mode, desc);
        if (!ctx) { AUI.alert('拿不到世界資料（這張卡可能沒綁世界書）。改用「我自己描述一個世界」。'); return; }
        const api = (window.parent || window).OS_API || window.OS_API;
        if (!api || (typeof api.chatMain !== 'function' && typeof api.chatSecondary !== 'function')) { AUI.alert('AI 不可用'); return; }
        _wbToast('AI 換皮中…');
        const sys = _MC_SYS + '\n\n【對標世界】使用者要把現有人設改成貼合下面這個世界。請「保留人設的核心個性／這個人是誰」，只把外觀、說話習慣、背景這類「世界皮層」改寫成貼合該世界；不要改掉性格本質。一樣用 <persona><seg> 輸出全部區塊。\n\n【現有人設】\n' + _mcAssembleContent(_mcWorking.blocks) + '\n\n' + ctx;
        const messages = [{ role: 'system', content: sys }, { role: 'user', content: '把我的人設對標到這個世界，重寫全部區塊。' }];
        const done = (full) => {
            const _bad = _studioBadReply(String(full || ''));   // 錯誤頁/空/截斷 → 問重試
            if (_bad.bad) { _studioConfirmRetry(_bad.reason, () => _mcDoAdapt(host, mode, desc)); return; }
            const segs = _mcParseSegs(String(full || ''));
            if (!segs.length) { AUI.alert('AI 沒吐出區塊，再試一次'); return; }
            const base = _mcWorking.name || '我';
            const tag = mode === 'desc' ? desc : '對標版';
            _mcWorking = { name: base + '（' + tag.slice(0, 8) + '）', blocks: segs.map(s => ({ label: s.label, content: s.content, userEdited: false, aiNew: true })) };
            _mcChat = []; _mcLastError = null; _mcPendCount = segs.length; _mcPane = 'preview';
            renderPersonaPanel(host);
            _wbToast('已生成變體，檢查後按確定寫入');
        };
        const errCb = (err) => _studioConfirmRetry((err && err.message) || err, () => _mcDoAdapt(host, mode, desc));
        const useMain = _mcModel === 'main' && typeof api.chatMain === 'function';
        const callFn = useMain ? api.chatMain : (typeof api.chatSecondary === 'function' ? api.chatSecondary : api.chatMain);
        try { callFn.call(api, messages, () => {}, done, errCb, { stream: true, task: 'studio', label: '我的角色' }); } catch (e) { errCb(e); }   // 長輸出開串流防閘道504；名冊上算「創作室」
    }

    // 舊的無參數入口仍開同一扇書櫃。
    win.OS_STUDIO_MC = { renderPersonaPanel };
})();
