// ----------------------------------------------------------------
// [檔案] os_char_shelf.js
// 職責：角色中心左邊那排「角色卡 → 這張卡的角色」的資料。只認人出自哪張卡，不碰畫面、不讀圖。
// 暴露：window.OS_CHAR_SHELF = { load, settle, places, norm }
//   圖庫每張圖記的是「哪條聊天」（網頁版＝哪條故事線），沒有記角色卡，這裡把聊天對回卡：
//     酒館：①現在開著的這條 ②大總結索引記的卡名 ③聊天檔名的開頭（酒館預設「卡名 - 日期」）
//           ④還認不出的（改過檔名）→ settle() 去問酒館每張卡有哪些聊天檔，問過的記著，這次開著期間不再問
//     網頁版：故事索引 vn_story_index 的 worldId → 哪一本書
//   都對不上的（聊天刪了、沒踏進故事時畫的）歸「其他」。
//   同一張卡的好幾條聊天合在一起、同名只列一次：現在這條聊天的優先，再來是最近的。
//   🚨 一個人一定帶著 world（他那一筆圖在哪條聊天底下）：讀寫他的圖都要用它，用「現在這條聊天」會寫到別人那裡。
// 排在 os_char_gallery.js 前面。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const OTHER = 'other';
    const Cache = () => win.VN_Cache || window.VN_Cache;
    const DB = () => win.OS_DB || window.OS_DB;
    // 跟 VN_Cache.deleteByWorld、OS_CHAT_TIDY 同一種：只留檔名、去副檔名、空白換底線
    const norm = w => !w ? '' : String(w).split(/[\\/]/).pop().replace(/\.jsonl?$/i, '').trim().replace(/\s+/g, '_');
    const pwa = () => { try { return !!(win.OS_API && win.OS_API.isStandalone && win.OS_API.isStandalone()); } catch (e) { return false; } };
    const stCtx = () => { try { return (win.SillyTavern && win.SillyTavern.getContext && win.SillyTavern.getContext()) || null; } catch (e) { return null; } };
    const face = avatar => '/thumbnail?type=avatar&file=' + encodeURIComponent(avatar);
    const stChars = ctx => ((ctx && ctx.characters) || []).filter(c => c && c.avatar);

    const _asked = new Map();     // 問過酒館的：聊天（正規化）→ 卡的 avatar
    const _askedCards = new Set();

    // 回一支函式：聊天 → { id, name, face }；認不出回 null
    async function ownerFn() {
        if (pwa()) {
            let idx = {};
            try { idx = JSON.parse(localStorage.getItem('vn_story_index') || '{}') || {}; } catch (e) {}
            const books = Object.values(win.AURELIA_WORLDS || window.AURELIA_WORLDS || {}).concat(win.AURELIA_CUSTOM_WORLDS || window.AURELIA_CUSTOM_WORLDS || []);
            return w => {
                const m = idx[w];
                if (!m) return null;
                const b = books.find(x => x && x.id === m.worldId);
                return b ? { id: 'b:' + b.id, name: b.title || b.name || '未命名', face: b.cover || '' } : { id: 's:' + w, name: m.title || '自由劇情', face: '' };
            };
        }
        const ctx = stCtx(), chars = stChars(ctx), cur = norm(ctx && ctx.chatId);
        const now = (ctx && !ctx.groupId && ctx.characterId != null) ? (ctx.characters || [])[ctx.characterId] : null;
        const byName = new Map();
        chars.forEach(c => { const k = norm(c.name); if (k && !byName.has(k)) byName.set(k, c); });
        const heads = Array.from(byName.keys()).sort((a, b) => b.length - a.length);   // 名字長的先比：「小明明」的聊天不會算到「小明」頭上
        const noted = new Map();
        try { (await DB().getAllLobbySummaryIndex()).forEach(r => { const k = norm(r.chatId); if (k && r.cardName && !noted.has(k)) noted.set(k, norm(r.cardName)); }); } catch (e) {}
        const card = c => c ? { id: 'c:' + c.avatar, name: c.name || c.avatar, face: face(c.avatar) } : null;
        return w => {
            const k = norm(w);
            if (!k) return null;
            if (k === cur && now) return card(now);
            if (_asked.has(k)) return card(chars.find(c => c.avatar === _asked.get(k)));
            if (noted.has(k) && byName.has(noted.get(k))) return card(byName.get(noted.get(k)));
            const h = heads.find(n => k.indexOf(n + '_-_') === 0);
            return h ? card(byName.get(h)) : null;
        };
    }

    /**
     * @param {(name:string)=>string[]} keysOf 同一個人的幾種寫法各給一把鑰匙，有一把一樣就算同一個人
     * @returns {{ cards: [{ id, name, face, here, last, people:[{ name, world, last }] }], unsure:boolean }}
     *   cardOf(聊天)＝那條聊天算在哪張卡；person 另外帶 store、key＝他那一筆圖的鑰匙
     *   here＝現在開著的這張卡；unsure＝還有聊天認不出是哪張卡（可以叫 settle 再 load 一次）
     */
    async function load(keysOf) {
        const C = Cache(), out = { cards: [], unsure: false, cardOf: null };
        if (!C || !C.getAllMeta) return out;
        const cur = C.getCurrentWorld(), own = await ownerFn(), cards = new Map(), owners = new Map();
        const cardOf = (o) => {
            let c = cards.get(o.id);
            if (!c) cards.set(o.id, c = { id: o.id, name: o.name, face: o.face || '', here: false, last: 0, people: [], keys: new Map() });
            return c;
        };
        const ownerOf = (w) => {
            if (!owners.has(w)) {
                const o = own(w);
                if (!o && w && w !== 'lobby_default' && w !== '__lobby__') out.unsure = true;
                owners.set(w, o || { id: OTHER, name: '其他', face: '' });
            }
            return owners.get(w);
        };
        // 現在這張卡一定在，還沒有人也在（新開的故事）
        const here = cardOf(ownerOf(cur)); here.here = here.id !== OTHER;
        const rows = [];
        for (const store of ['avatar_cache', 'sprite_cache']) {
            let all = [];
            try { all = await C.getAllMeta(store, { partial: true }); } catch (e) {}
            all.forEach(e => {
                const name = String(C.bareKeyOf(e) || '').trim();
                if (name) rows.push({ name, world: C.worldOf(e) || '', last: e.lastUsed || e.createdAt || 0, store, key: e.key });
            });
        }
        rows.sort((a, b) => ((b.world === cur) - (a.world === cur)) || (b.last - a.last));
        rows.forEach(r => add(cardOf(ownerOf(r.world)), r, keysOf));
        out.cards = Array.from(cards.values()).filter(c => c.people.length || c.here)
            .sort((a, b) => (b.here - a.here) || ((a.id === OTHER) - (b.id === OTHER)) || (b.last - a.last));
        out.unsure = out.unsure && !pwa();
        // 這條聊天算在哪張卡：清單裡沒有就補進去（新開的故事、從大廳開的那位還沒有圖）
        out.cardOf = (w) => { const c = cardOf(ownerOf(w)); if (out.cards.indexOf(c) < 0) out.cards.push(c); return c; };
        return out;
    }
    // 放一個人進卡裡；已經有同一個人就不放，回放著的那一筆
    function add(card, person, keysOf) {
        const ks = keysOf(person.name), old = find(card, ks);
        if (old) return old;
        card.people.push(person);
        ks.forEach(k => card.keys.set(k, person));
        if ((person.last || 0) > card.last) card.last = person.last;
        return person;
    }
    function find(card, keys) { for (const k of keys) { const p = card.keys.get(k); if (p) return p; } return null; }

    // 改過檔名的聊天：問酒館每張卡有哪些聊天檔（simple＝只回檔名，不讀內容）。回 true＝有問到新的，值得再 load 一次
    async function settle(alive) {
        const ctx = stCtx();
        if (pwa() || !ctx || typeof ctx.getRequestHeaders !== 'function') return false;
        let got = false;
        for (const c of stChars(ctx)) {
            if (_askedCards.has(c.avatar)) continue;
            if (alive && !alive()) return got;
            let rows = null;
            try {
                const r = await fetch('/api/characters/chats', { method: 'POST', headers: ctx.getRequestHeaders(), body: JSON.stringify({ avatar_url: c.avatar, simple: true }) });
                if (r.ok) rows = await r.json();
            } catch (e) {}
            if (rows && rows.error) rows = [];   // 這張卡還沒有聊天資料夾
            if (!Array.isArray(rows)) continue;
            _askedCards.add(c.avatar);
            rows.forEach(x => { const k = norm(x && (x.file_name || x.file_id)); if (k && !_asked.has(k)) { _asked.set(k, c.avatar); got = true; } });
        }
        return got;
    }

    // 現在這條聊天裡，誰是在哪個世界出場的（世界門走過好幾趟的人會全混在一起）。
    //   回 { here:現在在哪, order:[地方…], of:名字鑰匙→地方 }；沒走過世界門回 null。''＝原本的世界
    async function places(keysOf) {
        const G = win.OS_WORLDGATE || window.OS_WORLDGATE;
        if (!G || typeof G.castInfo !== 'function') return null;
        try {
            const ci = await G.castInfo();
            if (!ci || !ci.visited || !ci.visited.length) return null;
            const w = G.getCurrentWorld ? await G.getCurrentWorld() : null, here = (w && w.name) || '';
            const of = new Map();
            Object.keys(ci.places).forEach(n => {
                const ps = ci.places[n] || [];
                const p = ps.indexOf(here) >= 0 ? here : ps.indexOf('') >= 0 ? '' : ps[ps.length - 1];
                keysOf(n).forEach(k => { if (!of.has(k)) of.set(k, p); });
            });
            return { here, order: [here].concat([''], ci.visited.map(v => v.name).reverse()).filter((p, i, a) => a.indexOf(p) === i), of };
        } catch (e) { return null; }
    }

    win.OS_CHAR_SHELF = { load, settle, places, add, find, norm, OTHER };
    if (win !== window) window.OS_CHAR_SHELF = win.OS_CHAR_SHELF;
})();
