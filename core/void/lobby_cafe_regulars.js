// ----------------------------------------------------------------
// [檔案] core/void/lobby_cafe_regulars.js
// 職責：☕ 書咖「點一份送人」的收尾：現在能送給誰（targets）、送出去（deliver）、收到的人頭上冒一下、有機率湊一場小劇場。
//   店裡的常客、店員、送餐、老鼠和髒汙由浮島畫（lobby_isle.js 的 cafeNow 給到店紀錄；畫的程式在 core/isle/isle.js）。
//   另外管兩件小事：常客待多久（stay）、主角存檔裡舊的常客走路圖網址換成現在這批（dollUrl）。
// 依賴：window.LobbyStage._b 橋（排在 lobby_stage.js 後面）；lobby_npcs.js 的 _startCafe 在書咖場景叫 mount()。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const W = window.parent || window;
    // 🚨 素材庫鎖 commit 抓（sound-files 超過 jsDelivr 的上限，用 @main 抓沒人抓過的圖會隨機 403）；aurelia_gate.js 的 DOLL_BASE 同一個 commit 一起換
    const DOLL_REF = '6365689db82f9037aae861d8ba42ff1438518c8f';
    function _hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h; }
    // 待多久（分鐘）：賣完走掉的一下下、沒點東西的一會兒、有點的 25～44 分
    function _stay(l) {
        if (l.miss) return 4;
        if (!l.price) return 6;
        return 25 + (_hash(String(l.id || (l.key + ':' + l.t))) % 20);
    }

    let _live = null;
    function mount() {
        const LS = window.LobbyStage, _b = LS && LS._b;
        if (!_b) return false;
        const S = _b.S, world = S.world;
        const alive = () => S.active && S.scene === 'cafe' && S.world === world;
        const GIFT_THEATER = 0.5;
        const toast = (s) => { try { (W.AUI || window.AUI).toast(s); } catch (e) {} };
        const giftPop = (r, item) => {
            const el = document.createElement('div');
            el.className = 'lstage-gift-pop';
            el.innerHTML = '<i class="fa-solid fa-gift"></i><span></span>';
            el.lastChild.textContent = item;
            el.style.left = Math.round(r.x) + 'px';
            el.style.top = Math.round(r.y - (r.h || 120) - 78) + 'px';   // 比小劇場泡泡（頭頂上 40）再高一層，兩個一起出現才不疊
            S.world.appendChild(el);
            setTimeout(() => el.remove(), 6200);
        };
        const receive = (gf) => {
            const r = S.npcs.find(n => n && n.key === gf.key && n.el && n.el.isConnected);
            const name = r ? r.name : '對方';
            if (!r || !alive()) { toast(name + '已經走了，「' + gf.item + '」先放在櫃檯'); return; }
            giftPop(r, gf.item);
            toast('「' + gf.item + '」送到' + r.name + '面前了');
            // 🎬 有機率湊一場小劇場
            const T = window.LobbyTheater;
            if (!T || !T.startWith || !T.eligible || Math.random() >= GIFT_THEATER) return;
            const pool = T.eligible();
            if (pool.indexOf(r) < 0) return;   // 常客照腳本跑、沒人設，不湊
            const b = pool.filter(n => n !== r).sort((x, y) => Math.hypot(x.x - r.x, x.y - r.y) - Math.hypot(y.x - r.x, y.y - r.y))[0];
            if (!b) return;
            // 🚨 11-19：送餐點給別人，收到的人誤以為送的人是小劇場裡的人——只寫「委託人不在這一幕」，模型就把送的人安到旁邊那位身上。
            //   送的人、不是誰、怎麼知道的都寫死；小劇場規則「不把委託人寫進來」這一場要開一個口（可以提起她，她不出場）
            const extra = '送這份東西的人是委託人（玩家）：委託人在視差書咖點了一份「' + gf.item + '」，請店員端到' + r.name + '面前' +
                (gf.note ? '，還附了一張紙條：「' + gf.note + '」' : '') + '。店員放下時說了「這是委託人點給你的」，所以' + r.name + '知道是委託人送的。\n' +
                '- 不是' + b.name + '送的，也不是店員送的：' + b.name + '只是剛好在旁邊看到，兩人都不能誤會成是對方送的。\n' +
                '- 這一場例外：兩人可以聊起委託人、猜委託人為什麼送、要不要回禮，但委託人本人不在場、不出場、沒有台詞。\n' +
                '- 這一場從' + r.name + '剛收到這份東西聊起。' + _whoSent(r);
            if (T.startWith(r, b, extra)) toast(r.name + '和' + b.name + '好像聊起來了，點他們頭上的泡泡可以偷聽');
        };
        // 委託人是誰（11-19 補上用戶人設）：照大廳一對一聊天那套，收到的人認得的那個她
        //   （書裡的角色＝那個故事那一輪的人設，管理員＝現在用的；void_terminal.js 的 userPersonaFor）。寫「委託人」不寫「她」：人設不一定是女生
        const _whoSent = (r) => {
            const VT = W.VoidTerminal || window.VoidTerminal;
            const p = VT && VT.userPersonaFor ? VT.userPersonaFor(r) : null;
            if (!p || !p.name) return '';
            return '\n\n【委託人是誰（' + r.name + '認得的委託人）】\n' + p.name + (p.desc ? '：' + p.desc : '') +
                '\n- 兩人提起委託人時照這個認識、可以叫這個名字；委託人本人照樣不出場、沒有台詞。';
        };
        _live = { world, deliver: (o) => {
            if (!o || !o.key || !alive()) return false;
            if (window.LobbyIsle && window.LobbyIsle.cafeGift(o)) return true;   // 坐著的常客：島上的店員端過去
            if (!S.npcs.some(n => n && n.key === o.key)) return false;
            setTimeout(() => receive({ key: o.key, item: String(o.item || ''), note: String(o.note || '').slice(0, 40) }), 6000);
            return true;
        } };
        return true;
    }

    // 🎁 點一份送人：現在書咖裡能送給誰（她自己、正要走的不算）；大廳不在書咖＝空的
    function targets() {
        const LS = window.LobbyStage, S = LS && LS._S;
        if (!_live || !S || !S.active || S.scene !== 'cafe' || S.world !== _live.world) return [];
        const seen = new Set();
        return (S.npcs || []).filter(n => n && n !== S.player && n.name && n.key && n.el && n.el.isConnected && !n._leaving && !seen.has(n.key) && seen.add(n.key))
            .map(n => ({ key: n.key, name: n.name })).concat(window.LobbyIsle ? window.LobbyIsle.cafeGuests() : []);
    }

    window.LobbyCafeRegulars = {
        mount, targets, stay: _stay,
        // 主角存檔裡的常客走路圖網址是挑的那天的 commit：一律換成現在這批，重拍過頭髮衣服才跟著新
        dollUrl: (u) => String(u).replace(/(\/sound-files@)[^/]+(\/cafe_dolls_v1\/)/, '$1' + DOLL_REF + '$2'),
        deliver: (o) => !!(_live && _live.deliver(o)),   // { key, item, note } → 店員端過去；不在書咖回 false
    };
})();
