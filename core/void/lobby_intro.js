// 新玩家第一次進場的序章：開場落進 404 之後，分三段演，段跟段之間把走路和點擊交還玩家，玩家自己做了那件事才接下一段。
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
//   沒有常駐計時器：停下來等玩家那段才每 250ms 看一次玩家到了沒，接到下一段就停。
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
    const L_ = (who, say) => ({ who, say });
    const T_ = (tag, arg) => ({ tag, arg: arg == null ? '' : String(arg) });
    const N_ = (nar) => ({ nar });   // 旁白：沒有名牌，長相照大廳對話框原本的 [Nar|]（斜體、404 綠／大廳褐）
    const SCRIPT = {
        P1a: [T_('SPEAKER', 'cheshire'),
            N_('舊電視機雪花屏炸裂般的脆響，在耳膜深處刮過。'),
            N_('沒有過渡，沒有載入進度條。像有人拿裁紙刀在畫布背面劃開一道口子，你直接從那道裂縫裡掉了出來。'),
            N_('四周是絕對的死黑。無數螢光綠的字符從極高處傾瀉而下，在觸及地面的瞬間摔成細碎的光點。'),
            N_('而在你的視野裡，這片空間並不是嚴絲合縫的——字符瀑布的背面，有一道道像劣質壁紙沒貼牢而翹起的「接縫」。'),
            N_('咔噠、咔噠。半空中一張由報錯彈窗堆成的沙發上，一個青年像隻沒骨頭的貓癱著，手裡轉著一顆發光的綠色魔術方塊。'),
            L_('柴郡', '哈，我就說今天底層的魚汛不對勁。'),
            L_('柴郡', '餌才剛放下去，連個水花都沒起，居然沉底拽上來這麼個大件。'),
            N_('他歪過腦袋打量你。那神情不像在看闖入者，倒像在垃圾桶裡翻出一隻造型奇特的發條青蛙，滿臉都寫著想伸手戳一下看它怎麼跳。'),
            L_('柴郡', '喂，新來的，摔傻了？'),
            L_('柴郡', '還是說被外頭那群蠢貨騙去點了什麼免費領算力的釣魚連結，一路順著下水道滑進我這兒了？'),
            N_('他翻身跳下沙發，靴子落地的聲音像機械鍵盤被重重按下。他繞著你走了半圈，魔術方塊拋起又接住。'),
            L_('柴郡', '不說話？行啊，裝深沉是吧。'),
            L_('柴郡', '讓我看看你是哪個區的倒楣蛋，信用分扣光了沒有——'),
            N_('他打了個響指。本該彈出的個人檔案，沒有出現。'),
            N_('他頭頂的像素貓耳猛地立直，視線釘在你空空如也的脖頸上。'),
            L_('柴郡', '……哈？'),
            L_('柴郡', '你的頸環呢？'),
            N_('他三步併作兩步竄到終端前，敲擊聲密得像暴雨砸在鐵皮屋頂上。一行接一行的檢索結果，全部返回刺眼的紅色。'),
            L_('柴郡', '沒紀錄？怎麼可能沒紀錄！'),
            L_('柴郡', '剛才明明是我的探針勾住了一團異常數據流才把你拽進來的。哪怕是塊石頭掉進水裡也有波紋，你的登入軌跡呢？'),
            N_('他身上煩躁冒出來的綠色雜訊沒有消退，反而越來越鮮亮。'),
            L_('柴郡', '見鬼了，底層代碼裡連你的影子都摸不到。你根本不在奧瑞亞的戶籍庫裡，也不是視差生成的虛擬造物。'),
            L_('柴郡', '喂，偷渡客。在我把你當成惡性病毒拆成二進位碎片之前，老實交代——你到底是個什麼東西，從哪兒冒出來的？'),
            T_('ASK')],
        // 主角回了一句之後（寫死版不管選哪顆都接這段）
        P1q: [T_('SPEAKER', 'cheshire'),
            N_('他愣了足足三秒，肩膀一聳，極其不給面子地嗤笑出聲。'),
            L_('柴郡', '噗——哈哈哈哈！不是吧，這套說辭是上個世紀泡沫劇裡抄來的嗎？'),
            L_('柴郡', '我可不是外頭那些拿死工資的客服導覽員，別指望我給你做新手科普。'),
            N_('他還想再損兩句，忽然停住——你的視線，正落在那道翹起的灰白接縫上。'),
            N_('他嘴角的壞笑一點點收了起來，伸手在你眼前虛晃一下，擋住那個方向。'),
            L_('柴郡', '……喂，你剛才在看什麼？'),
            L_('柴郡', '該不會在我這間破車庫裡，你還能瞧見什麼連我都不知道的風景？'),
            N_('他把魔術方塊往沙發上一扔，從報錯彈窗裡硬生生扯出一截冒著電弧的數據鏈條，指尖像編花繩似的挽了幾個結。不到五秒，一隻啞光銀灰的手環在他掌心凝結成型。'),
            T_('SHOW_BAND'),
            L_('柴郡', '行了，不管你是真失憶還是從哪個異次元箱子裡蹦出來的，待在我這垃圾桶裡可找不出答案。'),
            L_('柴郡', '沒身分的黑戶一踏進大廳就會被彈出去。這是我剛給你捏的假戶口，普通市民等級，別讓人拿最高權限查你就不會露餡。'),
            L_('柴郡', '拿著吧，偷渡客。算我借你的門票——等會兒進了大廳，你可得替我好好探探外面那群傢伙的反應。'),
            T_('PROMPT_BAND')],
        P1b: [T_('SPEAKER', 'cheshire'),
            N_('手環扣合的瞬間，內側那行綠色標記貼上皮膚，像被靜電輕輕蟄了一下。'),
            L_('柴郡', '你剛才盯著的那些接縫，可不是普通的系統漏洞。那是這整座虛擬世界沒縫好的線頭。'),
            L_('柴郡', '只有沒被系統規則綁死的東西，才看得見那層接縫——我就說我今晚怎麼釣上來一條連代碼都沒有的怪魚。'),
            L_('柴郡', '行了，別在這兒研究牆皮了，再待下去外頭的巡檢狗該順著味兒摸過來了。'),
            L_('柴郡', '抓穩你的假戶口，偷渡客，祝你在外頭玩得愉快。'),
            N_('他抬手打了個響指。腳下的死黑驟然塌陷，滿屋的綠色瀑布像被扯斷了電源，碎成無數翻飛的切片。'),
            T_('TO_HALL')],
        P2: [
            N_('刺眼的白光湧入視野。這裡像一座被無限拉高的無菌美術館，乾淨得只剩一層溫和到讓耳膜發緊的白噪音。'),
            N_('鞋尖前那塊純白地板「刺啦」裂開一道黑縫，一團黑漆漆、圓滾滾的東西從裡面慢吞吞地擠了出來。'),
            T_('SPEAKER', 'cheshire_cat'),
            T_('CAT_IN'),
            L_('柴郡', '喵嗚～外面的光線真是亮得晃眼呢～'),
            L_('柴郡', '在別人的地盤上，還是頂著這副可愛的樣子比較方便溜達啦～'),
            N_('嗓音像被刻意調高八度的合成器，可咧開的嘴角，分明還帶著剛才在 404 號房裡那股看熱鬧的勁兒。'),
            L_('柴郡', '手環裡我留了條回 404 的後門——可別自作多情，是我的實驗品跑丟了多可惜喵～'),
            L_('柴郡', '真要用就挑沒人的角落，我可不想替你擦屁股喵～'),
            T_('CAM', 'alice'),
            L_('柴郡', '嘖，看到那邊那個擺著標準微笑的「假笑人偶」了嗎～'),
            L_('柴郡', '那就是看管這兒的愛麗絲，一個連眨眼頻率都寫進死規矩裡的無聊傢伙，你可別一上來就被她看出破綻咯～'),
            T_('CAM', 'back'),
            L_('柴郡', '嘖，這兒乾淨得連個藏身的縫都沒有，待久了會被聞到味兒的～我先溜咯，接下來你自己玩吧喵～'),
            T_('CAT_OUT'),
            N_('黑色裂縫瞬間合攏，地板重新變回光潔無瑕，彷彿那隻滿嘴怪話的大肥貓從來沒有出現過。')],
        // P2 等玩家往世界門走時：愛麗絲叫住（鏡頭移到她那裡講一句，再放回來、帶主角走到櫃檯）
        CALL: [T_('SPEAKER', 'alice'), T_('CAM', 'alice'),
            L_('愛麗絲', '這位旅客，請稍候。初次進入大廳的訪客，請先到導覽櫃檯完成登記。'),
            T_('CAM', 'back')],
        // 序章最後一段：最後一句旁白播完就交給玩家
        P3: [T_('SPEAKER', 'alice'),
            N_('你在櫃檯前站定，銀髮的導覽官先是越過你的肩頭，看向剛才裂開的那塊地板。'),
            N_('一道透明的漣漪掠過地面，把最後一點綠色亂碼擦得乾乾淨淨。'),
            L_('愛麗絲', '檢測到 C-14 象限出現短暫的底層訊號波動，持續時間零點四秒。'),
            L_('愛麗絲', '冗餘雜訊已自動排除，當前區域環境參數無異常。'),
            N_('她將視線落回你臉上，唇角揚起一個連兩邊高度都分毫不差的微笑。冰藍色的光束掃過你的手環，順暢地通過了校驗。'),
            L_('愛麗絲', '歡迎來到純白大廳。您的城市 ID 已完成首次同步，當前認知檔案監測無異常。'),
            L_('愛麗絲', '我是愛麗絲，Stellar Nexus 視差系統的首席導覽介面。'),
            L_('愛麗絲', '您面前的「世界門」是通往各個視差衍生世界的唯一主入口。走入光圈感應區，即可選擇想要投射進入的世界。'),
            L_('愛麗絲', '如果在進入衍生世界前需要休整，大廳裡還有白兔先生的交易所、帽匠先生的工坊，以及紫薇老師的吧檯。'),
            L_('愛麗絲', '此外，還有一間獨立運行的「視差書咖」，主要用於敘事資料的日常採集。如果您在旅途中積累了有趣的見聞，也可以去那裡坐坐。'),
            N_('她雙手交疊在身前，靜靜等著。而在她身後拱廊的陰影角落裡，你看見一小片沒有咬合的灰白接縫——除了你，好像沒有人察覺。')],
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
        P1a: '（這一段開始：主角剛被柴郡從系統底層釣上來，人在 404 號房。）',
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
            if (L && L.isActive && L.isActive() && (!sceneId || scene() === sceneId)) return true;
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
        const st = JSON.stringify({ stage: R.stage, phase: R.phase, mode: R.mode, band: !R.left.classList.contains('li-noband'), hist: R.hist.slice(-16) });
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
    function showBox() {
        const L = LS(); if (!L) return;
        R.left.classList.remove('lstage-dlg-hidden');
        L.showDialog();
    }
    // 等模型回話：框裡放等待準星（大廳共用的 AureliaSeek），名牌寫這段的人
    function showWaiting() {
        showBox();
        setPic(null);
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
    // 愛麗絲櫃檯前站的那一點（地圖單位）：櫃檯那張圖的下緣往前一點、橫的對著她；沒有櫃檯就她腳前
    function counterSpot() {
        const S = LS()?._S, a = (S && S.npcs || []).find(n => n.key === 'alice'); if (!a) return null;
        const c = mapRect(R ? R.left.querySelector('img.lstage-obj[src*="counter"]') : doc.querySelector('.lobby-left img.lstage-obj[src*="counter"]'));
        return c ? { x: Math.max(c.l + 40, Math.min(c.r - 40, a.x)), y: c.b + 22, c } : { x: a.x, y: a.y + 110, c: null };
    }
    // 已經站到愛麗絲櫃檯前：櫃檯前那一帶（橫的櫃檯寬、直的櫃檯下緣前後一段）；沒有櫃檯就離她 130 內
    function atAlice() {
        const S = LS()?._S, p = S && S.player, q = counterSpot();
        if (!p || !q) return false;
        if (q.c) return p.x > q.c.l - 30 && p.x < q.c.r + 30 && p.y > q.c.b - 60 && p.y < q.c.b + 80;
        return Math.hypot(q.x - p.x, q.y - p.y) < 130;
    }
    // 接管：帶主角小人走到愛麗絲櫃檯前面站定（大廳現成的點地移動 S.player.dest），走的時候玩家不能操作。
    //   中間隔著世界門底座就分段：先往下到底座前面、再橫、再往上；走不到（卡住）也照樣接下去，不讓序章卡死
    async function toCounter() {
        const S = LS()?._S, p = S && S.player, a = (S && S.npcs || []).find(n => n.key === 'alice');
        if (!R || !p || !a) return;
        const r = R;
        lock(true); hideBox(); unglow(); zoneOff(r);
        const q = counterSpot(), dest = { x: q.x, y: q.y };
        const ped = pedRect(), legs = [];
        if (ped) {
            const hit = (x0, y0, x1, y1) => { for (let i = 1; i <= 20; i++) { const x = x0 + (x1 - x0) * i / 20, y = y0 + (y1 - y0) * i / 20; if (x > ped.l - 30 && x < ped.r + 30 && y > ped.t && y < ped.b + 30) return true; } return false; };
            if (hit(p.x, p.y, dest.x, dest.y)) { const y = Math.max(p.y, ped.b + 45); legs.push({ x: p.x, y }, { x: dest.x, y }); }
        }
        legs.push(dest);
        const block = (e) => { if (/^(arrow\w+|[wasdef])$/i.test(e.key) && !/INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); e.stopPropagation(); } };
        win.addEventListener('keydown', block, true);
        const offK = () => win.removeEventListener('keydown', block, true);
        r.offs.push(offK);
        try {
            S.keys = {}; if (S.joy) { S.joy.x = 0; S.joy.y = 0; }
            for (const leg of legs) {
                if (R !== r) return;
                p.dest = { x: leg.x, y: leg.y };
                const t0 = Date.now();
                while (R === r && p.dest && Date.now() - t0 < 6000) await new Promise(res => setTimeout(res, 100));
            }
            if (R === r && p.sheet) { p.dir = 3; }   // 面向櫃檯
        } finally { offK(); r.offs = r.offs.filter(f => f !== offK); }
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
        if (!R || R.tip || tipSeen('band')) return;
        const o = orb(); if (!o || !o.getClientRects().length) return;
        tipMark('band');
        o.classList.add('li-spot');
        const dim = doc.createElement('div'); dim.className = 'li-dim';
        R.layer.insertBefore(dim, R.layer.firstChild);
        const tp = tipAt(R.layer, o, '點一下手環', '移動、日常、回 404 都在這', scene() === 'room404');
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
        const CC = win.LobbyCheshireCat || window.LobbyCheshireCat;
        if (!CC || !R || R.cat || scene() !== 'hall') return false;
        const L = LS(), S = L && L._S;
        const pl = S && S.player && S.player.el, map = R.left.querySelector('img.lstage-map'), world = S && S.world;
        if (!pl || !map || !world) return false;
        const ped = R.left.querySelector('img.lstage-obj[src*="pedestal"]');
        const p = pl.getBoundingClientRect(), e = ped ? ped.getBoundingClientRect() : null, W = world.getBoundingClientRect();
        const dl = doc.getElementById('iris-dialogue-box'), d = dl && dl.offsetParent ? dl.getBoundingClientRect() : null;
        const k = stageK();
        const [CW, CH] = CC.TALK_SIZE, B = CC.TALK_BOX;
        let h = p.height * 0.88 * CH / (B.b - B.t);   // 0.88＝那一團（頂到腳底）約主角 0.9 倍高
        if (e && e.width) h = Math.min(h, e.width / ((B.r - B.l) / CW) * CH / CW);   // 那一團不比底座寬
        const w = h * CW / CH;
        const bw = w * (B.r - B.l) / CW, bh = h * (B.b - B.t) / CH, pcx = p.left + p.width / 2;
        const F = CC.TALK_FULL, tailW = w * (F.r - B.r) / CW;   // 尾巴往右甩出去那一段
        // 往哪邊偏：離主角最近的那位旁人在右就偏左、在左就偏右；沒有旁人偏右（尾巴往外甩，不掃過主角）
        let side = 1, best = Infinity;
        const others = [];
        (S.npcs || []).forEach(n => {
            if (!n || n.key === 'alice' || !n.el || !n.el.getClientRects().length) return;
            const q = n.el.getBoundingClientRect(); others.push(q);
            const dx = q.left + q.width / 2 - pcx;
            if (Math.abs(dx) < best) { best = Math.abs(dx); side = dx > 0 ? -1 : 1; }
        });
        // 幾個位置照順序試：腳前偏離旁人那側 → 主角旁邊（離旁人那側）→ 腳前另一側 → 另一邊旁邊；
        //   挑第一個不蓋到主角、旁人、家具、對話框、不出畫面的；都會蓋到就挑蓋最少的。尾巴（TALK_FULL）也算進去
        const V = R.left.getBoundingClientRect(), dTop = d ? d.top - 6 : V.bottom - 6;
        const besideX = (sd) => sd > 0 ? p.right + 8 + bw / 2 : p.left - 8 - tailW - bw / 2;
        const footB = Math.min(p.bottom + 6, dTop);
        const cands = [
            [pcx + side * bw * 0.5, p.bottom + 2 + bh], [besideX(side), footB],
            [pcx - side * bw * 0.5, p.bottom + 2 + bh], [besideX(-side), footB],
        ].map(([x, b]) => { b = Math.min(b, dTop); return { x, b }; });
        const objs = [...R.left.querySelectorAll('img.lstage-obj')].filter(e => !/pedestal|core/.test(e.getAttribute('src') || '')).map(e => e.getBoundingClientRect());
        const area = (a, q) => Math.max(0, Math.min(a.r, q.right) - Math.max(a.l, q.left)) * Math.max(0, Math.min(a.b, q.bottom) - Math.max(a.t, q.top));
        const score = (c) => {
            const t = c.b - bh, full = { l: c.x - bw / 2, r: c.x + bw / 2 + tailW, t, b: c.b };
            let sc = area(full, p) * 3;
            others.forEach(q => { sc += area(full, q) * 3; });
            objs.forEach(q => { sc += area(full, q); });
            if (full.l < V.left || full.r > V.right || full.t < V.top + 50) sc += 1e6;
            return sc;
        };
        let pick = cands[0], pickS = Infinity;
        for (const c of cands) { const sc = score(c); if (sc < pickS - 1) { pick = c; pickS = sc; } if (sc === 0) break; }
        const bcx = pick.x, bbot = pick.b, btop = bbot - bh;
        // 螢幕座標換成舞台座標：cx／cy 是那一團的中心（畫布裡的 BC 那點）
        const cyS = btop + h * (CC.TALK_BC.y - B.t) / CH;
        const look = [pcx - bcx, (p.top + p.height * 0.4) - (btop + bh / 2)];
        R.cat = CC.mount(world, { cx: (bcx - W.left) / k, cy: (cyS - W.top) / k, w: w / k }, map, { mode: 'talk', look, res: k, z: 2 + Math.round((bbot - W.top) / k) });
        return true;
    }
    // 舞台那層實際的縮放倍數。舞台 S.world 的子元素都是絕對定位，它自己的外框寬是 0，不能拿外框寬換算；
    //   螢幕座標換地圖座標＝(螢幕 − 舞台左上) ÷ 這個倍數（舞台左上就是鏡頭平移後的位置）
    function stageK() { const S = LS()?._S; if (!S || !(S.scale > 0)) return 1; return S.scale * ((S.camHold && !S.edit && S.camHold.zoom) || 1); }
    // ── 鏡頭：大廳現成的 camHold（世界門旅人頁同一支）。alice＝滑到愛麗絲那裡停著，back＝放回跟著主角 ──
    //   停的點比愛麗絲中心往下一點：camHold 把焦點擺在畫面正中間，底下有對話框，人往上挪才不被蓋住
    function camTo(target) {
        const L = LS(), b = L && L._b, S = L && L._S;
        if (!R || !b || !b.camHold || !S || !S.world) return false;
        const ms = fxOff() ? 0 : 900;
        if (target === 'alice') {
            const a = aliceEl(); if (!a) return false;
            const r = a.getBoundingClientRect(), w = S.world.getBoundingClientRect();
            const k = stageK(), vh = S._vh || win.innerHeight;
            b.camHold({ x: (r.left + r.width / 2 - w.left) / k, y: (r.top + r.height / 2 - w.top) / k + vh * 0.12 / k }, ms);
            R.camHeld = true;
        } else {
            if (!R.camHeld) return false;
            b.camHold(null, ms); R.camHeld = false;
        }
        return true;
    }
    // 保險：模型漏寫 back、略過、交還玩家時一律放回去
    function camFree(r, ms) { if (!r || !r.camHeld) return; r.camHeld = false; try { LS()?._b?.camHold?.(null, ms || 0); } catch (e) {} }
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
        if (it.who === '柴郡') return R.stage === 'P2' || R.speaker === 'cheshire_cat' ? 'cat' : 'cheshire';
        if (it.who === '愛麗絲') return 'alice';
        if (it.who === '瀅瀅') return 'ying';
        return 'other';
    }
    async function showLine(it) {
        const V = VT();
        const kind = speakerOf(it);
        R.line = it;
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
            if (catIn() && !fxOff()) { R.busy = true; showBox(); setPic(null); V.playSequence('[Char|' + it.who + '|smirk| ]'); await sleep(1300); if (!R) return; R.busy = false; }
        }
        showBox();
        setPic(kind === 'cheshire' ? 'cheshire' : kind === 'alice' ? 'alice' : kind === 'ying' ? 'ying' : null);
        const nx = doc.getElementById('iris-next'); if (nx) nx.style.display = 'none';
        if (kind === 'cat') R.cat?.talk(true);   // 字在打時嘴一開一合
        R.typing = true; R.cur = it.nar != null ? it.nar : it.say;
        const seq = it.nar != null ? '[Nar|' + it.nar + ']' : '[Char|' + it.who + '|smirk|' + it.say + ']';
        V.playSequence(seq, () => {
            if (!R) return;
            R.typing = false;
            if (kind === 'cat' && R.cat) { R.cat.talk(false); R.cat.laugh(); }   // 那句講完才大笑一下
            // 下一件是「等主角回一句」：這句打完就把回話的地方放進對話框，不用再點一下
            if (R.queue[0] && R.queue[0].tag === 'ASK') { R.queue.shift(); const r = R; askNow().then(() => { if (R === r) step(); }); return; }
            const n = doc.getElementById('iris-next'); if (n) { n.textContent = '▼'; n.style.display = 'block'; }
        });
    }
    function onTap(e) {
        if (!R) return;
        e.stopPropagation();
        if (R.busy || !R.line) return;
        if (R.subOn) { step(); return; }
        // 還在打字：先整句顯示（字已經打滿就算打完，免得剛好打完那一下的點擊被吃掉）
        if (R.typing && (doc.getElementById('iris-text') || {}).textContent !== R.cur) { doc.getElementById('iris-dialogue-box')?.click(); return; }
        step();
    }

    async function doTag(tag, arg) {
        if (!R) return;
        if (tag === 'SPEAKER') { R.speaker = arg; return; }
        if (tag === 'SHOW_BAND') { showBand(); return; }
        if (tag === 'PROMPT_BAND') { showBand(); glow('band'); return; }
        if (tag === 'CAT_IN') { if (catIn() && !fxOff()) { hideBox(); await sleep(1300); } return; }
        if (tag === 'CAT_OUT') { hideBox(); camFree(R, fxOff() ? 0 : 600); await catOut(); return; }
        if (tag === 'CAM') {   // 鏡頭滑過去那一下不算一句：先收起 ▼，滑到了才接下一句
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
            // 貼在對話框裡面的下緣（框是大廳原本那個，畫面變大小時跟著挪）
            //   框太矮（手機）會蓋到那句：這一拍把框加高到剛好放得下這排，回完話放回去
            const bx = doc.getElementById('iris-dialogue-box'), tx0 = doc.getElementById('iris-text'), h0 = bx ? bx.style.height : '', th0 = tx0 ? tx0.style.height : '';
            const place = () => {
                const b = doc.getElementById('iris-dialogue-box'), tx = doc.getElementById('iris-text'); if (!b) return;
                const L = r.layer.getBoundingClientRect();
                let q = b.getBoundingClientRect();
                const h = el.offsetHeight || 40, tb = tx ? tx.getBoundingClientRect().bottom : q.top;
                if (tb > q.bottom - 12 - h - 6) {   // 框是固定高（手機 80px、黑底是字那格自己）：框和字那格一起加高，這排才落在黑底裡
                    const add = Math.ceil(tb - (q.bottom - 12 - h - 6));
                    b.style.height = Math.ceil(q.height + add) + 'px';
                    if (tx) tx.style.height = Math.ceil(tx.getBoundingClientRect().height + add) + 'px';
                    q = b.getBoundingClientRect();
                }
                el.style.left = (q.left - L.left + 16) + 'px'; el.style.width = Math.max(140, q.width - 32) + 'px'; el.style.top = (q.bottom - L.top - 12) + 'px';
            };
            place(); win.addEventListener('resize', place);
            const off = () => { win.removeEventListener('resize', place); if (bx) bx.style.height = h0; if (tx0) tx0.style.height = th0; };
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
        R.inHall = true;
        unglow(); hideBox(); win.LobbyWrist?.close?.();
        await sleep(450); if (!R) return;
        const V = VT();
        if (V && V.get404State && V.get404State().active) V.restoreLobby('hall');
        else if (scene() !== 'hall') LS()?._b?.goScene?.('hall', null, 'arrive');
        await waitStage('hall', 4000);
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
    async function aiItems(stage, beat, said) {
        const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
        R.hist.push({ role: 'user', content: said != null ? (beat && EVENT[beat] ? EVENT[beat] + '\n' : '') + '主角說：「' + said + '」' : EVENT[beat] });
        lock(true); showWaiting();
        try {
            const raw = await SP.ask([{ role: 'system', content: system(stage, said != null) }].concat(R.hist), { task: 'intro', label: 'intro_' + stage });
            if (!R) return [];
            const items = parse(raw);
            if (!items.some(x => x.say || x.nar)) throw new Error('回覆裡沒有能演的句子');
            R.hist.push({ role: 'assistant', content: String(raw || '').trim() });
            return items;
        } catch (e) {
            console.warn('[序章] 模型沒接上，改演寫死版', e);
            if (!R) return [];
            R.mode = 'script'; save();
            return said != null && !beat ? [] : SCRIPT[beat].slice();   // 手環頻道回話那通（沒有 beat）失敗就不演；P1 回質問那通失敗接寫死版
        }
    }
    const beatItems = (stage, beat) => R.mode === 'ai' ? aiItems(stage, beat) : Promise.resolve(SCRIPT[beat].slice());

    // ── 停下來等玩家：拆掉點擊層、收對話框、該亮的亮；看玩家到了沒（250ms 一次） ──
    //   P1：手環點開又收起來（或自己走出 404）；P2：走到世界門旁（核心亮起那個距離）／愛麗絲旁，或點了他們
    function waitFor(stage) {
        return new Promise(res => {
            if (!R) { res(); return; }
            R.phase = 'wait'; save();
            camFree(R, fxOff() ? 0 : 600);
            lock(false); hideBox();
            if (R.subOn) { const s = R.layer.querySelector('.li-sub'); s.classList.remove('show'); s.hidden = true; R.layer.classList.remove('li-last'); R.subOn = false; }
            R.waitRes = res; R.waitStage = stage;
            if (stage === 'P1') { showBand(); glow('band'); R.bandOpened = false; bandTip(); }
            if (stage === 'P2') { unglow(); zoneOn(); R.idleMs = 0; }   // 等玩家時什麼都不亮、不圈、不貼標籤
            R.left.classList.add('li-notravel');
            const r = R;
            const pl = () => LS()?._S?.player;
            const poll = setInterval(() => {
                if (R !== r) { clearInterval(poll); return; }
                if (r.busy || r.talking) return;
                const wr = r.left.querySelector('.lw-wrist'), open = !!(wr && wr.classList.contains('is-open'));
                if (stage === 'P1') {
                    if (open && !r.bandOpened) { r.bandOpened = true; unglow(); tipOff(r); }
                    if ((r.bandOpened && !open) || scene() !== 'room404') arrive('band');
                } else if (stage === 'P2') {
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
                if (r.left.querySelector('.lw-wrist')?.contains(e.target)) return;   // 手環照常能點
                const hs = (S && S.hotspots || []).some(h => h.el.contains(e.target) || inEl(h.litEl));
                const npc = onWorld && (S && S.npcs || []).some(n => n.key !== 'alice' && (n.el?.contains(e.target) || n.hint?.contains(e.target) || inEl(n.el)));   // 小人活的那層可能不在 n.el 裡，照外框再對一次
                if (hs || npc) { stop(); nudge(); }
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
            const off = () => { clearInterval(poll); r.left.removeEventListener('click', onClick, true); win.removeEventListener('keydown', onKey, true); };
            r.offs.push(off);
            function arrive(how) {
                if (R !== r || !r.waitRes) return;
                off(); r.offs = r.offs.filter(f => f !== off);
                zoneOff(r); r.lastHow = how;
                const f = r.waitRes; r.waitRes = null; r.waitStage = '';
                r.left.classList.remove('li-notravel');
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
            const items = await aiItems(r.waitStage || r.stage, null, t);
            if (R !== r) return;
            if (items.length) await playItems(items);
            if (R !== r) return;
            if (r.cat) { r.busy = true; hideBox(); await catOut(); r.busy = false; if (R !== r) return; }   // 大肥貓回完話縮回去，別擋著玩家走路
            camFree(r, fxOff() ? 0 : 600);   // 回話裡移過鏡頭：放回跟著主角
            r.talking = false;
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
    async function runFrom(stage, phase) {
        const r = R;
        const alive = () => R === r;
        if (stage === 'P1') {
            if (phase !== 'wait') {
                r.stage = 'P1'; r.phase = 'play'; save();
                // 質問 → 等主角回一句 → 柴郡做手環。模型那通沒停在質問（直接給了手環）就不問
                const a = await beatItems('P1', 'P1a'); if (!alive()) return;
                if (!a.some(x => x.tag === 'ASK' || x.tag === 'SHOW_BAND' || x.tag === 'TO_HALL')) a.push(T_('ASK'));
                r.said = null;
                await playItems(a); if (!alive()) return;
                if (r.said != null && !r.inHall) {
                    r.phase = 'play'; save();
                    const q = r.mode === 'ai' ? await aiItems('P1', 'P1q', r.said) : SCRIPT.P1q.slice(); if (!alive()) return;
                    await playItems(q); if (!alive()) return;
                }
            }
            if (!r.inHall) {
                r.stage = 'P1';
                const how = await waitFor('P1'); if (!alive()) return;
                if (!r.inHall) {
                    r.phase = 'play'; save();
                    if (how !== 'band' || scene() !== 'room404') await toHall();   // 自己走出 404 了：直接送去大廳
                    else { await playItems(await beatItems('P1', 'P1b')); if (!alive()) return; await toHall(); }
                    if (!alive()) return;
                }
            }
            stage = 'P2'; phase = 'play';
        }
        if (stage === 'P2') {
            r.stage = 'P2'; r.inHall = true;
            if (phase !== 'wait' && phase !== 'call') { r.phase = 'play'; r.speaker = ''; save(); await playItems(await beatItems('P2', 'P2')); if (!alive()) return; }
            let how = 'gate';
            if (phase !== 'call') { how = await waitFor('P2'); if (!alive()) return; }
            r.busy = true; unglow(); await catOut(); r.busy = false; if (!alive()) return;
            // 叫住（往世界門走的才叫；自己走到她櫃檯前的跳過）→ 接管帶到櫃檯。中途重整＝從叫住那句重來
            r.phase = 'call'; r.speaker = ''; save();
            if (how !== 'alice') { await playItems(SCRIPT.CALL.slice()); if (!alive()) return; }
            await toCounter(); if (!alive()) return;
            stage = 'P3'; phase = 'play';
        }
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
        camFree(r, 0); tipOff(r); zoneOff(r);
        r.catch.remove(); r.layer.remove();
        r.left.classList.remove('li-on', 'li-noband', 'li-bandin', 'li-notravel');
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
        finish();
        if (in404 && V && V.restoreLobby) V.restoreLobby('hall');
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
            later(() => { runFrom(stage, phase).catch(e => { console.warn('[序章] 演到一半出錯，收掉', e); finish(); }); }, 500);
        });
        return _running;
    }
    // 重整頁面：上次演到一半（記在 STATE_KEY）＝接回那一段。人先送到那段的地方；那段的話講完在等玩家＝照樣等，講到一半＝那段重演
    async function resume() {
        if (_running || done()) return;
        let st = null; try { st = JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); } catch (e) {}
        if (!st || !PLACE[st.stage]) return;
        const G = () => win.AureliaGate || window.AureliaGate;
        for (let i = 0; i < 600 && G() && G().busy; i++) await new Promise(r => setTimeout(r, 500));   // 開場還在播：等它收掉
        if (_running || done()) return;
        if (!(await waitStage('', 20000))) return;
        const want = PLACE[st.stage], V = VT();
        if (want === 'room404') { if (scene() !== 'room404') V?.enter404Room?.({ intro: '' }); }
        else if (scene() === 'room404') V?.restoreLobby?.(want);
        else if (scene() !== want) LS()?._b?.goScene?.(want, null, 'arrive');
        await waitStage(want, 6000);
        await new Promise(r => setTimeout(r, 900));
        start(st.stage, st.phase === 'wait' || st.phase === 'call' ? st.phase : 'play', {}, st);
    }

    const API = { play, skip, resume, hear, canTravel, quietHs, placeholder, aiReady, idle, cafeFirst, _spot: counterSpot, _how: () => R && R.lastHow, _zone: () => R && R.zone ? { l: R.zone.l, t: R.zone.t, r: R.zone.r, b: R.zone.b } : null, get busy() { return !!R; }, get stage() { return R ? R.stage + ':' + R.phase : ''; }, isDone: done, DONE_KEY, STATE_KEY, CAFE_KEY, _parse: parse };
    win.LobbyIntro = API; window.LobbyIntro = API;
    // 上次演到一半就重整了：大廳掛好後接回
    try { if (localStorage.getItem(STATE_KEY) && !done()) setTimeout(() => { resume(); }, 1500); } catch (e) {}
})();
