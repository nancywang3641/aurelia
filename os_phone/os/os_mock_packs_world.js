// ----------------------------------------------------------------
// [檔案] os_mock_packs_world.js（測試模式的內建假回覆包：大廳與世界）
//   只有選「自動骰預設文本」才由 os_mock.js 的 ensurePacks 載進來，不登記進 index.js／index.html。
//   跟 os_mock_packs.js 同一套：鍵只寫任務，同一件任務好幾種呼叫的，看送出去的 system／user 長什麼樣自己分流。
//   每則回覆照那一通的解析器寫：
//     world_gen：
//       os_phone/map/map_core.js refreshEvents（[系統指令：情報網路掃描協議]）→ [Event|sceneId|type|title|D|desc|objective|reward|who|secret]／[Intel|sceneId|who|title|D|desc|objective|reward|secret] 拆格子，
//         sceneId 從「可用設施列表」抓（對不上的事件會被丟掉）；開場一行 [Char|…] 給 _playToLobby
//       os_phone/map/schedule_engine.js generateSchedules（[系統指令：動態角色排程生成]）→ extractJSON 要 { schedules: { 名字: { 時段: [分支] } } }，
//         名字照【角色清單】、location_id 照【可選地點 location_id 清單】抓
//       os_phone/map/world_generator.js generateForCurrentChat（[系統指令：動態世界地圖生成]）→ extractJSON → buildWorldData 要 zones／facilities
//       os_phone/os/os_wg_shelf.js createCustomWorld 兩通：世界描述（一段字）、變數清單（「名 = 值」一行一個）
//     world_plan：world_generator.js _generatePainted → WORLD_PAINTER.parseWorldForm（<world-plan> 裡 WORLD／ZONE／PLACE 三種行）
//     theater：core/void_terminal.js playDuoScene（【登場角色A：名】）、map/map_core.js playFacilityTheater（甲：「名」）
//       → OS_SIDE_PLAY.content 抓 <content>，後面 <theater_summary> 滿 20 字才直接存記事（不然多叫一通 theater_note）
//     theater_note：void_terminal.js _summarizeTheater／recompressTheaterLog／_compactNpcMemory／recompactNpcMemory、map_core.js 地圖番外重壓縮
//       → 純文字，剝標籤後要 10 字以上、不能是「無」
//     memory_card／memory_pasts／memory／memory_life：core/void/lobby_memory.js
//       _drawCard（<memory_card> 裡 title／when／open／turn／close／after／point／beats，有要 <scene> 才給）
//       _backfill（JSON { "S1": [ { name, hint } ] }，名字照 user 每個【S幾】底下「・名字」抓，對不上的不收）
//       _writeAct（<memory_setup> when／focus／cast，<content> 劇本，不是最後一幕才有 <choices>「牌名｜做法」）
//       lifeMake → _parseLife（<past> 每行五欄，至少三行）
//     npc_decide：core/void/npc_decide.js _askLlm → 回覆裡要有 user「可以做的動作」清單裡的一個代號
//     sims_memory：os_phone/os/os_sims.js _runMemJob → 原文交回 SimTalk 小程式（memorypass.mjs 的 parseTags）；
//       只交 <none/>（算整理成功、不寫任何東西進市民的記憶）
//     xiaoji：os_phone/os/os_xiaoji.js turn（說話那通：純文字，沒有工具行就當回話）、
//       os_xiaoji_memory.js _maintain（整理記憶那通：<none/>，有要 <conv_summary>／<conv_merge> 才給那一節）
//     xiaoji/白板值班：os_sn_board.js 小機值班那通（_callXiaoji，label 白板值班）→ parseReply：
//       剪素材 <material mail source why>（有附素材信才寫 mail="1"）、湊點子 <idea from keys>（from 照素材編號 1,2）；其他班照 xiaoji 那則
//     raw_linepack：os_wake.js 只登記了名冊、還沒有叫模型的那一通（格式未定，給幾行台詞）
//     transcribe：os_raw_studio.js listen 的 fal 聽寫參數 task，不是文字模型那一通（測試模式本來就不叫），照樣給一把
//   名字、sceneId、代號一律從送出去的 prompt 抓，抓不到才退回「測試路人甲」這種測試字。
//   測 tmp/mock_cover/world_test.cjs
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    const str = (x) => String(x == null ? '' : x);
    const V3 = (fn) => [0, 1, 2].map(i => (c) => fn(c, i));
    const at = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];
    const all = (c) => str(c && c.prompt) || (str(c && c.system) + '\n\n' + str(c && c.user));
    const g1 = (text, re) => { const m = str(text).match(re); return m ? str(m[1]).trim() : ''; };
    const uniq = (arr) => arr.filter((x, i) => x && arr.indexOf(x) === i);
    // marker 後面那一段（到空行為止）
    function section(text, marker) {
        const t = str(text), i = t.indexOf(marker);
        if (i < 0) return '';
        const rest = t.slice(i + marker.length).replace(/^[^\n]*\n/, '');
        const end = rest.search(/\n\s*\n/);
        return end < 0 ? rest : rest.slice(0, end);
    }
    // 清單行「- sceneId (…」→ sceneId
    const sceneIds = (block) => uniq(str(block).split('\n').map(l => g1(l, /^\s*-\s*([^\s(（]+)\s*[(（]/)));
    const TEST_NAMES = ['測試路人甲', '測試路人乙', '測試路人丙'];

    // ═══ world_gen ═══
    // ① 地圖情報
    const EV_TYPES = ['delivery', 'investigate', 'escort', 'negotiate', 'rescue'];
    const EV_TITLE = ['（測試）送一份文件', '（測試）找回遺失物', '（測試）護送路人', '（測試）談一筆小生意', '（測試）幫忙找人'];
    const EV_DESC = ['委託人要把一份封好的文件準時送到。', '有人在附近掉了一個舊皮夾，想請人幫忙找。', '一位路人想找人陪他走過夜路。', '店家想找人去跟供應商談價錢。', '有人說朋友從早上就聯絡不上。'];
    const EV_OBJ = ['把文件送到', '找回皮夾', '平安送到', '談到七折', '找到那個人'];
    function mapEvents(c, v) {
        const ids = sceneIds(section(all(c), '可用設施列表'));
        const out = ['[Char|情報員|' + at(['smirk', 'smile', 'think'], v) + '|「（測試回覆）今天的情報整理好了，挑一件順路的去跑吧。」]'];
        const n = Math.min(ids.length, 3 + (v % 2));
        for (let k = 0; k < n; k++) {
            const j = v + k;
            out.push('[Event|' + ids[(v * 2 + k) % ids.length] + '|' + at(EV_TYPES, j) + '|' + at(EV_TITLE, j) + '|' + at(['D', 'C', 'B'], j) + '|' + at(EV_DESC, j) + '|' + at(EV_OBJ, j) + '|' + at([60, 240, 900], j) + '|' + at(TEST_NAMES, j) + '|（測試）委託人沒說實話，東西其實是別人的。]');
        }
        // 人物情報：名冊（「- 名字｜簡介」）有人就打聽第一個，放在沒用到的設施
        const who = uniq(section(all(c), '人物名冊').split('\n').map(l => g1(l, /^\s*-\s*([^｜|\s]{1,20})\s*[｜|]/)));
        if (who.length && ids.length > n) out.push('[Intel|' + ids[(v * 2 + n) % ids.length] + '|' + who[v % who.length] + '|（測試）' + who[v % who.length] + '的舊帳|C|（測試回覆）常跟他一起的人知道點什麼。|他最近在躲誰|0|（測試）他欠了一筆舊債，債主上週回城了。]');
        return out.join('\n');
    }
    // ② 角色排程
    const PERIODS = ['黎明', '上午', '下午', '黃昏', '晚上', '午夜', '凌晨'];
    const ACTS = { Home: ['（測試）在家整理東西', '（測試）窩在沙發上看書', '（測試）睡得正熟'], Work: ['（測試）忙著手上的工作', '（測試）跟同事對帳'], Outing: ['（測試）在附近閒逛', '（測試）排隊買點心'] };
    const SAYS = { Home: ['「今天就先休息吧。」', '「再五分鐘……」'], Work: ['「這份先放這邊。」', '「快好了，等我一下。」'], Outing: ['「這家好像新開的。」', '「出來走走也不錯。」'] };
    function schedules(c, v) {
        const p = all(c);
        const names = uniq(section(p, '【角色清單】').split('\n').map(l => g1(l, /^\s*-\s*([^（(\s：:]{1,20})\s*[（(]/)));
        const who = names.length ? names.slice(0, 5) : TEST_NAMES.slice(0, 2 + (v % 2));
        const ids = sceneIds(section(p, '【可選地點 location_id 清單】'));
        const loc = (k) => (ids.length ? ids[k % ids.length] : 'Home');
        const out = {};
        who.forEach((name, wi) => {
            const day = {};
            PERIODS.forEach((per, pi) => {
                const home = pi === 0 || pi >= 5;
                const a = home ? 'Home' : (pi + wi + v) % 3 === 0 ? 'Outing' : 'Work';
                const first = { category: a, prob: home ? 100 : 70, location_id: a === 'Home' ? 'Home' : loc(wi + pi + v), action: at(ACTS[a], pi + v), dialogue: at(SAYS[a], wi + pi) };
                day[per] = home ? [first] : [first, { category: 'Outing', prob: 30, location_id: loc(wi + pi + v + 1), action: at(ACTS.Outing, pi), dialogue: at(SAYS.Outing, pi + 1) }];
            });
            out[name] = day;
        });
        return JSON.stringify({ schedules: out }, null, 1);
    }
    // ③ 整份世界（生圖那條）
    const WORLDS = [
        { name: '（測試）霧港小鎮', zones: [['harbor_docks', '港邊', 'anchor', 22, 30, [['fish_market', '魚市', 'fish'], ['old_pier', '舊碼頭', 'ship'], ['harbor_tavern', '港口酒館', 'beer-mug-empty']]],
            ['old_town', '老城區', 'house', 60, 55, [['clock_tower', '鐘樓', 'clock'], ['herb_shop', '草藥鋪', 'flask'], ['town_hall', '鎮公所', 'landmark']]]] },
        { name: '（測試）山腳學院', zones: [['main_campus', '主校區', 'school', 50, 40, [['library_hall', '圖書館', 'book'], ['training_yard', '練習場', 'shield-halved'], ['dining_hall', '餐廳', 'utensils']]],
            ['back_hill', '後山', 'mountain', 75, 70, [['hot_spring', '溫泉', 'water'], ['old_shrine', '舊神社', 'torii-gate'], ['herb_garden', '藥草園', 'seedling']]],
            ['market_street', '市集街', 'store', 25, 75, [['tea_house', '茶館', 'mug-hot'], ['smithy', '鐵匠鋪', 'hammer'], ['book_stall', '舊書攤', 'book-open']]]] },
        { name: '（測試）雨夜都市', zones: [['downtown', '鬧區', 'city', 45, 45, [['night_market', '夜市', 'store'], ['metro_station', '地鐵站', 'train-subway'], ['corner_cafe', '轉角咖啡', 'mug-hot']]],
            ['riverside', '河濱', 'water', 78, 28, [['river_park', '河濱公園', 'tree'], ['boat_dock', '遊船碼頭', 'ship'], ['bridge_bar', '橋下酒吧', 'martini-glass']]]] },
    ];
    function worldJson(c, v) {
        const w = at(WORLDS, v), zones = {};
        w.zones.forEach(([key, name, icon, x, y, facs]) => {
            const f = {};
            facs.forEach(([fk, fn, fi]) => { f[fk] = { name: fn, shortName: fn.slice(0, 4), icon: fi, background_prompt: 'modern, test placeholder, ' + fk.replace(/_/g, ' ') }; });
            zones[key] = { name, icon, mapX: x, mapY: y, background_prompt: 'modern, test placeholder, ' + key.replace(/_/g, ' '), facilities: f };
        });
        return JSON.stringify({ world_name: w.name, world_genre: 'fictional', world_map_prompt: 'test placeholder map, river, hills, small town', zones }, null, 1);
    }
    // ④ 藏書撰寫新書：描述一段、變數清單
    const BOOK_DESC = ['（測試回覆）一座終年起霧的港口小鎮，夜裡燈塔會自己換顏色。', '（測試回覆）山腳下的老學院，每到滿月圖書館就多出一層樓。', '（測試回覆）雨一直沒停的城市，地鐵末班車會開到不存在的站。'];
    const BOOK_VARS = [['hp = 100', 'gold = 50', '好感度 = 0', 'status = "正常"', '線索 = 0'], ['體力 = 80', '金幣 = 120', '名聲 = 0', '心情 = "平靜"', '天數 = 1', '探索度 = 0'], ['hp = 100', 'mp = 30', '信任 = 10', 'location = "車站"', '時間 = 0']];
    function panelStyles(t) {
        if (!t.includes('<風格建議>')) return '';
        return '\n<風格建議>\n' + [
            '用米白紙和靛青線框做疏朗雙欄，照開場的路牌外形切出分類標題。',
            '用霧藍玻璃和暖黃光邊排成安靜的橫列，讓街燈亮度表示進度。',
            '以栗色木紋和黃銅細邊做復古直欄，把門牌化成各項數值的小標籤。'
        ].join('\n') + '\n</風格建議>';
    }
    function worldGen(c, v) {
        const p = all(c);
        if (/情報網路掃描協議|\[Event\|/.test(p)) return mapEvents(c, v);
        if (/動態角色排程生成|"schedules"/.test(p)) return schedules(c, v);
        if (/動態世界地圖生成|"world_name"/.test(p)) return worldJson(c, v);
        if (/變數名\s*=\s*預設值|數值變數/.test(p)) return at(BOOK_VARS, v).join('\n') + panelStyles(p);
        if (/<world-plan>/.test(p)) return worldPlan(c, v);
        return at(BOOK_DESC, v);
    }

    // ═══ world_plan：直接畫的地圖清單 ═══
    const PLAN_STYLES = ['fantasy', 'modern', 'wuxia'];
    const PLAN_ZONES = [
        [['old_town', '（測試）老城區', 'city', 30, 35, 'house'], ['harbor', '（測試）港口', 'harbor', 75, 25, 'anchor'], ['north_woods', '（測試）北邊樹林', 'forest', 55, 75, 'tree']],
        [['downtown', '（測試）鬧區', 'city', 50, 40, 'city'], ['lake_side', '（測試）湖邊', 'lake', 20, 70, 'water'], ['hill_park', '（測試）山坡公園', 'mountain', 80, 75, 'mountain']],
        [['market', '（測試）市集', 'plain', 35, 50, 'store'], ['palace', '（測試）宮城', 'palace', 70, 30, 'landmark']],
    ];
    const PLAN_PLACES = [['corner_shop', '轉角商店', 'store'], ['tea_house', '茶館', 'mug-hot'], ['old_library', '舊圖書館', 'book'], ['small_inn', '小旅店', 'bed'], ['plaza', '中央廣場', 'location-dot']];
    function worldPlan(c, v) {
        const zs = at(PLAN_ZONES, v);
        const L = ['<world-plan>', 'WORLD|（測試）' + at(['霧港', '雨城', '山國'], v) + '|' + at(PLAN_STYLES, v)];
        zs.forEach(z => L.push('ZONE|' + z[0] + '|' + z[1] + '|' + z[2] + '|' + z[3] + '|' + z[4] + '|' + z[5]));
        zs.forEach((z, zi) => { for (let k = 0; k < 3; k++) { const pl = at(PLAN_PLACES, zi + k + v); L.push('PLACE|' + z[0] + '|' + pl[0] + '_' + zi + '|' + pl[1] + '|' + pl[1].slice(0, 4) + '|' + pl[2]); } });
        // 劇情去過的地方要每個都排進某一區（照抄名字）
        const been = g1(all(c), /劇情裡已經去過這些地方[^：:\n]*[：:]\s*([^\n]+)/).split(/[、,，]/).map(s => s.trim()).filter(Boolean).slice(0, 12);
        been.forEach((nm, k) => L.push('PLACE|' + zs[k % zs.length][0] + '|visited_' + k + '|' + nm + '|' + nm.slice(0, 4) + '|location-dot'));
        L.push('</world-plan>');
        return L.join('\n');
    }

    // ═══ theater：小劇場劇本（VN 格式）＋ <theater_summary> ═══
    const TH_BG = [['秋', '下午_大廳', 'Modern Style, afternoon, bright lobby, sofa, tall windows'], ['冬', '晚上_書咖', 'Modern Style, night, cozy book cafe, warm lamps, bookshelves'], ['春', '上午_廣場', 'Modern Style, morning, small plaza, fountain, trees']];
    const TH_LINES = [
        [['A', 'Happy', '（測試回覆）你也在這裡？真巧。'], ['B', 'Neutral', '剛好路過，進來坐一下。'], [null, '兩人隔著桌子坐下，窗外有人走過。'], ['A', 'Think', '最近好像常在這附近看到你。'], ['B', 'Smirk', '那是你太常來了吧。'], ['A', 'Laughing', '也是。那下次換你請。']],
        [['B', 'Surprised', '（測試回覆）這杯是你點的嗎？好像拿錯了。'], ['A', 'Awkward', '啊，是我的……抱歉。'], [null, '杯子在兩人中間推過來又推過去。'], ['B', 'Teasing', '你看起來心不在焉的。'], ['A', 'Sighing', '在想事情，沒什麼。'], ['B', 'Neutral', '想到了再跟我說。']],
        [[null, '（測試回覆）門口的風鈴響了一下。'], ['A', 'Neutral', '外面好像要下雨了。'], ['B', 'Think', '我沒帶傘。'], ['A', 'Happy', '那就多坐一會兒。'], ['B', 'Embarrassed', '……嗯，好啊。'], [null, '雨真的下起來，兩人都沒有起身。']],
    ];
    const TH_SUM = [
        '（測試回覆）{A}和{B}在店裡偶然碰面，聊起最近常在附近遇到的事。{B}半開玩笑地說是{A}太常來，{A}也承認了，兩人約好下次換{B}請客。氣氛輕鬆，沒有提到別的事。',
        '（測試回覆）{B}發現自己拿錯了{A}點的飲料，兩人把杯子換回來。{B}看出{A}有心事，{A}說沒什麼，{B}也沒追問，只說想到了再說。兩人之間多了一點默契。',
        '（測試回覆）外面要下雨，{B}沒帶傘，{A}讓他多坐一會兒。雨下起來之後兩人都沒有離開，安靜地待在店裡。這場對話很短，但兩人的距離近了一些。',
    ];
    function theater(c, v) {
        const p = all(c);
        const A = g1(p, /【登場角色A：([^】\n]{1,24})】/) || g1(p, /甲：「([^」\n]{1,24})」/) || TEST_NAMES[0];
        const B = g1(p, /【登場角色B：([^】\n]{1,24})】/) || g1(p, /乙：「([^」\n]{1,24})」/) || TEST_NAMES[1];
        const bg = at(TH_BG, v), who = { A, B };
        const L = ['<content>', '[Bg|' + bg[0] + '|' + bg[1] + '|' + bg[2] + ']'];
        at(TH_LINES, v).forEach(([k, e, t]) => L.push(k ? '[Char|' + who[k] + '|' + e + '|「' + t + '」]' : '[Nar|' + t + ']'));
        L.push('</content>');
        L.push('<theater_summary>' + at(TH_SUM, v).replace(/\{A\}/g, A).replace(/\{B\}/g, B) + '</theater_summary>');
        return L.join('\n');
    }

    // ═══ theater_note：記事、重壓縮、NPC 記憶整理（純文字） ═══
    function theaterNote(c, v) {
        const lb = str(c && c.label), p = all(c);
        const pair = lb.match(/小劇場記事:([^&]+)&(.+)$/);
        if (pair) return at([
            '（測試回覆）' + pair[1] + '和' + pair[2] + '在大廳聊了幾句近況，說好下次再一起喝咖啡，沒有提到別的事。',
            '（測試回覆）' + pair[1] + '提到最近睡不好，' + pair[2] + '建議他少喝點咖啡，兩人笑了一陣就散了。',
            '（測試回覆）' + pair[2] + '幫' + pair[1] + '撿起掉在地上的書，兩人順口聊了書裡的結局。',
        ], v);
        const npc = g1(lb, /NPC記憶(?:壓縮|整理):(.+)$/) || g1(p, /以下是「([^」]+)」與一位訪客/);
        if (npc) return at([
            '（測試回覆）我記得這位訪客常來，話不多，喜歡坐靠窗的位置。上次我們聊到最近的天氣，說好下次再聊。',
            '（測試回覆）那位訪客說最近在忙一件事，問了我幾個問題，我照實回答了。我們之間還算客氣。',
            '（測試回覆）訪客提過想再來一次，我答應會留位置給他。這段對話讓我對他多了一點好感。',
        ], v);
        return at([
            '（測試回覆）往期大廳裡大家多半在閒聊近況，有幾個人約好下次一起喝咖啡，彼此的關係比以前熟了一些。',
            '（測試回覆）以前的幾場對話裡，有人提過想換工作、有人說最近睡不好，大家互相打氣，沒有留下什麼大事。',
            '（測試回覆）過去幾次碰面都很短，留下一個關於下雨天沒帶傘的梗，之後還會被拿出來講。',
        ], v);
    }

    // ═══ 紫薇的記憶吧檯 ═══
    const ARCANA = ['愚者', '魔術師', '女祭司', '皇后', '皇帝', '教皇', '戀人', '戰車', '力量', '隱士', '命運之輪', '正義', '倒吊人', '死神', '節制', '惡魔', '高塔', '星星', '月亮', '太陽', '審判', '世界'];
    const CARDS = [
        { title: '（測試）雨天的車站', when: '十五歲，剛上高中', open: '那年冬天，他在車站等一個始終沒來的人。', turn: '月台廣播說末班車取消，他得決定要不要走回家。', close: '他走了三個小時的夜路，到家時天都亮了。', after: '後來他一直不喜歡等人。', point: '他從那時候起就不太相信別人會準時出現。', beats: ['他其實很在乎那個人', '他發現等不到也只能自己走', '他學會不再把希望放在別人身上'] },
        { title: '（測試）第一份工作', when: '十九歲，打工的店員', open: '他在一間小書店打工，老闆總是很晚才來開門。', turn: '某天老闆沒有再出現，店交到他手上。', close: '他把店撐了一整年，最後自己關上鐵門。', after: '那把鑰匙他一直沒丟。', point: '他第一次替別人扛起一件事，也第一次學會放手。', beats: ['他喜歡這間店的安靜', '責任突然落到他身上', '他用自己的方式結束這段日子'] },
        { title: '（測試）河邊的約定', when: '十二歲，住在河邊的孩子', open: '夏天傍晚，他跟朋友在河邊撿石頭。', turn: '朋友說要搬家了，要他答應一件事。', close: '他把最圓的那顆石頭塞進朋友手裡。', after: '他到現在還記得那顆石頭的重量。', point: '他很早就知道有些人留不住，只能留下東西。', beats: ['他跟朋友很要好', '分開比想像中來得快', '他選擇用一個小東西把關係留住'] },
    ];
    function memoryCard(c, v) {
        const p = all(c), k = at(CARDS, v);
        const name = g1(p, /角色「([^」\n]{1,24})」過去的人生/) || TEST_NAMES[0];
        const L = ['<memory_card>', '<title>' + k.title + '</title>', '<when>' + k.when + '</when>', '<open>' + k.open + '</open>', '<turn>' + k.turn + '</turn>',
            '<close>' + k.close + '</close>', '<after>' + k.after + '</after>', '<point>' + name + '：' + k.point + '</point>', '<beats>', k.beats.join('\n'), '</beats>'];
        if (/<scene>牌面畫/.test(p)) L.push('<scene>1boy, solo, ' + at(['train station, rain, night', 'small bookstore, warm light', 'riverside, sunset, summer'], v) + ', test placeholder</scene>');
        L.push('</memory_card>');
        return L.join('\n');
    }
    const PAST_HINTS = ['（測試）左手背上有一道舊疤', '（測試）小時候在河邊長大', '（測試）以前在書店打過工', '（測試）有個搬走的老朋友', '（測試）怕打雷'];
    function memoryPasts(c, v) {
        const u = str(c && c.user) || all(c), out = {};
        const blocks = u.split(/(?=【S\d+】)/).filter(b => /^【S\d+】/.test(b));
        blocks.forEach((b, bi) => {
            const id = g1(b, /^【(S\d+)】/);
            const k0 = b.indexOf('人物：');   // 大總結裡也可能有「・」開頭的行：只看人物那段
            const ppl = uniq((k0 >= 0 ? b.slice(k0) : b).split('\n').map(l => g1(l, /^・([^（(｜|\n]{1,24})/)));
            out[id] = ppl.slice(0, 4).map((n, k) => ({ name: n, hint: at(PAST_HINTS, bi + k + v) }));
        });
        if (!blocks.length) out.S1 = [];
        return JSON.stringify(out, null, 1);
    }
    const ACT_LINES = [
        [[null, '（測試回覆）那天的風很大，他站在路口不知道該往哪走。'], ['N', 'Neutral', '你怎麼一個人在這裡？'], ['P', 'Sad', '……在等人。'], ['N', 'Think', '等誰？天都快黑了。'], ['P', 'Annoyed', '不關你的事。'], [null, '對方沒走，就在旁邊陪他站著。']],
        [[null, '（測試回覆）他照自己選的那條路走下去，事情開始變得不一樣。'], ['N', 'Surprised', '你真的要這樣做？'], ['P', 'Neutral', '嗯，已經決定了。'], ['N', 'Sighing', '那我也不攔你。'], [null, '他把東西收好，頭也不回地出門。']],
        [[null, '（測試回覆）很多年後，他還會想起那一天。'], ['N', 'Happy', '原來你還記得。'], ['P', 'Neutral', '記得一點。'], [null, '他把那樣東西收回口袋，沒有再說話。']],
    ];
    function memoryAct(c, v) {
        const p = all(c), sys = str(c && c.system) || p;
        const name = g1(p, /走進角色「([^」\n]{1,24})」過去/) || g1(p, /^【([^】\n]{1,24})】/m) || TEST_NAMES[0];
        const n = parseInt(g1(p, /這次只寫第(\d)幕/), 10) || 1;
        const last = !/<choices>/.test(sys);
        const other = at(['鄰居阿姨', '老同學', '書店老闆'], v + n);
        const who = { P: name, N: other };
        const L = ['<memory_setup>', 'when: （測試回覆）他還年輕、剛離開家的那一年', 'focus: 他怎麼學會一個人往前走', 'cast:',
            name + '｜' + (14 + v) + '｜' + name + '｜剛離家的學生｜幾乎沒變｜', other + '｜' + (40 + v) + '｜' + other + '｜住在附近的人｜幾乎沒變｜', '</memory_setup>',
            '<content>', '[Avatar|' + other + '|中女溫|A middle-aged person with short dark brown hair, gentle brown eyes, average build|wearing a plain beige jacket, calm expression, street background]',
            '[Bg|' + at(['秋', '冬', '夏'], v) + '|傍晚_路口|Modern Style, dusk, street corner, wind, test placeholder]'];
        at(ACT_LINES, n - 1).forEach(([k, e, t]) => L.push(k ? '[Char|' + who[k] + '|' + e + '|「' + t + '」]' : '[Nar|' + t + ']'));
        L.push('</content>');
        if (!last) {
            const off = (v * 5 + n * 3) % ARCANA.length;
            L.push('<choices>', at(ARCANA, off) + '｜（測試）留下來陪對方', at(ARCANA, off + 7) + '｜（測試）一個人先走', at(ARCANA, off + 13) + '｜（測試）說出心裡的話', '</choices>');
        }
        return L.join('\n');
    }
    const LIFE_ROWS = [
        ['6', '住在河邊的孩子', '（測試）跟朋友在河邊撿石頭，朋友搬走前約好要再見。', '收藏圓石頭的習慣', '補的'],
        ['12', '小學生', '（測試）第一次一個人搭車去外婆家，在車站迷路。', '不喜歡等人', '補的'],
        ['15', '高中新生', '（測試）在雨天的車站等一個沒來的人，自己走夜路回家。', '對約定很認真', '補的'],
        ['19', '書店店員', '（測試）打工的書店老闆不見了，他把店撐了一年。', '那把舊鑰匙', '補的'],
        ['22', '剛出社會', '（測試）離開家鄉，搬到現在住的地方。', '說話帶一點口音', '補的'],
    ];
    function memoryLife(c, v) {
        const rows = LIFE_ROWS.slice(0, 3 + v);
        return '<life_plan>（測試回覆）確定的事很少，空白的地方都補成平淡的轉折。</life_plan>\n<past>\n' + rows.map(r => r.join(' | ')).join('\n') + '\n</past>';
    }

    // ═══ npc_decide：只回一個代號 ═══
    function npcDecide(c, v) {
        const list = section(str(c && c.user) || all(c), '可以做的動作');
        const codes = uniq(list.split('\n').map(l => g1(l, /^\s*([A-Za-z_][\w-]*)\s*[：:]/)));
        return codes.length ? codes[(v + Math.floor(Math.random() * codes.length)) % codes.length] : at(['wander', 'idle', 'sit'], v);
    }

    // ═══ sims_memory：整理記性那通只交 <none/>（測試字不寫進遊戲外那支小程式的記憶）═══
    const simsMemory = (c, v) => at(['（測試回覆）這一批沒有要記的。\n<none/>', '<none/>', '（測試回覆）都對得上，不用改。\n<none/>'], v);

    // ═══ xiaoji：說話那通＝純文字；整理記憶那通＝<none/>＋要求的那一節 ═══
    const XJ_SAY = ['（測試回覆）好，我知道了。還有什麼要我做的嗎？', '（測試回覆）這件事我先記下來，晚點再看看。', '（測試回覆）收到！我看了一下，目前沒有要改的地方。'];
    function xiaoji(c, v) {
        const sys = str(c && c.system) || all(c);
        if (/conv_summary|conv_merge|就交一個 <none\/>/.test(sys)) {
            const L = ['<none/>'];
            if (/<conv_summary>/.test(sys)) L.push('<conv_summary>（測試回覆）使用者跟小機聊了一下近況，交代了一件小事，小機答應會記著。</conv_summary>');
            if (/<conv_merge>/.test(sys)) L.push('<conv_merge>（測試回覆）前幾段對話大多是閒聊，使用者交代過幾件小事，小機都答應了，目前沒有沒做完的事。</conv_merge>');
            return L.join('\n');
        }
        return at(XJ_SAY, v);
    }

    // ═══ xiaoji/白板值班：SN 白板小機值班（剪素材、湊點子；其他班退回小機說話那則）═══
    function snShift(c, v) {
        const t = all(c);
        if (/【這班：收尾——狀態欄和旅人提示】/.test(t)) {
            return '<vars><var name="旅途紀錄" type="string" default="啟程">記下沿途所見</var><var name="步數" type="number" default="0">移動時累加</var><var name="行李" type="string" default="輕裝">記下手邊的物品</var><hint>喜歡散步的旅人</hint><note>（測試）整理完畢</note></vars>' + panelStyles(t);
        }
        if (/【這班：剪素材】/.test(t)) {
            const mail = /── 第 1 封/.test(t);
            const one = k => '<material' + (mail ? ' mail="1"' : '') + ' source="' + (mail ? '外面寄來的信' : '自己：上週值班的事') + '" why="（測試回覆）' + at(['他想把事情做完又怕被看到', '她想留下來卻怕連累別人', '他想說實話又怕沒人信'], v + k) + '">（測試回覆）' +
                at(['一個人半夜回到關了的店，把沒寄出的信放回櫃台。', '兩個人在停電的街口等車，誰都不先開口。', '有人把舊地圖上的一條路劃掉，又在旁邊補一條。'], v + k) + '</material>';
            return [one(0), one(1), '<say>（測試）剪好了</say>'].join('\n');
        }
        // 孵化那班（12-20：使用者按孵化不再選去處，去處由這班定）：住進說明裡列的第一本書、第一個地方；沒有書就開新書
        if (/【這班：(?:挑點子)?孵化】/.test(t)) {
            const m = /「([^」\n]+)」[^\n]*\n  地方：([^、\n]+)/.exec(t);
            const canBook = /dest="[^"]*book/.test(t);
            if (m) return '<hatch idea="1" dest="card" book="' + m[1] + '" place="' + m[2].trim() + '">（測試回覆）照測試流程住進第一個地方。</hatch>\n<say>（測試）定好了</say>';
            return canBook ? '<hatch idea="1" dest="book">（測試回覆）沒有書，先開一本。</hatch>' : '<nohatch>（測試回覆）放不進這幾本書</nohatch>';
        }
        // 角色卡那條線：討論 → 寫角色卡 → 挑毛病（新地方、新書、世界門企劃還沒有假回覆，退回小機說話那則）
        if (/【這班：討論角色卡】/.test(t)) return '<talk ready="yes">（測試回覆）這個人住得下，照他平常的日子往下寫就好。</talk>\n<say>（測試）可以寫了</say>';
        if (/【這班：寫角色卡】/.test(t)) {
            return '<card title="（測試）守倉庫的人"><front>（測試回覆）一個守著舊倉庫的人，想在搬走前把欠的人情還完。</front>' +
                '<person name="測試路人甲">（測試回覆）守倉庫的人，話少，幾份人情一直記著。</person>' +
                '<node name="倉庫要收了" after="開頭" when="房東來貼公告的那天">（測試回覆）可以幫他找人，可以勸他放手，也可以什麼都不做。</node>' +
                '<node name="當年幫過他的人" after="倉庫要收了" when="他去敲那扇門">（測試回覆）對方記得或不記得，各走各的路。</node>' +
                '<ending name="還清了" kind="good" from="當年幫過他的人">（測試回覆）東西送到了，倉庫照樣收。</ending>' +
                '<ending name="來不及" kind="bad" from="倉庫要收了">（測試回覆）倉庫先被清空，他什麼都沒還上。</ending>' +
                '<ending name="換他被記得" kind="surprise" from="當年幫過他的人">（測試回覆）對方反過來說欠他的更多。</ending>' +
                '<secret>（測試回覆）那筆人情其實是別人替他擔的，知道的只有房東。</secret><note>（測試）寫好了</note></card>\n<say>（測試）寫好了</say>';
        }
        if (/【這班：挑毛病】/.test(t) && /寫了這張角色卡/.test(t)) return '<review><note>（測試回覆）看過了，沒有要改的。</note></review>\n<say>（測試）挑完了</say>';
        if (/【這班：湊點子】/.test(t)) {
            // 有骰到組（12-17）：照組交，帶核心人物；沒有就照舊用 from
            const head = /骰子骰到/.test(t)
                ? '<think>（測試）三組各想一個人，留第一組。</think>\n<idea combo="1" who="測試路人甲" want="把倉庫留到月底" need="有人記得他做過的事" fear="被說成欠錢不還的人" day="一早開倉點貨，傍晚跟隔壁攤收攤閒聊" keys="測試路人甲,舊倉庫">'
                : '<idea from="1,2" keys="測試路人甲,舊倉庫">';
            return head + '（測試回覆）' + at(['測試路人甲守著一間快收掉的倉庫，想在搬走前把欠的人情還完；他打算這週就去找當年幫過他的人。', '測試路人乙每晚去同一個站牌等人，其實是在等一個不會再來的消息；她準備明天換一條路走。', '測試路人丙替人跑腿換飯錢，接到一件不太對勁的差事；他想先收錢、再決定要不要送到。'], v) + '</idea>\n<say>（測試）湊好了</say>';
        }
        return xiaoji(c, v);
    }

    // ═══ raw_linepack（還沒有呼叫端）、transcribe（不是文字模型那通）═══
    const linepack = (c, v) => at([
        '（測試回覆）今天好累喔。\n（測試回覆）冰箱裡還有布丁嗎？\n（測試回覆）誰把我的拖鞋穿走了？',
        '（測試回覆）再練一次就好。\n（測試回覆）好想吃宵夜。\n（測試回覆）明天幾點集合？',
        '（測試回覆）這首歌卡在腦子裡了。\n（測試回覆）我先去洗澡。\n（測試回覆）燈幫我關一下。',
    ], v);
    const transcribe = (c, v) => at(['[Verse 1]\n（測試回覆）假歌詞第一句\n假歌詞第二句\n[Chorus]\n假副歌第一句', '[Verse 1]\n（測試回覆）窗邊的杯子\n冰塊都化了', '[Chorus]\n（測試回覆）再唱一次\n再唱一次'], v);

    const pack = {
        id: 'world',
        name: '大廳與世界內建',
        replies: {
            'world_gen': V3(worldGen),
            'world_plan': V3(worldPlan),
            'theater': V3(theater),
            'theater_note': V3(theaterNote),
            'memory_card': V3(memoryCard),
            'memory_pasts': V3(memoryPasts),
            'memory': V3(memoryAct),
            'memory_life': V3(memoryLife),
            'npc_decide': V3(npcDecide),
            'sims_memory': V3(simsMemory),
            'xiaoji': V3(xiaoji),
            'xiaoji/白板值班': V3(snShift),
            'raw_linepack': V3(linepack),
            'transcribe': V3(transcribe),
        },
    };
    (win.OS_MOCK_PACKS = win.OS_MOCK_PACKS || []).push(pack);
    if (win !== window) window.OS_MOCK_PACKS = win.OS_MOCK_PACKS;
})();
