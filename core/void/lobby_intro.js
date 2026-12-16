// 新玩家第一次進場的序章：開場落進 404 之後，分三段演，404 只開放手環，大廳探索才交還走路。
//   誰叫：core/aurelia_gate.js 開場的完整版落地進 404（landed404）時叫 LobbyIntro.play()。重整頁面時由這支自己接回（resume）。
//   只在走路模式的舞台上演（.lobby-left.lstage-on）；立繪模式沒有手環、也沒有能點亮的家具，直接不演。
//   三段（設計照 Nova 12-15 的序章重排；寫死版台詞從一次實際跑出來的模型版挑的）：
//     P1 404 號房：柴郡在系統底層放線釣上來一個人（主角），來勁逗人、問是誰 → 停在對話框裡等主角回一句（寫死版兩顆選項、模型版打字，只有這一拍）
//        → 柴郡捏一組假 ID 做成手環 → 停：手環發亮，等玩家自己點開再收起 → 柴郡四句 → 雜訊轉場進純白大廳，留 1.5 秒
//     P2 純白大廳：地上裂開冒出大肥貓（lobby_cheshire_cat.js）講幾句、為自己的理由溜走（不指路）→ 停：畫面上什麼都不加，玩家自己亂走；碰到世界門前那塊（看不見）、點世界門或別的家具／人、按 E／F、晃了約 20 秒
//        → 愛麗絲叫住（鏡頭移到她、講一句 CALL）→ 接管：帶主角走到她櫃檯前（toCounter）；自己先走到她櫃檯前或點她＝跳過叫住
//     P3 世界門：愛麗絲介紹世界門和大廳幾間管理員的地方 → 講完就交給玩家，序章結束（不要玩家再走去哪）
//   書咖不在序章裡：序章演完以後，第一次走進書咖才播瀅瀅那三句（cafeFirst，寫死版、不叫模型），看過記 CAFE_KEY
//   有接模型（酒館，或網頁版主接口填了；假回覆開著也算）：每一段改由模型現場寫（task 'intro'，走 OS_SIDE_PLAY.ask，帶寫作預設），
//     system 接那一段的場記卡（CARDS），回覆用大廳對話框的格式 [Nar|]／[Char|]，夾 [INTRO:*] 標籤（程式照標籤做事、剝掉不顯示）。
//     停下來等玩家時，手環的頻道輸入框改送給序章這一通（LobbyIntro.hear）。一段的結束看玩家實際動作，標籤只是捷徑：模型漏寫照樣走得下去。
//     叫失敗一次就整段改演寫死版。P3 一結束，場記卡全部不再帶。
//   演的時候：透明點擊層 .li-catch 擋住其他操作、點哪裡都是下一句；停下來時拆掉點擊層，只留右上「略過」。
//   右上「略過」隨時結束：還在 404 就送回大廳，手環照常露出來。演完或略過記 DONE_KEY；演到哪記 STATE_KEY（重整接回那一段）。
//   沒有常駐計時器：手環用開關事件，大廳探索每 250ms 看一次玩家到了沒，接到下一段就停。
(function () {
    'use strict';
    const win = window.parent || window;
    const doc = win.document || document;
    const DONE_KEY = 'aurelia_intro_done_v1';
    const STATE_KEY = 'aurelia_intro_state_v1';
    const CAFE_KEY = 'aurelia_intro_cafe_v1';
    const TIPS_KEY = 'aurelia_intro_tips_v1';   // 指引標籤看過哪幾張（band＝手環第一次、end＝序章演完的設置＋手環）
    const PLACE = { P1: 'room404', P2: 'hall', P3: 'hall' };

    // ── 寫死版（沒接模型時演）：一列一件事，who/say＝一句台詞，nar＝一句旁白，tag＝畫面動作（跟模型那組標籤同一套） ──
    // s 內的動作同時起演，全部演完才放行下一句；pic:false 收起立繪。
    const B_ = (o) => ({ stage: o.s || [], pic: o.pic !== false });
    const L_ = (who, say, o) => o ? { who, say, b: B_(o) } : { who, say };
    const T_ = (tag, arg) => ({ tag, arg: arg == null ? '' : String(arg) });
    const N_ = (nar, o) => o ? { nar, b: B_(o) } : { nar };   // 旁白：沒有名牌，長相照大廳對話框原本的 [Nar|]（斜體、404 綠／大廳褐）
    const SCRIPT = {
        P1a: [T_('SPEAKER', 'cheshire'),
            N_('舊電視機雪花屏炸裂般的脆響，在耳膜深處刮過。', { pic: false }),
            N_('沒有過渡，沒有載入進度條。像有人拿裁紙刀在畫布背面劃開一道口子，你直接從那道裂縫裡掉了出來。', { pic: false }),
            N_('四周是絕對的死黑。無數螢光綠的字符從極高處傾瀉而下，在觸及地面的瞬間摔成細碎的光點。'),
            N_('而在你的視野裡，這片空間並不是嚴絲合縫的——字符瀑布的背面，有一道道像劣質壁紙沒貼牢而翹起的「接縫」。', { s: [{ a: '主角', face: 'right' }] }),
            N_('咔噠、咔噠。電腦椅上，一個青年像隻沒骨頭的貓癱著，手裡轉著一顆發光的綠色魔術方塊。', { s: [{ a: '主角', face: '柴郡' }, { a: '柴郡', act: 'twist' }], pic: false }),
            L_('柴郡', '哈，我就說今天底層的魚汛不對勁。'),
            L_('柴郡', '餌才剛放下去，連個水花都沒起，居然沉底拽上來這麼個大件。'),
            N_('他歪過腦袋打量你。那神情不像在看闖入者，倒像在垃圾桶裡翻出一隻造型奇特的發條青蛙，滿臉都寫著想伸手戳一下看它怎麼跳。', { s: [{ a: '柴郡', peek: true }], pic: false }),
            L_('柴郡', '喂，新來的，摔傻了？'),
            L_('柴郡', '還是說被外頭那群蠢貨騙去點了什麼免費領算力的釣魚連結，一路順著下水道滑進我這兒了？'),
            N_('他翻身跳下電腦椅，靴子落地的聲音像機械鍵盤被重重按下。他繞著你走了半圈，魔術方塊拋起又接住。', { s: [{ a: '柴郡', approach: true, walk: [[780, 607], [739, 642], [683, 651], [643, 637], [616, 601], [606, 560]] }], pic: false }),
            L_('柴郡', '不說話？行啊，裝深沉是吧。', { s: [{ a: '柴郡', face: '主角' }, { a: '主角', face: '柴郡' }, { a: '主角', motion: '序章_戒備退半步' }], pic: false }),
            L_('柴郡', '讓我看看你是哪個區的倒楣蛋，信用分扣光了沒有——'),
            N_('他打了個響指。本該彈出的個人檔案，沒有出現。', { s: [{ a: '柴郡', act: 'snap' }], pic: false }),
            N_('他頭頂的像素貓耳猛地立直，視線釘在你空空如也的脖頸上。', { s: [{ a: '柴郡', face: '主角', act: 'notice' }], pic: false }),
            L_('柴郡', '……哈？'),
            L_('柴郡', '你的頸環呢？', { s: [{ a: '主角', face: '柴郡' }, { a: '主角', motion: '序章_摸脖子' }], pic: false }),
            N_('他三步併作兩步竄到終端前，敲擊聲密得像暴雨砸在鐵皮屋頂上。一行接一行的檢索結果，全部返回刺眼的紅色。', { s: [{ a: '柴郡', walk: [[630, 490], [786, 478], [904, 524]], speed: 250, act: 'type' }], pic: false }),
            L_('柴郡', '沒紀錄？怎麼可能沒紀錄！', { s: [{ a: '柴郡', face: 'back', act: 'recoil' }, { a: '主角', face: '柴郡' }], pic: false }),
            L_('柴郡', '剛才明明是我的探針勾住了一團異常數據流才把你拽進來的。哪怕是塊石頭掉進水裡也有波紋，你的登入軌跡呢？'),
            N_('他身上煩躁冒出來的綠色雜訊沒有消退，反而越來越鮮亮。', { s: [{ a: '柴郡', act: 'static' }], pic: false }),
            L_('柴郡', '見鬼了，底層代碼裡連你的影子都摸不到。你根本不在奧瑞亞的戶籍庫裡，也不是視差生成的虛擬造物。', { s: [{ a: '柴郡', face: '主角' }, { a: '柴郡', walk: [806, 560], d: 0.6 }], pic: false }),
            L_('柴郡', '喂，偷渡客。在我把你當成惡性病毒拆成二進位碎片之前，老實交代——你到底是個什麼東西，從哪兒冒出來的？', { s: [{ a: '柴郡', face: '主角' }, { a: '主角', face: '柴郡' }] }),
            T_('ASK')],
        // 主角回了一句之後（寫死版不管選哪顆都接這段）
        P1q: [T_('SPEAKER', 'cheshire'),
            N_('他愣了足足三秒，肩膀一聳，極其不給面子地嗤笑出聲。', { s: [{ a: '柴郡', face: '主角', act: 'laugh' }, { a: '主角', face: '柴郡' }], pic: false }),
            L_('柴郡', '噗——哈哈哈哈！不是吧，這套說辭是上個世紀泡沫劇裡抄來的嗎？'),
            L_('柴郡', '我可不是外頭那些拿死工資的客服導覽員，別指望我給你做新手科普。'),
            N_('他還想再損兩句，忽然停住——你的視線，正落在那道翹起的灰白接縫上。', { s: [{ a: '主角', face: 'right', motion: '序章_看接縫出神' }, { a: '柴郡', act: 'seam' }], pic: false }),
            N_('他嘴角的壞笑一點點收了起來，伸手在你眼前虛晃一下，擋住那個方向。', { s: [{ a: '柴郡', walk: [788, 560], act: 'wave' }], pic: false }),
            L_('柴郡', '……喂，你剛才在看什麼？', { s: [{ a: '主角', face: '柴郡' }, { a: '柴郡', face: '主角' }] }),
            L_('柴郡', '該不會在我這間破車庫裡，你還能瞧見什麼連我都不知道的風景？'),
            N_('他把魔術方塊往沙發上一扔，從報錯彈窗裡硬生生扯出一截冒著電弧的數據鏈條，指尖像編花繩似的挽了幾個結。不到五秒，一隻啞光銀灰的手環在他掌心凝結成型。', { s: [{ a: '柴郡', act: 'craft' }], pic: false }),
            L_('柴郡', '行了，不管你是真失憶還是從哪個異次元箱子裡蹦出來的，待在我這垃圾桶裡可找不出答案。'),
            L_('柴郡', '沒身分的黑戶一踏進大廳就會被彈出去。這是我剛給你捏的假戶口，普通市民等級，別讓人拿最高權限查你就不會露餡。'),
            L_('柴郡', '拿著吧，偷渡客。算我借你的門票——等會兒進了大廳，你可得替我好好探探外面那群傢伙的反應。', { s: [{ a: '主角', face: '柴郡', act: 'receive' }], pic: false }),
            T_('PROMPT_BAND')],
        P1b: [T_('SPEAKER', 'cheshire'),
            N_('手環扣合的瞬間，內側那行綠色標記貼上皮膚，像被靜電輕輕蟄了一下。', { s: [{ a: '主角', face: '柴郡', act: 'check' }], pic: false }),
            L_('柴郡', '你剛才盯著的那些接縫，可不是普通的系統漏洞。那是這整座虛擬世界沒縫好的線頭。'),
            L_('柴郡', '只有沒被系統規則綁死的東西，才看得見那層接縫——我就說我今晚怎麼釣上來一條連代碼都沒有的怪魚。'),
            L_('柴郡', '行了，別在這兒研究牆皮了，再待下去外頭的巡檢狗該順著味兒摸過來了。'),
            L_('柴郡', '抓穩你的假戶口，偷渡客，祝你在外頭玩得愉快。', { s: [{ a: '柴郡', face: '主角' }, { a: '主角', face: '柴郡' }] }),
            N_('他抬手打了個響指。腳下的死黑驟然塌陷，滿屋的綠色瀑布像被扯斷了電源，碎成無數翻飛的切片。', { s: [{ a: '柴郡', act: 'send' }], pic: false }),
            T_('TO_HALL')],
        P2: [
            N_('刺眼的白光湧入視野。這裡像一座被無限拉高的無菌美術館，乾淨得只剩一層溫和到讓耳膜發緊的白噪音。', { s: [{ a: '主角', face: 'front', motion: '序章_被光刺眼' }, { a: '主角', act: 'glare' }], pic: false }),
            N_('鞋尖前那塊純白地板「刺啦」裂開一道黑縫，一團黑漆漆、圓滾滾的東西從裡面慢吞吞地擠了出來。', { s: [{ a: '大肥貓', in: 'right' }, { a: '主角', motion: '序章_嚇一跳', d: .5 }], pic: false }),
            T_('SPEAKER', 'cheshire_cat'),
            L_('柴郡', '喵嗚～外面的光線真是亮得晃眼呢～'),
            L_('柴郡', '在別人的地盤上，還是頂著這副可愛的樣子比較方便溜達啦～'),
            N_('嗓音像被刻意調高八度的合成器，可咧開的嘴角，分明還帶著剛才在 404 號房裡那股看熱鬧的勁兒。', { s: [{ a: '大肥貓', grin: true }], pic: false }),
            L_('柴郡', '手環裡我留了條回 404 的後門——可別自作多情，是我的實驗品跑丟了多可惜喵～', { s: [{ a: '主角', act: 'check' }], pic: false }),
            L_('柴郡', '真要用就挑沒人的角落，我可不想替你擦屁股喵～'),
            L_('柴郡', '嘖，看到那邊那個擺著標準微笑的「假笑人偶」了嗎～', { s: [{ a: '主角', face: 'back', d: .32 }, { cam: '愛麗絲', d: .52 }], pic: false }),
            L_('柴郡', '那就是看管這兒的愛麗絲，一個連眨眼頻率都寫進死規矩裡的無聊傢伙，你可別一上來就被她看出破綻咯～'),
            L_('柴郡', '嘖，這兒乾淨得連個藏身的縫都沒有，待久了會被聞到味兒的～我先溜咯，接下來你自己玩吧喵～', { s: [{ a: '主角', face: 'right' }, { cam: '主角' }], pic: false }),
            N_('黑色裂縫瞬間合攏，地板重新變回光潔無瑕，彷彿那隻滿嘴怪話的大肥貓從來沒有出現過。', { s: [{ a: '大肥貓', out: true }], pic: false })],
        // P2 等玩家往世界門走時：愛麗絲叫住（鏡頭移到她那裡講一句，再放回來、帶主角走到櫃檯）
        CALL: [T_('SPEAKER', 'alice'),
            L_('愛麗絲', '這位旅客，請稍候。初次進入大廳的訪客，請先到導覽櫃檯完成登記。', { s: [{ a: '主角', motion: '序章_被叫住回頭', d: .25 }, { cam: '愛麗絲', d: 1.48 }], pic: false }),
            T_('CAM', 'back')],
        // 序章最後一段：最後一句旁白播完就交給玩家
        P3: [T_('SPEAKER', 'alice'),
            N_('你在櫃檯前站定，銀髮的導覽官先是越過你的肩頭，看向剛才裂開的那塊地板。', { s: [{ a: '主角', face: '愛麗絲' }, { a: '愛麗絲', face: 'left', act: 'look' }], pic: false }),
            N_('一道透明的漣漪掠過地面，把最後一點綠色亂碼擦得乾乾淨淨。', { s: [{ a: '愛麗絲', act: 'clear' }], pic: false }),
            L_('愛麗絲', '檢測到 C-14 象限出現短暫的底層訊號波動，持續時間零點四秒。'),
            L_('愛麗絲', '冗餘雜訊已自動排除，當前區域環境參數無異常。'),
            N_('她將視線落回你臉上，唇角揚起一個連兩邊高度都分毫不差的微笑。冰藍色的光束掃過你的手環，順暢地通過了校驗。', { s: [{ a: '愛麗絲', face: '主角', act: 'nod' }, { a: '主角', face: '愛麗絲', act: 'scan' }], pic: false }),
            L_('愛麗絲', '歡迎來到純白大廳。您的城市 ID 已完成首次同步，當前認知檔案監測無異常。', { s: [{ a: '愛麗絲', face: 'front' }] }),
            L_('愛麗絲', '我是愛麗絲，Stellar Nexus 視差系統的首席導覽介面。'),
            L_('愛麗絲', '您面前的「世界門」是通往各個視差衍生世界的唯一主入口。走入光圈感應區，即可選擇想要投射進入的世界。', { s: [{ a: '主角', face: 'left' }, { a: '愛麗絲', face: 'left', act: 'point' }, { cam: '世界門', d: .52 }], pic: false }),
            L_('愛麗絲', '如果在進入衍生世界前需要休整，大廳裡還有白兔先生的交易所、帽匠先生的工坊，以及紫薇老師的吧檯。', { s: [{ a: '主角', face: '愛麗絲' }, { a: '愛麗絲', face: 'front' }, { cam: '主角' }] }),
            L_('愛麗絲', '此外，還有一間獨立運行的「視差書咖」，主要用於敘事資料的日常採集。如果您在旅途中積累了有趣的見聞，也可以去那裡坐坐。'),
            N_('她雙手交疊在身前，靜靜等著。而在她身後拱廊的陰影角落裡，你看見一小片沒有咬合的灰白接縫——除了你，好像沒有人察覺。', { s: [{ a: '愛麗絲', face: 'front', act: 'fold' }, { a: '主角', face: '愛麗絲', motion: '序章_踮腳細看', d: .45 }], pic: false })],
        // 不在序章裡：序章演完以後第一次走進書咖才播一次（cafeFirst）
        CAFE: [T_('SPEAKER', 'ying'),
            L_('瀅瀅', '咦？我剛剛好像想說什麼……啊，不管啦！新面孔！'),
            L_('瀅瀅', '我是書咖店長兼小說家，只收一種委託：故事。你身上好多味道～'),
            L_('瀅瀅', '店裡忙到我一個字都寫不出來……有空常來坐，當我的委託人吧！')],
    };
    // P1 等主角回話那一拍：寫死版給的兩顆
    const P1_CHOICES = ['我不記得自己是從哪來的。', '我連這裡是哪裡都不知道。'];

    // ── 有接模型時：每段的場記卡（Nova 寫的原文）＋這一通要怎麼寫 ──
    const CARDS = {
        P1: '[STAGE_CARD: P1 | 404 號房]\n角色：柴郡本人（約 22 歲成年青年，丹的數位分身。跟丹同一型：沒興趣的事懶得理、怕麻煩；碰到感興趣的事就整個人外放、全力投入。他是丹的慾望放大化：丹想做但會收著的（搗蛋、玩弄系統、對有興趣的東西全力撲上去），他放大了直接做。柴郡比丹更常露出外放那面、更愛搗蛋。精力旺盛、嘴賤、愛捉弄人，喜歡看人慌，愛塞惡作劇；討厭解釋、不寫說明書；對陌生人不關心，關心只給少數熟人。不是導覽員）。\n他不是導覽員：不教主角怎麼操作、不指路、不建議主角該做什麼；給假 ID、留後門都是為了他自己（想看這個怪東西出去會怎樣）。手環怎麼用交給畫面上的指引標籤，不靠他講。\n這一段的來由：他在系統底層放線釣大魚，拉上來的卻是一個人＝主角。看不懂，越想搞明白，所以捏假 ID 放出去看。\n目標（照順序）：\n1. 發現釣上來的是個人，還在連丹都找不到的 404 裡，反而來勁了，像撿到新玩具一樣逗主角，問是誰、怎麼進來的。寫到這裡就停，等主角回話，不替主角回答。\n2. 掃描：沒頸環、系統查不到，看不懂主角是什麼，越看越有興趣。說照理沒 ID 的東西會被清掉，看主角慌，再說一半是開玩笑。\n3. 捏一組假 ID 做成手環（調用 [INTRO:SHOW_BAND]），叫主角自己點開，說他討厭解釋（調用 [INTRO:PROMPT_BAND]）。寫到這裡就停，等主角點開手環。\n4. 主角點開手環、回應後：放主角出去，他會在旁邊看；別跟人提 404 和他；外面的樣子看到就知道（調用 [INTRO:TO_HALL] 與 [INTRO:STAGE_DONE|P1]）。\n限制：每一拍要有簡短旁白（[Nar|…]），寫畫面和動作，不跳出來吐槽、不寫括號玩笑；短句自然對話、不一次倒完；絕不提名冊、撲克兵、誰是真的（要說查不到就說「系統裡查不到」）；絕不代開任何面板。',
        P2: '[STAGE_CARD: P2 | 純白大廳・落腳]\n角色：柴郡（大肥貓型態＝他對不熟的人戴的面具，從地板裂縫鑽出，刻意用賤萌裝可愛語氣、愛用波浪號，稱愛麗絲為假笑人偶）。\n他不是導覽員：不教主角怎麼操作、不指路、不建議主角該做什麼；給假 ID、留後門都是為了他自己（想看這個怪東西出去會怎樣）。手環怎麼用交給畫面上的指引標籤，不靠他講。\n目標：\n1. 開口先調用 [INTRO:SPEAKER|cheshire_cat] 與 [INTRO:CAT_IN] 現身。\n2. 交代在外面用這副樣子方便、手環裡留了條回 404 的後門（為了他自己的實驗品，不是好心），並偷酸旁邊的假笑人偶；提到愛麗絲那句前面單獨一行寫 [INTRO:CAM|alice]（鏡頭移到她那裡），縮回裂縫前寫 [INTRO:CAM|back]（鏡頭回到主角）。\n3. 玩家回應或互動一兩輪後，為了他自己的理由溜走（這裡乾淨得沒地方藏、待久了會被發現之類），丟下一句隨主角自己玩，縮回裂縫（調用 [INTRO:CAT_OUT]），標記 [INTRO:STAGE_DONE|P2]。他不指路、不提世界門，不管主角接下來去哪；走是為了他自己，不是為了主角。（主角之後在大廳晃時會被愛麗絲叫住、帶到她櫃檯前，那一段程式自己演，不用寫。）\n限制：每一拍要有簡短旁白（[Nar|…]），寫畫面和動作，不跳出來吐槽、不寫括號玩笑；保持輕佻挑釁、篇幅精短；不指路、不提世界門；絕不提名冊、撲克兵、誰是真的；絕不代開面板。',
        P3: '[STAGE_CARD: P3 | 純白大廳・世界門]\n角色：愛麗絲（世界門管理員，語氣平穩帶系統術語，對柴郡完全視而不見）。\n這一段的來由：主角在大廳晃的時候被愛麗絲叫住，說初次進入大廳的訪客要先到導覽櫃檯登記，主角已經被帶到她櫃檯前站定（這句程式已經演過，不要重講）。\n目標：\n1. 調用 [INTRO:SPEAKER|alice]，旁白從主角在櫃檯前站定寫起；先對剛剛地板的短暫訊號波動回報已排除。\n2. 歡迎來到純白大廳，宣告城市 ID 已同步、認知檔案無異常（即使玩家提起剛才的貓，仍平靜判定無異常）。\n3. 自我介紹，說明世界門是通往各個世界的主入口；介紹世界門和大廳幾位管理員的地方（白兔的交易所、帽匠的工坊、紫薇的吧檯），提到書咖可以去坐坐。最後一句用旁白收：她身後的角落有一小片沒咬合的接縫，除了主角好像沒有人察覺。講完標記 [INTRO:STAGE_DONE|P3]，序章到這裡結束。\n限制：每一拍要有簡短旁白（[Nar|…]），寫畫面和動作，不跳出來吐槽、不寫括號玩笑；不主動代開世界門面板；絕不提名冊、撲克兵、誰是真的。',
    };
    // 每一通開頭交代發生了什麼（user 那則；主角說的話另外一則）
    const EVENT = {
        P1a: '（主角從牆上破洞摔進 404 號房，剛撐起身。柴郡轉過電腦椅，先坐著打量、逗主角幾句，才跳下椅子走近查看。離座的旁白前另起一行寫 [INTRO:APPROACH]，走近後再問主角是誰。）',
        P1q: '（主角回了柴郡的質問。）',
        P1b: '（主角點開手環看了看，又收起來了。）',
        P2: '（這一段開始：雜訊轉場結束，主角站在純白大廳。）',
        P3: '（這一段開始：主角在大廳晃的時候被愛麗絲叫住「初次進入大廳的訪客，請先到導覽櫃檯完成登記」，現在在她櫃檯前站定。）',
    };
    const SPEAK_OF = { P1: '柴郡', P2: '柴郡', P3: '愛麗絲' };
    const IDLE_CALL = 20000;   // P2 等玩家多久沒碰到什麼就由愛麗絲叫住（毫秒）

    let R = null;   // 正在演的這一場
    const done = () => { try { return localStorage.getItem(DONE_KEY) === '1'; } catch (e) { return false; } };
    const LS = () => win.LobbyStage || window.LobbyStage;
    const VT = () => win.VoidTerminal || window.VoidTerminal;
    const AUI = () => win.AUI || window.AUI;
    const later = (fn, ms) => { if (!R) return; const r = R; r.timers.push(setTimeout(() => { if (R === r) fn(); }, ms)); };
    const sleep = (ms) => new Promise(res => later(res, ms));
    function fxOff() { try { return localStorage.getItem('aurelia_reveal_fx') === '0' || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
    const scene = () => { const V = VT(); if (V && V.get404State && V.get404State().active) return 'room404'; const L = LS(); return (L && L._S && L._S.scene) || ''; };

    // 有沒有能用的主接口：假回覆開著＝有；酒館＝有（酒館自己的連線）；網頁版＝主模型網址和金鑰都填了
    function aiReady() {
        try {
            const MK = win.OS_MOCK || window.OS_MOCK; if (MK && MK.on && MK.on()) return true;
            const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY; if (!SP || !SP.ask) return false;
            const A = win.OS_API || window.OS_API, pwa = !!(A && A.isStandalone && A.isStandalone());
            if (!pwa) return true;
            const S = win.OS_SETTINGS || window.OS_SETTINGS, c = (S && S.getConfig && S.getConfig()) || {};
            return !!(String(c.url || '').trim() && String(c.key || '').trim());
        } catch (e) { return false; }
    }

    async function waitStage(sceneId, ms) {
        const t0 = Date.now();
        while (Date.now() - t0 < ms) {
            const L = LS();
            if (L && L.isActive && L.isActive() && (!sceneId || L._S.scene === sceneId)) return true;
            await new Promise(r => setTimeout(r, 120));
        }
        return false;
    }

    // ── 畫面零件 ──
    function build() {
        const left = doc.querySelector('.lobby-left.lstage-on');
        const tab = doc.getElementById('aurelia-home-tab') || (left && left.parentElement);
        if (!left || !tab) return null;
        const layer = doc.createElement('div');
        layer.className = 'li-layer';
        layer.innerHTML = '<button type="button" class="li-skip" title="略過">略過</button><div class="li-sub" hidden><b></b><span></span></div>';
        const c = doc.createElement('div');
        c.className = 'li-catch';
        tab.appendChild(c); tab.appendChild(layer);
        left.classList.add('li-on');
        layer.querySelector('.li-skip').addEventListener('click', (e) => { e.stopPropagation(); skip(); });
        c.addEventListener('click', onTap);
        return { left, layer, catch: c, timers: [], offs: [], stage: '', phase: '', mode: 'script', hist: [], speaker: '', cat: null, line: null, typing: false, cur: '', hl: [] };
    }
    function lock(on) { if (R) R.catch.style.display = on ? '' : 'none'; }
    function save() {
        if (!R || !R.stage || R.kind) return;
        const A = AUI();
        // 中斷後從這一段的起點接回。404 播到一半會重演入場，只有等手環時保留站位。
        const pose = a => a && ({ x: a.x, y: a.y, dir: a.dir });
        const f = R.film;
        const positions = f && (R.stage !== 'P1' || R.phase === 'wait')
            ? { player: pose(f.player), cheshire: pose(f.cheshire) } : undefined;
        const st = JSON.stringify({ stage: R.stage, phase: R.phase, mode: R.mode, band: !R.left.classList.contains('li-noband'), positions, hist: R.hist.slice(-16) });
        if (A && A.lsSet) A.lsSet(STATE_KEY, st, '新玩家序章演到哪');
    }

    function portrait() { return R && R.left.querySelector('.lstage-talk-portrait:not(.is-out)'); }
    function setPic(key) {
        const p = portrait(); if (!p) return;
        const A = LS()?._b?.ASSET;
        if (!key || !A || !A[key]) { p.classList.add('li-gone'); return; }
        p.classList.remove('li-gone', 'is-doll', 'is-px');
        p.classList.add('is-bust');
        if (p.getAttribute('src') !== A[key]) p.src = A[key];
    }
    function hideBox() {
        const p = portrait(); if (p) p.classList.remove('li-gone');
        LS()?.hideDialog?.();
    }
    function showBox(pic) {
        const L = LS(); if (!L) return;
        // 只有立繪台詞需要建立場景立繪，純文字分鏡直接開框。
        R.left.classList.remove('lstage-dlg-hidden');
        if (pic) L.showDialog();
        setPic(pic);
    }
    // 等模型回話：框裡放等待準星（大廳共用的 AureliaSeek），名牌寫這段的人
    function showWaiting() {
        showBox();
        const name = doc.querySelector('#iris-name-tag span'), tx = doc.getElementById('iris-text'), nx = doc.getElementById('iris-next');
        const nb = doc.getElementById('iris-name-tag'); if (nb) nb.style.display = 'block';
        doc.getElementById('iris-dialogue-box')?.classList.remove('is-nar');   // 等待時是台詞的樣子（名牌寫這段的人）
        if (name) name.textContent = SPEAK_OF[R.stage] || '';
        const SK = win.AureliaSeek || window.AureliaSeek;
        if (tx) tx.innerHTML = SK && SK.html ? SK.html('tiny') : '……';
        if (nx) nx.style.display = 'none';
    }

    // ── 手環 ──
    const orb = () => R && R.left.querySelector('.lw-orb');
    function showBand() {
        if (!R || !R.left.classList.contains('li-noband')) return;
        R.left.classList.remove('li-noband');
        R.left.classList.add('li-bandin');
        later(() => R && R.left.classList.remove('li-bandin'), 1200);
    }
    // ── 發亮：世界門（舞台上核心那顆＝大廳原本的 hotspot 亮法）＋愛麗絲、手環 ──
    const coreHs = () => (LS()?._S?.hotspots || []).find(h => h.litEl && /obj_core/.test(h.litEl.getAttribute('src') || ''));
    const aliceEl = () => ((LS()?._S?.npcs || []).find(n => n.key === 'alice') || {}).el || null;
    function glow(target) {
        unglow();
        if (!R) return;
        const add = (el, cls) => { if (el) { el.classList.add(...cls); R.hl.push([el, cls]); } };
        if (target === 'worldgate') {
            const h = coreHs();
            if (h) { add(h.el, ['is-flash']); if (h.litEl) add(h.litEl, h.litCls || ['lstage-obj-lit']); }
            add(aliceEl(), ['li-glow-npc']);
        } else if (target === 'alice') {
            add(aliceEl(), ['li-glow-npc']);
        } else if (target === 'band') {
            add(orb(), ['li-glow']);
        }
        R.glowing = target;
    }
    // ── 指引：發亮＋一張小標籤，箭頭指著那顆。每張只出一次（出現就記看過，重整接回、略過都不再出） ──
    function tipSeen(id) { try { return (JSON.parse(localStorage.getItem(TIPS_KEY) || '[]') || []).includes(id); } catch (e) { return true; } }
    function tipMark(id) {
        let a = []; try { a = JSON.parse(localStorage.getItem(TIPS_KEY) || '[]') || []; } catch (e) {}
        if (!a.includes(id)) a.push(id);
        const A = AUI(); if (A && A.lsSet) A.lsSet(TIPS_KEY, JSON.stringify(a), '新玩家指引看過哪幾張');
    }
    // 標籤掛在 host（蓋住大廳那一格、點得穿）：放在那顆上面，上面放不下才放下面；左右夾在 host 裡，箭頭跟著那顆
    function tipAt(host, target, head, body, dark, preferBelow) {
        const t = doc.createElement('div');
        t.className = 'li-tip' + (dark ? ' li-tip-404' : '');
        t.innerHTML = '<b></b><span></span>';
        t.querySelector('b').textContent = head; t.querySelector('span').textContent = body;
        host.appendChild(t);
        const place = () => {
            if (!t.isConnected || !target.isConnected) return;
            const H = host.getBoundingClientRect(), r = target.getBoundingClientRect();
            const w = t.offsetWidth, h = t.offsetHeight, gap = 14, cx = r.left + r.width / 2 - H.left;
            const roomUp = r.top - H.top - gap - h >= 8, roomDown = r.bottom - H.top + gap + h <= H.height - 8;
            const below = preferBelow ? (roomDown || !roomUp) : !roomUp;
            const left = Math.max(8, Math.min(H.width - w - 8, cx - w / 2));
            t.style.left = left + 'px';
            t.style.top = Math.max(8, Math.min(H.height - h - 8, below ? r.bottom - H.top + gap : r.top - H.top - gap - h)) + 'px';
            t.classList.toggle('below', below);
            t.style.setProperty('--ax', Math.max(16, Math.min(w - 16, cx - left)) + 'px');
        };
        place(); requestAnimationFrame(() => { place(); t.classList.add('show'); });
        win.addEventListener('resize', place);
        return { el: t, place, off() { win.removeEventListener('resize', place); t.remove(); } };
    }
    // ── P2 等玩家：地上臨時圈一塊＝世界門前（走近就算，不用貼到底座），腳底走進去＝愛麗絲叫住；走到她櫃檯前＝直接帶過去 ──
    //   座標全用地圖單位（舞台那層的子元素都照地圖座標擺）：螢幕外框 ÷ 舞台真正的縮放倍數換過去
    function mapRect(el) {
        const S = LS()?._S; if (!el || !S || !S.world || !el.getClientRects().length) return null;
        const k = stageK(), W = S.world.getBoundingClientRect(), q = el.getBoundingClientRect();
        return { l: (q.left - W.left) / k, t: (q.top - W.top) / k, r: (q.right - W.left) / k, b: (q.bottom - W.top) / k };
    }
    const pedRect = () => mapRect(R && R.left.querySelector('img.lstage-obj[src*="pedestal"]'));
    function zoneOn() {
        if (!R || R.zone || scene() !== 'hall') return;
        const S = LS()?._S; if (!S || !S.world) return;
        const ped = pedRect(); if (!ped) return;
        const z = { l: ped.l - 90, r: ped.r + 90, t: ped.t + (ped.b - ped.t) * 0.3, b: ped.b + 110 };
        // 主角剛落地就站在圈裡：圈的下緣收到主角腳上面一點，不然一走就觸發
        const p = S.player;
        if (p && p.x > z.l && p.x < z.r && p.y > z.t && p.y < z.b) z.b = Math.max(ped.b + 20, p.y - 40);
        R.zone = z;   // 看不見：畫面上不圈、不貼標籤，玩家自己亂走碰到才算
    }
    function zoneOff(r) { r = r || R; if (r) r.zone = null; }
    const inZone = (x, y) => { const z = R && R.zone; return !!(z && x >= z.l && x <= z.r && y >= z.t && y <= z.b); };
    // 對準導覽官，依主角身高往檯前留出抬頭、踮腳的空間。
    function counterSpot() {
        const S = LS()?._S, a = (S && S.npcs || []).find(n => n.key === 'alice'); if (!a) return null;
        const c = mapRect(R ? R.left.querySelector('img.lstage-obj[src*="counter"]') : doc.querySelector('.lobby-left img.lstage-obj[src*="counter"]'));
        const y = a.y - a.h * .26 + S.player.h;
        return { x: a.x, y: c ? Math.max(c.b + 28, y) : y, c };
    }
    // 已經站到愛麗絲櫃檯前：櫃檯前那一帶（橫的櫃檯寬、直的櫃檯下緣前後一段）；沒有櫃檯就離她 130 內
    function atAlice() {
        const S = LS()?._S, p = S && S.player, q = counterSpot();
        if (!p || !q) return false;
        if (q.c) return p.x > q.c.l - 30 && p.x < q.c.r + 30 && p.y > q.c.b - 60 && p.y < q.c.b + 80;
        return Math.hypot(q.x - p.x, q.y - p.y) < 130;
    }
    // 從探索停下的那一點繼續演，繞過世界門底座到櫃檯。
    async function toCounter() {
        const f = R.film, p = f.player, q = counterSpot();
        if (!q) return;
        lock(true); hideBox(); unglow(); zoneOff();
        const ped = pedRect(), legs = [];
        if (ped && Math.min(p.x, q.x) < ped.r + 30 && Math.max(p.x, q.x) > ped.l - 30) {
            const y = Math.max(p.y, ped.b + 45);
            legs.push([p.x, y], [q.x, y]);
        }
        legs.push([q.x, q.y]);
        await walk(f, p, legs, 280);
        if (R?.film === f) standAtCounter(f, q);
    }
    function standAtCounter(f, q) {
        const p = f.player, ready = p.ember?.ready;
        p.x = q.x; p.y = q.y; p.dir = 3;
        // 用同一套背面造型銜接站姿、抬腕和踮腳，避免換回舊走路圖時髮型跳動。
        if (ready?.c) {
            const sv = p.backPose = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
            sv.style.cssText = 'width:100%;height:100%;overflow:visible';
            sv.setAttribute('viewBox', motionViewBox(p, ready.geo.cx.back));
            sv.innerHTML = ready.c.inner({ motion: 'idle', view: 'back', t: 0, clock: 0 });
            p.sprite.appendChild(sv);
        }
        paint(p); frameCamera(f);
    }
    // 等玩家時點了別的家具、人、按 E／F：不開，指引標籤閃一下提醒該去哪（P1 是手環那張，沒有就讓手環再亮一次）
    function nudge() {
        if (!R) return;
        const t = R.tip && R.layer.querySelector('.li-tip');
        if (t) { t.classList.remove('li-tip-flash'); void t.offsetWidth; t.classList.add('li-tip-flash'); return; }
        const o = orb(); if (o) { o.classList.remove('li-glow'); void o.offsetWidth; o.classList.add('li-glow'); }
    }
    // 手環第一次交到玩家手上（P1 停下來等玩家點開）：手環放大、四周壓暗、標籤指著它；點開手環就收
    function bandTip() {
        if (!R || R.tip) return;
        const o = orb(); if (!o || !o.getClientRects().length) return;
        o.classList.add('li-spot');
        const dim = doc.createElement('div'); dim.className = 'li-dim';
        R.layer.insertBefore(dim, R.layer.firstChild);
        const tp = tipAt(R.layer, o, '點一下手環', '打開後按 × 收起，繼續劇情', scene() === 'room404');
        const hole = () => {
            const L = R && R.layer.getBoundingClientRect(), b = o.getBoundingClientRect(); if (!L) return;
            dim.style.setProperty('--hx', (b.left + b.width / 2 - L.left) + 'px');
            dim.style.setProperty('--hy', (b.top + b.height / 2 - L.top) + 'px');
            dim.style.setProperty('--hr', Math.max(b.width, b.height) * 0.75 + 'px');
            tp.place();
        };
        hole(); const t2 = setTimeout(hole, 420);   // 放大的動畫跑完再對一次位置
        win.addEventListener('resize', hole);
        requestAnimationFrame(() => dim.classList.add('show'));
        R.tip = { off() { clearTimeout(t2); win.removeEventListener('resize', hole); tp.off(); dim.remove(); o.classList.remove('li-spot'); } };
    }
    function tipOff(r) { r = r || R; if (r && r.tip) { const t = r.tip; r.tip = null; t.off(); } }
    // 序章演完交還玩家：設置齒輪、手環各亮一下配一張標籤；點一下（哪裡都行）或 7 秒後收掉
    function endTips() {
        if (tipSeen('end')) return;
        const left = doc.querySelector('.lobby-left.lstage-on'), tab = doc.getElementById('aurelia-home-tab') || (left && left.parentElement);
        if (!left || !tab) return;
        const vis = (el) => !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
        const o = left.querySelector('.lw-orb'), g = left.querySelector('.lstage-set-btn');
        if (!vis(o) && !vis(g)) return;
        tipMark('end');
        const host = doc.createElement('div'); host.className = 'li-tips';
        tab.appendChild(host);
        const list = [];
        if (vis(g)) { g.classList.add('li-glow-btn'); list.push(tipAt(host, g, '設置', '畫面、聲音、模型都在這')); }
        if (vis(o)) { o.classList.add('li-glow'); list.push(tipAt(host, o, '手環', '去別的地方、日常、回 404')); }
        let tm = 0;
        const end = () => { clearTimeout(tm); win.removeEventListener('pointerdown', end, true); list.forEach(t => t.off()); host.remove(); if (g) g.classList.remove('li-glow-btn'); if (o) o.classList.remove('li-glow'); };
        tm = setTimeout(end, 7000);
        setTimeout(() => { if (host.isConnected) win.addEventListener('pointerdown', end, true); }, 400);
    }
    function unglow() { if (!R) return; R.hl.forEach(([el, cls]) => el.classList.remove(...cls)); R.hl = []; R.glowing = ''; }

    // ── 大肥貓：從主角腳前（腳前放不下就主角旁邊）的地上冒出來，偏向離旁人（大廳裡其他 NPC）遠的那一側，主角的身體擋在牠跟旁人中間；
    //   那一團約主角 0.9 倍高、不比世界門底座寬；不碰主角、不碰對話框。掛在舞台那層（跟著鏡頭走），深度照腳底；眼睛看主角
    function catIn() {
        const CC = win.LobbyCheshireCat || window.LobbyCheshireCat, f = R?.film;
        if (!CC || !f || R.cat || f.scene !== 'hall') return false;
        // 演出用地圖座標固定裂縫，尾巴朝外。玩家先看裂縫，再往反方向彈開。
        const p = f.player, B = CC.TALK_BOX, [cw] = CC.TALK_SIZE;
        const q = p.h * .82 / (B.b - B.t);
        const x = p.x + p.w * .5 + 14 + (CC.TALK_BC.x - B.l) * q;
        const y = p.y + 24 - (B.b - CC.TALK_BC.y) * q;
        p.dir = 2; paint(p);
        R.tear = { x, y };
        f.duo = true;
        camTo('back');
        R.cat = CC.mount(f.world, { cx: x, cy: y, w: cw * q }, f.world.querySelector('.lstage-map'),
            { mode: 'talk', look: [p.x - x, p.y - .6 * p.h - y], res: f.k, z: Math.round(p.y) + 26 });
        return true;
    }
    // 舞台那層實際的縮放倍數。舞台 S.world 的子元素都是絕對定位，它自己的外框寬是 0，不能拿外框寬換算；
    //   螢幕座標換地圖座標＝(螢幕 − 舞台左上) ÷ 這個倍數（舞台左上就是鏡頭平移後的位置）
    function stageK() { const S = LS()?._S; if (!S || !(S.scale > 0)) return 1; return S.scale * ((S.camHold && !S.edit && S.camHold.zoom) || 1); }
    function camTo(target) {
        const f = R?.film;
        if (!f) return false;
        const ped = target === 'gate' && pedRect();
        if (target === 'alice') f.focus = f.alice;
        else if (ped) f.focus = { x: (ped.l + ped.r) / 2, y: ped.b - 100 };
        else if (target === 'floor') f.focus = R.tear || { x: 892, y: 661 };
        else f.focus = null;
        if (R.cat && R.tear) {
            const a = f.focus || f.player;
            R.cat.look(a.x - R.tear.x, a.y - (a.h || 0) * .6 - R.tear.y);
        }
        R.left.classList.remove('li-call-high');
        f.world.style.transition = fxOff() ? '' : 'transform 900ms cubic-bezier(.32,.72,0,1)';
        frameCamera(f);
        return true;
    }
    function camFree(r) {
        if (!r?.film) return;
        r.film.focus = null;
        r.film.world.style.transition = '';
        frameCamera(r.film);
    }
    async function catOut() { if (!R || !R.cat) return; const c = R.cat; R.cat = null; await c.close(); }

    // ── 一句一句播 ──
    // items：[{ who, say } | { nar } | { tag, arg }]；播完、最後一句點掉才 resolve
    function playItems(items) {
        return new Promise(res => { if (!R) { res(); return; } R.queue = items.slice(); R.qDone = res; lock(true); step(); });
    }
    async function step() {
        if (!R) return;
        R.line = null;
        const it = R.queue.shift();
        if (!it) { const f = R.qDone; R.qDone = null; if (f) f(); return; }
        if (it.tag) { R.busy = true; try { await doTag(it.tag, it.arg); } catch (e) { console.warn('[序章] 標籤沒做成', it.tag, e); } if (!R) return; R.busy = false; step(); return; }
        await showLine(it);
    }
    function speakerOf(it) {
        if (it.nar != null) return 'nar';
        if (R.speaker === 'none' && it.who === '柴郡') return 'sub';
        if (it.cat) return 'cat';
        if (it.who === '柴郡') return R.stage === 'P2' || R.speaker === 'cheshire_cat' ? 'cat' : 'cheshire';
        if (it.who === '愛麗絲') return 'alice';
        if (it.who === '瀅瀅') return 'ying';
        return 'other';
    }
    // 工坊動作只在演出層繪製，和遊戲角色共用造型素材。
    const MOTIONS = {"序章_出示手環":{"name":"序章_出示手環","people":1,"len":1.8,"loop":"once","tracks":[{"face":"left","keys":[{"t":0},{"t":0.13,"body":{"rot":4,"sy":0.96},"head":{"rot":-7},"fists":[{"dx":-22,"dy":-19},{"dx":-67,"dy":-8}],"expr":"awk"},{"t":0.34,"body":{"rot":-5,"sy":1.02},"head":{"rot":-6,"dy":2},"fists":[{"dx":-43,"dy":-32,"s":0.85},{"dx":-142,"dy":-49,"rot":-16,"s":0.9}],"expr":"awk"},{"t":0.48,"body":{"rot":-3},"head":{"rot":9,"dy":-2},"fists":[{"dx":-29,"dy":-21,"s":0.88},{"dx":-138,"dy":-45,"rot":-9,"s":0.9}],"expr":"awk","stay":0.56},{"t":0.72,"body":{"rot":2,"sy":0.94,"sx":1.04},"head":{"rot":-4,"dy":3},"fists":[{"dx":3,"dy":-4},{"dx":-73,"dy":-13,"rot":8}],"expr":"calm"},{"t":0.98}]}]},"序章_嚇一跳":{"name":"序章_嚇一跳","people":1,"len":1.5,"loop":"once","tracks":[{"face":"left","keys":[{"t":0,"body":{"rot":-5,"sy":0.91,"sx":1.05},"head":{"rot":-9},"fists":[{"dx":5,"dy":4},{"dx":6,"dy":3}]},{"t":0.16,"body":{"dy":-34,"rot":13,"sx":0.94,"sy":1.09},"head":{"rot":-11,"dy":5},"feet":[{"dx":5,"dy":-34,"rot":12},{"dx":8,"dy":-30,"rot":17}],"fists":[{"dx":-41,"dy":-74,"rot":-29},{"dx":-123,"dy":-61,"rot":-18}],"expr":"shock"},{"t":0.25,"body":{"dy":-26,"rot":10,"sy":1.03},"head":{"rot":5},"feet":[{"dx":3,"dy":-24},{"dx":6,"dy":-26}],"fists":[{"dx":-46,"dy":-129,"rot":-53},{"dx":-158,"dy":-99,"rot":-39}],"expr":"shock"},{"t":0.36,"body":{"dy":3,"rot":4,"sx":1.1,"sy":0.86},"head":{"rot":3,"dy":-4},"fists":[{"dx":-47,"dy":-74,"rot":-30},{"dx":-135,"dy":-49,"rot":-21}],"expr":"shock"},{"t":0.66,"move":{"x":43},"body":{"rot":6,"sy":1.03},"head":{"rot":-16},"fists":[{"dx":-33,"dy":-36},{"dx":-96,"dy":-26}],"expr":"stunned"},{"t":0.99,"move":{"x":43},"head":{"rot":-3}}]}]},"序章_戒備退半步":{"name":"序章_戒備退半步","people":1,"len":1.5,"loop":"once","tracks":[{"face":"left","keys":[{"t":0},{"t":0.1,"body":{"rot":-3,"sy":0.96},"head":{"rot":2},"fists":[{"dx":6},{"dx":4}]},{"t":0.34,"move":{"x":22},"body":{"rot":10,"sx":1.06,"sy":0.89},"head":{"rot":-12,"dy":2},"fists":[{"dx":-25,"dy":-28},{"dx":-78,"dy":-22}],"expr":"awk"},{"t":0.44,"move":{"x":22},"body":{"rot":6,"sx":1.04,"sy":0.93},"head":{"rot":-13,"dy":4},"fists":[{"dx":-27,"dy":-46,"s":0.86},{"dx":-95,"dy":-31,"s":0.86}],"expr":"awk"},{"t":0.68,"move":{"x":22},"body":{"rot":5,"sy":0.95},"head":{"rot":-4,"dy":5},"fists":[{"dx":-26,"dy":-42,"s":0.86},{"dx":-92,"dy":-30,"s":0.86}],"expr":"awk"},{"t":0.99,"move":{"x":22}}]}]},"序章_接手環":{"name":"序章_接手環","people":1,"len":2.1,"loop":"once","tracks":[{"face":"left","keys":[{"t":0,"body":{"rot":3},"head":{"rot":-3},"fists":[{"dx":9},{}]},{"t":0.22,"body":{"rot":-5,"sy":1.03},"head":{"rot":2},"fists":[{"dx":-133,"dy":-41,"rot":-28,"s":0.86},{}],"stay":0.08},{"t":0.41,"body":{"rot":2},"head":{"rot":-11},"fists":[{"dx":-52,"dy":-63,"rot":-8,"s":0.83},{"dx":-84,"s":0.9}],"stay":0.12},{"t":0.6,"body":{"rot":-3,"sy":0.96},"head":{"rot":-9},"fists":[{"dx":-61,"dy":-48,"rot":38,"s":0.8},{"dx":-111,"dy":-21,"rot":-13,"s":0.84}],"stay":0.1},{"t":0.73,"body":{"rot":-2},"head":{"rot":-17},"fists":[{"dx":-19,"dy":-18,"rot":9,"s":0.91},{"dx":-111,"dy":-21,"rot":-13,"s":0.84}],"expr":"oh","stay":0.12},{"t":0.99}]}]},"序章_摔進來":{"name":"序章_摔進來","people":1,"len":2,"loop":"once","tracks":[{"face":"front","keys":[{"t":0,"move":{"y":-260},"body":{"dy":-60,"sx":0.96,"sy":1.09},"head":{"rot":4},"feet":[{"hip":24,"knee":30,"dy":-40},{"hip":24,"knee":30,"dy":-40}],"fists":[{"dx":-30,"dy":-156},{"dx":22,"dy":-142}],"expr":"shock"},{"t":0.075,"body":{"dy":15,"sx":1.26,"sy":0.7},"head":{"dy":14,"rot":3},"feet":[{"hip":108,"knee":121,"dy":-9},{"hip":108,"knee":121,"dy":-9}],"fists":[{"dx":-44,"dy":22,"rot":-32},{"dx":42,"dy":20,"rot":31}],"expr":"squeeze","stay":0.065},{"t":0.15,"body":{"dy":1,"sx":1.09,"sy":0.93},"head":{"dy":4,"rot":-9},"feet":[{"hip":85,"knee":94,"dy":-10},{"hip":85,"knee":94,"dy":-10}],"fists":[{"dx":-51,"dy":14,"rot":-35},{"dx":47,"dy":12,"rot":33}],"expr":"squeeze"},{"t":0.25,"body":{"dy":11,"sx":1.17,"sy":0.8},"head":{"dy":11,"rot":9},"feet":[{"hip":102,"knee":118,"dy":-9},{"hip":102,"knee":118,"dy":-9}],"fists":[{"dx":-47,"dy":20,"rot":-27},{"dx":44,"dy":18,"rot":27}],"expr":"dizzy"},{"t":0.46,"body":{"dy":2,"sx":1.09,"sy":0.9},"head":{"dy":6,"rot":-5},"feet":[{"hip":80,"knee":89,"dy":-10},{"hip":80,"knee":89,"dy":-10}],"fists":[{"dx":-25,"dy":-4},{"dx":28,"dy":-7}],"expr":"calm"},{"t":0.96}]}]},"序章_摸脖子":{"name":"序章_摸脖子","people":1,"len":1.8,"loop":"once","tracks":[{"face":"left","keys":[{"t":0},{"t":0.1,"body":{"rot":3,"sy":1.03},"head":{"rot":-2},"fists":[{"dx":9,"dy":3},{}],"expr":"huh"},{"t":0.32,"head":{"rot":6,"dy":-3},"fists":[{"dx":-8,"dy":-64,"rot":-22,"s":0.77},{}],"expr":"huh","stay":0.08},{"t":0.46,"head":{"rot":3,"dy":-2},"fists":[{"dx":-29,"dy":-59,"rot":16,"s":0.77},{}],"expr":"huh"},{"t":0.67,"body":{"rot":-4},"head":{"rot":-14},"fists":[{"dx":-89,"dy":-18,"rot":-33,"s":0.86},{}],"expr":"huh","stay":0.14},{"t":0.99,"head":{"rot":2}}]}]},"序章_看接縫出神":{"name":"序章_看接縫出神","people":1,"len":2,"loop":"once","tracks":[{"face":"left","keys":[{"t":0,"head":{"rot":-3}},{"t":0.27,"head":{"rot":3,"dy":-2},"expr":"calm"},{"t":0.62,"head":{"rot":8,"dy":-6},"expr":"calm","stay":0.62},{"t":0.69,"body":{"dy":-5,"sy":1.13,"sx":0.96,"rot":4},"head":{"rot":-2,"dy":16},"fists":[{"dx":-12,"dy":-21},{"dx":9,"dy":-15}],"expr":"oh"},{"t":0.73,"body":{"dy":2,"sy":0.87,"sx":1.11,"rot":-5},"head":{"rot":-5,"dy":11},"fists":[{"dx":-32,"dy":-33},{"dx":-18,"dy":-23}],"expr":"oh"},{"t":0.94}]}]},"序章_確認雙手":{"name":"序章_確認雙手","people":1,"len":1.5,"loop":"once","tracks":[{"face":"front","keys":[{"t":0},{"t":0.1,"body":{"sy":1.07,"sx":0.95},"head":{"dy":5},"fists":[{"dx":-8},{"dx":7}],"expr":"stunned"},{"t":0.26,"body":{"sy":0.93,"sx":1.06,"rot":-4},"head":{"rot":-6,"dy":3},"expr":"shock","fists":[{"dx":-15,"dy":-38,"rot":24,"s":0.86},{"dx":-3,"dy":-6,"rot":-9}],"stay":0.12},{"t":0.51,"body":{"rot":5,"sy":0.97},"head":{"rot":7,"dy":2},"expr":"shock","fists":[{"dx":-6,"dy":-12,"rot":-12,"s":0.9},{"dx":16,"dy":-40,"rot":-23,"s":0.86}],"stay":0.16},{"t":0.72,"body":{"rot":-2,"sy":1.03},"head":{"rot":2,"dy":3},"fists":[{"dx":8,"dy":-14},{"dx":-8,"dy":-19}],"expr":"awk"},{"t":0.98}]}]},"序章_被光刺眼":{"name":"序章_被光刺眼","people":1,"len":1.9,"loop":"once","tracks":[{"face":"front","keys":[{"t":0,"body":{"rot":-3,"sy":0.97},"head":{"rot":2},"fists":[{"dx":-9},{}]},{"t":0.13,"body":{"rot":6,"sy":0.94},"head":{"rot":2},"fists":[{"dx":44,"dy":-134,"rot":-14},{"dx":15,"dy":-11}],"expr":"squeeze"},{"t":0.21,"body":{"rot":3,"sy":0.97},"head":{"rot":10},"fists":[{"dx":54,"dy":-161,"rot":-37},{"dx":12,"dy":-17}],"expr":"calm","gaze":{"y":-0.45}},{"t":0.28,"body":{"rot":2,"sy":0.96},"head":{"rot":9,"dy":3},"fists":[{"dx":51,"dy":-155,"rot":-30},{"dx":9,"dy":-13}],"expr":"squeeze"},{"t":0.43,"body":{"rot":-11,"sx":0.91},"head":{"rot":-3,"dy":-2},"fists":[{"dx":-15,"dy":-6},{"dx":-9,"dy":-3}],"gaze":{"x":-1,"y":-0.35},"stay":0.324},{"t":0.79,"body":{"rot":8,"sy":1.02},"head":{"rot":3},"fists":[{"dx":6},{"dx":9,"dy":-5}],"gaze":{"x":1,"y":-0.16},"stay":0.195}]}]},"序章_被叫住回頭":{"name":"序章_被叫住回頭","people":1,"len":1.5,"loop":"once","tracks":[{"face":"left","keys":[{"t":0,"body":{"rot":-5},"head":{"rot":2}},{"t":0.2,"move":{"x":-16},"body":{"rot":-6,"sy":0.93},"head":{"rot":1}},{"t":0.31,"move":{"x":-16},"body":{"rot":-6,"sy":0.93},"head":{"rot":12,"dy":-3},"expr":"huh"},{"t":0.413,"face":"front","move":{"x":-16},"body":{"rot":-2,"sx":0.86,"sy":1.02,"dy":-3},"head":{"rot":10},"gaze":{"x":1},"feet":[{"dy":-10},{}],"fists":[{"dx":9,"dy":-5},{"dx":-12,"dy":-13}],"expr":"huh"},{"t":0.57,"face":"right","move":{"x":-16},"body":{"rot":-4,"sx":1.04,"sy":0.96},"head":{"rot":6},"feet":[{},{"dy":-6}],"fists":[{"dx":-14,"dy":-8},{"dx":7,"dy":-5}],"expr":"calm","gaze":{"x":1}},{"t":0.99,"move":{"x":-16},"face":"right"}]}]},
        '序章_踮腳細看': { name: '序章_踮腳細看', people: 1, len: 2, loop: 'once', tracks: [{ face: 'back', keys: [
            { t: 0 }, { t: .12, body: { sy: .94 }, head: { rot: 3 } },
            { t: .35, tip: .86, body: { rot: -3, sy: 1.04 }, head: { rot: -5 } },
            { t: .49, tip: 1, body: { rot: -5 }, head: { rot: -9, dy: -4 }, fists: [{ dx: -9, dy: -12 }, { dx: 6 }], stay: .72 },
            { t: .76, body: { sy: .96 }, head: { rot: -4 } }, { t: .98 }
        ] }] }
    };
    // 背面會鏡射正面骨架，第一隻手對應畫面右側的 fist-right。
    const scanAtCounter = { name: '櫃檯校驗', people: 1, len: 1.8, loop: 'once', tracks: [{ face: 'back', keys: [
        { t: 0 }, { t: .13, body: { sy: .97 }, head: { rot: -3 }, fists: [{ dx: -10, dy: -12 }] },
        { t: .34, body: { rot: 3 }, head: { rot: -5 }, fists: [{ dx: -25, dy: -57, rot: 12 }] },
        { t: .48, body: { rot: 2 }, head: { rot: -4 }, fists: [{ dx: -24, dy: -53, rot: 9 }], stay: .56 },
        { t: .72, fists: [{ dx: -12, dy: -17 }] }, { t: .98 }
    ] }] };
    // 模型自由敘述時的單人動作。手環、貓和鏡頭使用下方的整組分鏡。
    const MOTION_AT = [
        ['繞著你走', '序章_戒備退半步'],
        ['頸環呢', '序章_摸脖子'],
        ['翹起的灰白接縫', '序章_看接縫出神'],
        ['請稍候', '序章_被叫住回頭'],
    ];
    let _mpLoading = null;
    function motionPlayer() {
        const have = win.OS_MOTION_PLAY || window.OS_MOTION_PLAY;
        if (have) return Promise.resolve(have);
        if (!_mpLoading) _mpLoading = new Promise((resolve, reject) => {
            const me = [...doc.querySelectorAll('script[src]')].map(x => x.src).find(u => /core\/void\/lobby_intro\.js/.test(u)) || '';
            const src = me ? me.replace(/core\/void\/lobby_intro\.js/, 'os_phone/os/os_motion_play.js') : 'os_phone/os/os_motion_play.js';
            const s = doc.createElement('script'); s.src = src; s.async = false;
            s.onload = () => resolve(win.OS_MOTION_PLAY || window.OS_MOTION_PLAY);
            s.onerror = () => { _mpLoading = null; reject(new Error('動作播放器載不到')); };
            doc.head.appendChild(s);
        });
        return _mpLoading;
    }
    let _exprsSet = false;
    // 過場的世界只有佈景圖與演員。取用造型、圖集和尺寸，不複製遊戲的目的地或控制器。
    const BOARD_FACE = { front: 0, left: 1, right: 2, back: 3 };
    const boardBeat = beat => SCRIPT[beat].slice();
    const boardActor = a => R.film?.[({ 主角: 'player', 柴郡: 'cheshire', 愛麗絲: 'alice' })[a]];
    function actor(f, source) {
        const el = doc.createElement('div');
        el.className = 'li-actor';
        el.dataset.actor = source.key;
        const sprite = doc.createElement('div');
        sprite.className = 'li-sprite';
        el.appendChild(sprite); f.world.appendChild(el);
        const a = { el, sprite, x: source.x, y: source.y, dir: source.dir || 0, h: source.h };
        // 換裝的圖集可能在黑幕淡出時才到，僅取圖檔，不追蹤本尊的座標、朝向和幀。
        function skin() {
            if (R?.film !== f) return;
            const img = source.el;
            a.h = source.h;
            a.w = a.h * (source.sheet ? (source.frameW / source.frameH || 423 / 487) : (img.naturalWidth / img.naturalHeight || .6));
            el.style.width = a.w + 'px'; el.style.height = a.h + 'px';
            a.sheet = source.sheet;
            a.views = source.views;
            a.ember = source._ember;
            const doll = source._dollLive;
            if (doll && !a.rigPending && (source.key === 'cheshire' || source.key === 'alice')) {
                a.rigPending = true;
                win.LobbyDollCut.gestureRig(doll.skin).then(rig => { if (R?.film === f) a.rig = rig; },
                    e => console.warn('[序章] 角色拆件載入失敗', e));
            }
            if (source.sheet) sprite.style.backgroundImage = img.style.backgroundImage;
            else sprite.style.backgroundImage = 'url("' + img.src + '")';
            sprite.style.backgroundSize = source.sheet ? '300% 400%' : '100% 100%';
            if (!el.classList.contains('is-flying')) paint(a);
            if (source._skinPending || (source.sheet ? !img.style.backgroundImage : !img.complete)) {
                const observer = new MutationObserver(() => { observer.disconnect(); skin(); });
                observer.observe(img, { attributes: true, attributeFilter: ['class', 'style'] });
                observer.observe(img.parentNode, { childList: true });
                f.observers.push(observer);
            }
        }
        skin();
        return a;
    }
    function paint(a, frame = 1, lift = 0, tilt = 0, squash = 1) {
        const { el, sprite, x, y, w, h, dir } = a;
        if (a.rig?.el.parentNode) { a.rig.el.remove(); sprite.hidden = false; }
        el.style.transform = 'translate3d(' + (x - w / 2) + 'px,' + (y - h - lift) + 'px,0) rotate(' + tilt + 'deg) scaleY(' + squash + ')';
        el.style.zIndex = el.classList.contains('is-seated') ? 600 : 2 + Math.round(y);
        if (a.cube) holdCube(a);
        if (a.backPose) {
            a.backPose.style.display = dir === 3 ? 'block' : 'none';
            sprite.style.backgroundSize = dir === 3 ? '0 0' : '300% 400%';
        }
        if (a.sheet) sprite.style.backgroundPosition = (frame * 50) + '% ' + (dir * 100 / 3) + '%';
        else {
            if (a.views) sprite.style.backgroundImage = 'url("' + (dir === 3 ? a.views.back : dir ? a.views.side : a.views.front) + '")';
            sprite.style.transform = (a.views ? dir === 1 : dir === 2) ? 'scaleX(-1)' : '';
        }
    }
    function frameCamera(f) {
        const b = LS()._b, S = b.S, vw = S._vw, vh = S._vh;
        const a = f.focus || f.player;
        let k = S.scale, x = a.x, y = a.y;
        if (f.scene === 'room404') {
            // 破洞、落點和電腦椅同框，直屏也留得下兩人。
            const narrow = vw / vh < 1;
            const approach = f.framing ?? 1;
            k = Math.min(vw / (narrow ? 720 - 190 * approach : 530), Math.max(k, Math.min(vw / 910, vh / 580)));
            x = narrow ? 762 + 35 * approach : 831; y = 524;
            if (f.detail) {
                k = mix(k, Math.min(vw / 210, vh / 202), f.detail);
                x = mix(x, f.cheshire.x - 25, f.detail);
                y = mix(y, f.cheshire.y - 43, f.detail);
            }
            if (f.pan) x = mix(x, f.pan.x, f.pan.weight);
            if (f.close) {
                x = (f.player.x + f.cheshire.x) / 2;
                k = Math.max(k, Math.min(vw / 365, vh / 365));
            }
        } else if (f.focus) {
            y -= (a.h || 0) / 2;
            const closeUp = a === f.alice;
            k = Math.max(k, closeUp ? Math.min(vw / 245, vh / 345, k * 2.25) : Math.min(vw / 380, vh / 455, k * 1.55));
        } else if (f.duo) {
            x += 94;
        }
        f.k = k;
        const pan = (v, map, offset) => v > map * k ? (v - map * k) / 2 : Math.min(0, Math.max(v - map * k, offset));
        const dx = pan(vw, b.MAP_W, vw / 2 - x * k);
        const dy = pan(vh, b.MAP_H, vh * (f.scene === 'room404' ? .45 : f.focus && f.focus === f.alice ? .42 : .38) - y * k);
        f.world.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ')';
    }
    function beginFilm() {
        const b = LS()._b, S = b.S;
        if (R.film?.root === S.root) return R.film;
        endFilm(R);
        const world = doc.createElement('div');
        world.className = 'lstage-world li-film';
        const f = R.film = { root: S.root, world, scene: S.scene, observers: [], frames: new Set() };
        b.setCutscene(true);
        const chair = S.scene === 'room404' && S.objEls[b.CFG.layout.findIndex(o => o.file?.includes('404_obj_chair'))];
        const desk = S.scene === 'room404' && S.objEls[b.CFG.layout.findIndex(o => o.file?.includes('404_obj_desk'))];
        for (const img of S.world.querySelectorAll(':scope > img:is(.lstage-map,.lstage-lower,.lstage-upper,.lstage-obj)')) {
            const layer = img.cloneNode(false);
            layer.classList.remove('lstage-obj-lit');
            world.appendChild(layer);
            if (!img.complete || !img.src) img.addEventListener('load', () => { layer.src = img.src; }, { once: true });
            if (img === chair) f.chair = layer;
            if (img === desk) layer.style.zIndex = 450;   // 演員沿弧形桌的近側跑，椅背另分層
        }
        f.player = actor(f, S.player);
        for (const n of S.npcs) {
            if (n.key === 'cheshire' || n.key === 'alice') f[n.key] = actor(f, n);
        }
        S.root.appendChild(world);
        frameCamera(f);
        const resize = new ResizeObserver(() => { if (R?.film === f) frameCamera(f); });
        resize.observe(S.root); f.observers.push(resize);
        return f;
    }
    function endFilm(r, handBack = false) {
        const f = r?.film;
        if (!f) return;
        r.film = null;
        for (const cancel of f.frames) cancel();
        for (const observer of f.observers) observer.disconnect();
        // 略過 404 時保留最後一格供換場擷取，整座舊舞台由換場移除。
        if (r.leaving404 && f.scene === 'room404') return;
        f.world.remove();
        const b = LS()._b;
        if (f.root === b.S.root) b.setCutscene(false, handBack ? f.player : null);
    }
    // 同一拍的動作並行，整拍結束才可換句。略過時取消畫面，不結算未完成的位移。
    function animate(f, ms, draw) {
        if (!f || R?.film !== f) return Promise.resolve();
        if (fxOff() || !ms) { draw(1); return Promise.resolve(); }
        return new Promise((resolve, reject) => {
            const start = performance.now();
            let raf;
            const cancel = () => { cancelAnimationFrame(raf); f.frames.delete(cancel); resolve(); };
            const tick = now => {
                const t = Math.min(1, Math.max(0, (now - start) / ms));
                try { draw(t); } catch (e) { f.frames.delete(cancel); reject(e); return; }
                if (t === 1) cancel();
                else raf = requestAnimationFrame(tick);
            };
            f.frames.add(cancel);
            tick(start);
        });
    }
    const direction = (dx, dy) => Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
    async function walk(f, a, path, speed = 175, watcher) {
        const frames = [0, 1, 2, 1];
        let travelled = 0;
        f.world.style.transition = '';
        for (const [x, y] of path) {
            if (R?.film !== f) return;
            const x0 = a.x, y0 = a.y, dx = x - x0, dy = y - y0, d = Math.hypot(dx, dy);
            if (!d) continue;
            a.dir = direction(dx, dy);
            await animate(f, 1000 * d / speed, t => {
                a.x = x0 + dx * t; a.y = y0 + dy * t;
                const stride = (travelled + d * t) / (a.h * .16);
                paint(a, frames[Math.floor(stride) % 4], 2 * Math.abs(Math.sin(stride * Math.PI / 2)));
                if (watcher) {
                    const dx = a.x - watcher.x;
                    const dir = Math.abs(dx) < Math.abs(a.y - watcher.y) ? 0 : dx < 0 ? 1 : 2;
                    if (watcher.dir !== dir) { watcher.dir = dir; paint(watcher); }
                }
                if (a === f.player) frameCamera(f);
            });
            travelled += d;
        }
        if (watcher) a.dir = watcher.x > a.x ? 2 : 1;
        paint(a);
    }

    function set404(f, waiting) {
        const p = f.player, n = f.cheshire;
        p.x = 690; p.y = 560; p.dir = waiting ? 2 : 0;
        f.framing = waiting ? 1 : 0;
        p.el.hidden = !waiting;
        paint(p);
        frameCamera(f);
        if (!n) return;
        if (waiting) { n.x = 788; n.y = p.y; n.dir = 1; paint(n); return; }
        const chair = f.chair;
        const w = parseFloat(chair?.style.width) || 135;
        n.x = (parseFloat(chair?.style.left) || 936) + w * .61;
        n.y = (parseFloat(chair?.style.top) || 412) + w * .69;
        n.dir = 2;
        n.el.classList.add('is-seated');
        n.cube = makeCube(n);
        n.el.appendChild(n.cube);
        paint(n);
        // 椅背與近側扶手在身前，椅面在身後。
        if (chair) {
            f.back = chair.cloneNode(false);
            f.back.style.zIndex = 601;
            f.back.style.clipPath = 'polygon(0 0,35% 0,56% 47%,57% 57%,95% 51%,95% 60%,69% 68%,68% 79%,0 79%)';
            f.world.appendChild(f.back);
        }
        const doll = LS()._S.npcs.find(a => a.key === 'cheshire')?._dollLive;
        const sit = parts => {
            if (parts && R?.film === f && n.el.classList.contains('is-seated')) {
                n.seatParts = parts;
                drawSeated(n);
            }
        };
        if (doll?.parts) sit(doll.parts);
        else if (doll) win.LobbyDollCut._parts(doll.skin).then(sit, () => {});
    }
    function drawSeated(n) {
        n.seat?.remove();
        n.sprite.style.opacity = '';
        if (!n.seatParts || !n.dir) return;
        n.seat = win.LobbyDollCut.drawSeat(n.el, { el: n.sprite, h: n.h }, n.seatParts,
            { sx: n.w / 2, sy: n.h, right: n.dir === 2 });
    }
    // 撞地時只轉椅，留在座位上說話。離座由後面的劇本觸發。
    async function turnInChair(f) {
        const n = f.cheshire;
        if (!n) return;
        const x = n.x;
        await animate(f, 170, t => paint(n, 1, -4 * Math.sin(t * Math.PI), 2 * Math.sin(t * Math.PI)));
        if (R?.film !== f) return;
        await animate(f, 460, t => {
            const turn = (1 - Math.cos(t * Math.PI)) / 2;
            n.x = x - 30 * turn;
            const dir = t < .2 ? 2 : t < .7 ? 0 : 1;
            if (dir !== n.dir) { n.dir = dir; drawSeated(n); }
            paint(n, 1, -7 * Math.sin(Math.PI * t), -5 * Math.sin(Math.PI * t));
            if (f.chair) {
                f.back.hidden = dir === 0;
                f.back.style.transform = f.chair.style.transform = 'scaleX(' + (t < .5 ? 1 : -1) + ') rotate(' + (10 * Math.sin(Math.PI * t)) + 'deg)';
            }
        });
    }
    async function approach(f) {
        const n = f.cheshire, p = f.player;
        if (!n.el.classList.contains('is-seated')) return;
        // 立繪淡出的這一拍，先在椅面上前傾蓄力，避免遮住起跳。
        await animate(f, 300, t => paint(n, 1, -6 * Math.sin(t * Math.PI), -10 * Math.sin(t * Math.PI)));
        if (R?.film !== f) return;
        n.seat?.remove();
        n.sprite.style.opacity = '';
        f.back?.remove();
        n.el.classList.remove('is-seated');
        n.dir = 1;
        const start = n.x, y = n.y;
        await animate(f, 360, t => {
            n.x = start - 78 * t; n.y = y + 85 * t;
            paint(n, 0, 45 * 4 * t * (1 - t), -7 * Math.sin(Math.PI * t));
            n.el.style.zIndex = 602;
        });
        if (R?.film !== f) return;
        await walk(f, n, [[p.x + 116, p.y]], 162);
        if (R?.film !== f) return;
        n.dir = 1;
        await animate(f, 530, t => paint(n, 1, 0, -9 * Math.sin(Math.PI * t)));
    }
    // 落地沿用正面受力那格，接側身撐地、收膝、抬頭、起身。位移由窗到地的拋物線單獨控制。
    const [air, hit] = MOTIONS['序章_摔進來'].tracks[0].keys;
    const flight = { name: '飛入', people: 1, len: .9, loop: 'once', tracks: [{ face: 'front', keys: [
        { ...air, move: {}, body: { rot: -6, dy: -18 } },
        { t: .45, body: { dy: -20, rot: 6 }, head: { rot: -9 }, expr: 'shock',
            fists: [{ dx: -36, dy: -105 }, { dx: 33, dy: -184 }], feet: [{ hip: 48, knee: 68 }, { hip: 25, knee: 36 }] },
        { t: .99, body: { dy: -4, sy: 1.06 }, expr: 'squeeze',
            fists: [{ dx: -37, dy: -42 }, { dx: 45, dy: -55 }], feet: [{ hip: 44, knee: 57 }, { hip: 51, knee: 64 }] }
    ] }] };
    const rise = { name: '側身起身', people: 1, len: 2.15, loop: 'once', tracks: [{ face: 'front', keys: [
        { ...hit, t: 0, stay: .09 },
        { ...hit, t: .055, head: { rot: 14, dy: 10 } },
        { t: .115, face: 'right', expr: 'squeeze', body: { rot: -28, dy: 31, sy: .78 }, head: { rot: -29, dy: 14 },
            fists: [{ dx: -86, dy: 69, behindHead: true }, { dx: -125, dy: 41, behindHead: true }], feet: [{ hip: -12, knee: 84, rot: 78 }, { hip: -15, knee: 72, rot: 82 }] },
        { t: .27, expr: 'dizzy', body: { rot: -30, dy: 34, sy: .77 }, head: { rot: -32, dy: 18 },
            fists: [{ dx: -86, dy: 67, behindHead: true }, { dx: -125, dy: 42, behindHead: true }], feet: [{ hip: -12, knee: 88, rot: 80 }, { hip: -14, knee: 78, rot: 80 }] },
        { t: .44, expr: 'dizzy', body: { rot: -23, dy: 26, sy: .83 }, head: { rot: -12, dy: 11 },
            fists: [{ dx: -86, dy: 47, behindHead: true }, { dx: -125, dy: 32, behindHead: true }], feet: [{ hip: 38, knee: 113, rot: 55 }, { hip: 4, knee: 102, rot: 79 }] },
        { t: .59, expr: 'calm', body: { rot: -16, dy: 27, sy: .9 }, head: { rot: -6, dy: 6 },
            fists: [{ dx: -59, dy: 23 }, { dx: -102, dy: 11 }], feet: [{ plant: true, dx: -25 }, { hip: 5, knee: 104, rot: 82 }] },
        { t: .72, body: { rot: -12, dy: 18 }, head: { rot: 5 }, fists: [{ dx: -44, dy: -9 }, { dx: -24, dy: -7 }],
            feet: [{ plant: true, dx: -17 }, { hip: 6, knee: 68, rot: 46 }] },
        { t: .89, body: { dy: -3 }, head: { rot: 7 }, fists: [{ dx: -16, dy: -14 }, { dx: 6, dy: -5 }] },
        { t: .99, head: { rot: -2 } }
    ] }] };
    function fly(p, t) {
        // 以腳底為基準，左上雨窗向右飛、重力加速落下，穿過欄杆時在前景。
        const x = 455 + 235 * t, bottom = 347 + 43 * t + 170 * t * t;
        const scale = .63 + .37 * t, tilt = -26 + 43 * t;
        p.el.style.transform = 'translate(' + (x - p.w / 2) + 'px,' + (bottom - p.h) + 'px) rotate(' + tilt + 'deg) scale(' + scale + ')';
        p.el.style.zIndex = 603;
    }
    // 鏡頭短震、失焦只作用在佈景和演員。眼皮固定在視窗上，字幕和按鈕保持清晰。
    async function impactView(f) {
        const { root, world } = f;
        const veil = doc.createElement('div');
        veil.className = 'li-blink';
        root.appendChild(veil);
        const scale = Math.min(root.clientWidth / 950, root.clientHeight / 630, 1);
        const duration = 850;
        const ease = (t, start, end) => {
            const v = phaseAt(t, start, end);
            return v * v * (3 - 2 * v);
        };
        await animate(f, duration, u => {
            const t = u * duration;
            const kick = scale * (1 - phaseAt(t, 0, 295)) ** 2;
            world.style.translate = (-5 * kick * Math.sin(t * .062)) + 'px ' + (12 * kick * Math.sin(t * .064)) + 'px';
            // 撞地後先閉眼一次，再半瞇一下，撐起身時恢復對焦。
            const close = ease(t, 85, 195) - ease(t, 226, 440) + .5 * (ease(t, 453, 546) - ease(t, 546, 765));
            const soft = (ease(t, 85, 200) - ease(t, 245, 785)) * (2.65 + scale * 1.45);
            world.style.filter = soft > .02 ? 'blur(' + soft + 'px)' : '';
            const aperture = Math.max(.05, 69 * (1 - close));
            veil.style.background = 'radial-gradient(ellipse 74% ' + aperture + '% at 50% ' + (44 + close * 8) + '%, transparent 80%, rgba(7,10,19,.88) 96%, #020309 103%)';
            veil.style.opacity = Math.min(1, close * 4 + soft * .09);
        });
        veil.remove();
        world.style.translate = world.style.filter = '';
    }
    async function entrance(f) {
        const p = f.player;
        p.el.hidden = false;
        p.el.classList.add('is-flying');
        fly(p, 0);
        await playMotion(flight);
        if (R?.film !== f) return;
        p.el.classList.remove('is-flying');
        paint(p);
        let impact;
        if (!fxOff()) {
            impact = impactView(f);
            const burst = doc.createElement('div');
            burst.className = 'li-impact';
            burst.style.left = p.x + 'px'; burst.style.top = (p.y - 12) + 'px';
            f.world.appendChild(burst);
            animate(f, 320, t => {
                burst.style.transform = 'scale(' + (.54 + .63 * (1 - (1 - t) ** 3)) + ')';
                burst.style.opacity = Math.min(1, (1 - t) * 1.55);
            }).then(() => burst.remove());
        }
        await Promise.all([impact, playMotion(rise), turnInChair(f)]);
        if (R?.film === f) { p.dir = 2; paint(p); }
    }
    const motionWidth = 423 / 1.2;
    function motionViewBox(p, cx) {
        const h = motionWidth * p.h / p.w;
        return [cx - motionWidth / 2, (p.ember.ready.geo?.ground || 370) - h, motionWidth, h].join(' ');
    }
    async function playMotion(raw, onPose) {
        const f = R?.film;
        if (!f || !raw) return;
        const p = f.player, b = p.ember, ready = b?.ready;
        if (fxOff()) { p.el.hidden = false; onPose?.(1); return; }
        let MP;
        if (ready?.c) {
            MP = await motionPlayer().catch(() => null);
            if (MP && !_exprsSet) {
                const rt = await win.LobbyEmber.runtime();
                if (rt?.expressions) MP.setExprs(rt.expressions());
                _exprsSet = true;
            }
        }
        if (R?.film !== f) return;
        if (!MP) {
            p.el.hidden = false;
            if (onPose) await animate(f, raw.len * 1000, onPose);
            if (raw === flight) await animate(f, 890, t => fly(p, t));
            if (raw === rise) await animate(f, 1950, t => {
                const weight = Math.min(1, t / .16, (1 - t) / .58);
                p.dir = t < .12 ? 0 : 2;
                paint(p, t > .42 && t < .7 ? 2 : 1, 0, t < .12 ? 0 : 48 * weight, 1 - .28 * weight);
            });
            return;
        }
        const m = MP.prep(structuredClone(raw));
        const track = raw.tracks[0], keys = track.keys;
        const turn = keys.findLast(k => k.face)?.face;
        const mirror = track.face !== 'front' && (turn ? f.alice?.x < p.x : p.dir === 2);
        const move = keys.findLast(k => k.move?.x != null)?.move.x || 0;
        const viewBox = motionViewBox(p, 194);
        const box = doc.createElement('div');
        box.className = 'li-motion';
        box.style.cssText = 'position:absolute;inset:0;pointer-events:none';
        box.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" style="display:block;width:100%;height:100%;overflow:visible"></svg>';
        const sv = box.firstChild;
        p.el.appendChild(box); p.sprite.hidden = true; p.el.hidden = false;
        const len = MP.lengthOf(m) || m.len;
        try {
            await animate(f, len * 1000, u => {
                const t = u * len;
                MP.render(sv, m, [ready.c], Math.max(0, Math.min(t, len - .001)));
                sv.setAttribute('viewBox', viewBox);
                box.style.transform = mirror ? 'scaleX(-1)' : '';
                if (raw === flight) { fly(p, u); return; }
                const lean = raw === rise ? Math.max(0, Math.min(1, (t - .23) / .18, (1.23 - t) / .54)) : 0;
                paint(p, 1, 0, 24 * lean);
                if (lean) p.el.style.transform += ' translateX(' + (-p.w * .34 * lean) + 'px)';
                onPose?.(u, sv);
            });
            if (R?.film !== f) return;
            p.x += move * (p.w / motionWidth) * (mirror ? -1 : 1);
            const face = turn || track.face;
            p.dir = BOARD_FACE[mirror ? (face === 'left' ? 'right' : 'left') : face];
        } finally {
            box.remove(); p.sprite.hidden = false; paint(p);
        }
    }
    // 拆件角色以腳底為原點。手勢回傳實際手心位置，供手環和響指跟隨。
    function gesture(a, pose) {
        const rig = a.rig;
        if (!rig) {
            paint(a, 1, 0, (pose.head || 0) * .45);
            return { x: a.x + (a.dir === 1 ? -1 : 1) * a.h * .1, y: a.y - a.h * .19 };
        }
        if (!rig.el.parentNode) { a.el.appendChild(rig.el); a.sprite.hidden = true; }
        const hand = rig.draw(a.dir, a.h, pose);
        return { x: a.x + hand.x, y: a.y + hand.y };
    }
    const phaseAt = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));
    const wave = t => Math.sin(Math.PI * t);
    const mix = (a, b, u) => a + (b - a) * u;
    function prop(f, cls) {
        const el = doc.createElement('div');
        el.className = 'li-fx li-' + cls;
        f.world.appendChild(el);
        return el;
    }
    function put(el, x, y, scale = 1, rot = 0) {
        el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%) rotate(' + rot + 'deg) scale(' + scale + ')';
    }
    // 三階方塊以正交投影畫三個獨立轉層。從底層往上疊，轉到一半會露出黑色內面。
    function drawCube(cv, spin = 0, top = 0, bottom = 0, pitch = .45) {
        const g = cv.getContext('2d'), size = cv.width, unit = size / 5.4;
        const up = Math.cos(pitch), depth = Math.sin(pitch);
        g.resetTransform();
        g.clearRect(0, 0, size, size);
        // 每面以一格為單位，中心嵌笑貓章，外圈是發光方鍵與電路刻線。
        function tile(x, y, row, face) {
            const logo = row === 1 && x === 1;
            const code = (row * 3 + x + face * 2) % 5;
            const lime = code === 0 || code === 3;
            const dark = logo || code === 1;
            const c = lime ? '#baff24' : '#1effac';
            g.save();
            g.translate(x, y);
            const fill = g.createLinearGradient(.2, .07, .68, .94);
            fill.addColorStop(0, dark ? '#164345' : lime ? '#ebff8c' : '#9dffcd');
            fill.addColorStop(.26, dark ? '#10212f' : c);
            fill.addColorStop(1, dark ? '#050a15' : lime ? '#40b525' : '#008878');
            g.beginPath(); g.roundRect(.078, .078, .844, .844, .135);
            g.fillStyle = fill; g.fill();
            g.strokeStyle = logo ? '#d4ff82' : c; g.lineWidth = .042; g.stroke();
            if (logo) {
                g.fillStyle = '#b5ff22';
                g.fill(new Path2D('M.16 .18 L.4 .34 L.28 .37 Z M.84 .18 L.6 .34 L.72 .37 Z M.17 .42 Q.35 .4 .435 .535 Q.24 .56 .17 .42 M.83 .42 Q.65 .4 .565 .535 Q.76 .56 .83 .42'));
                g.fillStyle = '#e1ffa9';
                g.fill(new Path2D('M.16 .575 Q.5 .781 .84 .575 Q.52 1.04 .16 .575'));
            } else {
                g.strokeStyle = dark ? c : '#09373396'; g.lineWidth = .041;
                g.beginPath(); g.moveTo(.2, .7); g.lineTo(.2, .49); g.lineTo(.48, .21); g.lineTo(.68, .21); g.stroke();
                g.fillStyle = dark ? c : '#efffeb'; g.fillRect(.6, .6, .16, .16);
            }
            g.restore();
        }
        for (let row = 2; row >= 0; row--) {
            const a = .55 + spin + [top, 0, bottom][row], c = Math.cos(a), s = Math.sin(a);
            const corners = [[-1.5, 1.5], [1.5, 1.5], [1.5, -1.5], [-1.5, -1.5]].map(([x, z]) =>
                [x * c - z * s, (row - 1.5) * up + (x * s + z * c) * depth]);
            function plane(i, dx, dy, vx, vy, h) {
                const [x, y] = corners[i];
                g.setTransform(unit * dx, unit * dy, unit * vx, unit * vy, size / 2 + unit * x, size / 2 + unit * y);
                g.beginPath(); g.roundRect(0, 0, 3, h, .105);
                g.fillStyle = '#08101b'; g.fill();
                g.lineWidth = .065; g.strokeStyle = '#020812'; g.stroke();
            }
            for (let i = 0; i < 4; i++) {
                const [x, y] = corners[i], [x1, y1] = corners[(i + 1) % 4];
                if (x1 - x < .01) continue;
                plane(i, (x1 - x) / 3, (y1 - y) / 3, 0, up, 1);
                for (let j = 0; j < 3; j++) tile(j, 0, row, i);
                if (y1 < y) { g.fillStyle = 'rgba(5,13,43,.32)'; g.fillRect(0, 0, 3, 1); }
            }
            plane(3, c, s * depth, -s, c * depth, 3);
            if (!row) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) tile(j, i, i, 4);
        }
    }
    function makeCube(n) {
        const cv = doc.createElement('canvas');
        cv.className = 'li-cube';
        cv.width = cv.height = 192;
        cv.style.width = cv.style.height = n.h * .35 + 'px';
        drawCube(cv);
        return cv;
    }
    function holdCube(n, lift = 0, roll = 0) {
        const seated = n.el.classList.contains('is-seated');
        const side = n.dir === 2 ? 1 : -1;
        const offset = seated && n.dir ? .36 : n.dir === 0 || n.dir === 3 ? .32 : .235;
        put(n.cube, n.h * offset * side, -n.h * (seated ? .24 : .26) - lift, 1, roll);
    }
    const smooth = (t, from, to) => {
        const u = phaseAt(t, from, to);
        return u * u * (3 - 2 * u);
    };
    async function twistCube(f, n) {
        if (!n.cube) return;
        const quarter = Math.PI / 2;
        await animate(f, 2330, t => {
            f.detail = smooth(t, 0, .29) - smooth(t, .73, 1);
            frameCamera(f);
            const top = smooth(t, .245, .405), base = smooth(t, .49, .67);
            const flick = wave(top) - wave(base);
            holdCube(n, 3 * Math.abs(flick), -8 * flick);
            drawCube(n.cube, .22 * flick, quarter * top, -quarter * base, .45 + .15 * wave(t));
        });
    }
    // 繞過主角時從一隻手拋到另一隻手，兩端跟著實際手心，空中沿拋物線翻轉。
    async function tossCube(f, n) {
        if (!n.cube) return;
        const end = n.dir === 1 ? -1 : 1;
        await animate(f, 1240, t => {
            const u = phaseAt(t, .19, .81), arc = 4 * u * (1 - u);
            const side = u < .5 ? -end : end;
            n.dir = side < 0 ? 1 : 2;
            const raise = smooth(t, .05, .19) - smooth(t, .81, .96);
            const reach = 28 * raise, lift = 16 * raise - 6 * wave(phaseAt(t, .82, 1));
            const hand = gesture(n, { reach, lift, head: -13 * arc });
            const x = (Math.abs(hand.x - n.x) + 11) * (2 * u - 1) * end;
            const y = hand.y - n.y - 10 - n.h * 1.24 * arc;
            drawCube(n.cube, Math.PI * 2 * u, Math.PI / 2, -Math.PI / 2, .45 + .35 * arc);
            put(n.cube, x, y, 1, 360 * u * end);
        });
        if (R?.film === f) paint(n);
    }
    // 左側軟墊的落點跟著房間擺設，方塊落下後留在佈景裡。
    function cushion() {
        const bed = LS()._b.CFG.layout.find(o => o.file?.includes('404_obj_bed_'));
        return { x: bed.x + bed.w * bed.s * .73, y: bed.y + bed.h * bed.s * .42 };
    }
    function leaveCube(f) {
        const end = cushion(), cv = makeCube(f.cheshire);
        f.world.appendChild(cv);
        drawCube(cv, 0, Math.PI / 2, -Math.PI / 2);
        put(cv, end.x, end.y, .84, -12);
    }
    async function throwCube(f, n) {
        const cv = n.cube;
        if (!cv) return;
        n.cube = null;
        n.dir = 1;
        paint(n);
        f.world.appendChild(cv);
        const end = cushion();
        const release = gesture(n, { reach: 14, lift: 43 });
        await animate(f, 1590, t => {
            const u = phaseAt(t, .18, .73), bounce = phaseAt(t, .73, .92);
            const arm = smooth(t, .04, .18) - smooth(t, .18, .4);
            const hand = gesture(n, { reach: 14 * arm, lift: 43 * arm, head: -10 * arm });
            const x = u ? mix(release.x - 11, end.x + 38, u) - 38 * bounce : hand.x - 11;
            const y = u ? mix(release.y - 10, end.y, u) - 810 * u * (1 - u) - 61 * bounce * (1 - bounce) : hand.y - 10;
            drawCube(cv, -2 * Math.PI * u, Math.PI / 2, -Math.PI / 2, .45 + .25 * wave(u));
            put(cv, x, y, 1 - .16 * bounce, -330 * u - 42 * bounce);
            f.pan = { x: mix(n.x, end.x, .56), weight: smooth(t, .1, .72) };
            frameCamera(f);
        });
        if (R?.film === f) paint(n);
    }
    function cuff(f, x, y, scale, rot) {
        if (!f.cuff) f.cuff = prop(f, 'cuff');
        put(f.cuff, x, y, scale, rot);
    }
    async function craft(f) {
        const n = f.cheshire;
        await throwCube(f, n);
        if (R?.film !== f) return;
        f.pan = null;
        f.close = true;
        camTo('back');
        const arc = prop(f, 'weave');
        await animate(f, 2300, t => {
            const reach = phaseAt(t, 0, .34), wind = wave(phaseAt(t, .25, .85));
            const hand = gesture(n, { reach: 28 * reach + 6 * wind * Math.sin(t * 32),
                lift: 14 * reach + 8 * wind * Math.cos(t * 32), head: 9 * reach });
            const x = hand.x - 4, y = hand.y - 16;
            put(arc, x, y, wind, 620 * t);
            cuff(f, x, y, phaseAt(t, .46, .85), 180 * phaseAt(t, .46, .85) - 195);
        });
        arc.remove();
    }
    // 玩家手的座標從這一幀的 SVG 取，包含造型、左右鏡像和伸手的幅度。
    function playerHand(f, svg, side) {
        const p = f.player, hand = svg?.querySelector('[data-mochi="fist-' + side + '"]');
        if (!hand) return { x: p.x + (p.dir === 3 ? .31 : p.dir === 1 ? -.16 : .16) * p.w, y: p.y - p.h * .19 };
        const r = hand.getBoundingClientRect(), b = p.el.getBoundingClientRect();
        return { x: p.x + (r.left + r.width / 2 - b.left - b.width / 2) * p.w / b.width,
            y: p.y + (r.top + r.height / 2 - b.bottom) * p.h / b.height };
    }
    async function wristAction(f, act) {
        const take = act === 'receive', scan = act === 'scan', n = f.cheshire, p = f.player;
        const light = prop(f, scan ? 'scan' : 'pulse');
        const motion = scan ? scanAtCounter : MOTIONS[take ? '序章_接手環' : '序章_出示手環'];
        await playMotion(motion, (u, svg) => {
            const wrist = playerHand(f, svg, 'right');
            let x = wrist.x + (p.dir === 1 ? 1 : -1) * 4, y = wrist.y - 5, size = .78, rot = p.dir === 1 ? -36 : 36;
            if (take) {
                const offer = phaseAt(u, 0, .18), pull = phaseAt(u, .26, .51);
                const hand = gesture(n, { reach: (28 + 8 * offer) * (1 - pull), lift: (14 + 5 * offer) * (1 - pull), head: 9 * (1 - pull) });
                const palm = playerHand(f, svg, 'left'), grip = phaseAt(u, .15, .23), buckle = phaseAt(u, .36, .59);
                x = mix(mix(hand.x - 4, palm.x, grip), x, buckle);
                y = mix(mix(hand.y - 16, palm.y - 9, grip), y, buckle);
                rot = mix(-15, rot, buckle); size = mix(1, .68, buckle);
                x += 8 * phaseAt(u, .84, 1);
            }
            cuff(f, x, y, size, rot);
            const v = phaseAt(u, take ? .59 : .3, take ? .86 : .73);
            put(light, x, scan ? y - 20 + 40 * v : y, scan ? 1 : .5 + v);
            light.style.opacity = wave(v);
            if (!take) f.cuff.style.opacity = phaseAt(u, 0, .15) * (1 - phaseAt(u, .83, 1));
        });
        light.remove();
        if (R?.film !== f) return;
        if (take) { paint(n); showBand(); }
        else if (f.cuff) { f.cuff.remove(); f.cuff = null; }
    }
    async function perform(f, a, act) {
        if (act === 'twist') return twistCube(f, a);
        if (act === 'craft') return craft(f);
        if (act === 'receive' || act === 'check' || act === 'scan') return wristAction(f, act);
        if (act === 'clear') {
            camTo('floor');
            if (!fxOff()) await sleep(800);
            if (R?.film !== f) return;
            const at = f.focus, ring = prop(f, 'ripple');
            await animate(f, 950, t => {
                put(ring, at.x, at.y, .15 + 1.3 * t);
                ring.style.opacity = wave(t);
            });
            ring.remove();
            if (R?.film === f) { camTo('back'); if (!fxOff()) await sleep(900); }
            return;
        }
        if (act === 'glare') {
            const flash = prop(f, 'glare');
            f.root.appendChild(flash);
            await animate(f, 1150, t => { flash.style.opacity = .94 * (1 - t) ** 2; });
            flash.remove();
            return;
        }
        if (act === 'type') { a.dir = 3; paint(a); f.player.dir = 2; paint(f.player); }
        if (act === 'send') { f.close = false; camTo('back'); }
        const flash = act === 'snap' || act === 'send' ? prop(f, 'spark') : null;
        const seam = act === 'seam' || act === 'fold' ? prop(f, 'seam') : null;
        const ms = { snap: 720, notice: 720, type: 920, recoil: 470, static: 900, laugh: 3800,
            seam: 2510, wave: 860, send: 1060, look: 800, nod: 860, point: 1300, fold: 2550 }[act];
        await animate(f, ms, t => {
            const w = wave(t);
            if (flash) {
                const u = wave(phaseAt(t, 0, .85)), v = phaseAt(t, .38, .73);
                const hand = gesture(a, { reach: 31 * u, lift: 36 * u, head: -6 * u });
                put(flash, hand.x, hand.y - 15, wave(v), v * 40);
            } else if (act === 'notice' || act === 'recoil') {
                paint(a, 1, 9 * w, (act === 'notice' ? 8 : -7) * w, 1 + w * .045);
            } else if (act === 'type') {
                const tap = Math.sin(11 * Math.PI * t);
                gesture(a, { lift: 15 + 6 * tap, head: 4 * tap, fold: .48 });
                a.el.style.translate = '0 ' + (2 * tap) + 'px';
            } else if (act === 'static') {
                a.el.style.filter = 'drop-shadow(' + (Math.sin(t * 80) * 5) + 'px 0 3px #5bff3c)';
            } else if (act === 'laugh') {
                const u = phaseAt(t, 3000 / ms, 1);
                if (u) paint(a, 1, 8 * Math.abs(Math.sin(u * 3 * Math.PI)), 8 * wave(u));
            } else if (act === 'wave') {
                const arm = Math.min(1, t * 4, (1 - t) * 4);
                gesture(a, { reach: 47 * arm, lift: (42 + 12 * Math.sin(t * 14)) * arm, head: 8 * w });
            } else if (act === 'point') gesture(a, { reach: 43 * w, lift: 37 * w, head: -7 * w });
            else if (act === 'look' || act === 'nod') gesture(a, { head: 10 * w, blink: t > .38 && t < .53 });
            if (seam) {
                const end = act === 'fold';
                if (end) gesture(a, { fold: .79 * phaseAt(t, .04, .34), lift: 4 * phaseAt(t, 0, .23), head: 3 * w });
                put(seam, a.x + (end ? 48 : 14), a.y - a.h - (end ? 38 : 45), 1, end ? 16 : -12);
                seam.style.opacity = w;
            }
        });
        flash?.remove(); seam?.remove();
        a.el.style.translate = ''; a.el.style.filter = '';
        if (act !== 'fold') paint(a);
    }
    async function boardOp(op) {
        const f = R?.film;
        if (!f) return;
        if (op.d && !fxOff()) { await sleep(op.d * 1000); if (R?.film !== f) return; }
        if (op.cam) {
            if (camTo(op.cam === '愛麗絲' ? 'alice' : op.cam === '世界門' ? 'gate' : 'back') && !fxOff()) await sleep(900);
            return;
        }
        if (op.a === '大肥貓') {
            if (op.in && catIn() && !fxOff()) await sleep(1450);
            if (op.grin) R.cat?.laugh();
            if (op.out) {
                await catOut();
                if (R?.film !== f) return;
                f.duo = false;
                camTo('back');
                if (!fxOff()) await sleep(900);
            }
            return;
        }
        const a = boardActor(op.a);
        if (!a) return;
        if (op.peek) await animate(f, 960, t => paint(a, 1, 0, -11 * Math.sin(Math.PI * t)));
        if (op.approach) {
            await Promise.all([approach(f), animate(f, 1050, t => {
                f.framing = t * t * (3 - 2 * t);
                frameCamera(f);
            })]);
            if (R?.film !== f) return;
        }
        if (op.face) {
            const other = boardActor(op.face);
            a.dir = BOARD_FACE[op.face] ?? (other ? direction(other.x - a.x, other.y - a.y) : a.dir);
            paint(a);
        }
        if (op.walk) await walk(f, a, Array.isArray(op.walk[0]) ? op.walk : [op.walk], op.speed, op.approach && f.player);
        if (R?.film !== f) return;
        if (op.approach) await tossCube(f, a);
        if (op.act) await perform(f, a, op.act);
        if (op.motion) await playMotion(MOTIONS[op.motion]);
    }
    function cue(it) {
        const r = R;
        if (r.opening) { r.action = r.opening; r.opening = null; return true; }
        r.action = null;
        if (it.b) {
            r.action = Promise.all(it.b.stage.map(boardOp));
            return !it.b.pic;
        }
        if (r.mode !== 'ai') return false;
        const hit = MOTION_AT.find(([k]) => (it.nar ?? it.say ?? '').includes(k));
        if (!hit) return false;
        const target = r.stage === 'P1' ? '柴郡' : '愛麗絲';
        r.action = boardOp({ a: '主角', face: target, motion: hit[1] });
        return true;
    }

    async function showLine(it) {
        const V = VT();
        const kind = speakerOf(it);
        R.line = it;
        const r = R, moving = cue(it);
        const acted = r.action;
        if (acted) acted.catch(e => console.warn('[序章] 演出動作未完成', e));
        if (kind === 'sub') {   // 柴郡只剩聲音：放在畫面下方像字幕
            hideBox();
            const s = R.layer.querySelector('.li-sub');
            s.querySelector('b').textContent = it.who; s.querySelector('span').textContent = it.say;
            s.hidden = false; R.layer.classList.add('li-last');
            requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('show')));
            R.typing = false; R.subOn = true;
            return;
        }
        if (R.subOn) { const s = R.layer.querySelector('.li-sub'); s.classList.remove('show'); s.hidden = true; R.layer.classList.remove('li-last'); R.subOn = false; }
        if (!V || !V.playSequence) { step(); return; }
        if (kind === 'cat' && !R.cat) {   // 大肥貓第一次出來：先撕開、臉浮出來（約 1.3 秒），才開口；這段點擊不算
            if (catIn() && !fxOff()) { R.busy = true; showBox(); V.playSequence('[Char|' + it.who + '|smirk| ]'); await sleep(1300); if (!R) return; R.busy = false; }
        }
        const pic = !moving && ['cheshire', 'alice', 'ying'].includes(kind) ? kind : null;
        showBox(pic);
        if (R.phase === 'call') {
            const p = R.film.player.el.getBoundingClientRect(), b = R.left.getBoundingClientRect();
            R.left.classList.toggle('li-call-high', !fxOff() && p.bottom > b.top + b.height * .69);
        }
        const nx = doc.getElementById('iris-next'); if (nx) nx.style.display = 'none';
        if (kind === 'cat') R.cat?.talk(true);   // 字在打時嘴一開一合
        R.typing = true; R.cur = it.nar != null ? it.nar : it.say;
        const seq = it.nar != null ? '[Nar|' + it.nar + ']' : '[Char|' + it.who + '|smirk|' + it.say + ']';
        V.playSequence(seq, async () => {
            if (R !== r || r.line !== it) return;
            R.typing = false;
            if (kind === 'cat' && R.cat) {
                R.cat.talk(false);
                if (/喵嗚|可惜喵/.test(it.say)) R.cat.laugh();
            }
            if (acted) await acted.catch(() => {});
            if (R !== r || r.line !== it || r.busy) return;
            // 下一件是「等主角回一句」：這句打完就把回話的地方放進對話框，不用再點一下
            if (R.queue[0] && R.queue[0].tag === 'ASK') { R.queue.shift(); const r = R; askNow().then(() => { if (R === r) step(); }); return; }
            const n = doc.getElementById('iris-next'); if (n) { n.textContent = '▼'; n.style.display = 'block'; }
        });
    }
    async function onTap(e) {
        if (!R) return;
        e.stopPropagation();
        if (R.busy || !R.line) return;
        if (R.subOn) { step(); return; }
        // 還在打字：先整句顯示（字已經打滿就算打完，免得剛好打完那一下的點擊被吃掉）
        if (R.typing && (doc.getElementById('iris-text') || {}).textContent !== R.cur) { doc.getElementById('iris-dialogue-box')?.click(); return; }
        const r = R;
        if (r.action) {
            r.busy = true;
            await r.action.catch(() => {});
            if (R !== r) return;
            r.busy = false;
        }
        step();
    }

    async function doTag(tag, arg) {
        if (!R) return;
        if (tag === 'SPEAKER') { R.speaker = arg; return; }
        if (tag === 'SHOW_BAND' || tag === 'PROMPT_BAND') {
            const f = R.film;
            if (f?.cheshire && R.left.classList.contains('li-noband')) {
                hideBox();
                if (!f.cuff) await craft(f);
                if (R?.film !== f || tag === 'SHOW_BAND') return;
                await wristAction(f, 'receive');
                if (R?.film !== f) return;
            }
            if (tag === 'PROMPT_BAND') { showBand(); glow('band'); }
            return;
        }
        if (tag === 'CAT_IN' && !R.cat && R.film?.scene === 'hall') {
            hideBox();
            await Promise.all(catEntrance.stage.map(boardOp));
            return;
        }
        if (tag === 'CAT_OUT') { hideBox(); await boardOp({ a: '大肥貓', out: true }); return; }
        if (tag === 'CAM') {   // 鏡頭滑過去那一下不算一句：先收起 ▼，滑到了才接下一句
            if (R.phase === 'call') hideBox();
            if (R.stage === 'P3' && arg === 'back') {
                await boardOp({ a: '主角', face: '愛麗絲' });
                await boardOp({ a: '愛麗絲', face: '主角' });
            }
            if (R.cat) await boardOp({ a: '主角', face: arg === 'alice' ? 'back' : 'right' });
            const nx = doc.getElementById('iris-next'); if (nx) nx.style.display = 'none';
            if (camTo(arg === 'alice' ? 'alice' : 'back') && !fxOff()) await sleep(900);
            return;
        }
        if (tag === 'HIGHLIGHT') return;   // 序章裡世界門不亮（舊回覆或模型自己寫了也不理）
        if (tag === 'TO_HALL') { await toHall(); return; }
        if (tag === 'PAUSE') { hideBox(); await sleep(fxOff() ? 0 : (parseInt(arg, 10) || 1000)); return; }
        if (tag === 'STAGE_DONE') { R.stageDone = arg; return; }
        if (tag === 'ASK') { await askNow(); return; }
    }
    // P1 等主角回一句：手環還沒給，回話的地方放在對話框裡（只有這一拍）。寫死版兩顆選項、模型版打字；回的話記在 R.said
    async function askNow() {
        if (!R || R.inHall) return;
        const r = R;
        r.busy = true; r.phase = 'ask';
        const nx = doc.getElementById('iris-next'); if (nx) nx.style.display = 'none';
        const said = await askReply();
        if (R !== r) return;
        r.said = said; r.busy = false;
    }
    function askReply() {
        return new Promise(res => {
            const r = R; if (!r) return;
            const ai = r.mode === 'ai';
            const el = doc.createElement('div');
            el.className = 'li-ask' + (ai ? ' li-ask-type' : '');
            el.innerHTML = ai
                ? '<input class="li-ask-in" type="text" maxlength="120" enterkeyhint="send" autocomplete="off" spellcheck="false" placeholder="回他一句……" aria-label="回柴郡一句"><button type="button" class="li-ask-go">送出</button>'
                : P1_CHOICES.map((t, i) => '<button type="button" class="li-ask-c" data-i="' + i + '">' + t + '</button>').join('');
            r.layer.appendChild(el);
            // 回覆列留在點擊層上方。先排好寬度，再讓文字區為實際行數留白。
            const tx = doc.getElementById('iris-text');
            tx.classList.add('li-answering');
            const place = () => {
                const L = r.layer.getBoundingClientRect(), q = tx.getBoundingClientRect();
                el.style.left = (q.left - L.left + 16) + 'px'; el.style.width = Math.max(140, q.width - 32) + 'px'; el.style.top = (q.bottom - L.top - 12) + 'px';
                tx.style.setProperty('--li-reply-h', Math.ceil(el.getBoundingClientRect().height) + 'px');
            };
            const resize = new ResizeObserver(place);
            resize.observe(r.layer); resize.observe(tx); resize.observe(el);
            place();
            const off = () => {
                resize.disconnect();
                tx.classList.remove('li-answering');
                tx.style.removeProperty('--li-reply-h');
            };
            r.offs.push(off);
            const end = (t) => { off(); r.offs = r.offs.filter(f => f !== off); el.remove(); res(t); };
            if (ai) {
                const inp = el.querySelector('input');
                const go = () => { const t = inp.value.trim(); if (!t) { inp.focus({ preventScroll: true }); return; } end(t); };
                el.querySelector('.li-ask-go').addEventListener('click', (e) => { e.stopPropagation(); go(); });
                inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } });
                if (matchMedia('(pointer: fine)').matches) setTimeout(() => { if (el.isConnected) inp.focus({ preventScroll: true }); }, 60);
            } else {
                el.querySelectorAll('.li-ask-c').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); end(P1_CHOICES[+b.dataset.i]); }));
            }
            requestAnimationFrame(() => el.classList.add('show'));
        });
    }
    // 雜訊轉場進純白大廳（404 的退場那套），落地後留 1.5 秒什麼都不講
    async function toHall() {
        if (!R || R.inHall) return;
        const r = R;
        R.inHall = true;
        unglow(); hideBox(); win.LobbyWrist?.close?.();
        await sleep(450); if (R !== r) return;
        const V = VT();
        // 在底座與大門之間落地，給對話框上方留出整個人與貓的高度。
        const spawn = { x: 730, y: 698 };
        if (V && V.get404State && V.get404State().active) V.restoreLobby('hall', spawn);
        else if (scene() !== 'hall') LS()?._b?.goScene?.('hall', spawn);
        if (!await waitStage('hall', 4000) || R !== r) return;
        beginFilm();
        // restoreLobby 會叫一段書咖旁白進對話框：先停掉（框是收著的），落地留白
        V?.playSequence?.('[Nar| ]');
        hideBox();
        await sleep(fxOff() ? 300 : 1500);
    }

    // ── 模型那條 ──
    function persona() { try { const P = win.OS_PERSONA || window.OS_PERSONA; const p = P && P.getCurrent && P.getCurrent(); return p && p.name ? p : null; } catch (e) { return null; } }
    function system(stage, reply) {
        const p = persona(), WV = win.VoidWorldview || window.VoidWorldview;
        const wv = WV && WV.getWorldview ? WV.getWorldview('medium') : '';
        return [
            '你在演奧瑞亞新玩家第一次進城的序章。序章分三段，玩家每做完一件事才進下一段；這一通只演下面場記卡這一段，寫到這一段該停的地方就停，不要寫到下一段。',
            '主角是玩家本人' + (p ? '（名字：' + p.name + (p.desc ? '；' + String(p.desc).slice(0, 400) : '') + '）' : '') + '。主角不是奧瑞亞人，第一次在視差睜眼就是被柴郡放線釣上來、人在 404 號房；沒頸環、系統查不到。',
            '【格式】只輸出劇本行，一行一件事：',
            '- 旁白：[Nar|旁白]',
            '- 角色台詞：[Char|角色名|表情|「台詞」]，表情從 Neutral/Happy/Sad/Angry/Surprised/Think 擇一',
            '- 要畫面配合時，單獨一行寫場記卡列的 [INTRO:…] 標籤；標籤不會顯示，程式照標籤做事。',
            '不替主角說話、不替主角做動作或做決定，主角要說什麼由玩家自己打字。旁白和對白都要寫，寫成視覺小說裡的一段場景。',
            reply ? '這一通是回應主角剛說的話：照場記卡的目標往下推，篇幅短一點。' : '',
            wv ? '【世界觀】\n' + wv : '',
            '【場記卡】\n' + CARDS[stage],
        ].filter(Boolean).join('\n');
    }
    // 模型的回覆 → items：照出現順序拆 [INTRO:*]、[Nar|]、[Char|]；整行都不是這幾種的當旁白
    //   旁白整句包在括號裡才拆掉括號（句子中間的括號留著）
    function parse(raw) {
        const s = String(raw || '').replace(/<\/?content>/gi, '').replace(/```[a-z]*\n?/gi, '');
        const out = [];
        s.split(/\r?\n/).forEach(line => {
            const re = /\[(INTRO:([A-Z_]+)(?:\|([^\]]*))?|Nar\|([^\]]*)|Char\|([^\]]*))\]/g;
            let m, hit = false;
            while ((m = re.exec(line))) {
                hit = true;
                if (m[2] === 'NAR') { const t = (m[3] || '').trim(); if (t) out.push({ nar: t }); }   // 模型偶爾把旁白寫成標籤
                else if (m[2]) out.push(T_(m[2], (m[3] || '').trim()));
                else if (m[4] != null) { const t = m[4].trim().replace(/^[（(]([^（()）]*)[)）]$/, '$1').trim(); if (t) out.push({ nar: t }); }
                else if (m[5] != null) {
                    const ps = m[5].split('|'), who = (ps[0] || '').trim(), say = (ps.length > 2 ? ps.slice(2).join('|') : (ps[1] || '')).trim().replace(/^「|」$/g, '');
                    if (who && say) out.push(L_(who, say));
                }
            }
            if (!hit) { const t = line.trim(); if (t && !/^</.test(t)) out.push({ nar: t }); }
        });
        return out;
    }
    // 生成台詞用場記決定先後，共用固定劇本的整拍走位。同一拍只綁一句。
    const catEntrance = SCRIPT.P2.find(it => it.b?.stage.some(op => op.in)).b;
    function bindCues(items, beat) {
        const line = it => !it.tag && !it.b;
        const bind = (part, act, match, list = items) => {
            const it = list.find(x => line(x) && match.test(x.nar || x.say));
            if (it) it.b = SCRIPT[part].find(x => x.b?.stage.some(op => op.act === act)).b;
            return it;
        };
        if (beat === 'P1a') bind('P1a', 'twist', /魔術方塊|魔方|咔噠/);
        if (beat === 'P1q' || items.some(it => it.tag === 'SHOW_BAND')) {
            const show = items.findIndex(it => it.tag === 'SHOW_BAND');
            const make = items.findIndex(it => line(it) && /手環|數據鏈/.test(it.nar));
            if (make >= 0 && (show < 0 || make < show)) bind('P1q', 'craft', /手環|數據鏈/, [items[make]]);
            if (show >= 0 || make >= 0) bind('P1q', 'receive', /拿著|給你|戴上|遞給|接好|收好/, items.slice(Math.max(show, make) + 1));
        } else if (beat === 'P1b') {
            bind('P1b', 'check', /手環|扣合/);
            bind('P1b', 'send', /響指|塌陷/);
        } else if (beat === 'P2') {
            bind('P2', 'glare', /刺眼的白光|白光刺眼/);
            bind('P2', 'check', /手環裡|回\s*404\s*的後門/);
        } else if (beat === 'P3') {
            bind('P3', 'look', /櫃檯前|站定/);
            bind('P3', 'clear', /漣漪|雜訊已|波動已/);
            bind('P3', 'scan', /手環|校驗|城市\s*ID/);
            const gate = bind('P3', 'point', /世界門/);
            if (gate) items.splice(items.indexOf(gate) + 1, 0, T_('CAM', 'back'));
            bind('P3', 'fold', /接縫/);
        }
    }
    async function aiItems(stage, beat, said) {
        const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
        R.hist.push({ role: 'user', content: said != null ? (beat && EVENT[beat] ? EVENT[beat] + '\n' : '') + '主角說：「' + said + '」' : EVENT[beat] });
        lock(true); showWaiting();
        try {
            const raw = await SP.ask([{ role: 'system', content: system(stage, said != null) }].concat(R.hist), { task: 'intro', label: 'intro_' + stage });
            if (!R) return [];
            const items = parse(raw);
            if (!items.some(x => x.say || x.nar)) throw new Error('回覆裡沒有能演的句子');
            if (beat === 'P1a') {
                // 離座與下一句同時演。未寫標記時放在最後一句質問。
                const mark = items.findIndex(it => it.tag === 'APPROACH');
                if (mark >= 0) items.splice(mark, 1);
                const line = (mark >= 0 && items.slice(mark).find(it => !it.tag)) || items.findLast(it => it.who === '柴郡') || items.findLast(it => !it.tag);
                line.b = B_({ s: [{ a: '柴郡', approach: true }], pic: false });
            }
            bindCues(items, beat);
            R.hist.push({ role: 'assistant', content: String(raw || '').trim() });
            return items;
        } catch (e) {
            console.warn('[序章] 模型沒接上，改演寫死版', e);
            if (!R) return [];
            R.mode = 'script'; save();
            return said != null && !beat ? [] : boardBeat(beat);   // 手環頻道回話那通（沒有 beat）失敗就不演；P1 回質問那通失敗接寫死版
        }
    }
    const beatItems = (stage, beat) => R.mode === 'ai' ? aiItems(stage, beat) : Promise.resolve(boardBeat(beat));

    // ── 停下來等玩家：拆掉點擊層、收對話框、該亮的亮；看玩家到了沒（250ms 一次） ──
    //   P1：只等手環點開再收起；P2：交回走路，等主角走到世界門或櫃檯。
    function waitFor(stage) {
        return new Promise(res => {
            if (!R) { res(); return; }
            R.phase = 'wait'; save();
            camFree(R);
            lock(false); hideBox();
            if (R.subOn) { const s = R.layer.querySelector('.li-sub'); s.classList.remove('show'); s.hidden = true; R.layer.classList.remove('li-last'); R.subOn = false; }
            R.waitRes = res; R.waitStage = stage;
            if (stage === 'P1') {
                R.left.classList.add('li-band-only');
                showBand(); glow('band'); R.bandOpened = false; bandTip();
            } else endFilm(R, true);
            if (stage === 'P2') { unglow(); zoneOn(); R.idleMs = 0; }   // 等玩家時什麼都不亮、不圈、不貼標籤
            R.left.classList.add('li-notravel');
            const r = R;
            const pl = () => LS()?._S?.player;
            const onWrist = e => {
                if (R !== r || stage !== 'P1' || !r.waitRes || r.talking) return;
                if (e.detail.open) { r.bandOpened = true; unglow(); tipOff(r); }
                else if (r.bandOpened) arrive('band');
            };
            r.left.addEventListener('lw-toggle', onWrist);
            const poll = stage === 'P1' ? null : setInterval(() => {
                if (R !== r) { clearInterval(poll); return; }
                if (r.busy || r.talking) return;
                if (stage === 'P2') {
                    if (!r.zone) zoneOn();
                    const p = pl();
                    if (scene() === 'hall' && p) {
                        if (atAlice()) arrive('alice');
                        else if (inZone(p.x, p.y)) arrive('gate');
                        else if ((r.idleMs = (r.idleMs || 0) + 250) >= IDLE_CALL) arrive('idle');   // 晃了一陣子（不管在哪）：愛麗絲也叫住；回話、演出那段不算時間
                    }
                }
            }, 250);
            // P2：點愛麗絲＝直接帶到櫃檯；點世界門、別的家具、機台、別的人、世界門前那塊地＝不開面板、不開聊，改成愛麗絲叫住（同一套）
            //   P1：點別的家具、人不開，手環那張標籤閃一下
            const onClick = (e) => {
                if (R !== r || r.busy || r.talking || !r.waitRes) return;
                if (stage === 'P1') {
                    if (e.target.closest('.lw-orb, .lw-x')) return;
                    e.preventDefault(); e.stopPropagation();
                    if (!r.bandOpened) nudge();
                    else if (!e.target.closest('.lw-dev')) win.LobbyWrist.close();
                    return;
                }
                const x = e.clientX, y = e.clientY, S = LS()?._S;
                const inEl = (el) => { if (!el || !el.getClientRects().length) return false; const b = el.getBoundingClientRect(); return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom; };
                const stop = () => { e.preventDefault(); e.stopPropagation(); };
                // 只算點在舞台上的（地圖、家具、人）；搖桿、手環、按鈕這些疊在舞台上面的 UI 不算，不然手機按搖桿會被換算成點到地上
                const onWorld = !!(S && S.world && S.world.contains(e.target));
                if (stage === 'P2' && scene() === 'hall') {
                    if (!onWorld) return;
                    if (inEl(aliceEl())) { stop(); arrive('alice'); return; }
                    const h = coreHs();
                    if (h && (h.el.contains(e.target) || inEl(h.litEl))) { stop(); arrive('gate'); return; }
                    if (r.zone && S && S.world) { const k = stageK(), W = S.world.getBoundingClientRect(); if (inZone((x - W.left) / k, (y - W.top) / k)) { stop(); arrive('gate'); return; } }
                    if (r.left.querySelector('.lw-wrist')?.contains(e.target)) return;
                    const hs2 = (S && S.hotspots || []).some(h => h.el.contains(e.target) || inEl(h.litEl));
                    const npc2 = (S && S.npcs || []).some(n => n.key !== 'alice' && (n.el?.contains(e.target) || n.hint?.contains(e.target) || inEl(n.el)));
                    if (hs2 || npc2) { stop(); arrive('gate'); return; }
                    // 擺著看的家具、機台（沙發、椅子、售票機…不是熱點）：點到也算；愛麗絲的櫃檯＝找她
                    const obj = [...S.world.querySelectorAll('img.lstage-obj')].reverse().find(o => inEl(o));
                    if (obj) { stop(); arrive(/counter/.test(obj.getAttribute('src') || '') ? 'alice' : 'gate'); }
                    return;
                }
            };
            const onKey = (e) => {
                if (R !== r || r.busy || r.talking || !r.waitRes || !/^[ef]$/i.test(e.key) || /INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return;
                e.preventDefault(); e.stopPropagation();
                const p = pl();
                if (stage === 'P2' && p && atAlice()) arrive('alice');
                else if (stage === 'P2') arrive('gate');   // P2 按 E／F 不管靠近什麼都不開，改成愛麗絲叫住
                else nudge();
            };
            r.left.addEventListener('click', onClick, true);
            win.addEventListener('keydown', onKey, true);
            const off = () => { clearInterval(poll); r.left.removeEventListener('lw-toggle', onWrist); r.left.removeEventListener('click', onClick, true); win.removeEventListener('keydown', onKey, true); };
            r.offs.push(off);
            function arrive(how) {
                if (R !== r || !r.waitRes) return;
                off(); r.offs = r.offs.filter(f => f !== off);
                zoneOff(r); r.lastHow = how;
                tipOff(r); unglow();
                const f = r.waitRes; r.waitRes = null; r.waitStage = '';
                r.left.classList.remove('li-notravel', 'li-band-only');
                lock(true);
                f(how);
            }
        });
    }
    // 等玩家那段，手環的頻道輸入框送到這裡（有接模型才收）；回 true＝收下了，lobby_wrist 不再發到世界頻道
    function hear(text) {
        const t = String(text || '').trim();
        if (!R || R.mode !== 'ai' || !R.waitRes || R.talking || !t) return false;
        R.talking = true;
        (async () => {
            const r = R;
            win.LobbyWrist?.close?.();
            beginFilm();
            const items = await aiItems(r.waitStage || r.stage, null, t);
            if (R !== r) return;
            if (items.length) await playItems(items);
            if (R !== r) return;
            if (r.cat) { r.busy = true; hideBox(); await catOut(); r.busy = false; if (R !== r) return; }   // 大肥貓回完話縮回去，別擋著玩家走路
            camFree(r);   // 回話裡移過鏡頭：放回跟著主角
            r.talking = false;
            if (r.waitStage === 'P2') endFilm(r, true);
            // 回話裡送去大廳了（P1）：當作這段走完
            if (r.waitStage === 'P1' && r.inHall && r.waitRes) { const f = r.waitRes; r.waitRes = null; r.offs.splice(0).forEach(fn => fn()); r.left.classList.remove('li-notravel'); f('ai'); return; }
            lock(false); hideBox();
            if (r.waitStage === 'P1' && !r.bandOpened) glow('band');
        })();
        return true;
    }
    // 大廳問：這個熱點現在要不要安靜（走近、滑過都不亮）。P2 停著等玩家時世界門不亮、不展開世界螢幕
    function quietHs(h) { return !!(R && R.waitRes && R.waitStage === 'P2' && h && h.litEl && /obj_core/.test(h.litEl.getAttribute('src') || '')); }
    function placeholder() { return R && R.mode === 'ai' && R.waitRes ? '回話……' : ''; }
    // 測試、診斷用：現在停著等玩家、沒在演（點擊罩拆了）
    function idle() { return !!(R && R.waitRes && !R.talking && R.catch.style.display === 'none'); }
    // 手環移動：停下來等玩家時只開放要去的那裡（P2 回大廳），其他時候都不准跑掉
    function canTravel(p) {
        if (!R) return true;
        if (!R.waitRes) return false;
        const id = p && (p.scene || p.id);
        if (R.waitStage === 'P2') return id === 'hall';
        return false;
    }

    // ── 三段串起來 ──
    async function runFrom(stage, phase, positions) {
        const r = R;
        const alive = () => R === r;
        if (stage === 'P3') {
            // 讀檔會重播登記，先依當前櫃檯和造型排好站位。
            const f = beginFilm(), q = counterSpot();
            if (q) standAtCounter(f, q);
        } else if (positions) {
            const f = beginFilm();
            for (const [key, pose] of Object.entries(positions)) {
                const a = key === 'player' ? f.player : f.cheshire;
                if (!a) continue;
                a.x = pose.x; a.y = pose.y; a.dir = pose.dir; paint(a);
            }
            frameCamera(f);
        }
        if (stage === 'P1') {
            const f = beginFilm();
            if (!positions) set404(f, phase === 'wait');
            if (phase === 'wait') {
                leaveCube(f);
                f.close = true; frameCamera(f);
                cuff(f, f.player.x + 2, f.player.y - f.player.h * .19, .68, 36);
            }
            if (phase !== 'wait') {
                r.stage = 'P1'; r.phase = 'play'; save();
                if (!fxOff()) motionPlayer().catch(() => null);
                if (r.revealed) await r.revealed;
                if (!alive()) return;
                const opening = entrance(f);
                if (r.mode === 'script') r.opening = opening;
                else await opening;
                if (!alive()) return;
                // 質問 → 等主角回一句 → 柴郡做手環。模型那通沒停在質問（直接給了手環）就不問
                const a = await beatItems('P1', 'P1a'); if (!alive()) return;
                if (!a.some(x => x.tag === 'ASK' || x.tag === 'SHOW_BAND' || x.tag === 'TO_HALL')) a.push(T_('ASK'));
                r.said = null;
                await playItems(a); if (!alive()) return;
                if (r.said != null && !r.inHall) {
                    r.phase = 'play'; save();
                    const q = r.mode === 'ai' ? await aiItems('P1', 'P1q', r.said) : boardBeat('P1q'); if (!alive()) return;
                    await playItems(q); if (!alive()) return;
                }
            }
            if (!r.inHall) {
                r.stage = 'P1';
                const how = await waitFor('P1'); if (!alive()) return;
                if (!r.inHall) {
                    r.phase = 'play'; save();
                    if (how !== 'band' || scene() !== 'room404') await toHall();
                    else { await playItems(await beatItems('P1', 'P1b')); if (!alive()) return; await toHall(); }
                    if (!alive()) return;
                }
            }
            stage = 'P2'; phase = 'play';
        }
        if (stage === 'P2') {
            r.stage = 'P2'; r.inHall = true;
            if (phase !== 'wait') beginFilm();
            if (phase !== 'wait' && phase !== 'call') { r.phase = 'play'; r.speaker = ''; save(); await playItems(await beatItems('P2', 'P2')); if (!alive()) return; }
            let how = 'gate';
            if (phase !== 'call') { how = await waitFor('P2'); if (!alive()) return; }
            lock(true); beginFilm();
            r.busy = true; unglow(); await catOut(); r.busy = false; if (!alive()) return;
            // 玩家聽到叫喚才回頭。自己先到櫃檯就直接接登記。
            r.phase = 'call'; r.speaker = ''; save();
            if (how !== 'alice') {
                await playItems(boardBeat('CALL')); if (!alive()) return;
            }
            await toCounter(); if (!alive()) return;
            stage = 'P3'; phase = 'play';
        }
        beginFilm();
        r.stage = 'P3'; r.phase = 'play'; r.speaker = ''; save();
        await playItems(await beatItems('P3', 'P3')); if (!alive()) return;
        finish();
        endTips();
    }

    // ── 收掉 ──
    function teardown() {
        if (!R) return;
        const r = R; R = null;
        r.timers.forEach(clearTimeout);
        r.offs.forEach(f => { try { f(); } catch (e) {} });
        r.hl.forEach(([el, cls]) => el.classList.remove(...cls));
        if (r.cat) { try { r.cat.destroy(); } catch (e) {} }
        endFilm(r, r.film?.scene === 'hall'); tipOff(r); zoneOff(r);
        r.catch.remove(); r.layer.remove();
        r.left.classList.remove('li-on', 'li-noband', 'li-bandin', 'li-notravel', 'li-band-only', 'li-call-high');
        const p = r.left.querySelector('.lstage-talk-portrait'); if (p) p.classList.remove('li-gone');
        try { LS()?.hideDialog?.(); } catch (e) {}
        try { win.LobbyWrist?.close?.(); } catch (e) {}
        if (r.qDone) { const f = r.qDone; r.qDone = null; f(); }
        if (r.waitRes) { const f = r.waitRes; r.waitRes = null; f('gone'); }
    }
    let _resolve = null, _running = null;
    function finish() {
        const A = AUI();
        if (A && A.lsSet) A.lsSet(DONE_KEY, '1', '新玩家開場演過了');
        try { localStorage.removeItem(STATE_KEY); } catch (e) {}
        teardown();
        const f = _resolve; _resolve = null; _running = null;
        if (f) f({ done: true });
    }
    function skip() {
        if (!R) return;
        if (R.kind === 'cafe') { endCafe(); return; }
        const in404 = scene() === 'room404', V = VT();
        const restore = in404 && V?.get404State?.().active;
        R.leaving404 = restore || (in404 && R.inHall);
        finish();
        if (restore) V.restoreLobby('hall');
    }

    // ── 書咖第一次：序章演完（或略過）以後，第一次走進書咖播瀅瀅那三句，看過記 CAFE_KEY。不叫模型、不記演到哪（重整就下次進書咖再播）
    let _cafeBusy = false;
    const cafeSeen = () => { try { return localStorage.getItem(CAFE_KEY) === '1'; } catch (e) { return true; } };
    async function cafeFirst() {
        if (_cafeBusy || _running || R || !done() || cafeSeen() || scene() !== 'cafe') return;
        _cafeBusy = true;
        try {
            // 換場景的動畫跑完、店員站好再開口
            for (let i = 0; i < 40 && LS()?._S?.transitioning; i++) await new Promise(r => setTimeout(r, 100));
            await new Promise(r => setTimeout(r, fxOff() ? 200 : 900));
            const G = win.AureliaGate || window.AureliaGate;
            if (R || _running || (G && G.busy) || scene() !== 'cafe' || !doc.querySelector('.lobby-left.lstage-on')) return;
            R = build(); if (!R) return;
            R.kind = 'cafe'; R.stage = 'CAFE'; R.inHall = true;
            const r = R;
            try { VT()?.suspendIdle?.(); } catch (e) {}
            await playItems(SCRIPT.CAFE.slice());
            if (R === r) endCafe();
        } finally { _cafeBusy = false; }
    }
    function endCafe() {
        const A = AUI();
        if (A && A.lsSet) A.lsSet(CAFE_KEY, '1', '書咖第一次的招呼看過了');
        teardown();
    }
    const onScene = (e) => { if (e && e.detail && e.detail.scene === 'cafe') cafeFirst(); };
    win.addEventListener('lstage-scene', onScene);
    if (window !== win) window.addEventListener('lstage-scene', onScene);

    // 演一次（從頭）。回 Promise：演完或略過才 resolve。opts.force＝不管演過沒都演（測試用）；opts.mode＝'ai'|'script' 指定（測試用）
    function play(opts) {
        opts = opts || {};
        if (_running) return _running;
        if (done() && !opts.force) return Promise.resolve({ skipped: true });
        try { localStorage.removeItem(STATE_KEY); } catch (e) {}
        return start('P1', 'play', opts);
    }
    function start(stage, phase, opts, saved) {
        _running = new Promise(async (res) => {
            _resolve = res;
            const ok = await waitStage(stage === 'P1' ? 'room404' : '', 6000);
            if (!ok || !doc.querySelector('.lobby-left.lstage-on')) { _resolve = null; _running = null; res({ skipped: true, reason: 'no-stage' }); return; }
            R = build();
            if (!R) { _resolve = null; _running = null; res({ skipped: true, reason: 'no-stage' }); return; }
            R.mode = opts.mode || (saved && saved.mode === 'script' ? 'script' : (aiReady() ? 'ai' : 'script'));
            if (saved && Array.isArray(saved.hist)) R.hist = saved.hist.slice(-16);
            if (stage === 'P1' && !(saved && saved.band)) R.left.classList.add('li-noband');
            if (stage !== 'P1') R.inHall = true;
            try { VT()?.suspendIdle?.(); } catch (e) {}
            const r = R;
            r.revealed = opts.revealed;
            runFrom(stage, phase, saved?.positions).catch(e => {
                if (R !== r) return;
                console.warn('[序章] 演到一半出錯，收掉', e); skip();
            });
        });
        return _running;
    }
    // 重整頁面：上次演到一半（記在 STATE_KEY）＝接回那一段。人先送到那段的地方；那段的話講完在等玩家＝照樣等，講到一半＝那段重演
    async function resume() {
        if (_running || done()) return;
        let st = null; try { st = JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); } catch (e) {}
        if (!st || !PLACE[st.stage]) return;
        const G = () => win.AureliaGate || window.AureliaGate;
        // 網頁版先掛大廳，開機畫面收起才建立連線入口。兩層都收掉後才續演。
        while (doc.getElementById('aurelia-boot') || G()?.busy || doc.getElementById('aurelia-gate')) {
            await new Promise(r => setTimeout(r, 120));
        }
        if (_running || done()) return;
        if (!(await waitStage('', 20000))) return;
        const want = PLACE[st.stage], V = VT();
        if (want === 'room404') { if (scene() !== 'room404') V?.enter404Room?.({ intro: '' }); }
        else if (scene() === 'room404') V?.restoreLobby?.(want);
        else if (scene() !== want) LS()?._b?.goScene?.(want, null, 'arrive');
        if (!await waitStage(want, 6000)) return;
        start(st.stage, st.phase === 'wait' || st.phase === 'call' ? st.phase : 'play', {}, st);
    }

    const API = { play, skip, resume, hear, canTravel, quietHs, placeholder, aiReady, idle, cafeFirst, _spot: counterSpot, _how: () => R && R.lastHow, _zone: () => R && R.zone ? { l: R.zone.l, t: R.zone.t, r: R.zone.r, b: R.zone.b } : null, get blocksExits() { return !!R && !R.kind; }, get busy() { return !!R; }, get stage() { return R ? R.stage + ':' + R.phase : ''; }, isDone: done, DONE_KEY, STATE_KEY, CAFE_KEY, _parse: parse };
    win.LobbyIntro = API; window.LobbyIntro = API;
    // 上次演到一半就重整了：大廳掛好後接回
    try { if (localStorage.getItem(STATE_KEY) && !done()) setTimeout(() => { resume(); }, 1500); } catch (e) {}
})();
