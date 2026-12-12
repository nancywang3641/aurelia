// ----------------------------------------------------------------
// [檔案] os_sticker_gen.js
// 路徑：os_phone/os/os_sticker_gen.js
// 職責：聊天裡的 [表情包: 描述] 在表情包庫查不到圖時，照描述畫出來補上。
//   - 一張圖畫四個（2×2 四格），切開、去白底、縮小，存圖庫 images（stk_gen_<雜湊>），同一句以後直接拿。
//     測過 ComfyUI：2×2 四格 22/24 畫對，比一張九宮格（約 5/9）、一張一張畫（約 7/9）都準，也比一張一張畫省。
//   - 走生圖用途「表情包」（OS_IMAGE_MANAGER.USES 的 sticker），接口在設置 → 圖片那一列換。
//     那一列沒接接口就安靜跳過（灰框照舊），不跳提示——一則訊息可能好幾張，跳提示會洗版。
//   - 畫面那邊（wx_view.js 表情包那段）查不到圖時畫灰框並叫 want(描述)；畫好了 fill 把同一句的灰框全換成圖。
// 依賴：OS_IMAGE_MANAGER、OS_DB（saveImage／getImage）、WX_ZH（繁簡不分，可無）
// 暴露：window.OS_STICKER_GEN = { want, fill, keyOf }
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const USE = 'sticker';
    const PER = 4;                 // 一張畫幾個（2×2）
    const WAIT = 700;              // 等這麼久把同一批的描述湊在一起
    const OUT = 256;               // 存下來的邊長上限
    const SERVICES = ['novelai', 'tavern_sd', 'comfyui_direct', 'custom_api'];
    const STYLE = 'chibi sticker, cute simple flat colors, thick clean outline, white sticker border, plain white background, kawaii emoji sticker';
    const NEG = 'worst quality, low quality, lowres, jpeg artifacts, watermark, signature, text, letters, words, logo, realistic, photo, 3d render, blurry, deformed, extra limbs';
    const POS4 =['top-left', 'top-right', 'bottom-left', 'bottom-right'];

    const _url = new Map();        // key → blob 網址（這次開著的期間）
    const _busy = new Set();       // 正在查庫或排隊畫的 key
    const _dead = new Set();       // 這次開著已經畫失敗的 key（不重試，免得一直叫接口）
    let _queue = [];               // [{ key, label }]
    let _timer = null;
    let _running = false;

    function keyOf(label) {
        let t = String(label || '').trim().toLowerCase();
        const Z = win.WX_ZH || window.WX_ZH;
        if (Z && Z.fold) t = Z.fold(t);
        let h = 5381;
        for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
        return 'stk_gen_' + h.toString(36) + '_' + t.length;
    }

    function _service() {
        const IM = win.OS_IMAGE_MANAGER;
        if (!IM || !IM.serviceForUse) return '';
        try { const s = IM.serviceForUse(USE); return SERVICES.includes(s) ? s : ''; } catch (e) { return ''; }
    }

    // 把畫面上同一句的灰框換成圖（劇情手機、聊天 app 可能在上一層或這一層的 document）
    function fill(key) {
        const u = _url.get(key);
        if (!u) return;
        const docs = [document];
        try { if (win.document && win.document !== document) docs.push(win.document); } catch (e) {}
        docs.forEach(function (doc) {
            doc.querySelectorAll('.wx-stk-fallback-box[data-stk-gen="' + key + '"]').forEach(function (box) {
                const img = doc.createElement('img');
                img.className = 'wx-img-block wx-stk-gen';
                img.src = u;
                img.alt = box.textContent || '';
                img.dataset.stkLabel = box.textContent || '';
                box.replaceWith(img);
            });
        });
    }

    // 畫面叫：這句查不到圖。先翻圖庫，沒有才排進下一批畫
    function want(label) {
        const key = keyOf(label);
        if (_url.has(key)) { setTimeout(function () { fill(key); }, 0); return key; }
        if (_busy.has(key) || _dead.has(key)) return key;
        _busy.add(key);
        (async function () {
            let u = null;
            try { u = win.OS_DB && win.OS_DB.getImage ? await win.OS_DB.getImage(key) : null; } catch (e) {}
            if (u) { _url.set(key, u); _busy.delete(key); fill(key); return; }
            if (!_service()) { _busy.delete(key); return; }   // 沒接接口：灰框照舊，下次有接再畫
            _queue.push({ key: key, label: String(label || '').trim() });
            if (!_timer) _timer = setTimeout(_drain, WAIT);
        })();
        return key;
    }

    async function _drain() {
        _timer = null;
        if (_running) return;
        _running = true;
        try {
            while (_queue.length) {
                const batch = _queue.splice(0, PER);
                await _paint(batch);
            }
        } finally { _running = false; }
    }

    // 描述一句一句先翻成英文再組：整段一起丟翻譯，top-left 這些格子位置會被翻亂
    async function _en(t) {
        const T = win.TranslationManager || window.TranslationManager;
        try { if (T && T.isChinese(t)) { const r = await T.translate(t, 'zh', 'en'); if (r && String(r).trim()) return String(r).trim(); } } catch (e) {}
        return t;
    }
    async function _prompt(batch) {
        const en = [];
        for (const b of batch) en.push(await _en(b.label));
        if (batch.length === 1) return STYLE + ', ' + en[0];
        // 不滿四個就拿前面的描述補滿格子（補的那幾格丟掉）：測過的是四格排法，三格、兩格的排法沒測過
        const cells = [];
        for (let i = 0; i < PER; i++) cells.push(en[i % en.length]);
        return '2x2 grid sticker sheet, four separate stickers evenly arranged in two rows and two columns, ' + STYLE
            + '. ' + cells.map(function (d, i) { return POS4[i] + ': ' + d; }).join('; ');
    }

    async function _paint(batch) {
        const IM = win.OS_IMAGE_MANAGER;
        let src = null;
        // 負詞自己給：接口那組負詞常是畫人物用的（有的還擋 anime、cartoon），貼圖就是要卡通
        try { src = IM && IM.generate ? await IM.generate(await _prompt(batch), 'item', { use: USE, width: 1024, height: 1024, negativePrompt: NEG }) : null; }
        catch (e) { console.warn('[表情包生成] 沒畫出來', e); }
        if (!src) { batch.forEach(function (b) { _busy.delete(b.key); _dead.add(b.key); }); return; }
        let img;
        try { img = await _load(src); } catch (e) { batch.forEach(function (b) { _busy.delete(b.key); _dead.add(b.key); }); return; }
        for (let i = 0; i < batch.length; i++) {
            const b = batch[i];
            try {
                const cell = batch.length === 1 ? [0, 0, img.naturalWidth, img.naturalHeight]
                    : [(i % 2) * img.naturalWidth / 2, Math.floor(i / 2) * img.naturalHeight / 2, img.naturalWidth / 2, img.naturalHeight / 2];
                const blob = await _cut(img, cell);
                if (!blob) throw new Error('切不出來');
                try { if (win.OS_DB && win.OS_DB.saveImage) await win.OS_DB.saveImage(b.key, blob); } catch (e) { console.warn('[表情包生成] 沒存進圖庫（這次照樣顯示）', e); }
                _url.set(b.key, URL.createObjectURL(blob));
                fill(b.key);
            } catch (e) { _dead.add(b.key); }
            _busy.delete(b.key);
        }
    }

    function _load(src) {
        return new Promise(function (res, rej) {
            const im = new Image();
            im.crossOrigin = 'anonymous';
            im.onload = function () { res(im); };
            im.onerror = rej;
            im.src = src;
        });
    }

    // 切一格 → 從四邊把接近白的底挖透明 → 裁到有畫的地方 → 縮到 OUT 以內
    function _cut(img, c) {
        const w = Math.round(c[2]), h = Math.round(c[3]);
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, c[0], c[1], c[2], c[3], 0, 0, w, h);
        const d = g.getImageData(0, 0, w, h), px = d.data;
        const near = function (i) { return px[i] > 232 && px[i + 1] > 232 && px[i + 2] > 232; };
        const seen = new Uint8Array(w * h), stack = [];
        for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
        for (let y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
        while (stack.length) {
            const p = stack.pop();
            if (seen[p]) continue;
            seen[p] = 1;
            if (!near(p * 4)) continue;
            px[p * 4 + 3] = 0;
            const x = p % w, y = (p / w) | 0;
            if (x > 0) stack.push(p - 1);
            if (x < w - 1) stack.push(p + 1);
            if (y > 0) stack.push(p - w);
            if (y < h - 1) stack.push(p + w);
        }
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if (px[(y * w + x) * 4 + 3] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        if (x1 < 0) return Promise.resolve(null);
        g.putImageData(d, 0, 0);
        const pad = 4;
        x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
        const bw = x1 - x0 + 1, bh = y1 - y0 + 1, s = Math.min(1, OUT / Math.max(bw, bh));
        const out = document.createElement('canvas');
        out.width = Math.max(1, Math.round(bw * s)); out.height = Math.max(1, Math.round(bh * s));
        out.getContext('2d').drawImage(cv, x0, y0, bw, bh, 0, 0, out.width, out.height);
        return new Promise(function (res) { out.toBlob(res, 'image/png'); });
    }

    const api = { want: want, fill: fill, keyOf: keyOf };
    win.OS_STICKER_GEN = api;
    window.OS_STICKER_GEN = api;
})();
