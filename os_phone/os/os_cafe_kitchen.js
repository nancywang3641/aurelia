// ----------------------------------------------------------------
// [檔案] os_cafe_kitchen.js
// 路徑：os_phone/os/os_cafe_kitchen.js
// 職責：🍳 書咖後廚（11-12 夜重做，取代原本那頁研發台）。
//   書咖「研發」頁按「進後廚」→ 開一個全螢幕的後廚窗口：鐵桌＋背景，十個檯子（漢堡、咖啡、手搖杯、便當、披薩、蛋糕、麵包、餅乾；餅乾檯的畫法和手勢在 os_cafe_cookie.js）。
//   整盤用程式照 45 度俯視現畫（canvas），不貼圖；什麼料都能放到任何一檯（料盤上面那排可以切到別檯的料）。
//   按「完成」＝試做一份：扣料錢（同一盤試過不再扣）→ 三位試吃員照規則講味道、口感、賣相（不花 AI 錢、同一盤永遠同一個結果）
//   → 靈感之作／優良可以上架。披薩要先買烤箱，「送進烤箱」烤到綠色那段拿出來；麵包跟披薩同一台烤箱（麵團是高度圖現算的，在 _engine 的「麵包」那段）。
//   做好的那一盤存成一張去背圖＝菜單封面（app_data book_cafe 的 dimg_<菜單id>；不塞進 menu，菜單一天被讀很多次）；之後端盤子也用這張（dishImg）。
//   「請熟客試吃」叫一次模型（task 'cafe_line'），只寫感想和取名、不改等級。
//   錢、菜單、後廚資料的寫入一律走 OS_CAFE._b.locked（跟結算同一條排隊）。要排在 os_cafe.js 後面。
//   畫盤子的引擎（_engine）原本是 tmp/kitchen_lab/v2.html 的小樣，一筆一筆調過
//   （奶油連續一條、裡面下深上亮、疊層鎖在按下去那層；醬只有整灘外圈；料立著跟盤子同一個角度；起司融成一灘、焦斑＝顏色分層＋雜訊），搬進來沒改畫法。
//   手上那樣料的工具列（_engine 的 toolbar）：蛋糕的花嘴、醬料粗細、撒料的範圍和疏密、配料大小，只影響下一筆；蛋糕的兩層內餡在 layersUI、麵團的起始形狀在 formsUI。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const K_KIT = 'kitchen';   // {equip:{oven:ts}, tried:{key:tier}, tries, shelved}
    const TRIED_MAX = 300;
    // 🖼 後廚背景、烤箱（阿洛畫的；素材庫 sound-files 鎖 commit，走 GitHub raw——jsDelivr 會因整包太大回 403）
    const ASSET = 'https://raw.githubusercontent.com/nancywang3641/sound-files/4ea6bc3084e64588134473d6ecfa129a633a9a83/cafe_backkitchen/';
    const ART = { bg: ASSET + 'kitchen_bg.webp', open: ASSET + 'oven_open.webp', closed: ASSET + 'oven_closed.webp' };
    const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

    // ── 🍽 檯子 ── frame＝這一檯本身的錢（麵包、餅皮、杯子…）
    const ironCuts=['steak','porkChop','grillThigh','lambChop','salmonCut','brat','chicken','karaage','wing','terichk'];
// 後廚音效（六段 mp3，按第一下才抓）；靜音記在這台裝置
    const SFX = 'https://raw.githubusercontent.com/nancywang3641/sound-files/b9715793d487efc4ba3da59e39f17d334347a8a8/cafe_backkitchen/sfx/', MUTE_KEY = 'aurelia_cafe_kitchen_mute';
    const STATIONS = [
        { k: 'burger', name: '漢堡', noun: '堡', icon: 'fa-burger', frame: 4 },{k:'iron',name:'鐵板餐',noun:'鐵板餐',icon:'fa-utensils',frame:3},
        {k:'ramen',name:'拉麵',noun:'拉麵',icon:'fa-bowl-food',frame:3},
        { k: 'coffee', name: '咖啡', noun: '咖啡', icon: 'fa-mug-hot', frame: 1, drink: true },
        { k: 'cup', name: '手搖杯', noun: '', icon: 'fa-glass-water', frame: 1, drink: true },
        { k: 'bento', name: '便當', noun: '便當', icon: 'fa-bowl-rice', frame: 2 },
        { k: 'pizza', name: '披薩', noun: '披薩', icon: 'fa-pizza-slice', frame: 6, equip: 'oven' },
        { k: 'cake', name: '蛋糕', noun: '蛋糕', icon: 'fa-cake-candles', frame: 5 },
        { k: 'bread', name: '麵包', noun: '麵包', icon: 'fa-bread-slice', frame: 3, equip: 'oven' },
        { k: 'cookie', name: '餅乾', noun: '餅乾', icon: 'fa-cookie', frame: 3, equip: 'oven' },
    ];
    const ST_BY = {}; STATIONS.forEach(s => { ST_BY[s.k] = s; });
    const EQUIP = { oven: { name: '烤箱', icon: 'fa-fire-burner', price: 1500, note: '買了就能做披薩、麵包、餅乾' } };

    // ── 👅 料：[味道, 一份幾塊, 取名用的短名] ──
    const TASTE = {
        ck_icing: ['甜', 1, ''], wing:['酥脆',4,'炸雞翅'],
        tonkotsu:['鹹香',5,'豚骨'],misoR:['鹹香',4,'味噌'],shoyu:['鹹香',3,'醬油'],paitan:['綿密',5,'雞白湯'],spicyR:['辛暖',5,'麻辣'],tomatoR:['果酸',4,'番茄'],
        thinR:['綿密',2,'細麵'],waveR:['綿密',3,'捲麵'],wideR:['綿密',3,'寬麵'],chashu:['鹹香',5,'叉燒'],ajitama:['綿密',3,'溏心蛋'],nori:['鹹香',1,'海苔'],naruto:['鹹香',2,'鳴門卷'],scallion:['清爽',1,'蔥花'],sproutsR:['清爽',2,'豆芽'],menma:['鹹香',2,'筍乾'],oilR:['辛暖',1,'辣油'],sesameR:['鹹香',1,'芝麻'],
        redsauce: ['果酸', 3, '番茄'], whitesauce: ['綿密', 3, '白醬'], pesto: ['清爽', 3, '青醬'], mozz: ['綿密', 3, '起司'], salami: ['鹹香', 4, '臘腸'],
        mushroom: ['鹹香', 3, '蘑菇'], pepper: ['清爽', 2, '青椒'], basil: ['清爽', 2, '羅勒'], honey: ['甜', 2, '蜂蜜'],
        cream: ['綿密', 3, '奶油'], custard: ['甜', 3, '卡士達'], matcha: ['茶香', 4, '抹茶'], choco: ['苦韻', 3, '巧克力'], straw: ['果酸', 4, '草莓'],
        blueberry: ['果酸', 3, '藍莓'], mintleaf: ['沁涼', 2, '薄荷'], sprinkle: ['甜', 2, '彩糖'], nuts: ['酥脆', 3, '堅果'],
        chococream: ['苦韻', 4, '巧克力'], pinkcream: ['果酸', 4, '草莓'], chips: ['甜', 2, '巧克力豆'], sugar: ['甜', 1, '糖粉'],
        // 蛋糕體（原味胚、鮮奶油草莓餡、鮮奶油抹面算在蛋糕胚的錢裡）
        sp_vanilla: ['甜', 0, ''], sp_choco: ['苦韻', 2, '巧克力'], sp_matcha: ['茶香', 2, '抹茶'], sp_redvelvet: ['甜', 2, '紅絲絨'], sp_chip: ['甜', 2, '巧克力豆'], sp_earlgrey: ['茶香', 2, '伯爵'],
        fi_straw: ['果酸', 0, '草莓'], fi_blue: ['果酸', 1, '藍莓'], fi_custard: ['甜', 1, '卡士達'], fi_ganache: ['苦韻', 2, '巧克力'], fi_redbean: ['茶香', 2, '紅豆'], fi_taro: ['綿密', 2, '芋泥'],
        co_white: ['綿密', 0, ''], co_choco: ['苦韻', 2, '巧克力'], co_matcha: ['茶香', 2, '抹茶'], co_pink: ['果酸', 2, '草莓'], co_custard: ['甜', 1, '卡士達'],
        rice: ['綿密', 2, '白飯'], friedrice: ['鹹香', 3, '炒飯'], grainrice: ['清爽', 3, '雜糧'], karaage: ['酥脆', 4, '炸雞'], terichk: ['鹹香', 5, '照燒雞'],
        salmon: ['鹹香', 5, '鮭魚'], tamago: ['甜', 3, '玉子'], greens: ['清爽', 2, '青菜'], cucumber: ['清爽', 2, '黃瓜'], kimchi: ['辛暖', 2, '泡菜'],
        braisedegg: ['鹹香', 2, '滷蛋'], fruitcut: ['果酸', 3, '水果'],
        pearl: ['綿密', 2, '珍珠'], cpearl: ['甜', 2, '彩珠'], pudding: ['甜', 3, '布丁'], grass: ['苦韻', 2, '仙草'], coco: ['清爽', 2, '椰果'], ice: ['沁涼', 1, '冰'],
        tea: ['茶香', 3, '紅茶'], green: ['茶香', 3, '綠茶'], milk: ['綿密', 2, '奶'], berry: ['果酸', 3, '莓果'], soda: ['清爽', 2, '氣泡'],
        foam: ['綿密', 2, '奶蓋'], ccream: ['綿密', 3, '奶油'], scoop: ['甜', 4, '冰淇淋'],
        espresso: ['苦韻', 3, '咖啡'], water: [null, 0, ''], steam: ['綿密', 2, '奶泡'], kmilk: ['綿密', 2, '拿鐵'], pick: [null, 0, ''], cocoa: ['苦韻', 1, '可可'], cinnamon: ['辛暖', 1, '肉桂'],
        pepN:['鹹香',5,'黑胡椒麵'],mushN:['鹹香',5,'蘑菇麵'],noodles:['綿密',3,'油麵'],blackpep:['鹹香',2,'黑胡椒'],shroom:['鹹香',2,'蘑菇'],broc:['清爽',2,'花椰菜'],cornside:['清爽',2,'玉米'],steak:['鹹香',8,'牛排'],porkChop:['鹹香',6,'豬排'],grillThigh:['鹹香',6,'雞腿排'],lambChop:['鹹香',9,'羊排'],salmonCut:['鹹香',9,'鮭魚排'],brat:['鹹香',5,'德式香腸'],fries:['酥脆',3,'薯條'],beef: ['鹹香', 6, '牛肉'], chicken: ['酥脆', 6, '炸雞'], cheese: ['綿密', 3, '起司'], egg: ['綿密', 3, '蛋'], bacon: ['鹹香', 4, '培根'], lettuce: ['清爽', 2, '生菜'],
        tomato: ['果酸', 2, '番茄'], onion: ['酥脆', 2, '洋蔥'], pickle: ['果酸', 2, '酸瓜'], teri: ['甜', 2, '照燒'], hot: ['辛暖', 2, '辣味'], mustard: ['甜', 2, '芥末'], bunT: [null, 0, ''],
        // 餅乾檯：麵團兩片算一份、糖霜每種顏色照畫了多長算
        ck_dough: ['酥脆', 2, ''], ic_choco: ['苦韻', 1, '巧克力'], ic_milk: ['綿密', 1, '牛奶'], ic_straw: ['果酸', 1, '草莓'], ic_rasp: ['果酸', 1, '覆盆莓'], ic_lemon: ['果酸', 1, '檸檬'], ic_matcha: ['茶香', 1, '抹茶'], ic_blue: ['果酸', 1, '藍莓'], ic_taro: ['綿密', 1, '芋泥'],
        // 後院送來的（自家的不花錢）
        stardew: ['綿密', 0, '星露豆'], sunroot: ['甜', 0, '曦根'], moonleaf: ['清爽', 0, '月葉菜'], emberpepper: ['辛暖', 0, '燼火椒'], cloudberry: ['果酸', 0, '雲莓'],
        frostbell: ['沁涼', 0, '霜鈴瓜'], nightstar: ['鹹香', 0, '夜星茄'], honeycorn: ['甜', 0, '蜜光玉米'], dawnberry: ['果酸', 0, '晨露莓'], silverwheat: ['酥脆', 0, '銀穗麥'],
        // 麵包檯（麵粉一團算一份、加料一匙算一份、外面撒的 40 粒算一份；手和工具不算錢）
        bf_bread: [null, 2, ''], bf_cake: [null, 2, ''], bf_whole: ['清爽', 2, '全麥'], bf_rye: ['苦韻', 3, '黑麥'], bf_rice: ['綿密', 3, '米'], bf_silver: ['酥脆', 0, '銀穗麥'],
        b_water: [null, 0, ''], b_milk: ['綿密', 1, '牛奶'], b_egg: ['綿密', 1, ''], b_butter: ['綿密', 1, '奶油'], b_sugar: ['甜', 1, ''], b_yeast: [null, 1, ''],
        b_knead: [null, 0, ''], b_pinch: [null, 0, ''], b_knife: [null, 0, ''], b_round: [null, 0, ''], b_long: [null, 0, ''],
        bfi_redbean: ['甜', 3, '紅豆'], bfi_custard: ['甜', 3, '卡士達'], bfi_choco: ['苦韻', 3, '巧克力'], bfi_taro: ['綿密', 3, '芋泥'], bfi_cheese: ['鹹香', 3, '起司'], bfi_floss: ['鹹香', 3, '肉鬆'], bfi_streusel: ['甜', 2, '奶酥'],
        bt_wash: [null, 1, ''], bt_sesame: ['酥脆', 1, '芝麻'], bt_bsesame: ['酥脆', 1, '黑芝麻'], bt_oat: ['酥脆', 1, '燕麥'], bt_almond: ['酥脆', 2, '杏仁'], bt_pearl: ['甜', 1, '珍珠糖'], bt_cheese: ['鹹香', 2, '起司'],
    };
    const MAIN = new Set([...ironCuts,'beef', 'chicken', 'egg', 'karaage', 'terichk', 'salmon', 'braisedegg', 'salami', 'tamago', 'bacon']);   // 能當主角的
    const DESSERT = new Set(['cream', 'custard', 'matcha', 'choco', 'sprinkle', 'ccream', 'scoop', 'pudding', 'cpearl', 'straw', 'blueberry', 'chococream', 'pinkcream', 'chips', 'sugar', 'bfi_redbean', 'bfi_custard', 'bfi_choco', 'bfi_taro', 'bfi_streusel', 'bt_pearl', 'ic_choco', 'ic_milk', 'ic_straw', 'ic_rasp', 'ic_lemon', 'ic_matcha', 'ic_blue', 'ic_taro', 'ck_icing']);   // 甜點才有的
    // 🔥 進烤箱會怎樣：每樣料算一類（11-13：例如起司進烤箱會融化、可可粉形狀會消失）
    //   起司融成一灘、奶油冰淇淋塌成一灘、冰塊化成水、粉糊開變深、葉子縮小變深、水果變深滲汁、肉和飯和麵包烤上色；焦黃一律用起司那套雜訊遮罩
    const BAKE = {};
    [['cheese', 'mozz cheese'], ['cream', 'cream custard matcha chococream pinkcream ccream foam scoop'], ['ice', 'ice'], ['dust', 'cocoa cinnamon sugar'],
        ['leaf', 'lettuce greens mintleaf basil moonleaf'], ['fruit', 'straw blueberry tomato fruitcut pickle cucumber kimchi cloudberry dawnberry frostbell emberpepper nightstar'],
        ['meat', 'steak porkChop grillThigh lambChop salmonCut brat beef bacon chicken karaage wing terichk salmon salami braisedegg'], ['rice', 'rice friedrice grainrice'], ['bun', 'bunB bunT']]
        .forEach(([m, ids]) => ids.split(' ').forEach(id => { BAKE[id] = m; }));
    const bakeOf = (id) => BAKE[id] || 'other';
    // 🌾 後院送料（11-13 定案）：書咖倉庫在 app_data book_cafe 的 pantry（{items:{id:{n,g}}}，g＝其中上等的有幾個），後院出貨箱旁邊「送去書咖」送進來（OS_CAFE.receiveFromFarm）。
    //   後院那十種作物只能從倉庫拿；牛奶、雞蛋、蜂蜜廚房本來就買得到，倉庫有就先用自家的（那幾份不花錢）。一瓶牛奶、一罐蜂蜜夠 3 份，其他一樣一份。
    const CROPS = new Set(['stardew', 'sunroot', 'moonleaf', 'emberpepper', 'cloudberry', 'frostbell', 'nightstar', 'honeycorn', 'dawnberry', 'silverwheat']);
    const FARM_NAME = { stardew: '星露豆', sunroot: '曦根', moonleaf: '月葉菜', emberpepper: '燼火椒', cloudberry: '雲莓', frostbell: '霜鈴瓜', nightstar: '夜星茄', honeycorn: '蜜光玉米', dawnberry: '晨露莓', silverwheat: '銀穗麥', egg: '雞蛋', milk: '牛奶', honey: '蜂蜜' };
    const KG = { milk: 'milk', kmilk: 'milk', steam: 'milk', foam: 'milk', egg: 'egg', tamago: 'egg', braisedegg: 'egg', honey: 'honey', b_milk: 'milk', b_egg: 'egg', bf_silver: 'silverwheat' };   // 麵包檯的牛奶、蛋、銀穗麥粉也從倉庫拿   // 廚房的料 → 後院的哪一樣
    const PER_UNIT = { milk: 3, honey: 3 };
    const gardenOf = (kid) => KG[kid] || (CROPS.has(kid) ? kid : null);
    const CONFLICT = [['沁涼', '辛暖'], ['茶香', '辛暖'], ['花香', '鹹香'], ['沁涼', '鹹香']];
    const HARMONY = [['苦韻', '甜'], ['茶香', '花香'], ['清爽', '果酸'], ['苦韻', '辛暖'], ['綿密', '酥脆'], ['鹹香', '清爽'], ['鹹香', '甜'],
        ['甜', '果酸'], ['綿密', '甜'], ['茶香', '綿密'], ['鹹香', '酥脆'], ['果酸', '鹹香'], ['綿密', '果酸'], ['苦韻', '綿密']];
    const TASTE_WORD = { 鹹香: '鹹香', 辛暖: '微辣', 甜: '甜甜的', 果酸: '酸酸甜甜', 苦韻: '微苦', 茶香: '茶香', 花香: '花香', 綿密: '綿密', 清爽: '清爽', 酥脆: '酥脆', 沁涼: '涼涼的' };
    const FOOD_PRICES = { S: 68, A: 45 };

    function _C() { return win.OS_CAFE || window.OS_CAFE || null; }
    function _B() { const c = _C(); return c && c._b; }
    function _K() { return win.OS_CAFE_COOKIE || window.OS_CAFE_COOKIE; }   // 餅乾檯
    function _A() { return win.AUI || window.AUI || null; }
    const _esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    function _hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0; return h; }
    // 🍞 麵包檯的雜訊（坑疤、上色深淺、乾裂、麩皮點點）：400×300 格，第一次用才算、整個頁面共用一份
    const _brHsh = (i, j) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const _brVn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), a = _brHsh(i, j), b = _brHsh(i + 1, j), c = _brHsh(i, j + 1), d = _brHsh(i + 1, j + 1), t = a + (b - a) * sx; return t + (c + (d - c) * sx - t) * sy; };
    let _brN = null;
    function _brNoise() {
        if (_brN) return _brN;
        const n = 400 * 300, NZ1 = new Float32Array(n), NZ2 = new Float32Array(n), SPK = new Float32Array(n);
        for (let j = 0; j < 300; j++) for (let i = 0; i < 400; i++) { const k = j * 400 + i; NZ1[k] = _brVn(i * .06, j * .06) * .6 + _brVn(i * .17, j * .17) * .4; NZ2[k] = _brVn(i * .045 + 40, j * .045 + 40); SPK[k] = _brHsh(i + 999, j + 77); }
        return (_brN = { NZ1, NZ2, SPK });
    }

    // ================================================================
    // 🎨 引擎：一個後廚窗口一份（root＝窗口；api＝外面接錢和試吃的那幾支）。
    //   以下到 _engine 結束都是小樣 v2 原樣搬進來的畫法，只改了：找元素改成在 root 裡找、關窗就停（rAF、計時器）、完成交給外面。
    // ================================================================
    function _engine(root, opts, api) {
        const doc = root.ownerDocument;
        const _ivs = new Set();   // 窗口關掉（root 不在畫面上）就自己停的計時器
        const setInterval = (f, ms) => { const id = win.setInterval(() => { if (!root.isConnected) { win.clearInterval(id); _ivs.delete(id); return; } f(); }, ms); _ivs.add(id); return id; };
        const clearInterval = (id) => { win.clearInterval(id); _ivs.delete(id); };
        // 後廚小樣 v2：整盤都是程式照「45 度俯視」現畫的（不貼圖鑑），所以做好的那一盤能直接存成一張去背圖＝封面＋端盤子的物件。
        const W = 400, H = 300, K = 0.62;          // K＝圓從 45 度看被壓成的比例（平躺的東西用它，立起來的東西不壓）
        const mix = (a, b, t) => { const p = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); return 'rgb(' + [0, 1, 2].map(i => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t)).join(',') + ')'; };
        const SOFT = true;   // 奶油自己裡面的漸層（下緣深、往上變亮）
        const LV = 8;                               // 奶油每疊一層往上抬幾 px
        const $ = (id) => root.querySelector('[data-ok="' + id + '"]');
        const ST = {
          pizza: { tray: [
              { id: 'redsauce', name: '紅醬', kind: 'sauce', col: '#c8372d', rim: '#9e241d', hi: '#e2594c', w: 30 },
              { id: 'whitesauce', name: '白醬', kind: 'sauce', col: '#f3ead6', rim: '#d9cbab', hi: '#fffaf0', w: 30 },
              { id: 'pesto', name: '青醬', kind: 'sauce', col: '#5f8f3a', rim: '#43702a', hi: '#84b257', w: 30 },
              { id: 'mozz', name: '起司絲', kind: 'scatter' }, { id: 'salami', name: '臘腸', kind: 'piece', r: 15 }, { id: 'mushroom', name: '蘑菇', kind: 'piece', r: 13 },
              { id: 'pepper', name: '青椒', kind: 'piece', r: 13 }, { id: 'basil', name: '羅勒', kind: 'piece', r: 12 },
              { id: 'honey', name: '蜂蜜', kind: 'sauce', col: '#e8b23a', rim: '#c48a1c', hi: '#f8d877', w: 8 } ],
            hint: '醬：手指在餅皮上抹，停著不動會積成一灘。起司：邊拖邊撒。其他料：點一下放一塊。' },
          cake: { tray: [
              { id: 'cream', name: '鮮奶油', kind: 'pipe', col: '#fffdf8', shade: '#d9c6a4', hi: '#ffffff', w: 17 },
              { id: 'custard', name: '卡士達', kind: 'pipe', col: '#f7dc7e', shade: '#ddb84e', hi: '#fdeeb0', w: 17 },
              { id: 'matcha', name: '抹茶奶油', kind: 'pipe', col: '#a9c977', shade: '#84a655', hi: '#c6dea0', w: 17 },
              { id: 'chococream', name: '巧克力奶油', kind: 'pipe', col: '#7a4a2c', shade: '#57321e', hi: '#a3704e', w: 17 },
              { id: 'pinkcream', name: '草莓奶油', kind: 'pipe', col: '#f8bccb', shade: '#df92a6', hi: '#fdd9e2', w: 17 },
              { id: 'choco', name: '巧克力醬', kind: 'sauce', col: '#5a3220', rim: '#3d2014', hi: '#8a573c', w: 9 },
              { id: 'straw', name: '草莓', kind: 'piece', r: 15 }, { id: 'blueberry', name: '藍莓', kind: 'piece', r: 9 },
              { id: 'mintleaf', name: '薄荷', kind: 'piece', r: 12 }, { id: 'sprinkle', name: '彩色顆粒', kind: 'scatter' }, { id: 'nuts', name: '堅果', kind: 'scatter' },
              { id: 'chips', name: '巧克力豆', kind: 'scatter' }, { id: 'sugar', name: '糖粉', kind: 'scatter' } ],
            hint: '先挑花嘴再擠奶油，其他料點一下放一顆。要換內餡就點「內餡」那一格，胚和外層在下面「蛋糕體」換。' },
          // 蛋糕本身（11-13：蛋糕胚要能分口味、配內餡）：點一下就換，不用放到盤子上
          cakebody: { tray: [
              { id: 'sp_vanilla', name: '原味', kind: 'body', part: 'sponge', c: '#f0cf8c', crust: '#d9a85e', crumb: 'rgba(190,140,70,.35)' },
              { id: 'sp_choco', name: '巧克力', kind: 'body', part: 'sponge', c: '#7a4a2c', crust: '#55301b', crumb: 'rgba(40,20,8,.4)' },
              { id: 'sp_matcha', name: '抹茶', kind: 'body', part: 'sponge', c: '#b5c97a', crust: '#8fa356', crumb: 'rgba(80,100,35,.35)' },
              { id: 'sp_redvelvet', name: '紅絲絨', kind: 'body', part: 'sponge', c: '#b8343f', crust: '#8a2230', crumb: 'rgba(80,12,18,.35)' },
              { id: 'sp_chip', name: '巧克力豆', kind: 'body', part: 'sponge', c: '#f0cf8c', crust: '#d9a85e', crumb: 'rgba(190,140,70,.35)', chip: true },
              { id: 'sp_earlgrey', name: '伯爵茶', kind: 'body', part: 'sponge', c: '#d8b98c', crust: '#b8915e', crumb: 'rgba(70,50,35,.55)' },
              { id: 'fi_straw', name: '鮮奶油草莓', kind: 'body', part: 'fill', c: '#fffaf0', fruit: 'straw' },
              { id: 'fi_blue', name: '鮮奶油藍莓', kind: 'body', part: 'fill', c: '#fffaf0', fruit: 'blue' },
              { id: 'fi_custard', name: '卡士達', kind: 'body', part: 'fill', c: '#f7dc7e' },
              { id: 'fi_ganache', name: '巧克力甘納許', kind: 'body', part: 'fill', c: '#4a2a1a', gloss: true },
              { id: 'fi_redbean', name: '抹茶紅豆', kind: 'body', part: 'fill', c: '#c6dea0', fruit: 'bean' },
              { id: 'fi_taro', name: '芋泥', kind: 'body', part: 'fill', c: '#c9a8d8' },
              { id: 'co_white', name: '鮮奶油', kind: 'body', part: 'coat', top: '#fbeccd', side: '#eadbbd', edge: '#fff8e8' },
              { id: 'co_choco', name: '巧克力', kind: 'body', part: 'coat', top: '#6b4028', side: '#55321e', edge: '#8a5a3c' },
              { id: 'co_matcha', name: '抹茶', kind: 'body', part: 'coat', top: '#bcd48c', side: '#a2bc70', edge: '#d6e8b4' },
              { id: 'co_pink', name: '草莓', kind: 'body', part: 'coat', top: '#f7c6cf', side: '#e9a9b6', edge: '#fde2e7' },
              { id: 'co_custard', name: '卡士達', kind: 'body', part: 'coat', top: '#f9e3a0', side: '#e9cc7c', edge: '#fdf0c8' } ],
            hint: '' },
          // 後院送來的（11-13 定案「後院送料」）：倉庫裡有才拿得到；牛奶、雞蛋、蜂蜜跟別檯是同一樣，倉庫有就先用自家的
          garden: { tray: [
              { id: 'stardew', name: '星露豆', kind: 'scatter', farm: true }, { id: 'sunroot', name: '曦根', kind: 'piece', r: 11, farm: true },
              { id: 'moonleaf', name: '月葉菜', kind: 'piece', r: 13, farm: true }, { id: 'emberpepper', name: '燼火椒', kind: 'piece', r: 12, farm: true },
              { id: 'cloudberry', name: '雲莓', kind: 'piece', r: 10, farm: true }, { id: 'frostbell', name: '霜鈴瓜', kind: 'piece', r: 10, farm: true },
              { id: 'nightstar', name: '夜星茄', kind: 'piece', r: 13, farm: true }, { id: 'honeycorn', name: '蜜光玉米', kind: 'scatter', farm: true },
              { id: 'dawnberry', name: '晨露莓', kind: 'piece', r: 10, farm: true }, { id: 'silverwheat', name: '銀穗麥', kind: 'piece', r: 12, farm: true } ],
            hint: '' },
          bento: { tray: [
              { id: 'rice', name: '白飯', kind: 'sauce', grain: true, col: '#f1ebdb', rim: '#cfc5ac', hi: '#ffffff', w: 34, bits: ['#ffffff', '#ffffff', '#fbf7ec'] },
              { id: 'friedrice', name: '炒飯', kind: 'sauce', grain: true, col: '#e6c574', rim: '#b8923f', hi: '#f3dc9a', w: 34, bits: ['#f3dc9a', '#d9a94e', '#e8873a', '#6fae4c', '#f8e88a'] },
              { id: 'grainrice', name: '雜糧飯', kind: 'sauce', grain: true, col: '#cdb391', rim: '#9a7d58', hi: '#e6d3b6', w: 34, bits: ['#e6d3b6', '#b08f66', '#6b4a5e', '#8a6a44'] },
              { id: 'karaage', name: '炸雞塊', kind: 'piece', r: 15 }, { id: 'terichk', name: '照燒雞腿', kind: 'piece', r: 27 }, { id: 'salmon', name: '煎鮭魚', kind: 'piece', r: 20 },
              { id: 'tamago', name: '玉子燒', kind: 'piece', r: 14 }, { id: 'greens', name: '燙青菜', kind: 'piece', r: 15 }, { id: 'cucumber', name: '小黃瓜', kind: 'piece', r: 11 },
              { id: 'kimchi', name: '泡菜', kind: 'piece', r: 13 }, { id: 'braisedegg', name: '滷蛋', kind: 'piece', r: 13 }, { id: 'fruitcut', name: '水果', kind: 'piece', r: 8 } ],
            hint: '飯：手指在格子裡推開，停著會堆多一點。配菜：點一下放一份，拿著同一道菜就能拖動放好的。' },
          cup: { tray: [
              { id: 'pearl', name: '珍珠', kind: 'ctop' }, { id: 'cpearl', name: '彩色珍珠', kind: 'ctop' }, { id: 'pudding', name: '布丁', kind: 'ctop' }, { id: 'grass', name: '仙草', kind: 'ctop' }, { id: 'coco', name: '椰果', kind: 'ctop' },
              { id: 'ice', name: '冰塊', kind: 'cice' },
              { id: 'tea', name: '紅茶', kind: 'cliq' }, { id: 'green', name: '綠茶', kind: 'cliq' }, { id: 'milk', name: '牛奶', kind: 'cliq' }, { id: 'berry', name: '草莓醬', kind: 'cliq' }, { id: 'soda', name: '汽水', kind: 'cliq' },
              { id: 'foam', name: '奶蓋', kind: 'ccap' }, { id: 'ccream', cap: 'cream', name: '鮮奶油', kind: 'ccap' }, { id: 'scoop', name: '冰淇淋', kind: 'ccap' } ],
            hint: '料：點杯子就掉進去、沉到杯底。茶和奶：按住一直倒，顏色會混在一起。「搖一搖」：按住杯子左右拖。' },
          coffee: { tray: [
              { id: 'espresso', name: '萃取', kind: 'kf' }, { id: 'water', name: '熱水', kind: 'kf' }, { id: 'steam', name: '打奶泡', kind: 'kf' }, { id: 'kmilk', k: 'milk', name: '倒奶泡', kind: 'kf' },
              { id: 'pick', name: '拉花針', kind: 'kf' }, { id: 'cocoa', name: '可可粉', kind: 'kf' }, { id: 'cinnamon', name: '肉桂粉', kind: 'kf' } ],
            hint: '萃取、打奶泡：按住，看下面那條，停在綠色那段剛好。倒奶泡：手指在杯面上邊倒邊畫。拉花針：在白色上劃一下拉出尖角。' },
          ramen:{tray:[],hint:'選一種湯底，接著煮麵。'},
          iron:{tray:[],hint:'熱食請先到備料檯做好，再拿到這裡擺盤。'}, burger: { tray: [
              { id: 'beef', name: '牛肉', kind: 'bg' }, { id: 'chicken', name: '炸雞排', kind: 'bg' }, { id: 'cheese', name: '起司', kind: 'bg' }, { id: 'egg', name: '太陽蛋', kind: 'bg' }, { id: 'bacon', name: '培根', kind: 'bg' },
              { id: 'lettuce', name: '生菜', kind: 'bg' }, { id: 'tomato', name: '番茄', kind: 'bg' }, { id: 'onion', name: '洋蔥', kind: 'bg' }, { id: 'pickle', name: '酸黃瓜', kind: 'bg' },
              { id: 'teri', name: '照燒醬', kind: 'bg' }, { id: 'hot', name: '辣醬', kind: 'bg' }, { id: 'mustard', name: '芥末', kind: 'bg' }, { id: 'bunT', name: '蓋上麵包', kind: 'bg' } ],
            hint: '點一樣料再點漢堡：料掉下來疊上去，點偏一點就疊歪一點。醬：在最上面那層用手指擠。備好的熱食會放在料盤前面。最後蓋上麵包。' },
          // 麵包（11-13 加的）：麵粉、加料、揉圓、搓長點一下就生效；揉／捏／刀片、餡、外面撒的拿在手上到麵團上動
          bread: { tray: [
              { id: 'bf_bread', name: '高筋麵粉', kind: 'bflour', grp: '麵粉', dough: '#f2e4c4', crust: '#b8702a', hard: .5, ideal: 5, rise: 1 },
              { id: 'bf_cake', name: '低筋麵粉', kind: 'bflour', grp: '麵粉', dough: '#f8efdb', crust: '#cf9444', hard: .1, ideal: 4, rise: .75 },
              { id: 'bf_whole', name: '全麥麵粉', kind: 'bflour', grp: '麵粉', dough: '#d9bd90', crust: '#8f5a2a', hard: .55, ideal: 5, rise: .8, speck: '#7d5530' },
              { id: 'bf_rye', name: '黑麥麵粉', kind: 'bflour', grp: '麵粉', dough: '#b39b7b', crust: '#6a4426', hard: .8, ideal: 5, rise: .6, speck: '#55402c' },
              { id: 'bf_rice', name: '米穀粉', kind: 'bflour', grp: '麵粉', dough: '#fbf6ec', crust: '#dcae62', hard: .3, ideal: 4, rise: .7 },
              { id: 'bf_silver', name: '銀穗麥粉', kind: 'bflour', grp: '麵粉', farm: true, dough: '#ebe9e6', crust: '#ab8a5c', hard: .45, ideal: 5, rise: .95, speck: '#8f9ab8' },
              { id: 'b_water', name: '水', kind: 'bmix', grp: '加料' }, { id: 'b_milk', name: '牛奶', kind: 'bmix', grp: '加料' }, { id: 'b_egg', name: '蛋', kind: 'bmix', grp: '加料' },
              { id: 'b_butter', name: '奶油', kind: 'bmix', grp: '加料' }, { id: 'b_sugar', name: '糖', kind: 'bmix', grp: '加料' }, { id: 'b_yeast', name: '酵母', kind: 'bmix', grp: '加料' },
              { id: 'b_knead', name: '揉', kind: 'btool', grp: '手' }, { id: 'b_pinch', name: '捏', kind: 'btool', grp: '手' }, { id: 'b_knife', name: '刀片', kind: 'btool', grp: '手' },
              { id: 'b_round', name: '揉圓', kind: 'bact', grp: '手' }, { id: 'b_long', name: '搓長', kind: 'bact', grp: '手' },
              { id: 'bfi_redbean', name: '紅豆', kind: 'bfill', grp: '內餡', c: '#6e2a26', rim: '#4a1a18' }, { id: 'bfi_custard', name: '卡士達', kind: 'bfill', grp: '內餡', c: '#f6d46a', rim: '#d9ae3c', gl: 1 },
              { id: 'bfi_choco', name: '巧克力', kind: 'bfill', grp: '內餡', c: '#4b2a1b', rim: '#2e180e', gl: 1 }, { id: 'bfi_taro', name: '芋泥', kind: 'bfill', grp: '內餡', c: '#bb9cd2', rim: '#9677b0' },
              { id: 'bfi_cheese', name: '起司', kind: 'bfill', grp: '內餡', c: '#f6dc6e', rim: '#dcb93e', gl: 1 }, { id: 'bfi_floss', name: '肉鬆', kind: 'bfill', grp: '內餡', c: '#c98d4f', rim: '#9c6532' },
              { id: 'bfi_streusel', name: '奶酥', kind: 'bfill', grp: '內餡', c: '#f0d595', rim: '#d2b06a' },
              { id: 'bt_wash', name: '刷蛋液', kind: 'bwash', grp: '外面' }, { id: 'bt_sesame', name: '白芝麻', kind: 'btop', grp: '外面' }, { id: 'bt_bsesame', name: '黑芝麻', kind: 'btop', grp: '外面' },
              { id: 'bt_oat', name: '燕麥', kind: 'btop', grp: '外面' }, { id: 'bt_almond', name: '杏仁片', kind: 'btop', grp: '外面' }, { id: 'bt_pearl', name: '珍珠糖', kind: 'btop', grp: '外面' },
              { id: 'bt_cheese', name: '起司絲', kind: 'btop', grp: '外面' } ],
            hint: '先點「水」或「牛奶」加進麵粉，拿「揉」在麵團上來回推；揉好選一個形狀（甜甜圈可以拖洞口調大小），再用「捏」拉邊，之後包餡、劃刀、撒料，再送進烤箱。' },
        };
        ST.cookie = { tray: _K().TRAY, hint: '' };   // 餅乾檯的料＝八色糖霜（os_cafe_cookie.js）
        let st = opts.st || 'burger', pick = null, S = null, dirty = true, area = null, COOK = null;
        const cv = $('cv'), cx = cv.getContext('2d');
        let DPR = 2;
        function fitRes() {   // 盤子在畫面上多寬 × 螢幕倍率，取 0.5 一階，最多 3 倍
          const r = cv.getBoundingClientRect(), k = Math.max(1, Math.min(3, Math.ceil((r.width || W * 2) / W * (win.devicePixelRatio || 1) * 2) / 2));
          if (k === DPR && cv.width === W * k) return;
          DPR = k; cv.width = W * DPR; cv.height = H * DPR; cx.setTransform(DPR, 0, 0, DPR, 0, 0); dirty = true;
        }
        fitRes();
        if (win.ResizeObserver) new win.ResizeObserver(fitRes).observe(cv);
        const ALLT = {}; Object.keys(ST).forEach(k => ST[k].tray.forEach(t => { t.from = k; ALLT[t.id] = t; }));
        const prepPieces={};
        let lunchDraft=null;   // 放到一半的便當：切去別檯、去備料都留著
        // 蓋在後廚窗上面的一層（備料檯、轉著看麵包）。不用 <dialog>：它會跑到所有提示條上面，Esc 也會跟外面搶
        const layerBoxes=[];
        function layerBox(cls,label){
          const back=doc.createElement('div'),el=doc.createElement('div');
          back.className='ock-over';back.hidden=true;el.className=cls;el.setAttribute('role','dialog');el.setAttribute('aria-label',label);back.append(el);root.append(back);
          Object.assign(el,{open:false,showModal(){el.open=true;back.hidden=false},close(){if(!el.open)return;el.open=false;back.hidden=true;if(el.onclose)el.onclose()}});
          layerBoxes.push(el);return el
        }
        function onEsc(e){const el=e.key==='Escape'&&layerBoxes.find(b=>b.open);if(el){e.preventDefault();e.stopPropagation();if(el.oncancel)el.oncancel();else el.close()}}
        doc.addEventListener('keydown',onEsc,true);
// 同一口鍋可以先炒菜、再加飯，原料依固定順序登記成品。
const yardCrops=['moonleaf','sunroot','emberpepper','frostbell','nightstar','honeycorn','stardew'];
const yardDishes=new Map();
const riceExtras=['bacon','egg',...yardCrops];
const cropShort={moonleaf:'月葉',sunroot:'曦根',emberpepper:'燼椒',frostbell:'霜瓜',nightstar:'星茄',honeycorn:'玉米',stardew:'星豆'};
const ricePart=k=>({friedrice:'白飯',bacon:'培根丁',egg:'雞蛋'})[k]||FARM_NAME[k];
const riceInPan=()=>!!pots[2]?.crops?.includes('friedrice');
function yardLabel(ids){
 const veg=yardCrops.filter(k=>ids.includes(k));
 if(ids.includes('friedrice')){
  const flavor=veg.length===1?cropShort[veg[0]]:veg.length?'一雙三四五六七'[veg.length-1]+'蔬':'';
  return (ids.includes('bacon')?'培根':'')+flavor+(ids.includes('egg')?'蛋':'')+'炒飯'
 }
 return veg.length===1?'清炒'+FARM_NAME[veg[0]]:veg.length===2?veg.map(k=>cropShort[k]).join('炒'):'一二三四五六七'[veg.length-1]+'色炒蔬'
}
function yardToWok(crop){
 hSelect(2);
 const o=pots[2],rice=crop==='friedrice';
 const foldPan=rice&&['egg','bacon'].includes(o?.id)&&o.p<=.82;
 if(o&&!o.crops&&!foldPan){hStatus('先把'+hotNames[o.id]+'起鍋，再來炒'+(rice?'飯。':'菜。'));return}
 const crops=foldPan?[o.id]:o?.crops||[];
 const i=crops.indexOf(crop);
 if(yardRaw(crop)&&!api.pantry()[crop]&&i<0){hStatus(FARM_NAME[crop]+'用完了。');return}
 if(i<0)crops.push(crop);else if(!rice)crops.splice(i,1);
 if(!crops.length){
  pots[2]=null;hStatus('菜都收回來了，選一樣重新下鍋。')
 }else{
  const p=o&&!foldPan?(i<0?o.p*(crops.length-1)/crops.length:o.p):0;
  pots[2]={id:'yardWok',crops,p,method:'stir'};
  if(i<0)fx.hit('pour',.58);
  if(rice)prepGroup('mixRice');
  const list=crops.length>5?yardLabel(crops):crops.map(ricePart).join('、');
  hStatus(list+(p===1?' ・ 點炒鍋起鍋。':' ・ 再點配料可取回，拖動拌炒。'))
 }
 hCounts()
}
function yardReady(crops){
 const rice=crops.includes('friedrice');
 const parts=['friedrice',...riceExtras].filter(k=>crops.includes(k)),id='wok_'+parts.join('_');
 if(!yardDishes.has(id)){
  const name=yardLabel(parts);
  const base=rice?{...ALLT.friedrice,bits:['#fff0b4','#f4d27d','#dba654'],scale:.44}:{kind:'piece',scale:.39,r:36};
  yardDishes.set(id,{...base,id,parts,name,prepared:true,from:'gardenWok'});
  byType[id]=rice?'starch':'veg';hotNames[id]=name;ixLabels[id]=name;irDims[id]=rice?[65,36]:[39,24];ironHot.push(id)
 }
 return id
}
function riceSpeck(a,k,x,y,size,angle,p){
 a.at(x,y,size,size,angle,()=>{
  if(k==='bacon'){
   a.rect(-6,-3.5,12,7,1.6,mix('#ed8b82','#b74428',p),'#923920',.75);
   a.rect(-5,-1.8,10,1.8,.8,'#ffcdab');a.rect(-4,1.5,7,.9,.4,'#f6966d')
  }else if(k==='egg'){
   a.circ(0,1,5,3.6,'#d4821b');a.circ(2,-1,4.5,3,'#ffe268');a.circ(-2,0,4,3,'#ffc82e');a.circ(-3,-1,2,.9,'#fff8aa')
  }else{
   const colors={moonleaf:['#2f5578','#79a6cf'],sunroot:['#bc551a','#ff9c31'],emberpepper:['#ad2c1a','#f5552f'],frostbell:['#4074aa','#b7e0ff'],nightstar:['#694887','#c1a9e8'],stardew:['#176d82','#52cadd'],honeycorn:['#df8e12','#ffda38']};
   const [edge,col]=colors[k];
   if(k==='moonleaf'){a.circ(0,0,6,3.3,edge);a.circ(-1,-.7,4.6,2.3,col);a.line(-4,0,3,0,'#deefff',.9)}
   else{a.rect(-4,-3.6,8,7.2,k==='stardew'?4:1.9,col,edge,1.2);a.circ(-1,-1,2,.9,'#ffffff99')}
  }
 })
}
function riceMixDraw(c,parts,x,y,s,p,pan){
 const a=hotArt(c),extras=parts.filter(k=>k!=='friedrice'),turn=pan?p*5:0;
 a.at(x,y,s*1.4,s*1.35,0,()=>{
  riceServing(c,'friedrice',p,turn,true);
  if(!extras.length)return;
  const count=16+extras.length*5;
  for(let j=0;j<count;j++){
   const i=j%extras.length,r=Math.sqrt((j+.7)/count),angle=j*2.4+turn*(1.6-r);
   const origin=i*6.28/extras.length+1.1,spread=pan?.32+.68*p:1;
   const u=57*(Math.cos(angle)*r*spread+Math.cos(origin)*(1-spread));
   const v=27*(Math.sin(angle)*r*spread+Math.sin(origin)*(1-spread))-4-Math.sin(turn*4)**2*rnd(j)*13;
   riceSpeck(a,extras[i],u,v,.78+rnd(j+12)*.38,angle*1.7,p)
  }
 })
}
function yardDraw(c,crops,x,y,s,progress=1,pan=false){
 if(crops.includes('friedrice'))return riceMixDraw(c,crops,x,y,s,progress,pan);
 const a=hotArt(c),tiny=k=>k==='honeycorn'||k==='stardew';
 const pieces=[],sweep=Math.sin(progress*Math.PI*6);
 crops.forEach((k,i)=>{
  let n=Math.ceil((tiny(k)?88:23)/crops.length);
  for(let j=0;j<n;j++){
   const seed=j*12.71+i*2.7+3,theta=2.4*j+6.28*i/crops.length+progress*(2.1+rnd(seed)*2.3);
   const d=Math.sqrt((j+.4)/n),hop=pan?Math.abs(sweep)*rnd(seed+7):0;
   const u=Math.cos(theta)*d*77+hop*12,v=Math.sin(theta)*d*34-hop*23;
   pieces.push({k,u,v,seed,tilt:(rnd(seed+1)-.5)*1.45+hop*.7})
  }
 });
 a.at(x,y,s,s,0,()=>{
  a.circ(0,9,86,37,'#33190a30');
  pieces.sort((b,d)=>b.v-d.v).forEach(({k,u,v,seed,tilt})=>{
   const size=tiny(k)?1.9:1.6-progress*.23;
   a.at(u,v,size,size,tilt,()=>{
    drawPiece(c,k,0,0,tool(k).r||6,seed);
    if(progress>.25&&!tiny(k)){
     a.circ(-3,-2,2.7,.8,'#fff4b3a6',null,0,-.3);
     if(rnd(seed+42)<progress*.7)a.circ(3,0,1.5,.8,'#93421280')
    }
   })
  })
 })
}
function yardRaw(id){return yardCrops.includes(id)}
function yardButton(){
 const b=$('prep');
 if(st!=='bento'||!b)return;
 const single=['garden','veg'].includes(traySrc)&&yardRaw(pick)&&api.pantry()[pick]>0;
 b.textContent=single?'下鍋炒':traySrc==='garden'?'炒後院菜':'備料檯';
 b.onclick=()=>{
  openHot();
  if(single||traySrc==='garden'){
   prepGroup('garden');hSelect(2);
   if(single&&!pots[2]?.crops?.includes(pick))yardToWok(pick)
  }
 }
}
        const tool=id=>yardDishes.get(id)||(st==='bento'||((st==='cake'||st==='pizza')&&(!ALLT[id]||id==='fries')))&&prepPieces[id]||ALLT[id];
const foodLabels={garden:'後院',cakebody:'蛋糕體',meat:'肉類',veg:'蔬菜',starch:'主食',eggDairy:'蛋奶',sauces:'醬料',sweets:'點心',fruit:'水果',drinks:'飲品',baking:'烘焙'};
const sauceIds=['teri','hot','mustard','redsauce','whitesauce','pesto','honey','choco','berry'];
const foodTypes={
 meat:'beef chicken bacon salami karaage wing terichk salmon steak porkChop grillThigh lambChop salmonCut brat bfi_floss',
 veg:'greens cucumber kimchi lettuce tomato onion pickle mushroom pepper basil mintleaf broc cornside moonleaf sunroot emberpepper frostbell nightstar honeycorn',
 starch:'rice grainrice friedrice pepN mushN bunT stardew silverwheat',
 eggDairy:'egg braisedegg tamago cheese mozz milk foam ccream cream bfi_cheese bt_cheese',
 sauces:sauceIds.join(' ')+' ic_choco ic_milk ic_straw ic_rasp ic_lemon ic_matcha ic_blue ic_taro',
 sweets:'pudding scoop pearl cpearl grass coco sprinkle nuts chips custard matcha chococream pinkcream bfi_redbean bfi_custard bfi_taro bfi_choco bfi_streusel fries',
 fruit:'fruitcut straw blueberry cloudberry dawnberry',
 drinks:'tea green soda ice espresso water cocoa cinnamon'
};
const byType=Object.fromEntries(Object.entries(foodTypes).flatMap(([g,ids])=>ids.split(' ').map(id=>[id,g])));
const foodType=id=>byType[id]||(id?.startsWith('fi_')?'cakebody':'baking');
let lastShelf,ironGroup='ready';
const plateLunch=['rice','grainrice','friedrice','karaage','terichk','tamago','greens','cucumber','kimchi','braisedegg','fruitcut'];
const staple=k=>noodle(k)||!!tool(k)?.grain;
function foodGroups(){
 const surface=['bento','pizza','cake'].includes(st);
 const ready=surface?cookedForTray():[];
 const groups={};
 if(ready.length)groups.ready=ready;
 groups[st]=ST[st].tray;
 if(st==='cake')groups.cakebody=ST.cakebody.tray;
 const items=Object.values(ALLT).filter(t=>t.id!=='wing'&&t.kind!=='body'&&!/^b(mix|flour|tool|act|wash)$/.test(t.kind)&&!['steam','pick','fries'].includes(t.id));
 for(const k of Object.keys(foodLabels)){
  if(k==='cakebody')continue;
  groups[k]=k==='garden'?ST.garden.tray.concat(['milk','egg','honey'].map(tool)):items.filter(t=>foodType(t.id)===k)
 }
 if(st==='burger')groups[st]=availableIds().map(tool).concat(groups[st].filter(t=>!(t.id in stock)));
 if(surface){
   for(const key of Object.keys(groups)){
    if(key==='ready'||key===st)continue;
    if(st==='bento')groups[key]=groups[key].filter(t=>!(t.id in stock));
    const extras=ready.filter(t=>foodType(t.id)===key);
    if(extras.length)groups[key]=extras.concat(groups[key].filter(t=>!extras.some(extra=>extra.id===t.id)))
   }
 }
 for(const k of Object.keys(groups)){
  if(st==='burger')groups[k]=groups[k].filter(t=>t.id in stock?available(t.id)>0:!hotNames[t.id]||batches.has(t.id)).map(t=>t.id in stock?{...t,name:readyLabel(t.id)}:t);
  if(fillingNow())groups[k]=groups[k].filter(insideOk);
  if(!groups[k].length)delete groups[k]
 }
 return groups
}
function groupBar(el,ids,current,change,ready=false){
 const keys=[...(ready?['ready']:[]),'all',...Object.keys(foodLabels).filter(k=>ids.some(id=>foodType(id)===k))];
 el.innerHTML=keys.map(k=>'<button type="button" data-food-group="'+k+'" class="'+(k===current?'on':'')+'" aria-pressed="'+(k===current)+'">'+(k==='ready'?'已備好':k==='all'?'全部':foodLabels[k])+'</button>').join('');
 el.onclick=e=>{const b=e.target.closest('[data-food-group]');if(b)change(b.dataset.foodGroup)}
}
        let traySrc = st;
        const rnd = (seed) => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
        const ease = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);

        // ── 盤面形狀（能放料的範圍）──
        const CK = { T: [46, 138], B: [334, 62], F: [316, 192], C: [356, 128], h: 56 };   // 三角蛋糕：尖端 T 朝左、後角 B、前角 F、外側弧的控制點 C、蛋糕高
        function mkArea() {
          const p = new Path2D();
          if (st === 'pizza') p.ellipse(200, 160, 146, 146 * K, 0, 0, 6.2832);
          else if (st === 'bento') p.rect(54, 96, 292, 100);
          else { p.moveTo(CK.T[0] + 10, CK.T[1]); p.lineTo(CK.B[0] - 4, CK.B[1] + 5); p.quadraticCurveTo(CK.C[0] - 8, CK.C[1], CK.F[0] - 5, CK.F[1] - 6); p.closePath(); }
          return p;
        }
        const inArea = (q) => { cx.lineWidth = 22; return cx.isPointInPath(area, q[0] * DPR, q[1] * DPR) || cx.isPointInStroke(area, q[0] * DPR, q[1] * DPR); };
        function fit(q) {   // 手指在盤面外：拉回最近的邊上（不擋、不斷筆）
          if (inArea(q)) return q; const m = st === 'pizza' ? [200, 160] : st === 'bento' ? [200, 146] : [(CK.T[0] + CK.B[0] + CK.F[0]) / 3, (CK.T[1] + CK.B[1] + CK.F[1]) / 3]; let lo = 0, hi = 1;
          for (let i = 0; i < 12; i++) { const k = (lo + hi) / 2; inArea([m[0] + (q[0] - m[0]) * k, m[1] + (q[1] - m[1]) * k]) ? lo = k : hi = k; }
          return [m[0] + (q[0] - m[0]) * lo, m[1] + (q[1] - m[1]) * lo];
        }
        function ground(q) {   // 點在疊高的奶油上：算回它底下那個位置，料才放得上去
          for (let k = 6; k >= 1; k--) { const y = q[1] + k * LV * .9; if (creamTop(q[0], y) + 1 >= k) return [q[0], y]; } return q;
        }

        // ── 畫盤子和底 ──
        function drawBase(c, baked) {
          if (st === 'pizza') {
            c.fillStyle = 'rgba(0,0,0,.16)'; c.beginPath(); c.ellipse(200, 180, 192, 192 * K * .98, 0, 0, 6.2832); c.fill();
            c.fillStyle = '#a8763f'; c.beginPath(); c.ellipse(200, 174, 190, 190 * K, 0, 0, 6.2832); c.fill();     // 木板側邊
            c.fillStyle = '#d6a56a'; c.beginPath(); c.ellipse(200, 168, 190, 190 * K, 0, 0, 6.2832); c.fill();     // 木板面
            c.save(); c.beginPath(); c.ellipse(200, 168, 188, 188 * K, 0, 0, 6.2832); c.clip(); c.strokeStyle = '#c99a60'; c.lineWidth = 1.2; for (let i = -4; i <= 4; i++) { c.beginPath(); c.moveTo(200 + i * 44, 40); c.quadraticCurveTo(206 + i * 47, 168, 200 + i * 44, 300); c.stroke(); } c.restore();
            const crust = baked === 'burnt' ? '#6b4423' : baked === 'good' ? '#c98232' : baked === 'raw' ? '#e8c68e' : '#e2b673';
            const crustS = baked === 'burnt' ? '#3f2512' : baked === 'good' ? '#9c5f1f' : '#c4925a';
            const dough = baked === 'burnt' ? '#a8834f' : baked === 'good' ? '#f0d08e' : '#f6e2b5';
            c.fillStyle = crustS; c.beginPath(); c.ellipse(200, 168, 162, 162 * K, 0, 0, 6.2832); c.fill();        // 餅皮厚度
            c.fillStyle = crust; c.beginPath(); c.ellipse(200, 160, 162, 162 * K, 0, 0, 6.2832); c.fill();
            if (baked === 'good' || baked === 'burnt') { c.save(); c.beginPath(); c.ellipse(200, 160, 162, 162 * K, 0, 0, 6.2832); c.clip(); for (let i = 0; i < 16; i++) { const a = rnd(i + 20) * 6.28; feather(c, 200 + Math.cos(a) * 156, 160 + Math.sin(a) * 156 * K, 12 + rnd(i + 40) * 16, baked === 'burnt' ? '35,18,6' : '140,78,22', baked === 'burnt' ? .7 : .4); } c.restore(); }
            c.fillStyle = dough; c.beginPath(); c.ellipse(200, 161, 148, 148 * K, 0, 0, 6.2832); c.fill();
            c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.ellipse(200, 160, 155, 155 * K, 0, 3.5, 4.6); c.stroke();
          } else if (st === 'bento') {
            const rr = (x, y, w, h, r, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill(); };
            rr(30, 86, 340, 168, 22, 'rgba(0,0,0,.16)');
            rr(34, 78, 332, 166, 20, '#a5673a');       // 盒子前面那道牆
            rr(34, 68, 332, 152, 20, '#d9a26a');       // 盒緣
            rr(46, 80, 308, 128, 12, '#b57a4a');       // 裡面後牆（看得到一點深度）
            rr(46, 92, 308, 116, 10, '#f5e6c8');       // 盒底
            rr(190, 80, 10, 128, 3, '#c98f58'); rr(190, 80, 10, 122, 3, '#d9a26a');      // 隔板：左邊放飯，右邊上下兩格
            rr(200, 143, 154, 9, 3, '#c98f58'); rr(200, 141, 154, 7, 3, '#d9a26a');
            c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(56, 74); c.lineTo(200, 74); c.stroke();
          } else {
            const { T, B, F, C, h } = CK;
            c.fillStyle = 'rgba(0,0,0,.14)'; c.beginPath(); c.ellipse(200, 236, 186, 58, 0, 0, 6.2832); c.fill();
            c.fillStyle = '#ded6c6'; c.beginPath(); c.ellipse(200, 231, 186, 58, 0, 0, 6.2832); c.fill();          // 盤子邊
            c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(200, 227, 186, 58, 0, 0, 6.2832); c.fill();
            c.strokeStyle = '#ece5d6'; c.lineWidth = 2; c.beginPath(); c.ellipse(200, 228, 150, 44, 0, 0, 6.2832); c.stroke();
            c.fillStyle = 'rgba(0,0,0,.12)'; c.beginPath(); c.moveTo(T[0] - 6, T[1] + h + 4); c.lineTo(F[0], F[1] + h + 8); c.quadraticCurveTo(C[0] + 14, C[1] + h + 6, B[0] + 8, B[1] + h); c.closePath(); c.fill();
            const bd = S.body || {}, SP = tool(bd.sponge) || tool('sp_vanilla'), ins = insideOf(bd), FI = tool(ins[0]) || SP, CO = tool(bd.coat) || tool('co_white');   // 胚、內餡（兩層都清空＝整塊胚）、外層抹面
            // 外側那圈（抹面）
            c.fillStyle = CO.side; c.beginPath(); c.moveTo(F[0], F[1]); c.quadraticCurveTo(C[0], C[1], B[0], B[1]); c.lineTo(B[0], B[1] + h); c.quadraticCurveTo(C[0], C[1] + h, F[0], F[1] + h); c.closePath(); c.fill();
            // 前面的切面：一層一層（上面一條抹面、胚、內餡、胚、底下烤上色的那一層）
            const band = (f0, f1, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(T[0], T[1] + h * f0); c.lineTo(F[0], F[1] + h * f0); c.lineTo(F[0], F[1] + h * f1); c.lineTo(T[0], T[1] + h * f1); c.closePath(); c.fill(); };
            const at = (k, f) => [T[0] + (F[0] - T[0]) * k, T[1] + (F[1] - T[1]) * k + h * f];
            const E = (ex, ey, rx, ry, col, rot) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, rot || 0, 0, 6.2832); c.fill(); };
            band(0, 1, SP.c); band(0, .1, CO.top); band(.42, .56, insideCol(FI)); band(.9, 1, SP.crust);
            if (FI.fruit === 'straw') for (let i = 0; i < 7; i++) { const [x, y] = at(.12 + i * .125, .49); E(x, y, 9, 3.6, '#e25563', .2); E(x, y, 5, 1.6, '#f39aa2', .2); }
            else if (FI.fruit === 'blue') for (let i = 0; i < 10; i++) { const [x, y] = at(.08 + i * .092, .49 + (i % 2 ? .02 : -.02)); E(x, y, 3.6, 3.2, '#3b4690'); E(x - 1, y - 1, 1.2, .9, '#8a98dc'); }
            else if (FI.fruit === 'bean') for (let i = 0; i < 16; i++) { const [x, y] = at(.06 + rnd(i + 70) * .9, .45 + rnd(i + 80) * .08); E(x, y, 2.4, 1.6, '#7a2a22', rnd(i) * 3); }
            if (FI.gloss) { c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1.5; c.beginPath(); const p0 = at(.05, .45), p1 = at(.95, .45); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); }
            for (let i = 0; i < 46; i++) { const f = rnd(i + 50) > .5 ? .14 + rnd(i + 9) * .25 : .6 + rnd(i + 9) * .27, [x, y] = at(.06 + rnd(i) * .9, f); E(x, y, 1.6 + rnd(i + 3) * 1.4, 1, SP.crumb); }
            if (SP.chip) for (let i = 0; i < 22; i++) { const f = rnd(i + 150) > .5 ? .15 + rnd(i + 109) * .22 : .6 + rnd(i + 109) * .25, [x, y] = at(.06 + rnd(i + 120) * .88, f); E(x, y, 2.3, 1.7, '#3d2014', rnd(i) * 3); }   // 巧克力豆胚：切面上一顆一顆
            cutaway(c, ins);
            // 上面（抹了奶油的面）
            c.fillStyle = CO.top; c.beginPath(); c.moveTo(T[0], T[1]); c.lineTo(B[0], B[1]); c.quadraticCurveTo(C[0], C[1], F[0], F[1]); c.closePath(); c.fill();
            c.strokeStyle = CO.edge; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke();
          }
        }

        // ── 蛋糕的內餡：body.fill、body.plus 兩層，放哪一檯的料都行（料的 id）；空字串＝那一層沒夾 ──
        const insideOf = (b) => [b.fill, b.plus].filter(id => id && tool(id));
        const insideOk = (t) => !!(t && TASTE[t.id]) && (t.kind === 'body' ? t.part === 'fill' : t.id !== 'bunT' && !!(solidOf(t) || flowOf(t)));
        const insideCol = (t) => t.c || (flowOf(t) || ['#ffefcf'])[0];
        function cutaway(c, ids) {   // 切面上看得到的內餡。只有一層、而且是蛋糕體本來那幾種餡：drawBase 已經畫好了
          if (!ids.length || (ids.length === 1 && tool(ids[0]).kind === 'body')) return;
          c.save(); c.translate(CK.T[0], CK.T[1]); c.transform(1, .2, 0, 1, 0, 0);   // 貼著前面那個斜的切面
          const L = 270, all = ids.length > 1 ? 29 : 18, top = 28 - all / 2, h = all / ids.length;
          c.beginPath(); c.rect(0, top, L, all); c.clip();
          ids.forEach((id, k) => {
            const t = tool(id), flow = flowOf(t);
            c.save(); c.translate(0, top + k * h); c.beginPath(); c.rect(0, 0, L, h); c.clip();
            c.fillStyle = insideCol(t); c.fillRect(0, 0, L, h);
            if (t.kind === 'body' && t.fruit) {
              for (let i = 0; i < 10; i++) {
                const x = 13 + i * 27;
                c.fillStyle = { straw: '#dc5258', blue: '#494586', bean: '#863a35' }[t.fruit]; c.beginPath(); c.ellipse(x, h * .53, t.fruit === 'straw' ? 8 : 4, 4, 0, 0, 7); c.fill();
                c.fillStyle = '#ffffff62'; c.beginPath(); c.ellipse(x - 1, h * .49, 3, 1.65, 0, 0, 7); c.fill();
              }
            } else if (flow || t.kind === 'body') { c.fillStyle = '#ffffff45'; c.fillRect(0, 2, L, 1.8); }   // 會流的：一條平的，上緣一道亮
            else if (t.id === 'karaage' || t.id === 'chicken') insideChicken(c, t.id === 'karaage' ? 8 : 4, L, h);
            else if (t.id === 'cheese') {
              c.fillStyle = '#ffbd34'; c.fillRect(0, 0, L, h); c.fillStyle = '#ffe184'; c.fillRect(0, 1, L, h * .6);
              for (let j = 0; j < 14; j++) { c.fillStyle = '#e69919'; c.beginPath(); c.ellipse(6 + j * 20, 4 + rnd(j) * 6, 3, 1.7, 0, 0, 7); c.fill(); }
            } else {   // 其他的料：一顆一顆排在裡面
              const n = t.kind === 'bg' ? 5 : t.kind === 'scatter' || t.kind === 'btop' ? 20 : 11, k2 = t.kind === 'bg' ? .96 : t.kind === 'piece' ? Math.min(1.15, 12 / (t.r || 12)) : .85;
              for (let i = 0; i < n; i++) { c.save(); c.translate((i + .5) * L / n, h * .59); c.scale(1, h / 20); drawAny(c, t, 0, 0, k2, i * 7.18 + 6, false); c.restore(); }
            }
            c.fillStyle = '#5c250d30'; c.fillRect(0, 0, L, 1.5); c.fillStyle = '#81401832'; c.fillRect(0, h - 1, L, 1);
            c.restore();
          });
          c.restore();
        }
        function insideChicken(c, n, L, h) {   // 炸雞切開：外面一圈脆皮、裡面白肉
          for (let i = 0; i < n; i++) {
            c.save(); c.translate((i + .5) * L / n, h * .54); c.scale(8 / n, h / 18); c.rotate((rnd(i + 52) - .5) * .24);
            const shape = (m, col) => { c.beginPath(); for (let j = 0; j < 32; j++) { const a = j * Math.PI / 16, k = .89 + .18 * rnd(j + 41 * i), cs = Math.cos(a), sn = Math.sin(a); c.lineTo(16 * Math.sign(cs) * Math.pow(Math.abs(cs), .65) * m * k, 9 * Math.sign(sn) * Math.pow(Math.abs(sn), .7) * m * k); } c.closePath(); c.fillStyle = col; c.fill(); };
            shape(1.06, '#a95519'); shape(.95, '#ee9733'); shape(.75, '#ffc661'); shape(.61, '#fff0cd');
            for (let j = 0; j < 8; j++) { c.fillStyle = j % 2 ? '#b86923' : '#ffe8a7'; c.beginPath(); c.arc((rnd(i * 12 + j) - .5) * 22, (j % 3 ? 1 : -1) * (4 + rnd(i + j) * 2.5), .6 + rnd(i + j) * .65, 0, 7); c.fill(); }
            c.restore();
          }
        }

        // ── 醬：整灘一起畫（先邊、再面），所以不管抹幾筆都連成一灘；平躺在面上所以照 K 壓扁 ──
        function sauceW(p, i, now) { return p.w * (.55 + .45 * ease((now - p.b) / 320)) * (.88 + .22 * Math.sin(i * .37 + p.x * .05)) * (p.g || 1); }
        function drawSauce(c, now, baked, lv, flat, topping=false) {   // flat＝烤過：底下的奶油塌了，醬全部貼回盤面
          const groups = {}; S.sauce.filter(s=>st!=='bento'||!!s.t.grain!==topping).forEach(s => (groups[s.t.id] = groups[s.t.id] || []).push(s));
          const LVof = (p) => flat ? 0 : (p.lv || 0);
          const o = -lv * LV * .9 / K; c.save(); c.scale(1, K); c.lineCap = 'round'; c.lineJoin = 'round';
          const bk = baked === 'burnt' ? .3 : baked === 'good' ? .1 : 0;   // 烤過的醬收乾、顏色深一點
          for (const id in groups) {
            const t = groups[id][0].t, rim = bk ? toastCol(t.rim, bk) : t.rim, col = bk ? toastCol(t.col, bk) : t.col;
            const pass = (col, add, dx, dy, mul) => { c.strokeStyle = col; c.fillStyle = col;
              groups[id].forEach(s => { for (let i = 0; i < s.pts.length; i++) { const p = s.pts[i]; if (LVof(p) !== lv) continue; let q = s.pts[i - 1] || p; if (LVof(q) !== lv) q = p; const w = sauceW(p, i, now) * mul + Math.min(add, p.w * .46); c.lineWidth = w; c.beginPath(); c.moveTo(q.x + dx * w, q.y / K + dy * w + o); c.lineTo(p.x + dx * w, p.y / K + dy * w + o + .01); c.stroke(); } }); };
            pass(rim, 4, 0, t.grain ? .16 : .06, 1); pass(col, 0, 0, 0, 1);
            // 醬不畫高光：同一種醬抹幾筆都是一整片平的，只有整灘最外面一圈深色的邊
            if (t.grain) groups[id].forEach(s => s.pts.forEach((p, i) => { if (LVof(p) !== lv) return; const w = sauceW(p, i, now);     // 飯：一粒一粒
              for (let j = 0; j < 4; j++) { const sd = p.x * 13.7 + p.y * 7.3 + j * 3.1, a = rnd(sd) * 6.28, d = Math.sqrt(rnd(sd + 1)) * w * .44; c.fillStyle = t.bits[Math.floor(rnd(sd + 2) * t.bits.length)]; c.beginPath(); c.ellipse(p.x + Math.cos(a) * d, p.y / K + Math.sin(a) * d + o, 3.6, 2.2, rnd(sd + 3) * 3.14, 0, 6.2832); c.fill(); }
              if(t.parts&&t.parts.length>1&&i%2===0){
               const sd=p.x*1.3+p.y*5.9,angle=rnd(sd)*6.28,d=rnd(sd+1)*w*.36;
               riceSpeck(hotArt(c),t.parts[1+(i/2)%(t.parts.length-1)],p.x+Math.cos(angle)*d,p.y/K+Math.sin(angle)*d+o,.85,angle,1)
              }
            }));
          }
          c.restore();
        }

        // ── 奶油：一條有厚度的管子。每層先畫影子→側面（深）→上面（亮）→反光；疊上去的那段整條往上抬 ──
        function runs() {   // 把每一筆切成「同一層高」的連續小段
          const out = [];
          S.cream.forEach(s => { let cur = null; s.pts.forEach((p, i) => { if (!cur || cur.lv !== p.lv) { cur = { t: s.t, lv: p.lv, pts: i ? [s.pts[i - 1]] : [], y: 0 }; out.push(cur); } cur.pts.push(p); }); });
          out.forEach(r => { r.y = r.pts.reduce((a, p) => a + p.y, 0) / r.pts.length; });
          return out;
        }
        function tube(c, r, col, dx, dy, mul, add) {
          c.strokeStyle = col; c.fillStyle = col; const o = -r.lv * LV;
          for (let i = 0; i < r.pts.length; i++) { const p = r.pts[i], q = r.pts[i - 1] || p; c.lineWidth = Math.max(1, p.w * mul + add); c.beginPath(); c.moveTo(q.x + dx, q.y + o + dy); c.lineTo(p.x + dx, p.y + o + dy + .01); c.stroke(); }
        }
        // 蛋糕檯的三種花嘴（那一筆第一個點記 noz）：點花＝沿著筆跡一朵一朵、花邊＝三條稜的帶子、細線＝細細一條；兩頭都自然收尖
        function petals(c, t, x, y, w) {
          c.save(); c.translate(x, y); c.scale(w / 30, w / 32); c.transform(1, 0, -.085, 1, 0, 0);
          const edge = mix(t.shade, '#783519', .18);
          const oval = (a, b, rx, ry, fill) => { c.fillStyle = fill; c.beginPath(); c.ellipse(a, b, rx, ry, 0, 0, Math.PI * 2); c.fill(); };
          oval(1.4, 2.7, 15, 7.6, 'rgba(95,49,13,.18)'); oval(0, .3, 14.4, 8.8, edge);
          const base = c.createLinearGradient(-7, -17, 7, 7); base.addColorStop(0, t.hi); base.addColorStop(.5, t.col); base.addColorStop(1, t.shade);
          oval(0, -3, 14.5, 10, base);
          for (const k of [5, 4, 6, 3, 7, 2, 0, 1]) {   // 從後面那幾瓣畫到前面
            const angle = (k + .21) * Math.PI / 4, side = Math.cos(angle), f = Math.sin(angle), a = angle - .45, b = angle + .45;
            const X = i => 14.8 * Math.cos(i), Y = i => 7.8 * Math.sin(i) - 1.5;
            const ux = X(a), uy = Y(a), vx = X(b), vy = Y(b), px = 18 * side, py = 9.8 * f - 2;
            const g = c.createLinearGradient(ux, uy, vx, vy); g.addColorStop(0, t.shade); g.addColorStop(.23, t.col); g.addColorStop(.46, t.hi); g.addColorStop(.67, t.col); g.addColorStop(1, edge);
            c.beginPath(); c.moveTo(4, -22); c.bezierCurveTo(-4, -16, ux + 8 * f, uy - 13, ux, uy); c.quadraticCurveTo(px, py + 3, vx, vy); c.bezierCurveTo(vx + 8 * f, vy - 12, 0, -16, 4, -22); c.fillStyle = g; c.fill();
          }
          const body = c.createLinearGradient(-9, -15, 9, -4); body.addColorStop(0, t.hi); body.addColorStop(.63, t.col); body.addColorStop(1, t.shade);
          c.fillStyle = body; c.beginPath(); c.moveTo(-12, -8); c.bezierCurveTo(-9, -17, 1, -14, 4, -22); c.bezierCurveTo(6, -16, 11, -16, 12, -9); c.bezierCurveTo(9, -4, -7, -3, -12, -8); c.fill();
          for (const [x0, x1, bottom, x2] of [[-12, -8, -2, -5], [-6, 1, 1, 3], [2, 10, 0, 9], [9, 13, -4, 13]]) {
            const gl = c.createLinearGradient(x0, -12, x1 + 2, -8); gl.addColorStop(0, t.shade); gl.addColorStop(.32, t.col); gl.addColorStop(.62, t.hi); gl.addColorStop(1, t.col);
            c.beginPath(); c.moveTo(4, -22); c.bezierCurveTo(-3, -19, x0 - 2, -14, x0, bottom - 4); c.quadraticCurveTo(x0 + 2, bottom + 1, x1, bottom); c.bezierCurveTo(x2 + 3, -12, -1, -16, 4, -22); c.fillStyle = gl; c.fill();
          }
          c.restore();
        }
        function smooth(pts) { let p = pts; for (let k = 0; k < 3; k++) p = p.map((s, i) => i === 0 || i === p.length - 1 ? s : { x: (p[i - 1].x + s.x * 2 + p[i + 1].x) / 4, y: (p[i - 1].y + s.y * 2 + p[i + 1].y) / 4 }); return p; }
        function spaceOut(ps, step) {   // 沿著筆跡每隔 step 取一點
          const out = [ps[0]]; let next = step;
          for (let i = 1; i < ps.length; i++) { const a = ps[i - 1], b = ps[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); while (next <= d && d > 0) { out.push({ x: a.x + dx * next / d, y: a.y + dy * next / d }); next += step; } next -= d; }
          return out;
        }
        function ribbon(c, t, p, thin, width) {
          const w = width / 2; let length = 0;
          const links = p.map((s, i) => {
            if (i) length += Math.hypot(s.x - p[i - 1].x, s.y - p[i - 1].y);
            const a = p[Math.max(0, i - 2)], b = p[Math.min(p.length - 1, i + 2)], tangent = Math.atan2(b.y - a.y, b.x - a.x);
            return { x: s.x, y: s.y, nx: -Math.sin(tangent), ny: Math.cos(tangent), u: length };
          });
          if (length < 4) { c.fillStyle = t.col; c.beginPath(); c.arc(p[0].x, p[0].y, w, 0, 7); c.fill(); return; }
          const path = (offset, dy, wide, color) => {
            c.fillStyle = color; c.beginPath();
            for (const side of [1, -1]) for (let i = 0; i < links.length; i++) {
              const a = links[side === 1 ? i : links.length - i - 1], m = .06 + .94 * Math.min(1, Math.sqrt((length - a.u) / (w * 2.4))) * Math.min(1, .35 + a.u / (w * 1.1)), j = (offset + wide * side) * w * m;
              c.lineTo(a.x + j * a.nx, a.y + dy * m * (thin ? w / 3.1 : w / 8) + j * a.ny * .83);
            }
            c.closePath(); c.fill();
          };
          path(0, 3, 1.1, '#68391330'); path(0, 1, 1.02, mix(t.shade, '#81421d', .2)); path(0, -1, 1, t.shade);
          if (thin) { path(0, -1.1, .79, t.col); path(-.08, -1.8, .32, t.hi); }
          else for (const k of [-.68, 0, .68]) { path(k, -2, .303, t.col); path(k - .035, -2.8, .13, t.hi); }
        }
        const flowersOf = (pts) => spaceOut(smooth(pts), 24);   // 點花那一筆上，一朵一朵的位置
        function drawCreamLevel(c, rs) {
          if (!rs.some(r => r.pts[0].noz)) return creamTubes(c, rs);
          for (const r of rs) {
            const { noz, w } = r.pts[0];
            if (!noz) { creamTubes(c, [r]); continue; }
            c.save(); c.translate(0, -r.lv * LV);
            if (noz === 'flower') for (const p of flowersOf(r.pts)) petals(c, r.t, p.x, p.y, w);
            else ribbon(c, r.t, smooth(r.pts), noz === 'fine', w);
            c.restore();
          }
        }
        function creamTubes(c, rs) {   // 別的檯子擠奶油：一條有厚度的管子
          c.lineCap = 'round'; c.lineJoin = 'round';
          c.globalAlpha = .13; rs.forEach(r => { if (r.lv > 0) return; c.strokeStyle = '#000'; c.lineWidth = r.t.w + 3; c.beginPath(); r.pts.forEach((p, i) => i ? c.lineTo(p.x, p.y - r.lv * LV + 6) : c.moveTo(p.x, p.y - r.lv * LV + 6.01)); if (r.pts.length === 1) c.lineTo(r.pts[0].x + .01, r.pts[0].y - r.lv * LV + 6); c.stroke(); }); c.globalAlpha = 1;
          rs.forEach(r => { if (!r.lv) tube(c, r, r.t.shade, 0, 4.5, 1, 0); });   // 疊上去的那幾層不畫影子，只留一道很細的邊分得出層次
          rs.forEach(r => {
            const m = Math.max(.5, 1 - .14 * r.lv);
            if (SOFT) {   // 奶油自己裡面的漸層：下緣深、往上慢慢變亮。照擠的順序一小段一小段畫，後擠的壓在先擠的上面，繞圈時每一圈都看得出來
              const cols = []; for (let k = 0; k <= 6; k++) cols.push(mix(r.t.shade, r.t.col, .4 + .6 * k / 6)); const o3 = -r.lv * LV;
              for (let i = 0; i < r.pts.length; i++) { const p = r.pts[i], q = r.pts[i - 1] || p; for (let k = 0; k <= 6; k++) { const dy = o3 - m * .075 * k / 2 * r.t.w; c.strokeStyle = cols[k]; c.lineWidth = Math.max(1, p.w * m * (1 - .075 * k)); c.beginPath(); if (k) { const j0 = Math.max(0, i - 5 - k * 2); c.moveTo(r.pts[j0].x, r.pts[j0].y + dy); for (let j = j0 + 1; j <= i; j++) c.lineTo(r.pts[j].x, r.pts[j].y + dy); if (j0 === i) c.lineTo(p.x, p.y + dy + .01); } else { c.moveTo(q.x, q.y + dy); c.lineTo(p.x, p.y + dy + .01); } c.stroke(); } }   // 亮的那幾層往回多畫一小段，接縫才不會露出一節一節
            }
            else tube(c, r, r.t.col, 0, 0, m, 0);
            const o = -r.lv * LV;
            if (!r.lv) tube(c, r, r.t.hi, -1.5, -0, .2, 0);
            r.pts.forEach(p => { if (p.w > r.t.w * 1.25) { const y = p.y + o, w = p.w;    // 停著擠出來的一坨：上面捲一個小尖
              c.fillStyle = r.t.shade; c.beginPath(); c.ellipse(p.x, y - w * .16, w * .36, w * .3, 0, 0, 6.2832); c.fill();
              c.fillStyle = r.t.col; c.beginPath(); c.ellipse(p.x, y - w * .24, w * .34, w * .28, 0, 0, 6.2832); c.fill();
              c.beginPath(); c.moveTo(p.x - w * .16, y - w * .4); c.quadraticCurveTo(p.x - w * .02, y - w * .86, p.x + w * .1, y - w * .78); c.quadraticCurveTo(p.x + w * .04, y - w * .6, p.x + w * .18, y - w * .4); c.closePath(); c.fill();
              } });
          });
        }
        function creamTop(x, y, skip) {   // 這個位置底下已經有幾層奶油（沒有＝-1）
          let top = -1;
          S.cream.forEach(s => { const n = s === skip ? s.pts.length - 9 : s.pts.length; for (let i = 0; i < n; i++) { const p = s.pts[i]; if (p.lv > top && Math.abs(p.x - x) < p.w * .5 && Math.abs(p.y - y) < p.w * .42) top = p.lv; } });
          return top;
        }

        // ── 料：每樣都照 45 度俯視畫。圓的、立著的（草莓、藍莓）不壓扁，只有影子貼在面上；片狀的（臘腸、蘑菇）才是躺平的 ──
        const SPR = ['#ff6f91', '#ffc75f', '#5ec4f7', '#8fd46a', '#b58cf5', '#ffffff'];
        function drawPiece(c, id, x, y, r, seed, baked) {
          const E = (ex, ey, rx, ry, col, rot) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, rot || 0, 0, 6.2832); c.fill(); };
          const sh = (rx, ry, dy) => E(x + 1, y + (dy || 0), rx, ry, 'rgba(0,0,0,.2)');
          if (id === 'blueberry') {
            sh(r * 1.05, r * .5, r * .55);
            const g = c.createRadialGradient(x - r * .35, y - r * .5, r * .1, x, y - r * .1, r * 1.1); g.addColorStop(0, '#7f8fd8'); g.addColorStop(.45, '#46529f'); g.addColorStop(1, '#2a3168');
            c.fillStyle = g; c.beginPath(); c.arc(x, y - r * .15, r, 0, 6.2832); c.fill();
            c.fillStyle = '#232a5c'; c.beginPath(); for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57, b = a + .6283; c.lineTo(x + r * .1 + Math.cos(a) * r * .42, y - r * .78 + Math.sin(a) * r * .22); c.lineTo(x + r * .1 + Math.cos(b) * r * .18, y - r * .78 + Math.sin(b) * r * .1); } c.closePath(); c.fill();
            E(x - r * .42, y - r * .42, r * .2, r * .12, 'rgba(255,255,255,.75)', -.6);
          } else if (id === 'straw') {
            sh(r * .95, r * .45, r * .5);
            const body = new Path2D(); body.moveTo(x, y + r * .62); body.bezierCurveTo(x - r * 1.05, y - r * .1, x - r * 1.0, y - r * 1.35, x, y - r * 1.25); body.bezierCurveTo(x + r * 1.0, y - r * 1.35, x + r * 1.05, y - r * .1, x, y + r * .62);
            const g = c.createLinearGradient(x - r, y, x + r, y); g.addColorStop(0, '#f2545b'); g.addColorStop(.6, '#e23645'); g.addColorStop(1, '#b82535');
            c.fillStyle = g; c.fill(body);
            c.save(); c.clip(body); for (let i = 0; i < 12; i++) { const sx = x - r * .7 + (i % 4) * r * .47 + (Math.floor(i / 4) % 2) * r * .2, sy = y - r * .85 + Math.floor(i / 4) * r * .46; E(sx, sy, r * .07, r * .11, '#ffe9a8'); } E(x - r * .45, y - r * .7, r * .22, r * .4, 'rgba(255,255,255,.28)', .3); c.restore();
            c.fillStyle = '#5c9a3a'; for (let i = 0; i < 5; i++) { const a = -2.6 + i * .52; c.beginPath(); c.moveTo(x, y - r * 1.2); c.quadraticCurveTo(x + Math.cos(a) * r * .5, y - r * 1.3 + Math.sin(a) * r * .1, x + Math.cos(a) * r * .85, y - r * 1.12 + Math.sin(a) * r * .5 - r * .1); c.quadraticCurveTo(x + Math.cos(a) * r * .3, y - r * 1.02, x, y - r * 1.2); c.fill(); }
            c.strokeStyle = '#4a7f2c'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y - r * 1.22); c.lineTo(x + r * .1, y - r * 1.55); c.stroke();
          } else if (id === 'mintleaf') {
            sh(r * 1.3, r * .5, r * .2); const rot = (rnd(seed) - .5) * .4;
            [[-2.35, 1], [-.75, .82]].forEach(([a, sc]) => { c.save(); c.translate(x, y); c.rotate(a + rot); c.scale(sc, sc); c.translate(r * .9, 0);   // 兩片葉子從同一點往左上、右上翹起來
            c.fillStyle = '#4f9a48'; c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, -r * 1.05, r, -r * .1); c.quadraticCurveTo(0, r * .5, -r, 0); c.fill();
            c.fillStyle = '#78c06a'; c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, -r * 1.05, r, -r * .1); c.quadraticCurveTo(0, -r * .25, -r, 0); c.fill();
            c.strokeStyle = '#3d7d38'; c.lineWidth = 1; c.beginPath(); c.moveTo(-r * .9, 0); c.quadraticCurveTo(0, -r * .2, r * .9, -r * .1); c.stroke(); c.restore(); });
          } else if (id === 'salami') {
            const col = baked ? '#a8402f' : '#c9544a'; E(x, y + 2.5, r, r * K, '#8f3229'); E(x, y, r, r * K, col); E(x, y, r * .86, r * K * .86, baked ? '#b84a37' : '#d8675c');
            for (let i = 0; i < 7; i++) { const a = rnd(seed + i) * 6.28, d = rnd(seed + i + 9) * r * .65; E(x + Math.cos(a) * d, y + Math.sin(a) * d * K, 2.2, 1.4, '#f6c9c0'); }
            if (baked) { c.strokeStyle = 'rgba(90,30,15,.5)'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(x, y, r * .95, r * K * .95, 0, .3, 2.6); c.stroke(); }
          } else if (id === 'mushroom') {
            c.save(); c.translate(x, y); c.rotate(-.4 + rnd(seed) * .8); c.scale(1, K + .1);
            const m = (o, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(-r, o - r * .1); c.quadraticCurveTo(-r, o - r, 0, o - r); c.quadraticCurveTo(r, o - r, r, o - r * .1); c.lineTo(r * .32, o - r * .05); c.lineTo(r * .36, o + r * .8); c.lineTo(-r * .36, o + r * .8); c.lineTo(-r * .32, o - r * .05); c.closePath(); c.fill(); };
            m(3, '#b89a78'); m(0, baked ? '#dcc19a' : '#f1e3cc'); c.strokeStyle = '#b89a78'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-r * .7, -r * .22); c.quadraticCurveTo(0, -r * .5, r * .7, -r * .22); c.stroke(); c.restore();
          } else if (id === 'pepper') {
            c.lineWidth = r * .36; c.strokeStyle = '#3f7a2a'; c.beginPath(); c.ellipse(x, y + 2, r * .8, r * .8 * K, 0, 0, 6.2832); c.stroke();
            c.strokeStyle = baked ? '#5c9440' : '#6fb04c'; c.beginPath(); c.ellipse(x, y, r * .8, r * .8 * K, 0, 0, 6.2832); c.stroke();
            c.lineWidth = 1.2; c.strokeStyle = '#a5d884'; c.beginPath(); c.ellipse(x, y - 1, r * .86, r * .86 * K, 0, 3.4, 5.2); c.stroke();
          } else if (id === 'basil') {
            c.save(); c.translate(x, y); c.rotate(rnd(seed) * 6.28); c.scale(1, K + .12);
            c.fillStyle = '#2f6b2c'; c.beginPath(); c.moveTo(-r, 2); c.quadraticCurveTo(0, -r * .7 + 2, r, 2); c.quadraticCurveTo(0, r * .7 + 2, -r, 2); c.fill();
            c.fillStyle = baked ? '#3f7a34' : '#4c9a42'; c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, -r * .7, r, 0); c.quadraticCurveTo(0, r * .7, -r, 0); c.fill();
            c.strokeStyle = '#2f6b2c'; c.lineWidth = 1; c.beginPath(); c.moveTo(-r * .85, 0); c.lineTo(r * .85, 0); c.stroke(); c.restore();
          } else if (id === 'mozz') {
            if (baked) { E(x, y + 1, 11, 7, baked === 'burnt' ? '#b9853c' : '#e9c56a'); E(x, y, 10, 6.2, baked === 'burnt' ? '#d9a650' : '#fbe8ae'); if (rnd(seed) > .5) E(x + 2, y - 1, 3, 1.8, baked === 'burnt' ? '#5a3312' : '#d08a3a'); return; }
            const a = rnd(seed) * 3.14, L = 6.5, dx = Math.cos(a) * L, dy = Math.sin(a) * L * K, bx = (rnd(seed + 2) - .5) * 14;
            c.lineCap = 'round'; const s = (o, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x - dx, y - dy + o); c.quadraticCurveTo(x + bx, y - bx * .3 + o, x + dx, y + dy + o); c.stroke(); };
            s(1.4, '#d9b65a', 2.8); s(0, '#fbeab0', 2.6);
          } else if (id === 'sprinkle') {
            const a = rnd(seed) * 3.14, col = SPR[Math.floor(rnd(seed + 5) * SPR.length)]; c.lineCap = 'round';
            c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - Math.cos(a) * 3.5, y - Math.sin(a) * 2 + 1.5); c.lineTo(x + Math.cos(a) * 3.5, y + Math.sin(a) * 2 + 1.5); c.stroke();
            c.strokeStyle = col; c.beginPath(); c.moveTo(x - Math.cos(a) * 3.5, y - Math.sin(a) * 2); c.lineTo(x + Math.cos(a) * 3.5, y + Math.sin(a) * 2); c.stroke();
          } else if (id === 'chips') {   // 巧克力豆：一顆一顆小水滴形
            const rot = (rnd(seed) - .5) * .8; c.save(); c.translate(x, y); c.rotate(rot);
            E(0, 1.6, 3.2, 1.8, 'rgba(0,0,0,.2)'); c.fillStyle = '#4a2a1a'; c.beginPath(); c.moveTo(0, -4.2); c.quadraticCurveTo(3.6, .6, 0, 1.6); c.quadraticCurveTo(-3.6, .6, 0, -4.2); c.fill(); E(-1, -.8, .8, 1.3, 'rgba(255,255,255,.35)'); c.restore();
          // ── 後院送來的（顏色照後院收成圖：星露豆青藍、曦根金橘、月葉菜藍、燼火椒紅、雲莓淡紫藍、霜鈴瓜冰藍、夜星茄深紫帶星、蜜光玉米金、晨露莓珊瑚心形帶露珠、銀穗麥銀藍）──
          } else if (id === 'stardew') {   // 星露豆：一顆一顆青藍色的豆子
            const a = (rnd(seed) - .5) * 2; E(x, y + 1.4, 4.6, 2.6, '#0f6e8a', a); E(x, y, 4.4, 2.5, '#3cc4dc', a); E(x - 1.2, y - .8, 1.6, .8, '#bff8ff', a);
          } else if (id === 'sunroot') {   // 曦根：切成圓片
            E(x, y + 2.5, r, r * K, '#9a4a0c'); E(x, y, r, r * K, '#f0a22a'); E(x, y, r * .78, r * .78 * K, '#ffd77a');
            c.strokeStyle = 'rgba(184,96,12,.45)'; c.lineWidth = 1; c.beginPath(); c.ellipse(x, y, r * .5, r * .5 * K, 0, 0, 6.2832); c.stroke(); E(x, y, 1.6, 1, '#e0700c');
          } else if (id === 'moonleaf') {   // 月葉菜：藍色的葉子
            sh(r * 1.1, r * .4, r * .3); c.save(); c.translate(x, y); c.rotate((rnd(seed) - .5) * 1.2);
            [[-.5, '#2f5578'], [0, '#4a79a8'], [.5, '#79a6cf']].forEach(([o, col], i) => { c.fillStyle = col; c.beginPath(); c.ellipse(o * r * .9, -i * 2, r * .62, r * .36, o * .6, 0, 6.2832); c.fill(); });
            c.strokeStyle = 'rgba(223,234,250,.7)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-r * .8, 0); c.lineTo(r * .8, -4); c.stroke(); c.restore();
          } else if (id === 'emberpepper') {   // 燼火椒：一根紅辣椒，中間一條橘色的光
            sh(r * 1.1, r * .35, r * .35); c.save(); c.translate(x, y); c.rotate(-.5 + (rnd(seed) - .5) * .8);
            c.fillStyle = '#7a1206'; c.beginPath(); c.moveTo(-r, 2); c.quadraticCurveTo(0, -r * .55 + 2, r * .95, 1); c.quadraticCurveTo(0, r * .45 + 2, -r, 2); c.fill();
            c.fillStyle = '#e83a1c'; c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, -r * .55, r * .95, -1); c.quadraticCurveTo(0, r * .4, -r, 0); c.fill();
            c.strokeStyle = '#ffb05a'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-r * .6, -1); c.quadraticCurveTo(0, -r * .25, r * .6, -2); c.stroke();
            c.fillStyle = '#4f9a2c'; c.beginPath(); c.ellipse(-r, 0, 2.6, 3.4, 0, 0, 6.2832); c.fill(); c.restore();
          } else if (id === 'cloudberry') {   // 雲莓：淡紫和淡藍的小圓莓，三四顆一小串，立著
            sh(r * 1.2, r * .45, r * .45);
            [[-.45, .1, '#9a6ee6', '#fbeaff'], [.45, .1, '#5aa0f0', '#e6f4ff'], [0, -.45, '#9a6ee6', '#fbeaff']].forEach(([ox, oy, d, l]) => {
              const bx = x + ox * r, by = y + oy * r - r * .35, g = c.createRadialGradient(bx - r * .2, by - r * .25, r * .05, bx, by, r * .6);
              g.addColorStop(0, l); g.addColorStop(1, d); c.fillStyle = g; c.beginPath(); c.arc(bx, by, r * .55, 0, 6.2832); c.fill();
              c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1; c.beginPath(); c.arc(bx, by + 1, r * .25, 3.6, 5.6); c.stroke(); });
          } else if (id === 'frostbell') {   // 霜鈴瓜：切成冰藍色的小方塊，上面有雪花紋
            sh(r * 1.1, r * .45, r * .55);
            c.fillStyle = '#2e6fae'; c.fillRect(x - r * .8, y - r * .35, r * 1.6, r * .9); c.fillStyle = '#6ab4ec'; c.fillRect(x - r * .8, y - r * 1.05, r * 1.6, r * .72);
            c.fillStyle = '#e6f6ff'; c.fillRect(x - r * .8, y - r * 1.15, r * 1.6, r * .3);
            c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 2, y - r * .7); c.lineTo(x + 2, y - r * .4); c.moveTo(x + 2, y - r * .7); c.lineTo(x - 2, y - r * .4); c.stroke();
          } else if (id === 'nightstar') {   // 夜星茄：切片，外圈深紫、裡面淺色，帶一點星光
            E(x, y + 2.5, r, r * K, '#120a3a'); E(x, y, r, r * K, '#3a2a90'); E(x, y, r * .8, r * .8 * K, '#e9e2f6');
            for (let i = 0; i < 6; i++) { const a = i * 1.047 + rnd(seed); E(x + Math.cos(a) * r * .38, y + Math.sin(a) * r * .38 * K, 1.4, .9, '#8a78f0'); }
            c.fillStyle = '#fff6c0'; c.beginPath(); for (let k = 0; k < 8; k++) { const rr = k % 2 ? 1.2 : 3, a = k * .785; c.lineTo(x + r * .3 + Math.cos(a) * rr, y - 2 + Math.sin(a) * rr); } c.closePath(); c.fill();
          } else if (id === 'honeycorn') {   // 蜜光玉米：一粒一粒金色的玉米粒
            const a = rnd(seed) * 3.14; E(x, y + 1.2, 3.2, 2.6, '#a2600c', a); E(x, y, 3, 2.5, '#ffc83a', a); E(x - .8, y - .7, 1.2, .8, '#fff2b0', a);
          } else if (id === 'dawnberry') {   // 晨露莓：心形的珊瑚紅莓果，上面一顆露珠，立著
            sh(r * .95, r * .45, r * .5);
            const g = c.createRadialGradient(x - r * .3, y - r * .7, r * .1, x, y - r * .4, r * 1.1); g.addColorStop(0, '#ffd6cc'); g.addColorStop(1, '#ee5a4c');
            c.fillStyle = g; c.beginPath(); c.moveTo(x, y + r * .45); c.bezierCurveTo(x - r * 1.2, y - r * .3, x - r * .6, y - r * 1.35, x, y - r * .8); c.bezierCurveTo(x + r * .6, y - r * 1.35, x + r * 1.2, y - r * .3, x, y + r * .45); c.fill();
            E(x + r * .15, y - r * .45, r * .26, r * .24, 'rgba(160,220,255,.9)'); E(x + r * .08, y - r * .52, r * .08, r * .06, '#ffffff');
          } else if (id === 'silverwheat') {   // 銀穗麥：一小束銀藍色的麥穗
            sh(r * 1.1, r * .3, r * .3); c.save(); c.translate(x, y); c.rotate(-.9 + (rnd(seed) - .5) * .6);
            c.strokeStyle = '#4fb3a0'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-r, 0); c.lineTo(r * .2, 0); c.stroke();
            for (let i = 0; i < 5; i++) { const px = r * .1 + i * r * .2; E(px, -2.2, r * .16, r * .09, '#7f9cc8', -.5); E(px, 2.2, r * .16, r * .09, '#a9bfe0', .5); }
            E(r * 1.08, 0, r * .14, r * .08, '#f4f8ff'); c.restore();
          } else if (id === 'sugar') {   // 糖粉：薄薄一層白點
            for (let i = 0; i < 5; i++) E(x + (rnd(seed + i) - .5) * 8, y + (rnd(seed + i + 3) - .5) * 4, 1.3, .9, 'rgba(255,255,255,.95)');
          } else if (id === 'nuts') {
            const a = rnd(seed) * 3.14; E(x, y + 1.6, 4.4, 3, '#8a5a2c', a); E(x, y, 4.2, 2.8, '#c9925a', a); E(x - .8, y - .8, 1.8, 1, '#e3b888', a);
          } else if (id === 'karaage') {
            sh(r * 1.15, r * .5, r * .45); const bl = [   // 四種形狀，每放一塊隨機挑一種：圓圓一團／長條／小顆／一頭大一頭小
              [[-.45, -.1, .62], [.4, -.2, .66], [0, .15, .7], [-.1, -.5, .6], [.45, .2, .5]],
              [[-.75, .05, .5], [-.3, -.12, .6], [.2, -.05, .62], [.68, .1, .5], [0, .2, .45]],
              [[-.25, -.1, .6], [.28, 0, .58], [0, -.38, .5]],
              [[-.35, -.15, .78], [.35, .1, .5], [.7, .25, .36], [-.1, .25, .5]],
            ][Math.floor(rnd(seed) * 4)];
            bl.forEach(([ox, oy, k]) => E(x + ox * r, y + oy * r * .7 - r * .3 + 3.5, r * k, r * k * .85, '#9c5f24'));
            bl.forEach(([ox, oy, k], i) => E(x + ox * r, y + oy * r * .7 - r * .3, r * k, r * k * .85, i % 2 ? '#d4923c' : '#dc9d46'));
            bl.forEach(([ox, oy, k]) => { E(x + ox * r - r * k * .25, y + oy * r * .7 - r * .3 - r * k * .3, r * k * .32, r * k * .2, '#f0c078', -.5); E(x + ox * r + r * k * .3, y + oy * r * .7 - r * .3 + r * k * .2, 1.6, 1.2, '#a8682a'); });
          } else if (id === 'terichk') {
            // 一整塊照燒雞腿排切成五片：上面是刷了醬的皮（深、有亮光），朝你的那面是切開的肉（淺色）
            sh(r * 1.12, r * .26, r * .3);
            const R = (x0, y0, w, h, q, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x0 + q, y0); c.arcTo(x0 + w, y0, x0 + w, y0 + h, q); c.arcTo(x0 + w, y0 + h, x0, y0 + h, q); c.arcTo(x0, y0 + h, x0, y0, q); c.arcTo(x0, y0, x0 + w, y0, q); c.closePath(); c.fill(); };
            const ws = [.3, .42, .5, .44, .32], hs = [.6, .86, 1, .9, .66], tot = ws.reduce((p, v) => p + v + .015, 0); let acc = -tot / 2;
            for (let i = 0; i < 5; i++) {
              const w = r * ws[i] * (.94 + rnd(seed + i) * .12), hTop = r * .95 * hs[i] * (.95 + rnd(seed + i + 4) * .1), cut = r * (.3 + hs[i] * .1), mid = acc + ws[i] / 2, t = mid / (tot / 2);   // t：-1（最左）～1（最右）
              acc += ws[i] + .015;
              c.save(); c.translate(x + mid * r, y + r * .1 + t * t * r * .14); c.rotate(t * .13 + (rnd(seed + i + 8) - .5) * .08);      // 兩邊往下彎、往外倒一點＝整塊是彎的
              R(-w / 2, -4, w, cut + 4, w * .3, '#c79d6c');                          // 切面底下深一點的邊
              R(-w / 2, -4, w, cut + 1, w * .3, '#f0d6ae');                          // 切面：肉
              c.fillStyle = '#e2bf92'; c.fillRect(-w * .3, cut * .4, w * .6, 1.6);
              R(-w / 2, -hTop, w, hTop, w * .46, '#6b3114');                         // 皮的邊
              R(-w / 2 + .8, -hTop, w - 1.6, hTop - 2.5, w * .46, '#96501f');        // 皮
              R(-w * .26, -hTop * .86, w * .3, hTop * .6, w * .15, '#b8692c');       // 醬的亮帶
              E(-w * .12, -hTop * .7, w * .1, hTop * .1, '#f6cf96');                 // 反光
              c.restore();
            }
            for (let i = 0; i < 6; i++) E(x - r * .7 + rnd(seed + i) * r * 1.4, y - r * .6 + rnd(seed + i + 9) * r * .45, 1.5, 1, '#fff1cf', rnd(seed + i + 3) * 3);   // 白芝麻
          } else if (id === 'salmon') {
            sh(r * 1.15, r * .45, r * .45); c.save(); c.translate(x, y - r * .25); c.rotate(-.12);
            const slab = (o, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(-r, -r * .3 + o); c.quadraticCurveTo(-r * .9, -r * .62 + o, -r * .3, -r * .6 + o); c.lineTo(r * .7, -r * .5 + o); c.quadraticCurveTo(r * 1.05, -r * .3 + o, r, r * .2 + o); c.quadraticCurveTo(r * .6, r * .55 + o, -r * .2, r * .5 + o); c.quadraticCurveTo(-r * .95, r * .4 + o, -r, -r * .3 + o); c.fill(); };
            slab(4, '#c4683e'); slab(0, '#f39a6e'); c.strokeStyle = '#ffd6bf'; c.lineWidth = 2; c.lineCap = 'round';
            for (let i = 0; i < 4; i++) { const px = -r * .6 + i * r * .42; c.beginPath(); c.moveTo(px, -r * .42); c.quadraticCurveTo(px + r * .22, 0, px, r * .36); c.stroke(); }
            c.strokeStyle = '#d4783f'; c.lineWidth = 3; c.beginPath(); c.moveTo(-r * .8, -r * .5); c.quadraticCurveTo(0, -r * .62, r * .75, -r * .44); c.stroke(); c.restore();
          } else if (id === 'tamago') {
            sh(r * 1.1, r * .4, r * .55);
            const box = (o, col, k) => { c.fillStyle = col; const w = r * 1.9 * k, h = r * 1.2 * k, x0 = x - w / 2, y0 = y - r * .75 - (h - r * 1.2) / 2 + o, q = r * .32 * k; c.beginPath(); c.moveTo(x0 + q, y0); c.arcTo(x0 + w, y0, x0 + w, y0 + h, q); c.arcTo(x0 + w, y0 + h, x0, y0 + h, q); c.arcTo(x0, y0 + h, x0, y0, q); c.arcTo(x0, y0, x0 + w, y0, q); c.closePath(); c.fill(); };
            box(4, '#d4a436', 1); box(0, '#f8dd72', 1); box(0, '#e9c452', .74); box(0, '#f8dd72', .6); box(0, '#e9c452', .36); box(0, '#f8dd72', .22);
            E(x - r * .55, y - r * .55, r * .22, r * .1, 'rgba(255,255,255,.55)', -.3);
          } else if (id === 'greens') {
            sh(r * 1.2, r * .4, r * .35); c.lineCap = 'round';
            for (let i = 0; i < 5; i++) { const oy = (i - 2) * r * .2, x0 = x - r, x1 = x + r * .5, y0 = y - r * .1 + oy, y1 = y - r * .35 + oy * .8;
              c.strokeStyle = '#3c8233'; c.lineWidth = 4.5; c.beginPath(); c.moveTo(x0, y0 + 2); c.quadraticCurveTo(x, y0 - 2, x1, y1 + 2); c.stroke();
              c.strokeStyle = i % 2 ? '#7cc463' : '#9ad67c'; c.lineWidth = 3; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x, y0 - 4, x1, y1); c.stroke();
              E(x1 + r * .25, y1 + 2, r * .42, r * .2, '#2f7030', -.2); E(x1 + r * .25, y1, r * .42, r * .2, i % 2 ? '#4c9a42' : '#57a84a', -.2); }
          } else if (id === 'cucumber') {
            E(x, y + 2.5, r, r * K, '#3f7d34'); E(x, y, r, r * K, '#5aa446'); E(x, y, r * .8, r * .8 * K, '#d3edb6');
            for (let i = 0; i < 6; i++) { const a = i * 1.047 + rnd(seed); E(x + Math.cos(a) * r * .42, y + Math.sin(a) * r * .42 * K, 1.8, 1, '#a6d089', a); }
          } else if (id === 'kimchi') {
            sh(r * 1.15, r * .45, r * .4);
            [[-.4, 0, .5], [.35, -.15, -.4], [0, -.35, .1]].forEach(([ox, oy, ro]) => { const px = x + ox * r, py = y + oy * r - r * .2;
              E(px, py + 3, r * .75, r * .45, '#8f2618', ro); E(px, py, r * .75, r * .45, '#d24a32', ro); E(px - r * .1, py - r * .05, r * .5, r * .16, '#f4d6ae', ro); E(px + r * .3, py + r * .12, 1.5, 1, '#7a1a10'); E(px - r * .35, py + r * .15, 1.5, 1, '#7a1a10'); });
          } else if (id === 'braisedegg') {
            sh(r * 1.05, r * .45, r * .45); E(x, y - r * .2 + 3.5, r, r * .78, '#5e3818'); E(x, y - r * .2, r, r * .78, '#96643a'); E(x, y - r * .22, r * .8, r * .6, '#f3e6cb');
            E(x + r * .04, y - r * .2, r * .44, r * .36, '#e89a2e'); E(x - r * .08, y - r * .3, r * .16, r * .1, '#f8c66a', -.4);
          } else if (id === 'fruitcut') {
            const pal = [['#f6a04a', '#d07a26', '#ffc98a'], ['#9fd67a', '#6ea84c', '#c9efaa'], ['#f2647a', '#c4405a', '#ffa3b0'], ['#f8e06a', '#d4b236', '#fff2a8']][Math.floor(rnd(seed) * 4)];
            sh(r * 1.2, r * .5, r * .75); c.fillStyle = pal[1]; c.fillRect(x - r, y - r * .35, r * 2, r * 1.15); c.fillStyle = pal[0]; c.fillRect(x - r, y - r * 1.25, r * 2, r * .95); c.fillStyle = pal[2]; c.fillRect(x - r * .75, y - r * 1.1, r * .9, r * .22);
          }
        }

        // ── 烤過的起司：整片融成一灘（跟醬一樣連在一起），焦的地方是邊緣暈開、深淺不一的斑，不是圓點 ──
        function feather(c, x, y, r, rgb, a) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(.55, 'rgba(' + rgb + ',' + a * .55 + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); }
        // 焦斑：一張雜訊圖切成幾層顏色（淺金→褐→深褐），每個披薩長得不一樣；只在起司範圍內露出來
        function noiseTex(baked) {
          S.tex = S.tex || {}; if (S.tex[baked]) return S.tex[baked];
          const w = 480, h = 300, o = doc.createElement('canvas'); o.width = w; o.height = h; const c = o.getContext('2d'), im = c.createImageData(w, h), d = im.data, sd = S.seed || 1;
          const hsh = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7 + sd * 74.7) * 43758.5453; return v - Math.floor(v); };
          const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return (hsh(xi, yi) * (1 - u) + hsh(xi + 1, yi) * u) * (1 - v) + (hsh(xi, yi + 1) * (1 - u) + hsh(xi + 1, yi + 1) * u) * v; };
          const bands = baked === 'burnt' ? [[.4, 214, 150, 62, 215], [.5, 158, 92, 34, 230], [.62, 78, 42, 16, 240]] : [[.55, 228, 170, 82, 190], [.66, 196, 124, 48, 215]];
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const n = vn(x / 46, y / 46) * .55 + vn(x / 19, y / 19) * .3 + vn(x / 8, y / 8) * .15; let k = -1; for (let i = 0; i < bands.length; i++) if (n > bands[i][0]) k = i;
            if (k >= 0) { const q = (y * w + x) * 4, bd = bands[k]; d[q] = bd[1]; d[q + 1] = bd[2]; d[q + 2] = bd[3]; d[q + 3] = bd[4]; }
          }
          c.putImageData(im, 0, 0); return S.tex[baked] = o;
        }
        function drawMelt(c, baked) {   // 起司絲、漢堡的起司片：融成一灘（起司片是橘黃的那灘）
          const ms = S.pcs.filter(p => bakeOf(p.id) === 'cheese'); if (!ms.length) return;
          const R = (p) => p.id === 'mozz' ? 9 + rnd(p.seed) * 6 : 24 + rnd(p.seed) * 6, blob = (arr, add, dy) => { c.beginPath(); arr.forEach(p => { const r = R(p) + add; c.moveTo(p.x + r, p.y / K + dy); c.arc(p.x, p.y / K + dy, r, 0, 6.2832); }); };
          const mz = ms.filter(p => p.id === 'mozz'), ch = ms.filter(p => p.id !== 'mozz');
          c.save(); c.scale(1, K);
          if (ch.length) { c.fillStyle = baked === 'burnt' ? '#a8681c' : '#d99a2a'; blob(ch, 1.5, 3); c.fill(); c.fillStyle = baked === 'raw' ? '#f9d769' : baked === 'burnt' ? '#e3a83c' : '#f4c04a'; blob(ch, 0, 0); c.fill(); }
          if (mz.length) { c.fillStyle = baked === 'burnt' ? '#a8762c' : '#d9b05a'; blob(mz, 1.5, 3); c.fill(); c.fillStyle = baked === 'raw' ? '#fdf3cf' : baked === 'burnt' ? '#e6bd62' : '#fbe6a2'; blob(mz, 0, 0); c.fill(); }
          blob(ms, 0, 0); c.clip();
          ms.forEach(p => { if (rnd(p.seed + 3) > .4) feather(c, p.x - 3, p.y / K - 4, R(p) * .7, '255,250,225', .5); });       // 亮的地方（油亮）
          if (baked !== 'raw') c.drawImage(noiseTex(baked), 40, 60 / K, 320, 200 / K);   // 焦斑：一張雜訊圖切成幾層顏色，只在起司範圍內露出來
          c.restore();
        }
        // 奶油、冰淇淋、奶蓋進烤箱：塌下去化成一灘（同一種顏色連成一片，只有整灘外圈），烤到的地方跟起司一樣用雜訊遮罩上焦糖色
        const MELT_CREAM = { scoop: ['#f6b0c0', '#e58aa0'], ccream: ['#fffdf8', '#d9c6a4'], foam: ['#fff4e0', '#e2d2b0'] };
        function drawCreamMelt(c, baked) {
          const bl = [];   // [x, y, r, 面, 邊]
          S.cream.forEach(s => s.pts.forEach((p, i) => { if (i % 2 && i !== s.pts.length - 1) return; bl.push([p.x, p.y, p.w * .8, s.t.col, s.t.shade]); }));
          S.pcs.forEach(p => { const m = MELT_CREAM[p.id]; if (m) bl.push([p.x, p.y, 20 + rnd(p.seed) * 8, m[0], m[1]]); });
          if (!bl.length) return;
          const groups = {}; bl.forEach(b => { const k = b[3] + '|' + b[4]; (groups[k] = groups[k] || []).push(b); });
          const path = (arr, add, dy) => { c.beginPath(); arr.forEach(b => { const r = b[2] + add; c.moveTo(b[0] + r, b[1] / K + dy); c.arc(b[0], b[1] / K + dy, r, 0, 6.2832); }); };
          c.save(); c.scale(1, K);
          for (const k in groups) { const [col, rim] = k.split('|'); c.fillStyle = rim; path(groups[k], 1.5, 2.5); c.fill(); c.fillStyle = col; path(groups[k], 0, 0); c.fill(); }
          if (baked !== 'raw') { path(bl, 0, 0); c.clip(); c.globalAlpha = baked === 'burnt' ? .95 : .6; c.drawImage(noiseTex(baked), 40, 60 / K, 320, 200 / K); }
          c.restore();
        }
        // 先畫到一張暫存畫布、只在畫到的地方蓋一層顏色，再貼回來（烤過的肉、葉子、水果、麵包變深就靠這個）
        let tintC = null;
        function tinted(c, rgb, a, draw) {
          if (!a) return draw(c);
          const cw = c.canvas.width, ch = c.canvas.height;
          if (!tintC) tintC = doc.createElement('canvas');
          if (tintC.width !== cw || tintC.height !== ch) { tintC.width = cw; tintC.height = ch; }
          const t = tintC.getContext('2d'); t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, cw, ch); t.globalAlpha = 1;
          t.setTransform(c.getTransform()); draw(t);
          t.setTransform(1, 0, 0, 1, 0, 0); t.globalAlpha = 1; t.globalCompositeOperation = 'source-atop'; t.fillStyle = 'rgba(' + rgb.join(',') + ',' + a + ')'; t.fillRect(0, 0, cw, ch); t.globalCompositeOperation = 'source-over';
          c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(tintC, 0, 0); c.restore();
        }
        const TINT = { leaf: [[38, 52, 12], .4, .62], fruit: [[95, 18, 12], .24, .48], meat: [[70, 30, 8], .22, .55], rice: [[175, 115, 35], .3, .55], bun: [[150, 78, 18], .32, .62], other: [[130, 70, 20], .14, .42] };
        const tintA = (m, baked) => TINT[m] ? TINT[m][baked === 'burnt' ? 2 : 1] * (baked === 'raw' ? .35 : 1) : 0;
        function toastCol(col, k) { const r = toRgb(col), d = [70, 30, 10]; return 'rgb(' + r.map((v, i) => Math.round(v + (d[i] - v) * k)).join(',') + ')'; }
        // 烤好的披薩（或任何進過烤箱的面）：奶油塌掉、醬貼回盤面、起司融、料照種類變化
        const NATIVE_BAKE = new Set(['salami', 'mushroom', 'pepper', 'basil']);   // 披薩本來的料，自己會畫烤過的樣子
        function renderBaked(c, now) {
          const bk = S.baked;
          drawSauce(c, now, bk, 0, true);
          drawCreamMelt(c, bk);
          drawMelt(c, bk);
          const pcs = S.pcs.filter(p => { const m = bakeOf(p.id); return m !== 'cheese' && !MELT_CREAM[p.id]; }).sort((a, z) => a.y - z.y);
          const E = (ex, ey, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, 0, 0, 6.2832); c.fill(); };
          pcs.forEach(p => {   // 冰塊化成一灘水、水果旁邊滲一點汁：畫在料底下
            const m = bakeOf(p.id);
            if (m === 'ice') { E(p.x, p.y, 15 + rnd(p.seed) * 6, (15 + rnd(p.seed) * 6) * K, 'rgba(190,226,242,.55)'); E(p.x - 4, p.y - 2, 5, 2, 'rgba(255,255,255,.7)'); }
            else if (m === 'fruit') { const t = tool(p.id), col = p.id === 'blueberry' ? '70,40,110' : p.id === 'cucumber' || p.id === 'pickle' ? '120,150,60' : '170,40,50'; feather(c, p.x + 2, p.y + 2, (t && t.r || 10) * 1.3, col, bk === 'raw' ? .15 : .3); }
          });
          const one = (cc, p, sc) => { cc.save(); cc.translate(p.x, p.y); if (sc) cc.scale(sc, sc); drawAny(cc, tool(p.id), 0, 0, 1, p.seed, bk); cc.restore(); };
          pcs.filter(p => NATIVE_BAKE.has(p.id)).forEach(p => one(c, p));
          ['meat', 'rice', 'other', 'fruit', 'leaf'].forEach(m => {
            const g = pcs.filter(p => !NATIVE_BAKE.has(p.id) && bakeOf(p.id) === m);
            if (g.length) tinted(c, TINT[m][0], tintA(m, bk), cc => g.forEach(p => one(cc, p, m === 'leaf' ? .8 : 0)));   // 葉子烤過縮小一圈
          });
          pcs.filter(p => bakeOf(p.id) === 'dust').forEach(p => {   // 可可粉、肉桂粉：還看得出撒過，但點點糊開、顏色變深
            const rgb = p.id === 'cocoa' ? '52,26,12' : p.id === 'sugar' ? '205,158,88' : '118,58,18';   // 糖粉烤過變焦糖色
            for (let i = 0; i < 7; i++) feather(c, p.x + (rnd(p.seed + i) - .5) * 14, p.y + (rnd(p.seed + i + 5) - .5) * 8, 4.2, rgb, bk === 'raw' ? .6 : .85);
          });
        }
        // ── 整盤畫一次（畫面和「存成樣本」用同一支）──
        function render(c, now) {
          c.clearRect(0, 0, W, H);
          if(st==='ramen')return ramenDraw(c,now);
          if(st==='iron')return ironRender(c,now);if (st === 'cup') return renderCup(c, now);
          if (st === 'coffee') return renderCoffee(c, now);
          if (st === 'burger') return renderBurger(c, now);
          if (st === 'bread') return renderBread(c, now);
          if (st === 'cookie') return COOK.render(c, S.baked);
          drawBase(c, S.baked);
          if (S.baked) return renderBaked(c, now);
          drawSauce(c, now, S.baked, 0);
          if (S.baked) drawMelt(c, S.baked);
          const rs = runs(), maxLv = Math.max(0, ...rs.map(r => r.lv), ...S.pcs.map(p => p.lv), ...S.sauce.map(s => Math.max(...s.pts.map(p => p.lv || 0))));
          for (let lv = 0; lv <= maxLv + 1; lv++) {
            if (lv) drawSauce(c, now, S.baked, lv);     // 抹在奶油上面的醬：跟著奶油的高度畫在它上面
            const here = rs.filter(r => r.lv === lv).sort((a, z) => a.y - z.y); if (st!=='bento'&&here.length) drawCreamLevel(c, here);
            S.pcs.filter(p => p.lv === lv && !(S.baked && p.id === 'mozz')).sort((a,z)=>st==='bento'?boxLayer(a)-boxLayer(z)||a.y-z.y:a.y-z.y).forEach(p => {
              const k = ease((now - p.b) / 300), t = tool(p.id) || {}, sq = k < 1 ? 1 + .25 * Math.sin(k * 3.14) : 1;
              c.save(); c.globalAlpha = Math.min(1, k * 2); c.translate(p.x, p.y - p.lv * LV * .9 - (1 - k) * 34); c.scale(sq * (p.sz || 1), (2 - sq) * (p.sz || 1)); if (st === 'bento' && p.id === 'greens') greensBundle(c, p.seed); else drawAny(c, tool(p.id), 0, 0, 1, p.seed, S.baked); c.restore();
            });
            if(st==='bento'){drawSauce(c,now,false,lv,false,true);if(here.length)drawCreamLevel(c,here)}
          }
        }
        let alive = 0;
        function frame(now) {
          if (!root.isConnected){fx.dispose();return} if(hotPanel.open)fx.sync();
          if(st==='ramen'&&!hotPanel.open&&!doc.hidden)rTick(now);else if(RM)RM.clock=0;
          if (st === 'cup') cupTick(now); else if (st === 'coffee') kTick(now); else if (st === 'bread' && brTick(now)) dirty = true;
          if (dirty || now < alive || st === 'cup' || st === 'coffee') { dirty = false; cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx._px = DPR; render(cx, now); }
          requestAnimationFrame(frame);
        }
        const touch = (ms) => { dirty = true; alive = Math.max(alive, performance.now() + (ms || 0)); };

        // ── 手指 ──
        function pt(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; }
        function addPiece(t, q, jitter) {
          const [x, y] = fit([q[0] + (jitter ? (Math.random() - .5) * jitter : 0), q[1] + (jitter ? (Math.random() - .5) * jitter * K : 0)]);
          const p = { id: t.id, x, y, sz: sizeOf(tool(t.id)), lv: creamTop(x, y) + 1, seed: Math.random() * 1000, b: performance.now() };   // sz＝放下去那一刻的大小，之後調滑桿不動它
          S.pcs.push(p); S.hist.push({ k: 'pcs', o: p }); touch(350); return p;
        }

        // ── 手上那樣料的工具列（花嘴、粗細、撒料範圍和疏密、大小）──
        //   設定各記各的（每種醬、每種料一份），只影響下一筆：放下去那一刻就寫進那一筆的 w／sz，之後再調也不動已經放好的。
        const tools = $('tools'), ring = $('ring');
        let nozzle = 'flower', lastCream = 'custard', layer = 'top';   // layer＝蛋糕現在在弄哪裡：top 表面、fill／plus 兩層內餡
        const NOZ = {
          flower: { name: '點花', d: 'M9.3 8.3A3.3 3.3 0 1 1 14.7 8.3A3.3 3.3 0 1 1 16.4 13.4A3.3 3.3 0 1 1 12 16.6A3.3 3.3 0 1 1 7.6 13.4A3.3 3.3 0 1 1 9.3 8.3ZM12 12h.01', tip: '點一下擠一朵，按住會變大，拖著擠出一排。' },
          ribbon: { name: '花邊', w: 16, d: 'M2 9.5c1.5-3 3.5-3 5 0s3.5 3 5 0 3.5-3 5 0 3.5 3 5 0M2 15.5c1.5-3 3.5-3 5 0s3.5 3 5 0 3.5-3 5 0 3.5 3 5 0', tip: '按住拖出花邊，放開自己收尖。' },
          fine: { name: '細線', w: 6.2, d: 'M2 15c3-7 6-7 9-1s6 5 11-4', tip: '用細線畫圖、寫字，轉彎不會膨起來。' },
        };
        const lineW = {};   // 粗細 %：花邊、細線、每種醬各一格，沒調過＝100
        const SPRAY = [{ name: '稀疏', tap: 3, count: 1, gap: 21 }, { name: '適中', tap: 4, count: 2, gap: 17 }, { name: '密集', tap: 6, count: 3, gap: 13 }];   // 點一下撒幾處、拖的時候每隔多遠撒幾處
        const SPRAY0 = { r: 34, d: 0 }, sprays = {};
        const sizes = {}, SIZE0 = {   // 建議大小 %（檯子 → 料）：照那一檯的盤子看起來剛好的份量，沒列的＝100
          cake: { straw: 220, blueberry: 135, chicken: 240, beef: 220, egg: 185, cheese: 185, bacon: 180, lettuce: 170, terichk: 145, karaage: 155, salmon: 150, tomato: 155, pickle: 145 },
          bento: { karaage: 100, terichk: 190, salmon: 220, tamago: 140, greens: 200, cucumber: 100, kimchi: 130, braisedegg: 140, fruitcut: 120 } };
        const UNIT = { greens: '一撮', terichk: '一排', kimchi: '一小份', braisedegg: '半顆', cucumber: '一片', fruitcut: '一片', salmon: '一塊', karaage: '一塊', tamago: '一塊' };
        const onFace = () => st === 'cake' || st === 'pizza' || st === 'bento';   // 在面上擺的那三檯
        const fillingNow = () => st === 'cake' && layer !== 'top';
        const isPipe = (t) => st === 'cake' && !!t && (surfTool(t) || {}).kind === 'pipe';
        const isSauce = (t) => !!t && !t.grain && (onFace() ? (surfTool(t) || {}).kind === 'sauce' : (st === 'burger' || st === 'coffee') && (t.kind === 'sauce' || t.kind === 'bfill' || (t.kind === 'bg' && !!BSAUCE[t.id])));
        const isSpray = (t) => !!t && onFace() && (surfTool(t) || {}).kind === 'scatter';
        const isLunch = (t) => st === 'bento' && !!t && (t.from === 'bento' || t.prepared) && t.kind === 'piece';
        const canSize = (t) => isLunch(t) || (st === 'cake' && !!t && (t.kind === 'piece' || (t.kind === 'bg' && !!BL[t.id])));
        const lineK = (key) => (lineW[key] || 100) / 100;
        const sauceK = (t) => isSauce(t) ? lineK(t.id) : 1;
        const sizeDef = (t) => (SIZE0[st] || {})[t.id] || 100;
        const sizeOf = (t) => canSize(t) ? (sizes[st + ':' + t.id] || sizeDef(t)) / 100 : 1;
        const sprayOf = (t) => sprays[t.id] || (sprays[t.id] = Object.assign({}, SPRAY0));
        function tipNow() {   // 現在手上這樣怎麼用（提示列平常寫這個）
          const t = tool(pick);
          if (st === 'cookie') return COOK.tip();
          if (st === 'iron') return ironPrompt();
          if (st === 'ramen') return rSprinkling() ? rName(RM.held) + '：點一下撒一撮，拖著繼續撒，虛線是會落在哪裡。' : $('hint').textContent;
          if (fillingNow()) return '夾第' + (layer === 'fill' ? '一' : '二') + '層：點下面的料就換上，每一檯的料都能夾。';
          if (isPipe(t)) return NOZ[nozzle].tip;
          if (isSauce(t)) return t.name + '：拖著淋。粗細只影響下一筆。';
          if (isSpray(t)) return t.name + '：點一下撒 ' + SPRAY[sprayOf(t).d].tap + ' 處，拖著繼續撒，虛線是會落在哪裡。';
          if (st === 'bento' && t && t.grain) return t.name + '：在格子裡拖著鋪，停一下會堆高。';
          if (canSize(t)) return '調的是下一份' + t.name + '的大小，放好的可以直接拖。';
          return ST[st].hint;
        }
        // 一條滑桿：名字＋現在的值、滑桿、照這個設定畫一小筆的預覽、恢復建議值。draw(c, v) 畫在 w×h 的格子裡
        function slider(o) {
          tools.insertAdjacentHTML('beforeend', '<div class="ock-tl"><label>' + o.name + '<output></output></label><input type="range" aria-label="' + o.name + o.what + '" min="' + o.min + '" max="' + o.max + '" step="' + o.step + '" value="' + o.get() + '"><canvas width="' + o.w * 3 + '" height="' + o.h * 3 + '" aria-hidden="true"></canvas><button type="button">' + o.reset + '</button></div>');
          const row = tools.lastElementChild, range = row.querySelector('input');
          const paint = () => {
            const v = o.get(), c = row.querySelector('canvas').getContext('2d'); range.value = v; range.setAttribute('aria-valuetext', o.text(v)); row.querySelector('output').textContent = o.text(v);
            c.setTransform(3, 0, 0, 3, 0, 0); c.clearRect(0, 0, o.w, o.h); o.draw(c, v); $('hint').textContent = tipNow();
          };
          range.oninput = () => { o.set(+range.value); paint(); };
          row.querySelector('button').onclick = () => { o.set(0); paint(); };   // 0＝拿掉自己調的，回到建議值
          paint(); return paint;
        }
        function lineSlider(key, name, draw) { slider({ name, what: '粗細', min: 50, max: 200, step: 10, w: 70, h: 36, reset: '重設', get: () => lineW[key] || 100, set: v => { lineW[key] = v; }, text: v => v + '%', draw }); }
        function sauceUI(t) {
          const cols = flowOf(t), w0 = surfTool(t).w || 10;
          lineSlider(t.id, t.name, (c, v) => { const w = w0 * v / 100; c.lineCap = 'round'; c.lineJoin = 'round'; c.scale(1, K); [1, 0].forEach(i => { c.strokeStyle = cols[i]; c.lineWidth = (w + i * Math.min(w * .46, 4)) * .74; c.beginPath(); c.moveTo(10, 32); c.bezierCurveTo(26, 9, 43, 49, 60, 25); c.stroke(); }); });
        }
        function creamUI(t) { const u = surfTool(t), n = NOZ[nozzle]; if (n.w) lineSlider(nozzle, n.name, (c, v) => ribbon(c, u, Array.from({ length: 62 }, (_, i) => ({ x: i + 4, y: 19 })), nozzle === 'fine', n.w * v / 100)); }
        function sizeUI(t) {
          const lunch = isLunch(t), key = st + ':' + t.id;
          slider({ name: t.name, what: '大小', min: 50, max: 300, step: 10, w: lunch ? 92 : 80, h: lunch ? 49 : 47, reset: '建議', get: () => sizes[key] || sizeDef(t), set: v => { sizes[key] = v; }, text: v => (lunch ? (UNIT[t.id] || '一份') + ' ' : '') + v + '%',
            draw: (c, v) => {
              if (!lunch) return drawAny(c, t, 40, t.id === 'straw' ? 33 : 24, v / 100 * (t.kind === 'bg' ? .38 : t.id === 'straw' ? .4 : Math.min(.67, 8 / (t.r || 14))), 2, false);
              const z = (t.prepared ? Math.min(.42, 36 / t.r) : .48) * v / 100; c.translate(46, 26); c.scale(z, z); if (t.id === 'greens') greensBundle(c, 2); else drawAny(c, t, 0, 0, 1, 2, false);
            } });
        }
        function sprayUI(t) {
          const s = sprayOf(t);
          const paint = slider({ name: '半徑', what: '（' + t.name + '撒多開）', min: 8, max: 64, step: 2, w: 70, h: 36, reset: '重設', get: () => s.r, set: v => { if (v) s.r = v; else { Object.assign(s, SPRAY0); mark(); } showRing(faceMid()); }, text: v => String(v),
            draw: (c, v) => {
              const r = v * .4, rs = st === 'ramen', n = rs ? rGrainCount(t.id, SPRAY[s.d].tap) : SPRAY[s.d].tap; c.beginPath(); c.ellipse(35, 18, r, r * K, 0, 0, Math.PI * 2); c.fillStyle = '#fff7e099'; c.fill(); c.strokeStyle = '#99683f'; c.setLineDash([2, 2]); c.stroke(); c.setLineDash([]);
              for (let j = 0; j < n; j++) { const a = j * 2.4 - .6, d = Math.sqrt((j + .45) / n) * r * .88; if (rs) rGrain(c, t.id, 35 + Math.cos(a) * d, 18 + K * Math.sin(a) * d, j * 2.7, .43); else drawAny(c, t, 35 + Math.cos(a) * d, 18 + K * Math.sin(a) * d, .55, j * 2.7, false); }
            } });
          tools.insertAdjacentHTML('beforeend', '<div class="ock-den"><b>密度</b>' + SPRAY.map((v, i) => '<button type="button" data-den="' + i + '">' + v.name + '</button>').join('') + '</div>');
          const btns = Array.from(tools.querySelectorAll('[data-den]'));
          function mark() { btns.forEach((b, i) => b.setAttribute('aria-pressed', s.d === i)); }
          btns.forEach((b, i) => { b.onclick = () => { s.d = i; mark(); paint(); showRing(faceMid()); }; });
          mark(); showRing(faceMid());
        }
        function toolbar() {   // 手上拿的換了：工具列跟著換
          const t = tool(pick), had = !tools.hidden;
          ring.hidden = true; if (st === 'cookie') { tools.hidden = true; return; } tools.innerHTML = '';
          tools.hidden = fillingNow() || !(st === 'cake' || isSauce(t) || isSpray(t) || canSize(t));
          if (!tools.hidden) {
            if (st === 'cake') tools.innerHTML = '<div class="ock-noz">' + Object.keys(NOZ).map(k => '<button type="button" data-noz="' + k + '" aria-pressed="' + (isPipe(t) && nozzle === k) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + NOZ[k].d + '"/></svg>' + NOZ[k].name + '</button>').join('') + '</div>';
            if (isPipe(t)) { lastCream = pick; creamUI(t); }
            else if (isSauce(t)) sauceUI(t); else if (isSpray(t)) sprayUI(t); else if (canSize(t)) sizeUI(t);
          }
          if (!tools.hidden || had) $('hint').textContent = tipNow();
        }
        tools.addEventListener('click', (e) => {   // 換花嘴；手上不是奶油就換回上次那一種
          const b = e.target.closest('[data-noz]'); if (!b || S.busy) return;
          nozzle = b.dataset.noz; if (!isPipe(tool(pick))) pick = lastCream;
          toolbar(); root.querySelectorAll('.ock-ing').forEach(x => x.classList.toggle('on', x.dataset.id === pick));
        });
        // ── 蛋糕要弄哪裡：表面／內餡①／內餡② ──
        function layersUI() {
          const el = $('layers'); el.hidden = st !== 'cake'; if (el.hidden) return;
          const name = (k) => { const t = tool(S.body[k]); return t ? t.name : '<i class="fa-solid fa-plus"></i> 加一層'; };
          el.innerHTML = [['top', '蛋糕表面', '裝飾'], ['fill', '內餡①', name('fill')], ['plus', '內餡②', name('plus')]].map(([k, a, z]) => '<button type="button" data-layer="' + k + '" aria-pressed="' + (layer === k) + '"><small>' + a + '</small><b>' + z + '</b></button>').join('') +
            (fillingNow() ? '<div class="ock-lay-now"><span>點料就換餡</span><button type="button" data-empty' + (S.body[layer] ? '' : ' disabled') + '>清空這層</button></div>' : '');
        }
        function setInside(id) {
          if (S.body[layer] === id) return;
          S.hist.push({ k: 'body', prev: S.body }); S.body = Object.assign({}, S.body, { [layer]: id }); buildTray(); touch();
        }
        $('layers').addEventListener('click', (e) => {
          if (S.busy) return;
          const b = e.target.closest('[data-layer]');
          if (b) {   // 切過去：料盤直接翻到現在夾的那樣在的那一檯
            layer = b.dataset.layer; const now = tool(S.body[layer]);
            traySrc = layer === 'top' ? 'cake' : now ? foodType(now.id) : layer === 'fill' ? 'cakebody' : 'meat';
            toolbar(); buildTray(); $('hint').textContent = tipNow();
            const on = $('src').querySelector('.on'); if (on) $('src').scrollLeft = Math.max(0, on.offsetLeft - 80);
          } else if (e.target.closest('[data-empty]')) setInside('');
        });
        // ── 撒料：一次撒幾處，落點挑離已經有的遠一點的，不會疊成一坨。整筆算一步（上一步一次退掉）──
        const faceMid = () => st === 'ramen' ? [200, 159 - RM.amount * 6.5] : st === 'cake' ? [237, 133] : st === 'pizza' ? [200, 160] : [200, 146];
        function showRing(q) {
          const rs = st === 'ramen' && rSprinkling(), t = rs ? { id: RM.held } : tool(pick); ring.hidden = !(rs || isSpray(t)) || !!S.baked || !!S.busy; if (ring.hidden) return;
          const r = sprayOf(t).r; Object.assign(ring.style, { left: q[0] / W * 100 + '%', top: q[1] / H * 100 + '%', width: r * 2 / W * 100 + '%', height: r * 2 * K / H * 100 + '%' });
        }
        cv.addEventListener('pointermove', (e) => { if (isSpray(tool(pick))) showRing(fit(pt(e))); });
        ['pointerleave', 'pointercancel', 'pointerup'].forEach(k => cv.addEventListener(k, () => { ring.hidden = true; }));
        function sprayAt(t, q, g, n) {
          if (g.emit) return g.emit(q, n);   // 拉麵的蔥花芝麻自己灑
          const base = Math.random() * Math.PI * 2, mine = S.pcs.filter(p => p.id === t.id);
          for (let i = 0; i < n; i++) {
            let best = null, room = -1;
            for (let j = 0; j < 18; j++) {
              const a = base + j * 2.39996 + i * 1.17, rad = g.r * Math.sqrt((j + .5) / 18), xy = [q[0] + Math.cos(a) * rad, q[1] + Math.sin(a) * rad * K];
              if (!cx.isPointInPath(area, xy[0] * DPR, xy[1] * DPR)) continue;
              let near = g.r * g.r * 4; for (const p of mine) near = Math.min(near, (p.x - xy[0]) ** 2 + ((p.y - xy[1]) / K) ** 2);
              const merit = (mine.length ? near : g.r * g.r - (rad - g.r * .5) ** 2) * (.8 + .2 * Math.random());
              if (merit > room) { best = xy; room = merit; }
            }
            if (g.d === 0 && g.n >= SPRAY[0].tap && room >= 0 && room < Math.min(13, g.r * .7) ** 2) continue;   // 稀疏：這附近已經有了就不再加
            mine.push(addPiece(t, best || q)); S.hist.pop(); g.n++;
          }
        }
        function sprayStart(t, q) { const s = sprayOf(t), v = SPRAY[s.d], g = { k: 'spray', n: 0, r: s.r, d: s.d, left: v.gap }; S.hist.push(g); sprayAt(t, q, g, v.tap); return g; }
        function sprayMove(t, a, b, d, g) {   // 照拖過的距離撒，跟手的快慢無關
          const v = SPRAY[g.d]; if (d < 1.4) return false;
          while (g.left <= d) { sprayAt(t, [a[0] + (b[0] - a[0]) * g.left / d, a[1] + (b[1] - a[1]) * g.left / d], g, v.count); g.left += v.gap; }
          g.left -= d; return true;
        }
        const crowded = (q, t) => S.cream.some(s => s.pts[0].noz === 'flower' && s.t.id === t.id && flowersOf(s.pts).some(p => Math.hypot(p.x - q[0], p.y - q[1]) < 10));   // 同一個位置已經有一朵
        function hitTopping(p, q, t) {   // 按到的是不是這一份（照它畫出來的大小算）
          const own = tool(p.id), z = p.sz || 1;
          if (!canSize(own)) return Math.hypot(p.x - q[0], p.y - p.lv * LV * .9 - q[1]) < (t.r || 8);
          if (isLunch(own)) { const r = z * t.r, [rx, ry] = { greens: [1.24, .6], terichk: [1.02, .69], salmon: [1, .6], cucumber: [1, .72] }[p.id] || [1, own.prepared ? .62 : .82]; return ((q[0] - p.x) / (rx * r)) ** 2 + ((q[1] - p.y + p.lv * LV * .9 + (p.id === 'salmon' ? .22 * r : 0)) / (ry * r)) ** 2 <= 1; }
          const bun = own.kind === 'bg', straw = p.id === 'straw', r = (bun ? BL[p.id].r * .34 : t.r || 12) * z, rx = Math.max(7, r * (straw ? .82 : 1)), ry = Math.max(6, r * (straw ? 1.05 : bun ? .44 : .9));
          return ((q[0] - p.x) / rx) ** 2 + ((q[1] - p.y + p.lv * LV * .9 + (straw ? .39 * r : 0)) / ry) ** 2 < 1;
        }
        function bind() {
          let mode = null, cur = null, last = null, hold = null, t = null;
          cv.onpointerdown = (e) => {
            if(st==='ramen')return rDown(e);if(st==='iron')return ironDown(e); if (st === 'cup') return cupDown(e);
            if (st === 'coffee') return kDown(e);
            if (st === 'burger') return bgDown(e);
            if (st === 'bread') return brDown(e);
            if (S.baked || S.busy) return;
            if (fillingNow()) { $('hint').textContent = '現在在夾內餡：點下面的料換。要裝飾就按「蛋糕表面」。'; return; }
            const raw = tool(pick); t = surfTool(raw); const q = fit(ground(pt(e)));
            if (!t) { $('hint').textContent = raw ? nouse(raw) : '先在下面點一樣料'; return; }
            e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) {}
            last = q; const now = performance.now();
            if (t.kind === 'sauce') {
              fx.hit('pour', .8); mode = 'sauce'; t = Object.assign({}, t, { w: t.w * sauceK(raw) }); cur = { t, pts: [{ x: q[0], y: q[1], w: t.w, b: now, g: 1, lv: creamTop(q[0], q[1]) + 1 }] }; S.sauce.push(cur); S.hist.push({ k: 'sauce', o: cur });
              hold = setInterval(() => { const p = cur.pts[cur.pts.length - 1]; if (p.g < 2.1) { p.g += .05; touch(); } }, 40);       // 停著＝積成一灘
            } else if (t.kind === 'pipe') {
              const noz = st === 'cake' ? nozzle : '', full = 37;
              if (noz) $('hint').textContent = tipNow();
              if (noz === 'flower' && crowded(fit(pt(e)), t)) { $('hint').textContent = '這裡已經有一朵了，往旁邊一點再擠。'; return; }
              fx.hit('pour', .43); mode = 'pipe'; cur = { t, noz, pts: [{ x: q[0], y: q[1], noz, w: noz === 'flower' ? 25 : noz ? NOZ[noz].w * lineK(noz) : t.w, lv: Math.min(noz ? 1 : 6, creamTop(q[0], q[1]) + 1) }] }; S.cream.push(cur); S.hist.push({ k: 'cream', o: cur });
              if (!noz) hold = setInterval(() => { const p = cur.pts[cur.pts.length - 1]; if (p.w < t.w * 1.9) { p.w += .7; touch(); } }, 40);     // 停著＝鼓成一坨
              else if (noz === 'flower') hold = setInterval(() => { const p = cur.pts[0]; if (cur.pts.length === 1 && p.w < full) { p.w += .65; touch(); } }, 40);     // 按住＝這一朵越擠越大
            } else if (t.kind === 'scatter') { mode = 'scatter'; cur = sprayStart(t, q); }
            else {
              const at = pt(e), hit = S.pcs.slice().reverse().find(p => p.id === t.id && hitTopping(p, at, t));
              if (hit) { mode = 'drag'; cur = hit; last = [hit.x - at[0], hit.y - at[1]]; } else { fx.hit('plate', .48); addPiece(t, q); mode = null; }   // 拖的時候記手指跟它差多少，抓邊邊也不會跳
            }
            touch(400);
          };
          cv.onpointermove = (e) => {
            if(st==='ramen')return rMove(e);if(st==='iron')return ironMove(e);if (st === 'cup') return cupMove(e);
            if (st === 'coffee') return kMove(e);
            if (st === 'burger') return bgMove(e);
            if (st === 'bread') return brMove(e);
            if (!mode) return;
            if (mode === 'drag') { const at = pt(e), to = fit([at[0] + last[0], at[1] + last[1]]); cur.x = to[0]; cur.y = to[1]; cur.lv = creamTop(to[0], to[1]) + 1; touch(); return; }
            const q = fit(mode === 'pipe' ? pt(e) : ground(pt(e))), d = Math.hypot(q[0] - last[0], q[1] - last[1]);
            if (mode === 'scatter') { if (sprayMove(t, last, q, d, cur)) last = q; return; }
            if (d < 3) return;
            const n = Math.ceil(d / 3), now = performance.now();
            for (let i = 1; i <= n; i++) {     // 補中間的點，手指劃再快也是連續一條
              const x = last[0] + (q[0] - last[0]) * i / n, y = last[1] + (q[1] - last[1]) * i / n;
              if (mode === 'sauce') cur.pts.push({ x, y, w: t.w, b: now, g: 1, lv: creamTop(x, y) + 1 });
              else cur.pts.push({ x, y, w: cur.noz ? cur.pts[0].w : t.w, lv: cur.pts[0].lv });   // 一筆從頭到尾都在同一層（按下去那一刻決定）；要疊高就放開、在奶油上再按一次
            }
            last = q; touch(400);
          };
          const end = (e) => { if (st === 'ramen') return rUp(e); if (st === 'iron') return mealEnd(e); if (st === 'cup') return cupUp(e); if (st === 'coffee') { kPtr = null; return; } if (st === 'burger') { bgPtr = null; return; } if (st === 'bread') return brUp(); if (st === 'cookie') { COOK.up(e.pointerId, e.type === 'pointercancel'); touch(); return; } clearInterval(hold); mode = null; };
          cv.onpointerup = end; cv.onpointercancel = end;
        }

        // ── 盤面、料盤、按鈕 ──
        function buildTray() {if(st==='cookie')return;layersUI(); if (st==='ramen')return rMenu();if(st==='iron')return ironTools();
          const groups=foodGroups(),srcs=Object.keys(groups);
          if(!groups[traySrc])traySrc = srcs[0];
          $('src').onclick=null;$('src').innerHTML=srcs.map(k=>'<button data-src="'+k+'" class="'+(k===traySrc?'on':'')+'">'+(k==='ready'?'已備好':k===st?'這一檯':foodLabels[k])+'</button>').join('');
          $('src').querySelector('.on')?.scrollIntoView({block:'nearest',inline:'nearest'});
          const PART = { sponge: '胚', fill: '內餡', coat: '外層' }, isOn = (t) => fillingNow() ? S.body[layer] === t.id : t.kind === 'body' ? !!(S && S.body && S.body[t.part] === t.id) : t.kind === 'bflour' ? !!(BR && BR.fl === t.id) : t.id === pick;
          const grpOf = (t) => (t && (t.kind === 'body' ? PART[t.part] : t.grp)) || '';   // 料盤裡分段的小標（蛋糕體：胚／內餡／外層；麵包：麵粉／加料／手／內餡／外面）
          const pan=api.pantry?api.pantry():{},allItems=groups[traySrc];
          const assembling=st==='burger',list=allItems; const badge = (t) => {if(assembling&&t.id in stock)return '<i class="ock-ing-n prepared">×'+available(t.id)+'</i>'; if (t.kind === 'bmix' && BR && BR.mix[t.id]) return '<i class="ock-ing-n">' + BR.mix[t.id] + '</i>'; const g = gardenOf(t.id), n = g ? (pan[g] || 0) : 0; return t.farm ? '<i class="ock-ing-n' + (n ? '' : ' none') + '">' + n + '</i>' : n ? '<i class="ock-ing-n home" title="倉庫裡自家的">自家 ' + n + '</i>' : ''; };   // 後院送來的數量
          $('tray').innerHTML = list.map((t, i, a) => (grpOf(t) && (!i || grpOf(a[i - 1]) !== grpOf(t)) ? '<span class="ock-ing-group">' + grpOf(t) + '</span>' : '') +
            '<button class="ock-ing' + (isOn(t) ? ' on' : '') + (t.farm && !(pan[gardenOf(t.id) || t.id] > 0) ? ' ock-empty' : '') + '" data-id="' + t.id + '"><canvas width="80" height="80"></canvas>' + (traySrc === 'garden' && FARM_NAME[t.id] ? FARM_NAME[t.id] : t.name) + badge(t) + '</button>').join('') +
            (traySrc === 'garden' && !Object.keys(pan).some(k => pan[k] > 0) ? '<span class="ock-ing-group">倉庫還是空的：貼收購單跟宿舍的鄰居收（研發頁「收貨」）</span>' : '');
          $('tray').scrollLeft = 0; if(lastShelf!==traySrc)$('tray').scrollTop=0;lastShelf=traySrc;syncReplace();
          root.querySelectorAll('.ock-ing').forEach(b => {     // 料盤上的小圖也是同一支畫出來的，跟盤子上的長一樣
            const t = tool(b.dataset.id), c = b.firstChild.getContext('2d'); c.scale(2, 2);
            if(t.prepared||traySrc==='ready'){
             b.classList.add('from-heat');if(t.parts)b.title=t.parts.map(ricePart).join('、');cookFood(c,t.id,20,21,.178,.97);return
            }if(assembling&&t.id in stock){b.classList.add('from-heat');b.title='已備好 '+available(t.id)+' 份';cookFood(c,t.id,20,22,.185,.96);return} if (/^c(top|ice|liq|cap)$/.test(t.kind)) return drawCupIcon(c, t);
            if (t.kind === 'kf') return kIcon(c, t);
            if (t.kind === 'bg') return bgIcon(c, t);
            if (t.kind === 'body') return bodyIcon(c, t);
            if (/^b(flour|mix|tool|act|fill|top|wash)$/.test(t.kind)) return brIcon(c, t);
            if (t.kind === 'ice') return COOK.icon(c, t);
            if (t.kind === 'pipe') { const keep = S; S = { cream: [{ t, pts: [] }] }; for (let i = 0; i <= 8; i++) S.cream[0].pts.push({ x: 9 + i * 2.8, y: 24 - Math.sin(i / 8 * 3.14) * 5, w: i === 8 ? 17 : 11, lv: 0 }); const tt = Object.assign({}, t, { w: 11 }); S.cream[0].t = tt; drawCreamLevel(c, runs()); S = keep; }
            else if (t.kind === 'sauce') { c.lineCap = 'round'; [[t.rim, 15, 0], [t.col, 12, 0]].forEach(([col, w, o]) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(11 + o * .3, 24 + o); c.quadraticCurveTo(20, 12 + o, 29, 20 + o); c.stroke(); }); }
            else if (t.id === 'sugar') { const E = (ex, ey, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, 0, 0, 6.2832); c.fill(); };   // 白的放在白鈕上看不到：畫一小堆粉，底下帶影子
              E(20, 29, 13, 4.5, 'rgba(0,0,0,.12)'); E(20, 26, 12, 6, '#e9e2d4'); E(20, 23, 9, 6, '#f4efe5'); E(19, 19.5, 5.5, 4, '#ffffff'); for (let i = 0; i < 8; i++) E(9 + rnd(i) * 22, 28 + rnd(i + 4) * 4, .9, .7, '#d8cfbf'); }
            else if (t.kind === 'scatter') { for (let i = 0; i < 9; i++) drawPiece(c, t.id, 8 + rnd(i) * 24, 12 + rnd(i + 7) * 18, 6, i * 3.3); }
            else if (isLunch(t) && t.id === 'greens') { c.translate(20, 22); greensBundle(c, 2); }
            else drawPiece(c, t.id, 20, t.id === 'straw' || t.id === 'terichk' ? 28 : t.id === 'mintleaf' ? 30 : t.id === 'cloudberry' || t.id === 'dawnberry' ? 27 : 22, Math.min(13, (t.r || 10)), 4);
          });
          yardButton();
        }
        function build(resume) {
          cancelPlateDrag(); fx.hush(); $('tray').className = 'ock-tray'; $('tray').onclick = null; $('src').onclick = null; rPointer = null;
          root.classList.toggle('ramenMode', st === 'ramen'); if (st === 'ramen' && !RM) rInit();
          S = resume === true && lunchDraft ? lunchDraft : { sauce: [], cream: [], pcs: [], hist: [], baked: null, busy: false, seed: Math.random() * 100, body: { sponge: 'sp_vanilla', fill: 'fi_straw', plus: '', coat: 'co_white' } };
          if (st === 'bento') lunchDraft = S;   // 便當放到一半去備料、換檯，回來還在
          if (st === 'burger' && !BG) bgInit(); if (st === 'iron' && !IR) ironInit();
          area = mkArea(); pick = st === 'cake' ? lastCream : null; layer = 'top';
          $('hint').textContent = ST[st].hint;
          if (st === 'bread') brInit();
          if (st === 'cookie') COOK.init(); else COOK.off();
          traySrc = st; if (st === 'bento') { const ready = cookedForTray(); if (ready.length) { traySrc = 'ready'; pick = ready[0].id; } else pick = 'rice'; }
          toolbar(); buildTray();
          if (st === 'coffee') kInit();
          
          if (st === 'cup') cupInit();
          actBar();
          $('oven').classList.remove('on'); $('meter').classList.remove('on'); $('res').classList.remove('on'); $('dish').classList.remove('in-oven'); brGauge();
          const tab = root.querySelector('.ock-st .on'); if (tab) tab.parentElement.scrollLeft = tab.offsetLeft - tab.parentElement.offsetLeft - 60;   // 窄的時候上面那排放不下八檯：捲到現在這一檯
          touch(); api.built();
        }
        function actBar() {   // 下面那排鈕（烤完回來也叫它重排）
          const pizza = st === 'pizza' || st === 'cookie', brd = st === 'bread', ovenGo = pizza || (brd && !(S && S.baked));   // 餅乾跟披薩同一套：送進烤箱、拿出來就試吃
          $('act').innerHTML = '<button class="ock-ghost" data-ok="undo"><i class="fa-solid fa-rotate-left"></i> 上一步</button><button class="ock-ghost" data-ok="clr">重來</button><button data-ok="go">' + (ovenGo ? '<i class="fa-solid fa-fire-burner"></i> 送進烤箱' : '<i class="fa-solid fa-bell-concierge"></i> 完成') + '</button>';
          $('undo').onclick = () => { const h = S.hist.pop(); if (!h) return; if (h.k === 'spray') { if (h.n) S.pcs.splice(-h.n); touch(); return; } if (h.k === 'body') { S.body = h.prev; buildTray(); touch(); return; } const a = S[h.k], i = a.indexOf(h.o); if (i >= 0) a.splice(i, 1); touch(); };
          $('clr').onclick = () => { if (st === 'iron') ironInit(); if (st !== 'burger') return build(); bgInit(); traySrc = 'burger'; refreshFood(); $('hint').textContent = '重新疊，備好的料都放回料盤了。'; };
          if (st === 'iron') $('undo').onclick = ironUndo;
          if (st === 'cookie') $('undo').onclick = () => { if (!S.busy) COOK.undo(); };
          if (st === 'coffee') $('undo').onclick = kUndo;
          if (st === 'burger') { $('undo').onclick = () => { bgUndo(); refreshFood(); $('hint').textContent = '退回上一步，用掉的備料也放回料盤。'; }; $('go').insertAdjacentHTML('beforebegin', '<button class="ock-ghost" data-ok="toast"><i class="fa-solid fa-fire-burner"></i> 烤一下</button>'); $('toast').onclick = toastBurger; }
          if (st === 'burger' || st === 'iron' || st === 'bento') { $('go').insertAdjacentHTML('beforebegin', '<button class="ock-ghost ock-prep" data-ok="prep"><i class="fa-solid fa-fire-burner"></i> 備料檯</button>'); $('prep').onclick = () => openHot(); }
          if (st === 'cup') { $('undo').innerHTML = '<i class="fa-solid fa-rotate-left"></i>'; $('undo').onclick = cupUndo; $('go').insertAdjacentHTML('beforebegin', '<button class="ock-ghost" data-ok="shk"><i class="fa-solid fa-arrows-left-right"></i> 搖一搖</button>'); $('shk').onclick = cupShakeToggle; }
          if (brd) {   // 麵包：送進烤箱 → 拿出來之後可以切開看、撒糖粉，再按完成
            $('undo').onclick = brUndo;
            if (S.baked) { $('go').insertAdjacentHTML('beforebegin', '<button class="ock-ghost' + (BR.cut ? ' on' : '') + '" data-ok="cutv"><i class="fa-solid fa-eye"></i> ' + (BR.cut ? '合起來' : '切開看') + '</button>'); $('cutv').onclick = () => { BR.cut = !BR.cut; actBar(); touch(); }; }
          }
          $('go').onclick = () => { if (!api.can()) return; if(!ovenGo)fx.hit('plate'); if (pizza) bake(); else if (brd && !S.baked) brBake(); else api.done(); };   // 空盤、錢不夠先講；做好交給外面扣錢、試吃
          yardButton();
          if(st==='ramen')rButtons();
        }
        root.addEventListener('click', (e) => {
          const b = e.target.closest('.ock-ing');
          if (b) {
            const t = tool(b.dataset.id);
            if (t && t.kind === 'body' && !fillingNow()) {   // 蛋糕體：點一下就換，手上拿的料不變
              if (S.busy || S.body[t.part] === t.id) return;
              S.hist.push({ k: 'body', prev: Object.assign({}, S.body) }); S.body = Object.assign({}, S.body, { [t.part]: t.id });
              $('hint').textContent = { sponge: '胚換成', fill: '內餡換成', coat: '外層抹面換成' }[t.part] + '「' + t.name + '」'; buildTray(); touch(); return;
            }
            if (t && t.farm && !((api.pantry ? api.pantry() : {})[gardenOf(t.id) || t.id] > 0)) { $('hint').textContent = '倉庫裡沒有' + (FARM_NAME[gardenOf(t.id)] || t.name) + '：貼收購單跟宿舍的鄰居收（研發頁「收貨」）'; return; }
            if (fillingNow()) { if (!S.busy && insideOk(t)) setInside(t.id); return; }
            if (t && st === 'bread' && brClick(t)) return;   // 後院才有的料，沒送來就拿不到
            pick = b.dataset.id; toolbar(); root.querySelectorAll('.ock-ing').forEach(x => x.classList.toggle('on', x === b));
            if (st === 'bento' && yardRaw(pick)) $('hint').textContent = t.name + '：點便當直接擺，或按「下鍋炒」再加別的菜。';
            if (st === 'burger') { syncReplace(); $('hint').textContent = pick in stock ? (isSide(pick) ? '點盤子擺上' + readyLabel(pick) + '。' : '點漢堡疊上' + readyLabel(pick) + '，趁熱加起司會融化。') : pick === 'bunT' ? '點漢堡，蓋上麵包。' : isSauce(t) ? tipNow() : '點漢堡加上' + t.name + '。'; }
            if (st === 'bread') { brPicked(t); touch(); }
            yardButton();
          }
          const sc = e.target.closest('[data-src]'); if (sc) { traySrc = sc.dataset.src;
 if(st==='bento'&&traySrc==='ready'){pick=cookedForTray()[0]?.id;toolbar()}
 buildTray(); }
          const s = e.target.closest('[data-st]'); if (s) { if (S && S.busy) return;if(s.dataset.st===st&&['cookie','ramen','bento','iron'].includes(st))return; if(st==='burger'&&s.dataset.st==='burger'){traySrc='burger';buildTray();return} if (api.locked(s.dataset.st)) { api.unlock(s.dataset.st); return; } st = s.dataset.st; root.querySelectorAll('[data-st]').forEach(x => x.classList.toggle('on', x === s)); build(st==='bento');if(!fromPass&&((st==='burger'&&!BG.ops.length)||(st==='iron'&&(plateHeat<1||(!IR.items.length&&(!ironMenu().some(k=>ironCuts.includes(k))))))))openHot(); }
        });
        // 做好的這一盤 → 一張去背圖（封面和端盤子用同一張）
        let snapping = false;   // 存照片的那一下：旁邊的鋼杯這種「工具」不入鏡
        function snapshot() { const o = doc.createElement('canvas'); o.width = W * 2; o.height = H * 2; const c = o.getContext('2d'); c.scale(2, 2); c._px = 2;
          if (hotPanel.open && hViews) { c.fillStyle = '#d59154'; c.fillRect(0, 0, W, H); c.drawImage(hb[Math.max(0, hb.findIndex(b => b.classList.contains('sel')))].firstChild, 20, 0, 360, 300); return o; }   // 人在備料檯：做菜縮時拍正在顧的那個爐子
          snapping = true; render(c, performance.now() + 9999); snapping = false; return o; }
        function finish() { api.done(); }
        function hotArt(c){
 const tau=2*Math.PI,sin=Math.sin,cos=Math.cos,ink='#58311f';
 const shade=(y,h,...cols)=>{let g=c.createLinearGradient(0,y,0,y+h);cols.forEach((v,i)=>g.addColorStop(i/(cols.length-1),v));return g};
 function fill(col,edge,w=2){if(col){c.fillStyle=col;c.fill()}if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke()}}
 function circ(x,y,w,h,col,edge,l,rot=0){c.beginPath();c.ellipse(x,y,w,h,rot,0,tau);fill(col,edge,l)}
 function rect(x,y,w,h,r,col,edge,l){c.beginPath();c.roundRect(x,y,w,h,r);fill(col,edge,l)}
 function line(x,y,u,v,col,w=2){c.beginPath();c.moveTo(x,y);c.lineTo(u,v);fill(null,col,w)}
 function curve(s,col,edge,w=2){let p=new Path2D(s);if(col){c.fillStyle=col;c.fill(p)}if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke(p)}return p}
 function at(x,y,sx,sy,a,f){c.save();c.translate(x,y);c.rotate(a);c.scale(sx,sy);f();c.restore()}
 let seed=27;function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647}
 c.lineCap='round';c.lineJoin='round';
 function leaf(x,y,a,s){at(x,y,s,s,a,()=>{circ(0,0,12,6,'#46713e','#324e2c',1);circ(-1,-2,10,3,'#87a73a');line(-10,0,9,0,'#bfd662',1)})}
function cutlet(id,p){
 const heat=Math.min(p,1),char=p>1,edge=char?'#341612':'#703017';
 const tint=(a,b)=>char?'#522516':mix(a,b,heat);
 function season(n=90){
 for(let j=0;j<n;j++){const x=rnd()*190-95,y=rnd()*118-59,r=rnd()*1.9+.5;circ(x,y,r,r*.7,j%3?'#60211152':'#fff1baab')}
 }
 function searMarks(gap,w,tilt){
 if(heat<.24)return;
 c.save();c.globalAlpha*=Math.min(1,(heat-.24)*1.7);
 for(let j=-5;j<=5;j++){
 const x=j*gap;
 line(x-tilt,-68,x+tilt,68,'#5e2412ad',w);
 line(x-tilt+4,-68,x+tilt+4,68,'#ffc67288',1.8)
 }c.restore()
 }
 function fillet(path,col,side,detail){
 at(0,11,1,1,0,()=>curve(path,side,edge,3));
 at(0,6,1,1,0,()=>curve(path,side));
 c.save();c.clip(curve(path,col,edge,3.4));detail();c.restore()
 }
 if(id==='porkChop'){
 const path='M-84 -24 Q-57 -62 -11 -54 C21 -47 52 -53 79 -32 Q104 -10 81 21 Q67 53 27 49 C-7 45 -30 62 -64 38 Q-102 16 -84 -24Z';
 fillet(path,shade(-53,106,tint('#f59a94','#edaa5e'),tint('#ffc1b0','#df8843'),tint('#f39084','#b35c2c')),tint('#ce6463','#91421c'),()=>{
 curve(path,null,tint('#fff1d6','#fbbc71'),13);
 curve('M-90 -26 Q-61 -5 -68 25 M-66 16 Q-50 -12 -20 -10 M-26 -10 Q-7 -16 0 -47 M-19 -10 Q9 2 25 50',null,tint('#ffd9c8','#ffb969'),3);
 curve('M-81 18 C-17 82 37 7 94 23',null,tint('#ffe5c8','#ffcf85'),11);
 season(142);searMarks(32,5,30)
 });
 if(heat>.76&&!char){leaf(33,-13,-.32,.9);leaf(17,-15,.48,.8)}
 }else if(id==='grillThigh'){
 const path='M-90 -14 Q-88 -45 -59 -40 Q-29 -66 2 -48 Q38 -59 62 -32 Q100 -32 86 7 Q98 32 62 37 Q44 63 10 45 Q-19 60 -41 39 Q-74 48 -76 22 Q-99 10 -90 -14Z';
 fillet(path,shade(-45,94,tint('#ffdebb','#ffce61'),tint('#ffc7a9','#d9781e'),tint('#ed9a81','#a03b14')),tint('#db8667','#ad531d'),()=>{
 curve(path,null,tint('#ffebc3','#ab4817'),10);
 for(let j=0;j<210;j++){const x=rnd()*180-90,y=rnd()*96-48,r=1+rnd()*4;circ(x,y,r,r*.67,j%3?'#ad4a1344':'#ffec9a93')}
 for(let j=-2;j<=2;j++)at(j*29,0,1,1,-.2,()=>{curve('M-8 -26 Q4 0 -6 29 Q-14 4 -8 -26',tint('#dc8f66','#79270e'));curve('M-11 -17 Q-5 2 -10 24',null,'#ffdb85aa',2)});
 season()
 });
 if(heat>.68&&!char)for(let j=0;j<12;j++)circ(rnd()*95-43,rnd()*38-24,2.8,1.3,'#ffebbd',null,1,rnd()*3)
 }else if(id==='lambChop'){
 for(const [x,y,ang] of [[-29,-14,-.24],[22,14,-.54]])at(x,y,1,1,ang,()=>{
 curve('M-5 -9 Q37 -3 64 -21 Q75 -34 81 -26 Q91 -27 88 -14 Q86 -7 72 -12 Q35 9 5 15Z','#ffe5b9','#894820',3);
 line(31,-3,69,-18,'#fff8d9',4);
 const path='M-54 -19 Q-37 -44 -4 -31 Q22 -27 36 -5 Q40 16 8 28 Q-24 42 -52 20 Q-67 4 -54 -19Z';
 fillet(path,tint('#c44e56','#a84720'),tint('#9c3436','#612312'),()=>{
 curve(path,null,tint('#ffdcab','#f7b755'),12);season(175);searMarks(18,4,31);
 });
 if(heat>.69&&!char){line(-35,-14,-1,7,'#3c5c23',2);for(let j=0;j<5;j++){line(j*6-33,j*4-13,j*6-35,j*4-23,'#648335',3);line(j*6-31,j*4-11,j*6-42,j*4-9,'#81943b',3)}}
 })
 }else if(id==='salmonCut'){
 const path='M-92 19 L-63 -40 Q-57 -48 -39 -47 L82 -26 Q97 -24 90 -11 L60 38 Q55 48 40 46 L-82 28 Q-96 27 -92 19Z';
 fillet(path,shade(-40,84,tint('#ff7550','#ff9f58'),tint('#ff9972','#ffbf80'),tint('#ea592d','#df6528')),'#5e5748',()=>{
 for(let j=-5;j<=5;j++)at(j*16,-6,1,1,.17,()=>curve('M2 -64 Q-12 -12 0 0 Q10 12 -12 65',null,'#ffe1b5',3.3));
 curve(path,null,tint('#ffbc90','#a64017'),7);season(75)
 });
 if(heat>.7&&!char)at(36,-2,.94,.72,.26,()=>{
 circ(0,0,24,24,'#f7ca27','#ab5e15',2);circ(0,0,19,19,'#ffdb42','#fff8c4',3);
 for(let j=0;j<8;j++)line(0,0,18*cos(j*tau/8),18*sin(j*tau/8),'#fff8c4',2);leaf(-25,13,-.44,1)
 })
 }else if(id==='brat'){
 for(const [y,ang] of [[-23,.12],[18,-.06]])at(0,y,1,1,ang,()=>{
 for(const [w,dy,col] of [[43,3,edge],[38,2,tint('#ca7756','#883212')],[33,-2,tint('#e69472','#c35420')],[18,-7,tint('#efb18d','#dc7034')],[5,-12,'#ffdb94a6']]){
 curve('M-68 '+dy+' Q0 '+(dy+23)+' 68 '+dy,null,col,w)}
 for(let j=-2;j<=2;j++)at(j*25,10-j*j*1.5,1,1,.47,()=>{circ(0,-2,4,14,edge);circ(-2,-3,2.7,11,tint('#ffceb3','#ffb965'))})
 })
 }
}

 function food(id,x,y,scale,p,ang=0,img,depth=9){
 seed=682;const burnt=p>1,raw=p<.1;
 at(x,y,scale,scale,ang,()=>{
if(['porkChop','grillThigh','lambChop','salmonCut','brat'].includes(id))return cutlet(id,p);
 if(id==='fries'){
 for(let j=0;j<23;j++){let xx=(rnd()-.5)*115,yy=(rnd()-.5)*51;
 at(xx,yy,1,1,(rnd()-.5)*2.65,()=>{let l=54+rnd()*44;rect(-l/2,-5,l,13,3,burnt?'#6f2b0c':mix('#eab666','#dc720e',p),'#9c501c',1.4);rect(-l/2,-6,l-3,9,2,burnt?'#ab5111':mix('#fff3b4','#ffbd22',p));line(2-l/2,-4,l/2-7,-4,'#fff8cbad',2)})}
 return}
 let steak=id==='steak',ch=id==='chicken';
 let path=steak?'M-97 1 C-98 -36 -52 -62 -15 -57 C21 -53 22 -33 70 -30 C121 -21 107 38 57 49 C29 57 16 51 -12 58 Q-94 72 -97 1Z':ch?'M-94 -10 Q-99 -37 -70 -37 Q-49 -66 -19 -53 Q10 -66 35 -47 Q76 -55 80 -24 Q110 -3 91 18 Q91 41 61 43 Q42 68 0 55 Q-24 69 -49 47 Q-83 54 -85 30 Q-106 15 -94 -10Z':'M-89 0 a89 55 0 1 0 178 0 a89 55 0 1 0 -178 0';
 const col=burnt?'#532315':ch?mix('#ffe9ab','#ed8623',p):mix('#ea7162','#93411e',p);
 
 if(depth>9){
   const sh=ch?['#b05212','#dd7d20','#8f3c11']:['#6e2b18','#863918','#4e2114'];
   const band=new Path2D(),face=new Path2D(path);
   for(let z=0;z<depth+1;z++)band.addPath(face,new DOMMatrix().translate(0,Math.min(z,depth)));
   c.save();c.strokeStyle=ink;c.lineWidth=2.6;c.stroke(band);c.clip(band);
   rect(-110,-64,220,168,0,shade(15,64,...sh));
   const saved=seed;seed=313;
   for(let j=0;j<430;j++){
     const xx=rnd()*200-100,yy=rnd()*83;
     circ(xx,yy,.5+rnd()*1.8,.6+rnd()*1.8,rnd()<.5?'#ffd58159':'#36140e62')
   }
   seed=saved;c.restore();
 }else at(0,9,1,1,0,()=>curve(path,ch?'#a95117':raw?'#a63534':'#6c2a16',ink,3));
 c.save();c.clip(curve(path,col,ch?'#b25b27':raw?'#ab4231':'#723019',4));
 if(steak){curve('M-92 -26 Q-54 -64 -23 -19 T66 -19 M-24 -18 Q-6 21 -50 68 M-24 -18 Q-56 17 -84 10',null,p>.45?'#dd8a4a':'#ffd4b6',6);curve(path,null,p>.45?'#f0ad57':'#ffe0b1',15)}
 for(let j=0;j<(ch?510:245);j++){let a=rnd()*206-103,b=rnd()*120-60,d=ch?rnd()*4+1:rnd()*2.6;circ(a,b,d,d*.8,rnd()>.55?ch?'#a73d0d66':'#54191140':ch?'#fff1a995':'#ffcc9b88')}
 if(!ch&&p>.16){c.globalAlpha*=Math.min(1,p);for(let j=-6;j<=6;j++){let t=j*29;line(t-50,-70,t+45,70,'#45150ed4',7);line(t-44,-70,t+51,70,'#ffa65891',3);if(steak)line(t+50,-70,t-45,70,'#511d12ad',5)}}
 c.restore();if(steak&&p>.7){leaf(-25,-7,.4,1);leaf(-7,-10,-.5,1);rect(-25,-24,30,20,4,'#ffe079','#b27c33',1.5);rect(-23,-23,26,13,3,'#fff1b4')}
 })}
 function plate(id,p=0){circ(91,58,80,36,'#71321733');circ(90,52,80,37,'#bd9870',ink,1.5);circ(90,48,81,37,'#fffdf0','#ae7a4d',1.8);circ(90,48,74,32,null,'#59917d',1.8);circ(90,48,65,27,shade(20,55,'#dbc7a8','#fff7df'));food(id,90,41,.62,p,-.08)}
 function backdrop(i){
 seed=52+i;rect(0,0,360,330,0,'#eee8cf');
 for(let k=-1;k<4;k++)for(let j=-1;j<6;j++){
 let x=j*72+(k%2)*36,y=3+k*37;rect(x+1,y,70,35,5,['#9bb9a5','#a8c6b1','#a1c3af','#b2cbb4'][Math.floor(rnd()*4)]);line(x+7,y+3,x+64,y+3,'#ffffff59',2);line(x+7,y+33,x+65,y+33,'#37665130')}
 rect(0,0,360,95,0,shade(0,95,'#69331e36','#fff5bc00','#41301854'));
 rect(0,95,360,18,0,'#8d502d');rect(0,98,360,9,0,'#d49151');rect(0,111,360,219,0,shade(111,219,'#bc7640','#f5c482','#d59154'));
 for(let j=0;j<5;j++){line(0,112+47*j,360,112+47*j,'#79432855');line(0,114+47*j,360,114+47*j,'#ffe1a180')}
 for(let j=0;j<90;j++){let x=rnd()*360,y=114+rnd()*215;line(x,y,x+5+rnd()*40,y,'#8e4a221c',1.2)}
 circ(185,255,166,37,'#62270f33');
 if(i<2){
 rect(0,15,360,8,0,'#65402e');rect(0,16,360,3,0,'#f2bc7b');
 for(let j=0;j<3;j++){let x=(i?220:42)+j*43;line(x,18,x,62,ink,7);line(x,17,x,50,'#c58241',4);circ(x,19,5,5,'#f8d088',ink);if(j===0){rect(x-14,47,28,35,5,'#e7e8d9','#5b4331');for(let k=-1;k<=1;k++)line(x+k*7,56,x+k*7,73,'#817468',3)}else{circ(x,66,14,19,j===1?'#b56d37':'#dbdfcf',ink);circ(x-2,64,10,14,j===1?'#e99e4c':'#a6b5ab')}}
 const base=i?34:265;
 for(let j=0;j<2;j++){let x=base+j*40;rect(x,52,34,61,7,shade(52,61,'#ffeacf','#ab6d40'),ink);rect(x+3,45,28,12,5,'#875034',ink);rect(x+1,68,32,28,1,'#fff4d9');circ(x+16,82,6,7,j?'#354c37':'#c35029')}
 let x=i?131:200;rect(x-26,71,52,44,10,'#d48050',ink);rect(x-28,67,56,12,5,'#f3ae76',ink);for(let j=0;j<17;j++)leaf(x+(rnd()-.5)*58,38+rnd()*31,rnd()*3,1.35)
 }
 }
 function base(color){
 rect(27,213,306,72,16,ink);rect(14,166,332,110,21,shade(224,57,color,'#572d1d'),ink,3);
 rect(20,225,320,44,14,color,'#532b1e',2);
 for(let x of [49,311]){circ(x,249,16,16,'#49271a');circ(x,246,14,14,shade(232,28,'#ffedce','#aa8059'),ink);circ(x,246,10,10,'#353435',ink);line(x,237,x,243,'#fffad4',3)}
 for(let k=0;k<4;k++)rect(80+9*k,239,5,14,2,'#4d2d22aa')
 circ(263,246,6,6,'#ffad36',ink);circ(261,244,2,2,'#fffad9')
 }
 function grill(){
 base('#bd5136');
 let p='M21 230 Q6 227 11 201 L33 104 Q36 89 56 89 L304 89 Q324 89 327 104 L349 201 Q354 227 339 230 Z';
 curve(p,shade(89,144,'#83786b','#2d2827','#64554d'),'#37241f',4);
 c.save();c.clip(curve('M27 211 L47 104 L313 104 L333 211Z','#272326','#b2987d'));
 for(let j=-10;j<=10;j++){let x=j*15;line(180+x,103,180+x*1.2,215,'#534745',9);line(178+x,103,178+x*1.2,215,'#9e8b76',1.6)}
 c.restore();line(40,220,320,220,'#d2b59c',2);
 for(let x of [3,333])rect(x,134,24,50,7,'#403531','#2b211e',3);
 }
 function fryer(){
 base('#458778');rect(39,69,282,83,12,shade(69,60,'#eee2ca','#acb6a8','#84887c'),'#4c3d32',3);rect(50,78,260,23,6,'#47433a');for(let j=0;j<9;j++)line(64+j*12,85,64+j*12,94,'#b3aca0',4);
 for(let x of [242,265,288])circ(x,89,6,6,x===242?'#ffa428':'#89b974',ink,1.5)
 curve('M26 229 Q4 229 12 203 L32 120 Q35 106 54 106 H306 Q325 106 328 120 L348 203 Q356 229 334 229Z',shade(106,123,'#e5e3cd','#858f84','#fff7db'),'#46352a',3)
 rect(38,117,284,100,12,shade(117,100,'#70411f','#d2850e','#e9a228'),'#685136',4);
 }
 function basket(d){
 rect(57,111+d,246,90,10,'#ffefa425','#554836',5);rect(57,111+d,246,90,10,null,'#fff4d6',2.5);
 for(let i=0;i<21;i++)line(62+i*11.8,116+d,62+i*11.8,196+d,'#68492da6',1.6);
 for(let i=0;i<7;i++)line(59,122+i*12+d,300,122+i*12+d,'#fff4c2aa',1.6);
 }
 function handle(d){for(let x of [164,196]){line(x,201+d,180,226+d,'#57483d',8);line(x,201+d,180,226+d,'#e5dfc9',4)}rect(163,217+d,34,54,9,'#3d322a',ink,3);rect(167,218+d,25,47,8,'#525047');line(171,224+d,171,257+d,'#868578',3)}
 return {rect,circ,line,curve,food,plate,backdrop,grill,fryer,basket,handle,at}
}
const hotNames={steak:'牛排',porkChop:'厚切豬排',grillThigh:'雞腿排',lambChop:'羊排',salmonCut:'鮭魚排',brat:'德式香腸',chicken:'炸雞排',beef:'漢堡肉排',egg:'太陽蛋',bacon:'培根',fries:'薯條',pepN:'黑胡椒麵',mushN:'蘑菇麵',friedrice:'炒飯',karaage:'炸雞塊',wing:'炸雞翅',terichk:'照燒雞腿',tamago:'玉子燒',greens:'炒青菜'};
const hotMethods={
 grill:['beef','steak','porkChop','grillThigh','lambChop','salmonCut','brat','terichk'],
 fry:['fries','chicken','karaage','wing'],
 pan:['bacon','egg','tamago'],
 stir:['pepN','mushN','friedrice','greens']
};
const cookMethod=Object.fromEntries(Object.entries(hotMethods).flatMap(([method,ids])=>ids.map(id=>[id,method])));
const hotSlots=Object.fromEntries(Object.keys(hotNames).map(id=>[id,({grill:0,fry:1,pan:2,stir:2})[cookMethod[id]]]));

const batches=new Set();let fromPass=false,plateHeat=0;
let IR=null;
let heldFood=null,moving=null,trayDrag=null;
const irDims={rice:[65,36],grainrice:[65,36],friedrice:[65,36],karaage:[23,18],wing:[45,24],terichk:[62,41],greens:[33,21],kimchi:[23,18],cucumber:[16,12],fruitcut:[13,14],braisedegg:[22,17],tamago:[25,19],steak:[78,46],porkChop:[68,40],grillThigh:[68,40],lambChop:[68,42],salmonCut:[64,37],brat:[67,37],chicken:[71,41],pepN:[84,44],mushN:[84,44],bacon:[53,24],egg:[42,25],cornside:[31,22],broc:[30,25]};
const irZone=(x,y)=>Math.hypot((x-200)/167,(y-193)/80)<=1;
function fittedFood(k,x,y){
 if(sauceIds.includes(k))return {id:k,x,y};
 const [w,h]=irDims[k],rx=160-w*.87,ry=76-h*.85;
 const z=Math.max(1,Math.hypot((x-200)/rx,(y-193)/ry));
 return {id:k,x:200+(x-200)/z,y:193+(y-193)/z}
}
function saveIron(){IR.history.push(IR.items)}



function drawMeal(c,it){
 const {id,x,y}=it,a=hotArt(c);
 if(yardDishes.has(id))return cookFood(c,id,x,y,tool(id).grain?.72:.4,1);
if(sauceIds.includes(id))return drizzle(c,id,it.path||[[x,y]]);
 if(plateLunch.includes(id))return lunchArt(c,id,x,y,it.seed);
 if(noodle(id)){
ironPasta(c,x,y,sauceFor(id),1,8);
 for(let j=0;j<19;j++)a.rect(x+Math.cos(j*2.1)*Math.sqrt(j)*15,y-2+Math.sin(j*2.1)*Math.sqrt(j)*7,5,3,1,'#79a638','#325225',.55)
 }else if(id==='wing')wingArt(c,x,y,.51,1);else if(ironCuts.includes(id))a.food(id,x,y,id==='steak'?.79:.72,.97,-.15);
else if(id==='bacon')rashers(c,x,y,.73,.98);else ironSide(c,id,x,y,{broc:.84,cornside:.91,egg:.93}[id]);
}

function serveIron(k,x,y,original=null){
 saveIron();
 const rest=IR.items.filter(it=>it!==original);
 if(k){
   const p=sauceIds.includes(k)?{id:k,x,y,path:[[x,y]]}:fittedFood(k,x,y);
p.seed=original?.seed??Math.random()*90;
 if(staple(k))rest.splice(rest.findLastIndex(it=>staple(it.id))+1,0,p);
   else rest.push(p)
 }
 IR.items=rest;

 if(original)heldFood=null;
 moving=null;ironTools();fx.hit('plate',k?1:.55)
}
function ironTrayButton(b,k){
 const qty=IR.items.filter(it=>it.id===k).length,placed=qty>0;b.dataset.qty=qty;
 b.classList.toggle('laid',placed);
 b.classList.toggle('on',heldFood===k);
 b.setAttribute('aria-pressed',String(heldFood===k));
 b.title=ixLabels[k]+' · 已放 '+qty+' 份，點選可連續加料';
 b.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return;
 b.setPointerCapture(e.pointerId);
 trayDrag={k,x:e.clientX,y:e.clientY,id:e.pointerId}
 };
 b.onpointermove=e=>{
 const d=trayDrag;if(!d||e.pointerId!==d.id)return;
 if(!d.ghost&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>7){
 const v=d.ghost=doc.createElement('canvas');v.width=156;v.height=126;v.className='ironFloat';v.getContext('2d').drawImage(b.firstChild,0,0);root.appendChild(v)
 }
 if(d.ghost){
 d.ghost.style.left=e.clientX+'px';d.ghost.style.top=e.clientY+'px';
 d.hover=irZone(...pt(e));d.ghost.hidden=d.hover;
 d.pos=d.hover?fittedFood(k,...pt(e)):null;touch()
 }
 };
 b.onpointercancel=()=>{trayDrag?.ghost?.remove();trayDrag=null;touch()};
 b.onpointerup=e=>{
 const d=trayDrag;if(!d||d.id!==e.pointerId)return;
 const dragged=!!d.ghost;b.onpointercancel();
 if(dragged){const q=pt(e);if(irZone(...q)){heldFood=null;serveIron(k,...q)}return}
 choose()
 };
 function choose(){heldFood=k;cv.style.cursor=heldFood?'crosshair':'grab';ironTools()}
 b.onclick=e=>{e.stopPropagation();if(e.detail===0)choose()}
}
function mealStart(e,x,y){
 if(!irZone(x,y)||moving)return;
 if(sauceIds.includes(heldFood)){
   cv.setPointerCapture(e.pointerId);
   moving={id:e.pointerId,stroke:{id:heldFood,x,y,path:[[x,y]]}};fx.hit('pour');touch();return
 }
 const item=IR.items.findLast(it=>{
  if(it.path)return false;
 const [w,h]=irDims[it.id];return Math.hypot((it.x-x)/w,(it.y-y)/h)<1.07
 });
 if(!heldFood&&!item){$('hint').textContent='先選食材就能連續加料，也可以直接從料盤拖進來。';return}
 cv.setPointerCapture(e.pointerId);
 moving={k:item?.id||heldFood,item,dx:item?item.x-x:0,dy:item?item.y-y:0,x,y,id:e.pointerId,dragged:false,pos:null};
 cv.style.cursor='grabbing';touch()
}
function mealEnd(e){
 const m=moving;if(!m||e.pointerId!==m.id)return;
 moving=null;cv.style.cursor=heldFood?'crosshair':'grab';touch();
 if(e.type==='pointercancel')return;
 const [x,y]=pt(e);
 if(m.stroke){saveIron();IR.items=IR.items.concat(m.stroke);ironTools();return}
 if(!m.dragged&&Math.hypot(x-m.x,y-m.y)<4){
   if(heldFood&&irZone(x,y))serveIron(heldFood,x,y);
   return
 }
 if(irZone(x,y))serveIron(m.k,x+m.dx,y+m.dy,m.item);
 else if(m.item)serveIron(null,0,0,m.item)
}
function mealDraw(c){
 const overlay=snapping?null:(moving?.pos||trayDrag?.pos);
 const lifted=overlay&&moving?.item;
 for(const it of IR.items)if(!it.path&&it!==lifted)drawMeal(c,it);
 for(const it of IR.items)if(it.path)drawMeal(c,it);
 if(moving?.stroke&&!snapping)drawMeal(c,moving.stroke);
 if(overlay){c.save();c.globalAlpha=.86;c.shadowColor='#32190755';c.shadowOffsetY=8;c.shadowBlur=8;drawMeal(c,overlay);c.restore()}
}
function cancelPlateDrag(){trayDrag?.ghost?.remove();trayDrag=moving=heldFood=null;cv.style.cursor=''}

function ironInit(){ironGroup="ready";IR={items:[],history:[]}}
const ixLabels={...Object.fromEntries([...plateLunch,...sauceIds].map(k=>[k,tool(k).name])),...hotNames,steak:'牛排',noodles:'炒麵',pepN:'黑胡椒麵',mushN:'蘑菇麵',blackpep:'黑胡椒醬',shroom:'蘑菇醬',egg:'太陽蛋',bacon:'培根',cornside:'玉米',broc:'花椰菜'};
const noodle=k=>k==='pepN'||k==='mushN';
const sauceFor=k=>k==='pepN'?'blackpep':k==='mushN'?'shroom':null;
const ironHot=[...ironCuts,'pepN','mushN','egg','bacon','friedrice','tamago','greens'];
const ironMenu=()=>[...ironHot.filter(k=>sharedHot(k)?stock[k]>burgerUses(k)+reservedForBox(k)+rReserved(k):batches.has(k)),'rice','grainrice','cornside','broc','braisedegg','cucumber','kimchi','fruitcut',...sauceIds];
function ironPrompt(){
 if(!ironMenu().some(k=>ironCuts.includes(k)))return '到備料檯煎一份主菜，或炸雞塊、雞排，再搭配飯或麵。';
 return '選好料再點鐵板，可連續放。拖出鐵板可取下。'
}
function ironTools(){
 const menu=ironMenu(),ready=menu.filter(k=>ironHot.includes(k));
 if(ironGroup==='ready'&&!ready.length||!['all','ready'].includes(ironGroup)&&!menu.some(id=>foodType(id)===ironGroup))ironGroup='all';
 const keys=ironGroup==='ready'?ready:menu.filter(id=>ironGroup==='all'||foodType(id)===ironGroup);
 groupBar($('src'),menu,ironGroup,k=>{
  heldFood=null;ironGroup=k;ironTools();$('tray').scrollTop=0
 },ready.length>0);

 if(heldFood){
 const release=doc.createElement('button');release.className='irRelease';release.textContent='放下食材';
 release.onclick=()=>{heldFood=null;ironTools()};$('src').appendChild(release)
 }
 $('tray').innerHTML=keys.map(id=>'<button class="ock-ing irFood" data-place="1" data-iron="'+id+'"><canvas width="156" height="126"></canvas>'+ixLabels[id]+'</button>').join('')+'<p class="irTip">'+(ironGroup==='sauces'?'點選醬料，在餐點上拖著淋。按「上一步」就能收回一筆。':'點一下放一份，拖動可換位置。想再煎、炸或炒，隨時回去備料。')+'</p>';
 $('tray').querySelectorAll('[data-iron]').forEach(b=>{
 const k=b.dataset.iron,c=b.firstChild.getContext('2d');c.scale(2,2);let a=hotArt(c);c.translate(39,31);
 if(yardDishes.has(k))cookFood(c,k,0,0,.34,1);else if(sauceIds.includes(k))drizzle(c,k,[[-20,9],[-7,-9],[6,9],[20,-9]]);
  else if(plateLunch.includes(k))a.at(0,1,staple(k)?.49:k==='terichk'?.48:.91,staple(k)?.49:k==='terichk'?.48:.91,0,()=>lunchArt(c,k,0,0,3));
  else if(k==='wing')wingArt(c,0,0,.38,1);else if(ironCuts.includes(k))a.food(k,0,0,.35,.97);
 else if(noodle(k))a.at(0,2,.39,.42,0,()=>ironPasta(c,0,0,sauceFor(k),1,0));
 else if(k==='bacon')rashers(c,0,0,.43,.93);
 else ironSide(c,k,0,0,.75);
 ironTrayButton(b,k)
 });
 cv.style.cursor=heldFood?'crosshair':'grab';
 $('hint').textContent=sauceIds.includes(heldFood)?ixLabels[heldFood]+' · 在盤上拖著淋，點一下擠一滴。':heldFood?ixLabels[heldFood]+' · 點鐵板連續加料，拖動可換位置。':ironPrompt();syncReplace();touch(350)
}
function ironUndo(){cancelPlateDrag();if(IR.history.length)IR.items=IR.history.pop();ironTools()}
function ironDown(e){if(!e.isPrimary||e.button!==0)return;e.preventDefault();mealStart(e,...pt(e))}
function ironMove(e){
 if(!moving||moving.id!==e.pointerId)return;
 const [x,y]=pt(e);if(moving.stroke){
  if(irZone(x,y)){moving.stroke.path.push([x,y]);touch()}
  return
 }
 if(!moving.dragged&&Math.hypot(x-moving.x,y-moving.y)<4)return;
 moving.dragged=true;moving.pos=fittedFood(moving.k,x+moving.dx,y+moving.dy);touch()
}























































function ironPasta(c,x,y,sauce,m,phase){
 const a=hotArt(c),col=sauce==='blackpep'?'#b66428':'#d9882d';
 a.at(x,y,1,.65,0,()=>{
 a.circ(0,10,88,68,'#431f1288');
 for(let j=0;j<24;j++){
 const theta=j*2.4+phase*.7,r=Math.sqrt(j/29),xx=52*r*Math.cos(theta),yy=42*r*Math.sin(theta)-3;
 c.beginPath();
 for(let i=0;i<=78;i++){
 const t=i*.102+theta,r1=21+3*Math.sin(t*2+j)+2.5*Math.cos(3*t+phase+j*.4);
 c.lineTo(xx+Math.cos(t)*r1*1.35+6*Math.cos(t*.55),yy+Math.sin(t)*r1*1.05)
 }
 c.strokeStyle=mix('#ac5c1c','#76320e',m);c.lineWidth=7.8;c.stroke();c.strokeStyle=mix('#ffdb77',col,m);c.lineWidth=5.3;c.stroke();c.strokeStyle=mix('#fff3aa','#f7b444',m);c.lineWidth=1.45;c.stroke()
 }
 if(sauce){
 c.globalAlpha=.96-m*.77;
 for(let j=0;j<11;j++)a.circ(25*Math.sin(j*1.7),22*Math.cos(j*1.3),24,21,sauce==='blackpep'?'#623018':'#af5020');
 c.globalAlpha=1;
 for(let j=0;j<50;j++){
 const X=Math.sin(j*27)*(36+34*m),Y=Math.cos(j*3.4)*(30+14*m);
 if(sauce==='shroom'&&j%5===0){a.rect(X-3,Y,6,8,2,'#fae3ae','#763316',1);a.circ(X,Y,8,5,'#e0a764','#87471b',1)}
 else a.circ(X,Y,1.5,1.5,j%2?'#542409':'#261d0f')
 }
 }
 })
}
function ironSide(c,k,x,y,s){
 const a=hotArt(c);
 a.at(x,y,s,s,0,()=>{
 if(k==='egg'){
 a.circ(0,3,43,25,'#a45817');a.circ(0,0,42,25,'#fff7d5','#dfa44f');a.circ(-17,0,24,21,'#fffdf0');a.circ(7,-2,31,21,'#fffdf0');a.circ(2,-5,19,15,'#f18b0c','#e9b31f',1);a.circ(1,-8,17,12,'#ffb90e');a.circ(-5,-13,6,3,'#fff3a5')
 }else if(k==='cornside'){
 for(let j=0;j<42;j++){let x=Math.sin(j*7)*Math.sqrt(j)*4,y=Math.cos(j*7)*Math.sqrt(j)*2.8;a.rect(x-6,y-4,12,10,4,j%3?'#ffce2d':'#ffe66a','#cf771a',1);a.line(x-3,y-2,x+2,y-2,'#fff79e',1)}
 }else{
 for(let j=-1;j<2;j++)a.at(j*20,j===0?-10:6,.9,.9,j*.54,()=>{
 a.rect(-6,-3,12,26,4,'#acd045','#5d7925',1);for(let i=0;i<10;i++){a.circ(Math.sin(i*7)*12,-9+Math.cos(i*7)*9,9,8,i%3?'#417a35':'#639a2f','#2f5c25',1);a.circ(Math.sin(i*7)*12,-12+Math.cos(i*7)*9,5,3,'#8ebd39')}
 })
 }
 })
}
function ironRender(c,now){ const a=hotArt(c);





 c.save();
 a.circ(201,215,190,82,'#461c1244');
 a.rect(14,134,372,151,61,'#854221','#512713',2);a.rect(14,124,372,151,61,'#d59650','#723419',2);
 a.rect(20,129,360,140,58,null,'#ffda8f',1.5);
 for(let x of [1,350])a.rect(x,176,49,28,8,'#36312e','#1d1714',2);
 a.circ(200,202,172,83,'#1c1b19','#110f0c',2);a.circ(200,189,173,84,'#625c56','#28211c',2);
 a.circ(200,189,168,81,'#343332','#a29b8c',1);a.circ(200,192,158,74,'#242222','#13100e',2);a.circ(200,197,156,68,'#373232');
 for(let j=0;j<180;j++)a.circ(200+Math.sin(j*5)*Math.sqrt(j)*11,195+Math.cos(j*5)*Math.sqrt(j)*4.8,j%3*.55+.35,.7,'#ffc88e29');
mealDraw(c);c.restore()}






















const stock={beef:0,chicken:0,fries:0,egg:0,bacon:0};
ALLT.fries={id:'fries',kind:'side',name:'薯條'};
let lastCooked=null;
const hotScale={wing:.44,steak:.56,porkChop:.56,grillThigh:.55,lambChop:.55,salmonCut:.56,brat:.5,beef:.54,chicken:.52,fries:.43,egg:.37,bacon:.42,pepN:.67,mushN:.67};
ALLT.wing={id:'wing',name:'炸雞翅',prepared:true,kind:'piece',r:40,scale:.44,from:'hot'};
for(const [id,scale] of Object.entries(hotScale)){
 prepPieces[id]={id,scale,name:hotNames[id],prepared:true,kind:'piece',r:Math.round(scale*(noodle(id)?84:id==='egg'?82:98))}
}
function boxedIds(){
 return new Set(lunchDraft?[...lunchDraft.pcs.map(p=>p.id),...lunchDraft.sauce.map(s=>s.t.id)]:[])
}
function reservedForBox(id){return id in stock&&lunchDraft?.pcs.some(p=>p.id===id)?1:0}
function cookedForTray(){
 const ids=Object.keys(hotNames).filter(k=>k in stock?stock[k]>burgerUses(k)+reservedForIron(k)+rReserved(k):batches.has(k));
 return ids.sort((a,b)=>Number(b===lastCooked)-Number(a===lastCooked)).map(k=>({...tool(k),name:hotNames[k]}))
}
function boxLayer(p){return noodle(p.id)?0:ironCuts.includes(p.id)||p.id==='beef'?1:2}
const readyLabel=id=>id==='chicken'?'炸雞排':hotNames[id];
const isSide=id=>id==='fries';
const sharedHot=k=>k==='egg'||k==='bacon'||k==='chicken';
function burgerUses(id){return isSide(id)?(BG?.fries||0):(BG?.layers.filter(l=>l.id===id).length||0)}
function reservedForIron(id){return sharedHot(id)&&IR?.items.some(it=>it.id===id)?1:0}
function available(id){return stock[id]-burgerUses(id)-reservedForIron(id)-reservedForBox(id)-rReserved(id)}
function availableIds(){return Object.keys(stock).filter(id=>available(id)>0)}
const swapBtn=doc.createElement('button');swapBtn.className='meatSwap';swapBtn.hidden=true;$('tray').after(swapBtn);
function replaceIndex(){return BG.layers.findLastIndex(l=>l.prep&&['chicken','beef'].includes(l.id)&&l.id!==pick)}
function syncReplace(){
 const ok=st==='burger'&&(pick==='beef'||pick==='chicken')&&available(pick)>0;
 const i=ok?replaceIndex():-1;swapBtn.hidden=i<0;
 if(i>=0)swapBtn.textContent='把'+readyLabel(BG.layers[i].id)+'換成'+readyLabel(pick);
}
swapBtn.onclick=()=>{
 const i=replaceIndex();if(i<0||!available(pick))return;
 const l=BG.layers[i];fx.hit('plate',.53);BG.ops.push({index:i,replaced:l});BG.layers[i]={...l,id:pick,seed:Math.random()*100};
 refreshFood();$('hint').textContent=readyLabel(l.id)+'已放回料盤，其他配料照原樣保留。'
};
function refreshFood(){pick=null;toolbar();buildTray();touch(400)}
function placeFood(id,q){
 if(available(id)<1)return;
 if(isSide(id)){BG.ops.push({side:id,prev:BG[id]||0});BG[id]=(BG[id]||0)+1}
 else {
 if(BG.layers.length>=18){$('hint').textContent='已經疊滿了，先退回一層吧。';return}
 const j=BG.layers.length-(BG.layers.at(-1).id==='bunT'?1:0);
 BG.layers.splice(j,0,{id,prep:id==='beef'||id==='chicken',dx:Math.max(-18,Math.min(18,(q[0]-200)*.3)),seed:Math.random()*100,b:performance.now(),sauce:[]});BG.ops.push({placed:j})
 }
 fx.hit('plate',.68);refreshFood();$('hint').textContent=readyLabel(id)+(isSide(id)?'擺在盤邊了。':'疊好了，接著加點配料吧。')
}

const hotPanel=layerBox('hk','熱食備料檯');
const hotTitles=['烤架','炸鍋','炒鍋'];
hotPanel.innerHTML='<header><div class="hinfo"><svg width="40" height="38" viewBox="0 0 44 40" fill="none" stroke="#ffd390" stroke-width="2.5" stroke-linecap="round"><path d="M3 31h38M6 27a16 16 0 0 1 32 0ZM13 21q1-3 4-4M8 36h28"/><circle cx="22" cy="7" r="3"/></svg><div><small>BOOK CAFÉ</small><h2>熱食備料檯</h2></div></div><div class="hhelp">炒飯可以自己加培根、蛋和後院菜</div><button class="toIron">擺鐵板餐</button><button class="rVisit">煮拉麵</button><button class="toBento">裝便當</button><button class="hback">組漢堡</button></header>'+
'<div class="htabs">'+hotTitles.map(t=>'<button>'+t+'</button>').join('')+'</div>'+
'<div class="hrow">'+hotTitles.map(t=>'<button class="hb"><canvas></canvas><span class="hmsg"><b>'+t+'</b><span></span></span></button>').join('')+'</div>'+
'<div class="hfilters"></div><div class="hmenu">'+[...Object.keys(hotNames),...yardCrops].map(id=>'<button data-food="'+id+'"><canvas></canvas><strong>'+(hotNames[id]||FARM_NAME[id])+'</strong><i></i></button>').join('')+'</div><footer><span class="heatlabel">鐵板預熱中</span><span class="hstatus" role="status"></span><button class="hreset">清空爐具</button></footer>';
const hp=q=>hotPanel.querySelector(q), hAll=q=>Array.from(hotPanel.querySelectorAll(q));
const hStatus=t=>hp('.hstatus').textContent=t;
const hb=hAll('.hb'),ht=hAll('.htabs button'),hd=hAll('.hmenu button');
let pots=[null,null,null],hClock=0,hLast=0,hFrame=0,hDrag=null,hServed=[];
function prepGroup(k){
 groupBar(hp('.hfilters'),[...hd.map(b=>b.dataset.food),'yardTab'],k,g=>g==='mixRice'?yardToWok('friedrice'):prepGroup(g));
 const allButton=hp('.hfilters [data-food-group=all]');
 const mixTab=doc.createElement('button');
 mixTab.dataset.foodGroup='mixRice';mixTab.textContent=riceInPan()?'炒飯加料':'炒飯';
 mixTab.classList.toggle('on',k==='mixRice');mixTab.setAttribute('aria-pressed',String(k==='mixRice'));
 allButton.after(mixTab);
 allButton.textContent='常用';
 if(k==='garden'&&!riceInPan()){
   hSelect(2);
   hStatus('點菜下鍋，多選就能混炒。拖動拌炒，炒好再起鍋。')
 }
 hd.forEach(b=>{
   const id=b.dataset.food;
   b.hidden=k==='mixRice'?!riceExtras.includes(id):yardRaw(id)?!['garden','veg'].includes(k):k!=='all'&&foodType(id)!==k
 })
}
byType.yardTab='garden';for(const k of yardCrops)hotSlots[k]=2;
prepGroup('all');
function kitchenSound(){
 const SND=['sear','fry','stir','flip','pour','plate'],vol={sear:.59,fry:.185,stir:.143,pour:.32,plate:.255,flip:.18};
 const clocks={},buffers={},tracks={},wanted=new Set();
 let context,ready,mute=win.localStorage.getItem(MUTE_KEY)==='1',disposed=false,stirUntil=0,mainGain;
 const buttons=[];
 function wake(){
 if(disposed||mute)return;
 if(!context){
 context=new (win.AudioContext||win.webkitAudioContext)();mainGain=context.createGain();mainGain.connect(context.destination);
 ready=Promise.all(SND.map(async k=>{
 try{const q=await fetch(SFX+k+'.mp3');if(q.ok)buffers[k]=await context.decodeAudioData(await q.arrayBuffer())}catch(e){}   // 抓不到就沒聲音，不擋做菜
 })).then(()=>{for(const k of wanted)loop(k,true)})
 }
 if(context.state==='suspended')context.resume();
 }
 function play(k,repeating,amount=1){
 if(!buffers[k])return null;
 const now=context.currentTime,src=context.createBufferSource(),g=context.createGain();
 src.buffer=buffers[k];src.loop=repeating;src.connect(g);g.connect(mainGain);
 if(repeating){g.gain.value=0;g.gain.linearRampToValueAtTime(vol[k],now+.08)}
 else{g.gain.value=vol[k]*amount;src.playbackRate.value=.98+.055*Math.random()}
 src.onended=()=>{src.disconnect();g.disconnect()};src.start();
 return {src,g}
 }
 function loop(k,on){
 if(disposed)return;
 if(on&&!mute&&!doc.hidden){
 wanted.add(k);
 if(context&&buffers[k]&&!tracks[k]){const u=play(k,true);if(u)tracks[k]=u}
 }else{
 wanted.delete(k);const u=tracks[k];if(!u)return;
 let t=context.currentTime;u.g.gain.cancelScheduledValues(t);u.g.gain.setTargetAtTime(0,t,.019);u.src.stop(t+.105);delete tracks[k]
 }
 }
 function hit(k,amount=1){
 if(mute||disposed||doc.hidden||!root.isConnected)return;
 const now=performance.now();if(now-(clocks[k]??-1000)<85)return;clocks[k]=now;
 wake();ready.then(()=>{if(!disposed&&!mute&&!doc.hidden&&performance.now()-now<500)play(k,false,amount)})
 }
 function sync(){
 if(disposed)return;
 const open=hotPanel.open;
loop('sear',open&&pots.some(o=>o&&(o.method==='pan'||o.method==='grill')&&o.p<=.82));
 loop('fry',open&&!!pots[1]&&!pots[1].side&&pots[1].p<=.82);
loop('stir',open&&pots[2]?.method==='stir'&&pots[2].p<1&&performance.now()<stirUntil)
 }
 function hush(){for(const k of [...wanted])loop(k,false)}
 function labels(){for(const b of buttons){
 b.innerHTML='<i class="fa-solid fa-volume-'+(mute?'xmark':'high')+'"></i><span>'+(mute?'靜音':'音效')+'</span>';
 b.title=mute?'開啟後廚音效':'關閉後廚音效';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(!mute))
 }}
 function button(host,ref){
 const b=doc.createElement('button');b.type='button';b.className='kSound';buttons.push(b);
 host.insertBefore(b,ref);b.onclick=()=>{mute=!mute;const U=win.AUI||window.AUI;if(U&&U.lsSet)U.lsSet(MUTE_KEY,mute?'1':'0','後廚音效');if(mute)hush();else wake();if(mainGain)mainGain.gain.setTargetAtTime(mute?0:1,context.currentTime,.01);labels();sync()};labels()
 }
 function visibility(){if(doc.hidden){hush();if(context)context.suspend()}else{if(context&&!mute)wake();sync()}}
 root.addEventListener('pointerdown',wake,true);root.addEventListener('keydown',wake,true);
 doc.addEventListener('visibilitychange',visibility);
 return {button,hit,sync,hush,stir:()=>{stirUntil=performance.now()+180;sync()},dispose(){if(disposed)return;
 hush();disposed=true;doc.removeEventListener('visibilitychange',visibility);root.removeEventListener('pointerdown',wake,true);root.removeEventListener('keydown',wake,true);if(context)context.close().catch(()=>{})
 }}
}
const fx=kitchenSound();
fx.button(root.querySelector('.ock-top'),null);
fx.button(hp('header'),hp('.toIron'));

let hViews=null,hDrawn=0,hLive=[];
function hotFirst(){   // 三個爐子和二十幾盤小圖：第一次打開備料檯才畫，不拖慢開後廚
 if(hViews)return;
 hViews=hb.map((el,i)=>{
 el.firstChild.width=720;el.firstChild.height=600;
 const ctx=el.firstChild.getContext('2d');ctx.scale(2,2);
 const bg=doc.createElement('canvas');bg.width=720;bg.height=600;
 const b=bg.getContext('2d');b.scale(2,2);const a=hotArt(b);if(i===2)wokBase(a);else a.backdrop(i);if(i===0)a.grill();if(i===1)a.fryer();
 return {ctx,bg,a:hotArt(ctx)}
});
 hd.forEach(b=>{const id=b.dataset.food,cv=b.firstChild;cv.width=360;cv.height=180;const c=cv.getContext('2d');c.scale(2,2);miniDish(c,id,cookMethod[id]==='stir'||id==='terichk'||id==='wing'||id==='karaage'?.92:0)});
}
function hSelect(i){hLive=[];hb.forEach((b,j)=>{b.classList.toggle('sel',i===j);ht[j].classList.toggle('sel',i===j)})}
ht.forEach((b,i)=>b.onclick=()=>hSelect(i));
const hReady=o=>o.p>=.55&&o.p<=.82;
function hDraw(i){
if(i===2&&(!pots[i]||pots[i].method==='stir'))return wokView(); const o=pots[i],{ctx:c,bg,a}=hViews[i],t=hClock,el=hb[i],f=i===1;
 const action=!o?'':o.id==='egg'?'起鍋':f?(o.side?'收起':'提籃'):(o.side?'起鍋':'翻面');
 const burnt=o&&o.p>.82,ok=o&&(hReady(o)||f&&o.side);
 let msg=!o?['肉排、鮭魚或香腸','雞翅、雞排、薯條或雞塊'][i]:burnt?'焦了 · 點我重試':ok?f&&o.side&&t-o.anim<1.1?'瀝油中…':'點我'+action:(['香烤中','油炸中','香煎中'][i]+' · 等待'+action);
 if(o&&o.flash>t&&!burnt&&!ok)msg='還太早，再等一下';

 const txt=el.querySelector('.hmsg span');if(txt.textContent!==msg)txt.textContent=msg;
 const stage=burnt?'late':ok?'ready':o?'busy':'idle';
 if(el.dataset.stage!==stage){el.dataset.stage=stage;ht[i].classList.toggle('hot',!!o);ht[i].classList.toggle('ok',!!ok||!!burnt);ht[i].textContent=hotTitles[i]+(burnt?' · 焦':ok?' · '+action:'')}
 if(!el.offsetWidth)return;
 c.drawImage(bg,0,0,360,300);

 let d=o?(f&&o.side? -38*Math.min(1,(t-o.anim)*4):6):0;
 if(f)a.basket(d);
 if(o){
 const dt=t-o.anim,flip=o.side&&dt<.46?Math.min(1,dt/.46):1;
 let p=burnt?1.1:Math.min(1,(o.p+(o.side&&!f?.58:0))*1.43);
 if(!f){
 a.circ(180,172,109,54,'#13090770');
a.at(180,151-65*Math.sin(flip*Math.PI),1,Math.abs(Math.cos(flip*Math.PI)),0,()=>cookFood(c,o.id,0,0,1.07,p))
 }else{
 if(o.id==='wing')wingArt(c,180,155+d,.98,p);else if(o.id==='karaage')cookFood(c,o.id,180,155+d,.92,p);else a.food(o.id,180,155+d,.92,p);
 if(!o.side){
 a.rect(58,119,244,87,8,'#ffb01e46');
 for(let j=0;j<90;j++){let z=(t*1.8+j*.738)%1;a.circ(68+(j*47)%226,137+j*29%68-z*19,1+z*3,1+z*2,'#fff7cb66','#fff1af',1)}
 }else if(dt<1.15)for(let j=0;j<14;j++){let z=(dt*2.5+j*.173)%1;a.line(96+j*13,168+z*39,96+j*13,173+z*39,'#ffe085',2)}

 }
 if(!f||o.side)for(let j=0;j<7;j++){let z=(t*.85+j*.25)%1;c.globalAlpha=(1-z)*.36;a.circ(110+j*23+8*Math.sin(z*7+j),135-z*79,z*8+1,4+z*12,burnt?'#332726':'#fffce6')}c.globalAlpha=1;
 }
 if(f)a.handle(d);
 if(!o)showServed(i,c,a,t);


















 if(o){
 a.rect(62,12,236,33,16,'#482d21','#fff2d5',2);
 a.rect(73,21,214,15,7,'#e5aa59');a.rect(73+214*.55,21,214*.27,15,0,'#77cc83');a.rect(73+214*.82,21,214*.18,15,[0,7,7,0],'#d45736');
 let x=73+214*o.p;a.rect(x-4,15,8,26,4,'#fffdf1','#582c13',1.5);
 }
}
function hTick(now){
 if(!hotPanel.open||!root.isConnected)return;
 let dt=hLast&&!doc.hidden?Math.min(.1,(now-hLast)/1000):0;hLast=now;hClock+=dt;
pots.forEach((o,i)=>{if(o&&o.method!=='stir'&&!(i===1&&o.side)&&o.p<=.82){o.p+=dt/o.speed;if(o.p>.82)o.p=.94}});
 if(plateHeat<1){plateHeat=Math.min(1,plateHeat+dt/2.4);const label=hp('.heatlabel');label.textContent=plateHeat===1?'✓ 鐵板已預熱':'鐵板預熱中 '+Math.floor(100*plateHeat)+'%';label.classList.toggle('warm',plateHeat===1)}
 if(now-hDrawn>30){hDrawn=now;hb.forEach((b,i)=>{const seen=b.offsetWidth>0,live=!!pots[i]||!!hServed[i]&&hClock-hServed[i].time<1.8;if(live||hLive[i]!==false||!seen)hDraw(i);hLive[i]=live||!seen})}   // 空爐子畫一次就好
 hFrame=win.requestAnimationFrame(hTick)
}
function hStart(id){
 if(id==='friedrice'||yardRaw(id)||riceInPan()&&riceExtras.includes(id))return yardToWok(id);
 const i=hotSlots[id];hSelect(i);
 if(pots[i]){hStatus(hotTitles[i]+'上還有'+(pots[i].crops?yardLabel(pots[i].crops):hotNames[pots[i].id])+'，先顧好這份喔。');return}
pots[i]={id,method:cookMethod[id],p:0,side:0,speed:{beef:6.8,steak:7.5,porkChop:7,grillThigh:7.3,lambChop:6.8,salmonCut:6.1,brat:5.3,bacon:5,egg:5,wing:7, karaage:6,terichk:6.6,tamago:4.2,chicken:10,fries:8}[id],anim:hClock};
 if(pots[i].method==='stir'){fx.hit('pour');hStatus(hotNames[id]+'下鍋了，在炒鍋裡來回拖動拌炒。');return}
 hStatus(hotNames[id]+'放上'+hotTitles[i]+'了。指針進入綠色區，點一下'+(i===1?'提籃瀝油。':id==='egg'?'起鍋。':'翻面。'))
}
function hAdd(id){
 fx.hit('plate');if(id in stock)stock[id]++;if(ironHot.includes(id)&&!sharedHot(id))batches.add(id);lastCooked=id;hCounts();
 hStatus(readyLabel(id)+'已收進料盤，可以繼續備料或選上方的擺盤入口。');return true
}
function hCounts(){
 const stockNow=api.pantry();
 hd.forEach(b=>{
  const id=b.dataset.food;
  if(['egg','bacon'].includes(id)){
   const rice=riceInPan(),on=rice&&pots[2].crops.includes(id);
   if(rice!==b.classList.contains('riceBit')){
    b.classList.toggle('riceBit',rice);b.querySelector('strong').textContent=rice?ricePart(id):hotNames[id];
    const c=b.firstChild.getContext('2d');c.clearRect(0,0,180,90);
    if(rice){
     const a=hotArt(c);
     a.circ(90,52,79,35,'#bf976d','#603a24',2);a.circ(90,47,79,35,'#fff8e5','#a8845e',2);a.circ(90,47,70,30,null,'#63977a',2);
     if(id==='egg'){a.circ(90,46,52,24,'#ffe7a2');a.circ(90,45,24,18,'#fba52c','#d57620',1.2);a.circ(82,37,8,3,'#fff1b6')}
     else for(let i=0;i<16;i++)riceSpeck(a,id,90+Math.cos(i*2.4)*Math.sqrt(i)*12,45+Math.sin(i*2.4)*Math.sqrt(i)*5,2.25,i*1.7,.25)
    }else miniDish(c,id,0)
   }
   if(rice){
    b.setAttribute('aria-pressed',String(on));
    const n=id==='egg'?stockNow.egg:0;
    b.lastChild.textContent=(on?'✓ ':'')+(n?'自家 '+n:'');return
   }
   b.removeAttribute('aria-pressed')
  }
  if(yardRaw(id)){
   const n=stockNow[id]||0,on=!!pots[2]?.crops?.includes(id);
   b.disabled=!n;b.setAttribute('aria-pressed',String(on));b.title=FARM_NAME[id]+' ・ 庫存 '+n;
   b.lastChild.textContent=(on?'✓ ':'')+'×'+n;
  }else{
   const n=available(id);b.lastChild.textContent=batches.has(id)?'✓ 已備好':n?'×'+n:''
  }
 });
}











function hAct(i){
 let o=pots[i];if(!o){hStatus(['選肉排、魚排或香腸放上烤架。','選雞塊、雞翅、雞排或薯條放進炸籃。','培根、玉子燒和太陽蛋用炒鍋煎，飯、麵和青菜用拖的拌炒。'][i]);return}
if(o.method==='stir'){
 if(o.moved){o.moved=false;return}
 if(o.p<1){wokStir(o,.2*456);return}
  const rice=riceInPan();
  if(o.crops)o.id=yardReady(o.crops);
  pots[i]=null;
  if(rice)prepGroup('all');
  hAdd(o.id);hServed[i]={id:o.id,time:hClock};return
 }
 if(o.p>.82){pots[i]=null;hStart(o.id);return}
 if(!hReady(o)){o.flash=hClock+.7;return}
 if(!o.side&&o.id!=='egg'){const fry=o.method==='fry';fx.hit(fry?'plate':'flip',fry?.51:1);o.side=1;o.anim=hClock;if(!fry)o.p=0;hStatus(fry?'提起來瀝油，等油滴完再點一次收進料盤。':'翻面囉！再進綠色區時，點一下起鍋。');return}
 if(i===1&&hClock-o.anim<1.1)return;

 if(hAdd(o.id)){hServed[i]={id:o.id,time:hClock};pots[i]=null}
}
hb.forEach((b,i)=>b.onclick=()=>hAct(i));
function hDragEnd(){hDrag?.ghost?.remove();hDrag=null;hb.forEach(b=>b.classList.remove('hover'))}
hd.forEach(b=>{
 const id=b.dataset.food;
 b.onclick=e=>{if(!e.detail)hStart(id)};
 b.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;b.setPointerCapture(e.pointerId);hDrag={id,x:e.clientX,y:e.clientY,pointer:e.pointerId}};
 b.onpointermove=e=>{let g=hDrag;if(!g||e.pointerId!==g.pointer)return;
 if(!g.ghost&&Math.hypot(g.x-e.clientX,g.y-e.clientY)>7){
 let v=g.ghost=doc.createElement('canvas');v.width=360;v.height=180;v.className='hfloat';v.getContext('2d').drawImage(b.firstChild,0,0);hotPanel.appendChild(v);hSelect(hotSlots[id]);hb[hotSlots[id]].classList.add('hover')}
 if(g.ghost){g.ghost.style.left=e.clientX+'px';g.ghost.style.top=e.clientY+'px'}
 };
 b.onpointerup=e=>{if(!hDrag||hDrag.pointer!==e.pointerId)return;let target=doc.elementFromPoint(e.clientX,e.clientY)?.closest('.hb');
 if(!hDrag.ghost||target===hb[hotSlots[id]])hStart(id);else if(target)hStatus((hotNames[id]||FARM_NAME[id])+'要用'+hotTitles[hotSlots[id]]+'喔。');hDragEnd()};
 b.onpointercancel=hDragEnd
});
function hClose(target=st){if(target==='iron'){ironGroup='ready';$('tray').scrollTop=0}
 win.cancelAnimationFrame(hFrame);fx.hush();hDragEnd();hotPanel.close();
 if(target!==st){
 fromPass=true;root.querySelector('[data-st="'+target+'"]').click();fromPass=false;
 }else if(st==='iron'){cancelPlateDrag();ironTools()}else if(st==='burger'){traySrc='burger';refreshFood()}
 if(st==='ramen'){if(RM.step==='top'&&rReady().length){RM.group='ready';RM.held=rReady()[0]}rMenu();return}
 if(st==='bento'){
   const ready=cookedForTray();traySrc=ready.length?'ready':'bento';
   pick=ready[0]?.id||'rice';toolbar();buildTray();touch();
   $('hint').textContent=ready.length?'已選好'+ready[0].name+(ready[0].grain?'，在便當格裡拖曳鋪飯。':'，點格子擺放。想加料可以再回備料檯。'):'先鋪飯，或回備料檯煎一份主菜。';
   return
 }
 $('hint').textContent=st==='iron'?ironPrompt():availableIds().length?'點備好的料，再點漢堡。':'需要熱食時，按「回去備料」。';
}
hp('.toIron').onclick=()=>{if(plateHeat<1){hStatus('鐵板還在預熱，稍等一下就可以擺盤了。');return}hClose('iron')};
hp('.rVisit').onclick=()=>hClose('ramen');
hp('.toBento').onclick=()=>hClose('bento');
hp('.hback').onclick=()=>hClose('burger');
hotPanel.oncancel=()=>hClose();
hotPanel.parentElement.onclick=e=>{if(e.target===hotPanel.parentElement)hClose()};   // 點旁邊暗的地方也是回去
hp('.hreset').onclick=()=>{const rice=riceInPan();pots=[null,null,null];if(rice)prepGroup("all");hServed=[];hLive=[];hCounts();hStatus('爐具清空了，已備好的料都有保留。')};






function openHot(id){
 for(const [k,cls,go,back] of [['iron','.toIron','擺鐵板餐','回鐵板餐'],['ramen','.rVisit','煮拉麵','回拉麵'],['bento','.toBento','裝便當','回便當'],['burger','.hback','組漢堡','回漢堡']])hp(cls).textContent=st===k?back:go;
 if(S.busy||hotPanel.open)return;
 hotFirst();
 hServed=[];hLive=[];hDrawn=0;
 if(riceInPan())prepGroup('mixRice');else if(!pots[2]?.crops)prepGroup('all');else prepGroup('garden');
 hCounts();
const wish=root.querySelector('.ocw-bar:not([hidden])'),want=wish&&wish.querySelector('b')?wish.querySelector('b').firstChild.textContent+'要：'+Array.from(wish.querySelectorAll('.ocw-list span')).map(e=>e.textContent.trim()).join('、'):'';   // 帶著點單來的：這一層會蓋住上面那條，把他要什麼抄過來
hStatus(want?want:pots.some(Boolean)?'爐火繼續了，先顧好鍋裡的食物。':'點「炒飯」下白飯，再選培根、蛋和後院菜一起拌炒。');
 hSelect(Math.max(0,pots.findIndex(Boolean)));if(id)hStart(id);hotPanel.showModal();hLast=0;hTick(0);
}
function rashers(c,x,y,s,p){
 const a=hotArt(c);
 a.at(x,y,s,s,-.12,()=>{
 for(const off of [-16,17]){
 for(const [wide,dy,col] of [[29,0,'#783620'],[25,-1,mix('#f49385','#b64323',p)],[6,-6,'#ffcc95'],[4,4,'#ffd6ae']]){
 c.beginPath();c.moveTo(-68,off+dy);c.bezierCurveTo(-23,off-18+dy,13,off+16+dy,69,off-3+dy);c.strokeStyle=col;c.lineWidth=wide;c.stroke()
 }
 }
 })
}
function showServed(i,c,a,t){
 const pass=hServed[i];
 if(pass){
 const u=(t-pass.time)/1.65;
 if(u<1){
 c.save();c.globalAlpha=Math.min(1,(1-u)*5);
 const sc=1.45+.13*Math.sin(Math.min(1,u*4)*Math.PI);
 a.at(180,154-13*u,sc,sc,0,()=>{
   // miniDish 以縮圖左上角為原點，起鍋動畫要繞盤心縮放。
   c.translate(-90,-47);
   miniDish(c,pass.id,.96)
 });
 for(let j=0;j<6;j++){
 const x=180+Math.cos(j*1.047+.3)*(122+16*u),y=146+Math.sin(j*1.047+.3)*84-6*u;
 const size=6+3*Math.sin(j+u*9);
 a.line(x-size,y,x+size,y,'#fff7ad',3);a.line(x,y-size,x,y+size,'#ffffdc',3)
 }
 c.restore()
 }
 }
}
function drizzle(c,id,path){
 const [body,edge]=flowOf(tool(id));c.save();c.lineJoin=c.lineCap='round';
 c.beginPath();c.moveTo(...path[0]);for(let j=1;j<path.length;j++)c.lineTo(...path[j]);
 if(path.length===1)c.lineTo(path[0][0]+.01,path[0][1]);
 for(const [color,w] of [[edge,6],[body,4.5]]){c.strokeStyle=color;c.lineWidth=w;c.stroke()}
 c.restore()
}
function riceServing(c,id,p,turn,plain=false){
 const a=hotArt(c),t=tool(id),f=id==='friedrice',base=f?mix('#fff1ce',t.col,p):t.col;
 a.circ(0,6,67,32,'#150a0740');a.circ(0,2,65,32,t.rim);a.circ(0,-3,65,33,base);
 for(let j=0;j<345;j++){
  const r=Math.sqrt(rnd(11+j*7)),theta=j*2.4+turn*(1.6-r);
  const x=62*r*Math.cos(theta),y=-4+31*r*Math.sin(theta)-Math.sin(turn*4)**2*rnd(j)*8;
  const col=f&&!plain&&j%6===0?['#f89b30','#71a344','#ffd645','#e57241'][j%5%4]:plain?(j%3===0?mix('#fffdf1',t.hi,p):j%3===1?base:mix('#ece0c7','#deb057',p)):j%3===0?t.hi:j%3===1?base:!f?t.bits[j%t.bits.length]:t.col;
  a.circ(x,y+1,3.9,1.95,t.rim,null,0,j*4);
  a.circ(x,y,3.9,2.1,col,null,0,j*4)
 }
}
function lunchArt(c,id,x,y,seed){
 const a=hotArt(c);
 a.at(x,y,1,1,0,()=>{
  if(tool(id).grain)return riceServing(c,id,1,0);
  const r={karaage:20,terichk:57,greens:27,cucumber:16,kimchi:19,braisedegg:21,tamago:24,fruitcut:12}[id];
  if(id==='greens')return a.at(0,3,1.45,1.4,-.12,()=>drawPiece(c,id,0,0,18,seed));
  drawPiece(c,id,0,id==='terichk'?9:3,r,seed)
 })
}
function lunchCook(c,id,x,y,s,p){
 const a=hotArt(c);
 a.at(x,y,s,s,0,()=>{
  if(id==='friedrice')return a.at(0,0,1.4,1.35,0,()=>riceServing(c,id,p,p*5));
  if(id==='greens'){
   for(let i=0;i<5;i++)a.at((i%3-1)*54+(i>2?22:0),i<3?-10:21,1.85,1.85,.42*Math.sin(12*p+i),()=>drawPiece(c,id,0,0,19,i));
   return
  }
  if(id==='karaage'){
   for(let [i,[u,v]] of [[-56,-12],[0,-22],[53,-14],[-34,24],[30,25]].entries()){
    a.at(u,v,1.4,1.3,.19*i,()=>drawPiece(c,id,0,0,20,5+i));
    if(p<.8||p>1)a.circ(u,v-6,25,17,p>1?'#53220bce':'rgba(255,234,184,'+(.8-p)+')')
   }
   return
  }
  if(id==='terichk'&&p<.85)return a.food('grillThigh',0,0,.94,p);
  if(id==='tamago'){
   for(let i=-1;i<=1;i++)a.at(i*56,8,1.3,1.5,.08*i,()=>drawPiece(c,id,0,0,24,i));
   if(p>1)a.circ(0,5,82,23,'#7a360593')
  }else a.at(0,7,1.46,1.24,0,()=>lunchArt(c,id,0,0,3))
 })
}
function cookFood(c,id,x,y,s,p){
 const a=hotArt(c);
 if(id==='wing')return wingArt(c,x,y,s,p);
 if(yardRaw(id))return yardDraw(c,[id],x,y,s,0);
 if(yardDishes.has(id))return yardDraw(c,yardDishes.get(id).parts,x,y,s,p);
 if(plateLunch.includes(id))return lunchCook(c,id,x,y,s,p);
  if(id==='egg')ironSide(c,'egg',x,y,s*1.95);
 else if(id==='bacon')rashers(c,x,y,s,p);
 else if(noodle(id))a.at(x,y,s,s,0,()=>ironPasta(c,0,0,sauceFor(id),p,0));
 else a.food(id,x,y,s,p,-.09)
}
function miniDish(c,k,p){
 const a=hotArt(c);
 a.circ(91,58,80,33,'#71321733');a.circ(90,51,80,35,'#bd9870','#582e1b',1.5);a.circ(90,47,81,36,'#fffdf0','#ae7a4d',1.8);
 a.circ(90,47,74,31,null,'#59917d',1.8);a.circ(90,47,65,27,'#faeacc');
 cookFood(c,k,90,42,.62,p)
}
function wokBase(a){
 a.backdrop(2);a.rect(125,0,112,11,4,'#604637');a.rect(148,-5,66,43,7,'#638b79','#58311f',3);
 a.rect(52,32,256,19,7,'#4d7265','#58311f',3);a.rect(63,46,234,9,4,'#2f443c');
 a.rect(25,141,310,137,18,'#572e1d','#553121',4);a.rect(24,134,312,128,17,'#c15a36','#593124',3);
 a.rect(34,141,292,105,13,'#473a34','#f7ac6e',2);
 a.circ(180,195,123,53,'#ca4921');a.circ(180,187,117,54,'#ffbc51');
 a.circ(180,163,140,82,'#221f1e','#3e2417',3);
 for(let x of [6,298]){a.rect(x,136,56,28,10,'#353332','#231c1a',3);a.rect(x+8,143,40,6,3,'#6d6456')}
 a.circ(180,149,143,78,'#80766b','#33261e',3);a.circ(180,149,138,74,'#343031','#dac39d',2);
 a.circ(180,158,124,62,'#49413b');a.circ(180,163,115,55,'#3a3432');
 for(let x of [104,256]){a.circ(x,258,14,13,'#2c2422','#693622',3);a.line(x,250,x,257,'#eedcbd',3)}
 for(let j=0;j<7;j++)a.rect(153+j*8,253,4,10,2,'#76361f');
}
function wokView(){
 const el=hb[2],o=pots[2],{a,ctx:c,bg}=hViews[2],t=hClock;
 const stage=!o?'idle':o.p===1?'ready':'busy',msg=!o?'蛋、培根、飯麵、菜':o.p===1?'點我起鍋':'拖動拌炒 '+Math.floor(o.p*100)+'%';
 if(el.dataset.stage!==stage){
 el.dataset.stage=stage;ht[2].classList.toggle('hot',!!o);ht[2].classList.toggle('ok',o?.p===1);ht[2].textContent=o?.p===1?'炒鍋 · 起鍋':'炒鍋';
 }
 const txt=el.querySelector('.hmsg span');if(txt.textContent!==msg)txt.textContent=msg;
 if(!el.offsetWidth)return;
 c.drawImage(bg,0,0,360,300);
 if(!o)return showServed(2,c,a,t);
 if(o.crops)yardDraw(c,o.crops,180,151,1.15,o.p,true);else if(noodle(o.id)) a.at(180,151,1.17,1.2,0,()=>ironPasta(c,0,0,sauceFor(o.id),o.p,o.p*8));
 else cookFood(c,o.id,180,151,1.14,o.p)
 for(let j=0;j<6;j++){let q=(t*.72+j*.17)%1;c.globalAlpha=(1-q)*.28;a.circ(110+j*24+Math.sin(q*7+j)*7,117-62*q,7+q*7,7+q*12,'#fff9e7')}c.globalAlpha=1;
 a.rect(61,14,238,26,13,'#4d2a1c','#ffedc0',2);a.rect(71,22,218,10,5,'#da8b50');a.rect(71,22,218*o.p,10,5,'#7ed49a');
 if(o.p<1){
 const [x,y]=o.pos||[213,153];
 a.at(x,y,1,1,.67,()=>{a.rect(-18,-21,36,39,6,'#e4dace','#503829',2);a.rect(-6,-99,12,84,4,'#c77b37','#503829',3);for(const v of [-8,0,8])a.line(v,-10,v,8,'#83705c',3)})
 }
}
function wokPt(e){const r=hb[2].firstChild.getBoundingClientRect();return [(e.clientX-r.left)*360/r.width,(e.clientY-r.top)*300/r.height]}
function wokStir(o,dist){
 if(o?.method!=='stir'||o.p>=1)return;
 fx.stir();o.p=Math.min(1,o.p+dist/456);
 if(o.p===1){o.pos=null;hStatus((o.crops?yardLabel(o.crops):hotNames[o.id])+'好了，點炒鍋起鍋收進料盤。')}
}
hb[2].onpointerdown=e=>{
 const o=pots[2];if(o?.method!=='stir'||o.p===1||e.button!==0||!e.isPrimary)return;
 hb[2].setPointerCapture(e.pointerId);o.pos=wokPt(e);o.pid=e.pointerId;o.moved=false;
};
hb[2].onpointermove=e=>{
 const o=pots[2];if(o?.method!=='stir'||o.pid!==e.pointerId||!o.pos||o.p===1)return;
 const [x,y]=wokPt(e),q=[Math.max(71,Math.min(289,x)),Math.max(102,Math.min(205,y))];
 const dist=Math.hypot(o.pos[0]-q[0],o.pos[1]-q[1]);if(dist<1)return;
 o.moved=true;o.pos=q;wokStir(o,Math.min(34,dist))
};
hb[2].onpointerup=hb[2].onpointercancel=()=>{if(pots[2])pots[2].pid=null};

        function bake() {
          if (st === 'pizza' && !S.sauce.length) { $('hint').textContent = '先抹一層醬再進烤箱'; return; }
          S.busy = true; if (st === 'cookie') COOK.toOven();
          $('ovenImg').src = opts.oven.open; $('oven').classList.add('on'); $('dish').classList.add('in-oven');
          setTimeout(() => { if(over||!root.isConnected)return; $('ovenImg').src = opts.oven.closed; $('glow').classList.add('on'); }, 650);
          $('act').innerHTML = '<button data-ok="out"><i class="fa-solid fa-hand"></i> 拿出來</button>';
          $('hint').textContent = '烤到綠色那段拿出來剛剛好。太早還沒熟，太晚會焦。';
          $('meter').classList.add('on');
          let v = 0, over = false; const bar = $('meterBar');
          const tick = setInterval(() => { if(!root.isConnected){clearInterval(tick);return}v += 1.2; bar.style.width = Math.min(100, v) + '%'; if (v >= 100) done(); }, 80);
          function done() {
            if (over) return; over = true; clearInterval(tick);
            $('glow').classList.remove('on'); $('ovenImg').src = opts.oven.open;
            fx.hit('plate', .7);
            S.bakeV = Math.round(Math.min(v, 100)); S.baked = v < 55 ? 'raw' : v <= 75 ? 'good' : 'burnt'; if (st === 'cookie') COOK.taken(); touch();
            $('dish').classList.remove('in-oven'); $('meter').classList.remove('on');
            setTimeout(() => { if(!root.isConnected)return; $('oven').classList.remove('on'); finish(S.baked === 'raw' ? '還沒熟……' : S.baked === 'good' ? '烤得剛剛好！' : '烤焦了 xD', '烤到 ' + Math.round(Math.min(v, 100)) + '%（剛好是 55～75%）'); }, 800);
          }
          $('out').onclick = done;
        }
        // 漢堡「烤一下」：現在疊好的每一層一起進烤箱（之後再疊上去的是新鮮的）。烤的熱度累加：烤兩次就焦了
        const heatOf = (h) => !h ? null : h < 55 ? 'raw' : h <= 75 ? 'good' : 'burnt';
        function toastBurger() {
          if (S.busy || !BG) return;
          if (api.locked('pizza')) { api.unlock('pizza'); return; }   // 跟披薩同一台烤箱，沒買先問
          if (BG.layers.length < 2) { $('hint').textContent = '先疊點料再烤'; return; }
          S.busy = true;
          $('ovenImg').src = opts.oven.open; $('oven').classList.add('on'); $('dish').classList.add('in-oven');
          setTimeout(() => { $('ovenImg').src = opts.oven.closed; $('glow').classList.add('on'); }, 650);
          $('act').innerHTML = '<button data-ok="out"><i class="fa-solid fa-hand"></i> 拿出來</button>';
          $('hint').textContent = '烤到綠色那段拿出來：麵包金黃、起司剛好融化。太早只是溫溫的，太晚會焦。';
          $('meter').classList.add('on');
          let v = 0, over = false; const bar = $('meterBar');
          const tick = setInterval(() => { v += 1.6; bar.style.width = Math.min(100, v) + '%'; if (v >= 100) done(); }, 80);
          function done() {
            if (over) return; over = true; clearInterval(tick);
            const add = Math.round(Math.min(v, 100));
            BG.ops.push({ toast: BG.layers.map(l => l.heat || 0) });
            BG.layers.forEach(l => { l.heat = (l.heat || 0) + add; });
            const hs = heatOf(Math.max(...BG.layers.map(l => l.heat || 0)));
            $('glow').classList.remove('on'); $('ovenImg').src = opts.oven.open; $('dish').classList.remove('in-oven'); $('meter').classList.remove('on'); touch(900);
            setTimeout(() => {
              if (!root.isConnected) return;
              $('oven').classList.remove('on'); S.busy = false; actBar(); api.built();
              $('hint').textContent = hs === 'good' ? '烤好了：麵包金黃、起司融化。可以接著疊，或按完成。' : hs === 'burnt' ? '烤焦了 xD（這次烤到 ' + add + '%，剛好是 55～75%；再烤會更焦）' : '只烤到溫溫的（' + add + '%，剛好是 55～75%），可以再烤一下';
            }, 800);
          }
          $('out').onclick = done;
        }
        // ══ 手搖杯：透明杯。料沉在杯底、茶和奶倒進去顏色真的混在一起、汽水會冒泡、濃的看不到底下的料、搖一搖混勻起泡 ══
        const LIQ = { tea: { rgb: [172, 92, 40], a: .6, milky: [204, 160, 112] }, green: { rgb: [168, 186, 82], a: .5, milky: [216, 210, 162] }, milk: { rgb: [250, 244, 232], a: .97 }, berry: { rgb: [226, 74, 104], a: .88 }, soda: { rgb: [190, 230, 244], a: .3, fizz: 1 } };
        const CUP = { x: 200, b: { cy: 258, rx: 41, ry: 16 }, t: { cy: 80, rx: 62, ry: 25 } };   // 手搖店那種瘦高的杯子
        const CPAL = ['#ff7fa0', '#ffc24f', '#6fc8f2', '#9adf74', '#b996f5'];
        let C = null, cupHist = [], cupPtr = null, cupT = 0, cupClouds = [], cupCloudT = 0;
        function cupInit() { cupClouds = []; C = { adds: [], ice: 0, liq: [], level: 0, mixed: 1, froth: 0, foam: false, cream: false, scoop: false, sealed: false, shake: false, off: 0 }; cupHist = []; cupPtr = null; }
        const cupAt = (t) => ({ cy: CUP.b.cy + (CUP.t.cy - CUP.b.cy) * t, rx: CUP.b.rx + (CUP.t.rx - CUP.b.rx) * t, ry: CUP.b.ry + (CUP.t.ry - CUP.b.ry) * t });
        const cupTotal = () => C.liq.reduce((a, l) => a + l.amt, 0);
        function cupSave() { cupHist.push(JSON.stringify(C)); if (cupHist.length > 40) cupHist.shift(); }
        function cupUndo() { const h = cupHist.pop(); if (h) { const sh = C.shake; C = JSON.parse(h); C.off = 0; C.shake = sh; } }
        function cupShakeToggle() { C.shake = !C.shake; $('shk').classList.toggle('on', C.shake); $('hint').textContent = C.shake ? '按住杯子左右拖，搖到顏色混勻。再按一次「搖一搖」回去加料。' : ST.cup.hint; }
        function cupPiece(c, id, x, y, k, seed) {
          const E = (ex, ey, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, 0, 0, 6.2832); c.fill(); };
          if (id === 'pearl') { E(x, y + 1, 6 * k, 6 * k, '#241510'); E(x, y, 6 * k, 6 * k, '#3d261a'); E(x - 1.8 * k, y - 2 * k, 2 * k, 1.3 * k, '#8a644c'); }
          else if (id === 'cpearl') { const col = CPAL[Math.floor(rnd(seed) * CPAL.length)]; c.globalAlpha *= .9; E(x, y, 5.2 * k, 5.2 * k, col); c.globalAlpha /= .9; E(x - 1.5 * k, y - 1.8 * k, 1.8 * k, 1.1 * k, '#ffffff'); }
          else if (id === 'pudding') {      // 布丁：整顆小布丁／挖下來的一坨／切開的一角，大小也不一樣
            const v = Math.floor(rnd(seed + 7) * 3), z = k * (.75 + rnd(seed + 4) * .6);
            if (v === 0) { c.fillStyle = '#e2ae36'; c.beginPath(); c.moveTo(x - 9 * z, y - 2 * z); c.lineTo(x + 9 * z, y - 2 * z); c.lineTo(x + 7.5 * z, y + 7 * z); c.quadraticCurveTo(x, y + 9.5 * z, x - 7.5 * z, y + 7 * z); c.closePath(); c.fill(); E(x, y - 2 * z, 9 * z, 3.8 * z, '#fbe08a'); E(x, y - 2.6 * z, 4.2 * z, 1.5 * z, '#a8642a'); }
            else if (v === 1) { E(x, y + 2 * z, 10 * z, 7 * z, '#e2ae36'); E(x - 1 * z, y, 9.5 * z, 6.2 * z, '#f7d667'); E(x - 3 * z, y - 2.2 * z, 5 * z, 2.4 * z, '#fde9a2'); E(x + 4 * z, y + 1.5 * z, 3 * z, 1.4 * z, '#b8742e'); }
            else { c.fillStyle = '#e2ae36'; c.beginPath(); c.moveTo(x - 9 * z, y + 6 * z); c.lineTo(x + 8 * z, y + 7 * z); c.lineTo(x + 5 * z, y - 5 * z); c.closePath(); c.fill(); c.fillStyle = '#f9dc7c'; c.beginPath(); c.moveTo(x - 9 * z, y + 4 * z); c.lineTo(x + 7 * z, y + 4.5 * z); c.lineTo(x + 5 * z, y - 6 * z); c.closePath(); c.fill(); c.fillStyle = '#a8642a'; c.beginPath(); c.moveTo(x + 1 * z, y - 3.5 * z); c.lineTo(x + 6.4 * z, y - 2 * z); c.lineTo(x + 5 * z, y - 6 * z); c.closePath(); c.fill(); }
          }
          else if (id === 'grass' || id === 'coco') {      // 仙草、椰果：方塊／長條／扁片，大小不一，稍微歪一點
            const g = id === 'grass', z = k * (g ? .7 + rnd(seed + 4) * .9 : .8 + rnd(seed + 4) * .5), w = (g ? 6 : 5) * z * (.75 + rnd(seed + 5) * .9), h = (g ? 6 : 5) * z * (.6 + rnd(seed + 6) * .8), sk = (rnd(seed + 8) - .5) * w * .5;
            c.fillStyle = g ? '#221c19' : 'rgba(236,240,238,.92)'; c.beginPath(); c.moveTo(x - w, y - h * .3); c.lineTo(x + w, y - h * .3); c.lineTo(x + w * .92, y + h * 1.2); c.lineTo(x - w * .92, y + h * 1.2); c.closePath(); c.fill();
            c.fillStyle = g ? '#4a3f39' : '#ffffff'; c.beginPath(); c.moveTo(x - w, y - h * .3); c.lineTo(x - w + sk, y - h * 1.15); c.lineTo(x + w + sk, y - h * 1.15); c.lineTo(x + w, y - h * .3); c.closePath(); c.fill();
            c.fillStyle = g ? '#7a6b62' : 'rgba(190,205,205,.9)'; c.fillRect(x - w * .6 + sk * .6, y - h * .95, w * .7, Math.max(1, h * .16));
          }
        }
        function cupIce(c, x, y, k) { c.fillStyle = 'rgba(214,236,246,.72)'; c.fillRect(x - 9 * k, y - 4 * k, 18 * k, 12 * k); c.fillStyle = 'rgba(244,252,255,.9)'; c.fillRect(x - 9 * k, y - 10 * k, 18 * k, 7 * k); c.fillStyle = '#ffffff'; c.fillRect(x - 6.5 * k, y - 8.5 * k, 6 * k, 1.8 * k); c.strokeStyle = 'rgba(150,190,210,.6)'; c.lineWidth = 1; c.strokeRect(x - 9 * k, y - 10 * k, 18 * k, 18 * k); }
        function cupCream(c, x, y, k) {
          const E = (ey, rx, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, ey, rx, rx * .5, 0, 0, 6.2832); c.fill(); };
          [[0, 32], [-13, 24], [-25, 15]].forEach(([o, r]) => { E(y + o * k + 5 * k, r * k, '#d9c6a4'); E(y + o * k + 2.5 * k, r * k, '#eee0c6'); E(y + o * k, r * k, '#fffdf8'); });
          c.fillStyle = '#fffdf8'; c.beginPath(); c.moveTo(x - 8 * k, y - 28 * k); c.quadraticCurveTo(x - 1 * k, y - 50 * k, x + 6 * k, y - 46 * k); c.quadraticCurveTo(x + 2 * k, y - 38 * k, x + 9 * k, y - 28 * k); c.closePath(); c.fill();
        }
        function cupScoop(c, x, y, k) {
          const E = (ex, ey, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, 0, 0, 6.2832); c.fill(); };
          for (let i = 0; i < 7; i++) { const a = 3.5 + i * .4; E(x + Math.cos(a + 3.14) * 25 * k, y + 14 * k + Math.abs(Math.sin(i * 1.3)) * 3 * k, 7 * k, 5 * k, '#e58aa0'); }
          E(x, y, 28 * k, 27 * k, '#e58aa0'); E(x - 2 * k, y - 3 * k, 26 * k, 24 * k, '#f6b0c0'); E(x - 6 * k, y - 8 * k, 18 * k, 15 * k, '#fac6d1'); E(x - 11 * k, y - 13 * k, 6 * k, 3.5 * k, '#ffffff');
          [[8, 2], [-4, 9], [14, -8], [-14, 0]].forEach(([dx, dy]) => E(x + dx * k, y + dy * k, 1.8 * k, 1.4 * k, '#d9647e'));
        }
        function drawCupIcon(c, t) {
          if (t.kind === 'ctop') { for (let i = 0; i < 5; i++) cupPiece(c, t.id, 10 + (i % 3) * 10 + (i > 2 ? 5 : 0), 15 + Math.floor(i / 3) * 11, .85, i * 2.7); }
          else if (t.kind === 'cice') cupIce(c, 20, 22, 1.1);
          else if (t.kind === 'cliq') { const q = LIQ[t.id], col = 'rgb(' + q.rgb.join(',') + ')'; c.fillStyle = 'rgb(' + q.rgb.map(v => Math.round(v * .72)).join(',') + ')'; c.beginPath(); c.moveTo(20, 4); c.bezierCurveTo(34, 20, 33, 37, 20, 37); c.bezierCurveTo(7, 37, 6, 20, 20, 4); c.fill(); c.fillStyle = col; c.beginPath(); c.moveTo(20, 7); c.bezierCurveTo(31, 21, 30, 34, 20, 34); c.bezierCurveTo(10, 34, 9, 21, 20, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(15.5, 24, 2, 4, .3, 0, 6.2832); c.fill(); }
          else if (t.id === 'foam') { c.fillStyle = '#e2d2b0'; c.beginPath(); c.ellipse(20, 25, 15, 8, 0, 0, 6.2832); c.fill(); c.fillStyle = '#fffaf0'; c.beginPath(); c.ellipse(20, 20, 15, 8, 0, 0, 6.2832); c.fill(); }
          else if (t.id === 'ccream') cupCream(c, 20, 30, .48); else cupScoop(c, 20, 21, .5);
        }
        const cupSoftMap = new Map();
        function cupSoft(p, tt) {      // 一塊料的羽化版：中間實、邊緣淡出去；每塊只畫一次
          const key = p.id + ':' + p.seed; let cv = cupSoftMap.get(key); if (cv) return cv;
          cv = doc.createElement('canvas'); cv.width = cv.height = 120; const x = cv.getContext('2d'); x.scale(3, 3);
          if (tt && tt.kind === 'ctop') cupPiece(x, p.id, 20, 20, 1, p.seed); else drawAny(x, tt, 20, 24, .5, p.seed);
          const d = x.getImageData(0, 0, 120, 120).data; let R = 0, sx = 0, sy = 0, n = 0;
          for (let j = 0; j < 120; j += 2) for (let i = 0; i < 120; i += 2) if (d[(j * 120 + i) * 4 + 3] > 40) { sx += i; sy += j; n++; }
          const cx = n ? sx / n : 60, cy = n ? sy / n : 60;
          for (let j = 0; j < 120; j += 2) for (let i = 0; i < 120; i += 2) if (d[(j * 120 + i) * 4 + 3] > 40) R = Math.max(R, Math.hypot(i - cx, j - cy));
          R = Math.max(9, R) / 3; const g = x.createRadialGradient(cx / 3, cy / 3, R * .35, cx / 3, cy / 3, R * 1.05); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.6, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, 40, 40);
          if (cupSoftMap.size > 400) cupSoftMap.clear(); cupSoftMap.set(key, cv); return cv;
        }
        function cupTick(now) {
          const dt = Math.min(.05, (now - (cupT || now)) / 1000); cupT = now; if (!C) return;
          if (cupPtr && cupPtr.pour && C.level < .9) {      // 按住＝一直倒；新倒進來的還沒混開，所以整杯「混勻的程度」會被沖淡
            const tot = cupTotal(), d = dt * .3, last = C.liq[C.liq.length - 1];
            if (last && last.id === cupPtr.pour) last.amt += d; else C.liq.push({ id: cupPtr.pour, amt: d });
            C.mixed = C.liq.length > 1 ? Math.max(.2, C.mixed * tot / (tot + d)) : 1; C.level = Math.min(.9, tot + d);
            const q = LIQ[cupPtr.pour];
            if (q.a > .8 && tot > .04 && now - cupCloudT > 40) { cupCloudT = now; const px = Math.max(CUP.x - 40, Math.min(CUP.x + 40, cupPtr.x - C.off)); cupClouds.push({ x: px, t0: now, life: 2200 + Math.random() * 1800, dep: .35 + Math.random() * .65, sz: .6 + Math.random() * .8, sd: Math.random(), rgb: q.rgb.join(',') }); }
          }
          if (!(cupPtr && cupPtr.drag)) C.off *= .82;
        }
        function renderCup(c, now) {
          if (!C) return;
          const X = CUP.x, B = CUP.b, T = CUP.t, tot = cupTotal(), L = C.level, sf = cupAt(L), E = (ex, ey, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, 0, 0, 6.2832); c.fill(); };
          E(X + 4, B.cy + 12, B.rx * 1.3, B.ry * 1.05, 'rgba(0,0,0,.15)');
          c.save(); c.translate(X + C.off, B.cy + B.ry); c.rotate(C.off * .0035); c.translate(-X, -(B.cy + B.ry));
          const body = new Path2D(); body.moveTo(X - T.rx, T.cy); body.lineTo(X - B.rx, B.cy); body.ellipse(X, B.cy, B.rx, B.ry, 0, Math.PI, 0, true); body.lineTo(X + T.rx, T.cy); body.ellipse(X, T.cy, T.rx, T.ry, 0, 0, Math.PI, true); body.closePath();
          c.fillStyle = 'rgba(255,255,255,.22)'; c.fill(body); E(X, T.cy, T.rx, T.ry, 'rgba(255,255,255,.14)');
          c.save(); c.clip(body);
          // 料：一排一排堆在杯底，剛放的從上面掉下來
          const span = B.cy - T.cy, pos = []; let rows = 0;
          C.adds.forEach((p, i) => { const row = Math.floor(i / 6), col = i % 6, g = cupAt(Math.min(.9, row * 9 / span)); rows = row + 1;
            const x = X + (((col + (row % 2 ? .5 : 0) + .5) / 6.5) - .5) * 2 * g.rx * .84 + (rnd(p.seed) - .5) * 5, y = g.cy + (rnd(p.seed + 1) - .35) * g.ry * .7, e = Math.min(1, (now - p.b) / 420);
            const tt = tool(p.id), yy = T.cy - 14 + (y - T.cy + 14) * e * e; pos.push([p, tt, x, yy]); if (tt && tt.kind === 'ctop') cupPiece(c, p.id, x, yy, 1, p.seed); else drawAny(c, tt, x, yy + 4, .5, p.seed); });
          // 飲料：每一種倒進來的先各佔一段，段跟段之間是暈開的；搖越多次整杯越接近同一個顏色。濃的（牛奶、果醬）不透明，蓋住底下的料
          let avg = [0, 0, 0], avgA = 0, fizz = 0;
          if (tot > 0) {
            const fm = C.liq.reduce((a, l) => a + (l.id === 'milk' ? l.amt : 0), 0) / tot;      // 茶遇到奶不是「茶色＋白」平均，而是變成米色：紅茶偏深米、綠茶偏淡米
            C.liq.forEach(l => { const q = LIQ[l.id], w = l.amt / tot, kk = q.milky ? Math.min(1, fm * 3) : 0; avg = avg.map((v, i) => v + (q.rgb[i] + ((q.milky || q.rgb)[i] - q.rgb[i]) * kk) * w); avgA += q.a * w; fizz += (q.fizz || 0) * w; });
            avgA += (.97 - avgA) * Math.min(1, fm * 2.5);     // 加了奶就不透明，一點點奶就夠
            const m = C.mixed, colOf = (q) => 'rgba(' + q.rgb.map((v, i) => Math.round(v + (avg[i] - v) * m)).join(',') + ',' + (q.a + (avgA - q.a) * m).toFixed(3) + ')';
            const g = c.createLinearGradient(0, B.cy + B.ry, 0, sf.cy); let cum = 0;
            g.addColorStop(0, colOf(LIQ[C.liq[0].id])); C.liq.forEach(l => { g.addColorStop(Math.min(1, (cum + l.amt / 2) / tot), colOf(LIQ[l.id])); cum += l.amt; }); g.addColorStop(1, colOf(LIQ[C.liq[C.liq.length - 1].id]));
            const lp = new Path2D(); lp.moveTo(X - sf.rx, sf.cy); lp.lineTo(X - B.rx, B.cy); lp.ellipse(X, B.cy, B.rx, B.ry, 0, Math.PI, 0, true); lp.lineTo(X + sf.rx, sf.cy); lp.ellipse(X, sf.cy, sf.rx, sf.ry, 0, 0, Math.PI, false); lp.closePath();
            c.fillStyle = g; c.fill(lp);
            // 濃的東西（牛奶、果醬）倒進水裡：一團一團往下沉、越沉越大越淡，像墨水在水裡散開；整杯越濃，散得越慢
            c.save(); c.clip(lp);
            const thick = Math.max(0, (avgA - .3) / .67);
            cupClouds = cupClouds.filter(q => now - q.t0 < q.life);
            cupClouds.forEach(q => { const a = (now - q.t0) / q.life, dep = (B.cy + B.ry - sf.cy) * q.dep, x = q.x + Math.sin(q.sd * 9 + a * 3) * 16 * a + (q.sd - .5) * 40 * a, y = sf.cy + 4 + dep * (1 - Math.pow(1 - a, 2)), r = 10 + a * 38 * q.sz;
              feather(c, x, y, r, q.rgb, (1 - a) * .85); feather(c, x + Math.cos(q.sd * 20) * r * .6, y - r * .5, r * .65, q.rgb, (1 - a) * .6); });
            c.restore();
            if (thick > .05) { c.save(); c.clip(lp); c.globalAlpha = Math.min(1, thick * 1.5) * .9; pos.forEach(q => { const sp = cupSoft(q[0], q[1]); c.drawImage(sp, q[2] - 20, q[3] - 20, 40, 40); }); c.restore(); }   // 濃的飲料：料貼著杯壁透出來，邊緣暈進飲料裡
            for (let i = 0, n = Math.round(fizz * 30); i < n; i++) {       // 汽水的泡泡：從底下往上冒
              const ph = (now / ((1700 + rnd(i) * 1600) * (1 + thick * 2.2)) + rnd(i + 5)) % 1, gg = cupAt(ph * L), r = 1.4 + rnd(i + 9) * 2;
              c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1; c.beginPath(); c.arc(X + (rnd(i + 2) * 2 - 1) * gg.rx * .8 + Math.sin(now / 300 + i) * 1.5, gg.cy + gg.ry * .5, r, 0, 6.2832); c.stroke();
            }
            const top = C.liq[C.liq.length - 1], tq = LIQ[top.id], k = .22 + .45 * C.froth;
            E(X, sf.cy, sf.rx, sf.ry, 'rgba(' + tq.rgb.map((v, i) => { const b = v + (avg[i] - v) * m; return Math.round(b + (255 - b) * k); }).join(',') + ',' + Math.min(1, avgA + .25).toFixed(2) + ')');
            for (let i = 0, n = Math.round(C.froth * 26); i < n; i++) { const a = rnd(i + 30) * 6.28, d = .55 + rnd(i + 31) * .42; c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(X + Math.cos(a) * sf.rx * d, sf.cy + Math.sin(a) * sf.ry * d, 1.6 + rnd(i + 32) * 2.2, 0, 6.2832); c.fill(); }   // 搖出來的泡
          }
          // 冰塊：浮在水面；杯子裡還沒有水就先落在料上
          const fl = tot > .02 ? sf : cupAt(Math.min(.9, rows * 9 / span));
          if (tot > .02) {
            const ic = avg.map((v, i) => Math.round(v * .8 * avgA + [222, 238, 246][i] * (1 - avgA)));     // 濃的飲料裡冰塊是比較深的影子，清的飲料裡是透亮的方塊
            for (let i = C.ice - 1; i >= 0; i--) {
              const row = Math.floor(i / 3), col = i % 3, x = X + (col - 1) * sf.rx * .56 + (rnd(i + 60) - .5) * 10, y = row ? sf.cy + sf.ry + 2 + (row - 1) * 19 + rnd(i + 61) * 8 : sf.cy + 3 + Math.sin(now / 700 + i) * 1, rot = (rnd(i + 62) - .5) * 1.1;
              if (y > B.cy - 14) continue;
              c.save(); c.translate(x, y); c.rotate(rot);
              c.fillStyle = 'rgba(' + ic.join(',') + ',' + (row ? .62 : .5) + ')'; c.fillRect(-10, -10, 20, 20);
              c.strokeStyle = 'rgba(255,255,255,' + (row ? .5 : .9) + ')'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-10, 10); c.lineTo(-10, -10); c.lineTo(10, -10); c.stroke();
              if (!row) { c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(-10, -10, 20, 9); c.fillStyle = '#ffffff'; c.fillRect(-7, -8, 7, 2); }      // 冒出水面的那一截比較白
              c.restore();
            }
          } else for (let i = 0; i < C.ice; i++) cupIce(c, X + ((i % 3) - 1) * fl.rx * .52 + (rnd(i + 60) - .5) * 8, fl.cy + (Math.floor(i / 3) - .6) * fl.ry * .55 - Math.floor(i / 3) * 5, 1);
          let cap = sf;
          if (C.foam) {       // 奶蓋：厚厚一層浮在最上面，下緣有幾處往下垂
            const s1 = cupAt(Math.min(.98, L + .1)); cap = s1; c.fillStyle = '#f1e2c2';
            for (let i = 0; i < 6; i++) { const a = .35 + i * .49; c.beginPath(); c.arc(X + Math.cos(a) * sf.rx * .92, sf.cy + Math.sin(a) * sf.ry, 5 + rnd(i + 80) * 5, 0, 6.2832); c.fill(); }
            c.beginPath(); c.moveTo(X - s1.rx, s1.cy); c.lineTo(X - sf.rx, sf.cy); c.ellipse(X, sf.cy, sf.rx, sf.ry, 0, Math.PI, 0, true); c.lineTo(X + s1.rx, s1.cy); c.ellipse(X, s1.cy, s1.rx, s1.ry, 0, 0, Math.PI, false); c.closePath(); c.fill();
            E(X, s1.cy, s1.rx, s1.ry, '#fffaf0');
          }
          c.restore();
          if (C.sealed) { c.lineCap = 'round'; c.strokeStyle = '#d9506e'; c.lineWidth = 12; c.beginPath(); c.moveTo(X + 6, cap.cy + 4); c.lineTo(X + 50, T.cy - 62); c.stroke(); c.strokeStyle = '#f58aa2'; c.lineWidth = 6; c.beginPath(); c.moveTo(X + 4, cap.cy + 4); c.lineTo(X + 48, T.cy - 62); c.stroke(); }   // 搖過＝插上粗吸管
          if (C.cream) cupCream(c, X - (C.scoop ? 24 : 0), cap.cy - 2, 1);
          if (C.scoop) cupScoop(c, X + (C.cream ? 28 : 0), cap.cy - 18, 1);
          // 杯子正面：邊線、杯口、反光
          c.lineCap = 'round'; c.strokeStyle = 'rgba(125,150,170,.55)'; c.lineWidth = 3.5; c.stroke(body); c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 2; c.stroke(body);
          c.strokeStyle = 'rgba(125,150,170,.5)'; c.lineWidth = 3.5; c.beginPath(); c.ellipse(X, T.cy, T.rx, T.ry, 0, 0, Math.PI); c.stroke(); c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.ellipse(X, T.cy, T.rx, T.ry, 0, 0, Math.PI); c.stroke();
          c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 8; c.beginPath(); c.moveTo(X - T.rx * .72, T.cy + 34); c.lineTo(X - B.rx * .74, B.cy - 4); c.stroke();
          c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 4; c.beginPath(); c.moveTo(X + T.rx * .78, T.cy + 40); c.lineTo(X + B.rx * .82, B.cy - 30); c.stroke();
          if (cupPtr && cupPtr.pour) {      // 正在倒：一道水柱
            const q = LIQ[cupPtr.pour], px = Math.max(X - T.rx * .55, Math.min(X + T.rx * .55, cupPtr.x - C.off)); c.fillStyle = 'rgba(' + q.rgb.join(',') + ',' + Math.max(.75, q.a) + ')'; const sw = q.a > .8 ? 13 : 8; c.fillRect(px - sw / 2, -4, sw, sf.cy + 4); E(px, sf.cy, sw * 1.5, sw * .6, q.a > .8 ? 'rgba(' + q.rgb.join(',') + ',.9)' : 'rgba(255,255,255,.55)');
          }
          c.restore();
        }
        function cupDown(e) {
          if (S.busy) return; const q = pt(e), t = tool(pick); e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) {}
          if (C.shake) { cupSave(); cupPtr = { drag: true, x0: q[0], last: q[0] }; return; }
          if (!t) { $('hint').textContent = '先在下面點一樣料'; return; }
          const f = flowOf(t), big = !(t.kind === 'ctop' || t.kind === 'scatter' || isDust(t));
          if (!f && !solidOf(t) && t.kind !== 'ccap') { $('hint').textContent = nouse(t); return; }
          fx.hit(f||t.kind==='cliq'?'pour':'plate',.64);cupSave();
          const drop = (n) => { for (let i = 0; i < n && C.adds.length < 66; i++) C.adds.push({ id: t.id, seed: Math.random() * 1000, b: performance.now() + i * 60 }); };
          if (t.kind === 'ccap') C[t.cap || t.id] = !C[t.cap || t.id];
          else if (t.kind === 'cice') C.ice = Math.min(9, C.ice + 1);
          else if (f) { if (!LIQ[t.id]) LIQ[t.id] = { rgb: toRgb(f[0]), a: t.id === 'water' ? .18 : .93 }; cupPtr = { pour: t.id === 'kmilk' ? 'milk' : t.id, x: q[0] }; }      // 別檯的醬、奶油、咖啡也當成一種飲料倒進來
          else { drop(big || t.id === 'pudding' ? 1 : 4); cupPtr = { rep: setInterval(() => drop(big || t.id === 'pudding' ? 1 : 2), big ? 320 : 150) }; }
        }
        function cupMove(e) {
          if (!cupPtr) return; const q = pt(e);
          if (cupPtr.drag) { const d = Math.abs(q[0] - cupPtr.last); cupPtr.last = q[0]; C.off = Math.max(-46, Math.min(46, q[0] - cupPtr.x0)); C.mixed = Math.min(1, C.mixed + d / 520); C.froth = Math.min(1, C.froth + d / 900); cupClouds.forEach(q => { q.life *= .9; }); if (d > 0) C.sealed = true; }
          else if (cupPtr.pour) cupPtr.x = q[0];
        }
        function cupUp() { if (cupPtr && cupPtr.rep) clearInterval(cupPtr.rep); cupPtr = null; }
        // ══ 咖啡：馬克杯從 45 度看，杯面是一個大橢圓＝拉花的畫布。奶泡的位置用「杯面上的相對座標」記，所以畫出來自動是躺平的 ══
        const MUG = { x: 190, cy: 108, rx: 104, ry: 64 };
        let KF = null, kHist = [], kPtr = null, kT = 0;
        const kLerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), kRgb = (a) => 'rgb(' + a.map(Math.round).join(',') + ')';
        function kInit() { KF = { shot: 0, water: 0, milk: 0, foam: 0, art: [], dust: [], floats: [] }; kHist = []; kPtr = null; }
        function kSave() { kHist.push(JSON.stringify(KF)); if (kHist.length > 40) kHist.shift(); }
        function kUndo() { const h = kHist.pop(); if (h) KF = JSON.parse(h); }
        const kFill = () => Math.min(1, Math.min(KF.shot, 1.3) * .3 + KF.water + KF.milk);
        function kSurf() { const d = 1 - kFill(), rx = MUG.rx - 9 - d * 14; return { cy: MUG.cy + 3 + d * 34, rx, ry: rx * .62 }; }
        function kBase() {      // 咖啡的顏色：萃太短偏淡、剛好是深褐、太久變黑；加水變淺；倒了奶整杯慢慢變拿鐵色
          const p = KF.shot / 1.3; let col = p <= 0 ? null : p < .55 ? kLerp([198, 152, 98], [122, 74, 36], p / .55) : p <= .75 ? [110, 64, 30] : kLerp([110, 64, 30], [50, 29, 16], Math.min(1, (p - .75) / .25));
          if (!col) return KF.water > 0 ? kLerp([214, 226, 230], [240, 236, 224], Math.min(1, KF.milk * 3)) : [250, 244, 232];
          col = kLerp(col, [168, 118, 70], Math.min(.6, KF.water * .9));
          return kLerp(col, [208, 164, 118], Math.min(.72, KF.milk * 1.5));
        }
        function kPush(u, v, k, skip) {      // 奶泡落下的地方會把旁邊先畫好的白往外推（所以來回搖會一層一層）
          KF.art.forEach(s => { const n = s === skip ? (s.dots ? 0 : s.pts.length - 8) : s.pts.length; for (let i = 0; i < n; i++) { const q = s.pts[i], du = q.u - u, dv = q.v - v, d = Math.hypot(du, dv); if (d < .5 && d > .001) { const f = (.5 - d) * k / d; q.u += du * f; q.v += dv * f; const r = Math.hypot(q.u, q.v); if (r > .97) { q.u *= .97 / r; q.v *= .97 / r; } } } });
        }
        function kPushOne(o, u, v, k) { o.pts.forEach(q => { const du = q.u - u, dv = q.v - v, d = Math.hypot(du, dv); if (d < .3 && d > .001) { const f = (.3 - d) * k / d; q.u += du * f; q.v += dv * f; } }); }
        function kUnit(e) { const q = pt(e), s = kSurf(); let u = (q[0] - MUG.x) / s.rx, v = (q[1] - s.cy) / s.ry; const r = Math.hypot(u, v); if (r > .94) { u *= .94 / r; v *= .94 / r; } return [u, v, q[0], q[1]]; }
        function kDust(id, u, v) { for (let i = 0; i < 16; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * .17, x = u + Math.cos(a) * r, y = v + Math.sin(a) * r; if (x * x + y * y < .94) KF.dust.push({ u: x, v: y, id }); } if (KF.dust.length > 900) KF.dust.splice(0, KF.dust.length - 900); }
        function kTick(now) {
          const dt = Math.min(.05, (now - (kT || now)) / 1000); kT = now; if (!KF) return;
          const show = (pick === 'espresso' || pick === 'steam') && !$('res').classList.contains('on'); $('meter').classList.toggle('on', show);
          if (show) $('meterBar').style.width = Math.min(100, (pick === 'espresso' ? KF.shot : KF.foam) / 1.3 * 100) + '%';
          if (!kPtr) return;
          if (kPtr.tool === 'espresso') KF.shot = Math.min(1.3, KF.shot + dt * .3);
          else if (kPtr.tool === 'steam') KF.foam = Math.min(1.3, KF.foam + dt * .34);
          else if (kPtr.tool === 'water') { if (kFill() < 1) KF.water += dt * .26; }
          else if (kPtr.tool === 'milk') { if (kPtr.vol && kFill() < 1) KF.milk += dt * .13; kPtr.still = kPtr.moved ? 0 : (kPtr.still || 0) + dt;
            if (kPtr.still > .25) {      // 停著倒＝白的一圈一圈往外長成一大坨（是很多小點組成的，所以拉花針劃過去會變形）
              if (!kPtr.blob) { kPtr.blob = { q: kPtr.stroke.q, w0: kPtr.stroke.w0, col: kPtr.stroke.col, dots: true, pts: [] }; KF.art.push(kPtr.blob); }
              const bl = kPtr.blob; for (let j = 0; j < 3 && bl.pts.length < 520; j++) { const n = bl.pts.length, a = n * 2.39996, r = .0165 * Math.sqrt(n); bl.pts.push({ u: kPtr.last[0] + Math.cos(a) * r, v: kPtr.last[1] + Math.sin(a) * r, w: bl.w0 * 1.25 }); }
              kPush(kPtr.last[0], kPtr.last[1], dt * .9, bl);
            }
            kPtr.moved = false; }
        }
        function kDown(e) {
          if (S.busy) return; const t = tool(pick); e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) {}
          if (!t) { $('hint').textContent = '先在下面點一樣'; return; }
          if ((t.id === 'cocoa' || t.id === 'cinnamon' || !(t.kind === 'kf')) && kFill() <= 0) { $('hint').textContent = '杯子還是空的，先萃取或加熱水'; return; }
          const key = t.k || t.id, f = flowOf(t), own = key === 'espresso' || key === 'steam' || key === 'water' || key === 'pick';
          if (!own && key !== 'milk' && !f && !solidOf(t)) return;
          fx.hit(own||f||key==='milk'?'pour':'plate',.68);kSave(); const [u, v, px, py] = kUnit(e);
          if (own) kPtr = { tool: key, last: [u, v] };
          else if (key === 'milk' || f) { const w0 = sauceK(t) * .085 * (.8 + .4 * Math.min(1, KF.foam)), stroke = { q: key === 'milk' ? KF.foam : .9, w0, pts: [{ u, v, w: w0 }] }; if (key !== 'milk') { stroke.col = toRgb(f[0]); stroke.id = t.id; } KF.art.push(stroke); kPtr = { tool: 'milk', stroke, last: [u, v], px, py, vol: key === 'milk' }; }      // 別檯的醬、奶油也能拿來在杯面上畫，顏色是它自己的
          else if (isDust(t)) { kDust(t.id, u, v); kPtr = { tool: t.id, last: [u, v] }; }
          else { KF.floats.push({ id: t.id, u, v, seed: Math.random() * 100 }); kPtr = null; }      // 一塊一塊的料：浮在杯面上
        }
        function kMove(e) {
          if (!kPtr) return; const [u, v, px, py] = kUnit(e), du = u - kPtr.last[0], dv = v - kPtr.last[1], d = Math.hypot(du, dv);
          if (kPtr.tool === 'milk') { kPtr.px = px; kPtr.py = py; if (d < .025) return; kPtr.moved = true; kPtr.blob = null; const n = Math.ceil(d / .025), s2 = kPtr.stroke; for (let i = 1; i <= n; i++) s2.pts.push({ u: kPtr.last[0] + du * i / n, v: kPtr.last[1] + dv * i / n, w: s2.w0 }); KF.art.forEach(o => { if (o !== s2) kPushOne(o, u, v, .01); }); kPtr.last = [u, v]; }
          else if (kPtr.tool === 'pick') {      // 拉花針：劃過去的地方，附近的白跟著被拖走
            const drag = (q) => { const dd = Math.hypot(q.u - kPtr.last[0], q.v - kPtr.last[1]); if (dd < .26) { const f = 1 - dd / .26; q.u += du * f; q.v += dv * f; } };
            KF.art.forEach(s2 => s2.pts.forEach(drag)); KF.dust.forEach(drag); (KF.floats || []).forEach(drag); kPtr.last = [u, v];
          }
          else if ((kPtr.tool === 'cocoa' || kPtr.tool === 'cinnamon') && d > .06) { kDust(kPtr.tool, u, v); kPtr.last = [u, v]; }
        }
        function kPitcher(c, x, y, now) {      // 打奶泡的鋼杯：泡泡從又大又少，打到又細又密；打過頭又變粗、滿出來
          const f = KF.foam / 1.3, on = kPtr && kPtr.tool === 'steam', jx = on ? Math.sin(now / 28) * 1.2 : 0;
          c.save(); c.translate(x + jx, y);
          c.strokeStyle = '#aab3ba'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.arc(30, 4, 14, -1.2, 1.2); c.stroke();
          c.fillStyle = '#aab3ba'; c.beginPath(); c.moveTo(-24, -28); c.lineTo(-36, -34); c.lineTo(-22, -20); c.closePath(); c.fill();
          c.fillStyle = '#c9d0d6'; c.beginPath(); c.moveTo(-24, -28); c.lineTo(24, -28); c.lineTo(28, 30); c.quadraticCurveTo(0, 38, -28, 30); c.closePath(); c.fill();
          c.fillStyle = '#e6ebee'; c.fillRect(-18, -22, 6, 46);
          c.fillStyle = '#9fa9b1'; c.beginPath(); c.ellipse(0, -28, 24, 8, 0, 0, 6.2832); c.fill();
          c.fillStyle = '#fffaf0'; c.beginPath(); c.ellipse(0, -27 - (f > .75 ? (f - .75) * 20 : 0), 21, 6.5 + (f > .75 ? (f - .75) * 16 : 0), 0, 0, 6.2832); c.fill();
          const r = f <= 0 ? 0 : f < .75 ? Math.max(.9, 4.6 - f * 5) : 1 + (f - .75) * 14, n = f <= 0 ? 0 : Math.round(4 + Math.min(f, .75) * 26);
          c.strokeStyle = '#d9cbb0'; c.lineWidth = .8; for (let i = 0; i < n; i++) { c.beginPath(); c.arc((rnd(i + 3) * 2 - 1) * 17, -27 + (rnd(i + 9) * 2 - 1) * 4, r * (.7 + rnd(i) * .6), 0, 6.2832); c.stroke(); }
          if (on) { c.strokeStyle = '#8d979f'; c.lineWidth = 4; c.beginPath(); c.moveTo(14, -70); c.lineTo(4, -24); c.stroke(); }
          c.restore();
        }
        function renderCoffee(c, now) {
          if (!KF) return;
          const X = MUG.x, s2 = kSurf(), fill = kFill(), base = kBase(), E = (ex, ey, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, 0, 0, 6.2832); c.fill(); };
          const R = MUG.rx, top = MUG.cy, bot = top + 112;
          E(X + 6, 252, 172, 40, 'rgba(0,0,0,.13)'); E(X + 4, 247, 170, 40, '#d9d0bf'); E(X + 4, 243, 170, 40, '#ffffff'); c.strokeStyle = '#ece5d6'; c.lineWidth = 2; c.beginPath(); c.ellipse(X + 4, 244, 134, 29, 0, 0, 6.2832); c.stroke();     // 碟子
          E(X, bot + 6, 80, 17, 'rgba(0,0,0,.12)');
          c.lineCap = 'round'; c.strokeStyle = '#cfc2aa'; c.lineWidth = 21; c.beginPath(); c.ellipse(X + R + 2, top + 60, 27, 33, 0, -1.3, 1.35); c.stroke(); c.strokeStyle = '#f6efe2'; c.lineWidth = 14; c.beginPath(); c.ellipse(X + R + 2, top + 58, 27, 33, 0, -1.3, 1.35); c.stroke();     // 把手
          const g = c.createLinearGradient(X - R, 0, X + R, 0); g.addColorStop(0, '#fbf6ec'); g.addColorStop(.55, '#f3eadb'); g.addColorStop(1, '#d6c8b0');
          const bodyP = () => { c.beginPath(); c.moveTo(X - R, top); c.bezierCurveTo(X - R, top + 62, X - R + 10, bot - 14, X - 70, bot); c.ellipse(X, bot, 70, 15, 0, Math.PI, 0, true); c.bezierCurveTo(X + R - 10, bot - 14, X + R, top + 62, X + R, top); c.closePath(); };
          c.fillStyle = '#cdbfa6'; c.save(); c.translate(0, 4); bodyP(); c.fill(); c.restore();      // 杯底那一圈
          c.fillStyle = g; bodyP(); c.fill();
          c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 6; c.beginPath(); c.moveTo(X - R + 16, top + 44); c.quadraticCurveTo(X - R + 18, bot - 40, X - 62, bot - 8); c.stroke();     // 杯身反光
          E(X, MUG.cy, MUG.rx, MUG.ry, '#fffaf0'); const irx = MUG.rx - 8, iry = irx * .62; E(X, MUG.cy + 1, irx, iry, '#e0d4bf'); E(X, MUG.cy + 14, irx - 6, iry - 8, '#e9dfcd');     // 杯口、杯子裡面
          if (fill > 0) {
            c.save(); c.beginPath(); c.ellipse(X, MUG.cy + 1, irx, iry, 0, 0, 6.2832); c.clip();
            E(X, s2.cy, s2.rx, s2.ry, kRgb(base));
            if (KF.shot > 0) { c.strokeStyle = kRgb(kLerp(base, [232, 184, 112], .5)); c.lineWidth = 5; c.beginPath(); c.ellipse(X, s2.cy, s2.rx - 3, s2.ry - 2, 0, 0, 6.2832); c.stroke(); }     // 邊上一圈金色的油脂
            c.beginPath(); c.ellipse(X, s2.cy, s2.rx, s2.ry, 0, 0, 6.2832); c.clip(); c.translate(X, s2.cy); c.scale(s2.rx, s2.ry); c.lineCap = 'round'; c.lineJoin = 'round';
            const pass = (colOf, add) => KF.art.forEach(a => { c.strokeStyle = colOf(a); for (let i = 0; i < a.pts.length; i++) { const p = a.pts[i], q = a.dots ? p : (a.pts[i - 1] || p); c.lineWidth = p.w + add; c.beginPath(); c.moveTo(q.u, q.v); c.lineTo(p.u, p.v + .0001); c.stroke(); } });
            pass(a => kRgb(kLerp(base, a.col || [255, 246, 230], .5)), .022);                                            // 白的外面一圈半融的邊
            pass(a => a.col ? kRgb(a.col) : kRgb(kLerp(base, [255, 248, 234], .5 + .5 * Math.min(1, a.q / .7))), 0);                   // 奶泡沒打好＝白得不夠白、看起來水水的
            KF.art.forEach(a => { if (a.q / 1.3 > .75) { c.strokeStyle = kRgb(kLerp(base, [255, 246, 230], .3)); c.lineWidth = .008; for (let i = 3; i < a.pts.length; i += 5) { c.beginPath(); c.arc(a.pts[i].u + (rnd(i) - .5) * .05, a.pts[i].v + (rnd(i + 1) - .5) * .05, .022, 0, 6.2832); c.stroke(); } } });     // 打過頭＝一顆一顆粗泡
            KF.dust.forEach(d => { c.fillStyle = d.id === 'cocoa' ? '#5a3220' : '#b8692c'; c.beginPath(); c.arc(d.u, d.v, .013, 0, 6.2832); c.fill(); });
            c.restore();
          }
          if (fill > 0) (KF.floats || []).slice().sort((p, q) => p.v - q.v).forEach(p => drawAny(c, tool(p.id), X + p.u * s2.rx, s2.cy + p.v * s2.ry + 3, .62, p.seed));
          c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.beginPath(); c.ellipse(X, MUG.cy, MUG.rx - 2, MUG.ry - 2, 0, 3.5, 5.1); c.stroke();
          if (fill > .25 && !kPtr) { c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 6; for (let i = 0; i < 3; i++) { const x0 = X - 46 + i * 44; c.beginPath(); for (let k = 0; k <= 8; k++) { const y = s2.cy - 34 - k * 8, x = x0 + Math.sin(now / 700 + k * .8 + i * 2) * 7; k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); } }     // 熱氣
          if (kPtr && kPtr.tool === 'espresso') { c.fillStyle = '#4a4038'; c.fillRect(X - 38, 0, 76, 14); c.fillRect(X - 24, 14, 12, 10); c.fillRect(X + 12, 14, 12, 10); c.fillStyle = kRgb(kLerp([96, 54, 24], [206, 160, 100], Math.max(0, KF.shot / 1.3 - .7) * 2)); c.fillRect(X - 20, 24, 4, s2.cy - 24); c.fillRect(X + 16, 24, 4, s2.cy - 24); }
          if (kPtr && kPtr.tool === 'water') { c.fillStyle = 'rgba(214,232,240,.9)'; c.fillRect(X - 34, 0, 8, s2.cy); }
          if (kPtr && kPtr.tool === 'milk') { c.fillStyle = '#fffaf0'; c.fillRect(kPtr.px - 4, 0, 8, kPtr.py); }
          if (!snapping && (KF.foam > 0 || pick === 'steam')) kPitcher(c, 356, 58, now);
        }
        function kIcon(c, t) {
          const drop = (col, dark) => { c.fillStyle = dark; c.beginPath(); c.moveTo(20, 4); c.bezierCurveTo(34, 20, 33, 37, 20, 37); c.bezierCurveTo(7, 37, 6, 20, 20, 4); c.fill(); c.fillStyle = col; c.beginPath(); c.moveTo(20, 7); c.bezierCurveTo(31, 21, 30, 34, 20, 34); c.bezierCurveTo(10, 34, 9, 21, 20, 7); c.fill(); };
          if (t.id === 'espresso') drop('#6e4020', '#43260f'); else if (t.id === 'water') drop('#cfe6f0', '#9cc2d2'); else if (t.id === 'kmilk') drop('#fffaf0', '#d9cbb0');
          else if (t.id === 'steam') { c.save(); c.translate(4, 8); c.scale(.42, .42); const keep = KF; KF = { foam: .9 }; kPitcher(c, 40, 40, 0); KF = keep; c.restore(); }
          else if (t.id === 'pick') { c.strokeStyle = '#8d979f'; c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(10, 32); c.lineTo(28, 10); c.stroke(); c.fillStyle = '#7a4f2d'; c.beginPath(); c.arc(29, 9, 4, 0, 6.2832); c.fill(); }
          else { c.fillStyle = t.id === 'cocoa' ? '#5a3220' : '#b8692c'; for (let i = 0; i < 22; i++) { c.beginPath(); c.arc(8 + rnd(i) * 24, 10 + rnd(i + 7) * 22, 1.5, 0, 6.2832); c.fill(); } }
        }
        // ══ 漢堡：每一層是一片有厚度的圓餅（從 45 度看＝上面一個橢圓＋前面一圈側邊），由下往上疊；疊太高整個自動縮小 ══
        let BG = null, bgPtr = null;
        const BRY = .46;
        const BL = { bunB: { r: 86, h: 20 }, bunT: { r: 88, h: 46 }, beef: { r: 88, h: 16 }, chicken: { r: 88, h: 15 }, egg: { r: 78, h: 7 }, cheese: { r: 84, h: 5 }, bacon: { r: 86, h: 6 }, lettuce: { r: 96, h: 9 }, tomato: { r: 80, h: 8 }, onion: { r: 76, h: 6 }, pickle: { r: 70, h: 5 } };
        const BSAUCE = { teri: ['#5a3220', '#3d2014'], hot: ['#d63a2a', '#a3241a'], mustard: ['#ecc23a', '#c4981c'] };
        const BGEN = { r: 78, h: 13 }, BRICE = { r: 84, h: 18 };      // 不是漢堡料的東西（草莓、珍珠、炸雞塊…）：鋪成一層
        function bgInit() { BG = { layers: [{ id: 'bunB', dx: 0, seed: 1, b: 0, sauce: [] }], ops: [] }; bgPtr = null; }
        function bgUndo() { const o = BG.ops.pop(); if (!o) return; if(o.placed)BG.layers.splice(o.placed,1);else if(o.replaced)BG.layers[o.index]=o.replaced; else if(o.side) BG[o.side]=o.prev; else if (o === 'L') BG.layers.pop(); else if (o.toast) BG.layers.forEach((l, i) => { l.heat = o.toast[i] || 0; }); else if (BG.layers[o.i]) BG.layers[o.i].sauce.pop(); }
        function bgLayout(now) { let y = 234; const out = BG.layers.map(L => { const d = BL[L.id] || (tool(L.id) && tool(L.id).grain ? BRICE : BGEN), e = Math.min(1, (now - L.b) / 300), drop = -(1 - e * e) * 70, o = { L, d, x: 200 + L.dx, yb: y + drop, yt: y - d.h + drop, e }; y -= d.h; return o; }); return { out, H: 234 - y }; }
        function bgPt(e) { const q = pt(e), sc = Math.min(1, 190 / Math.max(1, bgLayout(1e12).H)); return [(q[0] - 200) / sc + 200, (q[1] - 236) / sc + 236]; }
        function bgDraw(c, o) {
          const x = o.x, yb = o.yb, yt = o.yt, r = o.d.r, seed = o.L.seed, id = o.L.id;
          const E = (ex, ey, rx, ry, col, rot) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, rot || 0, 0, 6.2832); c.fill(); };
          if (!BL[id] && tool(id) && tool(id).grain) return riceLayer(c, o, tool(id));
          if (!BL[id]) { const t = tool(id), big = !(t.kind === 'ctop' || t.kind === 'scatter' || isDust(t)), n = big ? 7 : 30, ps = [];
            for (let i = 0; i < n; i++) { const a = big ? i * 1.047 + seed : rnd(seed + i) * 6.28, d = big ? (i < 6 ? .6 : 0) : Math.sqrt(rnd(seed + i + 3)) * .82; ps.push([x + Math.cos(a) * r * d, yb - 3 + Math.sin(a) * r * BRY * d, seed + i * 1.7]); }
            ps.sort((p, q) => p[1] - q[1]).forEach(p => drawAny(c, t, p[0], p[1], big ? 1.05 : .85, p[2])); return; }
          const disc = (rr, side, topc) => { E(x, yb, rr, rr * BRY, side); c.fillStyle = side; c.fillRect(x - rr, yt, rr * 2, yb - yt); E(x, yt, rr, rr * BRY, topc); };
          if (id === 'bunB') { disc(r, '#c98842', '#f3d9a4'); E(x, yt, r * .9, r * BRY * .9, '#f7e3b8'); }
          else if (id === 'bunT') {
            E(x, yb - 2, r, r * BRY, '#b87732');
            c.fillStyle = '#cf8a3e'; c.beginPath(); c.moveTo(x - r, yb - 6); c.bezierCurveTo(x - r, yt - 26, x + r, yt - 26, x + r, yb - 6); c.ellipse(x, yb - 6, r, r * BRY, 0, 0, Math.PI, false); c.closePath(); c.fill();
            c.fillStyle = '#de9e52'; c.beginPath(); c.moveTo(x - r * .86, yb - 14); c.bezierCurveTo(x - r * .86, yt - 20, x + r * .7, yt - 22, x + r * .76, yb - 20); c.bezierCurveTo(x + r * .4, yt + 2, x - r * .5, yt + 4, x - r * .86, yb - 14); c.fill();
            E(x - r * .4, yt + 2, r * .2, r * .07, 'rgba(255,255,255,.45)', -.25);
            for (let i = 0; i < 11; i++) E(x + (rnd(seed + i) * 2 - 1) * r * .6, yt - 4 + rnd(seed + i + 20) * 26, 3.4, 1.9, '#fff1cf', rnd(seed + i + 40) * 3);
          }
          else if (id === 'beef'||id === 'chicken') {
            const sx=r/(id==='beef'?89:96), sy=r*BRY/(id==='beef'?55:58);
            c.save();c.translate(x,yt);c.scale(sx,sy);
            hotArt(c).food(id,0,0,1,.96,-.09,null,(yb-yt)/sy);
            c.restore();
          }
          else if (id === 'egg') { for (let i = 0; i < 7; i++) { const a = i * .9 + seed; E(x + Math.cos(a) * r * .72, yb + Math.sin(a) * r * BRY * .72, 24, 13, '#e2dccd'); } E(x, yb, r * .8, r * BRY * .8, '#e2dccd'); for (let i = 0; i < 7; i++) { const a = i * .9 + seed; E(x + Math.cos(a) * r * .72, yt + Math.sin(a) * r * BRY * .72, 24, 13, '#ffffff'); } E(x, yt, r * .8, r * BRY * .8, '#ffffff'); E(x + 6, yt - 1, 24, 14, '#e2942a'); E(x + 6, yt - 5, 22, 12, '#f8b83a'); E(x, yt - 9, 7, 3, '#fde08a', -.3); }
          else if (id === 'cheese') { const w = r * 1.02, hy = r * BRY * 1.02; c.fillStyle = '#dca428'; c.beginPath(); c.moveTo(x - w, yt + 13); c.lineTo(x, yt - hy + 3); c.lineTo(x + w, yt + 13); c.lineTo(x, yt + hy + 14); c.closePath(); c.fill(); c.fillStyle = '#f7cf52'; c.beginPath(); c.moveTo(x - w, yt + 8); c.quadraticCurveTo(x - w * .5, yt - hy * .5, x, yt - hy); c.quadraticCurveTo(x + w * .5, yt - hy * .5, x + w, yt + 8); c.quadraticCurveTo(x + w * .5, yt + hy * .6, x, yt + hy + 9); c.quadraticCurveTo(x - w * .5, yt + hy * .6, x - w, yt + 8); c.fill(); }
          else if (id === 'bacon') { c.lineCap = 'round'; for (let i = -1; i <= 1; i++) { const y0 = yt + i * r * BRY * .52, wave = (o2, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let k = 0; k <= 12; k++) { const px = x - r * (1 - Math.abs(i) * .12) + k * r * (2 - Math.abs(i) * .24) / 12, py = y0 + Math.sin(k * 1.3 + i + seed) * 3 + o2; k ? c.lineTo(px, py) : c.moveTo(px, py); } c.stroke(); }; wave(3, '#84271c', 14); wave(0, '#c4463a', 14); wave(-1, '#f0bba4', 3.5); } }
          else if (id === 'lettuce') { for (let i = 0; i < 18; i++) { const a = i * .349; E(x + Math.cos(a) * r * .9, yb + Math.sin(a) * r * BRY * .9 + 2, 17, 10, '#4a933a'); } for (let i = 0; i < 18; i++) { const a = i * .349 + .17; E(x + Math.cos(a) * r * .9, yt + Math.sin(a) * r * BRY * .9, 17, 10, i % 2 ? '#74bf5c' : '#82cb68'); } E(x, yt, r * .84, r * BRY * .84, '#8fd272'); c.strokeStyle = '#6cb556'; c.lineWidth = 1.5; for (let i = 0; i < 6; i++) { const a = i * 1.05 + seed; c.beginPath(); c.moveTo(x, yt); c.lineTo(x + Math.cos(a) * r * .7, yt + Math.sin(a) * r * BRY * .7); c.stroke(); } }
          else if (id === 'tomato') { [[-.4, -2], [.4, -5], [0, 9]].forEach(([ox, oy], i) => { const cx2 = x + ox * r, cy2 = yt + oy; E(cx2, cy2 + 4, 36, 18, '#a3281f'); E(cx2, cy2, 36, 18, '#e04a3a'); E(cx2, cy2, 28, 13, '#ee6c5a'); for (let k = 0; k < 6; k++) { const a = k * 1.047 + i; E(cx2 + Math.cos(a) * 15, cy2 + Math.sin(a) * 7, 3, 1.8, '#f8dca0', a); } }); }
          else if (id === 'onion') { [[-.35, -3], [.35, -1], [0, 8]].forEach(([ox, oy]) => { const cx2 = x + ox * r, cy2 = yt + oy; c.lineWidth = 7; c.strokeStyle = '#9a68a8'; c.beginPath(); c.ellipse(cx2, cy2 + 2, 34, 17, 0, 0, 6.2832); c.stroke(); c.strokeStyle = '#d9b6e0'; c.beginPath(); c.ellipse(cx2, cy2, 34, 17, 0, 0, 6.2832); c.stroke(); c.lineWidth = 2.5; c.strokeStyle = '#f6ecf7'; c.beginPath(); c.ellipse(cx2, cy2 - 1, 34, 17, 0, 0, 6.2832); c.stroke(); }); }
          else if (id === 'pickle') { [[-.55, 0], [-.05, -9], [.5, -1], [.1, 10]].forEach(([ox, oy]) => { const cx2 = x + ox * r, cy2 = yt + oy; E(cx2, cy2 + 3, 19, 10, '#4a7626'); E(cx2, cy2, 19, 10, '#7fae45'); E(cx2, cy2, 14, 7, '#a9cf74'); for (let k = 0; k < 5; k++) E(cx2 + Math.cos(k * 1.26) * 7, cy2 + Math.sin(k * 1.26) * 3.5, 1.6, 1, '#d6ebb0'); }); }
        }
        function riceLayer(c, o, t) {   // 漢堡裡的一層飯：像米漢堡的飯餅，前面那圈和上面都是一粒一粒的
          const x = o.x, yb = o.yb, yt = o.yt, r = o.d.r, seed = o.L.seed, pk = (sd) => t.bits[Math.floor(rnd(sd) * t.bits.length)];
          const E = (ex, ey, rx, ry, col, rot) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, rot || 0, 0, 6.2832); c.fill(); };
          E(x, yb, r, r * BRY, t.rim); c.fillStyle = t.rim; c.fillRect(x - r, yt, r * 2, yb - yt);
          for (let i = 0; i < 46; i++) { const sd = seed + i * 2.3, a = rnd(sd) * Math.PI, py = yt + (yb - yt) * rnd(sd + 1) + Math.sin(a) * r * BRY; E(x - Math.cos(a) * r * .96, py, 3.6, 2.2, pk(sd + 2), rnd(sd + 3) * 3.14); }
          E(x, yt, r, r * BRY, t.col);
          for (let i = 0; i < 110; i++) { const sd = seed + i * 1.9 + 50, a = rnd(sd) * 6.28, d = Math.sqrt(rnd(sd + 1)) * .95; E(x + Math.cos(a) * r * d, yt + Math.sin(a) * r * BRY * d, 3.8, 2.3, pk(sd + 2), rnd(sd + 3) * 3.14); }
        }
        function riceClump(c, t, x, y, k, seed) {   // 一小坨飯（丟進杯子、浮在杯面）
          const R = 22 * k, E = (ex, ey, rx, ry, col, rot) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, rot || 0, 0, 6.2832); c.fill(); };
          E(x + 1, y + R * .45, R * 1.1, R * .42, 'rgba(0,0,0,.18)'); E(x, y, R, R * .72, t.rim); E(x, y - R * .12, R * .94, R * .64, t.col);
          for (let i = 0; i < 16; i++) { const sd = seed + i * 3.7, a = rnd(sd) * 6.28, d = Math.sqrt(rnd(sd + 1)) * R * .8; E(x + Math.cos(a) * d, y - R * .15 + Math.sin(a) * d * .62, 2.4 * k + .8, 1.5 * k + .5, t.bits[Math.floor(rnd(sd + 2) * t.bits.length)], rnd(sd + 3) * 3.14); }
        }
        function bgSauce(c, o) {      // 擠在這一層上面的醬：照這一層的面壓扁，同一種醬連成一片、只有外面一圈深色
          if (!o.L.sauce.length) return;
          c.save(); c.translate(o.x, o.yt + (o.L.id === 'bunT' ? -8 : 0)); c.scale(o.d.r, o.d.r * BRY); c.lineCap = 'round'; c.lineJoin = 'round';
          const pass = (k, w, dv) => o.L.sauce.forEach(a => { const z = a.k || 1, o2 = dv * z; c.strokeStyle = a.cols[k]; c.lineWidth = w * z; c.beginPath(); a.pts.forEach((p, i) => i ? c.lineTo(p.u, p.v + o2) : c.moveTo(p.u, p.v + o2)); if (a.pts.length === 1) c.lineTo(a.pts[0].u + .001, a.pts[0].v + o2); c.stroke(); });
          pass(1, .15, .05); pass(0, .11, 0); c.restore();
        }
        function renderBurger(c, now) {
          if (!BG) return; const E = (ex, ey, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, 0, 0, 6.2832); c.fill(); };
          E(200, 250, 176, 42, 'rgba(0,0,0,.13)'); E(200, 245, 176, 42, '#ded6c6'); E(200, 241, 176, 42, '#ffffff'); c.strokeStyle = '#ece5d6'; c.lineWidth = 2; c.beginPath(); c.ellipse(200, 242, 140, 31, 0, 0, 6.2832); c.stroke();
          c.save();for(let i=0;i<Math.min(BG.fries||0,5);i++)hotArt(c).food('fries',321+(i%2)*3,233-i*8,.46,.96,-.28+i*.1);c.restore(); const lay = bgLayout(now), sc = Math.min(1, 190 / Math.max(1, bgLayout(1e12).H));
          c.save(); c.translate(200, 236); c.scale(sc, sc); c.translate(-200, -236);
          E(202, 240, 94, 26, 'rgba(0,0,0,.16)');
          lay.out.forEach((o,j) => {
            c.globalAlpha = Math.min(1, o.e * 3);
            const hs = heatOf(o.L.heat), m = bakeOf(o.L.id);
            if(o.L.id==='cheese'&&lay.out[j-1]?.L.prep){bgCheeseMelt(c,o,'good');bgSauce(c,o)}else if (!hs) { bgDraw(c, o); bgSauce(c, o); }
            else if (o.L.id === 'cheese' && hs !== 'raw') { bgCheeseMelt(c, o, hs); bgSauce(c, o); }   // 起司片烤過：融化、往下垂、上面焦黃
            else {
              const tm = m === 'leaf' || m === 'fruit' || m === 'meat' || m === 'rice' || m === 'bun' ? m : 'other';
              const oo = m === 'leaf' ? Object.assign({}, o, { d: { r: o.d.r * .9, h: o.d.h }, yt: o.yt + 2 }) : o;   // 生菜烤過軟掉、縮一圈
              tinted(c, TINT[tm][0], tintA(tm, hs), cc => { bgDraw(cc, oo); bgSauce(cc, oo); });
            }
            c.globalAlpha = 1;
          });
          c.restore();
        }
        function bgCheeseMelt(c, o, hs) {   // 融化的起司片：攤成圓的一片蓋過下面那層的邊，前面幾處往下垂；焦黃跟披薩起司同一套雜訊遮罩
          const x = o.x, yt = o.yt, r = o.d.r * 1.04, ry = r * BRY, seed = o.L.seed;
          const side = hs === 'burnt' ? '#b9781e' : '#dca428', top = hs === 'burnt' ? '#e8b240' : '#f7cf52';
          const drip = (px, py, w, L, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(px - w / 2, py); c.lineTo(px - w / 2, py + L); c.arc(px, py + L, w / 2, Math.PI, 0, true); c.lineTo(px + w / 2, py); c.closePath(); c.fill(); };
          for (let i = 0; i < 8; i++) {   // 前半圈垂下來幾滴，長短不一
            const a = .2 + i * .38 + (rnd(seed + i) - .5) * .18; if (Math.sin(a) < .15) continue;
            const px = x + Math.cos(a) * r * .97, py = yt + Math.sin(a) * ry * .9, w = 7 + rnd(seed + i + 4) * 6, L = 6 + rnd(seed + i + 9) * 18;
            drip(px, py, w + 2, L + 1, side); drip(px, py - 1, w, L, top);
          }
          c.fillStyle = side; c.beginPath(); c.ellipse(x, yt + 2.5, r, ry, 0, 0, 6.2832); c.fill();
          c.fillStyle = top; c.beginPath(); c.ellipse(x, yt, r, ry, 0, 0, 6.2832); c.fill();
          c.save(); c.beginPath(); c.ellipse(x, yt, r, ry, 0, 0, 6.2832); c.clip();
          feather(c, x - r * .3, yt - ry * .3, r * .35, '255,246,210', .55);   // 油亮
          c.globalAlpha *= hs === 'burnt' ? 1 : .75; c.drawImage(noiseTex(hs), x - r, yt - ry, r * 2, ry * 2);
          c.restore();
        }
        function bgDown(e) {
          if (S.busy) return; const t = tool(pick); e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) {}
          if (!t) { $('hint').textContent = '先在下面點一樣料'; return; }
          const q = bgPt(e);if(t.id in stock){placeFood(t.id,q);return}
          const f = flowOf(t);
          if (f) { fx.hit('pour', .6); const out = bgLayout(1e12).out, top = out[out.length - 1], i = out.length - 1, a = { id: t.id, cols: f, k: sauceK(t), pts: [] }; top.L.sauce.push(a); BG.ops.push({ i }); bgPtr = { a, top }; bgMove(e); }
          else if (!BL[t.id] && !solidOf(t)) { $('hint').textContent = nouse(t); return; }
          else if (BG.layers.length < 18) {fx.hit('plate',.45); BG.layers.push({ id: t.id, dx: Math.max(-18, Math.min(18, (q[0] - 200) * .3)), seed: Math.random() * 100, b: performance.now(), sauce: [] }); BG.ops.push('L'); }
          touch(400);
        }
        function bgMove(e) {
          if (!bgPtr) return; const q = bgPt(e), top = bgPtr.top; let u = (q[0] - top.x) / top.d.r, v = (q[1] - top.yt) / (top.d.r * BRY); const r = Math.hypot(u, v); if (r > 1) { u /= r; v /= r; }
          const pts = bgPtr.a.pts, l = pts[pts.length - 1]; if (!l || Math.hypot(u - l.u, v - l.v) > .03) { pts.push({ u, v }); touch(); }
        }
        function bodyIcon(c, t) {   // 蛋糕體的小圖：一小塊切面，換成這一樣會長怎樣
          const b = Object.assign({}, (S && S.body) || {}, { [t.part]: t.id }), SP = tool(b.sponge) || tool('sp_vanilla'), FI = tool(insideOf(b)[0]) || SP, CO = tool(b.coat) || tool('co_white');
          const R = (y, hh, col) => { c.fillStyle = col; c.fillRect(7, y, 26, hh); }, E = (ex, ey, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, 0, 0, 6.2832); c.fill(); };
          c.save(); c.beginPath(); c.moveTo(10, 8); c.lineTo(30, 8); c.quadraticCurveTo(33, 8, 33, 11); c.lineTo(33, 33); c.lineTo(7, 33); c.lineTo(7, 11); c.quadraticCurveTo(7, 8, 10, 8); c.clip();
          R(8, 25, SP.c); R(8, 4, CO.top); R(18.5, 4.5, insideCol(FI)); R(30, 3, SP.crust);
          if (FI.fruit === 'straw') for (let i = 0; i < 3; i++) E(11.5 + i * 8.5, 20.8, 3, 1.4, '#e25563');
          else if (FI.fruit === 'blue') for (let i = 0; i < 4; i++) E(10 + i * 6.6, 20.8, 1.7, 1.5, '#3b4690');
          else if (FI.fruit === 'bean') for (let i = 0; i < 6; i++) E(9 + i * 4.4, 20.4 + (i % 2), 1.2, .9, '#7a2a22');
          if (SP.chip) for (let i = 0; i < 7; i++) E(9 + rnd(i + 3) * 22, (i % 2 ? 14 : 26) + rnd(i) * 2, 1.2, .9, '#3d2014');
          for (let i = 0; i < 6; i++) E(9 + rnd(i + 11) * 22, (i % 2 ? 15 : 27), .9, .6, SP.crumb);
          c.restore();
        }
        function bgIcon(c, t) {
          if (BSAUCE[t.id]) { c.lineCap = 'round'; [[BSAUCE[t.id][1], 9, 2], [BSAUCE[t.id][0], 7, 0]].forEach(([col, w, o]) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(8, 14 + o); c.lineTo(30, 14 + o); c.lineTo(10, 22 + o); c.lineTo(32, 22 + o); c.lineTo(12, 30 + o); c.stroke(); }); return; }
          c.save(); c.translate(20, 22); c.scale(.2, .2); const d = BL[t.id]; bgDraw(c, { L: { id: t.id, seed: 3 }, d, x: 0, yb: d.h / 2 + (t.id === 'bunT' ? 20 : 0), yt: -d.h / 2 + (t.id === 'bunT' ? 20 : 0) }); c.restore();
        }
        // ══ 什麼料都能放到任何一個檯子 ══
        const hexRgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
        const KFCOL = { espresso: ['#6e4020', '#43260f'], water: ['#cfe6f0', '#a9cbd8'], kmilk: ['#fffaf0', '#dccfb4'], cocoa: ['#5a3220', '#3d2014'], cinnamon: ['#b8692c', '#8f4d1c'] };
        const isDust = (t) => t.id === 'cocoa' || t.id === 'cinnamon';
        function flowOf(t) {      // 「會流的」（醬、奶油、飲料）回一組顏色 [面, 邊]；不是就回 null
          if (!t) return null;
          if (t.kind === 'sauce') return t.grain ? null : [t.col, t.rim]; if (t.kind === 'pipe') return [t.col, t.shade];
          if (t.kind === 'bfill') return [t.c, t.rim];   // 麵包的餡拿到別檯＝一種醬
          if (t.kind === 'ice') return [t.col, mix(t.col, '#3a2216', .3)];   // 糖霜拿到別檯也是一種醬
          if (t.kind === 'cliq') { const q = LIQ[t.id].rgb; return [kRgb(q), kRgb(q.map(v => v * .75))]; }
          if (t.kind === 'bg' && BSAUCE[t.id]) return BSAUCE[t.id];
          if (t.kind === 'kf' && KFCOL[t.id] && !isDust(t)) return KFCOL[t.id];
          if (t.kind === 'ccap' && t.id !== 'scoop') return ['#fffdf8', '#d9c6a4'];
          return null;
        }
        const toRgb = (col) => col[0] === '#' ? hexRgb(col) : col.match(/\d+/g).map(Number);
        const solidOf = (t) => !!t && (t.kind === 'piece' || t.kind === 'scatter' || t.kind === 'btop' || t.kind === 'ctop' || t.kind === 'cice' || t.id === 'scoop' || (t.kind === 'bg' && !!BL[t.id]) || isDust(t) || !!t.grain);
        function drawAny(c, t, x, y, k, seed, baked) {   // 把任何一樣「一塊一塊的料」畫在 (x,y)，k＝大小倍率
          if (!t) return;
          if(t.prepared)return cookFood(c,t.id,x,y,t.scale*k,.97);
          if (t.grain) riceClump(c, t, x, y, k, seed);
          else if (t.kind === 'piece' || t.kind === 'scatter') drawPiece(c, t.id, x, y, (t.r || 6) * k, seed, baked);
          else if (t.kind === 'ctop') cupPiece(c, t.id, x, y, 1.5 * k, seed);
          else if (t.kind === 'cice') cupIce(c, x, y - 4 * k, k);
          else if (t.id === 'scoop') cupScoop(c, x, y - 14 * k, .62 * k);
          else if (t.kind === 'bg' && BL[t.id]) { const d = BL[t.id]; c.save(); c.translate(x, y); c.scale(.34 * k, .34 * k); bgDraw(c, { L: { id: t.id, seed }, d, x: 0, yb: d.h / 2, yt: -d.h / 2 }); c.restore(); }
          else if (t.kind === 'btop') { const one = /^bt_(almond|pearl|cheese)$/.test(t.id); for (let i = 0; i < (one ? 1 : 3); i++) brTopDraw(c, t.id, x + (one ? 0 : (rnd(seed + i) - .5) * 9 * k), y + (one ? 0 : (rnd(seed + i + 3) - .5) * 5 * k), 1.2 * k, rnd(seed + i + 5) * 3, baked === 'burnt' ? 1 : baked === 'good' ? .7 : baked === 'raw' ? .2 : 0); }   // 麵包外面撒的拿到別檯
          else if (isDust(t)) { c.fillStyle = KFCOL[t.id][0]; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(x + (rnd(seed + i) - .5) * 14 * k, y + (rnd(seed + i + 5) - .5) * 8 * k, 1.5 * k, 0, 6.2832); c.fill(); } }
        }
        function greensBundle(c, seed) {   // 便當裡的燙青菜：六根疊成一撮，撒幾粒芝麻
          c.save(); c.scale(.5, .5); c.rotate(-.065);
          const oval = (x, y, w, h, a, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, w, h, a, 0, Math.PI * 2); c.fill(); };
          const line = (d, color, w) => { c.strokeStyle = color; c.lineWidth = w; c.stroke(new Path2D(d)); };
          c.lineCap = 'round'; c.lineJoin = 'round';
          oval(0, 8, 37, 10, -.06, '#46371737');
          const leaf = new Path2D('M-12 1 Q-13 -6 -5 -7 C-2 -12 5 -9 6 -7 C13 -9 18 -3 14 1 Q17 6 10 7 C8 11 2 10 -1 8 Q-11 10 -12 1Z');
          [[-32, -8, 12, -11, -.23], [-29, -3, 22, -7, .06], [-36, 2, 7, -6, -.34], [-30, 8, 21, 2, .18], [-25, 12, 11, 8, .14], [-33, 6, 2, 3, -.23]].forEach(([x, y, x1, y1, rot], i) => {
            const v = rnd(seed + i) * 3 - 1.5, xx = x1 + v, yy = y1 + v * .6, d = 'M' + x + ' ' + y + ' Q-14 ' + (y - 5) + ' ' + xx + ' ' + yy;
            line(d, '#47803a', 8); line(d, i % 2 ? '#95c950' : '#b2dc69', 6); line('M' + x + ' ' + (y - 1) + ' q7 -2 16 -2', '#e7f6a7', 2);
            oval(x - .6, y, 1.9, 2.84, .16, '#d5ea85');
            c.save(); c.translate(xx, yy); c.rotate(rot + v * .067);
            c.fillStyle = ['#408644', '#408b39', '#63ab3e', '#337d36', '#4d9b3d', '#66ab3b'][i]; c.strokeStyle = '#336e31'; c.lineWidth = 1.3; c.stroke(leaf); c.fill(leaf);
            line('M-12 1 Q-4 -1 9 0 M-4 0 l5 -5 M1 0 l4 4 M-6 0 l3 4', '#b5da75', 1.15); line('M3 -5 Q9 -7 11 -3', '#91c55c', 1.6);
            c.restore();
          });
          [[-17, -7, .8], [-9, 0, -.3], [-12, 7, .3], [6, -9, 1.7], [16, -6, -.6], [21, 3, 1.3], [1, 6, -.7], [10, 11, .2]].forEach(([x, y, a]) => oval(x, y, 1.85, .93, a, '#ffe7a3'));
          c.restore();
        }
        function surfTool(t) {    // 蛋糕／披薩／便當這種「在面上擺」的檯子，把別檯的料翻成它聽得懂的四種：抹的、擠的、撒的、擺的
          if (!t) return null; if (t.kind === 'sauce' || t.kind === 'pipe' || t.kind === 'piece' || t.kind === 'scatter') return t;
          if (t._surf !== undefined) return t._surf; if (t.kind === 'btop') return (t._surf = { id: t.id, kind: 'scatter' }); let o = null; const f = flowOf(t);
          if (t.kind === 'ccap' && f) o = { id: t.id, kind: 'pipe', col: f[0], shade: f[1], hi: '#ffffff', w: 17 };
          else if (f) o = { id: t.id, kind: 'sauce', col: f[0], rim: f[1], hi: f[0], w: t.kind === 'bg' || t.kind === 'ice' ? 9 : 16 };
          else if (t.kind === 'ctop' || isDust(t)) o = { id: t.id, kind: 'scatter' };
          else if (solidOf(t)) o = { id: t.id, kind: 'piece', r: t.kind === 'bg' ? 26 : 13 };
          return t._surf = o;
        }
        const NOUSE = '這一樣只有咖啡檯用得到';
        const nouse = (t) => t && /^b(mix|flour|tool|act|wash)$/.test(t.kind) ? '這一樣只有麵包檯用得到' : NOUSE;
        // ══ 麵包（11-13：選麵粉、調出軟硬濕、加內餡、外面撒裝飾、進烤箱前手動捏形狀，烤完會膨脹上色；照小樣搬進來）══
        //   麵團是一張「從上面看每一格多高」的高度圖（1 格＝1 點），照 45 度一欄一欄往上疊著畫（後面的被前面擋住），所以捏成什麼形狀、膨多高、割紋裂開都是現算的。
        //   外形＝72 個方向各一個半徑：捏＝拉動那個方向，面積不變（拉長一邊、別邊就變細）。高度＝離邊多遠（圓角）→ 模糊兩次 → 再加沒揉的坑疤、割紋、乾裂。
        //   顏色：沒烤＝麵粉色；烤＝麵粉色→金黃→這種麵粉的外皮色→深褐→焦（糖、牛奶、蛋、蛋液上色快，高的地方先上色）；割紋裡面淺；光從左前上方來，蛋液和濕麵團會反光。
        //   選了餡（或別檯會流的料）麵團就攤開，點一下放一匙；換別的工具就包起來。烤的時候在畫面裡看得到它膨、上色；拿出來可以切開看裡面（孔洞照乾濕軟硬、餡在中間）。
        const BCY = 168, BNA = 72, BV0 = -150, BGW = W, BGH = H, BRS = 2;   // 盤面中心、外形分幾個方向、高度圖範圍（橫 0～399、前後 -150～149）、麵團那層畫幾倍
        const bcl = (x, a, b) => Math.max(a, Math.min(b, x));
        const bmx = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        const bcss = (q, al) => 'rgba(' + (q[0] | 0) + ',' + (q[1] | 0) + ',' + (q[2] | 0) + ',' + (al == null ? 1 : al) + ')';
        const BGOLD = [239, 196, 124], BDARK = [77, 43, 20], BBURNT = [35, 19, 10], BWHITE = [255, 252, 244], BWASH = [243, 200, 112];
        const BMIX = ['b_water', 'b_milk', 'b_egg', 'b_butter', 'b_sugar', 'b_yeast'];
        let BR = null, brPtr = null, brA = null, brFing = null, brCutNow = null;
const DIPS=[['原味',null],['草莓','#f58ca2'],['巧克力','#80412f'],['抹茶','#98b75d']];
        const bHx = {}, bh = (h) => bHx[h] || (bHx[h] = hexRgb(h));
        const brPz = { raw: 'raw', light: 'raw', good: 'good', dark: 'good', burnt: 'burnt' };   // 麵包的烤度 → 別檯的料認得的那三種
        function brArr() {   // 第一次用麵包檯才開這些陣列（一個後廚窗口一份，關窗就跟著丟）
          if (brA) return brA;
          const n = BGW * BGH, o = doc.createElement('canvas'); o.width = BGW * BRS; o.height = BGH * BRS;
          const ox = o.getContext('2d'), img = ox.createImageData(o.width, o.height);
          brA = { Z: new Float32Array(n), ZF: new Float32Array(n), DI: new Float32Array(n), CUTD: new Float32Array(n).fill(99), COL: new Uint32Array(n), TB: new Float32Array(n),
            off: o, ox, img, buf: new Uint32Array(img.data.buffer), pick: new Int32Array(o.width * o.height), BB: { i0: 0, i1: 0, j0: 0, j1: 0 }, ZMAX: 1 };
          return brA;
        }
        function brInit() {
          BR = { hole: 0, dip: 0, fl: 'bf_bread', form: '', mix: { b_water: 0, b_milk: 0, b_egg: 0, b_butter: 0, b_sugar: 0, b_yeast: 0 }, knead: 0, relax: false, fills: [], flat: 0, Rr: new Float32Array(BNA).fill(60),
            cuts: [], wash: new Float32Array(100 * 75), tops: [], p: 0, t0: 0, run: false, cut: false, steamT: -9e9, hist: [] };
          brPtr = null; brCutNow = null; pick = 'b_knead'; brArr().CUTD.fill(99);
        }
        function brFl() { const f = tool(BR.fl) || tool('bf_bread'); if (!f.D) { f.D = hexRgb(f.dough); f.C = hexRgb(f.crust); f.S = f.speck ? hexRgb(f.speck) : null; } return f; }
        function brP() {   // 這團麵現在怎樣：L＝加了幾匙水份、wet 乾(-1)～濕(1)、soft 硬(-1)～軟(1)、rise 會膨多少、br 上色多快、area 攤平有多大
          const m = BR.mix, f = brFl(), L = m.b_water + m.b_milk * .9 + m.b_egg * .8, wet = bcl((L - f.ideal) / 3, -1, 1), fat = m.b_butter + m.b_egg * .5 + m.b_milk * .3;
          return { L, wet, soft: bcl(fat / 3.5 - f.hard * .7 + .15 + Math.max(0, wet) * .25, -1, 1), rise: [.12, .6, .88, 1.05][Math.min(3, m.b_yeast)] * f.rise * (BR.knead > .6 ? 1 : .72),
            br: 1 + m.b_sugar * .14 + m.b_milk * .07 + m.b_egg * .1, area: Math.PI * 3600 * (1 + .03 * (L + m.b_butter * .6)) * (1 + .3 * Math.max(0, wet)) };
        }
        function brRat(a) { const x = ((a / 6.283185) % 1 + 1) % 1 * BNA, i = Math.floor(x), t = x - i; return BR.Rr[i % BNA] * (1 - t) + BR.Rr[(i + 1) % BNA] * t; }
        function brNorm(A) { let s = 0; for (let i = 0; i < BNA; i++) s += BR.Rr[i] * BR.Rr[i]; const k = Math.sqrt((A + Math.PI * BR.hole ** 2) / (s * Math.PI / BNA)); for (let i = 0; i < BNA; i++) BR.Rr[i] = bcl(BR.Rr[i] * k, BR.hole ? BR.hole+16 : 12, 150); }
        const brRiseK = () => BR.p > 0 ? ease(BR.p / .6) : 0;
        function brSpread() { const p = brP(), r = brRiseK(); return (1 + BR.flat * .22) * (1 + p.rise * .14 * r + Math.max(0, p.wet) * .1 * r); }
        function brHmul() { const p = brP(); return (1 - BR.flat * .55) * (1 + p.rise * .95 * brRiseK() * (1 - Math.max(0, p.wet) * .4)); }
        function brBakeLv() { const p = BR.p; return p <= 0 ? 0 : p < .8 ? Math.max(0, p - .04) * .98 : .745 + (p - .8) * 2.4; }
        
// 斷面繞著手捏的外緣走一圈。甜甜圈斷面兩端在底部相接，普通麵包在中心軸收口。
const SECTORS=216, STRIPS=48, ROW=STRIPS+1, RES=BGW*BRS;
function breadMesh(){
 const A=brArr();
 if(!A.surface){
  const count=SECTORS*ROW, field=()=>new Float32Array(count);
  A.surface={x:field(),y:field(),height:field(),u:field(),v:field(),r:field(),g:field(),b:field(),depth:new Float32Array(A.buf.length)};
 }
 return A.surface
}
// 軟體深度緩衝。每個可見像素同時保留麵團座標，供手指和撒料命中。
function breadTri(M,A,a,b,c){
 const x0=M.x[a],y0=M.y[a],dx=M.x[b]-x0,dy=M.y[b]-y0,ex=M.x[c]-x0,ey=M.y[c]-y0;
 const det=dx*ey-dy*ex;if(Math.abs(det)<1e-6)return;
 const xL=Math.max(0,Math.ceil(Math.min(x0,M.x[b],M.x[c]))),xR=Math.min(RES-1,Math.floor(Math.max(x0,M.x[b],M.x[c])));
 const yL=Math.max(0,Math.ceil(Math.min(y0,M.y[b],M.y[c]))),yR=Math.min(BGH*BRS-1,Math.floor(Math.max(y0,M.y[b],M.y[c])));
 const db=ey/det,dc=-dy/det;
 for(let y=yL;y<=yR;y++){
  let wb=((xL-x0)*ey-(y-y0)*ex)/det,wc=((y-y0)*dx-(xL-x0)*dy)/det;
  for(let x=xL;x<=xR;x++,wb+=db,wc+=dc){
   const wa=1-wb-wc;
   if(wa<-.00001||wb<-.00001||wc<-.00001)continue;
   const q=y*RES+x,z=wa*M.height[a]+wb*M.height[b]+wc*M.height[c];
   if(z<=M.depth[q])continue;
   M.depth[q]=z;
   const u=wa*M.u[a]+wb*M.u[b]+wc*M.u[c],v=wa*M.v[a]+wb*M.v[b]+wc*M.v[c];
   if(A.pick)A.pick[q]=Math.round(u)+(Math.round(v)-BV0)*BGW;
   const cr=wa*M.r[a]+wb*M.r[b]+wc*M.r[c],cg=wa*M.g[a]+wb*M.g[b]+wc*M.g[c],cb=wa*M.b[a]+wb*M.b[b]+wc*M.b[c];
   if(M.decals&&wa*M.upper[a]+wb*M.upper[b]+wc*M.upper[c]>.5){
     const n=4*(Math.floor(u*BRS)+Math.floor((v-BV0)*BRS)*RES),t=M.decals[n+3]/255;
     if(t){
      const r=cr+(M.decals[n]-cr)*t,g=cg+(M.decals[n+1]-cg)*t,b=cb+(M.decals[n+2]-cb)*t;
      A.buf[q]=(255<<24|b<<16|g<<8|r)>>>0;continue
     }
   }
   A.buf[q]=(255<<24 | cb<<16 | cg<<8 | cr)>>>0
  }
 }
}
function brRoundSurface(viewMesh){
 const M=breadMesh(),A=brArr(),p=brP(),f=brFl(),sp=brSpread(),hm=brHmul(),bk=brBakeLv(),rk=brRiseK(),hole=BR.hole;
 const glaze=hole&&BR.dip?bh(DIPS[BR.dip][1]):null,nz=_brNoise(),cutWidth=3+8*rk;
 const H=30*(1-.55*Math.max(0,p.wet)+.12*Math.max(0,-p.wet));
 M.depth.fill(-1);A.buf.fill(0);A.pick.fill(-1);
 const step=Math.PI*2/SECTORS;
 // 底部稍微壓平，外側和內側都捲回接觸帶。糖衣邊緣沿著同一曲面分段。
 function radius(a){
   return brRat(a)*(1+(1-BR.knead)*.13*(_brVn(Math.cos(a)*1.6+5,Math.sin(a)*1.6+5)-.5))
 }
 for(let i=0;i<SECTORS;i++){
  const a=i*step,ca=Math.cos(a),sa=Math.sin(a),R=radius(a),slope=(radius(a+step)-radius(a-step))/(2*step);
  const width=R-hole,half=hole?width*.5:width;
  const h=hole?Math.min(H*1.32,Math.pow(half/20,.63)*23.5)*hm:H*hm;
  const mid=hole ? .46 : .29,baseH=h*mid;
  const drip=Math.pow(.5+.5*Math.cos(11*a+1.4*Math.sin(5*a)),3);
  const outside=.57+.065*Math.sin(7*a)-(.33+.14*Math.sin(3*a))*drip;
  const inside=2.45+.11*Math.sin(9*a+.8);
  for(let l=0;l<=STRIPS;l++){
   const k=i*ROW+l;
   let t=Math.PI*(l/STRIPS-.5);
   if(hole){
    if(l<12)t=-Math.PI/2+(Math.PI/2+outside-.023)*l/11;
    else if(l<=36)t=outside+(inside-outside)*(l-12)/24;
    else t=inside+.023+(Math.PI*1.5-inside-.023)*(l-37)/11
   }
   const cs=Math.cos(t),sn=Math.sin(t),at=hole?(1+cs)*.5:cs;
   const r=hole+width*at,u=200+r*ca,v=r*sa,iu=Math.round(u),iv=Math.round(v),j=iu+(iv-BV0)*BGW;
   const vertical=h*(sn>=0?1-mid:mid*(hole?1.065:1.31));
   const cut=sn>0?Math.max(0,1-A.CUTD[j]/cutWidth):0,wear=(nz.NZ1[j]-.5)*(1-BR.knead)*3.5;
   const icing=glaze&&l>=12&&l<=36,edge=icing?Math.min(l-12,36-l):0;
   let z=Math.max(0,baseH+sn*vertical);
   if(sn>0){
    z=Math.max(baseH,z+sn*(wear-cut*cut*(2.5+5*rk)*hm));
    if(icing)z+=edge===0?.28:1.06
   }
   M.u[k]=u;M.v[k]=v;M.x[k]=(200+(u-200)*sp)*BRS;M.y[k]=(BCY+v*sp*K-z)*BRS;M.height[k]=z;
   // 橢圓法線隨外圈的捏形方向偏轉。糖衣的反光只佔一小片。
   const tangent=at*slope/Math.max(1,r),radial=cs*vertical;
   let nx=radial*(ca+sa*tangent),ny=radial*(sa-ca*tangent),up=sn*half*sp*.785;
   const inv=1/Math.max(.0001,Math.hypot(nx,ny,up));nx*=inv;ny*=inv;up*=inv;
   const lambert=Math.max(0,-nx*.48-ny*.18+up*.86);
   const shine=Math.max(0,-nx*.32+ny*.39+up*.86),wa=brWashAt(iu,iv-BV0);
   const occlusion=.70+.30*Math.min(1,z/(.32*h));
   let color,light,glint;
   if(icing){
    color=glaze;light=.815+.22*lambert;
    glint=8+47*Math.pow(shine,21)+10*Math.pow(shine,5);
    if(!edge){light*=.92;glint=1}
    else if(edge===1)glint+=Math.max(0,lambert-.48)*53
   }else{
    const brown=bk*(1+(p.br-1)*.5)*(1+.1*wa)*(.87+.13*Math.max(0,up)-.095*Math.cos(2*t))*(1-.7*cut)+bk*.075*(nz.NZ1[j]-.5);
    color=brRamp(brown,f);
    if(!bk&&wa)color=bmx(color,BWASH,.25*wa);
    if(f.S&&nz.SPK[j]>.968)color=bmx(color,f.S,.48);
    light=(.84+.245*lambert+.096*up-.08*nx)*occlusion;
    if(glaze&&(l===11||l===37))light*=.77;
    if(p.wet<-.3&&rk>.3&&Math.abs(nz.NZ2[j]-.5)<.012+.02*(-p.wet))light*=.79;
    glint=(8+wa*42)*Math.pow(shine,16);
   }
   const grain=(nz.SPK[j]-.5)*(icing?1:9);
   if(viewMesh){
   const V=viewMesh;
   V.nx[k]=z===0?0:nx;V.ny[k]=z===0?0:ny;V.nz[k]=z===0?-1:up;
   V.red[k]=color[0]+grain;V.green[k]=color[1]+grain;V.blue[k]=color[2]+grain;
   V.shade[k]=icing?(!edge ? .91 : 1.03):glaze&&(l===11||l===37) ? .77 : 1;
   V.gloss[k]=icing?49:8+wa*42;V.upper[k]=sn>0?1:0;
 }
 M.r[k]=bcl(color[0]*light+glint+grain,0,255);
   M.g[k]=bcl(color[1]*light+glint+grain,0,255);
   M.b[k]=bcl(color[2]*light+glint+grain,0,255)
  }
 }
 breadFaces(M,A);
 A.ox.putImageData(A.img,0,0)
}
function breadFaces(M,A){
 for(let i=BR.cut?SECTORS/2:0;i<SECTORS;i++){
  const adj=((i+1)%SECTORS)*ROW;
  for(let l=0;l<STRIPS;l++){
   const a=i*ROW+l,b=adj+l;
   breadTri(M,A,a,b,a+1);breadTri(M,A,a+1,b,b+1)
  }
 }
 
}
// 在曲面上方找相鄰兩圈，讓杏仁片、糖粒和麵粉筆刷貼近實際弧度。
function meshTop(u,v){
 const M=breadMesh(),angle=(Math.atan2(v,u-200)/(2*Math.PI)+1)%1;
 const start=(Math.round(angle*SECTORS)%SECTORS)*ROW,r=Math.hypot(u-200,v);
 let z=0;
 for(let k=start;k<start+STRIPS;k++){
  const a=Math.hypot(M.u[k]-200,M.v[k]),b=Math.hypot(M.u[k+1]-200,M.v[k+1]);
  if(r<Math.min(a,b)||r>Math.max(a,b)||a===b)continue;
  z=Math.max(z,M.height[k]+(r-a)/(b-a)*(M.height[k+1]-M.height[k]))
 }
 return z/brHmul()
}
function roundShadow(c){
 const s=brSpread(),hole=BR.hole;
 c.save();if(BR.cut){c.beginPath();c.rect(0,0,W,BCY+3);c.clip()}
 for(const [shrink,dx,dy,blur,alpha] of [[.04,4,4,6,.19],[.14,1,2,3,.27],[.27,0,.4,1.4,.35]]){
  c.fillStyle='rgba(74,31,8,'+alpha+')';c.filter='blur('+blur*2+'px)';c.beginPath();
  for(let side=0;side<(hole?2:1);side++){
   for(let n=0;n<BNA;n++){
    const a=n/BNA*2*Math.PI,w=BR.Rr[n]-hole;
    const r=(side?hole+w*shrink:BR.Rr[n]-w*shrink)*s;
    const x=200+Math.cos(a)*r+dx,y=BCY+Math.sin(a)*r*K+dy;
    if(n)c.lineTo(x,y);else c.moveTo(x,y)
   }
   c.closePath()
  }
  c.fill('evenodd')
 }
 c.restore()
}


const turnBtn=doc.createElement('button');
turnBtn.type='button';turnBtn.className='spin-bread';turnBtn.hidden=true;
turnBtn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M3 9C-1 13 5 16 12 16s13-3 9-7M9 13l3 3-3 3"/></svg>轉著看';
$('stage').append(turnBtn);
const viewer=layerBox('bread-turn','轉著看麵包');
viewer.innerHTML='<div class="viewer-title"><strong></strong><button class="return" type="button">回到料理檯</button></div>'+
 '<div class="viewer-body"><canvas tabindex="0" width="800" height="600" aria-label="拖曳或用方向鍵旋轉麵包"></canvas><div class="spin-hint">按住拖曳旋轉　·　雙擊回正</div></div>'+
 '<div class="views"><button>俯看</button><button>側看</button><button>看底部</button><button>回正</button></div>';
const spinCanvas=viewer.querySelector('canvas'),views=Array.from(viewer.querySelectorAll('.views button'));
const viewLift=Math.sqrt(1-K*K);
let spin=null,dragBread=null,spinFrame=0;
const normalView=[1,0,0, 0,K,-viewLift, 0,viewLift,K];
const viewAngles=[[1,0,0,0,1,0,0,0,1],[1,0,0,0,0,-1,0,1,0],[1,0,0,0,-1,0,0,0,-1],normalView];
function setView(i){
 spin.view=viewAngles[i].slice();views.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));requestSpin()
}
// 按螢幕上的拖曳方向旋轉，不鎖上下角度。每次乘正交矩陣，跨越底面後方向仍連續。
function spinBy(dx,dy){
 const length=Math.hypot(dx,dy);if(!length)return;
 const t=length*Math.PI/(spinCanvas.clientWidth*.58),c=Math.cos(t),s=Math.sin(t),u=dx/length,v=dy/length;
 const m=spin.view;
 for(let i=0;i<3;i++){
   const d=u*m[i]+v*m[i+3],delta=(c-1)*d+s*m[i+6];
   m[i]+=u*delta;m[i+3]+=v*delta;m[i+6]=c*m[i+6]-s*d
 }
 views.forEach(b=>b.setAttribute('aria-pressed','false'));requestSpin()
}
function requestSpin(){if(!spinFrame)spinFrame=win.requestAnimationFrame(()=>{spinFrame=0;if(spin)drawSpin()})}
function spinMap(draw){
 const el=doc.createElement('canvas');el.width=RES;el.height=BGH*BRS;
 const g=el.getContext('2d');g.scale(BRS,BRS);g._px=BRS;draw(g);
 return g.getImageData(0,0,el.width,el.height).data
}
// 把圓環的上半截沿弧長攤開。即使靠近陡峭的內壁，芝麻也維持原來的長度。
function projectTopping(g,u,v){
 const angle=Math.atan2(v,u-200),r=Math.hypot(u-200,v),R=brRat(angle);
 if(!BR.hole){
   g.translate(u,v-BV0);g.rotate(angle);
   g.scale(Math.sqrt(Math.max(.12,1-(r/R)**2)),1);g.rotate(-angle);return
 }
 const half=(R-BR.hole)*.5,t=Math.acos(bcl((r-BR.hole)/half-1,-1,1));
 const q=82+34*(Math.PI/2-t);
 g.translate(200+q*Math.cos(angle),q*Math.sin(angle)-BV0);
 g.rotate(angle);g.scale(34/half,q/Math.max(1,r));g.rotate(-angle)
}
function spinningBread(){
 const ctx=spinCanvas.getContext('2d'),img=ctx.createImageData(RES,BGH*BRS),count=SECTORS*ROW;
 const field=()=>new Float32Array(count);
 const M={x:field(),y:field(),height:field(),r:field(),g:field(),b:field(),depth:new Float32Array(RES*BGH*BRS),
   nx:field(),ny:field(),nz:field(),red:field(),green:field(),blue:field(),gloss:field(),shade:field(),upper:field()};
 const A={buf:new Uint32Array(img.data.buffer),pick:null};
 brRoundSurface(M);
 const base=breadMesh(),spread=brSpread();
 M.u=base.u.slice();M.v=base.v.slice();M.z=base.height.slice();
 // 用麵團原本的平面座標記錄每粒配料，轉到背面時靠同一份深度緩衝遮擋。
 if(BR.tops.length||BR.flat>.03&&BR.fills.length)M.decals=spinMap(g=>{
  for(const T of BR.tops){
   if((BR.cut&&T.v>0)||!meshTop(T.u,T.v))continue;
   const t=tool(T.id);if(!t)continue;
   g.save();projectTopping(g,T.u,T.v);
   if(t.kind==='btop')brTopDraw(g,T.id,0,0,1,T.rot,T.post?0:Math.min(1,brBakeLv()*.9));
   else drawAny(g,t,0,0,.55,T.seed,T.post?null:brPz[S.baked]);
   g.restore()
  }
  if(BR.flat>.03)for(const F of BR.fills){
   const angle=Math.atan2(F.v,F.u-200),rad=(brRat(angle)+BR.hole)/2;
   g.save();projectTopping(g,BR.hole?200+rad*Math.cos(angle):F.u,BR.hole?rad*Math.sin(angle):F.v);g.fillStyle=brFillOf(F).c;g.beginPath();g.arc(0,0,11*BR.flat,0,Math.PI*2);g.fill();g.restore()
  }
 });
 const face=BR.cut?spinMap(g=>brCutFace(g)):null;
 const midZ=Math.max(...M.z)*.5/viewLift;
 let radius=0;
 M.X=field();M.Y=field();M.Z=field();
 for(let k=0;k<count;k++){
  M.X[k]=(M.u[k]-200)*spread;M.Y[k]=M.v[k]*spread;M.Z[k]=M.z[k]/viewLift-midZ;
  radius=Math.max(radius,Math.hypot(M.X[k],M.Y[k],M.Z[k]));
  if(M.decals&&BR.hole){
   const a=Math.floor(k/ROW)*2*Math.PI/SECTORS,half=(brRat(a)-BR.hole)/2;
   const t=Math.acos(bcl((Math.hypot(M.u[k]-200,M.v[k])-BR.hole)/half-1,-1,1));
   const q=82+34*(Math.PI/2-t);M.u[k]=200+q*Math.cos(a);M.v[k]=q*Math.sin(a)
  }
 }
 spin={ctx,img,A,M,face,midZ,scale:242/radius};
 viewer.querySelector('strong').textContent=(BR.hole?'甜甜圈':'麵包')+(BR.cut?' · 切面':'')+'　/　轉著看';
 viewer.showModal();setView(3)
}
// 剖面與外皮在同一空間。把每個可見的切面像素投回刀口平面，包含內餡和氣孔。
function spinSection(){
 const {A,M,face,scale,view:m,midZ}=spin;
 if(!face||m[7]<.001)return;
 const det=m[0]*m[5]-m[2]*m[3];
 for(let y=0;y<BGH*BRS;y++){
  const sy=(y-290)/scale;
  for(let x=0;x<RES;x++){
   const sx=(x-400)/scale;
   const X=(sx*m[5]-sy*m[2])/det,Z=(sy*m[0]-sx*m[3])/det;
   const fx=Math.round((200+X)*BRS),fy=Math.round((BCY-(Z+midZ)*viewLift)*BRS);
   if(fx<0||fx>=RES||fy<0||fy>=BGH*BRS)continue;
   const idx=(fy*RES+fx)*4,q=y*RES+x;
   if(face[idx+3]<100||M.depth[q]>X*m[6]+Z*m[8]+.12)continue;
   A.buf[q]=(255<<24|face[idx+2]<<16|face[idx+1]<<8|face[idx])>>>0
  }
 }
}
function drawSpin(){
 const {M,A,scale,view:m,ctx,img}=spin;
 M.depth.fill(-Infinity);A.buf.fill(0);
 for(let k=0;k<M.x.length;k++){
  const x=M.X[k],y=M.Y[k],z=M.Z[k];
  M.x[k]=400+scale*(m[0]*x+m[1]*y+m[2]*z);
  M.y[k]=290+scale*(m[3]*x+m[4]*y+m[5]*z);
  M.height[k]=m[6]*x+m[7]*y+m[8]*z;
  const nx=M.nx[k],ny=M.ny[k],nz=M.nz[k];
  const r=m[0]*nx+m[1]*ny+m[2]*nz,d=m[3]*nx+m[4]*ny+m[5]*nz,f=m[6]*nx+m[7]*ny+m[8]*nz;
  const diffuse=Math.max(0,-.49*r-.6*d+.63*f);
  const glint=M.gloss[k]*Math.pow(Math.max(0,-.27*r-.34*d+.9*f),23);
  const light=M.shade[k]*(.69+.345*diffuse+.08*f-.042*r);
  M.r[k]=bcl(M.red[k]*light+glint,0,255);
  M.g[k]=bcl(M.green[k]*light+glint,0,255);
  M.b[k]=bcl(M.blue[k]*light+glint,0,255);
 }
 breadFaces(M,A);spinSection();ctx.putImageData(img,0,0)
}
turnBtn.onclick=spinningBread;
views.forEach((btn,i)=>btn.onclick=()=>setView(i));
viewer.querySelector('.return').onclick=()=>viewer.close();
function spinStop(){
 if(spinFrame)win.cancelAnimationFrame(spinFrame);spinFrame=0;spin=null;dragBread=null;touch()
}
viewer.onclose=spinStop;
spinCanvas.onpointerdown=e=>{
 if(dragBread||e.button!==0)return;
 e.preventDefault();spinCanvas.setPointerCapture(e.pointerId);
 dragBread={id:e.pointerId,x:e.clientX,y:e.clientY}
};
spinCanvas.onpointermove=e=>{
 if(e.pointerId!==dragBread?.id)return;
 spinBy(e.clientX-dragBread.x,e.clientY-dragBread.y);
 dragBread.x=e.clientX;dragBread.y=e.clientY
};
spinCanvas.onlostpointercapture=spinCanvas.onpointerup=spinCanvas.onpointercancel=e=>{if(e.pointerId===dragBread?.id)dragBread=null};
spinCanvas.ondblclick=()=>setView(3);
viewer.onkeydown=e=>{
 const v={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
 if(v){e.preventDefault();const unit=spinCanvas.clientWidth*.58/12;spinBy(v[0]*unit,v[1]*unit)}
 if(e.key==='Home')setView(3)
};

function brBuild() {
          const A = brArr(), NZ = _brNoise(), Z = A.Z, DI = A.DI, p = brP(), mound = p.L === 0, GW = BGW;
          Z.fill(0);
          let rmax = 0; for (let i = 0; i < BNA; i++) rmax = Math.max(rmax, BR.Rr[i]); rmax = mound ? 62 : rmax * 1.12 + 8;
          const i0 = Math.max(4, Math.floor(200 - rmax)), i1 = Math.min(GW - 5, Math.ceil(200 + rmax)), j0 = Math.max(4, Math.floor(-rmax - BV0)), j1 = Math.min(BGH - 5, Math.ceil(rmax - BV0));
          A.BB = { i0, i1, j0, j1 };
          const lump = (1 - BR.knead) * .09;
          for (let j = j0 - 1; j <= j1 + 1; j++) for (let i = i0 - 1; i <= i1 + 1; i++) {
            const k = j * GW + i, u = i - 200, v = j + BV0, r = Math.hypot(u, v); let inside;
            if (mound) inside = r < 58;
            else { const a = Math.atan2(v, u); let rr = brRat(a); if (lump > 0) rr *= 1 + (_brVn(Math.cos(a) * 1.6 + 5, Math.sin(a) * 1.6 + 5) - .5) * 2 * lump; inside = r < rr && (!BR.hole || r > BR.hole+2); }
            DI[k] = inside && i >= i0 && i <= i1 && j >= j0 && j <= j1 ? 1e6 : 0;
          }
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * GW + i; if (!DI[k]) continue; DI[k] = Math.min(DI[k], DI[k - 1] + 1, DI[k - GW] + 1, DI[k - GW - 1] + 1.414, DI[k - GW + 1] + 1.414); }
          let dmax = 1;
          for (let j = j1; j >= j0; j--) for (let i = i1; i >= i0; i--) { const k = j * GW + i; if (!DI[k]) continue; DI[k] = Math.min(DI[k], DI[k + 1] + 1, DI[k + GW] + 1, DI[k + GW + 1] + 1.414, DI[k + GW - 1] + 1.414); if (DI[k] > dmax) dmax = DI[k]; }
          const H0 = 30 * (1 - .55 * Math.max(0, p.wet)) * (1 + .12 * Math.max(0, -p.wet)), rr = Math.min(dmax, 30), Hc = Math.min(H0, dmax * 1.1), rk = brRiseK(), cw = 3 + 8 * rk, dry = p.wet < -.3;
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const k = j * GW + i, d = DI[k]; if (!d) continue;
            if (mound) { const r = Math.hypot(i - 200, j + BV0); Z[k] = 30 * Math.pow(1 - r / 58, 1.2) * (.85 + NZ.NZ1[k] * .3); }
            else { const t = Math.min(1, d / rr); Z[k] = Hc * Math.sqrt(1 - (1 - t) * (1 - t)) * (.75 + .25 * Math.min(1, d / dmax)); }
          }
          if (!mound) { brBlur(2); brBlur(2); }
if(BR.hole) for(let v=-BR.hole;v<=BR.hole;v++){
 const half=Math.floor(Math.sqrt(BR.hole**2-v*v));
 Z.fill(0,(v-BV0)*GW+200-half,(v-BV0)*GW+201+half);
}
          A.ZMAX = 1;
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const k = j * GW + i; let z = Z[k]; if (z < .3) { Z[k] = 0; continue; }
            if (!mound) {
              z += (NZ.NZ1[k] - .5) * 4.5 * (1 - BR.knead) * Math.min(1, z / 8);
              if (A.CUTD[k] < cw) { const q = 1 - A.CUTD[k] / cw; z -= (2.5 + 5 * rk) * q * q; }
              if (dry && rk > .3 && Math.abs(NZ.NZ2[k] - .5) < .012 + .02 * (-p.wet)) z -= 2 * rk;
            }
            Z[k] = Math.max(.05, z); if (z > A.ZMAX) A.ZMAX = z;
          }
          A.ZF.set(Z);
          if (BR.cut) for (let j = Math.max(j0, -BV0 + 1); j <= j1; j++) for (let i = i0; i <= i1; i++) Z[j * GW + i] = 0;   // 切開看：前半顆拿掉
        }
        function brBlur(r) {
          const A = brArr(), { i0, i1, j0, j1 } = A.BB, Z = A.Z, TB = A.TB, n = 2 * r + 1, GW = BGW;
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * GW + i; let s = 0; for (let d = -r; d <= r; d++) s += Z[k + d]; TB[k] = s / n; }
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * GW + i; let s = 0; for (let d = -r; d <= r; d++) s += TB[k + d * GW]; Z[k] = s / n; }
        }
        function brRamp(b, f) { if (b <= 0) return f.D; if (b < .42) return bmx(f.D, BGOLD, b / .42); if (b < .78) return bmx(BGOLD, f.C, (b - .42) / .36); if (b < 1.08) return bmx(f.C, BDARK, (b - .78) / .3); return bmx(BDARK, BBURNT, Math.min(1, (b - 1.08) / .32)); }
        const BLV = (() => { const v = [-.45, .2, .87], l = Math.hypot(...v); return v.map(x => x / l); })(), BHV = (() => { const v = [BLV[0], BLV[1] + .71, BLV[2] + .71], l = Math.hypot(...v); return v.map(x => x / l); })();
        function brWashAt(i, j) { const x = i / 4 - .5, y = j / 4 - .5, a = Math.floor(x), b = Math.floor(y), t = x - a, q = y - b, g = (u, v) => u < 0 || v < 0 || u >= 100 || v >= 75 ? 0 : BR.wash[v * 100 + u];
          return (g(a, b) * (1 - t) + g(a + 1, b) * t) * (1 - q) + (g(a, b + 1) * (1 - t) + g(a + 1, b + 1) * t) * q; }
        function brColor() {
          const A = brArr(), NZ = _brNoise(), Z = A.Z, p = brP(), f = brFl(), mound = p.L === 0, hm = brHmul(), bk = brBakeLv(), rk = brRiseK(), cw = 3 + 8 * rk, dry = p.wet < -.3, { i0, i1, j0, j1 } = A.BB, GW = BGW;
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const k = j * GW + i, z = Z[k]; if (!z) continue;
            const dzx = (Z[k + 1] - Z[k - 1]) * .5 * hm, dzy = (Z[k + GW] - Z[k - GW]) * .5 * hm, nl = Math.hypot(dzx, dzy, 1), nx = -dzx / nl, ny = -dzy / nl, nz = 1 / nl;
            let sh = bcl(.38 + .7 * (nx * BLV[0] + ny * BLV[1] + nz * BLV[2]), .5, 1.12) * (.82 + .18 * Math.min(1, z / 6)), c, sp = .06;
            const wa = brWashAt(i, j);
            if (mound) { c = bmx(f.D, BWHITE, .45); if (NZ.SPK[k] > .97) c = bmx(c, f.S || [200, 180, 150], .5); }
            else {
              let b = bk * (1 + (p.br - 1) * .5) * (1 + .1 * wa) * (.7 + .3 * z / A.ZMAX) + (NZ.NZ1[k] - .5) * .25 * bk;
              if (A.CUTD[k] < cw) b *= .25 + .75 * A.CUTD[k] / cw;
              if (dry && Math.abs(NZ.NZ2[k] - .5) < .012 + .02 * (-p.wet)) { if (bk > 0 && rk > .3) b *= .35; else sh *= .8; }   // 太乾：裂紋（沒烤是暗的縫、烤了裂開露出淺色）
              c = brRamp(b, f);
              if (!bk && BR.knead < 1 && NZ.NZ2[k] > .64) c = bmx(c, BWHITE, (1 - BR.knead) * .4 * (1 - Math.max(0, p.wet)) * (NZ.NZ2[k] - .64) / .36);   // 沒揉勻：一塊塊沾著乾粉
              if (wa && !bk) c = bmx(c, BWASH, .25 * wa);
              if (f.S && NZ.SPK[k] > .985) c = bmx(c, f.S, .7);   // 全麥、黑麥、銀穗麥的麩皮點點
              if (!bk && p.wet > .3) c = bmx(c, [c[0] * .9, c[1] * .86, c[2] * .78], (p.wet - .3) / .7);
              sp = (p.wet > .3 && !bk ? .2 + .3 * p.wet : .06) * (1 - wa) + (bk ? .5 : .4) * wa;
            }
if(BR.hole && BR.dip){
 const u=i-200,v=j+BV0,a=Math.atan2(v,u),r=Math.hypot(u,v);
 const drips=Math.pow(.5+.5*Math.sin(11*a+2*Math.sin(5*a)),5);
 const band=(r-BR.hole)/(brRat(a)-BR.hole);
 const edge=Math.min(band-.16+.035*Math.sin(8*a),.77+.15*drips+.03*Math.cos(16*a)-band);
 if(edge>0){
   c=bh(DIPS[BR.dip][1]);sp=.52;
   sh=(.58+.45*Math.max(0,nz*.9-nx*.48+ny*.15))*(edge<.024?.74:1);
   if(edge>.03&&edge<.063&&ny<.12)c=bmx(c,BWHITE,.38);
 }
}
            const s = Math.pow(Math.max(0, nx * BHV[0] + ny * BHV[1] + nz * BHV[2]), !bk && p.wet > .3 ? 10 : 22) * sp * 255;
            A.COL[k] = (255 << 24 | bcl(c[2] * sh + s, 0, 255) << 16 | bcl(c[1] * sh + s, 0, 255) << 8 | bcl(c[0] * sh + s, 0, 255)) >>> 0;
          }
        }
        function brRaster() {   // 一欄一欄從前往後掃：每格是一根從盤面立到它的高度的柱子，被前面擋住的就不畫
          const A = brArr(), Z = A.Z, sp = brSpread(), hm = brHmul(), { i0, i1, j0, j1 } = A.BB, WR = BGW * BRS, HR = BGH * BRS, step = sp * K * BRS, GW = BGW;
          A.buf.fill(0); A.pick.fill(-1);
          const s0 = Math.max(0, Math.floor((200 + (i0 - 200) * sp) * BRS)), s1 = Math.min(WR - 1, Math.ceil((200 + (i1 - 200) * sp) * BRS));
          for (let sx = s0; sx <= s1; sx++) {
            const uf = 200 + (sx / BRS - 200) / sp, i = Math.floor(uf), t = uf - i; if (i < i0 || i >= i1) continue; let yb = HR;
            for (let j = j1; j >= j0; j--) {
              let k = j * GW + i; const za = Z[k], zb = Z[k + 1]; if (!za && !zb) continue; const z = za * (1 - t) + zb * t; if (z < .3) continue; if ((t >= .5 && zb) || !za) k++;
              const gy = (BCY + (j + BV0) * sp * K) * BRS, top = Math.floor(gy - z * hm * BRS), bot = Math.min(yb, Math.ceil(gy + step));
              if (top < bot) { const c = A.COL[k]; for (let y = Math.max(0, top); y < bot && y < HR; y++) { const q = y * WR + sx; A.buf[q] = c; A.pick[q] = k; } }
              if (top < yb) yb = top;
            }
          }
          A.ox.putImageData(A.img, 0, 0);
        }
        const brZ = (u, v) => { if(brP().L)return meshTop(u,v); const i = Math.round(u), j = Math.round(v) - BV0; return i < 0 || i >= BGW || j < 0 || j >= BGH ? 0 : brArr().Z[j * BGW + i]; };
        const brScr = (u, v) => { const sp = brSpread(); return [200 + (u - 200) * sp, BCY + v * sp * K - brZ(u, v) * brHmul()]; };
        function brRR(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
        function brBoard(c, oven) {
          if (oven) {   // 在烤箱裡：隔著烤箱門看（上面兩條發熱管、麵團在烤盤上）
            c.fillStyle = '#3a3d42'; brRR(c, 4, 6, 392, 290, 24); c.fill(); c.fillStyle = '#26190f'; brRR(c, 16, 18, 368, 266, 16); c.fill();
            c.save(); brRR(c, 16, 18, 368, 266, 16); c.clip(); c.fillStyle = '#382519'; c.fillRect(16, 206, 368, 80);
            const g = .6 + .4 * Math.sin(performance.now() / 180); c.strokeStyle = 'rgba(255,' + (100 + 40 * g | 0) + ',30,' + (.55 + .35 * g) + ')'; c.lineWidth = 4; c.lineCap = 'round';
            for (const y of [36, 48]) { c.beginPath(); c.moveTo(34, y); for (let x = 34; x <= 366; x += 33) c.lineTo(x, y + ((x / 33 | 0) % 2 ? 4 : -4)); c.stroke(); }
            c.fillStyle = '#1d1f22'; c.beginPath(); c.ellipse(200, BCY + 12, 178, 178 * K, 0, 0, 6.2832); c.fill();
            c.fillStyle = '#55595f'; c.beginPath(); c.ellipse(200, BCY + 6, 178, 178 * K, 0, 0, 6.2832); c.fill();
            c.fillStyle = '#3e4246'; c.beginPath(); c.ellipse(200, BCY + 6, 166, 166 * K, 0, 0, 6.2832); c.fill(); c.restore(); return;
          }
          c.fillStyle = 'rgba(0,0,0,.16)'; c.beginPath(); c.ellipse(200, BCY + 20, 188, 188 * K * .98, 0, 0, 6.2832); c.fill();
          c.fillStyle = '#a8763f'; c.beginPath(); c.ellipse(200, BCY + 14, 186, 186 * K, 0, 0, 6.2832); c.fill();     // 木板側邊
          c.fillStyle = '#d6a56a'; c.beginPath(); c.ellipse(200, BCY + 8, 186, 186 * K, 0, 0, 6.2832); c.fill();      // 木板面
          c.save(); c.beginPath(); c.ellipse(200, BCY + 8, 184, 184 * K, 0, 0, 6.2832); c.clip(); c.strokeStyle = '#c99a60'; c.lineWidth = 1.2;
          for (let i = -4; i <= 4; i++) { c.beginPath(); c.moveTo(200 + i * 44, 20); c.quadraticCurveTo(206 + i * 47, BCY, 200 + i * 44, H); c.stroke(); }
          if (!S.baked) { c.fillStyle = 'rgba(255,252,240,.55)'; for (let i = 0; i < 90; i++) { const a = rnd(i) * 6.28, d = Math.sqrt(rnd(i + 3)) * 150; c.beginPath(); c.ellipse(200 + Math.cos(a) * d, BCY + 8 + Math.sin(a) * d * K, 1.5 + rnd(i + 5) * 3, 1 + rnd(i + 6) * 1.6, 0, 0, 6.2832); c.fill(); } }   // 手粉
          c.restore();
        }
        function brShadow(c) {
          const sp = brSpread(), mound = brP().L === 0; c.save(); if (BR.cut) { c.beginPath(); c.rect(0, 0, W, BCY + 3); c.clip(); }
          for (const [o, a, g] of [[7, .08, 1.1], [5, .1, 1.05], [3, .14, 1]]) { c.fillStyle = 'rgba(0,0,0,' + a + ')'; c.beginPath();
            for (let n = 0; n <= BNA; n++) { const t = n / BNA * 6.2832, r = (mound ? 58 : brRat(t)) * sp * g, x = 200 + Math.cos(t) * r + 2, y = BCY + Math.sin(t) * r * K + o; n ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath();
 if(BR.hole){const r=(BR.hole-2)*sp/g;c.moveTo(202+r,BCY+o);c.ellipse(202,BCY+o,r,r*K,0,0,Math.PI*2)}
 c.fill('evenodd'); }
          c.restore();
        }
        const brFillOf = (F) => F.c ? F : (tool(F.id) || { c: '#c8a06a', rim: '#9a7a4a' });
        function brFills(c) {   // 攤開時放上去的餡（包起來就慢慢縮進去）
          if (BR.flat < .03 || !BR.fills.length) return;
          BR.fills.forEach((F, n) => {
            const t = brFillOf(F), angle=Math.atan2(F.v,F.u-200), rad=(brRat(angle)+BR.hole)/2,
 [x,y]=BR.hole ? brScr(200+rad*Math.cos(angle),rad*Math.sin(angle)) : brScr(F.u,F.v), r = (11 + rnd(n) * 3) * BR.flat;
            c.fillStyle = t.rim; c.beginPath(); c.ellipse(x, y + 1, r + 1.5, (r + 1.5) * K, 0, 0, 6.2832); c.fill();
            c.fillStyle = t.c; c.beginPath(); c.ellipse(x, y - 1.5, r, r * K, 0, 0, 6.2832); c.fill();
            if (t.gl) { c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(x - r * .3, y - r * .35, r * .35, r * .16, -.3, 0, 6.2832); c.fill(); }
            if (F.id === 'bfi_redbean') for (let i = 0; i < 6; i++) { c.fillStyle = '#4a1614'; c.beginPath(); c.ellipse(x + (rnd(n * 9 + i) - .5) * r * 1.3, y - 1.5 + (rnd(n * 9 + i + 4) - .5) * r * .7, 2.2, 1.4, rnd(i) * 3, 0, 6.2832); c.fill(); }
            if (F.id === 'bfi_floss') { c.strokeStyle = '#8a5526'; c.lineWidth = 1; for (let i = 0; i < 10; i++) { const a = rnd(n * 7 + i) * 6.28, px = x + (rnd(n * 5 + i) - .5) * r * 1.4, py = y - 1.5 + (rnd(n * 3 + i) - .5) * r * .8; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(a) * 4, py + Math.sin(a) * 2); c.stroke(); } }
          });
        }
        function brTopDraw(c, id, x, y, k, a, tb) {   // 麵包外面撒的（tb＝烤上色了多少 0～1）。別檯拿去放也用這支
          const E = (rx, ry, col, dy) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y + (dy || 0) * k, rx * k, ry * k, a, 0, 6.2832); c.fill(); }, M = (p, q) => bcss(bmx(bh(p), bh(q), tb));
          if (id === 'bt_sesame') { E(2.6, 1.5, 'rgba(90,55,20,.35)', .8); E(2.3, 1.2, M('#fff6e0', '#ecc888')); }
          else if (id === 'bt_bsesame') { E(2.6, 1.5, 'rgba(0,0,0,.2)', .8); E(2.3, 1.2, '#2a2420'); }
          else if (id === 'bt_oat') { E(4.2, 2.7, M('#c9ae7a', '#9a6a34'), .6); E(3.8, 2.3, M('#ecdcb0', '#cf9d5c')); }
          else if (id === 'bt_almond') { E(6, 3.3, M('#b98a54', '#8a5a2a'), .7); E(5.4, 2.8, M('#f4e3c2', '#dba25a')); }
          else if (id === 'bt_pearl') { c.fillStyle = '#e4e4e0'; c.fillRect(x - 2.2 * k, y - 1.4 * k, 4.4 * k, 3.4 * k); c.fillStyle = '#ffffff'; c.fillRect(x - 2.2 * k, y - 2.2 * k, 4.4 * k, 3 * k); }
          else if (id === 'bt_cheese') {
            if (tb > .22) { const m = Math.min(1, (tb - .22) * 3); E(4 + 2 * m, 2.4 + 1.2 * m, bcss(bmx([247, 220, 106], [234, 181, 74], m))); if (tb > .6) E(2.4, 1.3, 'rgba(150,80,20,' + Math.min(.7, (tb - .6) * 1.6) + ')'); }
            else { c.strokeStyle = '#f2cf52'; c.lineWidth = 2 * k; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - Math.cos(a) * 4 * k, y - Math.sin(a) * 2 * k); c.quadraticCurveTo(x, y - 2 * k, x + Math.cos(a) * 4 * k, y + Math.sin(a) * 2 * k); c.stroke(); }
          }
        }
        function brTops(c) {
          const tb = Math.min(1, brBakeLv() * .9);
          BR.tops.forEach(T => {
            if (BR.cut && T.v > 0) return; if (!brZ(T.u, T.v)) return; const [x, y] = brScr(T.u, T.v);
            const t = tool(T.id); if (!t) return;
            if (t.kind === 'btop') brTopDraw(c, T.id, x, y, 1, T.rot, T.post ? 0 : tb);
            else drawAny(c, t, x, y, .55, T.seed, T.post ? null : brPz[S.baked]);   // 別檯拿來放在麵包上的（草莓、糖粉…）
          });
        }
        function brCutFace(c, side=0) {   // 切開看：切面照乾濕軟硬畫孔洞，餡在中間，最上面一圈外皮
if(BR.hole&&!side){brCutFace(c,-1);brCutFace(c,1);return}
          const A = brArr(), sp = brSpread(), hm = brHmul(), p = brP(), f = brFl(), bk = brBakeLv(), jc = -BV0, { i0, i1 } = A.BB, pts = [];
 const M=breadMesh(),row=s=>s<0?SECTORS/2*ROW:0;
 const profile=s=>Array.from({length:ROW},(_,n)=>{
  const k=row(s)+n;return [M.x[k]/BRS,M.y[k]/BRS]
 });
 if(side)pts.push(...profile(side));
 else pts.push(...profile(-1),...profile(1).reverse())
          if (pts.length < 3) return;
          const xa = Math.min(...pts.map(q=>q[0])), xb = Math.max(...pts.map(q=>q[0])), wd = xb - xa; let top = BCY; pts.forEach(q => { if (q[1] < top) top = q[1]; }); const ht = BCY - top;
          const raw = BR.p < .45, crumb = raw ? bmx(f.D, [190, 180, 160], .25) : bmx(f.D, BWHITE, .28);
          c.save(); c.beginPath(); c.moveTo(...pts[0]);pts.forEach(q=>c.lineTo(...q));c.closePath(); c.closePath(); c.fillStyle = bcss(crumb); c.fill(); c.clip();
          let n, r0, r1; if (raw) { n = 8; r0 = .5; r1 = 1; } else if (p.wet > .3) { n = 22; r0 = 2.5; r1 = 7; } else if (p.soft > .25) { n = 160; r0 = .6; r1 = 1.4; } else if (p.wet < -.3) { n = 30; r0 = .5; r1 = 1; } else { n = 70; r0 = 1; r1 = 2.4; }
          n = Math.round(n * (.4 + .6 * Math.min(1, p.rise))); c.fillStyle = bcss(bmx(crumb, [120, 90, 60], .22));
          for (let i = 0; i < n; i++) { const x = xa + wd * (.05 + .9 * rnd(i + 1)), y = BCY - ht * (.08 + .8 * rnd(i + 50)), r = r0 + (r1 - r0) * rnd(i + 90); c.beginPath(); c.ellipse(x, y, r * (1 + rnd(i + 7)), r, rnd(i + 3) * 3, 0, 6.2832); c.fill(); }
          const nf = BR.fills.filter(f=>!side || (f.u<200?-1:1)===side).length, burst = brBurst();
          if (nf) {
            const fc = {}; BR.fills.forEach(F => { fc[F.id] = (fc[F.id] || 0) + 1; }); const ids = Object.keys(fc), mx = (xa + xb) / 2, my = BCY - ht * .42, rx = Math.min(wd * .34, 10 + Math.sqrt(nf) * 9), ry = Math.min(ht * .32, rx * .55), dv = ids.length > 1 ? 1.6 : 1;
            ids.forEach((id, q) => { const t = brFillOf(BR.fills.find(F => F.id === id)), o = ids.length > 1 ? (q - (ids.length - 1) / 2) * rx * .7 : 0;
              c.fillStyle = t.rim; c.beginPath(); c.ellipse(mx + o, my + 1, rx / dv + 1.5, ry + 1.5, 0, 0, 6.2832); c.fill(); c.fillStyle = t.c; c.beginPath(); c.ellipse(mx + o, my, rx / dv, ry, 0, 0, 6.2832); c.fill(); });
            if (burst) { const t = brFillOf(BR.fills[0]); c.fillStyle = t.c; c.beginPath(); c.moveTo(mx - 4, my); c.quadraticCurveTo(mx - 6, top + ht * .2, mx - 2, top - 2); c.lineTo(mx + 5, top - 2); c.quadraticCurveTo(mx + 6, top + ht * .2, mx + 4, my); c.fill(); }
          }
          c.restore();
          c.strokeStyle = bcss(brRamp(bk * (1 + (p.br - 1) * .5) * .95, f)); c.lineWidth = 1.6 + f.hard * 2.4 + (bk > 1 ? 1.2 : 0); c.lineJoin = 'round';
          c.beginPath(); c.moveTo(...pts[0]);pts.forEach(q=>c.lineTo(...q));c.closePath(); c.stroke();
          if (burst) { const t = brFillOf(BR.fills[0]); c.fillStyle = t.c; c.beginPath(); c.ellipse((xa + xb) / 2, top - 1, 8, 3, 0, 0, 6.2832); c.fill(); }
        }
        const brBurst = () => BR.fills.length > 3 && brP().rise > .5 && BR.p >= .45;   // 餡放太多＋膨很大＝爆餡
        function brSteam(c, now) {
          const t = (now - BR.steamT) / 3200; if (t < 0 || t > 1) return; c.lineCap = 'round';
          for (let i = 0; i < 4; i++) { const k = (t + i * .22) % 1, x = 155 + i * 30, y = BCY - 50 - k * 70; c.strokeStyle = 'rgba(255,255,255,' + (.5 * (1 - k) * (1 - t)) + ')'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y + 26); c.bezierCurveTo(x - 10, y + 16, x + 10, y + 8, x, y); c.stroke(); }
        }
        function renderBread(c, now) {
          if (!BR) return;
          const oven = BR.run && !snapping;
          brBoard(c, oven);
          if(brP().L){brRoundSurface();roundShadow(c)}
          else{brBuild();brColor();brRaster();brShadow(c)}
          c.drawImage(brArr().off, 0, 0, W, H);
          brFills(c); brTops(c); if (BR.cut) brCutFace(c);
if(!snapping&&!oven&&!S.baked&&pick==='b_pinch'&&brP().L&&!brPtr){
 const y=BCY-(BR.hole?4:brZ(200,0)*brHmul());
 c.save();c.strokeStyle='rgba(129,62,21,.8)';c.setLineDash([3,3]);c.lineWidth=1.3;
 c.beginPath();c.ellipse(200,y,10,6.2,0,0,Math.PI*2);c.stroke();c.restore();
}
          if (oven) { c.save(); brRR(c, 16, 18, 368, 266, 16); c.clip(); c.fillStyle = 'rgba(255,120,40,.10)'; c.fillRect(0, 0, W, H); c.restore(); }
          if (!snapping) brSteam(c, now);
        }
        function brRebuildCut() {
          const A = brArr(); A.CUTD.fill(99);
          BR.cuts.forEach(cc => { for (let s = 1; s < cc.length; s++) {
            const a = cc[s - 1], b = cc[s], u0 = Math.floor(Math.min(a[0], b[0]) - 14), u1 = Math.ceil(Math.max(a[0], b[0]) + 14), v0 = Math.floor(Math.min(a[1], b[1]) - 14), v1 = Math.ceil(Math.max(a[1], b[1]) + 14), dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
            for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) { const j = v - BV0; if (u < 0 || u >= BGW || j < 0 || j >= BGH) continue; const t = bcl(((u - a[0]) * dx + (v - a[1]) * dy) / L2, 0, 1), d = Math.hypot(u - a[0] - dx * t, v - a[1] - dy * t), k = j * BGW + u; if (d < A.CUTD[k]) A.CUTD[k] = d; }
          } });
        }
        function brHit(x, y) { const A = brArr(), xi = Math.floor(x * BRS), yi = Math.floor(y * BRS); if (xi < 0 || yi < 0 || xi >= BGW * BRS || yi >= BGH * BRS) return null; const k = A.pick[yi * BGW * BRS + xi]; return k >= 0 ? [k % BGW, Math.floor(k / BGW) + BV0] : null; }
        function brGround(x, y) { const sp = brSpread(); return [200 + (x - 200) / sp, (y - BCY) / (sp * K)]; }
        // 起始形狀：點一下整顆換成那個輪廓，再用「捏」拉邊。面積照這團麵的份量，換形狀不會變大變小
        const FORMS = {
          ring: ['甜甜圈', 'M2 13a12 10 0 1 0 24 0a12 10 0 1 0 -24 0M9 13a5 4 0 1 0 10 0a5 4 0 1 0 -10 0'],
          bun: ['圓形', 'M4 13C4 2 24 2 24 13C24 23 4 23 4 13Z'],
          bloom: ['小花', 'M14 6C18 -1 25 5 21 10C30 12 25 21 20 18C19 26 10 26 10 19C2 23 -1 13 6 11C1 5 10 0 14 6Z'],
          heart: ['愛心', 'M14 22C-8 9 8 -2 14 8C19 -2 36 9 14 22Z'],
          cat: ['貓耳', 'M4 11L5 3Q6 1 11 7L17 7Q22 1 23 3L24 12C28 25 0 25 4 11Z'],
        };
        const FORM_R = {   // [離正上方幾度, 半徑倍率]：左右對稱，中間的角度照兩邊補
          cat: [[0, .65], [25, .71], [30, .78], [38, 1.63], [41, 1.79], [46, 1.52], [58, 1.11], [78, 1.1], [90, 1.13], [110, 1.11], [135, .98], [160, .87], [180, .84]],
          heart: [[0, .32], [9, .53], [19, .85], [33, 1.10], [48, 1.19], [65, 1.2], [77, 1.16], [90, 1.06], [110, .94], [135, .88], [155, .94], [175, 1.15], [180, 1.21]] };
        const forms = $('forms');
        // 甜甜圈烤好後沾的糖衣
        const glaze = doc.createElement('div'); glaze.className = 'ock-glaze'; glaze.hidden = true; forms.after(glaze);
        DIPS.forEach(([name, col], i) => { const b = doc.createElement('button'); b.type = 'button'; b.textContent = name; b.style.setProperty('--dip', col || '#ecbd71'); b.onclick = () => { brSnap(); BR.dip = i; formsUI(); touch(); }; glaze.append(b); });
        let mirror = true;   // 對稱捏＝左右一起動
        forms.innerHTML = Object.keys(FORMS).map(k => '<button type="button" data-form="' + k + '"><svg viewBox="0 0 28 26" aria-hidden="true"><path fill-rule="evenodd" d="' + FORMS[k][1] + '"/><path class="hi" d="M10 11l2 -1"/></svg>' + FORMS[k][0] + '</button>').join('') + '<button type="button" data-mirror aria-pressed="true"><i class="fa-solid fa-arrows-left-right"></i>對稱捏</button>';
        function formsUI() {   // 只在麵包檯、還沒進烤箱時出現；還是乾麵粉就先灰著
          const on = st === 'bread' && !!BR && !BR.run; forms.hidden = !(on && !S.baked);
          glaze.hidden = !(on && BR.hole && S.baked); if (!glaze.hidden) Array.from(glaze.children).forEach((b, i) => b.setAttribute('aria-pressed', i === BR.dip));
          turnBtn.hidden = !(on && brP().L);
          if (on) forms.querySelector('[data-form=ring]').setAttribute('aria-pressed', !!BR.hole);
          if (!forms.hidden) { const dry = !brP().L; forms.querySelectorAll('button').forEach(b => { b.disabled = dry; }); }
        }
        function formR(k, t) {
          const a = Math.abs(Math.atan2(Math.cos(t), -Math.sin(t))) * 180 / Math.PI;   // 離正上方幾度
          if (k === 'bun' || k === 'ring') return 1;
          if (k === 'bloom') { const h = ((a + 30) % 60 - 30) * Math.PI / 180; return .65 * Math.cos(h) + Math.sqrt(.335 ** 2 - (.65 * Math.sin(h)) ** 2); }
          const keys = FORM_R[k], j = keys.findIndex(q => q[0] >= a); if (j === 0) return keys[0][1];
          const [x0, y0] = keys[j - 1], [x1, y1] = keys[j]; return y0 + (y1 - y0) * (a - x0) / (x1 - x0);
        }
        function takePinch() {   // 換形狀、換捏法：手上順便換成「捏」
          pick = 'b_pinch'; BR.relax = false; toolbar(); brPicked(tool(pick)); touch();
          root.querySelectorAll('.ock-ing').forEach(b => b.classList.toggle('on', b.dataset.id === pick || b.dataset.id === BR.fl));
        }
        forms.addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b || st !== 'bread' || S.busy || S.baked || !brP().L) return;
          if (b.hasAttribute('data-mirror')) { mirror = !mirror; b.setAttribute('aria-pressed', mirror); b.lastChild.textContent = mirror ? '對稱捏' : '自由捏'; takePinch(); return; }
          brSnap(); BR.form = b.dataset.form; BR.hole = BR.form === 'ring' ? 32 : 0; for (let i = 0; i < BNA; i++) BR.Rr[i] = formR(b.dataset.form, 2 * Math.PI * i / BNA);
          brNorm(brP().area); takePinch(); formsUI(); if (BR.hole) $('hint').textContent = '拖洞口調大小，捏外圈改形狀。烤好後可以沾糖衣。';
        });
        function pinchDown(x, y) {   // 捏：從按下去那個方向的邊拉（按在麵團外面太遠不算）；按在正中央＝開洞、調洞口
          const reach = Math.hypot(x - 200, (y - BCY) / K);
          if (BR.hole ? reach < BR.hole * brSpread() + 7 : Math.hypot(x - 200, (y - BCY + brZ(200, 0) * brHmul()) / K) < 19) { BR.relax = false; brPtr.ring = { x, y, base: BR.hole || 20, start: reach, had: !!BR.hole }; return; }
          const z = brHit(x, y), h = z || brGround(x, y), u = h[0] - 200, v = h[1];
          if (!z && Math.hypot(u, v) > brRat(Math.atan2(v, u)) + 20) return;
          BR.relax = false; brPtr.grab = { x, y, a: Math.atan2(v, u), r: BR.Rr.slice(), sp: brSpread() };
        }
        function pinchMove(x, y) {
          const q = brPtr.ring;
          if (q) {
            if (!q.on) { q.on = true; brSnap(); if (!q.had) { BR.hole = 20; BR.form = 'ring'; formsUI(); $('hint').textContent = '往外撐大，往內收小。烤好就能沾糖衣。'; } }
            const d = Math.hypot(x - 200, (y - BCY) / K), delta = q.had ? (q.start > 12 ? d - q.start : d - q.base) : Math.hypot(x - q.x, (y - q.y) / K) * .52;
            BR.hole = Math.round(bcl(q.base + delta / brSpread(), 19, 52)); brNorm(brP().area); touch(); return;
          }
          const g = brPtr.grab; if (!g) return;
          if (!g.on) { g.on = true; brSnap(); }   // 真的拖了才算一步，點一下沒動不佔「上一步」
          const shift = ((x - g.x) * Math.cos(g.a) + (y - g.y) * Math.sin(g.a) / K) / g.sp, w = a => Math.exp((Math.cos(a) - 1) * 11);
          for (let i = 0; i < BNA; i++) { const a = i / BNA * 2 * Math.PI, k = Math.max(w(a - g.a), mirror ? w(a + g.a - Math.PI) : 0); BR.Rr[i] = bcl(g.r[i] + bcl(shift, -75, 105) * k, 17, 142); }
          brNorm(brP().area); touch();
        }
        function brPinch(a, b) {   // 手指從 a 拖到 b：靠近手指那幾個方向的邊跟著往外拉／往裡推，拉完整圈面積照舊（拉長一邊、別邊就變細）
          const dx = b[0] - a[0], dy = b[1] - a[1], ang = Math.atan2(b[1], b[0] - 200), fd = Math.hypot(b[0] - 200, b[1]);
          for (let i = 0; i < BNA; i++) { const t = i / BNA * 6.2832; let da = Math.abs(t - ang) % 6.2832; if (da > 3.1416) da = 6.2832 - da;
            const w = Math.exp(-da * da / .2) * Math.exp(-Math.pow(fd - BR.Rr[i], 2) / 1800); BR.Rr[i] += (dx * Math.cos(t) + dy * Math.sin(t)) * w * 1.1; }
          const tmp = Array.from(BR.Rr); for (let i = 0; i < BNA; i++) BR.Rr[i] = tmp[i] * .84 + (tmp[(i + BNA - 1) % BNA] + tmp[(i + 1) % BNA]) * .08;
          brNorm(brP().area);
        }
        function brPinchMove(a, b) { if (!brFing) return; const g0 = brGround(a[0], a[1]), g1 = brGround(b[0], b[1]), nf = [brFing[0] + g1[0] - g0[0], brFing[1] + g1[1] - g0[1]]; brPinch(brFing, nf); brFing = nf; }
        function brSnap() {
          BR.hist.push({ hole: BR.hole, dip: BR.dip, fl: BR.fl, form: BR.form, mix: Object.assign({}, BR.mix), knead: BR.knead, Rr: Float32Array.from(BR.Rr), fills: BR.fills.slice(), cuts: BR.cuts.slice(), wash: Float32Array.from(BR.wash), tops: BR.tops.slice() });
          if (BR.hist.length > 40) BR.hist.shift();
        }
        function brUndo() {
          if (S.busy) return; const h = BR.hist.pop(); if (!h) return;
          Object.assign(BR, h); BR.relax = false; brRebuildCut(); buildTray(); brGauge(); touch();
        }
        function brSurf(t) {   // 麵包檯聽得懂的：麵包自己的料；別檯「會流的」當餡包進去；「一塊一塊的」放在外面
          if (!t) return null;
          if (/^b(tool|fill|top|wash)$/.test(t.kind)) return t;
          if (/^b(mix|flour|act)$/.test(t.kind)) return null;
          const f = flowOf(t); if (f) return { id: t.id, kind: 'bfill', c: f[0], rim: f[1], foreign: true };
          if (solidOf(t)) return { id: t.id, kind: 'btop', foreign: true };
          return null;
        }
        function brDown(e) {
          if (S.busy) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) {}
          const raw = tool(pick), t = brSurf(raw), q = pt(e);
          if (!t) { $('hint').textContent = raw ? nouse(raw) : '先在下面點一樣料，或拿「揉」「捏」「刀片」'; return; }
          fx.hit(t?.kind==='sauce'?'pour':'plate',.37);brPtr = { last: q, t };
          brAct('down', q[0], q[1]);
        }
        function brMove(e) { if (!brPtr) return; const q = pt(e); brAct('move', q[0], q[1]); brPtr.last = q; }
        function brUp() { if (!brPtr) return; brAct('up', 0, 0); brPtr = null; }
        function brAct(kind, x, y) {
          const t = brPtr.t, p = brP(), last = brPtr.last;
          if (S.baked) {   // 烤好了：只能在外面撒東西（糖粉、別檯的料）
            if (t.kind !== 'btop') { if (kind === 'down') $('hint').textContent = t.kind === 'bfill' ? '烤好了，餡包不進去了' : '烤好了，麵團動不了了：可以撒東西在上面，或按「重來」'; return; }
          }
          if (p.L === 0) { if (kind === 'down') $('hint').textContent = '麵粉還是乾的：先點「水」或「牛奶」加進去'; return; }
          if (t.kind === 'btool') {
            if (t.id === 'b_knife') {
              const h = brHit(x, y);
              if (kind === 'down') { brSnap(); brCutNow = h ? [h] : []; }
              else if (kind === 'move' && h && brCutNow) { const l = brCutNow[brCutNow.length - 1]; if (!l || Math.hypot(h[0] - l[0], h[1] - l[1]) > 3) brCutNow.push(h); }
              else if (kind === 'up' && brCutNow) { if (brCutNow.length > 2) { BR.cuts.push(brCutNow); brRebuildCut(); touch(); } else BR.hist.pop(); brCutNow = null; }
              return;
            }
            if (t.id === 'b_pinch') { if (kind === 'down') pinchDown(x, y); else if (kind === 'move') pinchMove(x, y); return; }
            if (kind === 'down') { if (!BR.relax) BR.rest = BR.Rr.slice(); brSnap(); brFing = brHit(x, y) || brGround(x, y); BR.relax = false; }   // rest＝揉之前的輪廓，揉完縮回它
            else if (kind === 'move') { BR.knead = Math.min(1, BR.knead + Math.hypot(x - last[0], y - last[1]) / 900); brGauge(); brPinchMove(last, [x, y]); touch(); }
            else if (kind === 'up') BR.relax = true;   // 揉完放開：慢慢縮回揉之前的樣子（選過貓耳的還是貓耳）
            return;
          }
          if (t.kind === 'bfill') {
            if (kind !== 'down') return;
            if (BR.fills.length >= 6) { $('hint').textContent = '最多放 6 匙餡（4 匙以上烤的時候很容易爆餡）'; return; }
            const h = brHit(x, y); if (!h) return;
            brSnap(); BR.fills.push(t.foreign ? { id: t.id, u: h[0], v: h[1], c: t.c, rim: t.rim } : { id: t.id, u: h[0], v: h[1] }); touch(); return;
          }
          if (kind === 'up') return;
          const h = brHit(x, y); if (!h) return;
          if (kind === 'move' && Math.hypot(x - last[0], y - last[1]) < (t.foreign ? 12 : 5)) return;
          if (kind === 'down') brSnap();
          if (t.kind === 'bwash') {   // 刷蛋液：軟軟的一圈，越刷越濃
            const cu = h[0] / 4, cv0 = (h[1] - BV0) / 4;
            for (let gj = Math.floor(cv0 - 5); gj <= cv0 + 5; gj++) for (let gi = Math.floor(cu - 5); gi <= cu + 5; gi++) { const d = Math.hypot(gi + .5 - cu, gj + .5 - cv0) / 5; if (d >= 1 || gi < 0 || gi >= 100 || gj < 0 || gj >= 75) continue; const q = gj * 100 + gi; BR.wash[q] = Math.min(1, BR.wash[q] + (1 - d) * .6); }
          } else {
            const n = t.foreign ? 1 : t.id === 'bt_almond' ? 2 : t.id === 'bt_pearl' ? 3 : 5;
            for (let i = 0; i < n && BR.tops.length < 500; i++) { const a = Math.random() * 6.28, d = t.foreign ? 0 : Math.random() * 9, u = h[0] + Math.cos(a) * d, v = h[1] + Math.sin(a) * d; if (brZ(u, v)) BR.tops.push({ id: t.id, u, v, rot: Math.random() * 3.14, seed: Math.random() * 1000, post: !!S.baked }); }
          }
          touch();
        }
        function brClick(t) {   // 料盤上點一下就生效的：換麵粉、加一匙、揉圓、搓長（手上拿的不變）
          if (!/^b(flour|mix|act)$/.test(t.kind)) return false;
          if (S.busy) return true;
          if (S.baked) { $('hint').textContent = '已經烤好了：按「重來」再做一個'; return true; }
          brSnap();
          if (t.kind === 'bflour') { BR.fl = t.id; $('hint').textContent = '換成' + t.name; }
          else if (t.kind === 'bmix') { BR.mix[t.id] = Math.min(9, BR.mix[t.id] + 1); brNorm(brP().area); $('hint').textContent = '加了一匙' + t.name + '（共 ' + BR.mix[t.id] + ' 匙）' + (BR.mix[t.id] === 1 && t.id === 'b_water' ? '。拿「揉」在麵團上來回推' : ''); }
          else if (brP().L === 0) { BR.hist.pop(); $('hint').textContent = '麵粉還是乾的：先點「水」或「牛奶」加進去'; return true; }
          else if (t.id === 'b_round') { BR.form = ''; BR.hole = 0; BR.Rr.fill(60); brNorm(brP().area); BR.relax = false; }
          else { BR.form = ''; BR.hole = 0; for (let i = 0; i < BNA; i++) { const a = i / BNA * 6.2832; BR.Rr[i] = 1.9 * .53 / Math.hypot(.53 * Math.cos(a), 1.9 * Math.sin(a)); } brNorm(brP().area); BR.relax = false; }
          buildTray(); brGauge(); touch(); return true;
        }
        const BR_HINT = { b_knead: '揉：手指在麵團上來回推，推到左下角「滑」那格', b_knife: '刀片：在麵團上劃一刀，烤的時候刀口會裂開',
          bt_wash: '刷蛋液：手指在麵團上刷，烤出來比較亮、顏色深一點' };
        function brPicked(t) {
          const s = brSurf(t); if (!s) return;
if(!S.baked&&t.id==='b_pinch'){BR.relax=false;$('hint').textContent=mirror?'對稱捏 · 拖住麵團邊緣，左右一起塑形。':'自由捏 · 拖邊緣拉長，往裡推壓出凹口。';return}
          $('hint').textContent = S.baked ? (s.kind === 'btop' ? '點或拖著撒在麵包上' : '烤好了：只能撒東西在上面')
            : t.id === 'b_pinch' ? (mirror ? '對稱捏' : '自由捏') + '：拖麵團的邊，往外拉長、往裡壓凹' + (mirror ? '，左右一起動' : '') : BR_HINT[t.id] || (s.kind === 'bfill' ? '麵團攤開了：點一下放一匙餡（4 匙以上烤的時候容易爆餡），換別的工具就包起來' : s.foreign ? '點麵團放上去' : '點或拖著撒在麵團上');
        }
        function brTick(now) {   // 每一格：攤開／包起來、揉完縮回原本的形狀、烤箱裡膨脹上色、出爐冒煙
          if (!BR) return false; let need = false;
          const ft = !S.baked && !BR.run && (brSurf(tool(pick)) || {}).kind === 'bfill' ? 1 : 0;
          if (Math.abs(BR.flat - ft) > .004) { BR.flat += (ft - BR.flat) * .14; need = true; } else if (BR.flat !== ft) { BR.flat = ft; need = true; }
          if (BR.relax && !brPtr) { let s = 0, ch = 0; for (let i = 0; i < BNA; i++) s += BR.rest[i] * BR.rest[i]; const k = Math.sqrt((brP().area + Math.PI * BR.hole ** 2) / (s * Math.PI / BNA));   // 縮到一半又加料：照現在的份量縮
            for (let i = 0; i < BNA; i++) { const d = (BR.rest[i] * k - BR.Rr[i]) * .15; if (Math.abs(d) > .02) { BR.Rr[i] += d; ch = 1; } } if (ch) need = true; else BR.relax = false; }
          if (BR.run) { BR.p = Math.min(1, (now - BR.t0) / 10000); need = true; const bar = $('meterBar'); if (bar) bar.style.width = BR.p * 100 + '%'; if (BR.p >= 1) brOut(); }
          if (now - BR.steamT < 3300) need = true;
          return need;
        }
        function brBake() {
          if (BR.run || S.baked) return;
          S.busy = true; BR.hist = []; BR.run = true; BR.t0 = performance.now(); BR.p = 0; BR.cut = false; BR.relax = false; brPtr = null;
          $('act').innerHTML = '<button data-ok="out"><i class="fa-solid fa-hand"></i> 拿出來</button>';
          $('hint').textContent = '看著它膨起來、上色：烤到綠色那段拿出來剛好。太早還沒熟，太晚會焦。';
          $('meter').classList.add('on'); $('meterBar').style.width = '0%'; brGauge();
          $('out').onclick = brOut; touch();
        }
        function brOut() {
          if (!BR.run) return;
          fx.hit('plate',.7);BR.run = false; S.busy = false; BR.steamT = performance.now();
          const v = S.bakeV = Math.round(BR.p * 100);
          S.baked = v < 45 ? 'raw' : v < 55 ? 'light' : v <= 75 ? 'good' : v <= 88 ? 'dark' : 'burnt';
          $('meter').classList.remove('on'); actBar(); brGauge(); api.built();
          $('hint').textContent = { raw: '還沒熟……', light: '顏色淺淺的。', good: '烤得剛剛好！', dark: '烤過頭了一點。', burnt: '烤焦了 xD' }[S.baked] + '（烤到 ' + v + '%，剛好是 55～75%）可以撒糖粉、切開看，好了按「完成」。';
if(BR.hole)$('hint').textContent='烤甜甜圈 · '+v+'%　選糖衣、撒配料，或切開看中間。';
          touch(3400);
        }
        function brGauge() {   // 左下角四條：乾濕、軟硬、膨不膨、揉夠沒
          formsUI();
          const g = $('dough'); if (!g) return;
          if (st !== 'bread' || !BR || BR.run || S.baked) { g.classList.remove('on'); return; }
          const p = brP(); if (p.L === 0) { g.classList.remove('on'); return; }
          const row = (a, b, v, z) => '<div class="ock-dg"><span>' + a + '</span><i>' + (z ? '<u style="left:' + z[0] * 100 + '%;width:' + (z[1] - z[0]) * 100 + '%"></u>' : '') + '<b style="left:' + bcl(v, 0, 1) * 100 + '%"></b></i><span>' + b + '</span></div>';
          g.innerHTML = row('乾', '濕', (p.wet + 1) / 2, [.39, .61]) + row('硬', '軟', (p.soft + 1) / 2) + row('不膨', '膨', p.rise / 1.05) + row('粗', '滑', BR.knead, [.6, 1]);
          g.classList.add('on');
        }
        function brIcon(c, t) {   // 料盤上的小圖（40×40）
          const E = (ex, ey, rx, ry, col, rot) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, rot || 0, 0, 6.2832); c.fill(); };
          const heap = (col, dk, speck) => { E(20, 30, 13, 4.5, 'rgba(0,0,0,.12)'); E(20, 27, 12, 6, dk); E(20, 24, 9.5, 6.5, col); E(19, 20, 5.5, 4, bcss(bmx(hexRgb(col), [255, 255, 255], .45))); if (speck) for (let i = 0; i < 7; i++) E(11 + rnd(i) * 18, 21 + rnd(i + 4) * 8, .9, .7, speck); };
          const dough = (rx, ry, rot) => { E(21, 30, rx + 1, ry * .5, 'rgba(0,0,0,.14)'); E(20, 26, rx, ry, '#e9d6ae', rot); E(19, 24, rx * .82, ry * .78, '#f6ead0', rot); E(16, 21, rx * .3, ry * .22, '#fffaf0', rot); };
          if (t.kind === 'bflour') return heap(t.dough, t.crust, t.speck);
          if (t.kind === 'bmix') {
            if (t.id === 'b_water') { c.fillStyle = '#7fc0e4'; c.beginPath(); c.moveTo(20, 8); c.bezierCurveTo(27, 18, 30, 23, 30, 26); c.arc(20, 26, 10, 0, Math.PI); c.bezierCurveTo(10, 23, 13, 18, 20, 8); c.fill(); E(16, 25, 2.4, 3.5, 'rgba(255,255,255,.6)'); }
            else if (t.id === 'b_milk') { c.fillStyle = '#d6dde2'; c.fillRect(12, 9, 16, 24); c.fillStyle = '#fbfaf3'; c.fillRect(13, 14, 14, 18); E(20, 33, 8, 2, '#d6dde2'); E(20, 14, 7, 1.6, '#ffffff'); }
            else if (t.id === 'b_egg') { E(20, 31, 9, 2.4, 'rgba(0,0,0,.12)'); E(20, 21, 8.5, 10.5, '#ead9bf'); E(17.5, 17, 2.4, 3.6, 'rgba(255,255,255,.55)', -.3); }
            else if (t.id === 'b_butter') { c.fillStyle = '#e3c25a'; c.beginPath(); c.moveTo(8, 22); c.lineTo(24, 28); c.lineTo(33, 22); c.lineTo(33, 27); c.lineTo(24, 33); c.lineTo(8, 27); c.closePath(); c.fill(); c.fillStyle = '#f7e08a'; c.beginPath(); c.moveTo(8, 22); c.lineTo(17, 16); c.lineTo(33, 22); c.lineTo(24, 28); c.closePath(); c.fill(); }
            else if (t.id === 'b_sugar') heap('#ffffff', '#e2dbcd', '#d8cfbf');
            else heap('#c8a06a', '#9a7442', '#6e4e28');
            return;
          }
          if (t.kind === 'btool' || t.kind === 'bact') {
            if (t.id === 'b_knife') { c.fillStyle = '#6b4a2e'; c.save(); c.translate(20, 20); c.rotate(-.7); c.fillRect(-3, 4, 6, 14); c.fillStyle = '#c9d0d6'; c.beginPath(); c.moveTo(-3, 4); c.lineTo(-3, -16); c.quadraticCurveTo(3, -12, 3, 4); c.closePath(); c.fill(); c.fillStyle = '#eef2f4'; c.fillRect(-2, -12, 1.5, 15); c.restore(); return; }
            if (t.id === 'b_long') return dough(15, 5.5);
            dough(10, 7.5);
            if (t.id === 'b_round') return;
            c.strokeStyle = '#8a6a4a'; c.lineWidth = 1.8; c.lineCap = 'round';
            if (t.id === 'b_knead') { c.beginPath(); c.arc(20, 25, 15, 3.6, 4.4); c.stroke(); c.beginPath(); c.arc(20, 25, 15, 5.0, 5.8); c.stroke(); }
            else { c.beginPath(); c.moveTo(31, 25); c.lineTo(37, 25); c.moveTo(35, 22.5); c.lineTo(37.5, 25); c.lineTo(35, 27.5); c.moveTo(9, 25); c.lineTo(3, 25); c.moveTo(5, 22.5); c.lineTo(2.5, 25); c.lineTo(5, 27.5); c.stroke(); }
            return;
          }
          if (t.kind === 'bfill') { E(20, 31, 13, 3.5, 'rgba(0,0,0,.12)'); E(20, 27, 13, 6, '#e8e2d8'); E(20, 25, 11, 4.5, '#f8f4ee'); E(20, 24, 8.5, 3.6, t.rim); E(20, 23, 7.5, 3, t.c); if (t.gl) E(18, 22, 2.6, .9, 'rgba(255,255,255,.45)'); return; }
          if (t.kind === 'bwash') { c.fillStyle = '#8a5a34'; c.save(); c.translate(20, 20); c.rotate(.6); c.fillRect(-2, -16, 4, 18); c.fillStyle = '#d9c39a'; c.fillRect(-5, 2, 10, 4); c.fillStyle = '#f3c65a'; c.beginPath(); c.moveTo(-5, 6); c.lineTo(5, 6); c.lineTo(4, 15); c.lineTo(-4, 15); c.closePath(); c.fill(); c.restore(); return; }
          if (t.kind === 'btop') for (let i = 0; i < (t.id === 'bt_almond' ? 4 : 9); i++) brTopDraw(c, t.id, 9 + rnd(i) * 22, 13 + rnd(i + 7) * 16, t.id === 'bt_almond' ? 1.1 : 1.3, rnd(i + 3) * 3, 0);
        }
        function brLook() {   // 給試吃和取名：外皮、裡面、像哪種麵包。el＝拉得多長；從小花、愛心、貓耳捏起的不算長麵包（凹進去的地方會被當成很細）
          const p = brP(), f = brFl(), el = BR.form && BR.form !== 'bun' ? 1 : Math.max(...BR.Rr) / Math.min(...BR.Rr), hard = f.hard + (p.wet < -.3 ? .3 : 0) - p.soft * .5 > .45;
          const crust = hard ? '硬脆' : p.soft > .3 ? '薄薄軟軟' : '微脆';
          const crumb = p.wet > .3 ? '濕潤 Q 彈，切開有大孔' : p.wet < -.3 ? '乾乾的，很紮實' : p.soft > .25 ? '鬆軟綿密' : '有嚼勁';
          const noun = BR.hole ? (BR.dip?DIPS[BR.dip][0]:'')+'烤甜甜圈' : BR.fl === 'bf_rye' ? '黑麥麵包' : BR.fl === 'bf_rice' ? '米麵包' : el > 2.4 && hard ? '法棍' : el > 2.4 ? '熱狗麵包' : p.wet > .3 && p.rise > .4 ? '拖鞋麵包'
            : BR.cuts.length && hard ? '歐包' : p.soft > .25 && p.rise > .5 ? '餐包' : '麵包';
          return { crust, crumb, noun };
        }
        const bgImg = new Image(); bgImg.onload = () => { const sg = $('stage'); if (sg) sg.classList.add('has-bg'); }; bgImg.src = opts.bg;
// 帶骨二節翅。以同一路徑繪製炸籃、縮圖和擺盤。
function wingArt(c,x,y,s,p){
 const a=hotArt(c),q=Math.min(p,1);
 a.at(x,y,s,s,-.12,()=>{
  const d='M-81 -14 Q-87 -29 -70 -35 Q-56 -42 -36 -29 L-3 -9 Q7 -4 15 -18 Q28 -46 48 -44 Q62 -44 74 -31 L85 -17 Q91 -7 80 -9 L58 -21 Q52 -22 49 -14 L34 17 Q27 34 13 37 Q-3 43 -23 32 L-63 19 Q-90 14 -81 -14Z';
  const base=mix('#f2b791','#df821f',q),shadow=mix('#c3795c','#914015',q);
  c.save();c.translate(0,6);a.curve(d,shadow,'#773317',2);c.restore();
  a.curve(d,base,shadow,2.6);
  c.save();c.clip(new Path2D(d));
  a.curve('M-76 -11Q-74 -42 -52 -33T-3 -4Q-21 -9 -29 0T-76 -11M14 -9Q37 -56 62 -35Q45 -42 30 -9Z',mix('#fbe1be','#ffbc46',q));
  a.curve('M-80 5 Q-64 15 -33 16Q-6 17 4 6Q-5 25 -22 24L-40 23L-78 13ZM5 29Q26 17 48 -17Q28 36 5 29Z',shadow);
  for(let j=1;j<=303;j++){
   const u=rnd(j*9)*184-92,v=rnd(j*7)*84-48,r=.6+2.8*rnd(j*5);
   a.circ(u,v+1.6,r,r*.7,'#8c360e77');a.circ(u,v,r,r*.84,[base,'#ffda84',shadow,'#ffae30'][j%4],null,0,j*.7)
  }
  c.restore();
  a.circ(-70,-13,9,8,'#af501b');a.circ(-71,-15,6,5,'#ffe3aa');
  a.circ(-72,-15,2.8,2.3,'#d19464');a.circ(-61,-10,5.5,2,'#fff4bb',null,0,-.27);
  if(p>1)a.curve(d,'#321000ab')
 })
}
// 拉麵工作檯。湯鍋和撈麵籃共用一段計時，離開時暫停。
const rSoups={
 tonkotsu:['豚骨','乳白濃厚','#edb96d','#ffdf9b','#b56a31'],
 shoyu:['醬油','清澈回甘','#9e4118','#df8831','#652609'],
 misoR:['味噌','豆香醇厚','#b35d22','#eea146','#853f1f'],
 paitan:['雞白湯','溫潤鮮甜','#f3d199','#fff1ce','#ca9848'],
 spicyR:['麻辣','花椒紅油','#991c0c','#e65012','#741108'],
 tomatoR:['番茄','酸甜開胃','#d14121','#ff8652','#9a2f0d']};
const rPasta={thinR:['細直麵','滑順俐落',5.2],waveR:['捲麵','彈牙掛湯',6.5],wideR:['寬麵','厚實有嚼勁',8]};
const rFood={chashu:['叉燒',36,24],ajitama:['溏心蛋',26,20],nori:['海苔',24,30],naruto:['鳴門卷',20,14],scallion:['蔥花',18,12],menma:['筍乾',28,15],sproutsR:['豆芽',23,18],cornside:['玉米',21,15],oilR:['辣油',16,9],sesameR:['芝麻',17,10],broc:['花椰菜',20,14]};
const rTabs={house:['經典',...Object.keys(rFood)],veg:['小菜','kimchi','cucumber','braisedegg','tomato','pickle','mushroom','onion'],sweet:['點心','straw','blueberry','pudding','scoop','pearl','cpearl','sprinkle','chips'],sauce:['醬料',...sauceIds]};
const rName=k=>rSoups[k]?.[0]||rPasta[k]?.[0]||rFood[k]?.[0]||hotNames[k]||tool(k)?.name;
const rSample=[['nori',128,106],['nori',163,101],['nori',196,103],['menma',235,99],['chashu',115,144],['chashu',142,170],['chashu',182,182],['ajitama',277,124],['ajitama',293,155],['naruto',242,174],['scallion',205,138],['scallion',179,131],['cornside',246,143]].map(([id,x,y],i)=>({id,x,y,seed:i*.71}));
let RM=null,rPointer=null;
function rInit(){
 RM={step:'soup',broth:'tonkotsu',strand:'waveR',time:0,heat:0,clock:0,amount:0,texture:'',items:[],history:[],group:'house',held:null,ripple:null,splash:0};
 rPointer=null
}
const rReserved=k=>k in stock&&RM?.items.some(it=>it.id===k)?1:0;
const rReady=()=>Object.keys(hotNames).filter(k=>k in stock?stock[k]>burgerUses(k)+reservedForBox(k)+reservedForIron(k):batches.has(k)||RM.items.some(it=>it.id===k)).sort((a,b)=>Number(b===lastCooked)-Number(a===lastCooked));
const rDuration=()=>rPasta[RM.strand][2];
const rTexture=()=>RM.heat<.4?'偏硬':RM.heat<.75?'適中':'偏軟';
function rTick(now){
 const r=RM,dt=r.clock?Math.min(.1,(now-r.clock)/1000):0;r.clock=now;r.time+=dt;
 if(r.step==='boil'){
  r.heat=Math.min(1,r.heat+dt/rDuration());
  const el=$('tray').querySelector('.rLive');if(el)el.textContent=rTexture()+'　•　'+(r.heat*rDuration()).toFixed(1)+' 秒';
 }
 if(r.step==='drain'&&r.time-r.lift>.95){r.step='pour';rMenu()}
 if(r.time-(r.drawn||0)>(r.step==='boil'||r.step==='drain'||r.splash>r.time||r.ripple&&r.time-r.ripple.t<.8?1/24:1/7)){r.drawn=r.time;dirty=true}   // 只有熱氣在飄的時候慢慢畫，不然放著不動也一直燒
}
function rSummary(add,amt,por,names,m){
 const r=RM;
 function count(k){add(k,1,1);names[k]=rName(k)}
 count(r.broth);count(r.strand);r.items.forEach(o=>count(o.id));
 Object.assign(m,{step:r.step,broth:r.broth,strand:r.strand,texture:r.texture,amount:r.amount,variety:new Set(r.items.map(o=>o.id)).size});
 return {st,amt,por,names,m,key:JSON.stringify([st,r.step,r.broth,r.strand,r.texture,r.amount,r.items.map(o=>[o.id,Math.round(o.x),Math.round(o.y),o.dots?.map(([u,v])=>[Math.round(u),Math.round(v)]),o.path?.map(p=>p.map(Math.round))])])}
}
function rButtons(){
 const go=$('go'),r=RM;
 $('undo').onclick=rUndo;$('clr').onclick=()=>{rInit();rMenu()};
 if(!$('prep')){go.insertAdjacentHTML('beforebegin','<button class="ock-ghost" data-ok="prep">備料檯</button>');$('prep').onclick=()=>openHot()}
 go.hidden=r.step!=='top';$('prep').hidden=!['top','soup','strand'].includes(r.step);
 $('undo').disabled=r.step==='soup';
 if(!root.querySelector('[data-rnext]')){
  go.insertAdjacentHTML('beforebegin','<button data-rnext></button>');
  root.querySelector('[data-rnext]').onclick=rAdvance
 }
 const next=root.querySelector('[data-rnext]');next.hidden=r.step==='top';next.disabled=r.step==='drain';
 next.textContent=({soup:'選麵條',strand:'下鍋煮麵',boil:'撈麵瀝水',drain:'瀝水中…',pour:r.amount?'開始擺料':'舀第一勺'})[r.step]||''
}
function rMenu(){
 const r=RM,s=r.step,tr=$('tray'),src=$('src'),top=s==='top';
 src.onclick=tr.onclick=null;tr.className='ock-tray rTray r-'+s;
 const label=({soup:'選湯底',strand:'選麵條',boil:'煮麵',drain:'撈麵瀝水',pour:'舀湯',top:'自由擺料'})[s];
 const step=['soup','strand','boil','pour','top'].indexOf(s)+1||3;
 src.innerHTML='<div class="rHeading"><b>0'+step+'</b>'+label+'<small>'+rSoups[r.broth][0]+' ・ '+rPasta[r.strand][0]+(r.texture?' ・ '+r.texture:'')+'</small></div>';
 let hint='',html='';
 function tile(k,note,sel){
  return '<button class="rTile" data-rfood="'+k+'" aria-pressed="'+sel+'"><canvas width="168" height="110"></canvas><b>'+rName(k)+'</b>'+(note?'<small>'+note+'</small>':'')+'</button>'
 }
 if(s==='soup'||s==='strand'){
  const list=s==='soup'?rSoups:rPasta;
  html=Object.keys(list).map(k=>tile(k,list[k][1],k===(s==='soup'?r.broth:r.strand))).join('');
  hint=s==='soup'?'試擺預覽 ・ 選湯底看湯色，配料稍後自己放。':'選好麵條就能下鍋。捲麵容易掛湯，寬麵煮得久一點。'
 }else if(s==='boil'||s==='drain'){
  html='<div class="rGuide"><strong class="rLive">'+(s==='boil'?'麵條下鍋了':r.texture+'麵　・　瀝水中')+'</strong><span>喜歡哪種口感，就在那一段提籃。</span></div>';
  hint=s==='boil'?'往上拖麵籃，或點麵籃撈起。煮久了會變軟。':'讓麵籃滴乾，再把麵倒進碗裡。'
 }else if(s==='pour'){
  html='<div class="rGuide"><strong>'+rName(r.broth)+'　'+r.amount+' / 4 勺</strong><div class="rDots">'+[1,2,3,4].map(i=>'<i class="'+(r.amount>=i?'fill':'')+'"></i>').join('')+'</div><button data-rpour '+(r.amount===4?'disabled':'')+'>'+(r.amount===4?'湯已盛滿':'舀一勺')+'</button></div>';
  hint='把湯勺從左邊的鍋拖到碗裡，也可以直接點湯鍋。'
 }else{
  const list={...rTabs},ready=rReady();if(ready.length)list.ready=['已備好',...ready];if(!list[r.group])r.group='house';
  src.insertAdjacentHTML('beforeend',Object.keys(list).sort((a,b)=>Number(b==='ready')-Number(a==='ready')).map(k=>'<button data-rgroup="'+k+'" class="'+(r.group===k?'on':'')+'">'+list[k][0]+'</button>').join(''));
  src.onclick=e=>{const g=e.target.closest('[data-rgroup]');if(g){r.group=g.dataset.rgroup;r.held=null;rMenu();tr.scrollTop=tr.scrollLeft=0}};
  html=list[r.group].slice(1).map(k=>tile(k,'',k===r.held)).join('');
  hint=r.held?rName(r.held)+(sauceIds.includes(r.held)?' ・ 在湯面拖著淋醬。':' ・ 點湯面連續擺放，拖動換位置，拖出碗外取下。'):'選料再點湯面。想加煎牛排或炸雞塊，就去備料檯。'
 }
 tr.innerHTML=html;$('hint').textContent=hint;
 tr.querySelectorAll('[data-rfood]').forEach(b=>rIcon(b.firstChild,b.dataset.rfood));
 tr.onclick=e=>{
  if(e.target.closest('[data-rpour]'))return rLadle();
  const b=e.target.closest('[data-rfood]');if(!b)return;
  const k=b.dataset.rfood;
  if(s==='soup')r.broth=k;else if(s==='strand')r.strand=k;else r.held=k;
  const scroll=tr.scrollLeft,y=rSprinkling()&&r.held==='scallion'?0:tr.scrollTop;rMenu();tr.scrollLeft=scroll;tr.scrollTop=y
 };
 cv.style.cursor=s==='boil'||s==='pour'?'grab':top?'crosshair':'default';
 ring.hidden=true;tools.innerHTML='';tools.hidden=!rSprinkling();
 if(!tools.hidden)sprayUI({id:r.held,name:rName(r.held)});
 if($('go'))rButtons();touch()
}
function rAdvance(){
 const r=RM;
 if(r.step==='soup')r.step='strand';
 else if(r.step==='strand'){r.step='boil';r.clock=0;r.heat=0;fx.hit('pour',.65)}
 else if(r.step==='boil'){r.step='drain';r.lift=r.time;r.texture=rTexture();fx.hit('plate',.45)}
 else if(r.step==='pour'){
  if(!r.amount)return rLadle();
  r.step='top';r.splash=0;r.group='house'
 }
 rPointer=null;rMenu()
}
function rLadle(){
 const r=RM;if(r.amount===4)return;
 r.amount++;r.splash=r.time+.62;fx.hit('pour',.72);rMenu()
}
function rUndo(){
 const r=RM;rPointer=null;r.splash=0;r.ripple=null;
 if(r.step==='top'){if(r.history.length)r.items=r.history.pop();else{r.step='pour';r.held=null}}
 else if(r.step==='pour'&&r.amount)r.amount--;
 else if(['pour','boil','drain'].includes(r.step)){r.step='strand';r.texture='';r.heat=0}
 else r.step='soup';
 rMenu()
}
const rInside=(x,y)=>Math.hypot((x-200)/(105+RM.amount*9.6),(y-159+RM.amount*6.5)/(55+RM.amount*4.5))<=1;
function rFit(id,x,y,seed){
 const size=rFood[id]||[],wide=!!hotNames[id]&&!['karaage','tamago','greens','egg'].includes(id);
 const Y=159-RM.amount*6.5,R=105+RM.amount*9.6;const f=Math.max(1,Math.hypot((x-200)/(R-(size[1]||(wide?50:17))*.81),(y-Y)/(R*.515-(size[2]||(wide?30:14))*.81)));
 return {id,x:200+(x-200)/f,y:Y+(y-Y)/f,seed}
}
function rSprinkling(){return RM.step==='top'&&['scallion','sesameR'].includes(RM.held)}
const rGrainCount=(id,count)=>count*(id==='scallion'?3:5);
function rSprayStart(id,x,y){
 const {r,d}=sprayOf({id}),density=SPRAY[d];
 const dots=[],g={id,x,y,r,d,left:density.gap,last:[x,y],dots};
 g.emit=([u,v],count)=>{
  if(!rInside(u,v))return;
  const offset=Math.random()*Math.PI*2,n=rGrainCount(id,count);
  for(let i=0;i<n;i++){
   const angle=offset+i*2.39996,rad=r*Math.sqrt((i+Math.random())/n);
   const xx=u+Math.cos(angle)*rad,yy=v+Math.sin(angle)*rad*K;
   if(!rInside(xx,yy))continue;
   dots.push([xx,yy,Math.random()*6.28])
  }
 };
 g.emit([x,y],density.tap);return g
}
function rGrain(c,id,x,y,angle,s=1){
 const a=hotArt(c);
 if(id==='sesameR'){
  a.circ(x,y,2.8*s,1.3*s,'#fff0bc','#a15d1a',.55*s,angle);
 }else{
  const rad=(3.2+.9*Math.cos(angle*4))*s;
  a.circ(x,y+s,rad,rad*.68,'#326226','#28541d',.72*s,angle);
  a.circ(x,y,rad,rad*.68,angle<3?'#99d64c':'#c0dc68','#447526',.72*s,angle);
  a.circ(x,y,rad*.59,rad*.35,angle>4.7?'#e6efac':'#437b2d',null,0,angle)
 }
}
function rDown(e){
 if(!e.isPrimary||e.button!==0)return;
 const r=RM,[x,y]=pt(e),s=r.step;
 if(s==='boil'&&(y<60||y>245))return;
 if(s==='pour'&&x>170)return;
 if(s==='top'&&!rInside(x,y)||!['boil','pour','top'].includes(s))return;
 e.preventDefault();cv.setPointerCapture(e.pointerId);
 if(rSprinkling()){
  rPointer={id:e.pointerId,spray:rSprayStart(r.held,x,y)};
  showRing([x,y]);fx.hit('plate',.19);touch();return
 }
 let item=s==='top'&&r.items.findLast(o=>!o.dots&&!o.path&&Math.hypot((o.x-x)/(rFood[o.id]?.[1]||(hotNames[o.id]?42:15)),(o.y-y)/(rFood[o.id]?.[2]||(hotNames[o.id]?25:12)))<1);
 rPointer={id:e.pointerId,x,y,u:x,v:y,item,stroke:s==='top'&&sauceIds.includes(r.held)?[[x,y]]:null}
}
function rMove(e){
 const [x,y]=pt(e);
 if(rSprinkling()){if(rInside(x,y))showRing([x,y]);else ring.hidden=true}
 const d=rPointer;if(!d||e.pointerId!==d.id)return;
 if(d.spray){
  const g=d.spray,q=[x,y],dist=Math.hypot(x-g.last[0],y-g.last[1]);
  if(sprayMove(g,g.last,q,dist,g)){g.last=q;touch()}
  return
 }
 d.u=x;d.v=y;
 if(Math.hypot(x-d.x,y-d.y)>4)d.drag=true;
 if(d.stroke&&rInside(x,y))d.stroke.push([x,y]);
 else if(d.drag&&d.item)d.pos=rFit(d.item.id,x+d.item.x-d.x,y+d.item.y-d.y,d.item.seed);
 touch()
}
function rUp(e){
 const d=rPointer;if(!d||e.pointerId!==d.id)return;
 rPointer=null;if(e.type==='pointercancel')return;
 const r=RM,[x,y]=pt(e);
 if(r.step==='boil'){if(!d.drag||y<d.y-12)rAdvance();return}
 if(r.step==='pour'){if(!d.drag||x>170)rLadle();return}
 if(r.step!=='top')return;
 let next;
 if(d.spray){
  const {id,x,y,dots}=d.spray;if(!dots.length)return;
  next=r.items.concat({id,x,y,dots})
 }else if(d.stroke)next=r.items.concat({id:r.held,x:d.x,y:d.y,path:d.stroke});
 else if(d.drag&&d.item)next=rInside(x,y)?r.items.map(o=>o===d.item?d.pos:o):r.items.filter(o=>o!==d.item);
 else if(r.held&&rInside(x,y))next=r.items.concat(rFit(r.held,x,y,Math.random()*9));
 if(!next)return;
 r.history.push(r.items);r.items=next;r.ripple={x,y,t:r.time};if(!d.spray)fx.hit(d.stroke?'pour':'plate',.44);touch()
}
function rGrad(c,x,y,X,Y,...colors){
 const g=c.createLinearGradient(x,y,X,Y);colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g
}
function rClip(c,x,y,w,h){c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.clip()}
function rStroke(c,pts,col,w){
 c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);c.strokeStyle=col;c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.stroke()
}
function rNoodles(c,id,t=0){
 const a=hotArt(c),w=id==='wideR'?8.2:id==='thinR'?3.15:4.5;
 for(let j=0;j<(id==='wideR'?15:24);j++){
  const y=(j%12-5.5)*6.15+(rnd(j+4)-.5)*5;
  a.at((rnd(j)-.5)*12,0,1,1,(j<12?.21:-.15)+.09*Math.sin(j*1.4),()=>{
   const points=[];
   for(let i=0;i<=58;i++){
    const x=(i-29)*(3.65-Math.abs(y)*.018);
    const z=y+Math.cos(x*.043+j*.19+t)*9+Math.sin(.083*x+t+j*.32)*4+Math.sin(x*.025+j*.53)*6+(id==='waveR'?5*Math.sin(.21*x+j*.61+t):0);
    points.push([x,z])
   }
   rStroke(c,points,'#ad6326',w+1.5);rStroke(c,points,j%3?'#ffc85d':'#f5b441',w);rStroke(c,points.map(([x,z])=>[x,z-w*.2]),'#ffe9a1',w*.32)
  })
 }
}
function rTopping(c,id,x,y,seed=1){
 const a=hotArt(c),E=a.circ,B=a.rect,L=a.line;
 a.at(x,y,1,1,(rnd(seed)-.5)*.48,()=>{
  if(!['oilR','sesameR','sproutsR'].includes(id))E(1,4,rFood[id]?.[1]||16,(rFood[id]?.[2]||12)*.79,'#6a2e1038');
  if(id==='chashu'){
   E(0,3,37,25,'#76301c');E(0,0,37,25,'#bd6536','#81361c',1.4);E(0,-1,34,22,'#f7be86');
   E(0,-1,30,19,'#dc8564','#ae502e',1);
   let p=[];for(let j=0;j<=91;j++){let q=j*.158,r=2+j*.297;p.push([Math.cos(q)*r,Math.sin(q)*r*.63-1])}
   rStroke(c,p,'#b35b3e',5.4);rStroke(c,p,'#ffce97',3.1);
   for(let j=0;j<40;j++){let q=j*.72;E(Math.cos(q)*34,Math.sin(q)*22,1.3,.8,j%3?'#8d3f22':'#ffe1a8')}
   E(-14,-14,7,1.4,'#fff0caab',null,0,-.38);
  }else if(id==='ajitama'){
   E(0,3,27,21,'#8c4726');E(0,0,27,21,'#df9051','#9f532b',1);E(0,-2,25,19,'#fff1cd');E(-1,-3,23,17,'#fffcdf');
   E(2,-2,15,13,'#f9ac18','#ffcc4a',1.6);E(2,-2,12,10,rGrad(c,0,-10,0,9,'#d9510a','#ff8710','#ffb82a'));E(-3,-7,4,2,'#fff6a5',null,0,-.4);E(2,-9,1,1,'white')
  }else if(id==='nori'){
   a.at(0,-12,1,1,(x-200)*.003,()=>{
    B(-22,-36,44,68,2,rGrad(c,0,-35,0,29,'#192e27','#364638','#1c312a'),'#182521',1.4);
    for(let j=0;j<112;j++){let xx=rnd(j*1.91)*40-20,yy=rnd(j+2)*62-33;L(xx,yy,xx+1,yy+4,j%2?'#95a27444':'#131f1e88',1.3)}
    B(-22,19,44,13,2,'#9357194d')
   })
  }else if(id==='naruto'){
   for(let q of [3,0]){
    const col=q?'#da9968':'#fff8e0';E(0,q,18,13,col);
    for(let j=0;j<14;j++)E(17*Math.cos(j*.45),q+12*Math.sin(j*.45),4.8,3.5,col)
   }
   let p=[];for(let j=0;j<66;j++)p.push([j*.212*Math.cos(j*.16),j*.156*Math.sin(j*.16)]);rStroke(c,p,'#f57f98',3)
  }else if(id==='scallion'){
   for(let j=0;j<19;j++){
    let u=Math.cos(j*2.4)*Math.sqrt(j)*4,v=Math.sin(j*2.4)*Math.sqrt(j)*2.7;
    E(u,v,4.7,3.5,'#458231','#255723',.8,j);E(u,v-1,4.6,3.3,'#a3cf48','#5b9728',.7,j);E(u,v-1,2.7,1.6,j%4?'#407e2a':'#ebefaa',null,0,j)
   }
  }else if(id==='menma'){
   for(let i=-2;i<=2;i++)a.at(0,i*5,.94,1,Math.sin(i)*.2,()=>{B(-24,-4,48,9,2,'#d58839','#994722',1);L(-21,-2,19,-2,'#ffd183',1.8);L(-15,2,23,2,'#b86630',.9)})
  }else if(id==='sproutsR'){
   for(let j=0;j<13;j++)a.at((rnd(j)-.5)*24,(rnd(j+5)-.5)*13,1,1,rnd(j+15)*2-1,()=>{let p=[[-18,2],[-12,-3],[3,-3],[14,1]];rStroke(c,p,'#ba8038',3.6);rStroke(c,p,'#fff3d7',2.5);E(15,1,4,2,'#e7b133')})
  }else if(id==='oilR'||id==='sesameR'){
   for(let j=0;j<16;j++){let w=id==='oilR'?rnd(j)*4+.6:2.2;E((rnd(j+seed)-.5)*34,(rnd(j*8+seed)-.5)*20,w,w*.55,id==='oilR'?'#cf2608bf':'#fff2b8',id==='oilR'?'#b82f0f':'#a76a27',.4,id==='oilR'?0:j)}
  }else if(id==='cornside'||id==='broc')ironSide(c,id,0,0,.58);
  else if(hotNames[id]){
   if(['karaage','terichk','tamago','greens'].includes(id))a.at(0,0,.78,.78,0,()=>lunchArt(c,id,0,0,seed));
   else cookFood(c,id,0,0,hotScale[id]||.44,.97)
  }else drawAny(c,tool(id),0,0,id==='straw'?1.55:1.18,seed,false)
 })
}
function rSteam(c,t,x,y,w){
 for(let j=0;j<6;j++){
  const q=(j*.33+t*.38)%1;
  c.save();c.globalAlpha=Math.sin(q*Math.PI)*.33;
  const b=x+w*(j/5-.5),v=y-42*q;
  c.beginPath();c.moveTo(b,v);c.bezierCurveTo(b+16,v-14,b-12,v-18,b+6*Math.sin(4*q+j),v-43);
  c.strokeStyle='#fffdf2';c.lineWidth=3+q*4;c.lineCap='round';c.stroke();c.restore()
 }
}
function rBowl(c,r,amount,items,mini=false){
 const a=hotArt(c),E=a.circ,t=r.time,co=rSoups[r.broth],dark='#142f49',blue='#305780';
 const R=amount?105+amount*9.6:123,Y=amount?159-amount*6.5:156;
 E(200,242,137,24,'#120e0c60');E(200,247,78,18,dark);E(200,242,78,18,'#eee4d0');
 const shell=new Path2D('M40 130 C43 208 107 255 200 255 C293 255 357 208 360 130Z');
 c.fillStyle=rGrad(c,40,0,360,0,'#a5927a','#f0e3c9','#fffcf1','#f5ead9','#b3a28d');c.fill(shell);c.lineWidth=2;c.strokeStyle=dark;c.stroke(shell);
 c.save();c.clip(shell);
 for(let j=0;j<28;j++){
  let q=j*Math.PI/27,x=200+146*Math.cos(q),y=145+89*Math.sin(q);
  a.at(x,y,.32+.67*Math.sin(q),1,-.75*Math.cos(q),()=>{
   for(let k=-2;k<=2;k++)E(k*3.3,-5,1.4,7,blue,null,0,k*.31);
   E(0,5,2.3,2.3,'#be5332')
  })
 }
 E(200,134,153,112,null,blue,3);E(200,132,154,110,null,'#be8a44',1.5);
 c.restore();
 E(200,131,161,91,'#1c3651',dark,2);E(200,128,160,90,'#fff9e9');E(200,128,157,87,null,blue,2.3);
 E(200,128,151,82,rGrad(c,0,48,0,198,'#b6a991','#ece0c2','#fff9ea'),blue,2);
 for(let j=0;j<50;j++){let q=j*.12566;E(200+154*Math.cos(q),128+85*Math.sin(q),1.7,1.1,j%5?'#284a6a':'#bf5431')}
 c.save();rClip(c,200,128,150,81);
 if(amount){
  E(200,Y,R,R*.528,rGrad(c,0,76,0,196,co[4],co[2],co[3],co[2]),co[4],1.6);
  for(let j=0;j<145;j++){
   let q=j*2.4,radius=Math.sqrt(rnd(j+55))*.97,xx=200+R*radius*Math.cos(q),yy=Y+R*.52*radius*Math.sin(q),size=.6+rnd(j+22)**3*5;
   E(xx,yy,size,size*.56,j%4?'#ffdf7a66':co[4]+'55','#ffedbd75',.6)
  }
 }
 if(!mini){
  c.save();rClip(c,200,Y,114,57);
  a.at(200,Y,1,1,0,()=>rNoodles(c,r.strand));
  if(amount){E(200,Y,120,64,co[2]+['','18','30','50','71'][amount]);
   for(let i=0;i<22;i++){let q=i*2.4;E(200+Math.cos(q)*rnd(i)*100,Y+Math.sin(q)*rnd(i)*44,1+rnd(i)*2,1,'#fff0b88c')}
  }c.restore();
  if(amount){
   for(let j=0;j<13;j++){let q=j*.9+t*.27;E(200+Math.cos(q)*116,Y+Math.sin(q)*59,4+j%5,1,'#fffacd99',null,0,.38*Math.cos(q))}
  }
 }
 c.restore();
 for(const o of items.filter(o=>!o.path&&!o.dots)){
  let z=snapping?0:Math.max(0,1-(t-(o.b??-1))/.29);
  let x=o.x,y=o.y-17*z+Math.sin(t*2.7+o.seed)*.64;
  rTopping(c,o.id,x,y,o.seed);
  if(['chashu','ajitama','naruto','menma'].includes(o.id)){
   let w=rFood[o.id]?.[1]||15,h=rFood[o.id]?.[2]||11;
   c.save();rClip(c,x,y+2,w,h);
   const depth=.99-amount*.071;
   a.rect(x-w,y+h*depth,w*2,12,1,co[2]+'9c');
   E(x-w*.17,y+h*depth,w*.49,.88,'#fff6cfcc');c.restore()
  }
 }
 c.save();rClip(c,200,Y,R,R*.528);
 for(const o of items){
  if(o.path)drizzle(c,o.id,o.path);
  if(o.dots)for(const [x,y,angle] of o.dots)rGrain(c,o.id,x,y,angle)
 }
 c.restore();
 if(r.ripple&&t-r.ripple.t<.75&&!snapping){
  let q=(t-r.ripple.t)/.75;c.save();rClip(c,200,Y,R,R*.53);c.globalAlpha=1-q;
  for(let f of [42,58])E(r.ripple.x,r.ripple.y,8+q*f,4+q*f*.55,null,'#fff6d5',1.4);c.restore()
 }
 if(!mini&&!snapping)rSteam(c,t,200,88,173)
}
function rIcon(cv,k){
 const c=cv.getContext('2d'),a=hotArt(c);
 c.translate(84,55);
 if(rSoups[k])a.at(0,0,.46,.46,0,()=>{c.translate(-200,-149);rBowl(c,{broth:k,time:0},4,[],true)});
 else if(rPasta[k])a.at(0,0,.68,.76,-.09,()=>rNoodles(c,k));
 else if(sauceIds.includes(k))a.at(0,0,2.4,2.4,0,()=>drizzle(c,k,[[-17,10],[-6,-10],[6,9],[17,-10]]));
 else {let s=rFood[k]?Math.min(3.2,42/rFood[k][2]):hotNames[k]?1.37:2.1;
 a.at(0,k==='nori'?12:3,s,s,0,()=>rTopping(c,k,0,0,1))}
}
function rBoil(c,r){
 const a=hotArt(c),E=a.circ,L=a.line,B=a.rect,t=r.time;
 const lift=r.step==='drain'?Math.min(1,(t-r.lift)*4):rPointer?Math.min(1,Math.max(0,(rPointer.y-rPointer.v)/64)):0;
 E(200,250,148,28,'#35211855');
 B(49,179,302,88,21,'#15423e','#4e2e1f',2);B(49,167,302,81,23,'#347066','#4e2e1f',2);
 E(200,212,122,38,'#2c3231');E(200,214,109,34,'#f87f29');E(200,216,99,29,'#ffd15e');
 for(let x of [8,333])B(x,140,59,21,7,'#393736','#211d1a',2);
 E(200,200,139,40,'#604536');B(61,128,278,78,11,rGrad(c,60,0,340,0,'#6d6863','#ffe2c0','#b49a81','#f6e1ce','#8d8274'));
 E(200,200,138,37,rGrad(c,60,0,340,0,'#6d6863','#ffe2c0','#b49a81','#f6e1ce','#8d8274'));
 E(200,131,143,67,'#ffe9cf','#50392b',2);E(200,131,135,61,'#77604d');
 E(200,139,131,55,'#a1ccd1','#fff4dc',1);
 for(let j=0;j<95;j++){
  let q=j*2.4,d=Math.sqrt(rnd(j))*122,b=(j*.27+t*1.12)%1;E(200+Math.cos(q)*d,139+Math.sin(q)*d*.4-b*6,2+b*4,1+b*3,'#fffefa68','#f3fffbcc',1)
 }
 a.at(200,132-lift*64,1,1,0,()=>{
  const h=11+lift*41;
  E(0,h,89,36,'#796451');B(-89,3,178,h,3,'#baaa91');
  for(let i=-85;i<=85;i+=7)L(i,0,i,h+34*Math.sqrt(1-(i/90)**2),'#f6d6a3',1.4);
  for(let j=0;j<=h;j+=7)E(0,j,90,37,null,'#957251',1.3);
  E(0,0,94,43,'#8e785b','#443a2c',2);E(0,0,92,41,null,'#ffeac6',3);
  c.save();rClip(c,0,0,89,39);a.at(0,2,.86,.78,0,()=>rNoodles(c,r.strand,t*2));c.restore();
  L(84,16,121,34,'#5b493b',10);L(84,15,121,33,'#fff0c9',6);L(110,29,175,62,'#452719',19);L(110,29,175,62,'#ac5225',15);L(111,26,175,58,'#e79252',3);
  if(lift>0)for(let j=0;j<15;j++){let q=(j*.3+t*2.6)%1;L(-69+j*9,h+28+q*38,-69+j*9,h+31+q*38,'#e4ffff',2)}
 });
 rSteam(c,t,200,103-lift*35,139);
 B(66,249,268,40,11,'#37241d','#efbc77',1.5);
 for(let [i,x,w,name] of [[0,76,99,'偏硬'],[1,175,87,'適中'],[2,262,62,'偏軟']]){
  B(x,257,w,9,3,['#eebb57','#71be8b','#de9167'][i]);c.fillStyle='#fff0d1';c.font='bold 12px sans-serif';c.textAlign='center';c.fillText(name,x+w/2,281)
 }
 B(73+248*r.heat,252,6,18,3,'#fff','#64432d',1)
}
function rPour(c,r){
 const a=hotArt(c),E=a.circ,B=a.rect,L=a.line,t=r.time,col=rSoups[r.broth];
 E(84,226,79,21,'#35251d55');E(86,210,64,23,'#70321c');
 B(22,119,128,95,9,rGrad(c,22,0,150,0,'#773417','#f6af60','#c4622a','#95431b'));
 E(86,210,63,20,rGrad(c,22,0,150,0,'#773417','#f6af60','#c4622a','#95431b'));
 for(let x of [5,142])B(x,133,23,17,5,'#573929','#39251d',2);
 E(86,119,68,34,'#ffe4aa','#633b1e',2);E(86,119,63,30,'#994620');E(86,123,60,26,col[2],col[4],1.6);
 for(let j=0;j<47;j++)E(86+Math.cos(j*3)*rnd(j)*56,123+Math.sin(j*3)*rnd(j)*24,rnd(j)*3,1.5,'#ffefbca3');
 rSteam(c,t,86,107,90);
 a.at(272,189,.73,.73,0,()=>{c.translate(-200,-151);rBowl(c,r,r.amount,[])});
 let q=Math.max(0,(r.splash-t)/.62),x=rPointer?rPointer.u:q?246:86,y=rPointer?rPointer.v:q?90:116;
 if(q){L(x,y+3,x+20,174,col[4],9*q+2);L(x,y+3,x+20,174,col[3],8*q);E(x+20,174,23-q*16,8,null,'#fff7d6',1.5)}
 a.at(x,y,1,1,q?.44:0,()=>{
  L(8,0,65,-82,'#45382c',10);L(8,0,65,-82,'#ead5af',6);L(32,-35,65,-82,'#733419',13);L(32,-35,65,-82,'#ba6031',9);
  E(0,5,27,16,'#a18971','#544234',1.5);E(0,0,28,14,col[2],'#fff0ce',3);E(-6,-4,10,2,'#fff3c195')
 })
}
function ramenDraw(c,now){
 const r=RM,a=hotArt(c),B=a.rect,E=a.circ,L=a.line;
 c.save();c.lineCap='round';c.lineJoin='round';
 if(r.step==='boil'||r.step==='drain')rBoil(c,r);
 else if(r.step==='pour')rPour(c,r);
 else{
  E(199,237,193,55,'#27130c44');
  B(8,115,384,171,35,'#301e19','#4e241a',2);
  B(7,106,386,171,35,'#862e1e','#481f15',2);
  B(12,111,376,161,31,rGrad(c,10,115,330,251,'#563127','#271913','#49271e'),'#d08a48',1.1);
  B(18,116,364,151,28,null,'#a85d31',1);
  for(let j=0;j<32;j++)L(24,136+j*3.6,376,136+j*3.6,'#f6b7950e',1);
  const preview=r.step==='soup'||r.step==='strand';
  let items=preview?rSample:r.items;
  if(!snapping&&rPointer?.pos)items=items.map(o=>o===rPointer.item?rPointer.pos:o);
  if(!snapping&&rPointer?.spray)items=items.concat(rPointer.spray);
  rBowl(c,r,preview?3:r.amount,items);
  if(!snapping&&rPointer?.stroke)drizzle(c,r.held,rPointer.stroke);
  a.at(200,261,1,1,-.052,()=>{
   B(73,-9,23,25,6,'#ece1ce','#855134',1);B(78,-8,2,23,1,'#2d536e');
   for(let i of [-3,4]){
    L(-125,i,131,i,'#2d120b',5);L(-125,i,131,i,'#c07c35',3.3);L(-126,i-1,130,i-1,'#ffce84',.9);L(-125,i,-60,i,'#b22c20',4.5);
    for(let j=0;j<3;j++)L(-70-j*4,i-2,-70-j*4,i+2,'#ffd38b',1)
   }
  })
 }
 c.restore()
}
        COOK = _K().create({ doc, root, before: root.querySelector('.ock-main'), touch, tool, surfTool, drawAny, all: () => Object.values(ALLT), busy: () => !!(S && S.busy), note: (t) => { $('tray').textContent = t; }, bake: () => { $('meterBar').style.width = '0%'; bake(); },
          can: () => api.can() ? '' : $('hint').textContent });   // 不能進烤箱：原因寫在提示那一格，拿去工作板上講
        build(); bind(); requestAnimationFrame(frame); if (st === 'burger' || st === 'iron') openHot();
        // ── 給外面（扣錢、試吃）看的這一盤：用了哪些料（amt）、各算幾份（por）、評分用的數字（m）；key＝同一盤永遠同一把 ──
        function summary(full) {
          const amt = {}, por = {}, names = {}, m = {}, key = [st];
          const add = (id, a, p) => { if (!id) return;
            if(yardDishes.has(id)){
             const recipe=yardDishes.get(id);
             if(recipe.grain)m.riceDish=recipe.name;
             for(const crop of recipe.parts)add(crop,a,recipe.grain&&crop!=='friedrice'?1:p);
             return
            } amt[id] = (amt[id] || 0) + a; por[id] = (por[id] || 0) + p; const t = tool(id); names[id] = t ? t.name : id; };
          const r1 = (v) => Math.round(v * 10) / 10, r0 = Math.round;
          const len = (pts) => { let n = 0; for (let i = 1; i < pts.length; i++) n += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return n; };
          const tally = (arr) => { const o = {}; arr.forEach(id => { o[id] = (o[id] || 0) + 1; }); return o; };
          if(st==='ramen')return rSummary(add,amt,por,names,m);
          if (!S) return { st, amt, por, names, m, key: st };if(st==='iron'){m.cuts=[...new Set(IR.items.map(it=>it.id).filter(id=>ironCuts.includes(id)))];m.rices=[...new Set(IR.items.map(it=>it.id).filter(k=>tool(k)?.grain))];m.sauce=sauceFor(IR.items.find(it=>noodle(it.id))?.id);
const ids=IR.items.flatMap(it=>noodle(it.id)?['noodles',sauceFor(it.id)]:[it.id]);

 for(const id of ids)if(id){add(id,1,1);names[id]=ixLabels[id]}
 return {st,amt,por,names,m,key:'iron|'+Object.keys(por).join(',')+'|'+IR.items.map(p=>p.id+Math.round(p.x)+'_'+Math.round(p.y)+(p.path?.map(([x,y])=>Math.round(x)+'_'+Math.round(y)).join('.')||'')).join(',')}}
          if (st === 'cup') {
            if (!C) return { st, amt, por, names, m, key: st };
            const cnt = tally(C.adds.map(p => p.id));
            for (const id in cnt) { const t = tool(id), big = t && !(t.kind === 'ctop' || t.kind === 'scatter' || isDust(t)); add(id, cnt[id], Math.ceil(cnt[id] / (big ? 2 : 8))); }
            const lq = {}; C.liq.forEach(l => { lq[l.id] = (lq[l.id] || 0) + l.amt; });
            for (const id in lq) add(id, lq[id], Math.max(1, Math.ceil(lq[id] / .25)));
            if (C.ice) add('ice', C.ice, Math.ceil(C.ice / 3));
            if (C.foam) add('foam', 1, 1); if (C.cream) add('ccream', 1, 1); if (C.scoop) add('scoop', 1, 1);
            Object.assign(m, { level: C.level, kinds: Object.keys(lq).length, mixed: Object.keys(lq).length > 1 ? C.mixed : 1, sealed: !!C.sealed, adds: C.adds.length, ice: C.ice, caps: (+C.foam) + (+C.cream) + (+C.scoop) });
            key.push(C.liq.map(l => l.id + r1(l.amt * 10)).join(','), C.adds.map(p => p.id).join(','), C.ice, r1(C.mixed), +C.sealed, +C.foam, +C.cream, +C.scoop);
          } else if (st === 'coffee') {
            if (!KF) return { st, amt, por, names, m, key: st };
            if (KF.shot > 0) add('espresso', 1, 1);
            if (KF.water > 0) add('water', 1, 1);
            if (KF.foam > 0) add('steam', 1, 1);
            let milkPts = 0; const flows = {};
            KF.art.forEach(a => { if (a.id) flows[a.id] = (flows[a.id] || 0) + a.pts.length; else milkPts += a.pts.length; });
            if (KF.milk > 0 || milkPts) add('kmilk', 1, 1);
            for (const id in flows) add(id, flows[id], Math.max(1, Math.ceil(flows[id] / 60)));
            const dust = tally(KF.dust.map(d => d.id)); for (const id in dust) add(id, dust[id], Math.ceil(dust[id] / 48));
            const fl = tally((KF.floats || []).map(p => p.id)); for (const id in fl) add(id, fl[id], Math.ceil(fl[id] / 4));
            Object.assign(m, { shot: KF.shot / 1.3, foam: KF.foam / 1.3, fill: kFill(), milkArt: milkPts, art: milkPts + Object.values(flows).reduce((a, b) => a + b, 0), floats: (KF.floats || []).length, dust: KF.dust.length });
            key.push(r1(KF.shot * 10), r1(KF.water * 10), r1(KF.milk * 10), r1(KF.foam * 10),
              KF.art.map(a => (a.id || 'm') + r0(a.w0 * 1000) + '_' + a.pts.length + ':' + a.pts.filter((q, i) => i % 6 === 0).map(q => r0(q.u * 40) + '.' + r0(q.v * 40)).join(' ')).join(';'),
              KF.dust.length, (KF.floats || []).map(p => p.id + r0(p.u * 20) + '.' + r0(p.v * 20)).join(','));
          } else if (st === 'burger') {
            if (!BG) return { st, amt, por, names, m, key: st };
            const L = BG.layers; if(BG.fries)add('fries',BG.fries,BG.fries);
            L.forEach((l, i) => { if (i) add(l.id, 1, 1); l.sauce.forEach(a => { if (a.id) add(a.id, a.pts.length, Math.max(1, Math.ceil(a.pts.length / 30))); }); });
            const dx = L.slice(1).filter(l => l.id !== 'bunT').map(l => l.dx), mean = dx.reduce((a, b) => a + b, 0) / Math.max(1, dx.length);
            Object.assign(m, { fried:!!BG.fries,  prepped:L.some(l=>l.prep), layers: L.length - 1, top: L[L.length - 1].id, tilt: Math.sqrt(dx.reduce((a, v) => a + (v - mean) * (v - mean), 0) / Math.max(1, dx.length)),
              sauces: L.reduce((n, l) => n + l.sauce.length, 0), mains: L.filter(l => MAIN.has(l.id)).length,
              toast: heatOf(Math.max(0, ...L.map(l => l.heat || 0))), burntId: (L.find(l => heatOf(l.heat) === 'burnt') || {}).id || '', cheeseMelt: L.some(l => l.id === 'cheese' && heatOf(l.heat) === 'good'),
              leafHot: L.some(l => (l.id === 'lettuce' || l.id === 'tomato') && l.heat > 0) });
            if (BG.fries) key.push('fries' + BG.fries);
            key.push(L.map(l => l.id + r0(l.dx) + (l.heat ? 'h' + l.heat : '') + (l.sauce.length ? '+' + l.sauce.map(a => (a.id || '') + (a.k || 1) + '_' + a.pts.length).join('/') : '')).join(','));
          } else if (st === 'bread') {
            if (!BR) return { st, amt, por, names, m, key: st };
            const p = brP(), lk = brLook(), wsum = BR.wash.reduce((a, v) => a + v, 0), pre = BR.tops.filter(x => !x.post).map(x => x.id);
            add(BR.fl, 1, 1);
            BMIX.forEach(id => { if (BR.mix[id]) add(id, BR.mix[id], BR.mix[id]); });
            const fc = tally(BR.fills.map(x => x.id)); for (const id in fc) add(id, fc[id], fc[id]);
            const tc = tally(BR.tops.map(x => x.id)); for (const id in tc) { const t = tool(id); add(id, tc[id], Math.max(1, Math.ceil(tc[id] / (t && t.kind === 'btop' ? 40 : 6)))); }
            if (wsum > 4) add('bt_wash', 1, 1);
            Object.assign(m, { baked: S.baked || '', bakeV: S.bakeV || 0, L: p.L, wet: p.wet, soft: p.soft, rise: p.rise, knead: BR.knead, fills: BR.fills.length, burst: brBurst(), cuts: BR.cuts.length, wash: wsum > 4, tops: BR.tops.length,
              hole:BR.hole,dip:BR.dip,crust: lk.crust, crumb: lk.crumb, noun: lk.noun, melt: pre.find(id => bakeOf(id) === 'cream') || '', ice: pre.includes('ice'), leaf: pre.find(id => bakeOf(id) === 'leaf') || '' });
if(BR.hole)key.push('ring',BR.hole,BR.dip);
            key.push(BR.fl, BMIX.map(id => BR.mix[id]).join('.'), r1(BR.knead), Array.from(BR.Rr).map(v => r0(v / 3)).join('.'), BR.fills.map(x => x.id + r0(x.u / 4) + '.' + r0(x.v / 4)).join(','),
              BR.cuts.map(cc => cc.filter((q, i) => i % 3 === 0).map(q => r0(q[0] / 4) + '.' + r0(q[1] / 4)).join(' ')).join(';'), BR.tops.map(x => x.id + r0(x.u / 4) + '.' + r0(x.v / 4) + (x.post ? 'p' : '')).sort().join(','), r0(wsum), S.bakeV || 0);
          } else if (st === 'cookie') {
            const q = COOK.sum(), pre = Object.keys(q.pcs).concat(Object.keys(q.ink));
            if (q.m.n) add('ck_dough', q.m.n, Math.ceil(q.m.n / 2));
            for (const id in q.ink) add(id, q.ink[id], Math.max(1, Math.ceil(q.ink[id] / 400)));
            for (const id in q.pcs) { const t = surfTool(tool(id)); add(id, q.pcs[id], Math.ceil(q.pcs[id] / (t && t.kind === 'scatter' ? 18 : 6))); }
            Object.assign(m, q.m, { baked: S.baked || '', bakeV: S.bakeV || 0, melt: pre.find(id => bakeOf(id) === 'cream') || '', ice: pre.includes('ice'), leaf: pre.find(id => bakeOf(id) === 'leaf') || '' });
            key.push(q.key, S.baked || '', S.bakeV || 0);
          } else {
            const cnt = tally(S.pcs.map(p => p.id));
            for (const id in cnt) { const t = surfTool(tool(id)); add(id, cnt[id], Math.ceil(cnt[id] / (t && t.kind === 'scatter' ? 18 : 6))); }
            const ink = (s) => s.pts[0].noz ? Math.max(len(s.pts), s.pts[0].w) : len(s.pts);   // 一筆用了多少：點花點一下沒有長度，照那一朵多大算
            const sl = {}; S.sauce.concat(S.cream).forEach(s => { sl[s.t.id] = (sl[s.t.id] || 0) + ink(s) + 8; });
            if (st === 'cake' && S.body) {   // 胚、內餡、外層也算料；inside＝夾了別檯的料（取名用）
              ['sponge', 'fill', 'plus', 'coat'].forEach(k => add(S.body[k], 1, 1));
              const ins = insideOf(S.body); if (ins.some(id => tool(id).kind !== 'body')) m.inside = ins;
            }
            for (const id in sl) add(id, sl[id], Math.max(1, Math.ceil(sl[id] / 220)));
            Object.assign(m, { baked: S.baked, bakeV: S.bakeV || 0, sauces: S.sauce.length, cream: S.cream.reduce((n, s) => n + ink(s), 0),
              creamLv: S.cream.reduce((n, s) => Math.max(n, s.pts[0] ? s.pts[0].lv : 0), 0), pcs: S.pcs.length, onCream: S.pcs.filter(p => p.lv > 0).length });
            if (full) Object.assign(m, cover());
            key.push(st === 'cake' && S.body ? [S.body.sponge, S.body.fill, S.body.plus, S.body.coat].join('/') : '', S.baked || '', S.bakeV || 0, S.pcs.map(p => p.id + '@' + (p.sz || 1) + ':' + r0(p.x / 4) + '.' + r0(p.y / 4)).sort().join(','),
              S.sauce.concat(S.cream).map(s => s.t.id + (s.pts[0].noz || '') + r1(s.pts[0].w) + ':' + s.pts.filter((q, i) => i % 4 === 0).map(q => r0(q.x / 4) + '.' + r0(q.y / 4)).join(' ')).join(';'));
          }
          return { st, amt, por, names, m, key: key.join('|') };
        }
        function cover() {   // 盤面上有東西的地方佔幾成、偏哪一邊；披薩看醬抹了幾成；便當看三格各放了什麼
          const pts = [], sauceP = [], riceP = [];
          S.pcs.forEach(p => {   // 調過大小的料照它真的多大算，其他的一份算 14
            const t = tool(p.id); if (!canSize(t)) { pts.push([p.x, p.y, 14]); return; }
            const rx = (t.kind === 'bg' ? BL[p.id].r * .34 : t.r || 12) * (p.sz || 1), ry = rx * (t.kind === 'bg' ? .46 : t.prepared ? .62 : .78);
            for (let a = -rx + 4; a < rx; a += 8) for (let b = -ry + 4; b < ry; b += 8) if ((a / rx) ** 2 + (b / ry) ** 2 < 1) pts.push([p.x + a, p.y + b, 6]);
          });
          S.sauce.forEach(s => s.pts.forEach(p => { const q = [p.x, p.y, Math.max(8, p.w * .55)]; pts.push(q); if (s.t.grain) riceP.push(q); else if (s.t.id !== 'honey') sauceP.push(q); }));
          S.cream.forEach(s => s.pts.forEach(p => pts.push([p.x, p.y, Math.max(8, p.w * .5)])));
          const bucket = (arr) => { const g = new Map(); arr.forEach(q => { const k = Math.floor(q[0] / 30) + ',' + Math.floor(q[1] / 30); (g.get(k) || g.set(k, []).get(k)).push(q); }); return g; };
          const near = (g, x, y) => { const bx = Math.floor(x / 30), by = Math.floor(y / 30); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = g.get((bx + i) + ',' + (by + j)); if (a && a.some(q => Math.abs(q[0] - x) < q[2] && Math.abs(q[1] - y) < q[2])) return true; } return false; };
          const gA = bucket(pts), gS = bucket(sauceP), gR = bucket(riceP);
          const mid = st === 'cake' ? (CK.T[0] + CK.B[0] + CK.F[0]) / 3 : 200;
          let tot = 0, hit = 0, left = 0, right = 0, sc = 0; const cell = { L: [0, 0], RT: [0, 0], RB: [0, 0] }, rice = [0, 0];
          for (let y = 4; y < H; y += 8) for (let x = 4; x < W; x += 8) {
            if (!inArea([x, y])) continue; tot++;
            const h = near(gA, x, y); if (h) { hit++; if (x < mid) left++; else right++; }
            if (st === 'pizza' && near(gS, x, y)) sc++;
            if (st === 'bento') { const k = x < 195 ? 'L' : y < 146 ? 'RT' : 'RB'; cell[k][0]++; if (h) cell[k][1]++; if (k === 'L') { rice[0]++; if (near(gR, x, y)) rice[1]++; } }
          }
          const n = {}; if (st === 'bento') { S.pcs.forEach(p => { const k = p.x < 195 ? 'L' : p.y < 146 ? 'RT' : 'RB'; n[k] = (n[k] || 0) + 1; }); }
          return { cover: tot ? hit / tot : 0, lr: left + right ? left / (left + right) : .5, sauceCov: tot ? sc / tot : 0,
            cells: st === 'bento' ? { L: cell.L[0] ? cell.L[1] / cell.L[0] : 0, RT: cell.RT[0] ? cell.RT[1] / cell.RT[0] : 0, RB: cell.RB[0] ? cell.RB[1] / cell.RB[0] : 0 } : null,
            cellN: n, rice: rice[0] ? rice[1] / rice[0] : 0 };
        }
        return {
          summary, snapCanvas: snapshot,
          get st() { return st; },
          get busy() { return !!(S && S.busy); },
          get baked() { return !!(S && S.baked); },
          reset:()=>{if(st==='cookie')COOK.clear();if(st==='ramen'){for(const id of Object.keys(stock))stock[id]-=rReserved(id);for(const p of RM.items)if(!boxedIds().has(p.id)&&!IR?.items.some(q=>q.id===p.id))batches.delete(p.id);rInit()}if(st==='bento'){
  for(const id of Object.keys(stock))stock[id]-=reservedForBox(id);
  for(const id of boxedIds())if(!RM?.items.some(it=>it.id===id)&&!IR?.items.some(it=>it.id===id))batches.delete(id);
  lunchDraft=null
 }if(st==='burger'){for(const id of Object.keys(stock))stock[id]-=burgerUses(id);bgInit()}if(st==='iron'){for(const k of ['egg','bacon','chicken'])stock[k]-=reservedForIron(k);for(const it of IR.items)if(!RM?.items.some(p=>p.id===it.id)&&!boxedIds().has(it.id))batches.delete(it.id);ironInit();plateHeat=0}build();if(st==='burger'||st==='iron')openHot()},
          hint: (t) => {   // 講一句（為什麼還不能完成之類），過幾秒換回這一檯的說明
            const h = $('hint'); if (!h) return; h.textContent = t; const s0 = st;
            win.setTimeout(() => { if (root.isConnected && h.textContent === t && st === s0 && !(S && S.busy)) h.textContent = tipNow(); }, 3800);
          },
          stop: () => { COOK.stop(); cancelPlateDrag(); fx.dispose(); doc.removeEventListener('keydown', onEsc, true); if (hFrame) win.cancelAnimationFrame(hFrame); spinStop(); _ivs.forEach(id => win.clearInterval(id)); _ivs.clear(); },
          tray: () => buildTray(),   // 倉庫數量變了，料盤重排
        };
    }

    // ================================================================
    // 👅 試吃：三位試吃員照規則講（同一盤永遠同一個結果、不花 AI 錢）
    // ================================================================
    function _ids(sum) { return Object.keys(sum.por).filter(id => sum.por[id] > 0 && TASTE[id] && TASTE[id][0]); }
    const SAY = { espresso: '咖啡', steam: '奶泡', kmilk: '奶泡', water: '熱水', ccream: '鮮奶油', foam: '奶蓋',
        sp_vanilla: '原味蛋糕體', sp_choco: '巧克力蛋糕體', sp_matcha: '抹茶蛋糕體', sp_redvelvet: '紅絲絨蛋糕體', sp_chip: '巧克力豆蛋糕體', sp_earlgrey: '伯爵茶蛋糕體',
        fi_straw: '鮮奶油草莓餡', fi_blue: '鮮奶油藍莓餡', fi_custard: '卡士達餡', fi_ganache: '巧克力甘納許', fi_redbean: '抹茶紅豆餡', fi_taro: '芋泥餡',
        co_white: '鮮奶油抹面', co_choco: '巧克力抹面', co_matcha: '抹茶抹面', co_pink: '草莓抹面', co_custard: '卡士達抹面',
        ck_dough: '奶油餅乾', ic_choco: '巧克力糖霜', ic_milk: '牛奶糖霜', ic_straw: '草莓糖霜', ic_rasp: '覆盆莓糖霜', ic_lemon: '檸檬糖霜', ic_matcha: '抹茶糖霜', ic_blue: '藍莓糖霜', ic_taro: '芋泥糖霜', ck_icing: '彩色糖霜' };   // 料盤上寫的是動作（萃取、倒奶泡），講給人聽換成吃到的東西
    function _nm(sum, id) { return SAY[id] || (sum.names && sum.names[id]) || (TASTE[id] && TASTE[id][2]) || id; }
    function _tagsOf(sum) {
        const cnt = {};
        _ids(sum).forEach(id => { const t = TASTE[id][0]; cnt[t] = (cnt[t] || 0) + (sum.por[id] || 1); });
        return Object.keys(cnt).sort((a, z) => cnt[z] - cnt[a]).slice(0, 3);
    }
    function _costOf(sum) {
        const S0 = ST_BY[sum.st];
        return (S0 ? S0.frame : 0) + Object.keys(sum.por).reduce((n, id) => n + (TASTE[id] ? TASTE[id][1] : 2) * (sum.por[id] || 0), 0);
    }
    // 還不能按「完成」的原因（空盤不讓按，不白花使用者的錢）
    function _missing(sum) {
        const m = sum.m || {};
        if(sum.st==='ramen')return m.step==='top'?'':'先煮麵、撈起瀝水，再舀湯入碗。';
        if (sum.st === 'cup') return m.level > .05 ? '' : '杯子裡還沒有飲料：點紅茶或牛奶，按住杯子倒進去';
        if (sum.st === 'coffee') return m.fill > 0 ? '' : '杯子還是空的：點「萃取」或「熱水」，按住杯子';
        if(sum.st==='iron')return sum.m.cuts.length&&(sum.por.noodles||sum.m.rices.length)?'':'擺上飯或麵，再加任一款主菜就能完成，也可以做雙拼。';if (sum.st === 'burger') return m.layers > 0 ? '' : '麵包上還是空的：點一樣料，再點漢堡';
        if (sum.st === 'pizza' && !m.sauces) return '先在餅皮上抹一層醬';
        if (sum.st === 'bread') return m.L > 0 ? '' : '麵粉還沒加水：點「水」或「牛奶」加進去，再拿「揉」揉一揉';
        if (sum.st === 'cookie') return m.n > 0 ? '' : '烤盤還是空的：按「壓好，畫糖霜」，畫好放上烤盤';
        if (!Object.keys(sum.por).length) return '盤子上還是空的：點一樣料放上去';
        return '';
    }
    function judge(sum) {
        const S0 = ST_BY[sum.st] || {}, m = sum.m || {}, ids = _ids(sum), nm = (id) => _nm(sum, id);
        const notes = { taste: [], bite: [], look: [] };
        const N = (k, w, t, good) => notes[k].push({ w, t, good: !!good });
        let score = 62;
        // ── 味道 ──
        const byTag = {};
        const plain = (id) => id === 'sp_vanilla' || id === 'co_white' ? 9 : 0;   // 原味胚、鮮奶油抹面是預設，講搭配時排最後
        ids.slice().sort((a, z) => ((sum.por[z] || 0) - plain(z)) - ((sum.por[a] || 0) - plain(a))).forEach(id => { const t = TASTE[id][0]; (byTag[t] = byTag[t] || []).push(id); });
        CONFLICT.forEach(([p, q]) => { if (byTag[p] && byTag[q]) { score -= 16; N('taste', 9, nm(byTag[p][0]) + '跟' + nm(byTag[q][0]) + '的味道打架，吃起來很怪'); } });
        let harm = 0;
        HARMONY.forEach(([p, q]) => { if (byTag[p] && byTag[q] && harm < 3) { harm++; score += 6; if (harm === 1) N('taste', 3, nm(byTag[p][0]) + '配' + nm(byTag[q][0]) + '，很搭', true); } });
        const savory = ids.filter(id => (TASTE[id][0] === '鹹香' || TASTE[id][0] === '辛暖') && id !== 'cinnamon');
        const sweet = ids.filter(id => DESSERT.has(id));
        if (S0.drink && savory.length) { score -= 20; N('taste', 10, '喝到' + nm(savory[0]) + '，嚇了一跳'); }
        if ((sum.st === 'cake' || sum.st === 'cookie') && savory.length) { score -= 14; N('taste', 8, '甜點裡吃到' + nm(savory[0]) + '，有點衝'); }
        if ((sum.st === 'bento' || sum.st === 'burger') && sweet.length) { score -= 12; N('taste', 8, (sum.st === 'bento' ? '便當' : '漢堡') + '裡出現' + nm(sweet[0]) + '，配起來很怪'); }
        if (sum.st === 'pizza' && sweet.filter(id => id !== 'straw' && id !== 'blueberry').length) { score -= 10; N('taste', 7, '披薩上有' + nm(sweet.filter(id => id !== 'straw' && id !== 'blueberry')[0]) + '，烤完黏成一片'); }
        const tagN = Object.keys(byTag).length;
        if (tagN >= 6) { score -= 8; N('taste', 6, '味道太多種，吃不出主角是什麼'); }
        const homeCrops = ids.filter(id => CROPS.has(id));
        if (homeCrops.length) { score += 4; N('taste', 4, '用了自家後院的' + homeCrops.slice(0, 2).map(id => FARM_NAME[id]).join('和') + '，很新鮮', true); }
        if (!notes.taste.length) N('taste', 1, tagN ? '整體是' + (TASTE_WORD[Object.keys(byTag)[0]] || '') + '的味道，很順口' : '味道很淡，吃不太出來', !!tagN);
        // ── 口感 ──
        if (sum.st === 'pizza') {
            if (m.baked === 'raw') { score -= 28; N('bite', 10, '中間還是軟的，沒烤熟（烤到 ' + m.bakeV + '%，剛好是 55～75%）'); }
            else if (m.baked === 'burnt') { score -= 28; N('bite', 10, '邊緣焦到發苦（烤到 ' + m.bakeV + '%，剛好是 55～75%）'); }
            else if (m.baked === 'good') { score += 10; N('bite', 4, '餅皮烤得剛好，外脆裡軟', true); }
            if (!(sum.por.mozz > 0 || sum.por.cheese > 0)) { score -= 6; N('bite', 5, '沒放起司，咬起來乾乾的'); }
            if (m.sauceCov < .3) { score -= 8; N('bite', 6, '醬只抹了一小塊，大部分咬到的是乾餅皮'); }
            if (m.baked) {   // 不該進烤箱的料進去了
                const melt = ids.filter(id => bakeOf(id) === 'cream')[0], leaf = ids.filter(id => bakeOf(id) === 'leaf' && id !== 'basil')[0];
                if (melt) { score -= 8; N('bite', 7, nm(melt) + '進烤箱化成一灘，黏在餅皮上'); }
                if (sum.por.ice > 0) { score -= 8; N('bite', 7, '冰塊烤化了，餅皮濕濕的'); }
                if (leaf) { score -= 4; N('bite', 4, nm(leaf) + '烤到軟爛'); }
            }
        } else if (sum.st === 'cake') {
            if (!m.cream) { score -= 12; N('bite', 7, '上面沒擠奶油，吃起來只有蛋糕體'); }
            else if (m.cream > 2400) { score -= 8; N('bite', 6, '奶油擠太多，吃兩口就膩'); }
            else { score += 4; N('bite', 3, '奶油和蛋糕的份量剛好', true); }
        } else if (sum.st === 'bento') {
            if (m.rice < .3&&!sum.por.pepN&&!sum.por.mushN) { score -= 12; N('bite', 8, '左邊那格的飯太少，配菜配不完'); }
            const cs = m.cells || {}, empty = ['RT', 'RB'].filter(k => (cs[k] || 0) < .08);
            if (empty.length) { score -= 6 * empty.length; N('bite', 5, (empty.length > 1 ? '右邊兩格都' : '右邊有一格') + '空著，打開有點寒酸'); }
            if (!ids.some(id => MAIN.has(id))) { score -= 8; N('bite', 6, '沒有主菜，只有飯和小菜'); }
            if (!notes.bite.length) { score += 6; N('bite', 3, (sum.por.pepN||sum.por.mushN?'麵':'飯')+'和配菜的份量剛好', true); }
        } else if(sum.st==='ramen'){
          const sweetR=ids.find(id=>DESSERT.has(id));
          if(sweetR){score-=9;N('taste',12,'咦，'+nm(sweetR)+'竟然泡在'+nm(m.broth)+'裡！',false)}
          else{score+=7;N('taste',6,nm(m.broth)+'的湯香裹住了'+nm(m.strand),true)}
          score+=m.texture==='適中'?10:7;
          N('bite',7,({偏硬:'麵芯還有咬勁，越嚼越香',適中:'麵條彈牙，湯汁也吸得剛好',偏軟:'麵條煮得柔軟，很容易入口'})[m.texture],true);
          if(m.variety>=3){score+=9;N('look',6,'湯面上有好幾種配料，這碗真豐盛',true)}
          else N('look',5,m.variety?'再來一點蔥花或海苔就更香了':'清湯素麵，還有地方加點配料',false);
        } else if(sum.st==='iron'){
          score+=10;
          const main=m.cuts.length>1?'一盤能吃到好幾種口感':({wing:'雞翅外酥裡嫩，骨邊還留著肉汁',karaage:'雞塊酥脆多汁',terichk:'雞腿的照燒醬香甜入味',porkChop:'厚切豬排外香內嫩',grillThigh:'雞皮煎得酥香',lambChop:'羊排帶著香草味',salmonCut:'鮭魚油潤，還帶點檸檬香',brat:'香腸外皮一咬就脆',chicken:'雞排的麵衣還是酥的',steak:'牛排兩面都煎出了焦香'})[m.cuts[0]];
          const side=m.rices.length?(sum.por.noodles?'飯和麵一起吃很過癮':sum.por.friedrice?'炒飯粒粒分明':'配著'+sum.names[m.rices[0]]+'很下飯'):'麵條裹勻了'+(m.sauce==='shroom'?'蘑菇醬':'黑胡椒醬');
          N('bite',6,main+'，'+side,true);
          if(['egg','broc','cornside','tamago','greens','cucumber','kimchi','braisedegg','fruitcut'].some(k=>sum.por[k])){score+=5;N('look',6,'配菜擺在主餐旁邊，看起來很豐盛',true)}
        } else if (sum.st === 'burger') {
            if (!m.mains) { score -= 14; N('bite', 8, '沒有肉也沒有蛋，咬下去空空的'); }
            if (m.top !== 'bunT' && m.layers) { score -= 10; N('bite', 7, '沒蓋上麵包，拿起來會散掉'); }
            if (m.layers > 11) { score -= 10; N('bite', 7, '疊太高了，嘴巴張不開'); }
            if (m.toast === 'burnt') { score -= 14; N('bite', 9, '烤太久，' + (m.burntId === 'bunB' || m.burntId === 'bunT' ? '麵包' : nm(m.burntId)) + '烤焦了，吃起來苦苦的'); }
            else if (m.toast === 'good') { score += 6; N('bite', 3, m.cheeseMelt ? '起司烤到融化，咬下去會牽絲' : '麵包烤得香香脆脆', true); }
            else if (m.toast === 'raw') N('bite', 2, '只烤到溫溫的，麵包還是軟的');
            if(m.prepped)score+=6;if(m.prepped) N('bite',4,'現做的肉排還熱著，咬下去滿口肉汁',true);if(m.fried)N('bite',3,'旁邊還有金黃酥脆的薯條',true);if (m.leafHot) { score -= 4; N('bite', 4, '生菜也跟著進烤箱，軟掉了'); }
            if (!notes.bite.length) { score += 6; N('bite', 3, '一口咬下去每一層都吃得到', true); }
        } else if (sum.st === 'bread') {
            const bv = '（烤到 ' + m.bakeV + '%，剛好是 55～75%）';
            if (m.baked === 'raw') { score -= 28; N('bite', 10, '中間還沒熟，咬下去黏黏的' + bv); }
            else if (m.baked === 'burnt') { score -= 28; N('bite', 10, '外皮焦到發苦' + bv); }
            else if (m.baked === 'dark') { score -= 8; N('bite', 6, '烤過頭了一點，外皮有點苦' + bv); }
            else if (m.baked === 'light') { score -= 4; N('bite', 4, '顏色淺淺的，香味還不夠' + bv); }
            if (m.wet < -.3) { score -= 10; N('bite', 8, '麵團太乾，咬起來硬梆梆的'); }
            else if (m.wet > .85) { score -= 8; N('bite', 7, '麵團太濕，黏牙'); }
            if (m.rise < .3) { score -= 10; N('bite', 8, '沒放酵母，像死麵一樣扎實'); }
            if (m.knead < .6) { score -= 8; N('bite', 6, '沒揉夠，組織粗粗的'); }
            if (m.burst) { score -= 8; N('bite', 7, '餡放太多，烤的時候爆出來了'); }
            if (m.melt) { score -= 8; N('bite', 7, nm(m.melt) + '進烤箱化成一灘，黏在麵包上'); }
            if (m.ice) { score -= 8; N('bite', 7, '冰塊烤化了，麵包濕濕的'); }
            if (m.leaf) { score -= 4; N('bite', 4, nm(m.leaf) + '烤到軟爛'); }
            if (!notes.bite.length) { score += m.baked === 'good' ? 10 : 4; N('bite', 3, '外皮' + m.crust + '，裡面' + m.crumb + (m.rise > .7 ? '，很蓬鬆' : ''), true); }
        } else if (sum.st === 'cookie') {
            const bv = '（烤到 ' + m.bakeV + '%，剛好是 55～75%）';
            if (m.baked === 'raw') { score -= 28; N('bite', 10, '中間還軟軟的，沒烤熟' + bv); }
            else if (m.baked === 'burnt') { score -= 28; N('bite', 10, '烤焦了，咬下去只剩苦味' + bv); }
            if (m.heavy > 1.1) { score -= 6; N('bite', 6, '糖霜擠太厚，甜到想喝水'); }
            if (m.melt) { score -= 8; N('bite', 7, nm(m.melt) + '進烤箱化成一灘，黏在餅乾上'); }
            if (m.ice) { score -= 8; N('bite', 7, '冰塊烤化了，餅乾濕濕的'); }
            if (m.leaf) { score -= 4; N('bite', 4, nm(m.leaf) + '烤到軟爛'); }
            if (m.baked === 'good') score += 10;
            if (!notes.bite.length) N('bite', 3, '烤得剛好，咬下去酥酥脆脆', true);
        } else if (sum.st === 'cup') {
            if (m.level < .35) { score -= 14; N('bite', 8, '只倒了一點點，像喝剩的'); }
            if (m.adds > 30) { score -= 8; N('bite', 6, '料比飲料還多，吸管一直卡住'); }
            if (m.kinds > 1 && m.mixed < .5) { score -= 6; N('bite', 5, '沒搖勻，上面跟下面味道不一樣'); }
            if (!m.ice) { score -= 3; N('bite', 2, '沒加冰，有點溫溫的'); }
            if (!notes.bite.length) { score += 6; N('bite', 3, '冰冰涼涼，料跟飲料的比例剛好', true); }
        } else if (sum.st === 'coffee') {
            if (m.shot <= 0) { score -= 18; N('bite', 9, '杯子裡沒有咖啡'); }
            else if (m.shot < .55) { score -= 10; N('bite', 7, '咖啡萃太短，喝起來水水的'); }
            else if (m.shot > .75) { score -= 10; N('bite', 7, '咖啡萃過頭，好苦'); }
            else { score += 6; N('bite', 3, '咖啡萃得剛好', true); }
            if (m.milkArt) { if (m.foam <= 0) { score -= 6; N('bite', 6, '奶沒打過就倒，沒有奶泡'); } else if (m.foam < .55) { score -= 5; N('bite', 5, '奶泡太粗，喝起來一顆一顆'); } else if (m.foam > .75) { score -= 5; N('bite', 5, '奶泡打過頭，硬硬的'); } }
        }
        // ── 賣相 ──
        if (sum.st === 'pizza' || sum.st === 'cake' || sum.st === 'bento') {
            if (sum.st !== 'bento' && m.cover < .3) { score -= 10; N('look', 7, '上面空了一大片，看起來還沒做完'); }
            else if (sum.st !== 'bento' && (m.lr < .22 || m.lr > .78)) { score -= 8; N('look', 6, '料全擠在' + (m.lr < .5 ? (sum.st === 'cake' ? '尖端那邊' : '左邊') : (sum.st === 'cake' ? '後面那邊' : '右邊')) + '，另一邊光禿禿的'); }
            else if (sum.st === 'cake' && m.cream && !m.onCream && m.pcs) { N('look', 2, '料都擺在旁邊，奶油上面沒有點綴', false); score -= 2; }
            else if (Object.keys(sum.por).length >= 4 && (sum.st === 'bento' || m.cover > .5)) { score += 8; N('look', 3, '顏色很豐富，擺得很好看', true); }
        } else if (sum.st === 'burger') {
            if (m.tilt > 13) { score -= 8; N('look', 6, '疊歪了，看起來快倒了'); }
            else if (m.layers >= 3) { score += 4; N('look', 2, '疊得很整齊', true); }
        } else if (sum.st === 'bread') {
            if (m.burst) { score -= 4; N('look', 5, '餡從裂縫流出來，有點狼狽'); }
            else if (m.baked === 'raw') { score -= 4; N('look', 4, '顏色白白的，看起來沒烤熟'); }
else if(m.hole && m.dip && m.baked !== 'burnt'){ score+=5; N('look',3,'糖衣沿著圓環淌下來，邊緣亮晶晶的',true); }
            else if (m.cuts && m.baked !== 'burnt') { score += 6; N('look', 3, '割紋裂得很漂亮', true); }
            else if (m.wash && m.baked !== 'burnt') { score += 5; N('look', 3, '刷了蛋液，表面亮亮的', true); }
            else if (m.tops >= 10) { score += 4; N('look', 3, '上面撒了料，看起來很香', true); }
        } else if (sum.st === 'cookie') {
            if (m.baked === 'burnt') { score -= 4; N('look', 5, '整片黑黑的，圖案也看不清楚'); }
            else if (!m.iced) { score -= 8; N('look', 6, '餅乾上光光的，少了點裝飾'); }
            else if (m.iced < m.n) { score += 2; N('look', 3, '有幾片還是素的，擺在一起差了一點'); }
            else { score += 8; N('look', 3, m.kinds > 1 ? '每一片都畫得不一樣，不知道要先吃哪片' : '畫得很可愛，捨不得咬下去', true); }
            if (m.hand && m.iced) { score += 3; N('look', 2, '自己畫的餅乾模，別家吃不到這個形狀', true); }
        } else if (sum.st === 'cup') {
            if (m.caps) { score += 4; N('look', 2, '上面那層很吸睛', true); }
            else if (m.sealed) { score += 2; N('look', 2, '搖得很均勻，看起來很專業', true); }
        } else if (sum.st === 'coffee') {
            if (m.art > 40) { score += 8; N('look', 3, '杯面有拉花，看了就想拍照', true); }
            else if (m.shot > 0 && !m.art && !m.dust && !m.floats) { score -= 4; N('look', 4, '表面光禿禿的'); }
        }
        if (!notes.look.length) N('look', 1, (S0.drink ? '看起來' : '擺盤') + '普通，沒什麼特別', false);
        score = Math.max(0, Math.min(100, Math.round(score)));
        const tier = score >= 85 ? 'S' : score >= 68 ? 'A' : score >= 50 ? 'B' : 'C';
        const pickLine = (arr) => arr.filter(x => !x.good).sort((a, z) => z.w - a.w)[0] || arr.filter(x => x.good).sort((a, z) => z.w - a.w)[0] || arr[0];
        const lines = [['taste', '味道'], ['bite', '口感'], ['look', '賣相']].map(([k, name]) => { const x = pickLine(notes[k]); return { judge: name, t: x.t, good: x.good }; });
        return { tier, score, lines };
    }
    function _autoName(sum) {
        if(sum.st==='ramen'){
          const main=Object.keys(sum.por).find(id=>ironCuts.includes(id)||id==='chashu'||id==='beef');
          return sum.names[sum.m.broth]+(main?sum.names[main]:'')+'拉麵'
        }
        const S0 = ST_BY[sum.st] || {};
        const ids = Object.keys(sum.por).filter(id => TASTE[id] && TASTE[id][2] && id !== 'ice' && id !== 'steam').sort((a, z) => (sum.por[z] || 0) - (sum.por[a] || 0));
        if (sum.m && sum.m.inside) return sum.m.inside.map(id => _nm(sum, id)).join('').slice(0, 8) + '夾心蛋糕';
        if(sum.st==='bento'){
          const mains=ids.filter(id=>ironCuts.includes(id)||id==='beef');
          if(mains.length){
            const main=mains.length>2?'綜合拼盤':mains.map(id=>sum.names[id]).join('')+(mains.length===2?'雙拼':'');
            const base=sum.por.friedrice?(sum.m.riceDish||'炒飯'):sum.por.pepN||sum.por.mushN?'炒麵':'';
            return (main+base).slice(0,10)+'便當'
          }
          if(sum.m.riceDish)return sum.m.riceDish+'便當';
        }
        let noun = S0.noun || '';if(sum.st==='iron'){
 const cuts=sum.m.cuts,main=cuts.length>2?'綜合拼盤':cuts.map(id=>sum.names[id]).join('')+(cuts.length===2?'雙拼':'');
 if(sum.m.rices.length){
 const base=sum.por.noodles?'飯麵雙拼':sum.m.rices.length>1?'雙色飯':({rice:'飯',grainrice:'雜糧飯',friedrice:'炒飯'})[sum.m.rices[0]]||sum.m.riceDish;
 const label=main+base;
 return label.length<=10?'鐵板'+label:label.length<=12?label:('綜合拼盤'+base).slice(0,12)
 }
 const sauce=sum.por.shroom&&sum.por.blackpep?'雙醬':sum.m.sauce==='shroom'?'蘑菇':'黑胡椒';
 const label=sauce+main+'鐵板麵';return label.length<=12?label:main+'鐵板麵'
 }
        if (sum.st === 'coffee') noun = ids.includes('kmilk') ? '拿鐵' : '咖啡';
        if (sum.st === 'bread') noun = (sum.m && sum.m.noun) || '麵包';   // 像法棍、餐包、歐包…就叫那個
        if (sum.st === 'cookie') noun = (sum.m && sum.m.noun) || '餅乾';   // 貓咪餅乾、手作餅乾、造型餅乾
if(sum.st==='bread'&&sum.m.hole)return noun;
        const parts = Array.from(new Set(ids.filter(id => !(sum.st === 'coffee' && (id === 'kmilk' || id === 'espresso'))).map(id => TASTE[id][2]))).slice(0, 2);   // 巧克力胚＋巧克力餡只講一次巧克力
        return (parts.join('') + noun).slice(0, 12) || ((S0.name || '') + '試作');
    }
    function _blurbOf(sum) {
        if (sum.m && sum.m.inside) return '店長特製・內餡是' + sum.m.inside.map(id => _nm(sum, id)).join('和');
        const ns = _usedNames(sum);
        return ns.length ? ('用了' + ns.slice(0, 4).join('、') + (ns.length > 4 ? '等 ' + ns.length + ' 樣' : '')).slice(0, 60) : '';
    }
    function _usedNames(sum) {   // 用了哪些料（多的排前面；打奶泡、倒奶泡都叫「奶泡」，只講一次）
        return Array.from(new Set(Object.keys(sum.por).filter(id => TASTE[id] && TASTE[id][2]).sort((a, z) => (sum.por[z] || 0) - (sum.por[a] || 0)).map(id => _nm(sum, id))));
    }

    // ================================================================
    // 💾 後廚資料、扣錢、上架、器材
    // ================================================================
    const _kitOf = (k) => Object.assign({ equip: {}, tried: {}, tries: 0, shelved: 0 }, k || {});
    async function _kit() { const B = _B(); return _kitOf(B ? await B.get(K_KIT, null) : null); }
    // 🌾 這一盤要用後院的什麼：use＝從倉庫拿幾個、short＝作物不夠、save＝自家的牛奶雞蛋蜂蜜省下多少錢、per＝每份要幾個（上架用，c＝買的話一個多少錢，作物是 0）
    const K_PAN = 'pantry';
    function _gardenPlan(sum, pan) {
        const items = (pan && pan.items) || {}, kids = {}, out = { use: {}, short: [], save: 0, per: {} };
        Object.keys(sum.por).forEach(k => { const g = gardenOf(k); if (g && sum.por[k] > 0) (kids[g] = kids[g] || []).push(k); });
        for (const g in kids) {
            const por = kids[g].reduce((n, k) => n + sum.por[k], 0), units = Math.ceil(por / (PER_UNIT[g] || 1)), have = items[g] ? items[g].n : 0;
            const coins = kids[g].reduce((n, k) => n + (TASTE[k] ? TASTE[k][1] : 2) * sum.por[k], 0);
            out.per[g] = { u: units, c: CROPS.has(g) ? 0 : Math.round(coins / units) };
            if (CROPS.has(g)) { if (have < units) out.short.push({ g, units, have }); else out.use[g] = units; }
            else { const take = Math.min(have, units); if (take) { out.use[g] = take; out.save += take * out.per[g].c; } }
        }
        return out;
    }
    const _shortText = (short) => '後院的料不夠：' + short.map(x => FARM_NAME[x.g] + '要 ' + x.units + '，倉庫只有 ' + x.have).join('；');
    function _panTake(pan, use) {   // 從倉庫拿：先拿上等的
        for (const g in use) { const it = pan.items[g]; if (!it) continue; const t = Math.min(it.n, use[g]); it.g = Math.max(0, (it.g || 0) - t); it.n -= t; if (it.n <= 0) delete pan.items[g]; }
    }
    // 🎁 第一道上架前試做不扣錢（書咖第一天導覽，瀅瀅請客；os_cafe_guide.js）：從沒上架過、菜單也是空的才算，老店照舊扣
    async function _freeNow(B, kit, strict) {
        if ((kit.shelved || 0) > 0) return false;
        const menu = strict ? await B.getStrict('menu', []) : await B.get('menu', []);
        return !(menu || []).length;
    }
    function _tryOne(sum) {   // 試做一份：扣料錢、用掉倉庫裡自家的料（同一盤試過了就直接看結果，不再扣）
        const B = _B(), key = _hash(sum.key).toString(36);
        return B.locked(async () => {
            const kit = _kitOf(await B.getStrict(K_KIT, null));
            const v = judge(sum);
            if (kit.tried[key]) return { ok: true, v, key, again: true, cost: 0, home: {} };
            const pan = Object.assign({ items: {} }, await B.getStrict(K_PAN, null) || {});
            const plan = _gardenPlan(sum, pan);
            if (plan.short.length) return { ok: false, why: _shortText(plan.short) };
            const free = await _freeNow(B, kit, true);
            const cost = free ? 0 : Math.max(0, _costOf(sum) - plan.save);
            const fd = await B.fundLoad();
            if (fd.coins < cost) return { ok: false, why: '錢不夠（這一盤料要 ' + cost + '，帳戶剩 ' + fd.coins + '）' };
            fd.coins -= cost; fd._why = 'kitchen';
            if (Object.keys(plan.use).length) { _panTake(pan, plan.use); await B.set(K_PAN, pan); }
            kit.tried[key] = v.tier;
            const ks = Object.keys(kit.tried);
            if (ks.length > TRIED_MAX) ks.slice(0, ks.length - TRIED_MAX).forEach(k => { delete kit.tried[k]; });
            kit.tries = (kit.tries || 0) + 1;
            await B.set('fund', fd);
            await B.set(K_KIT, kit);
            return { ok: true, v, key, cost, free, home: plan.use };
        });
    }
    function _shelve(sum, v, key, name, blurb, photo, rp) {
        const B = _B();
        return B.locked(async () => {
            const menu = await B.getStrict('menu', []);
            if (menu.some(m => m.key === key)) return { ok: false, why: '這一盤已經在菜單上了' };
            const drink = !!(ST_BY[sum.st] || {}).drink;
            const P = drink ? (B.prices || { S: 48, A: 30 }) : FOOD_PRICES;
            const id = 'dish_' + Date.now(), img = 'dimg_' + id, rpKey = 'drp_' + id;
            if (photo) await B.set(img, photo);
            if (rp) await B.set(rpKey, rp);   // 做菜縮時（店員備餐時頭上播）：跟照片一樣另存一格，不塞進 menu
            menu.unshift({ id, key, name: String(name || _autoName(sum)).slice(0, 12), blurb: String(blurb || _blurbOf(sum)).slice(0, 60),
                tier: v.tier, price: P[v.tier], tags: _tagsOf(sum), dish: Object.assign({ st: sum.st, img: photo ? img : '' }, rp ? { rp: rpKey } : {}), unit: _costOf(sum), ts: Date.now(), sold: 0 });
            const per = _gardenPlan(sum, null).per;
            if (Object.keys(per).length) menu[0].garden = per;   // 備料時照這個從倉庫拿（作物不夠就備不了；牛奶雞蛋蜂蜜倉庫有就先用、省錢）
            const kit = _kitOf(await B.getStrict(K_KIT, null));
            kit.shelved = (kit.shelved || 0) + 1;
            await B.set('menu', menu);
            await B.set(K_KIT, kit);
            if (photo) _imgCache.set(img, photo);
            return { ok: true };
        });
    }
    function _buyEquip(id) {
        const B = _B(), E = EQUIP[id];
        return B.locked(async () => {
            const kit = _kitOf(await B.getStrict(K_KIT, null));
            if (kit.equip[id]) return { ok: false, why: '已經有' + E.name + '了' };
            const fd = await B.fundLoad();
            if (fd.coins < E.price) return { ok: false, why: '錢不夠（' + E.name + '要 ' + E.price + '，帳戶剩 ' + fd.coins + '）' };
            fd.coins -= E.price; fd._why = 'gear';
            kit.equip[id] = Date.now();
            await B.set('fund', fd);
            await B.set(K_KIT, kit);
            return { ok: true };
        });
    }
    async function _askBuy(id) {
        const A = _A(), E = EQUIP[id];
        const yes = A && A.confirm ? await A.confirm('買一台' + E.name + '要 ' + E.price + ' 元，從書咖帳戶扣，一次買斷、不收維修費。' + E.note + '。', { title: '買' + E.name }) : false;
        if (!yes) return false;
        const r = await _buyEquip(id);
        if (!r.ok) { if (A && A.toast) A.toast(r.why, { type: 'warn' }); return false; }
        const B = _B(); B && B.refreshStats && B.refreshStats();
        if (A && A.toast) A.toast(E.name + '搬進後廚了，' + E.note.replace('買了就', '現在'), { type: 'success' });
        return true;
    }
    // 做好的那一盤 → 一張去背圖：切掉四周透明的地方，最長邊 360
    function _photo(cv) {
        try {
            const w = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, w, h).data;
            let x0 = w, y0 = h, x1 = -1, y1 = -1;
            for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
            if (x1 < 0) return '';
            x0 = Math.max(0, x0 - 6); y0 = Math.max(0, y0 - 6); x1 = Math.min(w, x1 + 6); y1 = Math.min(h, y1 + 6);
            const cw = x1 - x0, ch = y1 - y0, k = Math.min(1, 360 / Math.max(cw, ch));
            const o = cv.ownerDocument.createElement('canvas'); o.width = Math.max(1, Math.round(cw * k)); o.height = Math.max(1, Math.round(ch * k));
            o.getContext('2d').drawImage(cv, x0, y0, cw, ch, 0, 0, o.width, o.height);
            const webp = o.toDataURL('image/webp', .86);
            return /^data:image\/webp/.test(webp) ? webp : o.toDataURL('image/png');   // iPhone 舊版不會存 webp，退回 png
        } catch (e) { console.warn('[CafeKitchen] 存照片失敗', e); return ''; }
    }

    // ── 🗣 請熟客試吃（一按一通，task 'cafe_line'）──
    function _pickRegular(tags) {
        const R = win.OS_CAFE_REGULARS || window.OS_CAFE_REGULARS;
        if (!R || !R.PEOPLE) return null;
        let best = null, bestN = -1;
        R.PEOPLE.forEach(p => {
            const T = R.TYPES[p.type] || {};
            const n = (T.tags || []).filter(t => tags.includes(t)).length;
            if (n > bestN) { bestN = n; best = { name: p.name, label: T.label || '', likes: T.tags || [] }; }
        });
        return best;
    }
    async function _askRegular(sum, v) {
        const api = win.OS_API || window.OS_API;
        if (!api || !api.chat) return null;
        const who = _pickRegular(_tagsOf(sum));
        if (!who) return null;
        const S0 = ST_BY[sum.st] || {};
        const used = _usedNames(sum);
        let config = {};
        const OS = win.OS_SETTINGS || window.OS_SETTINGS;
        if (OS) {
            const sec = OS.getSecondaryConfig ? OS.getSecondaryConfig() : null;
            config = (sec && (sec.key || (sec.useSystemApi && sec.stProfileId))) ? sec : OS.getConfig();
        }
        config = Object.assign({}, config || {});
        const prompt =
            '這裡是一間咖啡書店。店長在後廚試做了一份新的' + S0.name + '，請一位老客人先嚐。\n' +
            '老客人：' + who.name + '（' + who.label + '），平常偏愛' + who.likes.join('、') + '的口味。\n' +
            '這份用了：' + used.join('、') + '。\n' +
            '店裡的試吃員剛剛說：' + v.lines.map(l => l.judge + '——' + l.t).join('；') + '。\n' +
            '請用這位客人的口吻講一句吃完的感想，要講到吃到了什麼，30 字以內；再替這份取一個菜單上的名字，8 個字以內，不要直接把料名接起來。\n' +
            '只回 JSON：{"review":"感想","name":"名字"}，繁體中文。';
        try {
            const raw = await new Promise((resolve, reject) => {
                api.chat([{ role: 'system', content: prompt }], config, null, resolve, reject, { task: 'cafe_line', label: '書咖熟客試吃', keepCodeFences: true });
            });
            const mm = String(raw || '').match(/\{[\s\S]*\}/);
            const j = mm ? JSON.parse(mm[0]) : null;
            if (!j || !j.review) return null;
            return { who: who.name, label: who.label, review: String(j.review).slice(0, 60), name: String(j.name || '').slice(0, 12) };
        } catch (e) { console.warn('[CafeKitchen] 熟客試吃失敗', e); return null; }
    }

    // ================================================================
    // 🎞 做菜縮時：手按著拖的時候一路拍（RP.EVERY 一張）、放開再補一張，上架時平均挑幾十張存成這道菜的「縮時」，店員備餐時在頭上播（lobby_cafe_prep.js）
    //   規格照書咖第一輪交件「重播規則」：只記做菜的動作，等待、撤銷掉的、重來之前的都不留；每道一份，寫入的那格（含格式）≤ RP.CAP 字元（12-31 從三萬二放寬：八張一格一格翻，看起來像投影片），
    //   放不下就縮小、再減張，還放不下就不存（不擋上架，端盤照舊只有成品照）。
    //   只用「關鍵畫面」那一種：十個檯子的資料長得都不一樣，存操作要每檯各寫一套重播，播的時候還得在大廳開一份後廚引擎。
    //   拍法不動引擎：在窗口上聽放開手指、按鈕，等引擎畫完（RP.WAIT）再用引擎自己的 snapCanvas 拍。
    // ================================================================
    const RP = { W: 128, H: 96, MAX: 160, CAP: 130000, WAIT: 260, EVERY: 130,
        TRY: [[48, 128, 96, .72], [40, 112, 84, .68], [30, 112, 84, .66], [20, 112, 84, .66], [12, 112, 84, .7], [8, 128, 96, .76], [6, 128, 96, .76], [6, 112, 84, .72], [5, 96, 72, .7], [4, 96, 72, .66], [3, 80, 60, .6]] };
    function _recorder(root, engOf) {
        const doc = root.ownerDocument;
        let frames = [], timer = 0, undo = false, fresh = false, st0 = '';
        const sig = (c) => {   // 比對用的縮圖（32×24）：一樣＝這一下沒改到盤子
            const s = doc.createElement('canvas'); s.width = 32; s.height = 24;
            const g = s.getContext('2d'); g.drawImage(c, 0, 0, 32, 24);
            return g.getImageData(0, 0, 32, 24).data;
        };
        const same = (a, b, lim) => { let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length < (lim || .35); };
        const shot = () => {
            const eng = engOf();
            if (!eng || !root.isConnected) return null;
            let big = null;
            try { big = eng.snapCanvas(); } catch (e) { return null; }
            const c = doc.createElement('canvas'); c.width = RP.W; c.height = RP.H;
            c.getContext('2d').drawImage(big, 0, 0, RP.W, RP.H);
            big.width = big.height = 0;
            return { c, s: sig(c) };
        };
        const take = (held) => {   // held＝手還按著：奶油一點一點長出來，差一點點也算有變
            timer = 0;
            const eng = engOf();
            if (!eng) return;
            const f = shot(); if (!f) return;
            if (fresh || eng.st !== st0) { frames = [f]; st0 = eng.st; fresh = undo = false; return; }   // 重來、換檯：從空盤重新記
            if (undo) {   // 上一步：退回到跟現在一樣的那張，後面撤掉的不留
                undo = false;
                for (let i = frames.length - 1; i >= 0; i--) if (same(frames[i].s, f.s)) { frames.length = i + 1; return; }
            }
            const last = frames[frames.length - 1];
            if (last && same(last.s, f.s, held === true ? .06 : 0)) return;
            frames.push(f);
            if (frames.length > RP.MAX) frames = frames.filter((x, i) => i === 0 || i === frames.length - 1 || i % 2 === 0);   // 太長就每兩張留一張，整段過程都還在
        };
        const kick = (e) => {
            const t = e && e.target && e.target.closest ? e.target : null;
            // 結果卡「再做一個」＝從空盤重新記；其他上面那排、結果卡不算做菜。
            //   照事件走過的路判斷：結果卡的鈕按下去那一下卡片就被清掉了，事件傳到這裡時那顆鈕已經不在卡片裡
            const path = e && e.composedPath ? e.composedPath() : [];
            if (path.some(x => x && x.classList && (x.classList.contains('ock-res') || x.classList.contains('ock-top') || x.classList.contains('ock-pick') || x.classList.contains('ocw-bar')))) {
                if (e.type === 'click' && t && t.closest('[data-r="again"]')) { fresh = true; clearTimeout(timer); timer = setTimeout(() => take(), RP.WAIT); }
                return;
            }
            if (t && e.type === 'click' && t.closest('[data-ok="undo"]')) undo = true;
            if (t && e.type === 'click' && t.closest('[data-ok="clr"]')) fresh = true;
            clearTimeout(timer); timer = setTimeout(() => take(), RP.WAIT);
        };
        // 手按著：每 RP.EVERY 拍一張。沒改到盤子的 take 自己會丟掉；按在上面那排、結果卡上的不算
        let hold = 0;
        const letGo = () => { clearInterval(hold); hold = 0; };
        root.addEventListener('pointerdown', (e) => {
            const path = e.composedPath ? e.composedPath() : [];
            letGo();
            if (path.some(x => x && x.classList && (x.classList.contains('ock-res') || x.classList.contains('ock-top') || x.classList.contains('ock-pick') || x.classList.contains('ocw-bar'))) || path.some(x => x && x.matches && x.matches('button'))) return;
            hold = setInterval(() => { if (!root.isConnected || fresh || undo) return letGo(); take(true); }, RP.EVERY);
        });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => root.addEventListener(ev, letGo));
        root.addEventListener('pointerup', kick);
        root.addEventListener('click', kick);
        return {
            start: () => { fresh = true; clearTimeout(timer); timer = setTimeout(() => take(), RP.WAIT); },
            final: () => { clearTimeout(timer); take(); return frames.slice(); },   // 按「完成」那一刻補拍最後一張，回這一盤的整串
            count: () => frames.length,
        };
    }
    // 一串小圖 → 存檔那一格 { v, w, h, f:[dataURL] }：第一張、最後一張一定在，中間平均挑；超過上限照 RP.TRY 往下縮
    function _rpPack(frames) {
        if (!frames || frames.length < 2) return null;
        const doc = frames[0].c.ownerDocument;
        const pick = (n) => {
            const L = frames.length;
            if (L <= n) return frames.slice();
            const out = [];
            for (let i = 0; i < n; i++) out.push(frames[Math.round(i * (L - 1) / (n - 1))]);
            return out;
        };
        for (const [n, w, h, q] of RP.TRY) {
            const f = pick(n).map(fr => {
                const c = doc.createElement('canvas'); c.width = w; c.height = h;
                c.getContext('2d').drawImage(fr.c, 0, 0, w, h);
                let u = c.toDataURL('image/webp', q);
                if (!/^data:image\/webp/.test(u)) u = c.toDataURL('image/png');   // iPhone 舊版不會存 webp
                c.width = c.height = 0;
                return u;
            });
            const o = { v: 1, w, h, f };
            if (JSON.stringify(o).length <= RP.CAP) return o;
        }
        return null;
    }

    // ================================================================
    // 🚪 後廚窗口
    // ================================================================
    let _win = null, _lastSt = 'burger';
    // 進門先挑要做什麼：三排十種，點了才到那一檯（漢堡、鐵板餐到了會先開熱食備料檯，那一層蓋住整窗，不先挑的話做飲料蛋糕的人找不到路）
    const DOORS = [
        ['熱食', [['burger', '煎好再疊'], ['iron', '煎好再擺盤'], ['bento', '飯和菜裝格子'], ['ramen', '煮麵、舀湯、擺料']]],
        ['飲料', [['coffee', '萃取、拉花'], ['cup', '茶、奶、配料']]],
        ['烘焙', [['cake', '抹面、擠花'], ['bread', '揉麵、整形、烤'], ['cookie', '壓模、烤、糖霜'], ['pizza', '鋪料、烤']]],
    ];
    const _guide = () => win.OS_CAFE_GUIDE || window.OS_CAFE_GUIDE;
    function close(o) {   // o.again＝馬上要再開一扇（open 自己叫的）
        if (!_win) return;
        const w = _win; _win = null;
        try { w.eng && w.eng.stop(); } catch (e) {}
        clearInterval(w.timer);
        w.root.querySelectorAll('img').forEach(im => { im.src = BLANK; });   // 拆下的圖換成空白圖，記憶體才放得掉
        w.root.remove();
        try { _guide()?.kitchen?.(false); } catch (e) {}   // 回櫃檯：第一天導覽接著帶
        if (o && o.again) return;
        try { (win.OS_CAFE_DESK || window.OS_CAFE_DESK)?.labFresh?.(); } catch (e) {}   // 底下的研發頁：試做幾盤、哪張點單送達了，補畫
    }
    //   opts.wish＝從點單按「做這份」進來：上面釘一條他要什麼，照盤子即時打勾
    async function open(stKey, opts) {
        opts = opts || {};
        const C = _C(), B = _B(), A = _A();
        if (!C || !B) { if (A && A.toast) A.toast('書咖還沒準備好，等一下再來', { type: 'info' }); return; }
        close({ again: true });
        const doc = win.document;
        _ensureStyle(doc);
        let kit = await _kit();
        let fund = null;
        try { fund = await C.getFund(); } catch (e) {}
        let free = false;   // 第一道上架前＝瀅瀅請客（_freeNow）
        try { free = await _freeNow(B, kit, false); } catch (e) {}
        try { _guide()?.kitchen?.(true); } catch (e) {}   // 後廚蓋上來：第一天導覽那層先收起來
        let pan = { items: {} };   // 書咖倉庫（後院送來的）
        const loadPan = async () => { try { pan = Object.assign({ items: {} }, await B.get(K_PAN, null) || {}); } catch (e) {} };
        try { if (C.collectFromFarm) await C.collectFromFarm(); } catch (e) {}   // 後院送來、還沒收的先收
        await loadPan();
        const locked = (k) => !!(ST_BY[k] && ST_BY[k].equip && !kit.equip[ST_BY[k].equip]);
        let st0 = stKey && ST_BY[stKey] ? stKey : _lastSt;
        if (locked(st0)) st0 = 'burger';
        const tabHtml = (s) => '<button data-st="' + s.k + '" class="' + (s.k === st0 ? 'on' : '') + (locked(s.k) ? ' ock-locked' : '') + '">' + (locked(s.k) ? '<i class="fa-solid fa-lock"></i> ' : '') + s.name + '</button>';
        const root = doc.createElement('div');
        root.className = 'ock-win';
        root.innerHTML =
            '<div class="ock-shell">' +
              '<div class="ock-top">' +
                '<button class="ock-back"><i class="fa-solid fa-chevron-left"></i> 書咖</button>' +
                '<span class="ock-title">後廚' + (A && A.helpBtn ? A.helpBtn('cafe_kitchen') : '') + '</span>' +
                '<button class="ock-swap" hidden><i class="fa-solid fa-arrow-right-arrow-left"></i><b></b><span>換一種</span></button>' +
                '<span class="ock-st" hidden>' + STATIONS.map(tabHtml).join('') + '</span>' +   // 換檯子的開關：畫面上看不到，入口頁和點單條按它
              '</div>' +
              '<div class="ocw-bar" data-ok="wish" hidden></div>' +
              '<div class="ock-main">' +
                '<div class="ock-stage" data-ok="stage">' +
                  '<div class="ock-oven" data-ok="oven"><img data-ok="ovenImg" alt="" src="' + ART.open + '"><span class="ock-glow" data-ok="glow"></span></div>' +
                  '<div class="ock-dish" data-ok="dish"><canvas data-ok="cv"></canvas><span class="ock-ring" data-ok="ring" hidden></span></div>' +
                  '<div class="ock-hint" data-ok="hint"></div>' +
                  '<div class="ock-dough" data-ok="dough"></div>' +   // 麵包檯：麵團的乾濕、軟硬、膨、揉
                  '<div class="ock-meter" data-ok="meter"><b></b><i data-ok="meterBar"></i></div>' +
                '</div>' +
                '<div class="ock-side">' +   // 料：窄的時候在盤子下面，寬的時候（電腦）搬到右邊一欄
                  '<div class="ock-lay" data-ok="layers" hidden></div>' +   // 蛋糕：表面、兩層內餡
                  '<div class="ock-tools" data-ok="tools" hidden></div>' +   // 手上那樣料的花嘴、粗細、範圍、大小
                  '<div class="ock-forms" data-ok="forms" hidden></div>' +   // 麵包：起始形狀、對稱捏
                  '<div class="ock-src" data-ok="src"></div>' +
                  '<div class="ock-tray" data-ok="tray"></div>' +
                  '<div class="ock-cost" data-ok="cost"></div>' +
                  '<div class="ock-act" data-ok="act"></div>' +
                '</div>' +
              '</div>' +
              '<div class="ock-pick" hidden></div>' +
              '<div class="ock-res" data-ok="res"></div>' +
            '</div>';
        // 跟 SN 白板一樣掛在大廳畫面（.lobby-left）上、蓋住整個場景，右邊讓出大廳那排鈕；沒有大廳才蓋整個視窗
        const host = doc.querySelector('.lobby-left');
        if (!host) root.classList.add('ock-fixed');
        (host || doc.body).appendChild(root);
        const $ = (k) => root.querySelector('[data-ok="' + k + '"]');
        const W0 = { root, eng: null, timer: null };
        _win = W0;
        root.querySelector('.ock-back').addEventListener('click', () => close());
        // ── 入口頁 ── 還沒挑過就還沒有引擎；挑好才開那一檯。做到一半按「換一種」只是把這頁蓋上來，盤子還在
        const pickEl = root.querySelector('.ock-pick'), swapBtn = root.querySelector('.ock-swap');
        const nowSt = () => W0.eng ? W0.eng.st : '';
        const paintNow = () => { const k = nowSt(); swapBtn.querySelector('b').textContent = k ? ST_BY[k].name : ''; swapBtn.hidden = !k || !pickEl.hidden; };
        const showPick = () => {
            root.querySelectorAll('.ock-over > *').forEach(el => { if (el.open) (el.oncancel ? el.oncancel() : el.close()); });   // 漢堡檯清空時會自己叫出備料檯：那一層比入口頁高，先收掉
            const WI = win.OS_CAFE_WISH || window.OS_CAFE_WISH, k0 = nowSt();
            pickEl.innerHTML = '<div class="ock-pick-in"><h3>今天做什麼？</h3>' + DOORS.map(([t, l]) => '<h4>' + t + '</h4><div class="ock-pick-row">' + l.map(([k, s]) =>
                '<button data-go="' + k + '"' + (k === k0 ? ' class="on"' : '') + '>' + (WI && WI.sketch ? WI.sketch(k) : '<i class="fa-solid ' + ST_BY[k].icon + '"></i>') + '<span><b>' + ST_BY[k].name + '</b><small>' +
                (locked(k) ? '<i class="fa-solid fa-lock"></i> 要先買' + EQUIP[ST_BY[k].equip].name : k === k0 ? '做到一半' : s) + '</small></span></button>').join('') + '</div>').join('') + '</div>';
            pickEl.hidden = false; pickEl.scrollTop = 0; paintNow();
            const sh = root.querySelector('.ock-shell'); sh.scrollTop = 0; root.style.setProperty('--ock-top', root.querySelector('.ock-top').offsetHeight + 'px');   // 頂列高度會跟著瀏海變
        };
        const goSt = async (k) => {
            if (locked(k)) { await api.unlock(k); if (!root.isConnected || locked(k)) return; showPick(); }
            const tab = root.querySelector('.ock-st [data-st="' + k + '"]');
            if (!W0.eng) { root.querySelectorAll('.ock-st [data-st]').forEach(x => x.classList.toggle('on', x === tab)); pickEl.hidden = true; startAt(k); }
            else {
                pickEl.hidden = true;
                if (nowSt() !== k) tab.click();
                if (nowSt() !== k) W0.eng.hint('烤箱還在忙，等它好了再換。');   // 正在烤：引擎不給換檯
            }
            paintNow();
        };
        swapBtn.addEventListener('click', showPick);
        pickEl.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) goSt(b.dataset.go); });
        let lastKey = '', lastCost = -1, pinned = opts.wish || null;
        const unpin = () => { pinned = null; $('wish').hidden = true; $('wish').innerHTML = ''; };
        $('wish').addEventListener('click', (e) => {
            if (pinned && e.target.closest('[data-ocw="go"]')) return void goSt(pinned.st);   // 換去別的檯子了：回這張點單的檯子
            if (!e.target.closest('[data-ocw="unpin"]')) return;
            unpin();
        });
        const paintCost = () => {
            if (!W0.eng || !root.isConnected) return;
            const sum = W0.eng.summary(false), key = _hash(sum.key).toString(36), plan = _gardenPlan(sum, pan), cost = Math.max(0, _costOf(sum) - plan.save);
            const go = $('go');
            if (key === lastKey && cost === lastCost && go && go.dataset.painted) return;
            lastKey = key; lastCost = cost;
            if (pinned) { const WI = win.OS_CAFE_WISH || window.OS_CAFE_WISH, wb = $('wish'); if (WI && wb) { wb.innerHTML = WI.barHtml(pinned, facts(sum)); wb.hidden = false; } }
            const tried = !!kit.tried[key], miss = _missing(sum), poor = !tried && !free && fund && fund.coins < cost, short = !tried && plan.short.length;
            const home = Object.keys(plan.use).map(g => FARM_NAME[g] + ' ' + plan.use[g]).join('、');
            $('cost').innerHTML = miss ? '' : tried ? '<i class="fa-solid fa-eye"></i> 這一盤試過了，再按不會扣錢'
                : short ? '<span class="ock-poor">' + _esc(_shortText(plan.short)) + '</span>'
                : free ? '<i class="fa-solid fa-gift"></i> 第一道上架前，這一盤瀅瀅請客，不扣錢'
                : '這一盤料錢 <b>' + cost + '</b> 元' + (fund ? '・帳戶剩 ' + fund.coins + ' 元' : '') + (poor ? '<span class="ock-poor">錢不夠</span>' : '') +
                  (home ? '<span class="ock-home"><i class="fa-solid fa-seedling"></i> 用自家的 ' + _esc(home) + (plan.save ? '（省 ' + plan.save + ' 元）' : '') + '</span>' : '');
            if (go) { go.dataset.painted = '1'; go.classList.toggle('ock-dim', !!miss || !!poor || !!short); }
        };
        const api = {
            locked,
            unlock: async (k) => {
                const S0 = ST_BY[k];
                if (!(await _askBuy(S0.equip))) return;
                kit = await _kit();
                try { fund = await C.getFund(); } catch (e) {}
                const b = root.querySelector('[data-st="' + k + '"]');
                if (b) { b.classList.remove('ock-locked'); b.textContent = S0.name; }
                lastKey = '';
            },
            can: () => {   // 「完成」「送進烤箱」按下去之前：空盤、錢不夠就先講
                if (!W0.eng) return false;
                const sum = W0.eng.summary(false), miss = _missing(sum);
                if (miss) { W0.eng.hint(miss); return false; }
                const key = _hash(sum.key).toString(36), plan = _gardenPlan(sum, pan), cost = Math.max(0, _costOf(sum) - plan.save);
                if (kit.tried[key]) return true;
                if (plan.short.length) { W0.eng.hint(_shortText(plan.short) + '：貼收購單跟宿舍的鄰居收（研發頁「收貨」）'); return false; }
                if (!free && fund && fund.coins < cost) { W0.eng.hint('錢不夠：這一盤料要 ' + cost + ' 元，帳戶剩 ' + fund.coins + ' 元'); return false; }
                return true;
            },
            pantry: () => { const o = {}; for (const g in pan.items) o[g] = pan.items[g].n || 0; return o; },
            built: () => { lastKey = ''; _lastSt = W0.eng ? W0.eng.st : _lastSt; paintNow(); },
            done: () => { if (root.isConnected) onDone(); },
        };
        const onDone = async () => {
            const eng = W0.eng, sum = eng.summary(true), go = $('go');
            const miss = _missing(sum);
            if (miss) { eng.hint(miss); return; }
            if (go) go.disabled = true;
            const r = await _tryOne(sum);
            if (!root.isConnected) return;
            if (!r.ok) { eng.hint(r.why); if (go) go.disabled = false; return; }
            if (!r.again) { kit.tried[r.key] = r.v.tier; try { fund = await C.getFund(); } catch (e) {} B.refreshStats && B.refreshStats(); if (r.home && Object.keys(r.home).length) { await loadPan(); eng.tray(); } }
            lastKey = '';
            const reel = rec.final();   // 這一盤的做菜縮時（上架才存）
            const photo = _photo(eng.snapCanvas());
            await showResult(sum, r, photo, reel);
            if (go) go.disabled = false;
        };
        const showResult = async (sum, r, photo, reel) => {
            const T = B.tierText || {}, v = r.v, ok = v.tier === 'S' || v.tier === 'A';
            const menu = await C.getMenu();
            const onMenu = menu.some(m => m.key === r.key);
            const tt = T[v.tier] || { label: v.tier, cls: 'a' };
            const baked = W0.eng.baked;
            const res = $('res');
            res.innerHTML =
                '<div class="ock-card">' +
                  '<div class="ock-card-head"><span class="oc-badge ' + tt.cls + '">' + _esc(tt.label) + '</span>' +
                    '<span class="ock-card-cost">' + (r.again ? '試過了，這次沒扣錢' : r.free ? '瀅瀅請客，這次沒扣錢' : '花了 ' + r.cost + ' 元') +
                      (r.home && Object.keys(r.home).length ? '<br><i class="fa-solid fa-seedling"></i> 用了自家的 ' + Object.keys(r.home).map(g => FARM_NAME[g] + ' ' + r.home[g]).join('、') : '') + '</span></div>' +
                  (photo ? '<img class="ock-photo" alt="" src="' + photo + '">' : '') +
                  v.lines.map(l => '<div class="ock-line' + (l.good ? ' good' : '') + '"><b>' + l.judge + '</b><span>' + _esc(l.t) + '</span></div>').join('') +
                  '<div class="ock-ai"></div>' +
                  '<div class="ock-wishres"></div>' +   // 符合這週哪個願望＝「端給他」
                  (onMenu ? '<div class="ock-note">這一盤已經在菜單上了。</div>'
                      : ok ? '<div class="ock-name"><input class="ock-name-in" maxlength="12" value="' + _esc(_autoName(sum)) + '"><button class="ock-shelf"><i class="fa-solid fa-arrow-up-from-bracket"></i> 上架</button></div>'
                          : '<div class="ock-note">「' + _esc(tt.label) + '」上不了菜單，要「優良」以上才能上架。' + (r.again ? '' : '這一盤當員工餐了。') + (baked ? '再做一個試試。' : '看上面試吃員說哪裡不好，按「繼續改」改一層再試。') + '</div>') +   // 小斐 CAFE-A-001 Q1：只寫當員工餐、沒說為什麼不能上架
                  '<button class="ock-askai"><i class="fa-solid fa-comment-dots"></i> 請熟客試吃</button>' +
                  '<div class="ock-card-act">' + (baked ? '' : '<button class="ock-ghost" data-r="keep">繼續改</button>') + '<button data-r="again">再做一個</button></div>' +
                  '<div class="ock-card-act ock-card-out"><button class="ock-ghost" data-r="swap">換一種來做</button><button class="ock-ghost" data-r="home">回書咖</button></div>' +
                '</div>';
            res.classList.add('on');
            res.scrollTop = 0;
            const WI = win.OS_CAFE_WISH || window.OS_CAFE_WISH;
            if (WI && WI.resultInto) WI.resultInto(res.querySelector('.ock-wishres'), facts(sum), v.tier, photo, (w) => { if (pinned && pinned.id === w.id) unpin(); }).catch(e => console.warn('[CafeKitchen] 願望沒對成', e));
            let ai = null, typed = false;
            res.querySelector('.ock-name-in')?.addEventListener('input', () => { typed = true; });
            res.querySelector('.ock-askai').addEventListener('click', async (e) => {
                const btn = e.currentTarget;
                btn.disabled = true;
                btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 熟客在吃…';
                ai = await _askRegular(sum, v);
                if (!root.isConnected) return;
                btn.remove();
                const slot = res.querySelector('.ock-ai');
                if (!slot) return;
                if (!ai) { slot.innerHTML = '<div class="ock-why">熟客這次沒空，等一下再請。</div>'; return; }
                slot.innerHTML = '<div class="ock-line ai"><b>' + _esc(ai.who) + '</b><span>「' + _esc(ai.review) + '」</span></div>';
                const inp = res.querySelector('.ock-name-in');
                if (inp && ai.name && !typed) inp.value = ai.name;
            });
            res.querySelector('.ock-shelf')?.addEventListener('click', async (e) => {
                const btn = e.currentTarget;
                btn.disabled = true;
                const name = (res.querySelector('.ock-name-in')?.value || '').trim();
                let rp = null;
                try { rp = _rpPack(reel); } catch (er) { console.warn('[CafeKitchen] 做菜縮時沒存成', er); }
                const sr = await _shelve(sum, v, r.key, name, ai ? ai.review : '', photo, rp);
                const box = btn.closest('.ock-name');
                if (!sr.ok) { btn.disabled = false; box.insertAdjacentHTML('afterend', '<div class="ock-why">' + _esc(sr.why) + '</div>'); return; }
                const B = _B(); B && B.refresh && B.refresh();   // 存照片和縮時要一下子：還沒存完就先翻回菜單的，存好補畫一次
                if (free) { free = false; lastKey = ''; kit = await _kit(); }   // 第一道上架了：之後試做照價
                box.outerHTML = '<div class="ock-note"><i class="fa-solid fa-utensils"></i>「' + _esc(name || _autoName(sum)) + '」上架了！備了料就能開賣。</div>';
                const act = res.querySelector('.ock-card-act');   // 上架了：下一步是備料，「繼續改」換掉
                if (act) act.innerHTML = '<button class="ock-ghost" data-r="again">再做一個</button><button data-r="menu">去菜單備料</button>';
            });
            const outBtn = (e) => {
                const b = e.target.closest('[data-r]');
                if (!b) return;
                if (b.dataset.r === 'home') return void close();
                if (b.dataset.r === 'menu') { close(); try { doc.querySelector('.oc-tab[data-tab="menu"]')?.click(); } catch (er) {} return; }
                res.classList.remove('on');
                res.querySelectorAll('img').forEach(im => { im.src = BLANK; });
                res.innerHTML = '';
                if (b.dataset.r !== 'keep') W0.eng.reset();   // 換一種：這一盤已經做完了，從空盤開始
                if (b.dataset.r === 'swap') showPick();
            };
            res.querySelectorAll('.ock-card-act').forEach(el => el.addEventListener('click', outBtn));
        };
        let rec = null;
        const startAt = (k) => {
            W0.eng = _engine(root, { st: k, bg: ART.bg, oven: ART }, api);
            rec = _recorder(root, () => W0.eng);
            rec.start();
            W0.rec = rec;
            _lastSt = k;
            paintNow();
        };
        if (stKey && ST_BY[stKey]) startAt(st0); else showPick();
        W0.timer = win.setInterval(() => { if (!root.isConnected) { win.clearInterval(W0.timer); return; } paintCost(); }, 450);
        paintCost();
    }

    // ================================================================
    // 🖼 書咖「研發」頁：後廚門口
    // ================================================================
    function _registerHelp() {
        const A = _A();
        if (!A || !A.registerHelp || _registerHelp.done) return;
        _registerHelp.done = true;
        A.registerHelp({ cafe_kitchen: { title: '後廚', body:
            '研發頁的「願望」：故事裡來書咖的客人每週一各留一張點單（每週用一次額度，對應設置裡「書咖」那一列）。按「做這份」直接到那一檯，上面會釘著他要什麼，放對的會打勾；試吃結果符合時按「端給他」，換他一句話和 PT，整週都送達再多給一些。\n' +
            '進來先挑今天做什麼：熱食、飲料、烘焙，共十種；做到一半想換，按上面的「換一種」。再從下面點一樣材料，到盤子上點、拖或按住來擺放。\n' +
            '「備料檯」有烤架、炸鍋、炒鍋。點一樣料就下鍋：指針走到綠色那段再翻面、起鍋；炒的要在鍋裡來回拖。做好的收進「已備好」，漢堡、鐵板餐、便當、拉麵都拿得到，去別檯再回來也還在。白飯下鍋後可以加培根、蛋和後院的菜一起炒。\n' +
            '拉麵：選湯底、選麵條、下鍋煮，喜歡哪種口感就在那時候往上拖麵籃；瀝乾後舀湯，再擺料、撒蔥花。\n' +
            '料盤最上面那排可以切換到別的檯的材料。什麼材料都能拿到任何一個檯子上，儘管試試。\n' +
            '料盤上面那一列調的是下一筆：奶油的花嘴（點花、花邊、細線）、醬料的粗細、撒料的範圍和疏密、一份配料的大小。已經放好的不會跟著變，拿著同一樣配料可以拖動放好的。撒一把算一步，按「上一步」整把退掉。\n' +
            '蛋糕的「內餡」可以夾兩層，任何一檯的料都能夾；點「蛋糕表面」就回到上面繼續裝飾。\n' +
            '按「完成」就是試做一份：材料費從書咖帳戶扣除，不扣體力，也不用等待。同一盤已經試過，再按一次不會重複扣錢。\n' +
            '三位試吃員會依固定規則各說一句：味道、口感、賣相。同一盤的結果永遠相同。\n' +
            '評為「靈感之作」或「優良」的可以上架。做好的那一盤會成為菜單上的照片，名字可以自己改。上架後請到菜單頁備料，每一批都按這一盤的材料費計算。\n' +
            '「請熟客試吃」會用到一次額度（對應設置裡「書咖」那一列），請來一位口味最相近的常客寫感想、取名字。這不會改變等級，不按也能上架。\n' +
            '做披薩要先買烤箱：點披薩那一檯時會問你要不要買。漢堡也能用同一台烤箱「烤一下」：疊好的那幾層會一起烤，麵包變金黃、起司片融化往下垂；烤兩次就會焦。之後再疊上去的是新鮮的。\n' +
            '進烤箱後，材料會各自變化：起司融成一灘、奶油和冰淇淋化掉、冰塊變成水、可可粉糊開、葉子變軟、肉和飯上色。\n' +
            '麵包也是用同一台烤箱。先選麵粉，再點水、牛奶、蛋、奶油、糖、酵母，每點一下加一匙。用「揉」在麵團上來回推，並從左下角查看乾濕、軟硬、有沒有膨脹、有沒有揉夠。拿著餡時，麵團會攤開，點一下放一匙；先選圓形、小花、愛心或貓耳，再用「捏」拉長或壓凹，旁邊那顆可以換成左右對稱或只捏一邊；用「刀片」劃上割紋；也可以刷蛋液、撒芝麻或燕麥。送進烤箱後看它膨脹、上色，指針走到綠色那段再拿出來。出爐後可以撒糖粉，或切開看裡面。後院送來的銀穗麥可當作麵粉。\n' +
            '餅乾也要烤箱。先拼形狀：從小雞、小熊、貓咪這些底模開始，加翅膀、耳朵、尾巴，拖著擺、拉斜箭頭縮放旋轉，或自己畫一圈。按「壓好，畫糖霜」之後用三十二種顏色畫，也能自己調色；「撒料」可以放別的檯的料。畫好放上烤盤，最多八片，點烤盤上的餅乾可以拿回來再改，進了烤箱就不能改了。烤到綠色那段拿出來剛好。\n' +
            '做菜有聲音，右上角的喇叭可以關掉。' },
            cafe_pantry: { title: '倉庫', body: '後院送來的收成、雞蛋、牛奶、蜂蜜放在這裡，後廚做菜會先用倉庫裡的。\n東西來自宿舍的鄰居：到旁邊的「收貨」貼收購單，或收下他們開來的進貨單。' }
        });
    }
    async function render(body) {
        const C = _C(), B = _B(), A = _A();
        if (!C || !B) { body.innerHTML = '<div class="oc-empty">後廚還沒準備好，等一下再來看。</div>'; return; }
        _ensureStyle(win.document);
        _registerHelp();
        let old = null;
        try { old = B.finishRd ? await B.finishRd() : null; } catch (e) {}
        const kit = await _kit();
        const D = win.OS_CAFE_DESK || window.OS_CAFE_DESK;
        if (!D || !D.lab) { body.innerHTML = '<div class="oc-empty">研發頁還沒準備好，等一下再來看。</div>'; return; }
        // 畫面在 os_cafe_desk.js 的 lab：這裡只把後廚的資料和動作交過去
        D.lab(body, { kit, getKit: _kit, bg: ART.bg, equip: EQUIP, stations: STATIONS, names: FARM_NAME, open, buy: _askBuy,
            old: old && ((el) => { el.innerHTML = '<div class="oc-slot-label">改版前調配的那杯好了</div><div></div>'; B.labResult(el.lastChild, old.key, old.tier, old.b, old.f, old.t); }),
            help: (k) => (A && A.helpBtn ? A.helpBtn(k) : ''),
            pantry: async () => { try { if (C.collectFromFarm) await C.collectFromFarm(); return C.getPantry ? await C.getPantry() : {}; } catch (e) { return {}; } } });
    }

    // ── 菜單上的小圖：後廚做的那一盤照片（存在 dimg_<菜單id>，第一次要用才讀）；改版前的研發台做的沒有照片，給一個圖示 ──
    const _imgCache = new Map(), _imgWant = new Set();
    let _imgTimer = null;
    function _loadImgs() {
        _imgTimer = null;
        const B = _B(), keys = Array.from(_imgWant);
        _imgWant.clear();
        if (!B) return;
        keys.forEach(async (k) => {
            let v = '';
            try { v = await B.get(k, ''); } catch (e) {}
            _imgCache.set(k, v || '');
            if (!v) return;
            win.document.querySelectorAll('img[data-ock-img="' + k + '"]').forEach(im => { im.src = v; });
        });
    }
    function thumb(dish) {
        _ensureStyle(win.document);
        if (dish && dish.img) {
            const k = String(dish.img), v = _imgCache.get(k);
            if (v === undefined && !_imgWant.has(k)) { _imgWant.add(k); if (!_imgTimer) _imgTimer = setTimeout(_loadImgs, 0); }
            return '<img class="ock-thumb" data-ock-img="' + _esc(k) + '" alt="" src="' + (v || BLANK) + '">';
        }
        const icon = { cup: 'fa-mug-hot', coffee: 'fa-mug-hot', burger: 'fa-burger', cake: 'fa-cake-candles', bento: 'fa-bowl-rice', pizza: 'fa-pizza-slice', bread: 'fa-bread-slice', cookie: 'fa-cookie', iron: 'fa-utensils', ramen: 'fa-bowl-food' }[dish && (dish.st || dish.base)] || 'fa-utensils';
        return '<span class="ock-thumb ock-thumb-icon"><i class="fa-solid ' + icon + '"></i></span>';
    }
    async function dishImg(menuId) {   // 端盤子、別的地方要用這道菜的照片
        const k = 'dimg_' + menuId;
        if (_imgCache.has(k)) return _imgCache.get(k) || null;
        const B = _B();
        let v = '';
        try { v = B ? await B.get(k, '') : ''; } catch (e) {}
        _imgCache.set(k, v || '');
        return v || null;
    }
    // 🎞 店員備餐要播的：照成交紀錄上的菜名找菜單那道 → { id, name, frames:[dataURL], photo }；
    //   菜單上沒有（舊單、宿舍的訂單、改過名）回 null，那邊照舊只有進度條。frames 空＝改版前上架的，只有成品照
    const _rpCache = new Map();
    async function replayOf(item) {
        const B = _B();
        if (!B || !item) return null;
        let menu = [];
        try { menu = await B.get('menu', []); } catch (e) {}
        const m = (menu || []).find(x => x && x.name === String(item));
        if (!m) return null;
        if (_rpCache.has(m.id)) return _rpCache.get(m.id);
        let rp = null;
        try { rp = m.dish && m.dish.rp ? await B.get(m.dish.rp, null) : null; } catch (e) {}
        const photo = m.dish && m.dish.img ? await dishImg(m.id) : null;
        const out = { id: m.id, name: m.name, frames: rp && Array.isArray(rp.f) ? rp.f.slice(0, 60) : [], photo: photo || null };
        _rpCache.set(m.id, out);
        return out;
    }
    function tags() { return Array.from(new Set(Object.keys(TASTE).map(id => TASTE[id][0]).filter(Boolean))); }
    // 🎯 願望清單（os_cafe_wish.js）用：有哪些檯子、料叫什麼（同一個短名＝同一種東西，草莓餡、草莓抹面都算草莓）；這一盤用了什麼、主味是什麼
    const RAMEN_ONLY = new Set(['tonkotsu', 'misoR', 'shoyu', 'paitan', 'spicyR', 'tomatoR', 'thinR', 'waveR', 'wideR', 'chashu', 'ajitama', 'nori', 'naruto', 'scallion', 'sproutsR', 'menma', 'oilR', 'sesameR', 'noodles', 'blackpep', 'shroom', 'pepN', 'mushN']);   // 只有那一檯拿得到的料
    function catalog() {
        const names = Array.from(new Set(Object.keys(TASTE).filter(id => !RAMEN_ONLY.has(id)).map(id => TASTE[id][2]).filter(Boolean)));
        const tagOf = {};   // 料名 → 它的味道（同名不同料味道不同時，記第一個）
        Object.keys(TASTE).forEach(id => { const n = TASTE[id][2], t = TASTE[id][0]; if (n && t && !tagOf[n]) tagOf[n] = t; });
        return { stations: STATIONS.map(s => ({ k: s.k, name: s.name, oven: !!s.equip })), names, tags: tags(), tagOf, farm: Object.keys(FARM_NAME).filter(id => !KG[id]).map(id => FARM_NAME[id]) };   // 只有後院作物（牛奶、雞蛋、蜂蜜廚房買得到）
    }
    // 同一樣東西在不同料盤叫法不同：飲料、後院那瓶短名是「奶」，麵包加料那匙是「牛奶」，打奶泡、倒奶泡也是牛奶做的。
    //   願望寫「有牛奶」時哪一種都算（以前只認麵包加料那匙，飲料檯倒了牛奶也過不了）
    const ALIAS = [['奶', '牛奶', '奶泡', '拿鐵']];
    function facts(sum) {
        const ids = Object.keys(sum.por || {}).filter(id => sum.por[id] > 0 && TASTE[id]);
        const names = Array.from(new Set(ids.map(id => TASTE[id][2]).concat(ids.map(id => SAY[id])).filter(Boolean)));
        ALIAS.forEach(g => { if (g.some(n => names.includes(n))) ['奶', '牛奶'].forEach(n => { if (!names.includes(n)) names.push(n); }); });
        return { st: sum.st, names, top: _tagsOf(sum), all: Array.from(new Set(ids.map(id => TASTE[id][0]).filter(Boolean))), dish: _autoName(sum) };
    }

    // ================================================================
    // 🎨 樣式（後廚窗口照小樣 v2；研發頁門口卡、菜單小圖）
    // ================================================================
    function _ensureStyle(doc) {
        if (!doc || doc.getElementById('os-cafe-kitchen-style')) return;
        const st = doc.createElement('style');
        st.id = 'os-cafe-kitchen-style';
        st.textContent =
            /* 窗口：跟 SN 白板一樣掛在大廳畫面上（右邊讓出 78px 給大廳那排鈕），浮在 NPC 泡泡上面、💬 浮鈕下面；手機整個蓋滿 */
            '.ock-win{--ink:#4b3424;--soft:#8a6a4a;--cream:#fbf4ea;--line:#d8c3a1;--btn:#7a4f2d;position:absolute;inset:12px 78px 12px 12px;z-index:3450;display:flex;overflow:hidden;border-radius:18px;background:var(--cream);box-shadow:0 18px 40px rgba(40,25,15,.38);container:ock / inline-size;font-family:"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif;color:var(--ink);}' +
            '.ock-win.ock-fixed{position:fixed;inset:0;border-radius:0;}' +
            '@media (max-width:760px){.ock-win{inset:var(--lb-m-top,0px) 0 0 0;border-radius:0;z-index:3600;}}'   /* 手機「只有立繪」大廳的頂部狀態列是疊在上面的（--lb-m-top＝52px），後廚從它底下開始，不然「‹ 書咖」被蓋住點不到（小斐 VER-1122 #7） */ +
            '.ock-win *{box-sizing:border-box;}.ock-win button{font-family:inherit;cursor:pointer;}' +
            '.ock-shell{position:relative;flex:1;min-width:0;display:flex;flex-direction:column;overflow-x:hidden;overflow-y:auto;background:var(--cream);padding-bottom:env(safe-area-inset-bottom);}' +
            '.ock-main{flex:1 0 auto;display:flex;flex-direction:column;min-height:0;}' +
            '.ock-side{flex:none;display:flex;flex-direction:column;min-width:0;background:#fffaf2;border-top:1px solid var(--line);}' +
            '.ock-top{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#fffaf2;border-bottom:1px solid var(--line);flex:none;}' +
            '.ock-fixed .ock-top{padding-top:max(10px,env(safe-area-inset-top));}' +   // 只有沒大廳、蓋整個視窗時才會碰到 iPhone 的瀏海
            '.ock-back{border:1px solid var(--line);background:#fff;border-radius:10px;padding:6px 10px;color:var(--ink);font-size:13px;flex:none;}' +
            '.ock-title{display:flex;align-items:center;gap:4px;font-weight:800;font-size:15px;flex:none;}' +
            '.ock-st[hidden]{display:none;}.ock-swap{display:flex;align-items:center;gap:6px;border:1px solid var(--line);background:#fff;border-radius:10px;padding:6px 12px;font-size:13px;color:var(--ink);flex:none;}.ock-swap[hidden]{display:none;}.ock-swap b{font-weight:800;}.ock-swap span{color:#8a6a4f;}.ock-swap i{color:#b77b42;font-size:11px;}' +
            /* 入口頁：蓋住檯子那一整塊，頂列留著 */
            '.ock-main{position:relative;}.ock-pick{position:absolute;left:0;right:0;bottom:0;top:var(--ock-top,54px);z-index:4;background:#fffaf2;overflow-y:auto;scrollbar-width:none;color:var(--ink);}.ock-pick[hidden]{display:none;}.ock-pick::-webkit-scrollbar{display:none;}' +
            '.ock-pick-in{max-width:1080px;margin:0 auto;padding:22px 26px;}.ock-pick h3{margin:0 0 14px;font:700 24px/1.3 "Noto Serif TC",serif;}.ock-pick h4{margin:16px 0 10px;padding-bottom:6px;border-bottom:1px solid var(--line);font:700 15px/1.3 "Noto Serif TC",serif;color:#8a5a30;}' +
            '.ock-pick-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px 18px;}.ock-pick button{display:flex;align-items:center;gap:12px;min-width:0;padding:10px 14px;border:1px solid var(--line);border-radius:14px;background:#fff;color:var(--ink);text-align:left;cursor:pointer;transition:border-color .15s,background .15s;}.ock-pick button:hover,.ock-pick button.on{border-color:#b77b42;background:#fff4e2;}.ock-pick button:active{scale:.98;}' +
            '.ock-pick svg{width:76px;height:64px;flex:none;}.ock-pick span{min-width:0;}.ock-pick b{display:block;font-size:16px;font-weight:800;}.ock-pick small{display:block;margin-top:2px;font-size:12px;line-height:1.35;color:#8a6a4f;}' +
            '@container ock (max-width:719.9px){.ock-pick-in{padding:14px;}.ock-pick h3{font-size:19px;margin-bottom:4px;}.ock-pick h4{margin:10px 0 8px;font-size:14px;}.ock-pick-row{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 10px;}.ock-pick button{padding:7px 9px;gap:8px;min-height:60px;}.ock-pick svg{width:52px;height:44px;}.ock-pick b{font-size:14.5px;}.ock-pick small{font-size:11px;}}' +
            '.ock-card-out{margin-top:8px!important;}' +
            '.ock-st{display:flex;gap:6px;flex:1;min-width:0;overflow-x:auto;scrollbar-width:none;}.ock-st::-webkit-scrollbar{display:none;}' +
            '.ock-st button{border:1px solid var(--line);background:#fff;border-radius:999px;padding:6px 10px;white-space:nowrap;font-size:12px;color:var(--ink);}' +
            '.ock-st button.on{background:#f2dfc6;border-color:#b77b42;font-weight:700;}.ock-st button.ock-locked{color:#a99278;}' +
            /* 基準高度要給數字：寫 auto 的話，矮螢幕（高度壓到下限時）盤子的 cqh 會算成 0，整盤不見 */
            '.ock-stage{position:relative;flex:1 1 230px;min-height:230px;container-type:size;overflow:hidden;background:linear-gradient(#f4efe6 0 46%,#e9e2d6 46% 52%,#cfd5da 52%,#b8c0c7 64%,#a9b1b8 100%);background-size:cover;background-position:center 70%;}' +
            '.ock-stage.has-bg{background-image:url("' + ART.bg + '");}' +
            '.ock-dish{position:absolute;left:50%;bottom:3%;width:min(94%,420px);width:min(94cqw,118cqh,760px);transform:translateX(-50%);touch-action:none;user-select:none;-webkit-user-select:none;transition:transform .6s ease-in,opacity .6s ease-in;}' +
            '.ock-dish.in-oven{transform:translateX(-50%) translate(30%,-24%) scale(.3);opacity:0;}' +
            '.ock-dish canvas{width:100%;display:block;}' +
            '.ock-oven{position:absolute;right:3%;bottom:30%;width:34%;width:min(34cqw,46cqh);opacity:0;transform:translateX(30px);transition:.35s;pointer-events:none;}.ock-oven.on{opacity:1;transform:none;}.ock-oven img{width:100%;display:block;}' +
            '.ock-glow{position:absolute;left:36%;top:44%;width:28%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle,rgba(255,170,60,.95),rgba(255,120,40,.5) 55%,transparent 72%);opacity:0;transition:opacity .4s;}' +
            '.ock-glow.on{opacity:1;animation:ockFlick 1.2s ease-in-out infinite;}@keyframes ockFlick{50%{opacity:.75;}}' +
            '.ock-hint{position:absolute;left:10px;top:10px;right:10px;font-size:12px;color:#fff;background:rgba(60,40,25,.55);padding:6px 10px;border-radius:10px;pointer-events:none;}' +
            /* 手上那樣料的工具（花嘴、粗細、撒料、大小）、蛋糕的三層、麵包的形狀：都在料盤上面，窄的時候夾在盤子和料盤中間 */
            '.ock-lay,.ock-tools,.ock-forms{flex:none;display:grid;gap:6px;padding:8px 12px;border-bottom:1px solid var(--line);}.ock-lay[hidden],.ock-tools[hidden],.ock-forms[hidden],.ock-ring[hidden]{display:none;}' +
            '.ock-lay button,.ock-tools button,.ock-forms button{min-width:0;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);font-size:12px;white-space:nowrap;}' +
            '.ock-lay button[aria-pressed="true"],.ock-tools button[aria-pressed="true"],.ock-forms button[aria-pressed="true"]{background:var(--btn);border-color:#6d4425;color:#fff8ed;font-weight:700;}' +
            '.ock-lay button:disabled,.ock-forms button:disabled{opacity:.5;cursor:default;}' +
            '.ock-lay{grid-template-columns:repeat(3,minmax(0,1fr));background:#f3e6d0;}.ock-lay button{padding:4px 2px;}.ock-lay small,.ock-lay b{display:block;line-height:1.4;overflow:hidden;text-overflow:ellipsis;}.ock-lay small{font-size:10.5px;opacity:.85;}.ock-lay b{font-size:13px;}.ock-lay b i{font-size:10px;}' +
            '.ock-lay-now{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--soft);}.ock-lay .ock-lay-now button{padding:5px 12px;}' +
            '.ock-noz{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;}.ock-noz button{display:flex;align-items:center;justify-content:center;gap:5px;padding:7px 0;font-size:13px;}.ock-noz svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;}' +
            '.ock-tl{display:grid;grid-template-columns:minmax(52px,auto) minmax(0,1fr) 70px 46px;align-items:center;gap:8px;font-size:12px;color:var(--soft);}.ock-tl label{font-weight:700;color:var(--ink);text-align:center;line-height:1.35;}.ock-tl output{display:block;font-weight:400;font-size:11.5px;color:var(--soft);font-variant-numeric:tabular-nums;white-space:nowrap;}' +
            '.ock-tl input{width:100%;min-width:0;height:32px;margin:0;accent-color:var(--btn);cursor:pointer;touch-action:none;}.ock-tl canvas{display:block;width:70px;height:auto;border-radius:8px;background:#f1e0c6;}.ock-tl button{padding:7px 0;}' +
            '.ock-den{display:grid;grid-template-columns:52px repeat(3,minmax(0,1fr));align-items:center;gap:6px;}.ock-den b{font-size:12px;text-align:center;}.ock-den button{padding:6px 0;}' +
            '.ock-forms{grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;background:#f3e6d0;}.ock-forms button{display:grid;justify-items:center;align-content:center;gap:1px;padding:3px 0;font-weight:700;}.ock-forms svg{width:26px;height:24px;fill:#e4a353;stroke:#8b491c;stroke-width:1.5;stroke-linejoin:round;}.ock-forms .hi{stroke:#fff6cc;stroke-width:2.5;stroke-linecap:round;}.ock-forms i{height:24px;line-height:24px;font-size:16px;}' +
            '.ock-ring{position:absolute;transform:translate(-50%,-50%);border:1.5px dashed #844822;outline:1px solid rgba(255,247,223,.67);border-radius:50%;background:rgba(255,237,195,.08);pointer-events:none;}' +
            '.ock-src{display:flex;gap:6px;padding:8px 12px 0;overflow-x:auto;scrollbar-width:none;flex:none;}.ock-src::-webkit-scrollbar{display:none;}' +
            '.ock-src button{flex:none;border:1px solid var(--line);background:#fff;border-radius:999px;padding:4px 10px;font-size:11px;color:var(--soft);white-space:nowrap;}' +
            '.ock-src button.on{background:#7a4f2d;border-color:#6d4425;color:#fff8ed;font-weight:700;}' +
            '.ock-tray{display:flex;gap:8px;padding:10px 12px;overflow-x:auto;scrollbar-width:thin;flex:none;}' +
            '.ock-ing{flex:none;width:66px;border:1px solid var(--line);background:#fff;border-radius:14px;padding:5px 4px;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:11px;color:var(--ink);}' +
            '.ock-ing-group{flex:none;align-self:center;font-size:11px;font-weight:700;color:var(--soft);padding:0 2px;}' +
            '.ock-ing.on{background:#f2dfc6;border-color:#b77b42;font-weight:700;box-shadow:0 0 0 2px rgba(183,123,66,.2);}.ock-ing canvas{width:40px;height:40px;display:block;}' +
            '.ock-cost{min-height:18px;padding:0 14px;font-size:11.5px;color:var(--soft);flex:none;}.ock-cost b{color:var(--ink);}' +
            '.ock-poor{margin-left:6px;color:#b65050;font-weight:700;}' +
            '.ock-home{display:block;color:#3f7448;}.ock-home i{margin-right:3px;}' +
            '.ock-ing{position:relative;}.ock-ing-n{position:absolute;top:3px;right:4px;font-style:normal;font-size:10px;font-weight:700;line-height:15px;min-width:15px;padding:0 4px;border-radius:8px;background:#4e8155;color:#fff;}' +
            '.ock-ing-n.none{background:#cdbfae;}.ock-ing-n.home{right:3px;font-size:9px;}.ock-ing.ock-empty canvas{opacity:.4;}.ock-ing.ock-empty{color:#a99278;}' +
            '.ock-act{display:flex;gap:8px;padding:8px 12px 16px;flex:none;}' +
            '.ock-dough{position:absolute;left:10px;bottom:10px;z-index:2;display:none;flex-direction:column;gap:3px;padding:6px 8px;border-radius:10px;background:rgba(255,250,242,.88);border:1px solid var(--line);font-size:10px;color:var(--soft);pointer-events:none;}.ock-dough.on{display:flex;}' +
            '.ock-dg{display:grid;grid-template-columns:22px 64px 14px;align-items:center;gap:5px;}.ock-dg i{position:relative;height:5px;border-radius:3px;background:#efe4d3;}' +
            '.ock-dg u{position:absolute;top:0;bottom:0;border-radius:3px;background:#c4e2ad;text-decoration:none;}.ock-dg b{position:absolute;top:-3px;width:5px;height:11px;margin-left:-2.5px;border-radius:3px;background:#7a4f2d;transition:left .2s;}' +
            /* 寬的時候（電腦）：盤子吃滿左邊，料盤搬到右邊一欄、一格一格排、自己捲 */
            '@container ock (min-width:720px){' +
              '.ock-shell{overflow:hidden;}.ock-main{flex:1 1 0;flex-direction:row;}.ock-stage{flex:1 1 auto;min-height:0;}' +
              '.ock-side{width:312px;border-top:0;border-left:1px solid var(--line);min-height:0;}' +
              '.ock-src{flex-wrap:wrap;overflow:visible;padding:12px 12px 2px;}' +
              '.ock-tray{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));align-content:start;overflow-x:hidden;overflow-y:auto;}' +
              '.ock-ing{width:auto;}.ock-ing-group{grid-column:1/-1;padding:4px 2px 0;}.ock-cost{padding:8px 14px 0;}' +
              '.ock-act{flex-wrap:wrap;}.ock-act button.ock-ghost{flex:1 1 0;white-space:nowrap;}.ock-act button[data-ok="go"],.ock-act button[data-ok="out"]{flex:1 1 100%;order:9;}.ock-hint{right:auto;max-width:min(560px,calc(100% - 20px));}' +
            '}' +
            '.ock-act button{flex:1;border-radius:12px;padding:11px 0;font-weight:800;font-size:13px;border:1px solid #6d4425;background:var(--btn);color:#fff8ed;}' +
            '.ock-act button.ock-ghost{background:#fff;color:var(--ink);border-color:var(--line);flex:.6;}.ock-act button.on{background:#f2dfc6;border-color:#b77b42;}' +
            '.ock-act button.ock-dim{opacity:.55;}.ock-act button:disabled{opacity:.5;cursor:default;}' +
            '.ock-meter{position:absolute;left:8%;right:8%;bottom:10px;height:16px;border-radius:999px;background:rgba(255,255,255,.7);border:1px solid #b9a07c;overflow:hidden;display:none;}.ock-meter.on{display:block;}' +
            '.ock-meter b{position:absolute;top:0;bottom:0;left:55%;width:20%;background:rgba(120,190,110,.45);}' +
            '.ock-meter i{position:absolute;top:0;bottom:0;left:0;width:0;background:linear-gradient(90deg,#f6d27a,#e08a3c,#7a3a1a);}' +
            '.ock-res{position:absolute;inset:0;z-index:5;background:rgba(43,35,32,.55);display:none;justify-content:center;align-items:flex-start;padding:16px;overflow-y:auto;}.ock-res.on{display:flex;}' +
            '.ock-card{background:#fffaf2;border:1px solid #b77b42;border-radius:16px;padding:14px;width:100%;max-width:340px;margin:auto 0;box-shadow:0 8px 22px rgba(0,0,0,.25);animation:ockPop .35s cubic-bezier(.3,1.6,.5,1);}' +
            '@keyframes ockPop{from{transform:scale(.7);opacity:0;}}' +
            '.ock-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;}.ock-card-head .oc-badge{font-size:12px;padding:3px 9px;}' +
            '.ock-card-cost{font-size:11px;color:var(--soft);}' +
            '.ock-photo{display:block;width:100%;max-height:220px;object-fit:contain;margin:0 auto 10px;background:radial-gradient(ellipse at 50% 60%,#fff 0,#f4ead9 75%);border:1px solid var(--line);border-radius:12px;padding:6px;}' +
            '.ock-line{display:flex;gap:8px;align-items:flex-start;font-size:12.5px;line-height:1.5;padding:6px 0;border-top:1px dashed #e4d3b6;}' +
            '.ock-line b{flex:none;font-size:11px;padding:1px 7px;border-radius:7px;background:#f3e3cc;color:#7a5230;margin-top:1px;}' +
            '.ock-line.good b{background:#dcefd9;color:#3f7448;}.ock-line.ai b{background:#efe2f4;color:#6d4a7c;}' +
            '.ock-name{display:flex;gap:6px;margin-top:10px;}.ock-name-in{flex:1;min-width:0;border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:13px;color:var(--ink);background:#fff;}' +
            '.ock-shelf{flex:none;border-radius:10px;padding:0 12px;font-weight:800;font-size:12.5px;border:1px solid #6d4425;background:var(--btn);color:#fff8ed;}' +
            '.ock-note{margin-top:10px;font-size:12px;color:var(--soft);}.ock-note i{margin-right:4px;}.ock-why{margin-top:8px;font-size:12px;color:#b65050;}' +
            '.ock-askai{display:block;width:100%;margin-top:10px;border-radius:10px;padding:8px 0;font-size:12px;border:1px dashed #b99a74;background:transparent;color:#7a5230;}' +
            '.ock-card-act{display:flex;gap:8px;margin-top:10px;}.ock-card-act button{flex:1;border-radius:12px;padding:10px 0;font-weight:800;font-size:13px;border:1px solid #6d4425;background:var(--btn);color:#fff8ed;}' +
            '.ock-card-act button.ock-ghost{background:#fff;color:var(--ink);border-color:var(--line);}' +
            /* 矮的時候：盤子讓一點、每一排收緊，完成鈕要一直看得到。基準高度照樣給數字（理由同 .ock-stage） */
            '@media (max-height:700px){' +
              '.ock-top{padding-top:6px;padding-bottom:6px;}.ock-lay,.ock-tools,.ock-forms{gap:4px;padding:5px 12px;}.ock-lay button{padding:2px;}.ock-noz button{padding:4px 0;}' +
              '.ock-tl{grid-template-columns:minmax(52px,auto) minmax(0,1fr) 58px 44px;gap:6px;}.ock-tl input{height:28px;}.ock-tl canvas{width:58px;}.ock-tl button{padding:5px 0;}.ock-den button{padding:4px 0;}' +
              '.ock-src{padding-top:6px;}.ock-tray{padding:6px 12px;}.ock-act{padding:6px 12px 8px;}.ock-act button{padding:9px 0;}' +
              '@container ock (max-width:719.9px){.ock-stage{flex-basis:150px;min-height:150px;}}' +
            '}' +
            '@media (max-height:600px){' +
              '@container ock (max-width:719.9px){.ock-top{padding-top:4px;padding-bottom:4px;}.ock-stage{flex-basis:104px;min-height:104px;}.ock-lay small{display:none;}.ock-tray{padding:4px 12px;}.ock-ing canvas{width:34px;height:34px;}}' +
              /* 手機橫著拿：料盤那一欄自己捲，檯子來源、三顆鈕各排成一行，完成鈕黏在底下 */
              '@container ock (min-width:720px){.ock-side{overflow-y:auto;}.ock-src{flex-wrap:nowrap;overflow-x:auto;padding-top:6px;}.ock-tray{flex:1 0 88px;min-height:88px;}.ock-cost{padding-top:2px;}.ock-act{position:sticky;bottom:0;z-index:1;flex-wrap:nowrap;background:#fffaf2;}.ock-act button[data-ok="go"],.ock-act button[data-ok="out"]{flex:1 1 0;}}' +
            '}' +
            /* 菜單上的小圖 */
            '.ock-thumb{display:block;width:40px;height:40px;object-fit:contain;}.ock-thumb-icon{display:grid;place-items:center;font-size:19px;color:#9a6a3a;}';
        doc.head.appendChild(st);
    }

    win.OS_CAFE_KITCHEN = window.OS_CAFE_KITCHEN = { render, open, close, thumb, dishImg, replayOf, tags, judge, catalog, facts, _rp: { RP, pack: _rpPack, reel: () => (_win && _win.rec ? _win.rec.count() : 0) } };
})();
