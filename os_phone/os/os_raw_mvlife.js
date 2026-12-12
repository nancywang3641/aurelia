// ----------------------------------------------------------------
// [檔案] os_raw_mvlife.js（素顏企劃：生活版、立繪版 MV）
//   舞曲走舞台跳舞（os_raw_mv.js）；這支播另外兩種，由 mv.style 決定：
//     life＝每段一個生活場景（客廳、錄音間、MV 場景…），一兩個人照動作工坊的動作演（os_motion_play.js，打開才載），
//           歌詞是字卡：一般段落＝紙卡、字一個個浮上來，鏡頭慢慢推向那段的主角；副歌＝貼紙字一塊塊彈出，每唱一行鏡頭一下放大到一個人。
//           劇本（每段在哪、誰、做什麼動作）是 mv.life，錄音室那通模型寫的；沒寫到的段落接上一段的場景。
//     photo＝成員照片（試鏡照）當立繪慢慢推近，歌詞一行行從左邊滑進來；誰唱那段放誰，全員唱就一行換一個人。不叫模型。
//     劇情插圖：劇本那通也給最近畫過的 30 張劇情插圖（描述），模型可以讓某段改用插圖當背景（place＝p 幾），存 scene.pic＝圖庫那張的鑰匙。
//   外框、進度條、結尾那兩顆跟舞台版共用（css/os_raw_studio.css 的 .rmv-*），這支只管畫面裡面那格。
//   play(host, o) → { close }。o：{ song, blob, lyrics, members, charOf, photoOf, secKey, partName, mv, sceneUrl, esc, fa, onClose }
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const SCRIPT = (document.currentScript && document.currentScript.src) || '';
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const ease = (x) => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    const SF = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/';
    // 生活版能去的地方：阿洛畫的七間＋MV 場景六個（OS_RAW_MVBLOCK.SCENES）
    const ROOMS = [
        { id: 'living', name: '宿舍客廳', url: SF + 'week_v1/rest.webp' },
        { id: 'practice', name: '練習室', url: SF + 'week_v1/dance.webp' },
        { id: 'booth', name: '錄音間', url: SF + 'week_v1/vocal.webp' },
        { id: 'mirror', name: '形象課教室（大鏡子、相機腳架）', url: SF + 'week_v1/charm.webp' },
        { id: 'lounge', name: '訪談角落（扶手椅、立燈）', url: SF + 'week_v1/talk.webp' },
        { id: 'photo', name: '攝影棚', url: SF + 'week_v1/photo.webp' },
        { id: 'stage', name: '小劇場舞台', url: SF + 'week_v1/stage.webp' },
    ];
    function places() {
        const BLK = win.OS_RAW_MVBLOCK || window.OS_RAW_MVBLOCK;
        return ROOMS.concat(BLK && BLK.SCENES ? BLK.SCENES.map(s => ({ id: s.id, name: s.name, url: s.url })) : []);
    }

    // 劇情插圖（12-11）：劇情播放器圖庫 scene_cache 裡畫過的圖，最近用過的 30 張連當初的描述一起給模型挑，挑到的那段拿它當背景。
    //   只讀小帳（getAllMeta 不帶圖）；圖要播的時候才讀那一張
    const PIC_MAX = 30;
    async function pics() {
        const VC = win.VN_Cache || window.VN_Cache;
        if (!VC || !VC.getAllMeta) return [];
        let all = [];
        try { all = await VC.getAllMeta('scene_cache', { partial: true }); } catch (e) { return []; }
        return all.filter(x => x && x.hasUrl && x.prompt).sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0)).slice(0, PIC_MAX)
            .map((x, i) => ({ id: 'p' + (i + 1), key: x.key, about: String(x.prompt).replace(/\s+/g, ' ').slice(0, 160) }));
    }
    async function picUrl(key) {
        const VC = win.VN_Cache || window.VN_Cache;
        if (!VC || !VC.getRaw || !key) return '';
        try {
            const rec = await VC.getRaw('scene_cache', key), u = rec && rec.url;
            if (!u) return '';
            if (typeof u === 'string' && u.startsWith('data:')) return URL.createObjectURL(await (await fetch(u)).blob());   // 大張 data: 換成 blob:，背景樣式別塞幾 MB 的字
            return typeof u === 'string' ? u : (u instanceof Blob ? URL.createObjectURL(u) : '');
        } catch (e) { return ''; }
    }

    // 動作播放器 131KB：打開生活版才載（同後院 os_farm.js 的做法，版本號照抄這支的）
    let loading = null;
    function loadPlayer() {
        if (win.OS_MOTION_PLAY || window.OS_MOTION_PLAY) return Promise.resolve(win.OS_MOTION_PLAY || window.OS_MOTION_PLAY);
        if (!loading) loading = new Promise((resolve, reject) => {
            const qs = SCRIPT.indexOf('?') >= 0 ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
            const src = SCRIPT ? SCRIPT.replace(/[?#].*$/, '').replace(/os_raw_mvlife\.js$/, 'os_motion_play.js') + qs : 'os_phone/os/os_motion_play.js';
            const s = document.createElement('script');
            s.src = src; s.async = false;
            s.onload = () => resolve(win.OS_MOTION_PLAY || window.OS_MOTION_PLAY);
            s.onerror = () => { loading = null; reject(new Error('動作播放器載不到')); };
            document.head.appendChild(s);
        });
        return loading;
    }

    function play(host, o) {
        const esc = o.esc || (x => String(x == null ? '' : x)), fa = o.fa || (n => `<i class="fa-solid ${n}"></i>`);
        const song = o.song || {}, mv = o.mv || {}, parts = song.parts || null, style = mv.style === 'photo' ? 'photo' : 'life';
        const members = (o.members || []).slice(0, 5);
        const life = mv.life && Array.isArray(mv.life.scenes) ? mv.life : { scenes: [] };
        const MVP = win.OS_RAW_MV || window.OS_RAW_MV, BLK = win.OS_RAW_MVBLOCK || window.OS_RAW_MVBLOCK;
        const root = document.createElement('div');
        root.className = 'rmv rml is-' + style;
        root.innerHTML = `<div class="rmv-frame"><div class="rmv-stage"><div class="rml-cam"><div class="rml-bg"></div><div class="rml-bg is-next"></div><svg class="rml-svg" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMax meet"></svg><div class="rml-photo"><i></i></div></div><div class="rml-fx"></div></div><div class="rmv-vignette"></div>
  <div class="rmv-title"><b>${esc(song.title || '主打')}</b><span>Official MV${mv.grade ? '・' + esc(mv.grade) : ''}</span></div>
  <button type="button" class="rmv-close" aria-label="關閉 MV">${fa('fa-xmark')}</button>
  <div class="rml-wait">${fa('fa-spinner fa-spin')}片場準備中</div>
  <div class="rmv-end" hidden><button type="button" class="rmv-again">${fa('fa-rotate-right')}再看一次</button><button type="button" class="rmv-close rmv-end-x">${fa('fa-xmark')}關閉</button></div>
</div>
<div class="rmv-bar"><button type="button" class="rmv-play" aria-label="播放／暫停">${fa('fa-pause')}</button><div class="rmv-track" role="slider" aria-label="播放進度" tabindex="0"><i></i></div><span class="rmv-time">0:00</span>${o.blob ? '' : '<small class="rmv-mute">這首的音檔不在這台裝置上，靜音播放</small>'}</div>`;
        host.appendChild(root);
        const stage = root.querySelector('.rmv-stage'), camEl = root.querySelector('.rml-cam'), svgEl = root.querySelector('.rml-svg'), fx = root.querySelector('.rml-fx');
        const bgs = root.querySelectorAll('.rml-bg'), photoEl = root.querySelector('.rml-photo'), endEl = root.querySelector('.rmv-end'), waitEl = root.querySelector('.rml-wait');
        let alive = true, raf = 0;

        // ── 聲音和時間（同舞台版）
        let url = '', audio = null, dur = 150, t0 = performance.now(), paused = false, pauseAt = 0, ended = false;
        let secs = [];
        const resec = () => { secs = BLK && BLK.secList ? BLK.secList(o.lyrics, o.secKey, parts, dur) : (MVP ? MVP.sections(o.lyrics, dur, o.secKey) : []).map((s, i) => Object.assign({ key: (s.k || 'x') + '#' + i }, s)); };
        resec();
        if (o.blob) {
            url = URL.createObjectURL(o.blob);
            audio = new Audio(url);
            audio.preload = 'auto';
            audio.addEventListener('loadedmetadata', () => { if (isFinite(audio.duration) && audio.duration > 5) { dur = audio.duration; resec(); } });
            audio.addEventListener('ended', () => finish());
        }
        const now = () => audio ? audio.currentTime : paused ? pauseAt : (performance.now() - t0) / 1000;
        const lyLines = (o.lyrics && o.lyrics.lines) || [], lyZh = (o.lyrics && o.lyrics.zh) || [];
        const isSec = (l) => /^\s*\[.+\]\s*$/.test(l || '');

        // ── 人：生活版要演到的人照劇本叫衣櫥（同舞台版先叫醒衣櫥）；立繪版拿照片
        const byId = (id) => members.find(m => m.id === id);
        const chars = new Map(), picUrls = new Map(), blobs = [];
        let MP = null, ready = false, rt = null, waking = null;
        async function prep() {
            if (style === 'photo') {
                await Promise.all(members.map(async m => { try { m._ph = o.photoOf ? await o.photoOf(m) : ''; } catch (e) { m._ph = ''; } }));
                ready = true; return;
            }
            try {
                const LE = win.LobbyEmber || window.LobbyEmber;
                if (LE && LE.runtime) { rt = await LE.runtime(); if (rt && rt.asleep && rt.wake) await rt.wake(); try { if (rt && rt.expressions && MP) MP.setExprs(rt.expressions()); } catch (e) {} }
            } catch (e) { console.warn('[RAW MV 生活版] 衣櫥叫不醒', e); }
            await Promise.all(life.scenes.filter(sc => sc.pic && !picUrls.has(sc.pic)).map(async sc => { const u = await picUrl(sc.pic); picUrls.set(sc.pic, u); if (u && u.startsWith('blob:')) blobs.push(u); }));
            const need = new Set();
            life.scenes.forEach(s => (s.who || []).forEach(id => need.add(id)));
            if (!need.size && members[0]) need.add(members[0].id);
            await Promise.all([...need].map(async id => { const m = byId(id); if (!m || !o.charOf) return; try { const c = await o.charOf(m); if (c) chars.set(id, c); } catch (e) {} }));
            ready = true;
        }
        (async () => {
            try { if (style === 'life') MP = await loadPlayer(); } catch (e) { console.warn('[RAW MV 生活版]', e); }
            await prep();
            if (!alive) return;
            waitEl.hidden = true;
            if (audio) audio.play().catch(() => { paused = true; paintPlay(); }); else t0 = performance.now();
        })();

        // ── 劇本：這一段演哪一場（沒寫到的接上一段）
        const placeOf = (id) => places().find(p => p.id === id) || places()[0];
        const fallback = () => ({ place: 'living', who: members[0] ? [members[0].id] : [], focus: 0, motion: MP ? MP.builtin()[0] : null });
        const sceneByKey = {};
        life.scenes.forEach(s => { if (s && s.key) sceneByKey[s.key] = s; });
        function sceneAt(i) {
            for (let j = i; j >= 0; j--) { const s = secs[j] && sceneByKey[secs[j].key]; if (s) return s; }
            for (let j = i + 1; j < secs.length; j++) { const s = secs[j] && sceneByKey[secs[j].key]; if (s) return s; }
            return fallback();
        }
        const secIdx = (t) => { let i = secs.findIndex(s => t >= s.start && t < s.end); return i < 0 ? secs.length - 1 : i; };
        const lineAt = (sec, t) => { let ln = null, n = -1; (sec.lines || []).forEach((x, j) => { if (x.t != null && x.t <= t) { ln = x; n = j; } }); return ln ? { i: ln.i, n, t: ln.t } : null; };
        const whoSings = (sec) => { const v = sec && sec.sing; return v === 'all' || !v ? members.map(m => m.id) : v; };

        // ── 背景：換場景時淡入（兩張輪流）
        let bgNow = '', bgFlip = 0;
        function setBg(u) {
            if (!u || u === bgNow) return;
            bgNow = u; bgFlip = 1 - bgFlip;
            const a = bgs[bgFlip], b = bgs[1 - bgFlip];
            a.style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")';
            a.classList.add('is-on'); b.classList.remove('is-on');
        }

        // ── 字卡：一般段落＝紙卡（A），副歌＝貼紙（B）；立繪版＝左邊一行行滑進來（D）
        let cardKey = '';
        function paintCard(sec, t) {
            const ln = lineAt(sec, t), chorus = sec.k === 'ch';
            const key = (ln ? ln.i : 'none') + '|' + sec.key;
            if (key === cardKey) return;
            cardKey = key;
            const text = ln ? String(lyLines[ln.i] || '') : '', zh = ln && lyZh[ln.i] && !isSec(lyZh[ln.i]) ? String(lyZh[ln.i]) : '';
            if (style === 'photo') {
                const box = fx.querySelector('.rml-pv') || fx.appendChild(Object.assign(document.createElement('div'), { className: 'rml-pv' }));
                box.querySelectorAll('.rml-pv-ln').forEach((e, j, all) => { e.classList.remove('is-on'); e.classList.add('is-old'); if (all.length - j > 1) e.remove(); });
                const old = box.querySelector('.rml-pv-zh'); if (old) old.remove();
                if (!text) { if (!ln && sec.k === 'in') addTitle(box); return; }
                box.querySelectorAll('.rml-tt').forEach(x => x.remove());   // 前奏的片名卡：開唱就收
                const e = document.createElement('div'); e.className = 'rml-pv-ln'; e.textContent = text; box.appendChild(e);
                if (zh) { const z = document.createElement('div'); z.className = 'rml-pv-zh'; z.textContent = zh; box.appendChild(z); }
                requestAnimationFrame(() => requestAnimationFrame(() => e.classList.add('is-on')));
                return;
            }
            fx.textContent = '';
            if (!text) { if (sec.k === 'in') addTitle(fx); return; }
            if (!chorus) {
                const card = document.createElement('div'); card.className = 'rml-ca';
                const l = document.createElement('div'); l.className = 'rml-ca-ln';
                [...text].forEach((ch, i) => { const sp = document.createElement('span'); sp.textContent = ch === ' ' ? ' ' : ch; sp.style.transitionDelay = (i * 45) + 'ms'; l.appendChild(sp); });
                card.appendChild(l);
                if (zh) { const z = document.createElement('div'); z.className = 'rml-ca-zh'; z.textContent = zh; card.appendChild(z); }
                fx.appendChild(card);
                requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('is-on')));
            } else {
                // 貼紙貼在放大那個人的另一邊
                const side = focusSide(sec, ln);
                const words = text.split(/\s+/).filter(Boolean).slice(0, 6);
                words.forEach((w, i) => {
                    const e = document.createElement('div'); e.className = 'rml-stk is-c' + (i % 3);
                    e.textContent = w;
                    const row = i % 3, col = Math.floor(i / 3);
                    e.style.left = (side > 0 ? 4 + col * 14 + (row % 2) * 5 : 60 + col * 14 + (row % 2) * 5) + '%';
                    e.style.top = (12 + row * 15 + col * 6) + '%';
                    e.style.setProperty('--r', ((i % 2 ? 5 : -5) + (row - 1) * 2) + 'deg');
                    e.style.animationDelay = (i * 0.22) + 's';
                    fx.appendChild(e);
                });
                if (zh) { const z = document.createElement('div'); z.className = 'rml-stk-zh'; z.textContent = zh; fx.appendChild(z); }
            }
        }
        function addTitle(box) {
            const t = document.createElement('div'); t.className = 'rml-tt';
            t.innerHTML = `<b>${esc(song.title || '主打')}</b><span>${esc(members.map(m => m.name).join(' · '))}</span>`;
            box.appendChild(t);
        }

        // ── 鏡頭：一般段落慢慢推向主角；副歌每一行一開頭一下放大到一個人（輪流），行跟行之間退回一點
        const cam = { s: 1, x: 0.5, y: 0.6 };
        let lastF = performance.now();
        // 人在畫面上哪裡（0～1）：畫完那一格量 g[data-who]
        function personAt(i) {
            const g = svgEl.querySelector('g[data-who="' + i + '"]');
            if (!g) return null;
            const s = stage.getBoundingClientRect(), r = g.getBoundingClientRect();
            if (!r.width || !s.width) return null;
            // 量到的是放大後的位置：換回沒放大的片場座標
            const k = cam.s, tx = parseFloat(camEl.dataset.tx || 0), ty = parseFloat(camEl.dataset.ty || 0);
            const cx = ((r.left + r.width / 2 - s.left) - tx) / k / s.width, cy = ((r.top + r.height * 0.42 - s.top) - ty) / k / s.height;
            return { x: cx, y: cy };
        }
        function focusSide(sec, ln) {
            const sc = sceneAt(secs.indexOf(sec)), n = (sc.who || []).length;
            if (n < 2) return 1;
            const who = ln ? (ln.n % 2) : (sc.focus || 0);
            return who === 0 ? 1 : -1;   // 放大左邊那位＝貼紙貼右邊
        }
        function camTarget(sec, t, sc) {
            const n = Math.max(1, (sc.who || []).length), into = t - sec.start, len = Math.max(1, sec.end - sec.start), u = clamp(into / len, 0, 1);
            if (style === 'photo') return { s: 1 + 0.08 * u, x: 0.5, y: 0.5, k: 1.2 };
            if (sec.k === 'in' || sec.k === 'out') return { s: 1 + 0.08 * u, x: 0.5, y: 0.62, k: 1.2 };
            if (sec.k === 'ch') {
                const ln = lineAt(sec, t);
                const who = n > 1 ? (ln ? ln.n % 2 : 0) : 0, p = personAt(who) || { x: 0.5, y: 0.55 };
                const since = ln ? t - ln.t : 99;
                const pop = since < 0.35 ? 1.12 + 0.45 * ease(since / 0.35) : since < 2.6 ? 1.57 : 1.4;   // 放大到上半身就好，再近頭會被切掉
                return { s: ln ? pop : 1.12, x: p.x, y: p.y, k: since < 0.35 ? 14 : 3 };
            }
            const p = personAt(n > 1 ? (sc.focus || 0) : 0) || { x: 0.5, y: 0.55 };
            return { s: 1.05 + 0.32 * ease(u), x: 0.5 + (p.x - 0.5) * (0.35 + 0.65 * u), y: 0.6 + (p.y - 0.6) * (0.35 + 0.65 * u), k: 2.2 };
        }

        // ── 立繪版：誰唱那段放誰；全員唱一行換一個人
        let phNow = '';
        function paintPhoto(sec, t) {
            const ids = whoSings(sec), ln = lineAt(sec, t), id = ids[(ln ? ln.n : 0) % Math.max(1, ids.length)];
            const m = byId(id) || members[0];
            const u = (m && m._ph) || '';
            const key = (m ? m.id : '') + '|' + u;
            if (key === phNow) return;
            phNow = key;
            const i = photoEl.querySelector('i');
            photoEl.classList.remove('is-on');
            void photoEl.offsetWidth;
            i.style.backgroundImage = u ? 'url("' + u.replace(/"/g, '%22') + '")' : '';
            i.textContent = u ? '' : (m ? String(m.name || '').slice(-1) : '');
            photoEl.classList.add('is-on');
        }

        // ── 每一格
        let curScene = null, sceneT = 0, lastDraw = 0;
        function frame(ms) {
            if (!alive) return;
            raf = requestAnimationFrame(frame);
            const dt = Math.min(0.1, (ms - lastF) / 1000); lastF = ms;
            if (!ready) return;
            const t = now();
            if (!audio && !paused && !ended && t >= dur) finish();
            const i = secIdx(t), sec = secs[i];
            if (!sec) return;
            if (style === 'photo') {
                setBg(BLK && mv.block ? (BLK.SCENES.find(x => x.id === (mv.block.scene && mv.block.scene.id)) || BLK.SCENES[2]).url : (BLK ? BLK.SCENES[2].url : ROOMS[0].url));
                paintPhoto(sec, t);
            } else {
                const sc = sceneAt(i);
                if (sc !== curScene) { curScene = sc; sceneT = t; }
                setBg((sc.pic && picUrls.get(sc.pic)) || (placeOf(sc.place) || {}).url);
                // 小人一秒 30 格；動作照這一場從頭算（一直重播的動作照圈數走）
                // 衣櫥的共用面板沒人畫時會睡（lobby_ember.js），播到一半睡著＝畫人丟錯、畫面停在上一場：叫醒前這幾格不畫人（同 os_raw_mv.js）
                if (rt && rt.asleep && rt.wake) { if (!waking) waking = rt.wake().catch(e => console.warn('[RAW MV 生活版] 衣櫥叫不醒', e)).finally(() => { waking = null; }); }
                else if (MP && sc.motion && ms - lastDraw > 33) {
                    lastDraw = ms;
                    const list = (sc.who || []).map(id => chars.get(id)).filter(Boolean);
                    if (list.length) { try { MP.render(svgEl, sc.motion.people === 2 && list.length < 2 ? Object.assign({}, sc.motion, { people: 1, tracks: sc.motion.tracks.slice(0, 1) }) : sc.motion, list, Math.max(0, t - sceneT)); } catch (e) { if (!frame.warned) { frame.warned = true; console.warn('[RAW MV 生活版] 這一格沒畫成', e); } } }
                }
            }
            paintCard(sec, t);
            const tg = camTarget(sec, t, curScene || {}), a = 1 - Math.exp(-dt * tg.k);
            cam.s += (tg.s - cam.s) * a; cam.x += (tg.x - cam.x) * a; cam.y += (tg.y - cam.y) * a;
            const W = stage.offsetWidth, H = stage.offsetHeight;
            let tx = W / 2 - cam.x * W * cam.s, ty = H / 2 - cam.y * H * cam.s;
            tx = clamp(tx, W - W * cam.s, 0); ty = clamp(ty, H - H * cam.s, 0);
            camEl.dataset.tx = tx; camEl.dataset.ty = ty;
            camEl.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${cam.s.toFixed(3)})`;
            paintBar(t);
        }
        raf = requestAnimationFrame(frame);

        // ── 控制列（同舞台版）
        const bar = root.querySelector('.rmv-track'), timeEl = root.querySelector('.rmv-time');
        const mmss = (x) => Math.floor(x / 60) + ':' + String(Math.floor(x % 60)).padStart(2, '0');
        let lastBar = '';
        function paintBar(t) { const p = clamp(t / dur, 0, 1); bar.firstChild.style.width = (p * 100).toFixed(2) + '%'; const s = mmss(t) + ' / ' + mmss(dur); if (s !== lastBar) { lastBar = s; timeEl.textContent = s; } }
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
            cardKey = ''; curScene = null;
            if (ended && x < 0.99) { ended = false; endEl.hidden = true; paused = false; if (audio) audio.play().catch(() => {}); paintPlay(); }
        }
        function finish() { ended = true; paused = true; paintPlay(); endEl.hidden = false; }
        function again() { ended = false; endEl.hidden = true; Object.assign(cam, { s: 1, x: 0.5, y: 0.6 }); cardKey = ''; curScene = null; phNow = ''; seek(0); paused = false; if (audio) audio.play().catch(() => {}); else t0 = performance.now(); paintPlay(); }
        root.querySelector('.rmv-play').addEventListener('click', togglePlay);
        root.querySelector('.rmv-again').addEventListener('click', again);
        root.querySelectorAll('.rmv-close').forEach(b => b.addEventListener('click', close));
        let barDrag = false;
        const barAt = (e) => { const r = bar.getBoundingClientRect(); seek((e.clientX - r.left) / (r.width || 1)); };
        bar.addEventListener('pointerdown', (e) => { barDrag = true; try { bar.setPointerCapture(e.pointerId); } catch (x) {} barAt(e); });
        bar.addEventListener('pointermove', (e) => { if (barDrag) barAt(e); });
        bar.addEventListener('pointerup', () => { barDrag = false; }); bar.addEventListener('pointercancel', () => { barDrag = false; });
        bar.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); seek((now() + (e.key === 'ArrowLeft' ? -5 : 5)) / dur); } });
        const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === ' ' && e.target === document.body) { e.preventDefault(); togglePlay(); } };
        document.addEventListener('keydown', onKey, true);

        function close() {
            if (!alive) return;
            alive = false;
            cancelAnimationFrame(raf);
            document.removeEventListener('keydown', onKey, true);
            if (audio) { try { audio.pause(); } catch (e) {} audio.src = ''; }
            if (url) URL.revokeObjectURL(url);
            blobs.forEach(u => { try { URL.revokeObjectURL(u); } catch (e) {} });
            root.remove();
            try { o.onClose && o.onClose(); } catch (e) {}
        }
        return { close, get _secs() { return secs; }, get _cam() { return cam; } };
    }

    // 給錄音室那通模型看的：能去哪些地方、這首有哪些段落
    function brief(lyrics, secKey, parts) {
        const BLK = win.OS_RAW_MVBLOCK || window.OS_RAW_MVBLOCK;
        const list = BLK && BLK.secList ? BLK.secList(lyrics, secKey, parts, 150) : [];
        const lines = (lyrics && lyrics.lines) || [], zh = (lyrics && lyrics.zh) || [];
        return {
            places: places().map(p => p.id + '＝' + p.name).join('、'),
            secs: list.map(s => ({ key: s.key, name: s.name, lines: (s.lines || []).map(x => String(lines[x.i] || '') + (zh[x.i] ? '（' + zh[x.i] + '）' : '')).slice(0, 6) })),
        };
    }
    // 劇本一份動輒上萬字、二三十個動作，模型常寫壞一兩處就整份 JSON.parse 失敗（一通的錢白花）。
    // fixJson 補常見寫法錯：字串裡沒跳脫的引號和換行、沒加引號的鍵（工坊規矩的範例本身就是 {dx:-25}）、
    // 註解、多出來的逗號、漏掉的逗號、.5 這種數字、引號外的裸字
    function fixJson(t) {
        const n = t.length, WS = /\s/;
        let o = '', inStr = false, last = '', lastComma = -1;
        const isEnd = (c) => c === '"' || c === '}' || c === ']' || /[\w.]/.test(c);
        const val = (piece) => { if (last && isEnd(last) && last !== ':' ) { o += ','; } o += piece; };
        for (let i = 0; i < n; i++) {
            const c = t[i];
            if (inStr) {
                if (c === '\\') { o += c + (t[i + 1] || ''); i++; continue; }
                if (c === '"') {
                    let k = i + 1; while (k < n && WS.test(t[k])) k++;
                    const nx = t[k];
                    // 後面接 , : } ] 或下一個 "鍵": 才是真的收尾（後者＝漏了逗號）；其他是字裡的引號
                    const close = k >= n || nx === ',' || nx === ':' || nx === '}' || nx === ']' || (nx === '"' && /^"[^"\n]{0,40}"\s*:/.test(t.slice(k, k + 48)));
                    if (close) { inStr = false; o += '"'; last = '"'; } else o += '\\"';
                    continue;
                }
                if (c === '\n') { o += '\\n'; continue; }
                if (c === '\r') continue;
                if (c === '\t') { o += '\\t'; continue; }
                o += c; continue;
            }
            if (WS.test(c)) { o += c; continue; }
            if (c === '/' && t[i + 1] === '/') { while (i < n && t[i] !== '\n') i++; continue; }
            if (c === '/' && t[i + 1] === '*') { const e = t.indexOf('*/', i + 2); i = e < 0 ? n : e + 1; continue; }
            if (c === '"') { val('"'); inStr = true; continue; }
            if (c === ',') { if (last === ',' || last === '{' || last === '[' || !last) continue; lastComma = o.length; o += ','; last = ','; continue; }
            if (c === '}' || c === ']') { if (last === ',') { o = o.slice(0, lastComma) + o.slice(lastComma + 1); } o += c; last = c; continue; }
            if (c === ':') { o += c; last = ':'; continue; }
            if (c === '{' || c === '[') { val(c); last = c; continue; }
            if (/[A-Za-z_$]/.test(c)) {
                let k = i; while (k < n && /[\w$]/.test(t[k])) k++;
                const w = t.slice(i, k); let m = k; while (m < n && WS.test(t[m])) m++;
                if (t[m] === ':') val('"' + w + '"');
                else val(/^(true|false|null)$/.test(w) ? w : JSON.stringify(w));
                last = '"'; i = k - 1; continue;
            }
            if (/[-+.\d]/.test(c)) {
                let k = i; while (k < n && /[-+.\deE]/.test(t[k])) k++;
                let num = t.slice(i, k).replace(/^\+/, '').replace(/^(-?)\./, '$10.').replace(/\.$/, '');
                if (!/^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(num)) num = String(parseFloat(num) || 0);
                val(num); last = '0'; i = k - 1;
                while (i + 1 < n && !WS.test(t[i + 1]) && !/[,}\]:"]/.test(t[i + 1])) i++;   // 3秒、300px 這種單位丟掉
                continue;
            }
            // 引號外的中文或怪字：丟掉
        }
        return o;
    }
    // 先照規矩讀、再補過讀；整份還是壞的就一場一場撈，寫壞的那場丟掉、其他照收
    function looseParse(s) {
        try { return JSON.parse(s); } catch (e) {}
        const f = fixJson(s);
        try { return JSON.parse(f); } catch (e) {}
        // 每場從 {"key": 切開（括號爛掉也不會吞到下一場），每段從尾巴往前找一個 } 讀得通就收
        const starts = [], re = /\{\s*"key"\s*:/g;
        let m;
        while ((m = re.exec(f))) starts.push(m.index);
        if (!starts.length) throw new Error('模型回的劇本讀不懂');
        const scenes = [];
        starts.forEach((st, k) => {
            const seg = f.slice(st, k + 1 < starts.length ? starts[k + 1] : f.length);
            let e = seg.length;
            for (let tries = 0; tries < 6; tries++) {
                e = seg.lastIndexOf('}', e - 1);
                if (e < 0) break;
                try { const o = JSON.parse(seg.slice(0, e + 1)); if (o && o.key) { scenes.push(o); break; } } catch (err) {}
            }
        });
        const tm = f.match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
        console.warn('[RAW 生活版] 劇本有寫壞的地方，一場一場撈回 ' + scenes.length + ' 場');
        return { title: tm ? JSON.parse('"' + tm[1] + '"') : '', scenes };
    }
    // 讀模型回的劇本：{ title, scenes:[{ key, place, who:[名字], focus, motion }] } → 存檔那份（who 換成團員 id、動作照工坊規矩整理）
    async function parse(txt, members, picList) {
        const MP = await loadPlayer();
        const s = String(txt || '').replace(/```(?:json)?/gi, ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
        if (a < 0 || b <= a) throw new Error('模型回的不是劇本');
        const j = looseParse(s.slice(a, b + 1));
        const ok = new Set(places().map(p => p.id));
        const idOf = (n) => { const m = members.find(x => x.name === n || x.id === n); return m ? m.id : null; };
        const scenes = (Array.isArray(j.scenes) ? j.scenes : []).map(x => {
            if (!x || !x.key || !x.motion) return null;
            const who = (Array.isArray(x.who) ? x.who : [x.who]).map(idOf).filter(Boolean).slice(0, 2);
            if (!who.length) return null;
            let motion;
            try { motion = MP.prep(Object.assign({}, x.motion, { people: who.length })); } catch (e) { return null; }
            delete motion.objects;   // 物件（家具、車）要她在工坊畫過才有；劇本裡的不收
            const fi = Math.max(0, who.indexOf(idOf(x.focus)));
            const pic = (picList || []).find(p => p.id === x.place);
            return Object.assign({ key: String(x.key), place: ok.has(x.place) ? x.place : 'living', who, focus: fi, motion, what: String(x.what || '').slice(0, 40) }, pic ? { pic: pic.key } : {});
        }).filter(Boolean);
        if (!scenes.length) throw new Error('劇本裡沒有能演的場景');
        return { title: String(j.title || '').slice(0, 20), scenes, at: Date.now() };
    }

    const api = { play, places, pics, brief, parse, loadPlayer, ROOMS, looseParse };
    win.OS_RAW_MVLIFE = api; window.OS_RAW_MVLIFE = api;
})();
