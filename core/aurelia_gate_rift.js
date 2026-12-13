/* aurelia_gate_rift.js — 開場穿梭的「壞掉」和「撕裂」兩段（core/aurelia_gate.js 叫它；小樣 參考資料/OPENING_RIFT_LAB.html 也直接載這支）。
   壞掉（約 3.8 秒）：粒子海卡住、倒退、猛衝（VoidSea.throttle）；畫面一條條錯位、紅藍分色、凍格、反白、馬賽克方塊；
     海換成程式碼字（VoidSea 的 code 模式）；兩旁打出程式碼、狀態列亂碼「找不到路線」；細碎人聲＝素材庫人群聲切成小段亂播。
   撕裂空間（約 2.4 秒）：凍住那一格 → 畫面中間偏右冒出一個很小的撕裂點，沿著一根骨架往兩頭裂過去、張開（先慢後快）：
     左邊一根長尖、中間偏右折一下往右上刺出另一根長尖，兩頭都裂出畫面外，上下緣各自鋸齒、缺口；洞的外框是一圈沿著外框流動的程式碼河（三層方塊、程式碼字、條碼，遠慢近快、少數逆流），
     洞裡是下雨的夜城；周圍的畫面一圈圈被往洞裡縮、扭；外框上兩條光線一直繞著跑 → 鏡頭衝進去，洞撐滿整個畫面。
     不是紙：沒有裂成兩片、不用撕紙聲。
   文字（程式碼、狀態、讀數）畫在同一張畫布上，不放 DOM：撕開時它們是被撕開的那一格的一部分。
   效能：一張畫布＋三張離屏圖，只在這六秒（和之後等影片的那段）跑 requestAnimationFrame，destroy() 全部歸零；
   聲音只有這段在用：開場按「出發」時 prepare() 才建 AudioContext、才抓音檔（5 個，共約 0.8MB），close() 關掉。
   小打嗝（run 帶 mini）：回訪的人連線途中偶爾用，只演前 1.7 秒那三下打嗝（掉格、閃一條、一聲小雜音），不出字、不撕；
     prepare 帶 only:['glitch'] 只抓那一個音檔。
   雨聲、低頻悶響、風切聲是 Web Audio 現算，不下載。 */
(function () {
'use strict';
const win = window.parent || window;

const SF = 'https://cdn.jsdelivr.net/gh/nancywang3641/sound-files@5cbcc9fbcef04b7d647ce5301a1ad4a983504acc/aseets/sfx/';
const SF_RAW = 'https://raw.githubusercontent.com/nancywang3641/sound-files/5cbcc9fbcef04b7d647ce5301a1ad4a983504acc/aseets/sfx/';
const SND = { crowd: 'ambience-crowd', glitch: 'glitch', glitch1: 'glitch1', error: 'ui-error', beep: 'ui-terminal_beep' };
/* 時間點（秒，從「壞掉」開始算） */
/* 前 1.8 秒（creep）還在正常穿梭，只偶爾「打嗝」一下（HICCUPS：掉一格、閃一條、一聲很小的雜音）；之後才真的壞掉 */
const T = { creep: 1.8, back: 2.9, stuck: 3.4, lost: 3.9, retry: 4.7, fail: 5.4, crack: 5.8, open: 6.1, push: 7.4, full: 8.2 };   // crack→push：撕裂點擴大（1.6 秒，先慢後快）
const HICCUPS = [.55, 1.1, 1.5];
const BEATS = [T.back, T.lost, T.retry, T.retry + .22, T.retry + .44, T.fail];
const G = '#8be33a', PURPLE = '#a64dff';
const CODE_L = [
    'const traveler = gate.pop()', 'route = nav.find(traveler, "AURELIA")', '  → null', 'nav.retry(1)   // timeout 1200ms',
    'nav.retry(2)   // timeout 1200ms', 'registry.lookup(traveler.id)', '  → undefined', 'spawn.source ?? "???"',
    'world.attach(traveler)', '  ✗ no slot', 'fallback(route) → "/404"', 'cat ./room/404/README', 'ls -la /aurelia/lobby',
    'drwx------  ?  ?  ????', 'nav.reroute()', '  ✗ segment lost', 'trace --hops 30', '  12  * * *', '  13  * * *'];
const CODE_R = [
    'SIG  0x3f2a 0x0000 0x0000', 'HOP  #12  ── lost', 'HOP  #13  ── lost', 'pos.z = NaN', 'pos.x = +12.4',
    'buffer.flush()', '0x00ff 0x0404 0x0404', 'ERR  ROUTE_NOT_FOUND', 'retry  ▓▓▓▓░░░░', 'retry  ▓▓░░░░░░',
    'mem  0x7ffe0404', 'link.status = "???"', 'checksum  ✗', 'frame  dropped', 'frame  dropped', 'drift  +0.04',
    'handoff → ???', 'EOF'];
const BLK = '█▓▒░';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, u) => a + (b - a) * u;
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const smooth = u => u * u * (3 - 2 * u);
const in3 = u => u * u * u;
const outBack = u => { const c = 1.6; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function mk(doc, w, h) { const c = doc.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }
function free(c) { if (c) { c.width = c.height = 0; } }

/* ================= 聲音 ================= */
function fetchBuf(ctx, name) {
    const get = (base) => fetch(base + name + '.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); });
    return get(SF).catch(() => get(SF_RAW)).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no)));
}
function reversed(ctx, b) {
    const r = ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate);
    for (let c = 0; c < b.numberOfChannels; c++) { const s = b.getChannelData(c), d = r.getChannelData(c); for (let i = 0, n = s.length; i < n; i++) d[i] = s[n - 1 - i]; }
    return r;
}
function makeAudio(on, only) {
    const A = { ctx: null, master: null, bufs: {}, rev: null, dens: 0, iv: 0, rain: null, noise: null };
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!on || !AC) return A;
    try {
        A.ctx = new AC();
        A.master = A.ctx.createGain(); A.master.gain.value = .9; A.master.connect(A.ctx.destination);
        if (A.ctx.state !== 'running') A.ctx.resume().catch(() => {});
    } catch (e) { A.ctx = null; return A; }
    (only || Object.keys(SND)).forEach(k => SND[k] && fetchBuf(A.ctx, SND[k]).then(b => { A.bufs[k] = b; if (k === 'crowd') A.rev = reversed(A.ctx, b); }).catch(() => {}));
    // 白噪音（雨、風切聲共用）：2 秒循環
    const n = A.ctx.createBuffer(1, A.ctx.sampleRate * 2, A.ctx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    A.noise = n;
    return A;
}
function hit(A, k, vol, rate, at) {
    if (!A.ctx || !A.bufs[k]) return;
    const c = A.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = A.bufs[k]; if (rate) s.playbackRate.value = rate;
    g.gain.value = vol == null ? .6 : vol; s.connect(g); g.connect(A.master); s.start(c.currentTime + (at || 0));
}
/* 一小段人聲：人群聲隨便切一段（三成倒著放）、帶通濾成像隔著牆／收音機、左右亂飄，兩成機率連播兩三次（卡帶的感覺） */
function grain(A) {
    const b = (Math.random() < .3 && A.rev) ? A.rev : A.bufs.crowd;
    if (!b || !A.dens) return;
    const c = A.ctx, now = c.currentTime, dur = .07 + Math.random() * .36, off = Math.random() * Math.max(0, b.duration - dur - .05);
    const rate = .8 + Math.random() * .48, pk = (.4 + Math.random() * .6) * A.dens;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 650 + Math.random() * 1900; f.Q.value = .8 + Math.random() * 2.2;
    let out = f;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.random() * 1.8 - .9; f.connect(p); out = p; }
    out.connect(A.master);
    const reps = Math.random() < .2 ? 2 + (Math.random() * 2 | 0) : 1;
    for (let k = 0; k < reps; k++) {
        const t0 = now + k * dur * .55, s = c.createBufferSource(), g = c.createGain();
        s.buffer = b; s.playbackRate.value = rate;
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(pk, t0 + .012);
        g.gain.setValueAtTime(pk, t0 + dur * .7); g.gain.linearRampToValueAtTime(0, t0 + dur);
        s.connect(g); g.connect(f); s.start(t0, off, dur + .02);
    }
}
function voices(A, on) {
    if (!A.ctx) return;
    clearInterval(A.iv); A.iv = 0;
    if (on) A.iv = setInterval(() => { const n = Math.floor(A.dens * 2.3 + Math.random()); for (let i = 0; i < n; i++) grain(A); }, 70);
}
function rainOn(A) {
    if (!A.ctx || A.rain) return;
    const c = A.ctx, s = c.createBufferSource(), hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain();
    s.buffer = A.noise; s.loop = true;
    hp.type = 'highpass'; hp.frequency.value = 800; lp.type = 'lowpass'; lp.frequency.value = 6500;
    g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(.32, c.currentTime + .9);
    s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(A.master); s.start();
    A.rain = { s, g };
}
function boom(A) {   // 裂開那一下的低頻悶響
    if (!A.ctx) return;
    const c = A.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(32, t + .7);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.7, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .9);
    o.connect(g); g.connect(A.master); o.start(t); o.stop(t + 1);
}
function whoosh(A, sec) {   // 往縫裡衝的風切聲
    if (!A.ctx) return;
    const c = A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = A.noise; s.loop = true;
    f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(3200, t + sec);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.55, t + sec * .85); g.gain.exponentialRampToValueAtTime(.0001, t + sec + .35);
    s.connect(f); f.connect(g); g.connect(A.master); s.start(t); s.stop(t + sec + .4);
}
function closeAudio(A, ms) {
    if (!A.ctx) return;
    voices(A, false);
    const c = A.ctx, t = c.currentTime;
    try { A.master.gain.cancelScheduledValues(t); A.master.gain.setValueAtTime(A.master.gain.value, t); A.master.gain.linearRampToValueAtTime(0, t + (ms || 300) / 1000); } catch (e) {}
    setTimeout(() => { try { c.close(); } catch (e) {} }, (ms || 300) + 120);
    A.ctx = null;
}

