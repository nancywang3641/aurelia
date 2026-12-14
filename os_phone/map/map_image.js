// ----------------------------------------------------------------
// [檔案] map_image.js (V1.0 - 2026-09-09)
// 職責：奧瑞亞預設世界的「斜俯視圖片地圖」。只剩全城一張（五個時段）；七區進去改由 zone_painter.js 現畫，舊的七區圖拿掉了；
//       圖是預先生成的 WebP（素材倉 aurelia-ui-assets/aseets/map3d，鎖 commit 走 jsdelivr），
//       這裡只做：挑時段、載圖、拖曳、雙指與滾輪縮放、把直立的圖釘貼在座標上。
//       沒有 WebGL、沒有常駐動畫：只有互動那一刻排一次 requestAnimationFrame。
//       圖釘座標是圖寬高的比例（0～1，左上為原點），用 sceneId 對回 map_data，不用中文名。
//       只給奧瑞亞預設世界用；動態世界沒有圖，map_core 照走原本的字母格與設施格。
// ----------------------------------------------------------------
(function () {
    const win = window.parent || window;

    const BASE = 'https://cdn.jsdelivr.net/gh/nancywang3641/aurelia-ui-assets@dee0b2a/aseets/map3d/';
    // 換過圖的那幾張各自鎖新的 commit（其餘照舊，不用整批換網址、整批預熱）。
    //   CITY：10-14 換成 v2 五時段（海面沒有網格、虛線投影），原檔在 參考資料/aurelia_city_map_v2_20260909；七區入口座標照舊，畫上去核對過。
    const BASE_OF = { CITY: 'https://cdn.jsdelivr.net/gh/nancywang3641/aurelia-ui-assets@96b591f/aseets/map3d/' };
    const TIME_LABELS = { morning: '早晨', day: '白天', dusk: '黃昏', night: '夜晚', predawn: '凌晨' };

    // 座標來源：tmp/aurelia_site/img/map3d_coords.json（阿洛 2026-09-09 交付）烤進來的快照。
    // CITY 的 pins 是七區入口；w/h 是原圖尺寸，def 是沒有故事時鐘時的預設時段。
    const MAPS = {
        CITY: { w: 1774, h: 887, def: 'day', pins: [
            { id: 'A', x: 0.448, y: 0.351 },
            { id: 'B', x: 0.206, y: 0.477 },
            { id: 'C', x: 0.188, y: 0.284 },
            { id: 'D', x: 0.827, y: 0.205 },
            { id: 'E', x: 0.287, y: 0.723 },
            { id: 'F', x: 0.577, y: 0.759 },
            { id: 'G', x: 0.847, y: 0.465 },
        ] },
    };

    // === 時段 ===
    // 故事時鐘有時間就照它，沒有就照真實時間（跟首頁底圖 getHomeBackground、排程同一個「現在」：OS_MC_STATUS.nowDate）。
    function slotFromHour(h) {
        if (h >= 2 && h <= 4) return 'predawn';
        if (h >= 5 && h <= 9) return 'morning';
        if (h >= 10 && h <= 16) return 'day';
        if (h >= 17 && h <= 18) return 'dusk';
        return 'night';
    }
    async function pickTime() {
        try {
            const api = win.OS_MC_STATUS;
            if (api && typeof api.load === 'function') {
                await api.load();
                const d = typeof api.nowDate === 'function' ? api.nowDate() : null;   // 只寫「晚上」這種時段也認
                if (d) return slotFromHour(d.getHours());
            }
        } catch (e) { /* 沒有狀態模組就退回真實時間 */ }
        return slotFromHour(new Date().getHours());
    }
    function imageUrl(mapId, time) { return (BASE_OF[mapId] || BASE) + 'MAP3D-' + mapId + '-' + time + '.webp'; }

    // === 全城圖的活動層（只給 CITY）===
    //   底圖是 AI 畫的，小房子放大就糊成一團：所以全城圖最多只准放到 MAX_PX（一個原圖點最多佔幾個螢幕點），
    //   要看近的就飛進那一區（zone_painter 現畫的街區，放多大都利）。
    //   活的東西都畫在一張跟舞台一樣大的 canvas 上（不跟著圖縮放，點點放大也不糊）：橋上車流、海上的船、塔頂警示燈、海面反光、
    //   C 區噴泉、雲影。座標是圖寬高的比例，對過 v2 五時段那張（五張同構圖）。
    //   效能：一個舞台一張 canvas、一條 rAF；畫面沒變就 24 格／秒，拖曳縮放那幾格照跟；雲影是 CSS 動畫（合成器跑）；
    //   舞台不在畫面上（地圖收起來、切到別頁）改成半秒看一次，不畫；演出動畫關掉或系統要求減少動態＝整層不開。
    const MAX_PX = 1.6;
    const CAR_COLORS = ['#e2504a', '#f6c445', '#f8fafc', '#2f5d9b', '#3a3f4a', '#f8fafc'];
    // 雲：一張去背的雲（560×315 WebP；v2 四邊四角羽化到全透明，原圖左右是直接裁掉的、看得出貼圖直邊），四角常駐飄的、入場撥開的都用它，不同位置靠鏡射和大小
    const CLOUD = 'https://cdn.jsdelivr.net/gh/nancywang3641/aurelia-ui-assets@5c20580/aseets/map3d/map_cloud_v2.webp';
    const CORNERS = ['tl', 'tr', 'bl', 'br'];
    const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const dropImg = (el) => { if (el.tagName === 'IMG') el.src = BLANK; el.remove(); };   // 拆下的 <img> 換空白圖，別拿掉 src（見 mount 的 destroy）
    function cloudImgs(stage, cls, before, list) {
        return (list || CORNERS).map(c => {
            const el = document.createElement('img');
            el.className = cls + ' ' + cls + '-' + c;
            el.alt = ''; el.draggable = false; el.decoding = 'async';
            el.src = CLOUD;
            stage.insertBefore(el, before || null);
            return el;
        });
    }
    const LIVE = {
        cars: [   // 路：點列（比例）、幾台、一秒走全長的幾分之一
            { pts: [[0.555, 0.256], [0.625, 0.236], [0.700, 0.198]], n: 4, v: 0.045 },
            { pts: [[0.520, 0.398], [0.580, 0.424], [0.642, 0.418], [0.705, 0.376], [0.745, 0.342]], n: 6, v: 0.036 },
            { pts: [[0.720, 0.275], [0.738, 0.330], [0.778, 0.376], [0.808, 0.410]], n: 3, v: 0.05 },
            { pts: [[0.098, 0.485], [0.092, 0.605], [0.116, 0.735], [0.178, 0.818]], n: 4, v: 0.03 },
        ],
        boats: [   // 起點、終點、一秒走幾分之一、起始位置
            { a: [0.88, 0.72], b: [0.755, 0.685], v: 0.011, p: 0.1 },
            { a: [0.64, 0.945], b: [0.89, 0.84], v: 0.009, p: 0.55 },
            { a: [0.54, 0.095], b: [0.68, 0.135], v: 0.008, p: 0.82 },
        ],
        beacons: [   // 中央金頂塔尖＋港區五座通訊塔
            { x: 0.4255, y: 0.042, c: '251,191,36', r: 1.25, sp: 2.1, ph: 0 },
            { x: 0.5305, y: 0.513, c: '239,68,68', r: 1, sp: 2.6, ph: 0.4 },
            { x: 0.5600, y: 0.523, c: '239,68,68', r: 1, sp: 2.6, ph: 1.1 },
            { x: 0.5925, y: 0.536, c: '239,68,68', r: 1, sp: 2.6, ph: 1.8 },
            { x: 0.6225, y: 0.549, c: '239,68,68', r: 1, sp: 2.6, ph: 2.5 },
            { x: 0.6515, y: 0.564, c: '239,68,68', r: 1, sp: 2.6, ph: 3.2 },
        ],
        water: [[0.02, 0.11, 0.05, 0.30], [0.49, 0.74, 0.45, 0.53], [0.74, 0.96, 0.62, 0.92], [0.53, 0.66, 0.04, 0.16]],   // x0 x1 y0 y1
        fountain: { x: 0.197, y: 0.263 },
    };
    function fxOff() {
        try { if (localStorage.getItem('aurelia_reveal_fx') === '0') return true; } catch (e) {}
        try { return !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
    }
    function polyAt(pts) {
        const segs = []; let len = 0;
        for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push([pts[i - 1], pts[i], l, len]); len += l; }
        return (t) => {
            const d = t * len;
            // 第三個數（有的話）＝那一點的前後深度（程式畫的圖給高架、橋上的車用）
            for (const [a, b, l, s0] of segs) if (d <= s0 + l) { const k = l ? (d - s0) / l : 0; return a.length > 2 ? [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k] : [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
            const e = segs[segs.length - 1]; return e[1];
        };
    }
    // live(stage, st, W, H, getTime, table) → { destroy }；table＝座標表（程式畫的圖自己帶一份，沒帶就用上面那份舊圖的）
    function live(stage, st, W, H, getTime, table) {
        const LV = table || LIVE;
        const cv = document.createElement('canvas');
        cv.className = 'am-imap-fx';
        stage.insertBefore(cv, stage.querySelector('.am-imap-pins'));
        const plane = stage.querySelector('.am-imap-plane');
        const clouds = [];
        const noCloud = LV.clouds === false;   // 進到一區的街區：不飄雲（雲影會把整區蓋成一層白霧）
        for (let i = 0; i < (noCloud ? 0 : 2); i++) { const c = document.createElement('div'); c.className = 'am-imap-cloud am-imap-cloud-' + (i + 1); plane.appendChild(c); clouds.push(c); }
        // 四角高空雲：貼在舞台（不跟著地圖縮放），CSS 動畫慢慢飄，壓在圖釘底下不擋點
        //   外面包一層 sky：雲自己的飄動是 CSS 動畫（transform），鏡頭視差寫在 sky 上，兩個 transform 不打架
        const sky = document.createElement('div');
        sky.className = 'am-imap-sky';
        stage.insertBefore(sky, stage.querySelector('.am-imap-pins'));
        clouds.push(sky);
        if (!noCloud) {
            clouds.push(...cloudImgs(sky, 'am-imap-pcloud'));
            // 一團橫越全城的高空雲：很慢、半透明，CSS 動畫從左飄到右（夜裡藏）
            clouds.push(...cloudImgs(sky, 'am-imap-xcloud', null, ['a']));
        }
        // 視差：雲比地面高，拖、捏地圖時雲多動三成五（離鏡頭近的動得多）；只在鏡頭動的那幾格寫，閒著不寫
        function parallax() {
            const k = st.scale, fit = Math.max(cw / W, ch / H) || k;
            const dx = (st.px - (cw - W * k) / 2) * 0.35, dy = (st.py - (ch - H * k) / 2) * 0.35;
            const z = 1 + (k / fit - 1) * 0.35;
            sky.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0) scale(' + z.toFixed(3) + ')';
        }
        const ctx = cv.getContext('2d');
        const roads = (LV.cars || []).map(r => ({ at: polyAt(r.pts), n: r.n, v: r.v, elev: !!r.elev }));
        // 擋車的樓外框（程式畫的圖才有）：地面的車開到樓後面，畫完照外框擦掉；橋上、高架的車不擦
        const occ = (LV.occ || []).map(o => { const h = o.h || o, xs = h.map(p => p[0]), ys = h.map(p => p[1]); return { h, d: o.d, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; });
        const inHull = (h, x, y) => { let c = false; for (let i = 0, j = h.length - 1; i < h.length; j = i++) if ((h[i][1] > y) !== (h[j][1] > y) && x < (h[j][0] - h[i][0]) * (y - h[i][1]) / (h[j][1] - h[i][1]) + h[i][0]) c = !c; return c; };
        // 高架、橋上的車：比它近的樓蓋住它就不畫（它也可能在樓前面，所以不能整片擦）
        // 外框照位置分進一張 48×48 的格子：每格車只跟附近那幾個比（全城幾千個外框 × 幾百台車，一格一格全比會吃掉開圖那幾秒）
        const OG = 48, OPAD = 0.008, ogrid = Array.from({ length: OG * OG }, () => []);
        const ogc = v => Math.max(0, Math.min(OG - 1, Math.floor(v * OG)));
        occ.forEach((o, i) => { for (let gy = ogc(o.y0 - OPAD); gy <= ogc(o.y1 + OPAD); gy++) for (let gx = ogc(o.x0 - OPAD); gx <= ogc(o.x1 + OPAD); gx++) ogrid[gy * OG + gx].push(i); });
        const near = (x, y) => ogrid[ogc(y) * OG + ogc(x)];
        const hidden = (p, dy) => p.length > 2 && near(p[0], p[1] + dy).some(i => { const o = occ[i]; return o.d != null && o.d > p[2] + 0.5 && p[0] > o.x0 && p[0] < o.x1 && p[1] + dy > o.y0 && p[1] + dy < o.y1 && inHull(o.h, p[0], p[1] + dy); });
        const usedMark = new Uint8Array(occ.length);
        const glints = [];
        let raf = 0, idle = 0, last = 0, sig = '', dpr = 1, cw = 0, ch = 0, alive = true, visT = -1e9, visOk = true;
        const t0 = performance.now();

        // 舞台大小交給 ResizeObserver 記著（每格讀 clientWidth 一樣會逼瀏覽器重排版面）；沒有 ResizeObserver 才每格量
        let roW = -1, roH = -1, ro = null;
        try { ro = new ResizeObserver(() => { roW = stage.clientWidth; roH = stage.clientHeight; }); ro.observe(stage); } catch (e) { ro = null; }
        function size() {
            const w = roW >= 0 ? roW : stage.clientWidth, h = roH >= 0 ? roH : stage.clientHeight;
            dpr = Math.min(1.5, win.devicePixelRatio || 1);
            if (w === cw && h === ch && cv.width) return;
            cw = w; ch = h;
            cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
            cv.style.width = w + 'px'; cv.style.height = h + 'px';
        }
        function draw(now) {
            const t = Math.max(0, (now - t0) / 1000), time = getTime() || 'day';   // rAF 給的時間可能比建立時的 performance.now() 早一點，負的會讓噴泉半徑變負數
            const night = time === 'night' || time === 'predawn', dusk = time === 'dusk';
            const k = st.scale;   // 一個原圖點＝幾個螢幕點
            const X = (x) => st.px + x * W * k, Y = (y) => st.py + y * H * k;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, cw, ch);
            if (!(k > 0) || !isFinite(st.px) || !isFinite(st.py) || !cw) return;   // 舞台還沒量到大小（剛掛上、正在收起來）

            // （雲影不在這裡畫：是 plane 裡兩個 CSS 動畫的 .am-imap-cloud，交給合成器跑，主執行緒不用每格重畫大片漸層）

            // 海面反光：白天、黃昏（金色）；夜裡不閃
            if (!night) {
                if (glints.length < 12 && LV.water && LV.water.length && Math.random() < 0.25) {
                    const z = LV.water[(Math.random() * LV.water.length) | 0];
                    glints.push({ x: z[0] + Math.random() * (z[1] - z[0]), y: z[2] + Math.random() * (z[3] - z[2]), b: t, life: 0.9 + Math.random() * 0.8 });
                }
                ctx.strokeStyle = dusk ? 'rgba(255,214,150,0.9)' : 'rgba(255,255,255,0.9)';
                ctx.lineWidth = 1;
                for (let i = glints.length - 1; i >= 0; i--) {
                    const g = glints[i], q = (t - g.b) / g.life;
                    if (q >= 1) { glints.splice(i, 1); continue; }
                    const s = Math.sin(q * Math.PI), r = (1.2 + 2.2 * s) * Math.max(0.7, k);
                    ctx.globalAlpha = s * 0.85;
                    const x = X(g.x), y = Y(g.y);
                    ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r * 0.6); ctx.lineTo(x, y + r * 0.6); ctx.stroke();
                }
                ctx.globalAlpha = 1;
            }

            // 船：直線慢慢開，頭尾淡進淡出，後面拖兩道白浪
            for (const b of (LV.boats || [])) {
                const u = (b.p + t * b.v) % 1, fade = Math.sin(u * Math.PI);
                const x = X(b.a[0] + (b.b[0] - b.a[0]) * u), y = Y(b.a[1] + (b.b[1] - b.a[1]) * u);
                const dx = (b.b[0] - b.a[0]) * W, dy = (b.b[1] - b.a[1]) * H, dl = Math.hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
                const wl = 26 * k, sp = 7 * k;
                ctx.globalAlpha = fade * (night ? 0.25 : 0.45);
                ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(0.8, 0.9 * k);
                ctx.beginPath();
                ctx.moveTo(x, y); ctx.lineTo(x - ux * wl - uy * sp, y - uy * wl + ux * sp);
                ctx.moveTo(x, y); ctx.lineTo(x - ux * wl + uy * sp, y - uy * wl - ux * sp);
                ctx.stroke();
                ctx.globalAlpha = fade;
                ctx.fillStyle = night ? 'rgba(255,220,150,0.95)' : '#f8fafc';
                ctx.beginPath(); ctx.ellipse(x, y, 3.2 * k, 1.5 * k, Math.atan2(uy, ux), 0, Math.PI * 2); ctx.fill();
            }
            ctx.globalAlpha = 1;

            // 車流：一條路一半往前一半往回；夜裡往前白黃頭燈、往回紅尾燈，多一圈光暈
            const hits = [];
            for (let pass = 0; pass < 2; pass++) {
            if (pass === 1 && hits.length) {
                // 車畫在樓的外框裡＝在樓後面：把那幾個外框挖掉（只挖車附近的，整張不重畫）
                const pad = OPAD, ids = [];
                for (const p of hits) for (const i of near(p[0], p[1])) { if (usedMark[i]) continue; const o = occ[i]; if (p[0] > o.x0 - pad && p[0] < o.x1 + pad && p[1] > o.y0 - pad && p[1] < o.y1 + pad) { usedMark[i] = 1; ids.push(i); } }
                ids.sort((a, b) => a - b); ids.forEach(i => { usedMark[i] = 0; });
                const use = ids.map(i => occ[i]);
                if (use.length) {
                    ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.beginPath();
                    for (const o of use) { o.h.forEach((p, j) => j ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))); ctx.closePath(); }
                    ctx.fill(); ctx.restore();
                }
            }
            for (const r of roads) {
                if ((r.elev ? 1 : 0) !== pass) continue;
                for (let i = 0; i < r.n; i++) {
                    const back = i % 2 === 1;
                    let u = (i / r.n + t * r.v * (back ? 0.85 : 1)) % 1;
                    if (back) u = 1 - u;
                    const p = r.at(u), x = X(p[0]), y = Y(p[1]) + (back ? 1 : -1) * (LV.carLen ? LV.carLen * 0.45 : 1.2) * k;
                    if (!pass && occ.length) hits.push(p);
                    if (pass && occ.length && hidden(p, (y - Y(p[1])) / (H * k))) continue;
                    if (night || dusk) {
                        const c = back ? '255,90,90' : '255,226,150';
                        // 程式畫的圖（carLen）夜裡只畫實心燈點，不加一圈淡光
                        if (!LV.carLen) { ctx.fillStyle = 'rgba(' + c + ',0.22)'; ctx.beginPath(); ctx.arc(x, y, 4 * k, 0, Math.PI * 2); ctx.fill(); }
                        ctx.fillStyle = 'rgba(' + c + ',0.95)';
                        ctx.beginPath(); ctx.arc(x, y, Math.max(1, 1.5 * k), 0, Math.PI * 2); ctx.fill();
                        continue;
                    }
                    // 程式畫的圖（座標表帶 carLen）：畫成一台順著路的小車（車身＋車頂＋深色邊），放大看才不會是一顆顆點
                    if (LV.carLen) {
                        const q = r.at(Math.min(1, u + 0.004)), q0 = r.at(Math.max(0, u - 0.004));
                        const ang = Math.atan2((q[1] - q0[1]) * H, (q[0] - q0[0]) * W), Lc = LV.carLen * k, Wc = Lc * 0.48;
                        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
                        ctx.fillStyle = CAR_COLORS[(i + r.n) % CAR_COLORS.length]; ctx.strokeStyle = 'rgba(20,28,40,0.6)'; ctx.lineWidth = Math.max(0.6, 0.12 * k);
                        ctx.beginPath(); ctx.rect(-Lc / 2, -Wc / 2, Lc, Wc); ctx.fill(); ctx.stroke();
                        ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(-Lc * 0.12, -Wc * 0.36, Lc * 0.34, Wc * 0.72);
                        ctx.restore();
                        continue;
                    }
                    // 白天：橋面是淺灰，白點看不見 → 小車上色＋一圈深色邊
                    ctx.fillStyle = CAR_COLORS[(i + r.n) % CAR_COLORS.length];
                    ctx.strokeStyle = 'rgba(20,28,40,0.55)'; ctx.lineWidth = 0.8;
                    ctx.beginPath(); ctx.arc(x, y, Math.max(1.3, 1.8 * k), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                }
            }
            }

            // 塔頂警示燈：一明一暗輪流閃，夜裡光暈大一圈
            for (const b of (LV.beacons || [])) {
                const s = Math.pow(0.5 + 0.5 * Math.sin(t * b.sp + b.ph), 3);
                const x = X(b.x), y = Y(b.y), rr = (night ? 9 : 5) * b.r * k;
                if (LV.carLen) {   // 程式畫的圖：塔頂燈只是一顆實心紅點一明一暗，不暈開
                    ctx.fillStyle = 'rgba(' + b.c + ',' + (0.35 + 0.65 * s) + ')';
                    ctx.beginPath(); ctx.arc(x, y, Math.max(1, 1.2 * b.r * k), 0, Math.PI * 2); ctx.fill();
                    continue;
                }
                const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
                g.addColorStop(0, 'rgba(' + b.c + ',' + (0.75 * s) + ')'); g.addColorStop(1, 'rgba(' + b.c + ',0)');
                ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = 'rgba(255,255,255,' + (0.3 + 0.7 * s) + ')';
                ctx.beginPath(); ctx.arc(x, y, Math.max(0.8, 1.1 * b.r * k), 0, Math.PI * 2); ctx.fill();
            }

            // C 區噴泉：每兩秒往外推一圈水紋
            if (LV.fountain) {
                const f = LV.fountain, q = (t % 2) / 2;
                ctx.strokeStyle = night ? 'rgba(125,211,252,' + (0.8 * (1 - q)) + ')' : 'rgba(255,255,255,' + (0.7 * (1 - q)) + ')';
                ctx.lineWidth = Math.max(0.8, 1 * k);
                ctx.beginPath(); ctx.ellipse(X(f.x), Y(f.y), (3 + 12 * q) * k, (1.6 + 6 * q) * k, 0, 0, Math.PI * 2); ctx.stroke();
            }
        }
        function loop(now) {
            raf = 0;
            if (!alive) return;
            if (!stage.isConnected || !st.alive) { destroy(); return; }
            // 收起來了：不畫，半秒再看一次。offsetParent 每問一次就逼瀏覽器重排一次版面（開窗動畫那幾秒每格都在動），所以半秒才問一次
            if (now - visT > 500) { visT = now; visOk = !!stage.offsetParent; }
            if (!visOk || document.hidden) {
                idle = setTimeout(() => { idle = 0; if (alive) raf = requestAnimationFrame(loop); }, 500);
                return;
            }
            const s = st.px + ',' + st.py + ',' + st.scale;
            // 入場拉遠那 2.3 秒（st.intro）：整層先藏著不畫（雲正蓋著城、車小到看不見），落地才出來
            if (st.intro) { if (cv.style.visibility !== 'hidden') cv.style.visibility = 'hidden'; raf = requestAnimationFrame(loop); return; }
            if (cv.style.visibility) cv.style.visibility = '';
            if ((s !== sig && !(st.flying && now - last < 30)) || now - last >= 41) {   // 拖曳縮放那幾格一定跟（鏡頭自己飛的時候最多 30 格一秒），其他時候 24 格（點點慢慢動，夠了）
                const moved = s !== sig;
                sig = s; last = now;
                size(); draw(now);
                if (moved) parallax();
            }
            raf = requestAnimationFrame(loop);
        }
        function destroy() {
            if (!alive) return;
            alive = false;
            if (ro) { try { ro.disconnect(); } catch (e) {} ro = null; }
            if (raf) cancelAnimationFrame(raf);
            if (idle) clearTimeout(idle);
            raf = idle = 0;
            cv.width = cv.height = 0;
            cv.remove();
            clouds.forEach(dropImg);
        }
        raf = requestAnimationFrame(loop);
        return { destroy };
    }
    function has(mapId) { return Object.prototype.hasOwnProperty.call(MAPS, mapId); }
    function pinsOf(mapId) { return has(mapId) ? MAPS[mapId].pins : []; }

    // === 舞台 ===
    // mount(stageEl, { mapId, pins:[{ id, x, y, html, onClick }], onFail })
    //   程式現畫的圖（zone_painter.js 畫的區域街區）：多給 { src, w, h }，不挑時段、不看 MAPS 有沒有這一張
    // 回傳 handle：{ destroy }。同一時間只有一個舞台活著，再 mount 會先把前一個拆掉。
    let active = null;
    const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

    function mount(stage, opts) {
        destroyActive();
        const map = (opts.src || opts.srcs || opts.raster) ? { w: opts.w, h: opts.h } : MAPS[opts.mapId];
        if (!stage || !map) return null;

        stage.classList.add('am-imap');
        stage.innerHTML = '<div class="am-imap-plane"><img alt="" draggable="false"></div><div class="am-imap-pins"></div><div class="am-imap-loading">LOADING</div><div class="am-imap-time"></div>';
        // 程式畫的圖：窗比圖高（或寬）時，圖外面那一塊填這張圖的底色（海），不露黑邊
        { const bgc = opts.bg || (opts.live && opts.live.bg); if (bgc) stage.style.background = bgc; }
        const plane = stage.querySelector('.am-imap-plane');
        const img = plane.querySelector('img');
        const pinLayer = stage.querySelector('.am-imap-pins');
        const loading = stage.querySelector('.am-imap-loading');
        const timeEl = stage.querySelector('.am-imap-time');

        const W = map.w, H = map.h;
        const pins = (opts.pins || []).map(p => {
            const el = document.createElement('button');
            el.type = 'button';
            el.className = 'am-imap-pin';
            el.dataset.id = p.id;
            el.innerHTML = p.html || '';
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                if (typeof p.onClick !== 'function' || flying) return;
                // 全城圖：先往那一區推近一下再進去（演出動畫關掉就直接進）
                //   opts.onPress：通知 map_core 趁推近那半秒在背景把區圖畫好。推近的時候等推近先畫出第一格再叫（區圖開頭那段很吃主執行緒，先叫會讓推近晚起步）
                const press = () => { if (typeof opts.onPress === 'function') { try { opts.onPress(p.id); } catch (er) {} } };
                //   opts.flyLead（ms）：推近到一半就交棒（第二個參數＝這趟推近的路線，換頁那層照它把舊畫面接著推完），不等推完
                if (city && !fxOff()) {
                    flying = true;
                    const lead = +opts.flyLead || 0; let gone = false;
                    const go = () => { if (gone || !st.alive) return; gone = true; p.onClick(p.id, pz.plan()); };
                    pz.fly(p.x, p.y, 0.55).then(() => { flying = false; go(); });
                    requestAnimationFrame(() => requestAnimationFrame(press));
                    // 推近至少真的畫出 3 格才交棒（主執行緒忙的時候不會還沒動就被雲蓋掉）
                    if (lead > 0) setTimeout(function wait() { const fp = pz.plan(); if (fp && fp.frames < 3 && flying) { requestAnimationFrame(wait); return; } go(); }, lead);
                    return;
                }
                press();
                p.onClick(p.id);
            });
            pinLayer.appendChild(el);
            return { x: p.x, y: p.y, el };
        });
        const city = opts.city != null ? !!opts.city : !opts.src;
        if (city && opts.onPress) setTimeout(() => (win.requestIdleCallback ? win.requestIdleCallback(wipePreload, { timeout: 3000 }) : wipePreload()), 1500);
        let flying = false;
        // 點陣模式（opts.raster＝city_painter 的 rasterSrc）：舞台上只放點陣圖——1× 整張底圖＋放大用的切塊。
        //   拖曳、縮放只動圖片；停手 320ms 後（閒著）才照現在的倍數補細的切塊，一次一塊，人一動就停
        const rs = opts.raster || null;
        // 程式畫的 SVG（city_painter.js）：opts.srcs＝{ far, mid }，放大過 opts.midAt（一個圖單位幾個螢幕點）換成細的那份；
        //   SVG 放多大都利，不用 MAX_PX；opts.live＝這張圖自己的活動層座標；opts.time＝畫的是哪個時段
        const vec = !!opts.srcs || !!rs;
        let lod = '', onScale = null;
        if (rs) onScale = () => tiles.poke();
        else if (vec) onScale = (s) => { const want = s.scale >= (opts.midAt || 2) ? 'mid' : 'far'; if (want !== lod && opts.srcs[want]) { lod = want; stage.dataset.lod = want; swapSrc(opts.srcs[want]); } };
        const pz = attach(stage, plane, W, H, { pins, pinSel: '.am-imap-pin', maxPx: city && !vec ? MAX_PX : 0, maxK: opts.maxK, maxCover: opts.maxCover, onScale, settle: vec, pinXform: !!rs });
        const st = pz.st;
        const tiles = rs ? tileLayer(stage, plane, st, W, H, rs, opts.midAt || 2) : null;
        const fx = ((city || opts.live) && !fxOff()) ? live(stage, st, W, H, () => curTime, opts.live) : null;
        // 換細節：新那張解碼好才換上（舊的那張不先拿掉，換的那一格不閃白）。
        //   大張 SVG 第一次解碼要在主執行緒排版幾萬個元件（電腦 0.2 秒），所以圖一載好就趁閒先把另一份解好、留著，放大過門檻時直接換
        let swapTok = 0;
        const ready = {}, warm = [];
        function prewarm() {
            if (!vec || rs) return;
            const run = () => { for (const k in opts.srcs) { const u = opts.srcs[k]; if (ready[u] || !st.alive) continue; const n = new Image(); n.src = u; warm.push(n); (n.decode ? n.decode() : Promise.resolve()).then(() => { ready[u] = true; }, () => {}); } };
            if (win.requestIdleCallback) win.requestIdleCallback(run, { timeout: 1500 }); else setTimeout(run, 400);
        }
        function swapSrc(url) {
            const my = ++swapTok;
            if (!img.getAttribute('src') || ready[url]) { img.src = url; return; }
            const n = new Image(); n.decoding = 'async'; n.src = url; warm.push(n);
            (n.decode ? n.decode() : Promise.resolve()).catch(() => {}).then(() => { ready[url] = true; if (my === swapTok && st.alive) img.src = url; });
        }
        // 入場（打開地圖那一次，map_core 帶 intro）：鏡頭從城中心近景拉遠到整張，同時四團雲從中間往四角撥開、淡掉。
        //   底圖載到才開始（不然拉遠的是一片 LOADING）；演出動畫關掉就不演。
        let introDone = !(city && opts.intro && fx);
        function playIntro() {
            introDone = true;
            const veil = cloudImgs(stage, 'am-imap-veil');   // 排在最上面：一開場整片蓋住
            const night = curTime === 'night' || curTime === 'predawn';
            let put = (el, x, y, sx, sy, a) => { el.style.opacity = a; el.style.transform = 'translate3d(' + x.toFixed(1) + '%,' + y.toFixed(1) + '%,0) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')'; };
            const step = (q) => {
                const e = 1 - Math.pow(1 - q, 2.4);
                const a = ((q < 0.2 ? 0.94 : Math.max(0, 0.94 * (1 - Math.pow((q - 0.2) / 0.8, 1.5)))) * (night ? 0.55 : 1)).toFixed(3);
                const sx = 24 - e * 88, sy = 18 - e * 72, k = 1.28 + e * 0.42;
                put(veil[0], sx, sy, k, k, a);
                put(veil[1], -sx, sy * 0.9, -k, k, a);
                put(veil[2], sx * 0.95, -sy, k * 0.96, k * 0.96, a);
                put(veil[3], -sx * 0.95, -sy, -k * 0.98, k * 0.98, a);
            };
            // 四團雲用 Web Animations 一次排好整段（合成器自己跑，主執行緒不用每格改樣式）；舊瀏覽器沒有才每格寫
            let onStep = step;
            if (veil.every(el => el.animate)) {
                const N = 24, frames = veil.map(() => []);
                const cap = veil.map(el => ({ t: '', o: '' })), put0 = put;
                for (let j = 0; j <= N; j++) {
                    const q = j / N;
                    veil.forEach((el, i) => { put = (e2, x, y, sx, sy, a) => { if (e2 === el) { cap[i].t = 'translate3d(' + x.toFixed(1) + '%,' + y.toFixed(1) + '%,0) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')'; cap[i].o = a; } }; step(q); frames[i].push({ offset: q, transform: cap[i].t, opacity: cap[i].o }); });
                }
                put = put0;
                veil.forEach((el, i) => { el.style.transform = frames[i][0].transform; el.style.opacity = frames[i][0].opacity; el.animate(frames[i], { duration: 2350, easing: 'linear', fill: 'forwards' }); });
                onStep = null;
            } else step(0);
            const ic = (opts.live && opts.live.intro) || [0.54, 0.36];
            st.intro = true;
            pz.flyOut(ic[0], ic[1], 2.05, 2.35, onStep).then(() => {
                st.intro = false;
                veil.forEach(dropImg);
                if (st.alive && st.auto) pz.fit();   // 拉遠途中窗變了大小：落地後照現在的大小再鋪一次
            });
        }
        // 尺寸照 MAPS（或現畫的 w/h）早就知道：掛上去當下先鋪好，別等圖片載完才縮放。
        //   以前等 onload 才 fit，從區域退回大地圖那一格大圖會先用原尺寸露出來、下一格才縮回去，看起來像被拉回原位
        pz.fit(true);

        // 載圖：先挑時段再載；載到才把 LOADING 拿掉，載不到交給 onFail（map_core 會退回原本的格子）。
        //   retime＝同一個舞台重挑時段：時段沒變就什麼都不做（不重載大圖），變了才換那張。
        let token = 0, curTime = '', baseUrl = '';
        const load = async () => {
            if (rs) {   // 點陣模式：底圖由 rasterSrc 給（有快取就是讀一張圖，沒有就現印）
                if (curTime) return;
                curTime = opts.time || 'day';
                timeEl.textContent = TIME_LABELS[curTime] || '';
                stage.dataset.time = curTime;
                const fail = () => { if (!st.alive) return; destroy(); if (typeof opts.onFail === 'function') opts.onFail(); };
                let b = null;
                try { b = await rs.base(); } catch (e) { console.warn('[MapImage] 底圖印不出來', e); }
                if (!st.alive) return;
                if (!b) { fail(); return; }
                baseUrl = URL.createObjectURL(b);
                img.onload = () => {
                    if (!st.alive) return;
                    const intro = !introDone;
                    if (loading.isConnected) { loading.remove(); if (intro) playIntro(); tiles.poke(); }
                };
                img.onerror = fail;
                img.decoding = 'async';
                img.src = baseUrl;
                return;
            }
            if (vec) {   // 程式畫的 SVG：時段跟兩份細節都是呼叫的人給的
                if (curTime) return;
                curTime = opts.time || 'day';
                timeEl.textContent = TIME_LABELS[curTime] || '';
                stage.dataset.time = curTime;
                img.onload = () => { if (!st.alive) return; if (loading.isConnected) { loading.remove(); if (!introDone) playIntro(); prewarm(); } };
                img.onerror = () => { if (!st.alive) return; destroy(); if (typeof opts.onFail === 'function') opts.onFail(); };
                onScale(st);
                return;
            }
            if (opts.src) {   // 現畫的圖只有一張，載過就不重載
                if (curTime) return;
                curTime = 'src';
                img.onload = () => { if (st.alive) { loading.remove(); pz.fit(); } };
                img.onerror = () => { if (!st.alive) return; destroy(); if (typeof opts.onFail === 'function') opts.onFail(); };
                img.src = opts.src;
                return;
            }
            const time = await pickTime();
            if (!st.alive || time === curTime) return;
            curTime = time;
            const my = ++token;
            timeEl.textContent = TIME_LABELS[time] || '';
            stage.dataset.time = time;   // 活動層的雲影照時段（夜裡、凌晨不飄）
            img.onload = () => { if (!st.alive || my !== token) return; loading.remove(); pz.fit(); if (!introDone) playIntro(); };
            img.onerror = () => { if (!st.alive || my !== token) return; console.warn('[MapImage] 圖片載入失敗', opts.mapId, time); destroy(); if (typeof opts.onFail === 'function') opts.onFail(); };
            img.src = imageUrl(opts.mapId, time);
        };
        load();

        function destroy() {
            if (!st.alive) return;
            pz.destroy();
            if (fx) fx.destroy();
            if (tiles) tiles.destroy();
            if (typeof warm !== 'undefined') warm.splice(0).forEach(n => { n.src = BLANK; });
            img.onload = img.onerror = null;
            // 停掉還在下載的底圖：換成一張 1×1 的空白圖讓這次載入「做完」。
            //   🚨 不能 removeAttribute('src')：舞台這時通常已經被地圖 app 從畫面拆下來（重開地圖先清容器才 mount 新的），
            //   拆下來的 <img> 拿掉 src 後瀏覽器會一直留著它等「圖片更新」做完，連同整個地圖畫面、圓點和監聽都放不掉
            //   （10-20 手機記憶體巡查：每開一次地圖多 148 個節點、17 個監聽，快照追到 document 抓著這些沒有 src 的 <img>）
            img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
            if (baseUrl) { const u = baseUrl; baseUrl = ''; setTimeout(() => URL.revokeObjectURL(u), 0); }
            stage.classList.remove('am-imap');
            if (active && active.stage === stage) active = null;
        }

        active = { stage, destroy, mapId: opts.mapId, sig: opts.sig || '', retime: () => { if (st.alive) load(); } };
        return active;
    }
    // === 點陣模式的切塊層 ===
    //   tileLayer(stage, plane, st, W, H, rs, midAt) → { poke, destroy }
    //   切塊是 <img>（blob 網址），擺在 plane 裡照圖座標放，跟底圖一起被 plane 的 transform 縮放。
    //   要哪一級：一個圖單位佔幾個裝置像素（scale×dpr）挑最接近的 2／4／8 倍；放大過 midAt 改印「近」那份（窗、門、斑馬線）。
    //   只在停手 320ms 後補，一次叫 rs.tile 一塊（沒快取就現印，一塊幾十 ms），人一動（poke）就停；看不到的拆掉、最多留 48 塊。
    function tileLayer(stage, plane, st, W, H, rs, midAt) {
        const layer = document.createElement('div');
        layer.className = 'am-imap-tiles';
        plane.insertBefore(layer, plane.firstChild.nextSibling);
        const have = new Map();
        let t = 0, gen = 0, busy = false, again = false, alive = true;
        const idle = (fn) => (win.requestIdleCallback ? win.requestIdleCallback(fn, { timeout: 800 }) : setTimeout(fn, 30));
        function poke() { gen++; clearTimeout(t); if (alive) t = setTimeout(update, 320); }
        function drop(k) { const o = have.get(k); if (!o) return; have.delete(k); o.el.remove(); o.el.src = BLANK; URL.revokeObjectURL(o.url); }
        function want() {
            const dpr = Math.min(3, win.devicePixelRatio || 1), need = st.scale * dpr;
            const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
            const view = [-st.px / st.scale, -st.py / st.scale, (w - st.px) / st.scale, (h - st.py) / st.scale];
            if (!(need > 1.15)) return { view, list: [] };
            const L = rs.levels.find(l => l >= need * 0.9) || rs.levels[rs.levels.length - 1];
            const lod = st.scale >= midAt ? 'mid' : 'far', u = rs.tileSize / L;
            const cx = (view[0] + view[2]) / 2, cy = (view[1] + view[3]) / 2, list = [];
            for (let ty = Math.max(0, Math.floor(view[1] / u)); ty <= Math.min(Math.ceil(H / u) - 1, Math.floor(view[3] / u)); ty++)
                for (let tx = Math.max(0, Math.floor(view[0] / u)); tx <= Math.min(Math.ceil(W / u) - 1, Math.floor(view[2] / u)); tx++)
                    list.push({ tx, ty, d: Math.hypot((tx + 0.5) * u - cx, (ty + 0.5) * u - cy) });
            list.sort((a, b) => a.d - b.d);
            return { view, list, L, lod, u };
        }
        async function update() {
            if (!alive || !st.alive) return;
            if (busy) { again = true; return; }
            busy = true;
            const my = gen, w = want(), v = w.view, mx = (v[2] - v[0]) * 0.25, my2 = (v[3] - v[1]) * 0.25;
            // 看不到的、整張縮回底圖就夠的：拆掉
            for (const [k, o] of [...have]) if (!w.list.length || o.x1 < v[0] - mx || o.x0 > v[2] + mx || o.y1 < v[1] - my2 || o.y0 > v[3] + my2) drop(k);
            try {
                for (const c of w.list) {
                    if (my !== gen || !alive || !st.alive) break;
                    const k = w.lod + w.L + '|' + c.tx + ',' + c.ty;
                    if (have.has(k)) continue;
                    const b = await new Promise(res => idle(() => { if (my !== gen || !alive) { res(null); return; } rs.tile(w.lod, w.L, c.tx, c.ty).then(res, () => res(null)); }));
                    if (!b || !alive || !st.alive || have.has(k)) continue;
                    const url = URL.createObjectURL(b), el = new Image();
                    el.className = 'am-imap-tile'; el.alt = ''; el.draggable = false; el.decoding = 'async'; el.src = url;
                    try { if (el.decode) await el.decode(); } catch (e) {}
                    if (!alive) { URL.revokeObjectURL(url); break; }
                    const x0 = c.tx * w.u, y0 = c.ty * w.u, tw = Math.min(w.u + 1, W - x0), th = Math.min(w.u + 1, H - y0);
                    el.style.cssText = 'left:' + x0 + 'px;top:' + y0 + 'px;width:' + tw + 'px;height:' + th + 'px;z-index:' + (w.L * 2 + (w.lod === 'mid' ? 1 : 0));
                    layer.appendChild(el);
                    have.set(k, { el, url, x0, y0, x1: x0 + tw, y1: y0 + th });
                    if (have.size > 48) { const far = [...have].filter(([kk]) => kk !== k).sort((a, b) => Math.hypot((b[1].x0 + b[1].x1) / 2 - (v[0] + v[2]) / 2, (b[1].y0 + b[1].y1) / 2 - (v[1] + v[3]) / 2) - Math.hypot((a[1].x0 + a[1].x1) / 2 - (v[0] + v[2]) / 2, (a[1].y0 + a[1].y1) / 2 - (v[1] + v[3]) / 2)); for (let i = 0; i < have.size - 48 && i < far.length; i++) drop(far[i][0]); }
                }
            } finally {
                busy = false;
                if (again && alive) { again = false; clearTimeout(t); t = setTimeout(update, 60); }
            }
        }
        function destroy() { alive = false; clearTimeout(t); for (const k of [...have.keys()]) drop(k); layer.remove(); }
        return { poke, destroy };
    }
    function destroyActive() { if (active) { try { active.destroy(); } catch (e) {} active = null; } }

    // === 換頁雲帶（全城 ⇄ 區圖）：一條雲帶從一角一路掃到對角，前緣蓋過舊畫面、後面緊接著就是新畫面，一次掃完、中間不停 ===
    //   照素顏企劃網點擦拭（os_raw_fx.js 的 cover）的做法：新頁先在底下畫好，再擦開；點一下跳完；演出動畫關掉（或系統要求減少動態）直接換；
    //   保險計時器到了一樣收尾；演完整層拆掉，不留東西在背景跑。
    //   舊畫面：換頁前把舊舞台（底圖、放大切塊、車流那張 canvas、會飄的雲）照螢幕上的樣子拍成一張 canvas，圖釘整層複製，疊在最上面；
    //   換頁（swap）在它底下掛新頁，等新頁 LOADING 拿掉（最多 4 秒）才開始掃。掃的時候舊畫面照中間那層雲的中線切掉（clip-path），中間那層蓋住那條切線。
    //   o.cam＝鏡頭推近還沒推完就交棒時那趟路線（map_image fly 的 plan）：拍下的舊畫面照同一條路線接著推到底，所以推近一半就能開始換頁、不卡。
    //   雲分前、中、後三層（視差）：後層小、暗、走得慢；中層最密、帶著切線；前層大、稀、走得快。同一個時間走完，各層走的距離不同＝速度不同。
    //   每層散開排、中間可以露出一點地圖；雲用 CLOUDS 那幾張（有明暗的那套），不另外鋪平塗的底。整層位移和切線都用 Web Animations。
    //   o.from＝舊舞台、o.box＝要蓋的那一塊、o.dir 'in'＝左上掃到右下（進區）／'out'＝右下掃回左上（回全城）、o.night＝夜裡雲壓暗
    const WIPE = { MS: 1500, HOLD: 4000 }, WIPE_EASE = 'cubic-bezier(.3,.12,.55,1)';
    // 雲的圖（八朵不同形狀，900 寬透明 WebP）：src＋高寬比。1～2 寬扁雲堤、3～4 高積雲、5～6 蓬鬆雲團、7～8 薄雲絲
    const WIPE_CDN = 'https://cdn.jsdelivr.net/gh/nancywang3641/aurelia-ui-assets@7559360/aseets/map3d/cloud_wipe_v1/';
    const CLOUDS = [0.4067, 0.4078, 0.7733, 0.7733, 0.63, 0.6344, 0.5056, 0.5011].map((ar, i) => ({ src: WIPE_CDN + 'c' + (i + 1) + '.webp', ar }));
    // groups＝這層拆幾團（每團自己的起步、快慢、曲線、往旁飄）；lag＝起步最多晚幾 ms；dur＝走完要 WIPE.MS 的幾倍（後層慢、前層快）
    const WIPE_EASES = ['cubic-bezier(.3,.12,.55,1)', 'cubic-bezier(.45,.05,.5,1)', 'cubic-bezier(.22,.2,.6,1)', 'cubic-bezier(.38,0,.42,1)', 'cubic-bezier(.5,.15,.35,1)'];
    // grow＝這層每朵雲經過畫面中間時一朵接一朵放大（穿過雲層）：[進場倍數, 走到中間, 走過去, 走過去時的透明度]；前層放大到穿過鏡頭就淡掉
    // 三層：use＝這層挑哪幾朵（CLOUDS 的索引）、sz＝雲寬（對角線長的幾倍，最小～最大）、th＝這層多厚、n＝幾朵、op＝透明度、fl＝這層的濾鏡、core＝貼著中線排的一列（蓋切線）
    const WIPE_LAYERS = [
        { use: [0, 1, 6, 7, 4], sz: [0.17, 0.27], th: 0.95, n: 26, op: 0.9, fl: 'brightness(.86) saturate(.9)', groups: 5, lag: 260, dur: [1.0, 1.22] },
        { use: [0, 1, 4, 5, 2, 3], sz: [0.26, 0.38], th: 0.62, n: 18, op: 1, fl: '', core: 9, grow: [0.92, 1.08, 1.2, 1], groups: 4, lag: 180, dur: [0.88, 1.08] },
        { use: [2, 3, 4, 5, 6], sz: [0.38, 0.58], th: 1.1, n: 8, op: 0.95, fl: 'brightness(1.05)', grow: [0.7, 1.25, 2.3, 0], groups: 6, lag: 300, dur: [0.72, 0.92] },
    ];
    // 雲的圖先載好、解好碼（全城圖掛上去閒下來時叫一次），第一次換頁雲才不會晚一拍才冒出來
    let wipePre = null;
    function wipePreload() {
        if (wipePre || fxOff()) return;
        wipePre = CLOUDS.map(c => { const im = new Image(); im.decoding = 'async'; im.src = c.src; if (im.decode) im.decode().catch(() => {}); return im; });
    }
    //   pad＝畫面外再多拍幾 px（l/t/r/b）：推近還沒推完時畫面會往目標那邊平移，原本畫面外那一條會跟著移進來，沒拍到就露出底下的新頁
    function ghostOf(from, box, pad) {
        const br = box.getBoundingClientRect(), W = Math.round(br.width), H = Math.round(br.height);
        const P = pad || { l: 0, t: 0, r: 0, b: 0 }, CW = W + P.l + P.r, CH = H + P.t + P.b;
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:absolute;left:' + box.offsetLeft + 'px;top:' + box.offsetTop + 'px;width:' + W + 'px;height:' + H + 'px;z-index:24;overflow:hidden;pointer-events:none;';
        const cv = document.createElement('canvas'), dpr = Math.min(2, win.devicePixelRatio || 1);
        cv.width = Math.max(1, Math.round(CW * dpr)); cv.height = Math.max(1, Math.round(CH * dpr));
        cv.style.cssText = 'position:absolute;left:' + (-P.l) + 'px;top:' + (-P.t) + 'px;width:' + CW + 'px;height:' + CH + 'px;';
        const g = cv.getContext('2d');
        const bg = from && getComputedStyle(from).backgroundColor;
        if (bg && bg !== 'rgba(0, 0, 0, 0)') { g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); }
        if (from) for (const el of from.querySelectorAll('img, canvas')) {
            try {
                if (el.tagName === 'IMG' && (!el.complete || !el.naturalWidth)) continue;
                const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
                let op = 1; for (let n = el; n && n !== from; n = n.parentElement) op *= parseFloat(getComputedStyle(n).opacity) || 0;
                if (op <= 0.01) continue;
                const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
                const m = cs.transform && cs.transform !== 'none' ? new DOMMatrix(cs.transform) : null, fx = m && m.a < 0 ? -1 : 1, fy = m && m.d < 0 ? -1 : 1;
                g.save(); g.globalAlpha = Math.min(1, op);
                g.setTransform(dpr * fx, 0, 0, dpr * fy, dpr * (r.left - br.left + P.l + (fx < 0 ? r.width : 0)), dpr * (r.top - br.top + P.t + (fy < 0 ? r.height : 0)));
                g.drawImage(el, 0, 0, r.width, r.height);
                g.restore();
            } catch (e) {}
        }
        const inner = document.createElement('div');   // 拍下來的畫面（推近還沒推完時，整塊照鏡頭路線接著放大）
        inner.style.cssText = 'position:absolute;left:0;top:0;width:' + W + 'px;height:' + H + 'px;transform-origin:0 0;';
        inner.appendChild(cv); wrap.appendChild(inner);
        const pins = from && from.querySelector('.am-imap-pins');
        if (pins) { const pc = pins.cloneNode(true), pr = pins.getBoundingClientRect(); pc.style.cssText += ';position:absolute;left:' + (pr.left - br.left) + 'px;top:' + (pr.top - br.top) + 'px;width:' + pr.width + 'px;height:' + pr.height + 'px;pointer-events:none;'; inner.appendChild(pc); }
        return { wrap, inner, cv, W, H, left: br.left, top: br.top };
    }
    async function cloudWipe(host, swap, o) {
        o = o || {};
        const doSwap = () => { try { return { r: swap() }; } catch (e) { console.warn('[地圖] 換頁出錯', e); return { r: null }; } };   // 不等新頁畫好（回傳那個 promise 由下面決定要不要等）
        const box = o.box || host;
        const W0 = box ? box.offsetWidth : 0, H0 = box ? box.offsetHeight : 0;
        if (fxOff() || !host || !o.from || W0 < 40 || H0 < 40 || !Element.prototype.animate) { try { await doSwap().r; } catch (e) {} return; }
        // 舊畫面拍下來蓋在最上面，底下換頁
        // 推近還沒推完：拍下的畫面照同一條路線（同一條 ease-out）接著放大，推完就停
        //   先算這段路上畫面會移進來多少，拍照時畫面外多拍那麼多（pad），右邊（或任一邊）才不會露出一條
        let camRaf = 0, camRaf2 = 0;
        const cam = o.cam, br0 = box.getBoundingClientRect();
        // 從交棒時畫面真正停的地方（cam.cur）接著走到終點，用推近剩下那段曲線（ease-out 的後半）
        const easeAt = t => { const q = Math.min(1, Math.max(0, (t - cam.t0) / cam.ms)); return { q, e: 1 - Math.pow(1 - q, 3) }; };
        const h0 = cam && cam.ms ? easeAt(performance.now()) : null;
        const follow = !!h0 && h0.q < 1;
        const c0 = follow ? (cam.cur || { s: cam.s0 + (cam.s1 - cam.s0) * h0.e, x: cam.x0 + (cam.x1 - cam.x0) * h0.e, y: cam.y0 + (cam.y1 - cam.y0) * h0.e }) : null;
        const stAt = t => { const a = easeAt(t), r = h0.e >= 0.999 ? 1 : Math.max(0, (a.e - h0.e) / (1 - h0.e)); return { q: a.q, s: c0.s + (cam.s1 - c0.s) * r, x: c0.x + (cam.x1 - c0.x) * r, y: c0.y + (cam.y1 - c0.y) * r }; };
        const a0 = follow ? c0 : null, ox = follow ? cam.left - br0.left : 0, oy = follow ? cam.top - br0.top : 0;
        const xf = c => { const kk = c.s / a0.s; return { kk, tx: ox + c.x - (ox + a0.x) * kk, ty: oy + c.y - (oy + a0.y) * kk }; };
        const pad = { l: 0, t: 0, r: 0, b: 0 };
        if (follow) {
            const W1 = br0.width, H1 = br0.height;
            for (let i = 1; i <= 8; i++) {   // 路上取八格：這一格畫面四角對回拍照那時候在哪
                const c = stAt(cam.t0 + cam.ms * i / 8), m = xf(c);
                pad.l = Math.max(pad.l, m.tx / m.kk); pad.t = Math.max(pad.t, m.ty / m.kk);
                pad.r = Math.max(pad.r, (W1 - m.tx) / m.kk - W1); pad.b = Math.max(pad.b, (H1 - m.ty) / m.kk - H1);
            }
            for (const kx of ['l', 't', 'r', 'b']) pad[kx] = Math.min(Math.ceil(pad[kx]) + 4, Math.round((kx === 'l' || kx === 'r' ? W1 : H1) * 0.8));
        }
        const gh = ghostOf(o.from, box, pad), W = gh.W, H = gh.H;
        host.appendChild(gh.wrap);
        if (follow) {
            const step = t => {
                camRaf = 0;
                const c = stAt(t), m = xf(c);
                gh.inner.style.transform = 'translate(' + m.tx.toFixed(2) + 'px,' + m.ty.toFixed(2) + 'px) scale(' + m.kk.toFixed(5) + ')';
                if (c.q < 1 && gh.wrap.isConnected) camRaf = requestAnimationFrame(step);
            };
            camRaf = requestAnimationFrame(step);
        }
        const lay = document.createElement('div');
        lay.className = 'am-imap-wipe';
        lay.style.cssText = 'position:absolute;left:' + box.offsetLeft + 'px;top:' + box.offsetTop + 'px;width:' + W + 'px;height:' + H + 'px;z-index:25;overflow:hidden;pointer-events:auto;';
        host.appendChild(lay);
        let skip = false; const anims = [];
        lay.__anims = anims;   // 測試腳本拿來暫停在某一格拍照
        const skipNow = () => { skip = true; anims.forEach(a => { try { a.finish(); } catch (er) {} }); };
        lay.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); skipNow(); });
        wipeCur = skipNow;
        const imgs = [];
        try {
            // 新頁先掛上（還在畫也沒關係）：雲帶馬上開始走，前緣那段只是雲進場、還沒揭開任何東西；
            //   真的走到要揭開了新頁還沒畫好，才停在那一格等（最多 HOLD），畫好接著走
            const ready = doSwap().r;
            let isReady = !(ready && typeof ready.then === 'function');
            if (!isReady) Promise.race([ready, new Promise(r => setTimeout(r, WIPE.HOLD))]).then(() => { isReady = true; });
            if (skip) return;
            // 三層雲；每層再拆成幾團（各自一條帶子），每團自己的起步時間、快慢、曲線、往旁邊飄一點，看不出規律；
            //   只有中層貼著中線那一列（core）跟切線同一個時間表，蓋住新舊畫面的交界
            const Dg = Math.hypot(W, H), sg = o.dir === 'out' ? -1 : 1, ux = W / Dg * sg, uy = H / Dg * sg, vx = -uy, vy = ux;
            const Lw = Dg * 1.25, ang = Math.atan2(uy, ux) - Math.PI / 2;
            const R = (() => { let a = 11; return () => { a = (a * 9301 + 49297) % 233280; return a / 233280; }; })();
            const k = { duration: WIPE.MS, easing: WIPE_EASE, fill: 'both' };
            const at = (s, l) => 'translate(' + (ux * s + vx * (l || 0)).toFixed(1) + 'px,' + (uy * s + vy * (l || 0)).toFixed(1) + 'px) rotate(' + ang.toFixed(4) + 'rad)';
            let farMid = 0, endMs = WIPE.MS;
            // 起伏：沿著帶子方向（v 軸，t＝離中心多遠）的高低，三個不同長度的波疊起來。交界那條切線和中線那列雲照 waveCut 走，
            //   每層散開的雲各自再照一條 waveOf 上下，整片的輪廓才不會是一條直邊
            const waveOf = (amp) => { const ph = [R() * 6.28, R() * 6.28, R() * 6.28], l = [0.62, 0.27, 0.13].map(x => x * Dg * (0.85 + R() * 0.3)); return t => amp * (0.55 * Math.sin(t * 6.283 / l[0] + ph[0]) + 0.3 * Math.sin(t * 6.283 / l[1] + ph[1]) + 0.15 * Math.sin(t * 6.283 / l[2] + ph[2])); };
            const waveCut = waveOf(Dg * 0.1);
            const tvOf = x => Lw / 2 - x;   // 帶子裡的 x → v 軸位置（帶子轉過去以後 +x＝−v）
            WIPE_LAYERS.forEach((L) => {
                const T = Dg * L.th, ng = L.groups || 1, waveL = waveOf(T * 0.32);
                // 每團：雲、伸多遠、要放大的；core 那團另外一組
                const mk = (core) => ({ core, ext: 0, grows: [], band: document.createElement('div') });
                const groups = Array.from({ length: ng }, () => mk(false)), coreG = L.core ? mk(true) : null;
                const put = (G, cw, x, y) => {
                    const c = CLOUDS[L.use[Math.floor(R() * L.use.length) % L.use.length]], ch = cw * c.ar, f = R() < 0.5 ? -1 : 1;
                    const el = document.createElement('img');
                    el.alt = ''; el.draggable = false; el.decoding = 'async'; el.src = c.src;
                    el.style.cssText = 'position:absolute;pointer-events:none;width:' + cw.toFixed(1) + 'px;left:' + (x - cw / 2).toFixed(1) + 'px;top:' + (y - ch / 2).toFixed(1) + 'px;transform:scaleX(' + f + ');';
                    G.band.appendChild(el); imgs.push(el);
                    G.ext = Math.max(G.ext, Math.abs(y - T / 2) + ch * 0.42 * (L.grow ? Math.max(1, L.grow[0], L.grow[1], L.grow[3] > 0.05 ? L.grow[2] : 0) : 1));   // 放大後還看得到的那幾格也要整朵走出畫面
                    if (L.grow) G.grows.push({ el, f, d: y - T / 2 });   // d＝在中線前面多遠（沿掃的方向，帶子的 +y＝掃的方向）
                };
                const cwOf = () => Dg * (L.sz[0] + R() * (L.sz[1] - L.sz[0]));
                // 中線那一列：一朵接一朵，蓋住新舊畫面的交界
                for (let i = 0; i < (L.core || 0); i++) { const x = Lw * (i + 0.5 + (R() - 0.5) * 0.35) / L.core; put(coreG, cwOf() * 1.05, x, T / 2 + waveCut(tvOf(x)) + (R() - 0.5) * T * 0.06); }
                // 其他散開：沿帶子平均分格、每格亂一點，橫向位置偏中間＋這層自己的起伏
                for (let i = 0; i < L.n; i++) {
                    const q = (R() + R() + R()) / 3;   // 偏中間的分布
                    const x = Lw * (i + R()) / L.n;
                    // 照位置分團（帶子切成 ng 段，邊上互相摻一點）：每段各自早到晚到、快慢不同，前緣才會一段段錯開、不是一條直線
                    const gi = Math.min(ng - 1, Math.max(0, Math.floor((x / Lw + (R() - 0.5) * 0.18) * ng)));
                    put(groups[gi], cwOf(), x, T * (0.08 + q * 0.84) + waveL(tvOf(x)));
                }
                for (const G of (coreG ? [coreG] : []).concat(groups)) {
                    if (!G.band.childNodes.length) continue;
                    const far = Dg / 2 + G.ext;
                    // 時間表：core＝跟切線一樣；其他照這層的範圍各抽一組
                    const tm = G.core ? { delay: 0, duration: WIPE.MS, easing: WIPE_EASE, fill: 'both' }
                        : { delay: Math.round(L.lag * R()), duration: Math.round(WIPE.MS * (L.dur[0] + R() * (L.dur[1] - L.dur[0]))), easing: WIPE_EASES[Math.floor(R() * WIPE_EASES.length) % WIPE_EASES.length], fill: 'both' };
                    const drift = G.core ? 0 : (R() - 0.5) * Dg * 0.1;
                    endMs = Math.max(endMs, tm.delay + tm.duration);
                    if (G.core) farMid = far;
                    G.band.style.cssText = 'position:absolute;left:' + ((W - Lw) / 2).toFixed(1) + 'px;top:' + ((H - T) / 2).toFixed(1) + 'px;width:' + Lw.toFixed(1) + 'px;height:' + T.toFixed(1) + 'px;will-change:transform;opacity:' + L.op + ';' + ((L.fl || o.night) ? 'filter:' + (L.fl || '') + (o.night ? ' brightness(.6) saturate(.85)' : '') + ';' : '') + 'transform:' + at(-far, -drift / 2) + ';';
                    lay.appendChild(G.band);
                    anims.push(G.band.animate([{ transform: at(-far, -drift / 2) }, { transform: at(far, drift / 2) }], tm));
                    // 一朵接一朵放大：每朵在它走到畫面中間那一刻（這團同一條曲線上的進度 pc）到中間倍數，之後繼續放大、照 grow[3] 淡掉
                    for (const g of G.grows) {
                        const GR = L.grow, pc = Math.min(0.9, Math.max(0.06, (far - g.d) / (2 * far))), pe = Math.min(0.99, pc + 0.3);
                        const sc = v => 'scale(' + (g.f * v).toFixed(3) + ',' + v.toFixed(3) + ')';
                        anims.push(g.el.animate([
                            { offset: 0, transform: sc(GR[0]), opacity: 1 },
                            { offset: pc, transform: sc(GR[1]), opacity: 1 },
                            { offset: pe, transform: sc(GR[2]), opacity: GR[3] },
                            { offset: 1, transform: sc(GR[2]), opacity: GR[3] },
                        ], tm));
                    }
                }
            });
            // 舊畫面只留中層中線前面那半邊：切線是一條起伏的線（照 waveCut，中線那列雲跟著同一條），沿 v＝(−uy, ux) 取 41 點
            const clip = s => { const P = [], N = 40; for (let j = 0; j <= N; j++) { const t = -Dg * 1.1 + Dg * 2.2 * j / N, d = s + waveCut(t); P.push([W / 2 + ux * d + vx * t, H / 2 + uy * d + vy * t]); } const fx = ux * Dg * 3, fy2 = uy * Dg * 3; P.push([P[N][0] + fx, P[N][1] + fy2], [P[0][0] + fx, P[0][1] + fy2]); return 'polygon(' + P.map(p => p[0].toFixed(1) + 'px ' + p[1].toFixed(1) + 'px').join(',') + ')'; };
            gh.wrap.style.clipPath = clip(-farMid);
            const cut = gh.wrap.animate([{ clipPath: clip(-farMid) }, { clipPath: clip(farMid) }], k);
            anims.push(cut);
            if (skip) anims.forEach(a => { try { a.finish(); } catch (er) {} });
            else if (!isReady) {
                // 切線走到畫面那一角（中心 −Dg/2）前一點點＝要開始揭開了
                const edge = (farMid - Dg / 2) / (2 * farMid) - 0.015;
                let held = false;
                const guard = () => {
                    camRaf2 = 0;
                    if (skip || !lay.isConnected) return;
                    if (isReady) { if (held) anims.forEach(a => { try { a.play(); } catch (er) {} }); return; }
                    const pr = cut.effect && cut.effect.getComputedTiming().progress;
                    if (!held && pr != null && pr >= edge) { held = true; anims.forEach(a => { try { a.pause(); } catch (er) {} }); }
                    camRaf2 = requestAnimationFrame(guard);
                };
                camRaf2 = requestAnimationFrame(guard);
                await Promise.race([new Promise(r => { const t = setInterval(() => { if (isReady || skip) { clearInterval(t); r(); } }, 30); }), new Promise(r => setTimeout(r, WIPE.HOLD + 100))]);
            }
            await Promise.race([Promise.all(anims.map(a => a.finished.catch(() => {}))), new Promise(r => { const tick = () => (lay.__hold ? setTimeout(tick, 200) : r()); setTimeout(tick, endMs + 400); })]);   // __hold：測試腳本一格格拍照時先別收
        } finally { if (camRaf) cancelAnimationFrame(camRaf); if (camRaf2) cancelAnimationFrame(camRaf2); if (wipeCur === skipNow) wipeCur = null; anims.forEach(a => { try { a.cancel(); } catch (e) {} }); imgs.forEach(dropImg); lay.remove(); gh.wrap.remove(); gh.cv.width = gh.cv.height = 0; }
    }
    // 換頁演到一半要再換（按返回鍵、Esc）：先跳完這一段
    let wipeCur = null;
    function wipeSkip() { if (wipeCur) wipeCur(); }
    // 舞台畫好了沒（LOADING 拿掉）：換頁時雲牆等它
    function stageReady(id, max) {
        return new Promise(res => {
            const t0 = Date.now();
            const tick = () => { const el = document.getElementById(id); if ((el && el.querySelector('.am-imap-plane') && !el.querySelector('.am-imap-loading')) || Date.now() - t0 > (max || 4000)) { res(); return; } setTimeout(tick, 50); };
            tick();
        });
    }
    // 現在活著的舞台（map_core 首頁重畫時拿來比：同一張圖、同一組圖釘就不拆掉重掛）
    function activeHandle() { return active; }

    // === 拖曳、雙指、滾輪縮放（圖片地圖和積木地圖 block_map.js 共用）===
    // attach(stage, plane, W, H, { pins:[{x,y,el}]（0～1 比例）, pinSel, onScale(st), maxK, maxCover, startK })
    //   plane 是 W×H 的那一層，這裡只管它的 translate＋scale；pins 每一格照比例貼回舞台座標。
    //   回傳 { st, fit, zoomAt, center, paint, setPins, destroy }。
    function attach(stage, plane, W, H, o) {
        o = o || {};
        plane.style.width = W + 'px';
        plane.style.height = H + 'px';
        let pins = o.pins || [];
        const pinSel = o.pinSel || '.am-imap-pin';
        // pinXform：圖釘用 transform 擺（各自一層、不重排不重畫）；不然照舊寫 left/top
        if (o.pinXform) for (const p of pins) p.el.classList.add('am-imap-pin-x');
        // auto＝還沒被人拖過、捏過：舞台大小變了（換全螢幕、拉視窗、開場那段窗還在長）就整個重新鋪滿；動過手就只把圖夾回邊內
        const st = { minScale: 1, maxScale: 1, scale: 1, px: 0, py: 0, frame: 0, alive: true, auto: true };
        const pointers = new Map();
        let gesture = null;

        // 量版面大小（clientWidth），不量 getBoundingClientRect：開關窗動畫、切塊進場時外層可能縮放過，量到的是縮過的大小，
        //   照那個鋪會鋪不滿、上下留兩條黑邊
        function size() {
            if (stage.clientWidth) return { w: stage.clientWidth, h: Math.max(1, stage.clientHeight) };
            const r = stage.getBoundingClientRect(); return { w: Math.max(1, r.width), h: Math.max(1, r.height) };
        }
        function constrain() {
            const { w, h } = size();
            const bw = W * st.scale, bh = H * st.scale;
            st.px = bw <= w ? (w - bw) / 2 : clamp(st.px, w - bw, 0);
            st.py = bh <= h ? (h - bh) / 2 : clamp(st.py, h - bh, 0);
        }
        let settleT = 0;
        function paint() {
            if (st.frame || !st.alive) return;
            if (o.settle) {   // CSS 預設 will-change: transform（點陣底圖用），向量圖停手後要改回 auto 才會照新倍數重畫、放大才利
                if (plane.style.willChange !== 'transform') plane.style.willChange = 'transform';
                clearTimeout(settleT);
                settleT = setTimeout(() => { if (st.alive) plane.style.willChange = 'auto'; }, 180);
            }
            st.frame = requestAnimationFrame(() => {
                st.frame = 0;
                plane.style.transform = 'translate(' + st.px + 'px,' + st.py + 'px) scale(' + st.scale + ')';
                if (o.pinXform) for (const p of pins) p.el.style.transform = 'translate3d(' + (st.px + p.x * W * st.scale).toFixed(1) + 'px,' + (st.py + p.y * H * st.scale).toFixed(1) + 'px,0) translate(-50%,-100%)';
                else for (const p of pins) {
                    p.el.style.left = (st.px + p.x * W * st.scale) + 'px';
                    p.el.style.top = (st.py + p.y * H * st.scale) + 'px';
                }
                if (typeof o.onScale === 'function') o.onScale(st);
            });
        }
        // 起手鋪滿舞台（跟地圖 app 一樣），最小可以捏到整張放進來，最大放到五倍（積木地圖給 maxK 放更大）。
        function fit(now) {   // now＝這一格就套上（剛掛上去還沒畫過，別等下一格 rAF）
            const { w, h } = size();
            const contain = Math.min(w / W, h / H), cover = Math.max(w / W, h / H);
            st.minScale = contain;
            st.maxScale = Math.max(contain * (o.maxK || 5), cover * (o.maxCover || 2));
            // maxPx：AI 畫的底圖放太大會糊（全城圖的小房子）：一個原圖點最多佔幾個螢幕點，但至少要能鋪滿舞台
            if (o.maxPx) st.maxScale = Math.max(cover, Math.min(st.maxScale, o.maxPx));
            st.scale = o.startK ? contain * o.startK : Math.min(cover, contain * 4);
            st.px = (w - W * st.scale) / 2;
            st.py = (h - H * st.scale) / 2;
            constrain();
            if (now) plane.style.transform = 'translate(' + st.px + 'px,' + st.py + 'px) scale(' + st.scale + ')';
            paint();
        }
        function zoomAt(factor, x, y) {
            const next = clamp(st.scale * factor, st.minScale, st.maxScale);
            st.px = x - (x - st.px) * next / st.scale;
            st.py = y - (y - st.py) * next / st.scale;
            st.scale = next;
            constrain();
            paint();
        }
        // 把地圖上 (rx, ry)（0～1）那一點移到舞台正中，k＝放到最小倍數的幾倍
        function center(rx, ry, k) {
            st.auto = false;   // 叫來對準某一點的（積木地圖跳到某區）：之後窗變大小別又整個重鋪掉
            const { w, h } = size();
            if (k) st.scale = clamp(st.minScale * k, st.minScale, st.maxScale);
            st.px = w / 2 - rx * W * st.scale;
            st.py = h / 2 - ry * H * st.scale;
            constrain();
            paint();
        }
        // 鏡頭推近 (rx, ry) 那一點：放大到現在的 1.7 倍（上限多給三成，推的那半秒糊一點看不出來），先快後慢；回 Promise
        let flyRaf = 0, flyEnd = null, flyPlan = null;
        // 這趟 fly 的路線（舞台座標；left/top＝舞台在螢幕上的位置）：換頁雲帶拍下舊畫面後照它接著推完
        // cur＝交棒這一刻畫面上真正停在哪（主執行緒忙的時候可能還沒走幾格，不能照時間推算）
        const plan = () => (flyPlan ? Object.assign({}, flyPlan, { cur: { s: st.scale, x: st.px, y: st.py } }) : null);
        // 鏡頭正在飛的時候人一拖、一捏、一滾：停在原地交還給人（Promise 照樣收尾，入場的雲也跟著收）
        function stopFly() {
            if (flyRaf) cancelAnimationFrame(flyRaf);
            flyRaf = 0;
            const f = flyEnd; flyEnd = null;
            if (f) f();
        }
        // 入場：鏡頭從 (rx, ry) 近景（現在鋪滿的 zoomK 倍）沿緩進緩出拉遠回到現在這個鋪滿的位置；onStep(q) 每格給 0～1 進度
        function flyOut(rx, ry, zoomK, sec, onStep) {
            stopFly();
            const { w, h } = size();
            const s1 = st.scale, x1 = st.px, y1 = st.py;
            const s0 = Math.min(s1 * zoomK, st.maxScale * 1.3);
            const x0 = clamp(w / 2 - rx * W * s0, w - W * s0, 0), y0 = clamp(h / 2 - ry * H * s0, h - H * s0, 0);
            st.scale = s0; st.px = x0; st.py = y0;
            plane.style.transform = 'translate(' + x0 + 'px,' + y0 + 'px) scale(' + s0 + ')';
            paint();
            const ms = (sec || 2.3) * 1000;
            let t0 = 0;
            st.flying = true;
            return new Promise((done0) => {
                const done = () => { st.flying = false; done0(); };
                flyEnd = () => { if (onStep) onStep(1); done(); };
                const step = (now) => {
                    flyRaf = 0;
                    if (!st.alive) { stopFly(); return; }
                    if (!t0) t0 = now;
                    const q = Math.min(1, (now - t0) / ms), e = q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
                    st.scale = s0 + (s1 - s0) * e;
                    st.px = x0 + (x1 - x0) * e;
                    st.py = y0 + (y1 - y0) * e;
                    paint();
                    if (onStep) onStep(q);
                    if (q < 1) flyRaf = requestAnimationFrame(step); else { flyEnd = null; done(); }
                };
                flyRaf = requestAnimationFrame(step);
            });
        }
        function fly(rx, ry, sec, zk) {
            st.auto = false;
            stopFly();
            const { w, h } = size();
            const s0 = st.scale, x0 = st.px, y0 = st.py;
            const s1 = Math.min(s0 * (zk || 1.7), st.maxScale * 1.3);
            // 推到底時圖要蓋滿舞台：目標點太靠邊就不硬放正中間，停在圖的邊上（不然會露出圖外面那條底色）
            const clampTo = (v, span, full) => (span >= full ? Math.min(0, Math.max(full - span, v)) : (full - span) / 2);
            const x1 = clampTo(w / 2 - rx * W * s1, W * s1, w), y1 = clampTo(h / 2 - ry * H * s1, H * s1, h);
            const ms = (sec || 0.55) * 1000, t0 = performance.now();
            const r = stage.getBoundingClientRect();
            flyPlan = { s0, x0, y0, s1, x1, y1, t0, ms, left: r.left, top: r.top, frames: 0 };
            return new Promise((done) => {
                flyEnd = done;
                const step = (now) => {
                    flyRaf = 0;
                    if (!st.alive) { stopFly(); return; }
                    const q = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - q, 3);
                    st.scale = s0 + (s1 - s0) * e;
                    st.px = x0 + (x1 - x0) * e;
                    st.py = y0 + (y1 - y0) * e;
                    paint();
                    if (flyPlan) flyPlan.frames++;
                    if (q < 1) flyRaf = requestAnimationFrame(step); else { flyEnd = null; done(); }
                };
                flyRaf = requestAnimationFrame(step);
            });
        }
        // 舞台位置量一次記著（每次 pointermove 都量會逼瀏覽器在事件裡先把上一格的樣式算完）；按下去、滾輪停過半秒、窗變大小才重量
        let rect = null, rectAt = 0;
        function local(e, fresh) {
            const now = performance.now();
            if (fresh || !rect || now - rectAt > 500) rect = stage.getBoundingClientRect();
            rectAt = now;
            return { x: e.clientX - rect.left, y: e.clientY - rect.top };
        }
        function resetGesture() {
            const a = [...pointers.values()];
            gesture = a.length >= 2
                ? { dist: Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y), mid: { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 } }
                : null;
        }

        const onDown = (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            if (e.target.closest(pinSel)) return;
            st.auto = false;
            stopFly();
            pointers.set(e.pointerId, local(e, true));
            try { stage.setPointerCapture(e.pointerId); } catch (err) {}
            stage.classList.add('dragging');
            resetGesture();
        };
        const onMove = (e) => {
            if (!pointers.has(e.pointerId)) return;
            const p = local(e), old = pointers.get(e.pointerId);
            pointers.set(e.pointerId, p);
            if (pointers.size >= 2 && gesture) {
                const a = [...pointers.values()];
                const dist = Math.hypot(a[1].x - a[0].x, a[1].y - a[0].y);
                const mid = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
                if (gesture.dist > 0) zoomAt(dist / gesture.dist, mid.x, mid.y);
                st.px += mid.x - gesture.mid.x;
                st.py += mid.y - gesture.mid.y;
                gesture = { dist, mid };
                constrain(); paint();
                return;
            }
            st.px += p.x - old.x; st.py += p.y - old.y;
            constrain(); paint();
        };
        const onUp = (e) => {
            pointers.delete(e.pointerId);
            resetGesture();
            if (!pointers.size) stage.classList.remove('dragging');
        };
        const onWheel = (e) => {
            e.preventDefault();
            st.auto = false;
            stopFly();
            const p = local(e);
            zoomAt(Math.exp(-clamp(e.deltaY, -180, 180) * 0.0015), p.x, p.y);
        };
        const onDbl = (e) => {
            if (e.target.closest(pinSel)) return;
            st.auto = false;
            const p = local(e);
            zoomAt(st.scale < st.minScale * 2 ? 2 : st.minScale / st.scale, p.x, p.y);
        };
        stage.addEventListener('pointerdown', onDown);
        stage.addEventListener('pointermove', onMove);
        stage.addEventListener('pointerup', onUp);
        stage.addEventListener('pointercancel', onUp);
        stage.addEventListener('wheel', onWheel, { passive: false });
        stage.addEventListener('dblclick', onDbl);

        let ro = null;
        if (win.ResizeObserver) { ro = new win.ResizeObserver(() => { rect = null; if (!st.alive) return; if (flyRaf) return; if (st.auto) { fit(); return; } constrain(); paint(); }); ro.observe(stage); }

        function destroy() {
            if (!st.alive) return;
            st.alive = false;
            if (st.frame) cancelAnimationFrame(st.frame);
            clearTimeout(settleT);
            stopFly();
            stage.removeEventListener('pointerdown', onDown);
            stage.removeEventListener('pointermove', onMove);
            stage.removeEventListener('pointerup', onUp);
            stage.removeEventListener('pointercancel', onUp);
            stage.removeEventListener('wheel', onWheel);
            stage.removeEventListener('dblclick', onDbl);
            if (ro) { try { ro.disconnect(); } catch (err) {} }
            stage.classList.remove('dragging');
        }
        return { st, fit, zoomAt, center, fly, flyOut, stopFly, plan, paint, setPins(p) { pins = p || []; paint(); }, destroy };
    }

    win.AUREALIS_MAP_IMAGE = { has, pinsOf, mount, destroyActive, activeHandle, pickTime, imageUrl, attach, cloudWipe, wipeSkip, stageReady, fxOff, TIME_LABELS, BASE };
    if (win !== window) window.AUREALIS_MAP_IMAGE = win.AUREALIS_MAP_IMAGE;
    console.log('[PhoneOS] 載入奧瑞亞圖片地圖 (map_image V1.0)');
})();
