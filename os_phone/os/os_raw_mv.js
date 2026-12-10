// ----------------------------------------------------------------
// [檔案] os_raw_mv.js（素顏企劃：看主打的 MV）
//   課表「拍 MV」拍完（OS_RAW.mvOf(歌 id).state === 'done'），錄音室 CD 盒按「看 MV」開這支。
//   畫面＝練習室那套（os_raw_office.js 的 reh：小人照小人專案的走位檔 DANCE_SHOW 一起跳），開 mv 模式：跳完馬上再來、中心位站最前面中間。
//   這支不畫人、不算舞步，只做三件事：
//     ① 配上主打的音檔（錄音室存的那份；拿不到就照時間靜音走）；
//     ② 照歌的段落運鏡：主歌推近唱那段的人、副歌拉遠拍全團慢慢左右移（進副歌震一下）、橋段慢慢繞著中心位、前奏尾奏從全景慢慢推；
//        段落和誰唱哪段照錄音室歌上存的 parts（跟歌詞紙、CD 盒拍立得同一份），時間有 Suno 對好的每行時間就照它，沒有就照行數平均分；
//     ③ 底下字幕：有每行時間就跟著唱到哪一行，沒有就寫這段是誰在唱。
//   12-10 加兩件：
//     ④ MV 小劇場：mv.story.shots（拍之前那通模型寫的）在前奏／橋段／尾奏插短鏡頭：舞先停（練習室 hold）、演的人照動作和表情、鏡頭推近、上下黑邊、字幕寫台詞；
//     ⑤ 掌鏡：o.shoot＝拍第一段副歌（最多 35 秒）。畫面放整個片場不放大，上面一個取景框跟著滑鼠（手機跟著手指）走、滾輪／＋－改框的大小＝拉近拉遠；
//        唱的人身上有光圈，框住他越久分數越高；拍下的鏡頭（mv.cam，框的中心＋放大倍數）之後成品 MV 那段照它動。
//   12-11：場景不用練習室（o.bg＝那支 MV 的場景圖，練習室的家具不擺）；o.block＝她在走位編排排的（OS_RAW_MVBLOCK）：小人照那份走位檔跟著歌走、
//     每段的鏡頭照她挑的（自動＝照上面②）；o.startKey＝從那一段開始播（走位編排的「預覽這段」）。
//   play(host, o) → { close }。o：{ song, blob, lyrics: { lines, zh, times }, members, charOf, exprOf, secKey, partName, mv, bg, block, startKey, esc, fa, onClose, shoot: { onDone(cam, pct) } }
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const SEC_NAME = { v1: '主歌', v2: '主歌', ch: '副歌', br: '橋段' };
    const isSec = (l) => /^\s*\[.+\]\s*$/.test(l || '');
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    // 歌 → 段落時間表 [{ k, label, start, end, lines: [{ i, t }] }]
    function sections(ly, dur, secKey) {
        const lines = (ly && ly.lines) || [], times = ly && Array.isArray(ly.times) && ly.times.length === lines.length ? ly.times : null;
        const out = [];
        const ctx = { verse: 0 };
        let cur = null;
        lines.forEach((l, i) => {
            if (isSec(l)) { cur = { k: secKey ? secKey(l, ctx) : '', label: l.replace(/[[\]]/g, '').replace(/\s*[:：].*$/, '').trim(), lines: [] }; out.push(cur); return; }
            if (!String(l).trim()) return;
            if (!cur) { cur = { k: '', label: '', lines: [] }; out.push(cur); }
            cur.lines.push({ i, t: times ? times[i] : null });
        });
        const body = out.filter(s => s.lines.length);
        if (!body.length) return [{ k: '', label: '', start: 0, end: dur, lines: [] }];
        if (times && body.every(s => s.lines[0].t != null)) {
            body.forEach((s, j) => { s.start = s.lines[0].t; s.end = j + 1 < body.length ? body[j + 1].lines[0].t : dur; });
        } else {
            // 沒有每行時間：前奏留一點、尾奏留一點，中間照行數平均分
            const head = Math.min(10, dur * 0.07), tail = Math.min(8, dur * 0.05), n = body.reduce((a, s) => a + s.lines.length, 0), per = (dur - head - tail) / Math.max(1, n);
            let t = head;
            body.forEach(s => { s.start = t; s.lines.forEach(x => { x.t = t; t += per; }); s.end = t; });
        }
        const first = body[0].start, last = body[body.length - 1].end;
        const res = [];
        if (first > 0.5) res.push({ k: 'in', label: '', start: 0, end: first, lines: [] });
        res.push(...body);
        if (dur - last > 0.5) res.push({ k: 'out', label: '', start: last, end: dur, lines: [] });
        return res;
    }

    function play(host, o) {
        const esc = o.esc || (x => String(x == null ? '' : x)), fa = o.fa || (n => `<i class="fa-solid ${n}"></i>`);
        const song = o.song || {}, mv = o.mv || {}, parts = song.parts || null;
        const members = (o.members || []).slice(0, 5);
        const shots = (mv.story && Array.isArray(mv.story.shots) ? mv.story.shots : []).filter(x => x && ['in', 'br', 'out'].includes(x.at));
        const shoot = o.shoot || null;
        const MOOD = { calm: 'calm', happy: 'beam', beam: 'beam', tense: 'fret', sad: 'fret', fret: 'fret' };
        let dramaMood = {};
        const order = () => { const c = mv.center || (parts && parts.center); const ids = members.map(m => m.id); return c && ids.includes(c) ? [c].concat(ids.filter(x => x !== c)) : ids; };
        const root = document.createElement('div');
        root.className = 'rmv';
        root.innerHTML = `<div class="rmv-frame"><div class="rmv-stage"></div><div class="rmv-vignette"></div>
  <div class="rmv-title"><b>${esc(song.title || '主打')}</b><span>Official MV${mv.grade ? '・' + esc(mv.grade) : ''}</span></div>
  <button type="button" class="rmv-close" aria-label="關閉 MV">${fa('fa-xmark')}</button>
  <div class="rmv-sub" aria-live="off"><span class="rmv-sub-who"></span><b class="rmv-sub-ln"></b><small class="rmv-sub-zh"></small></div>
  <div class="rmv-bars" aria-hidden="true"><i></i><i></i></div>
  ${shoot ? `<div class="rmv-aim" aria-hidden="true"></div><div class="rmv-vfdim" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="rmv-vf" aria-hidden="true"><i></i><i></i><i></i><i></i><span class="rmv-vf-rec">REC</span><span class="rmv-vf-z">×1.6</span></div><div class="rmv-shoot"><b>掌鏡：第一段副歌</b><span>${(win.matchMedia && win.matchMedia('(pointer: coarse)').matches) ? '手指拖＝移動取景框，＋－拉近拉遠。' : '滑鼠移到哪，取景框就到哪；滾輪拉近拉遠。'}身上有光圈的人在唱，把他框進框裡。</span><em class="rmv-shoot-pct">0%</em><span class="rmv-zoom"><button type="button" data-z="-1" aria-label="拉遠">${fa('fa-minus')}</button><button type="button" data-z="1" aria-label="拉近">${fa('fa-plus')}</button></span></div>
  <div class="rmv-shot-end" hidden><b></b><span></span><div><button type="button" class="rmv-shot-again">${fa('fa-rotate-right')}再拍一次</button><button type="button" class="rmv-shot-keep">${fa('fa-check')}用這段</button></div></div>` : ''}
  <div class="rmv-end" hidden><button type="button" class="rmv-again">${fa('fa-rotate-right')}再看一次</button><button type="button" class="rmv-close rmv-end-x">${fa('fa-xmark')}關閉</button></div>
</div>
<div class="rmv-bar"><button type="button" class="rmv-play" aria-label="播放／暫停">${fa('fa-pause')}</button><div class="rmv-track" role="slider" aria-label="播放進度" tabindex="0"><i></i></div><span class="rmv-time">0:00</span>${o.blob ? '' : '<small class="rmv-mute">這首的音檔不在這台裝置上，靜音播放</small>'}</div>`;
        host.appendChild(root);
        const stage = root.querySelector('.rmv-stage'), sub = root.querySelector('.rmv-sub'), endEl = root.querySelector('.rmv-end');
        ['.rmv-bars', '.rmv-vfdim', '.rmv-aim', '.rmv-vf'].forEach(q => { const e = root.querySelector(q); if (e) stage.appendChild(e); });   // 黑邊、光圈對的是畫面那格（3:2），不是外框
        const OFF = win.OS_RAW_OFFICE || window.OS_RAW_OFFICE;
        const exprOf = (m) => (m && dramaMood[m.id]) || (o.exprOf ? o.exprOf(m) : 'calm');
        const BLK = win.OS_RAW_MVBLOCK || window.OS_RAW_MVBLOCK, block = o.block && o.block.secs && Object.keys(o.block.secs).length ? o.block : null;
        const faceId = mv.center || (parts && parts.center) || '';
        let ksecs = [];   // 跟 secs 一一對齊、多了段落鑰匙和誰唱（走位編排用同一份算）
        const room = OFF ? OFF.create(stage, { level: 'reh', charOf: o.charOf, exprOf, mv: true, mvOrder: order, mvBg: o.bg || '', mvFloor: (BLK && BLK.floorOf && o.bg) ? BLK.floorOf(o.block || null) : null,
            mvPlan: block && BLK ? (crewIds) => BLK.planOf(block, ksecs, crewIds, faceId) : null, mvBeat: () => now() * 2 }) : null;
        // 衣櫥的共用面板沒人畫時會睡（lobby_ember.js），睡著時做人、畫人都會丟錯：先叫醒再把人放進來，醒來前這幾格只動鏡頭（同 os_raw_rooms.js）
        let rt = null, waking = null;
        const LE = win.LobbyEmber || window.LobbyEmber;
        (async () => {
            try { if (LE && LE.runtime) { rt = await LE.runtime(); if (rt && rt.asleep && rt.wake) await rt.wake(); } } catch (e) { console.warn('[RAW MV] 衣櫥叫不醒', e); }
            if (alive && room) room.sync(members, null);
        })();
        function roomTick(ms) {
            if (!room) return;
            if (rt && rt.asleep && rt.wake) { if (!waking) waking = rt.wake().catch(e => console.warn('[RAW MV] 衣櫥叫不醒', e)).finally(() => { waking = null; }); return; }
            try { room.tick(ms); } catch (e) { if (!roomTick.warned) { roomTick.warned = true; console.warn('[RAW MV] 這一格的人沒畫成', e); } }
        }
        const sceneEl = () => stage.querySelector('.rawo-scene');

        // ── 聲音和時間
        let url = '', audio = null, dur = 150, t0 = performance.now(), paused = false, pauseAt = 0, ended = false;
        if (o.blob) {
            url = URL.createObjectURL(o.blob);
            audio = new Audio(url);
            audio.preload = 'auto';
            audio.addEventListener('loadedmetadata', () => { if (isFinite(audio.duration) && audio.duration > 5) { dur = audio.duration; secs = sections(o.lyrics, dur, o.secKey); rekey(); if (room && room.replan) room.replan(); } if (shoot) shotSpan(true); else goStart(); });
            audio.addEventListener('ended', () => finish());
            audio.play().catch(() => { paused = true; paintPlay(); });
        }
        let secs = sections(o.lyrics, dur, o.secKey);
        function rekey() { ksecs = BLK ? BLK.secList(o.lyrics, o.secKey, parts, dur) : secs.map(x => Object.assign({ key: '' }, x)); if (ksecs.length !== secs.length) ksecs = secs.map((x, i) => Object.assign({}, ksecs[i] || {}, x)); }
        rekey();
        const now = () => audio ? audio.currentTime : paused ? pauseAt : (performance.now() - t0) / 1000;
        // 走位編排的「預覽這段」：從那一段開頭播
        let started = false;
        function goStart() {
            if (started || !o.startKey) return;
            const i = ksecs.findIndex(x => x.key === o.startKey);
            if (i < 0) return;
            started = true;
            const t = Math.max(0, secs[i].start - 0.3);
            if (audio) audio.currentTime = t; else { t0 = performance.now() - t * 1000; pauseAt = t; }
        }
        if (!audio) goStart();
        const chIdx = () => secs.findIndex(x => x.k === 'ch');
        // 掌鏡那段：第一段副歌（沒有副歌就拿中間 30 秒），最多 35 秒；jump＝跳到開頭
        let span = null;
        function shotSpan(jump) {
            const i = chIdx(), c = i >= 0 ? secs[i] : null;
            span = c ? { i, a: c.start, b: Math.min(c.end, c.start + 35) } : { i: -1, a: Math.max(0, dur / 2 - 15), b: Math.min(dur, dur / 2 + 15) };
            if (jump) { if (audio) audio.currentTime = span.a; else { t0 = performance.now() - span.a * 1000; pauseAt = span.a; } }
        }
        if (shoot) shotSpan(!audio);
        // 小劇場：這一刻演哪個鏡頭（那段時間平均分給那段的鏡頭）
        function shotAt(sec, t) {
            if (shoot || !sec || !shots.length) return null;
            const list = shots.filter(x => x.at === sec.k);
            if (!list.length) return null;
            const len = Math.max(0.1, sec.end - sec.start), i = clamp(Math.floor((t - sec.start) / len * list.length), 0, list.length - 1);
            return list[i];
        }
        let curShot = null;

        // ── 鏡頭：cam＝{ s 放大, x, y 看哪一點（0～1） }，每格往目標慢慢靠
        const cam = { s: 1, x: 0.5, y: 0.5 };
        let lastK = null, shakeT = -9, raf = 0, lastF = performance.now(), alive = true;
        const avgPos = (ids) => {
            const ps = ids.map(id => room && room.posOf(id)).filter(Boolean);
            if (!ps.length) return null;
            return { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length, h: ps[0].h };
        };
        const whoOf = (k) => { const v = parts && parts[k]; if (!v) return null; if (v === 'all') return 'all'; return Array.isArray(v) ? v : [v]; };
        // 她拍下的那段鏡頭（mv.cam.pts：[距離那段開頭幾秒, s, x, y]），中間照時間內插
        function camAt(sec, t) {
            const C = mv.cam;
            if (shoot || !C || !Array.isArray(C.pts) || C.pts.length < 2 || secs.indexOf(sec) !== C.sec) return null;
            const d = t - sec.start, P = C.pts;
            if (d > P[P.length - 1][0] + 0.2) return null;
            let j = 1; while (j < P.length - 1 && P[j][0] < d) j++;
            const a = P[j - 1], b = P[j], u = clamp((d - a[0]) / Math.max(0.01, b[0] - a[0]), 0, 1);
            return { s: a[1] + (b[1] - a[1]) * u, x: a[2] + (b[2] - a[2]) * u, y: a[3] + (b[3] - a[3]) * u, raw: true };
        }
        function target(sec, t) {
            const into = t - sec.start, len = Math.max(1, sec.end - sec.start), u = clamp(into / len, 0, 1);
            const all = members.map(m => m.id), c = order()[0];
            if (curShot) { const ids = (curShot.who || []).filter(id => all.includes(id)), p = avgPos(ids.length ? ids : [c]) || avgPos(all) || { x: 0.5, y: 0.5 }; return { s: ids.length > 1 ? 1.75 : 2.15, x: p.x, y: p.y }; }
            const rec = camAt(sec, t); if (rec) return rec;
            if (block && BLK) { const ks = ksecs[secs.indexOf(sec)]; if (ks) { const bt = BLK.camTarget(block, ks, members.map(m => m.id), faceId, (id) => room && room.posOf(id), t); if (bt) return bt; } }   // 她在走位編排挑的鏡頭
            if (sec.k === 'v1' || sec.k === 'v2') {
                // 跟唱的人＝拍上半身（走位編排那支的 upperOf：照身高框頭到腰，幾個人一起唱就框住他們全部），慢慢推近一點
                const w = whoOf(sec.k), list = w && w !== 'all' ? w : all;
                const up = BLK && BLK.upperOf ? BLK.upperOf(list, (id) => room && room.posOf(id), false) : null;
                if (up) return { s: up.s * (1 + u * 0.06), x: up.x, y: up.y };
                if (w && w !== 'all' && w.length === 1) { const p = avgPos(w); if (p) return { s: 2.1 + u * 0.25, x: p.x, y: p.y }; }
                const p = avgPos(w && w !== 'all' ? w : all); if (p) return { s: 1.45, x: p.x, y: p.y };
            }
            if (sec.k === 'ch') { const p = avgPos(all) || { x: 0.5, y: 0.5 }; return { s: 1.12, x: p.x + Math.sin(t * 0.35) * 0.06, y: p.y }; }
            if (sec.k === 'br') { const p = avgPos([c]) || avgPos(all) || { x: 0.5, y: 0.5 }; return { s: 1.7, x: p.x + Math.sin(t * 0.22) * 0.07, y: p.y + Math.cos(t * 0.22) * 0.03 }; }
            const p = avgPos(all) || { x: 0.5, y: 0.5 };
            return sec.k === 'out' ? { s: 1.25 - u * 0.25, x: p.x, y: p.y } : { s: 1 + u * 0.3, x: p.x, y: p.y };
        }
        function applyCam(dt, t) {
            const el = sceneEl();
            if (!el) return;
            const sec = secs.find(s => t >= s.start && t < s.end) || secs[secs.length - 1];
            if (sec.k !== lastK) { if (sec.k === 'ch' && !shoot) shakeT = t; lastK = sec.k; paintSub(sec, t, true); }
            if (shoot) {   // 掌鏡：片場不放大，鏡頭畫成取景框
                shootTick(dt, t, el);
                el.style.transformOrigin = '0 0'; el.style.transform = 'none';
                paintSub(sec, t, false);
                return;
            }
            const cs = shotAt(sec, t);
            if (cs !== curShot) {
                curShot = cs; dramaMood = {};
                const map = {};
                if (cs) (cs.who || []).forEach(id => { map[id] = cs.act || 'idle'; dramaMood[id] = MOOD[cs.mood] || 'calm'; });
                if (room && room.hold) room.hold(cs ? (Object.keys(map).length ? map : { __none: 'idle' }) : null);
                root.classList.toggle('is-drama', !!cs);
                paintSub(sec, t, true);
            }
            const tg = target(sec, t), a = tg.raw ? 1 - Math.exp(-dt * 7) : 1 - Math.exp(-dt * 2.4);   // 她拍的鏡頭跟得緊一點，但不照每一下手抖硬甩
            cam.s += (tg.s - cam.s) * a; cam.x += (tg.x - cam.x) * a; cam.y += (tg.y - cam.y) * a;
            const W = el.offsetWidth, H = el.offsetHeight;
            let tx = W / 2 - cam.x * W * cam.s, ty = H / 2 - cam.y * H * cam.s;
            tx = clamp(tx, W - W * cam.s, 0); ty = clamp(ty, H - H * cam.s, 0);
            const sk = t - shakeT < 0.35 ? (1 - (t - shakeT) / 0.35) * 6 : 0;   // 進副歌震一下
            if (sk) { tx += (Math.random() - 0.5) * sk; ty += (Math.random() - 0.5) * sk; }
            el.style.transformOrigin = '0 0';
            el.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${cam.s.toFixed(3)})`;
            paintSub(sec, t, false);
        }
        // ── 字幕
        let subKey = '';
        function paintSub(sec, t, force) {
            const ly = o.lyrics || {}, lines = ly.lines || [];
            let ln = null;
            for (const x of sec.lines) if (x.t != null && x.t <= t) ln = x;
            const w = whoOf(sec.k), who = sec.k && SEC_NAME[sec.k] ? (SEC_NAME[sec.k] + (w ? '・' + (o.partName ? o.partName(w === 'all' ? 'all' : w.length === 1 ? w[0] : w) : '') : '')) : '';
            if (curShot) {
                const key = 'shot|' + shots.indexOf(curShot);
                if (!force && key === subKey) return;
                subKey = key;
                const names = (curShot.who || []).map(id => (members.find(m => m.id === id) || {}).name).filter(Boolean);
                sub.querySelector('.rmv-sub-who').textContent = names.length ? names.join('、') : '';
                sub.querySelector('.rmv-sub-ln').textContent = curShot.line || '';
                sub.querySelector('.rmv-sub-zh').textContent = '';
                sub.classList.toggle('is-empty', !curShot.line);
                return;
            }
            const key = sec.k + '|' + (ln ? ln.i : -1);
            if (!force && key === subKey) return;
            subKey = key;
            sub.querySelector('.rmv-sub-who').textContent = who;
            sub.querySelector('.rmv-sub-ln').textContent = ln ? lines[ln.i] : '';
            sub.querySelector('.rmv-sub-zh').textContent = ln && ly.zh && ly.zh[ln.i] && !isSec(ly.zh[ln.i]) ? ly.zh[ln.i] : '';
            sub.classList.toggle('is-empty', !who && !ln);
        }
        // ── 掌鏡：取景框跟著她的滑鼠／手指（aim＝她指的點，框的中心往那裡靠一點點，像扛著攝影機），每 0.1 秒記一點；唱的人在框裡的時間比例＝分數
        const sh = shoot ? { good: 0, all: 0, pts: [], lastRec: -1, done: false, aim: { x: 0.5, y: 0.5 }, touch: false } : null;
        if (sh) cam.s = 1.6;
        const aimEl = root.querySelector('.rmv-aim'), dimEl = root.querySelector('.rmv-vfdim'), vfEl = root.querySelector('.rmv-vf'), vfZ = root.querySelector('.rmv-vf-z'), pctEl = root.querySelector('.rmv-shoot-pct'), shotEnd = root.querySelector('.rmv-shot-end');
        const singers = () => { const c = span && span.i >= 0 ? secs[span.i] : null, w = c ? whoOf(c.k) : null; return w && w !== 'all' ? w : [order()[0]]; };
        // 框在片場上的位置（0～1）：寬高＝1／放大倍數，整個框不出片場
        function vfRect() { const w = 1 / cam.s; return { w, x: clamp(cam.x - w / 2, 0, 1 - w), y: clamp(cam.y - w / 2, 0, 1 - w) }; }
        function shootTick(dt, t, el) {
            if (!sh) return;
            cam.s = clamp(cam.s, 1, 2.6);
            if (!sh.done) { const a = 1 - Math.exp(-dt * 11); cam.x += (sh.aim.x - cam.x) * a; cam.y += (sh.aim.y - cam.y) * a; }
            const r = vfRect();
            // 框外壓暗用四片（超大陰影在 Chrome 會畫一半）：位置寫進 --x --y --w，兩層一起看
            [vfEl, dimEl].forEach(e => { if (!e) return; e.style.setProperty('--x', (r.x * 100).toFixed(2) + '%'); e.style.setProperty('--y', (r.y * 100).toFixed(2) + '%'); e.style.setProperty('--w', (r.w * 100).toFixed(2) + '%'); });
            const zt = '×' + cam.s.toFixed(1); if (vfZ && vfZ.textContent !== zt) vfZ.textContent = zt;
            if (sh.done || !span || t < span.a - 0.05) return;
            const W = el.offsetWidth || 1, H = el.offsetHeight || 1, p = avgPos(singers());
            let inside = false;
            if (p) {
                inside = p.x > r.x + r.w * 0.12 && p.x < r.x + r.w * 0.88 && p.y > r.y + r.w * 0.1 && p.y < r.y + r.w * 0.92;
                if (!paused) { sh.all += dt; if (inside) sh.good += dt * (cam.s >= 1.35 ? 1 : 0.7); }
                if (aimEl) { aimEl.style.left = (p.x * 100).toFixed(2) + '%'; aimEl.style.top = (p.y * 100).toFixed(2) + '%'; aimEl.style.setProperty('--r', (p.h * H * 0.7).toFixed(0) + 'px'); aimEl.classList.toggle('is-out', !inside); }
            }
            if (vfEl) vfEl.classList.toggle('is-out', !!p && !inside);
            const d = t - span.a;
            if (d - sh.lastRec >= 0.1) { sh.lastRec = d; sh.pts.push([+d.toFixed(2), +cam.s.toFixed(3), +(r.x + r.w / 2).toFixed(4), +(r.y + r.w / 2).toFixed(4)]); }
            const pct = sh.all > 0 ? Math.round(sh.good / sh.all * 100) : 0;
            if (pctEl && pctEl.textContent !== pct + '%') pctEl.textContent = pct + '%';
            if (t >= span.b) shootEnd(pct);
        }
        function shootEnd(pct) {
            sh.done = true; paused = true; if (audio) audio.pause(); paintPlay();
            shotEnd.hidden = false;
            shotEnd.querySelector('b').textContent = `框住唱的人 ${pct}%`;
            shotEnd.querySelector('span').textContent = pct >= 80 ? '穩，這段可以直接用。' : pct >= 50 ? '有幾下晃出去，不過能用。' : '手有點抖，人常常跑出畫面。';
            sh.pct = pct;
        }
        function shootAgain() {
            Object.assign(sh, { good: 0, all: 0, pts: [], lastRec: -1, done: false });
            shotEnd.hidden = true; cam.s = 1.6; shotSpan(true);
            paused = false; if (audio) audio.play().catch(() => {}); else t0 = performance.now() - span.a * 1000; paintPlay();
        }
        if (shoot) {
            const frameEl = root.querySelector('.rmv-frame');
            frameEl.classList.add('is-shoot');
            // 指到哪：換算成片場上的比例（片場不放大，直接照它的框量）
            const aimAt = (e) => { const el = sceneEl() || stage, b = el.getBoundingClientRect(); if (!b.width || !b.height) return; sh.aim = { x: clamp((e.clientX - b.left) / b.width, 0, 1), y: clamp((e.clientY - b.top) / b.height, 0, 1) }; };
            frameEl.addEventListener('pointermove', (e) => {
                if (sh.done || e.target.closest('button')) return;
                if (e.pointerType !== 'mouse' && !sh.touch) return;   // 手指：按著拖才動
                aimAt(e);
            });
            frameEl.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || sh.done) return; if (e.pointerType !== 'mouse') { sh.touch = true; try { frameEl.setPointerCapture(e.pointerId); } catch (x) {} } aimAt(e); });
            const up = () => { sh.touch = false; };
            frameEl.addEventListener('pointerup', up); frameEl.addEventListener('pointercancel', up);
            frameEl.addEventListener('wheel', (e) => { if (sh.done) return; e.preventDefault(); cam.s = clamp(cam.s * (e.deltaY < 0 ? 1.08 : 1 / 1.08), 1, 2.6); }, { passive: false });
            root.querySelectorAll('[data-z]').forEach(b => b.addEventListener('click', () => { cam.s = clamp(cam.s * (b.dataset.z === '1' ? 1.2 : 1 / 1.2), 1, 2.6); }));
            root.querySelector('.rmv-shot-again').addEventListener('click', shootAgain);
            root.querySelector('.rmv-shot-keep').addEventListener('click', () => { const r = { sec: span.i, pts: sh.pts.slice(), at: Date.now() }; try { shoot.onDone(r, sh.pct || 0); } catch (e) { console.warn('[RAW MV] 掌鏡存不起來', e); } close(); });
        }

        // ── 控制列
        const bar = root.querySelector('.rmv-track'), timeEl = root.querySelector('.rmv-time');
        const mmss = (x) => Math.floor(x / 60) + ':' + String(Math.floor(x % 60)).padStart(2, '0');
        function paintPlay() { root.querySelector('.rmv-play').innerHTML = fa(paused ? 'fa-play' : 'fa-pause'); }
        function togglePlay() {
            if (ended) { again(); return; }
            paused = !paused;
            if (audio) { if (paused) audio.pause(); else audio.play().catch(() => {}); }
            else if (paused) pauseAt = now(); else t0 = performance.now() - pauseAt * 1000;
            paintPlay();
        }
        function seek(x) {
            const t = clamp(x, 0, 1) * dur;
            if (audio) audio.currentTime = t; else { t0 = performance.now() - t * 1000; pauseAt = t; }
            if (ended && x < 0.99) { ended = false; endEl.hidden = true; paused = false; if (audio) audio.play().catch(() => {}); paintPlay(); }   // 播完後點進度條＝從那裡接著看
        }
        function finish() { if (shoot) { if (sh && !sh.done) shootEnd(sh.all > 0 ? Math.round(sh.good / sh.all * 100) : 0); return; } ended = true; paused = true; paintPlay(); endEl.hidden = false; }
        // 再看一次：鏡頭直接回開頭的全景（不從結尾的特寫一路甩回來）、舞從頭排
        function again() { ended = false; endEl.hidden = true; Object.assign(cam, { s: 1, x: 0.5, y: 0.5 }); lastK = null; if (room && room.replan) room.replan(); seek(0); paused = false; if (audio) audio.play().catch(() => {}); else t0 = performance.now(); paintPlay(); }
        root.querySelector('.rmv-play').addEventListener('click', togglePlay);
        root.querySelector('.rmv-again').addEventListener('click', again);
        root.querySelectorAll('.rmv-close').forEach(b => b.addEventListener('click', close));
        if (!shoot) bar.addEventListener('click', (e) => { const r = bar.getBoundingClientRect(); seek((e.clientX - r.left) / r.width); });
        bar.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); seek((now() + (e.key === 'ArrowLeft' ? -5 : 5)) / dur); } });

        function frame(ms) {
            if (!alive) return;
            raf = requestAnimationFrame(frame);
            const dt = Math.min(0.1, (ms - lastF) / 1000); lastF = ms;
            roomTick(ms);
            const t = now();
            if (!audio && !paused && !ended && !shoot && t >= dur) finish();
            applyCam(dt, Math.min(t, dur));
            bar.firstChild.style.width = (clamp(t / dur, 0, 1) * 100) + '%';
            const tt = mmss(Math.min(t, dur)) + ' / ' + mmss(dur);
            if (timeEl.textContent !== tt) timeEl.textContent = tt;
        }
        raf = requestAnimationFrame(frame);

        function close() {
            if (!alive) return;
            alive = false;
            cancelAnimationFrame(raf);
            if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
            if (url) URL.revokeObjectURL(url);
            if (room) room.destroy();
            root.remove();
            if (o.onClose) o.onClose();
        }
        return { close, get _secs() { return secs; }, get _cam() { return Object.assign({}, cam); } };   // _secs、_cam：測試用
    }

    win.OS_RAW_MV = { play, sections };
    if (win !== window) window.OS_RAW_MV = win.OS_RAW_MV;
})();
