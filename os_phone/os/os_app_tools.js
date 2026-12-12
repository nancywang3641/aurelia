// ----------------------------------------------------------------
// [檔案] os_app_tools.js
// 路徑：os_phone/os/os_app_tools.js
// 職責：創作室做的 app 能用的「手機本身的東西」，四個 st（預覽／手機 app／酒館正則版／劇情裡的共用面板）都叫這一份：
//   ・clock()            故事裡現在幾月幾號幾點＋接下來的約定（主角狀態那個故事時鐘，OS_MC_STATUS）
//   ・share()            以她的身分把一張分享卡送進某個聊天室（跟微博分享同一條路）
//   ・pay() / balance()  手機錢包（WX_WALLET）扣錢；扣成功就記進手機事件簿，劇情會知道錢花在哪
//   ・badge()            桌面圖標右上角的紅點，一個故事一份；app 自己說的她打開就清，照資料算的（聊天 app 未讀間數）看完才少
//   ・notify()           手機通知（她在設置開了通知才會出現，OS_KEEPALIVE.notify）
//   ・自己動（wake）      app 詳情頁「自己動」：開關＋多久一次＋機率，跟聊天室「他會主動找我」同一套節奏。
//                        時間到就在背景把那個 app 開起來（看不見），跑它用 st.onWake 登記的那段，跑完關掉。
//                        🚨 只有手機（酒館或 PWA 那一頁）開著時才叫得醒——app 自己的程式只能在頁面裡跑，伺服器替不了。
//                        多久一次、機率怎麼讀、到點沒、擲骰走共用的 OS_TRIGGER（every／gapDue／roll）；
//                        每分鐘那一下登記在 OS_WAKE（os_wake.js），不自己開計時器。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    function _db() { return win.OS_DB || window.OS_DB; }
    function _cid() { try { const d = _db(); const c = d && d.currentChatId ? d.currentChatId() : null; return c == null ? null : String(c); } catch (e) { return null; } }
    function _ls(k, def) { try { const v = JSON.parse(win.localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } }
    function _lsSet(k, v, what) { return win.AUI.lsSet(k, JSON.stringify(v), what); }   // 空間滿了會跳「○○沒存下來」
    function _s(v) { return String(v == null ? '' : v).trim(); }

    // ── 故事時鐘 ──
    async function clock() {
        const out = { date: '', time: '', upcoming: [] };
        const M = win.OS_MC_STATUS;
        if (!M || !M.load) return out;
        try {
            const st = await M.load();
            if (!st) return out;
            out.date = st.date ? M.fmtDate(st.date) : '';
            out.time = st.time || '';
            out.upcoming = (M.upcoming ? M.upcoming(st) : []).map(function (e) { return { date: M.fmtDate(e.date), time: String(e.time || ''), title: String(e.title || '') }; });
        } catch (e) {}
        return out;
    }

    // ── 分享到聊天室 ──
    //   卡片寫法 [AppShare: 來源|標題|內容]，畫法在 wx_view（MSG_TAG.APPSHARE）
    async function share(from, contactId, title, text) {
        const W = win.wxApp;
        contactId = _s(contactId);
        title = _s(title); text = _s(text);
        if (!W || !W.shareCard || !contactId || (!title && !text)) return false;
        const clean = function (s) { return String(s).replace(/[|｜\]\n\r]+/g, ' ').trim(); };
        const src = clean(from || 'App') || 'App';
        const body = '[AppShare: ' + src + '|' + clean(title).slice(0, 60) + '|' + clean(text).slice(0, 200) + ']';
        try { return await W.shareCard(contactId, body, '[' + src + '] ' + (title || text).slice(0, 24)); } catch (e) { return false; }
    }

    // ── 錢包 ──
    async function balance() {
        const W = win.WX_WALLET;
        if (!W) return 0;
        try { if (W.load) await W.load(); } catch (e) {}
        return W.getBalance();
    }
    async function pay(from, amount, why) {
        const W = win.WX_WALLET;
        const amt = Math.round(Number(amount) * 100) / 100;
        if (!W || !(amt > 0)) return false;
        try { if (W.load) await W.load(); } catch (e) {}
        const src = _s(from) || 'App';
        why = _s(why);
        const ok = W.transaction(-amt, src + (why ? '：' + why : ''));
        if (!ok) return false;
        try { if (win.OS_PHONE_EVENTS) await win.OS_PHONE_EVENTS.record({ room: src, line: '花了' + W.money(amt) + (why ? '：' + why : '') }); } catch (e) {}
        return true;
    }

    // ── 紅點（一個故事一份）──
    const BADGE_KEY = 'aurelia_app_badges';
    function _badgeScope() { return _cid() || '_nochat'; }
    //   值是數字（app 自己說的，打開 app 就清）或 { n, live:true }（照資料算出來的，例如聊天 app 的未讀間數：
    //   打開 app 不代表看完了，要等資料變了由它自己重算）
    function _badgeVal(v) { return Math.max(0, parseInt((v && typeof v === 'object') ? v.n : v, 10) || 0); }
    function getBadge(appId) {
        const all = _ls(BADGE_KEY, {});
        const m = all[_badgeScope()] || {};
        return _badgeVal(m[String(appId)]);
    }
    function badge(appId, n, opts) {
        if (appId == null || appId === '') return;
        const all = _ls(BADGE_KEY, {});
        const sc = _badgeScope();
        const m = all[sc] = all[sc] || {};
        const v = Math.max(0, Math.min(99, parseInt(n, 10) || 0));
        const next = v ? ((opts && opts.live) ? { n: v, live: true } : v) : undefined;
        if (JSON.stringify(m[String(appId)]) === JSON.stringify(next)) { if (!Object.keys(m).length) delete all[sc]; return; }   // 沒變就不寫、不重畫
        if (next !== undefined) m[String(appId)] = next; else delete m[String(appId)];
        if (!Object.keys(m).length) delete all[sc];
        _lsSet(BADGE_KEY, all, '桌面紅點');
        try { if (win.VoidPhoneShell && win.VoidPhoneShell.paintBadges) win.VoidPhoneShell.paintBadges(); } catch (e) {}
    }

    // 她打開了那個 app：app 自己說的紅點清掉；照資料算的留著
    function openedApp(appId) {
        const m = _ls(BADGE_KEY, {})[_badgeScope()] || {};
        const v = m[String(appId)];
        if (v != null && !(v && v.live)) badge(appId, 0);
    }

    // ── 通知 ──
    async function notify(title, text) {
        text = _s(text);
        if (!text) return false;
        try { const K = win.OS_KEEPALIVE; return (K && K.notify) ? await K.notify(_s(title) || '奧瑞亞', text, 'app-' + _s(title)) : false; } catch (e) { return false; }
    }

    // ── 自己動 ──
    const WAKE_KEY = 'aurelia_app_wake';
    const WAKE_DEF = { mins: 180, chance: 60 };
    const WAKE_TIMEOUT = 120 * 1000;     // app 的那段最多跑這麼久（叫 AI 會等一陣子）
    function _T() { return win.OS_TRIGGER || window.OS_TRIGGER; }
    function wakeCfg(appId) {
        const c = _ls(WAKE_KEY, {})[String(appId)] || {};
        return Object.assign(_T().every(c, WAKE_DEF), { last: c.last || 0 });
    }
    function setWakeCfg(appId, patch) {
        const all = _ls(WAKE_KEY, {});
        const cur = all[String(appId)] || {};
        const wasOn = !!cur.on;
        Object.keys(patch || {}).forEach(function (k) { cur[k] = patch[k]; });
        // 從關到開：從現在起算，不要一開就來。以前寫 cur.last || now，關掉前留下的舊 last 會被沿用，
        //   隔很久再打開，下一分鐘就被叫醒。本來就開著、只是改間隔或機率的，照舊的節奏走
        if (patch && patch.on && !wasOn) cur.last = Date.now();
        all[String(appId)] = cur;
        return _lsSet(WAKE_KEY, all, '「自己動」的設定');
    }
    // 這個 app 有沒有寫「自己動」那段（沒寫的，詳情頁不給那組設定——開了也不會動）
    //   st.onWake（創作室）或 window.stOnWake（自己寫的 app）；創作室包出來的頁面本身帶著 st.onWake 的轉接那行，先拿掉再看
    const ST_WRAPPER = 'onWake:function(f){try{if(window.stOnWake)window.stOnWake(f);}catch(e){}}';
    function canWake(rec) { return !!(rec && /onWake\s*\(/i.test(String(rec.html || '').split(ST_WRAPPER).join(''))); }
    function _isOpen(appId) {
        try { return !!win.document.querySelector('.aps-mount iframe.app-iframe[data-app-id="' + String(appId).replace(/"/g, '') + '"]'); } catch (e) { return false; }
    }

    let _running = null;   // { appId, done, timer, cleanup }
    function _finish(ok) {
        const r = _running;
        if (!r) return;
        _running = null;
        clearTimeout(r.timer);
        try { r.cleanup && r.cleanup(); } catch (e) {}
        try { r.host && r.host.remove(); } catch (e) {}
        r.done(!!ok);
    }
    // app 那邊跑完回報（bridge 的 window.onWake 呼叫）
    function wakeDone(appId, ok) { if (_running && String(_running.appId) === String(appId)) _finish(ok); }

    function runWake(rec) {
        return new Promise(function (resolve) {
            if (_running || !rec || !rec.html || !win.AppRuntime || !win.AppRuntime.mountAppIframe) { resolve(false); return; }
            const host = win.document.createElement('div');
            host.className = 'aps-wake-host';
            host.setAttribute('aria-hidden', 'true');
            win.document.body.appendChild(host);
            const r = _running = { appId: rec.id, done: resolve, host: host, timer: 0, cleanup: null };
            r.timer = setTimeout(function () { console.warn('[自己動] 「' + (rec.name || rec.id) + '」跑太久，收掉'); _finish(false); }, WAKE_TIMEOUT);
            r.cleanup = win.AppRuntime.mountAppIframe(host, rec.html, { preview: false, appId: rec.id, provider: rec.provider, wake: true });
        });
    }

    async function tickWake() {
        if (_running || _cid() == null) return;        // 沒開故事不叫：app 存的東西大多跟著故事走
        const D = _db();
        if (!D || !D.getAllPhoneApps) return;
        const cfgAll = _ls(WAKE_KEY, {});
        const ids = Object.keys(cfgAll).filter(function (id) { return cfgAll[id] && cfgAll[id].on; });
        if (!ids.length) return;
        const now = Date.now();
        const apps = (await D.getAllPhoneApps()) || [];
        for (let i = 0; i < ids.length; i++) {
            const c = wakeCfg(ids[i]);
            if (!_T().gapDue([c.last], c.mins * 60 * 1000, now).due) continue;
            const rec = apps.find(function (a) { return a && String(a.id) === ids[i]; });
            if (!rec || !canWake(rec)) continue;
            if (win.AppRuntime && win.AppRuntime.needsConsent && win.AppRuntime.needsConsent(rec)) continue;   // 別人做的、她還沒同意過：背景問不了她，先不叫
            setWakeCfg(ids[i], { last: now });                  // 不管擲中沒，重新計時
            if (_isOpen(ids[i])) continue;                      // 她正開著這個 app：不在背後再開一份
            if (!_T().roll(c.chance)) continue;
            console.log('⏰ [自己動] 叫醒「' + (rec.name || rec.id) + '」');
            try { _wakeTally().add(now); } catch (e) {}   // 設置「自喚醒」頁的「今天幾次」（只記，不擋）
            await runWake(rec);
            break;                                              // 一次只叫一個
        }
    }
    // 設置「自喚醒」頁用：開著「自己動」的 app、各自多久一次、下次最早什麼時候（名字要讀 OS_DB，所以是 async）
    let _wt = null;
    function _wakeTally() { return _wt || (_wt = _T().tally('app_wake')); }
    async function wakeItems(now) {
        now = now || Date.now();
        const cfgAll = _ls(WAKE_KEY, {});
        const ids = Object.keys(cfgAll).filter(function (id) { return cfgAll[id] && cfgAll[id].on; });
        if (!ids.length) return [];
        let apps = [];
        try { const D = _db(); apps = (D && D.getAllPhoneApps) ? ((await D.getAllPhoneApps()) || []) : []; } catch (e) {}
        return ids.map(function (id) {
            const c = wakeCfg(id), rec = apps.find(function (a) { return a && String(a.id) === id; });
            return { id: id, name: (rec && rec.name) || id, on: !!(rec && canWake(rec)), mins: c.mins, chance: c.chance, nextAt: _T().gapDue([c.last], c.mins * 60000, now).at };
        });
    }
    async function wakeStatus(now) {
        now = now || Date.now();
        const its = (await wakeItems(now)).filter(function (x) { return x.on; });
        const ms = its.map(function (x) { return x.mins; });
        return {
            mode: its.length ? 'auto' : 'off', count: its.length,
            mins: ms.length && ms.every(function (m) { return m === ms[0]; }) ? ms[0] : (ms.length ? -1 : 0),
            perDay: 0, today: _wakeTally().today(now),
            nextAt: its.length ? Math.min.apply(null, its.map(function (x) { return x.nextAt; })) : 0,
            needStory: _cid() == null
        };
    }
    // 每分鐘那一下：登記在共用的排程（os_wake.js）；background＝分頁看不到也照跑（跟以前一樣）
    try {
        const W = win.OS_WAKE || window.OS_WAKE;
        if (W) W.register('app_wake', {
            name: '應用自己動', group: '手機', task: 'apps', background: true,
            where: '各應用的詳情頁', tick: function () { return tickWake(); }, status: wakeStatus, items: wakeItems
        });
    } catch (e) {}

    // 📦 這個應用要不要吃某一個提示詞包（她在應用的設定裡指名的那一包）。
    //    跟「自己動」一樣是整台手機一份、不分故事：包是這個應用的性格，不是這本故事的東西。
    //    只存包的編號；內容每次現拿，她在提示詞那邊改了包，應用下一次叫 AI 就吃到新的。
    const PBUNDLE_KEY = 'aurelia_app_prompt_bundle';
    function promptBundle(appId) { return String(_ls(PBUNDLE_KEY, {})[String(appId)] || ''); }
    function setPromptBundle(appId, bundleId) {
        const all = _ls(PBUNDLE_KEY, {});
        if (bundleId) all[String(appId)] = String(bundleId); else delete all[String(appId)];
        return _lsSet(PBUNDLE_KEY, all, '應用指定的提示詞包');
    }
    //    指名的那一包不在了（她刪掉了）就回空字串，不要拿別包頂替。
    function promptBundleText(appId) {
        const id = promptBundle(appId);
        if (!id) return '';
        try { return (win.OS_PROMPTS && win.OS_PROMPTS.getBundleTextById) ? (win.OS_PROMPTS.getBundleTextById(id) || '') : ''; }
        catch (e) { return ''; }
    }
    // 這個應用會不會叫 AI（不會叫的，設定頁不給挑包——挑了也沒地方用）。
    // 🚨 創作室包出來的頁面「每一份」都帶著 st.callAI 的轉接那行，不先拿掉的話每個 app 都會算會叫 AI
    //    （跟「自己動」那條同一個坑，見上面的 ST_WRAPPER）。
    const ST_AI_WRAPPER = 'callAI:async function(s,o){try{return window.callAI?await window.callAI(s,o):"";}catch(e){return "";}}';
    function canCallAI(rec) {
        if (!rec) return false;
        const h = String(rec.html || '').split(ST_AI_WRAPPER).join('');
        return /(callAI|generateRaw)\s*\(/i.test(h);
    }

    const API = {
        clock: clock, share: share, pay: pay, balance: balance,
        badge: badge, getBadge: getBadge, openedApp: openedApp, notify: notify,
        wakeCfg: wakeCfg, setWakeCfg: setWakeCfg, canWake: canWake, wakeDone: wakeDone, runWake: runWake, tickWake: tickWake,
        wakeDefaults: function () { return Object.assign({}, WAKE_DEF); },
        promptBundle: promptBundle, setPromptBundle: setPromptBundle,
        promptBundleText: promptBundleText, canCallAI: canCallAI
    };
    win.OS_APP_TOOLS = API;
    if (win !== window) window.OS_APP_TOOLS = API;
})();
