// ----------------------------------------------------------------
// [檔案] os_raw_dance.js（素顏企劃：MV 編舞台 OS_RAW_DANCE）
// 主歌、副歌、橋段各一段四拍的舞（＋半拍），MV 裡大家照這段跳；沒編的那段照舊跳衣櫥內建的 dance1／2／3。
//   四格編舞照阿洛的「舞步試排」：一拍一格、拖拳頭和腳、起點、複製上一拍、左右反轉、加半拍、復原，
//   座標、拖的範圍、起點、身體跟著腳算（bodyOf）、存出來的關鍵格（export）都照它；鏡頭那半邊不搬（MV 有自己的掌鏡）。
//   畫面上的小人換成這首的中心（衣櫥小人，照現在這格的姿勢現算），把手畫在衣櫥算出來的拳頭和鞋上。
//   「從影片抓」：MediaPipe 姿勢（點了才從 CDN 載）抓影片裡一小節（4 拍＝2 秒），換算法照本機影片轉舞步小樣，填進八格再自己修。
// 用法：
//   OS_RAW_DANCE.open(host, { song, dance, charOf: () => Promise<衣櫥角色>, esc, fa, toast, onSave(dance), onClose })
//   OS_RAW_DANCE.register(songId, dance) → { ve, ch, br } 有編的那幾段的衣櫥動作名（掛進 OS_RAW_MOVES.ACTIONS）
// 存法：mv.dance＝{ ve|ch|br: { frames: [ { points: [[x,y]×4] } | null ] ×8 } }，第 i 格＝第 i/2 拍（單數是半拍）
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    // ── 照「舞步試排」原檔
    const clamped = (v, a, b) => Math.min(b, Math.max(a, v));
    const mix = (a, b, r) => a + (b - a) * r;
    const smooth = r => r * r * (3 - 2 * r);
    const round = v => Math.round(v * 100) / 100;
    const clone = v => JSON.parse(JSON.stringify(v));
    const PARTS = [
        { id: 'fistLeft', label: '左拳頭', anchor: [100.06, 318], x: [36, 179], y: [133, 358] },
        { id: 'fistRight', label: '右拳頭', anchor: [279.94, 318], x: [201, 344], y: [133, 358] },
        { id: 'footLeft', label: '左腳', anchor: [169.69, 355], x: [101, 202], y: [307, 358] },
        { id: 'footRight', label: '右腳', anchor: [210.31, 355], x: [178, 279], y: [307, 358] }
    ];
    const frameTime = i => i / 8;
    const blank = () => ({ points: PARTS.map(p => p.anchor.slice()) });
    const PRESET = {
        idle: Array.from({ length: 4 }, () => [[0, 0], [0, 0], [0, 0], [0, 0]]),
        step: [
            [[-12, -51], [12, -15], [-30, -2], [4, -14]],
            [[-4, -19], [19, -52], [-7, -12], [29, -1]],
            [[-16, -69], [14, -41], [-22, -4], [8, -23]],
            [[4, -32], [11, -65], [-4, -16], [26, 0]]
        ],
        punch: [
            [[20, -58], [3, -8], [-14, 0], [11, -9]],
            [[6, -135], [9, -31], [-21, 0], [22, -36]],
            [[0, -35], [-16, -81], [-16, -6], [16, 0]],
            [[-5, -19], [0, -144], [-17, -36], [17, 0]]
        ]
    };
    function presetFrames(name) {
        const frames = Array(8).fill(null);
        PRESET[name].forEach((pts, beat) => {
            const f = blank();
            f.points = f.points.map((p, i) => [p[0] + pts[i][0], p[1] + pts[i][1]]);
            frames[beat * 2] = f;
        });
        return frames;
    }
    function bodyOf(points) {
        const rise = Math.min(14, (355 - points[2][1] + 355 - points[3][1]) * .25);
        const x = clamped((points[2][0] + points[3][0] - 380) * .26, -17, 17);
        const tilt = clamped((points[3][1] - points[2][1]) * .15 + x * .2, -8, 8);
        return { x, y: -rise, tilt };
    }
    const enabledOf = (frames) => frames.flatMap((f, i) => f ? [i] : []);
    function around(frames, t) {
        const keys = enabledOf(frames);
        let a = keys[0];
        for (const i of keys) if (frameTime(i) <= t) a = i;
        const b = keys[(keys.indexOf(a) + 1) % keys.length];
        return { a, b };
    }
    function sample(frames, t) {
        const { a, b } = around(frames, t), span = (frameTime(b) - frameTime(a) + 1) % 1;
        const ratio = span ? smooth(clamped(((t - frameTime(a) + 1) % 1) / span, 0, 1)) : 0;
        return { points: frames[a].points.map((p, i) => p.map((v, d) => mix(v, frames[b].points[i][d], ratio))) };
    }
    function valid(frames) {
        return Array.isArray(frames) && frames.length === 8 && !!frames[0] && frames.every((f, i) => f === null ? i % 2 === 1 :
            f && Array.isArray(f.points) && f.points.length === 4 && f.points.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)));
    }
    // 舞步試排的「下載動作 JSON」那份 keys；多補一格 t=1 回到第一拍（衣櫥照 t 取樣、不會自己繞回開頭，最後半拍會停住再跳回去）
    function keysOf(frames) {
        const keys = enabledOf(frames).map(i => {
            const f = frames[i], body = bodyOf(f.points);
            const off = f.points.map(([x, y], n) => ({ dx: round(x - PARTS[n].anchor[0]), dy: round(y - PARTS[n].anchor[1]) }));
            return { t: frameTime(i), body: { dy: round(body.y), rot: round(body.tilt) }, fists: off.slice(0, 2), feet: off.slice(2) };
        });
        keys.push(Object.assign(clone(keys[0]), { t: 1 }));
        return keys;
    }
    // MV 的拍子＝歌的秒數×2（os_raw_mvblock.js planOf 的 bpm 120），一段四拍＝2 秒，跟衣櫥內建那三套一樣長
    const actionOf = (frames, name) => ({ name: name || '自編四拍', len: 2.0, view: 'front', bpm: 120, beats: 4, feet: true, keys: keysOf(frames) });

    const SLOTS = [
        { k: 've', name: '主歌', base: 'dance1' },
        { k: 'ch', name: '副歌', base: 'dance2' },
        { k: 'br', name: '橋段', base: 'dance3' }
    ];
    const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
    const moves = () => win.OS_RAW_MOVES || window.OS_RAW_MOVES;
    // 動作名帶內容的雜湊：改過就是新名字，衣櫥那邊照名字快取的舊動作不會被拿去用
    function register(songId, dance) {
        const MV = moves(), out = {};
        if (!MV || !MV.ACTIONS || !dance) return out;
        SLOTS.forEach(s => {
            const d = dance[s.k];
            if (!d || !valid(d.frames)) return;
            const id = 'own_' + String(songId || 'x').replace(/\W/g, '') + '_' + s.k + '_' + hash(JSON.stringify(d.frames));
            if (!MV.ACTIONS[id]) MV.ACTIONS[id] = actionOf(d.frames, s.name);
            out[s.k] = id;
        });
        return out;
    }
    // 練習室示範走位用的是 dance1／2／3：換成她編的那段
    function mapOf(ids) {
        const by = { dance1: ids.ve, dance2: ids.ch, dance3: ids.br };
        return (name) => by[name] || name;
    }

    // ── 從影片抓（換算照本機 tmp/dance_video/lab_template.html）
    const MP_VER = '0.10.14';
    const MP_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/wasm`;
    const MP_MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
    const FPS = 15, SPAN = 2.0;
    let lm = null;
    async function model() {
        if (lm) return lm;
        const { PoseLandmarker, FilesetResolver } = await import(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/vision_bundle.mjs`);
        const fs = await FilesetResolver.forVisionTasks(MP_WASM);
        const opt = (d) => ({ baseOptions: { modelAssetPath: MP_MODEL, delegate: d }, runningMode: 'VIDEO', numPoses: 5, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5 });
        try { lm = await PoseLandmarker.createFromOptions(fs, opt('GPU')); } catch (e) { lm = await PoseLandmarker.createFromOptions(fs, opt('CPU')); }
        return lm;
    }
    function dropModel() { if (lm) { try { lm.close(); } catch (e) {} lm = null; } }
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const hipOf = (p) => mid(p[23], p[24]);
    // 同一個人跨格接起來：照上一格腰的位置找最近的；留抓到夠多格的，照腰的左右排
    function tracksOf(frames, W) {
        const list = [];
        frames.forEach((ps, fi) => {
            const used = new Set();
            ps.forEach(p => {
                const h = hipOf(p);
                let best = null, bd = W * .12;
                list.forEach(t => { if (used.has(t) || t.lastF < fi - FPS) return; const d = Math.hypot(h[0] - t.last[0], h[1] - t.last[1]); if (d < bd) { bd = d; best = t; } });
                if (!best) { best = { f: [], last: h, lastF: fi }; list.push(best); }
                best.f[fi] = p; best.last = h; best.lastF = fi; used.add(best);
            });
        });
        return list.filter(t => t.f.filter(Boolean).length > frames.length * .3)
            .map(t => { const got = t.f.filter(Boolean); return { f: t.f, x: got.reduce((a, p) => a + hipOf(p)[0], 0) / got.length, n: got.length }; })
            .sort((a, b) => a.x - b.x);
    }
    // 一個人一格 → 四個點離原位多遠。T＝肩到腰的長度（人在畫面多大都一樣算），站著的那隻腳＝地面；畫面左邊那顆拳頭＝面對鏡頭的人的右手
    function offOf(p) {
        const [wl, wr, al, ar] = [p[16], p[15], p[28], p[27]];
        const sh = mid(p[11], p[12]), hp = mid(p[23], p[24]), T = Math.hypot(sh[0] - hp[0], sh[1] - hp[1]) || 1;
        const ground = Math.max(al[1], ar[1]);
        const fist = (w, side) => [((w[0] - hp[0]) / T + (side < 0 ? .42 : -.42)) * 105, ((w[1] - hp[1]) / T) * 92];
        const foot = (a, side) => [((a[0] - hp[0]) / T + (side < 0 ? .22 : -.22)) * 95, ((a[1] - ground) / T) * 75];
        return [fist(wl, -1), fist(wr, 1), foot(al, -1), foot(ar, 1)];
    }
    // 前後各 1 格平均、沒抓到的格內插；某一刻的點照比例往拖得到的框邊收（大動作收多、小動作不動）
    function pointsAt(track, time) {
        const raw = track.f.map(p => p ? offOf(p) : null);
        for (let i = 0; i < raw.length; i++) if (!raw[i]) { let a = i - 1, b = i + 1; while (a >= 0 && !raw[a]) a--; while (b < raw.length && !raw[b]) b++; raw[i] = a >= 0 && b < raw.length ? raw[a].map((o, m) => o.map((v, d) => mix(v, raw[b][m][d], (i - a) / (b - a)))) : (raw[a] || raw[b] || null); }
        const sm = raw.map((_, i) => {
            if (!raw[i]) return null;
            const acc = [[0, 0], [0, 0], [0, 0], [0, 0]]; let n = 0;
            for (let j = Math.max(0, i - 1); j <= Math.min(raw.length - 1, i + 1); j++) { if (!raw[j]) continue; n++; raw[j].forEach((o, m) => { acc[m][0] += o[0]; acc[m][1] += o[1]; }); }
            return acc.map(o => [o[0] / n, o[1] / n]);
        });
        const f = clamped(time * FPS, 0, sm.length - 1), i = Math.floor(f), j = Math.min(sm.length - 1, i + 1);
        const q = sm[i] && sm[j] ? sm[i].map((o, m) => o.map((v, d) => mix(v, sm[j][m][d], f - i))) : (sm[i] || sm[j]);
        const soft = (v, a, lo, hi) => { const d = v - a, r = d > 0 ? hi - a : a - lo; return r <= 0 ? a : a + Math.sign(d) * r * Math.tanh(Math.abs(d) / r); };
        return PARTS.map((P, m) => { const o = q ? q[m] : [0, 0]; return [round(soft(P.anchor[0] + o[0], P.anchor[0], ...P.x)), round(soft(P.anchor[1] + o[1], P.anchor[1], ...P.y))]; });
    }

    // ── 編舞台
    function open(host, o) {
        const esc = o.esc || (x => String(x == null ? '' : x)), fa = o.fa || (n => `<i class="fa-solid ${n}"></i>`);
        const dance = clone(o.dance || {});
        SLOTS.forEach(s => { if (dance[s.k] && !valid(dance[s.k].frames)) delete dance[s.k]; });
        let slot = 'ch', selected = 0, playing = null, raf = 0, drag = null, ch = null, alive = true, mode = 'edit', vid = null;
        const undoStack = [];
        const frames = () => dance[slot] ? dance[slot].frames : null;
        const slotOf = (k) => SLOTS.find(s => s.k === k);

        const root = document.createElement('div');
        root.className = 'rdn';
        root.innerHTML = `<div class="rdn-win">
  <div class="rdn-head"><button type="button" class="rdn-close" data-a="close">${fa('fa-arrow-left')}回 CD 盒</button><b class="rdn-title">編舞・${esc(o.song && o.song.title || '主打')}</b>
    <nav class="rdn-tabs" role="tablist">${SLOTS.map(s => `<button type="button" role="tab" data-slot="${s.k}">${s.name}<small data-own="${s.k}"></small></button>`).join('')}</nav></div>
  <div class="rdn-stage" data-s="stage"><div class="rdn-doll" data-s="doll"></div><div class="rdn-hands" data-s="hands">${PARTS.map((p, i) => `<button type="button" class="rdn-hd${i > 1 ? ' is-foot' : ''}" data-hd="${i}" aria-label="拖${p.label}"><i></i></button>`).join('')}</div>
    <p class="rdn-orig" data-s="orig" hidden>這段現在跳原本的舞。挑右邊一個起點，或從影片抓一小節，就能自己改。</p>
    <div class="rdn-video" data-s="vbox" hidden><video data-s="video" playsinline muted preload="auto"></video><div class="rdn-vempty" data-s="vempty">${fa('fa-film')}<b>選一段跳舞的影片</b><span>練習室、鏡面版最好抓：整個人入鏡、鏡頭不切。</span></div></div></div>
  <aside class="rdn-side" data-s="side"></aside>
  <div class="rdn-foot"><button type="button" class="rdn-play" data-a="play" aria-label="播放">${fa('fa-play')}</button><div class="rdn-beats" data-s="beats" aria-label="選一拍"></div><output class="rdn-status" data-s="status" aria-live="polite"></output></div>
</div><input type="file" accept="video/*" data-s="file" hidden>`;
        host.appendChild(root);
        const $ = (k) => root.querySelector(`[data-s="${k}"]`);
        const status = (t, bad) => { const e = $('status'); e.textContent = t || ''; e.classList.toggle('is-bad', !!bad); };

        // 小人：照一格姿勢（或播放時照整段）叫衣櫥現算
        const MV = moves();
        // 衣櫥的共用面板沒人畫一陣子會睡（lobby_ember.js），睡著時叫它算姿勢會丟錯：先叫醒，醒了再畫這一格（同 os_raw_mv.js）
        const LE = win.LobbyEmber || window.LobbyEmber;
        let rt = null, waking = null;
        const asleep = () => !!(rt && rt.asleep);
        function wake() {
            if (!waking) waking = (async () => { try { if (!rt && LE && LE.runtime) rt = await LE.runtime(); if (rt && rt.asleep && rt.wake) await rt.wake(); } catch (e) { console.warn('[RAW DANCE] 衣櫥叫不醒', e); } })().finally(() => { waking = null; });
            return waking;
        }
        // 腿走動作工坊（os_motion_play.js 的 legRig／legs）：張腿、單腳抬的褲管照工坊的骨架畫；播放器打開編舞台才載，載好重畫這一格
        let MP = win.OS_MOTION_PLAY || window.OS_MOTION_PLAY || null;
        const MVL = win.OS_RAW_MVLIFE || window.OS_RAW_MVLIFE;
        if (!MP && MVL && MVL.loadPlayer) MVL.loadPlayer().then(m => { MP = m || null; if (alive && !playing && MP) drawFrame(selected); }).catch(() => {});
        const rig = (key) => { try { return MP && MP.legRig && ch ? MP.legRig(ch, key) : key; } catch (e) { return key; } };
        function drawPose(motion, t) {
            if (!ch || !alive) return;
            if (asleep()) { wake().then(() => { if (alive && !playing) drawFrame(selected); }); return; }
            let html = '';
            try { html = ch.frame({ view: 'front', motion, t, expr: 'calm' }); } catch (e) { html = ''; }
            $('doll').innerHTML = html;
            // 衣櫥的 frame 會照這一格的外框自動取景：拳頭甩出去整隻就縮小。固定一個框（舞步試排每個點能拖到的範圍都在裡面），播放時大小不跳
            const sv = $('doll').querySelector('svg');
            if (sv) { sv.setAttribute('viewBox', '-20 0 420 400'); sv.removeAttribute('width'); sv.removeAttribute('height'); sv.setAttribute('preserveAspectRatio', 'xMidYMid meet'); }
            if (sv && MP && MP.legs && /~leg$/.test(motion)) { try { MP.legs(sv, sv, ch, motion, 'front', t); } catch (e) { console.warn('[RAW DANCE] 工坊的腿', e); } }   // 要掛在畫面上量（getScreenCTM）
        }
        function install(id, action) {
            if (!MV || !ch || asleep()) return 'idle';
            MV.ACTIONS[id] = action;
            try { if (ch.M && ch.M.MOTIONS) delete ch.M.MOTIONS['rf_' + id]; return rig(MV.installAction(ch, id, {}) || 'idle'); } catch (e) { return 'idle'; }
        }
        function drawFrame(i) {
            if (!ch || !alive) return;
            if (asleep()) { wake().then(() => { if (alive && !playing) drawFrame(selected); }); return; }
            const fr = frames();
            if (!fr) { drawPose(baseMotion(), 0); hands(false); return; }
            const one = [fr[i] || sample(fr, frameTime(i)), null, null, null, null, null, null, null];
            drawPose(install('__rdn_one', actionOf(one)), 0);
            hands(!playing);
        }
        function baseMotion() { const s = slotOf(slot); if (!MV || !ch || asleep()) return 'idle'; try { return rig(MV.installAction(ch, s.base, {}) || 'idle'); } catch (e) { return 'idle'; } }
        // 手把放在衣櫥畫出來的拳頭和鞋上（量畫面上的位置，不猜座標）
        const PICK = ['[data-mochi="fist-left"]', '[data-mochi="fist-right"]'];
        let unit = 1;
        function hands(show) {
            const box = $('stage').getBoundingClientRect(), sv = $('doll').querySelector('svg');
            const hs = root.querySelectorAll('.rdn-hd');
            if (!show || !sv) { hs.forEach(h => h.hidden = true); return; }
            const m = sv.getScreenCTM(); unit = m ? Math.hypot(m.a, m.b) || 1 : 1;
            const shoes = sv.querySelectorAll('[data-mochi="legs"] > [data-cloth="shoe"]');
            const els = [sv.querySelector(PICK[0]), sv.querySelector(PICK[1]), shoes[0], shoes[1]];
            hs.forEach((h, i) => {
                const e = els[i]; if (!e) { h.hidden = true; return; }
                const r = e.getBoundingClientRect();
                h.hidden = false;
                h.style.setProperty('--x', (r.left + r.width / 2 - box.left) + 'px');
                h.style.setProperty('--y', (r.top + r.height / 2 - box.top) + 'px');
            });
        }

        // 一拍一格（照舞步試排的 drawBeats：一拍一顆、半拍黏在旁邊的小格，縮圖是四個點）
        const label = (i) => i % 2 ? `第 ${(i + 1) / 2} 拍半` : `第 ${i / 2 + 1} 拍`;
        function thumb(f) {
            const dots = f.points.map(([x, y], i) => `<circle cx="${clamped(19 + (x - 190) * .125, 2, 36)}" cy="${clamped(10 + (y - 200) * .088, 2, 26)}" r="2.1" class="${i < 2 ? 'is-fist' : 'is-foot'}"/>`).join('');
            return `<svg viewBox="0 0 38 28" aria-hidden="true"><circle cx="19" cy="9" r="5" class="is-head"/>${dots}</svg>`;
        }
        function drawBeats() {
            const fr = frames(), box = $('beats');
            if (!fr) { box.innerHTML = [0, 1, 2, 3].map(b => `<div class="rdn-pair"><span class="rdn-beat is-off"><small>${String(b + 1).padStart(2, '0')}</small></span></div>`).join(''); return; }
            let h = '';
            for (let i = 0; i < 8; i += 2) h += `<div class="rdn-pair">${[i, i + 1].filter(k => fr[k]).map(k => `<button type="button" class="rdn-beat${k % 2 ? ' is-half' : ''}" data-beat="${k}" aria-label="${label(k)}" aria-pressed="${k === selected}"><small>${k % 2 ? '+½' : String(k / 2 + 1).padStart(2, '0')}</small>${thumb(fr[k])}</button>`).join('')}</div>`;
            box.innerHTML = h;
        }
        const PADS = [
            { a: 'half', icon: 'fa-plus', t: () => selected % 2 ? '拿掉半拍' : '加半拍', off: () => !frames() || (selected % 2 === 0 && !!frames()[selected + 1]) },
            { a: 'copy', icon: 'fa-clone', t: () => '複製上一拍', off: () => !frames() },
            { a: 'mirror', icon: 'fa-left-right', t: () => '左右反轉', off: () => !frames() },
            { a: 'undo', icon: 'fa-rotate-left', t: () => '復原', off: () => !undoStack.length },
            { a: 'p:step', icon: 'fa-shoe-prints', t: () => '左右踩點' },
            { a: 'p:punch', icon: 'fa-hand-fist', t: () => '擺拳抬腳' },
            { a: 'p:idle', icon: 'fa-person', t: () => '原地站好' },
            { a: 'video', icon: 'fa-film', t: () => '從影片抓', wide: true },
            { a: 'orig', icon: 'fa-arrow-rotate-left', t: () => '用原本的舞', off: () => !frames() }
        ];
        function drawSide() {
            const side = $('side');
            if (mode === 'video') {
                side.innerHTML = `<div class="rdn-vpanel"><b>從影片抓一小節</b><p>拉到要抓的地方，按「抓這 2 秒」。會抓那一刻往後 4 拍，填進這段的八格。</p>
  <div class="rdn-vbar"><input type="range" min="0" max="1000" value="0" data-s="scrub" aria-label="影片位置" disabled><span data-s="vtime">0:00</span></div>
  <div class="rdn-vbtns"><button type="button" class="rdn-pad" data-a="vpick">${fa('fa-folder-open')}<span>選影片</span></button>
  <button type="button" class="rdn-pad" data-a="vplay" disabled>${fa('fa-play')}<span>播放</span></button>
  <button type="button" class="rdn-pad is-lit" data-a="vgrab" disabled>${fa('fa-wand-magic-sparkles')}<span>抓這 2 秒</span></button>
  <button type="button" class="rdn-pad" data-a="vwho" hidden>${fa('fa-user')}<span>換一位</span></button>
  <button type="button" class="rdn-pad" data-a="vback">${fa('fa-xmark')}<span>不抓了</span></button></div></div>`;
                return;
            }
            side.innerHTML = `<div class="rdn-board">${PADS.map(p => `<button type="button" class="rdn-pad${p.wide ? ' is-wide' : ''}" data-a="${p.a}"${p.off && p.off() ? ' disabled' : ''}>${fa(p.icon)}<span>${p.t()}</span></button>`).join('')}</div>`;
        }
        // 每顆鍵的燈色照 data-a 寫在 css/os_raw_dance.css（跟 CD 盒那塊控制板同一種鍵）
        function refresh() {
            root.querySelectorAll('[data-slot]').forEach(b => { b.setAttribute('aria-selected', String(b.dataset.slot === slot)); });
            SLOTS.forEach(s => { const e = root.querySelector(`[data-own="${s.k}"]`); if (e) e.textContent = dance[s.k] ? '自編' : '原本'; });
            $('orig').hidden = !!frames() || mode === 'video';
            drawBeats(); drawSide();
            if (!playing) drawFrame(selected);
        }
        function save(msg) {
            if (o.onSave) o.onSave(clone(dance));
            if (msg) status(msg);
        }
        function edit(msg, apply) {
            stop();
            const prev = { dance: clone(dance), slot, selected };
            apply();
            if (JSON.stringify(prev.dance) !== JSON.stringify(dance)) { undoStack.push(prev); if (undoStack.length > 30) undoStack.shift(); save(msg); }
            refresh();
        }
        function undo() {
            if (!undoStack.length) return;
            stop();
            const p = undoStack.pop();
            Object.keys(dance).forEach(k => delete dance[k]); Object.assign(dance, p.dance); slot = p.slot; selected = p.selected;
            save('已復原上一步'); refresh();
        }

        // 播放：一段四拍＝2 秒一直繞；原本的舞就播衣櫥那套
        function play() {
            if (playing) { stop(); refresh(); return; }
            if (asleep()) { wake().then(() => { if (alive && !playing) play(); }); return; }
            const fr = frames(), s = slotOf(slot);
            const motion = fr ? install('__rdn_play', actionOf(fr)) : baseMotion();
            playing = { t0: performance.now() - (fr ? frameTime(selected) * 2000 : 0), motion, last: 0 };
            hands(false); playBtn(true);
            const tick = (now) => {
                if (!playing || !alive) return;
                if (now - playing.last >= 33) { playing.last = now; const t = ((now - playing.t0) / 1000) % 2; drawPose(playing.motion, t); markBeat(Math.floor(t * 4) * 2); }
                raf = requestAnimationFrame(tick);
            };
            raf = requestAnimationFrame(tick);
        }
        function stop() { if (!playing) return; cancelAnimationFrame(raf); playing = null; playBtn(false); markBeat(-1); }
        function playBtn(on) { const b = root.querySelector('[data-a="play"]'); b.innerHTML = fa(on ? 'fa-pause' : 'fa-play'); b.setAttribute('aria-label', on ? '暫停' : '播放'); }
        function markBeat(i) { root.querySelectorAll('.rdn-beat[data-beat]').forEach(b => b.classList.toggle('is-now', +b.dataset.beat === i)); }

        // 拖手把：螢幕上的位移換成衣櫥的單位（量 svg 的縮放），範圍照舞步試排每個點的框
        root.querySelector('[data-s="hands"]').addEventListener('pointerdown', (e) => {
            const h = e.target.closest('[data-hd]'), fr = frames();
            if (!h || !fr || drag || (e.button != null && e.button !== 0)) return;
            e.preventDefault(); stop();
            if (!fr[selected]) return;
            drag = { i: +h.dataset.hd, x: e.clientX, y: e.clientY, from: fr[selected].points[+h.dataset.hd].slice(), prev: { dance: clone(dance), slot, selected }, id: e.pointerId, h, pend: false };
            h.setPointerCapture(e.pointerId); h.classList.add('is-drag');
        });
        root.addEventListener('pointermove', (e) => {
            if (!drag || e.pointerId !== drag.id) return;
            const P = PARTS[drag.i], fr = frames();
            fr[selected].points[drag.i] = [round(clamped(drag.from[0] + (e.clientX - drag.x) / unit, ...P.x)), round(clamped(drag.from[1] + (e.clientY - drag.y) / unit, ...P.y))];
            if (!drag.pend) { drag.pend = true; requestAnimationFrame(() => { if (drag) drag.pend = false; drawFrame(selected); }); }
        });
        const endDrag = (e) => {
            if (!drag || (e && e.pointerId !== drag.id)) return;
            const d = drag; drag = null; d.h.classList.remove('is-drag');
            if (JSON.stringify(d.prev.dance) !== JSON.stringify(dance)) { undoStack.push(d.prev); if (undoStack.length > 30) undoStack.shift(); save(label(selected) + '記下了'); }
            refresh();
        };
        root.addEventListener('pointerup', endDrag); root.addEventListener('pointercancel', endDrag);

        // 從影片抓
        let vurl = '', vtracks = [], vwho = 0, vframes = [], busy = false;
        const mmss = (t) => { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
        function videoMode(on) {
            stop(); mode = on ? 'video' : 'edit';
            $('vbox').hidden = !on; $('doll').hidden = on; $('hands').hidden = on;
            refresh();
            if (on) bindVideo();
        }
        function bindVideo() {
            const v = $('video'), sc = $('scrub');
            if (v.src) { $('vempty').hidden = true; sc.disabled = !v.duration; root.querySelector('[data-a="vplay"]').disabled = !v.duration; root.querySelector('[data-a="vgrab"]').disabled = !v.duration; }
            sc.addEventListener('input', () => { if (v.duration) { v.pause(); v.currentTime = sc.value / 1000 * v.duration; } });
            vpaint();
        }
        function vpaint() {
            const v = $('video'), sc = $('scrub'), tm = $('vtime');
            if (!sc || !v.duration) return;
            sc.value = String(Math.round(v.currentTime / v.duration * 1000)); tm.textContent = `${mmss(v.currentTime)} / ${mmss(v.duration)}`;
        }
        function useFile(f) {
            if (!f) return;
            if (f.type && !/^video\//.test(f.type) && !/\.(mp4|webm|mov|mkv|m4v)$/i.test(f.name)) { status(`「${f.name}」不是影片檔。`, true); return; }
            const v = $('video');
            if (vurl) URL.revokeObjectURL(vurl);
            vtracks = []; vframes = [];
            const who = root.querySelector('[data-a="vwho"]'); if (who) who.hidden = true;
            status(`讀取「${f.name}」…`);
            v.onloadedmetadata = () => { $('vempty').hidden = true; status(`影片 ${mmss(v.duration)}。拉到要抓的地方，按「抓這 2 秒」。`); bindVideo(); };
            // 播不了的格式（手機錄的 HEVC 之類）只會有 error，不講就像沒反應
            v.onerror = () => { $('vempty').hidden = false; status(`「${f.name}」這個格式播不了（多半是手機錄的 HEVC 檔），轉成 mp4 再選。`, true); };
            v.ontimeupdate = vpaint;
            v.onplay = v.onpause = () => { const b = root.querySelector('[data-a="vplay"]'); if (b) b.innerHTML = fa(v.paused ? 'fa-play' : 'fa-pause') + `<span>${v.paused ? '播放' : '暫停'}</span>`; };
            vurl = URL.createObjectURL(f); v.src = vurl;
        }
        const seekTo = (v, t) => new Promise(res => { const on = () => { v.removeEventListener('seeked', on); res(); }; v.addEventListener('seeked', on); v.currentTime = t; });
        async function grab() {
            const v = $('video');
            if (busy || !v.duration) return;
            busy = true; v.pause();
            const btn = root.querySelector('[data-a="vgrab"]'); if (btn) btn.disabled = true;
            const t0 = Math.max(0, Math.min(v.currentTime, v.duration - SPAN));
            try {
                status('載入認人體的模型（第一次要等一下）…');
                const L = await model();
                if (!alive) return;
                const W = v.videoWidth, H = v.videoHeight, n = Math.round(SPAN * FPS);
                vframes = [];
                for (let i = 0; i <= n; i++) {
                    await seekTo(v, Math.min(v.duration - .01, t0 + i / FPS));
                    if (!alive) return;
                    const r = L.detectForVideo(v, Math.round((t0 + i / FPS) * 1000) + 1 + i);
                    vframes.push((r.landmarks || []).map(l => l.map(q => [q.x * W, q.y * H, q.visibility == null ? 1 : q.visibility])));
                    if (i % 4 === 0) status(`抓動作中… ${Math.round(i / n * 100)}%`);
                }
                await seekTo(v, t0);
                vtracks = tracksOf(vframes, W || 1);
                if (!vtracks.length) { status('這 2 秒找不到人。換一段正面、整個人入鏡的。', true); return; }
                // 先挑抓到最多格、最靠中間的那位
                vwho = vtracks.map((t, i) => [i, t.n * 10 - Math.abs(t.x - W / 2) / (W || 1)]).sort((a, b) => b[1] - a[1])[0][0];
                fill(t0);
                const who = root.querySelector('[data-a="vwho"]'); if (who) who.hidden = vtracks.length < 2;
            } catch (e) {
                console.warn('[RAW DANCE] 抓動作失敗', e);
                const net = /fetch|import|network|load/i.test(String(e && e.message || e));
                status(net ? '載不到認人體的模型，要連網才抓得了。' : '抓動作失敗：' + String(e && e.message || e).slice(0, 60), true);
            } finally { busy = false; const b2 = root.querySelector('[data-a="vgrab"]'); if (b2) b2.disabled = false; }
        }
        function fill(t0) {
            const tr = vtracks[vwho];
            if (!tr) return;
            edit(`抓好了：第 ${vwho + 1} 位${vtracks.length > 1 ? `（共 ${vtracks.length} 位）` : ''}的這 2 秒填進${slotOf(slot).name}。拖拳頭和腳修一修。`, () => {
                dance[slot] = { frames: Array.from({ length: 8 }, (_, i) => ({ points: pointsAt(tr, i * SPAN / 8) })), from: 'video' };
                selected = 0;
            });
            vfill = t0;
        }
        let vfill = 0;

        root.addEventListener('click', (e) => {
            const tab = e.target.closest('[data-slot]');
            if (tab) { if (mode === 'video') videoMode(false); stop(); slot = tab.dataset.slot; selected = 0; status(dance[slot] ? '' : `${slotOf(slot).name}現在跳原本的舞。`); refresh(); return; }
            const bt = e.target.closest('[data-beat]');
            if (bt) { stop(); selected = +bt.dataset.beat; refresh(); return; }
            const b = e.target.closest('[data-a]');
            if (!b || b.disabled) return;
            const a = b.dataset.a, fr = frames();
            if (a === 'close') { close(); return; }
            if (a === 'play') { play(); return; }
            if (a === 'undo') { undo(); return; }
            if (a.startsWith('p:')) { const name = a.slice(2); edit(`${slotOf(slot).name}從「${b.textContent.trim()}」開始，拖拳頭和腳改。`, () => { dance[slot] = { frames: presetFrames(name) }; selected = 0; }); return; }
            if (a === 'orig') { edit(`${slotOf(slot).name}改回原本的舞。`, () => { delete dance[slot]; selected = 0; }); return; }
            if (a === 'half' && fr) {
                edit(selected % 2 ? '拿掉這個半拍' : '加好半拍，可以直接拖', () => {
                    if (selected % 2) { fr[selected] = null; selected--; }
                    else { const i = selected + 1; fr[i] = sample(fr, frameTime(i)); selected = i; }
                });
                return;
            }
            if (a === 'copy' && fr) { edit('複製了上一拍的動作', () => { const ks = enabledOf(fr), i = ks.indexOf(selected); fr[selected].points = clone(fr[ks[(i - 1 + ks.length) % ks.length]].points); }); return; }
            if (a === 'mirror' && fr) { edit('這一拍左右反過來了', () => { const old = fr[selected].points; fr[selected].points = [1, 0, 3, 2].map(i => [380 - old[i][0], old[i][1]]); }); return; }
            if (a === 'video') { videoMode(true); status('選一段影片：練習室、鏡面版最好抓。'); return; }
            if (a === 'vback') { $('video').pause(); videoMode(false); status(''); return; }
            if (a === 'vpick') { $('file').click(); return; }
            if (a === 'vplay') { const v = $('video'); if (v.paused) v.play().catch(() => {}); else v.pause(); return; }
            if (a === 'vgrab') { grab().then(() => { if (alive && dance[slot] && dance[slot].from === 'video' && vtracks.length) { videoMode(false); play(); } }); return; }
            if (a === 'vwho') { vwho = (vwho + 1) % vtracks.length; fill(vfill); videoMode(false); play(); return; }
        });
        $('file').addEventListener('change', () => { useFile($('file').files[0]); $('file').value = ''; });
        const vbox = $('vbox');
        vbox.addEventListener('dragover', (e) => { e.preventDefault(); vbox.classList.add('is-drop'); });
        vbox.addEventListener('dragleave', () => vbox.classList.remove('is-drop'));
        vbox.addEventListener('drop', (e) => { e.preventDefault(); vbox.classList.remove('is-drop'); useFile(e.dataTransfer.files[0]); });
        const onResize = () => { if (!playing && mode === 'edit') hands(!!frames()); };
        win.addEventListener('resize', onResize);
        const onKey = (e) => {
            if (!alive) return;
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && e.target.tagName !== 'INPUT') { e.preventDefault(); undo(); }
        };
        document.addEventListener('keydown', onKey);

        function close() {
            if (!alive) return;
            alive = false; stop();
            win.removeEventListener('resize', onResize); document.removeEventListener('keydown', onKey);
            const v = root.querySelector('video'); if (v) { try { v.pause(); } catch (e) {} v.removeAttribute('src'); try { v.load(); } catch (e) {} }
            if (vurl) URL.revokeObjectURL(vurl);
            dropModel();   // 模型幾十 MB，關掉編舞台就放掉，下次抓再載
            root.remove();
            if (o.onClose) o.onClose();
        }

        status('拖黃圈是拳頭、藍圈是腳；一拍一個姿勢，按播放看一整段。');
        refresh();
        wake().then(() => o.charOf && o.charOf()).then(c => { if (!alive) return; ch = c || null; if (!ch) status('小人還沒準備好，等一下再開。', true); refresh(); }).catch(() => status('小人還沒準備好，等一下再開。', true));
        return { close, get dance() { return clone(dance); }, _pick: (k) => { slot = k; selected = 0; refresh(); }, _grabFrames: (fr, W, t0) => { vframes = fr; vtracks = tracksOf(fr, W || 640); vwho = 0; fill(t0 || 0); } };
    }

    win.OS_RAW_DANCE = { SLOTS, PARTS, open, register, mapOf, actionOf, valid, presetFrames, pointsAt, tracksOf };
    if (win !== window) window.OS_RAW_DANCE = win.OS_RAW_DANCE;
})();
