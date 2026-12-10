// =========================================================
// [檔案] os_phone/os/os_pc_sync.js
// 職責：手機看得到電腦的進度（只看）——書咖、素顏企劃兩個遊戲。
//   電腦（酒館）：OS_DB 的 app_data 寫進 book_cafe／raw_agency 之後，等一段時間併成一次，寄一份到托管伺服器。
//   手機（網頁版）：打開書咖櫃檯、素顏企劃時，先抓伺服器最新那份，開一扇「只看」的窗；不寫回手機本機、不寫回伺服器。
// 伺服器：借後院存檔那組端點 GET/POST /v1/farm/<slot>（版號、留最近十版），slot 固定 pc-sync，伺服器不用改。
//   網址與通行碼跟「伺服器代跑回覆」、自動備份同一組（aurelia_relay_cfg，照 OS_BACKUP.relayOf 整理）。
//   沒填伺服器、或開關沒開＝這支什麼都不做，兩個遊戲照舊開手機自己那份。
// 只送遊戲進度：書咖那幾塊（錢、菜單、做好的料、倉庫、店員、值班日記、願望、訪客）＋素顏企劃 save。
//   圖片（data:／blob:、很長的字串）一律剝掉；名字帶 key／token／secret／password 的欄位整個拿掉。
// 為什麼手機不開原本那扇窗：書咖櫃檯一打開會補算離線那幾天、收宿舍鄰居的點餐（寫伺服器）、店員值班叫模型；
//   素顏企劃一打開會替沒照片的團員補畫試鏡照。只看的時候這些都不能跑，所以另開一扇只讀資料的窗。
// 入口接法：這支排在 os_cafe.js、os_raw_agency_ui.js 後面，載入時把 OS_CAFE.openWorkshop／closeWorkshop、
//   OS_RAW_UI.launch 包一層（大廳、手機殼都是點下去那一刻才去拿這幾個函式，所以包了就生效）。
// 不常駐：電腦這邊只有寫入後那一個計時器；手機這邊只在打開那一下抓一次。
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
    // 書咖送哪幾塊：key → 留最後幾筆（0＝整份）
    const CAFE_KEYS = { fund: 0, shop: 0, menu: 0, stock: 0, pantry: 0, staff2: 0, staff: 0, shifts: 10, wishes: 0, books: 0, visits: 80, tally: 0, week: 0 };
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
        for (const k of Object.keys(CAFE_KEYS)) {
            let v = null;
            try { v = await DB.getAppData('book_cafe', k); } catch (e) {}
            if (v == null) continue;
            const keep = CAFE_KEYS[k];
            if (keep && Array.isArray(v)) v = v.slice(-keep);
            if (k === 'staff2' && v && Array.isArray(v.diary)) v = Object.assign({}, v, { diary: v.diary.slice(-80) });
            cafe[k] = clean(v);
        }
        let raw = null;
        try { raw = await DB.getAppData('raw_agency', 'save'); } catch (e) {}
        return { v: 1, at: Date.now(), cafe, raw: raw ? clean(raw) : null };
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
    // 一扇只看的窗：頂列（標題＋✕）、一句說明、分頁、內容（只有這格自己捲）、底下「玩手機這份」
    function _shell(kind, title, en, data, tabs) {
        const PX = g('PxBase');
        const head = PX && PX.title ? PX.title(title, en) : '<b>' + esc(title) + '</b>';
        return '<div class="pcs-head">' + head + '<button type="button" class="pcs-close" title="關閉" aria-label="關閉"><i class="fa-solid fa-xmark"></i></button></div>'
            + '<div class="pcs-note"><i class="fa-solid fa-display"></i><span>這是電腦上的進度（' + esc(_when(data.at)) + ' 寄來的）。手機只能看，在電腦上玩才能改。</span></div>'
            + '<div class="pcs-tabs pxb-tabs">' + tabs.map((t, i) => '<button type="button" class="pcs-tab pxb-tab' + (i ? '' : ' is-on') + '" data-tab="' + t[0] + '">' + esc(t[1]) + '</button>').join('') + '</div>'
            + '<div class="pcs-body"></div>'
            + '<div class="pcs-bar"><button type="button" class="pcs-local pxb-btn">玩手機這份（跟電腦分開）</button></div>'
            + (PX && PX.foot ? PX.foot({ name: kind === 'cafe' ? 'CAFE' : 'RAW', mid: 'PC COPY', end: 'READ ONLY' }) : '');
    }
    function _wire(box, render, onClose, onLocal) {
        const body = box.querySelector('.pcs-body');
        const tabsEl = box.querySelector('.pcs-tabs');
        const PX = g('PxBase');
        const go = (k) => {
            box.querySelectorAll('.pcs-tab').forEach(t => t.classList.toggle('is-on', t.dataset.tab === k));
            body.innerHTML = render(k);
            body.scrollTop = 0;
            try { if (PX && PX.tabsPlace) PX.tabsPlace(tabsEl, true); } catch (e) {}
        };
        box.addEventListener('click', (e) => {
            const t = e.target.closest('.pcs-tab'); if (t) { go(t.dataset.tab); return; }
            if (e.target.closest('.pcs-close')) { onClose(); return; }
            if (e.target.closest('.pcs-local')) onLocal();
        });
        go(box.querySelector('.pcs-tab').dataset.tab);
        try { if (PX && PX.tabsPlace) PX.tabsPlace(tabsEl); } catch (e) {}
        try { if (PX && PX.mountNet) PX.mountNet(box); } catch (e) {}
    }
    const row = (k, v) => '<div class="pcs-kv"><span>' + esc(k) + '</span><b>' + v + '</b></div>';
    const empty = (t) => '<div class="pcs-empty">' + esc(t) + '</div>';

    // ── 書咖 ──
    const TIER = { S: '招牌', A: '優良', B: '平庸', C: '翻車' };
    const DAY_MS = 86400000;
    function _dayNum(ts) { return Math.floor((ts - new Date(ts).getTimezoneOffset() * 60000) / DAY_MS); }
    function _hm(t) { return t == null ? '' : String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
    function cafeHtml(data, tab) {
        const c = data.cafe || {};
        const fund = c.fund || {}, shop = c.shop || {}, menu = Array.isArray(c.menu) ? c.menu : [];
        const at = data.at || Date.now(), today = _dayNum(at), d0 = new Date(at), nowMin = d0.getHours() * 60 + d0.getMinutes();
        const stock = c.stock || {};
        const left = (id) => (stock[id] || []).filter(b => b && b.day === today && (b.t == null || b.t <= nowMin)).reduce((n, b) => n + Math.max(0, b.qty || 0), 0);
        if (tab === 'home') {
            const pan = (c.pantry && c.pantry.items) || {};
            const panN = Object.keys(pan).reduce((n, k) => n + ((pan[k] && pan[k].n) || 0), 0);
            const logs = Array.isArray(c.visits) ? c.visits : [];
            const sold = logs.filter(l => l && l.day === today && !l.ev && l.price).length;
            return '<div class="pcs-grid">'
                + row('書咖帳戶', (fund.coins != null ? esc(fund.coins) : '—') + ' 元')
                + row('體力', fund.stamina != null ? esc(fund.stamina) : '—')
                + row('人氣', esc(shop.popularity || 0))
                + row('累計營收', esc(shop.revenue || 0) + ' PT')
                + row('上架', menu.length + ' 款')
                + row('那天賣出', sold + ' 杯')
                + row('倉庫的料', panN + ' 份')
                + '</div>';
        }
        if (tab === 'menu') {
            if (!menu.length) return empty('電腦上還沒有上架的品項');
            return '<div class="pcs-list">' + menu.map(m => {
                const n = left(m.id);
                return '<div class="pcs-item"><div class="pcs-item-top"><b>' + esc(m.name) + '</b>'
                    + (m.tier ? '<i class="pcs-tag">' + esc(TIER[m.tier] || m.tier) + '</i>' : '') + '<span class="pcs-num">' + esc(m.price || 0) + ' PT</span></div>'
                    + (m.blurb ? '<div class="pcs-sub">' + esc(m.blurb) + '</div>' : '')
                    + '<div class="pcs-meta">售出 ' + esc(m.sold || 0) + '・有料 ' + n + ' 份</div></div>';
            }).join('') + '</div>';
        }
        if (tab === 'crew') {
            const s2 = c.staff2 || {}, slots = s2.slots || {};
            let h = '<div class="pcs-grid">'
                + row('早班', slots.am ? esc(slots.am.name || '') + (slots.am.wage ? '（日薪 ' + esc(slots.am.wage) + '）' : '') : '沒人')
                + row('晚班', slots.pm ? esc(slots.pm.name || '') + (slots.pm.wage ? '（日薪 ' + esc(slots.pm.wage) + '）' : '') : '沒人')
                + row('應徵中', ((s2.applicants || []).length) + ' 位')
                + '</div>';
            const diary = (Array.isArray(s2.diary) ? s2.diary : []).slice(-30).reverse();
            h += '<div class="pcs-cap">值班日記</div>';
            h += diary.length ? '<div class="pcs-list">' + diary.map(x => '<div class="pcs-item"><div class="pcs-meta">' + esc(x.name || '') + (x.t != null ? '・' + _hm(x.t) : '') + '</div><div class="pcs-sub">' + esc(x.text || '') + '</div></div>').join('') + '</div>'
                : empty('還沒有日記');
            return h;
        }
        if (tab === 'wish') {
            const w = c.wishes || {}, list = Array.isArray(w.list) ? w.list : [];
            if (!list.length) return empty('這週還沒有願望');
            return '<div class="pcs-list">' + list.map(x => '<div class="pcs-item' + (x.done ? ' is-done' : '') + '"><div class="pcs-item-top"><b>' + esc(x.who || '') + '</b>'
                + '<span class="pcs-num">' + (x.done ? '完成了' : '還沒') + '</span></div><div class="pcs-sub">' + esc(x.line || '') + '</div></div>').join('') + '</div>';
        }
        return '';
    }

    // ── 素顏企劃 ──
    const STAGE = { 1: '練習生班', 2: '錄首張 Demo', 3: '出道' };
    function rawHtml(data, tab) {
        const s = data.raw;
        if (!s || s.phase === 'start') return empty('電腦上還沒開局');
        const ms = Array.isArray(s.members) ? s.members : [];
        if (tab === 'home') {
            const demo = s.demo || {};
            let h = '<div class="pcs-grid">'
                + row('第幾週', '第 ' + esc(s.week || 1) + ' 週')
                + row('階段', esc(STAGE[s.stage] || s.stage || ''))
                + row('團', s.team === 'girl' ? '女團' : '男團')
                + row('公司的錢', esc(s.money || 0))
                + row('粉絲', esc(s.fans || 0))
                + row('口碑', esc(s.rep || 0))
                + row('團員', ms.length + ' 位')
                + (demo.unlocked ? row(demo.title || 'Demo', demo.finished ? '錄好了' + (demo.grade ? '（' + esc(demo.grade) + '）' : '') : esc(demo.doneDays || 0) + '／' + esc(demo.needDays || 0) + ' 天') : '')
                + '</div>';
            const notes = (s.lastReport && Array.isArray(s.lastReport.notes)) ? s.lastReport.notes : [];
            if (notes.length) h += '<div class="pcs-cap">上週週報</div><div class="pcs-list">' + notes.slice(0, 20).map(n => '<div class="pcs-item"><div class="pcs-sub">' + esc(n) + '</div></div>').join('') + '</div>';
            return h;
        }
        if (tab === 'members') {
            if (!ms.length) return empty('還沒有團員');
            return '<div class="pcs-list">' + ms.map(m => '<div class="pcs-item"><div class="pcs-item-top"><b>' + esc(m.name || '') + '</b>'
                + (m.role ? '<i class="pcs-tag">' + esc(m.role) + '</i>' : '') + '<span class="pcs-num">' + '★'.repeat(Math.max(0, Math.min(3, m.stars || 0))) + '</span></div>'
                + '<div class="pcs-stats"><span>唱功 <b>' + esc(m.vocal || 0) + '</b></span><span>舞技 <b>' + esc(m.dance || 0) + '</b></span><span>魅力 <b>' + esc(m.charm || 0) + '</b></span>'
                + '<span>體力 <b>' + esc(m.sta || 0) + '</b></span><span>心情 <b>' + esc(m.mood || 0) + '</b></span><span>信任 <b>' + esc(m.trust || 0) + '</b></span></div></div>').join('') + '</div>';
        }
        if (tab === 'jobs') {
            const jobs = Array.isArray(s.activeJobs) ? s.activeJobs : [];
            let h = jobs.length ? '<div class="pcs-list">' + jobs.map(j => '<div class="pcs-item"><div class="pcs-item-top"><b>' + esc(j.title || '') + '</b><span class="pcs-num">' + esc(j.days || '') + (j.days ? ' 天' : '') + '</span></div>'
                + '<div class="pcs-meta">' + esc(j.from || '') + (j.pay ? '・酬勞 ' + esc(j.pay) : '') + '</div></div>').join('') + '</div>' : empty('現在沒有接的通告');
            const forum = (Array.isArray(s.forum) ? s.forum : []).slice(-10).reverse();
            if (forum.length) h += '<div class="pcs-cap">論壇</div><div class="pcs-list">' + forum.map(f => '<div class="pcs-item"><div class="pcs-sub">' + esc(typeof f === 'string' ? f : (f && (f.text || f.title)) || '') + '</div></div>').join('') + '</div>';
            return h;
        }
        return '';
    }

    // ── 包入口 ──
    let _cafeBox = null;
    function _closeCafeView() { if (_cafeBox) { try { _cafeBox.remove(); } catch (e) {} _cafeBox = null; } }
    function _wrap() {
        const C = g('OS_CAFE');
        if (C && C.openWorkshop && !C.openWorkshop.__pcs) {
            const open0 = C.openWorkshop, close0 = C.closeWorkshop;
            const open = async function () {
                if (!viewing()) return open0.apply(this, arguments);
                let data = null, err = '';
                try { data = await fetchPc(); } catch (e) { err = e.message; }
                if (!data) {
                    const A = g('AUI'); if (A && A.toast) A.toast(err ? '拿不到電腦的進度（' + err + '），先開手機這份' : '電腦還沒寄過進度，先開手機這份', { type: 'warn' });
                    return open0.apply(this, arguments);
                }
                try { if (close0) close0(); } catch (e) {}
                _closeCafeView();
                const doc = win.document;
                const host = doc.querySelector('.lobby-left') || doc.body;
                host.classList.add('void-dock-open');
                const box = doc.createElement('div');
                // 帶 oc-win：大廳把書咖櫃檯搬進窗格、手機版排位置，認的都是這個 class
                box.className = 'oc-win pcs-win pcs-cafe pxb-win pxb-lobby';
                box.innerHTML = _shell('cafe', '書咖櫃檯', 'PC COPY', data, [['home', '帳戶'], ['menu', '菜單'], ['crew', '人手'], ['wish', '願望']]);
                host.appendChild(box);
                _cafeBox = box;
                _wire(box, (k) => cafeHtml(data, k), () => {
                    try { const L = g('LobbyStage'); if (L && L.endTalk) L.endTalk(); } catch (e) {}
                    C.closeWorkshop();
                }, () => { _closeCafeView(); open0(); });
            };
            open.__pcs = true;
            C.openWorkshop = open;
            C.closeWorkshop = function () {
                const had = !!_cafeBox;
                _closeCafeView();
                if (had) { try { win.document.querySelector('.lobby-left')?.classList.remove('void-dock-open'); } catch (e) {} }
                return close0 ? close0.apply(this, arguments) : undefined;
            };
        }
        const R = g('OS_RAW_UI');
        if (R && R.launch && !R.launch.__pcs) {
            const launch0 = R.launch;
            const launch = async function (container) {
                if (!viewing() || !container) return launch0.apply(this, arguments);
                container.innerHTML = '<div class="pcs-wait">正在拿電腦的進度…</div>';
                let data = null, err = '';
                try { data = await fetchPc(); } catch (e) { err = e.message; }
                if (!container.isConnected) return;
                if (!data) {
                    const A = g('AUI'); if (A && A.toast) A.toast(err ? '拿不到電腦的進度（' + err + '），先開手機這份' : '電腦還沒寄過進度，先開手機這份', { type: 'warn' });
                    container.innerHTML = '';
                    return launch0.call(this, container);
                }
                container.innerHTML = '';
                const box = win.document.createElement('div');
                box.className = 'pcs-win pcs-raw pxb-win pxb-lobby';
                box.innerHTML = _shell('raw', '素顏企劃', 'PC COPY', data, [['home', '公司'], ['members', '團員'], ['jobs', '通告']]);
                container.appendChild(box);
                _wire(box, (k) => rawHtml(data, k), () => {
                    const P = g('PhoneSystem'); if (P && P.goHome) P.goHome();
                }, () => { container.innerHTML = ''; launch0.call(R, container); });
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
            if (!r) return '先在「一般 → 後台」填好伺服器代跑回覆的網址和通行碼。';
            return c.on ? '打開書咖、素顏企劃時會先看電腦寄來的那份（只看）。' : '沒開：書咖、素顏企劃開的是手機自己那份。';
        }
        if (!r) return '填好托管伺服器的網址和通行碼才寄得出去。';
        if (!c.on) return '沒開：不寄。';
        if (c.lastErr) return '上次沒寄成：' + c.lastErr;
        return c.lastAt ? '上次寄出：' + _when(c.lastAt) + '（' + Math.max(1, Math.round((c.lastSize || 0) / 1024)) + ' KB）' : '開著。書咖、素顏企劃一存檔，半分鐘後寄一份。';
    }
    function _html() {
        const c = cfg(), pwa = _isPwa(), help = (g('AUI') && g('AUI').helpBtn) ? g('AUI').helpBtn('pc_sync') : '';
        let h = '<div class="set-label"><span><i class="fa-solid fa-mobile-screen"></i> 手機看得到電腦的進度' + help + '</span>'
            + '<label class="toggle-switch"><input type="checkbox" class="pcs-switch"' + (c.on ? ' checked' : '') + '><span class="slider"></span></label></div>';
        if (!pwa) {
            const R = g('OS_RELAY'), rc = (R && R.cfg) ? R.cfg() : {};
            h += '<input class="set-input pcs-url" placeholder="托管網址" value="' + esc(rc.url || '') + '" autocomplete="off">'
                + '<input class="set-input pcs-token" type="password" autocomplete="new-password" placeholder="通行碼" value="' + esc(rc.token || '') + '">'
                + '<div class="pcs-set-bar"><div class="btn-save pcs-save">存好並寄一次</div></div>';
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
        A.registerHelp({ pc_sync: { title: '手機看得到電腦的進度',
            body: '電腦和手機都打開這格。電腦上玩書咖、素顏企劃時，存檔後半分鐘會寄一份進度到妳的托管伺服器；手機打開這兩個遊戲時先抓那份來看。'
                + '手機上只能看，不能改，也不會蓋掉手機自己那份；想玩手機自己那份，按窗底下「玩手機這份」。'
                + '只寄遊戲裡的數字和文字（錢、菜單、做好的料、店員、日記、願望、團員和通告），圖片、歌、劇情、聊天、金鑰都不寄。' } });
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
            if (!url.trim() || !token.trim()) { if (A && A.toast) A.toast('網址和通行碼都要填', { type: 'warn' }); return; }
            // 只存網址和通行碼，不動「伺服器代跑回覆」的開關（酒館的回覆照舊走酒館）
            if (!R || !R.setCfg || !R.setCfg({ url: url.trim(), token: token.trim() })) return;
            if (!setCfg({ on: true, lastHash: '' })) return;
            const st = el.querySelector('.pcs-state'); if (st) st.textContent = '寄送中…';
            push({ force: true }).then(() => { if (A && A.toast) A.toast('寄好了，手機打開書咖、素顏企劃就看得到'); })
                .catch(err => { if (A && A.toast) A.toast('沒寄成：' + err.message, { type: 'warn' }); })
                .then(_paintAll);
        });
    }

    win.OS_PC_SYNC = { cfg, setCfg, collect, push, fetchPc, viewing, mount, _cafeHtml: cafeHtml, _rawHtml: rawHtml, SLOT };
    if (win !== window) window.OS_PC_SYNC = win.OS_PC_SYNC;
})();
