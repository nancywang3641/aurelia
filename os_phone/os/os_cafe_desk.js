// ============================================================
// os_cafe_desk.js — 書咖櫃檯窗各頁的版面（目前：菜單、收支簿、離店回來的結算、研發）
// ------------------------------------------------------------
// 只管「畫」和「按了叫誰」：錢、庫存、賣出全部照舊由 os_cafe.js 算，這支不自己改存檔。
//   menu(body)   菜單頁：店員的交班紙條 → 今日招牌小黑板 → 櫃檯供應清單；點一道開第二層小窗
//   back(box)    隔天以後再開櫃檯窗：這幾天賣了多少、借還幾本書、錢花在哪（os_cafe.js 算完客人才叫）
//   lab(body, K) 研發頁：進後廚的橫幅＋四個書籤（願望、倉庫、收貨、器材），只有書籤底下那格自己捲。K＝後廚給的東西
//                （os_cafe_kitchen.js 的 render）；願望那頁畫在 os_cafe_wish.js、收貨那頁畫在 os_cafe.js 的 renderNeighborOffers
//   labFresh()   從後廚回來：橫幅的數字和正在看的那頁補畫，捲到哪留在哪
//   ledger(body) 翻帳本：今天／這 7 天的收支。數字來自帳戶的 fund.book（os_cafe.js 的 _entry／_bookClose），
//                那邊保證「每一類加起來＝帳戶真的變了多少」，這裡只加總、不自己推算
// 第二層小窗跟週班表同一個（os_cafe_shift.js 的 dlg）：掛在 .oc-win 上、換頁會被收掉、Esc 按得到關閉。
// 備料、點一份的畫面還是 os_cafe.js 的 openBatch／openOrder，按鈕的 class（oc-make、oc-order、oc-unlist）
//   導覽（os_cafe_guide.js）和手機看電腦（os_pc_sync.js 的 CAFE_NAV：掛 ocd-nav 的＝只看、不改東西）都靠它們認。
// 不叫模型、不開計時器。要排在 os_cafe.js、os_cafe_shift.js 後面。樣式在 css/os_cafe_desk.css（ocd-）。
// ============================================================
(function () {
    'use strict';
    const win = window.parent || window;

    const _g = (k) => win[k] || window[k];
    const _C = () => _g('OS_CAFE');
    const _B = () => { const C = _C(); return C && C._b; };
    const _A = () => _g('AUI');
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
    const sign = (n) => (n > 0 ? '+' : '') + fmt(n);
    const fa = (k) => '<i class="fa-solid fa-' + k + '" aria-hidden="true"></i>';
    const DAY_MS = 86400000, NOTE_DAYS = 3, NOTE_CUT = 66, BOOK_WEEK = 7;
    const md = (d) => { const t = new Date(d * DAY_MS); return (t.getMonth() + 1) + '/' + t.getDate(); };
    const toast = (msg, type) => { const A = _A(); if (A && A.toast) A.toast(msg, { type: type || 'info' }); };

    // 後廚做的菜有照片（後廚那支的 thumb 會自己把圖補上）；舊的飲品用素材圖
    function pic(m) {
        const K = m.dish && _g('OS_CAFE_KITCHEN'), B = _B();
        return '<span class="ocd-pic">' + (K && K.thumb ? K.thumb(m.dish) : B.sprite(B.spriteOf(m))) + '</span>';
    }
    // 換頁很快時，上一頁的資料晚到就不准蓋掉現在這頁
    const tabOf = (body) => { const t = body.closest('.oc-win')?.querySelector('.oc-tab.on'); return t ? t.dataset.tab : ''; };
    function dlg(body, title, html, onClick) { return _g('OS_CAFE_SHIFT').dlg(body, title, html, onClick); }

    // ── 菜單頁要的東西一次讀好 ──
    async function facts() {
        const B = _B(), now = Date.now(), today = B.dayNum(now), min = B.minOf(now);
        const [menu, shop, fund, stock, logs, shifts, week] = await Promise.all([
            B.menu().catch(() => []), B.shop().catch(() => ({})), _C().getFund().catch(() => null),
            B.get('stock', {}), B.get('visits', []), B.get('shifts', []), B.week().catch(() => null),
        ]);
        const of = (m) => ({ left: B.stockNow(stock || {}, m.id, today, min), next: B.stockNext(stock || {}, m.id, today, min) });
        const tl = (logs || []).filter(l => l && !l.ev && l.day === today);
        const waste = fund && fund.lastWaste && fund.lastWaste.day === today ? fund.lastWaste : null;
        return { now, today, min, menu: menu || [], shop: shop || {}, fund, logs: logs || [], shifts: shifts || [], week, of,
            sold: tl.filter(l => l.price).length, miss: tl.filter(l => l.want).length, waste };
    }

    // 交班紙條：最近三天值班店員寫的（報告優先，沒有才用日記）；沒有人交班就照今天櫃檯的數字說
    function noteOf(f) {
        const s = f.shifts.find(r => r && !r.error && (r.report || r.diary) && f.now - r.at < NOTE_DAYS * DAY_MS);
        if (s) return { who: (s.staff && s.staff.name) || '店員', text: s.report || s.diary, by: true };
        const stock = f.menu.reduce((a, m) => { const x = f.of(m); return { left: a.left + x.left, next: a.next + x.next }; }, { left: 0, next: 0 });
        const t = !f.menu.length ? '菜單還是空的。進後廚做一道、上架，再備點料，客人就會上門。'
            : f.miss ? '今天有 ' + f.miss + ' 位客人想點的沒料了，記得補。'
            : f.sold ? '今天賣出 ' + f.sold + ' 份，櫃檯一切正常。'
            : stock.left ? '東西都備好了，等客人上門。'
            : stock.next ? '備好的 ' + stock.next + ' 份早上 9 點上架。'
            : '櫃檯是空的，客人來了也買不到。點一道菜就能備料。';
        return { who: '', text: t, by: false };
    }
    function weekLine(w) {
        const t = (w && w.trend) || [];
        const bits = !w ? [] : [
            t.length ? '流行' + esc(t.join('、')) + '口味，多人點、賣貴兩成' : '',
            w.hot ? '後院熱門' + esc(w.hotName || w.hot) + '，用它做的賣貴三成' : '',
            w.cost ? '原料' + (w.cost > 0 ? '漲 ' : '跌 ') + Math.abs(w.cost) + '%' : '',
        ].filter(Boolean);
        return bits.length ? '<p class="ocd-week"><b>這週</b>' + bits.join('・') + '</p>' : '';
    }
    function stockText(x) {
        if (x.left) return '<small>現貨 ' + x.left + ' 份</small>';
        if (x.next) return '<small>9 點上架 ' + x.next + ' 份</small>';
        return '<small class="ocd-out">沒料了</small>';
    }

    let _seq = 0;
    async function menu(body) {
        const my = ++_seq, f = await facts();
        if (my !== _seq || !body.isConnected || (tabOf(body) || 'menu') !== 'menu') return;
        const n = noteOf(f), cut = n.text.length > NOTE_CUT;
        const hot = f.menu.find(m => m.id === f.shop.feature) || null;
        const chalk = !f.menu.length ? '' : hot
            ? '<button type="button" class="ocd-chalk ocd-nav" data-ocd="dish" data-id="' + esc(hot.id) + '">' + pic(hot) +
                '<span class="ocd-chalk-main"><small>✦　今日招牌　✦</small><strong>' + esc(hot.name) + '</strong><small>' + fmt(hot.price) + ' 元　·　' + (f.of(hot).left || f.of(hot).next ? (hot.sold ? '已賣 ' + hot.sold + ' 份' : '店員優先推薦') : '沒料了，先備料') + '</small></span>' + fa('chevron-right') + '</button>'
            : '<button type="button" class="ocd-chalk is-blank ocd-nav" data-ocd="pick"><span class="ocd-chalk-main"><small>✦　今日招牌　✦</small><strong>小黑板還空著</strong><small>挑一道寫上去，客人比較會點它</small></span>' + fa('chevron-right') + '</button>';
        const tally = '今天賣出 <b>' + f.sold + '</b> 份' + (f.miss ? '・<span class="ocd-out">想點沒料 <b>' + f.miss + '</b> 位</span>' : '') +
            (f.waste && f.waste.qty ? '・早上倒掉 <b>' + f.waste.qty + '</b> 份' + (f.waste.cost ? '（白花 ' + f.waste.cost + ' 元）' : '') : '');
        body.innerHTML = '<div class="ocd">' +
            '<div class="ocd-line"><h2>今日菜單</h2><button type="button" class="ocd-jump ocd-nav" data-ocd="book">' + fa('coins') + ' 翻帳本</button></div>' +
            '<div class="ocd-note"><div class="ocd-line"><b>' + fa('pen-nib') + ' ' + (n.by ? esc(n.who) + '留給你的' : '櫃檯便條') + '</b><button type="button" class="ocd-link ocd-nav" data-ocd="log">翻訪客簿 ›</button></div>' +
                '<p>' + esc(cut ? n.text.slice(0, NOTE_CUT - 4) + '……' : n.text) + (cut ? '<button type="button" class="ocd-link ocd-nav" data-ocd="note">讀完</button>' : '') + '</p></div>' +
            chalk + weekLine(f.week) +
            '<div class="ocd-line ocd-supply"><h3>' + fa('utensils') + ' 櫃檯供應</h3><button type="button" class="ocd-jump ocd-nav" data-ocd="kitchen">進研發 ›</button></div>' +
            (f.menu.length
                ? '<p class="ocd-tally">' + tally + '</p>' + f.menu.map(m =>
                    '<button type="button" class="ocd-dish ocd-nav" data-ocd="dish" data-id="' + esc(m.id) + '">' + pic(m) +
                    '<span class="ocd-dish-main"><b>' + esc(m.name) + (m.tier === 'S' ? '<i class="ocd-sig">招牌級</i>' : '') + '</b><small>' + esc(m.blurb || '後廚新作') + '</small></span>' +
                    '<span class="ocd-dish-side"><em>' + fmt(m.price) + ' 元</em>' + stockText(f.of(m)) + '</span>' + fa('angle-right') + '</button>').join('')
                : '<div class="ocd-blank">' + fa('mug-hot') + '<p>還沒有東西能賣。<br>進後廚做一道，上架後就會出現在這裡。</p><button type="button" class="ocsh-act ocd-nav" data-ocd="kitchen">去研發第一道</button></div>') +
            '</div>';
        body.querySelector('.ocd').addEventListener('click', (e) => {
            const t = e.target.closest('[data-ocd]');
            if (!t) return;
            const k = t.dataset.ocd;
            if (k === 'book') return ledger(body);
            if (k === 'log' || k === 'kitchen') return _B().openTab(k);
            if (k === 'note') return void dlg(body, n.who + '留給你的', '<div class="ocd-note ocd-note-full"><p>' + esc(n.text) + '</p></div>');
            if (k === 'pick') return pickFeature(body, f);
            if (k === 'dish') return dish(body, t.dataset.id);
        });
    }

    // ── 換今日招牌（小黑板還空著時從這裡挑；已經有的從那道菜的小窗換）──
    async function feature(body, m, close) {
        const r = await _C().setFeature(m.id).catch(() => ({ ok: false }));
        if (!r || !r.ok) return toast('小黑板沒換成，等一下再試', 'warn');
        toast('「' + m.name + '」寫上小黑板了', 'success');
        close();
        if (tabOf(body) === 'menu') menu(body);
    }
    function pickFeature(body, f) {
        const html = '<small class="ocsh-fine">寫上小黑板的那道，客人比較會點，店員也會先推。隨時能換。</small>' + f.menu.map(m =>
            '<button type="button" class="ocd-dish" data-ocd-feat="' + esc(m.id) + '">' + pic(m) + '<span class="ocd-dish-main"><b>' + esc(m.name) + '</b><small>' + esc(m.blurb || '後廚新作') + '</small></span><span class="ocd-dish-side"><em>' + fmt(m.price) + ' 元</em></span></button>').join('');
        dlg(body, '今日招牌寫哪一道？', html, (e, ov, close) => {
            const t = e.target.closest('[data-ocd-feat]');
            const m = t && !t.disabled && f.menu.find(x => x.id === t.dataset.ocdFeat);
            if (!m) return;
            t.disabled = true;
            feature(body, m, close);
        });
    }

    // ── 第二層：一道菜（備料、點一份、換上小黑板、下架）──
    async function dish(body, id) {
        const f = await facts();
        const m = f.menu.find(x => x.id === id);
        if (!m || !body.isConnected) return;
        const B = _B(), x = f.of(m), on = f.shop.feature === m.id;
        const line = (k, v) => '<div class="ocsh-line"><span>' + k + '</span><b>' + v + '</b></div>';
        const tags = (m.garden ? ['自家後院'] : []).concat(m.tags || []);
        const html = '<div class="ocd-card" data-id="' + esc(m.id) + '">' +
            '<div class="ocd-hero">' + pic(m) + '<div><h3>' + esc(m.blurb || '新鮮出爐') + '</h3>' + (tags.length ? '<small>' + esc(tags.join('、')) + '</small>' : '') + '</div></div>' +
            '<div class="ocd-facts">' + line('售價', fmt(m.price) + ' 元') + line('單份備料', fmt(B.unitCost(m)) + ' 元') + line('已賣出', (m.sold || 0) + ' 份') +
                line('現貨', x.left + ' 份' + (x.next ? '，9 點再上 ' + x.next + ' 份' : '')) + '</div>' +
            '<div class="ocd-ops"><button type="button" class="oc-make" data-id="' + esc(m.id) + '">' + fa('basket-shopping') + ' 備料</button>' +
                '<button type="button" class="oc-order" data-id="' + esc(m.id) + '"' + (x.left ? '' : ' disabled') + '>' + fa('gift') + ' 點一份</button></div>' +
            '<div class="ocd-slot"></div>' +
            '<div class="ocd-foot">' + (on ? '<span class="ocd-onboard">' + fa('check') + ' 已是今日招牌</span>' : '<button type="button" class="ocd-text" data-ocd-feat>' + fa('chalkboard') + ' 換上櫃檯小黑板</button>') +
                '<button type="button" class="ocd-text oc-unlist" data-id="' + esc(m.id) + '">' + fa('box-archive') + ' 下架</button></div></div>';
        const w = dlg(body, m.name, html, (e, ov, close) => {
            const t = e.target.closest('button');
            if (!t || t.disabled) return;
            if (t.matches('.oc-make')) return slot(ov, t, 'make', m);
            if (t.matches('.oc-order')) return slot(ov, t, 'order', m);
            if (t.matches('[data-ocd-feat]')) { t.disabled = true; return feature(body, m, close); }
            if (t.matches('.oc-unlist')) return unlist(body, m, x.left + x.next, t, close);
        });
        return w;
    }
    // 備料、點一份展開在按鈕正下方，同時把上面的圖和數字收起來，不用往下捲去找；再按一次＝收回
    async function slot(ov, btn, kind, m) {
        const card = ov.querySelector('.ocd-card'), box = card.querySelector('.ocd-slot'), B = _B();
        const was = btn.classList.contains('on');
        box.innerHTML = '';
        card.querySelectorAll('.oc-make, .oc-order').forEach(b => b.classList.remove('on'));
        card.classList.toggle('is-open', !was);
        if (was) return;
        btn.classList.add('on');
        await (kind === 'make' ? B.openBatch : B.openOrder)(box, m);
        // 等資料那一下又按了別顆：只留最後按的那一種
        if (!btn.classList.contains('on')) box.querySelector('.oc-batch[data-kind="' + kind + '"]')?.remove();
    }
    // 下架先問；有備好的料要講清楚會怎樣
    async function unlist(body, m, have, btn, close) {
        const A = _A();
        const yes = A && A.confirm ? await A.confirm('「' + m.name + '」下架後，客人就點不到了。' + (have ? '已經備好的 ' + have + ' 份當員工餐，不退錢。' : '') + '之後想再賣，回後廚做一次再上架。', { title: '下架「' + m.name + '」', okText: '下架' }) : false;
        if (!yes) return;
        btn.disabled = true;
        const r = await _C().unlist(m.id);
        if (!r.ok) { btn.disabled = false; return toast('下架沒成功，等一下再試', 'warn'); }
        toast('「' + m.name + '」下架了', 'success');
        close();
        if (tabOf(body) === 'menu') menu(body);
    }

    // ── 收支簿 ──
    // 一段日子每一類加總：[[類別, 金額]…]，收入在前、花最多的往前
    function sumDays(book, from, to) {
        const out = {};
        for (const d of Object.keys((book && book.days) || {})) {
            if (Number(d) < from || Number(d) > to) continue;
            for (const k of Object.keys(book.days[d])) out[k] = (out[k] || 0) + book.days[d][k];
        }
        return rowsOf(out);
    }
    function rowsOf(o) { return Object.keys(o).filter(k => o[k]).map(k => [k, o[k]]).sort((a, b) => (a[0] === 'other') - (b[0] === 'other') || (b[1] > 0) - (a[1] > 0) || Math.abs(b[1]) - Math.abs(a[1])); }   // 「其他」一律放最後
    const netOf = (rows) => rows.reduce((s, r) => s + r[1], 0);
    function rowsHtml(rows) {
        const L = _B().bookLabel;
        return rows.map(r => '<div class="ocsh-line"><span>' + (L[r[0]] || L.other) + '</span><b class="' + (r[1] > 0 ? 'ocd-in' : '') + '">' + sign(r[1]) + '</b></div>').join('');
    }
    async function ledger(body) {
        const B = _B(), fund = await _C().getFund().catch(() => null);
        if (!body.isConnected) return;
        if (!fund) return toast('讀不到書咖帳戶，等一下再試', 'warn');
        const today = B.dayNum(Date.now()), bk = fund.book || { from: today, days: {} };
        const page = (k) => {
            const from = k === 'day' ? today : today - BOOK_WEEK + 1, rows = sumDays(bk, from, today);
            return '<div class="ocd-seg" role="tablist">' + [['day', '今天'], ['week', '這 ' + BOOK_WEEK + ' 天']].map(x => '<button type="button" role="tab" class="ocd-nav' + (x[0] === k ? ' on' : '') + '" aria-selected="' + (x[0] === k) + '" data-ocd-span="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
                '<div class="ocd-rows">' + (rows.length ? rowsHtml(rows) + '<div class="ocsh-line ocd-sum"><span>' + (netOf(rows) < 0 ? '多花了' : '結餘') + '</span><b>' + sign(netOf(rows)) + '</b></div>' : '<p class="ocd-none">' + (k === 'day' ? '今天還沒有進出。' : '這幾天還沒有進出。') + '</p>') + '</div>' +
                '<p class="ocd-left">帳上還有 <b>' + fmt(fund.coins) + '</b> 元</p>' +
                (k === 'week' && bk.from > from ? '<small class="ocsh-fine">這本帳從 ' + md(bk.from) + ' 開始記，更早的沒有留下來。</small>' : '');
        };
        const w = dlg(body, '書咖收支簿', '<div class="ocd-book"></div>', (e, ov) => {
            const t = e.target.closest('[data-ocd-span]');
            if (t) ov.querySelector('.ocd-book').innerHTML = page(t.dataset.ocdSpan);
        });
        w.ov.querySelector('.ocd-book').innerHTML = page('day');
    }

    // ── 隔天以後回來：這幾天的帳 ──
    //   跟「上次離開時記下的合計」（book.seen，關窗時記）相減，所以離開後店員補料、發薪水、客人付錢都算在裡面
    async function back(box) {
        const B = _B(), body = box.querySelector('.oc-body');
        if (!B || !body || box.classList.contains('pcs-ro')) return;   // 手機看電腦那份：只看，不記
        const fund = await _C().getFund().catch(() => null);
        if (!fund || !box.isConnected) return;
        const today = B.dayNum(Date.now()), seen = fund.book && fund.book.seen;
        const done = async () => { await B.bookSeen(); box.__ocdSeen = true; };
        if (!seen || seen.day >= today) return done();
        const G = _g('OS_CAFE_GUIDE'), gs = G && G.state ? G.state() : null;
        if (gs && gs.on && !gs.done && !gs.skip) return done();   // 第一天導覽還在帶路，不插話
        if (tabOf(body) !== 'menu' || box.querySelector('.och-call, .och-iv, .oc-batch')) return;   // 已經翻去別頁或正在操作：下次再說
        const diff = {}, tot = fund.book.tot || {}, was = seen.tot || {};
        for (const k of Object.keys(tot)) { const n = (tot[k] || 0) - (was[k] || 0); if (n) diff[k] = n; }
        const rows = rowsOf(diff), days = today - seen.day;
        await new Promise(res => setTimeout(res, 800));   // 等開窗的串串收完再跳，不然兩個動畫疊在一起
        const f = await facts();
        if (!box.isConnected || tabOf(body) !== 'menu' || box.querySelector('.och-call, .oc-batch')) return;
        const min0 = B.minOf(seen.ts), since = f.logs.filter(l => l && !l.ev && (l.day > seen.day || (l.day === seen.day && l.t > min0)));
        // 這段時間客人借走、還回的書（os_cafe_books.js 記在 lends，不在訪客紀錄裡）
        const lent = (await B.get('lends', [])).filter(l => l && l.act !== 'look' && (l.day > seen.day || (l.day === seen.day && l.t > min0)));
        const out = lent.filter(l => l.act === 'loan').length, home = lent.length - out;
        const G2 = _g('OS_CAFE_BAG'), slip = G2 ? G2.bar(G2.shape(await B.get('bag', null))) : '';   // 有人留了借書的紙條、或那本書有後續了
        if (!rows.length && !since.length && !lent.length && !slip) return done();
        const sold = since.filter(l => l.price).length, miss = since.filter(l => l.want).length;
        const n = noteOf(f);
        const fresh = n.by && f.shifts.some(s => s && s.at > seen.ts && (s.report === n.text || s.diary === n.text));   // 離開後才寫的才算交班
        const html = (fresh ? '<div class="ocd-note"><b>' + esc(n.who) + '的交班紙條</b><p>' + esc(n.text) + '</p></div>' : '') +
            '<h3 class="ocd-since">' + (days === 1 ? '從昨天到現在' : '這 ' + days + ' 天') + (sold ? '，賣出 ' + sold + ' 份' : '，沒賣出東西') + '</h3>' +
            (miss ? '<small class="ocd-out">有 ' + miss + ' 位客人想點的沒料了</small>' : '') +
            (lent.length ? '<button type="button" class="ocb-lent ocd-nav" data-ocd-back="log">' + fa('book-open') + '<span>' + [out ? '借出 ' + out + ' 本' : '', home ? '還回 ' + home + ' 本' : ''].filter(Boolean).join('、') + '</span>' + fa('chevron-right') + '</button>' : '') + slip +
            '<div class="ocd-rows">' + rowsHtml(rows) + '<div class="ocsh-line ocd-sum"><span>這段時間的結餘</span><b>' + sign(netOf(rows)) + '</b></div></div>' +
            '<small class="ocsh-fine">帳戶　' + fmt(seen.coins) + ' → ' + fmt(seen.coins + netOf(rows)) + ' 元</small>' +
            '<button type="button" class="ocsh-act" data-ocd-back="log">翻開訪客簿</button><button type="button" class="ocsh-act ocsh-act2" data-ocd-back="stay">留在這一頁</button>';
        dlg(body, '你回來啦！', html, (e, ov, close) => {
            if (e.target.closest('[data-ocb="bag"]')) { close(); return B.openTab('books'); }
            const t = e.target.closest('[data-ocd-back]');
            if (!t) return;
            close();
            if (t.dataset.ocdBack === 'log') B.openTab('log');
        });
        return done();
    }

    // ── 研發頁 ──
    const LAB = [['wish', 'thumbtack', '願望'], ['stock', 'boxes-stacked', '倉庫'], ['nb', 'truck', '收貨'], ['gear', 'fire-burner', '器材']];
    const RANCH = ['egg', 'milk', 'honey'];
    const PAN_ICON = { egg: 'egg', milk: 'bottle-water', honey: 'jar' };
    let _lab = null, _labAt = 'wish', _art = null;
    const _labTop = {};   // 每個書籤看到哪裡：換去別頁再回來、從後廚回來都接著看
    const labStat = (kit) => '<span class="ocd-lab-seven">八個料理檯・</span>試做過 ' + fmt(kit.tries || 0) + ' 盤・上架 ' + fmt(kit.shelved || 0) + ' 道';
    function lab(body, K) {
        const kit = K.kit;
        body.innerHTML = '<section class="ocd ocd-lab">' +
            '<div class="ocd-lab-top"><img alt="" src="' + K.bg + '"><button type="button" class="ock-enter"><span><strong>進後廚</strong><small>' + labStat(kit) + '</small></span><b>' + fa('arrow-right') + '</b></button>' + K.help('cafe_kitchen') + '</div>' +
            '<div class="ocd-lab-nav" role="tablist">' + LAB.map(t => '<button type="button" role="tab" class="ocd-nav" data-lab="' + t[0] + '">' + fa(t[1]) + t[2] + (t[0] === 'nb' ? '<em class="ocd-lab-n" hidden></em>' : '') + '</button>').join('') + '</div>' +
            LAB.map(t => '<div class="ocd-lab-page" role="tabpanel" data-lab-page="' + t[0] + '" hidden>' + (t[0] === 'wish' ? '<div class="ock-old"></div><div class="ock-wishes"></div>' : t[0] === 'nb' ? '<div class="ock-nb"></div>' : '') + '</div>').join('') +
            '</section>';
        const root = body.querySelector('.ocd-lab'), page = (k) => root.querySelector('[data-lab-page="' + k + '"]');
        const L = _lab = { root, K, body, kit };
        const paint = {
            wish: () => { const W = _g('OS_CAFE_WISH'); return W && W.renderInto ? W.renderInto(page('wish').querySelector('.ock-wishes'), { make: (w) => K.open(w.st, { wish: w }) }) : null; },
            stock: () => stock(body, page('stock'), K, go),
            nb: () => { const C = _C(); if (C && C.renderNeighborOffers) C.renderNeighborOffers(page('nb').querySelector('.ock-nb')); },
            gear: () => gear(page('gear'), L),
        };
        L.paint = (k) => Promise.resolve().then(paint[k]).catch(e => console.warn('[CafeDesk] 研發頁有一段沒畫成', k, e));
        function go(k) {
            _labAt = k;
            root.querySelectorAll('[data-lab]').forEach(b => { const on = b.dataset.lab === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
            root.querySelectorAll('[data-lab-page]').forEach(p => { p.hidden = p.dataset.labPage !== k; });
            const el = page(k);
            el.scrollTop = _labTop[k] || 0;
            L.paint(k).then(() => { if (_labAt === k && el.isConnected && _labTop[k]) el.scrollTop = _labTop[k]; });
        }
        root.querySelectorAll('[data-lab-page]').forEach(p => p.addEventListener('scroll', () => { if (!p.hidden) _labTop[p.dataset.labPage] = p.scrollTop; }, { passive: true }));
        root.querySelector('.ocd-lab-nav').addEventListener('click', (e) => { const b = e.target.closest('[data-lab]'); if (b && b.dataset.lab !== _labAt) go(b.dataset.lab); });
        root.querySelector('.ock-enter').addEventListener('click', () => K.open());
        if (K.old) K.old(page('wish').querySelector('.ock-old'));
        if (_labAt !== 'nb') L.paint('nb');   // 收貨那頁先畫好，書籤上才看得到有幾張進貨單在等
        go(_labAt);
    }
    async function labFresh() {
        const L = _lab;
        if (!L || !L.root.isConnected) return;
        L.kit = await L.K.getKit();
        const s = L.root.querySelector('.ock-enter small');
        if (s) s.innerHTML = labStat(L.kit);
        await L.paint(_labAt);
    }

    // 食材簿：每樣一格，圖跟後院同一套。圖要另外載（兩支畫圖的），先把名字和份數排好，圖到了再放進去，版面不動
    function panPic(id) { return _art ? (RANCH.includes(id) ? _art.product(id) : _art.crop(id)) : fa(PAN_ICON[id] || 'seedling'); }
    function star(g) { return !g ? '' : '<span class="ocd-star">' + (g <= 3 ? fa('star').repeat(g) : fa('star') + '×' + g) + '</span>'; }
    async function stock(body, el, K, go) {
        const items = await K.pantry();
        if (!el.isConnected) return;
        const of = (id) => { const it = items[id] || {}; return { n: it.n || 0, g: Math.min(it.g || 0, it.n || 0) }; };
        const tile = (id) => { const x = of(id), name = K.names[id];
            return '<button type="button" class="ocd-pan ocd-nav' + (x.n ? '' : ' is-none') + '" data-pan="' + id + '" aria-label="' + name + '，共 ' + x.n + ' 份' + (x.g ? '，其中上等 ' + x.g + ' 份' : '') + '"><span class="ocd-pan-pic">' + panPic(id) + '</span><b>' + name + '</b><small>× ' + x.n + '</small>' + star(x.g) + '</button>'; };
        const part = (icon, t, ids, cls) => '<div class="ocd-pan-title">' + fa(icon) + t + '</div><div class="ocd-pans' + cls + '">' + ids.map(tile).join('') + '</div>';
        el.innerHTML = '<div class="ocd-line ocd-pan-head"><h3>食材簿' + K.help('cafe_pantry') + '</h3><small>' + fa('star') + ' 代表 1 份上等，已含在總數</small></div>' +
            part('cow', '牧場', RANCH, ' is-ranch') + part('seedling', '後院收成', Object.keys(K.names).filter(id => !RANCH.includes(id)), '');
        el.onclick = (e) => {
            const id = e.target.closest('[data-pan]')?.dataset.pan;
            if (!id) return;
            const x = of(id), farm = RANCH.includes(id), line = (k, v) => '<div class="ocsh-line"><span>' + k + '</span><b>' + v + '</b></div>';
            dlg(body, K.names[id], '<div class="ocd-pan-big">' + panPic(id) + '</div>' + line('庫存總數', x.n + ' 份') +
                (farm || x.g ? line('普通', (x.n - x.g) + ' 份') + line('上等 ' + star(x.g), x.g + ' 份') : line('品質', '收成不分普通、上等')) +
                line('來源', farm ? '宿舍鄰居的牧場' : '宿舍鄰居的後院') +
                '<button type="button" class="ocsh-act ocd-nav" data-pan-go>' + (x.n ? '再收一點' : '去收貨') + '</button>', (ev, ov, close) => {
                if (ev.target.closest('[data-pan-go]')) { close(); go('nb'); }
            });
        };
        if (_art) return;
        const F = _g('OS_FARM');
        if (!F || !F.art) return;
        try { _art = await F.art(); } catch (e) { return console.warn('[CafeDesk] 食材的圖沒載到，先用圖示', e); }
        el.querySelectorAll('[data-pan]').forEach(b => { b.querySelector('.ocd-pan-pic').innerHTML = panPic(b.dataset.pan); });
    }

    // 器材：有沒有、能做什麼、多少錢；沒買的在這裡買（扣錢和「已經有了」由後廚那支擋）
    function gear(el, L) {
        const K = L.K, need = K.stations.filter(s => s.equip).map(s => s.k), free = K.stations.filter(s => !need.includes(s.k)).map(s => s.name);
        el.innerHTML = '<h3>後廚器材</h3><small>買一次就能一直用。沒有烤箱也能做' + free.slice(0, -1).join('、') + '和' + free[free.length - 1] + '。</small>' + Object.keys(K.equip).map(id => {
            const E = K.equip[id], have = !!L.kit.equip[id], can = K.stations.filter(s => s.equip === id).map(s => s.name).join('、');
            return '<div class="ocd-gear' + (have ? ' have' : '') + '">' + '<i class="fa-solid ' + E.icon + '" aria-hidden="true"></i><span><b>' + E.name + '</b><small>做' + can + '要用它，漢堡也能放進去烤一下</small></span>' +
                (have ? '<em>' + fa('check') + ' 後廚裡有了</em>' : '<button type="button" class="ock-buy" data-eq="' + id + '"><small>還沒有</small>' + fmt(E.price) + ' 元買</button>') + '</div>';
        }).join('');
        el.onclick = async (e) => {
            const btn = e.target.closest('.ock-buy');
            if (!btn || btn.disabled) return;
            btn.disabled = true;
            if (await K.buy(btn.dataset.eq)) { L.kit = await K.getKit(); if (el.isConnected) gear(el, L); }
            else btn.disabled = false;
        };
    }

    const OS_CAFE_DESK = { menu, back, ledger, dish, lab, labFresh, labAt: (k) => { if (LAB.some(t => t[0] === k)) _labAt = k; }, _pure: { sumDays, rowsOf, netOf, noteOf } };
    win.OS_CAFE_DESK = OS_CAFE_DESK;
    if (win !== window) { try { window.OS_CAFE_DESK = OS_CAFE_DESK; } catch (e) {} }
})();
