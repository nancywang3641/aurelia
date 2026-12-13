// ----------------------------------------------------------------
// 素顏企劃 RAW 的轉場（OS_RAW_FX）：六種，各接在一個切換上
//   cover  網點擦拭＋視差：素顏企劃換整頁一律用它（os_raw_agency_ui.js 的 pageGo）；打開素顏企劃那一下是 enter（同一套，蓋在大廳那一格上）。舊畫面退後 → 色塊／弧線／小點三層不同速度掃過、蓋滿 → 換畫面 → 蓋住那層下緣開孔、一排排往上露出新畫面
//   cut    錄影機切鏡：監控換房間。取景框四角內收、REC、時間碼 → 一下雜訊（換房間在這裡）→ 四角退回
//   spot   舞台追光：公演正式播出、MV 開播。燈暗 → 兩道光從兩邊掃進來、照到哪亮哪 → 全亮（只蓋在已經畫好的畫面上）
//   fly    照片飛過去：資料夾那張照片飛到監控底下他的頭像，其他東西直接換
//   sheetIn／sheetOut  一般窗輕開關：底下壓暗、窗浮上來一點；關的時候更快
//   milk／develop  生圖等待：格子換成乳白相紙慢慢流動；照片到了顯影一次（純 CSS，等完就拆）
// 規矩：大廳設置「演出動畫」關掉（aurelia_reveal_fx='0'）或系統要求減少動態＝不演、直接換；演的時候點一下跳完；
//   只在演的那一兩秒有 rAF，演完拆層、清掉保險計時器，不留任何東西在背景跑。rAF 在畫面沒合成時不會跑，所以每段都掛一個保險 setTimeout 收尾
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const lerp = (a, b, t) => a + (b - a) * t, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
    const E = { out: t => 1 - Math.pow(1 - t, 3), in: t => t * t * t, io: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 };

    function off() {
        try { if (localStorage.getItem('aurelia_reveal_fx') === '0') return true; } catch (e) {}
        try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
    }
    // 一段補間：rAF 推進；job.skip（點一下）或保險計時器到了就直接跳到終點
    //   cue＝這一段的聲音名字：在這段動畫畫出第一格的那一刻才叫（不是叫 run 的那一刻），跳完的不叫
    function run(job, ms, fn, cue, cueOpts) {
        return new Promise(res => {
            let done = false, t0 = 0, safe = 0;
            const fin = () => { if (done) return; done = true; clearTimeout(safe); try { fn(1); } catch (e) {} res(); };
            if (job.skip) return fin();
            safe = setTimeout(fin, ms + 400);
            const f = now => {
                if (done) return;
                if (job.skip) return fin();
                if (!t0) { t0 = now; if (cue) sfx(job, cue, cueOpts); mark(cue || 'seg', ms); }
                const p = cl((now - t0) / ms);
                try { fn(p); } catch (e) {}
                if (p < 1) requestAnimationFrame(f); else fin();
            };
            requestAnimationFrame(f);
        });
    }
    const wait = (job, ms) => run(job, ms, () => {});
    // 轉場的聲音（os_raw_sfx.js）：只在真的有演的時候叫（演出動畫關掉的路徑走不到這裡）；
    //   記在 job 上，點一下跳完時 skipNow 把正在響的收掉、還沒響的不再響，最多補放收尾那一下（job.tail）
    function sfx(j, n, o) {
        if (j && j.skip) return null;
        const S = win.OS_RAW_SFX || window.OS_RAW_SFX;
        const h = S && S.play(n, Object.assign({ late: .08 }, o));
        if (h && j) { j.snd.push(h); if (n === j.tail) j.tailDone = true; }
        return h;
    }
    // 測對拍：OS_RAW_FX.trace 設成陣列就記下每段動畫第一格的時間
    function mark(n, ms) { const T = api.trace; if (Array.isArray(T)) T.push({ n, t: performance.now(), ms }); }
    // 蓋在 host 上的一層（擋點擊；點一下＝跳完）
    function job(host, z) {
        const r = host && host.getBoundingClientRect();
        if (!r || r.width < 40 || r.height < 40) return null;
        if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
        const lay = document.createElement('div');
        lay.className = 'rfx-layer';
        if (z) lay.style.zIndex = z;
        host.appendChild(lay);
        const j = { host, lay, W: r.width, H: r.height, skip: false, snd: [], tail: null, tailDone: false };
        lay.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); skipNow(j); });
        j.canvas = () => {
            const c = document.createElement('canvas'), dpr = 1;   // 動的時候看不出糊，1 倍省一半以上的填色量
            c.width = Math.round(j.W * dpr); c.height = Math.round(j.H * dpr);
            lay.appendChild(c);
            const g = c.getContext('2d'); g.scale(dpr, dpr);
            return g;
        };
        j.end = () => { lay.remove(); };
        return j;
    }
    function skipNow(j) {
        if (j.skip) return;
        j.snd.forEach(h => h.stop(60)); j.snd = [];
        const tail = !j.tailDone && j.tail;
        j.skip = true;
        if (tail) { const S = win.OS_RAW_SFX || window.OS_RAW_SFX; if (S) S.play(tail); }
    }
    // 換畫面那一下：同步或 Promise 都收；出錯也要把層拆掉
    async function doSwap(swap) { try { await swap(); } catch (e) { console.warn('[RAW 轉場] 換畫面出錯', e); } }
    // 暫時改某元素的樣式，結束時還原（換畫面後元素可能已經被拆掉，還原也不會出事）
    function hold(el, props) {
        if (!el) return { set() {}, back() {} };
        const was = {}; props.forEach(k => { was[k] = el.style[k]; });
        return { set(o) { Object.keys(o).forEach(k => { el.style[k] = o[k]; }); }, back() { props.forEach(k => { el.style[k] = was[k]; }); } };
    }

    // ── 網點擦拭＋視差（素顏企劃換整頁一律用它）：封面退後 BACK、三層掃過蓋滿 SWEEP、換畫面、底下一排排開孔 OPEN，合計約 1.3 秒
    const WIPE = { BACK: 320, SWEEP: 700, OPEN: 600 };
    async function cover(host, swap, o) {
        o = o || {};
        const j = !off() && job(host, o.z || 90);
        if (!j) { await doSwap(swap); return; }
        try {
            const g = j.canvas(), W = j.W, H = j.H, sk = H * .2, step = Math.max(16, W / 44);
            const slab = (y, h, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, y + sk); g.lineTo(W, y); g.lineTo(W, y + h); g.lineTo(0, y + h + sk); g.fill(); };
            const bridge = (p, dot) => {
                g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
                const cy = lerp(H + sk, -sk * 1.3, E.io(cl((p - .3) / .62)));
                slab(cy, H * 2, '#27172f');
                g.fillStyle = 'rgba(240,204,139,.5)';
                const oy = -dot * step * 2.2;
                g.beginPath();   // 小點、孔都收成一條路徑填一次（一顆一顆 fill 在大畫面上一格要上千次）
                for (let y = (oy % step) + step; y < H + step; y += step) for (let x = ((Math.round((y - oy) / step) % 2) * step) / 2; x < W; x += step) { if (y > cy + sk * (1 - x / W)) { g.moveTo(x + 1.4, y); g.arc(x, y, 1.4, 0, 7); } }
                g.fill();
                g.lineCap = 'round';
                for (let i = 0; i < 3; i++) {
                    // 線尾在 q＝1 收到跟線頭同一點、走完就不畫：舊版尾巴留 0.15 弧度，直手機上那截停在左下角，等換畫面時一直掛著
                    const q = E.io(cl((p - .06 - i * .07) / .62)); if (q <= 0 || q >= 1) continue;
                    const r = W * (.62 + i * .2), head = lerp(-.05, -1.45, q), tail = head + .55 * Math.sin(q * Math.PI);
                    g.strokeStyle = i === 1 ? 'rgba(240,204,139,.95)' : 'rgba(245,212,200,.8)'; g.lineWidth = Math.max(2, W / (i === 1 ? 260 : 380));
                    g.beginPath(); g.arc(-W * .18, H * 1.25, r, tail, head, true); g.stroke();
                }
                const n1 = E.io(cl((p - .04) / .62)), n2 = E.io(cl((p - .2) / .5));
                const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#f5d4c8'); gr.addColorStop(.55, '#e5a7b3'); gr.addColorStop(1, '#c98aa0');
                slab(lerp(H * 1.1, -H * 1.3, n1), H * .32, gr);
                slab(lerp(H * 1.4, -H * .9, n2), H * .06, '#f5d4c8');
            };
            const fh = hold(o.from, ['transform', 'filter', 'opacity', 'transformOrigin']);
            fh.set({ transformOrigin: '50% 50%' });
            await Promise.all([
                o.from ? run(j, WIPE.BACK, p => { const e = E.io(p); fh.set({ transform: `scale(${1 - .06 * e}) translateY(${-2 * e}%)`, filter: `brightness(${1 - .5 * e})`, opacity: String(1 - .3 * e) }); }, 'wipe.back') : null,
                run(j, WIPE.SWEEP, p => bridge(p, p), 'wipe.sweep'),
            ]);
            await doSwap(swap);
            fh.back();
            const cell = Math.max(14, W / 30), R = cell * .76;
            await run(j, WIPE.OPEN, p => {
                bridge(1, 1 + p * .5);
                g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath();
                for (let y = H + cell / 2, row = 0; y > -cell; y -= cell * .87, row++) {
                    const k = (H - y) / H, v = cl((p * 1.45 - k * .95) / .5), r = R * Math.pow(v, 1.3);
                    if (r < .3) continue;
                    for (let x = (row % 2) * cell / 2; x < W + cell; x += cell) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); }
                }
                g.fill();
                g.globalCompositeOperation = 'source-over';
            }, 'wipe.open');
        } finally { j.end(); }
    }

    // ── 打開素顏企劃那一下（control_center.js 的 launchGameApp('raw') 叫）：大廳那一格先透明、遊戲先藏著，
    //   三層掃過蓋住大廳 → 等遊戲畫好（ready＝launch 回的 Promise，最多等 5 秒）→ 開孔露出遊戲
    async function enter(panel, content, ready) {
        const ch = hold(content, ['visibility']), ph = hold(panel, ['background']);
        const show = () => { ph.back(); ch.back(); };
        if (off()) { show(); return; }
        ch.set({ visibility: 'hidden' }); ph.set({ background: 'transparent' });
        try { await cover(panel, () => { show(); return Promise.race([ready, new Promise(r => setTimeout(r, 5000))]); }, { z: 2147483000 }); }
        finally { show(); }
    }

    // ── 錄影機切鏡（zoom＝房間那張圖，跟著推近再拉回）
    async function cut(host, swap, o) {
        o = o || {};
        const j = !off() && job(host, 30);
        if (!j) { await doSwap(swap); return; }
        j.tail = 'cut.switch';
        let tick = 0;
        try {
            j.lay.classList.add('rfx-rec');
            j.lay.innerHTML = '<i class="rfx-cn tl"></i><i class="rfx-cn tr"></i><i class="rfx-cn bl"></i><i class="rfx-cn br"></i><i class="rfx-x"></i><b class="rfx-rec-t"><em></em>REC</b><span class="rfx-rec-st">CAM 1 ▸ CAM 2</span><span class="rfx-rec-tc">00:00:00;00</span>';
            const tc = j.lay.querySelector('.rfx-rec-tc'), st = j.lay.querySelector('.rfx-rec-st'); let f = 0;
            tick = setInterval(() => { f += 2; tc.textContent = '00:00:' + String(Math.floor(f / 30) % 60).padStart(2, '0') + ';' + String(f % 30).padStart(2, '0'); }, 66);
            const zh = () => hold(o.zoom && o.zoom(), ['transform', 'filter', 'translate', 'transformOrigin']);
            let z = zh(); z.set({ transformOrigin: '50% 50%' });
            j.lay.style.opacity = 0;
            await run(j, 420, p => { const e = E.out(p); j.lay.style.setProperty('--ins', (e * 7) + '%'); j.lay.style.opacity = cl(p * 3); const k = E.io(p); z.set({ transform: `scale(${1 + .07 * k})`, filter: `saturate(${1 - .55 * k})` }); }, 'cut.rec');
            const g = j.canvas(), W = j.W, H = j.H; g.canvas.style.mixBlendMode = 'screen';
            let swapped = false, swapP = null;
            await run(j, 340, p => {
                g.clearRect(0, 0, W, H);
                if (p < 1) {
                    for (let i = 0; i < 16; i++) { const y = Math.random() * H, h = 1 + Math.random() * 9; g.fillStyle = `rgba(${Math.random() < .5 ? '229,167,179' : '245,212,200'},${.2 + Math.random() * .5})`; g.fillRect(0, y, W, h); }
                    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, ((p * 1.6) % 1) * H, W, H * .09);
                }
                if (p >= .5 && !swapped) { swapped = true; z.back(); swapP = doSwap(swap); st.textContent = 'CAM 2 ▸ LIVE'; if (!j.skip) { sfx(j, 'cut.switch'); mark('cut.switch'); } }   // 掉格直接跳過一半也照樣在換台那一格響；點掉的交給 skipNow 補收尾
                if (!swapped) z.set({ translate: `${(Math.random() - .5) * 16}px 0` });
            }, 'cut.jam');
            if (!swapped) { z.back(); await doSwap(swap); } else if (swapP) await swapP;
            z = zh(); z.set({ transformOrigin: '50% 50%' });
            g.canvas.remove();
            await run(j, 520, p => { const e = E.io(p); j.lay.style.setProperty('--ins', (7 - 7 * e) + '%'); z.set({ transform: `scale(${1.07 - .07 * e})`, filter: `saturate(${.45 + .55 * e})` }); });
            z.back();
            await run(j, 280, p => { j.lay.style.opacity = 1 - p; });
        } finally { clearInterval(tick); j.end(); }
    }

    // ── 舞台追光（畫面已經畫好；這層從全黑開兩個光洞，最後全亮）
    //   o.onHit：舞台真的被照亮那一格叫（光洞開始長大，第二段 p≈.55；公演接觀眾尖叫）。燈「咚」在光束出現那格
    async function spot(host, o) {
        o = o || {};
        const j = !off() && job(host, 95);
        if (!j) return;
        try {
            const g = j.canvas(), W = j.W, H = j.H;
            const beam = (ox, sx, sy, a) => {
                const x0 = ox / 100 * W, y0 = -H * .08, x1 = sx / 100 * W, y1 = sy / 100 * H, half = W * .07;
                const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(240,204,139,${.5 * a})`); gr.addColorStop(1, `rgba(245,212,200,${.08 * a})`);
                g.fillStyle = gr; g.beginPath(); g.moveTo(x0 - 4, y0); g.lineTo(x0 + 4, y0); g.lineTo(x1 + half, y1); g.lineTo(x1 - half, y1); g.fill();
            };
            const hole = (x, y, r) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, '#000'); gr.addColorStop(.55, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
            await run(j, 360, p => { g.clearRect(0, 0, W, H); g.fillStyle = `rgba(7,4,10,${.96 * E.out(p)})`; g.fillRect(0, 0, W, H); }, 'spot.dark');
            let hit = false;
            await run(j, 1300, p => {
                if (!hit && p >= .55) { hit = true; if (!j.skip) { mark('spot.hit'); if (o.onHit) { try { o.onHit(j); } catch (e) {} } } }
                const m = E.io(cl(p / .7)), grow = E.in(cl((p - .55) / .45)), a = cl(p * 4) * (1 - cl((p - .75) / .25));
                const x1 = lerp(4, 40, m), y1 = lerp(78, 62, m), x2 = lerp(96, 62, m), y2 = lerp(30, 60, m), rad = lerp(Math.min(W, H) * .2, Math.hypot(W, H), grow);
                g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
                g.fillStyle = 'rgba(7,4,10,.96)'; g.fillRect(0, 0, W, H);
                g.globalCompositeOperation = 'destination-out'; hole(x1 / 100 * W, y1 / 100 * H, rad); hole(x2 / 100 * W, y2 / 100 * H, rad);
                g.globalCompositeOperation = 'screen'; beam(18, x1, y1, a); beam(82, x2, y2, a);
                g.globalCompositeOperation = 'source-over';
            }, 'spot');   // 錄好的燈聲開頭就是「咚」
        } finally { j.end(); }
    }

    // ── 照片飛過去：src 那張先浮起來 → 換畫面 → 找到 dst，飛過去、兩張交叉淡換
    async function fly(host, src, swap, findDst) {
        const hr = host && host.getBoundingClientRect(), a = src && src.getBoundingClientRect();
        if (off() || !hr || !a || !a.width) { await doSwap(swap); return; }
        const j = job(host, 92);
        if (!j) { await doSwap(swap); return; }
        try {
            j.lay.style.pointerEvents = 'none';
            const box = document.createElement('div'); box.className = 'rfx-fly';
            const c1 = src.cloneNode(true); c1.removeAttribute('data-r'); box.appendChild(c1); j.lay.appendChild(box);
            const put = (x, y, w, h, s, sh) => { box.style.left = (x - hr.left) + 'px'; box.style.top = (y - hr.top) + 'px'; box.style.width = w + 'px'; box.style.height = h + 'px'; box.style.transform = `scale(${s})`; box.style.filter = `drop-shadow(0 ${10 * sh}px ${14 * sh}px #000a)`; };
            put(a.left, a.top, a.width, a.height, 1, 0);
            const sv = hold(src, ['visibility']); sv.set({ visibility: 'hidden' });
            await run(j, 170, p => put(a.left, a.top - 6 * E.out(p), a.width, a.height, 1 + .08 * E.out(p), p), 'fly.lift');
            await doSwap(swap);
            sv.back();
            const dst = findDst && findDst();
            const b = dst && dst.getBoundingClientRect();
            if (!b || !b.width) { await run(j, 220, p => { box.style.opacity = 1 - p; }); return; }
            const dv = hold(dst, ['visibility']); dv.set({ visibility: 'hidden' });
            const c2 = dst.cloneNode(true); c2.style.opacity = 0; box.appendChild(c2);
            await run(j, 620, p => {
                const e = E.io(p);
                put(lerp(a.left, b.left, e), lerp(a.top - 6, b.top, e) - Math.sin(e * Math.PI) * j.H * .1, lerp(a.width, b.width, e), lerp(a.height, b.height, e), 1.08 - .08 * e, 1 - e);
                c2.style.opacity = cl((p - .3) / .4); c1.style.opacity = 1 - cl((p - .35) / .4);
            }, 'fly.swish');
            sfx(j, 'fly.land'); mark('fly.land');   // 落到頭像上那一格
            dv.back();
        } finally { j.end(); }
    }

    // ── 一般窗輕開關（Web Animations：跑完自己結束；保險計時器收尾）
    function sheetIn(mask) {
        if (off() || !mask || !mask.animate) return;
        sfx(null, 'sheet', { late: .6 }); mark('sheet');   // 跟窗出現同一格；陪襯：同一下已經有別的聲音（資料夾、筆電）就不出
        const sh = mask.firstElementChild, side = mask.classList.contains('is-drawer');
        mask.animate([{ backgroundColor: 'rgba(14,7,16,0)' }, { backgroundColor: getComputedStyle(mask).backgroundColor }], { duration: 240, easing: 'ease-out' });
        if (sh) sh.animate([{ opacity: 0, transform: side ? 'translateX(18px)' : 'translateY(14px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
    function sheetOut(mask) {
        if (!mask) return;
        if (off() || !mask.animate) { mask.remove(); return; }
        mask.classList.add('rfx-closing');
        const sh = mask.firstElementChild, side = mask.classList.contains('is-drawer');
        let gone = false;
        const done = () => { if (gone) return; gone = true; clearTimeout(safe); mask.remove(); };
        const safe = setTimeout(done, 400);
        mask.animate([{ backgroundColor: getComputedStyle(mask).backgroundColor }, { backgroundColor: 'rgba(14,7,16,0)' }], { duration: 170, easing: 'ease-in', fill: 'forwards' });
        const an = sh ? sh.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: side ? 'translateX(18px)' : 'translateY(10px) scale(.98)' }], { duration: 170, easing: 'ease-in', fill: 'forwards' }) : null;
        if (an) an.finished.then(done, done); else done();
    }

    // ── 生圖等待：格子裡放一張乳白相紙（只有 CSS 動畫，拆掉就停）
    //   bare＝格子本身已經有相框（定裝照、小卡）：只鋪乳白那層，不再套一圈奶油框
    function milk(el, cap, bare) {
        if (!el || el.querySelector(':scope > .rfx-pol')) return;
        el.classList.add('rfx-waiting');
        el.insertAdjacentHTML('beforeend', `<i class="rfx-pol${bare ? ' is-bare' : ''}${off() ? ' is-still' : ''}" aria-hidden="true"><i class="rfx-milk"></i><b>${cap || '顯影中…'}</b></i>`);
    }
    function unmilk(el) { if (!el) return; el.classList.remove('rfx-waiting'); el.querySelectorAll(':scope > .rfx-pol').forEach(x => x.remove()); }
    // 照片到了：掛一次顯影（CSS keyframes，跑完就停）；i＝第幾張，一張張錯開
    function develop(img, i) {
        if (!img || off()) return;
        img.style.setProperty('--rfx-d', ((i || 0) * .26) + 's');
        img.classList.add('rfx-dev');
        // 一批照片只響第一張；照這張 CSS 動畫自己的進度，過了 --rfx-d 那段延遲、真的開始顯影那一格才出聲
        const S = win.OS_RAW_SFX || window.OS_RAW_SFX;
        if (!i && S && S.follow && img.getAnimations) { const an = img.getAnimations().find(a => a.animationName === 'rfx-dev'); if (an) S.follow(an, [[0, 'develop', { late: .6 }]], null, mark); }
    }

    const api = { off, cover, enter, cut, spot, fly, sheetIn, sheetOut, milk, unmilk, develop, trace: null };
    win.OS_RAW_FX = window.OS_RAW_FX = api;
})();
