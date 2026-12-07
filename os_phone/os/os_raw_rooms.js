// ----------------------------------------------------------------
// [檔案] os_raw_rooms.js（素顏企劃的房間：辦公室三級、宿舍客廳／寢室／淋浴間）
//   房間、家具、人的姿勢、跟家具排前後：全部是小人專案那份正式碼在算（os_room_acts.js 的 OS_ROOM_ACTS.home＋os_room_live.js 的 scene），
//   這支不算姿勢、不擺手腳、不切遮擋，只做三件事：
//     ① 照畫面要看哪間，開一個 home（辦公室 office:1／2／3；宿舍 dorm:DORM_HOME，房型 dormCommon／dormRoomN／dormShower）、把那間的練習生放進去；
//     ② 小導演：誰閒著就替他挑下一件事（那間家具目錄上現成的動作，H.doAct；或走到地板上一點，H.walk），做一陣子再 H.stop；累的偏坐、躺；
//     ③ 每格 H.frame() → scene.frame → scene.paint 畫到 canvas；宿舍的門做成可點的（換房間，交回畫面那支 onEntry）。
//   跟舊的 os_raw_office.js 同一個介面：create(host, { level, room, charOf, onEntry, entryOk }) → { setLevel(layout, keep, room), sync(members), tick(now), destroy, refit, level }。
//   練習室（'reh'）還沒換：大家一起照走位跳舞那段 os_room_acts 還沒有，照舊走 os_raw_office.js。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const W = () => (win.OS_ROOM_ACTS ? win : window);
    // 不替人挑的動作：進出門、換鞋、開關燈、穿浴袍（會改到家具狀態、或要接下一段的）
    const SKIP = new Set(['doorOut', 'doorIn', 'shoes', 'lamp', 'robe', 'dress']);
    const REST = new Set(['lie', 'nap', 'sit', 'bench', 'soak', 'bedPhone', 'tv']);
    const rnd = (a, b) => a + Math.random() * (b - a);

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
        const plan = {};       // 練習生 id → { until, idleTill }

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
            Object.keys(plan).forEach(k => delete plan[k]);
            placePeople();
            firstFit = true;
        }
        function camNear(R) {
            const D = R.dims, xc = (D.iL + D.iR) / 2, c = R.cam;
            const d = z => Math.hypot(xc - c[0], c[1], z - c[2]);
            return d(D.iF) < d(D.iB) ? { front: D.iF, back: D.iB, dir: D.iB > D.iF ? 1 : -1 } : { front: D.iB, back: D.iF, dir: D.iF > D.iB ? 1 : -1 };
        }
        // 人站在靠鏡頭那一側、左右排開；之後小導演會帶他們去做事
        function placePeople() {
            if (!H) return;
            const st = H.state, R = H.room(), D = R.dims, cn = camNear(R);
            const here = new Set(members.map(m => m.id));
            st.people = st.people.filter(p => here.has(p.who));
            const have = new Set(st.people.map(p => p.who));
            const add = members.filter(m => !have.has(m.id));
            add.forEach((m, i) => {
                const x = D.iL + (D.iR - D.iL) * ((i + 1) / (add.length + 1));
                st.people.push({ id: st.nid++, who: m.id, x, z: cn.front + cn.dir * 0.55, act: null });
                plan[m.id] = { idleTill: performance.now() / 1000 + rnd(0.5, 3) };
            });
        }
        function sync(list) {
            members = (list || []).slice();
            members.forEach(m => {
                if (chars[m.id] || !opts.charOf) return;
                chars[m.id] = null;
                opts.charOf(m).then(c => { if (c && alive) chars[m.id] = c; else delete chars[m.id]; }).catch(() => { delete chars[m.id]; });
            });
            if (H) placePeople();
        }

        // ── 小導演：挑下一件事
        function choices(p) {
            const st = H.state, busy = new Set(st.people.filter(q => q !== p && q.act).map(q => q.act.fid));
            const out = [];
            st.items.forEach(it => {
                if (busy.has(it.id)) return;
                const c = H.CAT.find(x => x.type === it.type);
                if (!c) return;
                const acts = c.acts || (c.act ? [[c.act, c.actName]] : []);
                acts.forEach(a => { if (!SKIP.has(a[0])) out.push({ it, kind: a[0] }); });
            });
            return out;
        }
        function direct(t) {
            if (!H) return;
            H.state.people.forEach(p => {
                if (!chars[p.who]) return;
                const m = members.find(x => x.id === p.who), pl = plan[p.who] || (plan[p.who] = { idleTill: t + 1 });
                if (p.act || p.walk) {
                    if (pl.until && t > pl.until && p.act && !p.walk) { pl.until = 0; H.stop(p); pl.idleTill = t + rnd(1.5, 4); }
                    return;
                }
                if (t < (pl.idleTill || 0)) return;
                const tired = m && m.sta < 40, list = choices(p);
                const rest = list.filter(c => REST.has(c.kind));
                const pool = tired && rest.length ? rest : list;
                if (pool.length && Math.random() < (tired ? 0.9 : 0.7)) {
                    const c = pool[Math.floor(Math.random() * pool.length)];
                    try { H.doAct(p, c.it, c.kind); pl.until = t + rnd(tired ? 22 : 12, tired ? 40 : 28); } catch (e) { console.warn('[RAW 房間] 動作沒接上', c.kind, e); pl.idleTill = t + 3; }
                } else {
                    const R = H.R || H.room(), D = R.dims;
                    try { H.walk(p, { x: rnd(D.iL + 0.4, D.iR - 0.4), z: rnd(Math.min(D.iF, D.iB) + 0.4, Math.max(D.iF, D.iB) - 0.4) }); } catch (e) { }
                    pl.until = 0; pl.idleTill = t + rnd(3, 7);
                }
            });
        }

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
                const f2 = SCN.frame(fr.dyn, fr.people);
                await SCN.paint(ctx, f2);
            } catch (e) { console.warn('[RAW 房間] 這一格沒畫成', e); }
            finally { painting = false; }
        }
        let lastDraw = 0;
        function tick(now) {
            if (!alive || !H) return;
            const t = (now != null ? now : performance.now()) / 1000;
            direct(t);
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
            ro.disconnect();
            if (SCN) SCN.clear();
            SCN = null; H = null;
            box.remove();
        }

        const ready = (W().ROOM_FURNITURE && W().ROOM_FURNITURE.ready) || Promise.resolve();
        ready.then(() => { if (alive) { setLevel(opts.level, false, opts.room); } });
        return { setLevel, sync, tick, destroy, refit: fit, get level() { return level; }, get _home() { return H; }, get _scn() { return SCN; }, get _dbg() { return { H: !!H, SCN: !!SCN, painting, asleep: !!(rtNow && rtNow.asleep), chars: Object.keys(chars).map(k => !!chars[k]) }; } };   // _home、_dbg：測試用
    }

    win.OS_RAW_ROOMS = { create, supported };
    if (win !== window) window.OS_RAW_ROOMS = win.OS_RAW_ROOMS;
})();
