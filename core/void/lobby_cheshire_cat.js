// 柴郡在 404 外面的樣子（「大肥貓」）：地上撕開一道黑綠裂縫，裂縫裡一團黑浮出貓臉、上面兩隻尖耳朵、底下兩隻圓腳掌。
//   畫法來源：參考資料/COVER_LAB.html「D 柴郡破圖」（那個小樣不動，照舊能看）。這支有兩種畫法：
//   - mode 'cover'＝coverD 原樣照抄（遮畫面用：橫長的裂縫蓋住一塊，之後打馬賽克那種用途接它）。只改兩處接法：
//       T_OFF／T_GONE 從常數改成變數（叫 close() 才開始收）、laughAt 的起點改成 LAUGH0；尾巴和像素愛心照原檔，預設開。
//       撕開前錯位的那幾條原本拿小樣的房間圖，這裡拿畫布底下那塊（mount 時抓一次）。
//   - mode 'talk'（預設）＝講話用：drawTalk。零件照原檔（裂縫鋸齒邊、裂縫裡的點陣／往下掉的字／掃描線／404、綠色發光邊、噴碎片、
//       三角耳朵、綠眼＋黑直瞳、咧嘴一排牙、張嘴露黑、抖臉瞇眼 ^ ^、兩隻圓腳掌＋腳趾線），為了講話改的地方：
//       ① 形狀：橫的橢圓一團（原檔是兩頭尖的橫縫、要蓋住整張床；這裡兩邊收圓、比較小）；耳朵只描綠邊、畫在那團裡面跟臉一起浮，不冒出頂；
//       ② 錯位染綠只在那團周圍一小圈，大廳其他地方不動；
//       ③ 嘴：talk(true) 時一開一合（借原檔笑的張嘴，幅度小、快）；talk(false) 停住；
//       ④ 笑：不再一陣一陣循環，laugh() 才大笑一下（原檔那一陣：抖臉、瞇眼、嘴張大、耳朵抖、腳輪流踢）；
//       ⑤ 眼睛：瞳孔看向 look 給的方向（主角那邊），笑的時候才瞇；
//       ⑥ 尾巴走原檔 ④ 的曲線、從那一團右後方伸出來往上翹，大笑時甩快一點；畫成一條條垂直的細線（條碼那樣、不規則、有斷有閃），
//         尾端捲勾只剩散開的點和小方塊；沒有愛心。
//   只開一張 canvas、一條 rAF；close() 收完或 destroy() 就停 rAF、拆節點。演出動畫關掉＝不演撕開，畫一張開著的靜止圖，收掉直接拆。
//   誰叫：core/void/lobby_intro.js 新玩家開場（大廳世界門底座前那段）。
(function () {
    'use strict';
    const win = window.parent || window;
    const doc = win.document || document;

    const W = 360, H = 240;
    const T_IN = 1.0, T_ON = 1.5;
    const BIG = 1e6;
    let T_OFF = BIG, T_GONE = BIG, LAUGH0 = T_ON + .5;
    const R = { x: 92, y: 84, w: 210, h: 110 };
    const RC = { x: R.x + R.w / 2, y: R.y + R.h / 2 };
    const OPT = { tail: true, hearts: true };   // cover 模式照原檔都畫

    const c01 = x => Math.max(0, Math.min(1, x));
    const seg = (t, a, b) => c01((t - a) / (b - a));
    const ease = x => { x = c01(x); return x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; };
    const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
    const lerp = (a, b, k) => a + (b - a) * k;

    // ── 以下照 COVER_LAB.html「D 柴郡破圖」 ──
    const G = '#8be33a', G2 = '#5fae1f', DK = '#0b120b', VOID = '#040904';
    function tearEdge(hgt, side) {   // 裂縫上緣或下緣：兩端收成尖、中間鋸齒
        const pts = [], x0 = R.x - 18, x1 = R.x + R.w + 18, n = 34;
        for (let i = 0; i <= n; i++) {
            const u = i / n, x = lerp(x0, x1, u), taper = Math.pow(Math.sin(Math.PI * u), .55);
            const jag = (hash(i * 3 + (side > 0 ? 7 : 1)) - .5) * 14 + (i % 2 ? 5 : -3);
            pts.push([x, RC.y + 2 + side * (hgt * taper + jag * taper * Math.min(1, hgt / 30))]);
        }
        return pts;
    }
    function tearPath(g, hgt) {
        const top = tearEdge(hgt, -1), bot = tearEdge(hgt, 1).reverse();
        g.beginPath(); top.concat(bot).forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath();
    }
    function pixHeart(g, x, y, s, a) {   // 像素愛心（綠）
        const M = ['01010', '11111', '11111', '01110', '00100'];
        g.save(); g.globalAlpha = a; g.fillStyle = G;
        M.forEach((row, j) => [...row].forEach((c, i) => { if (c === '1') g.fillRect(x + (i - 2.5) * s, y + (j - 2.5) * s, s, s); }));
        g.restore();
    }
    const TAIL = { b: [RC.x + 74, RC.y + 30], c1: [RC.x + 146, R.y - 48], c2: [RC.x - 16, R.y - 70], e: [RC.x - 50, R.y - 20] };
    const CUT = .78;
    function bez(s) {
        const u = 1 - s, P = TAIL;
        return [u * u * u * P.b[0] + 3 * u * u * s * P.c1[0] + 3 * u * s * s * P.c2[0] + s * s * s * P.e[0],
                u * u * u * P.b[1] + 3 * u * u * s * P.c1[1] + 3 * u * s * s * P.c2[1] + s * s * s * P.e[1]];
    }
    const END = bez(1), PRE = bez(.98), DIR = Math.atan2(END[1] - PRE[1], END[0] - PRE[0]), CR = 15;
    function tailAt(s) {
        if (s <= CUT) return bez(s / CUT);
        const k = (s - CUT) / (1 - CUT), a0 = DIR - Math.PI / 2;
        const cx = END[0] + Math.cos(DIR - Math.PI / 2) * -CR, cy = END[1] + Math.sin(DIR - Math.PI / 2) * -CR;
        const a = a0 + Math.PI + k * Math.PI * 1.15 * -1;
        return [cx + Math.cos(a) * CR * (1 - k * .25), cy + Math.sin(a) * CR * (1 - k * .25)];
    }
    function laughAt(t) {   // 嘲笑一陣一陣（0～1）：1.5 秒一輪、前六成在笑；走的時候最後再笑一大下
        const lt = t - LAUGH0, ph = lt > 0 ? (lt % 1.5) / 1.5 : 1;
        let lk = ph < .62 ? Math.pow(Math.sin(Math.PI * ph / .62), .7) : 0;
        if (t > T_GONE - .2) lk = Math.max(lk, Math.sin(Math.PI * seg(t, T_GONE - .2, T_GONE + .5)));
        return lk;
    }
    function coverD(g, off, t) {
        const pin = ease(seg(t, T_IN, T_ON)), pout = ease(seg(t, T_OFF, T_GONE));
        // ① 撕開前：畫面一條條錯位、染綠
        const gl = seg(t, T_IN - .35, T_IN) * (1 - seg(t, T_IN + .15, T_IN + .35)) + (seg(t, T_GONE - .2, T_GONE) * (1 - seg(t, T_GONE, T_GONE + .2)));
        if (gl > 0) {
            const f = Math.floor(t * 20);
            for (let j = 0; j < 7; j++) {
                if (hash(f * 13 + j) > .7) continue;
                const sy = R.y - 10 + hash(j * 5 + f) * (R.h + 20), sh = 4 + hash(j + f * 3) * 10, dx = (hash(f + j * 9) - .5) * 30 * gl;
                g.drawImage(off, R.x - 20, sy, R.w + 40, sh, R.x - 20 + dx, sy, R.w + 40, sh);
                g.fillStyle = 'rgba(139,227,58,' + (.25 * gl) + ')'; g.fillRect(R.x - 20 + dx, sy, R.w + 40, sh);
            }
        }
        const hgt = 66 * pin * (1 - pout);
        g.save(); g.translate(RC.x, RC.y); g.rotate(-.12); g.translate(-RC.x, -RC.y);   // 裂縫斜一點
        if (hgt > 8) {
            // 🐾 小腳腳：黑團底下探出兩隻圓腳掌＋兩條腳趾線；平常輕輕踏、笑的時候兩隻輪流踢
            const lk0 = laughAt(t), grow2 = c01((hgt - 8) / 30);
            [[.37, 0], [.64, Math.PI]].forEach(([u, phs]) => {
                const x = lerp(R.x - 18, R.x + R.w + 18, u), taper = Math.pow(Math.sin(Math.PI * u), .55);
                const kick = Math.max(0, Math.sin(t * 9 + phs)) * (1.2 + 4 * lk0);
                const yb = RC.y + 2 + hgt * taper + 2 + 14 * grow2 - kick;
                g.fillStyle = '#020402'; g.strokeStyle = G; g.lineWidth = 1.6;
                g.beginPath(); g.ellipse(x, yb, 10, 11, 0, 0, Math.PI * 2); g.fill(); g.stroke();
                g.lineCap = 'round'; g.lineWidth = 1.3;
                [-3.5, 3.5].forEach(dx => { g.beginPath(); g.moveTo(x + dx, yb + 5); g.lineTo(x + dx, yb + 9.5); g.stroke(); });
            });
        }
        if (hgt > .5) {
            // ② 裂縫裡：404 的黑綠空間（點陣、往下掉的字、掃描線）
            g.save(); tearPath(g, hgt); g.clip();
            g.fillStyle = VOID; g.fillRect(R.x - 20, RC.y - 90, R.w + 40, 184);
            g.fillStyle = 'rgba(139,227,58,.16)';
            for (let x = R.x - 18; x < R.x + R.w + 18; x += 6) for (let y = RC.y - 80; y < RC.y + 84; y += 6) g.fillRect(x, y, 1.2, 1.2);
            for (let k = 0; k < 9; k++) {
                const cx = R.x + 10 + k * 23 + hash(k) * 8, sp = 24 + hash(k + 3) * 30;
                for (let m = 0; m < 6; m++) { const y = RC.y - 80 + ((t * sp + m * 26 + hash(k * 7) * 90) % 170); g.fillStyle = 'rgba(139,227,58,' + (.15 + .5 * (m === 5)) + ')'; g.fillRect(cx, y, 3, 5); }
            }
            g.fillStyle = 'rgba(139,227,58,.10)'; g.fillRect(R.x - 20, RC.y - 80 + (t * 70) % 160, R.w + 40, 3);
            g.font = '700 22px ui-monospace,Consolas,monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
            g.fillStyle = 'rgba(139,227,58,.22)'; g.fillText('404', RC.x + 58 + (Math.floor(t * 6) % 2), RC.y + 20);
            g.restore();
            // 裂縫邊：螢光綠鋸齒線＋發光
            g.save(); g.shadowColor = G; g.shadowBlur = 8; g.strokeStyle = G; g.lineWidth = 2; tearPath(g, hgt); g.stroke(); g.restore();
        }
        // ③ 撕開、合起來時往外噴的碎片
        const burst = Math.max(seg(t, T_IN, T_ON) * (1 - seg(t, T_ON, T_ON + .5)), seg(t, T_OFF, T_GONE) * (1 - seg(t, T_GONE, T_GONE + .3)));
        if (burst > 0) {
            for (let i = 0; i < 46; i++) {
                const u = hash(i), side = hash(i + 50) < .5 ? -1 : 1, d = (6 + hash(i + 9) * 40) * burst;
                const x = lerp(R.x - 10, R.x + R.w + 10, u) + (hash(i + 3) - .5) * 20 * burst;
                const y = RC.y + side * (hgt * Math.pow(Math.sin(Math.PI * u), .55) + d);
                g.fillStyle = hash(i + 21) < .7 ? G : DK; g.globalAlpha = Math.min(1, burst * 1.6);
                g.fillRect(x, y, 2 + hash(i + 2) * 7, 2 + hash(i + 4) * 3);
            }
            g.globalAlpha = 1;
        }
        g.restore();
        // ④ 尾巴：裂縫開好才甩出來，裂縫要合之前先收回去（這個型態預設不畫，OPT.tail）
        const grow = ease(seg(t, T_ON - .15, T_ON + .45)) * (1 - ease(seg(t, T_OFF - .45, T_OFF + .05)));
        if (OPT.tail && grow > 0) {
            const sw = Math.sin(t * 2.6) * .07 * seg(t, T_ON + .3, T_ON + .8), N = 160, n = Math.max(2, Math.floor(N * grow));
            const rad = s => s < .85 ? lerp(13, 10, s / .85) : lerp(10, 12.5, (s - .85) / .15);
            g.save(); g.translate(TAIL.b[0], TAIL.b[1]); g.rotate(sw); g.translate(-TAIL.b[0], -TAIL.b[1]);
            for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
                const s = i / N, [x, y] = tailAt(s), r = rad(s), fuzz = (hash(i * 1.7) - .5) * 3.2;
                if (pass === 0) { g.fillStyle = '#020402'; g.beginPath(); g.arc(x, y + 1.5, r + 2.2 + fuzz, 0, Math.PI * 2); g.fill(); }
                else { g.fillStyle = Math.floor(s * 24) % 2 ? G : DK; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
            }
            if (n >= N - 1) {
                const [tx, ty] = tailAt(1), [px, py] = tailAt(.97), an = Math.atan2(ty - py, tx - px), wag = Math.sin(t * 5) * 1.2;
                for (let j = 0; j < 9; j++) {
                    const sp = (j - 4) * .22, L2 = 9 + hash(j + 40) * 6;
                    g.strokeStyle = j % 3 ? '#020402' : G2; g.lineWidth = 3.2; g.lineCap = 'round';
                    g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + Math.cos(an + sp) * L2 + wag, ty + Math.sin(an + sp) * L2); g.stroke();
                }
            }
            g.restore();
        }
        // ⑤ 綠色貓眼和笑容：在裂縫裡浮出來，裂縫合起來後多留一下才淡掉
        //    嘲笑：一陣一陣地笑——整張臉上下抖、眼睛瞇成 ^ ^、嘴咧更開露出黑黑的嘴裡、臉歪一邊、耳朵跟著抖；笑完停一下裝沒事
        const ga = seg(t, T_ON + .2, T_ON + .6) * (1 - seg(t, T_GONE + .1, T_GONE + .6));
        if (ga > 0) {
            const lk = laughAt(t);
            const shake = Math.sin(t * 40) * 2.4 * lk;
            const gx = RC.x - 6, gy = RC.y - 4 + Math.sin(t * 2.4) * 2 + shake;
            g.save(); g.globalAlpha = ga;
            g.translate(gx, gy); g.rotate(Math.sin(t * 2.1) * .05 + lk * .07); g.translate(-gx, -gy);
            [[-1], [1]].forEach(([sx]) => {   // 貓耳朵：黑三角＋綠邊，笑的時候往外抖
                const tw = sx * lk * 3 * Math.sin(t * 30);
                g.fillStyle = '#020402'; g.strokeStyle = G; g.lineWidth = 1.6;
                g.beginPath(); g.moveTo(gx + sx * 34, gy - 22); g.lineTo(gx + sx * 26 + tw, gy - 46 - lk * 3); g.lineTo(gx + sx * 12, gy - 28); g.closePath(); g.fill(); g.stroke();
            });
            if (lk > .3) {   // 眼睛瞇成 ^ ^
                g.strokeStyle = G; g.lineWidth = 2.6; g.lineCap = 'round'; g.shadowColor = G; g.shadowBlur = 6;
                [-15, 15].forEach(ex => { g.beginPath(); g.moveTo(gx + ex - 7, gy - 11); g.quadraticCurveTo(gx + ex, gy - 21 - lk * 2, gx + ex + 7, gy - 11); g.stroke(); });
                g.shadowBlur = 0;
            } else {
                g.shadowColor = G; g.shadowBlur = 6;
                [[-15, -14], [15, -14]].forEach(e => { g.fillStyle = G; g.beginPath(); g.ellipse(gx + e[0], gy + e[1], 7, 5, 0, 0, Math.PI * 2); g.fill(); });
                g.shadowBlur = 0; g.fillStyle = '#020402'; [[-15, -14], [15, -14]].forEach(e => g.fillRect(gx + e[0] - 1, gy + e[1] - 4.5, 2, 9));
            }
            // 嘴：平常是咧開的一排牙；笑的時候更寬、往下張開，中間露出黑黑的嘴裡
            const MW = 28 + 12 * lk, MD = 20 + 15 * lk, MU = 7 - 7 * lk, my = gy - 1 - lk * 3;
            const mouth = () => { g.beginPath(); g.moveTo(gx - MW, my); g.quadraticCurveTo(gx, my + MD, gx + MW, my); g.quadraticCurveTo(gx, my + MU, gx - MW, my); };
            g.fillStyle = '#e9ffd6'; g.strokeStyle = G; g.lineWidth = 1.6; mouth(); g.fill(); g.stroke();
            if (lk > .05) {
                g.save(); mouth(); g.clip();
                g.globalAlpha = ga * Math.min(1, lk * 1.6); g.fillStyle = '#020402';
                g.beginPath(); g.moveTo(gx - MW * .78, my + 4); g.quadraticCurveTo(gx, my + MD - 5, gx + MW * .78, my + 4); g.quadraticCurveTo(gx, my + MU + 6, gx - MW * .78, my + 4); g.fill();
                g.restore();
            }
            g.lineWidth = 1; g.strokeStyle = '#0b120b';
            for (let i = -3; i <= 3; i++) { const x = gx + i * (MW / 4.3), y0 = my + MU * .5 + 2 - Math.abs(i) * .6; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + 5 + (1 - lk) * 2); g.stroke(); }
            g.restore();
        }
        // 綠色像素愛心從裂縫上緣飄出來（這個型態預設不畫，OPT.hearts）
        if (OPT.hearts && pin >= 1 && pout <= 0) {
            const gap = .35, life = 1.4;
            for (let k = Math.floor((t - life - T_ON) / gap); k * gap + T_ON <= t; k++) {
                const born = T_ON + k * gap, age = t - born; if (age < 0 || age > life || born > T_OFF) continue;
                const u = age / life, x = RC.x - 70 + hash(k) * 140 + Math.sin(age * 4 + k) * 5, y = RC.y - 50 - u * 50;
                pixHeart(g, x, y, 1.6 + hash(k + 2), u < .2 ? u / .2 : 1 - (u - .2) / .8);
            }
        }
    }
    // ── 照抄到這裡 ──

    // ── 講話用（mode 'talk'）：畫布 240×300，那一團中心 BC、半寬 BW、最高半高 BH ──
    const TW = 280, TH = 300, BC = { x: 120, y: 172 }, BW = 82, BH = 52;   // 橫的橢圓身；右邊多留給尾巴
    // 尾巴：沿原檔 ④ 那條曲線排一條條跟尾巴垂直的細線（像條碼），粗細、間距不規則、中間有空；越往尾端越疏，捲勾那段只剩點和小方塊
    const TT = { b: [BC.x + BW - 16, BC.y + 30], c1: [BC.x + BW + 50, BC.y + 46], c2: [BC.x + BW + 62, BC.y - 14], e: [BC.x + BW + 34, BC.y - 46] };
    function tBez(s2) {
        const u = 1 - s2, P = TT;
        return [u * u * u * P.b[0] + 3 * u * u * s2 * P.c1[0] + 3 * u * s2 * s2 * P.c2[0] + s2 * s2 * s2 * P.e[0],
                u * u * u * P.b[1] + 3 * u * u * s2 * P.c1[1] + 3 * u * s2 * s2 * P.c2[1] + s2 * s2 * s2 * P.e[1]];
    }
    const T_END = tBez(1), T_PRE = tBez(.98), T_DIR = Math.atan2(T_END[1] - T_PRE[1], T_END[0] - T_PRE[0]), T_CR = 10;
    function tTailAt(s2) {   // 原檔 tailAt：前 78% 走曲線，最後捲成勾
        if (s2 <= CUT) return tBez(s2 / CUT);
        const k = (s2 - CUT) / (1 - CUT), a0 = T_DIR - Math.PI / 2;
        const cx = T_END[0] + Math.cos(T_DIR - Math.PI / 2) * -T_CR, cy = T_END[1] + Math.sin(T_DIR - Math.PI / 2) * -T_CR;
        const a = a0 + Math.PI + k * Math.PI * 1.15 * -1;
        return [cx + Math.cos(a) * T_CR * (1 - k * .25), cy + Math.sin(a) * T_CR * (1 - k * .25)];
    }
    // 每條線的長相先算好（照 hash 固定，每次打開一樣）：s＝沿尾巴哪裡、w 粗細、len 長短倍率、br 中間斷開、fl 會閃、dk 黑線、off 斷開那半截錯開多少
    const T_BARS = (() => {
        const a = []; let s2 = .03, i = 0;
        while (s2 < CUT * .98) {
            const k = s2 / CUT;
            a.push({ s: s2, i, w: lerp(2.4, .9, k) * (.55 + hash(i * 3.1) * .9), len: lerp(1.1, .65, k) * (.7 + hash(i * 5.7) * .6),
                br: hash(i * 7.3) < .2, fl: hash(i * 9.1) < .15, dk: hash(i * 2.3) < .26, off: (hash(i * 4.4) - .5) * 5 });
            s2 += lerp(.013, .05, Math.pow(k, 1.3)) * (.55 + hash(i * 1.9) * 1.1); i++;
        }
        return a;
    })();
    const T_SPECKS = Array.from({ length: 11 }, (_, j) => ({ s: CUT + (j + .3 + hash(j * 6.1) * .5) / 11 * (1 - CUT), i: j,
        sq: hash(j * 3.7) < .55, r: 1.2 + hash(j * 8.3) * 1.6, d: (hash(j * 2.9) - .5) * 9 }));
    function tTail(g, t, lk) {
        const grow = ease(seg(t, T_ON - .15, T_ON + .45)) * (1 - ease(seg(t, T_OFF - .45, T_OFF + .05)));
        if (grow <= 0) return;
        const sw = (Math.sin(t * 2.6) * .07 + lk * .12 * Math.sin(t * 14)) * seg(t, T_ON + .3, T_ON + .8);
        const rad = s2 => s2 < .85 ? lerp(9, 7, s2 / .85) : lerp(7, 9, (s2 - .85) / .15);
        const f = Math.floor(t * 14);
        const frame = s2 => { const [x, y] = tTailAt(s2), [x2, y2] = tTailAt(Math.min(1, s2 + .006)), a = Math.atan2(y2 - y, x2 - x); return [x, y, Math.cos(a), Math.sin(a)]; };
        g.save(); g.translate(TT.b[0], TT.b[1]); g.rotate(sw); g.translate(-TT.b[0], -TT.b[1]);
        g.lineCap = 'butt';
        T_BARS.forEach(b => {
            if (b.s > grow) return;
            if (b.fl && hash(f * 13 + b.i * 7) < .45) return;   // 閃的那幾條：一陣有一陣沒有
            const [x, y, tx, ty] = frame(b.s), nx = -ty, ny = tx, half = rad(b.s) * b.len;
            const jit = (lk * Math.sin(t * 20 + b.i) * 1.6) + (b.fl ? (hash(f + b.i) - .5) * 1.4 : 0);
            const cx = x + tx * jit, cy = y + ty * jit;
            g.strokeStyle = b.dk ? '#020402' : (hash(b.i * 1.3) < .6 ? G : G2); g.lineWidth = b.w;
            g.shadowColor = G; g.shadowBlur = b.dk ? 0 : 3;
            g.beginPath();
            if (b.br) {   // 斷成兩截，外面那截沿尾巴錯開一點
                const gap = half * (.15 + hash(b.i * 5.1) * .25);
                g.moveTo(cx - nx * half, cy - ny * half); g.lineTo(cx - nx * gap, cy - ny * gap);
                g.moveTo(cx + tx * b.off + nx * gap * .6, cy + ty * b.off + ny * gap * .6); g.lineTo(cx + tx * b.off + nx * half, cy + ty * b.off + ny * half);
            } else { g.moveTo(cx - nx * half, cy - ny * half); g.lineTo(cx + nx * half, cy + ny * half); }
            g.stroke();
        });
        g.shadowBlur = 0;
        T_SPECKS.forEach(p => {   // 捲勾那段：散掉的點和小方塊
            if (p.s > grow || hash(f * 7 + p.i * 11) < .12) return;
            const [x, y, tx, ty] = frame(p.s), px = x - ty * p.d, py = y + tx * p.d;
            g.fillStyle = hash(p.i * 4.9) < .3 ? '#020402' : G;
            if (p.sq) g.fillRect(px - p.r, py - p.r, p.r * 2, p.r * 2);
            else { g.beginPath(); g.arc(px, py, p.r, 0, Math.PI * 2); g.fill(); }
        });
        g.restore();
    }
    const TALK = { talking: false, laugh0: -1, look: [0, 1] };
    const tTaper = u => Math.pow(Math.sin(Math.PI * u), .35);   // 原檔 .55 是兩頭尖的橫縫；.35 兩邊比較圓
    function tEdge(hgt, side) {   // 原檔 tearEdge 的鋸齒，換成直立那團的範圍
        const pts = [], x0 = BC.x - BW, x1 = BC.x + BW, n = 30;
        for (let i = 0; i <= n; i++) {
            const u = i / n, x = lerp(x0, x1, u), taper = tTaper(u);
            const jag = (hash(i * 3 + (side > 0 ? 7 : 1)) - .5) * 10 + (i % 2 ? 4 : -2);
            pts.push([x, BC.y + side * (hgt * taper + jag * taper * Math.min(1, hgt / 30))]);
        }
        return pts;
    }
    function tPath(g, hgt) {
        const top = tEdge(hgt, -1), bot = tEdge(hgt, 1).reverse();
        g.beginPath(); top.concat(bot).forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath();
    }
    // 大笑一下：原檔 laughAt 的一陣（1.5 秒那一輪的前六成），只演一次；收的時候最後再笑一大下照原檔
    function tLaugh(t) {
        let lk = 0;
        if (TALK.laugh0 >= 0) { const ph = (t - TALK.laugh0) / 1.5; if (ph >= 0 && ph < .62) lk = Math.pow(Math.sin(Math.PI * ph / .62), .7); }
        if (t > T_GONE - .2) lk = Math.max(lk, Math.sin(Math.PI * seg(t, T_GONE - .2, T_GONE + .5)));
        return lk;
    }
    function drawTalk(g, off, t) {
        const pin = ease(seg(t, T_IN, T_ON)), pout = ease(seg(t, T_OFF, T_GONE));
        // ① 撕開前錯位染綠：只在那一團周圍一小圈
        const gl = seg(t, T_IN - .35, T_IN) * (1 - seg(t, T_IN + .15, T_IN + .35)) + (seg(t, T_GONE - .2, T_GONE) * (1 - seg(t, T_GONE, T_GONE + .2)));
        if (gl > 0) {
            const f = Math.floor(t * 20), gx0 = BC.x - BW - 14, gw = BW * 2 + 28;
            for (let j = 0; j < 6; j++) {
                if (hash(f * 13 + j) > .7) continue;
                const sy = BC.y - 34 + hash(j * 5 + f) * 68, sh = 3 + hash(j + f * 3) * 8, dx = (hash(f + j * 9) - .5) * 22 * gl;
                g.drawImage(off, gx0, sy, gw, sh, gx0 + dx, sy, gw, sh);
                g.fillStyle = 'rgba(139,227,58,' + (.25 * gl) + ')'; g.fillRect(gx0 + dx, sy, gw, sh);
            }
        }
        const hgt = BH * pin * (1 - pout), lk = tLaugh(t);
        tTail(g, t, lk);   // 尾巴畫在那一團後面：從團的右後方伸出來
        if (hgt > 8) {
            // 🐾 兩隻圓腳掌（原檔）：講話時輕輕踏、大笑時輪流踢
            const grow2 = c01((hgt - 8) / 30);
            [[.36, 0], [.64, Math.PI]].forEach(([u, phs]) => {
                const x = lerp(BC.x - BW, BC.x + BW, u);
                const kick = Math.max(0, Math.sin(t * 9 + phs)) * ((TALK.talking ? 1.2 : .5) + 4 * lk);
                const yb = BC.y + hgt * tTaper(u) + 2 + 12 * grow2 - kick;
                g.fillStyle = '#020402'; g.strokeStyle = G; g.lineWidth = 1.6;
                g.beginPath(); g.ellipse(x, yb, 10, 11, 0, 0, Math.PI * 2); g.fill(); g.stroke();
                g.lineCap = 'round'; g.lineWidth = 1.3;
                [-3.5, 3.5].forEach(dx => { g.beginPath(); g.moveTo(x + dx, yb + 5); g.lineTo(x + dx, yb + 9.5); g.stroke(); });
            });
        }
        const ga = seg(t, T_ON + .2, T_ON + .6) * (1 - seg(t, T_GONE + .1, T_GONE + .6));
        if (hgt > .5) {
            // ② 裂縫裡：404 的黑綠空間（點陣、往下掉的字、掃描線），照原檔
            g.save(); tPath(g, hgt); g.clip();
            g.fillStyle = VOID; g.fillRect(BC.x - BW - 4, BC.y - BH - 4, BW * 2 + 8, BH * 2 + 8);
            g.fillStyle = 'rgba(139,227,58,.16)';
            for (let x = BC.x - BW; x < BC.x + BW; x += 6) for (let y = BC.y - BH; y < BC.y + BH; y += 6) g.fillRect(x, y, 1.2, 1.2);
            for (let k = 0; k < 7; k++) {
                const cx = BC.x - BW + 10 + k * 23 + hash(k) * 8, sp = 24 + hash(k + 3) * 30;
                for (let m = 0; m < 6; m++) { const y = BC.y - BH + ((t * sp + m * 26 + hash(k * 7) * 90) % (BH * 2)); g.fillStyle = 'rgba(139,227,58,' + (.15 + .5 * (m === 5)) + ')'; g.fillRect(cx, y, 3, 5); }
            }
            g.fillStyle = 'rgba(139,227,58,.10)'; g.fillRect(BC.x - BW, BC.y - BH + (t * 70) % (BH * 2), BW * 2, 3);
            g.font = '700 18px ui-monospace,Consolas,monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
            g.fillStyle = 'rgba(139,227,58,.22)'; g.fillText('404', BC.x + 44 + (Math.floor(t * 6) % 2), BC.y + 30);
            g.restore();
            g.save(); g.shadowColor = G; g.shadowBlur = 8; g.strokeStyle = G; g.lineWidth = 2; tPath(g, hgt); g.stroke(); g.restore();
        }
        // ③ 撕開、合起來時往外噴的碎片（照原檔，沿這一團的邊）
        const burst = Math.max(seg(t, T_IN, T_ON) * (1 - seg(t, T_ON, T_ON + .5)), seg(t, T_OFF, T_GONE) * (1 - seg(t, T_GONE, T_GONE + .3)));
        if (burst > 0) {
            for (let i = 0; i < 34; i++) {
                const u = hash(i), side = hash(i + 50) < .5 ? -1 : 1, d = (6 + hash(i + 9) * 30) * burst;
                const x = lerp(BC.x - BW + 4, BC.x + BW - 4, u) + (hash(i + 3) - .5) * 16 * burst;
                const y = BC.y + side * (hgt * tTaper(u) + d);
                g.fillStyle = hash(i + 21) < .7 ? G : DK; g.globalAlpha = Math.min(1, burst * 1.6);
                g.fillRect(x, y, 2 + hash(i + 2) * 6, 2 + hash(i + 4) * 3);
            }
            g.globalAlpha = 1;
        }
        // ④ 臉（原檔的綠眼、咧嘴）：講話時嘴一開一合；大笑時抖臉、瞇眼、嘴張大；平常眼睛看主角那邊
        if (ga > 0) {
            const talk = TALK.talking ? (.5 - .5 * Math.cos(t * 19)) * .42 : 0, mk = Math.max(lk, talk);
            const shake = Math.sin(t * 40) * 2.4 * lk;
            const gx = BC.x, gy = BC.y - 6 + Math.sin(t * 2.4) * 1.5 + shake;   // 臉整組往下放，耳朵才放得進那一團裡
            g.save(); g.globalAlpha = ga;
            g.translate(gx, gy); g.rotate(Math.sin(t * 2.1) * .04 + lk * .07); g.translate(-gx, -gy);
            // 耳朵：原檔 ⑤ 那對三角（同線寬、同綠），只描邊、縮一點，畫在黑團裡、跟眼睛嘴巴一起浮；笑的時候往外抖
            g.strokeStyle = G; g.lineWidth = 1.6; g.lineJoin = 'round'; g.shadowColor = G; g.shadowBlur = 4;
            [-1, 1].forEach(sx => {
                const tw = sx * lk * 3 * Math.sin(t * 30);
                g.beginPath(); g.moveTo(gx + sx * 36, gy - 19); g.lineTo(gx + sx * 29 + tw, gy - 33 - lk * 2); g.lineTo(gx + sx * 16, gy - 25); g.closePath(); g.stroke();
            });
            g.shadowBlur = 0;
            if (lk > .3) {   // 眼睛瞇成 ^ ^
                g.strokeStyle = G; g.lineWidth = 2.6; g.lineCap = 'round'; g.shadowColor = G; g.shadowBlur = 6;
                [-16, 16].forEach(ex => { g.beginPath(); g.moveTo(gx + ex - 7, gy - 11); g.quadraticCurveTo(gx + ex, gy - 21 - lk * 2, gx + ex + 7, gy - 11); g.stroke(); });
                g.shadowBlur = 0;
            } else {
                const lx = TALK.look[0] * 3, ly = TALK.look[1] * 2;
                g.shadowColor = G; g.shadowBlur = 6;
                [[-16, -14], [16, -14]].forEach(e => { g.fillStyle = G; g.beginPath(); g.ellipse(gx + e[0], gy + e[1], 7, 5, 0, 0, Math.PI * 2); g.fill(); });
                g.shadowBlur = 0; g.fillStyle = '#020402'; [[-16, -14], [16, -14]].forEach(e => g.fillRect(gx + e[0] - 1 + lx, gy + e[1] - 4.5 + ly, 2, 9 - Math.abs(ly)));
            }
            const MW = 26 + 12 * mk, MD = 18 + 15 * mk, MU = 6 - 7 * mk, my = gy + 6 - mk * 3;
            const mouth = () => { g.beginPath(); g.moveTo(gx - MW, my); g.quadraticCurveTo(gx, my + MD, gx + MW, my); g.quadraticCurveTo(gx, my + MU, gx - MW, my); };
            g.fillStyle = '#e9ffd6'; g.strokeStyle = G; g.lineWidth = 1.6; mouth(); g.fill(); g.stroke();
            if (mk > .05) {
                g.save(); mouth(); g.clip();
                g.globalAlpha = ga * Math.min(1, mk * 1.6); g.fillStyle = '#020402';
                g.beginPath(); g.moveTo(gx - MW * .78, my + 4); g.quadraticCurveTo(gx, my + MD - 5, gx + MW * .78, my + 4); g.quadraticCurveTo(gx, my + MU + 6, gx - MW * .78, my + 4); g.fill();
                g.restore();
            }
            g.lineWidth = 1; g.strokeStyle = '#0b120b';
            for (let i = -3; i <= 3; i++) { const x = gx + i * (MW / 4.3), y0 = my + MU * .5 + 2 - Math.abs(i) * .6; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + 5 + (1 - mk) * 2); g.stroke(); }
            g.restore();
        }
    }
    // 講話用那一團實際畫到的範圍（畫布座標，頂到腳底；耳朵在團裡面）：給叫的人排位置、測試量
    const TALK_BOX = { l: BC.x - BW, r: BC.x + BW, t: BC.y - BH - 6, b: BC.y + BH + 2 + 12 + 11 };   // 那一團（不含尾巴）：排位置、比底座寬用
    const TALK_FULL = { l: BC.x - BW, r: BC.x + BW + 76, t: BC.y - BH - 10, b: BC.y + BH + 2 + 12 + 11 };   // 連尾巴：量有沒有碰到主角、對話框用

    function fxOff() { try { return localStorage.getItem('aurelia_reveal_fx') === '0' || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }

    let cur = null, frames = 0;   // frames＝畫了幾張（量演出動畫關掉時是不是只畫一張）
    // host：要掛的那層（position 不是 static）；where：{ cx, cy, w }＝畫布中心點（裂縫／那一團的中心）在 host 裡的位置、畫布寬（px）；
    //   under：畫布底下那張圖（大廳地圖 <img>），撕開前錯位那幾條拿它的那一塊；opts：{ mode:'talk'|'cover', look:[dx,dy] 眼睛看的方向, res, z }
    function mount(host, where, under, opts) {
        destroy();
        opts = opts || {};
        const talkMode = opts.mode !== 'cover', CW = talkMode ? TW : W, CH = talkMode ? TH : H, C = talkMode ? BC : RC;
        const w = Math.max(20, where.w), h = w * CH / CW, dpr = Math.min(2, win.devicePixelRatio || 1) * (opts.res > 0 ? opts.res : 1);   // res＝掛在被縮放的那層（舞台）時的放大倍數，畫布照實際顯示大小開
        const cv = doc.createElement('canvas');
        cv.className = 'lcc-cat';
        cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
        cv.style.cssText = 'position:absolute;pointer-events:none;width:' + w + 'px;height:' + h + 'px;left:' + (where.cx - w * C.x / CW) + 'px;top:' + (where.cy - h * C.y / CH) + 'px' + (opts.z != null ? ';z-index:' + opts.z : '');
        host.appendChild(cv);
        const g = cv.getContext('2d');
        g.scale(cv.width / CW, cv.height / CH);
        const off = doc.createElement('canvas'); off.width = CW; off.height = CH;
        try {
            if (under && under.naturalWidth) {
                const a = cv.getBoundingClientRect(), b = under.getBoundingClientRect(), kx = under.naturalWidth / b.width, ky = under.naturalHeight / b.height;
                off.getContext('2d').drawImage(under, (a.left - b.left) * kx, (a.top - b.top) * ky, a.width * kx, a.height * ky, 0, 0, CW, CH);
            }
        } catch (e) {}
        const still = fxOff();
        T_OFF = BIG; T_GONE = BIG; LAUGH0 = T_ON + .5;
        TALK.talking = false; TALK.laugh0 = -1;
        if (opts.look) { const n = Math.hypot(opts.look[0], opts.look[1]) || 1; TALK.look = [opts.look[0] / n, opts.look[1] / n]; } else TALK.look = [0, 1];
        const paint = talkMode ? drawTalk : coverD;
        const me = { cv, raf: 0, t0: performance.now() - (T_IN - .35) * 1000, closing: null, dead: false };
        const tNow = () => still ? T_ON + .7 : (performance.now() - me.t0) / 1000;
        const draw = (t) => { frames++; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.restore(); g.save(); paint(g, off, t); g.restore(); };
        const frame = () => {
            if (me.dead) return;
            const t = tNow();
            draw(t);
            if (me.closing && t > T_GONE + .65) { destroy(); return; }   // destroy 會順便 resolve close() 那個 Promise
            me.raf = requestAnimationFrame(frame);
        };
        if (still) draw(tNow()); else me.raf = requestAnimationFrame(frame);
        cur = me;
        const box = talkMode ? TALK_BOX : { l: R.x - 18, r: R.x + R.w + 18, t: RC.y - 70, b: RC.y + 95 };
        return {
            // 講話：嘴一開一合（talk(false) 停住）
            talk(on) { if (cur === me && !still) TALK.talking = !!on; },
            look(dx, dy) {
                if (cur !== me || still) return;
                const d = Math.hypot(dx, dy) || 1;
                TALK.look = [dx / d, dy / d];
            },
            // 大笑一下（臉還沒浮出來就等浮出來再笑）；cover 模式＝從這一刻開始一陣一陣笑（原檔）
            laugh() { if (cur !== me || still) return; const t = Math.max(tNow(), T_ON + .5); if (talkMode) TALK.laugh0 = t; else LAUGH0 = t; },
            // 縮回去、裂縫合上、笑容最後淡掉；收完拆掉。回 Promise
            close() {
                if (cur !== me) return Promise.resolve();
                if (still) { destroy(); return Promise.resolve(); }
                if (me.closing) return me.done;
                const t = Math.max(tNow(), T_ON + .6);
                T_OFF = t; T_GONE = t + .5; TALK.talking = false;
                me.done = new Promise(res => { me.closing = res; });
                return me.done;
            },
            destroy: () => { if (cur === me) destroy(); },
            el: cv,
            // 畫到的範圍（px，相對畫布左上）
            box: { left: box.l / CW * w, right: box.r / CW * w, top: box.t / CH * h, bottom: box.b / CH * h },
        };
    }
    function destroy() {
        if (!cur) return;
        const me = cur; cur = null;
        me.dead = true; cancelAnimationFrame(me.raf);
        me.cv.remove();
        if (me.closing) { const f = me.closing; me.closing = null; f(); }
    }

    const API = { mount, destroy, OPT, TALK_BOX, TALK_FULL, TALK_SIZE: [TW, TH], TALK_BC: BC, get active() { return !!cur; }, get frames() { return frames; } };
    win.LobbyCheshireCat = API; window.LobbyCheshireCat = API;
})();
