// ----------------------------------------------------------------
// [檔案] core/void/lobby_ember.js
// 職責：🫧 大廳小人接上隔壁衣櫥（小火苗衣櫥）「活的」那套：站著呼吸、眨眼，坐在書咖的椅子上呼吸，點了東西的會喝一口／吃一口，吃完有反應。
//   11-19：隔壁小人專案（衣櫥）做好的動作和表情要接上 → 衣櫥那邊寫了入口 ember-runtime.js，
//   直接載入衣櫥的檔（不拍照、不複製），衣櫥之後補的衣服、動作、表情這邊自動跟著有。接法說明在衣櫥資料夾的「給奧瑞亞-衣櫥搬家清單-1119.md」。
//   🚨 衣櫥資料夾要跟奧瑞亞同一個網域：本機酒館是 public 底下的 ember-wardrobe（junction 指到衣櫥資料夾）→ /ember-wardrobe/。
//     拿不到（網頁版 PWA、朋友的酒館）就什麼都不做，大廳照舊用拍好的走路圖。
//   做法：舞台上的人照舊是那張走路圖（走路、點他、景深都照舊）。停下來、坐下時，在同一個位置疊一層衣櫥畫的 <svg>、把底下那張變透明；
//     走起來就收掉這層（衣櫥的走路還沒確認，先用拍好的）。
//   對位：拍走路圖時是「身體中心在格子正中、腳底在格底、一單位＝1.2px」，坐姿是「身體中心在正中、屁股在 96.65% 那條線」——
//     這裡照同一套量衣櫥畫出來的身體，算出 viewBox，疊上去跟原本那張同一個位置、同一個大小。
//   衣櫥畫的格子裡有自己的桌子、椅子、地上的影子：大廳有自己的桌椅，這幾樣拿掉（同 tmp/doll_bake/bake.cjs 的做法）。
//   一個角色一個藏起來的 iframe（衣櫥的限制）；第一次做角色包約 20 秒，之後存在 IndexedDB（ember-runtime）0.2 秒。
//   11-19 點餐送餐整套接：送餐的店員（n._emberWalk）走路也畫衣櫥的（walk、端盤走 trayWalk／tray），停下來照 n._emberPose（記點餐 writing、端盤 tray）；
//     常客 opts.served() 送到了才吃，杯盤在吃的空檔留在桌上（從吃那一口的頭尾那格拿下來），吃 BITES 口就吃完。流程在 lobby_cafe_regulars.js。
// 依賴：window.LobbyStage（_b、_S）；呼叫端：lobby_cafe_regulars.js（常客）、lobby_npcs.js（雇來的員工）。
// ----------------------------------------------------------------
(function () {
    'use strict';
    // 衣櫥資料夾掛在哪：原版酒館＝public\ember-wardrobe（/ember-wardrobe/）；TauriTavern 只認擴展資料夾，
    //   掛在 data\default-user\extensions\ember-wardrobe（/scripts/extensions/third-party/ember-wardrobe/）。11-19 在 TauriTavern 上店員一直是舊圖才發現
    const BASES = ['/ember-wardrobe/', '/scripts/extensions/third-party/ember-wardrobe/'];
    let BASE = BASES[0];
    const FPS = 10;
    const PX = 1.2;                     // 拍走路圖時衣櫥一單位畫成幾 px（tmp/doll_bake/bake.cjs 的 PX）
    const CELL_W = 423 / PX;            // 走路圖一格（cafe_dolls_v1 的 pack.json：cell 423×487）換回衣櫥單位
    const SIT_W = 444 / PX, SIT_HIP = 0.9665 * 448 / PX;   // 坐姿圖（sit 444×448、屁股在 hipAt 那條線）
    const STRIP = '[data-mochi="shadow"],[data-mochi="chair"],[data-mochi="table"],[data-mochi="table-near"],[data-mochi="table-shadow"]';
    const KEEP_CHARS = 10;              // 最多留幾個角色（一個一個 iframe）；多了把最久沒用的收掉

    let _rtP = null;
    let _rtNow = null;          // 啟動好的入口（同步拿：_tick 要知道它睡著沒）
    const _isPhone = () => { try { return Math.min(screen.width, screen.height) < 600 || /iPhone|Android/i.test(navigator.userAgent); } catch (e) { return false; } };
    // 拿得到衣櫥嗎：HEAD 一下入口檔（要真的是 JS，網頁版的站可能把沒有的路徑回成首頁），載入、啟動。拿不到回 null，之後不再試
    function runtime() {
        if (_rtP) return _rtP;
        _rtP = (async () => {
            try {
                // 一個一個試（用 GET：TauriTavern 那種自訂協定不一定吃 HEAD）；要真的是 JS，網頁版的站可能把沒有的路徑回成首頁
                let found = null;
                for (const b of BASES) {
                    try {
                        const r = await fetch(b + 'ember-runtime.js', { cache: 'no-store' });
                        if (r.ok && /EmberRuntime/.test(await r.text())) { found = b; break; }
                    } catch (e) {}
                }
                if (!found) return null;
                BASE = found;
                if (!window.EmberRuntime) {
                    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = BASE + 'ember-runtime.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
                }
                if (!window.EmberRuntime) return null;
                const rt = await window.EmberRuntime.start({ base: BASE, refresh: 'manual', bitmapMB: _isPhone() ? 32 : 64 });
                if (rt) { _rtNow = rt; _armRefresh(); }
                return rt;
            } catch (e) { console.warn('[LobbyEmber] 衣櫥接不上，大廳照舊用拍好的圖', e); return null; }
        })();
        return _rtP;
    }

    // ---------- 衣櫥改版後重做舊包：挑安靜的時候、一次一包 ----------
    //   衣櫥入口改成不自己重做（start 預設 refresh:'manual'），只記哪些包舊了（rt.stale()），由這裡叫 rt.refreshStale。
    //   以前入口閒 6 秒就自己開整個衣櫥一位位重做，主執行緒每 5 秒忙 21～68%、開衣櫥那一下卡 2.5 秒，正好撞上她在書咖或開手機。
    //   條件：衣櫥啟動過、不在書咖、舞台沒被蓋住（劇情、app 都沒開）、30 秒沒碰滑鼠鍵盤；排進做包的同一條隊，不跟 charOf 搶衣櫥。
    //   舊入口沒有 refreshStale 就什麼都不做。
    const IDLE_REFRESH_MS = 30000;
    let _lastInput = Date.now(), _refreshArmed = false, _warmLeft = null;
    function _armRefresh() {
        if (_refreshArmed) return;
        _refreshArmed = true;
        ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => window.addEventListener(ev, () => { _lastInput = Date.now(); }, { passive: true, capture: true }));
        // 每 10 秒：安靜就重做一包舊的；一個要畫的人都沒有（例如進了沒有常客的房間、一開始就沒人）就排睡覺
        setInterval(() => { _maybeRefresh(); if (!_binds.size && _rtNow && !_rtNow.asleep) _sleepLater(); }, 10000);
    }
    function _idleForPacks(rt) {
        if (!rt || typeof rt.refreshStale !== 'function' || rt.refreshing || rt.baker) return false;
        const LS = window.LobbyStage, S = LS && LS._S;
        if (document.hidden || !S || !S.active || S.scene === 'cafe') return false;
        try { if (LS._b && LS._b.stageHidden && LS._b.stageHidden()) return false; } catch (e) { return false; }
        if (Date.now() - _lastInput < IDLE_REFRESH_MS) return false;
        const home = window.OS_LANDLORD_ROOM?._preset?.();
        if (home && home.alive !== false) return false;
        if (Object.values(S.keys || {}).some(Boolean) || S.joy?.x || S.joy?.y) return false;
        return !S.player?.walking && !S.player?.dest;
    }
    async function _maybeRefresh() {
        const rt = _rtP ? await _rtP : null;
        if (!_idleForPacks(rt)) return;
        let left = 1;
        try { const st = typeof rt.stale === 'function' ? rt.stale() : null; if (st != null) left = typeof st === 'number' ? st : (st.length != null ? st.length : st.size || 0); } catch (e) {}
        if (left) { _queue = _queue.then(() => _idleForPacks(rt) && rt.refreshStale({ max: 1 })).catch(e => console.warn('[LobbyEmber] 重做舊包失敗', e)); return; }
        // 造型店的清單（髮型、眼睛）衣櫥改過以後先用上一版開店（rt.catalogStale），安靜的時候才開衣櫥重列
        if (rt.catalogStale && !rt._hold) { _queue = _queue.then(() => _idleForPacks(rt) && !rt._hold && rt.catalog({ fresh: true })).catch(e => console.warn('[LobbyEmber] 重列造型店清單失敗', e)); return; }
        // 常客和店員的包還沒做過的，安靜的時候先做（一次最多做一位；做過的只是讀快取，一路讀過去）：
        //   第一次進書咖、造型店換成那位的髮型或整套（quickPack 要拿那位的包）就不用等衣櫥
        if (typeof rt._packOf !== 'function' || !rt.cast) return;
        // 眼睛那十二款不在這裡先做：一款要衣櫥整段忙 10～20 秒，閒著時連做會把大廳拖到每秒忙八成（12-12 量過），用到哪款才做哪款
        if (!_warmLeft) { const cast = rt.cast(); _warmLeft = cast.concat(cast.map(c => _hairSrc(cast, c))); }   // 每位的包＋每頂頭髮戴在店員身上那包（造型店拼包要用）
        if (!_warmLeft.length) return;
        _queue = _queue.then(async () => {
            while (_warmLeft.length && _idleForPacks(rt)) {
                const g = _warmLeft.shift(), t0 = performance.now();
                await rt._packOf(g);
                if (performance.now() - t0 > 400) break;   // 這位是真的做了（不是讀快取）：這一輪到這裡
            }
        }).catch(e => console.warn('[LobbyEmber] 先做常客的包失敗', e));
    }

    // ---------- 角色：照長相 id 做一次就留著；一次只做一個（衣櫥本體同時只能點一套） ----------
    const _chars = new Map();   // id → { p: Promise<{c, geo}>, used }
    let _queue = Promise.resolve();
    // 睡覺只收共用面板，角色仍在。單張圖等同一次喚醒，連續畫的先跳過這一格。
    let _waking = null;
    function wakeForDraw() {
        const rt = _rtNow;
        if (!rt || !rt.asleep || !rt.wake) return null;
        if (!_waking) _waking = rt.wake().catch(e => console.warn('[LobbyEmber] 面板叫不醒', e)).finally(() => { _waking = null; });
        return _waking;
    }
    async function charOf(id) {
        let h = _chars.get(id);
        if (h) {
            h.used = Date.now();
            const v = await h.p;
            if (v && _rtNow.asleep) await wakeForDraw();
            return v && !_rtNow.asleep ? v : null;
        }
        h = { used: Date.now(), p: null };
        h.p = _queue = _queue.then(async () => {
            const rt = await runtime();
            if (!rt) return null;
            if (rt.asleep) await wakeForDraw();
            if (rt.asleep) { _chars.delete(id); return null; }
            let c;
            if (_isMix(id)) {   // 路過的客人：拿現成常客的包拼（不叫衣櫥重做）；沒寫眼睛的照 id 補一雙
                const eid = _eyedMix(id);
                const pack = await _mixPack(rt, eid);
                if (!pack) { _chars.delete(id); return null; }
                const mx = _parseMix(eid);
                c = await rt.character(Object.assign({ id, skin: mx.skin }, mx.eyeColor ? { eyeColor: mx.eyeColor } : {}), { pack });
            } else if (_isRecipe(id)) {   // 造型店配的（lobby_styleshop.js）：衣櫥入口第 7 段那些欄位；髮型、整套是常客那幾套就拼現成的包，不叫衣櫥重做
                const R = JSON.parse(id.slice(3)), q = await quickPack(rt, R).catch(() => null);
                c = q ? await rt.character(q.spec, { pack: q.pack }) : await rt.character(R);
            } else if (rt.cast && rt.cast().some(g => g.id === id)) {   // 常客、店員：照 id 配眼睛（拼包，拼不成才叫衣櫥做）
                const R = _eyedCast(id), q = await quickPack(rt, R).catch(() => null);
                if (q) { const own = await rt._packOf(rt.cast().find(g => g.id === id)).catch(() => null); _ownLashes(q.pack, own); }
                c = q ? await rt.character(q.spec, { pack: q.pack }) : await rt.character(R);
            }
            else c = await rt.character(id);
            return { c, geo: _measure(c) };
        }).catch(e => { console.warn('[LobbyEmber] 角色沒做成', id, e); _chars.delete(id); return null; });
        _chars.set(id, h);
        _trim();
        return h.p;
    }
    function _trim() {
        if (_chars.size <= KEEP_CHARS) return;
        const inUse = new Set([..._binds].map(b => b.id));
        const old = [..._chars.entries()].filter(([id]) => !inUse.has(id)).sort((a, b) => a[1].used - b[1].used);
        while (_chars.size > KEEP_CHARS && old.length) {
            const [id, h] = old.shift();
            _chars.delete(id);
            h.p.then(v => { try { v && v.c.dispose(); } catch (e) {} });
        }
    }

    // ---------- 🚶 路過的客人：頭髮、衣服、膚色隨機拼（11-23 加：路過的新客人，每次造型不一樣） ----------
    //   衣櫥做一個新的「頭髮＋衣服」組合要 18 秒、其中畫面凍住 11 秒多（實測，最長一次 5.3 秒），玩到一半不能這樣做。
    //   但衣櫥替常客做好的「角色包」裡，衣服只是一小段「上衣／下身／鞋／配件」的名字（pack.outfit），頭髮、臉是另外幾塊：
    //   拿 A 常客的包、把 outfit 換成 B 常客那套衣服的名字（衣櫥 MOCHI_CLOTHES.sets），交給入口 rt.character(spec, { pack }) 就是一個新的人，
    //   0.2 秒、不卡。膚色是入口的 skin（照色票重新上色，不用重做包）。
    //   只拼「已經做好包」的常客頭（衣櫥自己的快取 IndexedDB ember-runtime，唯讀看一眼；沒有這個資料庫就不拼，免得先建出一個空的害衣櫥存不進去）。
    //   頭和衣服挑同一種（男配男、女配女），頭跟衣服不是同一位（那就是那位常客本人了）。三面都齊的頭髮只有常客那 18 頂：LoRA 那批沒有背面，轉身會光頭，不拿。
    //   長相 id 寫成 'mix:頭|衣服|膚色'（大廳、書咖都拿它當鑰匙）。
    const MIX_SKINS = ['cream', 'peach', 'apricot', 'wheat', 'caramel', 'maple', 'cocoa', 'espresso', 'porcelain', 'ivory', 'linen', 'sand', 'olive', 'taupe', 'chestnut', 'walnut', 'umber'];
    const _isMix = (id) => typeof id === 'string' && id.indexOf('mix:') === 0;
    // 造型店自己配的人：'rx:'＋配方 JSON（{ id:從哪位常客改, top, outer, bottom, shoes, acc, colors, eyeColor, hairColor, skin, hair, sideHair, eyeSet }）
    const _isRecipe = (id) => typeof id === 'string' && id.indexOf('rx:') === 0;
    //   第四格（可選）＝染髮主色 6 位 hex（素顏企劃照試鏡照拼人用）：頭髮四塊照原本那頂的明暗關係換成這個色。
    //   第五格（可選）＝自己那頂頭髮的登記名（setHair），頭照常客、頭髮換成那頂。
    //   第六格（可選）＝眼睛「款式~顏色 hex」（素顏企劃照試鏡照配）：款式＝衣櫥 eyeSets 的名字（空＝照常客原本那雙），顏色交給入口 eyeColor（0.1 秒）
    function _parseMix(id) {
        const a = String(id).slice(4).split('|'), e = String(a[5] || '').split('~');
        return { head: a[0], outfit: a[1], skin: a[2] || null, dye: /^[0-9a-f]{6}$/i.test(a[3] || '') ? a[3] : null, hair: a[4] || null,
            eyeSet: e[0] || null, eyeColor: /^[0-9a-f]{6}$/i.test(e[1] || '') ? '#' + e[1] : null };
    }
    const _female = (id) => /-(woman|girl|female)$/.test(id);

    // ---------- 眼睛：所有衣櫥小人共用一套（12-12）----------
    //   以前只有素顏企劃的團員配了眼睛，書咖常客、店員、路人、主角全是衣櫥預設那一雙，同款同色。
    //   現在長相 id 沒寫眼睛的，一律照 id 雜湊固定配一款＋一個眼色（同一個人每次都一樣、每台裝置都一樣）；有寫的照寫的。
    //   款式只用這十二款：每款要拿「店員戴這款」那包換 eyeDesign／sideFace（每款每台裝置第一次要等衣櫥做一次，之後快取），
    //   款式越多第一次越慢。顏色走入口 eyeColor（0.1 秒）。素顏企劃那邊照試鏡照挑眼色，也是叫這裡的 EYE_SETS 和 eyeSeg。
    const EYE_SETS = {
        m: ['跑團帥氣眼 04', '跑團帥氣眼 07', '跑團帥氣眼 12', '跑團帥氣眼 13', '跑團帥氣眼 21', '跑團帥氣眼 24'],
        f: ['LoRA 鮑伯頭', 'LoRA 包包頭', 'LoRA 縱捲雙馬尾', 'LoRA 側編辮', 'LoRA 編髮冠', 'LoRA 單眼遮髮'],
    };
    const EYE_TONES = ['4a2e1f', '8a6a3a', '6f7a86', 'c07a1e', '2f6b4a', '9a6a44', '3b2a24', '5c4033'];
    function _hash(s) { let h = 0; for (const ch of String(s || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }
    // 某人的眼睛那格「款式~hex」：seed＝固定這人的字（id），female 決定挑哪一組款式；hex 給了就用給的顏色
    function eyeSeg(seed, female, hex) {
        const h = _hash(seed), list = EYE_SETS[female ? 'f' : 'm'];
        return list[h % list.length] + '~' + (/^[0-9a-f]{6}$/i.test(hex || '') ? hex : EYE_TONES[Math.floor(h / 7) % EYE_TONES.length]);
    }
    // 拼出來的人（mix:）沒寫眼睛那格 → 照 id 補上
    function _eyedMix(id) {
        const m = _parseMix(id);
        if (m.eyeSet || m.eyeColor) return id;
        const a = String(id).slice(4).split('|');
        while (a.length < 5) a.push('');
        a[5] = eyeSeg(id, _female(m.head));
        return 'mix:' + a.join('|');
    }
    // 睫毛、眼線照這個人原本的深色（12-12）：每款眼型自己帶的眼線、側臉睫毛（ink）是跟著那款眼珠調的（綠眼那款睫毛偏綠），
    //   骰出來的配上去很醜；只有造型店自己調的（rx: 配方）才照調的。衣櫥 tintEyes 不換已經寫好的 liner，側臉 ink 不在換色表裡，所以先寫死就留得住。
    //   眼線算法照衣櫥 tintEyes：deep 混 #150d10 六成二。donor 的包是衣櫥快取共用的，一律複製再改。
    function _mixHex(a, b, t) { const p = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v * (1 - t) + y[i] * t).toString(16).padStart(2, '0')).join(''); }
    function _ownLashes(pack, own) {
        if (!pack || !own) return pack;
        const HX = /^#[0-9a-f]{6}$/i, oe = own.eyeDesign && own.eyeDesign.colors, os = own.sideFace && own.sideFace.colors;
        const liner = oe && (HX.test(oe.liner || '') ? oe.liner : HX.test(oe.deep || '') ? _mixHex(oe.deep, '#150d10', .62) : null);
        if (liner && pack.eyeDesign && pack.eyeDesign.colors) {
            const E = JSON.parse(JSON.stringify(pack.eyeDesign));
            E.colors.liner = liner;
            if (E.colors.lowLiner != null) E.colors.lowLiner = (oe && HX.test(oe.lowLiner || '')) ? oe.lowLiner : liner;
            pack.eyeDesign = E;
        }
        if (os && HX.test(os.ink || '') && pack.sideFace && pack.sideFace.colors) {
            const S = JSON.parse(JSON.stringify(pack.sideFace));
            S.colors.ink = os.ink;
            pack.sideFace = S;
        }
        return pack;
    }
    // 衣櫥名單裡的人（常客、店員；主角挑的現成樣子也是）照 id 配眼睛，寫成配方給 quickPack 拼
    function _eyedCast(id) {
        const e = eyeSeg(id, _female(id)).split('~');
        return { id, eyeSet: e[0], eyeColor: '#' + e[1] };
    }
    let _packsAt = 0, _packsP = null;
    // 現在衣櫥快取裡有哪幾位常客的包（一分鐘看一次）：常客 id → 包
    function _packs(rt) {
        if (_packsP && Date.now() - _packsAt < 60000) return _packsP;
        _packsAt = Date.now();
        _packsP = (async () => {
            const out = new Map();
            try {
                if (!indexedDB.databases) return out;
                const list = await indexedDB.databases();
                if (!list.some(d => d && d.name === 'ember-runtime')) return out;
                const db = await new Promise((ok, no) => { const r = indexedDB.open('ember-runtime'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
                try {
                    if (!db.objectStoreNames.contains('packs')) return out;
                    const rows = await new Promise((ok) => {
                        const got = [], tx = db.transaction('packs'), cur = tx.objectStore('packs').openCursor();
                        cur.onsuccess = () => { const c = cur.result; if (!c) return ok(got); got.push([c.key, c.value]); c.continue(); };
                        cur.onerror = () => ok(got);
                    });
                    const guests = rt.cast().filter(g => g.kind === 'guest');
                    for (const [k, v] of rows) {
                        if (!v || !v.pack || (rt.stamp && v.stamp !== rt.stamp)) continue;   // 衣櫥改過檔＝舊包作廢（同入口自己的規則）
                        let key; try { key = JSON.parse(k); } catch (e) { continue; }
                        const g = guests.find(g => key[0] === g.hair && key[1] === g.sideHair && key[2] === g.outfit && !key[3]);
                        if (g) out.set(g.id, v.pack);
                    }
                } finally { db.close(); }
            } catch (e) { console.warn('[LobbyEmber] 看衣櫥的角色包失敗（不拼路人）', e); }
            return out;
        })();
        return _packsP;
    }
    function _outfitOf(rt, id) {
        // 入口第 3 段起共用面板會睡（rt.probe.W 是 null），改問 rt.outfitSet（睡著也能叫）；舊入口照舊讀面板
        const s = rt.outfitSet ? rt.outfitSet(id) : (rt.probe && rt.probe.W && rt.probe.W.MOCHI_CLOTHES && rt.probe.W.MOCHI_CLOTHES.sets[id]);
        return s ? { top: s.top, bottom: s.bottom, shoes: s.shoes, acc: (s.acc || []).slice(), colors: { top: null, bottom: null, shoes: null } } : null;
    }
    // 某位常客的角色包：做過就從衣櫥快取拿；bake＝還沒做過就先做一次（約 20 秒，之後存在衣櫥快取），做好的人順便留著當那位常客
    async function _headPack(rt, gid, bake) {
        const packs = await _packs(rt);
        let head = packs.get(gid);
        if (!head && bake && rt.cast().some(g => g.id === gid)) {
            const c0 = await rt.character(gid);
            head = c0.pack;
            // 12-12 起不把這個人留成「那位常客」：常客畫出來要配自己那雙眼睛（charOf 走 _eyedCast），這個是衣櫥預設眼睛的底包
            _packsP = null;
        }
        return head || null;
    }
    async function _mixPack(rt, id) {
        const m = _parseMix(id), outfit = _outfitOf(rt, m.outfit);
        // 染髮的人是指定頭（不是從做好的包裡隨機挑），沒做過包就先做
        const head = outfit ? await _headPack(rt, m.head, !!(m.dye || m.hair)) : null;
        if (!head || !outfit) return null;
        let pack = Object.assign({}, head, { outfit });
        // 換眼睛款式只動包裡 eyeDesign／sideFace 兩格（同 quickPack）：拿「店員戴這款」那包（每款每台裝置第一次要等衣櫥做一次，之後衣櫥快取）
        if (m.eyeSet && typeof rt._packOf === 'function') {
            try {
                const donor = rt.cast().find(c => c.id === 'staff-female') || rt.cast()[0];
                const pe = await rt._packOf(Object.assign({}, donor, { eyeSet: m.eyeSet }));
                if (pe) { EYE_KEYS.forEach(k => { pack[k] = pe[k]; }); _ownLashes(pack, head); }   // 睫毛眼線照這顆頭原本的
            } catch (e) { console.warn('[LobbyEmber] 眼睛款式沒換成（照原本那雙）', m.eyeSet, e); }
        }
        // 自己的一頂頭髮（lobby_hair_sheet.js 從髮片圖拆的）：有給的那幾塊蓋掉常客的頭髮。還沒登記就先用常客的頭髮
        //   colored＝本來就有顏色：沒給的那幾塊（側面）照常客的頭髮染成這頂的主色，第四格的染色不套；
        //   沒 colored（灰階）＝蓋上去以後整頂照第四格染色
        const own = m.hair && _hairs.get(m.hair);
        if (own) {
            if (own.colored && own.src) pack = _dyePack(pack, own.src);
            const over = {};
            if (own.front != null) over.front = own.front;
            if (own.back != null) over.back = own.back;
            if (own.sideFront != null || own.sideBack != null) over.sideHair = { back: own.sideBack || '', front: own.sideFront || '' };
            if (own.backFront != null) over.backHair = { back: '', front: own.backFront };
            pack = Object.assign(pack, over);
            return !own.colored && m.dye ? _dyePack(pack, '#' + m.dye, own.src) : pack;
        }
        return m.dye ? _dyePack(pack, '#' + m.dye) : pack;
    }
    // 造型店換髮型、換整套不叫衣櫥重做：造型店的髮型、整套只有常客和店員那幾位的，那幾位的包裡本來就有。
    //   頭髮＝包裡 front／back／sideHair／backHair 四塊、整套＝outfit 那格，從那位的包拿來換進自己的包。
    //   衣櫥重做一次要 3～25 秒（換頭髮時衣櫥主執行緒整段忙），這樣 0.1 秒；跟衣櫥真的做出來的逐欄一樣（tmp/shop_fast/splice_test.cjs）。
    //   眼睛款式換了、或找不到那位常客 → 回 null，照舊叫衣櫥做。R＝配方（同 rt.character 的寫法，id＝從哪位改起）
    const PACK_HAIR = ['front', 'back', 'sideHair', 'backHair'];
    // 某位的頭髮戴在店員（另一套衣服）身上的配方：拿來當這頂頭髮「不帶那位衣服」的樣子
    function _hairSrc(cast, owner) {
        const n = cast.find(c => c.id === 'staff-female' && c.id !== owner.id && c.outfit !== owner.outfit)
            || cast.find(c => c.id !== owner.id && c.outfit !== owner.outfit);
        return Object.assign({}, n, { hair: owner.hair, sideHair: owner.sideHair });
    }
    // 量過（tmp/shop_fast/probe_fields.cjs，12-10）：常客的頭髮戴在別套衣服上，只有工匠女那頂四塊跟她自己包裡的不一樣（線色跟著整套走），
    //   其他頂直接拿原主人的包就跟衣櫥做的一樣——不用為了換髮型再叫衣櫥做「戴在店員身上」那包（第一次一頂要 3～29 秒、畫面跟著凍住）
    const HAIR_FOLLOWS_OUTFIT = new Set(['trades-woman']);
    // 換眼睛款式只動包裡 eyeDesign／sideFace 兩格，而且同一款不管誰戴都一樣：拿「店員戴這款」那包（每款只做一次、所有人共用）的兩格
    const EYE_KEYS = ['eyeDesign', 'sideFace'];
    async function quickPack(rt, R) {
        if (!rt || typeof rt._packOf !== 'function' || !rt.cast || !R || typeof R !== 'object') return null;
        const cast = rt.cast(), base = cast.find(c => c.id === R.id);
        if (!base) return null;
        const spec = Object.assign({}, base, R), same = (a, b) => (a || null) === (b || null);
        const hairOwner = same(spec.hair, base.hair) && same(spec.sideHair, base.sideHair) ? base
            : cast.find(c => same(c.hair, spec.hair) && same(c.sideHair, spec.sideHair));
        const fitOwner = same(spec.outfit, base.outfit) ? base : cast.find(c => same(c.outfit, spec.outfit));
        if (!hairOwner || !fitOwner) return null;
        const pa = await rt._packOf(base);
        // 頭髮的顏色會跟著那位自己的整套走（例：工匠女那頂穿她的工作服時線色深一號，穿別套就是髮型庫原本的顏色）：
        //   整套是那位自己的 → 拿那位的包；不是 → 拿「這頂戴在店員身上」那包（_hairSrc，做過就有快取，第一次要等衣櫥做一次）
        const ph = same(spec.outfit, hairOwner.outfit) || !HAIR_FOLLOWS_OUTFIT.has(hairOwner.id) ? (hairOwner === base ? pa : await rt._packOf(hairOwner))
            : await rt._packOf(_hairSrc(cast, hairOwner));
        const pf = fitOwner === base ? pa : await rt._packOf(fitOwner);
        if (!pa || !ph || !pf) return null;
        const pack = Object.assign({}, pa);
        PACK_HAIR.forEach(k => { pack[k] = ph[k]; });
        pack.outfit = pf.outfit;
        if (!same(spec.eyeSet, base.eyeSet)) {
            const donor = cast.find(c => c.id === 'staff-female') || cast[0];
            const pe = await rt._packOf(spec.eyeSet ? Object.assign({}, donor, { eyeSet: spec.eyeSet }) : Object.assign({}, donor, { eyeSet: base.eyeSet || null }));
            if (!pe) return null;
            EYE_KEYS.forEach(k => { pack[k] = pe[k]; });
        }
        // 眼鏡跟著整套走，衣櫥把它畫在眉毛那格後面（brows＝眉毛 path＋<g data-acc=…>）：眉毛一樣才拿那套的，不一樣就照舊叫衣櫥做
        if (pf !== pa) {
            const brow = s => String(s || '').replace(/<g data-acc=[\s\S]*$/, '');
            if (brow(pa.brows) !== brow(pf.brows)) return null;
            pack.brows = pf.brows;
        }
        return { spec, pack };
    }

    // 自己的頭髮登記處：key → { front, back, sideFront, sideBack, backFront, src(主色), colored }。存檔是叫的那邊自己存，這裡只放記憶體
    const _hairs = new Map();
    function setHair(key, parts) { if (key && parts) _hairs.set(String(key), parts); }

    // ---------- 染髮：頭髮四塊（正面前髮、正面後髮、側面、背面）裡的顏色照原本主色的明暗、彩度關係換成新主色 ----------
    //   純黑、純白不動（那是遮罩和漸層用的）。主色＝四塊裡的色照明暗排、照次數取中間那個。比主色暗的照比例壓暗，比主色亮的往白色那邊等比推。
    const HAIR_KEYS = ['front', 'back', 'sideHair', 'backHair'];
    const _HEX = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi;
    function _rgbOf(hex) { let h = hex.slice(1); if (h.length === 3) h = h.replace(/./g, c => c + c); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); }
    function _hsl(hex) {
        const [r, g, b] = _rgbOf(hex), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
        if (mx === mn) return [0, 0, l];
        const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
        const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        return [h * 60, s, l];
    }
    function _hex(h, s, l) {
        h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
        const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
        return '#' + [0, 8, 4].map(n => Math.round(f(n) * 255).toString(16).padStart(2, '0')).join('');
    }
    const _plain = (c) => /^#(?:000|fff|000000|ffffff)$/i.test(c);
    function _dyePack(pack, target, srcHex) {
        const txt = (v) => typeof v === 'string' ? v : v ? JSON.stringify(v) : '';
        const count = new Map();
        // 前髮有的頭是空的（短髮沒瀏海，頭髮全在後髮那塊）：四塊一起數；知道主色的（髮片圖拆的）直接給
        if (!srcHex) for (const key of HAIR_KEYS) for (const c of txt(pack[key]).match(_HEX) || []) { const k = c.toLowerCase(); if (!_plain(k)) count.set(k, (count.get(k) || 0) + 1); }
        // 主色＝照明暗排、次數加權的中位數那色（出現最多次的常是陰影深色，拿它當主色整頂會被推亮）
        let src = srcHex ? [srcHex] : null;
        if (!src && count.size) {
            const arr = [...count.entries()].sort((a, b) => _hsl(a[0])[2] - _hsl(b[0])[2]), half = arr.reduce((s, e) => s + e[1], 0) / 2;
            let acc = 0; for (const e of arr) { acc += e[1]; if (acc >= half) { src = e; break; } }
        }
        if (!src) return pack;
        const [hs, ss, ls] = _hsl(src[0]), [ht, st, lt] = _hsl(target), grey = ss < 0.08;
        const memo = new Map();
        const map = (c) => {
            const k = c.toLowerCase();
            if (_plain(k)) return c;
            if (memo.has(k)) return memo.get(k);
            const [h, s, l] = _hsl(k);
            const L = l <= ls ? lt * (l / Math.max(ls, 0.01)) : lt + (1 - lt) * ((l - ls) / Math.max(1 - ls, 0.01));
            const H = grey || s < 0.05 ? ht : ht + ((((h - hs) % 360) + 540) % 360 - 180);
            const S = st * (grey ? 1 : Math.max(0.4, Math.min(1.6, s / ss)));
            const out = _hex(H, S, L);
            memo.set(k, out);
            return out;
        };
        const out = Object.assign({}, pack);
        for (const key of HAIR_KEYS) {
            const v = pack[key];
            if (typeof v === 'string') out[key] = v.replace(_HEX, map);
            else if (v && typeof v === 'object') out[key] = JSON.parse(JSON.stringify(v).replace(_HEX, map));
        }
        return out;
    }
    // 隨機一個路人的長相；衣櫥接不上、做好的常客包不到兩位 → null（今天不來路人）
    async function mixLook() {
        const rt = await runtime();
        if (!rt) return null;
        const packs = await _packs(rt);
        // 主角挑的那顆頭（開場行李箱存的 skin.preset）不給路人用：頭髮臉一樣、只換衣服，看起來像撞臉
        let mine = '';
        try { const LS = window.LobbyStage; mine = (LS && LS._b && LS._b.skins ? (LS._b.skins()['player'] || {}).preset : '') || ''; } catch (e) {}
        const heads = [...packs.keys()].filter(h => h !== mine);
        if (heads.length < 2) return null;
        const pick = (a) => a[Math.floor(Math.random() * a.length)];
        // 同一個場景別撞髮型：舞台上已經有的人（路人、常客、店員，綁了衣櫥的 n._ember.id）用掉的髮型先排開；
        //   常客裡不同人可能共用同一款頭髮（g.hair），所以比髮型不比人。全被用掉了才退回只避開同一顆頭
        const cast = rt.cast(), hairOf = (id) => (cast.find(g => g.id === id) || {}).hair || id;
        const usedHeads = new Set(), usedHair = new Set();
        try {
            for (const n of (window.LobbyStage?._b?.S?.npcs || [])) {
                const id = n && !n._leaving && (n._ember?.id || n._look);
                if (typeof id !== 'string' || !id || id.indexOf('rx:') === 0) continue;
                const h = id.indexOf('mix:') === 0 ? id.slice(4).split('|')[0] : id;
                usedHeads.add(h); usedHair.add(hairOf(h));
            }
        } catch (e) {}
        const fresh = heads.filter(h => !usedHair.has(hairOf(h)));
        const notSame = heads.filter(h => !usedHeads.has(h));
        const head = pick(fresh.length ? fresh : notSame.length ? notSame : heads);
        const outfits = rt.cast().filter(g => g.kind === 'guest' && g.id !== head && _female(g.id) === _female(head) && _outfitOf(rt, g.id)).map(g => g.id);
        if (!outfits.length) return null;
        return 'mix:' + head + '|' + pick(outfits) + '|' + pick(MIX_SKINS);
    }

    // 路人進門前先把衣櫥那個人做好（拼包 0.2 秒），進來第一格就是衣櫥畫的；做不成回 false＝不進來
    //   🚨 11-23：小人一律跟衣櫥，不准自己另做一套——路人走路、坐下、離開全程交給衣櫥畫（跟店員同一條：n._emberWalk），
    //   不另外烤走路圖。舞台底下墊的那張（點他、量大小用）借衣服那位常客拍好的圖，衣櫥那層蓋在上面、底下那張透明。
    const prepare = (look) => charOf(look).then(v => !!v, () => false);

    // ---------- 量：身體中心、腳底、屁股（拿掉桌椅影子之後） ----------
    function _probeSvg() {
        const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        sv.setAttribute('viewBox', '-400 -400 1200 1300');
        sv.setAttribute('width', '1200'); sv.setAttribute('height', '1300');
        sv.style.cssText = 'position:fixed;left:-13000px;top:0;visibility:hidden;pointer-events:none';
        document.body.appendChild(sv);
        return sv;
    }
    function _fill(g, inner) {
        g.innerHTML = inner;
        g.querySelectorAll(STRIP).forEach(e => e.remove());
    }
    function _measure(c) {
        const sv = _probeSvg();
        const one = (o) => {
            _fill(sv, c.inner(Object.assign({ t: 0, blink: 0 }, o)));
            const all = sv.getBBox();
            const sr = sv.getBoundingClientRect(), b = sv.querySelector('[data-mochi="body"]');
            const br = b ? b.getBoundingClientRect() : null;
            const body = br ? { cx: br.left - sr.left - 400 + br.width / 2, y1: br.bottom - sr.top - 400 } : { cx: all.x + all.width / 2, y1: all.y + all.height };
            return { bottom: all.y + all.height, body };
        };
        try {
            const f = one({ motion: 'idle', view: 'front' }), s = one({ motion: 'idle', view: 'side' }), k = one({ motion: 'idle', view: 'back' });
            const seat = one({ motion: 'sitTable', view: 'side' });
            return {
                ground: Math.max(f.bottom, s.bottom, k.bottom) + 2,   // 拍走路圖時格底＝腳底再多 2 單位
                cx: { front: f.body.cx, side: s.body.cx, back: k.body.cx },
                seat: { cx: seat.body.cx, hip: seat.body.y1 },
            };
        } finally { sv.remove(); }
    }

    // ---------- 吃什麼、吃完什麼反應（照書咖紀錄那一句；不叫模型） ----------
    function _eatOf(item) {
        const s = String(item || '');
        if (!s) return null;
        if (/咖啡|拿鐵|卡布|摩卡|美式|濃縮|茶|飲|奶昔|可可|果汁|汽水|蘇打|檸檬|牛奶|豆漿|酒|水$|冰沙|氣泡/.test(s)) return 'sip';
        if (/可頌|麵包|吐司|三明治|貝果|司康|甜甜圈|餅乾|瑪芬|鬆餅|捲|派皮|馬卡龍|熱狗|漢堡|酥/.test(s)) return 'snackBite';
        if (/布丁|聖代|湯|粥|優格|奶酪|慕斯杯|冰淇淋|芭菲/.test(s)) return 'biteSpoon';
        return 'biteFork';
    }
    function _reactOf(line, seed) {
        const s = String(line || '');
        if (/太甜|好甜|甜過頭|甜膩/.test(s)) return '太甜';
        if (/太酸|好酸/.test(s)) return '太酸';
        if (/太燙|好燙|燙/.test(s)) return '太燙';
        if (/太濃|好濃/.test(s)) return '太濃';
        if (/難吃|難喝|噁|受不了/.test(s)) return '受不了';
        if (/普通|還行|一般|還可以|馬馬虎虎/.test(s)) return '普通';
        if (/奇怪|怪怪|微妙/.test(s)) return '怪但喜歡';
        return (seed % 5 === 0) ? '普通' : '好吃';
    }
    function _hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h; }

    // ---------- 疊在舞台上的人 ----------
    //   n＝舞台上的他（lobby_stage 的 addNpc 回來那個）；id＝衣櫥長相（常客 look、店員 staff-female／staff-male）
    //   opts.entry()＝他現在點了什麼（{ item, line }），有就會吃；opts.box＝'cell'（走路圖那格，常客）或 'img'（單張圖的人，員工）
    const _binds = new Set();
    let _timer = null;
    function bind(n, id, opts) {
        if (!n || !id) return null;
        const b = { n, id, opts: opts || {}, ready: null, el: null, on: false, mode: '', t0: 0, act: null, nextEat: 0, clock: Math.random() * 7 };
        n._ember = b;
        _binds.add(b);
        clearTimeout(_sleepT); _sleepT = 0;
        charOf(id).then(v => { if (_binds.has(b)) b.ready = v; });
        if (!_timer) _timer = setInterval(_tick, Math.round(1000 / FPS));
        return b;
    }
    function unbind(b) {
        if (!b) return;
        _binds.delete(b);
        _show(b, false);
        if (b.el) { try { b.el.remove(); } catch (e) {} b.el = null; }
        if (b.n && b.n._ember === b) b.n._ember = null;
        if (!_binds.size && _timer) { clearInterval(_timer); _timer = null; }
        if (!_binds.size) _sleepLater();
    }
    // 沒人要畫了：晚 10 秒讓入口的共用面板睡（關面板、清點陣圖；角色和包都留著，叫醒 0.1 秒）。很快又回書咖就不睡。
    //   舞台被蓋住（經紀公司、造型店、劇情開著）時不睡：那些畫面也拿同一批角色在畫 c.frame，睡著會丟錯
    let _sleepT = 0;
    function _sleepLater() {
        if (_sleepT) return;   // 已經排了一次（每 10 秒那支也會叫，不能一直往後推）
        _sleepT = setTimeout(() => {
            _sleepT = 0;
            const rt = _rtNow;
            if (!rt || typeof rt.sleep !== 'function' || rt.asleep || _binds.size) return;
            try { const LS = window.LobbyStage; if (LS && LS._b && LS._b.stageHidden && LS._b.stageHidden()) { _sleepLater(); return; } } catch (e) {}
            if (rt.refreshing || rt.baker) { _sleepLater(); return; }
            try { rt.sleep(); } catch (e) { console.warn('[LobbyEmber] 面板睡不了', e); }
        }, 10000);
    }
    // 疊上去／收掉：底下那張變透明（不藏起來，點他照舊點得到）
    function _show(b, on) {
        // 蓋著的時候每次都確認底下那張是透明的：站起來、換坐姿圖時舞台會換圖，把透明重設掉（11-23 路人離開時露出借來的頭髮）
        if (b.on === on) { if (on) { try { if (b.n.el.style.opacity !== '0') b.n.el.style.opacity = '0'; } catch (e) {} } return; }
        b.on = on;
        if (b.el) b.el.style.display = on ? '' : 'none';
        try { b.n.el.style.opacity = on ? '0' : ''; } catch (e) {}
    }
    function _layer(b, world) {
        if (b.el && b.el.parentNode === world) return b.el;
        if (b.el) { try { b.el.remove(); } catch (e) {} }
        const el = document.createElement('div');
        el.className = 'lember';
        el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;display:none;will-change:transform';
        // 入口有 c.bitmap（第 3 段）：畫在 canvas、貼畫過的格子；舊入口照舊每格塞 SVG
        //   （每秒 10 次重塞每人約 130KB 的 SVG＝解析＋排版＋重畫，6 位就忙 62%；貼點陣圖約 5%）
        b.bmp = !!(b.ready && b.ready.c && typeof b.ready.c.bitmap === 'function');
        el.innerHTML = b.bmp
            ? '<canvas style="display:block;width:100%;height:100%"></canvas>'
            : '<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" style="display:block;width:100%;height:100%;overflow:visible"></svg>';
        world.appendChild(el);
        b.el = el; b.on = false; b.drawn = false;
        return el;
    }

    function _tick() {
        const LS = window.LobbyStage, S = LS && LS._S;
        if (document.hidden) return;
        // 舞台被蓋住（劇情、app 開著）就不畫：大廳本身那支 tick 早就會睡，這層以前照樣一秒重畫 10 次整個 SVG，
        //   11-25 連進酒館量：在劇情裡時這層 5 秒吃 1.2 秒，還一直把畫面弄髒，害劇情的眨眼一量位置就整頁重算。
        //   蓋住時人停在原地，掀開下一格接著畫
        try { if (LS && LS._b && LS._b.stageHidden && LS._b.stageHidden()) return; } catch (e) {}
        // 共用面板睡著（剛剛沒人畫、入口收了）：叫醒再畫，醒來前這幾格跳過（底下拍好的圖照常在）
        if (wakeForDraw()) return;
        const now = performance.now() / 1000;
        for (const b of [..._binds]) {
            const n = b.n;
            // 主角（開場挑了常客那批的樣子，lobby_stage.js 的 _applySkin 綁的）不在 S.npcs 裡，另外認
            if (!S || !S.active || (n !== S.player && S.npcs.indexOf(n) < 0) || !n.el || !n.el.isConnected) { unbind(b); continue; }
            if (!b.ready) continue;
            // _route：送餐的店員還有下一段路（轉角那一下別變回站著）；被小劇場凍住的不算在走（不然原地踏步）
            const walking = !n._theaterFrozen && !!(n.walking || n.dest || (n._route && n._route.length));
            const moving = !!(walking || n._sitting || n._leaving);
            const seat = n._seat || null;
            // 送餐的店員（n._emberWalk，lobby_cafe_regulars.js 的送餐那段開）走路也用衣櫥畫；其他人走路照舊用拍好的走路圖
            // 路人（opts.walker）：坐下、離開時也照衣櫥畫（底下那張是借來的圖，頭髮不對，不能露出來）
            if (moving && !(n._emberWalk && (b.opts.walker || (!n._sitting && !n._leaving)))) { _show(b, false); b.mode = ''; continue; }
            try { _draw(b, S, seat, now, walking); } catch (e) { console.warn('[LobbyEmber] 畫不出來，這位改回拍好的圖', b.id, e); unbind(b); }
        }
    }
    // 走路的人每一幀跟著挪（衣櫥那層一秒只重畫 10 次，位置不跟會一頓一頓的）
    let _rafOn = false;
    function _follow() {
        _rafOn = false;
        let any = false;
        for (const b of _binds) {
            if (window.LobbyStage?._S?.cutscene || !b.walkOn || !b.el || !b.on) continue;
            any = true;
            _place(b);
        }
        if (any) { _rafOn = true; requestAnimationFrame(_follow); }
    }
    function _place(b) {
        const n = b.n, w = b.w, h = b.h;
        const tf = 'translate3d(' + (n.x - w / 2).toFixed(1) + 'px,' + (n.y - h).toFixed(1) + 'px,0)' + (b.mirror && !b.bmp ? ' scaleX(-1)' : '');
        if (b._tf !== tf) { b.el.style.transform = tf; b._tf = tf; }
        const z = n.el.style.zIndex || '';
        if (b.el.style.zIndex !== z) b.el.style.zIndex = z;
    }

    // ---------- 桌上的餐點：吃的空檔也留在桌上（衣櫥只在吃那一口的動作裡畫杯盤，這裡從那個動作的頭／尾那格拿下來放進坐著那格） ----------
    const _itemBox = new WeakMap();     // 杯盤那組 → 給 c.bitmap 的 items 物件（同一組重用同一個）
    const ITEM_SEL = '[data-mochi="saucer"],[data-mochi="cup-down"],[data-mochi="plate"],[data-mochi="snack-plate"],[data-mochi="snack-down"]';
    const BITES = 6;                    // 吃幾口就吃完（之後只剩空盤子／杯子、不再吃）
    function _itemsOf(ready, motion, state) {
        const k = motion + '|' + state;
        ready.items = ready.items || {};
        if (ready.items[k] != null) return ready.items[k];
        // 蛋糕、布丁吃完：衣櫥沒有空的蛋糕盤，用可頌那個空盤子（同一個位置、同一把尺）；不然吃完還剩一大塊，看起來像卡住（11-19）
        if (state === 'done' && (motion === 'biteFork' || motion === 'biteSpoon')) return (ready.items[k] = _itemsOf(ready, 'snackBite', 'done'));
        const c = ready.c, len = c.length({ motion, view: 'side' });
        const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        sv.innerHTML = c.inner({ motion, view: 'side', t: state === 'whole' ? 0 : len - 0.01, blink: 0 });
        const out = {};
        sv.querySelectorAll(ITEM_SEL).forEach(e => {
            if (e.parentElement && e.parentElement.closest && e.parentElement.closest(ITEM_SEL)) return;
            const tag = e.getAttribute('data-mochi');
            if (state === 'done' && tag === 'snack-down') return;   // 可頌吃完：只剩空盤子
            out[tag] = (out[tag] || '') + e.outerHTML;
        });
        return (ready.items[k] = out);
    }

    function _draw(b, S, seat, now, walking) {
        const n = b.n, c = b.ready.c, G = b.ready.geo;
        // 他在舞台上那一格的位置大小（同 lobby_stage 的 placeSheetActor／placeActor）
        let w, h = n.h;
        if (b.opts.box === 'img') w = h * 423 / 487;   // 單張圖的人：當成走路圖那一格的比例
        else if (n.frameW && n.frameH) w = h * n.frameW / n.frameH;
        else return;
        const left = n.x - w / 2, top = n.y - h;
        const el = _layer(b, S.world);
        // 現在演什麼
        let view = 'front', mirror = false, motion = seat ? 'sitTable' : 'idle', react = null;
        let items = null, eatKind = null;
        if (!seat && n._emberWalk) {
            // 送餐的店員：走路照這一格往哪挪換面；端著盤子走＝側面「送餐走路」、上下走＝端盤（衣櫥的送餐走路只有側面）；停下來照送餐那段給的姿勢
            const dx = n.x - (b.px == null ? n.x : b.px), dy = n.y - (b.py == null ? n.y : b.py);
            b.px = n.x; b.py = n.y;
            if (walking && Math.abs(dx) + Math.abs(dy) > 0.01) b.dir = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
            const P = !walking && n._emberPose;
            if (P) { motion = P.motion; view = P.view || 'front'; mirror = !!P.mirror; }
            else {
                const d = walking ? (b.dir || 0) : 0;
                view = d === 3 ? 'back' : (d === 1 || d === 2) ? 'side' : 'front';
                mirror = d === 2;
                const RF = window.ROOM_FURNITURE;   // 上下走端盤：衣櫥只有站著端盤，踏步借房間那支 stepMotion（沒載到就照舊）
                motion = walking ? (n._tray ? (view === 'side' ? 'trayWalk' : RF && RF.stepMotion ? RF.stepMotion(c, 'trayStep') : 'tray') : 'walk') : (n._tray ? 'tray' : 'idle');
            }
        }
        const mode = seat ? 'seat' : (walking ? 'walk:' : 'stand:') + motion + view;
        if (b.mode !== mode) { b.mode = mode; b.t0 = now; b.act = null; b.nextEat = now + 4 + Math.random() * 10; }
        let t = now - b.t0;
        if (seat) {
            view = 'side'; mirror = !!seat.right;   // 衣櫥的側面臉朝左；椅子朝右坐的要翻過來
            const e = b.opts.entry ? b.opts.entry() : null;
            // 送來了才吃（opts.served 沒給＝一坐下就有）；剛送到的過幾秒吃第一口
            const served = !b.opts.served || b.opts.served();
            if (served && !b.wasServed) { b.wasServed = true; b.nextEat = now + 2 + Math.random() * 3; }
            eatKind = served && e && e.item ? _eatOf(e.item) : null;
            if (b.act) {
                const len = c.length({ motion: b.act.motion, view, react: b.act.react });
                if (now - b.act.t0 >= len) { b.act = null; b.t0 = now; b.bites = (b.bites || 0) + 1; b.nextEat = now + 7 + Math.random() * 8; }   // 兩口之間 7～15 秒（以前 18～43 秒，看起來像吃一口就不動了）
            } else if (eatKind && now >= b.nextEat && (b.bites || 0) < BITES) {
                b.act = { motion: eatKind, react: _reactOf(e.line, _hash(n.key + ':' + Math.floor(now / 60))), t0: now };
            }
            if (b.act) { motion = b.act.motion; react = b.act.react; t = now - b.act.t0; }
            if (eatKind) {
                const bites = b.bites || 0;
                items = b.act ? (bites ? _itemsOf(b.ready, eatKind, 'bitten') : null)   // 吃的那一口：衣櫥自己畫杯盤；咬過的別在下一口開頭又變回完整的
                    : _itemsOf(b.ready, eatKind, bites >= BITES ? 'done' : bites ? 'bitten' : 'whole');
            }
        } else if (!n._emberWalk) {
            const d = n.dir || 0;
            view = d === 3 ? 'back' : (d === 1 || d === 2) ? 'side' : 'front';
            mirror = d === 2;
        }
        // viewBox：常客照拍走路圖那套對位；坐著照坐姿圖那套；員工（單張圖）照走路圖那格
        let vb;
        if (seat) {
            const vw = SIT_W, vh = vw * h / w;
            vb = [G.seat.cx - vw / 2, G.seat.hip - SIT_HIP, vw, vh];
        } else {
            const vw = CELL_W, vh = vw * h / w;
            vb = [G.cx[view] - vw / 2, G.ground - vh, vw, vh];
        }
        b.w = w; b.h = h; b.mirror = mirror;
        if (b.bmp) {
            // 杯盤交給入口在點陣化之前放：吃的那一口把盤子換成咬過的、坐著的空檔把杯盤插在拳頭前面。
            //   同一組杯盤用同一個物件（入口照物件記雜湊，不用每格重算一大串字）
            let it = null;
            if (items) {
                const box = _itemBox.get(items) || {};
                if (!_itemBox.has(items)) _itemBox.set(items, box);
                it = b.act ? (box.rep || (box.rep = { replace: items }))
                    : (box.ins || (box.ins = { before: 'fist', html: Object.values(items).join('') }));
            }
            const S2 = window.LobbyStage && LobbyStage._S;
            const bm = c.bitmap({ motion, view, t, react, clock: now + b.clock, vb, mirror, h: h * ((S2 && S2.scale) || 1), strip: STRIP, items: it });
            if (bm && bm.img && bm !== b.lastBm) {   // 跟上一格同一張（入口回的同一個物件）就不重貼
                b.lastBm = bm;
                const cv = el.firstChild, W = bm.img.width, H = bm.img.height;
                if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
                const g = cv.getContext('2d');
                g.clearRect(0, 0, W, H);
                g.drawImage(bm.img, 0, 0, W, H);
                b.drawn = true;
            }
            // 送來了、還沒開始吃：先叫入口在背景把那一口的動作畫起來（入口有節流，最多佔主執行緒約 6%），
            //   不然六位同時第一次吃時前幾秒會一格一格跳。每位每種吃法暖一次；反應那段（react）吃了才知道，不暖
            if (eatKind && !b.act && c.warm && !(b.warmed || (b.warmed = {}))[eatKind]) {
                b.warmed[eatKind] = true;
                try { const len = c.length({ motion: eatKind, view }); const w = c.warm({ motion: eatKind, view, vb, mirror, h: h * ((S2 && S2.scale) || 1), strip: STRIP, items: null }, { from: 0, to: len }); if (w && w.catch) w.catch(() => {}); } catch (e) {}
            }
            // 還沒畫過的那格（入口在背景畫）：先留上一格；一格都還沒有就先不蓋，底下拍好的圖照常露著
            _place(b);
            const ws = w.toFixed(1) + 'px', hs = h.toFixed(1) + 'px';
            if (el.style.width !== ws) el.style.width = ws;
            if (el.style.height !== hs) el.style.height = hs;
            if (b.drawn) _show(b, true);
            b.walkOn = !!walking;
            if (walking && !_rafOn) { _rafOn = true; requestAnimationFrame(_follow); }
            return;
        }
        const sv = el.firstChild;
        sv.setAttribute('viewBox', vb.map(v => v.toFixed(2)).join(' '));
        _fill(sv, c.inner({ motion, view, t, react, clock: now + b.clock }));
        if (items) {
            if (b.act) {   // 吃的那一口裡：盤子／可頌換成咬過的
                sv.querySelectorAll('[data-mochi="plate"],[data-mochi="snack-down"]').forEach(x => { const r = items[x.getAttribute('data-mochi')]; if (r) x.outerHTML = r; });
            } else {       // 坐著的空檔：杯盤放在桌上、手底下
                const html = Object.values(items).join('');
                const fist = sv.querySelector('[data-mochi^="fist"]');
                if (html) { if (fist) fist.insertAdjacentHTML('beforebegin', html); else sv.insertAdjacentHTML('beforeend', html); }
            }
        }
        b.w = w; b.h = h; b.mirror = mirror;
        _place(b);
        const ws = w.toFixed(1) + 'px', hs = h.toFixed(1) + 'px';
        if (el.style.width !== ws) el.style.width = ws;
        if (el.style.height !== hs) el.style.height = hs;
        _show(b, true);
        b.walkOn = !!walking;
        if (walking && !_rafOn) { _rafOn = true; requestAnimationFrame(_follow); }
    }

    // 🤲 這位身上的一隻拳頭，單獨一張圖（書咖備餐時在櫃檯上搓泡泡，lobby_cafe_prep.js）：衣櫥正面站著那格裡的拳頭原樣拿出來，膚色、描邊跟他身上一樣。
    //   沒綁衣櫥、衣櫥那格沒有拳頭 → null（那邊自己畫圓的）。每人做一次，記在綁定上
    async function fistImg(n) {
        const b = n && n._ember;
        if (!b || !b.ready || !b.ready.c || typeof b.ready.c.inner !== 'function') return null;
        if (b.fist !== undefined) return b.fist;
        b.fist = null;
        const NS = 'http://www.w3.org/2000/svg', G = b.ready.geo || {};
        const cx = (G.cx && G.cx.front) || 0, gy = G.ground || 0;
        const vb = [cx - CELL_W, gy - CELL_W * 2, CELL_W * 2, CELL_W * 2.2], PXW = 400, k = PXW / vb[2];
        const sv = document.createElementNS(NS, 'svg');
        sv.setAttribute('viewBox', vb.join(' '));
        sv.setAttribute('width', PXW); sv.setAttribute('height', Math.round(vb[3] * k));
        sv.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none';
        try {
            sv.innerHTML = b.ready.c.inner({ motion: 'idle', view: 'front', t: 0, blink: 0, clock: 0 });
            document.body.appendChild(sv);
            const f = sv.querySelector('[data-mochi^="fist"]');
            if (!f) return null;
            const R = sv.getBoundingClientRect(), r = f.getBoundingClientRect();
            if (!r.width || !r.height) return null;
            const pad = 2, x = vb[0] + (r.left - R.left) / k - pad, y = vb[1] + (r.top - R.top) / k - pad, w = r.width / k + pad * 2, h = r.height / k + pad * 2;
            let html = f.outerHTML;   // 拳頭外面那幾層的位移照原樣包回去
            for (let p = f.parentElement; p && p !== sv; p = p.parentElement) { const t = p.getAttribute('transform'); if (t) html = '<g transform="' + t.replace(/"/g, '&quot;') + '">' + html + '</g>'; }
            const defs = [...sv.querySelectorAll('defs')].map(d => d.outerHTML).join('');
            const out = 120, src = '<svg xmlns="' + NS + '" viewBox="' + [x, y, w, h].map(v => v.toFixed(2)).join(' ') + '" width="' + out + '" height="' + Math.round(out * h / w) + '">' + defs + html + '</svg>';
            const img = new Image();
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
            await img.decode();
            b.fist = img;
        } catch (e) { b.fist = null; }
        finally { try { sv.remove(); } catch (e) {} }
        return b.fist;
    }

    window.LobbyEmber = {
        runtime,                    // → Promise<EmberRuntime 或 null（拿不到衣櫥）>
        bind, unbind, fistImg,
        eyeSeg, EYE_SETS,           // 👀 大家共用的眼睛：eyeSeg(固定這人的字, 女生?, 眼色hex) → 長相 id 第六格「款式~hex」（素顏企劃照試鏡照挑色也叫這個）
        mixLook, prepare,           // 🚶 路過的客人：隨機長相、進門前先把衣櫥那個人做好（lobby_cafe_regulars.js 用）
        look: charOf, wakeForDraw,
        // 造型店（lobby_styleshop.js）：拿衣櫥入口做事，跟大廳的小人排同一條隊（衣櫥本體同時只能點一套）
        queued: (fn) => (_queue = _queue.then(async () => { const rt = await runtime(); return rt ? fn(rt) : null; }).catch(e => { console.warn('[LobbyEmber] 造型店那件沒做成', e); return null; })),
        quickPack,                  // 配方的髮型、整套是常客那幾套 → 拼好的 { spec, pack }（不叫衣櫥重做）；不行回 null（造型店用）
        recipeId: (r) => 'rx:' + JSON.stringify(r),              // 長相 id → Promise<{ c, geo } 或 null>；跟大廳共用同一條排隊和快取（經紀公司 os_raw_agency_ui.js 用）
        setHair,                    // 自己的一頂頭髮登記進來（長相 id 第五格指它）
        // 髮片圖那支（lobby_hair_sheet.js）用：拿某位常客的角色包（沒做過就做）、拿一個包做一個不進快取的人（用完自己 dispose）。都排同一條隊
        headPack: (gid) => (_queue = _queue.then(async () => { const rt = await runtime(); return rt ? _headPack(rt, gid, true) : null; }).catch(() => null)),
        packChar: (pack, skin) => (_queue = _queue.then(async () => { const rt = await runtime(); return rt ? rt.character({ id: 'sheet-' + Date.now(), skin: skin || null }, { pack }) : null; }).catch(() => null)),
        _binds: () => _binds,       // console 診斷用
        _eatOf, _reactOf,
    };
})();
