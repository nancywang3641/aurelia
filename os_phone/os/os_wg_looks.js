// ----------------------------------------------------------------
// [檔案] os_wg_looks.js（🧜 進出視差世界時，同行的人換上那個世界的樣子）
//   為什麼要有：劇情的立繪、頭像一個名字只存一張，存在就不重畫。旅人在大廳聊過天，那張便服的圖就佔了位子，
//   進到別的世界 AI 照那個世界的身體和衣服寫了 [Avatar|…]，程式看到已經有圖，還是拿大廳那張。
//   做法：人跨過門的那一刻，把他現在這張收起來，再把他在那一邊的那張放回來。沒有那一邊的（第一次去）就空著，劇情寫了 [Avatar|…] 照它畫新的。
//     回奧瑞亞 → 大廳那張放回來；再進同一個世界 → 上次在那裡的那張放回來，不用重畫。
//   管誰：這一趟同行的旅人、從奧瑞亞帶的熟人、主角。那個世界自己的人不動。
//   收在哪：同一個圖片庫，鑰匙換成 wgstow| 開頭（圖庫清單 VN_Cache.getAllMeta 會跳過，不會跑進相簿和角色中心）。
//   她自己放的圖（圖鑑上傳、世界書素材、網址庫）本來就排在生成的前面，這裡不碰，進到哪個世界都是那張。
// 對外：OS_WG_LOOKS.sync({ chat, world, people, entering })／homeUrl(名字)／homeLooks([名字])／drop([世界編號])
// 誰叫它：os_worldgate.js 的 _syncLooks（進出世界、換聊天室、每輪確認）；homeUrl＝劇情舞台在新的還沒畫好時墊著用
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const APP = 'worldgate', KEY = 'looks_at', HOME = '@home';
    const STORES = ['avatar_cache', 'sprite_cache'];
    const db = () => win.OS_DB || window.OS_DB, VC = () => win.VN_Cache || window.VN_Cache, VN = () => win.VN_Core || window.VN_Core;
    const fold = s => { const Z = win.OS_ZH || window.OS_ZH; return String((Z && typeof Z.key === 'function') ? Z.key(String(s)) : s).replace(/[·・•_\s]/g, ''); };
    const stowKey = (bucket, scope, name) => ['wgstow', bucket, scope.replace(/::/g, ':'), name].join('|');

    let _home = null;   // 人在世界裡的時候：{ scope, names }；homeUrl 靠它知道去哪找大廳那張
    let _q = Promise.resolve();
    // 一次跑一個：進門、每輪確認、換聊天室可能同時叫
    function sync(o) { const job = _q.then(() => run(o)); _q = job.catch(() => {}); return job; }

    async function move(C, from, to, store) {
        const rec = await C.getRaw(store, from);
        if (!rec) return false;
        if (!await C.setRaw(store, to, rec)) return false;   // 沒存進去就留在原地，不准變成兩邊都沒有
        await C.deleteRaw(store, from);
        return true;
    }
    function forget(names) {
        const V = VN(); if (!V) return;
        names.forEach(n => ['_avatarMemCache', '_faceMemCache', 'avatars', '_avatarInflight'].forEach(k => { try { if (V[k]) delete V[k][n]; } catch (e) {} }));
    }

    // o.chat＝這段聊天；o.world＝現在在哪個世界（空＝奧瑞亞）；o.people＝[{ name, hall }]（hall＝大廳那張的外觀詞）；o.entering＝正要跨過門
    async function run(o) {
        const C = VC(), D = db();
        if (!C || !C.getRaw || !D || !o || !o.chat) return false;
        const st = (await D.getAppData(APP, KEY, o.chat)) || null;
        const to = o.world || HOME, at = st ? st.at : HOME;
        const scope = String(C.getCurrentWorld() || ''), V = VN();
        const sp = V && V.sidePlay ? V.sidePlay() : null;
        if (sp && sp.id === scope) return false;      // 網頁版正在演小劇場：這時問到的圖庫是小劇場那一格，等回到故事再對
        _home = to === HOME ? null : { scope, names: o.people.map(p => p.name) };
        if (at === to) return false;
        const names = Array.from(new Set((o.people || []).map(p => p.name).concat((st && st.names) || []).filter(Boolean)));
        const want = new Map(names.map(n => [fold(n), n]));
        // 人早就在世界裡、這支才第一次跑（更新前進門的那一趟）：還穿著大廳那張的才收，已經是那個世界樣子的留著
        const late = !st && !o.entering;
        const hallOf = n => String(((o.people || []).find(p => fold(p.name) === fold(n)) || {}).hall || '');
        const busy = [], stay = new Set();
        if (late) for (const name of await C.keys('avatar_cache')) {
            const hall = hallOf(name), rec = (want.has(fold(name)) && hall) ? await C.getRaw('avatar_cache', C.scopedKey(scope, name)) : null;
            if (!rec || String(rec.prompt || '') !== hall) stay.add(name);
        }
        for (const store of STORES) {
            for (const name of await C.keys(store)) {            // 劇情寫的名字繁簡、間隔號可能不一樣：照折過的字認
                if (!want.has(fold(name)) || stay.has(name) || (late && !hallOf(name))) continue;
                await move(C, C.scopedKey(scope, name), stowKey(at, scope, name), store);
                want.set(fold(name), name);
            }
            if (late) continue;
            for (const name of new Set(names.concat(Array.from(want.values())))) await move(C, stowKey(to, scope, name), C.scopedKey(scope, name), store);
        }
        const all = Array.from(new Set(names.concat(Array.from(want.values()))));
        // 大廳那張還在畫就進門了：畫好會寫進這一邊的位子，寫完再補收一次
        all.forEach(n => { const job = V && V._avatarInflight && V._avatarInflight[n]; if (job && job.then) busy.push([n, job, String((V.avatars || {})[n] || '')]); });
        forget(all);
        await D.saveAppData(APP, KEY, { at: to, names: to === HOME ? [] : all }, o.chat);
        busy.forEach(([n, job, words]) => job.then(() => sweep(C, scope, at, n, words), () => {}));
        console.log('[世界門] 同行的人換上' + (to === HOME ? '奧瑞亞' : '那個世界') + '的樣子：' + all.join('、'));
        return true;
    }
    async function sweep(C, scope, at, name, words) {
        const cur = C.scopedKey(scope, name), rec = await C.getRaw('avatar_cache', cur);
        if (!rec || !words || rec.prompt !== words) return;
        await move(C, cur, stowKey(at, scope, name), 'avatar_cache');
        forget([name]);
    }

    // 人在世界裡、那個世界的樣子還沒畫好：先拿大廳那張墊著（不存成這個世界的）。沒有回 ''
    async function homeUrl(name) {
        const C = VC(); if (!_home || !C) return '';
        const hit = _home.names.find(n => fold(n) === fold(name));
        if (!hit) return '';
        for (const store of ['sprite_cache', 'avatar_cache']) {
            for (const n of new Set([name, hit])) { const r = await C.getRaw(store, stowKey(HOME, _home.scope, n)); if (r && r.url && !/^blob:/.test(r.url)) return r.url; }
        }
        return '';
    }
    // 大廳那張當初照哪段外觀畫的（只要長相，括號裡的衣服、表情不要）：進門指令拿來當外觀基準，才認得出是同一個人
    async function homeLooks(names) {
        const C = VC(), out = {}; if (!_home || !C) return out;
        for (const n of names || []) {
            const r = await C.getRaw('avatar_cache', stowKey(HOME, _home.scope, n));
            const look = String((r && r.prompt) || '').split(/[(（]/)[0].replace(/[\s,]+$/, '').trim();
            if (look) out[n] = look.slice(0, 400);
        }
        return out;
    }
    // 世界被刪掉：大家在那裡的樣子一起刪（收著的那幾張，哪段聊天的都算）
    async function drop(ids) {
        const C = VC(); if (!C || !C.rawKeys) return;
        await _q;
        for (const store of STORES) for (const k of await C.rawKeys(store)) {
            if ((ids || []).some(id => id && String(k).startsWith('wgstow|' + id + '|'))) await C.deleteRaw(store, k);
        }
    }
    win.OS_WG_LOOKS = { sync, homeUrl, homeLooks, drop };
    if (win !== window) window.OS_WG_LOOKS = win.OS_WG_LOOKS;
})();
