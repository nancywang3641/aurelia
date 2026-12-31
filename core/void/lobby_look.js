// 大廳家具「查看」：走近一件有字的家具，上面浮出一顆放大鏡小鈕（寫那件東西的名字）；
//   點了（或旁邊沒有人、沒有能開的家具時按 E／F）在家具上方出一兩句旁白，再點一次換下一則，走開就收掉。
// 字在 lobby_look_data.js（產生的，照場景 id → 家具圖檔名）。這支只管：這個場景哪幾件有字、主角離哪件最近、鈕和字放哪。
// 效能：位置判斷搭大廳舞台每一格本來就在跑的那一圈（lobby_stage.js 叫 near），自己不開計時器；
//   主角沒動就不重算；畫面上同一時間最多一顆鈕、一塊字。
(function () {
    const win = window.parent || window;
    const PAD = 60;          // 跟能開的家具同一個「搆得到」距離（lobby_stage.js 的 HS_PAD）
    const FLOOR_FAR = 30;    // 平貼地板的（地毯）人會站在上面：算遠一點，旁邊有別件就讓給別件
    const CAP_HALF = 190;    // 字那塊最寬 340，再留一點邊：中心不能比這個更靠地圖邊
    let M = null;            // { world, items:[{ o, rec }], mapW, near, chip, cap, lx, ly }

    function _esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
    // 家具現在的框（擺設模式挪過、縮放過就跟著變，所以每次現算）
    //   浮島上這件擺在別的地方：lobby_isle.js 用 place 給它在島上的框
    let _isle = null;   // 家具物件 → 框
    const _isleOn = () => !!(_isle && window.LobbyIsle && window.LobbyIsle.on);
    function _box(o) { if (_isleOn()) { const b = _isle.get(o); if (b) return b; } const s = o.s || 1; return { x: o.x, y: o.y, w: o.w * s, h: o.h * s }; }

    function mount(opt) {
        drop();
        const data = (win.LOBBY_LOOK || window.LOBBY_LOOK || {})[opt && opt.scene];
        if (!data || !opt.world || opt.isStatic) return;
        const items = [];
        (opt.layout || []).forEach(o => {
            if (!o || !o.file) return;
            let rec = data[o.file];
            if (rec && rec.same) rec = data[rec.same];
            if (rec && Array.isArray(rec.texts) && rec.texts.length) items.push({ o, rec });
        });
        if (items.length) M = { world: opt.world, items, mapW: opt.mapW || 1536, tone: 'lstage-look-' + String(opt.scene).replace(/[^a-z0-9]/gi, ''), near: null, chip: null, cap: null, lx: NaN, ly: NaN };
    }

    function drop() {
        if (!M) return;
        if (M.chip) M.chip.remove();
        if (M.cap) M.cap.remove();
        M = null; _isle = null;
    }

    function _hideCap() { if (M && M.cap) { M.cap.remove(); M.cap = null; } }

    function _set(it) {
        if (M.chip) { M.chip.remove(); M.chip = null; }
        _hideCap();
        M.near = it;
        if (!it) return;
        const b = _box(it.o);
        const el = document.createElement('div');
        el.className = 'lstage-look-chip ' + M.tone;   // 顏色跟著場景（跟那間能開的家具名牌同一組色）
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('aria-label', '查看' + it.rec.name);
        el.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i><span>' + _esc(it.rec.name) + '</span>';
        const top = b.y < 50 ? b.y + 46 : b.y;   // 家具頂到地圖上緣：鈕改放進家具裡面一點，不跑出畫面
        el.style.left = Math.round(b.x + b.w / 2) + 'px';
        el.style.top = Math.round(top) + 'px';
        el.addEventListener('click', (e) => { e.stopPropagation(); show(); });
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); show(); } });
        M.world.appendChild(el);
        M.chip = el;
        M.chipTop = top;
    }

    // 出下一則（同一件、同款的幾件共用一個輪到第幾則）
    function show() {
        if (!M || !M.near) return false;
        const it = M.near, rec = it.rec;
        const text = rec.texts[(rec._i || 0) % rec.texts.length];
        rec._i = ((rec._i || 0) + 1) % rec.texts.length;
        _hideCap();
        const b = _box(it.o);
        const el = document.createElement('div');
        el.className = 'lstage-look-cap ' + M.tone;
        el.setAttribute('role', 'status');
        el.innerHTML = '<b>' + _esc(rec.name) + '</b><span>' + _esc(text) + '</span>';
        const cx = Math.max(CAP_HALF, Math.min(M.mapW - CAP_HALF, b.x + b.w / 2));
        const below = M.chipTop < 170;   // 上面放不下：改放鈕的下面
        if (below) el.classList.add('is-below');
        el.style.left = Math.round(cx) + 'px';
        el.style.top = Math.round(below ? M.chipTop + 8 : M.chipTop - 44) + 'px';
        el.addEventListener('click', (e) => { e.stopPropagation(); _hideCap(); });
        M.world.appendChild(el);
        M.cap = el;
        return true;
    }

    // 每一格：最近、搆得到的那件浮出小鈕。busy＝正在講話、擺設模式、新玩家序章：一律不冒
    function near(p, busy) {
        if (!M) return;
        if (busy || !p) { if (M.near) _set(null); M.lx = NaN; return; }
        if (p.x === M.lx && p.y === M.ly) return;
        M.lx = p.x; M.ly = p.y;
        let best = null, bestD = Infinity;
        for (let i = 0; i < M.items.length; i++) {
            const o = M.items[i].o;
            if (o._plotOff || _isleOn() && !_isle.get(o)) continue;
            const b = _box(o), ry = b.y + b.h * 0.45, rh = b.h * 0.55;   // 下半截＝人站得到的那一帶
            const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.w));
            const dy = Math.max(ry - p.y, 0, p.y - (ry + rh));
            const d = Math.hypot(dx, dy) + (o.layer === 'floor' ? FLOOR_FAR : 0);
            if (d < (b.pad || PAD) && d < bestD) { bestD = d; best = M.items[i]; }
        }
        if (best !== M.near) _set(best);
    }

    win.LobbyLook = window.LobbyLook = {
        mount, drop, near,
        place: (at) => { if (!M) return; _isle = new Map(); M.items.forEach(it => { const b = at(it.o.file); if (b) _isle.set(it.o, b); }); M.lx = NaN; },
        act: show,                                   // 按鍵用：有東西可看就出字、回 true
        _peek: () => M ? { n: M.items.length, near: M.near ? M.near.rec.name : '', cap: !!M.cap, list: M.items.map(it => ({ name: it.rec.name, n: it.rec.texts.length, floor: it.o.layer === 'floor', box: _box(it.o) })) } : null,
    };
})();
