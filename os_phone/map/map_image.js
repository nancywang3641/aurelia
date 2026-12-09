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
        const map = opts.src ? { w: opts.w, h: opts.h } : MAPS[opts.mapId];
        if (!stage || !map) return null;

        stage.classList.add('am-imap');
        stage.innerHTML = '<div class="am-imap-plane"><img alt="" draggable="false"></div><div class="am-imap-pins"></div><div class="am-imap-loading">LOADING</div><div class="am-imap-time"></div>';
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
            el.addEventListener('click', (e) => { e.stopPropagation(); if (typeof p.onClick === 'function') p.onClick(p.id); });
            pinLayer.appendChild(el);
            return { x: p.x, y: p.y, el };
        });
        const pz = attach(stage, plane, W, H, { pins, pinSel: '.am-imap-pin' });
        const st = pz.st;
        // 尺寸照 MAPS（或現畫的 w/h）早就知道：掛上去當下先鋪好，別等圖片載完才縮放。
        //   以前等 onload 才 fit，從區域退回大地圖那一格大圖會先用原尺寸露出來、下一格才縮回去，看起來像被拉回原位
        pz.fit(true);

        // 載圖：先挑時段再載；載到才把 LOADING 拿掉，載不到交給 onFail（map_core 會退回原本的格子）。
        //   retime＝同一個舞台重挑時段：時段沒變就什麼都不做（不重載大圖），變了才換那張。
        let token = 0, curTime = '';
        const load = async () => {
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
            img.onload = () => { if (!st.alive || my !== token) return; loading.remove(); pz.fit(); };
            img.onerror = () => { if (!st.alive || my !== token) return; console.warn('[MapImage] 圖片載入失敗', opts.mapId, time); destroy(); if (typeof opts.onFail === 'function') opts.onFail(); };
            img.src = imageUrl(opts.mapId, time);
        };
        load();

        function destroy() {
            if (!st.alive) return;
            pz.destroy();
            img.onload = img.onerror = null;
            // 停掉還在下載的底圖：換成一張 1×1 的空白圖讓這次載入「做完」。
            //   🚨 不能 removeAttribute('src')：舞台這時通常已經被地圖 app 從畫面拆下來（重開地圖先清容器才 mount 新的），
            //   拆下來的 <img> 拿掉 src 後瀏覽器會一直留著它等「圖片更新」做完，連同整個地圖畫面、圓點和監聽都放不掉
            //   （10-20 手機記憶體巡查：每開一次地圖多 148 個節點、17 個監聽，快照追到 document 抓著這些沒有 src 的 <img>）
            img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
            stage.classList.remove('am-imap');
            if (active && active.stage === stage) active = null;
        }

        active = { stage, destroy, mapId: opts.mapId, sig: opts.sig || '', retime: () => { if (st.alive) load(); } };
        return active;
    }
    function destroyActive() { if (active) { try { active.destroy(); } catch (e) {} active = null; } }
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
        function paint() {
            if (st.frame || !st.alive) return;
            st.frame = requestAnimationFrame(() => {
                st.frame = 0;
                plane.style.transform = 'translate(' + st.px + 'px,' + st.py + 'px) scale(' + st.scale + ')';
                for (const p of pins) {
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
        function local(e) { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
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
            pointers.set(e.pointerId, local(e));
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
        if (win.ResizeObserver) { ro = new win.ResizeObserver(() => { if (!st.alive) return; if (st.auto) { fit(); return; } constrain(); paint(); }); ro.observe(stage); }

        function destroy() {
            if (!st.alive) return;
            st.alive = false;
            if (st.frame) cancelAnimationFrame(st.frame);
            stage.removeEventListener('pointerdown', onDown);
            stage.removeEventListener('pointermove', onMove);
            stage.removeEventListener('pointerup', onUp);
            stage.removeEventListener('pointercancel', onUp);
            stage.removeEventListener('wheel', onWheel);
            stage.removeEventListener('dblclick', onDbl);
            if (ro) { try { ro.disconnect(); } catch (err) {} }
            stage.classList.remove('dragging');
        }
        return { st, fit, zoomAt, center, paint, setPins(p) { pins = p || []; paint(); }, destroy };
    }

    win.AUREALIS_MAP_IMAGE = { has, pinsOf, mount, destroyActive, activeHandle, pickTime, imageUrl, attach, TIME_LABELS, BASE };
    if (win !== window) window.AUREALIS_MAP_IMAGE = win.AUREALIS_MAP_IMAGE;
    console.log('[PhoneOS] 載入奧瑞亞圖片地圖 (map_image V1.0)');
})();
