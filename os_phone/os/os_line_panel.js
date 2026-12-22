// ----------------------------------------------------------------
// [檔案] os_line_panel.js — 線的面板：劇情寫一行標記 → 這一章播完自己打開那條線的經營面板 → 做完回劇情 → 面板現況每輪帶回給正文
// ----------------------------------------------------------------
// 一條線（os_chat_tidy.js 的 OS_LINES：主線／素顏企劃／警探）可以登記一塊「由玩家自己操作」的面板。
// 這支只管四件事，每條線共用：
//   ① ruleText()   每一輪交給寫正文的 AI：這條線有面板、什麼時候寫 [Panel|…]、面板現況（酒館 os_app_memory_inject 的 injectLinePanel、
//                  網頁版 os_api_engine 的 _buildStandaloneContext 都叫這支，同一份字、同一個深度；跟世界門「通知主角」同一套接法）
//   ② seen(line)   播放器播到 [Panel|…]（vn_core 的 next() 和略過那段都叫；重看舊章不叫）：記著，飄一張小卡，不打斷劇情
//   ③ auto(above)  章末畫面一出來就叫（vn_core 的 next()）：這一章有寫 → 直接打開面板，一章只自動開一次。
//                  從章節重看「最新一章」（opts.again）只有序章那件事還沒做才再自動開；平常每週那種只出牌子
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
// 不叫模型、不開計時器、不存檔：記號只活在這一章（換章 reset），現況每輪現問。
(function () {
    'use strict';
    const win = window.parent || window;

    const ROWS = [
        { line: 'raw', app: 'raw', label: '到排練室', icon: 'fa-star',
          what: '排練室裡的經營：選團別、排這週的課、簽人、接通告、看週報',
          brief: () => (win.OS_RAW && win.OS_RAW.lineBrief) ? win.OS_RAW.lineBrief() : '',
          started: () => (win.OS_RAW && win.OS_RAW.lineStarted) ? win.OS_RAW.lineStarted() : true },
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

    // ① 每一輪交給寫正文的 AI。沒登記面板的線回 ''。
    async function ruleText() {
        const row = await current();
        if (!row) return '';
        let now = '';
        try { now = String((await row.brief()) || '').trim(); } catch (e) { console.warn('[LinePanel] 讀面板現況失敗', e); }
        const pro = await _prologue(row);
        const L = ['這條線有一塊由玩家（螢幕前的人）自己操作的面板：' + row.what + '。這些事怎麼排、結果是什麼，由玩家在面板裡決定，正文不替玩家做這些決定，也不自己編名單和數字。'];
        if (pro) {
            L.push('這條線還在序章，面板還沒對主角開放。序章裡有什麼、沒有什麼、要走到哪，照下面這份。走到它寫的終點那一刻，正文才單獨寫一行 [Panel|主角要去做的事]，這一章收在那裡；玩家做完之後，結果會出現在下面的面板現況裡，下一章照現況接著寫。',
                '還沒走到終點的章節不要寫 [Panel|…]。',
                '序章：\n' + pro);
        } else {
            L.push('主角動身去做這些事的那一刻，正文單獨寫一行 [Panel|主角要去做的事]，這一章寫到一個段落就收。玩家做完之後，結果會出現在下面的面板現況裡，下一章照現況接著寫。',
                '還沒要做這些事的章節不要寫 [Panel|…]。');
        }
        L.push('寫了 [Panel|…] 的那一章播完，面板會自己打開，由玩家在面板裡決定；這一章結尾的選項不要再問同一件事。');
        if (now) L.push('面板現況（正文提到團員、課表、數字時照這份）：\n' + now);
        return L.join('\n');
    }

    // ② 播放器播到 [Panel|…]
    let _pend = null;   // { sid, note, again 重看最新一章, opened 自動開過了, done 做完的結果 }
    function seen(line, opts) {
        const note = ((String(line || '').match(/^\[Panel\|\s*([^\]]*)\]?/i) || [])[1] || '').trim().slice(0, 60);
        const sid = _sid();
        _pend = { sid, note, again: !!(opts && opts.again), opened: false, done: '' };
        current().then(row => {
            if (!row) { if (_pend && _pend.sid === sid) _pend = null; return; }   // 這條線沒有面板：正文亂寫的，不算
            const V = win.VN_Core || window.VN_Core;
            if (V && V.launchQuestToast) V.launchQuestToast(row.label, '這一章播完就過去', _lineName(row), row.icon);
        }).catch(() => {});
    }
    function reset() { _pend = null; }

    // ③ 章末畫面出來就叫：直接打開。回 true＝開了
    async function auto(above) {
        const p = _pend;
        if (!p || p.opened || p.sid !== _sid()) return false;
        const row = await current();
        if (!row || _pend !== p || p.opened) return false;
        let begun = true;
        try { if (typeof row.started === 'function') begun = !!(await row.started()); } catch (e) {}
        if (_pend !== p || p.opened || (p.again && begun)) return false;
        if (!underStory()) return false;   // 等的這一下已經離開劇情了
        p.opened = true;
        const r = await open(above);
        // 經營開始之後面板先到封面，看不出劇情要主角來做什麼：把正文寫的那件事講一次（序章那次打開就是要選的那一頁，不用講）
        if (r && begun && p.note) setTimeout(() => { try { if (underStory()) (win.AUI || window.AUI).toast(p.note, { duration: 4200 }); } catch (e) {} }, 1100);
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
        if (typeof above === 'function') { above(row.app); return true; }
        const CC = win.AureliaControlCenter || window.AureliaControlCenter;
        if (!CC || !CC.launchGameApp) return false;
        CC.launchGameApp(row.app);
        return true;
    }

    const API = { register, current, ruleText, seen, reset, auto, underStory, did, tell, pending, open, _rows: ROWS };
    win.OS_LINE_PANEL = API;
    if (win !== window) window.OS_LINE_PANEL = API;
})();
