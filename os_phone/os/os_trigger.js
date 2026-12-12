// ============================================================
// os_trigger.js — 什麼時候自己動一下的共用規則（12-08）
// ------------------------------------------------------------
// 只管「現在該不該叫」：手動還是自動、綁哪些事、每天最多幾次、兩次至少隔多久、機率多少、上次什麼時候叫過。
// 不碰畫面、不叫模型、不排計時器；叫的那一通由各個功能自己寫，什麼時候來問交給 os_wake.js（一個計時器＋遊戲事件）。
// 瀏覽器和 node 都能用（同 os_npc_brain.js），測 tmp/trigger/trigger_test.cjs。
//
// 用法：
//   const T = OS_TRIGGER.define('raw_circle', { mode: 'manual', events: ['week'], perDay: 3, mins: 60, chance: 50 });
//   T.cfg() / T.setCfg({ mode: 'auto' })            設定（存在 localStorage aurelia_trigger_cfg::<id>，各自一把）
//   T.check('week') → { ok, why }                   自動模式下這件事要不要叫（會擲骰；沒中也算這次問過，照 missResets）
//   T.fired()                                       真的叫了就記一筆（手動按的也記，一起算每天上限和間隔）
//   T.status() → { today, max, nextAt }             給畫面顯示「今天叫了幾次、下次最早什麼時候」
//
//   OS_TRIGGER.get(id) / list()                     拿已經 define 過的那一份（設置「自喚醒」頁照這個讀）
//
// 一個東西一組的（12-12 從心跳、app 自己動搬來；設定存在那個東西自己身上，不在這裡存）：
//   OS_TRIGGER.every({ on, mins, chance }, 預設)   → { on, mins, chance }：多久一次、機率幾 %，亂填的退回預設
//   OS_TRIGGER.gapDue([上次…], 間隔毫秒, 現在)      → { due, at }：每一個「上次」都隔夠久才到點；at＝最晚那個＋間隔
//   OS_TRIGGER.roll(機率, 骰子)                     → 中了沒
//   OS_TRIGGER.tally(id)                            → { add(), today() }：只記叫了幾次（給畫面看，不擋）
//
// 用的：素顏企劃星圈 raw_circle、團員小事件 raw_pair、台詞包 raw_linepack（預留）；手機角色主動找你（os_heartbeat.js 的 dueOf）、
//   自己做的 app 定時醒來（os_app_tools.js 的 wakeCfg）用上面那組。什麼時候來問由 os_wake.js（OS_WAKE）統一排。
// ============================================================
(function (root, factory) {
    'use strict';
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.OS_TRIGGER = api;
    try { if (typeof window !== 'undefined') { window.OS_TRIGGER = api; if (window.parent && window.parent !== window) window.parent.OS_TRIGGER = api; } } catch (e) {}
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const KEY_CFG = 'aurelia_trigger_cfg::', KEY_LOG = 'aurelia_trigger_log::';
    const BASE = { mode: 'manual', events: [], perDay: 0, mins: 0, chance: 100, missResets: true };
    const num = (v, d, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
    // 一天從當地午夜算
    const dayOf = (ms) => { const d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

    // 存放：瀏覽器用 localStorage（寫入走 AUI.lsSet）；node 測試或拿不到時退回記憶體
    const mem = {};
    function ls() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } }
    function read(k) { const s = ls(); let v = null; try { v = s ? s.getItem(k) : mem[k]; } catch (e) {} if (v == null) v = mem[k]; try { return v ? JSON.parse(v) : null; } catch (e) { return null; } }
    function write(k, obj, label) {
        const v = JSON.stringify(obj);
        mem[k] = v;
        const s = ls();
        if (!s) return true;
        const A = (typeof window !== 'undefined' && (window.AUI || (window.parent && window.parent.AUI))) || null;
        if (A && A.lsSet) return A.lsSet(k, v, label || '自動觸發設定');
        try { s.setItem(k, v); return true; } catch (e) { return false; }
    }

    function clean(c, def) {
        c = Object.assign({}, def, c || {});
        return {
            mode: c.mode === 'auto' ? 'auto' : 'manual',
            events: Array.isArray(c.events) ? c.events.filter(x => typeof x === 'string') : [],
            perDay: Math.round(num(c.perDay, def.perDay, 0, 999)),
            mins: Math.round(num(c.mins, def.mins, 0, 7 * 1440)),
            chance: Math.round(num(c.chance, def.chance, 0, 100)),
            missResets: c.missResets !== false,
        };
    }

    // 純規則（不讀不寫存檔）：給一份設定、一份紀錄、現在幾點、哪件事、骰子，回該不該叫
    //   log＝{ times: [最近叫過的毫秒], asked: 最後一次問（沒中也算）的毫秒 }
    function decide(cfg, log, now, event, rand) {
        log = log || {};
        const times = Array.isArray(log.times) ? log.times : [];
        if (cfg.mode !== 'auto') return { ok: false, why: 'manual' };
        if (cfg.events.length && !cfg.events.includes(event)) return { ok: false, why: 'event' };
        const today = dayOf(now);
        if (cfg.perDay > 0 && times.filter(t => dayOf(t) === today).length >= cfg.perDay) return { ok: false, why: 'perDay' };
        const last = Math.max(times.length ? Math.max(...times) : 0, cfg.missResets ? (log.asked || 0) : 0);
        if (cfg.mins > 0 && last && now - last < cfg.mins * 60000) return { ok: false, why: 'cooldown' };
        if ((rand || Math.random)() * 100 >= cfg.chance) return { ok: false, why: 'chance' };
        return { ok: true, why: 'ok' };
    }

    // 一個東西一組「開關＋多久一次＋機率」的設定（心跳每間聊天室、app 每一個）：
    //   分鐘、機率照 parseInt 讀；分鐘不是正數、機率是負的或讀不出來＝用預設；機率最多 100
    function every(raw, def) {
        raw = raw || {}; def = def || {};
        const mins = parseInt(raw.mins, 10), chance = parseInt(raw.chance, 10);
        return {
            on: !!raw.on,
            mins: (isFinite(mins) && mins > 0) ? mins : def.mins,
            chance: (isFinite(chance) && chance >= 0) ? Math.min(100, chance) : def.chance,
        };
    }
    // 到點了沒：lasts 裡每一個時間點都要隔滿 gapMs（0／沒有的不算）；在未來的（預約推過去的）一律還沒到
    function gapDue(lasts, gapMs, now) {
        let m = 0;
        (lasts || []).forEach(t => { t = Number(t) || 0; if (t > m) m = t; });
        return { due: now - m >= gapMs, at: m + gapMs };
    }
    function roll(chance, rand) { return (rand || Math.random)() * 100 < chance; }

    // 只記次數（給畫面看「今天叫了幾次」，不擋）：跟 define 的 fired 同一把存檔，留 8 天
    function tally(id) {
        const kl = KEY_LOG + id;
        const get = () => { const l = read(kl) || {}; return { times: Array.isArray(l.times) ? l.times : [], asked: l.asked || 0 }; };
        return {
            add(now) { now = now || Date.now(); const l = get(); l.times = l.times.filter(t => t >= now - 8 * 86400000).concat(now); write(kl, l); },
            today(now) { const d = dayOf(now || Date.now()); return get().times.filter(t => dayOf(t) === d).length; },
            last() { const t = get().times; return t.length ? Math.max(...t) : 0; },
        };
    }

    const defs = {}, made = {};
    function define(id, def) {
        const d = clean(def, BASE);
        defs[id] = d;
        const kc = KEY_CFG + id, kl = KEY_LOG + id;
        const log = () => { const l = read(kl) || {}; return { times: Array.isArray(l.times) ? l.times : [], asked: l.asked || 0 }; };
        const T = {
            id,
            cfg() { return clean(read(kc), d); },
            setCfg(patch, label) { const c = clean(Object.assign(T.cfg(), patch || {}), d); return write(kc, c, label) ? c : null; },
            check(event, opt) {
                const now = (opt && opt.now) || Date.now();
                const l = log(), r = decide(T.cfg(), l, now, event, opt && opt.rand);
                if (r.why === 'chance' || r.ok) { l.asked = now; write(kl, l); }   // 擲過骰就算問過（沒中照樣要等間隔）
                return r;
            },
            fired(now) {
                now = now || Date.now();
                const l = log(), keepFrom = now - 8 * 86400000;
                l.times = l.times.filter(t => t >= keepFrom).concat(now);
                l.asked = now;
                write(kl, l);
            },
            status(now) {
                now = now || Date.now();
                const c = T.cfg(), l = log(), today = dayOf(now);
                const n = l.times.filter(t => dayOf(t) === today).length;
                const last = Math.max(l.times.length ? Math.max(...l.times) : 0, c.missResets ? l.asked : 0);
                return { today: n, max: c.perDay, nextAt: c.mins > 0 && last ? last + c.mins * 60000 : 0, lastAt: l.times.length ? Math.max(...l.times) : 0 };
            },
        };
        made[id] = T;
        return T;
    }

    return { define, decide, dayOf, BASE, every, gapDue, roll, tally,
        get: (id) => made[id] || null, list: () => Object.keys(made) };
});
