// ----------------------------------------------------------------
// [檔案] os_mock_packs_lobby.js（測試模式的內建假回覆包：大廳對話、城市地圖探索）
//   跟 os_mock_packs.js 同一套：只有選「自動骰預設文本」才由 os_mock.js 的 ensurePacks 載進來，不登記進 index.js／index.html。
//   每則回覆照那一通 system 要的格式寫，過得了那一通的解析：
//     lobby_chat（標籤 iris_chat）→ core/void_terminal.js 的 playIrisSequence：[Nar|…]、[Char|名字|表情|「…」]
//       名字照 system 的「角色對話：[Char|名字|」抓（瀅瀅、柴郡、店裡的 NPC 都是這行），抓不到才退回瀅瀅
//     map（沒有標籤）→ os_phone/map/map_core.js 的 scanForCharacters：[📖|#n|描述]、[NPC|名|身分|動作|台詞]、[🔍|#n|emoji|標題|描述|x:,y:]
//       有要 <scene-map> 的那種不畫小地圖（測試模式生圖也是假圖），發現物照樣併進一張只有發現物的空圖
//   測 tmp/gemini_bugs/lobby_pack_test.cjs
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const str = (x) => String(x == null ? '' : x);
    const V3 = (fn) => [0, 1, 2].map(i => (c) => fn(c, i));

    // ── 大廳對話：誰在講
    function speaker(c) {
        const sys = str(c && c.system);
        const m = sys.match(/角色對話：\[Char\|([^|\]\n]{1,20})\|/) || sys.match(/^你現在是「([^」(（\s]{1,20})/m);
        return m ? m[1].trim() : '瀅瀅';
    }
    const CHAT = [
        (n) => '[Nar|(' + n + '停下手邊的事，抬頭看過來。)]\n[Char|' + n + '|smile|「（測試回覆）你來啦。今天想聊點什麼？」]',
        (n) => '[Nar|(' + n + '想了一下，手指輕輕敲著桌面。)]\n[Char|' + n + '|think|「（測試回覆）嗯……這個問題我得好好想想。」]\n[Char|' + n + '|normal|「先坐吧，我們慢慢說。」]',
        (n) => '[Char|' + n + '|surprise|「（測試回覆）咦，你剛剛說的那個，我好像在哪裡聽過。」]\n[Nar|(店裡的燈閃了一下，又恢復正常。)]',
    ];
    const lobbyChat = (c, i) => CHAT[i](speaker(c));

    // ── 地圖探索
    const NAMES = ['測試路人甲', '測試路人乙', '測試路人丙', '測試路人丁'];
    const ROLES = ['巡邏警衛', '外送員', '觀光客', '清潔工'];
    const ACTS = ['靠在欄杆邊滑手機', '抱著一疊文件快步走過', '抬頭對著高處拍照', '推著清潔車慢慢移動'];
    const LINES = ['「今天人真多。」', '「借過一下，趕時間！」', '「這裡的景色真不錯。」', '「地板剛拖過，小心滑。」'];
    const INTRO = ['（測試回覆）大廳裡人來人往，空調的聲音很輕。', '（測試回覆）陽光從高處的窗戶斜斜照進來，地上一片亮。', '（測試回覆）遠處傳來電梯到站的提示音。'];
    const DISC = [['🗝️', '遺落的鑰匙卡', '躺在長椅底下，邊角磨得發白'], ['📄', '一張傳單', '印著下週活動的日期'], ['☕', '還溫的咖啡', '杯身上寫著一個沒見過的名字']];
    function mapScan(c, i) {
        const n = 2 + (i % 2), out = [];
        out.push('[📖|#1|' + INTRO[i % INTRO.length] + ']');
        for (let k = 0; k < n; k++) {
            const j = (i + k) % NAMES.length;
            out.push('[NPC|' + NAMES[j] + '|' + ROLES[j] + '|' + ACTS[j] + '|' + LINES[j] + ']');
        }
        const d = DISC[i % DISC.length];
        out.push('[🔍|#1|' + d[0] + '|' + d[1] + '|' + d[2] + '|x:' + (20 + i * 25) + ',y:' + (40 + i * 10) + ']');
        return out.join('\n');
    }
    

    const pack = {
        id: 'lobby',
        name: '大廳與地圖內建',
        replies: {
            'lobby_chat/iris_chat': V3(lobbyChat),
            'lobby_chat': V3(lobbyChat),
            'map': V3(mapScan),
        },
    };
    (win.OS_MOCK_PACKS = win.OS_MOCK_PACKS || []).push(pack);
    if (win !== window) window.OS_MOCK_PACKS = win.OS_MOCK_PACKS;
})();
