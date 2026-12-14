// ----------------------------------------------------------------
// [檔案] os_mock_packs.js（測試模式的內建假回覆包：素顏企劃 RAW）
//   測試模式開著時，遊戲每一通叫文字模型都不叫模型，改由 os_mock.js 從這裡骰一則回覆，讓自動測試能跑完一輪、找出流程斷在哪。
//   鍵＝「任務/標籤」（優先）或只寫任務（同任務沒對到標籤時用）；值＝一串候選，字串或 (ctx) => 字串。
//   每則回覆照那一通 system 要的格式寫，並且過得了那一通的解析：
//     raw_people → os_raw_agency_ui.js People.write；raw_meet → Meet.write＋OS_SIDE_PLAY.content；
//     raw_card → CardNote.parse／parseAlbum；raw_pair → Pair.parse、Pair.backfill、Pair.bigScene；raw_live／raw_pair 這週的戲 → Batch.write（=== 第N場 === 分場＋每場 <memo id="第N場">）；
//     raw_week_plot → OS_RAW_PLOT.parseWeek（劇本＋<choice>／<trend>／<memo>／<debt>）；raw_week_end → 劇本；
//     raw_circle → Circle.parse＋OS_RAW.circleApply；raw_studio → os_raw_studio.js 的 briefParse／lyricParse／replyParse／
//     mvStoryParse、<zh>／<sound> 那幾段，生活版 MV → OS_RAW_MVLIFE.parse（動作過 os_motion_play.js 的 prep）。
//   名字、段落 key、圈 id、大粉 id 一律從 prompt 抓（抓不到才退回 ctx.members），解析時才對得上；
//   只寫任務的那幾個鍵看 system 長什麼樣自己分流，標籤改了也照樣回對的格式。
//   測 tmp/mock_dice/pack_test.cjs（每個鍵每則候選丟進真正的解析函式）。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    // ── 小工具
    const str = (x) => String(x == null ? '' : x);
    const sysOf = (c) => str(c && c.system);
    const userOf = (c) => str(c && c.user) || str(c && c.prompt);
    const at = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];
    const g1 = (text, re) => { const m = str(text).match(re); return m ? str(m[1]).trim() : ''; };
    const memberNames = (c) => ((c && c.members) || []).map(m => m && m.name).filter(Boolean);
    const fill = (t, o) => str(t).replace(/\{(\w+)\}/g, (_, k) => (o[k] != null ? o[k] : '{' + k + '}'));
    // 「名字（…」開頭的行：pairBrief、cardBrief、liveBrief、補關係那通都這樣列人
    const NOT_NAME = /^(歌詞|這首歌|團員|段落|歌名|現在|兩人|這場|出鏡|粉絲|第|新大粉|大粉|【)/;
    function nameLines(text) {
        const out = [];
        str(text).replace(/^([^\s（(：:，,。【\[<]{1,10})（/gm, (_, n) => { if (!NOT_NAME.test(n) && !out.includes(n)) out.push(n); return ''; });
        return out;
    }
    // marker 那一行底下連著列出的人（遇到空行或不是「名字（」的行就停）
    function namesAfter(text, marker) {
        const t = str(text), i = t.indexOf(marker);
        if (i < 0) return [];
        const out = [];
        for (const ln of t.slice(i + marker.length).split('\n')) {
            const m = ln.match(/^([^\s（(：:，,。]{1,10})（/);
            if (!m) { if (out.length || ln.trim()) break; continue; }
            if (!out.includes(m[1])) out.push(m[1]);
        }
        return out;
    }
    // 錄音室的「團員：」一段（whoIs：名字，22 歲，主唱。…），一人一行、空行結束
    function crewNames(text) {
        const t = str(text), i = t.indexOf('團員：');
        if (i < 0) return [];
        const out = [];
        for (const ln of t.slice(i + 3).split('\n')) {
            if (!ln.trim()) break;
            const n = ln.split(/[，,。]/)[0].trim();
            if (n && n.length <= 10 && !out.includes(n)) out.push(n);
        }
        return out;
    }
    const orMembers = (c, found) => (found && found.length ? found : memberNames(c).length ? memberNames(c) : ['練習生']);
    const isGirl = (text) => /女團|gender: female|female/.test(str(text)) && !/男團/.test(str(text));
    const heShe = (t, girl) => str(t).replace(/\{他\}/g, girl ? '她' : '他');
    const enHer = (t, girl) => girl ? str(t).replace(/\bhimself\b/g, 'herself').replace(/\bhim\b/g, 'her').replace(/\bhis\b/g, 'her').replace(/\bhe\b/g, 'she') : str(t);

    // ── 星探找來的人（raw_people）
    const BOY_NAMES = ['尹可楨', '蔡承遠', '嚴柏霖', '邵子謙', '馮以恆', '翁睿川', '鄒弘毅', '溫景行', '葛書宇', '龐宥廷', '程又銘', '柯禹辰'];
    const GIRL_NAMES = ['宋芷晴', '卓語彤', '溫若棠', '黎采萱', '郝以寧', '葉知秋', '汪曉蔓', '簡亭妤', '褚思穎', '白雨涵', '柯念恩', '季曉霏'];
    // 同一批不撞名、不撞姓，也不撞 <taken> 裡的名字
    function freshNames(pool, taken, n, v) {
        const out = [];
        for (let k = 0; k < pool.length && out.length < n; k++) {
            const nm = at(pool, v * 4 + k);
            if (taken.indexOf(nm) >= 0 || out.includes(nm) || out.some(x => x[0] === nm[0])) continue;
            out.push(nm);
        }
        while (out.length < n) out.push(at(pool, out.length + 7));
        return out;
    }
    const PROFILES = [
        { tagline: '夜市收攤後在騎樓練舞的人。', found: '黎昂去夜市牽車那晚，看見{他}在收好的飲料攤旁邊對著鐵捲門的倒影練舞。音響是一支手機，聲音小到只有{他}自己聽得到。黎昂站著看完三首才走過去。',
            life: '跟阿嬤住在老公寓四樓，白天上補校，晚上顧攤到十一點。存錢買了一雙舞鞋，捨不得在柏油路上穿。',
            personality: '很能忍，被念也只是點頭，練到對為止。可是什麼都自己吞，受不了的時候會一聲不吭消失兩天。',
            why: '想讓阿嬤在電視上看到{他}一次。不太說的是，{他}很怕自己一輩子只是個顧攤的。', habits: '口袋裡永遠有吸管、等人時原地踩拍子、飲料一定去冰',
            voice: '話少，句尾常加「應該吧」。「我再跳一次，剛剛那個不算。」', leon: '腳下那雙鞋比命還寶貝。在柏油路上跳了一年都沒摔，底子是真的。',
            outfit: 'a faded black hoodie and loose gray track pants with an apron string still tied at the waist', scene: 'under a night market arcade beside a shuttered drink stall, caught mid-turn with a shy grin',
            feature: 'a small burn scar on the back of the left hand', sing: 'a husky low-mid voice, steady on rhythm, better at short punchy lines than long notes' },
        { tagline: '把詩歌唱成 R&B 的詩班逃兵。', found: '黎昂在教會後門等人修車，聽見{他}在空無一人的禮拜堂裡把詩歌改了轉音唱。被抓包的時候{他}第一句話是「不要跟牧師說」。',
            life: '爸媽開早餐店，{他}每天五點起來煎蛋，下午去大學旁聽音樂系的課，沒有學籍。',
            personality: '嘴甜，很會讓長輩開心。也太會看臉色，一首歌唱到一半發現有人皺眉，就自己先改掉。',
            why: '想唱一首不用為誰改的歌。沒說出口的是，{他}不確定自己原本的聲音長什麼樣。', habits: '講電話會不自覺哼和聲、早餐只吃自己煎壞的蛋、記得每個人的生日',
            voice: '語氣軟，愛用疊字。「好好好，我再來一遍嘛。」', leon: '轉音多到我頭暈，但那口氣是穩的。把花招拿掉，剩下的都能用。',
            outfit: 'a cream knit cardigan over a white collared shirt', scene: 'inside an empty chapel with stained glass light, looking back over the shoulder, startled',
            feature: 'a thin silver cross earring in one ear', sing: 'a smooth, bright tenor with easy runs and a soft falsetto, at home in R&B ballads' },
        { tagline: '會修腳踏車的街舞社社長。', found: '河濱籃球場邊，{他}一邊幫小學生修腳踏車鏈條一邊示範地板動作，滿手機油還能倒立。黎昂問{他}要不要來試鏡，{他}先問有沒有包吃。',
            life: '一個人在外面租雅房，白天在單車行打工，晚上帶社團學弟練舞，房租常常晚交。',
            personality: '大方、講義氣，誰有事都先衝。也因為太愛罩人，自己的事永遠排最後，練習一直被打斷。',
            why: '想讓社團那群小鬼知道跳舞能當飯吃。私心是想要一張不用再搬家的床。', habits: '指甲縫永遠洗不乾淨、隨身帶六角扳手、看到台階就想翻',
            voice: '大嗓門，講話很衝。「沒差啦，我來就好。」', leon: '手上那層繭是撐地撐出來的。身體比腦袋聰明，教一次就會。',
            outfit: 'an oversized orange windbreaker, cargo shorts and scuffed high-top sneakers', scene: 'at a riverside basketball court at dusk, crouching next to a bicycle with a wrench, grinning',
            feature: 'grease-stained fingers and a bandage on one knuckle', sing: 'a raspy, energetic mid-range voice, strongest in rap and shouted ad-libs' },
        { tagline: '在鋼琴酒吧代班的音樂系休學生。', found: '{他}在一間快倒的鋼琴酒吧代班，客人點了一首老情歌，{他}彈到一半自己唱了起來，唱完店裡安靜了好幾秒。黎昂付了那晚的酒錢，問{他}明天有沒有空。',
            life: '音樂系念到大二休學，跟家裡鬧僵，現在睡在酒吧樓上的儲藏室。白天接家教，晚上彈琴。',
            personality: '耳朵很挑，一點走音都受不了，常當面指出來。對自己更狠，錄十次都嫌不夠，旁人看了會累。',
            why: '想證明休學不是逃走。說不出口的是，{他}很想讓爸媽來聽一次。', habits: '手指在桌面上練指法、只喝熱水、譜上寫滿鉛筆字又擦掉',
            voice: '咬字清楚、語氣冷。「這裡降半音，你聽不出來嗎？」', leon: '耳朵準到討人厭。要他少挑別人毛病，先讓他承認自己會累。',
            outfit: 'a black turtleneck and a long charcoal coat', scene: 'at an old upright piano in a dim bar, one hand still on the keys, looking up',
            feature: 'round wire-rimmed glasses', sing: 'a clear, controlled high baritone with precise pitch, built for slow ballads and long held notes' },
        { tagline: '手機裡存了三百支翻跳影片的高中生。', found: '{他}在捷運站的玻璃牆前錄翻跳，被站務員趕了兩次還是回來。黎昂看{他}一個鏡頭拍了十一遍，第十二遍那次連路人都停下來看。',
            life: '高三，住家裡，爸媽希望{他}考公職。每天放學先去補習班報到，翹掉後半堂去練。',
            personality: '倔強、不服輸，被說不行就偏要做到。嘴硬，明明很在意別人的評價，留言一則一則看到半夜。',
            why: '想要一個不用偷偷來的舞台。不說的是，{他}怕考不上，也怕考上。', habits: '走路會對著反光的地方確認動作、手機殼貼滿貼紙、吃東西很快',
            voice: '語速快，常反問。「我哪裡跳錯？你說啊。」', leon: '鏡頭感是天生的，知道自己哪個角度好看。就是太在意留言，得有人替他關手機。',
            outfit: 'a school uniform shirt untucked under a navy varsity jacket', scene: 'in front of a glass wall in a metro station, filming with a phone propped on a backpack, mid-pose',
            feature: 'a row of small colorful hair clips on one side', sing: 'a bright, light young voice with a sharp tone, good at quick catchy hooks' },
        { tagline: '在海產店後場邊刮魚鱗邊唱老歌。', found: '黎昂去港邊海產店吃宵夜，後場傳來有人邊刮魚鱗邊唱老歌，一個轉音也沒放過。老闆說那是自己姪子，叫出來的時候{他}還穿著塑膠圍裙。',
            life: '國中畢業就在叔叔店裡幫忙，住在店的二樓。休假那天會騎車去海邊坐一整個下午。',
            personality: '溫和、好相處，什麼工作都接。只是太不會拒絕，想要什麼說不出口，別人以為{他}都可以。',
            why: '想唱自己的歌給整條街聽。藏起來的那部分是，{他}覺得自己不配。', habits: '身上有淡淡的海水味、聽到船笛會回頭、唱歌前一定清兩次喉嚨',
            voice: '慢條斯理，帶點台灣國語腔。「好啊，你說怎樣就怎樣。」', leon: '嗓子是在油煙裡練出來的，粗但有力。給他一支好麥克風，會嚇到所有人。',
            outfit: 'a plain white tee under a yellow rubber apron, rolled-up jeans and rain boots', scene: 'at the back of a seafood restaurant by the harbor, holding a fish scaler, laughing at the camera',
            feature: 'a small hook-shaped scar on the chin', sing: 'a warm, slightly grainy low tenor with strong vibrato, suited to old-school ballads and soulful chorus lines' },
    ];
    // <options> 裡的清單：hair: a | b | c
    function optList(text, key) { const m = str(text).match(new RegExp('^' + key + ':\\s*(.+)$', 'm')); return m ? m[1].split('|').map(x => x.trim()).filter(Boolean) : []; }
    function people(c, v) {
        const u = userOf(c), girl = /gender:\s*female/.test(u);
        const ids = [...u.matchAll(/<candidate id="([^"]+)">/g)].map(m => m[1]);
        const list = ids.length ? ids : ['c1'];
        const taken = g1(u, /<taken>([\s\S]*?)<\/taken>/);
        const names = freshNames(girl ? GIRL_NAMES : BOY_NAMES, taken, list.length, v);
        const hair = optList(u, 'hair'), hc = optList(u, 'hair_color'), eyes = optList(u, 'eyes'), skin = optList(u, 'skin');
        const pickOpt = (arr, i, d) => (arr.length ? at(arr, i) : d);
        return list.map((id, i) => {
            const P = at(PROFILES, v * 2 + i), w = (t) => heShe(t, girl);
            return '<candidate id="' + id + '"><name>' + names[i] + '</name><age>' + (17 + ((v * 3 + i * 2) % 7)) + '</age><tagline>' + w(P.tagline) + '</tagline><found>' + w(P.found) + '</found><life>' + w(P.life) + '</life>'
                + '<personality>' + w(P.personality) + '</personality><why>' + w(P.why) + '</why><habits>' + P.habits + '</habits><voice>' + P.voice + '</voice><sing>' + P.sing + '</sing><leon>' + (girl ? P.leon.replace(/他/g, '她') : P.leon) + '</leon>'
                + '<hair>' + pickOpt(hair, v + i * 3, 'short hair') + '</hair><hair_color>' + pickOpt(hc, v * 2 + i, 'black') + '</hair_color><eyes>' + pickOpt(eyes, v + i, 'dark brown') + '</eyes><skin>' + pickOpt(skin, v + i * 2, 'light') + '</skin>'
                + '<outfit>' + enHer(P.outfit, girl) + '</outfit><scene>' + enHer(P.scene, girl) + '</scene><feature>' + enHer(P.feature, girl) + '</feature></candidate>';
        }).join('\n');
    }

    // ── 週日偶遇（raw_meet）
    const MEET_TRAINEE = [
        { title: '便利商店大夜班', card: '{name}｜便利商店大夜班｜會背所有菸的編號',
            found: '你帶{buddy}在{place}找肯借插座的店家，{name}把你誤認成來應徵的工讀生，硬塞了一張排班表。你解釋了半天，{他}才紅著臉道歉，說只是太想有人接晚班。聊到一半{buddy}隨口哼了一句，{他}居然接著唱完。走的時候{他}把名牌撕下來給你，說這就是名片。',
            life: '{他}在學校附近的便利商店做大夜班，白天睡到下午，晚上一邊補貨一邊聽歌，住在店後巷子的分租套房。',
            personality: '很熱心，什麼都想幫。熱心過頭，常把別人的事攬成自己的，最後兩邊都顧不好。',
            voice: '講話快、愛道歉。「啊對不起對不起，我以為你是來上班的。」', want: '{他}喜歡唱歌，但沒想過能拿來當工作。卡在每個月的房租，不敢辭掉大夜班。',
            next: '平日晚上十一點以後去那家店，{他}在的時候會請你喝快過期的咖啡。', again1: '你又經過那家店，{他}隔著玻璃對你比了一個麥克風的手勢。', again2: '{他}把一張手寫歌詞塞給你，說是半夜沒客人時寫的，叫你別笑。',
            outfit: 'a convenience store uniform vest over a gray hoodie', sing: 'a soft, breathy mid-range voice with a natural vibrato, comfortable in gentle verses',
            spark: ['被塞了一張排班表', '原來半夜也有人在偷偷唱。', '有點被認可'],
            lines: ['|{name}一把抓住你的袖子。', 'N|你是來面試的吧？晚班缺人缺很久了！', 'M|我不是……我是帶{buddy}出來的。', 'N|那、那{buddy}要不要來？', 'B|我不打工啦，我是練習生。', '|{buddy}隨口哼了兩句，{name}居然順著接下去唱完。', 'M|……你也唱歌？', 'N|沒有啦，上班太無聊，跟著廣播亂唱的。', 'N|這個給你。上面有名字，算名片。'] },
        { title: '補習班櫃檯工讀', card: '{name}｜補習班櫃檯｜影印機修得比老師快',
            found: '你在{place}的騎樓躲雨，{name}抱著一疊考卷衝進來，撞翻了{buddy}手上的飲料。{他}一邊道歉一邊拿考卷背面幫忙擦，擦到一半發現擦的是明天要發的模擬考。三個人看著那疊濕掉的考卷笑了出來。雨停前{他}在一張便條紙上寫了名字給你。',
            life: '白天念夜大前的先修班，下午在補習班櫃檯排課、修影印機，晚上回家幫忙帶妹妹。',
            personality: '反應快、很會圓場，再尷尬都能笑著帶過。可是笑著帶過的事太多，連自己難過都會先開玩笑。',
            voice: '愛講冷笑話，講完自己先笑。「這張考卷以後一定會漲價，有我的飲料漬。」', want: '{他}在學校社團跳過舞，一直覺得那是自己最像自己的時候。現實是家裡要{他}先穩定下來。',
            next: '下雨天去那條騎樓，{他}下課會在那裡等公車；帶點熱的過去，{他}會聊很久。', again1: '你又在騎樓碰到{他}，{他}舉起一疊乾的考卷說這次沒濕。', again2: '{他}說妹妹在電視上看到練習生的節目，問你那是不是真的很累。',
            outfit: 'an oversized beige trench coat over a striped tee, a tote bag full of papers', sing: 'a bright, clean mid-high voice with crisp diction, good at quick playful lines',
            spark: ['濕掉的一疊考卷', '這種狼狽的下午，好像也不壞。', '莫名好笑'],
            lines: ['|{name}抱著考卷衝進騎樓，一頭撞上{buddy}。', 'N|啊！對不起對不起！', 'B|我的飲料……', 'N|我幫你擦！', '|{name}抽出一張考卷就往地上抹。', 'M|等一下，那張是不是有寫字？', 'N|……明天的模擬考。', '|三個人對看一眼，同時笑出來。', 'N|算了，反正我也覺得這份出太難。雨停之前，交個朋友吧。'] },
        { title: '寵物店洗澡助手', card: '{name}｜寵物美容助理｜狗都比人喜歡我',
            found: '一隻柴犬從寵物店衝出來，拖著牽繩在{place}繞了一大圈，最後撲在{buddy}腳邊不走。追出來的{name}滿身泡泡，一邊道歉一邊哄狗，哄的方法是唱歌。那隻狗真的安靜下來了。{他}說這招只對狗有用，順手把店裡的名片給了你。',
            life: '{他}在寵物店幫狗洗澡，下班後去公園遛店裡寄養的狗。家裡就{他}一個人，養了一隻很老的貓。',
            personality: '跟動物相處比跟人自在，對誰都很溫柔。只是一遇到要拒絕人的時候就會躲，事情一拖再拖。',
            voice: '輕聲細語，像在哄東西。「乖，好了好了，不怕喔。」', want: '{他}很喜歡唱歌，可是在人前會緊張到發抖。想試試看，又怕在人前唱不出來。',
            next: '傍晚去公園那條遛狗步道，{他}會帶著幾隻狗出現；狗先認識你，{他}才會放心。', again1: '那隻柴犬先認出你，拖著{他}跑過來。', again2: '{他}說昨天對著一整排籠子唱了一首完整的歌，狗都沒叫。',
            outfit: 'a pastel blue grooming apron over a white long-sleeve tee, damp sleeves rolled up', sing: 'a gentle, warm and airy voice, soothing and steady in soft melodies',
            spark: ['一隻柴犬撲在腳邊', '牠一定知道我今天心情不好。', '被治癒'],
            lines: ['|一隻柴犬撲到{buddy}腳邊，死都不走。', 'B|欸？牠怎麼了？', 'N|對不起！牠洗到一半逃出來了！', 'B|牠好像很喜歡我耶。', '|{name}蹲下來輕輕哼起歌，柴犬的耳朵慢慢垂下來。', 'M|……唱歌對牠有用？', 'N|只對狗有用，對人沒用。', 'N|有空帶{buddy}來玩，牠會記得。'] },
    ];
    const MEET_HELP = {
        choreo: { title: '接案編舞老師', card: '{name}｜自由接案編舞｜教到你會為止', what: '舞蹈教室外面', lines: ['|教室裡的音樂突然停了。', 'N|誰把我的音響線踢掉的？', 'M|……抱歉，是我們。', 'N|你們是哪間的？站姿都歪了，一看就沒人教。', 'B|你一眼就看得出來？', 'N|重心往前一點，膝蓋不要鎖死。對，就這樣。', '|{buddy}照著做，整個人站直了一截。', 'N|我下一堂要開始了。想學就來，學費照付。'] },
        vocal: { title: '錄音室和聲歌手', card: '{name}｜和聲・導唱｜別人的歌我唱過三百首', what: '錄音室樓下', lines: ['|{name}在樓梯間清嗓子，一個音拉得又穩又長。', 'B|……好厲害。', 'N|這叫暖聲，不叫厲害。你們也是來錄音的？', 'M|來看看而已，{buddy}是我們的練習生。', 'N|唱兩句我聽。……氣太淺，唱到後面會缺氧。', 'B|那要怎麼辦？', 'N|先學會用肚子喘。我趕下一個 session 了。', 'N|真的要練就打給我，別說是在樓梯撿到的。'] },
        stylist: { title: '二手衣改衣師傅', card: '{name}｜改衣・修補｜舊衣服交給我', what: '二手衣攤', lines: ['|{name}抓起{buddy}的袖子看了一眼。', 'N|這件誰幫你挑的？肩線整個掉下來。', 'B|……我自己。', 'N|難怪。別個別針，是不是像樣多了？', 'M|真的不一樣。', 'N|你們要上台？那更要穿對，鏡頭會放大所有歪掉的地方。', 'M|我們沒什麼預算。', 'N|沒預算才要找我。改一件打八折，限今天認識的人。'] },
        photo: { title: '小品牌接案攝影', card: '{name}｜攝影・修圖｜光對了什麼都對', what: '轉角咖啡店門口', lines: ['|快門聲響了一下。', 'N|抱歉，剛剛那個光太好，我忍不住。', 'M|你拍了我們？', 'N|拍了{buddy}。側臉很好看，可惜本人不知道。', '|{buddy}看著螢幕，耳朵慢慢紅起來。', 'B|可以傳給我們嗎？', 'N|可以，但下次要讓我正式拍一組。', 'N|工作室在三樓，沒電梯，爬上來算熱身。'] },
        driver: { title: '貨運司機', card: '{name}｜小貨車・搬家・跑腿｜一通電話就到', what: '路邊停車格', lines: ['|一台小貨車在你們旁邊急停，{name}探出頭。', 'N|欸，你們擋到我卸貨了。', 'M|對不起，我們馬上走。', 'N|抱著那麼重的音響要去哪？', 'B|公司……很遠，我們打算搭公車。', 'N|搭公車？那顆會先把你們的手搬斷。上車，順路。', 'M|這樣真的可以嗎？', 'N|油錢你出，聊天免費。以後要搬東西，打給我。'] },
    };
    const HELP_BIO = {
        life: '{他}一個人住在老社區的頂樓加蓋，工作時間很亂，有案子就接，沒案子就在附近的早餐店坐一整個早上。',
        personality: '說話直、不繞彎，看不順眼的當場講。這份直接讓人信得過，也常常讓第一次見面的人下不了台。',
        voice: '口氣很衝，但說完會補一句。「不是罵你，是真的歪了。」',
        want: '{他}年輕時也想過站上台，後來覺得在旁邊幫人比較踏實。看到這群沒人管的練習生，有點想起以前的自己。',
        next: '同一個時間再去那裡，帶一杯{他}愛喝的無糖豆漿；別一開口就談錢。',
        again1: '{他}遠遠看到你，揮了一下手，又低頭忙自己的事。', again2: '{他}問起上次那個練習生，說動作有沒有比較正了。',
    };
    const HELP_NAMES = { male: ['范振豪', '陶家銘', '龍志偉', '鄭國棟', '褚建良'], female: ['邱美鳳', '許淑貞', '卜雅琪', '孟佳玲', '傅秋萍'] };
    function helpKind(u) {
        const who = g1(u, /\nwho:\s*([^\n]+)/);
        return /choreograph/.test(who) ? 'choreo' : /vocal|session/.test(who) ? 'vocal' : /stylist|clothes/.test(who) ? 'stylist' : /photograph/.test(who) ? 'photo' : /drive/.test(who) ? 'driver' : '';
    }
    function vnScene(o) {
        const L = [
            '<content>',
            '[Bg|' + (o.season || '秋') + '|下午_' + o.place + '|Modern Style, 下午, ' + (o.season || '秋') + ', ' + o.place + ', ' + (o.bgObj || '人行道, 路燈, 招牌') + ', ' + (o.bgDesc || '週末下午人來人往的街角') + ']',
        ];
        o.rows.forEach(([who, expr, text]) => { L.push(who ? '[Char|' + who + '|' + expr + '|「' + text + '」]' : '[Nar|' + text + ']'); });
        L.push('</content>');
        return L.join('\n');
    }
    function meet(c, v) {
        const u = userOf(c), person = g1(u, /<person>([\s\S]*?)<\/person>/), girl = /gender:\s*female/.test(person);
        const taken = g1(u, /<taken>([\s\S]*?)<\/taken>/);
        const buddy = g1(u, /<buddy>[\s\S]*?名字：([^\n]+)/) || memberNames(c)[0] || '練習生';
        const place = g1(person, /（([^）]+)）/) || '徒步區';
        const fixedName = g1(person, /\nname:\s*([^\n]+)/);
        const trainee = /could become a trainee/.test(person) || /<options>/.test(u);
        const hk = trainee ? '' : helpKind(person);
        const T = trainee ? at(MEET_TRAINEE, v) : null, H = hk ? MEET_HELP[hk] : null;
        const name = fixedName || freshNames(trainee ? (girl ? GIRL_NAMES : BOY_NAMES) : HELP_NAMES[girl ? 'female' : 'male'], taken, 1, v + 1)[0];
        const o = { name, buddy, place, 他: girl ? '她' : '他' };
        const f = (t) => fill(heShe(t, girl), o);
        const base = T || Object.assign({}, HELP_BIO, H ? { title: H.title, card: H.card } : { title: '常在這一帶出沒的人', card: '{name}｜{place}的熟面孔' },
            { found: '你帶{buddy}在{place}辦事，{name}' + (H ? '在' + H.what + '跟你們起了一點小摩擦' : '剛好坐在旁邊') + '。本來只是一句抱怨，聊著聊著卻說到{buddy}的站姿和聲音，{他}一眼就看出問題在哪。你們多聊了幾句，臨走前{他}把名片塞給你，說有需要再打。',
                spark: ['被陌生人一眼看穿', '原來我在別人眼裡是這個樣子。', '不服又有點服'] });
        const rows = (T ? T.lines : H ? H.lines : ['N|你們也是來這裡的？', 'M|帶{buddy}出來走走。', 'N|站得很僵，放鬆一點。', 'B|……被看出來了。', 'N|這附近我很熟，有事可以找我。', 'M|那就先謝謝了。', 'N|不用謝，記得就好。']).map(t => f(t));
        // 劇本：旁白開場＋這個人、經紀人、跟著出門的練習生輪流講
        // 每行開頭 N|／M|／B| 是誰講（他／經紀人／跟著出門的練習生），只有 | 是旁白
        const vn = [['', '', f('週日下午，你帶著{buddy}來{place}，本來只是想把這週的事辦一辦。')], [buddy, 'Think', f('經紀人，這裡人好多，我們真的找得到嗎？')], ['經紀人', 'Neutral', '找得到，跟緊一點。']];
        rows.forEach((t, i) => { const k = t.slice(0, t.indexOf('|')), x = t.slice(t.indexOf('|') + 1); vn.push(k ? [k === 'N' ? name : k === 'M' ? '經紀人' : buddy, at(['Surprised', 'Neutral', 'Think', 'Happy'], i + v), x] : ['', '', x]); });
        vn.push(['', '', f('{name}轉身回去忙了。你低頭看著手上那張名片。')], [buddy, 'Happy', '經紀人，那個人好像不壞耶。']);
        const sp = (T && T.spark) || base.spark;
        const app = trainee ? '<hair>' + at(optList(u, 'hair').concat(['short hair']), v) + '</hair><hair_color>' + at(optList(u, 'hair_color').concat(['black']), v + 2) + '</hair_color><eyes>' + at(optList(u, 'eyes').concat(['dark brown']), v) + '</eyes><skin>' + at(optList(u, 'skin').concat(['light']), v + 1) + '</skin><outfit>' + enHer(T.outfit, girl) + '</outfit><sing>' + T.sing + '</sing>' : '';
        return '<person><name>' + name + '</name><age>' + (trainee ? 18 + v : 27 + v * 6) + '</age><title>' + f(base.title) + '</title><card>' + f(base.card) + '</card><found>' + f(base.found) + '</found><life>' + f(base.life) + '</life><personality>' + f(base.personality) + '</personality>'
            + '<voice>' + f(base.voice) + '</voice><want>' + f(base.want) + '</want><next>' + f(base.next) + '</next><again1>' + f(base.again1) + '</again1><again2>' + f(base.again2) + '</again2>' + app + '</person>\n'
            + vnScene({ place, season: at(['春', '夏', '秋', '冬'], v), rows: vn }) + '\n'
            + '<spark><moment>' + f(sp[0]) + '</moment><heart>' + f(sp[1]) + '</heart><feel>' + sp[2] + '</feel></spark>';
    }

    // ── 小卡背面（raw_card）
    const CARD_NOTES = [
        '錄到第九遍那句才過，TRI 說我換氣像在嘆氣。這張是那天晚上拍的，眼睛還腫，不准笑。',
        '宿舍冰箱的布丁是我吃的。對不起。買到這張的你也幫我保密，拜託。',
        '練習室鏡子左下角有一道裂痕，我每天都站在那裡。下次來看我們，可以找找看。',
        '副歌我唱的不多，但每一句都很用力。你聽得出來哪句是我嗎？',
        '拍這張的時候旁邊一直有人講冷笑話，所以我其實是在忍笑。總之，吃飯了嗎？',
        '最近每天睡五個小時，但想到這張會被你買走，好像也還行。下次見。',
        '我不太會寫這種東西。就是，謝謝你翻過來看。',
        '錄音間暖氣壞了，大家穿著外套唱完整首。這件外套是借來的，要還。',
        '經紀人說背面要寫滿，我寫不滿。這裡畫一個太陽代替。',
        '那天下雨，我們在頂樓躲雨也在練。你那邊也下雨了嗎？',
    ];
    const CARD_SHOTS = [
        'a self-shot selfie held high on the bottom bunk in the dorm, half his face hidden by a pillow, sleepy eyes',
        'a teammate secretly shooting him through the practice room door gap while he ties his shoelace on the floor',
        'a mirror selfie in the practice room with a cracked corner in the glass, towel on his neck, deadpan face',
        'the manager snapping him at a convenience store counter at night, holding two cups of instant noodles, laughing',
        'a close-up from slightly below in the recording booth, headphones on, eyes closed, mid-note',
        'a studio photographer shooting him on a stool against a plain backdrop, chin on his hand, not smiling',
        'a teammate shooting him on the rooftop at dusk from a distance, his back to the camera, looking at the city',
        'a self-shot top-down photo of him lying on the practice room floor among water bottles, giving a tired peace sign',
    ];
    const DOODLES = ['heart', 'star', 'smile', 'note', 'sun', 'none'];
    const ALBUMS = [
        { g: 'all members in their stage outfits standing on a wet rooftop at blue hour, city lights behind them, one member sitting on the ledge', t: 'a single half-empty coffee cup on a rain-streaked windowsill, soft gray light, two blurred silhouettes outside', gl: '我們還在練，等你下次來聽。', tl: '杯子裡還留著一半' },
        { g: 'the members crowded on a dorm sofa in stage outfits, shoulders touching, warm lamp light, one looking away from the camera', t: 'an empty practice room at night, a single spotlight on the floor, untied sneakers in the corner', gl: '這張是我們第一次全員都沒閉眼。', tl: '鞋帶又鬆了一次' },
        { g: 'all members walking in a line across a pedestrian crossing at sunset in stage outfits, mid-step, long shadows', t: 'laundry swaying on a rooftop line against a pink sunset, two soda cans on the ledge', gl: '從這裡走出去，下一站一起去。', tl: '讓風把今天吹走' },
    ];
    function card(c, v) {
        const u = userOf(c), s = sysOf(c);
        const shot = /<shot>/.test(s) || /wear="/.test(s), album = /<album>/.test(s);
        const girl = /女團/.test(u);
        let names = namesAfter(u, '寫背面的人：');
        if (!names.length) names = orMembers(c, nameLines(u));
        const out = names.map((n, i) => '<card who="' + n + '" sign="' + at(['', '小', 'by '], v + i) + n.slice(-1) + (v === 2 ? '。' : '') + '" doodle="' + at(DOODLES, v * 2 + i) + '"' + (shot ? ' wear="' + at(['own', 'stage'], v + i) + '"' : '') + '>\n'
            + (shot ? '<shot>' + enHer(at(CARD_SHOTS, v * 3 + i), girl) + '</shot>\n' : '') + '<note>' + at(CARD_NOTES, v * 3 + i) + '</note>\n</card>');
        if (album) { const A = at(ALBUMS, v); out.push('<album>\n<group_shot>' + A.g + '</group_shot>\n<theme_shot>' + A.t + '</theme_shot>\n<group_line>' + A.gl + '</group_line>\n<theme_line>' + A.tl + '</theme_line>\n</album>'); }
        return out.join('\n');
    }

    // ── 團員之間（raw_pair）
    const PAIR_EVENTS = [
        { lines: [['', '（練習結束，{A}把毛巾甩到{B}肩上。）'], ['A', '你的。剛剛掉在音響旁邊。'], ['B', '（聞了一下）……這不是我的，是你的。'], ['A', '那你剛剛擦臉的那條是誰的？'], ['', '（兩個人對看三秒，同時把毛巾丟進洗衣籃。）']], rel: '拿錯毛巾，誰也不肯先認', delta: 2, big: 'no' },
        { lines: [['', '（便當送來，只剩最後一個雞腿的。）'], ['B', '我今天練了四個小時。'], ['A', '我練了四個半。'], ['B', '（把便當推過去）……拿去，下次換我。']], rel: '為了雞腿便當互相記帳', delta: -2, big: 'no' },
        { lines: [['', '（凌晨的練習室只剩他們兩個，音樂停了。）'], ['A', '這次中心位又是我，你是不是很不爽？'], ['B', '（沉默很久）……是。可是我更氣自己跳不好。'], ['A', '那明天早一個小時來，我陪你練那段。'], ['B', '（低頭笑了一下）你很煩欸。']], rel: '把中心位的心結說開了', delta: 8, big: 'yes' },
    ];
    function pairEvent(c, v) {
        const ns = orMembers(c, nameLines(userOf(c)));
        const A = ns[0], B = ns[1] || ns[0], E = at(PAIR_EVENTS, v);
        return E.lines.map(([w, t]) => '<line who="' + (w === 'A' ? A : w === 'B' ? B : '') + '">' + fill(t, { A, B }) + '</line>').join('\n')
            + '\n<rel>' + E.rel + '</rel>\n<delta>' + E.delta + '</delta>\n<big>' + E.big + '</big>';
    }
    const PAIR_FILL = [['同一天進公司，宿舍睡上下鋪', 35], ['為了中心位冷戰過一週', -25], ['一起偷吃宵夜被經紀人抓到', 20], ['錄音時互相糾正咬字，誰也不讓', 6], ['不太熟，只在電梯裡點頭', 0], ['借了錢沒還，嘴上說忘了', -12], ['半夜一起去便利商店，話不多但不尷尬', 15]];
    function pairFill(c, v) {
        const ns = orMembers(c, nameLines(userOf(c))), out = [];
        let k = v;
        for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) { const P = at(PAIR_FILL, k++); out.push('<pair a="' + ns[i] + '" b="' + ns[j] + '" v="' + (P[1] + v * 3) + '">' + P[0] + '</pair>'); }
        return out.join('\n');
    }
    function pairScene(c, v) {
        const ns = orMembers(c, nameLines(userOf(c))), A = ns[0], B = ns[1] || ns[0];
        const R = [
            [['', '練習室的燈只剩一排亮著，鏡子裡兩個人都沒說話。'], [A, 'Neutral', '你還不走？'], [B, 'Neutral', '你不也還在。'], ['', A + '把音樂重新放了一遍，又在同一個地方停下來。'], [A, 'Think', '這段我一直跳不順。'], [B, 'Surprised', '……我以為你什麼都會。'], [A, 'Sad', '我只是比較會裝。'], ['', B + '走到鏡子前，站到' + A + '旁邊。'], [B, 'Neutral', '我數拍子，你跟著我。'], ['', '音樂又響起來。這一次，兩個人的影子在鏡子裡對上了。'], [A, 'Happy', '……喂，剛剛那次是不是過了？'], [B, 'Happy', '過了。明天再說一次謝謝就好。']],
            [['', '宿舍的冰箱前面，兩個人同時伸手拿最後一瓶牛奶。'], [B, 'Angry', '我先看到的。'], [A, 'Neutral', '我先摸到的。'], ['', '僵持了五秒，牛奶被兩隻手一起握著。'], [B, 'Think', '……猜拳？'], [A, 'Happy', '三戰兩勝。'], ['', '第一局平手，第二局平手，第三局還是平手。'], [B, 'Surprised', '你是不是偷看？'], [A, 'Happy', '我們都出石頭，誰偷看。'], ['', A + '把牛奶倒成兩杯，一杯推過去。'], [B, 'Neutral', '……下次我買。'], [A, 'Happy', '記帳了喔。']],
            [['', '公演前一晚，頂樓的風很大。' + B + '一個人坐在水塔旁邊。'], [A, 'Neutral', '找你好久。'], [B, 'Sad', '明天我會不會又搞砸。'], [A, 'Think', '上次那個，大家早就忘了。'], [B, 'Sad', '我沒忘。'], ['', '風把晾著的衣服吹得啪啪響。' + A + '在' + B + '旁邊坐下。'], [A, 'Neutral', '那就記著吧，明天跳給它看。'], [B, 'Surprised', '……你今天講話怎麼這麼好聽。'], [A, 'Happy', '因為明天你站我旁邊，你掉拍我也會被罵。'], ['', B + '笑出聲來，把頭靠在膝蓋上。'], [B, 'Happy', '好啦，我不會掉。'], [A, 'Happy', '最好是。']],
        ];
        return vnScene({ place: at(['練習室', '宿舍廚房', '宿舍頂樓'], v), bgObj: at(['大鏡子, 木地板, 音響', '冰箱, 流理台, 餐桌', '水塔, 曬衣繩, 欄杆'], v), bgDesc: at(['只剩一排燈亮著的練習室', '深夜沒開燈的宿舍廚房', '風很大的公寓頂樓'], v), season: '冬', rows: at(R, v).map(r => r.length === 2 ? ['', '', r[1]] : r) });
    }
    const PAIR_MEMO = ['兩人為中心位冷戰過，表面客氣；說好公演後再談', '一起被經紀人抓到偷吃宵夜，之後常互相掩護', '錄音時互相糾正咬字，誰也不讓誰；還欠對方一頓飯'];
    // 演出來單場那通：劇本外另回一段兩人的記事
    function pairSceneMemo(c, v) { return pairScene(c, v) + '\n<memo>' + at(PAIR_MEMO, v) + '</memo>'; }
    // ── 這週的主戲（raw_week_plot）→ OS_RAW_PLOT.parseWeek：劇本（停在要拿主意那刻）＋兩到三個 <choice>（label／after／fx）＋<trend>＋<memo>＋帳的開結。
    //   名字從 user 的「名字（」行抓（主角排前面），帳的代號從「[db_…]」抓
    const WEEK_PLOT = [
        { place: '練習室', bgObj: '大鏡子, 木地板, 音響', bgDesc: '晚上只剩一排燈亮著的練習室', rows: [['', '題目是「{T}」。練習室裡只剩兩個人，音樂停在副歌前面。'], ['{A}', 'Think', '這段我們再對一次。'], ['{B}', 'Neutral', '對幾次都一樣，問題不在拍子。'], ['', '{A}把手機扣在地上，看著鏡子裡的{B}。'], ['{A}', 'Angry', '那你說問題在哪。'], ['{B}', 'Sad', '在我們兩個都不想讓。'], ['', '門外傳來腳步聲，兩個人同時轉頭看向你。']],
          ch: [['讓兩個人今晚先回去休息', '兩個人一前一後走出練習室，誰都沒說話。到了宿舍門口，{B}回頭說了一句明天見。', 'mood {A} +4\nrel {A}+{B} -3\nform {A} +5'],
               ['留下來陪他們把這段對完', '凌晨兩點，副歌終於對上了。{A}累到坐在地上，{B}丟了一瓶水過去。', 'rel {A}+{B} +6\nform {A} -6\nform {B} -6\ntrust {A} +3'],
               ['把這段改成兩個人各唱一半', '分好段落以後，兩個人都鬆了一口氣，但{B}看起來有點不甘心。', 'trust {B} -4\nmood {A} +3\nrep 團 +1']] },
        { place: '宿舍客廳', bgObj: '沙發, 矮桌, 泡麵', bgDesc: '深夜開著電視的宿舍客廳', rows: [['', '題目是「{T}」。宿舍客廳的電視開著，沒人在看。'], ['{A}', 'Neutral', '你也睡不著？'], ['{B}', 'Think', '在想明天的事。'], ['', '{B}的手機一直亮，是公司群組在跳訊息。'], ['{B}', 'Sad', '如果我跟不上，會不會拖累大家。'], ['{A}', 'Surprised', '你怎麼現在才講。'], ['', '兩個人一起看向剛進門的你。']],
          ch: [['坐下來聽他把話說完', '{B}講了很久，講到泡麵都涼了。最後他說，說出來好多了。', 'trust {B} +6\nmood {B} +5\nopen {B} 1'],
               ['叫他先睡，明天再談', '{B}點點頭回房間，門關上之前看了你一眼。', 'form {B} +6\ntrust {B} -3'],
               ['讓{A}陪他去頂樓吹風', '頂樓的風很大，{A}沒有多問，只是陪他站著。', 'rel {A}+{B} +7\nmood {A} -2\nmoney 團 -200']] },
    ];
    function weekPlot(c, v) {
        const u = userOf(c), ns = orMembers(c, nameLines(u)), A = ns[0], B = ns[1] || ns[0];
        const T = g1(u, /題目：([^\n]+)/) || '這週的事', debt = g1(u, /\[(db_[^\]]+)\]/), E = at(WEEK_PLOT, v), F = (t) => fill(t, { A, B, T });
        const script = vnScene({ place: E.place, bgObj: E.bgObj, bgDesc: E.bgDesc, season: '冬', rows: E.rows.map(r => r.length === 2 ? ['', '', F(r[1])] : [F(r[0]), r[1], F(r[2])]) });
        const choices = E.ch.map(([l, a, f]) => '<choice><label>' + F(l) + '</label><after>（測試回覆）' + F(a) + '</after><fx>' + F(f) + '</fx></choice>').join('\n');
        return script + '\n' + choices + '\n<trend>（測試回覆）' + A + '深夜還在練習室的照片被傳開</trend>\n<memo>（測試回覆）' + A + '和' + B + '這週為了「' + T + '」卡住，還沒真的說開</memo>'
            + (v % 2 ? '\n<debt act="open" who="' + B + '">（測試回覆）' + B + '說好下週要給一個答案</debt>' : '') + (debt ? '\n<debt act="close" id="' + debt + '">（測試回覆）這週說開了</debt>' : '');
    }
    function weekEnd(c, v) {
        const u = userOf(c), ns = orMembers(c, nameLines(u)), A = ns[0], B = ns[1] || ns[0];
        const pickd = g1(u, /經紀人的選擇：([^\n]+)/) || '那個決定';
        return vnScene({ place: at(['公司頂樓', '宿舍門口'], v), bgObj: '欄杆, 城市夜景', bgDesc: '夜裡的城市燈火', season: '冬', rows: [['', '', '（測試回覆）' + pickd + '之後過了一個禮拜。'], [A, 'Neutral', '那天你要是選別的，我們現在大概不會站在這裡。'], [B, 'Happy', '少來，你那天明明快哭了。'], ['', '', '風吹過來，兩個人都笑了。這件事就這樣留在這個團裡。']] });
    }
    function pairAny(c, v) { const s = sysOf(c); return /=== 第N場 ===/.test(s) ? weekPlays(c, v) : /<pair a=/.test(s) ? pairFill(c, v) : /<line who=/.test(s) ? pairEvent(c, v) : pairSceneMemo(c, v); }

    // ── 直播（raw_live）：三種場面（深夜素顏聊天、吃宵夜被問私事、唱到一半斷訊），出鏡一到三人都排得開
    function live(c, v) {
        const u = userOf(c);
        const ns = orMembers(c, namesAfter(u, '出鏡的人：'));
        const A = ns[0], B = ns[1] || '', C = ns[2] || '';
        const rows = [];
        const say = (who, expr, t) => rows.push([who, expr, t]), nar = (t) => rows.push(['', '', t]);
        if (v % 3 === 0) {
            nar('手機架在宿舍桌上，鏡頭裡的燈光有點黃。直播開始的音效響了。');
            say(A, 'Happy', '有人嗎？……有喔，三個人。不對，七個了。');
            nar('彈幕：「素顏好可愛」'); say(A, 'Surprised', '素顏……對，今天真的沒化。你們不要截圖。');
            nar('彈幕：「新歌什麼時候出」');
            if (B) { say(B, 'Happy', '這個我來回答：還不能說。'); say(A, 'Angry', '你不是說你要睡了嗎？'); say(B, 'Neutral', '聽到你在講我壞話就醒了。'); }
            else say(A, 'Think', '經紀人在鏡頭外面搖頭，所以還不能說。');
            nar('彈幕：「為什麼背景有一隻襪子」');
            if (C) { say(C, 'Neutral', '喔，在直播喔。嗨。那是我的襪子。'); nar('彈幕刷了一整排「襪子」。'); }
            nar('經紀人在鏡頭外舉起一張紙：「十二點了，睡覺」。'); say(A, 'Neutral', '……好，被抓到了。今天就到這裡。'); say(B || A, 'Happy', '晚安。下次會化妝。大概。');
        } else if (v % 3 === 1) {
            nar('便利商店買回來的關東煮擺了一桌，鏡頭被一碗熱湯的蒸氣糊掉一半。');
            say(A, 'Happy', '開了嗎？開了。我們在吃宵夜，你們看就好，不要餓。');
            nar('彈幕：「吃什麼！」'); say(A, 'Neutral', '蘿蔔、米血，還有一顆被搶走的貢丸。');
            if (B) { say(B, 'Think', '貢丸是我付錢的，不算搶。'); nar('彈幕：「你們吵架了嗎」'); say(A, 'Surprised', '沒有，我們很好。……對吧？'); say(B, 'Neutral', '看你等一下會不會把蘿蔔分我。'); }
            nar('彈幕：「哥哥有喜歡的人嗎」');
            say(A, 'Surprised', '這、這個不能問啦。下一題。');
            if (C) { say(C, 'Happy', '他有，他喜歡宿舍那台烘衣機。'); nar('彈幕笑成一整排「哈哈哈」。'); }
            nar('湯喝完了，鏡頭裡只剩空碗。'); say(A, 'Happy', '吃飽了，晚安。明天練習室見……不是，你們不會來練習室。'); say(B || A, 'Happy', '晚安，蘿蔔還我。');
        } else {
            nar('練習室的鏡子前，手機斜靠在水壺上。外面在下雨。');
            say(A, 'Neutral', '今天練完了，順便開一下。想聽什麼？只能一句。');
            nar('彈幕：「可以唱一句嗎」'); say(A, 'Happy', '好，一句喔。');
            nar('他清了清喉嚨，唱到第二個字，畫面卡住了。');
            nar('彈幕：「卡了」「卡在最醜的那一格」「截圖了」');
            say(A, 'Surprised', '剛剛是不是卡住了？如果你們有截到，拜託刪掉。');
            if (B) { say(B, 'Happy', '我有截到，我會好好保存。'); say(A, 'Angry', '你是哪一邊的？'); }
            if (C) { say(C, 'Think', '雨太大了，訊號本來就爛。再唱一次。'); }
            nar('彈幕：「眼睛好腫是不是哭了」'); say(A, 'Neutral', '練太久了，沒哭。……真的沒有。');
            nar('經紀人在門口敲了兩下玻璃。'); say(A, 'Happy', '被趕了。下次唱完整首。'); say(B || A, 'Happy', '大家晚安，記得帶傘。');
        }
        const plc = at(['宿舍客廳', '宿舍餐桌', '練習室'], v);
        return vnScene({ place: plc, bgObj: at(['手機支架, 泡麵, 沙發', '關東煮, 紙碗, 摺疊桌', '大鏡子, 水壺, 木地板'], v), bgDesc: at(['深夜開著一盞小燈的宿舍客廳', '擺滿宵夜的宿舍餐桌', '下著雨的夜晚練習室'], v), season: '冬', rows });
    }

    // ── 這週的戲併成一通（raw_live／raw_pair，Batch.write）：user 一場一段「第N場（直播／團員小事件）」，照那段寫、每場前面一行 === 第N場 ===，
    //   劇本包一個 <content>，劇本外每場一段 <memo id="第N場">
    const LIVE_MEMO = ['聊過宵夜和背景的襪子；彈幕一直刷「襪子」；說好下次化妝再開', '被問有沒有喜歡的人沒答；貢丸梗；經紀人在鏡頭外舉牌', '唱到一半斷訊被截圖；粉絲等完整版；雨天訊號梗'];
    function weekPlays(c, v) {
        const secs = userOf(c).split(/\n\n(?=第\d+場（)/).filter(x => /^第\d+場（/.test(x));
        const body = [], memos = [];
        secs.forEach((sec, i) => {
            const isLive = /^第\d+場（直播）/.test(sec), sub = Object.assign({}, c, { user: sec });
            const sc = (isLive ? live(sub, v + i) : pairScene(sub, v + i)).replace(/<\/?content>/g, '').trim();
            body.push('=== 第' + (i + 1) + '場 ===\n' + sc);
            memos.push('<memo id="第' + (i + 1) + '場">' + (isLive ? at(LIVE_MEMO, v + i) : at(PAIR_MEMO, v + i)) + '</memo>');
        });
        return '<content>\n' + body.join('\n') + '\n</content>\n' + memos.join('\n');
    }
    function liveAny(c, v) { return /=== 第N場 ===/.test(sysOf(c)) ? weekPlays(c, v) : live(c, v); }

    // ── 星圈（raw_circle）
    const HANDLES = ['宿舍監視器', '中心位守門員', '半夜聽Demo的人', '排練室常駐', '一號小卡收藏家', '今天也在等官宣', '拉表組組長', '溫柔路過', '鞋帶又鬆了', '頂樓的風'];
    const TAGS = ['站姐', '數據組', '老粉', '事業粉', '媽粉', 'CP粉', '路人轉粉'];
    const PERSONAS = ['每場都到、照片拍得比官方好的粉', '只看數據、什麼都要算清楚的粉', '從第一支翻跳就在的粉', '只關心他有沒有被公司好好對待的粉', '嗑兩個人的互動嗑到半夜的粉'];
    const POSTS = {
        happy: ['{c}這週終於有東西可以看了，我截了四十張圖，誰都不要攔我。', '說真的，{c}最近狀態好到我想哭。公司這次做對一件事。', '有人跟我一樣一直重播那段嗎？{c}那個表情我可以看一整晚。'],
        calm: ['{c}這週好安靜，大家還活著嗎？我先來冒個泡。', '沒什麼新消息，就來說一下{c}真的很適合短髮。', '等待的時間也是愛，{c}慢慢來。'],
        upset: ['又沒有{c}的份？公司是忘記這個人存在嗎。', '我不是要吵，但{c}這幾週的資源大家心裡有數。', '再這樣下去我真的會累。{c}值得更好的。'],
        leaving: ['這是我在{c}圈的最後一篇。謝謝這段時間，我會默默看，但不會再發了。', '走了。不是不愛{c}，是真的等不到了。祝好。'],
        pass: ['路過，{c}的聲音有點好聽。', '第一次聽說{c}，有人可以推薦從哪裡入坑嗎？', '{c}今天的照片是誰拍的，構圖好好。', '只有我覺得{c}的團名很難念嗎哈哈', '等新歌等到睡著。'],
    };
    const PASSERS = ['路過的鹹魚', '凌晨三點不睡覺', '今天也要上班', '剛入坑的新人', '隔壁團的粉來看看', '小卡換不到'];
    function circle(c, v) {
        const u = userOf(c);
        const head = u.split('\n【資源帳】')[0], resTxt = u.split('\n【資源帳】')[1] || '';
        const blocks = head.split(/\n(?=【圈】)/).filter(b => /^【圈】/.test(b.trim()));
        const fans = [], posts = [];
        let hi = v * 3, pi = v;
        blocks.forEach((b, bi) => {
            const id = g1(b, /【圈】id=(\S+)/), name = g1(b, /【圈】id=\S+\s+([^（\n]+)（/) || '這團';
            if (!id) return;
            const own = [];
            for (const m of b.matchAll(/(新大粉|大粉) id=(\S+)[^\n]*?心情：([^\n]+)/g)) {
                const isNew = m[1] === '新大粉', fid = m[2], mood = m[3].trim();
                if (isNew) fans.push('<fan id="' + fid + '"><handle>' + at(HANDLES, hi++) + '</handle><persona>' + at(PERSONAS, hi) + '</persona><tag>' + at(TAGS, hi + bi) + '</tag></fan>');
                const key = /離開/.test(mood) ? 'leaving' : /不滿/.test(mood) ? 'upset' : /開心/.test(mood) ? 'happy' : 'calm';
                own.push('<post fan="' + fid + '">' + fill(at(POSTS[key], hi + bi), { c: name }) + '</post>');
            }
            const nPass = Math.max(1, 3 - own.length);
            for (let k = 0; k < nPass; k++) own.push('<post by="' + at(PASSERS, pi++) + '">' + fill(at(POSTS.pass, pi + k), { c: name }) + '</post>');
            posts.push('<circle id="' + id + '">' + own.join('') + '</circle><memo id="' + id + '">' + at(['大家在等新歌消息；有人嫌公司資源給得少', '上週的直播截圖還在傳；兩派在吵中心位', '粉絲在數他出鏡幾次；新來的大粉跟老粉有點不對盤'], v + bi) + '</memo>');
        });
        // 拉表：資源帳有不是 0 的數字才拉，數字照抄
        if (v === 2 && blocks.length) {
            const rows = [...resTxt.matchAll(/^([^（\n]+)（[^）]*）：唱段 只算自己獨唱 (\d+) 行／連合唱 (\d+) 行；站中間 (\d+) 次/gm)].map(m => ({ n: m[1].trim(), l: +m[2], la: +m[3], ce: +m[4] }));
            if (rows.length >= 2 && rows.some(r => r.l || r.la || r.ce)) {
                const [a, b] = rows.slice().sort((x, y) => x.l - y.l);
                const tid = g1(blocks.find(x => x.indexOf(a.n) >= 0) || blocks[0], /【圈】id=(\S+)/);
                posts.push('<circle id="' + tid + '"><post by="拉表組組長" kind="table">唱段：' + a.n + ' ' + a.l + ' 行／' + b.n + ' ' + b.l + ' 行\n站中間：' + a.n + ' ' + a.ce + ' 次／' + b.n + ' ' + b.ce + ' 次\n數字擺在這，自己看。</post></circle>');
            }
        }
        return fans.join('\n') + '\n' + posts.join('\n');
    }

    // ── 錄音室（raw_studio）
    // 歌：每段四行，結構 [Verse 1] [Chorus] [Verse 2] [Chorus] [Bridge] [Chorus]（跟 FORM 那段一樣）
    const SONGS = {
        ko: [
            { title: '半杯冰美式', hook: '반쯤 남은 아메리카노', hookZh: '剩半杯的美式', mixHook: 'Half-empty Americano', mixHookZh: '剩半杯的美式',
                v1: ['창가에 둔 컵 하나', '얼음이 다 녹았어', '네 자리는 비어 있고', '시계만 자꾸 봐'], v1z: ['窗邊放著一個杯子', '冰塊都融化了', '你的位子空著', '我一直看著時鐘'],
                ch: ['반쯤 남은 아메리카노', '아직 못 버린 채로', '반쯤 남은 아메리카노', '네가 올까 봐 둬'], chz: ['剩半杯的美式', '還捨不得倒掉', '剩半杯的美式', '怕你會來就留著'],
                v2: ['우산은 두 개였지', '하나는 네 거였어', '비가 그친 지 오래', '그래도 들고 다녀'], v2z: ['雨傘本來有兩把', '其中一把是你的', '雨早就停了', '我還是一直帶著'],
                br: ['사실 알고 있었어', '넌 안 올 거라는 걸', '그래도 오늘까지만', '이 자리에 있을게'], brz: ['其實我早就知道', '你不會來了', '但就到今天為止', '我會待在這裡'],
                images: 'a half-empty iced coffee by a window, melted ice, a spare umbrella by the door, an empty chair',
                sound: 'In the style of lo-fi K-R&B. Warm Rhodes keys, soft 808 bass, brushed snare and light vinyl crackle. 84 BPM in G major, half-time feel. Delivery: breathy and close in the verses, opening up warmly in the chorus. The lyrics are someone quietly admitting they still wait for a friend who is not coming back.',
                cover: 'a half-empty glass of iced americano on a rainy cafe windowsill, melted ice, soft gray afternoon light, muted teal and beige tones, no people, no text', tri: '冰塊都化了，詞倒是沒化。' },
            { title: '鬆掉的鞋帶', hook: '풀린 신발끈 같아', hookZh: '像鬆掉的鞋帶', mixHook: 'Loose laces, tie me up', mixHookZh: '鬆掉的鞋帶，幫我綁好',
                v1: ['계단 끝에 앉아서', '풀린 끈을 묶어', '네가 먼저 가 버린', '길을 보고 있어'], v1z: ['坐在樓梯盡頭', '綁好鬆掉的鞋帶', '看著你先走掉的', '那條路'],
                ch: ['풀린 신발끈 같아', '묶어도 또 풀려', '풀린 신발끈 같아', '네가 다시 묶어 줘'], chz: ['像鬆掉的鞋帶', '綁了又鬆開', '像鬆掉的鞋帶', '你再幫我綁一次'],
                v2: ['편의점 불빛 아래', '네 번호를 눌러', '신호가 가기 전에', '또 끊어 버렸어'], v2z: ['在便利商店的燈光下', '按下你的號碼', '還沒響就', '又掛掉了'],
                br: ['괜찮은 척했던 건', '너보다 내가 먼저', '떠날까 봐 무서워서', '그랬던 것 같아'], brz: ['裝作沒事', '是因為怕我', '比你先走掉', '大概是這樣吧'],
                images: 'untied sneaker laces on concrete stairs, a convenience store at night, a phone screen with an unsent call',
                sound: 'In the style of 2000s-inspired K-pop pop-rock. Clean electric guitar arpeggios, live drums, warm bass. 112 BPM in D major, driving but bittersweet. Delivery: plain and conversational in the verses, a lifted, slightly strained chorus. The lyrics are someone asking a friend who drifted away to come back and fix what came loose.',
                cover: 'a pair of worn white sneakers with untied laces on concrete stairs at dusk, orange streetlight, long shadows, no people, no text', tri: '鞋帶這比喻，勉強讓你過。' },
            { title: '頂樓的風', hook: '옥상 바람 불어와', hookZh: '頂樓的風吹過來', mixHook: 'Rooftop breeze, blow it away', mixHookZh: '頂樓的風，把它吹走',
                v1: ['빨래가 흔들리는', '옥상 위에 올라', '캔 하나를 따고서', '네 얘기를 해'], v1z: ['爬上晾著衣服', '隨風晃的頂樓', '打開一罐飲料', '說起你的事'],
                ch: ['옥상 바람 불어와', '다 날려 버리자', '옥상 바람 불어와', '오늘은 웃어 줘'], chz: ['頂樓的風吹過來', '把一切都吹走吧', '頂樓的風吹過來', '今天就笑一下吧'],
                v2: ['아래층 TV 소리', '누가 웃고 있어', '우린 말이 없어도', '어깨가 닿았어'], v2z: ['樓下電視的聲音', '有人在笑', '我們就算不說話', '肩膀也靠在一起'],
                br: ['내일 일은 몰라도', '지금 이 바람만은', '네 옆에서 맞고 싶어', '그게 다야'], brz: ['明天的事不知道', '只有現在這陣風', '想在你身邊吹', '就這樣而已'],
                images: 'laundry swaying on a rooftop line, two soda cans on a ledge, a TV laughing downstairs',
                sound: 'In the style of breezy K-pop city pop. Funky clean guitar, slap bass, bright synth pads and handclaps. 104 BPM in A major, light and swinging. Delivery: relaxed and smiling, members trading lines, a sing-along chorus. The lyrics are friends on a rooftop letting a bad day blow away.',
                cover: 'a laundry line swaying on a city rooftop at sunset, two soda cans on the ledge, pink and gold sky, no people, no text', tri: '輕飄飄的，聽完想上頂樓。' },
        ],
        en: [
            { title: '備用鑰匙', hook: 'I still keep your spare key', hookZh: '我還留著你的備用鑰匙',
                v1: ["Your hoodie's on my chair", "Coffee's cold again", 'I hear the elevator', "Swear it's you each time"], v1z: ['你的帽T還在我椅子上', '咖啡又涼了', '我聽見電梯的聲音', '每次都以為是你'],
                ch: ['I still keep your spare key', 'On a ring with mine', 'I still keep your spare key', 'Just in case you try'], chz: ['我還留著你的備用鑰匙', '跟我的串在一起', '我還留著你的備用鑰匙', '以防你哪天想回來'],
                v2: ['Bus stop after midnight', 'Counting every light', 'Wrote your name in fog', 'On the window glass'], v2z: ['午夜後的公車站', '數著每一盞燈', '在起霧的窗上', '寫你的名字'],
                br: ['Maybe I should let go', 'Maybe change the locks', 'But tonight I leave it', 'Hanging by the door'], brz: ['也許我該放手', '也許該換鎖', '但今晚我還是', '把它掛在門邊'],
                images: 'a spare key on a ring, a hoodie on a chair, a fogged bus stop window',
                sound: 'In the style of mellow bedroom pop. Soft electric piano, muted guitar, gentle sidechained pads. 90 BPM in E major, laid-back. Delivery: close and intimate, almost spoken in the verses, a warm hook. The lyrics are someone who cannot stop hoping a friend will come back.',
                cover: 'a single brass key hanging on a hook beside a door, warm hallway light, a gray hoodie draped on a chair, no people, no text', tri: '英文都比你的藉口誠實。' },
            { title: '紙飛機', hook: 'Fly me like a paper plane', hookZh: '像紙飛機一樣讓我飛',
                v1: ['Notes all on the floor', 'Folded into wings', 'You threw one at my head', 'Laughing down the hall'], v1z: ['筆記散了一地', '折成了翅膀', '你把一架丟到我頭上', '笑著跑過走廊'],
                ch: ['Fly me like a paper plane', 'Over every rule', 'Fly me like a paper plane', 'Land me next to you'], chz: ['像紙飛機一樣讓我飛', '飛過所有規矩', '像紙飛機一樣讓我飛', '降落在你旁邊'],
                v2: ['Rain on the rooftop', 'Ink is running blue', 'Still I fold another', 'Write it all for you'], v2z: ['雨打在屋頂', '墨水暈成藍色', '我還是再折一架', '全部寫給你'],
                br: ['If it falls too early', 'Pick it up again', "I don't need the sky", 'Just a little wind'], brz: ['如果太早掉下來', '就再撿起來', '我不需要天空', '只要一點風'],
                images: 'paper planes folded from notes, a school hallway, rain on a rooftop, blue ink',
                sound: 'In the style of bright K-pop teen pop. Bouncy synth bass, plucky guitar, claps and a whistled riff. 118 BPM in C major, playful. Delivery: cheeky and bright, quick trading lines, a big sing-along hook. The lyrics are someone daring a friend to break the rules together.',
                cover: 'a paper plane frozen mid-flight in an empty school hallway, afternoon sun through windows, pastel blue and yellow, no people, no text', tri: '紙飛機。你小學生嗎？好聽就算了。' },
            { title: '末班公車', hook: 'Ride the night bus home', hookZh: '搭末班公車回家',
                v1: ['Last seat by the window', 'Headphones up too loud', 'City lights are blinking', 'Like they know my name'], v1z: ['靠窗的最後一個位子', '耳機開得太大聲', '城市的燈在閃', '像是認得我'],
                ch: ['Ride the night bus home', 'Nowhere I need to be', 'Ride the night bus home', 'Just the road and me'], chz: ['搭末班公車回家', '哪裡都不用趕', '搭末班公車回家', '只有路和我'],
                v2: ['Driver hums a tune', 'One I used to know', 'Shopfronts closing slow', 'Shutters coming down'], v2z: ['司機哼著一首歌', '是我以前聽過的', '店面慢慢打烊', '鐵捲門一扇扇拉下'],
                br: ['I could call you now', 'Tell you how I feel', 'But the stop is coming', 'And I let it go'], brz: ['我現在可以打給你', '告訴你我的感覺', '但站牌就要到了', '我就讓它過去'],
                images: 'a near-empty night bus, headphones, shop shutters closing, blinking traffic lights',
                sound: 'In the style of dreamy synthwave R&B. Analog synth arpeggios, round bass, soft gated drums. 96 BPM in F minor, floating. Delivery: smooth and hushed, a little lonely, the chorus lifting softly. The lyrics are someone riding home late, almost calling a person they miss.',
                cover: 'the inside of an empty night bus with rain-streaked windows and blurred neon outside, cool blue and magenta light, no people, no text', tri: '末班車都比你準時交稿。' },
        ],
    };
    // 每一行歌詞對到中文：聽寫那通（錄音室歌詞意思）照這張查
    const LINE_ZH = {};
    Object.values(SONGS).forEach(list => list.forEach(s => ['v1', 'ch', 'v2', 'br'].forEach(k => s[k].forEach((l, i) => { LINE_ZH[l] = s[k + 'z'][i]; })) || (s.mixHook && (LINE_ZH[s.mixHook] = s.mixHookZh))));
    function langOf(sys) {
        const s = str(sys);
        if (/韓英摻/.test(s)) return 'mix';
        if (/整首英文|能唱的英文|歌詞是英文|副歌第一句（英文）/.test(s)) return 'en';
        return 'ko';
    }
    function songOf(lang, v) {
        const base = at(SONGS[lang === 'en' ? 'en' : 'ko'], v);
        if (lang !== 'mix') return base;
        // 韓英摻：副歌第一、三句換成英文 hook，其他照韓文
        const ch = base.ch.slice(), chz = base.chz.slice();
        ch[0] = ch[2] = base.mixHook; chz[0] = chz[2] = base.mixHookZh;
        return Object.assign({}, base, { ch, chz, hook: base.mixHook, hookZh: base.mixHookZh });
    }
    const ORDER = [['[Verse 1]', 'v1'], ['[Chorus]', 'ch'], ['[Verse 2]', 'v2'], ['[Chorus]', 'ch'], ['[Bridge]', 'br'], ['[Chorus]', 'ch']];
    function lyricText(s, zh) { return ORDER.map(([tag, k]) => [tag].concat(s[k + (zh ? 'z' : '')]).join('\n')).join('\n'); }
    const THINK = ['<thinking>先抓情緒：說不出口的那句才是副歌。畫面挑小東西，不交代經過。每段四行，副歌一字不改。</thinking>', '<thinking>這份情緒底下其實是不甘心。只對一個人說一句話。畫面用身邊看得到的東西，長度對齊。</thinking>', '<thinking>副歌想了三個候選，挑最順口的那個。主歌換時間點，Bridge 放輕。</thinking>'];
    function studioWrite(c, v) {
        const sys = sysOf(c), lang = langOf(sys), s = songOf(lang, v), cv = /<cover>/.test(sys);
        return at(THINK, v) + '\n<song><title>' + s.title + '</title><hook>' + s.hook + '</hook><hook_zh>' + s.hookZh + '</hook_zh><lyrics>' + lyricText(s) + '</lyrics><zh>' + lyricText(s, true) + '</zh><sound>' + s.sound + '</sound>' + (cv ? '<cover>' + s.cover + '</cover>' : '') + '<tri>' + s.tri + '</tri></song>';
    }
    function studioBrief(c, v) {
        const sys = sysOf(c), lang = langOf(sys), s = songOf(lang, v), cv = /<cover>/.test(sys);
        return at(THINK, v + 1) + '\n<brief><title>' + s.title + '</title><hook>' + s.hook + '</hook><hook_zh>' + s.hookZh + '</hook_zh><images>' + s.images + '</images><sound>' + s.sound + '</sound>' + (cv ? '<cover>' + s.cover + '</cover>' : '') + '<tri>' + s.tri + '</tri></brief>';
    }
    function studioMeaning(c, v) {
        const u = userOf(c), i = u.indexOf('歌詞：\n');
        const lines = i < 0 ? [] : u.slice(i + 4).split('\n');
        const unk = at(['（聽不清）', '（像是在叫某個人的名字）', '（聽不清，大概是在說不要走）'], v);
        return '<zh>' + lines.map(l => /^\s*\[.+\]\s*$/.test(l) || !l.trim() ? l : (LINE_ZH[l.trim()] || unk)).join('\n') + '</zh>';
    }
    const ALT = {
        ko: [['손끝이 아직 차가워', '指尖還是冰的'], ['네 이름만 맴돌아', '只有你的名字在打轉'], ['불 꺼진 골목 끝에', '在熄了燈的巷子盡頭'], ['괜히 웃어 보였어', '故意笑了一下'], ['버스는 또 지나가', '公車又開走了']],
        en: [['My hands are still cold', '我的手還是冰的'], ['Only your name stays', '只剩你的名字留著'], ['At the end of the alley', '在巷子的盡頭'], ['I laughed it off again', '我又笑著帶過了'], ['Another bus goes by', '又一班公車開過去']],
    };
    const REPLIES = ['這樣總行了吧。', '你說的那個意思，我換了講法。', '這句本來就該砍。', '圈起來那句沒問題，是你耳朵的問題。', '改了，別再圈我。', '整首冷一點？好，冷到你發抖。'];
    function studioRevise(c, v) {
        const u = userOf(c), sys = sysOf(c), lang = langOf(sys);
        const title = g1(u, /<title>([\s\S]*?)<\/title>/) || '首張 Demo';
        const K = g1(u, /<lyrics>([\s\S]*?)<\/lyrics>/).split('\n'), Z = g1(u, /<zh>([\s\S]*?)<\/zh>/).split('\n');
        const marks = [...str(u.split('我做的記號：')[1] || '').matchAll(/^(\d+)\. (?:「([^」]*)」|整首：)/gm)].map(m => ({ n: +m[1], line: m[2] }));
        const alts = ALT[lang === 'en' ? 'en' : 'ko'];
        let k = v;
        marks.forEach(m => {
            if (m.line == null) return;
            const old = m.line.trim(), alt = at(alts, k++);
            // 副歌改了就每次重複都改
            K.forEach((l, j) => { if (l.trim() === old) { K[j] = alt[0]; Z[j] = alt[1]; } });
        });
        while (Z.length < K.length) Z.push('');
        const chi = K.findIndex(l => /chorus/i.test(l)), hook = chi >= 0 && K[chi + 1] ? K[chi + 1].trim() : K.find(l => l.trim() && !/^\s*\[/.test(l)) || '';
        return at(THINK, v + 2) + '\n<song><title>' + title + '</title><hook>' + hook + '</hook><hook_zh>' + (LINE_ZH[hook] || (chi >= 0 ? Z[chi + 1] : '') || '副歌') + '</hook_zh><lyrics>' + K.join('\n') + '</lyrics><zh>' + Z.slice(0, K.length).join('\n') + '</zh><tri>' + at(['紅筆還你。', '改完了，別再挑。', '這版比較像人話。'], v) + '</tri></song>\n'
            + marks.map((m, i) => '<reply n="' + m.n + '">' + at(REPLIES, v + i) + '</reply>').join('\n');
    }
    const SOUND_FIX = [
        'Drums pulled back and softer, warmer rounder bass; lead vocal brought forward, drier and closer to the mic, much less reverb.',
        'Brighter and faster: crisper hi-hats, punchier kick, guitar replaced by a plucky synth; vocals lighter and more playful, no belting.',
        'Stripped down: mostly piano and soft strings, drums only in the final chorus; vocals breathy and fragile, a long quiet bridge.',
    ];
    function studioSound(c, v) {
        const u = userOf(c);
        let cur = str(u.split('現在的曲風描述：\n')[1] || '').split('\n經紀人聽完說')[0].trim() || 'In the style of K-pop R&B. 92 BPM.';
        cur = cur.replace(/(\d{2,3})\s*BPM/i, (_, n) => (Math.max(70, Math.min(150, +n + at([-8, 10, -14], v)))) + ' BPM');
        return '<thinking>他說的不對勁多半是鼓和人聲的距離。拿掉吵的，留下對的。</thinking>\n<sound>' + cur + ' ' + at(SOUND_FIX, v) + '</sound><tri>' + at(['再進去一次。這次別讓我失望。', '照這樣錄，耳朵會舒服點。', '……行，聽你的。'], v) + '</tri>';
    }
    // 生活版 MV：每個段落 key 一場；動作是最小可用的工坊格式（prep 收得下）
    const SOLO = [
        { name: '喝一口', people: 1, len: 3, tracks: [{ face: 'front', keys: [{ t: 0, fists: [{ item: 'cup' }, {}] }, { t: 0.45, fists: [{ item: 'cup', dx: 36, dy: -118 }, {}], head: { rot: -8 }, expr: 'beam' }, { t: 0.8, fists: [{ item: 'cup' }, {}] }] }] },
        { name: '滑手機', people: 1, len: 3, tracks: [{ face: 'front', keys: [{ t: 0, fists: [{ item: 'phone', dx: 40, dy: -110 }, {}], head: { rot: -8 }, gaze: { x: 0.3, y: 0.6 } }, { t: 0.5, fists: [{ item: 'phone', dx: 44, dy: -116 }, {}], head: { rot: -4 }, expr: 'beam' }, { t: 0.85, fists: [{ item: 'phone', dx: 40, dy: -110 }, {}], head: { rot: -8 } }] }] },
        { name: '跟著拍子晃', people: 1, len: 2, tracks: [{ face: 'front', keys: [{ t: 0 }, { t: 0.25, body: { rot: -5 }, head: { rot: -6 } }, { t: 0.5 }, { t: 0.75, body: { rot: 5 }, head: { rot: 6 }, expr: 'happy' }] }] },
        { name: '轉一圈', people: 1, len: 2.4, tracks: [{ face: 'front', keys: [{ t: 0 }, { t: 0.2, face: 'left', body: { sx: 0.9 } }, { t: 0.4, face: 'back', body: { sx: 1 } }, { t: 0.6, face: 'right', body: { sx: 0.9 } }, { t: 0.8, face: 'front', body: { sx: 1 }, expr: 'beam' }] }] },
    ];
    const DUO = [
        { name: '牽手晃', people: 2, len: 2.4, gap: 300, tracks: [{ face: 'front', hold: [[1, 0]], keys: [{ t: 0, fists: [{}, { dx: 58 }] }, { t: 0.5, body: { rot: -4 }, fists: [{}, { dx: 58, dy: -10 }], expr: 'beam' }] }, { face: 'front', keys: [{ t: 0, fists: [{ dx: -58 }, {}] }, { t: 0.5, body: { rot: 4 }, fists: [{ dx: -58, dy: -10 }, {}], expr: 'shy' }] }] },
        { name: '擊掌', people: 2, len: 2, gap: 300, tracks: [{ face: 'front', keys: [{ t: 0 }, { t: 0.4, fists: [{}, { dx: 60, dy: -150 }], expr: 'beam' }, { t: 0.7 }] }, { face: 'front', keys: [{ t: 0 }, { t: 0.4, fists: [{ dx: -60, dy: -150 }, {}], expr: 'beam' }, { t: 0.7 }] }] },
        { name: '靠肩膀', people: 2, len: 4, gap: 300, tracks: [{ face: 'front', keys: [{ t: 0 }, { t: 0.5, x: 20, head: { rot: 8 }, sleep: true }] }, { face: 'front', keys: [{ t: 0 }, { t: 0.5, x: 20, head: { rot: -4 }, expr: 'shy' }] }] },
    ];
    const WHAT_SOLO = ['一個人喝掉半杯冷掉的咖啡', '滑著手機等一則不會來的訊息', '戴著耳機跟著拍子晃', '在空房間裡轉了一圈'];
    const WHAT_DUO = ['牽著手在走廊晃', '練完舞互相擊掌', '累到靠在對方肩上睡著'];
    const PLACE_PREF = ['living', 'practice', 'booth', 'lounge', 'mirror', 'photo', 'stage'];
    function studioLife(c, v) {
        const u = userOf(c);
        const names = orMembers(c, crewNames(u));
        const placeTxt = g1(u, /能去的地方：([^\n]*)/);
        const places = [...placeTxt.matchAll(/([\w-]+)＝/g)].map(m => m[1]);
        const pref = PLACE_PREF.filter(p => places.includes(p)).concat(places.filter(p => !PLACE_PREF.includes(p)));
        const pics = /劇情插圖（id/.test(u) ? [...u.matchAll(/^(p\d+)：/gm)].map(m => m[1]) : [];
        const secTxt = str(u.split('段落：\n')[1] || '');
        const keys = secTxt.split('\n').map(l => (l.match(/^([^\s（]+)（/) || [])[1]).filter(Boolean);
        const scenes = (keys.length ? keys : ['v1#0', 'ch#0']).map((k, i) => {
            const duo = /^ch/.test(k) && names.length >= 2;
            const who = duo ? [at(names, i + v), at(names, i + v + 1)] : [at(names, i + v)];
            const place = pics.length && v === 1 && /^v2/.test(k) ? pics[0] : (pref.length ? at(pref, i + v) : 'living');
            return { key: k, place, who, focus: who[duo ? 1 : 0], what: duo ? at(WHAT_DUO, i + v) : at(WHAT_SOLO, i + v), motion: duo ? at(DUO, i + v) : at(SOLO, i + v) };
        });
        const title = at(['半杯咖啡', '鬆掉的鞋帶', '頂樓的風'], v);
        const body = JSON.stringify({ title, scenes }, null, v === 2 ? 1 : 0);
        return v === 0 ? '```json\n' + body + '\n```' : body;
    }
    function studioMvStory(c, v) {
        const names = orMembers(c, crewNames(userOf(c)));
        const A = names[0], B = names[1] || names[0], C = names[2] || names[0];
        const S = [
            { title: '半杯', log: '一個人一直等，另一個人終於推門進來。', shots: [['in', A, 'phone', 'calm', '第三杯了，你還沒來。'], ['br', B, 'walk', 'tense', '（旁白）雨停了，傘還在他手上。'], ['br', A + ',' + B, 'idle', 'sad', '我以為你不會來。'], ['out', B, 'idle', 'happy', '我只是走錯路。']] },
            { title: '鞋帶', log: '散掉的團員在樓梯口重新碰頭。', shots: [['in', '', 'idle', 'calm', '那天我們誰也沒回頭。'], ['in', A, 'walk', 'tense', '……又鬆了。'], ['br', C, 'phone', 'sad', '號碼按到最後一個數字。'], ['out', A + ',' + C, 'idle', 'happy', '幫我綁一下。']] },
            { title: '頂樓', log: '收工後的頂樓，大家把壞掉的一天丟給風。', shots: [['in', B, 'walk', 'calm', '最後一個上來的人負責買飲料。'], ['br', A, 'idle', 'happy', '今天先不要講明天的事。'], ['br', B + ',' + C, 'idle', 'calm', '（旁白）樓下有人在笑。'], ['out', '', 'idle', 'happy', '風吹完了，回去吧。']] },
        ];
        const s = at(S, v);
        return '<title>' + s.title + '</title>\n<logline>' + s.log + '</logline>\n' + s.shots.map(([a, w, act, mood, line]) => '<shot at="' + a + '" who="' + w + '" act="' + act + '" mood="' + mood + '">' + line + '</shot>').join('\n');
    }
    // 只寫任務的那個鍵：看 system 要什麼格式分流（標籤改了也照樣回對的格式）
    function studioAny(c, v) {
        const s = sysOf(c);
        if (/"scenes"/.test(s)) return studioLife(c, v);
        if (/<shot at=/.test(s)) return studioMvStory(c, v);
        if (/<brief>/.test(s)) return studioBrief(c, v);
        if (/做了記號|<reply n=/.test(s)) return studioRevise(c, v);
        if (/<song>/.test(s)) return studioWrite(c, v);
        if (/<sound>改好的/.test(s)) return studioSound(c, v);
        if (/<zh><\/zh>/.test(s)) return studioMeaning(c, v);
        return studioWrite(c, v);
    }

    const V3 = (fn) => [0, 1, 2].map(v => (ctx) => fn(ctx, v));
    const pack = {
        id: 'raw',
        name: '素顏企劃內建',
        replies: {
            'raw_people': V3(people),
            'raw_meet': V3(meet),
            'raw_card/素顏企劃・小卡拍法和背面': V3(card),
            'raw_card/素顏企劃・小卡背面': V3(card),
            'raw_card': V3(card),
            'raw_pair/素顏企劃・團員小事件': V3(pairEvent),
            'raw_pair/素顏企劃・補上團員關係': V3(pairFill),
            'raw_pair/素顏企劃・團員小事件演出來': V3(pairSceneMemo),
            'raw_pair': V3(pairAny),
            'raw_live': V3(liveAny),
            'raw_week_plot': V3(weekPlot),
            'raw_week_end': V3(weekEnd),
            'raw_circle': V3(circle),
            'raw_studio/錄音室歌詞意思': V3(studioMeaning),
            'raw_studio/錄音室全交給 TRI': V3(studioBrief),
            'raw_studio/錄音室一起寫詞': V3(studioWrite),
            'raw_studio/錄音室改詞': V3(studioRevise),
            'raw_studio/錄音室改聲音': V3(studioSound),
            'raw_studio/素顏企劃・生活版 MV': V3(studioLife),
            'raw_studio/素顏企劃・MV 劇本': V3(studioMvStory),
            'raw_studio': V3(studioAny),
        },
    };
    (win.OS_MOCK_PACKS = win.OS_MOCK_PACKS || []).push(pack);
    if (win !== window) window.OS_MOCK_PACKS = win.OS_MOCK_PACKS;
})();
