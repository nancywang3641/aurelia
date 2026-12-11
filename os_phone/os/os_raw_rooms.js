// ----------------------------------------------------------------
// [檔案] os_raw_rooms.js（素顏企劃的房間：辦公室三級、宿舍客廳／寢室／淋浴間）
//   房間、家具、人的姿勢、跟家具排前後：全部是小人專案那份正式碼在算（os_room_acts.js 的 OS_ROOM_ACTS.home＋os_room_live.js 的 scene），
//   這支不算姿勢、不擺手腳、不切遮擋，只做三件事：
//     ① 照畫面要看哪間，開一個 home（辦公室 office:1／2／3；宿舍 dorm:DORM_HOME，房型 dormCommon／dormRoomN／dormShower）、把那間的練習生放進去；
//     ② 過日子（12-10 換掉原本隨機挑家具的小導演）：誰在哪、做什麼照 NpcLife（os_npc_life.js：餓、睏、髒、無聊、想講話＋時間＋個性），
//        上班時間（遊戲裡 10～19 點）照課表那一天去該去的地方（schedPlace：上課→排練室、通告錄音→出門、休息→宿舍、其他→辦公室），
//        其他時間在宿舍，宿舍三間（客廳、自己那間寢室、淋浴間）一起交給規則挑，挑到哪間的家具人就在哪間；
//        這間只放人在這裡的，要去別間就走到那扇門口離開、從門口進來；接法照 tmp/npc_life_pack/room_life.js（房間工作台的「過日子」LAB）；
//     ③ 每格 H.frame() → scene.frame → scene.paint 畫到 canvas；宿舍的門做成可點的（換房間，交回畫面那支 onEntry）。
//   跟舊的 os_raw_office.js 同一個介面：create(host, { level, room, charOf, onEntry, entryOk, officeLevel, onMove }) → { setLevel(layout, keep, room), sync(members), tick(now), destroy, refit, level, where() }。
//   sync 要給全團（不是只給這間的人）：誰在這間由過日子決定；where() 回 { 練習生 id: 'office'|'dorm_common'|'dorm_bed_N'|'dorm_bath'|'out' }，onMove 在有人換地方時叫。
//   練習室（'reh'）還沒換：大家一起照走位跳舞那段 os_room_acts 還沒有，照舊走 os_raw_office.js。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const W = () => (win.OS_ROOM_ACTS ? win : window);
    // 不替人挑的動作：開門、進出門、換鞋、開關燈、穿浴袍（會改到家具狀態、或要接下一段的；開門以前會被挑到＝開了又不出去）
    const SKIP = new Set(['blockDoor', 'doorOut', 'doorIn', 'shoes', 'lamp', 'robe', 'dress', 'remoteGet', 'remoteBack']);
    const rnd = (a, b) => a + Math.random() * (b - a);

    // ── 過日子：一個時鐘、每人一張卡（個性、體力心情、餓睏髒…），存本機，換房間、關掉再開都接著過
    const SPEED = 60;                 // 現實 1 秒＝遊戲裡 1 分鐘（一天 24 分鐘）
    const WORK = [10, 19];            // 遊戲裡幾點到幾點在辦公室
    const LKEY = 'aurelia_raw_life_v1';
    const PKS = ['diligent', 'lazy', 'quirky', 'foodie', 'chatty', 'timid', 'perfect', 'nightowl', 'honest', 'showoff'];
    const PK_OF_TRAIT = { perfectionist: 'perfect', stage: 'showoff', viral: 'chatty', stamina: 'diligent', budget: 'honest', moodmaker: 'chatty' };
    const NL = () => win.NpcLife || window.NpcLife;
    let LIFE = null, lifeSaved = 0;
    function lifeState() {
        if (LIFE) return LIFE;
        let s = null;
        try { s = JSON.parse(localStorage.getItem(LKEY) || 'null'); } catch (e) { s = null; }
        // 第一次從早上 9:30 起（快上班、辦公室正要熱鬧）；之後照自己的鐘走，跟裝置幾點無關（晚上打開不會只看到空辦公室）
        LIFE = Object.assign({ min: (NL() ? Math.floor(NL().clock() / 1440) * 1440 : 0) + 570, cards: {}, loc: {} }, s && typeof s === 'object' ? s : {});
        return LIFE;
    }
    function keepLife(force) {
        const now = performance.now();
        if (!LIFE || (!force && now - lifeSaved < 10000)) return;
        lifeSaved = now;
        const A = win.AUI || window.AUI, txt = JSON.stringify(LIFE);
        if (A && A.lsSet) A.lsSet(LKEY, txt, '素顏企劃小人的作息'); else try { localStorage.setItem(LKEY, txt); } catch (e) { }
    }
    function cardOf(m) {
        const S = lifeState();
        let c = S.cards[m.id];
        if (!c) {
            let h = 7; for (const ch of String(m.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
            c = S.cards[m.id] = { pk: PK_OF_TRAIT[m.traitKey] || PKS[h % PKS.length], sta: m.sta != null ? +m.sta : 70, mood: 60, fav: 50, mem: [], _msta: m.sta };
        }
        if (m.sta != null && c._msta !== m.sta) { c.sta = +m.sta; c._msta = m.sta; }   // 這週課表跑完體力變了：照遊戲那份
        c.who = m.name;
        return c;
    }
    // 宿舍、辦公室現成家具做得出來、規則裡沒有的事：用內容包加。每件的 furn 照小人專案家具目錄（os_room_acts.js 的 CAT）那件家具自己的 acts：
    //   看電視掛在電視櫃 tvStand 上（doAct 會自己找電視前的沙發坐），不掛沙發，沒電視的房間（辦公室）就不會挑到
    function lifePack() {
        const L = NL();
        if (!L || L.packs().some(p => p.id === 'raw_rooms')) return;
        const chairs = ['office:office1:chair', 'office:office2:chair', 'office:office3:chair'];
        L.addPack({ id: 'raw_rooms', name: '素顏企劃房間', kinds: ['tv', 'nap', 'phone', 'write', 'bedPhone', 'brew', 'washDish', 'bench'], acts: {
            tv: { name: '窩在沙發看電視', furn: 'tvStand', kind: 'tv', cat: 'R', base: 6, dur: 45, fixes: 'bored', fx: { bored: -55, sleepy: 5, hunger: 8 }, card: { mood: 3 },
                when: { need: 'bored', min: 30, hours: [[13, 23, 1.5]], other: 0.4 }, pers: { lazy: 1.5, nightowl: 1.4, chatty: 1.3, diligent: 0.7 } },
            napSofa: { name: '沙發橫躺小睡', furn: 'sofa', kind: 'nap', cat: 'R', base: 4, dur: 35, asleep: true, fx: { sleepy: -28, bored: -10 }, card: { sta: 6 },
                when: { need: 'sleepy', min: 25, hours: [[11, 18, 1.2]], other: 0.1 }, pers: { lazy: 1.8, perfect: 0.6, diligent: 0.6 } },
            deskPhone: { name: '坐在書桌滑手機', furn: 'deskChair', kind: 'phone', cat: 'R', base: 5, dur: 20, fixes: 'social', fx: { bored: -30, social: -25 }, card: { mood: 1 },
                when: { need: 'bored', min: 20 }, pers: { chatty: 1.5, lazy: 1.3, diligent: 0.7 } },
            diary: { name: '寫手帳', furn: 'deskChair', kind: 'write', cat: 'W', base: 2, dur: 20, fx: { bored: -25 }, card: { mood: 2 },
                when: { need: 'bored', min: 25, hours: [[20, 24, 1.3]], other: 0.5 }, pers: { perfect: 1.6, diligent: 1.4, quirky: 1.3, lazy: 0.5 } },
            bedPhone: { name: '躺在床上滑手機', furn: 'singleBed', kind: 'bedPhone', cat: 'R', base: 5, dur: 25, fixes: 'social', fx: { bored: -35, social: -20, sleepy: 4 },
                when: { need: 'bored', min: 15, hours: [[21, 2, 1.8]], other: 0.3 }, pers: { nightowl: 1.8, lazy: 1.5, perfect: 0.6 } },
            brew: { name: '泡咖啡', furn: 'kitchenCounter', kind: 'brew', base: 4, dur: 8, fx: { sleepy: -10, bored: -8 },
                when: { hours: [[7, 11, 2], [14, 17, 1.4]], other: 0.3 }, pers: { foodie: 1.4, nightowl: 1.3 } },
            dishes: { name: '洗碗收拾', furn: 'kitchenCounter', kind: 'washDish', cat: 'W', base: 3, dur: 10, fx: { bored: -5 }, card: { sta: -2 },
                pers: { diligent: 1.8, perfect: 1.6, honest: 1.3, lazy: 0.3 } },
            benchSit: { name: '坐著跟大家聊天', furn: chairs, kind: 'bench', cat: 'R', base: 8, dur: 30, fixes: 'social', fx: { bored: -15, social: -40 }, card: { sta: 2, mood: 2 },
                when: { hours: [[10, 19, 1.5]], other: 0.2 }, pers: { chatty: 1.8, showoff: 1.4, timid: 0.6 } },
        } });
    }
    const hourOf = (min) => (((min % 1440) + 1440) % 1440) / 60;
    const hhmm = (min) => { const d = ((Math.floor(min) % 1440) + 1440) % 1440; return String(Math.floor(d / 60)).padStart(2, '0') + ':' + String(d % 60).padStart(2, '0'); };
    const atWork = (min) => { const h = hourOf(min); return h >= WORK[0] && h < WORK[1]; };
    // ── 上班時間去哪：照課表那一天（過日子的鐘一天＝課表一格，0～5＝週一～六，6＝週日全放假）
    //   上課（聲樂、舞蹈、魅力）→ 排練室；通告、錄 Demo、拍 MV → 出門；休息 → 留宿舍；企劃、見面、請求 → 辦公室。
    //   以前上班時間一律全團進辦公室、排練室一律全團都在＝不管點哪間都是全員集合
    const WD = ['一', '二', '三', '四', '五', '六', '日'];
    const weekdayOf = (min) => ((Math.floor(min / 1440) % 7) + 7) % 7;
    const RAW = () => win.OS_RAW || window.OS_RAW;
    function slotOf(m, min) {
        const wd = weekdayOf(min);
        if (wd === 6) return { kind: 'rest', name: '週日放假' };
        const sid = m.sched && m.sched[wd], r = RAW();
        const info = r && r.slotInfo ? r.slotInfo(sid) : { kind: 'rest', name: '休息' };
        return { kind: info.kind || 'rest', name: info.name || '休息' };
    }
    const SLOT_PLACE = { train: 'rehearsal', job: 'job', demo: 'job', rest: 'dorm', proj: 'office', req: 'office', meet: 'office' };
    function schedPlace(m, min) {
        if (!atWork(min)) return 'dorm';
        return SLOT_PLACE[slotOf(m, min).kind] || 'office';
    }
    // 地方的鑰匙 → 畫面那支用的房間 id
    function uiPlace(loc) {
        if (!loc) return null;
        if (/^office/.test(loc)) return 'office';
        if (loc === 'rehearsal') return 'rehearsal';
        if (loc === 'dormCommon') return 'dorm_common';
        if (loc === 'dormShower') return 'dorm_bath';
        const n = /^dormRoom(\d+)$/.exec(loc); if (n) return 'dorm_bed_' + n[1];
        return 'out';
    }
    const LOC_NAME = { dormCommon: '客廳', dormShower: '淋浴間', rehearsal: '排練室', out: '出門' };
    const locName = (loc) => { if (/^office/.test(loc)) return '辦公室'; const n = /^dormRoom(\d+)$/.exec(loc); return n ? n[1] + ' 號房' : LOC_NAME[loc] || ''; };
    // 遊戲時鐘：只在看著房間時走（一次最多補 1 秒，切出去回來不會暴衝）。排練室還是舊的那支在畫，畫面那支照樣每格叫 advance 讓鐘繼續走
    let lastClock = 0;
    function advance(ms) {
        const t = (ms != null ? ms : performance.now()) / 1000;
        if (lastClock) lifeState().min += Math.min(1, Math.max(0, t - lastClock)) * SPEED / 60;
        lastClock = t;
    }

    function supported(layout) { return /^[123]$/.test(String(layout)) || /^dorm_/.test(String(layout)); }
    function roomType(layout, room) {
        if (layout === 'dorm_common') return 'dormCommon';
        if (layout === 'dorm_bath') return 'dormShower';
        if (layout === 'dorm_bed') { const n = +(String(room || '').match(/(\d+)$/) || [0, 1])[1]; return 'dormRoom' + Math.max(1, Math.min(5, n)); }
        return null;
    }

    function create(host, opts) {
        opts = opts || {};
        const box = document.createElement('div');
        box.className = 'rawo rawr';
        box.innerHTML = '<div class="rawo-pan" tabindex="0" role="region" aria-label="房間，可以左右拖著看"><div class="rawo-scene"><canvas class="rawr-cv"></canvas><div class="rawr-hots"></div></div></div><div class="rawo-track" hidden><span></span></div>';
        host.appendChild(box);
        const pan = box.querySelector('.rawo-pan'), sceneEl = box.querySelector('.rawo-scene'), cv = box.querySelector('canvas'), hots = box.querySelector('.rawr-hots'), track = box.querySelector('.rawo-track');
        const ctx = cv.getContext('2d');
        let level = null, roomId = null, H = null, SCN = null, vb = null, alive = true, painting = false, gen = 0, panMode = false, firstFit = true;
        let members = [];
        const chars = {};      // 練習生 id → 衣櫥角色
        const seen = {};       // 練習生 id → { key: 這件事, loc: 在哪 }（這個畫面上次看到的）
        let viewKey = null;    // 這間的鑰匙：office1～3、dormCommon、dormShower、dormRoomN
        const says = document.createElement('div'); says.className = 'rawr-says'; sceneEl.appendChild(says);
        const away = document.createElement('div'); away.className = 'rawr-away'; box.appendChild(away);
        const bubbles = new Map();   // 練習生 id → { text, until, el }

        // ── 換房間：開一個新的 home，把這間的人放進去
        function setLevel(layout, keep, room) {
            level = String(layout); roomId = room || roomId;
            const A = W().OS_ROOM_ACTS, DH = W().DORM_HOME;
            if (!A || !supported(level)) return;
            gen++; SCN = null; H = null; hots.innerHTML = '';
            const nowS = () => performance.now() / 1000;
            if (/^dorm_/.test(level)) {
                const type = roomType(level, roomId), sp = DH && DH.special[type];
                if (!sp) return;
                const state = { type, nid: 2000, parcels: [], items: sp.def(), people: [], dorm: { residents: members.map(m => m.id) } };
                H = A.home({ state, chars, now: nowS, dorm: DH, nameOf: id => (members.find(m => m.id === id) || {}).name || '' });
            } else {
                H = A.home({ chars, now: nowS, office: +level });
            }
            viewKey = /^dorm_/.test(level) ? roomType(level, roomId) : 'office' + level;
            Object.keys(seen).forEach(k => delete seen[k]);
            bubbles.clear(); says.innerHTML = '';
            firstFit = true;
        }
        function camNear(R) {
            const D = R.dims, xc = (D.iL + D.iR) / 2, c = R.cam;
            const d = z => Math.hypot(xc - c[0], c[1], z - c[2]);
            return d(D.iF) < d(D.iB) ? { front: D.iF, back: D.iB, dir: D.iB > D.iF ? 1 : -1 } : { front: D.iB, back: D.iF, dir: D.iF > D.iB ? 1 : -1 };
        }
        function sync(list) {
            members = (list || []).slice();
            members.forEach(m => {
                if (chars[m.id] || !opts.charOf) return;
                chars[m.id] = null;
                opts.charOf(m).then(c => { if (c && alive) chars[m.id] = c; else delete chars[m.id]; }).catch(() => { delete chars[m.id]; });
            });
            if (H) { const ids = new Set(members.map(m => m.id)); H.state.people = H.state.people.filter(p => ids.has(p.who)); }
        }

        // ── 過日子：每人這一刻在做什麼、在哪
        const ROOM_ITEMS = {};   // 別間的家具（只拿 type 和 id；這間用 H 那份）
        function itemsOf(key) {
            if (key === viewKey && H) return H.state.items;
            if (ROOM_ITEMS[key]) return ROOM_ITEMS[key];
            let items = [];
            try {
                if (/^office/.test(key)) items = W().OS_ROOM_ACTS.home({ chars: {}, now: () => performance.now() / 1000, office: +key.slice(6) }).state.items;
                else { const sp = W().DORM_HOME && W().DORM_HOME.special[key]; items = sp ? sp.def() : []; }
            } catch (e) { console.warn('[RAW 房間] 拿不到家具', key, e); }
            return (ROOM_ITEMS[key] = items.map(i => ({ id: i.id, type: i.type })));
        }
        const bedroomOf = (i) => 'dormRoom' + Math.min(5, Math.floor(i / 2) + 1);   // 跟畫面那支 dormWhere 一樣兩人一間
        function placesFor(m, i, min) {
            const sp = schedPlace(m, min);
            if (sp === 'office') { const lv = opts.officeLevel ? opts.officeLevel() : (/^office/.test(viewKey || '') ? +viewKey.slice(6) : 1); return ['office' + lv]; }
            if (sp === 'rehearsal' || sp === 'job') return [sp];   // 不在這支畫的地方：沒家具，人只是不在這間
            return ['dormCommon', bedroomOf(i), 'dormShower'];
        }
        function roomFor(keys) {
            const furniture = [];
            keys.forEach(k => itemsOf(k).forEach(it => furniture.push({ id: k + '|' + it.id, type: it.type })));
            return { furniture };
        }
        let CAN = null;
        function lifeTick() {
            const L = NL();
            if (!L || !H) return;
            if (!CAN) CAN = ['lie', 'bench'].concat(Object.keys(H.AIDS || {})).filter(k => !SKIP.has(k));
            lifePack();
            const S = lifeState(), min = Math.floor(S.min), busy = {};
            let moved = false;
            members.forEach((m, i) => {
                const c = cardOf(m), keys = placesFor(m, i, min);
                const mine = c.life && c.life.cur && c.life.cur.fid;
                const b = Object.assign({}, busy); if (mine) delete b[mine];
                let cur;
                try { cur = L.at(c, roomFor(keys), min, { can: CAN, busy: b }); } catch (e) { console.warn('[RAW 房間] 過日子算不出來', m.name, e); return; }
                if (!cur) return;
                if (cur.fid != null) busy[cur.fid] = true;
                const prev = S.loc[m.id];
                const loc = cur.away ? 'out' : cur.fid != null ? String(cur.fid).split('|')[0] : (prev && keys.includes(prev) ? prev : keys[0]);
                if (loc !== prev) { S.loc[m.id] = loc; moved = true; }
                stage(m, cur, loc);
            });
            if (moved && opts.onMove) { try { opts.onMove(); } catch (e) { } }
            keepLife();
        }
        // 畫面上：這位要不要在這間、在的話照這件事做
        function stage(m, cur, loc) {
            const st = H.state, key = cur.id + '@' + cur.t0, was = seen[m.id];
            let p = st.people.find(q => q.who === m.id);
            const here = loc === viewKey && !!chars[m.id];
            if (p && p._leaving) { if (!p.walk) { st.people = st.people.filter(q => q !== p); p = null; } else return; }
            if (was && was.key === key && was.loc === loc && (!!p === here)) { midLine(m, cur); return; }
            seen[m.id] = { key, loc };
            if (p && !here) { leave(p, loc); return; }
            if (!here) return;
            if (!p) {
                const from = was ? was.loc : null, spot = was ? doorSpot(from) : null;
                const D = (H.R || H.room()).dims;
                const at = spot || { x: rnd(D.iL + 0.5, D.iR - 0.5), z: (D.iF + D.iB) / 2 + rnd(-0.3, 0.3) };
                p = { id: st.nid++, who: m.id, x: at.x, z: at.z, act: null };
                st.people.push(p);
            }
            apply(p, cur);
            const L = NL(), c = cardOf(m), t = Math.floor(lifeState().min);
            const ln = L.line(c, cur.id, { phase: 'start', t }) || L.line(c, cur.id, { phase: '', t });
            say(m.id, ln ? ln.text : null);
            bubbles.get(m.id) && (bubbles.get(m.id).mid = performance.now() + 9000);
        }
        function apply(p, cur) {
            const fid = cur.fid != null ? String(cur.fid).split('|') : null;
            const it = fid && fid[0] === viewKey && H.state.items.find(i => String(i.id) === fid[1]);
            if (it && cur.kind) {
                try {
                    H.doAct(p, it, cur.kind);
                    // 這件事做到遊戲裡幾點＝現實第幾秒結束：動作快結束才播收尾那段（關電視、跳下床）
                    const endAt = performance.now() / 1000 + (cur.until - lifeState().min) * 60 / SPEED, tgt = p.walk ? p.walk.then : p.act;
                    if (tgt) tgt.endAt = endAt;
                    return;
                } catch (e) { console.warn('[RAW 房間] 動作沒接上', cur.kind, e); }
            }
            // 站著發呆、沒椅子站著吃：在地上走走
            const D = (H.R || H.room()).dims;
            try { H.walk(p, { x: rnd(D.iL + 0.4, D.iR - 0.4), z: rnd(Math.min(D.iF, D.iB) + 0.4, Math.max(D.iF, D.iB) - 0.4) }); } catch (e) { }
        }
        // 要去的地方在哪扇門：淋浴間＝通淋浴間的門、寢室＝選寢室的門、客廳／外面／辦公室＝地墊那個出口；辦公室沒有門＝走到畫面前緣
        function doorFor(loc) {
            if (!H || !loc) return null;
            const items = H.state.items, to = (it) => it.opt && it.opt.to;
            if (loc === 'dormShower') return items.find(it => it.type === 'roomDoor' && to(it) === 'dormShower');
            if (/^dormRoom/.test(loc)) return items.find(it => it.type === 'roomDoor' && to(it) === 'dormPick');
            return items.find(it => it.type === 'dormExit') || items.find(it => it.type === 'roomDoor' && to(it) === 'dormCommon');
        }
        function doorSpot(loc) {
            const it = doorFor(loc), ob = it && lastObjs && lastObjs[it.id], u = ob && ob.spots && (ob.spots.use || ob.spots.S);
            if (u && u.x != null) return { x: u.x, z: u.z };
            const D = (H.R || H.room()).dims, cn = camNear(H.R || H.room());
            return { x: (D.iL + D.iR) / 2 + rnd(-0.6, 0.6), z: cn.front + cn.dir * 0.1 };
        }
        function leave(p, loc) {
            p._leaving = true;
            bubbles.delete(p.who);
            try { H.walk(p, doorSpot(loc)); } catch (e) { H.state.people = H.state.people.filter(q => q !== p); }
        }
        // ── 頭上冒一句（台詞包 os_npc_life_lines.js 照個性挑）
        function say(id, text) {
            const b = bubbles.get(id);
            if (!text) { if (b) b.until = 0; return; }
            bubbles.set(id, Object.assign(b || {}, { text, until: performance.now() + 5000 }));
        }
        function midLine(m, cur) {
            const b = bubbles.get(m.id), now = performance.now();
            if (!b || !b.mid || now < b.mid) return;
            b.mid = now + 9000 + Math.random() * 6000;
            if (Math.random() < 0.5) { const ln = NL().line(cardOf(m), cur.id, { phase: '', t: Math.floor(lifeState().min) }); if (ln) say(m.id, ln.text); }
        }
        function paintSays(fr) {
            const now = performance.now(), list = H.state.people.filter(p => chars[p.who] && !p.out);
            const pos = {};
            if (fr && fr.people && fr.people.length === list.length) list.forEach((p, i) => { pos[p.who] = fr.people[i]; });
            const live = new Set();
            bubbles.forEach((b, id) => {
                const q = pos[id];
                if (!q || b.until < now || q.x == null) return;
                live.add(id);
                if (!b.el) { b.el = document.createElement('div'); b.el.className = 'rawr-say'; says.appendChild(b.el); }
                if (b.el.textContent !== b.text) b.el.textContent = b.text;
                const sp = fr.R.project(q.x, 1.45, q.z);
                b.el.style.left = ((sp[0] - vb[0]) / vb[2] * 100) + '%';
                b.el.style.top = ((sp[1] - vb[1]) / vb[3] * 100) + '%';
            });
            bubbles.forEach((b, id) => { if (b.el && !live.has(id)) { b.el.remove(); b.el = null; } });
        }
        // 角落那一條：幾點、不在這間的人在哪做什麼
        let awayTxt = '';
        function paintAway() {
            const S = lifeState(), parts = [];
            members.forEach(m => {
                const loc = S.loc[m.id]; if (!loc || loc === viewKey) return;
                const c = S.cards[m.id], cur = c && c.life && c.life.cur, L = NL();
                const what = loc === 'rehearsal' || loc === 'job' ? slotOf(m, S.min).name.replace(/中$/, '')
                    : cur ? (cur.away ? '出門一下' : (L && L.act(cur.id) || {}).name || '') : '';
                parts.push('<span><b>' + esc(m.name) + '</b>' + esc(locName(loc) + (what ? '・' + what : '')) + '</span>');
            });
            const html = '<em>週' + WD[weekdayOf(S.min)] + ' ' + hhmm(S.min) + '</em>' + parts.join('');
            if (html !== awayTxt) { awayTxt = html; away.innerHTML = html; }
        }
        const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

        // ── 畫
        // 衣櫥的共用面板沒人畫時會睡（lobby_ember.js 的 _sleepLater）；睡著時 c.frame 會丟錯，先叫醒、醒來前這幾格跳過
        let rtNow = null, waking = null;
        const LE = win.LobbyEmber || window.LobbyEmber;
        if (LE && LE.runtime) LE.runtime().then(rt => { rtNow = rt; }).catch(() => {});
        async function draw() {
            if (!H || painting || !alive) return;
            if (rtNow && rtNow.asleep && rtNow.wake && H.state.people.some(p => chars[p.who])) {
                if (!waking) waking = rtNow.wake().catch(e => console.warn('[RAW 房間] 衣櫥叫不醒', e)).finally(() => { waking = null; });
                return;
            }
            painting = true;
            const g = gen;
            try {
                const LIVE = W().OS_ROOM_LIVE;
                const fr = H.frame();
                if (fr.reenter || !SCN) {
                    const vb0 = (/viewBox="([^"]+)"/.exec(fr.R.svg) || [0, '0 0 100 100'])[1].split(/\s+/).map(Number);
                    vb = fr.up > 0 ? [vb0[0], vb0[1] - fr.up, vb0[2], vb0[3] + fr.up] : vb0;
                    const s = LIVE.scene(fr.R, { light: fr.light, viewBox: vb, scale: Math.min(2, Math.max(1, 1600 / vb[2])) });
                    await s.enter(fr.statics || H.statics());
                    if (g !== gen) return;
                    SCN = s; cv.width = s.width; cv.height = s.height; fit(); doors(fr);
                } else if (fr.changed) SCN.update(fr.changed);
                lastObjs = fr.objs;
                const f2 = SCN.frame(fr.dyn, fr.people);
                await SCN.paint(ctx, f2);
                if (g === gen) paintSays(fr);
            } catch (e) {
                // 小人被大廳的衣櫥快取收掉了（lobby_ember.js 的 _trim：別處叫了太多人，最久沒用的會 dispose）：丟掉手上那份、重新要，不要每格刷一次錯
                if (/dispose/i.test(String(e && e.message))) { members.forEach(m => { delete chars[m.id]; }); sync(members); }
                else if (!draw.warnT || performance.now() - draw.warnT > 5000) { draw.warnT = performance.now(); console.warn('[RAW 房間] 這一格沒畫成', e); }
            }
            finally { painting = false; }
        }
        let lastDraw = 0, lastLife = 0, lastAway = 0, lastObjs = null;
        function tick(now) {
            if (!alive || !H) return;
            const t = (now != null ? now : performance.now()) / 1000;
            advance(t * 1000);   // 過日子一秒算 4 次就夠
            if (!lastLife || t - lastLife >= 0.25) { lastLife = t; lifeTick(); }
            if (t - lastAway >= 1) { lastAway = t; paintAway(); }
            if (t - lastDraw < 0.09) return;   // 一秒最多畫 10 格（一位約 50ms，五位一格也在 0.1 秒內）
            lastDraw = t;
            draw();
        }

        // ── 宿舍的門：可點、換房間（客廳左門淋浴間、右門寢室、門口地墊回辦公室；寢室和淋浴間的門回客廳）
        function entryOf(it) {
            if (it.type === 'dormExit') return H && H.state.type === 'dormCommon' ? 'place:office' : 'room:common';   // 客廳的地墊回辦公室；寢室、淋浴間的地墊回客廳
            if (it.type !== 'roomDoor') return null;
            const to = it.opt && it.opt.to;
            return to === 'dormShower' ? 'room:bath' : to === 'dormPick' ? 'room:pick' : to === 'dormCommon' ? 'room:common' : null;
        }
        function doors(fr) {
            hots.innerHTML = '';
            if (!H || !vb) return;
            const R = fr.R;
            H.state.items.forEach(it => {
                const k = entryOf(it);
                if (!k || (opts.entryOk && !opts.entryOk(k))) return;
                const ob = fr.objs && fr.objs[it.id];
                let x0, x1, y0, y1;
                const fp = ob && ob.footprint && ob.footprint.length ? ob.footprint : null;
                if (fp) { const xs = fp.map(q => q[0]), ys = fp.map(q => q[1]); x0 = Math.min(...xs); x1 = Math.max(...xs); y1 = Math.max(...ys); y0 = Math.min(...ys) - (x1 - x0) * (it.type === 'roomDoor' ? 1.8 : 0.3); }
                else if (ob && ob.spots && ob.spots.use) { const q = R.project(ob.spots.use.x, 0, ob.spots.use.z); x0 = q[0] - 40; x1 = q[0] + 40; y0 = q[1] - 26; y1 = q[1] + 14; }
                else return;
                const b = document.createElement('button');
                b.type = 'button'; b.className = 'rawo-hot rawr-door'; b.dataset.officeEntry = k;
                b.setAttribute('aria-label', k === 'place:office' ? '回辦公室' : k === 'room:bath' ? '淋浴間' : k === 'room:pick' ? '寢室' : '客廳');
                const pc = (v, o, L) => ((v - o) / L * 100) + '%';
                b.style.left = pc(x0, vb[0], vb[2]); b.style.top = pc(y0, vb[1], vb[3]);
                b.style.width = ((x1 - x0) / vb[2] * 100) + '%'; b.style.height = ((y1 - y0) / vb[3] * 100) + '%';
                b.addEventListener('click', () => { if (opts.onEntry) opts.onEntry(k); });
                hots.appendChild(b);
            });
        }

        // ── 大小：橫的整間放進來；直的（手機）照高度放大、左右拖著看（同舊的那支）
        function fit() {
            const w0 = box.clientWidth, h0 = box.clientHeight;
            if (!w0 || !h0 || !cv.width) return;
            const ar = cv.width / cv.height;
            let w, h;
            panMode = w0 / h0 < 1.05;
            if (w0 / h0 >= ar) { h = h0; w = h * ar; }
            else if (!panMode) { w = w0; h = w / ar; }
            else { h = h0; w = h * ar; if (w > w0 * 2.4) { w = w0 * 2.4; h = w / ar; } }
            sceneEl.style.width = Math.round(w) + 'px'; sceneEl.style.height = Math.round(h) + 'px';
            box.classList.toggle('is-pan', panMode);
            track.hidden = !panMode;
            if (panMode && firstFit) pan.scrollLeft = Math.max(0, (w - w0) * 0.4);
            firstFit = false;
            syncTrack();
        }
        function syncTrack() {
            if (!panMode) return;
            const total = pan.scrollWidth || 1, s = track.firstChild;
            s.style.width = Math.min(100, pan.clientWidth / total * 100) + '%';
            s.style.left = (pan.scrollLeft / total * 100) + '%';
        }
        pan.addEventListener('scroll', syncTrack, { passive: true });
        const ro = new ResizeObserver(() => fit());
        ro.observe(box);

        function destroy() {
            alive = false; gen++;
            keepLife(true);
            ro.disconnect();
            if (SCN) SCN.clear();
            SCN = null; H = null;
            box.remove();
        }

        const ready = (W().ROOM_FURNITURE && W().ROOM_FURNITURE.ready) || Promise.resolve();
        ready.then(() => { if (alive) { setLevel(opts.level, false, opts.room); } });
        return { setLevel, sync, tick, destroy, refit: fit, where: () => { const S = lifeState(), o = {}; members.forEach(m => { o[m.id] = uiPlace(S.loc[m.id]); }); return o; }, get level() { return level; }, get _home() { return H; }, get _scn() { return SCN; }, get _dbg() { return { H: !!H, SCN: !!SCN, painting, asleep: !!(rtNow && rtNow.asleep), chars: Object.keys(chars).map(k => !!chars[k]) }; } };   // _home、_dbg：測試用
    }

    // 排練室（還是舊的 os_raw_office.js 在畫）：這一刻誰該在排練室，畫面那支照這個挑人放進去
    function placeNow(m) { return schedPlace(m, lifeState().min); }
    win.OS_RAW_ROOMS = { create, supported, advance, placeNow, _life: () => lifeState() };   // _life：測試撥時鐘用
    if (win !== window) window.OS_RAW_ROOMS = win.OS_RAW_ROOMS;
})();
