// ============================================================
// os_cafe_lease.js — 書咖現在歸誰顧：玩家接手／交還給瀅瀅
// ------------------------------------------------------------
// 書咖本來是瀅瀅的。玩家從她手上接過來經營，不想玩、賠光、很久沒開，都能交還；想玩再接回來。
//   shop.lease = { day, ts, why:'start'|'broke'|'away'|'tired', clean }  有這一格＝瀅瀅在顧（clean＝清潔合約剩幾天，接手時還回去）
//   shop.took  = { day, n, gift }  最近一次哪天接手、第幾次、哪天拿過本錢
// 瀅瀅顧店時：不扣薪水、不備料、不叫模型、不動玩家的帳戶和人氣；常客照樣上門（大廳書咖才不會空掉），
//   訪客紀錄標 ying:true，接手那一刻清掉，不混進玩家自己的帳和第一天導覽。
// 接手：帳戶不到本錢就補到本錢、菜單上有東西的話她留幾份料；GIFT_DAYS 天內只給一次（不然交還再接就能一直領）。
//   員工、菜單、書櫃、設備、人氣一律留著。開張時間改成接手那一刻，之前的班和客人都不算。
// 從沒開過的店＝一開始就是瀅瀅在顧：第一次開櫃檯先看接手那一幕（SCENE），接了才開始經營、才跳第一天導覽。
// 接點都在 os_cafe.js：_settleInner 開頭（run）、neighborSync（住戶點餐退單）、openWorkshop（gate）、菜單頁（banner）；
//   另外 os_cafe_staff.js 的 tick（小機值班停班）、os_cafe_duty.js 店況頁底的「交還」、lobby_wrist.js 招聘板那張單。
// 不叫模型、不開計時器。要排在 os_cafe.js、os_cafe_hire.js 後面。樣式在 css/os_cafe_lease.css（ocl-）。
// ============================================================
(function () {
    'use strict';
    const win = window.parent || window;
    const _g = (k) => win[k] || window[k];
    const _C = () => _g('OS_CAFE'), _B = () => { const C = _C(); return C && C._b; }, _A = () => _g('AUI');
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fa = (k) => '<i class="fa-solid fa-' + k + '" aria-hidden="true"></i>';
    const toast = (t, type) => { const A = _A(); if (A && A.toast) A.toast(t, { type: type || 'info' }); };
    const SHOP0 = () => ({ popularity: 0, revenue: 0, cups: 0, lastDay: 0 });   // 每次給新的一份：讀回來的會直接改再存，共用一份會把 lease 留在預設值裡

    const GIFT_DAYS = 7;                       // 幾天內只給一次本錢和料
    const STOCK_KINDS = 3, STOCK_N = 4;        // 接手時留料：最多幾道、每道幾份
    const AWAY_DAYS = 7;                       // 幾天沒打開櫃檯就提醒可以交還
    // 瀅瀅自己的幾樣：玩家菜單是空的時候，客人點這些
    const HOUSE = [['瀅瀅的手沖', 30], ['熱可可', 30], ['伯爵奶茶', 30], ['隔夜比較好吃的磅蛋糕', 30]];
    const LINES = ['點了{item}，坐在老位子看書。', '點了{item}，聽瀅瀅講了半本小說的大綱。', '等瀅瀅找到杯子之後，拿到了{item}。', '點了{item}，瀅瀅多送了一塊餅乾。', '點了{item}，走的時候說下次還要坐這裡。'];

    // 接手那一幕：face＝瀅瀅四個表情（0 揮手 1 提醒 2 擔心 3 開心）
    const SCENE = [
        { face: 0, text: '歡迎光臨……啊，等一下。你是來應徵的嗎？那張單子我貼了三個禮拜，你是第一個看完的人！' },
        { face: 2, text: '是這樣的，我的截稿日是昨天，稿子還停在第一行。每次剛要寫，就有人喊：「老闆，續杯！」' },
        { face: 1, text: '所以我想到一個辦法。店給你顧，我坐窗邊寫。菜單、後廚、要請誰來幫忙，全部你決定。' },
        { face: 3, text: '本錢 {start} 元我先放進帳戶了。賠光也沒關係，跟我說一聲，店再還給我就好。……應該沒關係吧？' },
    ];
    const WAIT = {
        start: { face: 0, text: '那我先繼續顧。你想好了再來，單子我不會撕掉。' },
        broke: { face: 2, text: '帳戶空空的啊？沒關係，我開店第一個月也是這樣，第二個月也是。想再試一次就跟我說。' },
        away:  { face: 0, text: '你去忙你的，店我顧著。你的菜單我一張都沒動，想回來隨時說。' },
        tired: { face: 3, text: '辛苦啦，換我顧。你的菜單我一張都沒動，想回來隨時說。' },
    };

    // ── 現在歸誰（純判斷）──
    // 從沒經營過：沒接手過、菜單空、沒賣過東西。這種店一開始就是瀅瀅的
    const untouched = (shop, menu) => !shop.took && !(menu || []).length && !shop.revenue && !shop.cups;
    async function current() {
        const b = _B(); if (!b) return null;
        const shop = Object.assign(SHOP0(), await b.get('shop', null) || {});
        if (shop.lease) return shop.lease;
        return untouched(shop, await b.menu()) ? { day: b.dayNum(Date.now()), ts: 0, why: 'start' } : null;
    }
    const giftDue = (shop, today) => !(shop.took && shop.took.gift != null) || today - shop.took.gift >= GIFT_DAYS;

    // ── 瀅瀅顧店的時候：只排常客上門，讓大廳書咖有人 ──
    async function run(lease) {
        const b = _B(), REG = _g('OS_CAFE_REGULARS'); if (!b) return false;
        return b.locked(async () => {
            const shop = await b.getStrict('shop', SHOP0()), menu = await b.getStrict('menu', []);
            if (!shop.lease && !untouched(shop, menu)) return false;   // 排隊等的時候剛好接手了
            const now = Date.now(), today = b.dayNum(now), min = b.minOf(now), due = (p) => p.day < today || (p.day === today && p.t <= min);
            const pend = (await b.getStrict('pending', [])).filter(p => p && p.ying), had = pend.length;
            let changed = false;
            if (!shop.lease) { shop.lease = Object.assign({}, lease, { ts: now }); changed = true; }
            if ((shop.lease.ran || 0) < today) {
                shop.lease.ran = today; changed = true;
                let off = false; try { off = localStorage.getItem('cafe_offline_visits') === '0'; } catch (e) {}
                if (REG && !off) for (const g of REG.PEOPLE) {
                    const ty = REG.TYPES[g.type]; if (!ty || Math.random() >= (ty.freq || .5) * .8) continue;
                    pend.push({ day: today, t: ty.from + Math.floor(Math.random() * Math.max(1, ty.to - ty.from)), key: g.key, name: g.name, g: g.type, ying: true });
                }
            }
            const here = pend.filter(due), rest = pend.filter(p => !due(p));
            if (here.length) {
                const foods = menu.length ? menu.map(m => [m.name, m.price]) : HOUSE, logs = await b.getStrict('visits', []);
                const add = here.filter(p => p.day === today).sort((x, y) => y.t - x.t).map(p => {
                    const f = foods[Math.floor(Math.random() * foods.length)];
                    return { id: b.mkId(), day: p.day, t: p.t, key: p.key, name: p.name, g: p.g, item: f[0], price: f[1], ying: true, line: LINES[Math.floor(Math.random() * LINES.length)].replace('{item}', f[0]) };
                });
                await b.set('visits', add.concat(logs.filter(l => !(l && l.ying && l.day < today))).slice(0, 80));
            }
            if (here.length || rest.length !== had) { await b.set('pending', rest); changed = true; }
            if (changed) await b.set('shop', shop);
            return !!here.length;
        });
    }

    // ── 交還 ──
    async function give(why) {
        const b = _B(); if (!b) return { ok: false };
        try { await b.settle({ quiet: true }); } catch (e) {}   // 交還前該賣的、該付的先算完
        return b.locked(async () => {
            const shop = await b.getStrict('shop', SHOP0());
            if (shop.lease) return { ok: true };
            const now = Date.now(), today = b.dayNum(now), s2 = await b.getStrict('staff2', null);
            shop.lease = { day: today, ts: now, why: WAIT[why] ? why : 'tired', clean: Math.max(0, (shop.cleanUntil || 0) - today) };
            shop.cleanUntil = 0;
            const map = { shop, stock: {}, pending: [] };
            if (s2) { s2.crewQ = []; for (const k of ['am', 'pm', 'fl']) if (s2.slots && s2.slots[k]) s2.slots[k].unpaid = 0; map.staff2 = s2; }   // 店員排好的補貨、欠薪一筆勾銷
            await b.setMany(map);
            return { ok: true };
        }).then(r => { refreshLobby(); return r; }).catch(e => { console.warn('[CafeLease] 交還沒存成', e); return { ok: false }; });
    }

    // ── 接手 ──
    async function take() {
        const b = _B(), C = _C(); if (!b) return { ok: false };
        return b.locked(async () => {
            const shop = await b.getStrict('shop', SHOP0()), menu = await b.getStrict('menu', []);
            if (!shop.lease && !untouched(shop, menu)) return { ok: true };
            const now = Date.now(), today = b.dayNum(now), min = b.minOf(now), gift = giftDue(shop, today), start = C.fundKeep();
            const fund = await b.fundLoad(), s2 = await b.getStrict('staff2', null), logs = await b.getStrict('visits', []);
            const add = gift ? Math.max(0, start - fund.coins) : 0, stock = {};
            if (add) { fund.coins += add; fund._why = 'ying'; }
            fund.openDay = today; fund.openMin = min; fund.lastWaste = null;
            if (gift) menu.slice().sort((x, y) => (y.sold || 0) - (x.sold || 0)).slice(0, STOCK_KINDS).forEach(m => { stock[m.id] = [{ id: b.mkId(), qty: STOCK_N, day: today, t: min, unit: 0 }]; });
            const left = (shop.lease && shop.lease.clean) || 0;
            delete shop.lease;
            Object.assign(shop, { lastDay: today - 1, hyg: null, cleanUntil: left ? today + left : 0, took: { day: today, n: ((shop.took && shop.took.n) || 0) + 1, gift: gift ? today : shop.took.gift } });
            const map = { shop, fund, stock, pending: [], visits: logs.filter(l => !(l && l.ying)) };
            if (s2) {   // 今天已經下班的班不補算；大腦的起點也挪到現在
                s2.duty = s2.duty || {}; s2.crewQ = [];
                const S = (_g('OS_CAFE_HIRE') || {})._pure; for (const k of ['am', 'pm']) if (S && S.SHIFT[k].end <= min) { const d = today + ':' + k; s2.duty[d] = s2.duty[d] || { off: 'rest' }; s2.duty[d + ':e'] = true; }
                s2.brainFrom = { day: today, min }; map.staff2 = s2;
            }
            await b.setMany(map);
            return { ok: true, add, kinds: Object.keys(stock).length, coins: fund.coins };
        }).then(async r => { try { await b.bookSeen(); } catch (e) {} refreshLobby(); return r; }).catch(e => { console.warn('[CafeLease] 接手沒存成', e); return { ok: false }; });
    }
    function refreshLobby() {
        try { _g('LobbyIsle')?.cafeRefresh?.(); } catch (e) {}
        try { _g('LobbyCafePests')?.refresh?.(); } catch (e) {}
    }

    // ── 櫃檯窗：瀅瀅顧店時整扇窗換成她這一頁 ──
    async function gate(box) {
        let lease = null;
        try { lease = await current(); } catch (e) { console.warn('[CafeLease] 讀不到書咖現在歸誰', e); }
        if (!lease || !box.isConnected) return false;
        box.classList.add('is-leased');
        const body = box.querySelector('.oc-body');
        if (lease.why === 'start' && !lease.no) scene(box, body, 0); else await page(box, body, lease);
        return true;
    }
    const talk = (face, text) => '<div class="ocl-talk"><div class="ocg-face" data-face="' + face + '" role="img" aria-label="瀅瀅"></div><div class="ocg-bubble"><b class="ocg-name">' + fa('star') + ' 瀅瀅</b><p>' + esc(text) + '</p></div></div>';
    const startCoins = () => _C().fundKeep();

    function scene(box, body, i) {
        const s = SCENE[i], last = i === SCENE.length - 1;
        body.innerHTML = '<div class="ocl ocl-scene">' +
            '<div class="ocl-sheet"><small>視差書咖・徵人</small><h2>代理店長</h2><p>會泡咖啡更好，不會也行。</p><p>擋得住客人找我聊天的優先。</p><em>瀅瀅</em></div>' +
            talk(s.face, s.text.replace('{start}', startCoins())) +
            '<div class="ocl-foot"><span class="ocl-dots" aria-hidden="true">' + SCENE.map((x, k) => '<i class="' + (k === i ? 'on' : '') + '"></i>').join('') + '</span>' +
            (last ? '<button type="button" class="ocl-btn is-sub" data-ocl="later">再想想</button><button type="button" class="ocl-btn" data-ocl="take">接下書咖</button>'
                  : '<button type="button" class="ocl-btn is-sub" data-ocl="skip">跳過</button><button type="button" class="ocl-btn" data-ocl="next">下一句</button>') + '</div></div>';
        bind(box, body, { next: () => scene(box, body, i + 1), skip: () => scene(box, body, SCENE.length - 1), later: () => page(box, body, { why: 'start' }), take: () => doTake(box) });
    }

    async function page(box, body, lease) {
        const b = _B(), [shop, menu, fund, s2] = await Promise.all([b.get('shop', {}), b.menu(), _C().getFund().catch(() => null), b.get('staff2', null)]);
        if (!box.isConnected) return;
        const today = b.dayNum(Date.now()), gift = giftDue(shop || {}, today), first = lease.why === 'start', w = WAIT[lease.why] || WAIT.tired;
        const crew = ['am', 'pm', 'fl'].map(k => s2 && s2.slots && s2.slots[k]).filter(Boolean).map(m => m.name), coins = fund ? fund.coins : 0, add = gift ? Math.max(0, startCoins() - coins) : 0;
        const row = (icon, k, v) => '<div class="ocl-row">' + fa(icon) + '<span>' + k + '</span><b>' + v + '</b></div>';
        const wait = gift ? 0 : GIFT_DAYS - (today - shop.took.gift);
        body.innerHTML = '<div class="ocl ocl-page"><h2 class="ocl-h">現在是瀅瀅在顧店</h2>' + talk(w.face, w.text) +
            '<div class="ocl-rows">' + (first ? row('coins', '接手的本錢', startCoins() + ' 元') + row('utensils', '第一道招牌', '瀅瀅陪你做')
                : row('coins', '帳戶', coins + ' 元' + (add ? ' → ' + (coins + add) + ' 元' : '')) +
                  row('utensils', '你的菜單', menu.length ? menu.length + ' 道都留著' : '還是空的') +
                  (gift && menu.length ? row('box-open', '瀅瀅幫你留的料', Math.min(STOCK_KINDS, menu.length) + ' 道，各 ' + STOCK_N + ' 份') : '') +
                  (crew.length ? row('id-card', '員工', esc(crew.join('、')) + ' 一起回來') : '')) + '</div>' +
            (wait > 0 && coins < startCoins() ? '<p class="ocl-note">這個禮拜已經拿過本錢了，' + wait + ' 天後再接手，瀅瀅才會再補到 ' + startCoins() + ' 元。</p>' : '') +
            '<div class="ocl-foot"><button type="button" class="ocl-btn is-sub" data-ocl="close">先讓她顧</button><button type="button" class="ocl-btn" data-ocl="take">' + (first ? '接下書咖' : '接手書咖') + '</button></div></div>';
        bind(box, body, { take: () => doTake(box), close: () => box.querySelector('.oc-close').click() });
    }
    function bind(box, body, acts) {
        body.querySelector('.ocl').addEventListener('click', (e) => { const t = e.target.closest('[data-ocl]'); if (!t || t.disabled) return; const f = acts[t.dataset.ocl]; if (f) f(t); });
    }
    async function doTake(box) {
        box.querySelectorAll('[data-ocl]').forEach(x => { x.disabled = true; });
        const r = await take();
        if (!r.ok) { box.querySelectorAll('[data-ocl]').forEach(x => { x.disabled = false; }); return toast('這次沒接成，等一下再試', 'warn'); }
        toast('書咖交給你了' + (r.add ? '，帳戶多了 ' + r.add + ' 元本錢' : ''), 'success');
        if (box.isConnected) _B().refill();
    }

    // ── 交還前問一次（店況頁、菜單頁那條提醒都叫這支）──
    async function ask(why) {
        const A = _A(), b = _B();
        const yes = A && A.confirm ? await A.confirm('瀅瀅顧店的時候不扣薪水，也不用備料，店裡照樣有客人。\n\n• 菜單、書櫃、設備、人氣、員工都留著\n• 帳戶剩下的錢也留著\n• 備好還沒賣的料歸瀅瀅，不退錢\n\n想玩的時候再接手，帳戶不到 ' + startCoins() + ' 元她會補到 ' + startCoins() + ' 元（' + GIFT_DAYS + ' 天一次）。', { title: '把書咖交還給瀅瀅？', okText: '交還', cancelText: '繼續經營', danger: false, left: true }) : true;
        if (!yes) return false;
        const r = await give(why);
        if (!r.ok) { toast('這次沒交還成，等一下再試', 'warn'); return false; }
        b.refill();
        return true;
    }
    // 菜單頁最上面那條：帳戶備不了料、又沒有現貨；或好幾天沒打開
    async function banner(body) {
        const b = _B(), C = _C(); if (!b || !body.querySelector('.ocd')) return;
        const [menu, stock, fund, shop] = await Promise.all([b.menu(), b.get('stock', {}), C.getFund().catch(() => null), b.get('shop', {})]);
        if (!fund || !body.isConnected || !body.querySelector('.ocd') || body.querySelector('.ocl-tip')) return;
        const now = Date.now(), today = b.dayNum(now), min = b.minOf(now), have = menu.some(m => b.stockNow(stock, m.id, today, min) || b.stockNext(stock, m.id, today, min));
        const low = menu.length ? Math.min(...menu.map(m => b.unitCost(m) || 0)) : 0, broke = !have && menu.length > 0 && fund.coins < Math.max(1, low);
        const box = body.closest('.oc-win'), days = box && box.__oclAway || 0;
        if (!broke && days < AWAY_DAYS) return;
        body.querySelector('.ocd').insertAdjacentHTML('afterbegin', '<div class="ocl-tip">' + fa(broke ? 'coins' : 'calendar-day') + '<span><b>' + (broke ? '帳戶剩 ' + fund.coins + ' 元，備不了料' : days + ' 天沒開店了') + '</b><small>' + (broke ? (giftDue(shop, today) ? '交還再接手，瀅瀅會補到 ' + startCoins() + ' 元' : '可以先交還給瀅瀅') : '沒空顧的話，可以先交還給瀅瀅') + '</small></span><button type="button" class="ocl-btn" data-ocl-give="' + (broke ? 'broke' : 'away') + '">交還</button></div>');
        body.querySelector('[data-ocl-give]').addEventListener('click', (e) => ask(e.currentTarget.dataset.oclGive));
    }
    // 店況頁底：隨時能交還
    const giveRow = () => '<h3>' + fa('handshake') + ' 不想顧了</h3><div class="ocy-list"><div class="ocy-row">' + fa('mug-hot') + '<span class="ocy-main"><b>交還給瀅瀅</b><small>東西都留著，想玩再接手</small></span><button type="button" class="ocy-btn" data-ocy="give">交還</button></div></div>';

    const API = { current, run, give, take, gate, banner, ask, giveRow, _untouched: untouched, _giftDue: giftDue, GIFT_DAYS };
    win.OS_CAFE_LEASE = window.OS_CAFE_LEASE = API;
})();
