// ----------------------------------------------------------------
// [檔案] os_worldgate.js — 🌌 視差世界門③：愛麗絲的面板（2026-07-22）
// 職責：世界檔案庫（瀏覽頁）⇄ 種子抽選/世界詳情（操作頁）。
//   抽種子(燒1次副模型) → 展開世界+旅人候選(燒1次) → 條目落地【奧瑞亞-視差】書
//   → 旅人像素小人入大廳(走現有NPC對話軌道) → DIVE=切書+開場指令注入聊天。
//   重進舊世界=0次API(條目還在,直接DIVE)。
// 儲存：OS_DB app_data(appId=worldgate,不動schema)。
// 依賴：OS_DB/OS_API/OS_SETTINGS、AURELIA_WORLDGATE(②切書)、TavernHelper(寫世界書)、
//       LobbyStage._b(旅人小人,可缺=只是不出小人)。
// 入口：lobby_stage.startTalk 愛麗絲鉤子 → OS_WORLDGATE.openGate()；離開對話 closeGate()。
// 設計書：docs/parallax_worldgate_design.md
// ----------------------------------------------------------------
(function () {
    'use strict';
    console.log('[Worldgate③] 載入世界門面板...');
    const win = window.parent || window;
    const APP_ID = 'worldgate';
    const K_WORLDS = 'worlds';   // [{id,name,concept,genre,style,lure,danger,crisis,keys,entryText,travelers:[{name,job,persona,origin,skill,fit,goal,weakness,recruited}],visits,ts}]
    const K_FOLK = 'folk';       // 使用者自己在面板裡加的角色簿（跨聊天室共用，跟 K_WORLDS 同層）
                                 // 🚨刻意不存世界書：要避開的就是建條目那套儀式（開書、填 comment、
                                 //   填鑰匙、選插入位置，然後條目一多就再也找不到）。這裡建完立刻能勾。
    const K_PLANS = 'sn_plans';  // 🧑‍💼 SN 32 樓白板送來、還沒展開的企劃：[{id,title,front,seed,player,people,travelers,nodes,endings,secret,by,at}]（跨聊天室，跟 K_WORLDS 同層；travelers 10-25 才有）
    const K_CURRENT = 'current'; // 這個聊天室目前在哪個世界（世界 id；撤離清空）— world_rules_injector 依此翻模組條目
    const K_TRIP = 'trip_start'; // 這個聊天室這一趟什麼時候 DIVE 的 { id, at }（撤離時拿來認哪些約定是在那個世界裡約的；撤離清空）
    const K_INVITE = 'invite';   // 這個聊天室收到的新世界通知 { id, name, at, pick:''|'want'|'hold' }（一次一扇；DIVE 進那個世界就清掉）
    const BOOK_PARA = '【奧瑞亞-視差】';
    const BOOK_CORE = '【奧瑞亞-人物核心】';   // 使用者的熟人檔案庫（視差模式刻意不掛這本＝認知隔離，
                                              //   所以帶熟人同行是把那一條的內容「複製」進世界條目，只有點名的人會進去）
    const MAX_TRAVELER_SPAWN = 4;

    function _db() { return win.OS_DB || window.OS_DB; }
    async function _get(k, dflt, chatId) {
        try { const db = _db(); if (!db?.getAppData) return dflt; const v = await db.getAppData(APP_ID, k, chatId); return (v === undefined || v === null) ? dflt : v; }
        catch (e) { return dflt; }
    }
    async function _set(k, v, chatId) {
        try { const db = _db(); if (!db?.saveAppData) return; await db.saveAppData(APP_ID, k, v, chatId); } catch (e) { console.warn('[Worldgate③] 存檔失敗', k, e); }
    }
    // 🚨「現在在哪個世界」必須綁 chatId(同 AVS／頭像／通訊錄那套)：
    //   以前這一格存在 global，換聊天室它還是舊值 → 舊世界的條目一直亮著常駐燈，
    //   新聊天室生成世界時整份被餵進去。檔案庫(K_WORLDS)維持 global：世界清單與世界書條目本來就跨聊天室共用。
    function _cid() { try { const db = _db(); return (db?.currentChatId && db.currentChatId()) || ''; } catch (e) { return ''; } }
    // 🚨🚨全新的聊天室在第一則訊息落地之前,酒館還沒給它 chatId。
    //   DIVE 常常就發生在那個當下(開新房→挑世界→進去),這時寫不進去,燈卻已經被點亮 →
    //   訊息回來、id 出現之後,每輪確認讀到「這一室沒有世界」就把燈全關了(實測:剛剛還開著,下一秒又關)。
    //   所以拿不到 id 時先記在手上,等 id 出現的那一刻補寫進去。
    //   保險起見:剛按下的那個世界一律先記在手上(不管當下寫不寫得進去),兩分鐘內若哪個聊天室
    //   還沒有世界就認領過去;認領一次就丟掉,不會擴散到之後才打開的聊天室。
    let _pendingCur = null;   // { id, ts }
    const _PEND_MS = 120000;
    function _pendId() {
        if (!_pendingCur) return '';
        if (Date.now() - _pendingCur.ts > _PEND_MS) { _pendingCur = null; return ''; }
        return _pendingCur.id;
    }
    async function _getCurrentId() {
        const c = _cid();
        const p = _pendId();
        if (!c) return p;                                  // id 還沒生出來 → 先用手上這筆回答
        const cur = await _get(K_CURRENT, '', c);
        if (cur) { if (p && cur === p) _pendingCur = null; return cur; }
        if (p) { await _set(K_CURRENT, p, c); _pendingCur = null; return p; }   // 這一室還沒有世界才認領
        return '';
    }
    async function _setCurrentId(v) {
        const c = _cid();
        let prev = '';
        try { prev = await _getCurrentId(); } catch (e) {}   // 換之前在哪個世界：那一趟現在結束了
        _pendingCur = v ? { id: v, ts: Date.now() } : null;   // 撤離(空值)要把手上那筆一起丟掉
        _sinceMemo.clear();   // 換世界＝新的一趟，記著的進門時間作廢（不然再進同一個世界會拿上一趟的時間認主）
        _castMemo = null;     // 誰在哪出場、這一趟的旅伴也跟著重算（大總結送出時用）
        _tripMemo = null;     // 一趟一趟的時間也重算（委託認舊紀錄用）
        if (c) await _set(K_CURRENT, v, c);
        try { await syncTheme(); } catch (e) {}   // 進世界換上它的劇情介面、撤離換回這本故事的
        try { (win.OS_SUMMARY_INJECT || window.OS_SUMMARY_INJECT)?.invalidate?.(); } catch (e) {}   // 大總結送哪個世界的人和事跟著換（os_story_tools 的 _worldNatives）
        let left = null;
        if (prev && prev !== v) { left = { id: prev, since: 0 }; try { left.since = await _tripSince(prev); } catch (e) {} }
        try { await _syncWorldPacks(left); } catch (e) { console.warn('[Worldgate③] 狀態欄沒跟著換', e); }   // 那個世界的狀態欄跟著進出
        try { await _syncLooks(prev !== (v || '')); } catch (e) { console.warn('[Worldgate③] 同行的人沒換上那個世界的樣子', e); }
    }
    // 🧜 同行的人在劇情裡的立繪、頭像跟著世界換（os_wg_looks.js）。entering＝正在跨過門；每輪確認、換聊天室只是對一次
    function _playerName() {
        try { const P = win.OS_PERSONA || window.OS_PERSONA, A = win.OS_API || window.OS_API; return String((P && P.getName && P.getName()) || (A && A.getGlobalUserName && A.getGlobalUserName()) || '').trim(); } catch (e) { return ''; }
    }
    const _crew = w => ((w && w.travelers) || []).filter(t => t && t.recruited && !t.gone && t.name);
    async function _syncLooks(entering) {
        const L = win.OS_WG_LOOKS || window.OS_WG_LOOKS, cid = _cid();
        if (!L || !cid) return;
        const id = await _getCurrentId(), w = id ? await _worldById(id) : null;
        const people = _crew(w).map(t => ({ name: String(t.name), hall: _cleanSpriteAge(t.sprite || t.look || '').replace(/[|\n]/g, ', ') }));
        const me = _playerName();
        if (w && me) people.push({ name: me, hall: '' });
        await L.sync({ chat: cid, world: w ? w.id : '', people, entering: !!entering });
    }

    // 🧾 狀態欄跟著世界走（11-07 重寫；原本只管 SN 收尾設計的那包）。
    //   11-07：狀態欄還留在上一個世界門的——在某個世界裡按「開始追蹤狀態」生的那包綁的是聊天室、不是世界，
    //   撤離時沒人收：回奧瑞亞每輪還把那個世界專屬變數的說明和值送給寫劇情的模型。
    //   規則：人在某個世界裡時建的狀態欄（開始追蹤、預設、自己建、沿用都算）＝那個世界的；SN 收尾設計的那包也是。
    //     離開那個世界 → 整組收起來交給世界門保管（K_STOW：包、這幾欄的值、原本開著的面板），回到同一個世界再原樣放回來。
    //     在奧瑞亞建的（或進世界前就有的）：到「有自己狀態欄」的世界就整組收起來（記在 HOME 名下），
    //       回奧瑞亞、或到沒有狀態欄的世界（愛麗絲當場許願建的那種）再放回來（11-15 起，見 ⑤）。
    //   值要連「底」和每輪紀錄一起收（OS_STATE_RUNTIME.takeKeys），不然之後刪樓重算又會長回來。
    //   🚨 初值不由這裡寫：AVS 的 initFromPack 會把整份狀態換掉；這裡只搬已經有的值。
    const K_STOW = 'stowed_packs';     // 這個聊天室收起來的、屬於別的世界的狀態欄：{ [世界id]: { name, at, packs:[整份變數包], values:{欄位:值}, tpls:[原本開著的面板id] } }
    const K_STOW_SWEPT = 'stow_swept'; // 這版之前就撤離的舊資料認過一次了（1＝認過）
    const HOME = '@home';              // K_STOW 裡奧瑞亞那份的名下（世界 id 不會長這樣）
    // 這包什麼時候建的：變數包 id 是 'pack_' + 建立當下的毫秒（AI 生成、預設、自己建、沿用都是）；認不出回 0（就不靠時間認主）
    function _packTs(p) {
        if (p && typeof p.createdAt === 'number') return p.createdAt;
        const m = String((p && p.id) || '').match(/^pack_(\d{12,14})(?!\d)/);
        return m ? Number(m[1]) : 0;
    }
    // 這包屬於哪個世界：認過主的（wgOwn，只認同一個聊天室的——沿用到別室的那份是新的一包）、SN 收尾那包（pack_wg_世界_聊天室）。'' ＝不屬於任何世界
    function _packOwner(p, cid) {
        if (!p || p.chatId !== cid) return '';
        if (p.wgOwn && p.wgOwn.chat === cid && p.wgOwn.world) return String(p.wgOwn.world);
        const id = String(p.id || ''), suf = '_' + cid;
        if (id.indexOf('pack_wg_') === 0 && id.length > 8 + suf.length && id.slice(-suf.length) === suf) return id.slice(8, -suf.length);
        return '';
    }
    // 聊天裡每一次進門、撤離的那一則（玩家送出去的開場／回程指令）：[{ kind:'in'|'out', name, at }]，照順序；讀不到聊天回 null。
    //   酒館讀整個聊天檔（繞過懶載入），時間用那則的 send_date；網頁版看章節的 request（玩家送的指令），時間用章節 createdAt。
    //   🚨 認的是兩支指令裡寫死的字：「進入視差世界「名」」（_divePrompt 兩個版本都有）、「從視差世界「名」撤離」（_returnPrompt，新舊兩版都有）
    async function _tripMarks() {
        const out = [];
        const add = (text, at) => {
            const s = String(text || '');
            let m = s.match(/進入視差世界「([^」]+)」/);
            if (m) out.push({ kind: 'in', name: m[1], at });
            m = s.match(/從視差世界「([^」]+)」撤離/);
            if (m) out.push({ kind: 'out', name: m[1], at });
        };
        const when = v => { if (typeof v === 'number') return v; const n = Date.parse(String(v || '')); return isNaN(n) ? 0 : n; };
        try {
            if (_pwa()) {
                const db = _db();
                if (!db || !db.getAllVnChapters) return null;
                const sid = _cid();
                const list = ((await db.getAllVnChapters()) || []).filter(c => c && c.storyId === sid).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
                list.forEach(c => add(c.request, c.createdAt || 0));
                return out;
            }
            const R = win.VN_READER || window.VN_READER;
            const msgs = (R && R.fetchFullChat) ? await R.fetchFullChat() : null;
            if (!Array.isArray(msgs) || !msgs.length) return null;
            msgs.forEach(m => { if (m && m.is_user) add(m.mes || m.message || '', when(m.send_date)); });
            return out;
        } catch (e) { return null; }
    }
    // 🧭 大總結送出時用（11-15）：每個人在哪裡出場過、這段聊天去過哪些世界、現在這一趟的旅伴。
    //   以前大總結只靠角色表「身份／狀態」欄有沒有寫世界名來認人（os_story_tools._worldNatives），人在世界裡時奧瑞亞的人認不出來，照樣整份送。
    //   這裡改看劇情裡真的出場的 [Char|名…]：那一則落在哪一趟（世界名），趟外＝''（主角原本生活的地方）。
    //   進門那則之後算那個世界；撤離那則送出後的回程章還算那個世界，下一句玩家自己打的才回到原本那邊。
    //   回 { places: { 名字: [地方…] }, visited: [{ name, genre }], team: [現在這一趟的旅伴名字] }；讀不到聊天回 null（＝照舊只靠文字認）。
    //   讀整個聊天不便宜：記一份，一分鐘內、或沒換世界就重用。
    let _castMemo = null;
    async function castInfo() {
        const cid = _cid();
        if (_castMemo && _castMemo.cid === cid && Date.now() - _castMemo.at < 60000) return _castMemo.val;
        const steps = [];   // [{ user: 文字 } | { ai: 文字 }]，照順序
        try {
            if (_pwa()) {
                const db = _db();
                if (!db || !db.getAllVnChapters) return null;
                const list = ((await db.getAllVnChapters()) || []).filter(c => c && c.storyId === cid).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
                list.forEach(c => { steps.push({ user: String(c.request || '') }); steps.push({ ai: String(c.content || ''), key: c.id }); });
            } else {
                const R = win.VN_READER || window.VN_READER;
                const msgs = (R && R.fetchFullChat) ? await R.fetchFullChat() : null;
                if (!Array.isArray(msgs) || !msgs.length) return null;
                let floor = 0;   // 樓號＝不算檔頭那一筆的第幾則（跟酒館 message_id 同一套）
                msgs.forEach(m => {
                    if (!m || m.chat_metadata) return;
                    const f = (m.message_id != null) ? m.message_id : floor;
                    floor++;
                    steps.push(m.is_user ? { user: String(m.mes || m.message || '') } : { ai: String(m.mes || m.message || ''), key: f });
                });
            }
        } catch (e) { return null; }
        const places = {}, visited = [], at = {};   // at：每一章在哪（酒館＝樓號、網頁版＝章節 id → 地方），線索帳認舊紀錄用
        let place = '', leaving = false;
        const add = (n, p) => { const k = String(n || '').trim(); if (!k) return; const a = places[k] || (places[k] = []); if (a.indexOf(p) < 0) a.push(p); };
        for (const s of steps) {
            if (s.user != null) {
                const mi = s.user.match(/進入視差世界「([^」]+)」/), mo = s.user.match(/從視差世界「([^」]+)」撤離/);
                if (mi) { place = mi[1]; leaving = false; if (visited.indexOf(mi[1]) < 0) visited.push(mi[1]); }
                else if (mo) leaving = true;
                else if (leaving) { place = ''; leaving = false; }
                continue;
            }
            if (s.key != null) at[String(s.key)] = place;
            const re = /\[Char\|([^|\]\n]+)/g;
            let m;
            while ((m = re.exec(s.ai))) add(m[1], place);
        }
        const worlds = (await _get(K_WORLDS, [])) || [];
        const byName = n => { let hit = null; worlds.forEach(w => { if (w && w.name === n && (!hit || (w.ts || 0) >= (hit.ts || 0))) hit = w; }); return hit; };
        let team = [];
        try {
            const curId = await _getCurrentId();
            const w = curId ? worlds.find(x => x && x.id === curId) : null;
            if (w) team = (w.travelers || []).filter(t => t && t.recruited && !t.gone && t.name).map(t => String(t.name));
        } catch (e) {}
        const val = { places, at, visited: visited.map(n => { const w = byName(n); return { name: n, genre: (w && w.genre) || '' }; }), team };
        _castMemo = { cid, at: Date.now(), val };
        return val;
    }
    // 🕰 某個時間點主角在哪（11-15，委託那種只記了時間的舊紀錄用）：回 [{ name, start, end }]，還沒撤離的那一趟 end＝Infinity；
    //   讀不到聊天回 null（＝認不出，照送）。一分鐘內、或沒換世界就重用。
    let _tripMemo = null;
    async function tripsInfo() {
        const cid = _cid();
        if (_tripMemo && _tripMemo.cid === cid && Date.now() - _tripMemo.at < 60000) return _tripMemo.val;
        const marks = await _tripMarks();
        if (!marks) return null;
        const out = [];
        let cur = null;
        marks.forEach(m => {
            if (cur && cur.at && m.at) out.push({ name: cur.name, start: cur.at, end: m.at });
            cur = (m.kind === 'in') ? m : null;
        });
        if (cur && cur.at) out.push({ name: cur.name, start: cur.at, end: Infinity });
        _tripMemo = { cid, at: Date.now(), val: out };
        return out;
    }
    // 一趟一趟的時間：進門那則 → 撤離那則（或直接進了下一個世界）。[{ name, start, end }]；時間讀不到的那趟不算（寧可不收也別收錯）
    function _closedTrips(marks) {
        const out = [];
        let open = null;
        (marks || []).forEach(m => {
            if (open && open.at && m.at) out.push({ name: open.name, start: open.at, end: m.at });
            open = (m.kind === 'in') ? m : null;
        });
        return out;
    }
    // 這一趟從什麼時候開始（毫秒）：DIVE 那刻記的 K_TRIP；這版之前進去的沒記 → 聊天裡最後一次進這個世界那則的時間。認不出回 0
    async function _tripSince(id) {
        try { const rec = await _get(K_TRIP, null, _cid()); if (rec && rec.id === id && rec.at) return rec.at; } catch (e) {}
        const w = await _worldById(id);
        if (!w || !w.name) return 0;
        let t = 0;
        ((await _tripMarks()) || []).forEach(m => { if (m.kind === 'in' && m.name === w.name && m.at) t = m.at; });
        return t;
    }
    async function _worldIdByName(name) {
        const list = (await _get(K_WORLDS, [])) || [];
        let hit = null;
        list.forEach(w => { if (w && w.name === name && (!hit || (w.ts || 0) >= (hit.ts || 0))) hit = w; });
        return hit ? hit.id : '~' + name;   // 世界已經刪了：用名字收著（刪掉的世界進不去，也就不會放回來）
    }
    let _packQ = Promise.resolve();   // 換世界、每輪確認、換聊天室可能同時叫：一次跑一個，免得兩邊同時搬同一包
    function _syncWorldPacks(left) {
        const job = _packQ.then(() => _syncWorldPacksNow(left));
        _packQ = job.catch(() => {});
        return job;
    }
    const _sweptNow = new Set();   // 這次開機已經認過舊資料的聊天室（讀不到聊天的那種下次開機再試，不要每輪重讀）
    // 這一趟的進門時間記一份：沒有 K_TRIP 的舊資料要讀整個聊天才知道，每輪確認都會問，不能每輪重讀
    const _sinceMemo = new Map();
    async function _sinceCached(cid, id) {
        const k = cid + '|' + id;
        if (_sinceMemo.has(k)) return _sinceMemo.get(k);
        const t = await _tripSince(id);
        if (t) _sinceMemo.set(k, t);   // 讀不到不記：下一輪再試
        return t;
    }
    async function _syncWorldPacksNow(left) {
        const db = _db();
        if (!db || !db.getAllVarPacks || !db.saveVarPack || !db.deleteVarPack) return;
        const AD = win.OS_AVS_ADAPTER || window.OS_AVS_ADAPTER;
        const cid = (AD && AD.getCurrentChatId && AD.getCurrentChatId()) || _cid();
        if (!cid) return;
        const curId = await _getCurrentId();
        const SR = win.OS_STATE_RUNTIME || window.OS_STATE_RUNTIME;
        const fold = k => { const Z = win.OS_ZH || window.OS_ZH; return (Z && typeof Z.key === 'function') ? Z.key(String(k)) : String(k); };
        let all = (await db.getAllVarPacks()) || [];
        const mine = () => all.filter(p => p && p.chatId === cid);
        const stow = (await _get(K_STOW, null, cid)) || {};
        let stowDirty = false, packsChanged = false, valsChanged = false, force = !!left;

        // ① 認主。剛結束的那一趟：進門之後建的包都算那個世界的
        const claim = [];
        if (left && left.id && left.since) {
            mine().forEach(p => { if (!_packOwner(p, cid) && _packTs(p) >= left.since) claim.push({ p, world: left.id }); });
        }
        // 人還在世界裡：進門之後建的包當場就認這個世界（11-15 起；以前等撤離才認）——
        //   ⑤ 要靠它知道「這個世界有沒有自己的狀態欄」，在裡面按「開始追蹤狀態」那一輪起奧瑞亞那份就該收。
        //   進門時間讀不到（0）就不認，寧可晚一點收也別把奧瑞亞那包認錯。
        if (!left && curId && mine().some(p => !_packOwner(p, cid) && _packTs(p))) {
            const since = await _sinceCached(cid, curId);
            if (since) mine().forEach(p => { if (!_packOwner(p, cid) && _packTs(p) >= since) claim.push({ p, world: curId }); });
        }
        // 這版之前就撤離的（11-05 以前撤離的那些）：照聊天裡進門、撤離那兩則的時間認，每個聊天室認一次
        if (!left && !_sweptNow.has(cid)) {
            const loose = mine().filter(p => !_packOwner(p, cid) && _packTs(p));
            if (!loose.length || (await _get(K_STOW_SWEPT, 0, cid))) _sweptNow.add(cid);
            else {
                const marks = await _tripMarks();   // null＝還讀不到聊天（模組還沒載好）→ 下一輪再試
                if (marks) _sweptNow.add(cid);
                if (marks && !marks.some(m => !m.at)) {   // 有一則沒時間 → 這次不認（寧可不收也別收錯），下次開機再試
                    const trips = _closedTrips(marks);
                    for (const p of loose) {
                        const ts = _packTs(p);
                        const t = trips.find(x => ts >= x.start && ts <= x.end);
                        if (t) claim.push({ p, world: await _worldIdByName(t.name) });
                    }
                    await _set(K_STOW_SWEPT, 1, cid);
                }
            }
        }
        for (const c of claim) {
            c.p.wgOwn = { world: c.world, chat: cid };   // 認過就寫進包裡，之後不再靠時間猜
            await db.saveVarPack(c.p);
            force = true;
        }

        // ② 不屬於現在這個世界的 → 收起來：包從清單拿掉、它的面板先關（值在 ④ 跟著收）
        // 面板模板一個可能幾百 KB：真的要收、要放回來才讀（每輪確認多半什麼都不用做）
        let tplAll;
        const tplList = async () => {
            if (tplAll === undefined) { try { tplAll = (db.getAllUITemplates && db.saveUITemplate) ? ((await db.getAllUITemplates()) || []) : null; } catch (e) { tplAll = null; } }
            return tplAll;
        };
        let tplChanged = false;
        // 收一包：從清單拿掉、它開著的面板先關（記著，放回來時打開）；值在 ④ 跟著收
        const putAway = async (p, rec) => {
            rec.packs = (rec.packs || []).filter(x => x && x.id !== p.id).concat([p]);
            if (await tplList()) {
                for (const t of tplAll) {
                    if (!t || t.packId !== p.id || !t.isActive) continue;
                    t.isActive = false;
                    await db.saveUITemplate(t);
                    tplChanged = true;
                    if ((rec.tpls || (rec.tpls = [])).indexOf(t.id) < 0) rec.tpls.push(t.id);
                }
            }
            await db.deleteVarPack(p.id);
            all = all.filter(x => x && x.id !== p.id);
            stowDirty = packsChanged = force = true;
        };
        // 放回一整份（包、面板、值；值只補現在沒有的欄位）。world＝那個世界的 id；奧瑞亞那份傳 ''（不認主）
        const bringBack = async (key, world) => {
            const rec = stow[key];
            for (const p of (rec.packs || [])) {
                if (!p || all.some(x => x && x.id === p.id)) continue;
                const back = Object.assign({}, p, { chatId: cid });
                if (world) back.wgOwn = { world: world, chat: cid }; else delete back.wgOwn;
                await db.saveVarPack(back);
                all.push(back);
                packsChanged = true;
            }
            if (Array.isArray(rec.tpls) && rec.tpls.length && (await tplList())) {
                for (const t of tplAll) {
                    if (!t || rec.tpls.indexOf(t.id) < 0 || t.isActive) continue;
                    t.isActive = true;
                    await db.saveUITemplate(t);
                    tplChanged = true;
                }
            }
            if (SR && SR.putKeys && rec.values && Object.keys(rec.values).length) {
                try { if (await SR.putKeys(rec.values, cid)) valsChanged = true; } catch (e) { console.warn('[Worldgate③] 狀態值沒放回去', e); }
            }
            delete stow[key];
            stowDirty = true;
        };
        for (const p of mine()) {
            const w = _packOwner(p, cid);
            if (!w || w === curId) continue;
            let rec = stow[w];
            if (!rec) {
                const ww = w.charAt(0) === '~' ? null : await _worldById(w);
                rec = stow[w] = { name: ww ? ww.name : w.replace(/^~/, ''), at: Date.now(), packs: [], values: {}, tpls: [] };
            }
            await putAway(p, rec);
        }

        // ③ 回到收著的那個世界 → 放回來
        if (curId && stow[curId]) await bringBack(curId, curId);

        // SN 收尾設計的那包：人在那個世界裡就替這個聊天室掛上（只掛定義：變數說明每一輪由 state_runtime 組進提示詞，第一章起抽狀態的副模型照說明填值）
        const w = curId ? await _worldById(curId) : null;
        const vars = (w && w.plan && Array.isArray(w.plan.vars)) ? w.plan.vars.filter(v => v && v.name) : [];
        const want = vars.length ? 'pack_wg_' + w.id + '_' + cid : '';
        const snOld = curId ? 'pack_wg_' + curId + '_' + cid : '';
        if (snOld && !want && all.some(p => p && p.id === snOld)) {   // 企劃的狀態欄被拿掉了
            await db.deleteVarPack(snOld);
            all = all.filter(p => p && p.id !== snOld);
            packsChanged = true;
        }
        if (want) {
            const variables = vars.map(v => ({ name: String(v.name), type: v.type || 'string', defaultValue: v.defaultValue == null ? '' : String(v.defaultValue), desc: String(v.desc || '') }));
            const cur = all.find(p => p && p.id === want);
            if (!cur || JSON.stringify(cur.variables) !== JSON.stringify(variables)) {
                const pk = { id: want, name: '世界門・' + w.name, chatId: cid, variables, wgOwn: { world: w.id, chat: cid },
                    notes: 'SN 企劃室收尾時替「' + w.name + '」設計的狀態欄。人在這個世界裡自動掛上，撤離或換到別的世界就收起來。' };
                await db.saveVarPack(pk);
                if (!cur && w.plan.furnaceStyles?.length) win.OS_AVS.furnacePresets.replace([pk.id], w.plan.furnaceStyles);
                all = all.filter(p => p && p.id !== want).concat([pk]);
                packsChanged = true;
            }
        }

        // ⑤ 奧瑞亞那份（綁這一室、不屬於任何世界的包）：人在「有自己狀態欄」的世界裡就整組收起來（11-15），
        //   回奧瑞亞、或到沒有狀態欄的世界（愛麗絲當場許願建的那種）再放回來。值在 ④ 跟著收；兩邊都有的欄位照舊共用一格、不收。
        //   11-15：給世界門生成狀態後，奧瑞亞的狀態也跟著劇情送過去、兩邊打架，即使面板上已經取消啟用
        //   ——「取消啟用」只關面板，綁這一室的包每輪都把說明和值送給寫劇情的模型；以前只收世界的，奧瑞亞那包一直跟進世界。
        //   全域的包（沒綁任何一室）不動：別的故事也在用，不能從清單拿掉。
        const ownHere = !!curId && all.some(p => p && _packOwner(p, cid) === curId);
        if (ownHere) {
            for (const p of mine()) {
                if (_packOwner(p, cid)) continue;
                await putAway(p, stow[HOME] || (stow[HOME] = { name: '奧瑞亞', at: Date.now(), packs: [], values: {}, tpls: [] }));
            }
        } else if (stow[HOME]) {
            await bringBack(HOME, '');
        }

        // ④ 收著的世界那幾欄的值：現在沒有別的包在記的，從狀態裡整組收走（放進收著的那份，回去時放回來）。
        //   每輪確認都會對一次：網頁版刪章重算、或晚一步的寫入把它們帶回來，下一輪又收走
        if (SR && SR.takeKeys) {
            const live = new Set();
            all.forEach(p => { if (p && (!p.chatId || p.chatId === cid) && Array.isArray(p.variables)) p.variables.forEach(v => { if (v && v.name) live.add(fold(v.name)); }); });
            let now = null;
            if (!force) { try { const E = win._AVS_ENGINE || window._AVS_ENGINE; now = (E && E.read) ? (E.read() || {}) : null; } catch (e) {} }
            const nowKeys = now ? new Set(Object.keys(now).map(fold)) : null;
            for (const wid of Object.keys(stow)) {
                if (wid === curId) continue;
                const rec = stow[wid];
                if (!rec.values || typeof rec.values !== 'object') rec.values = {};
                const keys = new Set();
                (rec.packs || []).forEach(p => (p && Array.isArray(p.variables) ? p.variables : []).forEach(v => { if (v && v.name) keys.add(String(v.name)); }));
                Object.keys(rec.values).forEach(k => keys.add(k));
                const take = Array.from(keys).filter(k => !live.has(fold(k)) && (!nowKeys || nowKeys.has(fold(k))));
                if (!take.length) continue;
                let got = {};
                try { got = (await SR.takeKeys(take, cid)) || {}; } catch (e) { console.warn('[Worldgate③] 那個世界的狀態值沒收走', e); }
                Object.keys(got).forEach(k => { if (!Object.prototype.hasOwnProperty.call(rec.values, k)) rec.values[k] = got[k]; });
                if (Object.keys(got).length) { stowDirty = true; valsChanged = true; }
            }
        }

        if (stowDirty) await _set(K_STOW, stow, cid);
        if (tplChanged) {
            try {
                const A = win.OS_AVS || window.OS_AVS;
                if (A && A.saveActiveTplCache && db.getAllUITemplates) A.saveActiveTplCache(((await db.getAllUITemplates()) || []).filter(t => t && t.isActive));
            } catch (e) {}
        }
        if (packsChanged) { try { win.dispatchEvent(new Event('AVS_PACKS_UPDATED')); } catch (e) {} }
        if (packsChanged || valsChanged || tplChanged) {
            try { (win.OS_AVS_STATE || window.OS_AVS_STATE)?.refresh?.(); } catch (e) {}
            const names = Object.keys(stow).map(k => stow[k] && stow[k].name).filter(Boolean);
            console.log('[Worldgate③] 🧾 狀態欄跟著世界換好了：' + (curId ? '在「' + ((w && w.name) || curId) + '」' : '在奧瑞亞') + (names.length ? '；收著的：' + names.join('、') : ''));
        }
    }
    // 舊資料搬家:把 global 那一格搬進「現在這個聊天室」，然後清掉。
    //   只做一次，其餘聊天室從乾淨狀態開始——所以絕不能在拿不到 chatId 時就清掉 global。
    async function _migrateCurrent() {
        try {
            const g = await _get(K_CURRENT, '');            // 不帶 chatId＝讀舊的 global 那一格
            if (!g) return;
            const c = _cid();
            if (!c) return;   // 聊天室還沒就緒 → 這輪不動，等 CHAT_CHANGED 再來
            if (!(await _get(K_CURRENT, '', c))) await _set(K_CURRENT, g, c);
            await _set(K_CURRENT, '');                     // 清掉 global，之後只認 chat-scope
            console.log('[Worldgate③] 目前世界已改綁 chatId:' + c);
        } catch (e) {}
    }
    function _th() { return win.TavernHelper || window.TavernHelper; }
    function _gate() { return win.AURELIA_WORLDGATE || window.AURELIA_WORLDGATE; }
    // 🌐 網頁版（10-20 補齊）：沒有酒館世界書可寫——世界檔案不落地，組提示詞時由 pwaWorldLore 從檔案庫現組；
    //   「這段在哪個世界」照舊綁 _cid()（網頁版那把就是故事 id）；DIVE 的開場指令交給劇情播放器送（_toVn）。
    function _pwa() { try { return !!(win.OS_API && win.OS_API.isStandalone && win.OS_API.isStandalone()); } catch (e) { return false; } }
    // 讀別的書（熟人檔案）：酒館問酒館助手，網頁版問世界書 app 的書包（同一組函式名）
    function _lbApi() { return _pwa() ? ((win.OS_WORLDBOOK && win.OS_WORLDBOOK.lorebookApi) || null) : _th(); }
    // 🎲 VN 自由模式跟著「人在不在視差世界」走：旅人每趟隨機生成、沒有表情圖庫,
    //   立繪本來就全走生成 → 世界裡固定純生成,撤離自動回使用者在藏書選的模式(那邊的設定不會被動到)。
    //   模組自己讀 isInParallax() 判斷,這裡只負責在狀態可能變了的時候戳它一下;
    //   它有「跟上次一樣就不動」的記憶,所以每則訊息戳一次也不會反覆讀世界書。
    function _syncFreeMode() {
        try { return (win.VN_FREE_MODE || window.VN_FREE_MODE)?.applyForCurrent?.() || Promise.resolve(); }
        catch (e) { return Promise.resolve(); }
    }
    function _mkId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
    function _esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])); }
    // 只把最近那一層捲得動的格子捲到看得見（block:nearest）。scrollIntoView 會連外層一起捲，大廳的窗口會被帶歪
    function _scrollNearest(el) {
        if (!el) return;
        let box = el.parentElement;
        while (box && box !== document.body && box !== document.documentElement) {
            const oy = getComputedStyle(box).overflowY;
            if ((oy === 'auto' || oy === 'scroll') && box.scrollHeight > box.clientHeight) break;
            box = box.parentElement;
        }
        if (!box || box === document.body || box === document.documentElement) return;
        const er = el.getBoundingClientRect(), br = box.getBoundingClientRect();
        const off = er.top - br.top - box.clientTop;
        if (off >= 0 && off + er.height <= box.clientHeight) return;   // 已經整個看得到
        const top = (off < 0 || er.height > box.clientHeight) ? box.scrollTop + off : box.scrollTop + off - (box.clientHeight - er.height);
        box.scrollTo({ top: Math.max(0, top) });
    }

    // ── 副模型呼叫(仿 os_cafe:優先副模型 config,失敗回 null 讓 UI 給重試) ──
    function _extractJSON(raw) {
        const m = String(raw || '').match(/[\[{][\s\S]*[\]}]/);
        if (!m) return null;
        try { return JSON.parse(m[0]); } catch (e) {}
        // 10-29 實測 Haiku 5.5 寫成就清單，最後一個陣列後面多了一個逗號（],}）→ 整份報廢、白燒一班。
        //   括號前面多出來的逗號剝掉再試一次（字串裡剛好有「,}」的機會很小，剝錯了也只是跟原本一樣讀不到）
        try { return JSON.parse(m[0].replace(/,(\s*[\]}])/g, '$1')); }
        catch (e) { return _salvageObjects(raw); }   // 被截斷 → 還是把已經寫完的那幾個撿回來
    }
    // 🚨JSON 被截斷時別整包丟掉:掃出所有「大括號成對且 parse 得過」的物件。
    //   四個旅人寫到第三個被切,以前是回空陣列→整批失敗→使用者手動重按(實測連按三次都是這樣),
    //   現在至少拿得到前兩三個,不用再燒一次主模型。
    function _salvageObjects(raw) {
        const s = String(raw || '');
        const out = [];
        for (let i = 0; i < s.length; i++) {
            if (s[i] !== '{') continue;
            let depth = 0, inStr = false, esc = false;
            for (let j = i; j < s.length; j++) {
                const c = s[j];
                if (esc) { esc = false; continue; }
                if (c === '\\') { esc = true; continue; }
                if (c === '"') { inStr = !inStr; continue; }
                if (inStr) continue;
                if (c === '{') depth++;
                else if (c === '}') {
                    depth--;
                    if (depth === 0) {
                        try { const o = JSON.parse(s.slice(i, j + 1)); if (o && o.name) out.push(o); } catch (e) {}
                        i = j;   // 這顆處理完，從它後面繼續找
                        break;
                    }
                }
            }
        }
        if (out.length) console.warn('[Worldgate③] JSON 疑似被截斷,已搶救 ' + out.length + ' 筆');
        return out.length ? out : null;
    }
    function _stripFences(s) {
        return String(s == null ? '' : s).replace(/^\s*```[a-zA-Z]*\s*\n?/, '').replace(/```\s*$/, '').trim();
    }
    // 🚨模型會照著角色卡的系統規範多吐一堆附加模組(思考鏈/草稿/摘要/選項/免責聲明)。
    //   那些是給劇情用的,對世界檔案完全是垃圾——不清掉的話:①整包被當成世界正文寫進世界書條目
    //   ②下一支 API 又把它整包當「世界檔案」餵回去(實測送出字數從三千暴增到一萬三)
    //   ③輸出額度被附加模組吃掉 → 旅人 JSON 被截斷 → 召集失敗要重按 → 又是好幾次呼叫。
    function _cleanModelOutput(s) {
        let t = String(s == null ? '' : s);
        ['thinking', 'think', 'draft', 'branches', 'disclaimer', 'reasoning', 'plan'].forEach(tag => {
            t = t.replace(new RegExp('<' + tag + '[^>]*>[\\s\\S]*?<\\/' + tag + '>', 'gi'), '');
            t = t.replace(new RegExp('<\\/?' + tag + '[^>]*>', 'gi'), '');   // 只剩單邊標籤也清掉
        });
        const cm = t.match(/<content>([\s\S]*?)<\/content>/i);   // 有包 <content> 就只取裡面
        if (cm) t = cm[1];
        return t.replace(/<!--[\s\S]*?-->/g, '')                 // <!-- {} --> 這種殘留
                .replace(/\n{3,}/g, '\n\n').trim();
    }
    // asText=true:世界檔案正文近三千字,包進 JSON 字串太容易被引號/換行搞爆 parse → 直接收 markdown 純文字
    // 🚨stream:長輸出的那幾支一定要開。非串流是整篇生完才回第一個位元組,反代那條連線空掛著,
    //   實測世界檔案要寫七千多 token、跑 250~260 秒,反代 300 秒整掐斷 → 502 upstream request failed。
    //   短的那支(抽種子,三十秒)不必開,維持原樣。
    // onChunk:串流途中每收到一塊就被叫一次,參數是「到目前為止的全文」(不是增量)。
    //   只有選了連接 profile 的人真的會串流,其餘路徑送出去也是整篇才回 → onChunk 從頭到尾不觸發,行為同以往。
    // 🧠 思考型模型的輸出上限要留思考的位子:Claude 5.5 一代(和 Gemini 的思考型)不送思考參數也會先想,思考也算在上限裡。
    //   10-28/29 用官方 Opus/Sonnet/Haiku 5.5 實測:結束畫面上限 8192 時 Haiku 八千多全是思考、一個字沒寫;
    //   抽種子三顆都要 2800~4900(原本吃使用者填的最大輸出,預設 2000);展開世界、召集旅人 Sonnet/Haiku 要 1 萬~2 萬(原本 8192)。
    //   所以世界門每一通在原生格式(Claude 原生、Gemini 原生)都拉到這麼高:只按真的寫出來的字算錢,開高不多花。
    //   OpenAI 相容那條不拉:常接 DeepSeek 這種上限 8192 的站,填超過會直接被退件。
    const _THINK_ROOM = 48000;
    async function _callAI(prompt, label, route, useMain, asText, stream, onChunk) {
        const api = win.OS_API || window.OS_API;
        if (!api || !api.chat) return null;
        try {
            let config = {};
            const OS = win.OS_SETTINGS || window.OS_SETTINGS;
            if (OS) {
                if (useMain) {
                    config = OS.getConfig() || {};   // 主模型:展開世界=正文+四張身分卡+考題包,重活別省
                } else {
                    const sec = OS.getSecondaryConfig ? OS.getSecondaryConfig() : null;
                    config = (sec && (sec.key || (sec.useSystemApi && sec.stProfileId))) ? sec : OS.getConfig();
                }
            }
            // 複製再改:config 是 getConfig()/getSecondaryConfig() 回傳的,直接改等於動到設定本身。
            config = Object.assign({}, config || {}, { route });
            // 長輸出那幾支保底 8192:副模型的預設額度只有 1000,旅人那包 JSON 會被印到一半 → 整份 parse 失敗。
            // 原生格式每一通拉到 _THINK_ROOM。不動使用者填的數值本身,只在這一趟呼叫拉高(同 chatMain 的做法)。
            const _mt = parseInt(config.maxTokens);
            const _fmt = String(config.apiFormat || 'openai');
            const _old = stream === true ? Math.max(8192, isNaN(_mt) ? 0 : _mt) : _mt;   // 沒有思考位子時本來會送的
            const _need = (_fmt === 'anthropic' || _fmt === 'gemini') ? _THINK_ROOM : (stream === true ? 8192 : 0);
            let lifted = false;
            if (_need && (isNaN(_mt) || _mt < _need)) { config.maxTokens = _need; lifted = _need !== _old; }
            const ask = cfg => new Promise((resolve, reject) => {
                api.chat([{ role: 'system', content: prompt }], cfg, (typeof onChunk === 'function' ? onChunk : null), resolve, reject, { task: useMain ? 'worldgate_expand' : 'worldgate', label, keepCodeFences: true, stream: stream === true });
            });
            let raw;
            try { raw = await ask(config); }
            catch (e) {
                // 舊型號寫不到這麼長(Opus 4.1 只到 32000、Gemini 2.0 只到 8192),拉高的上限會被退件 → 照原本的上限再送一次
                if (!lifted || !/max_tokens|max.?output.?tokens|output tokens/i.test(String((e && e.message) || e))) throw e;
                console.warn('[Worldgate③] ' + label + ':這顆模型不收 ' + config.maxTokens + ' 的上限,照原本的再送一次');
                raw = await ask(Object.assign({}, config, { maxTokens: isNaN(_old) ? undefined : _old }));
            }
            return asText ? _stripFences(raw) : _extractJSON(raw);
        } catch (e) { console.warn('[Worldgate③] ' + label + ' 失敗', e); return null; }
    }

    // 🚨抽種子那支本來完全不知道檔案庫裡已經有什麼,每次都是一張白紙 →
    //   模型會一直回到中文命名的慣性用字(翡翠、霓虹、星辰、緋紅那一批),連抽好幾個世界都撞同一個字。
    //   把已有的名字餵回去它才避得開。只給名字,不給概念:餵多了它會連題材一起模仿。
    async function _usedNamesLine() {
        const names = (await _get(K_WORLDS, [])).filter(w => w && !w.night).map(w => w.name).filter(Boolean).slice(0, 12);
        if (!names.length) return '';
        return '【檔案庫裡已經有的世界】' + names.join('、') + '\n' +
            '新的四顆不可以跟上面同名,也不可以沿用上面任何一個字或詞來組名字。' +
            '換一組完全不同的意象與構詞方式,不要跟上面是同一種味道。\n';
    }
    // ── 種子抽選(1次API→4顆種子;hint=玩家偏好詞可空) ──
    async function _drawSeeds(hint) {
        const prompt =
            '你是一位資深的跑團世界觀設計師,替玩家設計可以長期生活、探索的異世界。請生成 4 顆世界種子。只回傳純 JSON 陣列:\n' +
            '[{"genre":"{題材類型,不超過8字,例如:劍與魔法/仙俠修真/神話史詩/海洋與深淵/蒸汽工業/民俗怪談}","type":"{基調,不超過6字}","name":"{世界名,不超過8字,有記憶點}","concept":"{一句話概念,不超過25字}","twist":"{這個世界跟別處最不一樣的地方:這裡本來就是這樣運作的,不是哪個人或機構定出來要大家照辦的程序,不超過45字}","daily":"{因為它,這裡的人最想要、最怕失去的是什麼,不超過25字}","style":"{視覺風格,名詞短語,不超過5字}","lure":"{這個世界最吸引人的那樣東西,名詞短語,不超過5字}","danger":"{主要危險,名詞短語,不超過5字}","crisis":"{這個世界現在正在發生、玩家會撞上的事,不超過20字}"}]\n' +
            // 🚨type 一樣不給清單(理由同下面 twist 那段)。只講它是哪一個維度、以及四顆要拉開。
            '【基調 type】type 跟 genre 是兩件事:genre 是題材,type 是玩家住進去會過什麼樣的日子、故事讀起來是什麼味道。不要把題材再寫一次當 type。\n' +
            '4 顆種子的 type 必須明顯不同,而且**不是每個世界都要背著沉重的使命或世界級危機**——至少要有一顆是低風險、可以慢慢過日子的走向。\n' +
            // style/lure/danger 是面板上的三顆標籤(印在概念圖上),不是句子。放寬字數它就會寫成短句、
            //   標籤直接撐爆整排(舊世界的「幸福感作為通用貨幣」就是這樣長出來的)。
            '【標籤 style / lure / danger】這三個是印在世界概念圖上的短標籤,只寫名詞短語,不要動詞、不要句子、不要標點。\n' +
            'danger 與 crisis 的量級要跟著 type 走:輕鬆或日常向的世界就寫當地人真的在煩惱的小事,不要硬套災難;沉重或高風險的才寫大危機。世界不會因為沒有末日就不值得去。\n' +
            (hint
                ? '【題材鎖定,硬性要求】玩家指定:「' + hint + '」。4 顆種子的 genre 全部都要落在這個題材裡,不准有任何一顆跑題。差異體現在基調、地域、文明、勢力、核心規則與危機上,不是靠換題材製造差異。\n'
                : '【題材分配】4 顆種子的 genre 要分屬四種不同題材,且至少 3 顆是非科幻題材(劍與魔法、仙俠修真、神話史詩、海洋與深淵、蒸汽工業、民俗怪談、荒野拓荒、宮廷權謀、妖怪異聞等,不限於此)。不要每次都往科技或未來的方向靠。\n') +
            '【用詞守則】世界名、地名、貨幣、職業、勢力、規則全部都要用該題材自己的語彙。除非題材本身就是科幻,否則不得出現系統、數據、程式、介面、協議、迴路、晶片、義體、賽博等科技說法,也不要把世界寫成模擬空間或遊戲副本——它就是一個真實存在的世界。\n' +
            // 🚨別在這裡列「領域清單」或造句範例:模型會直接照著清單輪流填,四顆種子就變成同一個模子印的。
            //    只描述要什麼特質、以及不要哪一種句型,把想法留給模型自己長。
            // 12-12：twist／daily 以前寫「左右怎麼謀生、往來的規矩」「長出行當生意、玩家能交易鑽空子」「多出什麼營生」，
            //   世界核心長成辦事章程、劇情變成接差事跑腿（同一個病 12-10 已在白板 SEED_FMT 改過）；照白板那份改成世界本身的性質＋人因此在乎什麼
            'twist 是種子的靈魂,寫的是這個世界本來就怎麼運作,不是景觀:它讓這裡的人怎麼活、在乎什麼、怕什麼,不是只是看起來奇特。\n' +
            // 🚨這裡以前寫「這裡的人被什麼事情限制住、因此不得不怎麼做」,結果四顆種子全變成
            //    「全民禁止某事＋所有人每天做某個服從動作」——整個世界只剩遵守與違反,沒得探險。
            'twist 不可以是「全體禁止某件事」或「所有人都必須做某個動作」這種一體適用的禁令。' +
            '那種世界走到哪裡都在應付同一條規定,除了守規矩之外沒別的事可做。' +
            '這裡的日常——吃住、走路、講話、做買賣——本來就該是通的,規則只改變其中一部分,不是把生活整個換成服從流程。\n' +
            'twist 要打開可能性,不是關掉:它讓這裡的人有別處沒有的盼望、恐懼、牽扯與爭執,' +
            '不是一條人人只能服從的規定,也不是哪個人或機構定出來要大家照辦的程序。\n' +
            '寫 twist 時不要用「某個抽象概念等於、變成或存放在某個具體東西」的句型——那是同一個套路換皮,四顆並排會像同一個模子印出來的。句子裡要看得見人在做什麼,不是只有一個奇觀設定。\n' +
            '4 顆種子的 twist 不可以是同一種句型,也不要全都圍著同一件事打轉。用該題材自己的語言寫。\n' +
            'daily 寫的是因為它,這裡的人最想要、最怕失去的是什麼,不是他們為了守規矩而做的例行動作,也不是靠它做什麼買賣。具體到看得見人,不要抽象形容。\n' +
            '世界必須適合多目的探索(可戰鬥/解謎/交易/採集/調查/純閒逛),不要設計成單一主線。\n' +
            (await _usedNamesLine()) +
            '語言:繁體中文。';
        const arr = await _callAI(prompt, '世界門抽種子', 'worldgate_seeds');
        return (Array.isArray(arr) ? arr : []).filter(s => s && s.name).slice(0, 5);
    }

    // ── 展開世界(主模型,2次API):①世界檔案正文十節1800~2600字 ②四名旅人身分卡+偶遇考題包 ──
    //    分兩次是因為兩份加起來遠超單次輸出上限,擠在一起=旅人考題必被截斷(整包 JSON 一起報廢)。
    //    正文改收 markdown 純文字(不包 JSON 字串),近三千字的引號換行不會再搞爆 parse。
    function _genreLine(seed) {
        return '【題材】' + String(seed.genre || seed.style || '') + '——專有名詞、貨幣、職業、勢力、危機、風景全部都要落在這個題材裡,一個字都不准跑題。' +
            '除非題材本身就是科幻,否則不得出現系統、數據、程式、介面、協議、迴路、裝備艙、探勘隊這類科技或現代說法。\n';
    }
    // 🚨基調要跟著種子一路帶下去:下面的十節規格本身很重(正史、勢力邦交、危機引擎),
    //    不特別壓住的話,一個輕鬆向的種子會被規格硬拉回史詩災難片。
    function _toneLine(seed) {
        const t = String((seed && seed.type) || '').trim();
        return t ? '【基調】' + t + '——每一節的取材、事件量級與敘述口吻都要維持這個基調。' +
            '危機與危險的規模要跟基調相稱:輕鬆或日常向就把衝突留在人與人之間的小麻煩,不要升級成世界存亡;' +
            '沉重或高風險向才鋪大災難。不要因為規格裡有「危機」欄位就硬寫一場浩劫。\n' : '';
    }
    const _WORLD_SECTIONS =
        // 12-10:這份說明書以前要行當生意、物價表、生存數值、第一筆錢、找活的規矩、勢力「能給玩家什麼／要玩家付出什麼」、
        //   人物「什麼條件下變盟友或委託人」、十節列一張機會麻煩清單——寫出來的世界劇情固定成「接差事→跑腿→算錢→交差」的循環。
        //   改成每節都落在人想要什麼、怕什麼、正在做什麼;節數和標題不動(第三節、第九節有程式照標題找)
        '## 一、世界總覽\n世界名 / 一句話概念 / 題材與視覺風格 / 核心法則(把種子的 twist 落實成完整規則:這個世界本來就是這樣運作的,它讓這裡的人怎麼活、在乎什麼、怕什麼,一般人怎麼跟它相處而不是天天對抗它,以及踩過頭時會付出什麼代價) / 這個世界現在正在發生的事 / 住在這裡的人各自在追求什麼(不同的人追求不同的東西,不要寫成一個所有人共同的目標,也不要寫成指派給玩家的任務)。\n' +
        // 🚨這節以前寫「走過去要多久」「從哪裡能走去哪裡」,模型照著字面辦事——會飛的種族全程用走的、
        //   水底世界也在趕路。誘導詞換成中性的說法,移動方式交給下面【起居】那條由世界自己決定。
        '## 二、世界地圖\n先用一段話交代區域之間的相對位置與通行關係(誰接壤誰、往來一趟要多久、路上會遇到什麼),再逐一寫入口區與另外 2~3 個區域,每區都要有:名稱 / 類型(降生地、城市、荒野、邊境、禁區) / 樣貌與環境 / 由誰控制 / 住著什麼樣的人、他們在這裡為什麼事爭執或盼著什麼 / 主要危險 / 通往哪些區域 / 移動需要的條件或代價。要讓人看得出「從哪裡能到哪裡、靠什麼過去」,不是幾個漂浮的地名。\n' +
        '## 三、降生點與初始配置\n玩家降生時看到的第一幕 / **世界法則把他的身體改造成什麼**(這一項要寫滿:改成什麼樣的身體、哪裡跟原本不同、他自己第一次意識到時的反應) / 當地人怎麼理解他的身分 / 身上的衣著、隨身物品和一點錢 / 身體能力與限制 / 初期能安全落腳的地方 / 他落地時身上的處境:誰認得他或把他當成誰、他跟這裡的誰扯上了關係、他自己想要什麼或放不下什麼(這是他自己的事,不是別人派給他、要按期交差的差事)。\n' +
        '## 四、社會結構\n統治方式 / 階級與身分制度 / 主要職業 / 資源由誰生產、控制、分配 / 法律、執法者與刑罰 / 宗教或主流信仰 / 普通人一天怎麼過 / 外來者在這裡會被怎麼對待。勢力是演員,社會結構才是舞台——不准只寫兩個勢力對立就當交代完。\n' +
        '## 五、社會常識\n當地人從小就知道、外來者最容易踩雷的事:日常禮儀 / 禁忌 / 危險徵兆 / 常見騙局 / 通用暗語或俗諺 / 對死亡、婚姻、親屬、財產的看法 / 這裡的人私底下怎麼看待那些規矩(誰陽奉陰違、誰當真) / 哪些舉動會立刻讓人看出他是外來者。這節直接決定 NPC 講不講人話,要具體到可以照著演,不要寫成抽象形容。\n' +
        '## 六、經濟與生活\n貨幣叫什麼、從哪來 / 什麼東西在這裡貴得離譜、什麼不值錢 / 窮人和有錢人的日子差在哪 / 這裡的人為錢做過什麼不體面的事。寫出生活的感覺就好,不列價目表,劇情裡不用算帳。\n' +
        '## 七、勢力與邦交\n3~4 個主要政權或勢力,每個都要有:控制地域 / 公開目標 / 真正想要的東西 / 與其他勢力的關係(貿易、戰爭、停戰、聯姻) / 他們眼下正在爭什麼、誰會因此受傷。就算這個世界沒有「國家」,也要用城邦、部族、教團、商會之類的東西替代,不准整片世界只有兩幫人互瞪。\n' +
        '## 八、世界正史\n3~5 個歷史節點串成一條因果鏈,每個寫:事件名稱與年代 / 發生了什麼 / 誰因此獲利 / 誰被犧牲 / 留下什麼遺跡、制度或仇恨 / 它今天怎麼影響玩家。重點不是年表,是每段歷史都要留下今天還碰得到的後果。\n' +
        '## 九、核心人物\n3~4 位本世界的重要人物(本地人,不是同行旅人),每位寫:姓名與公開身分 / 所屬勢力 / 外在形象 / 真正的欲望 / 掌握的資源或秘密 / 最害怕失去什麼 / 與其他核心人物的關係 / 他眼下正在做什麼、接下來打算怎麼做(玩家不來他也照做) / 他的事會怎麼撞上玩家。他有自己的主意,不是等玩家滿足條件才開口的人。\n' +
        '## 十、這個世界自己在轉的事\n這裡的人本來就在忙的事情(跟玩家無關也照樣發生) / 3~5 件正在人和人之間醞釀的事:誰跟誰卡住了、各自想要什麼、不管它的話會怎麼鬧大、什麼時候會找上路過的人 / 這裡值得帶走的東西 / 要離開這個世界需要什麼條件(用世界自己的說法) / 玩家下次再進來時,世界可能已經自己變成什麼樣。\n' +
        // 🚨最後一條壓在規格尾巴:上面每一節都在給素材,不加這句的話 AI 會把它們排成一條主線推給玩家
        '## 收尾要求\n以上十節是「這個地方的樣子」,不是給玩家的任務清單。世界法則、危機、鉤子都只是擺在那裡的東西,玩家可以全部不理、只在這裡閒晃過日子,世界照樣運轉。不要安排一條非走不可的主線,不要把核心法則寫成玩家必須解決或必須遵守才能推進的關卡,也不要指定玩家該站在哪一邊。' +
        '也不要把世界寫成一份差事:玩家不是被聘來辦事、按期交差的人,這裡的人也不是等著發差事、收齊條件才開口的櫃檯。\n';
    // 玩家在選種子時填的追加要求。措辭要硬:寫成「可參考」會被當裝飾忽略(抽種子那邊的偏好詞就吃過這個虧)。
    function _noteLine(note) {
        note = String(note || '').trim();
        if (!note) return '';
        console.log('[Worldgate③] 已帶入玩家的追加要求:', note);   // 「我明明填了卻沒生效」時,先看這行有沒有印出來
        return '【玩家的追加要求·最高優先】' + note +
            '——這是玩家指定要有的東西。上面所有規格與鐵則若與它衝突,一律以這裡為準。' +
            '必須落實在世界裡並貫穿相關章節,不可以只在某一句話裡提一下就算數。\n';
    }
    // 🧑‍💼 白板企劃：人物照它寫進第九節；岔路要讓世界裡有發生的條件，但不寫成必定發生的事；結局和祕密不寫進檔案（另外附在條目最後給主持AI）
    function _planLine(plan) {
        if (!plan) return '';
        const people = (plan.people || []).map(x => '- ' + x.name + ':' + x.content).join('\n');
        const nodes = (plan.nodes || []).map(x => '- ' + x.name + (x.when ? '(什麼情況下會碰到:' + x.when + ')' : '') + ':' + x.content).join('\n');
        const endings = (plan.endings || []).map(x => '- ' + x.name + ':' + x.content).join('\n');
        return '【白板企劃·照這份寫】這個世界是 SN 32 樓的企劃室事先討論、規劃好的。\n' +
            (plan.player ? '玩家進來以後是:' + plan.player + '——第三節的降生與身分照這個寫。\n' : '') +
            '下面的人物要寫成第九節的核心人物:名字與背景照這份寫,可以補細節,不要改掉。祕密與真相那段是瞞著別人的事,世界檔案裡不要寫出來。\n' +
            '岔路與可能的結局是之後劇情可能怎麼走:世界檔案裡要有讓它們能發生的人、地方、勢力與條件,埋進相關章節;' +
            '但不要把岔路寫成必定發生的事件或主線,結局與祕密也不要寫進檔案(它們另外交給主持AI)。\n' +
            '人物:\n' + people + '\n岔路:\n' + nodes + '\n可能的結局:\n' + endings +
            (plan.secret ? '\n祕密與真相:' + plan.secret : '') + '\n';
    }
    // 世界檔案這一通拆成三塊：說明書(_worldPrompt)、讀回覆(_readWorld)、世界門自己叫(_expandWorldText)。
    //   前兩塊也借給 SN 白板的收尾那班用(snKit):走 SN 那條的世界由值班的人照同一份說明書寫,愛麗絲開門時不再生(10-29)
    function _worldPrompt(seed, note, plan) {
        return '你是一位資深的跑團世界觀設計師。請把以下世界種子擴寫成一份可以直接拿來跑團的世界檔案。\n' +
            _genreLine(seed) +
            _toneLine(seed) +
            '【世界種子】' + JSON.stringify(seed) + '\n' +
            '【輸出格式】直接輸出檔案正文,用下列標題分節,不要 JSON、不要程式碼區塊、不要開場白或結語。總長 1800~2600 字,十節依序寫完,每節都要有實質內容,不准只留標題或用一句話帶過。\n' +
            _WORLD_SECTIONS +
            '【鐵則】這是給人「住進去生活」的世界,不是觀光手冊:每個設定都要能回答「這裡的人因此想要什麼、怕什麼」。' +
            // 🚨這裡以前列了三種人類社會角色當範本,結果把「玩家會被改造成什麼」整條蓋掉——
            //    玩家永遠是人類、還被寫成潛水員(連負面提到的「潛水隊」都會被叫出來)。改成只講關係、不給身分範本。
            '玩家是被世界法則接住的外來者,不是外面派來執行任務的隊伍,這個世界不是一趟出差。當地社會會用他們自己的說法解釋他是什麼、從哪來;他在這裡有自己的牽扯和處境,不是來這裡就職的人。\n' +
            // 身體改造獨立成鐵則:埋在第三節的斜線清單裡份量不夠,壓不過其他規格。
            // 🚨玩家和四位同行旅人都是奧瑞亞的人類(現實層),進到世界裡才被改造成該世界的形態——
            //    同一套法則要套在全部進來的人身上,不是只有主角變、旅人還是人。
            '【身體】玩家與同行旅人都是從奧瑞亞進來的人類,落地時世界法則會把他們的身體改造成能在這裡活下去的樣子。' +
            '這副身體是進到這個世界才有的,不是他們原本的模樣;同一套法則套用在所有進來的人身上,不會只改主角一個。' +
            '如果這個環境對人類根本活不下去,那就必須改造,不准用護具、載具或某種道具讓人類身體照樣通行——那等於這個世界沒有法則。' +
            '改造成什麼由世界自己的邏輯決定,並且要跟第三節、第五節(當地人怎麼看待他們)、第六節(他們因此怎麼過日子)對得上。\n' +
            // 🚨不給例子只講性質:寫「水裡的人吃生食」「會飛的人不走樓梯」那種範例,模型抄的是形狀不是意思,
            //    下一個世界照樣端出同一套。這裡只點出「哪些事要重新想過」,答案交給世界自己的條件去推。
            '【起居】這裡的人是什麼樣的身體、住在什麼樣的環境、手上有什麼樣的移動與運輸手段,決定了他們最平常的事怎麼做:' +
            '怎麼往來與進出、怎麼取得食物又怎麼吃下去、怎麼安置身家、怎麼算距離與時間。' +
            '這些都要從這個世界自己的條件推出來,不要沿用人類在陸地上、在現代生活裡的預設做法。' +
            '聚落與建築是照住在裡面的多數人的身體蓋的,只有少數例外才需要另外準備設施。' +
            '這一項不必獨立成段,融進相關章節就好。\n' +
            '寧可少一個區域,不可少掉人:每一節都要看得到這裡的人想要什麼、怕什麼、正在做什麼。\n' +
            _planLine(plan) +
            // 🚨玩家的追加要求放最後:放前面的話後面隔著兩千多字規格才輪到下筆,權重被稀釋到等於沒寫。
            _noteLine(note) +
            // 給程式讀的四行分成前後兩個區塊。
            // 🚨兩張生圖關鍵詞改成寫在「正文之前」:正文要跑兩百多秒,關鍵詞先到就能一邊寫正文一邊把圖生好
            //   (同 VN 頭像早鳥搭串流便車那招)。擺在結尾等於整篇寫完才拿得到,提前量是零。
            //   代價:模型是還沒寫正文就先描述畫面,只能依種子推,不像寫完再回頭挑那麼貼——所以這裡要它照種子的地貌與氛圍寫。
            // 🚨同一個區塊裡的行必須綁在一起講。分開寫、各自標「只輸出這一行」的話,模型吐完第一行就當任務結束,
            //   第二行永遠是被漏掉的那個(實測:十節九千多字全寫完、關鍵字有、降生地整行不存在)。
            '【輸出順序】依序輸出三段:開頭兩行資料、世界檔案正文、結尾兩行資料。四行都必須有、缺一不可。\n' +
            // 這兩行是拿去生圖的,所以要英文關鍵詞;構圖與畫風由程式端補,這裡只寫「畫面裡有什麼」。
            '開頭第一行 概念圖:依世界種子的地貌與氛圍,用英文關鍵詞描述這個世界最具代表性的一幅遠景——地貌、建築樣式、天色與氣氛,' +
            '12~20 個詞、逗號分隔,只寫看得見的東西,不要寫人物、招牌文字、畫風或畫質詞\n' +
            '開頭第二行 方位圖:用英文關鍵詞描述從高空俯瞰整片疆域的樣子——各區域的地形怎麼分布、彼此怎麼相接,' +
            '10~16 個詞、逗號分隔,同樣不要人物與文字\n' +
            // 🚨「不要加標題」會被連行首那三個字一起省掉:實測模型把兩行英文關鍵詞光禿禿地寫出來、
            //   四行標籤全不見(連結尾的關鍵字/降生地也被這股潔癖感染),程式端整組解析失敗。
            //   所以這裡要正面講「行首那幾個字是必須寫的」,別只講不要什麼。
            '這兩行的行首必須原樣寫出「概念圖:」與「方位圖:」這幾個字,程式要靠它認行;除了行首這幾個字之外不要加標題、編號或說明,寫完直接接著寫世界檔案正文。\n' +
            '正文全部寫完後,再補上結尾兩行,同樣要原樣寫出行首的「關鍵字:」與「降生地:」:\n' +
            '結尾第一行 關鍵字:世界名、其他2~4個本世界專有名詞(頓號分隔,不要加任何其他文字)\n' +
            '結尾第二行 降生地:名稱|方位|一句話 / 名稱|方位|一句話 / …(給 3~4 個,斜線分隔;方位只能是 北/南/東/西/東北/東南/西北/西南/中央 其中一個;' +
            '這些是第二節寫過的區域裡,適合玩家第一次落地的地方,各自感覺要明顯不同;一句話寫「在這裡開場會看到什麼」,不超過20字)\n' +
            '語言:繁體中文。';
    }
    // 回覆 → { text, keys, spawns, artPrompt, mapPrompt }(四行程式資料剝掉、世界名排第一個關鍵字)
    function _readWorld(text, seed) {
        const r = _parseProgramLines(text);
        const keys = r.keys;
        if (!keys.length || keys[0] !== seed.name) keys.unshift(seed.name);
        return { text: r.text, keys: keys.slice(0, 5), spawns: r.spawns, artPrompt: r.artPrompt, mapPrompt: r.mapPrompt };
    }
    // 截斷保險:尾巴那兩行(關鍵字／降生地)都不在＝寫到一半被切斷
    // 🚨判斷一定要在「清乾淨之後」的文字上做,而且別綁節名——節名改過一次(冒險引擎→自己在轉的事),
    //    舊字串比對不到就會每次都誤判成截斷、白白多燒一次主模型。
    // 🚨這裡也不能只認標籤:模型省略標籤時會被誤判成截斷,白燒一次續寫。
    //   降生地那行帶 | 與 / 的長相最好認,拿它當第二道判準。
    function _worldCut(text) {
        const _tail = String(text || '').slice(-800);
        return !/關鍵字[:：]|降生地[:：]/.test(_tail) &&
            !_tail.split('\n').some(s => s.indexOf('|') >= 0 && s.indexOf('/') >= 0);
    }
    async function _expandWorldText(seed, note, plan) {
        const prompt = _worldPrompt(seed, note, plan);
        _earlyStart();   // 🐣 這一趟的早鳥開張:串流一吐出概念圖那行就開生,不等正文寫完
        let text = _cleanModelOutput(await _callAI(prompt, '世界門展開世界', 'worldgate_expand', true, true, true, _earlyScan));
        if (!text) return null;
        // 截斷保險:尾巴那節沒寫到就接著補完(整份重生太貴,也會換一套設定)
        if (_worldCut(text)) {
            console.warn('[Worldgate③] 世界檔案疑似被截斷,續寫補完');
            const more = await _callAI(
                '以下是一份寫到一半的跑團世界檔案。請直接接著往下寫完剩下的段落,不要重複已經寫過的內容,不要開場白或結語,不要重寫標題以外的舊段落。' +
                '完整節次如下(缺哪節補哪節):\n' + _WORLD_SECTIONS +
                '全部寫完後,最後補上兩行給程式讀的資料,兩行都必須有、缺一不可、順序如下:\n' +
                '第一行 關鍵字:世界名、其他2~4個本世界專有名詞(頓號分隔)\n' +
                '第二行 降生地:名稱|方位|一句話 / …(給 3~4 個,斜線分隔;方位只能是 北/南/東/西/東北/東南/西北/西南/中央 其中一個)\n' +
                _genreLine(seed) + '語言:繁體中文。\n\n【已寫好的部分】\n' + text,
                '世界門續寫檔案', 'worldgate_expand', true, true, true);
            if (more) text += '\n' + _cleanModelOutput(more);
        }
        return _readWorld(text, seed);
    }
    // ── 四行程式資料的解析(解析完一律從正文剝掉,留著會被主持AI當成劇情念出來) ──
    // 🚨不能只認行首標籤:模型會把「概念圖:」這種行首當成「標題」一起省掉,
    //   實測整份四行全禿——兩行光禿禿的英文關鍵詞、結尾兩行也沒了標籤,程式端整組解析失敗、一張圖都沒生。
    //   所以每一行都是兩道:先認標籤,認不到再靠位置與長相認。
    function _isArtLine(s) {   // 生圖關鍵詞行:沒有中文、逗號夠多、有一定長度
        const t = String(s || '').trim();
        if (t.length < 20 || /[一-鿿]/.test(t)) return false;
        return (t.match(/,/g) || []).length >= 4;
    }
    function _isKeysLine(s) {  // 關鍵字行:短、有中文、頓號分隔,而且不是降生地那種帶 | 的行
        const t = String(s || '').trim();
        if (!t || t.length > 60 || t.indexOf('|') >= 0) return false;
        if (!/[一-鿿]/.test(t)) return false;
        if (/[。!?！？:：#*]/.test(t)) return false;   // 句子或標題不算
        return t.indexOf('、') >= 0;
    }
    function _parseProgramLines(text) {
        const lines = String(text || '').split('\n');
        const tagged = (re) => {   // 有標籤:抽出值,那行剩下空白就整行刪掉
            for (let i = 0; i < lines.length; i++) {
                const m = lines[i].match(re);
                if (!m) continue;
                const v = m[1].trim();
                const rest = lines[i].replace(m[0], '').trim();
                if (rest) lines[i] = rest; else lines.splice(i, 1);
                return v;
            }
            return '';
        };
        const byShape = (test, from) => {   // 沒標籤:在規定的位置附近照長相認
            const idx = [];
            lines.forEach((s, i) => { if (test(s)) idx.push(i); });
            const hit = from === 'head' ? idx.filter(i => i < 6) : idx.filter(i => i >= lines.length - 8);
            if (!hit.length) return '';
            const i = from === 'head' ? hit[0] : hit[hit.length - 1];
            const v = lines[i].trim();
            lines.splice(i, 1);
            return v;
        };
        // 開頭兩行(生圖關鍵詞):第一條是概念圖、第二條是方位圖——沒標籤時就靠這個順序
        const artPrompt = (tagged(/概念圖[:：]\s*(.+)/) || byShape(_isArtLine, 'head')).slice(0, 400);
        const mapPrompt = (tagged(/方位圖[:：]\s*(.+)/) || byShape(_isArtLine, 'head')).slice(0, 400);
        // 結尾兩行:降生地先抓(帶 | 的長相最好認,免得被當成關鍵字撿走)
        const spawnLine = tagged(/降生地[:：]\s*(.+)/) ||
            byShape(s => s.indexOf('|') >= 0 && s.indexOf('/') >= 0, 'tail');
        const keysLine = tagged(/關鍵字[:：]\s*(.+)/) || byShape(_isKeysLine, 'tail');
        return {
            text: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
            keys: keysLine ? keysLine.split(/[、,，\/]+/).map(s => s.trim()).filter(Boolean).slice(0, 5) : [],
            spawns: spawnLine ? _parseSpawns(spawnLine) : [],
            artPrompt, mapPrompt,
        };
    }
    // 降生地選擇：純 CSS 的九宮格方位圖（不生任何圖、不打任何 API）
    //   舊世界沒有 spawns 欄位 → 整塊不顯示，行為跟以前一樣（落點交給主持AI）
    const _DIR_CELL = { 西北: 1, 北: 2, 東北: 3, 西: 4, 中央: 5, 東: 6, 西南: 7, 南: 8, 東南: 9 };
    // 方位撞格或根本沒方位時的補位順序（中央→四正→四隅）：AI 給兩個「北」不能讓第二個憑空消失
    const _CELL_ORDER = [5, 2, 6, 8, 4, 3, 9, 7, 1];
    function _spawnCells(list) {
        const cells = new Array(10).fill(null);
        const rest = [];
        for (const s of list) {
            const c = _DIR_CELL[s.dir];
            if (c && !cells[c]) cells[c] = s; else rest.push(s);
        }
        for (const s of rest) {
            const c = _CELL_ORDER.find(i => !cells[i]);
            if (c) cells[c] = s;
        }
        return cells;
    }
    // 退路：模型漏掉結尾那行（或世界是加這功能之前展開的）→ 從世界檔案第二節把區域撈出來當候選。
    //   零 API，只讀已經寫好的正文；括號註記裡帶方位就照方位排，沒有就補位。不寫回 spawns（那欄只放模型真的給過的）。
    function _spawnsFromText(text) {
        const m = String(text || '').match(/##\s*二[、,.．][^\n]*\n([\s\S]*?)(?=\n##\s|$)/);
        const body = m ? m[1] : '';
        if (!body) return [];
        const out = [];
        const re = /^\s*\*\*(.+?)\*\*\s*$/gm;   // 區域標題自成一行的粗體
        let x;
        while ((x = re.exec(body)) && out.length < 4) {
            const raw = x[1].trim();
            if (/^類型|^[一二三四五六七八九十]、/.test(raw)) continue;   // 欄位標籤不是區域名
            const pm = raw.match(/^(.+?)[（(](.+?)[)）]\s*$/);
            const name = (pm ? pm[1] : raw).trim();
            const tag = pm ? pm[2] : '';
            if (!name || name.length > 12) continue;
            const dir = _DIRS.find(d => d.length === 2 && tag.includes(d))
                     || _DIRS.find(d => d.length === 1 && tag.includes(d)) || '';
            const after = body.slice(x.index + x[0].length, x.index + x[0].length + 80);
            const tm = after.match(/類型[:：]\s*([^\n。．,，、]{1,8})/);
            out.push({ name: name.slice(0, 12), dir, note: (tm ? tm[1] : tag).slice(0, 12) });
        }
        return out;
    }
    function _spawnHtml(w, entryText) {
        let list = Array.isArray(w.spawns) ? w.spawns : [];
        if (!list.length) list = _spawnsFromText(entryText);
        if (!list.length) return '';
        const grid = _spawnCells(list);
        const cells = [];
        for (let i = 1; i <= 9; i++) {
            const s = grid[i];
            cells.push(s
                ? '<div class="wg-spawn' + (w.spawn === s.name ? ' on' : '') + '" data-n="' + _esc(s.name) + '" title="' + _esc(s.note || '') + '">' +
                    '<span class="wg-spawn-n">' + _esc(s.name) + '</span>' +
                    (s.note ? '<span class="wg-spawn-s">' + _esc(s.note) + '</span>' : '') +
                  '</div>'
                : '<div class="wg-spawn-empty"></div>');
        }
        return '<div class="wg-section-head"><span class="wg-section-title"><i class="fa-solid fa-location-dot"></i> 降生地</span>' +
                 '<span class="wg-section-note" data-spawn-tip>' + (w.spawn ? '降生地：' + _esc(w.spawn) : '沒選＝落在哪由主持AI安排') + '</span></div>' +
               // 方位圖墊在格子底下(圖是動態網址,只能由 JS 設成 CSS 變數);沒生出圖就是原本的樣子
               '<div class="wg-spawn-grid' + (w.mapArt ? ' has-map' : '') + '" data-spawn-grid>' + cells.join('') + '</div>';
    }
    // 「名稱|方位|一句話 / 名稱|方位|一句話」→ [{name,dir,note}]
    // 方位認不得就給 '中央'（版面照樣排得出來，不會因為 AI 亂寫就整個功能壞掉）
    const _DIRS = ['北', '東北', '東', '東南', '南', '西南', '西', '西北', '中央'];
    function _parseSpawns(line) {
        return String(line || '').split(/\s*\/\s*/).map(seg => {
            const p = seg.split(/\s*[|｜]\s*/).map(s => s.trim());
            const name = (p[0] || '').replace(/^[\s\-—•]+/, '').replace(/^\d+\s*[.、)]\s*/, '').trim();
            if (!name) return null;
            const dir = _DIRS.indexOf(p[1]) >= 0 ? p[1] : '中央';
            return { name: name.slice(0, 12), dir, note: String(p[2] || '').slice(0, 24) };
        }).filter(Boolean).slice(0, 4);
    }
    // 召集偏好：玩家這一趟想要什麼樣的旅人（自由描述）＋年齡範圍。
    //   🚨年齡一定要用「數字欄位」管:以前年齡只藏在 sprite 的英文關鍵詞裡,程式看不見也擋不住,
    //     加上下面那條「年齡層要明顯拉開」的配額,就會骰出 70/80 歲的隊友(實測常中)。
    function _prefLines(pref) {
        const p = pref || {};
        const wish = String(p.note || '').trim();
        const lo = Number(p.ageMin) || 0, hi = Number(p.ageMax) || 0;
        let s = '';
        if (wish) s += '【這一趟想找的人】' + wish + '——在不違反下面配額的前提下盡量照這個方向找。\n';
        if (lo || hi) {
            // 只填一邊就只講那一邊：寫成「1~50 歲」它會把 1 當成可以用的下限，為了「拉開差距」塞小孩進來
            s += '【年齡硬性範圍】四位旅人的 age ' +
                 ((lo && hi) ? ('都必須落在 ' + lo + '~' + hi + ' 歲之間(含兩端)') : hi ? ('都不可以超過 ' + hi + ' 歲') : ('都不可以低於 ' + lo + ' 歲')) + '。' +
                 '這條優先於「年齡層拉開」那項配額:範圍內還是要有差距,但不准有人超出這個範圍。\n';
        }
        return s;
    }
    // 年齡範圍記一次、每個世界每一批都照用（11-19 定：預設上限 50）：
    //   沒設過＝最高 50；兩格都清空＝不限（存 0/0，跟「沒設過」分得開）。
    //   以前只存在各世界的 travPref 裡，而且只有「再召集一批」會帶：開新世界自動來的第一批完全沒管年齡，每個世界還要重填一次。
    const K_TRAV_AGE = 'trav_age';   // { ageMin, ageMax }，0＝那一邊不限（跨聊天室，跟 K_WORLDS 同層）
    const TRAV_AGE_DEF = { ageMin: 0, ageMax: 50 };
    function _ageNum(v) { const n = parseInt(v, 10); return (isFinite(n) && n > 0 && n < 130) ? n : 0; }
    async function _travAge() {
        const v = await _get(K_TRAV_AGE, null);
        if (!v || typeof v !== 'object') return { ageMin: TRAV_AGE_DEF.ageMin, ageMax: TRAV_AGE_DEF.ageMax, unset: true };
        return { ageMin: _ageNum(v.ageMin), ageMax: _ageNum(v.ageMax) };
    }
    // 白板企劃點名的同行旅人：幾歲是企劃寫的，年齡把關不擋他們
    function _planTravNames(plan) {
        return new Set(((plan && Array.isArray(plan.travelers)) ? plan.travelers : []).map(t => String((t && t.name) || '').trim()).filter(Boolean));
    }
    // 年齡把關：規則寫了它還是可能超線 → 程式再擋一次（第一批、再召集都走這裡）。
    //   🚨但不能擋到一個都不剩(那趟 API 就白燒了)：整批都超線時全部收下，dropped 回 -1 讓呼叫端講一聲。
    //   age=0(它沒填)不擋。
    function _ageGate(list, pref, keep) {
        list = Array.isArray(list) ? list : [];
        const lo = _ageNum(pref && pref.ageMin), hi = _ageNum(pref && pref.ageMax);
        if (!lo && !hi) return { list, dropped: 0 };
        const a = lo || 1, b = hi || 120;
        const fit = list.filter(t => {
            const n = _ageNum(t && t.age);
            return !n || (n >= a && n <= b) || !!(keep && keep.has(String((t && t.name) || '').trim()));
        });
        if (!fit.length) return { list, dropped: list.length ? -1 : 0 };
        return { list: fit, dropped: list.length - fit.length };
    }
    // 🧑‍💼 白板企劃寫了同行旅人：照它召集（名字、本行、為人、動機照寫），跟岔路或結局的牽連寫進 hook，入隊後進條目給主持AI。
    //   企劃寫不滿四位的其餘自己補（hook 留空）。只給這個世界的第一批：再召集一批還照企劃，只會召回同一批人
    function _planTravLine(plan, hasWish) {
        const list = (plan && Array.isArray(plan.travelers)) ? plan.travelers.filter(t => t && t.name && t.content) : [];
        if (!list.length) return '';
        const nodes = (plan.nodes || []).map(n => n.name + (n.when ? '(什麼情況下會碰到:' + n.when + ')' : '')).join('、');
        const endings = (plan.endings || []).map(e => e.name).join('、');
        return '【白板企劃·同行旅人】這個世界是 SN 32 樓的企劃室事先規劃好的,企劃書替同行旅人寫了下面幾位。照這份召集:' +
            '名字、在奧瑞亞做什麼、為人、為什麼報名照企劃寫,可以補細節,不要改掉;企劃寫不滿四位的,其餘幾位你自己補。' +
            '企劃跟下面的配額衝突時以企劃為準,自己補的那幾位要讓整隊仍然滿足配額。' +
            (hasWish ? '玩家在【這一趟想找的人】寫的跟企劃衝突時,以玩家寫的為準。' : '') + '\n' +
            list.map(t => '- ' + t.name + ':' + t.content).join('\n') + '\n' +
            (nodes ? '企劃的岔路:' + nodes + '\n' : '') + (endings ? '企劃的結局:' + endings + '\n' : '') +
            'hook 寫這位旅人跟哪個岔路或結局有關、怎麼有關(照企劃寫的;你自己補的那幾位寫空字串),他的 reason、goal、breakup 要跟 hook 接得上。' +
            '岔路與結局只是可能會發生的事,不要寫成他一定會做的事。\n';
    }
    // 說明書／讀回覆拆開(同 _worldPrompt):SN 白板收尾那班也照這份召集
    // 🧑‍💼 SN 收尾寫的旅人提示（什麼類型的人適合這個世界）：旅人每次都是隨機召集的，所以企劃室只給方向、每一批都照它找（10-29）
    function _travHintLine(hint, hasWish) {
        hint = String(hint || '').trim();
        if (!hint) return '';
        return '【企劃室的旅人提示】' + hint + '——這是規劃這個世界的人寫的方向:照這個方向找,每一批找來的人都要不一樣,下面的配額照樣要滿足' +
            (hasWish ? ';跟【這一趟想找的人】衝突時以那邊為準' : '') + '。\n';
    }
    function _travPrompt(seed, worldText, note, pref, plan, hint) {
        const wish = !!String((pref && pref.note) || '').trim();
        const planT = _planTravLine(plan, wish);
        return '你是一位資深的跑團角色設計師。以下是玩家即將前往的世界檔案,請生成 4 位正在純白大廳等待組隊、準備前往這個世界的同行旅人。\n' +
            _toneLine(seed) +   // 喜劇向的世界配四段悲愴身世會很出戲
            _noteLine(note) +
            planT +
            _travHintLine(hint, wish) +
            _prefLines(pref) +
            '他們是視差玩家(來自奧瑞亞的普通人),不是這個世界的原住民;世界檔案第九節的核心人物不算在內,不可重複。性格差異明顯。\n' +
            // 🚨這四個人是各自報名、在大廳湊在一起的陌生人,不是一支照著世界主題配好的專業小隊。
            //   沒有下面這組配額的話,模型會讓四個人的職業全部咬合這個世界的題材(藝術世界配四個藝術從業者),
            //   而且一律往需要學歷的專業人士靠——出來的不是組隊,是跟團出行。
            '四人的社會位置、年齡層、來歷要明顯拉開,不是一支功能互補的專業小隊。以下配額必須全部滿足:\n' +
            '- 職業跟這個世界的題材直接相關的,最多一人。其餘三人的本行與這個世界無關,是被別的東西吸引來的。\n' +
            '- 至少兩人的職業不需要專業訓練或學歷。\n' +
            '- 至少一人來這裡沒有正當理由,動機講出來顯得沒什麼份量,他就只是想來。\n' +
            '只回傳純 JSON:\n' +
            '{"travelers":[{"name":"{旅人名}","age":{數字年齡},"job":"{職業,不超過6字,普通人在做的工作}","persona":"{一句話性格}","origin":"{一句話來歷}",' +
            '"skill":"{一句話擅長,可以是專業本事,也可以只是生活裡練出來的小能力}","look":"{一句話外貌印象}","record":"{一句話視差資歷}",' +
            '"reason":"{一句話前往此世界的動機,份量可輕可重}",' +
            '"fit":"{他跟這個世界的關係,一句:可以正好對上,也可以完全不搭、甚至是會出事的錯位}","weakness":"{明確的弱點,一句,要能在跑團裡出事}","goal":"{他自己的個人目標,一句}",' +
            (planT ? '"hook":"{他跟企劃哪個岔路或結局有關、怎麼有關,一句;你自己補的人寫空字串}",' : '') +
            '"clash":"{最可能跟哪一類隊友或哪種做法起衝突,一句}","breakup":"{在什麼條件下他會離隊或翻臉,一句}",' +
            '"greet":"{在大廳被搭話時的開場白1~2句,符合性格}",' +
            // 🎨 這欄是給生圖用的，不給玩家看：大廳小人要照這串畫，所以只寫外觀、不寫劇情
            '"sprite":"{這個人的外觀,英文逗號分隔的關鍵詞,只寫看得見的東西:性別/年齡/體型/髮色髮型/瞳色/服裝與配件/隨身物,大約10~16個詞;不要背景、不要姿勢、不要畫風或畫質詞}",' +
            '"quiz":[{"q":"{他用來考驗對方合不合拍的問題或話題}","options":[{"t":"{回應選項}","good":{true或false},"r":"{他對此回應的反應一句}"}]}],' +
            '"accept":"{三題都滿意時的入隊台詞1~2句}","refuse":"{不滿意時的婉拒台詞一句}"}]}\n' +
            // 🚨sprite 的年齡不寫清楚就會吐 age 32 這種數字:生圖模型看不懂數字,只會把它當雜訊,
            //   年紀完全畫不出來(實機回報)。這裡只描述「要什麼性質」,不列年齡層清單——列了四個檔位
            //   模型會拿它當題庫輪流填,四個旅人的年齡就被那份清單決定了。
            '【sprite 的年齡】sprite 裡的年齡要寫成生圖模型看得懂的英文年齡說法(跟上面 age 那個數字對得上),不准出現數字、也不准出現 age 這個字。四十歲以上還要再補一個看得見的老化特徵,不然畫出來一律是年輕臉。\n' +
            '每位旅人 quiz 固定 3 題、每題 options 固定 3 個且恰好 1 個 good=true;good 選項不是討好或客套話,而是最對上這個人性格與在意之處的回應,要靠理解他才選得中,錯誤選項也要看起來合理。\n' +
            // 🚨只餵前段:旅人要的是世界長怎樣、社會怎麼運作,用不到正史/核心人物/事件鉤子。
            //   整份塞回去會讓這支的輸入暴增(實測破萬字),輸出額度被擠掉 → JSON 被截斷 → 召集失敗。
            '【世界檔案(節錄)】\n' + _briefWorld(worldText) + '\n' +
            // 規則那條寫著「核心人物不可重複」,但節錄砍在第六節之前,第九節整個沒給它——
            //   看不到名單當然會撞。不必把那節餵回去(輸入暴增會擠掉輸出額度),列出名字就夠了。
            _coreNamesLine(worldText) +
            '語言:繁體中文。';
    }
    function _readTrav(r) {
        const arr = Array.isArray(r) ? r : (r && Array.isArray(r.travelers) ? r.travelers : []);
        return arr.filter(t => t && t.name);
    }
    async function _expandTravelers(seed, worldText, note, pref, plan, hint) {
        const prompt = _travPrompt(seed, worldText, note, pref, plan, hint);
        // 旅人走副模型:四張身分卡＋考題包是照規格填欄位,不是重活,主模型寫這個又慢又貴。
        // 世界檔案那支仍留給主模型——那份是整個世界的地基,後面所有東西都長在它上面。
        const r = await _callAI(prompt, '世界門召集旅人', 'worldgate_travelers', false, false, true);   // 這支也跑兩百多秒,同樣要串流
        return _readTrav(r);
    }
    // 只抓第九節的人物「名字」給旅人那支避開：整節餵回去會讓輸入暴增（那正是當初砍掉它的原因），
    //   但完全不給,規則寫再多次「不可重複」它也不知道要避開誰。
    function _coreNamesLine(t) {
        const s = _cleanModelOutput(t);
        // 開頭要收 ^:續寫補回來的片段可能就是從某一節的標題開始,前面沒有換行
        const sec = s.match(/(?:^|\n)#+\s*九[、.][\s\S]*?(?=\n#+\s*十[、.]|$)/);
        if (!sec) return '';
        const names = [];
        const push = n => {
            n = String(n || '').replace(/^[\s\-—•]+/, '').trim();
            if (n && n.length <= 16 && names.indexOf(n) < 0) names.push(n);
        };
        let hit;
        // 「**一、瑇瑁公主**」這種粗體序號標題是最常見的寫法
        const re = /\*\*\s*[一二三四五六七八九十]+\s*[、.]\s*([^*\n]{1,16}?)\s*\*\*/g;
        while ((hit = re.exec(sec[0])) && names.length < 6) push(hit[1]);
        if (!names.length) {
            // 沒編號就退一步抓粗體短句；帶冒號的是欄位標籤(**外在形象：**)不是名字
            const re2 = /\*\*\s*([^*\n]{1,16}?)\s*\*\*/g;
            while ((hit = re2.exec(sec[0])) && names.length < 6) { if (!/[：:]/.test(hit[1])) push(hit[1]); }
        }
        return names.length ? '【這個世界的核心人物,旅人不可與他們同名或名字近似】' + names.join('、') + '\n' : '';
    }
    // 旅人只需要前半段(世界總覽/地圖/降生點/社會結構/社會常識)；再長就砍到 1800 字為止
    function _briefWorld(t) {
        let s = _cleanModelOutput(t);
        const cut = s.search(/\n#+\s*六[、.]|\n#+\s*七[、.]|\n#+\s*八[、.]/);
        if (cut > 400) s = s.slice(0, cut);
        return s.length > 1800 ? s.slice(0, 1800) : s;
    }
    function _normTravelers(arr) {
        return (Array.isArray(arr) ? arr : []).slice(0, 4).map(t => ({
            name: String(t.name || '無名旅人'),
            age: (function () { const n = parseInt(t.age, 10); return (isFinite(n) && n > 0 && n < 130) ? n : 0; })(),   // 0=舊世界或它沒填
            job: String(t.job || '旅人'),
            persona: String(t.persona || ''), origin: String(t.origin || ''), skill: String(t.skill || ''),
            look: String(t.look || ''), record: String(t.record || ''), reason: String(t.reason || ''),
            fit: String(t.fit || ''), weakness: String(t.weakness || ''), goal: String(t.goal || ''),
            clash: String(t.clash || ''), breakup: String(t.breakup || ''),
            hook: String(t.hook || ''),   // 🧑‍💼 白板企劃寫的旅人：跟哪個岔路或結局有關（給主持AI，身分卡不顯示）
            greet: String(t.greet || ''), sprite: String(t.sprite || ''),
            quiz: (Array.isArray(t.quiz) ? t.quiz : []).slice(0, 3).map(q => ({
                q: String((q && q.q) || ''),
                options: (Array.isArray(q && q.options) ? q.options : []).slice(0, 3)
                    .map(o => ({ t: String((o && o.t) || ''), good: !!(o && o.good), r: String((o && o.r) || '') }))
                    .filter(o => o.t),
            })).filter(q => q.q && q.options.length >= 2),
            accept: String(t.accept || ''), refuse: String(t.refuse || ''),
            recruited: false,
        }));
    }

    // ══ 🎴 這個世界的活動面板外觀(VN 劇情末尾那一頁) ══════════════════
    // 跟旅人那支並行:兩支都只吃世界檔案節錄、彼此不相干。
    // 🚨不跟旅人合成一支:旅人是 4 人 × 三題三選項的高結構 JSON,面板是一大坨連續 CSS,
    //   誰排在後面誰被寫壞——結構化輸出擺在長輸出的尾巴是品質最差的位置(旅人當初從世界檔案拆出來就是這條)。
    //   而且風格庫那七八百字的美術指令只有面板用得到,合併等於讓旅人也讀一遍。
    // 🚨輸出不用 JSON:CSS 的引號、大括號與換行包進 JSON 字串太容易讓整份 parse 失敗
    //   (世界檔案當初改收純文字就是這個理由)。改用標籤把要的兩段圈起來,外面包什麼都不必管。
    const _PANEL_RULES =
        '你要做的是一款遊戲的「活動主畫面」:玩家打完一段劇情後看到的那一頁。' +
        '畫面中央會站著這趟同行的人物(那張圖由程式墊在你下面,你看不到、也不必畫),你要做的是疊在它上面的那層介面。\n' +
        '【輸出格式】只輸出下面兩個區塊,兩個都要有、缺一不可,區塊外不要任何說明、開場白或程式碼圍欄:\n' +
        '<panel-html>介面的 HTML</panel-html>\n<panel-css>它的 CSS</panel-css>\n' +
        '【工程規則·不可違反,與底下的美術方向衝突時一律以這裡為準】\n' +
        // 🚨前綴是為了不跟酒館/VN 既有樣式互相蓋。程式端出口還會再前綴一次做保險,但模型自己帶前綴,
        //   萬一有哪條漏掉也不會撞到菜市場名(.card/.btn 那些兩邊都有的)。
        '- 每一個 class 名稱都要以 wgp- 開頭,例如 wgp-rail、wgp-badge。\n' +
        '- 你的面板容器已經是一塊寬高各 100% 的絕對定位區域。元素用 position:absolute 貼到四邊,不要用 position:fixed。\n' +
        // 中央淨空是這個畫面的骨架:人物站中間,UI 沿邊——同 P5 那類啟程畫面的作法
        // 🚨只留這一條位置限制。以前還規定了系統鍵在右上、功能鍵在左側或下方,
        //   結果每個世界都長成「標題左上＋清單左側＋系統右上」,風格庫那十種版型骨架整個被壓死。
        '- 底圖的人物站在畫面中央偏下,那一塊不可以壓任何元素、色塊或半透明遮罩。' +
        '除此之外整個畫面都可以用:上緣、下緣、左右兩側、四個角落,要橫排要直排、要貼邊要浮在角上,都由你決定。\n' +
        '- 版面骨架照下面美術方向給的那個來,不要每個世界都排成同一種樣子。\n' +
        // 🚨系統鍵原本是固定的金色古典框,擺進任何一個世界的畫面裡都是異物 → 交給模型一起設計外觀。
        //   但文字是鎖死的:換成世界觀說法(離艦/調律/終端)玩家會找不到自己的手機。程式端渲染時會強制寫回。
        '- 畫面右上角是系統按鈕區,那三顆也由你設計外觀,做在右上角(桌機橫排、手機可以沿右緣直排)。\n' +
        '- 不要寫 background-image,也不要給整面鋪底色:底圖在你下面,蓋掉就看不到人物了。\n' +
        '- 不准用 !important。不准連任何外部網址(圖片、字型、CDN 一律不行),要圖案就用 CSS 畫或內嵌 SVG。\n' +
        // 🚨實測最常壞的一項:只給了背景色沒給文字色,文字色就從遊戲那邊繼承一個淺色下來,白底白字整行看不見。
        //   選中態、強調態那幾個最容易中,因為模型只想著「把底翻成亮的」。
        '- 只要給某個元素指定了背景色,就必須同時指定它的文字色,不可以靠繼承。' +
        '包括選中、強調、hover 這些狀態:底色翻亮的時候文字要一起翻深,反過來也一樣。\n' +
        // 🚨底圖是每個世界各自生的,亮暗完全不可預測。半透明卡片等於拿文字去跟一張沒看過的圖對賭。
        '- 有文字的區塊,底色要用實色(不透明度不得低於 0.85)。你下面那張圖每個世界都不一樣、亮暗無法預測,' +
        '半透明卡片會讓圖透上來跟文字對沖。想要通透感就用實色配細邊框或陰影,不要用半透明填色。\n' +
        // 🚨實測它會自己編出章節編號、任務清單、獎勵與貨幣數值。程式沒有那些資料,寫上去就是假的,玩家會當真。
        '- 不可以編造任何遊戲資料。禁止出現:章節編號與章節名、任務或目標清單、獎勵、貨幣、點數、經驗、等級、' +
        '進度條、完成度、日期、時間、統計數字。這些東西程式一項都沒有,你寫出來的都是假的。\n' +
        '  這個畫面只放兩種文字:世界名與那句話、以及底下指定的那幾個入口。其餘一律是裝飾圖形。\n' +
        '  風格上的小標記(代號、序號、細線條、圖示)可以留,但不可以做成看起來像玩家持有的數值、進度或獎勵。\n' +
        '- 不要 script、不要 onclick。點擊、滑鼠移上去這些互動的反應只能靠 CSS 的 :hover 與 transition' +
        '(會自己動的裝飾見下面【會動的東西】)。\n' +
        // 🚨這條是實測炸出來的:原本寫「用 @media 調整」，但 @media/vw/vh 量的是整個瀏覽器視窗，
        //   而這塊面板的寬度跟著酒館聊天欄走。視窗很寬、面板很窄時那些規則一條都不會生效，
        //   模型照桌機版型排的東西就整個飛出可視範圍。面板已設 container-type，改用容器查詢才量得準。
        '- 這塊面板沒有固定大小,它的寬度跟著外面的欄位變,可能很寬也可能只有一條。因此:\n' +
        '　尺寸、位置與間距一律用百分比,字級用 clamp() 夾住上下限,不要寫死 px 寬度或 px 位移。\n' +
        '　🚨禁止使用 @media、vw、vh。那三個量的是整個瀏覽器視窗而不是這塊面板,面板變窄時它們不會生效,' +
        '你排的東西會直接飛出可視範圍。要依面板大小調整請用 @container(容器名 vnep)與 cqw、cqh。\n' +
        '　面板很窄時要能收成單欄:元素不可以擠成一團,也不可以有任何東西超出邊界。\n' +
        // 11-15 加繼續、線索：以前面板沒有這兩顆，程式只好照面板的另一顆抄（vn_end_panel.js _addExtras），新生的面板自己畫
        '【必須有的入口·十二個一個都不能少】每一顆都要帶上指定的 data-act;程式靠這個字串綁行為,寫錯或漏掉就點不動。\n' +
        '這一區(畫面左側或下方,你決定)九顆,文案依這個世界的說法重寫:\n' +
        '　data-act="go"(繼續:選下一步、接著玩,這一區最主要的一顆)\n' +
        '　data-act="data"(這一章的資料與狀態)\n' +
        '　data-act="threads"(線索:還沒有下文的事)\n' +
        '　data-act="ctx"(上下文用量)\n' +
        '　data-act="journal"(日誌)\n' +
        '　data-act="calendar"(日曆)\n' +
        '　data-act="map"(地圖)\n' +
        '　data-act="achv"(這個世界的成就)\n' +
        '　data-act="regen"(這一章重新生成,不滿意時重來)\n' +
        '右上角系統區三顆,造型隨你,但文字鎖死:\n' +
        '　data-act="phone" 文字必須是「手機」\n' +
        '　data-act="settings" 文字必須是「設定」\n' +
        '　data-act="home" 文字必須是「退出」\n' +
        // 包成 span 是為了讓程式只換文字、不動模型設計的外框與圖示
        '　🚨這三顆是遊戲本身的系統功能,不是這個世界的東西。文字不可以改寫成世界觀的說法,' +
        '換了名字玩家會找不到自己的手機。請把那三個字各自包在 <span data-label></span> 裡。\n' +
        'data-act 的值一律照抄,不要翻譯也不要加字。少一顆玩家就少一個功能,請自己數過再輸出。\n' +
        '另外做一個標題區放世界名與一句話,那一區不要做成可以點的東西。\n' +
        // 🚨風格庫給的是整體美術方向,不是「按鈕本身怎麼設計」。少了這一段,每個世界的按鈕
        //   都會退化成同一種「圖示＋文字＋細框」的清單列。這四個角度是設計思維不是外觀清單:
        //   挑一個當這個世界的按鈕語言,不要四種混在一起。
        // 🚨不給選項也不給範本。列出幾種角度讓它挑,每個世界都從同一組裡選,最後照樣收斂成同幾種樣子
        //   ——跟直接給模板沒兩樣。這份 prompt 其他地方都是同一條原則:只講性質,答案交給世界自己長。
        // 🚨按鈕塌掉的真兇(實測):面板有「一句話隱喻」這條所以長得出風格,按鈕沒有這條,
        //   五顆功能相同的入口就被複製貼上成同一條白色圓角橫條。修法=把隱喻要求壓到按鈕上,
        //   並把那個預設答案明文列為不合格——抽象地講「從世界長出來」它聽不懂,要逼它先押注一個道具。
        '【按鈕長什麼樣】動手前先用一句話回答:這一區這九顆「合起來」是這個世界裡的什麼東西?' +
        '每一顆是一張、一枚、一節、一格、還是一個什麼?(答案應該從上面的美術方向和這個世界的材料長出來;' +
        '想不出來就回去重讀美術方向,從它的識別特徵裡拿一樣來當按鈕的本體。)\n' +
        '　按鈕的輪廓、材質、排列全部從這個隱喻長出來:它是什麼道具,就有什麼形狀——' +
        '該有撕線就有撕線、該出頭就出頭、該是圓的就不要做成長條。hover 是這個道具被按下時的物理反應' +
        '(滑開、蓋下去、點亮、抽出來——由道具決定,不是由「按鈕該有的樣子」決定)。\n' +
        '　同一個世界裡的十二顆要看得出是同一套語言;主鍵可以比次鍵更大、更完整,九顆不必等寬等高等距,' +
        '可以錯落、可以斜貼、可以一大四小。\n' +
        '　🚨「等寬等高的圓角橫條直排、左邊小圖示、右邊文字」是通用後台介面的預設答案,交這個=不合格:' +
        '把文字遮住之後,你的按鈕如果跟任何一個管理系統的選單沒有分別,就是沒做到,重想隱喻。\n' +
        '　🚨不可以外連字型:要手寫感或特殊字重就用字距、傾斜、粗細、疊字做出來。\n' +
        '　🚨互動效果是加分不是必要:平常(沒有滑鼠移上去時)就要看得出哪些可以點、哪一顆是主要的。\n' +
        // 🚨器材櫃是「亮出工具」不是「給模板」:不點名這些技法,模型只會堆 rect/circle 方框;
        //   點名了它才敢用。措辭必須是「可用可不用、挑合世界的」,寫成規定就會每張面板全套上陣。
        '【圖形器材櫃·可用可不用】要裝飾圖形別只堆方框與圓角,內嵌 SVG 有這些器材,挑合這個世界材料的用:\n' +
        '　feTurbulence+feDisplacementMap 濾鏡=把直線擠成手繪歪線/舊紙毛邊(濾鏡 defs 放在你自己的 SVG 裡);\n' +
        '　clip-path 多點多邊形=撕紙邊、裁切角、異形框;多層 stroke 疊描(粗色線上疊細亮線)=鑲邊與縫線;\n' +
        '　stroke-dasharray=刻度、虛線縫、工程標線;同一個小圖形用 transform 重複散佈=紋樣與底紋;\n' +
        '　少色階的漸層=材質(金屬、紙、玻璃挑一種,呼應美術方向的材質語言)。\n' +
        // 🚨進場歸程式(vn_end_panel.js 的 _enter:最外層每一塊＋每顆 data-act 依序滑進來),模型再寫一份進場就會疊兩次;
        //   按鈕掛 animation 會蓋掉它自己的 hover 反應。模型能動的只剩「停著時的裝飾」——禁進場的同時把這條路給它。
        //   @keyframes 的名字不經過前綴,是整頁共用的,撞到酒館或 VN 的同名動畫會改到別處 → 也要 wgp- 開頭。
        //   不給「動什麼」的例子:給了每個世界都會動同一樣東西(同按鈕那條的道理)。連動詞也不列——
        //   失憶檢查(10-26)讀到「移動、轉動或縮放」就當成菜單,說會直接挑飄、轉、呼吸。
        '【會動的東西】\n' +
        '- 畫面打開的那一秒多,程式會把 <panel-html> 裡最外層的每一個元素(沒有被別的元素包住的那幾個;' +
        '如果你用一個滿版的框把全部包起來,就算框裡面那一層),以及每一顆帶 data-act 的入口,依序滑進畫面;滑完就交還給你的樣式。' +
        '所以你不要寫進場動畫(一開始看不見、之後才淡入或飛進來的那種)。入口按鈕與標題區整塊不要掛 animation:' +
        '按鈕要留給 hover 的反應,標題要讓人讀得清楚。\n' +
        '- 畫面停著、等玩家選下一步的時候,可以讓一到兩樣裝飾(不是按鈕、也不是標題的那些)一直慢慢動,讓畫面有生氣:' +
        '用 CSS 的 @keyframes 加 animation,無限循環。先想這個世界的材料在現實裡自己會怎麼動,再決定動哪一樣、怎麼動;' +
        '這個世界沒有東西會自己動,就不要硬加。\n' +
        '- 待機的動作要慢、要小:一個循環不短於三秒;不管怎麼動,變化都只佔那樣東西自身的一小部分;' +
        '可以有明暗變化,但任何時候都要看得見,也不可以快速閃爍(一秒內忽明忽暗好幾次);不可以動進中央人物站的那一塊。\n' +
        '- @keyframes 的名字也要以 wgp- 開頭(這個名字整個畫面共用,撞名會改到別處的動畫)。' +
        '動畫一律寫在 CSS 裡,不要用 SVG 的 <animate>、<set>。\n' +
        '【文字】介面上的中文一律繁體。不要在介面上寫解釋性的說明文字。\n';
    // 開標籤取最後一個:思考鏈會先把標籤名唸過一遍,取第一個等於把草稿也收進來。
    // 缺結束標籤照樣收到結尾——那正是被截斷的情況,硬要成對就等於整份丟掉。
    function _pickTagged(text, tag) {
        const s = String(text || '');
        const open = new RegExp('<' + tag + '[^>]*>', 'gi');
        let m, at = -1, len = 0;
        while ((m = open.exec(s))) { at = m.index; len = m[0].length; }
        if (at < 0) return '';
        const rest = s.slice(at + len);
        const end = rest.search(new RegExp('</' + tag + '\\s*>', 'i'));
        return (end >= 0 ? rest.slice(0, end) : rest).trim();
    }
    // 🚨規則寫了不等於模型照做。這幾樣漏進來都是全域災難:!important 會蓋到酒館、外連在別人那邊載不到、
    //   script 會直接在面板裡跑。所以規則歸規則,出口再剝一次。
    function _cleanPanelHtml(s) {
        const h = String(s || '')
            .replace(/<(script|style|iframe|object|embed)[\s\S]*?<\/\1>/gi, '')
            .replace(/<\/?(?:script|style|iframe|object|embed|link|meta)[^>]*>/gi, '')
            .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
            .replace(/\s(?:src|href|xlink:href)\s*=\s*"(?:https?:)?\/\/[^"]*"/gi, '')
            .replace(/\s(?:src|href|xlink:href)\s*=\s*'(?:https?:)?\/\/[^']*'/gi, '')
            .trim();
        // 上面的正則擋不住 <img/onerror=…>（屬性前面是斜線不是空白）、javascript: 連結這類 → 最後過一次 AUI.safeHtml
        //   （tmp/wg_panel_parse_test 把這支切出來在 node 裡跑，那裡沒有 win／window → 先判斷有沒有）
        const A = (typeof win !== 'undefined' && win && win.AUI) || (typeof window !== 'undefined' && window.AUI) || null;
        return (A && A.safeHtml) ? A.safeHtml(h) : h;
    }
    // 🎨 顏色對比：規則裡寫了背景色，文字色就必須跟它分得開。
    //   prompt 裡早就有這條（還註明是實測最常壞的一項），但結束畫面是一次性生成、
    //   沒有對話可以叫它改——黑底黑字、白底白字就這樣直接上了畫面（實測很常這樣）。
    //   所以出口自己算一次：拆得出顏色的就補、就換；拆不出來（var()、圖片、漸層以外的值）一律不碰。
    function _cssColor(v) {
        const t = String(v || '').trim();
        let m = /^#([0-9a-f]{3})$/i.exec(t);
        if (m) return [parseInt(m[1][0] + m[1][0], 16), parseInt(m[1][1] + m[1][1], 16), parseInt(m[1][2] + m[1][2], 16), 1];
        m = /^#([0-9a-f]{6})$/i.exec(t);
        if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16), 1];
        m = /^rgba?\(([^)]+)\)$/i.exec(t);
        if (m) {
            const p = m[1].split(',').map(x => parseFloat(x));
            if (p.length >= 3 && p.slice(0, 3).every(n => isFinite(n))) return [p[0], p[1], p[2], (p.length > 3 && isFinite(p[3])) ? p[3] : 1];
        }
        const NAMED = { black: '#000000', white: '#ffffff', red: '#ff0000', gray: '#808080', grey: '#808080' };
        if (NAMED[t.toLowerCase()]) return _cssColor(NAMED[t.toLowerCase()]);
        return null;
    }
    // 相對亮度（WCAG）：拿來決定該配深字還是淺字，也拿來量兩色分不分得開
    function _lum(c) {
        const f = (x) => { x = x / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
        return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    }
    function _contrast(a, b) {
        const l1 = _lum(a), l2 = _lum(b);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    // 從 background 那串值裡撈出「文字實際壓在上面」的那個顏色：純色直接用，漸層取第一個色標
    function _bgColorOf(val) {
        const t = String(val || '');
        if (/var\(|url\(/i.test(t)) return null;             // 變數與圖片：算不出來就不要亂改
        const grad = /gradient\(([^)]*(?:\([^)]*\))?[^)]*)\)/i.exec(t);
        const src = grad ? grad[1] : t;
        const m = src.match(/#[0-9a-f]{3,6}\b|rgba?\([^)]+\)|\b(?:black|white|gray|grey)\b/i);
        return m ? _cssColor(m[0]) : null;
    }
    function _fixPanelContrast(css) {
        let fixed = 0;
        const out = String(css || '').replace(/([^{}]+)\{([^}]*)\}/g, (whole, sel, body) => {
            const bgm = /(?:^|;)\s*background(?:-color)?\s*:([^;}]+)/i.exec(body);
            if (!bgm) return whole;                            // 沒給背景＝文字疊在別人的底上，不歸這條管
            const bg = _bgColorOf(bgm[1]);
            if (!bg || bg[3] < 0.5) return whole;              // 拆不出來、或幾乎透明：不動
            const want = _lum(bg) > 0.45 ? [17, 17, 17] : [245, 245, 245];
            const wantStr = _lum(bg) > 0.45 ? '#111' : '#f5f5f5';
            const cm = /(?:^|;)\s*color\s*:([^;}]+)/i.exec(body);
            if (!cm) { fixed++; return sel + '{' + body.replace(/;\s*$/, '') + ';color:' + wantStr + ';}'; }
            const fg = _cssColor(cm[1].trim());
            if (!fg) return whole;                             // 用了 var() 之類：不碰
            if (_contrast(bg, fg) >= 3) return whole;          // 分得開就別動它的設計
            fixed++;
            return sel + '{' + body.replace(/((?:^|;)\s*color\s*:)[^;}]+/i, '$1' + wantStr) + '}';
        });
        if (fixed) console.log('[Worldgate③] 🎨 結束畫面有 ' + fixed + ' 處字色跟底色分不開，已就地補上對比色');
        return out;
    }
    function _cleanPanelCss(s) {
        return _fixPanelContrast(String(s || '')
            .replace(/@import[^;]*;/gi, '')
            .replace(/url\(\s*['"]?(?:https?:)?\/\/[^)]*\)/gi, 'none')
            .replace(/\s*!\s*important/gi, '')
            .replace(/position\s*:\s*fixed/gi, 'position:absolute')
            .trim());
    }
    // 生成當下把玩家的裝置與實際畫面尺寸一起告訴它:同一份規則在手機上排出來的桌機版面沒法用。
    //   判斷沿用專案既有那套(UA 比對 + 視窗寬度,同 control_center.isMobileDevice)。
    //   hover 另外講:觸控螢幕沒有 hover,狀態回饋只放在 hover 上等於手機玩家看不到。
    function _isMobile() {
        try {
            return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(win.navigator.userAgent)
                || (win.innerWidth || 0) < 768;
        } catch (e) { return false; }
    }
    function _screenLine() {
        const doc = win.document;
        let w = 0, h = 0;
        // 由內而外找:VN 全螢幕層 → VN 容器 → 酒館聊天欄。都拿不到才退回整個視窗。
        ['#page-game', '.vn-container', '#sheld'].some(sel => {
            try {
                const r = doc.querySelector(sel)?.getBoundingClientRect();
                if (r && r.width > 120 && r.height > 120) { w = Math.round(r.width); h = Math.round(r.height); return true; }
            } catch (e) {}
            return false;
        });
        if (!w) { w = Math.round(win.innerWidth || 0); h = Math.round(win.innerHeight || 0); }
        const mobile = _isMobile();
        let s = '【這個玩家用什麼在玩】' + (mobile ? '手機端' : '電腦端');
        if (w && h) {
            const ratio = w / h;
            s += ',面板的實際範圍大約 ' + w + ' × ' + h +
                 '(' + (ratio >= 1.3 ? '橫式' : (ratio <= 0.85 ? '直式' : '接近正方')) + ')';
        }
        s += '。請照這個做版面。\n';
        if (mobile) {
            s += '手機端要注意:收成單欄或沿邊排,不要做成需要橫向掃視的多欄;' +
                 '可以點的東西要夠大(手指不是滑鼠);字不可以小到看不清;元素之間留出間隔,不要擠在一起。\n';
        }
        let hover = true;
        try { hover = !(win.matchMedia && win.matchMedia('(hover: none), (pointer: coarse)').matches); } catch (e) {}
        if (!hover) s += '這是觸控螢幕,沒有 hover——任何看得出狀態的東西都不可以只靠 hover 呈現,平常就要看得出哪些可以點。\n';
        return s;
    }
    // 回 { panel, theme }:panel 是結束畫面(null=沒做出來,末尾退回原本那幾顆鍵),
    //   theme 是這個世界的劇情介面 CSS(null=沒做出來,劇情照舊用這本故事的主題)。
    // 🚨兩樣分兩通同時發,不塞同一通(10-28 用官方 Opus/Sonnet/Haiku 5.5 實測):塞一通時三顆都先在思考裡把兩份
    //   整個寫一遍,16000 上限全被思考吃光、一個字都沒寫出來。分開以後各自有自己的上限,一樣壞了不連累另一樣,
    //   等的時間是慢的那一通。錢差不多:要寫的字一樣多,只多送一次世界節錄。兩通吃同一個美術方向,長得才像同一個世界。
    async function _expandPanel(seed, worldText) {
        const S = win.OS_UI_STYLE || window.OS_UI_STYLE;
        if (!S || !S.pick) return { panel: null, theme: null };   // 風格庫沒載入=沒有這個功能,世界照樣能玩(末尾退回原本那幾顆鍵)
        // 不限 cssOnly:AVS 只能純 CSS 所以挑得到的包有限,這裡底下墊著一張圖,
        //   那幾包要有主視覺才成立的風格終於用得上——這是風格庫接進 VN 才拿得到的東西。
        const art = S.pick();
        const T = _themeKit();
        const [panel, theme] = await Promise.all([
            _makePanel(S, art, seed, worldText).catch(e => { console.warn('[Worldgate③] 結束畫面生成失敗', e); return null; }),
            T ? _makeTheme(S, art, T, seed, worldText).catch(e => { console.warn('[Worldgate③] 劇情介面生成失敗', e); return null; }) : null,
        ]);
        if (panel) S.remember(art.styleId, art.layoutId);
        return { panel, theme };
    }
    function _worldLines(seed, worldText) {
        return '【這個世界】' + seed.name + ':' + (seed.concept || '') +
            (seed.genre ? '(題材:' + seed.genre + ')' : '') + (seed.style ? '(風格:' + seed.style + ')' : '') + '\n' +
            '【世界檔案(節錄)】\n' + _briefWorld(worldText) + '\n';
    }
    // 說明書／讀回覆拆開(同 _worldPrompt):SN 白板收尾那班也照這份做
    function _panelPrompt(S, art, seed, worldText) {
        return _PANEL_RULES +
            _screenLine() +
            _worldLines(seed, worldText) +
            S.build(art.styleId, art.layoutId) +
            '語言:繁體中文。';
    }
    function _readPanel(raw, art) {
        if (!raw) return null;
        const html = _pickTagged(raw, 'panel-html');
        if (!html) { console.warn('[Worldgate③] 面板沒認到 <panel-html>,這個世界先不做面板'); return null; }
        return {
            html: _cleanPanelHtml(html), css: _cleanPanelCss(_pickTagged(raw, 'panel-css')),
            styleId: art.styleId, layoutId: art.layoutId,
        };
    }
    async function _makePanel(S, art, seed, worldText) {
        return _readPanel(await _callAI(_panelPrompt(S, art, seed, worldText), '世界門生成活動面板', 'worldgate_panel', false, true, true), art);
    }
    // 🎨 劇情介面的說明書只有一份,在創作室(OS_STUDIO.vnTheme;創作室和小機做主題也是讀它)。沒載入就只做結束畫面。
    function _themeKit() {
        const St = win.OS_STUDIO || window.OS_STUDIO;
        const T = St && St.vnTheme;
        return (T && typeof T.spec === 'function' && typeof T.pick === 'function') ? T : null;
    }
    // 跟創作室「AI 生成主題」同一份說明書,「用戶想要的風格」換成這個世界＋結束畫面那份美術方向的識別(不帶版型:那是結束畫面的骨架)
    function _themePrompt(S, art, T, seed, worldText) {
        const p = S.get ? S.get(art.styleId) : null;
        return T.spec() + '\n' +
            '用戶想要的風格:做成「' + seed.name + '」這個世界裡真的會有的介面,用這個世界自己的材料。\n' +
            _worldLines(seed, worldText) +
            (p ? '【美術方向】這個世界章末的結束畫面走「' + p.name + '」:' + p.metaphor + '。語氣是' + p.tone + '。配色結構:' + p.color + '。\n' +
                '劇情介面跟結束畫面要看得出是同一個世界的東西:配色與材質語言跟它一致,但你做的是上面說明裡那一套元件,版型照說明,不必照搬結束畫面的排法。\n' : '') +
            '語言:繁體中文。';
    }
    async function _makeTheme(S, art, T, seed, worldText) {
        const raw = await _callAI(_themePrompt(S, art, T, seed, worldText), '世界門生成主題', 'worldgate_theme', false, true, true);
        return raw ? _pickTheme(raw, T) : null;
    }
    // 從回覆裡挑 CSS,再剝掉會把配件推走的寫法(同小機、創作室套用前那道)。
    //   被輸出上限切斷的不收:後半截(章末鈕、設定視窗)會停在預設金黑,整套半吊子。
    function _pickTheme(raw, T) {
        const got = T.pick(raw) || {};
        let css = String(got.css || '').trim();
        if (!css) { console.warn('[Worldgate③] 劇情介面的回覆裡沒有 CSS,這個世界先不做'); return null; }
        // 只缺收尾的 ``` 不算切斷:回覆最後那個圍欄會被 _stripFences 一起剝掉。真的切斷=括號沒收齊
        const shut = (css.match(/\{/g) || []).length === (css.match(/\}/g) || []).length && /\}\s*$/.test(css);
        if (got.cut && !shut) { console.warn('[Worldgate③] 劇情介面寫到一半被切斷,這次不用'); return null; }
        if (typeof T.strip === 'function') {
            const s = T.strip(css);
            if (s && s.hit) console.log('[Worldgate③] 劇情介面有 ' + s.hit + ' 處會把配件推走的寫法,已剝掉');
            if (s && s.css) css = s.css;
        }
        if (typeof T.fixText === 'function') {
            const f = T.fixText(css);
            if (f && f.hit) { console.log('[Worldgate③] 劇情介面漏寫的內文字色(對話三態、粗體)補了 ' + f.hit + ' 條,照它寫的字色'); css = f.css; }
        }
        if (typeof T.risky === 'function') {
            const r = T.risky(css) || [];
            if (r.length) console.warn('[Worldgate③] 劇情介面可能有問題:' + r.join('、'));
        }
        return css.replace(/<\/style/gi, '<\\/style');
    }

    // ══ 🏅 這個世界的成就清單 ═══════════════════════════════════════
    // 🚨不另開一套解鎖機制:VN 本來就有 [Achievement|表情|名|描述],每三輪必出一個。
    //   這裡只是「先把這個世界該有哪些成就寫下來」,解鎖照樣走那條既有管道 → 零對撞。
    //   名字對得上清單的就是這個世界的成就,對不上的就是原本那種即興成就,兩邊互不干擾。
    // 真正的用途不是收集要素,是「給主持AI 的方向」:清單寫進世界書條目、每一輪都看得到,
    //   它就會朝那些方向鋪機會。全是戰鬥成就的世界,主持AI 也只會給你戰鬥。
    function _achvPrompt(seed, worldText) {
        return '你是一位跑團設計師。請為以下這個世界設計一份成就清單,玩家在這個世界裡達成後會被記錄下來。\n' +
            // 🚨做這份清單的原因就是這條:預設情況下每個世界都變成打打殺殺,隊友淪為工具人
            '【最重要的一條】這個世界不是只有戰鬥。一般成就裡最多一條跟戰鬥或危險有關,' +
            // 12-10:以前這裡列「謀生、手藝、交易、吃住…」,成就變成付房錢、買東西、領工錢,主持AI 為了鋪機會整章都在辦這些例行事。
            //   清單每一輪都在條目裡,寫什麼它就往哪裡鋪,所以只描述要的性質、不列領域
            '其餘寫這個世界裡值得記住的時刻:玩家做了一件讓某個人或這個地方從此不一樣的事、看見這個世界不為人知的一面、跟當地人之間有了真的交情或嫌隙。' +
            '每一條都要是「有人因此變了」的時刻;只是把一件例行的事照程序辦完,不算成就。\n' +
            '【情感成就】寫玩家與同行旅人之間會發生的事。他們是各自報名、在大廳湊在一起的陌生人,' +
            // 以前列了五種變化,剛好五條 bond 被一對一照抄,每個世界的情感成就都同一套;改成只講性質
            '不是玩家的部下——所以這幾條要寫「關係真的動了的時刻」:可以變近、變僵、說破、散掉,五條各是不同的變化,而且要從這個世界的處境裡長出來。' +
            '不要寫成好感度數值,也不要預設關係一定會變好。\n' +
            '不要指名特定旅人(隊伍每趟都可能不同),用「同行的人」這種寫法。\n' +
            '【隱藏成就】玩家事先看不到條件的那種。要有點偏門,是玩家做了不尋常的事才會碰到。\n' +
            '只回傳純 JSON:\n' +
            '{"normal":[{"name":"{成就名,2~8字}","desc":"{給玩家看的一句話,不要寫出達成方法}","how":"{怎樣才算達成,一句,寫給主持AI 判斷用}"}],' +
            '"bond":[同樣格式],"hidden":[同樣格式]}\n' +
            'normal 五條、bond 五條、hidden 三條,數量不可增減。\n' +
            '成就名要用這個世界自己的說法,不要用「成就」「達成」「任務」這種字眼。\n' +
            '【世界檔案(節錄)】\n' + _briefWorld(worldText) + '\n' +
            _toneLine(seed) + '語言:繁體中文。';
    }
    async function _expandAchv(seed, worldText) {
        return _readAchv(await _callAI(_achvPrompt(seed, worldText), '世界門設計成就', 'worldgate_achv', false, false, true));
    }
    function _readAchv(r) {
        if (!r) return null;
        const pick = (arr, n) => (Array.isArray(arr) ? arr : []).slice(0, n)
            .map(x => ({ name: String((x && x.name) || '').slice(0, 12), desc: String((x && x.desc) || ''), how: String((x && x.how) || '') }))
            .filter(x => x.name);
        const out = { normal: pick(r.normal, 5), bond: pick(r.bond, 5), hidden: pick(r.hidden, 3) };
        if (!out.normal.length && !out.bond.length && !out.hidden.length) return null;
        return out;
    }
    // 清單寫進條目給主持AI 看。隱藏成就照樣給它(它要知道才鋪得出來),玩家那邊才遮。
    // 🚨明講「名字要一字不差」:程式端靠名字比對來標已完成,寫成同義詞就對不上。
    // 🚨清單是拿來對號入座的,不是背景設定:程式端要認得出「它發的這條＝清單上的哪一條」。
    //   ①舊版靠「名字一字不差」比對 → 實測跑一百多輪零達成:它每三輪照樣自己取名
    //     (在照角色卡「里程碑2-8字」那條發揮),而且它常寫簡體,繁簡不同字面也對不上。
    //   ②改成給每條一個代碼,讓它填代碼:繁簡、改寫、同義詞全都不影響比對,
    //     正式名字由程式端換回來(貼紙與收藏冊看到的還是好看的名字,不是代碼)。
    const _ACHV_GRP = { normal: 'A', bond: 'B', hidden: 'H' };
    const _ACHV_CODE_RE = /^[ABH]\d{1,2}$/i;
    // 代碼由「組別＋順位」推出來,不另外存:清單本來就存在檔案庫裡、順序固定。
    function _achvCoded(w) {
        const a = (w && w.achv) || {};
        const out = [];
        Object.keys(_ACHV_GRP).forEach(g => (a[g] || []).forEach((x, i) => {
            if (x && x.name) out.push({ code: _ACHV_GRP[g] + (i + 1), name: x.name, how: x.how || x.desc || '', group: g });
        }));
        return out;
    }
    function _achvBlock(w) {
        const coded = _achvCoded(w);
        if (!coded.length) return '';
        const rows = g => coded.filter(x => x.group === g).map(x => '- ' + x.code + '　' + x.name + '：' + x.how).join('\n');
        const parts = [];
        if (rows('normal')) parts.push('### 一般\n' + rows('normal'));
        if (rows('bond')) parts.push('### 與同行者之間\n' + rows('bond'));
        if (rows('hidden')) parts.push('### 隱藏(玩家看不到條件)\n' + rows('hidden'));
        // 🚨第五格是「必填」不是「選填」:選填的東西它忙起來一定跳過(實測支持——
        //   規則寫成條件句時它連四段的成就名都懶得對)。固定成五格、對不上就填 none,
        //   格式恆定它才照得動:少一格＝格式錯,比「這次要不要加」好判斷得多。
        return '\n\n## 這個世界的成就（本世界的成就標記固定五格）\n' +
            '在這個世界裡,成就標記一律寫成五格:[Achievement|表情|名|描述|代碼]。\n' +
            '第五格必填:這一輪的事對得上下面清單的某一條,就填那一條前面的代碼;' +
            '對不上就填 none。前四格照你原本的寫法,表情名字描述都不用改。\n' +
            '程式是靠這個代碼認出你記的是哪一條的,只比對名字會因為簡繁或用字差一個就不算。\n\n' +
            parts.join('\n') +
            '\n\n這些是這個世界值得被記下來的事,不是任務清單,玩家不做也沒關係——' +
            '但機會要鋪得出來:別讓這個世界只剩下戰鬥,上面那些日常與關係的事也要有發生的餘地。\n' +
            '再說一次:這個世界的成就標記一律五格,第五格填代碼或 none。';
    }

    // ── 世界條目落地【奧瑞亞-視差】書 ──
    function _entryComment(w) { return '【世界檔案-' + (w.night ? '夜間部-' + w.id : w.name) + '】'; }

    // ── 📚 書（世界門三層：書 → 地方 → 角色卡）──
    //   一本書＝【奧瑞亞-視差】裡 comment 以【世界種- 開頭的條目（平常關著，關鍵字才不會在別的故事叫出它）：
    //   整本共用的錢、身體、大規矩、勢力，「## 地方」一行一個地方，「## 路」怎麼走。內容不抄進程式，打開時從世界書讀。
    //   打開一本書＝檔案庫多一筆 w.book 的世界，之後進門、點燈、撤離全走原本那套；
    //   它自己的條目內容＝整本＋「現在在哪」（_placeBlock）。換地方不做選單：劇情 [Bg] 的地點寫到哪個地方就算到了（_scanPlace）。
    const BOOK_SEED = '【世界種-';
    function _zkey(s) { const Z = win.OS_ZH || window.OS_ZH; return Z && Z.key ? Z.key(s) : String(s || '').replace(/[\s·・•．.\-_]/g, ''); }
    function _bookName(text, comment) {
        const m = String(text || '').match(/^#\s*視差世界種\s*[:：]\s*(.+)$/m);
        if (m) return m[1].trim().slice(0, 30);
        return String(comment || '').replace(BOOK_SEED, '').replace(/】.*$/, '').trim().slice(0, 30);
    }
    function _bookSection(text, head) {
        // 🚨 結尾用 (?![\s\S])＝整段文字的最後：開了 m 旗標的 $ 是「這一行的尾巴」，會只抓到第一行
        const m = String(text || '').match(new RegExp('^##\\s*' + head + '[^\\n]*\\n([\\s\\S]*?)(?=\\n##\\s|(?![\\s\\S]))', 'm'));
        return m ? m[1] : '';
    }
    // 「- 名字(註):說明」一行一個；「- 傳聞:…」那種不是地方
    function _bookPlaces(text) {
        const out = [];
        _bookSection(text, '地方').split('\n').forEach(line => {
            const m = line.match(/^\s*[-–—•・]\s*([^:：(（\n]+?)\s*(?:[(（]([^)）]*)[)）])?\s*[:：]\s*(.*)$/);
            if (!m) return;
            const name = m[1].trim();
            if (!name || name.length > 12 || /^傳聞|^謠言/.test(name)) return;
            const tag = (m[2] || '').trim();
            const first = String(m[3] || '').split(/[。;；,，]/)[0].trim();
            out.push({ name, dir: '', note: (tag || first).slice(0, 12), land: /降生/.test(tag) });
        });
        return out;
    }
    function _bookLanding(w) {
        const ps = w.places || [];
        return (ps.find(x => x.land) || ps[0] || {}).name || '';
    }
    // ── 🌫 書的地圖起霧：沒去過的地方只看得到影子。w.fog＝{ seen:去過的, heard:還沒去但知道名字的, shown:霧已經散給人看過的 }
    //   跟著這本書走（跨聊天室）。去過＝進門落地、劇情 [Bg] 走到（_scanPlace）；知道名字＝劇情提過、或答應了那裡的事。
    //   舊的紀錄只留最後在哪：補得回來的（現在在的、出發的、場記記的、事收了的）算去過，其他等走到再亮
    function _fogOf(w) {
        const names = (w.places || []).map(p => p.name), has = n => names.indexOf(n) >= 0;
        const uniq = a => Array.from(new Set((a || []).filter(has)));
        const land = _bookLanding(w);
        if (w.fog && Array.isArray(w.fog.seen)) return { seen: uniq([land].concat(w.fog.seen)), heard: uniq(w.fog.heard), shown: uniq([land].concat(w.fog.shown || [])) };
        const seen = [land];
        if ((w.visits | 0) > 0) seen.push(w.at, w.spawn, (w.log || {}).place);
        (w.cards || []).forEach(c => { if (c && _cardEnded(w, c)) seen.push(c.place); });
        return { seen: uniq(seen), heard: [], shown: uniq(seen) };
    }
    // 記一筆（讀資料庫最新那份再改，手上那份跟著換）；沒有新的就不寫
    async function _fogAdd(w, add) {
        const cur = (await _worldById(w.id)) || w;
        const f = _fogOf(cur);
        let hit = !(cur.fog && cur.fog.seen);
        ['seen', 'heard', 'shown'].forEach(k => (add[k] || []).forEach(n => { if (n && f[k].indexOf(n) < 0) { f[k].push(n); hit = true; } }));
        w.fog = f;
        if (hit) await _saveWorld(w, ['fog']);
        return f;
    }
    function _fogLine(w) {
        const f = (w && (w.visits | 0) > 0) ? _fogOf(w) : null;
        return f ? '去過 ' + f.seen.length + ' 個地方' : '還沒去過';
    }
    // 劇情寫的設施名（例：「赤風鹽漠・車隊營地」「鹽漠邊上的加油站」）認回是哪個地方；認不出＝''（還在路上、或沒寫地方名）
    function _placeHit(w, fac) {
        const f = _zkey(fac);
        if (!f) return '';
        let best = '', bestLen = 0;
        for (const p of (w.places || [])) {
            const n = String(p.name || '');
            const al = [n];
            if (n.length >= 4) al.push(n.slice(2));      // 赤風鹽漠→鹽漠、骸骨峽谷→峽谷
            if (n.length >= 5) al.push(n.slice(0, 3));   // 零號城廢墟→零號城
            for (const a of al) {
                const k = _zkey(a);
                if (k.length >= 2 && f.indexOf(k) >= 0 && k.length > bestLen) { best = n; bestLen = k.length; }
            }
        }
        return best;
    }
    function _placeBlock(w) {
        const at = w.at || w.spawn || _bookLanding(w);
        if (!at) return '';
        const names = (w.places || []).map(p => p.name);
        return '\n\n## 玩家現在在哪(程式照劇情場景記的,每一輪都適用)\n' +
            '玩家現在在「' + at + '」。\n' +
            '- 這一段寫的是這個地方:它自己的規矩、這裡的人、這裡算數的錢,照上面「地方」「錢」兩節。' +
            (names.length > 1 ? '其他地方(' + names.filter(n => n !== at).join('、') + ')在這裡只是聽說和路線。' : '') + '\n' +
            '- 要去別的地方得照「路」那節真的走過去:路上要花時間、會出事,不要一句話就到,也不要替玩家決定出發。\n' +
            '- [Bg] 的設施名開頭寫所在地方的名字,例如「時段_' + at + '・某處」;到了另一個地方就換成那個地方的名字。' +
            '還在路上沒到的時候,設施名寫路上的景,不要寫成目的地。\n' +
            '- 白兔先生的攤子在每個地方都有,照上面那節寫;一個地方只有一個,不要一路上到處冒出來。';
    }
    // 有哪幾本書：[{ uid, comment, name, text }]。
    //   酒館讀【奧瑞亞-視差】；網頁版讀自己匯入的同名書包（OS_WORLDBOOK）。再補內建的（OS_BUILTIN_LORE.BOOKS，網頁版才載），同名的以世界書裡的為準
    async function _bookEntries() {
        let mine = [];
        try {
            const list = (await _lbApi()?.getLorebookEntries?.(BOOK_PARA)) || [];
            mine = list.filter(e => e && String(e.comment || '').indexOf(BOOK_SEED) === 0 && e.content)
                .map(e => ({ uid: e.uid, comment: e.comment, name: _bookName(e.content, e.comment), text: String(e.content) }));
        } catch (e) {}
        const B = win.OS_BUILTIN_LORE || window.OS_BUILTIN_LORE;
        const built = ((B && B.BOOKS) || []).map(b => ({ uid: b.uid, comment: b.comment, name: _bookName(b.text, b.comment), text: String(b.text || ''), builtin: true }))
            .filter(b => b.text && !mine.some(m => _zkey(m.name) === _zkey(b.name)));
        // 🗺 白板寫的新地方併進來（世界書原文不動，記在 K_ADDS；之後地方清單、路、地圖、條目、角色卡挑地方都讀這份）
        let adds = {};
        try { adds = (await _get(K_ADDS, {})) || {}; } catch (e) {}
        // 📖 白板開的新書（K_SNBOOKS）：同名的以世界書裡的為準
        let sn = [];
        try { sn = ((await _get(K_SNBOOKS, [])) || []).filter(b => b && b.text && !mine.some(m => _zkey(m.name) === _zkey(b.name)) && !built.some(m => _zkey(m.name) === _zkey(b.name)))
            .map(b => ({ uid: b.uid, comment: BOOK_SEED + b.name + '】', name: b.name, text: String(b.text), sn: true })); } catch (e) {}
        return mine.concat(built, sn).map(e => { const a = adds[String(e.uid)]; return (a && a.length) ? Object.assign({}, e, { text: _withAdds(e.text, a), adds: a }) : e; });
    }
    // ── 📖 白板開的新書（12-10，SN 白板去處「新書」交過來）：存 K_SNBOOKS [{ uid:'sn:'+白板那份編號, from, name, text, by, at }]（跨聊天室）。
    //   世界書原文不動；書架、角色卡、新地方、地圖都跟世界書裡的書走同一套（_bookEntries）
    const K_SNBOOKS = 'sn_books';
    async function receiveBook(p) {
        if (!p || !p.id || !p.name || !p.text) return { ok: false, why: '新書缺名字或內容' };
        if (_bookPlaces(p.text).length < 2) return { ok: false, why: '新書的地方少於兩個，開不成書' };
        const list = (await _get(K_SNBOOKS, [])) || [];
        if (list.some(x => x.from === p.id)) return { ok: true, book: p.name };
        if ((await _bookEntries()).some(e => _zkey(e.name) === _zkey(p.name))) return { ok: false, why: '書架上已經有「' + p.name + '」這本書' };
        list.push({ uid: 'sn:' + p.id, from: p.id, name: String(p.name).slice(0, 16), text: String(p.text), by: p.by || [], at: Date.now() });
        await _set(K_SNBOOKS, list);
        return { ok: true, book: p.name };
    }
    // 收回：還沒有角色卡、新地方掛上去，也沒人進去過才收得回來
    async function takeBackBook(id) {
        const list = (await _get(K_SNBOOKS, [])) || [];
        const b = list.find(x => x.from === id);
        if (!b) return { ok: true };
        const w = await _bookRecByUid(b.uid);
        const adds = (await _get(K_ADDS, {})) || {};
        if (w && ((w.cards || []).length || (w.visits | 0) > 0)) return { ok: false, why: '「' + b.name + '」已經有人住進去或進去過了，收不回來' };
        if ((adds[b.uid] || []).length) return { ok: false, why: '「' + b.name + '」裡已經加了新地方，收不回來' };
        await _set(K_SNBOOKS, list.filter(x => x !== b));
        if (w) await _set(K_WORLDS, ((await _get(K_WORLDS, [])) || []).filter(x => x && x.id !== w.id));
        return { ok: true };
    }
    async function bookStatus(id) {
        const b = ((await _get(K_SNBOOKS, [])) || []).find(x => x.from === id);
        return b ? { state: 'book', name: b.name } : { state: 'gone' };
    }
    // ── 🗺 書裡的新地方（12-10，SN 白板去處「新地方」交過來）──
    //   存 K_ADDS：{ [書的 uid]: [{ id, from(白板那份的編號), name, line, near, way, body, by, at }] }（跨聊天室，跟 K_WORLDS 同層）。
    //   不改世界書原文：讀書的時候把它們接進「## 地方」「## 路」兩節，整段內容接在書的最後（標題不叫「地方」開頭，免得被當成地方那節）。
    const K_ADDS = 'book_places';
    function _withAdds(text, adds) {
        const lines = String(text || '').split('\n');
        const put = (head, rows) => {
            const at = lines.findIndex(l => new RegExp('^##\\s*' + head).test(l));
            if (at < 0) { lines.push('', '## ' + head); lines.push.apply(lines, rows); return; }
            let end = lines.findIndex((l, i) => i > at && /^##\s/.test(l));
            if (end < 0) end = lines.length;
            while (end > at + 1 && !String(lines[end - 1]).trim()) end--;
            lines.splice.apply(lines, [end, 0].concat(rows));
        };
        put('地方', adds.map(a => '- ' + a.name + '(新):' + (a.line || '')));
        put('路', adds.filter(a => a.near && a.way).map(a => '- ' + a.near + '→' + a.name + ':' + a.way));
        return lines.join('\n') + adds.map(a => '\n\n## 這一區:' + a.name + '\n' + (a.body || '')).join('');
    }
    async function _refreshBook(uid) {
        const e = (await _bookEntries()).find(x => String(x.uid) === String(uid));
        const w = e ? await _bookRecByUid(uid) : null;
        if (!e || !w) return;
        const fresh = await _openBook(e);
        try { if ((await _getCurrentId()) === fresh.id && fresh.entryText) { await _writeEntry(fresh, fresh.entryText); _setPlanNow(fresh); } } catch (e2) {}
    }
    async function receivePlace(p) {
        if (!p || !p.id || p.bookUid == null || !p.name || !p.body) return { ok: false, why: '新地方缺書、名字或內容' };
        const e = (await _bookEntries()).find(x => String(x.uid) === String(p.bookUid));
        if (!e) return { ok: false, why: '找不到那本書(世界書【奧瑞亞-視差】裡要有它)' };
        const adds = (await _get(K_ADDS, {})) || {};
        const list = Array.isArray(adds[String(p.bookUid)]) ? adds[String(p.bookUid)].slice() : [];
        if (list.some(x => x.from === p.id)) return { ok: true, book: e.name };
        const places = _bookPlaces(e.text);
        if (places.some(x => _zkey(x.name) === _zkey(p.name))) return { ok: false, why: '「' + e.name + '」裡已經有「' + p.name + '」這個地方' };
        const near = (places.find(x => _zkey(x.name) === _zkey(p.near)) || {}).name || '';
        if (!near) return { ok: false, why: '「' + e.name + '」裡沒有「' + p.near + '」這個地方，接不上路' };
        list.push({ id: _mkId(), from: p.id, name: String(p.name).slice(0, 12), line: String(p.line || '').slice(0, 40), near, way: String(p.way || '').slice(0, 160),
            body: String(p.body || ''), by: p.by || [], at: Date.now() });
        adds[String(p.bookUid)] = list;
        await _set(K_ADDS, adds);
        await _refreshBook(p.bookUid);
        return { ok: true, book: e.name };
    }
    // 收回：還沒有角色卡住進去、也沒人站在那裡才收得回來
    async function takeBackPlace(id) {
        const adds = (await _get(K_ADDS, {})) || {};
        const uid = Object.keys(adds).find(k => (adds[k] || []).some(x => x.from === id));
        if (!uid) return { ok: true };
        const a = adds[uid].find(x => x.from === id);
        const w = await _bookRecByUid(uid);
        if (w && (w.cards || []).some(c => c && c.place === a.name)) return { ok: false, why: '已經有人住進「' + a.name + '」了，收不回來' };
        if (w && (w.at === a.name || w.spawn === a.name)) return { ok: false, why: '「' + w.name + '」現在站在「' + a.name + '」，收不回來' };
        adds[uid] = adds[uid].filter(x => x !== a);
        await _set(K_ADDS, adds);
        await _refreshBook(uid);
        return { ok: true };
    }
    async function placeStatus(id) {
        const adds = (await _get(K_ADDS, {})) || {};
        const uid = Object.keys(adds).find(k => (adds[k] || []).some(x => x.from === id));
        if (!uid) return { state: 'gone' };
        const a = adds[uid].find(x => x.from === id);
        const e = (await _bookEntries()).find(x => String(x.uid) === String(uid));
        return { state: 'book', name: (e && e.name) || '', place: a.name };
    }
    // 藏書那六本的封面（書名對得上才有）
    function _bookCover(name) {
        const W = win.AURELIA_WORLDS || window.AURELIA_WORLDS || {};
        const k = _zkey(name);
        const hit = Object.values(W).find(b => b && _zkey(b.title) === k);
        return hit ? { cover: hit.cover || '', danger: hit.danger || 0, desc: hit.desc || '' } : null;
    }
    // 打開一本書：檔案庫裡已經有就照世界書最新的內容更新一次（她可能改過書），沒有就建一筆
    function _bookFields(e, w) {
        const places = _bookPlaces(e.text);
        const one = (String(e.text).match(/^一句話\s*[:：]\s*(.+)$/m) || [])[1] || '';
        const cov = _bookCover(e.name);
        return {
            book: e.comment, bookUid: e.uid, name: e.name, concept: one.trim().slice(0, 80) || e.name,
            entryText: e.text, places, spawns: places.map(p => ({ name: p.name, dir: p.dir, note: p.note })),
            style: '整本書', lure: places.length + ' 個地方', danger: cov && cov.danger >= 4 ? '高危' : '',
            keys: [e.name], art: (cov && cov.cover) || (w && w.artOwn && w.art) || '',   // 藏書那六本用官方封面；其他書用自己畫的那張
        };
    }
    async function _openBook(e) {
        const worlds = await _get(K_WORLDS, []);
        let w = worlds.find(x => x && x.book && !x.night && (x.bookUid === e.uid || x.book === e.comment));
        const fresh = _bookFields(e, w), places = fresh.places;
        if (w) {
            Object.assign(w, fresh);
            if (!w.spawn || !places.some(p => p.name === w.spawn)) w.spawn = _bookLanding(w);
            w.fog = _fogOf(w);
            if (w.fog.seen.indexOf(w.spawn) < 0 && !_jobCard(w)) w.spawn = _bookLanding(w);   // 還在霧裡的地方不能直接當出發地（答應了那裡的事才行）
            await _saveWorld(w);
        } else {
            w = Object.assign({ id: _mkId(), genre: '', twist: '', travelers: [], visits: 0, ts: Date.now() }, fresh);
            w.spawn = _bookLanding(w);
            w.at = w.spawn;
            worlds.unshift(w);
            await _set(K_WORLDS, worlds);
        }
        return w;
    }
    // ── 🪪 角色卡（三層的第三層）：住在書裡某個地方的人＋他的事（岔路、結局、祕密），SN 白板寫好交過來 ──
    //   存在書那筆世界的 w.cards：{ id, from(白板那份的編號), slot(1～9), place, title, people, nodes, endings, secret, by, at }。
    //   代號照卡的位子固定：第 k 張卡的岔路 Nk1…Nk9、結局 Ek1…Ek9，planHit 照舊記在書上，不會因為之後多一張卡就對不上。
    //   場記表照舊那一套（_planTree／_planFull／_logBlock…），只是書的「企劃」＝人現在在的那個地方、事還沒收的卡併成一份（_planOf）；
    //   收了的卡只在「住在這裡的人」那段寫一句他的事收了（_placeBlock），不再判岔路、不再叫監製。
    const CARD_MAX = 9;
    // 夜間書只取書底。獨立的世界編號讓委託、霧、旅人和場記沿用世界門原有的存法。
    async function nightBooks() {
        return (await _get(K_WORLDS, [])).filter(w => w && w.night).map(w => ({
            uid: w.bookUid, name: w.nightTitle, text: w.entryText, places: w.places.map(p => p.name),
            cards: (w.cards || []).map(c => ({ ...c, ended: _cardEnded(w, c) })), limit: CARD_MAX,
        }));
    }
    async function newNightBook({ source, name, text }) {
        const id = _mkId(), uid = 'night:' + id;
        if (source != null) {
            const e = (await _bookEntries()).find(x => String(x.uid) === String(source));
            if (!e) throw new Error('找不到原書，請重新選擇。');
            name = e.name; text = e.text;
        }
        const fresh = _bookFields({ uid, comment: uid, name, text });
        if (!fresh.places.length) throw new Error('這本書還沒有可放事件的地方。');
        // 旅行紀錄與背包也會按世界名稱辨識，副本需有獨立的名稱和世界書關鍵字。
        const worldName = '夜間部・' + name;
        const w = { ...fresh, night: true, nightTitle: name, name: worldName, keys: [worldName],
            id, genre: '', twist: '', travelers: [], visits: 0, ts: Date.now() };
        w.spawn = w.at = _bookLanding(w);
        const write = _saveQ.then(async () => {
            const worlds = (await _db().getAppData(APP_ID, K_WORLDS)) || [];
            if (worlds.some(x => x.name === worldName)) throw new Error('已有同名世界，請改用其他書名。');
            await _db().saveAppData(APP_ID, K_WORLDS, [w, ...worlds]);
        });
        _saveQ = write.catch(() => {});
        await write;
        return uid;
    }
    async function openNightBook(uid, cardId) {
        const w = await _bookRecByUid(uid);
        if (!w || !w.night) throw new Error('找不到夜間書。');
        if (cardId) {
            const c = (w.cards || []).find(x => x.id === cardId);
            if (!c || _cardEnded(w, c)) throw new Error('這件委託已經結束。');
            w.spawn = c.place;
            w.job = c.id;
            await _saveWorld(w, ['spawn', 'job']);
            await _fogAdd(w, { heard: [c.place] });
        }
        win.OS_SN_BOARD.close();
        await openGate({ nightBook: w });
    }
    function _cardCode(c, kind, i) { return kind + c.slot + (i + 1); }
    function _cardEnded(w, c) {
        const hit = (w && w.planHit) || {};
        return (c.endings || []).some((e, i) => hit[_cardCode(c, 'E', i)]);
    }
    // 委託＝還沒收的角色卡（世界頁、地圖圖釘只算這些）；w.job＝出發頁「接這件」那張的 id，要在出發地、事還沒收才算數
    function _openCards(w) { return ((w && w.cards) || []).filter(c => c && !_cardEnded(w, c)); }
    function _jobCard(w) {
        if (!w || !w.job) return null;
        const c = ((w.cards) || []).find(x => x && x.id === w.job);
        return (c && c.place === (w.spawn || _bookLanding(w)) && !_cardEnded(w, c)) ? c : null;
    }
    function _cardsHere(w) {
        const at = (w && (w.at || w.spawn)) || '';
        return ((w && w.cards) || []).filter(c => c && c.place === at);
    }
    // 書的「企劃」：live＝只要事還沒收的（場記表用）；不帶＝連收了的也算（岔路圖、播到 [Ending] 時認得出是誰）
    //   all＝整本書每張卡都算（認代號用：同一章裡走到結局又換了地方，那一章的標記是前一個地方那張卡的）
    function _planOf(w, live, all) {
        if (!w) return null;
        if (!w.book) return w.plan || null;
        const cards = (all ? (w.cards || []).filter(Boolean) : _cardsHere(w)).filter(c => !live || !_cardEnded(w, c));
        if (!cards.length) return null;
        const nodes = [], endings = [], sec = [];
        cards.forEach(c => {
            (c.nodes || []).forEach((n, i) => nodes.push(Object.assign({}, n, { code: _cardCode(c, 'N', i) })));
            (c.endings || []).forEach((e, i) => endings.push(Object.assign({}, e, { code: _cardCode(c, 'E', i) })));
            const who = ((c.people || [])[0] || {}).name || c.title || '';
            if (c.secret) sec.push((cards.length > 1 ? '(' + who + ')' : '') + c.secret);
        });
        return { nodes, endings, secret: sec.join('\n'), linksFilled: true };
    }
    function _cardsBlock(w) {
        const cards = _cardsHere(w);
        if (!cards.length) return '';
        const hit = w.planHit || {};
        return '\n\n## 住在這裡的人(這個地方才碰得到;祕密不在這裡,時機未到不要讓他們自己說出來)\n' +
            cards.map(c => {
                const ended = (c.endings || []).map((e, i) => hit[_cardCode(c, 'E', i)] ? e.name : '').filter(Boolean);
                const job = _jobCard(w);
                // 12-10:以前寫「是玩家接下的委託」,每章都在跟寫劇情的 AI 說主角接了一份差事 → 劇情變成接案、跑腿、回報。改成衝著這件事來看看
                return (job && job.id === c.id && !ended.length ? '(玩家這一趟選了從這裡出發,是衝著「' + (c.title || (c.people[0] || {}).name || '') + '」這件事來的。這件事照他自己的步調在走,沒有人委託玩家、玩家也不用交差;要不要插手、怎麼插手由玩家決定。)\n' : '') +
                    (c.people || []).map(x => '### ' + x.name + '\n' + x.content).join('\n') +
                    (ended.length ? '\n(他這件事已經收了,結局是「' + ended.join('」「') + '」:後果留在他身上、照這個後果過日子,這件事不要再推、不要重開。)' : '');
            }).join('\n\n');
    }
    async function _bookRecByUid(uid) {
        return (await _get(K_WORLDS, [])).find(x => x && x.book && String(x.bookUid) === String(uid)) || null;
    }
    // 白板交過來：掛到那本書的那個地方。書還沒在檔案庫就先建一筆（跟點書卡同一支）
    async function receiveCard(c) {
        if (!c || !c.id || !c.bookUid || !c.place || !(c.people || []).length) return { ok: false, why: '角色卡缺書、地方或人' };
        let w = await _bookRecByUid(c.bookUid);
        if (!w) {
            const e = (await _bookEntries()).find(x => String(x.uid) === String(c.bookUid));
            if (!e) return { ok: false, why: '找不到那本書(世界書【奧瑞亞-視差】裡要有它)' };
            w = await _openBook(e);
        }
        if (!(w.places || []).some(x => x.name === c.place)) return { ok: false, why: '「' + w.name + '」裡沒有「' + c.place + '」這個地方' };
        const cards = Array.isArray(w.cards) ? w.cards.slice() : [];
        if (cards.some(x => x.from === c.id)) return { ok: true, book: w.name };
        const used = new Set(cards.map(x => x.slot));
        let slot = 1;
        while (used.has(slot)) slot++;
        if (slot > CARD_MAX) return { ok: false, why: '「' + w.name + '」已經住了 ' + CARD_MAX + ' 張角色卡,滿了' };
        cards.push({ id: _mkId(), from: c.id, slot, place: c.place, title: String(c.title || ''), people: c.people.slice(0, 3),
            ...(w.night ? { front: c.front || '' } : {}),
            nodes: (c.nodes || []).slice(0, 9), endings: (c.endings || []).slice(0, 9), secret: String(c.secret || ''), by: c.by || [], at: Date.now() });
        w.cards = cards;
        w.planBackfill = 'done';   // 卡是交過來才開始玩的，沒有要補亮的舊章
        await _saveWorld(w, ['cards', 'planBackfill']);
        if (w.night && !(await _bookRecByUid(c.bookUid))?.cards?.some(x => x.from === c.id)) {
            return { ok: false, why: '事件沒有存進夜間書。' };
        }
        try { if ((await _getCurrentId()) === w.id && w.entryText) { await _writeEntry(w, w.entryText); _setPlanNow(w); } } catch (e) {}
        return { ok: true, book: w.name };
    }
    // 收回：還沒碰過的才收得回來（碰過就是那個地方的人了）
    async function takeBackCard(id) {
        const worlds = await _get(K_WORLDS, []);
        const w = worlds.find(x => x && x.book && (x.cards || []).some(c => c.from === id));
        if (!w) return { ok: true };
        const c = w.cards.find(x => x.from === id);
        const hit = w.planHit || {};
        const touched = (c.nodes || []).some((n, i) => hit[_cardCode(c, 'N', i)]) || _cardEnded(w, c);
        if (touched) return { ok: false, why: '他已經在「' + w.name + '」的' + c.place + '演過了,收不回來' };
        w.cards = w.cards.filter(x => x !== c);
        await _saveWorld(w, ['cards']);
        try { if ((await _getCurrentId()) === w.id && w.entryText) { await _writeEntry(w, w.entryText); _setPlanNow(w); } } catch (e) {}
        return { ok: true };
    }
    async function cardStatus(id) {
        const w = (await _get(K_WORLDS, [])).find(x => x && x.book && (x.cards || []).some(c => c.from === id));
        if (!w) return { state: 'gone' };
        const c = w.cards.find(x => x.from === id);
        return { state: _cardEnded(w, c) ? 'ended' : 'book', name: w.name, place: c.place };
    }
    // 白板挑書挑地方用：[{ uid, name, places:[名字] }]
    async function bookList() {
        return (await _bookEntries()).map(e => ({ uid: e.uid, name: e.name, concept: ((String(e.text).match(/^一句話\s*[:：]\s*(.+)$/m) || [])[1] || '').trim().slice(0, 80), places: _bookPlaces(e.text).map(x => x.name) }));
    }
    // 白板寫角色卡時讀整本（加上那本書裡已經住了誰，別重複）
    async function bookText(uid) {
        const e = (await _bookEntries()).find(x => String(x.uid) === String(uid));
        if (!e) return null;
        const w = await _bookRecByUid(uid);
        const lives = ((w && w.cards) || []).map(c => ({ place: c.place, names: (c.people || []).map(x => x.name) }));
        return { name: e.name, text: e.text, places: _bookPlaces(e.text).map(x => x.name), lives };
    }

    // ── 📦 白兔的攤子：人在書裡才有；開的是現在這個地方的那個貨櫃（畫面在 OS_WG_PACK.stall）──
    //   櫃台上＝這一趟撿到的東西（跟撤離行李頁同一份 _tripItems），扣掉這一趟已經交給他的（記在 K_TRIP.stalled）。
    //   交給他：換 PT／寄回大廳照撤離那套收（OS_WG_PACK.settle），撤離時行李頁不再列這幾件。
    async function stallWhere() {
        try {
            const id = await _getCurrentId();
            const w = id ? await _worldById(id) : null;
            return (w && w.book) ? (w.at || w.spawn || _bookLanding(w) || '') : '';
        } catch (e) { return ''; }
    }
    async function _stalled() {
        try { const t = await _get(K_TRIP, null, _cid()); return (t && Array.isArray(t.stalled)) ? t.stalled : []; } catch (e) { return []; }
    }
    async function openStall() {
        const P = win.OS_WG_PACK || window.OS_WG_PACK;
        const id = await _getCurrentId();
        const w = id ? await _worldById(id) : null;
        if (!w || !w.book) { _toast('白兔的攤子在書裡的世界才有'); return { ok: false }; }
        if (!P || !P.stall) { _toast('攤子還沒載好，等一下再按一次'); return { ok: false }; }
        const done = await _stalled();
        let items = [];
        try { items = (await _tripItems(w)).filter(it => done.indexOf(it.name) < 0); } catch (e) {}
        const r = await P.stall({ place: w.at || w.spawn || _bookLanding(w), world: w.name, items });
        if (!r || !(r.items || []).length) return { ok: false, closed: true };
        let got = { keep: 0, pt: 0 };
        try { got = await P.settle(w.name, r, ''); } catch (e) { console.warn('[Worldgate③] 白兔的攤子沒收成', e); return { ok: false }; }
        try {
            const c = _cid();
            const t = (await _get(K_TRIP, null, c)) || { id: w.id, at: Date.now() };
            t.stalled = Array.from(new Set((t.stalled || []).concat(r.items.map(it => it.name))));
            await _set(K_TRIP, t, c);
        } catch (e) {}
        _toast('交給白兔了：' + [got.pt ? '換 PT ' + got.pt + ' 件（去交易所估價）' : '', got.keep ? '寄回大廳 ' + got.keep + ' 件' : ''].filter(Boolean).join('、'));
        return { ok: true, pt: got.pt, keep: got.keep };
    }

    // 每一輪劇情寫完：人在一本書裡、[Bg] 換到另一個地方 → 記下來、條目跟著換
    async function _scanPlace(text) {
        try {
            const id = await _getCurrentId();
            if (!id) return;
            const w = await _worldById(id);
            if (!w || !w.book || !(w.places || []).length) return;
            const fac = _placeOf(text);
            const hit = fac ? _placeHit(w, fac) : '';
            const said = String(text || '');
            await _fogAdd(w, { seen: [hit], heard: w.places.map(p => p.name).filter(n => n.length > 1 && said.indexOf(n) >= 0) });
            if (!hit || hit === w.at) return;
            w.at = hit;
            await _saveWorld(w, ['at']);
            if (w.entryText) await _writeEntry(w, w.entryText);
            _setPlanNow(w);   // 岔路圖、播放器認代號跟著換成這個地方的人
            _toast('抵達「' + hit + '」');
        } catch (e) { console.warn('[Worldgate③] 認地方失敗', e); }
    }
    // ── 🗺 書的地圖（積木地圖，畫法在 os_phone/map/block_map.js）──
    //   「地方」「路」兩節照書最新的內容讀；每個地方的位置第一次排好就存在 w.mapPos（{ k, pos }），
    //   之後書裡多一個地方只往空位放、舊的不動（block_map.layout 照存的倒算）。
    //   at＝人在這本書裡就是現在在的地方，不在就是降生地。
    async function _bookMapData(w) {
        const BM = win.BLOCK_MAP || window.BLOCK_MAP;
        if (!BM || !w || !w.book || !(w.places || []).length) return null;
        const text = w.entryText || '';
        const roads = BM.parseRoads(text, n => _placeHit(w, n));
        const root = w.spawn || _bookLanding(w);
        const lay = BM.layout(w.places.map(p => ({ name: p.name, desc: BM.lineOf(text, p.name) })), roads, w.mapPos, root);
        if (lay.added.length) {
            w.mapPos = { k: lay.k, pos: Object.assign({}, (w.mapPos && w.mapPos.pos) || {}, lay.pos) };
            try { await _saveWorld(w, ['mapPos']); } catch (e) {}
        }
        let inside = false;
        try { inside = (await _getCurrentId()) === w.id; } catch (e) {}
        const F = _fogOf(w);
        const fog = { seen: F.seen, heard: F.heard, clear: F.seen.filter(n => F.shown.indexOf(n) < 0) };
        const counts = {}, events = {};
        (w.cards || []).forEach(c => {
            if (!c || !c.place) return;
            const ended = _cardEnded(w, c);
            if (!ended) counts[c.place] = (counts[c.place] || 0) + 1;   // 圖釘只數還沒收的委託
            (events[c.place] = events[c.place] || []).push({ id: c.id, who: (c.people || []).map(x => x.name).filter(Boolean).join('、'), title: c.title || '', ended });
        });
        let paused = null;
        try { paused = await _pausedTrip(w); } catch (e) {}
        const left = paused && paused.paused && paused.paused.place;
        return {
            name: w.name, text, seed: w.name,
            places: w.places.map(p => ({ name: p.name, desc: BM.lineOf(text, p.name), land: p.land })),
            roads, fog, pos: lay.pos, counts, events, job: (_jobCard(w) || {}).id || '',
            at: inside ? (w.at || root) : left ? left : root, inside, paused: !!left,
        };
    }
    let _bm = null;   // 畫面上那張地圖（換頁、關窗前拆掉：拖曳監聽和 ResizeObserver 掛在舞台上）
    function _bmOff() { if (_bm) { try { _bm.destroy(); } catch (e) {} _bm = null; } }
    //   單看（返回回檔案庫）；挑出發地在出發頁左欄（_mountSpawnMap）
    async function _renderBookMap(w, o) {
        o = o || {};
        const b = _body(); if (!b) return;
        _bmOff();
        _winEl?.classList.add('wgbp', 'wgbp-sub', 'wgcine');
        _winEl?.querySelector('.wg-body')?.classList.remove('wgc-fullmap');
        _winEl?.classList.remove('wgc-in', 'wgc-gather');
        _curDetailId = w.id;
        const data = await _bookMapData(w);
        b.innerHTML = '<div class="wgm-stage"></div><div class="wgm-top"></div>' +
            '<button class="wgc-back wgm-back" type="button" data-act="back"><i class="fa-solid fa-arrow-left-long"></i>返回</button>' +
            '<div class="wgm-name">' + _esc(w.name) + '</div>';
        // 返回、步驟列、繼續跟片頭同一套：掛上 wgc-in 才浮出來
        requestAnimationFrame(() => requestAnimationFrame(() => { if (_curDetailId === w.id) _winEl?.classList.add('wgc-in'); }));
        b.querySelector('[data-act="back"]').addEventListener('click', () => { _bmOff(); _renderList(); });
        const BM = win.BLOCK_MAP || window.BLOCK_MAP;
        if (!data || !BM) { b.querySelector('.wgm-stage').innerHTML = '<div class="bm-empty">這本書還沒寫地方，畫不出地圖</div>'; return; }
        _bm = BM.mount(b.querySelector('.wgm-stage'), data, {
            atLabel: data.inside ? '妳在這裡' : data.paused ? '上次離開的地方' : '出發地',
            pickLabel: '',
            onClear(names) { _fogAdd(w, { shown: names }); },
        });
    }
    // 外面叫的：打開世界門、直接停在這本書的地圖（沒給 id＝現在人在的那本）
    async function openBookMap(id) {
        const wid = id || await _getCurrentId();
        const w = wid ? await _worldById(wid) : null;
        if (!w || !w.book) { _toast('只有書裡的世界有地圖'); return false; }
        if (!_winEl) await openGate();
        await _renderBookMap(w, {});
        return true;
    }

    // 面板那塊是純文字容器(white-space:pre-wrap),markdown 不會被渲染——**世界名** 的星號就這樣露在臉上。
    // 而且條目開頭那幾行是寫給主持AI的題材規範,玩家看了沒意義,還先吃掉一半篇幅,截到 600 字還沒進正題。
    // 所以先砍頁首、再把記號剝乾淨,剩下的篇幅才都是世界本身。
    function _plainPreview(t, n) {
        const s = String(t == null ? '' : t)
            .replace(/^#\s*視差世界檔案[\s\S]*?\n\n/, '')     // 給主持AI的頁首(舊世界的條目才有)
            .replace(/^\s*#{1,6}\s*/gm, '')                   // 標題記號
            .replace(/\*\*([^*]+)\*\*/g, '$1')                // 粗體
            .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1$2')        // 斜體
            .replace(/^\s*[-–—•]\s+/gm, '・')                  // 條列符號
            .replace(/[ \t]+$/gm, '')
            .replace(/\n{3,}/g, '\n\n').trim();
        return s.length > n ? s.slice(0, n) + '…' : s;
    }
    // 面板上方已經有世界名、一句話概念與風格標籤,預覽再抄一遍沒意義;整份世界檔案本來就會進世界書,
    // 玩家在這裡要知道的只有「這個世界的規矩是什麼」,不是先被劇透一輪。所以只取核心法則那一段。
    function _corePreview(t) {
        const s = _plainPreview(t, 1e6);
        const i = s.search(/核心法則/);
        if (i < 0) return _plainPreview(t, 220);
        // 標題行(核心法則——某某:)有時自己就帶內容、有時內容在下一段,兩種都要收
        const seg = (s.slice(i).replace(/^核心法則[^\n:：]*[:：]?[ \t]*/, '').replace(/^\n+/, '')
            .split(/\n\s*\n/).filter(x => x.trim())[0] || '').trim();
        if (!seg) return _plainPreview(t, 220);
        return seg.length > 220 ? seg.slice(0, 220) + '…' : seg;
    }
    // ── 🎭 旅人的視差外觀（sprite 欄）回傳給酒館 ──
    //   sprite 是召集旅人時就產好的英文外觀關鍵詞(髮色髮型/瞳色/年齡體型/服裝配件)，本來只餵給大廳小人生圖，
    //   主持AI 完全收不到 → 每次進世界都自己重新編一個人，同一個旅人在大廳跟在 VN 裡長得不是同一張臉。
    //   兩層寫清楚：不變的是「這個人」(髮色髮型/瞳色/年齡/體型)，會變的是種族形態(指令0的身體改造)與服裝(本世界的民族/職業)。
    function _lookBlock(list) {
        const look = (list || []).filter(t => t && t.sprite)
            .map(t => '- ' + t.name + ':' + t.sprite).join('\n');
        if (!look) return '';
        return '\n\n## 旅人的視差原樣(外觀基準)\n' + look + '\n' +
            '這是他們在視差系統(純白大廳)的本人樣貌,是跨世界固定的。描寫他們、或輸出 [Avatar] 那行時:\n' +
            '- 髮色髮型、瞳色、年齡檔、體型必須照這串,不可另編一個人。\n' +
            '- 種族形態寫他們被這個世界的法則改造之後的樣子(不是原本的人類身體)。\n' +
            '- 服裝依這個世界的民族與職業改寫,不必照抄視差那套便服。';
    }
    // 🚨玩家指定的身分一定要寫進條目:開場指令只是一則聊天訊息,聊個幾輪就被擠出上下文,
    //   主持AI 就會慢慢把玩家寫回它自己想的那個版本。條目是常駐的,每一輪都看得到。
    function _pcBlock(w) {
        const s = String(w.pc || '').trim();
        if (!s) return '';
        return '\n\n## 玩家在這個世界的身分(玩家指定,不可更動)\n' + s + '\n' +
            '描寫玩家、或輸出 [Avatar] 那行時一律照這個寫:種族形態、能力路線與外觀都不可以換成別的版本。' +
            '與這個世界的法則看起來衝突時,用這個世界自己的說法讓它成立,不要改掉它。';
    }
    // 招募那場談得怎麼樣，帶進劇情：in 真心同行、ok 先走一段還在觀望；沒談過（舊資料、組隊卡入隊）不寫
    const _bondNote = (t) => t.bond === 'in' ? ';答應同行是真心的,跟玩家談得來' : t.bond === 'ok' ? ';只答應先一起走一段,還在觀望玩家是什麼樣的人' : '';
    function _entryContent(w, entryText) {
        // 🚨只寫「真的入隊」的旅人：條目是持久的、隊伍是每趟都可能不同的,兩者本來就不同層。
        //   寫進全部候選的話,玩家單人進去時主持AI仍收到四份旅人檔案→沒招募的人自己走進劇情;
        //   留在大廳的人的弱點/翻臉條件也等於白白劇透。隊伍在按下 DIVE 那刻定案(之後就清場),
        //   所以 _dive 會在注入開場指令前重寫一次條目。
        // 旅人區塊帶上目標/弱點/翻臉條件——這是給主持AI看的底牌,玩家在身分卡上看不到這幾欄
        const recruitedAll = (w.travelers || []).filter(t => t && t.recruited && !t.gone);
        const recruited = recruitedAll.filter(t => !t.home);
        const home = recruitedAll.filter(t => t.home);
        const trav = recruited
            .map(t => '- ' + t.name + '(' + t.job + '):' + t.persona + ' ' + t.origin +
            (t.skill ? ';擅長' + t.skill : '') + (t.fit ? ';與這個世界的關係:' + t.fit : '') +
            (t.goal ? ';個人目標:' + t.goal : '') + (t.weakness ? ';弱點:' + t.weakness : '') +
            (t.clash ? ';容易起衝突於:' + t.clash : '') + (t.breakup ? ';離隊或翻臉的條件:' + t.breakup : '') +
            (t.hook ? ';跟這個世界可能的岔路或結局的牽連:' + t.hook : '') + _bondNote(t)).join('\n');
        // 🚨旅人的「演法」要寫在條目(每一輪都看得到),不能只靠開場指令那一段——
        //   幾百輪後開場早淡出上下文,主持AI就滑回「隊友=主角衛星」的預設:
        //   幹什麼都以玩家目標為準、全員永遠黏在一起、分歧自動被抹平(實測回報)。
        const travRules = trav
            ? '\n### 旅人的演法(每一輪都適用)\n' +
              '- 每位旅人照自己的人設與個人目標行動;人設優先於劇情方便,個性會讓事情變麻煩就讓它麻煩。\n' +
              '- 玩家的目標不是他們的目標:出手幫忙要有他自己的理由(交情、利益、順路、好奇),沒有理由就不動。\n' +
              '- 隊伍不必黏在一起:可以分頭去辦自己的事、缺席幾場、之後再會合;隔一陣子就讓某位旅人的個人目標真的往前一步,與玩家路線無關、甚至相撞都可以。\n' +
              '- 意見不合就讓它不合:拒絕、唱反調、各走各的都是正常選項,不要替他們改立場來讓劇情變順。\n'
            : '';
        // 🏠 玩家從奧瑞亞帶進來的熟人：跟陌生旅人是完全不同的兩種人，混在同一區寫，
        //   主持AI 會把熟人也當成大廳剛湊在一起的陌生人，從頭建立關係、寫成初次見面。
        //   視差模式不掛人物核心（認知隔離），所以他們的檔案只有這裡有，必須整份帶著走。
        const homeBlock = home.length
            ? '\n\n## 你從奧瑞亞帶來的人(玩家的熟人,不是本世界NPC,也不是大廳招募的陌生旅人)\n' +
              home.map(t => '### ' + t.name + '\n' + (t.dossier || t.persona || '') +
                  (t.bring ? '\n這趟同行的理由:' + t.bring : '')).join('\n\n') +
              '\n\n### 熟人的演法(每一輪都適用)\n' +
              '- 他們跟玩家有既定的過去與關係,不是初次見面:稱呼、講話方式、態度、彼此的心結一律照上面的檔案,不要重新自我介紹、不要重新建立關係。\n' +
              '- 上面沒寫到的異世界細節可以補,但不可以改掉他既有的性格、立場、能力與人際關係;檔案與這個世界的常識衝突時,改寫的是這個世界怎麼稱呼他,不是改掉他。\n' +
              '- 他們同樣在抵達時被這個世界的法則改造成能在這裡生存的形態,但為人不變。\n' +
              '- 熟人不是玩家的部下:交情深不等於服從,該吐槽就吐槽、該有自己的事要辦就去辦,意見不合照樣不合。\n'
            : '';
        // 📚 書的原文自己有標題和一句話，不再套一層；後面接「現在在哪」
        const head = w.book ? '' : '# 視差世界檔案:' + w.name + '\n' +
            '一句話:' + w.concept + '(' + (w.genre ? '題材:' + w.genre + ' ' : '') + '風格:' + w.style + ')\n' +
            (w.genre ? '本世界的一切描寫都必須維持在「' + w.genre + '」的題材裡,不得混入不屬於此題材的科技或現代說法。\n' : '') +
            (w.twist ? '核心法則:' + w.twist + '\n' : '') + '\n';
        const night = w.night ? '\n\n## 夜間部\n這是成人向的故事。親密情節只限明確成年的角色，尊重彼此的意願和界線，給玩家決定如何回應的空間。' : '';
        return head + entryText + night + (w.book ? _placeBlock(w) + _cardsBlock(w) : '') +
            (trav ? '\n\n## 這趟同行的旅人(視差玩家,非本世界NPC)\n' + trav + '\n' + travRules : '') +
            homeBlock +
            _lookBlock(recruited) + _pcBlock(w) + _achvBlock(w) + _planBlock(w);
    }
    const _ENDING_KIND = { good: '好', bad: '壞', surprise: '意外', twist: '意外' };
    // 🌳 每個岔路、結局一個代號(岔路 N1…、結局 E1…),照企劃裡的順序推,不另外存——跟成就代號同一招:
    //   主持AI 在劇本裡寫 [Branch|代號]／[Ending|代號],程式靠代號認是哪一個(繁簡、改寫都不影響),
    //   畫岔路圖、跳結局卡。10-29 定:像遊戲結束跳 BRANCH 那種,開過的解鎖、沒開的鎖著。
    function _planBlock(w) {
        const p = _planOf(w, true);
        if (!p || !((p.nodes || []).length || (p.endings || []).length)) return '';
        if (logOn()) return _logBlock(w);   // 🎬 場記表開著：主持AI 不拿整份企劃（11-18）
        const hit = w.planHit || {};
        const T = _planTree(w);
        const done = T.nodes.concat(T.endings).filter(x => hit[x.code]).map(x => x.code + ' ' + x.name);
        const ended = T.endings.filter(e => hit[e.code]).map(e => e.name);
        return '\n\n## 這個世界事先規劃的岔路與可能結局(SN 白板企劃,給主持AI的導演參考,玩家看不到)\n' +
            '以下是可能性,不是劇本:\n' +
            '- 走到哪個岔路由玩家的行動決定;岔路裡寫的做法只是舉例,玩家用別的辦法也算數。玩家沒碰到的岔路可以永遠不發生,不要為了讓它發生去製造巧合。\n' +
            '- 結局不只這幾個:玩家走出清單以外的路就照著演,不要拉回清單裡,也不要把劇情推向任何一個結局。\n' +
            '- 壞的結局與失敗是真的可以發生的,不要在最後一刻替玩家救回來。\n' +
            '- 玩家什麼都不碰、只在這裡過日子也可以。\n' +
            '- 祕密等條件到了才揭露:在那之前旁白不提,知情的角色也不會自己說出來。\n' +
            '### 岔路\n' + (p.nodes || []).map((n, i) => '- ' + (n.code || 'N' + (i + 1)) + ' ' + n.name + (n.when ? '(什麼情況下會碰到:' + n.when + ')' : '') + ':' + n.content).join('\n') +
            '\n### 可能的結局\n' + (p.endings || []).map((e, i) => '- ' + (e.code || 'E' + (i + 1)) + ' ' + e.name + (_ENDING_KIND[e.kind] ? '(' + _ENDING_KIND[e.kind] + ')' : '') + ':' + e.content).join('\n') +
            (p.secret ? '\n### 祕密與真相\n' + p.secret : '') +
            // 🚨標記只記「已經發生的事」:寫成「走到時要標」它會為了標而把劇情推過去,跟上面「不要推向任何結局」打架
            '\n### 岔路與結局的標記(程式靠它畫岔路圖給玩家看)\n' +
            '- 上面每個岔路、結局前面那個 N 或 E 開頭的編號是它的代號。\n' +
            '- 某個岔路的局面在這一章真的發生了(玩家碰上了「什麼情況下會碰到」寫的那個情況;以那個情況為準,不必等岔路名字講的事演完),就在發生的那一句後面單獨寫一行 [Branch|代號]。\n' +
            '- 某個結局在這一章真的成了定局(已經發生、收不回來,不是快要發生),就在定局的那一句後面單獨寫一行 [Ending|代號]。玩家用別的辦法走到同樣的結果,也算這個結局。結局之後玩家可能繼續留在這個世界,故事照常往下寫。\n' +
            '- 只標已經發生的,同一個代號只標一次;沒發生就不標,不要為了能標而讓它發生。走出清單以外的路不用標。標記那一行不會被當成劇情顯示。\n' +
            (done.length ? '- 已經標過的(不要再標):' + done.join('、') + '\n' : '') +
            _endedBlock(ended);
    }
    // 企劃 → 有代號的岔路圖:{ nodes:[{code,name,when,after:[代號]}], endings:[{code,name,kind,from:[代號]}], linked, hit }
    //   after/from 是白板寫的名字,這裡換成代號;寫錯名字的丟掉。
    //   岔路一條都沒接上＝接在開頭;結局一條都沒接上＝接在最底層那幾個岔路(沒有別的岔路接在它後面的)。
    //   linked＝這份企劃有沒有連線(10-29 以前寫的企劃沒有,第一次打開岔路圖時 fillPlanLinks 叫模型補一次)
    function _planTree(w, all) {
        const p = _planOf(w, false, all);
        if (!p || !((p.nodes || []).length || (p.endings || []).length)) return null;
        const nodes = (p.nodes || []).map((n, i) => ({ code: n.code || 'N' + (i + 1), name: String(n.name || ''), when: String(n.when || ''), _raw: n.after }));
        const byKey = {};
        nodes.forEach(n => { byKey[_achvKey(n.name)] = n.code; });
        const look = (l, self) => Array.from(new Set((Array.isArray(l) ? l : []).map(x => byKey[_achvKey(x)]).filter(c => c && c !== self)));
        nodes.forEach(n => { n.after = look(n._raw, n.code); delete n._raw; });
        const parents = new Set();
        nodes.forEach(n => n.after.forEach(c => parents.add(c)));
        const leaves = nodes.filter(n => !parents.has(n.code)).map(n => n.code);
        const endings = (p.endings || []).map((e, i) => {
            const from = look(e.from);
            return { code: e.code || 'E' + (i + 1), name: String(e.name || ''), kind: _ENDING_KIND[e.kind] ? (e.kind === 'twist' ? 'surprise' : e.kind) : '', from: from.length ? from : leaves.slice() };
        });
        const linked = !!p.linksFilled || (p.nodes || []).some(n => Array.isArray(n.after)) || (p.endings || []).some(e => Array.isArray(e.from));
        // backfill＝岔路標記出來之前就在玩的世界，前面走過的還沒補亮（第一次打開岔路圖時 backfillPlan 叫副模型讀前面的章節補一次）
        // toured＝哪幾格已經在岔路圖導覽裡解鎖演過（vn_end_show 演完記 markPlanToured；沒演過的下次打開岔路圖會演）
        return { nodes, endings, linked, backfill: w.planBackfill !== 'done', hit: Object.assign({}, w.planHit || {}), toured: Object.assign({}, w.planToured || {}) };
    }
    // 現在這個世界的岔路圖,放在手邊給播放器同步查:播到 [Ending|E1] 那一刻要當場跳卡,
    //   等資料庫回來的那幾毫秒玩家點一下就會把下一句先播掉(syncTheme 會叫 _setPlanNow,時機剛好是換世界那幾個)
    let _planNow = null;   // { id, name, tree, all }（all＝書的整本，代號在這個地方找不到時用）
    function _setPlanNow(w) {
        const T = w ? _planTree(w) : null;
        const A = (w && w.book) ? _planTree(w, true) : null;
        _planNow = (T || A) ? { id: w.id, name: String(w.name || ''), tree: T || A, all: A } : null;
    }
    function _planProgress(T, plus) {
        const has = c => !!T.hit[c] || c === plus;
        return { nodesHit: T.nodes.filter(n => has(n.code)).length, nodesTotal: T.nodes.length,
                 endingsHit: T.endings.filter(e => has(e.code)).length, endingsTotal: T.endings.length };
    }
    // 播放器播到 [Branch|N2]／[Ending|E1]:回這一個是誰(問不到回 null,播放器照常往下播)
    function planCodeNow(code) {
        const c = String(code || '').trim().toUpperCase();
        if (!_planNow || !/^[NE]\d{1,2}$/.test(c)) return null;
        let T = _planNow.tree;
        let x = (c[0] === 'N' ? T.nodes : T.endings).find(y => y.code === c);
        if (!x && _planNow.all) { T = _planNow.all; x = (c[0] === 'N' ? T.nodes : T.endings).find(y => y.code === c); }
        if (!x) return null;
        const h = T.hit[c] || {};
        return Object.assign({ code: c, type: c[0] === 'N' ? 'node' : 'ending', name: x.name, kind: x.kind || '', world: _planNow.name,
            ch: h.ch || 0, shown: !!h.shown }, _planProgress(T, c));
    }
    // 結局卡跳過了:記下來,重看舊章、重新生成同一章都不再跳。整章掃完的帳還沒進來(沒有章數)就自己數一次,岔路圖才寫得出第幾章
    async function markEndingShown(code) {
        const c = String(code || '').trim().toUpperCase();
        if (!_planNow) return;
        const id = _planNow.id;
        const cur = (await _worldById(id)) || {};
        const ch = ((cur.planHit || {})[c] || {}).ch ? 0 : await chapterNow();
        const w = await _worldById(id);   // 數章數那段期間整章掃描可能剛存過,重讀再寫
        if (!w) return;
        w.planHit = Object.assign({}, w.planHit || {});
        w.planHit[c] = Object.assign({ at: Date.now() }, ch ? { ch } : {}, w.planHit[c] || {}, { shown: true });
        await _saveWorld(w, ['planHit']);
        _setPlanNow(w);
    }
    // 現在播的這一章是第幾章(跟 _chapterNo 同一套數法;結局片尾只在最新那章跳,所以取最後一章)。數不出來回 0
    async function chapterNow() {
        try {
            if (_pwa()) {
                const db = _db();
                if (!db || !db.getAllVnChapters) return 0;
                const sid = _cid();
                return (await db.getAllVnChapters()).filter(c => c && c.storyId === sid).length;
            }
            const R = win.VN_READER || window.VN_READER;
            const msgs = (R && R.fetchFullChat) ? await R.fetchFullChat() : null;
            return Array.isArray(msgs) ? msgs.filter(m => m && !m.is_user).length : 0;
        } catch (e) { return 0; }
    }
    // 掃這一章:[Branch|代號]、[Ending|代號] 記進 planHit(第一次碰到的時間、第幾章)。跟成就同一個掛勾(_initLaunchHook)
    async function _scanPlan(text, pwaChapterId) {
        const s = String(text || '');
        if (!/\[(?:Branch|Ending)\|/i.test(s)) return;
        const id = await _getCurrentId();
        if (!id) return;
        const w = await _worldById(id);
        const T = _planTree(w, true);   // 書：整本的代號都認（這一章寫完時人可能已經走到下一個地方）
        if (!T) return;
        const codes = new Set(T.nodes.concat(T.endings).map(x => x.code));
        const re = /\[(?:Branch|Ending)\|\s*([NEne]\d{1,2})\s*(?:\|[^\]\n]*)?\]/g;
        const got = [];
        let m;
        while ((m = re.exec(s))) { const c = m[1].toUpperCase(); if (codes.has(c) && got.indexOf(c) < 0) got.push(c); }
        const need = got.filter(c => !(T.hit[c] && T.hit[c].ch));   // 第一次碰到的才記;播放器先記了(還沒有章數)的補上章數
        if (!need.length) return;
        const ch = await _chapterNo(s, pwaChapterId);
        const fresh = (await _worldById(id)) || w;
        const hit = Object.assign({}, fresh.planHit || {});
        need.forEach(c => { hit[c] = Object.assign({ at: Date.now() }, hit[c] || {}, ch ? { ch } : {}); });
        fresh.planHit = hit;
        await _saveWorld(fresh, ['planHit']);
        if (_planNow && _planNow.id === id) _setPlanNow(fresh);
        console.log('[Worldgate③] 🌳「' + fresh.name + '」走到 ' + need.join('、') + (ch ? '(第 ' + ch + ' 章)' : ''));
        // 條目裡「已經標過的」跟著更新(網頁版不落地,組提示詞時現組,不用寫)
        if (!_pwa() && fresh.entryText) { try { await _writeEntry(fresh, fresh.entryText); } catch (e) {} }
    }
    // 第幾章:酒館＝這個聊天室裡第幾則模型回覆(章節面板也是這樣數);網頁版＝這段故事的第幾章。數不出來回 0(畫面改寫日期)
    async function _chapterNo(text, pwaChapterId) {
        try {
            if (_pwa()) {
                const db = _db();
                if (!pwaChapterId || !db || !db.getAllVnChapters) return 0;
                const sid = _cid();
                const list = (await db.getAllVnChapters()).filter(c => c && c.storyId === sid).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
                const i = list.findIndex(c => c.id === pwaChapterId);
                return i >= 0 ? i + 1 : 0;
            }
            const R = win.VN_READER || window.VN_READER;
            const msgs = (R && R.fetchFullChat) ? await R.fetchFullChat() : null;
            if (!Array.isArray(msgs) || !msgs.length) return 0;
            const tag = (String(text).match(/\[(?:Branch|Ending)\|[^\]\n]*\]/i) || [''])[0];
            let n = 0, at = 0;
            msgs.forEach(m => {
                if (!m || m.is_user) return;
                n++;
                if (tag && String(m.mes || m.message || '').indexOf(tag) >= 0) at = n;
            });
            return at;
        } catch (e) { return 0; }
    }
    // 10-29 以前的企劃沒有「接在誰後面」:第一次打開岔路圖時叫一次副模型補線,補好存回世界(之後不再叫)。
    //   叫不成就照沒有線的樣子畫(全部接在開頭),這次開著的期間不再重試(一按就燒一次錢不划算)
    let _linkTry = {};
    async function fillPlanLinks() {
        const id = await _getCurrentId();
        const w = id ? await _worldById(id) : null;
        const T = _planTree(w);
        if (!T) return null;
        if (T.linked || _linkTry[id]) return T;
        _linkTry[id] = true;
        const p = w.plan;
        const prompt =
            '下面是一個故事世界事先規劃的岔路(劇情可能走到的局面)和可能的結局。替它們畫一張岔路圖:\n' +
            '- 每個岔路接在哪個岔路後面:要先經過哪個岔路才會碰到它,就寫那個岔路;玩家一進這個世界就可能碰到的,after 寫空陣列。至少要有一個岔路的 after 是空陣列。\n' +
            '- 每個結局從哪幾個岔路走到。\n' +
            '名字一字不差照抄下面寫的。只回傳純 JSON:\n' +
            '{"nodes":[{"name":"{岔路名}","after":["{岔路名}"]}],"endings":[{"name":"{結局名}","from":["{岔路名}"]}]}\n' +
            '【岔路】\n' + (p.nodes || []).map(n => '- ' + n.name + (n.when ? '(什麼情況下會碰到:' + n.when + ')' : '') + ':' + n.content).join('\n') +
            '\n【可能的結局】\n' + (p.endings || []).map(e => '- ' + e.name + (_ENDING_KIND[e.kind] ? '(' + _ENDING_KIND[e.kind] + ')' : '') + ':' + e.content).join('\n') +
            '\n語言:繁體中文。';
        const r = await _callAI(prompt, '世界門補岔路圖', 'worldgate_plan_links', false, false, true);
        if (!r || !Array.isArray(r.nodes)) { console.warn('[Worldgate③] 岔路圖的線沒補成,照順序排'); return T; }
        const fresh = await _worldById(id);
        if (!fresh || !fresh.plan) return T;
        const key = s => _achvKey(s);
        const pick = (arr, name) => (arr || []).find(x => x && key(x.name) === key(name));
        fresh.plan = Object.assign({}, fresh.plan, {
            nodes: (fresh.plan.nodes || []).map(n => { const g = pick(r.nodes, n.name); return Object.assign({}, n, { after: (g && Array.isArray(g.after)) ? g.after.map(String) : [] }); }),
            endings: (fresh.plan.endings || []).map(e => { const g = pick(r.endings, e.name); return (g && Array.isArray(g.from)) ? Object.assign({}, e, { from: g.from.map(String) }) : e; }),
            linksFilled: true,
        });
        await _saveWorld(fresh, ['plan']);
        if (_planNow && _planNow.id === id) _setPlanNow(fresh);
        console.log('[Worldgate③] 🌳「' + fresh.name + '」的岔路圖補好線了');
        return _planTree(fresh);
    }
    // ═══ 🎬 場記表（11-18）═══════════════════════════════════════════════════════════
    // 克語問「導演手上有沒有正文拿不到的東西」：以前 SN 企劃整份（岔路內容、結局、祕密）每輪寫進條目交給主持AI，
    //   它握著整份劇本（劇透、為了走到結局硬推都從這來），岔路、結局也是它自己標。
    //   場記表開著（預設開，設置 → 劇情 → 導演可關）：
    //   ① 條目只給主持AI「已經發生過的局面、祕密（知情的人知道、時機未到不說）、這一幕不能提、下一幕方向（只送一次）」（_logBlock）。
    //   ② 每輪記狀態那一通便宜模型順便判岔路：near＝碰到那個情況、done＝做了選擇（兩段都記）、endings＝結局成定局
    //      （logAddendum／logCommit，state_runtime 的 extractOnce 搭便車）。done 由程式把 [Branch|代號] 寫回正文那一段後面，
    //      岔路圖、播到時的小卡照舊（_scanPlan 收帳）；near 只記在場記表，給程式和大模型看。
    //   ③ 結局一律先叫大模型確認才寫 [Ending|代號]（11-18 拿舊章考過，便宜模型和 Jev 判結局都不可靠）。
    //   ④ 大模型（「哪件事走哪個模型」的導演模式那列）只在四種時候想下一步：開門第一章、換場、連兩章脫稿、卡住
    //      （卡住幾章照導演頁的「劇情推進力道」：輕 5、平常 3、積極 2），回一兩句方向＋這一幕不能提＋偏向哪個結局。
    // 存在世界檔案 w.log：{ near:{代號:{at}}, stall, off, place, started, chapters, hint:{next,forbid,lean,why,at,used} }
    const LOG_KEY = 'aurelia_scene_log';
    const LOG_STALL = { soft: 5, normal: 3, bold: 2 };
    function logOn() { try { return localStorage.getItem(LOG_KEY) !== '0'; } catch (e) { return true; } }
    async function setLogOn(on) {
        const A = win.AUI || window.AUI;
        const ok = A && A.lsSet ? A.lsSet(LOG_KEY, on ? '1' : '0', '世界門場記表的開關') : false;
        // 條目跟著換寫法（網頁版組提示詞時現組，不用寫）
        try { const id = await _getCurrentId(); const w = id ? await _worldById(id) : null; if (ok && w && w.entryText && !_pwa()) await _writeEntry(w, w.entryText); } catch (e) {}
        return ok;
    }
    function _logOf(w) {
        const l = (w && w.log) || {};
        return { near: Object.assign({}, l.near || {}), stall: l.stall | 0, off: l.off | 0, place: String(l.place || ''), started: !!l.started, chapters: l.chapters | 0, hint: l.hint || null, lastKey: String(l.lastKey || '') };
    }
    // 企劃全文（只給便宜模型和大模型，不進條目）
    function _planFull(w) {
        const p = _planOf(w, true) || {};
        return {
            nodes: (p.nodes || []).map((n, i) => ({ code: n.code || 'N' + (i + 1), name: String(n.name || ''), when: String(n.when || ''), content: String(n.content || '') })),
            endings: (p.endings || []).map((e, i) => ({ code: e.code || 'E' + (i + 1), name: String(e.name || ''), kind: _ENDING_KIND[e.kind] || '', content: String(e.content || '') })),
            secret: String(p.secret || ''),
        };
    }
    // 結局之後：11-18 晚改成「結局只算這件事」。
    //   以前（10-31）寫「這個世界的冒險已經結束,可以撤離了」＋防沉迷式提示——把企劃那一件事的結局當成整個世界的結局，
    //   事件一收世界就空了（Muse 那份六世界總表看下來：很多世界門的故事偏向事件門）。
    //   定的方向是世界→地方→角色卡三層，一張卡的事收了只是這段結束；這裡先做這一步：世界照轉、不提醒撤離、走不走由玩家。
    //   還是擋「世界主動找上門的新主線」（同等級的新危機、續集）；玩家自己要去找事做照演（不照猜的鎖玩家的選項）。
    function _endedBlock(ended) {
        if (!ended.length) return '';
        return '\n### 這件事收了(已經走到結局「' + ended.join('」「') + '」)\n' +
            '- 上面規劃的這條線已經有了結局,只是這一件事結束,不是這個世界結束。它的後果留在世界裡:人記得、地方變了、規矩可能因此鬆動或更緊,往後的劇情照這個後果寫。\n' +
            '- 這條線不要再推、不要重開、不要寫它的續集;剩下沒走到的岔路不會再發生。\n' +
            '- 世界照常在轉:這裡的人照常過日子、做生意、吵架、往來;世界檔案裡這個世界自己在轉的事照常在背景發生,玩家碰了才展開,不碰也沒事。\n' +
            '- 不要替玩家安排下一件大事,也不要硬造跟這件事同等級的新危機或新委託;玩家自己去找事做,就照玩家的意思演。\n' +
            '- 玩家想留下來過日子、想去這個世界的別的地方、想撤離回奧瑞亞,都由玩家自己決定,不用提醒玩家撤離。\n';
    }
    // ① 條目裡給主持AI的那段（場記表開著時取代 _planBlock 的整份企劃）
    function _logBlock(w) {
        const P = _planFull(w), hit = w.planHit || {}, L = _logOf(w);
        const done = P.nodes.filter(n => hit[n.code]).map(n => n.name);
        const ended = P.endings.filter(e => hit[e.code]).map(e => e.name);
        const H = L.hint || {};
        const forbid = (Array.isArray(H.forbid) ? H.forbid : []).map(x => String(x || '').trim()).filter(Boolean);
        return '\n\n## 這個世界的場記(給主持AI,玩家看不到)\n' +
            '- 故事往哪走由玩家的行動決定;世界照自己的規則運作,不要為了讓某件事發生去製造巧合,也不要把劇情推向哪個方向。\n' +
            '- 壞的結果和失敗是真的可以發生的,不要在最後一刻替玩家救回來。玩家什麼都不碰、只在這裡過日子也可以。\n' +
            (done.length ? '- 已經發生過的局面:' + done.join('、') + '\n' : '') +
            (P.secret ? '### 祕密與真相(知情的角色心裡知道;時機未到,旁白不提,知情的人也不會自己說出來)\n' + P.secret + '\n' : '') +
            // 走到結局後這條線收了：監製留下的「不能提」「下一幕方向」是在推這條線的，不再帶
            (forbid.length && !ended.length ? '### 這一幕不能提(還不是揭開的時候)\n' + forbid.map(x => '- ' + x).join('\n') + '\n' : '') +
            (H.next && !H.used && !ended.length ? '### 下一幕可以往這裡走(只是選項;玩家走別的路就照玩家的)\n' + String(H.next).trim() + '\n' : '') +
            _endedBlock(ended);
    }
    // 這一章最後一個 [Bg|季節|時段_地點|…] 的地點：換了就算換場
    function _placeOf(text) {
        const all = String(text || '').match(/\[Bg\|[^|\]]*\|([^|\]]*)/g) || [];
        if (!all.length) return '';
        const m = all[all.length - 1].match(/\[Bg\|[^|\]]*\|([^|\]]*)/);
        const s = String((m && m[1]) || '').trim();
        return (s.indexOf('_') >= 0 ? s.slice(s.indexOf('_') + 1) : s).trim();
    }
    // 現在這個聊天室在一個有企劃、這件事還沒走到結局的世界裡？→ 那個世界
    //   走到任何一個結局＝這件事收了（11-18 晚）：不再判岔路、不再叫監製想下一步，不然它會照剩下的岔路把這條線又推起來
    async function _logWorld() {
        if (!logOn()) return null;
        const id = await _getCurrentId();
        const w = id ? await _worldById(id) : null;
        if (!w || !_planTree(w) || (w.book && !_planOf(w, true))) return null;
        const P = _planFull(w), hit = w.planHit || {};
        if (P.endings.some(e => hit[e.code])) return null;
        if (!P.nodes.some(n => !hit[n.code]) && !P.endings.length) return null;
        return w;
    }
    async function logWanted() { try { return !!(await _logWorld()); } catch (e) { return false; } }
    // ② 掛在記狀態那一通後面的指令。paras＝這一章的段落（跟插圖同一套切法）；opts.numbered＝上面插圖那段已經印過編號段落
    async function logAddendum(paras, opts) {
        const w = await _logWorld();
        if (!w || !Array.isArray(paras) || !paras.length) return null;
        const P = _planFull(w), hit = w.planHit || {}, L = _logOf(w);
        const left = P.nodes.filter(n => !hit[n.code]);
        const leftE = P.endings.filter(e => !hit[e.code]);
        const near = left.filter(n => L.near[n.code]).map(n => n.code + ' ' + n.name);
        const block = '\n\n═══ 額外任務:世界門場記(跟上面要求的一起輸出,放在同一個 JSON 的 "plan_log" 欄) ═══\n' +
            '這個世界事先規劃了幾個岔路和可能的結局(玩家和寫劇情的 AI 都看不到)。只看「這一章」,判斷:\n' +
            '- near:某個岔路「什麼情況下會碰到」寫的那個情況,在這一章出現了(玩家碰上了就算,還沒做決定也算)。\n' +
            '- done:玩家在某個岔路上已經做了選擇或行動,那個局面已經往某個方向走了。同一個岔路可以同時列在 near 和 done。\n' +
            '- endings:某個結局在這一章已經發生、收不回來(快要發生、可能發生都不算)。\n' +
            '- off:這一章玩家做的事跟下面每一個岔路都扯不上關係,填 true;有關係填 false。\n' +
            '- 「已經靠近」的不要再列進 near。沒發生就不要列,寧可漏也不要猜。after_paragraph 填它發生在第幾段之後。\n' +
            '格式:"plan_log":{"near":[{"code":"岔路代號","after_paragraph":段落編號}],"done":[{"code":"岔路代號","after_paragraph":段落編號}],"endings":[{"code":"結局代號","after_paragraph":段落編號}],"off":false}\n' +
            '【岔路】\n' + (left.length ? left.map(n => n.code + ' ' + n.name + (n.when ? '(什麼情況下會碰到:' + n.when + ')' : '') + ':' + n.content).join('\n') : '(都已經走過了)') +
            '\n【可能的結局】\n' + (leftE.length ? leftE.map(e => e.code + ' ' + e.name + ':' + e.content).join('\n') : '(都已經發生了)') +
            '\n【已經靠近】' + (near.length ? near.join('、') : '(還沒有)') +
            (opts && opts.numbered
                ? '\n【這一章】段落編號跟上面插圖那段的 [P1]、[P2]… 一樣。'
                : '\n【這一章(編號段落)】\n' + paras.map((t, i) => '[P' + (i + 1) + '] ' + t).join('\n'));
        return { block, handle: { id: w.id, paras: paras.slice() } };
    }
    // 叫模型回 JSON（task 照「哪件事走哪個模型」那張表；main＝走主模型入口）；沒回、回壞都回 null
    function _askJSON(system, user, task, main) {
        return new Promise((resolve) => {
            const api = win.OS_API || window.OS_API;
            const fn = api && (main ? api.chatMain : api.chatSecondary);
            if (typeof fn !== 'function') return resolve(null);
            let done = false;
            const timer = setTimeout(() => { if (done) return; done = true; resolve(null); }, 300000);
            try {
                fn.call(api, [{ role: 'system', content: system }, { role: 'user', content: user }], null,
                    (t) => { if (done) return; done = true; clearTimeout(timer); resolve(_extractJSON(String(t || '').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, ''))); },
                    () => { if (done) return; done = true; clearTimeout(timer); resolve(null); },
                    { task: task });
            } catch (e) { if (!done) { done = true; clearTimeout(timer); resolve(null); } }
        });
    }
    // 把 [Branch|代號]／[Ending|代號] 寫回這一章那一段後面：酒館寫回那一樓正文、網頁版寫回那一章存檔；
    //   劇情正在播這一章、還沒播到那一段的話，也插進播放器手上那份（播到時照舊跳小卡、結局卡）。寫完交給 _scanPlan 收帳
    async function _tagBack(h, items, ctx) {
        const SI = win.VN_SceneInsert || window.VN_SceneInsert;
        if (!SI || typeof SI._findAnchor !== 'function' || !items.length) return;
        const withText = items.map(x => Object.assign({}, x, { para: h.paras[(x.after | 0) - 1] || '' }));
        const put = (text) => {
            const lines = String(text || '').split('\n');
            let cEnd = lines.findIndex(l => l.indexOf('</content>') >= 0);
            if (cEnd < 0) cEnd = lines.length;
            withText.forEach(x => {
                if (String(text).indexOf(x.tag) >= 0) return;
                let i = x.para ? SI._findAnchor(lines, x.para) : -1;
                const pos = (i >= 0 && i < cEnd) ? i + 1 : cEnd;
                lines.splice(pos, 0, x.tag);
                if (pos <= cEnd) cEnd++;
            });
            return lines.join('\n');
        };
        let newText = '', chId;
        try {
            if (_pwa()) {
                const db = _db();
                if (!db || !db.getAllVnChapters || !db.saveVnChapter) return;
                const ch = (await db.getAllVnChapters()).find(c => c && String(c.id) === String(ctx.lastId));
                if (!ch) return;
                newText = put(ch.content);
                if (newText !== ch.content) { ch.content = newText; await db.saveVnChapter(ch, { silent: true }); }
                chId = ch.id;
            } else {
                const TH = win.TavernHelper;
                if (!TH || !TH.getChatMessages || !TH.setChatMessages) return;
                const msgs = await TH.getChatMessages(ctx.lastId);
                const m = msgs && msgs[0];
                if (!m || m.role === 'user' || m.is_user) return;
                const old = String(m.message || m.mes || '');
                newText = put(old);
                if (newText !== old) await TH.setChatMessages([{ message_id: m.message_id, message: newText }], { refresh: 'none' });
            }
        } catch (e) { console.warn('[Worldgate③] 場記：標記寫回失敗', e); return; }
        // 播放器手上那份：還沒播到那一段才插
        try {
            const VN = win.VN_Core || window.VN_Core;
            if (VN && Array.isArray(VN.script) && VN.script.length) {
                withText.forEach(x => {
                    if (!x.para || VN.script.some(l => typeof l === 'string' && l.indexOf(x.tag) >= 0)) return;
                    const i = SI._findAnchor(VN.script, x.para);
                    if (i < 0 || i < (VN.index | 0)) return;
                    VN.script.splice(i + 1, 0, x.tag);
                });
            }
        } catch (e) {}
        try { await _scanPlan(newText, chId); } catch (e) {}
        console.log('[Worldgate③] 🎬 場記：寫回 ' + items.map(x => x.tag).join(' '));
    }
    // ③ 結局確認：便宜模型說某個結局成了定局 → 大模型看這一章再判一次（可能換成另一個、也可能都不算）
    async function _confirmEnding(h, claimed, ctx) {
        const w = await _worldById(h.id);
        if (!w) return;
        const P = _planFull(w), hit = w.planHit || {};
        const leftE = P.endings.filter(e => !hit[e.code]);
        if (!leftE.length) return;
        const r = await _askJSON(
            '你是這個互動小說世界的監製。判斷這一章裡,有沒有哪個結局已經成了定局。\n' +
            '- 定局＝已經發生、收不回來;快要發生、可能發生都不算。\n' +
            '- 結局之間可能有重疊,選最貼近這一章實際發生的那一個;都不像就回空字串。\n' +
            '只輸出一個 JSON,前後不要任何文字:{"code":"結局代號或空字串","after_paragraph":段落編號,"why":"一句話"}',
            '【可能的結局】\n' + leftE.map(e => e.code + ' ' + e.name + ':' + e.content).join('\n') +
            '\n【已經發生過的局面】' + (P.nodes.filter(n => hit[n.code]).map(n => n.name).join('、') || '(還沒有)') +
            '\n【記帳的人覺得是】' + claimed.map(x => x.code).join('、') +
            '\n【這一章(編號段落)】\n' + h.paras.map((t, i) => '[P' + (i + 1) + '] ' + t).join('\n'),
            'director', true);
        const code = String((r && r.code) || '').trim().toUpperCase();
        if (!code || !leftE.some(e => e.code === code)) { console.log('[Worldgate③] 🎬 場記：結局 ' + claimed.map(x => x.code).join('、') + ' 大模型判定還不算' + (r && r.why ? '（' + r.why + '）' : '')); return; }
        const after = parseInt(r.after_paragraph, 10) || ((claimed.find(x => x.code === code) || claimed[0]).after | 0);
        await _tagBack(h, [{ tag: '[Ending|' + code + ']', after }], ctx);
    }
    // ④ 大模型想下一步
    const _thinkBusy = {};
    async function _think(id, why, paras) {
        if (_thinkBusy[id]) return;
        _thinkBusy[id] = true;
        try {
            const w = await _worldById(id);
            if (!w) return;
            const P = _planFull(w), hit = w.planHit || {}, L = _logOf(w);
            const tag = (c) => hit[c] ? '(已經走過)' : (L.near[c] ? '(已經碰到情況,還沒做選擇)' : '');
            let focus = '';
            try { const D = win.OS_STATE_RUNTIME && win.OS_STATE_RUNTIME.director; const f = D && D.getFocus ? D.getFocus() : null; focus = f ? String(f.text || '').trim() : ''; } catch (e) {}
            const WHY = { '開門': '玩家剛進這個世界,這是第一章。', '換場': '劇情換了地點。', '脫稿': '玩家連著兩章做的事都跟規劃的岔路扯不上關係。', '卡住': '已經連著 ' + L.stall + ' 章沒有新的局面。' };
            // 卡住（12-12 改）：以前也是「想下一幕往哪走」，監製手上只剩世界檔案裡的小事，給出來就是一件件小差事。
            //   卡住時只准兩種收法：跳過一段時間、讓眼前的事自己收尾；不給新的事、不拉回岔路。其他三種時機照舊
            const SYS_FORBID = '- 「不能提」只列這一幕寫劇情的 AI 還不該說出口的事:還沒到時機的真相、還沒碰到的岔路裡才會揭開的事。每條一句,最多五條。\n';
            const SYS_LEAN = '- lean:照目前走過的局面,最可能走向哪個結局,填代號;看不出來填空字串。\n';
            const SYS = why === '卡住'
                ? '你是這個互動小說世界的監製。你寫的東西玩家看不到;寫劇情的 AI 只會看到你給的「下一幕怎麼收」和「這一幕不能提」。\n' +
                  '這個故事已經連著幾章沒有新的局面。你不替它想下一件事:不加新的人、新的麻煩、新的請託或要玩家去辦的事,也不把玩家拉回還沒走過的岔路。\n' +
                  '只從下面兩種收法挑一種,寫成一兩句:\n' +
                  '- 跳過一段時間:眼前這段日子就這樣過去,直接寫到之後的某個時候;這段時間世界照自己的規則過了,自然變了什麼就寫什麼。\n' +
                  '- 讓眼前的事自己收尾:最近這一章正在進行、還拖著的那件事,照它自己的步調走到一個段落,該有結果就有結果,不用玩家再奔走一趟。\n' +
                  '- 最近這一章在等、在重複做差不多的事,挑跳過一段時間;有件事拖著沒了,挑讓它自己收尾。\n' +
                  '- 只寫怎麼收,不寫劇情、不寫對白,也不安排收完之後玩家要做什麼;之後要做什麼由玩家決定。\n' +
                  SYS_FORBID + SYS_LEAN +
                  '只輸出一個 JSON,前後不要任何文字:{"next":"一兩句:挑哪一種收法、怎麼收","forbid":["一句"],"lean":"結局代號或空字串"}'
                : '你是這個互動小說世界的監製。你寫的東西玩家看不到;寫劇情的 AI 只會看到你給的「下一幕方向」和「這一幕不能提」。\n' +
                  '- 只給方向,不寫劇情、不寫對白、不安排具體情節。方向是選項不是任務。\n' +
                  '- 玩家脫稿時,想的是這個世界怎麼接住玩家正在做的事,不是把玩家拉回岔路上。\n' +
                  '- 壞的結果是真的可以發生的,不要替玩家把路鋪平。\n' +
                  SYS_FORBID + SYS_LEAN +
                  '只輸出一個 JSON,前後不要任何文字:{"next":"一兩句","forbid":["一句"],"lean":"結局代號或空字串"}';
            const r = await _askJSON(
                SYS,
                '【為什麼叫你】' + (WHY[why] || why) +
                '\n【岔路】\n' + P.nodes.map(n => n.code + ' ' + n.name + tag(n.code) + (n.when ? '(什麼情況下會碰到:' + n.when + ')' : '') + ':' + n.content).join('\n') +
                '\n【可能的結局】\n' + P.endings.map(e => e.code + ' ' + e.name + (hit[e.code] ? '(已經發生)' : '') + ':' + e.content).join('\n') +
                (P.secret ? '\n【祕密與真相】\n' + P.secret : '') +
                (focus ? '\n【玩家希望這個故事多留意的方向】\n' + focus : '') +
                '\n【最近這一章】\n' + (paras || []).join('\n'),
                'director', true);
            if (!r || !String(r.next || '').trim()) { console.warn('[Worldgate③] 🎬 場記：想下一步沒回成（' + why + '）'); return; }
            const fresh = await _worldById(id);
            if (!fresh) return;
            const L2 = Object.assign({}, fresh.log || {});
            const lean = String(r.lean || '').trim().toUpperCase();
            L2.hint = { next: String(r.next).trim().slice(0, 400), forbid: (Array.isArray(r.forbid) ? r.forbid : []).map(x => String(x || '').trim().slice(0, 160)).filter(Boolean).slice(0, 5),
                lean: P.endings.some(e => e.code === lean) ? lean : '', why, at: Date.now(), used: false };
            L2.stall = 0; L2.off = 0;
            fresh.log = L2;
            await _saveWorld(fresh, ['log']);
            if (!_pwa() && fresh.entryText) { try { await _writeEntry(fresh, fresh.entryText); } catch (e) {} }
            console.log('[Worldgate③] 🎬 場記：想好下一步（' + why + '）');
        } catch (e) { console.warn('[Worldgate③] 🎬 場記：想下一步失敗', e); }
        finally { _thinkBusy[id] = false; }
    }
    // ② 收帳：記狀態那一通回來之後叫。plog＝JSON 的 plan_log；ctx＝{ lastId, floorMoved, text（這一章原文）}
    async function logCommit(h, plog, ctx) {
        if (!h || !h.id) return;
        ctx = ctx || {};
        const w = await _worldById(h.id);
        const T = w ? _planTree(w) : null;
        if (!T) return;
        const hit = w.planHit || {};
        const FL = _planFull(w);   // 書：只有這個地方、事還沒收的卡
        const codes = new Set(FL.nodes.concat(FL.endings).map(x => x.code));
        const norm = (a) => (Array.isArray(a) ? a : []).map(x => ({ code: String((x && x.code) || '').trim().toUpperCase(), after: parseInt(x && x.after_paragraph, 10) || 0 })).filter(x => codes.has(x.code));
        const p = (plog && typeof plog === 'object') ? plog : {};
        const near = norm(p.near).filter(x => x.code[0] === 'N' && !hit[x.code]);
        const done = norm(p.done).filter(x => x.code[0] === 'N' && !hit[x.code]);
        const ends = norm(p.endings).filter(x => x.code[0] === 'E' && !hit[x.code]);
        const L = _logOf(w);
        // 同一樓又判一次（重新生成、狀態面板「立即抽一次」）：照樣收岔路，但章數、卡住、脫稿不重算，也不再叫大模型
        const again = ctx.lastId != null && String((w.log || {}).lastKey || '') === String(ctx.lastId);
        L.lastKey = String(ctx.lastId == null ? '' : ctx.lastId);
        let progressed = done.length > 0 || ends.length > 0;
        near.concat(done).forEach(x => { if (!L.near[x.code]) { L.near[x.code] = { at: Date.now() }; progressed = true; } });
        if (!again) {
            L.off = (p.off === true && !progressed) ? L.off + 1 : 0;
            L.stall = progressed ? 0 : L.stall + 1;
        } else if (progressed) { L.stall = 0; L.off = 0; }
        const hintFlip = !again && !!(L.hint && L.hint.next && !L.hint.used);
        if (hintFlip) L.hint = Object.assign({}, L.hint, { used: true });   // 下一幕方向只送一次
        // 書：[Bg] 設施名寫成「地方・某處」（_placeBlock 這樣教的），換個房間不算換場，換到書裡另一個地方才算；
        //   以前整串比，站裡走動一下就叫一次監製（主模型）。認不出是哪個地方（還在路上）＝這章不算換場
        const rawPlace = _placeOf(ctx.text);
        const place = (w.book && rawPlace) ? _placeHit(w, rawPlace) : rawPlace;
        const moved = !again && !!(place && L.place && place !== L.place);
        if (place) L.place = place;
        const first = !L.started;
        L.started = true;
        if (!again) L.chapters = L.chapters + 1;
        const fresh = (await _worldById(h.id)) || w;
        fresh.log = L;
        await _saveWorld(fresh, ['log']);
        if (!ctx.floorMoved && done.length) await _tagBack(h, done.map(x => ({ tag: '[Branch|' + x.code + ']', after: x.after })), ctx);
        else if (hintFlip && !_pwa() && fresh.entryText) { try { await _writeEntry(fresh, fresh.entryText); } catch (e) {} }
        if (!ctx.floorMoved && ends.length) _confirmEnding(h, ends, ctx).catch(() => {});
        let push = 'normal';
        try { const D = win.OS_STATE_RUNTIME && win.OS_STATE_RUNTIME.director; const f = D && D.getFocus ? D.getFocus() : null; if (f && LOG_STALL[f.push]) push = f.push; } catch (e) {}
        // 岔路全走過、結局還沒定局：「卡住」「脫稿」都是拿剩下的岔路量的，沒有岔路可走時每章都會成立，
        //   之前每隔幾章就叫一次監製、監製手上只剩世界檔案的瑣事可給。這時只看結局（記帳那段照跑），不再叫監製
        const nodesLeft = FL.nodes.some(n => !hit[n.code] && !done.some(x => x.code === n.code));
        const why = again ? '' : first ? '開門' : moved ? '換場' : !nodesLeft ? '' : L.off >= 2 ? '脫稿' : L.stall >= LOG_STALL[push] ? '卡住' : '';
        if (why && !ctx.floorMoved) _think(h.id, why, h.paras).catch(() => {});
        console.log('[Worldgate③] 🎬 場記：' + fresh.name + ' 第 ' + L.chapters + ' 章' + (near.length ? ' 靠近 ' + near.map(x => x.code).join('、') : '') + (done.length ? ' 走過 ' + done.map(x => x.code).join('、') : '') + (ends.length ? ' 結局待確認 ' + ends.map(x => x.code).join('、') : '') + (why ? ' → 想下一步（' + why + '）' : '') + '（卡住 ' + L.stall + '、脫稿 ' + L.off + '）');
    }
    // 給設置頁看的場記表：平常那層只有不劇透的；author＝true 才給劇透欄
    async function logView() {
        const id = await _getCurrentId();
        const w = id ? await _worldById(id) : null;
        const T = w ? _planTree(w) : null;
        if (!T) return null;
        const P = _planFull(w), hit = w.planHit || {}, L = _logOf(w);
        const name = (c) => { const x = P.nodes.concat(P.endings).find(y => y.code === c); return x ? x.name : c; };
        const H = L.hint || null;
        return {
            world: String(w.name || ''), on: logOn(), chapters: L.chapters, stall: L.stall, off: L.off,
            done: P.nodes.filter(n => hit[n.code]).map(n => n.name),
            ended: P.endings.filter(e => hit[e.code]).map(e => e.name),
            nodesTotal: P.nodes.length,
            near: P.nodes.filter(n => L.near[n.code] && !hit[n.code]).map(n => n.name),
            hint: H ? { next: String(H.next || ''), forbid: (H.forbid || []).slice(), lean: H.lean ? name(H.lean) : '', why: String(H.why || ''), at: H.at || 0, used: !!H.used } : null,
        };
    }

    // 🌳 補亮：岔路標記是 10-29 才有的，之前就在玩的世界，前面走過的岔路舊章節裡沒有標記、圖上不會亮。
    //   補亮＝第一次打開岔路圖時叫一次副模型，讀這個聊天室進世界以後的章節，判斷哪幾個岔路、結局已經發生過、在第幾章。
    //   補過（不管有沒有找到）就記 planBackfill:'done' 不再叫；讀不到章節、模型沒回成就這次開著不重叫，下次打開再試。
    //   已經發生過的結局只亮在圖上、記成卡跳過了（舊事不跳卡）。
    let _backTry = {};
    async function backfillPlan() {
        const id = await _getCurrentId();
        const w = id ? await _worldById(id) : null;
        const T = _planTree(w);
        if (!T) return null;
        if (!T.backfill || _backTry[id]) return T;
        _backTry[id] = true;
        const chs = await _planChapters(w.name);
        if (!chs.length) { console.warn('[Worldgate③] 補亮:讀不到這個世界的章節'); return T; }
        const per = Math.max(800, Math.floor(40000 / chs.length));   // 整包壓在四萬字左右,章節太多就每章少帶一點
        const prompt =
            '下面是一個故事世界事先規劃的岔路和可能的結局,以及玩家進到這個世界以後的劇情(每章前面標了第幾章)。\n' +
            '判斷哪幾個岔路的情況已經在劇情裡真的發生過(玩家碰上了「什麼情況下會碰到」寫的那個情況),哪個結局已經真的成了定局。\n' +
            '只算劇情裡寫出來、已經發生的;快要發生、可能會發生的不算。拿不準就不要算。\n' +
            '只回傳純 JSON:{"hit":[{"code":"代號","ch":第幾章}]}——ch 寫它第一次發生在第幾章;一個都沒有就回 {"hit":[]}。\n' +
            '【岔路】\n' + T.nodes.map(n => '- ' + n.code + ' ' + n.name + (n.when ? '(什麼情況下會碰到:' + n.when + ')' : '')).join('\n') +
            '\n【可能的結局】\n' + T.endings.map(e => {
                const src = ((w.plan && w.plan.endings) || []).find(x => x && x.name === e.name);
                return '- ' + e.code + ' ' + e.name + (src && src.content ? ':' + String(src.content).slice(0, 160) : '');
            }).join('\n') +
            '\n【劇情】\n' + chs.map(c => '第' + c.ch + '章:' + c.text.slice(0, per)).join('\n\n') +
            '\n語言:繁體中文。';
        const r = await _callAI(prompt, '世界門補亮岔路', 'worldgate_backfill', false, false, true);
        if (!r || !Array.isArray(r.hit)) { console.warn('[Worldgate③] 補亮:副模型沒回成,這次先不補'); return T; }
        const fresh = await _worldById(id);
        if (!fresh) return T;
        const codes = new Set(T.nodes.concat(T.endings).map(x => x.code));
        const chSet = new Set(chs.map(c => c.ch));
        const hit = Object.assign({}, fresh.planHit || {});
        let n = 0;
        r.hit.forEach(h => {
            const c = String((h && h.code) || '').trim().toUpperCase();
            if (!codes.has(c) || hit[c]) return;
            const ch = parseInt(h.ch, 10);
            hit[c] = Object.assign({ at: Date.now(), backfill: true }, chSet.has(ch) ? { ch } : {}, c[0] === 'E' ? { shown: true } : {});
            n++;
        });
        fresh.planHit = hit;
        fresh.planBackfill = 'done';
        await _saveWorld(fresh, ['planHit', 'planBackfill']);
        if (_planNow && _planNow.id === id) _setPlanNow(fresh);
        if (n && !_pwa() && fresh.entryText) { try { await _writeEntry(fresh, fresh.entryText); } catch (e) {} }   // 條目的「已經標過的」跟著更新
        console.log('[Worldgate③] 🌳「' + fresh.name + '」補亮了 ' + n + ' 個(讀了 ' + chs.length + ' 章)');
        return _planTree(fresh);
    }
    // 這個世界的章節 → [{ch, text}]：從最後一次「進入視差世界「世界名」」那一則之後算起（之前是在奧瑞亞或別的世界）。
    //   第幾章跟 _chapterNo 同一套：酒館＝這個聊天室第幾則模型回覆，網頁版＝這段故事第幾章。劇本標籤剝成看得懂的字
    async function _planChapters(name) {
        return (await _planRawChapters(name)).map(c => ({ ch: c.ch, text: _plainChapter(c.raw) })).filter(c => c.text);
    }
    // 同上，劇本原文不剝（找插圖 [Scene|…]、說話的人 [Char|…] 要用）
    async function _planRawChapters(name) {
        const marker = '進入視差世界「' + name + '」';
        const out = [];
        try {
            if (_pwa()) {
                const db = _db();
                if (!db || !db.getAllVnChapters) return out;
                const sid = _cid();
                const list = (await db.getAllVnChapters()).filter(c => c && c.storyId === sid).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
                let from = 0;
                list.forEach((c, i) => { if (JSON.stringify(c).indexOf(marker) >= 0) from = i; });
                list.forEach((c, i) => { if (i >= from) out.push({ ch: i + 1, raw: String(c.content || '') }); });
                return out;
            }
            const R = win.VN_READER || window.VN_READER;
            const msgs = (R && R.fetchFullChat) ? await R.fetchFullChat() : null;
            if (!Array.isArray(msgs)) return out;
            let from = -1;
            msgs.forEach((m, i) => { if (m && m.is_user && String(m.mes || m.message || '').indexOf(marker) >= 0) from = i; });
            let n = 0;
            msgs.forEach((m, i) => {
                if (!m || m.is_user) return;
                n++;
                if (i > from) out.push({ ch: n, raw: String(m.mes || m.message || '') });
            });
            return out;
        } catch (e) { return out; }
    }
    // 🎬 結局片尾、岔路圖導覽要的料（vn_end_show.js）：這個世界一路上生過的插圖（第幾章）、說過話的人（說得多的排前面）。
    //   只讀已經有的，不叫模型、不生圖；插圖只給代號，圖由畫面那邊自己到相簿拿。
    async function planRecap() {
        try {
            const id = await _getCurrentId();
            const w = id ? await _worldById(id) : null;
            // 書：片尾演的是最近走到結局那張卡所在地方的岔路圖（同一章走到結局又換了地方，人現在站的地方不是那件事的）
            let at = '';
            if (w && w.book) {
                let best = -1;
                (w.cards || []).forEach(c => (c && c.endings || []).forEach((e, i) => { const h = (w.planHit || {})[_cardCode(c, 'E', i)]; if (h && (h.at || 0) > best) { best = h.at || 0; at = c.place; } }));
            }
            const T = _planTree(at ? Object.assign({}, w, { at }) : w);
            if (!T) return null;
            const chs = await _planRawChapters(w.name);
            const scenes = [], seen = {}, talk = {}, mc = {};
            chs.forEach(c => {
                const s = c.raw.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');
                let m;
                const reS = /\[Scene\|([^|\]\n]+)/g;
                while ((m = reS.exec(s))) { const k = m[1].trim(); if (k && !seen[k]) { seen[k] = 1; scenes.push({ id: k, ch: c.ch }); } }
                const reC = /\[Char\|([^|\]\n]{1,16})\|/g;
                while ((m = reC.exec(s))) { const k = m[1].replace(/[*_`]/g, '').trim(); if (k) talk[k] = (talk[k] || 0) + 1; }
                const reP = /\[Protagonist\|([^|\]\n]{1,16})/g;
                while ((m = reP.exec(s))) mc[m[1].trim()] = 1;
            });
            // 主角自己不放進「一路上的人」
            try { const n = win.OS_PERSONA?.getName?.(); if (n) mc[String(n).trim()] = 1; } catch (e) {}
            try { const n = win.SillyTavern?.getContext?.()?.name1; if (n) mc[String(n).trim()] = 1; } catch (e) {}
            const key = s => { try { return win.OS_ZH?.key ? win.OS_ZH.key(s) : s; } catch (e) { return s; } };
            const mcK = new Set(Object.keys(mc).filter(Boolean).map(key));
            const cast = Object.keys(talk).filter(n => !mcK.has(key(n)) && !/^(?:旁白|系統|\?+|？+|\{\{.*\}\})$/.test(n))
                .sort((a, b) => talk[b] - talk[a]).slice(0, 10);
            return { world: String(w.name || ''), tree: T, scenes, cast, art: w.art || _fbUrl(w, 'art') };
        } catch (e) { console.warn('[Worldgate③] 片尾的料沒拿到：' + e.message); return null; }
    }
    // 岔路圖導覽演完了哪幾格：記下來，下次打開岔路圖只演新走到的
    async function markPlanToured(codes) {
        const id = await _getCurrentId();
        const w = id ? await _worldById(id) : null;
        if (!w || !Array.isArray(codes) || !codes.length) return;
        w.planToured = Object.assign({}, w.planToured || {});
        codes.forEach(c => { const k = String(c || '').toUpperCase(); if (/^[NE]\d{1,2}$/.test(k)) w.planToured[k] = Date.now(); });
        await _saveWorld(w, ['planToured']);
        if (_planNow && _planNow.id === id) _setPlanNow(w);
    }
    function _plainChapter(raw) {
        let s = String(raw || '').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');
        const cm = s.match(/<content>([\s\S]*?)<\/content>/i);
        if (cm) s = cm[1];
        s = s.replace(/\[Char\|([^|\]\n]*)\|[^\]\n]*?(「[^」\n]*」)[^\]\n]*\]/g, '$1：$2')
             .replace(/\[(?:Nar|Inner\|[^|\]\n]*)\|([^|\]\n]+)(?:\|[^\]\n]*)?\]/g, '$1')
             .replace(/\[[^\[\]\n]{1,120}\]/g, '')
             .replace(/<[^>]+>/g, '')
             .replace(/\n{2,}/g, '\n').trim();
        return s;
    }
    // 結局卡上按「撤離回奧瑞亞」:這一章演完才撤(酒館撤離會重新載入聊天,播到一半撤會把劇情打斷)
    let _leaveAfter = false;
    function leaveAfterChapter(on) { _leaveAfter = on !== false; }
    async function chapterEnded() {
        if (_leaveAfter) {
            _leaveAfter = false;
            _diveAfter = false;
            const r = await _leaveWorld();
            _toast((r && r.msg) || '已返回主世界');
            return;
        }
        if (_diveAfter) {
            _diveAfter = false;
            if (await _getCurrentId() || !(await _invite())) return;   // 已經在世界裡／沒有通知的門：不演也不進（_diveFromInvite 同一道判斷）
            const fx = _diveFx(win.document.getElementById('aurelia-vn-panel'), null);
            if (fx) await fx.entered;
            const r = await _diveFromInvite();
            if (fx) { if (r && r.ok && !r.stuck) fx.wait(); else fx.cancel(); }
            if (r && r.msg) _toast(r.msg);
        }
    }

    // 🚪 門開了、等主角有空再去（11-06 起：愛麗絲生成後只通知，不在奧瑞亞跑到一半強制進入；
    //   不能跟朋友吃飯途中離開、不能半夜還進入（除非主角有夜貓子屬性）、不能在事件途中；
    //   排進選項，或者當作線索讓玩家按想看）：
    //   詳情頁按「通知主角」＝這個聊天室記一筆（一次一扇，新的換掉舊的）→ 每一輪告訴劇情 AI 主角手機收到 SN 的通知、
    //   什麼時候才能提、怎麼提（列進最後的選項，玩家挑了才去）；線索頁最上面一張卡給玩家按想看／先放著。
    //   主角真的戴上頸環那一刻主持AI 寫一行 [Dive|世界名] → 播放器播到記著，這一章演完才 DIVE（跟章末撤離同一個掛勾）。
    let _diveAfter = false;
    async function _invite() {
        const c = _cid();
        if (!c) return null;
        const inv = await _get(K_INVITE, null, c);
        if (!inv || !inv.id) return null;
        const w = await _worldById(inv.id);
        return w ? { inv, w } : null;   // 世界被刪了＝門也沒了
    }
    async function _setInvite(v) {
        const c = _cid();
        if (!c) return false;
        await _set(K_INVITE, v, c);
        try { win.dispatchEvent(new CustomEvent('aurelia:story-threads')); } catch (e) {}   // 線索頁開著就重畫那張卡
        return true;
    }
    // 線索頁那張卡、注入、詳情頁共用：人在世界裡就沒有（主角在別的世界，談不上「有空再去」）
    //   查到的順手記在 _invCache：播放器播到 [Dive|…] 要「同步」知道有沒有門（有才把網頁版章末的選項拿掉）；
    //   每一輪生成前注入都會叫這支，所以播那一章時是新的
    let _invCache = null;   // { cid, on }
    async function inviteNow() {
        let res = null;
        try {
            if (!(await _getCurrentId())) {
                const r = await _invite();
                if (r) res = { id: r.w.id, name: String(r.w.name || ''), concept: String(r.w.concept || ''), pick: r.inv.pick || '', pv: !!r.inv.pv };
            }
        } catch (e) { res = null; }
        _invCache = { cid: _cid(), on: !!res };
        return res;
    }
    // 想看／先放著：再按一次同一顆＝取消（跟線索帳一樣）
    async function setInvitePick(s) {
        const r = await _invite();
        if (!r) return false;
        return _setInvite(Object.assign({}, r.inv, { pick: (s && r.inv.pick !== s) ? s : '' }));
    }
    // ── 🎬 新世界宣傳片（11-06 定「C 搜尋頁」：劇情手機瀏覽器搜這個世界，第一條是 SN 官方宣傳片在播）──
    //   主持AI 只寫 [Video: 世界名|頻道|彈幕…]；畫面用這個世界的概念圖、旁白從世界種子那幾句來，不另外叫模型。
    //   音樂（直接走 bgm 那套，平常 bgm 就是 Jev 選的，這裡也讓 Jev 選）：
    //   通知主角時問 Jev 一題配哪首（候選＝這個世界題材那份 BGM 清單），存在世界 pvBgm；Jev 沒設好就照舊放現在的歌
    function _pvKey(s) {
        const t = String(s || '').replace(/[「」『』《》\s]/g, '');
        try { return (win.OS_ZH && win.OS_ZH.key) ? win.OS_ZH.key(t) : t; } catch (e) { return t; }
    }
    // 旁白：概念、規則的轉折、危機，一句一個畫面；太長的在逗號切開（手機上一行讀得完）
    function _pvLines(w) {
        const out = [];
        [w && w.concept, w && w.twist, w && w.crisis].forEach(s => {
            String(s || '').replace(/([。！？!?])/g, '$1\n').split('\n').map(x => x.trim()).filter(Boolean).forEach(x => {
                if (x.length <= 26) { out.push(x); return; }
                let cur = '';
                x.replace(/([，,；;、])/g, '$1\n').split('\n').forEach(p => {
                    if (cur && (cur + p).length > 26) { out.push(cur); cur = p; } else cur += p;
                });
                if (cur) out.push(cur);
            });
        });
        return out.filter(Boolean).slice(0, 5);
    }
    // 這個世界題材的那份 BGM 清單（題材判斷跟進世界時換清單同一套：WORLD_RULES.planFor）；判斷不了就用現在開著的
    function _pvBgmChoices(w) {
        const VR = win.OS_VN_RULES || window.OS_VN_RULES, WR = win.WORLD_RULES || window.WORLD_RULES;
        if (!VR || !VR.getLists) return [];
        let label = '';
        try { const p = WR && WR.planFor ? WR.planFor(w) : null; const n = p ? Array.from(p.on).find(x => /BGM｜/.test(x)) : ''; label = n ? n.split('｜').pop() : ''; } catch (e) {}
        const all = VR.getLists('bgm') || [];
        const mine = label ? all.filter(x => x.label === label) : [];
        const src = mine.length ? mine : all.filter(x => !VR.isOn || VR.isOn(x.id));
        const out = [];
        src.forEach(x => String(x.content || '').split('\n').map(l => l.trim()).forEach(l => { if (l && /^[A-Za-z0-9_\-&]+$/.test(l) && out.indexOf(l) < 0) out.push(l); }));
        return out;
    }
    const _pvAsking = new Set();
    async function _pickPvBgm(w) {
        const J = win.OS_JEV_SFX || window.OS_JEV_SFX;
        if (!w || w.pvBgm || (w.pv && w.pv.bgm) || !J || !J.pickBgm || !(J.active && J.active()) || _pvAsking.has(w.id)) return '';   // SN 已經挑過的不再問
        _pvAsking.add(w.id);
        try {
            const state = { '新世界': w.name + (w.concept ? '：' + w.concept : '') + (w.style ? '（風格：' + w.style + '）' : ''), '宣傳片旁白（逐句）': _pvLines(w) };
            const id = await J.pickBgm(state, _pvBgmChoices(w), '這支新世界宣傳片（像電影預告，沒有對白，只有旁白字幕）的配樂要用哪一首？只看曲名判斷氣氛。');
            if (id) { const cur = await _worldById(w.id); if (cur) { cur.pvBgm = id; await _saveWorld(cur, ['pvBgm']); } }
            return id;
        } catch (e) { return ''; }
        finally { _pvAsking.delete(w.id); }
    }
    // 🎞 SN 收尾做的宣傳片畫面（11-06 起；阿洛也在值班名單裡，他自己就能生圖）：
    //   一句一張，存在自己一格（pvimg:企劃編號，不跟著世界清單：清單每次讀都整份讀，四張圖會拖著好幾 MB）；
    //   阿洛畫的、奧瑞亞自己畫的都先縮成 1280×720 的 JPEG 再存
    function _pvImgKey(id) { return 'pvimg:' + id; }
    async function pvImgSave(id, arr) { if (id) await _set(_pvImgKey(id), (arr || []).map(x => String(x || ''))); }
    async function pvImgGet(id) { if (!id) return []; const v = await _get(_pvImgKey(id), []); return Array.isArray(v) ? v : []; }
    function _pvShrink(src) {
        return new Promise(res => {
            if (!src) { res(''); return; }
            try {
                const im = new Image();
                im.onload = () => {
                    try {
                        const W = 1280, H = 720, c = document.createElement('canvas');
                        c.width = W; c.height = H;
                        const s = Math.max(W / im.naturalWidth, H / im.naturalHeight);
                        const w = im.naturalWidth * s, h = im.naturalHeight * s;
                        c.getContext('2d').drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
                        res(c.toDataURL('image/jpeg', 0.86));
                    } catch (e) { res(String(src).indexOf('data:') === 0 ? src : ''); }
                };
                im.onerror = () => res('');
                im.src = src;
            } catch (e) { res(''); }
        });
    }
    const _PV_BASE = 'cinematic film still, establishing shot, atmospheric lighting, painted concept art, highly detailed environment, no text, no watermark';
    // 奧瑞亞自己畫（走生圖名冊「世界宣傳片」那列，花使用者的額度）：have 裡已經有的格不重畫；一張一張畫，壞一張不擋後面
    async function pvDraw(shots, have) {
        const IM = win.OS_IMAGE_MANAGER || window.OS_IMAGE_MANAGER;
        const out = (have || []).slice();
        if (!IM || typeof IM.generateBackgroundAsync !== 'function') return out;
        for (let i = 0; i < (shots || []).length; i++) {
            if (out[i]) continue;
            const p = String((shots[i] && shots[i].img) || '').trim();
            if (!p) continue;
            const o = { width: _ART_W, height: _ART_H, use: 'pv' };
            try { const d = win.VN_Config && win.VN_Config.data; if (d && d.bgNegPrompt) o.negativePrompt = d.bgNegPrompt; } catch (e) {}
            try {
                let url = await IM.generateBackgroundAsync(_PV_BASE + ', ' + p, o) || '';
                out[i] = url ? await _pvShrink(url) : '';
            } catch (e) { console.warn('[Worldgate③] 宣傳片畫面沒畫成', i + 1, e && e.message); out[i] = ''; }
        }
        return out;
    }
    // 播到了（重看舊章不叫）：是通知的那扇門的宣傳片 → 記下來，之後不再教主持AI 演（演一次就夠）
    async function pvSeen(title) {
        try {
            const r = await _invite();
            if (r && !r.inv.pv && _pvKey(r.w.name) === _pvKey(title)) await _setInvite(Object.assign({}, r.inv, { pv: true }));
        } catch (e) {}
    }
    // 播放器問：這支影片是不是哪個世界的宣傳片 → 料；不是回 null（照一般影片放）
    async function pvOf(title) {
        try {
            const k = _pvKey(title);
            if (!k) return null;
            const worlds = await _get(K_WORLDS, []);
            const w = worlds.find(x => x && !x.night && x.name && _pvKey(x.name) === k) || worlds.find(x => x && !x.night && x.name && k.indexOf(_pvKey(x.name)) >= 0);
            if (!w) return null;
            const art = (typeof w.art === 'string' && w.art && !w.artFb && w.art.indexOf(_FB_BASE) !== 0 && w.art.indexOf('blob:') !== 0) ? w.art : '';
            // SN 收尾做過宣傳片的世界：旁白、配樂、一句一張的畫面照 SN 那份；沒有的照舊從世界資料湊
            const sn = (w.pv && Array.isArray(w.pv.shots) && w.pv.shots.length) ? w.pv : null;
            let imgs = [];
            if (sn && w.plan && w.plan.from) { try { imgs = await pvImgGet(w.plan.from); } catch (e) {} }
            if (!w.pvBgm && !(sn && sn.bgm)) _pickPvBgm(w);   // 通知時沒問到（Jev 那時沒設好、舊通知）：這次先照舊放，問到了下次播就有
            return { name: String(w.name), art, lines: sn ? sn.shots.map(s => String(s.text || '')) : _pvLines(w), imgs, intro: String(w.concept || ''),
                     tags: [w.style, w.genre || w.type, w.lure].filter(Boolean).map(String).slice(0, 4), bgm: (sn && sn.bgm) || w.pvBgm || '', bySn: !!sn };
        } catch (e) { return null; }
    }

    async function _sendInvite(w) {
        const old = await _invite();
        if (!(await _setInvite({ id: w.id, name: w.name, at: Date.now(), pick: '' }))) return { ok: false, msg: '這段故事還沒開始，通知寄不出去（先寫一章再來）' };
        _pickPvBgm(w);   // 🎬 宣傳片配樂先問好（不等它）
        return { ok: true, msg: (old && old.w.id !== w.id ? '「' + old.w.name + '」那扇收起來了，' : '') + '已通知主角：「' + w.name + '」開門了。劇情告一段落時，最後的選項會出現上線；想快點去就到線索按「想看」' };
    }
    async function _dropInvite() { await _setInvite(null); return { ok: true, msg: '通知收回了，劇情裡不會再提這扇門' }; }
    // 小問號：DIVE 和通知主角差在哪（說明放這裡，不寫在面板上）
    function _inviteHelp() {
        const A = win.AUI || window.AUI;
        if (!A || !A.helpBtn || !A.registerHelp) return '';
        A.registerHelp({ wg_invite: { title: '通知主角',
            body: 'DIVE：馬上進去，下一章就在這個世界。\n\n通知主角：劇情裡主角的手機收到開門的通知，眼前的事照常演完。告一段落時，最後的選項會出現「上線」；你選了，那一章主角先把事情收好、回家戴上頸環，演完那一章才進來。太晚了主角會先睡，隔天再去。\n\n主角第一次查這個世界時，手機會放一支 SN 官方的宣傳片（畫面是這個世界的概念圖，配樂交給 Jev 挑；沒設好 Jev 就照放現在的歌）。\n\n想快點去：到劇情的「線索」，最上面那張開門的卡按「想看」。不想被提起：按「先放著」。\n\n一次只開一扇，通知另一個世界會換掉這扇。' } });
        return A.helpBtn('wg_invite');
    }
    // 每一輪交給寫正文的 AI（酒館 os_app_memory_inject、網頁版 _buildStandaloneContext 都叫這支）
    async function inviteText() {
        const n = await inviteNow();
        if (!n) return '';
        const nm = '「' + n.name + '」';
        const L = ['視差系統開放了一個新世界' + nm + (n.concept ? '：' + n.concept : '') + '。主角的手機收到了 SN 發的開放通知，主角知道這件事，還沒有去。'];
        if (n.pick === 'hold') {
            L.push('玩家（螢幕前的人，不是主角）這段時間不想去：別提這件事，也不要列進選項。');
            return L.join('\n');
        }
        if (n.pick === 'want') L.push('玩家（螢幕前的人，不是主角）想讓主角去' + nm + '：下一個告一段落的地方，就把上線去' + nm + '列進這一章最後的選項。');
        // 🎬 宣傳片：主角第一次查這個世界時演一次（播過就不再教，見 pvSeen）
        if (!n.pv) L.push('主角點開那則通知、或上網查' + nm + '的時候，用手機瀏覽器演：<browser query="' + n.name + '"> 裡第一條寫 [Video: ' + n.name + '|SN 官方|彈幕|彈幕|…]，這是 SN 官方的宣傳片，畫面、旁白、音樂系統會自己放，你只寫彈幕：奧瑞亞網友看這支宣傳片時留的話，6～12 條、每條十五個字以內，用 | 隔開；後面可以再接幾條一般的搜尋結果。');
        L.push('上線要戴頸環，在能安心躺下、不會被打擾的地方。主角不會自己決定上線，玩家選了才去' + (n.pick === 'want' ? '' : '；時機對了才列進最後的選項，不用每一章都列') + '。');
        L.push('時機：主角手上的事告一段落才提。正在跟人相處、事件還沒結束、答應的事還沒辦完，先把眼前的事照常演完，不要為了上線提早收尾或中途離開。故事時間很晚了就照主角平常的作息，該睡就先睡，隔天再找時間。');
        L.push('玩家選了上線（或玩家那句話說要去）：這一章先把手上的事收好、有人在場就跟他們道別，回到能上線的地方戴上頸環；戴上頸環、意識開始上線的那一刻，正文單獨寫一行 [Dive|' + n.name + ']，這一章就停在這裡，後面不再寫選項，進去之後的事下一章才寫。眼前的事這一章收不完、或已經太晚，這一章就不寫 [Dive|…]：太晚就演到主角睡下，醒來那一章再把上線列進最後的選項；事情沒辦完就先辦，辦完那一章再列。');
        L.push('還沒要上線的章節不要寫 [Dive|…]。');
        return L.join('\n');
    }
    // 播放器播到 [Dive|…]（重看舊章不叫）：這一章演完才進——酒館切書會重新載入聊天，播到一半切會把劇情打斷
    //   記號當下就記（章末那一下才真的查通知在不在）；小卡等查到有通知才飄，免得主持AI 亂寫一行就說要進門。
    //   回 true＝剛查過這個聊天室有開著的門（播放器拿來決定章末選項給不給）
    function diveSeen() {
        _diveAfter = true;
        const on = !!(_invCache && _invCache.on && _invCache.cid === _cid());
        inviteNow().then(n => {
            const V = win.VN_Core || window.VN_Core;
            if (n && V && V.launchQuestToast) V.launchQuestToast('前往「' + n.name + '」', '這一章播完就進門', '上線', 'fa-door-open');
        }).catch(() => {});
        return on;
    }
    async function _diveFromInvite() {
        if (await _getCurrentId()) return null;   // 已經在世界裡
        const got = await _invite();
        if (!got) return null;                      // 沒收到通知的門（或那個世界被刪了）：不是玩家排的，不進
        return _dive(got.w, { fromHome: true });
    }
    async function _writeEntry(w, entryText) {
        if (_pwa()) return true;   // 網頁版不寫世界書：檔案庫裡的原文就是正本，組提示詞時現組（pwaWorldLore）
        const TH = _th();
        if (!TH || !TH.getLorebookEntries) return false;
        try {
            const entryData = {
                comment: _entryComment(w),
                keys: (w.keys && w.keys.length ? w.keys : [w.name]),
                content: _entryContent(w, entryText),
                enabled: true,
                position: 'before_char_defs',
                order: 95,
            };
            const entries = await TH.getLorebookEntries(BOOK_PARA);
            // 🚨認條目要用 uid,不要用名字:名字是 AI 取的,抽到同名就會兩個世界共用一條。
            //   uid 是條目自己的身分證,建好之後記在世界上,之後開關燈、改寫、刪除都照它認。
            //   還沒記 uid 的舊世界才退回用名字找，而且別的世界已經認領的那條不算
            const claimed = await _claimedUids(w.id);
            const exist = (w.entryUid != null && (entries || []).find(e => e && e.uid === w.entryUid))
                || (entries || []).find(e => e && e.comment === entryData.comment && !claimed.has(e.uid));
            if (exist) {
                await TH.updateLorebookEntriesWith(BOOK_PARA, list =>
                    list.map(e => (e && e.uid === exist.uid) ? { ...e, ...entryData } : e));
                if (w.entryUid !== exist.uid) { w.entryUid = exist.uid; await _saveWorld(w, ['entryUid']); }
            } else {
                const before = new Set((entries || []).map(e => e && e.uid));
                await TH.createLorebookEntries(BOOK_PARA, [entryData]);
                // 建完回頭把 uid 抓下來記住(建立那支不一定回傳 uid,重讀最保險)——認「剛多出來的那條」，同名的舊條目不算
                try {
                    const after = (await TH.getLorebookEntries(BOOK_PARA)) || [];
                    const mine = after.find(e => e && e.comment === entryData.comment && !before.has(e.uid));
                    if (mine && mine.uid != null) { w.entryUid = mine.uid; await _saveWorld(w, ['entryUid']); }
                } catch (e) {}
            }
            return true;
        } catch (e) { console.error('[Worldgate③] 世界條目寫入失敗', e); return false; }
    }
    // ── 🩺 體檢：檔案庫（OS_DB）與酒館世界書兩邊的狀態對不對得上 ──
    //   會歪的三種：①整本書被刪或沒匯入 ②某個世界的條目被手動刪掉 ③書在但沒掛到這張角色卡。
    //   ①②自己補得回來（世界檔案原文留在檔案庫裡，重建不必再燒 API）；
    //   ③只提示不自動修——大廳在別人的卡裡也開得起來，自動掛載等於把視差世界書塞進別人的角色卡。
    //   新舊兩版助手的函式名不同，這裡各包一層。
    function _th2() { const T = _th(); return T || {}; }
    async function _bookExists() {
        const T = _th2();
        try {
            if (typeof T.getWorldbookNames === 'function') return (T.getWorldbookNames() || []).includes(BOOK_PARA);
            if (typeof T.getLorebooks === 'function') return (T.getLorebooks() || []).includes(BOOK_PARA);
        } catch (e) {}
        return true;   // 問不到就當它在，不要嚇人
    }
    async function _createBook() {
        const T = _th2();
        try {
            if (typeof T.createWorldbook === 'function') return !!(await T.createWorldbook(BOOK_PARA));
            if (typeof T.createLorebook === 'function') return !!(await T.createLorebook(BOOK_PARA));
        } catch (e) { console.warn('[Worldgate③] 建立世界書失敗', e); }
        return false;
    }
    // （原本的 _charBooks/_linkBook 已移除：綁定判斷與掛載都搬去切書模組，那邊才知道兩種模式的差別）
    // 回傳 { fixed:補回幾個條目, link:綁定狀態(null=判斷不了) }
    async function _healthCheck() {
        if (_pwa()) return { fixed: 0, link: _gate()?.status?.() || null };   // 網頁版沒有書要補
        const T = _th2();
        const worlds = await _get(K_WORLDS, []);
        if (!worlds.length) return { fixed: 0, linked: null };
        if (!(await _bookExists())) await _createBook();
        let fixed = 0;
        try {
            const entries = (T.getLorebookEntries ? await T.getLorebookEntries(BOOK_PARA) : []) || [];
            const have = new Set(entries.map(e => e && e.comment));
            for (const w of worlds) {
                if (have.has(_entryComment(w))) continue;
                if (w.night && w.entryUid == null) continue;
                if (!w.entryText) continue;   // 沒有原文就補不回來（很舊的世界）
                if (await _writeEntry(w, w.entryText)) fixed++;
            }
        } catch (e) { console.warn('[Worldgate③] 體檢補條目失敗', e); }
        // 🚨判斷交給切書模組:那邊才知道「主世界模式下視差書本來就不在」。
        //   以前這裡直接看視差書在不在 → 在主世界時永遠報「沒掛」,其實卡綁得好好的。
        const st = _gate()?.status?.() || null;
        return { fixed, link: st };
    }

    // 🚨世界條目的燈由程式管，不要靠關鍵字觸發，也不要靠人記得開關：
    //   ① 條目的關鍵字是世界名與專有名詞，觸發來源其實是 DIVE 那則開場指令（第 0 樓）。
    //      每二十輪總結後舊樓被隱藏、連第 0 樓一起隱藏 → 關鍵字整個消失 → 世界書從此不載入，AI 開始忘記這個世界。
    //   ② 手動改成藍燈(常駐)可以解決①，但換世界時忘記關掉上一個 → 同時吃到兩個世界的設定。
    //   所以：只有「現在人在的那個世界」是常駐，其餘視差世界一律關閉，切換與撤離時自動同步。
    //   常駐欄位在不同版本的助手是三種寫法（strategy.type / constant / type），三個都寫，讀哪個都對。
    // 🔎 暫時的診斷:燈被關掉那一刻,把「誰關的、當下讀到什麼」講出來。
    //   查不到原因就一直在猜,猜錯又要再測一輪——寧可吵一點,先看到真相。
    let _lampWho = '';
    // 🔎 關燈是破壞性的動作(關掉＝主持AI 讀不到世界),但呼叫它的地方有六處,
    //   出事時完全看不出是誰關的。所以只要真的把「原本亮著的」關掉,就把來源講出來。
    //   正常情況下這只會在撤離或刪世界時出現一次;它在別的時候跳出來,就是那裡有問題。
    function _lineBooks(th) {
        const card = th.getCharLorebooks?.();
        const available = th.getLorebooks?.();
        return [...new Set([BOOK_PARA, card?.primary, ...(card?.additional || []),
            ...(th.getGlobalWorldbookNames?.() || [])].filter(name => name && (!available || available.includes(name))))];
    }
    // 一條線放在世界書裡、由程式自己取用的素材：kind＝線開場（開線那一通用一次）／線序章（經營開始前每輪帶，os_line_panel.js）
    function lineOpening(id) { return _lineEntry('線開場', id); }
    function linePrologue(id) { return _lineEntry('線序章', id); }
    async function _lineEntry(kind, id) {
        const title = '[' + kind + '] ' + win.OS_LINES.lineOf(id).name;
        if (_pwa()) {
            const packs = win.OS_WORLDBOOK.getActivePacks();
            const entries = await _db().getAllWorldbookEntries();
            return entries.find(e => packs.includes(e.book || '預設書包') &&
                (e.title || '').trim() === title && e.content?.trim())?.content;
        }
        const th = _th();
        for (const name of _lineBooks(th)) {
            const entries = await th.getLorebookEntries(name);
            const found = entries.find(e => (e.comment || '').trim() === title && e.content?.trim());
            if (found) return found.content;
        }
    }
    async function syncLine() {
        await _syncWorldLamps(await _getCurrentId(), '切換存檔');
    }
    async function _syncWorldLamps(activeId, why) {
        if (_pwa()) return;   // 網頁版沒有條目燈：只帶「這段故事所在的那個世界」本來就是組提示詞那邊決定的
        const TH = _th();
        if (!TH || !TH.updateLorebookEntriesWith) return;
        try {
            const cid = _cid();
            const worlds = await _get(K_WORLDS, []);
            const owned = {};
            worlds.forEach(w => { owned[_entryComment(w)] = w.id; });
            // 🚨🚨判斷「這一條是不是當前世界」不要繞 id。
            //   實測:條目名兩邊一模一樣,拿 owned 反查 id 卻對不上,燈因此永遠點不亮。
            //   owned 是「條目名 → 世界 id」的表,只要有任何一種情況讓那個對應不成立
            //   (名字重複互相覆蓋、檔案庫與傳進來的世界不同源…),反查就會落空。
            //   條目本來就是用名字建的,那就直接比名字——少一層轉換,少一種壞法。
            const _me = activeId ? worlds.find(x => x && x.id === activeId) : null;
            const activeComment = _me ? _entryComment(_me) : '';
            const activeUid = _me && _me.entryUid != null ? _me.entryUid : null;
            if (activeId && !activeComment) console.warn('[Worldgate③] 檔案庫裡找不到 id=' + activeId + ' 的世界');
            // uid 是條目自己的身分證:知道就只認它(同名也分得開)。舊世界沒記過 uid 才退回比名字。
            const isMine = e => !!e && (activeUid != null ? e.uid === activeUid
                                                          : (!!activeComment && e.comment === activeComment));
            // 這本書裡屬於世界門的條目:uid 記過的優先,其餘照名字認
            const uidSet = new Set(worlds.map(x => x && x.entryUid).filter(u => u != null));
            const isOurs = e => !!e && (uidSet.has(e.uid) || owned[e.comment] !== undefined);
            // 已經是對的就不要寫：這支會被開窗時順手叫到，每次都寫一遍世界書沒必要
            const books = _lineBooks(TH);
            const cur = books.includes(BOOK_PARA) ? await TH.getLorebookEntries(BOOK_PARA) : [];
            // 🚨要轉成布林:沒有 strategy 欄位時 (e.strategy && …) 回的是 undefined,
            //   而 undefined !== false 永遠成立 → 每次檢查都判定要改,等於每一輪重寫一次世界書。
            const isOn = e => !!((e.constant === true) || (e.type === 'constant') ||
                (e.strategy && e.strategy.type === 'constant'));
            // 🚨判斷「有沒有啟用」也要認 disable:只看 enabled 的話,那個欄位不存在＝永遠讀成已啟用,
            //   於是「已經是對的就不寫」誤判成不用寫,關掉的條目連寫都沒寫就跳過了。
            const isEnabled = e => (e.disable === true ? false : (e.enabled !== false));
            // 🏛 大廳限定條目(comment 帶「大廳限定」):大廳世界觀/開發團隊那幾條寫滿表世界人名,
            //    進了異世界照鑰匙觸發會把熟人炸進劇情(獅子黎昂事故)——在世界裡一律硬關,回大廳打開。
            const isHubOnly = e => !!e && String(e.comment || '').indexOf('大廳限定') >= 0;
            const line = await win.OS_LINES.current();
            const match = e => {
                const allowed = win.OS_LINES.match(e.comment, line);
                return allowed && activeId && isHubOnly(e) ? false : allowed;
            };
            const toggle = (e, on) => ({ ...e, disable: !on, enabled: on });
            // 角色卡另掛的書只切線標籤，世界門的 uid 僅在原書內有效。
            for (const name of books) {
                if (name === BOOK_PARA) continue;
                const entries = await TH.getLorebookEntries(name);
                if (cid !== _cid()) return;
                const changed = e => {
                    const on = match(e);
                    return on !== null && isEnabled(e) !== on;
                };
                if (!entries.some(changed)) continue;
                await TH.updateLorebookEntriesWith(name, list => list.map(e =>
                    changed(e) ? toggle(e, match(e)) : e));
            }
            if (cid !== _cid()) return;
            const desired = e => {
                const allowed = match(e);
                if (isHubOnly(e)) return !activeId && allowed !== false;
                if (isOurs(e)) return isMine(e) && allowed !== false;
                return allowed;
            };
            const dirty = cur.some(e => {
                const on = desired(e);
                return on !== null && (isEnabled(e) !== on || (isOurs(e) && !isHubOnly(e) && isOn(e) !== on));
            });
            if (!dirty) return;
            // 有原本亮著、這次要被關掉的 → 講出來是誰下的手、當下讀到的聊天室與世界是什麼
            const killing = cur.filter(e => isOurs(e) && isOn(e) && isEnabled(e) && !isMine(e))
                .map(e => e.comment);
            if (killing.length) {
                const line = '[Worldgate③] 關閉世界條目：' + killing.join('、') +
                    '｜來源=' + (why || '未標示') + '｜聊天室=' + (_cid() || '(讀不到)') +
                    '｜這一室的世界=' + (activeId || '(無)');
                console.warn(line);
                if (why !== '撤離' && why !== '刪世界') _toast(line);
            }
            await TH.updateLorebookEntriesWith(BOOK_PARA, list => (list || []).map(e => {
                // 大廳限定條目只動開關,不動觸發方式(它們本來就是鑰匙條目)
                const on = desired(e);
                if (on === null) return e;
                if (isHubOnly(e) || !isOurs(e)) return toggle(e, on);
                // 🚨🚨「啟用」欄位在酒館的世界書裡是 disable(反過來的),不是 enabled。
                //   原本只寫 enabled → 那個欄位在檔案裡根本不存在,disable 從頭到尾沒被碰過,
                //   條目一旦是關的就再也打不開(實測:DIVE 之後三條世界檔案永遠灰著)。
                //   常駐那邊原作者已經寫了三種相容,啟用這邊漏了,現在兩種都寫。
                return Object.assign({}, e, {
                    disable: !on, enabled: on,
                    constant: on,
                    type: on ? 'constant' : 'selective',
                    strategy: Object.assign({}, e.strategy || {}, { type: on ? 'constant' : 'selective' }),
                });
            }));
            console.log('[Worldgate③] 世界條目燈號已同步，常駐：' + (activeId || '（無，全部關閉）'));
            // 🚨寫完回頭讀一次確認真的生效:助手不同版本的欄位名不一樣,寫下去沒作用時
            //   以前是靜靜地失敗——畫面顯示「已進入」，條目卻一直灰著，只能靠使用者自己發現。
            if (activeId) {
                try {
                    const after = (await TH.getLorebookEntries(BOOK_PARA)) || [];
                    const me = after.find(isMine);
                    // 🔎 把助手真正回給我們的欄位原樣印出來:寫下去沒生效時,問題永遠是
                    //   「它的欄位名跟我們寫的不一樣」,但那個名字只有這裡看得到。
                    const b4 = cur.find(isMine);
                    if (!b4) {
                        // 找不到＝比對就沒對上,那就把兩邊的字串原樣攤開,一次看清楚差在哪
                        console.warn('[Worldgate③] 🔎 對不上！要找的世界 id =', activeId);
                        console.warn('[Worldgate③] 🔎 檔案庫裡的世界 =',
                            JSON.stringify(worlds.map(x => (x && x.id) + '｜' + (x && x.name))));
                        console.warn('[Worldgate③] 🔎 檔案庫算出來的條目名 =', JSON.stringify(Object.keys(owned)));
                        console.warn('[Worldgate③] 🔎 書裡實際有的條目名 =', JSON.stringify(cur.map(e => e && e.comment)));
                    } else {
                        console.warn('[Worldgate③] 🔎 條目欄位（寫入前）', JSON.stringify(b4));
                        console.warn('[Worldgate③] 🔎 條目欄位（寫入後）', JSON.stringify(me));
                    }
                    if (me && desired(me) && !(isOn(me) && isEnabled(me))) {
                        _toast('世界書條目打不開（助手版本的欄位不一樣）。請手動把「' +
                            (me.comment || '') + '」設成啟用＋常駐。');
                    }
                } catch (e) { console.warn('[Worldgate③] 🔎 讀回條目失敗', e); }
            }
        } catch (e) { console.warn('[Worldgate③] 同步世界條目燈號失敗', e); }
    }
    // 別的世界已經認領的條目 uid（照名字找條目時要跳過，不然同名的世界會互相蓋掉／一起被刪）
    async function _claimedUids(exceptId) {
        const worlds = await _get(K_WORLDS, []);
        return new Set(worlds.filter(x => x && x.id !== exceptId && x.entryUid != null).map(x => x.entryUid));
    }
    async function _deleteEntry(w) {
        if (_pwa()) return;
        const TH = _th();
        if (!TH || !TH.updateLorebookEntriesWith) return;
        const claimed = await _claimedUids(w.id);
        const mine = (e) => (w.entryUid != null) ? (e && e.uid === w.entryUid)
            : (e && e.comment === _entryComment(w) && !claimed.has(e.uid));
        try { await TH.updateLorebookEntriesWith(BOOK_PARA, list => list.filter(e => !mine(e))); }
        catch (e) { console.warn('[Worldgate③] 世界條目刪除失敗', e); }
    }
    // 刪除的完整動作:世界書條目、檔案庫、大廳上的旅人、旅人對話歷史。
    // 詳情頁的單張刪除與檔案庫的批次刪除共用這條,免得兩邊各寫一份、日後漏掉其中一項。
    // ── 🧹 孤兒清掃：刪世界時順手跑一次 ──────────────────────────────
    // 世界門在外面留了兩種東西，鍵都帶著世界 id：旅人小人的皮膚（索引在 localStorage、圖片本體在 IDB）
    // 與旅人的對話歷史。掃的條件是「這個 id 已經不在檔案庫裡」，所以連以前刪世界留下的也一起帶走。
    // 🚨不做成按鈕：這是程式自己該收的尾，不該變成一個要使用者定期去按的東西。
    const _WG_KEY = /^wg_([^_]+)_\d+$/;
    async function _sweepOrphans() {
        try {
            const alive = new Set((await _get(K_WORLDS, [])).map(w => w && w.id).filter(Boolean));
            const b = (win.LobbyStage || window.LobbyStage)?._b;
            let n = 0;
            if (b?.skins && b.saveSkin) {
                const all = b.skins() || {};
                for (const key of Object.keys(all)) {
                    const m = key.match(_WG_KEY);
                    if (!m || alive.has(m[1])) continue;
                    const sk = all[key];
                    if (sk?.ref?.idb && b.idbDel) { try { await b.idbDel(sk.ref.idb); } catch (e) {} }
                    b.saveSkin(key, null);
                    n++;
                }
            }
            const ls = win.localStorage;
            for (let i = ls.length - 1; i >= 0; i--) {
                const k = ls.key(i);
                if (!k || k.indexOf('lstage_hist_wg_') !== 0) continue;
                const m = k.slice('lstage_hist_'.length).match(_WG_KEY);
                if (!m || alive.has(m[1])) continue;
                ls.removeItem(k); n++;
            }
            if (n) console.log('[Worldgate③] 🧹 清掉 ' + n + ' 筆沒有世界的殘留');
        } catch (e) { console.warn('[Worldgate③] 孤兒清掃失敗', e); }
    }
    async function _deleteWorlds(list) {
        if (!list.length) return;
        for (const w of list) await _deleteEntry(w);   // 世界書是同一份檔案,一個個改不併發
        const ids = new Set(list.map(w => w.id));
        // 跟 _saveWorld 排同一條隊：背景剛好在存封面或結束畫面時，才不會把刪掉的又寫回來
        const cut = _saveQ.then(async () => _set(K_WORLDS, (await _get(K_WORLDS, [])).filter(x => !ids.has(x.id))));
        _saveQ = cut.catch(() => {});
        await cut;
        // 🎞 SN 宣傳片的畫面（自己一格，不在世界清單裡）一起刪
        for (const w of list) { if (w && w.plan && w.plan.from) { try { const db = _db(); if (db && db.deleteAppData) await db.deleteAppData(APP_ID, _pvImgKey(w.plan.from)); } catch (e) {} } }
        // 這個聊天室記著「現在屬於哪個世界」,刪掉的正好是它就要一起清,
        // 不然 WORLD_RULES 會照著一個已經不存在的 id 去翻模組條目。
        try {
            if (ids.has(await _getCurrentId())) {
                try { await _gate()?.exitParallax?.(); await _syncFreeMode(); } catch (e) {}   // 人還在那個世界裡：世界書也要切回奧瑞亞那組，不然兩邊都不是
                await _setCurrentId(''); await _syncWorldLamps('', '刪世界');
            }
        } catch (e) {}
        try { await (win.OS_WG_LOOKS || window.OS_WG_LOOKS)?.drop?.(Array.from(ids)); } catch (e) {}   // 同行的人在那個世界的立繪
        _clearTravelers(); _closeMeet();
        await _sweepOrphans();
    }

    // 📖 刪書：愛麗絲寫的、白板開的那種（sn）。書本身、掛上去的新地方、檔案庫那筆（角色卡、旅人、封面、結束畫面都在裡面）一起走。
    //   寫在世界書裡的、內建的不從這裡刪
    async function _deleteBooks(books) {
        const list = (books || []).filter(e => e && e.sn);
        if (!list.length) return;
        const recs = [];
        for (const e of list) { const w = await _bookRecByUid(e.uid); if (w) recs.push(w); }
        const gone = new Set(list.map(e => String(e.uid)));
        await _set(K_SNBOOKS, ((await _get(K_SNBOOKS, [])) || []).filter(x => x && !gone.has(String(x.uid))));
        const adds = (await _get(K_ADDS, {})) || {};
        if (Object.keys(adds).some(k => gone.has(k))) { gone.forEach(k => { delete adds[k]; }); await _set(K_ADDS, adds); }
        await _deleteWorlds(recs);
    }

    // ── 旅人像素小人(大廳限定;LobbyStage._b 缺席=優雅跳過) ──
    // 「同一個伺服器」感:展開世界/點開世界=旅人自動陸續上線大廳,不用按鈕召喚(2026-07-22 定案)
    let _travNpcs = [];
    let _travWorldId = null;
    // ══ 🛋 集合場所（12-04）：旅人頁不再蓋一張圖，直接露出大廳，鏡頭停在沙發那一角，旅人在沙發前面等 ══
    //   點人＝照舊開組隊卡（世界門先收起來），聊完收卡自動回到旅人頁；鏡頭這段時間一直停在沙發，不跳回主角。
    //   _gatherPending：正要從集合場所去找某人（closeGate 看到就不放鏡頭）；_gatherBack：組隊卡收掉時要回哪個世界的旅人頁
    let _gatherPending = null, _gatherBack = null;
    const GATHER_FOC = { x: .22, y: .28 };   // 方格從畫面的這一點先散（沙發落定在畫面上的位置：左上）
    // 沙發那件家具在地圖上的框（找不到就 null，旅人照舊站愛麗絲前面）
    function _sofaBox(b) {
        try {
            const o = (b.CFG.layout || []).find(x => /lobby_hall_obj_sofa/.test(x.file || ''));
            if (!o) return null;
            const s = o.s || 1;
            return { x: o.x, y: o.y, w: (o.w || 0) * s, h: (o.h || 0) * s };
        } catch (e) { return null; }
    }
    function _gatherOn(art, host) {
        const b = _stage();
        const sofa = b && _sofaBox(b);
        if (!b || !b.camHold || !sofa) return;
        const phone = (host.clientWidth || 0) < 600;
        // 沙發偏右下一點：沙發和站在前面的人都在畫面裡；手機下半是名冊那塊，鏡頭往下對，人才會站在畫面上半
        const foc = phone ? { x: sofa.x + sofa.w / 2 + 40, y: sofa.y + sofa.h + 170, zoom: 1.25 }
                          : { x: sofa.x + sofa.w / 2 + 140, y: sofa.y + sofa.h + 10, zoom: 1.5 };
        _gatherClicks();
        try { win.document.querySelector('.lobby-left')?.classList.add('wg-gathering'); } catch (e) {}
        if (art) setTimeout(() => { if (_winEl && _winEl.classList.contains('wgc-gather')) b.camHold(foc, 1600); }, 250);
        else b.camHold(foc, 900);
        if (art) _tileOut(host, art);
    }
    // 集合場所：直接點大廳裡的旅人＝去找他（借大廳的 S.hitAt 量點到誰）；點地板不走路（人在世界門裡，不是在逛大廳）
    let _gatherClickOn = false;
    function _gatherClicks() {
        if (_gatherClickOn) return;
        const host = win.document.querySelector('.lobby-left');
        if (!host) return;
        _gatherClickOn = true;
        host.addEventListener('click', (e) => {
            if (!_winEl || !_winEl.classList.contains('wgc-gather')) return;
            const b = _stage();
            // 只接點在舞台上的（窗本身點得穿，點到的是舞台）；世界門的按鈕、面板、旅人頭上的泡泡照常
            if (!b || !b.S || !b.S.root || !b.S.root.contains(e.target) || (e.target.closest && e.target.closest('.wg-win, .wg-meet, .lstage-hint'))) return;
            const hit = b && b.S && b.S.hitAt ? b.S.hitAt(e.clientX, e.clientY) : null;
            e.stopPropagation(); e.preventDefault();
            if (hit && /^wg_/.test(hit.key || '') && hit.onInteract) hit.onInteract(hit);
        }, true);
    }
    function _gatherOff(ms) {
        _winEl?.classList.remove('wgc-gather');
        try { win.document.querySelector('.lobby-left')?.classList.remove('wg-gathering'); } catch (e) {}
        const b = _stage();
        if (b && b.camHold && b.S && b.S.camHold) b.camHold(null, ms || 0);
    }
    // 組隊卡收掉 → 回到那個世界的旅人頁（鏡頭本來就停在沙發，不用再推一次）
    async function _gatherReturn(id) {
        if (_winEl) return;
        await openGate();
        const w = ((await _get(K_WORLDS, [])) || []).find(x => x.id === id);
        if (w && _winEl) await _renderDetail(w, 2);
        else _gatherOff(700);
    }
    // 世界頁那張概念圖碎成方格散掉（她 12-04 挑的 D：往左上推、從左上開始散、散之前閃淡藍框；格子跟 aurelia_tilefx 一樣 24 欄）。
    //   一張 canvas、只演約 1.4 秒的 rAF，演完拿掉；系統要求減少動態就不演
    function _tileOut(host, img) {
        try { if ((win.matchMedia || window.matchMedia)('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}
        const doc = win.document, r = host.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const W = r.width, H = r.height, dpr = Math.min(win.devicePixelRatio || 1, 1.5);
        const cv = doc.createElement('canvas');
        cv.className = 'wgc-tileout';
        cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr);
        host.appendChild(cv);
        const g = cv.getContext('2d');
        // 圖照 object-fit:cover 鋪滿（跟 .wgc-bg img 一樣）
        const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.max(W / iw, H / ih);
        const ox = (W - iw * k) / 2, oy = (H - ih * k) / 2;
        const COLS = 24, ROWS = Math.max(6, Math.round(COLS * H / W)), tw = W / COLS, th = H / ROWS;
        const fx = W * GATHER_FOC.x, fy = H * GATHER_FOC.y;
        const tiles = [];
        let dmax = 0;
        for (let rr = 0; rr < ROWS; rr++) for (let cc = 0; cc < COLS; cc++) {
            const x = cc * tw, y = rr * th, d = Math.hypot(x + tw / 2 - fx, y + th / 2 - fy);
            dmax = Math.max(dmax, d);
            tiles.push({ x, y, d, j: Math.random() });
        }
        tiles.forEach(t => { t.delay = t.d / dmax * 850 + t.j * 160; });
        const DUR = 360, PUSH = 1100, END = 850 + 160 + DUR;
        const ease = v => v * v * (3 - 2 * v);
        const t0 = performance.now();
        let raf = 0;
        const frame = (now) => {
            const t = now - t0;
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.clearRect(0, 0, W, H);
            // 整張往左上那一點推
            const sc = 1 + .28 * ease(Math.min(1, t / PUSH));
            g.translate(fx, fy); g.scale(sc, sc); g.translate(-fx, -fy);
            for (const tl of tiles) {
                const p = (t - tl.delay) / DUR;
                if (p >= 1) continue;
                let a = 1, s = 1, edge = 0;
                if (p > 0) {
                    if (p < .35) edge = p / .35;
                    else { const q = (p - .35) / .65; a = 1 - q; s = 1 - .4 * q; edge = 1 - q; }
                }
                const cx = tl.x + tw / 2, cy = tl.y + th / 2, w2 = tw * s, h2 = th * s;
                g.globalAlpha = a;
                g.drawImage(img, (tl.x - ox) / k, (tl.y - oy) / k, tw / k, th / k, cx - w2 / 2, cy - h2 / 2, w2 + .5, h2 + .5);
                if (edge > 0) { g.globalAlpha = .95 * edge * a; g.strokeStyle = 'rgb(190,225,255)'; g.lineWidth = 1; g.strokeRect(cx - w2 / 2 + .5, cy - h2 / 2 + .5, w2 - 1, h2 - 1); }
            }
            // 世界頁那層左邊壓暗跟著淡掉
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            const sh = 1 - Math.min(1, t / 1000);
            if (sh > 0) {
                g.globalAlpha = sh;
                const gr = g.createLinearGradient(0, 0, W, 0);
                gr.addColorStop(0, 'rgba(14,10,6,.9)'); gr.addColorStop(.38, 'rgba(14,10,6,.62)'); gr.addColorStop(.7, 'rgba(14,10,6,.08)'); gr.addColorStop(1, 'rgba(14,10,6,0)');
                g.fillStyle = gr; g.fillRect(0, 0, W, H);
            }
            g.globalAlpha = 1;
            if (t < END && cv.isConnected) raf = requestAnimationFrame(frame);
            else { cv.width = cv.height = 0; cv.remove(); }
        };
        raf = requestAnimationFrame(frame);
        // 保險：畫面藏起來 rAF 不跑也一定收掉
        setTimeout(() => { cancelAnimationFrame(raf); if (cv.isConnected) { cv.width = cv.height = 0; cv.remove(); } }, END + 1500);
    }
    let _travGen = 0;   // 世代閂:清場後殘留的錯峰 setTimeout 不准再刷人
    function _stage() { const LS = win.LobbyStage || window.LobbyStage; return (LS && LS._b) ? LS._b : null; }
    function _clearTravelers() {
        _travGen++;
        _travWorldId = null;
        const b = _stage();
        _travNpcs.forEach(n => {
            try {
                n.el?.remove(); n.tag?.remove(); n.hint?.remove();
                if (b) { const i = b.S.npcs.indexOf(n); if (i >= 0) b.S.npcs.splice(i, 1); }
            } catch (e) {}
        });
        _travNpcs = [];
    }
    function _travelerPersona(t, worldName) {
        return '你現在扮演「' + t.name + '」——視差純白大廳裡等待組隊的玩家旅人(來自奧瑞亞的普通人,不是NPC)。' +
            '定位:' + t.job + '。性格:' + t.persona + '。來歷:' + t.origin + '。擅長:' + t.skill + '。' +
            '你正打算前往世界「' + worldName + '」,在大廳物色隊友;聊得投機可以表達願意同行。輕鬆對話為主,不推進正式劇情。';
    }
    // 🚨大廳站幾個人 ≠ 隊伍幾個位子。這兩件事本來被同一個 MAX_TRAVELER_SPAWN(4) 綁在一起,
    //   結果再召集之後,先前的候選被擠出大廳＝再也搭不到話,等於一批人變成孤兒資料(實測撞到)。
    //   隊伍還是 4 格,但大廳一律把「所有還沒入隊的」都放出來(HALL_CAP 只是站位擠爆的保險),
    //   已入隊的排在後面(還想找隊友聊天時也找得到)。資料本身從頭到尾只有 w.travelers 一份,
    //   再召集是 concat,沒有任何一行會覆蓋或另存。
    const HALL_CAP = 12;
    function _travSpawnList(w) {
        const all = (w.travelers || []).map((t, i) => ({ t, i })).filter(x => x && x.t && x.t.name && !x.t.gone);
        const fresh = all.filter(x => !x.t.recruited).reverse();   // 後面召集的排前面(先看到新面孔)
        const joined = all.filter(x => x.t.recruited);
        return fresh.concat(joined).slice(0, HALL_CAP);
    }
    // force=true：名單真的變了（再召集一批／有人離隊）→ 一定要重新上線，
    //   不然下面那道「同世界不重刷」的守衛會擋住，新召來的人永遠站不出來（實測到的）。
    function _spawnTravelers(w, force) {
        const b = _stage();
        if (!b || b.S.scene !== 'hall') return false;
        if (!force && _travWorldId === w.id && _travNpcs.some(n => b.S.npcs.indexOf(n) >= 0)) return true;   // 同世界且人還活著(勾隊友重渲染別閃人;換過場景回來=物件已死→重新上線)
        _clearTravelers();
        _travWorldId = w.id;
        const alice = b.S.npcs.find(n => n.key === 'alice');
        const ax = alice ? alice.x : 1000, ay = alice ? alice.y : 400;
        // 人多就把區域攤開、彼此的最小間距放寬一點,不然十幾個人會疊在同一塊
        const _n = _travSpawnList(w).length;
        // 🛋 12-04 起站在沙發前面（集合場所，旅人頁鏡頭停在那一角）；找不到沙發照舊站愛麗絲前方偏左
        const sofa = _sofaBox(b);
        const Z = sofa ? {
            x: sofa.x + 10, y: sofa.y + sofa.h - 10,
            w: 240 + Math.max(0, _n - 4) * 50,   // 再往右就站到樹後面去了
            h: 200 + Math.max(0, _n - 6) * 35,
        } : {
            x: Math.max(60, ax - 620), y: ay + 150,
            w: 640 + Math.max(0, _n - 4) * 80,
            h: 280 + Math.max(0, _n - 6) * 45,
        };   // rollSpot 會避開家具
        const _gap = _n > 8 ? 90 : 120;
        const taken = [];
        const rollSpot = () => {
            let best = null, bestScore = -1;
            for (let t = 0; t < 40; t++) {
                const x = Z.x + Math.random() * Z.w, y = Z.y + Math.random() * Z.h;
                try { if (b.blocked && b.blocked(x, y)) continue; } catch (e) {}
                let score = 0.5;
                try { if (b.whiteRatio) score = b.whiteRatio(x, y, 70); } catch (e) {}
                // 離已經站好的人越近扣越多：沙發前面有茶几擋著，空的地方不多，只分「太近／夠遠」的話幾個人會疊在同一塊
                const near = Math.min.apply(null, taken.map(p => Math.hypot(p.x - x, (p.y - y) * 1.3)).concat(_gap));
                score -= 2 * (1 - near / _gap);
                if (score > bestScore) { bestScore = score; best = { x, y }; }
            }
            const p = best || { x: Z.x + Z.w / 2, y: Z.y + Z.h / 2 };
            taken.push(p);
            return p;
        };
        const gen = _travGen;
        _travSpawnList(w).forEach(({ t, i }, slot) => {
            const sp = rollSpot();   // 站位先佔好(彼此保持距離),上線時間錯開=玩家陸續登入的感覺
            setTimeout(() => {
                if (gen !== _travGen) return;   // 期間清過場(換世界/DIVE/關窗)就別再冒出來
                const b2 = _stage();
                if (!b2 || b2.S.scene !== 'hall') return;
                const npc = b2.addNpc({
                    key: 'wg_' + w.id + '_' + i, name: t.name,
                    personaFull: _travelerPersona(t, w.name),
                    subTitle: '旅人・' + t.job,
                    x: sp.x, y: sp.y,
                    src: (i % 2 === 0) ? b2.ASSET.mcM : b2.ASSET.mcF,
                    noWander: true, avoidBlocks: true, homeRect: Z,
                    // 點旅人=進正常對話模式(開場白=預設對話,打字即自由聊)+右側浮組隊卡(同愛麗絲/瀅瀅成例)
                    onInteract: (n) => {
                        const b3 = _stage(); if (!b3) return;
                        _gatherPending = (_winEl && _winEl.classList.contains('wgc-gather')) ? w.id : _gatherBack;   // 從集合場所（或另一張組隊卡）走過來的：聊完回旅人頁
                        _gatherBack = null;
                        try {
                            const LS = win.LobbyStage;
                            if (t.greet && !(LS.getNpcHistory(n.key) || []).length) LS.pushNpcHistory(n.key, { role: 'assistant', content: t.greet });   // 開場白seed成他的第一句(只seed一次,之後接自由聊記憶)
                        } catch (e) {}
                        if (_meetVnOk(t)) { _meetVn(w.id, i); return; }
                        b3.startTalk(n);
                        _openEncounter(w.id, i, n);
                    },
                    onProfile: (n) => _openEncProfile(w.id, i, n),    // 右鍵=身分卡(lobby_dress 選單動態項;開在組隊卡的身分卡頁)
                });
                try { npc.hint && npc.hint.classList.add('wg-trav-hint'); } catch (e) {}
                _travNpcs.push(npc);
            }, 350 + slot * 750);   // 錯開的是「第幾個上線」,不是他在池子裡的編號(池子會愈召愈長)
        });
        _autofillSprites(w, gen);
        return true;
    }

    // 🚪 從面板點名去找某位旅人：關面板 → 走進他的對話(跟直接在大廳點他完全同一條路)。
    //   面板裡看得到人、卻要玩家自己關窗去大廳認人＝動線斷掉(實測回報的割裂感)。
    function _goMeet(w, i) {
        const t = (w.travelers || [])[i];
        if (!t) return;
        if (_winEl && _winEl.classList.contains('wgc-gather')) _gatherPending = w.id;   // 從旅人頁點名去找：聊完回旅人頁
        const key = 'wg_' + w.id + '_' + i;
        const npc = _travNpcs.find(n => n && n.key === key);
        const b = _stage();
        // 人還沒上線(剛換場景/還在錯峰登場)：講清楚為什麼,不要靜靜地沒反應
        if (!npc || !b || b.S.scene !== 'hall') {
            _toast(t.name + ' 還沒走進大廳，稍等一下再試');
            return;
        }
        if (_meetVnOk(t)) { _meetVn(w.id, i); return; }
        closeGate();
        try {
            const LS = win.LobbyStage || window.LobbyStage;
            // 開場白 seed 成他的第一句(只 seed 一次)——跟大廳直接點他的行為一致
            if (t.greet && LS && !(LS.getNpcHistory(key) || []).length) {
                LS.pushNpcHistory(key, { role: 'assistant', content: t.greet });
            }
        } catch (e) {}
        try { b.startTalk(npc); } catch (e) { console.warn('[Worldgate③] 開聊失敗', e); }
        _openEncounter(w.id, i, npc);
        _toast('走向 ' + t.name + '…');
    }


    // ══ 🎭 旅人偶遇借劇情播放器演（12-04）══════════════════════════════
    //   點還沒入隊的旅人：開劇情畫面、蓋撰寫幕布，一通寫完「你走到沙發那邊跟他聊、停在他問你一句」＋三個回法＋三種反應。
    //   12-31 起不標機率、不擲骰：答得對不對看玩家懂不懂這個人。fit：in 說到他心裡（真心同行）／ok 還行（先一起走一段、還在觀望）／no 踩到他的顧慮。
    //   no 不是白聊：記下他卡在哪件事（t.hold），下次找他從那裡接著談，那次的三句不會再有 no。反應那段沒寫好才補叫第二通。
    //   玩家人設（OS_PERSONA）一定要帶：在酒館這條路不經過角色卡的提示詞，不帶的話旅人不知道面前是誰。
    //   兩種呼叫都走任務分流「世界門・旅人偶遇」（預設主模型）；故事編號 wg_theater（vn_core.js 的 SIDE_PLAYS），立繪照劇情一般那條：旅人的外觀詞（t.sprite）宣告在劇本最後（OS_SIDE_PLAY.avatars），沒有圖就照它生。
    //   已經入隊的、劇情播放器不在、右鍵身分卡＝照舊組隊卡。
    const MEET_THEATER = 'wg_theater';
    function _meetVnOk(t) {
        const V = win.VN_Core || window.VN_Core, CC = win.AureliaControlCenter || window.AureliaControlCenter;
        return !!(t && !t.recruited && V && V._enterTheater && V._startWithLoader && CC && CC.showVnPanel);
    }
    const _SP = () => win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
    async function _meetAsk(sys, user, label) {
        const SP = _SP();
        if (!SP) throw new Error('沒有接上 AI');
        return SP.ask([{ role: 'system', content: sys }, { role: 'user', content: user }], { task: 'worldgate_meet', label });
    }
    async function _meetProto() { const SP = _SP(); return SP ? '\n\n' + await SP.rules() : ''; }
    function _meetContent(raw) { const SP = _SP(); return SP ? SP.content(raw) : ''; }
    // 兩段都在同一個地方：背景那行固定一字不改，背景圖第一次畫完之後都拿存好的那張（每次寫法不同＝每次重畫一張）
    const MEET_BG = '[Bg|春|上午_視差純白大廳沙發區|Future sci-fi Style, 上午, 春, 大廳休息區, 一長排白色組合沙發和發光的玻璃茶几, 明亮的純白未來大廳一角、地面有淡藍光帶(無人)]';
    const MEET_SYS1 = [
        '你要替互動小說遊戲寫一場短戲（視覺小說劇本）：玩家在視差純白大廳的沙發區，走過去找一位等著組隊的旅人聊天。',
        '這位旅人是來自奧瑞亞的普通人（跟玩家一樣是旅人，不是 NPC），正打算前往 <world> 那個世界，在大廳物色隊友。',
        '- 旁白用第二人稱「你」寫玩家；玩家開口時角色名寫「你」。旅人照 <traveler> 寫的性格和口氣說話。只有你和他兩個人，不要加別人。',
        '- 先寫你走到沙發那邊、他正在做的一件小事；聊兩三個來回，讓人看出他的性格、他在意什麼、他為什麼要去這個世界。<before> 有之前聊過的就接著，不要當成第一次見面。',
        '- <player> 是玩家本人：樣子、性別、年紀、說話的口氣、在意的事照人設寫，旅人看到的就是這個人；人設沒寫到的不要替玩家編。「進門後想當的身分」是穿過世界門以後才有的，現在玩家還是奧瑞亞的那個自己，只能當話題聊。',
        '- 最後停在他問你一句話、或說出他組隊的條件，等你回答。不要替玩家回答，也不要寫他答不答應。',
        '- 十五到二十二行，一場戲就好，不要換場。',
        '- 劇本第一行固定寫這一行背景，一字不改，之後不要再寫 [Bg]：' + MEET_BG,
        '',
        '劇本寫完，寫三個玩家可以回他的話，包在 <choices> 裡，一行一個，順序打亂：<c fit="in">…</c>、<c fit="ok">…</c>、<c fit="no">…</c>',
        '- in＝正好回應他真正在意的事；ok＝說得過去，但沒有碰到他在意的事；no＝碰到他的顧慮，他會猶豫。',
        '- 三句都是這個玩家會說出口的話，照人設的口氣，每句二十個字以內，長短差不多、態度一樣有誠意。只看字面分不出哪句最好，要從剛才的對話看懂他這個人才知道。不要有一句特別體貼、一句特別自私或敷衍。',
        '',
        '再寫他聽完每一句的反應，各一段劇本，不要寫 [Bg]：<after fit="in">…</after>、<after fit="ok">…</after>、<after fit="no">…</after>',
        '- 每段六到十行，從他聽到那句話的反應寫起，只有你和他。',
        '- in：他是真心想一起走，用自己的方式答應，不要說「我加入隊伍了」這種遊戲用語。',
        '- ok：他答應先一起走一段，但把話說在前頭：他還在看你是什麼樣的人。',
        '- no：他這次沒有答應，但不是吵架。讓玩家聽得出他卡在哪一件事，留下次再聊的餘地。',
        '最後寫 <memory fit="in">、<memory fit="ok">、<memory fit="no"> 各一句他之後會記得的事（他的口吻、第一人稱、二十字內），和 <stuck>（no 的時候他卡在哪一件事，二十字內）。',
        '',
        '只輸出 <content>（劇本）</content>、<choices>、三段 <after>、三句 <memory>、<stuck>，不要其他文字。',
    ].join('\n');
    // 上次沒答應的人再來找他：從卡住的那件事接著談，這次一定談得成
    const MEET_AGAIN = [
        '',
        '【這次】你們上次聊過，他沒有答應，卡在 <before> 寫的那件事。這場從那件事接著談：他這段時間想過了，比上次鬆動，但還要聽你親口說。',
        '三個回法改成一句 fit="in"、兩句 fit="ok"，不要寫 fit="no" 的回法、反應和 <stuck>。兩句 ok 共用同一段反應。',
    ].join('\n');
    const MEET_SYS2 = [
        '你要替互動小說遊戲接著寫一場短戲的結果（視覺小說劇本）。<scene> 是剛才那場：玩家在視差純白大廳的沙發區跟一位等著組隊的旅人聊天，最後他問了玩家一句。',
        '<player> 是玩家本人，樣子和口氣照人設寫。<said> 是玩家回他的話，<result> 是他最後答不答應同行（已經決定好了，照著寫）。',
        '- 從他聽到這句話的反應寫起，八到十四行，只有你和他。旁白第二人稱「你」，玩家開口時角色名寫「你」。',
        '- 劇本第一行固定寫這一行背景，一字不改，之後不要再寫 [Bg]：' + MEET_BG,
        '- 答應：他用自己的方式答應一起走（不要說「我加入隊伍了」這種遊戲用語），最後可以是他對這趟的一句期待。',
        '- 先一起走一段：他答應同行，但把話說在前頭：他還在看你是什麼樣的人。',
        '- 不答應：他這次沒有答應，但不是吵架；說出他的顧慮，留一點下次再聊的餘地。',
        '另外寫一句他之後會記得的事，包在 <memory> 裡（他的口吻、第一人稱、二十字內）。',
        '只輸出 <content>（劇本）</content><memory>（一句）</memory>，不要其他文字。',
    ].join('\n');
    // 玩家本人：目前用的人設（酒館＝使用者角色、網頁版＝人設頁那份）＋這趟進門後想當的身分
    function _playerBlock(w) {
        let name = '', desc = '';
        try { const P = win.OS_PERSONA || window.OS_PERSONA, c = P && P.getCurrent ? P.getCurrent() : null; if (c) { name = String(c.name || '').trim(); desc = String(c.desc || '').trim(); } } catch (e) {}
        if (/^user$/i.test(name)) name = '';
        desc = desc.replace(/\{\{\s*user\s*\}\}/gi, name || '玩家');
        return '<player>\n名字：' + (name || '（沒設名字，叫「你」）') + '\n人設：' + (desc || '（沒寫）') + '\n進門後想當的身分：' + (w.pc || '沒說') + '\n</player>';
    }
    function _meetUser(w, t, key) {
        let before = '第一次見面';
        try {
            const h = ((win.LobbyStage || window.LobbyStage).getNpcHistory(key) || []).slice(-6);
            if (h.length) before = h.map(x => (x.role === 'user' ? '你：' : t.name + '：') + String(x.content || '').slice(0, 160)).join('\n');
        } catch (e) {}
        if (t.hold) before += '\n（上次他沒有答應，卡在：' + t.hold + '）';
        return '<world>\n' + (w.name || '') + (w.concept ? '：' + w.concept : '') + '\n</world>\n' +
            '<traveler>\n名字：' + t.name + '\n定位：' + (t.job || '') + '\n性格：' + (t.persona || '') + '\n來歷：' + (t.origin || '') + '\n擅長：' + (t.skill || '') + (t.greet ? '\n他見到人會說：' + t.greet : '') + '\n</traveler>\n' +
            _playerBlock(w) + '\n' +
            '<before>\n' + before + '\n</before>';
    }
    // 三個回法：[{ t, fit }]，順序再打亂一次（模型常把最好的寫在第一個）。舊格式的 odds 也認
    function _meetChoices(raw) {
        const box = (String(raw || '').match(/<choices>([\s\S]*?)<\/choices>/i) || [])[1] || '';
        const out = [];
        box.replace(/<c\s+(fit|odds)\s*=\s*["']?(\w+)["']?\s*>([\s\S]*?)<\/c>/gi, (m, k, v, t) => {
            const text = String(t).replace(/<[^>]+>/g, '').trim().slice(0, 60), n = parseInt(v, 10) || 0;
            const fit = /^fit$/i.test(k) ? v.toLowerCase() : n >= 60 ? 'in' : n >= 35 ? 'ok' : 'no';
            if (text && /^(in|ok|no)$/.test(fit)) out.push({ t: text, fit });
            return m;
        });
        const list = out.slice(0, 3);
        for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
        return list;
    }
    // 他聽完那句的反應（跟第一通一起寫好的）：沒有、或裡面沒有半句台詞＝回空，改叫第二通
    function _meetPart(raw, tag, fit) {
        return ((String(raw || '').match(new RegExp('<' + tag + '\\s+fit\\s*=\\s*["\']?' + fit + '["\']?\\s*>([\\s\\S]*?)</' + tag + '>', 'i')) || [])[1] || '').trim();
    }
    function _meetAfter(raw, fit) {
        const body = _meetPart(raw, 'after', fit).replace(/<\/?content>/gi, '').replace(/^\s*\[Bg\|[^\]\n]*\]\s*$/gim, '').trim();
        return /\[Char\|/i.test(body) ? '<content>\n' + MEET_BG + '\n' + body + '\n</content>' : '';
    }
    const _meetLine = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
    // 選項：蓋在劇情頁上（跟劇情的 loading 同一層），按鈕用劇情自己的選項樣式（.vn-choice-btn）
    let _meetPickEl = null;
    function _meetPickUi(o) {
        _meetPickEl?.remove(); _meetPickEl = null;
        if (!o) return;
        const doc = win.document, host = doc.getElementById('page-game');
        if (!host) return;
        _ensureStyle(doc);
        const el = doc.createElement('div');
        el.className = 'wg-vnpick';
        el.innerHTML = '<div class="wg-vnpick-k">' + _esc(o.name) + ' 在等你回答</div>' +
            o.choices.map((c, k) => '<button type="button" class="vn-choice-btn wg-vnpick-c" data-k="' + k + '"><span>' + _esc(c.t) + '</span></button>').join('') +
            '<button type="button" class="vn-choice-btn custom wg-vnpick-leave">先不聊了</button>';
        // 點在這層上的不能漏到劇情頁（劇情頁按一下＝下一句，會把這層蓋掉重開）
        ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click'].forEach(ev => el.addEventListener(ev, e => e.stopPropagation()));
        host.appendChild(el);
        _meetPickEl = el;
        el.querySelectorAll('.wg-vnpick-c').forEach(btn => btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (el.classList.contains('picked')) return;
            el.classList.add('picked');
            btn.classList.add('on');
            setTimeout(() => o.onPick(o.choices[+btn.dataset.k]), 420);
        }));
        el.querySelector('.wg-vnpick-leave').addEventListener('click', (e) => { e.stopPropagation(); o.onLeave(); });
    }
    let _meetBusy = false;
    async function _meetVn(worldId, ti) {
        if (_meetBusy) return;
        const worlds = await _get(K_WORLDS, []);
        const w = worlds.find(x => x.id === worldId);
        const t = w && w.travelers && w.travelers[ti];
        if (!t) { _toast('找不到這位旅人的資料'); return; }
        _meetBusy = true;
        const fromGather = !!(_winEl && _winEl.classList.contains('wgc-gather'));
        const key = 'wg_' + worldId + '_' + ti;
        const V = win.VN_Core || window.VN_Core, CC = win.AureliaControlCenter || window.AureliaControlCenter;
        const P = () => win.VN_PLAYER || window.VN_PLAYER;
        const panel = () => win.document.getElementById('aurelia-vn-panel');
        const shown = () => { const p = panel(); return !!(p && p.style.display !== 'none'); };
        let dead = false;
        const curtain = (label) => {
            const t0 = Date.now();
            const go = () => {
                if (dead) return;
                const p = P();
                if (!(p && p.switchPage && win.document.getElementById('page-game') && V._showWriterCurtain)) { if (Date.now() - t0 < 5000) setTimeout(go, 120); return; }
                p.switchPage('page-game');
                V._showWriterCurtain();
                const lb = win.document.getElementById('vn-start-loader-label'); if (lb) lb.textContent = label;
            };
            go();
        };
        // 收場：劇情自己「退出」那顆（背景音樂停、故事編號換回原本的）；從集合場所來的回旅人頁
        const leave = (msg) => {
            if (dead) return;
            dead = true; _meetBusy = false; _meetPickUi(null);
            if (win.__AURELIA_SIDE_STORY_END === hook) win.__AURELIA_SIDE_STORY_END = null;
            try { V._hideWriterCurtain(); } catch (e) {}
            const p = P();
            try { if (p && p.stopGame) p.stopGame(); else CC.hideVnPanel(); } catch (e) { try { CC.hideVnPanel(); } catch (x) {} }
            if (msg) _toast(msg);
            if (fromGather) setTimeout(() => _gatherReturn(worldId), 350);
        };
        let stage = 1, said = null, ok = false, scene1 = '', whole = '', picking = false;
        const hook = () => { if (!dead && !picking) (stage === 1 ? pick() : finish()); };
        const play = (c) => {
            if (dead) return;
            win.__AURELIA_SIDE_STORY_END = hook;
            const p = P(); if (p && p.switchPage) p.switchPage('page-game');
            const SP = _SP(), look = _cleanSpriteAge(t.sprite || t.look || '');
            V._startWithLoader(SP && look ? SP.avatars(c, [{ name: t.name, look }]) : c, null, { replay: true });
        };
        let choices = [];
        const pick = () => {
            picking = true;
            win.__AURELIA_SIDE_STORY_END = hook;   // 選項開著時劇情再被按到也只會叫到這裡（picking 擋掉），不掉進主線章末那排
            _meetPickUi({
                name: t.name, choices,
                onPick: (c) => {
                    _meetPickUi(null); picking = false;
                    said = c; ok = c.fit !== 'no'; stage = 2;
                    const ready = _meetAfter(whole, c.fit);
                    if (ready) { t._meetMem = _meetLine(_meetPart(whole, 'memory', c.fit)); play(ready); return; }
                    curtain(t.name + ' 在想…');
                    const u = _playerBlock(w) + '\n<scene>\n' + scene1.replace(/<\/?content>/gi, '').slice(0, 6000) + '\n</scene>\n<said>' + c.t + '</said>\n<result>' + ({ in: '答應同行，是真心的', ok: '先一起走一段', no: '這次不答應' })[c.fit] + '</result>';
                    _meetProto().then(pr => _meetAsk(MEET_SYS2 + pr, u, '世界門・旅人偶遇（' + t.name + '的回應）')).then(raw => {
                        if (dead) return;
                        t._meetMem = _meetLine((String(raw || '').match(/<memory>([\s\S]*?)<\/memory>/i) || [])[1]);
                        const c2 = _meetContent(raw);
                        if (!c2) { finish(); return; }
                        if (shown()) play(c2); else finish();
                    }).catch(e => { console.warn('[Worldgate] 旅人偶遇第二段沒寫成', e); if (!dead) finish(); });
                },
                onLeave: () => leave(''),
            });
        };
        // 演完：答應的入隊；沒答應的記下他卡在哪件事（下次從那裡接著談），回旅人頁
        const finish = async () => {
            if (dead) return;
            try {
                const LS = win.LobbyStage || window.LobbyStage;
                if (said) LS.pushNpcHistory(key, { role: 'user', content: said.t });
                if (t._meetMem) LS.pushNpcHistory(key, { role: 'assistant', content: t._meetMem });
                else if (ok && t.accept) LS.pushNpcHistory(key, { role: 'assistant', content: t.accept });
            } catch (e) {}
            const mem = t._meetMem; delete t._meetMem;
            if (said) {
                if (ok) { t.recruited = true; t.bond = said.fit; delete t.hold; }
                else t.hold = _meetLine((whole.match(/<stuck>([\s\S]*?)<\/stuck>/i) || [])[1]) || mem || '他還沒想好要不要跟你走';
                await _saveWorld(w, ['travelers']);
                if (ok && w.entryText) { try { await _writeEntry(w, w.entryText); } catch (e) {} }   // 隊伍名單即時寫進條目（同組隊卡 joinTeam）
            }
            leave(!said ? '' : !ok ? t.name + ' 還沒答應。再去找他，會從這次卡住的地方接著談' : said.fit === 'in' ? t.name + ' 決定跟你一起走' : t.name + ' 答應先跟你走一段看看');
        };
        try {
            _gatherPending = fromGather ? worldId : null;
            closeGate(); _closeMeet();
            V._enterTheater(MEET_THEATER, '世界門偶遇');
            window._lobbyPendingChapter = null;
            CC.showVnPanel();
            curtain('走向 ' + t.name + '…');
            // 半路按「退出」：收鉤子和選項，從集合場所來的回旅人頁
            const pn = panel();
            if (pn) {
                const ob = new MutationObserver(() => { if (pn.style.display !== 'none') return; ob.disconnect(); if (!dead) leave(''); });
                setTimeout(() => { if (!dead) ob.observe(pn, { attributes: true, attributeFilter: ['style'] }); }, 1500);
            }
            const raw = await _meetAsk(MEET_SYS1 + (t.hold ? MEET_AGAIN : '') + await _meetProto(), _meetUser(w, t, key), '世界門・旅人偶遇（' + t.name + '）');
            if (dead) return;
            whole = String(raw || '');
            scene1 = _meetContent(raw);
            choices = _meetChoices(raw);
            if (!scene1 || choices.length < 2) { leave('跟 ' + t.name + ' 沒聊起來，再找他一次試試'); return; }
            if (!shown()) { leave(''); return; }
            play(scene1);
        } catch (e) {
            console.warn('[Worldgate] 旅人偶遇沒演起來', e);
            leave('跟 ' + t.name + ' 沒聊起來（' + ((e && e.message) || '叫不到 AI') + '）');
        }
    }

    // ── 🎨 旅人立姿自動補圖：不用一個一個右鍵進裝扮室，四個剪影會自己陸續換成本人 ──
    //   走裝扮室同一條管線(LobbyDress.genSpriteInto)：生圖→去背像素化→存 skins。
    //   存進 skins 之後就是永久的——下次再進大廳 addNpc 會自己套用，不會重生、不再燒圖。
    //   逐一排隊生(不並發)：同時打四張圖 ComfyUI 會塞車，而且錯開換裝比較像人陸續到齊。
    const SPRITE_PACK_LS = 'wg_sprite_pack_v1';   // {src, key}；沒設=不自動生，維持剪影
    function _spritePackCfg() {
        try { const o = JSON.parse(win.localStorage.getItem(SPRITE_PACK_LS) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; }
    }
    // 舊世界的 sprite 欄可能還帶著「age 32」這種數字(規格是後來才收緊的)。
    //   生圖模型看不懂數字,留著只是雜訊,送出去之前洗掉——不必要求使用者重新召集旅人。
    // 舊世界的 sprite 欄可能還帶著數字年齡(age 32 / 27 years old)——規格是後來才收緊的。
    //   生圖模型看不懂數字,留著只是雜訊,送出去之前洗掉,不必要求重新召集旅人。
    //   清完照逗號重組:直接 replace 會留下「male , tall」「man, .,」這種毛邊。
    function _cleanSpriteAge(p) {
        const s = String(p || "")
            .replace(/\bage[d]?\s*[:：]?\s*\d+/gi, "")
            .replace(/\b\d+\s*(?:years?\s*old|y\.?o\.?|yrs?)/gi, "")
            .replace(/\d+\s*歲/g, "");
        return s.split(",").map(x => x.trim())
            .filter(x => x && /[a-z0-9\u4e00-\u9fff]/i.test(x))
            .join(", ");
    }
    // 🧸👥 不倒翁・整隊：還沒有小人的旅人，一通生圖畫一張（最多四位，每位正面／側面／背面），切開照單人不倒翁那條接手腳存（LobbyDress.genTeam）。
    //   一張存好就先換上那幾位；換世界、DIVE、關窗（_travGen 變了）就不畫下一張。
    //   via＝'lora'：改用本機小人 LoRA，一人一張連著畫，畫好一位換一位
    async function _autofillTeam(w, gen, via) {
        const LD = win.LobbyDress || window.LobbyDress;
        if (!LD || !LD.genTeam) return;
        const b = _stage();
        if (!b) return;
        const skins = (b.skins && b.skins()) || {};
        const todo = _travSpawnList(w).filter(x => x.t && (x.t.sprite || x.t.look) && !skins['wg_' + w.id + '_' + x.i])
            .map(x => ({ key: 'wg_' + w.id + '_' + x.i, look: _cleanSpriteAge(x.t.sprite || x.t.look), mood: String(x.t.persona || '').slice(0, 80), name: x.t.name }));
        if (!todo.length || gen !== _travGen) return;
        let r;
        try {
            r = await LD.genTeam(todo, (keys) => {
                if (gen !== _travGen) return false;
                const b2 = _stage();
                keys.forEach(key => { const npc = _travNpcs.find(n => n && n.key === key); if (b2 && npc) b2.applySkin(npc, key); });
                return true;
            }, { via });
        } catch (e) { r = { ok: [], fail: (e && e.message) || String(e) }; }
        if (r.fail && gen === _travGen) { console.warn('[Worldgate] 旅人整隊小人沒畫成：' + r.fail); _toast('旅人的小人這次沒畫成：' + r.fail); }
    }
    async function _autofillSprites(w, gen) {
        const cfg = _spritePackCfg();
        if (cfg.src === 'doll') return _autofillTeam(w, gen, cfg.key === 'lora' ? 'lora' : '');   // 設置選「不倒翁・整隊」或「不倒翁・小人 LoRA」
        if (!cfg.key) return;                                  // 沒在設置頁挑畫風包＝這功能沒開
        const LD = win.LobbyDress || window.LobbyDress;
        if (!LD || !LD.genSpriteInto) return;                  // 舊版 lobby_dress＝優雅跳過
        const list = _travSpawnList(w);                        // 跟場上站的那幾位一致(新召集的優先)
        for (let k = 0; k < list.length; k++) {
            if (gen !== _travGen) return;                      // 換世界/DIVE/關窗＝立刻停手，別再燒圖
            const t = list[k].t, i = list[k].i;
            if (!t || !t.sprite) continue;                     // 舊世界沒有 sprite 欄位→跳過(重新召集旅人就會有)
            const key = 'wg_' + w.id + '_' + i;
            const b = _stage();
            if (!b) return;
            try { if (b.skins && b.skins()[key]) continue; } catch (e) {}   // 生過就不再生
            const preset = (LD.listPresets(cfg.src) || []).find(p => LD.presetKeyOf(p) === cfg.key);
            if (!preset) return;                               // 包被刪或改名→整批停手，不要拿錯包亂生
            try {
                const ok = await LD.genSpriteInto(key, _cleanSpriteAge(t.sprite), { src: cfg.src, preset: preset });
                // 🚨存不下就整批停手。continue 下去只會把剩下的人也各燒一張圖然後全部丟掉，
                //   而且下次進大廳從頭再來一輪 —— 圖重複、畫面剪影、算力全白費，都是從這裡滾出來的。
                if (ok === false) {
                    console.warn('[Worldgate] 旅人立姿存不下來（本機空間滿了？）→ 這批停手，不再燒圖');
                    _toast('小人的新造型存不下來，本機空間可能滿了');
                    return;
                }
                // 🚨換裝要等生成回來才找小人：旅人是錯峰上線的(最晚 2.6 秒)，開跑當下第一位還沒站上場。
                //   期間若換世界/DIVE/關窗就別再動場上的人(皮膚已存好，下次進大廳照樣是本人)。
                if (ok && gen === _travGen) {
                    const b2 = _stage();
                    const npc = _travNpcs.find(n => n && n.key === key);
                    if (b2 && npc) b2.applySkin(npc, key);
                }
            } catch (e) { console.warn('[Worldgate] 旅人立姿生成失敗', t.name, e); }
        }
    }

    // ── 🤝 組隊卡(零API:考題/台詞在展開世界時已生成好;身分卡=卡內第二層頁,不疊modal) ──
    let _meetEl = null, _lobbyRegDone = false, _meetRO = null;
    function _closeMeet() {
        try { _meetRO?.disconnect(); } catch (e) {}
        _meetRO = null;
        try { win.document.querySelector('.lobby-left')?.classList.remove('wg-host-on', 'wg-host-chat'); } catch (e) {}
        const was = !!_meetEl;
        _meetEl?.remove(); _meetEl = null;
        if (was && _gatherBack) { const id = _gatherBack; _gatherBack = null; setTimeout(() => _gatherReturn(id), 0); }
    }
    function _lobbyReg() {   // 進大廳小窗互斥圈(開裝扮室等其他窗時自動被收掉)
        if (_lobbyRegDone) return;
        const b = _stage();
        if (b && b.regWin) { b.regWin(_closeMeet); _lobbyRegDone = true; }
    }
    // fields：只寫這幾欄到「最新的那份」上。背景流程（生圖、召集、記成就）手上拿的 w 是好幾十秒前讀的，
    //   🚨 整份蓋回去會把這段時間的入隊、成就、生好的圖一起蓋掉；沒給 fields 才整份寫（當下讀當下改的地方）
    // 一次存一個：封面、結束畫面、主題、旅人會在同一段時間各自做好來存，同時讀同時寫的話後寫的會把先寫的蓋掉
    let _saveQ = Promise.resolve();
    function _saveWorld(w, fields) {
        const job = _saveQ.then(() => _saveWorldNow(w, fields));
        _saveQ = job.catch(() => {});
        return job;
    }
    async function _saveWorldNow(w, fields) {
        const worlds = await _get(K_WORLDS, []);
        const i = worlds.findIndex(x => x.id === w.id);
        if (i < 0) return;
        if (Array.isArray(fields)) {
            const cur = worlds[i];
            fields.forEach(k => { if (w[k] === undefined) delete cur[k]; else cur[k] = w[k]; });
        } else {
            // 畫面手上那份可能比資料庫舊（封面、結束畫面在背景做好才存）：手上沒有、資料庫有的留著。要拿掉走 fields 那條
            ['panel', 'vnTheme', 'art', 'artOwn', 'artPrompt'].forEach(k => { if (!w[k] && worlds[i][k]) w[k] = worlds[i][k]; });
            // 夜間委託和世界書條目可能在出發頁開著時更新，保留這兩個獨立存檔的欄位。
            if (w.night) {
                w.cards = worlds[i].cards;
                w.entryUid = worlds[i].entryUid;
            }
            worlds[i] = w;
        }
        await _set(K_WORLDS, worlds);
    }
    // 進門那一刻換成資料庫裡最新那份：出發頁開著的那段時間，白板可能交來角色卡或新地方、場記可能記了東西，
    //   拿畫面手上那份去寫條目、整份存回去，會把這些蓋掉（出發頁改過的出發地、身分、接的那件、入隊當下就存過了）
    async function _freshen(w) {
        try { const f = await _worldById(w.id); if (f) Object.assign(w, f); } catch (e) {}
        return w;
    }
    async function _worldById(id) {
        const worlds = await _get(K_WORLDS, []);
        return worlds.find(x => x.id === id) || null;
    }
    // 🎨 告訴 VN_Theme 現在人在哪個世界、那個世界的劇情介面是哪一份:人在有 vnTheme 的世界裡就換成它的,
    //   撤離、換到沒進世界的聊天室、那個世界沒有自己那份 → null,回到這本故事原本的主題。
    //   進出世界都經過 _setCurrentId,換聊天室走 _resync,VN 每次開播也會叫一次(重整後第一次開劇情)。
    //   在世界裡用創作室或小機改主題,改的是世界那份(save 寫回世界檔案)。
    async function syncTheme() {
        let w = null;
        try { const id = await _getCurrentId(); if (id) w = await _worldById(id); } catch (e) { w = null; }
        _setPlanNow(w);   // 🌳 叫這支的時機也正是岔路圖要換的時機:一起放到手邊(播到記號時同步查,見 planCodeNow)
        const VT = win.VN_Theme || window.VN_Theme;
        if (!VT || typeof VT.setWorld !== 'function') return;
        if (!w || !w.vnTheme) { VT.setWorld(null); return; }
        const id = w.id;
        VT.setWorld({ id, css: w.vnTheme, save: (css) => { _saveTheme(id, css).catch(e => console.warn('[Worldgate③] 劇情介面存檔失敗', e)); } });
    }
    async function _saveTheme(id, css) {
        const w = await _worldById(id);
        if (!w) return;
        if (css) w.vnTheme = css; else delete w.vnTheme;
        await _saveWorld(w, ['vnTheme']);
    }
    // ── 世界的兩張圖:概念圖(一幅遠景)＋方位圖(俯瞰全境,墊在降生地九宮格底下) ──
    // 學 map 面板大地圖那條:AI 只在展開世界那一次順便吐內容關鍵詞,不另外呼叫文字模型;
    // 風格底詞由程式端補,再走背景桶生圖。生不出來就當沒有,面板照常顯示。
    // 🚨方位圖上面要疊九宮格,所以底詞得壓掉文字標籤跟裝飾邊框,不然格子會蓋在字上面。
    // 🚨這三組尺寸會蓋掉圖片設置裡的預設值,所以要自己顧好兩件事:
    //   ①別跌破模型原生解析度(約 100 萬像素),不然出來就是糊的,高清修復補不回來。
    //   ②NAI 免 Anlas 的上限是 1,048,576 像素、寬高必須是 64 的倍數。引擎那邊有防呆會等比縮回,
    //     但縮完比例就跑掉(滿版底圖會被裁),所以不要去踩那條線。ComfyUI 沒有這個限制,同一組值兩邊通用。
    const _ART_W = 1344, _ART_H = 768;    // 概念圖:遠景橫幅,103.2 萬像素
    const _MAP_W = 1024, _MAP_H = 1024;   // 方位圖:正方,104.9 萬像素(剛好貼齊上限)
    // ── 🖼 沒有圖片 API／生圖失敗時的預備圖（六種題材各一組概念圖＋俯視圖）──
    //   放在素材 repo：本 repo 已經超過 jsdelivr 上限，圖不能進來。
    // 🚨題材由程式端從 genre 對關鍵字，不要求模型多輸出一行 TAG：
    //   世界檔案那支的四行程式資料整組被省略過(標籤全禿、一張圖都沒生)，能不加就不加。
    const _FB_BASE = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/aseets/worldgate/';
    // 先比對最具體的：星際要排在科幻之前，恐怖排在題材之前（恐怖可以配任何背景，但畫面最好認）
    const _FB_TAGS = [
        ['space', /星際|太空|宇宙|星艦|星艦|銀河|外星|行星/],
        ['horror', /恐怖|驚悚|靈異|克蘇魯|喪屍|詭譚|鬼|邪祟|生存恐懼/],
        ['wuxia', /武俠|仙俠|修仙|江湖|武林|玄幻|東方|古風|門派/],
        ['western_fantasy', /西幻|奇幻|魔法|劍與魔法|中世紀|龍|精靈|矮人|騎士/],
        ['future', /未來|近未來|科幻|賽博|cyber|機械|義體|廢土/i],
        ['modern', /現代|都市|校園|日常|職場|當代/],
    ];
    function _fbTag(w) {
        const s = [w && w.genre, w && w.style, w && w.concept].filter(Boolean).join(' ');
        const hit = _FB_TAGS.find(([, re]) => re.test(s));
        return hit ? hit[0] : 'modern';   // 認不出來就用現代（阿洛那份說明書指定的預設）
    }
    function _fbUrl(w, kind) { return _FB_BASE + _fbTag(w) + '-' + (kind === 'map' ? 'topdown' : 'concept') + '.webp'; }
    const _ART_BASE = 'wide establishing shot, sweeping vista of the whole land, atmospheric lighting, painted concept art, highly detailed environment, no people, no text, no watermark';
    const _MAP_BASE = 'top-down aerial view, painted overhead map, whole territory in one frame, regions separated by terrain, soft muted colours, no labels, no text, no people, no border decoration';
    async function _genArt(prompt, base, w, h) {
        const IM = win.OS_IMAGE_MANAGER || window.OS_IMAGE_MANAGER;
        if (!IM || typeof IM.generateBackgroundAsync !== 'function') return '';
        const p = String(prompt || '').trim();
        if (!p) return '';
        const o = { width: w, height: h, use: 'bg', styleDone: true };   // 接口跟「背景」那列走；畫風刻意不套（見下）
        // 只借負向詞,不借 VN 的背景底詞:那份是給劇情場景用的,套上來會把世界圖拉成同一種畫風
        try { const d = win.VN_Config && win.VN_Config.data; if (d && d.bgNegPrompt) o.negativePrompt = d.bgNegPrompt; } catch (e) {}
        let url = '';
        try { url = await IM.generateBackgroundAsync(base + ', ' + p, o) || ''; }
        catch (e) { console.warn('[Worldgate③] 生圖失敗', e && e.message); return ''; }
        // blob: 重載就失效 → 轉成 data URL 才存得進檔案庫
        if (url.indexOf('blob:') === 0) {
            try {
                const blob = await (await fetch(url)).blob();
                url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result)); fr.onerror = () => r(''); fr.readAsDataURL(blob); });
            } catch (e) {}   // 轉檔失敗就留著 blob:這次還看得到,重開才沒有
        }
        return url;
    }
    // 🐣 早鳥:兩張圖的關鍵詞寫在正文之前,串流一吐出來就開生,不必等整篇寫完(正文本身要跑兩百多秒)。
    //   只有走連接 profile 的人真的會串流;其他路徑 onChunk 不觸發 → _early 一直是空的,_fillArt 照舊自己生。
    let _early = null;
    function _earlyStart() { _early = { artPrompt: '', mapPrompt: '', art: null, mapArt: null }; }
    function _earlyScan(acc) {
        if (!_early || _early.done || !acc) return;
        const text = String(acc);
        // 🚨一定要等那行「換行了」才動手:串流是一塊一塊來的,半句關鍵詞生出來的是另一張圖,而且生了就收不回來
        //   → 切掉最後一段(它可能只寫到一半),只認已經換行的那幾行。
        //   標籤同樣不可靠(模型會把行首「概念圖:」當標題省掉),認不到標籤就照長相與順序認:
        //   規定它們是最前面兩行,所以第一條英文關鍵詞行=概念圖、第二條=方位圖。
        const _done = text.split('\n');
        _done.pop();
        const _arts = _done.slice(0, 6).filter(_isArtLine);
        if (!_early.artPrompt) {
            const m = text.match(/概念圖[:：]\s*([^\n]+)\n/);
            const v = m ? m[1].trim() : (_arts[0] || '');
            if (v) {
                _early.artPrompt = v.slice(0, 400);
                _early.art = _genArt(_early.artPrompt, _ART_BASE, _ART_W, _ART_H).catch(() => '');
                console.log('[Worldgate③] 🐣 概念圖早鳥:正文還在寫,圖先開生');
            }
        }
        if (!_early.mapPrompt) {
            const m = text.match(/方位圖[:：]\s*([^\n]+)\n/);
            const v2 = m ? m[1].trim() : (_arts[1] || '');
            if (v2) {
                _early.mapPrompt = v2.slice(0, 400);
                // 🚨接在概念圖後面跑,不併發:生圖那端是排隊處理的,兩張同時送會有一張被丟掉
                const prev = _early.art || Promise.resolve('');
                _early.mapArt = prev.then(() => _genArt(_early.mapPrompt, _MAP_BASE, _MAP_W, _MAP_H)).catch(() => '');
            }
        }
        // 那兩行規定寫在正文最前面,掃過開頭幾千字還沒有就是模型沒照做——收工,
        // 不要之後每來一塊都對著整篇正文重跑正則(七千 token 的文章會掃上百次)。
        if (_early.artPrompt && _early.mapPrompt) _early.done = true;
        else if (text.length > 4000) { _early.done = true; console.warn('[Worldgate③] 🐣 早鳥沒等到生圖關鍵詞,退回寫完再生'); }
    }
    // 🩹 舊世界補救:模型省略行首標籤那幾份,四行程式資料當初整組沒被認出來,
    //   但它們原封不動留在正文開頭與結尾 → 用現在這套容錯重新解析一次,補回欄位、把正文清乾淨,
    //   不必為了修資料重燒一次主模型(一份世界檔案要跑八分鐘)。
    //   只認「正文開頭真的有光禿禿英文關鍵詞行」的那種,其餘世界一律不動,免得誤傷。
    async function _salvageWorld(w) {
        if (!w || !w.entryText || w.artPrompt || w.book) return false;
        const r = _parseProgramLines(w.entryText);
        if (!r.artPrompt) return false;
        w.artPrompt = r.artPrompt;
        if (!w.mapPrompt && r.mapPrompt) w.mapPrompt = r.mapPrompt;
        if ((!w.spawns || !w.spawns.length) && r.spawns.length) w.spawns = r.spawns;
        if (r.keys.length && (!w.keys || w.keys.length <= 1)) {
            w.keys = [w.name].concat(r.keys.filter(k => k !== w.name)).slice(0, 5);
        }
        w.entryText = r.text;
        await _saveWorld(w);
        try { await _writeEntry(w, r.text); } catch (e) {}   // 世界書條目跟著更新,免得正文裡那四行被主持AI念出來
        console.log('[Worldgate③] 🩹 舊世界補救:重新解析出程式資料', w.name);
        return true;
    }
    // 在背景補圖,不擋玩家:世界檔案已經等了好幾分鐘,不能再為了兩張圖把畫面卡住。
    // 生完寫回檔案庫;玩家若還停在這個世界的頁面就順手重繪(同隊伍區的做法)。
    // 🚨一張一張生,不要 Promise.all:生圖那端是排隊處理的,兩張同時送會有一張被丟掉
    //   (實測方位圖出得來、概念圖沒有)。map 面板的世界大地圖也是照順序一張張生的。
    async function _fillArt(w) {
        // 目前掛著的如果是預備圖,就當作還沒填——哪天接上圖片 API,下一次補圖會換成真的
        if (!w || (w.art && w.mapArt && !w.artFb && !w.mapFb)) return;
        let got = false;
        // 早鳥的成果只在「關鍵詞一模一樣」時才認:同一趟展開才對得上,續寫/重抽拿到的是別的世界
        const early = _early || {};
        if (!w.art && w.artPrompt) {
            if (early.art && early.artPrompt !== w.artPrompt) console.warn('[Worldgate③] 🐣 早鳥的關鍵詞跟最終解析出來的對不上,那張圖不採用', early.artPrompt, '≠', w.artPrompt);
            let art = (early.art && early.artPrompt === w.artPrompt) ? await early.art : '';
            if (art) console.log('[Worldgate③] 🐣 概念圖早鳥接手成功,不必再等');
            else art = await _genArt(w.artPrompt, _ART_BASE, _ART_W, _ART_H);   // 沒早鳥或早鳥失敗→照原本的路生一次
            if (art) { w.art = art; got = true; } else console.warn('[Worldgate③] 概念圖沒生出來');
        }
        if (!w.mapArt && w.mapPrompt) {
            let mapArt = (early.mapArt && early.mapPrompt === w.mapPrompt) ? await early.mapArt : '';
            if (!mapArt) mapArt = await _genArt(w.mapPrompt, _MAP_BASE, _MAP_W, _MAP_H);
            if (mapArt) { w.mapArt = mapArt; got = true; } else console.warn('[Worldgate③] 方位圖沒生出來');
        }
        _early = null;   // 這一趟用完就丟,別讓上一個世界的圖被下一個世界接走
        // 🖼 到這裡還是沒有圖(沒接圖片 API、生圖失敗、或模型連關鍵詞都沒吐)→ 掛上這個題材的預備圖。
        //   標記起來:那不是這個世界真正的樣子,以後補得到真圖就換掉。
        if (!w.art) { w.art = _fbUrl(w, 'art'); w.artFb = true; got = true; }
        if (!w.mapArt) { w.mapArt = _fbUrl(w, 'map'); w.mapFb = true; got = true; }
        if (w.art && !w.artFb) delete w.artFb;
        if (w.mapArt && !w.mapFb) delete w.mapFb;
        if (!got) return;
        await _saveWorld(w, ['art', 'mapArt', 'artFb', 'mapFb']);
        if (_winEl && _curDetailId === w.id) { try { _renderDetail(w, 2); } catch (e) {} }   // 隊伍變了→回旅人那一步刷新
    }
    function _profRows(t) {
        const row = (k, v) => v ? '<div class="wg-prof-row"><span>' + k + '</span><b>' + _esc(v) + '</b></div>' : '';
        return row('年齡', t.age ? (t.age + ' 歲') : '') + row('定位', t.job) + row('外貌', t.look) + row('性格', t.persona) +
            row('這趟為什麼跟來', t.bring) +
            row('來歷', t.origin) + row('資歷', t.record) + row('擅長', t.skill) + row('動機', t.reason) +
            row('目標', t.goal) + row('對這個世界', t.fit) + row('弱點', t.weakness);
    }
    function _openEncProfile(worldId, ti, npc) { _openEncounter(worldId, ti, npc, true); }   // 右鍵=直接開在身分卡頁
    // 考題的「他說的話」直接打進底部對話框(對話感);純顯示、不進 lstage_hist——
    // 他的一對一記憶只有:開場白seed+自由聊天+入隊宣言,考題過程不污染
    function _sayInDialog(text) {
        try { const el = win.document.getElementById('iris-text'); if (el && text) el.textContent = String(text); } catch (e) {}
    }
    function _openEncounter(worldId, ti, npc, startAtProfile) {
        _lobbyReg();
        (async () => {
            const worlds = await _get(K_WORLDS, []);
            const w = worlds.find(x => x.id === worldId);
            const t = w && w.travelers && w.travelers[ti];
            if (!t) { _toast('找不到這位旅人的資料'); return; }
            closeGate();   // 右側停靠位只有一張卡:世界門面板先讓位
            _closeMeet();
            const doc = win.document;
            _ensureStyle(doc);
            const host = doc.querySelector('.lobby-left') || doc.body;
            const box = doc.createElement('div');
            box.className = 'wg-meet';
            host.appendChild(box);
            _meetEl = box;
            if (_gatherPending === worldId) _gatherBack = worldId;
            _gatherPending = null;
            const npcKey = 'wg_' + worldId + '_' + ti;
            const quiz = Array.isArray(t.quiz) ? t.quiz.filter(q => q && q.q && Array.isArray(q.options) && q.options.length >= 2) : [];
            let step = 0, goods = 0;
            box.style.setProperty('--npc-accent', _accentOf(t.name));
            // 海報覆蓋整個舞台,但要讓開既有的底部對話列——問題與反應都在那裡說出口,兩者是不同層、不能合併。
            //   對話列高度會因為輸入列/字數變,量一次寫進變數,比寫死安全。
            // 海報要讓開底部對話列。這裡有兩個都會咬人的細節:
            //   ① 不能只量 wrap 的 offsetHeight:名牌是 position:absolute;top:-22px,浮在對話框上緣之外,
            //      量不到它 → 面板下緣正好切在名牌上(實機上底部對話框被遮住就是這個)。
            //      改成掃 wrap 與它所有子孫,取最高的那條上緣。
            //   ② 不能只在開窗時量一次:台詞長短會讓那組東西改變高度 → 用 ResizeObserver 跟著改。
            try {
                const dw = doc.querySelector('.lobby-left .void-dialogue-wrap');
                if (dw) {
                    const sync = () => {
                        if (!box.isConnected) return;
                        // 純對話模式以外對話列是收起來的(display:none)→ 量不到也不必讓位,直接吃滿高度
                        if (!dw.offsetHeight) { box.style.setProperty('--wg-meet-pb', '0px'); return; }
                        const hostRect = (box.offsetParent || host).getBoundingClientRect();
                        let top = dw.getBoundingClientRect().top;
                        dw.querySelectorAll('*').forEach(el => {
                            const r = el.getBoundingClientRect();
                            if (r.height && r.top < top) top = r.top;
                        });
                        const gap = Math.max(0, Math.round(hostRect.bottom - top) + 8);
                        if (gap) box.style.setProperty('--wg-meet-pb', gap + 'px');
                    };
                    sync();
                    try { _meetRO = new win.ResizeObserver(sync); _meetRO.observe(dw); } catch (e) {}
                }
            } catch (e) {}
            // 外殼(海報/頁籤軌)只建一次,切頁只換兩個內容框——整顆重建會讓立繪和頁籤跟著閃。
            box.innerHTML =
                '<div class="wg-poster">' +
                  '<div class="wg-poster-plane"></div>' +
                  '<div class="wg-poster-name">' + _esc(t.name) + '</div>' +
                  '<div class="wg-poster-fig" data-fig><img class="wg-poster-figimg" alt=""></div>' +
                  '<div class="wg-poster-sig"><b>' + _esc(t.name) + '</b><span>' + _esc(t.job || '') + '</span>' +
                    (t.recruited ? '<i class="wg-joined"><i class="fa-solid fa-circle-check"></i> 已入隊</i>' : '') + '</div>' +
                '</div>' +
                '<div class="wg-shell">' +
                  '<div class="wg-ev-head"></div>' +
                  '<div class="wg-ev-text"></div>' +
                  '<div class="wg-ev-main"></div>' +
                  '<nav class="wg-tabs">' +
                    '<button class="wg-tab on" data-tab="talk">對話</button>' +
                    '<button class="wg-tab" data-tab="id">身分</button>' +
                  '</nav>' +
                '</div>' +
                '<button class="wg-meet-chat" title="切換"><i class="fa-solid fa-comment-dots"></i><b>聊天</b></button>' +
                '<button class="wg-meet-x" title="結束"><i class="fa-solid fa-xmark"></i></button>';
            // 🚨標題那組與內容(選項/身分卡欄位)是「兩個各自定位的容器」,不是同一欄由上往下排:
            //   底板是不規則形,白區能放字的地方不是一條垂直帶——綁成一欄就只能整組上下移,
            //   永遠對不上板子。標題/題幹/選項三段各一個框,在版位微調裡各自可拖。
            const headEl = box.querySelector('.wg-ev-head');
            const textEl = box.querySelector('.wg-ev-text');
            const mainEl = box.querySelector('.wg-ev-main');
            // ✕ = 離開這個人,不是只脫一層皮:走過去點旅人時是先 startTalk() 再開海報,
            //   只收海報會掉回「對話框還亮著」的中間態,要再按一次離開才回得到走路模式。
            //   右鍵開的身分卡沒有 startTalk 過(對話目標不是他)→ 那條只收海報,不動別人的對話。
            box.querySelector('.wg-meet-x').addEventListener('click', () => {
                const LS = win.LobbyStage || window.LobbyStage;
                if (LS && LS.getTalkTarget && LS.getTalkTarget() === npc) LS.endTalk();   // endTalk 內部會呼叫 closeMeet
                else _closeMeet();
            });
            // 💬 純對話模式:海報整個讓開、底部對話列回來,想自由打字聊天時用。
            //   組隊模式下對話列是收起來的——題目與反應本來就印在海報上,底下再放一份只是把畫面擠滿。
            host.classList.add('wg-host-on');
            box.querySelector('.wg-meet-chat').addEventListener('click', () => {
                const on = host.classList.toggle('wg-host-chat');
                box.classList.toggle('wg-chat', on);
                box.querySelector('.wg-meet-chat b').textContent = on ? '組隊' : '聊天';
                box.querySelector('.wg-meet-chat i').className = on ? 'fa-solid fa-reply' : 'fa-solid fa-comment-dots';
            });
            // 立繪是動態網址(IDB),只能在這裡掛成 CSS 變數(HTML 字串裡不寫 style)
            _figureOf(worldId, ti).then(f => {
                const el = box.querySelector('[data-fig]');
                if (!f || !el || !box.isConnected) return;
                if (f.sheet) { el.classList.add('sheet'); el.style.setProperty('--wg-fig', 'url("' + f.src + '")'); }
                else el.querySelector('.wg-poster-figimg').src = f.src;
            });

            const meta = (i, total) => '<div class="wg-ev-meta">組隊對談<b>' +
                String(i).padStart(2, '0') + '</b>/ ' + String(total).padStart(2, '0') + '</div>';
            // 🚨標題一律不用第三人稱代名詞:旅人資料沒有性別欄,寫「他」會有一半的人被叫錯。
            const page = (metaHtml, title, prompt, rest) => {
                headEl.innerHTML = metaHtml + '<div class="wg-ev-title">' + _esc(title) + '</div>';
                textEl.innerHTML = prompt ? '<div class="wg-ev-prompt">' + _esc(prompt) + '</div>' : '';
                mainEl.innerHTML = rest || '';
            };
            const choices = (arr) => '<div class="wg-choices">' + arr.map((c, n) =>
                '<button class="wg-choice" data-c="' + c.k + '"><span class="wg-choice-i">' +
                  String(n + 1).padStart(2, '0') + '</span><span class="wg-choice-t">' + _esc(c.t) + '</span></button>').join('') + '</div>';

            let cur = null;   // 目前的「對話」頁畫面(切回對話頁時重畫這個)
            async function joinTeam() {
                t.recruited = true;
                await _saveWorld(w);
                // 隊伍名單即時寫進條目（DIVE 前本來就會寫一次，但玩到一半入隊的人也要馬上算數）
                if (w.entryText) { try { await _writeEntry(w, w.entryText); } catch (e) {} }
                try { if (t.accept) win.LobbyStage.pushNpcHistory(npcKey, { role: 'assistant', content: t.accept }); } catch (e) {}   // 入隊宣言入他的記憶(考題過程不入)
                const sig = box.querySelector('.wg-poster-sig');
                if (sig && !sig.querySelector('.wg-joined')) sig.insertAdjacentHTML('beforeend', '<i class="wg-joined"><i class="fa-solid fa-circle-check"></i> 已入隊</i>');
                _toast(t.name + ' 加入了隊伍');
                if (_winEl && _curDetailId === w.id) _renderDetail(w, 2);   // 面板正開著這個世界→旅人那一步即時刷新
            }
            const renderProfile = () => {
                // 不放 persona 當題幹:下面的欄位表本來就有「性格」那列,擺上面等於同一句印兩次
                page('<div class="wg-ev-meta">旅人檔案</div>', t.name, '',
                    '<div class="wg-prof">' + _profRows(t) + '</div>');
            };
            const renderIntro = () => {
                cur = renderIntro;
                // 對話本體在底部對話框(開場白已seed成預設對話,打字=自由聊);這張海報只管組隊
                if (t.recruited) page('<div class="wg-ev-meta">同行中</div>', '已經同行', '世界門面板的出發編成可以看到隊伍狀態。', '');
                else page('<div class="wg-ev-meta">大廳偶遇</div>', '要不要一起走', t.persona || '',
                    choices([{ k: quiz.length ? 'quiz' : 'join', t: quiz.length ? '聊聊組隊的事' : '邀請入隊' }]));
                mainEl.querySelector('[data-c="quiz"]')?.addEventListener('click', () => { step = 0; goods = 0; renderQuiz(); });
                mainEl.querySelector('[data-c="join"]')?.addEventListener('click', async () => { await joinTeam(); renderResult(true, ''); });   // 舊世界資料沒考題→直接邀
            };
            const renderQuiz = () => {
                cur = renderQuiz;
                const q = quiz[step];
                _sayInDialog(q.q);   // 提問=底部對話框說出來
                const order = q.options.map((_, i) => i);
                for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }   // 洗選項順序,防AI把好答案固定放第一個
                page(meta(step + 1, quiz.length), '等你的回應', q.q,
                    choices(order.map(i => ({ k: i, t: q.options[i].t }))));
                mainEl.querySelectorAll('.wg-choice').forEach(el => el.addEventListener('click', () => {
                    const o = q.options[Number(el.dataset.c)];
                    if (o && o.good) goods++;
                    renderReact(o);
                }));
            };
            const renderReact = (o) => {
                const last = step >= quiz.length - 1;
                cur = () => renderReact(o);
                _sayInDialog((o && o.r) || '……');   // 反應也走對話框
                page(meta(step + 1, quiz.length), '聽完你的回答', (o && o.r) || '……',
                    choices([{ k: 'next', t: last ? '看看這趟要不要一起' : '下一題' }]));
                mainEl.querySelector('[data-c="next"]').addEventListener('click', async () => {
                    if (last) {
                        const ok = goods >= quiz.length;   // 三題全滿意才入隊(定案)
                        if (ok) await joinTeam();
                        renderResult(ok, ok ? t.accept : t.refuse);
                    } else { step++; renderQuiz(); }
                });
            };
            const renderResult = (ok, line) => {
                cur = () => renderResult(ok, line);
                _sayInDialog(line || (ok ? '(答應同行了。)' : '(搖了搖頭,婉拒了。)'));
                page(meta(quiz.length || 1, quiz.length || 1),
                    ok ? '答應同行了' : '頻率沒對上',
                    line || (ok ? '世界門面板的出發編成可以看到隊伍狀態。' : '待會可以再聊一次。'),
                    ok ? '' : choices([{ k: 'retry', t: '再聊一次' }]));
                mainEl.querySelector('[data-c="retry"]')?.addEventListener('click', () => { step = 0; goods = 0; renderQuiz(); });
            };
            // 頁籤只切兩個內容框:海報、外殼、頁籤軌都不重建
            box.querySelectorAll('.wg-tab').forEach(el => el.addEventListener('click', () => {
                box.querySelectorAll('.wg-tab').forEach(x => x.classList.toggle('on', x === el));
                if (el.dataset.tab === 'id') renderProfile(); else (cur || renderIntro)();
            }));
            renderIntro();
            if (startAtProfile) {   // 右鍵進來=直接開在身分頁(對話頁的畫面已經備好,切回去就有)
                box.querySelectorAll('.wg-tab').forEach(x => x.classList.toggle('on', x.dataset.tab === 'id'));
                renderProfile();
            }
        })();
    }

    // ── 🌀 DIVE 穿梭（core/aurelia_dive_ice.js＝實驗室那支原檔）──
    //   outgoing＝要被吸進洞裡的畫面（世界門那一格／章末進門時是劇情畫面）；aimEl＝洞從哪裡開，null＝中間開圓洞。
    //   進完洞（fx.entered）才去送開場指令，之後騎在光路上等：等劇情那邊這一章寫完、開場圖畫完
    //   （VN 的「故事撰寫中」幕布和開場 loading 都收掉、酒館停止生成鈕也收了）才抵達、露出劇情。
    //   loading 的字和「跳過等待」搬到穿梭上面；這段時間底下的校準艙不跑（__AURELIA_DIVE_COVER，vn_loader_chamber.js 看它）。
    //   沒送出去＝fx.cancel()。系統要求減少動態、或 DiveIce 沒載到＝回 null，照舊直接進。
    const DIVE_CAP = 300000, DIVE_QUIET = 4, DIVE_BLIND = 30000;   // 最多等五分鐘／連續幾格(300ms)沒在忙才算好／從頭到尾沒看到在忙最多等多久
    function _ensureDiveStyle(doc) {
        if (doc.getElementById('os-wg-dive-style')) return;
        const st = doc.createElement('style');
        st.id = 'os-wg-dive-style';
        st.textContent =
            '.wg-dive{position:absolute;inset:0;z-index:9000;overflow:hidden;}' +
            '.wg-dive canvas{position:absolute;inset:0;width:100%;height:100%;display:block;}.wg-dive canvas[hidden]{display:none;}' +
            '.wg-dive-hud{position:absolute;left:16px;right:16px;bottom:9%;display:flex;flex-direction:column;align-items:center;gap:12px;pointer-events:none;' +
              'font:12px/1.4 system-ui,sans-serif;letter-spacing:.2em;color:rgba(210,226,255,.75);text-align:center;}' +
            '.wg-dive-hud[hidden]{display:none;}' +
            '.wg-dive-skip{pointer-events:auto;cursor:pointer;min-height:36px;padding:0 18px;border-radius:999px;background:transparent;' +
              'border:1px solid rgba(210,226,255,.3);color:rgba(210,226,255,.7);font:inherit;font-size:11px;letter-spacing:.2em;}' +
            '.wg-dive-skip:hover,.wg-dive-skip:active{border-color:rgba(210,226,255,.6);color:#e6efff;}.wg-dive-skip[hidden]{display:none;}';
        doc.head.appendChild(st);
    }
    function _diveFx(outgoing, aimEl) {
        const D = win.DiveIce || window.DiveIce, doc = win.document;
        const host = doc.getElementById('aurelia-phone-screen');
        if (!D || !D.startDive || !host || !outgoing) return null;
        try { if ((win.matchMedia || window.matchMedia)('(prefers-reduced-motion: reduce)').matches) return null; } catch (e) {}
        _ensureDiveStyle(doc);
        const box = doc.createElement('div');
        box.className = 'wg-dive';
        box.innerHTML = '<canvas hidden></canvas><div class="wg-dive-hud"><span class="wg-dive-txt"></span><button type="button" class="wg-dive-skip" hidden>跳過等待</button></div>';
        host.appendChild(box);
        const hud = box.querySelector('.wg-dive-hud'), txt = box.querySelector('.wg-dive-txt'), skipBtn = box.querySelector('.wg-dive-skip');
        const setCover = on => { win.__AURELIA_DIVE_COVER = on; window.__AURELIA_DIVE_COVER = on; };
        setCover(true);
        let ended = false, timer = 0, ctl = null;
        const vnPanel = () => { const el = doc.getElementById('aurelia-vn-panel'); return (el && el.style.display !== 'none') ? el : null; };
        const release = () => {
            if (ended) return; ended = true;
            clearInterval(timer);
            setCover(false);
            box.remove();
            // 穿梭先收掉、loading 還開著（取消、或等太久）：把校準艙叫回來
            const ld = doc.getElementById('vn-start-loader');
            if (ld && ld.style.display === 'flex') { try { (win.VN_LoaderChamber || window.VN_LoaderChamber)?.start(); } catch (e) {} }
        };
        try {
            ctl = D.startDive({
                canvas: box.querySelector('canvas'), outgoing, aimEl: aimEl || undefined, hold: true,
                // 抵達那刻才知道落定的是誰：劇情畫面開著就是它，不然大廳那一格
                incoming: { animate: (k, o) => (vnPanel() || doc.querySelector('.lobby-left') || host).animate(k, o) },
                reveal() { hud.hidden = true; },
                complete: release,
            });
        } catch (e) { console.warn('[Worldgate] 穿梭起不來，照舊直接進', e); release(); return null; }
        const T = D.T || {};
        const entered = new Promise(r => setTimeout(r, (T.lock || 300) + (T.push || 520) + 60));
        function wait() {
            if (ended) return;
            const t0 = Date.now();
            let seen = false, quiet = 0;
            timer = setInterval(() => {
                if (ended) return clearInterval(timer);
                const V = win.VN_Core || window.VN_Core;
                const ld = doc.getElementById('vn-start-loader');
                const curtain = !!(V && V._writerCurtain), loading = !!(ld && ld.style.display === 'flex');
                const stopBtn = doc.getElementById('mes_stop');   // 酒館正在生成
                const gen = !!(stopBtn && stopBtn.offsetParent !== null);
                const busy = curtain || loading || gen;
                if (busy) { seen = true; quiet = 0; } else quiet++;
                const lab = ld && ld.querySelector('#vn-start-loader-label');
                txt.textContent = (curtain || loading) && lab ? lab.textContent : (gen ? '故事撰寫中…' : '');
                const sk = ld && ld.querySelector('#vn-start-loader-skip');
                const canSkip = loading && sk && sk.style.display !== 'none';
                skipBtn.hidden = !canSkip;
                skipBtn.onclick = canSkip ? (ev => { ev.stopPropagation(); sk.click(); }) : null;
                // 路的顏色：寫稿那段慢慢往上爬到六成，畫圖那段照畫好幾張補滿
                const el = Date.now() - t0;
                let p = .6 * (1 - Math.exp(-el / 45000));
                try { const s2 = loading && V && V.imgPendingStatus ? V.imgPendingStatus() : null; if (s2 && s2.total > 0) p = .6 + .4 * s2.done / s2.total; } catch (e) {}
                ctl.setProgress(p);
                if ((seen && quiet >= DIVE_QUIET) || (!seen && el > DIVE_BLIND) || el > DIVE_CAP) {
                    clearInterval(timer);
                    txt.textContent = ''; skipBtn.hidden = true;
                    ctl.arrive();
                }
            }, 300);
        }
        return { entered, wait, cancel() { if (ctl) ctl(); release(); } };
    }

    // ── 酒館聊天裡那四則世界門指令（世界啟動／暫時下線／回到世界／撤離回程）只改顯示、收成一行 ──
    //   存檔和送給模型的字一個都不動：進門、撤離兩則的原文有好幾處在認（_tripPlans、_planRawChapters、state_schema），
    //   之後每一輪主持 AI 也還要讀到那些規矩。所以只掛一條「僅修改聊天顯示」的酒館正則，不改訊息本身。
    //   🚨 現況已經對就絕不寫：寫正則會讓酒館重載聊天（同 vn_free_mode 的 _setHistoryRegex），無條件寫會一直刷頁。
    //   🚨 一頁只試一次：酒館助手不在時 updateTavernRegexesWith 是空的，不重試；使用者自己停用的那條不再打開。
    const FOLD_RX_NAME = '[世界門] 指令收成一行';
    const FOLD_RX_FIND = '/^\\s*(🌌 NEXUS PARALLAX · (?:世界啟動|暫時下線|回到世界|撤離回程))\\r?\\n━+\\r?\\n\\[System:[^\\n]*?視差世界「([^」\\n]+)」[\\s\\S]*━+\\s*$/';
    const FOLD_RX_TO = '$1 ·「$2」';
    let _foldTried = false;
    async function _ensureFoldRegex() {
        if (_foldTried || _pwa()) return 'skip';
        const th = _th();
        if (!th || !th.updateTavernRegexesWith || !th.getTavernRegexes) return 'skip';
        _foldTried = true;
        let old = null;
        try { old = (th.getTavernRegexes() || []).find(r => r && r.script_name === FOLD_RX_NAME) || null; } catch (e) {}
        if (old && old.find_regex === FOLD_RX_FIND && old.replace_string === FOLD_RX_TO) return 'same';
        await th.updateTavernRegexesWith(rx => {
            const out = (rx || []).filter(r => r && r.script_name !== FOLD_RX_NAME);
            out.push({
                id: (old && old.id) || (th.uuidv4 ? th.uuidv4() : ('wg_fold_rx_' + Math.random().toString(36).slice(2))),
                script_name: FOLD_RX_NAME,
                enabled: old ? old.enabled !== false : true,
                find_regex: FOLD_RX_FIND,
                replace_string: FOLD_RX_TO,
                trim_strings: [],
                source: { user_input: true, ai_output: false, slash_command: false, world_info: false },
                destination: { display: true, prompt: false },
                run_on_edit: true,
                min_depth: null, max_depth: null,
                markdownOnly: true, promptOnly: false, substituteRegex: 0
            });
            return out;
        }, { type: 'global' });
        return 'written';
    }

    // ── DIVE:切書→開場指令注入聊天→收面板 ──
    // 回傳 'sent'（真的送出去了）／'stuck'（塞進去了但沒送出）／'nofield'（連輸入框都找不到）
    // 🚨不能只看「值塞進去了」就當成功:沒開 API 時酒館會鎖住送出鍵,點下去沒反應、文字留在框裡,
    //   但程式已經把這一室標記成「在這個世界」了。使用者只會看到「已進入」的提示,然後什麼都沒發生。
    //   所以點完之後回頭看一眼:框裡還有沒有我們塞的那段。
    // opts.vn＝DIVE／回去那兩條：酒館送出去之後把劇情畫面打開，這一章寫完就在劇情裡播（跟網頁版同一個樣子，穿梭等的就是它）
    async function _toChat(text, opts) {
        if (_pwa()) return _toVn(text);
        try {
            const doc = win.document;
            const ta = doc.querySelector('#send_textarea'), btn = doc.querySelector('#send_but');
            if (!ta) return 'nofield';
            ta.value = text;
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            try { ta.focus({ preventScroll: true }); } catch (e) {}
            if (!btn) return 'stuck';
            btn.click();
            // 送出後酒館會把輸入框清空。等一下再看:還留著就是被擋下來了（送出鍵鎖住）
            await new Promise(r => setTimeout(r, 600));
            const head = String(text).slice(0, 24);
            if (ta.value && ta.value.indexOf(head) >= 0) return 'stuck';
            if (opts && opts.vn) await _openVn();
            return 'sent';
        } catch (e) { console.error('[Worldgate③] 注入聊天失敗', e); return 'nofield'; }
    }
    // 別的面板做完事，把結果直接送進劇情接著寫（線的面板 os_line_panel.js 的 tell）。送法跟 DIVE 同一條，多看兩件：
    //   ① 酒館沒接上模型就先回 'noapi'，不塞字；上一段還在寫回 'busy'
    //   ② 酒館要等每個注入器做完才清空輸入框，常常超過 _toChat 看的那 0.6 秒。「撰寫中」的幕布上來了＝已經開始生成，也算送出
    async function sendToStory(text, opts) {
        if (_pwa()) return _toVn(text);
        const V = win.VN_Core || window.VN_Core;
        let ctx = null;
        try { ctx = win.SillyTavern && win.SillyTavern.getContext ? win.SillyTavern.getContext() : null; } catch (e) {}
        if (ctx && ctx.onlineStatus === 'no_connection') return 'noapi';
        if (V && V._writerCurtain) return 'busy';
        const shown = async () => { if (opts && opts.show) await _openVn(); return 'sent'; };   // 底下不是劇情（從手環打開面板）：送完把劇情畫面打開
        const r = await _toChat(text);
        if (r !== 'stuck') return r === 'sent' ? shown() : r;
        const ta = win.document.querySelector('#send_textarea'), head = String(text).slice(0, 24);
        for (let i = 0; i < 12; i++) {
            if ((V && V._writerCurtain) || !ta || ta.value.indexOf(head) < 0) return shown();
            await new Promise(ok => setTimeout(ok, 200));
        }
        return 'stuck';
    }
    // 🌐 網頁版沒有酒館輸入框：打開劇情畫面，把開場指令當成這段故事的下一句送出去（跟選項框打字送出同一條，VN_Core.sendPlayerLine）。
    //   回 'sent'／'noapi'（還沒設定 AI）／'busy'（劇情那邊正在寫上一段）／'nofield'（劇情畫面打不開）。
    //   不是 'sent' 一律由 _dive 撤回：網頁版沒有「字留在輸入框、設定好再按送出」這條退路，留著只會變成人在世界裡、卻沒有開場。
    async function _toVn(text) {
        try {
            const CC = win.AureliaControlCenter, V = win.VN_Core;
            if (!CC || !CC.showVnPanel || !V || !V.sendPlayerLine) return 'nofield';
            const cfg = (win.OS_SETTINGS && win.OS_SETTINGS.getConfig && win.OS_SETTINGS.getConfig()) || {};
            if (!cfg.url && !cfg.useSystemApi) return 'noapi';
            const ld0 = win.document.getElementById('vn-start-loader');
            if (ld0 && ld0.style.display === 'flex') return 'busy';
            if (!(await _openVn())) return 'nofield';
            return V.sendPlayerLine(text) ? 'sent' : 'busy';
        } catch (e) { console.error('[Worldgate③] 送開場指令失敗（網頁版）', e); return 'nofield'; }
    }
    // 打開劇情畫面、切到劇情那頁；回 false＝打不開
    async function _openVn() {
        try {
            const CC = win.AureliaControlCenter;
            if (!CC || !CC.showVnPanel) return false;
            CC.showVnPanel();
            // 劇情畫面第一次打開要等它長出來（模組還沒載好時 showVnPanel 會等兩秒才 launchApp）；
            //   讀取條是送出那一下才建的，所以等的是劇情頁本身
            for (let i = 0; i < 50 && !win.document.getElementById('page-game'); i++) await new Promise(r => setTimeout(r, 100));
            if (!win.document.getElementById('page-game')) return false;
            try { win.VN_PLAYER && win.VN_PLAYER.switchPage && win.VN_PLAYER.switchPage('page-game'); } catch (e) {}
            return true;
        } catch (e) { return false; }
    }
    // ══ 🚀 啟航封面圖(這趟隊伍的群像,VN 劇情末尾當底圖) ═════════════════
    // 這張圖不另外呼叫模型:主持AI 寫第一層正文的那一輪,手上剛好有隊伍名單與外觀基準,
    //   而且它才剛寫完這些人落地後被改造成什麼樣——那正是這張圖要畫的內容。
    //   另開一支副模型等於把它剛寫過的東西再問一次。
    // 時序剛好:正文一回來就開生,VN 要演好幾分鐘,生圖時間被演出吃掉,走到末尾面板時圖早就在了。
    // 🚨這段規則不包在 <request> 裡:常見的正則會把 <request> 區塊從「系統提示詞」也一起剝掉,
    //   包起來等於主持AI 根本讀不到這段。純文字寫在指令裡最保險。
    // 🚨插圖桶現在掛哪個接口，關鍵詞的寫法就得跟著換：
    //   NAI 吃的是 Danbooru 標籤（小寫底線、逗號分隔），A1111/ComfyUI 那套 (tag:1.5) 權重語法它不認，
    //   人數也不是靠權重壓，而是靠 1girl/2boys 這種人數標籤。寫錯格式＝人數與構圖整個失控。
    function _sceneSvc() {
        try {
            const IM = win.OS_IMAGE_MANAGER || window.OS_IMAGE_MANAGER;
            if (IM && typeof IM.serviceForUse === 'function') return String(IM.serviceForUse('scene') || '').toLowerCase();
            if (IM && typeof IM.serviceFor === 'function') return String(IM.serviceFor('scene') || '').toLowerCase();
            const c = IM && IM.config;
            return String((c && (c.serviceScene || c.serviceLiving || c.service)) || '').toLowerCase();
        } catch (e) { return ''; }
    }
    function _isNaiScene() { return /novelai|nai/.test(_sceneSvc()); }
    // 兩套只差「怎麼寫關鍵詞」，其餘規則（畫什麼、不畫什麼、景別、留白）兩邊完全一樣
    function _launchFmt() {
        return _isNaiScene()
            ? '【關鍵詞寫法：這台是 NovelAI】全部用 Danbooru 標籤:小寫、詞內用底線、之間用逗號;' +
              '不准寫句子、不准用 (tag:1.5) 這種權重括號。\n' +
              '人數用 Danbooru 的人數標籤寫在最前面(1girl、2boys、1boy_1girl 這類),數量要跟你底下列出的角色行數一模一樣。\n' +
              '景別用標籤寫:full_body, wide_shot, from_above, standing。\n'
            : '【關鍵詞寫法】英文關鍵詞、逗號分隔。\n' +
              '人數那一句必須照這個形狀寫成加權:(only N characters in scene:1.5),後面緊接著用英文寫出男女各幾人。' +
              'N 要跟你底下實際列出的角色行數一模一樣。\n';
    }
    function _launchReq() { return _LAUNCH_REQ_HEAD + _launchFmt() + _launchReqTail(); }
    const _LAUNCH_REQ_HEAD =
        // 🚨不講清楚它是什麼,模型會直接把它當場景插圖畫:出來的是「剛才那一幕」——
        //   幾個人圍著同一個東西、鏡頭推到臉上。但這張是面板的固定底圖,每次劇情演完都看到同一張,
        //   綁在某個瞬間本來就不成立。定義成「出發前的集結畫面」它才知道要畫待機而不是事件。
        '\n【啟航攝影】正文全部寫完之後,再輸出一段英文生圖關鍵詞。\n' +
        '🚨這不是劇情插圖,不要畫剛才正文裡發生的事,也不要畫任何正在發生的事件。\n' +
        '這是一張「出發前的集結畫面」:隊伍聚在他們落腳的地方,各自等著出發。' +
        '它是這個世界的固定門面,玩家每結束一段劇情都會再看到同一張,所以畫面不可以綁在某個瞬間上。\n' +
        '規則:\n' +
        '1. 出場人數依當前名單:玩家可以單獨出場,也可以帶 1~4 名隊友。不得固定四人或固定性別比例,不得加入名單以外的人物。\n';
    // 🚨人數怎麼強調要看接口（見 _launchFmt）：只用普通描述寫,壓不過後面那幾行角色描述,生出來常常多人或少人。
    // 🚨要每次 DIVE 都重算（跟 _launchFmt 一樣）：以前是載入時算一次的常數，開頁之後換了插圖接口沒重整，
    //   開頭寫「這台是 NovelAI、用 Danbooru 標籤」，底下的範本卻還是加權那種寫法，兩段打架
    function _launchReqTail() { return (
        '2. 性別只用 male、female;每名角色只寫一次性別與一次種族。\n' +
        '3. 人類標記 human;非人類必須標記明確種族。\n' +
        '4. 保留角色固定外貌;種族、服裝、職業、配件與身體構造跟隨當前世界觀,不得殘留上一個世界的元素。\n' +
        // 玩家指定過身分時,那一行不可以自己換一個:圖跟正文寫的是同一個人才對得上
        '4-1. 玩家如果指定過自己的身分,玩家那一行必須照那個身分寫(種族形態、能力路線、外觀),不可以另外編一個。\n' +
        // 外觀與動作寫在同一行:分成兩段會讓同一個人被描述兩次,重複本身就會讓模型算錯人數
        '5. 每名角色只用一行,行末以分號結尾,不編號、不寫姓名、不重複身分詞。' +
        '同一行裡先寫外觀,接著寫他此刻的待機動作。\n' +
        // 🚨景別要寫死:不明講「看得到腳」模型一律裁到胸口,四張臉塞滿畫面,環境完全看不到,
        //   而且介面沒地方擺。微俯是為了讓人互不遮擋又露出地面——壓成鳥瞰臉會變形,那是地圖不是啟程畫面。
        '6. 鏡頭與景別未指定時一律用 wide shot, full body, head to toe, feet visible, slightly high angle, wide-angle lens, 16:9;單人時同樣要全身入鏡。\n' +
        '7. 多人時角色位於同一個有限空間,彼此之間要留出間隔、互不遮擋、尺寸接近;不得擠成合照、不得只拍上半身,也不得有人站在遙遠背景。\n' +
        // 🚨「能不能一直維持下去」是待機與事件最好用的分界:整理裝備可以一直做,遞東西給誰不行。
        //   這條用性質判斷而不是舉例——舉了例子模型抄的是那個例子的形狀,每個世界都會端出同一套動作。
        '8. 每名角色各自處於等待出發的狀態。動作要是能一直維持下去的那種,不是某個事件的瞬間;' +
        '不得所有人圍著同一個東西、全部看向同一處,也不得兩個人互相對戲。\n' +
        // 地點不給範例:世界差異太大(有的根本沒有「房間」),只講性質讓它自己從世界條件推
        '8-1. 地點是他們在這個世界落腳、準備出發的地方,不是正文裡那個場景。那裡長什麼樣由這個世界自己的條件決定。' +
        '要有明確的空間感,看得出牆面、地面或邊界,不是一片空白或空無一物的背景。\n' +
        '9. 角色那幾行每次提到角色都用「髮色＋性別＋種族」;辨識特徵重複時再加入服裝特徵。禁止 he、she、the other character 這類含糊指代。\n' +
        // 這張圖是面板底圖:頭上與兩側那幾塊要留給介面,人塞滿了介面就沒地方擺、環境也看不到
        '10. 角色高度約佔畫面的一半,站在中間偏下;頭頂上方與左右兩側要留出環境空間,不要讓人物撐滿整個畫面。\n' +
        // 🚨行首那幾個字要正面要求寫出來:講「不要加標題」會被連行首標籤一起省掉(世界門那四行踩過)
        // 🚨標籤與行首都用 ASCII:中文標籤會被寫成簡體,一個字不一樣程式就整組認不到
        '輸出格式如下。標籤與三行的行首都必須原樣照抄下面的英文,不可翻譯、不可改寫、不可換成中文,程式要靠它們認位置:\n' +
        '<LaunchArt>\n' +
        // 微縮模型／等距那組詞擺在最前面:它決定整張圖的取景方式,放後面會被前面的內容詞蓋過去
        (_isNaiScene()
            ? 'Background: diorama, miniature, isometric, from_above, front_view, [畫風標籤], [世界觀標籤], [落腳處的空間標籤], [光線與氣氛標籤], wide_shot, full_body, standing,\n' +
              'Characters: [人數標籤,例如 1girl 或 2boys 這種形狀], \n' +
              '[依當前名單,每名角色一行,行末分號:年齡層 + 性別 + 種族 + 固定外貌 + 這個世界的服裝 + 待機動作,全部用底線標籤 ;]\n' +
              'indoors, waiting, evenly_spaced\n'
            : 'Background: diorama, miniature, isometric, isometric concept, from above, front view, [畫風], [世界觀], [隊伍落腳處的室內或有邊界的空間], [光線與氣氛], wide shot, full body, head to toe, feet visible, slightly high angle, wide-angle lens, 16:9,\n' +
              'Characters: (only [人數] characters in scene:1.5), [男女各幾人的英文寫法],\n' +
              '[依當前名單,每名角色一行,行末分號:a/an + age + gender + species + 固定外貌 + 這個世界的服裝, is + 待機動作 ;]\n' +
              'in the [落腳處] , standing by, waiting to depart, evenly spaced apart\n') +
        '</LaunchArt>\n');
    }
    // 隊伍組成當 key:重進舊世界目前是 0 次 API,不能因為又 DIVE 一次就重生一張圖。
    //   同一組人再進去＝重用上次那張;換過人才重新要一張。
    function _teamKey(w) {
        const names = (w.travelers || []).filter(t => t && t.recruited && !t.gone).map(t => String(t.name)).sort();
        return names.length ? names.join('/') : '(單人)';
    }
    function _needLaunchArt(w) {
        return !w.launchArt || !w.launchArt.url || w.launchArt.teamKey !== _teamKey(w);
    }
    // 開標籤取最後一個(思考鏈會先把標籤名唸一遍)、缺結束標籤照樣收到結尾(那正是被截斷的情況)。
    // 🚨標籤用 ASCII:中文標籤會被模型寫成簡體(它的思考鏈本來就常常是簡體,早期整包混進過世界書條目),
    //   差一個字就整組認不到。中文那兩個仍然收——預設或破甲裡若已經寫過,不必為了這件事改設定。
    // 三道都沒中就靠長相:那三行的行首本身就是判準,模型連標籤都省掉時還撿得回來。
    const _LAUNCH_TAGS = ['LaunchArt', '啟航攝影', '启航摄影'];
    function _pickLaunchBlock(text) {
        const s = String(text || '');
        for (let i = 0; i < _LAUNCH_TAGS.length; i++) {
            const tag = _LAUNCH_TAGS[i];
            const open = new RegExp('<\\s*' + tag + '[^>]*>', 'gi');
            let m, at = -1, len = 0;
            while ((m = open.exec(s))) { at = m.index; len = m[0].length; }
            if (at < 0) continue;
            const rest = s.slice(at + len);
            const end = rest.search(new RegExp('<\\s*/\\s*' + tag + '\\s*>', 'i'));
            return (end >= 0 ? rest.slice(0, end) : rest).trim();
        }
        // 標籤全省時的最後一道:從 Background 那行收到結尾。角色行的數量不固定,
        // 用空行當邊界會在模型多打一個換行時把名單砍掉一半 → 寧可多收,後面再按行過濾。
        const shape = s.match(/Background\s*:[\s\S]*$/i);
        return shape ? shape[0].trim() : '';
    }
    // 各行合成一段送進生圖。標籤行首留著沒關係(拿去 ComfyUI 對照過的就是這個長相),
    //   但把說明性的方括號殘留清掉,免得模型沒填的欄位原樣進了關鍵詞。
    // 🚨中文行一律丟掉:送進去的是英文關鍵詞,中文只可能是模型自己加的說明或收尾句。
    //   標籤全省時是從 Background 收到結尾的,那條路最容易把後面的中文一起撿進來。
    function _cjkRatio(s) {
        const t = String(s).replace(/\s/g, '');
        if (!t) return 0;
        return (t.match(/[一-鿿]/g) || []).length / t.length;
    }
    function _launchPrompt(block) {
        const lines = String(block || '').split('\n')
            .map(x => x.trim())
            .filter(x => x && !/^[<\[]/.test(x) && _cjkRatio(x) < 0.2);
        // 🚨模型把範本原樣抄回來時,角色那行是「[依當前名單,每名角色一行…]」,開頭是方括號會先被上面濾掉
        //   → 只剩兩行標籤就是「這趟沒有真的產出」,別送去生圖。用字數當判準擋不住:
        //   方括號拿掉之後標籤行本身就有四十幾個字。
        if (!lines.some(x => !/^(?:Background|Characters)\s*:/i.test(x))) return '';
        const t = lines.join(' ').replace(/\[[^\]]*\]/g, '').replace(/\s{2,}/g, ' ').trim();
        return t.length > 40 ? t : '';
    }
    async function _genLaunchArt(w, promptText) {
        const IM = win.OS_IMAGE_MANAGER || window.OS_IMAGE_MANAGER;
        if (!IM || typeof IM.generate !== 'function') return false;
        let url = '';
        // 走插圖桶(scene):它會自動套高清修復與修臉,群像要的正是這個;背景桶那條是給無人場景用的
        // 🚨尺寸傳進去會蓋掉圖片設置裡的預設值(那邊是 1024×1024 ≈ 105 萬像素)。
        //   原本給 1024×576 只有 59 萬像素,跌破模型的原生解析度 → 整張糊掉,
        //   高清修復救不了(它是放大已經糊掉的東西,補不回一開始就沒生出來的細節)。
        //   1344×768 是同一個比例(1.75)但像素回到 103 萬,構圖不變、清晰度回來,兩邊都還是 64 的倍數。
        // extraNegative 是「追加」不是覆蓋:使用者在圖片設置裡調好的負向詞照樣生效,這裡只多擋景別。
        // 🚨拉遠視角光靠正向詞不夠,模型的預設構圖偏好就是特寫;負面把特寫那幾種說法一起擋掉才穩。
        const CLOSE_NEG = 'close-up, extreme close-up, portrait, bust shot, head shot, cropped legs, cropped body, out of frame, faces filling the frame';
        // 跟概念圖共用同一組尺寸(理由寫在那個常數上面):同比例、不跌破原生解析度、不踩 NAI 的免費上限
        try { url = await IM.generate(promptText, 'scene', { width: _ART_W, height: _ART_H, extraNegative: CLOSE_NEG, use: 'scene' }) || ''; }
        catch (e) { console.warn('[Worldgate③] 啟航圖生成失敗', e && e.message); return false; }
        if (!url) return false;
        if (url.indexOf('blob:') === 0) {   // blob: 重載就失效 → 轉 dataURL 才存得住
            try {
                const blob = await (await fetch(url)).blob();
                url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result)); fr.onerror = () => r(''); fr.readAsDataURL(blob); });
            } catch (e) {}
        }
        if (!url) return false;
        w.launchArt = { teamKey: _teamKey(w), url: url };
        await _saveWorld(w, ['launchArt']);
        console.log('[Worldgate③] 🚀 啟航圖已存入「' + w.name + '」(' + w.launchArt.teamKey + ')');
        return true;
    }
    // 訊息落地就掃。掛在這裡而不是 VN 那邊:要判斷「現在在哪個世界、這組隊伍有沒有圖了」,
    //   那兩份資料都在世界門手上。
    // 🎬 主持AI 忘了寫啟航段落時的補救：不等它，改用副模型照「世界＋這趟隊伍」自己寫一段
    //   Background/Characters 關鍵詞，再走原本那條生圖路。跟自動那條共用 _genLaunchArt，
    //   所以尺寸、負向詞、存檔方式完全一致。
    async function _makeLaunchArt(w) {
        const team = (w.travelers || []).filter(t => t && t.recruited && !t.gone);
        if (!team.length) return { ok: false, msg: '隊伍還沒有人，先去大廳找人同行' };
        const who = team.map(t => '- ' + t.name + '：' + (t.sprite || t.look || t.persona || t.job || '')).join('\n');
        const prompt =
            '照下面的世界與隊伍，寫一張「出發前的合照」的生圖關鍵詞。只回傳純 JSON：\n' +
            '{"bg":"{場景的英文關鍵詞，逗號分隔}","chars":"{每個人的外觀英文關鍵詞，同一行逗號分隔}"}\n' +
            (_isNaiScene()
                ? '全部用 Danbooru 標籤：小寫、詞內用底線、之間用逗號，不要句子、不要權重括號；人數用 1girl/2boys 這種人數標籤。\n'
                : '全部用英文關鍵詞，不要句子、不要畫風或畫質詞、不要鏡頭術語。\n') +
            '【世界】' + w.name + '：' + (w.concept || '') + '（風格:' + (w.style || '') + '）\n' +
            '【這趟隊伍】\n' + who;
        const r = await _callAI(prompt, '世界門補生啟航圖', 'worldgate_launchart', false, false, true);
        const bg = (r && r.bg) ? String(r.bg) : '';
        const ch = (r && r.chars) ? String(r.chars) : '';
        if (!bg && !ch) return { ok: false, msg: '關鍵詞沒寫出來，再試一次' };
        // 跟主持AI 那條同樣的長相：Background/Characters 兩段接起來送生圖
        const p = ('Background: ' + bg + ', Characters: ' + ch).replace(/\s{2,}/g, ' ').trim();
        const ok = await _genLaunchArt(w, p);
        return ok ? { ok: true, msg: '啟航群像已生好' } : { ok: false, msg: '生圖失敗，看看圖片設置的連線' };
    }
    let _launchBusy = false;
    async function _scanLaunchArt(text) {
        if (_launchBusy) return;
        const id = await _getCurrentId();
        if (!id) return;                                   // 不在視差世界裡
        const worlds = await _get(K_WORLDS, []);
        const w = worlds.find(x => x.id === id);
        if (!w || !_needLaunchArt(w)) return;              // 這組隊伍已經有圖了
        const block = _pickLaunchBlock(text);
        if (!block) return;
        const p = _launchPrompt(block);
        if (!p) return;
        _launchBusy = true;
        try { await _genLaunchArt(w, p); } finally { _launchBusy = false; }
    }
    // 🏅 主持AI 發的成就名對得上清單就標記完成;對不上的完全不管——那是既有的即興成就,
    //   照樣走原本的柴郡／愛麗絲歸檔,跟這裡互不干擾。所以成就系統本體一行都不用改。
    // 比對前把標點與空白洗掉:它偶爾會多加引號或全形空格,那不該算成不同的成就。
    function _achvKey(s) {
        return String(s || '').replace(/[\s　「」『』"'·・,，。、.!！?？~～:：;；\-—_()（）\[\]【】]/g, '').toLowerCase();
    }
    async function _scanAchv(text) {
        const id = await _getCurrentId();
        if (!id) return;
        const worlds = await _get(K_WORLDS, []);
        const w = worlds.find(x => x.id === id);
        const list = _achvCoded(w);
        if (!list.length) return;
        // 整段抓下來自己切:[Achievement|表情|名|描述|代碼]，代碼是視差世界才有的第五段(必填,對不上填 none)
        const got = [];
        const re = /\[Achievement\|([^\]]*)\]/gi;
        let m;
        while ((m = re.exec(String(text || '')))) {
            const seg = m[1].split('|').map(s => s.trim());
            got.push({ name: seg[1] || '', code: seg[3] || '' });
        }
        if (!got.length) return;
        const done = Object.assign({}, w.achvDone || {});
        let hit = 0;
        got.forEach(g => {
            // 代碼優先(繁簡/改寫都不影響);沒帶代碼時退回原本的洗字比對,
            // 名字欄被它直接填成代碼的情況也認(不同模型理解不同,兩種都收)
            let t = null;
            if (_ACHV_CODE_RE.test(g.code)) t = list.find(x => x.code.toLowerCase() === g.code.toLowerCase());
            if (!t && _ACHV_CODE_RE.test(g.name)) t = list.find(x => x.code.toLowerCase() === g.name.toLowerCase());
            if (!t && g.name) t = list.find(x => _achvKey(x.name) === _achvKey(g.name));
            if (t && !done[t.name]) { done[t.name] = Date.now(); hit++; }
        });
        if (!hit) return;
        w.achvDone = Object.assign({}, ((await _worldById(w.id)) || w).achvDone || {}, done);   // 疊在最新那份上
        await _saveWorld(w, ['achvDone']);
        console.log('[Worldgate③] 🏅「' + w.name + '」達成 ' + hit + ' 條世界成就');
    }
    // ══ 🩺 每輪自我確認（照 AVS 的作法）══════════════════════════════
    // 🚨🚨世界書的狀態跟其他系統不同層級:別的地方掉鏈子只是畫面顯示錯,這裡掉鏈子是
    //   主持AI 直接讀到別的世界(或什麼都讀不到)——錯的是生成內容本身,而且玩家看不出來。
    //   所以不能只靠「換聊天室的事件來了寫一次」,那一次寫錯就一直錯到底。
    // AVS 是每次要用資料前都比對一次快取歸不歸這一室,不對就重讀。這裡照抄那個習慣:
    //   每則訊息落地都驗一次「書掛對了嗎、燈亮對了嗎」,不對才寫。
    //   兩支底層都有「已經是對的就不寫」的守衛,所以驗歸驗,不會反覆寫世界書或綁定。
    //   順帶也修得掉使用者自己在世界書面板手動撥過的燈。
    async function _verifyWorldState() {
        if (!_cid() || _busy) return;   // 問不到或面板正忙 → 這輪不動（問不到不等於沒有）
        let id = '';
        try { id = await _getCurrentId(); } catch (e) { return; }
        try {
            const g = _gate();
            if (g) { if (id) await g.enterParallax(); else await g.exitParallax(); }
        } catch (e) {}
        await _syncFreeMode();
        try { await _syncWorldLamps(id, '每輪確認'); } catch (e) {}
        try { await _syncWorldPacks(); } catch (e) {}   // 🧾 別的世界的狀態欄有沒有收好（舊資料第一次會在這裡認）
        try { await _syncLooks(); } catch (e) {}
        try { await _upgradeAchvBlock(id); } catch (e) {}
        try { await _upgradePlanBlock(id); } catch (e) {}
    }
    // 🌳 岔路代號和 [Branch]／[Ending] 的標記說明是 10-29 才加進條目的（_planBlock）→ 之前展開的白板企劃世界，
    //   酒館裡那條條目還是舊那份：主持AI 不知道要標記，岔路圖永遠不會亮（舊劇本要能繼續跑）。
    //   跟成就那條同一招：條目原文重寫一次（不叫模型），存版號，每個世界只做一次。網頁版的條目是組提示詞時現組的，本來就是新的。
    //   每輪確認＋換聊天室／開機那次都會叫：打開聊天室的第一章就用得上，不用等第一章寫完
    const PLAN_BLOCK_V = 4;   // 1=10-29 岔路代號＋標記 2=10-31 結局之後不再派新任務（已經走到結局的世界要重寫一次才帶得到） 3=11-18 場記表（開著的話條目換成場記那份；關著照舊） 4=11-18 晚 結局只算這件事（世界照轉、不提醒撤離）
    async function _upgradePlanBlock(id) {
        if (!id || _pwa()) return;
        const w = await _worldById(id);
        if (!w || !w.entryText || !_planTree(w)) return;
        if (w.planBlockV === PLAN_BLOCK_V) return;
        if (!(await _writeEntry(w, w.entryText))) return;
        w.planBlockV = PLAN_BLOCK_V;
        await _saveWorld(w, ['planBlockV']);
        console.log('[Worldgate③] 🌳「' + w.name + '」的條目換上岔路代號和標記說明');
    }

    // 成就取名規則改寫過（見 _achvBlock）→ 已經落地的條目還是舊那份,主持AI 讀到的也還是舊的。
    //   重擬成就會換掉整份清單(還要燒一次 API),這裡只是把條目原文重寫一次:清單不動、不花錢。
    //   每個世界只做一次(存版號),做完就不再碰世界書。
    const ACHV_BLOCK_V = 5;   // 3=名字欄填代碼 4=多接一段(選填) 5=固定五格,對不上填 none
    async function _upgradeAchvBlock(id) {
        if (!id) return;
        const worlds = await _get(K_WORLDS, []);
        const w = worlds.find(x => x && x.id === id);
        if (!w || !w.achv || !w.entryText) return;
        if (w.achvBlockV === ACHV_BLOCK_V) return;
        const okDone = await _writeEntry(w, w.entryText);
        if (!okDone) return;
        w.achvBlockV = ACHV_BLOCK_V;
        await _saveWorld(w);
        console.log('[Worldgate③] 🏅「' + w.name + '」的成就取名規則已更新到條目裡');
    }
    function _initLaunchHook() {
        // 網頁版的「一章寫完」＝ OS_DB.saveVnChapter 發的 VN_CHAPTER_SAVED（向量記憶、人物檔案也接這個）
        if (_pwa()) {
            win.addEventListener('VN_CHAPTER_SAVED', async (e) => {
                try {
                    const d = (e && e.detail) || {};
                    if (!d.storyId || d.storyId !== _cid()) return;   // 不是這段故事（小劇場那類換過編號的）就不管
                    await _verifyWorldState();
                    await _scanAchv(d.content || '');
                    await _scanPlan(d.content || '', d.id);
                    await _scanPlace(d.content || '');
                    await _scanLaunchArt(d.content || '');
                } catch (err) {}
            });
            console.log('[Worldgate③] 🚀 啟航圖便車已掛載（網頁版）');
            return;
        }
        // 酒館事件還沒好（或 OS_API 晚一步載好、_pwa() 還判斷不出來）：等一下再看是哪一邊
        if (!win.eventOn || !win.tavern_events) { setTimeout(_initLaunchHook, 1000); return; }
        const ev = win.tavern_events;
        if (!ev.MESSAGE_RECEIVED) return;
        win.eventOn(ev.MESSAGE_RECEIVED, async function (messageId) {
            try {
                if (win.__AURELIA_SUMMARIZING) return;     // 🚫 大總結的呼叫也發這個事件,別跟著生圖
                const msgs = await win.TavernHelper?.getChatMessages?.(messageId);
                const m = msgs && msgs[0];
                if (!m || m.is_user) return;
                const _t = m.message || m.mes || '';
                await _verifyWorldState();    // 🩺 每輪先確認書掛對了沒:錯的話下一輪主持AI 就讀到別的世界
                await _scanAchv(_t);          // 先記成就:生圖那支會等好幾十秒,不要卡著它
                await _scanPlan(_t);          // 🌳 岔路、結局的標記
                await _scanPlace(_t);         // 📚 書：劇情走到另一個地方了沒
                await _scanLaunchArt(_t);
            } catch (e) {}
        });
        console.log('[Worldgate③] 🚀 啟航圖便車已掛載');
    }
    _initLaunchHook();

    // 🚨換聊天室要重新對燈:條目的常駐燈是全域的,「人在哪個世界」卻是每個聊天室各自的。
    //   沒有這一條的話,舊世界的燈會一直亮著,新聊天室生成世界時整份被餵進去(實測撞到)。
    //   _syncWorldLamps 自己有「已經是對的就不寫」的守衛,所以重複觸發不會反覆寫世界書。
    function _initChatHook() {
        // 網頁版沒有換聊天室事件：「這段在哪個世界」跟故事 id 走，開機對一次、之後每章寫完（_initLaunchHook）再對
        if (_pwa()) { setTimeout(() => { _verifyWorldState().catch(() => {}); }, 3000); return; }
        if (!win.eventOn || !win.tavern_events) { setTimeout(_initChatHook, 1000); return; }
        const ev = win.tavern_events;
        if (!ev.CHAT_CHANGED) return;
        let _retried = false;
        const _resync = async () => {
            // 🚨🚨「問不到」不等於「不在任何世界」。這支會把燈全關、還把書切回主世界,
            //   而 DIVE 當下正好會撞上:切書要寫角色卡綁定 → 酒館重載聊天 → 觸發換聊天事件,
            //   這時聊天室識別可能還沒回來、所在世界也還沒寫進去 → 剛進去的世界立刻被關燈。
            //   搬家那支本來就有這道防線,校正這支漏了(實測:DIVE 完三個世界條目全滅)。
            //   面板正在跑展開或 DIVE 時也別插手:它自己會把狀態設好,中途搶著校正只會打架。
            if (!_cid() || _busy) {
                if (!_retried) { _retried = true; setTimeout(() => { _retried = false; _resync(); }, 3000); }
                return;   // 只補排一次,不要變成無限重試
            }
            try { await _migrateCurrent(); } catch (e) {}
            let id = '';
            try { id = await _getCurrentId(); } catch (e) {}
            // 🚨切書狀態綁在角色卡上，「人在哪個世界」綁在聊天室 → 兩者會脫節：
            //   在 A 室進了世界(表世界主書被卸下)，換到沒進過世界的 B 室，綁定還停在視差模式，
            //   B 室等於連表世界書都沒有。所以換室時把綁定校正回這個聊天室該有的樣子。
            //   兩支都有「已經是這個狀態就不寫」的守衛，非奧瑞亞卡也會自己拒絕，不會反覆寫綁定。
            try {
                const g = _gate();
                if (g) { if (id) await g.enterParallax(); else await g.exitParallax(); }
            } catch (e) {}
            await _syncFreeMode();
            try { await _syncWorldLamps(id, '換聊天室'); } catch (e) {}
            try { await syncTheme(); } catch (e) {}
            try { await _upgradePlanBlock(id); } catch (e) {}   // 舊世界的條目換上岔路標記說明（只做一次）
            try { await _syncWorldPacks(); } catch (e) {}   // 🧾 這一室收著的狀態欄對一次（打開那段聊天就會收好，不用等下一章）
            try { await _syncLooks(); } catch (e) {}
        };
        // 延遲是等酒館把 chatId 切過去,太早讀到的還是上一個聊天室(同 vn_free_mode 的作法)
        win.eventOn(ev.CHAT_CHANGED, () => { setTimeout(_resync, 800); });
        setTimeout(_resync, 3000);   // 開機也對一次:上一輪關掉時停在哪個世界不算數
        setTimeout(() => { _ensureFoldRegex().catch(e => console.warn('[Worldgate] 指令收成一行的正則沒掛上', e)); }, 6000);
        console.log('[Worldgate③] 🔄 換聊天室自動對燈已掛載');
    }
    _initChatHook();

    // fromHome＝收到通知那條（_diveFromInvite）：上一章主角已經在奧瑞亞戴上頸環，這一章從上線那一刻寫起（跟回程章三段對稱）。
    //   🚨「進入視差世界「名字」」這幾個字兩種都要有：撤離時 _tripPlans 靠它認這一趟從哪一樓開始
    function _divePrompt(w, fromHome, looks) {
        const teamAll = (w.travelers || []).filter(t => t.recruited && !t.gone);
        const team = teamAll.filter(t => !t.home);
        const homeTeam = teamAll.filter(t => t.home);
        const teamStr = team.length
            ? team.map(t => '- ' + t.name + '(' + t.job + '):' + t.persona + ';擅長' + t.skill + _bondNote(t)).join('\n')
            : '(沒有大廳招募的旅人)';
        // 熟人只點名＋一句理由:完整檔案在世界條目裡常駐,開場指令再抄一份等於同一份資料餵兩遍
        const homeStr = homeTeam.length
            ? homeTeam.map(t => '- ' + t.name + (t.bring ? '(' + t.bring + ')' : '')).join('\n')
            : '';
        // 外觀基準跟著開場指令一起送：[Avatar] 那幾行就是在這一輪輸出的,慢一步就定型成另一個人了
        //   looks＝熟人和玩家在奧瑞亞那張立繪當初照哪段長相畫的（旅人自己有 sprite）
        const lk = looks || {}, me = _playerName();
        const lookStr = team.filter(t => t.sprite).map(t => '- ' + t.name + ':' + t.sprite)
            .concat(teamAll.filter(t => !(t.sprite && !t.home) && lk[t.name]).map(t => '- ' + t.name + ':' + lk[t.name]))
            .concat(me && lk[me] && !w.pc ? ['- ' + me + '(玩家):' + lk[me]] : []).join('\n');
        // 劇情規矩是「出場過的不再寫 [Avatar]」，他們在大廳早就出場過 → 要點名，不然沒人寫、畫面上還是原本那身衣服
        let sub = 0; const no = () => '0-' + (++sub) + '. ';   // 編號要連續:跳號會讓模型去找一條不存在的
        const dressWho = teamAll.map(t => String(t.name || '')).concat(me).filter(Boolean);
        const job = w.book ? _jobCard(w) : null;   // 出發頁接下的那件委託
        return '🌌 NEXUS PARALLAX · 世界啟動\n' +
            '━━━━━━━━━━━━━━━━━━━━━\n' +
            (fromHome ? '[System:玩家在奧瑞亞戴上頸環上線,經過純白大廳進入視差世界「' + w.name + '」]\n'
                      : '[System:玩家從純白大廳進入視差世界「' + w.name + '」]\n') +
            '世界概念:' + w.concept + '(' + (w.genre ? '題材:' + w.genre + ' ' : '') + '風格:' + w.style + ')\n' +
            (team.length || !homeTeam.length ? '同行旅人:\n' + teamStr + '\n' : '') +
            (homeStr ? '玩家從奧瑞亞帶來的熟人(有共同過去,不是初次見面,檔案見世界條目):\n' + homeStr + '\n' : '') +
            (lookStr ? '\n進門前的原樣(外觀基準,跨世界固定):\n' + lookStr + '\n' : '') +
            (w.spawn ? '降生地:' + w.spawn + '(玩家指定,開場就從這裡起)\n' : '') +
            (job ? '玩家衝著來的事:' + (job.title || '') + '(' + (job.people || []).map(x => x.name).join('、') + ',住在' + job.place + ';檔案見世界條目「住在這裡的人」)\n' : '') + '\n' +
            '【指令】\n' +
            // 開場就是玩家第一眼看到身體已經轉化的地方——身體轉化要在這裡當場發生,不能等世界檔案裡寫過就算數
            '0. 玩家與同行旅人都是從奧瑞亞進來的人類,抵達時會依這個世界的法則被改造成能在這裡生存的形態(' + (w.book ? '條目裡「身體」那節寫的那個' : '世界檔案第三節寫的那個') + ')。' +
            '開場必須寫出他們發現自己身體變了的那一刻,之後全篇都用改造後的身體描寫他們——不要讓人類身體靠裝備在這個世界裡通行。\n' +
            // 🚨玩家指定的身分要緊接在指令0後面:身體改造就是在那條裡決定的,隔太遠會被當成背景資訊忽略。
            //   措辭一定要硬——寫成「可參考」「盡量」會被當裝飾(抽種子的偏好詞吃過這個虧)。
            (w.pc ? no() + '【玩家指定的身分·最高優先】玩家這一趟要當的是:' + w.pc + '。' +
                '這是玩家自己決定的,不是給你參考的建議。改造後的形態、能力路線與外觀一律照這個寫,' +
                '不可以換成別的種族、別的職業,也不可以改成你覺得更合適或更符合這個世界的版本。' +
                '如果它跟這個世界的法則看起來有衝突,要用這個世界自己的說法讓它成立(當地人怎麼稱呼這種人、' +
                '這種能力在這裡算什麼),而不是把它改掉。\n' : '') +
            // 改造的是種族形態與衣著,不是換一個人:髮色髮型/瞳色/年齡/體型是這個旅人跨世界的身分認得出來的地方
            (lookStr ? no() + '上面的「原樣」是每個人本人的樣貌。描寫他們、或輸出 [Avatar] 那行時,' +
                '髮色髮型、瞳色、年齡檔、體型一律照那串寫,不可另編一個人;種族形態寫改造後的樣子;' +
                '服裝依這個世界的民族與職業改寫,不必照抄視差那套便服。\n' : '') +
            (dressWho.length ? no() + '【進門後要重寫外觀】「出場過的角色不再輸出 [Avatar]」這條這一章對這幾位不算:' + dressWho.join('、') + '。' +
                '他們原本的圖是進門前的身體和衣服,在這個世界不能用。這一章的 ChapterCard 裡每一位都要重新輸出一行 [Avatar|…],寫抵達後固定下來的樣子:改造後的身體特徵、這個世界的衣服,不寫進門前的衣服。\n' : '') +
            (fromHome ? '1. 上一章玩家已經在奧瑞亞戴上頸環。這一章從上線那一刻寫起,照順序演:意識離開奧瑞亞的身體、純白大廳出現;' +
                    '在大廳的世界門前由導覽員送進門' + (teamAll.length ? '(同行旅人在大廳會合)' : '') + ';穿過門,抵達「' + w.name + '」。' +
                    '上線和大廳這兩段要演出來但不用長,不要開場就已經人在世界裡。抵達後以世界檔案為準,從' : '1. 以「' + w.name + '」的世界檔案為準,從') +
                (w.spawn ? '「' + w.spawn + '」' : '入口區域') + '開場,描寫玩家(與同行旅人)抵達時的所見所感。' +
            (w.genre ? '全篇用「' + w.genre + '」的語彙書寫,不得混入不屬於此題材的科技或現代說法。' : '') + '\n' +
            '2. 遵循視差跑團主持規範:不強推主線、只描述可感知資訊、事件制推進。' +
            '世界檔案裡的法則與危機是這個地方的背景質地,不是玩家的任務——不要拿它當開場鉤子逼玩家表態或選邊,玩家要在這裡做生意、找人、閒晃都可以。\n' +
            // 🚨不講的話模型會套「玩家＝主角＝隊長」的預設,四個旅人變成等指令的工具人。
            //   他們是各自報名、在大廳湊在一起的陌生人,身上本來就有自己的目標與翻臉條件(條目裡都寫了)。
            (homeTeam.length ? '2-2. 玩家帶來的熟人跟玩家早就認識,開場不要寫成初次見面、不要重新自我介紹;' +
                '稱呼、講話方式、彼此的心結照世界條目裡他們的檔案寫。他們也不是玩家的部下,交情不等於服從。\n' : '') +
            (team.length ? '2-1. 同行旅人不是玩家的部下,也沒有推舉玩家當隊長。他們各自有自己的目標與底線,' +
                '對玩家的信任要靠相處累積,不會因為玩家開口就照做。' +
                '不要讓他們主動請示、等候指令、或把決定權推給玩家;他們有意見會自己講,不同意會自己說,' +
                '也可以自己去做想做的事。玩家要他們配合,得用說服、交換或交情換來。' +
                '他們也不必時刻跟在玩家身邊——分頭行動、各辦各的事、晚點再會合,都是正常的相處方式。\n' : '') +
            (job ? '2-3. 玩家是衝著上面那件事來的,但沒有人委託玩家、玩家也不用交差:那件事照它自己的步調在附近發生,開場落地後讓玩家碰得到第一個線頭(那個人在場、有人提起他、或看得到他的事留下的痕跡);' +
                '不要寫成接下任務、談酬勞、回報進度,也不要替玩家接手、不要一開場就把事情講完,祕密照舊不要讓他自己說出來。\n' : '') +
            '3. 開場結尾給出眼前可見的幾個方向或機會,然後停下等待玩家行動。\n' +
            // 🚨開場指令本身是一大段散文,不點名格式的話模型會照著這個調性寫下去,整章變成小說敘述體,
            //   面板讀不到標記就只顯示一大塊文字。這裡只給錨點,完整規範照這張卡自己那份走——
            //   在這裡複述整份規範,規範一改這邊就變成過期的第二版本。
            '4.【輸出格式】用 VN 面板格式輸出,不是小說。角色說話一律走 [Char|…] 那種行,' +
            '章節開頭給 [Chapter|…],立繪、場景、背景等標記照這張卡既有的 VN 規範走。' +
            '不要把對白與敘述混成整段散文。\n' +
            // 這組隊伍已經有封面就不要再帶這段:重進舊世界本來是 0 次 API,不能每次 DIVE 都多背一份規則
            (_needLaunchArt(w) ? _launchReq() : '') +
            '━━━━━━━━━━━━━━━━━━━━━';
    }
    async function _dive(w, opts) {
        const fromHome = !!(opts && opts.fromHome);
        const gate = _gate();
        if (!gate) return { ok: false, msg: '切書模組不可用' };
        await _freshen(w);
        const r = await gate.enterParallax();
        if (!r.ok) return r;
        // 🚨自由模式要在開場指令送出「之前」切好:送出的下一瞬間酒館就開始組 prompt 讀世界書,
        //   晚一步＝第一章是在固定版總綱下生成的,整章都會帶表情格(同下面點燈那條的理由)。
        await _syncFreeMode();
        // 隊伍在按下 DIVE 這刻定案(下面馬上 _clearTravelers 清場,之後不會再變)
        // → 先把條目的旅人區塊刷成「這趟真正同行的人」,免得開場指令說單人行動、世界檔案裡卻躺著沒招募的人。
        if (w.book) w.at = w.spawn || _bookLanding(w);   // 📚 每一趟從選的落腳地開始（上一趟走到哪不算）
        if (w.entryText) { try { await _writeEntry(w, w.entryText); } catch (e) { console.warn('[Worldgate] DIVE 前更新世界條目失敗', e); } }
        // 🚨🚨點燈一定要在送出之前。送出去的下一瞬間酒館就開始組 prompt 讀世界書,
        //   晚一步點燈＝第一章是在「條目還關著」的狀態下生成的(實測日誌:送出 08:42:52、點燈 08:42:53)。
        //   這個順序以前是對的,是後來在送出那支加了「確認有沒有真的送出去」的等待才被推到後面。
        // 這個聊天室從此屬於這個世界（app_data 是 chat-scope，換聊天室就換世界、回來還原）
        //   → 依題材撥 VN 指令的模組開關：奇幻世界不給手機、和平題材不給戰鬥、BGM 換成對應那條
        await _setCurrentId(w.id);
        await _syncWorldLamps(w.id, 'DIVE');   // 這個世界改成常駐、其餘關掉——不靠關鍵字，也不用人記得切
        try { window.WORLD_RULES && window.WORLD_RULES.sync('DIVE'); } catch (e) {}
        // 這一趟從這刻開始：撤離時這之後劇情寫進日曆、還沒赴的約定算那個世界的（_tripPlans）
        //   home＝進門這刻奧瑞亞的時間：撤離時照「世界裡的時間流速」算回去（_homeClockBack）
        try {
            const c = _cid();
            let home = null;
            try { const S = win.OS_MC_STATUS || window.OS_MC_STATUS; home = (S && S.clockNow) ? await S.clockNow() : null; } catch (e) {}
            if (c) await _set(K_TRIP, { id: w.id, at: Date.now(), home: (home && home.date) ? home : null }, c);
        } catch (e) {}
        let looks = {};
        try { const L = win.OS_WG_LOOKS || window.OS_WG_LOOKS; if (L) looks = await L.homeLooks(_crew(w).filter(t => t.home || !t.sprite).map(t => String(t.name)).concat(_playerName() || [])); } catch (e) {}
        const sent = await _toChat(_divePrompt(w, fromHome, looks), { vn: true });
        if (sent === 'nofield' || (_pwa() && sent !== 'sent')) {
            await gate.exitParallax();
            await _syncFreeMode();
            await _setCurrentId(''); await _syncWorldLamps('', '撤離');   // 進不去就把剛點的燈收回來
            const why = { noapi: '還沒設定 AI（設置 → AI 模型），設定好再 DIVE 一次', busy: '劇情那邊正在寫上一段，等它寫完再 DIVE 一次',
                          nofield: _pwa() ? '劇情畫面打不開' : '找不到酒館輸入框' };
            return { ok: false, msg: (why[sent] || why.nofield) + '，已切回主世界' };
        }
        // stuck=文字塞進去了但送不出去(通常是還沒設定 API,送出鍵被鎖著)。
        //   世界照樣算進去了——只要開好 API 再按送出就接得上,不必重來一次。
        //   但一定要講清楚,不然畫面只顯示「已進入」,使用者會以為是程式壞了。
        w.visits = (w.visits || 0) + 1;
        // 🚪 進的就是通知的那扇（不管是章末自己進、還是玩家在詳情頁直接 DIVE）：通知用掉了
        try { const inv = await _get(K_INVITE, null, _cid()); if (inv && inv.id === w.id) await _setInvite(null); } catch (e) {}
        await _saveWorld(w, ['visits', 'at']);
        if (w.book) { try { await _fogAdd(w, { seen: [w.at] }); } catch (e) {} }
        _clearTravelers(); _closeMeet();
        // 大廳那層對話也要收:DIVE 是點愛麗絲開的面板,面板收掉後她的對話框還亮著＝
        // 人已經穿越到別的世界了,畫面卻還停在跟她講話。
        try { (win.LobbyStage || window.LobbyStage)?.endTalk?.(); } catch (e) {}
        return sent === 'stuck'
            ? { ok: true, stuck: true, msg: '已進入「' + w.name + '」，但開場指令送不出去（還沒設定 AI？）。內容留在輸入框，設定好再按送出就接得上。' }
            : { ok: true, msg: '已進入「' + w.name + '」' };
    }

    // ════════════════════════════════════════════════════════
    // UI:量子白停靠窗(仿書咖 dock 幾何;兩層換頁:檔案庫⇄種子/詳情)
    // ════════════════════════════════════════════════════════
    function _ensureStyle(doc) {
        if (doc.getElementById('os-wg-style')) return;
        const st = doc.createElement('style');
        st.id = 'os-wg-style';
        st.textContent =
            /* 窗殼只留結構(定位/flex/層級);視覺皮整組在 .wgbp(航行圖紙)那邊——舊量子白皮已退役,別再長回來 */
            '.wg-win{position:absolute;right:max(2.2%,calc(50% - 410px));top:50%;transform:translateY(-50%);z-index:3350;width:400px;max-width:52%;min-height:min(500px,74%);max-height:80%;display:flex;flex-direction:column;overflow:hidden;color:#1A1C28;font-size:13px;}' +
            '.wg-head{display:flex;align-items:center;gap:10px;padding:11px 13px;border-bottom:1px solid rgba(26,28,40,.1);background:rgba(255,255,255,.55);}' +
            '.wg-mode-pill{margin-left:auto;display:flex;align-items:center;gap:5px;padding:5px 9px;border:1px solid rgba(26,28,40,.14);border-radius:8px;background:rgba(255,255,255,.6);color:#5a5e75;font-size:10px;font-weight:700;white-space:nowrap;}' +
            '.wg-mode-pill.para{background:#1A1C28;color:#EAF2FF;border-color:#1A1C28;}' +
            '.wg-body{overflow-y:auto;padding:11px 13px 14px;flex:1;display:flex;flex-direction:column;scrollbar-color:rgba(26,28,40,.25) transparent;scrollbar-width:thin;}' +
            '.wg-empty{margin:auto;color:#8a8ea6;padding:24px 6px;text-align:center;line-height:1.8;}.wg-empty i{display:block;margin-bottom:8px;color:#b9bed4;font-size:28px;}' +
            '.wg-section-head{display:flex;align-items:center;justify-content:space-between;margin:0 1px 8px;color:#3a3e56;}.wg-section-title{font-weight:800;font-size:13px;letter-spacing:.04em;}.wg-section-note{color:#8a8ea6;font-size:10px;}' +
            '.wg-card{margin-bottom:8px;padding:10px 12px;border:1px solid rgba(26,28,40,.13);border-radius:12px;background:rgba(255,255,255,.72);box-shadow:0 2px 7px rgba(26,28,40,.05);}' +
            '.wg-card.click{cursor:pointer;transition:transform .15s,background .15s,border-color .15s;}.wg-card.click:hover{transform:translateY(-1px);background:#fff;border-color:rgba(26,28,40,.3);}' +
            '.wg-card.sel{border-color:#1A1C28;box-shadow:0 0 0 1px #1A1C28;background:#fff;}' +
            // 檔案庫管理模式:標題列右邊的小鈕(管理/全選),勾選框直接借用卡片標題原本那顆圖示的位置
            '.wg-head-acts{display:flex;align-items:center;gap:7px;}' +
            '.wg-section-head .wg-head-acts{margin-left:10px;}' +
            '.wg-section-head .wg-head-acts+.wg-section-note{margin-left:auto;}' +
            // 🩺 體檢提示列：只在「世界書沒掛在這張卡上」時出現
            '.wg-warn{display:flex;align-items:center;gap:8px;margin:0 1px 9px;padding:9px 11px;border-radius:10px;' +
              'background:rgba(180,80,60,.09);border:1px solid rgba(180,80,60,.28);color:#a05040;font-size:11px;line-height:1.55;}' +
            '.wg-warn i{flex:none;}.wg-warn span{flex:1;min-width:0;}' +
            '.wg-warn .wg-mgr-btn{flex:none;background:rgba(180,80,60,.14);border-color:rgba(180,80,60,.3);color:#a05040;}' +
            '.wg-warn .wg-mgr-btn:hover{background:#a05040;color:#fff;border-color:#a05040;}' +
            '.wg-warn.info{background:rgba(42,74,128,.07);border-color:rgba(42,74,128,.24);color:#2a4a80;}' +
            '.wg-warn.info .wg-mgr-btn{background:rgba(42,74,128,.1);border-color:rgba(42,74,128,.3);color:#2a4a80;}' +
            '.wg-warn.info .wg-mgr-btn:hover{background:#2a4a80;color:#fff;border-color:#2a4a80;}' +
            '.wg-mode-pill{cursor:pointer;}' +
            '.wg-mgr-btn{display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:9px;cursor:pointer;' +
              'font-family:inherit;font-size:10px;font-weight:700;color:#5a5e75;background:rgba(26,28,40,.06);border:1px solid rgba(26,28,40,.12);}' +
            '.wg-mgr-btn:hover,.wg-mgr-btn.on{background:#1A1C28;color:#fff;border-color:#1A1C28;}' +
            '.wg-card.pick .wg-card-title>i:first-child{color:#8a8ea6;}' +
            '.wg-card.pick.sel .wg-card-title>i:first-child{color:#1A1C28;}' +
            '.wg-card-title{display:flex;align-items:center;gap:6px;font-weight:800;color:#22263c;}.wg-card-title .wg-visits{margin-left:auto;color:#8a8ea6;font-size:9px;font-weight:700;white-space:nowrap;}' +
            '.wg-card-sub{color:#5a5e75;font-size:11px;margin-top:3px;line-height:1.5;}' +
            '.wg-tags{display:flex;gap:4px;flex-wrap:wrap;margin-top:6px;}.wg-tag{padding:1px 6px;border-radius:9px;background:rgba(26,28,40,.06);color:#5a5e75;font-size:9px;border:1px solid rgba(26,28,40,.08);}' +
            '.wg-tag.warn{background:rgba(180,80,60,.08);color:#a05040;border-color:rgba(180,80,60,.2);}' +
            // 降生地九宮格：純 CSS 排方位，不生任何圖
            // 🚨flex:none 不能省:.wg-body 是直向 flex,圖片當 flex item 預設會被壓扁(實測高度只剩幾十px)。
            //   aspect-ratio + cover 是第二道保險,圖片比例跟預期不同時也不會變形。
            '.wg-art{position:relative;flex:none;border-radius:12px;overflow:hidden;margin-bottom:8px;line-height:0;background:rgba(26,28,40,.06);}' +
            '.wg-art img{width:100%;height:auto;display:block;aspect-ratio:12/7;object-fit:cover;}' +
            // 概念句＋三顆標籤壓在概念圖上(詳情頁)：底下那張漸層布幕是必要的，
            //   概念圖的下緣亮暗完全看世界長什麼樣，沒有布幕時白字會在亮景上整段消失。
            '.wg-art-ov{position:absolute;left:0;right:0;bottom:0;padding:22px 11px 9px;line-height:normal;' +
              'background:linear-gradient(rgba(10,12,22,0),rgba(10,12,22,.34) 38%,rgba(10,12,22,.78));}' +
            '.wg-art-concept{color:#fff;font-size:15px;font-weight:800;letter-spacing:.6px;line-height:1.35;text-shadow:0 1px 8px rgba(10,12,22,.6);}' +
            '.wg-art .wg-tags{margin-top:6px;}' +
            '.wg-art .wg-tag{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;font-size:10px;font-weight:700;' +
              'background:rgba(255,255,255,.16);color:#f0f3ff;border-color:rgba(255,255,255,.32);backdrop-filter:blur(4px);}' +
            '.wg-art .wg-tag.lure{background:rgba(70,170,130,.3);border-color:rgba(150,235,200,.5);}' +
            '.wg-art .wg-tag.warn{background:rgba(190,80,70,.32);color:#ffe9e6;border-color:rgba(255,160,150,.5);}' +
            '.wg-spawn-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:4px;}' +
            // 有方位圖時格子疊在圖上面:底板要壓暗一點,不然白底的格子跟圖糊在一起看不出邊界
            // 🚨底圖不走 var()：自訂屬性的值超過約 1MB 會被瀏覽器丟掉（方位圖那種 dataURL 一定超過），
            //   設了不報錯、讀回來是空的 → 圖靜靜地不見。改由 JS 直接設 style.backgroundImage。
            '.wg-spawn-grid.has-map{background-size:cover;background-position:center;padding:5px;border-radius:11px;}' +
            // 🚨方位圖是 1024×1024 的正方（_MAP_W/_MAP_H），格線卻攤成滿寬扁條＝約 6:1，
            //    cover 只留得下圖中間那一橫，看不出是張方位圖（降生地被壓扁）。
            //    格線改成吃掉這一頁的剩餘高度、再用 aspect-ratio 反推寬度置中 → 永遠是正方，
            //    高度自己貼合窗（圖紙窗是固定高的，寫死尺寸不是超出就是留白）。
            '.wg-spawn-grid.has-map{flex:1 1 auto;min-height:132px;max-height:100%;aspect-ratio:1;width:auto;margin-inline:auto;}' +
            // 沒有方位圖時不必硬撐成正方（那只是一組文字格），照原本的自然高度
            '.wg-spawn-grid:not(.has-map){flex:none;}' +
            '.wg-spawn-grid.has-map .wg-spawn{background:rgba(255,255,255,.86);}' +
            '.wg-spawn-grid.has-map .wg-spawn-empty{border-color:rgba(255,255,255,.42);}' +
            '.wg-spawn-empty{border-radius:9px;border:1px dashed rgba(26,28,40,.07);min-height:44px;}' +
            '.wg-spawn{display:flex;flex-direction:column;justify-content:center;gap:2px;min-height:44px;padding:6px 7px;cursor:pointer;border-radius:9px;' +
              'border:1px solid rgba(26,28,40,.16);background:rgba(255,255,255,.78);transition:transform .15s,background .15s,border-color .15s;}' +
            '.wg-spawn:hover{transform:translateY(-1px);background:#fff;border-color:rgba(26,28,40,.34);}' +
            '.wg-spawn.on{border-color:#1A1C28;box-shadow:0 0 0 1px #1A1C28;background:#fff;}' +
            '.wg-spawn-n{font-size:10px;font-weight:800;color:#22263c;line-height:1.25;}' +
            '.wg-spawn-s{font-size:8px;color:#7a7e95;line-height:1.3;}' +
            '.wg-btn{width:100%;margin-top:10px;background:#1A1C28;border:1px solid #1A1C28;color:#fff;font-weight:800;border-radius:11px;padding:10px 0;cursor:pointer;font-size:12px;box-shadow:0 4px 10px rgba(26,28,40,.2);}' +
            '.wg-btn:disabled{opacity:.4;cursor:default;box-shadow:none;}' +
            '.wg-btn.ghost{background:rgba(255,255,255,.6);color:#3a3e56;border:1px solid rgba(26,28,40,.18);box-shadow:none;}' +
            '.wg-btn.danger{background:rgba(180,80,60,.1);color:#a05040;border:1px solid rgba(180,80,60,.3);box-shadow:none;}' +
            '.wg-btn-row{display:flex;gap:7px;}.wg-btn-row .wg-btn{flex:1;}' +
            // 🚀 啟程步驟列：三段、目前這段亮起來，點得動（回頭改東西不用一步步退）
            '.wg-steps{display:flex;align-items:center;justify-content:center;gap:4px;margin:0 0 12px;}' +
            '.wg-steps b{color:#c3c7d8;font-weight:400;}' +
            '.wg-step{display:flex;align-items:center;gap:5px;padding:5px 11px;border-radius:20px;cursor:pointer;' +
              'font-size:11.5px;color:#9aa0b8;background:rgba(26,28,40,.04);border:1px solid transparent;}' +
            '.wg-step i{font-size:10.5px;}' +
            '.wg-step.done{color:#5a6180;}' +
            '.wg-step.on{color:#fff;background:#1A1C28;border-color:#1A1C28;font-weight:700;}' +
            '.wg-steps-foot{margin-top:14px;}' +
            // 年齡範圍那一行
            '.wg-age-row{display:flex;align-items:center;gap:6px;margin-top:8px;color:#6b7089;font-size:11px;}' +
            '.wg-input.age{width:70px;text-align:center;padding:7px 4px;}' +
            // 大廳裡的旅人：一人一個小方塊（十幾個人也只佔三四行），點名字開身分卡、點 ✕ 刪掉
            '.wg-chips{display:flex;flex-wrap:wrap;gap:5px;margin:2px 0 4px;}' +
            '.wg-chip{display:inline-flex;align-items:center;gap:2px;padding:4px 4px 4px 9px;border-radius:16px;' +
              'background:rgba(255,255,255,.7);border:1px solid rgba(26,28,40,.14);font-size:11.5px;color:#3a3e56;}' +
            '.wg-chip>span{cursor:pointer;}' +
            '.wg-chip i{font-style:normal;color:#9aa0b8;font-size:10px;margin-left:4px;}' +
            '.wg-chip.on{background:rgba(60,140,90,.10);border-color:rgba(60,140,90,.32);color:#2f6b47;}' +
            '.wg-chip.on i{color:#5f9377;}' +
            '.wg-chip b{cursor:pointer;color:#c0c4d4;font-weight:400;font-size:11px;padding:0 4px;}' +
            '.wg-chip b:hover{color:#a05040;}.wg-chip b.arm{color:#a05040;font-weight:800;font-size:10px;}' +
            // 管理模式下卡片底部的維護區：一行一個對象，左邊標名字、右邊短鈕
            '.wg-card-ops{margin-top:8px;padding-top:8px;border-top:1px dashed rgba(26,28,40,.12);}' +
            '.wg-ops-row{display:flex;align-items:center;gap:5px;}.wg-ops-row+.wg-ops-row{margin-top:5px;}' +
            '.wg-ops-k{flex:0 0 84px;color:#8a8ea6;font-size:11px;white-space:nowrap;}' +   // 「結束畫面＋主題」七個字要一行放得下
            '.wg-note{color:#8a8ea6;font-size:10px;text-align:center;margin-top:7px;line-height:1.5;}' +
            '.wg-loading{margin:auto;display:flex;flex-direction:column;align-items:center;gap:12px;color:#8a8ea6;font-size:11px;letter-spacing:2px;font-weight:700;}' +
            '.wg-loading .au-seek{color:#2a4a80;}' +
            '.wg-spinner{width:26px;height:26px;border:2px solid rgba(26,28,40,.15);border-top-color:#1A1C28;border-radius:50%;animation:wgSpin 1s linear infinite;}' +
            '@keyframes wgSpin{to{transform:rotate(360deg)}}' +
            '.wg-input{width:100%;box-sizing:border-box;margin-top:8px;background:rgba(255,255,255,.8);border:1px solid rgba(26,28,40,.16);border-radius:9px;color:#1A1C28;padding:8px 10px;font-size:11px;}' +
            '.wg-input::placeholder{color:#a0a4ba;}' +
            '.wg-input.area{resize:vertical;min-height:58px;line-height:1.6;font-family:inherit;}' +
            '.wg-entry-text{color:#3a3e56;font-size:11px;line-height:1.7;white-space:pre-wrap;}' +
            /* 🤝 組隊海報:左角色海報 + 右事件殼,覆蓋舞台但讓開底部對話列(問題與反應在那裡說出口,兩者不同層不能合併)。
               整套純 CSS(斜切/巨大姓名/選項列都是即時文字),不切任何 PNG——切了就換不了角色、換不了題數。 */
            // 🚨底板是「有形狀」的透明 PNG,兩張板之間與板外一律透空——底下是大廳的像素場景,
            //   不鋪一層霧的話整個舞台從縫隙透上來,字直接讀不到(harness 用的是純色假背景,看不出這件事)。
            '.wg-meet{position:absolute;left:0;right:-0.1%;top:0;bottom:var(--wg-meet-pb,150px);z-index:3355;display:flex;' +
              'background:rgba(240,244,250,.82);backdrop-filter:blur(7px);' +
              'color:var(--party-ink,#14243d);font-size:13px;--party-navy:#10243d;--party-muted:#60718a;--party-gold:#c9aa72;--npc-accent:#35c9e8;}' +
            '.wg-meet-x{position:absolute;right:12px;top:12px;z-index:6;width:32px;height:32px;border-radius:50%;cursor:pointer;' +
              'border:1px solid rgba(20,36,61,.22);background:rgba(255,255,255,.92);color:#14243d;font-size:14px;box-shadow:0 2px 10px rgba(14,24,40,.18);}' +
            '.wg-meet-x:hover{background:#10243d;color:#fff;}' +
            // 🚨大廳的狀態 class 用 wg-host-* :叫 wg-meet-chat 會跟切換鈕的 class 同名,
            //   .wg-meet-chat{position:absolute;height:32px;border-radius:16px…} 那條就整組套到 .lobby-left 上。
            // 💬 組隊模式:底部對話列收起來(題目與反應都印在海報上了,再放一份只是把畫面擠滿)
            '.lobby-left.wg-host-on .void-dialogue-wrap{display:none;}' +
            '.lobby-left.wg-host-on.wg-host-chat .void-dialogue-wrap{display:block;}' +
            // 🚨立繪也要一起收:一般對話模式的 .lstage-talk-portrait 是掛在 .lobby-left 底下的獨立元素,
            //   不在 .void-dialogue-wrap 裡面 → 只收對話列的話它會留在原地,
            //   海報底是半透明的,於是同一個人的立繪在畫面上出現兩張(海報一張、背景一張)。
            //   切到聊天模式時海報整個讓開,那張立繪就該回來 → 用 :not() 一條解決,不必寫還原規則。
            '.lobby-left.wg-host-on:not(.wg-host-chat) .lstage-talk-portrait{display:none;}' +
            '.wg-meet-chat{position:absolute;right:52px;top:12px;z-index:6;display:inline-flex;align-items:center;gap:6px;' +
              'height:32px;padding:0 13px;border-radius:16px;cursor:pointer;border:1px solid rgba(20,36,61,.22);' +
              'background:rgba(255,255,255,.92);color:#14243d;font-size:12px;font-weight:800;font-family:inherit;' +
              'box-shadow:0 2px 10px rgba(14,24,40,.18);}' +
            '.wg-meet-chat:hover{background:#10243d;color:#fff;}' +
            // 純對話模式:海報整個讓開,只留這顆鈕浮著;面板本身不吃點擊,免得擋到大廳
            '.wg-meet.wg-chat{background:none;backdrop-filter:none;pointer-events:none;}' +
            '.wg-meet.wg-chat .wg-poster,.wg-meet.wg-chat .wg-shell,.wg-meet.wg-chat .wg-meet-x{display:none;}' +
            '.wg-meet.wg-chat .wg-meet-chat{pointer-events:auto;right:12px;}' +
            /* ── 左:角色海報(底板圖 + 巨大描邊姓名 + 立繪 + 代號) ──
               底板是阿洛拆好的透明 PNG(白斜板/墨藍階梯/細金線/水藍刻度/點陣),不用 CSS 重畫——
               clip-path 只畫得出色塊，畫不出那些細節，實測就是差一截。 */
            '.wg-poster{position:relative;flex:0 0 40%;min-width:0;}' +
            // 100% 100% 不等比:海報欄的長寬比會隨舞台變，contain 會露出四周空隙、cover 會把邊上的金線刻度切掉。
            //   底板幾乎全是直線與斜線，小幅拉伸看不出來，缺角/缺線一眼就看得出來。
            '.wg-poster-plane{position:absolute;inset:0;background:url("' + _WG_ART + 'poster-plate.png") center/100% 100% no-repeat;' +
              'filter:drop-shadow(0 12px 30px rgba(14,24,40,.24));}' +
            // 巨大姓名只當背景圖形：描邊透明字、直排，壓在立繪後面
            // 🚨字型一定要指定粗黑體:沒指定會掉到比較細的字面,字的筆畫比外框線還細,
            //   描邊描在筆畫兩側就變成兩條快要重合的線,交叉處整個糊掉(實測 A/B 對照)。
            '.wg-poster-name{position:absolute;left:5%;top:5%;z-index:2;writing-mode:vertical-rl;letter-spacing:6px;' +
              'font-family:"Microsoft JhengHei","Noto Sans TC","PingFang TC",sans-serif;' +
              'font-size:clamp(34px,11vh,96px);line-height:1.12;font-weight:900;color:transparent;-webkit-text-stroke:1.5px rgba(53,110,175,.4);pointer-events:none;}' +
            // 立繪是像素小人：放大時一律 pixelated，別讓瀏覽器插值糊成一團
            // 右邊要留給代號牌：圖框佔滿整個海報的話，人一定壓在代號上(斜板本來就往右收窄)
            // 🚨立繪不能用 contain:那是「整張塞進框裡」,遇到比較寬的素材(髮型/道具/鰭把畫布撐寬)會改以寬度為準縮小,
            //   同一個框裡不同角色就一大一小。改成一律對齊框高(height:100%),角色高度才會一致;
            //   而且用 <img> 不用背景圖——背景一定裁在框邊,img 可以往兩側溢出,過寬的頭髮不會被切掉。
            '.wg-poster-fig{position:absolute;inset:5.3% 12.9% 1.5% 6.6%;z-index:3;overflow:visible;}' +
            '.wg-poster-figimg{position:absolute;left:50%;bottom:0;height:100%;width:auto;max-width:130%;' +
              'transform:translateX(-50%);image-rendering:pixelated;}' +
            '.wg-poster-fig.sheet{image-rendering:pixelated;background:var(--wg-fig) 0 0/300% 400% no-repeat;}' +
            '.wg-poster-fig.sheet .wg-poster-figimg{display:none;}' +
            '.wg-poster-sig{position:absolute;right:2%;bottom:49.9%;z-index:4;display:flex;flex-direction:column;align-items:flex-end;gap:2px;text-align:right;}' +
            '.wg-poster-sig b{font-size:17px;font-weight:800;letter-spacing:3px;color:#14243d;}' +
            '.wg-poster-sig span{font-size:12px;letter-spacing:2px;color:var(--party-muted);border-top:1px solid var(--party-gold);padding-top:3px;}' +
            '.wg-joined{display:inline-flex;align-items:center;gap:3px;margin-top:5px;padding:2px 8px;border-radius:8px;background:rgba(60,120,80,.14);color:#2f6b46;font-size:10px;font-style:normal;font-weight:800;white-space:nowrap;}' +
            /* ── 右:事件殼(白霧玻璃 + 斜切角),頁籤軌固定在殼內最下緣 ── */
            // 事件底板用的是切掉最下面那條墨藍基座的版本:那條把三等分畫死了,而這裡只有兩個頁籤。
            //   頁籤軌改用獨立的 tab-rail(分隔線也已抹掉),寬高怎麼變都不會對不上。
            // 🚨 min-height:0 不能省:手機是直向 flex,沒有它 flex item 撐不下就往外長(min-height:auto),
            //    整個殼會溢出面板、頁籤軌掉到底部對話列上面。桌機是橫向所以只有 min-width 生效,兩個都要留。
            '.wg-shell{position:relative;flex:1 1 60%;min-width:0;min-height:0;' +
              'background:url("' + _WG_ART + 'event-plate.png") center/100% 100% no-repeat;}' +
            // 🚨內文區與頁籤軌都用「相對外殼的 % 絕對定位」,不要用 px padding 排:
            //   底板是 background-size:100% 100% 拉伸的圖,白板塊的邊界固定在某個百分比上,
            //   px padding 一遇到面板改尺寸就跟底板脫節(標題/選項/身分卡欄位整組跑歪)。
            //   同時這也是「版位微調」拖得動它們的前提——flex 排的東西沒有可拖的四邊。
            '.wg-ev-head{position:absolute;left:24.8%;top:5%;right:4%;bottom:85.4%;}' +
            '.wg-ev-text{position:absolute;left:24.8%;top:17%;right:3.9%;bottom:74.5%;overflow-y:auto;}' +
            '.wg-ev-main{position:absolute;left:12.9%;top:27.9%;right:3.6%;bottom:10.1%;overflow-y:auto;scrollbar-width:thin;}' +
            '.wg-ev-meta{display:flex;align-items:center;gap:9px;font-size:11px;letter-spacing:3px;font-weight:700;color:var(--party-muted);}' +
            '.wg-ev-meta b{color:var(--npc-accent);font-size:14px;letter-spacing:1px;}' +
            '.wg-ev-meta::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,rgba(201,170,114,.7),rgba(201,170,114,0));}' +
            '.wg-ev-title{margin-top:8px;font-size:clamp(21px,3.4vh,34px);font-weight:900;letter-spacing:3px;line-height:1.25;color:#14243d;}' +
            // 灰字不得再降淡：這面板以前就是被淡灰小字弄成催眠表單的
            '.wg-ev-prompt{font-size:15px;line-height:1.62;color:#3d4f68;}' +
            // 標題那組(meta/大標/題幹)跟選項要看得出是兩段:貼太近會讀成一整塊,分不清哪裡是「該我做決定」了。
            //   選項也不能拉滿寬——桌機事件殼有六成螢幕寬,整條橫過去像表格列不像按鈕,而且眼睛要從編號掃很遠才到文字。
            '.wg-choices{display:flex;flex-direction:column;gap:9px;}' +
            '.wg-choice{display:flex;align-items:center;gap:15px;width:100%;text-align:left;cursor:pointer;min-height:58px;padding:11px 18px;' +
              'border:1px solid rgba(20,36,61,.15);background:rgba(255,255,255,.92);color:#14243d;transition:.16s;' +
              'clip-path:polygon(0 0,100% 0,calc(100% - 16px) 100%,0 100%);}' +
            '.wg-choice-i{flex:none;min-width:52px;font-family:Georgia,"Times New Roman",serif;font-size:31px;font-weight:900;line-height:1;color:#14243d;}' +
            '.wg-choice-t{flex:1;min-width:0;font-size:15px;font-weight:700;line-height:1.5;padding-left:15px;border-left:1px solid rgba(20,36,61,.2);}' +
            '.wg-choice:hover,.wg-choice:focus-visible{background:var(--party-navy);border-color:var(--party-navy);color:#fff;outline:none;}' +
            '.wg-choice:hover .wg-choice-i,.wg-choice:focus-visible .wg-choice-i{color:var(--npc-accent);}' +
            '.wg-choice:hover .wg-choice-t,.wg-choice:focus-visible .wg-choice-t{border-left-color:rgba(255,255,255,.32);}' +
            
            '.wg-prof-row{display:flex;gap:12px;padding:9px 2px;border-bottom:1px dashed rgba(20,36,61,.14);}.wg-prof-row:last-child{border-bottom:none;}' +
            '.wg-prof-row span{flex:none;width:64px;color:var(--party-muted);font-size:12px;font-weight:700;padding-top:2px;}' +
            '.wg-prof-row b{color:#22334c;font-weight:600;line-height:1.6;font-size:14px;}' +
            // 頁籤軌＝斜切金邊的墨藍條。🚨這條是幾何圖形，一律 CSS 畫，不用素材圖：
            //   圖是 background-size:100% 100% 拉伸的，尖端與中線落在圖自己的百分比上，
            //   按鈕是 flex 平分容器算出來的，兩套座標系永遠對不齊（按鈕跟圖片對不齊）。
            //   改成 clip-path 之後尖端與中線都由同一個盒子決定，怎麼縮放都自動對上。
            // 用 top/bottom 定高、不用 height:四邊都是可拖的量,微調模式吐出來的 CSS 才貼得回來
            //   (同時設 height 跟 top+bottom 會打架,height 贏、bottom 被忽略)
            '.wg-tabs{position:absolute;left:0.2%;right:26.1%;top:93%;bottom:-0.3%;display:flex;padding:0 30px;' +
              'background:linear-gradient(90deg,rgba(201,170,114,.92),rgba(122,160,205,.6) 30%,rgba(122,160,205,.6) 70%,rgba(201,170,114,.92));' +
              'clip-path:polygon(22px 0,calc(100% - 22px) 0,100% 50%,calc(100% - 22px) 100%,22px 100%,0 50%);}' +
            // 內層＝墨藍面本體。外層那片漸層只從 inset 的縫隙露出來當邊框（clip-path 會把 border 一起裁掉，所以邊框只能這樣做）
            '.wg-tabs::before{content:"";position:absolute;inset:1.6px;' +
              'background:linear-gradient(180deg,#17294a,#0b1728);' +
              'clip-path:polygon(21px 0,calc(100% - 21px) 0,100% 50%,calc(100% - 21px) 100%,21px 100%,0 50%);}' +
            // 內緣那兩條細亮線：純裝飾，沿著上下內縮，跟著盒子走所以不會脫節
            '.wg-tabs::after{content:"";position:absolute;inset:5px 26px;pointer-events:none;' +
              'border-top:1px solid rgba(53,201,232,.26);border-bottom:1px solid rgba(53,201,232,.26);}' +
            '.wg-tab{position:relative;z-index:1;flex:1;padding:13px 4px;background:none;border:none;cursor:pointer;' +
              'color:rgba(233,240,250,.7);font-size:14px;font-weight:700;letter-spacing:3px;font-family:inherit;}' +
            '.wg-tab+.wg-tab{border-left:1px solid rgba(201,170,114,.5);}' +
            '.wg-tab:hover{color:#fff;}.wg-tab.on{color:#fff;}' +
            '.wg-tab.on::after{content:"";position:absolute;left:28%;right:28%;bottom:7px;height:2px;background:var(--npc-accent);}' +
            // 手機:上下堆疊,海報收成角色橫幅;字級一律不縮(縮了就變回催眠表單)
            '@media (max-width:760px){' +
              '.wg-meet{flex-direction:column;}' +
              // 手機換另一張底板:桌機那張是 2:3 直式，攤成橫幅會整個變形。這張是專門的角色舞台，
              //   底部中央有發光平台＝人站的位置，左側墨藍楔形＝放代號牌的地方。
              // 用面板的百分比而不是 vh:這塊是面板內的元件,vh 量的是整個視窗、跟面板高度不是同一回事
              '.wg-poster{flex:0 0 38%;}' +
              '.wg-poster-plane{background-image:url("' + _WG_ART + 'mobile-stage.png");}' +
              // 兩張底板各自帶透明邊,並排會看成「兩張紙」→ 讓事件板往上壓一點,接成一體
              '.wg-shell{margin-top:-3%;}' +
              '.wg-poster-fig{left:24%;right:24%;top:6%;bottom:9%;}' +
              // 手機的巨大姓名要收在墨藍楔形上緣以內:壓下去的話藍色描邊落在深底上會整個消失
              '.wg-poster-name{font-size:clamp(24px,10vw,40px);left:6%;top:3%;}' +
              // 代號牌留在右側白區(跟桌機同一側):挪到左邊的墨藍楔形上會跟巨大姓名疊在一起,
              //   而且深字疊深底還得整組改色——右側白區兩個問題都不存在。
              '.wg-poster-sig{bottom:36%;}' +
              '.wg-ev-head{left:4%;right:4%;top:4%;bottom:82%;}' +
              '.wg-ev-text{left:4%;right:4%;top:18%;bottom:70%;}' +
              '.wg-ev-main{left:4%;right:4%;top:30%;bottom:16%;}' +
              '.wg-tabs{top:84%;}' +
              '.void-dock-open #iris-avatar{opacity:.22;filter:brightness(.55) blur(1px);transition:opacity .25s;}}';
        doc.head.appendChild(st);

        // ═══ 📐 航行圖紙皮(只在檔案庫頁掛 .wgbp;種子/詳情頁摘掉=回量子白窗) ═══
        // 白底藍格工程紙+多紙堆疊+手繪歪框(feTurbulence 濾鏡,框線獨立層才不糊字);設計稿 tmp/worldgate_blueprint_mockup.html
        const st2 = doc.createElement('style');
        st2.id = 'os-wg-style-bp';
        st2.textContent =
            // 🚨 位置沿用原窗的「右側停靠」邏輯:左邊要留給愛麗絲立繪、底部要留給聊天輸入列,
            //    圖紙不能置中放大蓋全場(抓過一次)。寬度放大到兩欄圖塊剛好的程度就好。
            // 🚨 幾何鐵則(兩輪回饋):①橫版長方,寬要明顯大於高(高鎖 620px 上下,別讓它長成正方形)
            //    ②下緣讓位用「固定像素」(bottom:180px=離開鈕+輸入列那條帶),百分比在真環境會壓到離開鈕
            //    ③top/bottom 都給+height 固定+margin auto=在剩餘空間裡垂直置中;內容超出=窗內捲動
            '.wg-win.wgbp{right:max(2%,calc(50% - 710px));top:110px;bottom:200px;margin-top:auto;margin-bottom:auto;transform:none;' +
              'width:min(1040px,76%);max-width:none;height:min(620px,calc(100% - 330px));min-height:0;max-height:none;' +
              'background:none;border:none;border-radius:0;box-shadow:none;' +
              'overflow:visible;backdrop-filter:none;font-family:"Noto Serif TC","Source Han Serif TC","Songti TC","PMingLiU",serif;}' +
            // 走路模式從右邊那排「藏書」開（沒在跟愛麗絲說話，舞台上沒有對話立繪）＝左邊不用留位子，左右置中
            //   （寬度固定＋左右 0＋margin auto，不動 transform：開關動畫只動 clip-path）
            '@media (min-width:761px){.lobby-left.lstage-on:not(:has(.lstage-talk-portrait))>.wg-win.wgbp:not(.wgcine){left:0;right:0;margin-left:auto;margin-right:auto;}}' +
            // 🧍 愛麗絲要站在圖紙「前面」(指定)。🚨對象是舞台的對話立繪 .lstage-talk-portrait(z-index:4),
            //    不是 #iris-avatar(那是舞台關閉時的舊大廳立繪)——大廳三種立繪別再搞混。
            //    它本來就 pointer-events:none,抬上來不會擋到圖紙的點擊。
            '.lobby-left:has(.wg-win.wgbp) .lstage-talk-portrait{z-index:3400;}' +
            // 旅人頁（集合場所）鏡頭移到沙發那角、左下放標題，對話立繪留著會疊在標題上 → 這一頁收起來，離開這頁 :has 不中就自己回來
            '.lobby-left:has(.wg-win.wgc-gather) .lstage-talk-portrait{display:none;}' +
            // 圖紙自備關上鈕:就算哪台機器的離開鈕還是被壓到,世界門永遠關得掉
            '.wgbp-close{display:none;}' +
            '.wg-win.wgbp .wgbp-close{display:flex;align-items:center;justify-content:center;margin-left:10px;' +
              'width:34px;height:34px;border:1.4px solid #2a4a80;border-radius:3px;background:#fff;color:#1f3a68;' +
              'font-size:15px;cursor:pointer;flex:none;}' +
            '.wg-win.wgbp .wgbp-close:hover{background:#1e3554;color:#f4efe3;border-color:#1e3554;}' +
            // 藏書窗沒有「主世界」那塊（它的 margin-left:auto 原本負責把右邊的鈕推過去），✕ 自己靠右
            '.wg-win.wgbp.wg-only-shelf .wgbp-close{margin-left:auto;}' +
            // 右上角的撤離視差：跟 ✕ 同高、同框線，紅字（原本最底下那顆的紅）；手機窄只留圖示＋兩個字
            '.wg-leave-top{display:flex;align-items:center;gap:6px;height:34px;margin-left:10px;padding:0 12px;flex:none;cursor:pointer;' +
              'border:1.4px solid rgba(184,86,74,.6);border-radius:3px;background:#fff;color:#b8564a;font:inherit;font-size:12px;font-weight:700;letter-spacing:.15em;}' +
            '.wg-leave-top[hidden]{display:none;}' +
            '.wg-leave-top:hover{background:#b8564a;color:#fff;border-color:#b8564a;}' +
            '.wg-leave-top:disabled{opacity:.5;cursor:default;}' +
            '.wg-pause-top{border-color:rgba(42,74,128,.55);color:#1f3a68;}' +
            '.wg-pause-top:hover{background:#1e3554;color:#f4efe3;border-color:#1e3554;}' +
            '.wgbp-paper,.wgbp-compass{display:none;}' +
            '.wg-win.wgbp .wgbp-paper{display:block;position:absolute;inset:0;z-index:1;' +
              'background:repeating-linear-gradient(0deg,transparent 0 23px,rgba(90,140,210,.13) 23px 24px),' +
              'repeating-linear-gradient(90deg,transparent 0 23px,rgba(90,140,210,.13) 23px 24px),' +
              'repeating-linear-gradient(0deg,transparent 0 119px,rgba(90,140,210,.26) 119px 120px),' +
              'repeating-linear-gradient(90deg,transparent 0 119px,rgba(90,140,210,.26) 119px 120px),' +
              'linear-gradient(178deg,#ffffff 0%,#f7fafd 60%,#eef4fb 100%);' +
              'border-radius:14px;box-shadow:0 16px 44px rgba(15,30,60,.42);}' +
            // 框＝一條直的細線（以前是手繪抖線＋內圈第二條線＋底下兩張歪紙，拿掉了）
            '.wg-win.wgbp .wgbp-frame{position:absolute;inset:0;border:1.5px solid #2a4a80;border-radius:14px;pointer-events:none;}' +
            // 指北針(左下):純裝飾,不吃點擊（右下的圖紙標題欄 11-25 拿掉了）
            '.wg-win.wgbp .wgbp-compass{display:block;position:absolute;left:16px;bottom:12px;z-index:1;width:42px;height:42px;opacity:.8;pointer-events:none;}' +
            // 頭尾浮在紙上
            '.wg-win.wgbp .wg-head{position:relative;z-index:2;background:none;border-bottom:1.6px solid #2a4a80;margin:18px 26px 0;padding:0;align-items:flex-end;}' +
            '.wg-win.wgbp .wg-head>.wg-mode-pill,.wg-win.wgbp .wg-head>.wg-leave-top,.wg-win.wgbp .wg-head>.wgbp-close{align-self:center;margin-bottom:9px;}' +
            '.wg-win.wgbp .wg-mode-pill{border:0;border-radius:0;background:none;padding:0 4px;color:#4d5a78;font-size:12px;font-weight:400;letter-spacing:.12em;}' +
            '.wg-win.wgbp .wg-mode-pill i{font-size:11px;color:#2a4a80;}' +
            '.wg-win.wgbp .wg-mode-pill.para{background:none;color:#1f3a68;font-weight:700;}' +
            '.wg-win.wgbp .wg-mode-pill.para i{color:#b9924f;}' +
            '.wg-win.wgbp .wg-body{position:relative;z-index:2;padding:14px 26px 64px;}' +
            '.wg-win.wgbp .wg-section-title{font-size:15px;letter-spacing:.3em;color:#1f3a68;}' +
            '.wg-win.wgbp .wg-section-note{font-size:11px;letter-spacing:.12em;color:#46639b;}' +
            '.wg-win.wgbp .wg-mgr-btn{border:1.4px solid #2a4a80;border-radius:3px;background:#fff;color:#1f3a68;font-size:11px;letter-spacing:.1em;padding:4px 12px;}' +
            '.wg-win.wgbp .wg-mgr-btn:hover,.wg-win.wgbp .wg-mgr-btn.on{background:#1e3554;color:#f4efe3;border-color:#1e3554;}' +
            '.wg-win.wgbp .wg-btn{background:linear-gradient(180deg,#2c4a7e,#1e3554);border:1px solid #1e3554;border-radius:3px;letter-spacing:.2em;font-family:inherit;}' +
            '.wg-win.wgbp .wg-btn.ghost{background:#fff;color:#1f3a68;border:1.4px solid #2a4a80;}' +
            '.wg-win.wgbp .wg-btn.danger{background:rgba(184,86,74,.08);color:#b8564a;border:1.4px solid rgba(184,86,74,.5);}' +
            // 世界=測繪圖塊
            '.wgbp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;padding-top:10px;}' +
            '@media (max-width:1240px){.wgbp-grid{grid-template-columns:repeat(2,1fr);}}' +
            '.wgbp-blk{position:relative;background:#fff;box-shadow:0 4px 14px rgba(31,58,104,.14);display:flex;flex-direction:column;' +
              'cursor:pointer;transition:transform .15s ease,box-shadow .15s ease;}' +
            '.wgbp-blk:hover{transform:translateY(-3px);box-shadow:0 10px 22px rgba(31,58,104,.24);}' +
            '.wgbp-blk::after{content:"";position:absolute;inset:0;z-index:2;border:1.4px solid #2a4a80;pointer-events:none;}' +
            '.wgbp-book.pick{cursor:pointer;}.wg-win.wgbp .wg-mgr-btn.wg-mgr-del{color:#b8564a;border-color:#b8564a;}.wg-win.wgbp .wg-mgr-btn.wg-mgr-del:hover{background:#b8564a;color:#fff;}' +
            '.wgbp-blk.sel{box-shadow:0 0 0 2px rgba(42,74,128,.4),0 10px 22px rgba(31,58,104,.24);}' +
            '.wgbp-no{position:absolute;top:-10px;left:12px;z-index:3;padding:2px 12px;background:#f7fafd;border:1.2px solid #2a4a80;' +
              'font-size:10px;letter-spacing:.22em;color:#46639b;box-shadow:0 2px 5px rgba(31,58,104,.18);}' +
            '.wgbp-pin{position:absolute;top:-6px;right:14px;z-index:3;width:11px;height:11px;border-radius:50%;' +
              'background:radial-gradient(circle at 35% 30%,#e8cf96,#b9924f 60%,#8f6f38);box-shadow:0 2px 4px rgba(31,58,104,.4);}' +
            '.wgbp-art{position:relative;height:92px;overflow:hidden;border-bottom:1.2px solid #2a4a80;background:linear-gradient(165deg,#b9d0ee,#3c5d96);}' +
            '.wgbp-art img{width:100%;height:100%;object-fit:cover;display:block;}' +
            '.wgbp-art::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(42,74,128,0) 55%,rgba(42,74,128,.38));}' +
            '.wgbp-visits{position:absolute;right:10px;top:64px;z-index:2;padding:2px 10px;background:rgba(247,250,253,.92);' +
              'border:1.2px solid #2a4a80;border-radius:2px;font-size:10px;letter-spacing:.18em;color:#1f3a68;}' +
            '.wgbp-body2{padding:11px 13px;display:flex;flex-direction:column;gap:7px;}' +
            '.wgbp-nm{font-size:15.5px;font-weight:700;letter-spacing:.12em;color:#1f3a68;display:flex;align-items:center;gap:8px;}' +
            '.wgbp-nm i{font-size:12px;color:#2a4a80;}' +
            '.wgbp-cc{font-size:11.5px;line-height:1.75;color:#46639b;letter-spacing:.03em;min-height:3.2em;}' +
            '.wgbp-tags{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}' +
            '.wgbp-tag{padding:2px 9px;border:1px solid rgba(42,74,128,.45);border-radius:2px;font-size:10px;letter-spacing:.08em;color:#46639b;background:#f7fafd;}' +
            '.wgbp-tag.warn{border:1.4px solid #b8564a;color:#b8564a;border-radius:3px;font-weight:700;background:rgba(184,86,74,.05);}' +
            '.wgbp-blk .wg-card-ops{padding:0 13px 11px;}' +
            '.wgbp-books{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;padding:10px 0 22px;margin-bottom:8px;border-bottom:1.4px dashed rgba(42,74,128,.35);}' +
            '@media (max-width:1240px){.wgbp-books{grid-template-columns:repeat(2,1fr);}}' +
            '.wgbp-book .wgbp-no{background:#1e3554;color:#f4efe3;border-color:#1e3554;}' +
            '.wgbp-shelf{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;padding-top:10px;}' +
            // 藏書頁：第一張「自由劇情」（不是一本書：深底、羽毛代替封面）、最後一張「加一本書」（虛線、裡面兩顆）
            '.wgbp-free{background:#1e3554;}' +
            '.wgbp-free .wgbp-art{display:grid;place-items:center;background:linear-gradient(135deg,#2c4a7e,#162c55);color:#d9b56a;font-size:28px;}' +
            '.wgbp-free .wgbp-art::after{display:none;}' +
            '.wgbp-free .wgbp-nm{color:#f4efe3;}.wgbp-free .wgbp-cc{color:#c6d3ea;}' +
            '.wgbp-blk.wgbp-add{cursor:default;min-height:0;}' +
            '.wgbp-blk.wgbp-add:hover{transform:none;}' +
            '.wgbp-add-two{display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%;}' +
            '.wgbp-add-two.one{grid-template-columns:1fr;}' +
            '.wgbp-add-two .wg-mgr-btn{justify-content:center;min-height:40px;}' +
            // ── 🎬 詳情三步＝滿屏片頭（wgcine）──
            // 鋪滿的是奧瑞亞主窗（世界門掛在大廳那一格 .lobby-left 裡，那格本身 position:relative＋overflow:hidden），不是整個酒館視窗
            '.wg-win.wgbp.wgcine,.wg-win.wgbp.wgbp-sub.wgcine{position:absolute;inset:0;left:0;right:0;top:0;bottom:0;width:auto;max-width:none;height:auto;min-height:0;max-height:none;margin:0;transform:none;' +
              'z-index:3500;background:#100c09;border:0;box-shadow:none;border-radius:0;}' +
            '.wg-win.wgbp.wgcine::before,.wg-win.wgbp.wgcine::after{display:none;}' +
            // 🗺 書的地圖頁（積木地圖 block_map 鋪滿，頂上一條暗帶放返回和書名；地圖本身的樣式在 css/block_map.css）
            '.wgm-stage{position:absolute;inset:0;z-index:1;}' +
            '.wgm-top{position:absolute;left:0;right:0;top:0;height:96px;z-index:2;pointer-events:none;background:linear-gradient(180deg,rgba(14,10,6,.78),rgba(14,10,6,0));}' +
            '.wgm-bot{position:absolute;left:0;right:0;bottom:0;height:150px;z-index:2;pointer-events:none;background:linear-gradient(0deg,rgba(14,10,6,.8),rgba(14,10,6,0));}' +
            '.wgm-name{position:absolute;left:50%;top:5%;transform:translateX(-50%);z-index:5;pointer-events:none;color:#f3eadb;font-family:"Noto Serif TC","Source Han Serif TC","Songti TC","PMingLiU",serif;font-size:clamp(15px,1.4vw,21px);letter-spacing:.22em;white-space:nowrap;}' +
            '.wgm-stage .bm-card{top:84px;max-height:calc(100% - 160px);}' +
            // 書的出發頁（12-04）：地圖鋪滿整頁（.wgc-fullmap），出發地＋我的身分在左下、說明卡在右上、縮放鈕在左邊中間
            '.wgc-fullmap .wg-book-mapbox{z-index:0;}' +
            '.wgc-fullmap .wgm-top{height:150px;}.wgc-fullmap .wgm-bot{height:min(56%,400px);background:linear-gradient(0deg,rgba(14,10,6,.88),rgba(14,10,6,.68) 48%,rgba(14,10,6,.44) 70%,rgba(14,10,6,0));}' +
            '.wgc-fullmap .wgm-stage .bm-card{top:calc(5% + 54px);max-height:calc(100% - 5% - 54px - 120px);}' +
            '.wgc-fullmap .bm-lv{display:none;}' +
            '.wgc-fullmap .bm-card{background:rgba(14,10,6,.93);border:0;border-top:1px solid rgba(226,201,161,.45);border-bottom:1px solid rgba(226,201,161,.45);border-radius:0;color:#f3eadb;box-shadow:0 10px 30px rgba(0,0,0,.4);}' +
            '.wgc-fullmap .bm-card p,.wgc-fullmap .bm-card .bm-ev span,.wgc-fullmap .bm-card .bm-road em{color:#e9dcc6;}.wgc-fullmap .bm-card .bm-card-sub,.wgc-fullmap .bm-card .bm-ev small{color:#d8c4a6;border-color:rgba(226,201,161,.25);}' +
            '.wgc-fullmap .bm-card .bm-ev,.wgc-fullmap .bm-card .bm-road{border-color:rgba(226,201,161,.15);}.wgc-fullmap .bm-card .bm-ev b,.wgc-fullmap .bm-card .bm-road small{color:#e2a85c;}.wgc-fullmap .bm-card .bm-card-close{color:#d8c4a6;}' +
            '.wgc-fullmap .bm-card .bm-card-hd > i{background:#e2a85c;color:#1a120a;}.wgc-fullmap .bm-card .bm-card-go{background:rgba(226,168,92,.18);border-color:rgba(226,168,92,.65);color:#f3eadb;}.wgc-fullmap .bm-card .bm-card-go:hover{background:rgba(226,168,92,.34);}' +
            '.wgc-fullmap .bm-card .bm-ev.job{background:rgba(226,168,92,.12);}.wgc-fullmap .bm-card .bm-ev-on{color:#e2a85c !important;}' +
            '.wgc-fullmap .bm-card .bm-ev-go{border-color:rgba(226,168,92,.65);color:#f3eadb;}.wgc-fullmap .bm-card .bm-ev-go:hover{background:rgba(226,168,92,.34);color:#fff;}' +
            '.wgc-hero.wgc-maphero{top:auto;bottom:6%;left:4%;width:min(40%,520px);pointer-events:none;}' +
            // 🛋 旅人頁＝集合場所：窗本身透明、點得穿（點得到大廳裡的人），只有返回、三步、右邊那塊、主鈕接得到點
            '.wg-win.wgbp.wgcine.wgc-gather{background:transparent;pointer-events:none;}' +
            '.wgc-gather .wg-body{pointer-events:none;}' +
            '.wgc-gather .wgc-back,.wg-win.wgbp.wgcine.wgc-gather .wg-steps,.wg-win.wgbp.wgcine.wgc-gather .wg-steps-foot,.wgc-gather .wgc-panel,.wgc-gather .wg-invited,.wgc-gather .wg-modal{pointer-events:auto;}' +   // 集合場所整窗讓點擊穿給大廳；疊上來的小卡（召集旅人、這裡沒有的人）要收得到點擊
            '.wgc-gather .wgm-top{height:130px;}.wgc-gather .wgm-bot{height:min(34%,230px);}' +
            '.wgc-panel.wgc-gpanel{width:min(40%,620px);top:14%;max-height:60%;}' +
            // 12-09 集合場所的名冊面板換成大廳工具窗那套視差底（白藍、軸標題、直軸串節點、圓角細框鈕、網格、狀態列），跟純白大廳搭；
            //   出發編成四格拿掉，同行的那列節點亮金、底色淡金。不在大廳那種（概念圖當底）照舊暗底金線。
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win{position:absolute;display:flex;flex-direction:column;gap:12px;overflow:hidden;width:min(34%,460px);padding:22px 22px 0;' +
              'border:0;border-radius:18px;background:linear-gradient(178deg,#fff 0%,#fbfcfe 55%,#f4f6fb 100%);color:#1f3a68;' +
              'box-shadow:0 14px 40px rgba(31,58,104,.4),inset 0 0 0 1px rgba(42,74,128,.16);font-family:"Noto Sans TC",sans-serif;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win>:not(.pxb-net){position:relative;z-index:1;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win>.pxb-net{color:#5f84c4;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win>.pxb-foot{flex:0 0 auto;margin:auto -22px 0;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-head{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-head .pxb-ttl{--pxb-rise:22px;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-count{flex:none;font:11px/1 ui-monospace,Consolas,monospace;letter-spacing:.12em;color:#6a7fa6;white-space:nowrap;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-count b{color:#c8902f;font-weight:700;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-acts{display:flex;align-items:center;gap:8px;flex:none;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-acts .pxb-btn{min-height:34px;padding:4px 14px 4px 23px;border:0;border-radius:10px;background:none;box-shadow:inset 0 0 0 1px rgba(42,74,128,.22);color:#1f3a68;font-size:12.5px;letter-spacing:.08em;white-space:nowrap;cursor:pointer;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-acts .pxb-btn:hover{box-shadow:inset 0 0 0 1px #5f84c4;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-acts .pxb-btn i{font-size:.9em;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-acts-n{margin-left:auto;font-size:11px;color:#6a7fa6;letter-spacing:.08em;white-space:nowrap;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-roster{flex:1 1 auto;min-height:0;max-height:none;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding:2px 4px 14px 18px;border:0;background:none;scrollbar-width:thin;scrollbar-color:rgba(42,74,128,.25) transparent;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-person{gap:10px;padding:8px 10px;border:0;border-radius:10px;background:rgba(255,255,255,.88);box-shadow:inset 0 0 0 1px rgba(42,74,128,.18);}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-person.on{background:rgba(244,192,106,.12);box-shadow:inset 0 0 0 1px rgba(200,144,47,.5);}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-person.on.pxb-li::before{background:#f4c06a;opacity:1;box-shadow:0 0 6px 1px #f4c06a;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-person.on.pxb-li::after{background:#f4c06a;opacity:.85;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-p-nm{font-size:14px;color:#1f3a68;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-p-nm i,.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-p-job{color:#6a7fa6;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-p-job{font-size:11.5px;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-p-on{color:#c8902f;font-size:11.5px;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-p-go.pxb-btn{min-height:30px;padding:3px 12px 3px 22px;border:0;border-radius:10px;background:#1f3a68;color:#f4efe3;font-size:12px;box-shadow:none;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-p-go.pxb-btn:hover{background:#2a4a80;}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-p-x{color:rgba(42,74,128,.4);}' +
            '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win .wgt-empty{color:#6a7fa6;}' +
            '.wgc-gatherhero .wgc-desc{max-width:30em;}' +
            '.wgc-tileout{position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;}' +
            // 🎭 旅人偶遇：劇情演完停在他問你那句，三個回法（劇情自己的選項鈕），不標哪句好
            '.wg-vnpick{position:absolute;left:0;right:0;bottom:0;top:0;z-index:950;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:10px;padding:0 16px 9%;background:linear-gradient(0deg,rgba(5,4,2,.82),rgba(5,4,2,.35) 45%,rgba(5,4,2,0) 70%);}' +
            '.wg-vnpick-k{font-size:12px;letter-spacing:.3em;color:rgba(212,175,55,.75);margin-bottom:4px;}' +
            '.wg-vnpick-c{text-align:left;}' +
            '.wg-vnpick.picked .wg-vnpick-c:not(.on),.wg-vnpick.picked .wg-vnpick-leave{opacity:.35;pointer-events:none;}' +
            '.wg-vnpick-c.on{border-color:#d4af37;background:rgba(212,175,55,.15);}' +
            '.lobby-left.wg-gathering .wg-trav-hint{display:block !important;cursor:pointer;}' +   // 集合場所：旅人頭上的對話泡泡一直亮著
            // 集合場所時大廳自己的介面（地點標籤、動態、右邊那排、右上小鈕、聊天鈕）先收起來：世界門那幾顆鈕才是這頁的操作
            '.lobby-left.wg-gathering #lb-scene-badge,.lobby-left.wg-gathering #lb-feed,.lobby-left.wg-gathering #lb-dock,.lobby-left.wg-gathering .lstage-set-btn,.lobby-left.wg-gathering .lstage-edit-btn,' +
              '.lobby-left.wg-gathering .lstage-theater-btn,.lobby-left.wg-gathering .lstage-chat-fab,.lobby-left.wg-gathering .lstage-joy{visibility:hidden;}' +
            '.wgc-gather .wgm-top{background:linear-gradient(180deg,rgba(14,10,6,.82),rgba(14,10,6,0));}' +
            '.wgc-maphero .wgc-kicker{font-size:clamp(12px,1vw,15px);color:#e2a85c;}' +
            '.wgc-maphero .wgc-title{font-size:clamp(30px,3.4vw,54px);margin:.08em 0 .12em;}' +
            '.wgc-maphero .wgc-desc{font-size:clamp(12px,1vw,14px);line-height:1.7;color:#d8c4a6;}' +
            '.wgc-pc{display:block;margin-top:14px;pointer-events:auto;}' +
            '.wgc-pc>span{display:flex;align-items:baseline;gap:10px;font-size:13px;letter-spacing:.18em;color:#f3eadb;margin-bottom:6px;}' +
            '.wgc-pc em{font-style:normal;font-size:11px;letter-spacing:.1em;color:rgba(216,196,166,.75);}' +
            '.wg-win.wgbp.wgcine .wgc-pc textarea.wg-input{width:100%;min-height:0;resize:none;background:rgba(20,15,10,.55);border:1px solid rgba(226,201,161,.35);border-radius:6px;color:#f3eadb;font-size:14px;line-height:1.6;padding:8px 10px;}' +
            '.wg-win.wgbp.wgcine .wgc-pc textarea.wg-input::placeholder{color:rgba(216,196,166,.55);}' +
            '.wg-win.wgbp.wgcine .wgc-pc textarea.wg-input:focus{outline:none;border-color:#e2a85c;}' +
            '@media (max-width:600px){.wgm-top{height:170px;background:linear-gradient(180deg,rgba(14,10,6,.8),rgba(14,10,6,.6) 60%,rgba(14,10,6,0));}.wgm-stage .bm-card{top:auto;bottom:88px;max-height:calc(100% - 240px);}.wgm-name{top:calc(5% + 40px);font-size:14px;}.wgm-stage .bm-lv{bottom:auto;top:calc(5% + 76px);}}' +   // 手機：從下面出來，但要停在右下「繼續」上面
            '.wgcine .wgbp-paper,.wg-win.wgbp.wgcine .wgbp-compass,.wgcine .wg-cats,.wgcine .wg-head{display:none !important;}' +
            '.wg-win.wgbp.wgcine .wg-body{position:absolute;inset:0;padding:0;overflow:hidden;z-index:2;max-width:none;margin:0;}' +
            '.wgc-bg{position:absolute;inset:-3%;z-index:0;overflow:hidden;background:#1a140e;}' +
            '.wgc-bg img{width:100%;height:100%;object-fit:cover;display:block;transform:scale(1.09) translateX(var(--wgc-x,0));transition:transform 1.6s cubic-bezier(.2,.7,.2,1);}' +
            '.wgc-in .wgc-bg img{transform:scale(1.02) translateX(var(--wgc-x,0));}' +
            '.wgc-shade{position:absolute;inset:0;z-index:1;pointer-events:none;' +
              'background:linear-gradient(90deg,rgba(14,10,6,.9) 0%,rgba(14,10,6,.62) 38%,rgba(14,10,6,.08) 70%),radial-gradient(ellipse at 60% 50%,transparent 45%,rgba(0,0,0,.62) 100%);}' +
            '.wgcine .wgc-hero,.wgcine .wgc-back,.wgcine .wg-steps,.wgcine .wg-steps-foot,.wgcine .wgc-panel{font-family:"Noto Serif TC","Source Han Serif TC","Songti TC","PMingLiU",serif;}' +
            '.wgc-back{position:absolute;left:4%;top:5%;z-index:5;display:flex;align-items:center;gap:10px;background:none;border:0;color:#f3eadb;font-size:clamp(14px,1.25vw,18px);letter-spacing:.18em;cursor:pointer;padding:6px 0;}' +
            '.wgc-back:hover{color:#e2a85c;}' +
            '.wg-win.wgbp.wgcine .wg-steps{position:absolute;right:4%;top:5%;z-index:5;display:flex;gap:clamp(16px,2.2vw,34px);margin:0;padding:0;background:none;border:0;}' +
            '.wg-win.wgbp.wgcine .wg-steps b{display:none;}' +
            '.wg-win.wgbp.wgcine .wg-step{background:none;border:0;border-bottom:2px solid transparent;border-radius:0;box-shadow:none;color:rgba(243,234,219,.55);font-size:clamp(15px,1.4vw,21px);letter-spacing:.22em;padding:0 0 7px;cursor:pointer;}' +
            '.wg-win.wgbp.wgcine .wg-step i{display:none;}' +
            '.wg-win.wgbp.wgcine .wg-step.on{color:#f3eadb;background:none;border-color:transparent;border-bottom-color:#e2a85c;font-weight:500;}' +
            '.wg-win.wgbp.wgcine .wg-step:hover{color:#f3eadb;}' +
            '.wg-win.wgbp.wgcine .wg-step.done{color:rgba(243,234,219,.62);background:none;}' +
            '.wgc-hero{position:absolute;left:7%;top:24%;width:min(56%,820px);z-index:3;color:#f3eadb;}' +
            '.wgc-hero.wgc-side{top:20%;width:min(38%,560px);}' +
            '.wgc-kicker{font-size:clamp(14px,1.6vw,24px);letter-spacing:.25em;color:#d8c4a6;}' +
            '.wgc-title{font-size:clamp(42px,6.6vw,112px);font-weight:500;line-height:1.12;margin:.12em 0 .32em;letter-spacing:.04em;text-shadow:0 2px 18px rgba(0,0,0,.45);}' +
            '.wgc-side .wgc-title{font-size:clamp(36px,4.6vw,80px);}' +
            '.wgc-desc{font-size:clamp(12.5px,1.15vw,17px);line-height:2;letter-spacing:.12em;color:#e9dcc6;max-width:34em;}' +
            '.wgc-meta{margin-top:18px;display:flex;flex-wrap:wrap;gap:8px;}' +
            '.wgc-meta span{border:1px solid rgba(226,201,161,.5);padding:3px 11px;font-size:12px;letter-spacing:.14em;color:#e2c9a1;}' +
            '.wgc-core{margin-top:16px;font-size:12.5px;line-height:1.95;letter-spacing:.06em;color:rgba(233,220,198,.72);max-width:38em;' +
              'display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;}' +
            '.wgc-panel{position:absolute;right:4%;top:15%;bottom:auto;max-height:64%;width:min(50%,820px);z-index:4;overflow-y:auto;overscroll-behavior:contain;' +
              'background:rgba(246,241,232,.96);border:1px solid rgba(226,201,161,.75);padding:18px 20px;box-shadow:0 18px 50px rgba(0,0,0,.45);}' +
            // 12-04：出發頁（九宮格、暫離回去）那塊拿掉米白紙，改半透明暗底＋上下兩條細金線（跟右下主鈕同一套）；旅人頁之後改成集合場所，先不動

            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark{background:linear-gradient(180deg,rgba(12,9,6,.62),rgba(12,9,6,.46));border:0;border-top:1px solid rgba(226,201,161,.45);border-bottom:1px solid rgba(226,201,161,.45);box-shadow:none;color:#f3eadb;scrollbar-color:rgba(226,201,161,.35) transparent;}' +
            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-section-head,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-section-title{color:#f3eadb;}' +
            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-section-note,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-note,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-empty,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wgt-empty,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wgt-rec-hint,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-card-sub,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-entry-text,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wgt-p-job,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wgt-p-nm i{color:#d8c4a6;}' +
            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-empty i{color:#e2a85c;}' +
            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-card,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wgt-person,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wgt-recruit,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wgt-roster{background:rgba(255,255,255,.05);border-color:rgba(226,201,161,.28);box-shadow:none;}' +
            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-card-title,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wgt-p-nm{color:#f3eadb;}' +
            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wgt-person.on{background:rgba(226,168,92,.12);border-color:rgba(226,168,92,.55);}.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wgt-p-on{color:#e2a85c;}' +
            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-input{background:rgba(20,15,10,.55);border:1px solid rgba(226,201,161,.35);border-radius:6px;color:#f3eadb;}.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-input::placeholder{color:rgba(216,196,166,.55);}.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-input:focus{outline:none;border-color:#e2a85c;}' +
            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-chip,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-tag{background:rgba(255,255,255,.06);border-color:rgba(226,201,161,.35);color:#e9dcc6;}' +
            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-btn,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wgt-p-go{background:rgba(226,168,92,.16);border:1px solid rgba(226,168,92,.6);border-radius:4px;color:#f3eadb;box-shadow:none;}.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-btn:hover,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wgt-p-go:hover{background:rgba(226,168,92,.32);}' +
            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-btn.ghost{background:transparent;border-color:rgba(226,201,161,.35);color:#e2c9a1;}' +
            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-mgr-btn{background:transparent;border:1px solid rgba(226,201,161,.45);color:#f3eadb;white-space:nowrap;}.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-mgr-btn:hover,.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-mgr-btn.on{background:rgba(226,168,92,.3);border-color:#e2a85c;color:#fff;}' +
            '.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-section-head{flex-wrap:wrap;row-gap:6px;}.wg-win.wgbp.wgcine .wgc-panel.wgc-dark .wg-section-title{white-space:nowrap;}' +
            '.wg-win.wgbp.wgcine .wgc-panel .wg-spawn,.wg-win.wgbp.wgcine .wgc-panel .wg-spawn-grid.has-map .wg-spawn{background:rgba(14,10,6,.66);border-color:rgba(226,201,161,.35);}.wg-win.wgbp.wgcine .wgc-panel .wg-spawn:hover{background:rgba(14,10,6,.8);border-color:rgba(226,201,161,.6);}' +
            '.wg-win.wgbp.wgcine .wgc-panel .wg-spawn.on{background:rgba(226,168,92,.3);border-color:#e2a85c;box-shadow:0 0 0 1px #e2a85c;}.wg-win.wgbp.wgcine .wgc-panel .wg-spawn-n{color:#f3eadb;}.wg-win.wgbp.wgcine .wgc-panel .wg-spawn-s{color:#d8c4a6;}' +
            '.wg-win.wgbp.wgcine .wg-steps-foot{position:absolute;right:4%;bottom:6%;left:auto;top:auto;z-index:5;display:flex;align-items:center;justify-content:flex-end;gap:18px;margin:0;padding:0;border:0;background:none;width:auto;}' +
            '.wg-win.wgbp.wgcine .wg-btn.wgc-go{display:flex;align-items:center;justify-content:space-between;gap:24px;min-width:min(36vw,520px);padding:14px 8px;' +
              'background:none;border:0;border-top:1px solid #e2c9a1;border-bottom:1px solid #e2c9a1;border-radius:0;box-shadow:none;color:#f3eadb;font-size:clamp(16px,1.6vw,24px);letter-spacing:.26em;cursor:pointer;}' +
            '.wg-win.wgbp.wgcine .wg-btn.wgc-go i{font-size:.9em;transition:transform .3s;}' +
            '.wg-win.wgbp.wgcine .wg-btn.wgc-go:hover{color:#e2a85c;border-color:#e2a85c;}' +
            '.wg-win.wgbp.wgcine .wg-btn.wgc-go:hover i{transform:translateX(6px);}' +
            '.wg-win.wgbp.wgcine .wg-steps-foot .wg-btn.ghost{background:none;border:0;color:#e2c9a1;font-size:13px;letter-spacing:.16em;text-decoration:underline;text-underline-offset:5px;padding:4px 0;}' +
            '.wg-win.wgbp.wgcine .wg-invited{position:absolute;right:4%;bottom:2%;z-index:5;background:none;border:0;color:#e2c9a1;}' +
            // 進場：字依序浮上、紙那塊晚一點淡進來
            '.wgc-hero>*,.wgcine .wgc-back,.wg-win.wgbp.wgcine .wg-steps,.wg-win.wgbp.wgcine .wg-steps-foot,.wgcine .wgc-panel{opacity:0;transform:translateY(14px);transition:opacity .7s ease,transform .8s cubic-bezier(.2,.7,.2,1);}' +
            '.wgc-in .wgc-hero>*,.wgc-in .wgc-back,.wg-win.wgbp.wgcine.wgc-in .wg-steps,.wg-win.wgbp.wgcine.wgc-in .wg-steps-foot,.wgc-in .wgc-panel{opacity:1;transform:none;}' +
            '.wgc-hero>:nth-child(1){transition-delay:.12s;}.wgc-hero>:nth-child(2){transition-delay:.26s;}.wgc-hero>:nth-child(3){transition-delay:.42s;}' +
            '.wgc-hero>:nth-child(4),.wgc-hero>:nth-child(5){transition-delay:.56s;}.wgcine .wgc-panel{transition-delay:.4s;}.wg-win.wgbp.wgcine .wg-steps-foot{transition-delay:.62s;}' +
            '@media (prefers-reduced-motion:reduce){.wgc-bg img,.wgc-hero>*,.wgcine .wgc-back,.wg-win.wgbp.wgcine .wg-steps,.wg-win.wgbp.wgcine .wg-steps-foot,.wgcine .wgc-panel{transition:none;}}' +
            '@media (max-width:760px){' +
              '.wgc-shade{background:linear-gradient(180deg,rgba(14,10,6,.55) 0%,rgba(14,10,6,.35) 30%,rgba(14,10,6,.85) 62%,rgba(14,10,6,.95) 100%);}' +
              '.wgc-back{left:5%;top:3.5%;}' +
              '.wg-win.wgbp.wgcine .wg-steps{right:5%;top:3.5%;gap:16px;}' +
              '.wgc-hero,.wgc-hero.wgc-side{left:6%;right:6%;width:auto;top:auto;bottom:22%;}' +
              '.wgc-hero.wgc-side{top:10%;bottom:auto;}' +
              '.wgc-title{font-size:clamp(38px,12vw,60px);}' +
              '.wgc-side .wgc-title{font-size:clamp(30px,9vw,44px);}' +
              '.wgc-panel{left:4%;right:4%;width:auto;top:28%;bottom:auto;max-height:52%;padding:14px;}' +
              '.wgc-hero.wgc-maphero{left:5%;right:5%;width:auto;top:auto;bottom:calc(3.5% + 104px);}' +
              '.wgc-hero.wgc-gatherhero{top:calc(3.5% + 44px);bottom:auto;}.wgc-gatherhero .wgc-desc{display:none;}' +
              '.wgc-panel.wgc-gpanel{left:4%;right:4%;width:auto;top:auto;bottom:calc(3.5% + 64px);max-height:40%;}' +
              '.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win{width:auto;padding:16px 14px 0;gap:10px;}.wg-win.wgbp.wgcine .wgc-gpanel.pxb-win>.pxb-foot{margin:auto -14px 0;}' +
              '.wgc-gather .wgm-top{height:170px;}' +
              '.wgc-maphero .wgc-title{font-size:clamp(24px,7.5vw,34px);}.wgc-maphero .wgc-desc{display:none;}.wgc-maphero .wgc-desc.wgc-job{display:block;margin-top:4px;font-size:12px;line-height:1.5;color:#e2a85c;letter-spacing:.08em;}.wgc-pc{margin-top:8px;}' +
              '.wgc-fullmap .wgm-bot{height:min(60%,430px);}.wgc-fullmap .wgm-name{display:none;}' +
              '.wgc-fullmap .wgm-stage .bm-card{top:calc(3.5% + 48px);bottom:auto;left:12px;right:12px;width:auto;max-height:calc(100% - 3.5% - 48px - 340px);}' +   // 340＝底下出發地、我的身分、DIVE 那塊的高（委託多時卡片自己捲，不壓到它）
              '.wgc-fullmap .wgm-stage .bm-zoom{top:calc(3.5% + 52px);}' +
              '.wg-win.wgbp.wgcine .wg-steps-foot{left:5%;right:5%;bottom:3.5%;flex-wrap:wrap;justify-content:flex-end;row-gap:6px;}' +
              '.wg-win.wgbp.wgcine .wg-btn.wgc-go{flex:1 1 100%;min-width:0;order:2;}' +
            '}' +
            '@media (max-width:1240px){.wgbp-shelf{grid-template-columns:repeat(2,1fr);}}' +
            // 窗口兩格（世界門／藏書）：🚨 別叫 wg-tabs／wg-tab，偶遇旅人那張卡的分頁已經用掉這兩個名字
            //   12-04 兩格搬進頂列當標題：大字＋英文小字，選到的深藍、底線壓在頂列那條線上；沒選到的淡藍灰
            '.wg-cats{display:flex;align-items:flex-end;gap:4px;min-width:0;}' +
            '.wg-cat{appearance:none;position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:5px;border:0;background:none;' +
              'padding:0 8px 11px;margin:0 6px -1.6px 0;cursor:pointer;font-family:inherit;color:#9aa8c3;white-space:nowrap;}' +
            '.wg-cat b{font-size:22px;font-weight:900;letter-spacing:.3em;line-height:1;}' +
            '.wg-cat small{font-size:8.5px;letter-spacing:.38em;line-height:1;opacity:.85;}' +
            '.wg-cat:hover{color:#46639b;}' +
            '.wg-cat.on{color:#1f3a68;}' +
            '.wg-cat.on::after{content:"";position:absolute;left:8px;right:12px;bottom:0;height:3px;background:#1f3a68;}' +
            '.wg-cat:focus-visible{outline:2px solid #2f5fc4;outline-offset:2px;}' +
            '.wgbp-blk.empty{border:1.6px dashed rgba(42,74,128,.55);background:transparent;box-shadow:none;align-items:center;' +
              'justify-content:center;gap:9px;min-height:210px;text-align:center;transform:none;padding:14px;box-sizing:border-box;}' +
            '.wgbp-blk.empty::after{display:none;}' +
            '.wgbp-blk.empty:hover{transform:translateY(-3px);}' +
            '.wgbp-blk.empty i.big{font-size:24px;color:#2a4a80;}' +
            '.wgbp-empty-nm{font-size:15px;font-weight:700;letter-spacing:.18em;color:#1f3a68;}' +
            '.wgbp-empty-cc{font-size:11px;line-height:1.8;color:#46639b;letter-spacing:.05em;}' +
            // ── 📄 wgbp-sub=詳情/種子頁 ──
            // 🚨圖紙的外框尺寸「每一頁都一樣」(以前點進去寬度縮了、變來變去很醜):
            //   換頁不動窗,只把單欄內容限寬置中——視覺上就是同一張圖紙翻頁,不是換了一個面板。
            // 🚨 只有種子頁(單欄表單)限寬置中;詳情三頁一律吃滿圖紙寬度——
            //    窗開了 900+ 卻把內容關在 620 裡、左右各留一大塊白,等於有空間不利用。
            '.wg-win.wgbp.wgbp-sub .wg-body.wgd-narrow > *{max-width:620px;width:100%;box-sizing:border-box;margin-left:auto;margin-right:auto;}' +
            '.wgd-split{display:grid;grid-template-columns:1.12fr .88fr;gap:16px;align-items:stretch;min-height:0;}' +
            // 左:大概念圖,名字/概念/標籤壓在圖上(海報)
            '.wgd-art{position:relative;overflow:hidden;border:1.4px solid #2a4a80;background:#1c3358;min-height:230px;}' +
            '.wgd-art img{width:100%;height:100%;object-fit:cover;display:block;}' +
            '.wgd-noart{width:100%;height:100%;min-height:230px;display:grid;place-items:center;color:rgba(207,224,248,.5);font-size:40px;}' +
            '.wgd-art-visits{position:absolute;top:10px;right:10px;z-index:2;padding:2px 10px;background:rgba(247,250,253,.92);' +
              'border:1.2px solid #2a4a80;border-radius:2px;font-size:10.5px;letter-spacing:.16em;color:#1f3a68;}' +
            '.wgd-art-ov{position:absolute;left:0;right:0;bottom:0;padding:26px 14px 12px;' +
              'background:linear-gradient(rgba(10,20,40,0),rgba(10,20,40,.45) 38%,rgba(10,20,40,.86));}' +
            '.wgd-art-name{color:#fff;font-size:21px;font-weight:700;letter-spacing:.16em;line-height:1.3;' +
              'text-shadow:0 2px 10px rgba(10,20,40,.75);}' +
            '.wgd-art-concept{margin-top:5px;color:#eaf1fb;font-size:12.5px;line-height:1.65;letter-spacing:.03em;' +
              'text-shadow:0 1px 8px rgba(10,20,40,.8);}' +
            '.wgd-art-ov .wg-tags{margin-top:8px;}' +
            '.wgd-art-ov .wg-tag{background:rgba(247,250,253,.92);border-color:rgba(42,74,128,.5);color:#1f3a68;}' +
            '.wgd-art-ov .wg-tag.warn{background:rgba(255,240,238,.95);}' +
            // 右:世界檔案(自己捲,不把整頁撐長)+ 操作鈕
            '.wgd-side{display:flex;flex-direction:column;gap:10px;min-height:0;}' +
            '.wgd-doc{flex:1;min-height:0;display:flex;flex-direction:column;background:#fff;' +
              'border:1.2px solid rgba(42,74,128,.45);padding:11px 13px;box-sizing:border-box;}' +
            '.wgd-doc-hd{flex:none;padding-bottom:7px;margin-bottom:8px;border-bottom:1.2px solid rgba(42,74,128,.35);' +
              'font-size:12.5px;font-weight:700;letter-spacing:.3em;color:#1f3a68;}' +
            '.wgd-doc .wg-entry-text{flex:1;min-height:0;overflow-y:auto;color:#46639b;font-size:12px;line-height:1.9;' +
              'scrollbar-width:thin;padding-right:4px;}' +
            '.wgd-side .wg-btn{margin-top:0;flex:none;}' +
            // 桌機:海報頁自己不捲,圖與檔案都在一眼內(要捲的是右邊那份檔案)
            '.wg-win.wgbp.wgbp-sub .wg-body.wgd-st1{overflow:hidden;padding-bottom:18px;}' +
            '.wg-body.wgd-st1 .wgd-split{flex:1;min-height:0;}' +
            // 出發頁的兩欄：整塊撐滿這一頁，左欄的九宮格與右欄的身分欄各自吃滿自己那欄的高度
            '.wgd-split3{flex:1;min-height:0;}' +
            '.wgd-spawn-col,.wgd-pc-col{display:flex;flex-direction:column;min-height:0;}' +
            '.wgd-pc-col .area{flex:1;min-height:96px;resize:none;line-height:1.6;}' +
            // 詳情頁把右下的圖紙標題欄收掉:那塊在檔案庫是裝飾,在這裡會壓住內容(空間留給正文)
                        // 底部兩顆:靠右、各自照內容寬(滿寬平分會變兩條大長條)
            '.wg-steps-foot{justify-content:flex-end;gap:10px;flex-wrap:wrap;align-items:center;}' +
            '.wg-steps-foot .aui-help{margin-right:auto;font-size:16px;color:#2a4a80;opacity:.6;}' +
            '.wg-note.wg-invited{text-align:right;color:#2a4a80;}' +
            // 🚨 width:auto 不能省:.wg-btn 本身是 width:100%,只寫 flex:0 0 auto 的話 basis 讀的還是那個 100%
            '.wg-steps-foot .wg-btn{flex:0 0 auto;width:auto;min-width:132px;padding-left:18px;padding-right:18px;}' +
            // 第三頁多一顆「通知主角」（主角人在奧瑞亞時）：手機寬放不下三顆 132 → 上一步、通知主角一排平分，DIVE 自己一整排
            '@media (max-width:520px){.wg-steps-foot:has([data-act="invite"],[data-act="uninvite"]) .wg-btn{min-width:0;flex:1 1 38%;padding-left:8px;padding-right:8px;}' +
              '.wg-steps-foot:has([data-act="invite"],[data-act="uninvite"]) [data-act="dive"]{flex-basis:100%;}}' +
            // ── 🧑‍🤝‍🧑 旅人頁:左編成、右名冊(可直接去找人)+召集(收合) ──
            '.wgt-side{display:flex;flex-direction:column;gap:8px;min-width:0;}' +
            '.wgt-roster{display:flex;flex-direction:column;gap:6px;max-height:262px;overflow-y:auto;' +
              'padding:6px;background:#fff;border:1.2px solid rgba(42,74,128,.45);scrollbar-width:thin;}' +
            '.wgt-roster.flash{animation:wgtFlash .9s ease;}' +
            '@keyframes wgtFlash{0%,100%{box-shadow:none;}30%,70%{box-shadow:0 0 0 2px #b9924f;}}' +
            '.wgt-person{display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid rgba(42,74,128,.28);background:#f7fafd;}' +
            '.wgt-person.on{border-color:rgba(44,110,73,.5);background:rgba(44,110,73,.05);}' +
            '.wgt-p-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;cursor:pointer;}' +
            '.wgt-p-nm{font-size:12.5px;font-weight:700;color:#1f3a68;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
            '.wgt-p-nm i{margin-left:5px;font-style:normal;font-size:10px;color:#46639b;opacity:.75;}' +
            '.wgt-p-job{font-size:10.5px;color:#46639b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
            '.wgt-p-go{flex:none;display:inline-flex;align-items:center;gap:5px;padding:4px 10px;cursor:pointer;' +
              'border:1.2px solid #2a4a80;border-radius:2px;background:#2a4a80;color:#f2f5fb;font-family:inherit;font-size:11px;letter-spacing:.06em;}' +
            '.wgt-p-go:hover{background:#1e3554;}' +
            '.wgt-p-on{flex:none;font-size:10.5px;color:#2c6e49;letter-spacing:.06em;white-space:nowrap;}' +
            '.wgt-p-x{flex:none;cursor:pointer;color:rgba(42,74,128,.45);font-size:12px;padding:0 2px;}' +
            '.wgt-p-x:hover{color:#b8564a;}' +
            '.wgt-empty{padding:18px 10px;text-align:center;color:#46639b;font-size:11.5px;line-height:1.9;}' +
            '.wgt-rec-btn{position:relative;}' +
            '.wgt-rec-caret{position:absolute;right:12px;top:50%;transform:translateY(-50%);font-size:10px;transition:transform .18s;}' +
            '.wgt-rec-btn.on .wgt-rec-caret{transform:translateY(-50%) rotate(180deg);}' +
            '.wgt-recruit{display:flex;flex-direction:column;gap:7px;padding:10px;background:#fff;border:1.2px solid rgba(42,74,128,.45);}' +
            '.wgt-recruit[hidden]{display:none;}' +
            // 🚨這一頁的高度是圖紙窗給的，不是內容決定的：頁面自己撐滿(flex:1/min-height:0)，
            //    清單吃掉剩下的全部，底下那一列與輸入框一律 flex:none 不准壓縮清單。
            '.wgh-page{flex:1;min-height:0;display:flex;flex-direction:column;}' +
            '.wgh-page>.wg-section-head,.wgh-page>.wg-input,.wgh-page>.wg-btn,.wgh-foot{flex:none;}' +
            '.wgh-list{flex:1 1 auto;min-height:64px;overflow:auto;display:flex;flex-direction:column;gap:1px;' +
              'margin:9px 0;padding:5px;background:#fff;border:1.2px solid rgba(42,74,128,.45);}' +
            '.wgh-foot{display:flex;gap:8px;margin-top:8px;}' +
            '.wgh-foot .wg-btn{flex:1;margin:0;}' +
            '.wgh-list+.wg-input{margin-bottom:7px;}' +
            // 疊在圖紙上的小卡：只有這一件事，關掉就回到清單
            '.wg-modal{position:absolute;inset:0;z-index:40;display:grid;place-items:center;padding:18px;' +
              'background:rgba(16,26,45,.42);backdrop-filter:blur(2px);}' +
            '.wg-modal-card{width:min(420px,100%);max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:8px;' +
              'padding:16px 16px 14px;background:#f7fafd;border:1.4px solid #2a4a80;box-shadow:0 18px 44px rgba(16,26,45,.4);}' +
            '.wg-modal-hd{font-size:13px;font-weight:800;letter-spacing:.06em;color:#1f3a68;}' +
            '.wg-modal-card .area{resize:vertical;min-height:96px;line-height:1.55;}' +
            '.wg-modal-card .area.tall{min-height:min(46vh,300px);}' +
            '.wg-modal-row{display:flex;gap:8px;margin-top:2px;}' +
            '.wg-modal-row .wg-btn{flex:1;margin:0;}' +
            '.wgh-grp{font-size:10px;font-weight:800;letter-spacing:.08em;color:rgba(42,74,128,.72);padding:6px 4px 3px;}' +
            '.wgh-row{display:flex;align-items:center;gap:8px;padding:6px 7px;cursor:pointer;font-size:12.5px;}' +
            '.wgh-row:hover{background:rgba(42,74,128,.09);}' +
            '.wgh-row.dim{opacity:.45;cursor:default;}' +
            '.wgh-row input{margin:0;flex:0 0 auto;accent-color:#2a4a80;}' +
            '.wgh-nm{flex:1;font-weight:700;color:#16223a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}' +
            '.wgh-src{flex:0 0 auto;font-size:10px;color:rgba(22,34,58,.5);}' +
            '.wgh-x{flex:0 0 auto;width:16px;text-align:center;color:rgba(22,34,58,.35);font-size:11px;cursor:pointer;}' +
            '.wgh-x:hover{color:#b3402f;}' +

            '.wgt-rec-hint{font-size:10.5px;color:#46639b;letter-spacing:.08em;}' +
            '.wgt-rec-hint.age{margin-top:6px;}' +
            '.wgt-recruit .wg-btn{margin-top:2px;}' +
            '.wg-win.wgbp .wg-card{border-radius:0;border:1.2px solid rgba(42,74,128,.45);background:#fff;box-shadow:none;}' +
            '.wg-win.wgbp .wg-card-title{color:#1f3a68;}' +
            '.wg-win.wgbp .wg-card-sub,.wg-win.wgbp .wg-entry-text{color:#46639b;}' +
            '.wg-win.wgbp .wg-tag{border-radius:2px;background:#f7fafd;border:1px solid rgba(42,74,128,.45);color:#46639b;}' +
            '.wg-win.wgbp .wg-tag.warn{border:1.4px solid #b8564a;color:#b8564a;border-radius:3px;font-weight:700;background:rgba(184,86,74,.06);}' +
            '.wg-win.wgbp .wg-art{border-radius:0;border:1.2px solid #2a4a80;}' +
            '.wg-win.wgbp .wg-step{border-radius:2px;color:#46639b;background:#f7fafd;border:1px solid rgba(42,74,128,.3);}' +
            '.wg-win.wgbp .wg-step.done{color:#1f3a68;}' +
            '.wg-win.wgbp .wg-step.on{background:linear-gradient(180deg,#2c4a7e,#1e3554);border-color:#1e3554;color:#f4efe3;}' +
            '.wg-win.wgbp .wg-steps b{color:rgba(42,74,128,.4);}' +
            '.wg-win.wgbp .wg-input{border:1.2px solid rgba(42,74,128,.45);border-radius:2px;background:#fff;color:#1f3a68;font-family:inherit;}' +
            '.wg-win.wgbp .wg-chip{border-radius:2px;background:#fff;border:1px solid rgba(42,74,128,.45);color:#1f3a68;}' +
            '.wg-win.wgbp .wg-empty{color:#46639b;}' +
            '.wg-win.wgbp .wg-empty i{color:#2a4a80;}' +
            '.wg-win.wgbp .wg-spawn{border-radius:2px;border:1.2px solid rgba(42,74,128,.4);}' +
            '.wg-win.wgbp .wg-spawn.on{border-color:#1e3554;box-shadow:0 0 0 1px #1e3554;}' +
            '.wg-win.wgbp .wg-spawn-n{color:#1f3a68;}' +
            '.wg-win.wgbp .wg-spawn-s{color:#46639b;}' +
            '@media (max-width:760px){' +
              '.wg-win.wgbp,.wg-win.wgbp.wgbp-sub{width:auto;left:10px;right:10px;top:12px;bottom:170px;transform:none;height:auto;min-height:0;max-height:none;}' +
              '.wg-win.wgbp .wg-head{margin:14px 14px 0;}' +
              // 人在世界裡時右上角有暫離、撤離兩顆：手機窄放不下「視差進行中」那塊（兩顆按鈕已經說明人在世界裡），按鈕也收窄
              '.wg-win.wgbp .wg-mode-pill.para{display:none;}' +
              '.wg-leave-top{margin-left:6px;padding:0 9px;letter-spacing:.04em;}' +
              '.wg-win.wgbp .wg-mode-pill.para~.wg-leave-top:not([hidden]){margin-left:auto;}' +
              '.wg-win.wgbp .wg-body{padding:12px 14px 20px;}' +
              '.wgbp-grid,.wgbp-books,.wgbp-shelf{grid-template-columns:1fr;gap:16px;}' +
              '.wg-cat{padding:0 5px 10px;margin-right:2px;}.wg-cat b{font-size:19px;letter-spacing:.2em;}.wg-cat small{font-size:7.5px;letter-spacing:.28em;}' +
              '.wg-cat.on::after{left:5px;right:8px;}' +
              '.wgbp-blk,.wgbp-blk:nth-child(odd),.wgbp-blk:nth-child(even){transform:none;}' +
              // 12-04 手機一列一本：左邊小方圖、右邊名字＋一行；入場次數收掉（一列放不下），管理模式那幾列排到下面整寬
              '.wgbp-grid,.wgbp-books,.wgbp-shelf{gap:12px;}' +
              '.wgbp-blk:not(.empty){display:grid;grid-template-columns:84px minmax(0,1fr);align-items:stretch;}' +
              '.wgbp-blk:not(.empty) .wgbp-art{grid-row:1/span 2;height:auto;min-height:84px;border-bottom:0;border-right:1.2px solid #2a4a80;}' +
              '.wgbp-blk:not(.empty) .wgbp-art img{position:absolute;inset:0;}' +   // 圖貼滿那格，不照原比例把這列撐高
              '.wgbp-blk:not(.empty) .wgbp-body2{grid-column:2;align-self:center;padding:10px 12px;gap:5px;}' +
              '.wgbp-blk:not(.empty) .wg-card-ops{grid-column:1/-1;padding-top:8px;}' +
              '.wgbp-blk:not(.empty) .wgbp-cc{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden;min-height:0;}' +
              '.wgbp-blk:not(.empty) .wgbp-nm{font-size:15px;letter-spacing:.08em;}' +
              '.wgbp-blk .wgbp-visits{display:none;}' +
              '.wgbp-blk.empty{min-height:0;padding:14px;}' +
              '.wg-win.wgbp .wgbp-compass{display:none;}' +
              '.wgbp-cc{min-height:0;}' +
              // 窄容器:海報收單欄,整頁改回可捲(圖佔一段、檔案接在下面)
              '.wgd-split{grid-template-columns:1fr;}' +
              '.wgd-split3{flex:none;}' +
              '.wg-spawn-grid.has-map{flex:none;aspect-ratio:auto;width:auto;}' +
              '.wgd-pc-col .area{flex:none;min-height:72px;}' +
              '.wg-win.wgbp.wgbp-sub .wg-body.wgd-st1{overflow-y:auto;}' +
              '.wg-body.wgd-st1 .wgd-split{flex:none;}' +
              '.wgd-art{min-height:0;aspect-ratio:16/9;}' +
              '.wgd-doc .wg-entry-text{max-height:38vh;}' +
              '.wgt-roster{max-height:200px;}}';
        doc.head.appendChild(st2);

    }

    let _winEl = null, _syncShelfCard = null;
    let _seeds = [];        // 本次抽出的種子(暫存,不落盤)
    let _busy = false;
    function _toast(msg) {
        try { AUI.toastr?.info(msg, '🌌 世界門'); } catch (e) {}
        console.log('[Worldgate③]', msg);
    }
    // 🎬 開關世界門窗（12-09 換成大廳工具窗共用的 PxBase.winFx；卡片照舊一張接一張浮上來，等白底浮出來才開始）
    //   關：只在按 ✕／Esc 時演（倒著播完才真的關）；程式自己關掉再開（換頁、DIVE、開別的窗）不演，
    //       畫面上才不會同時有兩個 .wg-win（大廳和窗格靠它找世界門窗）。
    //   大廳設置「演出動畫」關掉、系統開「減少動態」就不演；滿屏片頭／集合場所（wgcine）不演。
    //   🚨 只動 clip-path、opacity、translate（個別屬性）：.wg-win 用 transform 置中、卡片用 transform 微轉，動 transform 會蓋掉。
    const FX_EASE_OUT = 'cubic-bezier(.22,.9,.3,1)';
    // 卡片一張接一張浮上來：開窗、點分頁時記下起點（_cardsFxAt＋第一張要等多久 _cardsFxBase），1.2 秒內畫出來的卡片照這個起點演。
    //   世界門那格開的時候會畫兩次（讀完資料一次、體檢完再一次），第二次換上的新卡片照同一個起點接著演（負的 delay＝從半路開始），不會重來一次。
    let _cardsFxAt = 0, _cardsFxBase = 0;
    function _cardsArm(base) { _cardsFxAt = performance.now(); _cardsFxBase = base || 0; }
    function _fxOn() {
        try {
            if (localStorage.getItem('aurelia_reveal_fx') === '0') return false;
            if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
        } catch (e) {}
        return true;
    }
    function _winFx(box, dir, done) {
        // 開關窗走大廳工具窗共用那套（core/aurelia_pxbase.js 的 PxBase.winFx：左右各一串 L 型＋網格跟著長＋尾線慢慢淡）
        const PX = win.PxBase || window.PxBase;
        let ended = false;
        const end = () => { if (ended) return; ended = true; try { done && done(); } catch (e) {} };
        if (!box || !PX || !PX.winFx) { end(); return; }
        if (dir !== 'in') box.style.pointerEvents = 'none';
        // 長出來的格子對上這扇窗自己的圖紙（.wgbp-paper：每 24px 一條、橫線從下緣往上量、每 5 條一條粗的）
        PX.winFx(box, dir === 'in' ? 'in' : 'out', { grid: { step: 24, x0: 23.5, y0: 23.5, fromBottom: true, major: 5 } }).then(end, end);
    }
    // 卡片一張接一張浮上來（區塊標題、卡片照畫面順序；最多前 12 個有間隔，後面的跟第 12 個一起）
    function _cardsIn(b) {
        const since = performance.now() - _cardsFxAt;
        if (!_cardsFxAt || since > 1200 || !b || !_fxOn()) return;
        b.querySelectorAll('.wg-section-head, .wgbp-blk, .wg-warn').forEach((el, i) => {
            if (!el.animate) return;
            el.animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }],
                { duration: 280, delay: _cardsFxBase + Math.min(i, 11) * 45 - since, easing: FX_EASE_OUT, fill: 'backwards' });
        });
    }
    function closeGate() {
        if (_winEl?.classList.contains('act-shelf')) win.OS_CHAT_TIDY.close(true);
        _syncShelfCard = null;
        _bmOff();
        try { (win.OS_WG_SHELF || window.OS_WG_SHELF)?.leave?.(); } catch (e) {}   // 藏書開場白頁的卡片面板（iframe、音樂）一起拆
        if (!_gatherPending) _gatherOff(700);   // 從集合場所去找人：鏡頭留在沙發
        _winEl?.remove(); _winEl = null;
        try { win.document.querySelector('.lobby-left')?.classList.remove('void-dock-open'); } catch (e) {}
    }
    // 📚 窗口兩格：gate＝世界門（書、世界檔案庫）、shelf＝藏書（開場頁的入口：酒館＝這張角色卡的開場、網頁版＝書架）
    //   12-01 大廳「藏書」那顆改成開這個窗口停在藏書那格：同一件事（打開一個故事的開場）只留一個窗口，分類放。
    let _tab = 'gate', _gateChecked = false;
    function _gateChecks() {
        if (_gateChecked) return;
        _gateChecked = true;
        // 開窗順手把燈號校正回來（手動開過藍燈、或換世界時忘了關掉舊的，都在這裡自動修正；沒歪就不寫）
        _getCurrentId().then(id => _syncWorldLamps(id, '開面板')).catch(() => {});
        // 🩺 體檢：條目掉了自己補回來；沒掛在這張卡上只記下來，由列表頁提示（不自動改別人的角色卡）
        _healthCheck().then(r => {
            _health = r;
            if (r.fixed) _toast('世界檔案少了 ' + r.fixed + ' 份，已經補回來');
            if (_winEl && !_curDetailId && _tab === 'gate') { try { _renderList(); } catch (e) {} }
        }).catch(() => {});
    }
    function _setTab(t) {
        _tab = t === 'shelf' ? 'shelf' : 'gate';
        if (_winEl?.classList.contains('act-shelf')) return;   // 酒館的藏書只有這一頁
        if (_winEl) _winEl.querySelectorAll('[data-wg-tab]').forEach(x => x.classList.toggle('on', x.dataset.wgTab === t));
        if (_tab === 'shelf' && _syncShelfCard) {
            _winEl.classList.add('act-shelf');
            _body().replaceChildren();
            win.OS_CHAT_TIDY.open({ mount: _body(), onBack: () => _winEl?.querySelector('.wgbp-close')?.click(), onPlay: closeGate });
        } else if (_tab === 'gate') { _gateChecks(); _renderList(); } else _renderShelf();
        _syncShelfCard?.();
    }
    function gateTab() { return _winEl ? _tab : ''; }
    async function openGate(opts) {
        closeGate();
        _mgrOff();   // 每次開窗都從乾淨的檔案庫開始
        _tab = (opts && opts.tab === 'shelf') ? 'shelf' : 'gate';
        _gateChecked = false;
        if (_tab === 'gate') _gateChecks();
        _closeMeet();   // 右側停靠位互斥:開世界門先收組隊卡
        const doc = win.document;
        _ensureStyle(doc);
        const host = doc.querySelector('.lobby-left') || doc.body;
        host.classList.add('void-dock-open');
        const box = doc.createElement('div');
        // 🚨開窗當下就是圖紙皮:wgbp 若等 _renderList 讀完 DB 才掛,會先閃幾百毫秒的舊白窗
        box.className = 'wg-win wgbp';
        box.innerHTML =
            // 📐 航行圖紙的圖層(檔案庫頁才顯示;.wgbp 沒掛時全部 display:none)
            '<div class="wgbp-paper"><div class="wgbp-frame"></div></div>' +
            // 頂列：「世界門／藏書」兩格直接當窗的標題（選到的深藍＋底線），不再另外一排跟按鈕長一樣的框框；
            //   右邊「主世界」只是說人在哪，做成一行小字，不像按鈕
            '<div class="wg-head">' +
              '<div class="wg-cats" role="tablist">' +
                '<button type="button" class="wg-cat" role="tab" data-wg-tab="gate"><b>世界門</b><small>WORLD GATE</small></button>' +
                '<button type="button" class="wg-cat" role="tab" data-wg-tab="shelf"><b>藏書</b><small>ARCHIVE</small></button></div>' +
              '<span class="wg-mode-pill" data-wg-mode><i class="fa-solid fa-city"></i> 主世界</span>' +
              // 撤離視差：11-25 從檔案庫最底下搬到右上角（放底下太藏了）；只在視差世界裡出現（_refreshModePill 開關）
              '<button class="wg-leave-top wg-pause-top" type="button" data-wg-pause hidden title="先回奧瑞亞，之後回來接著"><i class="fa-solid fa-pause"></i><span>暫離</span></button>' +
              '<button class="wg-leave-top" type="button" data-wg-leave hidden><i class="fa-solid fa-door-open"></i><span>撤離視差</span></button>' +
              '<button class="wgbp-close" type="button" title="關上世界門"><i class="fa-solid fa-xmark"></i></button></div>' +
            '<div class="wg-body"></div>' +
            '<svg class="wgbp-compass" viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg">' +
              '<circle cx="30" cy="30" r="26" fill="none" stroke="#2a4a80" stroke-width="1.4"/>' +
              '<circle cx="30" cy="30" r="20" fill="none" stroke="#2a4a80" stroke-width="0.6" stroke-dasharray="2 3"/>' +
              '<path d="M30 8 L34 30 L30 52 L26 30 Z" fill="#2a4a80"/>' +
              '<path d="M30 8 L34 30 L30 30 Z" fill="#b9924f"/></svg>' +
            '';   // 右下角的圖紙標題欄（圖名、測繪、圖號、比例）11-25 拿掉：擋到底下的世界
        // 入口分開：從藏書開只有「藏書」一格（世界門的牌子、暫離、撤離都不在）；從世界門開只有「世界門」一格。
        //   兩件事各有各的入口，玩家要去世界門就得走到愛麗絲那裡
        box.classList.add('wg-only-' + _tab);
        box.querySelector('[data-wg-tab="' + (_tab === 'shelf' ? 'gate' : 'shelf') + '"]')?.remove();
        if (_tab === 'shelf') box.querySelectorAll('[data-wg-mode],[data-wg-pause],[data-wg-leave]').forEach(x => x.remove());
        if (_tab === 'shelf') box.querySelector('.wgbp-close')?.setAttribute('title', '關上藏書');
        host.appendChild(box);
        _winEl = box;
        // 酒館的藏書＝左邊角色卡、右邊這張卡的聊天存檔，第一格開新的（開場白從那裡進）；網頁版仍由書架接管。
        if (_tab === 'shelf' && !_pwa() && win.OS_CHAT_TIDY?.available()) _syncShelfCard = win.OS_CHAT_TIDY.mountShelf(box, () => _setTab('shelf'));
        if (_fxOn()) { _cardsArm(360); _winFx(box, 'in'); }   // 卡片等白底浮出來（開窗 0.9 秒的四成）再一張張浮上來
        // ✕ = 整個退出:連愛麗絲的對話一起結束(只關面板還要再點空地退對話,很煩)
        //   先倒著播完（_winFx 'out'），播完才真的關；播的時候窗點不到
        box.querySelector('.wgbp-close')?.addEventListener('click', () => {
            const go = () => { if (_winEl !== box) return; closeGate(); try { (win.LobbyStage || window.LobbyStage)?.endTalk?.(); } catch (e) {} };
            if (box.__fxClosing) return;
            if (box.classList.contains('wgcine') || !_fxOn()) { go(); return; }
            box.__fxClosing = true;
            _winFx(box, 'out', go);
        });
        // 「主世界」那顆是現在在哪的牌子：以前點了沒反應，像壞掉。點了講一句現在在哪、怎麼進去
        box.querySelector('[data-wg-mode]')?.addEventListener('click', () => {
            _toast(_gate()?.isInParallax?.() ? '現在在視差世界裡。要回奧瑞亞，按右上角的「撤離視差」。' : '現在在奧瑞亞城裡（主世界）。挑一個世界 DIVE，就會進到視差。');
        });
        box.querySelector('[data-wg-pause]')?.addEventListener('click', async (ev) => {
            const btn = ev.currentTarget;
            if (btn.disabled || _busy) return;
            btn.disabled = true; _busy = true;
            const r = await _pauseWorld();
            btn.disabled = false; _busy = false;
            _toast(r?.msg || '');
            _refreshModePill();
            if (r && r.ok) closeGate();
            else _renderList();
        });
        box.querySelector('[data-wg-leave]')?.addEventListener('click', async (ev) => {
            const btn = ev.currentTarget;
            if (btn.disabled) return;
            btn.disabled = true;   // 行李頁開著的期間別再疊一頁
            const r = await _leaveWorld();
            btn.disabled = false;
            _toast(r?.msg || '已返回主世界');
            _refreshModePill();
            if (r && r.back === 'sent') closeGate();   // 回程章開寫了：跟 DIVE 一樣收面板，讓玩家看劇情
            else _renderList();
        });
        box.querySelectorAll('[data-wg-tab]').forEach(x => x.addEventListener('click', () => { _curDetailId = null; _cardsArm(0); _setTab(x.dataset.wgTab); }));
        _refreshModePill();
        if (opts?.nightBook?.night) {
            box.querySelector('[data-wg-tab="gate"]')?.classList.add('on');
            return _renderDetail(opts.nightBook);
        }
        _setTab(_tab);
    }
    // ── 📖 藏書那格 ──
    //   酒館：角色卡＋聊天存檔（os_chat_tidy.js），不走這裡的書架；開場頁（StoryExtractor）從「開始新聊天」或還沒開始的存檔進。
    //   網頁版：書架上每一本（奧瑞亞、六本、自己寫的、匯入的角色卡）排成卡，按了在這扇窗裡換頁（os_wg_shelf.js）。
    // 網頁版：在這扇窗裡換頁打開一本書（w）或「加一本書」那幾顆（act）；頁面在 os_wg_shelf.js（OS_WG_SHELF）
    function _openShelf(w, act) {
        const S = win.OS_WG_SHELF || window.OS_WG_SHELF;
        if (!S || !_winEl) { _toast('藏書還沒載好，等一下再按一次'); return; }
        _curDetailId = null;
        S.open({
            body: _body, winEl: () => _winEl, toast: _toast, modal: _openWgModal,
            back: () => { if (_winEl) { _tab = 'shelf'; _renderShelf(); } },
            close: closeGate,
        }, w ? { book: w } : { act });
    }
    function _renderShelf() {
        const b = _body(); if (!b) return;
        try { (win.OS_WG_SHELF || window.OS_WG_SHELF)?.leave?.(); } catch (e) {}
        _winEl?.classList.remove('wgcine', 'wgc-in', 'wgc-gather', 'wgs-on'); _winEl?.querySelector('.wg-body')?.classList.remove('wgc-fullmap');   // 片頭樣式只給世界的三步和藏書點進去的頁
        _curDetailId = null;
        _winEl?.classList.add('wgbp');
        _winEl?.classList.remove('wgbp-sub');
        if (!_pwa()) {
            b.innerHTML = '<div class="wgt-empty">讀不到酒館的角色卡，重新整理後再試。</div>';
            return;
        }
        const books = Object.values(win.AURELIA_WORLDS || window.AURELIA_WORLDS || {}).concat(win.AURELIA_CUSTOM_WORLDS || window.AURELIA_CUSTOM_WORLDS || []);
        // 12-04 書架上面那排三顆拿掉（跟分頁長一樣、又不是同一類事）：
        //   自由劇情＝不挑書直接開始 → 書架第一張（深底、沒有封面）；撰寫新書／匯入角色卡＝加一本書 → 最後一張虛線卡裡的兩顆。
        //   小牌子只標不是內建的（角色卡、自己寫的）；在「藏書」這格裡每張都寫「藏書」等於沒寫。
        const kind = w => w.cardImport ? '角色卡' : w.custom ? '自己寫的' : '';
        const canImport = !!(win.OS_CARD_IMPORT || window.OS_CARD_IMPORT);
        b.innerHTML =
            '<div class="wg-section-head"><span class="wg-section-title"><i class="fa-solid fa-book-open"></i> 書架</span>' +
              '<span class="wg-section-note">' + books.length + ' 本</span></div>' +
            '<div class="wgbp-shelf">' +
              '<div class="wgbp-blk wgbp-free click" data-shelf-act="free-story">' +
                '<div class="wgbp-art"><i class="fa-solid fa-feather"></i></div>' +
                '<div class="wgbp-body2"><div class="wgbp-nm">自由劇情</div><div class="wgbp-cc">不挑世界，自己寫一段開場就開始</div></div></div>' +
              books.map((w, i) => {
                const k = kind(w);
                return '<div class="wgbp-blk click" data-shelf-i="' + i + '">' +
                  (k ? '<span class="wgbp-no">' + k + '</span>' : '') + '<span class="wgbp-pin"></span>' +
                  '<div class="wgbp-art">' + (w.cover ? '<img src="' + _esc(w.cover) + '" loading="lazy" alt="" onerror="this.remove()">' : '') + '</div>' +
                  '<div class="wgbp-body2"><div class="wgbp-nm"><i class="fa-solid fa-book"></i>' + _esc(w.title || w.name || '') + '</div>' +
                    '<div class="wgbp-cc">' + _esc(_plainPreview(w.desc || '', 60)) + '</div></div></div>';
              }).join('') +
              '<div class="wgbp-blk empty wgbp-add">' +
                '<div class="wgbp-empty-nm"><i class="fa-solid fa-plus"></i> 加一本書</div>' +
                '<div class="wgbp-add-two' + (canImport ? '' : ' one') + '">' +
                  '<button class="wg-mgr-btn" data-shelf-act="write-book"><i class="fa-solid fa-pen-nib"></i> 撰寫新書</button>' +
                  (canImport ? '<button class="wg-mgr-btn" data-shelf-act="import-card"><i class="fa-solid fa-file-import"></i> 匯入角色卡</button>' : '') +
                '</div></div>' +
            '</div>';
        _cardsIn(b);
        b.querySelectorAll('[data-shelf-i]').forEach(el => el.addEventListener('click', () => _openShelf(books[+el.dataset.shelfI])));
        b.querySelectorAll('[data-shelf-act]').forEach(el => el.addEventListener('click', () => _openShelf(null, el.dataset.shelfAct)));
    }
    function _refreshModePill() {
        if (!_winEl) return;
        const pill = _winEl.querySelector('[data-wg-mode]');
        if (!pill) return;
        const inPara = !!_gate()?.isInParallax?.();
        pill.classList.toggle('para', inPara);
        const lv = _winEl.querySelector('[data-wg-leave]');
        if (lv) lv.hidden = !inPara;
        const pz = _winEl.querySelector('[data-wg-pause]');
        if (pz) pz.hidden = !inPara;
        pill.innerHTML = inPara
            ? '<i class="fa-solid fa-bolt"></i> 視差進行中'
            : '<i class="fa-solid fa-city"></i> 主世界';
    }
    function _body() { return _winEl ? _winEl.querySelector('.wg-body') : null; }
    function _loading(text) {
        const b = _body();
        if (b) b.innerHTML = '<div class="wg-loading">' + ((win.AureliaSeek || window.AureliaSeek) ? (win.AureliaSeek || window.AureliaSeek).html('mid') : '<div class="wg-spinner"></div>') + '<span>' + text + '</span></div>';   // 等待中＝全站共用的準星（core/aurelia_seek.js）
    }

    // ── P1 世界檔案庫 ──
    // 管理模式:一次刪好幾個世界。原本只能一張一張點進詳情頁刪,清舊世界要進出好幾趟。
    let _health = null;               // 最近一次體檢結果 { fixed, link:{ours,inParallax,missing} }
    function _warnHtml() {
        const L = _health && _health.link;
        if (!L) return '';                                   // 問不到就不提示
        // 網頁版：沒有書可掛，只看現在打開的是不是藏書「奧瑞亞」那本（世界門只開在那本）
        if (L.pwa) {
            // 不是壞掉，是還沒開那本書：用一般提示的顏色、給一顆直接去藏書（小斐 11-17 新玩家檢查第 5 條：一進來就紅色警告，像沒做完）
            return L.ours ? '' : '<div class="wg-warn info"><i class="fa-solid fa-book-open"></i>' +
                '<span>世界門要先進入「奧瑞亞」的故事，才能走進去。你可以先在這裡挑好要去的世界，再回到藏書打開奧瑞亞、踏進故事。</span>' +
                '<button class="wg-mgr-btn" data-act="shelf">去藏書</button></div>';
        }
        if (L.missing && L.missing.length) {
            return '<div class="wg-warn"><i class="fa-solid fa-triangle-exclamation"></i>' +
                '<span>還缺這幾本世界書：' + _esc(L.missing.join('、')) +
                '。先去酒館的世界書把它們匯入，不然進不了世界。</span></div>';
        }
        if (!L.ours) {
            return '<div class="wg-warn"><i class="fa-solid fa-triangle-exclamation"></i>' +
                '<span>這張角色卡沒有掛奧瑞亞的世界書。你可以照常挑世界，但進去之後主持故事的 AI 讀不到世界設定。</span>' +
                '<button class="wg-mgr-btn" data-act="link">掛上去</button></div>';
        }
        return '';
    }
    let _mgr = false;                 // 檔案庫是否在管理(勾選)模式
    let _bulkArm = 0;                 // 批次刪除的兩段式確認(同詳情頁那顆的做法)
    const _selIds = new Set();        // 已勾選的世界 id
    function _mgrOff() { _mgr = false; _bulkArm = 0; _selIds.clear(); }
    let _curWorldIdCache = '';
    // 🚨這幾個是難得動一次的維護動作,只在管理模式露出:詳情頁是出發用的,
    //   把它們放在那裡等於每次出發都要看一次自己用不到的東西。
    // 兩個東西各有兩個動作,平鋪成四顆就得靠加長文案去區分 → 一樣一行、左邊寫是什麼、右邊放短鈕。
    //   w＝檔案庫那筆（書還沒打開過就沒有，給 null）；who＝認是哪個世界的屬性（世界 data-id、書 data-uid）；cov＝有官方封面的書不給換封面
    function _opsHtml(w, who, cov) {
        const r = w || {};
        if (r.id && _dressing.has(r.id)) return '<div class="wg-card-ops"><div class="wg-ops-row"><span class="wg-ops-k">設計中</span><i class="fa-solid fa-spinner fa-spin"></i></div></div>';
        const row = (k, op, has, t1, t2) => '<div class="wg-ops-row"><span class="wg-ops-k">' + k + '</span>' +
            '<button class="wg-mgr-btn" data-op="' + op + '" ' + who + '>' + (has ? t2 : t1) + '</button>' +
            (has ? '<button class="wg-mgr-btn" data-op="' + op + '-x" ' + who + '>移除</button>' : '') + '</div>';
        return '<div class="wg-card-ops">' +
            (cov ? '' : row('封面圖', 'cover', !!r.art && !r.artFb, '畫一張', '換一張')) +
            row('結束畫面＋主題', 'panel', !!(r.panel || r.vnTheme), '做一個', '換一個') +
            row('成就', 'achv', !!r.achv, '設計', '重擬') +
            row('啟航群像', 'launch', !!(r.launchArt && r.launchArt.url), '拍一張', '換一張') + '</div>';
    }
    async function _renderList() {
        const b = _body(); if (!b) return;
        _winEl?.classList.remove('wgcine', 'wgc-in', 'wgc-gather'); _winEl?.querySelector('.wg-body')?.classList.remove('wgc-fullmap');   // 片頭樣式只給世界的三步
        _curDetailId = null;
        const worlds = (await _get(K_WORLDS, [])).filter(w => w && !w.book);   // 📚 書另外排在上面那一排
        const books = await _bookEntries();
        const bookRecs = (await _get(K_WORLDS, [])).filter(w => w && w.book && !w.night);
        const planN = (await _get(K_PLANS, [])).length;
        if (!worlds.length && !books.length) _mgrOff();   // 空檔案庫沒東西可管
        const _bid = e => 'book:' + e.uid;   // 書勾選時記的 id（跟世界 id 放同一組）
        _selIds.forEach(id => { if (!worlds.some(w => w.id === id) && !books.some(e => _bid(e) === id)) _selIds.delete(id); });   // 別留已被刪掉的殘影
        const inPara = !!_gate()?.isInParallax?.();
        try { _curWorldIdCache = await _getCurrentId(); } catch (e) { _curWorldIdCache = ''; }
        const _pz = await _pausedTrip(null);   // 這段故事暫離中的那個世界（卡片上寫「暫離中」）
        if (_curDetailId || _body() !== b) return;   // 讀資料這段已經點進某個世界（或窗換了）：別把那頁蓋回檔案庫
        const allOn = worlds.length > 0 && worlds.every(w => _selIds.has(w.id));
        // 📐 檔案庫頁=大張航行圖紙;詳情/種子頁=同一疊抽出的窄單頁(wgbp-sub),整組不換皮(換皮會割裂)
        _winEl?.classList.add('wgbp');
        _winEl?.classList.remove('wgbp-sub');
        b.innerHTML =
            // 📚 書＝整本世界（世界書裡寫好的那份），點進去照原本的三步出發；管理模式多列維護那幾顆；愛麗絲和白板寫的書可以勾選刪除
            (books.length
                ? '<div class="wg-section-head"><span class="wg-section-title"><i class="fa-solid fa-book"></i> 書</span>' +
                    '<span class="wg-head-acts"><span class="wg-section-note">' + books.length + ' 本</span>' +
                    (_mgr && _selIds.size ? '<button class="wg-mgr-btn wg-mgr-del" data-act="bulk-del"><i class="fa-solid fa-trash-can"></i> ' + (_bulkArm ? '再按一次確認' : '刪除 ' + _selIds.size) + '</button>' : '') +
                    '<button class="wg-mgr-btn" data-act="' + (_mgr ? 'mgr-done' : 'mgr') + '">' + (_mgr ? '<i class="fa-solid fa-check"></i> 完成' : '<i class="fa-solid fa-list-check"></i> 管理') + '</button></span></div>' +
                  '<div class="wgbp-books">' + books.map(e => {
                    const rec = bookRecs.find(x => x.bookUid === e.uid || x.book === e.comment);
                    const cov = _bookCover(e.name);
                    const pic = (cov && cov.cover) || (rec && rec.art) || '';
                    const on = _mgr && _selIds.has(_bid(e));
                    return '<div class="wgbp-blk wgbp-book' + (_mgr ? ' pick' + (on ? ' sel' : '') : ' click') + '" data-book="' + _esc(String(e.uid)) + '">' +
                        '<span class="wgbp-no">書</span><span class="wgbp-pin"></span>' +
                        '<div class="wgbp-art">' + (pic ? '<img src="' + _esc(pic) + '" loading="lazy" alt="" onerror="this.remove()">' : '') + '</div>' +
                        '<span class="wgbp-visits">入場 ×' + ((rec && rec.visits) || 0) + '</span>' +
                        '<div class="wgbp-body2">' +
                          '<div class="wgbp-nm"><i class="' + (_mgr && e.sn ? (on ? 'fa-solid fa-square-check' : 'fa-regular fa-square') : 'fa-solid fa-book') + '"></i>' + _esc(e.name) + '</div>' +
                          '<div class="wgbp-cc">' + _esc((String(e.text).match(/^一句話\s*[:：]\s*(.+)$/m) || [])[1] || (cov && cov.desc) || '') + '</div>' +
                          '<div class="wgbp-tags"><span class="wgbp-tag">' + _fogLine(rec) + '</span>' +
                            (rec && _pz && _pz.id === rec.id ? '<span class="wgbp-tag warn">暫離・' + _esc(_pz.paused.place || '') + '</span>' : '') +
                            (rec && rec.at && rec.id === _curWorldIdCache ? '<span class="wgbp-tag">現在在 ' + _esc(rec.at) + '</span>' : '') + '</div>' +
                        '</div>' + (_mgr ? _opsHtml(rec, 'data-uid="' + _esc(String(e.uid)) + '"', !!(cov && cov.cover)) : '') + '</div>';
                  }).join('') + '</div>'
                : '') +
            '<div class="wg-section-head"><span class="wg-section-title"><i class="fa-solid fa-book-atlas"></i> 世界檔案庫</span>' +
              '<span class="wg-head-acts">' +
                (_mgr
                    ? '<span class="wg-section-note">已選 ' + _selIds.size + ' 個</span>' +
                      '<button class="wg-mgr-btn" data-act="mgr-all">' + (allOn ? '取消全選' : '全選') + '</button>'
                    : '<span class="wg-section-note">' + worlds.length + ' 個世界</span>' +
                      (worlds.length ? '<button class="wg-mgr-btn" data-act="mgr"><i class="fa-solid fa-list-check"></i> 管理</button>' : '')) +
              '</span></div>' +
            // 🩺 只在真的有問題時才提示。兩種情況，處理方式完全不同：
            //   ①書沒匯入齊 → 切書會被擋下來，這要使用者自己去匯入世界書檔，程式補不了。
            //   ②不是奧瑞亞卡 → 不自動掛（大廳在別人的卡裡也開得起來，自動掛等於塞進別人的角色卡），
            //     給一顆讓使用者自己決定要不要掛。掛的是主世界那組，視差書由切書機制在 DIVE 時才上。
            //   🚨「視差書在不在」不能當判準：主世界模式下它本來就被收起來，拿它判會永遠誤報。
            _warnHtml() +
            // 📐 世界=圖紙上的測繪圖塊:No.編號籤+金圖釘+概念圖帶+入場圖章;危險標籤=紅色審查印章。
            //   概念圖:世界自己的 w.art 優先,沒有走題材退路圖(_fbUrl,靜態 CDN 不燒 API)。
            '<div class="wgbp-grid">' +
            worlds.map((w, idx) =>
                '<div class="wgbp-blk click' + (_mgr ? ' pick' + (_selIds.has(w.id) ? ' sel' : '') : '') + '" data-id="' + w.id + '">' +
                  '<span class="wgbp-no">No.' + String(idx + 1).padStart(2, '0') + '</span><span class="wgbp-pin"></span>' +
                  '<div class="wgbp-art"><img src="' + _esc(w.art || _fbUrl(w, 'concept')) + '" loading="lazy" alt="" ' +
                    'onerror="this.remove()"></div>' +
                  '<span class="wgbp-visits">入場 ×' + (w.visits || 0) + '</span>' +
                  '<div class="wgbp-body2">' +
                    '<div class="wgbp-nm"><i class="' +
                      (_mgr ? (_selIds.has(w.id) ? 'fa-solid fa-square-check' : 'fa-regular fa-square') : 'fa-solid fa-location-crosshairs') + '"></i>' + _esc(w.name) + '</div>' +
                    '<div class="wgbp-cc">' + _esc(w.concept) + '</div>' +
                    '<div class="wgbp-tags">' + (_pz && _pz.id === w.id ? '<span class="wgbp-tag warn">暫離中</span>' : '') + '<span class="wgbp-tag">' + _esc(w.style) + '</span>' +
                      '<span class="wgbp-tag">' + _esc(w.lure) + '</span>' +
                      '<span class="wgbp-tag warn">' + _esc(w.danger) + '</span></div>' +
                  '</div>' +
                    (_mgr ? _opsHtml(w, 'data-id="' + w.id + '"') : '') +
                '</div>').join('') +
            // 調出新世界=圖紙上還沒測繪的虛線空格(管理模式收起,別跟批次刪除擠在一起)
            (_mgr ? '' :
                '<div class="wgbp-blk empty click" data-act="draw">' +
                  '<i class="fa-solid fa-compass-drafting big"></i>' +
                  '<div class="wgbp-empty-nm">請愛麗絲調出新世界</div>' +
                  (planN ? '<div class="wgbp-empty-cc"><i class="fa-solid fa-chalkboard"></i> 白板送來 ' + planN + ' 份企劃,點進去看</div>' : '') +
                  '<div class="wgbp-empty-cc">' + (worlds.length ? '這一格還沒測繪。' : '檔案庫還是空的。') +
                    '請愛麗絲調出新世界：先抽種子，挑一顆寫成一本書放到上面的「書」，再召集旅人，封面、結束畫面、對話框也照那個世界設計；之後再進入已經有的世界，就不會再花額度。</div>' +
                '</div>') +
            '</div>' +
            (_mgr
                ? '<div class="wg-btn-row">' +
                    '<button class="wg-btn ghost" data-act="mgr-done">完成</button>' +
                    '<button class="wg-btn danger" data-act="bulk-del"' + (_selIds.size ? '' : ' disabled') + '>' +
                      '<i class="fa-solid fa-trash-can"></i> ' +
                      (_bulkArm ? '再按一次確認刪除' : '刪除選取的 ' + _selIds.size + ' 個') + '</button>' +
                  '</div>'
                : '');   // 撤離視差 11-25 搬到右上角（openGate 的標題列）
        // 卡片上的維護鈕:要擋掉冒泡,不然按下去會變成勾選那張卡
        _cardsIn(b);
        b.querySelectorAll('[data-op]').forEach(el => el.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            let id = el.dataset.id;
            if (!id) {   // 書：打開過才有檔案庫那一筆，這裡先建好再做
                const e = books.find(x => String(x.uid) === el.dataset.uid);
                const w = e ? await _openBook(e) : null;
                if (!w) return;
                id = w.id;
            }
            _worldOp(id, el.dataset.op);
        }));
        b.querySelectorAll('.wgbp-blk.click[data-id]').forEach(el => el.addEventListener('click', async () => {
            if (_mgr) {   // 管理模式下點卡片=勾選,不進詳情
                const id = el.dataset.id;
                if (_selIds.has(id)) _selIds.delete(id); else _selIds.add(id);
                _bulkArm = 0;   // 勾選有變動→確認要重按,免得改完選擇按下去刪到不是想刪的那批
                _renderList();
                return;
            }
            const worlds2 = await _get(K_WORLDS, []);
            const w = worlds2.find(x => x.id === el.dataset.id);
            if (w) _renderDetail(w);
        }));
        b.querySelectorAll('.wgbp-book.pick[data-book]').forEach(el => el.addEventListener('click', () => {
            const e = books.find(x => String(x.uid) === el.dataset.book);
            if (!e) return;
            if (!e.sn) { _toast(e.builtin ? '內建的書不能刪' : '這本寫在世界書裡,要到世界書刪'); return; }
            const id = _bid(e);
            if (_selIds.has(id)) _selIds.delete(id); else _selIds.add(id);
            _bulkArm = 0;
            _renderList();
        }));
        b.querySelectorAll('.wgbp-book.click[data-book]').forEach(el => el.addEventListener('click', async () => {
            const e = books.find(x => String(x.uid) === el.dataset.book);
            if (!e) return;
            const w = await _openBook(e);
            if (w) _renderDetail(w);
        }));
        b.querySelectorAll('[data-act="mgr"]').forEach(x => x.addEventListener('click', () => { _mgr = true; _bulkArm = 0; _selIds.clear(); _renderList(); }));
        b.querySelectorAll('[data-act="mgr-done"]').forEach(x => x.addEventListener('click', () => { _mgrOff(); _renderList(); }));
        b.querySelector('[data-act="mgr-all"]')?.addEventListener('click', () => {
            _bulkArm = 0;
            worlds.forEach(w => { if (allOn) _selIds.delete(w.id); else _selIds.add(w.id); });
            _renderList();
        });
        b.querySelectorAll('[data-act="bulk-del"]').forEach(x => x.addEventListener('click', async () => {
            if (!_selIds.size) return;
            if (_bulkArm === 0) { _bulkArm = 1; _renderList(); return; }
            const hit = worlds.filter(w => _selIds.has(w.id)), bk = books.filter(e => e.sn && _selIds.has(_bid(e)));
            _loading('正在刪除…');
            await _deleteBooks(bk);
            await _deleteWorlds(hit);
            _toast('已刪除' + [bk.length ? ' ' + bk.length + ' 本書' : '', hit.length ? ' ' + hit.length + ' 個世界' : ''].filter(Boolean).join('、'));
            _mgrOff();
            _renderList();
        }));
        // 去藏書：入口分開，關掉世界門、改開只有藏書那格的窗
        b.querySelector('[data-act="shelf"]')?.addEventListener('click', () => { closeGate(); openGate({ tab: 'shelf' }); });
        b.querySelector('[data-act="link"]')?.addEventListener('click', async (ev) => {
            ev.currentTarget.disabled = true;
            // 掛的是主世界那組(主書＋人物核心)。視差書刻意不掛:那本由切書機制在 DIVE 時才上,
            // 手動掛會變成兩個世界的設定同時在場,而且下一次校正就會把它收走。
            const r = (await _gate()?.bindMain?.()) || { ok: false, msg: '切書模組不可用' };
            _toast(r.msg);
            if (r.ok) { _health = await _healthCheck(); await _syncWorldLamps(await _getCurrentId(), '掛書'); }
            _renderList();
        });
        b.querySelector('[data-act="draw"]')?.addEventListener('click', _renderSeedPage);
    }
    // 撤離視差（世界門面板那顆、結局卡「撤離回奧瑞亞」章末那一下共用）
    async function _leaveWorld() {
        _leaveAfter = false;
        // 撤離完「現在在哪個世界」就清空了，回程章要用的那個世界先在這裡拿
        let from = null;
        try { const id = await _getCurrentId(); from = id ? await _worldById(id) : null; } catch (e) {}
        // 🧳 回程行李（10-30 定的）：真的撤之前先問這趟要帶什麼回去、跟哪幾位旅人留聯絡；
        //   按「再待一下」＝這次不撤，什麼都沒動。頁面不叫模型，東西從這趟的劇本裡撈（[Item|…]）
        const P = win.OS_WG_PACK || window.OS_WG_PACK;
        let pack = null;
        if (from && P && P.open) {
            let items = [];
            try { const done = await _stalled(); items = (await _tripItems(from)).filter(it => done.indexOf(it.name) < 0); } catch (e) {}   // 在白兔攤子交掉的不再列
            pack = await P.open({ world: from.name, items, travelers: (from.travelers || []).filter(t => t && t.recruited && !t.gone && !t.home), pending: await _tripPending(from) });
            if (!pack) return { ok: false, stay: true, msg: '先不撤離，想走再按一次撤離' };
        }
        const r = await _gate()?.exitParallax?.();
        // 書沒切成就什麼都不動：還在原本的世界、原本的旅程和條目，再按一次撤離就能重試
        //   （11-22 阿洛健檢：以前先清掉「現在在哪個世界」、關掉世界條目才看結果，切書失敗就卡在兩邊都不是）
        if (!r || (!r.ok && !r.notOurs)) return { ok: false, msg: ((r && r.msg) ? r.msg + '。' : '') + '這次沒撤離成，還在原本的世界，可以再按一次撤離。' };
        await _syncFreeMode();     // 立繪模式疊回使用者在藏書選的那個（大廳的固定角色有圖庫）
        await _setCurrentId('');   // 回主世界＝不再屬於任何異世界，模組條目跟著切回大廳那組
        await _syncWorldLamps('', '撤離');   // 世界條目全部關掉，免得回到主世界還在吃異世界設定
        try { window.WORLD_RULES && window.WORLD_RULES.sync('撤離'); } catch (e) {}
        if (!from || !r.ok) return r;   // 不是奧瑞亞卡（notOurs）：清掉世界就好，不收行李、不送回程章（同以前）
        let tripAt = 0;   // 這一趟幾點進門：回程章、行李單只算這一趟走到的結局（K_TRIP 下面就清掉了，先拿）
        try { const t = await _get(K_TRIP, null, _cid()); tripAt = (t && t.id === from.id && t.at) || 0; } catch (e) {}
        // 行李撤離成功了才收：紀念品、交給白兔的、通訊錄（撤不成就什麼都沒寫）
        if (pack) { try { pack.done = await P.settle(from.name, pack, _tripEnd(from, tripAt)); } catch (e) { console.warn('[Worldgate③] 回程行李沒收好', e); } }
        // 📅 那個世界裡約好、還沒赴的：先列進回程指令讓主角在走之前交代，再標成取消（不然回奧瑞亞還掛在「近期約定」）
        let left = [];
        try { left = await _tripPlans(from); } catch (e) {}
        if (left.length) { try { await (win.OS_MC_STATUS || window.OS_MC_STATUS).endEvents(left.map(x => x.id), 'cancel'); } catch (e) { console.warn('[Worldgate③] 那個世界的約定沒收掉', e); } }
        // ⏳ 時鐘撥回奧瑞亞：進門那刻的時間＋世界裡過的時間×流速（回程章送出前撥好，劇情讀到的「現在」就是奧瑞亞的）
        let back = null;
        try {
            back = await _homeClockBack(await _get(K_TRIP, null, _cid()));
            if (back) await (win.OS_MC_STATUS || window.OS_MC_STATUS).setClock(back.clock);
        } catch (e) { console.warn('[Worldgate③] 時鐘沒撥回奧瑞亞', e); back = null; }
        try { await _set(K_TRIP, null, _cid()); } catch (e) {}
        // 🧳 回程章：書和燈都切回主世界了才送（同 DIVE 點燈要在送出之前那條）
        const sent = await _toChat(_returnPrompt(from, pack, left, back, tripAt));
        if (sent === 'sent') return { ok: true, back: sent, msg: '已返回主世界，回程這一章開始寫了' };
        if (sent === 'stuck') return { ok: true, back: sent, msg: '已返回主世界，但回程指令送不出去（還沒設定 AI？）。內容留在輸入框，設定好再按送出就接得上。' };
        const why = { noapi: '還沒設定 AI', busy: '劇情那邊正在寫上一段', nofield: _pwa() ? '劇情畫面打不開' : '找不到酒館輸入框' };
        return { ok: true, back: sent, msg: '已返回主世界，回程這一章沒送出去（' + (why[sent] || why.nofield) + '），下一章照常玩就好' };
    }
    // ── ⏸ 暫離（12-01）：在世界裡約好的時間到了、要回奧瑞亞一下，又不想結束這一趟 ──
    //   跟撤離差在：不跳回程行李頁（東西留在身上、白兔攤子交過的照記）、不取消在世界裡的約定、不回大廳結算、旅人留在原地；
    //   這一趟（K_TRIP）留著，記 paused＝{ at, place, wclock }；時鐘照撤離那套撥回奧瑞亞，世界的時間先存起來，回去時撥回世界那個時間。
    //   回去（_resume）：從離開的地方接著，不重新抵達、不再寫身體改造；暫離那段時間記進 gaps，那幾段記的約定算奧瑞亞的。
    //   🚨 兩則指令都不准有「進入視差世界「名」」這幾個字：_planRawChapters 靠最後一次出現的那裡認這一趟從哪開始，寫了會把前半趟撿的東西丟掉
    async function _pausedTrip(w) {
        try { const t = await _get(K_TRIP, null, _cid()); return (t && t.paused && (!w || t.id === w.id)) ? t : null; } catch (e) { return null; }
    }
    async function _pauseWorld() {
        let from = null;
        try { const id = await _getCurrentId(); from = id ? await _worldById(id) : null; } catch (e) {}
        if (!from) return { ok: false, msg: '現在不在世界裡' };
        const S = win.OS_MC_STATUS || window.OS_MC_STATUS;
        const cid = _cid();
        const trip = (await _get(K_TRIP, null, cid)) || { id: from.id, at: Date.now() };
        let wclock = null;
        try { wclock = (S && S.clockNow) ? await S.clockNow() : null; } catch (e) {}
        const r = await _gate()?.exitParallax?.();
        if (!r || (!r.ok && !r.notOurs)) return { ok: false, msg: ((r && r.msg) ? r.msg + '。' : '') + '這次沒下線成，還在原本的世界，可以再按一次暫離。' };
        await _syncFreeMode();
        await _setCurrentId('');
        await _syncWorldLamps('', '暫離');
        try { window.WORLD_RULES && window.WORLD_RULES.sync('暫離'); } catch (e) {}
        if (!r.ok) return r;
        let back = null;
        try {
            back = await _homeClockBack(trip);
            if (back) await S.setClock(back.clock);
        } catch (e) { console.warn('[Worldgate③] 暫離：時鐘沒撥回奧瑞亞', e); back = null; }
        trip.paused = { at: Date.now(), place: String(from.at || from.spawn || ''), wclock: (wclock && wclock.date) ? wclock : null };
        try { await _set(K_TRIP, trip, cid); } catch (e) {}
        const sent = await _toChat(_pausePrompt(from, back));
        const tail = sent === 'sent' ? '，下線這一章開始寫了' : sent === 'stuck' ? '，但指令送不出去（還沒設定 AI？），內容留在輸入框' : '';
        return { ok: true, back: sent, msg: '暫時離開「' + from.name + '」' + tail + '。之後到世界門那個世界按「回到」就接得上' };
    }
    async function _resume(w) {
        const trip = await _pausedTrip(w);
        if (!trip) return _dive(w);
        const gate = _gate();
        if (!gate) return { ok: false, msg: '切書模組不可用' };
        await _freshen(w);
        const r = await gate.enterParallax();
        if (!r.ok) return r;
        await _syncFreeMode();
        if (w.book && trip.paused.place) w.at = trip.paused.place;
        if (w.entryText) { try { await _writeEntry(w, w.entryText); } catch (e) { console.warn('[Worldgate] 回去前更新世界條目失敗', e); } }
        await _setCurrentId(w.id);
        await _syncWorldLamps(w.id, 'DIVE');
        try { window.WORLD_RULES && window.WORLD_RULES.sync('DIVE'); } catch (e) {}
        // 這一趟接著：奧瑞亞這頭記成現在、世界的時鐘撥回離開那時候；暫離那段記進 gaps
        const S = win.OS_MC_STATUS || window.OS_MC_STATUS;
        const cid = _cid();
        try {
            const home = (S && S.clockNow) ? await S.clockNow() : null;
            const p = trip.paused;
            trip.gaps = (trip.gaps || []).concat([[p.at, Date.now()]]);
            if (home && home.date) trip.home = home;
            if (p.wclock) { trip.wstart = p.wclock; try { await S.setClock(p.wclock); } catch (e) {} }
            else delete trip.wstart;
            delete trip.paused;
            await _set(K_TRIP, trip, cid);
        } catch (e) {}
        const sent = await _toChat(_resumePrompt(w, trip), { vn: true });
        if (sent === 'nofield' || (_pwa() && sent !== 'sent')) {
            // 送不出去：退回暫離的樣子（跟 DIVE 進不去同一招）
            await gate.exitParallax(); await _syncFreeMode();
            await _setCurrentId(''); await _syncWorldLamps('', '撤離');
            try { const t = (await _get(K_TRIP, null, cid)) || trip; t.paused = { at: Date.now(), place: w.at || '', wclock: null }; await _set(K_TRIP, t, cid); } catch (e) {}
            const why = { noapi: '還沒設定 AI（設置 → AI 模型），設定好再按一次', busy: '劇情那邊正在寫上一段，等它寫完再按一次', nofield: _pwa() ? '劇情畫面打不開' : '找不到酒館輸入框' };
            return { ok: false, msg: (why[sent] || why.nofield) + '，先留在奧瑞亞' };
        }
        w.visits = (w.visits || 0) + 1;
        await _saveWorld(w, ['visits', 'at']);
        if (w.book) { try { await _fogAdd(w, { seen: [w.at] }); } catch (e) {} }
        _clearTravelers(); _closeMeet();
        try { (win.LobbyStage || window.LobbyStage)?.endTalk?.(); } catch (e) {}
        return sent === 'stuck'
            ? { ok: true, stuck: true, msg: '回到「' + w.name + '」了，但指令送不出去（還沒設定 AI？）。內容留在輸入框，設定好再按送出就接得上。' }
            : { ok: true, msg: '回到「' + w.name + '」' };
    }
    function _pausePrompt(w, back) {
        const team = (w.travelers || []).filter(t => t && t.recruited && !t.gone).map(t => String(t.name || '')).filter(Boolean);
        const place = String(w.at || w.spawn || '');
        const rules = [
            '這一章從主角還在「' + w.name + '」寫起,照順序寫兩段,每一段都要演出來:(一)在「' + w.name + '」把手上的事告一段落,找個能獨處的地方用視差系統暫時下線;(二)意識離開「' + w.name + '」、回到奧瑞亞城裡自己的身體醒來為止。這一章之後劇情在奧瑞亞接著走,「' + w.name + '」先停在這裡,之後主角會回來接著。',
            '(一)接著上一章正在發生的事寫:主角手上正在做的事,做到一個能停下來的地方再走;不准寫成主角突然有急事被叫走。跟身邊的人照他們聽得懂的說法說一聲會離開一陣子(他們不知道視差系統)。',
            '這是暫時下線,不是撤離:不回純白大廳、不結算、不跟同行旅人道別;在「' + w.name + '」約好的事、拿到的東西、身上的傷和狀態都留在那邊,等主角回去接著。',
        ];
        if (team.length) rules.push('同行旅人' + team.join('、') + '留在「' + w.name + '」等主角回來,不跟著下線。');
        if (back && back.clock && back.clock.date) {
            const S = win.OS_MC_STATUS || window.OS_MC_STATUS;
            const when = ((S && S.fmtDate) ? S.fmtDate(back.clock.date) : '') + (back.clock.time ? ' ' + back.clock.time : '');
            rules.push('時間:主角這次在「' + w.name + '」待了' + _spanText(back.worldMins) + ',奧瑞亞這邊只過了' + _spanText(back.homeMins) +
                ';主角醒來時奧瑞亞是 ' + when + '。這一章結尾的狀態欄時間寫奧瑞亞這個時間,之後接著往下走。');
        }
        rules.push('【輸出格式】用 VN 面板格式輸出,章節開頭給 [Chapter|…],其餘照這張卡既有的 VN 規範走。');
        return '🌌 NEXUS PARALLAX · 暫時下線\n' +
            '━━━━━━━━━━━━━━━━━━━━━\n' +
            '[System:玩家要從視差世界「' + w.name + '」暫時下線,回奧瑞亞處理事情;這不是撤離,之後會回到這裡接著]\n' +
            (place ? '主角現在在:' + place + '\n' : '') + (team.length ? '同行旅人:' + team.join('、') + '\n' : '') + '\n' +
            '【指令】\n' + rules.map((t, i) => (i + 1) + '. ' + t).join('\n') + '\n' +
            '━━━━━━━━━━━━━━━━━━━━━';
    }
    function _resumePrompt(w, trip) {
        const team = (w.travelers || []).filter(t => t && t.recruited && !t.gone).map(t => String(t.name || '')).filter(Boolean);
        const place = String((w.book ? w.at : '') || (trip && trip.paused && trip.paused.place) || '');
        const S = win.OS_MC_STATUS || window.OS_MC_STATUS;
        const wc = trip && trip.wstart;
        const when = (wc && wc.date) ? (((S && S.fmtDate) ? S.fmtDate(wc.date) : '') + (wc.time ? ' ' + wc.time : '')) : '';
        const rules = [
            '主角(和同行旅人)上次已經在「' + w.name + '」待過、身體早就是這個世界改造過的樣子;這次不是第一次抵達:不要寫身體改造的那一刻,也不要重新介紹這個世界。',
            '從上線那一刻寫起:意識離開奧瑞亞的身體,回到「' + w.name + '」' + (place ? '的「' + place + '」' : '') + '主角上次下線的地方。這段要演出來但不用長。',
            '接著上次下線前的局面寫:上次正在進行的事、身邊的人、還沒了的約定都還在。主角離開的這段時間,這個世界照自己的規則過了一陣子,可以有小變化,但不要替玩家把事情做完、也不要替玩家做決定。',
        ];
        if (team.length) rules.push('同行旅人' + team.join('、') + '一直在這裡等主角,照他們各自的人設反應。');
        if (when) rules.push('時間:「' + w.name + '」這邊接著主角下線那時候,現在是 ' + when + ' 前後;狀態欄時間照「' + w.name + '」的時間寫,從這裡接著往下走。');
        rules.push('開場結尾給出眼前可見的幾個方向或機會,然後停下等待玩家行動。');
        rules.push('【輸出格式】用 VN 面板格式輸出,章節開頭給 [Chapter|…],角色說話一律走 [Char|…] 那種行,其餘照這張卡既有的 VN 規範走。');
        return '🌌 NEXUS PARALLAX · 回到世界\n' +
            '━━━━━━━━━━━━━━━━━━━━━\n' +
            '[System:玩家在奧瑞亞戴上頸環,回到視差世界「' + w.name + '」;上次在這裡暫時下線,這次從那裡接著]\n' +
            (place ? '回到的地方:' + place + '\n' : '') + (team.length ? '同行旅人:' + team.join('、') + '\n' : '') + '\n' +
            '【指令】\n' + rules.map((t, i) => (i + 1) + '. ' + t).join('\n') + '\n' +
            '━━━━━━━━━━━━━━━━━━━━━';
    }
    // 🧳 走之前要收的事（#297，11-07 定的：看看哪些東西沒收尾，比如線索和日程有沒有遺留）：
    //   這一趟還沒赴的約定＋線索帳裡在這個世界開著的線（記帳時記了在哪個世界；沒記地方的舊線不列，認不出是哪裡的）。
    //   回程行李頁列給玩家勾，勾著的進回程章點名。回 [{ kind:'plan'|'thread', text }]
    async function _tripPending(w) {
        const out = [];
        try { (await _tripPlans(w)).forEach(x => out.push({ kind: 'plan', text: x.text })); } catch (e) {}
        try {
            const T = win.OS_STORY_THREADS || window.OS_STORY_THREADS;
            const s = (T && T.snapshot) ? await T.snapshot() : null;
            const zk = v => { try { const Z = win.OS_ZH || window.OS_ZH; if (Z && Z.key) return Z.key(String(v || '')); } catch (e) {} return String(v || '').replace(/\s/g, ''); };
            const here = zk(w.name);
            ((s && s.open) || []).filter(r => (r.places || []).some(p => zk(p) === here))
                .forEach(r => out.push({ kind: 'thread', text: String(r.label || '') + (r.fact ? '：' + String(r.fact) : '') }));
        } catch (e) {}
        return out.slice(0, 12);
    }
    // 📅 這一趟在那個世界裡約好、還沒赴的約定（劇情寫進日曆的那種；玩家自己記的、聊天 app 說好的、委託卡不算）。
    //   11-06 起收掉：撤離後那個世界的約定還掛在主角狀態「近期約定」，回奧瑞亞每輪都送給模型。
    //   認法：DIVE 那刻記了時間（K_TRIP）就看約定是不是那之後記的；這版之前就進去的沒記，
    //   酒館看 DIVE 那則是第幾樓（約定記著是哪一樓寫的）、網頁版看進世界那章的時間。回 [{ id, text }]
    async function _tripPlans(w) {
        const S = win.OS_MC_STATUS || window.OS_MC_STATUS;
        if (!w || !S || !S.load) return [];
        const { since, fromMsg, gaps } = await _tripMark(w);
        if (!since && fromMsg < 0) return [];
        const st = await S.load();
        return (st.events || [])
            .filter(e => e && !e.done && e.src === 'ai' && _inTrip(e, since, fromMsg, gaps))
            .map(e => ({ id: e.id, text: ((e.date && S.fmtDate) ? S.fmtDate(e.date) + ' ' : '') + (e.time ? e.time + ' ' : '') + String(e.title || '') }));
    }
    // 約定是不是這一趟進門之後記的
    function _inTrip(e, since, fromMsg, gaps) {
        // ⏸ 暫離回奧瑞亞那幾段（K_TRIP.gaps）記的約定是奧瑞亞的，不算這一趟
        if (since && Array.isArray(gaps) && gaps.some(g => g && (e.ts || 0) >= g[0] && (e.ts || 0) < (g[1] || Infinity))) return false;
        return !!((since && (e.ts || 0) >= since) || (fromMsg >= 0 && e.msg != null && Number(e.msg) > fromMsg));
    }
    // 這一趟從哪裡開始：{ since（DIVE 那刻的時間）, fromMsg（酒館 DIVE 那則的樓號，-1＝不知道） }。
    //   K_TRIP 有記就用它；這版之前就進去的沒記，酒館翻整段聊天找 DIVE 那則（記在 _markCache，每輪注入都會問，別每輪翻）
    // ⏳ 世界裡的時間流速（11-28）：世界裡過的時間，回到奧瑞亞算多少。世界有自己的時鐘（劇情照世界寫），
    //   奧瑞亞那邊進門時記下（K_TRIP.home），世界裡第一次寫的時間記成 wstart（noteWorldClock），撤離時 home＋(現在−wstart)×比例。
    //   以前共用一個時鐘：早上進門，世界裡過幾小時，奧瑞亞晚上的約就「到了」
    const TIME_KEY = 'aurelia_wg_time_flow';
    const TIME_FLOW = [
        { id: 'stop', name: '停住', k: 0 },
        { id: 'h1', name: '一天＝一小時', k: 1 / 24 },
        { id: 'h4', name: '一天＝四小時', k: 4 / 24 },
        { id: 'sync', name: '同步', k: 1 },
    ];
    const TIME_DEF = 'h1';
    function timeFlow() {
        let v = ''; try { v = localStorage.getItem(TIME_KEY) || ''; } catch (e) {}
        return TIME_FLOW.find(x => x.id === v) || TIME_FLOW.find(x => x.id === TIME_DEF);
    }
    function setTimeFlow(id) {
        if (!TIME_FLOW.some(x => x.id === id)) return false;
        const A = win.AUI || window.AUI;
        return A && A.lsSet ? A.lsSet(TIME_KEY, id, '世界裡的時間流速') : false;
    }
    // 主角狀態每輪收完狀態欄叫：人在世界裡、這一趟還沒記世界的起點，就把這次的時間記成起點
    async function noteWorldClock(c) {
        try {
            if (!c || !c.date) return;
            const G = win.AURELIA_WORLDGATE || window.AURELIA_WORLDGATE;
            if (!(G && G.isInParallax && G.isInParallax())) return;
            const cid = _cid();
            const rec = cid ? await _get(K_TRIP, null, cid) : null;
            if (!rec || !rec.home || rec.wstart) return;
            rec.wstart = { date: Object.assign({}, c.date), time: c.time || '' };
            await _set(K_TRIP, rec, cid);
        } catch (e) {}
    }
    // 撤離那一下：奧瑞亞現在幾點。回 { clock, worldMins, homeMins } 或 null（這一趟沒記進門時間＝照舊不動時鐘）
    async function _homeClockBack(rec) {
        const S = win.OS_MC_STATUS || window.OS_MC_STATUS;
        if (!rec || !rec.home || !rec.home.date || !S || !S.clockNow || !S.clockAdd) return null;
        const now = await S.clockNow();
        let worldMins = rec.wstart ? S.clockGap(rec.wstart, now) : 0;
        if (worldMins == null || worldMins < 0) worldMins = 0;   // 世界的日曆算不了（不是數字的曆法）或倒退：當作沒過
        const homeMins = Math.round(worldMins * timeFlow().k);
        return { clock: S.clockAdd(rec.home, homeMins), worldMins, homeMins };
    }
    function _spanText(mins) {
        mins = Math.max(0, Math.round(mins || 0));
        const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
        const s = (d ? d + ' 天' : '') + (h ? h + ' 小時' : '') + (!d && m ? m + ' 分鐘' : '');
        return s || '不到一分鐘';
    }

    let _markCache = null;
    async function _tripMark(w) {
        let since = 0, fromMsg = -1, gaps = null;
        const cid = _cid();
        try { const rec = await _get(K_TRIP, null, cid); if (rec && rec.id === w.id && rec.at) { since = rec.at; gaps = rec.gaps || null; } } catch (e) {}
        if (since) return { since, fromMsg, gaps };
        if (!since && _markCache && _markCache.key === cid + '|' + w.id) return _markCache.val;
        if (!since) {
            const marker = '進入視差世界「' + w.name + '」';
            try {
                if (_pwa()) {
                    const db = _db(), sid = _cid();
                    const list = (db && db.getAllVnChapters) ? (await db.getAllVnChapters()).filter(c => c && c.storyId === sid) : [];
                    list.forEach(c => { if (JSON.stringify(c).indexOf(marker) >= 0 && (c.createdAt || 0) > since) since = c.createdAt || 0; });
                } else {
                    const R = win.VN_READER || window.VN_READER;
                    const msgs = (R && R.fetchFullChat) ? await R.fetchFullChat() : null;
                    // 讀檔版第一筆是聊天室的表頭（沒有內文），樓號要扣掉它；有自己的樓號就用樓號
                    const off = (Array.isArray(msgs) && msgs[0] && msgs[0].mes == null && msgs[0].message == null) ? 1 : 0;
                    if (Array.isArray(msgs)) msgs.forEach((m, i) => {
                        if (m && m.is_user && String(m.mes || m.message || '').indexOf(marker) >= 0) fromMsg = (m.message_id != null ? Number(m.message_id) : i - off);
                    });
                }
            } catch (e) {}
            _markCache = { key: cid + '|' + w.id, val: { since, fromMsg } };
        }
        return { since, fromMsg };
    }
    // 📅 主角現在在世界裡（11-28）：進門之前約好的事（奧瑞亞那邊的、聊天 app 說好的、委託卡）他赴不了，
    //   主角狀態不送「近期約定」給劇情 AI——以前照送，劇情就為了奧瑞亞的約叫主角回去。撤離後照常送回去。
    //   回 { world, isHome(約定) }；不在世界裡、或認不出這一趟從哪開始 → null（照舊全送）
    async function awayMark() {
        try {
            const G = win.AURELIA_WORLDGATE || window.AURELIA_WORLDGATE;
            if (!(G && G.isInParallax && G.isInParallax())) return null;
            const w = await getCurrentWorld();
            if (!w) return null;
            const { since, fromMsg, gaps } = await _tripMark(w);
            if (!since && fromMsg < 0) return null;
            return { world: w.name || '', isHome: (e) => !!e && !_inTrip(e, since, fromMsg, gaps) };
        } catch (e) { return null; }
    }
    // 🧳 這個世界自己怎麼離開：世界檔案第十段（「這個世界自己在轉的事」）寫的那句（歸門、渡口、季風、儀式那種）。
    //   撤離時世界條目已經關了，回程章要用就從這裡抄過去；很舊的世界沒有原文、或沒寫到，回 ''
    function _exitWay(w) {
        const t = String((w && w.entryText) || '');
        if (!t) return '';
        // 書沒有編號的十節（標題是「## 地方」「## 世界自己在轉的事」那種）：找不到第十節就整本找，
        //   以前照樣切到第一個「##」為止，只看得到書名和一句話，書的離開方式永遠抄不到
        const k = t.search(/##\s*十[、.]/);
        let sec = k >= 0 ? t.slice(k) : t;
        const nx = k >= 0 ? sec.slice(3).search(/\n##\s/) : -1;
        if (nx >= 0) sec = sec.slice(0, nx + 3);
        const m = sec.match(/[^。\n]*(?:離開|离开)(?:這個世界|这个世界|這裡|这里)[^。\n]*。?/);
        if (!m) return '';
        let s = m[0].replace(/\*\*/g, '').replace(/^[\s\-–—\/0-9.、]+/, '').trim();
        if (s.length > 220) s = s.slice(0, 220) + '…';
        return s;
    }
    // 這一趟走到的結局(走過好幾個的話——從岔路圖重看片尾那種——取最近那個)。沒有回 ''
    //   since＝這一趟 DIVE 的時間（K_TRIP.at）：之前幾趟走到的結局不算這一趟（同一個世界進第二次，回程章不再報上一趟的）；0＝認不出，照舊全算。
    //   書：結局分在各地方的角色卡上，_planTree 只看得到人現在站的那個地方，這裡每張卡都看（撤離時人可能已經走到別的地方）
    function _tripEnd(w, since) {
        const list = (w && w.book)
            ? ((w.cards || []).reduce((a, c) => a.concat((c.endings || []).map((e, i) => ({ code: _cardCode(c, 'E', i), name: String(e.name || '') }))), []))
            : ((_planTree(w) || {}).endings || []);
        const hit = (w && w.planHit) || {};
        let end = null;
        list.forEach(e => { const h = hit[e.code]; if (h && (h.at || 0) >= (since || 0) && (!end || (h.at || 0) > end.at)) end = { name: e.name, at: h.at || 0 }; });
        return end ? end.name : '';
    }
    // 🧳 這一趟拿到的東西:進這個世界以後的劇本裡所有 [Item|名字|說明|外觀],同名的留最後一次寫的
    async function _tripItems(w) {
        const seen = {}, out = [];
        (await _planRawChapters(w.name)).forEach(c => {
            const s = String(c.raw || '').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');
            const re = /\[Item\|([^\]\n]*)\]/g;
            let m;
            while ((m = re.exec(s))) {
                const p = m[1].split('|').map(x => x.trim());
                if (!p[0]) continue;
                const it = { name: p[0], desc: p[1] || '', look: p[2] || '' };
                if (seen[it.name] != null) out[seen[it.name]] = it; else { seen[it.name] = out.length; out.push(it); }
            }
        });
        return out;
    }
    // 🧳 回程章（10-30 起；以前在世界門按撤離就沒有回程章）：撤離跟 DIVE 對稱——
    //   DIVE 送「世界啟動」讓主持AI 寫進去的第一章，撤離送「撤離回程」讓它寫回到奧瑞亞的這一章。
    //   不多叫模型：這一章本來就是玩家的下一章；送進聊天是一則訊息，重新生成照樣帶得到。
    //   送的時候視差那本和世界條目已經收掉了（跑團主持規範讀不到），所以帶不回來的東西、旅人回來是誰，
    //   照規範第 6、8 條在這裡講一次——只講回程用得到的，不複述整份。
    // back：{ clock, worldMins, homeMins }（_homeClockBack）；沒有＝這一趟沒記進門時間，不寫時間那條；since＝這一趟進門時間（_tripEnd）
    function _returnPrompt(w, pack, left, back, since) {
        const endName = _tripEnd(w, since);
        const teamAll = (w.travelers || []).filter(t => t && t.recruited && !t.gone);
        const team = teamAll.map(t => String(t.name || '')).filter(Boolean);
        // 🧳 回程行李頁玩家選的（沒有那頁＝舊的寫法，照這一趟處得怎麼樣自己寫）
        const keep = pack ? (pack.items || []).filter(it => it.mode === 'keep').map(it => it.name) : [];
        const sell = pack ? (pack.items || []).filter(it => it.mode === 'pt').map(it => it.name) : [];
        const call = pack ? (pack.contacts || []).map(t => String(t.name || '')).filter(Boolean) : [];
        const bye = pack ? teamAll.filter(t => !t.home && call.indexOf(String(t.name || '')) < 0).map(t => String(t.name || '')).filter(Boolean) : [];
        // 10-30：回奧瑞亞之前先回視差大廳——規範第 6 條本來就是撤離後回大廳結算，
        //   大廳是中途站，最後才下線回身體（不另做一個「人在大廳」的狀態）
        // 11-06：以前按回家沒有回家的流程，直接送回視差大廳、完全沒有過渡——以前寫「這一章主要寫在大廳」，
        //   而且送的時候世界條目已經關了，主持AI 看不到這個世界自己怎麼離開（世界檔案第十段寫的歸門、渡口那些），
        //   開頭兩句就把人傳送到大廳。現在從世界檔案把那句抄過來，三段都要演：在世界裡交代、照它的方式離開 → 回大廳的過程 → 大廳、下線
        const way = _exitWay(w);
        const plans = (left || []).map(x => String((x && x.text) || '').trim()).filter(Boolean);
        // 玩家在回程行李頁勾著、自己補的「走之前要收的事」（#297：11-07 實測在指令寫「請收尾：…再安心撤離」才演對，這裡照那個做）
        const todo = pack && Array.isArray(pack.todo) ? pack.todo.map(t => String(t || '').trim()).filter(Boolean) : null;
        //   玩家勾了要主角去做的約定，就不再列進「赴不了、跟對方說一聲」那條（同一件兩條指令會打架）
        if (todo && todo.length) for (let i = plans.length - 1; i >= 0; i--) if (todo.indexOf(plans[i]) >= 0) plans.splice(i, 1);
        const rules = [
            '這一章是回程,從主角還在「' + w.name + '」寫起,照順序寫完三段,每一段都要演出來,不要開場就已經人在大廳、也不要一兩句就換場:(一)在「' + w.name + '」把事情交代完、照這個世界的方式離開;(二)離開那一刻到回到純白大廳;(三)在純白大廳結算、跟旅人分開,最後下線,意識回到奧瑞亞城裡自己的身體醒來為止。這一章之後劇情在奧瑞亞接著走,不再接著寫「' + w.name + '」。',
            '(一)接著上一章正在發生的事寫下去:上一章主角手上正在做、還沒做完的事,主角親手做完、親眼看到結果才走。' +
                (todo && todo.length ? '玩家要主角走之前先收完這些:「' + todo.join('」「') + '」;一件一件演出來,做完再離開。' : '') +
                '不准寫成主角突然有急事、臨時被叫走,也不准把事情交給別人處理就先走;要等的就照實寫等的過程。',
            (plans.length
                ? '(一)走之前先把在「' + w.name + '」還沒了的事交代掉。這些約定主角赴不了了,系統已經記成取消:「' + plans.join('」「') + '」;一件一件當面跟對方說一聲、留話或託人轉告,其他答應過的人也一樣。'
                : '(一)走之前先把在「' + w.name + '」還沒了的事交代掉:答應過的人、主角狀態「近期約定」裡還沒赴的約,一件一件當面說一聲、留話或託人轉告。') +
                '跟這裡的人道別,照他們聽得懂的說法講(他們不知道視差系統)。',
            '(一)離開的方式照這個世界自己的' + (way ? ',世界設定是這樣寫的:「' + way + '」這是設定,用你自己的描寫演出來,不要照抄這句。' : ':在這個世界裡找到能離開的地方再走。') +
                '要做的事一步一步演出來,不要直接傳送走' + (team.length ? ';同行旅人跟主角一起走' : '') + '。這一章辦不到的條件(要等某個日子、要付很大的代價),就讓主角找個能獨處的地方用視差系統下線,一樣先把上一條的事做完再走。',
            '(二)離開那一刻:「' + w.name + '」的景物、聲音、身體的感覺怎麼退掉,純白大廳怎麼出現,把這段過程寫出來。',
            '(三)這一趟在純白大廳由導覽員結算,結算的數字不用在正文裡寫出來。',
        ];
        if (team.length) {
            rules.push('同行旅人也是撤離回到大廳的玩家,是戴頸環進去的奧瑞亞人,下線後一樣回到奧瑞亞,回來還是他們自己,性格、關係、說話方式照舊。' +
                (pack ? '' : '在大廳怎麼分開、之後還聯不聯絡,照這一趟跟誰處得怎麼樣。'));
            const back0 = teamAll.filter(t => t.sprite && !t.home).map(t => t.name + ':' + t.sprite);
            rules.push('回到純白大廳那一刻,所有人變回進門前的身體和衣服,在「' + w.name + '」的身體特徵和衣服都不帶回來。' +
                (back0.length ? '旅人的原樣:' + back0.join(' / ') + '。這一章要輸出他們的 [Avatar] 就照原樣寫。' : ''));
            if (call.length) rules.push('玩家在大廳跟' + call.join('、') + '交換了聯絡方式,回奧瑞亞以後還會傳訊息;道別照這一趟彼此處得怎麼樣寫。');
            if (bye.length) rules.push('玩家沒有跟' + bye.join('、') + '留聯絡,在大廳道別就分開了。');
        }
        // 11-06 冷讀：「實物留在世界裡」跟「在大廳交給白兔」連著寫會打架——分清楚：留紀念的不帶出世界、換 PT 的帶到大廳為止
        rules.push('傷勢、Buff、在「' + w.name + '」拿到的物品都屬於視差,不會帶進奧瑞亞。');
        if (back && back.clock && back.clock.date) {
            const S = win.OS_MC_STATUS || window.OS_MC_STATUS;
            const when = ((S && S.fmtDate) ? S.fmtDate(back.clock.date) : '') + (back.clock.time ? ' ' + back.clock.time : '');
            rules.push('時間:主角在「' + w.name + '」待了' + _spanText(back.worldMins) + ',視差裡的時間跟奧瑞亞不一樣,奧瑞亞這邊只過了' + _spanText(back.homeMins) +
                ';主角醒來時奧瑞亞是 ' + when + '。這一章結尾的狀態欄時間寫奧瑞亞這個時間,之後接著往下走。');
        }
        if (keep.length) rules.push('這些東西不帶出「' + w.name + '」,玩家留下照片和紀錄當紀念:' + keep.join('、') + '。');
        if (sell.length) rules.push('這些東西隨玩家帶到大廳,交給交易所的白兔先生估價收購、換成 PT(這一章不寫價錢),不會帶進奧瑞亞:' + sell.join('、') + '。');
        rules.push('「' + w.name + '」的人只活在那個世界,不會跟到大廳和奧瑞亞;奧瑞亞這邊沒去過的人,不知道這一趟發生了什麼,除非有人告訴他們。');
        rules.push('【輸出格式】用 VN 面板格式輸出,章節開頭給 [Chapter|…],其餘照這張卡既有的 VN 規範走。');
        return '🌌 NEXUS PARALLAX · 撤離回程\n' +
            '━━━━━━━━━━━━━━━━━━━━━\n' +
            '[System:玩家決定從視差世界「' + w.name + '」撤離:先在「' + w.name + '」離開,回到純白大廳,再下線回奧瑞亞]\n' +
            (endName ? '這一趟走到的結局:「' + endName + '」\n' : '') +
            (team.length ? '同行旅人:' + team.join('、') + '\n' : '') + '\n' +
            '【指令】\n' +
            rules.map((t, i) => (i + 1) + '. ' + t).join('\n') + '\n' +
            '━━━━━━━━━━━━━━━━━━━━━';
    }

    // ── P2 種子抽選 ──
    let _plans = [];        // 白板送來的企劃(種子頁打開時讀一次;種子卡那頁也排在最上面)
    function _planCardsHtml() {
        if (!_plans.length) return '';
        return '<div class="wg-section-head"><span class="wg-section-title"><i class="fa-solid fa-chalkboard"></i> 白板送來的企劃</span><span class="wg-section-note">' + _plans.length + ' 份</span></div>' +
            _plans.map(p => {
                const s = p.seed || {};
                return '<div class="wg-card click" data-plan="' + _esc(p.id) + '">' +
                    '<div class="wg-card-title"><i class="fa-solid fa-chalkboard"></i> ' + _esc(s.name || p.title) + '</div>' +
                    '<div class="wg-card-sub">' + _esc(p.front || s.concept || '') + '</div>' +
                    (s.twist ? '<div class="wg-card-sub"><i class="fa-solid fa-scale-unbalanced"></i> ' + _esc(s.twist) + '</div>' : '') +
                    '<div class="wg-tags">' + (s.type ? '<span class="wg-tag">' + _esc(s.type) + '</span>' : '') +
                      '<span class="wg-tag">' + (p.nodes || []).length + ' 個岔路</span>' +
                      '<span class="wg-tag">' + (p.endings || []).length + ' 種結局</span>' +
                      (p.built && p.built.world ? '<span class="wg-tag">SN 收尾做好了・直接開門</span>' : '') + '</div>' +
                '</div>';
            }).join('') +
            '<div class="wg-note">點企劃會照它展開成完整世界並存進檔案庫(呼叫 AI)。</div>';
    }
    function _bindPlanCards(b) {
        b.querySelectorAll('[data-plan]').forEach(el => el.addEventListener('click', () => _pickPlan(el.dataset.plan)));
    }
    async function _renderSeedPage() {
        const b = _body(); if (!b) return;
        _winEl?.classList.remove('wgcine', 'wgc-in', 'wgc-gather'); _winEl?.querySelector('.wg-body')?.classList.remove('wgc-fullmap');   // 片頭樣式只給世界的三步
        _plans = await _get(K_PLANS, []);
        _winEl?.classList.add('wgbp', 'wgbp-sub');   // 同一疊圖紙抽出的一頁
        b.classList.add('wgd-narrow');               // 種子頁是單欄表單:限寬置中才不會拉成一條
        b.classList.remove('wgd-st1');
        b.innerHTML = _planCardsHtml() +
            '<div class="wg-section-head"><span class="wg-section-title"><i class="fa-solid fa-dice"></i> 世界種子</span><span class="wg-section-note">此頁功能會呼叫 AI</span></div>' +
            '<div class="wg-empty" data-wg-seedhint><i class="fa-solid fa-wand-magic-sparkles"></i>填了題材,四顆種子都會是那個題材,<br>留空就讓愛麗絲隨手抽一把。</div>' +
            // 30 字連一句完整的題材都寫不完(實測「…挖掘海洋世界的秘」就是在第 30 字被切掉的)
            '<textarea class="wg-input area" data-wg-hint maxlength="300" rows="2" placeholder="想玩的題材/氛圍(可留空)"></textarea>' +
            '<div class="wg-btn-row">' +
              '<button class="wg-btn ghost" data-act="back">返回</button>' +
              '<button class="wg-btn" data-act="roll"><i class="fa-solid fa-dice"></i> 抽世界種子</button>' +
            '</div>';
        b.querySelector('[data-act="back"]').addEventListener('click', _renderList);
        b.querySelector('[data-act="roll"]').addEventListener('click', () => _rollSeeds());
        _bindPlanCards(b);
        if (_seeds.length) _renderSeedCards();   // 上次抽的還在就直接顯示(不重燒)
    }
    async function _rollSeeds() {
        if (_busy) return;
        _busy = true;
        const hint = _body()?.querySelector('[data-wg-hint]')?.value?.trim() || '';
        _loading('愛麗絲正在調閱世界庫…');
        _seeds = await _drawSeeds(hint);
        _busy = false;
        if (!_seeds.length) {
            const b = _body(); if (!b) return;
            _renderSeedPage();
            const hintEl = b.querySelector('[data-wg-seedhint]');
            if (hintEl) hintEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>世界庫沒有回應,請再試一次。';
            return;
        }
        _renderSeedCards();
    }
    function _renderSeedCards() {
        const b = _body(); if (!b) return;
        b.innerHTML = _planCardsHtml() +
            '<div class="wg-section-head"><span class="wg-section-title"><i class="fa-solid fa-dice"></i> 選一個世界展開</span><span class="wg-section-note">' + _seeds.length + ' 顆種子</span></div>' +
            _seeds.map((s, i) =>
                '<div class="wg-card click" data-i="' + i + '">' +
                  '<div class="wg-card-title"><i class="fa-solid fa-seedling"></i> ' + _esc(s.name) + '</div>' +
                  '<div class="wg-card-sub">' + _esc(s.concept) + '</div>' +
                  (s.twist ? '<div class="wg-card-sub"><i class="fa-solid fa-scale-unbalanced"></i> ' + _esc(s.twist) + '</div>' : '') +
                  // 規則落到日常＝這張卡才像一個「地方」而不是一句謎語
                  (s.daily ? '<div class="wg-card-sub"><i class="fa-solid fa-person-walking"></i> ' + _esc(s.daily) + '</div>' : '') +
                  '<div class="wg-card-sub">' + _esc(s.crisis || '') + '</div>' +
                  '<div class="wg-tags">' + (s.type ? '<span class="wg-tag">' + _esc(s.type) + '</span>' : '') +
                    '<span class="wg-tag">' + _esc(s.style) + '</span>' +
                    '<span class="wg-tag">' + _esc(s.lure) + '</span>' +
                    '<span class="wg-tag warn">' + _esc(s.danger) + '</span></div>' +
                '</div>').join('') +
            // 單行 input 加 120 字上限太緊,一個想法都寫不完;改成可換行、可拉高的多行輸入
            '<textarea class="wg-input area" data-wg-note maxlength="500" rows="3" placeholder="想加進這個世界的東西(可留空)"></textarea>' +
            '<div class="wg-btn-row">' +
              '<button class="wg-btn ghost" data-act="back">返回</button>' +
              '<button class="wg-btn ghost" data-act="reroll"><i class="fa-solid fa-rotate-right"></i> 重抽一把</button>' +
            '</div>' +
            '<div class="wg-note">先填上面那格再點種子,展開時會照著加進去。點選種子後會寫成一本書放上書架,再召集第一批旅人,同時設計這個世界的結束畫面和對話框(呼叫四次 AI),封面圖另外畫一張。</div>';
        b.querySelector('[data-act="back"]').addEventListener('click', _renderSeedPage);
        b.querySelector('[data-act="reroll"]').addEventListener('click', () => { _seeds = []; _renderSeedPage(); });
        _bindPlanCards(b);
        b.querySelectorAll('.wg-card.click').forEach(el => el.addEventListener('click', () => {
            // 備註要在 innerHTML 被 _loading 洗掉之前先讀出來
            _pickSeed(Number(el.dataset.i), b.querySelector('[data-wg-note]')?.value?.trim() || '');
        }));
    }
    function _pickSeed(i, note) {
        const seed = _seeds[i];
        if (!seed) return;
        return _expandFrom(seed, note, null, _renderSeedCards);
    }
    // 🧑‍💼 白板企劃：種子用企劃那份，人物、岔路、結局、祕密一起帶進展開；展開好了才從「白板送來的企劃」拿掉
    async function _pickPlan(id) {
        const p = (await _get(K_PLANS, [])).find(x => x && x.id === id);
        if (!p || !p.seed || !p.seed.name) { _toast('這份企劃不見了'); _renderSeedPage(); return; }
        return _expandFrom(p.seed, '', p, _renderSeedPage);
    }
    async function _expandFrom(seed, note, plan, onFail) {
        if (_busy) return;
        _busy = true;
        note = String(note || '').trim();
        // 🧑‍💼 SN 收尾做完的企劃：世界檔案、旅人、成就、結束畫面、主題都是值班的人一階段一階段做、審過的，
        //   愛麗絲照做好的開門，不再叫模型（只在背景照世界檔案寫好的畫面畫兩張圖）。
        //   10-29 定：世界門＝當下許願當場生、SN＝慢慢做可以審，兩條要各自完整才比得出哪條好，不能做一半丟給世界門生。
        //   收尾前就送來的舊企劃（沒有 built）照舊由愛麗絲展開。
        const B = plan && plan.built;
        // 第一批也照記住的年齡範圍找、找來再擋一次（以前只有「再召集一批」會管年齡）
        const age = await _travAge();
        const keep = _planTravNames(plan);
        if (!plan) return _expandBook(seed, note, age, onFail);   // 📖 愛麗絲抽的種子：寫成一本書（12-12）
        if (B && B.world && B.world.text) {
            // 旅人不在收尾做（10-29：旅人本來就是每次隨機召集的）：開門時照企劃室寫的旅人提示召集第一批——開門唯一叫模型的一通
            _loading('正在召集前往「' + _esc(seed.name) + '」的旅人…');
            const g = _ageGate(await _expandTravelers(seed, B.world.text, '', age, plan, B.travHint || '').catch(e => { console.warn('[Worldgate③] 旅人召集失敗', e); return []; }), age, keep);
            _busy = false;
            if (B.panel && B.art) { try { const S = win.OS_UI_STYLE || window.OS_UI_STYLE; if (S && S.remember) S.remember(B.art.styleId, B.art.layoutId); } catch (e) {} }
            return _saveNewWorld(seed, note, plan, B.world, g.list, { panel: B.panel || null, theme: B.theme || null }, B.achv || null, onFail, g.dropped);
        }
        _loading('正在建構「' + _esc(seed.name) + '」的世界檔案…');
        const r = await _expandWorldText(seed, note, plan);
        if (!r || !r.text) { _busy = false; _toast('世界建構失敗,請重試'); onFail(); return; }
        _loading('正在召集前往「' + _esc(seed.name) + '」的旅人…');
        // 旅人與面板兩支並行:各自只吃世界檔案節錄、彼此不相干,牆鐘時間等於慢的那一支。
        // 連接設定是逐次隨請求帶的(不是切全域),兩支同時在跑不會互相踩。
        // 面板或成就掛了就當這個世界沒有那一項,不能連累旅人與世界存檔。
        const [trav, pt, achv] = await Promise.all([
            _expandTravelers(seed, r.text, note, age, plan),
            _expandPanel(seed, r.text).catch(e => { console.warn('[Worldgate③] 面板生成失敗', e); return { panel: null, theme: null }; }),
            _expandAchv(seed, r.text).catch(e => { console.warn('[Worldgate③] 成就生成失敗', e); return null; }),
        ]);
        _busy = false;
        const g = _ageGate(trav, age, keep);
        return _saveNewWorld(seed, note, plan, r, g.list, pt, achv, onFail, g.dropped);
    }
    // 📖 愛麗絲抽的種子展開成一本書（12-12）：世界＝書（11-18 三層），之後白板的角色卡、新地方才掛得進來。
    //   書的寫法、讀回覆、交出去那份全借白板寫新書那套（OS_SN_BOARD.bookKit），存進書架走 receiveBook，跟白板開的新書同一種；
    //   寫好召集第一批旅人（同「召集旅人」那顆）；封面圖、結束畫面、劇情主題同時在背景做（_dressBook），不擋人進去。
    //   白板開的新書不自動做（那條一班一班來），到檔案庫「管理」按一下才做；成就清單也是在那裡按。
    //   _busy 由 _expandFrom 設好，這裡收
    const _COVER_ASK = '描述這個世界最具代表性的一幅遠景——地貌、建築樣式、天色與氣氛,12~20 個英文詞、逗號分隔,只寫看得見的東西,不要寫人物、招牌文字、畫風或畫質詞。';
    function _coverWords(raw) {
        const m = String(raw || '').match(/<cover>([\s\S]*?)(?:<\/cover>|$)/i);
        const v = m ? m[1].replace(/\s+/g, ' ').trim() : '';
        return _cjkRatio(v) < 0.2 ? v.slice(0, 400) : '';   // 寫成中文的送去生圖沒有用：當沒寫，之後到「管理」畫一張時會再問
    }
    function _bookPrompt(seed, note, used) {
        const K = (win.OS_SN_BOARD || window.OS_SN_BOARD || {}).bookKit;
        const U = '玩家';
        return '你是一位資深的跑團世界觀設計師。' + K.what(U) + '\n' +
            '下面這顆世界種子就是這個點子:照它的題材、基調、核心規矩寫這本書的底;種子裡「正在發生的事」放進「世界自己在轉的事」,不要寫成玩家要辦的事。\n' +
            '【世界種子】' + JSON.stringify(seed) + '\n' +
            _genreLine(seed) + _toneLine(seed) +
            (used.length ? '世界門已經有這些世界和書,名字不要撞:' + used.join('、') + '\n' : '') +
            K.shape + '\n' +
            '・書名照種子的世界名「' + seed.name + '」。\n' +
            K.fmt(U).join('\n') + '\n' +
            '</book> 後面再多寫一行封面圖的關鍵詞,格式:<cover>英文關鍵詞</cover>。' + _COVER_ASK + '\n' +
            _noteLine(note) +
            '語言:繁體中文。';
    }
    async function _expandBook(seed, note, age, onFail) {
        const SN = win.OS_SN_BOARD || window.OS_SN_BOARD;
        const K = SN && SN.bookKit;
        if (!K) { _busy = false; _toast('白板模組還沒載好，等一下再試'); onFail(); return; }
        _loading('正在寫「' + _esc(seed.name) + '」這本書…');
        let used = [];
        try { used = Array.from(new Set(((await _get(K_WORLDS, [])) || []).filter(x => x && !x.night).map(x => x.name).concat((await _bookEntries()).map(e => e.name)).filter(Boolean))); } catch (e) {}
        const raw = await _callAI(_bookPrompt(seed, note, used), '世界門寫新書', 'worldgate_expand', true, true, true);
        const r = raw ? K.read(raw) : null;
        if (!r || !r.ok) { _busy = false; _toast('書沒寫成' + (r && r.why ? '（' + r.why + '）' : '') + '，請重試'); onFail(); return; }
        const id = 'alice_' + _mkId();
        const got = await receiveBook(K.bookOf(r.plan, id, '愛麗絲'));
        const e = got && got.ok ? (await _bookEntries()).find(x => String(x.uid) === 'sn:' + id) : null;
        if (!e) { _busy = false; _toast((got && got.why) || '書沒放上書架，請重試'); onFail(); return; }
        const w = await _openBook(e);
        // 種子的題材、基調、規矩、追加要求留著：之後「召集旅人」照它找人（_openBook 每次開書不會蓋掉這幾格）
        Object.assign(w, { genre: seed.genre || '', type: seed.type || '', twist: seed.twist || '', crisis: seed.crisis || '', note: note || '', artPrompt: _coverWords(raw) });
        await _saveWorld(w, ['genre', 'type', 'twist', 'crisis', 'note', 'artPrompt']);
        _dressBook(w, seed, e.text);   // 🎴 不 await：封面、結束畫面、主題自己在背景做完存回去
        _loading('正在召集前往「' + _esc(w.name) + '」的旅人…');
        const g = _ageGate(await _expandTravelers(seed, e.text, note, age, null).catch(err => { console.warn('[Worldgate③] 旅人召集失敗', err); return []; }), age, []);
        w.travelers = _normTravelers(g.list);
        await _saveWorld(w, ['travelers']);
        _busy = false;
        _seeds = [];
        _toast('「' + w.name + '」放上書架了,封面和結束畫面還在設計' + (w.travelers.length ? '' : '，旅人沒召集到——詳情頁可重新召集') +
            (g.dropped > 0 ? '（' + g.dropped + ' 位旅人年齡不合已略過）' : '') + (g.dropped < 0 ? '（這批旅人年齡都不在範圍內,還是先收下了）' : ''));
        _renderDetail(w);
    }
    // 🎴 一本書自己的封面圖、結束畫面、劇情主題。三樣各自獨立，哪樣沒做出來就留著原本的，不連累別的。
    const _dressing = new Set();   // 正在做的世界 id（重整就沒了；沒做完的到「管理」再按一次）
    async function _dressBook(w, seed, text) {
        if (_dressing.has(w.id)) return;
        _dressing.add(w.id);
        try {
            const cover = w.artPrompt ? _drawCover(w, w.artPrompt).catch(() => false) : false;
            const r = await _expandPanel(seed, text).catch(() => ({ panel: null, theme: null }));
            await _keepPanel(w, r);
            _toast(r.panel ? '「' + w.name + '」的結束畫面設計好了' : '「' + w.name + '」的結束畫面這次沒做出來,到檔案庫按「管理」可以再做');
            await cover;
        } finally { _dressing.delete(w.id); _listRefresh(); }
    }
    async function _keepPanel(w, r) {
        if (r.panel) w.panel = r.panel;
        if (r.theme) w.vnTheme = r.theme;
        if (!r.panel && !r.theme) return;
        await _saveWorld(w, [].concat(r.panel ? ['panel'] : [], r.theme ? ['vnTheme'] : []));
        try { await syncTheme(); } catch (e) {}   // 人正在這個世界裡:劇情介面馬上換
    }
    async function _drawCover(w, words) {
        const art = await _genArt(words, _ART_BASE, _ART_W, _ART_H);
        if (!art) return false;
        Object.assign(w, { art, artOwn: true, artPrompt: words });
        await _saveWorld(w, ['art', 'artOwn', 'artPrompt']);
        // 停在這個世界那幾頁：只換底圖那一張，不整頁重畫（她可能正在打字）
        try { const bg = _curDetailId === w.id && _winEl && _winEl.querySelector('.wgc-bg'); if (bg) { bg.innerHTML = '<img alt="">'; bg.firstChild.src = art; } } catch (e) {}
        _listRefresh();
        return true;
    }
    async function _askCover(w) {
        const r = await _callAI('替下面這個世界寫一張封面圖的關鍵詞。' + _COVER_ASK + '只回傳純 JSON:{"cover":"{英文關鍵詞}"}\n' +
            _worldLines({ name: w.name, concept: w.concept, genre: w.genre, style: w.book ? '' : w.style }, w.entryText || w.concept), '世界門封面圖', 'worldgate_cover', false, false, true);
        return String((r && r.cover) || '').trim().slice(0, 400);
    }
    // 檔案庫開著才重畫；種子頁、詳情頁、等待畫面不動
    function _listRefresh() {
        try { const b = _body(); if (b && !_busy && !_curDetailId && b.querySelector('.wgbp-grid')) _renderList(); } catch (e) {}
    }
    // 世界檔案、旅人、結束畫面＋主題、成就到齊 → 存進檔案庫、寫條目、背景畫圖（愛麗絲當場生的、SN 收尾做好的都走這裡）
    async function _saveNewWorld(seed, note, plan, r, trav, pt, achv, onFail, ageDropped) {
        const w = {
            id: _mkId(), name: seed.name, concept: seed.concept, twist: seed.twist || '', style: seed.style,
            genre: seed.genre || '', type: seed.type || '',   // 基調要留著:重新召集旅人時得跟著帶,不然新旅人會跟世界不同調
            lure: seed.lure, danger: seed.danger, crisis: seed.crisis,
            keys: r.keys.map(String),
            entryText: r.text,      // 世界檔案原文(不含頁首/旅人區塊)——重新召集旅人時要拿它重組條目
            note: note,             // 展開時的追加要求——重新召集旅人時要跟著帶,不然新旅人會不符合當初的設定
            spawns: r.spawns || [], // 可選的降生地(展開時同一次 API 順便帶回來的,不另外呼叫)
            spawn: '',              // 玩家選的那個(空=交給主持AI自己安排,維持舊行為)
            pc: (plan && plan.player) ? String(plan.player).slice(0, 400) : '',   // 🧑‍💼 白板企劃寫的「玩家是誰」先填進玩家指定的身分(詳情頁可以改)
            artPrompt: r.artPrompt || '', mapPrompt: r.mapPrompt || '',   // 兩張圖的關鍵詞,同一次 API 順便帶回來的
            art: '', mapArt: '',    // 圖在世界存好之後才在背景生,不擋畫面
            travelers: _normTravelers(trav),
            panel: pt.panel || null,   // 🎴 VN 劇情末尾那一頁的外觀;null=沒生成到,末尾退回原本那幾顆鍵
            vnTheme: pt.theme || '',   // 🎨 這個世界的劇情主題(對話框那套 CSS),跟結束畫面同時生的(兩通);空=照舊用這本故事的主題
            achv: achv || null,     // 🏅 這個世界的成就清單;解鎖仍走既有的成就標記,這裡只是清單
            pv: (plan && plan.built && plan.built.pv) ? plan.built.pv : null,   // 🎞 SN 收尾寫的宣傳片 { bgm, shots:[{text,img}] }（畫面存在 pvimg:企劃編號）
            visits: 0, ts: Date.now(), planBlockV: PLAN_BLOCK_V,   // 新建的條目本來就是新的岔路標記說明（_upgradePlanBlock 不用再寫一次）
            planBackfill: 'done',   // 新世界從第一章就有標記，沒有舊章節要補亮
            // 🧑‍💼 白板企劃的岔路、結局、祕密：寫進條目最後面（在這個世界裡每一輪都送）。人物已經寫進世界檔案第九節
            //   同行旅人那欄也留著：第一批旅人沒召集到時，詳情頁「召集旅人」還要照它召
            //   vars＝SN 收尾設計的狀態欄（人在這個世界裡掛成一包，見 _syncWorldPacks）
            plan: plan ? { from: plan.id, title: plan.title || '', front: plan.front || '', nodes: plan.nodes || [], endings: plan.endings || [], secret: plan.secret || '', people: plan.people || [], travelers: plan.travelers || [],
                vars: (plan.built && Array.isArray(plan.built.vars)) ? plan.built.vars : [], furnaceStyles: plan.built?.furnaceStyles || [], travHint: (plan.built && plan.built.travHint) || '',
                built: !!(plan.built && plan.built.world) } : null,
        };
        const wrote = await _writeEntry(w, r.text);
        if (!wrote) { _toast('世界條目寫入失敗(確認已匯入' + BOOK_PARA + ')'); onFail(); return; }
        if (!w.travelers.length) _toast('世界已建好,但旅人沒召集到——詳情頁可重新召集');
        const worlds = await _get(K_WORLDS, []);
        worlds.unshift(w);
        await _set(K_WORLDS, worlds);
        if (plan) await _set(K_PLANS, (await _get(K_PLANS, [])).filter(x => x && x.id !== plan.id));
        else _seeds = [];   // 抽的種子用掉了；展開白板企劃的話，上次抽的種子還留著
        _toast('「' + w.name + '」已存入檔案庫' +
            (ageDropped > 0 ? '（' + ageDropped + ' 位旅人年齡不合已略過）' : '') +
            (ageDropped < 0 ? '（這批旅人年齡都不在範圍內,還是先收下了）' : ''));
        _renderDetail(w);
        _fillArt(w);   // 不 await:兩張圖在背景慢慢生,好了會自己寫回檔案庫並重繪
    }

    // ── P4 隊友身分卡(面板內第二層頁) ──
    function _renderProfilePage(w, ti) {
        const b = _body(); if (!b) return;
        _winEl?.classList.remove('wgcine', 'wgc-in', 'wgc-gather'); _winEl?.querySelector('.wg-body')?.classList.remove('wgc-fullmap');   // 片頭樣式只給世界的三步
        const t = w.travelers && w.travelers[ti];
        if (!t) return;
        b.innerHTML =
            '<div class="wg-section-head"><span class="wg-section-title"><i class="fa-solid fa-id-card"></i> ' + _esc(t.name) + '</span>' +
              '<span class="wg-section-note">' + (t.recruited ? '已入隊' : '旅人') +
              (t.home ? '・奧瑞亞' + (t.homeFrom ? '·' + _esc(t.homeFrom) : '') : (t.job ? '・' + _esc(t.job) : '')) + '</span></div>' +
            '<div class="wg-card">' + _profRows(t) + '</div>' +
            // 挑錯條目、想把兩條併成一份、或條目本來就寫得不夠——都在這裡改，不必回去動世界書
            (t.home ? '<button class="wg-btn ghost" data-act="edit-dossier"><i class="fa-solid fa-pen"></i> 改他的檔案</button>' : '') +
            // 退隊＝回到候選池,人還在大廳,聊得順還能再入隊一次(不是把人刪掉)
            (t.recruited ? '<button class="wg-btn danger" data-act="leave"><i class="fa-solid fa-user-minus"></i> 請他離隊</button>' : '') +
            '<button class="wg-btn ghost" data-act="back">返回</button>';
        b.querySelector('[data-act="edit-dossier"]')?.addEventListener('click', () => {
            _openWgModal('改「' + _esc(t.name) + '」的檔案',
                '<input class="wg-input" data-wg-dname maxlength="24" value="' + _esc(t.name) + '" placeholder="名字">' +
                '<textarea class="wg-input area tall" data-wg-ddoc placeholder="他是誰">' + _esc(t.dossier || t.persona || '') + '</textarea>',
                '<i class="fa-solid fa-check"></i> 存起來',
                async (m) => {
                    const nm = (m.querySelector('[data-wg-dname]')?.value || '').trim();
                    const doc = (m.querySelector('[data-wg-ddoc]')?.value || '').trim();
                    if (!nm || !doc) { _toast('名字與檔案都要有'); return false; }
                    t.name = nm.slice(0, 24);
                    t.dossier = doc.slice(0, DOSSIER_MAX);
                    t.persona = _homeBrief(t.dossier);
                    t.look = _homeLook(t.dossier);
                    await _saveWorld(w);
                    // 條目要立刻跟上：主持AI 讀的是條目，不是這張卡
                    if (w.entryText) { try { await _writeEntry(w, w.entryText); } catch (e) {} }
                    _toast('檔案已更新');
                    _renderProfilePage(w, ti);
                }, '[data-wg-ddoc]');
        });
        b.querySelector('[data-act="back"]').addEventListener('click', () => _renderDetail(w, 2));   // 身分卡是從旅人那一步進來的
        // 兩段確認：這顆會改動世界書裡的隊伍名單，不做成一點就走
        let _leaveArm = 0;
        b.querySelector('[data-act="leave"]')?.addEventListener('click', async (ev) => {
            if (_leaveArm === 0) {
                _leaveArm = 1;
                ev.currentTarget.innerHTML = '<i class="fa-solid fa-user-minus"></i> 再按一次確認離隊';
                return;
            }
            t.recruited = false;
            await _saveWorld(w);
            // 條目裡的隊伍區塊跟著更新，不然主持AI 還會照著演一個已經離隊的人
            if (w.entryText) { try { await _writeEntry(w, w.entryText); } catch (e) {} }
            _spawnTravelers(w, true);   // 他回候選了 → 大廳的站位重排(同再召集那條)
            _toast(t.name + ' 離開了隊伍，回大廳等下一趟');
            _renderDetail(w, 2);
        });
    }

    // ── 🏠 從奧瑞亞帶人：熟人名冊 ──
    // 兩個來源都是使用者自己維護的資料，不是內建的名單：
    //   ①【奧瑞亞-人物核心】的人物條目（一人一條，內容就是完整人設）
    //   ② 各張角色卡最新一輪的大總結角色表（書咖顧客名冊那份，同一支 cafeRoster）
    // 資料條目（素材-／手机-／配對／世界狀態）不是人，濾掉。
    const DOSSIER_MAX = 2600;   // 一個人帶進世界條目的檔案上限（實測個人角色卡最長 2048 字）
    const _HOME_SKIP = /素材-|手机-|手機-|配對|配对|世界狀態|世界状态/;
    // 嘉賓-：10-14 特邀嘉賓那本併回人物核心（從別張卡搬進來的人）
    const _HOME_PREFIX = /^(?:角色團隊|SN|放養群|放养群|E區|E区|奧瑞亞|奥瑞亚|嘉賓|嘉宾)[-－]/;
    // 🚨清單上要看到「完整的條目名」，前綴不能剝：同一個人常常有好幾條，
    //   剝掉之後【角色團隊-某某】(其實是他那支團隊的名冊)跟【分類-某某】(本人的角色卡)
    //   會變成兩個長得差不多的名字，選錯了也看不出來（實測選錯過，人設完全不對）。
    function _homeLabel(comment) {
        return String(comment || '').replace(/[【】]/g, '').trim();
    }
    // 帶進世界時用的角色名：這裡才剝前綴（條目名的分類是給使用者認條目的，不是角色的一部分）
    function _homeName(label) {
        return String(label || '').replace(_HOME_PREFIX, '').trim() || String(label || '').trim();
    }
    // 一句話摘要：給名冊列與身分卡的「性格」欄用，不是餵給 AI 的那份
    function _homeBrief(text) {
        const s0 = String(text || '').replace(/\s+/g, ' ').trim();
        const m = s0.match(/[^。；;\n]{6,60}[。；;]/);
        return (m ? m[0] : s0.slice(0, 60)).replace(/[。；;]$/, '');
    }
    // 外貌單獨抽出來：啟航群像那支只吃 sprite/look/job，熟人三個都空的話它會憑空編一張臉
    //   ——熟人長相是定的，編出來的比沒有更糟。人設條目都有「外貌：」這一欄。
    function _homeLook(text) {
        const m = String(text || '').match(/外貌[：:]\s*([^\n]{4,160})/);
        return m ? String(m[1]).split(/[。；;]/)[0].trim() : '';
    }
    let _homeCache = null;
    async function _getFolk() { return (await _get(K_FOLK, [])) || []; }
    async function _addFolk(name, dossier) {
        const list = await _getFolk();
        list.unshift({ id: _mkId(), name: String(name || '').trim().slice(0, 24), dossier: String(dossier || '').trim(), ts: Date.now() });
        await _set(K_FOLK, list);
        _homeCache = null;
        return list;
    }
    async function _delFolk(id) {
        await _set(K_FOLK, (await _getFolk()).filter(x => x && x.id !== id));
        _homeCache = null;
    }
    async function _homefolkList(force) {
        if (_homeCache && !force) return _homeCache;
        const out = [];
        // ⓪ 使用者自己加的（排最前面：臨時想到的人、剛拿到手想試試的人都在這裡）
        try {
            (await _getFolk()).forEach(f => {
                if (!f || !f.name) return;
                out.push({ src: 'folk', fid: f.id, name: f.name, from: '我加的', dossier: f.dossier || '', brief: _homeBrief(f.dossier) });
            });
        } catch (err) { console.warn('[Worldgate] 角色簿讀取失敗', err); }
        // ① 人物核心世界書
        try {
            const entries = (await _lbApi()?.getLorebookEntries?.(BOOK_CORE)) || [];   // 網頁版：匯入過人物核心這本書包才有
            entries.forEach(e => {
                const cm = String((e && e.comment) || '').trim();
                const ct = String((e && e.content) || '').trim();
                if (!cm || !ct || ct.length < 80) return;
                if (_HOME_SKIP.test(cm)) return;
                if ((e.keys || e.key || []).some(k => /仅存放数据|僅存放資料/.test(String(k)))) return;
                const lb = _homeLabel(cm);
                out.push({ src: 'core', label: lb, name: _homeName(lb), from: '人物核心', dossier: ct, brief: _homeBrief(ct) });
            });
        } catch (err) { console.warn('[Worldgate] 讀不到' + BOOK_CORE, err); }
        // ② 酒館裡已經裝著的角色卡：「剛拿到手只是想試試」的那種人本來就在這裡，
        //    不必為了帶他進去先把卡匯成一個故事、更不必替他建條目。
        try {
            const ctx = win.SillyTavern?.getContext?.();
            (ctx && Array.isArray(ctx.characters) ? ctx.characters : []).forEach(c => {
                const nm = String((c && c.name) || '').trim();
                const body = [c && c.description, c && c.personality].map(x => String(x || '').trim()).filter(Boolean).join('\n');
                if (!nm || body.length < 40) return;
                out.push({ src: 'card', name: nm, from: '角色卡', dossier: body, brief: _homeBrief(body) });
            });
        } catch (err) { console.warn('[Worldgate] 讀不到角色卡清單', err); }
        // ③ 故事角色（書咖顧客名冊）：persona 後半是整份大總結，帶進世界條目會爆量，切掉只留角色本體
        try {
            const LN = win.LobbyNpcs || window.LobbyNpcs;
            const roster = LN?.cafeRoster ? await LN.cafeRoster() : [];
            roster.forEach(g => {
                if (!g || String(g.key || '').slice(0, 3) !== 'jr_') return;   // 前面那兩位是 SN 住民，核心書裡已經有
                const body = String(g.persona || '').split('【這一輪的完整大總結')[0].trim();
                if (!body) return;
                const st = body.match(/《([^》]+)》/);
                out.push({ src: 'story', name: String(g.name || '').trim(), from: st ? st[1] : '故事', dossier: body, brief: _homeBrief(body) });
            });
        } catch (err) { console.warn('[Worldgate] 讀不到故事角色名冊', err); }
        _homeCache = out.filter(x => x.name);
        return _homeCache;
    }
    // 熟人 → 旅人物件：同一份 w.travelers，槽位／身分卡／離隊／戰鬥隊友／條目全部照舊接得上。
    //   home=true 是唯一的分水嶺：不考核、直接入隊、不生立姿、條目另開一區。
    function _mkHomefolk(x, bring) {
        return {
            name: x.name, age: 0, job: '',
            persona: x.brief || '', origin: '', skill: '', look: _homeLook(x.dossier), record: '', reason: '',
            fit: '', weakness: '', goal: '', clash: '', breakup: '',
            greet: '', sprite: '', quiz: [], accept: '', refuse: '',
            // 🚨上限不能訂在「一段人設剛好被砍掉一半」的地方：實測個人角色卡最長 2048 字，
            //   舊的 800 只帶得到基本信息與性格開頭，關鍵關係、口癖、禁忌全被丟掉——
            //   那才是「人設完全不對」的另一半。帶進來之後也可以在身分卡直接改。
            home: true, homeFrom: x.from || '', dossier: String(x.dossier || '').slice(0, DOSSIER_MAX),
            bring: String(bring || '').trim().slice(0, 60),
            recruited: true, gone: false,
        };
    }

    // ── 🏠 從奧瑞亞帶人（面板內第二層頁，同身分卡那層）──
    //   一進來清單就是攤開的：這一頁只有「挑誰跟我走」這一件事，沒有需要展開的東西。
    function _homeRows(w, list) {
        if (!list.length) {
            return '<div class="wgt-empty">還沒有人可以帶。<br>用下面那格自己加一個，或把人寫進 ' + _esc(BOOK_CORE) + '。</div>';
        }
        const had = new Set((w.travelers || []).filter(t => t && !t.gone).map(t => String(t.name || '').trim()));
        let grp = '';
        return list.map((x, i) => {
            const head = (x.from !== grp) ? ((grp = x.from), '<div class="wgh-grp">' + _esc(x.from) + '</div>') : '';
            const dup = had.has(x.name);
            const len = (x.dossier || '').length;
            // 滑過去看得到這一條真正的開頭：光看名字分不出「某人的角色卡」跟「某人那支團隊的名冊」
            const tip = len + ' 字\n' + String(x.dossier || '').replace(/\s+/g, ' ').slice(0, 200);
            return head + '<label class="wgh-row' + (dup ? ' dim' : '') + '" title="' + _esc(tip) + '">' +
                '<input type="checkbox" data-wgh="' + i + '"' + (dup ? ' disabled' : '') + '>' +
                '<span class="wgh-nm">' + _esc(x.label || x.name) + '</span>' +
                '<span class="wgh-src">' + (dup ? '已在隊上' : (len > DOSSIER_MAX ? '<i class="fa-solid fa-triangle-exclamation"></i> ' : '') + len + ' 字') + '</span>' +
                (x.fid ? '<b class="wgh-x" data-wgh-del="' + x.fid + '" title="從名冊刪掉他">✕</b>' : '') +
                '</label>';
        }).join('');
    }
    // 🪟 疊在圖紙上的小卡。這具殼給兩個地方用：召集旅人、加一個名冊裡沒有的人。
    //   兩者都是「偶爾按一次、要填幾格」的動作——攤在頁面上就是從清單身上扣高度
    //   （圖紙窗是固定高的），收成摺疊又看不見裡面有什麼（兩種都被否決了）。
    //   onOk 回傳 false＝留著窗（欄位沒填完之類），其餘情況自己關掉。
    function _openWgModal(title, bodyHtml, okLabel, onOk, focusSel) {
        const host = _winEl || document.querySelector('.lobby-left');
        if (!host) return null;
        host.querySelector('.wg-modal')?.remove();
        const m = document.createElement('div');
        m.className = 'wg-modal';
        m.innerHTML =
            '<div class="wg-modal-card">' +
              '<div class="wg-modal-hd">' + title + '</div>' +
              bodyHtml +
              '<div class="wg-modal-row">' +
                '<button class="wg-btn ghost" data-m="x">取消</button>' +
                '<button class="wg-btn" data-m="ok">' + okLabel + '</button>' +
              '</div>' +
            '</div>';
        const close = () => m.remove();
        m.addEventListener('click', async (ev) => {
            if (ev.target === m || ev.target.closest('[data-m="x"]')) { close(); return; }   // 點卡外＝取消
            if (!ev.target.closest('[data-m="ok"]')) return;
            let r;
            try { r = await onOk(m, close); } catch (e) { console.warn('[Worldgate] modal 動作失敗', e); }
            if (r !== false) close();
        });
        host.appendChild(m);
        if (focusSel) m.querySelector(focusSel)?.focus({ preventScroll: true });   // 小卡剛疊上來，別讓 focus 把圖紙窗捲走
        return m;
    }
    function _openFolkModal(onSaved) {
        _openWgModal('這裡沒有的人',
            '<input class="wg-input" data-wg-newname maxlength="24" placeholder="名字">' +
            '<textarea class="wg-input area" data-wg-newdoc rows="5" ' +
              'placeholder="他是誰（貼上就好；想把好幾個人寫成一份也可以）"></textarea>',
            '<i class="fa-solid fa-plus"></i> 加進名冊',
            async (m) => {
                const nm = (m.querySelector('[data-wg-newname]')?.value || '').trim();
                const doc = (m.querySelector('[data-wg-newdoc]')?.value || '').trim();
                if (!nm) { _toast('先給他一個名字'); return false; }
                if (!doc) { _toast('寫一句他是誰,不然主持AI 只拿得到一個名字'); return false; }
                await _addFolk(nm, doc);
                _toast(nm + ' 進名冊了,勾起來就能帶走');
                try { await onSaved?.(); } catch (e) {}
            }, '[data-wg-newname]');
    }
    async function _renderHomePage(w) {
        const b = _body(); if (!b) return;
        _winEl?.classList.remove('wgcine', 'wgc-in', 'wgc-gather'); _winEl?.querySelector('.wg-body')?.classList.remove('wgc-fullmap');   // 片頭樣式只給世界的三步
        const now = (w.travelers || []).filter(t => t && t.recruited && !t.gone).length;
        // 🚨圖紙窗是固定高的（height:min(620px,...)），這一頁能用的高度就那麼多：
        //   清單必須吃掉全部剩餘空間、其餘一律不壓縮，不然 .wg-body 是直向 flex，
        //   清單當 flex item 會被底下每一樣東西擠扁（實機截到只剩一行）。
        //   建新角色那組因此不留在頁面上，改由 modal 承接。
        b.innerHTML =
            '<div class="wgh-page">' +
              '<div class="wg-section-head"><span class="wg-section-title"><i class="fa-solid fa-house-user"></i> 從奧瑞亞帶人</span>' +
                '<span class="wg-section-note">編成 ' + now + ' / ' + MAX_TRAVELER_SPAWN + '・不用考核</span></div>' +
              '<div class="wgh-list" data-wgh-list><div class="wgt-empty">讀取中…</div></div>' +
              '<input class="wg-input" data-wg-bring maxlength="60" placeholder="這趟為什麼跟來（可留空）">' +
              '<button class="wg-btn" data-act="add-home"><i class="fa-solid fa-user-check"></i> 帶他們一起走</button>' +
              '<div class="wgh-foot">' +
                '<button class="wg-btn ghost" data-act="new-folk"><i class="fa-solid fa-plus"></i> 這裡沒有的人</button>' +
                '<button class="wg-btn ghost" data-act="back">返回</button>' +
              '</div>' +
            '</div>';

        const box = b.querySelector('[data-wgh-list]');
        const paint = async () => { if (box) box.innerHTML = _homeRows(w, await _homefolkList()); };

        b.querySelector('[data-act="back"]').addEventListener('click', () => _renderDetail(w, 2));
        b.querySelector('[data-act="new-folk"]').addEventListener('click', () => _openFolkModal(paint));
        // 刪除鍵在 <label> 裡面，不擋掉冒泡會順手把勾選也切掉
        box?.addEventListener('click', async (ev) => {
            const x = ev.target.closest?.('[data-wgh-del]');
            if (!x) return;
            ev.preventDefault(); ev.stopPropagation();
            await _delFolk(x.dataset.wghDel);
            await paint();
        });
        b.querySelector('[data-act="add-home"]').addEventListener('click', async () => {
            if (_busy) return;
            const list = await _homefolkList();
            const picks = [...b.querySelectorAll('[data-wgh]:checked')].map(el => list[Number(el.dataset.wgh)]).filter(Boolean);
            if (!picks.length) { _toast('先勾要帶的人'); return; }
            // 編成只有四格,超收的人在槽位上看不到,寧可先擋下來講清楚
            const cur = (w.travelers || []).filter(t => t && t.recruited && !t.gone).length;
            if (cur + picks.length > MAX_TRAVELER_SPAWN) {
                _toast('編成只有 ' + MAX_TRAVELER_SPAWN + ' 格,現在已經 ' + cur + ' 位,先請人離隊');
                return;
            }
            const bring = (b.querySelector('[data-wg-bring]')?.value || '').trim().slice(0, 60);
            const had = new Set((w.travelers || []).filter(t => t && !t.gone).map(t => String(t.name || '').trim()));
            const add = picks.filter(x => !had.has(x.name)).map(x => _mkHomefolk(x, bring));
            if (!add.length) { _toast('這些人已經在隊上了'); return; }
            w.travelers = (w.travelers || []).concat(add);
            await _saveWorld(w);
            // 隊伍名單即時寫回條目：玩到一半才把人帶進來時，主持AI 讀到的不能還是舊名單
            if (w.entryText) { try { await _writeEntry(w, w.entryText); } catch (e) {} }
            _spawnTravelers(w, true);
            _toast(add.map(t => t.name).join('、') + ' 跟你一起走');
            _renderDetail(w, 2);
        });
        await paint();
    }

    // 🎨 旅人的立姿（組隊海報用）、角色色
    const _WG_ART = 'https://cdn.jsdelivr.net/gh/nancywang3641/aurelia-ui-assets@v1/aseets/worldgate_ui/';
    // 旅人的圖＝大廳小人皮膚(自動補圖存的那張,key=wg_世界_索引)。沒生過就維持剪影。
    //   資料在 localStorage(lobby_stage_skins_v1),不需要人在大廳場景裡也讀得到。
    //   槽位與組隊海報共用這一條,兩邊看到的一定是同一張圖。
    async function _figureOf(worldId, i) {
        const b = _stage();
        if (!b || !b.skins || !b.resolveRef) return null;
        let all = {};
        try { all = b.skins() || {}; } catch (e) { return null; }
        const sk = all['wg_' + worldId + '_' + i];
        if (!sk || !sk.ref) return null;
        try {
            const src = await b.resolveRef(sk.ref);
            return src ? { src: src, sheet: sk.kind === 'sheet' } : null;
        } catch (e) { return null; }
    }
    // 角色色只用在小面積強調(編號/頁籤底線)。固定挑一組跟量子白+墨藍搭得起來的冷色,
    //   不用 hash 直接生 hue——會抽到跟系統色打架的濁黃濁綠。
    const NPC_ACCENTS = ['#35c9e8', '#4f8cf0', '#7a6cf0', '#3fb98f', '#e0894a', '#dd6079'];
    function _accentOf(name) {
        let h = 0;
        const s = String(name || '');
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
        return NPC_ACCENTS[h % NPC_ACCENTS.length];
    }
    // ── P3 世界詳情(隊伍狀態+DIVE) ──
    // 檔案庫管理模式裡那幾顆維護鈕。放在這裡而不是詳情頁:詳情頁是出發用的,
    //   把難得動一次的東西擺在那,等於每次出發都要看一遍自己用不到的按鈕。
    async function _worldOp(id, op) {
        if (_busy) return;
        if (_dressing.has(id)) { _toast('這個世界還在設計,等它做完再換'); return; }
        const worlds = await _get(K_WORLDS, []);
        const w = worlds.find(x => x && x.id === id);
        if (!w) return;
        const src = { name: w.name, genre: w.genre, type: w.type, style: w.book ? '' : w.style, concept: w.concept };   // 書的 style 固定寫「整本書」，不是風格
        const text = w.entryText || w.concept || w.name;
        // 移除是純本地的動作,不燒 API。成就拿掉要順手把條目裡那一段也清掉,
        //   不然主持AI 還照著一份已經不存在的清單鋪機會、發成就。
        if (op === 'panel-x') {
            delete w.panel; delete w.vnTheme; await _saveWorld(w, ['panel', 'vnTheme']);
            try { await syncTheme(); } catch (e) {}
            _toast('結束畫面和主題已移除,回到原本的樣子'); _renderList(); return;
        }
        if (op === 'achv-x') {
            delete w.achv; delete w.achvDone; await _saveWorld(w);
            if (w.entryText) { try { await _writeEntry(w, w.entryText); } catch (e) {} }
            _toast('成就已移除'); _renderList(); return;
        }
        if (op === 'cover-x') {
            delete w.art; delete w.artOwn; await _saveWorld(w, ['art', 'artOwn']);
            _toast('封面圖已移除'); _renderList(); return;
        }
        if (op === 'launch-x') {
            delete w.launchArt; await _saveWorld(w);
            _toast('啟航群像已移除'); _renderList(); return;
        }
        _busy = true;
        try {
            if (op === 'panel') {
                _loading('正在佈置「' + _esc(w.name) + '」的結束畫面和主題…');
                // 結束畫面和這個世界的劇情主題一起重做(兩通同時發);哪一樣這次沒做出來,那一樣就留著原本的
                const r = await _expandPanel(src, text).catch(() => ({ panel: null, theme: null }));
                if (!r.panel && !r.theme) { _toast('結束畫面沒做出來,再試一次'); return; }
                await _keepPanel(w, r);
                _toast(r.panel && r.theme ? '結束畫面和主題都換好了,下次進這個世界的劇情就看得到'
                    : r.panel ? '結束畫面已換上(主題這次沒做出來,照舊用原本的)'
                    : '主題已換上(結束畫面這次沒做出來,照舊用原本的)');
            } else if (op === 'cover') {
                _loading('正在畫「' + _esc(w.name) + '」的封面圖…');
                const words = await _askCover(w) || w.artPrompt || '';
                const ok = words ? await _drawCover(w, words) : false;
                _toast(ok ? '封面圖畫好了' : words ? '封面圖沒畫出來,看看圖片設置的連線' : '封面圖的關鍵詞沒寫出來,再試一次');
            } else if (op === 'launch') {
                // 群像畫的是「這趟隊伍」，沒人可畫就直接說，不要跑一趟 API 回來才失敗
                if (!(w.travelers || []).some(t => t && t.recruited && !t.gone)) {
                    _toast('這個世界還沒有人同行，先去編隊'); return;
                }
                _loading('正在拍「' + _esc(w.name) + '」的啟航群像…');
                const r = await _makeLaunchArt(w).catch(() => ({ ok: false, msg: '生成失敗' }));
                _toast(r.msg);
            } else if (op === 'achv') {
                _loading('正在擬定「' + _esc(w.name) + '」的成就…');
                const achv = await _expandAchv(src, text).catch(() => null);
                if (!achv) { _toast('成就沒擬出來,再試一次'); return; }
                w.achv = achv; await _saveWorld(w);
                if (w.entryText) await _writeEntry(w, w.entryText);   // 條目跟著更新,主持AI 才看得到新的那份
                _toast('成就已寫進這個世界');
            }
        } finally { _busy = false; _renderList(); }
    }

    let _curDetailId = null;   // 面板當前顯示的世界(偶遇入隊時用來即時刷新隊伍區)
    // 🚀 啟程流程做成三步驟頁（定案：一頁只做一件事，底下用「繼續」推進）：
    //   ① 這是什麼世界 → ② 誰跟我走 → ③ 出發設定 → DIVE
    //   🚨不要再把全部東西堆成一張長卡（鐵則：乾淨瀏覽 + 換頁，不摺疊、不堆砌）。
    const _STEPS = [
        { k: 1, t: '世界', i: 'fa-earth-asia' },
        { k: 2, t: '旅人', i: 'fa-users' },
        { k: 3, t: '出發', i: 'fa-flag-checkered' },
    ];
    // 書（已知的大世界）跟隨機世界同樣三步；書的地圖放在「出發」那頁左欄（九宮格降生地那格），在地圖上挑從哪裡出發
    function _stepBar(cur) {
        return '<div class="wg-steps">' + _STEPS.map(x =>
            '<span class="wg-step' + (x.k === cur ? ' on' : (x.k < cur ? ' done' : '')) + '" data-step="' + x.k + '">' +
              '<i class="fa-solid ' + x.i + '"></i>' + x.t + '</span>').join('<b>›</b>') + '</div>';
    }
    // 書的出發頁左欄：九宮格降生地對書沒有意義（地方是書寫好的、位置在地圖上）→ 放積木地圖（_mountSpawnMap 掛上去），點地方「從這裡出發」
    // 出發頁地圖上那行說明：挑了衝著哪件事去就寫那件，沒挑就教怎麼挑
    //   12-12：畫面上的字跟著 12-10 給模型的字改：住在那裡的人＋他的事不是委託，不寫「委託」「接這件」（接案口吻）
    function _jobLine(w) {
        const jc = _jobCard(w);
        if (jc) return '衝著：' + (jc.title || '') + (jc.people && jc.people[0] ? '（' + jc.people[0].name + '）' : '');
        const n = _openCards(w).length;
        return n ? '地圖上有 ' + n + ' 件正在發生的事，點有卷軸的地方「衝著這件去」；不挑也能直接挑地方出發' : '點地圖上的地方，看說明、換出發地';
    }
    function _bookSpawnHtml(w) {
        const at = w.spawn || _bookLanding(w);
        return '<div class="wg-section-head"><span class="wg-section-title"><i class="fa-solid fa-location-dot"></i> 出發地</span>' +
                 '<span class="wg-section-note" data-book-at>' + _esc(at || '點地圖上的地方挑') + '</span></div>' +
               '<div class="wg-book-mapbox"></div>';
    }
    // 出發頁左欄那張地圖：換頁、關窗前一樣由 _bmOff 拆（同一個 _bm）
    async function _mountSpawnMap(b, w) {
        const box = b.querySelector('.wg-book-mapbox');
        if (!box) return;
        const data = await _bookMapData(w);
        if (!box.isConnected || _curDetailId !== w.id) return;   // 等資料那段已經換頁了
        const BM = win.BLOCK_MAP || window.BLOCK_MAP;
        if (!data || !BM) { box.innerHTML = '<div class="bm-empty">這本書還沒寫地方，畫不出地圖</div>'; return; }
        const canPick = !data.inside && !data.paused;
        _bmOff();
        // 落地：從這裡出發＝只換出發地（接過的委託放掉）；接這件＝出發地換成那件事的地方＋記下 w.job
        const land = async (name, job) => {
            if (!_bm) return;
            w.spawn = name; w.job = job || '';
            try { await _saveWorld(w, ['spawn', 'job']); if (job) await _fogAdd(w, { heard: [name] }); } catch (e) {}
            _bm.setAt(name, w.job);
            const at = b.querySelector('[data-book-at]');
            if (at) at.textContent = name;
            const jc = _jobCard(w);
            const m = b.querySelector('.wgc-desc-map');
            if (m) { m.textContent = _jobLine(w); m.classList.toggle('wgc-job', !!jc); }
            const d = b.querySelector('.wgc-desc:not(.wgc-desc-map)');
            if (d) d.textContent = '出發地：' + name + '。' + (w.pc ? '妳這一趟是：' + w.pc : '');
            _toast(jc ? '衝著「' + (jc.title || (jc.people[0] || {}).name || '這件事') + '」去，從「' + name + '」出發' : '從「' + name + '」出發');
        };
        _bm = BM.mount(box, data, {
            atLabel: data.inside ? '妳在這裡' : '出發地',
            pickLabel: canPick ? '從這裡出發' : '',
            jobLabel: canPick ? '衝著這件去，從這裡出發' : '',
            onPick(name) { return land(name, ''); },
            onJob(name, id) { return land(name, id); },
            onClear(names) { _fogAdd(w, { shown: names }); },
        });
    }
    async function _renderDetail(w, step) {
        const b = _body(); if (!b) return;
        _bmOff();
        _winEl?.classList.add('wgbp', 'wgbp-sub', 'wgcine');   // 12-01：三步改成滿屏片頭（她挑的 A 片頭，阿洛的樣子在本機 參考資料/worldgate_detail_ref）
        _winEl?.classList.remove('wgc-in');
        const st = Math.min(3, Math.max(1, Number(step) || 1));
        _mgrOff();   // 離開檔案庫=管理模式歸零,回來時不會還停在勾選狀態
        _curDetailId = w.id;
        if (await _salvageWorld(w)) _fillArt(w);   // 🩹 那四行沒被認出來的舊世界:補回欄位後順手把圖補生
        let entryText = '';
        if (_pwa() || w.night) entryText = w.entryText ? _entryContent(w, w.entryText) : '';   // 網頁版沒落地成條目：照檔案庫原文組
        else try {
            const entries = await _th()?.getLorebookEntries?.(BOOK_PARA);
            const e = (w.entryUid != null && (entries || []).find(x => x && x.uid === w.entryUid))
                || (entries || []).find(x => x.comment === _entryComment(w));
            entryText = e ? e.content : '';
        } catch (e) {}
        // 隊伍區只列「確認組隊」的旅人;候選不露臉——他們在大廳裡等玩家偶遇(2026-07-22 定案)
        const team = (w.travelers || []).map((t, i) => ({ t, i })).filter(x => x.t.recruited && !x.t.gone);
        // 名冊＝這個世界召過、還沒被刪掉的每一個人（帶原本的 index，刪除與開身分卡都靠它）
        const roster = (w.travelers || []).map((t, i) => ({ t, i })).filter(x => x.t && x.t.name && !x.t.gone);
        // 🚨年齡範圍只是「這一輪要找什麼樣的人」，不是拿來回頭審判池子裡的舊人：
        //   上一輪用 50 找到的人，下一輪把範圍調成 30 就被標成超齡等著被刪，這不合理。
        //   要刪誰，用名冊上他自己的 ✕。
        // 召集小窗裡年齡那兩格先填什麼：記住的那份；還沒記過、而這個世界以前填過，就先帶這個世界上次填的
        let age0 = (st === 2) ? await _travAge() : null;
        if (age0 && age0.unset && w.travPref && (w.travPref.ageMin || w.travPref.ageMax)) age0 = { ageMin: _ageNum(w.travPref.ageMin), ageMax: _ageNum(w.travPref.ageMax) };
        // 🚪 「通知主角」只在人在奧瑞亞、這段故事已經開始（有聊天室／故事 id）時才給：在世界裡按沒有意義
        const paused = await _pausedTrip(w);   // ⏸ 這段故事在這個世界暫離中：出發鍵改成回到離開的地方
        const canInvite = (st === 3) && !!_cid() && !(await _getCurrentId()) && !paused;
        const invited = canInvite ? (((await inviteNow()) || {}).id === w.id) : false;
        const tagsHtml = '<div class="wg-tags">' +
            '<span class="wg-tag"><i class="fa-solid fa-wand-magic-sparkles"></i>' + _esc(w.style) + '</span>' +
            '<span class="wg-tag lure"><i class="fa-solid fa-gem"></i>' + _esc(w.lure) + '</span>' +
            '<span class="wg-tag warn"><i class="fa-solid fa-triangle-exclamation"></i>' + _esc(w.danger) + '</span></div>';

        // ── ① 這是什麼世界：海報式兩欄——左邊大概念圖(名字/概念/標籤疊在圖上)、右邊世界檔案直接可讀。
        //   🚨 中央一欄的舊版被打回票:左右留白全浪費、正文還被壓到摺線下要捲才看得到(看起來很廉價)。
        //   窄容器自動收單欄(CSS)。
        const page1 =
            '<div class="wgd-split">' +
              '<div class="wgd-art">' +
                (w.art
                    ? '<img src="' + _esc(w.art) + '" alt="">'
                    : '<div class="wgd-noart"><i class="fa-solid fa-earth-asia"></i></div>') +
                '<span class="wgd-art-visits">進入 ' + (w.visits || 0) + ' 次</span>' +
                '<div class="wgd-art-ov">' +
                  '<div class="wgd-art-name">' + _esc(w.name) + '</div>' +
                  '<div class="wgd-art-concept">' + _esc(w.concept) + '</div>' +
                  tagsHtml +
                '</div>' +
              '</div>' +
              '<div class="wgd-side">' +
                (entryText
                    ? '<div class="wgd-doc"><div class="wgd-doc-hd">世界檔案</div>' +
                        '<div class="wg-entry-text">' + _esc(_corePreview(entryText)) + '</div></div>'
                    : '<div class="wgd-doc"><div class="wgd-doc-hd">世界檔案</div>' +
                        '<div class="wg-entry-text">這個世界還沒有寫進條目。</div></div>') +
              '</div>' +
            '</div>';

        // ── ② 誰跟我走＝大廳名冊（12-09 出發編成四格槽位拿掉：誰同行直接標在名冊上，人數寫在標題旁）
        //   🚨 動線：名冊每一列都能直接「去找他」（關面板＋走進對話，一步到位）；召集收在標題列的兩顆鈕裡。
        //   px＝人在純白大廳沙發那一角（集合場所）：面板換成大廳工具窗那套視差底（core/aurelia_pxbase.js），跟白藍大廳搭；
        //   不在大廳（概念圖當底）照舊暗底金線那套。
        const _personRow = function (x, px) {
            const t = x.t, i = x.i;
            return '<div class="wgt-person' + (t.recruited ? ' on' : '') + (px ? ' pxb-li' : '') + '">' +
                '<span class="wgt-p-main" data-prof="' + i + '">' +
                    '<span class="wgt-p-nm">' + _esc(t.name) + (t.age ? '<i>' + _esc(t.age) + '</i>' : '') + '</span>' +
                    '<span class="wgt-p-job">' + _esc(!t.recruited && t.hold ? '還在想：' + t.hold : t.job || (t.home ? '奧瑞亞的人' : '旅人')) + '</span>' +
                '</span>' +
                (t.recruited
                    ? '<span class="wgt-p-on"><i class="fa-solid fa-circle-check"></i> 同行中</span>'
                    : '<button class="wgt-p-go' + (px ? ' pxb-btn is-main' : '') + '" data-meet="' + i + '" title="關上面板，去大廳跟他聊聊">' +
                        '<i class="fa-solid fa-comments"></i> 去找他</button>') +
                '<b class="wgt-p-x" data-del="' + i + '" title="從這個世界刪掉他">✕</b>' +
            '</div>';
        };
        const _rosterBody = function (px) {
            return '<div class="wgt-roster' + (px ? ' pxb-list' : '') + '" data-wgt-roster>' +
                (roster.length
                    ? roster.map(x => _personRow(x, px)).join('')
                    : '<div class="wgt-empty">這個世界還沒召集過旅人。<br>按上面的「再召集」請愛麗絲找幾位。</div>') +
            '</div>';
        };
        const _page2 = function (px) {
            if (px) {
                return '<div class="wgt-head">' + px.title('大廳裡的旅人', 'Travelers') +
                        '<span class="wgt-count">同行 <b>' + team.length + '</b> / ' + MAX_TRAVELER_SPAWN + '</span></div>' +
                    '<div class="wgt-acts">' +
                        '<button class="pxb-btn" data-act="rec-modal"><i class="fa-solid fa-user-plus"></i> 再召集</button>' +
                        '<button class="pxb-btn" data-act="home-page"><i class="fa-solid fa-house-user"></i> 奧瑞亞</button>' +
                        '<span class="wgt-acts-n">' + (roster.length ? roster.length + ' 人' : '還沒有人') + '</span>' +
                    '</div>' +
                    _rosterBody(px) +
                    px.foot({ name: 'TRAVELERS', mid: 'PARTY ' + team.length + '/' + MAX_TRAVELER_SPAWN, end: 'LUNA-VII' });
            }
            return '<div class="wgt-side">' +
                '<div class="wg-section-head"><span class="wg-section-title">大廳裡的旅人</span>' +
                  '<span class="wg-head-acts">' +
                    '<button class="wg-mgr-btn" data-act="rec-modal"><i class="fa-solid fa-user-plus"></i> 再召集</button>' +
                    '<button class="wg-mgr-btn" data-act="home-page"><i class="fa-solid fa-house-user"></i> 奧瑞亞</button>' +
                  '</span>' +
                  '<span class="wg-section-note">同行 ' + team.length + ' / ' + MAX_TRAVELER_SPAWN + (roster.length ? '・' + roster.length + ' 人' : '') + '</span></div>' +
                _rosterBody(null) +
            '</div>';
        };

        // ── ③ 出發設定：左=降生地、右=我的身分
        //   🚨兩件事上下堆疊時，九宮格只分得到一小條高度，而方位圖是 1024×1024 的正方——
        //   攤成扁條等於只看得到圖中間那一橫（降生地被壓扁）。拆成兩欄，格子就能吃滿整頁高度。
        const page3 =
            '<div class="wgd-split wgd-split3">' +
              '<div class="wgd-spawn-col">' + (paused
                    ? '<div class="wg-section-head"><span class="wg-section-title"><i class="fa-solid fa-pause"></i> 暫離中</span></div>' +
                      '<div class="wgt-empty">上次在' + (paused.paused.place ? '「' + _esc(paused.paused.place) + '」' : '這裡') + '暫時下線。按「回到」從那裡接著，不用重新抵達；要結束這一趟，回到世界以後按右上角的「撤離視差」。</div>'
                    : w.book ? _bookSpawnHtml(w) : _spawnHtml(w, entryText)) + '</div>' +
              '<div class="wgd-pc-col">' +
                // 🎭 玩家在這個世界要當什麼。不做選單:每個世界的職業與種族體系都不一樣,
                //   給清單等於把它變成題庫,而且清單外的東西就填不了。自由填寫最不設限。
                '<div class="wg-section-head"><span class="wg-section-title">我的身分</span>' +
                  '<span class="wg-section-note">' + (w.pc ? '已指定' : '沒填＝由主持AI安排') + '</span></div>' +
                '<textarea class="wg-input area" data-wg-pc maxlength="200" ' +
                  'placeholder="想當什麼、長什麼樣(可留空)">' + _esc(w.pc || '') + '</textarea>' +
              '</div>' +
            '</div>';

        // 🎬 12-01 片頭：概念圖鋪滿、左半壓暗＋四邊暗角；左邊小字＋襯線大字＋說明依序浮上，圖慢慢拉近；
        //   左上返回、右上三步（照舊 .wg-step）、右下兩條細線夾的主鈕。旅人、出發兩頁的表單照舊，放在右邊一塊紙上。
        //   🚨 概念圖可能是很大的 data URL：一律放 <img>，不塞 CSS 變數（超過約 2MB 整個不算數）
        b.classList.remove('wgd-narrow', 'wgd-st1');
        const _nm = String(w.name || ''), _np = _nm.split(/[・·]/).filter(Boolean);
        const kicker = st === 1 ? (_np.length > 1 ? _np[0] : (w.genre || w.style || '視差世界')) : _nm;
        const big = st === 1 ? (_np.length > 1 ? _np.slice(1).join('・') : _nm) : st === 2 ? '同行旅人' : (paused ? '回到' : '出發');
        const desc = st === 1 ? String(w.concept || '')
            : st === 2 ? (team.length + ' / ' + MAX_TRAVELER_SPAWN + ' 位同行。' + (roster.length ? '大廳裡有 ' + roster.length + ' 位旅人，去找他們聊聊，投緣的才會跟妳走。' : '大廳裡還沒有旅人，請愛麗絲召集一批。'))
            : paused ? '上次在' + (paused.paused.place ? '「' + paused.paused.place + '」' : '這裡') + '暫時下線，這次從那裡接著。'
            : (w.spawn ? (w.book ? '出發地：' : '降生地：') + w.spawn + '。' : '降生地沒選，落在哪由主持AI安排。') + (w.pc ? '妳這一趟是：' + w.pc : '');
        // 書：標籤只放地方數和危險（style 是「整本書」不用寫）；底下那段小字放「大規矩」那節，不放整本開頭（開頭就是上面的名字和一句話）
        const tags = st === 1 ? (w.book ? [_fogLine(w), w.danger, _openCards(w).length ? '這裡的事 ' + _openCards(w).length + ' 件' : ''] : [w.style, w.lure, w.danger]).filter(Boolean) : [];
        const core = st !== 1 ? '' : w.book ? _plainPreview(_bookSection(w.entryText || '', '大規矩'), 160) : (entryText ? _corePreview(entryText) : '');
        const mainBtn = st < 3
            ? '<button class="wg-btn wgc-go" data-act="next"><span>繼續</span><i class="fa-solid fa-arrow-right-long"></i></button>'
            : paused
                ? '<button class="wg-btn wgc-go" data-act="dive"><span>回到' + (paused.paused.place ? '「' + _esc(paused.paused.place) + '」' : '這個世界') + '</span><i class="fa-solid fa-arrow-right-long"></i></button>'
                : '<button class="wg-btn wgc-go" data-act="dive"><span>DIVE・進入世界</span><i class="fa-solid fa-arrow-right-long"></i></button>';
        // 🗺 書的出發頁（12-04）：地圖鋪滿整頁當底，不再放進右邊那塊紙裡（酒館的奧瑞亞是嵌在中間一格，框裡再框只剩一小塊）。
        //   上面一條暗帶放返回、世界名、三步；左下是出發地（點地圖換）＋我的身分；右下 DIVE。地圖自己的縮放鈕、說明卡照 block_map
        const fullMap = st === 3 && w.book && !paused;
        b.classList.toggle('wgc-fullmap', fullMap);
        // 🛋 旅人頁＝集合場所：人在純白大廳才有（沙發在那），其他地方開的照舊一張圖＋右邊那塊
        const _stg = _stage();
        const gather = st === 2 && !!(_stg && _stg.S && _stg.S.scene === 'hall' && _stg.camHold && _sofaBox(_stg));
        // 從世界頁（概念圖）換過來：先把那張圖拿下來，畫面換好再讓它碎成方格散掉
        const _prevArt = gather ? b.querySelector('.wgc-bg img') : null;
        const fxArt = (_prevArt && _prevArt.complete && _prevArt.naturalWidth) ? _prevArt : null;
        _winEl?.classList.toggle('wgc-gather', gather);
        const _PXg = gather ? (win.PxBase || window.PxBase || null) : null;
        const gDesc = team.length + ' / ' + MAX_TRAVELER_SPAWN + ' 位同行。' + (roster.length ? '沙發那邊有 ' + roster.length + ' 位旅人，點一位過去聊聊，投緣的才會跟妳走。' : '還沒有旅人，按右邊「再召集」請愛麗絲找幾位。');
        const spawnAt = fullMap ? (w.spawn || _bookLanding(w) || '') : '';
        b.innerHTML = (fullMap
            ? '<div class="wg-book-mapbox wgm-stage"></div><div class="wgm-top"></div><div class="wgm-bot"></div>' +
              '<div class="wgm-name">' + _esc(_nm) + '</div>'
            : gather ? '<div class="wgm-top"></div><div class="wgm-bot"></div>'
            : '<div class="wgc-bg">' + (w.art ? '<img src="' + _esc(w.art) + '" alt="" style="--wgc-x:' + (-(st - 1) * 1.6) + '%">' : '') + '</div>' +
              '<div class="wgc-shade"></div>') +
            '<button class="wgc-back" type="button" data-act="prev"><i class="fa-solid fa-arrow-left-long"></i>' + (st === 1 ? '返回' : '上一步') + '</button>' +
            _stepBar(st, w) +
            (gather
                ? '<div class="wgc-hero wgc-maphero wgc-gatherhero">' +
                    '<div class="wgc-kicker">' + _esc(_nm) + '</div>' +
                    '<div class="wgc-title">同行旅人</div>' +
                    '<div class="wgc-desc">' + _esc(gDesc) + '</div>' +
                  '</div>'
                : fullMap
                ? '<div class="wgc-hero wgc-maphero">' +
                    '<div class="wgc-kicker">出發地</div>' +
                    '<div class="wgc-title" data-book-at>' + _esc(spawnAt || '點地圖挑一個地方') + '</div>' +
                    '<div class="wgc-desc wgc-desc-map' + (_jobCard(w) ? ' wgc-job' : '') + '">' + _esc(_jobLine(w)) + '</div>' +
                    '<label class="wgc-pc"><span>我的身分<em>' + (w.pc ? '已指定' : '沒填＝由主持AI安排') + '</em></span>' +
                      '<textarea class="wg-input area" data-wg-pc maxlength="200" rows="2" placeholder="想當什麼、長什麼樣(可留空)">' + _esc(w.pc || '') + '</textarea></label>' +
                  '</div>'
                : '<div class="wgc-hero' + (st > 1 ? ' wgc-side' : '') + '">' +
                    '<div class="wgc-kicker">' + _esc(kicker) + '</div>' +
                    '<div class="wgc-title">' + _esc(big) + '</div>' +
                    (desc ? '<div class="wgc-desc">' + _esc(desc) + '</div>' : '') +
                    (tags.length ? '<div class="wgc-meta">' + tags.map(x => '<span>' + _esc(x) + '</span>').join('') + '<span>進入 ' + (w.visits || 0) + ' 次</span></div>' : '') +
                    (core ? '<div class="wgc-core">' + _esc(core) + '</div>' : '') +
                  '</div>') +
            (st === 1 || fullMap ? '' : '<div class="wgc-panel' + (gather && _PXg ? ' wgc-gpanel pxb-win pxb-lobby' : (st === 3 || gather ? ' wgc-dark' : '') + (gather ? ' wgc-gpanel' : '')) + '">' + (st === 2 ? _page2(gather ? _PXg : null) : page3) + '</div>') +
            // 刪除世界改由檔案庫的管理模式一次處理（批次刪除本來就在那）：詳情頁是出發用的，
            //   一顆紅色的刪除鈕擺在出發動線上，難得用一次卻每次都看到。
            '<div class="wg-btn-row wg-steps-foot">' +
              (canInvite ? _inviteHelp() : '') +   // 小問號：DIVE 和通知主角差在哪
              (st === 3 && canInvite ? (invited
                    ? '<button class="wg-btn ghost" data-act="uninvite"><i class="fa-solid fa-bell-slash"></i> 收回通知</button>'
                    : '<button class="wg-btn ghost" data-act="invite"><i class="fa-solid fa-bell"></i> 通知主角</button>') : '') +
              mainBtn +
            '</div>' +
            (invited ? '<div class="wg-note wg-invited"><i class="fa-solid fa-bell"></i> 已通知主角，等劇情告一段落</div>' : '');
        // 進場：下一格再掛 wgc-in，字依序浮上、圖拉近（動畫照 prefers-reduced-motion）
        requestAnimationFrame(() => requestAnimationFrame(() => { if (_curDetailId === w.id) _winEl?.classList.add('wgc-in'); }));
        if (gather) _gatherOn(fxArt, b); else _gatherOff(700);

        // 步驟列可以直接點（回頭改東西不必一步一步退）
        b.querySelectorAll('.wg-step').forEach(el => el.addEventListener('click', () => _renderDetail(w, Number(el.dataset.step))));
        b.querySelector('[data-act="prev"]').addEventListener('click', () => { if (st === 1) _renderList(); else _renderDetail(w, st - 1); });
        b.querySelector('[data-act="next"]')?.addEventListener('click', () => _renderDetail(w, st + 1));

        if (st === 2) {
            b.querySelectorAll('[data-prof]').forEach(el => el.addEventListener('click', () => {
                _renderProfilePage(w, Number(el.dataset.prof));   // 名冊點誰都看得到身分卡
            }));
            // 🚪 去找他：關面板→(補開場白)→直接進對話。把「關窗、認人、走過去、點他」四步收成一步
            b.querySelectorAll('[data-meet]').forEach(el => el.addEventListener('click', (ev) => {
                ev.stopPropagation();
                _goMeet(w, Number(el.dataset.meet));
            }));

            // 集合場所的名冊面板：底下墊視差底的網格
            if (gather && _PXg) { try { _PXg.mountNet(b.querySelector('.wgc-gpanel')); } catch (e) {} }
            // 刪旅人：標記 gone，不從陣列裡抽掉。
            //   🚨index 是身分證：NPC key(wg_<世界>_<index>)、立姿皮膚、入隊寫回全靠它，
            //     splice 會讓後面每個人的編號往前挪一格 → 對話記憶與皮膚整批錯位。
            b.querySelectorAll('[data-del]').forEach(el => {
                let armed = 0;
                el.addEventListener('click', async (ev) => {
                    ev.stopPropagation();
                    if (!armed) { armed = 1; el.textContent = '刪?'; el.classList.add('arm'); return; }
                    const t2 = w.travelers[Number(el.dataset.del)];
                    if (!t2) return;
                    t2.gone = true;
                    await _saveWorld(w);
                    if (t2.recruited && w.entryText) { try { await _writeEntry(w, w.entryText); } catch (e) {} }   // 他還在隊上→條目的隊伍名單要跟著改
                    _spawnTravelers(w, true);
                    _toast(t2.name + ' 已從這個世界刪掉');
                    _renderDetail(w, 2);
                });
            });
            b.querySelector('[data-act="home-page"]')?.addEventListener('click', () => _renderHomePage(w));
            // 再召集一批：往池子裡「加人」，不動已入隊的、也不動先前的候選。
            //   世界檔案與旅人本來就是分兩次生的（旅人那次掛掉時世界照樣存下來），所以這顆同時也是
            //   「一個旅人都沒有」時的補救按鈕，不必另外做一顆。
            b.querySelector('[data-act="rec-modal"]')?.addEventListener('click', () => _openWgModal(
                (w.travelers || []).length ? '再召集一批' : '召集旅人',
                '<div class="wgt-rec-hint">加人，不會換掉現有的</div>' +
                '<input class="wg-input" data-wg-travnote maxlength="80" placeholder="想找什麼樣的旅人（可留空）" value="' + _esc((w.travPref && w.travPref.note) || '') + '">' +
                '<div class="wg-age-row"><span>年齡</span>' +
                  '<input class="wg-input age" type="number" min="1" max="120" data-wg-agemin placeholder="不限" value="' + ((age0 && age0.ageMin) || '') + '">' +
                  '<span>～</span>' +
                  '<input class="wg-input age" type="number" min="1" max="120" data-wg-agemax placeholder="不限" value="' + ((age0 && age0.ageMax) || '') + '">' +
                  '<span>歲</span></div>' +
                '<div class="wgt-rec-hint age">年齡記一次，每個世界都照這個找；清空就是不限</div>',
                '<i class="fa-solid fa-wand-magic-sparkles"></i> 請愛麗絲找人',
                async (m, closeModal) => {
                if (_busy) return;
                closeModal();   // 召集要跑兩百多秒，窗留著只會擋住底下的載入動畫
                // 偏好在按下去這刻收（玩家可能填完直接按，沒有離開輸入框的動作）＋存起來，下次打開還在
                let pref = {
                    note: (m.querySelector('[data-wg-travnote]')?.value || '').trim().slice(0, 80),
                    ageMin: _ageNum(m.querySelector('[data-wg-agemin]')?.value),
                    ageMax: _ageNum(m.querySelector('[data-wg-agemax]')?.value),
                };
                if (pref.ageMin && pref.ageMax && pref.ageMin > pref.ageMax) {   // 填反了就自己轉回來
                    const t0 = pref.ageMin; pref.ageMin = pref.ageMax; pref.ageMax = t0;
                }
                w.travPref = pref;
                await _saveWorld(w);
                await _set(K_TRAV_AGE, { ageMin: pref.ageMin, ageMax: pref.ageMax });   // 年齡記一次：之後開新世界的第一批、別的世界再召集都照這個
                _busy = true;
                _loading('正在召集前往「' + _esc(w.name) + '」的旅人…');
                // 🧑‍💼 白板企劃的同行旅人只給第一批：名單上還一個人都沒有（展開時那次沒召集到）才照企劃召，已經有人了再照企劃只會召回同一批
                const firstBatch = !(w.travelers || []).some(t => t && !t.gone);
                const trav = await _expandTravelers(
                    { name: w.name, genre: w.genre, type: w.type, style: w.style, concept: w.concept, twist: w.twist },
                    w.entryText || entryText || w.concept || w.name,
                    w.note || '',   // 當初展開時的追加要求要跟著帶,不然新召的旅人會跟這個世界對不上
                    pref, firstBatch ? w.plan : null,
                    (w.plan && w.plan.travHint) || '');   // SN 收尾的旅人提示：每一批都照它找

                _busy = false;
                if (!trav.length) { _toast('旅人召集失敗,請再試一次'); _renderDetail(w, 2); return; }
                // 同名的不重複收（它偶爾會再抽到上一批的人）
                const had = new Set((w.travelers || []).filter(t => t && !t.gone).map(t => String(t.name || '').trim()));
                let add = _normTravelers(trav).filter(t => t && t.name && !had.has(String(t.name).trim()));
                // 年齡把關（_ageGate）：超線的略過；整批都超線時全部收下並講一聲。企劃點名的那幾位不擋。
                const gate = _ageGate(add, pref, _planTravNames(firstBatch ? w.plan : null));
                add = gate.list;
                const dropped = gate.dropped;
                if (!add.length) { _toast('這批召來的都是已經在的人,再試一次'); _renderDetail(w, 2); return; }
                // 召集要跑兩百多秒：這段時間可能有人入隊／離隊 → 接在最新那份名單後面
                w.travelers = (((await _worldById(w.id)) || w).travelers || []).concat(add);
                await _saveWorld(w, ['travelers']);
                _spawnTravelers(w, true);   // 名單變了 → 立刻換一批人站上大廳(不 force 會被「同世界不重刷」擋掉)
                _toast('又來了 ' + add.length + ' 位旅人,去大廳跟他們搭話' +
                    (dropped > 0 ? '（' + dropped + ' 位年齡不合已略過）' : '') +
                    (dropped < 0 ? '（這批年齡都不在範圍內,還是先收下了）' : ''));
                _renderDetail(w, 2);
            }, '[data-wg-travnote]'));
        }

        if (st === 3) {
            if (w.book && !paused) _mountSpawnMap(b, w);   // 書：左欄那張地圖（點地方挑出發地）
            // 方位圖是動態網址,只能在這裡掛成 CSS 變數(HTML 字串裡不寫 style)
            if (w.mapArt) {
                const mg = b.querySelector('[data-spawn-grid]');
                if (mg) mg.style.backgroundImage = 'url("' + String(w.mapArt).replace(/"/g, '\\"') + '")';
            }
            // 降生地:純前端切換,選好存進世界資料;再點一次同一個=取消(交回主持AI安排)
            b.querySelectorAll('.wg-spawn').forEach(el => el.addEventListener('click', async () => {
                const nm = el.dataset.n || '';
                w.spawn = (w.spawn === nm) ? '' : nm;
                await _saveWorld(w);
                b.querySelectorAll('.wg-spawn').forEach(x => x.classList.toggle('on', !!w.spawn && x.dataset.n === w.spawn));
                const tip = b.querySelector('[data-spawn-tip]');
                if (tip) tip.textContent = w.spawn ? ('降生地：' + w.spawn) : '沒選＝落在哪由主持AI安排';
            }));
            // 🚪 通知主角／收回：身分照 DIVE 那顆一樣在按下去這刻收（之後章末自己進門時用的就是這份）
            b.querySelector('[data-act="invite"]')?.addEventListener('click', async () => {
                if (_busy) return;
                const _pc = (b.querySelector('[data-wg-pc]')?.value || '').trim().slice(0, 200);
                if (_pc !== (w.pc || '')) { w.pc = _pc; await _saveWorld(w); }
                const r = await _sendInvite(w);
                _toast(r.msg);
                _renderDetail(w, 3);
            });
            b.querySelector('[data-act="uninvite"]')?.addEventListener('click', async () => {
                const r = await _dropInvite();
                _toast(r.msg);
                _renderDetail(w, 3);
            });
            b.querySelector('[data-act="dive"]').addEventListener('click', async () => {
                if (_busy) return;
                _busy = true;
                // 身分要在按下去這刻收:玩家可能填完直接按 DIVE，沒有離開輸入框的動作
                const _pc = (b.querySelector('[data-wg-pc]')?.value || '').trim().slice(0, 200);
                if (_pc !== (w.pc || '')) { w.pc = _pc; await _saveWorld(w); }
                // 🌀 穿梭：從出發地那顆開洞（書的地圖／九宮格選的那格），沒選就從 DIVE 鈕
                const fx = _diveFx(b.closest('.wg-win') || win.document.querySelector('.wg-win'),
                    b.querySelector('.bm-pin.here') || b.querySelector('.wg-spawn.on') || b.querySelector('[data-act="dive"]'));
                if (fx) await fx.entered;   // 進完洞才開始換底下的畫面（劇情畫面會蓋上來）
                else _loading(paused ? '正在回到上次離開的地方…' : '正在同步量子行李…');
                const r = paused ? await _resume(w) : await _dive(w);
                _busy = false;
                _toast(r.msg);
                if (fx) { if (r.ok && !r.stuck) fx.wait(); else fx.cancel(); }
                if (r.ok) { _refreshModePill(); closeGate(); }
                else _renderDetail(w, 3);
            });
        }

        _spawnTravelers(w);   // 點開世界=旅人自動陸續上線(非大廳場景時靜默跳過)
    }

    // 這個聊天室現在在哪個世界（沒 DIVE 過就是 null）。
    // 🚨給煉丹爐/UI 生成那些工具型呼叫用:它們原本靠酒館的世界書觸發拿世界觀,
    //   但視差的世界全部擠在同一本【奧瑞亞-視差】裡當條目,工具型呼叫沒有劇情文字去觸發關鍵字
    //   → 一條都沒進來、世界觀整個是空的。所以要能直接把當前世界問出來,不繞世界書。
    // ⚔️ 給戰鬥面板的隊友名單:這個聊天室所在世界「已入隊」的旅人。
    //    vn_core 開戰時撈這份傳進 VN_Battle(引擎不碰 DB 的合約不破);數值由引擎照職業/擅長推。
    async function getBattleHint() {   // 現在這個世界的名字、題材、一句話（戰鬥挑卡組用）；不在世界裡回空字串
        try {
            const id = await _getCurrentId(); if (!id) return '';
            const w = (await _get(K_WORLDS, [])).find(x => x && x.id === id);
            return w ? [w.name, w.title, w.theme, w.genre, w.tagline, w.brief].filter(x => typeof x === 'string').join(' ').slice(0, 300) : '';
        } catch (e) { return ''; }
    }
    async function getBattleAllies() {
        try {
            const id = await _getCurrentId();
            if (!id) return [];
            const worlds = await _get(K_WORLDS, []);
            const w = worlds.find(x => x.id === id);
            return ((w && w.travelers) || [])
                .filter(t => t && t.recruited && !t.gone)
                .slice(0, 4)
                .map(t => ({ name: t.name, doll: 'wg_' + w.id + '_' + w.travelers.indexOf(t), job: t.job || '', skill: t.skill || '', bond: t.home || t.bond === 'in' ? 3 : t.bond === 'ok' ? 1 : 2 }));   // bond＝他跟玩家多熟：帶來的熟人、真心答應的 3，還在觀望的 1
        } catch (e) { return []; }
    }

    // 🌐 網頁版組提示詞用（os_api_engine 的 _buildStandaloneContext）：這段故事人在哪個世界，就回那個世界的檔案；
    //   內容跟酒館【奧瑞亞-視差】裡亮著的那條同一支 _entryContent 組（旅人、熟人、成就、白板企劃都在裡面）。不在世界裡回空字串
    async function pwaWorldLore() {
        if (!_pwa()) return '';
        try {
            if (!_gate()?.isInParallax?.()) return '';
            const id = await _getCurrentId();
            if (!id) return '';
            const w = (await _get(K_WORLDS, [])).find(x => x && x.id === id);
            if (!w || !w.entryText) return '';
            if (win.OS_LINES.match(_entryComment(w), await win.OS_LINES.current()) === false) return '';
            return '[設定] ' + _entryComment(w) + '\n' + _entryContent(w, w.entryText);
        } catch (e) { return ''; }
    }
    // 🚪 大總結送出時認「別的世界的人和事」用（os_story_tools 的 _summaryWorlds）：世界門有過的每個世界的名字
    async function worldNames() {
        try { return [...new Set(((await _get(K_WORLDS, [])) || []).filter(w => w && !w.night).map(w => w.name).filter(Boolean))]; } catch (e) { return []; }
    }
    // 🧳 世界門召集過的旅人（11-26 記憶迴廊用）：他們是奧瑞亞來的普通人，世界裡那副樣子是進門後被改造的——
    //   別的地方寫他的過去時要認得出來，不然會被當成那個世界的原住民（曾經發生過：旅人的背景被誤認成世界門角色的背景）。
    //   回 [{ name, age, job, origin, persona, look, record, sprite, world, recruited }]；同名的入過隊的優先、再來是最新那個世界的
    async function travelers() {
        try {
            const out = [];
            ((await _get(K_WORLDS, [])) || []).filter(w => w && !w.night).sort((a, b) => ((b && b.ts) || 0) - ((a && a.ts) || 0)).forEach(w => {
                ((w && w.travelers) || []).forEach(t => {
                    if (!t || !t.name) return;
                    const rec = { name: String(t.name), age: t.age || 0, job: t.job || '', origin: t.origin || '', persona: t.persona || '', look: t.look || '',
                        record: t.record || '', sprite: t.sprite || '', world: w.name || '', recruited: !!t.recruited };
                    const at = out.findIndex(x => x.name === rec.name);
                    if (at < 0) out.push(rec); else if (rec.recruited && !out[at].recruited) out[at] = rec;
                });
            });
            return out;
        } catch (e) { return []; }
    }
    async function getCurrentWorld() {
        try {
            const id = await _getCurrentId();
            if (!id) return null;
            const worlds = await _get(K_WORLDS, []);
            const w = worlds.find(x => x.id === id);
            if (!w) return null;
            return {
                id: w.id, name: w.name, genre: w.genre || '', type: w.type || '', style: w.style || '',
                concept: w.concept || '', lure: w.lure || '', danger: w.danger || '', spawn: w.spawn || '',
                entryText: w.entryText || '',
            };
        } catch (e) { return null; }
    }

    // 🎴 給 VN 劇情末尾的活動面板用。刻意跟 getCurrentWorld 分開兩支:
    //   那支的回傳會被組進工具型呼叫的 prompt,面板的 html/css 有好幾 KB、底圖還是 dataURL,
    //   混進去等於每支工具呼叫都多背一份面板原始碼。這支只給前端渲染用,不進任何 prompt。
    async function getWorldPanel() {
        try {
            const id = await _getCurrentId();
            if (!id) return null;
            const worlds = await _get(K_WORLDS, []);
            const w = worlds.find(x => x.id === id);
            if (!w) return null;
            return {
                id: w.id, name: w.name, concept: w.concept || '', style: w.style || '', genre: w.genre || '',   // 題材：沒有自己結束畫面時，內建那份照它挑一套皮
                // 🎨 舊世界的面板早就存在 DB 裡、不會再走一次生成時的清理管線 →
                //   讀出來的時候補跑對比修正，之前生成的那些黑底黑字也一起救回來（不寫回 DB，純顯示層）
                panel: w.panel ? Object.assign({}, w.panel, { css: _cleanPanelCss(w.panel.css || '') }) : null,
                achv: w.achv || null,            // 這個世界的成就清單
                achvDone: w.achvDone || null,    // {成就名:達成時間}——名字對得上清單的那幾條
                plan: _planTree(w),              // 🌳 岔路圖(白板企劃展開的世界才有;只有名字、代號、連線、走到哪,沒有內容和祕密)
                launchArt: w.launchArt || null,  // {teamKey,url} — 這趟隊伍的啟航群像
                // 退路底圖:世界概念圖(無人遠景)。真的沒有就給這個題材的備圖——
                // 末尾畫面寧可掛一張題材圖,也不要空手回去讓它變成一片色塊。
                art: w.art || _fbUrl(w, 'art'),
            };
        } catch (e) { return null; }
    }

    // 🏅 代碼換回正式名字：VN 解析到 [Achievement|表情|代碼|描述] 時先問這支，
    //    收藏冊與貼紙才會拿到好看的名字而不是 A1。問不到就讓呼叫端照原樣走。
    async function resolveAchvCode(code) {
        try {
            const c = String(code || '').trim();
            if (!_ACHV_CODE_RE.test(c)) return null;
            const id = await _getCurrentId();
            if (!id) return null;
            const worlds = await _get(K_WORLDS, []);
            const w = worlds.find(x => x && x.id === id);
            const hit = _achvCoded(w).find(x => x.code.toLowerCase() === c.toLowerCase());
            return hit ? { name: hit.name, desc: hit.how } : null;
        } catch (e) { return null; }
    }

    // ── 🧑‍💼 給 SN 32 樓白板的（os_sn_board deliverGate／takeBackGate／gateStatus）──
    async function receivePlan(p) {
        if (!p || !p.id || !p.seed || !p.seed.name) return { ok: false, why: '企劃書缺世界種子' };
        const list = await _get(K_PLANS, []);
        if (list.some(x => x && x.id === p.id)) return { ok: true };
        list.unshift(Object.assign({}, p, { at: Date.now() }));
        await _set(K_PLANS, list);
        return { ok: true };
    }
    async function takeBackPlan(id) {
        const list = await _get(K_PLANS, []);
        if (list.some(x => x && x.id === id)) { await _set(K_PLANS, list.filter(x => x && x.id !== id)); return { ok: true }; }
        const w = (await _get(K_WORLDS, [])).find(x => x && x.plan && x.plan.from === id);
        return w ? { ok: false, why: '愛麗絲已經把它展開成「' + w.name + '」了,收不回來(不要的話去世界門刪那個世界)' } : { ok: true };
    }
    async function planStatus(id) {
        if ((await _get(K_PLANS, [])).some(x => x && x.id === id)) return { state: 'inbox' };
        const w = (await _get(K_WORLDS, [])).find(x => x && x.plan && x.plan.from === id);
        return w ? { state: 'world', name: w.name } : { state: 'gone' };
    }
    async function usedNames() {
        const a = (await _get(K_WORLDS, [])).filter(w => w && !w.night).map(w => w.name);
        const b = (await _get(K_PLANS, [])).map(p => p && p.seed && p.seed.name);
        return Array.from(new Set(a.concat(b).filter(Boolean)));
    }

    // 🧑‍💼 給 SN 白板「收尾」那班：愛麗絲當場建世界用的那幾份說明書和讀法，原封不動借出去。
    //   10-29 定：世界門＝當下許願當場生、SN＝小機一階段一階段做、有人審；兩條要各自完整才比得出哪條好，SN 不能做一半丟給愛麗絲生。
    //   read 回 null＝這通沒寫成（世界檔案被切斷也算），白板那邊照「這班沒上成」處理。沒有風格庫就沒有 art/panel/theme（收尾跳過那兩樣）
    function snKit() {
        const S = win.OS_UI_STYLE || window.OS_UI_STYLE;
        const T = _themeKit();
        const look = !!(S && S.pick && S.build);
        return {
            world: { prompt: (seed, plan) => _worldPrompt(seed, '', plan),
                     read: (raw, seed) => { const t = _cleanModelOutput(_stripFences(raw)); return (t && !_worldCut(t)) ? _readWorld(t, seed) : null; } },
            achv: { prompt: (seed, text) => _achvPrompt(seed, text), read: raw => _readAchv(_extractJSON(raw)) },
            art: look ? () => { const a = S.pick(); return { styleId: a.styleId, layoutId: a.layoutId }; } : null,
            panel: look ? { prompt: (seed, text, art) => _panelPrompt(S, art, seed, text), read: (raw, art) => _readPanel(_stripFences(raw), art) } : null,
            theme: (look && T) ? { prompt: (seed, text, art) => _themePrompt(S, art, T, seed, text), read: raw => _pickTheme(_stripFences(raw), T) } : null,
            // 🎞 宣傳片：配樂候選（這個世界題材那份 BGM 清單）、奧瑞亞自己畫、把阿洛畫的縮小、存圖
            pv: { bgm: seed => _pvBgmChoices(seed || {}), draw: pvDraw, shrink: _pvShrink, save: pvImgSave },
            sections: _WORLD_SECTIONS,
        };
    }

    // 🌐 大廳世界門核心的環繞螢幕要的圖（lobby_stage.js 的 _orbLoad）：只給真的生出來的概念圖——
    //   題材備圖（_fbUrl，10-26 量過那幾張網址是 404）、重開就失效的 blob: 都不給；最近建的排前面
    async function orbitArts(max) {
        const worlds = await _get(K_WORLDS, []);
        return (Array.isArray(worlds) ? worlds : [])
            .filter(w => w && !w.night && typeof w.art === 'string' && w.art && !w.artFb && w.art.indexOf(_FB_BASE) !== 0 && w.art.indexOf('blob:') !== 0)
            .sort((a, b) => (b.ts || 0) - (a.ts || 0))
            .slice(0, max || 7)
            .map(w => ({ id: w.id, name: String(w.name || ''), art: w.art }));
    }

    win.OS_WORLDGATE = window.OS_WORLDGATE = { openBookMap, bookMapData: _bookMapData, pauseWorld: _pauseWorld, resumeWorld: _resume, pausedTrip: _pausedTrip, stallWhere, openStall, gateTab, receiveCard, takeBackCard, cardStatus, receivePlace, takeBackPlace, placeStatus, receiveBook, takeBackBook, bookStatus, bookList, bookText, openGate, closeGate, closeMeet: _closeMeet, getCurrentWorld, awayMark, noteWorldClock, timeFlow, setTimeFlow, TIME_FLOW, worldNames, travelers, castInfo, tripsInfo, pwaWorldLore, lineOpening, linePrologue, sendToStory, syncLine, getWorldPanel, getBattleAllies, getBattleHint, resolveAchvCode, syncTheme,
        planCodeNow, markEndingShown, chapterNow, fillPlanLinks, backfillPlan, planRecap, markPlanToured, leaveAfterChapter, chapterEnded, snKit,
        receivePlan, takeBackPlan, planStatus, usedNames, orbitArts, nightBooks, newNightBook, openNightBook,
        inviteNow, setInvitePick, inviteText, diveSeen, pvOf, pvSeen, pvImgGet,
        logOn, setLogOn, logWanted, logAddendum, logCommit, logView,   // 🎬 場記表（11-18）
        _divePrompt, _cardsBlock,   // 本機測試用（委託帶進開場）
        _foldTest: { ensure: _ensureFoldRegex, find: FOLD_RX_FIND, to: FOLD_RX_TO, name: FOLD_RX_NAME,
            texts: (w) => [_divePrompt(w, false), _divePrompt(w, true), _pausePrompt(w, null), _resumePrompt(w, null), _returnPrompt(w, null, [], null, 0)] } };   // 本機測試用（四則指令收成一行）
    console.log('[Worldgate③] 世界門面板就緒');
})();
