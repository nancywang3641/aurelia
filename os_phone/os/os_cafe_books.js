// ============================================================
// os_cafe_books.js — 書咖櫃檯「訪客」「書櫃」兩頁，和客人借書、還書、薦書的規則
// ------------------------------------------------------------
//   log(body)    訪客簿：上面一排篩選（全部／來店／借書／還書），只有底下清單那格自己捲
//   shelf(body)  書櫃：一頁兩層木架，分「書櫃、借出中、客人薦書」，可以找書、換頁、抽書看借閱卡、買客人推薦的書；珍藏本（os_cafe_rare.js）擺最上層，這週來的那本也在那裡買
//   settle(o)    結算（os_cafe.js）把一批客人寫進存檔的同一次叫一遍：真的坐下的客人照時間順序，誰還書、誰借書、誰薦書
//   offer(entry) 多一本客人推薦的書（進薦書，不直接進書櫃）
// 資料都在 app_data book_cafe：
//   books [{ id, title, author, by, key, g, note, cat, ts, price?, day?, t?, loan:{who,key,g,day,t,line}?, last:{who,key,day,t,line}? }]  新的在前，最多 120 本
//   recs  [{ id, title, author, by, key, g, note, cat, price, day, ts }]  還沒買的推薦，新的在前，最多 24 筆
//   lends [{ id, day, t, act:'loan'|'return'|'look', who, key, g, bookId, title, line, sent? }]  新的在前，最多 80 筆；look＝走過去看珍藏本
//   rares 珍藏本，格式和規則在 os_cafe_rare.js（不外借、不算進 120 本）
//   bag   借書袋（常客留紙條想先借的那一本），格式、規則、畫面在 os_cafe_bag.js；書上的 hold、loan.bag 是那一件的 id
//     🚨 不混進 visits：每週數字、店員的帳、經理都在讀 visits，借還不是來客也不是成交
//   npc 那一格每個人多兩樣：told＝這位常客推薦過哪些書（同一本不推第二次）、book＝想推薦、這次還輪不到的那本
// 規則是純函式（step／purchase），亂數從外面給；不叫模型、不開計時器。樣式在 css/os_cafe_books.css（ocb-）。
// 要排在 os_cafe.js、os_cafe_shift.js（第二層小窗 dlg）、os_cafe_rare.js、os_cafe_bag.js 後面。
// ============================================================
(function () {
    'use strict';
    const win = window.parent || window;

    const _g = (k) => win[k] || window[k];
    const _C = () => _g('OS_CAFE');
    const _B = () => { const C = _C(); return C && C._b; };
    const _R = () => _g('OS_CAFE_RARE');
    const _G = () => _g('OS_CAFE_BAG');
    const _REG = () => _g('OS_CAFE_REGULARS') || { TYPES: {}, PEOPLE: [] };
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
    const fa = (k) => '<i class="fa-solid fa-' + k + '" aria-hidden="true"></i>';
    const toast = (msg, type) => { const A = _g('AUI'); if (A && A.toast) A.toast(msg, { type: type || 'info' }); };
    const DAY_MS = 86400000;
    const md = (d) => { const t = new Date(d * DAY_MS); return (t.getMonth() + 1) + '/' + t.getDate(); };

    // ── 🎛 數字 ──
    const RULE = {
        back: 0.7,        // 手上有書的人，隔天以後再來，還書的機率
        lend: 0.25,       // 手上沒書的人，借一本走的機率
        rec: 0.12,        // 常客推薦一本的機率
        recMax: 2,        // 一次結算最多新推薦幾本
        keep: 6,          // 借超過幾天還沒來＝託人送回來
        books: 120, recs: 24, lends: 80,
        price: [30, 80],  // 書價（元），照書名算出固定的一個
        open: 9 * 60,     // 託人送回來的時間：開店那一刻
    };

    // 八款封面＝八個分類（書上存的是第幾款）
    const CATS = ['散文', '策略', '公路', '城市', '推理', '職場', '旅行', '生活'];

    // 📚 常客會推薦的書：書名、作者都是編的，語氣照 os_cafe_regulars.js 每個人的類型和習性
    //   書名裡的 | ＝封面上斷在這裡（自己斷會切開詞的才標），載入時就拿掉
    const LIST = {
        g_lin: [
            { title: '修鐘的人不趕時間', author: '銅擺', cat: 0, note: '我看第四遍了，每次都從中間那章開始。' },
            { title: '院子裡的三十種草', author: '陶瓦盆', cat: 7, note: '照著認，我家門口那叢總算知道叫什麼。' },
            { title: '慢車停靠的小站', author: '鐵道邊人', cat: 6, note: '現在的車都不停這些站了，你去看看。' }],
        g_xiuqin: [
            { title: '菜市場收攤之後', author: '秤砣', cat: 3, note: '我跟隔壁攤輪流看，笑到肚子痛。' },
            { title: '一百元煮一桌', author: '灶腳姊', cat: 7, note: '第十二頁那道湯，我省了半個月菜錢。' },
            { title: '鄰居的鑰匙放在我家', author: '灰鴿', cat: 4, note: '不是鬼故事，放心。我三個晚上就看完了。' }],
        g_yijun: [
            { title: '八點五十九分的|電梯', author: '夾心餅', cat: 5, note: '第三章那個主管，我懷疑作者來過我們公司。' },
            { title: '同一張椅子', author: '遲雨', cat: 0, note: '一個人十年都坐同一個位子。我懂。' },
            { title: '下班後請走右邊樓梯', author: '灰鴿', cat: 4, note: '一章剛好一站，最後一章我坐過頭了。' }],
        g_peishan: [
            { title: '把客廳搬到屋頂', author: '空心磚', cat: 3, note: '前面二十頁普通，撐過去就好看。照片選得不錯。' },
            { title: '不適合送人的花', author: '黑剪刀', cat: 7, note: '終於有一本不教人插玫瑰的。' },
            { title: '第一位|離席的客人', author: '半帆', cat: 4, note: '兇手我第六章就猜到了，但寫得漂亮。' }],
        g_zhiming: [
            { title: '公文寫到天亮', author: '三號窗口', cat: 5, note: '值得花錢買的書不多，這本算一本。' },
            { title: '路邊停車大全', author: '小黃單', cat: 2, note: '看起來像笑話，結果真的省了我兩張罰單。' },
            { title: '騎樓下的象棋', author: '過河卒', cat: 1, note: '午休看一局剛好。後面附棋譜，不用另外買。' }],
        g_junhong: [
            { title: '飯局上|不要坐主位', author: '老茶行', cat: 5, note: '我買過三本，兩本送人了。' },
            { title: '退一步是車庫', author: '方向盤先生', cat: 2, note: '修車的書，寫得比小說好看。' },
            { title: '先讓對方說完', author: '圓桌', cat: 1, note: '談事情之前，我都會翻一下第二章。' }],
        g_azhe: [
            { title: '交稿日是一種天氣', author: '雷陣雨', cat: 0, note: '心情好的時候是笑話，心情差的時候是紀錄片。' },
            { title: '路燈熄掉前的五分鐘', author: '半帆', cat: 3, note: '晚上別看，看了會想出門走路。' },
            { title: '坐反方向也沒關係', author: '鐵道邊人', cat: 6, note: '今天推薦這本。明天問我，可能會說別本。' }],
        g_xiaokui: [
            { title: '隔壁星球的早餐店', author: '太空蛋餅', cat: 6, note: '菜單那幾頁可以照著做，我試過兩道。' },
            { title: '盆栽逃家計畫', author: '陶瓦盆', cat: 7, note: '封面最普通，內容最怪的一本。' },
            { title: '第十三種紅色', author: '調色刀', cat: 4, note: '顏料師傅失蹤那段，我看完把色票重排了一次。' }],
        g_yating: [
            { title: '社團教室的第七把椅子', author: '薄荷糖', cat: 4, note: '我們全社都看完了，現在沒人敢坐那把椅子。' },
            { title: '交換日記不要寫真話', author: '橡皮擦', cat: 0, note: '找朋友一起看，看完記得對答案。' },
            { title: '環島第一天|就迷路', author: '青蛙雨衣', cat: 6, note: '我們暑假要照這條路走，包括迷路那段。' }],
        g_shihan: [
            { title: '海風|不負責保管信件', author: '遲雨', cat: 6, note: '前半有點慢。最後一封信我抄下來了。' },
            { title: '山屋守則', author: '白鷺斜', cat: 7, note: '寫的都是對的，很多登山書連這個都做不到。' },
            { title: '旅館的第四種鑰匙', author: '灰鴿', cat: 4, note: '結局要讀兩次，第二次會發現他早就說了。' }],
        g_guanyu: [
            { title: '宿舍電鍋的一百種用法', author: '灶腳姊', cat: 7, note: '我們寢室靠這本活過期中考。' },
            { title: '二手機車|回家記', author: '化油器', cat: 2, note: '買車之前先看。我看完就沒買了，省好多。' },
            { title: '五個人的飛行棋', author: '骰子手', cat: 1, note: '教你怎麼贏朋友，別讓我朋友看到。' }],
        g_jiahao: [
            { title: '夜市最後一圈', author: '秤砣', cat: 3, note: '肚子餓的時候不要看，我警告過了。' },
            { title: '輪胎沒氣的那個夏天', author: '化油器', cat: 2, note: '不太會講，反正看完想出去騎車。' },
            { title: '今天先輸一局', author: '過河卒', cat: 1, note: '心情爛的時候看第三篇。' }],
    };

    const CUT = {};   // 書名 → 封面上的幾行
    Object.values(LIST).forEach(l => l.forEach(b => { if (b.title.includes('|')) { const x = b.title.split('|'); b.title = x.join(''); CUT[b.title] = x; } }));

    // 💬 借走、還回來時留的一句：照客人類型；沒有類型的（書裡的角色）用 other，句子不帶身分
    const LINES = {
        loan: {
            senior: ['字夠大，我帶回去慢慢看。', '我放在枕頭邊，睡前看兩頁。', '幫我包個書套，我手上常有水。', '看不完的話，叫孫子唸給我聽。', '還書的日子我記在月曆上了。'],
            office_f: ['放包包裡，明天等車看。', '開會前先借走，才不會被別人拿去。', '這週通勤就看它了。', '我會包書套，不折角。', '先借我撐過這個禮拜。'],
            civil_m: ['午休看，一天一章剛好。', '借書要填單嗎？不用？那我走了。', '先翻翻看，省得再買一本。', '夾在公事包裡，沒人會發現。', '下禮拜輪值，帶去打發時間。'],
            freelance: ['稿子還沒寫完，先借一本來逃避。', '我要拿它墊……不是，我要看。', '看到目錄就不想工作了，借走。', '拿來換換腦袋，過幾天還。', '這桌沒插座，我帶回家看。'],
            student_f: ['我朋友也想看，我先搶到了。', '封面好看，就它了。', '期中考完就還，我發誓。', '我夾了一張貼紙當書籤，還的時候會拿掉。', '上課不會偷看，大概。'],
            student_m: ['我放書包，不會壓到。', '比課本薄，可以。', '同學說結局很扯，我不信。', '不用買真好，先借。', '打完球再看，先放我這。'],
            other: ['這本我帶走幾天。', '翻了兩頁，想知道後面怎麼了。', '下次來的時候還你。', '我會小心翻，不折角。', '剛好缺一本睡前看的。', '看到書名就想借了。', '架上空一格，記得是我拿的。', '先借走，看完再說感想。'],
        },
        ret: {
            senior: ['看完了，中間有幾頁我唸出聲來。', '看得慢，讓你等了。', '裡面夾的那張收據不是我的。', '結局我不太同意，不過寫得實在。', '有一頁快掉了，我黏好了。'],
            office_f: ['三天看完，有兩天坐過站。', '最後一章是在電梯裡看完的。', '有一頁沾到咖啡，我借的時候就有了喔。', '主角要是我同事，我會很累。', '還書。下次想借薄一點的。'],
            civil_m: ['準時歸還，沒有折角。', '同事也想看，我叫他自己來借。', '第四十七頁有一個錯字。', '不難看。我平常不這樣講的。', '午休都在看這本，沒睡到。'],
            freelance: ['看完了，稿子還是沒寫。', '後半比前半好看，撐過去就對了。', '有一段很想畫線，忍住了。', '趁我還記得是借的，趕快還你。', '看到凌晨三點，早知道不要開始。'],
            student_f: ['我跟朋友為了結局吵了一架。', '忍不住先翻最後一頁，後悔。', '貼紙拿掉了，沒有留膠。', '我最喜歡只出場一次的那個路人。', '熬夜看完的，早八差點沒起來。'],
            student_m: ['我居然看完了，自己也嚇到。', '字好多，不過有看完。', '室友借去看了一晚，他比我快。', '結局還真的很扯。', '回來路上淋到一點雨，抱歉。'],
            other: ['看完了，放回架上。', '比我想的好看。', '中間有一段，我回去讀了兩次。', '還你，下次換我推薦別本。', '結尾我還在想。', '看得比預期久，抱歉。', '有人在空白的地方寫了字，不是我。', '我夾了一張紙在裡面，留給下一個人。'],
        },
        sent: ['最近走不開，託人把書送回來了。', '這陣子過不去，書先還你。', '忙到忘了，趕快請人送來。', '人沒到，書先到。', '借太久了，不好意思。', '怕你等，請朋友順路帶過來。'],
    };

    // ── 📐 規則（純函式，測試直接叫）──
    const at = (day, t) => day * 1440 + (t || 0);
    function hash(s) { let h = 5381; s = String(s); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h; }
    const key = (title) => String(title || '').replace(/[\s《》「」|｜]/g, '').toLowerCase();   // 比「是不是同一本」用
    const catOf = (b) => (Number.isInteger(b.cat) && b.cat >= 0 && b.cat < CATS.length) ? b.cat : hash(key(b.title)) % CATS.length;
    const priceOf = (title) => RULE.price[0] + hash(key(title)) % (RULE.price[1] - RULE.price[0] + 1);
    // 舊存檔的書只有 {title,by,note,ts}：補上 id（照書名、推薦人、時間算，沒存回去之前每次讀都一樣）和封面
    function shape(books) {
        const seen = {}, out = [];
        const list = (Array.isArray(books) ? books : []).filter(b => b && b.title);
        for (let i = list.length - 1; i >= 0; i--) {   // 從最舊的數，之後前面多一本也不會改到舊書的 id
            const b = Object.assign({}, list[i]);
            if (!b.id) { const k = 'bk_' + hash(b.title + '|' + (b.by || '') + '|' + (b.ts || 0)).toString(36); seen[k] = (seen[k] || 0) + 1; b.id = k + (seen[k] > 1 ? '_' + seen[k] : ''); }
            b.cat = catOf(b);
            out.unshift(b);
        }
        return out;
    }
    function shapeRecs(recs) {
        return (Array.isArray(recs) ? recs : []).filter(r => r && r.id && r.title).map(r => Object.assign({}, r, { cat: catOf(r), price: Number.isFinite(r.price) ? r.price : priceOf(r.title) }));
    }
    const have = (books, recs, title) => { const k = key(title); return books.some(b => key(b.title) === k) || recs.some(r => key(r.title) === k); };
    const mkRec = (o) => ({ id: o.id, title: String(o.title).slice(0, 40), author: o.author || '', by: o.by || '', key: o.key || '', g: o.g || '', note: String(o.note || '').slice(0, 60), cat: catOf(o), price: priceOf(o.title), day: o.day, ts: o.ts || 0 });

    // 一批客人照時間跑一遍。
    //   o = { books, recs, lends, rares, bag, npcs, guests:[{day,t,key,name,g}], now:{day,t}, rand, mkId, ts }
    //   npcs 會直接改（told、book）；其他都回新的一份。沒有任何變動時 changed＝false
    function step(o) {
        const rand = o.rand || Math.random, npcs = o.npcs || {}, now = at(o.now.day, o.now.t);
        const books = shape(o.books), oldLends = Array.isArray(o.lends) ? o.lends : [], fresh = [];
        let recs = shapeRecs(o.recs), news = 0, looks = 0;
        const rares = (Array.isArray(o.rares) ? o.rares : []).filter(Boolean).map(r => Object.assign({}, r, { seen: (r.seen || []).slice() }));
        const G = o.bag !== undefined ? _G() : null, bag = G ? G.shape(o.bag) : null;   // 沒帶 bag 進來＝這一輪不管借書袋
        let bagged = false;
        const said = new Set(oldLends.slice(0, 24).map(x => x.line));   // 最近出現過的句子先不用
        const oneOf = (list) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
        const say = (pool) => { const left = pool.filter(x => !said.has(x)), s = oneOf(left.length ? left : pool); said.add(s); return s; };
        const write = (act, b, who, day, t, line, sent) => fresh.push(Object.assign({ id: o.mkId(), day, t, act, who: who.who, key: who.key, g: who.g || '', bookId: b.id, title: b.title, line }, sent ? { sent: true } : {}));
        const giveBack = (b, day, t, line, sent) => {
            const L = b.loan, told = L.bag && bag ? G.back(bag, L.bag, day, t) : '';   // 借書袋借走的：寫的是那張紙條的後續
            if (told) { line = told; sent = false; bagged = true; } else if (!line) line = say(LINES.sent);
            b.last = { who: L.who, key: L.key, day, t, line };
            delete b.loan;
            write('return', b, L, day, t, line, sent);
        };
        // 到這一刻為止，借超過 keep 天的都送回來了（記在滿期隔天開店時，不是記在今天）
        const dueOf = (L) => L.day + (L.bag && bag ? G.RULE.keep : RULE.keep + 1);
        const sweep = (until) => {
            if (bag && G.tick(bag, books, until)) bagged = true;
            books.filter(b => b.loan && at(dueOf(b.loan), RULE.open) <= until)
                .sort((a, b) => (dueOf(a.loan) - dueOf(b.loan)) || (at(a.loan.day, a.loan.t) - at(b.loan.day, b.loan.t)))
                .forEach(b => giveBack(b, dueOf(b.loan), RULE.open, b.loan.bag && bag ? '' : say(LINES.sent), true));
        };
        const suggest = (r) => { recs.unshift(mkRec(Object.assign({ id: o.mkId(), ts: o.ts }, r))); news++; };

        const guests = (o.guests || []).filter(g => g && g.key).map((g, i) => [g, i]).sort((a, b) => (at(a[0].day, a[0].t) - at(b[0].day, b[0].t)) || (a[1] - b[1])).map(x => x[0]);
        for (const g of guests) {
            const when = at(g.day, g.t), st = npcs[g.key] || null;
            sweep(when);
            const mine = books.find(b => b.loan && b.loan.key === g.key);
            if (mine) {
                if (g.day > mine.loan.day && rand() < RULE.back) giveBack(mine, g.day, g.t, say(LINES.ret[g.g] || LINES.ret.other));
            } else if (books.length) {
                // 排隊排到比較晚才放進來的客人，時間會早於架上已經發生的事：那時候還沒還、還沒買的書不能借走
                const free = books.filter(b => !b.loan && !b.hold && !(b.last && at(b.last.day, b.last.t) > when) && !(b.day != null && at(b.day, b.t) > when));
                // 借書袋：三號桌那本被翻到就借走；沒有的話，隔夠久會有常客留一張紙條，留了的人先等店長回，不另外借
                const got = bag && G.pickUp(bag, books, g, !!LIST[g.key]);
                const waits = bag && (G.ask(bag, free, g, { regular: !!LIST[g.key], total: books.length, rand, mkId: o.mkId }) ? (bagged = true) : !!(bag.cur && !bag.cur.to && bag.cur.key === g.key));
                if (got) { bagged = true; write('loan', got.book, got.book.loan, g.day, g.t, got.line); }
                else if (!waits && free.length && rand() < RULE.lend) {
                    const unread = free.filter(b => b.key !== g.key && !(b.last && b.last.key === g.key));   // 自己推薦的、剛還的那本排後面
                    const b = oneOf(unread.length ? unread : free), line = say(LINES.loan[g.g] || LINES.loan.other);
                    b.loan = { who: g.name, key: g.key, g: g.g || '', day: g.day, t: g.t, line };
                    write('loan', b, b.loan, g.day, g.t, line);
                }
            }
            // 剛入藏的珍藏本：常客走過去看一眼，留一句話（每人每本一次）
            if (rares.length && LIST[g.key] && _R()) {
                const k = _R().look({ rares, guest: g, rand, said });
                if (k) { looks++; write('look', k.book, { who: g.name, key: g.key, g: g.g }, g.day, g.t, k.line); }
            }
            // 書裡的角色第一次上門留的那本；這次名額滿了就留在他身上，下次來再說
            if (st && st.book && st.book.title) {
                if (have(books, recs, st.book.title)) delete st.book;
                else if (news < RULE.recMax) { suggest({ title: st.book.title, note: st.book.note, by: g.name, key: g.key, day: g.day }); delete st.book; }
            }
            const list = LIST[g.key];
            if (list && st && news < RULE.recMax && !recs.some(r => r.key === g.key)) {
                const told = st.told || [];
                const left = list.filter(x => !told.includes(x.title) && !have(books, recs, x.title));
                if (left.length && ((!books.length && !recs.length) || rand() < RULE.rec)) {   // 一本書都沒有的店：第一位常客一定推薦
                    const x = oneOf(left);
                    st.told = told.concat(x.title);
                    suggest(Object.assign({ by: g.name, key: g.key, g: g.g, day: g.day }, x));
                }
            }
        }
        sweep(now);
        recs = recs.slice(0, RULE.recs);
        const lends = fresh.reverse().concat(oldLends).map((x, i) => [x, i]).sort((a, b) => (at(b[0].day, b[0].t) - at(a[0].day, a[0].t)) || (a[1] - b[1])).map(x => x[0]).slice(0, RULE.lends);
        return { books, recs, lends, rares, looks, bag, bagged, changed: !!(fresh.length || news || bagged), loans: fresh.filter(x => x.act === 'loan').length, backs: fresh.filter(x => x.act === 'return').length, news };
    }

    // 買一本：能不能買、買了各格變成什麼。o = { books, recs, coins, now:{day,t,ts} }
    function purchase(o, id) {
        const books = shape(o.books), recs = shapeRecs(o.recs), r = recs.find(x => x.id === id);
        if (!r) return { ok: false, why: books.some(b => b.id === id) ? '這本已經在書櫃裡了' : '這本已經不在薦書裡了' };
        if (books.some(b => key(b.title) === key(r.title))) return { ok: false, why: '這本已經在書櫃裡了' };
        if (books.length >= RULE.books) return { ok: false, why: '書櫃滿了（' + RULE.books + ' 本）' };
        if (!(o.coins >= r.price)) return { ok: false, why: '還差 ' + fmt(r.price - (o.coins || 0)) + ' 元' };
        const b = Object.assign({}, r, { ts: o.now.ts, day: o.now.day, t: o.now.t });
        return { ok: true, book: b, cost: r.price, books: [b].concat(books), recs: recs.filter(x => x !== r) };
    }

    // ── 存檔那一側（os_cafe.js 的結算在鎖裡叫 settle；買書、薦書自己進鎖）──
    const _clean = (r) => Object.assign({ books: r.books, recs: r.recs, lends: r.lends }, r.looks ? { rares: r.rares } : {}, r.bagged ? { bag: r.bag } : {});
    async function settle(o) {
        const B = _B();
        const [books, recs, lends, rares, bag] = [await B.getStrict('books', []), await B.getStrict('recs', []), await B.getStrict('lends', []), await B.getStrict('rares', []), await B.getStrict('bag', null)];
        const r = step(Object.assign({ books, recs, lends, rares, bag, mkId: B.mkId, ts: Date.now() }, o));
        if (r.changed) await B.setMany(_clean(r));
        return r;
    }
    function buy(id) {
        const B = _B();
        return B.locked(async () => {
            const fd = await B.fundLoad(), now = Date.now();
            const r = purchase({ books: await B.getStrict('books', []), recs: await B.getStrict('recs', []), coins: fd.coins, now: { day: B.dayNum(now), t: B.minOf(now), ts: now } }, id);
            if (!r.ok) return r;
            fd.coins -= r.cost; fd._why = 'book';
            await B.setMany({ fund: fd, books: r.books, recs: r.recs });   // 扣錢、進書櫃、從薦書拿掉是同一筆寫入
            return r;
        });
    }
    function buyRare(id) {
        const B = _B();
        return B.locked(async () => {
            const fd = await B.fundLoad(), now = Date.now();
            const r = _R().purchase({ rares: await B.getStrict('rares', []), coins: fd.coins, now: { day: B.dayNum(now), t: B.minOf(now) } }, id);
            if (!r.ok) return r;
            fd.coins -= r.cost; fd._why = 'rare';
            await B.setMany({ fund: fd, rares: r.rares });
            return r;
        });
    }
    // 店長把那本書放進借書袋（to＝who／table／stay）：書、借閱紀錄、紙條是同一筆寫入
    function bagChoose(to) {
        const B = _B();
        return B.locked(async () => {
            const now = Date.now(), r = _G().choose({ bag: await B.getStrict('bag', null), books: shape(await B.getStrict('books', [])), now: { day: B.dayNum(now), t: B.minOf(now) }, mkId: B.mkId }, to);
            if (r.ok) await B.setMany(Object.assign({ books: r.books, bag: r.bag }, r.lend ? { lends: [r.lend].concat(await B.getStrict('lends', [])).slice(0, RULE.lends) } : {}));
            return r;
        });
    }
    function bagSeen(id) {
        const B = _B();
        return B.locked(async () => { const bag = await B.getStrict('bag', null); if (!bag || !bag.cur || bag.cur.id !== id) return; const n = _G().put(bag); if (n) await B.set('bag', n); });
    }
    function offer(entry) {
        const B = _B();
        return B.locked(async () => {
            const books = shape(await B.getStrict('books', [])), recs = shapeRecs(await B.getStrict('recs', []));
            if (!entry || !entry.title || have(books, recs, entry.title)) return { ok: false };
            recs.unshift(mkRec(Object.assign({}, entry, { id: B.mkId(), day: B.dayNum(Date.now()), ts: Date.now() })));
            await B.set('recs', recs.slice(0, RULE.recs));
            return { ok: true };
        });
    }

    // ── 📖 封面（八款圖案，全部行內 SVG）──
    const COLORS = [['#16494c', '#f6d89c', '#80b8a7'], ['#772c2c', '#ffe1a6', '#c68754'], ['#324863', '#fff2cf', '#e88252'], ['#efc97c', '#412820', '#ab4f31'], ['#253452', '#f3d390', '#8299c5'], ['#744636', '#ffe2a3', '#dca36d'], ['#4b455f', '#fae7cb', '#d3a793'], ['#486349', '#f7eac0', '#b9cd85']];
    const seq = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
    function art(i, c, a) {
        const moon = '<circle cx="78" cy="58" r="19" fill="' + c + '"/>';
        const rays = seq(24, j => '<path transform="rotate(' + j * 15 + ' 60 54)" d="M60 12v10"/>');
        return [
            moon + '<path d="M6 92L30 51 57 82 79 66 116 94V108H6" fill="' + a + '"/><path d="M8 95L45 66 73 96 105 76 114 98V111H8" fill="#123c41"/>' + seq(6, j => '<path d="M' + (14 + j * 2) + ' ' + (93 + j * 3) + 'h' + (j % 2 ? 73 : 90) + '" stroke-width=".9"/>') + '<path d="M21 47v-10m-5 5h10m22 3V29m-6 8h12"/>',
            '<circle cx="60" cy="54" r="42" stroke-dasharray="1 3"/>' + rays + '<path fill="' + c + '" d="M32 87L32 80Q60 63 54 52L36 66 24 57 44 32 43 19 55 27Q90 27 90 87Z"/><path d="M26 93H95M21 99H100" stroke-width="3"/><circle cx="48" cy="41" r="3" fill="#722e27" stroke="none"/><path stroke="#772c2c" d="M58 35Q82 41 81 82M57 63L39 80" stroke-width="2"/>',
            '<circle cx="56" cy="53" r="36" fill="' + a + '" stroke="none"/><path d="M6 102L55 61 21 55 105 46 70 59 110 102Z" fill="#192338"/><path d="M10 94L59 60 27 55 100 47M84 99L65 63" stroke-width="4"/><path d="M54 102L62 69" stroke-dasharray="8 5"/>',
            '<circle cx="58" cy="56" r="35" fill="' + a + '" stroke="none"/>' + seq(9, j => '<path d="M' + (11 + 11 * j) + ' 105v-' + [31, 49, 34, 63, 85, 65, 48, 33, 45][j] + 'h7V105" fill="' + c + '"/>') + '<path d="M59 10v25M9 108H113"/>',
            '<path d="M60 8L111 57 60 106 9 57Z M60 19L100 57 60 95 20 57Z"/><path d="M14 57Q60 9 106 57Q60 105 14 57Z" fill="' + a + '"/><circle cx="60" cy="57" r="19" fill="#172443"/><circle cx="60" cy="57" r="7" fill="' + c + '"/><path d="M60 2V25M60 89V111M5 57H15M105 57H115"/>',
            '<path d="M60 18V93M38 99h44M48 93h24M15 36Q37 21 60 32Q83 43 105 28" stroke-width="3"/><circle cx="60" cy="19" r="5" fill="' + c + '"/><path d="M12 70L29 30 46 70ZM75 70L92 33 109 70Z"/><path d="M12 70q17 27 34 0zM75 70q17 27 34 0z" fill="' + c + '"/>',
            moon + '<path d="M18 101L59 63 92 101M7 69H111M16 82H105M24 93H96M20 77V31H56V64M18 36l-6 4H65L52 28H21Z" fill="' + a + '"/><path d="M19 33v50M32 41v32"/>',
            '<path d="M34 106Q60 62 80 20M48 87Q42 53 34 30M55 72L95 49" stroke-width="2"/>' + seq(6, j => '<ellipse fill="' + (j % 2 ? a : c) + '" transform="translate(' + [35, 49, 78, 91, 36, 70][j] + ' ' + [40, 55, 28, 47, 77, 81][j] + ') rotate(' + [-21, -22, 29, 56, -43, 60][j] + ')" rx="7" ry="16"/>'),
        ][i];
    }
    // 書名自己斷行：一行約七個字，盡量斷在「的、與、和」後面，不把英文字切開，標點不放行首。最多四行，再長才收尾（全名在抽書小窗裡）
    const unit = (s) => Array.from(s).reduce((n, c) => n + (/[ -~]/.test(c) ? 0.55 : 1), 0);
    function wrap(title) {
        if (CUT[title]) return CUT[title].slice();
        let cs = Array.from(String(title || '').trim());
        const all = unit(cs.join(''));
        const n = all <= 6.6 ? 1 : all <= 14 ? 2 : all <= 24 ? 3 : 4, out = [];
        if (all > 36) { let u = 0, i = 0; while (i < cs.length && u + unit(cs[i]) <= 35) u += unit(cs[i++]); cs = cs.slice(0, i).concat('…'); }
        for (let left = n; left > 1; left--) {
            const goal = unit(cs.join('')) / left;
            let best = 1, bad = Infinity, u = 0;
            for (let i = 1; i < cs.length; i++) {
                u += unit(cs[i - 1]);
                let s = Math.abs(u - goal);
                if (/[的與和及之、，：:！!？?\s]/.test(cs[i - 1])) s -= 1.3;
                if (/[，。、！!？?：:」』）)…\s]/.test(cs[i])) s += 4;
                if (/[A-Za-z0-9]/.test(cs[i - 1]) && /[A-Za-z0-9]/.test(cs[i])) s += 3;
                if (s < bad) { bad = s; best = i; }
            }
            out.push(cs.slice(0, best).join('').trim());
            cs = cs.slice(best);
        }
        out.push(cs.join('').trim());
        return out.filter(Boolean);
    }
    function cover(b, tagged) {   // tagged＝右下角要掛書價，分類那兩個字先不寫，不然只露一半
        if (b.isRare) return _R().cover(b);
        const [bg, c, a] = COLORS[catOf(b)], lines = wrap(b.title), n = lines.length;
        const fs = Math.min(25, 146 / Math.max(...lines.map(unit))), gap = Math.min(29, fs * 1.32), y0 = n === 1 ? 74 : 54, end = y0 + (n - 1) * gap;
        const ay = n > 2 ? Math.max(112, end + 5) : 97, k = n > 2 ? Math.min(.9, (216 - ay) / 110) : 1;
        return '<span class="ocb-cover"><svg viewBox="0 0 180 270" aria-hidden="true"><rect width="180" height="270" fill="' + bg + '"/><g transform="translate(4 0)" fill="none" stroke="' + c + '" stroke-width="1.6"><rect x="10" y="9" width="159" height="251" rx="3" opacity=".72"/><path d="M16 18h62m24 0h61M16 249h62m24 0h61" opacity=".65"/><path d="M90 13l6 5-6 5-6-5zm0 230l6 5-6 5-6-5z" fill="' + c + '"/>' +
            '<g transform="translate(' + (90 - 60 * k).toFixed(1) + ' ' + ay.toFixed(1) + ') scale(' + k.toFixed(2) + ')">' + art(catOf(b), c, a) + '</g></g>' +
            '<g class="ocb-ctext" text-anchor="middle" fill="' + c + '">' + lines.map((s, j) => '<text x="94" y="' + (y0 + j * gap).toFixed(1) + '" font-size="' + fs.toFixed(1) + '">' + esc(s) + '</text>').join('') + (tagged ? '' : '<text x="96" y="236" font-size="15" letter-spacing="4">' + CATS[catOf(b)] + '</text>') + '</g></svg></span>';
    }

    // ── 畫面共用 ──
    const tabOf = (body) => { const t = body.closest('.oc-win')?.querySelector('.oc-tab.on'); return t ? t.dataset.tab : ''; };
    // 看到哪裡記在櫃檯窗那個元素上：換頁再回來接著看，關窗就忘掉
    const viewOf = (body) => { const w = body.closest('.oc-win') || body; return w.__ocb || (w.__ocb = { visit: 'all', top: 0, mode: 'shelf', first: 0, q: '', find: false, want: '' }); };
    function dlg(body, title, html, onClick) { return _g('OS_CAFE_SHIFT').dlg(body, title, html, onClick); }
    let _seq = 0;

    // ── 👥 訪客簿 ──
    const FILTERS = [['all', '全部'], ['visit', '來店'], ['loan', '借書'], ['return', '還書']];
    const NONE = { all: '還沒有客人來過。<br>上架點好東西，常客就會自己上門。', visit: '還沒有客人來過。<br>上架點好東西，常客就會自己上門。', loan: '還沒有人借書。', return: '還沒有人還書。' };
    const _hearing = new Set();   // 正在等他開口的那幾筆（等的時候清單可能整張重畫）
    async function _visits() {
        const B = _B();
        const logs = await B.get('visits', []);
        if (!logs.some(l => l && !l.id)) return logs.filter(Boolean);
        return B.locked(async () => {   // 很舊的紀錄沒有 id：補上，才點得到是哪一筆
            const cur = (await B.getStrict('visits', [])).filter(Boolean);
            cur.forEach(l => { if (!l.id) l.id = B.mkId(); });
            await B.set('visits', cur);
            return cur;
        }).catch(() => logs.filter(Boolean));
    }
    // 兩份照日子、時間併起來，新的在上；同一刻先放借還（他點完餐才去翻書架），同一份裡照原本的先後
    function merge(visits, lends) {
        const tag = (list, kind) => list.map((x, i) => ({ x, kind, i }));
        return tag(lends, 'lend').concat(tag(visits, 'visit'))
            .sort((a, b) => ((b.x.day || 0) - (a.x.day || 0)) || ((b.x.t != null ? b.x.t : -1) - (a.x.t != null ? a.x.t : -1)) || (a.kind === b.kind ? a.i - b.i : a.kind === 'lend' ? -1 : 1));
    }
    function typeTag(g) { const ty = g && _REG().TYPES[g]; return ty ? '<i class="ocb-type">' + esc(ty.label) + '</i>' : ''; }
    function foodPic(l, menu) {
        const name = String(l.item || '').replace(/\s*×\d+$/, ''), m = menu.find(x => x.name === name), K = _g('OS_CAFE_KITCHEN'), B = _B();
        const pic = !m ? fa('mug-saucer') : m.dish && K && K.thumb ? K.thumb(m.dish) : B.sprite(B.spriteOf(m));
        return '<span class="ocd-pic">' + pic + '</span>';
    }
    function saidHtml(l) {
        if (_hearing.has(l.id)) return '<p class="ocb-said is-wait">他想了想…</p>';
        return l.said && !l.ev ? '<p class="ocb-said">「' + esc(l.said) + '」</p>' : '';
    }
    const hearBtn = (l) => '<button type="button" class="ocb-hear' + (l.said ? ' ocd-nav' : '') + '" data-ocb="hear"' + (_hearing.has(l.id) ? ' disabled' : '') + '>' + fa('comment-dots') + (l.said ? '收起' : '聽他說') + '</button>';
    function visitHtml(l, menu, label) {
        const kind = l.ev ? (label[l.ev] || '來店') : l.insp ? '稽查' : l.miss || l.nobody ? '沒點成' : '來店';
        const hear = !!l.key && !l.g && !l.ev;   // 常客照腳本跑、沒有人設，不給「聽他說」
        // oc-item、data-id：第一天導覽（os_cafe_guide.js）認這一筆用
        return '<article class="ocb-entry oc-item' + (l.ev ? ' ev' : '') + (l.miss || l.nobody ? ' miss' : '') + '" data-id="' + esc(l.id) + '"><div class="ocb-main">' +
            '<small>' + md(l.day) + (l.t != null && !l.ev ? ' ' + _B().hm(l.t) : '') + '　·　' + kind + '</small>' +
            '<h3>' + esc(l.name) + typeTag(l.g) + '</h3>' +
            (l.ev && l.item ? '<b class="ocb-bookname">「' + esc(l.item) + '」</b>' : '') +
            (l.ev ? '<p class="ocb-said">「' + esc(l.line) + '」</p>' : '<p>' + esc(l.line) + '</p>') + saidHtml(l) + (hear ? hearBtn(l) : '') + '</div>' +
            (l.price ? '<div class="ocb-side">' + (l.item ? foodPic(l, menu) : '') + '<em>+' + fmt(l.price) + ' 元</em></div>' : '') + '</article>';
    }
    function lendHtml(l) {
        const kind = l.act === 'look' ? '看珍藏' : l.act === 'loan' ? '借書' : l.sent ? '託人還書' : '還書';
        return '<article class="ocb-entry is-' + (l.act === 'loan' || l.act === 'look' ? l.act : 'return') + '" data-id="' + esc(l.id) + '"><div class="ocb-main">' +
            '<small>' + md(l.day) + ' ' + _B().hm(l.t) + '　·　' + kind + '</small><h3>' + esc(l.who) + typeTag(l.g) + '</h3>' +
            '<b class="ocb-bookname">《' + esc(l.title) + '》</b><p>' + esc(l.line) + '</p></div>' +
            '<div class="ocb-side"><button type="button" class="ocb-pull ocd-nav" data-ocb="pull" data-book="' + esc(l.bookId) + '">抽書 ›</button></div></article>';
    }
    async function log(body) {
        const my = ++_seq, B = _B();
        const [visits, lends, menu] = await Promise.all([_visits(), B.get('lends', []), B.menu().catch(() => [])]);
        if (my !== _seq || !body.isConnected || (tabOf(body) || 'log') !== 'log') return;
        const st = viewOf(body), all = merge(visits, (lends || []).filter(Boolean)), label = B.evLabel;
        const paint = () => {
            const show = all.filter(r => st.visit === 'all' || (r.kind === 'visit' ? st.visit === 'visit' : r.x.act === st.visit));
            const list = body.querySelector('.ocb-list');
            list.innerHTML = show.length ? show.map(r => r.kind === 'visit' ? visitHtml(r.x, menu, label) : lendHtml(r.x)).join('')
                : '<div class="ocb-none">' + fa(st.visit === 'loan' || st.visit === 'return' ? 'book' : 'door-open') + '<p>' + NONE[st.visit] + '</p></div>';
            body.querySelectorAll('[data-ocb-f]').forEach(b => { const on = b.dataset.ocbF === st.visit; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
            list.scrollTop = st.top;
        };
        body.innerHTML = '<section class="ocd ocb-page ocb-log">' +
            '<div class="ocd-lab-nav" role="tablist">' + FILTERS.map(f => '<button type="button" role="tab" class="ocd-nav" data-ocb-f="' + f[0] + '">' + f[1] + '</button>').join('') + '</div>' +
            '<div class="ocd-line ocb-head"><h2>訪客簿</h2><button type="button" class="ocd-jump ocd-nav" data-ocb="shelf">看書櫃 ›</button></div>' +
            '<div class="ocb-list"></div></section>';
        paint();
        const root = body.querySelector('.ocb-log'), list = root.querySelector('.ocb-list');
        list.addEventListener('scroll', () => { if (list.isConnected) st.top = list.scrollTop; }, { passive: true });
        root.addEventListener('click', (e) => {
            const f = e.target.closest('[data-ocb-f]');
            if (f) { if (f.dataset.ocbF !== st.visit) { st.visit = f.dataset.ocbF; st.top = 0; paint(); } return; }
            const t = e.target.closest('[data-ocb]');
            if (!t || t.disabled) return;
            if (t.dataset.ocb === 'shelf') return B.openTab('books');
            if (t.dataset.ocb === 'pull') { st.want = t.dataset.book; return B.openTab('books'); }
            if (t.dataset.ocb === 'hear') return hear(body, t.closest('[data-id]').dataset.id);
        });
    }
    // 🎧 請那位客人親口說：一筆只叫一次模型，說過的存起來，再點只是收起／打開
    async function hear(body, id) {
        const B = _B();
        const row = () => Array.from(body.querySelectorAll('.ocb-entry')).find(x => x.dataset.id === id);   // 等的時候清單可能重畫過，每次重找
        const put = (l, text) => {
            const el = row();
            if (!el) return;
            el.querySelector('.ocb-said')?.remove();
            const btn = el.querySelector('.ocb-hear');
            btn.outerHTML = saidHtml(l) + (text ? '<p class="ocb-said is-wait">' + esc(text) + '</p>' : '') + hearBtn(l);
        };
        const l = (await B.get('visits', [])).find(x => x && x.id === id);
        if (!l || !l.key || _hearing.has(id)) return;
        if (l.said) {
            const el = row(), p = el && el.querySelector('.ocb-said');
            if (!el) return;
            if (p) { p.remove(); el.querySelector('.ocb-hear').innerHTML = fa('comment-dots') + '他說了什麼'; } else put(l);
            return;
        }
        _hearing.add(id);
        put(l);
        let said = null;
        try { said = await B.hear(l); } catch (e) { console.warn('[CafeBooks] 沒聽到他說什麼', e); }
        _hearing.delete(id);
        if (!said) return put(l, '他沒搭理你，再點一次試試。');
        l.said = said;
        await B.saveSaid(id, said);   // 等的這幾秒結算可能剛放客人進來：疊在最新那份上，只改這一筆
        put(l);
    }

    // ── 📚 書櫃 ──
    const MODES = [['shelf', '書櫃'], ['out', '借出中'], ['recs', '客人薦書']];
    const inMode = (b, m) => m === 'recs' ? !!b.isRec : m === 'out' ? !!b.loan : !b.isRec;
    const hitOf = (b, q) => !q || [b.title, b.author, b.by, b.loan && b.loan.who, b.isRare && '珍藏本'].some(t => t && String(t).toLowerCase().includes(q));
    async function shelfFacts() {
        const B = _B();
        const [books, recs, lends, fund, rares, bag] = await Promise.all([B.get('books', []), B.get('recs', []), B.get('lends', []), _C().getFund().catch(() => null), B.get('rares', []), B.get('bag', null)]);
        // 珍藏本排最前面：這週來的那本（還沒買），再來是已經入藏的，新的在前
        const R = _R(), today = B.dayNum(Date.now()), now = R && R.offer(rares, today);
        const top = R ? (now ? [Object.assign({}, now, { isRare: true, own: false })] : []).concat(R.shape(rares)) : [];
        return { today, bag: _G() ? _G().shape(bag) : null, all: top.concat(shape(books), shapeRecs(recs).map(r => Object.assign(r, { isRec: true }))), own: (books || []).filter(b => b && b.title).length, lends: (lends || []).filter(Boolean), coins: fund ? fund.coins : null };
    }
    async function shelf(body) {
        const my = ++_seq, d = await shelfFacts();
        if (my !== _seq || !body.isConnected || (tabOf(body) || 'books') !== 'books') return;
        const st = viewOf(body);
        let root = body.querySelector(':scope > .ocb-shelfpage');
        if (!root) {
            body.innerHTML = '<section class="ocd ocb-page ocb-shelfpage">' +
                '<div class="ocd-line ocb-head"><h2>藏書櫃</h2><button type="button" class="ocd-jump ocd-nav" data-ocb="log">訪客簿 ›</button></div>' +
                '<div class="ocb-bagslot"></div>' +
                '<div class="ocb-tabs" role="tablist">' + MODES.map(m => '<button type="button" role="tab" class="ocd-nav" data-ocb-m="' + m[0] + '">' + m[1] + ' <i></i></button>').join('') +
                    '<button type="button" class="ocb-find ocd-nav" data-ocb="find" aria-label="找書"></button></div>' +
                '<div class="ocb-finder" hidden><input class="ocb-q ocd-nav" type="search" maxlength="24" placeholder="書名、作者、推薦人、借書人" aria-label="找書"></div>' +
                '<div class="ocb-stage"><div class="ocb-case"><div class="ocb-inside"></div></div>' +
                '<div class="ocb-base"><button type="button" class="ocd-nav" data-ocb="prev" aria-label="前一頁">' + fa('chevron-left') + '</button><span aria-live="polite"></span><button type="button" class="ocd-nav" data-ocb="next" aria-label="後一頁">' + fa('chevron-right') + '</button></div></div></section>';
            root = body.querySelector('.ocb-shelfpage');
            bindShelf(body, root, st);
        }
        root.__d = d;
        draw(root, st);
        if (st.want) { const id = st.want; st.want = ''; reveal(root, st, id); show(body, root, st, id, true); }
    }
    function bindShelf(body, root, st) {
        const B = _B(), input = root.querySelector('.ocb-q');
        input.value = st.q;
        input.addEventListener('input', () => { st.q = input.value; st.first = 0; draw(root, st); });
        root.addEventListener('click', (e) => {
            const m = e.target.closest('[data-ocb-m]');
            if (m) { st.mode = m.dataset.ocbM; st.first = 0; return draw(root, st); }
            const b = e.target.closest('[data-book]');
            if (b) return show(body, root, st, b.dataset.book, false);
            const k = e.target.closest('[data-ocb]')?.dataset.ocb;
            if (k === 'log') return B.openTab('log');
            if (k === 'bag') return openBag(body, root, st);
            if (k === 'prev' || k === 'next') return flip(root, st, k === 'next' ? 1 : -1);
            if (k === 'recs') { st.mode = 'recs'; st.first = 0; return draw(root, st); }
            if (k === 'find') {
                st.find = !st.find;
                if (!st.find) { st.q = input.value = ''; st.first = 0; }
                draw(root, st);
                if (st.find) input.focus({ preventScroll: true });
            }
        });
        // 左右滑換頁：真的滑了就擋掉後面那一下點擊，不會順便抽一本出來
        const box = root.querySelector('.ocb-case');
        let x = 0, y = 0;
        box.addEventListener('touchstart', (e) => { x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true });
        box.addEventListener('touchend', (e) => {
            const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
            if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            if (e.cancelable) e.preventDefault();
            flip(root, st, dx < 0 ? 1 : -1);
        }, { passive: false });
        const RO = (root.ownerDocument.defaultView || win).ResizeObserver;
        if (RO) { const ro = new RO(() => { if (!root.isConnected) return ro.disconnect(); if (root.__d) draw(root, st); }); ro.observe(root.querySelector('.ocb-stage')); }
    }
    function flip(root, st, by) {
        const to = (root.__starts || [0])[(root.__page || 0) + by];
        if (to == null) return;
        st.first = to;
        draw(root, st);
    }
    // 一頁兩層怎麼擺：有珍藏本的頁，上層整層給珍藏本、下層放一般的書；珍藏本擺完之後兩層都是一般的書。
    //   start＝這頁第一本在「照頁數順下來」的第幾個，窗變寬變窄時照它找回原本看的那一頁
    function pagesOf(rares, list, n) {
        const pages = [];
        let i = 0, r = 0, start = 0;
        do {
            const top = rares.slice(r, r + n), k = top.length ? n : n * 2, rest = list.slice(i, i + k);
            pages.push({ start, rare: !!top.length, rows: top.length ? [top, rest] : [rest.slice(0, n), rest.slice(n)] });
            start += top.length + rest.length; r += n; i += k;
        } while (r < rares.length || i < list.length);
        return pages;
    }
    // 兩層木架照窗的大小算：窗夠寬一層放更多本（3～6），窗太矮就整座縮小，不往下長
    function measure(root) {
        const stage = root.querySelector('.ocb-stage'), base = root.querySelector('.ocb-base');
        const w = stage.clientWidth - 16, h = stage.clientHeight - base.offsetHeight - 10;
        const u = Math.max(1.6, Math.min(w, h) / 100);
        return { u, n: Math.max(3, Math.min(6, Math.floor((w / u - 3.6) / 32.1 + 0.01))) };
    }
    function bookHtml(b) {
        const sale = b.isRec || (b.isRare && !b.own);
        const label = b.title + (b.loan ? '，' + b.loan.who + '借走了' : b.isRare ? (b.own ? '，珍藏本' : '，這週的珍藏本，' + b.price + ' 元') : b.isRec ? '，' + b.price + ' 元' : '');
        return '<button type="button" class="ocb-book ocd-nav' + (b.isRare ? ' is-rare' : '') + '" data-book="' + esc(b.id) + '" aria-label="' + esc(label) + '">' + (b.loan
            ? '<span class="ocb-ghost"><span class="ocb-slip"><span class="ocb-stamp">借出中</span><b>' + esc(b.title) + '</b><strong>' + esc(b.loan.who) + '</strong><small>' + md(b.loan.day) + ' 借走</small></span></span>'
            : cover(b, b.isRec) + (b.isRare && sale ? '<span class="ocb-week">本週</span>' : '') + (sale ? '<span class="ocb-price">' + fmt(b.price) + ' 元</span>' : '')) + '</button>';
    }
    function draw(root, st) {
        const d = root.__d, q = st.q.trim().toLowerCase(), hits = d.all.filter(b => hitOf(b, q));
        root.querySelector('.ocb-finder').hidden = !st.find;
        const slot = root.querySelector('.ocb-bagslot'), strip = d.bag && !st.find ? _G().bar(d.bag) : '';   // 找書的時候先收起來，木架才放得下
        if (slot.__h !== strip) { slot.__h = strip; slot.innerHTML = strip; }
        root.querySelector('.ocb-find').innerHTML = fa(st.find ? 'xmark' : 'magnifying-glass');
        root.querySelectorAll('[data-ocb-m]').forEach(b => { const on = b.dataset.ocbM === st.mode; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.querySelector('i').textContent = hits.filter(x => inMode(x, b.dataset.ocbM) && !(x.isRare && !x.own)).length; });
        const list = hits.filter(b => inMode(b, st.mode)), M = measure(root), box = root.querySelector('.ocb-case');
        const all = pagesOf(list.filter(b => b.isRare), list.filter(b => !b.isRare), M.n), pages = all.length;
        let page = 0;
        while (page < pages - 1 && all[page + 1].start <= st.first) page++;
        st.first = all[page].start; root.__page = page; root.__starts = all.map(p => p.start);
        box.style.setProperty('--ocb-u', M.u + 'px');
        box.style.setProperty('--ocb-n', M.n);
        const waiting = d.all.some(b => b.isRec);
        const none = q ? '<p>找不到「' + esc(st.q.trim()) + '」。</p>' : st.mode === 'out' ? '<p>書都在架上。</p>'
            : st.mode === 'recs' ? '<p>還沒有新的推薦。</p>' : '<p>書櫃還空著。</p>' + (waiting ? '<button type="button" class="ocd-nav" data-ocb="recs">看客人推薦的書</button>' : '<p>常客來店裡，會推薦他喜歡的書。</p>');
        root.querySelector('.ocb-inside').innerHTML = all[page].rows.map((row, r) => {
            const rare = all[page].rare && !r, blank = !row.length && (all[page].rare ? page === 0 && !d.own && !q : !r);   // 一本都沒有時講一句；有珍藏本就講在下層
            return '<div class="ocb-row' + (rare ? ' is-rare' : '') + '">' + (row.length ? '<div class="ocb-books">' + row.map(bookHtml).join('') + '</div>' : blank ? '<div class="ocb-void">' + none + '</div>' : '') + '</div><div class="ocb-plank' + (rare ? ' is-rare' : '') + '">' + (rare ? '<b>珍藏</b>' : '') + '</div>';
        }).join('');
        root.querySelector('[data-ocb="prev"]').disabled = page === 0;
        root.querySelector('[data-ocb="next"]').disabled = page >= pages - 1;
        root.querySelector('.ocb-base span').textContent = '第 ' + (page + 1) + (st.mode === 'recs' ? ' 頁' : ' 櫃') + '　/　' + pages;
    }
    // 翻到這本書在的那一頁
    function reveal(root, st, id) {
        const b = root.__d.all.find(x => x.id === id);
        if (!b) return;
        const input = root.querySelector('.ocb-q');
        st.mode = b.isRec ? 'recs' : 'shelf'; st.q = input.value = ''; st.find = false;
        draw(root, st);   // 先收掉找書那一格，一頁放幾本才量得準
        const list = root.__d.all.filter(x => inMode(x, st.mode));
        st.first = pagesOf(list.filter(x => x.isRare), list.filter(x => !x.isRare), measure(root).n).find(p => p.rows.some(r => r.includes(b))).start;
        draw(root, st);
    }

    // ── 第二層：借書袋（os_cafe_bag.js 畫，存檔在這裡）──
    function openBag(body, root, st) {
        const d = root.__d, c = d.bag && d.bag.cur, b = c && d.all.find(x => x.id === c.bookId);
        if (!c) return;
        _G().open(body, d.bag, {
            dlg, cover, md, book: b || { title: c.title }, still: !!(_g('OS_PC_SYNC') || {}).view,
            seen: () => bagSeen(c.id).then(async () => { const n = await shelfFacts(); if (root.isConnected) { root.__d = n; draw(root, st); } }).catch(e => console.warn('[CafeBooks] 借書袋沒記到看過', e)),
            choose: async (to) => {
                const r = await bagChoose(to).catch(e => { console.warn('[CafeBooks] 借書袋沒存到', e); return { ok: false, why: '沒放成，等一下再試' }; });
                toast(r.ok ? (to === 'who' ? '《' + c.title + '》留給' + c.who + '了' : to === 'table' ? '《' + c.title + '》放在三號桌了' : '《' + c.title + '》留在店裡') : r.why, r.ok ? 'success' : 'warn');
                if (body.isConnected) await shelf(body);
            },
        });
    }

    // ── 第二層：抽一本出來 ──
    const pair = (k, v, cls) => '<div class="ocb-pair' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><b>' + v + '</b></div>';
    function show(body, root, st, id, fromLog) {
        const d = root.__d, b = d.all.find(x => x.id === id);
        if (!b) return toast('找不到這本書了', 'warn');
        if (b.isRare) return showRare(body, root, st, b, fromLog);
        const L = b.loan, own = d.all.filter(x => !x.isRec && !x.isRare), no = b.isRec ? 0 : own.length - own.indexOf(b);
        const past = d.lends.filter(x => x.bookId === b.id).slice(0, 6);
        const short = d.coins == null ? 0 : b.price - d.coins, full = d.own >= RULE.books;
        const card = b.isRec
            ? '<div class="ocb-paper"><div class="ocb-ptop"><b>書店訂購單</b><span class="ocb-stamp">未入藏</span></div>' + pair('書價', fmt(b.price) + ' 元') +
                (d.coins == null ? pair('帳戶', '讀不到') : pair('帳戶', fmt(d.coins) + ' 元') + (short > 0 ? pair('還差', fmt(short) + ' 元', 'is-short') : pair('購後餘額', fmt(d.coins - b.price) + ' 元'))) + '</div>' +
                '<button type="button" class="ocsh-act ocb-buy"' + (full || short > 0 || d.coins == null ? ' disabled' : '') + '>' + (full ? '書櫃滿了（' + RULE.books + ' 本）' : short > 0 ? '還差 ' + fmt(short) + ' 元' : '買下這本') + '</button>'
            : '<div class="ocb-paper"><div class="ocb-ptop"><b>借閱卡</b><span class="ocb-stamp">' + (L ? '外借中' : b.hold ? '借書袋' : b.last ? '已歸還' : '新書') + '</span></div>' +
                (L ? pair('借書人', esc(L.who)) + pair('借走', md(L.day)) + (L.line ? '<p>「' + esc(L.line) + '」</p>' : '')
                    : b.last ? pair('上次借閱', esc(b.last.who)) + pair('還書', md(b.last.day)) + (b.last.line ? '<p>「' + esc(b.last.line) + '」</p>' : '') : '<p class="is-plain">還沒有人借過。</p>') + '</div>' + (_G() ? _G().keepHtml(d.bag, b.id) : '') +
                (past.length > 1 ? '<div class="ocb-past"><b>借閱紀錄</b>' + past.map(x => '<div><span>' + md(x.day) + '</span><span>' + esc(x.who) + '</span><span>' + (x.act === 'loan' ? '借走' : x.sent ? '託人還回' : '還回') + '</span></div>').join('') + '</div>' : '');
        const html = '<div class="ocb-spread"><div class="ocb-hold">' + cover(b) + '</div><div class="ocb-intro"><small>' + CATS[b.cat] + (b.by ? '　·　' + esc(b.by) + '推薦' : '') + '</small><h3>' + esc(b.title) + '</h3>' +
            (b.author ? '<small>' + esc(b.author) + '　著</small>' : '') + (b.note ? '<p>「' + esc(b.note) + '」</p>' : '') + '</div></div>' + card +
            '<button type="button" class="ocsh-act ocsh-act2 ocd-nav" data-ocb="' + (fromLog ? 'tolog' : 'shut') + '">' + (fromLog ? '回訪客簿' : '回書櫃') + '</button>';
        dlg(body, b.isRec ? '客人薦書' : L ? '借出中的書' : '視差藏書 · ' + String(no).padStart(3, '0'), html, (e, ov, close) => {
            if (_G() && _G().flip(e)) return;
            const t = e.target.closest('button');
            if (!t || t.disabled) return;
            if (t.dataset.ocb === 'shut') return close();
            if (t.dataset.ocb === 'tolog') { close(); return _B().openTab('log'); }
            if (t.matches('.ocb-buy')) { t.disabled = true; return bought(body, root, st, id, buy(id), close, '書櫃'); }
        });
    }

    // 珍藏本：還沒買的是訂購單（跟薦書同一個樣子，先寫價錢和付完剩多少），買了的是典藏卡，看得到誰來看過
    const week = (day) => md(day) + '（' + '日一二三四五六'[new Date(day * DAY_MS).getUTCDay()] + '）';
    function showRare(body, root, st, b, fromLog) {
        const d = root.__d, R = _R(), mine = d.all.filter(x => x.isRare && x.own), short = d.coins == null ? 0 : b.price - d.coins, last = b.day + R.HOT - 1;
        const card = b.own
            ? '<div class="ocb-paper"><div class="ocb-ptop"><b>典藏卡</b><span class="ocb-stamp">館藏</span></div>' + pair('入藏', md(b.day)) + pair('書價', fmt(b.paid || b.price) + ' 元') +
                (d.today <= last ? pair('常客多來', '到 ' + week(last)) : '') + '<p class="is-plain">放在店裡看，不外借。</p></div>' +
                (b.seen.length ? '<div class="ocb-past is-seen"><b>來看過的常客</b>' + b.seen.slice(0, 12).map(x => '<div><span>' + md(x.day) + '</span><span>' + esc(x.who) + '</span><p>' + esc(x.line) + '</p></div>').join('') + '</div>' : '')
            : '<div class="ocb-paper"><div class="ocb-ptop"><b>珍本訂購單</b><span class="ocb-stamp">未入藏</span></div>' + pair('書價', fmt(b.price) + ' 元') +
                (d.coins == null ? pair('帳戶', '讀不到') : pair('帳戶', fmt(d.coins) + ' 元') + (short > 0 ? pair('還差', fmt(short) + ' 元', 'is-short') : pair('購後餘額', fmt(d.coins - b.price) + ' 元'))) +
                pair('這本放到', week(R.weekEnd(d.today))) + pair('入藏之後', '常客多來 ' + R.HOT + ' 天') + '</div>' +
                '<button type="button" class="ocsh-act ocb-buy"' + (short > 0 || d.coins == null ? ' disabled' : '') + '>' + (short > 0 ? '還差 ' + fmt(short) + ' 元' : '買下這本') + '</button>';
        const html = '<div class="ocb-spread"><div class="ocb-hold">' + cover(b) + '</div><div class="ocb-intro"><small>' + (b.own ? '珍藏本' : '一週一本') + '</small><h3>' + esc(b.title) + '</h3><small>' + esc(b.author) + '　著</small><p>' + esc(b.note) + '</p></div></div>' + card +
            '<button type="button" class="ocsh-act ocsh-act2 ocd-nav" data-ocb="' + (fromLog ? 'tolog' : 'shut') + '">' + (fromLog ? '回訪客簿' : '回書櫃') + '</button>';
        dlg(body, b.own ? '珍藏 · 第 ' + (mine.length - mine.findIndex(x => x.id === b.id)) + ' 本' : '這週的珍藏本', html, (e, ov, close) => {
            const t = e.target.closest('button');
            if (!t || t.disabled) return;
            if (t.dataset.ocb === 'shut') return close();
            if (t.dataset.ocb === 'tolog') { close(); return _B().openTab('log'); }
            if (t.matches('.ocb-buy')) { t.disabled = true; return bought(body, root, st, b.id, buyRare(b.id), close, '最上層'); }
        });
    }
    // 買完：扣錢提示、翻到那一頁、那本落到架上
    async function bought(body, root, st, id, buying, close, where) {
        const r = await buying.catch(err => { console.warn('[CafeBooks] 沒買成', err); return { ok: false, why: '沒買成，等一下再試' }; });
        close();
        if (!r.ok) { toast(r.why, 'warn'); return shelf(body); }
        _B().refreshStats();
        toast('《' + r.book.title + '》放進' + where + '了，帳戶扣 ' + fmt(r.cost) + ' 元', 'success');
        if (!root.isConnected) return;
        root.__d = await shelfFacts();
        reveal(root, st, id);
        const el = Array.from(root.querySelectorAll('.ocb-book')).find(x => x.dataset.book === id);
        if (el && el.animate && !win.matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate([{ transform: 'translateY(-18px) scale(1.09)' }, { transform: 'translateY(0)' }], { duration: 400, easing: 'ease-out' });
    }

    const OS_CAFE_BOOKS = { log, shelf, settle, buy, buyRare, offer, bagChoose, bagSeen, _pure: { step, purchase, pagesOf, shape, shapeRecs, merge, wrap, catOf, priceOf, RULE, CATS, LIST, LINES } };
    win.OS_CAFE_BOOKS = OS_CAFE_BOOKS;
    if (win !== window) { try { window.OS_CAFE_BOOKS = OS_CAFE_BOOKS; } catch (e) {} }
})();
