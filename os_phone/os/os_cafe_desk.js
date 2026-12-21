// ============================================================
// os_cafe_desk.js — 書咖櫃檯窗各頁的版面（目前：菜單、收支簿、離店回來的結算）
// ------------------------------------------------------------
// 只管「畫」和「按了叫誰」：錢、庫存、賣出全部照舊由 os_cafe.js 算，這支不自己改存檔。
//   menu(body)   菜單頁：店員的交班紙條 → 今日招牌小黑板 → 櫃檯供應清單；點一道開第二層小窗
//   back(box)    隔天以後再開櫃檯窗：這幾天賣了多少、錢花在哪（os_cafe.js 算完客人才叫）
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
        if (!rows.length && !since.length) return done();
        const sold = since.filter(l => l.price).length, miss = since.filter(l => l.want).length;
        const n = noteOf(f);
        const fresh = n.by && f.shifts.some(s => s && s.at > seen.ts && (s.report === n.text || s.diary === n.text));   // 離開後才寫的才算交班
        const html = (fresh ? '<div class="ocd-note"><b>' + esc(n.who) + '的交班紙條</b><p>' + esc(n.text) + '</p></div>' : '') +
            '<h3 class="ocd-since">' + (days === 1 ? '從昨天到現在' : '這 ' + days + ' 天') + (sold ? '，賣出 ' + sold + ' 份' : '，沒賣出東西') + '</h3>' +
            (miss ? '<small class="ocd-out">有 ' + miss + ' 位客人想點的沒料了</small>' : '') +
            '<div class="ocd-rows">' + rowsHtml(rows) + '<div class="ocsh-line ocd-sum"><span>這段時間的結餘</span><b>' + sign(netOf(rows)) + '</b></div></div>' +
            '<small class="ocsh-fine">帳戶　' + fmt(seen.coins) + ' → ' + fmt(seen.coins + netOf(rows)) + ' 元</small>' +
            '<button type="button" class="ocsh-act" data-ocd-back="log">翻開訪客簿</button><button type="button" class="ocsh-act ocsh-act2" data-ocd-back="stay">留在這一頁</button>';
        dlg(body, '你回來啦！', html, (e, ov, close) => {
            const t = e.target.closest('[data-ocd-back]');
            if (!t) return;
            close();
            if (t.dataset.ocdBack === 'log') B.openTab('log');
        });
        return done();
    }

    const OS_CAFE_DESK = { menu, back, ledger, dish, _pure: { sumDays, rowsOf, netOf, noteOf } };
    win.OS_CAFE_DESK = OS_CAFE_DESK;
    if (win !== window) { try { window.OS_CAFE_DESK = OS_CAFE_DESK; } catch (e) {} }
})();