/* ================= 下雨的夜城（撕開的縫裡看到的；算一次） ================= */
function buildNight(doc, W, H) {
    const c = mk(doc, W, H), g = c.getContext('2d');
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#02040b'); gr.addColorStop(.42, '#0a1230'); gr.addColorStop(.74, '#1d1548'); gr.addColorStop(1, '#05061a');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const hz = H * .7;
    const rg = g.createRadialGradient(W * .55, hz, 0, W * .55, hz, Math.max(W, H) * .7);
    rg.addColorStop(0, 'rgba(150,80,255,.34)'); rg.addColorStop(.5, 'rgba(60,90,255,.12)'); rg.addColorStop(1, 'rgba(60,90,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) {   // 低低的雲
        g.fillStyle = 'rgba(18,22,58,' + (.25 + rnd() * .25) + ')';
        g.beginPath(); g.ellipse(rnd() * W, H * (.08 + rnd() * .3), W * (.2 + rnd() * .25), H * (.05 + rnd() * .06), 0, 0, 6.2832); g.fill();
    }
    const WIN = ['rgba(94,231,255,', 'rgba(176,123,255,', 'rgba(255,210,122,', 'rgba(139,227,58,'];
    const RIM = ['#5ee7ff', '#b07bff', '#ff5fb2'];
    const L = [
        { col: ['#2a2f72', '#141a46'], lo: .14, hi: .34, w: [26, 64], win: .05, base: hz, fog: .26 },
        { col: ['#1b2058', '#0b1034'], lo: .2, hi: .46, w: [22, 58], win: .11, base: hz + H * .07, fog: .2 },
        { col: ['#0e1236', '#04061a'], lo: .2, hi: .5, w: [40, 96], win: .17, base: H * 1.02, fog: 0 }];
    let signAt = null;
    L.forEach((ly, li) => {
        let x = -30;
        while (x < W + 30) {
            const bw = ly.w[0] + rnd() * (ly.w[1] - ly.w[0]), bh = H * (ly.lo + rnd() * (ly.hi - ly.lo)), top = ly.base - bh;
            const bg = g.createLinearGradient(0, top, 0, Math.min(H, ly.base + H * .1));   // 樓頂被天光照亮一點，往下暗
            bg.addColorStop(0, ly.col[0]); bg.addColorStop(.35, ly.col[1]); bg.addColorStop(1, ly.col[1]);
            g.fillStyle = bg; g.fillRect(x, top, bw, H - top);
            if (rnd() < .35) { g.fillStyle = ly.col[1]; g.fillRect(x + bw * .4, top - bh * .16, 2, bh * .16); g.fillStyle = 'rgba(255,90,110,.9)'; g.fillRect(x + bw * .4 - .5, top - bh * .16 - 2, 3, 3); }   // 天線＋紅燈
            if (li > 0 && rnd() < .22) {   // 樓頂一條霓虹邊
                g.save(); const rc = RIM[(rnd() * 3) | 0]; g.shadowColor = rc; g.shadowBlur = 10; g.fillStyle = rc; g.fillRect(x + 1, top, bw - 2, 1.5); g.restore();
            }
            if (ly.win) for (let wy = top + 6; wy < Math.min(H, ly.base + H); wy += 9) for (let wx = x + 4; wx < x + bw - 4; wx += 6) {
                if (rnd() < ly.win) { g.fillStyle = WIN[(rnd() * 4) | 0] + (.35 + rnd() * .5) + ')'; g.fillRect(wx, wy, 2, 3); }
            }
            if (li === 1 && rnd() < .12) {   // 直立的霓虹看板
                g.save(); const rc = RIM[(rnd() * 3) | 0]; g.shadowColor = rc; g.shadowBlur = 14; g.fillStyle = rc; g.globalAlpha = .75;
                g.fillRect(x + bw * .2, top + bh * .15, Math.max(4, bw * .14), bh * .28); g.restore();
            }
            if (li === 1 && !signAt && x > W * .58 && x < W * .8) signAt = [x + bw / 2, top + bh * .2];
            x += bw + rnd() * 6;
        }
        if (ly.fog) {   // 每一層前面一片霧，前後才拉得開
            const fy = ly.base - H * .12, fgr = g.createLinearGradient(0, fy, 0, ly.base + H * .05);
            fgr.addColorStop(0, 'rgba(90,80,200,0)'); fgr.addColorStop(.7, 'rgba(90,80,200,' + ly.fog + ')'); fgr.addColorStop(1, 'rgba(60,50,150,' + ly.fog * .6 + ')');
            g.fillStyle = fgr; g.fillRect(0, fy, W, H * .2);
        }
    });
    for (let k = 0; k < 2; k++) {   // 兩道探照燈
        const bx = W * (.25 + k * .5), sw = W * .05, tip = [bx + (k ? -1 : 1) * W * .18, 0];
        const lg = g.createLinearGradient(bx, H, tip[0], tip[1]); lg.addColorStop(0, 'rgba(140,170,255,.13)'); lg.addColorStop(1, 'rgba(140,170,255,0)');
        g.fillStyle = lg; g.beginPath(); g.moveTo(bx - 3, hz); g.lineTo(tip[0] - sw, tip[1]); g.lineTo(tip[0] + sw, tip[1]); g.lineTo(bx + 3, hz); g.fill();
    }
    if (signAt) {   // 遠處一塊紫色 404 霓虹招牌
        const fs = Math.max(14, H * .035);
        g.font = '700 ' + fs + 'px ui-monospace,Consolas,monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = PURPLE; g.shadowBlur = 16; g.fillStyle = '#e2c2ff'; g.fillText('404', signAt[0], signAt[1]);
        g.shadowBlur = 0;
    }
    const fg = g.createLinearGradient(0, hz - H * .1, 0, H);   // 雨霧
    fg.addColorStop(0, 'rgba(80,90,180,0)'); fg.addColorStop(1, 'rgba(40,30,90,.35)');
    g.fillStyle = fg; g.fillRect(0, 0, W, H);
    return c;
}

