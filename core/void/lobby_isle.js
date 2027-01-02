// 🏝 大廳＝「浮島」：七個地方放在同一座島上，走過去就到，不用換畫面。
//   畫面＝core/isle/isle.js（本機浮島小樣包出來的一整支，放在獨立的框裡跑，變數和樣式都不會跟大廳打架）。
//   舊舞台（lobby_stage.js）照常掛著、在底下管事：講話、搭話泡泡、小劇場、能點的家具、名牌、旅人，只是圖不顯示；
//   它的世界層每格照島的鏡頭搬（FIT＝那間舊房間換到島上的位置和倍率），所以掛在上面的東西會落在島上對的地方。
//   主角由島帶著走，每格把位置換回舊房間的座標交給 leadPlayer；走進哪一間，舊舞台就換到那個場景（音樂、404 的皮、輸入框提示都跟著對）。
//   不在島上的場景（房間、公寓、廣場）、序章、演出、擺設模式：島藏起來停住，露出原本的舞台。
//   12-31 起大廳只有這個樣子（原本一間一張圖的已拿掉）；舊舞台那幾間的圖平常不下載，序章、演出要露出來時才叫 _b.paintArt 補。
(function () {
    'use strict';
    const HX = 1090;
    const ART = 'https://raw.githubusercontent.com/nancywang3641/sound-files/c7ae444e867692f22b90a719dd0e822944497d84/isle_v1/';
    // 舊房間（1536×1024）→ 島：x = cx + (X − 768)·s、y = y0 + Y·s；p＝島上叫什麼
    //   door＝手環傳送過來時站的地方（門裡面一步；404 有自己的碎掉過去，不用）
    const FIT = {
        hall:     { p: 'hall',     cx: HX,     y0: -222,   s: .7,  door: [1000, 372] },
        exchange: { p: 'exchange', cx: 0,      y0: -1006,  s: .52, door: [0, -560] },
        workshop: { p: 'hatter',   cx: HX * 2, y0: -1006,  s: .52, door: [HX * 2, -560] },
        tarot:    { p: 'bar',      cx: HX * 2, y0: -34,    s: .52, door: [HX * 2, 440] },
        cafe:     { p: 'cafe',     cx: 0,      y0: 43,     s: .42, door: [0, 455] },
        room404:  { p: '404',      cx: 1110,   y0: 688,    s: .55 },
    };
    // 能點的家具（跟舊舞台每個場景的 hotspots 一一對應）：k＝島上哪幾件（光照著它們的形狀），r＝[左, 上, 寬, 高]（島的座標；沒寫就照 k 量）
    //   每一間都隨時能點：人在那一間＝直接開，在別間＝走過去再開
    const VIO = 'rgba(176,140,255,.95)', BLUE = 'rgba(96,190,255,.95)', AMB = 'rgba(255,206,110,.95)', GRN = 'rgba(110,255,170,.95)';
    const SPOTS = [
        { s: 'hall', open: 'worldgate', n: '世界門', k: ['hcore'], r: [1000, -70, 180, 300], o: [1090, 58, 106, 116], t: 282, c: BLUE },   // o＝點得到的橢圓[中心x, 中心y, 半寬, 半高]：只有上面會轉的核心，圓檯不算；t＝名牌的底邊放到哪（圓檯上站得了人，名牌要在檯子下緣，不蓋到人）
        { s: 'cafe', open: 'shelfBook', n: '角色與世界書', r: [151, 80, 123, 99], cut: 'shelf', c: 'rgba(255,150,30,1)' },
        { s: 'cafe', open: 'cafeCounter', n: '菜單', r: [-256, 172, 40, 46], own: true },   // 光和點擊書咖那支自己有
        { s: 'exchange', open: 'exchange', n: '交易所', k: ['xcounter'], c: BLUE },
        { s: 'tarot', open: 'memory', n: '入座', k: ['bbar'], c: AMB },
        { s: 'workshop', open: 'workshop', n: '開始造物', k: ['wloomBase', 'wloomOrb'], c: VIO },
        { s: 'room404', open: 'store', n: '黑市', k: ['4spool'], c: GRN, dark: true },
        { s: 'room404', open: 'chaos', n: '混沌片場', k: ['4desk'], c: GRN, dark: true },
    ];
    // 有「查看」文字的家具換到島上哪裡（lobby_look.js 照這個位置浮放大鏡）：字串＝島上那件，陣列＝框
    const LOOK = {
        cafe: { teatable: [195, 235, 52, 30] }, hall: { deco_02: 'hplant' },
        room404: { banner: [794, 800, 42, 62], servers: '4rackA', bed_: '4bed', floorbox: '4box', sign: '4sign', handheld: '4spool', crate: '4crate' },
        tarot: { curio: 'bcurio', wall_picture: [1808, 117, 18, 70] },
        workshop: { workbench: 'wbench', crate: 'wgum', shelf: 'wshelf' },
    };
    // 書咖裡擺了什麼（布置改了就存；本來就有的 own＝收起來不退錢、可以再擺）。樓上、第二位店員買了沒也在這格
    const ROOM_KEY = 'lobby_cafe_room_v1', ROOM = [['rug', 1, 224, 246], ['sofa2', 1, 250, 222], ['tea', 1, 222, 266], ['table', 1, 34, 252], ['table', 1, 112, 322], ['table', 1, -104, 322], ['lowcab', 1, -276, 288], ['ficus', 1, -304, 334], ['easel', 1, 308, 324], ['plant', 1, 290, 264], ['obench', 1, -84, 440], ['tub', 1, -56, 474], ['tub', 1, -350, 476], ['tub', 1, 350, 476], ['table', 1, -222, 322], ['table', 1, 236, 322], ['bar', 1, -288, 380], ['bar', 1, -168, 380], ['bar', 1, 288, 380], ['bar', 1, 168, 380], ['sofa1', 1, 156, 234], ['parasol', 1, -276, 462], ['parasol', 1, 270, 462], ['long', 2, -204, 234], ['long', 2, -204, 294], ['trolley', 1, 136, 181], ['booth', 2, 270, 342], ['booth', 2, 138, 336], ['booth', 2, -270, 348], ['booth', 2, -138, 348], ['long', 2, -12, 270]];
    function room() {
        try { const s = localStorage.getItem(ROOM_KEY); if (s && Array.isArray(JSON.parse(s).items)) return s; } catch (e) {}
        return JSON.stringify({ items: ROOM.map((q, i) => ({ id: 'i' + i, t: q[0], f: q[1], x: q[2], y: q[3], own: 1 })), up: true, crew: false, trolley: 1, menuSeen: true, shopSeen: true, ordSeen: true });
    }
    let roomWas = '';
    function saveRoom(str) {
        try { const s = JSON.parse(str), v = JSON.stringify({ items: s.items, up: !!s.up, crew: !!s.crew, trolley: 1, stash: s.stash || {}, menuSeen: true, shopSeen: true, ordSeen: true }); if (v === roomWas) return; if (window.AUI.lsSet(ROOM_KEY, v, '書咖的布置')) roomWas = v; } catch (e) { console.warn('[LobbyIsle] 書咖的布置沒存到', e); }
    }
    // 買家具用書咖帳戶真的錢（跟櫃檯窗同一本帳）
    let coin = null;
    const cafe = () => window.OS_CAFE && window.OS_CAFE._b, purse = async () => { try { coin = (await window.OS_CAFE.getFund()).coins; } catch (e) { coin = null; } };
    const pay = (n) => cafe() ? cafe().locked(async () => { const f = await cafe().fundLoad(); if (n < 0 && f.coins + n < 0) { coin = f.coins; return false; } f.coins += n; f._why = 'gear'; await cafe().set('fund', f); coin = f.coins; return true; }).catch(e => { console.warn('[LobbyIsle] 書咖帳戶沒寫成', e); return null; }) : Promise.resolve(null);
    const BOSS = { alice: 'alice', rabbit: 'rabbit', hatter: 'hatter', zhiwei: 'zhiwei', cheshire: 'cheshire', ying: 'ying' };
    const LB = () => window.LobbyStage, B = () => window.LobbyStage && window.LobbyStage._b;
    const $left = () => document.querySelector('.lobby-left');
    let fr = null, I = null, on = false, building = false, want = null, wantT = 0, target = null, music = '', musicT = 0, dishes = null, failed = 0, triedT = 0;

    function fits() {
        const b = B(); if (!b || !b.S.active || !FIT[b.S.scene]) return false;
        const L = window.LobbyIntro;
        return !b.S.edit && !b.S.cutscene && !(L && (L.busy || L.blocksExits));
    }

    // ── 開島：一個框，開了就留著，換場景不拆 ──
    function build() {
        const left = $left(), root = left && left.querySelector('.lstage-root');
        if (fr || building || !root || failed) return;
        building = true; triedT++;
        const base = window.AURELIA_EXT_BASE || './scripts/extensions/third-party/my-tavern-extension';
        const abs = u => new URL(u, document.baseURI).href, v = '?v=' + encodeURIComponent(window._AURELIA_VERSION || window.AURELIA_VERSION || '1');
        fr = document.createElement('iframe');
        fr.className = 'lisle-frame'; fr.title = '浮島'; fr.setAttribute('allow', 'autoplay'); fr.tabIndex = -1;
        fr.srcdoc = '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
            '<link rel="stylesheet" href="' + abs(base + '/core/isle/isle.css') + v + '"></head><body class="host">' +
            '<script>window.HOST=parent.LobbyIsle.host;window.ISLE_ART=HOST.art;<\/script>' +
            '<script src="' + abs(base + '/core/isle/isle.js') + v + '" onerror="HOST.fail()"><\/script></body></html>';
        left.insertBefore(fr, root);
        const n = triedT; setTimeout(() => { if (building && n === triedT) host.fail(); }, 60000);
    }
    // 島還沒好：放等待的動畫；沒讀到：給一顆重新讀取（不退回舊圖）。舊舞台這時候不露出來
    function waiting() {
        const left = $left(), b = B(); if (!left || !b) return;
        const yes = b.S.active && !!FIT[b.S.scene] && !on && fits(); left.classList.toggle('lstage-isle-wait', yes);
        if (b.S.active && FIT[b.S.scene] && !on && !yes) b.paintArt();   // 序章、演出：露出舊舞台，圖這時候才拿
        let e = left.querySelector('.lisle-wait'); if (!yes) { if (e) e.remove(); return; }
        const k = failed ? 'bad' : 'load'; if (e && e.dataset.k === k) return;
        if (!e) { e = document.createElement('div'); e.className = 'lisle-wait'; left.insertBefore(e, left.firstChild); }
        e.dataset.k = k; e.innerHTML = failed ? '<div class="lisle-wait-box"><p>大廳沒讀到，可能是網路不穩。</p><button type="button">重新讀取</button></div>' : window.AureliaSeek ? window.AureliaSeek.html('mid', { px: 84 }) : '';
        const btn = e.querySelector('button'); if (btn) btn.addEventListener('click', () => { failed = 0; waiting(); build(); });
    }
    function drop() {
        show(false);
        if (fr) { try { fr.contentWindow.ISLE.away = true; } catch (e) {} fr.remove(); }
        fr = I = null; building = false; target = null;
    }
    function show(yes) {
        const left = $left();
        if (on === yes && (!left || left.classList.contains('lstage-isle') === yes)) return;
        const was = on;
        on = yes;
        if (left) left.classList.toggle('lstage-isle', yes);
        if (I) I.away = !yes;
        const b = B();
        if (yes && !was && b && b.S.player) enter(b.S.scene, false);
        if (!yes && b && b.S.active) { b.S.leadT = 0; b.fitCamera(); if (b.S.player) b.placeActor(b.S.player); }
    }
    // 人放到那一間（剛打開、從房間或公寓回來）：鏡頭直接擺好，不用飛
    function enter(scene) {
        const f = FIT[scene], p = I && I.places.find(q => q.id === f.p);
        if (!p) return;
        I.put(scene === 'hall' ? 1000 : p.to[0], scene === 'hall' ? 372 : p.to[1]); I.look(f.p); target = null; want = null;
    }

    // ── 每格：島畫完叫一次 ──
    const at = (x, y) => y > 640 ? 'room404' : Math.abs(x) < 384 && y > -330 && y < 476 ? 'cafe' : Math.abs(x) < 400 && y < -540 ? 'exchange' :
        Math.abs(x - 2 * HX) < 400 && y < -540 ? 'workshop' : Math.abs(x - 2 * HX) < 400 && y > -30 && y < 448 ? 'tarot' : Math.abs(x - HX) < 600 && y > -160 && y < 400 ? 'hall' : '';
    const toOld = (f, x, y) => [(x - f.cx) / f.s + 768, (y - f.y0) / f.s], toIsle = (f, x, y) => [f.cx + (x - 768) * f.s, f.y0 + y * f.s];
    function frame(cam, me) {
        const b = B(); if (!on || !b || !b.S.root || !me) return;
        const S = b.S, f = FIT[S.scene], x = me.x / 2.5, y = me.y / 2.5, now = performance.now();
        if (!f) return;
        const old = toOld(f, x, y);
        b.leadPlayer(old[0], old[1]);
        camera(b, f, cam);
        if (S.player) { S.player.walking = !!me.walking; S.player.dir = dirOf(me); }
        people(b, f);
        keys(b);
        // 走進哪一間：待一下才換，門口來回踩不會一直換
        const here = at(x, y);
        if (target) { if (here === target || !me.walking && now - wantT > 6000) target = null; }
        else if (here && here !== S.scene && !S.talkTarget && !I.hop) {
            if (want !== here) { want = here; wantT = now; }
            else if (now - wantT > 450) { want = null; swap(here); }
        } else want = null;
        song(here ? S.scene : 'hall', now);
    }
    // 走在路上、花園：放大廳那首當緩衝，滿兩秒才換
    function song(k, now) {
        if (k !== music) { if (musicT < 0) musicT = now; if (now - musicT > 2000) { music = k; musicT = -1; try { window.VoidAmbient && window.VoidAmbient.setScene(k, true); } catch (e) {} } } else musicT = -1;
    }
    function camera(b, f, cam) {
        zoomNow = cam.z;
        const S = b.S, z = cam.z * f.s, w = fr.clientWidth, h = fr.clientHeight;
        const tf = 'translate(' + (w / 2 + (f.cx - 768 * f.s - cam.x) * cam.z).toFixed(2) + 'px,' + (h / 2 + (f.y0 - cam.y) * cam.z).toFixed(2) + 'px) scale(' + z.toFixed(4) + ')';
        S.scale = z;
        if (S._isleTf === tf && S.world.style.transform === tf) return;
        S._isleTf = tf; S._camX = S._camY = null; S.scale = z;
        S.world.style.transform = tf;
        const k = ((w < 600 ? .8 : .92) / z).toFixed(2);   // 泡泡、名牌不跟著房間縮小
        if (S._isleK !== k) { S._isleK = k; S.world.style.setProperty('--isle-k', k); }
    }
    const dirOf = n => n.face === 'back' ? 3 : n.face === 'side' ? (n.mir ? 2 : 1) : 0;

    // ── 小人的圖：舊舞台那幾種（走路圖、三面、單張）都換成島上畫得出來的一格 ──
    const PIC = new Map(), WALK = [0, 1, 2, 1];
    // 不倒翁的原圖一格四百多高，在島上只有五六十點：一次縮七倍畫布會跳著取點，邊緣一粒一粒。先一半一半縮到不小於要畫的大小，再交給島畫
    //   box＝記縮好那張的地方、key＝哪一格（站著呼吸那層每換一格才重縮）、tall＝原圖裡人多高
    let zoomNow = 1;
    function half(src, box, key, tall) {
        let n = 0; const need = 47 * zoomNow * Math.min(2, window.devicePixelRatio || 1);
        while (n < 4 && tall / (2 << n) >= need) n++;
        if (!n) return src;
        const id = key + '|' + n; if (key && box.id === id) return box.cv;   // 正在跟他講話那段是每格現算、沒有格號：不記
        let w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, from = src;
        for (let i = 0; i < n; i++) {
            const cv = i === n - 1 ? box.cv || (box.cv = document.createElement('canvas')) : document.createElement('canvas'), W = Math.max(1, Math.round(w / 2)), H = Math.max(1, Math.round(h / 2));
            cv.width = W; cv.height = H; cv.getContext('2d').drawImage(from, 0, 0, W, H);
            if (from !== src) from.width = from.height = 0;
            from = cv; w = W; h = H;
        }
        box.id = id; return box.cv;
    }
    function pic(url, cols, rows) {
        let e = PIC.get(url); if (e) return e.ok ? e : null;
        e = { ok: false }; PIC.set(url, e);
        const im = new Image(); if (!/^data:|^blob:/.test(url)) im.crossOrigin = 'anonymous';
        im.onload = () => {
            const w = im.naturalWidth / cols, h = im.naturalHeight / rows, cw = 80, ch = Math.max(1, Math.round(h * 80 / w)); let L = 0, R = cw, T = 0, D = ch;
            try {   // 量看得到的那塊：腳底、中線、多高（圖四周多半留白）
                const c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d', { willReadFrequently: true });
                g.drawImage(im, cols > 1 ? w : 0, 0, w, h, 0, 0, cw, ch); const d = g.getImageData(0, 0, cw, ch).data; L = cw; R = 0; T = ch; D = 0;
                for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (d[(y * cw + x) * 4 + 3] > 40) { if (x < L) L = x; if (x > R) R = x; if (y < T) T = y; if (y > D) D = y; }
                if (R <= L || D <= T) { L = 0; R = cw; T = 0; D = ch; }
            } catch (e2) {}
            const k = w / cw; Object.assign(e, { im, w, h, cx: (L + R) / 2 * k, foot: (D + 1) * k, tall: (D - T + 1) * k, ok: true });
        };
        im.onerror = () => PIC.delete(url); im.src = url;
        if (PIC.size > 60) { const k = PIC.keys().next().value; if (k !== url) PIC.delete(k); }
        return null;
    }
    // 站著會呼吸、眨眼的那層（不倒翁 lobby_doll_cut.js、衣櫥 lobby_ember.js 各畫在自己的畫布上，框跟走路圖那一格一樣大）：島直接拿那張畫布來畫，舞台上那張不顯示
    function live(a) {
        const D = a._dollLive, E = a._ember;
        if (D && D.on && !D.sit && D.cv && D.cv.width) return D.cv;
        if (E && E.on && E.bmp && E.drawn && E.el && E.el.firstChild && E.el.firstChild.width) return E.el.firstChild;
        return null;
    }
    // 坐在椅子上（側面那種椅子）：不倒翁用切好的頭身坐姿（lobby_doll_cut.js），衣櫥的用衣櫥自己的坐姿；都沒有的把腿收掉
    const seatPics = new WeakMap();
    function seated(a, g, tall) {
        const D = a._dollLive, E = a._ember, flip = !g.mir;
        if (D && D.parts && D.parts.S && D.parts.S.side && D.parts.S.side.img && a.sheet) {
            let c = seatPics.get(D.parts); if (!c) { try { c = window.LobbyDollCut.drawSeat(document.createElement('div'), { el: { style: {} }, h: a.h }, D.parts, { sx: 0, sy: 0, right: true }); } catch (e) { c = null; } if (c) seatPics.set(D.parts, c); }
            const m = /url\("?(.+?)"?\)/.exec(a.el.style.backgroundImage || ''), e = m && pic(m[1], 3, 4);
            if (c && e) return { im: c, q: [0, 0, c.width, c.height, -Math.round(c.width * .3), -Math.round(c.height * .8)], K: tall / (e.tall * D.parts.film.fh / e.h), flip, dy: -3 };
        }
        if (E && E.ready && window.LobbyEmber.sitFrame) { const f = window.LobbyEmber.sitFrame(E); if (f) return { im: f.img, q: [0, 0, f.img.width, f.img.height, -f.img.width / 2, -f.img.height * f.hip], K: tall / (f.body * f.img.height), flip: g.mir, dy: -3 }; }
        return null;
    }
    const SHADE = /doll_shade_([mf])\.webp/;
    // 十二位那套小人裡也有的住民：跟島上的管理員同一批拍的（浮島小樣 art/ppl），不用舊走路圖；使用者自己換過造型的照他換的
    const OWN_ART = 'https://raw.githubusercontent.com/nancywang3641/sound-files/74c2dc2834771c64bbb39062290a7bb595125bee/isle_v1/ppl/', OWN = { ray: 'rey', dan: 'daniel' }, OWNPIC = {}, OLDWALK = /lobby_(ray|dan)_walk/;
    function own(a, dir, walking) {
        const m = a.sheet && OLDWALK.exec(a.el.style.backgroundImage || ''), id = m && OWN[m[1]]; if (!id) return null;   // 身上還是內建的舊走路圖才換
        let e = OWNPIC[id];
        if (!e) {
            e = OWNPIC[id] = { ok: false }; const im = new Image(); im.crossOrigin = 'anonymous';
            Promise.all([fetch(OWN_ART + id + '.json').then(r => r.ok ? r.json() : Promise.reject(new Error(r.status))), new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('圖載不到')); im.src = OWN_ART + id + '.webp'; })])
                .then(([d]) => Object.assign(e, { r: d.r, im, ok: true })).catch(x => console.warn('[浮島] 小人圖', id, x));
        }
        if (!e.ok) return null;   // 還沒載到、載不到：先用舊走路圖
        const L = e.r[(walking ? 'walk|' : 'idle|') + ['front', 'side', 'sideR', 'back'][dir || 0]], t = performance.now();
        return { im: e.im, q: L[Math.floor(walking ? t / 68 : t / 500 + m[1].length) % L.length], K: .347 };
    }
    function sprite(a, dir, walking, g) {
        if (!a || !a.el) return null;
        const mine = own(a, dir, walking); if (mine) return mine;
        const sh = !a.sheet && !a.views && SHADE.exec(a.el.currentSrc || a.el.src || '');
        if (sh) return { shade: sh[1], walk: walking, face: g ? '' : dir === 3 ? 'back' : dir ? 'side' : 'front', mir: dir === 2 };
        const tall = a._hasLook || a._hk || a._ember || a._dollLive ? 44 : 47;   // 島上的人站著大約 44 高
        const sit = g && g.sat && g.act === 'sit' && seated(a, g, tall); if (sit) return sit;
        const v = !walking && live(a);
        if (a.sheet) {
            const m = /url\("?(.+?)"?\)/.exec(a.el.style.backgroundImage || ''), e = m && pic(m[1], 3, 4); if (!e) return null;
            if (v) { const D = a._dollLive, s = D && D.cv === v ? half(v, D._half || (D._half = {}), String(D._fk), e.tall * v.height / e.h) : v, p = s.width / e.w, q = s.height / e.h; return { im: s, q: [0, 0, s.width, s.height, -e.cx * p, -e.foot * q], K: tall / (e.tall * q) }; }
            const c = walking ? WALK[Math.floor(performance.now() / 150) % 4] : 1, im = half(e.im, e.half || (e.half = {}), 'a', e.tall), r = (im.naturalWidth || im.width) / (e.im.naturalWidth || 1), w = e.w * r, h = e.h * r;
            return { im, q: [c * w, dir * h, w, h, -e.cx * r, -e.foot * r], K: tall / (e.tall * r) };
        }
        const k = a.views ? (dir === 3 ? 'back' : dir ? 'side' : 'front') : '', url = a.views ? a.views[k] : a.el.currentSrc || a.el.src, e = url && pic(url, 1, 1), f = a.views ? pic(a.views.front, 1, 1) : e;
        if (!e || !f) return null;
        return { im: e.im, q: [0, 0, e.w, e.h, -e.cx, -e.foot], K: tall / f.tall, flip: a.views ? dir === 1 : dir === 2 || dir !== 1 && !!a.flip, bob: true };
    }
    // 管理員用島上自己的小人，舊舞台那位跟著他站的位置；其他人（旅人、住戶）照舊舞台算的位置畫到島上
    function people(b, f) {
        const L = [];
        for (const n of b.S.npcs) {
            const boss = BOSS[n.key] && I.boss(BOSS[n.key]);
            n.h = 64 / f.s; n.talkR = 104 / f.s;   // 搆得到的距離照島上的人算（櫃檯後面的也搆得到）
            if (boss) { const p = toOld(f, boss.x / 2.5, boss.y / 2.5); if (n.x !== p[0] || n.y !== p[1]) { n.x = p[0]; n.y = p[1]; n.dest = null; b.placeNpcExtras(n); } continue; }
            if (n._isleOff) continue;
            const g = n._sit && I.guest(n.key || n.name);
            if (g && g.self) {   // 島帶著他走、坐：位置跟島的
                const o = toOld(f, g.x / 2.5, g.y / 2.5); if (n.x !== o[0] || n.y !== o[1]) { n.x = o[0]; n.y = o[1]; b.placeNpcExtras(n); } n.dest = null;
                L.push({ key: n.key || n.name, name: n.name, x: g.x / 2.5, y: g.y / 2.5, ext: q => sprite(n, dirOf(q), q.walking, q) }); continue;
            }
            let p = toIsle(f, n.x, n.y);
            // 舊房間能站的地方，島上可能擺了東西：站著的人挪到最近的空地（走動中的不管，免得一頓一頓）
            //   已經在畫面上的用走的過去，不要一下子跳開
            if (n.walking || n.follow || b.S.talkTarget === n || n._theaterFrozen) n._go = null;
            else if (n._go) {
                const g = n._go, vx = g[0] - p[0], vy = g[1] - p[1], d = Math.hypot(vx, vy), k = Math.min(1, Math.min(.1, (performance.now() - g[2]) / 1000) * 46 / (d || 1)); g[2] = performance.now();
                p = [p[0] + vx * k, p[1] + vy * k]; const o = toOld(f, p[0], p[1]); n.x = o[0]; n.y = o[1]; b.placeNpcExtras(n); n._isleX = n.x; n._isleY = n.y;
                if (k >= 1) n._go = null; else { const dir = Math.abs(vx) >= Math.abs(vy) ? (vx < 0 ? 1 : 2) : vy < 0 ? 3 : 0; if (n.sheet || n.views) n.dir = dir; L.push({ key: n.key || n.name, name: n.name, x: p[0], y: p[1], ext: () => sprite(n, dir, true) }); continue; }
            }
            else if (n._isleX !== n.x || n._isleY !== n.y) {
                const q = standAt(p[0], p[1]);
                if (q && n._isleSeen) n._go = [q[0], q[1], performance.now()];
                else { if (q) { const o = toOld(f, q[0], q[1]); n.x = o[0]; n.y = o[1]; p = q; b.placeNpcExtras(n); } n._isleX = n.x; n._isleY = n.y; }
            }
            n._isleSeen = true;
            L.push({ key: n.key || n.name, name: n.name, x: p[0], y: p[1], ext: () => sprite(n, n.dir != null && (n.sheet || n.views) ? n.dir : 0, n.walking) });
        }
        I.sync(L);
    }
    function keys(b) {
        const S = b.S, K = S.keys; let x = 0, y = 0;
        if (!S.talkTarget) { if (K.arrowleft || K.a) x--; if (K.arrowright || K.d) x++; if (K.arrowup || K.w) y--; if (K.arrowdown || K.s) y++; if (S.joy && (S.joy.x || S.joy.y)) { x = S.joy.x; y = S.joy.y; } }   // 觸控的圓形滑桿蓋過方向鍵
        I.push(x, y);
    }
    function talk(n) {
        const b = B(), old = b && b.S.npcs.find(o => n.host === o.key || BOSS[o.key] === n.host || n.host === (o.key || o.name));
        if (!old) return false;
        // 點人不直接開聊：走到他旁邊，頭上的泡泡冒出來，點泡泡（或按 E）才開始講話
        const me = I.me();
        if (b.S.talkTarget) { if (b.S.talkTarget === old) return true; LB().endTalk(); }
        if (Math.hypot(me.x - n.x, me.y - n.y) > 2.5 * 84) I.go(n.x / 2.5, n.y / 2.5 + 40);
        return true;
    }

    // ── 換場景 ──
    function swap(scene) { const b = B(); if (!b || b.S.scene === scene) return; b.swapScene(scene, null, 'player'); }
    // goScene 先問這裡：島上到島上＝走過去（遠的小跑、404 碎掉過去），回 true 表示接手了
    //   how＝'door'：手環點的，不走過去，直接出現在門口
    function go(to, how) {
        if (!on || !I) return false;
        if (!FIT[to]) { show(false); return false; }
        const p = I.places.find(q => q.id === FIT[to].p);
        target = to; wantT = performance.now(); want = null;
        swap(to); if (how !== 'door' || !FIT[to].door || I.me().y / 2.5 > 640 || !I.warp(FIT[to].p, ...FIT[to].door)) I.visit(p);   // 人在 404：照舊碎掉再出現
        return true;
    }

    // ── 舊舞台換好場景、掛好之後叫一次 ──
    function sync() {
        const b = B(); if (!b) return;
        if (!fr) build();
        show(!!I && fits()); waiting();
        if (on) { spots(b); mapBtn(b); decoBtn(b); }
    }
    // 看整座島／拉近回來
    function mapBtn(b) {
        const root = b.S.root; if (!root || root.querySelector('.lisle-map-btn')) return;
        const e = document.createElement('button'); e.type = 'button'; e.className = 'lisle-map-btn'; e.title = '看整座島'; e.setAttribute('aria-label', '看整座島');
        e.innerHTML = '<i class="fa-solid fa-map"></i>'; e.addEventListener('click', () => { try { fr.contentWindow.document.getElementById('zoom').click(); } catch (x) {} });
        root.appendChild(e);
    }
    const rectOf = (k, r) => r || (k && I && I.rect ? k.map(q => I.rect(q)).filter(Boolean).reduce((a, q) => { if (!a) return q; const x = Math.min(a[0], q[0]), y = Math.min(a[1], q[1]); return [x, y, Math.max(a[0] + a[2], q[0] + q[2]) - x, Math.max(a[1] + a[3], q[1] + q[3]) - y]; }, null) : null);
    // 書咖的「布置」：開著的時候島蓋到最上面，手環和右邊那排先讓開
    function decoBtn(b) {
        const root = b.S.root, old = root && root.querySelector('.lisle-deco-btn'); if (!root) return;
        if (b.S.scene !== 'cafe') { if (old) old.remove(); return; } if (old) return;
        const e = document.createElement('button'); e.type = 'button'; e.className = 'lisle-deco-btn'; e.title = '布置'; e.setAttribute('aria-label', '布置書咖'); e.innerHTML = '<i class="fa-solid fa-couch"></i>';
        e.addEventListener('click', async () => { if (LB()._S.talkTarget) LB().endTalk(); await purse(); I.stop(); I.look('cafe'); fr.contentWindow.BK.deco(); $left().classList.add('lisle-deco'); fr.contentWindow.focus(); });
        root.appendChild(e);
    }
    function spots(b) {
        const f = FIT[b.S.scene];
        for (const p of SPOTS) if (!p.r) p.r = rectOf(p.k);
        for (const h of b.S.hotspots || []) {
            if (h._isle) continue;
            h._isle = true; h.reach = Math.max(h.reach || 0, 78 / f.s - 60);   // 島上人小、櫃檯前多一圈欄杆：搆得到的距離照島上的人算
            const q = SPOTS.find(q => q.s === b.S.scene && q.open === h.open), r = q && q.r; if (!r) continue;
            const p = toOld(f, r[0], r[1]);
            h.box = { x: p[0], y: p[1], w: r[2] / f.s, h: r[3] / f.s };
            Object.assign(h.el.style, { left: h.box.x + 'px', top: h.box.y + 'px', width: h.box.w + 'px', height: (q.t ? (q.t - r[1]) / f.s : h.box.h) + 'px' });
        }
        const L = LOOK[b.S.scene]; if (L && window.LobbyLook && window.LobbyLook.place) window.LobbyLook.place(file => {
            const k = Object.keys(L).find(k => file.indexOf(k === 'bed_' ? 'obj_bed_' : k) >= 0), v = k && L[k], r = v && rectOf([v], Array.isArray(v) ? v : null); if (!r) return null;
            const p = toOld(f, r[0], r[1]); return { x: p[0], y: p[1], w: r[2] / f.s, h: r[3] / f.s, pad: 70 / f.s };
        });
    }
    // 島上這一點有沒有能點的家具（講話中、序章不給點）
    function spotAt(x, y) {
        const b = B(); if (!on || !b || b.S.talkTarget || window.LobbyIntro && window.LobbyIntro.blocksExits) return null;
        return SPOTS.find(p => !p.own && p.r && (p.o ? ((x - p.o[0]) / p.o[2]) ** 2 + ((y - p.o[1]) / p.o[3]) ** 2 < 1 : x > p.r[0] && x < p.r[0] + p.r[2] && y > p.r[1] && y < p.r[1] + p.r[3])) || null;
    }
    // 書咖櫃檯（菜單）：範圍跟書咖那支的 inBar 一樣
    const BAR = [-254, 172, 182, 76], onBar = (x, y) => !!on && x > BAR[0] && x < BAR[0] + BAR[2] && y > BAR[1] && y < BAR[1] + BAR[3];
    // 小人站在這裡會不會擋到能點的家具（人大約寬 34、高 50；緊貼在後面也算：人被擋住、名字會壓到家具的名牌）
    const blocksSpot = (x, y) => SPOTS.concat({ r: BAR }).some(p => p.r && x + 17 > p.r[0] && x - 17 < p.r[0] + p.r[2] && y > p.r[1] - 16 && y - 50 < p.r[1] + p.r[3]);
    // 站著的人該挪去哪：腳下有東西、或擋到能點的家具，就找同一間裡最近的空地；不用挪回 null
    function standAt(x, y) {
        const W = fr.contentWindow.ISWalk, free = (a, c) => W.free(1, a, c), room = at(x, y);
        if (free(x, y) && !blocksSpot(x, y)) return null;
        for (let r = 12; r < 260; r += 12) for (let i = 0; i < 20; i++) {
            const a = Math.PI / 2 + i * Math.PI / 10 * (i % 2 ? 1 : -1), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r;
            if (at(X, Y) === room && !blocksSpot(X, Y) && free(X, Y) && free(X + 8, Y) && free(X - 8, Y)) return [X, Y];
        }
        return I.clear(x, y);
    }
    // 空椅子：滑過去浮「坐下」，點了走過去坐；坐著的那張再點一次站起來
    function chairAt(x, y) { const b = B(); return on && b && !b.S.talkTarget && I.seatAt ? I.seatAt(x, y) : null; }
    // 滑鼠滑到家具：浮出來的就是走近時那一塊名牌，不另外畫；滑著別件的時候，走近的那塊先收起來
    const chipOf = p => { const b = B(); return p && p.s && b && b.S.scene === p.s && (b.S.hotspots || []).find(h => h.open === p.open) || null; };
    let hovEl = null;
    function hoverChip(p) {
        const h = chipOf(p), e = h && h.el, l = $left(); if (l) l.classList.toggle('lisle-hov', !!p);
        if (e === hovEl) return; if (hovEl) hovEl.classList.remove('is-hov'); hovEl = e || null; if (e) e.classList.add('is-hov');
    }
    function overAt(x, y) { const p = spotAt(x, y) || onBar(x, y) && !(B() && B().S.talkTarget) && SPOTS.find(q => q.own) || null; hoverChip(p); if (p) return p; const s = chairAt(x, y); return s ? { n: s.by ? '站起來' : '坐下', r: [s.x - 15, s.y - 24, 30, 36], tag: [s.x, s.y - (s.by ? 52 : 30)], dark: B().S.scene === 'room404' } : null; }
    // 書裡的角色會自己去坐一陣子（書咖和大廳），講話、演小劇場、跟著走的不動
    const SITTER = /^(jr_|bk_)/; let sitT = 0;
    function sitters(b) {
        const now = Date.now(), f = FIT[b.S.scene], at = { cafe: 'cafe', hall: 'hall' }[b.S.scene]; if (!f) return;
        for (const n of b.S.npcs) { if (!n._sit) continue; const g = I.guest(n.key || n.name); if (!g || !g.self) { n._sit = 0; continue; } if (now > n._sit && b.S.talkTarget !== n && !n._theaterFrozen || n.follow) { I.guestUp(n.key || n.name); } }
        if (!at || now < sitT) return; const quick = !sitT || b.S.scene !== sitters.at; sitters.at = b.S.scene; sitT = now + (quick ? 4000 : 20000); if (quick) return;
        for (const n of b.S.npcs) if (SITTER.test(n.key || '') && !n._sit && !n.follow && !n.decider && !n._theaterFrozen && b.S.talkTarget !== n && !n._isleOff && Math.random() < .4 && I.guestSit(n.key || n.name, at)) n._sit = now + 60000 + Math.random() * 90000;
    }
    function openSpot(p) {
        const press = () => { const b = B(), h = on && b && b.S.scene === p.s && (b.S.hotspots || []).find(h => h.open === p.open); if (h) h.el.click(); };
        if (B().S.scene === p.s && !target) { I.stop(); press(); return; }
        go(p.s); I.then(press);
    }
    // 右鍵（手機長按）小人＝換裝、對話紀錄那張小選單，跟原本一樣
    function actorAt(cx, cy) {
        const b = B(), f = b && FIT[b.S.scene]; if (!on || !f) return null;
        const [x, y] = I.world(cx, cy), hit = (X, Y) => Math.abs(x - X) < 19 && y > Y - 54 && y < Y + 5, me = I.me();
        if (me && hit(me.x / 2.5, me.y / 2.5)) return b.S.player;
        return b.S.npcs.find(n => !n._isleOff && hit(...toIsle(f, n.x, n.y))) || null;
    }
    let pressed = false, eat = false;   // eat＝這一下是右鍵、或拿來關小選單的：不走路也不點人
    function dress(cx, cy) {
        const a = actorAt(cx, cy); if (!a || !window.LobbyDress) return false;
        const r = fr.getBoundingClientRect(); window.LobbyDress.openMenu(a, r.left + cx, r.top + cy); return true;
    }
    function wireDress(w) {
        let t = 0, X = 0, Y = 0; const off = () => { clearTimeout(t); t = 0; };
        // 框裡的點擊外面聽不到：照樣往外報一聲，「點旁邊就收」的小選單、小窗才收得掉
        const tell = (k) => w.addEventListener(k, () => { try { fr.dispatchEvent(k === 'click' ? new MouseEvent('click', { bubbles: true }) : new PointerEvent(k, { bubbles: true })); } catch (e) {} }, true);
        w.addEventListener('pointerdown', e => { const b = B(); eat = e.button === 2 || !!(b && b.S.menuEl); }, true); tell('pointerdown'); tell('click');
        w.addEventListener('contextmenu', e => { e.preventDefault(); if (!pressed) dress(e.clientX, e.clientY); });
        w.addEventListener('pointerdown', e => { off(); pressed = false; if (e.pointerType !== 'touch' || !e.isPrimary) return; X = e.clientX; Y = e.clientY; t = setTimeout(() => { t = 0; pressed = dress(X, Y); }, 450); }, true);
        w.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - X, e.clientY - Y) > 12) off(); }, true);
        for (const k of ['pointerup', 'pointercancel']) w.addEventListener(k, off, true);
    }
    setInterval(() => {
        const b = B(); if (!b) return;
        if (b.S.active && FIT[b.S.scene] && !fr) build();
        waiting(); if (!I) return;
        const ok = b.S.active && fits();
        if (ok !== on) show(ok);
        const left = $left(); if (left && left.classList.contains('lisle-deco') && !(on && fr.contentWindow.BK.edit)) left.classList.remove('lisle-deco');
        { const L = $left(), m = I.me && I.me(); if (L) L.classList.toggle('lisle-sat', !!(on && m && m.sat)); }
        if (on && !b.stageHidden()) sitters(b);
        if (on) { I.away = b.stageHidden(); if (I.away) I.push(0, 0); }
    }, 300);

    // ── 島那邊叫的 ──
    // 書咖推車上的作物圖：跟後院借畫圖那兩支
    const crops = () => { try { return window.OS_FARM && window.OS_FARM.art ? window.OS_FARM.art() : Promise.resolve(); } catch (e) { return Promise.resolve(); } };
    const host = {
        toast: t => { try { window.AUI.toast(t); } catch (e) {} },
        replay: async item => { const K = window.OS_CAFE_KITCHEN; try { return K && K.replayOf ? await K.replayOf(item) : null; } catch (e) { return null; } },
        // 書咖現在的樣子：到店紀錄（該到的先悄悄結算，不叫模型）、當班的員工、店況。還沒載好回 null
        async cafeNow() {
            const b = cafe(), W = window, REG = W.OS_CAFE_REGULARS, LR = W.LobbyCafeRegulars; if (!b || !REG || !LR) return null;
            try { await b.settleQuiet(); } catch (e) {}
            const t = Date.now(), day = b.dayNum(t), min = b.minOf(t), [logs, pend, shop, on] = await Promise.all([b.get('visits', []), b.get('pending', []), b.get('shop', null), W.OS_CAFE_HIRE && W.OS_CAFE_HIRE.onDutyNow && !(W.OS_CAFE_LEASE && await W.OS_CAFE_LEASE.current()) ? W.OS_CAFE_HIRE.onDutyNow().catch(() => null) : null]), inn = new Map();
            const add = (e, until) => { if (e.t > min || until <= min) return; const c = inn.get(e.key); if (!c || e.t >= c.t) inn.set(e.key, { t: e.t, line: e.line || '', item: e.price ? e.item || '' : '', price: e.price || 0 }); };
            for (const l of logs || []) if (l && l.day === day && !l.ev && /^g_/.test(l.key || '')) add(l, l.t + LR.stay(l));
            for (const p of pend || []) if (p && p.day === day && /^g_/.test(p.key || '')) add(p, p.t + 30);
            const guests = []; for (const [k, e] of inn) { const p = REG.PEOPLE.find(x => x.key === k); if (p && p.look) guests.push(Object.assign({ key: k, name: p.name, look: p.look, type: p.type, trait: (p.traits || [])[0] }, e)); }
            const h = shop && shop.hyg, P = W.LobbyCafePests;
            return { guests, crew: on ? { name: on.m.name, gender: on.m.gender, label: '書咖' + on.label + '・上班中', line: String(on.line || '').replace(/^[^：]*：/, '') } : null,
                hyg: h && P ? { kinds: P.stainPlan(h.dirt || 0).map(k => ({ k, svg: P.STAIN[k].svg, w: P.STAIN[k].w, h: P.STAIN[k].h })), pest: h.pest || '', svg: P.ART[h.pest] || '' } : null };
        },
        crops, room, saveRoom, coins: () => coin, spend: n => pay(-n), refund: n => pay(n),
        art: ART, sail: false,
        alt: u => typeof u === 'string' && u.startsWith('https://raw.githubusercontent.com/nancywang3641/sound-files/') ? u.replace('https://raw.githubusercontent.com/nancywang3641/sound-files/', 'https://cdn.jsdelivr.net/gh/nancywang3641/sound-files@') : null,
        ready(isle) {
            building = false; I = isle; isle.away = true;
            const w = fr.contentWindow, key = e => { const b = B(); if (on && b && b.S.onKey) { b.S.keysHome = true; b.S.onKey(e); } };
            w.addEventListener('keydown', key, true); w.addEventListener('keyup', key, true);
            w.addEventListener('pointerdown', () => { const b = B(); if (b) b.S.keysHome = true; }, true);
            wireDress(w);
            const again = on, b0 = B();   // 島中途重載過一次：on 一直是開著的，show 不會再擺人，人會留在預設的大廳
            sync();
            if (again && on && b0 && b0.S.player && FIT[b0.S.scene]) enter(b0.S.scene);
        },
        over: overAt, out() { hoverChip(null); return null; }, chip: p => !!chipOf(p),
        // 第一次進場、序章指給他看的那幾件：一起亮；沒有就回 null（每一格都會問）
        flash() { const b = on && B(), L = b && b.S.hotspots; if (!L || !L.some(h => h.el && h.el.classList.contains('is-flash'))) return null; return L.filter(h => h.el && h.el.classList.contains('is-flash')).map(h => SPOTS.find(p => !p.own && p.s === b.S.scene && p.open === h.open)).filter(Boolean); },
        nearSpot() { const b = B(), m = I && I.me(), h = b && !(m && m.sat) && b.S.hsNear; return h && SPOTS.find(p => !p.own && p.s === b.S.scene && p.open === h.open) || null; },
        fail() { failed++; console.warn('[LobbyIsle] 浮島沒讀到'); drop(); waiting(); },
        frame,
        me: n => { const b = B(); return b && b.S.player ? sprite(b.S.player, dirOf(n), n.walking, n) : null; },
        // 點地板：講話中＝結束講話（跟原本點空地一樣），其他照走
        tap(x, y) {
            const b = B(); if (!b) return false;
            if (pressed || eat) { pressed = eat = false; return true; }   // 長按剛開過小選單：放開那一下不算點
            if (b.S.talkTarget) { LB().endTalk(); return true; }
            LB().hideDialog(); const p = spotAt(x, y); if (p) { openSpot(p); return true; }
            const s = chairAt(x, y); if (s) { I.sit(s); return true; }
            return false;
        },
        // 點到小人：站在能點的家具前面的，一律算點家具（管理員、店員在櫃檯後面，點到櫃檯上方露出來的上半身才算點他）
        person(n, x, y) {
            if (pressed || eat) { pressed = eat = false; return true; }
            const b = B(), boss = BOSS[n.key], own = (boss || n.crew) && y < n.y / 2.5 - 14 && Math.abs(x - n.x / 2.5) < 18, p = !own && !n.sat && !(b && b.S.talkTarget) && (spotAt(x, y) || onBar(x, y) && 'menu');
            if (n.me && !n.sat) { const c = chairAt(x, y); if (c) { I.sit(c); return true; } }
            if (p) { if (p === 'menu') host.menu(); else openSpot(p); return true; }
            if (n.me) { if (n.sat) I.stand(); return true; }
            if (n.host && talk(n)) return true;
            if (b && b.S.talkTarget) { LB().endTalk(); return true; } return false;   // 講話中點到路人也算點空地
        },
        menu() { const b = B(); if (!b) return; if (b.S.scene !== 'cafe') swap('cafe'); b.openPanel('ying'); },
        dishes() { if (!dishes) { dishes = []; try { window.OS_CAFE && window.OS_CAFE.getMenu && window.OS_CAFE.getMenu().then(m => { dishes = (m || []).map(d => d.name).filter(Boolean); }).catch(() => {}); } catch (e) {} } return dishes.length ? dishes : null; },
        async arts(max) {
            let L = []; try { L = ((await window.OS_WORLDGATE.orbitArts(max)) || []).map(a => ({ name: a.name, src: a.art })); } catch (e) {}
            for (const k of Object.values(window.AURELIA_WORLDS || {})) { if (L.length >= max) break; if (k && k.cover) L.push({ name: String(k.title || ''), src: k.cover }); }
            return L;
        },
        zap() { try { if (window.VoidAmbient && window.VoidAmbient.isMuted && window.VoidAmbient.isMuted()) return; const a = new Audio('https://raw.githubusercontent.com/nancywang3641/sound-files/main/aseets/sfx/glitch1.mp3'); a.volume = .4; a.play().catch(() => {}); } catch (e) {} },
    };
    window.LobbyIsle = {
        get on() { return on; }, host, go, sync,
        // 人是不是真的站在那一間裡（島沒開著回 null）
        inside: scene => { const m = on && I && I.me(); return m ? at(m.x / 2.5, m.y / 2.5) === scene : null; },
        // 櫃檯「點一份」：店裡坐著的常客、請店員端過去；店況變了馬上重畫
        cafeGuests: () => { try { return on && fr.contentWindow.ISREAL ? fr.contentWindow.ISREAL.list() : []; } catch (e) { return []; } },
        cafeGift: o => { try { return fr.contentWindow.ISREAL.gift(o); } catch (e) { return false; } },
        cafeRefresh: () => { try { if (I && fr.contentWindow.ISREAL.now()) fr.contentWindow.ISREAL.pull(); } catch (e) {} },
        get isle() { return I; }, get loading() { return building; },
    };
})();
