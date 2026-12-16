// ----------------------------------------------------------------
// [檔案] os_mock_packs_phone.js（測試模式的內建假回覆包：手機）
//   只有選「自動骰預設文本」才由 os_mock.js 的 ensurePacks 載進來，不登記進 index.js／index.html。
//   每則回覆照那一通呼叫端的解析器寫（不是照提示詞猜），過得了解析、功能能往下走：
//     phone_chat → wx/wx_core.js 送出那通的 onFinishReply／parseAndProcess（<chat> 容器、一行一顆泡泡，不帶 [名字] 就算這一間）；
//                  朋友驗證 sendFriendRequest → _applyRelayReply 的 _friendTagsOf（<friend_accept/>／<friend_decline>）；
//                  wx/wx_contacts.js 找人 → [Contact|id|private|名|簡介]、[Contact|id|group|名|簡介|id,id]
//     call → os_dialer.js 的 _extractSpoken／_splitSpeech（一句一行，不寫 [不接]、不寫掛斷，通話照常接通往下走）
//     wx_summary → wx/wx_summary.js 的 _cleanOut（純文字一節；併節那通也是一節）
//     wx_tidy → wx/wx_core.js storyTidy 的 JSON.parse＋_storyTidyApply（{merge,rename,people}；只改 name＝id 那種代號名）
//     heartbeat → os_heartbeat.js fire → wxApp.applyIncoming（<chat>、<moment_skip/>、不是好友時 <friend_request>／<friend_unblock/>）
//                  🚨 os_heartbeat.js scheduleAhead 那條是把整包交給托管伺服器去叫模型（OS_RELAY.submit），自動骰攔不到
//     weibo → wb/wb_core.js 的 parsePosts（[wb_post]…[/wb_post]、[wb_reply] 的 [Target: id] 從 prompt 抓）
//     tarot → os_tarot.js 的 parseSpreadReply（SPREAD=代號）、_reply（純文字解讀，不帶 [drew a card]）
//     takeout → wx/wx_takeout.js 的 parseShops（<shop name eta note>品名|價格</shop>，家數照 prompt）
//     vision → os_phone_image.js describeImages（<photo n="i">描述</photo>，張數照 prompt）
//     wx_theme → wx/wx_theme_pack.js 的 _parseAi（<palette>＋<theme name>）、_askPalette／_askPairs（<palette>）、_askInk（<ink>）
//     wx_bubble → wx/wx_bubble_ai.js 的 pickCss（chatMain 沒帶 keepCodeFences，圍欄會被剝掉，所以只回純 CSS，說明放 CSS 註解）
//     phone_theme → os_phone_theme.js 的 _pickJson＋_clean＋_missing（格子名照 prompt 的「設定名稱：」抓）、修顏色那通 {"vars":{…}}
//     apps → 應用工坊／創作室做的 app 裡 st.callAI（core/void/app_runtime.js、os_studio.js 預覽、vn_dynamic_parser.js）：
//            格式由各 app 自己定，照 prompt 裡的 JSON 範例填同樣的鍵，或照 [標籤|{佔位}] 範本填一兩行，都沒有就回一段字
//     studio → os_studio.js 製作面板 extractAndParseJson（<json> 八鍵；改面板那通也回整包 <json>，走「大改」那條）、
//              特效 OS_FX.validate、變數包 onSave、VN 主題 _vthPickCss（純 CSS）、
//              os_studio_persona.js 的 _mcParseSegs（<persona><seg label>）、os_studio_worldbook.js 的 _wbParseOps（<wb op="add">）
//   測 tmp/mock_cover/phone_test.cjs（每個鍵每則候選丟進真正的解析／真的觸發那個功能）。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const str = (x) => String(x == null ? '' : x);
    const at = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];
    const V3 = (fn) => [0, 1, 2].map(v => (c) => fn(c, v));
    const P = (c) => str(c && c.prompt);
    const g1 = (text, re) => { const m = str(text).match(re); return m ? str(m[1]).trim() : ''; };
    const rid = () => Math.random().toString(36).slice(2, 7);
    const T = '（測試回覆）';

    // ── 手機聊天
    const CHAT_LINES = [
        [T + '收到，我剛好在忙，等等再細說。', '你那邊還好嗎？'],
        [T + '哈哈，這個我也想過。', '晚點一起去吃東西？', '我知道一家新開的店。'],
        [T + '嗯，我記下了。', '有事再叫我。'],
    ];
    function phoneChat(c, v) {
        const p = P(c);
        if (/送了朋友驗證給你/.test(p)) {
            return v === 2 ? '<friend_decline>' + T + '再讓我想想。</friend_decline>'
                : '<friend_accept/>\n<chat>\n' + T + '好啦，加回來了。\n之前的事就算了。\n</chat>';
        }
        if (/【搜尋指令】/.test(p)) {
            const s = rid();
            const ppl = [['甲', '在咖啡店打工的學生'], ['乙', '常在公園慢跑的上班族'], ['丙', '樓下書店的店員']].slice(0, 2 + (v % 2));
            const ids = ppl.map((x, k) => 'test_npc_' + s + k);
            const out = ppl.map((x, k) => '[Contact|' + ids[k] + '|private|測試路人' + x[0] + '|' + T + x[1] + ']');
            if (v !== 1) out.push('[Contact|test_grp_' + s + '|group|測試小組|' + T + '一起測試的群組|' + ids.join(',') + ']');
            return out.join('\n');
        }
        return '<chat>\n' + at(CHAT_LINES, v).join('\n') + '\n</chat>';
    }

    // ── 主動傳訊（心跳）
    function heartbeat(c, v) {
        const p = P(c);
        if (/你們現在不是 Ping 好友/.test(p)) return v === 0 ? '<moment_skip/>' : '<friend_request>' + T + '之前是我太衝動了，加回來好嗎？</friend_request>';
        if (/你把對方拉黑了/.test(p)) return v === 0 ? '<moment_skip/>' : '<friend_unblock/>\n<chat>\n' + T + '算了，放你出來。\n</chat>';
        if (v === 2) return '<moment_skip/>';
        return '<chat>\n' + at([[T + '在幹嘛？', '突然想到你。'], [T + '今天天氣不錯欸。']], v).join('\n') + '\n</chat>';
    }

    // ── 電話
    const CALL = [
        [T + '喂？我在。', '你突然打來，怎麼了嗎？'],
        [T + '嗯嗯，我聽著。', '你慢慢說，不急。', '我這邊有點吵，聽得到嗎？'],
        [T + '好啊，那就這樣說定了。', '還有別的事嗎？'],
    ];
    const call = (c, v) => at(CALL, v).join('\n');

    // ── 聊天室記錄整理
    function wxSummary(c, v) {
        if (/併成\*\*一節\*\*|併成一節/.test(P(c))) return T + '這幾節記錄裡，兩人約好了週末見面，也把之前借的東西還清了；中間吵過一次，後來和好。';
        return at([
            T + '兩人聊了最近的工作，約好下週六一起吃晚餐，地點還沒定。',
            T + '對方轉了一筆錢當生日禮物，主角收下了；兩人說好之後要一起去看展。',
            T + '主角提到一件還沒告訴別人的事，對方答應保密；聊天最後氣氛輕鬆。',
        ], v);
    }

    // ── 聊天室整理：只把「名字＝代號」的那幾間改成中文名，不合併、不改人名（測試別把她的聊天室併掉）
    function wxTidy(c, v) {
        let rooms = [];
        try { const o = JSON.parse(str(c && c.user)); rooms = (o && Array.isArray(o.rooms)) ? o.rooms : []; } catch (e) {}
        const rename = v === 0 ? [] : rooms.filter(r => r && r.id && (r.name === r.id || /^[a-z0-9_\-]+$/i.test(str(r.name))))
            .slice(0, 3).map((r, k) => ({ id: r.id, name: '測試群組' + (k + 1) }));
        return JSON.stringify({ merge: [], rename: rename, people: [] });
    }

    // ── 微博
    const WB_POSTS = [
        ['測試路人甲', 'personal', '10分鐘前', T + '今天的咖啡特別好喝，排隊排了二十分鐘也值得。', ['路人A: 哪一家？', '測試路人甲: 回覆 路人A：不告訴你', '路人B: 回覆 測試路人甲：那你發出來幹嘛']],
        ['測試城市快訊', 'media', '1小時前', T + '市區今晚有煙火表演，交通管制從八點開始。', ['路人C: 終於等到了', '路人D: 會不會下雨啊']],
        ['測試路人乙', 'personal', '剛剛', T + '下班路上看到一隻很胖的貓，牠完全不怕人。', ['路人E: 想看照片', '路人F: 胖貓最可愛']],
        ['測試路人丙', 'personal', '3小時前', T + '終於把拖了一個月的報告交出去了，今晚要好好睡一覺。', ['路人G: 辛苦了', '路人H: 恭喜解脫']],
    ];
    const wbPost = (p) => '[wb_post]\n[Author: ' + p[0] + ']\n[Type: ' + p[1] + ']\n[When: ' + p[2] + ']\n[Post: ' + p[3] + ']\n[Comments: ' + p[4].join('|') + ']\n[/wb_post]';
    const wbReply = (id, who, text) => '[wb_reply]\n[Target: ' + id + ']\n[Author: ' + who + ']\n[Content: ' + text + ']\n[/wb_reply]';
    function weibo(c, v) {
        const p = P(c);
        const focus = g1(p, /User is focusing on Post ID: ([^\s.]+)/);
        if (focus) {
            const rs = [['測試路人甲', T + '說得太好了！'], ['測試路人乙', '回覆 測試路人甲：' + T + '我也這麼覺得。'], ['測試路人丙', T + '收藏了，晚點再看。']];
            return rs.slice(0, 2 + (v % 2)).map(r => wbReply(focus, r[0], r[1])).join('\n');
        }
        const out = [wbPost(at(WB_POSTS, v)), wbPost(at(WB_POSTS, v + 1))];
        const ids = (c.grabAll ? c.grabAll(/\[ID: ([^\]\s]+)\]/) : []).filter(Boolean);
        if (ids.length) out.push(wbReply(ids[0], '測試路人丁', T + '路過留個言。'));
        return out.join('\n');
    }

    // ── 占卜：先挑牌陣（SPREAD=），再解牌
    function tarot(c, v) {
        const s = str(c && c.system);
        if (/SPREAD\s*=/.test(s)) return 'SPREAD=' + at(['one', 'time', 'action'], v) + '\n' + at(['抽一張就夠', '三張看來龍去脈', '三張看該怎麼做'], v);
        const cards = (c.grabAll ? c.grabAll(/^\d+\.\s*【[^】]*】([^\[\n]+?)\s*\[/m) : []).map(x => str(x).trim()).filter(Boolean);
        const first = cards[0] || '這張牌';
        return at([
            T + '先看「' + first + '」。它說的是你最近心裡一直放不下的那件事。\n\n整體來看，事情還沒走到死路，只是你需要先停下來看清楚自己要什麼。',
            T + '牌面很有意思。「' + first + '」放在這個位置，代表起點其實比你以為的穩。\n\n接下來的走向取決於你願不願意先開口。',
            T + '這組牌偏向提醒，不是警告。「' + first + '」要你別急著下結論。\n\n給自己一點時間，答案會自己浮上來。',
        ], v);
    }

    // ── 外送找店
    const SHOPS = [
        ['測試便當店', '25', '家常便當，份量很足', [['排骨便當', 95], ['雞腿便當', 110], ['滷肉飯', 45], ['燙青菜', 35], ['味噌湯', 20]]],
        ['測試麵館', '30', '手工拉麵', [['牛肉麵', 160], ['擔擔麵', 120], ['餛飩湯', 70], ['小菜拼盤', 60], ['酸梅湯', 30]]],
        ['測試飲料站', '15', '現搖茶飲', [['珍珠奶茶', 55], ['四季春', 35], ['檸檬綠', 50], ['鮮奶茶', 65], ['冬瓜檸檬', 45]]],
        ['測試甜點屋', '35', '手作蛋糕', [['草莓蛋糕', 120], ['提拉米蘇', 130], ['布丁', 60], ['可麗露', 70], ['熱可可', 80]]],
        ['測試宵夜攤', '40', '開到半夜的鹽酥雞', [['鹽酥雞', 70], ['甜不辣', 40], ['四季豆', 40], ['雞皮', 35], ['米血', 30]]],
        ['測試早餐店', '20', '早午餐', [['火腿蛋吐司', 45], ['蘿蔔糕', 40], ['鮪魚蛋餅', 50], ['大冰奶', 35], ['薯餅', 25]]],
    ];
    function takeout(c, v) {
        const n = Math.max(1, Math.min(6, parseInt(g1(P(c), /請列出\s*(\d+)\s*家/), 10) || 4));
        const tag = rid().slice(0, 3);
        const out = [];
        for (let k = 0; k < n; k++) {
            const s = at(SHOPS, v * 2 + k);
            out.push('<shop name="' + s[0] + tag + '" eta="' + s[1] + '" note="' + T + s[2] + '">\n' + s[3].map(d => d[0] + '|' + d[1]).join('\n') + '\n</shop>');
        }
        return out.join('\n');
    }

    // ── 看圖
    function vision(c, v) {
        const n = Math.max(1, Math.min(20, parseInt(g1(P(c), /一共\s*(\d+)\s*張/), 10) || 1));
        const D = ['一張室內照，桌上有一杯咖啡和一本攤開的書，光線偏暖。', '戶外的街景，有幾個路人走過，天空是陰天。', '一個人的自拍，穿著深色外套，背景是一面白牆。'];
        const out = [];
        for (let k = 0; k < n; k++) out.push('<photo n="' + (k + 1) + '">' + T + at(D, v + k) + '</photo>');
        return out.join('\n');
    }

    // ── 聊天 app 主題：三套配色（每一對字跟底都拉得夠開）
    const WXP = [
        { name: '測試晨光', page: '#f3efe6', surface: '#ffffff', header: '#2f4858', bar: '#ffffff', ink: '#1f2328', ink3: '#5a616b', pageInk: '#2a2e33', headerInk: '#ffffff', barInk: '#2f4858', accent: '#2f6f8f', onAccent: '#ffffff', line: '#ddd6c8' },
        { name: '測試夜航', page: '#14161b', surface: '#22252d', header: '#0d0f13', bar: '#1b1e25', ink: '#eef0f4', ink3: '#b3b9c4', pageInk: '#d9dde4', headerInk: '#eef0f4', barInk: '#cfd5df', accent: '#79c0ff', onAccent: '#0b1220', line: '#363b46' },
        { name: '測試暖木', page: '#fbf3e6', surface: '#fffaf2', header: '#6b3e22', bar: '#fff6ea', ink: '#3a2a1e', ink3: '#6e5544', pageInk: '#4a3626', headerInk: '#fff6ea', barInk: '#6b3e22', accent: '#a4471f', onAccent: '#ffffff', line: '#e6d5bf' },
    ];
    const wxPalette = (S) => '<palette>\n' + [['--wx-page', S.page], ['--wx-surface', S.surface], ['--wx-header', S.header], ['--wx-bar', S.bar],
        ['--wx-ink', S.ink], ['--wx-ink-3', S.ink3], ['--wx-page-ink', S.pageInk], ['--wx-header-ink', S.headerInk], ['--wx-bar-ink', S.barInk],
        ['--wx-accent', S.accent], ['--wx-on-accent', S.onAccent], ['--wx-line', S.line]].map(x => x[0] + ': ' + x[1]).join('\n') + '\n</palette>';
    const wxCss = (S) => [
        '.wx-shell { background: ' + S.page + ' !important; color: ' + S.pageInk + ' !important; }',
        '.wx-header { background: ' + S.header + ' !important; color: ' + S.headerInk + ' !important; border-bottom: 1px solid ' + S.line + '; }',
        '.wx-chat-item { background: ' + S.surface + ' !important; color: ' + S.ink + ' !important; border-radius: 12px; margin: 4px 8px; }',
        '.wx-bottom-nav { background: ' + S.bar + ' !important; color: ' + S.barInk + ' !important; border-top: 1px solid ' + S.line + '; }',
        '.wx-tab.active { color: ' + S.accent + ' !important; }',
        '.wx-input-bar { background: ' + S.bar + ' !important; color: ' + S.barInk + ' !important; }',
    ].join('\n');
    function wxTheme(c, v) {
        const s = str(c && c.system), S = at(WXP, v);
        if (/<ink> 那一塊|只輸出 <ink>/.test(s)) {
            const parts = (c.grabAll ? c.grabAll(/・(\.[a-z][\w-]*)（/) : []).filter(Boolean);
            return '<ink>\n' + (parts.length ? parts : ['.wx-icon-btn']).map(p => p + ': ' + S.ink).join('\n') + '\n</ink>';
        }
        if (/只輸出 <palette>/.test(s)) return wxPalette(S);
        return wxPalette(S) + '\n<theme name="' + S.name + '">\n/* ' + T + ' */\n' + wxCss(S) + '\n</theme>';
    }

    // ── 聊天泡泡：純 CSS（chatMain 沒帶 keepCodeFences，圍欄會被剝掉；說明寫在註解裡）
    const BUB = [
        ['#2f6f8f', '#ffffff', '#ffffff', '#1f2328', '16px 4px 16px 16px', '4px 16px 16px 16px', '0px'],
        ['#1b1e25', '#eef0f4', '#f1f3f6', '#14161b', '14px 14px 4px 14px', '14px 14px 14px 4px', '6px'],
        ['#a4471f', '#ffffff', '#fff6ea', '#3a2a1e', '18px 18px 4px 18px', '18px 18px 18px 4px', '0px'],
    ];
    function wxBubble(c, v) {
        const b = at(BUB, v);
        return '/* ' + T + '換了一套泡泡配色 */\n:root {\n  --pbub-me-bg: ' + b[0] + '; --pbub-me-fg: ' + b[1] + '; --pbub-me-radius: ' + b[4] + ';\n' +
            '  --pbub-other-bg: ' + b[2] + '; --pbub-other-fg: ' + b[3] + '; --pbub-other-radius: ' + b[5] + ';\n  --pbub-tail-size: ' + b[6] + ';\n}\n' +
            '.pbub-me .pbub-bubble { box-shadow: 0 1px 2px rgba(0,0,0,0.18); }\n.pbub-other .pbub-bubble { box-shadow: 0 1px 2px rgba(0,0,0,0.12); }';
    }

    // ── 手機主題：格子名照 prompt 的「設定名稱：」抓（選填的裝飾那段不寫），值照名字的種類給
    const PTS = [
        { name: '測試晨光', page: '#f4f1ea', surface: '#ffffff', ink: '#1f2328', soft: '#4a5058', dim: '#6b7280', line: '#d6d2c8', hover: '#ece8df', accent: '#2f5d8a', accent2: '#1f4166', onAccent: '#ffffff', dock: 'bottom' },
        { name: '測試夜航', page: '#15171c', surface: '#22252c', ink: '#eef0f3', soft: '#c3c7cf', dim: '#9aa0aa', line: '#3a3f48', hover: '#2c3038', accent: '#7cc4ff', accent2: '#4aa3e8', onAccent: '#0b1220', dock: 'float' },
        { name: '測試暖木', page: '#fbf3e6', surface: '#fffaf2', ink: '#3a2a1e', soft: '#5c4636', dim: '#7a6352', line: '#e2d2bd', hover: '#f3e6d3', accent: '#a4471f', accent2: '#7d3414', onAccent: '#ffffff', dock: 'bottom' },
    ];
    const PT_FIXED = {
        '--aps-grid-columns': '4', '--aps-grid-gap': '16px 12px', '--aps-icon-size': '56px', '--aps-icon-height': '56px', '--aps-glyph-size': '24px',
        '--aps-icon-gap': '6px', '--aps-label-size': '12px', '--aps-label-weight': '500', '--aps-font': 'Segoe UI, Microsoft JhengHei, sans-serif',
        '--aps-dock-height': '72px', '--aps-dock-inset': '12px', '--aps-dock-padding': '10px 8px', '--aps-dot-w': '6px', '--aps-dot-h': '6px', '--aps-dot-on-w': '16px',
        '--aps-mood-radius': '999px', '--aps-w-radius': '16px', '--aps-icon-radius': '14px', '--aps-dock-icon-radius': '14px', '--aps-dock-radius': '20px', '--aps-dot-radius': '50%',
        '--os-nav-height': '56px', '--os-nav-radius': '0px', '--os-nav-inset': '0px', '--os-nav-gap-bottom': '0px', '--os-nav-on-radius': '999px', '--os-nav-border': '0 solid transparent',
        '--os-nav-on-bg': 'transparent', '--aps-icon-shadow': 'none', '--aps-dock-icon-shadow': 'none',
    };
    function ptVal(k, S) {
        if (PT_FIXED[k] != null) return PT_FIXED[k];
        if (/shadow/.test(k)) return '0 2px 8px rgba(0,0,0,0.18)';
        if (/border|-top$/.test(k)) return '1px solid ' + S.line;
        if (/radius/.test(k)) return '12px';
        if (/-(w|h|size|height|inset|gap)$/.test(k)) return '8px';
        const map = {
            '--aps-wallpaper': S.page, '--aps-label-color': S.ink, '--aps-muted': S.soft, '--aps-sb-color': S.ink, '--aps-accent': S.accent, '--aps-homebar-color': S.ink,
            '--aps-mood-bg': S.surface, '--aps-paper': S.surface, '--aps-w-bg': S.surface, '--aps-icon-bg': S.surface, '--aps-icon-color': S.ink,
            '--aps-dock-icon-bg': S.surface, '--aps-dock-icon-color': S.ink, '--aps-dock-bg': S.surface, '--aps-dot-bg': S.line, '--aps-dot-on-bg': S.accent,
            '--os-ink': S.ink, '--os-ink-soft': S.soft, '--os-ink-dim': S.dim, '--os-line': S.line, '--os-hover': S.hover, '--os-page-bg': S.page,
            '--os-surface': S.surface, '--os-chrome-bg': S.surface, '--os-chrome-tabs-bg': S.surface, '--os-accent': S.accent, '--os-accent-strong': S.accent2,
            '--os-accent-glow': 'rgba(120,160,200,0.35)', '--os-on-accent': S.onAccent, '--os-nav-bg': S.surface, '--os-nav-ink': S.soft, '--os-nav-ink-on': S.accent,
        };
        if (map[k] != null) return map[k];
        if (/line/.test(k)) return S.line;
        if (/bg|paper|wallpaper|surface/.test(k)) return S.surface;
        return S.ink;
    }
    function lumOf(hex) {
        const m = /^#([0-9a-f]{6})$/i.exec(str(hex).trim());
        if (!m) return 1;
        const lin = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
        const r = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
        return 0.2126 * lin(r[0]) + 0.7152 * lin(r[1]) + 0.0722 * lin(r[2]);
    }
    function phoneTheme(c, v) {
        const s = str(c && c.system), S = at(PTS, v);
        // 修顏色那通：「- 說明：現在只差 x 倍，--fg 是 值，--bg 是 值」→ 只回那幾個字色，深底給白、淺底給黑
        if (/只動這幾組/.test(s)) {
            const vars = {};
            str(s).replace(/(--[a-z0-9-]+) 是 ([^，\n]+)，(--[a-z0-9-]+) 是 ([^\n]+)/g, (_, fg, fv, bg, bv) => { vars[fg] = lumOf(bv) < 0.4 ? '#ffffff' : '#111111'; return ''; });
            return JSON.stringify({ vars: vars });
        }
        const need = s.split('# 選填')[0];
        const keys = [];
        need.replace(/設定名稱：(--[a-z0-9-]+)/g, (_, k) => { if (keys.indexOf(k) < 0) keys.push(k); return ''; });
        const vars = {};
        keys.forEach(k => { vars[k] = ptVal(k, S); });
        return JSON.stringify({ name: S.name, layout: { '@dock-place': S.dock, '@nav-place': 'bottom', '@icon-layout': 'stack', '@nav-item': 'stack' },
            swatch: [S.page, S.surface, S.accent], vars: vars });
    }

    // ── app 裡的 st.callAI：照 prompt 裡的範本填
    function fillJson(x, d) {
        if (Array.isArray(x)) {
            const one = x.length ? x[0] : '測試項目';
            return [fillJson(one, d + 1), fillJson(one, d + 2)];
        }
        if (x && typeof x === 'object') { const o = {}; Object.keys(x).forEach(k => { o[k] = fillJson(x[k], d); }); return o; }
        if (typeof x === 'string') return T + (x.replace(/[{}<>]/g, '').slice(0, 12) || '內容') + (d ? d : '');
        return x;
    }
    function jsonTemplate(text) {
        const t = str(text);
        const cands = [];
        const reA = /\[\s*\{[\s\S]{0,800}?\}\s*\]/g, reO = /\{[^{}]{0,600}"[^"]+"\s*:[^{}]{0,600}\}/g;
        let m;
        while ((m = reA.exec(t))) cands.push(m[0]);
        while ((m = reO.exec(t))) cands.push(m[0]);
        for (const s of cands) { try { const j = JSON.parse(s); if (j && typeof j === 'object') return j; } catch (e) {} }
        return null;
    }
    function apps(c, v) {
        const u = str(c && c.user) || P(c);
        const j = jsonTemplate(u);
        if (j) return JSON.stringify(fillJson(j, v));
        // [標籤|{佔位}|…] 這種資料行範本
        const rows = [];
        u.replace(/\[([A-Za-z][\w-]*)\|([^\]\n]*\{[^\]\n]*)\]/g, (all, tag, rest) => { if (rows.length < 3) rows.push([tag, rest]); return ''; });
        if (rows.length) {
            const out = [];
            for (let k = 0; k < 2; k++) rows.forEach(r => out.push('[' + r[0] + '|' + r[1].replace(/\{([^}]*)\}/g, (_, x) => '測試' + x + (k + 1)) + ']'));
            return out.join('\n');
        }
        if (/json/i.test(u)) return JSON.stringify({ text: T + '這是一段測試內容。', items: [T + '第一項', T + '第二項'] });
        return at([
            T + '這是 app 叫 AI 拿到的一段內容，用來確認畫面接得住回覆。',
            T + '今天的小記：天氣晴，心情不錯，晚上想吃拉麵。',
            T + '生成完成。這裡隨便寫幾句話，讓測試看得出是假的。',
        ], v);
    }

    // ── 創作室
    function vnPanel(tagId, v) {
        const cls = '.vn-dynamic-panel-' + tagId;
        const html = '<div class="tp-root"><div class="tp-title">測試面板</div><div class="tp-list"></div><button class="tp-ok" type="button">看完了</button></div>';
        const css = cls + ' .tp-root { width: 100%; max-width: 560px; max-height: 70vh; overflow: auto; margin: 0 auto; padding: 16px; box-sizing: border-box; background: #fffaf2; color: #3a2a1e; border-radius: 14px; }\n' +
            cls + ' .tp-title { font-size: 18px; font-weight: 700; margin-bottom: 8px; }\n' +
            cls + ' .tp-row { padding: 6px 0; border-bottom: 1px solid #e6d5bf; }\n' +
            cls + ' .tp-ok { margin-top: 12px; padding: 8px 16px; border: 0; border-radius: 8px; background: #a4471f; color: #ffffff; }';
        const js = "var list = container.querySelector('.tp-list');\n" +
            "(lines || []).forEach(function (ln) { var d = document.createElement('div'); d.className = 'tp-row'; d.textContent = String(ln).replace(/^\\[|\\]$/g, '').split('|').slice(1).join('：'); list.appendChild(d); });\n" +
            "if (!list.children.length) { var e = document.createElement('div'); e.className = 'tp-row'; e.textContent = '（還沒有資料）'; list.appendChild(e); }\n" +
            "container.querySelector('.tp-ok').onclick = function () { onComplete(); };";
        return { tagId: tagId, title: at(['測試卡', '測試板', '測試頁'], v), isBlock: true, html: html, css: css, js: js,
            usageDesc: T + '測試用面板：列出幾行資料。依格式填寫，只在 <content> 內穿插此標籤',
            demoFormat: '[' + tagId + '|{標題}|{內容}]', keywords: [] };
    }
    const FX = [
        { fxId: 'fx-test-flash', name: '測試閃光', desc: T + '受到驚嚇的瞬間', kind: 'once', steps: [{ block: 'flash', color: '#ffffff', times: 2, at: 0, dur: 600 }, { block: 'shake', strength: 6, at: 0, dur: 400 }] },
        { fxId: 'fx-test-snow', name: '測試飄雪', desc: T + '冬天戶外的場景', kind: 'loop', steps: [{ block: 'particles', preset: 'snow', count: 60, size: 4, speed: 50, color: '#ffffff' }, { block: 'tint', color: '#9fb8d8', alpha: 0.08 }] },
        { fxId: 'fx-test-hurt', name: '測試受傷', desc: T + '角色受傷時', kind: 'once', steps: [{ block: 'edge', color: '#8b0000', at: 0, dur: 1200 }, { block: 'flash', color: '#ff3b3b', times: 1, at: 0, dur: 300 }] },
    ];
    const VTH = [
        ['#c9a96e', '#f3e2b8', '#8a6d3b', 'rgba(20,16,10,0.88)', '#f5ecd9'],
        ['#7cc4ff', '#cfe9ff', '#3b7bb0', 'rgba(10,14,22,0.9)', '#eef4fb'],
        ['#d98a6a', '#f6d2c2', '#9a5338', 'rgba(36,22,18,0.88)', '#fbefe8'],
    ];
    function vnTheme(v) {
        const t = at(VTH, v);
        return '/* ' + T + '換一套對話框配色 */\n:root {\n  --gold: ' + t[0] + '; --gold-light: ' + t[1] + '; --gold-dark: ' + t[2] + ';\n  --vn-dialog-bg: ' + t[3] + '; --text-color: ' + t[4] + '; --name-color: ' + t[1] + ';\n  --vn-name-bg: ' + t[2] + ';\n}\n' +
            '#text-panel { background: var(--vn-dialog-bg); color: var(--text-color); border: 1px solid var(--gold); border-radius: 12px; }\n' +
            '#speaker-name { background: var(--vn-name-bg); color: var(--name-color); border-radius: 6px; }\n' +
            '#dialogue-text { color: var(--text-color); }';
    }
    function studio(c, v) {
        const p = P(c), lb = str(c && c.label);
        // 改面板（diff）那通：回整包 <json>，走 os_studio.js 的「大改」那條；tagId 照當前面板
        if (/產生精準的「替換指令」/.test(p)) {
            const tag = g1(p, /【當前面板狀態】\(tagId: ([A-Za-z0-9_-]+)\)/) || 'TestPanel';
            return T + '這次直接整包重做。\n<json>\n' + JSON.stringify(vnPanel(tag, v)) + '\n</json>';
        }
        if (/<seg label=/.test(p) || lb === '我的角色') {
            const segs = [['外觀', '中等身高，常穿深色外套，頭髮剪得很短。'], ['個性', '話不多但很會照顧人，遇到麻煩先自己扛。'], ['說話習慣', '句尾常加「吧」，緊張時會清喉嚨。'], ['背景', '在城裡一間小書店工作了三年。']];
            return T + '整理好了，分成幾塊：\n<persona>\n' + segs.slice(0, 3 + (v % 2)).map(s => '<seg label="' + s[0] + '">' + T + s[1] + '</seg>').join('\n') + '\n</persona>';
        }
        if (/<wb op=/.test(p) || lb === '整理世界書') {
            const e = at([['測試地點：老街', '老街,市場', '城東一條兩百年的老街，晚上有夜市。'], ['測試組織：夜巡隊', '夜巡隊,巡邏', '負責城裡夜間治安的民間組織。'], ['測試物品：銅鑰匙', '銅鑰匙,鑰匙', '一把能打開舊倉庫的銅鑰匙。']], v);
            return T + '幫你加一條：\n<wb op="add">\n<comment>' + e[0] + '</comment>\n<keys>' + e[1] + '</keys>\n<content>' + T + e[2] + '</content>\n</wb>';
        }
        if (/【目前的 CSS】/.test(p) || /劇情主題|VN 主題/.test(lb)) return vnTheme(v);
        if (/畫面特效配方師/.test(p) || /特效/.test(lb)) return T + '做一個簡單的配方。\n<json>\n' + JSON.stringify(at(FX, v)) + '\n</json>';
        if (/Aurelia Variable System/.test(p)) {
            if (v === 2) return T + '先聊聊：你想追蹤哪幾種數值？體力、好感、金錢這類都可以。';
            return T + '整理好了。\n<json>\n' + JSON.stringify({ id: 'test_pack_' + rid(), name: '測試變數包', vars: [{ key: 'HP', type: 'number', default: 100 }, { key: '好感', type: 'number', default: 0 }, { key: '心情', type: 'string', default: '平靜' }] }) + '\n</json>';
        }
        if (/"tagId"/.test(p) || /VN 組件/.test(lb)) return T + '先出第一版，哪裡要調再說。\n<json>\n' + JSON.stringify(vnPanel('TestPanel' + rid().slice(0, 3), v)) + '\n</json>';
        return at([T + '好的，我了解你的想法了。要我直接動手做嗎？', T + '這個方向可以，我先整理一下重點。', T + '收到，下一步告訴我想要什麼風格。'], v);
    }

    const pack = {
        id: 'phone',
        name: '手機內建',
        replies: {
            'phone_chat': V3(phoneChat),
            'call': V3(call),
            'wx_summary': V3(wxSummary),
            'wx_tidy': V3(wxTidy),
            'heartbeat': V3(heartbeat),
            'weibo': V3(weibo),
            'tarot': V3(tarot),
            'takeout': V3(takeout),
            'vision': V3(vision),
            'wx_theme': V3(wxTheme),
            'wx_bubble': V3(wxBubble),
            'phone_theme': V3(phoneTheme),
            'apps': V3(apps),
            'studio': V3(studio),
        },
    };
    (win.OS_MOCK_PACKS = win.OS_MOCK_PACKS || []).push(pack);
    if (win !== window) window.OS_MOCK_PACKS = win.OS_MOCK_PACKS;
})();
