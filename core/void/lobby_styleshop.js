// ----------------------------------------------------------------
// [檔案] core/void/lobby_styleshop.js
// 職責：👗 造型店：主角自己配樣子（整套、上衣、外套、下身、鞋、配件、髮型、髮色、眼睛、膚色，衣服各自換顏色）。
//   開在角色中心「你」的裝扮頁上面（蓋住整個角色中心，頂列跟它同一套）；左邊一面鏡子照著現在配的樣子（會呼吸、眨眼、可以轉身），右邊是衣架。
//   東西全部從隔壁衣櫥的入口拿（ember-runtime.js 第 7 段：catalog／restyle／walkFrames／svgToPng），排 LobbyEmber 的同一條隊。
//   按「穿好了」：照衣櫥給的九格拍成 3×4 走路圖（跟常客那批同一格大小、同一把尺），存進大廳素材庫，當主角的造型；
//     配方一起存（skin.recipe），拿得到衣櫥的地方站著照配方疊衣櫥活的那層（lobby_stage.js 的 _applySkin）。
//   拿不到衣櫥（網頁版、朋友的酒館）：店不開，寫一句為什麼；之前存好的走路圖照樣在大廳看得到。
// 依賴：window.LobbyEmber（queued／runtime／recipeId）、window.LobbyStage（_b.saveSkin／applySkin／idbPut／idbDel／skins、_S.player）、
//   window.OS_CHAR_GALLERY（開角色中心）、AUI。呼叫端：lobby_dress.js 裝扮頁「造型店」那張卡、aurelia_gate.js 行李箱「到了去造型店」。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const doc = document;
    const CELL_W = 423, CELL_H = 487, PX = 1.2;   // 走路圖一格（常客那批 cafe_dolls_v1 的格子），衣櫥一單位畫成 1.2px
    const HK = +(209 / 190).toFixed(3);            // 跟常客一樣大（lobby_cafe_regulars.js 的 NPC_H／lobby_stage.js 的 PLAYER_H）
    const START = 'street-woman';                  // 沒挑過樣子的人從這位改起（開場預設的第一位）
    // 名字帶 AI 品牌的（宿舍住戶的招牌衣服）：介面上不出品牌字；整套那幾件直接不列（拆開的上衣、配件照樣能挑）
    const BRAND = /^(claude|lorde|deepseek|deepsek|deeepseek|gemini|codex|aluo|阿洛)\b\s*/i;
    const PALETTE = ['#f4efe6', '#d9d4cc', '#8a8f99', '#2b2f3a', '#6b4a3a', '#a8683a', '#e8c26a', '#c0392b', '#e48aa8', '#8a5ad6', '#3b78d8', '#2f8f6f'];
    const EYE_COLORS = ['#6b4a3a', '#a8683a', '#3f8f4f', '#3b78d8', '#8a5ad6', '#c0392b', '#2b2f3a', '#9aa3ad'];
    // 衣架的分頁：part＝存在配方哪一格；color＝這一格能換顏色（colors 裡的哪一格）；slow＝換了要等衣櫥重做（約 20 秒）
    const TABS = [
        { k: 'outfit', label: '整套', icon: 'fa-shirt' },
        { k: 'top', label: '上衣', icon: 'fa-shirt', color: 'top' },
        { k: 'outer', label: '外套', icon: 'fa-vest', color: 'outer' },
        { k: 'bottom', label: '下身', icon: 'fa-person-dress', color: 'bottom' },
        { k: 'shoes', label: '鞋子', icon: 'fa-shoe-prints', color: 'shoes' },
        { k: 'acc', label: '配件', icon: 'fa-glasses', color: 'hat' },
        { k: 'hair', label: '髮型', icon: 'fa-scissors', slow: true },
        { k: 'hairColor', label: '髮色', icon: 'fa-palette' },
        { k: 'eyes', label: '眼睛', icon: 'fa-eye' },
        { k: 'skin', label: '膚色', icon: 'fa-hand' },
    ];

    let S = null;   // 開著的那一間：{ root, host, cat, c, R, cur, view, tab, timer, busy, actor, start }

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const nm = (s) => String(s || '').replace(BRAND, '').replace(/^常客・|^書咖常客・|^書咖/, '') || String(s || '');
    const LE = () => window.LobbyEmber || win.LobbyEmber;
    const LS = () => window.LobbyStage || win.LobbyStage;
    const A = () => window.AUI || win.AUI;
    const q = (s) => S && S.root.querySelector(s);

    // 拿得到衣櫥嗎（拿不到的地方入口照開，店裡寫一句為什麼）
    async function available() {
        const L = LE();
        if (!L || !L.runtime) return false;
        try { return !!(await L.runtime()); } catch (e) { return false; }
    }

    // ---------- 開店 ----------
    // opts.actor＝大廳裡的主角（沒給就找舞台上的那個）；opts.host＝角色中心那一層（沒給就自己開角色中心）
    async function open(opts) {
        opts = opts || {};
        if (S) return;
        const st = LS();
        const actor = opts.actor || (st && st._S && st._S.player) || { key: 'player', name: '你' };
        // 清單鉛筆也能改別張證。此時不露出只會操作現用人設的角色中心底頁。
        const other = opts.personaId && opts.personaId !== win.OS_PERSONA.getCurrent().id;
        let host = opts.host || doc.querySelector('.acg-root');
        if (!host && !other) {
            const G = window.OS_CHAR_GALLERY || win.OS_CHAR_GALLERY;
            if (G && G.open) { try { await G.open(actor.name || '你', { actor, tab: 'dress' }); } catch (e) {} }
            host = doc.querySelector('.acg-root');
        }
        build(host, actor);
        const shop = S;
        shop.personaId = opts.personaId;
        shop.onWear = opts.onWear;
        const ready = await available();
        if (S !== shop) return;
        if (!ready) { showClosed(); return; }
        start();
    }

    function build(host, actor) {
        const root = doc.createElement('div');
        root.className = 'lss' + (host ? '' : ' lss-alone');
        root.innerHTML =
            '<div class="acg-head lss-head">' +
                '<button class="acg-back lss-back" type="button" aria-label="返回"><i class="fa-solid fa-chevron-left"></i></button>' +
                '<span class="acg-title">造型店</span><span class="acg-head-sp"></span>' +
            '</div>' +
            '<div class="lss-body">' +
                '<section class="lss-mirror">' +
                    '<div class="lss-frame"><div class="lss-glass">' +
                        '<svg class="lss-doll" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMax meet"></svg>' +
                        '<div class="lss-wait"><i class="fa-solid fa-wand-magic-sparkles"></i><span class="lss-wait-t">衣櫥開門中</span><span class="lss-wait-d">第一次要等半分鐘左右</span></div>' +
                    '</div></div>' +
                    '<div class="lss-turn" role="group" aria-label="轉身">' +
                        '<button type="button" data-view="front" class="on">正面</button><button type="button" data-view="side">側面</button><button type="button" data-view="back">背面</button>' +
                    '</div>' +
                '</section>' +
                '<section class="lss-rack">' +
                    '<nav class="lss-tabs"></nav>' +
                    '<div class="lss-items"></div>' +
                    '<div class="lss-colors" hidden></div>' +
                    '<div class="lss-foot">' +
                        '<button class="lss-undo" type="button" hidden><i class="fa-solid fa-rotate-left"></i>換回進來時的樣子</button>' +
                        '<button class="lss-go" type="button" disabled>穿好了</button>' +
                    '</div>' +
                '</section>' +
            '</div>';
        (host || doc.body).appendChild(root);
        S = { root, host, actor, view: 'front', tab: 'outfit', busy: 0, thumbs: new Map() };
        window.addEventListener('keydown', onEsc, true);
        root.querySelector('.lss-back').onclick = close;
        root.querySelectorAll('.lss-turn button').forEach(b => b.onclick = () => {
            S.view = b.dataset.view;
            root.querySelectorAll('.lss-turn button').forEach(x => x.classList.toggle('on', x === b));
            S.vb = null; draw();
        });
        root.querySelector('.lss-go').onclick = wear;
        root.querySelector('.lss-undo').onclick = undo;
    }

    function showClosed() {
        const body = q('.lss-body');
        body.innerHTML = '<div class="lss-closed"><i class="fa-solid fa-store-slash"></i>' +
            '<b>造型店今天沒開</b><span>這裡的衣櫥只在電腦上的酒館打得開。在那邊配好的樣子，這裡也看得到。</span>' +
            '<button class="lss-go" type="button">回裝扮頁</button></div>';
        if (!S.host) body.querySelector('.lss-go').textContent = '返回';
        body.querySelector('.lss-go').onclick = close;
    }

    function close() {
        if (!S) return;
        cancelAnimationFrame(S.timer);
        window.removeEventListener('keydown', onEsc, true);
        const c = S.c, held = S.held;
        try { S.root.remove(); } catch (e) {}
        S = null;
        if (c) { try { c.dispose(); } catch (e) {} }
        if (held && typeof held.releaseBaker === 'function') { try { held.releaseBaker(); } catch (e) {} }
    }
    // Esc 只關造型店：角色中心自己也接 Esc（os_char_gallery.js 的 onKey），不先攔下來一次會關兩層。
    //   開店時在 window 上用捕獲階段先接走；店裡的看圖、提示小窗開著時讓給它們
    function onEsc(ev) {
        if (ev.key !== 'Escape' || !S || doc.querySelector('.aud-mask.on, .opv-root')) return;
        ev.preventDefault(); ev.stopPropagation();
        close();
    }

    // ---------- 進來時的樣子 ----------
    function startRecipe() {
        const st = LS();
        let sk = null;
        try { sk = st && st._b && st._b.skins ? st._b.skins(S.personaId)['player'] : null; } catch (e) {}
        if (sk && sk.recipe) return JSON.parse(JSON.stringify(sk.recipe));
        return { id: (sk && sk.preset) || START };
    }
    // 現在穿什麼（給衣架標「選到的」）：配方沒寫的照那位常客原本那套
    // 身上現在穿哪個樣板（衣櫥 dressOf：常客那件 tee-bikercrop＝圓領 T 樣板＋酒紅色），衣架照它亮
    function curOf(R) {
        const out = curOfRecipe(R);
        let d = null;
        try { d = S.c && S.rt.dressOf ? S.rt.dressOf(S.c) : null; } catch (e) {}
        if (d) {
            const tid = (x) => x ? (x.template || x.id) : '';
            out.top = tid(d.top); out.outer = d.outer ? tid(d.outer) : 'none'; out.bottom = tid(d.bottom); out.shoes = tid(d.shoes);
            out.wear = { top: d.top && d.top.color, outer: d.outer && d.outer.color, bottom: d.bottom && d.bottom.color, shoes: d.shoes && d.shoes.color };
            out.print = d.print || null; out.emblem = d.emblem || null;
            // 長褲那格：寬窄（衣櫥的 wide 值）和身上真正穿的那件 id（小圖照它畫，才看得出現在的寬窄）
            out.width = (d.bottom && d.bottom.width != null) ? d.bottom.width : null;
            out.bottomId = (d.bottom && d.bottom.id) || null;
        }
        return out;
    }
    function curOfRecipe(R) {
        const cast = (S.rt.cast() || []).find(g => g.id === R.id) || {};
        const base = (S.cat.outfits || []).find(o => o.id === (R.outfit || cast.outfit)) || {};
        const pick = (k) => (R[k] !== undefined ? R[k] : base[k]);
        return {
            outfit: R.outfit || cast.outfit || '',
            top: pick('top'), outer: pick('outer') || 'none', bottom: pick('bottom'), shoes: pick('shoes'),
            acc: Array.isArray(R.acc) ? R.acc : (base.acc || []),
            hair: R.hair || cast.hair || '', hairColor: R.hairColor || '', eyeSet: R.eyeSet || '', eyeColor: R.eyeColor || '',
            skin: R.skin || '', colors: Object.assign({}, R.colors || {}),
        };
    }

    async function start() {
        const L = LE();
        S.R = startRecipe(); S.start = JSON.stringify(S.R);
        // 開店不先借衣櫥本體：髮型、整套換的都是常客那幾套，拼現成的包就好（LobbyEmber.quickPack），用不到衣櫥。
        //   以前開店就 holdBaker 開衣櫥＋熱身做一包，衣櫥跟這頁同一條主執行緒，那十幾秒按什麼都卡。只有換眼睛款式這種拼不出來的才借（_holdBaker）
        const got = await L.queued(async (rt) => {
            const cat = await rt.catalog();
            const tpl = rt.templates ? await rt.templates() : null;   // 衣架樣板（衣櫥面板那一格格：一種上衣一格，再挑顏色、圖樣、胸前圖案）
            let c = null;
            try {
                const qp = L.quickPack ? await L.quickPack(rt, S.R) : null;
                c = qp ? await rt.character(qp.spec, { pack: qp.pack }) : await rt.character(S.R);
            } catch (e) { console.warn('[造型店] 照存的配方做不出來，從頭配', e); }
            if (!c) { S.R = { id: START }; c = await rt.character(S.R); }
            return { rt, cat, tpl, c };
        });
        if (!S) { if (got && got.c) try { got.c.dispose(); } catch (e) {} return; }
        if (!got || !got.c) { showClosed(); return; }
        S.rt = got.rt; S.cat = got.cat; S.tpl = got.tpl; S.c = got.c;
        S.cur = curOf(S.R);
        q('.lss-wait').hidden = true;
        q('.lss-go').disabled = false;
        renderTabs(); renderTab();
        S.t0 = performance.now();
        // 呼吸一秒 30 格（以前每 0.1 秒一格＝一秒 10 格，看起來一頓一頓）；跟著螢幕刷新跑，分頁藏起來自己停。重畫一格約 3 毫秒
        let last = 0;
        const loop = (now) => { if (!S) return; if (now - last >= 33) { last = now; draw(); } S.timer = requestAnimationFrame(loop); };
        S.timer = requestAnimationFrame(loop);
        draw();
    }

    // ---------- 鏡子 ----------
    function draw() {
        if (!S || !S.c || doc.hidden) return;
        const sv = q('.lss-doll');
        if (!sv || LE().wakeForDraw()) return;
        try {
            if (!S.vb) {   // 這一面的框：照衣櫥拍走路圖那格（腳底在底、身體置中），換件後重量一次
                const f = S.c.walkFrames({ px: PX }).frames[S.view + '_stand'];
                const m = /viewBox="([^"]+)"/.exec(f.svg);
                S.vb = m ? m[1] : '0 0 400 450';
            }
            sv.setAttribute('viewBox', S.vb);
            const t = (performance.now() - S.t0) / 1000;
            sv.innerHTML = S.c.inner({ motion: 'idle', view: S.view, t, clock: t });
        } catch (e) { console.warn('[造型店] 鏡子畫不出來', e); }
    }
    function waiting(on, title, desc) {
        const w = q('.lss-wait'); if (!w) return;
        w.hidden = !on;
        if (on) { w.querySelector('.lss-wait-t').textContent = title || ''; w.querySelector('.lss-wait-d').textContent = desc || ''; }
        S.root.classList.toggle('lss-busy', !!on);
    }

    const PACK_KEYS = ['hair', 'sideHair', 'outfit', 'eyeSet'];   // 跟衣櫥入口同名那張：這幾格改了要換角色包
    // 借衣櫥本體（拼不出來、真的要衣櫥重做的時候才借；關店 releaseBaker 還回去）
    function _holdBaker(rt) {
        if (!S || S.held || !rt || typeof rt.holdBaker !== 'function') return;
        try { rt.holdBaker(); S.held = rt; } catch (e) { console.warn('[造型店] 借衣櫥失敗，照舊', e); }
    }
    // 換一樣：快的不用重做（換件、換色、髮色、眼睛顏色、膚色，約 0.1 秒）；
    //   髮型、整套：拼常客現成的包（LobbyEmber.quickPack，約 0.1 秒；那位常客的包還沒做過才要等衣櫥做一次）；
    //   眼睛款式拼不出來，照舊叫衣櫥重做。0.3 秒內好的不蓋「等一下」那層
    async function change(delta, slow) {
        if (!S || !S.c || S.busy) return;
        S.busy++;
        const wt = slow ? setTimeout(() => { if (S) waiting(true, '換造型中', '髮型師在弄，第一次大概十秒'); }, 300) : 0;
        try {
            const L = LE();
            // 動到包的那幾格（髮型、側髮、整套、眼睛款式）先拼現成的包換上，剩下的（件、色）照舊交 restyle（它會把 null 當成回到原本那件）
            const needPack = PACK_KEYS.some(k => k in delta);
            const quick = needPack && L.quickPack && await L.queued(async (rt) => {
                const want = Object.assign({}, S.c.spec);
                PACK_KEYS.forEach(k => { if (k in delta) { if (delta[k] == null) delete want[k]; else want[k] = delta[k]; } });
                const qp = await L.quickPack(rt, want);
                if (!qp || !S) return false;
                PACK_KEYS.forEach(k => { if (qp.spec[k] == null) delete S.c.spec[k]; else S.c.spec[k] = qp.spec[k]; });
                S.c.pack = qp.pack;
                const rest = Object.assign({}, delta);
                PACK_KEYS.forEach(k => { delete rest[k]; });
                await S.c.restyle(rest);
                return true;
            });
            if (!quick) {
                if (slow) await L.queued(async (rt) => _holdBaker(rt));
                await L.queued(() => S.c.restyle(delta));
            }
            if (!S) return;
            for (const k in delta) {
                if (k === 'colors') { S.R.colors = Object.assign({}, S.R.colors || {}, delta.colors); for (const ck in S.R.colors) if (S.R.colors[ck] == null) delete S.R.colors[ck]; if (!Object.keys(S.R.colors).length) delete S.R.colors; }
                else if (delta[k] === null) delete S.R[k];
                else S.R[k] = delta[k];
            }
            S.cur = curOf(S.R);
            S.vb = null; draw();
            renderTab();
            q('.lss-undo').hidden = JSON.stringify(S.R) === S.start;
        } catch (e) {
            console.warn('[造型店] 沒換成', delta, e);
            const a = A(); if (a && a.toast) a.toast('這件沒換成，再試一次');
        } finally {
            clearTimeout(wt);
            if (S) { S.busy--; if (slow) waiting(false); }
        }
    }

    // ---------- 衣架 ----------
    function renderTabs() {
        const nav = q('.lss-tabs');
        nav.innerHTML = TABS.map(t => '<button type="button" data-k="' + t.k + '"' + (t.k === S.tab ? ' class="on"' : '') + '><i class="fa-solid ' + t.icon + '"></i>' + t.label + '</button>').join('');
        nav.querySelectorAll('button').forEach(b => b.onclick = () => {
            S.tab = b.dataset.k;
            nav.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
            q('.lss-items').scrollTop = 0;
            renderTab();
        });
    }
    function listOf(k) {
        const C = S.cat;
        if (k === 'outfit') return C.outfits.filter(o => !BRAND.test(o.id)).map(o => ({ id: o.id, name: nm(o.name), thumb: { top: o.top, outer: o.outer || 'none', bottom: o.bottom, shoes: o.shoes, acc: o.acc || [] } }));
        // 上衣、外套、下身、鞋：衣櫥的樣板（一種一格，常客那些同樣板換色的不另列）；小圖只畫那一件
        const T = S.tpl;
        if (T && (k === 'top' || k === 'outer' || k === 'bottom' || k === 'shoes')) {
            const list = T[k].map(o => ({ id: o.id, name: nm(o.name), slot: k, can: o.can || {} }));
            return k === 'outer' ? [{ id: 'none', name: '不穿外套', slot: k, svg: '<i class="fa-solid fa-ban lss-th-ic"></i>' }].concat(list) : list;
        }
        if (k === 'top') return C.tops.map(o => ({ id: o.id, name: nm(o.name), thumb: { top: o.id } }));
        if (k === 'outer') return [{ id: 'none', name: '不穿外套', thumb: { outer: 'none' } }].concat(C.outers.map(o => ({ id: o.id, name: nm(o.name), thumb: { outer: o.id } })));
        if (k === 'bottom') return C.bottoms.map(o => ({ id: o.id, name: nm(o.name), thumb: { bottom: o.id } }));
        if (k === 'shoes') return C.shoes.map(o => ({ id: o.id, name: nm(o.name), thumb: { shoes: o.id } }));
        if (k === 'acc') return C.acc.map(o => ({ id: o.id, name: nm(o.name), hat: !!o.hat, thumb: { acc: [o.id] } }));
        // 髮型只放常客和店員那 20 頂：三面都有。其他（LoRA 那批、自己存的）沒有背面，轉身會變光頭
        if (k === 'hair') return C.hair.filter(h => /^書咖(常客|店員)・/.test(h.name)).map(h => ({ id: h.name, name: nm(h.name), svg: h.thumb }));
        if (k === 'eyes') return C.eyeSets.map((e, i) => ({ id: e.name, name: '眼睛 ' + (i + 1), svg: e.thumb }));
        return [];
    }
    function isOn(k, id) {
        const c = S.cur;
        if (k === 'acc') return (c.acc || []).indexOf(id) >= 0;
        if (k === 'eyes') return c.eyeSet === id;
        return String(c[k] || '') === String(id);
    }
    // 色票的顏色由這裡塗上（不寫進 HTML 的 style）
    const paintDots = (el) => el.querySelectorAll('[data-c]').forEach(x => x.style.setProperty('--c', x.dataset.c));
    function renderTab() {
        const k = S.tab, box = q('.lss-items'), cbox = q('.lss-colors');
        const tab = TABS.find(t => t.k === k);
        cbox.hidden = true; cbox.innerHTML = '';
        if (k === 'hairColor') {
            box.innerHTML = '<div class="lss-swatches">' + [{ id: '', name: '原本的', hex: '' }].concat(S.cat.hairColors).map(h =>
                '<button type="button" class="lss-sw' + ((S.cur.hairColor || '') === h.id ? ' on' : '') + (h.hex ? '' : ' lss-sw-none') + '" data-id="' + esc(h.id) + '" title="' + esc(h.name) + '"><i' + (h.hex ? ' data-c="' + esc(h.hex) + '"' : '') + '></i><span>' + esc(h.name) + '</span></button>').join('') + '</div>';
            paintDots(box); box.querySelectorAll('.lss-sw').forEach(b => b.onclick = () => change({ hairColor: b.dataset.id || null }));   // 髮色衣櫥當場轉色（12-03 起不用重做）
            return;
        }
        if (k === 'skin') {
            box.innerHTML = '<div class="lss-swatches">' + [{ id: '', name: '原本的', hex: '' }].concat(S.cat.skins).map(h =>
                '<button type="button" class="lss-sw' + ((S.cur.skin || '') === h.id ? ' on' : '') + (h.hex ? '' : ' lss-sw-none') + '" data-id="' + esc(h.id) + '" title="' + esc(h.name) + '"><i' + (h.hex ? ' data-c="' + esc(h.hex) + '"' : '') + '></i><span>' + esc(h.name) + '</span></button>').join('') + '</div>';
            paintDots(box); box.querySelectorAll('.lss-sw').forEach(b => b.onclick = () => change({ skin: b.dataset.id || null }));
            return;
        }
        const list = listOf(k);
        box.innerHTML = '<div class="lss-grid">' + list.map(it =>
            '<button type="button" class="lss-it' + (isOn(k, it.id) ? ' on' : '') + '" data-id="' + esc(it.id) + '">' +
                '<span class="lss-th">' + (it.svg || '') + '</span><span class="lss-nm">' + esc(it.name) + '</span></button>').join('') + '</div>';
        // 衣服的小圖：衣櫥照那一件畫一個穿著的人（一張約 0.1 秒），一張一張補上，畫過的記住
        if (k !== 'hair' && k !== 'eyes') fillThumbs(k, list);
        box.querySelectorAll('.lss-it').forEach(b => b.onclick = () => pick(k, b.dataset.id, list));
        optRows(k);
    }
    async function fillThumbs(k, list) {
        const my = S;
        for (const it of list) {
            if (S !== my || S.tab !== k) return;
            if (it.svg) continue;
            // 樣板：穿在身上那格照現在的顏色、圖樣、胸前圖案畫；其他格照樣板原本的
            const on = it.slot && String(S.cur[k] || '') === it.id;
            const gopt = on ? { color: (S.cur.colors || {})[k] || (S.cur.wear || {})[k], print: k === 'top' ? S.cur.print || undefined : undefined, emblem: k === 'top' ? S.cur.emblem || undefined : undefined } : {};
            const gid = (on && k === 'bottom' && S.cur.bottomId) ? S.cur.bottomId : it.id;   // 長褲換了寬窄：穿著那格畫現在那件
            const key = it.slot ? JSON.stringify([it.slot, gid, gopt]) : JSON.stringify(it.thumb);
            let svg = S.thumbs.get(key);
            if (!svg) {
                svg = await LE().queued(async (rt) => {
                    const r = it.slot ? await rt.garmentThumb(it.slot, gid, gopt) : await rt.outfitThumb(it.thumb, { view: 'front' });
                    return r ? (r.outerHTML || String(r)) : '';
                });
                if (S !== my) return;
                if (svg) S.thumbs.set(key, svg);
            }
            const el = S.root.querySelector('.lss-it[data-id="' + CSS.escape(it.id) + '"] .lss-th');
            if (el && svg) el.innerHTML = svg;
        }
    }
    function pick(k, id, list) {
        if (k === 'outfit') {   // 整套＝把那套的上衣、外套、下身、鞋、配件一次換上（拆開換，不用重做）
            const o = S.cat.outfits.find(x => x.id === id); if (!o) return;
            return change({ top: o.top, outer: o.outer || 'none', bottom: o.bottom, shoes: o.shoes, acc: o.acc || [], outfit: id, colors: { top: null, outer: null, bottom: null, shoes: null, hat: null } });
        }
        if (k === 'acc') {      // 配件可以戴好幾樣；帽子同時只戴一頂
            const it = list.find(x => x.id === id);
            let acc = (S.cur.acc || []).slice();
            if (acc.indexOf(id) >= 0) acc = acc.filter(x => x !== id);
            else { if (it && it.hat) acc = acc.filter(x => !(list.find(y => y.id === x) || {}).hat); acc.push(id); }
            return change({ acc });
        }
        if (k === 'hair') {     // 髮型：正面、側面同一頂（常客那批兩邊同名）
            const side = S.cat.sideHair.some(h => h.name === id) ? id : undefined;
            return change(side ? { hair: id, sideHair: side } : { hair: id }, true);
        }
        if (k === 'eyes') return change({ eyeSet: id }, true);
        // 換樣板：那一格的顏色回到樣板原本的（不然換一件新的還是舊的顏色）；換上衣也拿掉不適用的圖樣
        if (k === 'top' || k === 'outer' || k === 'bottom' || k === 'shoes') return change(Object.assign({ [k]: id, colors: { [k]: null } }, k === 'top' ? { print: false } : {}));
        return change({ [k]: id });
    }
    // 衣架底下那幾排：顏色（色票＋原色＋自己調）；上衣能加的另外排圖樣、胸前圖案；眼睛那頁是眼睛顏色。
    //   全部用 data-* 標，點了統一在 cbox.onclick 裡換
    const dotRow = (label, act, now, palette) => '<div class="lss-orow"><span class="lss-cl">' + label + '</span>' +
        '<button type="button" class="lss-dot lss-dot-none' + (now ? '' : ' on') + '" data-' + act + '="" title="原本的顏色"><i class="fa-solid fa-ban"></i></button>' +
        palette.map(h => '<button type="button" class="lss-dot' + (String(now).toLowerCase() === h ? ' on' : '') + '" data-' + act + '="' + h + '" data-c="' + h + '" title="' + h + '"></button>').join('') +
        '<label class="lss-dot lss-dot-own' + (now && palette.indexOf(String(now).toLowerCase()) < 0 ? ' on' : '') + '" title="自己調"><i class="fa-solid fa-eye-dropper"></i><input type="color" data-own="' + act + '" value="' + esc(now || palette[palette.length - 3] || '#3b78d8') + '"></label></div>';
    const chipRow = (label, act, now, items) => '<div class="lss-orow"><span class="lss-cl">' + label + '</span>' +
        items.map(o => '<button type="button" class="lss-chip' + (String(now || '') === String(o.id) ? ' on' : '') + '" data-' + act + '="' + esc(o.id) + '">' + esc(o.name) + '</button>').join('') + '</div>';
    function optRows(k) {
        const cbox = q('.lss-colors'), tab = TABS.find(t => t.k === k), rows = [], O = S.tpl && S.tpl.options;
        // 長褲那格（衣櫥 can.width）：寬窄先排，顏色在後
        if (k === 'bottom' && S.tpl && O && Array.isArray(O.widths) && O.widths.length) {
            const t = S.tpl.bottom.find(x => x.id === S.cur.bottom);
            if (t && t.can && t.can.width) rows.push(chipRow('寬窄', 'wd', S.cur.width == null ? '' : String(S.cur.width), O.widths.map(w => ({ id: String(w.value), name: w.name }))));
        }
        if (tab.color) rows.push(dotRow(tab.color === 'hat' ? '帽子顏色' : '顏色', 'col', (S.cur.colors || {})[tab.color] || '', PALETTE));
        if (k === 'top' && S.tpl && O) {
            const t = S.tpl.top.find(x => x.id === S.cur.top), can = (t && t.can) || {};
            if (can.emblem) rows.push(chipRow('胸前', 'emb', S.cur.emblem || '', O.emblems));
            if (can.print) {
                const pr = S.cur.print || null;
                rows.push(chipRow('圖樣', 'pk', pr ? pr.kind : '', [{ id: '', name: '沒有' }].concat(O.printKinds)));
                if (pr && pr.kind === 'single') { rows.push(chipRow('圖案', 'pm', pr.motif || '', O.printMotifs)); rows.push(chipRow('放哪', 'pp', pr.place || '', O.printPlaces)); }
                if (pr) rows.push(dotRow('圖樣顏色', 'pi', (pr.colors && pr.colors[0]) || '', O.printInks));
            }
        }
        if (k === 'eyes') rows.push(dotRow('眼睛顏色', 'eye', S.cur.eyeColor || '', EYE_COLORS));
        cbox.hidden = !rows.length;
        cbox.innerHTML = rows.join('');
        paintDots(cbox);
        const part = tab.color;
        const print = (patch) => { const pr = Object.assign({ kind: 'stripes', seed: 'a', scale: 1, angle: 0, colors: [] }, S.cur.print || {}, patch); if (pr.kind === 'single') { pr.motif = pr.motif || 'star'; pr.place = pr.place || 'chest'; } return change({ print: pr }); };
        const apply = (act, v) => {
            if (act === 'col') return change({ colors: { [part]: v || null } });
            if (act === 'eye') return change({ eyeColor: v || null });
            if (act === 'emb') return change({ emblem: v });
            if (act === 'pk') return v ? print({ kind: v }) : change({ print: false });
            if (act === 'pm') return print({ motif: v });
            if (act === 'pp') return print({ place: v });
            if (act === 'pi') return print({ colors: v ? [v] : [] });
            if (act === 'wd') {   // 換寬窄＝換成衣櫥裡那個寬窄的那件，顏色帶著走（不帶會變回那件自己的顏色）
                const w = (O.widths || []).find(x => String(x.value) === v); if (!w) return;
                const col = (S.cur.colors || {}).bottom || (S.cur.wear || {}).bottom || null;
                return change({ bottom: w.bottom, colors: { bottom: col } });
            }
        };
        cbox.onclick = (e) => {
            const b = e.target.closest('button'); if (!b) return;
            for (const act of ['wd', 'col', 'eye', 'emb', 'pk', 'pm', 'pp', 'pi']) if (b.dataset[act] !== undefined) return apply(act, b.dataset[act]);
        };
        cbox.querySelectorAll('input[type=color]').forEach(inp => { inp.onchange = () => apply(inp.dataset.own, inp.value); });
    }

    async function undo() {
        if (!S || S.busy) return;
        const R0 = JSON.parse(S.start);
        S.busy++;
        waiting(true, '換回來', '衣櫥在弄，最多二十秒');
        try {
            const c = await LE().queued(rt => rt.character(R0));
            if (!S) { try { c && c.dispose(); } catch (e) {} return; }
            if (c) { try { S.c.dispose(); } catch (e) {} S.c = c; S.R = R0; S.cur = curOf(R0); S.vb = null; renderTab(); q('.lss-undo').hidden = true; }
        } finally { if (S) { S.busy--; waiting(false); } }
    }

    // ---------- 穿好了：拍成走路圖、存成主角的造型 ----------
    //   3×4：列＝往下／往左／往右／往上，欄＝踏一步／站著／踏另一步（跟常客那批、裝扮頁「放一組走路圖」同一種）。
    //   衣櫥的側面臉朝左＝往左那列；往右那列左右翻。每格照原大小放、腳底貼格底、左右置中；比格子大才縮
    async function bakeSheet(c) {
        const ER = window.EmberRuntime || win.EmberRuntime;
        if (c.rt.asleep) await LE().wakeForDraw();
        const F = c.walkFrames({ px: PX }).frames;
        const names = ['front_a', 'front_stand', 'front_b', 'side_a', 'side_stand', 'side_b', 'back_a', 'back_stand', 'back_b'];
        const bmp = {};
        for (const n of names) bmp[n] = await createImageBitmap(await ER.svgToPng(F[n].svg));
        const cv = doc.createElement('canvas');
        cv.width = CELL_W * 3; cv.height = CELL_H * 4;
        const g = cv.getContext('2d');
        const rows = [['front_a', 'front_stand', 'front_b'], ['side_a', 'side_stand', 'side_b'], ['side_a', 'side_stand', 'side_b'], ['back_a', 'back_stand', 'back_b']];
        rows.forEach((row, r) => row.forEach((n, col) => {
            const im = bmp[n], k = Math.min(1, CELL_W / im.width, CELL_H / im.height), w = im.width * k, h = im.height * k;
            const x = col * CELL_W + (CELL_W - w) / 2, y = r * CELL_H + CELL_H - h;
            if (r === 2) { g.save(); g.translate(x + w, y); g.scale(-1, 1); g.drawImage(im, 0, 0, w, h); g.restore(); }
            else g.drawImage(im, x, y, w, h);
        }));
        Object.values(bmp).forEach(b => { try { b.close(); } catch (e) {} });
        const url = cv.toDataURL('image/webp', 0.92);
        cv.width = cv.height = 0;
        return url;
    }
    async function wear() {
        if (!S || !S.c || S.busy) return;
        const st = LS(), b = st && st._b;
        if (!b || !b.saveSkin || !b.idbPut) { A().alert('大廳還沒準備好，等一下再按一次。'); return; }
        S.busy++;
        waiting(true, '拍照中', '把新樣子拍成走路圖');
        try {
            const shop = S, { personaId, onWear } = shop;
            const url = await bakeSheet(shop.c);
            if (shop !== S) return;
            const old = b.skins ? b.skins(personaId)['player'] : null;
            const id = 'shop_' + Date.now().toString(36);
            await b.idbPut(id, url);
            if (shop !== S) { await b.idbDel(id); return; }
            const skin = { kind: 'sheet', ref: { idb: id }, smooth: true, hk: HK, recipe: shop.R };
            if (!b.saveSkin('player', skin, personaId)) { await b.idbDel(id).catch(() => {}); return; }
            if (old && old.recipe && old.ref && old.ref.idb) b.idbDel(old.ref.idb).catch(() => {});   // 上一次造型店拍的那張用不到了
            onWear?.();
            if (personaId && personaId !== win.OS_PERSONA.getCurrent().id) {
                A().toast('已換好這張身分證的小人');
                close();
                return;
            }
            const p = st._S && st._S.player;
            if (p && b.applySkin) b.applySkin(p, 'player');
            const a = A(); if (a && a.toast) a.toast('換好了，大廳裡的你已經是這個樣子');
            const actor = S.actor;
            close();
            // 角色中心那頁重畫一次，左邊展示台換成新樣子
            const G = window.OS_CHAR_GALLERY || win.OS_CHAR_GALLERY;
            if (G && G.open && doc.querySelector('.acg-root')) { try { G.open(actor.name || '你', { actor, tab: 'dress' }); } catch (e) {} }
        } catch (e) {
            console.warn('[造型店] 拍不成', e);
            A().alert('新樣子沒拍成，再按一次「穿好了」試試。');
        } finally { if (S) { S.busy--; waiting(false); } }
    }

    const API = { open, close, available, bakeSheet, get isOpen() { return !!S; } };
    window.LobbyStyleShop = API; win.LobbyStyleShop = API;
})();
