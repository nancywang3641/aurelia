// ----------------------------------------------------------------
// [檔案] os_raw_mv.js（素顏企劃：看主打的 MV）
//   課表「拍 MV」拍完（OS_RAW.mvOf(歌 id).state === 'done'），錄音室 CD 盒按「看 MV」開這支。
//   畫面＝練習室那套（os_raw_office.js 的 reh：小人照小人專案的走位檔 DANCE_SHOW 一起跳），開 mv 模式：跳完馬上再來、中心位站最前面中間。
//   這支不畫人、不算舞步，只做三件事：
//     ① 配上主打的音檔（錄音室存的那份；拿不到就照時間靜音走）；
//     ② 照歌的段落運鏡：主歌推近唱那段的人、副歌拉遠拍全團慢慢左右移（進副歌震一下）、橋段慢慢繞著中心位、前奏尾奏從全景慢慢推；
//        段落和誰唱哪段照錄音室歌上存的 parts（跟歌詞紙、CD 盒拍立得同一份），時間有 Suno 對好的每行時間就照它，沒有就照行數平均分；
//     ③ 底下字幕：有每行時間就跟著唱到哪一行，沒有就寫這段是誰在唱。
//   play(host, o) → { close }。o：{ song, blob, lyrics: { lines, zh, times }, members, charOf, exprOf, secKey, partName, mv, esc, fa, onClose }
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
        const order = () => { const c = mv.center || (parts && parts.center); const ids = members.map(m => m.id); return c && ids.includes(c) ? [c].concat(ids.filter(x => x !== c)) : ids; };
        const root = document.createElement('div');
        root.className = 'rmv';
        root.innerHTML = `<div class="rmv-frame"><div class="rmv-stage"></div><div class="rmv-vignette"></div>
  <div class="rmv-title"><b>${esc(song.title || '主打')}</b><span>Official MV${mv.grade ? '・' + esc(mv.grade) : ''}</span></div>
  <button type="button" class="rmv-close" aria-label="關閉 MV">${fa('fa-xmark')}</button>
  <div class="rmv-sub" aria-live="off"><span class="rmv-sub-who"></span><b class="rmv-sub-ln"></b><small class="rmv-sub-zh"></small></div>
  <div class="rmv-end" hidden><button type="button" class="rmv-again">${fa('fa-rotate-right')}再看一次</button><button type="button" class="rmv-close rmv-end-x">${fa('fa-xmark')}關閉</button></div>
</div>
<div class="rmv-bar"><button type="button" class="rmv-play" aria-label="播放／暫停">${fa('fa-pause')}</button><div class="rmv-track" role="slider" aria-label="播放進度" tabindex="0"><i></i></div><span class="rmv-time">0:00</span>${o.blob ? '' : '<small class="rmv-mute">這首的音檔不在這台裝置上，靜音播放</small>'}</div>`;
        host.appendChild(root);
        const stage = root.querySelector('.rmv-stage'), sub = root.querySelector('.rmv-sub'), endEl = root.querySelector('.rmv-end');
        const OFF = win.OS_RAW_OFFICE || window.OS_RAW_OFFICE;
        const room = OFF ? OFF.create(stage, { level: 'reh', charOf: o.charOf, exprOf: o.exprOf, mv: true, mvOrder: order }) : null;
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
            audio.addEventListener('loadedmetadata', () => { if (isFinite(audio.duration) && audio.duration > 5) { dur = audio.duration; secs = sections(o.lyrics, dur, o.secKey); } });
            audio.addEventListener('ended', () => finish());
            audio.play().catch(() => { paused = true; paintPlay(); });
        }
        let secs = sections(o.lyrics, dur, o.secKey);
        const now = () => audio ? audio.currentTime : paused ? pauseAt : (performance.now() - t0) / 1000;

        // ── 鏡頭：cam＝{ s 放大, x, y 看哪一點（0～1） }，每格往目標慢慢靠
        const cam = { s: 1, x: 0.5, y: 0.5 };
        let lastK = null, shakeT = -9, raf = 0, lastF = performance.now(), alive = true;
        const avgPos = (ids) => {
            const ps = ids.map(id => room && room.posOf(id)).filter(Boolean);
            if (!ps.length) return null;
            return { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length, h: ps[0].h };
        };
        const whoOf = (k) => { const v = parts && parts[k]; if (!v) return null; if (v === 'all') return 'all'; return Array.isArray(v) ? v : [v]; };
        function target(sec, t) {
            const into = t - sec.start, len = Math.max(1, sec.end - sec.start), u = clamp(into / len, 0, 1);
            const all = members.map(m => m.id), c = order()[0];
            if (sec.k === 'v1' || sec.k === 'v2') {
                const w = whoOf(sec.k);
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
            if (sec.k !== lastK) { if (sec.k === 'ch') shakeT = t; lastK = sec.k; paintSub(sec, t, true); }
            const tg = target(sec, t), a = 1 - Math.exp(-dt * 2.4);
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
            const key = sec.k + '|' + (ln ? ln.i : -1);
            if (!force && key === subKey) return;
            subKey = key;
            sub.querySelector('.rmv-sub-who').textContent = who;
            sub.querySelector('.rmv-sub-ln').textContent = ln ? lines[ln.i] : '';
            sub.querySelector('.rmv-sub-zh').textContent = ln && ly.zh && ly.zh[ln.i] && !isSec(ly.zh[ln.i]) ? ly.zh[ln.i] : '';
            sub.classList.toggle('is-empty', !who && !ln);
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
        function finish() { ended = true; paused = true; paintPlay(); endEl.hidden = false; }
        function again() { ended = false; endEl.hidden = true; seek(0); paused = false; if (audio) audio.play().catch(() => {}); else t0 = performance.now(); paintPlay(); }
        root.querySelector('.rmv-play').addEventListener('click', togglePlay);
        root.querySelector('.rmv-again').addEventListener('click', again);
        root.querySelectorAll('.rmv-close').forEach(b => b.addEventListener('click', close));
        bar.addEventListener('click', (e) => { const r = bar.getBoundingClientRect(); seek((e.clientX - r.left) / r.width); });
        bar.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); seek((now() + (e.key === 'ArrowLeft' ? -5 : 5)) / dur); } });

        function frame(ms) {
            if (!alive) return;
            raf = requestAnimationFrame(frame);
            const dt = Math.min(0.1, (ms - lastF) / 1000); lastF = ms;
            roomTick(ms);
            const t = now();
            if (!audio && !paused && !ended && t >= dur) finish();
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
