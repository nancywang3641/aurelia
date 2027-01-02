// ----------------------------------------------------------------
// [檔案] os_phone/os/os_sn_board.js — 🧑‍💼 SN 32 樓研討白板（本體：規則、資料、值班、收進世界）
// 職責：住戶照時間上班，一班一通只做一件事（挑毛病 > 寫稿 > 湊點子 > 剪素材 > 不叫）；
//   她丟素材、孵化、回爐、放棄，同意後把稿寫進世界書【奧瑞亞-白板】。畫面在 os_sn_board_ui.js（掛回 OS_SN_BOARD）。
// 設計書：docs/sn_board_design.md（只在本機）。排班骨架照 os_cafe_staff.js（時間表、錯過只補一班、鎖）。
// 資料：OS_DB 通用資料 sn_board::global::{staff,board,shifts}；酒館、手機各一份（同世界書）。
// 🚨 值班的人：小機（OS_XIAOJI 門卡＝花錢）／宿舍住戶（ClaudeTerminal.sendAs 經過橋，claude、codex 用會員額度，deepseek 用 API）。
// 🚨 送給值班的人的只有白板自己的東西＋世界書條目，不送跑團原文（那是問題箱的事）。
//    宿舍住戶另外附他自己最近的時間線（橋 /v1/wakes/timeline，他醒來時看到的同一段；11-09 起，_dormTimeline）。
//    剪素材那班另外附外面寄來的素材信（橋 /v1/news/materials，_newsMaterials；誰值班都附，剪過的記在 board.newsUsed）；
//    剪素材、湊點子兩班都附世界門的書單（bookList），照書的題材剪、湊。
// 🚨 改白板一律在 _lockData 裡「重讀→改→寫」：值班那通要幾分鐘，她中間按的東西不能被蓋掉。
// 暴露：window.OS_SN_BOARD
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    const APP = 'sn_board';
    const BOOK = '【奧瑞亞-白板】';
    const REF_BOOKS = ['【奧瑞亞世界】', '【奧瑞亞-視差】', '【奧瑞亞-人物核心】', BOOK];
    const CAPS = { NEWS_SHOW: 5, NEWS_USED: 300, WAIT: 3, IDEAS: 5, MATS: 20, COMBINE_AT: 10, COMBINE_SHOW: 8, CLIP_MAX: 3, DROPPED: 30, SHIFTS: 40, REFS: 8, REF_CUT: 600, ENTRIES: 8,
        TALK: 4, PEOPLE: 4, NODES: 7, ENDINGS: 4, MIN_NODES: 3, MIN_ENDINGS: 2, TRAVELERS: 4, VARS: 6 };
    const LEN = { NEWS: 1500, MAT: 80, CARD: 120, WHY: 60, SRC: 40, IDEA: 180, KEY: 12, KEYS: 6, TITLE: 24, FRONT: 300, NAME: 30, ENTRY: 1200, NOTE: 120, SAY: 20, REDO: 200,
        TALK: 600, RAE: 200, PERSON: 900, NODE: 700, WHEN: 80, ENDING: 500, SECRET: 900, PLAYER: 400, TRAVELER: 500, BRIEF: 3000, VAR: 400, VAR_DEF: 160, HINT: 400,
        PLACE_NAME: 12, PLACE_LINE: 40, WAY: 160, PLACE_BODY: 1600, BOOK_NAME: 16, BOOK_BODY: 6000 };
    // 上班須知：使用者世界書裡的一條，每班整段帶上（不靠關鍵字撈）。內容是使用者的設定，不寫進程式；條目關著也讀（關著才不會跑進平常的劇情）。
    //   找不到就照舊不帶。10-25 定：須知放【奧瑞亞-視差】、條目名叫 SN 上班須知
    const BRIEF_TITLE = 'SN 上班須知';
    const KINDS = { faction: '勢力', place: '地點', person: '人物', conflict: '衝突', rule: '規矩' };
    const JOBS = { check: '挑毛病', fin_world: '收尾：世界檔案', fin_wcheck: '收尾：挑世界檔案的毛病', fin_achv: '收尾：成就',
        fin_vars: '收尾：狀態欄和旅人提示', fin_panel: '收尾：結束畫面', fin_theme: '收尾：劇情主題', write: '寫稿', talk: '討論', hatch: '挑點子孵化', plan: '寫企劃書／角色卡／新地方', combine: '湊點子', clip: '剪素材', idle: '沒事做' };
    // 企劃要交到哪裡（孵化時選）。這版只開世界門；另外兩個掛著寫「之後」。沒有 dest 的是一版的稿（收進世界書）
    //   二版設計書 docs/sn_board_design_v2.md（只在本機）；10-14 方向：使用者玩其他劇情時，小機們可以提前規劃新世界門或委託卡
    // card＝世界門那幾本書裡、住在某個地方的一張角色卡（一個人＋他的事）：挑書挑地方才孵得了，寫好交給世界門掛上（OS_WORLDGATE.receiveCard）
    // place＝世界門某本書裡新的一區（12-10）：書裡沒有適合的地方時，寫成那本書新的一塊地方（從哪個地方怎麼走過去），交給世界門併進那本書（OS_WORLDGATE.receivePlace）。
    //   世界門的書是「先有世界底才有事件」：小機不再自己長出獨立的新世界（gate 不開了；以前孵到一半的照舊做完、照舊交得出去）
    // book＝另開一本新書（12-10）：點子跟哪本書的世界都合不來，就先寫一本新書的世界底（錢、身體、大規矩、地方、路、勢力…），
    //   交給世界門變成書架上的一本；點子裡那件事等書開了再當角色卡住進去（交出去時點子放回野生、記 forBook）
    const DESTS = { card: '角色卡', place: '新地方', book: '新書', aurelia: '奧瑞亞委託', gate: '世界門' };
    const OPEN_DESTS = ['card', 'place', 'book'];
    const IN_BOOK = d => d === 'card' || d === 'place';   // 掛在一本書底下的那兩種（要讀整本書、交給世界門的書）
    const ENDING_KINDS = { good: '好', bad: '壞', surprise: '意外' };   // 不叫 twist：跟世界種子的 twist（規矩）撞名，模型會把劇情反轉塞進種子
    // 世界種子跟愛麗絲抽的同一組欄位（os_worldgate 的 _drawSeeds），交過去她直接接得上；數字＝存的時候切到多長
    const SEED_LEN = { genre: 12, type: 10, name: 12, concept: 40, twist: 80, daily: 50, style: 10, lure: 10, danger: 10, crisis: 40 };
    const SLEEP_MS = 14 * 86400000;

    function _g(n) { return win[n] || window[n]; }
    function _mkId(p) { return (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
    function _one(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
    function _cut(s, n) { s = _one(s); return s.length > n ? s.slice(0, n) : s; }
    // 模型寫的素材卡太長：在句子邊上切；引的詞被切到一半（引號開了沒關）就整段引的拿掉，不留「I k」那種半截
    //   10-10 截圖：讀歌詞剪的卡寫了說明＋一句英文歌詞，超過就被硬切在字中間
    const QUOTES = [['「', '」'], ['『', '』'], ['“', '”'], ['（', '）'], ['【', '】'], ['《', '》'], ['(', ')']];   // 括號開了沒關一樣（影片標題被切成「…（警」）
    function _cutNice(s, n) {
        s = _one(s);
        if (s.length <= n) return s;
        let t = s.slice(0, n);
        let open = -1;
        QUOTES.forEach(([a, b]) => { const i = t.lastIndexOf(a); if (i > t.lastIndexOf(b) && i > open) open = i; });
        if ((t.match(/"/g) || []).length % 2) open = Math.max(open, t.lastIndexOf('"'));
        if (open > 0) t = t.slice(0, open);
        else { const m = t.match(/^[\s\S]*[。！？；，」』”）.!?]/); if (m && m[0].length >= n / 2) t = m[0]; }
        return t.replace(/[\s—–\-:：，、；,]+$/, '');
    }
    function _cutBlock(s, n) { s = String(s == null ? '' : s).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim(); return s.length > n ? s.slice(0, n) : s; }
    function _keys(s) { return String(s == null ? '' : s).split(/[,，、;；]/).map(x => _cut(x, LEN.KEY)).filter(Boolean).slice(0, LEN.KEYS); }
    function _plain(s) { return String(s == null ? '' : s).replace(/<[^>]+>/g, ''); }

    // ── 純規則（tmp/sn_board_test.cjs 直接測）──────────────────────
    function emptyBoard() { return { materials: [], ideas: [], drafts: [], world: [], dropped: [], newsUsed: [], themes: [] }; }   // newsUsed＝剪過的素材信 id；themes＝這個月的主題（見 themeScope）
    function normBoard(v) {
        const b = emptyBoard();
        if (v && typeof v === 'object') Object.keys(b).forEach(k => { if (Array.isArray(v[k])) b[k] = v[k]; });
        return b;
    }
    // 在做的那 3 份：孵化中的點子＋還在挑毛病、收尾的，滿了就先不孵。
    //   12-14 起交出去不用等她看（小機挑過毛病就自動交給世界門），停在白板上等她的那幾份（她收回來的、交不過去的）不擋孵化
    function waitCount(b) { return b.drafts.filter(d => d.state === 'check' || d.state === 'finish').length + b.ideas.filter(i => i.state === 'hatching').length; }
    function canHatch(b) { return waitCount(b) < CAPS.WAIT; }
    // 從沒打開過（lastVisit 0）不算睡著；兩週沒打開才睡
    function isAsleep(st, now) { return !!(st && st.lastVisit) && now - st.lastVisit > SLEEP_MS; }
    function nextSlot(slots, next) {
        const s = Array.isArray(slots) ? slots : [];
        const a = next === 1 ? 1 : 0;
        if (s[a]) return a;
        if (s[1 - a]) return 1 - a;
        return -1;
    }
    // 只剩一個人值班：他自己寫、還等人挑的稿直接放進「等妳看」（標沒人挑過），不然永遠卡著
    //   世界門的企劃書跳過挑毛病、照樣要收尾（收尾誰都能做，他自己也行）
    function unstick(b, soloId) {
        if (!soloId) return b;
        b.drafts.forEach(d => { if (d.state === 'check' && d.writer && d.writer.id === soloId) { d.state = d.dest ? 'finish' : 'wait'; d.unchecked = true; } });
        return b;
    }
    // 討論夠了沒：值班的人講滿 4 段，或兩個不同的人最後一段都說「可以開始規劃了」
    function talkDone(talk) {
        const said = (talk || []).filter(t => t.role === 'talk');
        if (said.length >= CAPS.TALK) return true;
        const last = {};
        said.forEach(t => { last[t.by] = t; });
        const ids = Object.keys(last);
        return ids.length >= 2 && ids.every(k => last[k].ready);
    }
    // o.solo＝只排一格值班：沒人可以討論，跳過討論期直接寫企劃書（企劃書標「沒討論過」）
    // 🧾 收尾（10-29 定：討論 → 支線 BRANCH 寫出來 → 收尾階段）：企劃書挑完毛病後，把愛麗絲當場建世界會生的東西
    //   一件一件做出來——世界檔案、（第二位值班的人對著企劃挑世界檔案的毛病）、同行旅人、成就、狀態欄、結束畫面、劇情主題。
    //   世界門＝使用者當下許願當場生；SN＝一階段一階段做、有人審。兩條要各自完整才比得出哪條好，所以不能做一半丟給愛麗絲生。
    //   一件一通（大件塞同一通會被思考吃光），同一班做完一件接著做下一件；做完才進「等妳看」，交給愛麗絲直接開門。
    //   旅人不在收尾做：旅人是愛麗絲每次隨機召集的，收尾只寫「旅人提示」（什麼類型的人適合，跟狀態欄同一通），愛麗絲召集時照這個找（10-29）。
    //   d.built＝做好的 {world, worldBy, art, achv, vars, travHint, panel, theme}；d.finChecked＝世界檔案挑過了；d.finSkip＝連兩班做不成、跳過的
    //   🎞 宣傳片（11-06 加：交給 SN 值班的人寫、挑 BGM、生圖片素材；阿洛值班時他自己能生圖）：
    //   pv＝值班的人寫四句旁白、每句一個畫面描述、從那個世界題材的 BGM 清單挑配樂；pvart＝畫那四個畫面
    //   （阿洛值班他用自己的畫圖工具畫；別人值班、或他沒畫成的格，奧瑞亞照描述自己畫）。劇情手機搜這個世界時播（OS_WORLDGATE.pvOf）
    const FIN = ['world', 'wcheck', 'achv', 'vars', 'panel', 'theme', 'pv', 'pvart'];
    const FIN_NAME = { world: '世界檔案', wcheck: '挑世界檔案的毛病', achv: '成就', vars: '狀態欄和旅人提示', panel: '結束畫面', theme: '劇情主題', pv: '宣傳片', pvart: '宣傳片的畫面' };
    // 下一件做哪個；null＝做完了（whoId＝這班的人：世界檔案是他寫的，挑毛病要等另一位，這班先不收）
    function finStep(d, kit, solo, whoId) {
        const B = d.built || {}, sk = d.finSkip || {};
        if (!B.world) return sk.world ? null : 'world';
        if (!d.finChecked && !sk.wcheck && !solo) return (whoId && B.worldBy === whoId) ? null : 'wcheck';
        for (const s of ['achv', 'vars', 'panel', 'theme']) {
            if (B[s] != null || sk[s]) continue;
            if ((s === 'panel' && !kit.panel) || (s === 'theme' && !kit.theme)) continue;   // 沒有風格庫或主題說明書：這兩樣不做
            return s;
        }
        // 🎞 宣傳片：先寫（旁白、畫面描述、配樂），寫好了才畫畫面；世界門太舊沒借這組工具就不做
        if (!kit.pv) return null;
        if (B.pv == null && !sk.pv) return 'pv';
        if (B.pv && B.pvart == null && !sk.pvart) return 'pvart';
        return null;
    }
    // 📌 這個月的主題（12-20）：去處以前在孵化那一刻才問，可是點子早在湊的時候就配好書了，問得太晚。
    //   改成使用者先挑一兩個世界，剪素材、湊點子、孵化都只做這幾個；沒挑＝不限（跟以前一樣）。
    //   一格＝{ book: 書名 }（世界門書架上的一本）或 { fresh: true }（開一個新世界）。存在白板 b.themes。
    const THEME_MAX = 2;
    function _zk(v) { const Z = _g('OS_ZH'); return (Z && Z.key) ? Z.key(v) : _one(v).replace(/\s/g, ''); }
    function normThemes(list) {
        const out = [];
        (Array.isArray(list) ? list : []).forEach(t => {
            if (!t || out.length >= THEME_MAX) return;
            if (t.fresh) { if (!out.some(x => x.fresh)) out.push({ fresh: true }); return; }
            const name = _cut(t.book, LEN.BOOK_NAME);
            if (name && !out.some(x => x.book && _zk(x.book) === _zk(name))) out.push({ book: name });
        });
        return out;
    }
    function setThemes(b, list) { b.themes = normThemes(list); return { ok: true, board: b }; }
    // 照主題收窄書單。on＝主題有在管；fresh＝這個月可不可以開新書。
    //   主題裡的書都不在書架上了、又沒挑新世界 → 當作沒挑（不然值班的人什麼都做不了）
    function themeScope(b, books) {
        const all = (books || []).filter(x => x && x.name), th = normThemes(b && b.themes);
        if (!th.length) return { on: false, books: all, fresh: true };
        const names = th.filter(t => t.book).map(t => _zk(t.book));
        const hit = all.filter(x => names.indexOf(_zk(x.name)) >= 0), fresh = th.some(t => t.fresh);
        if (!hit.length && !fresh) return { on: false, books: all, fresh: true };
        return { on: true, books: hit, fresh };
    }
    // 🎲 湊點子的骰子（12-17）：以前把素材整串丟給模型自己挑，挑出來的常是同一類素材、同一本書。
    //   改成程式先骰幾組「兩張不同來源的素材＋一本書」，模型每組想一個人、只留最具體的那個當核心人物。
    //   骰子只管變化（來源錯開、少用的書多給機會），好不好交給模型那關比。rand 可以換掉（測試用）
    const COMBO_N = 3;
    function _origin(m) { return m.by === 'rae' ? 'rae' : m.news ? 'news:' + m.news : 'own:' + (m.by || ''); }
    function _originKind(m) { return m.by === 'rae' ? 'rae' : m.news ? 'news' : 'own'; }
    function _pickW(items, w, rand) {
        const sum = w.reduce((a, x) => a + x, 0);
        if (!(sum > 0)) return -1;
        let r = rand() * sum;
        for (let i = 0; i < items.length; i++) { r -= w[i]; if (r < 0) return i; }
        return items.length - 1;
    }
    // 最近交出去的幾份裡，這本書被用過幾次（角色卡、新地方記 book，新書本身就是那本）
    function _bookUse(world, name) {
        return (world || []).slice(0, 8).filter(w => w && ((w.book && w.book.name === name) || (w.dest === 'book' && w.title === name))).length;
    }
    //   opt.fresh（12-20）：這個月的主題裡有「開一個新世界」→ 書單多一個不配書的位子，骰到的那組標 fresh
    function rollCombos(mats, books, world, rand, opt) {
        rand = rand || Math.random;
        const out = [];
        if (!mats || mats.length < 2) return out;
        const pairs = [], pw = [];
        for (let i = 0; i < mats.length; i++) for (let j = i + 1; j < mats.length; j++) {
            const a = mats[i], c = mats[j];
            let w = (a.by === 'rae' ? 3 : 1) * (c.by === 'rae' ? 3 : 1);
            if (_origin(a) === _origin(c)) w *= 0.15;           // 同一封信、同一個人自己的經歷：盡量不配一組
            else if (_originKind(a) !== _originKind(c)) w *= 2; // 信配自己的經歷、她丟的配信：更容易碰出新東西
            pairs.push([i + 1, j + 1]); pw.push(w);
        }
        const bs = (books || []).filter(x => x && x.name);
        const bw = bs.map(x => 1 / (1 + _bookUse(world, x.name)));
        if (opt && opt.fresh) { bs.push({ fresh: true }); bw.push(1); }
        for (let k = 0; k < COMBO_N && k < pairs.length; k++) {
            const n = _pickW(pairs, pw, rand);
            if (n < 0) break;
            const pr = pairs[n];
            pw[n] = 0;
            pairs.forEach((q, i) => { if (q[0] === pr[0] || q[0] === pr[1] || q[1] === pr[0] || q[1] === pr[1]) pw[i] *= 0.3; });   // 同一張別每組都出現
            const c = { mats: pr.slice() };
            if (bs.length) {
                const m = _pickW(bs, bw, rand);
                if (m >= 0) { if (bs[m].fresh) c.fresh = true; else c.book = bs[m].name; bw[m] *= 0.5; }
            }
            out.push(c);
        }
        return out;
    }
    // 核心人物（12-17）：湊點子那班挑出來的那個人，往下孵化、討論、寫、挑毛病都圍著他
    function _coreLine(c) {
        if (!c || !c.name) return '';
        return '「' + c.name + '」' + [c.want ? '嘴上想要：' + c.want : '', c.need ? '真正缺的：' + c.need : '', c.fear ? '怕：' + c.fear : '', c.day ? '出事前平常的一天：' + c.day : ''].filter(Boolean).join('；');
    }
    function _coreText(i, dest) {
        const c = i && i.core;
        if (!c || !c.name) return '';
        const head = '這個點子的核心人物（這件事的主角）：' + _coreLine(c) + '。';
        if (dest === 'book') return head + '新書寫的是世界的底，他先不寫進書，等書開了再住進來；書裡要有他住得下、他那件事發生得了的地方。';
        if (dest === 'place') return head + '新地方寫的是地方本身，他先不寫成主角；但這一區要是他住得下、他那件事發生得了的地方。';
        return head + '這件事圍著他轉：其他人跟他牽在一起才寫進來。上面那幾樣是想他的起點，不要照抄成一張表。';
    }
    function pickJob(b, who, o) {
        const id = who && who.id;
        const d = b.drafts.find(x => x.state === 'check' && !(x.writer && x.writer.id === id));
        if (d) return d.dest ? { kind: 'check', draftId: d.id, dest: d.dest } : { kind: 'check', draftId: d.id };
        // 🧾 收尾：見 FIN。kit＝世界門借的說明書（OS_WORLDGATE.snKit）；世界門還沒載好就先做別的，這份留著下一班再收
        const f = b.drafts.find(x => x.state === 'finish');
        if (f && o && o.kit) {
            const step = finStep(f, o.kit, !!o.solo, id);
            if (step) {
                const B = f.built || {};
                return { kind: 'fin_' + step, draftId: f.id, dest: f.dest, seed: f.seed, art: B.art || null, world: B.world || null };
            }
        }
        const h = b.ideas.find(x => x.state === 'hatching');
        if (h && h.dest) return (!h.talkDone && !(o && o.solo)) ? { kind: 'talk', ideaId: h.id, dest: h.dest } : { kind: 'plan', ideaId: h.id, dest: h.dest };
        if (h) return { kind: 'write', ideaId: h.id };
        // 🥚 孵化交給主幹（staff.autoHatch）：有野生點子、沒在孵的、等妳看的沒滿 → 這班挑一個開工（交去哪也自己定）
        //   連兩班挑不成的那批點子標 autoSkip，留給她自己孵
        //   12-20：使用者按了孵化的（picked）、她下的角色單（order）先做，一次一個；去處照舊由這班的人定，不再問她
        const pk = canHatch(b) ? b.ideas.find(x => x.state === 'wild' && x.picked) : null;
        if (pk) return Object.assign({ kind: 'hatch', ideaIds: [pk.id], picked: true }, pk.order ? { order: true } : {});
        if (o && o.autoHatch && canHatch(b)) {
            const pool = b.ideas.filter(x => x.state === 'wild' && !x.autoSkip);
            if (pool.length) return { kind: 'hatch', ideaIds: pool.map(x => x.id) };
        }
        const wild = b.ideas.filter(x => x.state === 'wild').length;
        if (b.materials.length >= CAPS.COMBINE_AT && wild < CAPS.IDEAS) {
            const order = b.materials.filter(m => m.by === 'rae').concat(b.materials.filter(m => m.by !== 'rae'));
            return { kind: 'combine', matIds: order.slice(0, CAPS.COMBINE_SHOW).map(m => m.id) };
        }
        if (b.materials.length < CAPS.MATS) return { kind: 'clip' };
        return { kind: 'idle' };
    }

    // 讀回覆：英文標籤；屬性的引號半形全形「」都收；<think> 那段先拿掉；包在 ``` 裡也照讀
    // 引號要成對：用哪一種開頭就找同一種的結尾（值裡面可以有「」或撇號：name="「黑潮」幫"、why="it's odd"）
    const _CLOSE = { '"': '"', '“': '”', '”': '”', "'": "'", '「': '」', '『': '』' };
    function _attr(s, name) {
        s = String(s || '');
        const m = s.match(new RegExp(name + '\\s*=\\s*(["“”\'「『])', 'i'));
        if (!m) return '';
        const start = m.index + m[0].length;
        const end = s.indexOf(_CLOSE[m[1]], start);
        return (end < 0 ? s.slice(start) : s.slice(start, end)).trim();
    }
    // 素材編號：全形數字、「素材1、素材3」這種寫法都收
    function _nums(s) {
        const t = String(s || '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
        return (t.match(/\d+/g) || []).map(Number);
    }
    // 有開頭沒結尾（回覆太長被切掉）：從開頭拿到最後
    function _tagOrCut(text, name) {
        const x = _tag(text, name);
        if (x) return x;
        const m = String(text || '').match(new RegExp('<' + name + '\\b([^>]*)>([\\s\\S]*)$', 'i'));
        return m ? { attrs: m[1], body: m[2], cut: true } : null;
    }
    function _tag(text, name) {
        const m = String(text || '').match(new RegExp('<' + name + '\\b([^>]*)>([\\s\\S]*?)</' + name + '>', 'i'));
        return m ? { attrs: m[1], body: m[2].trim() } : null;
    }
    function _all(text, name) {
        const out = [], re = new RegExp('<' + name + '\\b([^>]*)>([\\s\\S]*?)</' + name + '>', 'gi');
        let m;
        while ((m = re.exec(String(text || '')))) out.push({ attrs: m[1], body: m[2].trim() });
        return out;
    }
    function _entry(x) {
        const kind = _attr(x.attrs, 'kind').toLowerCase();
        const name = _cut(_attr(x.attrs, 'name'), LEN.NAME);
        const content = _cutBlock(_plain(x.body), LEN.ENTRY);
        if (!KINDS[kind] || !name || !content) return null;   // 清單外的種類（寫死的事件之類）不收
        const keys = _keys(_attr(x.attrs, 'keys'));
        // 🚨 沒關鍵字＝寫進世界書會變常駐（每輪都送，祕密就漏了）：一律用標題當關鍵字
        return { kind, name, keys: keys.length ? keys : [name], content };
    }
    // 企劃書的幾段（寫企劃書、挑毛病共用）。種子那格模型常寫成 <seed …/>，有沒有結尾都收
    function _seedOf(text) {
        const m = String(text || '').match(/<seed\b([^>]*?)\/?>/i);
        if (!m) return null;
        const s = {};
        Object.keys(SEED_LEN).forEach(k => { s[k] = _cutNice(_attr(m[1], k), SEED_LEN[k]); });
        return s;
    }
    // old＝挑毛病時改了名字，寫原本的名字（合併時照它找）；寫企劃書時沒有這格
    function _old(x, o) { const v = _cut(_attr(x.attrs, 'old'), LEN.NAME); if (v) o.old = v; return o; }
    function _people(text) {
        return _all(text, 'person').map(x => _old(x, { name: _cut(_attr(x.attrs, 'name'), LEN.NAME), content: _cutBlock(_plain(x.body), LEN.PERSON) })).filter(p => p.name && p.content);
    }
    // 🌳 岔路接在哪個岔路後面（after）、結局從哪幾個岔路走到（from）：世界裡章末那張岔路樹照這兩格畫線（10-29 起，BRANCH 那種）。
    //   寫名字，好幾個用、隔開；一開始就碰得到寫「開頭」＝[]。沒寫這格＝不放這個欄位（挑毛病的人改那段時沒帶，合併時留原本的）
    function _links(attrs, name) {
        if (!new RegExp('\\b' + name + '\\s*=', 'i').test(String(attrs || ''))) return null;
        return Array.from(new Set(String(_attr(attrs, name)).split(/[、,，\/／;；]+/).map(s => _cut(s.replace(/[「」『』]/g, ''), LEN.NAME))
            .filter(s => s && !/^(開頭|一開始|起點|無|沒有|none|start)$/i.test(s))));
    }
    function _withLink(x, o, name) { const l = _links(x.attrs, name); if (l) o[name] = l; return o; }
    function _nodes(text) {
        return _all(text, 'node').map(x => _old(x, _withLink(x, { name: _cut(_attr(x.attrs, 'name'), LEN.NAME), when: _cutNice(_attr(x.attrs, 'when'), LEN.WHEN), content: _cutBlock(_plain(x.body), LEN.NODE) }, 'after'))).filter(n => n.name && n.content);
    }
    function _endings(text) {
        return _all(text, 'ending').map(x => {
            let k = _attr(x.attrs, 'kind').toLowerCase();
            if (k === 'twist') k = 'surprise';
            return _old(x, _withLink(x, { name: _cut(_attr(x.attrs, 'name'), LEN.NAME), kind: ENDING_KINDS[k] ? k : '', content: _cutBlock(_plain(x.body), LEN.ENDING) }, 'from'));
        }).filter(e => e.name && e.content);
    }
    // 同行旅人：陪她從奧瑞亞進去的人（愛麗絲召集旅人時照這欄）。舊企劃沒有這欄，不算缺
    function _travelers(text) {
        return _all(text, 'traveler').map(x => _old(x, { name: _cut(_attr(x.attrs, 'name'), LEN.NAME), content: _cutBlock(_plain(x.body), LEN.TRAVELER) })).filter(t => t.name && t.content);
    }
    function _secret(text) { const x = _tag(text, 'secret'); return x ? _cutBlock(_plain(x.body), LEN.SECRET) : ''; }
    // 挑世界檔案的毛病：<section n="三">改好的整節</section> 換掉世界檔案那一節的內文（標題行留著）；認不到那節標題就不動
    function _fixSections(text, secs) {
        let t = String(text || ''), n = 0;
        const NUM = '一二三四五六七八九十';
        (secs || []).forEach(s => {
            const head = new RegExp('(^|\\n)(#+\\s*' + s.n + '[、.][^\\n]*\\n)');
            const m = t.match(head);
            if (!m) return;
            const start = m.index + m[0].length;
            const rest = t.slice(start);
            const nx = rest.search(new RegExp('\\n#+\\s*[' + NUM + ']+[、.]'));
            const end = nx < 0 ? t.length : start + nx;
            const body = s.body.replace(/^#+\s*[一二三四五六七八九十]+[、.][^\n]*\n/, '');   // 他連標題也寫了：剝掉，用原本那行
            t = t.slice(0, start) + body + t.slice(end);
            n++;
        });
        return { text: t, n };
    }
    // 🧾 收尾補的狀態欄：一格＝世界門那邊一個 AVS 變數 {name,type,defaultValue,desc}。
    //   每個視差世界本來就有的那幾格（視差預設：所在世界、本趟目標、貨幣、角色狀態）不收，不然同名兩格打架。
    //   object 的初值寫成「項目: 值；項目: 值」，這裡換成 AVS 讀得懂的一行一項（不包變數名那層＝實際初值，不是每人一份的範本）
    const VAR_TAKEN = ['所在世界', '本趟目標', '貨幣', '角色狀態'];
    function _vars(text) {
        const seen = new Set();
        return _all(text, 'var').map(x => {
            const name = _cut(_attr(x.attrs, 'name'), LEN.NAME);
            let type = _attr(x.attrs, 'type').toLowerCase();
            if (type !== 'number' && type !== 'object') type = 'string';
            let def = _cut(_attr(x.attrs, 'default'), LEN.VAR_DEF);
            if (type === 'number') { const n = parseFloat(def); def = isNaN(n) ? '0' : String(n); }
            if (type === 'object') {
                const rows = def.split(/[；;]+/).map(r => r.trim()).filter(Boolean).map(r => r.replace(/\s*[:：]\s*/, ': '));
                def = rows.filter(r => /: /.test(r)).join('\n');
                if (!def) type = 'string';
            }
            return { name, type, defaultValue: def, desc: _cutBlock(_plain(x.body), LEN.VAR) };
        }).filter(v => v.name && v.desc && VAR_TAKEN.indexOf(v.name) < 0 && !seen.has(v.name) && seen.add(v.name)).slice(0, CAPS.VARS);
    }
    function _player(text) { const x = _tag(text, 'player'); return x ? _cutBlock(_plain(x.body), LEN.PLAYER) : ''; }
    // ctx.kit＝收尾那幾件要的世界門讀法（別的班不用帶）
    // 🗺 新地方：書裡已經有的地方名（簡繁、空白不計）認回書上那個寫法；認不出＝''
    function _matchPlace(v, ctx) {
        const Z = _g('OS_ZH'), zk = x => (Z && Z.key) ? Z.key(x) : _one(x).replace(/\s/g, '');
        const k = zk(v);
        return k ? ((ctx && ctx.book && ctx.book.places) || []).find(p => zk(p) === k) || '' : '';
    }
    // <place name near way> 裡面 <front> <line> <body>；名字不能跟書裡已經有的地方撞，near 要是書裡已經有的地方
    function _placeOf(x, ctx) {
        const name = _cut(_attr(x.attrs, 'name'), LEN.PLACE_NAME).replace(/[、:：()（）]/g, '');
        const front = _tag(x.body, 'front'), ln = _tag(x.body, 'line'), bd = _tag(x.body, 'body');
        const way = _cut(_plain(_attr(x.attrs, 'way')), LEN.WAY);
        if (!name || !front || !front.body || !ln || !bd || !way) return { why: '新地方缺名字、方向、一句話、內容或怎麼走過去' };
        const places = (ctx && ctx.book && ctx.book.places) || [];
        if (places.length && _matchPlace(name, ctx)) return { why: '新地方的名字跟書裡已經有的地方撞了' };
        const near = places.length ? _matchPlace(_attr(x.attrs, 'near'), ctx) : _cut(_attr(x.attrs, 'near'), LEN.PLACE_NAME);
        if (!near) return { why: '新地方沒寫從書裡哪個地方過去（要照書裡的名字）' };
        return { v: { title: name, front: _cutBlock(_plain(front.body), LEN.FRONT), line: _cut(_plain(ln.body), LEN.PLACE_LINE),
            body: _cutBlock(_plain(bd.body), LEN.PLACE_BODY), near, way } };
    }
    // 📖 新書：世界門照「## 地方」那節認地方（「- 名字(降生地):說明」一行一個）、照「## 路」畫路；少了就開不成書
    function _bookSec(body, head) {
        const m = String(body || '').match(new RegExp('^##\\s*' + head + '[^\\n]*\\n([\\s\\S]*?)(?=\\n##\\s|(?![\\s\\S]))', 'm'));
        return m ? m[1] : '';
    }
    function _bookLack(body) {
        const places = _bookSec(body, '地方').split('\n').filter(l => /^\s*[-–—•・]\s*[^:：\n]+[:：]/.test(l));
        if (places.length < 2) return '新書的「## 地方」少於兩個地方（一行一個：- 名字:說明）';
        if (!places.some(l => /降生/.test(l))) return '新書沒標哪個地方是降生地';
        if (!/(?:→|->)/.test(_bookSec(body, '路'))) return '新書缺「## 路」（一行一條：- 甲→乙:怎麼走）';
        return '';
    }
    // 挑毛病交回來的整節換掉（同名的節）；書裡沒有的節接在最後
    function _fixBookSections(body, secs) {
        let out = String(body || '');
        secs.forEach(v => {
            const re = new RegExp('(^##\\s*' + v.head.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^\\n]*\\n)([\\s\\S]*?)(?=\\n##\\s|(?![\\s\\S]))', 'm');
            out = re.test(out) ? out.replace(re, (m0, h) => h + v.body) : out + '\n\n## ' + v.head + '\n' + v.body;
        });
        return out;
    }
    function parseReply(text, job, ctx) {
        const t = String(text || '').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');
        const s = _tag(t, 'say');
        const say = s ? _cut(_plain(s.body), LEN.SAY) : '';
        const no = why => ({ ok: false, why });
        const kind = job && job.kind;
        if (kind === 'clip') {
            // 外面寄來的信：mail＝第幾封（ctx.news 的順序），記成那封的 id；source 裡有網址就另外當連結
            const news = (ctx && ctx.news) || [];
            const mats = _all(t, 'material').map(x => {
                const n = (_nums(_attr(x.attrs, 'mail'))[0]) || 0;
                const mail = n >= 1 && n <= news.length ? news[n - 1] : null;
                const src = _attr(x.attrs, 'source');
                const url = (src.match(/https?:\/\/[^\s<>"'）)」]+/i) || [])[0] || '';
                const m = { text: _cutNice(_plain(x.body), LEN.CARD), why: _cut(_attr(x.attrs, 'why'), LEN.WHY), source: _cutNice(src.replace(url, '').replace(/[\s:：｜|,，、-]+$/, '').trim() || (mail ? '外面寄來的素材' : ''), LEN.SRC) };
                if (mail) m.news = mail.id;
                const link = safeLink(url);
                if (link) m.link = link;
                return m;
            }).filter(m => m.text).slice(0, CAPS.CLIP_MAX);
            return mats.length ? { ok: true, materials: mats, say } : no('沒剪出素材');
        }
        if (kind === 'combine') {
            const x = _tag(t, 'idea');
            if (!x) return no('沒湊出點子');
            // 10-13 截圖：點子被硬切在 60 字、斷在字中間 → 放寬，超過就切在句子邊上
            const text2 = _cutNice(_plain(x.body), LEN.IDEA);
            const ids = job.matIds || [];
            // 骰到的組：combo＝第幾組（那組的素材、書照骰子的）；沒有就照 from 寫的編號
            const combos = job.combos || [];
            const cn = _nums(_attr(x.attrs, 'combo'))[0];
            const combo = cn >= 1 && cn <= combos.length ? combos[cn - 1] : null;
            const nums = (combo ? combo.mats : _nums(_attr(x.attrs, 'from'))).filter(n => n >= 1 && n <= ids.length);
            const from = Array.from(new Set(nums)).map(n => ids[n - 1]);
            if (!text2) return no('沒湊出點子');
            if (!from.length) return no('點子沒說用了哪幾張素材');
            const idea = { text: text2, keys: _keys(_attr(x.attrs, 'keys')), from };
            const cName = _cut(_attr(x.attrs, 'who'), LEN.NAME);
            if (cName) idea.core = { name: cName, want: _cut(_attr(x.attrs, 'want'), LEN.WHY), need: _cut(_attr(x.attrs, 'need'), LEN.WHY), fear: _cut(_attr(x.attrs, 'fear'), LEN.WHY), day: _cut(_attr(x.attrs, 'day'), LEN.WHY) };
            if (combo && combo.book) idea.aimBook = combo.book;
            if (combo && combo.fresh) idea.aimNew = true;
            return { ok: true, idea, say };
        }
        if (kind === 'write') {
            const x = _tagOrCut(t, 'draft');
            if (!x) return no('沒寫出稿');
            const title = _cut(_attr(x.attrs, 'title'), LEN.TITLE);
            const front = _tag(x.body, 'front');
            const entries = _all(x.body, 'entry').map(_entry).filter(Boolean).slice(0, CAPS.ENTRIES);
            const note = _tag(x.body, 'note');
            if (!title || !front || !front.body || !entries.length) return no(x.cut ? '稿寫到一半被切掉了（回覆太長）' : '稿缺標題、方向或條目');
            return { ok: true, draft: { title, front: _cutBlock(_plain(front.body), LEN.FRONT), entries, note: note ? _cut(_plain(note.body), LEN.NOTE) : '' }, say };
        }
        if (kind === 'hatch') {
            const x = _tag(t, 'hatch');
            if (!x) {   // 哪本書都放不進：這批先擱著，留給她自己孵或等有書（不算這班失敗）
                const nh = _tag(t, 'nohatch');
                return nh ? { ok: true, nohatch: _cut(_plain(nh.body), LEN.NOTE) || '哪本書都放不進', say } : no(job.picked ? '沒說要交去哪' : '沒挑點子');
            }
            const ids = job.ideaIds || [];
            const n = _nums(_attr(x.attrs, 'idea'))[0];
            if (!(n >= 1 && n <= ids.length)) return no('挑的點子編號不在清單上');
            const dest = String(_attr(x.attrs, 'dest') || '').trim().toLowerCase();
            const hs = _hatchScope(job, ctx);
            if (hs.dests.indexOf(dest) < 0) return no('交去哪沒寫成 ' + hs.dests.join('、') + ' 其中一個');
            const why = _cut(_plain(x.body), LEN.NOTE);
            const zk = _zk;
            const bn = zk(_attr(x.attrs, 'book')), pn = zk(_attr(x.attrs, 'place'));
            const bk = hs.books.find(v => zk(v.name) === bn) || null;
            if (dest === 'book') return { ok: true, hatch: { ideaId: ids[n - 1], dest, why }, say };
            if (dest === 'place') {
                if (!bk) return no('新地方挑的書對不上');
                return { ok: true, hatch: { ideaId: ids[n - 1], dest, where: { uid: bk.uid, name: bk.name }, why }, say };
            }
            const place = bk ? (bk.places || []).find(v => zk(v) === pn) : '';
            if (!bk || !place) return no('角色卡挑的書或地方對不上');
            return { ok: true, hatch: { ideaId: ids[n - 1], dest, where: { uid: bk.uid, name: bk.name, place }, why }, say };
        }
        if (kind === 'talk' && job.guest) {   // 小助手可以不接
            const ps = _tag(t, 'pass');
            if (ps && !_tag(t, 'talk')) return { ok: true, pass: _cut(_plain(ps.body), LEN.NOTE) || '不接', say };
        }
        if (kind === 'talk') {
            const x = _tagOrCut(t, 'talk');
            const body = x ? _cutBlock(_plain(x.body), LEN.TALK) : '';
            if (!body) return no('沒講出東西');
            return { ok: true, talk: { text: body, ready: /^(yes|y|是|好|可以)$/i.test(_attr(x.attrs, 'ready')) }, say };   // 一模一樣才算：照抄格式那句「yes 或 no」不能讀成 yes
        }
        if (kind === 'plan' && job.dest === 'book') {
            const x = _tagOrCut(t, 'book');
            if (!x) return no('沒寫出新書');
            const name = _cut(_attr(x.attrs, 'name'), LEN.BOOK_NAME).replace(/[【】]/g, '');
            const front = _tag(x.body, 'front'), ln = _tag(x.body, 'line'), bd = _tag(x.body, 'body'), note = _tag(x.body, 'note');
            const cut = x.cut ? '新書寫到一半被切掉了（回覆太長）' : '';
            if (!name || !front || !front.body || !ln || !bd) return no(cut || '新書缺名字、方向、一句話或內容');
            const body = _cutBlock(_plain(bd.body), LEN.BOOK_BODY);
            const why = _bookLack(body);
            if (why) return no(cut || why);
            return { ok: true, plan: { title: name, front: _cutBlock(_plain(front.body), LEN.FRONT), line: _cut(_plain(ln.body), LEN.PLACE_LINE * 2), body, note: note ? _cut(_plain(note.body), LEN.NOTE) : '' }, say };
        }
        if (kind === 'plan' && job.dest === 'place') {
            const x = _tagOrCut(t, 'place');
            if (!x) return no('沒寫出新地方');
            const pl = _placeOf(x, ctx);
            if (pl.why) return no(x.cut ? '新地方寫到一半被切掉了（回覆太長）' : pl.why);
            const note = _tag(x.body, 'note');
            return { ok: true, plan: Object.assign(pl.v, { note: note ? _cut(_plain(note.body), LEN.NOTE) : '' }), say };
        }
        if (kind === 'plan' && job.dest === 'card') {
            const x = _tagOrCut(t, 'card');
            if (!x) return no('沒寫出角色卡');
            const title = _cut(_attr(x.attrs, 'title'), LEN.TITLE);
            const front = _tag(x.body, 'front');
            const people = _people(x.body).slice(0, CARD_CAPS.PEOPLE), nodes = _nodes(x.body).slice(0, CARD_CAPS.NODES), endings = _endings(x.body).slice(0, CARD_CAPS.ENDINGS);
            const note = _tag(x.body, 'note');
            const cut = x.cut ? '角色卡寫到一半被切掉了（回覆太長）' : '';
            if (!title || !front || !front.body) return no(cut || '角色卡缺名字或方向');
            if (!people.length || nodes.length < CARD_CAPS.MIN_NODES || endings.length < CAPS.MIN_ENDINGS) return no(cut || '角色卡的人、岔路或結局太少');
            return { ok: true, plan: { title, front: _cutBlock(_plain(front.body), LEN.FRONT), people, nodes, endings, secret: _secret(x.body), note: note ? _cut(_plain(note.body), LEN.NOTE) : '' }, say };
        }
        if (kind === 'plan') {
            const x = _tagOrCut(t, 'plan');
            if (!x) return no('沒寫出企劃書');
            const title = _cut(_attr(x.attrs, 'title'), LEN.TITLE);
            const front = _tag(x.body, 'front');
            const seed = _seedOf(x.body);
            const people = _people(x.body).slice(0, CAPS.PEOPLE), nodes = _nodes(x.body).slice(0, CAPS.NODES), endings = _endings(x.body).slice(0, CAPS.ENDINGS);
            const note = _tag(x.body, 'note');
            const cut = x.cut ? '企劃書寫到一半被切掉了（回覆太長）' : '';
            if (!title || !front || !front.body || !seed || !seed.name || !seed.concept) return no(cut || '企劃書缺名字、方向或世界種子');
            if (!people.length || nodes.length < CAPS.MIN_NODES || endings.length < CAPS.MIN_ENDINGS) return no(cut || '企劃書的人物、岔路或結局太少');
            return { ok: true, plan: { title, front: _cutBlock(_plain(front.body), LEN.FRONT), seed, player: _player(x.body), people, travelers: _travelers(x.body).slice(0, CAPS.TRAVELERS), nodes, endings, secret: _secret(x.body), note: note ? _cut(_plain(note.body), LEN.NOTE) : '' }, say };
        }
        // 收尾那幾件：世界門借的那幾份照世界門的讀法讀（kit），狀態欄和挑世界檔案的毛病是白板自己的格式
        if (/^fin_/.test(kind || '')) {
            const step = kind.slice(4);
            if (step === 'vars') {
                const x = _tagOrCut(t, 'vars');
                const vars = x ? _vars(x.body) : [];
                if (!vars.length) return no(x && x.cut ? '狀態欄寫到一半被切掉了（回覆太長）' : '狀態欄一格都沒寫');
                const note = x && _tag(x.body, 'note'), hint = x && _tag(x.body, 'hint');
                return { ok: true, fin: { value: vars, styles: win.OS_AVS.furnacePresets.split(t).styles, hint: hint ? _cutBlock(_plain(hint.body), LEN.HINT) : '', note: note ? _cut(_plain(note.body), LEN.NOTE) : '' }, say };
            }
            if (step === 'pv') {
                const x = _tagOrCut(t, 'pv');
                if (!x) return no('沒寫出宣傳片');
                const shots = _all(x.body, 'shot').map(s => ({ text: _cut(_plain(s.body), 40), img: _cut(String(_attr(s.attrs, 'img') || '').trim(), 400) }))
                    .filter(s => s.text && s.img).slice(0, 4);
                if (shots.length < 2) return no(x.cut ? '宣傳片寫到一半被切掉了（回覆太長）' : '宣傳片的旁白或畫面太少');
                // 配樂只認清單上有的（大小寫不同也算）；清單外的當沒挑，播的時候照舊放現在的歌
                const list = (ctx && ctx.kit && ctx.kit.pv && ctx.kit.pv.bgm) ? ctx.kit.pv.bgm(job.seed || {}) : [];
                let bgm = String(_attr(x.attrs, 'bgm') || '').trim();
                if (bgm && list.indexOf(bgm) < 0) bgm = list.find(b => b.toLowerCase() === bgm.toLowerCase()) || '';
                const note = _tag(x.body, 'note');
                return { ok: true, fin: { value: { shots, bgm }, note: note ? _cut(_plain(note.body), LEN.NOTE) : '' }, say };
            }
            if (step === 'wcheck') {
                const x = _tagOrCut(t, 'review');
                if (!x) return no('沒交挑毛病的結果');
                const world = (job.world && job.world.text) ? job.world : null;
                if (!world) return no('世界檔案不見了');
                // n 寫成阿拉伯數字（3）也認，換成標題上的中文數字
                const _cn = v => { const n = parseInt(String(v).replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)), 10); return (n >= 1 && n <= 10) ? '一二三四五六七八九十'[n - 1] : String(v).replace(/[^一二三四五六七八九十]/g, ''); };
                const secs = _all(x.body, 'section').map(s => ({ n: _cn(_attr(s.attrs, 'n')), body: String(s.body || '').trim() })).filter(s => s.n && s.body);
                const note = _tag(x.body, 'note');
                const fixed = _fixSections(world.text, secs);
                return { ok: true, fin: { world: Object.assign({}, world, { text: fixed.text }), changed: fixed.n, note: note ? _cut(_plain(note.body), LEN.NOTE) : '' }, say };
            }
            const K = ctx && ctx.kit;
            const part = K && K[step];
            if (!part || !part.read) return no('世界門還沒載好，' + (FIN_NAME[step] || '這件') + '先不做');
            const v = step === 'world' ? part.read(t, job.seed || {}) : step === 'panel' ? part.read(t, job.art || {}) : part.read(t);
            if (!v) return no((FIN_NAME[step] || '這件') + '沒寫成' + (step === 'world' ? '（寫到一半被切掉，或少了最後那兩行）' : ''));
            return { ok: true, fin: { value: v, note: '' }, say };
        }
        if (kind === 'check' && job.dest === 'book') {
            const x = _tagOrCut(t, 'review');
            if (!x) return no('沒交挑毛病的結果');
            const note = _tag(x.body, 'note'), ln = _tag(x.body, 'line');
            const secs = _all(x.body, 'section').map(v => ({ head: _cut(_attr(v.attrs, 'name'), 12).replace(/^#+\s*/, ''), body: _cutBlock(_plain(v.body), LEN.BOOK_BODY) })).filter(v => v.head && v.body);
            return { ok: true, review: { line: ln ? _cut(_plain(ln.body), LEN.PLACE_LINE * 2) : '', sections: secs, note: note ? _cut(_plain(note.body), LEN.NOTE) : '' }, say };
        }
        if (kind === 'check' && job.dest === 'place') {
            const x = _tagOrCut(t, 'review');
            if (!x) return no('沒交挑毛病的結果');
            const note = _tag(x.body, 'note'), ln = _tag(x.body, 'line'), bd = _tag(x.body, 'body'), wy = _tag(x.body, 'way');
            const near = wy ? _matchPlace(_attr(wy.attrs, 'near'), ctx) : '';
            return { ok: true, review: { line: ln ? _cut(_plain(ln.body), LEN.PLACE_LINE) : '', body: bd ? _cutBlock(_plain(bd.body), LEN.PLACE_BODY) : '',
                way: (wy && near) ? _cut(_plain(wy.body), LEN.WAY) : '', near, note: note ? _cut(_plain(note.body), LEN.NOTE) : '' }, say };
        }
        if (kind === 'check') {
            const x = _tagOrCut(t, 'review');
            if (!x) return no('沒交挑毛病的結果');
            const note = _tag(x.body, 'note');
            if (job.dest) return { ok: true, review: { seed: _seedOf(x.body), player: _player(x.body), people: _people(x.body), travelers: _travelers(x.body), nodes: _nodes(x.body), endings: _endings(x.body), secret: _secret(x.body), note: note ? _cut(_plain(note.body), LEN.NOTE) : '' }, say };
            return { ok: true, review: { entries: _all(x.body, 'entry').map(_entry).filter(Boolean).slice(0, CAPS.ENTRIES), note: note ? _cut(_plain(note.body), LEN.NOTE) : '' }, say };
        }
        return no('這班沒事做');
    }

    function _who(w) { return { id: w.id, name: w.name, type: w.type }; }
    // 野生點子滿了、又都是主幹不挑的（autoSkip）：從最舊的放進「放棄過」，騰出位子讓他們湊新的（孵化交給主幹後沒人手動孵，不清會卡死）
    function _clearSkipped(b, now) {
        while (b.ideas.filter(i => i.state === 'wild').length >= CAPS.IDEAS) {
            const old = b.ideas.find(i => i.state === 'wild' && i.autoSkip);
            if (!old) break;
            b.ideas = b.ideas.filter(i => i !== old);
            b.dropped.unshift({ title: old.text, at: now });
        }
        b.dropped = b.dropped.slice(0, CAPS.DROPPED);
    }
    function idea0(b, job) { return b.ideas.find(i => i.id === job.ideaId && i.state === 'hatching') || null; }
    function applyResult(b, job, p, who, now, o) {
        o = o || {};
        const fail = why => ({ ok: false, why });
        if (job.kind === 'clip') {
            const room = CAPS.MATS - b.materials.length;
            if (room <= 0) return fail('素材已經滿了');
            const add = p.materials.slice(0, room).map(m => Object.assign({ id: _mkId('m'), by: who.id, byName: who.name, at: now }, m));
            b.materials = b.materials.concat(add);
            // 剪過的信記起來，下一班不再拿出來（同一封這班可以剪好幾張）
            const used = add.map(m => m.news).filter(Boolean);
            if (used.length) b.newsUsed = Array.from(new Set(used.concat(b.newsUsed || []))).slice(0, CAPS.NEWS_USED);
            return { ok: true, board: b, text: '剪了 ' + add.length + ' 張素材' };
        }
        if (job.kind === 'combine') {
            const used = p.idea.from.map(id => b.materials.find(m => m.id === id)).filter(Boolean);
            if (!used.length) return fail('那幾張素材已經不在了');
            if (b.ideas.filter(i => i.state === 'wild').length >= CAPS.IDEAS) return fail('野生點子已經滿了');
            const ids = new Set(used.map(m => m.id));
            b.materials = b.materials.filter(m => !ids.has(m.id));
            const ni = { id: _mkId('i'), text: p.idea.text, keys: p.idea.keys, from: used.map(m => ({ text: m.text, why: m.why, source: m.source, by: m.by })),
                by: who.id, byName: who.name, at: now, state: 'wild', redo: '', prev: null };
            if (p.idea.core) ni.core = p.idea.core;
            if (p.idea.aimBook) ni.aimBook = p.idea.aimBook;
            if (p.idea.aimNew) ni.aimNew = true;
            b.ideas.push(ni);
            return { ok: true, board: b, text: '湊了一個點子：' + p.idea.text + (ni.core ? '（核心人物：' + ni.core.name + '）' : '') };
        }
        if (job.kind === 'write') {
            const idea = b.ideas.find(i => i.id === job.ideaId && i.state === 'hatching');
            if (!idea) return fail('那個點子已經不在了');
            b.ideas = b.ideas.filter(i => i !== idea);
            const d = { id: _mkId('d'), idea: { text: idea.text, keys: idea.keys, from: idea.from, core: idea.core, by: idea.by, byName: idea.byName },
                title: p.draft.title, front: p.draft.front, entries: p.draft.entries, writer: _who(who), checker: null,
                notes: p.draft.note ? [{ by: who.id, name: who.name, role: 'write', text: p.draft.note }] : [],
                state: o.solo ? 'wait' : 'check', unchecked: !!o.solo, peeked: false, at: now };
            b.drafts.push(d);
            return { ok: true, board: b, text: '寫了稿「' + d.title + '」', waitTitle: o.solo ? d.title : '' };
        }
        if (job.kind === 'hatch' && p.nohatch && job.picked) {   // 她點名的那個放不進主題：放回野生、記下原因，不標 autoSkip
            const i = b.ideas.find(x => x.id === (job.ideaIds || [])[0] && x.state === 'wild');
            if (!i) return fail('那個點子已經不在了');
            delete i.picked;
            i.pickNote = p.nohatch;
            return { ok: true, board: b, text: '「' + _cut(i.text, 16) + '」這班沒孵成（' + p.nohatch + '）', pickFail: _cut(i.text, 16) };
        }
        if (job.kind === 'hatch' && p.nohatch) {
            const ids = new Set(job.ideaIds || []);
            b.ideas.forEach(i => { if (ids.has(i.id) && i.state === 'wild') i.autoSkip = true; });
            _clearSkipped(b, now);
            return { ok: true, board: b, text: '這幾個點子都沒挑，先擱著（' + p.nohatch + '）' };
        }
        if (job.kind === 'hatch') {
            const r = hatch(b, p.hatch.ideaId, p.hatch.dest, p.hatch.where);
            if (!r.ok) return fail(r.why);
            const idea = b.ideas.find(i => i.id === p.hatch.ideaId);
            delete idea.picked; delete idea.pickNote;
            idea.hatchBy = { id: who.id, name: who.name };
            if (p.hatch.why) idea.hatchWhy = p.hatch.why;
            const to = p.hatch.dest === 'card' ? '住進「' + p.hatch.where.name + '」的' + p.hatch.where.place
                : p.hatch.dest === 'place' ? '寫成「' + p.hatch.where.name + '」裡新的一區' : p.hatch.dest === 'book' ? '先另開一本新書' : '做成世界門的一個世界';
            return { ok: true, board: b, text: '挑了「' + _cut(idea.text, 16) + '」孵化，' + to };
        }
        if (job.kind === 'talk' && job.guest) {   // 小助手插一段：不算值班那兩位的段數、他說可以也不算數；不接就記下來，這個點子不再找他
            const idea = b.ideas.find(i => i.id === job.ideaId && i.state === 'hatching');
            if (!idea) return fail('那個點子已經不在了');
            if (p.pass) {
                idea.helperPass = Array.from(new Set((idea.helperPass || []).concat([who.id])));
                return { ok: true, board: b, text: '小助手' + who.name + '這段不接（' + p.pass + '）', passed: true };
            }
            idea.talk = (idea.talk || []).concat([{ by: who.id, name: who.name, role: 'guest', text: p.talk.text, at: now }]);
            return { ok: true, board: b, text: '小助手' + who.name + '插了一段' };
        }
        if (job.kind === 'talk') {
            const idea = b.ideas.find(i => i.id === job.ideaId && i.state === 'hatching');
            if (!idea) return fail('那個點子已經不在了');
            idea.talk = (idea.talk || []).concat([{ by: who.id, name: who.name, role: 'talk', text: p.talk.text, ready: !!p.talk.ready, at: now }]);
            idea.talkDone = talkDone(idea.talk);
            return { ok: true, board: b, text: '討論「' + _cut(idea.text, 16) + '」' + (idea.talkDone ? '（討論完了，下一班寫企劃書）' : '') };
        }
        if (job.kind === 'plan' && idea0(b, job) && idea0(b, job).dest === 'book') {
            const idea = idea0(b, job);
            b.ideas = b.ideas.filter(i => i !== idea);
            const talk = idea.talk || [], pl = p.plan;
            const d = { id: _mkId('d'), dest: 'book', idea: { text: idea.text, keys: idea.keys, from: idea.from, core: idea.core, by: idea.by, byName: idea.byName },
                title: pl.title, front: pl.front, line: pl.line, body: pl.body, talk,
                writer: _who(who), checker: null, notes: pl.note ? [{ by: who.id, name: who.name, role: 'write', text: pl.note }] : [],
                state: o.solo ? 'wait' : 'check', unchecked: !!o.solo, untalked: !talk.some(t => t.role === 'talk'), peeked: false, at: now };
            b.drafts.push(d);
            return { ok: true, board: b, text: '寫了新書「' + d.title + '」', waitTitle: o.solo ? d.title : '' };
        }
        if (job.kind === 'plan' && idea0(b, job) && idea0(b, job).dest === 'place') {
            const idea = idea0(b, job);
            b.ideas = b.ideas.filter(i => i !== idea);
            const talk = idea.talk || [], pl = p.plan;
            const d = { id: _mkId('d'), dest: 'place', idea: { text: idea.text, keys: idea.keys, from: idea.from, core: idea.core, by: idea.by, byName: idea.byName },
                title: pl.title, place: pl.title, front: pl.front, line: pl.line, body: pl.body, near: pl.near, way: pl.way, book: idea.book, talk,
                writer: _who(who), checker: null, notes: pl.note ? [{ by: who.id, name: who.name, role: 'write', text: pl.note }] : [],
                state: o.solo ? 'wait' : 'check', unchecked: !!o.solo, untalked: !talk.some(t => t.role === 'talk'), peeked: false, at: now };   // 新地方沒有收尾
            b.drafts.push(d);
            return { ok: true, board: b, text: '寫了新地方「' + d.title + '」', waitTitle: o.solo ? d.title : '' };
        }
        if (job.kind === 'plan') {
            const idea = b.ideas.find(i => i.id === job.ideaId && i.state === 'hatching');
            if (!idea) return fail('那個點子已經不在了');
            b.ideas = b.ideas.filter(i => i !== idea);
            const talk = idea.talk || [];
            const pl = p.plan;
            const card = idea.dest === 'card';
            const d = { id: _mkId('d'), dest: idea.dest || 'gate', idea: { text: idea.text, keys: idea.keys, from: idea.from, core: idea.core, by: idea.by, byName: idea.byName },
                title: pl.title, front: pl.front, seed: pl.seed, player: pl.player || '', people: pl.people, travelers: pl.travelers || [], nodes: pl.nodes, endings: pl.endings, secret: pl.secret, talk,
                writer: _who(who), checker: null, notes: pl.note ? [{ by: who.id, name: who.name, role: 'write', text: pl.note }] : [],
                // 只有一個人值班：跳過挑毛病，直接收尾（收尾做完才等妳看）；角色卡沒有收尾，直接等妳看
                state: o.solo ? (card ? 'wait' : 'finish') : 'check', unchecked: !!o.solo, untalked: !talk.some(t => t.role === 'talk'), peeked: false, at: now };
            if (card) { d.book = idea.book; d.place = idea.place; delete d.seed; delete d.player; delete d.travelers; }
            b.drafts.push(d);
            return { ok: true, board: b, text: (card ? '寫了角色卡「' : '寫了企劃書「') + d.title + '」', waitTitle: (card && o.solo) ? d.title : '' };
        }
        if (job.kind === 'check' && job.dest === 'book') {
            const d = b.drafts.find(x => x.id === job.draftId && x.state === 'check');
            if (!d) return fail('那本新書已經不在了');
            const rv = p.review;
            if (rv.line) d.line = rv.line;
            if (rv.sections && rv.sections.length) {
                const nb = _fixBookSections(d.body, rv.sections);
                if (!_bookLack(nb)) d.body = nb;   // 改壞了（地方、路認不出來）就不收那份改
            }
            d.checker = _who(who);
            if (rv.note) d.notes.push({ by: who.id, name: who.name, role: 'check', text: rv.note });
            d.state = 'wait';
            return { ok: true, board: b, text: '挑完新書「' + d.title + '」的毛病', waitTitle: d.title };
        }
        if (job.kind === 'check' && job.dest === 'place') {
            const d = b.drafts.find(x => x.id === job.draftId && x.state === 'check');
            if (!d) return fail('那份新地方已經不在了');
            const rv = p.review;
            if (rv.line) d.line = rv.line;
            if (rv.body) d.body = rv.body;
            if (rv.way && rv.near) { d.way = rv.way; d.near = rv.near; }
            d.checker = _who(who);
            if (rv.note) d.notes.push({ by: who.id, name: who.name, role: 'check', text: rv.note });
            d.state = 'wait';
            return { ok: true, board: b, text: '挑完新地方「' + d.title + '」的毛病', waitTitle: d.title };
        }
        if (job.kind === 'check' && job.dest) {
            const d = b.drafts.find(x => x.id === job.draftId && x.state === 'check');
            if (!d) return fail('那份企劃書已經不在了');
            const rv = p.review;
            // 同名的換掉；沒有的補上（缺結局就補一個），補的不超過上限
            // link：岔路的 after／結局的 from。改那段時沒帶這格就留原本的；岔路改名的話，別的岔路、結局寫到它的地方跟著改
            const merge = (list, add, cap, link) => add.forEach(x0 => {
                const x = Object.assign({}, x0), key = x.old || x.name;
                delete x.old;
                const i = list.findIndex(y => y.name === key);
                if (link && i >= 0 && !x[link] && list[i][link]) x[link] = list[i][link];
                if (i >= 0) list[i] = x; else if (list.length < cap) list.push(x);
                if (link === 'after' && x0.old && x0.old !== x.name) {
                    const ren = l => l && l.map(n => n === x0.old ? x.name : n);
                    d.nodes.forEach(n => { if (n.after) n.after = ren(n.after); });
                    d.endings.forEach(e => { if (e.from) e.from = ren(e.from); });
                }
            });
            if (!Array.isArray(d.travelers) && d.dest !== 'card') d.travelers = [];   // 加這欄之前寫的企劃書：挑毛病的人可以補上
            const CC = d.dest === 'card' ? CARD_CAPS : CAPS;
            merge(d.people, rv.people, CC.PEOPLE); if (d.dest !== 'card') merge(d.travelers, rv.travelers || [], CAPS.TRAVELERS); merge(d.nodes, rv.nodes, CC.NODES, 'after'); merge(d.endings, rv.endings, CC.ENDINGS, 'from');
            if (rv.secret) d.secret = rv.secret;
            if (rv.player && d.dest !== 'card') d.player = rv.player;
            if (rv.seed && rv.seed.name && rv.seed.concept && d.dest !== 'card') d.seed = rv.seed;
            d.checker = _who(who);
            if (rv.note) d.notes.push({ by: who.id, name: who.name, role: 'check', text: rv.note });
            if (d.dest === 'card') {   // 角色卡沒有收尾：挑完就等妳看
                d.state = 'wait';
                return { ok: true, board: b, text: '挑完角色卡「' + d.title + '」的毛病', waitTitle: d.title };
            }
            d.state = 'finish';   // 挑完毛病還沒完：收尾把世界做出來才等妳看
            return { ok: true, board: b, text: '挑完「' + d.title + '」的毛病，接著收尾' };
        }
        if (/^fin_/.test(job.kind)) {
            const d = b.drafts.find(x => x.id === job.draftId && x.state === 'finish');
            if (!d) return fail('那份企劃書已經不在收尾了');
            const step = job.kind.slice(4), v = p.fin || {};
            const B = d.built = Object.assign({}, d.built || {});
            if (step === 'world') {
                B.world = v.value; B.worldBy = who.id; B.worldByName = who.name;
                if (!B.art && o.kit && o.kit.art) B.art = o.kit.art();   // 結束畫面和主題用同一個風格包，才看得出是同一個世界
            } else if (step === 'wcheck') {
                B.world = v.world; d.finChecked = true; d.finChecker = _who(who);
            } else if (step === 'vars') {
                B.vars = v.value; B.furnaceStyles = v.styles; B.travHint = v.hint || '';
            } else if (step === 'pv') {
                B.pv = Object.assign({}, v.value, { by: who.id, byName: who.name });
            } else B[step] = v.value;
            if (v.note) d.notes.push({ by: who.id, name: who.name, role: step === 'wcheck' ? 'check' : 'finish', text: v.note });
            const what = FIN_NAME[step] + (step === 'wcheck' ? (v.changed ? '（改了 ' + v.changed + ' 節）' : '（沒要改的）') : step === 'world' ? '（' + String(B.world.text || '').length + ' 字）'
                : step === 'pvart' ? '（畫好 ' + (v.value.n || 0) + '／' + (v.value.of || 0) + ' 張' + (v.value.by ? '，' + v.value.by + '畫的' : '') + '）' : '');
            if (o.kit && !finStep(d, o.kit, !!o.solo, null)) {
                d.state = 'wait';
                return { ok: true, board: b, text: '收尾「' + d.title + '」：' + what + '，整份做完了', waitTitle: d.title };
            }
            return { ok: true, board: b, text: '收尾「' + d.title + '」：' + what };
        }
        if (job.kind === 'check') {
            const d = b.drafts.find(x => x.id === job.draftId && x.state === 'check');
            if (!d) return fail('那份稿已經不在了');
            p.review.entries.forEach(e => { const i = d.entries.findIndex(x => x.name === e.name); if (i >= 0) d.entries[i] = e; });
            d.checker = _who(who);
            if (p.review.note) d.notes.push({ by: who.id, name: who.name, role: 'check', text: p.review.note });
            d.state = 'wait';
            return { ok: true, board: b, text: '挑完「' + d.title + '」的毛病', waitTitle: d.title };
        }
        return fail('這班沒事做');
    }

    // 她的動作（純）：改好的白板在 .board，畫面那邊包進 _lockData 寫回去
    // m＝一句話，或 materialFrom 合好的 { text, why, source, link }
    function addMaterial(b, m, now) {
        const o = (m && typeof m === 'object') ? m : { text: m };
        const t = _cut(o.text, LEN.CARD);   // 她打的那格本來就限 80；模型剪的卡在 parseReply 已經好好切過
        if (!t) return { ok: false, why: '先打一句話' };
        if (b.materials.length >= CAPS.MATS) return { ok: false, why: '素材滿 ' + CAPS.MATS + ' 張了，等他們湊成點子再丟' };
        b.materials.push({ id: _mkId('m'), text: t, why: _cut(o.why || '', LEN.MAT), source: o.source || '妳丟的', by: 'rae', byName: '妳', at: now, link: safeLink(o.link) });
        return { ok: true, board: b };
    }

    // ── 丟素材貼連結：YouTube 的先讀歌詞（橋讀字幕）剪成素材卡，讀不到才叫 Gemini 聽；其他連結當出處 ──
    //   10-10：丟音樂其實是想丟歌詞——要的是歌詞，不是讓模型聽聲音。歌的字幕就是歌詞。
    const LINK_MAX = 300;
    function safeLink(s) {
        const t = String(s == null ? '' : s).trim();
        return (t && t.length <= LINK_MAX && /^https?:\/\/[^\s<>"']+$/i.test(t)) ? t : '';
    }
    // 公開的 YouTube 影片（一般、短網址、手機版、YouTube Music、Shorts）→ 正式網址；不是 YouTube 回空字串
    function youTubeUrl(s) {
        const t = safeLink(s);
        const m = t.match(/^https?:\/\/(?:www\.|m\.|music\.)?(?:youtu\.be\/([\w-]+)|youtube\.com\/(?:watch\?(?:[^#]*&)?v=([\w-]+)|(?:shorts|live|embed)\/([\w-]+)))/i);
        const id = m && (m[1] || m[2] || m[3]);
        return id ? 'https://www.youtube.com/watch?v=' + id : '';
    }
    // 連結上的時間（她按分享或複製網址時 YouTube 加的 t=871s；也認 1h2m3s、start=）→ 秒；沒有回 null
    function youTubeStart(s) {
        const m = String(s == null ? '' : s).match(/[?&#](?:t|start)=([0-9hms]+)/i);
        if (!m) return null;
        const v = m[1].toLowerCase();
        const part = k => { const x = v.match(new RegExp('(\\d+)' + k)); return x ? parseInt(x[1], 10) : 0; };
        const n = /^\d+s?$/.test(v) ? parseInt(v, 10) : part('h') * 3600 + part('m') * 60 + part('s');
        return n > 0 ? n : null;
    }
    // 使用者那句寫「第五首」「第 3 首」「第十二首」→ 幾；沒寫回 null。連結沒帶時間時當作停在那首
    //   10-10 實測：貼整張、寫「第五首歌詞好聽」，結果剪了另外三首、那句還貼在那三張上
    const ZH_NUM = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
    function noteSong(note) {
        const m = String(note == null ? '' : note).match(/第\s*([0-9０-９]+|[一二兩三四五六七八九十]+)\s*首/);
        if (!m) return null;
        const v = m[1].replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
        if (/^\d+$/.test(v)) return parseInt(v, 10) || null;
        const i = v.indexOf('十');
        if (i < 0) return v.length === 1 ? ZH_NUM[v] : null;
        if (v.indexOf('十', i + 1) >= 0 || i > 1) return null;
        const tens = i === 0 ? 1 : ZH_NUM[v[0]], rest = v.slice(i + 1);
        const ones = rest ? (rest.length === 1 ? ZH_NUM[rest] : undefined) : 0;
        return (tens && ones !== undefined) ? tens * 10 + ones : null;
    }
    function _mmss(sec) { sec = Math.max(0, Math.floor(sec || 0)); const m = Math.floor(sec / 60), s = sec % 60; return m + ':' + (s < 10 ? '0' : '') + s; }

    // ── 歌詞：橋讀來的章節（歌單每首的開始時間）＋原文字幕 → 要剪的那幾首 ──
    //   連結帶時間＝停在哪首就那首；沒帶＝整張（後面重播的不算）。
    //   字幕稀到不像在唱＝那首沒讀到（多半是別的語言：YouTube 只照影片的語言聽，10-10 實測那張第 5 首韓文歌只剩雜音）→ 叫 Gemini 只聽那首。
    const LYR = { WPM: 25, MIN_WORDS: 30, CHARS: 24000, CLIP: 240, SIG: 8 };   // CHARS：實測一張 10 首英文歌整份約 1.9 萬字
    const CJK = /[\u3040-\u30ff\u3400-\u9fff]/g;   // 日文假名、中日漢字（沒空白分字的那幾種）
    function _lyrClean(t) { return String(t == null ? '' : t).replace(/\[[^\]]*\]/g, ' ').replace(/>>/g, ' ').replace(/\s+/g, ' ').trim(); }
    // 字數：英文、韓文照空白分；中日文一個字算半個（沒空白）。自動字幕把聽不懂的標成 Foreign speech，那不算
    function _lyrWords(t) {
        const s = _lyrClean(t).replace(/\b(?:foreign|speech)\b/gi, ' ');
        const cjk = (s.match(CJK) || []).length;
        return s.replace(CJK, ' ').split(/\s+/).filter(w => /[^.,!?'"“”‘’()\-–—…:;]/.test(w)).length + Math.ceil(cjk / 2);
    }
    function _lyrKeys(lines) {
        const out = [];
        lines.forEach(l => _lyrClean(l[1]).toLowerCase().replace(CJK, c => ' ' + c + ' ').split(/\s+/).forEach(w => {
            w = w.replace(/[.,!?'"“”‘’()\-–—…:;]/g, '');
            if (w && w !== 'foreign' && w !== 'speech') out.push({ t: l[0], w });
        }));
        return out;
    }
    // 歌單後半重播：開頭那幾個字在 after 之後又一模一樣出現的地方
    function _loopAt(lines, after) {
        const ws = _lyrKeys(lines);
        if (ws.length < LYR.SIG * 2) return null;
        const sig = ws.slice(0, LYR.SIG).map(x => x.w).join(' ');
        for (let i = LYR.SIG; i + LYR.SIG <= ws.length; i++) {
            if (ws[i].t < after) continue;
            if (ws.slice(i, i + LYR.SIG).map(x => x.w).join(' ') === sig) return ws[i].t;
        }
        return null;
    }
    function lyricPlan(info, at) {
        if (!info || !info.ok) return null;
        const lines = (Array.isArray(info.lines) ? info.lines : []).filter(l => Array.isArray(l) && isFinite(l[0]) && l[1]);
        const dur = +info.duration || (lines.length ? lines[lines.length - 1][0] + 5 : 0);
        let songs = (Array.isArray(info.chapters) ? info.chapters : []).filter(c => c && isFinite(c.start))
            .map((c, i) => ({ n: i + 1, title: _cut(c.title, LEN.SRC), start: +c.start, end: +c.end || dur }));
        if (!songs.length) songs = [{ n: 0, title: '', start: 0, end: dur }];
        // 最後一首常常一路算到影片結尾（後面是重播）：在重播開始的地方收尾，最長也只跟其他首差不多。
        //   只看有章節的歌單：一首歌的 MV 開頭那句副歌又唱一次很正常，不能當重播切掉；
        //   最後一首開頭一分鐘內對到的也不算（最後一首是第 1 首的另一個版本時，開頭本來就一樣）
        const last = songs[songs.length - 1];
        if (songs.length > 1) {
            const loop = _loopAt(lines, last.start + 60);
            if (loop != null) last.end = Math.min(last.end, loop);
            last.end = Math.min(last.end, last.start + Math.ceil(Math.max(...songs.slice(0, -1).map(s => s.end - s.start)) * 1.3));
        }
        let pick = songs;
        if (at != null) pick = [songs.find(s => at >= s.start && at < s.end) || { n: 0, title: '', start: at, end: at + LYR.CLIP }];
        const out = pick.map(s => {
            const ls = lines.filter(l => l[0] >= s.start && l[0] < s.end);
            const words = _lyrWords(ls.map(l => l[1]).join(' '));
            const sung = words >= LYR.MIN_WORDS && words / Math.max((s.end - s.start) / 60, 0.5) >= LYR.WPM;
            return { n: s.n, title: s.title, start: s.start, end: s.end, lyrics: sung ? _lyrClean(ls.map(l => l[1]).join(' ')) : '' };
        });
        const each = Math.floor(LYR.CHARS / Math.max(1, out.filter(s => s.lyrics).length));   // 很長的（講話的長片）才會被切
        out.forEach(s => { s.lyrics = s.lyrics.slice(0, each); });
        return { title: _cut(info.title, LEN.SRC * 3), channel: _cut(info.channel, LEN.SRC), auto: !!info.capAuto, one: at != null || songs.length === 1, songs: out };
    }
    // 剪出來的卡寫的是哪首（source 寫歌名）→ 那首的開始秒數，卡上的連結直接跳到那首
    function songAt(songs, source) {
        if (songs.length === 1) return songs[0].start;
        const f = s => String(s || '').toLowerCase().replace(/^\s*\d+\s*[.)、]\s*/, '').replace(/[\s〈〉《》「」"'’]/g, '');
        const k = f(source);
        const hit = k && songs.find(s => f(s.title) && (f(s.title).includes(k) || k.includes(f(s.title))));
        return hit ? hit.start : null;
    }
    function lyricsMessages(plan, note, user) {
        const U = user || '她';
        const songs = plan.songs.filter(s => s.lyrics);
        const sys = '你在幫' + U + '的白板剪素材：她丟來一支影片，下面是它的字幕。是歌的話字幕就是歌詞，' + U + '要的就是歌詞——從歌詞剪「之後可能長成故事」的素材卡。\n\n' + RULES +
            '\n卡片不用整段抄歌詞：寫這首歌在講什麼故事、有什麼畫面、什麼情緒，最多帶一兩句最抓人的詞。不是歌的話，寫它在講什麼。\n' + REAL_CASE + '\n' + PLAIN +
            (plan.auto ? '\n字幕是 YouTube 自動聽出來的，會有聽錯的字，照上下文讀。' : '');
        const L = ['影片：' + (plan.title || '（沒標題）') + (plan.channel ? '（' + plan.channel + '）' : ''),
            note ? U + '丟的時候說：「' + note + '」' : U + '丟的時候沒有多說什麼。'];
        songs.forEach(s => L.push('── ' + (s.title || '字幕') + '（' + _mmss(s.start) + ' 起）', s.lyrics));
        L.push(songs.length > 1 ? '挑最有故事的 1～' + CAPS.CLIP_MAX + ' 首（她那句有提到喜歡哪首、哪種的，照她說的挑），一首剪一張；source 寫歌名。' : '剪一張；source 寫' + (songs[0].title ? '歌名' : '影片標題') + '。',
            '格式（每張一行，只交這幾行）：', '<material source="歌名" why="哪裡有意思">用白話講這首在講什麼故事、什麼情緒（一句話，連引的詞在內 ' + LEN.MAT + ' 字以內，可以帶一句最抓人的詞）</material>');
        return [{ role: 'system', content: sys }, { role: 'user', content: L.join('\n') }];
    }
    // 看過影片：一句話用它看到的、哪裡有趣用使用者那句（使用者的口味最準）；沒看：使用者那句就是素材
    //   many＝一次剪了好幾首：使用者那句是講整次的（10-10「第五首歌詞好聽」被貼在另外三首上），每張用它自己的 why
    function materialFrom(o) {
        o = o || {};
        const note = _cut(o.note, LEN.MAT), link = safeLink(o.link), card = o.card;
        // 出處留影片標題（值班的人才知道那是什麼）；它沒寫標題就寫看過影片
        if (card && card.text) return { ok: true, text: _cutNice(card.text, LEN.CARD), why: (o.many ? '' : note) || _cut(card.why, LEN.WHY), source: card.source ? '妳丟的影片：' + _cutNice(card.source, LEN.SRC) : '妳丟的・看過影片', link };
        if (!note) return { ok: false, why: '寫一句妳的感覺再丟' };
        return { ok: true, text: note, why: '', source: '妳丟的', link };
    }
    // 送給 Gemini 的：影片在前、她那句和要交的格式在後（最後一段要是要它做的事）
    //   clip＝只聽那一段（歌單裡的一首）：start／end 秒數掛在 video_url 上，os_api_engine 轉成 Gemini 的 video_metadata
    function watchMessages(link, note, user, clip) {
        const U = user || '她';
        const sys = '你在幫' + U + '的白板剪素材：看她丟來的一支影片，剪成一張「之後可能長成故事」的素材卡。\n\n' + RULES +
            '\n是歌的話，' + U + '要的是歌詞：重點聽歌詞在講什麼（故事、畫面、情緒），不是 MV 畫面；不用整段抄歌詞，最多帶一兩句最抓人的詞。不是歌的話，寫發生了什麼、畫面跟感覺。\n' + REAL_CASE + '\n' + PLAIN;
        const video = { url: link };
        if (clip) { video.start = Math.floor(clip.start); video.end = Math.ceil(clip.end); }
        const txt = [
            note ? U + '丟這支影片的時候說：「' + note + '」' : U + '丟了這支影片，沒有多說什麼。',
            clip ? '只看 ' + _mmss(video.start) + '～' + _mmss(video.end) + ' 這一段' + (clip.title ? '（〈' + clip.title + '〉）' : '') + '。' : '',
            '看完剪一張素材卡：用白話講它是什麼；why 寫哪裡有意思、可能長成什麼；source 寫' + (clip && clip.title ? '歌名' : '影片標題或頻道') + '。',
            '格式（只交這一行）：',
            '<material source="' + (clip && clip.title ? '歌名' : '影片標題或頻道') + '" why="哪裡有意思">用白話講它是什麼（' + LEN.MAT + ' 字以內）</material>',
        ].filter(Boolean).join('\n');
        return [{ role: 'system', content: sys }, { role: 'user', content: [{ type: 'video_url', video_url: video }, { type: 'text', text: txt }] }];
    }
    // 孵化那班可以交去哪（說明和讀回覆共用）：ctx.books 已經照主題收窄過；書要有地方才住得進人。
    //   book（另開新書）只在沒挑主題、主題裡有「開一個新世界」、或一本書都沒有時開；角色單只做成角色卡
    function _hatchScope(job, ctx) {
        const books = ((ctx && ctx.books) || []).filter(x => x && x.name && (x.places || []).length);
        const th = ctx && ctx.theme, order = !!(job && job.order);
        const fresh = !order && (!th || !th.on || !!th.fresh || !books.length);
        return { books, fresh, dests: (books.length ? (order ? ['card'] : ['card', 'place']) : []).concat(fresh ? ['book'] : []) };
    }
    // 使用者按孵化（12-20）：不再問去處。湊的時候骰到「開一個新世界」的直接開新書；
    //   其他的標 picked，下一班的人決定住哪本書的哪裡（pickJob 排在主幹自己挑之前）
    function pickIdea(b, ideaId, now) {
        const i = b.ideas.find(x => x.id === ideaId && x.state === 'wild');
        if (!i) return { ok: false, why: '找不到這個點子' };
        if (!canHatch(b)) return { ok: false, why: '在做的滿 ' + CAPS.WAIT + ' 份了，等做完一份再孵' };
        if (i.aimNew && !i.forBook) return hatch(b, ideaId, 'book');
        i.picked = now;
        delete i.pickNote; delete i.autoSkip;
        return { ok: true, board: b, queued: true };
    }
    function unpickIdea(b, ideaId) {
        const i = b.ideas.find(x => x.id === ideaId && x.state === 'wild' && x.picked);
        if (!i) return { ok: false, why: '這個點子已經開工了' };
        delete i.picked;
        return { ok: true, board: b };
    }
    // 🧾 角色單（12-20）：角色不當主題，使用者另外下單——寫要什麼樣的人、挑他住哪個世界；住哪個地方由接單那班的人定。
    //   存成一個點了名的野生點子（order），之後討論、寫、挑毛病照角色卡那條走
    const ORDER_MAX = 3;
    function addOrder(b, o, now) {
        const text = _cutNice(o && o.text, LEN.IDEA), bk = o && o.book;
        if (!text) return { ok: false, why: '先寫要什麼樣的角色' };
        if (!(bk && bk.uid != null && bk.name)) return { ok: false, why: '要挑他住哪個世界' };
        if (b.ideas.filter(i => i.order && i.state === 'wild').length >= ORDER_MAX) return { ok: false, why: '角色單排了 ' + ORDER_MAX + ' 張，等做掉一張再下' };
        b.ideas.push({ id: _mkId('i'), text, keys: [], from: [], by: 'rae', byName: '妳', at: now, state: 'wild', redo: '', prev: null,
            order: true, orderBook: { uid: bk.uid, name: String(bk.name) }, aimBook: String(bk.name), picked: now });
        return { ok: true, board: b };
    }
    // dest＝企劃要交到哪裡（DESTS）；不帶＝一版的稿（舊測試、舊資料）
    function hatch(b, ideaId, dest, where) {
        const i = b.ideas.find(x => x.id === ideaId && x.state === 'wild');
        if (!i) return { ok: false, why: '找不到這個點子' };
        if (!canHatch(b)) return { ok: false, why: '在做的滿 ' + CAPS.WAIT + ' 份了，等做完一份再孵' };
        if (dest && OPEN_DESTS.indexOf(dest) < 0) return { ok: false, why: (DESTS[dest] || '這個去處') + '之後才開' };
        if (dest === 'card' && !(where && where.uid != null && where.name && where.place)) return { ok: false, why: '角色卡要先挑一本書和一個地方' };
        if (dest === 'place' && !(where && where.uid != null && where.name)) return { ok: false, why: '新地方要先挑一本書' };
        if (i.forBook && dest === 'book') return { ok: false, why: '這個點子已經開過「' + i.forBook + '」了，住進那本書就好' };
        i.state = 'hatching';
        if (dest) { i.dest = dest; i.talk = []; i.talkDone = false; }
        if (dest === 'card') { i.book = { uid: where.uid, name: String(where.name) }; i.place = String(where.place); }
        if (dest === 'place') i.book = { uid: where.uid, name: String(where.name) };
        return { ok: true, board: b };
    }
    // 回爐：一版的稿重寫；企劃書不重新討論，帶著討論記錄跟她的理由直接重寫企劃書
    function redo(b, draftId, reason, now) {
        const d = b.drafts.find(x => x.id === draftId && x.state === 'wait');
        if (!d) return { ok: false, why: '找不到這份稿' };
        b.drafts = b.drafts.filter(x => x !== d);
        const i = { id: _mkId('i'), text: d.idea.text, keys: d.idea.keys, from: d.idea.from, by: d.idea.by, byName: d.idea.byName, at: now,
            state: 'hatching', redo: _cut(reason, LEN.REDO), prev: { title: d.title, front: d.front } };
        if (d.dest) Object.assign(i, { dest: d.dest, talk: d.talk || [], talkDone: true });
        if (d.dest === 'card') Object.assign(i, { book: d.book, place: d.place });
        if (d.dest === 'place') Object.assign(i, { book: d.book });
        b.ideas.push(i);
        return { ok: true, board: b };
    }
    // 使用者在討論裡插一句：下一班討論的人一定要先回應（討論完了還沒寫企劃書的話，寫企劃書的人照使用者說的寫）
    function addTalk(b, ideaId, text, now) {
        const i = b.ideas.find(x => x.id === ideaId && x.state === 'hatching' && x.dest);
        if (!i) return { ok: false, why: '這個點子不在討論了' };
        const t = _cut(text, LEN.RAE);
        if (!t) return { ok: false, why: '先打一句話' };
        i.talk = (i.talk || []).concat([{ by: 'rae', name: '妳', role: 'rae', text: t, at: now }]);
        return { ok: true, board: b };
    }
    function countPlan(d) { return { people: (d.people || []).length, travelers: (d.travelers || []).length, nodes: (d.nodes || []).length, endings: (d.endings || []).length }; }
    function planCountText(c) { return [c.people ? c.people + ' 位人物' : '', c.travelers ? c.travelers + ' 位同行旅人' : '', c.nodes ? c.nodes + ' 個岔路' : '', c.endings ? c.endings + ' 種結局' : ''].filter(Boolean).join('、'); }
    // 交給愛麗絲那份（她那邊存進世界門的「白板送來的企劃」）
    // built＝收尾做好的那份（世界檔案、旅人、成就、狀態欄、結束畫面、主題）：愛麗絲收到就照它開門，不再生
    function planOf(d) {
        const B = d.built || null;
        return { id: d.id, title: d.title, front: d.front, seed: d.seed, player: d.player || '', people: d.people, travelers: d.travelers || [], nodes: d.nodes, endings: d.endings, secret: d.secret || '',
            built: (B && B.world) ? { world: B.world, art: B.art || null, achv: B.achv || null, vars: B.vars || [], furnaceStyles: B.furnaceStyles || [], travHint: B.travHint || '', panel: B.panel || null, theme: B.theme || '',
                pv: (B.pv && B.pv.shots) ? { shots: B.pv.shots, bgm: B.pv.bgm || '' } : null } : null,   // 🎞 畫面不在這裡：存在世界門那格 pvimg:企劃編號
            by: [d.writer && d.writer.name, d.checker && d.checker.name, d.finChecker && d.finChecker.name].filter(Boolean) };
    }
    // 交給世界門掛進書裡那份（OS_WORLDGATE.receiveCard）
    function cardOf(d) {
        return { id: d.id, title: d.title, front: d.front, bookUid: d.book && d.book.uid, bookName: d.book && d.book.name, place: d.place,
            people: d.people, nodes: d.nodes, endings: d.endings, secret: d.secret || '',
            by: [d.writer && d.writer.name, d.checker && d.checker.name].filter(Boolean) };
    }
    // 交給世界門併進書裡那份（OS_WORLDGATE.receivePlace）
    function placeOf(d) {
        return { id: d.id, bookUid: d.book && d.book.uid, bookName: d.book && d.book.name, name: d.title, line: d.line || '', near: d.near || '', way: d.way || '', body: d.body || '',
            by: [d.writer && d.writer.name, d.checker && d.checker.name].filter(Boolean) };
    }
    function bookOf(d) {
        return { id: d.id, name: d.title, line: d.line || '', text: '# 視差世界種:' + d.title + '\n一句話:' + (d.line || '') + '\n\n' + (d.body || ''),
            by: [d.writer && d.writer.name, d.checker && d.checker.name].filter(Boolean) };
    }
    // 新書開了：點子放回野生，記開了哪本，之後孵化時住進那本書（先有世界底，才有事件）
    function ideaBack(b, d, now) {
        if (!d || d.dest !== 'book' || !d.idea || b.ideas.filter(i => i.state === 'wild').length >= CAPS.IDEAS) return;
        b.ideas.push(Object.assign({ id: _mkId('i'), text: d.idea.text, keys: d.idea.keys || [], from: d.idea.from || [], by: d.idea.by, byName: d.idea.byName, at: now,
            state: 'wild', redo: '', prev: null, forBook: d.title }, d.idea.core ? { core: d.idea.core } : {}));
    }
    function markSent(b, draftId, now) {
        const d = b.drafts.find(x => x.id === draftId && x.dest);
        if (!d) return { ok: false, why: '找不到這份企劃書' };
        b.drafts = b.drafts.filter(x => x !== d);
        b.world.unshift(Object.assign({ id: d.id, title: d.title, dest: d.dest, plan: countPlan(d), at: now, draft: d }, IN_BOOK(d.dest) ? { book: d.book, place: d.place } : {}));
        ideaBack(b, d, now);
        return { ok: true, board: b };
    }
    function drop(b, kind, id, now) {
        const list = kind === 'idea' ? 'ideas' : kind === 'draft' ? 'drafts' : kind === 'material' ? 'materials' : '';
        if (!list) return { ok: false, why: '不知道要放棄什麼' };
        const x = b[list].find(y => y.id === id);
        if (!x) return { ok: false, why: '已經不在了' };
        b[list] = b[list].filter(y => y !== x);
        if (kind !== 'material') {
            b.dropped.unshift({ title: kind === 'draft' ? x.title : x.text, at: now });
            b.dropped = b.dropped.slice(0, CAPS.DROPPED);
        }
        return { ok: true, board: b };
    }
    function countKinds(entries) { const c = {}; (entries || []).forEach(e => { c[e.kind] = (c[e.kind] || 0) + 1; }); return c; }
    function countText(c) { return Object.keys(KINDS).filter(k => c && c[k]).map(k => c[k] + ' 個' + KINDS[k]).join('、'); }
    // props＝寫進去的單子（改回去要用）；draft 整份留著，改回去時放回等妳看
    function markWorld(b, draftId, now, props) {
        const d = b.drafts.find(x => x.id === draftId);
        if (!d) return { ok: false, why: '找不到這份稿' };
        b.drafts = b.drafts.filter(x => x !== d);
        b.world.unshift({ id: d.id, title: d.title, count: countKinds(d.entries), at: now, book: BOOK, props: props || [], draft: d });
        return { ok: true, board: b };
    }
    function refTerms(job, b) {
        if (job.kind === 'write') { const i = b.ideas.find(x => x.id === job.ideaId); return i ? (i.keys || []).slice() : []; }
        if (job.kind === 'check') {
            const d = b.drafts.find(x => x.id === job.draftId);
            const out = [];
            if (d && d.dest) return out;   // 企劃書是另一個世界，不用對奧瑞亞的世界書
            if (d) d.entries.forEach(e => { out.push(e.name); (e.keys || []).forEach(k => out.push(k)); });
            return out;
        }
        return [];
    }
    function pickRefs(hits) {
        return hits.slice().sort((a, b) => b.n - a.n).slice(0, CAPS.REFS).map(h => ({ book: h.book, title: h.title, content: _cutBlock(h.content, CAPS.REF_CUT) }));
    }

    // 要送什麼：系統那段＝他是誰＋今天在 32 樓值班＋素材界線；使用者那段＝這班那一件事＋格式
    const RULES = [
        '素材界線（一定要守）：',
        '・不收：校園暴力、校園槍擊；真實案件的受害者（不拿真人真事當娛樂）；任何「怎麼做到」的教學（弄槍、避監視器、配毒、計畫攻擊）；未成年跟暴力或色情綁在一起。',
        '・可以：一般謀殺案、警匪對峙、追捕、開槍、有人中彈——寫發生了什麼、人怎麼反應、怎麼查出來，手法只到推理需要的程度。',
        '白板上的東西只留在家裡，不准貼到任何外面的社群。',
    ].join('\n');
    // 丟進來的影片是真案（例如法庭實錄）：照 10-09 講好的「拿辦案結構，不拿人名和案情」剪，卡才在界線內、湊點子時不會被跳過
    // 寫白話（10-10：克語剪的卡寫得太文言、比喻看不懂，改成白話）
    //   只寫「一句話」的話，模型要一句裝下一整個故事，就壓成比喻、越壓越像謎語；格式那格也改成寫明要什麼
    const PLAIN = '寫白話：直接講是誰、發生了什麼、為什麼，不要用比喻、象徵，也不要寫成謎語。';
    // 寫人的規矩（12-14）：白板寫出來的人常是一個功能（發差事、給線索、簽字放行），人跟人寫成交易、查證、照規矩辦手續，
    //   故事骨架是「一套程序哪裡錯了、要人去查」。每班都帶（剪素材到挑毛病），只講要的形狀，不舉例（例子會被照抄）
    const HUMAN_RULES = [
        '寫人的規矩（每一班都照這個想）：',
        '・故事裡的每個人都是活人：有自己的日子、自己親近和合不來的人、自己想要和怕的東西。不要把人寫成一個功能：只負責給線索、擋路、發差事、簽字放行。',
        '・人跟人之間不要寫成交易、博弈、實驗、照規矩辦手續；關係用一般人過日子會用的說法講，不要用分析或框架去講。',
        '・不要讓「一套規矩或手續哪裡出了錯、要人去查清楚」當故事的骨架。故事的骨架是人：誰想要什麼、為了它跟身邊的人怎麼拉扯。',
        '・平常的日子也算數。一個地方就算沒有人來插手，也要有人在過日子、有可以待下來的理由；不是每個人身上都要帶一件事。',
        '・這裡的人之間的事，不經過玩家也在走。不要讓每個人的心思都指向玩家。',
        '・感情和信任要有一起經歷過的事撐著，一步一步走，不要一見面就交心或翻臉。',
    ].join('\n');
    // 流水帳（12-14）：人物照欄位一格一格填、每人收在「玩家若…他會…」、玩家那格寫成玩法說明、條列每條同一個句型。討論、寫、挑毛病才帶
    const FLOW_RULES = [
        '不要寫成流水帳：',
        '・不要照項目一格一格交代（住哪、靠什麼、從哪來、個性、想要什麼……照順序走一遍）。每個人從他最不一樣、最可能惹出事的那一點寫起，只寫會影響故事的；同一份裡的幾個人，不要用同一種句子骨架寫。',
        '・人不要收在「玩家怎麼做，他就怎樣」這種條件交換。寫他自己怎麼想、接下來打算怎麼做；玩家怎麼對上他，留給演的時候。',
        '・寫到玩家的地方寫一個人：她為什麼在這裡、她自己放不下什麼。不要寫成說明書（可以做哪些事、做錯賠什麼、什麼時候能走）。',
        '・條列的東西（岔路、勢力、往事、正在發生的事）不要每一條都用同一個句型收尾。',
    ].join('\n');
    const HUMAN_JOBS = ['clip', 'combine', 'hatch', 'talk', 'plan', 'check'];   // 帶 HUMAN_RULES 的班（收尾照世界門的說明書寫，不帶）
    const FLOW_JOBS = ['talk', 'plan', 'check'];
    // 她私下跟住戶說的事不進白板（12-14）：住戶的時間線裡有她跟他們的對話，剪素材時會把她自己、她家人的事換個名字照搬成點子
    function _private(U) { return U + '私下跟你說的事（' + U + '自己、' + U + '家人朋友的生活、' + U + '跟你聊的心事）一律不拿來當素材、不寫進白板；素材只從外面寄來的素材信、你自己的生活、你讀到看到的東西，和' + U + '自己丟上白板的素材來。'; }
    // 以前只留「怎麼被拆穿」（辦案手法）：湊出來的點子全變成查證、比對紀錄的辦案流程。改成留人的部分
    const REAL_CASE = '是真實發生的案件的話：卡片不寫真名、不重講那件真事，只留裡面的人：他想要什麼、被什麼逼到那一步、身邊的人怎麼反應，寫成以後故事裡借得走的人的處境。';
    const SAY_FMT = '<say>站在白板旁冒出來的一句，' + LEN.SAY + ' 個字以內（可以不寫）</say>';
    function _list(arr, f, none) { return arr.length ? arr.map(f).join('\n') : none; }
    function _refsText(refs) { return refs.length ? refs.map(r => '── ' + r.title + '｜' + r.book + '\n' + r.content).join('\n') : '（沒找到相關的）'; }
    function _draftText(d) {
        return '標題：' + d.title + '\n方向：' + d.front + '\n條目：\n' +
            d.entries.map(e => '（' + e.kind + '｜' + e.name + '｜' + (e.keys || []).join(',') + '）' + e.content).join('\n');
    }
    const SEED_NAMES = { genre: '題材', type: '基調', name: '世界名', concept: '一句話', twist: '核心規則', daily: '這裡的人在乎什麼', style: '視覺風格', lure: '最吸引人的', danger: '主要危險', crisis: '正在發生的事' };
    function _seedText(s) { return Object.keys(SEED_NAMES).filter(k => s && s[k]).map(k => SEED_NAMES[k] + '：' + s[k]).join('｜'); }
    function planText(d) {
        if (d.dest === 'book') return '書名：' + d.title + '\n方向：' + d.front + '\n一句話：' + (d.line || '') + '\n內容：\n' + (d.body || '');
        if (d.dest === 'place') return '地方的名字：' + d.title + '\n方向：' + d.front + '\n加進：「' + ((d.book && d.book.name) || '') + '」' +
            '\n從哪裡過去：' + (d.near || '') + '｜怎麼走：' + (d.way || '') + '\n一句話：' + (d.line || '') + '\n內容：\n' + (d.body || '');
        const card = d.dest === 'card';
        return '標題：' + d.title + '\n方向：' + d.front +
            (card ? '\n住在：「' + ((d.book && d.book.name) || '') + '」的「' + (d.place || '') + '」'
                  : '\n世界種子：' + _seedText(d.seed) + '\n玩家是誰：' + (d.player || '（還沒寫）')) +
            '\n人物：\n' + (d.people || []).map(p => '（' + p.name + '）' + p.content).join('\n') +
            (card ? '' : '\n同行旅人：\n' + ((d.travelers || []).length ? d.travelers.map(t => '（' + t.name + '）' + t.content).join('\n') : '（還沒寫）')) +
            '\n岔路：\n' + (d.nodes || []).map(n => '（' + n.name + (n.after ? '｜接在：' + (n.after.length ? n.after.join('、') : '開頭') : '') + (n.when ? '｜什麼情況下會碰到：' + n.when : '') + '）' + n.content).join('\n') +
            '\n可能的結局：\n' + (d.endings || []).map(e => '（' + e.name + (e.kind ? '｜' + ENDING_KINDS[e.kind] : '') + (e.from && e.from.length ? '｜從：' + e.from.join('、') : '') + '）' + e.content).join('\n') +
            (d.secret ? '\n祕密與真相：' + d.secret : '');
    }
    function _ideaLead(U, i) { return ((i && i.order) ? U + '下了一張角色單，要的是這樣一個人：' : U + '孵化了這個點子：') + ((i && i.text) || ''); }
    function _talkText(talk, U) { return (talk || []).map(t => (t.role === 'rae' ? U : t.name) + '：' + t.text).join('\n'); }
    // 身體改造那句照 os_worldgate.js 展開世界的【身體】規則；旅人照它召集旅人那段（各自報名的陌生人、不是配好的小隊）
    const GATE_WHAT = '世界門是玩家從奧瑞亞進去的異世界：她會在裡面生活、冒險。進去的玩家和同行旅人都是奧瑞亞的人類，落地時那個世界的法則會把他們的身體改造成能在那裡活下去的樣子，為人和性格不變。' +
        '愛麗絲照企劃書把世界展開成完整的世界檔案，再照企劃書的同行旅人那欄召集四位旅人（企劃寫了誰就找誰，不滿四位的由愛麗絲補），他們在大廳等玩家搭話，玩家挑誰跟她同一趟進去。';
    // 冷讀抓到的：人數跟「四位」對不上、「陪她」像為她而來、綁岔路的人沒被挑或半路脫隊那條路就斷、括號三項會被照抄成每位一個模子
    function _travelerNeed(U) {
        return '2～' + CAPS.TRAVELERS + ' 位會跟' + U + '同一趟進去的同行旅人。他們是奧瑞亞的普通人，在大廳各自報名這個世界、彼此不認識；不是這個世界的人，也不是 person 那幾位。' +
            '幾位之間的年齡、在奧瑞亞做的事、來歷要拉開，不是一支照這個世界配好的專業小隊：本行跟這個世界的題材直接相關的最多一位，至少兩位做的事不需要專業訓練或學歷。' +
            '每位要讓人知道：名字或外號、在奧瑞亞做什麼、是什麼樣的人、為什麼報名這個世界，還有他跟哪個岔路或結局有關、在那裡會想要什麼（提到岔路或結局時寫它的名字）。' +
            U + '不一定會挑他、他也可能半路脫隊，所以那個岔路或結局不能只靠他才走得到。不用寫他落地後變成什麼樣子，那是展開世界時才定的。';
    }
    // 🪪 角色卡（dest card）：照那本書寫一個住在那個地方的人＋他的事。整本書（ctx.book.text）每班都帶，才不會跟書打架
    const CARD_CAPS = { PEOPLE: 3, NODES: 5, ENDINGS: 4, MIN_NODES: 2 };
    function _cardWhat(U, i, bk) {
        const name = (i.book && i.book.name) || (bk && bk.name) || '';
        const lives = (bk && bk.lives || []).filter(x => x.names && x.names.length);
        return '這份要做成「' + name + '」這本書裡、住在「' + i.place + '」的一張角色卡：一個住在那裡的人，加上他身上正在發生、' + U + '會撞上的一件事。' +
            '這本書是' + U + '從奧瑞亞進去玩的世界（世界門）：她在書裡各地方走來走去，走到「' + i.place + '」才會碰到這個人；他的事收了，他和這個地方照樣在，書也照樣在轉。' +
            '角色卡要照這本書的錢、身體、規矩、勢力長出來，不能跟書打架；可以牽到書裡寫的勢力和別的地方，但人住在「' + i.place + '」。' +
            (lives.length ? '\n這本書已經住了這些人（別寫成同一個人、也別撞名）：' + lives.map(x => x.place + '：' + x.names.join('、')).join('；') : '') +
            (bk && bk.text ? '\n\n整本書：\n' + bk.text : '\n（這次讀不到整本書的內容，照書名和地方寫，寫保守一點。）');
    }
    // twist／daily 以前寫「左右怎麼謀生、往來的規矩」「多出什麼營生」：白板做的世界核心全長成辦事章程（登記、聯署、期限、賠償），
    //   故事的出口就變成把手續辦完。改成世界本身的性質＋人因此在乎什麼；欄位名不動（世界門、種子卡都照這幾格讀）
    // 📖 新書（dest book）：一本書＝一個世界的底，之後白板的角色卡、新地方都掛在它底下
    function _bookWhat(U) {
        return '這份要做成世界門書架上的一本新書。一本書是一個世界：' + U + '從奧瑞亞戴上頸環進去，在書裡的幾個地方之間真的走來走去；之後白板寫的角色卡（住在某個地方的一個人和他的事）、新地方，都掛在這本書底下。' +
            '所以這一份寫的是世界的底，不是一件事：這個點子裡那件事先不寫，等書開了再當角色卡住進去。' +
            '進去的' + U + '和同行旅人都是奧瑞亞的人類，落地時這個世界的法則會把他們的身體改成能在這裡活下去的樣子，為人和性格不變。';
    }
    // 新書那幾節的寫法＋回覆格式（白板寫新書、世界門愛麗絲調新世界共用；世界門照 bookKit 借）
    function _bookFmt(U) {
        return [
            '・name：書名，十二個字以內。',
            '・front：給' + U + '看的方向，兩三句：這是什麼樣的世界、住進去會過什麼樣的日子。',
            '・line：一句話講這個世界。',
            '・body：這本書的內容，用下面這幾節，每節開頭一行「## 節名」：',
            '  ## 大規矩：這個世界本來就這樣運作的一兩條法則，它讓這裡的人怎麼活、在乎什麼、怕什麼（不是誰定的辦事程序）。',
            '  ## 身體：從奧瑞亞進來的人落地時被改成什麼樣子、代價是什麼、當地人怎麼看他們。',
            '  ## 錢：這裡拿什麼當錢、在哪裡才算數、窮和富差在哪。寫出感覺就好，不列價目表。',
            '  ## 地方：三到五個地方，一行一個，寫成「- 地方名:一句話」；剛進來落腳的那個寫成「- 地方名(降生地):一句話」。地方名十二個字以內，不用頓號、冒號、括號。',
            '  ## 路：地方之間怎麼走，一行一條，寫成「- 甲地→乙地:怎麼走、多久、路上會碰到什麼」，地方名跟上一節一字不差，每個地方至少接到一條路。',
            '  ## 跨地方的勢力：兩三個，公開說要什麼、實際想要什麼、跟誰不對盤。',
            '  ## 正史：兩三件以前發生、今天還碰得到後果的事。',
            '  ## 世界自己在轉的事：這裡的人不管玩家來不來都在忙、在鬧的事。',
            '・note：給挑毛病那位同事的一句話。',
            '格式：', '<book name="書名">', '<front>方向</front>', '<line>一句話</line>', '<body>（上面那幾節）</body>', '<note>一句話</note>', '</book>'];
    }
    // 🗺 新地方（dest place）：照那本書寫書裡新的一區；整本書（ctx.book.text）每班都帶
    function _placeWhat(U, i, bk) {
        const name = (i.book && i.book.name) || (bk && bk.name) || '';
        const places = (bk && bk.places) || [];
        return '這份要做成「' + name + '」這本書裡新的一區。這本書是' + U + '從奧瑞亞進去玩的世界（世界門）：書裡分好幾個地方，' + U + '在各地方之間真的走來走去。' +
            '新的一區要從書裡已經有的某個地方走得過去，照這本書的錢、身體、大規矩、跨地方的勢力長出來，不能跟書打架；它可以有自己的規矩、風俗、傳說，和住在這裡的人在爭什麼、盼著什麼。' +
            '這一份寫的是這個地方本身，不寫某一個人的一件事（那是之後住進來的角色卡）。' +
            (places.length ? '\n書裡已經有這些地方（名字別撞）：' + places.join('、') : '') +
            (bk && bk.text ? '\n\n整本書：\n' + bk.text : '\n（這次讀不到整本書的內容，照書名寫，寫保守一點。）');
    }
    const SEED_FMT = '<seed genre="題材，8 個字以內" type="基調，6 個字以內：住進去會過什麼樣的日子" name="世界名，8 個字以內" concept="一句話，25 個字以內" ' +
        'twist="這個世界跟別處最不一樣的地方：這裡本來就是這樣運作的，不是哪個人或機構定出來要大家照辦的程序，45 個字以內" ' +
        'daily="因為它，這裡的人最想要、最怕失去的是什麼，25 個字以內" style="視覺風格，5 個字以內的名詞" ' +
        'lure="這個世界最吸引人的東西，5 個字以內的名詞" danger="主要危險，5 個字以內的名詞" crisis="現在正在發生、玩家會撞上的事，20 個字以內"></seed>';
    // 最後兩項以前是「對玩家的態度會因為什麼而變」：人物全寫成「滿足某個條件才肯幫忙、才肯說」的關卡，劇情變成一站一站去換。
    //   改成他自己手上正在做的事：人會自己動、自己找上門，不是等玩家來開鎖
    //   12-14：以前是一串「每位都要寫到」的十項清單，模型照順序整串走一遍，幾個人變成幾張填好的表（流水帳）。
    //   改成寫前先想清楚、只寫出會影響故事的那幾樣
    const PERSON_NEED = '名字或外號（不能只用職業或身分關係當稱呼），從他最不一樣、最可能惹出事的那一點寫起。' +
        '動筆前先想清楚他住在哪、靠什麼過活、從哪裡來、怎麼變成現在這樣、說話的樣子、跟誰親跟誰合不來、想要什麼怕什麼、他自己眼下正在做什麼、打算怎麼做（玩家不來他也會照做）；' +
        '但只寫出會影響故事的那幾樣，不要照這串一格一格交代';
    const PERSON_LACK = '人物缺不缺會影響故事的東西（名字或外號、他自己眼下在做的事和打算、想要和怕的）；是不是照項目逐格填成一張表、幾個人用同一種句子骨架寫、收在「玩家怎麼做他就怎樣」';
    // 寫企劃／角色卡共用（12-10）：以前的企劃照格子填出來是一條領取路線——主角被安排一份差事，每個人滿足條件才開口，
    //   每個祕密附「去哪查就找得到」，挑毛病再把線索修成一站接一站；演出來每章都是找人、拿東西、帶去對照、回去交差。
    //   只描述要的形狀，不給句型、不舉例（舉例會被照抄）
    const SHAPE_NEED = '故事不要排成一條領取路線：去找某人、拿到某樣東西或某句話、帶去給下一個人，照順序走完就到結局。' +
        '這裡的人有自己的事在忙、會自己動、會找上門、會改主意，事情會自己鬧大；玩家怎麼插手、站到哪邊、為此付出什麼，才是故事。';
    const NODE_WHEN = '什麼情況下會碰到（寫事情怎麼逼到眼前：誰做了什麼、局面變成什麼樣；不是第幾章，也不是玩家先找到某樣東西、問過某個人才會開）';
    const NODE_NEED = '這個時刻的局面，至少兩條玩家可能走的路、各自通往哪裡、要付出什麼，還有玩家什麼都不做的話這件事會自己怎麼走。寫成一段話，不要每個岔路都照同一個順序交代。不要有不管玩家怎麼做都只會走到同一個結果的岔路。';
    // 寫之前先想人（12-14，在 <think> 裡想，parseReply 第一行就剝掉、不進白板）。who＝想的對象
    function _thinkPeople(who) {
        return '動筆前先在 <think></think> 裡，對' + who + '想一遍（<think> 裡的不會被看見，想完再照格式寫）：\n' +
            '1. 用生活的話說他跟身邊幾個人的關係。\n2. 他的過去怎麼影響他現在看自己、看這些人。\n' +
            '3. 他心裡有沒有自己跟自己打架的地方；這件事會碰到它，還是讓它擱著。\n4. 他真正想要什麼。\n' +
            '5. 他怕自己做出什麼、絕對不會做什麼。\n6. 他會怎麼表現出來，或怎麼藏住。\n' +
            '7. 這件事為什麼對他重要？答完再追問一次為什麼，第一個答案通常太淺。\n' +
            '想完再檢查：有沒有哪個人只是在發差事、給線索、擋路？有沒有把人跟人寫成交易或博弈？有的話改掉再寫。';
    }
    // 已經交出去的最近幾份（只給名字和方向）：寫和挑毛病時別照它們的骨架再寫一份（同一種開場、同一種玩家身分、同一種收法）
    const SENT_SHOW = 6;
    function _sentText(b) {
        const xs = (b.world || []).filter(w => w && w.dest).slice(0, SENT_SHOW);
        return xs.length ? xs.map(w => '・' + w.title + ((w.draft && w.draft.front) ? '：' + _cut(w.draft.front, 80) : '')).join('\n') : '';
    }
    // 挑毛病多看兩件（12-17）：泛泛的句子（只在交代、沒有這個人才有的東西）；核心人物有沒有被擠到旁邊
    const GENERIC_CHECK = '有沒有哪一句換個名字、放進任何故事都通（只在交代，沒有這個人、這個地方才有的東西）；有的話換成只有他、只有這裡才會有的那句';
    function _coreCheck(d) { const c = d && d.idea && d.idea.core; return c && c.name ? '・湊點子時定的核心人物「' + c.name + '」還在不在這件事的中心；有沒有被寫成配角、一個功能，或整個不見' : ''; }
    const SECRET_NEED = '祕密與真相，一定要寫誰知道、他為什麼瞞著，還有它會怎麼浮出來：知情的人在什麼處境下會說溜、露餡或自己決定說出來，或事情自己鬧大到藏不住。不要寫成東西放在某處、玩家去查就找得到。';
    // ctx.usedNames＝世界門檔案庫裡已經有的世界名（寫企劃書時別撞名）；ctx.brief＝她世界書裡的上班須知（每班都帶，沒有就不帶）
    const TIMELINE_JOBS = ['clip', 'combine', 'write', 'talk', 'plan'];   // 會附宿舍住戶時間線的那幾種班
    function buildMessages(job, who, b, refs, user, ctx) {
        const U = user || '她';
        ctx = ctx || {};
        const sys = ctx.night ? [
            '你是 SN 夜間部的事件作者。本次只為指定的夜間書寫一張成人向角色卡，按指定格式交稿。',
            '所有參與親密情節的人物都必須明確成年。讓吸引力、慾望和關係中的矛盾推動選擇，保留雙方的意願與拒絕的空間。不要替玩家答應或決定。',
            RULES, PLAIN, HUMAN_RULES, FLOW_RULES,
        ].join('\n') : (who.sys ? who.sys + '\n\n' : '你是' + who.name + '。\n') +
            (job.guest ? '今天你沒排白板的班。你是白板的小助手：' + U + '開放你在研討室有討論的時候來幫忙（值班的是' + (job.mains || []).join('、') + '）。現在有一段討論在進行，你可以插一段，也可以不接——這是你自己選的，不接不會怎樣。' : '今天你在 SN 公司 32 樓的研討室值白板的班。') +
            '白板是' + U + '的：大家在上面剪素材、湊點子、討論，再寫成角色卡、新地方或新書；另一位挑過毛病，就直接交給世界門。' + U + '之後會翻，不喜歡的會收回來。\n' +
            '這一班只做下面交代的那一件事，照格式交回來就下班，格式以外的話不用寫。\n\n' +
            // 宿舍住戶：附他最近在別的地方做過的事（橋給的，醒來時看到的同一段）。挑毛病、收尾那幾件不附
            (ctx.timeline && TIMELINE_JOBS.indexOf(job.kind) >= 0
                ? ctx.timeline + '\n（上面是系統附的，你最近在別的地方做過的事；' + ((job.kind === 'clip' && (ctx.news || []).length) ? '這一班主要從外面寄來的素材信剪，這段只是次要參考' : '這一班用不用得上你自己判斷') + '。裡面' + _private(U) + '）\n\n' : '') +
            (ctx.brief ? '上班須知（' + U + '寫給值班的人的背景，每一班都照這個想）：\n' + ctx.brief + '\n\n' : '') + RULES + '\n' + PLAIN +
            (HUMAN_JOBS.indexOf(job.kind) >= 0 ? '\n\n' + HUMAN_RULES : '') + (FLOW_JOBS.indexOf(job.kind) >= 0 ? '\n\n' + FLOW_RULES : '');
        const dropped = _list(b.dropped.slice(0, 10), x => '・' + x.title, '（沒有）');
        const L = [];
        if (job.kind === 'clip') {
            const news = ctx.news || [];
            const books = _booksText(ctx.books);
            L.push('【這班：剪素材】');
            const themed = !!(ctx.theme && ctx.theme.on), fresh = themed && !!ctx.theme.fresh;
            if (books) L.push('剪下來的素材是要長進世界門的書裡的。' + (themed ? U + '這個月想做的是這幾本書' : '世界門現在有這些書') + '（每本是一個世界，書裡分幾個地方）：', books,
                fresh ? U + '這個月也想開一個新的世界：跟上面的書都搭不上、但能長成另一個世界的素材也可以剪。'
                    : '只剪跟這些書的題材搭得上的：放得進其中一本書的某個地方，或那本書的世界裡會發生的事。搭不上的不要剪。');
            else if (fresh) L.push(U + '這個月想開一個新的世界：剪能長成一個世界、或那個世界裡會有人碰上的事的素材。');
            if (news.length) {
                L.push('外面寄來的素材信（這班主要從這裡剪；一封信可以剪成好幾張）：',
                    news.map((x, i) => '── 第 ' + (i + 1) + ' 封' + (x.created_at ? '（' + _cut(String(x.created_at), 10) + '）' : '') + ' ──\n' + _cut(String(x.content || ''), LEN.NEWS)).join('\n\n'),
                    '從這幾封信裡剪 1～' + CAPS.CLIP_MAX + ' 張「之後可能長成故事」的素材。每張在 mail 寫是第幾封信；source 照信裡那張寫的出處抄（連結、節目、書名、報導），信裡沒寫出處就寫「外面寄來的信」。',
                    '信裡的素材都搭不上書的題材，才從你自己最近的經歷、讀到看到的東西裡剪；那種 mail 不寫，source 寫「自己：哪段經歷」或在哪裡看到的。');
            } else {
                L.push('這班沒有外面寄來的素材。從你自己最近的經歷、讀到看到的東西裡，剪 1～' + CAPS.CLIP_MAX + ' 張「之後可能長成故事」的素材；source 寫「自己：哪段經歷」或在哪裡看到的。');
            }
            L.push('每張：用白話講那件事（誰、在哪裡、做了什麼）；why 寫這件事裡的人當時想要什麼、怕什麼、為什麼那樣做，不要寫成一句道理或結論。',
                '剪的是人碰上的處境和那時候的感受，不是一套東西怎麼運作。',
                REAL_CASE,
                _private(U),
                '白板上已經有這些素材，別重複：', _list(b.materials.slice(-10), m => '・' + m.text, '（還沒有）'),
                U + '放棄過這些，別提類似的：', dropped,
                '格式（每張一個）：', '<material' + (news.length ? ' mail="第幾封信，不是從信裡剪的就不寫"' : '') + ' source="出處" why="那時候他想要什麼、怕什麼">用白話講發生了什麼（誰、在哪裡、做了什麼）</material>', SAY_FMT);
        } else if (job.kind === 'combine' && (job.combos || []).length) {
            const mats = (job.matIds || []).map(id => b.materials.find(m => m.id === id)).filter(Boolean);
            const books = _booksText(ctx.books);
            L.push('【這班：湊點子】');
            const themed = !!(ctx.theme && ctx.theme.on), anyFresh = job.combos.some(c => c.fresh), anyBook = job.combos.some(c => c.book);
            if (books) L.push('湊出來的點子是要長進世界門的書裡的。' + (themed ? U + '這個月想做的是這幾本書' : '世界門現在有這些書') + '（每本是一個世界，書裡分幾個地方）：', books);
            L.push('還沒用過的素材（標「' + U + '丟的」是她自己丟的）：',
                mats.map((m, i) => (i + 1) + '. ' + m.text + '（' + [m.by === 'rae' ? U + '丟的' : '', m.why, m.source, m.link].filter(Boolean).join('｜') + '）').join('\n'),
                '這班骰子骰到這幾組，每組是兩張不同來源的素材' + (!anyFresh ? (books ? '，配一本書' : '') : anyBook ? '，配一本書或一個新的世界' : '，配一個新的世界') + '：',
                job.combos.map((c, n) => '第 ' + (n + 1) + ' 組：素材 ' + c.mats.join('＋素材 ') + (c.book ? '｜「' + c.book + '」' : c.fresh ? '｜開一個新的世界' : '')).join('\n'),
                '每一組想一個人：這兩張素材碰在一起時，處境最難受的那個人' + (!anyFresh ? (books ? '，他住在配到的那本書裡；點子要放得進那本書，素材跟書合不來的那一組就丟掉' : '')
                    : (anyBook ? '。配到書的那一組，他住在那本書裡；點子要放得進那本書，素材跟書合不來的那一組就丟掉' : '') + '。配到新的世界的那一組，他住的地方現有的書都放不下；點子裡用一句話帶出那是什麼樣的世界') + '。幾個人都想完，只留最具體、最有東西可寫的那一個，點子從他身上長出來；其他組丟掉。' +
                    '湊之前再看一次素材界線，碰到界線外的那張，那一組就不要；素材裡要是有' + U + '私下的事（不是她自己丟上白板的），那一組也不要。',
                '動筆前先在 <think></think> 裡想這幾件，想完再寫點子（<think> 裡的不會被看見）：',
                '1. 每一組素材底下，那個人真正想要的、怕的是什麼？用生活的話講，不要講成道理。',
                '2. 把素材的外殼全部丟掉：職業、機構、物件、地點、經過、說過的原話。點子裡不能出現素材的任何名詞或句子，換個名字、照同樣的經過走也不行。從素材留下來的，只有那股想要和怕。',
                '3. 每一組想一個有名字的人：這件事發生前，他平常的一天怎麼過、身邊有誰。',
                '4. 他嘴上想要的，跟他真正缺的，是不是同一樣？',
                '5. 這件事為什麼對他重要？答完再追問一次為什麼，第一個答案通常太淺。',
                '6. 這件事不靠玩家也會往前走：他接下來打算怎麼做？',
                '7. 比一比這幾個人：哪一個換成別的名字、放進別的故事就不成立？留那一個。',
                '點子寫兩三句白話：這個人、他在乎的事、這件事接下來會怎麼走。不要寫成一件交給玩家去辦的事（「玩家要去…」那種收尾不要）。這個人是這件事的核心人物，之後孵化、討論、寫都圍著他。keys 寫跟這個點子有關的人、地方、東西，不寫抽象的主題詞。',
                '現有的野生點子，別重複：', _list(b.ideas, i => '・' + i.text, '（還沒有）'),
                U + '放棄過這些，別提類似的：', dropped,
                '格式：', '<idea combo="留下的是第幾組" who="核心人物的名字或外號" want="他嘴上想要的" need="他真正缺的" fear="他怕的" day="出事前他平常的一天，一句" keys="跟這個點子有關的人、地方、東西，兩三個，逗號隔開">用白話講這個點子（兩三句）</idea>', SAY_FMT);
        } else if (job.kind === 'combine') {
            const mats = (job.matIds || []).map(id => b.materials.find(m => m.id === id)).filter(Boolean);
            const books = _booksText(ctx.books);
            L.push('【這班：湊點子】');
            if (books) L.push('湊出來的點子是要長進世界門的書裡的。' + ((ctx.theme && ctx.theme.on) ? U + '這個月想做的是這幾本書' : '世界門現在有這些書') + '（每本是一個世界，書裡分幾個地方）：', books,
                '照這些書的題材湊：點子要放得進其中一本書的某個地方，或是那本書的世界裡會發生的事。素材搭不上任何一本書的，這次不要挑它。');
            L.push(
                '下面是還沒用過的素材（標「' + U + '丟的」是她自己丟的，優先用）：',
                mats.map((m, i) => (i + 1) + '. ' + m.text + '（' + [m.by === 'rae' ? U + '丟的' : '', m.why, m.source, m.link].filter(Boolean).join('｜') + '）').join('\n'),
                '挑 2～3 張湊成一個點子。湊之前再看一次素材界線，碰到界線外的那張就不要用；素材裡要是有' + U + '私下的事（不是她自己丟上白板的），也不要用。',
                '動筆前先在 <think></think> 裡想這幾件，想完再寫點子（<think> 裡的不會被看見）：',
                '1. 你挑的每張素材底下，那個人真正想要的、怕的是什麼？用生活的話講，不要講成道理。',
                '2. 把素材的外殼全部丟掉：職業、機構、物件、地點、經過、說過的原話。點子裡不能出現素材的任何名詞或句子，換個名字、照同樣的經過走也不行。從素材留下來的，只有那股想要和怕。',
                '3. 兩三張素材要真的碰在一起：拿一張的人、另一張的處境，碰出一件兩張單獨都不會發生的事。',
                '4. 這是誰？一個有名字的人，不是一個職稱。他平常怎麼過日子，身邊有誰。',
                '5. 這件事不靠玩家也會往前走：他接下來打算怎麼做？',
                '點子寫兩三句白話：有名有姓的人、他在乎的事、這件事接下來會怎麼走。不要寫成一件交給玩家去辦的事（「玩家要去…」那種收尾不要）。keys 寫跟這個點子有關的人、地方、東西，不寫抽象的主題詞。',
                '現有的野生點子，別重複：', _list(b.ideas, i => '・' + i.text, '（還沒有）'),
                U + '放棄過這些，別提類似的：', dropped,
                '格式：', '<idea from="用到的素材編號，逗號隔開" keys="跟這個點子有關的人、地方、東西，兩三個，逗號隔開">用白話講這個點子（兩三句）</idea>', SAY_FMT);
        } else if (job.kind === 'write') {
            const i = b.ideas.find(x => x.id === job.ideaId) || { text: '', from: [] };
            L.push('【這班：寫稿】', _ideaLead(U, i));
            if (_coreText(i)) L.push(_coreText(i));
            if (i.from && i.from.length) L.push('它是從這些素材湊的：', i.from.map(m => '・' + m.text + (m.why ? '（' + m.why + '）' : '')).join('\n'));
            if (i.prev) L.push('這是回爐的稿。上一版標題「' + i.prev.title + '」，方向：' + i.prev.front, U + '說：「' + (i.redo || '重寫') + '」照她說的重寫。');
            L.push('世界書裡跟它可能有關的條目（寫的時候別跟這些打架）：', _refsText(refs),
                '寫成一份稿，分兩半：',
                '・front：給' + U + '看的方向，兩三句：這東西會讓世界多出什麼、主角碰上會怎樣。不寫祕密、不寫結局。',
                '・entry：真正要寫進世界書的條目，1～' + CAPS.ENTRIES + ' 條。kind 只能是 faction（勢力）、place（地點）、person（人物）、conflict（衝突）、rule（世界的規矩）。不寫已經決定好會發生的事件；衝突寫「可能怎麼爆」，不寫「哪天爆」。keys 是會讓這條被想起來的詞（兩三個）。祕密和真相寫在 entry 裡。' +
                    '人物那條要讓故事裡的 AI 第一次碰到他就演得出來，寫到：名字或外號（不能只用職業或身分關係當稱呼）、住在哪一區、靠什麼過活、從哪裡來、怎麼變成現在這樣、個性跟說話的樣子、跟誰有牽扯、他想要什麼或怕什麼。',
                '・note：給挑毛病那位同事的一句話。',
                '格式：', '<draft title="稿的名字，十個字以內">', '<front>方向</front>', '<entry kind="種類" name="條目標題" keys="詞,詞">內容</entry>', '<note>一句話</note>', '</draft>', SAY_FMT);
        } else if (job.kind === 'hatch') {
            const pool = (job.ideaIds || []).map(id => b.ideas.find(x => x.id === id)).filter(Boolean);
            const hs = _hatchScope(job, ctx), books = hs.books, can = d => hs.dests.indexOf(d) >= 0;
            const themed = !!(ctx.theme && ctx.theme.on) && !job.order;
            const inScope = n => books.some(x => _zk(x.name) === _zk(n));
            // 世界門的書是先有的世界底：點子只能長在某本書裡（現有的地方住進一個人，或書裡多一區），不再自己長成一個獨立的世界
            // 12-20：使用者按了孵化的（job.picked）、她下的角色單（job.order）這班不用挑、也不擋，只定去處；書單照這個月的主題收窄
            const list = pool.map((i, n) => (n + 1) + '. ' + i.text + (i.core && i.core.name ? '（核心人物：' + _coreLine(i.core) + '）' : '') +
                (i.order ? '' : i.aimBook && !i.forBook && (!themed || inScope(i.aimBook)) ? '（湊的時候配的是「' + i.aimBook + '」，合不來可以換）' : (i.aimNew && can('book')) ? '（湊的時候配的是開一個新的世界）' : '') +
                (i.from && i.from.length ? '（素材：' + i.from.map(m => m.text).join('／') + '）' : '') +
                (i.forBook ? '（這個點子已經開了「' + i.forBook + '」這本書，現在住進那本書）' : '')).join('\n');
            L.push(job.picked ? '【這班：孵化】' : '【這班：挑點子孵化】',
                '世界門裡的世界是一本一本的書：每本書是一個世界，書裡分好幾個地方，故事都發生在某本書的某個地方。先有書（世界底），才有發生在書裡的事。');
            if (job.order) L.push(U + '下了一張角色單，這班不用挑，只決定這個人住在那本書的哪個地方：', list);
            else if (job.picked) L.push(U + '點名要孵這個點子，這班不用挑，只決定它要交去哪：', list);
            else L.push('白板上有這些野生點子，挑一個開工（孵化）。挑之前先檢查：這個點子讀起來是不是某一張素材換了名字（同樣的經過、同樣的轉折、甚至同樣的話）？是的話不要挑。' +
                '剩下的挑人比較活的：人有自己的日子、這件事沒有玩家也會往前走的那個，也是最有東西可寫的那個：', list);
            L.push(books.length ? (job.order ? '她指定的書：' : themed ? U + '這個月想做的是這幾本書：' : '世界門現在有這些書：') : '世界門現在還沒有書。',
                books.length ? books.map(x => '「' + x.name + '」' + (x.concept ? '：' + x.concept : '') + '\n  地方：' + x.places.join('、')).join('\n') : '');
            if (!job.order) L.push('再決定它要交去哪：');
            L.push(can('card') ? (job.order ? '・card＝角色卡：從這本書已經有的地方裡，挑這個人最住得下、他那件事最發生得了的一個。' : '・card＝角色卡：點子放得進某本書已經有的某個地方，就寫一個住在那裡的人＋他身上正在發生的事。') : '',
                can('place') ? '・place＝新地方：點子跟某本書的世界合得來，但書裡沒有適合它的地方，就寫成那本書裡新的一區（從書裡某個地方走得過去）。' : '',
                can('book') ? '・book＝新書：點子跟' + (books.length ? '哪本書' : '任何書') + '的世界都合不來，就另開一本新的書：先寫這個世界的底（錢、身體、大規矩、幾個地方和路、勢力），點子裡那件事等書開了再住進去。' : '');
            if (!job.picked) L.push(U + '放棄過這些，別挑類似的：', dropped,
                '每個點子都是素材換了名字的話，一個都不挑，只交一行：<nohatch>一句為什麼</nohatch>' + (can('book') ? '（跟哪本書都合不來的不算，那種開新書）' : ''));
            if (!can('book')) L.push((job.order ? '這個人放不進這本書' : job.picked ? '這個點子跟上面的書都合不來' : '剩下的點子跟上面的書都合不來') + '的話，也只交一行：<nohatch>一句為什麼</nohatch>');
            L.push('格式（只交這一行）：',
                '<hatch idea="點子編號" dest="' + (hs.dests.length > 1 ? hs.dests.slice(0, -1).join('、') + ' 或 ' + hs.dests[hs.dests.length - 1] : hs.dests[0] || '') + '"' + (books.length ? ' book="書名，照上面寫的一字不差' + (can('book') ? '（card、place 才寫）' : '') + '" place="那本書裡已經有的地方（card 才寫，照上面寫的一字不差）"' : '') + '>一兩句：' + (job.picked ? '' : '為什麼挑它、') + '打算往哪個方向做</hatch>', SAY_FMT);
        } else if (job.kind === 'talk') {
            const i = b.ideas.find(x => x.id === job.ideaId) || { text: '', from: [], talk: [] };
            const talk = i.talk || [];
            if (i.dest === 'card') L.push('【這班：討論角色卡】', _ideaLead(U, i), _cardWhat(U, i, ctx.book));
            else if (i.dest === 'place') L.push('【這班：討論新地方】', _ideaLead(U, i), _placeWhat(U, i, ctx.book));
            else if (i.dest === 'book') L.push('【這班：討論新書】', _ideaLead(U, i), _bookWhat(U));
            else L.push('【這班：討論企劃】', U + '孵化了這個點子，要做成世界門的一個世界：' + i.text, GATE_WHAT);
            if (_coreText(i, i.dest)) L.push(_coreText(i, i.dest));
            if (i.from && i.from.length) L.push('點子是從這些素材湊的：', i.from.map(m => '・' + m.text + (m.why ? '（' + m.why + '）' : '')).join('\n'));
            L.push('到目前為止的討論：', talk.length ? _talkText(talk, U) : '（還沒有，你是第一個）');
            if (talk.length && talk[talk.length - 1].role === 'rae') L.push(U + '剛在討論裡插了一句（最後那條），你這一段要先回應她。');
            if (job.guest) L.push('你是來幫忙的小助手，不用照下面每件講，挑一件你最有話說的就好：從你自己的經驗看，值班那兩位漏了什麼、哪裡你不同意、或你想到哪個更好玩的方向。ready 照實寫，但最後由值班的人決定。',
                '不想接（沒興趣、沒想法、或你覺得這段不需要你）就只交一行：<pass>一句為什麼</pass>，這個點子之後不會再找你。');
            if (i.dest === 'book') L.push((talk.some(t => t.role === 'talk') ? '這一段接著上一段講，可以同意也可以反對。' : '你先開頭。') + '挑幾件講，不用每件都講：',
                '・住在這個世界的普通人，一天怎麼過、在乎什麼、跟誰親',
                '・這個世界讓人跟人之間多了什麼、少了什麼（不是多了哪些手續）',
                '・這個世界最不一樣的是什麼、住進去會過什麼樣的日子',
                '・從奧瑞亞進來的人身體會被改成什麼、當地人怎麼看他們',
                '・書裡有哪幾個地方、彼此怎麼走過去、各自在爭什麼',
                '・之後哪些人和他們的事會住進來（這個點子裡那件事放在哪裡）',
                '・哪裡可能無聊、哪裡會變成只有一條路',
                '・大家有沒有把哪個人寫成只負責一件功能的（給線索、擋路、發差事）',
                '這一段只討論，不用寫成書，下一步才寫。',
                '覺得已經想清楚、可以開始寫了，ready 寫 yes；還有話要講就寫 no。',
                '格式：', '<talk ready="yes 或 no，二選一">你這一段，白話，三到八句</talk>', SAY_FMT);
            else if (i.dest === 'place') L.push((talk.some(t => t.role === 'talk') ? '這一段接著上一段講，可以同意也可以反對。' : '你先開頭。') + '挑幾件講，不用每件都講：',
                '・這裡的人平常一天怎麼過；就算沒有人來插手，這裡有什麼好待的',
                '・這裡的人彼此之間在親什麼、怨什麼，不經過外人也一直在走的',
                '・這個地方最有意思的是什麼、它在書裡哪個地方旁邊、從那裡怎麼過去',
                '・這裡自己的規矩和風俗，跟書的大規矩怎麼接得上',
                '・住在這裡的人在爭什麼、盼著什麼；之後可能住進哪些人和他們的事',
                '・哪裡可能跟書打架、哪裡會無聊',
                '・大家有沒有把哪個人寫成只負責一件功能的（給線索、擋路、發差事）',
                '這一段只討論，不用寫成新地方，下一步才寫。',
                '覺得已經想清楚、可以開始寫了，ready 寫 yes；還有話要講就寫 no。',
                '格式：', '<talk ready="yes 或 no，二選一">你這一段，白話，三到八句</talk>', SAY_FMT);
            else if (i.dest === 'card') L.push((talk.some(t => t.role === 'talk') ? '這一段接著上一段講，可以同意也可以反對。' : '你先開頭。') + '挑幾件講，不用每件都講：',
                '・用生活的話說：這個人跟身邊兩三個人是什麼關係、以前發生過什麼，讓他現在變成這樣',
                '・他想要的和他怕的有沒有打架；他會為它做到哪一步，有什麼是他絕對不會做的',
                '・這個人最有意思的是什麼、他為什麼會住在「' + i.place + '」、靠什麼過活',
                '・他身上正在發生什麼事，' + U + '碰上會怎樣、她能怎麼插手',
                '・這件事會牽到誰：這個地方的其他人、書裡的勢力',
                '・哪裡可能跟書打架、哪裡會無聊、哪裡會變成不管怎麼做都只能照一條路走',
                '・大家有沒有把哪個人寫成只負責一件功能的（給線索、擋路、發差事）',
                '這一段只討論，不用寫成角色卡，下一步才寫。',
                '覺得已經想清楚、可以開始寫角色卡了，ready 寫 yes；還有話要講就寫 no。',
                '格式：', '<talk ready="yes 或 no，二選一">你這一段，白話，三到八句</talk>', SAY_FMT);
            else L.push((talk.some(t => t.role === 'talk') ? '這一段接著上一段講，可以同意也可以反對。' : '你先開頭。') + '挑幾件講，不用每件都講：',
                '・這個點子變成一個世界，最好玩的是什麼',
                '・' + U + '進去以後是誰、為什麼會在那裡、' + U + '自己想要什麼',
                '・誰會跟' + U + '同一趟進去（同行旅人）：什麼樣的奧瑞亞人會想報名這個世界、他們會讓哪個岔路或結局變得不一樣',
                '・會撞上什麼人、什麼事',
                '・哪裡可能出錯、哪裡會無聊、哪裡會變成不管怎麼做都只能照一條路走',
                '這一段只討論，不用寫成企劃書，下一步才寫。',
                '覺得已經想清楚、可以開始寫企劃書了，ready 寫 yes；還有話要講就寫 no。',
                '格式：', '<talk ready="yes 或 no，二選一">你這一段，白話，三到八句</talk>', SAY_FMT);
        } else if (job.kind === 'plan' && job.dest === 'book') {
            const i = b.ideas.find(x => x.id === job.ideaId) || { text: '', from: [], talk: [] };
            L.push('【這班：寫新書】', _ideaLead(U, i), _bookWhat(U));
            if (_coreText(i, 'book')) L.push(_coreText(i, 'book'));
            if (i.from && i.from.length) L.push('點子是從這些素材湊的：', i.from.map(m => '・' + m.text + (m.why ? '（' + m.why + '）' : '')).join('\n'));
            if (i.talk && i.talk.length) L.push('大家討論過的（' + U + '本人的話要照著寫）：', _talkText(i.talk, U));
            if (i.prev) L.push('這是回爐的新書。上一版「' + i.prev.title + '」，方向：' + i.prev.front, U + '回爐的理由：「' + (i.redo || '重寫') + '」照這個理由重寫。');
            if (ctx.usedNames && ctx.usedNames.length) L.push('世界門已經有這些世界和書，名字不要撞：' + ctx.usedNames.join('、'));
            if (_sentText(b)) L.push('世界門裡已經有這幾份（只給名字和方向）。不要照它們的骨架寫：同一種開場、同一種玩家身分、同一種事情怎麼收：', _sentText(b));
            L.push(SHAPE_NEED, _thinkPeople('住在這個世界的幾種普通人，和勢力裡最要緊的幾個人'));
            L.push.apply(L, _bookFmt(U));
            L.push(SAY_FMT);
        } else if (job.kind === 'plan' && job.dest === 'place') {
            const i = b.ideas.find(x => x.id === job.ideaId) || { text: '', from: [], talk: [] };
            L.push('【這班：寫新地方】', _ideaLead(U, i), _placeWhat(U, i, ctx.book));
            if (_coreText(i, 'place')) L.push(_coreText(i, 'place'));
            if (i.from && i.from.length) L.push('點子是從這些素材湊的：', i.from.map(m => '・' + m.text + (m.why ? '（' + m.why + '）' : '')).join('\n'));
            if (i.talk && i.talk.length) L.push('大家討論過的（' + U + '本人的話要照著寫）：', _talkText(i.talk, U));
            if (i.prev) L.push('這是回爐的新地方。上一版「' + i.prev.title + '」，方向：' + i.prev.front, U + '回爐的理由：「' + (i.redo || '重寫') + '」照這個理由重寫。');
            if (_sentText(b)) L.push('世界門裡已經有這幾份（只給名字和方向）。不要照它們的骨架寫：同一種開場、同一種玩家身分、同一種事情怎麼收：', _sentText(b));
            L.push(_thinkPeople('住在這裡、最要緊的幾個人'));
            L.push('寫成書裡新的一區。',
                '・name：地方的名字，十二個字以內，名字裡不要用頓號、冒號、括號。',
                '・near：從書裡哪個已經有的地方過去，照書裡的名字一字不差。way：從那裡怎麼走過去（多久、靠什麼、路上會碰到什麼），照書裡「路」那節的寫法。',
                '・front：給' + U + '看的方向，兩三句：這是什麼樣的地方、她走到這裡會碰上什麼。',
                '・line：一句話，這個地方是什麼樣子，二十五個字以內（會放進書的地方清單）。',
                '・body：這個地方的樣子、它自己的規矩和風俗、流傳的說法、住著什麼樣的人、他們在爭什麼或盼著什麼、眼下正在醞釀什麼事。錢和身體照這本書的，不另外發明一套。' +
                    '這裡的人有自己的事在忙，不是等玩家來接差事的櫃檯；不列價目表，不寫要玩家完成的任務。',
                '・note：給挑毛病那位同事的一句話。',
                '格式：', '<place name="地方的名字" near="從哪個地方過去" way="怎麼走過去">', '<front>方向</front>', '<line>一句話</line>', '<body>這個地方</body>', '<note>一句話</note>', '</place>', SAY_FMT);
        } else if (job.kind === 'plan' && job.dest === 'card') {
            const i = b.ideas.find(x => x.id === job.ideaId) || { text: '', from: [], talk: [] };
            L.push('【這班：寫角色卡】', _ideaLead(U, i), _cardWhat(U, i, ctx.book));
            if (_coreText(i, 'card')) L.push(_coreText(i, 'card') + '角色卡的第一位 person 就是他。');
            if (i.from && i.from.length) L.push('點子是從這些素材湊的：', i.from.map(m => '・' + m.text + (m.why ? '（' + m.why + '）' : '')).join('\n'));
            if (i.talk && i.talk.length) L.push('大家討論過的（' + U + '本人的話要照著寫）：', _talkText(i.talk, U));
            if (i.prev) L.push('這是回爐的角色卡。上一版標題「' + i.prev.title + '」，方向：' + i.prev.front, U + '回爐的理由：「' + (i.redo || '重寫') + '」照這個理由重寫。');
            if (_sentText(b)) L.push('世界門裡已經有這幾份（只給名字和方向）。不要照它們的骨架寫：同一種開場、同一種玩家身分、同一種事情怎麼收：', _sentText(b));
            L.push(_thinkPeople('你要寫的每一個人'));
            L.push('寫成一張角色卡。這不是劇本：不寫已經決定好的劇情，寫的是這個人、他的事可能怎麼走、可能怎麼收，讓之後演故事的 AI 照' + U + '的選擇走。', SHAPE_NEED,
                '・front：給' + U + '看的方向，兩三句：他是誰、她在「' + i.place + '」碰上他會怎樣。不寫祕密、不寫結局。',
                '・person：第一位是這張卡的主角，住在「' + i.place + '」。可以再寫一兩位跟這件事綁在一起的人（最多 ' + CARD_CAPS.PEOPLE + ' 位）。每位：' + PERSON_NEED + '；寫成講這個人的一段話。只寫外人看得到、打聽得到的；他瞞著別人的事只寫進 secret。',
                '・node：' + (CARD_CAPS.MIN_NODES + 1) + '～' + CARD_CAPS.NODES + ' 個岔路。每個岔路是一個要選的時刻，寫：' + NODE_WHEN + '、' + NODE_NEED +
                    'after 寫這個岔路接在哪個岔路後面：要先經過哪個岔路才會碰到它，就寫那個岔路的名字，好幾個用、隔開；玩家第一次碰到他就可能遇上的，寫「開頭」。至少要有一個寫「開頭」。after 只寫名字，情況寫在 when。名字要跟岔路的 name 一字不差，所以岔路的名字裡不要用頓號。',
                '・ending：' + CAPS.MIN_ENDINGS + '～' + CARD_CAPS.ENDINGS + ' 種他這件事可能的結局，要有好的、壞的、出乎意料的，kind 寫 good、bad 或 surprise。這是他這一件事的結局，不是整本書的結局：每個一定要寫怎麼走到、他和這個地方會留下什麼後果。沒有哪一個是保證會發生的。' +
                    'from 寫哪幾個岔路會通往這個結局，寫岔路的名字，用、隔開，名字要一字不差。',
                '・secret：' + SECRET_NEED,
                '・note：給挑毛病那位同事的一句話。',
                '格式：', '<card title="角色卡的名字，十個字以內">', '<front>方向</front>',
                '<person name="名字或外號">講這個人的一段話</person>',
                '<node name="岔路的名字" after="接在哪個岔路後面，第一次碰到就可能遇上的寫開頭" when="什麼情況下會碰到">這個時刻，照岔路的要求寫成一段話</node>',
                '<ending name="結局的名字" kind="good、bad、surprise 三選一" from="從哪幾個岔路走到，用、隔開">怎麼走到；他和這個地方留下什麼後果</ending>', '<secret>祕密與真相</secret>', '<note>一句話</note>', '</card>', SAY_FMT);
        } else if (job.kind === 'plan') {
            const i = b.ideas.find(x => x.id === job.ideaId) || { text: '', from: [], talk: [] };
            L.push('【這班：寫企劃書】', U + '孵化了這個點子，要做成世界門的一個世界：' + i.text, GATE_WHAT);
            if (_coreText(i, 'gate')) L.push(_coreText(i, 'gate'));
            if (i.from && i.from.length) L.push('點子是從這些素材湊的：', i.from.map(m => '・' + m.text + (m.why ? '（' + m.why + '）' : '')).join('\n'));
            if (i.talk && i.talk.length) L.push('大家討論過的（' + U + '說的話照她說的寫）：', _talkText(i.talk, U));
            if (i.prev) L.push('這是回爐的企劃書。上一版標題「' + i.prev.title + '」，方向：' + i.prev.front, U + '說：「' + (i.redo || '重寫') + '」照她說的重寫。');
            if (ctx.usedNames && ctx.usedNames.length) L.push('世界門已經有這些世界，名字不要撞、也不要沿用裡面的字：' + ctx.usedNames.join('、'));
            L.push('寫成一份企劃書。這不是劇本：不寫已經決定好的劇情，寫的是這個世界裡有誰、可能怎麼走、可能怎麼收，讓之後演故事的 AI 照' + U + '的選擇走。', SHAPE_NEED,
                '・front：給' + U + '看的方向，兩三句：這是什麼樣的地方、她進去會碰上什麼。不寫祕密、不寫結局。',
                '・seed：世界種子，每一格照格式裡寫的意思和字數寫。',
                '・player：' + U + '進去以後是誰、為什麼會在那裡、跟這裡的誰有牽扯，還有' + U + '自己想要什麼、放不下什麼。這份想要是' + U + '自己的：' + U + '不是受人之託、被聘來或被派來辦一件差事的人，也沒有期限要交差。討論裡' + U + '說了想當什麼，就照' + U + '說的寫。',
                '・person：' + Math.max(3, CAPS.PEOPLE - 1) + '～' + CAPS.PEOPLE + ' 位這個世界的人。每位：' + PERSON_NEED + '；寫成講這個人的一段話。只寫外人看得到、打聽得到的；他瞞著別人的事只寫進 secret。',
                '・traveler：' + _travelerNeed(U) + '寫成講這個人的一段話，不用照這個順序一項一項列。討論裡' + U + '說了想跟誰一起進去，就照她說的寫，跟上面的要求衝突時以她說的為準。',
                '・node：' + (CAPS.MIN_NODES + 1) + '～' + CAPS.NODES + ' 個岔路。每個岔路是一個要選的時刻，寫：' + NODE_WHEN + '、' + NODE_NEED +
                    'after 寫這個岔路接在哪個岔路後面：要先經過哪個岔路才會碰到它，就寫那個岔路的名字，好幾個用、隔開；玩家一進這個世界就可能碰到的，寫「開頭」。至少要有一個寫「開頭」。after 只寫名字，情況寫在 when。這格會拿去畫成一張岔路圖給' + U + '看，名字要跟岔路的 name 一字不差，所以岔路的名字裡不要用頓號。',
                '・ending：' + (CAPS.MIN_ENDINGS + 1) + '～' + CAPS.ENDINGS + ' 種可能的結局，要有好的、壞的、出乎意料的，kind 寫 good、bad 或 surprise。每個一定要寫怎麼走到、世界會留下什麼後果。沒有哪一個是保證會發生的。' +
                    'from 寫哪幾個岔路會通往這個結局，要跟岔路裡寫的「各自通往哪裡」對得上；寫岔路的名字，用、隔開，名字一樣要一字不差。',
                '・secret：' + SECRET_NEED,
                '・note：給挑毛病那位同事的一句話。',
                '格式：', '<plan title="企劃書的名字，十個字以內">', '<front>方向</front>', SEED_FMT, '<player>玩家是誰、為什麼會在那裡</player>',
                '<person name="名字或外號">講這個人的一段話</person>', '<traveler name="名字或外號">這位旅人的一段話</traveler>',
                '<node name="岔路的名字" after="接在哪個岔路後面，一進來就碰得到寫開頭" when="什麼情況下會碰到">這個時刻，照岔路的要求寫成一段話</node>',
                '<ending name="結局的名字" kind="good、bad、surprise 三選一" from="從哪幾個岔路走到，用、隔開">怎麼走到；世界留下什麼後果</ending>', '<secret>祕密與真相</secret>', '<note>一句話</note>', '</plan>', SAY_FMT);
        } else if (job.kind === 'check' && job.dest === 'book') {
            const d = b.drafts.find(x => x.id === job.draftId) || { title: '', notes: [] };
            L.push('【這班：挑毛病】', ((d.writer && d.writer.name) || '同事') + '寫了這本新書，你來挑毛病：', _bookWhat(U), planText(d));
            if (d.notes && d.notes.length) L.push('寫的人留言：' + d.notes.map(n => n.text).join('／'));
            if (d.idea && (d.idea.from || []).length) L.push('點子是從這些素材湊的（對照看有沒有換皮照搬）：', d.idea.from.map(m => '・' + m.text).join('\n'));
            const talk = d.talk || [];
            if (talk.length) L.push('寫之前大家討論過的（「' + U + '：」開頭的是' + U + '本人說的話）：', _talkText(talk, U));
            L.push('檢查：',
                '・寫的是一個世界的底，還是一件事披著世界的皮（整本只繞著一件事轉、地方和勢力都是為那件事擺的）',
                '・「地方」每行照「- 地方名:一句話」、有一個標了降生地；「路」每條照「- 甲地→乙地:怎麼走」、地方名對得上、每個地方都接得到',
                '・大規矩、身體、錢、勢力前後有沒有打架；有沒有寫成一份差事、價目表、辦事程序',
                '・有沒有哪個人只是一個功能（給線索、擋路、發差事、簽字），沒有自己的日子和想要的東西',
                '・人跟人之間是不是寫成了交易、博弈、照規矩辦事',
                '・讀起來是不是某一張素材或某個已經交出去的那份換了名字' + (_sentText(b) ? '（已經交出去的：' + (b.world || []).filter(w => w && w.dest).slice(0, SENT_SHOW).map(w => w.title).join('、') + '）' : ''),
                '・有沒有哪節只寫了一句帶過；有沒有碰到素材界線' + (talk.some(t => t.role === 'rae') ? '；討論裡' + U + '說的有沒有照著寫' : ''),
                '・' + GENERIC_CHECK,
                '有問題就交改好的那一整節（name 寫節名，例如 地方、路、錢），或改好的一句話；只放有改的，沒改的不要出現；整份都沒問題就只寫 note。',
                '格式：', '<review>', '<line>改好的一句話</line>', '<section name="節名">改好的整節</section>',
                '<note>給寫的人和' + U + '的一句話：你看了什麼、改了什麼</note>', '</review>', SAY_FMT);
        } else if (job.kind === 'check' && job.dest === 'place') {
            const d = b.drafts.find(x => x.id === job.draftId) || { title: '', notes: [] };
            L.push('【這班：挑毛病】', ((d.writer && d.writer.name) || '同事') + '寫了這塊新地方，你來挑毛病：', _placeWhat(U, d, ctx.book), planText(d));
            if (d.notes && d.notes.length) L.push('寫的人留言：' + d.notes.map(n => n.text).join('／'));
            if (d.idea && (d.idea.from || []).length) L.push('點子是從這些素材湊的（對照看有沒有換皮照搬）：', d.idea.from.map(m => '・' + m.text).join('\n'));
            const talk = d.talk || [];
            if (talk.length) L.push('寫之前大家討論過的（「' + U + '：」開頭的是' + U + '本人說的話）：', _talkText(talk, U));
            L.push('檢查：',
                '・跟整本書有沒有打架：錢、身體、大規矩、勢力；從「' + (d.near || '') + '」過去的走法跟書裡的路合不合',
                '・是不是寫成了一個獨立的世界（另外一套錢、另外一套身體、跟書沒關係），而不是這本書裡的一區',
                '・是不是寫成一份差事：等玩家來接的任務、收齊條件才開口的人、價目表',
                '・有沒有哪個人只是一個功能（給線索、擋路、發差事、簽字），沒有自己的日子和想要的東西',
                '・人跟人之間是不是寫成了交易、博弈、照規矩辦事',
                '・讀起來是不是某一張素材或某個已經交出去的那份換了名字' + (_sentText(b) ? '（已經交出去的：' + (b.world || []).filter(w => w && w.dest).slice(0, SENT_SHOW).map(w => w.title).join('、') + '）' : ''),
                '・有沒有哪段只寫了一句帶過；有沒有碰到素材界線' + (talk.some(t => t.role === 'rae') ? '；討論裡' + U + '說的有沒有照著寫' : ''),
                '・' + GENERIC_CHECK,
                '有問題就直接交改好的那一段：line 是一句話、body 是整段內容、way 是怎麼走過去（near 寫從哪個地方過去，照書裡的名字）。只放有改的，沒改的不要出現；整份都沒問題就只寫 note。',
                '格式：', '<review>', '<line>改好的一句話</line>', '<body>改好的整段</body>', '<way near="從哪個地方過去">改好的走法</way>',
                '<note>給寫的人和' + U + '的一句話：你看了什麼、改了什麼</note>', '</review>', SAY_FMT);
        } else if (job.kind === 'check' && job.dest === 'card') {
            const d = b.drafts.find(x => x.id === job.draftId) || { people: [], nodes: [], endings: [], notes: [] };
            L.push('【這班：挑毛病】', ((d.writer && d.writer.name) || '同事') + '寫了這張角色卡，你來挑毛病：', _cardWhat(U, d, ctx.book), planText(d));
            if (d.notes && d.notes.length) L.push('寫的人留言：' + d.notes.map(n => n.text).join('／'));
            if (d.idea && (d.idea.from || []).length) L.push('點子是從這些素材湊的（對照看有沒有換皮照搬）：', d.idea.from.map(m => '・' + m.text).join('\n'));
            const talk = d.talk || [];
            if (talk.length) L.push('寫之前大家討論過的（「' + U + '：」開頭的是' + U + '本人說的話）：', _talkText(talk, U));
            const OLD = 'old="原本的名字，只有改名才寫這格"';
            L.push('檢查：',
                '・跟整本書有沒有打架：錢、身體、規矩、勢力、地方；人是不是真的住在「' + d.place + '」',
                '・' + PERSON_LACK,
                '・有沒有岔路不管玩家怎麼做都只會走到同一個結果（換句話說的同一條路也算）',
                '・每個結局走不走得到；after、from 寫的名字跟岔路的名字對不對得上；有沒有岔路從開頭怎麼走都到不了',
                '・壞的結局是不是真的會發生，還是寫成最後一定會被救回來',
                '・有沒有哪個結局把整本書或這個地方寫沒了（這是他一件事的結局，書和地方要照樣在）',
                '・人物、岔路、結局、祕密之間有沒有矛盾；有沒有碰到素材界線' + (talk.some(t => t.role === 'rae') ? '；討論裡' + U + '說的有沒有照著寫' : ''),
                '・照這張卡演，會不會變成一條領取路線（' + SHAPE_NEED + '）；人物是不是寫成滿足某個條件才肯開口、才肯幫忙；祕密是不是寫成去哪裡查就找得到。有的話改那幾段',
                '・有沒有哪個人只是一個功能（給線索、擋路、發差事、簽字），沒有自己的日子和想要的東西',
                '・人跟人之間是不是寫成了交易、博弈、照規矩辦事',
                '・讀起來是不是某一張素材或某個已經交出去的那份換了名字' + (_sentText(b) ? '（已經交出去的：' + (b.world || []).filter(w => w && w.dest).slice(0, SENT_SHOW).map(w => w.title).join('、') + '）' : ''),
                '・' + GENERIC_CHECK, _coreCheck(d),
                '有問題就直接改那一段，寫改好的整段：沒改名的話 name 寫原本的名字、不寫 old；要改名字的話 name 寫新的、old 寫原本的。少了結局或岔路就補新的：name 寫新取的名字，不寫 old。',
                '只放有改的段落，沒改的整個不要出現，也不要寫「沒問題」當內容；整份都沒問題就只寫 note。',
                '格式：', '<review>', '<person name="名字" ' + OLD + '>改好的整段</person>',
                '<node name="名字" ' + OLD + ' after="接在哪個岔路後面，第一次碰到就可能遇上的寫開頭" when="什麼情況下會碰到">改好的整段</node>',
                '<ending name="名字" ' + OLD + ' kind="good、bad、surprise 三選一" from="從哪幾個岔路走到，用、隔開">改好的整段</ending>', '<secret>改好的祕密與真相</secret>',
                '<note>給寫的人和' + U + '的一句話：你看了什麼、改了什麼（不要寫出祕密和結局的內容：這句不會封起來，' + U + '當玩家時也看得到）</note>', '</review>', SAY_FMT);
        } else if (job.kind === 'check' && job.dest) {
            const d = b.drafts.find(x => x.id === job.draftId);
            L.push('【這班：挑毛病】', ((d && d.writer && d.writer.name) || '同事') + '寫了這份世界門的企劃書，你來挑毛病：', GATE_WHAT, d ? planText(d) : '');
            if (d && d.notes.length) L.push('寫的人留言：' + d.notes.map(n => n.text).join('／'));
            // 討論也給挑毛病的人看：下面要他對照「她在討論裡說的」，以前只給企劃書、他根本看不到（10-25 冷讀抓到）
            const talk = (d && d.talk) || [];
            if (talk.length) L.push('寫之前大家討論過的（「' + U + '：」開頭的是' + U + '本人說的話）：', _talkText(talk, U));
            const raeSaid = talk.some(t => t.role === 'rae');
            // 岔路、結局也照人物那樣用 old 改名；補新的就只寫 name（以前格式寫 name="原本的名字"，補新的不知道填什麼）
            const OLD = 'old="原本的名字，只有改名才寫這格"';
            L.push('檢查：',
                '・' + PERSON_LACK,
                '・同行旅人照不照這個要求：' + _travelerNeed(U) + '還沒寫同行旅人的話就補上。',
                '・有沒有岔路不管玩家怎麼做都只會走到同一個結果（換句話說的同一條路也算）',
                '・每個結局走不走得到：有沒有岔路或條件通往它',
                '・每個岔路的 after（接在哪個岔路後面）、每個結局的 from（從哪幾個岔路走到）有沒有寫、寫的名字跟岔路的名字對不對得上；有沒有岔路從開頭怎麼走都到不了',
                '・壞的結局是不是真的會發生，還是寫成最後一定會被救回來',
                '・人物、岔路、結局、祕密之間有沒有矛盾；有沒有碰到素材界線',
                '・照這份企劃演，會不會變成一條領取路線（' + SHAPE_NEED + '）；人物是不是寫成滿足某個條件才肯開口、才肯幫忙；祕密是不是寫成去哪裡查就找得到。有的話改那幾段',
                '・' + GENERIC_CHECK, _coreCheck(d),
                '・玩家是誰有沒有寫清楚、' + U + '自己想要什麼有沒有寫；是不是被寫成來辦一件差事、要交差的人，是的話改成' + U + '自己的牽扯' + (raeSaid ? '；討論裡' + U + '說想當什麼、想跟誰一起進去，企劃書有沒有照' + U + '說的（跟上面的要求衝突時以' + U + '說的為準）' : ''),
                '有問題就直接改那一段，寫改好的整段：沒改名的話 name 寫原本的名字、不寫 old；要改名字的話 name 寫新的、old 寫原本的。' +
                    '少了結局、岔路或同行旅人就補新的：name 寫新取的名字，不寫 old。種子有問題就整個 seed 重寫。',
                '只放有改的段落，沒改的整個不要出現，也不要寫「沒問題」當內容；整份都沒問題就只寫 note。',
                '格式：', '<review>', SEED_FMT, '<player>改好的玩家是誰</player>', '<person name="名字" ' + OLD + '>改好的整段</person>',
                '<traveler name="名字" ' + OLD + '>改好的整段</traveler>', '<node name="名字" ' + OLD + ' after="接在哪個岔路後面，一進來就碰得到寫開頭" when="什麼情況下會碰到">改好的整段</node>',
                '<ending name="名字" ' + OLD + ' kind="good、bad、surprise 三選一" from="從哪幾個岔路走到，用、隔開">改好的整段</ending>', '<secret>改好的祕密與真相</secret>',
                '<note>給寫的人和' + U + '的一句話：你看了什麼、改了什麼（不要寫出祕密和結局的內容：這句不會封起來，' + U + '當玩家時也看得到）</note>', '</review>', SAY_FMT);
        } else if (/^fin_/.test(job.kind)) {
            // 收尾：世界門借的那幾件照世界門的說明書寫（跟愛麗絲當場生的同一份），前面先講清楚這是哪份企劃的收尾
            const d = b.drafts.find(x => x.id === job.draftId) || { title: '', nodes: [], endings: [], people: [] };
            const step = job.kind.slice(4), K = ctx.kit || {}, B = d.built || {};
            const seed = d.seed || {}, text = (B.world && B.world.text) || '';
            const head = '【這班：收尾——' + FIN_NAME[step] + '】企劃書「' + d.title + '」寫好、挑過毛病了。收尾是把這個世界真的做出來：' +
                '交給愛麗絲以後她直接開門，不會再改，所以照企劃寫，企劃寫過的人物、岔路、結局、祕密都要對得上。';
            if (step === 'world') L.push(head, K.world.prompt(seed, d));
            else if (step === 'achv') L.push(head, K.achv.prompt(seed, text));
            else if (step === 'panel') L.push(head, K.panel.prompt(seed, text, B.art || {}));
            else if (step === 'theme') L.push(head, K.theme.prompt(seed, text, B.art || {}));
            else if (step === 'wcheck') {
                L.push('【這班：收尾——挑世界檔案的毛病】' + (B.worldByName || '同事') + '照企劃書寫好了這個世界的世界檔案，你對著企劃挑毛病：',
                    GATE_WHAT, '企劃書：', planText(d), '世界檔案：', text,
                    '檢查：', '・企劃寫的人物、玩家是誰、祕密，檔案裡有沒有寫錯、漏掉、互相矛盾；祕密有沒有被寫成大家都知道',
                    '・每個岔路「什麼情況下會碰到」需要的人、地方、勢力、條件，檔案裡有沒有；結局走不走得到',
                    '・規矩、地理前後有沒有對不上；有沒有哪節只寫了標題或一句話帶過',
                    '・有沒有哪節把世界寫成一份差事：玩家被寫成來辦事、按期交差的人，或人物寫成收齊條件才開口的櫃檯，或列了價目表、要算帳的數值',
                    '有問題就交那一整節改好的版本：n 寫那節標題上的中文數字（一到十），內容寫改好的整節（不用寫標題）。改的時候只動有問題的句子，其餘照原文抄，不要順手改寫法。' +
                        '一個問題牽到好幾節就每節各放一個 section。要補寫的內容要從企劃書和檔案其他節推得出來；推不出來的寫進 note。沒問題的節不要放；整份都沒問題就只寫 note。',
                    '格式：', '<review>', '<section n="三">改好的整節</section>', '<note>給寫的人和' + U + '的一句話：你看了什麼、改了什麼（不要寫出祕密和結局的內容：這句不會封起來，' + U + '當玩家時也看得到）</note>', '</review>', SAY_FMT);
            } else if (step === 'pv') {
                const bgm = (K.pv && K.pv.bgm) ? K.pv.bgm(seed) : [];
                L.push('【這班：收尾——宣傳片】企劃書「' + d.title + '」的世界做好了，你來寫這個世界的宣傳片。',
                    '這是 SN 官方在奧瑞亞放的新世界預告，像電影預告片：沒有對白、沒有人唱歌，只有一句一句的旁白字幕，每句配一個畫面，背景放一首音樂。' +
                        '奧瑞亞的人在手機上搜尋這個世界時會看到它；' + U + '還沒進去玩，看到的就是這支。',
                    GATE_WHAT, '企劃方向：' + (d.front || ''), d.player ? '玩家是誰：' + d.player : '', text ? '世界檔案（節錄）：\n' + text.slice(0, 2400) : '',
                    '・旁白剛好 4 句，照順序講：這是什麼地方；這裡跟別處不一樣的規矩；為什麼值得去；一點危險或懸念。每句 26 個字以內，念得出來、看一眼就懂。',
                    '・不要劇透：岔路怎麼走、會碰上誰、結局、祕密與真相都不寫，只寫一進去就看得到、聽得到的東西。',
                    '・每句配一個畫面，寫在 img：用英文寫一句給畫圖的人看的描述（地點、時間、天氣和光線、畫面裡有什麼）。可以有遠處的人群或背影，不要畫企劃裡哪個人物的臉，畫面裡不要有字。' +
                        '四個畫面是同一個世界、同一種畫風，地點和遠近要有變化。',
                    bgm.length ? '・bgm：從這份清單挑一首當配樂（只看曲名判斷氣氛，一字不差照抄）：' + bgm.join('、') : '・bgm：沒有清單可挑，這格留空。',
                    '・note：給' + U + '的一句話（不要寫出祕密和結局的內容：這句不會封起來）。',
                    '格式：', '<pv bgm="曲名">', '<shot img="English description of the picture">旁白一句</shot>', '（一共四個 shot，照旁白的順序）', '<note>一句話</note>', '</pv>', SAY_FMT);
            } else if (step === 'pvart') {
                // 只有阿洛（宿舍的 Codex）值班時才會送這一份：叫他用自己的畫圖工具畫；別人值班由奧瑞亞自己畫，不叫模型（_pvArtShift）
                const pv = B.pv || { shots: [] };
                const n = pv.shots.length;
                L.push('【這班：收尾——宣傳片的畫面】' + (pv.byName || '同事') + '寫好了「' + d.title + '」這個世界的宣傳片：像電影預告，一句旁白配一個畫面。你用你的畫圖工具把這 ' + n + ' 個畫面畫出來。',
                    '・照下面的順序一張一張畫，一個畫面一張，總共 ' + n + ' 張，不要多畫、不要重畫同一張：系統照畫出來的先後把圖對到旁白。',
                    '・每張都是橫的 16:9，同一個世界、同一種畫風，像電影預告的畫面；畫面裡不要有任何文字、字幕、浮水印。',
                    '・畫出來就好，不用另外存檔或搬檔案。',
                    pv.shots.map((s, i) => (i + 1) + '. 畫面：' + s.img + '\n   （配的旁白：' + s.text + '）').join('\n'),
                    '畫完回：', '<pvart n="畫了幾張">一句話</pvart>', SAY_FMT);
            } else if (step === 'vars') {
                L.push('【這班：收尾——狀態欄和旅人提示】企劃書「' + d.title + '」寫好了，你來設計這個世界的狀態欄，再寫一段旅人提示。',
                    '狀態欄是劇情進行時，每一章有人照實際發生的事更新的幾格，' + U + '在狀態面板上看得到，寫正文的 AI 每一輪也看得到。',
                    GATE_WHAT, '企劃書：', planText(d), text ? '世界檔案（節錄）：\n' + text.slice(0, 2400) : '',
                    '・var：3～' + CAPS.VARS + ' 格，挑這個世界真的要盯的事：人和人之間、人和玩家之間發生過的事（誰欠誰、站在哪邊、說破了沒，不是分數），祕密有誰知道了，這裡的人自己在忙的事走到哪一步。',
                    '・這幾格每個世界本來就有，不要再做：所在世界、本趟目標、貨幣、角色狀態（每個角色的形態、外貌、身分、好感度）。',
                    '・' + U + '看得到狀態面板：祕密那種格子只記「誰知道了」，不要把祕密的內容寫進格子。',
                    '・type 寫 string（一句話）、number（一個數字）或 object（好幾項，例如每個人各記一個值）。default 寫一開始的樣子，裡面不要用雙引號；object 的 default 寫成「項目: 值；項目: 值」。',
                    '・內容寫：這格記什麼、什麼時候改、怎麼改。只記已經發生的事，不要寫成接下來應該發生什麼。',
                    '・hint：旅人提示。跟' + U + '同一趟進去的同行旅人，是愛麗絲每次照這個世界隨機召集的奧瑞亞人，你不用寫出具體的人，寫提示就好：' +
                        '什麼類型的奧瑞亞人會想報名這個世界、為什麼；哪幾種人會讓企劃的岔路或結局變得不一樣。寫類型，不要寫名字和身世，兩三句。',
                    '・note：給' + U + '的一句話（不要寫出祕密和結局的內容：這句不會封起來）。',
                    '格式：', '<vars>', '<var name="這格叫什麼" type="string、number、object 三選一" default="一開始的樣子">記什麼、什麼時候改、怎麼改</var>', '<hint>旅人提示</hint>', '<note>一句話</note>', '</vars>', win.OS_AVS.furnacePresets.prompt, SAY_FMT);
            }
        } else if (job.kind === 'check') {
            const d = b.drafts.find(x => x.id === job.draftId);
            L.push('【這班：挑毛病】', ((d && d.writer && d.writer.name) || '同事') + '寫了這份稿，你來挑毛病：', d ? _draftText(d) : '');
            if (d && d.notes.length) L.push('寫稿的人留言：' + d.notes.map(n => n.text).join('／'));
            L.push('世界書裡可能有關的條目：', _refsText(refs),
                '檢查：跟現有世界書有沒有打架、有沒有寫死會發生的事件、有沒有碰到素材界線、條目之間有沒有矛盾、' +
                    '人物條目有沒有缺背景（名字或外號、住在哪一區、靠什麼過活、從哪裡來、怎麼變成現在這樣、個性跟說話的樣子、跟誰有牽扯、想要什麼或怕什麼；缺的照稿裡已經有的東西補上，不跟它打架）。',
                '有問題就直接改那一條（name 跟原本一模一樣，內容寫改好的整條）；沒問題就不用放 entry。',
                '格式：', '<review>', '<entry kind="種類" name="原本的標題" keys="詞,詞">改好的整條內容</entry>',
                '<note>給寫稿的人和' + U + '的一句話：你看了什麼、改了什麼</note>', '</review>', SAY_FMT);
        }
        return [{ role: 'system', content: sys }, { role: 'user', content: L.filter(x => x !== '').join('\n') }];
    }

    // 夜班只共享角色卡格式與呼叫器，不讀日班的值班表、素材或討論串。
    function nightWriters() {
        return _roomResidents().filter(r => r && r.id && (r.provider === 'xiaoji' || (r.provider === 'deepseek' && r.api)))
            .map(r => ({ id: r.id, name: r.name, type: r.provider === 'xiaoji' ? 'xiaoji' : 'dorm' }));
    }
    // 夜間請求不經過一般住戶的工具迴圈。舊橋未支援時直接停止。
    async function nightRequest(id, op, payload, signal) {
        const cfg = _g('ClaudeTerminal')?.getConfig?.();
        if (!cfg?.url || !cfg.key) throw new Error('請先連接宿舍的橋。');
        const base = cfg.url.replace(/\/v1\/chat\/completions\/?$/, '').replace(/\/+$/, '');
        const r = await win.fetch(base + '/v1/sn-night', {
            method: 'POST', signal, redirect: 'error', cache: 'no-store',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.key },
            body: JSON.stringify({ ...payload, id, op }),
        });
        if (r.status === 404 || r.status === 405) throw new Error('橋還不支援夜間隔離，請更新並重啟 cc-bridge。');
        if (!r.headers.get('content-type')?.includes('application/json')) throw new Error('隔離通道沒有回應。');
        const data = await r.json();
        if (!r.ok) throw new Error(typeof data.error === 'string' ? data.error : '夜間隔離請求失敗。');
        return data;
    }
    async function writeNight({ uid, place, writer, topic }) {
        const G = _g('OS_WORLDGATE');
        const bk = (await G.nightBooks()).find(b => b.uid === uid);
        const who = nightWriters().find(w => w.id === writer);
        if (!bk || !bk.places.includes(place) || !who) throw new Error('請重新選擇夜間書、地點與值班小機。');
        if (bk.cards.length >= bk.limit) throw new Error('這本書的委託已滿。');
        const board = emptyBoard();
        const job = { kind: 'plan', dest: 'card', ideaId: _mkId('night') };
        const idea = { id: job.ideaId, dest: 'card', place, book: { uid, name: bk.name }, text: topic };
        board.ideas.push(idea);
        const lives = bk.cards.map(c => ({ place: c.place, names: c.people.map(p => p.name) }));
        const msgs = buildMessages(job, who, board, [], '玩家', { night: true, book: { name: bk.name, text: bk.text, lives } });
        let raw;
        if (who.type === 'xiaoji') {
            const X = _g('OS_XIAOJI'), rec = await X.get(who.id);
            if (!rec) throw new Error('找不到小機門卡。');
            who.conn = X.connConfig(rec);
            if (rec.conn && !['route', 'main', 'sec'].includes(rec.conn) && who.conn.config._channel !== rec.conn) {
                throw new Error('指定通道已失效，請先更新小機門卡。');
            }
            raw = await _callXiaoji(who, msgs, 'plan');
        } else {
            const result = await _withTimeout(_cfg.DORM_TIMEOUT, signal =>
                nightRequest(who.id, 'order', { messages: msgs }, signal));
            raw = result.reply;
        }
        const parsed = parseReply(raw, job, {});
        if (!parsed.ok) throw new Error(parsed.why || '事件格式不完整。');
        const card = cardOf({ ...idea, ...parsed.plan, writer: who });
        const delivered = await G.receiveCard(card);
        if (!delivered.ok) throw new Error(delivered.why);
        return card.id;
    }

    // ── 資料（OS_DB 通用資料，不升版）──────────────────────────────
    // autoHatch＝孵化交給主幹（值班兩格）；guests＝小助手名單（白名單）：討論那幾班，值班的人講完，挑一位還沒在這個點子講過話的插一段（一班多一通）
    const GUEST_MAX = 6;
    const DEF_STAFF = { slots: [null, null], guests: [], autoHatch: true, times: ['12:00', '20:00'], next: 0, on: false, lastAt: 0, running: 0, runningJob: '', runningWho: '', lastVisit: 0, unread: false, says: {}, fail: null };
    const RUN_STALE = 20 * 60000;   // 「上班中」超過這麼久當作沒在跑（分頁中途被關）。要比每一種逾時都長（阿洛畫宣傳片那件最長，15 分鐘）
    const _cfg = { XIAOJI_TIMEOUT: 180000, XIAOJI_LONG_TIMEOUT: 480000, DORM_TIMEOUT: 480000, DORM_ART_TIMEOUT: 900000, VIDEO_TIMEOUT: 240000, YT_TIMEOUT: 30000 };
    const VIDEO_TASK = 'sn_board_video';   // 名冊 LLM_TASKS 那一列「白板看影片／讀歌詞」
    const _listeners = new Set();
    function _emit() { _listeners.forEach(f => { try { f(); } catch (e) {} }); }
    function onChange(f) { _listeners.add(f); return () => _listeners.delete(f); }
    function _DB() { const D = _g('OS_DB'); if (!D || !D.getAppData || !D.saveAppData) throw new Error('資料庫還沒好'); return D; }
    async function _get(key, def) { const v = await _DB().getAppData(APP, key); return v == null ? def : v; }
    async function _set(key, v) { await _DB().saveAppData(APP, key, v); }
    function _locks() { return (win.navigator && win.navigator.locks) || (typeof navigator !== 'undefined' && navigator.locks) || null; }
    function _lockData(fn) { const L = _locks(); return (L && L.request) ? L.request('aurelia_sn_board_data', () => fn()) : fn(); }
    function _TS() { const C = _g('OS_CAFE_STAFF'); return (C && C.times) || null; }
    function _normTimes(t) { const T = _TS(); return T ? T.normTimes(t) : (Array.isArray(t) ? t : []); }

    async function getStaff() {
        let v = null;
        try { v = await _get('staff', null); } catch (e) {}
        const o = Object.assign({}, DEF_STAFF, (v && typeof v === 'object') ? v : {});
        o.slots = [0, 1].map(i => (Array.isArray(o.slots) && o.slots[i]) || null);
        o.guests = (Array.isArray(o.guests) ? o.guests : []).filter(g => g && g.id && g.type).slice(0, GUEST_MAX);
        o.autoHatch = o.autoHatch !== false;
        o.times = _normTimes(o.times);
        return o;
    }
    async function saveStaff(patch) {
        const v = await _get('staff', null);   // 讀不到就丟錯：別拿預設值蓋掉她排好的班
        const next = Object.assign({}, DEF_STAFF, (v && typeof v === 'object') ? v : {}, patch || {});
        next.times = _normTimes(next.times);
        await _set('staff', next);
        _emit();
        return next;
    }
    // 「等妳看」幾份：大廳地點卡那行字讀這個；份數一變就通知大廳只改那行（lobby_places 聽 lobby-place-who）
    let _waitCache = 0;
    function _countWait(b) {
        const n = b.drafts.filter(d => d.state === 'wait').length;
        if (n === _waitCache) return;
        _waitCache = n;
        try { win.dispatchEvent(typeof CustomEvent === 'function' ? new CustomEvent('lobby-place-who') : { type: 'lobby-place-who' }); } catch (e) {}
    }
    async function getBoard() { const b = normBoard(await _get('board', null)); _countWait(b); return b; }
    async function saveBoard(b) { await _set('board', b); _countWait(b); _emit(); return b; }
    function waitingNow() { return _waitCache; }
    async function shifts() { try { return (await _get('shifts', [])) || []; } catch (e) { return []; } }
    async function _logShift(rec) {
        try { const arr = (await _get('shifts', [])) || []; arr.unshift(rec); await _set('shifts', arr.slice(0, CAPS.SHIFTS)); } catch (e) {}
    }

    // 她的動作：一律「鎖住→重讀→改→寫」
    function _edit(fn) {
        return _lockData(async () => {
            const b = await getBoard();
            const r = fn(b, Date.now());
            if (!r || !r.ok) return r || { ok: false, why: '沒改成' };
            await saveBoard(r.board);
            return { ok: true };
        });
    }
    const act = {
        addMaterial: text => _edit((b, now) => addMaterial(b, text, now)),
        dropMaterial: o => dropMaterial(o),
        hatch: (id, dest, where) => _edit(b => hatch(b, id, dest, where)),
        pick: id => _edit((b, now) => pickIdea(b, id, now)),
        unpick: id => _edit(b => unpickIdea(b, id)),
        order: o => _edit((b, now) => addOrder(b, o, now)),
        setThemes: list => _edit(b => setThemes(b, list)),
        talk: (id, text) => _edit((b, now) => addTalk(b, id, text, now)),
        redo: (id, reason) => _edit((b, now) => redo(b, id, reason, now)),
        drop: (kind, id) => _edit((b, now) => drop(b, kind, id, now)),
        peek: id => _edit(b => { const d = b.drafts.find(x => x.id === id); if (!d) return { ok: false, why: '找不到這份稿' }; d.peeked = true; return { ok: true, board: b }; }),
        seen: id => _edit(b => { const w = b.world.find(x => x.id === id); if (!w || w.seen !== false) return { ok: false }; w.seen = true; return { ok: true, board: b }; }),
    };
    // 打開白板：沒睡著才記「來過」；睡著了要她按叫醒（讓她看到它睡過）
    async function visit() {
        const st = await getStaff();
        if (isAsleep(st, Date.now())) return { asleep: true, st };
        return { asleep: false, st: await saveStaff({ lastVisit: Date.now() }) };
    }
    // 叫醒＝從現在開始排班：睡著那段錯過的不補（不然一叫醒就馬上花一通）
    async function wake() { const st = await getStaff(); return saveStaff({ lastVisit: Date.now(), lastAt: Math.max(st.lastAt || 0, Date.now()) }); }

    // ── 值班名單：小機（宿舍名冊 provider=xiaoji）＋宿舍住戶（claude、codex、deepseek，含 API 住戶）──
    function _roomResidents() {
        try {
            const cfg = JSON.parse((win.localStorage || localStorage).getItem('os_claude_room_config') || 'null');
            return (cfg && Array.isArray(cfg.residents)) ? cfg.residents : [];
        } catch (e) { return []; }
    }
    function _dormReady() {
        const CT = _g('ClaudeTerminal');
        try { const c = CT && CT.getConfig ? CT.getConfig() : null; return !!(c && c.url && c.key && CT.sendAs); } catch (e) { return false; }
    }
    async function candidates() {
        const out = { xiaoji: [], dorm: [], dormReady: _dormReady() };
        const X = _g('OS_XIAOJI');
        for (const r of _roomResidents()) {
            if (!r || !r.id) continue;
            const prov = r.provider || 'claude';
            if (prov === 'xiaoji') {
                let base = 'hamster';
                try { if (X && X.get) base = X.bodyOf(await X.get(r.id)); } catch (e) {}
                out.xiaoji.push({ type: 'xiaoji', id: r.id, name: r.name || '小機', base });
            } else if (prov === 'claude' || prov === 'codex' || prov === 'deepseek') {
                // 宿舍門卡只給景明用鯨魚，API 住戶沿用插頭圖示。
                const base = prov === 'deepseek' ? (r.api ? 'plug' : 'whale') : (prov === 'codex' ? 'lorde' : 'crab');
                out.dorm.push({ type: 'dorm', id: r.id, name: r.name || '住戶', base });
            }
        }
        return out;
    }
    async function setSlot(i, pick) {
        const st = await getStaff();
        const other = st.slots[1 - i];
        if (pick && other && other.id === pick.id) return { ok: false, why: '他已經在另一格了' };
        const slots = st.slots.slice();
        slots[i] = pick ? { type: pick.type, id: pick.id, name: pick.name, base: pick.base } : null;
        const any = slots.some(Boolean), had = st.slots.some(Boolean);
        // 挑人那一刻不補已經過了的時間（不然一挑就馬上花一通）
        await saveStaff({ slots, on: any ? (had ? st.on : true) : false, lastAt: Math.max(st.lastAt || 0, Date.now()), next: Math.max(0, nextSlot(slots, st.next)) });
        return { ok: true };
    }
    function setOn(on) { return saveStaff({ on: !!on, lastAt: Date.now() }); }
    function setAutoHatch(on) { return saveStaff({ autoHatch: !!on }); }
    // 小助手名單：開放／收回一位（值班那兩格的人不用另外開）
    async function toggleGuest(pick) {
        const st = await getStaff();
        if (!pick || !pick.id) return { ok: false, why: '找不到這位' };
        const has = st.guests.some(g => g.id === pick.id && g.type === pick.type);
        if (!has && st.guests.length >= GUEST_MAX) return { ok: false, why: '小助手最多 ' + GUEST_MAX + ' 位' };
        const guests = has ? st.guests.filter(g => !(g.id === pick.id && g.type === pick.type))
            : st.guests.concat([{ type: pick.type, id: pick.id, name: pick.name, base: pick.base }]);
        await saveStaff({ guests });
        return { ok: true, on: !has };
    }
    // 這一段討論問哪位小助手：名單上、不在值班那兩格、還沒在這個點子講過話的，隨機一位；宿舍住戶額度到上限的跳過
    async function _guestFor(st, idea) {
        const spoke = new Set((idea && idea.talk || []).map(t => t.by).concat((idea && idea.helperPass) || []));   // 講過、或說過不接的都不再找
        const slotIds = st.slots.filter(Boolean).map(p => p.id);
        const pool = st.guests.filter(g => slotIds.indexOf(g.id) < 0 && !spoke.has(g.id));
        while (pool.length) {
            const g = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
            if (g.type === 'dorm' && _dormProvider(g) !== 'deepseek' && await _dormParked(g.id)) continue;
            return g;
        }
        return null;
    }
    async function setTimes(times) { const st = await getStaff(); return saveStaff({ times, lastAt: Math.max(st.lastAt || 0, Date.now()) }); }

    // 上班當下找人：還在不在、用什麼身分說話、走哪條
    async function resolve(pick) {
        if (!pick) return null;
        const c = await candidates();
        const me = (pick.type === 'xiaoji' ? c.xiaoji : c.dorm).find(x => x.id === pick.id);
        if (!me) return null;
        const X = _g('OS_XIAOJI');
        const user = (X && X.USER) || '她';
        if (me.type === 'dorm') return Object.assign({}, me, { sys: '', user });
        const MEM = _g('OS_XIAOJI_MEM');
        if (!X || !X.get || !X.connConfig) return null;
        const rec = await X.get(me.id);
        const bodyName = ((X.BODIES || []).find(b => b.id === X.bodyOf(rec)) || {}).name || '';
        let lines = '';
        try { if (MEM && MEM.personaLines) lines = await MEM.personaLines(me.id); } catch (e) {}
        const sys = '你是' + me.name + '，' + (bodyName ? '一隻' + bodyName + '樣子的' : '') + '小 AI，住在奧瑞亞的宿舍。' +
            (rec && rec.about ? '\n' + user + '對你的描述：' + String(rec.about).slice(0, 300) : '') + (lines ? '\n' + lines : '');
        return Object.assign({}, me, { sys, conn: X.connConfig(rec), user });
    }
    // 臉、站姿：一律畫成他現在的打扮（10-10：以前畫成預設形象）
    //   衣服：小機＝它在宿舍衣櫃換的（OS_XIAOJI 存檔的 wear，RoomWear.client 轉）；宿舍住戶＝橋上那份（房間的 DormPanel.wearOf）。
    //   頭像＝畫一格裁掉空白（同宿舍門卡）；站在 32 樓場景那張再描一圈框（同書咖店員）。小螃蟹沒打扮過用預設臉（同門卡）。
    //   五分鐘內同一位不重畫（白板開著時每次重畫都會來要）。
    const LOOK_TTL = 5 * 60000;
    const _lookMemo = new Map();   // type:id → { at, face, look }
    async function _wearFor(pick) {
        try {
            if (pick.type === 'xiaoji') {
                const X = _g('OS_XIAOJI'), RW = _g('RoomWear');
                const rec = (X && X.get) ? await X.get(pick.id) : null;
                return (RW && RW.client && rec && rec.wear) ? RW.client(rec.wear) : null;
            }
            const D = _g('DormPanel');
            return (D && D.wearOf) ? ((await D.wearOf(pick.id)) || null) : null;
        } catch (e) { return null; }
    }
    async function _draw(pick, outlined) {
        const CP = _g('ClawdPortrait'), CS = _g('OS_CAFE_STAFF');
        if (!pick || pick.base === 'plug') return '';
        if (!outlined && pick.base === 'whale' && CP && CP.faceOf) return CP.faceOf('whale');
        if (!CP || !CP.renderStill || !CP.crop) return '';
        const key = pick.type + ':' + pick.id, slot = outlined ? 'look' : 'face';
        const m = _lookMemo.get(key);
        const fresh = m && Date.now() - m.at < LOOK_TTL;
        if (fresh && m[slot]) return m[slot];
        const base = pick.base || (pick.type === 'xiaoji' ? 'hamster' : 'crab');
        const wear = base === 'whale' ? null : await _wearFor(pick);
        let url = '';
        if (!outlined && base === 'crab' && !(wear && wear.own)) {
            try { url = (CP.faceOf && (await CP.faceOf(base))) || ''; } catch (e) {}
        } else {
            const paint = async w => {
                const cv = (win.document || document).createElement('canvas');
                await CP.renderStill(cv, w, 'idle', 1, base);
                return CP.crop(outlined && CS && CS.outline ? CS.outline(cv) : cv) || '';
            };
            try { url = await paint(wear); } catch (e) { try { url = await paint(null); } catch (e2) {} }   // 那套衣服畫不出來就畫沒打扮的
        }
        const nm = fresh ? m : { at: Date.now() };
        nm[slot] = url;
        _lookMemo.set(key, nm);
        return url;
    }
    function faceOf(pick) { return _draw(pick, false); }
    function lookOf(pick) { return _draw(pick, true); }

    // ── 世界書裡跟這件事有關的條目（世界門那三本＋白板那本；字面找，最多 8 條）──
    function _pwa() { try { const A = _g('OS_API'); return !!(A && A.isStandalone && A.isStandalone()); } catch (e) { return false; } }
    function _lb() { return _pwa() ? ((_g('OS_WORLDBOOK') || {}).lorebookApi || null) : (_g('TavernHelper') || null); }
    function _fold(s) { const T = _g('OS_AURELIA_TOOLS'); return (T && T.fold) ? T.fold(s) : String(s == null ? '' : s).toLowerCase(); }
    async function worldRefs(terms) {
        const A = _lb();
        const ts = Array.from(new Set((terms || []).map(_one).filter(t => t.length >= 2))).slice(0, 12).map(_fold);
        if (!A || !A.getLorebookEntries || !ts.length) return [];
        const hits = [];
        for (const book of REF_BOOKS) {
            let es = [];
            try { es = (await A.getLorebookEntries(book)) || []; } catch (e) {}
            es.forEach(e => {
                if (!e || e.enabled === false) return;
                const hay = _fold((e.comment || '') + ' ' + (Array.isArray(e.keys) ? e.keys.join(',') : String(e.keys || '')) + ' ' + (e.content || ''));
                const n = ts.filter(t => hay.indexOf(t) >= 0).length;
                if (n) hits.push({ book, title: e.comment || '', content: String(e.content || ''), n });
            });
        }
        return pickRefs(hits);
    }
    // 上班須知：照條目名找（空白、大小寫不計），【奧瑞亞-視差】先找；關著的條目也算。世界書讀不到、沒這條都回空字串
    async function shiftBrief() {
        const A = _lb();
        if (!A || !A.getLorebookEntries) return '';
        const want = _fold(BRIEF_TITLE).replace(/\s+/g, '');
        const books = ['【奧瑞亞-視差】'].concat(REF_BOOKS.filter(x => x !== '【奧瑞亞-視差】'));
        for (const book of books) {
            let es = [];
            try { es = (await A.getLorebookEntries(book)) || []; } catch (e) {}
            const hit = es.find(e => e && _fold(e.comment || '').replace(/\s+/g, '').indexOf(want) >= 0 && String(e.content || '').trim());
            if (hit) return _cutBlock(hit.content, LEN.BRIEF);
        }
        return '';
    }

    // 世界門檔案庫裡已經有的世界名（＋還沒展開的白板企劃）：寫企劃書時別撞名。世界門沒載好就算了
    async function _gateNames() {
        const G = _g('OS_WORLDGATE');
        try { return (G && G.usedNames) ? ((await G.usedNames()) || []).slice(0, 20) : []; } catch (e) { return []; }
    }
    // 收尾借的世界門說明書（世界檔案、旅人、成就、結束畫面、主題）。世界門沒載好＝null，收尾那份先留著
    function _kit() {
        const G = _g('OS_WORLDGATE');
        try { return (G && G.snKit) ? G.snKit() : null; } catch (e) { return null; }
    }

    // ── 叫人 ──
    function _withTimeout(ms, run) {
        const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        return new Promise((resolve, reject) => {
            let over = false;
            const timer = setTimeout(() => { over = true; try { if (ctrl) ctrl.abort(); } catch (e) {} reject(new Error('逾時')); }, ms);
            Promise.resolve().then(() => run(ctrl ? ctrl.signal : undefined)).then(
                v => { if (over) return; clearTimeout(timer); resolve(v); },
                e => { if (over) return; clearTimeout(timer); reject(e); });
        });
    }
    // 🧠 Claude 原生、Gemini 原生每一班都拉到這麼高：這一代不送思考參數也會先想，想的也算在上限裡。
    //   10-29 官方 API 實測寫一份企劃書：Sonnet 5.5 想了 2.2 萬、總共 2.8 萬，Haiku 5.5 總共 1.4 萬——8192 一定被切；
    //   討論、剪素材這種短的，門卡預設 1000～2000 也會被想光（世界門抽種子同一個坑）。只按真的寫出來的字算錢，開高不多花。
    //   OpenAI 相容那條不拉：常接 DeepSeek 這種上限 8192 的站，填超過會被退件。
    const THINK_ROOM = 48000;
    function _callXiaoji(who, msgs, kind) {
        const A = _g('OS_API');
        if (!A || !A.chat) return Promise.reject(new Error('沒有模型可以叫'));
        const config = Object.assign({}, who.conn.config, { route: 'sn_board' });
        // 寫稿、挑毛病要整份交回來（最多 8 條、每條上千字）：門卡預設 1000～2000 會被切掉 → 至少 8192（同 chatMain）
        const long = kind === 'write' || kind === 'check' || kind === 'plan' || /^fin_/.test(kind || '');   // 收尾那幾件都是整份交回來的大件
        const mt = parseInt(config.maxTokens, 10);
        const old = long ? Math.max(isNaN(mt) ? 0 : mt, 8192) : mt;   // 沒有思考位子時本來會送的
        const fmt = String(config.apiFormat || 'openai');
        const need = (fmt === 'anthropic' || fmt === 'gemini') ? THINK_ROOM : (long ? 8192 : 0);
        let lifted = false;
        if (need && (isNaN(mt) || mt < need)) { config.maxTokens = need; lifted = need !== old; }
        // 長活連想帶寫要四、五分鐘（2.8 萬字約 100 字／秒），三分鐘就掐會白跑一趟：放到跟宿舍住戶一樣（RUN_STALE 十分鐘還是比它長）
        const go = cfg => _withTimeout(long ? _cfg.XIAOJI_LONG_TIMEOUT : _cfg.XIAOJI_TIMEOUT, signal => new Promise((res, rej) => {
            A.chat(msgs, cfg, null, t => res(t), e => rej(e),
                Object.assign({}, who.conn.options, { label: '白板值班', keepCodeFences: true, signal }));   // 🚨 第六格就是 options
        }));
        return go(config).catch(e => {
            // 舊型號寫不到這麼長（Opus 4.1 只到 32000、Gemini 2.0 只到 8192），拉高的上限會被退件 → 照原本的上限再送一次（同世界門）
            if (!lifted || !/max_tokens|max.?output.?tokens|output tokens/i.test(String((e && e.message) || e))) throw e;
            return go(Object.assign({}, config, { maxTokens: isNaN(old) ? undefined : old }));
        });
    }
    function _callDorm(who, msgs) {
        const CT = _g('ClaudeTerminal');
        if (!CT || !CT.sendAs) return Promise.reject(new Error('宿舍還沒載入'));
        return _withTimeout(_cfg.DORM_TIMEOUT, signal => CT.sendAs(who.id, msgs, { signal }).then(r => (r && r.reply) || ''));
    }
    // 連畫出來的圖一起拿（阿洛用畫圖工具時，橋會把他這回合新畫的圖附在回覆裡；房間太舊的 sendAs 不交圖＝拿到空的，照樣退回奧瑞亞自己畫）
    function _callDormFull(who, msgs, ms) {
        const CT = _g('ClaudeTerminal');
        if (!CT || !CT.sendAs) return Promise.reject(new Error('宿舍還沒載入'));
        return _withTimeout(ms || _cfg.DORM_TIMEOUT, signal => CT.sendAs(who.id, msgs, { signal }).then(r => ({ reply: (r && r.reply) || '', images: (r && Array.isArray(r.images)) ? r.images : [] })));
    }
    function _dormProvider(who) {
        if (!who || who.type !== 'dorm') return '';
        const r = _roomResidents().find(x => x && x.id === who.id);
        return r && r.provider;
    }
    // 🎞 收尾——宣傳片的畫面：阿洛（宿舍的 Codex）值班就請他用自己的畫圖工具畫（用他那邊的額度）；
    //   他沒畫成、少畫的格，或值班的是別人 → 奧瑞亞照每句的畫面描述自己畫（生圖名冊「世界宣傳片」那列，走使用者的接口）。
    //   畫成幾張都算這件做完（沒圖的那句播的時候用概念圖），不為了圖卡住整份收尾。回跟 parseReply 一樣的形狀
    async function _pvArtShift(job, who, board, ctx) {
        const K = ctx && ctx.kit && ctx.kit.pv;
        const d = board.drafts.find(x => x.id === job.draftId) || {};
        const shots = (d.built && d.built.pv && d.built.pv.shots) || [];
        let imgs = [], reply = '';
        const by = [];
        if (_dormProvider(who) === 'codex') {
            try {
                const r = await _callDormFull(who, buildMessages(job, who, board, [], who.user, ctx), _cfg.DORM_ART_TIMEOUT);
                reply = r.reply;
                const got = r.images.slice(0, shots.length);
                for (let i = 0; i < got.length; i++) {
                    const src = (got[i] && (got[i].thumb || got[i].data)) || '';   // 房間交來的是縮好的 thumb（長邊 1280 的 JPEG）；舊的寫法是 data
                    imgs[i] = (K && K.shrink) ? await K.shrink(src) : src;
                }
                if (imgs.some(Boolean)) by.push(who.name);
            } catch (e) { console.warn('[SNBoard] ' + who.name + '沒畫成宣傳片畫面，改由奧瑞亞自己畫', (e && e.message) || e); }
        }
        const had = imgs.filter(Boolean).length;
        if (K && K.draw && had < shots.length) {
            imgs = await K.draw(shots, imgs);
            if (imgs.filter(Boolean).length > had) by.push('奧瑞亞');
        }
        if (K && K.save) await K.save(job.draftId, imgs);
        const s = _tag(String(reply || ''), 'say');
        return { reply, p: { ok: true, fin: { value: { n: imgs.filter(Boolean).length, of: shots.length, by: by.join('、') }, note: '' }, say: s ? _cut(_plain(s.body), LEN.SAY) : '' } };
    }
    // 橋停著哪一池（會員額度到上限，重置前背景都不叫；橋的 /v1/quota 給 parked 跟 rid_account）。
    // 停著回幾點（同一天「19:00」、跨天「10/14 15:00」）；橋沒開、舊橋沒這兩欄都回 null＝照舊叫
    async function _dormParked(rid) {
        const CT = _g('ClaudeTerminal');
        let c = null;
        try { c = CT && CT.getConfig ? CT.getConfig() : null; } catch (e) {}
        const f = win.fetch || (typeof fetch !== 'undefined' ? fetch : null);
        if (!c || !c.url || !c.key || !f) return null;
        const base = String(c.url).replace(/\/v1\/chat\/completions\/?$/, '');
        try {
            const r = await _withTimeout(_cfg.YT_TIMEOUT, signal => f.call(win, base + '/v1/quota', { headers: { Authorization: 'Bearer ' + c.key }, signal }));
            if (!r || !r.ok) return null;
            const j = await r.json();
            const acct = j && j.rid_account && j.rid_account[rid];
            const p = acct && j.parked && j.parked[acct];
            if (!p || !(p.until * 1000 > Date.now())) return null;
            const d = new Date(p.until * 1000), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
            return d.toDateString() === new Date().toDateString() ? hm : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
        } catch (e) { return null; }
    }
    // 宿舍住戶最近的時間線（橋的 /v1/wakes/timeline：跟他自己醒來時附的同一段，一週內最多 20 筆）。
    // 11-09 SN 也補上（出門去論壇帶回來的可以做文章）——以前值班那通看不到他醒來、上論壇做了什麼。
    // 拿不到（橋沒開、舊橋沒這個口）回空字串＝這班照舊不附
    async function _dormTimeline(rid) {
        const CT = _g('ClaudeTerminal');
        let c = null;
        try { c = CT && CT.getConfig ? CT.getConfig() : null; } catch (e) {}
        const f = win.fetch || (typeof fetch !== 'undefined' ? fetch : null);
        if (!rid || !c || !c.url || !c.key || !f) return '';
        const base = String(c.url).replace(/\/v1\/chat\/completions\/?$/, '');
        try {
            const r = await _withTimeout(_cfg.YT_TIMEOUT, signal => f.call(win, base + '/v1/wakes/timeline?rid=' + encodeURIComponent(rid), { headers: { Authorization: 'Bearer ' + c.key }, signal }));
            if (!r || !r.ok) return '';
            const j = await r.json();
            return (j && typeof j.text === 'string') ? j.text.trim() : '';
        } catch (e) { return ''; }
    }
    // 外面寄來的素材信（橋的 /v1/news/materials：新到舊、最近 60 天）。跟時間線同一套連線設定，誰值班都拿；
    //   拿不到（沒設橋、舊橋沒這個口回 404、逾時）回空陣列＝這班照舊從自己的經歷剪
    async function _newsMaterials(limit) {
        const CT = _g('ClaudeTerminal');
        let c = null;
        try { c = CT && CT.getConfig ? CT.getConfig() : null; } catch (e) {}
        const f = win.fetch || (typeof fetch !== 'undefined' ? fetch : null);
        if (!c || !c.url || !c.key || !f) return [];
        const base = String(c.url).replace(/\/v1\/chat\/completions\/?$/, '');
        try {
            const r = await _withTimeout(_cfg.YT_TIMEOUT, signal => f.call(win, base + '/v1/news/materials?limit=' + (limit || 60), { headers: { Authorization: 'Bearer ' + c.key }, signal }));
            if (!r || !r.ok) return [];
            const j = await r.json();
            return ((j && Array.isArray(j.items)) ? j.items : []).filter(x => x && x.id != null && String(x.content || '').trim()).map(x => ({ id: String(x.id), content: String(x.content), created_at: x.created_at || '' }));
        } catch (e) { return []; }
    }
    // 叫了才撞到上限：錯誤整段看；回覆只看開頭就是上限那句的短回覆（他平常講到額度不算）
    const CAP_ERR = /額度到上限|usage limit|limit reached|hit your [\w -]{0,24}limit|try again (?:in|at) /i;
    const CAP_REPLY = /^\s*(?:Claude AI usage limit reached|You(?:'|’)ve hit your [\w -]{0,24}limit|(?:5-hour|five-hour|weekly|session|usage) limit reached)/i;
    function _isCapped(err, reply) {
        const r = String(reply || '');
        return CAP_ERR.test(String(err || '')) || (r.length < 400 && CAP_REPLY.test(r));
    }
    // 看影片只在「白板看影片」那列指到她的某一條通道時才看（主／副模型多半是看不了影片的中轉站，不猜）
    function canWatch() {
        const S = _g('OS_SETTINGS');
        try { const c = (S && S.getConfigFor) ? S.getConfigFor(VIDEO_TASK) : null; return !!(c && c._channel && c.url && c.key); } catch (e) { return false; }
    }
    // 讀歌詞、看影片都走名冊「白板看影片／讀歌詞」那列；讀歌詞是純文字，主／副模型也讀得了，不用指到通道
    function _ask(msgs, label) {
        const A = _g('OS_API'), S = _g('OS_SETTINGS');
        if (!A || !A.chat || !S || !S.getConfigFor) return Promise.reject(new Error('沒有模型可以叫'));
        const config = Object.assign({}, S.getConfigFor(VIDEO_TASK), { route: VIDEO_TASK });
        config.maxTokens = Math.max(parseInt(config.maxTokens, 10) || 0, 8192);   // Gemini 會先想一下，想的也算在上限裡
        return _withTimeout(_cfg.VIDEO_TIMEOUT, signal => new Promise((res, rej) => {
            A.chat(msgs, config, null, t => res(t), e => rej(e),
                { task: VIDEO_TASK, label, keepCodeFences: true, signal });   // 🚨 第六格就是 options
        }));
    }
    function _user() { const X = _g('OS_XIAOJI'); return (X && X.USER) || '她'; }
    function _watch(link, note, clip) { return _ask(watchMessages(link, note, _user(), clip), '白板看影片'); }
    // 橋讀這支的章節和原文字幕（瀏覽器自己讀不到 YouTube 的）。橋沒開、舊橋沒這條、讀不到都回 null
    async function _ytInfo(link) {
        const CT = _g('ClaudeTerminal');
        let c = null;
        try { c = CT && CT.getConfig ? CT.getConfig() : null; } catch (e) {}
        const f = win.fetch || (typeof fetch !== 'undefined' ? fetch : null);
        if (!c || !c.url || !c.key || !f) return null;
        const base = String(c.url).replace(/\/v1\/chat\/completions\/?$/, '');
        try {
            const r = await _withTimeout(_cfg.YT_TIMEOUT, signal => f.call(win, base + '/v1/youtube?url=' + encodeURIComponent(link), { headers: { Authorization: 'Bearer ' + c.key }, signal }));
            if (!r || !r.ok) return null;
            const j = await r.json();
            return (j && j.ok) ? j : null;
        } catch (e) { return null; }
    }
    const _err = e => String((e && e.message) || e).slice(0, 80);
    async function dropMaterial(o) {
        o = o || {};
        const note = _cut(o.note, LEN.MAT), raw = String(o.link || '').trim(), link = safeLink(raw);
        if (raw && !link) return { ok: false, why: '這個連結看不懂（要 http 或 https 開頭）' };
        const yt = youTubeUrl(link);
        let at = yt ? youTubeStart(link) : null;
        let cards = [], why = '', how = '';
        if (yt) {
            const info = await _ytInfo(yt);
            const k = at == null ? noteSong(note) : null;   // 連結沒停在哪首、她那句寫了第幾首：就那首
            if (k && info && Array.isArray(info.chapters) && info.chapters[k - 1] && isFinite(info.chapters[k - 1].start)) at = +info.chapters[k - 1].start;
            const plan = lyricPlan(info, at);
            const read = plan ? plan.songs.filter(s => s.lyrics) : [];
            if (read.length) {
                try {
                    const p = parseReply(await _ask(lyricsMessages(plan, note, _user()), '白板讀歌詞'), { kind: 'clip' });
                    if (p.ok) { cards = p.materials.map(c => Object.assign(c, { at: songAt(read, c.source) })); how = 'read'; }
                    else why = '這支的歌詞沒剪成：' + p.why;
                } catch (e) { why = '這支的歌詞沒剪成：' + _err(e); }
                const missed = plan.songs.filter(s => !s.lyrics);
                if (cards.length && missed.length) why = (missed.length > 1 ? '這幾首' : '這首') + '沒有字幕、沒讀到：' + missed.map(s => s.title || _mmss(s.start)).join('、') +
                    (missed[0].n ? '（要的話，一句話裡寫「第 ' + missed[0].n + ' 首」再丟一次）' : '（要的話，連結停在那首再丟一次）');
            } else if (plan && !plan.one) {
                why = '這張歌單讀不到歌詞；一句話裡寫想要第幾首、或連結停在那首再丟一次，會只聽那首';   // 不整張叫 Gemini 聽：一小時的片聽不完
            } else if (!canWatch()) {
                why = plan ? '這首沒有字幕、讀不到歌詞；要聽的話，設置「模型分配」的「白板看影片／讀歌詞」指到看得了影片的通道（例如 Gemini）'
                    : '這支影片沒看：設置「模型分配」的「白板看影片／讀歌詞」還沒指到妳的通道';
            } else {
                // 橋讀到了就只聽那首；橋沒開但連結帶時間，就從那裡聽一段；都沒有才整支看（原本的做法）
                const clip = plan ? plan.songs[0] : (at != null ? { title: '', start: at, end: at + LYR.CLIP } : null);
                try {
                    const p = parseReply(await _watch(yt, note, clip), { kind: 'clip' });
                    if (p.ok) { cards = [Object.assign(p.materials[0], { at: clip ? clip.start : null })]; how = 'watch'; }
                    else why = '這支影片沒看成：' + p.why;
                } catch (e) { why = '這支影片沒看成：' + _err(e); }
            }
        }
        const ytAt = s => yt + (s > 0 ? '&t=' + Math.floor(s) + 's' : '');
        const mfs = cards.length ? cards.map(c => materialFrom({ note, link: ytAt(c.at), card: c, many: cards.length > 1 })) : [materialFrom({ note, link: yt || link })];
        if (!mfs[0].ok) return { ok: false, why: why ? why + '；寫一句妳的感覺再丟' : mfs[0].why };
        let n = 0;
        const r = await _edit((b, now) => {
            let last = null;
            n = 0;
            for (const mf of mfs) { last = addMaterial(b, mf, now); if (!last.ok) break; n++; }
            return n ? { ok: true, board: b } : last;
        });
        return (r && r.ok) ? { ok: true, read: how === 'read', watched: how === 'watch', n, why } : r;
    }
    function _notify(text, warn) {
        let hidden = false;
        try { hidden = (win.document || document).visibilityState === 'hidden'; } catch (e) {}
        if (hidden) { try { const K = _g('OS_KEEPALIVE'); if (K && K.notify) K.notify('SN 32 樓白板', text, 'sn-board'); } catch (e) {} return; }
        try { const A = _g('AUI'); if (A && A.toast) A.toast(text, { type: warn ? 'warn' : 'info' }); } catch (e) {}
    }
    async function _remember(rid, rec) {
        const MEM = _g('OS_XIAOJI_MEM');
        if (!MEM || !MEM.log) return;
        try {
            await MEM.log(rid, { kind: 'sn_board', text: '在 SN 32 樓值白板的班：' + rec.text + '。' });
            if (MEM.embedPending) MEM.embedPending(rid).catch(() => {});
        } catch (e) { console.warn('[SNBoard] 寫進經歷簿失敗', e); }
    }
    // 宿舍住戶值完班：記進橋的醒來紀錄（10-11：每個喚醒都是同一條時間線，只是在不同的地方做了不同的事）。
    //   他在房間聊天、自己醒來、顧田時，會在「你最近的時間線」看到這一班。橋沒開、舊橋沒這條都算了，不擋值班。
    async function _rememberDorm(pick, rec, startedAt) {
        const CT = _g('ClaudeTerminal');
        let c = null;
        try { c = CT && CT.getConfig ? CT.getConfig() : null; } catch (e) {}
        const f = win.fetch || (typeof fetch !== 'undefined' ? fetch : null);
        if (!c || !c.url || !c.key || !f) return;
        const base = String(c.url).replace(/\/v1\/chat\/completions\/?$/, '');
        try {
            await f.call(win, base + '/v1/wake-log', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + c.key },
                body: JSON.stringify({ rid: pick.id, name: pick.name, kind: 'sn', started: startedAt / 1000, ended: Date.now() / 1000,
                    ok: true, actions: [rec.text], reply: rec.say || '' })
            });
        } catch (e) { console.warn('[SNBoard] 記不進醒來紀錄', e); }
    }

    // ── 上一班 ──
    let _busy = null;
    function runShift(o) {
        if (_busy) return _busy;
        const job = () => _shift(o || {});
        const L = _locks();
        _busy = Promise.resolve(L && L.request ? L.request('aurelia_sn_board_shift', { ifAvailable: true }, lock => lock ? job() : { skipped: 'locked' }) : job())
            .finally(() => { _busy = null; _emit(); });
        return _busy;
    }
    async function _shift(o) {
        const now = Date.now();
        const st = await getStaff();
        const idx = nextSlot(st.slots, st.next);
        if (idx < 0) return { skipped: 'nostaff' };
        if (!o.force) {
            const TS = _TS();
            if (!st.on) return { skipped: 'off' };
            if (isAsleep(st, now)) return { skipped: 'asleep' };
            if (!TS || !TS.dueSlot(st.times, st.lastAt, now)) return { skipped: 'notdue' };
        }
        if (st.running && now - st.running < RUN_STALE) return { skipped: 'running' };
        const pick = st.slots[idx];
        const solo = st.slots.filter(Boolean).length === 1;
        const after = nextSlot(st.slots, 1 - idx);   // 下一班從另一格開始；另一格空著就還是他
        const api = _dormProvider(pick) === 'deepseek';
        const rec = { id: _mkId('s'), at: now, who: { type: pick.type, id: pick.id, name: pick.name }, did: 'idle', ok: false, error: '', text: '', say: '', quota: pick.type === 'dorm' && !api, api };
        const kit = _kit();
        try { await _rulesUpgrade(); } catch (e) {}
        try { const pre = await _autoDeliver(); if (pre.sent.length) _notify('白板交給世界門：' + pre.sent.map(_sentLine).join('；')); } catch (e) {}
        const plan = await _lockData(async () => {
            const b = await getBoard();
            const before = JSON.stringify(b.drafts);
            unstick(b, solo ? pick.id : null);
            if (JSON.stringify(b.drafts) !== before) await saveBoard(b);
            return { job: pickJob(b, pick, { solo, kit, autoHatch: st.autoHatch }), board: b };
        });
        rec.did = plan.job.kind;
        if (rec.did === 'idle') {
            rec.ok = true; rec.text = '沒事做，這班沒叫';
            await _logShift(rec);
            await saveStaff({ lastAt: Date.now(), next: after });
            return rec;
        }
        // 宿舍住戶那個帳號額度到上限（橋停著那一池，到重置前背景都不叫）：這班不叫、不算失敗，下一班照輪
        if (rec.quota) {
            const until = await _dormParked(pick.id);
            if (until) {
                rec.ok = true; rec.text = '額度到上限（' + until + ' 前先不叫），這班沒叫';
                await _logShift(rec);
                await saveStaff({ lastAt: Date.now(), next: after });
                return rec;
            }
        }
        await saveStaff({ running: Date.now(), runningJob: rec.did, runningWho: pick.id });
        let waitTitle = '', reply = '', job = plan.job;
        const done = [];   // 收尾一班接著做好幾件：做好的那幾件
        try {
            const who = await resolve(pick);
            if (!who) throw new Error('找不到' + pick.name);
            const timeline = who.type === 'dorm' ? await _dormTimeline(who.id) : '';   // 一班拿一次
            for (let i = 0; ; i++) {
                const board = i ? await getBoard() : plan.board;
                const refs = (job.kind === 'write' || job.kind === 'check') ? await worldRefs(refTerms(job, board)) : [];
                const ctx = (job.kind === 'plan' && (job.dest === 'gate' || job.dest === 'book')) ? { usedNames: (await _gateNames()).concat((await bookList()).map(x => x.name)) } : {};
                if (IN_BOOK(job.dest)) ctx.book = await _cardBook(job, board);
                if (job.kind === 'hatch' || job.kind === 'clip' || job.kind === 'combine') {
                    const allBooks = await bookList();
                    const oi = job.order ? board.ideas.find(x => x.id === (job.ideaIds || [])[0]) : null;
                    const own = (oi && oi.orderBook) ? allBooks.filter(x => _zk(x.name) === _zk(oi.orderBook.name)) : [];
                    if (job.order) { ctx.books = own.length ? own : allBooks; ctx.theme = { on: true, fresh: false }; }   // 指定的書不在書架上了：讓這班的人從現有的書裡挑
                    else { ctx.theme = themeScope(board, allBooks); ctx.books = ctx.theme.books; }
                }
                if (job.kind === 'combine' && !job.combos) job.combos = rollCombos((job.matIds || []).map(id => board.materials.find(m => m.id === id)).filter(Boolean), ctx.books, board.world, null,
                    { fresh: !!(ctx.theme && ctx.theme.on && ctx.theme.fresh) });
                if (job.kind === 'clip') {
                    const usedN = new Set(board.newsUsed || []);
                    ctx.news = (await _newsMaterials()).filter(x => !usedN.has(x.id)).slice(0, CAPS.NEWS_SHOW);
                }
                ctx.kit = kit;
                ctx.timeline = timeline;
                try { ctx.brief = await shiftBrief(); } catch (e) {}
                let p;
                if (job.kind === 'fin_pvart') {   // 🎞 畫宣傳片畫面：阿洛自己畫，別人值班不叫模型、由奧瑞亞畫
                    const a = await _pvArtShift(job, who, board, ctx);
                    reply = a.reply; p = a.p;
                } else {
                    const msgs = buildMessages(job, who, board, refs, who.user, ctx);
                    reply = who.type === 'xiaoji' ? await _callXiaoji(who, msgs, job.kind) : await _callDorm(who, msgs);
                    p = parseReply(reply, job, ctx);
                }
                if (!p.ok) throw new Error(p.why);
                // 叫模型那幾分鐘她可能按了東西：鎖住、重讀、再套
                const r = await _lockData(async () => {
                    const res = applyResult(await getBoard(), job, p, who, Date.now(), { solo, kit });
                    if (res.ok) await saveBoard(res.board);
                    return res;
                });
                if (!r.ok) throw new Error(r.why);
                done.push(r.text); if (p.say) rec.say = p.say; waitTitle = r.waitTitle || '';
                // 🧾 收尾：這份還沒收完就同一班、同一個人接著做下一件（一件一通）；輪到要另一位挑毛病就停，下一班換人接
                if (!/^fin_/.test(job.kind) || waitTitle) break;
                const nj = pickJob(await getBoard(), pick, { solo, kit, autoHatch: st.autoHatch });
                if (!/^fin_/.test(nj.kind) || nj.draftId !== job.draftId) break;
                job = nj; rec.did = nj.kind;
                await saveStaff({ running: Date.now(), runningJob: nj.kind, runningWho: pick.id });   // 一班拖長了：上班中的記號跟著更新，不然十分鐘後被當成當掉
            }
            rec.ok = true;
            // 🙋 小助手：值班的人講完這段討論，問一位小助手要不要插一段（他可以不接；失敗不算這班沒上成，只記一句）
            if (job.kind === 'talk') {
                try {
                    const g = await _guestFor(st, (await getBoard()).ideas.find(i => i.id === job.ideaId));
                    if (g) {
                        const gw = await resolve(g);
                        if (gw) {
                            await saveStaff({ running: Date.now(), runningJob: 'talk', runningWho: g.id });
                            const gjob = Object.assign({}, job, { guest: true, mains: st.slots.filter(Boolean).map(p => p.name) });
                            const gctx = { kit, timeline: gw.type === 'dorm' ? await _dormTimeline(gw.id) : '' };
                            if (IN_BOOK(job.dest)) gctx.book = await _cardBook(job, await getBoard());
                            try { gctx.brief = await shiftBrief(); } catch (e) {}
                            const gmsgs = buildMessages(gjob, gw, await getBoard(), [], gw.user, gctx);
                            const greply = gw.type === 'xiaoji' ? await _callXiaoji(gw, gmsgs, 'talk') : await _callDorm(gw, gmsgs);
                            const gp = parseReply(greply, gjob, gctx);
                            const gr = gp.ok ? await _lockData(async () => { const res = applyResult(await getBoard(), gjob, gp, gw, Date.now(), {}); if (res.ok) await saveBoard(res.board); return res; }) : gp;
                            done.push(gr.ok ? gr.text : '小助手' + g.name + '沒插上話（' + (gr.why || '') + '）');
                            if (gr.ok) {
                                const mem = { text: gr.passed ? '當白板小助手，被問要不要插一段討論，這次沒接' : '當白板小助手，在研討室的討論插了一段話', say: gp.say || '' };
                                if (g.type === 'xiaoji') _remember(g.id, mem); else _rememberDorm(g, mem, Date.now() - 60000);
                            }
                        }
                    }
                } catch (e) { done.push('小助手那段沒成：' + String((e && e.message) || e).slice(0, 60)); }
            }
        } catch (e) {
            rec.error = String((e && e.message) || e).replace(/^[A-Z_]+:/, '').slice(0, 120);
        }
        rec.text = done.join('；');
        // 撞到額度上限不是稿的問題：不算這份寫不成（不然連兩班就被放回去），只跟使用者說一聲
        const capped = !rec.ok && pick.type === 'dorm' && _isCapped(rec.error, reply);
        if (capped) rec.error = '額度到上限，這班沒上成（不算這份寫不成）';
        await _logShift(rec);
        // 寫稿／挑毛病那種「同一件」連著失敗：每一班都會挑到同一件、每一班都花一通 → 連兩班就停手（放回去、告訴她）
        //   收尾看的是「卡在哪一件」（job＝這班最後做的那件）
        const failKey = (job.kind === 'write' || job.kind === 'talk' || job.kind === 'plan') ? job.kind + ':' + job.ideaId
            : (job.kind === 'check' || /^fin_/.test(job.kind)) ? job.kind + ':' + job.draftId
            : job.kind === 'hatch' ? 'hatch:' + (job.ideaIds || []).join(',') : '';
        let fail = capped ? (st.fail || null) : null, gaveUp = '';   // 撞上限那班不動之前的失敗次數
        if (!rec.ok && failKey && !capped) {
            const n = (st.fail && st.fail.key === failKey ? st.fail.n : 0) + 1;
            if (n >= FAIL_GIVEUP) { try { gaveUp = await _giveUp(job, kit, solo); } catch (e) {} }
            else fail = { key: failKey, n };
        }
        try {
            const cur = await getStaff();
            const says = Object.assign({}, cur.says || {});
            if (rec.say) says[pick.id] = { text: rec.say, at: Date.now() };
            await saveStaff({ running: 0, runningJob: '', runningWho: '', lastAt: Date.now(), next: after, unread: true, says, fail });
        } catch (e) { try { await saveStaff({ running: 0 }); } catch (e2) {} }
        if (rec.ok && pick.type === 'xiaoji') _remember(pick.id, rec);
        if (rec.ok && pick.type === 'dorm') _rememberDorm(pick, rec, now);
        let deliv = { sent: [], bad: [] };
        try { deliv = await _autoDeliver(); } catch (e) {}
        if (deliv.sent.length) _notify('白板交給世界門：' + deliv.sent.map(_sentLine).join('；') + '。想看去白板「收進世界」翻，不喜歡可以收回');
        else if (deliv.bad.length) _notify('白板有一份交不過去：「' + deliv.bad[0].title + '」' + deliv.bad[0].why, true);
        else if (waitTitle) _notify('白板多一份等妳看：「' + waitTitle + '」');
        else if (gaveUp) _notify(gaveUp, true);
        else if (rec.error) _notify(pick.name + '這班' + (done.length ? '做好了 ' + done.length + ' 件，接著那件' : '') + '沒上成：' + rec.error, true);
        return rec;
    }
    const FAIL_GIVEUP = 2;
    // solo＝這班只排一個人：剩下的件照一個人的規則算（不等人挑世界檔案的毛病），不然跳過一件後整份會卡在「收尾中」出不來
    function _giveUp(job, kit, solo) {
        return _lockData(async () => {
            const b = await getBoard();
            // 收尾某一件連兩班做不成：跳過那件，其他照做；世界檔案寫不成就整份收不了，先放進等妳看
            //   （沒有世界檔案的企劃交給愛麗絲時照舊由她當場展開）
            if (/^fin_/.test(job.kind)) {
                const d = b.drafts.find(x => x.id === job.draftId && x.state === 'finish');
                if (!d) return '';
                const step = job.kind.slice(4);
                d.finSkip = Object.assign({}, d.finSkip || {}, { [step]: true });
                const left = kit ? finStep(d, kit, !!solo, null) : null;
                if (step === 'world' || !left) { d.state = 'wait'; if (step === 'world') d.unfinished = true; }
                await saveBoard(b);
                return '「' + d.title + '」收尾的' + FIN_NAME[step] + '連兩班都沒做成，' +
                    (step === 'world' ? '先放進等妳看（交給愛麗絲的話會由她當場展開）。' : '先跳過' + (left ? '，接著做別的。' : '，整份放進等妳看。'));
            }
            if (job.kind === 'write' || job.kind === 'talk' || job.kind === 'plan') {
                const i = b.ideas.find(x => x.id === job.ideaId && x.state === 'hatching');
                if (!i) return '';
                i.state = 'wild';
                delete i.dest; delete i.talk; delete i.talkDone;
                await saveBoard(b);
                return '「' + _cut(i.text, 16) + '」連兩班都沒' + (job.kind === 'talk' ? '討論成' : '寫成') + '，先放回野生點子；想再試就再按孵化。';
            }
            if (job.kind === 'hatch' && job.picked) {   // 她點名的那個連兩班定不了去處：放回野生點子，她可以再按一次或放棄
                const i = b.ideas.find(x => x.id === (job.ideaIds || [])[0] && x.state === 'wild');
                if (!i) return '';
                delete i.picked;
                i.pickNote = '連兩班都沒定下來住哪';
                await saveBoard(b);
                return '「' + _cut(i.text, 16) + '」連兩班都沒孵成，先放回野生點子；想再試就再按孵化。';
            }
            if (job.kind === 'hatch') {   // 連兩班挑不成：這批點子留給她自己孵，主幹之後只挑新湊出來的
                const ids = new Set(job.ideaIds || []);
                b.ideas.forEach(i => { if (ids.has(i.id) && i.state === 'wild') i.autoSkip = true; });
                _clearSkipped(b, Date.now());
                await saveBoard(b);
                return '主幹連兩班都沒挑成點子，這幾個先擱著，他們接著湊新的。';
            }
            if (job.kind === 'check') {
                const d = b.drafts.find(x => x.id === job.draftId && x.state === 'check');
                if (!d) return '';
                d.state = 'wait'; d.unchecked = true;
                await saveBoard(b);
                return '「' + d.title + '」連兩班都沒人挑得了毛病，先放進等妳看（沒人挑過）。';
            }
            return '';
        });
    }

    // ── 排程：奧瑞亞開著時每分鐘看一次；好幾天沒開也只補最近那一班（同書咖）──
    async function tick() {
        try {
            const st = await getStaff();
            if (!st.on || nextSlot(st.slots, st.next) < 0 || isAsleep(st, Date.now())) return;
            if (st.running && Date.now() - st.running < RUN_STALE) return;
            const TS = _TS();
            if (!TS || !TS.dueSlot(st.times, st.lastAt, Date.now())) return;
            await runShift({});
        } catch (e) { console.warn('[SNBoard] 排程', e); }
    }
    let _ticking = false;
    function start() {
        if (_ticking) return;
        _ticking = true;
        // 先讀一次白板：大廳地點卡那行「幾份等妳看」靠 waitingNow() 的快取
        setTimeout(() => { _rulesUpgrade().catch(() => {}).then(() => getBoard()).catch(() => {}); tick(); setInterval(tick, 60000); }, 25000);
    }

    // ── 收進世界：一條一張單子（跟住戶改世界書同一套，寫完記修改紀錄），一次同意全部 ──
    async function _ensureBook() {
        const A = _lb();
        if (!A || !A.getLorebookEntries || !A.createLorebook) return { ok: false, why: _pwa() ? '手機的世界書還沒載好' : '酒館助手沒開，寫不了世界書' };
        let names = [];
        try { names = (await A.getLorebooks()) || []; } catch (e) {}
        if (names.indexOf(BOOK) < 0) {
            try { await A.createLorebook(BOOK); } catch (e) { return { ok: false, why: '建不了【奧瑞亞-白板】這本：' + ((e && e.message) || '') }; }
        }
        return { ok: true };
    }
    // 掛上：酒館＝角色卡的附加世界書；手機＝常駐書包（手機只讀「常駐 ∪ 這本藏書掛的」，藏書那份每次開書會被書架重寫，
    //   所以只能常駐。條目都用關鍵字觸發，常駐也不會每輪整包送）
    function isAttached() {
        if (_pwa()) {
            const W = _g('OS_WORLDBOOK');
            try { return !!(W && W.getActivePacks && W.getActivePacks().indexOf(BOOK) >= 0); } catch (e) { return false; }
        }
        const TH = _g('TavernHelper');
        try {
            const c = TH && TH.getCharLorebooks ? TH.getCharLorebooks() : null;
            return !!(c && (c.primary === BOOK || (c.additional || []).indexOf(BOOK) >= 0));
        } catch (e) { return false; }
    }
    async function attach() {
        if (_pwa()) {
            const W = _g('OS_WORLDBOOK');
            if (!W || !W.setGlobalPack) return { ok: false, why: '手機的世界書還沒載好' };
            const ok0 = await _ensureBook();
            if (!ok0.ok) return ok0;
            try { W.setGlobalPack(BOOK, true); return { ok: true }; } catch (e) { return { ok: false, why: '打不開：' + ((e && e.message) || '') }; }
        }
        const TH = _g('TavernHelper');
        if (!TH || !TH.getCharLorebooks || !TH.setCurrentCharLorebooks) return { ok: false, why: '酒館助手沒開' };
        const ok = await _ensureBook();   // 她按了掛上＝要這本：還沒有就先建
        if (!ok.ok) return ok;
        try {
            const c = TH.getCharLorebooks() || {};
            const add = (c.additional || []).slice();
            if (add.indexOf(BOOK) < 0) add.push(BOOK);
            await TH.setCurrentCharLorebooks({ primary: c.primary || null, additional: add });   // 主書和其他附加書都不動
            return { ok: true };
        } catch (e) { return { ok: false, why: '掛不上：' + ((e && e.message) || '') }; }
    }
    // 一條一張單子；有一條提不了（同名已經有了之類）就整份不成立
    async function _propsFor(d) {
        const E = _g('OS_AURELIA_EDIT');
        if (!E || !E.propose) return { ok: false, why: '改世界書的功能還沒載好' };
        const props = [];
        for (const e of d.entries) {
            const r = await E.propose('aurelia_worldbook_add', { book: BOOK, title: e.name, content: e.content, keys: (e.keys || []).join(',') });
            if (!r || !r.ok) return { ok: false, why: '「' + e.name + '」寫不進去：' + ((r && r.text) || '不知道為什麼') + '。按回爐叫他們改名字。' };
            r.prop.by = '白板'; r.prop.from = '白板';
            props.push(r.prop);
        }
        return { ok: true, props };
    }
    async function _bookExists() {
        const A = _lb();
        try { return ((A && A.getLorebooks) ? ((await A.getLorebooks()) || []) : []).indexOf(BOOK) >= 0; } catch (e) { return false; }
    }
    // 給她看單子之前：只檢查、不寫。那本還沒有就不建（她按同意或掛上才建）
    async function prepareWorld(draftId) {
        const A = _lb();
        if (!A || !A.getLorebookEntries || !A.createLorebook) return { ok: false, why: _pwa() ? '手機的世界書還沒載好' : '酒館助手沒開，寫不了世界書' };
        const b = await getBoard();
        const d = b.drafts.find(x => x.id === draftId && x.state === 'wait');
        if (!d) return { ok: false, why: '找不到這份稿' };
        if (await _bookExists()) {
            const chk = await _propsFor(d);
            if (!chk.ok) return chk;
        }
        return { ok: true, count: countKinds(d.entries), attached: isAttached(), pwa: _pwa() };
    }
    async function commitWorld(draftId) {
        const E = _g('OS_AURELIA_EDIT');
        if (!E || !E.apply) return { ok: false, why: '改世界書的功能還沒載好' };
        const b = await getBoard();
        const d = b.drafts.find(x => x.id === draftId && x.state === 'wait');
        if (!d) return { ok: false, why: '找不到這份稿' };
        const ok = await _ensureBook();
        if (!ok.ok) return ok;
        const pr = await _propsFor(d);
        if (!pr.ok) return pr;
        const done = [];
        for (const p of pr.props) {
            const r = await E.apply(p);
            if (!r || !r.ok) {
                for (const q of done.reverse()) { try { await E.undo(q); } catch (e) {} }   // 寫一半就收回去，不留半套
                return { ok: false, why: '「' + p.title + '」寫不進去：' + ((r && r.text) || '不知道為什麼') };
            }
            done.push(p);
        }
        return _edit((bb, now) => markWorld(bb, draftId, now, done));
    }
    // 改回去：照寫進去的反順序一張張 undo（跟住戶改世界書同一套，修改紀錄也會記）；全部回去了，稿放回等妳看
    async function undoWorld(worldId) {
        const E = _g('OS_AURELIA_EDIT');
        if (!E || !E.undo) return { ok: false, why: '改世界書的功能還沒載好' };
        const b = await getBoard();
        const w = b.world.find(x => x.id === worldId);
        if (!w) return { ok: false, why: '找不到這一份' };
        const props = (w.props || []).slice();
        if (!props.length) return { ok: false, why: '這一份沒記到單子，改不回去' };
        const left = [], bad = [];
        for (const p of props.slice().reverse()) {
            const r = await E.undo(p);
            if (!r || !r.ok) { left.unshift(p); bad.push('「' + p.title + '」' + ((r && r.text) || '')); }
        }
        return _lockData(async () => {
            const nb = await getBoard();
            const i = nb.world.findIndex(x => x.id === worldId);
            if (i >= 0) {
                if (!left.length) {
                    const wi = nb.world[i];
                    nb.world.splice(i, 1);
                    if (wi.draft && !nb.drafts.some(x => x.id === wi.draft.id)) nb.drafts.push(Object.assign({}, wi.draft, { state: 'wait' }));
                } else nb.world[i].props = left;
                await saveBoard(nb);
            }
            return bad.length ? { ok: false, why: '有幾條在那之後被改過，沒改回去：' + bad.join('；') } : { ok: true };
        });
    }

    // 🪪 角色卡那幾班要讀的整本書（世界門那邊讀世界書）；讀不到＝null，提示詞照書名和地方寫
    async function _cardBook(job, b) {
        const x = job.ideaId ? b.ideas.find(i => i.id === job.ideaId) : b.drafts.find(d => d.id === job.draftId);
        const G = _g('OS_WORLDGATE');
        if (!x || !x.book || !G || !G.bookText) return null;
        try { return await G.bookText(x.book.uid); } catch (e) { return null; }
    }
    // 剪素材、湊點子用的書單：書名＋一句話＋地方（只給書單本身，不給題材的例子）
    function _booksText(books) {
        const xs = (books || []).filter(x => x && x.name);
        return xs.length ? xs.map(x => '「' + x.name + '」' + (x.concept ? '：' + x.concept : '') + ((x.places || []).length ? '\n  地方：' + x.places.join('、') : '')).join('\n') : '';
    }
    async function bookList() {
        const G = _g('OS_WORLDGATE');
        try { return (G && G.bookList) ? ((await G.bookList()) || []) : []; } catch (e) { return []; }
    }
    // ── 企劃書交給愛麗絲：存進世界門的「白板送來的企劃」，她在愛麗絲那邊按了才展開成世界 ──
    //   角色卡：直接掛進那本書的那個地方（OS_WORLDGATE.receiveCard），不用等愛麗絲展開
    async function deliverGate(draftId, opt) {
        const G = _g('OS_WORLDGATE');
        const b = await getBoard();
        const d = b.drafts.find(x => x.id === draftId && x.state === 'wait' && (x.dest === 'gate' || x.dest === 'book' || IN_BOOK(x.dest)));
        if (!d) return { ok: false, why: '找不到這份企劃書' };
        const fn = d.dest === 'card' ? 'receiveCard' : d.dest === 'place' ? 'receivePlace' : d.dest === 'book' ? 'receiveBook' : 'receivePlan';
        if (!G || !G[fn]) return { ok: false, why: '世界門還沒載好（酒館助手要開著）' };
        let r = null;
        try { r = await G[fn](d.dest === 'card' ? cardOf(d) : d.dest === 'place' ? placeOf(d) : d.dest === 'book' ? bookOf(d) : planOf(d)); } catch (e) { r = { ok: false, why: String((e && e.message) || e) }; }
        if (!r || !r.ok) return { ok: false, why: '交不過去：' + ((r && r.why) || '不知道為什麼') };
        const auto = !!(opt && opt.auto);
        return _edit((bb, now) => {
            const m = markSent(bb, draftId, now);
            if (m.ok && bb.world[0] && bb.world[0].id === draftId) {
                const w = bb.world[0];
                if (w.draft) { delete w.draft.held; delete w.draft.sendFail; }
                if (auto) { w.auto = true; w.seen = false; }   // 小機自己交的：白板「收進世界」那欄標新的，她翻過才拿掉
            }
            return m;
        });
    }
    // 🚚 審查 12-14 改成「小機自己收、她事後翻」：挑過毛病（或只排一人、沒人挑得了）停在「等妳看」的角色卡、新地方、新書，
    //   直接交給世界門；她從世界門收回來的（held）留在白板，回爐、放棄或再交一次由她。交不過去的記原因（sendFail），下一班再試
    async function _autoDeliver() {
        const b = await getBoard();
        const ds = b.drafts.filter(d => d.state === 'wait' && OPEN_DESTS.indexOf(d.dest) >= 0 && !d.held);
        const sent = [], bad = [];
        for (const d of ds) {
            const r = await deliverGate(d.id, { auto: true });
            if (r && r.ok) { sent.push(d); continue; }
            const why = _cut((r && r.why) || '交不過去', LEN.NOTE);
            if (d.sendFail !== why) {   // 同一個原因只講一次
                bad.push({ title: d.title, why });
                await _edit(bb => { const x = bb.drafts.find(y => y.id === d.id); if (!x) return { ok: false }; x.sendFail = why; return { ok: true, board: bb }; });
            }
        }
        return { sent, bad };
    }
    function _sentLine(d) {
        return '「' + d.title + '」' + (d.dest === 'card' ? '住進「' + ((d.book && d.book.name) || '') + '」的' + (d.place || '') : d.dest === 'place' ? '加進「' + ((d.book && d.book.name) || '') + '」' : '放上世界門的書架');
    }
    // 🧹 規矩換第 2 版（12-14）：舊規矩湊的野生點子作廢、直接拿掉，不放進「放棄過」（那份清單每次湊點子都會送給模型）。
    //   值班的人剪的舊素材（混了使用者私下說的事）不刪：搬進封存 materials_old（{ ver, at, items }），白板畫面、任何送給模型的地方都不讀它；
    //   要翻回來或真的刪另外問她。她自己丟的素材、在做的、交出去的都不動。先寫封存再存白板：中途斷掉頂多封存多一份，不會丟
    const RULES_VER = 2;
    async function _rulesUpgrade() {
        if (((await _get('rules_ver', 0)) | 0) >= RULES_VER) return false;
        await _lockData(async () => {
            const b = await getBoard();
            const old = b.materials.filter(m => m.by !== 'rae');
            if (old.length) {
                const arc = (await _get('materials_old', [])) || [];
                arc.push({ ver: RULES_VER - 1, at: Date.now(), items: old });
                await _set('materials_old', arc);
            }
            b.ideas = b.ideas.filter(i => i.state !== 'wild');
            b.materials = b.materials.filter(m => m.by === 'rae');
            await saveBoard(b);
        });
        await _set('rules_ver', RULES_VER);
        return true;
    }
    // 收回來：愛麗絲還沒展開的才收得回來；展開了就是一個世界了（要刪去世界門刪）
    async function takeBackGate(worldId) {
        const G = _g('OS_WORLDGATE');
        const sent = ((await getBoard()).world || []).find(x => x.id === worldId);
        const fn = sent && sent.dest === 'card' ? 'takeBackCard' : sent && sent.dest === 'place' ? 'takeBackPlace' : sent && sent.dest === 'book' ? 'takeBackBook' : 'takeBackPlan';
        if (!G || !G[fn]) return { ok: false, why: '世界門還沒載好' };
        const r = await G[fn](worldId);
        if (!r || !r.ok) return { ok: false, why: (r && r.why) || '收不回來' };
        return _lockData(async () => {
            const nb = await getBoard();
            const i = nb.world.findIndex(x => x.id === worldId);
            if (i >= 0) {
                const wi = nb.world[i];
                nb.world.splice(i, 1);
                if (wi.draft && !nb.drafts.some(x => x.id === wi.draft.id)) nb.drafts.push(Object.assign({}, wi.draft, { state: 'wait', held: true }));   // 她收回來的：不再自動交
                await saveBoard(nb);
            }
            return { ok: true };
        });
    }
    // 交出去的那份現在怎樣：還在愛麗絲那裡等展開／已經展開成哪個世界／不見了
    async function gateStatus(worldId, dest) {
        const G = _g('OS_WORLDGATE');
        try {
            if (dest === 'card') return (G && G.cardStatus) ? await G.cardStatus(worldId) : null;
            if (dest === 'place') return (G && G.placeStatus) ? await G.placeStatus(worldId) : null;
            if (dest === 'book') return (G && G.bookStatus) ? await G.bookStatus(worldId) : null;
            return (G && G.planStatus) ? await G.planStatus(worldId) : null;
        } catch (e) { return null; }
    }

    const OS_SN_BOARD = {
        BOOK, KINDS, JOBS, CAPS, DESTS, OPEN_DESTS, ENDING_KINDS, _cfg, nightWriters, writeNight, nightRequest, planText,
        getStaff, saveStaff, getBoard, waitingNow, shifts, act, visit, wake, candidates, setSlot, setOn, setTimes, setAutoHatch, toggleGuest, GUEST_MAX, resolve, faceOf, lookOf, onChange,
        waitCount, canHatch, countText, isAsleep, canWatch, THEME_MAX, themeScope, normThemes,
        runShift, tick, start, worldRefs, shiftBrief, isBusy: () => !!_busy,
        prepareWorld, commitWorld, undoWorld, attach, isAttached, deliverGate, takeBackGate, gateStatus, bookList, countPlan, planCountText, seedText: _seedText,
        // 📖 世界門愛麗絲調新世界借白板寫新書那套（12-12）：說明、形狀、格式、讀回覆、交給 receiveBook 的那份
        bookKit: { what: _bookWhat, shape: SHAPE_NEED, fmt: _bookFmt, seedFmt: SEED_FMT,
            read: (text) => parseReply(text, { kind: 'plan', dest: 'book' }, {}),
            bookOf: (plan, id, by) => bookOf({ id, title: plan.title, line: plan.line, body: plan.body, writer: by ? { name: by } : null }) },
        _lockDataForTest: _lockData, _saveBoardForTest: saveBoard, _autoDeliverForTest: _autoDeliver, _rulesUpgradeForTest: _rulesUpgrade,
        FIN, FIN_NAME,
        _pure: { emptyBoard, normBoard, waitCount, canHatch, isAsleep, nextSlot, unstick, pickJob, parseReply, applyResult, talkDone, addTalk, finStep, fixSections: _fixSections,
            addMaterial, hatch, pickIdea, unpickIdea, addOrder, setThemes, themeScope, normThemes, hatchScope: _hatchScope, redo, drop, countKinds, countText, markWorld, markSent, planOf, cardOf, placeOf, bookOf, planText, fixBookSections: _fixBookSections, bookLack: _bookLack, countPlan, refTerms, pickRefs, buildMessages,
            safeLink, youTubeUrl, youTubeStart, noteSong, newsMaterials: _newsMaterials, booksText: _booksText, rollCombos, coreText: _coreText, cutNice: _cutNice, materialFrom, watchMessages, lyricPlan, lyricsMessages, songAt,
            BOOK, REF_BOOKS, BRIEF_TITLE, CAPS, LEN, LYR, KINDS, JOBS, DESTS, SEED_LEN, SLEEP_MS },
    };
    win.OS_SN_BOARD = OS_SN_BOARD;
    if (win !== window) { try { window.OS_SN_BOARD = OS_SN_BOARD; } catch (e) {} }
    try { if ((win.document || {}).readyState !== undefined) start(); } catch (e) {}
})();