/* ================= 裂口的形狀：照手繪的那道——一根骨架從左邊的長尖往右、在中間偏右折一下、往右上刺出另一根長尖 =================
   不是從中心往外放射（那樣會變成一朵花）：裂口沿著骨架從撕裂點往兩頭「裂過去」，同時往兩邊張開；
   上緣、下緣各有自己的鋸齒和缺口，所以兩邊不一樣。 */
const DS = 5;
function makeRift(W, H) {
    let s = 4242; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    // 兩頭都伸到畫面外：裂開時一路裂出螢幕邊，看不到收尖的尾巴
    const S = [[-.3, .72], [-.12, .67], [.07, .64], [.2, .6], [.33, .56], [.45, .53], [.55, .52], [.62, .5], [.68, .42], [.74, .32], [.8, .2], [.87, .06], [.95, -.1], [1.05, -.28]].map(([x, y]) => [x * W, y * H]);
    // Catmull-Rom 加密再照長度取點
    const dense = [];
    for (let i = 0; i < S.length - 1; i++) {
        const p0 = S[Math.max(0, i - 1)], p1 = S[i], p2 = S[i + 1], p3 = S[Math.min(S.length - 1, i + 2)];
        for (let k = 0; k < 20; k++) {
            const u = k / 20, u2 = u * u, u3 = u2 * u;
            dense.push([.5 * (2 * p1[0] + (-p0[0] + p2[0]) * u + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3),
                        .5 * (2 * p1[1] + (-p0[1] + p2[1]) * u + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3)]);
        }
    }
    dense.push(S[S.length - 1]);
    const X = [], Y = []; let acc = 0, want = 0;
    X.push(dense[0][0]); Y.push(dense[0][1]);
    for (let i = 1; i < dense.length; i++) {
        const a = dense[i - 1], b = dense[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        while (L > 0 && acc + L >= want + DS) { want += DS; const u = (want - acc) / L; X.push(lerp(a[0], b[0], u)); Y.push(lerp(a[1], b[1], u)); }
        acc += L;
    }
    const n = X.length, NX = new Float32Array(n), NY = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), dx = X[b] - X[a], dy = Y[b] - Y[a], L = Math.hypot(dx, dy) || 1; NX[i] = -dy / L; NY[i] = dx / L; }   // 往上那一邊
    // 兩邊的寬：中間偏右（折的地方）最寬、往兩頭收尖；再各自加鋸齒（一段一段折，不是平滑的波）和幾個缺口
    const near = (px, py) => { let bi = 0, bd = 1e18; for (let i = 0; i < n; i++) { const d = (X[i] - px) ** 2 + (Y[i] - py) ** 2; if (d < bd) { bd = d; bi = i; } } return bi; };
    const UP = new Float32Array(n), DN = new Float32Array(n), bend = near(.66 * W, .45 * H);
    // 折的地方最寬，往兩頭慢慢收；收到尖的那段在畫面外
    const prof = (i) => { const d = i < bend ? i / bend : (n - 1 - i) / (n - 1 - bend); return Math.pow(clamp(d, 0, 1), .6); };
    const jag = (arr, seed) => {
        let q = seed; const rr = () => (q = (q * 16807) % 2147483647) / 2147483647;
        let v = .8 + rr() * .4;
        for (let i = 0; i < n; i++) {
            if (i % (2 + (rr() * 4 | 0)) === 0) v = clamp(v + (rr() - .5) * .7, .35, 1.35);   // 隔幾點才換一次，邊是一折一折的
            arr[i] = prof(i) * v;
        }
        for (let k = 0; k < 6; k++) {   // 幾個咬進去或凸出來的缺口
            const c = (rr() * n) | 0, hw = 3 + rr() * 8, D = (rr() < .6 ? -1 : 1) * (.25 + rr() * .45);
            for (let i = Math.max(0, (c - hw) | 0); i <= Math.min(n - 1, c + hw); i++) arr[i] = Math.max(0, arr[i] * (1 + D * (1 - Math.abs(i - c) / hw)));
        }
    };
    jag(UP, 777); jag(DN, 31337);
    const hitI = near(.6 * W, .51 * H);
    return { X, Y, NX, NY, UP, DN, n, hitI, maxD: Math.max(hitI, n - 1 - hitI) * DS, cx: X[hitI], cy: Y[hitI], bend };
}
/* 這一刻的外框：reach＝從撕裂點往兩頭裂到多遠（px），wid＝張開多大（px）。回傳照長度每 DS 取一點的封閉外框 */
function outline(F, reach, wid, t) {
    const up = [], dn = [];
    for (let i = 0; i < F.n; i++) {
        const d = Math.abs(i - F.hitI) * DS;
        if (d > reach) continue;
        const tip = Math.pow(clamp((reach - d) / (reach * .45 + 12), 0, 1), .8);   // 裂到的最前端收成尖
        const br = 1 + .04 * Math.sin(t * 3 + i * .3);
        const a = (F.UP[i] * wid * tip + 1) * br, b = (F.DN[i] * wid * tip + 1) * br;
        up.push([F.X[i] + F.NX[i] * a, F.Y[i] + F.NY[i] * a]);
        dn.push([F.X[i] - F.NX[i] * b, F.Y[i] - F.NY[i] * b]);
    }
    const raw = up.concat(dn.reverse());
    if (raw.length < 3) raw.push([F.cx + 1, F.cy], [F.cx, F.cy + 1], [F.cx - 1, F.cy]);
    raw.push(raw[0]);
    const X = [], Y = []; let acc = 0, want = 0;
    X.push(raw[0][0]); Y.push(raw[0][1]);
    for (let i = 1; i < raw.length; i++) {
        const a = raw[i - 1], b = raw[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        while (L > 0 && acc + L >= want + DS) { want += DS; const u = (want - acc) / L; X.push(lerp(a[0], b[0], u)); Y.push(lerp(a[1], b[1], u)); }
        acc += L;
    }
    const n = X.length, NX = new Float32Array(n), NY = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = (i - 1 + n) % n, b = (i + 1) % n, dx = X[b] - X[a], dy = Y[b] - Y[a], L = Math.hypot(dx, dy) || 1; NX[i] = dy / L; NY[i] = -dx / L; }
    // 法線統一往外：拿每點到骨架最近處的方向比
    let out = 0; for (let i = 0; i < n; i += 5) { const j = Math.min(F.n - 1, Math.max(0, F.hitI)); out += NX[i] * (X[i] - F.X[j]) + NY[i] * (Y[i] - F.Y[j]); }
    if (out < 0) for (let i = 0; i < n; i++) { NX[i] = -NX[i]; NY[i] = -NY[i]; }
    return { X, Y, NX, NY, n, L: Math.max(1, acc), raw };
}

