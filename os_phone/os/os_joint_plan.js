// ----------------------------------------------------------------
// [檔案] os_joint_plan.js
// 路徑：scripts/os_phone/os/os_joint_plan.js
// 職責：共同行程——「誰和誰、哪段時間、一起在哪、做什麼」只記一筆，地圖、房間、後院都讀同一筆。
//
//   為什麼要有：各畫面原本各算各的位置（地圖照排程抽、後院照牧場存檔放寵物），
//   同一個角色或寵物會同時出現在兩個地方。這裡只管「決定存哪裡、誰讀得到」，
//   不畫任何東西、不叫模型、不開計時器；怎麼走、怎麼演由各畫面自己來。
//
//   參與者一律用帶種類前綴的字串當身分：
//     npc:<地圖上的角色名>        地圖排程的角色（schedule_engine 用名字當鍵）
//     pet:ranch:<誰家>:<種類>     牧場的寵物（誰家＝me／做客的 slot）
//   沒有明確綁定的不要湊成同一個（名字、品種、畫面節點都不當唯一身分）。
//
//   範圍 scope＝世界 id｜聊天 id：換聊天、換世界、預覽別的世界都讀不到這一筆。
//   存檔：app_data `joint_plan`/`plans`，一段聊天一筆（不升 DB 版本）；記憶體留一份給同步查詢用。
//
//   時間：每筆行程自己記用哪個時鐘（clock：story＝地圖的故事時間、real＝真實時間），
//   start 含、end 不含，存毫秒；查的人沒給時間就照那筆自己的時鐘算現在。
//
//   寫入只在「事件發生」時（commit／offer／cancel／revoke／sweep）；at／list 是純讀，
//   畫面重畫幾次都不會改到資料、不會重抽、不會重複結算。
//
//   硬條件 guard：各玩法登記「這個參與者現在不可能去」的判斷（劇情已寫明人在別處、狗離家了）。
//   有人被擋＝整組都不成立（不會人去了狗沒去）；sweep 把這種行程正式取消，之後不會復活。
//
//   決策入口 offer：有得選的事件走這裡，選一次、記一次；同一事件同一版不問第二次，
//   回來的答案先核對範圍、版本、有沒有被撤回才生效。挑選的函式由呼叫的人給（固定答案、本機權重、
//   之後的決策模型都是同一個入口）。
// ----------------------------------------------------------------
(function () {
    const win = window.parent || window;

    const APP = 'joint_plan', KEY = 'plans';
    const KEEP_MS = 7 * 24 * 3600 * 1000;   // 結束或取消後留幾天（還原、對帳用），再久就清掉
    const OLD_MS = 90 * 24 * 3600 * 1000;
    const MAX_PLANS = 200;
    const KEEP_ID = 'keep';                 // 選項「照原本的安排」

    // 記憶體那一份：只放目前這段聊天的
    let mem = { cid: null, plans: [], events: {}, latest: {}, ready: false };
    let loading = null;
    let queue = Promise.resolve();
    const listeners = [];
    const guards = [];            // [{ prefix, fn(id, time, plan) → 擋下的原因 | 假值 }]
    const facts = {};             // 這次開著期間各玩法回報的硬狀態（不存檔）：facts[id] = { away: true }

    // ── 範圍、時間 ────────────────────────────────────────
    function chatId() {
        try {
            const A = win.OS_AVS_ADAPTER;
            const id = A && A.getCurrentChatId && A.getCurrentChatId();
            if (id) return String(id);
            const ctx = win.SillyTavern && win.SillyTavern.getContext && win.SillyTavern.getContext();
            return ctx && ctx.chatId ? String(ctx.chatId) : '';
        } catch (e) { return ''; }
    }
    function worldId() {
        try {
            const W = win.WORLD_RUNTIME;
            return W && W.getCurrentWorldId ? String(W.getCurrentWorldId() || '') : '';
        } catch (e) { return ''; }
    }
    function scope() { return worldId() + '|' + chatId(); }

    function nowOf(clock) {
        if (clock !== 'real') {
            try { const S = win.SCHEDULE_ENGINE; if (S && S.now) return S.now(); } catch (e) {}
        }
        return new Date();
    }
    function ms(t) {
        if (t == null) return NaN;
        if (typeof t === 'number') return t;
        if (t instanceof Date) return t.getTime();
        return new Date(t).getTime();
    }

    // ── 讀檔 ──────────────────────────────────────────────
    function blank(cid) { return { cid: cid, plans: [], events: {}, latest: {}, ready: false }; }

    function ready() {
        const cid = chatId();
        if (mem.cid === cid && mem.ready) return Promise.resolve(true);
        if (loading && loading.cid === cid) return loading.p;
        const next = blank(cid);
        mem = next;
        const p = (async () => {
            let raw = null;
            try {
                const DB = win.OS_DB;
                if (DB && DB.getAppData) raw = await DB.getAppData(APP, KEY, cid || undefined);
            } catch (e) { console.warn('[JointPlan] 讀檔失敗，當作沒有行程:', e); }
            if (mem !== next) return false;          // 讀到一半又換聊天了，這份不要
            if (raw && Array.isArray(raw.plans)) next.plans = raw.plans.filter(okShape);
            if (raw && raw.events && typeof raw.events === 'object') next.events = raw.events;
            if (raw && raw.latest && typeof raw.latest === 'object') next.latest = raw.latest;
            next.ready = true;
            emit('load');
            return true;
        })();
        loading = { cid: cid, p: p };
        return p;
    }
    // 同步查詢走這個：聊天換了就先讓出空的，背景去讀，讀好通知一次
    function current() {
        if (mem.cid !== chatId()) ready();
        else if (!mem.ready && !loading) ready();
        return mem;
    }

    function okShape(p) {
        return !!(p && p.id && p.scope != null && Array.isArray(p.participants) && p.participants.length
            && isFinite(p.start) && isFinite(p.end) && p.end > p.start && p.location_id);
    }

    function persist() {
        const m = mem;
        if (!m.ready) return Promise.resolve(false);
        const data = { v: 1, plans: m.plans, events: m.events, latest: m.latest };
        return (async () => {
            try {
                const DB = win.OS_DB;
                if (!DB || !DB.saveAppData) return false;
                await DB.saveAppData(APP, KEY, JSON.parse(JSON.stringify(data)), m.cid || undefined);
                return true;
            } catch (e) { console.warn('[JointPlan] 存檔失敗（這次開著期間仍然有效）:', e); return false; }
        })();
    }

    // 寫入排隊：先等讀檔，再一筆一筆改，免得兩個畫面同時寫互相蓋掉
    function write(fn) {
        const run = queue.then(async () => {
            for (let i = 0; i < 3 && !(mem.ready && mem.cid === chatId()); i++) await ready();   // 讀到一半換聊天就再等新的那份
            if (!mem.ready) return undefined;
            const out = fn(mem);
            if (out && out.changed) { prune(mem); await persist(); emit(out.why || 'change'); }
            return out ? out.result : undefined;
        });
        queue = run.catch(e => { console.error('[JointPlan] 寫入出錯:', e); });
        return run;
    }

    function prune(m) {
        const real = Date.now();
        m.plans = m.plans.filter(p => {
            const doneAt = p.state === 'cancelled' ? (p.cancelled && p.cancelled.at) || p.createdAt : p.endedSeenAt;
            if (doneAt && real - doneAt > KEEP_MS) return false;
            // 故事時鐘的行程不知道「真實上」何時算結束：記了很久的一律清（故事裡早就過了，或那條線不玩了）
            return real - (p.createdAt || 0) < OLD_MS;
        });
        if (m.plans.length > MAX_PLANS) m.plans = m.plans.slice(m.plans.length - MAX_PLANS);
        Object.keys(m.events).forEach(k => { if (real - (m.events[k].at || 0) > KEEP_MS) delete m.events[k]; });
    }

    function emit(why) {
        listeners.slice().forEach(fn => { try { fn(why); } catch (e) { console.error('[JointPlan] 通知出錯:', e); } });
    }

    // ── 硬條件 ────────────────────────────────────────────
    function blockedBy(id, time, plan) {
        const f = facts[id];
        if (f && f.away) return 'away';
        for (const g of guards) {
            if (String(id).indexOf(g.prefix) !== 0) continue;
            let why = null;
            try { why = g.fn(id, time, plan); } catch (e) { why = null; }
            if (why) return String(why);
        }
        return '';
    }
    function groupBlock(plan, time) {
        for (const id of plan.participants) {
            const why = blockedBy(id, time, plan);
            if (why) return { id: id, why: why };
        }
        return null;
    }

    // ── 查（純讀）─────────────────────────────────────────
    function covers(p, t) { return p.state === 'active' && p.start <= t && t < p.end; }

    function view(p) {
        return {
            id: p.id, source: p.source, revision: p.revision, participants: p.participants.slice(),
            start: p.start, end: p.end, clock: p.clock, intent: p.intent, location_id: p.location_id,
            label: p.label || '', names: Object.assign({}, p.names || {}), decision: p.decision || ''
        };
    }

    // 這個參與者現在有沒有共同行程；有就回那一筆（整組都去得成才算）
    function at(id, time) {
        const m = current();
        if (!m.ready || !id) return null;
        const sc = scope();
        for (let i = m.plans.length - 1; i >= 0; i--) {
            const p = m.plans[i];
            if (p.scope !== sc || p.participants.indexOf(id) < 0) continue;
            const when = time ? new Date(ms(time)) : nowOf(p.clock);
            if (!covers(p, when.getTime())) continue;
            if (groupBlock(p, when)) continue;
            return view(p);
        }
        return null;
    }

    // 現在成立的全部行程（給「這個地點有誰」那種查詢合併名單用）
    function list(time) {
        const m = current();
        if (!m.ready) return [];
        const sc = scope(), out = [];
        m.plans.forEach(p => {
            if (p.scope !== sc) return;
            const when = time ? new Date(ms(time)) : nowOf(p.clock);
            if (!covers(p, when.getTime()) || groupBlock(p, when)) return;
            out.push(view(p));
        });
        return out;
    }

    // ── 寫 ────────────────────────────────────────────────
    function overlap(a, b) { return a.start < b.end && b.start < a.end; }

    function checkNew(m, plan) {
        if (!plan.participants.length) return 'no_participants';
        if (!(plan.end > plan.start)) return 'bad_time';
        if (!plan.location_id) return 'no_location';
        const lat = m.latest[plan.scope + '|' + plan.source];
        if (lat && (lat.revoked || lat.rev > plan.revision)) return 'stale';
        for (const o of m.plans) {
            if (o.state !== 'active' || o.scope !== plan.scope || o.source === plan.source || !overlap(o, plan)) continue;
            if (o.participants.some(id => plan.participants.indexOf(id) >= 0)) return 'busy';
        }
        const hit = groupBlock(plan, new Date(plan.start));
        if (hit) return 'blocked:' + hit.why;
        return '';
    }

    function norm(input) {
        const start = ms(input.start), end = ms(input.end);
        const ids = Array.from(new Set((input.participants || []).map(String).filter(Boolean)));
        return {
            id: 'jp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),
            scope: scope(),
            source: String(input.source || ''),
            revision: Number(input.revision) || 1,
            participants: ids,
            start: start, end: end,
            clock: input.clock === 'real' ? 'real' : 'story',
            intent: String(input.intent || ''),
            location_id: String(input.location_id || ''),
            label: input.label ? String(input.label).slice(0, 40) : '',
            names: input.names && typeof input.names === 'object' ? input.names : {},
            decision: String(input.decision || 'fixed'),
            state: 'active',
            createdAt: Date.now()
        };
    }

    function cancelIn(m, pick, why) {
        let n = 0;
        m.plans.forEach(p => {
            if (p.state !== 'active' || !pick(p)) return;
            p.state = 'cancelled';
            p.cancelled = { why: String(why || ''), at: Date.now() };
            n++;
        });
        return n;
    }

    // 直接登記一筆已經講定的共同行程（劇情寫明的約定、測試用的固定資料）
    function commit(input) {
        return write(m => {
            const plan = norm(input || {});
            if (!plan.source) return { result: { ok: false, why: 'no_source' } };
            const why = checkNew(m, plan);
            if (why) return { result: { ok: false, why: why } };
            const key = plan.scope + '|' + plan.source;
            // 同一件事出了新版：舊版那筆作廢，換成這筆
            const dropped = cancelIn(m, p => p.scope === plan.scope && p.source === plan.source, 'superseded');
            m.latest[key] = { rev: plan.revision };
            m.plans.push(plan);
            return { changed: true, why: 'commit', result: { ok: true, plan: view(plan), replaced: dropped } };
        });
    }

    // 取消：整組一起（給 id 就那一筆，給 source 就那件事的全部）
    function cancel(ref, why) {
        return write(m => {
            const sc = scope();
            const n = cancelIn(m, p => p.scope === sc && (p.id === ref || p.source === ref), why || 'cancel');
            return { changed: n > 0, why: 'cancel', result: n };
        });
    }

    // 撤回一件事（來源那一章被改寫、被刪）：行程取消，而且之後舊版的答案回來也不算
    function revoke(source, why) {
        return write(m => {
            const sc = scope(), key = sc + '|' + String(source);
            const n = cancelIn(m, p => p.scope === sc && p.source === String(source), why || 'revoked');
            const old = m.latest[key] || { rev: 0 };
            m.latest[key] = { rev: old.rev, revoked: true };
            return { changed: true, why: 'revoke', result: n };
        });
    }

    // 有人被硬條件擋住的行程，正式取消（劇情把人帶走、狗離家之後叫一次）
    function sweep(time) {
        return write(m => {
            const sc = scope();
            let n = 0;
            m.plans.forEach(p => {
                if (p.state !== 'active' || p.scope !== sc) return;
                const when = time ? new Date(ms(time)) : nowOf(p.clock);
                const t = when.getTime();
                if (t >= p.end) { if (!p.endedSeenAt) { p.endedSeenAt = Date.now(); n++; } return; }
                if (t < p.start) return;
                const hit = groupBlock(p, when);
                if (!hit) return;
                p.state = 'cancelled';
                p.cancelled = { why: 'conflict:' + hit.why, by: hit.id, at: Date.now() };
                n++;
            });
            return { changed: n > 0, why: 'sweep', result: n };
        });
    }

    // ── 決策入口 ──────────────────────────────────────────
    // ev = { source, revision, participants, start, end, clock, names,
    //        options: [{ id, intent, location_id, label, s? }] }   「照原本的安排」不用列，永遠可以選
    // opts.choose(ev, options) → 選項 id（可以是 Promise）；不給＝照原本的安排
    // 回 { ok, choice, plan?, why?, again? }；again＝這件事這一版已經處理過，直接回上次的結果
    function eventKey(ev, sc) {
        return [sc, ev.source, Number(ev.revision) || 1, ms(ev.start), ms(ev.end),
            (ev.participants || []).map(String).sort().join(',')].join('|');
    }

    async function offer(ev, opts) {
        ev = ev || {}; opts = opts || {};
        await ready();
        const sc = scope(), key = eventKey(ev, sc);
        if (!ev.source) return { ok: false, why: 'no_source' };

        // 先佔位：同一件事從兩個畫面同時送來，第二個拿到的是「已經在處理」
        const claimed = await write(m => {
            const had = m.events[key];
            if (had) return { result: { again: true, rec: had } };
            const lat = m.latest[sc + '|' + ev.source];
            if (lat && (lat.revoked || lat.rev > (Number(ev.revision) || 1))) return { result: { stale: true } };
            m.events[key] = { state: 'pending', at: Date.now() };
            m.latest[sc + '|' + ev.source] = { rev: Number(ev.revision) || 1 };
            return { changed: true, why: 'offer', result: { fresh: true } };
        });
        if (claimed.stale) return { ok: false, why: 'stale' };
        if (claimed.again) return { ok: claimed.rec.state === 'done' && !!claimed.rec.plan, choice: claimed.rec.choice || '', why: claimed.rec.why || claimed.rec.state, again: true };

        const options = (ev.options || []).filter(o => o && o.id && o.id !== KEEP_ID);
        let choice = KEEP_ID, failed = '';
        if (typeof opts.choose === 'function') {
            try { choice = String((await opts.choose(ev, options.concat([{ id: KEEP_ID }]))) || KEEP_ID); }
            catch (e) { failed = 'choose_failed'; choice = KEEP_ID; }
        }

        // 答案回來：範圍換了、這件事出了新版或被撤回 → 不算數
        return write(m => {
            const rec = m.events[key] || (m.events[key] = { at: Date.now() });
            const done = (res) => { rec.state = 'done'; rec.choice = res.choice; rec.why = res.why || ''; rec.plan = res.plan ? res.plan.id : ''; return { changed: true, why: 'decide', result: res }; };
            if (scope() !== sc) return done({ ok: false, choice: KEEP_ID, why: 'scope_changed' });
            const lat = m.latest[sc + '|' + ev.source];
            if (lat && (lat.revoked || lat.rev > (Number(ev.revision) || 1))) return done({ ok: false, choice: KEEP_ID, why: 'stale' });
            cancelIn(m, p => p.scope === sc && p.source === String(ev.source) && p.revision < (Number(ev.revision) || 1), 'superseded');
            if (failed) return done({ ok: false, choice: KEEP_ID, why: failed });
            if (choice === KEEP_ID) return done({ ok: true, choice: KEEP_ID });
            const opt = options.find(o => o.id === choice);
            if (!opt) return done({ ok: false, choice: KEEP_ID, why: 'bad_choice' });
            const plan = norm({
                source: ev.source, revision: ev.revision, participants: ev.participants, start: ev.start, end: ev.end,
                clock: ev.clock, names: ev.names, intent: opt.intent, location_id: opt.location_id, label: opt.label,
                decision: opts.decision || 'picked'
            });
            const why = checkNew(m, plan);
            if (why) return done({ ok: false, choice: KEEP_ID, why: why });
            cancelIn(m, p => p.scope === plan.scope && p.source === plan.source, 'superseded');
            m.plans.push(plan);
            return done({ ok: true, choice: choice, plan: view(plan) });
        });
    }

    // ── 各玩法接進來的地方 ────────────────────────────────
    function guard(prefix, fn) {
        if (!prefix || typeof fn !== 'function') return function () {};
        const g = { prefix: String(prefix), fn: fn };
        guards.push(g);
        return function () { const i = guards.indexOf(g); if (i >= 0) guards.splice(i, 1); };
    }
    // 回報一個參與者的硬狀態（目前只有 away：不在、哪都去不了）。狀態變了會通知重畫。
    function setFact(id, patch) {
        if (!id || !patch) return;
        const old = facts[id] || {}, next = Object.assign({}, old, patch);
        if (!!old.away === !!next.away) { facts[id] = next; return; }
        facts[id] = next;
        emit('fact');
    }
    function onChange(fn) {
        if (typeof fn !== 'function') return function () {};
        listeners.push(fn);
        return function () { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
    }

    const api = {
        KEEP: KEEP_ID,
        ready, scope, at, list,
        commit, cancel, revoke, sweep, offer,
        guard, setFact, onChange,
        npcId: function (name) { let s = String(name == null ? '' : name).trim(); try { s = s.normalize('NFC'); } catch (e) {} return 'npc:' + s; },
        petId: function (home, kind) { return 'pet:ranch:' + String(home || 'me') + ':' + String(kind || ''); },
        // 測試、除錯用：看現在這段聊天記了什麼（含已取消的）
        _dump: function () { return JSON.parse(JSON.stringify({ cid: mem.cid, ready: mem.ready, plans: mem.plans, events: mem.events, latest: mem.latest, listeners: listeners.length, guards: guards.length })); }
    };

    win.OS_JOINT_PLAN = api;
    if (win !== window) window.OS_JOINT_PLAN = api;
})();
