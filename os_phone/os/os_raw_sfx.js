/**
 * 素顏企劃的音效 OS_RAW_SFX.play(名字, { fx, at })
 *
 * 兩種聲音：
 *   - 程式現算（Web Audio）：提示音、轉場、雜訊類，不用下載，每次播音高和左右會偏一點點，重複聽不像複製貼上
 *   - 錄好的檔（ElevenLabs 生、音量對齊過）：紙、腳步、開門、快門、觀眾這類程式算不像的，sound-files 鎖 commit
 *
 * 規則：
 *   - 音量跟「設置→劇情→畫面與聲音」的音效音量（VN_Settings.data.sfxVolume，0＝不出聲），跟錄音室翻牌聲同一個
 *   - { fx: true }＝轉場跟著畫面演出：大廳設置「演出動畫」關掉（OS_RAW_FX.off()）就不出聲
 *   - 頁面藏起來（切走）不出聲
 *   - 只有一個 AudioContext；第一次在素顏企劃畫面裡點一下才建（iOS 要使用者點過才准出聲），閒 6 秒就 suspend，不常駐
 *   - 錄好的檔在進遊戲點第一下時才開始抓（11 個合計約 330KB），抓好解碼一次存著
 *   - 'sheet'（窗浮上來）是陪襯：0.25 秒內有別的聲音就不出，資料夾、筆電那些窗只響自己那一顆
 *
 * 新動作預留的名字（畫面做好時叫）：dispatch 派人出去、ret 辦好回來、bubble 頭上冒泡泡、tele 心電感應、steps 腳步、door 開門、instax 拍立得吐相片
 *
 * 跟動畫對拍：轉場的聲音拆成一段一段（wipe.back／wipe.sweep／wipe.open、cut.rec／cut.jam／cut.switch、spot.dark＋spot、fly.lift／fly.swish／fly.land），
 *   由 os_raw_fx.js 在動畫那一段真的開始的那一格叫，不在開頭排一串計時賭時間。play 回一個 { stop(ms) }：點一下跳完時把正在響的收掉。
 *   CSS／Web Animations 的動畫用 follow(動畫, [[進度, 名字], …])：照動畫自己的進度（會跟著掉格、暫停）在那一刻出聲，例：拍立得翻面 [[.5, 'flip']]
 *   trace：設成陣列就記下每顆聲音實際出聲的時間（performance.now 基準，含輸出延遲），測對拍用
 */
