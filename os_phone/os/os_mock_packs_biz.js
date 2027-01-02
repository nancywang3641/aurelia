// ----------------------------------------------------------------
// [檔案] os_mock_packs_biz.js（測試模式的內建假回覆包：經營與世界門）
//   只有選「自動骰預設文本」才由 os_mock.js 的 ensurePacks 載進來，不登記進 index.js／index.html。
//   每件任務只放「只寫任務」那把鑰匙，函式裡看 system／user 長什麼樣自己分流（標籤改了也照樣回對的格式）。
//   每則回覆照呼叫端的解析器寫：
//     cafe        → os_cafe_staff.js _call（書咖值班；小機當店員時 task 是 'xiaoji'，另給 'xiaoji/書咖值班'）→ parseReply：<handle who do>／<recommend>／<diary>／<notify>／<boss>／<menu>／<report>／<plan times>；
//                   os_cafe_wish.js generate（書咖這週的願望）→ JSON {"wishes":[…]} → sanitize（who／st／has／tag 要對上 prompt 裡的清單）
//     cafe_line   → os_cafe.js _nameDrink（品名:／文案:）、_tuneNpc（口味:／常來:／書名:／推薦語:）、_hearNpc（留言:）、_eventScene（台詞:／口味:），都走 _fields；
//                   os_cafe_kitchen.js _askRegular（書咖熟客試吃）→ JSON {"review","name"}
//     cafe_hire   → os_cafe_hire.js _writeResumes（<applicant id><resume>）、_interviewCall（<answer>＋一行筆記 <note topic kind>）
//     estate      → os_landlord.js tuneTenant（JSON idealTypeKey 要在房型清單裡）、_askLine（JSON {"line"}）；os_room_gen.js translateOrder → parseLayout（<room-layout>）
//     blueprint   → os_blueprints.js makeCustom → _parseCustom（JSON，items 至少 4 件、pos 照位置詞）
//     pt          → os_pt.js _valuate → _extractJSON {"base","progress","goal","event"}
//     achievement → os_pt.js evaluateAchievementsPT（JSON 陣列 name／pt／comment，name 照清單）
//     loot_eval   → os_pt.js evaluateLootPT（同上）
//     store404    → os_404_store.js evaluateAchievements（JSON 陣列 name／shards／comment）
//     sn_board_video → os_sn_board.js _ask → parseReply(kind clip)：<material source why>（讀歌詞那通 source 照「── 歌名（」抓）
//     worldgate_expand → os_worldgate.js _expandWorldText（概念圖:／方位圖:＋十節＋關鍵字:／降生地: → _parseProgramLines）、續寫檔案、
//                   _expandBook（OS_SN_BOARD.bookKit.read：<book name><front><line><body>## 地方／## 路…</body></book>）
//     worldgate   → os_worldgate.js _callAI（副模型）：抽種子（JSON 陣列）、召集旅人（{"travelers"}，quiz 3×3）、活動面板（<panel-html>／<panel-css>，十二顆 data-act）、
//                   劇情介面（OS_STUDIO.vnTheme.pick 認得的 CSS）、成就（normal／bond／hidden）、補岔路圖（nodes／endings 名字照抄）、補亮岔路（{"hit"}）、補生啟航圖（{"bg","chars"}）
//     worldgate_meet → os_worldgate.js _meetAsk：第一通 <content>＋<choices><c fit>＋三段 <after fit>＋<memory fit>＋<stuck>；反應沒寫好才有第二通 <content>＋<memory>（OS_SIDE_PLAY.content 收 <content>）
//   測 tmp/mock_cover/biz_test.cjs（每則候選丟進真正的解析，另外無頭真的開書咖、世界門、交易所）。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    // ── 小工具
    const str = (x) => String(x == null ? '' : x);
    const sysOf = (c) => str(c && c.system);
    const userOf = (c) => str(c && c.user);
    const allOf = (c) => str(c && c.prompt) || (sysOf(c) + '\n\n' + userOf(c));
    const at = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];
    const g1 = (text, re) => { const m = str(text).match(re); return m ? str(m[1]).trim() : ''; };
    const rnd = (n) => Math.floor(Math.random() * n);
    const tag2 = () => String(10 + rnd(90));   // 名字後面加兩位數，連跑幾次不撞名
    // 某個標題那一段（到空行或下一個【…】為止）
    function section(text, head) {
        const t = str(text), i = t.indexOf(head);
        if (i < 0) return '';
        const rest = t.slice(i + head.length);
        const end = rest.search(/\n\s*\n|\n【/);
        return end >= 0 ? rest.slice(0, end) : rest;
    }
    const splitList = (s) => str(s).split(/[、,，]/).map(x => x.trim()).filter(Boolean);
    const V3 = (fn) => [0, 1, 2].map(v => (ctx) => fn(ctx, v));

    // ═══ cafe：書咖值班＋這週的願望 ═══
    function cafeStaff(c, v) {
        const u = userOf(c) || allOf(c);
        const L = [];
        // 插曲：「1. 名字：問題。做法：代碼＝說明；代碼＝說明」
        let i = 0;
        u.replace(/^\s*\d+\.\s*([^：\n]+)：[^\n]*?做法：([^\n]+)$/gm, (m, who, opts) => {
            const codes = opts.split('；').map(x => x.split('＝')[0].trim()).filter(Boolean);
            if (codes.length) L.push('<handle who="' + who.trim() + '" do="' + at(codes, v + i) + '">（測試回覆）' + at(['笑著說沒關係，下次再補就好。', '先遞一杯溫水，請他慢慢說。', '照他的意思處理，順手多送一片餅乾。'], v + i) + '</handle>');
            i++;
            return m;
        });
        // 菜單：「【菜單】品名（價 PT，…）、品名（…）」
        const menuLine = g1(u, /【菜單】([^\n]*)/);
        const menu = [];
        menuLine.replace(/(?:^|）、)([^（、]+?)（\d+\s*PT/g, (m, n) => { if (n.trim()) menu.push(n.trim()); return m; });
        L.push('<recommend>' + (menu.length ? at(menu, v) : '不換') + '</recommend>');
        L.push('<diary>（測試回覆）' + at(['這一班客人不多，大部分時間在擦杯子和整理書架。有位客人坐了很久，走之前說下次還會來。',
            '下午突然湧進一群人，手忙腳亂了一陣，還好備料夠。打烊前把地板拖乾淨了。',
            '今天很安靜，窗邊的位置一直有人坐著看書。我試著記住每個人點了什麼。'], v) + '</diary>');
        L.push('<notify>（測試回覆）' + at(['今天店裡很平靜，一切都好。', '下午有點忙，不過撐過去了。', '有客人誇今天的推薦那杯。'], v) + '</notify>');
        // 雇來的店員：「- 名字（職稱，…」
        const crew = [];
        section(u, '【雇來的店員】').split('\n').forEach(ln => { const m = ln.match(/^-\s*([^（\s]+)（/); if (m && !crew.includes(m[1])) crew.push(m[1]); });
        if (crew.length) L.push('<boss who="' + at(crew, v) + '" do="' + at(['praise', 'treat', 'praise'], v) + '">（測試回覆）今天很努力。</boss>');
        if (menu.length && v !== 0) L.push('<menu do="' + (v === 1 ? 'more' : 'drop') + '" item="' + at(menu, v + 1) + '">（測試回覆）這一杯' + (v === 1 ? '常被點完' : '最近很少人點') + '。</menu>');
        if (crew.length || menu.length) L.push('<report>（測試回覆）店員狀況穩定，菜單' + (menu.length ? '大致賣得動' : '還沒有上架的') + '。</report>');
        if (/<plan\s+times=/.test(u)) L.push('<plan times="' + at(['09:00,15:00', '10:30,18:00', '08:00,13:00,20:00'], v) + '">（測試回覆）明天記得先補牛奶。</plan>');
        return L.join('\n');
    }
    function cafeWish(c, v) {
        const u = userOf(c) || allOf(c);
        const cast = [];
        section(u, '【這週會留願望的客人】').split('\n').forEach(ln => { const m = ln.match(/^-\s*([^：\n]+)：/); if (m && !cast.includes(m[1].trim())) cast.push(m[1].trim()); });
        // 檯子用頓號分；沒烤箱那幾檯後面括號裡有逗號，只能照頓號切
        const st = g1(u, /【後廚的檯子】([^\n]*)/).split('、').map(x => x.trim()).filter(x => x && !/烤箱/.test(x)).map(x => x.split('＝')[0].trim()).filter(Boolean);
        const names = splitList(g1(u, /【後廚有的料】([^\n]*)/));
        const tags = splitList(g1(u, /【味道】([^\n]*)/));
        const who = cast.length ? cast : ['測試客人'];
        const out = [];
        for (let k = 0; k < 5; k++) {
            const has = names.length ? [at(names, v * 3 + k * 2)] : [];
            if (names.length > 3 && k % 2) has.push(at(names, v * 3 + k * 2 + 1));
            const tg = tags.length ? at(tags, v + k) : '';
            out.push({ who: at(who, k), line: '（測試回覆）' + at(['這週累壞了，想吃點熱的', '想念小時候那種味道', '想試試沒吃過的組合', '想要一份能慢慢吃完的', '下雨天就想吃點暖的'], v + k),
                st: st.length ? at(st, v + k) : 'burger', has, tag: tg, avoid: tags.length > 2 ? at(tags.filter(x => x !== tg), v + k + 1) : '',
                tier: k === 0 ? 'S' : at(['A', 'B'], k), thanks: '（測試回覆）謝謝，就是這個味道。' });
        }
        return JSON.stringify({ wishes: out });
    }
    function cafeAny(c, v) {
        return /這週的願望/.test(sysOf(c)) || /"wishes"/.test(userOf(c)) ? cafeWish(c, v) : cafeStaff(c, v);
    }

    // ═══ cafe_line：上架命名、首訪定調、訪客留言、事件台詞、熟客試吃 ═══
    function cafeLine(c, v) {
        const p = allOf(c);
        const pool = splitList(g1(p, /標籤池\(只准從中挑\)[:：]([^\n]*)/));
        const tags = (n) => pool.length ? Array.from(new Set([at(pool, v), at(pool, v + 2), at(pool, v + 4)])).slice(0, n).join('、') : '甜';
        if (/請一位老客人先嚐|"review"/.test(p)) {
            return JSON.stringify({ review: '（測試回覆）' + at(['外皮很脆，裡面還是熱的，剛剛好。', '甜度收得很好，吃得出料是新鮮的。', '有點意外的組合，但我會再點。'], v),
                name: at(['午後試作', '雨天小點', '測試一號'], v) });
        }
        if (/飲品命名師/.test(p)) return '品名:' + at(['晨霧試飲', '午後微光', '測試特調'], v) + tag2() + '\n文案:（測試回覆）' + at(['一口下去像剛睡醒的早晨。', '適合配一本慢慢讀的書。', '甜和苦剛好打平的一杯。'], v);
        if (/角色分析器/.test(p)) return '口味:' + tags(2) + '\n常來:' + at([3, 6, 8], v) + '\n書名:' + at(['測試用的長夜', '雨停之前', '書店裡的貓'], v) + '\n推薦語:（測試回覆）' + at(['睡不著的時候讀。', '讀完會想散步。', '適合一個人看。'], v);
        if (/回應書咖裡發生在他身上的事|本命宣言|告別吐槽/.test(p)) return '台詞:（測試回覆）' + at(['這杯我認了，以後就是它。', '喝到第十次，好像有點膩了。', '下次換一杯試試看吧。'], v) + '\n口味:' + tags(2);
        return '留言:（測試回覆）' + at(['今天的位置很舒服，下次還來。', '店裡的音樂剛剛好，謝謝。', '書看到一半，明天再來看完。'], v);
    }

    // ═══ cafe_hire：履歷、面試 ═══
    function cafeHire(c, v) {
        const s = sysOf(c);
        if (/job applications/.test(s)) {
            const ids = [];
            userOf(c).replace(/<applicant id="([^"]+)">/g, (m, id) => { if (id !== 'APPLICANT_ID' && !ids.includes(id)) ids.push(id); return m; });
            return ids.map((id, k) => '<applicant id="' + id + '"><resume>（測試回覆）' + at(['我在早餐店做過一年，習慣早起。想來書咖是因為喜歡安靜的地方。',
                '之前在超商打工，收銀和補貨都會。聽說這裡的客人都很愛看書，我也是。', '我沒做過餐飲，但學得很快。希望能在這裡慢慢學會做咖啡。'], v + k) + '</resume></applicant>').join('\n');
        }
        // 面試：<answer> 之後帶一行筆記 <note topic kind>（主題照 system 裡「This question is about X.」，沒寫就照輪）
        const k = v + rnd(3);
        const topic = g1(s, /This question is about (\S+?)\./) || at(['備料', '出餐', '出勤', '待客', '經歷'], k);
        return '<answer>（測試回覆）' + at(['這個我做過，先把當天要用的料點一遍再開門。', '老實說我不太確定，可能要有人帶我一次。', '我會先問客人平常喜歡什麼味道，再推薦。'], k) + '</answer>\n' +
            '<note topic="' + topic + '" kind="' + at(['good', 'ask', 'risk'], k) + '">（測試）' + at(['說得出具體做法', '細節講得含糊', '跟履歷對不上'], k) + '</note>';
    }

    // ═══ estate：租客定調、看房／退租留言、房間訂單翻譯 ═══
    function estate(c, v) {
        const s = sysOf(c), p = allOf(c);
        if (/租客分析器/.test(s)) {
            const keys = [];
            s.replace(/^\s+([A-Za-z0-9_]+)\s*＝/gm, (m, k) => { keys.push(k); return m; });
            return JSON.stringify({ idealTypeKey: keys.length ? at(keys, v + rnd(keys.length)) : 'cozy', rentTolerance: at([0.35, 0.6, 0.85], v),
                habitTags: at([['早睡', '愛乾淨'], ['夜貓子', '養植物'], ['常下廚', '喜歡安靜']], v) });
        }
        if (/<room-layout>/.test(s)) {
            return '<room-layout>' + at(['left wall a wooden single bed with white sheets, right wall a small oak desk with a desk lamp, bottom center a round woven rug, top right a tall bookshelf',
                'top left a gray fabric sofa, center a low glass coffee table, right wall a standing floor lamp, bottom left a potted monstera plant',
                'top center a wardrobe with sliding doors, left wall a twin bed, bottom right a beanbag chair, right wall a framed poster'], v) + '</room-layout>';
        }
        if (/"line"/.test(p)) return JSON.stringify({ line: '（測試回覆）' + at(['房間採光不錯，住起來應該很舒服。', '格局有點小，不過我會再考慮看看。', '謝謝這段時間的照顧，我會想念這裡。'], v) });
        return JSON.stringify({ line: '（測試回覆）房間看起來不錯。' });
    }

    // ═══ blueprint：訂製藍圖 ═══
    function blueprint(c, v) {
        const s = sysOf(c);
        const pos = splitList(g1(s, /位置詞只准從這裡挑：([^\n。]*)/));
        const tags = splitList(g1(s, /標籤池（只准從中挑）：([^\n]*)/));
        const P = pos.length ? pos : ['上左', '上中', '上右', '中左', '中央', '中右', '下左', '下中', '下右'];
        const items = [['單人床', '白色床單、原木床架'], ['書桌', '淺色橡木、有抽屜'], ['立燈', '黃銅燈罩、暖光'], ['書櫃', '五層、塞滿舊書'], ['地毯', '圓形編織、米色'], ['掛畫', '海邊的小水彩'], ['盆栽', '琴葉榕、陶盆']];
        return JSON.stringify({ name: at(['測試小屋', '晨光書房', '安靜角落'], v), desc: '（測試回覆）一間能好好睡覺的房間',
            tags: tags.length ? [at(tags, v), at(tags, v + 3)] : ['實用'], colors: at([['#d8c3a5', '#8e8d8a', '#e98074'], ['#2a4a80', '#d8b264', '#fdfdfc'], ['#5c5346', '#a3b18a', '#f2efe9']], v),
            items: items.slice(0, 6 + v).map(([name, note], k) => ({ name, note, pos: /地毯/.test(name) ? (P.find(x => /下/.test(x)) || at(P, k)) : at(P, k * 2 + v) })) });
    }

    // ═══ pt：章節結算估值 ═══
    function pt(c, v) {
        const p = allOf(c), cap = (k, d) => parseInt(g1(p, new RegExp('-\\s*' + k + '：[^\\n]*?(\\d+)\\s*$', 'm')), 10) || d;
        const base = cap('base', 10);
        return '（測試回覆）\n' + JSON.stringify({ base, progress: Math.round(cap('progress', 30) * at([0.3, 0.6, 0.9], v)), goal: Math.round(cap('goal', 30) * at([0, 0.5, 0.8], v)), event: Math.round(cap('event', 20) * at([0.2, 0.4, 1], v)) });
    }

    // ═══ achievement／loot_eval／store404：逐筆估值（名字照清單抄）═══
    function evalNames(p, re) { const out = []; str(p).replace(re, (m, n) => { out.push(n); return m; }); return out; }
    function achievement(c, v) {
        const names = evalNames(userOf(c), /\d+\.\s*成就名稱：「(.+?)」/g);
        return JSON.stringify(names.map((n, k) => ({ name: n, pt: at([12, 25, 40], v + k), comment: '（測試回覆）' + at(['帳目清楚，照價收下。', '漂亮的一手，值這個數。', '小事一樁，也記上一筆。'], v + k) })));
    }
    function loot(c, v) {
        const names = evalNames(userOf(c), /\d+\.\s*「(.+?)」（從視差世界/g);
        return JSON.stringify(names.map((n, k) => ({ name: n, pt: at([8, 20, 35], v + k), comment: '（測試回覆）' + at(['尋常貨色，照市價收。', '這東西少見，多給一點。', '保存得不錯，交易所收了。'], v + k) })));
    }
    function store404(c, v) {
        const names = evalNames(userOf(c), /\d+\.\s*成就名稱：「(.+?)」/g);
        return JSON.stringify(names.map((n, k) => ({ name: n, shards: at([15, 60, 120], v + k), comment: '（測試回覆）' + at(['無聊，但還是收下。', '這個有點意思。', '喵，這個值錢。'], v + k) })));
    }

    // ═══ sn_board_video：看影片／讀歌詞剪素材 ═══
    function snVideo(c, v) {
        const u = userOf(c) || allOf(c);
        const songs = [];
        u.replace(/──\s*(.+?)（[\d:]+\s*起）/g, (m, t) => { if (t && t !== '字幕') songs.push(t.trim()); return m; });
        const one = (src, k) => '<material source="' + src + '" why="（測試回覆）' + at(['副歌那句很有畫面', '講的是等一個不會回來的人', '節奏很輕，內容卻很重'], v + k) + '">（測試回覆）' +
            at(['一個人在雨夜的車站等末班車，想著要不要打那通電話。', '兩個老朋友多年後在同一家店重逢，誰都沒先開口。', '有人把舊信燒掉，火光裡還看得到幾個字。'], v + k) + '</material>';
        if (songs.length > 1) return songs.slice(0, 2).map(one).join('\n');
        return one(songs[0] || '測試影片', 0);
    }

    // ═══ 世界門 ═══
    const SEED_POOL = [
        { genre: '海洋與深淵', type: '慢活漁村', name: '測試潮港', concept: '潮水每天退得比前一天遠一點的港口', twist: '退潮露出的海床會長出昨天沒有的路，漁人照著新路去撿貝殼', daily: '想撿到第一個被沖上岸的珍珠，怕漲潮時迷路', style: '藍白漁港', lure: '退潮小徑', danger: '暗流', crisis: '有一條路退潮後沒再淹回去' },
        { genre: '民俗怪談', type: '日常奇譚', name: '測試燈巷', concept: '每盞燈都住著一位街坊祖先的老巷', twist: '燈火會照出點燈人心裡最在意的事，巷子裡的人說話都很小心', daily: '想讓自家那盞燈一直亮著，怕被人看穿心事', style: '紅燈籠巷', lure: '祖先燈', danger: '燈影', crisis: '最老的那盞燈今晚熄了' },
        { genre: '劍與魔法', type: '冒險旅途', name: '測試風原', concept: '風會記住每一個走過的人的草原王國', twist: '風把聽過的話帶到很遠的地方，秘密在這裡留不久', daily: '想被風帶去遠方的名字，怕自己的話被風傳錯', style: '金色草原', lure: '風語石', danger: '迷風', crisis: '風開始把話傳到錯的人耳裡' },
        { genre: '蒸汽工業', type: '市井生活', name: '測試齒城', concept: '整座城靠一具巨大鐘錶運轉的工業城', twist: '每戶人家的時間快慢不一樣，約見面要先對錶', daily: '想讓家裡的鐘走得慢一點，怕被城裡的大鐘落下', style: '銅鏽街景', lure: '懷錶市集', danger: '停擺', crisis: '大鐘的一根指針不見了' },
        { genre: '仙俠修真', type: '山居閒適', name: '測試雲嶺', concept: '雲會在山頭結成可以住人的島', twist: '雲島會跟著季節漂移，住在上面的人一年換一次鄰居', daily: '想跟喜歡的鄰居漂到同一片天，怕雲島散掉', style: '水墨雲山', lure: '雲上茶', danger: '散雲', crisis: '今年的雲島一直不肯落定' },
    ];
    function wgSeeds(c, v) {
        const p = allOf(c);
        const hint = g1(p, /玩家指定:「([^」]+)」/);
        const k0 = v + rnd(SEED_POOL.length);
        const out = [];
        for (let k = 0; k < 4; k++) {
            const s = Object.assign({}, at(SEED_POOL, k0 + k));
            s.name = s.name + tag2();
            s.concept = '（測試回覆）' + s.concept;
            if (hint) s.genre = hint.slice(0, 8);
            out.push(s);
        }
        return JSON.stringify(out);
    }
    // 【世界種子】那一行的 JSON；讀不到就拿種子池第一顆
    function seedOf(c) {
        const raw = g1(allOf(c), /【世界種子】(\{[^\n]*\})/);
        try { const s = JSON.parse(raw); if (s && s.name) return s; } catch (e) {}
        return Object.assign({}, SEED_POOL[0], { name: '測試世界' });
    }
    const REGIONS = [['渡口集', '降生地', '北'], ['鹽田村', '城市', '東南'], ['霧林', '荒野', '西'], ['斷崖燈塔', '邊境', '南']];
    const CORE = ['測試掌燈人', '測試渡船婆', '測試帳房先生', '測試小學徒'];
    function wgWorldTail(seed, v) {
        return '關鍵字:' + seed.name + '、' + REGIONS.slice(0, 3).map(r => r[0]).join('、') + '\n' +
            '降生地:' + REGIONS.slice(0, 3 + (v % 2)).map(r => r[0] + '|' + r[2] + '|（測試回覆）在' + r[0] + '睜開眼').join(' / ');
    }
    function wgWorld(c, v) {
        const seed = seedOf(c), n = seed.name;
        const L = [
            '概念圖: wide coastal landscape, low tide flats, wooden piers, small fishing village, pale morning sky, drifting mist, distant lighthouse, calm sea',
            '方位圖: aerial view, coastline curving north to south, river delta in the east, dense forest to the west, cliffs at the southern edge',
            '',
            '## 一、世界總覽',
            '（測試回覆）' + n + '：' + str(seed.concept).replace(/^（測試回覆）/, '') + '。題材' + (seed.genre || '奇幻') + '，視覺風格是' + (seed.style || '寫實') + '。核心法則：' + (seed.twist || '這裡的時間走得比較慢') + '。這裡的人各自追求安穩、名聲或一次遠行。',
            '## 二、世界地圖',
            '渡口集在北，往東南半天路到鹽田村，往西穿過霧林要一整天，南邊是斷崖燈塔。',
            REGIONS.map(r => '**' + r[0] + '（' + r[1] + '，' + r[2] + '方）**\n' + r[0] + '住著一群各忙各的人，為了水源和航路小小爭執。').join('\n'),
            '## 三、降生點與初始配置',
            '玩家在渡口集的碼頭醒來。世界法則把他的身體改成能在潮濕空氣裡久待的樣子，皮膚摸起來有點涼。當地人把他當成退潮時被沖上岸的遠客。身上有一件舊外套、一點零錢和一張空白的船票。',
            '## 四、社會結構',
            '各村由長老議事，漁會管船、鹽商管貨。普通人一早出海、傍晚收網，外來者會被請喝一碗湯再問來歷。',
            '## 五、社會常識',
            '不在退潮時吹口哨；收到別人的魚要回一句天氣好；看到燈塔滅了要趕快回家。',
            '## 六、經濟與生活',
            '貨幣是穿孔的貝殼錢。乾淨的淡水很貴，魚很便宜。窮人睡船艙，有錢人住在高處看得到海的屋子。',
            '## 七、勢力與邦交',
            '漁會、鹽商行、燈塔守、霧林的採藥人，彼此靠交換過日子，眼下正為新航路爭吵。',
            '## 八、世界正史',
            '大潮之年淹掉了舊港，鹽商趁機買下高地；燈塔守從那年起不再收錢點燈，留下一筆沒人還的人情。',
            '## 九、核心人物',
            CORE.map((nm, k) => '**' + '一二三四'[k] + '、' + nm + '**\n（測試回覆）' + at(['守著燈塔，想找人接班。', '每天渡人過河，記得每個人的名字。', '替鹽商記帳，暗地裡幫窮人改帳。', '剛出師，想第一次自己出海。'], k)).join('\n'),
            '## 十、這個世界自己在轉的事',
            '漁會和鹽商在吵新航路歸誰；燈塔守在找接班人；霧林裡有人採到不該採的草。要離開，得等一次大退潮。',
            '',
            wgWorldTail(seed, v),
        ];
        return L.join('\n');
    }
    function wgWorldMore(c, v) {
        const seed = seedOf(c);
        const name = g1(allOf(c), /【已寫好的部分】\n[\s\S]*?(?:^|\n)（測試回覆）([^：\n]+)：/) || seed.name;
        return '## 十、這個世界自己在轉的事\n（測試回覆）續寫：碼頭邊每天都有新的爭吵和新的船。\n\n' + wgWorldTail(Object.assign({}, seed, { name }), v);
    }
    function wgBook(c, v) {
        const p = allOf(c);
        const name = g1(p, /書名照種子的世界名「([^」]+)」/) || seedOf(c).name;
        const pl = REGIONS.slice(0, 3 + (v % 2));
        return '<book name="' + name + '">\n<front>（測試回覆）一個潮水一天比一天退得遠的地方，住進去就是每天撿貝殼、聽人吵架、等大退潮。</front>\n' +
            '<line>（測試回覆）潮水退得越遠，路就越多。</line>\n<body>\n' +
            '## 大規矩\n退潮露出的海床每天長出新的路，走錯就回不來。\n' +
            '## 身體\n從奧瑞亞進來的人皮膚會變涼、能憋氣很久，代價是怕火。\n' +
            '## 錢\n穿孔的貝殼錢，只在漁會算數。\n' +
            '## 地方\n' + pl.map((r, k) => '- ' + r[0] + (k === 0 ? '(降生地)' : '') + ':（測試回覆）' + r[1] + '，' + r[2] + '方的一處').join('\n') + '\n' +
            '## 路\n' + pl.slice(1).map(r => '- ' + pl[0][0] + '→' + r[0] + ':半天路，沿著潮線走').join('\n') + '\n' +
            '## 跨地方的勢力\n漁會說要公平分航路，其實想獨佔；鹽商行跟燈塔守不對盤。\n' +
            '## 正史\n大潮之年淹掉舊港，鹽商趁機買下高地。\n' +
            '## 世界自己在轉的事\n漁會和鹽商在吵新航路；燈塔守在找接班人。\n' +
            '</body>\n<note>（測試回覆）地方和路都照格式寫了。</note>\n</book>\n<cover>tidal flats at dusk, winding seabed paths, stilt houses, stone lighthouse, low clouds, warm lantern light</cover>';
    }
    function wgExpand(c, v) {
        const p = allOf(c);
        if (/<book name=/.test(p)) return wgBook(c, v);
        if (/寫到一半的跑團世界檔案/.test(p)) return wgWorldMore(c, v);
        return wgWorld(c, v);
    }
    const TRAV = [
        { name: '測試旅人阿岳', job: '外送員', persona: '話少，做事俐落', origin: '在奧瑞亞的老城區送了五年外送', skill: '記路很快', look: '曬得很黑的短髮青年', sprite: 'young man, tanned skin, short black hair, brown eyes, windbreaker jacket, cargo pants, backpack, sneakers' },
        { name: '測試旅人小芊', job: '花店店員', persona: '開朗，愛照顧人', origin: '家裡開花店，從小幫忙包花束', skill: '看得出誰心情不好', look: '綁著高馬尾的女孩', sprite: 'young woman, high ponytail, light brown hair, green eyes, apron over striped shirt, jeans, flower pin' },
        { name: '測試旅人老賀', job: '退休木匠', persona: '慢條斯理，固執', origin: '做了一輩子家具，手上都是繭', skill: '什麼都修得好', look: '鬍子花白的大叔', sprite: 'middle-aged man, graying beard, wrinkles around eyes, short gray hair, flannel shirt, work vest, tool belt' },
        { name: '測試旅人珂珂', job: '學生', persona: '好奇心重，有點莽撞', origin: '剛考完試，偷偷報名了這趟', skill: '很會跟陌生人搭話', look: '戴圓框眼鏡的少女', sprite: 'teenage girl, round glasses, short bob hair, black hair, hoodie, pleated skirt, canvas shoes, messenger bag' },
        { name: '測試旅人阿謙', job: '夜班保全', persona: '安靜，觀察力強', origin: '在辦公大樓守了三年夜班', skill: '睡很少也撐得住', look: '高瘦、眼下有黑眼圈', sprite: 'adult man, tall and lean, dark circles under eyes, neat black hair, security uniform, flashlight' },
    ];
    function wgTravelers(c, v) {
        const p = allOf(c);
        let lo = 18, hi = 50;
        const both = p.match(/都必須落在\s*(\d+)~(\d+)\s*歲/), maxOnly = p.match(/都不可以超過\s*(\d+)\s*歲/), minOnly = p.match(/都不可以低於\s*(\d+)\s*歲/);
        if (both) { lo = +both[1]; hi = +both[2]; } else if (maxOnly) hi = +maxOnly[1]; else if (minOnly) lo = +minOnly[1];
        if (hi < lo) hi = lo;
        const hook = /"hook"/.test(p);
        const k0 = v + rnd(TRAV.length), sfx = tag2();
        const out = [];
        for (let k = 0; k < 4; k++) {
            const t = at(TRAV, k0 + k);
            const age = Math.round(lo + (hi - lo) * ((k + 1) / 5));
            const q = (n) => ({ q: '（測試回覆）' + at(['你出門前會先做什麼？', '路上遇到陌生人求救，你怎麼辦？', '你最怕旅途裡發生什麼事？'], n),
                options: [{ t: at(['先把東西整理好', '先問清楚狀況', '怕走散'], n), good: true, r: '（測試回覆）我也是這樣想。' },
                    { t: at(['什麼都不帶就出發', '假裝沒看到', '怕吃不飽'], n), good: false, r: '（測試回覆）嗯……這樣啊。' },
                    { t: at(['看心情', '叫別人去處理', '什麼都不怕'], n), good: false, r: '（測試回覆）你倒是很有自信。' }] });
            const o = Object.assign({}, t, { name: t.name + sfx, age, record: '（測試回覆）第' + (k + 1) + '次進視差', reason: '（測試回覆）想看看別的世界長什麼樣子',
                fit: '（測試回覆）跟這個世界不算搭，但很想試試', weakness: '（測試回覆）遇到急事會慌', goal: '（測試回覆）帶一樣紀念品回去',
                clash: '（測試回覆）跟太衝動的人合不來', breakup: '（測試回覆）有人丟下隊友就會走', greet: '（測試回覆）你也要去那邊嗎？要不要一起？',
                quiz: [q(0), q(1), q(2)], accept: '（測試回覆）好，那就一起走吧。', refuse: '（測試回覆）這次先算了，下次再說。' });
            if (hook) o.hook = '';
            out.push(o);
        }
        return JSON.stringify({ travelers: out });
    }
    const PANEL_ACTS = [['go', '繼續'], ['data', '資料'], ['threads', '線索'], ['ctx', '用量'], ['journal', '日誌'], ['calendar', '日曆'], ['map', '地圖'], ['achv', '成就'], ['regen', '重來']];
    function wgPanel(c, v) {
        const name = g1(allOf(c), /【這個世界】([^:：\n]+)/) || '測試世界';
        const html = '<div class="wgp-title"><b>' + name + '</b><span>（測試回覆）潮水退得越遠，路就越多</span></div>' +
            '<nav class="wgp-rail">' + PANEL_ACTS.map(([a, t]) => '<button class="wgp-btn" data-act="' + a + '">' + t + '</button>').join('') + '</nav>' +
            '<div class="wgp-sys"><button class="wgp-sbtn" data-act="phone"><span data-label>手機</span></button><button class="wgp-sbtn" data-act="settings"><span data-label>設定</span></button><button class="wgp-sbtn" data-act="home"><span data-label>退出</span></button></div>';
        const col = at(['#2f5d7c', '#6b3f2a', '#3d5a3a'], v);
        const css = '.wgp-title{position:absolute;top:16px;left:16px;color:#fff;background:rgba(0,0,0,.45);padding:8px 12px;border-radius:6px;}\n' +
            '.wgp-title span{display:block;font-size:12px;color:#eee;}\n' +
            '.wgp-rail{position:absolute;left:16px;bottom:16px;display:flex;flex-direction:column;gap:6px;}\n' +
            '.wgp-btn{background:' + col + ';color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:4px;padding:6px 14px;cursor:pointer;}\n' +
            '.wgp-sys{position:absolute;top:16px;right:16px;display:flex;gap:6px;}\n' +
            '.wgp-sbtn{background:#fff;color:#222;border:1px solid #999;border-radius:4px;padding:4px 10px;}';
        return '<panel-html>' + html + '</panel-html>\n<panel-css>' + css + '</panel-css>';
    }
    function wgTheme(c, v) {
        const gold = at(['#c9a86a', '#7fb3c8', '#b98b6e'], v);
        return '<版面骨架>（測試回覆）簡單的半透明底框，名字牌放在框左上。</版面骨架>\n```css\n' +
            ':root{--gold:' + gold + ';--gold-light:#f1e2c0;--gold-dark:#6d5530;--text-color:#f4f1ea;--name-color:' + gold + ';--em-color:#ffd98a;}\n' +
            '#text-panel{background:rgba(18,22,30,.86);color:var(--text-color);border:1px solid var(--gold);border-radius:6px;}\n' +
            '#text-panel b,#text-panel strong{color:var(--em-color);}\n' +
            '.vn-choice-btn{background:rgba(18,22,30,.9);color:var(--text-color);border:1px solid var(--gold);}\n```';
    }
    function wgAchv(c, v) {
        const one = (pre, k) => ({ name: pre + '之' + '一二三四五'[k], desc: '（測試回覆）' + at(['有人因為你改變了主意。', '你看見了這裡少有人知道的一面。', '一段交情就這樣開始了。'], v + k), how: '（測試回覆）玩家做了讓某個人從此不一樣的事' });
        const list = (pre, n) => Array.from({ length: n }, (_, k) => one(pre, k));
        return JSON.stringify({ normal: list(at(['潮聲', '燈影', '風語'], v), 5), bond: list(at(['同行', '並肩', '散夥'], v), 5), hidden: list(at(['暗潮', '無燈', '逆風'], v), 3) });
    }
    // 【岔路】／【可能的結局】底下「- 名字(…):內容」或「- 名字:內容」
    function planNames(p, head) {
        const sec = str(p).split(head)[1] || '';
        const body = sec.split(/\n【/)[0];
        const out = [];
        body.split('\n').forEach(ln => { const m = ln.match(/^-\s*(.+?)(?:\((?:什麼情況下會碰到|[^)]*)[^)]*\))?[:：]/); if (m && m[1].trim()) out.push(m[1].trim()); });
        return out;
    }
    function wgLinks(c, v) {
        const p = allOf(c);
        const nodes = planNames(p, '【岔路】'), ends = planNames(p, '【可能的結局】');
        return JSON.stringify({
            nodes: nodes.map((n, k) => ({ name: n, after: (k === 0 || (v === 2 && k === 1)) ? [] : [nodes[k - 1]] })),
            endings: ends.map((e, k) => ({ name: e, from: nodes.length ? [at(nodes, nodes.length - 1 - k)] : [] })),
        });
    }
    function wgBackfill(c, v) {
        const p = allOf(c);
        const codes = [];
        (str(p).split('【劇情】')[0]).replace(/^-\s*([A-Z]\d+)\s/gm, (m, k) => { codes.push(k); return m; });
        const chs = [];
        str(p).replace(/^第(\d+)章:/gm, (m, n) => { chs.push(+n); return m; });
        if (v === 0 || !codes.length) return JSON.stringify({ hit: [] });
        const nodeCodes = codes.filter(k => k[0] !== 'E');
        return JSON.stringify({ hit: (nodeCodes.length ? nodeCodes : codes).slice(0, v).map((k, i) => ({ code: k, ch: chs.length ? at(chs, i) : 1 })) });
    }
    function wgLaunch(c, v) {
        const nai = /Danbooru/.test(allOf(c));
        return JSON.stringify(nai
            ? { bg: at(['harbor, wooden_pier, morning, mist', 'grassland, sunset, wind', 'old_street, lanterns, night'], v), chars: '2boys, 2girls, backpack, standing, smile' }
            : { bg: at(['small harbor at dawn, wooden pier, light mist', 'golden grassland, sunset sky, distant hills', 'narrow old street, paper lanterns, night'], v), chars: 'four travelers, backpacks, casual clothes, smiling, standing together' });
    }
    function wgAny(c, v) {
        const l = str(c && c.label), p = allOf(c);
        if (/抽種子/.test(l)) return wgSeeds(c, v);
        if (/召集旅人/.test(l)) return wgTravelers(c, v);
        if (/活動面板/.test(l)) return wgPanel(c, v);
        if (/生成主題/.test(l)) return wgTheme(c, v);
        if (/設計成就/.test(l)) return wgAchv(c, v);
        if (/補岔路圖/.test(l)) return wgLinks(c, v);
        if (/補亮岔路/.test(l)) return wgBackfill(c, v);
        if (/啟航圖/.test(l)) return wgLaunch(c, v);
        if (/封面圖/.test(l) || /\{"cover":/.test(p)) return JSON.stringify({ cover: 'tidal flats at dusk, winding seabed paths, stilt houses, stone lighthouse, low clouds, warm lantern light' });
        // 標籤改了：照送出去的格式認
        if (/請生成 4 顆世界種子/.test(p)) return wgSeeds(c, v);
        if (/"travelers"/.test(p)) return wgTravelers(c, v);
        if (/<panel-html>/.test(p)) return wgPanel(c, v);
        if (/"normal":\[/.test(p)) return wgAchv(c, v);
        if (/\{"nodes":\[/.test(p)) return wgLinks(c, v);
        if (/\{"hit":\[/.test(p)) return wgBackfill(c, v);
        if (/"bg":"/.test(p)) return wgLaunch(c, v);
        if (/寫到一半的跑團世界檔案|十節依序寫完|<book name=/.test(p)) return wgExpand(c, v);
        return wgTheme(c, v);
    }
    // 旅人偶遇：第一通要劇本＋三個回法，第二通要劇本＋一句記得的事
    const MEET_BG_RE = /(\[Bg\|[^\]\n]+\])/;
    function wgMeet(c, v) {
        const s = sysOf(c), u = userOf(c) || allOf(c);
        const bg = g1(s, MEET_BG_RE) || '[Bg|春|上午_視差純白大廳沙發區|Future sci-fi Style, 上午, 春, 大廳休息區, 一長排白色組合沙發和發光的玻璃茶几, 明亮的純白未來大廳一角(無人)]';
        if (/<memory>/.test(s)) {
            const name = (u.match(/\[Char\|([^|\]]+)\|/g) || []).map(x => x.slice(6, -1)).find(n => n !== '你') || '旅人';
            const yes = /答應同行|先一起走/.test(g1(u, /<result>([\s\S]*?)<\/result>/));
            return '<content>\n' + bg + '\n' +
                '[Nar|（測試回覆）' + name + '聽完你的話，安靜了一下。]\n' +
                '[Char|' + name + '|思考|「' + (yes ? '……好吧，那就一起走。' : '嗯，我再想想。') + '」]\n' +
                '[Char|你|普通|「' + (yes ? '那就說定了。' : '沒關係，下次再聊。') + '」]\n' +
                '[Char|' + name + '|微笑|「' + (yes ? '希望這趟會很有趣。' : '下次見到你，再告訴你答案。') + '」]\n' +
                '</content>\n<memory>（測試回覆）' + (yes ? '我答應跟他一起走了。' : '他說的話我還在想。') + '</memory>';
        }
        const name = g1(u, /名字：([^\n]+)/) || '旅人';
        const again = /【這次】/.test(s), fits = again ? ['in', 'ok', 'ok'] : ['in', 'ok', 'no'];
        const said = at([['我想看看那邊的天空。', '聽說那邊很危險？', '隨便啦，去哪都好。'], ['你為什麼想去？', '我只是路過。', '我們可以互相照應。'], ['我會照顧好自己的。', '你看起來很可靠。', '先說好，我不背行李。']], v);
        return '<content>\n' + bg + '\n' +
            '[Nar|（測試回覆）你走到沙發區，' + name + '正低頭整理背包。]\n' +
            '[Char|' + name + '|普通|「嗯？你也是要去那個世界的嗎？」]\n' +
            '[Char|你|普通|「對，想找個人一起。」]\n' +
            '[Char|' + name + '|思考|「這樣啊……那我問你一件事。」]\n' +
            '[Char|' + name + '|認真|「你去那裡，是想要找什麼？」]\n' +
            '</content>\n<choices>\n' + said.map((t, k) => '<c fit="' + fits[k] + '">' + t + '</c>').join('\n') + '\n</choices>\n' +
            [['in', '……好，那就一起走。', '我想跟他一起走。'], ['ok', '先走一段看看吧。', '我還在看他是什麼樣的人。'], ['no', '讓我再想想。', '他說的話我還在想。']].filter(x => fits.includes(x[0])).map(x =>
                '<after fit="' + x[0] + '">\n[Nar|（測試回覆）' + name + '聽完你的話，安靜了一下。]\n[Char|' + name + '|思考|「' + x[1] + '」]\n</after>\n<memory fit="' + x[0] + '">（測試回覆）' + x[2] + '</memory>').join('\n') +
            (again ? '' : '\n<stuck>（測試回覆）怕半路被丟下</stuck>');
    }

    const pack = {
        id: 'biz',
        name: '經營與世界門內建',
        replies: {
            'cafe': V3(cafeAny),
            // 小機當店員：那一通帶的是小機門卡的 options（task 'xiaoji'），標籤還是「書咖值班」
            'xiaoji/書咖值班': V3(cafeStaff),
            'cafe_line': V3(cafeLine),
            'cafe_hire': V3(cafeHire),
            'estate': V3(estate),
            'blueprint': V3(blueprint),
            'pt': V3(pt),
            'achievement': V3(achievement),
            'loot_eval': V3(loot),
            'store404': V3(store404),
            'sn_board_video': V3(snVideo),
            'worldgate_expand': V3(wgExpand),
            'worldgate': V3(wgAny),
            'worldgate_meet': V3(wgMeet),
        },
    };
    (win.OS_MOCK_PACKS = win.OS_MOCK_PACKS || []).push(pack);
    if (win !== window) window.OS_MOCK_PACKS = win.OS_MOCK_PACKS;
})();
