// ============================================================
// os_cafe_bag.js — 書咖的借書袋：常客留紙條想把某一本先借走，店長決定留給誰
// ------------------------------------------------------------
//   一般借書還書由客人和小機自己完成（os_cafe_books.js 的 step），不用一筆一筆放行；只有留了紙條的這一本要等店長決定。
//   決定三種：who 留給他／table 放三號桌，下一位翻到的常客先借／stay 留在店裡看。
//   放著不管 WAIT 天＝留在店裡（auto），書不會自己借出去。過一兩天有結果：借閱卡上一句話、夾在書裡的小東西。
// 資料：app_data book_cafe 的 bag ＝ { last, cur, done }
//   cur  { id, s 哪一段（STORIES）, p 第幾頁, bookId, title, who, key, g, day, t, to, auto?, toDay, toT, reader:{who,key,g}?, res:{day,t}? }  同時只有一件
//   done [{ id, s, p, bookId, title, who, to, reader?, day }]  看過結果的，新的在前，最多 24 件；借閱卡的「夾在書裡」和「哪幾段用過了」都看它
//   書上多一格 hold＝這件的 id（還沒借出去，但別人先不能借）；借走的 loan.bag 也是它
// 規則是純函式，時間、亂數從外面給；不叫模型、不開計時器。畫面借 OS_CAFE_SHIFT.dlg 的第二層小窗，樣式在 css/os_cafe_books.css（ocb-bag…）。
// 要排在 os_cafe_books.js 前面。
// ============================================================
(function () {
    'use strict';
    const win = window.parent || window;
    const RULE = {
        gap: 6,        // 上一件之後至少隔幾天才會再有人留紙條
        books: 3,      // 書櫃至少幾本才會有人留
        ask: 0.5,      // 隔夠久之後，每位來店常客留紙條的機率（店裡第一次一定留）
        wait: 3,       // 幾天沒決定＝留在店裡
        keep: 2,       // 借書袋借走的，最晚幾天後還
        open: 9 * 60, done: 24,
    };
    const at = (day, t) => day * 1440 + (t || 0);

    // 💬 每一段的三種結果是同一件事的三個走向。{who} 留紙條的人、{reader} 三號桌翻到的人、{p} 頁數
    //   每種結果：[標題, 借閱卡上那句, 之後, 小東西叫什麼, 正面, 背面]；table 那句是 reader 說的，其他兩種是 who 說的
    const STORIES = [
        { note: '借我看一晚吧。聽說作者常坐在這裡寫，搞不好裡面有我。',
            who: ['第 {p} 頁折了一個角。', '寫那個一邊吃一邊偷看隔壁桌的，肯定是我。可是我是在看他有沒有吃完啊！', '書還回來了，三號桌多了一張手寫的雙面牌。', '三號桌的桌牌', '我還在吃', '吃完了！'],
            table: ['三號桌有兩個人搶著看續集。', '第 {p} 頁那個客人是我。有人來回看了我三次，害我一口吐司吃得好有壓力。', '{who}看完借閱卡，在底下補了一句「下次換你坐裡面，慢慢吃」。', '三號桌的預約牌', '下週已預約', '慢慢吃，別急'],
            stay: ['書沒出門，有人看到打烊。', '我說只看一眼，抬頭已經在收椅子了。', '{who}夾了張收據在第 {p} 頁，把書放回原位。', '收據書籤', '第 {p} 頁', '下次接著讀'] },
        { note: '想借回去抄一段，寫在送人的卡片上。自己想的那幾句都好爛。',
            who: ['卡片寫好了，抄了三行。', '抄到第三行開始加自己的，結果對方說最後那句最好。最後那句是我寫的。', '書還回來時多了一張寫壞的卡片，{who}說留著當書籤。', '寫壞的卡片', '祝你天天', '字太大，寫不下'],
            table: ['三號桌有人幫忙改稿。', '我在第 {p} 頁看到一張草稿，忍不住改了兩個字。不要找我算帳。', '{who}看了改過的版本，把原本那張收起來了。', '改過的草稿', '原本：想你', '改成：欠你一杯'],
            stay: ['在店裡抄完了。', '帶不走就用抄的，抄到手痠，剛好一杯咖啡的時間。', '{who}坐在窗邊抄完，把筆忘在書裡。', '忘在書裡的筆', '藍色，快沒水', '還夾在第 {p} 頁'] },
        { note: '最近睡不著，這本看起來很好睡。借一晚，拜託。',
            who: ['睡著了，在第 {p} 頁。', '效果很好，連燈都沒關。不是說它難看，是它很可靠。', '{who}還書時帶了一張自己畫的貼紙，貼在借閱卡旁邊。', '好睡認證貼紙', '第 {p} 頁見效', '開車前請勿閱讀'],
            table: ['三號桌睡倒一位。', '我只是趴一下。書上那個印子不是口水，是冰塊。', '小機在桌邊立了一張小牌，後來真的有人問這桌能不能訂。', '三號桌的小牌', '有人在睡', '醒了請翻面'],
            stay: ['有人在店裡打了瞌睡。', '看到第 {p} 頁就不行了。椅子太好睡，店家要檢討。', '小機替{who}把燈調暗了一格，順便留了張便條。', '桌上的便條', '看到第 {p} 頁', '不要叫我'] },
        { note: '跟朋友賭這本的結局是好是壞，賭一杯咖啡。借我一晚。',
            who: ['兩個人都賭輸了。', '結局不好也不壞，沒人贏。作者贏。', '{who}和朋友各付半杯，借閱卡後面多了一張不算數的協議。', '打賭協議', '好結局：{who}', '算了，一人一半'],
            table: ['三號桌開了賭局。', '有人在第 {p} 頁夾紙條問結局會不會好。我寫了會，翻到後面又塗掉。', '後面幾位客人也投了票，那張紙現在比書還熱鬧。', '投票紙', '好結局 3 票', '壞結局 3 票'],
            stay: ['站著看完了結局。', '不能帶走就直接翻最後一頁。對，我就是這種人。', '{who}看完結局，才回頭從第一頁開始看。', '倒著夾的書籤', '從最後一頁開始', '倒退到第 {p} 頁'] },
        { note: '家裡的貓要聽人唸書才肯吃藥。這本還沒唸過，借一晚。',
            who: ['貓吃藥了。', '唸到第 {p} 頁才肯張嘴。牠好像比較喜歡標點多的。', '書還回來，封底多了幾根毛，{who}說那是貓的簽名。', '貓的借閱卡', '聽到第 {p} 頁', '按了一個腳印'],
            table: ['三號桌唸給小朋友聽。', '唸到第 {p} 頁，小朋友問我這個人為什麼不回家。我答不出來。', '{who}聽說之後，在三號桌留了一顆糖。', '糖果紙', '給會問問題的人', '已經吃掉了'],
            stay: ['改用手機錄回去。', '我在店裡錄了三頁回去放。貓聽完看了我一眼，藥有吃。', '隔壁桌安靜聽完，還問下一段什麼時候錄。', '錄音清單', '第 {p} 頁錄好了', '下集待續'] },
        { note: '我以前好像有過這一本，搬家弄丟了。想看看裡面有沒有我的字。',
            who: ['第 {p} 頁真的有字。', '不是我的字，是比我更早的人。寫著：下雨，沒帶傘。', '{who}在旁邊補了三個字，才把書放回來。', '第 {p} 頁的空白', '下雨，沒帶傘', '我也是'],
            table: ['三號桌對出了筆跡。', '第 {p} 頁那句下雨是我寫的，那天真的沒帶傘。', '{who}知道之後，把一把折傘留在三號桌。', '傘上的吊牌', '借你，不用還', '雨停了請翻面'],
            stay: ['翻了一個下午。', '沒有我的字。不過第 {p} 頁有個茶漬，形狀很像我以前那本。', '小機泡了一杯一樣的茶，給{who}對照。', '茶漬對照紙', '左邊：以前那本', '右邊：今天這杯'] },
        { note: '明天要上台講話，想從裡面偷一句開場。天亮就還。',
            who: ['開場那句，有人鼓掌。', '我忘了講出處，後來自己舉手補充。鼓掌的還是鼓掌。', '{who}把講稿夾在第 {p} 頁還回來，只剩第一句看得懂。', '揉過的講稿', '各位早安', '後面忘了'],
            table: ['三號桌有人試講。', '我坐在旁邊聽了三遍，第三遍最好，因為沒有看稿。', '{who}隔天帶了兩份點心來，一份放在三號桌。', '觀眾席的牌子', '第一遍：太快', '第三遍：可以'],
            stay: ['站在櫃檯背完了。', '背了六遍。小機說第四遍就可以了，後面兩遍是背給自己聽的。', '小機替{who}把那一句抄在杯套上。', '寫了字的杯套', '開場第一句', '喝完才看得到後半'] },
        { note: '要等一個人，說好拿著書相認。我先借這本充場面。',
            who: ['認錯人了。', '來了一個也拿書的，聊了半小時才發現不是。不過那半小時滿好的。', '{who}還書時說，那兩個人又約了一次，這次都不帶書。', '接頭暗號', '拿書的是我', '不帶書也認得'],
            table: ['三號桌來了兩個拿書的。', '我只是剛好看到第 {p} 頁，有個人站在旁邊看了我好久。', '後來{who}解釋清楚了，三個人併桌，多點了一份吃的。', '三號桌的桌牌', '這裡有人', '可以一起坐'],
            stay: ['書留在窗邊當記號。', '人來了。說從外面就看到這本的封面。', '小機把書立在窗邊，立了一整個下午。', '窗邊的立牌', '約在這裡', '人到了'] },
    ];

    // ── 📐 規則 ──
    function shape(bag) { const b = bag && typeof bag === 'object' ? bag : {}; return { last: Number.isFinite(b.last) ? b.last : null, cur: b.cur && b.cur.id ? Object.assign({}, b.cur) : null, done: (Array.isArray(b.done) ? b.done : []).slice() }; }
    const fill = (s, c) => String(s).replace(/\{who\}/g, c.who).replace(/\{reader\}/g, c.reader ? c.reader.who : '').replace(/\{p\}/g, c.p);
    function text(c) {   // 這一件寫出來是什麼（紙條、結果）
        const S = STORIES[c.s] || STORIES[0], r = c.to ? S[c.to] : null, o = { note: fill(S.note, c) };
        if (r) { const [head, line, after, keep, a, b] = r.map(x => fill(x, c)); Object.assign(o, { head, line, keep, sides: [a, b], by: c.to === 'table' && c.reader ? c.reader.who : c.who, after: (c.to !== 'stay' ? '' : c.auto ? '小機說外借要等店長決定，書先留在店裡。' : '書照店長說的留在店裡。') + after }); }
        return o;
    }
    // 沒有主的 hold 拿掉；過期沒決定＝留在店裡；留在店裡的隔天有結果
    function tick(bag, books, until) {
        const c = bag.cur; let hit = false;
        books.forEach(b => { if (b.hold && !(c && c.id === b.hold)) { delete b.hold; hit = true; } });
        if (!c) return hit;
        const b = books.find(x => x.id === c.bookId);
        if (!b) { bag.cur = null; return true; }   // 書不在了：這件作廢
        if (!c.to && at(c.day + RULE.wait, RULE.open) <= until) { c.to = 'stay'; c.auto = true; c.toDay = c.day + RULE.wait; c.toT = RULE.open; hit = true; }
        if (c.to === 'stay' && !c.res && at(c.toDay + 1, RULE.open) <= until) { c.res = { day: c.toDay + 1, t: RULE.open }; delete b.hold; hit = true; }
        return hit;
    }
    // 一位坐下的常客：要不要留紙條。free＝這一刻真的在架上的書
    function ask(bag, free, g, o) {
        if (bag.cur || !g || !o.regular || o.total < RULE.books) return false;
        if (bag.last != null && g.day - bag.last < RULE.gap) return false;
        const pool = free.filter(b => b.key !== g.key && !(b.last && b.last.key === g.key)).slice(0, 10);   // 新買的排前面；自己推薦的、剛還的不挑
        if (!pool.length || (bag.last != null && o.rand() >= RULE.ask)) return false;
        const pick = (n) => Math.min(n - 1, Math.floor(o.rand() * n)), b = pool[pick(pool.length)];
        const used = bag.done.slice(0, STORIES.length - 1).map(x => x.s), left = STORIES.map((_, i) => i).filter(i => !used.includes(i));
        const c = { id: o.mkId(), s: left[pick(left.length)], p: 18 + pick(160), bookId: b.id, title: b.title, who: g.name, key: g.key, g: g.g || '', day: g.day, t: g.t, to: '' };
        bag.cur = c; bag.last = g.day; b.hold = c.id; return true;
    }
    // 三號桌的袋子：下一位手上沒書的常客翻到就借走。回要寫進借閱紀錄的那句
    function pickUp(bag, books, g, regular) {
        const c = bag.cur;
        if (!c || c.to !== 'table' || c.reader || !regular || g.key === c.key || at(g.day, g.t) < at(c.toDay, c.toT)) return null;
        const b = books.find(x => x.id === c.bookId && !x.loan); if (!b) return null;
        const line = '三號桌的借書袋裡翻到的，我先借。';
        c.reader = { who: g.name, key: g.key, g: g.g || '' }; delete b.hold;
        b.loan = { who: g.name, key: g.key, g: g.g || '', day: g.day, t: g.t, line, bag: c.id };
        return { book: b, line };
    }
    // 借書袋借走的還回來了：寫結果，回借閱卡上那句
    function back(bag, id, day, t) { const c = bag.cur; if (!c || c.id !== id) return ''; c.res = { day, t }; return text(c).line; }
    // 店長決定。o = { bag, books, now:{day,t}, mkId } → { ok, bag, books, lend? }
    function choose(o, to) {
        const bag = shape(o.bag), c = bag.cur, books = (o.books || []).map(b => Object.assign({}, b)), b = c && books.find(x => x.id === c.bookId);
        if (!c || c.to || !['who', 'table', 'stay'].includes(to)) return { ok: false, why: '這張紙條已經處理過了' };
        if (!b || b.loan) return { ok: false, why: '這本書現在不在架上' };
        Object.assign(c, { to, toDay: o.now.day, toT: o.now.t });
        let lend = null;
        if (to === 'who') {
            const line = '店長留給我的，我會準時還。';
            delete b.hold; b.loan = { who: c.who, key: c.key, g: c.g, day: o.now.day, t: o.now.t, line, bag: c.id };
            lend = { id: o.mkId(), day: o.now.day, t: o.now.t, act: 'loan', who: c.who, key: c.key, g: c.g, bookId: b.id, title: b.title, line };
        }
        return { ok: true, bag, books, lend };
    }
    // 看過結果：收進 done，下一位才會再留紙條
    function put(bag0) {
        const bag = shape(bag0), c = bag.cur; if (!c || !c.res) return null;
        bag.done.unshift({ id: c.id, s: c.s, p: c.p, bookId: c.bookId, title: c.title, who: c.who, to: c.to, reader: c.reader, auto: c.auto, day: c.res.day });
        bag.done = bag.done.slice(0, RULE.done); bag.cur = null; return bag;
    }

    // ── 🎨 畫面 ──
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fa = (k) => '<i class="fa-solid fa-' + k + '" aria-hidden="true"></i>';
    function bar(bag) {   // 書櫃頁上面那一條：有紙條、有結果才出現
        const c = bag && bag.cur; if (!c || (c.to && !c.res)) return '';
        return '<button type="button" class="ocb-bagbar ocd-nav" data-ocb="bag">' + fa(c.res ? 'book-open' : 'envelope-open-text') + '<span>' + (c.res ? (c.to === 'stay' ? '《' + esc(c.title) + '》有人看完了' : '《' + esc(c.title) + '》還回來了') : esc(c.who) + '想先借《' + esc(c.title) + '》') + '</span><b>' + (c.res ? '看借閱卡' : '看紙條') + ' ›</b></button>';
    }
    function keepHtml(bag, bookId) {   // 借閱卡上：之前夾在這本書裡的小東西
        const d = bag && bag.done.find(x => x.bookId === bookId); if (!d) return '';
        const t = text(d); return '<div class="ocb-tucked"><small>夾在書裡　' + esc(t.keep) + '</small>' + signHtml(t, d.to) + '</div>';
    }
    const signHtml = (t, to) => '<button type="button" class="ocb-sign ocd-nav' + (to === 'stay' ? ' is-paper' : '') + '" data-bagflip="' + esc(t.sides[1]) + '"><small>點我翻面</small><b>' + esc(t.sides[0]) + '</b></button>';
    function flip(e) {   // 小牌翻面（小窗的點擊都先問它）
        const s = e.target.closest('[data-bagflip]'); if (!s) return false;
        const b = s.querySelector('b'), was = b.textContent; b.textContent = s.dataset.bagflip; s.dataset.bagflip = was;
        if (s.animate && !win.matchMedia('(prefers-reduced-motion: reduce)').matches) s.animate([{ transform: 'rotateX(80deg)' }, { transform: 'rotateX(0) rotate(-3deg)' }], { duration: 220 });
        return true;
    }
    // ctx：{ dlg, cover, book, md, still 只能看, choose(to), seen() }；存檔和重畫都在 os_cafe_books.js
    function open(body, bag, ctx) { const c = bag && bag.cur; if (!c) return; return c.res ? openCard(body, c, ctx) : c.to ? null : openAsk(body, c, ctx); }
    function openAsk(body, c, ctx) {
        const t = text(c);
        const slot = (to, name, sub) => '<button type="button" class="ocb-bag is-' + to + '" data-bag="' + to + '"><span><b>' + esc(name) + '</b><small>' + esc(sub) + '</small></span></button>';
        const html = '<div class="ocb-desk"><div class="ocb-lift" tabindex="0" role="button" aria-pressed="false" aria-label="拿起《' + esc(c.title) + '》，再點一個借書袋">' + ctx.cover(ctx.book) + '</div>' +
            '<div class="ocb-memo"><p>' + esc(t.note) + '</p><small>' + ctx.md(c.day) + '　' + esc(c.who) + '　留</small></div></div>' +
            '<p class="ocb-baghint">把書拖進借書袋，或直接點袋子。</p>' +
            '<div class="ocb-bags">' + slot('who', c.who + '的袋子', '等本人來拿') + slot('table', '三號桌的袋子', '誰翻到，誰先借') + '</div>' +
            '<button type="button" class="ocsh-act ocsh-act2" data-bag="stay">留在店裡看</button>';
        const w = ctx.dlg(body, '借書袋', html, (e, ov, close) => { const b = e.target.closest('[data-bag]'); if (b) go(b.dataset.bag, ov, close); });
        let busy = false;
        const go = (to, ov, close) => { if (busy) return; busy = true; ov.querySelectorAll('[data-bag]').forEach(b => { b.disabled = true; }); close(); ctx.choose(to); };
        if (!ctx.still) drag(w, go);
    }
    function drag(w, go) {   // 書：拖到袋子上放開，或點一下拿起來再點袋子
        const ov = w.ov, book = ov.querySelector('.ocb-lift'), bags = Array.from(ov.querySelectorAll('.ocb-bag')), hint = ov.querySelector('.ocb-baghint'), doc = ov.ownerDocument;
        let ghost = null, from = null, moved = false;
        const lift = () => { const on = book.getAttribute('aria-pressed') !== 'true'; book.setAttribute('aria-pressed', on); hint.textContent = on ? '拿起來了，點一個借書袋放進去。' : '把書拖進借書袋，或直接點袋子。'; };
        const over = (e) => { const el = doc.elementFromPoint(e.clientX, e.clientY); return el && el.closest('.ocb-bag'); };
        const drop = () => { if (ghost) ghost.remove(); ghost = null; from = null; book.classList.remove('is-away'); bags.forEach(b => b.classList.remove('hot')); };
        book.addEventListener('pointerdown', (e) => { if (e.button) return; from = [e.pointerId, e.clientX, e.clientY]; moved = false; try { book.setPointerCapture(e.pointerId); } catch (er) {} });
        book.addEventListener('pointermove', (e) => {
            if (!from || e.pointerId !== from[0]) return;
            if (!ghost && Math.hypot(e.clientX - from[1], e.clientY - from[2]) > 6) { moved = true; ghost = book.cloneNode(true); ghost.className = 'ocb-lift ocb-drag'; ghost.style.width = book.offsetWidth + 'px'; ov.append(ghost); book.classList.add('is-away'); }
            if (ghost) { const o = ov.getBoundingClientRect(), at = over(e); ghost.style.left = e.clientX - o.left + 'px'; ghost.style.top = e.clientY - o.top + 'px'; bags.forEach(b => b.classList.toggle('hot', b === at)); }
        });
        book.addEventListener('pointerup', (e) => { if (!from || e.pointerId !== from[0]) return; const to = ghost && over(e); drop(); if (to) go(to.dataset.bag, ov, w.close); });
        book.addEventListener('pointercancel', drop);
        book.addEventListener('click', (e) => { if (moved) { moved = false; e.stopPropagation(); return; } lift(); });
        book.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lift(); } });
    }
    function openCard(body, c, ctx) {
        const t = text(c);
        const html = '<h3 class="ocb-baghead"><small>' + ctx.md(c.res.day) + '　' + (c.to === 'who' ? '留給' + esc(c.who) + '的那本' : c.to === 'table' ? '放在三號桌的那本' : '留在店裡的那本') + '</small>' + esc(t.head) + '</h3>' +
            '<div class="ocb-desk"><div class="ocb-paper"><div class="ocb-ptop"><b>借閱卡</b><span class="ocb-stamp">' + (c.to === 'stay' ? '館內閱覽' : '已歸還') + '</span></div><div class="ocb-pair"><span>' + ctx.md(c.res.day) + '</span><b>' + esc(t.by) + '</b></div><p>「' + esc(t.line) + '」</p></div></div>' +
            '<p class="ocb-after">' + esc(t.after) + '</p><div class="ocb-token"><small>' + esc(t.keep) + '</small>' + signHtml(t, c.to) + '</div>' +
            '<button type="button" class="ocsh-act ocd-nav" data-bagok>夾回書裡</button>';
        ctx.dlg(body, '《' + c.title + '》', html, (e, ov, close) => { if (!flip(e) && e.target.closest('[data-bagok]')) close(); });
        ctx.seen();   // 打開就算看過，關掉再開不會一直掛著那一條
    }

    const OS_CAFE_BAG = { bar, open, flip, keepHtml, shape, tick, ask, pickUp, back, choose, put, text, RULE, STORIES };
    win.OS_CAFE_BAG = OS_CAFE_BAG;
    if (win !== window) { try { window.OS_CAFE_BAG = OS_CAFE_BAG; } catch (e) {} }
})();