(function () {
    'use strict';
    const win = window.parent || window;

    const BASE = 'https://raw.githubusercontent.com/nancywang3641/sound-files/5cbcc9fbcef04b7d647ce5301a1ad4a983504acc/aseets/sfx/raw_v1/';
    const FILES = { instax: 1, shutter: 1, folder: 1, stamp: 1, steps: 1, door: 1, typing: 1, cheer: .8, scream: .7, develop: 1, spot: 1 };
    const FLIP = 'https://raw.githubusercontent.com/nancywang3641/sound-files/f526723b/zhiwei_draw_v2/card_flip_v2.mp3';   // 錄音室翻牌聲，同一顆

    let AC = null, M = null, V = null, NB = null, idleT = 0, lastAt = 0, CUR = null;
    const lastOf = {};
    const bufs = {};   // 名字 → Promise<AudioBuffer|null>

    const rnd = (a, b) => a + Math.random() * (b - a);
    const pick = a => a[Math.floor(Math.random() * a.length)];

    function vol() {
        const VS = win.VN_Settings || window.VN_Settings;
        const v = VS && VS.data && VS.data.sfxVolume !== undefined ? parseInt(VS.data.sfxVolume, 10) / 100 : 0.5;
        return isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5;
    }
    function fxOff() { const F = win.OS_RAW_FX || window.OS_RAW_FX; try { return !!(F && F.off && F.off()); } catch (e) { return false; } }

    function ctx() {
        if (!AC) {
            const C = window.AudioContext || window.webkitAudioContext;
            if (!C) return null;
            try { AC = new C(); } catch (e) { AC = null; return null; }
            const comp = AC.createDynamicsCompressor();
            comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = .002; comp.release.value = .2;
            M = AC.createGain(); M.connect(comp); comp.connect(AC.destination);
            V = AC.createConvolver(); V.buffer = room(2.4);
            const vr = AC.createGain(); vr.gain.value = .9; V.connect(vr); vr.connect(M);
            NB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
            const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        if (AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
        return AC;
    }
    // 閒著就讓音訊執行緒睡（不是關掉，下次 resume 就好）
    function napLater(sec) {
        clearTimeout(idleT);
        idleT = setTimeout(() => { if (AC && AC.state === 'running') { try { AC.suspend(); } catch (e) {} } }, (sec + 6) * 1000);
    }
    // 房間殘響：一段越來越暗、越來越小的雜訊（只算一次）
    function room(sec) {
        const sr = AC.sampleRate, n = Math.floor(sr * sec), b = AC.createBuffer(2, n, sr);
        for (let c = 0; c < 2; c++) {
            const d = b.getChannelData(c); let lp = 0;
            for (let i = 0; i < n; i++) {
                const p = i / n, k = .55 - .45 * p;
                lp += ((Math.random() * 2 - 1) - lp) * k;
                d[i] = lp * Math.pow(1 - p, 3) * (i < sr * .008 ? i / (sr * .008) : 1);
            }
        }
        return b;
    }

    // ── 合成小零件（跟 參考資料/RAW_SFX_LAB.html 同一份，那邊改了這邊跟著換）──
    function out(o) {
        o = o || {};
        const g = AC.createGain(); g.gain.value = o.g == null ? 1 : o.g; let n = g;
        if ((o.pan != null || o.pan2 != null) && AC.createStereoPanner) {
            const p = AC.createStereoPanner();
            p.pan.setValueAtTime(o.pan || 0, o.t0 || AC.currentTime);
            if (o.pan2 != null) p.pan.linearRampToValueAtTime(o.pan2, o.t1);
            g.connect(p); n = p;
        }
        n.connect(CUR ? CUR.G : M);
        if (o.wet) { const s = AC.createGain(); s.gain.value = o.wet; n.connect(s); s.connect(CUR ? CUR.Gw : V); }
        return g;
    }
    function env(gp, t, a, pk, d) { gp.setValueAtTime(.0001, t); gp.exponentialRampToValueAtTime(pk, t + a); gp.exponentialRampToValueAtTime(.0001, t + a + d); }
    function tone(dst, o) {
        const t = o.t, a = o.a == null ? .005 : o.a, d = o.d == null ? .3 : o.d;
        const os = AC.createOscillator(); os.type = o.type || 'sine';
        os.frequency.setValueAtTime(o.f, t);
        if (o.f2) os.frequency.exponentialRampToValueAtTime(o.f2, t + (o.ft || d));
        if (o.det) os.detune.value = o.det;
        const g = AC.createGain(); env(g.gain, t, a, o.pk == null ? .3 : o.pk, d);
        let n = os;
        if (o.lp) { const fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; os.connect(fl); n = fl; }
        n.connect(g); g.connect(dst); os.start(t); os.stop(t + a + d + .05);
    }
    function noise(dst, o) {
        const t = o.t, a = o.a == null ? .005 : o.a, d = o.d == null ? .2 : o.d, hold = o.hold || 0, pk = o.pk == null ? .2 : o.pk;
        const s = AC.createBufferSource(); s.buffer = NB; s.loop = true;
        const fl = AC.createBiquadFilter(); fl.type = o.type || 'bandpass'; fl.Q.value = o.q == null ? 1 : o.q;
        fl.frequency.setValueAtTime(o.f || 1000, t);
        if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + (o.ft || a + hold + d));
        const g = AC.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(pk, t + a);
        if (hold) g.gain.setValueAtTime(pk, t + a + hold);
        g.gain.exponentialRampToValueAtTime(.0001, t + a + hold + d);
        s.connect(fl); fl.connect(g); g.connect(dst); s.start(t, Math.random() * 1.5); s.stop(t + a + hold + d + .05);
    }
    const BELL = [[1, 1, 1], [2.76, .45, .55], [5.40, .22, .3], [8.93, .1, .18]];
    function bell(dst, f, t, pk, d) { BELL.forEach(([r, amp, dm]) => { if (f * r < 15000) tone(dst, { f: f * r, t, a: .002, pk: pk * amp, d: d * dm, det: rnd(-4, 4) }); }); }
    function mallet(dst, f, t, pk, d) { pk = pk == null ? .35 : pk; d = d == null ? .45 : d; tone(dst, { f, t, a: .003, pk, d, det: rnd(-5, 5) }); tone(dst, { f: f * 3.93, t, a: .002, pk: pk * .22, d: d * .18 }); tone(dst, { f: f * 9.2, t, a: .001, pk: pk * .06, d: .03 }); }
    function thump(dst, t, f, f2, d, pk) { tone(dst, { f, f2, ft: d * .6, t, a: .004, pk, d }); noise(dst, { t, a: .002, pk: pk * .25, d: .04, type: 'lowpass', f: 1800, q: .5 }); }
    // 一閃一閃的雜訊（錄影機切台）／一顫一顫的高頻（刷子刷過紙）：雜訊乘上一個方波或正弦
    function wobble(dst, t, len, o) {
        const s = AC.createBufferSource(); s.buffer = NB; s.loop = true;
        const f = AC.createBiquadFilter(); f.type = o.type; f.frequency.value = o.f; f.Q.value = .5;
        const g = AC.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(o.pk, t + o.a); g.gain.setValueAtTime(o.pk, t + o.a + o.hold); g.gain.exponentialRampToValueAtTime(.0001, t + len);
        const am = AC.createGain(); am.gain.value = o.base;
        const l = AC.createOscillator(); l.type = o.shape; l.frequency.value = o.rate; const lg = AC.createGain(); lg.gain.value = 1 - o.base; l.connect(lg); lg.connect(am.gain);
        s.connect(f); f.connect(g); g.connect(am); am.connect(dst);
        s.start(t, Math.random()); s.stop(t + len + .05); l.start(t); l.stop(t + len + .05);
    }
    // 音高照背景音樂的 D 小調
    const D4 = 293.66, F4 = 349.23, A4 = 440, D5 = 587.33, F5 = 698.46, A5 = 880, C6 = 1046.5, D6 = 1174.66, F6 = 1396.9, A6 = 1760, C7 = 2093, D7 = 2349.3, E7 = 2637;
    let dayN = 0;

    // 每顆回傳大概多長（秒），算什麼時候讓 AudioContext 睡
    const SYN = {
        dispatch(t) { const o = out({ wet: .18, pan: -.35, pan2: .45, t0: t, t1: t + .36 }); noise(o, { t, a: .16, pk: .22, d: .22, f: 380, f2: 2600, ft: .36, q: 1.1 }); const m = out({ wet: .2 }); mallet(m, D5, t + .06, .32); mallet(m, A5, t + .15, .3); return 1.5; },
        ret(t) { const o = out({ wet: .38 }); mallet(o, D4, t, .18, .6); bell(o, A5, t, .2, 1.5); bell(o, D6, t + .12, .18, 1.8); return 2; },
        bubble(t) { const o = out({ wet: .15, pan: rnd(-.2, .2) }); tone(o, { f: 480, f2: 1150, ft: .05, t, a: .004, pk: .5, d: .1 }); tone(o, { f: 760, f2: 1650, ft: .04, t: t + .075, a: .003, pk: .26, d: .08 }); return 1; },
        tele(t) {
            const pre = out({ wet: .2 }); noise(pre, { t, a: .26, pk: .16, d: .02, f: 900, f2: 3000, ft: .28, q: .8 });
            const T = t + .28;
            const ck = out({}); noise(ck, { t: T, a: .001, pk: .25, d: .012, type: 'highpass', f: 5000, q: .5 });
            const th = out({ wet: .12 }); thump(th, T, 105, 40, .32, .85); thump(th, T + .21, 95, 40, .26, .45);
            const gl = out({ wet: .7 }); bell(gl, A6, T + .01, .14, 2.2); bell(gl, E7, T + .03, .08, 2);
            return 2.5;
        },
        // ── 網點擦拭：封面退後（wipe.back）、色塊弧線掃過（wipe.sweep）、換好畫面後底下一排排開孔（wipe.open）；只有擦過去的聲音，沒有音高
        //   長度照 os_raw_fx.js 的 WIPE 三段（0.32／0.7／0.6 秒），聲音在那段結束時收乾淨；opts.len（秒）可以照實際那段長度伸縮
        //   每次換整頁、從大廳進遊戲都會響：音量壓低、殘響少，聽多了不吵
        'wipe.back'(t, o) { const L = (o && o.len) || .32; const lo = out({}); noise(lo, { t, a: L * .35, pk: .12, d: L * .6, type: 'lowpass', f: 260, f2: 140, ft: L, q: .5 }); return L + .3; },
        'wipe.sweep'(t, o) {
            const L = (o && o.len) || .7;
            const w = out({ wet: .04, pan: -.8, pan2: .8, t0: t, t1: t + L }); noise(w, { t: t + .02, a: L * .35, hold: L * .25, pk: .26, d: L * .35, f: 350, f2: 4200, ft: L * .95, q: .9 });
            const br = out({ wet: .03, pan: -.6, pan2: .7, t0: t + .03, t1: t + L }); wobble(br, t + .03, L * .92, { type: 'highpass', f: 3500, pk: .08, a: L * .35, hold: 0, base: .6, shape: 'sine', rate: 17 });
            return L + .4;
        },
        'wipe.open'(t, o) { const L = (o && o.len) || .6; const up = out({ wet: .04 }); noise(up, { t, a: L * .3, hold: L * .2, pk: .08, d: L * .45, f: 600, f2: 3000, ft: L, q: .7 }); return L + .4; },
        wipe(t) { SYN['wipe.back'](t); SYN['wipe.sweep'](t); return SYN['wipe.open'](t + .72) + .72; },   // 一口氣聽（小樣用）
        // ── 錄影機切鏡：四角內收、REC 亮起（cut.rec）→ 雜訊卡一下（cut.jam）→ 跳到另一台（cut.switch）
        'cut.rec'(t) {
            const b = out({}); tone(b, { type: 'square', f: 1000, t: t + .13, a: .003, pk: .06, d: .06, lp: 2800 }); tone(b, { type: 'square', f: 1000, t: t + .24, a: .003, pk: .06, d: .06, lp: 2800 });
            const mo = out({ pan: .2 }); tone(mo, { type: 'sawtooth', f: 170, f2: 260, ft: .36, t, a: .05, pk: .035, d: .34, lp: 700 });
            return .5;
        },
        'cut.jam'(t) {
            const ck = out({ wet: .1 }); thump(ck, t, 150, 60, .12, .45); noise(ck, { t, a: .001, pk: .3, d: .03, type: 'lowpass', f: 3000, q: .5 });
            const st = out({}); wobble(st, t + .01, .33, { type: 'bandpass', f: 3200, pk: .2, a: .01, hold: .14, base: .55, shape: 'square', rate: 23 });
            for (let i = 0; i < 5; i++) noise(st, { t: t + rnd(0, .16), a: .001, pk: rnd(.05, .12), d: .006, type: 'highpass', f: 6000, q: .5 });
            return .4;
        },
        'cut.switch'(t) { const s = out({ wet: .1 }); noise(s, { t, a: .001, pk: .14, d: .02, type: 'highpass', f: 4500, q: .5 }); tone(s, { f: 1500, t: t + .005, a: .002, pk: .05, d: .05 }); return .3; },
        cut(t) { SYN['cut.rec'](t); SYN['cut.jam'](t + .42); return SYN['cut.switch'](t + .59) + .59; },
        // ── 舞台追光：先暗下來（spot.dark），光打下來那一下是錄好的檔 spot
        'spot.dark'(t) { const dk = out({ wet: .3 }); tone(dk, { f: 55, t, a: .22, pk: .16, d: .3, lp: 200 }); noise(dk, { t, a: .05, pk: .06, d: .3, type: 'lowpass', f: 600, f2: 150, ft: .36, q: .5 }); return .8; },
        // ── 照片飛過去：浮起來（fly.lift）、飛 0.62 秒（fly.swish）、落到頭像上（fly.land）
        'fly.lift'(t) { const k = out({}); noise(k, { t, a: .001, pk: .12, d: .015, type: 'highpass', f: 4000, q: .5 }); tone(k, { f: 1600, f2: 2200, ft: .05, t, a: .002, pk: .05, d: .06 }); return .3; },
        'fly.swish'(t) { const sw = out({ wet: .2, pan: -.4, pan2: .6, t0: t, t1: t + .6 }); noise(sw, { t, a: .24, pk: .22, d: .36, f: 3200, f2: 650, ft: .6, q: 1.4 }); return .8; },
        'fly.land'(t) { const l = out({ wet: .15 }); mallet(l, D6, t, .14, .25); thump(l, t, 320, 150, .08, .18); return .5; },
        fly(t) { SYN['fly.lift'](t); SYN['fly.swish'](t + .17); return SYN['fly.land'](t + .79) + .79; },
        sheet(t) { const o = out({ wet: .1 }); noise(o, { t, a: .03, pk: .12, d: .14, type: 'lowpass', f: 1200, f2: 500, ft: .17, q: .6 }); tone(o, { f: 190, f2: 140, ft: .12, t, a: .01, pk: .1, d: .12 }); return .5; },
        slot(t) { const o = out({ wet: .12 }); mallet(o, pick([783.99, A5, C6]), t, .2, .3); thump(o, t, 420, 250, .06, .12); return 1; },
        day(t) { const f = [880, 1046.5][dayN++ % 2]; const o = out({ wet: .12 }); tone(o, { f, t, a: .001, pk: .28, d: .06 }); tone(o, { f: f * 2.5, t, a: .001, pk: .08, d: .025 }); noise(o, { t, a: .001, pk: .08, d: .012, f: f * 3, q: 3 }); return .6; },
        week(t) { dayN = 0; const o = out({ wet: .3 }); [D5, F5, A5].forEach((f, i) => mallet(o, f, t + i * .06, .2, .6)); return 1.2; },
        up(t) { const o = out({ wet: .15 }); mallet(o, D5, t, .3); mallet(o, A5, t + .07, .28); tone(o, { f: D7, t: t + .07, a: .002, pk: .03, d: .3 }); return 1.2; },
        down(t) { const o = out({ wet: .12 }); mallet(o, A4, t, .22, .35); mallet(o, F4, t + .09, .2, .4); return 1; },
        money(t) {
            const o = out({ wet: .3, pan: .15 });
            const coin = (tt, k) => { [1, 1.47, 2.09, 2.66].forEach((r, i) => tone(o, { f: 2350 * k * r, t: tt, a: .001, pk: .12 / (1 + i * .6), d: .35 - i * .06, det: rnd(-10, 10) })); noise(o, { t: tt, a: .001, pk: .08, d: .01, type: 'highpass', f: 6000, q: .5 }); };
            coin(t, 1); coin(t + .075, 1.12);
            return 1.2;
        },
        sign(t) {
            const o = out({ wet: .35 }); [D4, F4, A4, D5].forEach((f, i) => mallet(o, f, t + i * .075, .26, .55));
            bell(o, D6, t + .32, .17, 1.6); bell(o, A6, t + .34, .08, 1.4);
            const p = out({ wet: .5 }); [D4, A4, F5].forEach(f => tone(p, { type: 'triangle', f, t: t + .3, a: .12, pk: .04, d: 1.1, lp: 1600 }));
            return 2;
        },
        post(t) { const o = out({ wet: .3 }); tone(o, { f: 700, f2: 1400, ft: .03, t, a: .003, pk: .18, d: .06 }); bell(o, F6, t + .05, .15, 1); bell(o, C7, t + .11, .08, .9); return 1.5; },
        vibe(t) {
            const o = out({});
            [[0, .2], [.3, .2]].forEach(([s, l]) => {
                const tt = t + s, os = AC.createOscillator(); os.type = 'sawtooth'; os.frequency.value = 158;
                const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
                const g = AC.createGain(); g.gain.setValueAtTime(.0001, tt); g.gain.exponentialRampToValueAtTime(.16, tt + .015); g.gain.setValueAtTime(.16, tt + l - .03); g.gain.exponentialRampToValueAtTime(.0001, tt + l);
                os.connect(lp); lp.connect(g); g.connect(o); os.start(tt); os.stop(tt + l + .02);
                noise(o, { t: tt, a: .01, pk: .05, d: .02, hold: l - .05, f: 320, q: 6 });
            });
            return .6;
        },
        tap(t) { const o = out({}); tone(o, { f: 1900, f2: 1300, ft: .025, t, a: .001, pk: .18, d: .035 }); noise(o, { t, a: .001, pk: .07, d: .006, type: 'highpass', f: 7000, q: .5 }); return .2; },
    };

    function load(name) {
        if (bufs[name]) return bufs[name];
        const url = name === 'flip' ? FLIP : BASE + name + '.mp3';
        bufs[name] = fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))
            .then(ab => new Promise((res, rej) => { const p = AC.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }))
            .catch(e => { console.warn('[素顏企劃音效] 載不到', name, e); delete bufs[name]; return null; });
        return bufs[name];
    }
    function group() { const G = AC.createGain(), Gw = AC.createGain(); G.connect(M); Gw.connect(V); return { G, Gw, dead: false }; }
    function handle(gr) {
        return {
            stop(ms) {
                if (gr.dead) return; gr.dead = true;
                if (!AC) return;
                const now = AC.currentTime, end = now + Math.max(.02, (ms == null ? 60 : ms) / 1000);
                [gr.G.gain, gr.Gw.gain].forEach(g => { try { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, end); } catch (e) {} });
            },
        };
    }
    function note(name, when) {
        const T = api.trace; if (!Array.isArray(T)) return;
        const lat = (AC.outputLatency || AC.baseLatency || 0) * 1000;
        T.push({ n: name, t: performance.now() + (when - AC.currentTime) * 1000 + lat });
    }
    function playBuf(name, buf, t, gr) {
        const s = AC.createBufferSource(); s.buffer = buf;
        const g = AC.createGain(); g.gain.value = (FILES[name] || 1) * .9;
        s.connect(g); g.connect(gr.G); s.start(t);
        return buf.duration;
    }

    // name：上面 SYN 或 FILES 的名字，或 'flip'
    // opts.fx＝轉場（演出動畫關掉就不出聲）；opts.at＝晚幾秒出聲；opts.late＝錄好的檔還沒抓到時最多容忍晚幾秒（預設 0.6，對拍用 0.08）
    // 回 { stop(ms) } 或 null（沒出聲）
    function play(name, opts) {
        opts = opts || {};
        try {
            if (document.hidden) return null;
            if (opts.fx && fxOff()) return null;
            const v = vol(); if (!v) return null;
            const now = performance.now();
            if (name === 'sheet' && now - lastAt < 250) return null;
            if ((name === 'develop' || name === 'day') && now - (lastOf[name] || 0) < 220) return null;
            if (!(name in SYN) && !(name in FILES) && name !== 'flip') return null;
            if (!ctx()) return null;
            lastAt = now; lastOf[name] = now;
            M.gain.value = v * 1.4;
            const delay = Math.max(0, opts.at || 0), gr = group(), h = handle(gr);
            if (SYN[name]) {
                const when = AC.currentTime + delay;   // 不墊時間：對拍要準，排在現在就是馬上出聲
                CUR = gr; let len = 1;
                try { len = SYN[name](when, opts); } finally { CUR = null; }
                note(name, when); napLater(len + delay);
                return h;
            }
            const asked = now, maxLate = opts.late == null ? .6 : opts.late;
            load(name).then(buf => {
                if (!buf || !AC || gr.dead) return;
                const late = (performance.now() - asked) / 1000;
                if (late > maxLate + delay) return;   // 抓太久：畫面早就過了，不補放
                if (AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
                const when = AC.currentTime + Math.max(0, delay - late);
                const len = playBuf(name, buf, when, gr);
                note(name, when); napLater(len + delay);
            });
            return h;
        } catch (e) { console.warn('[素顏企劃音效]', name, e); return null; }
    }
    // 跟著一段 CSS／Web Animations 動畫的進度出聲：marks＝[[0～1, 名字, opts], …]；回 { stop() }（動畫被取消也會自己停）
    //   進度照動畫自己的時間（扣掉 delay，還沒開始＝負的）：CSS 的 animation-delay、掉格、暫停都跟著；onMark(名字) 在出聲那一格叫（測對拍用）
    function follow(anim, marks, o, onMark) {
        const list = (marks || []).slice().sort((a, b) => a[0] - b[0]), hs = [];
        let i = 0, stopped = false;
        const tick = () => {
            if (stopped || !anim || !anim.effect) return;
            const ps = anim.playState, ct = anim.effect.getComputedTiming ? anim.effect.getComputedTiming() : null, tm = anim.effect.getTiming ? anim.effect.getTiming() : {};
            let p = -1;
            if (ps === 'finished') p = 1;
            else if (ct && ct.localTime != null) p = (ct.localTime - (+tm.delay || 0)) / (ct.activeDuration || 1);
            while (i < list.length && p >= list[i][0]) { const h = play(list[i][1], Object.assign({}, o, list[i][2])); if (h) hs.push(h); if (onMark) { try { onMark(list[i][1]); } catch (e) {} } i++; }
            if (i < list.length && ps !== 'idle') requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        return { stop(ms) { stopped = true; hs.forEach(h => h.stop(ms)); } };
    }
    // 進遊戲時叫：在這個畫面點第一下才建 AudioContext（iOS），順便開始抓錄好的檔；畫面拆掉監聽跟著走
    function prime(root) {
        if (!root || root.__rawSfx) return;
        root.__rawSfx = true;
        const go = () => {
            root.removeEventListener('pointerdown', go, true);
            if (!ctx()) return;
            napLater(0);
            Object.keys(FILES).concat('flip').forEach(load);
        };
        root.addEventListener('pointerdown', go, true);
    }

    const api = { play, follow, prime, trace: null, names: Object.keys(SYN).concat(Object.keys(FILES), 'flip') };
    win.OS_RAW_SFX = window.OS_RAW_SFX = api;
})();
