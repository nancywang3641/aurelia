// ----------------------------------------------------------------
// [檔案] os_mock.js
// 路徑：os_phone/os/os_mock.js
// 職責：假回覆測試。開著的時候，每一通文字模型（OS_API.chat，任務分流表上的每一件事都經過它）不叫模型，
//   改在畫面上跳一個框：上面是這一通要送出去的內容，下面一格貼回覆，按「送出假回覆」功能就照那段字往下跑。
//   生圖（OS_IMAGE_MANAGER 四個入口）一律回一張灰底「假圖」，不叫任何接口。
//   給人或瀏覽器代理一個一個面板測：一毛錢都不花。框和按鈕都有固定的 id，代理照 id 找得到。
//   另一種開法「自動骰預設文本」：不跳框，照文本包（內建 os_mock_packs.js＋別人貼的 JSON）每件事骰一則交回，
//   沒文本的那件當失敗並記下來；同時收畫面上的警告錯誤。跑完 report() 看整個流程哪裡斷（代理用 OS_MOCK.loadPack／report）。
//   跳框那種也收警告錯誤、記每一通貼了什麼（故意貼壞格式找 bug 用）；框上「放一則範例」從文本包拿這件事的一則放進輸入格給人改。
//   開關在 設置 → AI 模型 → 任務分流 最上面（mountSetting），存 localStorage os_mock_replies，只存這台裝置、不進備份。
// 暴露：window.OS_MOCK = { on, mode, set, ask, img, audioBlob, mountSetting, packs, loadPack, removePack, report, log, clearLog, … }
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const KEY = 'os_mock_replies';
    // 內建文本包（os_mock_packs.js 有七十多 KB，加上 os_mock_packs_lobby.js）只有選「自動骰」才載（照這支自己的網址找隔壁那幾支，酒館和網頁版都對）
    const SELF_SRC = (() => { try { const c = document.currentScript; return c && c.src ? c.src : ''; } catch (e) { return ''; } })();
    let _packsP = null;
    // 內建包一支檔一包：素顏企劃（raw）、大廳對話和地圖探索（lobby）、劇情（story）、手機（phone）、大廳與世界（world）、經營與世界門（biz）
    const BUILTIN_FILES = [['raw', 'os_mock_packs.js'], ['lobby', 'os_mock_packs_lobby.js'], ['story', 'os_mock_packs_story.js'],
        ['phone', 'os_mock_packs_phone.js'], ['world', 'os_mock_packs_world.js'], ['biz', 'os_mock_packs_biz.js']];
    function ensurePacks() {
        if (_packsP) return _packsP;
        const have = (id) => !!(win.OS_MOCK_PACKS && win.OS_MOCK_PACKS.some(p => p && p.id === id));
        const one = ([id, file]) => {
            if (have(id)) return Promise.resolve(true);
            const src = SELF_SRC ? SELF_SRC.replace(/os_mock\.js(?=[?#]|$)/, file) : 'os_phone/os/' + file;
            return new Promise(res => {
                const doc = win.document || document, s = doc.createElement('script');
                s.src = src; s.onload = () => res(true); s.onerror = () => res(false);
                (doc.head || doc.documentElement).appendChild(s);
            });
        };
        _packsP = Promise.all(BUILTIN_FILES.map(one)).then(r => { const ok = r.every(Boolean); if (!ok) _packsP = null; return ok; });
        return _packsP;
    }
    const MAX_SHOW = 60000;   // 要送出的內容超過這麼多字只顯示頭尾（整包照樣可以按「複製」拿走）

    // 兩種開法：'1'＝每一通跳框貼回覆；'dice'＝每一通照預設文本包骰一則、不跳框（給代理自動跑完整個流程，跑完看紀錄缺什麼）
    function mode() { try { const v = localStorage.getItem(KEY); return v === 'dice' ? 'dice' : (v === '1' ? 'paste' : 'off'); } catch (e) { return 'off'; } }
    function on() { return mode() !== 'off'; }
    function set(v) {
        const A = win.AUI || window.AUI;
        const val = v === 'dice' ? 'dice' : (v ? '1' : '');
        if (val) { const ok = A && A.lsSet ? A.lsSet(KEY, val, '模擬回覆測試開關') : (localStorage.setItem(KEY, val), true); if (val === 'dice') ensurePacks(); watch(); return ok; }
        try { localStorage.removeItem(KEY); } catch (e) {}
        return true;
    }

    // ============================================================
    // 骰預設文本：文本包 { id, name, replies: { '任務/標籤' 或 '任務' 或 '標籤' 或 '*': [候選…] } }
    //   內建包（os_mock_packs.js）推進 win.OS_MOCK_PACKS，候選可以是函式 (ctx)=>字；
    //   別人載入的包存 localStorage os_mock_packs（只收字串），排在內建前面，同一個鍵蓋過內建的。
    //   字裡的佔位：{{骰:甲|乙}}、{{團員1}}…、{{團名}}、{{抓:正則}}（從這一通送出去的內容抓第 1 組）
    // ============================================================
    const PACK_KEY = 'os_mock_packs', LOG_KEY = 'os_mock_log', LOG_MAX = 400;
    function _readJson(k, def) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? def : v; } catch (e) { return def; } }
    function _lsWrite(k, v, name) { const A = win.AUI || window.AUI; const s = JSON.stringify(v); return A && A.lsSet ? A.lsSet(k, s, name) : (localStorage.setItem(k, s), true); }
    function userPacks() { const v = _readJson(PACK_KEY, []); return Array.isArray(v) ? v.filter(p => p && p.replies && typeof p.replies === 'object') : []; }
    function builtinPacks() { const v = win.OS_MOCK_PACKS || window.OS_MOCK_PACKS; return Array.isArray(v) ? v : []; }
    function packs() {
        return userPacks().map(p => ({ id: p.id, name: p.name, keys: Object.keys(p.replies).length, mine: true }))
            .concat(builtinPacks().map(p => ({ id: p.id, name: p.name, keys: Object.keys(p.replies || {}).length, mine: false })));
    }
    // 收一包：物件或 JSON 字串。回 { ok, why, pack }。同 id 的換掉
    function loadPack(src) {
        let p = src;
        if (typeof src === 'string') { try { p = JSON.parse(src); } catch (e) { return { ok: false, why: 'JSON 格式錯誤：' + e.message }; } }
        if (!p || typeof p !== 'object' || !p.replies || typeof p.replies !== 'object' || Array.isArray(p.replies)) return { ok: false, why: '要有 replies：{ "任務/標籤": ["回覆一", "回覆二"] }' };
        const replies = {};
        Object.keys(p.replies).forEach(k => {
            const v = p.replies[k], arr = (Array.isArray(v) ? v : [v]).filter(x => typeof x === 'string' && x.trim());
            if (arr.length) replies[String(k).trim()] = arr;
        });
        if (!Object.keys(replies).length) return { ok: false, why: 'replies 欄位中沒有可用的回覆' };
        const pack = { id: String(p.id || p.name || ('pack' + Date.now())).slice(0, 40), name: String(p.name || p.id || '未命名文本包').slice(0, 40), replies };
        const list = userPacks().filter(x => x.id !== pack.id);
        list.unshift(pack);
        if (!_lsWrite(PACK_KEY, list, '模擬回覆文本包')) return { ok: false, why: '本機儲存空間不足' };
        return { ok: true, pack };
    }
    function removePack(id) { _lsWrite(PACK_KEY, userPacks().filter(x => x.id !== id), '模擬回覆文本包'); }

    function _members() {
        try { const R = win.OS_RAW || window.OS_RAW, st = R && R.get ? R.get() : null; return st && Array.isArray(st.members) ? st.members.map(m => ({ id: m.id, name: m.name })) : []; } catch (e) { return []; }
    }
    function _teamName() { try { const R = win.OS_RAW || window.OS_RAW, st = R && R.get ? R.get() : null; return (st && st.teamName) || ''; } catch (e) { return ''; } }
    function _ctx(info) {
        const flat = (m) => { let c = m && m.content; if (Array.isArray(c)) c = c.map(p => p && p.type === 'text' ? p.text : '').join('\n'); return String(c == null ? '' : c); };
        const ms = info.messages || [];
        const system = ms.filter(m => m && m.role === 'system').map(flat).join('\n\n');
        const user = ms.filter(m => m && m.role !== 'system').map(flat).join('\n\n');
        const prompt = system + '\n\n' + user;
        const dice = (arr) => (arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : '');
        const toRe = (re) => (re instanceof RegExp ? re : new RegExp(re));
        const grab = (re) => { try { const m = toRe(re).exec(prompt); return m ? (m[1] != null ? m[1] : m[0]) : ''; } catch (e) { return ''; } };
        const grabAll = (re) => { try { const r = toRe(re), g = new RegExp(r.source, r.flags.includes('g') ? r.flags : r.flags + 'g'); return Array.from(prompt.matchAll(g)).map(m => (m[1] != null ? m[1] : m[0])); } catch (e) { return []; } };
        return { prompt, system, user, lineDirective: info.lineDirective, task: info.task || '', label: info.label || '', members: _members(), team: _teamName(), dice, grab, grabAll };
    }
    function _fill(s, ctx) {
        return String(s).replace(/\{\{\s*(骰|抓|團員|團名)\s*(\d*)\s*:?([\s\S]*?)\}\}/g, (all, kind, n, arg) => {
            if (kind === '骰') return ctx.dice(String(arg).split('|'));
            if (kind === '抓') return ctx.grab(arg);
            if (kind === '團名') return ctx.team || '素顏企劃';
            const m = ctx.members[(parseInt(n, 10) || 1) - 1];
            return m ? m.name : (ctx.members[0] ? ctx.members[0].name : '團員');
        });
    }
    // 這一通照哪個鍵找：任務/標籤 → 標籤 → 任務 → *；先找別人載的包、再找內建
    function _keysOf(info) { const t = info.task || '', l = info.label || ''; return [t && l ? t + '/' + l : '', l, t, '*'].filter(Boolean); }
    function pick(info) {
        const keys = _keysOf(info), all = userPacks().concat(builtinPacks());
        for (const k of keys) for (const p of all) {
            const c = p.replies && p.replies[k];
            const arr = Array.isArray(c) ? c : (c ? [c] : []);
            if (!arr.length) continue;
            const ctx = _ctx(info), i = Math.floor(Math.random() * arr.length), one = arr[i];
            let text = '';
            try { text = typeof one === 'function' ? String(one(ctx) || '') : _fill(one, ctx); } catch (e) { return { key: k, pack: p.name, i, err: '那則候選自己出錯：' + ((e && e.message) || e) }; }
            return { key: k, pack: p.name, i, text };
        }
        return null;
    }
    function dice(info) {
        const r = pick(info || {});
        if (!r) { logAdd({ kind: 'miss', task: info.task, label: info.label, text: '沒有預設文本（找過：' + _keysOf(info).join('、') + '）' }); return { mode: 'fail', why: '「' + (info.label || taskName(info.task)) + '」沒有預設文本' }; }
        if (r.err) { logAdd({ kind: 'miss', task: info.task, label: info.label, key: r.key, text: r.err }); return { mode: 'fail', why: r.err }; }
        logAdd({ kind: 'call', task: info.task, label: info.label, key: r.key, text: r.pack + ' 第 ' + (r.i + 1) + ' 則，' + r.text.length + ' 字' });
        return { mode: 'fake', text: r.text };
    }

    // ── 紀錄：每一通骰了哪則／缺哪件，加上這段時間畫面上的警告和錯誤（功能讀不懂回覆多半只 console.warn）──
    let _log = null;
    function log() { if (!_log) { const v = _readJson(LOG_KEY, []); _log = Array.isArray(v) ? v : []; } return _log; }
    let _saveT = 0;
    function logAdd(e) {
        const L = log();
        L.push(Object.assign({ t: Date.now() }, e, { text: String((e && e.text) || '').slice(0, 400) }));
        if (L.length > LOG_MAX) L.splice(0, L.length - LOG_MAX);
        clearTimeout(_saveT);
        _saveT = setTimeout(() => { try { localStorage.setItem(LOG_KEY, JSON.stringify(L)); } catch (er) {} }, 400);   // 紀錄寫不下就算了，不跳提示擋測試
    }
    function clearLog() { _log = []; try { localStorage.removeItem(LOG_KEY); } catch (e) {} }
    let _watching = false;
    // 兩種開法都收：跳框那種是人或代理故意貼壞格式找 bug，貼完畫面丟的警告錯誤一樣要記下來給 report()
    function watch() {
        if (_watching || mode() === 'off') return;
        _watching = true;
        const C = win.console || console;
        const str = (args) => Array.from(args).map(a => a instanceof Error ? (a.message + (a.stack ? ' @ ' + String(a.stack).split('\n')[1] : '')) : (typeof a === 'string' ? a : (() => { try { return JSON.stringify(a); } catch (e) { return String(a); } })())).join(' ');
        ['warn', 'error'].forEach(k => {
            const orig = C[k];
            C[k] = function () { try { if (on()) logAdd({ kind: k, text: str(arguments) }); } catch (e) {} return orig.apply(this, arguments); };
        });
        try {
            win.addEventListener('error', (ev) => { if (on()) logAdd({ kind: 'error', text: (ev && ev.message) + ' @ ' + (ev && ev.filename || '').split('/').pop() + ':' + (ev && ev.lineno) }); });
            win.addEventListener('unhandledrejection', (ev) => { if (on()) logAdd({ kind: 'error', text: '未處理的錯誤：' + str([ev && ev.reason]) }); });
        } catch (e) {}
    }
    // 給人或代理讀的一段字：缺文本的事、每件骰過幾次、警告錯誤（附前一通是哪件事）
    function report() {
        const L = log();
        if (!L.length) return '尚無測試紀錄。';
        const name = (e) => (e.label ? e.label + '（' + (e.task || '') + '）' : taskName(e.task));
        const calls = L.filter(e => e.kind === 'call'), miss = L.filter(e => e.kind === 'miss');
        const byKey = {};
        calls.forEach(e => { byKey[e.key] = (byKey[e.key] || 0) + 1; });
        const missU = {};
        miss.forEach(e => { const k = name(e); if (!missU[k]) missU[k] = { n: 0, why: e.text }; missU[k].n++; });
        let lastCall = null;
        const probs = [];
        L.forEach(e => {
            if (e.kind === 'call' || e.kind === 'miss') { lastCall = e; return; }
            if (e.kind !== 'warn' && e.kind !== 'error') return;
            const near = lastCall && e.t - lastCall.t < 15000 ? '（上次請求：' + name(lastCall) + '，' + Math.round((e.t - lastCall.t) / 100) / 10 + ' 秒前）' : '';
            probs.push('- [' + (e.kind === 'error' ? '錯誤' : '警告') + '] ' + e.text.replace(/\s+/g, ' ').slice(0, 300) + near);
        });
        const t0 = new Date(L[0].t).toLocaleString('zh-TW', { hour12: false }), t1 = new Date(L[L.length - 1].t).toLocaleString('zh-TW', { hour12: false });
        return ['# 模擬回覆測試紀錄', t0 + ' ～ ' + t1 + '，共測試 ' + (calls.length + miss.length) + ' 次（已匹配 ' + calls.length + '、缺少文本 ' + miss.length + '），警告與錯誤 ' + probs.length + ' 筆', '',
            '## 缺少預設文本的任務', Object.keys(missU).length ? Object.keys(missU).map(k => '- ' + k + ' × ' + missU[k].n + '：' + missU[k].why).join('\n') : '（沒有）', '',
            '## 各任務測試次數', Object.keys(byKey).length ? Object.keys(byKey).map(k => '- ' + k + ' × ' + byKey[k]).join('\n') : '（沒有）', '',
            '## 警告與錯誤', probs.length ? probs.join('\n') : '（沒有）'].join('\n');
    }

    // ── 假音檔：唱歌、配音那些不叫接口時給一段兩秒的提示音（WAV）──
    function audioBlob(sec) {
        const rate = 16000, n = Math.round(rate * (sec || 2)), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
        const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
        w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
        v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
        for (let i = 0; i < n; i++) { const t = i / rate, env = Math.min(1, t * 20, (n / rate - t) * 20); v.setInt16(44 + i * 2, Math.round(Math.sin(2 * Math.PI * (t < (sec || 2) / 2 ? 440 : 554) * t) * 6000 * env), true); }
        return new Blob([buf], { type: 'audio/wav' });
    }
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function taskName(id) {
        try {
            const S = win.OS_SETTINGS || window.OS_SETTINGS;
            const list = (S && (S.LLM_TASKS || (S.getLlmTasks && S.getLlmTasks()))) || [];
            const t = list.find(x => x && x.id === id);
            if (t) return (t.group ? t.group + '・' : '') + t.name;
        } catch (e) {}
        return id || '未標記的請求';
    }
    // messages → 給人看的一段字（system／user／assistant 分段標好）
    function msgText(messages) {
        return (messages || []).map(m => {
            let c = m && m.content;
            if (Array.isArray(c)) c = c.map(p => p && p.type === 'text' ? p.text : (p && p.type === 'image_url' ? '［附一張圖］' : '')).join('\n');
            return '━━ ' + String((m && m.role) || '').toUpperCase() + ' ━━\n' + String(c == null ? '' : c);
        }).join('\n\n');
    }

    // ── 一次只問一通：同時有好幾通就排隊，框上寫還有幾通 ──
    const queue = [];
    let busy = false;
    function ask(info) {
        watch();
        if (mode() === 'dice') return ensurePacks().then(() => dice(info || {}));
        return new Promise(resolve => { queue.push({ info: info || {}, resolve }); pump(); updQ(); });
    }
    // 框開著時又來一通：右上那行跟著改
    function updQ() {
        const doc = win.document || document;
        const box = doc.getElementById('os-mock-box');
        if (!box) return;
        let q = box.querySelector('#os-mock-queue');
        if (!queue.length) { if (q) q.remove(); return; }
        if (!q) { q = doc.createElement('em'); q.id = 'os-mock-queue'; box.querySelector('.os-mock-hd').appendChild(q); }
        q.textContent = '等待處理 ' + queue.length + ' 筆';
    }
    function pump() {
        if (busy || !queue.length) return;
        busy = true;
        const job = queue.shift();
        show(job.info, (r) => { busy = false; job.resolve(r); setTimeout(pump, 0); });
    }
    function show(info, done) {
        const doc = win.document || document;
        let box = doc.getElementById('os-mock-box');
        if (box) box.remove();
        box = doc.createElement('div');
        box.id = 'os-mock-box';
        box.className = 'os-mock';
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-label', '模擬回覆測試');
        const full = msgText(info.messages);
        const shown = full.length > MAX_SHOW ? full.slice(0, MAX_SHOW / 2) + '\n\n……（中間省略 ' + (full.length - MAX_SHOW) + ' 字，選擇「複製」可取得完整內容）……\n\n' + full.slice(-MAX_SHOW / 2) : full;
        box.innerHTML =
            '<div class="os-mock-hd"><b>模擬回覆測試</b><span id="os-mock-task" data-task="' + esc(info.task || '') + '">' + esc(taskName(info.task)) + '</span>' +
              '</div>' +
            '<details class="os-mock-fold"><summary>請求內容（' + full.length + ' 字）</summary>' +
              '<textarea id="os-mock-prompt" readonly></textarea>' +
              '<button type="button" id="os-mock-copy">複製</button></details>' +
            '<label class="os-mock-lab" for="os-mock-reply">貼上模型的回覆</label>' +
            '<textarea id="os-mock-reply" placeholder="請依任務指定的格式輸入回覆"></textarea>' +
            '<div class="os-mock-acts">' +
              '<button type="button" id="os-mock-sample">載入範例</button>' +
              '<button type="button" id="os-mock-send" class="on">送出模擬回覆</button>' +
              '<button type="button" id="os-mock-real">送出實際請求</button>' +
              '<button type="button" id="os-mock-fail">模擬失敗</button>' +
            '</div>';
        (doc.body || doc.documentElement).appendChild(box);
        box.querySelector('#os-mock-prompt').value = shown;
        updQ();
        const end = (r) => { box.remove(); done(r); };
        box.querySelector('#os-mock-copy').onclick = async () => {
            try { await (win.navigator || navigator).clipboard.writeText(full); box.querySelector('#os-mock-copy').textContent = '已複製'; }
            catch (e) { const t = box.querySelector('#os-mock-prompt'); t.focus(); t.select(); }
        };
        // 範例＝自動骰那包裡這件事的一則，放進輸入格給人改（改壞格式、刪一段、塞怪字）再送
        box.querySelector('#os-mock-sample').onclick = () => {
            const b = box.querySelector('#os-mock-sample');
            ensurePacks().then(() => {
                if (!box.isConnected) return;
                const r = pick(info);
                if (!r || r.err) { b.textContent = r && r.err ? '範例載入失敗' : '此任務尚無範例'; b.disabled = true; return; }
                const t = box.querySelector('#os-mock-reply');
                t.value = r.text; t.classList.remove('need'); t.focus({ preventScroll: true });
            });
        };
        box.querySelector('#os-mock-send').onclick = () => {
            const v = box.querySelector('#os-mock-reply').value;
            if (!String(v).trim()) { box.querySelector('#os-mock-reply').classList.add('need'); box.querySelector('#os-mock-reply').focus({ preventScroll: true }); return; }
            logAdd({ kind: 'call', task: info.task, label: info.label, key: '手動輸入', text: '手動輸入 ' + String(v).length + ' 字：' + String(v).replace(/\s+/g, ' ').slice(0, 200) });
            end({ mode: 'fake', text: v });
        };
        box.querySelector('#os-mock-real').onclick = () => end({ mode: 'real' });
        box.querySelector('#os-mock-fail').onclick = () => { logAdd({ kind: 'miss', task: info.task, label: info.label, text: '已手動模擬失敗' }); end({ mode: 'fail' }); };
        setTimeout(() => { try { box.querySelector('#os-mock-reply').focus({ preventScroll: true }); } catch (e) {} }, 0);
    }

    // ── 假圖：灰底寫著這是哪一種圖。用畫布出 PNG（有些地方會照 data:…;base64, 拆圖、拿去切去背），畫布不能用才退回 SVG ──
    function img(label) {
        const raw = String(label || '圖片').slice(0, 24);
        try {
            const doc = win.document || document;
            const c = doc.createElement('canvas'); c.width = 512; c.height = 512;
            const g = c.getContext('2d');
            g.fillStyle = '#5b5f66'; g.fillRect(0, 0, 512, 512);
            g.strokeStyle = '#9aa0a8'; g.lineWidth = 4; g.setLineDash([14, 10]); g.strokeRect(14, 14, 484, 484);
            g.fillStyle = '#e8eaee'; g.textAlign = 'center'; g.font = '48px sans-serif'; g.fillText('假圖', 256, 240);
            g.fillStyle = '#c9cdd3'; g.font = '24px sans-serif'; g.fillText(raw, 256, 296);
            const u = c.toDataURL('image/png');
            if (/^data:image\/png;base64,/.test(u)) return u;
        } catch (e) {}
        const t = esc(raw);
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">' +
            '<rect width="1024" height="1024" fill="#5b5f66"/><rect x="24" y="24" width="976" height="976" fill="none" stroke="#9aa0a8" stroke-width="6" stroke-dasharray="24 16"/>' +
            '<text x="512" y="470" text-anchor="middle" font-size="96" fill="#e8eaee" font-family="sans-serif">模擬圖片</text>' +
            '<text x="512" y="580" text-anchor="middle" font-size="44" fill="#c9cdd3" font-family="sans-serif">' + t + '</text></svg>';
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

    // ── 設置 → AI 模型 → 任務分流 最上面那格 ──
    function mountSetting(boxEl) {
        if (!boxEl) return;
        const A = win.AUI || window.AUI;
        const toast = (s) => { try { A && A.toast && A.toast(s); } catch (e) {} };
        const paint = () => {
            const m = mode(), L = log();
            const nCall = L.filter(e => e.kind === 'call').length, nMiss = L.filter(e => e.kind === 'miss').length, nBad = L.filter(e => e.kind === 'warn' || e.kind === 'error').length;
            boxEl.innerHTML = '<select class="set-select" id="os-mock-mode">' +
                '<option value="0"' + (m === 'off' ? ' selected' : '') + '>關閉</option>' +
                '<option value="1"' + (m === 'paste' ? ' selected' : '') + '>手動輸入模擬回覆</option>' +
                '<option value="dice"' + (m === 'dice' ? ' selected' : '') + '>隨機套用預設文本</option></select>' +
                (m === 'paste' ? '<div class="os-mock-dice">' +
                    '<div class="os-mock-sum" id="os-mock-summary">手動回覆 ' + nCall + ' 次，模擬失敗 ' + nMiss + ' 次，警告與錯誤 <b' + (nBad ? ' class="bad"' : '') + '>' + nBad + '</b></div>' +
                    '<div class="os-mock-acts"><button type="button" id="os-mock-report-copy">複製測試紀錄</button><button type="button" id="os-mock-log-clear">清空紀錄</button></div>' +
                '</div>' : '') +
                (m === 'dice' ? '<div class="os-mock-dice">' +
                    '<div class="os-mock-sum" id="os-mock-summary">測試 ' + (nCall + nMiss) + ' 次，已匹配 ' + nCall + '，缺少文本 <b' + (nMiss ? ' class="bad"' : '') + '>' + nMiss + '</b>，警告與錯誤 <b' + (nBad ? ' class="bad"' : '') + '>' + nBad + '</b></div>' +
                    '<div class="os-mock-acts"><button type="button" id="os-mock-report-copy">複製測試紀錄</button><button type="button" id="os-mock-log-clear">清空紀錄</button></div>' +
                    '<div class="os-mock-packs">' + (packs().map(p => '<span class="os-mock-pack' + (p.mine ? ' mine' : '') + '">' + esc(p.name) + '（' + p.keys + ' 項任務）' +
                        (p.mine ? '<button type="button" class="os-mock-pack-del" data-id="' + esc(p.id) + '" aria-label="拿掉這包"><i class="fa-solid fa-xmark"></i></button>' : '') + '</span>').join('') || '<span class="os-mock-pack">尚無文本包</span>') + '</div>' +
                    '<textarea id="os-mock-pack-in" class="os-mock-pack-in" placeholder=\'貼一包預設文本 JSON：{"name":"包名","replies":{"raw_meet":["回覆一","回覆二"],"raw_studio/錄音室改詞":["…"]}}\'></textarea>' +
                    '<div class="os-mock-acts"><button type="button" id="os-mock-pack-load">載入文本包</button></div>' +
                '</div>' : '');
        };
        paint();
        if (mode() === 'dice') ensurePacks().then(() => { if (boxEl.isConnected) paint(); });
        if (!boxEl.dataset.bound) {
            boxEl.dataset.bound = '1';
            boxEl.addEventListener('change', (ev) => {
                const sel = ev.target && ev.target.closest ? ev.target.closest('#os-mock-mode') : null;
                if (!sel) return;
                set(sel.value === 'dice' ? 'dice' : sel.value === '1');
                paint();
                if (mode() === 'dice') ensurePacks().then(() => { if (boxEl.isConnected) paint(); });
                const m = mode();
                toast(m === 'dice' ? '已啟用隨機模擬回覆。缺少預設文本的任務將列入測試紀錄。' : (m === 'paste' ? '已啟用手動模擬回覆，系統將等待輸入測試內容。' : '已停用模擬回覆，後續請求將使用實際模型。'));
            });
            boxEl.addEventListener('click', async (ev) => {
                const b = ev.target && ev.target.closest ? ev.target.closest('button') : null;
                if (!b || !boxEl.contains(b)) return;
                if (b.id === 'os-mock-report-copy') {
                    const txt = report();
                    try { await (win.navigator || navigator).clipboard.writeText(txt); toast('已複製測試紀錄'); }
                    catch (e) { if (A && A.alert) A.alert(txt, { title: '本次測試紀錄' }); }
                } else if (b.id === 'os-mock-log-clear') { clearLog(); paint(); toast('已清空測試紀錄'); }
                else if (b.id === 'os-mock-pack-load') {
                    const r = loadPack(boxEl.querySelector('#os-mock-pack-in').value);
                    if (!r.ok) { toast('載入失敗：' + r.why); return; }
                    paint(); toast('載入「' + r.pack.name + '」：' + Object.keys(r.pack.replies).length + ' 項任務');
                } else if (b.classList.contains('os-mock-pack-del')) { removePack(b.dataset.id); paint(); }
            });
        }
    }

    // ============================================================
    // 接口體檢：任務分流表上每一件事照「實際會走的那條」分組，同一個接口只叫一次、只請它回一個字。
    //   走的是真的那條路（chatMain／chatSecondary＋options.task，分流照常換連線），所以酒館那條、自訂通道、Vertex 都驗得到。
    //   假回覆開著也照真的叫（options._probe），不然驗不到東西。一個接口等 90 秒沒回就算失敗、換下一個。
    // ============================================================
    function _settings() { return win.OS_SETTINGS || window.OS_SETTINGS; }
    // 網頁版沒有酒館：設定裡就算留著「走酒館」的旗子也不算（送出時照樣直連），分組和名字都照網址、模型
    function _tavern() { try { const A = win.OS_API || window.OS_API; const pwa = A && (typeof A.isStandalone === 'function' ? A.isStandalone() : !!A.isStandalone); return !pwa && !!(win.SillyTavern && win.SillyTavern.getContext); } catch (e) { return false; } }
    function _viaTavern(c) { return _tavern() && !c._channel && !!(c.useSystemApi || c.useGenerateRaw); }
    function _sig(c) {
        c = c || {};
        if (_viaTavern(c)) return 'st|' + (c.stProfileId || '') + '|' + (c.useGenerateRaw ? 1 : 0) + '|' + (c._isSecondary ? 's' : 'm');
        return (c.apiFormat || 'openai') + '|' + String(c.url || '').trim() + '|' + String(c.model || '').trim();
    }
    function _connName(c, def) {
        c = c || {};
        const who = c._channelName ? '通道「' + c._channelName + '」' : (def === 'sec' ? '副模型' : '主模型');
        if (_viaTavern(c)) return who + '・酒館的連線';
        return who + '・' + (String(c.model || '').trim() || '未指定模型');
    }
    function groups() {
        const S = _settings();
        const list = ((S && S.LLM_TASKS) || []).filter(t => t && !t.only);
        const map = new Map();
        list.forEach(t => {
            let c = {};
            try { c = (S.getConfigFor && S.getConfigFor(t.id)) || {}; } catch (e) {}
            const k = _sig(c);
            if (!map.has(k)) map.set(k, { key: k, name: _connName(c, t.def), first: t, tasks: [] });
            map.get(k).tasks.push(t);
        });
        return Array.from(map.values());
    }
    function _plainErr(e) {
        const raw = String((e && (e.message || e)) || '');
        const st = (e && e.status) || ((raw.match(/HTTP (\d{3})/) || [])[1] | 0);
        if (st === 401 || st === 403 || /unauthorized|forbidden|invalid api key|permission/i.test(raw)) return '請確認金鑰有效，且具備所選模型的使用權限。';
        if (st === 404 || /not found/i.test(raw)) return '請檢查接口路徑及模型名稱是否正確。';
        if (st === 429 || /too many requests|rate limit|quota|exhausted/i.test(raw)) return '請求過於頻繁或額度不足。';
        if (st >= 500 && st < 600) return '服務暫時無法使用，請稍後再試。';
        if (/failed to fetch|networkerror|load failed/i.test(raw)) return '連線失敗，請確認接口網址、服務狀態與跨來源連線設定。';
        return raw.replace(/\s+/g, ' ').trim().slice(0, 160) || '未提供錯誤原因';
    }
    function _probe(task) {
        const API = win.OS_API || window.OS_API;
        return new Promise(resolve => {
            const t0 = Date.now();
            let over = false;
            const done = (r) => { if (over) return; over = true; clearTimeout(timer); r.ms = Date.now() - t0; resolve(r); };
            const timer = setTimeout(() => done({ ok: false, why: '請求逾時（90 秒）' }), 90000);
            if (!API) { done({ ok: false, why: '模型連線模組尚未載入' }); return; }
            const fn = task.def === 'sec' ? API.chatSecondary : API.chatMain;
            try {
                fn.call(API, [{ role: 'user', content: '這是連線測試。只回一個字：好' }], null,
                    (txt) => { const s = String(txt || '').trim(); done(s ? { ok: true, text: s.slice(0, 40) } : { ok: false, why: '回覆為空，可能受到內容過濾或推理用量上限影響' }); },
                    (e) => done({ ok: false, why: _plainErr(e) }),
                    { task: task.id, label: '接口連線檢測', _probe: true });
            } catch (e) { done({ ok: false, why: _plainErr(e) }); }
        });
    }
    async function healthCheck(onStep) {
        const gs = groups();
        const out = [];
        for (let i = 0; i < gs.length; i++) {
            if (onStep) { try { onStep(i, gs.length, gs[i]); } catch (e) {} }
            const r = await _probe(gs[i].first);
            out.push(Object.assign({ name: gs[i].name, tasks: gs[i].tasks.map(t => (t.group ? t.group + '・' : '') + t.name) }, r));
        }
        return out;
    }
    function mountHealth(boxEl) {
        if (!boxEl) return;
        const A = win.AUI || window.AUI;
        boxEl.innerHTML = '<div class="btn-test" id="os-health-go"><i class="fa-solid fa-stethoscope"></i> 檢查所有接口</div><div class="os-chk" id="os-health-out"></div>';
        const go = boxEl.querySelector('#os-health-go'), out = boxEl.querySelector('#os-health-out');
        go.onclick = async () => {
            if (go.classList.contains('is-busy')) return;
            const gs = groups();
            if (!gs.length) { out.textContent = '尚未設定任務分流'; return; }
            const ok = A && A.confirm ? await A.confirm('目前的任務共使用 ' + gs.length + ' 個接口。\n\n檢測將送出 ' + gs.length + ' 次模型請求，每個接口各一次。測試會消耗各接口的額度。', { title: '檢查所有接口', okText: '檢查' }) : true;
            if (!ok) return;
            go.classList.add('is-busy');
            out.innerHTML = '';
            const res = await healthCheck((i, n, g) => { out.textContent = '正在檢測第 ' + (i + 1) + '／' + n + ' 個：' + g.name + '…'; });
            go.classList.remove('is-busy');
            const bad = res.filter(r => !r.ok).length;
            out.innerHTML = '<div class="os-chk-sum ' + (bad ? 'bad' : 'good') + '">' + (bad ? bad + ' 個接口未通過檢測' : '所有接口均可連線') + '</div>' +
                res.map(r => '<details class="os-chk-row ' + (r.ok ? 'good' : 'bad') + '"' + (r.ok ? '' : ' open') + '><summary>' +
                    '<i class="fa-solid ' + (r.ok ? 'fa-circle-check' : 'fa-circle-xmark') + '"></i><b>' + esc(r.name) + '</b><span>' + (r.ms / 1000).toFixed(1) + ' 秒</span></summary>' +
                    (r.ok ? '' : '<div class="os-chk-why">' + esc(r.why) + '</div>') +
                    '<div class="os-chk-tasks">使用此接口的 ' + r.tasks.length + ' 項任務：' + esc(r.tasks.join('、')) + '</div></details>').join('');
        };
    }

    win.OS_MOCK = window.OS_MOCK = { on, mode, set, ask, img, audioBlob, mountSetting, groups, healthCheck, mountHealth, KEY,
        packs, loadPack, removePack, pick, dice, log, clearLog, report, ensurePacks };
    if (mode() === 'dice') ensurePacks();
    watch();
})();
