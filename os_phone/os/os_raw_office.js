// ----------------------------------------------------------------
// [檔案] os_phone/os/os_raw_office.js
// 職責：「素顏企劃 RAW」的辦公室房間（房間模式的第三間，也是進遊戲先看到的那一間）。
//   畫法照大廳記憶吧檯：3/4 俯視的空房一張＋每件家具去背一張，照 LAYOUTS 的座標拼（畫布 1536×1024）。
//   點家具＝開單子（白板、軟木板、筆電、電話、檔案櫃、保險箱），平常不標字，滑過或按下才亮、冒名字。
//   練習生在房間裡走：地板多邊形扣掉家具占地切成 16px 格子找路，走到座位／站位做一陣子事再換地方。
//   三個等級（OS_RAW.officeLevel）各一套；素材在 sound-files raw_agency_v1/office_l1～3。
//   LAYOUTS 由本機 tmp/raw_agency/office_layout_gen.py 從交接包的 layout.json 轉出來，別手改座標。
//   畫面那支（os_raw_agency_ui.js）用 create(host, opts) 掛上來；這支不碰規則、不存檔。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    const ART = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/';
    const CW = 1536, CH = 1024;
    const LAYOUTS = {"1":{"floor":[[163,418],[1373,418],[1450,636],[1462,860],[881,860],[850,817],[682,817],[654,860],[76,860],[80,653]],"block":["boxes","boxes-small","water","filing","mirror","safe","sofa","chair","desk"],"clear":[18,13],"stand":175,"seat":145,"layers":[{"id":"whiteboard","f":"whiteboard","x":210,"y":133,"w":318,"h":211,"p":"w","entry":"notice","label":"白板・本週通告","hit":[214,137,310,203]},{"id":"corkboard","f":"corkboard","x":590,"y":135,"w":284,"h":201,"p":"w","entry":"contacts","label":"軟木板・名片盒","hit":[594,139,276,193],"rot":-3},{"id":"boxes","f":"boxes","x":157,"y":311,"w":149,"h":174,"p":"f","dY":478,"fp":[[167,424],[300,424],[303,478],[164,478]]},{"id":"boxes-small","f":"boxes","x":324,"y":365,"w":98,"h":114,"p":"f","dY":474,"fp":[[331,439],[418,439],[420,474],[329,474]]},{"id":"water","f":"water","x":1012,"y":282,"w":69,"h":192,"p":"f","dY":470,"fp":[[1018,426],[1075,426],[1076,470],[1017,470]]},{"id":"filing","f":"filing","x":1114,"y":301,"w":131,"h":203,"p":"f","entry":"trainees","label":"檔案櫃・練習生資料","hit":[1118,305,123,195],"dY":498,"fp":[[1121,453],[1238,453],[1241,498],[1118,498]]},{"id":"mirror","f":"mirror","x":1356,"y":303,"w":90,"h":155,"p":"f","dY":453,"fp":[[1371,425],[1434,425],[1436,453],[1370,453]]},{"id":"safe","f":"safe","x":1239,"y":468,"w":111,"h":122,"p":"f","entry":"ledger","label":"保險箱・帳本","hit":[1243,472,103,114],"dY":585,"fp":[[1247,551],[1342,551],[1344,585],[1245,585]]},{"id":"sofa","f":"sofa","x":110,"y":545,"w":338,"h":222,"p":"f","dY":756,"fp":[[127,678],[431,678],[438,756],[120,756]],"clip":[[0,40],[12,42],[16,74],[85,74],[89,42],[100,40],[100,100],[0,100]]},{"id":"chair","f":"chair","x":682,"y":413,"w":106,"h":150,"p":"f","dY":557,"fp":[[699,529],[771,529],[773,557],[697,557]],"clip":[[0,30],[13,30],[16,63],[84,63],[87,30],[100,30],[100,100],[0,100]]},{"id":"desk","f":"desk","x":521,"y":519,"w":421,"h":255,"p":"f","dY":759,"fp":[[572,664],[896,664],[904,759],[563,759]]},{"id":"laptop","f":"laptop","x":594,"y":450,"w":124,"h":110,"p":"f","entry":"laptop","label":"筆電・論壇與週報","hit":[598,454,116,102],"dY":759,"child":"desk"},{"id":"phone","f":"phone","x":811,"y":488,"w":91,"h":68,"p":"f","entry":"phone","label":"電話","hit":[813,478,88,88],"dY":759,"child":"desk"}],"spots":[{"id":"whiteboard-front","pose":"stand","x":456,"y":461,"view":"back"},{"id":"corkboard-front","pose":"stand","x":815,"y":442,"view":"back"},{"id":"desk-chair","pose":"sit","x":734,"y":548,"view":"front","ap":[817,590],"cover":"chair","at":[734,568]},{"id":"behind-desk","pose":"stand","x":733,"y":601,"view":"front"},{"id":"desk-lean","pose":"lean","x":655,"y":804,"view":"back"},{"id":"sofa-left","pose":"sit","x":267,"y":760,"view":"front","ap":[300,817],"cover":"sofa","at":[267,754]},{"id":"door","pose":"stand","x":768,"y":798,"view":"front"}]},"2":{"floor":[[157,431],[1375,431],[1447,638],[1462,861],[879,861],[847,817],[686,817],[653,861],[78,861],[80,649]],"block":["plant","filing","safe","water","sofa","table","chair","desk"],"clear":[18,13],"stand":175,"seat":145,"layers":[{"id":"whiteboard","f":"whiteboard","x":221,"y":129,"w":326,"h":201,"p":"w","entry":"notice","label":"白板・本週通告","hit":[225,133,318,193]},{"id":"corkboard","f":"corkboard","x":602,"y":153,"w":317,"h":190,"p":"w","entry":"contacts","label":"軟木板・名片盒","hit":[606,157,309,182]},{"id":"plant","f":"plant","x":109,"y":351,"w":114,"h":137,"p":"f","dY":483,"fp":[[136,456],[196,456],[198,483],[134,483]]},{"id":"filing","f":"filing","x":240,"y":302,"w":133,"h":208,"p":"f","entry":"trainees","label":"檔案櫃・練習生資料","hit":[244,306,125,200],"dY":504,"fp":[[247,458],[366,458],[369,504],[244,504]]},{"id":"safe","f":"safe","x":288,"y":534,"w":113,"h":115,"p":"f","entry":"ledger","label":"保險箱・帳本","hit":[292,538,105,107],"dY":644,"fp":[[296,612],[393,612],[395,644],[294,644]]},{"id":"water","f":"water","x":1252,"y":287,"w":64,"h":178,"p":"f","dY":461,"fp":[[1258,421],[1310,421],[1312,461],[1256,461]]},{"id":"rug","f":"rug","x":965,"y":606,"w":430,"h":206,"p":"f"},{"id":"sofa","f":"sofa","x":1050,"y":534,"w":338,"h":215,"p":"f","dY":738,"fp":[[1067,663],[1371,663],[1378,738],[1060,738]],"clip":[[0,39],[11,41],[16,75],[84,75],[89,42],[100,39],[100,100],[0,100]]},{"id":"table","f":"table","x":1000,"y":750,"w":160,"h":72,"p":"f","dY":819,"fp":[[1016,795],[1144,795],[1147,819],[1013,819]]},{"id":"chair","f":"chair","x":624,"y":396,"w":114,"h":161,"p":"f","dY":551,"fp":[[642,520],[720,520],[722,551],[640,551]],"clip":[[0,30],[13,30],[16,63],[84,63],[87,30],[100,30],[100,100],[0,100]]},{"id":"desk","f":"desk","x":489,"y":491,"w":432,"h":259,"p":"f","dY":734,"fp":[[541,639],[873,639],[882,734],[532,734]]},{"id":"laptop","f":"laptop","x":563,"y":431,"w":126,"h":101,"p":"f","entry":"laptop","label":"筆電・論壇與週報","hit":[567,435,118,93],"dY":734,"child":"desk"},{"id":"phone","f":"phone","x":808,"y":464,"w":98,"h":84,"p":"f","entry":"phone","label":"電話","hit":[812,462,90,88],"dY":734,"child":"desk"}],"spots":[{"id":"whiteboard-front","pose":"stand","x":453,"y":468,"view":"back"},{"id":"corkboard-front","pose":"stand","x":851,"y":462,"view":"back"},{"id":"desk-chair","pose":"sit","x":681,"y":532,"view":"front","ap":[779,569],"cover":"chair","at":[681,553]},{"id":"behind-desk","pose":"stand","x":681,"y":578,"view":"front"},{"id":"desk-lean","pose":"lean","x":612,"y":774,"view":"back"},{"id":"sofa-left","pose":"sit","x":1253,"y":743,"view":"front","ap":[1271,801],"cover":"sofa","at":[1253,739]},{"id":"door","pose":"stand","x":768,"y":798,"view":"front"}]},"3":{"floor":[[172,395],[1359,395],[1427,564],[1460,860],[883,860],[852,817],[685,817],[649,860],[76,860],[82,654]],"block":["plant","filing","safe","sofa","table","plant-east","reception","chair","desk"],"clear":[18,13],"stand":175,"seat":145,"layers":[{"id":"whiteboard","f":"whiteboard","x":225,"y":130,"w":329,"h":221,"p":"w","entry":"notice","label":"白板・本週通告","hit":[229,134,321,213]},{"id":"corkboard","f":"corkboard","x":607,"y":139,"w":297,"h":200,"p":"w","entry":"contacts","label":"軟木板・名片盒","hit":[611,143,289,192]},{"id":"plant","f":"plant","x":126,"y":314,"w":101,"h":122,"p":"f","dY":431,"fp":[[150,408],[203,408],[205,431],[148,431]]},{"id":"filing","f":"filing","x":237,"y":315,"w":128,"h":180,"p":"f","entry":"trainees","label":"檔案櫃・練習生資料","hit":[241,319,120,172],"dY":490,"fp":[[243,450],[359,450],[361,490],[241,490]]},{"id":"safe","f":"safe","x":190,"y":565,"w":117,"h":116,"p":"f","entry":"ledger","label":"保險箱・帳本","hit":[194,569,109,108],"dY":676,"fp":[[198,644],[299,644],[301,676],[196,676]]},{"id":"rug","f":"rug","x":933,"y":651,"w":486,"h":233,"p":"f"},{"id":"sofa","f":"sofa","x":991,"y":607,"w":435,"h":220,"p":"f","dY":816,"fp":[[1013,739],[1404,739],[1413,816],[1004,816]],"clip":[[0,41],[10,43],[12,81],[88,81],[90,43],[100,41],[100,100],[0,100]]},{"id":"table","f":"table","x":970,"y":758,"w":153,"h":69,"p":"f","dY":824,"fp":[[985,801],[1108,801],[1111,824],[982,824]]},{"id":"plant-east","f":"plant","x":1399,"y":533,"w":93,"h":112,"p":"f","dY":641,"fp":[[1421,619],[1470,619],[1472,641],[1419,641]]},{"id":"reception","f":"reception","x":1030,"y":426,"w":365,"h":180,"p":"f","dY":599,"fp":[[1056,538],[1369,538],[1377,599],[1048,599]]},{"id":"phone","f":"phone","x":1220,"y":405,"w":116,"h":75,"p":"f","entry":"phone","label":"電話","hit":[1224,399,108,88],"dY":599,"child":"reception"},{"id":"chair","f":"chair","x":583,"y":364,"w":115,"h":163,"p":"f","dY":520,"fp":[[601,490],[680,490],[682,520],[599,520]],"clip":[[0,30],[13,30],[16,63],[84,63],[87,30],[100,30],[100,100],[0,100]]},{"id":"desk","f":"desk","x":419,"y":464,"w":472,"h":245,"p":"f","dY":694,"fp":[[476,604],[839,604],[849,694],[466,694]]},{"id":"laptop","f":"laptop","x":516,"y":418,"w":143,"h":108,"p":"f","entry":"laptop","label":"筆電・論壇與週報","hit":[520,422,135,100],"dY":694,"child":"desk"}],"spots":[{"id":"whiteboard-front","pose":"stand","x":460,"y":436,"view":"back"},{"id":"corkboard-front","pose":"stand","x":845,"y":422,"view":"back"},{"id":"desk-chair","pose":"sit","x":640,"y":501,"view":"front","ap":[746,534],"cover":"chair","at":[640,524]},{"id":"behind-desk","pose":"stand","x":641,"y":551,"view":"front"},{"id":"desk-lean","pose":"lean","x":575,"y":751,"view":"back"},{"id":"sofa-left","pose":"sit","x":1160,"y":795,"view":"front","ap":[1167,842],"cover":"sofa","at":[1160,793]},{"id":"sofa-leon","pose":"sit","x":1320,"y":793,"view":"front","ap":[1332,842],"cover":"sofa","at":[1320,785]},{"id":"reception-front","pose":"stand","x":1240,"y":634,"view":"back"},{"id":"door","pose":"stand","x":768,"y":798,"view":"front"}]}};


    // 練習室、宿舍（阿洛 12-01 畫的）：座標是照圖手量的，不是交接包給的。練習室有分件；宿舍是整張圖，
    //   家具前後遮擋用「同一張底圖裁一塊蓋上去」（f '@base'＋occ＝裁切多邊形，畫布百分比）。
    //   f 開頭不是 @ 的照舊是自己一張去背圖；dir＝素材資料夾，base＝底圖檔名
    const pc = (pts) => pts.map(([x, y]) => [+(x / CW * 100).toFixed(2), +(y / CH * 100).toFixed(2)]);
    const occ = (id, pts, dY, extra) => Object.assign({ id, f: '@base', x: 0, y: 0, w: CW, h: CH, p: 'f', dY, occ: pc(pts), clip: pc(pts) }, extra || {});
    Object.assign(LAYOUTS, {
        reh: { dir: 'rehearsal_v2/', base: 'base', stand: 175, seat: 145, clear: [18, 13],
            floor: [[130, 395], [1410, 395], [1468, 600], [1484, 838], [58, 838], [70, 600]],
            block: ['speaker_l', 'speaker_r', 'case', 'water', 'mic', 'bench'],
            layers: [
                { id: 'sh_case', f: 'shadow_equipment_case', x: 1190, y: 512, w: 171, h: 78, p: 'f' },
                { id: 'sh_bench', f: 'shadow_bench', x: 1176, y: 675, w: 299, h: 105, p: 'f' },
                { id: 'mirror', f: '@base', x: 0, y: 0, w: CW, h: CH, p: 'w', occ: pc([[376, 146], [1162, 146], [1162, 360], [376, 360]]), entry: 'schedule', label: '鏡子・課表', hit: [376, 146, 786, 214] },
                { id: 'speaker_l', f: 'obj_speaker_left', x: 250, y: 312, w: 132, h: 153, p: 'f', dY: 452, fp: [[262, 425], [362, 425], [362, 452], [262, 452]] },
                { id: 'speaker_r', f: 'obj_speaker_right', x: 1156, y: 312, w: 116, h: 138, p: 'f', dY: 446, fp: [[1164, 420], [1264, 420], [1264, 446], [1164, 446]] },
                { id: 'case', f: 'obj_equipment_case', x: 1205, y: 442, w: 179, h: 139, p: 'f', dY: 575, fp: [[1215, 530], [1372, 530], [1372, 575], [1215, 575]] },
                { id: 'water', f: 'obj_water_dispenser', x: 1348, y: 429, w: 93, h: 210, p: 'f', dY: 632, fp: [[1358, 600], [1430, 600], [1430, 632], [1358, 632]] },
                { id: 'mic', f: 'obj_mic_stand', x: 139, y: 414, w: 115, h: 232, p: 'f', dY: 632, fp: [[152, 604], [250, 604], [250, 632], [152, 632]] },
                { id: 'bench', f: 'obj_bench', x: 1179, y: 633, w: 291, h: 133, p: 'f', dY: 752, fp: [[1188, 690], [1462, 690], [1462, 752], [1188, 752]], clip: [[0, 42], [100, 42], [100, 100], [0, 100]] },
            ],
            spots: [
                { id: 'mirror-1', pose: 'stand', x: 520, y: 470, view: 'back', motion: 'clap' },
                { id: 'mirror-2', pose: 'stand', x: 770, y: 466, view: 'back', motion: 'clap' },
                { id: 'mirror-3', pose: 'stand', x: 1010, y: 470, view: 'back', motion: 'clap' },
                { id: 'floor-1', pose: 'stand', x: 600, y: 650, view: 'front', motion: 'clap' },
                { id: 'floor-2', pose: 'stand', x: 900, y: 640, view: 'front', motion: 'bump' },
                { id: 'mic', pose: 'stand', x: 202, y: 596, view: 'front', motion: 'mic' },
                { id: 'water', pose: 'stand', x: 1394, y: 668, view: 'front', motion: 'sip' },
                { id: 'bench-1', pose: 'sit', x: 1262, y: 745, view: 'front', ap: [1262, 800], cover: 'bench', at: [1262, 745] },
                { id: 'bench-2', pose: 'sit', x: 1385, y: 745, view: 'front', ap: [1385, 800], cover: 'bench', at: [1385, 745] },
                { id: 'door', pose: 'stand', x: 768, y: 832, view: 'front' },
            ] },
        dorm_common: { dir: 'dorm_v1/', base: 'common', stand: 175, seat: 145, clear: [18, 13],
            floor: [[118, 456], [1418, 456], [1470, 640], [1488, 838], [48, 838], [60, 640]],
            block: ['sofa', 'lamp', 'coffee', 'dining'],
            layers: [
                { id: 'door_a', f: '@base', x: 0, y: 0, w: CW, h: CH, p: 'w', occ: pc([[512, 140], [658, 140], [658, 432], [512, 432]]), entry: 'room:a', label: '房門・房間 A', hit: [512, 140, 146, 292] },
                { id: 'door_b', f: '@base', x: 0, y: 0, w: CW, h: CH, p: 'w', occ: pc([[698, 140], [842, 140], [842, 432], [698, 432]]), entry: 'room:b', label: '房門・房間 B', hit: [698, 140, 144, 292] },
                { id: 'lamp', f: '@base', x: 0, y: 0, w: CW, h: CH, p: 'f', dY: 480, occ: pc([[120, 295], [215, 295], [215, 482], [120, 482]]), fp: [[130, 452], [212, 452], [212, 482], [130, 482]] },
                occ('sofa', [[198, 338], [520, 338], [520, 516], [198, 516]], 512, { fp: [[204, 462], [514, 462], [514, 512], [204, 512]], clip: pc([[198, 398], [240, 398], [240, 466], [476, 466], [476, 398], [520, 398], [520, 516], [198, 516]]) }),
                occ('coffee', [[126, 548], [334, 548], [334, 646], [126, 646]], 640, { fp: [[140, 582], [322, 582], [322, 640], [140, 640]] }),
                occ('dining', [[1132, 412], [1412, 412], [1412, 668], [1282, 708], [1132, 708]], 702, { fp: [[1140, 560], [1410, 560], [1410, 702], [1140, 702]] }),
            ],
            spots: [
                { id: 'sofa-1', pose: 'sit', x: 300, y: 505, view: 'front', ap: [300, 560], cover: 'sofa', at: [300, 505] },
                { id: 'sofa-2', pose: 'sit', x: 420, y: 505, view: 'front', ap: [420, 560], cover: 'sofa', at: [420, 505] },
                { id: 'dining-back', pose: 'sit', x: 1338, y: 560, view: 'front', ap: [1338, 556], at: [1338, 556] },
                { id: 'kitchen', pose: 'stand', x: 1180, y: 492, view: 'back', motion: 'writing' },
                { id: 'fridge', pose: 'stand', x: 925, y: 490, view: 'back', motion: 'idle' },
                { id: 'window', pose: 'stand', x: 330, y: 560, view: 'front', motion: 'phone' },
                { id: 'mid', pose: 'stand', x: 760, y: 640, view: 'front', motion: 'phone' },
                { id: 'door', pose: 'stand', x: 768, y: 832, view: 'front' },
            ] },
        dorm_bed: { dir: 'dorm_v1/', base: 'bedroom', stand: 185, seat: 150, clear: [16, 12],
            floor: [[652, 505], [893, 505], [905, 678], [1222, 690], [1225, 735], [1300, 800], [1334, 856], [398, 866], [392, 702], [612, 676], [640, 650]],
            block: [],
            layers: [],
            spots: [
                { id: 'bed-a', pose: 'sit', x: 500, y: 712, view: 'front', ap: [500, 740], at: [500, 712] },
                { id: 'bed-b', pose: 'sit', x: 1062, y: 716, view: 'front', ap: [1062, 744], at: [1062, 716] },
                { id: 'window', pose: 'stand', x: 772, y: 566, view: 'back', motion: 'idle' },
                { id: 'wardrobe', pose: 'stand', x: 1176, y: 790, view: 'side', mirror: true, motion: 'idle' },
                { id: 'mid', pose: 'stand', x: 760, y: 790, view: 'front', motion: 'phone' },
                { id: 'door', pose: 'stand', x: 768, y: 858, view: 'front' },
            ] },
        dorm_bath: { dir: 'dorm_v1/', base: 'bath', stand: 330, seat: 280, clear: [24, 14],
            floor: [[330, 712], [860, 712], [905, 800], [1300, 800], [1388, 878], [168, 884]],
            block: ['toilet'],
            layers: [occ('toilet', [[502, 448], [660, 448], [660, 778], [502, 778]], 772, { fp: [[515, 712], [648, 712], [648, 772], [515, 772]] })],
            spots: [
                { id: 'sink', pose: 'stand', x: 360, y: 860, view: 'side', motion: 'idle' },
                { id: 'door', pose: 'stand', x: 768, y: 878, view: 'front' },
            ] },
    });

    // 站在哪個位置做什麼：照衣櫥有的動作挑（背面寫字＝在白板上寫）；沒列的站位＝正面站著
    const POSE = {
        'whiteboard-front': { view: 'back', motion: 'writing' },
        'corkboard-front': { view: 'back', motion: 'idle' },
        'reception-front': { view: 'back', motion: 'idle' },
        'behind-desk': { view: 'front', motion: 'phone' },
        'desk-lean': { view: 'back', motion: 'idle' },
    };
    const SPEED = 120;        // 走路：畫布 px／秒
    const CELL = 16;          // 找路的格子
    const STAY = [7, 16];     // 每個地方待幾秒
    // 小人用衣櫥的 inner 自己框：衣櫥單位的框寬高、站著的人大約幾單位高（量過正面站著那格約 340）、
    //   坐著時屁股在框高的哪裡。桌椅是衣櫥「坐桌前」自帶的，坐沙發辦公椅要拿掉；影子坐著也拿掉
    const BOX_W = 360, BOX_H = 420, BODY_U = 340, HIP_AT = 0.8;
    const SIT_LIFT = 55;   // 交接包座位的 at 是坐姿圖的腳底；屁股在它上面這麼多（畫布 px），坐墊前緣才蓋得到腿
    const STRIP = '[data-mochi="chair"],[data-mochi="table"],[data-mochi="table-near"],[data-mochi="table-shadow"]';
    const STRIP_SIT = STRIP + ',[data-mochi="shadow"]';
    // 量一個人：正面／側面／背面站著的身體中心、腳底，正面坐著的屁股（照 lobby_ember.js 的 _measure，多量正面坐）
    function measure(c) {
        const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        sv.setAttribute('viewBox', '-400 -400 1200 1300');
        sv.setAttribute('width', '1200'); sv.setAttribute('height', '1300');
        sv.style.cssText = 'position:fixed;left:-13000px;top:0;visibility:hidden;pointer-events:none';
        document.body.appendChild(sv);
        const one = (o) => {
            sv.innerHTML = c.inner(Object.assign({ t: 0, blink: 0 }, o));
            sv.querySelectorAll(STRIP_SIT).forEach(e => e.remove());
            const all = sv.getBBox(), sr = sv.getBoundingClientRect(), b = sv.querySelector('[data-mochi="body"]');
            const br = b ? b.getBoundingClientRect() : null;
            return { bottom: all.y + all.height, cx: br ? br.left - sr.left - 400 + br.width / 2 : all.x + all.width / 2, y1: br ? br.bottom - sr.top - 400 : all.y + all.height };
        };
        try {
            const f = one({ motion: 'idle', view: 'front' }), s = one({ motion: 'idle', view: 'side' }), k = one({ motion: 'idle', view: 'back' });
            const seat = one({ motion: 'sitTable', view: 'front' });
            return { ground: Math.max(f.bottom, s.bottom, k.bottom) + 2, cx: { front: f.cx, side: s.cx, back: k.cx }, sitCx: seat.cx, sitHip: seat.y1 };
        } catch (e) { return null; }
        finally { sv.remove(); }
    }
    const geos = new WeakMap();
    function geoOf(c) { if (!geos.has(c)) geos.set(c, measure(c)); return geos.get(c); }

    // ── 烤格子：每個人每種（動作、面向、坐站、表情）烤一圈 FRAMES 張 SVG 圖存成 blob 網址，畫面只換圖。
    //   12-01 量過：六個人每 0.12 秒現算重組要約 35ms（電腦一顆核心三成，手機會滿載卡死）；烤好之後換圖幾乎不花時間。
    //   一輪最多烤 BAKE_PER_TICK 張，剛進房間那幾秒慢慢烤完，不一次卡住。同一個衣櫥角色在每間房共用
    const FRAMES = 10, BAKE_PER_TICK = 2;
    const films = new WeakMap();   // 衣櫥角色 → Map(key → film)
    const bakeQueue = new Set();
    let bakeSv = null;
    function filmOf(c, G, q, expr) {
        let m = films.get(c);
        if (!m) { m = new Map(); films.set(c, m); }
        const key = q.motion + '|' + q.view + '|' + (q.seat ? 1 : 0) + '|' + expr;
        let f = m.get(key);
        if (!f) {
            let len = 2.4;
            try { const n = c.length && c.length({ motion: q.motion, view: q.view }); if (n > 0.2) len = n; } catch (e) {}
            const cx = q.seat ? G.sitCx : (G.cx[q.view] != null ? G.cx[q.view] : G.cx.front);
            const top = q.seat ? G.sitHip - BOX_H * HIP_AT : G.ground - BOX_H;
            f = { c, len, frames: new Array(FRAMES).fill(null), next: 0, motion: q.motion, view: q.view, seat: q.seat, expr,
                vb: [cx - BOX_W / 2, top, BOX_W, BOX_H].map(v => v.toFixed(1)).join(' ') };
            m.set(key, f);
        }
        return f;
    }
    function bakeOne(f, i) {
        if (!bakeSv) {
            bakeSv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            bakeSv.style.cssText = 'position:fixed;left:-13000px;top:0;width:10px;height:10px;visibility:hidden;pointer-events:none';
            document.body.appendChild(bakeSv);
        }
        const t = i / FRAMES * f.len;
        try { bakeSv.innerHTML = f.c.inner({ motion: f.motion, view: f.view, t, expr: f.expr, clock: t }); } catch (e) { f.frames[i] = ''; return; }
        bakeSv.querySelectorAll(f.seat || f.motion === 'walk' ? STRIP_SIT : STRIP).forEach(e => e.remove());
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="' + f.vb + '" preserveAspectRatio="xMidYMax meet">' + bakeSv.innerHTML + '</svg>';
        f.frames[i] = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    }
    function bakeSome() {
        let n = BAKE_PER_TICK;
        for (const f of bakeQueue) {
            while (n > 0 && f.next < FRAMES) { if (f.frames[f.next] == null) { bakeOne(f, f.next); n--; } f.next++; }
            if (f.next >= FRAMES) bakeQueue.delete(f);
            if (n <= 0) break;
        }
    }

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const rnd = (a, b) => a + Math.random() * (b - a);

    // ── 幾何
    function inPoly(x, y, poly) {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const [xi, yi] = poly[i], [xj, yj] = poly[j];
            if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
    }
    // 腳底能不能站：地板裡面、離家具占地留一點邊（交接包的 clear）
    function makeGrid(L) {
        const cols = Math.ceil(CW / CELL), rows = Math.ceil(CH / CELL);
        const fps = L.layers.filter(l => l.fp && L.block.includes(l.id)).map(l => l.fp);
        const [cx, cy] = L.clear;
        const ok = (x, y) => {
            const pts = [[x, y], [x - cx, y], [x + cx, y], [x, y - cy], [x, y + cy]];
            if (!pts.every(p => inPoly(p[0], p[1], L.floor))) return false;
            return !fps.some(fp => pts.some(p => inPoly(p[0], p[1], fp)));
        };
        const free = new Uint8Array(cols * rows);
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) free[r * cols + c] = ok(c * CELL + CELL / 2, r * CELL + CELL / 2) ? 1 : 0;
        return { cols, rows, free, ok };
    }
    const cellOf = (g, x, y) => [Math.max(0, Math.min(g.cols - 1, Math.floor(x / CELL))), Math.max(0, Math.min(g.rows - 1, Math.floor(y / CELL)))];
    const centerOf = (c, r) => [c * CELL + CELL / 2, r * CELL + CELL / 2];
    // 離 (x, y) 最近的能站格
    function nearestFree(g, x, y) {
        const [c0, r0] = cellOf(g, x, y);
        if (g.free[r0 * g.cols + c0]) return [c0, r0];
        for (let d = 1; d < 40; d++) {
            let best = null, bd = 1e9;
            for (let r = r0 - d; r <= r0 + d; r++) for (let c = c0 - d; c <= c0 + d; c++) {
                if (r < 0 || c < 0 || r >= g.rows || c >= g.cols) continue;
                if (Math.max(Math.abs(r - r0), Math.abs(c - c0)) !== d || !g.free[r * g.cols + c]) continue;
                const [px, py] = centerOf(c, r), dd = (px - x) ** 2 + (py - y) ** 2;
                if (dd < bd) { bd = dd; best = [c, r]; }
            }
            if (best) return best;
        }
        return [c0, r0];
    }
    function lineFree(g, a, b) {
        const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6);
        for (let i = 1; i < n; i++) {
            const [c, r] = cellOf(g, a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n);
            if (!g.free[r * g.cols + c]) return false;
        }
        return true;
    }
    // A*（八方向）＋拉直：回傳一串畫布座標，最後一點是終點本身
    function findPath(g, from, to) {
        const s = nearestFree(g, from[0], from[1]), t = nearestFree(g, to[0], to[1]);
        const id = (c, r) => r * g.cols + c, goal = id(t[0], t[1]);
        const gs = new Float32Array(g.cols * g.rows).fill(Infinity), came = new Int32Array(g.cols * g.rows).fill(-1);
        const open = [[0, id(s[0], s[1])]];
        gs[id(s[0], s[1])] = 0;
        const h = (k) => Math.hypot(k % g.cols - t[0], Math.floor(k / g.cols) - t[1]);
        while (open.length) {
            let bi = 0;
            for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
            const [, k] = open.splice(bi, 1)[0];
            if (k === goal) break;
            const c = k % g.cols, r = Math.floor(k / g.cols);
            for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
                if (!dr && !dc) continue;
                const nc = c + dc, nr = r + dr;
                if (nc < 0 || nr < 0 || nc >= g.cols || nr >= g.rows) continue;
                const nk = id(nc, nr);
                if (!g.free[nk] || (dr && dc && (!g.free[id(c, nr)] || !g.free[id(nc, r)]))) continue;
                const ng = gs[k] + (dr && dc ? 1.414 : 1);
                if (ng < gs[nk]) { gs[nk] = ng; came[nk] = k; open.push([ng + h(nk), nk]); }
            }
        }
        if (came[goal] < 0 && goal !== id(s[0], s[1])) return [to.slice()];
        const cells = [];
        for (let k = goal; k >= 0; k = came[k]) { cells.unshift(centerOf(k % g.cols, Math.floor(k / g.cols))); if (k === id(s[0], s[1])) break; }
        cells.push(to.slice());
        const out = [];
        let a = from.slice();
        for (let i = 0; i < cells.length; i++) {
            if (i === cells.length - 1 || !lineFree(g, a, cells[i + 1])) { out.push(cells[i]); a = cells[i]; }
        }
        return out;
    }

    // ── 掛一間辦公室
    //   opts: { level, charOf(member) → Promise<衣櫥角色>, exprOf(member), onEntry(entry) }
    function create(host, opts) {
        let L = null, level = 0, grid = null, alive = true;
        const box = document.createElement('div');
        box.className = 'rawo';
        box.innerHTML = '<div class="rawo-pan" tabindex="0" role="region" aria-label="辦公室，可以左右拖著看"><div class="rawo-scene"></div></div><div class="rawo-track" hidden><span></span></div>';
        host.appendChild(box);
        const pan = box.querySelector('.rawo-pan'), scene = box.querySelector('.rawo-scene'), track = box.querySelector('.rawo-track');
        const tip = document.createElement('span');
        tip.className = 'rawo-tip'; tip.hidden = true; tip.setAttribute('aria-hidden', 'true');
        const pieces = new Map();      // 家具 id → <img>
        const people = new Map();      // 練習生 id → 狀態
        let panMode = false, firstFit = true, curSrc = (f) => f;

        const pct = (v, of) => (v / of * 100) + '%';
        function place(el, x, y, w, h, z) {
            el.style.left = pct(x, CW); el.style.top = pct(y, CH); el.style.width = pct(w, CW); el.style.height = pct(h, CH);
            if (z != null) el.style.zIndex = String(z);
        }
        const zOf = (l) => l.p === 'w' ? 3 : l.p === 'f' && !l.dY ? 2 : 10 + Math.round((l.dY || 0) * 3) + (l.child ? 1 : 0);

        function light(l) {
            unlight();
            const im = pieces.get(l.id);
            if (im) im.classList.add('is-lit');
            tip.textContent = l.label;
            tip.style.left = pct(l.x + l.w / 2, CW);
            tip.style.top = pct(Math.max(l.y - 4, 60), CH);
            tip.hidden = false;
        }
        function unlight() { pieces.forEach(im => im.classList.remove('is-lit')); tip.hidden = true; }

        function build(n) {
            level = n; L = LAYOUTS[n];
            const dir = ART + (L.dir || ('office_l' + n + '/'));
            const srcOf = (f) => dir + (f === '@base' ? (L.base || 'base') : f) + '.webp';
            grid = makeGrid(L);
            scene.innerHTML = '';
            pieces.clear();
            const base = new Image();
            base.className = 'rawo-base'; base.alt = ''; base.draggable = false; base.decoding = 'async';
            base.src = srcOf('@base');
            curSrc = srcOf;
            scene.appendChild(base);
            L.layers.forEach(l => {
                const im = new Image();
                im.className = 'rawo-piece'; im.alt = ''; im.draggable = false; im.decoding = 'async';
                im.src = srcOf(l.f);
                place(im, l.x, l.y, l.w, l.h, zOf(l));
                if (l.rot) im.style.transform = `rotate(${l.rot}deg)`;
                // 整張底圖裁一塊（宿舍的家具、門）：只露出那一塊，前後照它的 dY 排
                if (l.occ) { im.classList.add('is-occ'); im.style.clipPath = 'polygon(' + l.occ.map(([x, y]) => x + '% ' + y + '%').join(',') + ')'; }
                scene.appendChild(im);
                pieces.set(l.id, im);
                if (!l.entry) return;
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'rawo-hot';
                b.dataset.officeEntry = l.entry;
                b.setAttribute('aria-label', l.label);
                place(b, l.hit[0], l.hit[1], l.hit[2], l.hit[3], 7000);
                b.addEventListener('pointerenter', () => light(l));
                b.addEventListener('pointerdown', () => light(l));
                b.addEventListener('pointerleave', unlight);
                b.addEventListener('pointercancel', unlight);
                b.addEventListener('focus', () => light(l));
                b.addEventListener('blur', unlight);
                b.addEventListener('click', () => { unlight(); if (opts.onEntry) opts.onEntry(l.entry); });
                scene.appendChild(b);
            });
            scene.appendChild(tip);
            // 換了一間：人全部重新進場
            people.forEach(p => { p.el.remove(); if (p.front) p.front.remove(); });
            const keep = Array.from(people.values()).map(p => p.m);
            people.clear();
            keep.forEach(m => addPerson(m, true));
            firstFit = true;
            fit();
        }

        // 大小：橫的放得下就整間放進來；直的（手機）照高度放大、左右拖著看
        function fit() {
            const w0 = box.clientWidth, h0 = box.clientHeight;
            if (!w0 || !h0) return;
            let w, h;
            panMode = w0 / h0 < 1.05;
            if (w0 / h0 >= 1.5) { h = h0; w = h * 1.5; }
            else if (!panMode) { w = w0; h = w / 1.5; }
            else { h = h0; w = h * 1.5; if (w > w0 * 2.4) { w = w0 * 2.4; h = w / 1.5; } }
            scene.style.width = Math.round(w) + 'px';
            scene.style.height = Math.round(h) + 'px';
            box.classList.toggle('is-pan', panMode);
            track.hidden = !panMode;
            if (panMode && firstFit) pan.scrollLeft = Math.max(0, (w - w0) * 0.4);
            firstFit = false;
            syncTrack();
        }
        function syncTrack() {
            if (!panMode) return;
            const total = pan.scrollWidth || 1, s = track.firstChild;
            s.style.width = Math.min(100, pan.clientWidth / total * 100) + '%';
            s.style.left = (pan.scrollLeft / total * 100) + '%';
        }
        pan.addEventListener('scroll', syncTrack, { passive: true });
        pan.addEventListener('keydown', (e) => {
            if (e.target !== pan || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
            e.preventDefault();
            pan.scrollBy({ left: (e.key === 'ArrowLeft' ? -1 : 1) * 90, behavior: 'smooth' });
        });
        const ro = new ResizeObserver(() => fit());
        ro.observe(box);

        // ── 人
        function spotFree(id) { for (const p of people.values()) if (p.spot && p.spot.id === id) return false; return true; }
        function pickNext(p) {
            const tired = p.m.sta < 40;
            const open = L.spots.filter(s => s.id !== 'door' && spotFree(s.id) && (!p.spot || s.id !== p.spot.id));
            const seats = open.filter(s => s.pose === 'sit');
            if (tired && seats.length && Math.random() < 0.75) return seats[Math.floor(Math.random() * seats.length)];
            if (open.length && Math.random() < 0.72) return open[Math.floor(Math.random() * open.length)];
            // 在地板上隨便晃一個點
            for (let i = 0; i < 30; i++) {
                const c = Math.floor(Math.random() * grid.cols), r = Math.floor(Math.random() * grid.rows);
                if (grid.free[r * grid.cols + c]) { const [x, y] = centerOf(c, r); return { id: 'roam', pose: 'stand', x, y, view: 'front', roam: true }; }
            }
            return null;
        }
        function goTo(p, spot, now) {
            p.spot = spot;
            const target = spot.ap || [spot.x, spot.y];
            p.path = findPath(grid, [p.x, p.y], target);
            if (spot.ap && spot.pose !== 'sit') p.path.push([spot.x, spot.y]);
            p.mode = 'walk'; p.t0 = now;
            if (p.front) { p.front.remove(); p.front = null; }
        }
        function settle(p, now) {
            const s = p.spot;
            p.mode = 'stay'; p.t0 = now; p.until = now + rnd(STAY[0], STAY[1]) * (s && s.pose === 'sit' ? 1.6 : 1);
            if (s && s.pose === 'sit') { const a = s.at || [s.x, s.y]; p.x = a[0]; p.y = a[1]; addFront(p, s); }
            else if (s && !s.roam) { p.x = s.x; p.y = s.y; }
        }
        // 坐下：椅子／沙發前緣裁一塊蓋在人前面（交接包的 frontClip）
        function addFront(p, s) {
            const l = s.cover && L.layers.find(x => x.id === s.cover);
            if (!l || !l.clip) return;
            const im = new Image();
            im.className = 'rawo-piece rawo-front'; im.alt = ''; im.draggable = false;
            im.src = curSrc(l.f);
            place(im, l.x, l.y, l.w, l.h, zOf(l) + 2);
            im.style.clipPath = 'polygon(' + l.clip.map(([x, y]) => x + '% ' + y + '%').join(',') + ')';
            scene.appendChild(im);
            p.front = im;
        }
        function addPerson(m, scatter) {
            const el = document.createElement('div');
            el.className = 'rawo-doll';
            el.innerHTML = `<div class="rawo-doll-fb">${esc(String(m.name || '').slice(-1))}</div><span class="rawo-name">${esc(m.name)}</span>`;
            scene.appendChild(el);
            const door = L.spots.find(s => s.id === 'door') || { x: CW / 2, y: 800 };
            const p = { m, el, c: null, look: null, x: door.x, y: door.y, path: [], mode: 'stay', t0: 0, until: 0, spot: null, view: 'front', mirror: false, front: null, ph: Math.random() * 3 };
            people.set(m.id, p);
            const now = performance.now() / 1000;
            const s = pickNext(p);
            if (s && scatter) { p.spot = s; const a = s.ap || [s.x, s.y]; p.x = a[0]; p.y = a[1]; settle(p, now); p.until = now + rnd(2, STAY[1]); }
            else if (s) goTo(p, s, now);
            return p;
        }
        // 畫面那支每次存檔變動叫一次：人數、長相照最新的
        let synced = false;
        function sync(members, selId) {
            if (!alive || !L) return;
            const scatter = !synced;   // 第一次打開：大家已經在房間裡各做各的；之後新簽的人從門口走進來
            synced = true;
            const keep = new Set(members.map(m => m.id));
            people.forEach((p, id) => { if (!keep.has(id)) { p.el.remove(); if (p.front) p.front.remove(); people.delete(id); } });
            members.forEach(m => {
                let p = people.get(m.id);
                if (!p) p = addPerson(m, scatter);
                p.m = m;
                p.el.classList.toggle('is-sel', m.id === selId);
                if (p.look !== m.look) {
                    p.look = m.look; p.c = null;
                    if (opts.charOf) opts.charOf(m).then(c => { if (c && people.get(m.id) === p && p.look === m.look) { p.geo = geoOf(c); p.c = c; } });
                }
            });
        }
        function step(p, now, dt) {
            if (p.mode === 'stay') {
                if (now >= p.until) { const s = pickNext(p); if (s) goTo(p, s, now); else p.until = now + 3; }
                return;
            }
            let left = SPEED * dt;
            while (left > 0 && p.path.length) {
                const [tx, ty] = p.path[0], dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
                if (d > 0.5) {
                    p.view = Math.abs(dx) * 0.8 >= Math.abs(dy) ? 'side' : dy < 0 ? 'back' : 'front';
                    p.mirror = p.view === 'side' && dx > 0;   // 衣櫥的側面臉朝左；往右走要翻過來
                }
                if (d <= left) { p.x = tx; p.y = ty; p.path.shift(); left -= d; }
                else { p.x += dx / d * left; p.y += dy / d * left; left = 0; }
            }
            if (!p.path.length) settle(p, now);
        }
        function poseOf(p) {
            if (p.mode === 'walk') return { view: p.view, motion: 'walk', mirror: p.mirror, seat: false };
            const s = p.spot || {};
            if (s.pose === 'sit') return { view: s.view === 'back' ? 'back' : 'front', motion: 'sitTable', mirror: false, seat: true };
            if (s.motion) return { view: s.view || 'front', motion: s.motion, mirror: !!s.mirror, seat: false };
            const q = POSE[s.id];
            if (q) return { view: q.view, motion: q.motion, mirror: false, seat: false };
            return { view: 'front', motion: p.m.sta < 40 ? 'idle' : (p.ph > 1.5 ? 'phone' : 'idle'), mirror: false, seat: false };
        }
        let last = 0;
        function tick(nowMs) {
            if (!alive || !L) return;
            const now = nowMs / 1000, dt = last ? Math.min(0.25, now - last) : 0;
            last = now;
            const k = L.stand / BODY_U;   // 衣櫥一單位＝畫布幾 px（站著的人照交接包的身高）
            people.forEach(p => {
                step(p, now, dt);
                const q = poseOf(p);
                const el = p.el;
                const cover = q.seat && p.spot && p.spot.cover && L.layers.find(l => l.id === p.spot.cover);
                el.style.zIndex = String(cover ? zOf(cover) + 1 : 10 + Math.round(p.y * 3) + 2);
                el.classList.toggle('is-mirror', !!q.mirror);
                // 框：站著腳底對 (x, y)；坐著屁股對座位的 at
                const w = BOX_W * k, h = BOX_H * k;
                const hipAt = q.seat ? HIP_AT : 1;
                el.style.width = pct(w, CW); el.style.height = pct(h, CH);
                el.style.left = pct(p.x - w / 2, CW);
                el.style.top = pct(p.y - (q.seat ? SIT_LIFT : 0) - h * hipAt, CH);
                if (!p.c || !p.geo) return;
                // 畫格：同一個動作先烤成一圈 FRAMES 張圖，之後只換圖（大廳 11-23 的教訓：大場景的動作一律烤成格子）
                const film = filmOf(p.c, p.geo, q, opts.exprOf ? opts.exprOf(p.m) : 'calm');
                const fi = Math.floor(((now + p.ph) % film.len) / film.len * FRAMES) % FRAMES;
                if (!film.frames[fi]) bakeQueue.add(film);
                const url = film.frames[fi] || film.frames.find(Boolean);
                if (!url) return;
                let im = el.querySelector(':scope > img');
                if (!im) {
                    const fb = el.querySelector('.rawo-doll-fb');
                    if (fb) fb.remove();
                    im = new Image(); im.alt = ''; im.draggable = false; im.className = 'rawo-doll-img';
                    el.insertBefore(im, el.firstChild);
                }
                if (im.getAttribute('src') !== url) im.src = url;
            });
            bakeSome();
        }
        function setLevel(n, force) { if (alive && LAYOUTS[n] && (force || n !== level)) { people.forEach(p => { p.el.remove(); if (p.front) p.front.remove(); }); people.clear(); synced = false; build(n); } }   // n＝辦公室等級 1～3，或 reh／dorm_common／dorm_bed／dorm_bath
        function destroy() {
            alive = false;
            ro.disconnect();
            scene.querySelectorAll('img').forEach(im => { im.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='; });
            box.remove();
            people.clear(); pieces.clear();
        }
        build(LAYOUTS[opts.level] ? opts.level : '1');
        return { setLevel, sync, tick, destroy, refit: fit, get level() { return level; } };
    }

    win.OS_RAW_OFFICE = { create, LAYOUTS };
    window.OS_RAW_OFFICE = win.OS_RAW_OFFICE;
})();
