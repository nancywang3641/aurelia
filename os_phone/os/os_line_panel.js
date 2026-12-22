// ----------------------------------------------------------------
// [檔案] os_line_panel.js — 線的面板：劇情寫一行標記 → 這一章播完自己打開那條線的經營面板 → 做完回劇情 → 面板現況每輪帶回給正文
// ----------------------------------------------------------------
// 一條線（os_chat_tidy.js 的 OS_LINES：主線／素顏企劃／警探）可以登記一塊「由玩家自己操作」的面板。
// 這支只管四件事，每條線共用：
//   ① ruleText()   每一輪交給寫正文的 AI：這條線有面板、什麼時候寫 [Panel|…]、面板現況（酒館 os_app_memory_inject 的 injectLinePanel、
//                  網頁版 os_api_engine 的 _buildStandaloneContext 都叫這支，同一份字、同一個深度；跟世界門「通知主角」同一套接法）
//   ② seen(line)   播放器播到 [Panel|…]（vn_core 的 next() 和略過那段都叫；重看舊章不叫）：記著，飄一張小卡，不打斷劇情
//   ③ auto(above)  章末畫面一出來就叫（vn_core 的 next()）：這一章有寫 → 直接打開面板，一章只自動開一次。
//                  從章節重看「最新一章」（opts.again）只有序章那件事還沒做才再自動開；平常每週那種只出牌子。
//                  正在演的那一段寫滿章數、正文卻漏寫 [Panel|…]：照樣收掉、打開面板，不讓玩家卡在劇情裡自己去找
//      stamp(text)     正在演的時候，玩家送出的每一句（點選項、自己打字）後面接一行〔進度〕：這次寫第幾章、最多幾章、收尾要寫什麼。
//                      網頁版 vn_core 的 _sendChoiceAndContinue、酒館 os_app_memory_inject 的 MESSAGE_SENT 叫；離正文動筆最近，比每輪注入那段更不會被忽略
//   ④ did(line, note)  面板裡把劇情要的那件事做完了就叫：牌子換成結果
//      tell(text)      做完的結果當成下一句直接送進劇情、AI 接著寫下一章，不回章末畫面。回 'sent'＝送出了，面板自己收掉；
//                      其他＝沒送（'notasked' 這一章沒要求做這件事／'noapi'／'busy'／'stuck' 字留在酒館輸入框／'nofield'），面板講結果、給回劇情的路
//   ⑤ pending()／open(above)  章末簡報卡那張牌子（vn_end_brief.js 的 _renderTiles）：關掉面板之後想再進去的入口
//
// 新的線要接＝ROWS 加一列（或別的檔叫 register）：
//   line   線的 id（OS_LINES.lines 裡那個）
//   app    AureliaControlCenter.launchGameApp 的 key
//   label  牌子上的字（短名詞）       icon  Font Awesome 名稱
//   what   給正文 AI 看的一句：面板裡做哪些事
//   brief  async () => 面板現況整理成的幾行字（只讀；'' ＝沒有可講的）
//   started（可省）async () => 這條線的經營開始了沒。有給、而且還沒開始時算「序章」：
//          每輪改帶世界書裡標題「[線序章] 線名」那一則（OS_WORLDGATE.linePrologue），並告訴正文走到序章寫的終點才寫 [Panel|…]。
//          序章的內容（有什麼、沒有什麼、終點）寫在世界書，不寫在程式；世界書沒有那一則就照一般規則。
//   how（可省）() => 給正文 AI 看的玩法說明：這是什麼遊戲、面板裡有什麼、為什麼一直有數據送回來、面板和劇情怎麼輪流。每輪都帶（開演那則會被總結收掉，不能只寫在那裡）
//   pace（可省）async () => 沒有在演的時候，劇情時間現在停在哪、哪些還不能寫（還沒跑完的、跑完還沒開演的）；'' ＝沒有可講的
//   play（可省）async () => 面板裡跑完一段（素顏企劃＝一週）、正在劇情裡演的那一段；沒有在演回 null：
//          { id 這一段叫什麼, mark 開演那句指令裡的記號（數章數用）, script 劇本, max 最多幾章, goal 終點, next 終點那行 [Panel|…] 要寫的下一件事是哪一類,
//            back 變化的寫法, endAt 演完的那一章是第幾章（還在演＝0）}
//          late 開演之後才加的場面（沒有就 ''）｜
//          每輪改帶「這一章是第幾章」；劇本全文在開演那則訊息裡，那則還在上下文時不重複帶，被大總結收掉或找不到了才由這裡補上。走到終點才寫 [Panel|下一件事|變化]。面板自己不另外叫模型寫戲，全部由正文一章一章接著前面寫。
//   done（可省）async (變化那串字, 第幾章) => 演完了：面板打開之前叫一次，由面板那邊把變化套進數值
//   handoff(o)   🔴 面板的結果送進劇情，那一則一律用這支組（tell、run 送的都是），不自己拼字串。八格少一格就丟錯：
//          mark 記號｜did 玩家在面板裡做完了什麼｜from 上一章停在哪（asked() 拿；從手環打開沒有就給 ''）｜start 這一章從哪一刻寫起、怎麼走進新的一段｜
//          pace 分幾章、這次寫到哪（陣列）｜end 演到哪裡算完｜title 內容的標題｜body 內容全文（名單、數值、結果直接寫出來，不准只寫「看面板現況」）
//          劇情不知道面板裡發生過什麼：少了「上一章停在哪」會跳過銜接，少了「分幾章」會一次寫完，少了內容會自己編。
//   run(text)    開演：把那句指令送進劇情。跟 tell 的差別＝不必停在章末畫面，從手環打開面板也能送（玩家自己按了開演）
// 不叫模型、不開計時器、不存檔：記號只活在這一章（換章 reset），現況每輪現問。
(function () {
    'use strict';
    const win = window.parent || window;

    const ROWS = [
        { line: 'raw', app: 'raw', label: '到排練室', icon: 'fa-star',
          what: '排練室裡的經營：選團別、排這週的課、簽人、接通告、看週報',
          brief: () => (win.OS_RAW && win.OS_RAW.lineBrief) ? win.OS_RAW.lineBrief() : '',
          started: () => (win.OS_RAW && win.OS_RAW.lineStarted) ? win.OS_RAW.lineStarted() : true,
          how: () => (win.OS_RAW_TALE && win.OS_RAW_TALE.lineHow) || '',
          pace: () => (win.OS_RAW_TALE && win.OS_RAW_TALE.linePace) ? win.OS_RAW_TALE.linePace() : '',
          play: () => (win.OS_RAW_TALE && win.OS_RAW_TALE.linePlay) ? win.OS_RAW_TALE.linePlay() : null,
          done: (fx, ch) => (win.OS_RAW_TALE && win.OS_RAW_TALE.lineDone) ? win.OS_RAW_TALE.lineDone(fx, ch) : null },
    ];
    function register(row) {
        if (!row || !row.line || !row.app || typeof row.brief !== 'function') return false;
        const i = ROWS.findIndex(r => r.line === row.line);
        if (i >= 0) ROWS[i] = row; else ROWS.push(row);
        return true;
    }

    // 這段故事是哪一把鑰匙（酒館＝聊天檔、網頁版＝故事 id）：記號認這把，換了存檔不會帶過去
    function _sid() {
        try { return String((win.OS_STORY_TOOLS && win.OS_STORY_TOOLS.getChatId && win.OS_STORY_TOOLS.getChatId()) || ''); } catch (e) { return ''; }
    }
    async function current() {
        try {
            const L = win.OS_LINES;
            if (!L || !L.current) return null;
            const id = await L.current();
            return ROWS.find(r => r.line === id) || null;
        } catch (e) { return null; }
    }
    function _lineName(row) {
        try { return win.OS_LINES.lineOf(row.line).name; } catch (e) { return ''; }
    }

    // 還在序章的話回世界書那一則的字；經營開始了、這條線沒分序章、世界書沒寫，都回 ''
    async function _prologue(row) {
        if (typeof row.started !== 'function') return '';
        try {
            if (await row.started()) return '';
            const G = win.OS_WORLDGATE;
            return String((G && G.linePrologue && await G.linePrologue(row.line)) || '').trim();
        } catch (e) { console.warn('[LinePanel] 讀序章失敗', e); return ''; }
    }

    // 開演那句指令之後寫了幾章（不含指令那一則）；找不到那句回 -1。
    //   redo＝酒館正在重寫最後那一則（重新生成、左右滑）：開始生成時舊的那則還在聊天裡，不算（網頁版是先刪掉再寫，不用扣）
    async function chaptersSince(mark, redo) {
        if (!mark) return -1;
        try {
            const alone = win.OS_API && win.OS_API.isStandalone && win.OS_API.isStandalone();
            if (alone) {
                const sid = _sid(), all = (await win.OS_DB.getAllVnChapters()).filter(c => c && c.storyId === sid).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
                let from = -1;
                all.forEach((c, i) => { if (String(c.request || '').indexOf(mark) >= 0) from = i; });
                return from < 0 ? -1 : all.length - from;
            }
            const count = (msgs) => {
                if (!Array.isArray(msgs)) return -1;
                let from = -1;
                msgs.forEach((m, i) => { if (m && m.is_user && String(m.mes || m.message || '').indexOf(mark) >= 0) from = i; });
                if (from < 0) return -1;
                const last = msgs[msgs.length - 1], n = msgs.filter((m, i) => i > from && m && !m.is_user).length;
                return redo && n && last && !last.is_user ? n - 1 : n;
            };
            // 先看酒館記憶體裡的聊天（最新、不用等讀檔）；那裡只留最近一截、找不到那句時才讀整份檔
            let ctx = null;
            try { ctx = win.SillyTavern && win.SillyTavern.getContext ? win.SillyTavern.getContext() : null; } catch (e) {}
            const live = count(ctx && ctx.chat);
            if (live >= 0) return live;
            const V = win.VN_READER || window.VN_READER;
            return count((V && V.fetchFullChat) ? await V.fetchFullChat() : null);
        } catch (e) { console.warn('[LinePanel] 數章數失敗', e); return -1; }
    }
    // 開演那則這一輪會不會送給正文：會的話劇本不用再帶一份。拿不準一律當不會（重複一份好過沒有劇本）
    let _fresh = null;   // 剛送出去的那則：組提示詞的時候它還沒進聊天紀錄
    async function orderVisible(mark) {
        if (!mark) return false;
        const fresh = !!(_fresh && Date.now() - _fresh.at < 120000 && _fresh.text.indexOf(mark) >= 0);
        try {
            if (win.OS_API && win.OS_API.isStandalone && win.OS_API.isStandalone()) {
                const sid = _sid(), hit = (await win.OS_DB.getAllVnChapters()).filter(c => c && c.storyId === sid && c.content && String(c.request || '').indexOf(mark) >= 0).pop();
                if (!hit) return fresh;
                const sums = win.OS_DB.getGrandSummaries ? await win.OS_DB.getGrandSummaries(sid) : [];
                const top = (sums || []).reduce((a, b) => (a && a.count >= b.count ? a : b), null);
                return !(top && (top.coveredChapterIds || []).indexOf(hit.id) >= 0);
            }
            const ctx = win.SillyTavern && win.SillyTavern.getContext ? win.SillyTavern.getContext() : null;
            const m = ((ctx && ctx.chat) || []).filter(x => x && x.is_user && String(x.mes || x.message || '').indexOf(mark) >= 0).pop();
            return m ? !m.is_system : fresh;   // is_system＝大總結之後隱藏起來的
        } catch (e) { return false; }
    }
    // 正在演的那一段：{ …row.play() 的內容, n 正要寫的是第幾章 }；沒有在演回 null
    async function playing(row, redo) {
        if (typeof row.play !== 'function') return null;
        let q = null;
        try { q = await row.play(); } catch (e) { console.warn('[LinePanel] 讀這一段的劇本失敗', e); }
        if (!q || !q.script) return null;
        const had = await chaptersSince(q.mark, redo), n = Math.max(1, had + 1);
        // 已經演完的那一段：只有重新生成最後那一章時還要帶（刪掉那一章再寫，數起來正好是同一章）
        if (q.endAt && n !== q.endAt) return null;
        return Object.assign({}, q, { n });
    }

    // ① 每一輪交給寫正文的 AI。沒登記面板的線回 ''。
    async function ruleText(opts) {
        const row = await current();
        if (!row) return '';
        let now = '';
        try { now = String((await row.brief()) || '').trim(); } catch (e) { console.warn('[LinePanel] 讀面板現況失敗', e); }
        const pro = await _prologue(row), play = pro ? null : await playing(row, !!(opts && opts.redo));
        const L = ['這條線有一塊由玩家（螢幕前的人）自己操作的面板：' + row.what + '。這些事怎麼排、結果是什麼，由玩家在面板裡決定，正文不替玩家做這些決定，也不自己編名單和數字。'];
        const how = !pro && typeof row.how === 'function' ? String(row.how() || '') : '';
        if (how) L.push(how);
        if (pro) {
            L.push('這條線還在序章，面板還沒對主角開放。序章裡有什麼、沒有什麼、要走到哪，照下面這份。走到它寫的終點那一刻，正文才單獨寫一行 [Panel|主角要去做的事]，這一章收在那裡；玩家做完之後，結果會出現在下面的面板現況裡，下一章照現況接著寫。',
                '還沒走到終點的章節不要寫 [Panel|…]。',
                '序章：\n' + pro);
        } else if (play) {
            const left = play.max - play.n;
            L.push(`玩家已經在面板裡把${play.id}排好、跑完了，課表、數字、成敗和玩家當時做的決定都定了，寫在劇本裡。正文現在接著上一章，把${play.id}演出來。`,
                `${play.id}在 ${play.max} 章以內演完，該演的都演完了就收，不用湊滿。現在要寫的是第 ${Math.min(play.n, play.max)} 章。${left > 0 ? '這次回覆只寫這一章，演到一個段落就停，剩下的日子留給後面的章節，不要一次把整段演完。' : ''}篇幅照劇本分配：這一段的主線和發生的事是重點，沒有事的日子可以一句帶過。`,
                '劇本裡有的照著演，不改結果；劇本裡沒有的成敗、收入、名單和下一段的事，正文不自己加。數字是給正文拿捏輕重用的，不必念出來。',
                `終點：${play.goal}。時間最多走到這裡，再後面的還沒在面板裡排，不要寫。走到終點的那一章，結尾單獨寫一行 [Panel|${play.next}|變化]，這一章收在那裡。還沒走到終點的章節不要寫 [Panel|…]。`,
                left <= 0 ? '這是最後一章，要在這一章走到終點，並寫那一行 [Panel|…]。' : left <= 2 ? `後面只剩 ${left} 章，開始往終點收。` : '',
                play.back ? '變化：' + play.back : '',
                await orderVisible(play.mark) ? `${play.id}的劇本全文在寫著「${play.mark}」的那則訊息裡，照那一份演。` : `${play.id}的劇本：\n` + play.script,
                play.late || '');
        } else {
            let pace = '';
            try { pace = typeof row.pace === 'function' ? String((await row.pace()) || '') : ''; } catch (e) { console.warn('[LinePanel] 讀進度失敗', e); }
            if (pace) L.push(pace);
            L.push('主角動身去做這些事的那一刻，正文單獨寫一行 [Panel|主角要去做的事]，這一章寫到一個段落就收。' + (typeof row.play === 'function' ? '玩家做完之後，結果會整份送過來，下一章照它接著寫。' : '玩家做完之後，結果會出現在下面的面板現況裡，下一章照現況接著寫。'),
                '還沒要做這些事的章節不要寫 [Panel|…]。');
        }
        L.push('寫了 [Panel|…] 的那一章播完，面板會自己打開，由玩家在面板裡決定；這一章結尾的選項不要再問同一件事。');
        if (now) L.push('面板現況（正文提到團員、課表、數字時照這份）：\n' + now);
        return L.filter(Boolean).join('\n');
    }

    // 玩家送出的那一句後面接〔進度〕。沒有在演、那句就是開演指令：原句照回。重寫這一章時那句已經帶著舊的一行，先拿掉再接
    const STAMP = /\n*〔進度〕[^\n]*\s*$/;
    async function stamp(text) {
        const raw = String(text || '');
        try {
            const row = await current(), q = row && await playing(row);
            if (!q || raw.indexOf(q.mark) >= 0) return raw;
            const left = q.max - q.n, bare = raw.replace(STAMP, ''), end = `結尾單獨寫一行 [Panel|${q.next}|變化]，面板會自己打開`;
            return bare + `\n\n〔進度〕${q.id}在 ${q.max} 章以內演完，` + (left > 0
                ? `這次寫第 ${q.n} 章，只寫這一章，演到一個段落就停。${left <= 2 ? `後面只剩 ${left} 章，開始往終點收。` : ''}該演的都演完了就在那一章收，不用湊滿 ${q.max} 章；收的那一章，${end}。`
                : `這次是最後一章，要在這一章走到終點：${q.goal}。${end}。`);
        } catch (e) { console.warn('[LinePanel] 進度沒接上', e); return raw; }
    }

    // ② 播放器播到 [Panel|…]
    let _pend = null;   // { sid, note, fx 這一段戲的變化, again 重看最新一章, opened 自動開過了, done 做完的結果 }
    function seen(line, opts) {
        const bits = ((String(line || '').match(/^\[Panel\|\s*([^\]]*)\]?/i) || [])[1] || '').split('|');
        const note = (bits[0] || '').trim().slice(0, 60), fx = bits.slice(1).join('；').trim().slice(0, 600);
        const sid = _sid();
        _pend = { sid, note, fx, again: !!(opts && opts.again), opened: false, done: '' };
        current().then(row => {
            if (!row) { if (_pend && _pend.sid === sid) _pend = null; return; }   // 這條線沒有面板：正文亂寫的，不算
            const V = win.VN_Core || window.VN_Core;
            if (V && V.launchQuestToast) V.launchQuestToast(row.label, '這一章播完就過去', _lineName(row), row.icon);
        }).catch(() => {});
    }
    function reset() { _pend = null; }

    // 這一章走到終點了：正在演的那一段收掉、變化交給面板套進數值。沒有在演就什麼都不做，叫幾次都只算一次（由面板那邊的狀態擋）
    async function _finish(row, p) {
        if (typeof row.done !== 'function') return;
        try {
            const q = typeof row.play === 'function' ? await row.play() : null;
            if (!q || q.endAt) return;
            const n = await chaptersSince(q.mark);
            if (n >= 1) await row.done(p.fx || '', n);   // 剛按開演、新的一章還沒寫出來：這個記號是上一章的，不算演完
        } catch (e) { console.warn('[LinePanel] 這一段的變化沒套進面板', e); }
    }

    // 這一段的章數寫滿了，正文沒寫 [Panel|…]：當成寫了（變化沒有就是沒有）
    async function _overdue() {
        const sid = _sid(), row = await current(), q = row && typeof row.play === 'function' ? await row.play().catch(() => null) : null;
        if (!q || q.endAt || await chaptersSince(q.mark) < q.max || _pend || sid !== _sid()) return;
        _pend = { sid, note: q.next, fx: '', again: false, opened: false, done: '' };
    }

    // ③ 章末畫面出來就叫：直接打開。回 true＝開了
    async function auto(above, opts) {
        if (!_pend && !(opts && opts.replay)) await _overdue();
        const p = _pend;
        if (!p || p.opened || p.sid !== _sid()) return false;
        const row = await current();
        if (!row || _pend !== p || p.opened) return false;
        let begun = true;
        try { if (typeof row.started === 'function') begun = !!(await row.started()); } catch (e) {}
        if (_pend !== p || p.opened) return false;
        let live = null;
        try { live = typeof row.play === 'function' ? await row.play() : null; } catch (e) {}
        const ending = !!(live && !live.endAt) && await chaptersSince(live.mark) >= 1;   // 這一章把正在演的那一段演完了
        if (_pend !== p || p.opened || (p.again && begun && !ending)) return false;
        if (!underStory()) return false;   // 等的這一下已經離開劇情了
        p.opened = true;
        const r = await open(above);
        // 經營開始之後面板先到封面，看不出劇情要主角來做什麼：把正文寫的那件事講一次（序章那次打開就是要選的那一頁、演完一段那次面板自己會講結果，都不用講）
        if (r && begun && !ending && p.note) setTimeout(() => { try { if (underStory()) (win.AUI || window.AUI).toast(p.note, { duration: 4200 }); } catch (e) {} }, 1100);
        return r;
    }
    // 面板底下是不是停在章末的劇情（＝關掉面板會回到劇情）。看畫面不記旗標：在面板裡借劇情畫面演過一場，底下那章就收掉了，這裡自然變成否
    function underStory() {
        const ov = document.getElementById('vn-end-overlay'), vn = document.getElementById('aurelia-vn-panel');
        return !!(ov && ov.classList.contains('active') && vn && vn.style.display !== 'none' && vn.getClientRects().length);
    }
    // ④ 面板裡做完了劇情要的那件事
    function did(line, note) {
        if (!_pend || _pend.sid !== _sid()) return;
        _pend.done = String(note || '').slice(0, 60);
        try { win.dispatchEvent(new CustomEvent('aurelia:line-panel', { detail: { line } })); } catch (e) {}
    }

    // 結果直接送進劇情。只認「這一章寫了 [Panel|…]、底下就是那張章末畫面」：自己從手機打開面板做的事不替她送（送一句＝叫一次模型）
    async function tell(text) {
        if (!_pend || _pend.sid !== _sid() || !underStory()) return 'notasked';
        const G = win.OS_WORLDGATE || window.OS_WORLDGATE;
        if (!G || !G.sendToStory) return 'nofield';
        try { return await G.sendToStory(text); } catch (e) { console.warn('[LinePanel] 結果沒送進劇情', e); return 'nofield'; }
    }

    // 開演：玩家在面板裡按了，把指令送進劇情。回的字跟 tell 一樣
    async function run(text) {
        const G = win.OS_WORLDGATE || window.OS_WORLDGATE;
        if (!await current()) return 'notasked';
        if (!G || !G.sendToStory) return 'nofield';
        _fresh = { text: String(text || ''), at: Date.now() };
        try { return await G.sendToStory(text, { show: !underStory() }); } catch (e) { console.warn('[LinePanel] 開演沒送進劇情', e); return 'nofield'; }
    }

    // 面板的結果交給劇情的固定格式（每一格的意思見檔頭）
    function handoff(o) {
        ['mark', 'did', 'from', 'start', 'pace', 'end', 'title', 'body'].forEach(k => {
            const v = o && o[k];
            if (k === 'from' ? typeof v !== 'string' : !(v && v.length)) throw new Error('[LinePanel] 送進劇情的那一則少了「' + k + '」');
        });
        const li = (a) => a.filter(Boolean).map(x => '- ' + x);
        return [o.mark, o.did, '',
            '【怎麼接上一章】', ...li([
                o.from ? `上一章停在主角要去「${o.from}」。這件事主角現在已經做完了，結果就是下面寫的內容。` : '先接回上一章停住的場面。主角在那之後已經做完了這件事，結果就是下面寫的內容。',
                o.start,
                '上一章已經演過的對話和動作不要重寫，也不要跳過這段銜接。']), '',
            '【怎麼演】', ...li([].concat(o.pace, `什麼時候算演完：${o.end}。`, '下面寫定的內容照著演，不要改，也不要另外加結果。')), '',
            `【${o.title}】`, o.body].join('\n');
    }
    // 這一章叫主角去做的事（正文寫的那行）；沒寫過回 ''。handoff 的 from 用它
    const asked = () => _pend && _pend.sid === _sid() ? _pend.note : '';

    // ⑤ 章末簡報卡問。回 null＝這一章沒寫（或這條線沒有面板）
    async function pending() {
        const p = _pend;
        if (!p || p.sid !== _sid()) return null;
        const row = await current();
        if (!row || _pend !== p) return null;
        return { label: row.label, icon: 'fa-solid ' + row.icon, note: p.done || p.note || _lineName(row) };
    }

    // 打開面板（auto 或牌子點了）
    async function open(above) {
        const row = await current();
        if (!row) return false;
        if (_pend && _pend.sid === _sid()) await _finish(row, _pend);
        if (typeof above === 'function') { above(row.app); return true; }
        const CC = win.AureliaControlCenter || window.AureliaControlCenter;
        if (!CC || !CC.launchGameApp) return false;
        CC.launchGameApp(row.app);
        return true;
    }

    const API = { register, current, ruleText, stamp, seen, reset, auto, underStory, did, tell, run, handoff, asked, pending, open, chaptersSince, orderVisible, playing: async () => { const row = await current(); return row ? playing(row) : null; }, _rows: ROWS };
    win.OS_LINE_PANEL = API;
    if (win !== window) window.OS_LINE_PANEL = API;
})();
