// 小人動作播放器（只播放那份）：一句話叫模型寫的衣櫥小人動作（關鍵格），照工坊的算法播出來。
//   產生方式：tmp/motion_play/build.py 從 參考資料/MOTION_AI_LAB.js 原樣抽出播放那幾段，別手改這支；要改回工坊改再重跑。
//   不帶：編輯器、存檔清單、叫模型的連線（正式版走 OS_API）、物件積木生成、換衣服工作台。
//   用法：OS_MOTION_PLAY.render(svg 元素, 動作, [甲的衣櫥角色, 乙的], 第幾秒) → 畫一格；parse(模型回的字) → 動作；system() → 給模型的規矩
//         legRig(衣櫥角色, 動作名)／legs(svg, g, 衣櫥角色, 動作名, 面向, 第幾秒)：衣櫥自己的動作（跳舞）腳也走工坊的腿
(function () {
    'use strict';
    const W = window.parent || window;
    const D = W.document;
    const AUI = W.AUI || window.AUI;
    // 工坊裡這幾個是「整個工坊共用的現況」；播放器每畫一格前換成這一格要畫的
    let svg = null, chars = {}, cur = null, exprs = [];   // lastObjs 在物件那段宣告
    const $ = () => null;
    // 換衣服工作台（outfits）不帶：動作裡沒有 outfits 時工坊也是直接畫
    const withDraftOutfit = (character, draft, draw) => draw();
    const attachClothesParts = () => {};
    // ── 照搬 MOTION_AI_LAB.js 第 23～144 行：內建動作（親親、牽手、轉圈…）＝範例，也給模型看
    const kissTrack = () => ({ keys: [
        { t: 0, expr: 'shy' },
        { t: .3, x: 43, tip: .6, head: { rot: 8 }, fists: [{ dx: 44, dy: -14, rot: 25 }, { dx: 44, dy: -14, rot: 25 }], expr: 'shy' },
        { t: .5, x: 69, tip: 1, body: { rot: 2 }, head: { rot: 16, dy: -2 }, fists: [{ dx: 50, dy: -14, rot: 25 }, { dx: 50, dy: -14, rot: 25 }], expr: 'beam' },
        { t: .78, x: 69, tip: 1, body: { rot: 2 }, head: { rot: 16, dy: -2 }, fists: [{ dx: 50, dy: -14, rot: 25 }, { dx: 50, dy: -14, rot: 25 }], expr: 'beam' },
        { t: .9, x: 14, head: { rot: 3 }, fists: [{ dx: 24, dy: -14, rot: 25 }, { dx: 24, dy: -14, rot: 25 }], expr: 'love' } ] });
    //   front 正面、left 側面臉朝畫面左（衣櫥側面本來的方向）、right 側面臉朝畫面右（把朝左的鏡射）、back 背面（衣櫥 view:'back'，吃正面那份姿勢）。
    //   關鍵格可以寫 face＝那一格起換面（轉身、轉圈圈）。
    const FACES = ['front', 'left', 'right', 'back'];
    const FACE_LABEL = { front: '正面', left: '朝左', right: '朝右', back: '背面' };
    // 兩人面對面繞圈：每 1/8 圈一格；在左邊的朝右、繞到後面的朝前（看中間＝看鏡頭方向）、在右邊的朝左、轉到前面的背對鏡頭
    function duoSpin() {
        // → 兩人面對面站近（中間剛好兩雙手臂長）、兩隻手都牽（hold 兩對）、繞著兩人中間那一點轉（不是各自繞大圈走）；
        //   側面那幾格身體往後仰、頭往上抬（拉著對方甩）、手往前伸；轉到一前一後（正面／背面）那幾格兩手往中間收、不仰；腳小步快踏。
        const R = 128, D = 44, N = 8, FACE = ['right', 'front', 'left', 'back'];
        const track = (sign) => {   // sign 1＝甲（從左邊出發）、-1＝乙（從右邊出發）
            const keys = [];
            for (let k = 0; k < N; k++) {
                const ph = k / N * Math.PI * 2;
                const x = -sign * R * Math.cos(ph), y = -sign * D * Math.sin(ph);
                const q = ((Math.round(Math.floor(k / 2) * 2 / N * 4) % 4) + (sign > 0 ? 0 : 2)) % 4, side = FACE[q] === 'left' || FACE[q] === 'right';
                const key = { t: k / N, move: { x: Math.round(x + sign * R), y: Math.round(y) }, feet: k % 2 ? [{ dy: -10 }, { dy: 0 }] : [{ dy: 0 }, { dy: -10 }],
                    body: side ? { rot: 10, dy: -2 } : { dy: -3 }, head: side ? { rot: 12 } : { rot: 0 },
                    fists: side ? [{ dx: -84, dy: -18 }, { dx: -84, dy: -18 }] : [{ dx: 42, dy: -14 }, { dx: -42, dy: -14 }] };
                if (k % 2 === 0) key.face = FACE[q];
                if (k === 0) { key.hold = [[0, 1], [1, 0]]; key.expr = 'beam'; }
                keys.push(key);
            }
            return { face: FACE[sign > 0 ? 0 : 2], keys };
        };
        return { id: 'b_duospin', name: '牽手轉圈圈', builtin: true, people: 2, len: 2.4, gap: 2 * R, walk: false, tracks: [track(1), track(-1)] };   // 腳步自己寫好了，不疊自動走路
    }
    const CAT_COVER = '404 柴郡貓尾巴';
    const LEAF_COVER = '葉子遮擋';
    const BUILTIN = [
        { id: 'b_wave', name: '揮手', builtin: true, people: 1, len: 1.6, plant: true, tracks: [{ face: 'front', keys: [
            { t: 0, head: { rot: 4 }, fists: [{}, { dx: -12, dy: -95, rot: -20 }], expr: 'happy' },
            { t: .25, body: { dy: -2 }, head: { rot: 7 }, fists: [{}, { dx: 16, dy: -102, rot: 24 }] },
            { t: .5, head: { rot: 4 }, fists: [{}, { dx: -12, dy: -95, rot: -20 }] },
            { t: .75, body: { dy: -2 }, head: { rot: 7 }, fists: [{}, { dx: 16, dy: -102, rot: 24 }] } ] }] },
        { id: 'b_hand', name: '牽手', builtin: true, people: 2, len: 2.4, plant: true, gap: 300, tracks: [
            { face: 'front', keys: [
                { t: 0, head: { rot: 5 }, gaze: { x: .6 }, fists: [{}, { dx: 58, dy: -10, rot: -10 }], expr: 'happy' },
                { t: .5, body: { dy: -2, rot: 2 }, head: { rot: 9 }, gaze: { x: .7, y: -.2 }, fists: [{}, { dx: 58, dy: -18, rot: -16 }], expr: 'shy' } ] },
            { face: 'front', keys: [
                { t: 0, head: { rot: -5 }, gaze: { x: -.6 }, fists: [{ dx: -58, dy: -10, rot: 10 }, {}], expr: 'happy' },
                { t: .5, body: { dy: -2, rot: -2 }, head: { rot: -9 }, gaze: { x: -.7, y: -.2 }, fists: [{ dx: -58, dy: -18, rot: 16 }, {}], expr: 'shy' } ] } ] },
        { id: 'b_kiss', name: '親親', builtin: true, people: 2, len: 3.6, plant: true, gap: 330, tracks: [Object.assign(kissTrack(), { face: 'right' }), Object.assign(kissTrack(), { face: 'left' })] },
        { id: 'b_spin', name: '轉圈圈', builtin: true, people: 1, len: 1.6, tracks: [{ face: 'front', keys: [
            { t: 0, face: 'front', body: { sx: 1 }, feet: [{ dy: 0 }, { dy: -14 }], expr: 'happy' },
            { t: .19, body: { sx: .88, dy: -4 }, fists: [{ dx: -14, dy: -10 }, { dx: 14, dy: -10 }], feet: [{ dy: -14 }, { dy: 0 }] },
            { t: .25, face: 'left', body: { sx: 1, dy: -6 }, feet: [{ dy: 0 }, { dy: -14 }] },
            { t: .44, body: { sx: .88, dy: -4 }, feet: [{ dy: -14 }, { dy: 0 }] },
            { t: .5, face: 'back', body: { sx: 1, dy: -6 }, feet: [{ dy: 0 }, { dy: -14 }] },
            { t: .69, body: { sx: .88, dy: -4 }, feet: [{ dy: -14 }, { dy: 0 }] },
            { t: .75, face: 'right', body: { sx: 1, dy: -6 }, feet: [{ dy: 0 }, { dy: -14 }] },
            { t: .94, body: { sx: .88, dy: -4 }, fists: [{ dx: -14, dy: -10 }, { dx: 14, dy: -10 }], feet: [{ dy: -14 }, { dy: 0 }] } ] }] },
        // 牽手轉圈圈：兩人繞著中間走一圈（move 在地上前後左右走），一直面對對方，手由 hold 黏住
        duoSpin(),
        { id: 'b_sit', name: '坐下', builtin: true, people: 1, len: 2.4, loop: 'once', tracks: [{ face: 'left', keys: [
            { t: 0 }, { t: .48, sit: 1, body: { dy: 18 }, fists: [{ dy: -12 }, { dy: -12 }] },
            { t: .9, sit: 1, body: { dy: 15 }, fists: [{ dy: -15 }, { dy: -15 }] }
        ] }] },
        { id: 'b_grass', name: '躺草地枕手', builtin: true, ground: 'grass', people: 1, len: 3.2, tracks: [{ face: 'left',
            keys: [0, .5].map(t => ({ t, tilt: 88, expr: 'calm',
                body: { sy: t ? 1.018 : 1 }, head: { rot: -14 },
                fists: [{ dx: 84, dy: -190 }, { dx: 67, dy: -166, behindHead: true }],
                feet: [{ dx: -2, dy: t ? -5 : -2 }, { dx: -15, dy: 9 }] }))
        }] },
        { id: 'b_floor', name: '正面躺地板', builtin: true, ground: 'floor', people: 1, len: 3.2, tracks: [{ face: 'front',
            keys: [0, .5].map(t => ({ t, tilt: -80, expr: 'calm', footFront: 'right', body: { sy: t ? 1.014 : 1 },
                fists: [{ dx: -30, dy: -158, behindHead: true }, { dx: 30, dy: -158, behindHead: true }],
                feet: [{ dx: 30, dy: 9 }, { dx: -29, dy: t ? -4 : 0 }] }))
        }] },
        { id: 'b_sleep', name: '側面睡覺 Zzz', builtin: true, ground: 'floor', people: 1, len: 3.6, tracks: [{ face: 'left',
            keys: [0, .5].map(t => ({ t, tilt: 78, sleep: true, zzz: true, sit: .28, body: { sy: t ? 1.025 : 1 },
                fists: [{ dx: 48, dy: -102 }, { dx: 65, dy: -117, behindHead: true }] }))
        }] },
        { id: 'b_hug', name: '雙人擁抱', builtin: true, people: 2, len: 2.6, loop: 'once', gap: 285,
            tracks: ['right', 'left'].map(face => ({ face, keys: [
                { t: 0 }, { t: .45, x: 73, fists: [{ dx: -54, dy: -24 }, { dx: -64, dy: -30 }] },
                { t: .78, x: 96, head: { rot: 4 }, fists: [
                    { dx: -113, dy: -52, layer: 'front' }, { dx: -84, dy: -36, layer: 'back' }] }
            ] })) },
        { id: 'b_kneel', name: '單膝跪・後腳翻起', builtin: true, people: 1, len: 2, loop: 'once',
            tracks: [{ face: 'right', keys: [
                { t: 0, feet: [{ plant:true }, { hip:0, knee:0 }] },
                { t: .38, body: { dy: 9 }, feet: [{ plant:true, dx:-12 }, { hip:8, knee:45 }] },
                { t: .8, body: { dy: 33 }, head: { rot: 6 },
                    fists: [{ dx: -35, dy: -50 }, { dx: -22, dy: -44 }],
                    feet: [{ plant:true, dx:-27 }, { hip:5, knee:104, rot:-14 }] }
            ] }] },
        { id:'b_raise_knee', name:'單腳站穩・抬膝', builtin:true, people:1, len:2, loop:'once',
            tracks:[{face:'right',keys:[
                {t:0, feet:[{hip:0,knee:0},{plant:true}]},
                {t:.45, body:{rot:-2}, fists:[{dx:30,dy:-18},{dx:-16,dy:-40}], feet:[{hip:85,knee:90},{plant:true}]},
                {t:.85, body:{rot:-4,dy:-2}, head:{rot:3}, fists:[{dx:44,dy:-30},{dx:-22,dy:-62}], feet:[{hip:130,knee:128},{plant:true}]}
            ]}] },
        { id:'b_cat_cover', name:'404 柴郡貓・尾巴遮擋', builtin:true, people:1, len:3.8, loop:'loop',
            tracks:[{face:'front',keys:[
                {t:0},{t:.24,head:{rot:5},expr:'huh'},
                {t:.48,head:{rot:-4},fists:[{dx:-18,dy:-24},{dx:18,dy:-24}],expr:'shock'},
                {t:.74,head:{rot:-4}},{t:.94,expr:'calm'}
            ]}],
            props:[{name:CAT_COVER,who:0,anchor:'waist',layer:'front',dy:6,keys:[
                {t:0,show:0,open:0},{t:.17,show:1,open:0},{t:.34,open:1},{t:.63,open:1},
                {t:.82,open:0},{t:.9,show:0,open:0}
            ]}] },
        {"id":"b_stretch","name":"伸懶腰打哈欠","builtin":true,"people":1,"len":2.5,"loop":"once","tracks":[{"face":"front","keys":[{"t":0,"expr":"tired","feet":[{"plant":true},{"plant":true}]},{"t":0.12,"body":{"sx":1.05,"sy":0.92},"head":{"dy":4,"rot":-3},"fists":[{"dx":13,"dy":5},{"dx":-13,"dy":5}],"expr":"tired","feet":[{"plant":true},{"plant":true}]},{"t":0.34,"body":{"dy":-5,"sx":0.94,"sy":1.13},"head":{"dy":3,"rot":-2},"fists":[{"dx":-118,"dy":-206,"rot":-48},{"dx":114,"dy":-188,"rot":41}],"expr":"squeeze","feet":[{"plant":true},{"plant":true}]},{"t":0.52,"stay":0.38,"body":{"dy":-4,"sx":0.95,"sy":1.15},"head":{"dy":3},"fists":[{"dx":46,"dy":-310,"rot":-15},{"dx":-46,"dy":-310,"rot":15}],"expr":"squeeze","feet":[{"plant":true},{"plant":true}]},{"t":0.88,"body":{"sx":1.06,"sy":0.9},"head":{"dy":2,"rot":4},"fists":[{"dx":-149,"dy":-19,"rot":-12},{"dx":152,"dy":-26,"rot":16}],"expr":"tired","feet":[{"plant":true},{"plant":true}]},{"t":0.98,"feet":[{"plant":true},{"plant":true}]}]}]},
        {"id":"b_pant","name":"喘氣扶膝擦汗","builtin":true,"people":1,"len":3,"loop":"once","tracks":[{"face":"left","keys":[{"t":0,"body":{"rot":3,"sy":1.03},"fists":[{"dx":8},{"dx":6}],"expr":"tired","feet":[{"plant":true},{"plant":true}]},{"t":0.2,"body":{"dy":5,"rot":-23,"sy":0.94},"head":{"rot":5},"fists":[{"dx":-6,"dy":-2,"rot":-16,"s":0.87},{"dx":-59,"dy":-5,"rot":-19,"s":0.87}],"expr":"tired","feet":[{"plant":true,"dx":-14},{"plant":true,"dx":-51}]},{"t":0.36,"body":{"dy":1,"rot":-16,"sy":1.04},"head":{"dy":3,"rot":-4},"fists":[{"dx":-6,"dy":-4,"rot":-16,"s":0.87},{"dx":-59,"dy":-7,"rot":-19,"s":0.87}],"expr":"tired","feet":[{"plant":true,"dx":-14},{"plant":true,"dx":-51}]},{"t":0.55,"body":{"dy":5,"rot":-22,"sy":0.93},"head":{"rot":2},"fists":[{"dx":-153,"dy":-151,"rot":-48},{"dx":-59,"dy":-5,"rot":-19,"s":0.87}],"expr":"tired","feet":[{"plant":true,"dx":-14},{"plant":true,"dx":-51}]},{"t":0.7,"body":{"dy":4,"rot":-19,"sy":0.97},"head":{"rot":1},"fists":[{"dx":-103,"dy":-178,"rot":-79},{"dx":-59,"dy":-6,"rot":-19,"s":0.87}],"expr":"squeeze","feet":[{"plant":true,"dx":-14},{"plant":true,"dx":-51}]},{"t":0.99,"feet":[{"plant":true},{"plant":true}]}]}]},
        {"id":"b_highfive","name":"雙人擊掌拍肩","builtin":true,"people":2,"gap":278,"len":3,"loop":"once","tracks":[{"face":"right","keys":[{"t":0,"head":{"rot":3},"fists":[{"dx":14},{}]},{"t":0.23,"move":{"x":12},"body":{"rot":6},"head":{"rot":6},"fists":[{"dx":-43,"dy":-223,"rot":18},{}],"expr":"happy"},{"t":0.375,"move":{"x":12},"body":{"rot":8},"head":{"rot":7},"fists":[{"dx":-95,"dy":-300,"layer":"front"},{"dx":18}],"expr":"happy","stay":0.15},{"t":0.47,"move":{"x":12},"body":{"rot":10},"head":{"rot":4},"fists":[{"dx":-48,"dy":-228},{}],"expr":"happy"},{"t":0.6,"move":{"x":38},"body":{"rot":21},"head":{"rot":-10},"fists":[{"dx":-160,"dy":-40,"s":1.48,"layer":"front"},{}],"expr":"happy","stay":0.15},{"t":0.9,"fists":[{"layer":"auto"},{}]}]},{"face":"left","keys":[{"t":0,"head":{"rot":3}},{"t":0.12,"head":{"rot":4},"fists":[{"dx":12},{}]},{"t":0.375,"move":{"x":-12},"body":{"rot":8},"head":{"rot":7},"fists":[{"dx":-95,"dy":-300},{"dx":12}],"expr":"happy"},{"t":0.6,"move":{"x":-12},"head":{"rot":9},"fists":[{"dx":24,"dy":6},{}],"expr":"happy"},{"t":0.75,"move":{"x":-12},"face":"front","head":{"rot":-9},"gaze":{"x":-0.8},"expr":"beam"},{"t":0.9,"face":"left"}]}]},
        {"id":"b_ending_bow","name":"Ending Pose 鞠躬","builtin":true,"people":1,"len":3.2,"loop":"once","tracks":[{"face":"front","keys":[{"t":0,"body":{"sx":0.89,"dy":-1},"head":{"rot":5},"fists":[{"item":"mic","dx":42,"dy":-61},{}],"feet":[{"plant":true},{"hip":0,"knee":0}],"expr":"happy"},{"t":0.125,"face":"left","body":{"sx":0.88,"dy":-2},"fists":[{"dx":-44,"dy":-38},{}],"feet":[{"plant":true},{"hip":0,"knee":0}]},{"t":0.25,"face":"back","body":{"sx":0.85,"dy":-3,"rot":-7},"fists":[{"dx":-49,"dy":-76},{"dx":22}],"feet":[{"plant":true},{"hip":32,"knee":66}]},{"t":0.375,"face":"right","body":{"sx":0.89,"rot":5},"fists":[{"dx":-66,"dy":-126},{"dx":24,"dy":-20}],"feet":[{"plant":true},{"hip":0,"knee":0}],"expr":"happy"},{"t":0.5,"body":{"rot":-6,"dy":-6},"head":{"rot":9},"fists":[{"dx":-62,"dy":-295,"rot":-12},{"dx":34,"dy":-75}],"feet":[{"plant":true},{"hip":140,"knee":35}],"expr":"wink","stay":0.72,"face":"front"},{"t":0.6875,"head":{"dy":0},"fists":[{"dx":71,"dy":-22},{"dx":-71,"dy":-17}],"feet":[{"plant":true},{"plant":true}],"expr":"beam"},{"t":0.78125,"head":{"dy":22},"fists":[{"dx":71,"dy":-22},{"dx":-71,"dy":-17}],"feet":[{"plant":true},{"plant":true}],"expr":"beam","stay":0.38},{"t":0.90625,"head":{"dy":0},"feet":[{"plant":true},{"plant":true}],"expr":"happy"}]}]},
        {"id":"b_fix_hair","name":"撥瀏海整衣領","builtin":true,"people":1,"len":2.5,"loop":"once","tracks":[{"face":"front","keys":[{"t":0,"head":{"rot":-3},"body":{"sy":0.97},"gaze":{"y":-0.5},"feet":[{"plant":true},{"plant":true}]},{"t":0.22,"fists":[{"dx":-4,"dy":-207,"s":0.72,"rot":12},{}],"gaze":{"x":-0.5,"y":-0.8},"stay":0.08,"feet":[{"plant":true},{"plant":true}]},{"t":0.34,"head":{"rot":-8},"fists":[{"dx":-66,"dy":-177,"s":0.75,"rot":-46},{"dx":-16,"dy":-19}],"gaze":{"x":-0.75,"y":-0.3},"feet":[{"plant":true},{"plant":true}]},{"t":0.54,"head":{"dy":-5},"fists":[{"dx":61,"dy":-64,"s":0.8},{"dx":-61,"dy":-64,"s":0.8}],"gaze":{"y":0.8},"stay":0.07,"feet":[{"plant":true},{"plant":true}]},{"t":0.66,"body":{"sy":1.04},"head":{"dy":-4},"fists":[{"dx":32,"dy":-61,"rot":-31,"s":0.8},{"dx":-32,"dy":-61,"rot":31,"s":0.8}],"gaze":{"y":0.7},"feet":[{"plant":true},{"plant":true}],"stay":0.1},{"t":0.9,"expr":"happy","feet":[{"plant":true},{"plant":true}]}]}]},
        {"id":"b_greet_bow","name":"鞠躬迎客","builtin":true,"people":1,"len":2,"loop":"once","tracks":[{"face":"front","keys":[{"t":0,"feet":[{"plant":true},{"plant":true}]},{"t":0.18,"head":{"dy":-2},"fists":[{"dx":71,"dy":-22},{"dx":-71,"dy":-17}],"feet":[{"plant":true},{"plant":true}],"expr":"beam"},{"t":0.42,"head":{"dy":18},"fists":[{"dx":71,"dy":-22},{"dx":-71,"dy":-17}],"feet":[{"plant":true},{"plant":true}],"expr":"beam"},{"t":0.52,"head":{"dy":22},"fists":[{"dx":71,"dy":-22},{"dx":-71,"dy":-17}],"feet":[{"plant":true},{"plant":true}],"expr":"beam","stay":0.9},{"t":0.78,"head":{"dy":0},"fists":[{"dx":71,"dy":-22},{"dx":-71,"dy":-17}],"feet":[{"plant":true},{"plant":true}],"expr":"beam"},{"t":0.89,"feet":[{"plant":true},{"plant":true}],"expr":"happy"}]}]},
        {"id":"b_rummage","name":"蹲下翻找","builtin":true,"people":1,"len":3.2,"loop":"once","tracks":[{"face":"left","keys":[{"t":0,"body":{"rot":3},"head":{"rot":-4},"feet":[{"plant":true,"dx":-5.25},{"plant":true,"dx":-6}]},{"t":0.21,"body":{"dy":3,"sy":0.85,"rot":-12},"head":{"rot":-9,"dy":11},"fists":[{"dx":-52,"dy":10},{"dx":-27,"dy":5}],"feet":[{"plant":true,"dx":-5.25},{"plant":true,"dx":-6}]},{"t":0.39,"body":{"dy":3,"sy":0.86,"rot":-19},"head":{"rot":-23,"dy":11},"fists":[{"dx":-150,"dy":23,"rot":-55,"s":0.83},{"dx":-27,"dy":6}],"stay":0.1,"feet":[{"plant":true,"dx":-5.25},{"plant":true,"dx":-6}]},{"t":0.57,"body":{"dy":3,"sy":0.85,"rot":-13},"head":{"rot":-27,"dy":11},"fists":[{"dx":-76,"dy":23,"rot":18,"s":0.83},{"dx":-31,"dy":7}],"feet":[{"plant":true,"dx":-5.25},{"plant":true,"dx":-6}]},{"t":0.72,"body":{"dy":2,"sy":0.9,"rot":-16},"head":{"rot":-10,"dy":3},"fists":[{"dx":-119,"dy":14,"rot":-18,"s":0.85},{"dx":-31,"dy":5}],"expr":"oh","stay":0.36,"feet":[{"plant":true,"dx":-5.25},{"plant":true,"dx":-6}]},{"t":0.95,"head":{"rot":-4},"expr":"happy","feet":[{"plant":true,"dx":-5.25},{"plant":true,"dx":-6}]}]}]},
        {"id":"b_wave_peek","name":"招手探頭","builtin":true,"people":1,"len":2.5,"loop":"once","tracks":[{"face":"front","keys":[{"t":0,"body":{"rot":-3},"gaze":{"x":0.8},"feet":[{"plant":true},{"plant":true}]},{"t":0.2,"body":{"dy":-3,"rot":4},"head":{"rot":2},"gaze":{"x":1},"fists":[{},{"dx":43,"dy":-231,"rot":-55}],"expr":"calm","feet":[{"plant":true},{"plant":true}]},{"t":0.33,"body":{"dy":-4,"rot":6},"head":{"rot":4},"gaze":{"x":1},"fists":[{},{"dx":158,"dy":-178,"rot":60}],"expr":"calm","feet":[{"plant":true},{"plant":true}]},{"t":0.46,"body":{"dy":-6,"rot":9},"head":{"rot":5},"gaze":{"x":1},"fists":[{},{"dx":48,"dy":-237,"rot":-58}],"expr":"calm","feet":[{"plant":true},{"plant":true}]},{"t":0.59,"body":{"dy":-8,"rot":13},"head":{"rot":9},"gaze":{"x":1},"fists":[{},{"dx":160,"dy":-182,"rot":62}],"expr":"calm","stay":0.1,"feet":[{"plant":true},{"plant":true}]},{"t":0.96,"feet":[{"plant":true},{"plant":true}],"expr":"calm"}]}]},
    ];

    // ── 照搬 MOTION_AI_LAB.js 第 495～937 行：數學：平滑、坐上去、走路、關鍵格取樣、裝進衣櫥、兩節腿、踮腳

    // ── 動作數字 → 衣櫥的姿勢 ──
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, +v || 0));
    const ankleLimits = face => face === 'left' || face === 'right' ? [-40, 90] : [-120, 120];
    const HIP_LIM = [-60, 150], KNEE_LIM = [0, 160];
    const sm = (x) => x * x * (3 - 2 * x);
    //   展開成：前面 hop 那段先轉成座位朝的那面（物件的 seatFace）、sit 0→1；這格 ride＋seatHop；站起來＝hop 後補一格 ride:"none"、sit 0。
    //   位置（從地上滑到座位、中間拱起來）在畫的時候照 seatHopAt 算，因為座位在舞台上哪裡要等物件擺好才知道。
    //   展開後 seat 欄位就刪掉，norm 再跑一次不會重複展開。補的格子帶 move（照原本那幾格內插），人不會被拉回起點。
    const seatHopLen = (len) => clamp(0.45 / len, 0.04, 0.25);
    function expandSeats(tr, len) {
        if (!tr.keys.some(k => k.seat != null || k.seatHop)) return;
        const hopU = seatHopLen(len), orig = tr.keys.map(k => Object.assign({}, k)), add = [];
        const moveAt = (t) => { const s = sample(orig, t); return { x: Math.round(s.move.x), y: Math.round(s.move.y) }; };
        tr.keys.forEach(k => {
            if (k.seat == null) return;
            const nm = String(k.seat).slice(0, 20); delete k.seat;
            if (nm === 'none') { add.push({ t: clamp(k.t + hopU, 0, .999), move: moveAt(clamp(k.t + hopU, 0, .999)), ride: 'none', seatHop: 1, sit: 0 }); return; }
            const P = objLib[nm] ? parseObj(nm) : null, face = P && !P.err ? P.seatFace : null;
            Object.assign(k, { ride: nm, seatHop: 1, sit: 1 }); delete k.face;
            const t0 = clamp(k.t - hopU, 0, .999), pre = { t: t0, move: moveAt(t0), sit: 0, seatPre: 1 };
            if (face) pre.face = face;
            add.push(pre);
        });
        // 補的格子剛好撞到原本的格子（同一個 t）就併進去，不另加
        add.forEach(a => { const hit = tr.keys.find(k => Math.abs(k.t - a.t) < 1e-4); if (hit) { const { t, move, seatPre, ...rest } = a; Object.assign(hit, rest); } else tr.keys.push(a); });
        tr.keys.sort((a, b) => a.t - b.t);
        // 坐著的那幾格（坐好～落地之間）模型只寫上半身、沒寫 sit → sample 會把 sit 內插回 0（站在椅子上）；沒寫的一律補 sit 1。
        //   已經展開存起來的動作（沒有 seat 欄位、只有 seatHop）每次 norm 也會補到
        let inSeat = false;
        tr.keys.forEach(k => {
            if (k.seatHop && k.ride) inSeat = k.ride !== 'none';
            else if (inSeat && k.sit == null) k.sit = 1;
        });
    }
    function seatHopAt(tr, u, hopU) {
        const ev = tr.keys.filter(k => k.seatHop && k.ride);
        let best = null;
        ev.forEach((on, i) => {
            if (on.ride === 'none') return;
            const off = ev.slice(i + 1).find(e => e.ride === 'none'), t1 = on.t, t2 = off ? off.t : 9;
            let k = 0;
            if (u >= t1 - hopU && u < t1) k = (u - (t1 - hopU)) / hopU;
            else if (u >= t1 && u <= t2 - hopU) k = 1;
            else if (u > t2 - hopU && u < t2) k = (t2 - u) / hopU;
            if (k > 0) best = { name: on.ride, k: sm(clamp(k, 0, 1)), moving: k < 1 };
        });
        return best;
    }
    //   多大步看那一段（前一格→後一格）的平均速度，不看當下：sample 是 smoothstep，每一格附近速度都是 0，用當下會一格一頓。
    //   不走的情況：騎著（ride）、坐下站起來那一跳（seatHop）、坐著（sit）、腳用大腿膝蓋擺姿勢（leg rig）、動作寫 walk:false。
    const WALK_CYCLE = .9, WALK_FADE = .15;
    function walkSeg(m, tr, i) {
        const ks = tr.keys, n = ks.length;
        if (n < 2 || (m.loop === 'once' && (i < 0 || i >= n - 1))) return null;
        i = ((i % n) + n) % n;
        const a = ks[i], b = ks[(i + 1) % n];
        let span = (b.t - a.t + 1) % 1; if (span <= 0) span = 1;
        const d = Math.hypot(num(b.move, 'x', 0) - num(a.move, 'x', 0), num(b.move, 'y', 0) - num(a.move, 'y', 0));
        const mid = (a.t + span / 2) % 1, sm0 = sample(ks, mid);
        const off = rideAt(tr, mid) || seatHopAt(tr, mid, seatHopLen(m.len)) || sm0.sit > .3 || sm0.feet.some(hasLegRig);
        const v = off ? 0 : d / (span * m.len);   // 每秒走幾 px
        return { t: a.t, span, w: smooth((v - 12) / 45) };
    }
    function walkAmt(m, tr, u) {
        if (m.walk === false) return 0;
        const ks = tr.keys; let i = -1;
        for (let j = 0; j < ks.length; j++) if (ks[j].t <= u + 1e-9) i = j;
        if (i < 0) i = m.loop === 'once' ? -1 : ks.length - 1;
        const s = walkSeg(m, tr, i);
        if (!s || !s.w) return 0;
        const into = ((u - s.t + 1) % 1) * m.len, left = s.span * m.len - into;
        const prev = walkSeg(m, tr, i - 1), next = walkSeg(m, tr, i + 1);
        const fin = prev && prev.w > .05 ? 1 : smooth(into / WALK_FADE), fout = next && next.w > .05 ? 1 : smooth(left / WALK_FADE);
        return s.w * Math.min(fin, fout);
    }
    // 把步伐疊到衣櫥姿勢 p 上（w 0～1＝走多用力）；t＝動作時間（秒）
    function addWalk(p, side, t, w) {
        const TAU = Math.PI * 2, q = ((t % WALK_CYCLE) + WALK_CYCLE) % WALK_CYCLE / WALK_CYCLE, h = (q * 2) % 1, up = Math.sin(Math.PI * h);
        const land = Math.max(0, 1 - h / .18) + Math.max(0, (h - .86) / .14), sw = Math.sin(TAU * q);
        if (side) {
            p.body.dy += -5 * up * w; p.body.sy *= 1 + (.04 * up - .06 * land) * w; p.body.sx *= 1 + (-.02 * up + .05 * land) * w;
            p.body.rot = (p.body.rot || 0) - 2 * w; p.head.rot = (p.head.rot || 0) + (-1.5 + 1.5 * sw) * w;
            p.feet[0].dx += -9 * sw * w; p.feet[0].dy += -5 * Math.max(0, sw) * up * w;
            p.feet[1].dx += 9 * sw * w; p.feet[1].dy += -5 * Math.max(0, -sw) * up * w;
            p.fists[0].x += 11 * sw * w; p.fists[0].y += -5 * up * w; p.fists[0].rot = (p.fists[0].rot || 0) - 18 * sw * w;
            p.fists[1].x -= 11 * sw * w; p.fists[1].y += -5 * up * w; p.fists[1].rot = (p.fists[1].rot || 0) + 18 * sw * w;
        } else {
            p.body.dy += -7 * up * w; p.body.sy *= 1 + (.05 * up - .07 * land) * w; p.body.sx *= 1 + (-.03 * up + .06 * land) * w;
            p.head.rot = (p.head.rot || 0) + 2.5 * sw * w;
            const st = q < .5 ? 0 : 1; p.feet[st].dy += -6 * up * w; p.feet[st].dx += (st ? 1 : -1) * 1.5 * up * w;
            p.fists.forEach((f, i) => { const s2 = Math.sin(TAU * q + (i ? Math.PI : 0)); f.x += s2 * 7 * (i ? -1 : 1) * .4 * w; f.y += (-6 * up - 4 * Math.abs(s2) + 2) * w; f.rot = (f.rot || 0) + s2 * 14 * w; });
        }
    }
    const POSE_LAYERS = ['rightHand', 'leftHand', 'head', 'body', 'lowerBody', 'legs', 'backHair'];

    function norm(m) {
        m = JSON.parse(JSON.stringify(m || {}));
        m.people = m.people === 2 ? 2 : 1;
        const oldSide = m.view === 'side';   // 舊存檔只有一個 view：側面＝兩人時甲朝右、乙朝左（面對面），一人朝左
        delete m.view;
        m.len = clamp(m.len || 2.4, .4, 12); m.plant = m.plant !== false;
        m.loop = m.loop === 'once' ? 'once' : 'loop';   // 播法：一直繞／播一次停在最後
        if (m.walk !== false) delete m.walk;
        m.tracks = (m.tracks || []).slice(0, m.people);
        while (m.tracks.length < m.people) m.tracks.push({ keys: [{ t: 0 }] });
        m.tracks.forEach((tr, i) => {
            if (!FACES.includes(tr.face)) tr.face = oldSide ? (m.people === 2 && i === 0 ? 'right' : 'left') : 'front';
            tr.keys = (tr.keys || []).filter(k => k && Number.isFinite(+k.t)).map(k => Object.assign({}, k, { t: clamp(k.t, 0, .999) })).sort((a, b) => a.t - b.t);
            tr.keys.forEach(k => { if (k.face && !FACES.includes(k.face)) delete k.face; if (k.stay != null) { k.stay = clamp(k.stay, 0, 10); if (!k.stay) delete k.stay; } });
            expandSeats(tr, m.len);
            let face = tr.face;
            for (const k of tr.keys) {
                face = k.face || face;
                if (Array.isArray(k.layerOrder) && k.layerOrder.length === POSE_LAYERS.length - 1 &&
                    !k.layerOrder.includes('lowerBody') && POSE_LAYERS.every(layer => layer === 'lowerBody' || k.layerOrder.includes(layer))) {
                    k.layerOrder.splice(k.layerOrder.indexOf('body') + 1, 0, 'lowerBody');
                }
                if (!Array.isArray(k.layerOrder) || k.layerOrder.length !== POSE_LAYERS.length ||
                    !POSE_LAYERS.every(layer => k.layerOrder.includes(layer))) {
                    delete k.layerOrder;
                }
                for (const foot of Array.isArray(k.feet) ? k.feet : []) {
                    if (foot && typeof foot === 'object' && foot.rot != null) foot.rot = clamp(foot.rot, ...ankleLimits(face));
                }
            }
            if (!tr.keys.length) tr.keys = [{ t: 0 }];
        });
        const anySide = m.tracks.some(tr => tr.face === 'left' || tr.face === 'right');
        m.gap = clamp(m.gap ?? (anySide ? 330 : 300), 0, 620);
        m.gapY = clamp(m.gapY, -400, 400);
        m.name = String(m.name || '新動作').slice(0, 20);
        if (Array.isArray(m.outfits)) {
            const key = value => typeof value === 'string' && /^[\w-]+$/.test(value);
            m.outfits = m.outfits.slice(0,2).map(draft=>key(draft?.top) ? {
                ...draft, outer:key(draft.outer) ? draft.outer : 'none',
                bottom:key(draft.bottom) ? draft.bottom : 'original',
                shoes:key(draft.shoes) ? draft.shoes : 'original', parts:cleanParts(draft.parts,true)
            } : null);
        } else delete m.outfits;
        m.objects = (Array.isArray(m.objects) ? m.objects : []).filter(o => o && o.name).map(o => {
            const keys = (o.keys || []).filter(k => k && Number.isFinite(+k.t)).map(k => Object.assign({}, k, { t: clamp(k.t, 0, .999) })).sort((a, b) => a.t - b.t);
            return { name: String(o.name).slice(0, 20), keys: keys.length ? keys : [{ t: 0 }] };
        });
        if (!m.objects.length) delete m.objects;
        // 🎁 手上道具（11-25）：{name, who 第幾個人, hand 第幾個拳頭, s 大小, keys:[{t, show 0/1, open 0～1}]}
        m.props = (Array.isArray(m.props) ? m.props : []).filter(p => p && p.name).map(p => {
            const keys = (p.keys || []).filter(k => k && Number.isFinite(+k.t)).map(k => {
                const o = { t: clamp(k.t, 0, .999) };
                if (k.show != null) o.show = (k.show === true || +k.show >= .5) ? 1 : 0;
                if (k.open != null && Number.isFinite(+k.open)) o.open = clamp(k.open, 0, 1);
                if (k.up != null && Number.isFinite(+k.up)) o.up = clamp(k.up, 0, 1);   // 眼睛上的東西：0 戴著、1 掀到頭上
                return o;
            }).filter(k => k.show != null || k.open != null || k.up != null).sort((a, b) => a.t - b.t);
            const o = { name: String(p.name).slice(0, 20), who: m.people === 2 && +p.who === 1 ? 1 : 0, hand: +p.hand === 1 ? 1 : 0, keys: keys.length ? keys : [{ t: 0, show: 1 }] };
            if (['head','waist','furniture','eyes','foot'].includes(p.anchor)) o.anchor = p.anchor;
            if (o.anchor === 'furniture') {
                o.target = String(p.target || '').slice(0,20);
                o.point = String(p.point || 'center').slice(0,24);
            }
            if (p.layer === 'front' || p.layer === 'back') o.layer = p.layer;
            if (p.dx) o.dx = clamp(p.dx,-350,350);
            if (p.dy) o.dy = clamp(p.dy,-350,350);
            if (p.s != null && Number.isFinite(+p.s) && +p.s !== 1) o.s = clamp(p.s, .3, 3);
            return o;
        });
        if (!m.props.length) delete m.props;
        return m;
    }
    //   兩個人誰寫的都算（同一個時間點取長的）。播法 loop＝一直繞（停的秒數加進一圈裡），once＝播一次、停在最後一格不再回頭。
    function staysOf(m) {
        const map = new Map();
        m.tracks.forEach(tr => tr.keys.forEach(k => { const v = +k.stay || 0; if (v > 0) map.set(k.t, Math.max(map.get(k.t) || 0, v)); }));
        return [...map.entries()].map(([t, v]) => ({ t, s: v })).sort((a, b) => a.t - b.t);
    }
    const lastKeyT = (m) => Math.max(...m.tracks.map(tr => tr.keys[tr.keys.length - 1].t));
    function cycleOf(m) {
        const st = staysOf(m), L = m.len;
        if (m.loop === 'once') { const e = lastKeyT(m); return e * L + st.filter(x => x.t <= e + 1e-6).reduce((a, b) => a + b.s, 0); }
        return L + st.reduce((a, b) => a + b.s, 0);
    }
    function mtime(m, rt) {
        const st = staysOf(m), L = m.len, c = cycleOf(m);
        const r = m.loop === 'once' ? clamp(rt, 0, c) : ((rt % c) + c) % c;
        let acc = 0, prev = 0;
        for (const x of st) {
            const seg = (x.t - prev) * L;
            if (r < acc + seg) return prev * L + (r - acc);
            acc += seg;
            if (r < acc + x.s) return x.t * L;
            acc += x.s; prev = x.t;
        }
        return Math.min(prev * L + (r - acc), m.loop === 'once' ? lastKeyT(m) * L : L - 1e-6);
    }
    const realOf = (m, mt) => mt + staysOf(m).filter(x => x.t * m.len < mt - 1e-6).reduce((a, b) => a + b.s, 0);
    const atEnd = (m, mt) => m.loop === 'once' && mt >= lastKeyT(m) * m.len - 1e-3;

    // 這一刻面向哪：起始 face，之後照關鍵格寫的 face 換
    function faceAt(tr, u) { let f = tr.face; for (const k of tr.keys) { if (k.t > u) break; if (k.face) f = k.face; } return f; }
    const turns = (tr) => tr.keys.some(k => k.face && k.face !== tr.face);
    //   [[我的第幾個拳頭, 對方的第幾個拳頭], …]；程式每一格把兩隻手拉到同一點（frame 的 holdHands），AI 不用自己算準
    //   關鍵格的拳頭寫 item＝從那一格起這隻手拿什麼（跟 face 一樣一格起算），寫 "none" 放下。
    //   pen／pad＝記點餐那一組（握筆手＋托本手）；mic 衣櫥只畫了正面。
    const ITEMS = { phone: 'scene-phone-front-v1', mic: 'scene-microphone-front-mic-grip-v1', tray: 'scene-tray-front-v1',
        cup: 'eat-cup-front-v1', fork: 'eat-fork-front-v1', spoon: 'eat-spoon-front-v1', croissant: 'eat-croissant-front-v1',
        pen: 'scene-writing-front-writer-v1', pad: 'scene-writing-front-support-v1' };
    const ITEM_NAME = { phone: '手機', mic: '麥克風', tray: '托盤', cup: '咖啡杯', fork: '叉子', spoon: '湯匙', croissant: '可頌', pen: '筆', pad: '點餐本' };
    function itemAt(tr, u, n) { let it = null; for (const k of tr.keys) { if (k.t > u) break; const f = k.fists && k.fists[n]; if (f && f.item) it = f.item; } return it && it !== 'none' && ITEMS[it] ? it : null; }
    function holdAt(tr, u) { let h = tr.hold || []; for (const k of tr.keys) { if (k.t > u) break; if (Array.isArray(k.hold)) h = k.hold; } return h; }
    const num = (o, k, d) => (o && Number.isFinite(+o[k])) ? +o[k] : d;
    // 沒寫的格延續前一個選擇；auto 恢復衣櫥原本的畫序。
    function limbLayer(keys, u, kind, n) {
        let layer = 'auto';
        for (const k of keys) {
            if (k.t > u + 1e-9) break;
            const v = k[kind]?.[n]?.layer;
            if (['front', 'back', 'auto'].includes(v)) layer = v;
        }
        return layer;
    }
    // 某一秒（0～1）的數字：前後兩個關鍵格平滑接，最後一格接回第一格（一直繞）
    function sample(keys, u) {
        let i = keys.length - 1;
        for (let j = 0; j < keys.length; j++) if (keys[j].t <= u + 1e-9) i = j;
        const a = keys[i], b = keys[(i + 1) % keys.length];
        if (Math.abs(u - a.t) < 1e-9) u = a.t;
        let span = (b.t - a.t + 1) % 1; if (span <= 0) span = 1;
        const w = keys.length === 1 ? 0 : sm(clamp(((u - a.t + 1) % 1) / span, 0, 1));
        const L = (pa, pb, k, d) => num(pa, k, d) + (num(pb, k, d) - num(pa, k, d)) * w;
        const g = (k) => [a[k] || {}, b[k] || {}];
        const [ba, bb] = g('body'), [ha, hb] = g('head'), [za, zb] = g('gaze'), [ma, mb] = g('move');
        const fa = a.fists || [], fb = b.fists || [], ea = a.feet || [], eb = b.feet || [];
        return {
            x: L(a, b, 'x', 0),
            sit: clamp(L(a, b, 'sit', 0), 0, 1), tilt: clamp(L(a, b, 'tilt', 0), -180, 180),
            footFront: a.footFront,
            layerOrder: a.layerOrder,
            sleep: a.sleep === true, zzz: a.zzz === true,
            move: { x: L(ma, mb, 'x', 0), y: L(ma, mb, 'y', 0) },   // 在地上走到哪（x 左右、y 前後：負＝往後走遠、正＝往前靠近鏡頭）
            tip: Math.max(0, Math.min(1, L(a, b, 'tip', 0))),
            body: { dy: L(ba, bb, 'dy', 0), rot: L(ba, bb, 'rot', 0), sx: L(ba, bb, 'sx', 1), sy: L(ba, bb, 'sy', 1) },
            head: { dy: L(ha, hb, 'dy', 0), rot: L(ha, hb, 'rot', 0) },
            gaze: { x: L(za, zb, 'x', 0), y: L(za, zb, 'y', 0) },
            fists: [0, 1].map(n => ({ dx: L(fa[n], fb[n], 'dx', 0), dy: L(fa[n], fb[n], 'dy', 0), rot: L(fa[n], fb[n], 'rot', 0), s: L(fa[n], fb[n], 's', 1), behindHead: fa[n]?.behindHead === true })),
            feet: [0, 1].map(n => {
                const f = { dx:L(ea[n],eb[n],'dx',0), dy:L(ea[n],eb[n],'dy',0), rot:clamp(L(ea[n],eb[n],'rot',0),-120,120) };
                if (ea[n]?.plant) f.plant = true;
                if ([ea[n], eb[n]].some(v => v && (v.hip != null || v.knee != null))) {
                    f.hip = L(ea[n],eb[n],'hip',0); f.knee = L(ea[n],eb[n],'knee',0);
                }
                return f;
            }),
            expr: a.expr || null,
        };
    }
    // 包成衣櫥認得的動作，塞進那個角色的身體面板（同一個名字不重用：衣櫥會記住每個動作的框）
    //   正面那份（MOTIONS，背面也吃它）跟側面那份（SIDE_MOTIONS）都裝：同一個動作中途會換面（轉身、轉圈圈）
    function install(c, m, track, key) {
        const M = c.M;
        const H = c.W && c.W.MOCHI_HANDS;   // 衣櫥的持物手（側面那隻用它換）
        [false, true].forEach(side => (side ? M.SIDE_MOTIONS : M.MOTIONS)[key] = make1(M, m, track, side, H));
    }
    const radians = Math.PI / 180;
    const hasLegRig = f =>!!f && (f.plant === true || f.hip != null || f.knee != null);
    // 🦵 麻糬小人的腿（11-25 丹改阿洛的兩節腿）：站著時腿幾乎整條藏在上衣裡，下襬到鞋只剩一小截。
    //   長度用鞋高 H 算：腿根在腳踝上 LEG.root×H。
    //   腿根也跟著大腿往上衣裡收（root→rootUp），抬膝時鞋才離得了地。
    //   沒踩地的腳不准低於地面：算出來會踩進地板，就把腿根再往上衣裡收（藏在下襬裡看不到）。
    const LEG = { root: .2, rootUp: .6, thigh: [.05, 1.55], shin: [.15, .62], clear: .1 };
    // 正面膝蓋往前：hip＝腿根在腰線到屁股底的哪裡（0 腰線～1 屁股底）；往前一單位＝畫面往下 down、往外 out
    const FRONT_LEG = { hip: .55, down: .3, out: .22, bare: 1, knee: 1.15, len: 1.1 };   // len：褲管這條管子多長＝褲頭到屁股底的高度幾倍（1＝站著時管子頂剛好在腿根＝褲頭一半；1.1：正面坐地、鞋子貼近下襬那種姿勢，1 時管子頂離褲頭只差 2% 沒相交、看不到膝蓋；微蹲、坐地上腿打直仍不相交）   // knee：膝蓋那顆的直徑＝褲管寬幾倍   // bare：腿根往下幾個褲管寬不描外框
    // 正面往旁邊張腿／旁抬（12-12）：踩地（plant）的腳往外放很開、或往旁邊抬出身體輪廓 → 腿＝從藏在身體裡的腿根（FRONT_LEG.hip）斜出去的一根，
    //   SPREAD：from 度以下照舊（站、走、內建動作逐字一樣），超過後 span 度內轉滿到 max；LIFT_OUT：旁抬時腿根往屁股外緣移，
    //   移多少＝抬 lift[0]→lift[1] px × 腳中心出身體輪廓（inset 裡面→out 外面）兩個平滑漸變相乘，edge＝腿根停在輪廓內多少
    const CUFF_TILT = 25;   // 跨腳長褲的褲口：跟管子垂直的方向最多往鞋子的角度轉幾度
    const SPREAD = { from: 20, span: 35, max: 8 }, LIFT_OUT = { lift: [6, 14], out: 8, inset: 6, edge: 5, down: 4 };
    const kneesForward = (pose, side) => !side && pose.feet.some(f => hasLegRig(f) && !f.plant && Math.abs(+f.hip || 0) > 20);
    const autoLayerOrder = (pose, side) => kneesForward(pose, side) ? ['rightHand', 'leftHand', 'legs', 'head', 'body', 'lowerBody', 'backHair'] : null;   // 膝蓋朝鏡頭＝離鏡頭最近，排在頭上面（手放膝上，手再上面）
    const smooth = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
    const legFold = a => [smooth(Math.abs(a.hip) / 90), smooth(Math.max(Math.abs(a.hip), a.knee) / 90)];
    const legLens = (H, fold) => [LEG.thigh, LEG.shin].map((r, j) => H * (r[0] + (r[1] - r[0]) * fold[j]));
    const rootLift = (H, fold) => (LEG.rootUp - LEG.root) * H * fold[0];
    // 兩節（長度可以不同）的腿：x 往前為正、y 往下為正；膝蓋一律往前彎
    function legIK(x, y, L1, L2) {
        const d = clamp(Math.hypot(x, y), Math.abs(L1 - L2) + 1e-6, L1 + L2 - 1e-6);
        const inner = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)) / radians;
        const lift = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)) / radians;
        const knee = 180 - inner;
        return { hip: clamp(Math.atan2(x, y) / radians + lift, ...HIP_LIM), knee: clamp(knee, ...KNEE_LIM) };
    }
    function legReach(x, y, H) {
        const at = f => [f, f], short = f => { const L = legLens(H, at(f)); return L[0] + L[1] - Math.hypot(x, y + rootLift(H, at(f))) / .98; };
        let lo = 0, hi = 1;
        if (short(0) < 0) { for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (short(mid) < 0) lo = mid; else hi = mid; } } else hi = 0;
        const L = legLens(H, at(hi));
        return { angles: legIK(x, y + rootLift(H, at(hi)), L[0], L[1]), lens: L, fold: at(hi) };
    }
    function solveLeg(model, side, i, pose) {
        const shape = side ? model.side : model, ft = shape.foot, f = pose.feet[i], H = ft.h;
        const cx = shape.body[0].x, base = Math.max(...shape.body.map(v=>v.y));
        const rest = {x:side ? ft.x + i*ft.gap : i ? 2*cx-ft.x : ft.x, y:ft.y-(side ? i*7 : 0)-ft.h*.25};
        const axis = side ? -1 : (i ? .48 : -.48);
        const x = (rest.x-cx)*pose.body.sx, y = (rest.y-LEG.root*H-base)*pose.body.sy, a = pose.body.rot*radians;
        const root = {x:cx+x*Math.cos(a)-y*Math.sin(a),y:base+pose.body.dy+x*Math.sin(a)+y*Math.cos(a)};
        const free = !(f.plant || !hasLegRig(f)), fwd = !side && free;
        // 正面、自己擺角度（抬大腿／彎膝）的腿：腿根鎖在下半身（腰線到屁股底的 FRONT_LEG.hip 那裡），不跟著腳往上推，
        //   才會從褲子裡接出來、碰不到上衣和褲頭那條線；waist 給畫腿時裁掉腰線以上
        let waist = null;
        if (fwd) {
            const top = Math.min(...shape.body.map(v => v.y)), wy = top + model.waist * (base - top), hy = wy + FRONT_LEG.hip * (base - wy);
            const tf = (px, py) => { const qx = (px - cx) * pose.body.sx, qy = (py - base) * pose.body.sy; return { x: cx + qx * Math.cos(a) - qy * Math.sin(a), y: base + pose.body.dy + qx * Math.sin(a) + qy * Math.cos(a) }; };
            Object.assign(root, tf(rest.x, hy)); waist = tf(cx, wy);
        }
        const root0 = {...root}, target = {x:rest.x+f.dx,y:rest.y+f.dy};
        let angles, lens, fold;
        if (!free) ({angles, lens, fold} = legReach((target.x-root.x)/axis, target.y-root.y, H));
        else { angles = {hip:clamp(f.hip,...HIP_LIM),knee:clamp(f.knee,...KNEE_LIM)}; fold = legFold(angles); lens = legLens(H, fold); }
        if (!fwd) root.y -= rootLift(H, fold);
        // 正面往前（朝鏡頭）：畫面上只往下一點、往外一點（FRONT_LEG.down／out），膝蓋才會在肚子前面、不是往左右攤平
        const end = fwd
            ? (p,deg,L) => ({x:p.x+Math.sign(axis)*FRONT_LEG.out*L*Math.sin(deg*radians),y:p.y+L*Math.cos(deg*radians)+FRONT_LEG.down*L*Math.sin(deg*radians)})
            : (p,deg,L) => ({x:p.x+axis*L*Math.sin(deg*radians),y:p.y+L*Math.cos(deg*radians)});
        let knee = end(root,angles.hip,lens[0]), ankle = end(knee,angles.hip-angles.knee,lens[1]);
        if (free) {   // 不准踩進地板：腿根往上收（腿根、膝蓋、腳踝一起往上）；正面往前的那段是透視、不算踩進地板
            const flat = fwd ? root.y + lens[0]*Math.cos(angles.hip*radians) + lens[1]*Math.cos((angles.hip-angles.knee)*radians) : ankle.y;
            const sink = flat - (rest.y + f.dy - LEG.clear * H * fold[1]);
            if (sink > 0) { root.y -= sink; knee = {x:knee.x, y:knee.y-sink}; ankle = {x:ankle.x, y:ankle.y-sink}; }
        }
        let spread = null, hipRoot = null, hemLen = null;
        if (!side && f.plant) {
            const top = Math.min(...shape.body.map(v => v.y)), wy = top + model.waist * (base - top), hy = wy + FRONT_LEG.hip * (base - wy);
            const tf = (px, py) => { const qx = (px - cx) * pose.body.sx, qy = (py - base) * pose.body.sy; return { x: cx + qx * Math.cos(a) - qy * Math.sin(a), y: base + pose.body.dy + qx * Math.sin(a) + qy * Math.cos(a) }; };
            // 身體在 y 那一高的半寬（身體那圈控制點連成的多邊形）
            const half = y0 => { let w = 0; const P = shape.body; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; if ((p.y - y0) * (q.y - y0) <= 0 && p.y !== q.y) w = Math.max(w, Math.abs(p.x + (q.x - p.x) * (y0 - p.y) / (q.y - p.y) - cx)); } return w; };
            const sg = i ? 1 : -1, W = tf(cx, wy), out = sg * (ankle.x - rest.x), deg = Math.atan2(out, Math.max(1, ankle.y - W.y)) / radians - SPREAD.from;
            const kS = out > 0 && deg > 0 ? smooth(deg / SPREAD.span) : 0;
            const tilt = kS > 0 ? -sg * SPREAD.max * (1 - Math.cos(Math.PI * Math.min(1, deg / SPREAD.span))) / 2 : 0;   // 左腳往外＝順時針（正）
            const fy = ankle.y - pose.body.dy, up = rest.y - ankle.y, dOut = Math.abs(ankle.x - cx) - (fy >= top && fy <= base ? half(fy) + 1.5 : 0);
            const kA = smooth((up - LIFT_OUT.lift[0]) / (LIFT_OUT.lift[1] - LIFT_OUT.lift[0])) * smooth((dOut + LIFT_OUT.inset) / LIFT_OUT.out);
            if (kS > 0 || kA > 0) {
                const jx = rest.x + (cx + sg * (half(hy) - LIFT_OUT.edge) - rest.x) * kA, jy = hy + LIFT_OUT.down * kA;
                spread = { root: tf(jx, jy), tilt, k: Math.max(kS, kA) };
            }
            hipRoot = tf(rest.x, hy);   // 另一隻腳張開時，這隻（沒張）也改從腿根畫：衣櫥褲子整件裁掉了，兩條褲管都要補
        }
        if (!side && f.plant && hipRoot) {
            // 短褲多長：站好時衣櫥那件露在身體外面那段＝褲口（腳中心往下 1，同衣櫥 leg()）到身體輪廓底的距離；
            //   跨腳時從腿離開身體輪廓那點沿腿再量同一段 → 站好和跨腳露出來的短褲一樣長。hemLen＝從腿根沿腿量到褲口的長度
            // 身體那圈控制點只有半邊：照中線對折量（同上面 spread 的 half）
            const P = shape.body, top0 = Math.min(...P.map(v => v.y)), hw = y0 => { let w = 0; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; if ((p.y - y0) * (q.y - y0) <= 0 && p.y !== q.y) w = Math.max(w, Math.abs(p.x + (q.x - p.x) * (y0 - p.y) / (q.y - p.y) - cx)); } return w; };
            const inPoly = (mx, my) => my >= top0 && my <= base && Math.abs(mx - cx) <= hw(my);
            const toModel = (px, py) => { const dx = px - cx, dy = py - base - pose.body.dy, qx = dx * Math.cos(a) + dy * Math.sin(a), qy = -dx * Math.sin(a) + dy * Math.cos(a); return [cx + qx / (pose.body.sx || 1), base + qy / (pose.body.sy || 1)]; };
            const rx = cx + Math.abs(rest.x - cx); let bot = -Infinity; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; if ((p.x - rx) * (q.x - rx) <= 0 && p.x !== q.x) bot = Math.max(bot, p.y + (q.y - p.y) * (rx - p.x) / (q.x - p.x)); }
            const vis = Math.max(2, ft.y + 1 - (isFinite(bot) ? bot : base)) * pose.body.sy;
            const r0 = spread ? spread.root : hipRoot, dl = Math.hypot(ankle.x - r0.x, ankle.y - r0.y) || 1, ux = (ankle.x - r0.x) / dl, uy = (ankle.y - r0.y) / dl;
            let t = 0; while (t < 200 && inPoly(...toModel(r0.x + ux * t, r0.y + uy * t))) t += .5;
            hemLen = t + vis;
        }
        return {active:hasLegRig(f), root,root0,knee,ankle,rest,lens,H,axis,angles,fold:Math.max(...fold),waist,spread,hipRoot,hemLen};
    }
    function make1(M, m, track, side, H) {
        return { name: m.name, len: m.len, at(t) {
            const p = side ? M.restSide() : M.rest(), s = sample(track.keys, ((t / m.len) % 1 + 1) % 1);
            //   plant:true 每隻腳都能自己抬，兩腳＋身體一起往上就是跳（量過：正面、側面、背面都對，影子留在地上）
            p.plant = true;
            p.sit = s.sit;
            p.body.dy += clamp(s.body.dy, -60, 40); p.body.rot = (p.body.rot || 0) + clamp(s.body.rot, -30, 30);
            p.body.sx *= clamp(s.body.sx, .7, 1.3); p.body.sy *= clamp(s.body.sy, .7, 1.3);
            p.head.dy += clamp(s.head.dy, -30, 30); p.head.rot = (p.head.rot || 0) + clamp(s.head.rot, -35, 35);
            if (!side && p.gaze) { p.gaze.x = clamp(s.gaze.x, -1, 1); p.gaze.y = clamp(s.gaze.y, -1, 1); }
            const u0 = ((t / m.len) % 1 + 1) % 1;
            p.fists.forEach((f, i) => {
                const it = itemAt(track, u0, i); if (!it) return;
                let id = ITEMS[it];
                try { if (side && H && H.forView) { const h = H.forView(H.get(id), 'side'); if (h && h.id) id = h.id; } } catch (e) {}
                f.hand = id;
            });
            p.fists.forEach((f, i) => { const o = s.fists[i]; f.x += clamp(o.dx, -160, 160); f.y += clamp(o.dy, -320, 80); f.rot = (f.rot || 0) + clamp(o.rot, -120, 120); f.s *= clamp(o.s, .6, 1.6); });
            const ww = walkAmt(m, track, u0);
            p.feet.forEach((f, i) => {
                const o = s.feet[i];
                if (hasLegRig(o)) {
                    const leg = solveLeg(M.D, side, i, s);
                    f.dx += leg.ankle.x-leg.rest.x; f.dy += leg.ankle.y-leg.rest.y;
                } else {
                    f.dx += clamp(o.dx,-30,30) * (1 - ww); f.dy += clamp(o.dy,-40,10) * (1 - ww);
                }
            });
            if (ww > 0) addWalk(p, side, t, ww);
            if (s.feet.some(hasLegRig)) p.sit = 0;
            return p;
        } };
    }

    //   側面那三塊（遠的腳、遠的鞋、近的腿連鞋）各自以腳尖（臉朝左＝鞋的最左下）轉；身體以上整個跟著腿的上端移，接縫才不會開
    const TIP_DEG = 20;
    function tiptoe(g, tip) {
        if (!(tip > .01)) return;
        const q = (k) => g.querySelector('[data-mochi="' + k + '"]');
        const far = q('foot-far'), shoeFar = q('shoe-far'), legs = q('legs'), body = q('body');
        const th = TIP_DEG * tip * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th);
        const rot = (p, o) => { const x = p.x - o.x, y = p.y - o.y; return { x: o.x + x * c + y * sn, y: o.y - x * sn + y * c }; };   // 等於 SVG 的 rotate(−角度, 腳尖)
        const pre = (el, t) => { if (el) el.setAttribute('transform', t + ' ' + (el.getAttribute('transform') || '')); };
        const toeOf = (b) => ({ x: b.x + b.width * .08, y: b.y + b.height });
        const R = (o) => 'rotate(' + (-TIP_DEG * tip).toFixed(2) + ' ' + o.x.toFixed(1) + ' ' + o.y.toFixed(1) + ')';
        let d = { x: 0, y: 0 };
        if (legs) {
            const b = legs.getBBox();
            if (b.width) {
                const o = toeOf(b), top = { x: b.x + b.width / 2, y: b.y }, nt = rot(top, o);
                d = { x: nt.x - top.x, y: nt.y - top.y };
                pre(legs, R(o));
            }
        }
        const fb = (shoeFar || far) && (shoeFar || far).getBBox();
        if (fb && fb.width) { const o = toeOf(fb); pre(far, R(o)); pre(shoeFar, R(o)); }
        const T = 'translate(' + d.x.toFixed(2) + ' ' + d.y.toFixed(2) + ')';
        const keep = new Set([far, shoeFar, legs].filter(Boolean));
        Array.from(g.children).forEach(el => {
            if (el.getAttribute('data-mochi') === 'shadow' || el.tagName.toLowerCase() === 'defs') return;
            if (el === body) { Array.from(body.children).forEach(x => { if (!keep.has(x)) pre(x, T); }); return; }
            if (!keep.has(el)) pre(el, T);
        });
    }

    const OBJ_KEY = 'motion_ai_lab_objects_v1';
    let objLib = {};
    try { objLib = JSON.parse(W.localStorage.getItem(OBJ_KEY) || '{}') || {}; } catch (e) { objLib = {}; }
    const objCache = new Map();
    const blockArt = new Map(), blockArtBusy = new Set();   // 積木家具播放用的圖（名字 → { png, src }），見 ensureBlockArt
    let objSeq = 0, lastObjs = [];
    function objStore() { try { W.localStorage.setItem(OBJ_KEY, JSON.stringify(objLib)); return true; } catch (e) { say('物件存不進去（瀏覽器空間滿了？）：' + e.message, true); return false; } }
    // 外來 SVG 消毒（物件、手上道具共用）：拿掉 script、foreignObject、on* 屬性、javascript: 連結；
    //   strict（道具，模型畫的）再拿掉 <style>（畫在頁面裡的 SVG，style 會套到整頁）、外部圖片和連結、會改 href／on* 的 animate／set
    function scrubSvg(root, strict) {
        root.querySelectorAll('script,foreignObject' + (strict ? ',style,iframe,a,audio,video' : '')).forEach(e => e.remove());
        root.querySelectorAll('*').forEach(e => [...e.attributes].forEach(a => { if (/^on/i.test(a.name) || (/href$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) e.removeAttribute(a.name); }));
        if (!strict) return;
        root.querySelectorAll('animate,set,animateTransform,animateMotion').forEach(e => { if (/href|^on/i.test(e.getAttribute('attributeName') || '')) e.remove(); });
        root.querySelectorAll('*').forEach(e => [...e.attributes].forEach(a => {
            if (/href$/i.test(a.name)) { if (!/^\s*(#|data:image\/)/i.test(a.value)) e.removeAttribute(a.name); }
            else if (/url\(\s*['"]?(?!#)/i.test(a.value)) e.removeAttribute(a.name);
        }));
    }
    function parseObj(name) {
        if (objCache.has(name)) return objCache.get(name);
        const txt = objLib[name];
        if (!txt) return null;
        let r;
        try {
            const doc = new DOMParser().parseFromString(txt, 'image/svg+xml'), root = doc.documentElement;
            if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw Error('不是 SVG 檔');
            scrubSvg(root, false);
            let vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
            if (vb.length !== 4 || vb.some(v => !isFinite(v))) vb = [0, 0, parseFloat(root.getAttribute('width')) || 400, parseFloat(root.getAttribute('height')) || 400];
            // 積木家具：存的只有外框、座位點、清單（data-blocks）；圖貼 blockArt 那張，還沒投影好就先空著、背景去做
            const blocksTxt = root.getAttribute('data-blocks');
            if (blocksTxt) {
                const art = blockArt.get(name);
                if (art && art.src === blocksTxt) {
                    const im = doc.createElementNS('http://www.w3.org/2000/svg', 'image'), bx = art.box || vb;
                    [['x', bx[0]], ['y', bx[1]], ['width', bx[2]], ['height', bx[3]], ['preserveAspectRatio', 'none'], ['href', art.png], ['data-lab-block', '1']].forEach(([k, v]) => im.setAttribute(k, v));
                    root.insertBefore(im, root.firstChild);
                } else { blockArt.delete(name); ensureBlockArt(name, blocksTxt); }
            }
            const door = root.querySelector('[data-part="door"]');
            let hinge = null, blockDoors = [];
            if (blocksTxt) { try { const bs = JSON.parse(blocksTxt); blockDoors = [...new Set((bs.parts || []).filter(o => o && o.door != null && bs.doors && bs.doors[o.door]).map(o => String(o.door)))]; } catch (e) { blockDoors = []; } }
            if (door) {
                door.setAttribute('data-lab-door', '1');
                const hv = (door.getAttribute('data-hinge') || 'left').trim();
                const xy = hv.split(/[\s,]+/).map(Number);
                hinge = (xy.length === 2 && xy.every(isFinite)) ? xy : (hv === 'right' ? 'right' : 'left');
            }
            const seatEl = root.querySelector('[data-anchor="seat"]');
            let seat = null, seatFace = null;
            if (seatEl) {
                const sx = parseFloat(seatEl.getAttribute('cx') || seatEl.getAttribute('x')), sy = parseFloat(seatEl.getAttribute('cy') || seatEl.getAttribute('y'));
                if (isFinite(sx) && isFinite(sy)) seat = [sx, sy];
                // 坐上去面向哪（給動作模型，不然坐上去那格它會自己亂換面）：座位圈可寫 data-face；積木家具照靠哪面牆推——
                //   房間鏡頭從前面看，靠左牆的正面（z＝d）朝畫面右、靠右牆朝畫面左、靠後牆朝鏡頭
                seatFace = seatEl.getAttribute('data-face');
                if (!seatFace && blocksTxt) { try { seatFace = { leftWall: 'right', rightWall: 'left', back: 'front' }[JSON.parse(blocksTxt).place || 'back'] || null; } catch (e) { seatFace = null; } }
                seatEl.remove();
            }
            const anchors = Object.create(null);
            if (seat) anchors.seat = seat;
            root.querySelectorAll('circle[data-anchor]').forEach(el => {
                const name = el.getAttribute('data-anchor');
                const point = ['cx','cy'].map(k=>parseFloat(el.getAttribute(k)));
                if (/^[\w-]{1,24}$/.test(name) && point.every(Number.isFinite)) anchors[name] = point;
                el.remove();
            });
            const pre = 'mo' + (++objSeq) + '-', ids = [];
            root.querySelectorAll('[id]').forEach(e => { ids.push(e.id); e.id = pre + e.id; });
            const ser = new XMLSerializer();
            const take = (nodes) => nodes.map(n => ser.serializeToString(n)).join('');
            const fronts = [...root.querySelectorAll('[data-layer="front"]')];
            let front = take(fronts); fronts.forEach(e => e.remove());
            let back = take([...root.childNodes]);
            ids.forEach(id => { const re = (s) => s.split('url(#' + id + ')').join('url(#' + pre + id + ')').split('"#' + id + '"').join('"#' + pre + id + '"'); front = re(front); back = re(back); });
            r = { vb, back, front, door: !!door || blockDoors.length > 0, blockDoors, hinge, seat, seatFace, anchors };
        } catch (e) { console.warn('[MotionLab] 物件讀不了', name, e); r = { err: e.message }; }
        objCache.set(name, r);
        return r;
    }
    function sampleObj(keys, u) {
        let i = keys.length - 1;
        for (let j = 0; j < keys.length; j++) if (keys[j].t <= u) i = j;
        const a = keys[i], b = keys[(i + 1) % keys.length];
        let span = (b.t - a.t + 1) % 1; if (span <= 0) span = 1;
        const w = keys.length === 1 ? 0 : sm(clamp(((u - a.t + 1) % 1) / span, 0, 1));
        const L = (k, d) => num(a, k, d) + (num(b, k, d) - num(a, k, d)) * w;
        return { x: L('x', 0), y: L('y', 0), s: L('s', 1), rot: L('rot', 0), open: clamp(L('open', 0), 0, 1) };
    }
    // 衣櫥坐姿的屁股比腳底高多少（舞台腳底線 370）：量法同房間工作台 seatYOf（側面坐椅子那張椅子圖的 y＋715×0.2），量不到用 36
    const sitDrops = {};
    function sitDrop(c) {
        const k = (c && c.spec && c.spec.id) || 'x';
        if (sitDrops[k] == null) {
            let v = 36;
            try { const m = c.frame({ motion: 'sitSide', view: 'side', t: 2 }).match(/data-mochi="chair"><image[^>]*? y="([-\d.]+)"/); if (m) v = 370 - (+m[1] + 715 * 0.2); } catch (e) { /* 量不到用預設 */ }
            sitDrops[k] = clamp(v, 0, 90);
        }
        return sitDrops[k];
    }
    function rideAt(tr, u) { let r = null; for (const k of tr.keys) { if (k.t > u) break; if (k.ride) r = k.ride; } return r && r !== 'none' ? r : null; }
    // 這一刻每個物件在哪（frame 用，也給拖拉的圓點用）
    function placeObjs(m, u, CX, GROUND) {
        return (m.objects || []).map((o, n) => {
            const P = parseObj(o.name); if (!P || P.err) return null;
            const s = sampleObj(o.keys, u);
            const my = clamp(s.y, -260, 200), sc = clamp(s.s, .2, 4) * clamp(1 + my * 0.0015, .6, 1.3);
            const bx = P.vb[0] + P.vb[2] / 2, by = P.vb[1] + P.vb[3];
            const gx = CX + clamp(s.x, -700, 700), gy = GROUND + my;
            const tf = 'translate(' + gx.toFixed(1) + ',' + gy.toFixed(1) + ') scale(' + sc.toFixed(3) + ') rotate(' + s.rot.toFixed(1) + ') translate(' + (-bx) + ',' + (-by) + ')';
            const seatW = P.seat ? { x: gx + (P.seat[0] - bx) * sc, y: gy + (P.seat[1] - by) * sc } : null;
            return { n, name: o.name, P, s, tf, y: my, gx, gy, seatW };
        }).filter(Boolean);
    }

    const PROP_KEY = 'motion_ai_lab_props_v1';
    const catCoverSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-125 -106 257 157">
      <circle data-anchor="grip" cx="0" cy="0" r="1"/>
      <defs>
        <linearGradient id="tail-shade" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
          <stop stop-color="#364032"/><stop offset=".36" stop-color="#19231e"/><stop offset="1" stop-color="#101717"/>
        </linearGradient>
        <pattern id="tail-bars" width="21" height="46" patternUnits="userSpaceOnUse" patternTransform="rotate(19)">
          <path d="M1 0h5v46H1zM9 0h2v46H9zM15 0h3v46h-3z" fill="#b4f64b"/>
          <path d="M19 0h1v46h-1z" fill="#658438"/>
        </pattern>
      </defs>
      <g data-cat-tail="">
        <path d="M92 16C119 16 135-3 127-23C120-40 100-41 96-29C93-19 103-14 110-19" fill="none" stroke="#121916" stroke-width="18" stroke-linecap="round"/>
        <path d="M92 16C119 16 135-3 127-23C120-40 100-41 96-29C93-19 103-14 110-19" fill="none" stroke="#aff34b" stroke-width="12" stroke-linecap="round" stroke-dasharray="4 5"/>
        <path d="M-101 0C-103-17-89-28-61-26L68-21C90-20 101-10 100 5C99 23 83 32 55 30L-69 27C-90 26-100 17-101 0Z"
          fill="url(#tail-shade)" stroke="#0c1510" stroke-width="4"/>
        <path d="M-101 0C-103-17-89-28-61-26L68-21C90-20 101-10 100 5C99 23 83 32 55 30L-69 27C-90 26-100 17-101 0Z" fill="url(#tail-bars)" opacity=".72"/>
        <path d="M-90-4C-87-15-75-19-53-18L65-14" fill="none" stroke="#ddff94" stroke-width="2.7" stroke-linecap="round" opacity=".72"/>
      </g>
      <g data-cat-mark="" transform="translate(87 -67)">
        <path d="M-22-3L-24-25L-9-16Q0-18 9-16L24-25L22-3Q23 16 0 20Q-23 16-22-3Z" fill="#19201e" stroke="#b5fa49" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M-13-5l6 6m0-6l-6 6m20-6l6 6m0-6l-6 6M-13 6Q0 15 13 6Q9 18 0 18Q-9 18-13 6Z" fill="none" stroke="#b5fa49" stroke-width="1.7" stroke-linecap="round"/>
        <path d="M-7 10v4m7-2v4m7-6v4" stroke="#b5fa49" stroke-width="1.2"/>
        <text x="0" y="34" text-anchor="middle" font-family="monospace" font-size="13" font-weight="bold" fill="#b5fa49">404</text>
      </g>
      <g data-cat-noise="" fill="#c1ff62"><path d="M-112-15h15v3h-15zM-121-5h12v4h-12zM91 26h21v3H91zM100 32h13v2h-13zM116-26h7v3h-7z"/></g>
    </svg>`;
    let propLib = {};
    try { propLib = JSON.parse(W.localStorage.getItem(PROP_KEY) || '{}') || {}; } catch (e) { propLib = {}; }
    propLib[CAT_COVER] ??= catCoverSvg;
    propLib[LEAF_COVER] ??= `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-36 -22 72 44">
      <circle data-anchor="grip" cx="0" cy="0" r="1"/>
      <path d="M-33 11C-22-17 6-23 32-14C25 11-4 25-27 14Z" fill="#71a653" stroke="#376538" stroke-width="3" stroke-linejoin="round"/>
      <path d="M-34 17Q-12 1 20-10M-13 5L-10-7M1-2L8 6" fill="none" stroke="#376538" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
    // 現成道具：程式內建、不叫模型畫。每次載入都用這裡的版本（改了這裡就全部跟著換），不能從道具庫刪。
    //   尺寸照預設小人量的：正面兩眼中心相距約 98、眼睛那組約 148 寬 46 高；側面眼睛約 29 寬，耳朵在眼睛後面約 85。
    const PRESET_PROPS = {
        '墨鏡': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -40 200 80" data-bind="eyes">
  <circle data-anchor="grip" cx="0" cy="0" r="1"/>
  <defs><linearGradient id="lens" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#454b58"/><stop offset="1" stop-color="#15171d"/></linearGradient></defs>
  <g data-view="front">
    <path d="M-80 -16L-96 -20M80 -16L96 -20" stroke="#221d1b" stroke-width="5" stroke-linecap="round"/>
    <path d="M-16 -10Q0 -17 16 -10" fill="none" stroke="#221d1b" stroke-width="5" stroke-linecap="round"/>
    <path d="M-80 -16Q-80 -27 -66 -27L-27 -27Q-14 -27 -14 -14Q-15 11 -32 20Q-48 27 -64 20Q-80 11 -80 -16Z" fill="url(#lens)" stroke="#221d1b" stroke-width="4" stroke-linejoin="round"/>
    <path d="M80 -16Q80 -27 66 -27L27 -27Q14 -27 14 -14Q15 11 32 20Q48 27 64 20Q80 11 80 -16Z" fill="url(#lens)" stroke="#221d1b" stroke-width="4" stroke-linejoin="round"/>
    <path d="M-68 -19L-54 -19L-68 3ZM28 -19L42 -19L28 3Z" fill="#fff" opacity=".35"/>
  </g>
  <g data-view="side">
    <path d="M2 -15L84 -9Q91 -8 91 -1L89 9" fill="none" stroke="#221d1b" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M-21 -21Q-8 -27 5 -21Q9 -2 1 16Q-10 25 -19 16Q-25 -2 -21 -21Z" fill="url(#lens)" stroke="#221d1b" stroke-width="4" stroke-linejoin="round"/>
    <path d="M-15 -16L-7 -17L-15 0Z" fill="#fff" opacity=".35"/>
  </g>
</svg>`,
        '滑雪護目鏡': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-130 -40 260 80" data-bind="eyes" data-over-hair="1">
  <circle data-anchor="grip" cx="0" cy="0" r="1"/>
  <defs><linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc163"/><stop offset=".5" stop-color="#ef6a3f"/><stop offset="1" stop-color="#6b4fc4"/></linearGradient></defs>
  <g data-view="front">
    <path d="M-113 -9L-82 -13L-82 9L-113 7ZM113 -9L82 -13L82 9L113 7Z" fill="#d2453a" stroke="#8a2a23" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="-87" y="-33" width="174" height="64" rx="27" fill="#2b2b31" stroke="#141417" stroke-width="3"/>
    <path d="M-78 -2Q-78 -25 -55 -25L55 -25Q78 -25 78 -2Q78 22 55 22L18 22Q8 10 0 10Q-8 10 -18 22L-55 22Q-78 22 -78 -2Z" fill="url(#gl)"/>
    <path d="M-60 -18L-28 -18L-52 12Z" fill="#fff" opacity=".4"/>
  </g>
  <g data-view="side">
    <path d="M8 -11L146 -4L146 11L8 9Z" fill="#d2453a" stroke="#8a2a23" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M-26 -24Q-26 -32 -16 -32L10 -30Q18 -29 18 -20L18 18Q18 27 10 27L-16 28Q-26 28 -26 20Z" fill="#2b2b31" stroke="#141417" stroke-width="3" stroke-linejoin="round"/>
    <path d="M-29 -24Q-22 -2 -29 22Q-21 23 -19 20Q-14 -2 -19 -22Q-22 -26 -29 -24Z" fill="url(#gl)"/>
  </g>
  <g data-view="back">
    <path d="M-110 -10Q0 4 110 -10L110 6Q0 20 -110 6Z" fill="#d2453a" stroke="#8a2a23" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="-17" y="-6" width="34" height="21" rx="5" fill="#2b2b31"/>
  </g>
</svg>`,
        '滑雪板': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-92 -18 176 54" data-bind="foot" data-pair="1">
  <circle data-anchor="grip" cx="0" cy="0" r="1"/>
  <g data-view="front back">
    <path d="M-16 -3L16 -3L19 25Q0 35 -19 25Z" fill="#2f7fd1" stroke="#16345c" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M-3 -2L3 -2L4 28L-4 28Z" fill="#fff" opacity=".75"/>
  </g>
  <g data-view="side">
    <path d="M77 -1L-64 -1Q-80 -2 -88 -14Q-91 -8 -85 -2Q-77 7 -60 7L77 7Q81 7 81 3Q81 -1 77 -1Z" fill="#2f7fd1" stroke="#16345c" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M-60 3L74 3" stroke="#fff" stroke-width="2" opacity=".75"/>
    <rect x="-17" y="-7" width="34" height="8" rx="3" fill="#33363c"/>
  </g>
</svg>`,
        '雪杖': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -26 28 104" data-bind="hand" data-pair="1" data-under="1">
  <circle data-anchor="grip" cx="0" cy="-6" r="1"/>
  <path d="M0 -10L0 74" stroke="#8e98a3" stroke-width="4" stroke-linecap="round"/>
  <rect x="-5.5" y="-24" width="11" height="22" rx="5" fill="#d2453a" stroke="#8a2a23" stroke-width="2"/>
  <ellipse cx="0" cy="62" rx="10" ry="3.5" fill="none" stroke="#33363c" stroke-width="2.5"/>
</svg>`
    };
    Object.assign(propLib, PRESET_PROPS);
    const propCache = new Map();
    let propSeq = 0;
    function propStore() { try { W.localStorage.setItem(PROP_KEY, JSON.stringify(propLib)); return true; } catch (e) { say('道具存不進去（瀏覽器空間滿了？）：' + e.message, true); return false; } }
    function parseProp(name) {
        if (propCache.has(name)) return propCache.get(name);
        const txt = propLib[name];
        if (!txt) return null;
        let r;
        try {
            const doc = new DOMParser().parseFromString(txt, 'image/svg+xml'), root = doc.documentElement;
            if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw Error('不是 SVG 檔');
            scrubSvg(root, true);
            let vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
            if (vb.length !== 4 || vb.some(v => !isFinite(v))) vb = [0, 0, parseFloat(root.getAttribute('width')) || 80, parseFloat(root.getAttribute('height')) || 80];
            let grip = [vb[0] + vb[2] / 2, vb[1] + vb[3]];
            const gripEl = root.querySelector('[data-anchor="grip"]');
            if (gripEl) {
                const gx = parseFloat(gripEl.getAttribute('cx') || gripEl.getAttribute('x')), gy = parseFloat(gripEl.getAttribute('cy') || gripEl.getAttribute('y'));
                if (isFinite(gx) && isFinite(gy)) grip = [gx, gy];
                gripEl.remove();
            }
            // 東西自己帶綁法（寫在 <svg> 上）：放進哪個動作、哪個角色、從整套委託沿用、模型畫的，綁法都照這一份
            //   data-bind＝hand／head／eyes／foot／waist；data-pair="1"＝左右各一個（雪杖、滑雪板）；
            //   data-under="1"＝畫在綁點底下（拳頭握著杖、鞋踩在板上）；data-over-hair="1"＝蓋在瀏海上（護目鏡）
            const bind = { anchor: root.getAttribute('data-bind') || '', pair: root.getAttribute('data-pair') === '1',
                under: root.getAttribute('data-under') === '1', overHair: root.getAttribute('data-over-hair') === '1' };
            // 分面畫：data-view="front"／"side"／"back"（可寫多個，空白隔開），只顯示現在那一面；沒標的哪一面都畫
            const views = new Set([...root.querySelectorAll('[data-view]')].flatMap(e => e.getAttribute('data-view').split(/\s+/)));
            const lids = [...root.querySelectorAll('[data-part="lid"]')];
            lids.forEach(e => e.setAttribute('data-lab-lid', '1'));
            const pre = 'hp' + (++propSeq) + '-', ids = [];
            root.querySelectorAll('[id]').forEach(e => { ids.push(e.id); e.id = pre + e.id; });
            const ser = new XMLSerializer();
            let body = [...root.childNodes].map(n => ser.serializeToString(n)).join('');
            ids.forEach(id => { body = body.split('url(#' + id + ')').join('url(#' + pre + id + ')').split('"#' + id + '"').join('"#' + pre + id + '"'); });
            r = { vb, grip, body, lid: lids.length > 0, bind, views };
        } catch (e) { console.warn('[MotionLab] 道具讀不了', name, e); r = { err: e.message }; }
        propCache.set(name, r);
        return r;
    }
    // 道具這一刻：show 從那一格起算、瞬間換（像 face）；第一格之前＝跟第一格相反（第一格寫拿出來＝之前沒拿）
    function propShow(keys, u) {
        const ks = keys.filter(k => k.show != null);
        if (!ks.length) return 1;
        let v = 1 - ks[0].show;
        for (const k of ks) { if (k.t > u + 1e-9) break; v = k.show; }
        return v;
    }
    // open 前後兩格平滑接（同物件的 sampleObj）；播一次的動作在第一格前、最後一格後都停住，不會繞回去又合上
    function propOpen(keys, u, once, field = 'open') {
        const ks = keys.filter(k => k[field] != null);
        if (!ks.length) return 0;
        if (once || ks.length === 1) { if (u <= ks[0].t) return ks[0][field]; if (u >= ks[ks.length - 1].t) return ks[ks.length - 1][field]; }
        if (field !== 'open') {   // sampleObj 只補 open 那幾個欄位：其他欄位自己照前後兩格接
            let i = ks.length - 1; for (let j = 0; j < ks.length; j++) if (ks[j].t <= u + 1e-9) i = j;
            const a = ks[i], b = ks[(i + 1) % ks.length]; let span = (b.t - a.t + 1) % 1; if (span <= 0) span = 1;
            return a[field] + (b[field] - a[field]) * sm(clamp(((u - a.t + 1) % 1) / span, 0, 1));
        }
        return sampleObj(ks, u).open;
    }
    // 眼睛綁點：正面＝衣櫥那一組眼睛（data-mochi="eyes"，跟頭同一層、同一個歪頭）；側面＝臉那組裡的那隻眼
    //   （data-side-part="eye"；眼睛自己有表情縮放，所以位置換算到臉那一組，不拿眼睛當座標，不然眨眼會把鏡片壓扁）；
    //   背面看不到眼睛＝沿用同一個角色正面量到的位置（頭那層的座標跟正面眼睛那層一樣）。
    //   眨眼時那塊會變扁、中心往下跑：記住睜著時的中心，變扁就照舊用它。
    //   top＝頭髮頂（掀到頭上要停在眼睛到頭頂之間），換到同一層座標。
    const eyeMemo = new Map();
    function eyeSpot(p, g) {
        const who = (p.i ? chars.b : chars.a)?.spec?.id || String(p.i);
        const local = (from, to, x, y) => new DOMPoint(x, y).matrixTransform(to.getScreenCTM().inverse().multiply(from.getScreenCTM()));
        const keep = (key, spot) => {
            const old = eyeMemo.get(key);
            if (old && spot.h < old.h * .8) return old;
            eyeMemo.set(key, spot);
            return spot;
        };
        if (p.view === 'side') {
            const face = g.querySelector('[data-mochi="side-face"]'), eye = face?.querySelector('[data-side-part="eye"]');
            const hair = g.querySelector('[data-mochi="side-hair"]');
            if (!eye) return null;
            const scalp = hair?.querySelector('[data-side-hair="scalp"]') || hair;
            const b = eye.getBBox(), c = local(eye, face, b.x + b.width / 2, b.y + b.height / 2);
            const top = scalp ? local(scalp, face, 0, scalp.getBBox().y).y : c.y - 150;
            return { el: face, under: face, hair: hair || face, ...keep(who + ':side', { x: c.x, y: c.y, h: b.height, top }) };
        }
        if (p.view === 'back') {
            const head = g.querySelector('[data-mochi="head"]'), hair = g.querySelector('[data-mochi="head-hair"]');
            if (!head) return null;
            const front = eyeMemo.get(who + ':front'), b = head.getBBox();
            const spot = front || { x: b.x + b.width / 2, y: b.y + b.height * .68, top: b.y };
            return { el: head, under: null, hair: hair || head, ...spot };
        }
        const eyes = g.querySelector('[data-mochi="eyes"]'), hair = g.querySelector('[data-mochi="head-hair"]');
        if (!eyes) return null;
        const b = eyes.getBBox();
        const top = hair ? local(hair, eyes, 0, hair.getBBox().y).y : b.y - 110;
        return { el: eyes, under: eyes, hair: hair || eyes, ...keep(who + ':front', { x: b.x + b.width / 2, y: b.y + b.height / 2, h: b.height, top }) };
    }
    // 腳綁點（跟拖拉圓點找腳同一套：動作把腳搬到別層時用那層，不然照衣櫥的鞋、腿）
    function footElOf(i, n, face) {
        const g = svg.querySelector('g[data-who="' + i + '"]'); if (!g) return null;
        const q = k => g.querySelector('[data-mochi="' + k + '"]');
        const moved = k => svg.querySelector('[data-limb-layer="' + [i, 'feet', k].join('-') + '"]');
        const L = q('legs'), side = face === 'left' || face === 'right', index = face === 'back' ? 1 - n : n;
        if ([0, 1].some(k => moved(k))) return moved(n) || (side ? q(index ? 'foot-far' : 'legs') :
            g.querySelector('[data-foot="' + index + '"]') || g.querySelector('[data-cloth="shoe"]') || L);
        if (L?.querySelector('[data-foot]')) return L.querySelector('[data-foot="' + n + '"]');
        const shoes = g.querySelectorAll('[data-cloth="shoe"]'), skin = L?.firstElementChild;
        const nearSkin = side && !L && [...(q('body')?.children || [])].find(el => el.children.length === 6 && el.firstElementChild?.localName === 'path');
        return side ? (n ? q('foot-far') : L || nearSkin?.lastElementChild) :
            (shoes[g.querySelector('[data-back-shoes]') ? 1 - index : index] || skin?.children[index]);
    }
    // 每一格畫完人之後：找那隻拳頭，量它自己那層的位置、角度、大小（不含拳頭圖本身的左右翻），道具插在拳頭後面同一層
    //   → 拳頭在身體後面（側面遠手）道具也在後面；人整個鏡射、縮放、仰躺由外面那幾層一起帶。
    function drawProps(m, u, people) {
        (m.props || []).forEach((pr, n) => {
            if (!propShow(pr.keys, u)) return;
            const P = parseProp(pr.name), p = people.find(q => q.i === pr.who);
            if (!P || P.err || (!p && pr.anchor!=='furniture')) return;
            const g = p && svg.querySelector('g[data-who="' + p.i + '"]');
            let el, sibling, cx, cy, before = false, tilt = null;
            if (pr.anchor === 'eyes') {
                if (p.view === 'back' && !P.views.has('back')) return;   // 背面看不到戴在眼睛上的東西；有畫背面（護目鏡的帶子）才畫
                const spot = eyeSpot(p, g);
                if (!spot) return;
                const up = propOpen(pr.keys, u, m.loop === 'once', 'up');
                el = spot.el;
                cx = spot.x + (p.view === 'side' ? 14 * up : 0);
                // 掀到頭上＝停在眼睛到頭頂之間靠在頭髮上；側面鏡腳順著頭形往後下方，不往上翹
                cy = spot.y + (spot.top - spot.y) * (p.view === 'side' ? .42 : .5) * up;
                tilt = { rot: p.view === 'side' ? 10 * up : 0, sy: 1 - .15 * up };
                // 戴著＝畫在瀏海底下（瀏海蓋一點鏡框才像戴著）；掀上去、護目鏡、背面＝蓋在頭髮上
                sibling = !spot.under || P.bind.overHair || up >= .5 ? spot.hair : spot.under;
            } else if (pr.anchor === 'foot') {
                el = footElOf(p.i, pr.hand, p.face);
                if (!el) return;
                const bb = el.getBBox();
                cx = bb.x + bb.width / 2; cy = bb.y + bb.height;   // 鞋底中間
                sibling = el; before = pr.layer !== 'front';       // 預設踩在上面：板子畫在腳底下
            } else if (pr.anchor === 'furniture') {
                const object = lastObjs.find(o=>o.name===pr.target);
                if (!object) return;
                const groups = [...svg.querySelectorAll('g[data-obj="'+object.n+'"]')];
                el = groups[0];
                sibling = pr.layer === 'back' ? el : pr.layer === 'front' ?
                    groups.find(group=>group.dataset.front) || [...svg.querySelectorAll('g[data-who]')].at(-1) || el : el;
                const [x,y,w,h] = object.P.vb;
                [cx,cy] = object.P.anchors[pr.point] || [x+w/2,y+h/2];
            } else {
                const hand = pr.anchor !== 'head' && pr.anchor !== 'waist';
                const index = p.face === 'back' ? 1-pr.hand : pr.hand;
                if (hand) {
                    const handSelector = '[data-mochi="fist-'+(index ? 'right' : 'left')+'"]';
                    el = g?.querySelector(handSelector) ||
                        svg.querySelector('[data-limb-layer="'+p.i+'-fists-'+pr.hand+'"] '+handSelector);
                } else if (pr.anchor === 'head') el = g?.querySelector('[data-mochi="head"]');
                else el = g?.querySelector('[data-mochi="torso"]') || g?.querySelector('[data-mochi="body"]');
                if (!el) return;
                if (pr.anchor === 'waist' && pr.name === LEAF_COVER) {
                    // 腰線與衣櫥切分上下身的位置共用，腳與褲管不參與定位。
                    const model = p.i ? chars.b.M : chars.a.M;
                    const waist = p.view === 'side' ? model.sidePieces() : model.pieces();
                    if (!waist) return;
                    cx = waist.cx ?? model.D.body[0].x;
                    cy = waist.w + 15;
                    if (p.view === 'side') {
                        // 側面底圖朝左。由輪廓前緣往內留一段，讓葉子搭在身上。
                        const outline = model.sidePieces(cy - waist.w + (pr.dy || 0))?.upper;
                        if (outline) cx = Math.min(outline[0][0].x, outline.at(-1)[3].x) + 22;
                    }
                } else {
                    const bb = el.getBBox();
                    cx = bb.x + bb.width / 2;
                    cy = bb.y + bb.height * (hand ? .5 : pr.anchor==='head' ? .08 : .83);
                }
                sibling = pr.layer ? g : el;
                before = hand && !pr.layer && P.bind.under;   // 雪杖這類：拳頭握在杖外面
            }
            if (!el || !sibling?.parentNode?.getScreenCTM) return;
            const T = sibling.parentNode.getScreenCTM().inverse().multiply(el.getScreenCTM());
            let transform = T.translate(cx+(pr.dx || 0),cy+(pr.dy || 0));
            if (tilt) transform = transform.rotate(tilt.rot).scale(1, tilt.sy);
            transform = transform.scale(pr.s || 1).translate(-P.grip[0],-P.grip[1]);
            const open = propOpen(pr.keys, u, m.loop === 'once');
            const wrap = D.createElementNS(svg.namespaceURI, 'g');
            wrap.setAttribute('data-prop', n);
            wrap.setAttribute('transform','matrix('+[transform.a,transform.b,transform.c,transform.d,transform.e,transform.f].join(' ')+')');
            wrap.innerHTML = P.body;
            if (P.views.size) wrap.querySelectorAll('[data-view]').forEach(e => {
                if (!e.getAttribute('data-view').split(/\s+/).includes(p?.view || 'front')) e.remove();
            });
            const tail = wrap.querySelector('[data-cat-tail]');
            if (tail) {
                const sweep = 1 - open, flicker = Math.floor(u * 115) % 5;
                tail.setAttribute('transform','translate('+92*sweep+' '+9*sweep+') rotate('+12*sweep+')');
                const mark = wrap.querySelector('[data-cat-mark]'), noise = wrap.querySelector('[data-cat-noise]');
                mark.setAttribute('opacity', flicker === 0 && open < .9 ? '.46' : '1');
                noise.setAttribute('opacity', flicker === 1 || flicker === 3 ? '.95' : '.18');
                noise.setAttribute('transform','translate('+((flicker-2)*3)+' 0)');
            }
            if (pr.layer === 'back' || before) sibling.before(wrap);
            else sibling.after(wrap);
            const flips = [];
            wrap.querySelectorAll('[data-lab-lid]').forEach(lid => {
                const flip = lid.getAttribute('data-open') === 'flip';
                const hv = (lid.getAttribute('data-hinge') || '').trim(), xy = hv.split(/[\s,]+/).map(Number);
                let hx, hy;
                if (xy.length === 2 && xy.every(isFinite)) { hx = xy[0]; hy = xy[1]; }
                else { const b = lid.getBBox(); hx = hv === 'right' ? b.x + b.width : hv === 'left' ? b.x : b.x + b.width / 2; hy = b.y + b.height; }
                const was = lid.getAttribute('transform') || '';
                if (flip) { lid.setAttribute('transform', 'translate(0 ' + hy + ') scale(1 ' + Math.max(.001, Math.abs(1 - 2 * open)).toFixed(3) + ') translate(0 ' + (-hy) + ') ' + was); flips.push(lid); }
                else {
                    const rv = lid.getAttribute('data-open-rot'), deg = rv != null && Number.isFinite(+rv) ? +rv : (hv === 'right' ? 110 : -110);
                    lid.setAttribute('transform', 'rotate(' + (deg * open).toFixed(1) + ' ' + hx + ' ' + hy + ') ' + was);
                }
            });
            wrap.querySelectorAll('[data-when]').forEach(e => {
                const w = e.getAttribute('data-when'), hard = flips.some(l => l.contains(e)), o = hard ? (open > .5 ? 1 : 0) : open;
                const a = w === 'open' ? o : w === 'closed' ? 1 - o : 1;
                const o0 = e.getAttribute('opacity'), base = o0 != null && Number.isFinite(+o0) ? +o0 : 1;
                e.setAttribute('opacity', (clamp(a, 0, 1) * base).toFixed(3));
                if (a <= .001) e.setAttribute('visibility', 'hidden');
            });
        });
    }

    // ── 照搬 MOTION_AI_LAB.js 第 2146～2147 行：螢幕座標換成畫布座標（睡覺字、道具用）
    const toSvg = (x, y) => { const p = svg.createSVGPoint(); p.x = x; p.y = y; return p.matrixTransform(svg.getScreenCTM().inverse()); };
    const linInv = (M, dx, dy) => { const det = M.a * M.d - M.b * M.c; return det ? { x: (M.d * dx - M.c * dy) / det, y: (-M.b * dx + M.a * dy) / det } : { x: 0, y: 0 }; };

    // ── 照搬 MOTION_AI_LAB.js 第 2480～3034 行：睡覺字、擺手腳的圖層、腿和褲管、牽手、搭對方
    function drawSleepLetters(g, u) {
        const head = g.querySelector('[data-mochi="head"]');
        if (!head) return;
        const box = head.getBoundingClientRect(), anchor = toSvg(box.left + box.width * .65, box.top);
        const letters = D.createElementNS(svg.namespaceURI, 'g');
        letters.setAttribute('data-sleep-letters', '');
        letters.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < 3; i++) {
            const phase = (u + i / 3) % 1;
            const z = D.createElementNS(svg.namespaceURI, 'text');
            z.textContent = phase < .6 ? 'z' : 'Z';
            z.setAttribute('x', anchor.x + 36 * phase);
            z.setAttribute('y', anchor.y - 3 - 54 * phase);
            z.setAttribute('font-size', 14 + 13 * phase);
            z.setAttribute('font-weight', 'bold');
            z.setAttribute('fill', '#57546c');
            z.setAttribute('opacity', Math.min(1, phase * 9, (1 - phase) * 6));
            letters.append(z);
        }
        g.after(letters);
    }
    function arrangePose(g, pose, face) {
        const part = name => g.querySelector('[data-mochi="' + name + '"]');
        if (pose.fists.some(f => f.behindHead)) {
            const head = part('side-hair-back') || part('head-back') || part('head');
            if (head) pose.fists.forEach((f, i) => {
                const hand = part(i ? 'fist-right' : 'fist-left');
                if (f.behindHead && hand) head.before(hand.closest('[data-mochi="fist-far"]') || hand);
            });
        }
        if (face === 'front' && ['left', 'right'].includes(pose.footFront)) {
            const legs = part('legs'), skin = legs?.firstElementChild;
            if (skin?.childElementCount === 4) {
                const paths = Array.from(skin.children), shoes = legs.querySelectorAll('[data-cloth="shoe"]');
                const top = pose.footFront === 'left' ? 0 : 1;
                for (const i of [1 - top, top]) {
                    const foot = D.createElementNS(svg.namespaceURI, 'g');
                    foot.dataset.foot = i;
                    foot.append(paths[i], paths[i + 2]);
                    if (shoes[i]) foot.append(shoes[i]);
                    legs.append(foot);
                }
            }
        }
        if (!pose.tilt) return;
        const group = D.createElementNS(svg.namespaceURI, 'g');
        group.dataset.tilt = '';
        const shadow = part('shadow');
        const parts = Array.from(g.children).filter(el => el !== shadow && el.localName !== 'defs');
        group.append(...parts);
        g.append(group);
        const cx = face === 'front' || face === 'back' ? 190 : 198;
        const drop = 100 * Math.abs(Math.sin(pose.tilt * Math.PI / 180));
        group.setAttribute('transform', 'translate(0 ' + drop + ') rotate(' + pose.tilt + ' ' + cx + ' 195)');
        if (shadow) shadow.setAttribute('rx', Number(shadow.getAttribute('rx')) + drop * .9);
    }
    // 衣櫥把皮膚的外框與填色分兩遍畫。取出同一隻腳的兩條路徑，鞋與膝蓋沿用原圖。
    function footLayers(g, side, n, sit, ankleOnly = false) {
        const q = key => g.querySelector('[data-mochi="' + key + '"]');
        const body = q('body'), legs = q('legs');
        if (!body) return [];
        const pair = (group, index) => {
            const paths = group?.children;
            return paths ? [paths[index], paths[index + paths.length / 2]] : [];
        };
        if (side) {
            const tube = q('side-leg-far');
            if (n === 1) return [q('foot-far'), q('shoe-far'), ankleOnly ? null : tube?.parentNode.hasAttribute('filter') ? tube.parentNode : tube];
            if (legs) {
                // 衣櫥會在腰身裡補畫一次近鞋；搬出原鞋時一起移除那份複本。
                const torso = q('torso'), copy = torso?.querySelector(':scope > g[transform]:has([data-side-cloth], [data-mochi="side-leg-near"]):not([data-mochi])');
                const nearTube = q('side-leg-near');
                if (ankleOnly) return [legs, ...Array.from(copy?.children || []).filter(el => el !== nearTube)];
                if (copy && !nearTube) copy.remove();
                else if (copy) for (const el of [...copy.children]) if (el !== nearTube) el.remove();
                return [legs, nearTube];
            }
            const skin = [...body.children].find(el => el.localName === 'g' && el.children.length === 6 && el.firstElementChild?.localName === 'path');
            if (!skin) return [];
            const shoe = [];
            for (let el = skin.nextElementSibling; el && !el.hasAttribute('data-mochi'); el = el.nextElementSibling) shoe.push(el);
            return [...pair(skin, 2), ...shoe];
        }
        const grouped = legs?.querySelector('[data-foot="' + n + '"]');
        if (grouped) return [grouped];
        const skin = legs?.firstElementChild || [...body.children].filter(el => el.localName === 'g' && el.firstElementChild?.localName === 'path' && !el.attributes.length).at(-1);
        const shoes = body.querySelectorAll('[data-cloth="shoe"]');
        const shoe = shoes[body.querySelector('[data-back-shoes]') ? 1 - n : n];
        const knees = body.querySelector('[data-cloth="knees"] > g');
        const skinPaths = pair(skin, !legs && sit < .5 ? n + 2 : n);
        return ankleOnly ? [...skinPaths, shoe] : [...skinPaths, ...pair(knees, n), shoe, body.querySelector('[data-pant-leg="' + n + '"]')];
    }

    function bendTrouserLeg(tube, worldTurn, angle) {
        // 衣櫥褲管有兩條重疊的腿線（外框、布色），以及褲口的外框、填色和反摺線。
        const paths = tube.querySelectorAll(':scope > path');
        if (paths.length !== 5) return;
        const [outline, cuffOutline, fabric, cuff, seam] = paths;
        const basis = tube.getScreenCTM(), local = basis.inverse().multiply(worldTurn).multiply(basis);
        const start = outline.getPointAtLength(0);
        const join = outline.getPointAtLength(outline.getTotalLength()).matrixTransform(local);
        const transform = 'matrix(' + [local.a,local.b,local.c,local.d,local.e,local.f].join(' ') + ')';
        for (const piece of [cuffOutline, cuff, seam]) piece.setAttribute('transform', transform);

        // 褲頭固定在胯下，褲腳沿著翻起的鞋口回彎。側面衣櫥的原始座標一律朝左。
        const bend = Math.max(0, Math.sin(angle * Math.PI / 180));
        const width = Number(fabric.getAttribute('stroke-width'));
        const kneeX = (start.x + join.x) / 2 - (Math.abs(join.x - start.x) / 2 + width * .28) * bend;
        const kneeY = (start.y + join.y) / 2 + (Math.abs(join.y - start.y) / 2 + width * .35) * bend;
        const d = 'M' + start.x + ' ' + start.y + ' Q' + kneeX + ' ' + kneeY + ' ' + join.x + ' ' + join.y;
        outline.setAttribute('d', d); fabric.setAttribute('d', d);
        // 遠腿有壓暗濾鏡，讓濾鏡框也包含旋轉後的褲口。
        const bounds = tube.querySelector(':scope > rect');
        if (bounds) {
            const b = tube.getBBox(), pad = width / 2 + 2;
            bounds.setAttribute('x', b.x - pad); bounds.setAttribute('y', b.y - pad);
            bounds.setAttribute('width', b.width + 2 * pad); bounds.setAttribute('height', b.height + 2 * pad);
        }
    }

    function turnAnkles(g, pose, face, model) {
        const side = face === 'left' || face === 'right';
        pose.feet.forEach((foot, i) => {
            const tipAngle = side && pose.tip > .01 ? TIP_DEG * pose.tip : 0;
            let rotation = clamp(foot.rot + tipAngle, ...ankleLimits(face)) - tipAngle;
            if (side && hasLegRig(foot) && !foot.plant) {
                const {angles} = solveLeg(model,side,i,pose);
                rotation += angles.knee-angles.hip;
            }
            if (face === 'front' && foot.plant) { const sp = solveLeg(model, side, i, pose).spread; if (sp && sp.tilt) rotation += sp.tilt; }   // 正面張腿：腳跟著腿往外轉
            if (!rotation) return;
            const index = face === 'back' ? 1 - i : i;
            const nodes = footLayers(g, side, index, pose.sit, true).filter(el => el && !['clipPath','defs','filter'].includes(el.localName));
            const skin = nodes[0];
            if (!skin) return;
            const outline = skin.querySelector('path') || skin;
            const box = outline.getBBox(), basis = outline.getScreenCTM();
            const x = box.x + box.width / 2, y = box.y + box.height * .25;
            const turn = svg.createSVGMatrix().translate(x,y).rotate(side || face === 'back' ? -rotation : rotation).translate(-x,-y);
            const world = basis.multiply(turn).multiply(basis.inverse());
            if (side && !hasLegRig(foot)) {
                const tube = g.querySelector('[data-mochi="side-leg-' + (i ? 'far' : 'near') + '"]');
                if (tube) bendTrouserLeg(tube, world, rotation);
            }
            for (const el of nodes) {
                const parent = el.parentNode.getScreenCTM();
                const t = parent.inverse().multiply(world).multiply(parent);
                el.setAttribute('transform', 'matrix(' + [t.a,t.b,t.c,t.d,t.e,t.f].join(' ') + ') ' + (el.getAttribute('transform') || ''));
                el.dataset.ankle = i;
            }
        });
    }

    // 把兩節固定長度的腿畫進原角色的衣服層。左／右側身的鏡射由整人外層處理。
    let seatSeq = 0;   // 正面張腿裁褲子那份 clipPath 的流水號（同 id 只認第一個）
    function drawLegRig(g, person) {
        const {pose,face,model} = person;
        const side = face==='right' || face==='left', body = g.querySelector('[data-mochi="body"]');
        if (!body) return;
        const frame = g.querySelector('[data-tilt]') || g;
        const kit = chars[person.i?'b':'a'], cloth = kit.W.MOCHI_CLOTHES;
        const outfit = kit.M.OUTFIT, bottom = cloth?.kinds.bottom[outfit.bottom];
        const skirt = side && bottom?.skirt && kit.M.ui.dress;
        const rigged = pose.feet.some(hasLegRig);
        if (!skirt && !rigged) return;
        const clothPaint = outfit.colors?.bottom && cloth?.recolorBottom ? cloth.recolorBottom(outfit.bottom,outfit.colors.bottom) || bottom : bottom;
        const toFrame = frame.getScreenCTM().inverse();
        const project = p => face === 'back' ? {x:2*model.body[0].x-p.x, y:p.y} : p;
        const point = p => p.x + ' ' + p.y;
        // 上衣（外套、T 恤）下襬最低那點（frame 座標）：正面往前的腿從這裡以下才蓋在外套上
        const hemY = side ? null : (() => {
            const tops = [...body.querySelectorAll('[data-cloth="top"]')]; if (!tops.length) return null;
            let m = -Infinity;
            for (const el of tops) { const b = el.getBBox(), M = toFrame.multiply(el.getScreenCTM());
                for (const x of [b.x, b.x + b.width]) m = Math.max(m, new DOMPoint(x, b.y + b.height).matrixTransform(M).y); }
            return isFinite(m) ? m : null;
        })();
        const spreadAny = !side && [0, 1].some(j => pose.feet[j] && pose.feet[j].plant && solveLeg(model, side, j, pose).spread);   // 正面有一隻張腿／旁抬
        for (const i of [1,0]) {
            const leg = solveLeg(model,side,i,pose);
            if (!leg.active && !skirt) continue;
            const index = face==='back'?1-i:i;
            const old = side ? body.querySelector('[data-mochi="side-leg-'+(i?'far':'near')+'"]') : null;
            const oldPaint = old?.querySelectorAll(':scope > path');
            const long = !!old || !!clothPaint?.long && kit.M.ui.dress;
            const footPieces = footLayers(g, side, index, rigged ? 0 : pose.sit, true).filter(Boolean);
            // 穿長褲又穿鞋、這隻腿有骨架：衣櫥原本的光腳（腳踝那塊膚色）和接腿的膚色補片本來就包在褲管、鞋子裡；
            //   骨架把褲管改畫在別處後它們會從褲管和鞋子中間露出一塊圓的皮膚 → 藏起來（只藏不刪，換姿勢重畫就回來）
            if (long && leg.active) {
                const shoeSel = '[data-cloth="shoe"], [data-mochi="shoe-far"], [data-side-cloth]';
                const shodHere = kit.M.ui.dress && footPieces.some(el => el.matches(shoeSel) || el.querySelector(shoeSel));
                if (shodHere) {
                    footPieces.forEach(el => {
                        if (el.closest(shoeSel) || el.matches(shoeSel)) return;
                        (el.matches('path, ellipse') ? [el] : [...el.querySelectorAll('path, ellipse')].filter(q => !q.closest(shoeSel)))
                            .forEach(q => q.setAttribute('visibility', 'hidden'));
                    });
                    const patch = body.querySelector('g > clipPath[id*="mochi-plant-clip"]')?.parentNode;
                    if (patch) patch.setAttribute('visibility', 'hidden');
                }
            }
            const foot = footPieces[0], outline = foot?.localName === 'path' ? foot : foot?.querySelector('path');
            const skin = (foot?.localName === 'path' ? footPieces[1] : outline?.nextElementSibling)?.getAttribute('fill');
            const fill = long ? oldPaint?.[2]?.getAttribute('stroke') || clothPaint.fabric : skin || '#fadbc0';
            const edge = long ? oldPaint?.[0]?.getAttribute('stroke') || clothPaint.line : '#c29980';
            // 正面長褲：基準 28.5＝wide 2 的長褲（橄欖綠）站著時衣櫥褲管的寬（實量，含框約 31）；再加這件褲子自己的 wide（衣櫥 leg() 褲口寬＝腳寬＋2＋wide，寬褲窄褲各自不同），wide 換成 frame 座標。
            //   （坐下時腳的外形會變，拿那時的腳寬去套 leg() 會量偏細，所以基準用站著實量的。）
            //   寫死 23 的話比站著的褲管細，一蹲就變細腿
            const frontS = !side && outline ? (() => { const M = toFrame.multiply(outline.getScreenCTM()); return Math.hypot(M.a, M.b); })() : 1;   // 衣櫥褲子座標 → frame
            const frontW = !side && outline ? 28.5 + ((+clothPaint?.wide || 0) - 2) * frontS : 0;
            const width = long ? Number(oldPaint?.[2]?.getAttribute('stroke-width')) || (side ? 23 : frontW || 28.5) : 15;
            // 整條腿畫在上衣底下（像衣櫥坐下那格：下襬蓋著大腿），露在下襬外面的才看得到。
            // 露膚且未穿裙的近腿抬高時，才補畫前方的膝蓋。長褲與裙裝沿用衣身遮擋。
            // 骨架為了避開地面會平移髖膝踝，但畫面上的腿仍須從固定的臀部接出去。
            // 側面（沒穿裙子）照原本：腿根用收進上衣裡的那點、尾巴停在膝蓋到腳踝的 83%（藏在鞋裡）。
            //   接到鞋口正中間＋圓頭在側面會戳出鞋尖；用沒收的腿根，身體壓低時屁股底下會多一顆褲管圓頭。
            const sideOld = side && !skirt;
            const root = project(sideOld ? leg.root : leg.root0), knee = project(leg.knee);
            let end = sideOld ? {x:knee.x+(project(leg.ankle).x-knee.x)*.83, y:knee.y+(project(leg.ankle).y-knee.y)*.83} : project(leg.ankle);
            if (outline && !sideOld) {
                const {x, y, width: w, height: h} = outline.getBBox();
                const cx = x + w / 2, cy = y + h / 2;
                const shod = kit.M.ui.dress && footPieces.some(el =>
                    el.matches('[data-cloth="shoe"], [data-mochi="shoe-far"], [data-side-cloth]') ||
                    el.querySelector('[data-cloth="shoe"], [data-side-cloth]'));
                const shoeY = shod ? cloth.shoeTop({cx, cy, w, h}) + 1.5 : cy;
                end = new DOMPoint(cx, shoeY).matrixTransform(toFrame.multiply(outline.getScreenCTM()));
            }
            if (!leg.active && (!outline || Math.hypot(end.x-root.x,end.y-root.y) < leg.H*.32)) continue;
            // 正面往旁邊張腿／旁抬（solveLeg 的 spread）：衣櫥的褲子裁到身體輪廓裡只剩褲頭，褲管＝從藏在身體裡的腿根斜到鞋口的一根
            //   長褲：一根布色管子，蓋在鞋口上（排在腳那層後面、身體前面）；短褲：一根膚色腿墊在腳後面＋短褲管到腳中心往下 1（同衣櫥 leg() 的褲口）。
            //   身體（上衣、褲頭）蓋在兩者上面，所以腿根那頭藏在身體裡。腳踩地時不畫蓋在短褲上的小腿（下面 show 那份）
            const sRoot = spreadAny && leg.hipRoot ? (leg.spread ? leg.spread.root : leg.hipRoot) : null;
            if (sRoot && outline) {
                const torso = body.querySelector(':scope > [data-mochi="torso"]'), legsG = body.querySelector(':scope > [data-mochi="legs"]');
                if (torso && !torso.dataset.rigSeat) {   // 一個人只裁一次：衣櫥褲子（褲頭＋兩條褲管同一圈）只留身體輪廓裡那塊
                    const loop = torso.querySelector(':scope > g > path'), pants = [...torso.querySelectorAll(':scope > [data-cloth="bottom"]')];
                    if (loop && pants.length) {
                        const cid = 'mlab-seat-' + person.i + '-' + (++seatSeq), top = Math.min(...pants.map(el => el.getBBox().y));
                        torso.insertAdjacentHTML('afterbegin', '<clipPath id="' + cid + '" clipPathUnits="userSpaceOnUse"><path d="' + loop.getAttribute('d') + '"/></clipPath>' +
                            '<clipPath id="' + cid + 'b" clipPathUnits="userSpaceOnUse"><rect x="-9999" y="' + (top + 1) + '" width="19999" height="99999"/></clipPath>');
                        pants.forEach(el => el.setAttribute('clip-path', 'url(#' + cid + ')'));
                        // 裁完褲子邊上露出身體那圈的膚色外框：褲頭以下那段身體外框改描褲子的線色（粗細照身體外框）
                        const lw = +loop.getAttribute('stroke-width') || 2.6, rim = D.createElementNS(svg.namespaceURI, 'path');
                        rim.setAttribute('d', loop.getAttribute('d')); rim.setAttribute('fill', 'none'); rim.setAttribute('stroke', (clothPaint && clothPaint.line) || edge); rim.setAttribute('stroke-width', lw);
                        rim.setAttribute('clip-path', 'url(#' + cid + 'b)'); rim.dataset.rigSeatRim = 1;
                        loop.parentNode.after(rim);
                    }
                    torso.dataset.rigSeat = 1;
                }
                const sr = project(sRoot), L = Math.hypot(end.x - sr.x, end.y - sr.y) || 1, u = { x: (end.x - sr.x) / L, y: (end.y - sr.y) / L };
                // 跨腳的褲管＝腿根一顆球（球形關節：褲子同色同框、直徑＝褲管寬）＋從球心斜到腳的一根管子；管子兩邊自然切在球上，接起來是圓的、沒有尖角。
                //   畫法同膝蓋那顆（外框全部先畫、填色後畫，框線接成同一條）；整份排在身體前一層 → 上半顆被褲頭蓋住，只露下半圈；腳併攏時整顆藏在褲頭底下。
                //   cut：褲口不垂直管子、照鞋子在畫面上的角度斜切（鞋平放＝褲口跟地面平行），管子先往外多伸一個褲管寬再裁
                const shoeEl = footPieces.map(el => el && (el.matches('[data-cloth="shoe"]') ? el : el.querySelector('[data-cloth="shoe"]'))).find(Boolean);
                const shoeAng = shoeEl ? (() => { const M = toFrame.multiply(shoeEl.getScreenCTM()); return Math.atan2(M.b, M.a); })() : 0;
                const tube = (from, to, w, c, line, where, o = {}) => {
                    const part = D.createElementNS(svg.namespaceURI, 'g');
                    part.dataset.rigLeg = index; part.dataset.rigSpread = 1;
                    if (where) where.before(part); else body.before(part);
                    const map = part.parentNode.getScreenCTM().inverse().multiply(frame.getScreenCTM());
                    part.setAttribute('transform', 'matrix(' + [map.a, map.b, map.c, map.d, map.e, map.f].join(' ') + ')');
                    const tl = Math.hypot(to.x - from.x, to.y - from.y) || 1, v = { x: (to.x - from.x) / tl, y: (to.y - from.y) / tl }, nrm = { x: -v.y, y: v.x };
                    const tip = o.cut != null ? { x: to.x + v.x * w, y: to.y + v.y * w } : to;
                    const pa = (d, col, ww, cap) => { const e = D.createElementNS(svg.namespaceURI, 'path'); e.setAttribute('d', d); e.setAttribute('fill', 'none'); e.setAttribute('stroke', col); e.setAttribute('stroke-width', ww); e.setAttribute('stroke-linecap', cap); e.setAttribute('stroke-linejoin', 'round'); return e; };
                    const ball = 'M' + point(from) + ' L' + point({ x: from.x + v.x * .01, y: from.y + v.y * .01 }), shaft = 'M' + point(from) + ' L' + point(tip);
                    const body2 = D.createElementNS(svg.namespaceURI, 'g'); part.append(body2);
                    for (const [col, ww] of [[line, w + 2.6], [c, w]]) {   // 外框兩份先、填色兩份後
                        if (o.ball) body2.append(pa(ball, col, ww, 'round'));
                        body2.append(pa(shaft, col, ww, o.round ? 'round' : 'butt'));
                    }
                    if (o.cut != null) {   // 褲口斜切：只留褲口線靠腿那側（半平面）＋補褲口外框和紋路
                        // 褲口線＝跟管子垂直的方向往鞋子角度轉，最多轉 CUFF_TILT 度：腳抬起、管子幾乎橫的時候照鞋子平切會切出一條細長的刀片
                        let th = Math.atan2(Math.sin(o.cut - Math.atan2(nrm.y, nrm.x)), Math.cos(o.cut - Math.atan2(nrm.y, nrm.x)));
                        if (th > Math.PI / 2) th -= Math.PI; else if (th < -Math.PI / 2) th += Math.PI;
                        const lim = CUFF_TILT * Math.PI / 180, ang = Math.atan2(nrm.y, nrm.x) + Math.max(-lim, Math.min(lim, th)), dn = { x: Math.cos(ang), y: Math.sin(ang) };
                        let n = { x: -dn.y, y: dn.x }; if ((from.x - to.x) * n.x + (from.y - to.y) * n.y < 0) n = { x: -n.x, y: -n.y };
                        const B = 9999, q = (k, m) => point({ x: to.x + dn.x * k + n.x * m, y: to.y + dn.y * k + n.y * m });
                        const cid = 'mlab-cuff-' + person.i + '-' + index + '-' + (++seatSeq);
                        part.insertAdjacentHTML('afterbegin', '<clipPath id="' + cid + '" clipPathUnits="userSpaceOnUse"><path d="M' + q(-B, -.01) + ' L' + q(B, -.01) + ' L' + q(B, B) + ' L' + q(-B, B) + 'Z"/></clipPath>');
                        body2.setAttribute('clip-path', 'url(#' + cid + ')');
                        const half = (w / 2 + 1.3) / Math.abs(dn.x * nrm.x + dn.y * nrm.y), edgeL = pa('M' + q(-half, 0) + ' L' + q(half, 0), line, 2.6, 'round');
                        part.append(edgeL);
                        if (o.hem && clothPaint?.hem) { const k = frontS, h = (w / 2 - 1.6 * k) / Math.abs(dn.x * nrm.x + dn.y * nrm.y); part.append(pa('M' + q(-h, 2.3 * k) + ' L' + q(h, 2.3 * k), clothPaint.hem, (long ? 2.6 : 1.8) * k, 'round')); }
                    }
                    return part;
                };
                if (long) tube(sr, end, width, fill, edge, torso, { ball: true, cut: shoeAng, hem: true });
                else {
                    tube(sr, end, width, fill, edge, null);   // 膚色腿：墊在腳後面
                    if (clothPaint && !skirt) {   // 短褲：球＋管子，長度＝站好時衣櫥那件的長度（leg.hemLen），褲口平切，下面露小腿
                        const hl = Math.min(L, leg.hemLen > 0 ? leg.hemLen : L * .5), hem = { x: sr.x + u.x * hl, y: sr.y + u.y * hl };
                        tube(sr, hem, (frontW || 28.5) + 10 * frontS, clothPaint.fabric, clothPaint.line, torso, { ball: true, cut: 0 });   // 褲口往水平切（最多偏 CUFF_TILT，同長褲）：圓頭會多出半個褲管寬像一顆球；垂直腿平切斜腿時只露出一個尖角
                    }
                }
                continue;
            }
            const far = side && i===1, flatHem = long;   // 長褲褲管一律畫成長方形（兩頭平切）：圓頭會從鞋口、下襬冒出一顆
            let clipSeq = 0;
            const layer =(d, over, alpha, dEdge, clipY, wd, clipTo, roundCap) => {   // wd：這份的粗細（膝蓋那顆比褲管粗一點）；clipTo：只留這個 y 以上
                const part = D.createElementNS(svg.namespaceURI,'g');
                part.dataset.rigLeg = index;
                if (long) part.dataset.rigFabric = '';
                // 側面有衣櫥自己那條褲管（side-leg-far／near）：畫在它原本的位置，層級跟衣櫥一樣（同一隻：褲管蓋鞋；近的整隻蓋遠的）；
                //   塞在身體最底下的話，遠的鞋會壓在近的褲管上、近的褲管被身體蓋住看不到
                if (over) { part.dataset.rigOver = 1; body.after(part); } else if (old && old.parentNode) old.before(part); else body.before(part);
                if (alpha < 1) part.setAttribute('opacity', alpha.toFixed(2));
                const cy = clipY != null ? clipY : leg.waist ? leg.waist.y + 1.5 : null;
                if (cy != null) {   // 腿根上緣的圓頭不准蓋到褲頭那條線：腰線以上裁掉；下襬那份：下襬以上裁掉（座標同 frame）
                    const cid = 'mlab-legclip-' + person.i + '-' + index + (over ? 'o' : '') + (clipY != null ? 'h' : '') + (clipTo != null ? 'k' : '') + '-' + (clipSeq++);   // 每份各自一個 id（同 id 只認第一個；同種的兩份要靠流水號分開）
                    part.insertAdjacentHTML('afterbegin', '<clipPath id="' + cid + '" clipPathUnits="userSpaceOnUse"><rect x="-9999" y="' + cy + '" width="19999" height="' + (clipTo != null ? clipTo - cy : 1e5) + '"/></clipPath>');
                    part.setAttribute('clip-path', 'url(#' + cid + ')');
                }
                const map = part.parentNode.getScreenCTM().inverse().multiply(frame.getScreenCTM());
                part.setAttribute('transform','matrix('+[map.a,map.b,map.c,map.d,map.e,map.f].join(' ')+')');
                const stroke = (color,w,dd) => {
                    const path=D.createElementNS(svg.namespaceURI,'path');
                    path.setAttribute('d',dd || d); path.setAttribute('fill','none'); path.setAttribute('stroke',color);
                    path.setAttribute('stroke-width',w); path.setAttribute('stroke-linecap',flatHem && !roundCap ? 'butt' : 'round');path.setAttribute('stroke-linejoin','round');
                    part.append(path);
                };
                const W0 = wd || width; stroke(edge,W0+2.6, dEdge); stroke(fill,W0);
                return part;
            };
            // 正面往前的腿（腿根鎖在褲頭下）：上半截不描外框，跟褲子連成一塊——外框從腿根往下 TOP_BARE 個褲管寬才開始，填色照舊從腿根畫
            let dEdge = null;
            if (leg.waist && leg.active) {
                const len = Math.hypot(knee.x-root.x, knee.y-root.y), cut = Math.min(width * FRONT_LEG.bare, len * .9);
                const from = len > 1e-6 ? {x:root.x+(knee.x-root.x)*cut/len, y:root.y+(knee.y-root.y)*cut/len} : root;
                dEdge = 'M'+point(from)+' L'+point(knee)+' L'+point(end);
            }
            // 長褲褲管口平切（butt 端），往前補半個褲管寬，讓褲口落在原本圓頭的位置；外框那條再多 1.3 才有褲口那條線
            //   正面往前的腿上半截不描框（dEdge 從腿根下一段才開始）：只換它最後一點
            if (flatHem) {
                const a = leg.active ? knee : root, L = Math.hypot(end.x-a.x, end.y-a.y) || 1, ux = (end.x-a.x)/L, uy = (end.y-a.y)/L;
                // 正面不往鞋裡伸：褲口已經在鞋口下 1.5（同衣櫥 leg() 的 hem），再伸半個褲管寬的話，兩隻鞋中間會露出一小截褲管
                let e1 = side ? {x:end.x+ux*width/2, y:end.y+uy*width/2} : end, e2 = {x:e1.x+ux*1.3, y:e1.y+uy*1.3};
                // 側面：褲口（外框外緣）對齊鞋口——取鞋子自己座標裡最上緣、腳踝那一欄的點，投影到小腿線上；褲口線收在那裡，不再往鞋裡伸
                const shoeSel = '[data-cloth="shoe"], [data-mochi="shoe-far"], [data-side-cloth]';
                const shoe = sideOld && kit.M.ui.dress ? footPieces.map(el => el.matches(shoeSel) ? el : el.querySelector(shoeSel)).find(Boolean) : null;
                if (shoe) {
                    const M = toFrame.multiply(shoe.getScreenCTM()), b = shoe.getBBox(), an = project(leg.ankle);
                    const loc = new DOMPoint(an.x, an.y).matrixTransform(M.inverse()), top = new DOMPoint(loc.x, b.y).matrixTransform(M);
                    const t = (top.x-a.x)*ux + (top.y-a.y)*uy + width * .2;   // 往鞋上多蓋褲管寬兩成：動作中腳踝一彎，剛好對齊的話褲口和鞋口之間會露縫
                    e2 = {x:a.x+ux*t, y:a.y+uy*t}; e1 = {x:e2.x-ux*1.3, y:e2.y-uy*1.3};
                }
                dEdge = dEdge ? dEdge.replace(/ L[^L]*$/, ' L'+point(e2)) : 'M'+point(root)+(leg.active ? ' L'+point(knee) : '')+' L'+point(e2);
                end = e1;
            }
            const legD = 'M'+point(root)+(leg.active ? ' L'+point(knee) : '')+' L'+point(end), main = layer(legD, false, 1, dEdge);
            // 正面往前的腿蓋在外套上時，腿根那頭會被腰線切成一條平線橫在下襬上（像一塊方的）。分三份：
            //   ② 上衣下襬（最低那點）以下那段蓋在外套上，切線落在下襬；
            //   ③ 膝蓋：只是補下襬那個缺口的一顆圓（褲管寬 FRONT_LEG.knee 倍、帶框、只留上半圈），蓋在最上面；不改骨架（抬大腿 20° 以上才有）。
            if (leg.waist && leg.active) {   // 只有正面往前的腿（側面長褲也有 dEdge：那是平切褲口的外框，不走這段）
                main.dataset.rigUnder = main.dataset.rigLeg; delete main.dataset.rigLeg;
                // 褲管＝一條固定長度的管子（FRONT_LEG.len × 褲頭到屁股底），從鞋口沿小腿方向（腳→膝）往上量。
                //   管子頂沒碰到褲頭上緣（leg.waist.y）：整條墊在上衣底下、不長膝蓋（不另做下襬以下那份：下襬兩側往上彎，切在最低點會蓋到衣角、切出平頭）。
                //   管子頂超過褲頭上緣＝跟褲頭相交：切在褲頭上緣，整條蓋在外套上，切口換成同寬的半圓＝膝蓋。
                //   管子不能長：長到跟整個下半身一樣的話，稍微蹲一下就相交、提早長出膝蓋，腿反而變更長（Q 版成了大長腿）。
                //   半圓用同一條管子的圓頭畫（外框全部先畫、填色後畫），框線跟管子兩側接成同一條，沒有接縫、不會比管子寬。只是畫法，不動骨架。
                const wy = leg.waist.y, Lt = FRONT_LEG.len * (root.y - wy) / FRONT_LEG.hip;
                const sx = knee.x - end.x, sy = knee.y - end.y, sl = Math.hypot(sx, sy);
                const u = sl > 1e-6 && sy < 0 ? {x:sx/sl, y:sy/sl} : {x:0, y:-1};
                let top = {x:end.x+u.x*Lt, y:end.y+u.y*Lt};
                if (top.y < wy) {
                    top = {x:end.x+u.x*(wy-end.y)/u.y, y:wy};
                    main.remove();
                    const tube = layer('M'+point(top)+' L'+point(end), false, 1, null, -9999);
                    const [edgeP, fillP] = tube.querySelectorAll(':scope > path');
                    const tip = {x:top.x-u.x*.01, y:top.y-u.y*.01};
                    const cap = src => { const c = src.cloneNode(); c.setAttribute('d', 'M'+point(top)+' L'+point(tip)); c.setAttribute('stroke-linecap', 'round'); return c; };
                    edgeP.after(cap(edgeP)); fillP.after(cap(fillP));
                    // 褲口那條淺色紋路（同衣櫥 leg() 的 bands：褲口往上 2.3、兩側各內縮 1.6、粗 2.6、顏色 hem），骨架畫的管子蓋掉衣櫥褲子後要自己補
                    const band = part => { if (!clothPaint?.hem) return; const k = frontS, c = {x:end.x+u.x*2.3*k, y:end.y+u.y*2.3*k}, h = width/2 - 1.6*k, p = D.createElementNS(svg.namespaceURI, 'path');
                        p.setAttribute('d', 'M'+point({x:c.x+u.y*h, y:c.y-u.x*h})+' L'+point({x:c.x-u.y*h, y:c.y+u.x*h})); p.setAttribute('fill', 'none'); p.setAttribute('stroke', clothPaint.hem); p.setAttribute('stroke-width', 2.6*k); p.setAttribute('stroke-linecap', 'round'); part.append(p); };
                    band(tube);
                } else {
                    // 管子頂落在下襬以下時，畫的時候往上補到下襬裡（藏在上衣底下）：不然管子平頭的兩個角會在下襬下面露出來
                    if (hemY != null && top.y > hemY - 2 && u.y < -1e-6) top = {x:end.x+u.x*(hemY-2-end.y)/u.y, y:hemY-2};
                    const tubeD = 'M'+point(top)+' L'+point(end), bare = Math.min(width * FRONT_LEG.bare, Lt * .9);
                    const tubeEdge = 'M'+point({x:top.x-u.x*bare, y:top.y-u.y*bare})+' L'+point({x:end.x-u.x*1.3, y:end.y-u.y*1.3}).replace(/^/, '');
                    const [edgeP, fillP] = main.querySelectorAll(':scope > path'); edgeP.setAttribute('d', tubeEdge); fillP.setAttribute('d', tubeD);
                    // 褲口那條淺色紋路（同衣櫥 leg() 的 bands：褲口往上 2.3、兩側各內縮 1.6、粗 2.6、顏色 hem），骨架畫的管子蓋掉衣櫥褲子後要自己補
                    const band = part => { if (!clothPaint?.hem) return; const k = frontS, c = {x:end.x+u.x*2.3*k, y:end.y+u.y*2.3*k}, h = width/2 - 1.6*k, p = D.createElementNS(svg.namespaceURI, 'path');
                        p.setAttribute('d', 'M'+point({x:c.x+u.y*h, y:c.y-u.x*h})+' L'+point({x:c.x-u.y*h, y:c.y+u.x*h})); p.setAttribute('fill', 'none'); p.setAttribute('stroke', clothPaint.hem); p.setAttribute('stroke-width', 2.6*k); p.setAttribute('stroke-linecap', 'round'); part.append(p); };
                    band(main);
                }
            }
            const show = clamp((leg.fold - .3) / .25, 0, 1);
            if (!pose.layerOrder && !autoLayerOrder(pose, side) && !long && !skirt && !far && show > 0 && !(face === 'front' && pose.feet[i].plant)) {   // 正面腳踩地：不畫蓋在短褲上的小腿
                const back = Math.min(1, width * .9 / Math.max(leg.lens[0], 1e-6));   // 從膝蓋往回一小段大腿
                const from = {x:knee.x+(root.x-knee.x)*back, y:knee.y+(root.y-knee.y)*back};
                const over = layer('M'+point(from)+' L'+point(knee)+' L'+point(end), true, show);
                // 抬起來的近腳：鞋也搬到上衣前面（在小腿褲管底下），不然會被上衣下襬吃掉一半
                const shoe = side && show > .5 && g.querySelector('[data-mochi="legs"]');
                if (shoe && shoe.parentNode) {
                    const m = over.parentNode.getScreenCTM().inverse().multiply(shoe.parentNode.getScreenCTM());
                    const wrap = D.createElementNS(svg.namespaceURI,'g');
                    wrap.setAttribute('transform','matrix('+[m.a,m.b,m.c,m.d,m.e,m.f].join(' ')+')');
                    wrap.dataset.rigLeg = index; over.before(wrap); wrap.append(shoe);   // 褲管蓋住鞋口
                }
            }
            if (old) old.remove();
        }
    }

    function lowerBodyParts(body, person, side, sit) {
        const torso = body.querySelector('[data-mochi="torso"]') || body;
        const clothes = [...torso.querySelectorAll(':scope > [data-cloth="bottom"]')];
        if (side) {
            const kit = chars[person.i ? 'b' : 'a'];
            const bottom = kit.W.MOCHI_SIDE_CLOTHES_DATA?.bottom[kit.M.OUTFIT.bottom] || [];
            const ids = new Set(bottom.map(piece => piece.id));
            clothes.push(...[...torso.querySelectorAll('[data-mochi="side-clothes"] [data-side-cloth]')]
                .filter(el => ids.has(el.dataset.sideCloth)));
        }
        const core = [...torso.children].find(el =>
            el.localName === 'g' && !el.attributes.length && el.firstElementChild?.localName === 'path');
        if (!core) return clothes;
        const paths = [...core.children], count = paths.length / 2;
        if (sit > 0 && count >= 2) return [paths[1], paths[count + 1], ...clothes];

        // 站立的身形共用一條外框。以衣櫥腰線裁成兩層，保留原本的描邊與座標。
        const model = person.model, points = (side ? model.side : model).body.map(p => p.y);
        const top = Math.min(...points), waist = top + model.waist * (Math.max(...points) - top);
        const {x, y, width, height} = core.getBBox(), pad = 5;
        const upperId = 'mlab-upper-waist-' + person.i, lowerId = 'mlab-lower-waist-' + person.i;
        core.insertAdjacentHTML('afterbegin',
            '<defs><clipPath id="' + upperId + '"><rect x="' + (x-pad) + '" y="' + (y-pad) + '" width="' + (width + 2*pad) + '" height="' + (waist-y+pad+.35) + '"/></clipPath>' +
            '<clipPath id="' + lowerId + '"><rect x="' + (x-pad) + '" y="' + (waist-.35) + '" width="' + (width+2*pad) + '" height="' + (y+height+pad-waist+.35) + '"/></clipPath></defs>' +
            '<g clip-path="url(#' + upperId + ')"></g><g clip-path="url(#' + lowerId + ')"></g>');
        const upper = core.children[1], lower = core.children[2];
        lower.append(paths[0].cloneNode(), paths[count].cloneNode());
        upper.append(paths[0], paths[count]);
        const footPatch = torso.querySelector(':scope > g > clipPath[id*="mochi-plant-clip"]')?.parentNode;
        return [lower, footPatch, ...clothes].filter(Boolean);
    }

    function arrangePoseLayers(g, person) {
        const { face, pose } = person, side = face === 'left' || face === 'right';
        const frame = g.querySelector('[data-tilt]') || g;
        const parts = names => [...frame.querySelectorAll(names.split(' ').map(name => '[data-mochi="' + name + '"]').join(','))];
        const hands = parts('fist-left fist-right');
        const hand = name => {
            const part = hands.find(el => el.dataset.mochi === name);
            return part?.closest('[data-mochi="fist-far"]') || part;
        };
        const sit = pose.feet.some(hasLegRig) ? 0 : pose.sit, skin = [];
        person.layeredFeet = [0, 1].map(n => {
            const index = face === 'back' ? 1 - n : n;
            const rig = [...g.querySelectorAll('[data-rig-leg="' + index + '"]')];
            let foot = footLayers(g, side, index, sit).filter(Boolean);
            //   （留在原處＝留在上半身那層：腿排到上半身底下時它會浮到最上面，變成膝蓋上兩塊膚色）。
            if (rig.some(el => el.hasAttribute('data-rig-fabric'))) {
                foot = foot.flatMap(el => {
                    if (el.matches('[data-foot]')) { skin.push(...[...el.children].slice(0, 2)); return [...el.children].slice(2); }
                    if (el.matches('[data-mochi="legs"]')) { skin.push(...[...el.children].slice(0, 1)); return [...el.children].slice(1); }
                    if (el.matches('path, [data-mochi="foot-far"]')) { skin.push(el); return []; }
                    return [el];
                });
            }
            return [...foot, ...rig];
        });
        const body = parts('body')[0];
        const lowerBody = [...(body ? lowerBodyParts(body, person, side, sit) : []), ...skin, ...g.querySelectorAll('[data-rig-under]')];
        const layers = {
            rightHand: [hand(face === 'back' ? 'fist-left' : 'fist-right')],
            leftHand: [hand(face === 'back' ? 'fist-right' : 'fist-left')],
            head: parts('head eyes head-hair back-veil side-veil-top'),
            body: [...parts('side-clothes-back neck body'), ...frame.querySelectorAll('[data-lab-clothes]')],
            lowerBody,
            legs: person.layeredFeet.flat(),
            backHair: parts('head-back side-hair-back side-veil')
        };
        const toFrame = frame.getScreenCTM().inverse(), tail = parts('tail').find(el => el.parentNode === frame) || null;
        for (const name of (pose.layerOrder || autoLayerOrder(pose, side)).slice().reverse()) {
            const nodes = [...new Set(layers[name].filter(Boolean))];
            const topLevel = nodes.filter(el => !nodes.some(other => other !== el && other.contains(el)));
            topLevel.sort((a, b) => a.compareDocumentPosition(b) & W.Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
            const group = D.createElementNS(svg.namespaceURI, 'g');
            group.dataset.poseLayer = name;
            for (const node of topLevel) {
                if (node.parentNode === frame) group.append(node);
                else {
                    // 取出巢狀部件時保留它從原本父層取得的座標系。
                    const matrix = toFrame.multiply(node.parentNode.getScreenCTM());
                    const wrap = D.createElementNS(svg.namespaceURI, 'g');
                    wrap.setAttribute('transform', 'matrix(' + [matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f].join(' ') + ')');
                    wrap.append(node); group.append(wrap);
                }
            }
            frame.insertBefore(group, tail);
        }
    }

    function placePartnerLimbs(people, m, u) {
        const moves = [];
        const first = svg.querySelector('[data-who]'), last = svg.querySelector('[data-who="' + people[1].i + '"]');
        for (const p of people) {
            const g = svg.querySelector('[data-who="' + p.i + '"]'), keys = m.tracks[p.i].keys;
            for (const kind of ['feet','fists']) for (const n of [0, 1]) {
                const layer = limbLayer(keys, u, kind, n);
                if (layer === 'auto') continue;
                const index = p.face === 'back' ? 1 - n : n;
                const hand = g.querySelector('[data-mochi="fist-' + (index ? 'right' : 'left') + '"]');
                const nodes = kind === 'fists' ? [hand?.closest('[data-mochi="fist-far"]') || hand] :
                    p.layeredFeet?.[n] || [...footLayers(g, ['left','right'].includes(p.face), index, p.pose.feet.some(hasLegRig) ? 0 : p.pose.sit),
                        ...g.querySelectorAll('[data-rig-leg="'+index+'"]')];
                moves.push({ id: [p.i, kind, n].join('-'), layer, nodes: nodes.filter(Boolean) });
            }
        }
        if (!moves.length) return;
        const toScene = svg.getScreenCTM().inverse();
        // 保留原本的鏡射、仰躺、走位、鞋子變形。只換繪製順序。
        const front = D.createElementNS(svg.namespaceURI, 'g'), back = front.cloneNode();
        first.before(back); last.after(front);
        for (const { id, layer, nodes } of moves) {
            const group = D.createElementNS(svg.namespaceURI, 'g');
            group.dataset.limbLayer = id;
            group.dataset.order = layer;
            (layer === 'front' ? front : back).append(group);
            for (const node of nodes) {
                const matrix = toScene.multiply(node.parentNode.getScreenCTM());
                const wrap = D.createElementNS(svg.namespaceURI, 'g');
                wrap.setAttribute('transform', 'matrix(' + [matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f].join(' ') + ')');
                group.append(wrap); wrap.append(node);
            }
        }
    }
    function nudgeFist(el, dx, dy) {   // 螢幕上要挪 (dx,dy) → 換成那隻手的父層座標（牽手、手伸到把手共用）
        const P = el.parentNode && el.parentNode.getScreenCTM && el.parentNode.getScreenCTM();
        if (!P) return;
        const det = P.a * P.d - P.b * P.c; if (!det) return;
        const lx = (P.d * dx - P.c * dy) / det, ly = (-P.b * dx + P.a * dy) / det;
        el.setAttribute('transform', 'translate(' + lx.toFixed(2) + ' ' + ly.toFixed(2) + ') ' + (el.getAttribute('transform') || ''));
    }
    function holdHands(people) {
        const done = new Set();
        const fistEl = (i, n) => svg.querySelector('g[data-who="' + i + '"] [data-mochi="' + (n === 0 ? 'fist-left' : 'fist-right') + '"]');
        const mid = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
        const nudge = nudgeFist;
        people.forEach(p => (p.hold || []).forEach(pair => {
            if (!Array.isArray(pair)) return;
            const me = clamp(pair[0], 0, 1) | 0, other = clamp(pair[1], 0, 1) | 0, o = 1 - p.i;
            const k = [p.i, me, o, other].join(','), k2 = [o, other, p.i, me].join(',');
            if (done.has(k) || done.has(k2)) return;
            done.add(k);
            const A = fistEl(p.i, me), B = fistEl(o, other);
            if (!A || !B) return;
            const a = mid(A), b = mid(B), c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            nudge(A, c.x - a.x, c.y - a.y); nudge(B, c.x - b.x, c.y - b.y);
        }));
    }

    // ── 照搬 MOTION_AI_LAB.js 第 3178～3241 行：表情清單、給模型的動作規矩（system）、讀模型回的動作
    const EXPR_MOOD = {
        calm: '中性：平常、沒事', star: '開心：超興奮、崇拜', love: '開心：心動、喜歡對方', happy: '開心', cry: '不開心：難過哭',
        teary: '不開心：委屈、快哭出來，不是感動', meh: '不開心：嫌棄', shock: '不開心：驚慌', shy: '開心：害羞、被誇', dizzy: '中性：暈頭轉向',
        puff: '不開心：生氣鼓臉', squeeze: '中性：用力擠眼、使勁忍住', bawl: '不開心：大哭', speechless: '不開心：無語', beady: '中性：呆住',
        stunned: '不開心：嚇呆', ko: '不開心：昏倒', awk: '不開心：尷尬冒汗', mute: '中性：無言', annoyed: '不開心：不爽',
        huh: '中性：疑問', hum: '開心：哼歌、心情好', oh: '中性：發現、想到', fret: '不開心：煩躁', hmph: '不開心：哼、生氣',
        dark: '不開心：黑化、陰沉', tired: '不開心：疲憊', mock: '開心：嘲笑對方（會指人）', bleh: '開心：吐舌、調皮', hype: '開心：大笑',
        smug: '開心：得意', nani: '不開心：驚叫', wail: '不開心：嚎哭', roar: '不開心：怒吼', kitty: '開心：可愛貓咪嘴',
        beam: '開心：笑瞇瞇', sly: '開心：小得意', wink: '開心：眨眼', aghast: '不開心：嚇壞', grit: '不開心：咬牙',
        plead: '不開心：求求你、拜託', queasy: '不開心：想吐', vomit: '不開心：嘔吐、極難吃', moved: '開心：感動到哭、被求婚、收到禮物',
    };
    function exprList() {
        const lib = chars.a && chars.a.W && chars.a.W.FACE_EXPR, ids = exprs.length ? exprs : ['happy', 'shy', 'love', 'calm', 'beam'];
        return ids.map(id => { const e = lib && lib.exprOf ? lib.exprOf(id) : null; return id + '＝' + ((e && e.name) || id) + '（' + (EXPR_MOOD[id] || '沒標') + '）'; }).join('、');
    }
    function system() {
        return [
            '你是 2D 小人動畫師。小人是「麻糬小人」：一顆圓圓的麻糬身體，頭接在身體上面，沒有手臂——兩個拳頭浮在身體兩側，兩隻小腳在身體下面。',
            '只回一個精簡的 JSON 物件。省略維持站姿預設值的欄位，使用短名稱。每位角色最多 6 個關鍵格，只保留對劇情有用的姿勢。雙人共用時間線，互動與反應用關鍵格先後表達。事件只發生一次時用 loop:"once"。',
            '座標：x 往右是正、y 往下是正，單位跟小人一樣（頭很大：整個小人連頭髮約 330 寬、380 高；身體約 90 寬，在下半部；拳頭站著時垂在臀部高度，離地約 30）。rot 是角度，正的是順時針。',
            '每個關鍵格寫「比站著多動多少」，沒寫的就是站著：',
            '  body: {dy 上下（負＝往上）, rot 歪, sx 寬的倍數, sy 高的倍數}（壓扁拉長 0.85～1.15 很明顯了）',
            '  head: {dy, rot}（頭歪 ±15 已經很明顯）',
            '  fists: [畫面左邊那個拳頭, 畫面右邊那個拳頭]，各 {dx, dy, rot, s 大小倍數}；舉到臉頰旁邊大約 dy -100～-150、舉過頭頂大約 dy -300，伸到身體前面中間大約 dx ±90',
            '  feet 每隻可寫 {dx,dy,rot}。正面依畫面左、右；側面固定 [近腳,遠腳]。側面腳踝只在 -20°（腳尖上抬）至 +' + ankleLimits('left')[1] + '°（腳尖下壓、抬腳跟）之間轉動，0 踩平；朝右會自動鏡射。單膝跪例如近腳踩平、遠腳後收：feet:[{dx:-25,rot:0},{dx:29,dy:-6,rot:85}]。保持跪姿的格保留角度。單腳翻起用該腳 rot，tip 留 0，身體下沉另用 body.dy。正背面 rot 範圍 -120～120。',
            '  gaze: {x, y} 視線 -1～1（只有正面有）',
            '  expr: 表情名字（這格沒寫＝角色原本表情）。擁抱預設用原本表情，只有明確要求愛心或心動才用 love。只寫等號前面的 id。可選（括號是這個表情的情緒）：' + exprList(),
            '  表情要跟場面的情緒對上：開心的場面（求婚答應、收到禮物、被誇）不要用標「不開心」的；開心到哭、感動落淚用 moved（感動），不是 teary（水汪汪＝委屈）。',
            '  x: 兩個人時，往對方靠近多少（正＝靠近）',
            '  tip: 踮腳尖 0～1（腳跟抬起、腳尖踩地，身體會自己跟著腿移，不用另外寫 body dy；只有側面看得出來）',
            '  拳頭可以拿東西：fists 裡寫 item（從這一格起拿著，寫 "none" 放下）。有：' + Object.keys(ITEMS).map(k => k + '＝' + ITEM_NAME[k]).join('、') + '。pen 和 pad 是記點餐那一組，要兩隻手各拿一個。拿著東西時拳頭照樣可以移動。',
            '物件（只能用使用者說有的那幾個，名字要一字不差）：整個動作加 "objects":[{"name":"物件名","keys":[{"t":0,"x":240,"y":0}]}]。物件的關鍵格：x、y（跟人的 move 一樣，物件放在地上的位置，x 正＝畫面右）、s 大小、rot 歪幾度、open 開門 0～1（有門的才有用）。物件的格子跟人的格子各自一條、t 一樣的意思。',
            '  人的關鍵格寫 ride:"物件名" ＝從這一格起騎上去（腳底放在物件的座位點、跟著物件走），寫 "none" 下來（騎車、站上去用這個）。\n  坐椅子、沙發這種「能騎」的家具用 seat：先用 move 走到家具旁邊（x 跟家具差 60～120 內），某一格寫 seat:"物件名"＝這一格已經坐好；要站起來就在某一格寫 seat:"none"＝從這一格起站起來跳下去。轉向、跳上去、屁股貼坐墊、sit 都由程式補，坐著的那幾格只寫上半身（body、head、fists、expr），不要寫 move、face、sit、ride。\n  開門、開抽屜（物件說「門：…」的那種）：先用 move 走到家具旁邊、把手那一邊（x 跟家具差 50～110），某一格寫 openDoor:"物件名"＝這一格手握住把手開始拉（全部的門一起開；只開一扇寫 "物件名/門名"）；關上寫 closeDoor:"物件名"（或 "物件名/門名"）。手伸過去、門跟著手轉開（約 0.7 秒）、放手都由程式補：不要寫物件那條 open，也不要寫拉門那隻拳頭的 fists。開門後可以探頭往裡看（body rot、head）。\n  手畫的物件（只說「有門」、沒有門名的）照舊：人走到物件旁邊、手伸過去、物件那條 open 從 0 到 1。',
            '  stay: 到這一格停幾秒（抱住、親到、擺好姿勢時停一下，例如 1.5）；停的時間不用算進 len、t 也不用為它讓位。',
            '整個動作可以寫 "loop": "loop"（一直重播，預設）或 "once"（播一次、停在最後一格不回頭，適合抱住、坐下這種一次性的動作）。一直重播的動作，最後一格要能自然接回第一格。',
            't 是這一格在一圈裡的位置 0～1（0 開始，最後一格會平滑接回第一格，所以最後一格不用重複寫第一格）。關鍵格 3～6 格就好，中間會自己補。',
            '每個人有自己的面向 face：front 正面、left 側面臉朝畫面左、right 側面臉朝畫面右、back 背面。兩個人可以不一樣（例如一個正面、一個側面）。',
            '  側面（left 或 right）的數字一律照「臉朝畫面左」寫：dx 負＝往前（往臉的方向）、dx 正＝收到背後；head rot 正＝抬頭、負＝低頭（低頭看起來像鞠躬），body rot 負＝往前彎腰。朝右的會自動整個鏡射過去。',
            '  背面跟正面用同一套數字（fists[0] 一樣是畫面左邊那個），只是看到的是後腦勺和背；背面沒有表情、視線。',
            '  兩個人側面面對面：甲（左邊那個）face right、乙（右邊那個）face left。',
            '關鍵格可以寫 face：從那一格起換成那一面（瞬間換）。轉身、轉圈圈就靠它，例如一圈 front → left → back → right；換面的前一點點讓 body sx 0.85～0.9 壓窄、換過去再回 1，看起來才像轉過去。',
            '  move: {x, y} 在地上走到哪（比一開始站的位置多多少）：x 左右（正＝往畫面右）、y 前後（負＝往後走遠、會變小、被前面的人擋住；正＝往前靠近鏡頭、變大、蓋在別人前面）。繞圈、走位、追逐都靠它，可以 ±300。',
            '  hold: [[我的第幾個拳頭, 對方的第幾個拳頭], …] 兩個人才有：從這一格起這兩隻手牽著，程式每一格會把兩隻手拉在一起，不用自己算準位置；寫 [] 放開。手牽著時拳頭大概往對方那邊伸就好。',
            '  走路不用寫腳：只要 move 在變（在地上移動），程式自動補走路的步伐（兩腳輪流抬、身體上下彈、手前後甩），move 停下來就站好。走路那幾格不要寫 feet，fists 只寫拿東西、牽手這種要的。',
            '  腳每隻都能自己抬：feet dy 負＝抬起（最多 -40），拿來跳、踢、原地踏步；跳＝兩腳一起抬＋body dy 一起往上。',
            '回傳格式：{"name":"短名字","people":1或2,"len":一圈幾秒,"gap":左右距離,"gapY":上下距離,"tracks":[{"face":"一開始面向","keys":[...]}（甲）,{"face":"...","keys":[...]}（乙，兩人才要）]}',
            'gap 可為 0～620。gapY 可為 -400～400，正數乙在甲下方，負數乙在甲上方，0 同高。兩人排成直列例如 gap:0、gapY:300。這是整段起始站位，每格的 move 可以再各自移動。',
            '兩人距離（頭很大）：正面 gap 約 300 頭才不會疊在一起，這時拳頭要往對方伸約 dx 58 才碰得到；側面 gap 約 330 時，各往前靠 x 66 只有鼻子碰鼻子；親嘴要下巴抬 head rot 16、各靠 x 81（有踮腳 tip 1 時 x 69），臉會疊進去一點、兩張嘴才碰到。',
            '最小範例：{"name":"點頭","people":1,"len":1.2,"loop":"once","tracks":[{"face":"front","keys":[{"t":0},{"t":0.4,"head":{"rot":12}},{"t":0.9}]}]}',
            '每格 sit 0～1 從站到坐；tilt -180～180 整人連衣服一起旋轉（正面負角頭向左）；fists 各可指定 behindHead:true 枕在頭後。正面站姿或平躺時 footFront:"left" 或 "right" 指定哪隻腳疊在上面。遮擋每格都寫。場景 ground:"grass" 是草地。',
            '正面仰躺地板用 face:"front"、ground:"floor" 加 tilt。睡覺各關鍵格寫 sleep:true 閉眼；頭上冒睡眠字寫 zzz:true，字會跟頭移動並向畫面上方飄。側面朝左仰睡時 tilt 用正角度。',
            '雙人動作每隻手 fists[i] 或腳 feet[i] 可寫 layer:"front" 到對方身前、"back" 到對方身後、"auto" 恢復原位。從該格延續到下一次指定。擁抱先讓身體靠攏，近手搭到對方背上、遠手繞到身後；hold 只用於牽手。',
            '抬膝、跨步、單膝跪用真正兩節腿：feet 每隻可寫 hip（髖抬大腿，向前正，-45～140°）和 knee（膝屈曲，0伸直～150°）。小人腿很短、大腿藏在上衣下襬裡：hip:85,knee:90＝大腿往前、鞋剛好碰地（像往前跨）；抬膝讓腳離地要 hip:120～135、knee 跟 hip 差不多（小腿垂直）。沒踩地的腳不會低於地面。腳掌 rot 是相對小腿的角度。支撐腳寫 plant:true，dx/dy 是相對原來落腳點；下沉 body.dy 時會自動屈膝。關鍵格持續寫支撐腳 plant:true。側身顯示前後抬腿最清楚；左右側的角度相同。',
            '動作要有重量感：起手先往反方向蓄一下、停的時候有一點回彈；不要每個部位一起同時動，頭和拳頭可以晚一點點跟上。',
        ].join('\n');
    }
    function parseMotion(txt, overrides) {
        const s = String(txt).replace(/```(?:json)?/gi, '');
        const a = s.indexOf('{'), b = s.lastIndexOf('}');
        if (a < 0 || b <= a) throw Error('模型回的不是動作');
        return norm({...JSON.parse(s.slice(a, b + 1)), ...overrides});
    }

    // ── 播放（照工坊 frame() 的順序；物件只擺不開門、沒有拖圓點）──
    let seqN = 0;
    const keyOf = new WeakMap();
    function prep(m) {
        const n = norm(m);
        n.objects = (n.objects || []).filter(o => { try { const P = parseObj(o.name); return P && !P.err; } catch (e) { return false; } });
        if (!n.objects.length) delete n.objects;
        return n;
    }
    // 同一個動作同一個人只裝一次（衣櫥會記住每個動作的框，換動作要換新名字）
    function ensure(c, m, i) {
        let mp = keyOf.get(c); if (!mp) { mp = new Map(); keyOf.set(c, mp); }
        if (!mp.has(m)) { const key = 'mvlife' + (++seqN); install(c, m, m.tracks[i], key); mp.set(m, key); }
        return mp.get(m);
    }
    function render(el, m, list, t, opt) {
        svg = el; cur = m; chars = { a: list[0], b: list[1] };
        const duo = m.people === 2 && list[1];
        const CX = 194, GROUND = 370, Wd = (duo ? m.gap + 400 : 440) + 240;
        const spreadY = duo ? Math.abs(m.gapY) : 0;
        el.setAttribute('viewBox', [CX - Wd / 2, -150 - spreadY / 2, Wd, 620 + spreadY].join(' '));
        const mt = mtime(m, t), u = ((mt / m.len) % 1 + 1) % 1;
        const objs = m.objects ? placeObjs(m, u, CX, GROUND) : []; lastObjs = objs;
        const people = [];
        const now = performance.now();
        const one = (c, i) => {
            const key = ensure(c, m, i);
            const tr = m.tracks[i], s = sample(tr.keys, u), face = faceAt(tr, u);
            const view = face === 'front' ? 'front' : face === 'back' ? 'back' : 'side';
            const inner = c.inner({ motion: key, view, t: mt, expr: s.expr || (opt && opt.expr) || undefined, blink: s.sleep ? 1 : undefined, clock: now / 1000 + i * 1.7 });
            const cx = view === 'side' ? 198 : 190;
            let sx = CX - cx + clamp(s.move.x, -500, 500);
            if (duo) { const dir = i === 0 ? 1 : -1; sx += -dir * m.gap / 2 + dir * s.x; }
            let my = clamp(s.move.y, -260, 200);
            const hop = seatHopAt(tr, u, seatHopLen(m.len)), hob = hop && objs.find(o => o.name === hop.name);
            const rd = hob ? null : rideAt(tr, u), rob = rd && objs.find(o => o.name === rd);
            if (rob) { const at = rob.seatW || { x: rob.gx, y: rob.gy }; sx = at.x - cx + clamp(s.move.x, -500, 500); my = at.y - GROUND + clamp(s.move.y, -260, 200); }
            let sc = clamp(1 + (rob ? rob.y + clamp(s.move.y, -260, 200) : my) * 0.0015, .6, 1.3);
            if (rob && s.sit > 0) my += sitDrop(c) * s.sit * sc;
            if (hob) {
                const at = hob.seatW || { x: hob.gx, y: hob.gy }, ssc = clamp(1 + hob.y * 0.0015, .6, 1.3);
                const ssx = at.x - cx, smy = at.y - GROUND + sitDrop(c) * s.sit * ssc, k = hop.k;
                sx += (ssx - sx) * k; my += (smy - my) * k; sc += (ssc - sc) * k;
                if (hop.moving) my -= Math.sin(Math.PI * k) * 40;
            }
            if (duo && !rob) my += (i === 0 ? -.5 : .5) * m.gapY;
            const flip = face === 'right' ? ' translate(' + (2 * cx) + ',0) scale(-1,1)' : '';
            const tf = 'translate(' + sx.toFixed(1) + ',' + my.toFixed(1) + ') translate(' + cx + ',' + GROUND + ') scale(' + sc.toFixed(3) + ') translate(' + (-cx) + ',' + (-GROUND) + ')' + flip;
            people.push({ i, face, view, draft: null, pose: s, model: c.M.D, y: my, hold: holdAt(tr, u), html: '<g data-who="' + i + '" transform="' + tf + '">' + inner + '</g>' });
        };
        one(list[0], 0); if (duo) one(list[1], 1);
        people.sort((p, q) => p.y - q.y);
        const ob = objs.slice().sort((a, b) => a.y - b.y);
        el.innerHTML = ob.map(o => '<g data-obj="' + o.n + '" transform="' + o.tf + '">' + o.P.back + '</g>').join('') +
            people.map(p => p.html).join('') +
            ob.map(o => o.P.front ? '<g data-obj="' + o.n + '" data-front="1" transform="' + o.tf + '">' + o.P.front + '</g>' : '').join('');
        people.forEach(p => {
            const g = el.querySelector('g[data-who="' + p.i + '"]');
            if (p.face === 'left' || p.face === 'right') tiptoe(g, p.pose.tip);
            arrangePose(g, p.pose, p.face);
            turnAnkles(g, p.pose, p.face, p.model);
            drawLegRig(g, p);
            if (p.pose.layerOrder || autoLayerOrder(p.pose, ['left', 'right'].includes(p.face))) arrangePoseLayers(g, p);
            if (p.pose.zzz) drawSleepLetters(g, u);
        });
        if (duo) holdHands(people);
        if (duo) placePartnerLimbs(people, m, u);
        drawProps(m, u, people);
    }
    // ── 給別的畫面接腿（12-12）：衣櫥自己的動作（例：OS_RAW_MOVES.installAction 裝的跳舞、編舞台）腳也走工坊的腿，不另做一套
    //   legRig(c, key)：另裝一份 key+'~leg'（原動作不動）。每格先照原動作算，腳當成踩地的骨架腳（plant），
    //     照 solveLeg（legReach 從腳的位置反推）放到腿搆得到的地方；同 make1 對 hasLegRig 腳的做法。
    //   legs(el, g, c, key, view, t)：衣櫥照那個 key 畫好這一格（g 底下有 data-mochi="body"、el 是它所在的 <svg>）之後，
    //     照 render 的順序補腿：turnAnkles → drawLegRig（兩節腿、褲管）。
    function legPose(M, side, p) {
        const r = side ? M.restSide() : M.rest(), n = (v) => +v || 0;
        return { body: { dy: n(p.body.dy) - n(r.body.dy), rot: n(p.body.rot) - n(r.body.rot), sx: (+p.body.sx || 1) / (+r.body.sx || 1), sy: (+p.body.sy || 1) / (+r.body.sy || 1) },
            feet: p.feet.map((f, i) => ({ dx: n(f.dx) - n(r.feet[i].dx), dy: n(f.dy) - n(r.feet[i].dy), rot: 0, plant: true })),
            fists: [], tip: 0, sit: 0, rest: r };
    }
    function legRig(c, key) {
        const M = c && c.M;
        if (!M || !M.MOTIONS || !M.MOTIONS[key] || /~leg$/.test(key)) return key;
        const k2 = key + '~leg';
        [false, true].forEach(side => {
            const T = side ? M.SIDE_MOTIONS : M.MOTIONS, base = T && T[key];
            if (!base || (T[k2] && T[k2].__base === base)) return;   // 同名動作重裝過（編舞台每改一格就重裝同一個名字）→ 包新的那份，不沿用舊的
            T[k2] = Object.assign({}, base, { __base: base, at(t) {
                const p = base.at(t);
                if (!p || !p.feet) return p;
                const s = legPose(M, side, p), n = (v) => +v || 0;
                p.feet.forEach((f, i) => { const leg = solveLeg(M.D, side, i, s); f.dx = n(s.rest.feet[i].dx) + leg.ankle.x - leg.rest.x; f.dy = n(s.rest.feet[i].dy) + leg.ankle.y - leg.rest.y; });
                p.plant = true; p.sit = 0;
                return p;
            } });
        });
        return M.MOTIONS[k2] ? k2 : key;
    }
    function legs(el, g, c, key, view, t) {
        const M = c && c.M, side = view === 'side', T = M && (side ? M.SIDE_MOTIONS : M.MOTIONS), mo = T && T[key];
        if (!mo || !g || !g.querySelector('[data-mochi="body"]')) return false;
        const pose = legPose(M, side, mo.at(t)), face = side ? 'left' : view === 'back' ? 'back' : 'front';
        svg = el; chars = { a: c, b: null };
        turnAnkles(g, pose, face, M.D);
        drawLegRig(g, { i: 0, face, view, pose, model: M.D });
        return true;
    }
    // 這段動作一圈幾秒（含 stay 停的）；once 的播到最後一格停
    const lengthOf = (m) => cycleOf(m);
    function parse(txt, over) { return prep(parseMotion(txt, over)); }
    function setExprs(list) { exprs = Array.isArray(list) ? list : []; }
    const api = { render, parse, prep, norm, system, lengthOf, setExprs, legRig, legs, builtin: () => BUILTIN.map(prep), objects: () => Object.keys(objLib || {}), props: () => Object.keys(Object.assign({}, PRESET_PROPS, propLib || {})) };
    W.OS_MOTION_PLAY = api; window.OS_MOTION_PLAY = api;
})();
