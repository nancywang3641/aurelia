// ----------------------------------------------------------------
// [檔案] os_persona.js (V5.8 - 終極穩定版：V5.0 核心通訊 + 拿鐵咖啡 UI)
// 路徑：os_phone/os/os_persona.js
// 職責：統一的人設切換與管理 (OS 層級)
// 說明：完美還原 V5.0 的 REQUEST_SWITCH_USER_PERSONA 通訊協議，確保 ST 模式切換絕對有效，並整合拿鐵主題。
// ----------------------------------------------------------------
(function() {
    console.log('[PhoneOS] 載入人設管理器 V5.8 (拿鐵咖啡色票版)...');
    const win = window.parent || window;
    const doc = win.document;

    const LS_KEY = 'os_personas';          
    const LS_CUR = 'os_persona_current';   

    // ── 當前人設快取 (還原 V5.0 結構) ──
    let CURRENT_PERSONA = { name: 'User', id: 'user_default', avatar: '', desc: '', personas: [] };
    const hostAPI = () => win.AureliaAPI.personaHost;
    const avatarVersions = new Map();

    function isStandalone() {
        try { return !(win.SillyTavern && win.SillyTavern.getContext); } 
        catch(e) { return true; }
    }

    function loadLocalPersonas() {
        try { return JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch(e) { return []; }
    }
    // 存成回 true；空間滿了回 false（AUI.lsSet 已經跳「○○沒存下來」）
    function saveLocalPersonas(list) {
        return win.AUI.lsSet(LS_KEY, JSON.stringify(list), '人設清單');
    }
    function loadCurrentId() {
        return localStorage.getItem(LS_CUR) || null;
    }
    function saveCurrentId(id) {
        return win.AUI.lsSet(LS_CUR, id, '目前用的人設');
    }

    function readPersona(id) {
        if (isStandalone()) return loadLocalPersonas().find(p => p.id === id);
        const record = hostAPI().read(id);
        if (!record) return null;
        const stamp = avatarVersions.get(id);
        record.avatar = '/thumbnail?type=persona&file=' + encodeURIComponent(id) + (stamp ? '&v=' + stamp : '');
        return record;
    }

    function getList() {
        if (isStandalone()) return loadLocalPersonas();
        return hostAPI().listIds().map(readPersona).filter(Boolean);
    }

    // 酒館原生切換、網頁版換證、編輯共用同一個通知。重讀相同資料時不重畫小人。
    function adopt(p) {
        const old = CURRENT_PERSONA;
        CURRENT_PERSONA = { ...p };
        if (!samePersona(old, p) || old.avatar !== p.avatar) {
            win.dispatchEvent(new CustomEvent('aurelia-persona-change', {
                detail: { id: p.id, previous: old.id }
            }));
        }
    }

    function syncFromST() {
        if (isStandalone()) return;
        const current = readPersona(hostAPI().currentId());
        if (current) adopt(current);
    }

    async function ready() {
        if (isStandalone()) return;
        await hostAPI().ready();
        syncFromST();
        // 酒館原生面板也能換人設，尚未打開手環時舞台就要跟著換。
        if (!win._os_persona_sync_interval) {
            win._os_persona_sync_interval = setInterval(() => { if (!document.hidden) syncFromST(); }, 1500);
        }
    }

    function samePersona(a, b) {
        return !!a && !!b && a.id === b.id && a.name === b.name && a.desc === b.desc;
    }
    const stale = '原來的人設已變更或不存在。草稿還在，請先複製需要的內容再重新開啟。';

    function notifyChange(id) {
        refreshList();
        if (id !== CURRENT_PERSONA.id) return;
        win.eventEmit?.('CHAT_CHANGED');
    }

    // 開窗與寫入都用同一個檔名，不能從目前選取項反推編輯目標。
    async function saveRecord(original, name, desc, avatar) {
        const local = isStandalone();
        const host = local ? null : hostAPI();
        let id = original?.id;
        if (!original) {
            if (getList().some(p => p.name.trim().toLowerCase() === name.toLowerCase())) {
                throw new Error('已有同名人設，請另取名稱或打開原人設編輯');
            }
            if (local) {
                const list = loadLocalPersonas();
                id = 'p_' + Date.now();
                while (list.some(p => p.id === id)) id += '_';
                list.push({ id, name, desc, avatar: '' });
                if (!saveLocalPersonas(list)) throw new Error('人設清單沒有存下來');
            } else {
                id = await host.create(name, desc);
            }
        } else {
            if (!local) {
                await ready();
                await host.requireAvatar(id);
            }
            const live = readPersona(id);
            // 部分儲存失敗時，宿主記憶體可能已先套用這份草稿。
            if (!samePersona(live, original) && !samePersona(live, original.pending)) throw new Error(stale);
            if (local) {
                const list = loadLocalPersonas();
                Object.assign(list.find(p => p.id === id), { name, desc });
                if (!saveLocalPersonas(list)) throw new Error('人設清單沒有存下來');
            } else {
                const patch = {};
                if (name !== live.name) patch.name = name;
                if (desc !== live.desc) patch.description = desc;
                if (avatar) patch.avatar = avatar;
                if (!Object.keys(patch).length && !original.pending) {
                    original.pending = { id, name, desc };
                    await host.verify([original.pending]);
                    return id;
                }
                original.pending = { id, name, desc };
                await host.edit(original.pending, patch);
                if (avatar) avatarVersions.set(id, Date.now());
            }
        }
        initCurrent();
        notifyChange(id);
        return id;
    }

    function initCurrent() {
        if (isStandalone()) {
            const list = loadLocalPersonas();
            const curId = loadCurrentId();
            let p = list.find(x => x.id === curId);
            if (!p && list.length > 0) { p = list[0]; saveCurrentId(p.id); }
            if (p) {
                adopt(p);
            } else {
                const defaultP = { id: 'p_' + Date.now(), name: 'User', desc: '這是一個預設的身分。', avatar: '' };
                saveLocalPersonas([defaultP]);
                saveCurrentId(defaultP.id);
                adopt(defaultP);
            }
        } else {
            syncFromST();
        }
    }

    let _rootContainer = null;
    // 從手環開就留在這一頁，其他入口仍蓋滿手機螢幕。關閉時搬回原容器。
    let _editEl = null;
    const _q = (s) => (_editEl ? _editEl.querySelector(s) : null);
    // 開在哪：app 所在的浮動手機 app 區 → 奧瑞亞主窗口的螢幕 → 都沒有才蓋滿整個視窗
    function _editHost() {
        const from = _rootContainer;
        const near = from && from.closest && (from.closest('.lw-jobs') || from.closest('#aps-app') || from.closest('#aurelia-phone-screen'));
        if (near) return near;
        const scr = doc.getElementById('aurelia-phone-screen');
        if (scr && scr.getClientRects().length && scr.clientWidth > 0 && scr.clientHeight > 0) return scr;
        return null;
    }

    // 酒館版多一個「世界書」分頁（os_wb_mount.js）：這段聊天讀了哪幾本書、掛上拿掉。PWA 沒有酒館的掛書，只留關於我。
    let _tab = 'me';
    function _hasWbTab() { return !isStandalone() && !!(win.OS_WB_MOUNT || window.OS_WB_MOUNT); }
    function _showTab(tab, signal) {
        if (!_rootContainer) return;
        _tab = tab === 'wb' && _hasWbTab() ? 'wb' : 'me';
        _rootContainer.querySelectorAll('.ps-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === _tab));
        const me = _rootContainer.querySelector('#ps-list-container');
        const wb = _rootContainer.querySelector('#ps-wb-container');
        if (me) me.hidden = _tab !== 'me';
        if (wb) wb.hidden = _tab !== 'wb';
        if (_tab === 'wb') return (win.OS_WB_MOUNT || window.OS_WB_MOUNT).render(wb, signal);
    }

    function renderApp(container, tab, editor, signal) {
        _rootContainer = container;
        if (_editEl && _editEl.isConnected && !container.contains(_editEl)) _editEl.remove();   // 上一次搬出去還沒搬回來的
        const head = _hasWbTab()
            ? `<div class="ps-tabs">
                    <button class="ps-tab" type="button" data-tab="me"><i class="fa-solid fa-address-card"></i> 關於我</button>
                    <button class="ps-tab" type="button" data-tab="wb"><i class="fa-solid fa-book"></i> 世界書</button>
               </div>`
            : `<div class="ps-title"><i class="fa-solid fa-address-card"></i> 關於我</div>`;
        const wait = editor ? '' : '<div class="ps-message">載入中...</div>';
        container.innerHTML = `
            <div class="ps-app" id="ps-app-root">
                <div class="ps-header">${head}</div>
                <div class="ps-body" id="ps-list-container">
                    ${wait}
                </div>
                <div class="ps-body" id="ps-wb-container" hidden></div>

                ${editor || `<!-- 編輯頁：打開時搬到整個手機螢幕上（手機上小窗改不動長設定），自帶返回鍵 -->
                <div class="ps-edit" id="ps-modal">
                    <div class="ps-edit-hd">
                        <button class="ps-edit-back" id="ps-btn-cancel" type="button" aria-label="返回"><i class="fa-solid fa-chevron-left"></i></button>
                        <div class="ps-edit-title" id="ps-modal-title">編輯設定</div>
                        <button class="ps-edit-save" id="ps-btn-save" type="button">儲存</button>
                    </div>
                    <div class="ps-edit-body">
                        <div class="ps-field">
                            <label for="ps-f-name">名稱</label>
                            <input type="text" id="ps-f-name" placeholder="輸入名稱..." />
                        </div>
                        <div class="ps-field">
                            <label>頭像</label>
                            <div class="ps-av-row">
                                <div class="ps-av-box"><i class="fa-solid fa-user"></i><img id="ps-av-preview" alt="" hidden /></div>
                                <div class="ps-av-side">
                                    <input type="text" id="ps-f-avatar" placeholder="貼圖片網址" />
                                    <div class="ps-av-btns">
                                        <button class="ps-av-btn" id="ps-av-upload" type="button"><i class="fa-solid fa-upload"></i> 本地上傳</button>
                                        <button class="ps-av-btn" id="ps-av-clear" type="button"><i class="fa-solid fa-xmark"></i> 清除</button>
                                    </div>
                                    <div class="ps-av-note" id="ps-av-note" hidden>用的是本地上傳的圖</div>
                                </div>
                            </div>
                        </div>
                        <div class="ps-field ps-field-grow">
                            <label for="ps-f-desc">背景與特徵</label>
                            <textarea id="ps-f-desc" placeholder="詳細描述你的外觀、性格與背景..."></textarea>
                        </div>
                    </div>
                </div>`}
            </div>
        `;
        _editEl = container.querySelector('#ps-modal');
        container.querySelectorAll('.ps-tab').forEach(b => b.addEventListener('click', () => _showTab(b.dataset.tab)));
        const mounted = _showTab(tab || _tab, signal);
        if (editor && _tab === 'wb') return mounted;

        if (isStandalone()) refreshList();
        else if (!editor || _tab === 'me') {
            const list = container.querySelector('#ps-list-container');
            return ready().then(() => {
                if (!signal?.aborted && _rootContainer?.contains(list)) refreshList();
            }).catch(e => {
                if (signal?.aborted || !_rootContainer?.contains(list)) return;
                list.textContent = '無法讀取酒館人設列表。';
                AUI.alert('讀取酒館人設失敗，' + e.message);
            });
        }
    }

    async function pickPersona(el) {
        const host = _rootContainer;
        if (await API.switchPersona(el.dataset.id)) host.dispatchEvent(new CustomEvent('ps-selected'));
    }

    // ── 渲染酒館專屬的同步列表 ──
    function renderSTModeList(listContainer) {
        syncFromST();
        const listToRender = getList().map(p => ({ ...p, active: p.id === CURRENT_PERSONA.id }));
        if (listToRender.length === 0) {
            listContainer.innerHTML = `<div class="ps-message">無法讀取酒館人設列表。</div>`;
            return;
        }

        listContainer.innerHTML = `
            <div class="ps-sync-info">
                <i class="fa-solid fa-link"></i> <b>已與 ST 酒館人設同步</b><br>
                <span class="ps-sync-sub">點卡片切換，點鉛筆編輯</span>
            </div>
        ` + listToRender.map(p => `
            <div class="ps-card ${p.active ? 'active' : ''}" data-id="${esc(p.id)}">
                <img class="ps-avatar" src="${esc(p.avatar)}" alt="">
                <div class="ps-info">
                    <div class="ps-name">
                        ${esc(p.name)} 
                        ${p.active ? '<i class="fa-solid fa-circle-check" title="當前使用中"></i>' : ''}
                    </div>
                    <div class="ps-desc">${esc(p.desc) || '<i>ST 原生設定檔</i>'}</div>
                </div>
                <div class="ps-actions">
                    <button type="button" class="ps-btn-edit" data-id="${esc(p.id)}" title="編輯" aria-label="編輯"><i class="fa-solid fa-pen"></i></button>
                </div>
            </div>
        `).join('');

        listContainer.querySelectorAll('.ps-card').forEach(el => {
            el.onclick = () => pickPersona(el);
            el.querySelector('.ps-btn-edit').onclick = e => {
                e.stopPropagation();
                openEditModal(el.dataset.id);
            };
        });
    }

    function refreshList() {
        const listContainer = _rootContainer?.querySelector('#ps-list-container');
        if (!listContainer) return;
        
        if (!isStandalone()) {
            renderSTModeList(listContainer);
            return;
        }

        // ── 獨立模式 ──
        const list = loadLocalPersonas();
        const curId = loadCurrentId();

        listContainer.innerHTML = list.map(p => `
            <div class="ps-card ${p.id === curId ? 'active' : ''}" data-id="${esc(p.id)}">
                ${p.avatar ? '<img class="ps-avatar" src="' + esc(p.avatar) + '" alt="">' : '<i class="ps-avatar fa-solid fa-user" aria-hidden="true"></i>'}
                <div class="ps-info">
                    <div class="ps-name">
                        ${esc(p.name)} 
                        ${p.id === curId ? '<i class="fa-solid fa-circle-check" title="當前使用中"></i>' : ''}
                    </div>
                    <div class="ps-desc">${esc(p.desc) || '<i>點擊編輯新增設定...</i>'}</div>
                </div>
                <div class="ps-actions">
                    <button class="ps-btn-edit" data-id="${esc(p.id)}" title="編輯"><i class="fa-solid fa-pen"></i></button>
                    ${list.length > 1 ? `<button class="ps-btn-del" data-id="${esc(p.id)}" title="刪除"><i class="fa-solid fa-trash"></i></button>` : ''}
                </div>
            </div>
        `).join('') + `
            <button class="ps-add-btn" id="ps-btn-add"><i class="fa-solid fa-plus"></i> 創建新人設</button>
        `;

        listContainer.querySelectorAll('.ps-card').forEach(el => {
            el.addEventListener('click', (e) => {
                if(e.target.closest('button')) return; 
                pickPersona(el);
            });
        });

        listContainer.querySelectorAll('.ps-btn-edit').forEach(el => {
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                openEditModal(el.dataset.id);
            });
        });

        listContainer.querySelectorAll('.ps-btn-del').forEach(el => {
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                deletePersona(el.dataset.id);
            });
        });

        listContainer.querySelector('#ps-btn-add').addEventListener('click', () => {
            openEditModal(null);
        });
    }

    async function deletePersona(id) {
        if (!await AUI.confirm('確定要刪除這個設定嗎？')) return;
        let list = loadLocalPersonas();
        list = list.filter(x => x.id !== id);
        if (!saveLocalPersonas(list)) return;   // 沒刪成（已經跳過提示了），清單照舊
        if (loadCurrentId() === id && list.length > 0) {
            API.switchPersona(list[0].id, null);
        } else {
            refreshList();
        }
    }

    let _editRecord = null;
    let _editingId = null;
    let _editAvatar = '';   // 頭像：網址，或本地上傳壓過的 data URL（不塞進網址那格，免得一大串編碼露在畫面上）
    let _editSnap = '';     // 打開時的樣子：返回時比對，有改過沒存就先問

    function _editNow() {
        return JSON.stringify({ n: _q('#ps-f-name').value.trim(), a: _editAvatar, d: _q('#ps-f-desc').value.trim() });
    }

    function _paintAvatar() {
        const img = _q('#ps-av-preview');
        const input = _q('#ps-f-avatar');
        const note = _q('#ps-av-note');
        const isLocal = /^data:/.test(_editAvatar);
        if (input && doc.activeElement !== input) input.value = isLocal ? '' : _editAvatar;
        if (note) note.hidden = !isLocal;
        if (img) {
            if (_editAvatar) { img.hidden = false; img.src = _editAvatar; }
            else { img.hidden = true; img.removeAttribute('src'); }
        }
    }

    function openEditModal(id) {
        if (!_editEl) return;
        const modal = _editEl;
        const wrist = modal.classList.contains('lw-editor');
        const titleEl = wrist ? _q('.pxb-ttl b') : _q('#ps-modal-title');
        const fName = _q('#ps-f-name');
        const fAvatar = _q('#ps-f-avatar');
        const fDesc = _q('#ps-f-desc');
        const img = _q('#ps-av-preview');

        const local = isStandalone();
        let p;
        if (id) {
            try { p = readPersona(id); }
            catch (e) { AUI.alert('無法讀取人設，' + e.message); return; }
            if (!p) { AUI.alert('這張人設已不存在，請重新整理清單'); return; }
        }
        _editingId = id;
        _editRecord = p;
        if (!local) {
            fAvatar.hidden = true;
            _q('#ps-av-clear').hidden = true;
            const upload = _q('#ps-av-upload');
            upload.disabled = !hostAPI().canUpload();
            if (upload.disabled) {
                if (wrist) upload.title = upload.ariaLabel = '換頭像需要酒館助手';
                else upload.textContent = '換頭像需要酒館助手';
            }
        }

        if (id) {
            titleEl.textContent = wrist ? '編輯人設' : '編輯設定';
            fName.value = p?.name || '';
            _editAvatar = p?.avatar || '';
            fDesc.value = p?.desc || '';
        } else {
            titleEl.textContent = wrist ? '新增人設' : '新增設定';
            fName.value = '';
            _editAvatar = '';
            fDesc.value = '';
        }
        fAvatar.value = '';
        _paintAvatar();
        _editSnap = _editNow();

        fAvatar.oninput = () => { _editAvatar = fAvatar.value.trim(); _paintAvatar(); };
        if (img) img.onerror = () => { img.hidden = true; };
        _q('#ps-av-upload').onclick = async () => {
            const PI = win.OS_PHONE_IMAGE || window.OS_PHONE_IMAGE;
            if (!PI || !PI.pickPhoto) { AUI.alert('這裡還不能上傳圖片'); return; }
            try {
                // 壓到長邊 400：人設清單存在瀏覽器本機，原圖塞進去很快就滿
                const url = await PI.pickPhoto({ maxSide: 400, quality: 0.85 });
                if (url && _editRecord === p && _editEl === modal) { _editAvatar = url; _paintAvatar(); }
            } catch (e) { AUI.alert('圖片讀不進來：' + (e.message || e)); }
        };
        _q('#ps-av-clear').onclick = () => { _editAvatar = ''; fAvatar.value = ''; _paintAvatar(); };
        _q('#ps-btn-save').onclick = saveModalData;
        _q('#ps-btn-cancel').onclick = async () => {
            if (_editNow() !== _editSnap && !(await AUI.confirm('還沒儲存，確定要離開嗎？'))) return;
            closeEditModal();
        };

        const host = _editHost();
        modal.classList.toggle('ps-edit-fixed', !host);
        const change = () => {
            (host || doc.body).appendChild(modal);
            modal.classList.add('show');
            if (!wrist) return;
            fDesc.scrollTop = 0;
            const detail = { id, local };
            modal.dispatchEvent(new CustomEvent('ps-edit-open', { bubbles: true, detail }));
            return detail.ready;
        };
        if (wrist) host.dispatchEvent(new CustomEvent('ps-edit-turn', { detail: { direction: 'forward', change } }));
        else change();
    }

    function closeEditModal() {
        if (!_editEl) return;
        const change = () => {
            _editEl.classList.remove('show');
            const home = _rootContainer && _rootContainer.querySelector('.ps-app');
            if (home && _editEl.parentNode !== home) home.appendChild(_editEl);
        };
        if (_editEl.matches('.lw-editor.show')) {
            _editEl.dispatchEvent(new CustomEvent('ps-edit-turn', { bubbles: true, detail: { direction: 'back', change } }));
        } else change();
        _editingId = null;
        _editRecord = null;
    }

    async function saveModalData() {
        const fName = _q('#ps-f-name').value.trim();
        const fAvatar = _editAvatar;
        const fDesc = _q('#ps-f-desc').value.trim();

        if (!fName) { AUI.alert('請至少輸入名稱！'); return; }

        if (!isStandalone()) {
            const original = _editRecord;
            const modal = _editEl;
            const save = _q('#ps-btn-save');
            if (save.disabled) return;
            const lock = busy => {
                save.disabled = busy;
                save.textContent = busy ? '儲存中…' : '儲存';
                modal.inert = busy;
            };
            lock(true);
            try {
                const avatar = /^data:image\//.test(fAvatar) ? await (await fetch(fAvatar)).blob() : undefined;
                // textarea 會把 CRLF 轉成 LF，沒動過的描述保留原始換行與空白。
                const raw = _q('#ps-f-desc').value;
                const desc = raw === original.desc.replace(/\r\n?/g, '\n') ? original.desc : raw;
                const name = _q('#ps-f-name').value === original.name ? original.name : fName;
                await saveRecord(original, name, desc, avatar);
                if (_editEl === modal && _editRecord === original) closeEditModal();
            } catch (e) {
                AUI.alert('人設沒有確認存好，' + e.message);
            } finally {
                lock(false);
            }
            return;
        }

        let list = loadLocalPersonas();

        if (_editingId) {
            const idx = list.findIndex(x => x.id === _editingId);
            if (idx > -1) {
                list[idx].name = fName;
                list[idx].avatar = fAvatar;
                list[idx].desc = fDesc;
            }
        } else {
            const newP = {
                id: 'p_' + Date.now(),
                name: fName,
                avatar: fAvatar,
                desc: fDesc
            };
            list.push(newP);
        }

        if (!saveLocalPersonas(list)) return;   // 沒存下來（頭像是本機上傳的話最容易撐爆）：編輯頁留著，打的字還在
        initCurrent();
        closeEditModal();
        refreshList();
        win.eventEmit && win.eventEmit('CHAT_CHANGED');
    }

    function esc(s) {
        return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    if (isStandalone()) initCurrent();
    else ready().catch(e => console.warn('[PhoneOS] 人設尚未就緒', e));

    const API = {
        ready, readPersona, saveRecord, getList,
        hasWorldbooks: _hasWbTab, openEditModal,
        launch: function(container, tab, editor, signal) {
            if (!container) return; 
            return renderApp(container, tab, editor, signal);
        },
        launchApp: function(container) { API.launch(container); },
        // 手環重新展開時重讀目前聊天的掛書。
        onShow: function() {
            if (_rootContainer && _tab === 'wb') return _showTab('wb');
            else if (!isStandalone()) refreshList();
        },
        
        async switchPersona(personaId) {
            if (isStandalone()) {
                const found = readPersona(personaId);
                if (!found || !saveCurrentId(personaId)) return false;
                adopt(found);
            } else {
                try {
                    await ready();
                    if (!readPersona(personaId)) throw new Error('找不到這張人設');
                    if (hostAPI().currentId() === personaId) return true;
                    win.postMessage({ type: 'REQUEST_SWITCH_USER_PERSONA', source: 'PHONE_OS', personaId }, '*');
                    // bridge 回覆只表示已觸發點擊，宿主可能還在切換。
                    for (let i = 0; i < 32 && hostAPI().currentId() !== personaId; i++) {
                        await new Promise(resolve => setTimeout(resolve, 100));
                    }
                    if (hostAPI().currentId() !== personaId) throw new Error('酒館尚未切換，請檢查酒館的人設清單');
                    syncFromST();
                } catch (e) {
                    AUI.alert('切換失敗，' + e.message);
                    return false;
                }
            }
            refreshList();
            win.eventEmit?.('CHAT_CHANGED');
            return true;
        },
        
        getCurrent: function() {
            initCurrent(); 
            return { name: CURRENT_PERSONA.name, id: CURRENT_PERSONA.id, desc: CURRENT_PERSONA.desc, description: CURRENT_PERSONA.desc, avatar: CURRENT_PERSONA.avatar };
        },
        getInfo: function() { return this.getCurrent(); },
        getName: function() { return this.getCurrent().name || 'User'; },
        // 改目前那個人設的名字（開場行李箱的吊牌用）。只有網頁版能改；酒館的名字跟著使用者角色走，回 false
        setName: function(name) {
            const n = String(name || '').trim().slice(0, 40);
            if (!n || !isStandalone()) return false;
            initCurrent();
            const list = loadLocalPersonas();
            const p = list.find(x => x.id === CURRENT_PERSONA.id);
            if (!p) return false;
            p.name = n;
            if (!saveLocalPersonas(list)) return false;
            adopt(p);
            return true;
        },
        getDesc: function() { return this.getCurrent().desc || ''; },

        // 依 id 取單一人設（給大廳 guest NPC：用「那輪玩的 persona」而非當前）。找不到回 null。
        getById: function(id) {
            if (!id) return null;
            try {
                const cur = this.getCurrent();
                if (cur && cur.id === id) return cur;   // 當前就是它 → 直接回（最快、含 desc）
            } catch (e) {}
            try {
                const found = (this.getList() || []).find(p => p && p.id === id);
                if (found) return found;
            } catch (e) {}
            return null;
        }
    };

    win.OS_PERSONA = API;
    win.OS_USER = API;
    win.WX_USER = API; 

})();