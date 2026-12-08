// ----------------------------------------------------------------
// [檔案] vn_loader_chamber.js — 開場 Loading 的「視差校準艙」背景
// 路徑：os_phone/vn_story/vn_loader_chamber.js
// 職責：只做 loading 畫面的氣氛層（點線串穿梭／中央金軸螺旋／HUD／提示），
//       進度條、狀態文字、跳過按鈕仍是 vn_core 那三個原件，這裡不碰。
//
// 畫面（12-09 換掉四位管理員的待機影片＋準星框＋七層透視框＋資料碎片）：
//   ・深藍底，兩旁一串串直的點線（遠近不同），整片往鏡頭前進：遠的從中間冒出來、越近越往兩旁散開、
//     越亮越粗、移得越快，到眼前淡掉再從遠處補一串（跟世界門 DIVE 穿梭同一種往前衝的感覺）
//   ・中央一根金色直軸串七顆節點，一條半透明緞帶繞著軸慢慢轉（前半圈亮金、後半圈淡藍，軸從中間穿過）；
//     節點由上往下輪流亮一下
//   ・全部畫在同一張 canvas，一個 rAF；沒有影片、沒有圖檔要載
//   ・階段：text＝正常速度；img＝穿梭加速一陣；done＝節點全亮＋閃光
//
// 🎨 兩套配色變數照舊（dark 預設；light＝灰白底，setTheme('light') 才用）
// 🚨 收掉 loading 一定要 stop()：面板只是被 display:none 藏起來的話 DOM 還在，
//    rAF 迴圈會一直空轉燒電（跟持續型特效那次是同一個坑）。
// ----------------------------------------------------------------
(function () {
    if (window.VN_LoaderChamber) return;

    const STRINGS = 28;      // 點線串數量
    const NODES = 7;         // 中央金軸上的節點
    const Z_FAR = 7, Z_NEAR = 0.55;   // 串的遠近範圍（世界座標，越小越近）

    const CSS = [
        '#vn-start-loader{--vsl-bg:#eceff5;',
        '--vsl-wash:radial-gradient(90% 70% at 50% 42%,rgba(112,152,200,.30),transparent 70%),',
        'radial-gradient(140% 60% at 50% 110%,rgba(96,140,192,.30),transparent 66%);',
        '--vsl-title:#2f4864;--vsl-sub:rgba(78,112,152,.58);--vsl-val:#24557f;--vsl-foot:rgba(78,112,152,.42);',
        '--vsl-track:rgba(90,126,168,.20);--vsl-bar:linear-gradient(90deg,rgba(74,134,196,.30),#3d7cbe);',
        '--vsl-dot:#2a6aa8;--vsl-dot-glow:rgba(61,124,190,.85);',
        '--vsl-label:rgba(38,58,80,.86);--vsl-skip:rgba(42,62,84,.72);--vsl-skip-bd:rgba(90,126,168,.34);',
        '--vsl-skip-bg:rgba(255,255,255,.60);--vsl-skip-hv:#1b3a5c;--vsl-skip-hv-bd:#3d7cbe;',
        '--vsl-flash:rgba(150,200,246,.85);',
        'position:absolute;inset:0;z-index:900;overflow:hidden;background:var(--vsl-bg);',
        'display:flex;align-items:center;justify-content:center;}',
        '#vn-start-loader.vsl-dark{--vsl-bg:#08122a;',
        '--vsl-wash:radial-gradient(70% 62% at 50% 40%,rgba(38,66,126,.55),transparent 72%),',
        'radial-gradient(120% 50% at 50% 112%,rgba(40,64,112,.55),transparent 70%),',
        'linear-gradient(180deg,#0b1834,#0a1630 55%,#0d1b38);',
        '--vsl-title:#eef3fb;--vsl-sub:rgba(168,196,232,.55);--vsl-val:#f4d79c;--vsl-foot:rgba(168,196,232,.36);',
        '--vsl-track:rgba(168,196,232,.16);--vsl-bar:linear-gradient(90deg,rgba(244,192,106,.25),#f4c06a);',
        '--vsl-dot:#fff4dc;--vsl-dot-glow:#f4c06a;',
        '--vsl-label:rgba(238,228,204,.88);--vsl-skip:rgba(238,228,204,.7);--vsl-skip-bd:rgba(244,192,106,.42);',
        '--vsl-skip-bg:rgba(8,18,42,.55);--vsl-skip-hv:#fff;--vsl-skip-hv-bd:#f4c06a;',
        '--vsl-flash:rgba(255,236,196,.85);}',
        '#vn-start-loader .vsl-glow{position:absolute;inset:0;pointer-events:none;background:var(--vsl-wash);}',
        '#vn-start-loader .vsl-cv{position:absolute;inset:0;width:100%;height:100%;}',
        // HUD
        '#vn-start-loader .vsl-hud{position:absolute;inset:0;pointer-events:none;}',
        '#vn-start-loader .vsl-tl{position:absolute;top:6.4%;left:5%;display:flex;align-items:baseline;gap:.9em;flex-wrap:wrap;}',
        '#vn-start-loader .vsl-tl b{font-family:"Cormorant Garamond","Noto Serif TC",serif;font-size:clamp(14px,1.9vw,28px);letter-spacing:.12em;color:var(--vsl-title);font-weight:500;}',
        '#vn-start-loader .vsl-tl small{font-size:clamp(8px,.85vw,12px);letter-spacing:.2em;color:var(--vsl-sub);}',
        '#vn-start-loader .vsl-tr{position:absolute;top:7.2%;right:5%;font-size:clamp(6px,.7vw,10px);letter-spacing:.16em;color:var(--vsl-sub);}',
        '#vn-start-loader .vsl-tr i{font-style:normal;color:var(--vsl-val);}',
        '@media (max-width:600px){#vn-start-loader .vsl-tr{display:none;}}',
        '#vn-start-loader .vsl-bc{position:absolute;bottom:5.6%;left:0;right:0;text-align:center;',
        'font-size:clamp(5px,.6vw,9px);letter-spacing:.34em;color:var(--vsl-foot);}',
        // 進度／狀態／跳過：沿用 vn_core 的三個原件，只換皮
        '#vn-start-loader .vsl-ui{position:absolute;left:0;right:0;bottom:13.5%;display:flex;flex-direction:column;',
        'align-items:center;gap:13px;z-index:2;}',
        '#vn-start-loader-track{position:relative;width:56%;height:2px;background:var(--vsl-track);border-radius:0;overflow:visible;}',
        '#vn-start-loader-bar{position:absolute;inset:0;width:0%;height:100%;border-radius:0;background:var(--vsl-bar);}',
        '#vn-start-loader-bar::after{content:"";position:absolute;right:-3px;top:-2px;width:6px;height:6px;border-radius:50%;',
        'background:var(--vsl-dot);box-shadow:0 0 9px var(--vsl-dot-glow);}',
        '#vn-start-loader-label{font-size:clamp(9px,1vw,13px);letter-spacing:.22em;color:var(--vsl-label);text-transform:none;}',
        '#vn-start-loader-skip{display:none;margin-top:0;font-size:clamp(9px,.86vw,12px);letter-spacing:.16em;',
        'color:var(--vsl-skip);border:1px solid var(--vsl-skip-bd);background:var(--vsl-skip-bg);',
        'border-radius:999px;padding:7px 24px;cursor:pointer;}',
        '#vn-start-loader-skip:hover{color:var(--vsl-skip-hv);border-color:var(--vsl-skip-hv-bd);}',
        // 世界觀提示：擺在進度條上方那塊空檔
        '#vn-start-loader .vsl-tip{position:absolute;left:0;right:0;bottom:24%;padding:0 12%;text-align:center;',
        'pointer-events:none;opacity:0;transition:opacity .8s ease;z-index:2;}',
        '#vn-start-loader .vsl-tip.on{opacity:1;}',
        '#vn-start-loader .vsl-tip-k{font-size:clamp(6px,.66vw,9px);letter-spacing:.3em;color:var(--vsl-foot);margin-bottom:8px;}',
        '#vn-start-loader .vsl-tip-t{font-size:clamp(11px,1.05vw,14px);line-height:1.8;color:var(--vsl-label);letter-spacing:.03em;text-shadow:0 0 12px var(--vsl-bg),0 0 4px var(--vsl-bg);}',
        // 完成閃光
        '#vn-start-loader .vsl-flash{position:absolute;inset:0;pointer-events:none;opacity:0;',
        'background:radial-gradient(40% 50% at 50% 40%,var(--vsl-flash),transparent 70%);}',
        '#vn-start-loader.vsl-flashing .vsl-flash{animation:vslFl .5s ease-out;}',
        '@keyframes vslFl{0%{opacity:0;}18%{opacity:1;}100%{opacity:0;}}',
    ].join('');

    // canvas 吃不到 CSS 變數 → 兩套底色各配一組
    const PAL = {
        dark:  { line: '150,188,240', dot: '214,232,255', glow: '120,170,240', gold: '244,192,106', hot: '255,240,210', face: '210,222,245' },
        light: { line: '86,124,166',  dot: '60,110,170',  glow: '90,140,200',  gold: '196,140,52',  hot: '150,100,30',  face: '120,150,190' },
    };

    const S = {
        el: null, cv: null, ctx: null,
        raf: 0, strs: [], W: 0, H: 0, last: 0, t: 0, boost: 0, lit: 0,
        sync: 42.8, syncTarget: 44, syncTimer: 0,
        theme: 'dark', forced: '',
        tips: [], tipI: 0, tipTimer: 0, tipFade: 0, tipBusy: false,
    };

    const TIP_MS = 7000;    // 一條停留多久；比對話還快就變成閃字，比這慢又讀不到第二條
    const TIP_FADE = 800;   // 要等淡出走完才換字，不然會被看見字在原地跳掉

    function _resolveTheme() { return S.forced || 'dark'; }
    function _applyTheme() {
        S.theme = _resolveTheme();
        if (S.el) S.el.classList.toggle('vsl-dark', S.theme === 'dark');
    }

    // 一串＝世界座標 X（左右，離中央至少一段，中間留給金軸）、Z（遠近）、點的間距和起點
    function _spawn(far) {
        const side = Math.random() < 0.5 ? -1 : 1;
        return {
            x: side * (0.3 + Math.random() * 4.4),
            z: far ? Z_FAR * (0.86 + Math.random() * 0.14) : Z_NEAR + Math.random() * (Z_FAR - Z_NEAR),
            gap: 0.34 + Math.random() * 0.3,
            off: Math.random(),
            big: Math.random() < 0.3,            // 三成是亮的大串，其餘細淡
            tw: Math.random() * 6.28,
        };
    }

    function _resize() {
        if (!S.el || !S.cv) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        S.W = S.el.clientWidth; S.H = S.el.clientHeight;
        if (!S.W || !S.H) return;
        S.cv.width = Math.round(S.W * dpr); S.cv.height = Math.round(S.H * dpr);
        S._dpr = dpr;
    }

    // 柔光點：每種顏色先畫一張小貼圖（實心芯＋往外淡掉的光暈），之後每顆點只是縮放貼上去
    //   （每幀幾百顆點，各自開漸層太貴；實心圓疊一圈半透明圓又會看到一圈硬邊）
    const _sprites = {};
    function _sprite(rgb) {
        if (_sprites[rgb]) return _sprites[rgb];
        const c = document.createElement('canvas'); c.width = c.height = 64;
        const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(' + rgb + ',1)');
        gr.addColorStop(0.16, 'rgba(' + rgb + ',1)');
        gr.addColorStop(0.24, 'rgba(' + rgb + ',.42)');
        gr.addColorStop(0.5, 'rgba(' + rgb + ',.12)');
        gr.addColorStop(1, 'rgba(' + rgb + ',0)');
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
        return (_sprites[rgb] = c);
    }
    // r＝實心芯的半徑（芯佔貼圖半徑的 16%，所以整張是芯的 12.5 倍寬）
    function _glowDot(cx, x, y, r, rgb, a) {
        const d = r * 12.5;
        cx.globalAlpha = Math.max(0, Math.min(1, a));
        cx.drawImage(_sprite(rgb), x - d / 2, y - d / 2, d, d);
        cx.globalAlpha = 1;
    }

    // 兩旁的點線串：透視投影，整片往鏡頭走
    function _drawStrings(cx, dt, col) {
        const W = S.W, H = S.H, mx = W / 2, my = H * 0.42;
        const f = Math.max(W, H) * 0.42;
        const speed = 0.42 * (1 + S.boost * 2.2);
        S.strs.sort((a, b) => b.z - a.z);   // 遠的先畫，近的蓋上去
        for (const s of S.strs) {
            s.z -= speed * dt;
            s.tw += dt * 1.6;
            const sx = mx + s.x * f / s.z;
            if (s.z < Z_NEAR || sx < -40 || sx > W + 40) { Object.assign(s, _spawn(true)); continue; }
            const near = 1 - (s.z - Z_NEAR) / (Z_FAR - Z_NEAR);           // 0 遠 → 1 近
            let a = Math.min(1, (Z_FAR - s.z) / 1.2) * Math.min(1, (s.z - Z_NEAR) / 0.5);   // 遠處淡入、眼前淡出
            const cxd = Math.abs(sx - mx);
            a *= Math.min(1, Math.max(0, (cxd - W * 0.07) / (W * 0.08)));   // 中央那塊留給金軸
            if (a <= 0.01) continue;
            const k = s.big ? 1 : 0.55;
            // 線
            cx.strokeStyle = 'rgba(' + col.line + ',' + (a * (0.16 + near * 0.4) * k).toFixed(3) + ')';
            cx.lineWidth = 0.6 + near * 1.1 * k;
            cx.beginPath(); cx.moveTo(sx, 0); cx.lineTo(sx, H); cx.stroke();
            // 點：世界座標每 gap 一顆，跟著投影一起往上下散開
            const step = s.gap * f / s.z;
            if (step < 9) continue;
            const r = (0.8 + near * 2.2) * (s.big ? 1 : 0.6);
            const base = my + ((s.off * step) % step);
            const n0 = Math.ceil(-base / step), n1 = Math.floor((H - base) / step);
            for (let i = n0; i <= n1; i++) {
                const y = base + i * step;
                const tw = 0.7 + Math.sin(s.tw + i * 1.7) * 0.3;
                _glowDot(cx, sx, y, r, s.big ? col.dot : col.glow, a * tw * (0.35 + near * 0.65));
            }
        }
    }

    // 中央：金軸＋節點＋一條繞軸慢慢轉的緞帶
    function _drawHelix(cx, col) {
        const W = S.W, H = S.H, mx = W / 2;
        const y0 = H * 0.11, y1 = H * 0.64, L = y1 - y0;
        const amp = Math.min(W * 0.1, L * 0.27);
        const band = Math.max(14, L * 0.085);
        const turns = 1.25, ph = S.t * 0.55;
        const N = 120;
        const P = [];
        for (let i = 0; i <= N; i++) {
            const t = i / N;
            const th = t * turns * 6.2832 + ph;
            const A = amp * Math.sin(Math.PI * t);             // 兩頭收在節點上
            P.push({ x: mx + A * Math.sin(th), y: y0 + t * L, front: Math.cos(th), t });
        }
        const seg = (front) => {
            for (let i = 0; i < N; i++) {
                const p = P[i], q = P[i + 1];
                if ((p.front >= 0) !== front) continue;
                const d = Math.abs(p.front);
                const bw = band * Math.sin(Math.PI * p.t);
                // 緞帶面：往上平移 bw 的兩條邊之間；側面（直著走）自然變細、正面（橫過去）最寬
                cx.fillStyle = 'rgba(' + col.face + ',' + ((front ? 0.16 : 0.07) + d * (front ? 0.14 : 0.04)).toFixed(3) + ')';
                cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(q.x, q.y); cx.lineTo(q.x, q.y - bw); cx.lineTo(p.x, p.y - bw); cx.closePath(); cx.fill();
                const ga = front ? 0.55 + d * 0.4 : 0.16 + d * 0.1;
                cx.strokeStyle = 'rgba(' + col.gold + ',' + (ga * 0.25).toFixed(3) + ')';
                cx.lineWidth = 5;
                cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(q.x, q.y); cx.stroke();
                cx.strokeStyle = 'rgba(' + col.gold + ',' + ga.toFixed(3) + ')';
                cx.lineWidth = 1.3;
                cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(q.x, q.y); cx.stroke();
                cx.strokeStyle = 'rgba(' + col.face + ',' + (ga * 0.55).toFixed(3) + ')';
                cx.lineWidth = 1;
                cx.beginPath(); cx.moveTo(p.x, p.y - bw); cx.lineTo(q.x, q.y - bw); cx.stroke();
            }
        };
        seg(false);   // 後半圈先畫，軸從中間穿過
        // 金軸：頂到上緣，往下拉到進度條上面淡掉
        const g = cx.createLinearGradient(0, 0, 0, H * 0.82);
        g.addColorStop(0, 'rgba(' + col.gold + ',.55)');
        g.addColorStop(0.75, 'rgba(' + col.gold + ',.75)');
        g.addColorStop(1, 'rgba(' + col.gold + ',0)');
        cx.strokeStyle = g; cx.lineWidth = 1.4;
        cx.beginPath(); cx.moveTo(mx, 0); cx.lineTo(mx, H * 0.82); cx.stroke();
        cx.strokeStyle = 'rgba(' + col.gold + ',.12)'; cx.lineWidth = 7;
        cx.beginPath(); cx.moveTo(mx, H * 0.04); cx.lineTo(mx, H * 0.78); cx.stroke();
        seg(true);
        // 節點：由上往下輪流亮一下（done 時全亮）
        const cyc = (S.t * 0.9) % (NODES + 2);
        const r = Math.max(4, Math.min(8, H * 0.0085));
        for (let i = 0; i < NODES; i++) {
            const y = y0 + (L * i) / (NODES - 1);
            const hit = S.lit ? 1 : Math.max(0, 1 - Math.abs(cyc - i) / 1.2);
            if (hit > 0.05) _glowDot(cx, mx, y, r * 1.8, col.gold, hit * 0.4);   // 輪到它時外面多一層大光暈
            _glowDot(cx, mx, y, r * 0.8, col.gold, 0.95);
            _glowDot(cx, mx, y, r * 0.5, col.hot, 0.8 + hit * 0.2);
        }
    }

    function _draw(now) {
        if (!S.el || !S.el.isConnected) { stop(); return; }
        if (document.hidden) { S.last = 0; S.raf = requestAnimationFrame(_draw); return; }
        const w = S.el.clientWidth, h = S.el.clientHeight;
        if (!w || !h) { S.raf = requestAnimationFrame(_draw); return; }
        if (w !== S.W || h !== S.H) _resize();
        const dt = S.last ? Math.min(0.05, (now - S.last) / 1000) : 0.016;
        S.last = now; S.t += dt;
        if (S.boost > 0) S.boost = Math.max(0, S.boost - dt * 0.35);
        const cx = S.ctx, col = PAL[S.theme] || PAL.dark;
        cx.setTransform(S._dpr, 0, 0, S._dpr, 0, 0);
        cx.clearRect(0, 0, S.W, S.H);
        _drawStrings(cx, dt, col);
        _drawHelix(cx, col);
        S.raf = requestAnimationFrame(_draw);
    }

    // 把校準艙的層鋪進既有 loader 殼；原本的 track/label/skip 三個原件搬進 .vsl-ui 裡，不換 id
    function mount(el) {
        if (!el) return;
        let st = document.getElementById('vn-sl-chamber-style');
        if (!st) { st = document.createElement('style'); st.id = 'vn-sl-chamber-style'; document.head.appendChild(st); }
        st.textContent = CSS;
        S.el = el;
        _applyTheme();
        if (el.querySelector('.vsl-glow')) { S.cv = el.querySelector('.vsl-cv'); S.ctx = S.cv.getContext('2d'); return; }

        const track = el.querySelector('#vn-start-loader-track');
        const label = el.querySelector('#vn-start-loader-label');
        const skip = el.querySelector('#vn-start-loader-skip');

        const glow = document.createElement('div'); glow.className = 'vsl-glow';
        const cv = document.createElement('canvas'); cv.className = 'vsl-cv';
        const hud = document.createElement('div');
        hud.className = 'vsl-hud';
        hud.innerHTML = '<div class="vsl-tl"><b>NEXUS PARALLAX</b><small>//&nbsp;&nbsp;LUNA-VII</small></div>'
            + '<div class="vsl-tr">REALITY LAYERS <i class="vsl-ly">04</i> &nbsp;//&nbsp; SYNC <i class="vsl-sy">42.8%</i></div>'
            + '<div class="vsl-bc">PARALLAX FIELD STABLE</div>';
        const ui = document.createElement('div'); ui.className = 'vsl-ui';
        const tip = document.createElement('div');
        tip.className = 'vsl-tip';
        tip.innerHTML = '<div class="vsl-tip-k">DATA FRAGMENT</div><div class="vsl-tip-t"></div>';
        const flash = document.createElement('div'); flash.className = 'vsl-flash';

        el.appendChild(glow); el.appendChild(cv); el.appendChild(hud);
        el.appendChild(tip); el.appendChild(ui); el.appendChild(flash);
        if (track) ui.appendChild(track);
        if (label) ui.appendChild(label);
        if (skip) ui.appendChild(skip);

        S.cv = cv; S.ctx = cv.getContext('2d');
        if (!S.strs.length) for (let i = 0; i < STRINGS; i++) S.strs.push(_spawn(false));
        window.addEventListener('resize', _resize);
    }

    // 世界觀提示輪播。切句在 VN_LoaderTips，這裡只管換字。
    // 沒進視差／切不出東西／沒有酒館助手（PWA）都會拿到空陣列 → 整條不顯示，不留一個空殼在那裡。
    function _tipShow() {
        if (!S.el || !S.tips.length) return;
        const box = S.el.querySelector('.vsl-tip');
        const txt = box && box.querySelector('.vsl-tip-t');
        if (!txt) return;
        box.classList.remove('on');
        clearTimeout(S.tipFade);
        S.tipFade = setTimeout(() => {
            if (!S.el || !S.tips.length) return;
            const tip = S.tips[S.tipI % S.tips.length];
            txt.textContent = tip;
            S.tipI++;
            box.classList.add('on');
            // 回報看過：下一局才知道要把這條排到後面（一局只播得完四五條，不回報就會一直重播同幾句）
            try { window.VN_LoaderTips && window.VN_LoaderTips.seen(tip); } catch (e) {}
        }, TIP_FADE);
    }

    function _tipStart() {
        const box = S.el && S.el.querySelector('.vsl-tip');
        if (!box) return;
        box.classList.remove('on');
        S.tips = []; S.tipI = 0;
        const run = (list) => {
            // 讀世界書是非同步的，回來時 loading 可能已經收掉了 → 用 rAF 還在不在當作「艙還開著」
            if (!S.el || !S.raf) return;
            S.tips = Array.isArray(list) ? list : [];
            if (!S.tips.length) return;
            _tipShow();
            S.tipTimer = setInterval(_tipShow, TIP_MS);
        };
        try {
            const p = window.VN_LoaderTips && window.VN_LoaderTips.load();
            if (p && p.then) p.then(run).catch(() => {});
        } catch (e) {}
    }

    function _tipStop() {
        if (S.tipTimer) { clearInterval(S.tipTimer); S.tipTimer = 0; }
        if (S.tipFade) { clearTimeout(S.tipFade); S.tipFade = 0; }
        S.tips = []; S.tipI = 0;
        const box = S.el && S.el.querySelector('.vsl-tip');
        if (box) {
            box.classList.remove('on');
            const txt = box.querySelector('.vsl-tip-t');
            if (txt) txt.textContent = '';
        }
    }

    function start() {
        if (!S.el) return;
        // 世界門 DIVE 的穿梭畫面蓋在上面等這一輪（os_worldgate.js 的 _diveFx）：看不到就別跑 rAF、提示。
        //   穿梭中途收掉而 loading 還開著時，_diveFx 會再叫一次 start()。
        if (window.__AURELIA_DIVE_COVER) return;
        _applyTheme();   // 每次開 loading 重判一次：同一個殼會被不同的局重用
        _resize();
        if (!S.raf) { S.last = 0; S.raf = requestAnimationFrame(_draw); }
        // 🚨 一輪 loading 會 start() 兩次（撰寫幕布→正式 loading）。沒有這個閂的話提示會在中途
        //    整個重來，玩家讀到一半的那條就沒了，還會多讀一次世界書。
        if (!S.tipBusy) { S.tipBusy = true; _tipStart(); }
        if (!S.syncTimer) {
            S.syncTimer = setInterval(() => {
                S.sync += (S.syncTarget - S.sync) * 0.08;
                const e = S.el && S.el.querySelector('.vsl-sy');
                if (e) e.textContent = S.sync.toFixed(1) + '%';
            }, 90);
        }
    }

    function stop() {
        if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
        if (S.syncTimer) { clearInterval(S.syncTimer); S.syncTimer = 0; }
        _tipStop();
        S.tipBusy = false;
        S.boost = 0; S.lit = 0;
        S.sync = 42.8; S.syncTarget = 44;
        if (S.el) S.el.classList.remove('vsl-flashing');
    }

    // 階段：wait 等待開始／text 文字生成／img 圖片生成／done 完成
    function phase(name) {
        if (!S.el) return;
        const ly = S.el.querySelector('.vsl-ly'), bc = S.el.querySelector('.vsl-bc');
        const set = (l, b) => { if (ly) ly.textContent = l; if (bc) bc.textContent = b; };
        S.lit = 0;
        if (name === 'text') { S.syncTarget = 71; set('05', 'REALITY LAYERS CONVERGING'); }
        else if (name === 'img') { S.syncTarget = 88; S.boost = 1; set('06', 'RENDERING VISUAL LAYER'); }
        else if (name === 'done') {
            S.syncTarget = 100; S.sync = 100; S.lit = 1;
            S.el.classList.add('vsl-flashing');
            set('07', 'ALL LAYERS ALIGNED');
            setTimeout(() => { if (S.el) S.el.classList.remove('vsl-flashing'); }, 600);
        } else { S.syncTarget = 44; set('04', 'PARALLAX FIELD STABLE'); }
    }

    // setTheme('dark'|'light') 釘住配色，setTheme('') 交還自動判定
    function setTheme(t) {
        S.forced = (t === 'dark' || t === 'light') ? t : '';
        _applyTheme();
    }

    window.VN_LoaderChamber = { mount, start, stop, phase, setTheme, get theme() { return S.theme; } };
    console.log('🛰 [VN LoaderChamber] 視差校準艙就緒');
})();