/* ================= 跑一次 ================= */
function run(A, host, sea, o) {
    const doc = host.ownerDocument, W0 = doc.defaultView || window;
    const dpr = Math.min(W0.devicePixelRatio || 1, 2);
    const W = W0.innerWidth, H = W0.innerHeight, small = W < 760;
    const reduce = !!o.reduce || (W0.matchMedia && W0.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const slow = o.slow || 1;
    const cv = mk(doc, W * dpr, H * dpr); cv.className = 'ar-fx'; host.appendChild(cv);
    const g = cv.getContext('2d');
    const tint = mk(doc, W * dpr / 2, H * dpr / 2), tg = tint.getContext('2d');
    const held = mk(doc, W * dpr, H * dpr), hg = held.getContext('2d');
    let snap = null, night = null, drops = null;
    let raf = 0, dead = false, t0 = performance.now(), skipTo = 0, resolved = false, lastHeld = -1;
    const fired = {};
    const once = (k, f) => { if (!fired[k]) { fired[k] = 1; f(); } };
    let doneRes; const done = new Promise(r => { doneRes = r; });
    const seaCv = sea && sea.canvas;
    const codeL = [], codeR = []; let codeT = 0;

    function spike(t) { let m = 0; for (const b of BEATS) if (t >= b) m = Math.max(m, Math.exp(-(t - b) * 8)); return m; }
    function hiccup(t) { for (const b of HICCUPS) if (t >= b && t < b + .09) return true; return false; }
    function glitchLevel(t) {
        let h = 0; for (const b of HICCUPS) if (t >= b) h = Math.max(h, Math.exp(-(t - b) * 16));
        return clamp(h * .32 + seg(t, T.creep - .2, T.back) * .45 + seg(t, T.lost - .1, T.lost + .3) * .3 + spike(t) * .7, 0, 1);
    }
    function inverted(t) { for (const b of BEATS) if (t >= b && t < b + .07) return true; return false; }
    function corrupt(s, p, k) { if (p <= 0) return s; let r = ''; for (let i = 0; i < s.length; i++) r += (s[i] !== ' ' && hash(i * 7 + k) < p) ? BLK[(hash(i + k) * 4) | 0] : s[i]; return r; }

    /* 海：卡住、倒退、猛衝；鏡頭亂晃；海面換成程式碼字 */
    function driveSea(t) {
        if (!sea || !sea.throttle) return;
        let th;
        if (t < T.creep) th = hiccup(t) ? .2 : 1;
        else if (t < T.back) th = lerp(1, .25, seg(t, T.creep, T.back)) + (hash(Math.floor(t * 12)) - .5) * .6 * seg(t, T.creep, T.back);
        else if (t < T.stuck) th = -.9;
        else if (t < T.retry) th = (hash(Math.floor(t * 15)) - .5) * .25;
        else if (t < T.fail) { const k = Math.floor((t - T.retry) / .22); th = (t - T.retry - k * .22) < .1 ? 1.7 : 0; }
        else th = 0;
        sea.throttle(th);
        if (Math.floor(t * 7) !== driveSea.k) { driveSea.k = Math.floor(t * 7); sea.cam.tx = (hash(driveSea.k * 3) - .5) * 4 * glitchLevel(t); sea.cam.ths = (hash(driveSea.k * 5) - .5) * 22 * glitchLevel(t); }
        if (t > T.back && sea.P && sea.P.sea !== 'code') sea.P.sea = 'code';
    }

    /* 畫在畫面上的字：兩欄程式碼、狀態、左下讀數 */
    function drawText(t, gl, inv) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const fade = seg(t, 1.0, 2.4);   // 程式碼慢慢浮出來，不是一下子打滿
        while (codeT < Math.max(0, t - .9) * (t < T.creep ? 5 : 14)) {
            codeT++;
            codeL.push(CODE_L[codeT % CODE_L.length]);
            if (codeT % 2) codeR.push(CODE_R[(codeT >> 1) % CODE_R.length]);
            if (codeL.length > (small ? 12 : 20)) codeL.shift();
            if (codeR.length > 16) codeR.shift();
        }
        const fs = small ? 10 : 11.5, lh = fs * 1.55, top = H * (small ? .1 : .13);
        g.font = fs + 'px ui-monospace,"Cascadia Mono",Consolas,monospace'; g.textBaseline = 'alphabetic';
        const ink = inv ? 'rgba(139,227,58,' : 'rgba(23,52,98,';
        g.textAlign = 'left';
        codeL.forEach((s, i) => { g.fillStyle = ink + (fade * (.25 + .45 * i / codeL.length)) + ')'; g.fillText(corrupt(s, gl * .07, i + codeT), small ? 12 : 26, top + i * lh); });
        if (!small) { g.textAlign = 'right'; codeR.forEach((s, i) => { g.fillStyle = ink + (fade * (.2 + .4 * i / codeR.length)) + ')'; g.fillText(corrupt(s, gl * .07, i * 3 + codeT), W - 26, top + i * lh); }); }
        // 左下讀數：座標亂跳
        const k = Math.floor(t * 16);
        g.textAlign = 'left'; g.font = '11.5px ui-monospace,Consolas,monospace'; g.fillStyle = inv ? 'rgba(139,227,58,.8)' : 'rgba(93,115,150,.9)';
        g.fillText('X ' + (hash(k) < .5 ? '+' : '-') + (hash(k + 1) * 99).toFixed(1) + '   Z ' + (t > T.lost ? 'NaN' : (hash(k + 2) * 9999).toFixed(1).padStart(7, '0')) + '   SIGNAL ' + (t > T.lost ? 'LOST' : '▂▃▁'), small ? 12 : 16, H - 20);
        // 狀態列
        let msg = '', warn = false;
        if (t < T.creep && !hiccup(t)) msg = '對準座標　+12.4 · 0031';
        else if (t < T.back) msg = '對準座標　' + (hash(k) < .5 ? '+' : '-') + (hash(k + 4) * 99).toFixed(1) + ' · ' + String((hash(k + 5) * 9999) | 0).padStart(4, '0');
        else if (t < T.lost) msg = '路線偏移';
        else if (t < T.retry) { msg = '找不到路線　ROUTE_NOT_FOUND'; warn = true; }
        else if (t < T.fail) msg = '重新尋路 ' + '· '.repeat(1 + Math.min(2, Math.floor((t - T.retry) / .22)));
        else { msg = '重新尋路　失敗'; warn = true; }
        msg = corrupt(msg, gl * .12, k);
        const y = H * .6 - 60, fs2 = small ? 14 : 16;
        g.textAlign = 'center'; g.font = fs2 + 'px "Noto Sans TC","Microsoft JhengHei",sans-serif';
        if ('letterSpacing' in g) g.letterSpacing = '.25em';
        if (warn || gl > .5) {
            const d = 1.5 + gl * 3;
            g.fillStyle = 'rgba(255,40,110,.7)'; g.fillText(msg, W / 2 - d, y);
            g.fillStyle = 'rgba(0,229,255,.7)'; g.fillText(msg, W / 2 + d, y);
        }
        g.fillStyle = inv ? '#e9ffd6' : (warn ? '#c21d3a' : '#173462'); g.fillText(msg, W / 2, y);
        if ('letterSpacing' in g) g.letterSpacing = '0px';
    }

    function drawGlitch(t) {
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
        driveSea(t);
        if (!seaCv) { if (!o.mini) drawText(t, 0, false); return; }
        const gl = glitchLevel(t), inv = inverted(t), cw = cv.width, ch = cv.height;
        // 凍格：一陣一陣卡住，畫面停在半秒前的那一格
        const sk = Math.floor(t * 6);
        const stall = hiccup(t) || (t > T.creep && gl > .3 && hash(sk * 9) > .62 && (t * 6 - sk) < .45);
        if (!stall && sk !== lastHeld && (t * 6 - sk) > .5) { lastHeld = sk; hg.globalCompositeOperation = 'copy'; hg.drawImage(seaCv, 0, 0); }
        // 海的畫布底是透明的（白底是外層的），凍格、反白都要先鋪白
        if (stall) { g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.drawImage(held, 0, 0); }
        if (inv) {   // 反白一格
            g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.drawImage(seaCv, 0, 0); g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.globalCompositeOperation = 'source-over';
        }
        // 紅藍分色：同一格染兩種顏色往左右錯開
        if (gl > .08) {
            const tw = tint.width, th = tint.height, d = (3 + gl * 16) * dpr;
            [['#ff2a6d', -1], ['#00e5ff', 1]].forEach(([col, s]) => {
                tg.globalCompositeOperation = 'copy'; tg.drawImage(seaCv, 0, 0, tw, th);
                tg.globalCompositeOperation = 'source-in'; tg.fillStyle = col; tg.fillRect(0, 0, tw, th);
                g.globalAlpha = .35 + gl * .35; g.drawImage(tint, s * d + (hash(sk + s) - .5) * 6 * dpr, 0, cw, ch); g.globalAlpha = 1;
            });
        }
        // 一條條錯位
        const f = Math.floor(t * 22), nS = 4 + Math.round(gl * 12);
        for (let j = 0; j < nS; j++) {
            if (hash(f * 13 + j) > .45 + gl * .5) continue;
            const sy = hash(j * 5 + f) * ch, sh = (3 + hash(j + f * 3) * 34) * dpr, dx = (hash(f + j * 9) - .5) * 90 * gl * dpr;
            g.drawImage(seaCv, 0, sy, cw, sh, dx, sy, cw, sh);
            if (hash(j * 7 + f) < .45) { g.fillStyle = hash(j + f) < .7 ? 'rgba(139,227,58,' + (.18 + .3 * gl) + ')' : 'rgba(255,40,110,' + (.12 + .2 * gl) + ')'; g.fillRect(dx, sy, cw, sh); }
        }
        // 馬賽克方塊：抓一小塊放大貼回去
        const nB = Math.round(gl * gl * 9);
        g.imageSmoothingEnabled = false;
        for (let j = 0; j < nB; j++) {
            const q = f * 7 + j * 3, bw = (40 + hash(q) * 120) * dpr, bh = (14 + hash(q + 1) * 60) * dpr, bx = hash(q + 2) * (cw - bw), by = hash(q + 3) * (ch - bh), sw = bw / (6 + hash(q + 4) * 10), shh = bh / (4 + hash(q + 5) * 6);
            g.drawImage(seaCv, bx + (hash(q + 6) - .5) * 80 * dpr, by, sw, shh, bx, by, bw, bh);
        }
        g.imageSmoothingEnabled = true;
        // 掃描線
        g.fillStyle = 'rgba(23,52,98,' + (.04 + gl * .06) + ')';
        for (let y = (t * 120 * dpr) % (6 * dpr); y < ch; y += 6 * dpr) g.fillRect(0, y, cw, dpr);
        if (!o.mini) drawText(t, gl, inv);
    }

    /* ---------- 撕裂空間 ---------- */
    let rift = null, blocks = null, sprites = null;
    const KCOL = [G, '#0b120b', PURPLE, '#e9ffd6', '#5ee7ff'];
    function makeSprites() {   // 程式碼字、條碼先畫成小圖，每格只貼圖不打字
        const list = [], CH = '0123456789ABCDEF<>/{}[]=;:#$%&*+_|404';
        for (let k = 0; k < 36; k++) {
            const glyph = k < 22, w = glyph ? 64 : 48, h = 14, c = mk(doc, w, h), x = c.getContext('2d');
            if (glyph) {
                x.font = '700 12px ui-monospace,Consolas,monospace'; x.textBaseline = 'middle';
                x.fillStyle = k % 5 === 0 ? '#e9ffd6' : k % 7 === 0 ? '#d7b8ff' : G;
                let str = ''; for (let j = 0; j < 4 + (hash(k * 3) * 6 | 0); j++) str += CH[(hash(k * 17 + j) * CH.length) | 0];
                x.fillText(str, 1, h / 2 + 1);
            } else {
                let px = 0; while (px < w) { const bw = 1 + (hash(k * 11 + px) * 4 | 0); if (hash(k + px * 3) < .55) { x.fillStyle = hash(px + k) < .75 ? G : '#e9ffd6'; x.fillRect(px, 0, bw, h); } px += bw + 1; }
            }
            list.push(c);
        }
        return list;
    }
    function prepTear() {
        snap = mk(doc, cv.width, cv.height);
        const sg = snap.getContext('2d');
        sg.fillStyle = '#fff'; sg.fillRect(0, 0, snap.width, snap.height);
        if (seaCv) sg.drawImage(seaCv, 0, 0);
        sg.drawImage(cv, 0, 0);
        night = buildNight(doc, W, H);
        rift = makeRift(W, H);
        sprites = makeSprites();
        blocks = [];
        const NB = small ? 520 : 900;
        for (let k = 0; k < NB; k++) {
            const h = hash(k * 1.37 + .5), layer = h < .42 ? 0 : h < .8 ? 1 : 2, kind = hash(k * 6.1), kc = hash(k * 8.3);
            const b = {
                f: hash(k * 9.7), layer, id: k,
                u: lerp(-.55, 1.15, hash(k * 4.7)) * (hash(k * 2.1) < .82 ? 1 : 1.7),   // 跨在邊上、偏外側（裡面留給雨夜），少數飄得比較遠
                v: [40, 120, 260][layer] * (.6 + hash(k * 7.1) * .9) * (hash(k * 2.9) < .12 ? -.6 : 1),   // 沿著外框繞，一成逆流
                bw: lerp([5, 9, 14][layer], [18, 30, 48][layer], hash(k * 13.1)), bh: lerp([2, 3, 4][layer], [6, 10, 13][layer], hash(k * 14.3)),
                kind: kind < .42 ? 'solid' : kind < .7 ? 'glyph' : 'bar', spr: kind < .7 ? (hash(k * 12.3) * 22 | 0) : 22 + (hash(k * 12.3) * 14 | 0),
                col: kc < .5 ? 0 : kc < .72 ? 1 : kc < .86 ? 2 : kc < .96 ? 3 : 4
            };
            blocks.push(b);
        }
        drops = [];
        for (let i = 0; i < (small ? 90 : 160); i++) drops.push({ x: hash(i * 2.3) * W * 1.4 - W * .2, y: hash(i * 4.1) * H, sp: 900 + hash(i * 6.7) * 900, L: 10 + hash(i * 8.9) * 26, near: hash(i * 1.7) < .3 });
        if (sea && sea.throttle) sea.throttle(0);
    }
    function drawNight(t, fall) {
        const zs = 1 + fall * .25;
        g.save(); g.translate(W / 2, H * .55); g.scale(zs, zs); g.translate(-W / 2, -H * .55 - fall * H * .05);
        g.drawImage(night, 0, 0, W, H); g.restore();
        const st = 1 + fall * 3;   // 雨：兩層，越往下衝雨線越長
        ['far', 'near'].forEach(layer => {
            const near = layer === 'near';
            g.strokeStyle = near ? 'rgba(190,210,255,.42)' : 'rgba(150,170,240,.24)'; g.lineWidth = near ? 1.3 : .8; g.beginPath();
            drops.forEach(d => {
                if (d.near !== near) return;
                const y = (d.y + t * d.sp) % (H + 120) - 60, x = d.x + y * .12, L = d.L * st * (near ? 1.4 : 1);
                g.moveTo(x, y); g.lineTo(x - L * .12, y - L);
            });
            g.stroke();
        });
        const lf = Math.exp(-Math.max(0, t - (T.open + 1.2)) * 9) * (t > T.open + 1.2 ? 1 : 0);   // 閃電一次
        if (lf > .01) { g.fillStyle = 'rgba(205,215,255,' + (lf * .22) + ')'; g.fillRect(0, 0, W, H); }
    }
    function drawTear(t) {
        const F = rift;
        // 撕裂點先是一個小點，沿著骨架往兩頭裂過去、同時張開（T.crack→T.push 約 1.6 秒）；衝進去時整個撐開
        // 速度曲線 .2u＋.8u^2.3：一開頭慢一下，很快就開始加速（起步不是 0，不會卡住不動）
        const grow0 = seg(t, T.crack, T.push), pushU = seg(t, T.push, T.full), fall = in3(pushU);
        const acc = .2 * grow0 + .8 * Math.pow(grow0, 2.3);
        const reach = F.maxD * acc + 6 + fall * F.maxD;
        const wid = H * .11 * Math.pow(acc, 1.5) + fall * H * 2.4;
        const O = outline(F, reach, wid, t);
        const band = 3 + 11 * Math.pow(grow0, .8) + fall * 26;   // 邊上那圈程式碼河多寬（細一點，洞裡的雨夜才看得到）
        const shake = (t < T.crack + .3 ? (1 - seg(t, T.crack, T.crack + .3)) * 4 : 0) + fall * 4 + grow0 * 1.2;
        const sx = (hash(Math.floor(t * 40)) - .5) * shake, sy = (hash(Math.floor(t * 40) + 7) - .5) * shake;
        g.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
        g.fillStyle = '#fff'; g.fillRect(-10, -10, W + 20, H + 20);
        g.drawImage(snap, 0, 0, W, H);
        // ① 周圍的空間被往裂口拖、扭：一圈一圈往外，每圈把畫面往中心縮一點、轉一點
        const rings = 5;
        for (let k = rings; k >= 1; k--) {
            const s1 = 1 + k * .55, pull = (.1 / k) * (.3 + grow0) , sw = (.05 / k) * Math.sin(t * 1.7 + k) * (.4 + grow0);
            g.save(); g.beginPath();
            O.raw.forEach((p, i) => { const x = F.cx + (p[0] - F.cx) * s1, y = F.cy + (p[1] - F.cy) * (1 + (s1 - 1) * 2.2); i ? g.lineTo(x, y) : g.moveTo(x, y); });
            g.closePath(); g.clip();
            g.translate(F.cx, F.cy); g.rotate(sw); g.scale(1 - pull, 1 - pull); g.translate(-F.cx, -F.cy);
            g.globalAlpha = .9; g.drawImage(snap, 0, 0, W, H); g.restore();
        }
        g.globalAlpha = 1;
        // ② 裂口裡：雨夜
        g.save(); g.beginPath();
        for (let i = 0; i < O.n; i++) { const q = band * .1, x = O.X[i] + O.NX[i] * q, y = O.Y[i] + O.NY[i] * q; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.closePath(); g.clip();
        g.setTransform(dpr, 0, 0, dpr, 0, 0); drawNight(t, fall);
        g.restore();
        g.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
        // ③ 程式碼河：沿著外框一圈一圈繞著流，三層疊（遠慢小淡、近快大亮），邊就是這些方塊疊出來的
        const k = Math.floor(t * 14), sc0 = clamp(.35 + band / 16, .35, 1.7);
        for (let L = 0; L < 3; L++) {
            const al = [.5, .8, .96][L];
            blocks.forEach(b => {
                if (b.layer !== L || hash(b.id * 3 + k) < .1) return;
                let s = (b.f * O.L + b.v * (t - T.crack)) % O.L; if (s < 0) s += O.L;
                const i = Math.min(O.n - 1, (s / DS) | 0), off = b.u * band;
                const x = O.X[i] + O.NX[i] * off, y = O.Y[i] + O.NY[i] * off;
                const tx = -O.NY[i], ty = O.NX[i];   // 切線（流的方向）
                g.setTransform(tx * sc0 * dpr, ty * sc0 * dpr, -ty * sc0 * dpr, tx * sc0 * dpr, (x + sx) * dpr, (y + sy) * dpr);
                g.globalAlpha = al * (Math.abs(b.u) > 1.1 ? .5 : 1);
                if (b.kind === 'solid') { g.fillStyle = KCOL[b.col]; g.fillRect(-b.bw / 2, -b.bh / 2, b.bw, b.bh); }
                else g.drawImage(sprites[b.spr], -b.bw / 2, -b.bh / 2, b.bw * (b.kind === 'glyph' ? 2 : 1.4), b.bh * (b.kind === 'glyph' ? 1.4 : 1));
            });
        }
        g.globalAlpha = 1; g.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
        // ④ 沿著外框一直跑的光線（裡一條、外一條，速度不同）
        [[-.2, 240, [24, 16], 'rgba(139,227,58,.95)', 1.5], [1.25, -130, [7, 20], 'rgba(233,255,214,.65)', 1]].forEach(([f, sp, dash, col, lw]) => {
            g.beginPath();
            for (let i = 0; i < O.n; i++) { const x = O.X[i] + O.NX[i] * band * f, y = O.Y[i] + O.NY[i] * band * f; i ? g.lineTo(x, y) : g.moveTo(x, y); }
            g.closePath();
            g.save(); g.setLineDash(dash); g.lineDashOffset = -t * sp; g.shadowColor = G; g.shadowBlur = 8; g.strokeStyle = col; g.lineWidth = lw; g.stroke(); g.restore();
        });
        // 撕裂點剛冒出來那一下：一點白綠的光
        const fl = Math.exp(-Math.max(0, t - T.crack) * 6) * (t >= T.crack ? 1 : 0);
        if (fl > .02) { const rg = g.createRadialGradient(F.cx, F.cy, 0, F.cx, F.cy, 120); rg.addColorStop(0, 'rgba(233,255,214,' + fl + ')'); rg.addColorStop(1, 'rgba(139,227,58,0)'); g.fillStyle = rg; g.fillRect(F.cx - 130, F.cy - 130, 260, 260); }
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const cover = seg(t, T.full - .15, T.full);   // 撐滿之後：整片都是夜城
        if (cover > 0) { g.save(); g.globalAlpha = cover; drawNight(t, fall); g.restore(); }
    }
    function drawAfter(t) {   // 撐滿之後（等影片或落地）：一直下著雨往下掉
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawNight(t, 1 + Math.min(1, (t - T.full) * .2));
    }

    function sounds(t) {
        if (!A.ctx) return;
        HICCUPS.forEach((b, i) => { if (t >= b) once('h' + i, () => hit(A, 'glitch', .12 + i * .05, 1.7)); });
        if (t >= .8) once('v0', () => { A.dens = .06; voices(A, true); });   // 人聲先只有一兩聲，聽不太清楚
        if (t >= T.creep) once('g0', () => hit(A, 'glitch', .4));
        if (t < T.crack && t >= .8) A.dens = clamp(.06 + seg(t, T.creep - .4, T.lost + .6) * .94, 0, 1) * (t > T.fail ? .7 : 1);
        if (t >= T.back) once('back', () => hit(A, 'glitch1', .6, .8));
        if (t >= T.lost) once('lost', () => { hit(A, 'error', .7); hit(A, 'glitch', .35, 1.3); });
        [0, .22, .44].forEach((d, i) => { if (t >= T.retry + d) once('beep' + i, () => hit(A, 'beep', .45, 1 + i * .12)); });
        if (t >= T.fail) once('fail', () => hit(A, 'error', .55, .85));
        if (t >= T.crack) once('crack', () => { A.dens = 0; voices(A, false); boom(A); hit(A, 'glitch1', .6, .55); hit(A, 'glitch', .35, .7); });
        if (t >= T.open) once('rain', () => rainOn(A));
        if (t >= T.push) once('push', () => { hit(A, 'glitch1', .45, .45); whoosh(A, T.full - T.push); });
    }

    const MINI_END = HICCUPS[HICCUPS.length - 1] + .25;
    function frameMini(t) {
        if (t >= MINI_END || reduce) { api.destroy(); return; }
        HICCUPS.forEach((b, i) => { if (t >= b) once('h' + i, () => hit(A, 'glitch', .1 + i * .04, 1.7)); });
        let near = false; for (const b of HICCUPS) if (t >= b - .02 && t < b + .16) near = true;
        if (near) drawGlitch(t); else { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); driveSea(t); }
    }
    function frame(now) {
        if (dead) return;
        raf = W0.requestAnimationFrame(frame);
        let t = (now - t0) / 1000 / slow;
        if (skipTo && t < skipTo) { t0 = now - skipTo * 1000 * slow; t = skipTo; }
        if (o.mini) { frameMini(t); return; }
        if (reduce) { drawReduced(t); return; }
        sounds(t);
        if (t < T.crack) drawGlitch(t);
        else {
            if (!snap) prepTear();
            if (t < T.full) drawTear(t); else drawAfter(t);
        }
        if (t >= T.full && !resolved) { resolved = true; doneRes(); }
    }
    /* 系統設了減少動態：不晃不撕，字停一下就淡成夜城 */
    function drawReduced(t) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (!night) { night = buildNight(doc, W, H); drops = []; }
        g.clearRect(0, 0, W, H);
        const u = seg(t, 1.2, 1.9);
        g.globalAlpha = u; g.drawImage(night, 0, 0, W, H); g.globalAlpha = 1;
        if (u < 1) { g.textAlign = 'center'; g.font = '16px "Noto Sans TC","Microsoft JhengHei",sans-serif'; g.fillStyle = 'rgba(194,29,58,' + (1 - u) + ')'; g.fillText('找不到路線', W / 2, H * .6 - 60); }
        if (t > 1.9 && !resolved) { resolved = true; doneRes(); }
    }
    raf = W0.requestAnimationFrame(frame);

    const api = {
        done,
        get t() { return (performance.now() - t0) / 1000 / slow; },
        /* 跳到某一秒（測試、小樣用） */
        seek(sec) { skipTo = sec; },
        /* 略過：直接撐滿 */
        skip() { skipTo = T.full; },
        destroy() {
            if (dead) return; dead = true;
            W0.cancelAnimationFrame(raf);
            if (sea && sea.throttle) sea.throttle(1);
            cv.remove(); [cv, tint, held, snap, night].concat(sprites || []).forEach(free);
            if (!resolved) { resolved = true; doneRes(); }
        }
    };
    return api;
}

/* prepare 在使用者點了按鈕那一下叫（瀏覽器那時才准出聲）：建聲音、開始抓音檔；之後 run 真的開演 */
function prepare(opts) {
    opts = opts || {};
    const A = makeAudio(opts.sound !== false, opts.only);
    return { run: (host, sea, o) => run(A, host, sea, o || {}), close: (ms) => closeAudio(A, ms), get audio() { return A.ctx ? A.ctx.state : 'off'; } };
}

const API = { prepare, T };
win.AureliaRift = API; window.AureliaRift = API;
})();
