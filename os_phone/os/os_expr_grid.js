// ----------------------------------------------------------------
// 🎭 GPT 九宮格表情（11-04）
//   角色圖鑑「生表情」：「設置 → 圖片 → 生成分配」的「立繪表情」選了自訂接口（GPT 那種帶圖編輯）時走這條，
//   選 ComfyUI 照舊走 OS_IMAGE_MANAGER.comfyInpaint 一張一張畫。
//   表情：臉裁下來（跟 ComfyUI 那條同一個圈、同一種裁法）排成 3×3，中間那格叫它不准動，一通畫完七個
//         → 找黑線切九格 → 每格拿臉外面（頭髮、耳朵、衣領、背景）跟原圖比，量它挪了多少、放大多少，拉回原位
//         → 臉圈外面那一圈的顏色照原圖對齊 → 只換臉圈裡的顏色，透明度一律照原圖，身體一個點都不碰。
//   空白臉（12-11，選了 Nano 金鑰才走）：先擦掉五官成空白皮膚，表情、講話眨眼都只貼跟空白臉不一樣的點，見下面 makeBlank。
//   動嘴、閉眼：第二通 3×4（直的），每張圖（預設、各表情）一排三格：左＝嘴微張、中＝嘴張開、右＝閉眼；
//         只拿嘴那一小塊、兩隻眼睛那一塊（位置由圖鑑算好給）。一通最多四張圖（11-05 加閉眼前是 4×3、六張）。
//   11-04 參考資料/EXPR_GPT_LAB.js 試過：比 ComfyUI 那條準、沒有色差。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const doc = win.document;

    const LINE = 10;
    const FACE_GRID = { cols: 3, rows: 3, W: 1024, H: 1024 };
    const MOUTH_GRID = { cols: 3, rows: 4, W: 1024, H: 1536 };
    const MOUTH_PER_CALL = MOUTH_GRID.rows;
    const POS9 = ['top left', 'top middle', 'top right', 'middle left', 'center', 'middle right', 'bottom left', 'bottom middle', 'bottom right'];
    // 九格（左到右、上到下）。表情跟圖鑑 EXPR_SET 同七種；GPT 聽句子不聽標籤，所以寫成白話英文。
    //   quiet＝內收（靦腆、冷淡、壓抑的角色：動作小、嘴巴多半閉著）
    //   🚨 只寫臉長什麼樣，不寫「忍住笑／忍住淚」：畫出來常是手摀嘴、手擦淚（11-06 ComfyUI 那條抓到的，圖鑑 EXPR_SET 同一件）
    const FACE_CELLS = [
        { exp: 'Happy',
          normal: 'a gentle, warm smile with the mouth closed and soft, relaxed eyes.',
          quiet: 'a faint, barely visible smile; mouth closed, calm soft eyes.' },
        { exp: 'Laughing',
          normal: 'laughing happily: mouth open in a big smile, eyes squeezed shut into happy curves.',
          quiet: 'a quiet, closed-mouth laugh: eyes squeezed shut into happy curves, a wide smile with the lips together, cheeks lifted.' },
        { exp: 'Shy',
          normal: 'embarrassed: cheeks flushed pink, eyes glancing away to the side, a small wavering mouth.',
          quiet: 'quietly shy: a light blush, gaze lowered and turned aside, mouth closed.' },
        { exp: 'Angry',
          normal: 'angry: brows sharply furrowed, glaring eyes, teeth clenched in a frown.',
          quiet: 'cold anger: a flat, cold stare, brows slightly drawn together, mouth closed in a firm line.' },
        { exp: '_ref' },
        { exp: 'Sad',
          normal: 'sad: brows tilted up in the middle, eyes wet and looking down, mouth turned down.',
          quiet: 'subdued sadness: eyes lowered, a slight frown, mouth closed.' },
        { exp: 'Surprised',
          normal: 'surprised: eyes wide open, eyebrows raised high, mouth open.',
          quiet: 'mildly surprised: eyes slightly widened, eyebrows a little raised, lips slightly parted.' },
        { exp: 'Crying',
          normal: 'crying: tears streaming down both cheeks, brows knotted, mouth open and trembling.',
          quiet: 'quiet tears: eyes glistening and wet, brows drawn up in the middle, a single tear on one cheek, mouth pressed closed.' },
        // 右下這格不用（嘴另外一通做），字照 LAB 她試成功那份原樣留著：整段提示詞跟她看過的一字不差
        { exp: '_talk',
          normal: 'exactly the same face as the center panel, but with the mouth slightly open as if in the middle of saying a word. Nothing else changes.',
          quiet: 'exactly the same face as the center panel, but with the mouth slightly open as if in the middle of saying a word. Nothing else changes.' },
    ];
    // 11-06 加：眼睛顏色、臉上戴的畫的（眼鏡、眼罩、疤…）也要照留——ComfyUI 那條她那晚眼鏡全被吃、棕眼睛變藍，這條一起說清楚
    const KEEP = 'In every panel keep these exactly as they are: the hair and every strand of the bangs; the head\'s position, size and angle inside the panel, so a face turned to the side stays turned the same way; the eye color; anything worn on or marked on the face, such as glasses, an eyepatch, a mask, scars, moles or makeup; the ears, neck, collar and clothes; the background; the lighting; and the art style, meaning the line weight, the coloring and the shading.';
    const LINES = 'Keep the black lines and the outer black frame exactly where they are. Nothing crosses a line. No hands, text, labels, speech bubbles, symbols or extra people.';
    function facePrompt(style) {
        const lines = FACE_CELLS.map((c, i) => '- ' + POS9[i] + ': ' + (c.exp === '_ref' ? 'leave this panel exactly as it is. It is the reference for all the others.' : (style === 'quiet' ? c.quiet : c.normal)));
        return [
            'This image is a 3 by 3 grid of nine identical close-up crops of one character\'s face, separated by thick black lines. Turn it into an expression sheet of this same character.',
            '',
            KEEP + ' Change only the face itself: eyebrows, eyes, eyelids, mouth and cheeks.',
            LINES,
            'Do not add blush, sweat drops or tears unless a panel asks for them.',
            '',
            'What each panel shows:',
        ].concat(lines).join('\n');
    }
    function mouthPrompt() {
        return [
            'This image is a grid of twelve close-up crops of one character\'s face, three panels across and four rows down, separated by thick black lines. The three panels in a row show the same face.',
            '',
            'In every row, do this:',
            '- Left panel: the character is talking. Open the mouth slightly, as if in the middle of saying a word. If the mouth is already open, open it a little more than it is now.',
            '- Middle panel: the character is talking. Open the mouth wider, as if speaking clearly; clearly wider than the left panel.',
            '- Right panel: the character is blinking. Close both eyes all the way, so the upper eyelids meet the lower ones and only the eyelashes show. Do not open the mouth.',
            '',
            'In the left and middle panels, change only the lips and the inside of the mouth. Keep each face\'s mood by keeping the direction of the mouth corners and the shape of the lips; only change how far the lips and jaw open. Keep the eyes, eyebrows, cheeks and any blush or tears exactly as they are.',
            'In the right panel, change only the eyes and eyelids. Keep the eyebrows, mouth, cheeks and any blush or tears exactly as they are.',
            'Apart from that, the three panels of a row stay identical. ' + KEEP,
            LINES,
        ].join('\n');
    }

    // ---------- 畫布小工具（跟圖鑑同一套） ----------
    function canvasOf(w, h) { const c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
    function loadImg(src) {
        return new Promise((res, rej) => {
            const i = new Image();
            if (/^https?:/i.test(src)) i.crossOrigin = 'anonymous';
            i.onload = () => res(i); i.onerror = () => rej(new Error('圖讀不到'));
            i.src = src;
        });
    }
    function softOval(g, cx, cy, rx, ry, soft, rot) {
        g.save(); g.translate(cx, cy); if (rot) g.rotate(rot); g.scale(1, ry / rx);   // rot＝頭歪時圈跟著轉（圖鑑存的大圈、小圈帶 rot）
        const gr = g.createRadialGradient(0, 0, Math.max(0, rx - soft), 0, 0, rx);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill(); g.restore();
    }
    const sizeOf = (im) => ({ w: im.naturalWidth || im.width, h: im.naturalHeight || im.height });
    // 臉那塊的範圍：正方形＝圖鑑 cropOf（圈的 2.2 倍）；aspect＝格子寬÷高（動嘴那張的格子是橫的），裁的時候照格子的比例
    function cropRect(ring, w, h, aspect) {
        let ch = Math.max(16, Math.min(w, h, Math.round(Math.max(ring.rx, ring.ry) * 2 * 2.2))), cw = ch;
        if (aspect && aspect !== 1) {
            cw = Math.round(ch * aspect);
            if (cw > w) { cw = w; ch = Math.round(w / aspect); }
            if (ch > h) { ch = h; cw = Math.round(h * aspect); }
        }
        const L = Math.round(Math.max(0, Math.min(w - cw, ring.cx - cw / 2))), T = Math.round(Math.max(0, Math.min(h - ch, ring.cy - ch / 2)));
        return { L, T, cw, ch, oval: { cx: (ring.cx - L) / cw, cy: (ring.cy - T) / ch, rx: ring.rx / cw, ry: ring.ry / ch } };
    }
    function cropCanvas(img, rect) {
        const c = canvasOf(rect.cw, rect.ch), g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, rect.cw, rect.ch);   // 去背過的透明處墊白，模型看不懂透明
        g.drawImage(img, rect.L, rect.T, rect.cw, rect.ch, 0, 0, rect.cw, rect.ch);
        return c;
    }
    function cellSize(G) { return { w: Math.floor((G.W - LINE * (G.cols + 1)) / G.cols), h: Math.floor((G.H - LINE * (G.rows + 1)) / G.rows) }; }
    function cellBox(G, i) { const s = cellSize(G), r = Math.floor(i / G.cols), c = i % G.cols; return { x: LINE + c * (s.w + LINE), y: LINE + r * (s.h + LINE), w: s.w, h: s.h }; }
    function makeMother(G, crops) {
        const c = canvasOf(G.W, G.H), g = c.getContext('2d');
        g.fillStyle = '#000'; g.fillRect(0, 0, G.W, G.H);
        g.imageSmoothingQuality = 'high';
        for (let i = 0; i < G.cols * G.rows; i++) { const b = cellBox(G, i), cv = crops[i % crops.length]; g.drawImage(cv, 0, 0, cv.width, cv.height, b.x, b.y, b.w, b.h); }
        return c;
    }

    // ---------- 切格：找黑線 ----------
    //   每條線在預期位置附近找「這一欄（列）幾乎整條都黑」的那一段；黑頭髮只佔每格上半，整條算下來不到一半，不會被當成線。
    //   找不到就照母圖的位置切（下面對齊那步會把挪掉的量回來）
    function findCuts(img, G) {
        const { w, h } = sizeOf(img);
        const c = canvasOf(w, h), g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);
        for (let i = 0; i < w * h; i++) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
        const kx = w / G.W, ky = h / G.H, cs = cellSize(G);
        const darkCol = (x) => { let n = 0, t = 0; for (let y = Math.floor(h * 0.03); y < h * 0.97; y += 2) { t++; if (L[y * w + x] < 60) n++; } return n / t; };
        const darkRow = (y) => { let n = 0, t = 0; for (let x = Math.floor(w * 0.03); x < w * 0.97; x += 2) { t++; if (L[y * w + x] < 60) n++; } return n / t; };
        function find(frac, size, center, k) {
            const win0 = Math.round(size * 0.05), lo = Math.max(0, Math.round(center - win0)), hi = Math.min(size - 1, Math.round(center + win0));
            const runs = []; let a = -1;
            for (let i = lo; i <= hi + 1; i++) {
                const on = i <= hi && frac(i) > 0.85;
                if (on && a < 0) a = i;
                if (!on && a >= 0) { runs.push({ a, b: i - 1 }); a = -1; }
            }
            const ok = runs.filter(r => r.b - r.a + 1 <= size * 0.04);
            ok.sort((p, q) => Math.abs((p.a + p.b) / 2 - center) - Math.abs((q.a + q.b) / 2 - center));
            if (ok.length) return { a: ok[0].a, b: ok[0].b, found: true };
            const half = LINE * k / 2;
            return { a: Math.round(center - half), b: Math.round(center + half - 1), found: false };
        }
        const xs = [], ys = [];
        for (let j = 0; j <= G.cols; j++) xs.push(find(darkCol, w, (j * (cs.w + LINE) + LINE / 2) * kx, kx));
        for (let j = 0; j <= G.rows; j++) ys.push(find(darkRow, h, (j * (cs.h + LINE) + LINE / 2) * ky, ky));
        const cells = [];
        for (let i = 0; i < G.cols * G.rows; i++) {
            const r = Math.floor(i / G.cols), cc = i % G.cols;
            const x0 = xs[cc].b + 1, x1 = xs[cc + 1].a - 1, y0 = ys[r].b + 1, y1 = ys[r + 1].a - 1;   // 兩條線中間＝母圖那一格
            cells.push({ x: x0, y: y0, w: Math.max(8, x1 - x0 + 1), h: Math.max(8, y1 - y0 + 1) });
        }
        return { cells, found: xs.concat(ys).filter(r => r.found).length, total: xs.length + ys.length };
    }

    // ---------- 對齊：每格拿「臉外面」跟原圖比，量它挪了多少、放大多少 ----------
    //   原圖 p 那一點，畫在格子裡的 q = 中心 + s×(p − 中心) + d（都用整格的比例算）
    function grayOf(src, sx, sy, sw, sh, N) {
        const c = canvasOf(N, N), g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.fillStyle = '#fff'; g.fillRect(0, 0, N, N);
        g.drawImage(src, sx, sy, sw, sh, 0, 0, N, N);
        const d = g.getImageData(0, 0, N, N).data, out = new Float32Array(N * N);
        for (let i = 0; i < N * N; i++) out[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
        return out;
    }
    function outsidePts(N, oval) {
        const pts = [];
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            const u = (x + 0.5) / N, v = (y + 0.5) / N;
            if (u < 0.05 || u > 0.95 || v < 0.05 || v > 0.95) continue;
            if (((u - oval.cx) / (oval.rx * 1.15)) ** 2 + ((v - oval.cy) / (oval.ry * 1.15)) ** 2 > 1) pts.push(y * N + x);
        }
        return Int32Array.from(pts);
    }
    function sample(A, N, x, y) {
        if (x < 0 || y < 0 || x > N - 1 || y > N - 1) return -1;
        const x0 = x | 0, y0 = y | 0, x1 = Math.min(N - 1, x0 + 1), y1 = Math.min(N - 1, y0 + 1), fx = x - x0, fy = y - y0;
        return (A[y0 * N + x0] * (1 - fx) + A[y0 * N + x1] * fx) * (1 - fy) + (A[y1 * N + x0] * (1 - fx) + A[y1 * N + x1] * fx) * fy;
    }
    function scorer(R, C, N, pts) {
        const A = new Float32Array(pts.length), B = new Float32Array(pts.length), c = (N - 1) / 2;
        return function (s, dx, dy) {
            let n = 0, sa = 0, sb = 0;
            for (let i = 0; i < pts.length; i++) {
                const p = pts[i], x = p % N, y = (p / N) | 0;
                const b = sample(C, N, c + s * (x - c) + dx, c + s * (y - c) + dy);
                if (b < 0) continue;
                A[n] = R[p]; B[n] = b; sa += R[p]; sb += b; n++;
            }
            if (n < pts.length * 0.6) return 1e9;
            const ma = sa / n, mb = sb / n; let t = 0;
            for (let i = 0; i < n; i++) t += Math.abs((A[i] - ma) - (B[i] - mb));
            return t / n;
        };
    }
    function register(crop, oval, img, box) {
        let N = 64;
        let f = scorer(grayOf(crop, 0, 0, crop.width, crop.height, N), grayOf(img, box.x, box.y, box.w, box.h, N), N, outsidePts(N, oval));
        let best = { e: 1e9, s: 1, dx: 0, dy: 0 };
        for (let s = 0.9; s <= 1.1001; s += 0.02) for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
            const e = f(s, dx, dy); if (e < best.e) best = { e, s, dx, dy };
        }
        const N2 = 160, k = N2 / N;
        f = scorer(grayOf(crop, 0, 0, crop.width, crop.height, N2), grayOf(img, box.x, box.y, box.w, box.h, N2), N2, outsidePts(N2, oval));
        let cur = { s: best.s, dx: best.dx * k, dy: best.dy * k }; cur.e = f(cur.s, cur.dx, cur.dy);
        let ds = 0.01, dd = 1.25;
        for (let it = 0; it < 200 && (ds > 0.0015 || dd > 0.15); it++) {
            let moved = false;
            for (const t of [[ds, 0, 0], [-ds, 0, 0], [0, dd, 0], [0, -dd, 0], [0, 0, dd], [0, 0, -dd]]) {
                const s = cur.s + t[0], dx = cur.dx + t[1], dy = cur.dy + t[2], e = f(s, dx, dy);
                if (e < cur.e - 1e-6) { cur = { s, dx, dy, e }; moved = true; }
            }
            if (!moved) { ds /= 2; dd /= 2; }
        }
        return { s: cur.s, dx: cur.dx / N2, dy: cur.dy / N2 };
    }
    // 照量到的拉回原位，畫成跟臉那塊一樣大
    function alignedPatch(img, box, cw, ch, t) {
        const c = canvasOf(cw, ch), g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, box.x, box.y, box.w, box.h, cw * (0.5 + (-0.5 - t.dx) / t.s), ch * (0.5 + (-0.5 - t.dy) / t.s), cw / t.s, ch / t.s);
        return c;
    }
    // 顏色對齊：臉圈外面那一圈（1.0～1.3 倍：瀏海、耳朵、脖子）的平均和深淺照原圖校
    function bandStats(px, oval, cw, ch) {
        const m = [0, 0, 0], q = [0, 0, 0]; let n = 0; const d = px.data;
        for (let y = 0; y < ch; y += 2) for (let x = 0; x < cw; x += 2) {
            const r = Math.sqrt((((x + 0.5) / cw - oval.cx) / oval.rx) ** 2 + (((y + 0.5) / ch - oval.cy) / oval.ry) ** 2);
            if (r < 1 || r > 1.3) continue;
            const i = (y * cw + x) * 4; for (let k = 0; k < 3; k++) { m[k] += d[i + k]; q[k] += d[i + k] * d[i + k]; } n++;
        }
        return [0, 1, 2].map(k => { const mu = n ? m[k] / n : 0; return { mu, sd: n ? Math.sqrt(Math.max(1, q[k] / n - mu * mu)) : 1 }; });
    }
    function colorMatch(patch, crop, oval) {
        const cw = patch.width, ch = patch.height;
        const want = bandStats(crop.getContext('2d').getImageData(0, 0, cw, ch), oval, cw, ch);
        const pg = patch.getContext('2d'), px = pg.getImageData(0, 0, cw, ch), have = bandStats(px, oval, cw, ch), d = px.data;
        const gain = [0, 1, 2].map(k => Math.max(0.8, Math.min(1.25, want[k].sd / have[k].sd)));
        const off = [0, 1, 2].map(k => want[k].mu - gain[k] * have[k].mu);
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, d[i + k] * gain[k] + off[k]));
        pg.putImageData(px, 0, 0);
        return patch;
    }
    // 一格 → 拉回原位、顏色對齊後的臉那塊（跟 rect 一樣大）
    function cellPatch(raw, cuts, i, crop, rect) {
        const box = cuts.cells[i];
        const t = register(crop, rect.oval, raw, box);
        return { patch: colorMatch(alignedPatch(raw, box, rect.cw, rect.ch, t), crop, rect.oval), t };
    }
    // 貼回：只換臉圈裡的顏色，透明度照原圖；圈外的點不讀不寫
    function compose(src, ring, rect, patch) {
        const { w, h } = sizeOf(src), cw = rect.cw, ch = rect.ch;
        const mk = canvasOf(cw, ch), mg = mk.getContext('2d');
        softOval(mg, ring.cx - rect.L, ring.cy - rect.T, ring.rx, ring.ry, Math.max(cw, ch) * 0.03, ring.rot);
        const M = mg.getImageData(0, 0, cw, ch).data, P = patch.getContext('2d').getImageData(0, 0, cw, ch).data;
        const res = canvasOf(w, h), rg = res.getContext('2d');
        rg.drawImage(src, 0, 0);
        const area = rg.getImageData(rect.L, rect.T, cw, ch), d = area.data;
        for (let i = 0; i < d.length; i += 4) {
            const m = M[i + 3] / 255; if (!m) continue;
            d[i] = d[i] * (1 - m) + P[i] * m; d[i + 1] = d[i + 1] * (1 - m) + P[i + 1] * m; d[i + 2] = d[i + 2] * (1 - m) + P[i + 2] * m;
        }
        rg.putImageData(area, rect.L, rect.T);
        return res;
    }
    // call：呼叫端自己帶送圖的方法（實驗台走它自己的金鑰）；(母圖 dataURL, 提示詞, 'WxH') → { image, usage }。沒帶照舊走生圖設定的「立繪表情」
    async function callGrid(mother, prompt, G, call) {
        if (call) { const r = await call(mother.toDataURL('image/png'), prompt, G.W + 'x' + G.H); return { raw: await loadImg(r.image), usage: r.usage }; }
        const M = win.OS_IMAGE_MANAGER;
        if (!M || !M.capiEdit) throw new Error('生圖引擎還沒載好');
        const r = await M.capiEdit(M.exprUse(), prompt, [mother.toDataURL('image/png')], G.W + 'x' + G.H);
        return { raw: await loadImg(r.image), usage: r.usage };
    }

    // 七個表情一通。src＝預設那張（已載好）、ring＝臉圈（原圖像素）、style＝'normal'｜'quiet'
    //   回 { faces: { Happy: canvas(整張), … }, usage, cuts: { found, total }, grid: 畫回來那張九宮格, rect: 臉那塊在原圖哪 }
    async function makeFaces(src, ring, style, opts) {
        const { w, h } = sizeOf(src);
        const rect = cropRect(ring, w, h, 1), crop = cropCanvas(src, rect);
        const { raw, usage } = await callGrid(makeMother(FACE_GRID, [crop]), facePrompt(style), FACE_GRID, opts && opts.call);
        const cuts = findCuts(raw, FACE_GRID);
        const faces = {};
        FACE_CELLS.forEach((c, i) => {
            if (c.exp.charAt(0) === '_') return;
            faces[c.exp] = compose(src, ring, rect, cellPatch(raw, cuts, i, crop, rect).patch);
        });
        return { faces, usage, cuts: { found: cuts.found, total: cuts.total }, grid: raw, rect };
    }
    // 動嘴、閉眼一通：bases＝[{ img }]（最多四張，同樣大小、同一個臉圈）、mo＝嘴的橢圓、box＝嘴要切下來的那塊、
    //   eyes＝兩隻眼睛的橢圓、eye＝眼睛要切下來的那塊（都是原圖像素，圖鑑算好）
    //   回 [{ half, open, shut }]（dataURL，各自那塊那麼大、只剩橢圓裡、透明度照原圖），順序跟 bases 一樣
    async function makeMouths(bases, ring, mo, box, eyes, eye) {
        if (!bases.length) return [];
        if (bases.length > MOUTH_PER_CALL) throw new Error('一通最多' + MOUTH_PER_CALL + '張');
        const cs = cellSize(MOUTH_GRID);
        const { w, h } = sizeOf(bases[0].img);
        const rect = cropRect(ring, w, h, cs.w / cs.h);
        const crops = bases.map(b => cropCanvas(b.img, rect));
        const cells = [];   // 每張一排三格（嘴微張、嘴張開、閉眼）；不滿四張就從頭重複，多的不用
        for (let i = 0; i < MOUTH_PER_CALL; i++) { const c = crops[i % crops.length]; cells.push(c, c, c); }
        const { raw } = await callGrid(makeMother(MOUTH_GRID, cells), mouthPrompt(), MOUTH_GRID);
        const cuts = findCuts(raw, MOUTH_GRID);
        const cut = (img, i, b, ovals) => {
            const patch = cellPatch(raw, cuts, i, crops[Math.floor(i / 3) % crops.length], rect).patch;
            const pc = canvasOf(b.w, b.h), pg = pc.getContext('2d');
            pg.drawImage(patch, b.x - rect.L, b.y - rect.T, b.w, b.h, 0, 0, b.w, b.h);
            const mk = canvasOf(b.w, b.h), mg = mk.getContext('2d');
            ovals.forEach(o => softOval(mg, o.cx - b.x, o.cy - b.y, o.rx, o.ry, Math.max(2, o.rx * 0.3), o.rot));
            pg.globalCompositeOperation = 'destination-in';
            pg.drawImage(mk, 0, 0);
            pg.drawImage(img, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);   // 再乘一次原圖的透明度（跟 ComfyUI 那條同一種）
            return pc.toDataURL('image/png');
        };
        return bases.map((b, k) => ({
            half: cut(b.img, k * 3, box, [mo]),
            open: cut(b.img, k * 3 + 1, box, [mo]),
            shut: (eyes && eye) ? cut(b.img, k * 3 + 2, eye, eyes) : '',
        }));
    }

    // ================================================================
    // 🫥 空白臉（12-11，拆層實驗台 VER 59 試過照搬）
    //   GPT 整圈換臉有兩個毛病：原本的五官還在底下（新嘴比較小時嘴角露出來）、每張表情的皮膚都是 GPT 各畫各的（換表情時頭微微抖）。
    //   → 先叫 Nano 把臉那塊的眉毛、眼睛、嘴擦成空白皮膚（一個角色一次），之後每張表情只拿「跟空白臉不一樣的點」貼在空白臉上：
    //     沒有五官的皮膚每張都是同一份，頭不抖；原本的五官被空白臉蓋掉，不會露。
    //   講話、眨眼：嘴那半、眼睛那半各切一塊（分界＝眼睛和嘴之間最空的那一列），塊裡的五官連原本那份一起換，舞台照舊疊上去。
    // ================================================================
    const BLANK_PROMPT = [
        'This is a close-up of a character\'s face. Return exactly the same image, the same size, with every pixel in the same position, with only these changes:',
        '- Remove both eyebrows, both eyes (the whites, irises, highlights, eyelashes and eyelid lines) and the mouth (the lips, the mouth line, teeth and tongue). Also remove any blush, tears or sweat drops.',
        '- Paint those areas over with the face\'s own skin, with the same soft shading as the skin around them, so the face is smooth blank skin there.',
        '- Where hair or glasses cover an eye or an eyebrow, keep the hair and the glasses exactly as drawn and only paint the skin behind them.',
        'Do NOT remove the nose: keep the nose bridge, the nose tip, both nostrils and any nose shading exactly as drawn. Keep everything else exactly as it is: the face outline and jaw, the ears, every strand of the hair and bangs, the neck, the clothes, the background, the lighting and the art style. Do not add anything, do not move or resize anything.',
    ].join('\n');
    // 跟空白臉差多少算五官：三色差加起來 BLANK_D0 以下當沒變（GPT 重畫的膚色飄移），BLANK_D0＋BLANK_D1 以上整個拿
    const BLANK_D0 = 24, BLANK_D1 = 48;
    const BLANK_Q = 1.35;   // 算的範圍＝臉圈的幾倍（五官、瀏海邊都在裡面）

    // ---------- Nano（Gemini 畫圖）那一通：金鑰從設置裡找 Gemini 原生／Vertex、OpenRouter 那幾組 ----------
    const NANO_MODEL = 'gemini-nano-banana-3', NANO_OR_MODEL = 'google/gemini-nano-banana-3';
    const NANO_OWN_KEY = 'acg_nano_own_key', NANO_VPROJ_KEY = 'acg_nano_vertex_proj';
    const LAB_OWN_KEY = 'sprite_layers_lab_own_key', LAB_VPROJ_KEY = 'sprite_layers_lab_vertex_proj';   // 拆層實驗台在這台存過的，第一次拿來帶
    const lsGet = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
    const lsPut = (k, v, zh) => { const A = win.AUI; if (A && A.lsSet) return A.lsSet(k, v, zh); try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
    function nanoOwnKeys() {
        let o = null;
        try { o = JSON.parse(lsGet(NANO_OWN_KEY) || 'null'); } catch (e) {}
        if (!o || typeof o !== 'object') { try { o = JSON.parse(lsGet(LAB_OWN_KEY) || 'null'); } catch (e) {} }
        return (o && typeof o === 'object') ? o : {};
    }
    // 自己貼的一種存一把：Vertex、AI Studio 都是 gemini 格式，但金鑰不通用，分開記
    const NANO_OWN = [
        { id: 'own-vertex', name: '自己貼 Vertex 金鑰', kind: 'gemini', slot: 'vertex', url: 'https://aiplatform.googleapis.com' },
        { id: 'own-gemini', name: '自己貼 Gemini 金鑰（AI Studio）', kind: 'gemini', slot: 'gemini', url: '' },
        { id: 'own-or', name: '自己貼 OpenRouter 金鑰', kind: 'or', slot: 'or', url: 'https://openrouter.ai/api/v1' },
    ];
    function nanoConns() {
        const out = [];
        const kindOf = (c) => /openrouter\.ai/i.test(c.url || '') ? 'or'
            : (c.apiFormat === 'gemini' || /generativelanguage\.googleapis|aiplatform\.googleapis/i.test(c.url || '')) ? 'gemini' : '';
        const add = (name, c) => {
            if (!c || !c.key) return;
            const kind = kindOf(c); if (!kind) return;
            if (out.some(x => x.key === String(c.key) && x.kind === kind)) return;
            out.push({ id: kind + '|' + name, name, url: c.url || '', key: String(c.key), kind });
        };
        try {
            const S = win.OS_SETTINGS;
            if (S) { add('主模型', S.getConfig && S.getConfig()); add('副模型', S.getSecondaryConfig && S.getSecondaryConfig()); }
            let chs = []; try { chs = JSON.parse(lsGet('os_llm_channels') || '[]'); } catch (e) {}
            (Array.isArray(chs) ? chs : []).forEach(c => add('通道：' + (c.name || c.model || '未命名'), c));
            const IM = win.OS_IMAGE_MANAGER, cur = IM && IM.config && IM.config.customApi;
            if (cur) add('生圖：自訂接口', { url: cur.url, key: cur.apiKey });
            let nodes = []; try { nodes = JSON.parse(lsGet('os_img_capi_nodes') || '[]'); } catch (e) {}
            (Array.isArray(nodes) ? nodes : []).forEach(n => n && add('生圖節點：' + (n.name || n.model || '未命名'), { url: n.url, key: n.apiKey }));
        } catch (e) {}
        const own = nanoOwnKeys();
        NANO_OWN.forEach(o => out.push(Object.assign({}, o, { key: String(own[o.slot] || ''), own: true })));
        return out;
    }
    function nanoSetOwn(slot, key) {
        const o = nanoOwnKeys();
        if (key) o[slot] = key; else delete o[slot];
        return lsPut(NANO_OWN_KEY, JSON.stringify(o), '空白臉用的 Nano 金鑰');
    }
    function nanoEndpoint(c) {
        if (!c || !c.key) throw new Error('沒有 Nano 的金鑰');
        if (c.kind === 'or') return { kind: 'or', url: 'https://openrouter.ai/api/v1/chat/completions', key: c.key, model: NANO_OR_MODEL };
        const u = String(c.url || '').trim();
        if (/aiplatform\.googleapis\.com/i.test(u)) {
            const hostU = (u.match(/^https?:\/\/[^/]+/i) || ['https://aiplatform.googleapis.com'])[0];
            const pl = u.match(/\/projects\/([^/?#]+)\/locations\/([^/?#]+)/);
            const proj = pl ? pl[1] : (lsGet(NANO_VPROJ_KEY) || lsGet(LAB_VPROJ_KEY));
            const scope = proj ? '/projects/' + proj + '/locations/global' : '';
            return { kind: 'gemini', url: hostU + '/v1' + scope + '/publishers/google/models/' + NANO_MODEL + ':generateContent', key: c.key };
        }
        const base = (win.OS_API && win.OS_API.nativeBase) ? win.OS_API.nativeBase('gemini', u || 'https://generativelanguage.googleapis.com') : 'https://generativelanguage.googleapis.com';
        return { kind: 'gemini', url: base + '/v1beta/models/' + NANO_MODEL + ':generateContent', key: c.key };
    }
    // Vertex 的 API 金鑰沒帶專案路徑時，Google 照金鑰的預設地區找模型，新的畫圖模型只開在 global 會回 404（不收錢）：
    //   從錯誤訊息拿到專案號碼記起來，改 locations/global 再送一次
    async function nanoFetch(url, init) {
        const res = await fetch(url, init);
        if (res.status !== 404 || !/aiplatform\.googleapis\.com\/v1\/publishers\//i.test(url)) return res;
        const txt = await res.clone().text().catch(() => '');
        const m = txt.match(/projects\/([^/\s`'"]+)\/locations\/([a-z0-9-]+)\//i);
        if (!m || m[2] === 'global') return res;
        lsPut(NANO_VPROJ_KEY, m[1], '空白臉用的 Vertex 專案號碼');
        return fetch(url.replace(/\/v1\/publishers\//, '/v1/projects/' + m[1] + '/locations/global/publishers/'), init);
    }
    // 送一張圖＋一段話，回 { image: dataURL, usage }。OpenRouter 一律串流（不串流時它先墊空白，等太久連線會被切、拿回整個空的）
    //   png 也可以給一串（照順序＝圖 1、圖 2…，最多 4 張）；多回 images（回來的每一張）和 text（模型順便講的話），拆層要好幾層時用
    async function nanoCall(conn, png, prompt, size) {
        const pngs = (Array.isArray(png) ? png : [png]).filter(Boolean).slice(0, 4);
        if (win.OS_MOCK && win.OS_MOCK.on && win.OS_MOCK.on()) return { image: pngs[0], images: pngs.slice(0, 1), text: '', usage: null };
        const mimeOf = (u) => (String(u).match(/^data:([^;,]+)/) || [0, 'image/png'])[1];
        const ep = nanoEndpoint(conn), isOr = ep.kind === 'or';
        try { win.OS_USAGE && win.OS_USAGE.note({ source: isOr ? 'openrouter' : 'gemini', type: 'char' }); } catch (e) {}
        const body = isOr ? {
            model: ep.model, modalities: ['image', 'text'], image_config: { image_size: size }, stream: true,
            messages: [{ role: 'user', content: [{ type: 'text', text: prompt }].concat(pngs.map(u => ({ type: 'image_url', image_url: { url: u } }))) }],
        } : {
            contents: [{ role: 'user', parts: pngs.map(u => ({ inlineData: { mimeType: mimeOf(u), data: String(u).split(',')[1] } })).concat([{ text: prompt }]) }],
            generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { imageSize: size } },
        };
        const headers = isOr ? { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + ep.key, 'X-Title': 'Aurelia' }
            : { 'Content-Type': 'application/json', 'x-goog-api-key': ep.key };
        const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 420000);
        let res, raw = '', j = null;
        try {
            res = await nanoFetch(ep.url, { method: 'POST', signal: ac.signal, headers, body: JSON.stringify(body) });
            if (isOr && res.ok && res.body) {
                const rd = res.body.getReader(), dec = new TextDecoder();
                let buf = '', content = '', images = [], usage = null, err = null, fin = '';
                const eat = (line) => {
                    if (!line.startsWith('data:')) return;
                    const d = line.slice(5).trim(); if (!d || d === '[DONE]') return;
                    let c; try { c = JSON.parse(d); } catch (e) { return; }
                    if (c.error) err = c.error;
                    if (c.usage) usage = c.usage;
                    const ch = c.choices && c.choices[0]; if (!ch) return;
                    if (ch.error) err = ch.error;
                    if (ch.finish_reason) fin = ch.finish_reason;
                    const dl = ch.delta || ch.message || {};
                    if (typeof dl.content === 'string') content += dl.content;
                    if (Array.isArray(dl.images)) images = images.concat(dl.images);
                };
                for (;;) {
                    const r = await rd.read(); if (r.done) break;
                    buf += dec.decode(r.value, { stream: true });
                    let k; while ((k = buf.indexOf('\n')) >= 0) { eat(buf.slice(0, k).replace(/\r$/, '')); buf = buf.slice(k + 1); }
                }
                eat(buf.trim());
                j = { choices: [{ message: { content, images }, finish_reason: fin }], usage };
                if (err) j.error = err;
            } else {
                raw = await res.text();
                try { j = JSON.parse(raw); } catch (e) {}
            }
        } catch (e) {
            throw new Error(e && e.name === 'AbortError' ? 'Nano 等了 7 分鐘沒回' : 'Nano 連線斷了：' + ((e && e.message) || e));
        } finally { clearTimeout(timer); }
        const errMsg = j && j.error && (j.error.message || JSON.stringify(j.error));
        if (!res.ok || errMsg) {
            let msg = 'Nano 回 ' + res.status + '：' + (errMsg || raw.slice(0, 300));
            if (/free_tier/i.test(msg) && /limit:\s*0\b/.test(msg)) msg += '（這把是 AI Studio 免費層，畫圖模型額度是 0；換 Vertex 或開帳單）';
            throw new Error(msg);
        }
        const images = []; let text = '';
        if (isOr) {
            const msg = (j && j.choices && j.choices[0] && j.choices[0].message) || {};
            (msg.images || []).forEach(im => { const u = (im && im.image_url && im.image_url.url) || (im && im.url) || ''; if (/^(data:image\/|https?:)/.test(u)) images.push(u); });
            if (typeof msg.content === 'string') text = msg.content;
        } else {
            const parts = (j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
            parts.forEach(p => {
                if (p.thought) return;
                const d = p.inlineData || p.inline_data;
                if (d && /^image\//.test(d.mimeType || d.mime_type || '')) images.push('data:' + (d.mimeType || d.mime_type) + ';base64,' + d.data);
                else if (typeof p.text === 'string') text += p.text;
            });
        }
        const image = images[0] || '';
        if (!image) {
            const cand = (j && j.candidates && j.candidates[0]) || {}, ch = (j && j.choices && j.choices[0]) || {};
            const why = [cand.finishReason, ch.finish_reason, j && j.promptFeedback && j.promptFeedback.blockReason].filter(Boolean).join('／');
            throw new Error('Nano 沒回圖' + (why ? '（' + why + '）' : ''));
        }
        return { image, images, text: text.trim(), usage: (j && (j.usageMetadata || j.usage)) || null };
    }

    // ---------- 空白臉：臉那塊（跟 makeFaces 裁的同一塊）送 Nano 擦五官，拉回原位、校色 ----------
    //   call＝(png, 提示詞, 大小) → { image, usage }；回 { blank: 畫布（臉那塊那麼大）, rect, usage }
    async function makeBlank(src, ring, call) {
        const { w, h } = sizeOf(src);
        const rect = cropRect(ring, w, h, 1), crop = cropCanvas(src, rect);
        const big = canvasOf(1024, Math.round(1024 * rect.ch / rect.cw));
        big.getContext('2d').drawImage(crop, 0, 0, big.width, big.height);
        const r = await call(big.toDataURL('image/png'), BLANK_PROMPT, '1K');
        const im = await loadImg(r.image), s = sizeOf(im);
        const t = register(crop, rect.oval, im, { x: 0, y: 0, w: s.w, h: s.h });
        const blank = colorMatch(alignedPatch(im, { x: 0, y: 0, w: s.w, h: s.h }, rect.cw, rect.ch, t), crop, rect.oval);
        return { blank, rect: { L: rect.L, T: rect.T, cw: rect.cw, ch: rect.ch }, usage: r.usage };
    }

    // 算的那塊（臉圈 BLANK_Q 倍）上的工具：抓圖、臉圈遮罩、空白臉、哪裡是五官
    function blankKit(w, h, ring, blank, rect) {
        const ext = ovalHalfOf(ring);
        const x0 = Math.max(0, Math.floor(ring.cx - ext.w * BLANK_Q)), y0 = Math.max(0, Math.floor(ring.cy - ext.h * BLANK_Q));
        const x1 = Math.min(w, Math.ceil(ring.cx + ext.w * BLANK_Q)), y1 = Math.min(h, Math.ceil(ring.cy + ext.h * BLANK_Q));
        const Q = { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }, N = Q.w * Q.h;
        const grab = (im, ox, oy) => {
            const c = canvasOf(Q.w, Q.h), g = c.getContext('2d');
            g.drawImage(im, (ox || 0) - Q.x, (oy || 0) - Q.y);
            return g.getImageData(0, 0, Q.w, Q.h);
        };
        const rc = canvasOf(Q.w, Q.h), rg = rc.getContext('2d');
        softOval(rg, ring.cx - Q.x, ring.cy - Q.y, ring.rx, ring.ry, Math.max(rect.cw, rect.ch) * 0.03, ring.rot);   // 跟 compose 貼回去的圈一樣羽化
        const rd = rg.getImageData(0, 0, Q.w, Q.h).data, RM = new Float32Array(N);
        for (let i = 0; i < N; i++) RM[i] = rd[i * 4 + 3] / 255;
        const BQ = grab(blank, rect.L, rect.T);
        const copy = (I) => new ImageData(new Uint8ClampedArray(I.data), Q.w, Q.h);
        // 照 a（再乘 wf）把 F 的顏色換進 out，透明度不動
        const mix = (out, F, a, wf) => {
            const d = out.data, f = F.data;
            for (let p = 0; p < N; p++) {
                let m = a[p]; if (!m) continue; if (wf) m *= wf[p]; if (m <= 0) continue;
                const i = p * 4; d[i] += (f[i] - d[i]) * m; d[i + 1] += (f[i + 1] - d[i + 1]) * m; d[i + 2] += (f[i + 2] - d[i + 2]) * m;
            }
            return out;
        };
        const featOf = (F) => {
            const a = new Float32Array(N), f = F.data, b = BQ.data;
            for (let p = 0; p < N; p++) {
                if (RM[p] < 0.01) continue;
                const i = p * 4, dd = Math.abs(f[i] - b[i]) + Math.abs(f[i + 1] - b[i + 1]) + Math.abs(f[i + 2] - b[i + 2]);
                a[p] = Math.min(1, Math.max(0, (dd - BLANK_D0) / BLANK_D1));
            }
            const s = blur3(a, Q.w, Q.h);   // 零星的雜點淡掉
            for (let p = 0; p < N; p++) s[p] = Math.min(1, Math.max(0, (s[p] - 0.12) / 0.88)) * RM[p];
            return s;
        };
        return { Q, N, RM, BQ, grab, copy, mix, featOf };
    }
    function ovalHalfOf(o) {
        const t = o.rot || 0, c = Math.cos(t), s = Math.sin(t);
        return { w: Math.sqrt((o.rx * c) ** 2 + (o.ry * s) ** 2), h: Math.sqrt((o.rx * s) ** 2 + (o.ry * c) ** 2) };
    }
    function blur3(a, w, h) {
        const o = new Float32Array(a.length);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            let t = 0, n = 0;
            for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; t += a[yy * w + xx]; n++; } }
            o[y * w + x] = t / n;
        }
        return o;
    }
    function dilate(a, w, h, r) {   // 每點換成方圓 r 格裡最大的（先橫再直）
        const t = new Float32Array(a.length), o = new Float32Array(a.length);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            let m = 0; for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) { const v = a[y * w + k]; if (v > m) m = v; }
            t[y * w + x] = m;
        }
        for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
            let m = 0; for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) { const v = t[k * w + x]; if (v > m) m = v; }
            o[y * w + x] = m;
        }
        return o;
    }

    // 表情：makeFaces 畫好的整張 → 臉圈裡換成空白臉，只貼這張跟空白臉不一樣的點。faces＝{ 表情: 畫布 }，回同樣形狀
    function blankFaces(src, ring, blank, rect, faces) {
        const { w, h } = sizeOf(src), K = blankKit(w, h, ring, blank, rect);
        const base = K.mix(K.copy(K.grab(src)), K.BQ, K.RM);
        const out = {};
        Object.keys(faces).forEach(k => {
            const I = K.grab(faces[k]);
            const c = canvasOf(w, h), g = c.getContext('2d');
            g.drawImage(src, 0, 0);
            g.putImageData(K.mix(K.copy(base), I, K.featOf(I)), K.Q.x, K.Q.y);
            out[k] = c;
        });
        return out;
    }
    // 只有空白臉本身（看用的）：原圖臉圈裡換成空白臉
    function blankSheet(src, ring, blank, rect) {
        const { w, h } = sizeOf(src), K = blankKit(w, h, ring, blank, rect);
        const c = canvasOf(w, h), g = c.getContext('2d');
        g.drawImage(src, 0, 0);
        g.putImageData(K.mix(K.copy(K.grab(src)), K.BQ, K.RM), K.Q.x, K.Q.y);
        return c;
    }
    // 講話、眨眼：bases＝[{ img }]（同樣大小，最多四張），一通 GPT 畫回每張的嘴微張、嘴張開、閉眼整張臉，
    //   再各切成兩塊：box＋half／open（嘴那半）、eye＋shut（眼睛那半）。塊裡＝空白臉＋那個樣子的五官，
    //   透明度＝原本的五官和新的五官加起來再外擴一點（原本那份一起蓋掉），舞台照舊疊上去
    async function blankTalk(bases, ring, blank, rect) {
        if (!bases.length) return [];
        const cs = cellSize(MOUTH_GRID), { w, h } = sizeOf(bases[0].img);
        const mrect = cropRect(ring, w, h, cs.w / cs.h);   // 跟 makeMouths 裡裁的同一塊
        // 小圈換成比臉圈大的圈、切的那塊換成整塊：拿回整張對好位置的臉
        const wide = { cx: ring.cx, cy: ring.cy, rx: ring.rx * 1.6, ry: ring.ry * 1.6 };
        if (ring.rot) wide.rot = ring.rot;
        const box = { x: mrect.L, y: mrect.T, w: mrect.cw, h: mrect.ch };
        const pats = await makeMouths(bases, ring, wide, box, [wide], box);
        const K = blankKit(w, h, ring, blank, rect), Q = K.Q, N = K.N;
        const grow = Math.max(2, Math.round(Math.max(ring.rx, ring.ry) * 0.025));
        const out = [];
        for (let q = 0; q < bases.length; q++) {
            const EQ = K.grab(bases[q].img), BE = K.mix(K.copy(EQ), K.BQ, K.RM), aE = K.featOf(EQ);
            const F = {}, a = {};
            for (const s of ['half', 'open', 'shut']) if (pats[q] && pats[q][s]) { F[s] = K.grab(await loadImg(pats[q][s]), box.x, box.y); a[s] = K.featOf(F[s]); }
            // 眼睛和嘴的分界：四個樣子加起來最空的那一列（臉圈中間偏上到嘴上面之間找）
            const row = new Float32Array(Q.h);
            [aE, a.half, a.open, a.shut].forEach(m => { if (m) for (let p = 0; p < N; p++) row[(p / Q.w) | 0] += m[p]; });
            let best = -1, bv = Infinity;
            for (let y = 1; y < Q.h - 1; y++) {
                const v = (y + Q.y + 0.5 - ring.cy) / ring.ry; if (v < -0.3 || v > 0.45) continue;
                const s = row[y - 1] + row[y] + row[y + 1]; if (s < bv) { bv = s; best = y; }
            }
            if (best < 0) best = Math.round(ring.cy - Q.y);
            const f = Math.max(2, ring.ry * 0.04), up = new Float32Array(N), lo = new Float32Array(N);
            for (let p = 0; p < N; p++) { const y = (p / Q.w) | 0, u = Math.min(1, Math.max(0, (best + f - y) / (2 * f))); up[p] = u; lo[p] = 1 - u; }
            const maskOf = (m2, half) => {
                const m = new Float32Array(N);
                for (let p = 0; p < N; p++) m[p] = Math.max(aE[p], m2 ? m2[p] : 0);
                const d = blur3(dilate(m, Q.w, Q.h, grow), Q.w, Q.h);
                for (let p = 0; p < N; p++) d[p] = Math.min(1, d[p] * 1.5) * half[p] * K.RM[p];
                return d;
            };
            const bbox = (ms) => {
                let bx0 = Q.w, by0 = Q.h, bx1 = -1, by1 = -1;
                ms.forEach(m => { for (let p = 0; p < N; p++) if (m[p] > 0.004) { const x = p % Q.w, y = (p / Q.w) | 0; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; } });
                return bx1 < 0 ? null : { x: bx0, y: by0, w: bx1 - bx0 + 1, h: by1 - by0 + 1 };
            };
            const patch = (F2, a2, m, b) => {
                const C = K.mix(K.copy(BE), F2, a2), c = canvasOf(b.w, b.h), g = c.getContext('2d');
                const id = g.createImageData(b.w, b.h), d = id.data, s = C.data;
                for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
                    const p = (y + b.y) * Q.w + (x + b.x), i = p * 4, o = (y * b.w + x) * 4;
                    d[o] = s[i]; d[o + 1] = s[i + 1]; d[o + 2] = s[i + 2]; d[o + 3] = Math.round(m[p] * s[i + 3]);
                }
                g.putImageData(id, 0, 0);
                return c.toDataURL('image/png');
            };
            const r = { split: best + Q.y };
            if (F.half && F.open) {
                const mh = maskOf(a.half, lo), mo = maskOf(a.open, lo), b = bbox([mh, mo]);
                if (b) { r.box = { x: b.x + Q.x, y: b.y + Q.y, w: b.w, h: b.h }; r.half = patch(F.half, a.half, mh, b); r.open = patch(F.open, a.open, mo, b); }
            }
            if (F.shut) {
                const ms = maskOf(a.shut, up), b = bbox([ms]);
                if (b) { r.eye = { x: b.x + Q.x, y: b.y + Q.y, w: b.w, h: b.h }; r.shut = patch(F.shut, a.shut, ms, b); }
            }
            out.push(r);
        }
        return out;
    }

    win.OS_EXPR_GRID = { makeFaces, makeMouths, facePrompt, mouthPrompt, MOUTH_PER_CALL, FACE_CELLS,
        makeBlank, blankFaces, blankSheet, blankTalk, nanoConns, nanoCall, nanoSetOwn, BLANK_PROMPT,
        _test: { cropRect, cellBox, cellSize, makeMother, findCuts, register, FACE_GRID, MOUTH_GRID, blankKit } };
    if (window !== win) window.OS_EXPR_GRID = win.OS_EXPR_GRID;
})();
