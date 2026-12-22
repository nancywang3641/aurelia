// =========================================================
// [檔案] os_phone/os/os_pc_sync.js
// 職責：手機看得到電腦的進度（只看）——書咖、素顏企劃兩個遊戲。
//   電腦（酒館）：OS_DB 的 app_data 寫進 book_cafe／raw_agency 之後，等一段時間併成一次，寄一份到托管伺服器。
//   手機（網頁版）：打開書咖櫃檯、素顏企劃時，先抓伺服器最新那份，開原本那扇窗、資料換成電腦那份（OS_DB.mirror），只能看：
//   寫入不落地、不叫模型不生圖不往外送，會改東西的按鈕變灰；不寫回手機本機、不寫回伺服器。
// 伺服器：借後院存檔那組端點 GET/POST /v1/farm/<slot>（版號、留最近十版），slot 固定 pc-sync，伺服器不用改。
//   網址與通行碼跟「伺服器代跑回覆」、自動備份同一組（aurelia_relay_cfg，照 OS_BACKUP.relayOf 整理）。
//   沒填伺服器、或開關沒開＝這支什麼都不做，兩個遊戲照舊開手機自己那份。
// 只送遊戲進度：書咖 app_data（book_cafe 的 global 那幾塊，照片不送）＋素顏企劃 save。
//   圖片（data:／blob:、很長的字串）一律剝掉；名字帶 key／token／secret／password 的欄位整個拿掉。
// 入口接法：這支排在 os_cafe.js、os_raw_agency_ui.js 後面，載入時把 OS_CAFE.openWorkshop／closeWorkshop、
//   OS_RAW_UI.launch 包一層（大廳、手機殼都是點下去那一刻才去拿這幾個函式，所以包了就生效）。
// 不常駐：電腦這邊只有寫入後那一個計時器；手機這邊打開那一下抓一次，看的時候每秒看一次窗還在不在。
// =========================================================
(function () {
    'use strict';
    const win = window.parent || window;

    const CFG_KEY = 'aurelia_pc_sync';
    const SLOT = 'pc-sync';
    const WAIT_MS = 30000;          // 存檔後等這麼久才寄（中間再存都併進同一次）
    const GAP_MS = 60000;           // 兩次寄出至少隔這麼久
    const MAX_BYTES = 3500000;      // 伺服器一般請求上限 4MB，留一點
    const APPS = { book_cafe: 1, raw_agency: 1 };
    // 書咖整個 app 的 global 那幾塊都送（手機開的是原本那扇窗，菜單、研發、人手、訪客、書單每頁讀的都要有）；
    //   照片那幾塊（菜單照片 dimg_、做菜縮時 drp_、願望照片 wimg_）不送；長清單只留最後幾筆
    const CAFE_SKIP = /^(dimg_|drp_|wimg_)/;
    const CAFE_TRIM = { visits: 80, shifts: 10 };
    const SECRET_RE = /(api_?key|token|secret|password|passwd|authorization|bearer)/i;

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const g = (n) => win[n] || window[n];
    function _isPwa() { try { const A = g('OS_API'); return !!(A && A.isStandalone && A.isStandalone()); } catch (e) { return false; } }

    // ── 設定 ──
    function cfg() {
        let o = {};
        try { o = JSON.parse(localStorage.getItem(CFG_KEY) || '{}') || {}; } catch (e) {}
        return Object.assign({ on: false, lastAt: 0, lastErr: '', lastHash: '', lastSize: 0 }, o);
    }
    function setCfg(patch) {
        const next = Object.assign(cfg(), patch || {});
        const A = g('AUI');
        const ok = A && A.lsSet ? A.lsSet(CFG_KEY, JSON.stringify(next), '手機看電腦進度的設定') : false;
        return ok === false ? null : next;
    }
    function relay() {
        const B = g('OS_BACKUP');
        if (B && B.relayOf) return B.relayOf();
        return null;
    }

    // ── 整理要送的資料 ──
    function clean(v, d) {
        d = d || 0;
        if (v == null) return v;
        if (typeof v === 'string') {
            if (/^(data|blob):/i.test(v)) return '';
            return v.length > 20000 ? '' : v;   // 很長的字串多半是圖或整份 SVG
        }
        if (typeof v !== 'object') return v;
        if (d > 12) return null;
        if (typeof Blob !== 'undefined' && v instanceof Blob) return null;
        if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return null;
        if (Array.isArray(v)) return v.map(x => clean(x, d + 1));
        const o = {};
        Object.keys(v).forEach(k => { if (!SECRET_RE.test(k)) o[k] = clean(v[k], d + 1); });
        return o;
    }
    async function collect() {
        const DB = g('OS_DB');
        if (!DB || !DB.getAppData) throw new Error('資料庫還沒載入');
        const cafe = {};
        let rows = [];
        try { rows = await DB.getAppDataByApp('book_cafe'); } catch (e) {}
        (rows || []).forEach(r => {
            if (!r || r.scope !== 'global' || CAFE_SKIP.test(r.key) || r.value == null) return;
            let v = r.value;
            const keep = CAFE_TRIM[r.key];
            if (keep && Array.isArray(v)) v = v.slice(-keep);
            if (r.key === 'staff2' && v && Array.isArray(v.diary)) v = Object.assign({}, v, { diary: v.diary.slice(-80) });
            cafe[r.key] = clean(v);
        });
        let raw = null;
        const R = g('OS_RAW');
        const id = await R.currentId();
        if (id) {
            await R.flush();
            raw = await R.readSave(id);
            if (id !== g('OS_STORY_TOOLS').getChatId()) raw = null;
        }
        const packet = { v: 1, at: Date.now(), cafe };
        if (raw) packet.raw = clean(raw);
        return packet;
    }
    async function _sha(text) {
        try {
            const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
            return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
        } catch (e) { return ''; }
    }

    // ── 電腦：寄出 ──
    let _timer = 0, _busy = null, _dirty = false, _lastPush = 0;
    function push(opt) {
        opt = opt || {};
        if (_busy) { _dirty = true; return _busy; }
        _busy = (async () => {
            const r = relay();
            if (!r) throw new Error('還沒填托管伺服器的網址與通行碼');
            const data = await collect();
            const hash = await _sha(JSON.stringify(Object.assign({}, data, { at: 0 })));
            const c = cfg();
            if (!opt.force && hash && hash === c.lastHash) return { same: true };
            const body = JSON.stringify({ state: data, force: true });
            if (body.length > MAX_BYTES) { setCfg({ lastErr: '進度太大寄不出去' }); throw new Error('進度太大寄不出去'); }
            let res, j = {};
            try {
                res = await fetch(r.url + '/v1/farm/' + SLOT, {
                    method: 'POST', headers: { 'Authorization': 'Bearer ' + r.token, 'Content-Type': 'application/json' }, body,
                    keepalive: !!opt.leaving && body.length < 60000,
                });
                j = await res.json().catch(() => ({}));
            } catch (e) { setCfg({ lastErr: '連不上托管伺服器' }); throw new Error('連不上托管伺服器'); }
            if (!res.ok) {
                const msg = res.status === 401 ? '通行碼不對' : (j.error || ('伺服器回了 ' + res.status));
                setCfg({ lastErr: msg });
                throw new Error(msg);
            }
            _lastPush = Date.now();
            setCfg({ lastAt: _lastPush, lastHash: hash, lastErr: '', lastSize: body.length });
            _paintAll();
            return { ok: true, rev: j.rev, size: body.length };
        })().finally(() => {
            _busy = null;
            if (_dirty) { _dirty = false; _schedule(); }
        });
        return _busy;
    }
    function _sending() { return !_isPwa() && cfg().on && !!relay(); }
    function _schedule() {
        if (_timer || !_sending()) return;
        const wait = Math.max(WAIT_MS, _lastPush + GAP_MS - Date.now());
        _timer = setTimeout(() => { _timer = 0; push().catch(e => console.warn('[PC_SYNC] 寄進度沒成功：', e.message)); }, wait);
    }
    function _onWrite(ids) {
        if (!(ids || []).some(id => APPS[id])) return;
        if (!_sending()) return;
        if (_busy) { _dirty = true; return; }
        _schedule();
    }
    // 關掉酒館分頁前還有沒寄的：小的用 keepalive 送出去，大的就等下次打開
    function _flushLeaving() {
        if (!_timer || !_sending()) return;
        clearTimeout(_timer); _timer = 0;
        push({ leaving: true }).catch(() => {});
    }
    (function hook() {
        const DB = g('OS_DB');
        if (DB && DB.onAppWrite) DB.onAppWrite(_onWrite);
        else setTimeout(hook, 1500);
    })();
    try {
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') _flushLeaving(); });
        window.addEventListener('pagehide', _flushLeaving);
    } catch (e) {}

    // ── 手機：抓來看 ──
    function viewing() { return _isPwa() && cfg().on && !!relay(); }
    async function fetchPc() {
        const r = relay();
        if (!r) throw new Error('還沒填托管伺服器的網址與通行碼');
        let res;
        try { res = await fetch(r.url + '/v1/farm/' + SLOT, { headers: { 'Authorization': 'Bearer ' + r.token }, cache: 'no-store' }); }
        catch (e) { throw new Error('連不上托管伺服器'); }
        if (res.status === 401) throw new Error('通行碼不對');
        if (!res.ok) throw new Error('伺服器回了 ' + res.status);
        const j = await res.json().catch(() => ({}));
        const st = j && j.state;
        if (!st || st.v !== 1) return null;
        return st;
    }

    function _when(ts) {
        if (!ts) return '—';
        const d = new Date(ts), p = (n) => String(n).padStart(2, '0');
        return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }

    // ── 只看的時候：開原本那扇窗，資料換成電腦那份 ──
    //   讀寫在 OS_DB.mirror 那層換掉（讀電腦那份、寫入不落地）。這裡再擋三條會花錢、會寫到外面的路：
    //   叫模型（task／route 開頭 cafe、raw）、生圖（用途開頭 cafe、raw）、往外送的 fetch（fal 生歌、托管伺服器上書咖和留言板那幾條）。
    //   按鈕：書咖照白名單（只放行換頁、分頁、關閉、⋯、返回、書櫃的找書欄，新加的按鈕預設就擋）；
    //   素顏企劃畫面裡多半是翻看用的按鈕，改用黑名單列會改東西的，錄音室、做 CD、MV 那幾扇小窗只放行關閉和返回。
    let _view = null;   // { app, appId, el, iv, miss }
    const TASK_RE = /^(cafe|raw)/i;
    const FETCH_RE = /(^https?:\/\/([a-z0-9-]+\.)*fal\.(run|ai|media)\/)|\/v1\/(cafe-|board)/i;
    const STOP = '只看電腦的進度時不動這個';
    const CAFE_NAV = '.oc-tab, .oc-sub, .oc-close, .oc-more, .oc-pick-tab, .oc-pick-close, .och-back, .ocs-ptab, .ock-back, .ocw-bar-x, .ocd-nav, .ocsh-close, [data-shday], [data-shweek], [data-shpay], .pcs-ro-local';
    const CAFE_ACT = 'button, input, select, textarea, label, [role="button"], [contenteditable="true"]';
    const RAW_ACT = ['[data-rtm-act]', '[data-act="go"]', '[data-act="skip"]', '[data-act="undo"]', '[data-act="weekdays"]', '[data-act="all"]', '[data-act="proj"]', '[data-act="proj-ok"]',
        '[data-act="reset-yes"]', '[data-act="show-start"]', '[data-act="show-finish"]', '[data-act="scout"]', '[data-act="shoot"]', '[data-act="out"]', '[data-act="tale-go"]', '[data-act="tale-end"]',
        '[data-home="out"]', '[data-home="show"]', '[data-sign]', '[data-sign-p]', '[data-hire-p]', '[data-job-take]', '[data-job-push]', '[data-job-aud]', '[data-meet]', '[data-ask]',
        '[data-brush]', '[data-block]', '[data-place]', '[data-grid]', '[data-mid]', '[data-day]', '[data-hair-make]', '[data-hair-do]', '[data-hair-adj]', '[data-hair-edit]',
        '[data-cc-set]', '[data-proj-kind]', '[data-proj-m]', '[data-show-ch]', '[data-show-center]', '[data-rel-now]', '[data-style]', '[data-team]', '[data-tier]', '[data-ev]',
        '[data-xtool]', '[data-cand-photo]', '[data-run]', '[data-plan]', '[data-pick]', '[data-act="plan-go"]', '[data-act="plan-manual"]', 'input', 'select', 'textarea', '[contenteditable="true"]'].join(', ');
    const RAW_SUB = '.rsd, .rrl-host, .rmb, .rmv';   // 錄音室、做實體 CD、MV 走位、MV
    const RAW_SUB_NAV = '[class*="close"], [class*="back"], [class*="home"], [data-act="sheet-close"], .pcs-ro-local';

    let _guarded = false;
    function _guard() {
        if (_guarded) return;
        _guarded = true;
        const A = g('OS_API');
        if (A && typeof A.chat === 'function') {
            const chat0 = A.chat;
            A.chat = function (messages, config, onChunk, onFinish, onError, options) {
                const o = options || {};
                if (_view && (TASK_RE.test(String(o.task || '')) || TASK_RE.test(String(o.route || '')))) {
                    try { if (onError) onError(new Error(STOP)); } catch (e) {}
                    return Promise.resolve();
                }
                return chat0.apply(this, arguments);
            };
        }
        const M = g('OS_IMAGE_MANAGER');
        if (M) {
            if (typeof M.generate === 'function') { const f0 = M.generate; M.generate = function (p, t, o) { if (_view && TASK_RE.test(String((o && o.use) || ''))) return Promise.reject(new Error(STOP)); return f0.apply(this, arguments); }; }
            if (typeof M.generateBackgroundAsync === 'function') { const f0 = M.generateBackgroundAsync; M.generateBackgroundAsync = function (p, o) { if (_view && TASK_RE.test(String((o && o.use) || ''))) return Promise.reject(new Error(STOP)); return f0.apply(this, arguments); }; }
            if (typeof M.capiEdit === 'function') { const f0 = M.capiEdit; M.capiEdit = function (use) { if (_view && TASK_RE.test(String(use || ''))) return Promise.reject(new Error(STOP)); return f0.apply(this, arguments); }; }
        }
        const f0 = win.fetch;
        win.fetch = function (input) {
            if (_view) { const u = typeof input === 'string' ? input : (input && input.url) || ''; if (FETCH_RE.test(u)) return Promise.reject(new TypeError(STOP)); }
            return f0.apply(this, arguments);
        };
        const doc = win.document;
        ['click', 'pointerdown', 'mousedown', 'touchstart', 'keydown', 'change', 'input', 'dragstart'].forEach(type => doc.addEventListener(type, _onBlock, { capture: true, passive: false }));
    }
    function _blocked(t) {
        if (!_view || !t || !t.closest) return false;
        if (_view.app === 'cafe') {
            if (!_view.el || !_view.el.contains(t) || t.closest(CAFE_NAV)) return false;
            return !!t.closest(CAFE_ACT);
        }
        if (!t.closest('.pcs-ro-host .rawa, ' + RAW_SUB)) return false;
        if (t.closest('.pcs-ro-local')) return false;
        if (t.closest(RAW_SUB)) return !t.closest(RAW_SUB_NAV) && !!t.closest(CAFE_ACT);
        return !!t.closest(RAW_ACT);
    }
    let _toastAt = 0;
    function _onBlock(e) {
        if (!_blocked(e.target)) return;
        if (e.type === 'keydown' && !/^(Enter| |Spacebar)$/.test(e.key) && !e.target.closest('input, textarea, select, [contenteditable="true"]')) return;   // 只擋會按下去、會打字的鍵
        if (e.cancelable) e.preventDefault();
        e.stopImmediatePropagation();
        if (e.type === 'click' && Date.now() - _toastAt > 1500) {
            _toastAt = Date.now();
            const A = g('AUI'); if (A && A.toast) A.toast('這是電腦上的進度，在電腦上玩才能改');
        }
    }
    function _note(at) {
        return '<div class="pcs-ro-note" title="這是電腦寄來的進度，在電腦上玩才能改"><i class="fa-solid fa-display"></i><span>電腦的進度 ' + esc(_when(at)) + '・只能看</span>'
            + '<button type="button" class="pcs-ro-local">看手機這份</button></div>';
    }
    function _startView(app, appId, map) {
        _endView();
        _guard();
        const DB = g('OS_DB');
        if (DB && DB.mirror) DB.mirror(appId, map);
        _view = { app, appId, el: null, iv: 0, miss: 0 };
    }
    // 掛上「只看」：書咖那扇窗本身掛 .pcs-ro、說明那行夾在頂列和書籤耳中間；
    //   素顏企劃整個畫面常整片重畫，所以掛在外面那一格（.pcs-ro-host），說明那行是那一格最上面一條，遊戲往下讓一條的高度。
    //   窗被拿掉、整格藏起來（手機殼那一格關窗是 display:none）就收：每秒看一次，連兩次看不到才算（搬進窗格那一下會短暫不在）
    function _attach(el, at, onLocal) {
        if (!_view || !el) { _endView(); return; }
        const v = _view, raw = v.app === 'raw';
        v.el = el;
        el.classList.add(raw ? 'pcs-ro-host' : 'pcs-ro');
        const put = () => {
            const n = win.document.createElement('div');
            n.innerHTML = _note(at);
            const note = n.firstChild;
            note.querySelector('.pcs-ro-local').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onLocal(); });
            if (raw) { note.classList.add('is-raw'); el.insertBefore(note, el.firstChild); return; }
            const host = el.querySelector(':scope > .oc-paper') || el;
            const head = host.querySelector(':scope > .oc-head');
            if (head) head.insertAdjacentElement('afterend', note); else host.insertBefore(note, host.firstChild);
        };
        put();
        v.iv = setInterval(() => {
            if (_view !== v) { clearInterval(v.iv); return; }
            const gone = !el.isConnected || !el.getClientRects().length;
            v.miss = gone ? v.miss + 1 : 0;
            if (v.miss >= 2) { _endView(); return; }
            if (!gone && !el.querySelector('.pcs-ro-note')) put();   // 遊戲自己重開了一次（整格清掉重畫）
        }, 1000);
    }
    function _endView() {
        const v = _view;
        if (!v) return;
        _view = null;
        clearInterval(v.iv);
        if (v.el) { v.el.classList.remove('pcs-ro', 'pcs-ro-host'); const n = v.el.querySelector('.pcs-ro-note'); if (n) n.remove(); }
        const DB = g('OS_DB');
        // 讀回本機；寫入再擋一下，遊戲記憶體裡還是電腦那份，排著的存檔不能落到手機
        if (DB && DB.mirrorEnd) DB.mirrorEnd(v.appId, 2000);
        if (v.app === 'raw') { const R = g('OS_RAW'); if (R && R.load) R.load().catch(() => {}); }
    }
    function _noData(err) {
        const A = g('AUI');
        if (A && A.toast) A.toast(err ? '拿不到電腦的進度（' + err + '），先開手機這份' : '電腦還沒寄過進度，先開手機這份', { type: 'warn' });
    }

    // ── 包入口 ──
    function _wrap() {
        const C = g('OS_CAFE');
        if (C && C.openWorkshop && !C.openWorkshop.__pcs) {
            const open0 = C.openWorkshop, close0 = C.closeWorkshop;
            const open = async function () {
                if (!viewing()) { _endView(); return open0.apply(this, arguments); }
                let data = null, err = '';
                try { data = await fetchPc(); } catch (e) { err = e.message; }
                if (!data || !data.cafe) { _endView(); _noData(err); return open0.apply(this, arguments); }
                _startView('cafe', 'book_cafe', data.cafe);
                const r = await open0.apply(this, arguments);
                _attach(win.document.querySelector('.oc-win.oc-book'), data.at, () => { C.closeWorkshop(); open0(); });
                return r;
            };
            open.__pcs = true;
            C.openWorkshop = open;
            C.closeWorkshop = function () {
                if (_view && _view.app === 'cafe') _endView();
                return close0 ? close0.apply(this, arguments) : undefined;
            };
            // 大廳舞台上點店員走 _b.openTab：櫃台還沒開就先走上面那個入口開，才會是電腦那份
            const B = C._b;
            if (B && typeof B.openTab === 'function') {
                const tab0 = B.openTab;
                B.openTab = async function () {
                    if (viewing() && !win.document.querySelector('.oc-win.oc-book')) await C.openWorkshop();
                    return tab0.apply(this, arguments);
                };
            }
        }
        const R = g('OS_RAW_UI');
        if (R && R.launch && !R.launch.__pcs) {
            const launch0 = R.launch;
            const launch = async function (container, id) {
                if (!id) id = await R.enter();
                if (!id) return;
                if (!viewing() || !container) { _endView(); return launch0.call(this, container, id); }
                let data = null, err = '';
                try { data = await fetchPc(); } catch (e) { err = e.message; }
                if (!container.isConnected) return;
                if (!data || !data.raw) { _endView(); _noData(err); return launch0.call(this, container, id); }
                const game = g('OS_RAW');
                await game.flush();
                if (!container.isConnected || id !== await game.currentId()) return;
                _startView('raw', 'raw_agency', { [game.saveKey(id)]: data.raw });
                await launch0.call(this, container, id);
                _attach(container, data.at, () => { _endView(); launch0.call(R, container); });
            };
            launch.__pcs = true;
            R.launch = launch;
        }
    }
    _wrap();
    setTimeout(_wrap, 3000);   // 萬一這支比那兩支先載

    // ── 設置 → 備份頁那一格 ──
    const _views = new Set();
    function _stateText() {
        const c = cfg(), r = relay();
        if (_isPwa()) {
            if (!r) return '請前往「劇情 → 後台」，填寫「伺服器背景回覆」的網址與通行碼。';
            return c.on ? '開啟「書咖」或「素顏企劃」時，會以唯讀模式顯示電腦進度。' : '已停用跨裝置檢視，目前使用手機存檔。';
        }
        if (!r) return '請輸入托管伺服器的網址與通行碼，以啟用進度上傳。';
        if (!c.on) return '已停用進度上傳。';
        if (c.lastErr) return '上次上傳失敗：' + c.lastErr;
        return c.lastAt ? '上次上傳時間：' + _when(c.lastAt) + '（' + Math.max(1, Math.round((c.lastSize || 0) / 1024)) + ' KB）' : '已啟用。書咖與素顏企劃的進度會在存檔約 30 秒後上傳。';
    }
    function _html() {
        const c = cfg(), pwa = _isPwa(), help = (g('AUI') && g('AUI').helpBtn) ? g('AUI').helpBtn('pc_sync') : '';
        let h = '<div class="set-label"><span><i class="fa-solid fa-mobile-screen"></i> 跨裝置進度檢視' + help + '</span>'
            + '<label class="toggle-switch"><input type="checkbox" class="pcs-switch"' + (c.on ? ' checked' : '') + '><span class="slider"></span></label></div>';
        if (!pwa) {
            const R = g('OS_RELAY'), rc = (R && R.cfg) ? R.cfg() : {};
            h += '<input class="set-input pcs-url" placeholder="托管網址" value="' + esc(rc.url || '') + '" autocomplete="off">'
                + '<input class="set-input pcs-token" type="password" autocomplete="new-password" placeholder="通行碼" value="' + esc(rc.token || '') + '">'
                + '<div class="pcs-set-bar"><div class="btn-save pcs-save">儲存並立即上傳</div></div>';
        }
        h += '<div class="pcs-state">' + esc(_stateText()) + '</div>';
        return h;
    }
    function _paintAll() {
        _views.forEach(el => {
            if (!el.isConnected) { _views.delete(el); return; }
            const st = el.querySelector('.pcs-state'); if (st) st.textContent = _stateText();
            const sw = el.querySelector('.pcs-switch'); if (sw) sw.checked = !!cfg().on;
        });
    }
    function _regHelp() {
        const A = g('AUI');
        if (!(A && A.registerHelp)) return;
        A.registerHelp({ pc_sync: { title: '跨裝置進度檢視',
            body: '請在電腦與手機上同時啟用此功能。「書咖」與「素顏企劃」在電腦上存檔約 30 秒後，會將進度上傳至托管伺服器。\n\n'
                + '手機開啟遊戲時，會以唯讀模式顯示電腦進度，不會覆寫手機存檔。若要繼續使用手機存檔，請選擇「玩手機這份」。\n\n'
                + '同步範圍僅限遊戲內的文字與數值，例如店員資料、菜單、團員及通告。圖片、歌曲、劇情、聊天紀錄及金鑰不會上傳。' } });
    }
    function mount(el) {
        if (!el) return;
        _regHelp();
        _views.add(el);
        el.innerHTML = _html();
        if (el._pcsBound) return;
        el._pcsBound = true;
        el.addEventListener('change', (e) => {
            const sw = e.target.closest && e.target.closest('.pcs-switch');
            if (!sw) return;
            if (!setCfg({ on: sw.checked, lastHash: '' })) { sw.checked = !sw.checked; return; }
            if (sw.checked && !_isPwa() && relay()) push({ force: true }).catch(() => {}).then(_paintAll);
            _paintAll();
        });
        el.addEventListener('click', (e) => {
            if (!e.target.closest('.pcs-save')) return;
            const R = g('OS_RELAY'), A = g('AUI');
            const url = (el.querySelector('.pcs-url') || {}).value || '', token = (el.querySelector('.pcs-token') || {}).value || '';
            if (!url.trim() || !token.trim()) { if (A && A.toast) A.toast('請輸入伺服器網址與通行碼', { type: 'warn' }); return; }
            // 只存網址和通行碼，不動「伺服器代跑回覆」的開關（酒館的回覆照舊走酒館）
            if (!R || !R.setCfg || !R.setCfg({ url: url.trim(), token: token.trim() })) return;
            if (!setCfg({ on: true, lastHash: '' })) return;
            const st = el.querySelector('.pcs-state'); if (st) st.textContent = '寄送中…';
            push({ force: true }).then(() => { if (A && A.toast) A.toast('寄好了，手機打開書咖、素顏企劃就看得到'); })
                .catch(err => { if (A && A.toast) A.toast('沒寄成：' + err.message, { type: 'warn' }); })
                .then(_paintAll);
        });
    }

    win.OS_PC_SYNC = { cfg, setCfg, collect, push, fetchPc, viewing, mount, SLOT, get view() { return _view ? _view.app : ''; } };
    if (win !== window) window.OS_PC_SYNC = win.OS_PC_SYNC;
})();
