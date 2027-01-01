// ----------------------------------------------------------------
// [手機] os_keyrun.js —— 本機 AI 借用接口（2026-11-02）
// 在奧瑞亞開一個限時允許用 key 的接口：只有打開的這段時間，本機 AI 才能借用。
//   打開後限時（預設 30 分鐘）：這台電腦上的 AI（專案的丹）可以把「畫圖」「念台詞」交給奧瑞亞，
//   用她設置裡接好的接口跑，只把圖、音檔交回去；金鑰從頭到尾不離開這個頁面。
// 工作怎麼進來：丹那邊跑一支只在本機的小程式，它在 127.0.0.1:47231 臨時開一個小站排工作；
//   開關開著時這裡去那邊拿（_loop），跑完交回同一站。開關關著＝根本不去拿。127.0.0.1 只有這台電腦連得到。
//   沒走橋（cc-bridge）的 /v1/aurelia 那條：那是住戶的門，45 秒就放棄、不帶音檔，丹也拿不到橋的通行碼。
// 通行碼：每次打開產生一組（三組四碼），只顯示在這一格、只放記憶體（重整就關、碼作廢），她複製給丹。
//   「記住」（12-12）：打勾後不限時，簽名用的那把（由碼算出來、不可匯出的 CryptoKey）存進自己的小資料庫 aurelia_keyrun，
//   碼本身不存；之後只要奧瑞亞開著就自己打開、沿用同一把。關掉開關＝停借並忘掉；「換一組」＝產新碼、舊碼作廢。
//   工作和結果都用它簽名（PBKDF2 → HMAC-SHA256），碼本身不在線上傳：住戶或網頁就算先佔了那個埠、
//   偷看了排隊的工作，也拿不到碼、做不出能用的工作。同一件只做一次（記編號，十分鐘內送來的才收）。
// 只收白名單八種：image（OS_IMAGE_MANAGER.generate）、voice（OS_MINIMAX.synth）、sfx（12-12：OS_ELEVENLABS.soundGen 生音效）、music（12-25：OS_MUSIC_API 做歌、做配樂）、video（12-30：一張或兩張圖生影片，用音樂生成裡 fal 那組金鑰）、text（OS_API 照「哪件事走哪個模型」叫，11-18；12-13 起可帶 channel 直接指定「我的通道」裡的一條）、
//   jev（決策模型，11-18）、nano（12-12：Nano 拆圖改圖，走 OS_EXPR_GRID 的 nanoConns／nanoCall，工作格式跟拆層實驗台「借給丹」那套一樣）。不收程式碼、不回設定或金鑰；
//   找不到接口時列出來的只有名字、模型、編號，沒有網址和金鑰。
// 每件記一行在這一格底下（aurelia_keyrun_log，最近 60 筆；紀錄檔不進備份）；生圖照舊由生圖那支記進 OS_USAGE，
//   念台詞這裡記一筆 kind:'voice'。
// 畫面：系統設置「系統/備份」那一格，os_settings.js 畫好後叫 mount(el)。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    if (win.OS_KEYRUN) { if (win !== window) window.OS_KEYRUN = win.OS_KEYRUN; return; }

    const PORT = 47231;
    const BASE = 'http://127.0.0.1:' + PORT + '/keyrun';
    // 這一頁的身分：同時開著別的借接口頁（拆層台）時，keyrun 記得哪一頁碼對不上、工作就不再交給那頁
    const PAGE_ID = 'a' + Math.random().toString(36).slice(2, 10);
    const LOG_KEY = 'aurelia_keyrun_log';
    const LOG_MAX = 60;
    const SHOW_MAX = 20;
    const OPEN_MIN = 30;           // 打開一次多久
    const MORE_MIN = 30;           // 「多 30 分鐘」
    const LEFT_MAX_MIN = 120;      // 延長最多延到還剩兩小時
    const FRESH_MS = 10 * 60 * 1000;
    const PAYLOAD_MAX = 40 * 1024 * 1024;
    const REF_MAX = 8 * 1024 * 1024;
    const KDF = { salt: 'aurelia-keyrun-v1', iter: 150000 };   // 丹那邊的小程式用同一組
    const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';           // 不放 0O1IL，她抄的時候不會看錯
    const IDLE_MS = 3000;          // 對方沒開站時多久再看一次
    const KEEP_IDLE_MS = 10000;    // 記住模式、對方很久沒來：放慢到十秒看一次（奧瑞亞開著就一直借，別一直敲）
    const KEEP_FLAG = 'aurelia_keyrun_keep';
    const KEEP_DB = 'aurelia_keyrun', KEEP_STORE = 'k';

    // 官方價目（2026-11-02 查的，只拿來估「大概多少錢」）。
    //   GPT 圖片：每百萬 token 的美元（文字輸入／圖片輸入／圖片輸出）；只有接到 OpenAI 官方時才算錢，公益站、代理各算各的。
    //   MiniMax：國際站每百萬字美元、中國站每萬字人民幣；字數用回應的 usage_characters（中日韓字一個算兩個）。
    const IMG_RATES = [
        { re: /^gpt-image-2/i,      t: 5, i: 8,   o: 30 },
        { re: /^gpt-image-1\.5/i,   t: 5, i: 8,   o: 32 },
        { re: /^gpt-image-1-mini/i, t: 2, i: 2.5, o: 8 },
        { re: /^gpt-image-1/i,      t: 5, i: 10,  o: 40 },
    ];
    const TTS_RATES = { io: { turbo: 60, hd: 100 }, cn: { turbo: 2, hd: 3.5 } };

    let _on = false, _until = 0, _code = '', _hkey = null, _keep = false;
    let _offTimer = null, _loopId = 0, _pollCtl = null, _tick = null;
    let _peer = 0, _busy = '';
    let _stats = { n: 0, usd: 0, cny: 0 };
    const _done = new Set();       // 這次打開做過的工作編號
    const _views = new Set();      // 畫面上掛著的格子

    const _enc = new TextEncoder();
    const _sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const _esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const _toast = (msg, type) => { try { win.AUI && win.AUI.toast(msg, { type: type || 'info' }); } catch (e) {} };

    // ── 通行碼與簽名 ──
    function _newCode() {
        const out = [], buf = new Uint8Array(32);
        while (out.length < 12) {
            crypto.getRandomValues(buf);
            for (let i = 0; i < buf.length && out.length < 12; i++) if (buf[i] < 248) out.push(ABC[buf[i] % 31]);   // 248＝31×8，沒有偏差
        }
        return out.slice(0, 4).join('') + '-' + out.slice(4, 8).join('') + '-' + out.slice(8).join('');
    }
    function _norm(code) { return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
    async function _deriveKey(code) {
        const base = await crypto.subtle.importKey('raw', _enc.encode(_norm(code)), 'PBKDF2', false, ['deriveKey']);
        return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: _enc.encode(KDF.salt), iterations: KDF.iter, hash: 'SHA-256' },
            base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign', 'verify']);
    }
    function _hex(buf) { return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join(''); }
    function _unhex(s) {
        s = String(s || '');
        if (!/^[0-9a-f]{64}$/i.test(s)) return null;
        const out = new Uint8Array(32);
        for (let i = 0; i < 32; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
        return out;
    }
    async function _sign(key, str) { return _hex(await crypto.subtle.sign('HMAC', key, _enc.encode(str))); }
    async function _verify(key, str, sig) {
        const b = _unhex(sig);
        if (!b || !key) return false;
        try { return await crypto.subtle.verify('HMAC', key, b, _enc.encode(str)); } catch (e) { return false; }
    }

    // ── 記住：簽名那把存進自己的小資料庫（CryptoKey 不可匯出，頁面裡的程式拿不出碼）──
    function _kdb() {
        return new Promise((resolve, reject) => {
            const rq = indexedDB.open(KEEP_DB, 1);
            rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains(KEEP_STORE)) rq.result.createObjectStore(KEEP_STORE); };
            rq.onsuccess = () => resolve(rq.result);
            rq.onerror = () => reject(rq.error);
        });
    }
    async function _kdo(mode, fn) {
        const db = await _kdb();
        try {
            return await new Promise((resolve, reject) => {
                const tx = db.transaction(KEEP_STORE, mode), st = tx.objectStore(KEEP_STORE);
                const rq = fn(st);
                tx.oncomplete = () => resolve(rq && rq.result);
                tx.onerror = () => reject(tx.error);
            });
        } finally { db.close(); }
    }
    const _keySave = (key) => _kdo('readwrite', st => st.put(key, 'hmac'));
    const _keyLoad = () => _kdo('readonly', st => st.get('hmac'));
    const _keyDrop = () => _kdo('readwrite', st => st.delete('hmac')).catch(() => {});
    function _flag(v) {
        try {
            if (v) { if (win.AUI && win.AUI.lsSet) win.AUI.lsSet(KEEP_FLAG, '1', '借接口記住通行碼'); else localStorage.setItem(KEEP_FLAG, '1'); }
            else localStorage.removeItem(KEEP_FLAG);
        } catch (e) {}
    }
    // 打勾／取消「記住」
    async function keep(v) {
        if (!_on) return false;
        if (v) {
            try { await _keySave(_hkey); } catch (e) { _toast('記不住：' + ((e && e.message) || e), 'error'); _repaint(); return false; }
            _flag(true); _keep = true; _until = Infinity;
            if (_offTimer) { clearTimeout(_offTimer); _offTimer = null; }
        } else {
            await _keyDrop(); _flag(false); _keep = false;
            _until = Date.now() + OPEN_MIN * 60000; _armOff();
        }
        _repaint();
        return true;
    }
    // 換一組：產新碼、記住模式就把新的那把存起來，舊碼馬上作廢
    async function renew() {
        if (!_on) return false;
        const code = _newCode();
        let key;
        try { key = await _deriveKey(code); } catch (e) { _toast('通行碼做不出來：' + ((e && e.message) || e), 'error'); return false; }
        if (_keep) { try { await _keySave(key); } catch (e) { _toast('記不住：' + ((e && e.message) || e), 'error'); return false; } }
        _code = code; _hkey = key; _done.clear();
        _repaint();
        return true;
    }

    // ── 開、關、延長 ──
    //   o.keyFromStore：記住模式自己打開（碼不在了，只有那把）
    async function on(minutes, o) {
        if (_on) return true;
        if (!(win.crypto && crypto.subtle && win.fetch)) { _toast('這個頁面做不了通行碼，借不出去', 'error'); return false; }
        let code = '', key = o && o.keyFromStore;
        if (!key) {
            code = _newCode();
            try { key = await _deriveKey(code); } catch (e) { _toast('通行碼做不出來：' + ((e && e.message) || e), 'error'); return false; }
        }
        _code = code; _hkey = key; _on = true; _keep = !!(o && o.keyFromStore);
        _until = _keep ? Infinity : Date.now() + (minutes > 0 ? minutes : OPEN_MIN) * 60000;
        _done.clear(); _peer = 0; _busy = ''; _stats = { n: 0, usd: 0, cny: 0 };
        if (!_keep) _armOff();
        _loop(++_loopId);
        _repaint();
        return true;
    }
    function off(why) {
        if (!_on) return;
        if (_keep && why === 'hand') { _keyDrop(); _flag(false); }   // 自己關掉開關＝停借，也忘掉記住的那把
        _on = false; _keep = false; _code = ''; _hkey = null; _until = 0; _peer = 0; _busy = '';
        _loopId++;
        if (_offTimer) { clearTimeout(_offTimer); _offTimer = null; }
        if (_pollCtl) { try { _pollCtl.abort(); } catch (e) {} _pollCtl = null; }
        if (why === 'time') _toast('借接口的時間到了，已經關掉');
        _repaint();
    }
    function more() {
        if (!_on || _keep) return;
        _until = Math.min(_until + MORE_MIN * 60000, Date.now() + LEFT_MAX_MIN * 60000);
        _armOff();
        _repaint();
    }
    function _armOff() {
        if (_offTimer) clearTimeout(_offTimer);
        if (_keep) { _offTimer = null; return; }
        _offTimer = setTimeout(() => {
            _offTimer = null;
            if (!_on) return;
            if (Date.now() >= _until - 50) off('time'); else _armOff();   // 背景分頁的計時器會晚，晚了就再排一次
        }, Math.max(0, _until - Date.now()));
    }

    // ── 去對方的小站拿工作 ──
    async function _loop(id) {
        let fails = 0;
        while (_on && id === _loopId) {
            if (Date.now() >= _until) { off('time'); return; }
            const ctl = new AbortController();
            _pollCtl = ctl;
            const t = setTimeout(() => ctl.abort(), 30000);
            const t0 = Date.now();
            let d = null;
            try {
                const r = await fetch(BASE + '/next?p=' + PAGE_ID + '&who=aurelia', { cache: 'no-store', signal: ctl.signal });
                if (r.ok) d = await r.json();
            } catch (e) { d = null; }
            clearTimeout(t);
            if (_pollCtl === ctl) _pollCtl = null;
            if (!_on || id !== _loopId) return;
            if (!d || typeof d !== 'object') {
                fails++;
                await _sleep(fails > 40 ? (_keep ? KEEP_IDLE_MS : IDLE_MS * 2) : IDLE_MS);
                continue;
            }
            fails = 0;
            const first = !_peer;
            _peer = Date.now();
            if (first) _repaint();
            const jobs = Array.isArray(d.jobs) ? d.jobs.slice(0, 5) : [];
            for (const j of jobs) await _take(j);
            if (!jobs.length && Date.now() - t0 < 1000) await _sleep(1000);   // 對方沒有等著回（不是那支小程式）：別一直敲
        }
    }

    async function _take(j) {
        const key = _hkey;   // 做到一半時間到了也用這把交回去
        const payload = (j && typeof j.payload === 'string') ? j.payload : '';
        let job = null;
        if (payload && payload.length <= PAYLOAD_MAX) { try { job = JSON.parse(payload); } catch (e) {} }
        const id = (job && typeof job.id === 'string') ? job.id.slice(0, 48) : '';
        if (!job || !id) return _refuse(id, 'bad');
        if (!_on || !key) return _refuse(id, 'off');
        if (!(await _verify(key, payload, j.sig))) return _refuse(id, 'code');
        if (_done.has(id)) return _refuse(id, 'dup');
        if (!(job.at > 0) || Math.abs(Date.now() - job.at) > FRESH_MS) return _refuse(id, 'old');
        _done.add(id);
        const kind = String(job.kind || '');
        const H = Object.prototype.hasOwnProperty.call(JOBS, kind) ? JOBS[kind] : null;
        if (!H) return _answer(key, id, { ok: false, text: '不收這種工作（只收畫圖 image、念台詞 voice、生音效 sfx、做歌 music、做影片 video、叫文字模型 text、問 Jev jev、叫 Nano nano）。' },
            { kind: '', what: '不收的工作' + (kind ? '：' + kind.slice(0, 24) : ''), quiet: true });
        let args;
        try { args = H.check((job.args && typeof job.args === 'object' && !Array.isArray(job.args)) ? job.args : {}); }
        catch (e) { return _answer(key, id, { ok: false, text: e.message }, { kind: kind, what: H.name }); }
        _busy = H.busy;
        _repaint();
        const t0 = Date.now();
        let res;
        try { res = await H.run(args); } catch (e) { res = { ok: false, text: (e && e.message) || String(e) }; }
        _busy = '';
        res.ms = Date.now() - t0;
        return _answer(key, id, res, { kind: kind, what: H.what(args, res) });
    }

    // 做完（或照規矩不做）的：簽名交回，記一行
    async function _answer(key, id, res, meta) {
        const out = { v: 1, id: id, ok: !!res.ok, text: String(res.text || ''), at: Date.now() };
        if (res.ok && Array.isArray(res.files)) out.files = res.files;
        if (res.cost) out.cost = res.cost;
        if (res.ms) out.ms = res.ms;
        const payload = JSON.stringify(out);
        let sig = '';
        try { sig = key ? await _sign(key, payload) : ''; } catch (e) {}
        const line = _logJob(meta, res);
        const sent = await _post({ payload: payload, sig: sig });
        if (!sent && line) { line.lost = true; _logPatch(line); }
        _repaint();
    }
    // 對不上的（沒碼、碼錯、做過、太舊）：不簽名，只回一句話；同一種連著來只記一行加次數。
    //   tell 回給丹、log 是她畫面上那行（「她」指她自己會很怪，分兩句寫）
    const REFUSE = {
        bad:  { tell: '看不懂這件工作。',                         log: '看不懂的工作' },
        off:  { tell: '借接口的開關沒開。',                       log: '開關沒開的時候送來的' },
        code: { tell: '通行碼不對（要用她這次打開時畫面上那組；記住模式是記住的那組，換過一組就要用新的）。', log: '通行碼不對' },
        dup:  { tell: '這件做過了，不再做第二次。',               log: '同一件又送一次' },
        old:  { tell: '這件工作太舊了，重新送一次。',             log: '太久以前的工作' },
    };
    async function _refuse(id, why) {
        const r = REFUSE[why];
        _logRefuse(why, r.log);
        await _post({ payload: JSON.stringify({ v: 1, id: id, ok: false, text: r.tell, at: Date.now() }), sig: '' });
        _repaint();
    }
    async function _post(body) {
        try {
            const r = await fetch(BASE + '/done', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), cache: 'no-store' });
            return r.ok;
        } catch (e) { return false; }
    }

    // ── 欄位檢查 ──
    function _onlyKeys(a, keys, name) {
        const bad = Object.keys(a).filter(k => keys.indexOf(k) < 0);
        if (bad.length) throw new Error('不認得的欄位：' + bad.slice(0, 5).join('、') + '（' + name + '只收 ' + keys.join('、') + '）');
    }
    function _str(v, max, label, re) {
        if (v == null) return '';
        if (typeof v !== 'string') throw new Error(label + '要是文字');
        const s = v.trim();
        if (s.length > max) throw new Error(label + '太長（最多 ' + max + ' 字）');
        if (s && re && !re.test(s)) throw new Error(label + '的寫法不對');
        return s;
    }
    function _int(v, lo, hi, def, label) {
        if (v == null || v === '') return def;
        const n = Number(v);
        if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(label + '要在 ' + lo + '～' + hi + ' 之間');
        return Math.round(n);
    }
    function _b64Blob(b64, mime) {
        const bin = atob(String(b64).replace(/\s+/g, ''));
        const buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        return new Blob([buf], { type: mime });
    }
    function _blobB64(blob) {
        return new Promise((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => resolve(String(fr.result || '').replace(/^data:[^,]*,/, ''));
            fr.onerror = () => reject(new Error('檔案讀不出來'));
            fr.readAsDataURL(blob);
        });
    }
    function _ext(mime) { return ({ 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'video/mp4': 'mp4', 'text/plain': 'txt', 'application/json': 'json' })[mime] || 'png'; }
    function _chars(s) { return Array.from(String(s || '')).length; }

    // ── 畫圖：用哪組接口 ──
    function _plainName(s) { return String(s || '').replace(/https?:\/\/([^\/\s]+)\S*/g, '$1'); }   // 沒取名的節點名字是網址：只留站名
    function _connItems(IM) {
        let nodes = [];
        try { nodes = JSON.parse(localStorage.getItem('os_img_capi_nodes') || '[]'); } catch (e) {}
        const modelOf = { capi: String((IM.config && IM.config.customApi && IM.config.customApi.model) || '') };
        (Array.isArray(nodes) ? nodes : []).forEach(n => { if (n && n.id) modelOf['capi:' + n.id] = String(n.model || ''); });
        return (IM.connList() || []).map(c => ({ id: c.id, svc: c.svc, name: _plainName(c.name), model: modelOf[c.id] || '' }));
    }
    function _connLine(i) { return i.name + (i.model && i.name.indexOf(i.model) < 0 ? '（' + i.model + '）' : '') + ' [' + i.id + ']'; }
    function _pickConn(IM, q) {
        const items = _connItems(IM);
        if (!q) {   // 沒指定：照「插圖」那一列在用的
            const r = (IM.getRoutes() || {}).scene;
            const hit = (r && r.conn) ? IM._resolveConn(r.conn) : null;
            if (hit) { const it = items.find(i => i.id === r.conn); return { name: it ? it.name : r.conn, opts: hit }; }
            const svc = IM.legacyServiceOf('scene');
            const it = items.find(i => i.svc === svc && i.id.indexOf(':') < 0);
            return { name: it ? it.name : svc, opts: { provider: svc } };
        }
        const ql = q.toLowerCase();
        let hits = items.filter(i => i.id === q);
        if (!hits.length) hits = items.filter(i => i.name.toLowerCase().indexOf(ql) >= 0 || i.model.toLowerCase().indexOf(ql) >= 0);
        if (hits.length > 1) { const exact = hits.filter(i => i.model.toLowerCase() === ql); if (exact.length === 1) hits = exact; }
        // 「自訂接口・目前那組」常常就是某個節點：模型一樣的話算節點那個
        if (hits.length > 1) hits = hits.filter(i => !(i.id === 'capi' && i.model && hits.some(o => o.id.indexOf('capi:') === 0 && o.model === i.model)));
        if (!hits.length) throw new Error('找不到「' + q + '」這組接口。這裡有：' + items.map(_connLine).join('；'));
        if (hits.length > 1) throw new Error('「' + q + '」對到好幾組接口。是哪一組要寫清楚，或直接寫方括號裡的編號：' + hits.map(_connLine).join('；'));
        const opts = IM._resolveConn(hits[0].id);
        if (!opts) throw new Error('「' + hits[0].name + '」這組現在用不了（可能被刪了）');
        return { name: hits[0].name, opts: opts };
    }
    function _imgCost(IM, t0) {
        const u = IM._lastCustomApiUsage;
        if (!u || !(u.at >= t0) || !u.usage) return null;
        const us = u.usage, d = us.input_tokens_details || {};
        const iIn = d.image_tokens | 0;
        const tIn = (d.text_tokens != null) ? (d.text_tokens | 0) : Math.max(0, (us.input_tokens | 0) - iIn);
        const out = us.output_tokens | 0;
        const cost = { tokIn: tIn + iIn, tokOut: out };
        const rate = u.official ? IMG_RATES.find(r => r.re.test(u.model || '')) : null;
        if (rate) cost.usd = (tIn * rate.t + iIn * rate.i + out * rate.o) / 1e6;
        return cost;
    }

    // ── 叫文字模型：直接指定「我的通道」裡的哪一條（12-13）。不寫＝照舊走分流表。
    //   對法跟畫圖挑接口一樣：編號一字不差優先，再找名字、模型；對到好幾條或沒對到就列出來（只列名字、模型、編號，不給網址和金鑰）
    function _pickChannel(S, q) {
        if (!q) return null;
        const list = (S && typeof S.getChannels === 'function' ? S.getChannels() : []).map(c => ({ id: String(c.id), name: String(c.name || '') || _plainName(c.url), model: String(c.model || ''), ok: !!(c.url && c.key) }));
        const line = (c) => (c.name || '（沒取名）') + (c.model && c.name.indexOf(c.model) < 0 ? '（' + c.model + '）' : '') + ' [' + c.id + ']' + (c.ok ? '' : '・沒填完');
        if (!list.length) throw new Error('還沒有自訂通道（設置 → AI 模型 → 副模型頁下面「我的通道」）');
        const ql = q.toLowerCase();
        let hits = list.filter(c => c.id === q);
        if (!hits.length) hits = list.filter(c => c.name.toLowerCase().indexOf(ql) >= 0 || c.model.toLowerCase().indexOf(ql) >= 0);
        if (hits.length > 1) { const exact = hits.filter(c => c.name.toLowerCase() === ql || c.model.toLowerCase() === ql); if (exact.length === 1) hits = exact; }
        if (!hits.length) throw new Error('找不到「' + q + '」這條通道。這裡有：' + list.map(line).join('；'));
        if (hits.length > 1) throw new Error('「' + q + '」對到好幾條通道，寫清楚或直接寫方括號裡的編號：' + hits.map(line).join('；'));
        if (!hits[0].ok) throw new Error('「' + hits[0].name + '」這條通道網址或金鑰沒填完');
        return hits[0];
    }

    // ── 念台詞：花多少 ──
    function _ttsCost(MM, t0) {
        const info = typeof MM.lastInfo === 'function' ? MM.lastInfo() : null;
        const cfg = typeof MM.getConfig === 'function' ? MM.getConfig() : {};
        const model = (info && info.model) || cfg.speechModel || '';
        const chars = (info && info.at >= t0 && info.chars != null) ? (info.chars | 0) : null;
        const cost = { model: model };
        if (chars != null) {
            cost.chars = chars;
            const tier = /hd/i.test(model) ? 'hd' : 'turbo';
            if (((info && info.provider) || cfg.provider) === 'io') cost.usd = chars * TTS_RATES.io[tier] / 1e6;
            else cost.cny = chars * TTS_RATES.cn[tier] / 1e4;
        }
        return cost;
    }
    function _noteVoice(cost, ok) {
        try { win.OS_USAGE && win.OS_USAGE.note({ kind: 'voice', source: 'minimax', model: (cost && cost.model) || '', chars: (cost && cost.chars) || 0, ok: ok }); } catch (e) {}
    }

    // ── 白名單：只有這幾種 ──
    const IMG_KEYS = ['prompt', 'conn', 'width', 'height', 'quality', 'type', 'raw', 'model', 'refs', 'comic'];   // comic：true＝這張是漫畫頁；不認得漫畫頁的舊版會因為多這一格直接退件，不會照樣畫
    const QUALITY_NAME = { low: '低畫質', medium: '中畫質', high: '高畫質' };
    const VOICE_KEYS = ['text', 'voice', 'lang', 'speed', 'emotion'];
    const SFX_KEYS = ['text', 'duration', 'influence', 'loop'];
    const MUSIC_KEYS = ['prompt', 'conn', 'model'];
    const VIDEO_KEYS = ['prompt', 'start', 'end', 'duration', 'resolution', 'conn', 'model', 'draft'];
    // 做影片收哪幾顆：每家欄位名字都不一樣，所以一顆一列；usd＝每秒官方價（2026-12-30 fal 頁面上的）
    const VIDEO_MODELS = [
        { id: 'kling/v4.5-preview/image-to-video', name: 'Kling 4.5', usd: { '480p': 0.066, '1080p': 0.246 },
          body: (a) => Object.assign({ start_image_url: a.start, duration: a.duration, resolution: a.resolution }, a.prompt ? { prompt: a.prompt } : {}, a.end ? { end_image_url: a.end } : {}) },
    ];
    // 草稿升級：480p 那支回的草稿編號送過去，換回同一支的 1080p（同一個帳號、14 天內）；只收編號，圖和描述都不用再給。
    //   也可以給那支草稿的「請求編號」（fal 請求頁上那串 uuid），這裡用同一把金鑰查回草稿編號。🚨 能升多久看回來的 draft_expires_at，量到的是一小時，不是頁面寫的 14 天
    const FAL_REQ = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
    async function _draftOf(c, id) {
        const r = await fetch(c.url + 'kling/v4.5-preview/requests/' + id, { headers: { Authorization: 'Key ' + c.apiKey }, credentials: 'omit' }).catch(() => null);
        const d = r ? await r.json().catch(() => null) : null;
        if (!r || !r.ok || !d || !d.draft_id) throw new Error('查不到那次請求的草稿編號（' + (r ? r.status : '連不上') + '），沒有送出去。');
        return String(d.draft_id);
    }
    const VIDEO_DRAFT = { id: 'kling/v4.5-preview/draft-to-video', name: 'Kling 4.5 草稿升級', usd: { '1080p': 0.246 }, body: (a) => ({ draft_id: a.draft }) };
    const VIDEO_WAIT_MS = 15 * 60 * 1000;
    // fal 回的錯誤：講原因（內容被擋、圖太小、沒餘額），丹才知道要改什麼
    function _falSay(status, data) {
        const d = data && data.detail, one = Array.isArray(d) ? d[0] : d;
        const msg = String((one && (one.msg || one.message)) || (typeof d === 'string' ? d : '') || (data && (data.message || data.error)) || '').slice(0, 300);
        if (status === 401) return 'fal 說金鑰不對。';
        if (status === 403 && /balance|locked/i.test(msg)) return 'fal 的餘額用完了。';
        if (status === 403) return 'fal 說這把金鑰不能用這個模型。' + msg;
        return 'fal 沒做成（' + status + '）。' + msg;
    }
    const TEXT_KEYS = ['system', 'user', 'task', 'via', 'channel'];
    const JEV_KEYS = ['state', 'questions'];
    const JOBS = {
        image: {
            name: '畫圖', busy: '正在畫圖…',
            check(a) {
                _onlyKeys(a, IMG_KEYS, '畫圖');
                const prompt = _str(a.prompt, 4000, '要畫什麼（prompt）');
                if (!prompt) throw new Error('少了要畫什麼（prompt）');
                if (a.raw != null && typeof a.raw !== 'boolean') throw new Error('raw 要是 true 或 false');
                if (a.comic && !(win.OS_COMIC && win.OS_COMIC.is(prompt))) throw new Error('標了漫畫頁（comic），但這段不是漫畫頁的格式');
                const refs = a.refs == null ? [] : a.refs;
                if (!Array.isArray(refs) || refs.length > 4) throw new Error('參考圖（refs）最多 4 張');
                return {
                    prompt: prompt,
                    conn: _str(a.conn, 120, '接口（conn）'),
                    width: _int(a.width, 256, 2048, 1024, '寬（width）'),
                    height: _int(a.height, 256, 2048, 1024, '高（height）'),
                    quality: _str(a.quality, 10, '畫質（quality）', /^(low|medium|high)$/),
                    type: _str(a.type, 10, '用途（type）', /^(scene|char|bg|item)$/) || 'scene',
                    raw: a.raw !== false,   // 預設原樣送：不接她自己故事用的底詞
                    model: _str(a.model, 80, '模型（model）', /^[\w.\-:\/]+$/),
                    refs: refs.map((r, i) => {
                        if (!r || typeof r !== 'object') throw new Error('第 ' + (i + 1) + ' 張參考圖讀不出來');
                        const b64 = typeof r.b64 === 'string' ? r.b64 : '';
                        if (!b64 || b64.length > REF_MAX || !/^[A-Za-z0-9+/=\s]+$/.test(b64)) throw new Error('第 ' + (i + 1) + ' 張參考圖讀不出來（最多 6MB）');
                        return {
                            name: _str(r.name, 60, '參考圖的名字') || ('reference ' + (i + 1)),
                            mime: _str(r.mime, 20, '參考圖的格式', /^image\/(png|jpeg|webp)$/) || 'image/png',
                            b64: b64,
                        };
                    }),
                };
            },
            async run(a) {
                const IM = win.OS_IMAGE_MANAGER;
                if (!IM || typeof IM.generate !== 'function') throw new Error('這個頁面沒有生圖');
                const pick = _pickConn(IM, a.conn);
                const opts = Object.assign({ width: a.width, height: a.height, raw: a.raw, force: true }, pick.opts);
                if (a.model) opts.model = a.model;
                const capi = opts.provider === 'custom_api';
                if (a.refs.length && !capi) throw new Error('「' + pick.name + '」不收參考圖（只有自訂接口收）');
                if (capi && (a.quality || a.refs.length)) {
                    opts.customApi = Object.assign({}, opts.customApi || (IM.config && IM.config.customApi) || {});
                    if (a.quality) opts.customApi.quality = a.quality;
                    if (a.refs.length) {
                        opts.customApi.refImages = true;
                        opts.refBlobs = a.refs.map(r => ({ name: r.name, kind: 'char', blob: _b64Blob(r.b64, r.mime) }));
                    }
                }
                const t0 = Date.now();
                const url = await IM.generate(a.prompt, a.type, opts);
                if (!url) {
                    const le = IM._lastCustomApiError;
                    throw new Error((capi && le && le.at >= t0 && le.msg) ? le.msg : '「' + pick.name + '」沒回圖（到奧瑞亞的圖片設置試試這組接口）');
                }
                const blob = await (await fetch(url)).blob();
                const mime = /^image\//.test(blob.type) ? blob.type : 'image/png';
                return { ok: true, text: '畫好了（' + pick.name + '）', conn: pick.name,
                    files: [{ name: 'image.' + _ext(mime), mime: mime, b64: await _blobB64(blob) }], cost: _imgCost(IM, t0) };
            },
            what(a, res) { return ['畫圖', res.conn || a.conn, a.width + '×' + a.height, QUALITY_NAME[a.quality]].filter(Boolean).join('・'); },
        },
        voice: {
            name: '念台詞', busy: '正在念台詞…',
            check(a) {
                _onlyKeys(a, VOICE_KEYS, '念台詞');
                const text = _str(a.text, 2000, '台詞（text）');
                if (!text) throw new Error('少了要念的台詞（text）');
                const voice = _str(a.voice, 120, '聲音（voice）', /^[\w.\-]+$/);
                if (!voice) throw new Error('少了用哪個聲音（voice，填聲音的編號）');
                let speed;
                if (a.speed != null) {
                    speed = Number(a.speed);
                    if (!(speed >= 0.5 && speed <= 2)) throw new Error('語速（speed）要在 0.5～2 之間');
                }
                return {
                    text: text, voice: voice, speed: speed,
                    lang: _str(a.lang, 40, '語言（lang）', /^[A-Za-z][A-Za-z ,_\-]*$/),
                    emotion: _str(a.emotion, 20, '情緒（emotion）', /^(happy|sad|angry|fearful|disgusted|surprised|calm|fluent|neutral|whisper)$/),
                };
            },
            async run(a) {
                const MM = win.OS_MINIMAX;
                if (!MM || typeof MM.synth !== 'function') throw new Error('這個頁面沒有 MiniMax 語音');
                const o = {};
                if (a.lang) o.language_boost = a.lang;
                if (a.speed != null) o.speed = a.speed;
                if (a.emotion) o.emotion = a.emotion;
                const t0 = Date.now();
                let blob;
                try { blob = await MM.synth(a.text, a.voice, o); }
                catch (e) {
                    _noteVoice(_ttsCost(MM, t0), false);
                    const m = (e && e.message) || String(e);
                    throw new Error(m === 'NO_KEY' ? 'MiniMax 還沒填金鑰（奧瑞亞設置的語音那頁）'
                        : m === 'NO_VOICE' ? '少了聲音編號'
                        : m === 'NOTHING_TO_SAY' ? '這句清掉括號、標點之後沒有字可以念' : m);
                }
                const cost = _ttsCost(MM, t0);
                _noteVoice(cost, true);
                return { ok: true, text: '念好了', files: [{ name: 'voice.mp3', mime: 'audio/mpeg', b64: await _blobB64(blob) }], cost: cost };
            },
            what(a) { return ['念台詞', a.voice, _chars(a.text) + ' 字'].join('・'); },
        },
        // 12-12 加：生音效，走她語音設置裡 ElevenLabs 那把金鑰（OS_ELEVENLABS.soundGen），一件一段 mp3。
        //   描述寫英文；秒數不給＝讓它自己決定。記帳記一筆 kind:'voice'、source:'elevenlabs'、model:'sfx'。
        sfx: {
            name: '生音效', busy: '正在生音效…',
            check(a) {
                _onlyKeys(a, SFX_KEYS, '生音效');
                const text = _str(a.text, 450, '音效描述（text）');
                if (!text) throw new Error('少了音效描述（text）');
                const out = { text: text };
                if (a.duration != null) {
                    const d = Number(a.duration);
                    if (!(d >= 0.5 && d <= 30)) throw new Error('秒數（duration）要在 0.5～30 之間');
                    out.duration = d;
                }
                if (a.influence != null) {
                    const p = Number(a.influence);
                    if (!(p >= 0 && p <= 1)) throw new Error('照字面程度（influence）要在 0～1 之間');
                    out.influence = p;
                }
                if (a.loop != null) out.loop = a.loop === true || a.loop === 'true';
                return out;
            },
            async run(a) {
                const EL = win.OS_ELEVENLABS;
                if (!EL || typeof EL.soundGen !== 'function') throw new Error('這個頁面沒有 ElevenLabs');
                const note = (ok) => { try { win.OS_USAGE && win.OS_USAGE.note({ kind: 'voice', source: 'elevenlabs', model: 'sfx', chars: 0, ok: ok }); } catch (e) {} };
                let blob;
                try { blob = await EL.soundGen(a.text, { duration: a.duration, influence: a.influence, loop: a.loop }); }
                catch (e) {
                    note(false);
                    const m = (e && e.message) || String(e);
                    throw new Error(m === 'NO_KEY' ? 'ElevenLabs 還沒填金鑰（奧瑞亞設置的語音那頁）' : m);
                }
                note(true);
                return { ok: true, text: '生好了', files: [{ name: 'sfx.mp3', mime: 'audio/mpeg', b64: await _blobB64(blob) }] };
            },
            what(a) { return ['生音效', a.duration ? a.duration + ' 秒' : '', a.text.slice(0, 40)].filter(Boolean).join('・'); },
        },
        // 12-25 加：做歌、做配樂，走設置→AI 模型→音樂生成存的節點（conn 不寫＝現在用的那組），一件一首。
        //   prompt 一整段英文（純配樂寫 Instrumental only.；有歌詞的接在「Lyrics:」後面）。記帳記一筆 kind:'voice'、source:'music'。
        music: {
            name: '做歌', busy: '正在做歌…',
            check(a) {
                _onlyKeys(a, MUSIC_KEYS, '做歌');
                const prompt = _str(a.prompt, 5000, '歌的描述（prompt）');
                if (!prompt) throw new Error('少了歌的描述（prompt）');
                const M = win.OS_MUSIC_API;
                if (!M || typeof M.singWith !== 'function') throw new Error('這個頁面還沒有音樂生成');
                const got = M.pick(_str(a.conn, 80, '哪一組音樂接口（conn）'));
                if (!got.conn) throw new Error((got.many ? '對到好幾組音樂接口。' : '找不到這組音樂接口。') + '這裡有：' + (got.list.join('、') || '（一組都沒存）'));
                const c = Object.assign({}, got.conn), model = _str(a.model, 80, '模型（model）', /^[\w.\-:\/]+$/);
                if (model) c.model = model;
                if (!c.apiKey) throw new Error('音樂生成還沒填金鑰（設置 → AI 模型 → 音樂生成）');
                return { prompt: prompt, c: c, name: got.name };
            },
            async run(a) {
                const M = win.OS_MUSIC_API;
                const note = (ok) => { try { win.OS_USAGE && win.OS_USAGE.note({ kind: 'voice', source: 'music', model: a.c.model, chars: 0, ok: ok }); } catch (e) {} };
                let blob;
                try {
                    const r = await fetch((await M.singWith(a.c, a.prompt)).url, { credentials: 'omit' });
                    blob = r.ok ? await r.blob() : null;
                    if (!blob || !blob.size) throw new Error('歌做好了但抓不下來');
                } catch (e) { note(false); throw new Error((e && e.message) || String(e)); }
                note(true);
                const mime = /wav/.test(blob.type) ? 'audio/wav' : 'audio/mpeg', usd = M.costOf(a.c);
                return { ok: true, text: '做好了（' + a.c.model + '）', files: [{ name: 'music.' + _ext(mime), mime: mime, b64: await _blobB64(blob) }], cost: usd ? { usd: usd } : null };
            },
            what(a) { return ['做歌', a.name, a.c.model].filter(Boolean).join('・'); },
        },
        // 12-30 加：圖生影片（start＝第一格，end＝最後一格可不給），一件一支。金鑰用音樂生成裡 fal 那組，圖直接塞在工作裡送。
        //   畫質預設 480p 草稿（便宜將近四倍）；記帳記一筆 kind:'image'、source:'fal_video'。
        video: {
            name: '做影片', busy: '正在做影片…',
            check(a) {
                _onlyKeys(a, VIDEO_KEYS, '做影片');
                const pic = (r, label) => {
                    const b64 = r && typeof r.b64 === 'string' ? r.b64.replace(/\s+/g, '') : '';
                    if (!b64 || b64.length > REF_MAX || !/^[A-Za-z0-9+/=]+$/.test(b64)) throw new Error(label + '讀不出來（最多 6MB）');
                    return 'data:' + (_str(r.mime, 20, label + '的格式', /^image\/(png|jpeg|webp)$/) || 'image/png') + ';base64,' + b64;
                };
                const draft = _str(a.draft, 2000, '草稿編號（draft）', /^[\w.=:+\/-]+$/);
                if (draft && ['start', 'end', 'prompt', 'resolution', 'model'].some(k => a[k])) throw new Error('草稿升級只收草稿編號（draft）和秒數（duration，算錢用），圖、描述、畫質都不用給');
                if (!draft && !a.start) throw new Error('少了開頭那張圖（start）');
                const prompt = _str(a.prompt, 5000, '怎麼動（prompt）');
                if (a.end && !prompt) throw new Error('有給結尾那張圖的話，一定要寫怎麼動（prompt）');
                const model = _str(a.model, 80, '模型（model）');
                const m = draft ? VIDEO_DRAFT : model ? VIDEO_MODELS.find(x => x.id === model) : VIDEO_MODELS[0];
                if (!m) throw new Error('做影片沒有這顆模型。這裡有：' + VIDEO_MODELS.map(x => x.name + '（' + x.id + '）').join('；'));
                const M = win.OS_MUSIC_API;
                if (!M || typeof M.falConn !== 'function') throw new Error('這個頁面還沒有 fal 的接法');
                const got = M.falConn(_str(a.conn, 80, '哪一組 fal（conn）'));
                if (!got.conn) throw new Error((got.many ? '對到好幾組 fal。' : '找不到能用的 fal。') + '設置 → AI 模型 → 音樂生成要有一組填了金鑰的 fal。這裡有：' + ((got.list || []).join('、') || '（一組都沒有）'));
                if (draft) return { draft: draft, duration: _int(a.duration, 0, 45, 0, '秒數（duration）'), resolution: '1080p', c: got.conn, m: m };
                return { prompt: prompt, start: pic(a.start, '開頭那張圖'), end: a.end ? pic(a.end, '結尾那張圖') : '',
                    duration: _int(a.duration, 3, 45, 5, '秒數（duration）'), resolution: _str(a.resolution, 10, '畫質（resolution）', /^(480p|1080p)$/) || '480p', c: got.conn, m: m };
            },
            async run(a) {
                if (win.OS_MOCK && win.OS_MOCK.on && win.OS_MOCK.on()) throw new Error('假回覆測試開著，影片沒有真的送出去。');
                const note = (ok) => { try { win.OS_USAGE && win.OS_USAGE.note({ kind: 'image', source: 'fal_video', model: a.m.id, ok: ok }); } catch (e) {} };
                let blob, out;
                try {
                    if (a.draft && FAL_REQ.test(a.draft)) a.draft = await _draftOf(a.c, a.draft);
                    out = await win.OS_MUSIC_API.falRun(a.c, a.m.id, a.m.id, a.m.body(a), () => true, { ms: VIDEO_WAIT_MS, say: _falSay });
                    const url = out && out.video && out.video.url;
                    if (typeof url !== 'string' || !/^https:\/\//.test(url)) throw new Error('fal 做完了，但沒有給影片。');
                    const r = await fetch(url, { credentials: 'omit' }).catch(() => null);
                    blob = r && r.ok ? await r.blob() : null;
                    if (!blob || !blob.size) throw new Error('影片做好了但抓不下來。網址：' + url);
                } catch (e) { note(false); throw e; }
                note(true);
                const usd = (a.m.usd[a.resolution] || 0) * a.duration;
                return { ok: true, text: '做好了（' + a.m.name + '，' + (a.duration ? a.duration + ' 秒 ' : '') + a.resolution + (out.draft_id ? '，草稿編號 ' + String(out.draft_id).slice(0, 2000) + (out.draft_expires_at ? '，' + new Date(out.draft_expires_at).toLocaleString('zh-TW', { hour12: false }) + ' 前要升級' : '') : '') + '）',     // 編號少一個字就不能升級，不准截短
                    files: [{ name: 'video.mp4', mime: 'video/mp4', b64: await _blobB64(blob) }], cost: usd ? { usd: usd } : null };
            },
            what(a) { return ['做影片', a.m && a.m.name, a.duration ? a.duration + ' 秒' : '', a.resolution].filter(Boolean).join('・'); },
        },
        // 11-18 加：叫文字模型、問 Jev（世界門場記表要先拿舊章考「判岔路準不準」）。
        //   照她設置裡「哪件事走哪個模型」那張表走（task＝那一列，預設 extract＝每輪記狀態那通），回覆存成文字檔交回。
        //   叫模型的記帳照舊由 OS_API 那邊記；Jev 記進 OS_JEV_USAGE（tag keyrun）。
        text: {
            name: '叫文字模型', busy: '正在叫文字模型…',
            check(a) {
                _onlyKeys(a, TEXT_KEYS, '叫文字模型');
                const user = _str(a.user, 60000, '要送的內容（user）');
                if (!user) throw new Error('少了要送的內容（user）');
                const S = win.OS_SETTINGS;
                const tasks = (S && Array.isArray(S.LLM_TASKS)) ? S.LLM_TASKS : [];
                const task = _str(a.task, 40, '哪件事（task）', /^[\w\-]+$/) || 'extract';
                const row = tasks.find(t => t.id === task);
                if (tasks.length && !row) throw new Error('「' + task + '」不是「模型分配」裡的一列。這裡有：' + tasks.map(t => t.id + '（' + t.name + '）').join('、'));
                const via = _str(a.via, 10, '走哪個入口（via）', /^(sec|main)$/) || 'sec';
                const ch = _pickChannel(S, _str(a.channel, 80, '哪條自訂通道（channel）'));
                return { system: _str(a.system, 20000, '系統指令（system）'), user: user, task: task, taskName: row ? row.name : task, via: via,
                    channel: ch ? ch.id : '', channelName: ch ? ch.name : '' };
            },
            async run(a) {
                const API = win.OS_API, S = win.OS_SETTINGS;
                const messages = (a.system ? [{ role: 'system', content: a.system }] : []).concat([{ role: 'user', content: a.user }]);
                // 指定了自訂通道：直接用那條的設定叫 chat（noRoute＝不再被分流表換掉；task 照記帳、前置指令卡照那件事挑的）
                let fn;
                if (a.channel) {
                    const cfg = S && S.getChannelConfig ? S.getChannelConfig(a.channel, a.task) : null;
                    if (!cfg) throw new Error('「' + a.channelName + '」這條通道現在用不了（被刪了或網址、金鑰沒填）');
                    if (!API || typeof API.chat !== 'function') throw new Error('這個頁面叫不到文字模型');
                    fn = (msgs, onChunk, onFinish, onError, opts) => API.chat(msgs, cfg, onChunk, onFinish, onError, Object.assign({ stream: true, noRoute: true }, opts));
                } else {
                    fn = API && (a.via === 'main' ? API.chatMain : API.chatSecondary);
                    if (typeof fn !== 'function') throw new Error('這個頁面叫不到文字模型');
                }
                const reply = await new Promise((resolve, reject) => {
                    let done = false;
                    const timer = setTimeout(() => { if (done) return; done = true; reject(new Error('模型 5 分鐘沒回')); }, 300000);
                    fn.call(API, messages, null,
                        (t) => { if (done) return; done = true; clearTimeout(timer); resolve(String(t == null ? '' : t)); },
                        (e) => { if (done) return; done = true; clearTimeout(timer); reject(e instanceof Error ? e : new Error(String((e && e.message) || e))); },
                        { task: a.task });
                });
                if (!reply.trim()) throw new Error('模型回了空的');
                return { ok: true, text: '回好了（' + _chars(reply) + ' 字）',
                    files: [{ name: 'reply.txt', mime: 'text/plain', b64: await _blobB64(new Blob([reply], { type: 'text/plain' })) }] };
            },
            what(a) { return ['叫文字模型', a.taskName, a.channel ? '通道 ' + a.channelName : '', _chars(a.system) + _chars(a.user) + ' 字'].filter(Boolean).join('・'); },
        },
        jev: {
            name: '問 Jev', busy: '正在問 Jev…',
            check(a) {
                _onlyKeys(a, JEV_KEYS, '問 Jev');
                const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
                if (!obj(a.state)) throw new Error('state 要是一個物件');
                if (JSON.stringify(a.state).length > 60000) throw new Error('state 太長（最多 6 萬字）');
                if (!obj(a.questions)) throw new Error('questions 要是一個物件');
                const ids = Object.keys(a.questions);
                if (!ids.length || ids.length > 10) throw new Error('一次問 1～10 題（Jev 一批太多題常常失敗）');
                const questions = {};
                ids.forEach(id => {
                    if (!/^[\w\-]{1,40}$/.test(id)) throw new Error('題目代號「' + id.slice(0, 20) + '」只能用英文字母、數字、底線');
                    const q = a.questions[id];
                    if (!obj(q)) throw new Error(id + ' 要是一個物件');
                    _onlyKeys(q, ['type', 'instructions', 'criteria'], '每一題');
                    const type = _str(q.type, 10, id + ' 的題型（type）', /^(boolean|choice|score)$/);
                    if (!type) throw new Error(id + ' 少了題型（boolean、choice、score）');
                    const ins = _str(q.instructions, 2000, id + ' 的題目（instructions）');
                    if (!ins) throw new Error(id + ' 少了題目（instructions）');
                    const out = { type: type, instructions: ins };
                    if (q.criteria != null) {
                        const c = q.criteria;
                        const list = Array.isArray(c) ? c : (obj(c) ? Object.keys(c) : null);
                        if (!list || list.length > 30 || JSON.stringify(c).length > 8000) throw new Error(id + ' 的選項（criteria）最多 30 個');
                        out.criteria = c;
                    }
                    questions[id] = out;
                });
                return { state: a.state, questions: questions };
            },
            async run(a) {
                const J = win.OS_JEV_CONN;
                if (!J || !J.ready()) throw new Error('Jev 還沒接（設置 → AI 模型 → 決策模型那三格要填）');
                const c = J.get();
                const ctrl = new AbortController();
                const timer = setTimeout(() => ctrl.abort(), 30000);
                let res, data = null;
                try {
                    res = await fetch(c.url, {
                        method: 'POST',
                        headers: { 'Authorization': 'Bearer ' + c.key, 'Content-Type': 'application/json' },
                        body: JSON.stringify({ model: c.model, state: a.state, questions: a.questions }),
                        signal: ctrl.signal,
                    });
                    data = await res.json().catch(() => null);
                } catch (e) {
                    throw new Error(ctrl.signal.aborted ? 'Jev 30 秒沒回' : ((e && e.message) || String(e)));
                } finally { clearTimeout(timer); }
                const ok = !!(res && res.ok && data && data.answers);
                try { win.OS_JEV_USAGE && win.OS_JEV_USAGE.add('keyrun', data, ok); } catch (e) {}
                if (!ok) throw new Error('Jev 沒回答：' + ((data && data.error && (data.error.message || data.error)) || ('HTTP ' + (res ? res.status : '?'))));
                const gw = data.providerMetadata && data.providerMetadata.gateway;
                const cost = (gw && typeof gw.cost === 'number') ? { usd: gw.cost } : null;
                const json = JSON.stringify({ answers: data.answers }, null, 1);
                return { ok: true, text: '答好了（' + Object.keys(data.answers).length + ' 題）', cost: cost,
                    files: [{ name: 'answers.json', mime: 'application/json', b64: await _blobB64(new Blob([json], { type: 'application/json' })) }] };
            },
            what(a) { return ['問 Jev', Object.keys(a.questions).length + ' 題'].join('・'); },
        },
        // Nano 拆圖改圖（12-12）：工作格式照拆層實驗台「借給丹」那套（{ prompt, images:[dataURL…], size, label }），
        //   回每一張圖＋模型的話，text 尾巴接 TOKENS {…}（丹那邊照價目算錢；Vertex 不回錢）。
        //   用哪組金鑰：conn 寫名字或編號；不寫＝角色中心「生表情」選的那組（沒選就自己貼的 Vertex，再沒有就第一組有金鑰的）
        nano: {
            name: '叫 Nano',
            busy: '在叫 Nano…',
            check(a) {
                _onlyKeys(a, ['prompt', 'images', 'size', 'label', 'conn'], 'nano ');
                const prompt = _str(a.prompt, 20000, 'prompt');
                if (!prompt) throw new Error('少了 prompt');
                if (!Array.isArray(a.images) || !a.images.length || a.images.length > 4) throw new Error('images 要是 1～4 張圖');
                const images = a.images.map((u, i) => {
                    if (typeof u !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(u)) throw new Error('第 ' + (i + 1) + ' 張圖要是 data:image 的 png／jpeg／webp');
                    if (u.length > REF_MAX * 1.4) throw new Error('第 ' + (i + 1) + ' 張圖太大');
                    return u;
                });
                return { prompt, images, size: /^(1K|2K|4K)$/.test(a.size || '') ? a.size : '1K', label: _str(a.label, 60, 'label'), conn: _str(a.conn, 80, 'conn') };
            },
            async run(a) {
                const G = win.OS_EXPR_GRID;
                if (!G || typeof G.nanoCall !== 'function' || typeof G.nanoConns !== 'function') throw new Error('這裡沒有 Nano 的接法（表情那支沒載到）');
                const list = G.nanoConns().filter(c => c.key);
                if (!list.length) throw new Error('奧瑞亞裡沒有 Nano 能用的接口（設置 → 圖片 → 自訂接口存一組 Gemini／Vertex／OpenRouter 的）');
                let conn = null;
                if (a.conn) {
                    const ql = a.conn.toLowerCase();
                    const hits = list.filter(c => c.id === a.conn || c.name.toLowerCase().indexOf(ql) >= 0);
                    if (hits.length !== 1) throw new Error((hits.length ? '「' + a.conn + '」對到好幾組' : '找不到「' + a.conn + '」') + '。這裡有：' + list.map(c => c.name + ' [' + c.id + ']').join('；'));
                    conn = hits[0];
                } else {
                    const M = win.OS_IMAGE_MANAGER, cur = (M && M.blankConn) ? M.blankConn() : null;   // 沒指定：先用「表情擦五官」那列選的那組
                    conn = (cur && list.find(c => c.id === cur.id)) || list[0];
                }
                const v = await G.nanoCall(conn, a.images, a.prompt, a.size);
                const pics = (v.images && v.images.length ? v.images : [v.image]).filter(u => /^data:image\//.test(u || ''));
                if (!pics.length) throw new Error('Nano 沒回圖');
                const u = v.usage || {};
                const usage = { cost: u.cost != null ? u.cost : null, prompt: u.promptTokenCount || u.prompt_tokens || 0, out: u.candidatesTokenCount || u.completion_tokens || 0, think: u.thoughtsTokenCount || 0, total: u.totalTokenCount || u.total_tokens || 0 };
                const mimeOf = (p) => (p.match(/^data:([^;]+)/) || [0, 'image/png'])[1];
                return { ok: true, text: (v.text ? v.text + '\n' : '') + 'TOKENS ' + JSON.stringify(usage), cost: u.cost != null ? { usd: +u.cost } : null,
                    files: pics.map(p => ({ name: 'nano.' + _ext(mimeOf(p)), mime: mimeOf(p), b64: p.split(',')[1] })) };
            },
            what(a, res) { return ['叫 Nano', a.label, (res && res.files ? res.files.length + ' 張' : '')].filter(Boolean).join('・'); },
        },
    };

    // ── 記錄 ──
    function _logLoad() {
        try { const v = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
    }
    function _logSave(list) {
        try { win.AUI && win.AUI.lsSet(LOG_KEY, JSON.stringify(list.slice(0, LOG_MAX)), '借接口的記錄'); } catch (e) {}
    }
    function _logJob(meta, res) {
        const c = res.cost || {};
        const line = { t: Date.now(), kind: meta.kind || '', what: String(meta.what || '').slice(0, 120), ok: !!res.ok };
        // 她畫面上只放第一句：後面那串（可以用的接口、編號）是寫給丹挑的
        if (!res.ok && !meta.quiet) line.err = String(res.text || '').split(/(?<=。)/)[0].slice(0, 160);
        if (typeof c.usd === 'number') line.usd = c.usd;
        if (typeof c.cny === 'number') line.cny = c.cny;
        if (res.ms) line.ms = res.ms;
        const list = _logLoad();
        list.unshift(line);
        _logSave(list);
        if (res.ok) {
            _stats.n++;
            if (line.usd) _stats.usd += line.usd;
            if (line.cny) _stats.cny += line.cny;
        }
        return line;
    }
    function _logPatch(line) {
        const list = _logLoad();
        const hit = list.find(x => x.t === line.t && x.what === line.what);
        if (hit) { Object.assign(hit, line); _logSave(list); }
    }
    function _logRefuse(why, text) {
        const list = _logLoad();
        const last = list[0];
        if (last && last.why === why && Date.now() - last.t < 10 * 60000) { last.n = (last.n || 1) + 1; last.t = Date.now(); }
        else list.unshift({ t: Date.now(), why: why, what: '擋下：' + text, ok: false, n: 1 });   // text＝REFUSE 裡給她看的那句
        _logSave(list);
    }
    function clearLog() { _logSave([]); _repaint(); }

    // ── 畫面 ──
    function _money(usd, cny) {
        const f = (n) => n >= 0.01 ? n.toFixed(3) : n.toFixed(4);
        const out = [];
        if (usd) out.push('US$' + f(usd));
        if (cny) out.push('¥' + f(cny));
        return out.join('＋');
    }
    function _left() {
        const s = Math.max(0, Math.ceil((_until - Date.now()) / 1000));
        const p = (n) => String(n).padStart(2, '0');
        const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
        return '還剩 ' + (h ? h + ':' + p(m) : m) + ':' + p(s % 60);
    }
    function _stateText() {
        if (_busy) return _busy;
        if (_peer && Date.now() - _peer < 45000) return '對方連上了，等工作進來';
        return '等對方來拿工作…';
    }
    function _when(t) {
        const d = new Date(t), now = new Date(), p = (n) => String(n).padStart(2, '0');
        const hm = p(d.getHours()) + ':' + p(d.getMinutes());
        return d.toDateString() === now.toDateString() ? hm : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
    }
    function _lineHtml(x) {
        const icon = x.why ? 'fa-solid fa-ban' : (x.ok ? 'fa-solid fa-check' : 'fa-solid fa-xmark');
        const cls = x.why ? 'is-block' : (x.ok ? 'is-ok' : 'is-fail');
        const what = x.what + (x.n > 1 ? '（' + x.n + ' 次）' : '');
        const note = x.lost ? '處理完成，但連線已中斷，無法傳回結果' : (x.err || '');
        return '<div class="keyrun-line ' + cls + '"><i class="' + icon + '"></i>'
            + '<span class="keyrun-when">' + _esc(_when(x.t)) + '</span>'
            + '<span class="keyrun-what">' + _esc(what) + '</span>'
            + '<span class="keyrun-cost">' + _esc(_money(x.usd, x.cny)) + '</span>'
            + (note ? '<span class="keyrun-note">' + _esc(note) + '</span>' : '')
            + '</div>';
    }
    function _html() {
        const help = (win.AUI && win.AUI.helpBtn) ? win.AUI.helpBtn('keyrun') : '';
        let h = '<div class="set-label"><span><i class="fa-solid fa-key"></i> 本機 AI 接口授權' + help + '</span>'
            + '<label class="toggle-switch"><input type="checkbox" class="keyrun-switch"' + (_on ? ' checked' : '') + '><span class="slider"></span></label></div>';
        if (_on) {
            const sum = _stats.n ? '本次已處理 ' + _stats.n + ' 筆請求' + (_money(_stats.usd, _stats.cny) ? '・約 ' + _money(_stats.usd, _stats.cny) : '') : '';
            h += '<div class="keyrun-live">'
                + (_keep
                    ? '<div class="keyrun-row"><span class="keyrun-left">啟動時自動授權</span>'
                      + '<button type="button" class="set-btn keyrun-renew">重設通行碼</button></div>'
                    : '<div class="keyrun-row"><span class="keyrun-left">' + _left() + '</span>'
                      + '<button type="button" class="set-btn keyrun-more">延長 ' + MORE_MIN + ' 分鐘</button></div>')
                + '<label class="keyrun-keep"><input type="checkbox" class="keyrun-keep-box"' + (_keep ? ' checked' : '') + '> 記住通行碼並於啟動時自動授權</label>'
                + '<div class="keyrun-cap">通行碼</div>'
                + (_code
                    ? '<div class="keyrun-row"><input class="set-input keyrun-code" readonly value="' + _esc(_code) + '">'
                      + '<button type="button" class="set-btn keyrun-copy"><i class="fa-regular fa-copy"></i> 複製</button></div>'
                    : '<div class="keyrun-state">已記住通行碼。如需更換，請選擇「重設通行碼」。</div>')
                + '<div class="keyrun-state' + (_busy ? ' is-busy' : '') + '">' + _esc(_stateText()) + '</div>'
                + (sum ? '<div class="keyrun-sum">' + _esc(sum) + '</div>' : '')
                + '</div>';
        }
        const list = _logLoad();
        if (list.length) {
            h += '<div class="keyrun-log"><div class="keyrun-log-head"><span>記錄</span>'
                + '<button type="button" class="keyrun-clear">清空紀錄</button></div>'
                + list.slice(0, SHOW_MAX).map(_lineHtml).join('') + '</div>';
        }
        return h;   // 沒有記錄：開著時上面那行「等對方來拿工作…」就是空的樣子，關著只剩開關那排
    }
    function _repaint() {
        _views.forEach(el => { if (el.isConnected) el.innerHTML = _html(); else _views.delete(el); });
    }
    function _tickFn() {
        _views.forEach(el => { if (!el.isConnected) _views.delete(el); });
        if (!_views.size) { clearInterval(_tick); _tick = null; return; }
        if (!_on) return;
        _views.forEach(el => {
            const l = el.querySelector('.keyrun-left');
            if (l && !_keep) l.textContent = _left();
            const s = el.querySelector('.keyrun-state');
            if (s) s.textContent = _stateText();
        });
    }
    function _copy(el) {
        const inp = el.querySelector('.keyrun-code');
        const done = () => _toast('已複製通行碼，請僅提供給已授權的本機 AI。', 'success');
        const fallback = () => {
            try { inp.focus({ preventScroll: true }); inp.select(); if (document.execCommand('copy')) return done(); } catch (e) {}
            _toast('複製失敗，請長按通行碼手動複製。', 'warn');
        };
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(_code).then(done, fallback);
            else fallback();
        } catch (e) { fallback(); }
    }
    function _regHelp() {
        if (!(win.AUI && win.AUI.registerHelp)) return;
        win.AUI.registerHelp({ keyrun: { title: '本機 AI 接口授權',
            body: '允許本機 AI 透過奧瑞亞使用已設定的圖片、語音、音效、文字、決策及圖片拆分服務。文字任務依「任務分流」設定執行。服務只會回傳生成結果，不會提供 API 金鑰。\n\n'
                + '連線需使用通行碼，逾時或重新整理頁面後會自動停用。若勾選「記住通行碼並於啟動時自動授權」，授權將持續有效，重新開啟奧瑞亞時也會自動啟用。\n\n關閉開關可清除已記住的授權。選擇「重設通行碼」後，舊通行碼會立即失效。若瀏覽器要求本機連線權限，請確認連線來源後再允許。' } });
    }
    function mount(el) {
        if (!el) return;
        _regHelp();
        _views.add(el);
        el.innerHTML = _html();
        if (!el._keyrunBound) {
            el._keyrunBound = true;
            el.addEventListener('change', (e) => {
                const kb = e.target.closest && e.target.closest('.keyrun-keep-box');
                if (kb) { keep(kb.checked); return; }
                const sw = e.target.closest && e.target.closest('.keyrun-switch');
                if (!sw) return;
                if (sw.checked) on().then(ok => { if (!ok) _repaint(); });
                else off('hand');
            });
            el.addEventListener('click', (e) => {
                const t = e.target.closest && e.target.closest('button');
                if (!t || !el.contains(t)) return;
                if (t.classList.contains('keyrun-more')) more();
                else if (t.classList.contains('keyrun-renew')) {
                    const ask = win.AUI && win.AUI.confirm ? win.AUI.confirm('換一組通行碼？舊的那組馬上不能用，新的要再貼給丹。') : Promise.resolve(true);
                    Promise.resolve(ask).then(ok => { if (ok) renew(); });
                }
                else if (t.classList.contains('keyrun-copy')) _copy(el);
                else if (t.classList.contains('keyrun-clear')) {
                    const ask = win.AUI && win.AUI.confirm ? win.AUI.confirm('清掉借接口的記錄？') : Promise.resolve(true);
                    Promise.resolve(ask).then(ok => { if (ok) clearLog(); });
                }
            });
        }
        if (!_tick) _tick = setInterval(_tickFn, 1000);
    }

    // 通行碼不對外給：頁面裡別的程式（創作室做的 app 那種）拿不到，只有這一格畫面上看得到
    win.OS_KEYRUN = {
        on: on, off: off, more: more, keep: keep, renew: renew, mount: mount, clearLog: clearLog,
        isOn: () => _on,
        isKept: () => _keep,
        leftMs: () => _on ? Math.max(0, _until - Date.now()) : 0,
        log: () => _logLoad(),
        PORT: PORT,
    };
    if (win !== window) window.OS_KEYRUN = win.OS_KEYRUN;

    // 記住模式：奧瑞亞一開就自己打開（等開機忙完幾秒；記住的那把讀不到＝當作沒記住）
    try {
        if (localStorage.getItem(KEEP_FLAG) === '1' && win.indexedDB && win.crypto && crypto.subtle) {
            setTimeout(() => {
                _keyLoad().then(k => { if (k && !_on) on(0, { keyFromStore: k }); else if (!k) _flag(false); }).catch(() => {});
            }, 4000);
        }
    } catch (e) {}
})();
