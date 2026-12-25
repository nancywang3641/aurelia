// ----------------------------------------------------------------
// [檔案] os_phone/os/os_raw_agency.js
// 職責：經紀公司養成「素顏企劃 RAW」的規則層：存檔、排課、跑一週、通告、面試、帶資進組、週日外出、星探、Demo、公演。
//   不碰畫面；畫面在 os_raw_agency_ui.js（要排在這支後面）。
//   數字和流程照 Nova 的原型 idol_agency.html（交接包 02-可操作面板）沿用，改的地方：
//   - 開局先選男團或女團，開局一位練習生（其他靠星探簽；原型三人、男女混）；名字照團別分兩組
//   - 通告多了發件人、類型、規模三欄（交接包「經紀公司通告與演藝圈設計」）；面試、帶資進組都由「現在打開課表的那位」去
//   - 一～五套用保留週六和已排的通告格（原型整週套用會把第六格改休息）
//   - 每週可能抽到一件小事件，播放到那天停下來讓玩家選（規則事件，不叫模型）
//   - Demo 完工後要先試聽、定稿（清唱版／舞台版），定稿影響公演三段檢定裡對應那一項的成功率
// 存檔：OS_DB app_data（appId raw_agency、key save::<存檔 id>），沒有 OS_DB 才退回 localStorage。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    const APP_ID = 'raw_agency';
    const LS_KEY = 'aurelia_raw_agency_v1';
    const DAYS = ['一', '二', '三', '四', '五', '六'];
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const rand = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    // 跨存檔共用的素材庫只記素材 id。團員與歌曲用獨立亂數，不依賴短碼或同毫秒時間戳。
    const assetId = prefix => prefix + Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36).padStart(7, '0')).join('');
    const uid = (p) => p + Math.random().toString(36).slice(2, 8);

    // ── 每日課程（原型 BASE_SLOTS）；icon 是 Font Awesome 名稱。課名別跟數值（STAT_NAME）同名：劇情那邊會分不出「目標是魅力」和「上魅力課」
    const SLOTS = {
        vocal: { id: 'vocal', kind: 'train', icon: 'fa-microphone', name: '聲樂', cost: 150, sta: -14, mood: -2, stat: 'vocal', gain: [3, 5], bubble: '高音穩住了！' },
        dance: { id: 'dance', kind: 'train', icon: 'fa-shoe-prints', name: '舞蹈', cost: 150, sta: -16, mood: -2, stat: 'dance', gain: [3, 5], bubble: '拍子抓到了！' },
        charm: { id: 'charm', kind: 'train', icon: 'fa-face-smile-wink', name: '表情管理', cost: 150, sta: -12, mood: -1, stat: 'charm', gain: [3, 5], bubble: '對鏡頭不用假笑' },
        rest:  { id: 'rest', kind: 'rest', icon: 'fa-bed', name: '休息', cost: 0, sta: +26, mood: +14, bubble: '終於可以睡懶覺…' },
    };
    const DEMO_COST = 250;
    const STAT_NAME = { vocal: '唱功', dance: '舞技', charm: '魅力' };
    // 本週狀態（12-14）：m.form 0～100。排得越操掉越多（上課、錄音拍 MV、通告每天扣，體力見底再多扣），休息那天回；
    //   週日回 FORM_WEEK，休養調整那週多回 FORM_REST_WEEK。檢定（試鏡、公演）算完成功率再乘 formMul：狀態 100＝1 倍、0＝0.55 倍，
    //   所以能力練滿了、操爆照樣會失手
    const FORM_DAY = { train: -6, demo: -6, job: -9, proj: -5, rest: 12 };
    const FORM_WEEK = 10, FORM_REST_WEEK = 15, FORM_START = 80;
    function formOf(m) { return m && typeof m.form === 'number' ? m.form : FORM_START; }
    function formMul(f) { return 0.55 + Math.max(0, Math.min(100, f)) * 0.0045; }
    // 招牌技（12-14）：唱跳魅練到 STAT_TOP 以後那一項上課不再加數字，改練招牌技：練滿 SIG_NEED 天解鎖一個（每人最多 SIG_MAX 個，清單固定）；
    //   有那項招牌技的人上那堂課＝維持，SIG_IDLE 週沒練就先不算數（練回來又有）。檢定那一項有招牌技 +SIG_BONUS
    const STAT_TOP = 100, SIG_MAX = 2, SIG_NEED = 3, SIG_IDLE = 4, SIG_BONUS = 6;
    const SIGS = [
        { k: 'highnote', stat: 'vocal', name: '高音王牌' }, { k: 'steady', stat: 'vocal', name: '現場不走音' },
        { k: 'freeze', stat: 'dance', name: '定格殺' }, { k: 'power', stat: 'dance', name: '力量舞' },
        { k: 'camera', stat: 'charm', name: '鏡頭感' }, { k: 'banter', stat: 'charm', name: '接話王' },
    ];
    const sigDef = (k) => SIGS.find(x => x.k === k) || null;
    function sigsOf(m) { if (!Array.isArray(m.sigs)) m.sigs = []; return m.sigs; }
    // 這個人的招牌技（含是不是還算數）
    function sigList(m) { return sigsOf(m).map(s => { const d = sigDef(s.k); return d ? { k: s.k, stat: d.stat, name: d.name, week: s.week, on: st.week - (s.last | 0) < SIG_IDLE } : null; }).filter(Boolean); }
    function sigOn(m, stat) { return sigList(m).some(s => s.stat === stat && s.on); }
    // 那一項練到頂的上課日：有那項招牌技＝維持；還沒有＝累積，滿了解鎖一個（回解鎖的名字）
    function trainTop(m, stat, rep) {
        const have = sigsOf(m).filter(s => (sigDef(s.k) || {}).stat === stat);
        if (have.length) { have.forEach(s => { s.last = st.week; }); return { keep: sigDef(have[0].k).name }; }
        if (sigsOf(m).length >= SIG_MAX) return {};
        m.sigXp = m.sigXp || {};
        m.sigXp[stat] = (m.sigXp[stat] | 0) + 1;
        if (m.sigXp[stat] < SIG_NEED) return { xp: m.sigXp[stat] };
        const pool = SIGS.filter(x => x.stat === stat), def = pool[rand(0, pool.length - 1)];
        m.sigs.push({ k: def.k, week: st.week, last: st.week });
        m.sigXp[stat] = 0;
        if (rep) rep.notes.push(`${m.name}練出招牌技「${def.name}」`);
        circleNote({ kind: 'sig', who: m.id, text: `${m.name}練出招牌技「${def.name}」` });
        return { got: def.name };
    }

    // ── 通告（原型 JOB_TEMPLATES＋設計稿的發件人）。mode：direct 直接接｜audition 公開試鏡｜invite 指名邀請（刷出時才變；only＝只會以指名出現）
    //   type 決定卡片小圖：stage 舞台、variety 綜藝訪談、drama 戲劇短片、ad_food 食品、ad_wear 服飾、ad_drink 飲品、ad_shoot 小業配短影音、ad_brand 品牌推廣、ad_luxury 精品、fan 粉絲活動、mv
    //   scale：街區／城市／頭部
    //   12-14 擴到 33 種、數字照一套算（JOB_TIER）：門檻粉絲數定檔次，酬勞和粉絲＝那一檔 1 天的量 ×（2 天 3.2、3 天 3.5）×（試鏡 1.1）× 這張的 k；
    //   sta 是每天扣的體力（1 天 -10～15、2 天合計 -20～25、3 天合計 -35～45）；面試的 pushCost＝酬勞的四成五
    const JOB_TIER = [[0, 800, 70], [100, 950, 85], [200, 1400, 120], [400, 1700, 150], [600, 2000, 170], [1200, 2600, 220], [2000, 3200, 280], [3500, 4200, 360], [5000, 5200, 450]];
    const JOB_DAYS = { 1: 1, 2: 3.2, 3: 3.5 }, JOB_STA = { 1: -12, 2: -11, 3: -13 };
    function J(o) {
        const t = JOB_TIER.filter(x => o.minFans >= x[0]).pop(), m = JOB_DAYS[o.days] * (o.mode === 'audition' ? 1.1 : 1) * (o.k || 1);
        const j = Object.assign({ expireW: o.days >= 2 ? 3 : 2, sta: JOB_STA[o.days] }, o, { pay: Math.round(t[1] * m / 50) * 50, fans: Math.round(t[2] * m / 5) * 5 });
        if (j.mode === 'audition' && j.pushCost == null) j.pushCost = Math.round(j.pay * 0.45 / 50) * 50;
        delete j.k;
        return j;
    }
    const JOBS = [
        // 階段 1（練習生）：各路線的入門、低門檻現金流
        J({ key: 'cafe',    mode: 'direct',   minStage: 1, minFans: 0,    from: '港邊食堂',           type: 'stage',    scale: '街區', title: '週末駐唱打工',         days: 2, reqStat: 'vocal', reqVal: 20, k: 0.85 }),
        J({ key: 'street',  mode: 'direct',   minStage: 1, minFans: 0,    from: '聲波廢墟',           type: 'stage',    scale: '街區', title: '拼盤夜暖場',           days: 1, reqStat: 'dance', reqVal: 20, sta: -14, note: '同場：渡口頻率' }),
        J({ key: 'live',    mode: 'direct',   minStage: 1, minFans: 0,    from: '維斯頓娛樂 VGB',     type: 'fan',      scale: '街區', title: '深夜素顏直播',         days: 1, reqStat: 'charm', reqVal: 18, sta: -10, k: 0.85 }),
        J({ key: 'quiz',    mode: 'direct',   minStage: 1, minFans: 0,    from: '脈動街街訪頻道',     type: 'variety',  scale: '街區', title: '街訪快問快答',         days: 1, reqStat: 'charm', reqVal: 18, sta: -10 }),
        J({ key: 'shop',    mode: 'direct',   minStage: 1, minFans: 30,   from: '藝術街區小店聯盟',   type: 'ad_shoot', scale: '街區', title: '在地小店探店短影音',   days: 1, reqStat: 'charm', reqVal: 20, sta: -11, k: 1.1 }),
        J({ key: 'mall',    mode: 'direct',   minStage: 1, minFans: 60,   from: 'NOVA 百貨環廊',      type: 'stage',    scale: '街區', title: '商場中庭路演',         days: 1, reqStat: 'vocal', reqVal: 22, sta: -14 }),
        J({ key: 'film',    mode: 'direct',   minStage: 1, minFans: 40,   from: '象牙學園影視社',     type: 'drama',    scale: '街區', title: '學生短片客串',         days: 1, reqStat: 'charm', reqVal: 20, sta: -11 }),
        J({ key: 'qa',      mode: 'direct',   minStage: 1, minFans: 100,  from: '維斯頓娛樂 VGB',     type: 'fan',      scale: '街區', title: '練舞室限時問答',       days: 1, reqStat: 'charm', reqVal: 22, sta: -10 }),
        J({ key: 'unbox',   mode: 'audition', minStage: 1, minFans: 60,   from: '維斯頓娛樂 VGB',     type: 'variety',  scale: '城市', title: '棚錄《練習室開箱》',   days: 2, reqStat: 'charm', reqVal: 30, q: '導播把燈打到最亮：「三秒內，介紹你們練習室最丟臉的一樣東西。」' }),
        J({ key: 'photo',   mode: 'audition', minStage: 1, minFans: 0,    from: 'NOVA 百貨環廊',      type: 'ad_wear',  scale: '城市', title: '獨立潮牌平面試拍',     days: 2, reqStat: 'charm', reqVal: 32, sta: -12, q: '攝影師皺眉：「我們要的是冷感素顏，不要營業假笑，你現場怎麼接？」' }),
        J({ key: 'drama',   mode: 'audition', minStage: 1, minFans: 80,   from: 'E 區獨立製作',       type: 'drama',    scale: '城市', title: '短劇《末班車》試鏡',   days: 3, reqStat: 'charm', reqVal: 34, q: '導演遞來一頁劇本：「你錯過末班車，手機剩 3% 電，打給誰？演給我看。」', note: '同場讀本：蜜露少女的練習生' }),
        J({ key: 'radio',   mode: 'audition', minStage: 1, minFans: 100,  from: '深夜音樂電台',       type: 'variety',  scale: '城市', title: '電台訪談清唱',         days: 2, reqStat: 'vocal', reqVal: 34, sta: -10, q: '主持人突然遞過吉他：「聽說你們不做修音，現場清唱兩句聽聽？」' }),
        // 母公司製作人前輩 TRI 的新歌：粉絲給得多；她不收公關費，所以沒有帶資進組
        J({ key: 'tri_mv',  mode: 'audition', minStage: 1, minFans: 150,  from: 'TRI（VGB 製作人）',  type: 'mv',       scale: '城市', title: 'TRI 新歌 MV 伴舞',     days: 2, reqStat: 'dance', reqVal: 36, npc: 'tri', pushCost: 0, q: 'TRI 按下播放鍵：「八拍給你。我不缺伴舞，我缺敢看鏡頭的人。」' }),
        // 階段 2（Demo 籌備）：補直接接、中階路線
        J({ key: 'food',    mode: 'audition', minStage: 2, minFans: 200,  from: '埃格蒙德 AGRICORP',  type: 'ad_food',  scale: '城市', title: '港口早餐短片',         days: 2, reqStat: 'charm', reqVal: 36, q: '導演說：「吃第一口飯的表情，要像三天沒回家。」' }),
        J({ key: 'dradio',  mode: 'direct',   minStage: 2, minFans: 200,  from: '深夜音樂電台',       type: 'fan',      scale: '城市', title: '出道倒數電台連麥',     days: 1, reqStat: 'vocal', reqVal: 34, sta: -10 }),
        J({ key: 'webshow', mode: 'audition', minStage: 2, minFans: 220,  from: '娛樂中樞網播平台',   type: 'variety',  scale: '城市', title: '網播新人團綜企劃',     days: 2, reqStat: 'charm', reqVal: 38, q: '企劃組攤開一張白板：「給你們一天，在宿舍裡做一件能拍成一集的事。做什麼？」' }),
        J({ key: 'osign',   mode: 'audition', minStage: 2, minFans: 240,  from: '維斯頓娛樂 VGB',     type: 'fan',      scale: '城市', title: '線上視訊簽售',         days: 2, reqStat: 'charm', reqVal: 38, sta: -10, q: '主辦方問：「萬一彈幕有人刷你們是維斯頓邊角料，怎麼回？」' }),
        J({ key: 'campus',  mode: 'direct',   minStage: 2, minFans: 260,  from: '象牙學園學生會',     type: 'stage',    scale: '城市', title: '校園音樂祭暖場',       days: 1, reqStat: 'vocal', reqVal: 36, sta: -14 }),
        J({ key: 'drink',   mode: 'audition', minStage: 2, minFans: 300,  from: 'NOVA 百貨環廊',      type: 'ad_drink', scale: '城市', title: '週末飲品快閃',         days: 1, reqStat: 'dance', reqVal: 38, sta: -14, q: '場方要求：「一邊跳副歌一邊把飲料遞給第一排，不能灑。」' }),
        J({ key: 'micro',   mode: 'audition', minStage: 2, minFans: 300,  from: 'E 區獨立製作',       type: 'drama',    scale: '城市', title: '網路微短劇配角',       days: 2, reqStat: 'charm', reqVal: 40, q: '導演只給一句台詞：「同一句『我沒事』，說三種不同的意思。」' }),
        J({ key: 'catalog', mode: 'direct',   minStage: 2, minFans: 320,  from: 'NOVA 百貨環廊',      type: 'ad_shoot', scale: '城市', title: '平價運動彩妝型錄拍攝', days: 2, reqStat: 'charm', reqVal: 36, sta: -10 }),
        J({ key: 'fsign',   mode: 'audition', minStage: 2, minFans: 400,  from: '維斯頓娛樂 VGB',     type: 'fan',      scale: '城市', title: '線下見面簽售',         days: 3, reqStat: 'dance', reqVal: 44, q: '場地方要求現場先走一段 30 秒高強度副歌驗收體能。' }),
        J({ key: 'cameo',   mode: 'audition', minStage: 2, minFans: 450,  from: '維斯頓娛樂 VGB',     type: 'mv',       scale: '城市', title: '蜜露少女新歌 MV 客串', days: 1, reqStat: 'dance', reqVal: 42, sta: -14, q: '蜜露少女的隊長看了你一眼：「鏡頭只會帶到你兩秒。兩秒，讓人記得你。」' }),
        // 階段 3（出道後）：1000～5000 粉的咖位階梯
        J({ key: 'honey',   mode: 'audition', minStage: 3, minFans: 600,  from: '維斯頓娛樂 VGB',     type: 'variety',  scale: '頭部', title: '蜜露少女幕後綜藝客串', days: 2, reqStat: 'vocal', reqVal: 48, q: '蜜露少女的經紀人看著你：「前輩們的節目，不是讓新人來混臉熟的。準備了什麼？」' }),
        J({ key: 'ccg',     mode: 'audition', minStage: 3, minFans: 700,  from: '白家天冠集團 CCG',   type: 'stage',    scale: '頭部', title: '幻冠天城開幕夜暖場',   days: 3, reqStat: 'dance', reqVal: 50, sta: -14, q: '活動總監：「開幕夜只給你們四分鐘，第一個八拍就要讓全場抬頭。」' }),
        J({ key: 'brand',   mode: 'direct',   minStage: 3, minFans: 1000, from: '白金長廊潮牌選物',   type: 'ad_brand', scale: '城市', title: '潮牌飲品季度推廣',     days: 1, reqStat: 'charm', reqVal: 46, sta: -11 }),
        J({ key: 'shake',   mode: 'direct',   minStage: 3, minFans: 1200, from: '維斯頓娛樂 VGB',     type: 'fan',      scale: '城市', title: '回歸專場簽售擊掌會',   days: 2, reqStat: 'dance', reqVal: 46, sta: -12 }),
        J({ key: 'fest',    mode: 'audition', minStage: 3, minFans: 1500, from: '光語廣場夏日音樂節', type: 'stage',    scale: '頭部', title: '大型音樂節舞台',       days: 2, reqStat: 'vocal', reqVal: 52, sta: -12, q: '音樂節的舞監指著空蕩蕩的草地：「下午三點、太陽最大、沒人認識你們。第一首怎麼把人叫過來？」' }),
        J({ key: 'prime',   mode: 'audition', minStage: 3, minFans: 1800, from: '娛樂中樞電視台',     type: 'variety',  scale: '頭部', title: '黃金檔棚內熱門綜藝',   days: 2, reqStat: 'charm', reqVal: 54, q: '製作人翻著企劃書：「這集的嘉賓都比你們紅。你們要搶哪一段的鏡頭？」' }),
        J({ key: 'series',  mode: 'audition', minStage: 3, minFans: 2200, from: '日耀尖塔影視',       type: 'drama',    scale: '頭部', title: '懸疑劇重要配角',       days: 3, reqStat: 'charm', reqVal: 56, q: '選角導演關掉燈：「你剛發現最好的朋友就是兇手，他正朝你走過來。不准說話。」' }),
        J({ key: 'tri_sp',  mode: 'audition', minStage: 3, minFans: 2500, from: 'TRI（VGB 製作人）',  type: 'mv',       scale: '頭部', title: 'TRI 跨刀特別企劃',     days: 2, reqStat: 'vocal', reqVal: 56, npc: 'tri', pushCost: 0, q: 'TRI 把耳機丟過來：「這首我寫給你們的。唱給我聽，唱錯我就收回。」' }),
        J({ key: 'lux',     mode: 'audition', only: 'invite', minStage: 3, minFans: 3000, from: '黃金層精品廊', type: 'ad_luxury', scale: '頭部', title: '精品雜誌封面合作',   days: 2, reqStat: 'charm', reqVal: 60 }),
        J({ key: 'award',   mode: 'audition', only: 'invite', minStage: 3, minFans: 4000, from: '白家天冠集團 CCG', type: 'stage', scale: '頭部', title: '年末頒獎典禮合作舞台', days: 3, reqStat: 'dance', reqVal: 64, sta: -15 }),
    ];
    // ── 母公司前輩：製作人 TRI（蜜露少女新人時期的御用製作人）。事件、Demo 指導、MV 通告會出現她
    const TRI = {
        name: 'TRI', full: 'TRI（緹莉亞）', title: 'VGB 製作人',
        lines: ['副歌那句再一次。不是不好，是你在怕。', '假笑我聽得出來，聲音會變扁。', '這軌留著，下一軌不准一樣。', '別看我，看麥克風。',
                '蜜露她們新人的時候也錄到哭過，哭完再錄。', '節拍你自己抓，我不幫你數。', '這段不錯。別讓我說第二次。'],
    };

    // ── 個性（原型 TRAITS），note 是星探卡上的便條
    const TRAITS = [
        { key: 'perfectionist', name: '完美主義', note: '有自己的聲音，就是太愛跟自己過不去。' },
        { key: 'stage',         name: '舞台型',   note: '鏡頭一開整個人就亮了，欠磨。' },
        { key: 'viral',         name: '話題體質', note: '不做假笑也能自帶熱搜，挺稀有。' },
        { key: 'stamina',       name: '鐵人耐操', note: '練到半夜還能笑著收工，這點我服。' },
        { key: 'budget',        name: '勤儉持家', note: '會替公司省電費，先簽再說。' },
        { key: 'moodmaker',     name: '氣氛擔當', note: '只要他在，練習室就不會冷場。' },
    ];
    const SUR = ['陳', '高', '蘇', '莊', '林', '周', '許', '顧', '沈', '江', '白', '唐', '溫', '宋', '程', '韓'];
    const GIV = {
        boy:  ['嶼', '澄', '敘', '承渝', '子謙', '言', '遙', '牧', '晏', '以恆', '知行', '霽', '朗', '亦辰', '星野'],
        girl: ['以寧', '芮庭', '夏', '棠', '安', '若綺', '沁', '予涵', '語桐', '曦', '初', '嵐', '可葳', '映雪', '知夏'],
    };
    const ROLES = ['主唱', '主舞', '門面'];
    // 定位＝練哪一科漲多快（12-08 起）。以前定位只在開局多 8 分，大家漲得一樣，幾週後主唱跳得比主舞好、定位沒意義
    const ROLE_MUL = { 主唱: { vocal: 1.5, dance: 0.8, charm: 1 }, 主舞: { vocal: 0.8, dance: 1.5, charm: 1 }, 門面: { vocal: 0.9, dance: 0.9, charm: 1.5 } };
    function roleMul(role, stat) { const t = ROLE_MUL[role]; return t && t[stat] != null ? t[stat] : 1; }
    function roleText(role) { const t = ROLE_MUL[role]; return t ? ['vocal', 'dance', 'charm'].map(k => ({ vocal: '唱', dance: '跳', charm: '魅' })[k] + ' ×' + t[k]).join('、') : ''; }
    // ── 星探試鏡照用的長相（英文直接放進生圖提示）。每位候選人抽一組，照片照這組畫；同一批四位髮型、髮色、場景不重複
    const LOOKS = {
        hair: {
            boy: ['short messy layered hair with a soft fringe', 'ear-length hair with center-parted curtain bangs', 'two-block cut with a textured top', 'wavy medium-length hair tucked behind the ears',
                  'short tousled hair swept up off the forehead', 'nape-length wolf cut', 'neat side-parted short hair', 'shaggy hair long enough to cover the ears', 'short buzz cut with a sharp hairline', 'loose curly hair with heavy bangs'],
            girl: ['shoulder-length bob with see-through bangs', 'long straight hair with blunt bangs', 'high ponytail with face-framing strands', 'long wavy hair with a deep side part', 'short pixie cut',
                   'low twin tails with soft bangs', 'half-up bun with loose waves', 'collarbone-length layered hush cut', 'chin-length bob tucked behind one ear', 'long hair in a loose side braid'],
        },
        hairColor: ['jet black', 'dark brown', 'chestnut brown', 'ash grey', 'platinum blonde', 'blue-black', 'copper red', 'honey brown', 'dusty pink-brown', 'silver white', 'dark navy', 'warm caramel'],
        eyes: ['dark brown', 'hazel', 'grey', 'amber', 'deep green', 'light brown'],
        skin: ['fair', 'light', 'warm beige', 'tan', 'olive', 'golden'],
        outfit: {
            boy: ['an oversized beige zip-up fleece', 'a green track jacket with white stripes', 'a navy hoodie and a thin silver chain', 'a white shirt with a loose black tie', 'a denim jacket over a grey tee',
                  'a black leather jacket over a white tee', 'a cream knit cardigan', 'a burgundy sweatshirt', 'a striped rugby shirt', 'an olive utility jacket'],
            girl: ['a cropped white knit cardigan', 'a pastel blue track jacket', 'a black off-shoulder top', 'an oversized denim jacket', 'a pleated skirt with a knit vest',
                   'a lavender hoodie', 'a red plaid shirt over a white tee', 'a satin bomber jacket', 'a ribbed turtleneck', 'a sporty zip-up crop jacket'],
        },
        scene: ['in a recording booth holding headphones, gentle smile, slightly low angle', 'leaning on a ballet barre in a dance studio, laughing toward the camera', 'backstage beside an equipment case, calm look, side angle',
                'sitting on a sofa in a rehearsal room holding a microphone, big grin', 'on a rooftop at dusk with wind in the hair, glancing back over the shoulder', 'at a convenience store counter at night, surprised by the flash',
                'in front of a practice-room mirror mid-stretch, focused expression', 'on a busy street holding a bubble tea, playful wink', 'sitting on stage steps under warm lights, shy half-smile', 'by a rainy window in a cafe, chin on hand, thoughtful'],
    };
    function pickLook(team, avoid) {
        const t = team === 'girl' ? 'girl' : 'boy';
        const fresh = (arr, k) => { const left = arr.filter(x => !(avoid || []).some(a => a && a[k] === x)); return pick(left.length ? left : arr); };
        return { hair: fresh(LOOKS.hair[t], 'hair'), hairColor: fresh(LOOKS.hairColor, 'hairColor'), eyes: pick(LOOKS.eyes), skin: pick(LOOKS.skin), outfit: fresh(LOOKS.outfit[t], 'outfit'), scene: fresh(LOOKS.scene, 'scene') };
    }
    const SCOUT = {
        street: { name: '街頭／校園', cost: 400,  minS: 18, maxS: 28, signMin: 700,  signMax: 1200 },
        circle: { name: '圈內挖角',   cost: 1100, minS: 26, maxS: 38, signMin: 1600, signMax: 2400 },
        vip:    { name: '重金星探',   cost: 2200, minS: 34, maxS: 46, signMin: 2800, signMax: 3800 },
    };
    const MAX_MEMBERS = 10;

    // ── 每週小事件：when(st) 成立才可能抽到；choices[i].run(st, ctx) 回一句結果
    //   ctx.who＝事件主角（有些事件挑一位），ctx.day＝哪一天
    const EVENTS = [
        { key: 'aircon', title: '練習室冷氣壞了', text: () => '下午一點，練習室像蒸籠，鏡子上全是霧。',
          when: () => true,
          choices: [
              { label: '叫師傅來修（ℛ 600）', run: (st) => { st.money -= 600; return '冷氣修好了，大家鬆了一口氣。'; } },
              { label: '開窗硬撐', run: (st) => { st.members.forEach(m => { m.sta = clamp(m.sta - 8, 0, 100); m.mood = clamp(m.mood - 5, 0, 100); }); return '全員體力 -8、心情 -5。'; } },
          ] },
        { key: 'snack', title: '宿舍宵夜', text: (st, c) => `晚上十一點，${c.who.name}餓到在宿舍翻櫃子。`,
          when: (st) => st.members.some(m => m.mood < 70), pickWho: (st) => st.members.slice().sort((a, b) => a.mood - b.mood)[0],
          choices: [
              { label: '請大家吃宵夜（ℛ 300）', run: (st) => { st.money -= 300; st.members.forEach(m => m.mood = clamp(m.mood + 8, 0, 100)); return '一人一碗泡麵加蛋，全員心情 +8。'; } },
              { label: '叫大家早點睡', run: (st) => { st.members.forEach(m => m.sta = clamp(m.sta + 10, 0, 100)); return '燈十二點前關了，全員體力 +10。'; } },
          ] },
        { key: 'gift', title: '練習室門口的應援', text: () => '門口放著一袋手寫卡片和能量飲，署名是「第一排的人」。',
          when: (st) => st.fans >= 150,
          choices: [
              { label: '拍照發到官帳道謝', run: (st) => { st.fans += 30; return '貼文被轉了幾百次，粉絲 +30。'; } },
              { label: '收下，不公開', run: (st) => { st.rep = clamp(st.rep + 3, 0, 100); st.members.forEach(m => m.mood = clamp(m.mood + 4, 0, 100)); return '大家把卡片貼在鏡子旁，口碑 +3、心情 +4。'; } },
          ] },
        { key: 'quarrel', title: '兩個人吵起來了', text: (st, c) => `${c.who.name}和${c.other.name}為了站位在練習室吵起來。`,
          when: (st) => st.members.length >= 2,
          pickWho: (st) => st.members.slice().sort((a, b) => a.mood - b.mood)[0],
          pickOther: (st, who) => pick(st.members.filter(m => m !== who)),
          choices: [
              { label: '你出面調解', run: (st, c) => {
                  const ok = rand(1, 100) <= clamp(40 + c.who.charm, 30, 90);
                  [c.who, c.other].forEach(m => m.mood = clamp(m.mood + (ok ? 6 : -6), 0, 100));
                  return ok ? '兩人互相道歉，還多排了一次走位。' : '調解失敗，兩人整天沒說話，心情 -6。';
              } },
              { label: '讓他們自己處理', run: (st, c) => {
                  const ok = Math.random() < 0.5;
                  [c.who, c.other].forEach(m => m.mood = clamp(m.mood + (ok ? 4 : -10), 0, 100));
                  return ok ? '吵完反而默契更好，心情 +4。' : '冷戰到週末，兩人心情 -10。';
              } },
          ] },
        { key: 'scout', title: '有人在看練習', text: (st, c) => `一位戴帽子的人站在練習室門外，看${c.who.name}練了很久。`,
          when: () => true, pickWho: (st) => st.members.slice().sort((a, b) => Math.max(b.vocal, b.dance, b.charm) - Math.max(a.vocal, a.dance, a.charm))[0],
          choices: [
              { label: `讓他即興表演一段`, run: (st, c) => {
                  const best = Math.max(c.who.vocal, c.who.dance, c.who.charm);
                  if (best >= 30) { st.fans += 40; c.who.mood = clamp(c.who.mood + 6, 0, 100); return '對方是音樂部落客，隔天發文推薦，粉絲 +40。'; }
                  c.who.mood = clamp(c.who.mood - 4, 0, 100); return '表演卡了一下，對方禮貌點頭就走了。';
              } },
              { label: '低調，繼續練', run: (st, c) => { c.who.dance = clamp(c.who.dance + 1, 0, 120); c.who.vocal = clamp(c.who.vocal + 1, 0, 120); return '多練了一小時，唱跳各 +1。'; } },
          ] },
        { key: 'tired', title: '快撐不住了', text: (st, c) => `${c.who.name}練到一半蹲在地上，臉色發白。`,
          when: (st) => st.members.some(m => m.sta < 30), pickWho: (st) => st.members.slice().sort((a, b) => a.sta - b.sta)[0],
          choices: [
              { label: '准他明天休息', run: (st, c) => { c.who._restNext = true; c.who.mood = clamp(c.who.mood + 6, 0, 100); return '明天那格改成休息，心情 +6。'; } },
              { label: '讓他撐完這週', run: (st, c) => { ['vocal', 'dance', 'charm'].forEach(k => c.who[k] = clamp(c.who[k] + 1, 0, 120)); c.who.sta = clamp(c.who.sta - 10, 0, 100); c.who.mood = clamp(c.who.mood - 6, 0, 100); return '三項各 +1，但體力 -10、心情 -6。'; } },
          ] },
    ];

    // TRI 的三張事件（npc: 'tri'＝畫面放她的插畫、講話的人寫她）
    EVENTS.push(
        { key: 'tri_visit', npc: 'tri', title: 'TRI 來探班', text: (st, c) => `練習室門被推開，TRI 靠在門框上，看了${c.who.name}練完一整段才開口。`,
          when: () => true, pickWho: (st) => pick(st.members),
          choices: [
              { label: '請她直接點評', run: (st, c) => {
                  const k = ['vocal', 'dance', 'charm'].sort((a, b) => c.who[a] - c.who[b])[0];
                  c.who[k] = clamp(c.who[k] + 3, 0, 120); c.who.mood = clamp(c.who.mood - 5, 0, 100);
                  return `TRI：「${STAT_NAME[k]}那塊是破的，自己聽不到嗎。」${c.who.name}${STAT_NAME[k]} +3，心情 -5。`;
              } },
              { label: '請她喝杯咖啡再聊（ℛ 200）', run: (st) => { st.money -= 200; st.rep = clamp(st.rep + 2, 0, 100); return 'TRI：「咖啡太甜。企劃不錯。」口碑 +2。'; } },
          ] },
        { key: 'tri_melody', npc: 'tri', title: 'TRI 丟來一段旋律', text: (st, c) => `深夜群組跳出一段 30 秒的音檔，TRI 只打了一句：「誰唱得起來？」`,
          when: () => true, pickWho: (st) => st.members.slice().sort((a, b) => b.vocal - a.vocal)[0],
          choices: [
              { label: '讓唱功最好的試唱', run: (st, c) => {
                  if (c.who.vocal >= 30) { c.who.vocal = clamp(c.who.vocal + 3, 0, 120); st.fans += 25; return `${c.who.name}錄了一版傳回去。TRI 回了一個字：「行。」唱功 +3，粉絲 +25。`; }
                  c.who.mood = clamp(c.who.mood - 6, 0, 100); return `${c.who.name}唱破了。TRI：「先去練基本功。」心情 -6。`;
              } },
              { label: '先存起來，之後用', run: (st) => { const dq = demoCur(); if (dq) { dq.q = clamp(dq.q + 5, 0, 100); return `錄《${dq.title}》時把這段旋律接進去，這首品質 +5。`; } return '先存在手機裡。'; } },
          ] },
        { key: 'tri_fight', npc: 'tri', title: 'TRI 跟你吵起來', text: () => 'TRI 把耳機丟在桌上：「這首 Demo 的副歌方向錯了，整段重錄。」',
          when: (st) => !!demoCur(),
          choices: [
              { label: '聽她的，整段重錄', run: (st) => { const dq = demoCur(); if (dq) dq.q = clamp(dq.q + 8, 0, 100); st.members.forEach(m => m.mood = clamp(m.mood - 3, 0, 100)); return `${dq ? '這首' : 'Demo '}品質 +8，大家累到不想說話，心情 -3。`; } },
              { label: '堅持我們自己的', run: (st) => { st.rep = clamp(st.rep + 2, 0, 100); st.members.forEach(m => m.mood = clamp(m.mood + 4, 0, 100)); return 'TRI：「……那你們自己負責。」她走了，但沒把耳機帶走。口碑 +2，心情 +4。'; } },
          ] },
    );

    // ── 存檔
    let st = null;
    const listeners = new Set();
    function emit() { listeners.forEach(fn => { try { fn(st); } catch (e) { console.warn('[RAW] 畫面更新失敗', e); } }); }
    function on(fn) { listeners.add(fn); return () => listeners.delete(fn); }

    function newState() {
        return {
            v: 1,
            phase: 'start',     // start 選團別 → play
            team: null,         // boy｜girl
            teamName: '', teamColor: '',   // 團名、代表色（os_raw_team.js；空的＝還沒取、不選）
            stage: 1,           // 1 練習生班（過月考）→ 2 錄首張 Demo → 3 出道
            week: 1,
            money: 15000, fans: 60, rep: 60,
            sundayOutDone: false,
            members: [],
            scoutPool: [], scoutTier: 'street',
            boardJobs: [], activeJobs: [],
            projects: [],       // 自營企劃（拍物料／直播），一個企劃排一天、參加的人同一天一起做
            demo: { unlocked: false, title: '首張 Demo', doneDays: 0, needDays: 6, quality: 0, grade: '', finished: false, final: '' },
            showcase: null,     // 公演進行中 { step, score, react }
            // 出道公演打完的紀錄（12-14）：{ passed, week, score, center, money, fans, tries }；過了就鎖，沒過 SHOW_WAIT 週後可以再開
            debut: null,
            // 發完的作品（12-14）：「準備下一張」把 st.demo 那張（主打、B 面、定裝、小卡、CD）收成一筆，st.demo 換成下一張；抽屜和錄音佇列不動
            works: [],
            forum: [],
            lastReport: null,
            // 聯絡簿：公司這三位的熟度（0～100）和上次見面是第幾週；last 0＝開局之後還沒見過（黎昂、莉安娜進公司那天見過，TRI 要等她出現）
            bond: { leon: { v: 28, last: 0 }, liana: { v: 22, last: 0 }, tri: { v: 0, last: 0 } },
            // 待排區：成員請求（答應了才有）、約見面；通告和企劃照舊放 activeJobs／projects。askedWeek＝這週問過請求了
            reqs: [], meets: [], askedWeek: 0,
            // 名片盒：週日在外面偶遇的人（模型寫的），熟度、上次見面同聯絡簿；helping＝答應來幫忙了（一種工作一位）
            people: [],
            // 生活碎片：小劇場、每週事件裡練習生心裡留下的一句話；錄音室抽靈感卡先抽這些（os_raw_studio.js），寫成歌就收起來（used）
            sparks: [],
            // 資源帳（12-09 起）：每人拿了多少資源，見 resOf；resSince＝從第幾週開始記
            res: {}, resSince: 1,
        };
    }
    // 延遲寫入與本機備份都依照載入時的存檔，切換途中不重查目前的故事。
    let owner = '', _saveT = 0, writing;
    async function currentId() {
        const id = win.OS_STORY_TOOLS.getChatId();
        return id && await win.OS_LINES.current() === 'raw' && id === win.OS_STORY_TOOLS.getChatId() ? id : '';
    }
    const saveKey = id => 'save::' + id;
    const localKey = id => LS_KEY + '::' + id;
    function save() {
        if (!owner || win.OS_DB?.mirrored?.(APP_ID)) return;
        clearTimeout(_saveT);
        _saveT = setTimeout(flush, 200);
    }
    async function _saveNow(id, data) {
        try {
            if (win.OS_DB && win.OS_DB.saveAppData) { await win.OS_DB.saveAppData(APP_ID, saveKey(id), data); return; }
        } catch (e) { console.warn('[RAW] 存進資料庫失敗，改存本機', e); }
        try {
            const key = localKey(id);
            const ok = win.AUI && win.AUI.lsSet ? win.AUI.lsSet(key, JSON.stringify(data), '素顏企劃存檔') : (localStorage.setItem(key, JSON.stringify(data)), true);
            if (ok === false) console.warn('[RAW] 存檔沒存到');
        } catch (e) { console.warn('[RAW] 存檔沒存到', e); }
    }
    function flush() {
        if (st && _saveT) {
            clearTimeout(_saveT);
            _saveT = 0;
            writing = _saveNow(owner, JSON.parse(JSON.stringify(st)));
        }
        return writing;
    }
    async function readSave(id) {
        let data = null;
        try { if (win.OS_DB && win.OS_DB.getAppData) data = await win.OS_DB.getAppData(APP_ID, saveKey(id)); } catch (e) { console.warn('[RAW] 讀資料庫失敗', e); }
        if (!data) { try { data = JSON.parse(localStorage.getItem(localKey(id)) || 'null'); } catch (e) { data = null; } }
        return data;
    }
    async function load() {
        await flush();
        const id = await currentId();
        const data = id && await readSave(id);
        if (id && id !== win.OS_STORY_TOOLS.getChatId()) return;
        if (owner !== id || win.OS_DB?.mirrored?.(APP_ID)) undoStack.length = 0;
        owner = id;
        if (!id) return st = null;
        st = data && data.v === 1 ? Object.assign(newState(), data) : newState();
        st.bond = Object.assign(newState().bond, st.bond || {});
        if (!Array.isArray(st.sparks)) st.sparks = [];
        if (!Array.isArray(st.works)) st.works = [];
        if (!st.debut && st.stage >= 3) st.debut = { passed: true, week: 0, score: 0, center: '', money: 0, fans: 0, tries: 1, old: true };   // 舊存檔已經出道：那場沒留紀錄，只記過了
        if (!data || !data.res || typeof st.res !== 'object') { st.res = {}; st.resSince = st.week; }   // 舊存檔：從讀進來這週開始記
        st.members.forEach(m => {
            if (!Array.isArray(m.sched) || m.sched.length !== 6) m.sched = ['rest', 'rest', 'rest', 'rest', 'rest', 'rest'];
            if (typeof m.trust !== 'number') m.trust = 60;
            if (typeof m.form !== 'number') m.form = FORM_START;   // 12-14 起的本週狀態、招牌技
            if (!Array.isArray(m.sigs)) m.sigs = [];
            if (!m.fanKinds || typeof m.fanKinds !== 'object') m.fanKinds = {};
        });
        return st;
    }
    function get() { return st; }
    function reset() { st = newState(); save(); emit(); }

    // ── 練習生
    function makeMember(team, tierKey, role, also) {
        const t = SCOUT[tierKey || 'street'];
        const tr = pick(TRAITS);
        role = role || pick(ROLES);
        let v = rand(t.minS, t.maxS), d = rand(t.minS, t.maxS), c = rand(t.minS, t.maxS);
        if (role === '主唱') v += 8; else if (role === '主舞') d += 8; else c += 8;
        const stars = v + d + c >= 102 ? 3 : v + d + c >= 78 ? 2 : 1;
        // 名字不跟現有成員、這一批其他人撞（also＝同一批已經做好的）：名的部分也不重複（只比全名會出現四個「X霽」），
        //   同一批的姓也錯開；用完了才放寬
        const others = (st ? st.members : []).concat(also || []);
        const given = GIV[team] || GIV.boy;
        const usedGiv = new Set(others.map(m => given.find(g => m.name && m.name.endsWith(g) && m.name.length - g.length === 1)).filter(Boolean));
        const usedSur = new Set((also || []).map(m => m.name && m.name[0]));
        const givLeft = given.filter(g => !usedGiv.has(g)), surLeft = SUR.filter(s => !usedSur.has(s));
        const usedName = new Set(others.map(m => m.name));
        let name = '';
        for (let i = 0; i < 30 && (!name || usedName.has(name)); i++) name = pick(surLeft.length ? surLeft : SUR) + pick(givLeft.length ? givLeft : given);
        return {
            id: assetId('m_'), name, role, team,
            traitKey: tr.key, trait: tr.name, note: tr.note,
            stars, signFee: Math.round(rand(t.signMin, t.signMax) / 100) * 100,
            wage: stars === 3 ? 360 : stars === 2 ? 260 : 180,
            vocal: v, dance: d, charm: c, sta: 92, mood: 82, trust: 60, form: FORM_START, sigs: [],
            look: null, doing: '待機',
            app: pickLook(team, (also || []).map(x => x.app)),
            sched: role === '主唱' ? ['vocal', 'vocal', 'rest', 'vocal', 'charm', 'rest']
                 : role === '主舞' ? ['dance', 'dance', 'rest', 'dance', 'charm', 'rest']
                 : ['charm', 'charm', 'rest', 'vocal', 'dance', 'rest'],
        };
    }
    // ── 開局主唱：男團倪晏川、女團鍾以葵（固定的人，不叫模型寫）。數值照街頭那檔隨機，名字、長相、資料、照片照這裡。
    //   app 的字都挑 LOOKS 裡有的，衣櫥小人才配得到最像的頭和髮色；photo 是素材庫的網址（UI 的 Photos.url 認 http）
    const LEAD_ART = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/leads_v1/';
    const LEADS = {
        boy: {
            lead: 'yan', name: '倪晏川', age: 22, traitKey: 'stamina', photo: LEAD_ART + 'yan_01.webp',
            note: '在我車廠唱了好幾晚，吵成那樣拍子都沒掉。門卡給他了，嗓子不舒服他不會講，你盯著點。',
            app: { hair: 'neat side-parted short hair', hairColor: 'dark navy', eyes: 'light brown', skin: 'olive',
                   outfit: 'a dusty slate-gray cotton work overshirt with rolled sleeves over a cream tee', feature: 'faint grease marks on the rolled cuffs',
                   scene: 'in a modest plum rehearsal room, facing the camera with a slight crooked smile' },
            profile: {
                tagline: '白天送零件，晚上把歌唱完。',
                found: '替 E 區的零件行送貨，收工後會等車廠熄了最後一輛車，一個人把歌唱完。黎昂聽了幾晚，把一張沒人領的排練室門卡塞給他。',
                life: '白天照樣在汽修街跑貨，晚上待在排練室。袖口常有洗不掉的機油印，口袋裡放著潤喉糖和那張門卡。',
                personality: '人比較擰，遇到很會講、很熱鬧的人不知道怎麼接，久了覺得用做的比較實在。習慣一個人待著，但不討厭人，別人主動找他就會留下來。不太會開口向人要什麼，嗓子不舒服也先瞞著。',
                why: '想保住這間排練室，唱出一首自己的歌。',
                habits: '聽到順耳的節奏，食指會跟著敲。被誇的時候接不太住，停一下才回，回得很短。',
                voice: '句子短，先說怎麼辦；場面一熱鬧就退半步不搶話，熟了偶爾冒一句很乾的玩笑。',
            },
        },
        girl: {
            lead: 'kui', name: '鍾以葵', age: 21, traitKey: 'perfectionist', photo: LEAD_ART + 'kui_01.webp',
            note: 'TRI 那邊轉來的。耳朵很靈，嘴也快，被戳中了別往心裡去。',
            app: { hair: 'chin-length bob tucked behind one ear', hairColor: 'copper red', eyes: 'deep green', skin: 'warm beige',
                   outfit: 'an open dusty-rose zip hoodie over a plain cream tee', feature: 'light freckles across the nose and a tiny silver stud in the left ear',
                   scene: 'in a modest plum rehearsal room near the practice mirror, facing the camera with a small wry half-smile' },
            profile: {
                tagline: '錄音棚的小助理，想錄一首掛自己名字的歌。',
                found: '在 VGB 錄音棚打短工時被叫去補導唱，唱完急著問那口換氣要不要剪。TRI 說留著，把那段錄音存成她的名字。',
                life: '在錄音棚和排練室之間來回，脖子上常掛著監聽耳機。壓力大的晚上會一個人跑出去亂逛。',
                personality: '很有自信，想要什麼就直接講。沒什麼距離感，嘴快、愛拿人開玩笑，不是故意的；大剌剌的人覺得她好相處，內斂的人容易被她一句話悶好幾天。心地好，看到人需要幫忙會自己湊過去。對自己要求高，偶爾鑽牛角尖。',
                why: '想錄一首掛自己名字的歌，站在正式的麥克風前唱完。',
                habits: '覺得哪裡聽起來不對，會摘下半邊耳機歪頭再聽一次。舞步跟不上會悶著生氣、耳根發紅，散場後自己留下來練。',
                voice: '講得快，想到就說，常常沒顧到對方臉色就出口；談到聲音才用錄音棚的行話。',
            },
        },
    };
    // ── 出道組和練習生（12-22）：公演過了以後，沒上台的人掛 m.bench＝{ w 哪一週, n 錯過幾次, from }，留下來照常上課；沒有 bench 的就是出道組。
    //   出道前人人都還是練習生，不掛。整團的事（打歌、CD、MV、定裝、小卡、資源帳）只算出道組。舊存檔沒有 bench＝全員出道組。
    const LINEUP_MIN = 4, LINEUP_MAX = 7;
    const debuted = () => !!(st.debut && st.debut.passed);
    function team() { const t = st.members.filter(m => !m.bench); return t.length ? t : st.members; }
    function trainees() { return st.members.filter(m => m.bench && team().indexOf(m) < 0); }
    const lineupMin = () => Math.min(LINEUP_MIN, st.members.length);
    // 公演上台的人：玩家挑的；沒挑過＝7 個人以內全上，超過就照三項加起來最高的
    function lineup() {
        const has = (st.lineup || []).filter(id => st.members.some(m => m.id === id)).slice(0, LINEUP_MAX);
        if (has.length >= lineupMin() && has.length) return has;
        const all = st.members.slice();
        if (all.length <= LINEUP_MAX) return all.map(m => m.id);
        const top = all.slice().sort((x, y) => (y.vocal + y.dance + y.charm) - (x.vocal + x.dance + x.charm)).slice(0, LINEUP_MAX).map(m => m.id);
        return all.filter(m => top.includes(m.id)).map(m => m.id);
    }
    function lineupToggle(id) {
        if (st.showcase || debuted() || !st.members.some(m => m.id === id)) return { ok: false, why: '' };
        const cur = lineup(), on = cur.includes(id);
        if (on && cur.length <= lineupMin()) return { ok: false, why: `最少 ${lineupMin()} 個人上台` };
        if (!on && cur.length >= LINEUP_MAX) return { ok: false, why: `最多 ${LINEUP_MAX} 個人上台` };
        const next = on ? cur.filter(x => x !== id) : cur.concat([id]);
        st.lineup = st.members.filter(m => next.includes(m.id)).map(m => m.id);
        save(); emit();
        return { ok: true, on: !on };
    }
    // 這場公演台上的人（開播以後照開播那一刻的名單）
    function showTeam() { const ids = (st.showcase && st.showcase.who) || lineup(), t = st.members.filter(m => ids.includes(m.id)); return t.length ? t : st.members; }
    // 出道以後加新成員：準備下一張的時候（還沒開始拍 MV、還沒發 CD），把練習生加進團裡
    function joinOpen() { const s = st.demo && st.demo.song; return debuted() && workNo() > 1 && !releaseOf() && !(s && mvOf(s.id)); }
    function joinTeam(id) {
        const m = st.members.find(x => x.id === id);
        if (!m || !m.bench || !joinOpen() || team().length >= LINEUP_MAX) return false;
        delete m.bench;
        m.joined = st.week; m.mood = clamp(m.mood + 20, 0, 100); m.trust = clamp((m.trust != null ? m.trust : 60) + 8, 0, 100);
        circleNote({ kind: 'join', who: id, text: `${m.name}正式加入，${workName()}一起上` });
        save(); emit();
        return true;
    }
    // ── 練習生等不了自己走（12-22）：錯過兩次，或錯過一次又等了 STAY.wait 週，會先有徵兆（m.bench.leave），再過 STAY.grace 週才真的走。
    //   三種留人都一定有用：聊一次（同一次等待只算一回）、答應下次的位置（那張沒兌現才會再想走）、接到通告跑完一次。固定主唱不會自己走。
    const STAY = { wait: 10, grace: 4, talk: 5, solo: 8, soloMore: 3 };
    const heShe = () => st.team === 'girl' ? '她' : '他';
    const wantsOut = (m) => !!(m && m.bench && m.bench.leave);
    const SIGNS = [
        (m, h) => `${m.name}這週收工以後一個人在樓梯間坐了很久，${h}可能在想要不要走`,
        (m, h) => `${m.name}問了管理員宿舍退租要提前幾天說，${h}可能在想要不要走`,
        (m, h) => `${m.name}把櫃子裡的東西帶走了一半，${h}可能在想要不要走`,
    ];
    function stayFor(m, hold, mood, trust) {
        delete m.bench.leave;
        m.bench.hold = st.week + hold;
        m.mood = clamp(m.mood + mood, 0, 100); m.trust = clamp((m.trust != null ? m.trust : 60) + trust, 0, 100);
    }
    function stayOptions(id) {
        const m = st.members.find(x => x.id === id);
        if (!wantsOut(m)) return [];
        const b = m.bench, full = team().length >= LINEUP_MAX;
        return [
            { k: 'talk', name: '聊一次', on: b.talkN !== b.n, text: b.talkN === b.n ? '這次已經聊過了。' : `坐下來聽${heShe()}說，先不急著決定。接下來 ${STAY.talk} 週不會再提。` },
            { k: 'promise', name: '答應下次的位置', on: !full && !b.broke, text: full ? `團裡已經 ${LINEUP_MAX} 個人，答應不了。` : b.broke ? `上次答應的沒有做到，${heShe()}不太信了。` : `${workName(joinOpen() ? workNo() : workNo() + 1)}讓${heShe()}加進團，${heShe()}會等到那時候。` },
            { k: 'solo', name: `幫${heShe()}接通告`, on: !b.leave.solo, text: b.leave.solo ? `在課表把通告排給${heShe()}，跑完一次就會留下來。` : `先多等 ${STAY.soloMore} 週。把任何一張通告排給${heShe()}，跑完就會留下來。` },
        ];
    }
    function stayDo(id, k) {
        const m = st.members.find(x => x.id === id), o = stayOptions(id).find(x => x.k === k);
        if (!o || !o.on) return false;
        if (k === 'talk') { m.bench.talkN = m.bench.n; stayFor(m, STAY.talk, 12, 6); }
        else if (k === 'promise') { m.bench.promise = joinOpen() ? workNo() : workNo() + 1; stayFor(m, 0, 15, 5); }
        else { m.bench.leave.solo = true; m.bench.leave.left += STAY.soloMore; m.mood = clamp(m.mood + 5, 0, 100); }
        save(); emit();
        return true;
    }
    // ── 年紀那條線：公司收新人的年紀大約到 AGE_LINE。只提醒，不擋人、不扣東西、不倒數；接近的練習生多一條路，轉幕後留在公司，之後也能回來練習。
    //   轉幕後的人整份資料放 st.staff（多 job、jobW），不在團員名單裡，不排課、不領練習生的生活費。
    const AGE_LINE = 24, AGE_NEAR = 22;
    const STAFF = [
        { k: 'choreo', name: '編舞', text: '帶大家排舞。每堂舞蹈課多長 1 點。' },
        { k: 'mentor', name: '帶新人', text: '陪練習生上課。練習生每堂課多長 1 點。' },
        { k: 'producer', name: '製作', text: '待在錄音室。錄 Demo 每天品質多 2 點。' },
    ];
    const staff = () => Array.isArray(st.staff) ? st.staff : [];
    const staffOn = (k) => staff().some(x => x.job === k);
    const ageNear = (m) => !!(m && m.bench && m.age >= AGE_NEAR);
    const ageText = (m) => !ageNear(m) ? '' : m.age >= AGE_LINE ? `${m.age} 歲，過了公司收新人的年紀` : `${m.age} 歲，接近公司收新人的年紀`;
    const staffGain = (m, stat) => (stat === 'dance' && staffOn('choreo') ? 1 : 0) + (m.bench && staffOn('mentor') ? 1 : 0);
    function toStaff(id, k) {
        const m = st.members.find(x => x.id === id), job = STAFF.find(x => x.k === k);
        if (!job || !ageNear(m) || st.members.length < 2) return false;
        st.members = st.members.filter(x => x.id !== id);
        delete m.bench.leave; delete m.bench.promise;
        st.staff = staff().concat([Object.assign(m, { job: k, jobW: st.week, doing: job.name, mood: clamp(m.mood + 10, 0, 100), sched: (m.sched || []).map(() => 'rest') })]);
        save(); emit();
        return true;
    }
    function fromStaff(id) {
        const m = staff().find(x => x.id === id);
        if (!m || st.members.length >= MAX_MEMBERS) return false;
        st.staff = staff().filter(x => x.id !== id);
        delete m.job; delete m.jobW;
        m.doing = '回來練習'; m.bench = { w: st.week, n: 0, from: 'staff' };
        st.members.push(m);
        save(); emit();
        return true;
    }
    // ── 最終定位（12-22）：位置六個、每個一位、一人可以兼；招牌四個、可以疊在同一人身上。沒排過（舊存檔）＝照舊用進公司時的 m.role。
    //   m.role 還是管練課的長進；定位管的是通告分成、公演成功率、分詞的預設、星圈怎麼看。RAP 不另外加數值：唱四成五、魅三成五、跳兩成。
    const POS = [
        { k: 'mv', name: '主唱', stat: 'vocal' }, { k: 'sv', name: '副唱', stat: 'vocal' }, { k: 'md', name: '主舞', stat: 'dance' },
        { k: 'sd', name: '副舞', stat: 'dance' }, { k: 'mr', name: '主RAP', stat: 'rap' }, { k: 'sr', name: '副RAP', stat: 'rap' },
    ];
    const TITLES = [{ k: 'face', name: '門面', stat: 'charm' }, { k: 'visual', name: '視覺', stat: 'charm' }, { k: 'center', name: '中心', stat: 'charm' }, { k: 'ace', name: 'ACE', stat: 'all' }];
    const POS_TWIN = { mv: 'sv', sv: 'mv', md: 'sd', sd: 'md', mr: 'sr', sr: 'mr' };
    const posStat = (m, k) => k === 'rap' ? Math.round(m.vocal * 0.45 + m.charm * 0.35 + m.dance * 0.2) : k === 'all' ? Math.round((m.vocal + m.dance + m.charm) / 3) : m[k];
    const posTeam = () => debuted() ? team() : showTeam();
    const posBook = () => st.pos && typeof st.pos === 'object' ? st.pos : {};
    function posOf(k) { const id = posBook()[k]; return id && posTeam().some(m => m.id === id) ? id : ''; }
    const posHeld = (m, list) => m ? list.filter(p => posOf(p.k) === m.id) : [];
    // 面板沒開著、讀的是別份存檔時用這支（roleOf 只認記憶裡正開著的那份 st，那時候它可能是空的）
    function roleIn(s, m) {
        const b = s && s.pos && typeof s.pos === 'object' ? s.pos : {}, up = s && s.debut && s.debut.passed ? !m.bench : !(s && (s.lineup || []).length) || s.lineup.includes(m.id);
        const h = up ? POS.concat(TITLES).filter(p => b[p.k] === m.id).map(p => p.name) : [];
        return h.length ? h.join('・') : m.role || '';
    }
    // 給人看、給模型看的位置字樣：排過就寫定位＋招牌，沒排到的寫原本的
    function roleOf(m) { const h = posHeld(m, POS).concat(posHeld(m, TITLES)).map(p => p.name); return h.length ? h.join('・') : (m && m.role) || ''; }
    function posSet(k, id) {
        if (!POS.concat(TITLES).some(p => p.k === k) || (id && !posTeam().some(m => m.id === id))) return false;
        const b = Object.assign({}, posBook());
        if (id && b[k] !== id) { b[k] = id; const tw = POS_TWIN[k]; if (tw && b[tw] === id) delete b[tw]; } else delete b[k];   // 同一種的主和副不給同一個人
        st.pos = b; st.posW = st.week;
        save(); emit();
        return true;
    }
    // 照能力排：已經有位置的人往後讓一點，盡量每個人都分到
    function posAuto() {
        const ms = posTeam(), b = {}, n = {};
        const fill = (keys, list, cut) => keys.forEach(k => {
            const p = list.find(x => x.k === k), top = ms.filter(x => ms.length < 2 || !POS_TWIN[k] || b[POS_TWIN[k]] !== x.id).sort((x, y) => (posStat(y, p.stat) - (n[y.id] || 0) * cut) - (posStat(x, p.stat) - (n[x.id] || 0) * cut))[0];
            if (top) { b[k] = top.id; n[top.id] = (n[top.id] || 0) + 1; }
        });
        fill(['mv', 'md', 'mr', 'sv', 'sd', 'sr'], POS, 28);
        Object.keys(n).forEach(k => { n[k] = 0; });
        fill(['center', 'ace', 'face', 'visual'], TITLES, 12);
        st.pos = b; st.posW = st.week;
        save(); emit();
    }
    // 招牌集中：一個人拿三個以上，其他人的大粉會不高興（剛排的那幾週才吵）
    function titleHog() { return posTeam().length < 3 ? null : posTeam().find(m => posHeld(m, TITLES).length >= 3) || null; }
    const hogNow = () => st.week - (st.posW || 0) <= 6 ? titleHog() : null;
    // 通告分成多幾成：位置對上通告看的那項；門面、視覺和 RAP 對魅力，ACE 什麼都沾一點
    function posPerf(m, stat) {
        const h = posHeld(m, POS).concat(posHeld(m, TITLES)).map(p => p.k), has = (k) => h.includes(k);
        let v = has('ace') ? 0.05 : 0;
        if (stat === 'vocal') v += has('mv') ? 0.1 : has('sv') ? 0.05 : 0;
        else if (stat === 'dance') v += has('md') ? 0.1 : has('sd') ? 0.05 : 0;
        else v += has('face') || has('visual') ? 0.1 : has('mr') || has('sr') ? 0.05 : 0;
        return Math.min(0.15, v);
    }
    // 公演：這一項有人定位在上面，而且人在台上，成功率多 3
    const posShow = (stat) => (stat === 'vocal' ? ['mv'] : stat === 'dance' ? ['md'] : ['face', 'visual', 'center']).some(k => showTeam().some(m => m.id === posOf(k))) ? 3 : 0;
    function benchTick(rep) {
        rep.signs = []; rep.left = [];
        const h = heShe();
        trainees().filter(m => !m.lead).forEach(m => {
            const b = m.bench;
            if (b.leave) {
                if (b.ran && b.ran >= b.leave.w) { stayFor(m, STAY.solo, 12, 6); rep.notes.push(`${m.name}跑完自己的通告，決定留下來`); return; }
                if (--b.leave.left > 0) { rep.signs.push({ id: m.id, name: m.name, left: b.leave.left }); return; }
                rep.left.push(m.id);
                return;
            }
            if (b.promise || st.week < (b.hold || 0) || !(b.n >= 2 || (b.n >= 1 && st.week - b.w >= STAY.wait))) return;
            b.leave = { w: st.week, left: STAY.grace };
            rep.notes.unshift(pick(SIGNS)(m, h));
            rep.signs.push({ id: m.id, name: m.name, left: STAY.grace });
        });
        // 走的人：留一份基本資料（之後要再遇到、要演那場戲都用得到），團員心情掉、跟他熟的掉多一點
        rep.left = rep.left.map(id => {
            const m = st.members.find(x => x.id === id), g = { w: st.week };
            ['id', 'name', 'age', 'role', 'trait', 'traitKey', 'look', 'photo', 'profile', 'mood', 'trust', 'vocal', 'dance', 'charm'].forEach(k => { if (m[k] != null) g[k] = m[k]; });
            st.gone = (st.gone || []).concat([g]);
            st.members = st.members.filter(x => x.id !== id);
            st.members.forEach(x => { const rl = rels()[relKey(x.id, id)]; x.mood = clamp(x.mood - (rl && rl.v >= 30 ? 14 : 6), 0, 100); });
            rep.notes.unshift(`${g.name}離開公司了`);
            circleNote({ kind: 'leave', who: id, text: `${g.name}一直沒等到出道的位置，離開公司了` });
            return g;
        });
    }
    function makeLead(team) {
        const L = LEADS[team === 'girl' ? 'girl' : 'boy'];
        const m = makeMember(team, 'street', '主唱', []);
        const tr = TRAITS.find(t => t.key === L.traitKey) || TRAITS[0];
        return Object.assign(m, { lead: L.lead, name: L.name, age: L.age, traitKey: tr.key, trait: tr.name, note: L.note, photo: L.photo,
                                  app: Object.assign({}, L.app), profile: Object.assign({}, L.profile) });
    }
    function startGame(team) {
        st = newState();
        st.team = team === 'girl' ? 'girl' : 'boy';
        st.members = [];
        const m = makeLead(st.team);   // 開局一位（固定的主唱），其他靠星探簽
        m.signed = true; st.members.push(m);
        st.phase = 'play';
        st.scoutPool = [];
        refreshJobBoard();
        save(); emit();
    }

    // ── 通告板
    // 每週 6～7 張（上限 8）：階段 1 直接接 3＋試鏡 2（指名 0～1）、階段 2 直接接 3＋試鏡 3＋指名 1、階段 3 直接接 2＋試鏡 3＋指名 1～2（口碑 70 以上多一張）；
    //   同類型一週最多 2 張；保底一張 1 天的短通告；門檻接近現在粉絲數的那幾張比較常刷到（越早的越少）
    const BOARD_MIX = { 1: { direct: 3, audition: 2, invite: 1 }, 2: { direct: 3, audition: 3, invite: 1 }, 3: { direct: 2, audition: 3, invite: 2 } }, BOARD_MIN = 6, BOARD_MAX = 8, TYPE_MAX = 2;
    function refreshJobBoard() {
        const mix = BOARD_MIX[Math.min(3, Math.max(1, st.stage))];
        const pool = JOBS.filter(j => j.minStage <= st.stage && j.minFans <= st.fans);
        const wpick = (list) => list.map(j => [Math.random() * (1 + 2 * Math.min(1, j.minFans / Math.max(200, st.fans))), j]).sort((p, q) => q[0] - p[0]).map(p => p[1]);
        const picked = [], nType = {};
        const take = (j, extra) => { picked.push(Object.assign({ uid: uid('j_') }, j, { doneDays: 0, leftW: j.expireW, failed: false }, extra || {})); nType[j.type] = (nType[j.type] || 0) + 1; };
        const fill = (list, n) => { let k = 0; for (const j of list) { if (k >= n || picked.length >= BOARD_MAX) break; if ((nType[j.type] || 0) >= TYPE_MAX || picked.some(x => x.key === j.key)) continue; take(j); k++; } };
        const direct = wpick(pool.filter(j => j.mode === 'direct')), aud = wpick(pool.filter(j => j.mode === 'audition' && !j.only));
        fill(direct, mix.direct);
        fill(aud, mix.audition);
        // 保底一張 1 天的（直接接優先）
        if (!picked.some(x => x.days === 1)) { const one = direct.concat(aud).find(j => j.days === 1 && (nType[j.type] || 0) < TYPE_MAX && !picked.some(x => x.key === j.key)); if (one) take(one); }
        if (picked.length < BOARD_MIN) fill(direct.concat(aud), BOARD_MIN - picked.length);   // 階段 1 配比只有 5 張：補到 6
        // 指名邀請：免試、酬勞 +25%；階段 1～2 照舊（有人單項 ≥ 32 或粉絲 ≥ 120，七成機會），階段 3 一張保底、口碑 70 以上兩張；只給指名的那幾張（精品、頒獎）優先
        const star = st.members.slice().sort((a, b) => Math.max(b.vocal, b.dance, b.charm) - Math.max(a.vocal, a.dance, a.charm))[0];
        let nInv = 0;
        if (star) {
            if (st.stage >= 3) nInv = (st.rep || 0) >= 70 ? mix.invite : 1;
            else if ((st.fans >= 120 || st.members.some(m => Math.max(m.vocal, m.dance, m.charm) >= 32)) && Math.random() < 0.72) nInv = 1;
        }
        const invPool = wpick(pool.filter(j => j.only === 'invite')).concat(aud).filter(j => !picked.some(x => x.key === j.key));
        for (const base of invPool) {
            if (nInv <= 0 || picked.length >= BOARD_MAX) break;
            if ((nType[base.type] || 0) >= TYPE_MAX) continue;
            take(base, { mode: 'invite', inviteFor: star.id, inviteName: star.name, pay: Math.round(base.pay * 1.25), fans: Math.round(base.fans * 1.2), leftW: 2 });
            nInv--;
        }
        st.boardJobs = picked;
        const rt = st.redTag && st.redTag.open && st.redTag.job;   // 紅標通告留在板子上，直到接、拒或過期
        if (rt) st.boardJobs = st.boardJobs.filter(j => j.uid === rt.uid || j.key !== rt.key);   // 同一種通告不跟紅標那張並排
        if (rt && !st.boardJobs.some(j => j.uid === rt.uid)) st.boardJobs.unshift(rt);
    }
    function passRate(m, job) {
        const base = clamp(Math.round(54 + (m[job.reqStat] - job.reqVal) * 2.4 + (m.traitKey === 'stage' ? 8 : 0) + (sigOn(m, job.reqStat) ? SIG_BONUS : 0)), 18, 95);
        return clamp(Math.round(base * formMul(formOf(m))), 10, 95);   // 能力＋本週狀態：狀態差的人能力再好也會失手
    }
    function _win(job) {
        const i = st.boardJobs.findIndex(x => x.uid === job.uid);
        if (i < 0) return null;
        const won = st.boardJobs.splice(i, 1)[0];
        if (st.redTag && st.redTag.open && st.redTag.job && st.redTag.job.uid === won.uid) { st.redTag.open = false; st.redTag.taken = true; meet('liana', 6); }   // 接了紅標通告
        won.best = rand(0, Math.max(0, 6 - Math.min(won.days, 6)));   // 甲方希望週幾開拍（排得下整塊的那幾天裡抽）
        st.activeJobs.push(won);
        return won;
    }
    // 直接接或指名：免試
    function acceptJob(jobUid) {
        const job = st.boardJobs.find(x => x.uid === jobUid);
        if (!job || job.mode === 'audition') return { ok: false };
        const won = _win(job);
        save(); emit();
        return { ok: true, job: won, msg: `接下《${won.title}》` };
    }
    // 面試：style raw＝硬氣接招（口碑 +3、心情 +2）｜soft＝放軟（成功率 +8、心情 -6）
    function audition(jobUid, memberId, style) {
        const job = st.boardJobs.find(x => x.uid === jobUid), m = st.members.find(x => x.id === memberId);
        if (!job || !m || job.failed) return { ok: false };
        const soft = style === 'soft';
        const rate = clamp(passRate(m, job) + (soft ? 8 : 0), 15, 96);
        m.mood = clamp(m.mood + (soft ? -6 : 2), 0, 100);
        if (rand(1, 100) <= rate) {
            const won = _win(job);
            if (!soft) { st.rep = clamp(st.rep + 3, 0, 100); st.forum.push(`【試鏡花絮】${m.name}在《${job.title}》面試不迎合假笑，反被甲方大讚。`); }
            save(); emit();
            return { ok: true, pass: true, job: won, msg: `面試通過，${m.name}拿下《${job.title}》` };
        }
        job.failed = true;
        m.mood = clamp(m.mood - 6, 0, 100);
        save(); emit();
        return { ok: true, pass: false, msg: `${m.name}沒拿到《${job.title}》，還可以帶資進組` };
    }
    // 帶資進組：能力夠＝精準投資（口碑 +4）｜不夠＝皇族爭議（隊友心情 -12、口碑 -8）
    function pushIn(jobUid, memberId) {
        const job = st.boardJobs.find(x => x.uid === jobUid), m = st.members.find(x => x.id === memberId);
        if (!job || !m || !job.pushCost || st.money < job.pushCost) return { ok: false };
        const royal = m[job.reqStat] < job.reqVal;
        st.money -= job.pushCost;
        const won = _win(job);
        won.pushTag = royal ? 'royal' : 'invest';
        if (royal) {
            st.rep = clamp(st.rep - 8, 0, 100);
            st.members.forEach(x => { if (x !== m) x.mood = clamp(x.mood - 12, 0, 100); });
            st.forum.push(`【論壇爆帖】${m.name}${STAT_NAME[job.reqStat]}才 ${m[job.reqStat]} 就帶資空降《${job.title}》，隊友粉絲連夜開撕。`);
        } else {
            st.rep = clamp(st.rep + 4, 0, 100);
            st.forum.push(`【熱搜好評】VGB 砸資源推實力派${m.name}上《${job.title}》，路人說這才叫精準投資。`);
        }
        save(); emit();
        return { ok: true, royal, job: won, msg: royal ? `帶資進組成功，但引來「皇族」爭議：隊友心情 -12、口碑 -8` : `精準投資，${m.name}拿下《${job.title}》，口碑 +4` };
    }

    // ── 排課
    function slotCost(sid) {
        const b = SLOTS[sid];
        return st.stage < 3 && b.kind === 'train' ? 80 : b.cost;
    }
    const slotSta = (m, b) => b.sta < 0 && m.traitKey === 'stamina' ? Math.round(b.sta * 0.75) : b.sta;
    const WORK_STA = { demo_rec: -14, mv_shoot: -16, music_show: -12 };
    function brushes() {
        const list = Object.values(SLOTS).map(s => {
            const cost = slotCost(s.id);
            return { id: s.id, name: s.name, icon: s.icon, kind: s.kind, sub: cost ? '-' + cost : '免費' };
        });
        const dq = demoCur();
        if (dq) list.push({ id: 'demo_rec', name: '錄 Demo', icon: 'fa-sliders', kind: 'demo', sub: `${dq.doneDays}/${dq.needDays} 天` });
        const mv = mvCur();
        if (mv) list.push({ id: 'mv_shoot', name: '拍 MV', icon: 'fa-video', kind: 'demo', sub: `${mv.doneDays}/${mv.needDays} 天` });
        return list;
    }
    // ── 首張單曲、MV（12-10）：抽屜挑一首主打（st.demo.song）＋最多兩首 B 面（st.demo.bside，存歌 id）＝首張單曲；
    //   主打定了課表就多一格「拍 MV」，排滿 MV_NEED 格拍完（照那天上場的人跳舞和魅力加品質），存在 st.demo.mvs[主打的歌 id]，錄音室 CD 盒看得到。
    //   換主打＝新的主打可以再拍一支，舊的那支留著。MV 拍好算進出道公演（showRate）
    const MV_NEED = 2, MV_COST = 300, MV_BASE = 30, BSIDE_MAX = 2;
    function mvMap() { if (!st.demo.mvs || typeof st.demo.mvs !== 'object') st.demo.mvs = {}; return st.demo.mvs; }
    function mvOf(songId) { return songId ? mvMap()[songId] || null : null; }
    function mvCur() {
        const main = st && st.demo && st.demo.song;
        if (!main || !main.id) return null;
        const mv = mvOf(main.id);
        if (mv && mv.state === 'done') return null;
        return mv || (mvMap()[main.id] = { songId: main.id, title: main.title || '', state: 'rec', doneDays: 0, needDays: MV_NEED, q: MV_BASE, grade: '', center: '', at: 0 });
    }
    // MV 劇本（12-10）：拍之前叫一通模型寫的小劇場（開頭、間奏、結尾插幾個短鏡頭），存在那支 MV 上，看 MV 時演。
    //   shots：[{ at: 'in'|'br'|'out', who: [團員 id], act: 'idle'|'phone'|'walk', mood, line }]；拍完也能換（只是換劇本，品質不動）
    function mvSetStory(songId, story) {
        const mv = mvOf(songId) || (st.demo.song && st.demo.song.id === songId ? mvCur() : null);
        if (!mv || !story) return null;
        mv.story = story; save(); emit();
        return mv;
    }
    // 掌鏡（12-10；12-11 起整首都能拍）：拍下的鏡頭存 mv.cam（格式見 os_raw_mv.js，成品 MV 照它動）；拍完前第一次拍照框得準不準加品質（每支一次）
    function mvSetCam(songId, cam, bonus) {
        const mv = mvOf(songId);
        if (!mv || !cam) return null;
        mv.cam = cam;
        if (!mv.camBonus && mv.state !== 'done' && bonus > 0) { mv.camBonus = bonus; mv.q = clamp(mv.q + bonus, 0, 100); }
        save(); emit();
        return mv;
    }
    // 走位編排（12-11）：她排的走位、每段鏡頭、MV 場景存 mv.block（格式見 os_raw_mvblock.js）；走位分換算的品質（最多 +10）跟掌鏡一樣每支一次、拍好前才加
    function mvSetBlock(songId, block, bonus) {
        const mv = mvOf(songId) || (st.demo.song && st.demo.song.id === songId ? mvCur() : null);
        if (!mv || !block) return null;
        mv.block = block;
        let added = 0;
        if (!mv.blockBonus && mv.state !== 'done' && bonus > 0) { added = mv.blockBonus = clamp(Math.round(bonus), 0, 10); mv.q = clamp(mv.q + added, 0, 100); }
        save(); emit();
        return { mv, added };
    }
    // 編舞（12-11）：主歌／副歌／橋段各一段四拍，存 mv.dance（格式見 os_raw_dance.js）；不加品質，改了就照新的跳
    function mvSetDance(songId, dance) {
        const mv = mvOf(songId) || (st.demo.song && st.demo.song.id === songId ? mvCur() : null);
        if (!mv || !dance) return null;
        if (Object.keys(dance).length) mv.dance = dance; else delete mv.dance;
        save(); emit();
        return mv;
    }
    // MV 風格（12-11）：stage＝舞台跳舞（預設）、life＝生活版（字卡＋角色生活互動，劇本 mv.life 一通模型寫）、photo＝立繪＋字卡（不叫模型）
    const MV_STYLES = ['stage', 'life', 'photo'];
    function mvSetStyle(songId, style) {
        const mv = mvOf(songId) || (st.demo.song && st.demo.song.id === songId ? mvCur() : null);
        if (!mv || !MV_STYLES.includes(style)) return null;
        if (style === 'stage') delete mv.style; else mv.style = style;
        save(); emit();
        return mv;
    }
    function mvSetLife(songId, life) {
        const mv = mvOf(songId) || (st.demo.song && st.demo.song.id === songId ? mvCur() : null);
        if (!mv) return null;
        if (life && Array.isArray(life.scenes) && life.scenes.length) mv.life = life; else delete mv.life;
        save(); emit();
        return mv;
    }
    function bsides() { if (!Array.isArray(st.demo.bside)) st.demo.bside = []; return st.demo.bside; }
    // 放上／拿下 B 面：主打那首不能當 B 面；滿了回 false
    function setBside(songId, on) {
        const b = bsides(), main = st.demo.song;
        if (on) {
            if (main && main.id === songId) return false;
            if (workOfSong(songId)) return false;   // 發過的歌不再收進新的一張
            if (b.includes(songId)) return true;
            if (b.length >= BSIDE_MAX) return false;
            b.push(songId);
        } else st.demo.bside = b.filter(x => x !== songId);
        save(); emit();
        return true;
    }
    // ── 定裝（12-10）：六張舞台裝卡挑一張，全團換上（頭髮、臉、膚色不動，只換衣服）；MV、公演、小卡都穿這套。
    //   一張卡＝一個概念＋一組顏色，每個人穿的款式不一樣（現實的團體定裝是同色系、各自不同件）：boy／girl 各一串搭法 looks，
    //   中心位拿第一套（最華麗）再多一個亮色，其他人照順序拿剩下的；「換個搭法」＝st.demo.cosSeed 加一，其他人輪換。
    //   衣服全是衣櫥現成的樣板（ember-runtime 的 templates：上衣／外套／下身／鞋）＋顏色，交給角色的 restyle（約 0.1 秒、不重做角色包）。
    //   accent＝中心位那件的亮色，套在最外面那件（有外套套外套，沒有套上衣）。沒挑＝穿平常的衣服
    const L4 = (top, outer, bottom, shoes, colors) => ({ top, outer, bottom, shoes, colors });
    const COSTUMES = [
        { k: 'suit', en: 'black and gold tailored suits', name: '黑金西裝', sub: '三件式・金色重點', dots: ['#1b1b22', '#c9a04a', '#f4efe6'], accent: '#c9a04a',
          boy: [L4('shirt', 'suit3', 'brown', 'blackshoe', { top: '#f4efe6', outer: '#1b1b22', bottom: '#1b1b22', shoes: '#1b1b22' }),
                L4('lorde', 'none', 'brown', 'lorde', { top: '#1b1b22', bottom: '#1b1b22' }),
                L4('shirt', 'leathervest', 'brown', 'blackshoe', { top: '#f4efe6', outer: '#1b1b22', bottom: '#1b1b22', shoes: '#1b1b22' }),
                L4('tee-v', 'blazer', 'brown', 'blackshoe', { top: '#1b1b22', outer: '#1b1b22', bottom: '#2a2a33', shoes: '#1b1b22' }),
                L4('shirt', 'none', 'brown', 'lorde', { top: '#1b1b22', bottom: '#f4efe6' })],
          girl: [L4('shirt', 'suit3', 'pencil', 'maryjane', { top: '#f4efe6', outer: '#1b1b22', bottom: '#1b1b22', shoes: '#1b1b22' }),
                L4('lorde', 'none', 'pleat', 'blackboot', { top: '#1b1b22', bottom: '#1b1b22', shoes: '#1b1b22' }),
                L4('shirt', 'leathervest', 'brown', 'blackshoe', { top: '#f4efe6', outer: '#1b1b22', bottom: '#1b1b22', shoes: '#1b1b22' }),
                L4('tee-v', 'blazer', 'pencil', 'maryjane', { top: '#1b1b22', outer: '#1b1b22', bottom: '#2a2a33', shoes: '#1b1b22' }),
                L4('shirt', 'tweed', 'navyskirt', 'maryjane', { top: '#f4efe6', outer: '#1b1b22', bottom: '#1b1b22', shoes: '#1b1b22' })] },
        { k: 'white', en: 'pure white debut uniforms with gold details', name: '白色制服', sub: '純白・出道舞台', dots: ['#f4efe6', '#d9d4cc', '#e8c26a'], accent: '#e8c26a',
          boy: [L4('blueshirt', 'blazer', 'brown', 'lorde', { top: '#f4efe6', outer: '#f4efe6', bottom: '#f4efe6', shoes: '#f4efe6' }),
                L4('shirt', 'suit3', 'brown', 'blackshoe', { top: '#ebe6dc', outer: '#f4efe6', bottom: '#f4efe6', shoes: '#f4efe6' }),
                L4('knit', 'creamcrop', 'culottes', 'sneaker', { top: '#f4efe6', outer: '#ebe6dc', bottom: '#d9d4cc', shoes: '#f4efe6' }),
                L4('sweatervest', 'none', 'brown', 'burgundy', { top: '#ebe6dc', bottom: '#f4efe6', shoes: '#d9d4cc' }),
                L4('shirt', 'none', 'shorts', 'lorde', { top: '#f4efe6', bottom: '#d9d4cc', shoes: '#f4efe6' })],
          girl: [L4('blueshirt', 'blazer', 'navyskirt', 'maryjane', { top: '#f4efe6', outer: '#f4efe6', bottom: '#f4efe6', shoes: '#f4efe6' }),
                L4('bridal', 'tweed', 'pleat', 'maryjane', { top: '#f4efe6', outer: '#ebe6dc', bottom: '#f4efe6', shoes: '#f4efe6' }),
                L4('pinafore', 'none', 'navyskirt', 'maryjane', { top: '#ebe6dc', bottom: '#f4efe6', shoes: '#f4efe6' }),
                L4('knit', 'creamcrop', 'puffy', 'sneaker', { top: '#f4efe6', outer: '#ebe6dc', bottom: '#d9d4cc', shoes: '#f4efe6' }),
                L4('shirt', 'none', 'brown', 'lorde', { top: '#f4efe6', bottom: '#d9d4cc', shoes: '#f4efe6' })] },
        { k: 'street', en: 'streetwear: hoodies, cargo pants, sneakers, charcoal and grey with a red accent', name: '街頭', sub: '帽 T・工作褲・球鞋', dots: ['#2b2f3a', '#8a8f99', '#c0392b'], accent: '#c0392b',
          boy: [L4('hoodie', 'none', 'cargo', 'sneaker', { top: '#2b2f3a', bottom: '#8a8f99', shoes: '#f4efe6' }),
                L4('tee-round', 'overshirt', 'ripped', 'sneaker', { top: '#f4efe6', outer: '#2b2f3a', shoes: '#2b2f3a' }),
                L4('tee-v', 'anorak', 'cargo', 'workboot', { top: '#2b2f3a', outer: '#8a8f99', bottom: '#2b2f3a' }),
                L4('varsity', 'none', 'shorts', 'sneaker', { top: '#2b2f3a', bottom: '#8a8f99', shoes: '#f4efe6' }),
                L4('tee-round', 'chorejacket', 'coverallpants', 'blackboot', { top: '#8a8f99', outer: '#2b2f3a', bottom: '#2b2f3a' })],
          girl: [L4('hoodie', 'none', 'cargo', 'sneaker', { top: '#2b2f3a', bottom: '#8a8f99', shoes: '#f4efe6' }),
                L4('tee-round', 'overshirt', 'shorts', 'sneaker', { top: '#f4efe6', outer: '#2b2f3a', bottom: '#2b2f3a', shoes: '#2b2f3a' }),
                L4('tee-v', 'anorak', 'pleat', 'blackboot', { top: '#2b2f3a', outer: '#8a8f99', bottom: '#2b2f3a' }),
                L4('varsity', 'none', 'ripped', 'sneaker', { top: '#2b2f3a', shoes: '#f4efe6' }),
                L4('tee-round', 'bikercrop', 'cargo', 'workboot', { top: '#8a8f99', outer: '#2b2f3a', bottom: '#2b2f3a' })] },
        { k: 'rock', en: 'black leather and ripped denim rock look with a wine-red accent', name: '皮衣搖滾', sub: '黑皮夾克・破牛仔', dots: ['#1d1d22', '#3b4a6b', '#7a1f2b'], accent: '#7a1f2b',
          boy: [L4('tee-v', 'bikercrop', 'ripped', 'blackboot', { top: '#2b2f3a', outer: '#1d1d22', shoes: '#1d1d22' }),
                L4('tee-round', 'leathervest', 'ripped', 'blackboot', { top: '#1d1d22', outer: '#1d1d22', shoes: '#1d1d22' }),
                L4('shirt', 'bikercrop', 'brown', 'blackboot', { top: '#3b4a6b', outer: '#1d1d22', bottom: '#1d1d22', shoes: '#1d1d22' }),
                L4('tee-v', 'none', 'ripped', 'workboot', { top: '#1d1d22', shoes: '#1d1d22' }),
                L4('tee-round', 'overshirt', 'brown', 'blackboot', { top: '#1d1d22', outer: '#3b4a6b', bottom: '#1d1d22', shoes: '#1d1d22' })],
          girl: [L4('tee-v', 'bikercrop', 'pleat', 'blackboot', { top: '#2b2f3a', outer: '#1d1d22', bottom: '#1d1d22', shoes: '#1d1d22' }),
                L4('tee-round', 'leathervest', 'ripped', 'blackboot', { top: '#1d1d22', outer: '#1d1d22', shoes: '#1d1d22' }),
                L4('shirt', 'bikercrop', 'pencil', 'blackboot', { top: '#3b4a6b', outer: '#1d1d22', bottom: '#1d1d22', shoes: '#1d1d22' }),
                L4('tee-v', 'none', 'shorts', 'blackboot', { top: '#1d1d22', bottom: '#3b4a6b', shoes: '#1d1d22' }),
                L4('tee-round', 'overshirt', 'ripped', 'workboot', { top: '#1d1d22', outer: '#3b4a6b' })] },
        { k: 'prep', en: 'navy preppy school look: sweater vests, ties, loafers, with a violet accent', name: '學院風', sub: '毛衣背心・領帶・樂福鞋', dots: ['#2b3a5a', '#f4efe6', '#8a5ad6'], accent: '#8a5ad6',
          boy: [L4('sweatervest', 'none', 'brown', 'burgundy', { bottom: '#2b3a5a', shoes: '#4a2a22' }),
                L4('blueshirt', 'blazer', 'brown', 'burgundy', { outer: '#2b3a5a', bottom: '#2b3a5a', shoes: '#4a2a22' }),
                L4('cardigan', 'none', 'shorts', 'lorde', { top: '#2b3a5a', bottom: '#2b3a5a' }),
                L4('blueshirt', 'none', 'shorts', 'burgundy', { bottom: '#2b3a5a', shoes: '#4a2a22' }),
                L4('knit', 'none', 'brown', 'burgundy', { top: '#f4efe6', bottom: '#2b3a5a', shoes: '#4a2a22' })],
          girl: [L4('sweatervest', 'none', 'navyskirt', 'burgundy', { shoes: '#4a2a22' }),
                L4('pinafore', 'none', 'navyskirt', 'maryjane', { top: '#2b3a5a', bottom: '#2b3a5a' }),
                L4('blueshirt', 'blazer', 'pleat', 'burgundy', { outer: '#2b3a5a', bottom: '#2b3a5a', shoes: '#4a2a22' }),
                L4('cardigan', 'none', 'navyskirt', 'maryjane', { top: '#2b3a5a' }),
                L4('knit', 'none', 'burgundyskirt', 'burgundy', { top: '#f4efe6', bottom: '#2b3a5a', shoes: '#4a2a22' })] },
        { k: 'pastel', en: 'soft pastel pink and lilac knits and cropped jackets', name: '粉彩夢', sub: '針織・短外套・淺色', dots: ['#f3d4dc', '#d9d2e8', '#e48aa8'], accent: '#e48aa8',
          boy: [L4('knit', 'creamcrop', 'culottes', 'sneaker', { top: '#f3d4dc', outer: '#f4efe6', bottom: '#d9d2e8', shoes: '#f4efe6' }),
                L4('tee-round', 'rosecardi', 'brown', 'sneaker', { top: '#f4efe6', outer: '#d9d2e8', bottom: '#f4efe6', shoes: '#f4efe6' }),
                L4('shirt', 'tweed', 'shorts', 'sneaker', { top: '#d9d2e8', outer: '#f3d4dc', bottom: '#f4efe6', shoes: '#f4efe6' }),
                L4('cardigan', 'none', 'culottes', 'sneaker', { top: '#d9d2e8', bottom: '#f3d4dc', shoes: '#f4efe6' }),
                L4('knit', 'none', 'brown', 'sneaker', { top: '#d9d2e8', bottom: '#f4efe6', shoes: '#f3d4dc' })],
          girl: [L4('knit', 'creamcrop', 'puffy', 'maryjane', { top: '#f3d4dc', outer: '#f4efe6', bottom: '#d9d2e8', shoes: '#f4efe6' }),
                L4('bridal', 'rosecardi', 'pleat', 'maryjane', { top: '#f4efe6', outer: '#d9d2e8', bottom: '#f3d4dc', shoes: '#f4efe6' }),
                L4('tee-round', 'tweed', 'culottes', 'sneaker', { top: '#f4efe6', outer: '#f3d4dc', bottom: '#d9d2e8', shoes: '#f4efe6' }),
                L4('pinafore', 'none', 'puffy', 'maryjane', { top: '#d9d2e8', bottom: '#d9d2e8', shoes: '#f4efe6' }),
                L4('cardigan', 'none', 'navyskirt', 'sneaker', { top: '#f3d4dc', bottom: '#f4efe6', shoes: '#f4efe6' })] },
    ];
    // 給定裝照那通（英文）：衣櫥樣板 id → 怎麼講；顏色照 hex 寫
    const PIECE_EN = {
        shirt: 'dress shirt', lorde: 'black tailcoat jacket', 'tee-v': 'V-neck T-shirt', 'tee-round': 'crew-neck T-shirt', blueshirt: 'shirt with a necktie', sweatervest: 'sweater vest over a shirt with a necktie',
        knit: 'chunky knit sweater', hoodie: 'hoodie', varsity: 'varsity jacket', cardigan: 'buttoned cardigan', bridal: 'strapless top', pinafore: 'pinafore top with a bow',
        suit3: 'three-piece suit jacket with waistcoat', leathervest: 'leather vest', blazer: 'blazer', tweed: 'cropped tweed jacket', creamcrop: 'cropped jacket', overshirt: 'open overshirt',
        anorak: 'anorak jacket', chorejacket: 'chore jacket', bikercrop: 'cropped leather biker jacket', rosecardi: 'open long cardigan',
        brown: 'tailored trousers', shorts: 'shorts', culottes: 'wide cropped trousers', ripped: 'ripped jeans', cargo: 'cargo pants', coverallpants: 'work pants', navyskirt: 'pleated skirt',
        pleat: 'ruffled mini skirt', pencil: 'pencil skirt', puffy: 'puffy mini skirt', burgundyskirt: 'long skirt',
        blackshoe: 'black dress shoes', burgundy: 'loafers', sneaker: 'sneakers', blackboot: 'black ankle boots', workboot: 'work boots', maryjane: 'Mary Jane shoes',
    };
    function costumeDesc(memberId, centerId) {
        const o = costumeOf(memberId, centerId);
        if (!o) return '';
        const one = (slot, id) => { if (!id || id === 'none') return ''; const c = o.colors[slot]; return (c ? c + ' ' : '') + (PIECE_EN[id] || id); };
        return [one('top', o.top), one('outer', o.outer) && 'over it ' + one('outer', o.outer), one('bottom', o.bottom), one('shoes', o.shoes)].filter(Boolean).join(', ');
    }
    // 定裝照存哪：st.demo.fit＝{ k 哪張卡, seed 那時的搭法, at, keys:{ 團員 id: 圖 key } }
    function setFit(keys) { const c = costume(); if (!c) return null; st.demo.fit = { k: c.k, seed: st.demo.cosSeed | 0, at: Date.now(), keys: Object.assign({}, keys) }; save(); emit(); return st.demo.fit; }
    function fitOf() { const f = st.demo && st.demo.fit, c = costume(); return f && c && f.k === c.k ? Object.assign({ stale: (f.seed | 0) !== (st.demo.cosSeed | 0) }, f) : null; }
    function costume() { const k = st && st.demo && st.demo.costume; return COSTUMES.find(c => c.k === k) || null; }
    function setCostume(k) { st.demo.costume = COSTUMES.some(c => c.k === k) ? k : null; save(); emit(); return costume(); }
    // 換個搭法：中心位那套不變，其他人輪換
    // 小卡（12-10）：首張單曲的小卡，每人一張，穿定裝。錄音室「小卡」那頁拍：GPT 畫（一通四張，存 raw_card_<id>）或用小人拍（不花錢、現場畫）。
    //   st.demo.cards＝{ mode 'gpt'|'doll', k 那時的舞台裝, at, keys:{ 團員 id: 圖 key } }；第一次出小卡漲一點個人粉（顏粉）、星圈記一筆（想要他個人周邊、全團一起的大粉會滿足）
    // 實體 CD（12-10）：首張單曲壓片發行，畫面照 Nova 的錄音室控音台小樣（定價→驗貨→發行→首週戰報，os_raw_release.js）。
    //   三種版本、宣傳方案、銷量公式照小樣（PACKS／PROMOS、185×品質×話題×宣傳×價格彈性），這邊多算：基數照團的粉絲數、品質照主打分數和 MV 評級、
    //   唱片行和通路抽成（CD_CHANNEL_CUT），公司實拿進帳本；新粉絲加進全團和每個人（音樂粉）、星圈記一筆、八卦板一則、這週週報一句。一張單曲只發一次。
    const CD_PACKS = [
        { id: 'jewel', name: '平裝塑膠殼', cost: 45, hype: 1.0, tier: 1, incl: 'CD 盒・歌詞紙・隨機 1 張小卡', cards: 1 },
        { id: 'photobook', name: '精裝寫真盒', cost: 110, hype: 1.32, tier: 2, incl: '64P 寫真冊・隨機 2 卡・海報・貼紙', cards: 2 },
        { id: 'holo', name: '限量周邊禮盒', cost: 180, hype: 1.68, tier: 3, incl: '磁吸禮盒・全員卡整套・立牌・特典', cards: 0 },
    ];
    const CD_PROMOS = [
        { id: 'free', name: '徒步區發傳單＋官帳預熱', cost: 0, mult: 1.0, desc: '零成本靠成員刷臉，穩健起量' },
        { id: 'poster', name: '街區海報＋唱片行試聽角', cost: 300, mult: 1.45, desc: '精準吸引獨立音樂聽眾' },
        { id: 'ads', name: '全網短影音推流投放', cost: 800, mult: 2.1, desc: '高預算衝榜，放大首週聲量' },
    ];
    const CD_CHANNEL_CUT = 0.75, CD_PRICE = [80, 450];   // 公司實拿兩成五（唱片行、通路、壓片廠拿走其餘）：開局帳上 ℛ15000、一週開銷約 ℛ1700，首張平常發一次約進帳 ℛ4000～8000
    // 小卡材質（12-11）：小卡頁挑，錢和效果算進實體 CD：每盒成本加 cost、話題乘 hype；盒裡幾張照 CD_PACKS.cards（0＝全員整套）
    const CARD_MATS = [
        { id: 'matte', name: '霧面', cost: 0, hype: 1.0 },
        { id: 'gloss', name: '亮面', cost: 5, hype: 1.03 },
        { id: 'glitter', name: '閃粉', cost: 10, hype: 1.06 },
        { id: 'holo', name: '雷射', cost: 15, hype: 1.1 },
    ];
    function cardMat() { const c = cardsOf(); return CARD_MATS.find(m => m.id === (c && c.mat)) || CARD_MATS[1]; }
    function setCardMat(id) { const c = cardsOf(), m = CARD_MATS.find(x => x.id === id); if (!c || !m) return null; c.mat = m.id; save(); emit(); return m; }
    function cdUnitCost(pack) { return pack.cost + (cardsOf() ? cardMat().cost : 0); }
    function cdCardsPer(pack) { return pack.cards || team().length; }
    function releaseOf() { const r = st.demo && st.demo.release; return r && r.at ? r : null; }
    // 第幾張（12-14）：發完的收在 st.works，正在做的是下一張
    function workNo() { return (Array.isArray(st.works) ? st.works.length : 0) + 1; }
    function workName(no) { const n = no || workNo(); return n === 1 ? '首張單曲' : `第 ${n} 張單曲`; }
    // 這首歌屬於哪一張發完的（主打或 B 面）：回那筆作品；還在做的這張、沒用過的回 null
    function workOfSong(songId) { return songId && Array.isArray(st.works) ? st.works.find(w => (w.song && w.song.id === songId) || (w.bside || []).includes(songId)) || null : null; }
    // 準備下一張：這張要發過 CD 才能收（主打、B 面、定裝、小卡、CD 戰報、公演成績搬進 st.works），st.demo 換空的一張；
    //   抽屜 songs、錄音佇列 queue、MV（mvs 照歌 id 存）、Demo 定稿那幾個旗子留著
    function nextWork() {
        const d = st.demo, main = d.song, rel = releaseOf();
        if (!main || !rel) return { ok: false, why: main ? '這張還沒發 CD' : '這張還沒有主打' };
        const mv = mvOf(main.id);
        st.works.push({ no: workNo(), title: rel.title || main.title || '', song: main, bside: bsides().slice(), grade: d.grade || '',
            costume: d.costume || null, cosSeed: d.cosSeed | 0, fit: d.fit || null, cards: d.cards || null, release: rel,
            mv: mv ? { state: mv.state, grade: mv.grade || '' } : null, show: d.show || null, week: st.week });
        d.song = null; d.grade = ''; d.bside = []; d.costume = null; d.cosSeed = 0; d.fit = null; d.cards = null; d.release = null; d.show = null;
        circleNote({ kind: 'work', text: `開始準備${workName()}` });
        save(); emit();
        return { ok: true, no: workNo() };
    }
    // 算一次（畫面預覽也用）：quality＝主打分數（50 分＝1 倍）＋MV 評級；base＝185 起跳、粉絲多賣得多
    function cdForecast(packId, price, promoId) {
        const pack = CD_PACKS.find(p => p.id === packId) || CD_PACKS[1], promo = CD_PROMOS.find(p => p.id === promoId) || CD_PROMOS[0];
        const main = st.demo.song, mv = main ? mvOf(main.id) : null;
        const songQ = main && typeof main.score === 'number' ? main.score : 60;
        const mvB = mv && mv.state === 'done' ? ({ S: 0.3, A: 0.2, B: 0.1 }[mv.grade] || 0.05) : 0;
        const qualityMult = Math.max(0.6, 1 + (songQ - 50) / 100 + mvB);
        const base = 185 * Math.max(0.4, Math.min(1.8, 0.4 + st.fans / 1000));   // 粉絲 600 人＝小樣的 185 張起跳
        price = clamp(Math.round(Number(price) || 180), CD_PRICE[0], CD_PRICE[1]);
        const unit = cdUnitCost(pack), mat = cardsOf() ? cardMat() : null;
        const elasticity = Math.max(0.35, 1.8 - (price / Math.max(40, unit)) * 0.42);
        const alb = albumOf() && pack.tier >= 2 ? ALBUM_HYPE : 1;   // 精裝、限量版多收專輯視覺照兩張
        const sales = Math.max(50, Math.round(base * qualityMult * pack.hype * (mat ? mat.hype : 1) * alb * promo.mult * elasticity));
        const gross = sales * (price - unit);
        const net = Math.round(gross * (1 - CD_CHANNEL_CUT)) - promo.cost;
        const newFans = Math.round(sales * 0.42);
        const grade = sales >= 460 ? 'S' : sales >= 280 ? 'A' : 'B';
        return { pack, promo, price, sales, gross, net, newFans, grade, qualityMult: +qualityMult.toFixed(2), mvB, unit, mat, cardsPrinted: mat ? sales * cdCardsPer(pack) : 0, album: alb > 1 };
    }
    function releaseCd(packId, price, promoId) {
        const main = st.demo.song;
        if (!main || releaseOf()) return { ok: false, why: releaseOf() ? '這張單曲已經發行過了' : '還沒有主打' };
        const f = cdForecast(packId, price, promoId);
        if (st.money < f.promo.cost) return { ok: false, why: `帳上不夠付宣傳費（要 ℛ${f.promo.cost}）` };
        st.money += f.net;
        st.fans += f.newFans;
        const per = Math.round(f.newFans * PERSONAL_SHARE / Math.max(1, team().length));
        team().forEach(m => addFans(m, 'music', per));
        const title = main.title || workName();
        st.demo.release = { songId: main.id, title, pack: f.pack.id, price: f.price, promo: f.promo.id, sales: f.sales, net: f.net, fans: f.newFans, grade: f.grade, week: st.week, at: Date.now(), noted: false, mat: f.mat ? f.mat.id : '', cardsPrinted: f.cardsPrinted };
        circleNote({ kind: 'cd', text: `${workName()}《${title}》實體 CD 首週賣了 ${f.sales} 張`, whoAll: team().map(m => m.id) });
        if (workNo() > 1) trainees().forEach(m => { const b = m.bench; b.n = (b.n | 0) + 1; if (b.promise && b.promise <= workNo()) { delete b.promise; b.broke = true; m.trust = clamp((m.trust != null ? m.trust : 60) - 8, 0, 100); } });   // 這張也沒輪到他
        promoStart(title);   // 下週起打歌
        st.forum.push(`【唱片行】素顏企劃${workName()}《${title}》${f.pack.name}首週 ${f.sales} 張，${f.grade === 'S' ? '小唱片行一度斷貨' : f.grade === 'A' ? '獨立榜上看得到名字' : '有人在問什麼時候補貨'}。`);
        save(); emit();
        return { ok: true, release: st.demo.release, forecast: f };
    }
    function cardsOf() { const c = st.demo && st.demo.cards; return c && c.at ? c : null; }
    function setCards(mode, keys) {
        const old = cardsOf(), first = !old;
        st.demo.cards = { mode: mode === 'gpt' ? 'gpt' : 'doll', k: (costume() || {}).k || '', at: Date.now(), keys: Object.assign({}, keys || {}), notes: Object.assign({}, (old && old.notes) || {}) };   // 背面的話換照片不丟
        if (old && old.al) st.demo.cards.al = old.al;   // 專輯視覺照另外拍（重拍小卡、大照沒拍成也不丟）
        if (first && team().length) {
            team().forEach(m => addFans(m, 'face', 25));
            st.fans += 15 * team().length;
            circleNote({ kind: 'card', text: workName() + '的小卡出了', whoAll: team().map(m => m.id) });
        }
        save(); emit();
        return { first, cards: st.demo.cards };
    }
    // 小卡背面的話（12-11）：每人一段手寫給粉絲的話＋簽名＋小塗鴉，模型寫（拍小卡那通之後順便一通、缺的人按「補寫背面」一通）
    //   存 st.demo.cards.notes[id] = { text, sign, doodle }
    const CARD_DOODLES = ['heart', 'star', 'smile', 'note', 'sun', 'none'];
    function cardNotes() { const c = cardsOf(); return (c && c.notes) || {}; }
    function cardNotesMissing() { const n = cardNotes(); return team().filter(m => !(n[m.id] && n[m.id].text)).map(m => m.id); }
    function setCardNotes(map) {
        const c = cardsOf();
        if (!c) return null;
        c.notes = Object.assign({}, c.notes || {});
        Object.keys(map || {}).forEach(id => {
            const x = map[id];
            if (!x || !x.text || !team().some(m => m.id === id)) return;
            c.notes[id] = { text: String(x.text).slice(0, 120), sign: String(x.sign || '').slice(0, 16), doodle: CARD_DOODLES.includes(x.doodle) ? x.doodle : 'none' };
        });
        save(); emit();
        return c.notes;
    }
    // 專輯視覺照（12-13）：小卡桌上多兩張、比小卡大一號的橫照——團體明信片（全員穿定裝站一起，像專輯封底）、主題視覺照（照這首歌的意境拍的概念照）。
    //   跟小卡同兩種拍法：GPT（兩張一通，存 raw_al_group／raw_al_theme）或小人拍（主打 MV 的舞台場景擺全員，現場畫）。
    //   存在小卡同一筆：st.demo.cards.al＝{ mode, at, keys:{ group, theme }, notes:{ group:{ line, signs:{ 團員 id: 簽名 } }, theme:{ line } } }；舊存檔沒有＝沒拍過，照常玩
    //   用處：實體 CD 精裝寫真盒、限量禮盒多收這兩張（cdForecast 首週 ×ALBUM_HYPE）；第一次出星圈記一筆（kind postcard，全團的大粉會滿足）
    const ALBUM_HYPE = 1.05;   // 精裝、限量版多兩張大照：首週話題小加一點（材質最好的雷射小卡是 ×1.1，這兩張不該壓過它）
    function albumOf() { const c = cardsOf(); return c && c.al && c.al.at ? c.al : null; }
    function setAlbum(mode, keys) {
        const c = cardsOf();
        if (!c) return null;
        const old = albumOf(), first = !old;
        c.al = { mode: mode === 'gpt' ? 'gpt' : 'doll', at: Date.now(), keys: Object.assign({}, keys || {}), notes: Object.assign({}, (old && old.notes) || {}) };   // 背面的話換照片不丟
        if (first && st.members.length) {
            st.fans += 5 * st.members.length;
            const main = st.demo.song;
            circleNote({ kind: 'postcard', text: `《${(main && main.title) || '首張單曲'}》的團體明信片和主題照出了：全員穿舞台裝站在一起`, whoAll: st.members.map(m => m.id) });
        }
        save(); emit();
        return { first, al: c.al };
    }
    // 背面：團體明信片＝全員各簽一個名＋一句團體的話；主題照＝一句歌詞或概念短句
    function setAlbumNotes(n) {
        const a = albumOf();
        if (!a || !n) return null;
        a.notes = Object.assign({}, a.notes || {});
        if (n.group && (n.group.line || n.group.signs)) {
            const signs = {};
            Object.keys(n.group.signs || {}).forEach(id => { if (st.members.some(m => m.id === id)) signs[id] = String(n.group.signs[id] || '').slice(0, 16); });
            a.notes.group = { line: String(n.group.line || '').slice(0, 60), signs };
        }
        if (n.theme && n.theme.line) a.notes.theme = { line: String(n.theme.line).slice(0, 60) };
        save(); emit();
        return a.notes;
    }
    // 給模型的事實（中文）：這張單曲、每個人是誰、在主打唱了多少、跟其他人現在怎樣、最近發生的事
    // 宿舍值日表（12-13）：一天一位照名單輪（週日也輪：放假待在宿舍最久、最需要有人收）；名單存 st.duty.order（新簽的人排最後、走了的拿掉），
    //   哪天輪誰＝(第幾週×7＋星期幾) 對名單取餘數，同一天重開不變。值日的人收拾加成高（os_raw_rooms.js 放進 room.duty 給 NpcLife）
    function dutyOrder() {
        st.duty = st.duty && Array.isArray(st.duty.order) ? st.duty : { order: [] };
        const ids = st.members.map(m => m.id);
        st.duty.order = st.duty.order.filter(id => ids.includes(id)).concat(ids.filter(id => !st.duty.order.includes(id)));
        return st.duty.order;
    }
    function dutyOf(wd) {
        const o = dutyOrder();
        if (!o.length) return null;
        const i = ((((st.week | 0) * 7 + (wd | 0)) % o.length) + o.length) % o.length;
        return st.members.find(m => m.id === o[i]) || null;
    }
    // album＝順便要專輯視覺照兩張的拍法和背面：多給這首歌的副歌、中文歌詞、曲風（主題照照這首歌的意境拍）
    function cardBrief(ids, shot, album) {
        const main = st.demo.song, title = (main && main.title) || workName(), parts = (main && main.parts) || null;
        const cId = (parts && parts.center) || showCenterDefault();
        const recent = circleState().feed.slice(-8).map(x => `第 ${x.week} 週：${x.text}`);
        const one = (m) => {
            const P = m.profile || {}, others = team().filter(o => o.id !== m.id);
            const rel = others.map(o => { const r = relOf(m.id, o.id); return r && r.line ? `跟${o.name}：${r.line}` : ''; }).filter(Boolean).slice(0, 3);
            const last = others.map(o => relOf(m.id, o.id)).filter(r => r && r.log && r.log.length).map(r => r.log[0]).sort((x, y) => (y.w | 0) - (x.w | 0))[0];
            const pl = parts ? partLines(parts, m.id) : null;
            return [`${m.name}（${m.age ? m.age + ' 歲，' : ''}${roleOf(m)}${m.id === cId && team().length > 1 ? '，這首站中心位' : ''}，個性：${m.trait}${P.tagline ? '，' + P.tagline : ''}）`,
                P.voice ? `講話：${P.voice}` : '', `心情 ${m.mood}`, pl ? `主打裡自己唱 ${Math.round(pl.lines)} 行` : '',
                rel.length ? rel.join('；') : '', last ? `最近：${last.text}` : '',
                shot && m.app && m.app.outfit ? `平常穿：${m.app.outfit}` : ''].filter(Boolean).join('；');
        };
        const cos = costume();
        return [`第 ${st.week} 週，${team().length} 人的${st.team === 'girl' ? '女團' : '男團'}素顏企劃 RAW，${workName()}《${title}》${(st.demo.release ? '，實體 CD 已經發了' : '')}。${teamLine()}`,
            shot ? (cos ? `這次的舞台裝：「${cos.name}」（${cos.en || ''}）` : '還沒定舞台裝。') : '',
            shot ? '要拍小卡、寫背面的人：' : '要寫背面的人：', ...team().filter(m => ids.includes(m.id)).map(one),
            recent.length ? '最近發生的事：\n' + recent.join('\n') : '',
            album && main ? [`這首歌：${main.hook ? '副歌那句「' + main.hook + '」' + (main.hookZh ? '（' + main.hookZh + '）' : '') : ''}${main.sound ? '；曲風：' + String(main.sound).slice(0, 160) : ''}`,
                (main.zh || main.lyrics) ? '歌詞（中文）：\n' + String(main.zh || main.lyrics).slice(0, 600) : ''].filter(Boolean).join('\n') : ''].filter(Boolean).join('\n');
    }
    function reshuffleCostume() { st.demo.cosSeed = ((st.demo.cosSeed | 0) + 1) % 60; save(); emit(); return st.demo.cosSeed; }
    // 某位團員這套要怎麼換（交給 c.restyle）：中心位第一套＋亮色、其他人照順序拿剩下的；沒定裝回 null
    function costumeOf(memberId, centerId) {
        const c = costume();
        if (!c) return null;
        const looks = c[st.team === 'girl' ? 'girl' : 'boy'], ms = team(), solo = ms.length <= 1;
        const cid = !solo && ms.some(m => m.id === centerId) ? centerId : '';
        let base;
        if (solo || memberId === cid) base = looks[0];
        else {
            const others = ms.filter(m => m.id !== cid).map(m => m.id), i = Math.max(0, others.indexOf(memberId)), rest = looks.length - (cid ? 1 : 0);
            base = looks[(cid ? 1 : 0) + (i + (st.demo.cosSeed | 0)) % rest];
        }
        const out = { top: base.top, outer: base.outer, bottom: base.bottom, shoes: base.shoes, acc: [], print: false, emblem: false, colors: Object.assign({ top: null, outer: null, bottom: null, shoes: null, hat: null }, base.colors) };
        if (cid && memberId === cid) out.colors[base.outer && base.outer !== 'none' ? 'outer' : 'top'] = c.accent;
        return out;
    }
    // 首張單曲：主打＋B 面（丟掉的歌、換成主打的歌自動拿掉）
    function single() {
        const songs = Array.isArray(st.demo.songs) ? st.demo.songs : [], main = st.demo.song;
        st.demo.bside = bsides().filter(id => (!main || id !== main.id) && songs.some(x => x.id === id));
        return { main: main || null, b: st.demo.bside.map(id => songs.find(x => x.id === id)).filter(Boolean), mv: main ? mvOf(main.id) : null };
    }
    // ── 等錄的歌（12-10）：錄音室寫好詞、排好位置按「送去錄」排進來（歌同時在背景生），課表排「錄 Demo」一天錄一格，
    //   照那天那個人的唱跳魅加這首的品質；錄滿那首評等就定了，錄音室才聽得到、才能收進抽屜。一次錄排最前面那首。
    //   錄音室「進棚盯一下」小遊戲每首可以玩一次，打得好加品質（demoBonus），不玩照常錄完
    const DEMO_NEED = 3, DEMO_BASE = 25;
    const demoGrade = (q) => q >= 85 ? 'S' : q >= 68 ? 'A' : 'B';
    function demoQueue() { if (!Array.isArray(st.demo.queue)) st.demo.queue = []; return st.demo.queue; }
    function demoCur() { return st && st.demo ? demoQueue().find(x => x.state === 'rec') || null : null; }
    function demoAdd(p) {
        const e = Object.assign({ state: 'rec', doneDays: 0, needDays: DEMO_NEED, q: DEMO_BASE, grade: '', mini: false, at: Date.now() }, p);
        demoQueue().push(e);
        st.demo.unlocked = true;
        save(); emit();
        return e;
    }
    function demoBonus(id, n) {
        const e = demoQueue().find(x => x.id === id);
        if (!e || e.mini) return null;
        e.mini = true; e.q = clamp(e.q + n, 0, 100);
        if (e.state === 'done') e.grade = demoGrade(e.q);
        save(); emit();
        return e;
    }
    function demoDrop(id) {
        const before = demoQueue().length;
        st.demo.queue = demoQueue().filter(x => x.id !== id);
        if (!demoCur()) st.members.forEach(x => { x.sched = (x.sched || []).map(s => s === 'demo_rec' ? 'rest' : s); });   // 沒歌要錄了，課表上的錄音格換回休息
        if (st.demo.queue.length !== before) { save(); emit(); }
    }
    // 個人粉（12-08 起）：接什麼通告長什麼粉，哪種最多就是這個人的路線；全團粉絲 st.fans 照舊另外算（個人粉跟團粉可以重疊）
    const FAN_KIND = {
        music: { n: '音樂粉', route: '歌手路線' }, stage: { n: '舞台粉', route: '舞台路線' }, close: { n: '陪伴粉', route: '親民路線' },
        variety: { n: '綜藝粉', route: '綜藝路線' }, drama: { n: '劇粉', route: '演員路線' }, face: { n: '顏粉', route: '代言路線' },
    };
    const PERSONAL_SHARE = 0.6;   // 通告帶來的粉絲裡，算進那個人個人粉的比例
    // 跑完一場通告的個人粉（12-14）：照現在的階段，1 天 3～5／5～8／8～12，2 天 ×1.5、3 天 ×2（3～5 場同類通告才看得出路線）；
    //   全團粉絲照舊照通告的 fans 算。以前是那場粉絲的六成（一場就開路線），舊存檔已經漲上去的照現值、不往回扣
    const JOB_PF = { 1: [3, 5], 2: [5, 8], 3: [8, 12] }, JOB_PF_DAYS = { 1: 1, 2: 1.5, 3: 2 };
    function jobPersonalFans(job) { const r = JOB_PF[Math.min(3, Math.max(1, st.stage))]; return Math.round(rand(r[0], r[1]) * (JOB_PF_DAYS[job.days] || 1)); }
    const ROUTE_MIN = 30;         // 個人粉滿這麼多才看得出路線
    function fanKindOf(job) {
        if (!job) return 'stage';
        if (job.type === 'stage') return job.reqStat === 'vocal' ? 'music' : 'stage';
        if (job.type === 'mv') return 'stage';
        if (job.type === 'fan') return 'close';
        if (job.type === 'variety') return 'variety';
        if (job.type === 'drama') return 'drama';
        return 'face';   // ad_*
    }
    function addFans(m, kind, n) { if (!m || !(n > 0) || !FAN_KIND[kind]) return 0; m.fanKinds = m.fanKinds || {}; m.fanKinds[kind] = (m.fanKinds[kind] || 0) + n; return n; }
    function personalFans(m) { return Object.values((m && m.fanKinds) || {}).reduce((a, n) => a + n, 0); }
    function routeOf(m) {
        const fk = (m && m.fanKinds) || {}, ks = Object.keys(fk).filter(k => FAN_KIND[k] && fk[k] > 0);
        if (personalFans(m) < ROUTE_MIN || !ks.length) return null;
        const k = ks.reduce((a, b) => fk[b] > fk[a] ? b : a);
        return { kind: k, name: FAN_KIND[k].route, fan: FAN_KIND[k].n };
    }
    // ── 資源帳（12-09 起，從這一版開始記）：每個人拿了多少資源。星圈的粉絲「拉表」就拿這份數字，各挑對自家有利的算法。
    //   每項分兩種算法：lines 只算自己獨唱的行（嚴格）、linesAll 連合唱一起算（寬鬆）；出鏡嚴格＝個人通告＋站中間，
    //   寬鬆＝連團體企劃、參加的歌、公演都算。center＝站中間的次數（歌和公演）
    const PART_KEYS = [
        { k: 'v1', name: '第一段主歌', short: '主歌一', lines: 4 }, { k: 'ch', name: '副歌（三次）', short: '副歌', lines: 12 },
        { k: 'v2', name: '第二段主歌', short: '主歌二', lines: 4 }, { k: 'br', name: '橋段', short: '橋段', lines: 4 },
    ];
    const JOB_KIND_NAME = { music: '音樂', stage: '舞台', close: '粉絲活動', variety: '綜藝', drama: '戲劇', face: '廣告' };
    const RES_NUM = ['lines', 'linesAll', 'solo', 'group', 'center', 'songs', 'shows'];
    function resOf(id) {
        st.res = st.res && typeof st.res === 'object' ? st.res : {};
        const x = st.res[id] = st.res[id] || {};
        RES_NUM.forEach(k => { if (typeof x[k] !== 'number') x[k] = 0; });
        x.jobs = x.jobs && typeof x.jobs === 'object' ? x.jobs : {};
        return x;
    }
    // 分詞（12-10 改）：經紀人進棚前排每個人的位置（主唱／副唱／Rap，可複選）和比例，照這份分；沒排過就照能力給一份預設。
    //   獨唱的只有主歌一、主歌二、橋段三段共 12 行，切成六塊、每塊兩行，照比例分給比例大於 0 的人（至少一塊）；
    //   Rap 的人先拿主歌二、主唱先拿橋段、其他人先拿主歌一，再照順序補滿。一段兩個人＝[前兩行的人, 後兩行的人]。副歌全員。
    //   比例拉到 0 的人才會整首沒有自己的段落（那是經紀人自己的安排，收進抽屜照舊記一次冷落）
    const CAST_ROLES = [{ k: 'main', t: '主唱' }, { k: 'sub', t: '副唱' }, { k: 'rap', t: 'Rap' }];
    function defaultCast(ids) {
        const ms = (ids || []).map(id => st.members.find(m => m.id === id)).filter(Boolean);
        const cast = { center: null, who: {} };
        if (!ms.length) return cast;
        const byV = ms.slice().sort((a, b) => b.vocal - a.vocal), byC = ms.slice().sort((a, b) => b.charm - a.charm);
        ms.forEach(m => { cast.who[m.id] = { roles: ['sub'], pct: Math.round(100 / ms.length) }; });
        cast.who[byV[0].id].roles = ['main'];
        if (ms.length >= 3) cast.who[byV[byV.length - 1].id].roles = ['rap'];
        cast.center = byC[0].id;
        // 排過最終定位就照它：主唱／副唱／RAP 和站中間的人（這幾個人有進棚才算）
        const inn = (k) => { const id = posOf(k); return id && cast.who[id] ? id : ''; };
        if (inn('mv') || inn('mr') || inn('sr')) {
            const mv = inn('mv') || byV[0].id, rap = [inn('mr'), inn('sr')].filter(Boolean);
            ms.forEach(m => { const r = (m.id === mv ? ['main'] : []).concat(rap.includes(m.id) ? ['rap'] : []); cast.who[m.id].roles = r.length ? r : ['sub']; });
        }
        if (inn('center')) cast.center = inn('center');
        return cast;
    }
    function castParts(cast, ids) {
        ids = (ids || []).filter(id => st.members.some(m => m.id === id));
        if (!ids.length) return null;
        if (ids.length === 1) { const id = ids[0]; return { v1: id, ch: id, v2: id, br: id, center: id, rap: [] }; }
        cast = cast && cast.who ? cast : defaultCast(ids);
        const W = (id) => cast.who[id] || { roles: ['sub'], pct: 0 };
        const on = ids.filter(id => (+W(id).pct || 0) > 0);
        const has = (id, r) => (W(id).roles || []).indexOf(r) >= 0;
        const UNITS = 6, sum = on.reduce((a, id) => a + (+W(id).pct || 0), 0) || 1;
        const want = {}, frac = [];
        on.forEach(id => { const t = (+W(id).pct || 0) / sum * UNITS; want[id] = Math.max(1, Math.floor(t)); frac.push([id, t - Math.floor(t)]); });
        let left = UNITS - on.reduce((a, id) => a + want[id], 0);
        frac.sort((a, b) => b[1] - a[1]);
        for (let i = 0; left > 0 && frac.length; i = (i + 1) % frac.length) { want[frac[i][0]]++; left--; }
        while (left < 0) { const big = on.slice().sort((a, b) => want[b] - want[a])[0]; if (want[big] <= 1) break; want[big]--; left++; }
        const slot = { v1: [], v2: [], br: [] };
        const give = (id, k) => { if (want[id] > 0 && slot[k].length < 2) { slot[k].push(id); want[id]--; return true; } return false; };
        on.filter(id => has(id, 'rap')).forEach(id => { give(id, 'v2'); give(id, 'v2'); });
        on.filter(id => has(id, 'main')).forEach(id => { give(id, 'br'); give(id, 'br'); });
        on.forEach(id => { while (want[id] > 0 && give(id, 'v1')); });
        on.forEach(id => { ['v2', 'br', 'v1'].forEach(k => { while (want[id] > 0 && give(id, k)); }); });
        const own = (a) => !a.length ? 'all' : a.length === 1 || a[0] === a[1] ? a[0] : a.slice();
        const center = cast.center && ids.indexOf(cast.center) >= 0 ? cast.center : defaultCast(ids).center;
        return { v1: own(slot.v1), ch: 'all', v2: own(slot.v2), br: own(slot.br), center, rap: ids.filter(id => has(id, 'rap')) };
    }
    function autoParts(ids) { return castParts(null, ids); }
    // 那一段誰唱（一個人、全員、或前後兩個人）
    const partWho = (v) => Array.isArray(v) ? v : v ? [v] : [];
    function partLines(parts, id) {
        let solo = 0, all = 0;
        PART_KEYS.forEach(p => {
            const v = parts[p.k];
            if (v === 'all') all += p.lines;
            else { const w = partWho(v); solo += w.filter(x => x === id).length * p.lines / w.length; }
        });
        return { lines: solo, linesAll: solo + all };
    }
    // 歌收進抽屜那一刻記帳：唱了幾行、誰站中間；有人整首沒有自己的段落＝冷落（心情、信任掉，他的粉不開心）
    function creditSong(rec) {
        if (!rec || rec.credited) return null;
        const ids = (rec.singers && rec.singers.length ? rec.singers : [rec.singer]).filter(id => st.members.some(m => m.id === id));
        if (!ids.length) return null;
        const parts = rec.parts || autoParts(ids);
        rec.parts = parts; rec.credited = true;
        const title = rec.title || '首張 Demo', out = { center: null, snub: [] };
        ids.forEach(id => {
            const m = st.members.find(x => x.id === id), r = resOf(id), pl = partLines(parts, id);
            r.lines += pl.lines; r.linesAll += pl.linesAll; r.songs++;
            if (parts.center === id && ids.length > 1) {
                r.center++; m.mood = clamp(m.mood + 6, 0, 100); addFans(m, 'stage', 15);
                out.center = m.name;
                circleNote({ kind: 'center', who: id, text: m.name + '當《' + title + '》的中心' });
            }
            if (ids.length > 1 && !pl.lines) {
                m.mood = clamp(m.mood - 4, 0, 100); m.trust = clamp(m.trust - 3, 0, 100);
                r.snub = (r.snub | 0) + 1;   // 整首沒段落第幾次了（每週那場戲的狀態觸發看它，OS_RAW_PLOT）
                out.snub.push(m.name);
                circleNote({ kind: 'snub', who: id, text: m.name + '在《' + title + '》沒有自己的段落，只有合唱' });
            } else if (pl.lines) circleNote({ kind: 'part', who: id, n: pl.lines, text: m.name + '在《' + title + '》唱 ' + pl.lines + ' 行' });
        });
        save(); emit();
        return out;
    }
    // 給星圈那一通和辦公室看的那份：每人一列，兩種算法都給
    function resTable() {
        return team().map(m => {
            const r = resOf(m.id);
            return { id: m.id, name: m.name, role: roleOf(m), lines: r.lines, linesAll: r.linesAll, center: r.center, solo: r.solo, group: r.group, songs: r.songs, shows: r.shows,
                seen: r.solo + r.center, seenAll: r.solo + r.group + r.songs + r.shows,
                jobs: Object.keys(r.jobs).filter(k => FAN_KIND[k] && r.jobs[k] > 0).map(k => ({ kind: k, name: JOB_KIND_NAME[k], n: r.jobs[k] })) };
        });
    }
    function resSince() { return st.resSince || 1; }
    const TYPE_ICON = { stage: 'fa-microphone-lines', variety: 'fa-headphones', drama: 'fa-clapperboard', ad_food: 'fa-bowl-rice', ad_wear: 'fa-shirt', ad_drink: 'fa-bottle-water', ad_shoot: 'fa-mobile-screen', ad_brand: 'fa-bag-shopping', ad_luxury: 'fa-gem', fan: 'fa-heart', mv: 'fa-music' };
    // ── 自營企劃：拍物料或開直播，勾幾個人就是幾人企劃（一人＝單人直播、兩人＝雙人直播（帶 CP 話題）、三人以上＝團播）
    //   主要養粉、維持曝光；排進課表時參加的人同一天一起排上，做完就收掉
    const PROJ_KIND = {
        merch: { name: '拍物料', icon: 'fa-camera', cost: 400, sta: -10 },
        live:  { name: '開直播', icon: 'fa-tower-broadcast', cost: 0, sta: -8 },
    };
    function projLabel(kind, n) {
        if (kind === 'merch') return n > 1 ? `拍物料（${n} 人）` : '拍物料';
        return n === 1 ? '單人直播' : n === 2 ? '雙人直播' : '團播';
    }
    function projEffect(kind, n) {
        if (kind === 'merch') return `花 ℛ${PROJ_KIND.merch.cost}，拍官帳照片和小卡，粉絲和口碑小漲`;
        return n === 1 ? '看這個人的魅力漲粉' : n === 2 ? '兩人互動帶 CP 話題，漲粉最多，偶爾會被說炒作' : '全團一起，漲粉普通，大家心情變好';
    }
    function makeProject(kind, memberIds) {
        const ids = memberIds.filter(id => st.members.some(m => m.id === id));
        if (!PROJ_KIND[kind] || !ids.length) return null;
        const p = { uid: uid('p_'), kind, members: ids, name: projLabel(kind, ids.length) };
        st.projects.push(p);
        save(); emit();
        return p;
    }
    function dropProject(pid) {
        st.projects = st.projects.filter(p => p.uid !== pid);
        st.members.forEach(x => { x.sched = x.sched.map(s => s === pid ? 'rest' : s); });
    }
    function slotInfo(id) {
        if (SLOTS[id]) return { name: SLOTS[id].name, icon: SLOTS[id].icon, kind: SLOTS[id].kind };
        if (id === 'demo_rec') return { name: '錄 Demo', icon: 'fa-sliders', kind: 'demo' };
        if (id === 'mv_shoot') return { name: '拍 MV', icon: 'fa-video', kind: 'demo' };
        if (id === 'music_show') return { name: '音樂節目', icon: 'fa-tv', kind: 'job' };
        const pj = (st.projects || []).find(x => x.uid === id);
        if (pj) return { name: pj.name, icon: PROJ_KIND[pj.kind].icon, kind: 'proj', proj: pj };
        const j = st.activeJobs.find(x => x.uid === id);
        if (j) return { name: j.title, icon: TYPE_ICON[j.type] || 'fa-clipboard', kind: 'job', job: j };
        const q = (st.reqs || []).find(x => x.uid === id);
        if (q) return { name: q.title, icon: REQ_KIND[q.kind].icon, kind: 'req', req: q };
        const mt = (st.meets || []).find(x => x.uid === id);
        if (mt) return { name: mt.title, icon: 'fa-location-dot', kind: 'meet', meet: mt };
        return { name: '休息', icon: SLOTS.rest.icon, kind: 'rest' };
    }
    // 復原：每一筆連刷或一次套用前存一份全團課表
    const undoStack = [];
    function beginEdit() { undoStack.push(st.members.map(m => ({ id: m.id, sched: m.sched.slice() }))); if (undoStack.length > 30) undoStack.shift(); }
    function canUndo() { return undoStack.length > 0; }
    function undo() {
        const snap = undoStack.pop();
        if (!snap) return false;
        snap.forEach(s => { const m = st.members.find(x => x.id === s.id); if (m) m.sched = s.sched; });
        save(); emit();
        return true;
    }
    function paint(memberId, day, brushId) {
        const m = st.members.find(x => x.id === memberId);
        if (!m || day < 0 || day > 5 || m.sched[day] === brushId) return false;
        if (isBlock(m.sched[day]) && !(st.projects || []).some(p => p.uid === brushId)) return false;
        const pj = (st.projects || []).find(p => p.uid === brushId);
        if (pj) {
            // 企劃只排一天：先清掉它原本排的那天，再把參加的人這一天都排上
            st.members.forEach(x => { x.sched = x.sched.map(s => s === pj.uid ? 'rest' : s); });
            pj.members.forEach(id => { const x = st.members.find(y => y.id === id); if (x) x.sched[day] = pj.uid; });
            save(); emit();
            return true;
        }
        m.sched[day] = brushId;
        save(); emit();
        return true;
    }
    // 一～五套用：週六不動、已排通告的格子不動；企劃只排一天，不能整排套
    function applyWeekdays(memberId, brushId) {
        const m = st.members.find(x => x.id === memberId);
        if (!m || (st.projects || []).some(p => p.uid === brushId)) return false;
        beginEdit();
        for (let d = 0; d < 5; d++) if (!isBlock(m.sched[d])) m.sched[d] = brushId;
        save(); emit();
        return true;
    }

    // ── 打歌（12-14）：實體 CD 發了以後接下來 PROMO_WEEKS 週，每週週四（PROMO_DAY）全團鎖一天錄音樂節目（課表那格 music_show，方針自動排、
    //   手排拖不走）；每一場照全團唱跳魅×本週狀態＋粉絲＋口碑排名次，最後一週是決戰，拿一位（或差一名）。st.promo＝{ title, start, weeks, shows, pts, best, last, final, result }
    const PROMO_WEEKS = 4, PROMO_DAY = 3;
    function promoIdx() { const p = st.promo; return p && !p.result && st.week >= p.start && st.week < p.start + p.weeks ? st.week - p.start : -1; }
    function promoOn() { return promoIdx() >= 0; }
    function promoStart(title) {
        st.promo = { title: title || '', start: st.week + 1, weeks: PROMO_WEEKS, shows: 0, pts: 0, best: 99, last: 0, doneWeek: 0, final: false, result: null };
        return st.promo;
    }
    // 這週那一場：全團一起算一次（第一個輪到的人觸發），回名次
    function promoShow(rep) {
        const p = st.promo, idx = promoIdx();
        if (!p || idx < 0) return 0;
        if (p.doneWeek === st.week) return p.last;
        const n = team().length || 1;
        const avg3 = team().reduce((a, m) => a + (m.vocal + m.dance + m.charm) / 3, 0) / n;
        const fAvg = team().reduce((a, m) => a + formOf(m), 0) / n;
        let score = avg3 * formMul(fAvg) + Math.min(30, st.fans / 150) + (st.rep || 0) / 10 + (team().some(m => sigList(m).some(x => x.on)) ? 4 : 0);
        const fin = idx === p.weeks - 1;
        if (fin && p.shows) score += (p.pts / p.shows) * 0.25;   // 決戰：前幾週累積的聲量也算
        const rank = clamp(Math.round(12 - score / 8 + rand(-1, 1)), 1, 10);
        const other = rivalRank(rank), rl = other ? `，${rivalLead().name}那一組第 ${other} 名` : '';
        p.other = other;
        p.shows++; p.pts += score; p.last = rank; p.best = Math.min(p.best, rank); p.doneWeek = st.week;
        if (p.shows === 1) { rep.notes.push(`第一次上音樂節目，《${p.title}》排第 ${rank} 名${rl}`); circleNote({ kind: 'promo', text: `第一次上音樂節目，《${p.title}》第 ${rank} 名${rl}`, whoAll: team().map(m => m.id) }); }
        else rep.notes.push(`音樂節目《${p.title}》第 ${rank} 名${rl}${fin ? '（打歌最後一週・決戰）' : ''}`);
        if (fin) {
            p.result = rank === 1 ? 'win' : rank === 2 ? 'second' : 'miss';
            const g = { win: [600, 6], second: [250, 2], miss: [100, 0] }[p.result];
            st.fans += g[0]; st.rep = clamp((st.rep || 0) + g[1], 0, 100);
            team().forEach(m => addFans(m, 'music', Math.round(g[0] * 0.1)));
            const txt = p.result === 'win' ? `《${p.title}》拿下音樂節目一位` : p.result === 'second' ? `《${p.title}》差一名，第二` : `《${p.title}》打歌期結束，最好第 ${p.best} 名`;
            rep.notes.push(txt + `，粉絲 +${g[0]}${g[1] ? '、口碑 +' + g[1] : ''}`);
            circleNote({ kind: 'promo', text: txt, whoAll: team().map(m => m.id) });
            st.forum.push(p.result === 'win' ? `【熱搜】素顏企劃《${p.title}》一位！安可舞台有人哭了。` : `【論壇】《${p.title}》打歌期結束，粉絲在算下一張什麼時候回歸。`);
        }
        return rank;
    }
    // ── 公司紅標通告（12-14）：出道以後每 3～4 週公司指派一張，酬勞高、比較操；接＝錢、莉安娜高興，拒＝團員信任漲、莉安娜記一筆，
    //   兩週沒回當作沒接（莉安娜記更重的一筆）。st.redTag＝{ open, job, leftW, week, gap, taken, refused }
    const RED_LEFT = 2;
    function redMaybe(rep) {
        const t = st.redTag;
        if (st.stage < 3 || (t && t.open) || (t && st.week - t.week < t.gap)) return null;
        const pool = JOBS.filter(j => j.mode === 'direct' && j.minStage <= 3 && j.minFans <= Math.max(200, st.fans));
        if (!pool.length) return null;
        const base = pick(pool.slice().sort((a, b) => b.pay - a.pay).slice(0, 6));
        const job = Object.assign({}, base, { uid: uid('j_'), mode: 'red', from: '維斯頓娛樂 VGB（公司指派）', pay: Math.round(base.pay * 1.6), fans: Math.round(base.fans * 1.3), sta: (base.sta || -12) - 4, doneDays: 0, leftW: RED_LEFT + 1, expireW: RED_LEFT + 1, failed: false });
        st.redTag = { open: true, job, leftW: RED_LEFT, week: st.week, gap: rand(3, 4), taken: false, refused: false };
        if (rep) rep.notes.push(`公司丟來紅標通告《${job.title}》，${RED_LEFT} 週內要回覆`);
        return st.redTag;
    }
    function redOpen() { return st.redTag && st.redTag.open ? st.redTag : null; }
    function refuseRed() {
        const t = redOpen();
        if (!t) return null;
        t.open = false; t.refused = true;
        st.boardJobs = st.boardJobs.filter(j => j.uid !== t.job.uid);
        st.members.forEach(m => { m.trust = clamp((m.trust != null ? m.trust : 60) + 4, 0, 100); });
        if (st.bond && st.bond.liana) st.bond.liana.v = clamp(st.bond.liana.v - 8, 0, 100);
        save(); emit();
        return `拒了紅標通告《${t.job.title}》：團員信任 +4，莉安娜記了一筆`;
    }

    // ── 週一安排（12-14 改版）：工作玩家排、訓練團員自己排。
    //   工作＝通告（接過的、這次勾的）、錄 Demo、拍 MV：誰去、哪天開始照玩家定的（pick.who／pick.day）；沒定照推薦
    //   （那一項最強的人、甲方希望那天）；指名的只給被指名的人。定的人那天放不下換別天，整週放不下記 miss，不偷換人。
    //   訓練：每人一句提醒（唱／跳／魅／休息），照信任決定幾堂聽，累了自己多睡；沒提醒照他自己的判斷（主項、弱項輪著練）。
    //   WEEK_PLANS 舊四張方針留給舊存檔、舊呼叫；新畫面一律 k＝'self'
    const WEEK_PLANS = [
        { k: 'work', name: '衝作品', icon: 'fa-compact-disc', sub: '錄音、拍 MV 排滿', pros: ['作品進度', '唱跳底子'], cons: ['體力掉得多'] },
        { k: 'jobs', name: '跑通告', icon: 'fa-briefcase', sub: '多接一張通告', pros: ['錢、個人粉', '曝光'], cons: ['團員少有交集'] },
        { k: 'team', name: '合練磨合', icon: 'fa-people-group', sub: '全團一起練', pros: ['團員之間變熟', '群舞默契'], cons: ['這週沒什麼收入'] },
        { k: 'rest', name: '休養調整', icon: 'fa-mug-hot', sub: '課少、睡飽', pros: ['體力心情回來'], cons: ['進度停一週'] },
    ];
    const SELF_PLAN = { k: 'self', name: '自己排', icon: 'fa-user-check', sub: '工作派人、訓練交給團員', pros: [], cons: [] };
    const HINTS = { vocal: '唱', dance: '跳', charm: '魅', rest: '休息' };
    const PLAN_JOB_MAX = 2;
    const WORK_SIDS = ['demo_rec', 'mv_shoot'];
    const planOf = (k) => k === 'self' ? SELF_PLAN : WEEK_PLANS.find(x => x.k === k) || WEEK_PLANS[0];
    function planJobMax(k) { return k === 'jobs' || k === 'self' ? PLAN_JOB_MAX + 1 : PLAN_JOB_MAX; }
    // 方針頁的通告清單：接過還沒做完的（一定排，不能取消）＋板子上直接接、指名的（可以勾）；試鏡的照舊去通告抽屜試
    function planJobs() {
        const inv = (j) => j.mode === 'invite' && st.members.some(m => m.id === j.inviteFor) ? j.inviteFor : '';
        const have = st.activeJobs.filter(j => j.days - j.doneDays > 0).map(j => ({ uid: j.uid, title: j.title, from: j.from, days: j.days - j.doneDays, pay: j.pay, type: j.type, mode: j.mode, inviteName: j.inviteName || '', inviteFor: inv(j), reqStat: j.reqStat, reqVal: j.reqVal, best: j.best, have: true, leftW: j.leftW }));
        const can = st.boardJobs.filter(j => j.mode !== 'audition').map(j => ({ uid: j.uid, title: j.title, from: j.from, days: j.days, pay: j.pay, type: j.type, mode: j.mode, inviteName: j.inviteName || '', inviteFor: inv(j), reqStat: j.reqStat, reqVal: j.reqVal, best: null, have: false }));
        return have.concat(can);
    }
    // 方針頁右邊的錄音、拍 MV：還差幾格、看哪一項
    function planWorks() {
        const out = [], dq = demoCur(), mv = mvCur();
        if (dq && dq.needDays - dq.doneDays > 0) out.push({ sid: 'demo_rec', title: dq.title, need: dq.needDays - dq.doneDays, stat: 'vocal' });
        if (mv && mv.needDays - mv.doneDays > 0) out.push({ sid: 'mv_shoot', title: mv.title, need: mv.needDays - mv.doneDays, stat: 'dance' });
        return out;
    }
    // picks：舊的是 uid 陣列；新的是 [{ uid, who:[團員 id], day }]，uid＝'demo_rec'／'mv_shoot' 時 who＝誰去、days＝哪幾天、off＝這週不排
    function _pickMap(picks) {
        const out = {};
        (picks || []).forEach(p => { const o = typeof p === 'string' ? { uid: p } : p && p.uid ? p : null; if (o) out[o.uid] = o; });
        return out;
    }
    const _pickIds = (picks) => (picks || []).map(p => typeof p === 'string' ? p : p && p.uid).filter(Boolean);
    // 同一週、同一人、同一句提醒，聽幾堂是定的：預覽和真的排出來一樣，按來按去也不會變
    function _seedRng(key) {
        let h = 2166136261;
        for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
        return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
    }
    // 聽提醒的機率：信任 30＝五成多、60＝七成、90＝九成
    const hintObey = (m) => clamp(0.35 + (m.trust != null ? m.trust : 60) / 100 * 0.6, 0.35, 0.95);
    // 預覽也要算還沒接下的通告。鐵人只折抵課程耗力，錄音、拍攝和通告照原值扣。
    function _planSta(m, sid, jobs) {
        if (SLOTS[sid]) return slotSta(m, SLOTS[sid]);
        if (WORK_STA[sid]) return WORK_STA[sid];
        const job = jobs.find(j => j.uid === sid);
        if (job) return job.sta;
        const proj = st.projects.find(p => p.uid === sid);
        if (proj) return PROJ_KIND[proj.kind].sta;
        const req = st.reqs.find(q => q.uid === sid);
        return req ? REQ_KIND[req.kind].sta : 0;   // 約見面不耗體力
    }
    // 找出要換掉的那堂課。優先換前一堂，週一就撐不住才換當天。只有工作可排的日子保留原位。
    function _restDay(m, row, jobs) {
        let sta = m.sta, last = -1;
        for (let d = 0; d < row.length; d++) {
            const sid = d === 0 && m._restNext ? 'rest' : row[d];
            sta = clamp(sta + _planSta(m, sid, jobs), 0, 100);
            if (sta < 30 && last >= 0) return last;
            if (SLOTS[sid] && SLOTS[sid].kind === 'train') {
                if (sta < 30) return d;
                last = d;
            }
        }
        return -1;
    }
    // 每格要排什麼：回 { [團員 id]: 六格 }，另帶（不列舉）miss＝排不下的通告 uid、at＝每件工作排在誰哪天、short＝錄音拍 MV 還差的格數。不動 st
    function _planFill(k, jobs, opt) {
        opt = opt || {};
        const ms = st.members, out = {}, at = {}, short = {}, pk = opt.pk || {}, hints = opt.hints || {};
        const isJob = (sid) => st.activeJobs.some(j => j.uid === sid);
        ms.forEach(m => { out[m.id] = m.sched.map(sid => isBlock(sid) && !isJob(sid) && sid !== 'music_show' ? sid : null); });
        if (promoOn()) team().forEach(m => { if (!out[m.id][PROMO_DAY]) out[m.id][PROMO_DAY] = 'music_show'; });   // 打歌那天出道組鎖住
        const free = (id, d, n) => { for (let i = d; i < d + n; i++) if (i > 5 || out[id][i]) return false; return true; };
        // 通告：玩家定的那天（沒定照甲方希望那天）優先，放不下從週一往後找；人照玩家派的，沒派照那一項最強。
        //   照希望那天放會卡住別張的話（有一張放不下），改成長的先放、一律從週一往後塞再算一次，放得少的那次不算
        const placeJobs = (useBest) => {
            const base = {}, where = {}; ms.forEach(m => { base[m.id] = out[m.id].slice(); });
            const fr = (id, d, n) => { for (let i = d; i < d + n; i++) if (i > 5 || base[id][i]) return false; return true; };
            const miss = [];
            const order = useBest ? jobs : jobs.slice().sort((x, y) => (y.day != null) - (x.day != null) || y.need - x.need);
            order.forEach(j => {
                const n = Math.min(6, j.need);
                const inv = j.inviteFor && ms.find(m => m.id === j.inviteFor);
                const set = inv ? [inv] : (j.who || []).map(id => ms.find(m => m.id === id)).filter(Boolean);
                const who = set.length ? set : ms.slice().sort((a, b) => (a.bench ? 1 : 0) - (b.bench ? 1 : 0) || (b[j.reqStat] || 0) - (a[j.reqStat] || 0));   // 沒派人：出道組先
                const first = j.day != null ? j.day : useBest && j.best != null ? j.best : 0;
                const days = [first, 0, 1, 2, 3, 4, 5].filter((d, i, a) => a.indexOf(d) === i);
                for (const m of who) {
                    const d = days.find(x => fr(m.id, x, n));
                    if (d == null) continue;
                    for (let i = d; i < d + n; i++) base[m.id][i] = j.uid;
                    where[j.uid] = { who: m.id, day: d, days: n };
                    return;
                }
                miss.push(j.uid);
            });
            return { base, miss, where };
        };
        let jp = placeJobs(true);
        if (jp.miss.length) { const alt = placeJobs(false); if (alt.miss.length < jp.miss.length) jp = alt; }
        ms.forEach(m => { out[m.id] = jp.base[m.id]; });
        Object.assign(at, jp.where);
        // 成員請求：放提出的人、照他希望那天
        (st.reqs || []).forEach(q => {
            if (ms.some(m => m.sched.includes(q.uid)) || !out[q.who]) return;
            const d = [q.best != null ? q.best : 0, 0, 1, 2, 3, 4, 5].find(x => free(q.who, x, 1));
            if (d != null) out[q.who][d] = q.uid;
        });
        // 錄 Demo、拍 MV：格數照還差幾天。玩家派了人和日子就照那些格子放（日子先、人輪著）；沒派照推薦：唱（錄音）、跳魅（拍 MV）最好、體力 30 以上的人
        if (k === 'work' || k === 'self') {
            const dq = demoCur(), mv = mvCur();
            const crew = sid => sid === 'mv_shoot' ? team() : debuted() ? team() : ms;
            const spread = (sid, need, key) => {
                const p = pk[sid], cells = [];
                if (p && p.off) return;
                if (p && p.who && p.who.length) {
                    const who = p.who.filter(id => out[id]);
                    const days = p.days && p.days.length ? p.days.slice().sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5];
                    for (const d of days) for (const id of who) { if (need <= 0) break; if (!out[id][d]) { out[id][d] = sid; cells.push([id, d]); need--; } }
                } else {
                    const order = crew(sid).slice().sort((a, b) => key(b) - key(a));
                    for (let d = 0; d < 5 && need > 0; d++) for (const m of order) { if (need <= 0) break; if (!out[m.id][d] && m.sta >= 30) { out[m.id][d] = sid; cells.push([m.id, d]); need--; break; } }
                }
                at[sid] = cells;
                if (need > 0) short[sid] = need;
            };
            if (dq) spread('demo_rec', dq.needDays - dq.doneDays, m => m.vocal);
            if (mv) spread('mv_shoot', mv.needDays - mv.doneDays, m => m.dance + m.charm);
        }
        // 剩下的格子照方針填課：main＝職位主項，weak＝三項最低的那項
        const mainOf = (m) => { const t = ROLE_MUL[m.role]; return t ? Object.keys(t).reduce((a, x) => t[x] > t[a] ? x : a) : 'vocal'; };
        const weakOf = (m) => ['vocal', 'dance', 'charm'].reduce((a, x) => m[x] < m[a] ? x : a);
        const TEAM = ['dance', 'vocal', 'dance', 'charm', 'dance', 'rest'];
        ms.forEach(m => {
            const mn = mainOf(m), wk = weakOf(m);
            const tpl = k === 'team' ? TEAM : k === 'rest' ? ['rest', mn, 'rest', wk, 'rest', 'rest']
                : k === 'jobs' ? ['charm', mn, 'charm', mn, 'charm', 'rest'] : [mn, wk, mn, wk, mn, 'rest'];
            const row = tpl.slice();
            // 練到頂的那項（上課不再加數字）：留第一堂維持招牌技，其他堂換成還沒到頂、最低的那項
            const alt = ['vocal', 'dance', 'charm'].filter(x => m[x] < STAT_TOP).sort((a, b) => m[a] - m[b])[0];
            if (alt) ['vocal', 'dance', 'charm'].filter(x => m[x] >= STAT_TOP).forEach(x => { let first = true; row.forEach((sid, d) => { if (sid === x) { if (first) first = false; else row[d] = alt; } }); });
            // 提醒：每一堂照信任擲一次聽不聽；提醒的那項已經練到頂，他照自己的排
            const h = k === 'self' && HINTS[hints[m.id]] ? hints[m.id] : '';
            if (h && (h === 'rest' || m[h] < STAT_TOP)) {
                const rng = _seedRng(st.week + '|' + m.id + '|' + h), p = hintObey(m);
                row.forEach((sid, d) => { if (sid !== 'rest' && rng() < p) row[d] = h; });
            }
            if (m.sta < 40 && k !== 'rest') row[2] = 'rest';   // 累了的人週三先睡一天
            if (k === 'self' && m.sta < 25) row[4] = 'rest';   // 很累的再多睡週五
            for (let d = 0; d < 6; d++) if (!out[m.id][d]) out[m.id][d] = row[d];
        });
        // 每次少一堂，從週一重算以處理回滿 100 的上限。合練的同一堂一起休，工作格不動。
        if (k !== 'rest') ms.forEach(m => {
            let d;
            while ((d = _restDay(m, out[m.id], jobs)) >= 0) {
                for (const x of k === 'team' ? ms : [m]) {
                    const b = SLOTS[out[x.id][d]];
                    if (b && b.kind === 'train') out[x.id][d] = 'rest';
                }
            }
        });
        Object.defineProperty(out, 'miss', { value: jp.miss });
        Object.defineProperty(out, 'at', { value: at });
        Object.defineProperty(out, 'short', { value: short });
        return out;
    }
    const _jobOf = (j, p) => ({ uid: j.uid, need: j.days - j.doneDays, sta: j.sta, best: j.best, reqStat: j.reqStat, inviteFor: j.mode === 'invite' ? j.inviteFor : '', who: p && p.who, day: p && p.day != null ? p.day : null });
    // 預覽（方針頁那張小表）：勾的通告還沒接，先當成這週要做。opt.hints＝{ 團員 id: vocal|dance|charm|rest }
    function planPreview(k, picks, opt) {
        const pk = _pickMap(picks), ids = _pickIds(picks);
        const jobs = st.activeJobs.filter(j => j.days - j.doneDays > 0).map(j => _jobOf(j, pk[j.uid]))
            .concat(ids.map(id => st.boardJobs.find(j => j.uid === id && j.mode !== 'audition')).filter(Boolean).slice(0, planJobMax(k)).map(j => Object.assign(_jobOf(j, pk[j.uid]), { best: null })));
        return _planFill(k, jobs, { pk, hints: (opt && opt.hints) || {} });
    }
    // 定下來：勾的通告接下來（直接接、指名的免試），再把每人六格寫進課表；這週記住選了哪張、給了誰什麼提醒
    function applyPlan(k, picks, opt) {
        const plan = planOf(k), pk = _pickMap(picks), hints = {};
        Object.keys((opt && opt.hints) || {}).forEach(id => { if (HINTS[opt.hints[id]] && st.members.some(m => m.id === id)) hints[id] = opt.hints[id]; });
        _pickIds(picks).filter(uid => st.boardJobs.some(j => j.uid === uid && j.mode !== 'audition')).slice(0, planJobMax(plan.k)).forEach(uid => _win(st.boardJobs.find(j => j.uid === uid)));
        const fill = _planFill(plan.k, st.activeJobs.filter(j => j.days - j.doneDays > 0).map(j => _jobOf(j, pk[j.uid])), { pk, hints });
        beginEdit();
        st.members.forEach(m => {
            m.under = {};
            m.sched = fill[m.id].map((sid, d) => { if (isBlock(sid)) m.under[d] = 'rest'; return sid; });
        });
        st.activeJobs.forEach(j => { const d = st.members.reduce((x, m) => x >= 0 ? x : m.sched.indexOf(j.uid), -1); if (j.best != null && d >= 0) j.onBest = d === j.best; });
        st.plan = { k: plan.k, week: st.week, hints, sched: Object.fromEntries(st.members.map(m => [m.id, m.sched.slice()])) };   // sched＝團員自己排出來的樣子，之後對得出誰的課被手改過
        save(); emit();
        return { ok: true, plan: plan.k, short: trayBlocks().filter(b => b.kind === 'job'), miss: fill.miss.slice() };
    }
    function planNow() { return st.plan && st.plan.week === st.week ? planOf(st.plan.k) : null; }
    function planHints() { return st.plan && st.plan.week === st.week && st.plan.hints ? st.plan.hints : {}; }
    // 這週的訓練是誰排的：團員自己排＝{ hints: { 團員 id: 目標 }, hand: [課被手改過的團員 id] }；整張手排＝null
    function planBy() {
        if (!(planNow() && planNow().k === 'self')) return null;
        const own = st.plan.sched || {}, soft = (sid) => !!SLOTS[sid];
        return { hints: Object.assign({}, planHints()), hand: st.members.filter(m => own[m.id] && m.sched.some((sid, d) => soft(sid) && soft(own[m.id][d]) && sid !== own[m.id][d])).map(m => m.id) };
    }
    // 週末：提醒有沒有照做（照真的課表數，手排改過也算）、一起練同一堂三天以上的兩個人熟一點、提醒休息又真的睡了三天的人狀態多回
    function _hintWeek(rep) {
        if (!(planNow() && planNow().k === 'self')) return {};
        const hs = planHints(), restOk = {};
        st.members.forEach(m => {
            const h = hs[m.id];
            if (!h) return;
            const did = m.sched.filter(x => x === h).length;
            if (h === 'rest') { if (did >= 3) restOk[m.id] = true; rep.notes.push(did >= 3 ? `${m.name}照你的提醒好好休息了 ${did} 天` : `提醒${m.name}休息，${m.name}只睡了 ${did} 天，其他天自己跑去練`); return; }
            rep.notes.push(m[h] >= STAT_TOP ? `${m.name}的${STAT_NAME[h]}已經練到頂，提醒加強也改練別的` : did >= 3 ? `${m.name}照你的提醒加強${STAT_NAME[h]}（${SLOTS[h].name}課 ${did} 堂）` : `提醒${m.name}加強${STAT_NAME[h]}，${m.name}照自己的想法練（${SLOTS[h].name}課只上了 ${did} 堂）`);
        });
        const pairs = [];
        st.members.forEach((a, i) => st.members.slice(i + 1).forEach(b => {
            const same = a.sched.filter((x, d) => ['vocal', 'dance', 'charm'].includes(x) && b.sched[d] === x).length;
            if (same >= 3) { relApply(a.id, b.id, { delta: 3 }); pairs.push(a.name + '和' + b.name); }
        }));
        if (pairs.length) rep.notes.push(`這週常一起上同一堂的：${pairs.slice(0, 3).join('、')}${pairs.length > 3 ? '等' : ''}，熟了一點`);
        return restOk;
    }

    // ── 待排區：通告（接下的工作）、企劃、成員請求、約見面都是「方塊」，拖進某人的課表佔連續幾天（週一～週六）。
    //   方塊在不在待排區照課表算（課表上沒排滿＝還在），所以復原、舊存檔都對得上；底下原本的課程記在 m.under，拖回去就放回來。
    const REQ_KIND = {
        leave: { icon: 'fa-house', name: '請假', sta: 15 },
        extra: { icon: 'fa-dumbbell', name: '加練', sta: -8 },
    };
    function isBlock(sid) {
        if (sid === 'music_show') return promoOn();   // 打歌那天：只在打歌期間算方塊（排不走）
        return !!sid && (st.activeJobs.some(j => j.uid === sid) || (st.projects || []).some(p => p.uid === sid)
            || (st.reqs || []).some(q => q.uid === sid) || (st.meets || []).some(x => x.uid === sid));
    }
    const cellsOf = (id) => st.members.reduce((s, m) => s + m.sched.filter(x => x === id).length, 0);
    const nameOf = (id) => (st.members.find(m => m.id === id) || {}).name || '';
    // 期限：ok 還有時間｜soon 這週不排完就過期｜late 已經過期（只在週報出現前一瞬，正常看不到）
    const dueOf = (leftW) => leftW <= 0 ? 'late' : leftW <= 1 ? 'soon' : 'ok';
    function trayBlocks() {
        const out = [];
        st.activeJobs.forEach(j => {
            const need = j.days - j.doneDays - cellsOf(j.uid);
            if (need > 0) out.push({ id: j.uid, kind: 'job', title: j.title, from: j.from, days: Math.min(need, 6), best: need === j.days - j.doneDays ? j.best : null, leftW: j.leftW, due: dueOf(j.leftW), icon: TYPE_ICON[j.type] || 'fa-clipboard' });
        });
        (st.projects || []).forEach(p => {
            if (cellsOf(p.uid)) return;
            out.push({ id: p.uid, kind: p.req ? 'req' : 'proj', title: p.name, from: p.req ? nameOf(p.req.who) : p.members.map(nameOf).join('、'), days: 1, best: p.req ? p.req.best : null,
                leftW: p.req ? p.req.leftW : null, due: p.req ? dueOf(p.req.leftW) : 'ok', icon: PROJ_KIND[p.kind].icon, who: p.members.slice() });
        });
        (st.reqs || []).forEach(q => {
            if (cellsOf(q.uid)) return;
            out.push({ id: q.uid, kind: 'req', title: q.title, from: nameOf(q.who), days: 1, best: q.best, leftW: q.leftW, due: dueOf(q.leftW), icon: REQ_KIND[q.kind].icon, who: [q.who] });
        });
        (st.meets || []).forEach(x => {
            if (cellsOf(x.uid)) return;
            out.push({ id: x.uid, kind: 'meet', title: x.title, from: x.name, days: 1, best: x.best, leftW: x.leftW, due: dueOf(x.leftW), icon: 'fa-location-dot' });
        });
        return out;
    }
    // 這塊能不能從 day 開始放在 memberId 的課表上：整塊放得下（不跨週日）、不壓到別的方塊；指定人的方塊只能放那個人（企劃放參加的人都要空）
    function canPlace(blockId, memberId, day) {
        const b = trayBlocks().find(x => x.id === blockId);
        if (!b || day < 0 || day + b.days > 6) return false;
        const rows = b.who ? b.who : [memberId];
        if (b.who && !b.who.includes(memberId)) return false;
        return rows.every(id => {
            const m = st.members.find(x => x.id === id);
            if (!m) return false;
            for (let d = day; d < day + b.days; d++) if (isBlock(m.sched[d])) return false;
            return true;
        });
    }
    function placeBlock(blockId, memberId, day) {
        if (!canPlace(blockId, memberId, day)) return false;
        const b = trayBlocks().find(x => x.id === blockId);
        const rows = b.who ? b.who : [memberId];
        rows.forEach(id => {
            const m = st.members.find(x => x.id === id);
            m.under = m.under || {};
            for (let d = day; d < day + b.days; d++) { m.under[d] = m.sched[d]; m.sched[d] = blockId; }
        });
        const j = st.activeJobs.find(x => x.uid === blockId);
        if (j && b.best != null) j.onBest = day === b.best;
        save(); emit();
        return true;
    }
    // 拖回待排區：這個人身上這塊整段拿掉（企劃連參加的人一起），底下的課程放回來
    function unplace(memberId, day) {
        const m = st.members.find(x => x.id === memberId);
        const id = m && m.sched[day];
        if (!isBlock(id) || id === 'music_show') return false;
        const pj = (st.projects || []).find(p => p.uid === id);
        const rows = pj ? st.members.filter(x => x.sched.includes(id)) : [m];
        rows.forEach(x => { x.sched = x.sched.map((s, d) => s === id ? ((x.under && x.under[d] && !isBlock(x.under[d])) ? x.under[d] : 'rest') : s); });
        const j = st.activeJobs.find(x => x.uid === id);
        if (j) j.onBest = false;
        save(); emit();
        return id;
    }

    // ── 成員請求：「開始這週」時偶爾有人來找你（一週最多問一次）。答應＝待排區多一塊、這週先別開始；拒絕＝心情、信任掉一點
    function requestRoll() {
        if (st.askedWeek === st.week || !st.members.length) return null;
        st.askedWeek = st.week;
        save();
        if ((st.reqs || []).length + (st.projects || []).filter(p => p.req).length >= 2 || Math.random() > 0.4) return null;
        const who = pick(st.members), others = st.members.filter(x => x !== who);
        const weak = ['vocal', 'dance', 'charm'].sort((a, b) => who[a] - who[b])[0];
        const kinds = ['leave', 'extra'].concat(others.length ? ['live'] : []);
        const kind = pick(kinds), best = rand(0, 5);
        const with_ = kind === 'live' ? pick(others) : null;
        const text = kind === 'leave' ? pick([`家裡有點事，週${DAYS[best]}想請一天假回去一趟。`, `週${DAYS[best]}是朋友的畢業典禮，可以請一天假嗎？`, `最近睡不好，週${DAYS[best]}想休一天，什麼都不練。`])
            : kind === 'extra' ? `我覺得我的${STAT_NAME[weak]}拖到大家了，週${DAYS[best]}想自己留下來加練一天。`
            : `我想跟${with_.name}開一場雙人直播，週${DAYS[best]}可以嗎？`;
        return { uid: uid('q_'), kind, who: who.id, name: who.name, stat: weak, with: with_ ? with_.id : null, best, text };
    }
    function answerRequest(q, yes) {
        const m = st.members.find(x => x.id === q.who);
        if (!m) return '';
        let msg;
        if (!yes) {
            m.mood = clamp(m.mood - 6, 0, 100); m.trust = clamp(m.trust - 5, 0, 100);
            msg = `${m.name}點點頭走了。心情 -6、信任 -5`;
        } else if (q.kind === 'live') {
            const p = makeProject('live', [q.who, q.with]);
            if (p) p.req = { who: q.who, best: q.best, leftW: 1 };
            m.trust = clamp(m.trust + 2, 0, 100);
            msg = `${m.name}笑了。雙人直播放進待排區，這週排掉`;
        } else {
            st.reqs.push({ uid: q.uid, kind: q.kind, who: q.who, stat: q.stat, best: q.best, leftW: 1,
                title: q.kind === 'leave' ? '請假一天' : `${STAT_NAME[q.stat]}加練` });
            m.trust = clamp(m.trust + 2, 0, 100);
            msg = `${m.name}鬆了一口氣。${q.kind === 'leave' ? '請假' : '加練'}放進待排區，這週排掉`;
        }
        save(); emit();
        return msg;
    }
    function runReq(q, m, d, rep) {
        const onBest = q.best === d;
        m.sta = clamp(m.sta + REQ_KIND[q.kind].sta, 0, 100);
        st.reqs = st.reqs.filter(x => x.uid !== q.uid);
        st.members.forEach(x => { x.sched = x.sched.map(s => s === q.uid ? 'rest' : s); });
        if (q.kind === 'leave') {
            m.mood = clamp(m.mood + 12, 0, 100); m.trust = clamp(m.trust + 4 + (onBest ? 2 : 0), 0, 100);
            m.doing = '請假';
            rep.notes.push(`${m.name}週${DAYS[d]}請假${onBest ? '（照他要的那天）' : ''}，信任 +${4 + (onBest ? 2 : 0)}`);
            return _fx(m, '謝謝你准假', `信任 +${4 + (onBest ? 2 : 0)}`, 'good', 'idle', 'happy');
        }
        const g = rand(2, 4);
        m[q.stat] = clamp(m[q.stat] + g, 0, 120); m.mood = clamp(m.mood + 4, 0, 100); m.trust = clamp(m.trust + 3 + (onBest ? 2 : 0), 0, 100);
        m.doing = '加練';
        rep.notes.push(`${m.name}週${DAYS[d]}自己加練${STAT_NAME[q.stat]} +${g}，信任 +${3 + (onBest ? 2 : 0)}`);
        return _fx(m, '再一遍，我自己來', `${STAT_NAME[q.stat]} +${g}`, 'good', q.stat === 'vocal' ? 'mic' : 'clap', 'beam');
    }

    // ── 約見面：聯絡簿上的人，約好排一天，帶一位練習生一起去（熟度 +6）
    function addMeet(contactId) {
        const c = contacts().find(x => x.id === contactId);
        if (!c || (st.meets || []).some(x => x.contact === contactId)) return false;
        st.meets.push({ uid: uid('t_'), contact: contactId, name: c.name, title: `去${c.place}見${c.name}`, best: rand(0, 5), leftW: 2 });
        save(); emit();
        return true;
    }
    function runMeet(x, m, d, rep) {
        st.meets = st.meets.filter(y => y.uid !== x.uid);
        st.members.forEach(y => { y.sched = y.sched.map(s => s === x.uid ? 'rest' : s); });
        const dv = 6 + (x.best === d ? 2 : 0);
        meet(x.contact, dv);
        m.mood = clamp(m.mood + 3, 0, 100); m.doing = x.title;
        rep.notes.push(`週${DAYS[d]}帶${m.name}${x.title}，熟度 +${dv}`);
        return _fx(m, `陪你去見${x.name}`, `熟度 +${dv}`, 'good', 'idle', 'calm');
    }
    // 週末：方塊的期限少一週；請求被晾到過期＝心情、信任掉，約見面放鴿子＝熟度掉
    function expireBlocks(rep) {
        st.reqs = (st.reqs || []).filter(q => {
            if (--q.leftW > 0) return true;
            const m = st.members.find(x => x.id === q.who);
            st.members.forEach(x => { x.sched = x.sched.map((s, d) => s === q.uid ? ((x.under && x.under[d] && !isBlock(x.under[d])) ? x.under[d] : 'rest') : s); });
            if (m) { m.mood = clamp(m.mood - 8, 0, 100); m.trust = clamp(m.trust - 8, 0, 100); rep.notes.push(`${m.name}的${q.title}一直沒排，被晾著了：心情 -8、信任 -8`); }
            return false;
        });
        st.projects = (st.projects || []).filter(p => {
            if (!p.req || --p.req.leftW > 0) return true;
            const m = st.members.find(x => x.id === p.req.who);
            st.members.forEach(x => { x.sched = x.sched.map(s => s === p.uid ? 'rest' : s); });
            if (m) { m.mood = clamp(m.mood - 8, 0, 100); m.trust = clamp(m.trust - 8, 0, 100); rep.notes.push(`${m.name}想開的${p.name}沒排，被晾著了：心情 -8、信任 -8`); }
            return false;
        });
        st.meets = (st.meets || []).filter(x => {
            if (--x.leftW > 0) return true;
            meet(x.contact, -3);
            st.members.forEach(y => { y.sched = y.sched.map(s => s === x.uid ? 'rest' : s); });
            rep.notes.push(`約好${x.title}，結果沒去：熟度 -3`);
            return false;
        });
    }

    // ── 跑一週：stepDay(d) 算一天、回每位的結果；事件在 weekPlan 裡先抽好哪天
    function weekPlan() {
        const pool = EVENTS.filter(e => e.when(st));
        if (!pool.length || Math.random() > 0.65) return { eventDay: -1 };
        return { eventDay: rand(0, 5), event: pick(pool) };
    }
    function _fx(m, bubble, float, tone, motion, expr) { return { id: m.id, bubble, float, tone: tone || '', motion: motion || 'idle', expr: expr || 'calm' }; }
    function stepDay(d, rep) {
        const out = [];
        for (const m of st.members) {
            let sid = m.sched[d];
            if (m._restNext) { sid = 'rest'; delete m._restNext; }
            {   // 本週狀態：照今天排的事扣或回；體力見底還在操再多扣
                const fk = SLOTS[sid] ? (SLOTS[sid].kind === 'rest' ? 'rest' : 'train') : (sid === 'demo_rec' || sid === 'mv_shoot') ? 'demo' : sid === 'music_show' ? 'job'
                    : st.activeJobs.some(j => j.uid === sid) ? 'job' : (st.projects || []).some(p => p.uid === sid) ? 'proj' : 'rest';
                const forced = m.sta < 12 && sid !== 'rest';
                m.form = clamp(formOf(m) + (forced ? -4 : FORM_DAY[fk] - (m.sta < 30 && fk !== 'rest' ? 3 : 0)), 0, 100);
            }
            if (m.sta < 12 && sid !== 'rest') {
                m.sta = clamp(m.sta + 22, 0, 100); m.mood = clamp(m.mood - 6, 0, 100); m.doing = '過勞休養';
                rep.notes.push(`${m.name}週${DAYS[d]}體力透支，被迫休養`);
                out.push(_fx(m, '頭好暈…撐不住了', '強制休養', 'bad', 'idle', 'dizzy'));
                continue;
            }
            const b = SLOTS[sid];
            if (b) {
                const cost = slotCost(sid);
                if (cost > 0 && st.money < cost) {
                    m.doing = '沒錢自習'; m.sta = clamp(m.sta + 10, 0, 100);
                    out.push(_fx(m, '公司沒錢付學費…', '改自習', 'bad', 'idle', 'meh'));
                    continue;
                }
                st.money -= cost; rep.spent += cost;
                m.sta = clamp(m.sta + slotSta(m, b), 0, 100);
                m.mood = clamp(m.mood + b.mood + (m.traitKey === 'moodmaker' && b.kind === 'train' ? 1 : 0), 0, 100);
                m.doing = b.name + '中';
                if (b.stat && m[b.stat] >= STAT_TOP) {   // 練到頂：不加數字，練招牌技
                    const tt = trainTop(m, b.stat, rep);
                    out.push(_fx(m, tt.got ? `練成了「${tt.got}」！` : b.bubble, tt.got ? `招牌技：${tt.got}` : tt.keep ? `維持「${tt.keep}」` : tt.xp ? `招牌技 ${tt.xp}/${SIG_NEED}` : `${STAT_NAME[b.stat]}到頂了`, tt.got ? 'good' : '', 'clap', tt.got ? 'beam' : 'calm'));
                    continue;
                }
                if (b.stat) {
                    sigsOf(m).forEach(s => { if ((sigDef(s.k) || {}).stat === b.stat) s.last = st.week; });   // 有那項招牌技的人上那堂課＝維持
                    const g = Math.max(1, Math.round(rand(b.gain[0], b.gain[1]) * roleMul(m.role, b.stat) * (m.mood < 35 ? 0.7 : 1) * (m.trust < 30 ? 0.85 : 1))) + staffGain(m, b.stat) + (helperOn({ vocal: 'vocal', dance: 'choreo', charm: 'stylist' }[b.stat]) ? 1 : 0);
                    m[b.stat] = clamp(m[b.stat] + g, 0, Math.max(STAT_TOP, m[b.stat]));   // 上課最多練到 STAT_TOP，再上去要靠招牌技
                    const mo = { vocal: ['mic', 'happy'], dance: ['clap', 'hype'], charm: ['bump', 'wink'] }[b.stat];
                    out.push(_fx(m, b.bubble, `${STAT_NAME[b.stat]} +${g}`, '', mo[0], m.sta < 30 ? 'tired' : mo[1]));
                } else out.push(_fx(m, b.bubble, `體力 +${b.sta}`, 'good', 'idle', 'calm'));
                continue;
            }
            if (sid === 'music_show') {
                if (!promoOn()) { m.doing = '休息'; m.sta = clamp(m.sta + 6, 0, 100); out.push(_fx(m, '打歌期結束了', '體力 +6', '', 'idle', 'calm')); continue; }
                const rank = promoShow(rep);
                m.sta = clamp(m.sta + WORK_STA[sid], 0, 100); m.doing = '錄音樂節目';
                out.push(_fx(m, rank === 1 ? '一位！！' : rank <= 3 ? '前三名了！' : '下週再衝', `音樂節目第 ${rank} 名`, rank <= 3 ? 'good' : '', 'clap', rank <= 3 ? 'beam' : 'calm'));
                continue;
            }
            if (sid === 'demo_rec') {
                const dq = demoCur();
                if (!dq) { m.doing = '休息'; m.sta = clamp(m.sta + 6, 0, 100); out.push(_fx(m, '錄音室今天沒有要錄的歌', '體力 +6', '', 'idle', 'calm')); continue; }
                if (st.money < DEMO_COST) { m.doing = '缺錄音費'; out.push(_fx(m, '錄音室欠費進不去', `缺 ℛ${DEMO_COST}`, 'bad', 'idle', 'fret')); continue; }
                st.money -= DEMO_COST; rep.spent += DEMO_COST;
                m.sta = clamp(m.sta + WORK_STA[sid], 0, 100); m.doing = '錄 Demo';
                dq.doneDays++;
                // 那天進棚的人唱跳魅越好這首越好；TRI 在錄音室指導每天多 +2，這週第一次錄時週報記她一句
                dq.q = clamp(dq.q + (helperOn('vocal') ? 2 : 0) + (staffOn('producer') ? 2 : 0) + Math.round((m.vocal * 0.4 + m.dance * 0.3 + m.charm * 0.3) * (m.traitKey === 'perfectionist' ? 0.42 : 0.36)) + 2, 0, 100);
                if (!rep.triSaid) { rep.triSaid = true; meet('tri', 2); rep.notes.push(`TRI 來錄音室盯了一天：「${pick(TRI.lines)}」`); }
                if (dq.doneDays >= dq.needDays) {
                    dq.state = 'done'; dq.grade = demoGrade(dq.q);
                    if (!st.demo.finished) { st.demo.finished = true; circleNote({ kind: 'demo', text: '第一首 Demo 錄完了' }); }
                    rep.notes.push(`《${dq.title}》錄完了，評級 ${dq.grade}，去錄音室聽`);
                    rep.demoDone = true;
                    if (!demoCur()) st.members.forEach(x => { x.sched = x.sched.map(s => s === 'demo_rec' ? 'rest' : s); });   // 沒有下一首要錄，課表上剩下的錄音格換回休息
                    out.push(_fx(m, `《${dq.title}》錄完了！`, `${dq.grade} 級`, 'good', 'mic', 'beam'));
                } else out.push(_fx(m, '再重錄一軌副歌', `《${dq.title}》${dq.doneDays}/${dq.needDays}`, '', 'mic', 'calm'));
                continue;
            }
            if (sid === 'mv_shoot') {
                const mv = mvCur();
                if (!mv) { m.doing = '休息'; m.sta = clamp(m.sta + 6, 0, 100); out.push(_fx(m, 'MV 已經拍好了', '體力 +6', '', 'idle', 'calm')); continue; }
                if (st.money < MV_COST) { m.doing = '缺拍攝費'; out.push(_fx(m, '片場租不起', `缺 ℛ${MV_COST}`, 'bad', 'idle', 'fret')); continue; }
                st.money -= MV_COST; rep.spent += MV_COST;
                m.sta = clamp(m.sta + WORK_STA[sid], 0, 100); m.doing = '拍 MV';
                mv.doneDays++;
                mv.q = clamp(mv.q + Math.round((m.dance * 0.45 + m.charm * 0.45 + m.vocal * 0.1) * 0.4) + (helperOn('choreo') ? 2 : 0), 0, 100);
                if (mv.doneDays >= mv.needDays) {
                    mv.state = 'done'; mv.grade = demoGrade(mv.q); mv.at = Date.now(); mv.week = st.week;
                    const cId = (st.demo.song && st.demo.song.parts && st.demo.song.parts.center) || showCenterDefault(), cm = st.members.find(x => x.id === cId);
                    mv.center = cm ? cm.id : '';
                    const fg = mv.grade === 'S' ? 260 : mv.grade === 'A' ? 160 : 90;
                    st.fans += fg;
                    team().forEach(x => addFans(x, 'stage', Math.round(fg * 0.2)));
                    if (cm && team().length > 1) { resOf(cm.id).center++; addFans(cm, 'stage', Math.round(fg * 0.15)); }
                    circleNote({ kind: 'mv', text: '《' + (mv.title || '主打') + '》MV 上線' + (cm && team().length > 1 ? '，' + cm.name + '站中間' : '') });
                    rep.notes.push(`《${mv.title || '主打'}》MV 拍完上線了，評級 ${mv.grade}，粉絲 +${fg}。去錄音室 CD 盒看`);
                    st.members.forEach(x => { x.sched = x.sched.map(s => s === 'mv_shoot' ? 'rest' : s); });   // 拍完了，課表上剩下的拍攝格換回休息
                    out.push(_fx(m, `《${mv.title || '主打'}》MV 殺青！`, `${mv.grade} 級`, 'good', 'clap', 'beam'));
                } else out.push(_fx(m, '再來一條，鏡頭往前推', `MV ${mv.doneDays}/${mv.needDays}`, '', 'clap', 'calm'));
                continue;
            }
            const pj = (st.projects || []).find(x => x.uid === sid);
            if (pj) {
                if (pj.doneDay !== d) {
                    runProject(pj, d, rep);
                    const asker = pj.req && st.members.find(x => x.id === pj.req.who);
                    if (asker) { asker.trust = clamp(asker.trust + 4 + (pj.req.best === d ? 2 : 0), 0, 100); rep.notes.push(`${asker.name}提的${pj.name}開成了，信任 +${4 + (pj.req.best === d ? 2 : 0)}`); }
                }   // 第一個輪到的人觸發整個企劃，其他參加的人只拿結果
                const r = pj.result || {};
                m.doing = pj.name;
                out.push(_fx(m, r.bubble || '', r.float || '', r.tone || 'good', pj.kind === 'live' ? 'phone' : 'bump', 'beam'));
                continue;
            }
            const rq = (st.reqs || []).find(x => x.uid === sid);
            if (rq) { out.push(runReq(rq, m, d, rep)); continue; }
            const mt = (st.meets || []).find(x => x.uid === sid);
            if (mt) { out.push(runMeet(mt, m, d, rep)); continue; }
            const job = st.activeJobs.find(x => x.uid === sid);
            if (job) {
                m.sta = clamp(m.sta + job.sta, 0, 100); m.doing = job.title;
                job.doneDays++;
                if (job.doneDays >= job.days) {
                    const perf = (m[job.reqStat] >= job.reqVal ? 1.15 : 0.9) + posPerf(m, job.reqStat);
                    const pay = Math.round(job.pay * perf * (job.onBest ? 1.1 : 1)), fg = Math.round(job.fans * perf * (m.traitKey === 'viral' ? 1.2 : 1));
                    st.money += pay; st.fans += fg; rep.earned += pay;
                    const fk = fanKindOf(job), pf = addFans(m, fk, jobPersonalFans(job));
                    if (m.bench) m.bench.ran = st.week;   // 練習生跑完自己的通告：想走的會留下來（benchTick）
                    circleNote({ kind: 'job', who: m.id, fan: fk, text: m.name + '跑完《' + job.title + '》' });
                    { const rr = resOf(m.id); rr.solo++; rr.jobs[fk] = (rr.jobs[fk] || 0) + 1; }
                    rep.jobs.push(`${job.title}（+ℛ${pay}、+${fg} 粉，${m.name}的${FAN_KIND[fk].n} +${pf}${job.onBest ? '，照甲方要的日子開拍多一成' : ''}）`);
                    if (job.key === 'live') (rep.lives = rep.lives || []).push({ id: 'lv_' + Date.now().toString(36) + d, kind: 'job', d, who: [m.id], name: job.title, from: job.from, fans: fg, extra: '' });   // 直播通告：那天停下來給「看直播」
                    st.activeJobs = st.activeJobs.filter(x => x.uid !== job.uid);
                    st.members.forEach(x => { x.sched = x.sched.map(s => s === job.uid ? 'rest' : s); });
                    out.push(_fx(m, '通告順利殺青！', `+ℛ${pay}`, 'good', 'bump', 'beam'));
                } else out.push(_fx(m, `跑通告（${job.doneDays}/${job.days}）`, `進度 ${job.doneDays}/${job.days}`, '', 'phone', 'smug'));
                continue;
            }
            m.sta = clamp(m.sta + 22, 0, 100); m.doing = '休息';
            out.push(_fx(m, '沒排工作就先喘口氣', '體力 +22', 'good', 'idle', 'calm'));
        }
        // 今天做完的企劃收掉（課表上那格之後顯示成休息）
        if ((st.projects || []).some(p => p.doneDay === d)) st.projects = st.projects.filter(p => p.doneDay !== d);
        if (rep && rep.log) st.members.forEach(m => { (rep.log[m.id] = rep.log[m.id] || [])[d] = m.doing || '休息'; });
        save();
        return out;
    }
    function runProject(pj, d, rep) {
        const liveBoost = pj.kind === 'live' && helperOn('live');
        pj.doneDay = d;
        const who = st.members.filter(x => x.sched[d] === pj.uid);
        const n = who.length || 1, names = who.map(x => x.name).join('、');
        const avgC = who.reduce((s, x) => s + x.charm, 0) / n;
        const k = PROJ_KIND[pj.kind];
        if (k.cost && st.money < k.cost) {
            pj.result = { bubble: '攝影棚訂不到，錢不夠', float: '沒拍成', tone: 'bad' };
            rep.notes.push(`${pj.name}（${names}）：錢不夠，沒拍成`);
            return;
        }
        st.money -= k.cost; rep.spent += k.cost;
        let f = 0, extra = '';
        if (pj.kind === 'merch') { f = Math.round((20 + 10 * n) * (helperOn('photo') ? 1.3 : 1)); st.rep = clamp(st.rep + 1, 0, 100); extra = '，口碑 +1'; }
        else if (n === 1) f = Math.round(30 + avgC * 1.2);
        else if (n === 2) {
            f = Math.round((40 + avgC * 1.5) * 1.3);
            if (Math.random() < 0.25) { st.rep = clamp(st.rep - 3, 0, 100); extra = '，但被說刻意炒 CP，口碑 -3'; st.cpRumor = { who: who.map(x => x.id), week: st.week }; st.forum.push(`【論壇】${names}雙人直播互動太刻意，有人說是公司安排的 CP。`); }
            else st.forum.push(`【熱搜】${names}雙人直播的默契被剪成精華，CP 粉連夜做圖。`);
        } else { f = Math.round(25 + avgC + 6 * n); who.forEach(x => x.mood = clamp(x.mood + 6, 0, 100)); extra = '，大家心情 +6'; }
        who.forEach(x => { x.sta = clamp(x.sta + k.sta, 0, 100); x.mood = clamp(x.mood + 4, 0, 100); });
        if (liveBoost) f = Math.round(f * 1.3);
        st.fans += f;
        if (pj.kind !== 'merch') who.forEach(x => addFans(x, 'close', Math.round(f * PERSONAL_SHARE / who.length)));
        who.forEach(x => { if (who.length > 1) resOf(x.id).group++; else resOf(x.id).solo++; });
        circleNote({ kind: pj.kind === 'merch' ? 'merch' : 'live', n: who.length, whoAll: who.map(x => x.id), text: pj.name + '（' + names + '）' });
        pj.result = { bubble: pj.kind === 'live' ? '謝謝大家來看～' : '這組照片拍得好', float: `粉絲 +${f}`, tone: 'good' };
        if (pj.kind === 'live') (rep.lives = rep.lives || []).push({ id: 'lv_' + Date.now().toString(36) + d, kind: 'proj', d, who: who.map(x => x.id), name: pj.name, fans: f, extra: extra.replace(/^，/, '') });
        rep.notes.push(`${pj.name}（${names}）：粉絲 +${f}${extra}`);
    }

    // ── 週末預估：照現在的課表估這週結束還剩多少（開始這週上面那塊）。通告只算這週做得完的；做不完的列「還差幾格」
    function forecast() {
        let train = 0, demo = 0, proj = 0, income = 0;
        const sched = (id) => st.members.reduce((s, m) => s + m.sched.filter(x => x === id).length, 0);
        st.members.forEach(m => m.sched.forEach(sid => { if (SLOTS[sid]) train += slotCost(sid); else if (sid === 'demo_rec' && demoCur()) demo += DEMO_COST; else if (sid === 'mv_shoot' && mvCur()) demo += MV_COST; }));
        (st.projects || []).forEach(p => { if (st.members.some(m => m.sched.includes(p.uid))) proj += PROJ_KIND[p.kind].cost; });
        const short = [];
        st.activeJobs.forEach(j => {
            const left = j.days - j.doneDays, have = sched(j.uid);
            if (have >= left) income += j.pay;
            else short.push({ title: j.title, need: left - have, leftW: j.leftW });
        });
        const fc = weeklyCost(), roy = royalty();
        const end = st.money - train - demo - proj - fc.total + income + roy;
        return { start: st.money, train, demo, proj, fixed: fc.total, income, royalty: roy, end, short };
    }
    function eventCtx(ev) {
        const who = ev.pickWho ? ev.pickWho(st) : pick(st.members);
        const c = { who };
        if (ev.pickOther) c.other = ev.pickOther(st, who) || who;
        return c;
    }
    // 每週事件留下的碎片：程式寫好的，不叫模型。{n}＝當事人、{o}＝另一位。
    //   feel＝那一刻的情緒本身：錄音室的靈感卡和寫詞只拿這個（照發生的事寫，詞會變成在描述那個場面）
    const EVENT_SPARK = {
        aircon: { moment: '冷氣壞掉那天，鏡子上全是霧', heart: '看不清自己，乾脆亂跳一通，好像還比較帥。', feel: '亂來也很帥', was: '看不清自己的時候，反而不怕跳錯了。' },
        snack: { moment: '晚上十一點，在宿舍翻櫃子找吃的', heart: '最後一包泡麵是我的，誰都別想。', feel: '半夜嘴饞', was: '餓的時候最想家，可是不能說。' },
        gift: { moment: '門口那袋寫著「第一排的人」的卡片', heart: '第一排的人，下次我會看著你唱。', feel: '想對你放電', was: '原來真的有人在等我們。' },
        quarrel: { moment: '跟{o}為了站位吵到大聲', heart: '中間那個位置，本來就該是我的。', feel: '囂張到底', was: '吵完才發現，我只是怕被丟在後面。' },
        scout: { moment: '戴帽子的人在門外看了很久', heart: '要看就看清楚，我可是最好看的那個。', feel: '我就是主角', was: '被看見的那幾分鐘，我連呼吸都在演。' },
        tired: { moment: '練到一半蹲在地上，眼前發白', heart: '再五分鐘，就五分鐘，讓我躺一下。', feel: '只想耍廢', was: '再撐一下就好，這句話我說了一百次。' },
        tri_visit: { moment: 'TRI 靠在門框上，看完一整段才開口', heart: '不說話？那我就當妳被我帥到了。', feel: '自戀一下', was: '她沒說好，但也沒說不好。' },
        tri_melody: { moment: '深夜群組裡那段三十秒的旋律', heart: '那段旋律，我一直在想是寫給誰的。', feel: '藏起來的心動', was: '我偷偷唱了一整晚，不敢傳出去。' },
        tri_fight: { moment: '副歌被說方向錯了，整段重錄', heart: '左耳進右耳出，我唱我的。', feel: '左耳進右耳出', was: '那句我其實很喜歡，只是沒人問我。' },
    };
    function addSpark(o) {
        if (!o || !o.moment || !o.who) return null;
        st.sparks = Array.isArray(st.sparks) ? st.sparks : [];
        const sp = { id: uid('sp_'), who: String(o.who).slice(0, 12), whoId: o.whoId || null, from: String(o.from || '').slice(0, 24), moment: String(o.moment).slice(0, 40), heart: String(o.heart || '').slice(0, 60), feel: String(o.feel || '').slice(0, 16), week: st.week, used: false };
        st.sparks.push(sp);
        // 最多留 30 張：先丟寫過歌的，再丟最舊的
        while (st.sparks.length > 30) { const i = st.sparks.findIndex(x => x.used); st.sparks.splice(i >= 0 ? i : 0, 1); }
        save();
        return sp;
    }
    // 舊存檔的碎片沒有 feel：每週事件那幾張照那句心裡話對回去補上；偶遇寫的舊碎片沒得補，錄音室拿心裡話當情緒
    function sparks() {
        return (st.sparks || []).filter(x => !x.used).map(x => {
            const e = Object.values(EVENT_SPARK).find(v => v.was === x.heart || (!x.feel && v.heart === x.heart));   // 12-08 改過字的舊碎片換成新的
            if (e) { x.heart = e.heart; x.feel = e.feel; }
            return x;
        });
    }
    function useSpark(id) { const x = (st.sparks || []).find(y => y.id === id); if (x) { x.used = true; save(); } return !!x; }
    function resolveEvent(ev, ctx, i, rep) {
        const ch = ev.choices[i];
        if (!ch) return '';
        const r = ch.run(st, ctx);
        const es = EVENT_SPARK[ev.key];
        if (es && ctx && ctx.who && ctx.who.name) addSpark({ who: ctx.who.name, whoId: ctx.who.id, from: ev.title, moment: es.moment.replace('{n}', ctx.who.name).replace('{o}', ctx.other && ctx.other.name || '隊友'), heart: es.heart, feel: es.feel });
        if (ev.npc) meet(ev.npc, 5);
        rep.notes.push(`${ev.title}：${r}`);
        save();
        return r;
    }
    function weeklyPay(m) { return st.stage < 3 ? 100 : (m.wage || 260); }
    function weeklyCost() {
        const save_ = st.members.filter(m => m.traitKey === 'budget').length * 150;
        const rent = Math.max(300, 650 - save_ - (helperOn('driver') ? 120 : 0));
        const wages = st.members.reduce((s, m) => s + weeklyPay(m), 0);
        return { rent, wages, total: rent + wages };
    }
    function royalty() { return st.stage >= 3 ? Math.round(st.fans * 0.9) : 0; }
    // ── 劇本延續記事（12-14）：叫模型寫的那幾種各存一份滾動的短記事——星圈每個圈 st.memo['cir:圈id']、直播 st.memo.live（加上一場三句 last）、
    //   團員兩兩記在 st.rel 那份的 memo。寫的那通帶舊的＋上次的重點，同一通回 <memo> 覆蓋；沒回、格式壞＝留舊的，不另外叫。舊存檔沒有＝從空的開始
    //   週日偶遇不用：第二次以後不叫模型（第一次那通就寫好 again1／again2）
    const MEMO_MAX = 200;
    const MEMO_ASK = `把到這次為止之後還用得到的事，更新成 2～4 行、${MEMO_MAX} 字內：聊過的話題、反覆出現的梗、誰跟誰的心結、還沒收尾在等的事。下次會照它往下接。`;
    const MEMO_AGAIN = '上面這些已經寫過了，不要重複，要往下接。';
    function memoBook() { if (!st.memo || typeof st.memo !== 'object') st.memo = {}; return st.memo; }
    function memoGet(key) { const m = memoBook()[key]; return m && typeof m === 'object' ? m : null; }
    function memoText(key) { const m = memoGet(key); return m && m.text ? m.text : ''; }
    const memoClean = (t) => String(t || '').replace(/<[^>]+>/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim().slice(0, MEMO_MAX);
    function memoSet(key, text, extra) {
        const t = memoClean(text), old = memoGet(key) || {};
        if (!t && !extra) return false;
        memoBook()[key] = Object.assign({}, old, t ? { text: t, w: st.week } : {}, extra || {});
        save();
        return !!t;
    }
    // 回覆裡的 <memo id="…">…</memo> 全部拿出來（id 沒寫＝''），回傳拿掉之後的字
    function memoPull(raw) {
        const memos = {};
        const text = String(raw || '').replace(/<memo\b([^>]*)>([\s\S]*?)<\/memo>/gi, (_, a, b) => { const id = ((a.match(/id\s*=\s*"([^"]*)"/) || [])[1] || '').trim(); memos[id] = b; return ''; });
        return { text, memos };
    }
    // 記事＋上次的重點（沒有就不帶），接在給模型的事實後面
    function memoLines(key, recent) {
        const m = memoGet(key), last = recent || (m && m.last) || [];
        if (!(m && m.text) && !last.length) return [];
        return [m && m.text ? '之前的記事：' + m.text : '', last.length ? '上次的重點：' + last.join('；') : '', MEMO_AGAIN];
    }
    // 這條線的企劃現況，整理成幾行交給寫正文的 AI（os_line_panel.js 每輪問一次；不開面板也答得出來：面板沒開著就直接讀那份存檔）。
    //   回 ''＝現在不在素顏企劃線。只讀不寫；行數固定在十幾行以內，團員再多也是一人一行。
    // 給模型的團名那句（取過才有）
    function teamLine(s) { const T = win.OS_RAW_TEAM || window.OS_RAW_TEAM; return T && T.line ? T.line(s || st) : ''; }
    // 這條線的經營開始了沒（選過團別才算）：線的面板拿它分「序章」和「經營中」
    async function lineStarted() {
        const id = await currentId();
        if (!id) return false;
        const s = (st && owner === id) ? st : await readSave(id);
        return !!(s && s.phase === 'play' && s.team);
    }
    // 還沒選團別時帶給正文的那兩位：選哪一邊，就由哪一位當主唱起步（startGame 的 makeLead）
    function leadCard(team) {
        const L = LEADS[team], p = L.profile, a = L.app;
        return [`${L.name}（${L.age} 歲）`,
            `　來歷：${p.found}`, `　平常：${p.life}`, `　個性：${p.personality}`, `　想要的：${p.why}`, `　小動作：${p.habits}`, `　說話：${p.voice}`,
            `　外表：${a.hair}, ${a.hairColor} hair, ${a.eyes} eyes, ${a.skin} skin, ${a.outfit}, ${a.feature}`].join('\n');
    }
    // 選完團別後，沒留在這一組的那位：從團別反推（不另存欄位，舊存檔也有）。不是團員，正文要一直記得他在哪
    function otherLead(team) {
        const k = team === 'girl' ? 'boy' : 'girl', L = LEADS[k], p = L.profile, a = L.app;
        return [`公司另一組新人企劃：${L.name}（${L.age} 歲）在團別定下來那天調過去，當那邊${k === 'girl' ? '女團' : '男團'}的主唱。人還在 VGB，不是這個團的團員；兩組用同一筆新人預算和同一位製作人的時間，彼此是對手。那一組的名稱、經理、其他成員還沒定，正文不替它取名。`,
            `　個性：${p.personality}`, `　想要的：${p.why}`, `　說話：${p.voice}`,
            `　外表：${a.hair}, ${a.hairColor} hair, ${a.eyes} eyes, ${a.skin} skin, ${a.outfit}, ${a.feature}`];
    }
    // ── 對手線（12-22）：公司另一組的新人團，主唱就是沒留在這一組的那位（從團別反推，不存）。團名、經理、其他成員沒定，一律只寫「那一組」。
    //   打歌名次存 st.promo.other（那一組這週第幾名）、st.rival＝{ up 我們在前面幾次, down 幾次 }；都用算的，不叫模型
    function rivalLead(s) { s = s || st; return s && s.team ? LEADS[s.team === 'girl' ? 'boy' : 'girl'] : null; }
    const rivalKnown = (s) => { s = s || st; const L = rivalLead(s); return !!L && !(s.members || []).some(m => m.lead === L.lead); };
    // 給主戲、星圈那幾通的一段；full＝這場就是演他們
    function rivalText(full) {
        if (!rivalKnown()) return '';
        const L = rivalLead(), p = L.profile, v = st.rival || {}, h = st.team === 'girl' ? '他' : '她', met = (st.people || []).find(x => x.fixed === 'rival');
        const rank = (v.up || v.down) ? `上音樂節目比過 ${(v.up | 0) + (v.down | 0)} 次，這個團在前面 ${v.up | 0} 次。` : '';
        const base = `公司另一組的新人${st.team === 'girl' ? '男' : '女'}團，主唱是${L.name}（${L.age} 歲）。${h}以前跟這個團的主唱在同一間排練室練過，分組那天調過去；兩組搶同一筆預算和同一位製作人的時間。那一組的團名、經理、其他成員還沒公布，不要替他們取名。${rank}`;
        return full ? `${base}\n${L.name}的個性：${p.personality}\n${L.name}想要的：${p.why}\n${L.name}說話：${p.voice}` : base + (met ? `${h}跟經紀人私下遇過，熟度：${['陌生', '認識', '熟', '很熟'][bondStage(met.v)]}。` : '');
    }
    // 音樂節目同一集，那一組排第幾：跟我們差一到三名，有時在前有時在後，不會同名次
    function rivalRank(rank) {
        if (!rivalKnown()) return 0;
        let o = rank + pick([-2, -1, 1, 1, 2, 3]);
        if (o < 1 || o > 10) o = rank <= 5 ? rank + 1 : rank - 1;
        const v = st.rival = st.rival || { up: 0, down: 0 };
        if (rank < o) v.up = (v.up | 0) + 1; else v.down = (v.down | 0) + 1;
        return o;
    }
    // 出道公演結束時台下那一句（寫好的，不叫模型）
    function rivalAtShow(passed) {
        if (!rivalKnown()) return '';
        const n = rivalLead().name;
        return passed ? `${n}坐在最後一排，看完整場才走。` : `${n}也在台下，散場時跟大家揮了揮手。`;
    }
    // ── 負責人黎昂對這個團的態度（12-25）：0 不管｜1 嘴上嫌、心裡有數｜2 真的在管。從存檔反推、不另外存。
    //   前期不給錢也不進公司；轉折是主線 m2_leon 那一節（os_raw_plot.js），正在演那一節的時候還算 1，演完才是 2。
    //   外出好處（goOut）、聯絡簿、電話留言、給正文的現況都看這裡，改階段只改這一份
    const LEON = [
        { role: '掛名負責人', out: '負責人平常窩在這裡修車，不太管企劃的事，去了有冰飲喝。',
          story: '練習生班是他爸塞給他的，他一直沒管，人走到剩兩個才找你來顧。平常窩在 E 區車廠修車，事情都讓你決定。',
          brief: '還沒把這個團當成自己的事。人在車廠，不進公司、不去排練室，企劃的事推給主角決定；手上沒有多的錢可以貼（母親擋著）。' },
        { role: '掛名負責人', out: '負責人嘴上說麻煩，冰飲倒是每次都多備一箱。',
          story: '嘴上還是嫌麻煩，人也不進公司，但團員的名字和聲音他都記得，誰狀況不對他聽得出來。',
          brief: '嘴上照樣嫌麻煩，人也還是不進公司，但是團員的名字和聲音他都記得，誰的狀況不對聽得出來，只私下跟主角講。還不會主動插手、不會自己跑來看練習，也不出錢。' },
        { role: '負責人', out: '負責人現在真的在管了：會掏補貼，也會聽你們最近練的歌。',
          story: '現在真的在管這個團：會來排練室出主意，會跟 TRI 吵。週日去車廠找他，他會掏補貼，也聽得出誰的聲音要調。',
          brief: '已經把這個團當成自己的人。會自己走進排練室，對歌、舞台和通告出主意，跟 TRI 意見不合會當面吵，也會動用 E 區的人脈幫忙。嘴上不承認自己上心，母親看在眼裡，沒有說破。' },
    ];
    // 正在演轉折那一節
    function leonTurning(s) {
        const t = s.tale;
        return !!(t && t.state === 'playing') && (t.focus ? !!t.focus.plot && t.focus.id : t.plot && t.plot.id) === 'm2_leon';
    }
    function leonLine(s) {
        const k = leonStage(s);
        if (leonTurning(s)) return '負責人黎昂現在的態度：正在轉變。主線那件事發生之前，他還是不進公司、嘴上嫌麻煩；演到那裡，他才第一次自己走進公司，之後真的開始管這個團。嘴上還是不承認自己上心。';
        return `負責人黎昂現在的態度：${LEON[k].brief}${k < 2 ? '照這個程度寫，不要提早寫他變得更關心。' : ''}`;
    }
    function leonStage(s0) {
        const s = s0 || st;
        if (!s) return 0;
        if (s.plot && s.plot.done && s.plot.done.m2_leon != null && !leonTurning(s)) return 2;
        return s.stage >= 2 || ((s.bond && s.bond.leon && s.bond.leon.v) || 0) >= 44 ? 1 : 0;   // 過了月考，或去找過他兩次
    }
    async function lineBrief() {
        const id = await currentId();
        if (!id) return '';
        const s = (st && owner === id) ? st : await readSave(id);
        if (!s || s.phase !== 'play' || !s.team) {
            return ['還沒開始經營：團別還沒選，沒有團名、課表、通告和數字。',
                `排練室現在有兩位練習生。玩家選男團，就由${LEADS.boy.name}留在這一組當主唱起步；選女團，就由${LEADS.girl.name}留在這一組當主唱起步。另一位同一天調到公司另一組新人企劃，在那邊的團當主唱，沒有離開公司。`,
                leadCard('boy'), leadCard('girl')].join('\n');
        }
        const nameOf = (sid) => {
            if (SLOTS[sid]) return SLOTS[sid].name;
            if (sid === 'demo_rec') return '錄 Demo';
            if (sid === 'mv_shoot') return '拍 MV';
            if (sid === 'music_show') return '音樂節目';
            const hit = [].concat(s.projects || [], s.activeJobs || [], s.reqs || [], s.meets || []).find(x => x && x.uid === sid);
            return (hit && (hit.name || hit.title)) || '休息';
        };
        const stage = s.stage >= 3 ? '已出道' : s.stage === 2 ? '錄首張 Demo' : '練習生班（還沒過月考）';
        // 正在劇情裡演的那一週：面板的週數已經往前走了一週，課表也是下一週的，這兩樣不給（那一週排了什麼在劇本裡）
        const acting = s.tale && s.tale.state === 'playing' ? s.tale : null;
        const out = [`第 ${acting ? acting.week : s.week} 週${acting ? '結束時' : ''}，${s.team === 'girl' ? '女團' : '男團'}，${stage}。資金 ${s.money}、粉絲 ${s.fans}、口碑 ${s.rep || 0}。${teamLine(s)}`];
        const ms = s.members || [], benched = ms.filter(m => m.bench).length;
        out.push(ms.length ? `${benched ? `出道組 ${ms.length - benched} 人、練習生 ${benched} 人` : `團員 ${ms.length} 人`}${acting ? '' : `（括號裡是這週週一到週六排的事${s.plan && s.plan.week === s.week && s.plan.k === 'self' ? '，訓練課是團員自己排的' : ''}）`}：` : '還沒有團員。');
        ms.forEach(m => {
            out.push(`${m.name}（${m.age ? m.age + ' 歲，' : ''}${m.bench ? '練習生，還沒出道，' + (m.bench.leave ? '最近在想要不要離開公司，' : '') : ''}${roleIn(s, m)}，個性：${m.trait}）唱 ${m.vocal}、跳 ${m.dance}、魅力 ${m.charm}，心情 ${m.mood}、體力 ${m.sta}`
                + (acting ? '' : `（${(m.sched || []).map(nameOf).join('、')}）`));
        });
        if (!ms.some(m => m.lead === LEADS[s.team === 'girl' ? 'boy' : 'girl'].lead)) out.push(...otherLead(s.team));
        out.push(leonLine(s));
        const back = (s.staff || []).map(m => `${m.name}（${(STAFF.find(x => x.k === m.job) || STAFF[0]).name}）`);
        if (back.length) out.push('從練習生轉到幕後、還在公司的人：' + back.join('、') + '。');
        const gone = (s.gone || []).filter(g => s.week - g.w <= 8);
        if (gone.length) out.push('等不到出道、自己離開公司的練習生：' + gone.map(g => `${g.name}（第 ${g.w} 週走的）`).join('、') + '。');
        const jobs = (s.activeJobs || []).map(j => j && j.title).filter(Boolean);
        if (jobs.length) out.push('手上的通告：' + jobs.join('、'));
        const rep = s.lastReport;
        if (rep && !acting) {
            const notes = (rep.notes || []).slice(-4);
            out.push(`上週：收入 ${rep.earned || 0}、支出 ${rep.spent || 0}` + (notes.length ? '；' + notes.join('；') : ''));
        }
        return out.join('\n');
    }
    function newReport() { return { earned: 0, spent: 0, jobs: [], notes: [], fans0: st ? st.fans : 0, rep0: st ? st.rep : 0,
        // 這週的劇本要用（os_raw_tale.js）：開跑前每個人的數值、每天做了什麼（stepDay 記；週末結算會改課表和週數，事後查不到）
        m0: st ? Object.fromEntries(st.members.map(m => [m.id, { vocal: m.vocal, dance: m.dance, charm: m.charm, sta: m.sta, mood: m.mood, trust: m.trust == null ? 60 : m.trust }])) : {}, log: {},
        by: st ? planBy() : null }; }   // by：訓練誰排的、各自的目標（同樣要趁週數還沒往前走記下）
    // ── 團員之間（12-10）：兩兩一份關係 st.rel['甲id|乙id']＝{ v 冷熱 -100～100, line 現在一句話, log: [{ w 第幾週, d 週幾, text, big }] }。
    //   跑一週時偶爾挑一對發生小事（叫模型那通在畫面那支 os_raw_agency_ui.js 的 Pair），寫完照它回的冷熱、那句話記進來；下一場帶著舊的寫。
    //   一週最多幾場、自動還是手動由她調（st.relCfg.perWeek 0～3；自動擲骰走 OS_TRIGGER 'raw_pair'）。
    const REL_MAX_WEEK = 3;
    function relKey(a, b) { return [a, b].sort().join('|'); }
    function rels() { if (!st.rel || typeof st.rel !== 'object') st.rel = {}; return st.rel; }
    function relOf(a, b) { return rels()[relKey(a, b)] || null; }
    function relCfg() { const c = Object.assign({ perWeek: 2 }, st && st.relCfg || {}); c.perWeek = clamp(Math.round(c.perWeek), 0, REL_MAX_WEEK); return c; }
    function setRelCfg(c) { st.relCfg = Object.assign(relCfg(), c || {}); st.relCfg.perWeek = clamp(Math.round(st.relCfg.perWeek), 0, REL_MAX_WEEK); save(); emit(); return relCfg(); }
    function relApply(a, b, o) {
        if (!a || !b || a === b || !st.members.some(m => m.id === a) || !st.members.some(m => m.id === b)) return null;
        const k = relKey(a, b), r = rels()[k] || (rels()[k] = { v: 0, line: '', log: [] });
        r.v = clamp(r.v + clamp(Math.round(Number(o.delta) || 0), -15, 15), -100, 100);
        if (o.line) r.line = String(o.line).slice(0, 40);
        if (o.text) { r.log.unshift({ w: st.week, d: o.day == null ? -1 : o.day, text: String(o.text).slice(0, 120), big: !!o.big, id: o.id || '', lines: Array.isArray(o.lines) ? o.lines.slice(0, 6).map(x => ({ who: String(x.who || ''), text: String(x.text || '').slice(0, 80) })) : [] }); r.log = r.log.slice(0, 12); }
        // 吵翻、變親近也動一點心情（小事件不動數值太多：關係本身就是結果）
        const ma = st.members.find(m => m.id === a), mb = st.members.find(m => m.id === b), dm = clamp(Math.round((Number(o.delta) || 0) / 3), -4, 4);
        [ma, mb].forEach(m => { if (m && dm) m.mood = clamp(m.mood + dm, 0, 100); });
        save(); emit();
        return r;
    }
    // 挑一對：那天一起上同一堂課的、中心位和被冷落的、還沒什麼交情的比較容易被挑到；這週發生過的那對先不挑
    function pairPick(d, used) {
        const ms = st.members;
        if (ms.length < 2) return null;
        const res = (id) => (st.res && st.res[id]) || {};
        const cands = [];
        for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
            const a = ms[i], b = ms[j], k = relKey(a.id, b.id);
            if (used && used.has(k)) continue;
            const r = rels()[k], why = [];
            let w = 1;
            if (d != null && d >= 0 && a.sched && b.sched && a.sched[d] && a.sched[d] === b.sched[d] && a.sched[d] !== 'rest') { w += 2; why.push('今天一起上同一堂'); }
            if (!r || !r.line) { w += 1.5; why.push('還沒什麼交情'); }
            else if (Math.abs(r.v) >= 30) { w += 0.8; why.push(r.v > 0 ? '最近走得很近' : '最近不太對盤'); }
            const ca = res(a.id).center || 0, cb = res(b.id).center || 0;
            if (Math.abs(ca - cb) >= 2) { w += 1; why.push('中心位一直是' + (ca > cb ? a.name : b.name)); }
            if (Math.abs(a.mood - b.mood) >= 30) { w += 0.6; why.push((a.mood < b.mood ? a.name : b.name) + '心情很差'); }
            cands.push({ a: a.id, b: b.id, w, why });
        }
        if (!cands.length) return null;
        let x = Math.random() * cands.reduce((s, c) => s + c.w, 0);
        for (const c of cands) { x -= c.w; if (x <= 0) return c; }
        return cands[cands.length - 1];
    }
    // 給模型的事實（中文）：兩人是誰、今天做了什麼、心情體力、資源帳、這週的事、兩人之前的關係和發生過的事
    function pairBrief(a, b, d, notes) {
        const A = st.members.find(m => m.id === a), B = st.members.find(m => m.id === b);
        if (!A || !B) return '';
        const res = (id) => (st.res && st.res[id]) || {};
        const one = (m) => {
            const P = m.profile || {}, x = res(m.id);
            return [`${m.name}（${m.age ? m.age + ' 歲，' : ''}${roleOf(m)}，個性：${m.trait}${P.tagline ? '，' + P.tagline : ''}）`,
                d != null && d >= 0 ? `今天：${m.doing || '休息'}` : '', `心情 ${m.mood}、體力 ${m.sta}、對經紀人的信任 ${m.trust != null ? m.trust : 60}`,
                `站過中心位 ${x.center || 0} 次、分到的歌詞 ${x.lines || 0} 行`, P.voice ? `講話：${P.voice}` : ''].filter(Boolean).join('；');
        };
        const r = relOf(a, b);
        return [`第 ${st.week} 週${d != null && d >= 0 ? '週' + DAYS[d] : ''}，${st.members.length} 人的${st.team === 'girl' ? '女團' : '男團'}練習生班（素顏企劃，維斯頓娛樂底下）。${teamLine()}`,
            one(A), one(B),
            (notes && notes.length ? '這週發生的事：' + notes.slice(-5).join('；') : ''),
            r && r.line ? `兩人現在：${r.line}（冷熱 ${r.v}）` : '兩人之前沒什麼交集。',
            r && r.log.length ? '之前發生過：' + r.log.slice(0, 3).map(x => `第 ${x.w} 週：${x.text}`).join('；') : '',
            r && r.memo ? '之前的記事：' + r.memo : '', r && (r.memo || r.log.length) ? MEMO_AGAIN : ''].filter(Boolean).join('\n');
    }

    // 週六晚上結算：固定開銷、版稅、通告期限、下一週

    // ── 星圈（12-08 起）：全團一個圈＋每人一個圈，照粉絲數排。每個圈的大粉是固定的帳號，各有一個執念（want）；
    //   誰會出現、對這陣子的事開不開心、什麼時候爬牆，都在這裡用規則算。模型只在「刷新星圈」那一通把話寫出來、替新大粉取名字和個性。
    //   這週發生的事記在 circle.feed（通告殺青、直播、Demo、公演、八卦板），刷新時交給模型當材料，刷完清掉已經寫過的
    const CIRCLE_SLOTS = { group: [200, 800, 2000], member: [15, 45, 100] };   // 粉絲數到這些門檻，圈裡多一個大粉（個人圈 12-14 照通告個人粉變少一起降）
    const WANTS = {
        stage: '想看他站上舞台、唱跳的現場', solo: '想要他有個人的歌和個人的通告', variety: '想看他多上綜藝、展現個性',
        drama: '想看他演戲', cp: '在嗑他跟某個團員', care: '心疼他，怕公司把他操壞', all: '只想看全團一起的活動',
    };
    const WANT_OF_KIND = { music: 'stage', stage: 'stage', close: 'cp', variety: 'variety', drama: 'drama', face: 'solo' };
    const POSTS_KEEP = 30, FEED_KEEP = 40;
    function circleState() {
        st.circle = st.circle && typeof st.circle === 'object' ? st.circle : {};
        const c = st.circle;
        c.fans = c.fans && typeof c.fans === 'object' ? c.fans : {};
        c.posts = Array.isArray(c.posts) ? c.posts : [];
        c.feed = Array.isArray(c.feed) ? c.feed : [];
        return c;
    }
    function circleNote(o) {
        const c = circleState();
        c.feed.push(Object.assign({ week: st.week }, o));
        if (c.feed.length > FEED_KEEP) c.feed = c.feed.slice(-FEED_KEEP);
    }
    // 有哪些圈、照粉絲數排（全團的照全團粉絲，個人的照個人粉）
    function circles() {
        const list = [{ id: 'group', name: st.teamName || '素顏企劃 RAW', group: true, fans: st.fans }]
            .concat(st.members.map(m => ({ id: m.id, name: m.name, group: false, fans: personalFans(m), role: roleOf(m), route: routeOf(m) })));
        return list.sort((a, b) => b.fans - a.fans);
    }
    function slotsOf(cir) { return (cir.group ? CIRCLE_SLOTS.group : CIRCLE_SLOTS.member).filter(n => cir.fans >= n).length; }
    // 這個圈現在該有的大粉：缺的先補一個空位（只定執念，名字和個性等模型取）
    function fansOf(id) { const c = circleState(); c.fans[id] = Array.isArray(c.fans[id]) ? c.fans[id] : []; return c.fans[id]; }
    function fillSlots(cir) {
        const have = fansOf(cir.id).filter(f => !f.gone), need = slotsOf(cir) - have.length;
        const m = cir.group ? null : st.members.find(x => x.id === cir.id);
        for (let i = 0; i < need; i++) {
            const used = new Set(fansOf(cir.id).filter(f => !f.gone).map(f => f.want));
            let want;
            if (cir.group) want = pick(['all', 'stage', 'cp', 'care'].filter(w => !used.has(w)) .concat(['all']));
            else {
                const fk = (m && m.fanKinds) || {}, lead = Object.keys(fk).filter(k => FAN_KIND[k] && fk[k] > 0).sort((x, y) => fk[y] - fk[x])[0];   // 還沒成路線（個人粉 30 以下、15 就有第一個大粉）：照他現在最多的那種粉
                const rt = routeOf(m), first = rt ? WANT_OF_KIND[rt.kind] : lead ? WANT_OF_KIND[lead] : null;
                const pool = Object.keys(WANTS).filter(w => w !== 'all' && !used.has(w));
                want = first && !used.has(first) ? first : pick(pool.length ? pool : ['solo']);
            }
            fansOf(cir.id).push({ id: uid('bf_'), want, love: 60, since: st.week, unmet: 0, handle: '', persona: '', tag: '' });
        }
    }
    // 這陣子的事合不合大粉的執念：合＝開心、連兩次沒有＝不滿、愛降到底＝爬牆（下次刷新寫告別貼文後離開）
    function metWant(f, cir, feed) {
        if (cir.group && feed.some(x => x.kind === 'leave')) return false;   // 有人走了，全團的大粉都不高興
        const mine = cir.group ? feed : feed.filter(x => x.who === cir.id || (x.whoAll || []).includes(cir.id));
        const has = (fn) => mine.some(fn);
        switch (f.want) {
            case 'stage': return !has(x => x.kind === 'snub') && (has(x => x.kind === 'job' && (x.fan === 'stage' || x.fan === 'music')) || has(x => x.kind === 'show' || x.kind === 'center'));
            case 'solo': return !has(x => x.kind === 'snub') && (has(x => x.kind === 'job' || x.kind === 'center' || x.kind === 'card') || has(x => x.kind === 'part' && x.n >= 8));
            case 'variety': return has(x => x.kind === 'job' && x.fan === 'variety');
            case 'drama': return has(x => x.kind === 'job' && x.fan === 'drama');
            case 'cp': return has(x => x.kind === 'live' && x.n === 2);
            case 'care': return !has(x => x.kind === 'tired');
            case 'all': return has(x => x.kind === 'live' && x.n > 2) || has(x => x.kind === 'demo' || x.kind === 'show' || x.kind === 'card' || x.kind === 'postcard' || x.kind === 'cd');
        }
        return false;
    }
    function moodOfFans(feed) {
        const out = [], hog = hogNow();
        for (const cir of circles()) {
            fillSlots(cir);
            for (const f of fansOf(cir.id)) {
                if (f.gone) continue;
                // 先算好放 f.next，貼文真的收回來（circleApply）才算數；刷新失敗不會讓大粉白白掉愛
                const met = metWant(f, cir, feed);
                const love = Math.max(0, Math.min(100, f.love + (met ? 8 : f.want === 'care' ? -10 : -5))), unmet = met ? 0 : f.unmet + 1;
                f.next = { love, unmet };
                f.stance = love < 15 ? 'leaving' : met ? 'happy' : unmet >= 2 || (hog && !cir.group && cir.id !== hog.id && team().some(m => m.id === cir.id)) || (cir.group && feed.some(x => x.kind === 'leave')) ? 'upset' : 'calm';
                out.push({ cir, f });
            }
        }
        return out;
    }
    // 刷新那一通要的材料（純資料，提示詞在畫面那支組）：每個圈、圈裡的大粉和他們這次的心情、這陣子發生的事
    function circleBrief() {
        const c = circleState(), feed = c.feed.slice();
        (st.forum || []).forEach(t => feed.push({ week: st.week, kind: 'buzz', text: String(t).replace(/^【[^】]+】/, '') }));
        const hog = hogNow();
        if (hog) feed.push({ week: st.week, kind: 'hog', whoAll: team().map(m => m.id), text: `團裡的${posHeld(hog, TITLES).map(p => p.name).join('、')}都是${hog.name}` });
        const fanMood = moodOfFans(feed);
        st.members.filter(m => m.sta < 30).forEach(m => { if (!feed.some(x => x.kind === 'tired' && x.who === m.id)) feed.push({ week: st.week, kind: 'tired', who: m.id, text: m.name + '體力見底了' }); });
        return {
            week: st.week, team: st.team, rival: debuted() ? rivalText() : '', resSince: resSince(), res: resTable(),
            circles: circles().map(cir => ({
                id: cir.id, name: cir.name, group: cir.group, fans: cir.fans, role: cir.role || '', route: cir.route ? cir.route.name : '',
                news: (cir.group ? feed : feed.filter(x => x.who === cir.id || (x.whoAll || []).includes(cir.id))).map(x => x.text).filter(Boolean).slice(-6),
                bigFans: fanMood.filter(x => x.cir.id === cir.id).map(x => ({ id: x.f.id, handle: x.f.handle, persona: x.f.persona, tag: x.f.tag, want: WANTS[x.f.want], stance: x.f.stance, isNew: !x.f.handle,
                    last: (c.posts.slice().reverse().find(p => p.fan === x.f.id && p.circle === cir.id) || {}).text || '' })),
                memo: memoText('cir:' + cir.id),
            })),
        };
    }
    // 模型寫回來的東西收進存檔：新大粉的名字個性、每個圈的貼文；爬牆的離開；這次用掉的事清掉
    function circleApply(res) {
        const c = circleState();
        const byId = {};
        Object.keys(c.fans).forEach(k => c.fans[k].forEach(f => { byId[f.id] = f; }));
        (res.fans || []).forEach(x => { const f = byId[x.id]; if (f && !f.handle) { f.handle = String(x.handle || '').slice(0, 20); f.persona = String(x.persona || '').slice(0, 60); f.tag = String(x.tag || '').slice(0, 8); } });
        const at = Date.now();
        (res.posts || []).forEach(p => {
            if (!p || !p.circle || !p.text) return;
            const f = p.fan ? byId[p.fan] : null;
            c.posts.push({ id: uid('cp_'), at, week: st.week, circle: p.circle, fan: f ? f.id : null, by: f ? (f.handle || '大粉') : String(p.by || '路人').slice(0, 16), tag: f ? f.tag : '', kind: p.kind === 'table' ? 'table' : '', text: String(p.text).slice(0, 220), likes: 5 + Math.floor(Math.random() * (f ? 300 : 60)), replies: Math.floor(Math.random() * (f ? 60 : 12)) });
        });
        Object.keys(res.memos || {}).forEach(id => { if (circles().some(x => x.id === id)) memoSet('cir:' + id, res.memos[id]); });
        Object.keys(c.fans).forEach(k => { c.fans[k].forEach(f => { if (f.next) { f.love = f.next.love; f.unmet = f.next.unmet; delete f.next; } if (f.stance === 'leaving') f.gone = st.week; }); });
        const keep = {};
        c.posts = c.posts.slice().reverse().filter(p => { keep[p.circle] = (keep[p.circle] || 0) + 1; return keep[p.circle] <= POSTS_KEEP; }).reverse();
        c.feed = [];
        c.lastWeek = st.week; c.lastAt = at;
        save(); emit();
    }
    function circlePosts(id) { return circleState().posts.filter(p => p.circle === id).slice().reverse(); }
    function circleFans(id) { return fansOf(id).filter(f => !f.gone && f.handle); }

    function endWeek(rep) {
        const fc = weeklyCost(), passive = royalty();
        const restWk = planNow() && planNow().k === 'rest', restOk = _hintWeek(rep);
        rep.form = st.members.map(m => { const f0 = formOf(m); m.form = clamp(f0 + FORM_WEEK + (restWk || restOk[m.id] ? FORM_REST_WEEK : 0), 0, 100); return { id: m.id, name: m.name, form: f0, sigs: sigList(m).filter(s => s.on).map(s => s.name) }; });   // 週報記這週結束時的狀態（週日回之前）
        if (planNow() && planNow().k === 'team' && st.members.length > 1) {   // 合練磨合：全團一起練了一週，每一對熟一點
            st.members.forEach((a, i) => st.members.slice(i + 1).forEach(b => relApply(a.id, b.id, { delta: 3 })));
            rep.notes.push('這週全團一起合練，彼此熟了一點');
        }
        st.money += passive - fc.total;
        rep.earned += passive; rep.spent += fc.total;
        rep.rent = fc.rent; rep.wages = fc.wages; rep.trainee = st.stage < 3; rep.royalty = passive;
        const rl = releaseOf();
        if (rl && !rl.noted) { rl.noted = true; rep.notes.push(`《${rl.title}》實體 CD 首週 ${rl.sales} 張（${rl.grade}），公司實拿 ℛ${rl.net}，新粉 +${rl.fans}`); }
        const kept = [];
        for (const j of st.activeJobs) {
            j.leftW--;
            if (j.leftW <= 0) {
                st.money -= 400; rep.spent += 400;
                rep.notes.push(`通告《${j.title}》逾期違約 -ℛ400`);
                st.members.forEach(x => { x.sched = x.sched.map(s => s === j.uid ? 'rest' : s); });
            } else kept.push(j);
        }
        st.activeJobs = kept;
        expireBlocks(rep);
        rep.week = st.week;
        rep.forum = st.forum.slice(-2);
        st.forum = [];
        st.week++;
        st.sundayOutDone = false;
        st.members.forEach(m => { m.doing = '週日休整'; });
        // 紅標通告：沒回的倒數，過期當沒接；出道後照間隔丟新的一張
        const rt = redOpen();
        if (rt && --rt.leftW <= 0) {
            rt.open = false; rt.expired = true;
            if (st.bond && st.bond.liana) st.bond.liana.v = clamp(st.bond.liana.v - 10, 0, 100);
            rep.notes.push(`紅標通告《${rt.job.title}》兩週沒回，公司記了一筆`);
        }
        redMaybe(rep);
        refreshJobBoard();
        benchTick(rep);
        // 打歌：進到最後一週記決戰；打歌期過了把課表上剩的音樂節目格換回休息
        if (st.promo && !st.promo.result) st.promo.final = promoIdx() === st.promo.weeks - 1;
        if (!promoOn()) st.members.forEach(m => { m.sched = m.sched.map(x => x === 'music_show' ? 'rest' : x); });
        rep.fansD = st.fans - (rep.fans0 != null ? rep.fans0 : st.fans); rep.repD = (st.rep || 0) - (rep.rep0 != null ? rep.rep0 : st.rep || 0);
        const ng = nextGoal();
        if (ng) rep.next = ng.text;
        st.lastReport = rep;
        save(); emit();
        return rep;
    }

    // ── 週日外出（原型 renderMap 的四個地點）
    function avg(k, list) { const l = list || st.members; return l.length ? Math.round(l.reduce((s, m) => s + m[k], 0) / l.length) : 0; }
    function outings() {
        const canExam = st.stage === 1 && avg('vocal') >= 34 && avg('dance') >= 34 && avg('charm') >= 34;
        return [
            { id: 'leon', icon: 'fa-wrench', title: 'E 區車廠', sub: '找黎昂', desc: LEON[leonStage()].out, disabled: st.sundayOutDone },
            { id: 'exam', icon: 'fa-building', title: 'VGB 會議室', sub: st.stage === 1 ? '申請月考' : '拜訪高層',
              desc: st.stage === 1 ? (canExam ? '全團平均唱、跳、魅都到 34 了，通過就能錄首張 Demo。' : `全團平均唱、跳、魅都要 34 才能申請（現在 ${avg('vocal')}／${avg('dance')}／${avg('charm')}）。`) : '向莉安娜回報企劃進度，提升公司口碑。',
              disabled: st.sundayOutDone || (st.stage === 1 && !canExam) },
            { id: 'dorm', icon: 'fa-house', title: '練習生宿舍', sub: '找大家談心', desc: '一起吃泡麵聊心事，全員體力和心情都會回來。', disabled: st.sundayOutDone },
            ...Object.entries(SPOTS).map(([id, p]) => ({ id, icon: p.icon, title: p.title, sub: p.sub, desc: p.desc, disabled: st.sundayOutDone, meet: true })),
            { id: 'studio', icon: 'fa-sliders', title: '錄音室', sub: '寫歌・聽 Demo',
              desc: (() => { const dq = demoCur(), done = demoQueue().filter(x => x.state === 'done').length;
                  return done ? `有 ${done} 首錄好了，去聽、收進抽屜。` : dq ? `《${dq.title}》錄製中（${dq.doneDays}/${dq.needDays} 天），在課表排「錄 Demo」。` : st.demo.unlocked ? '寫一首新歌，寫好排進課表錄。' : '通過月考後才能進錄音室。'; })(),
              disabled: !st.demo.unlocked, free: true },
        ];
    }
    function goOut(id) {
        if (id !== 'studio' && st.sundayOutDone) return null;
        let msg = '';
        if (id === 'leon') {
            const k = leonStage(), low = st.members.slice().sort((a, b) => a.vocal - b.vocal)[0];
            meet('leon', 8);
            st.members.forEach(m => m.mood = clamp(m.mood + 10, 0, 100));
            if (k < 2) msg = k ? '黎昂嘴上說麻煩，冰飲早就備好一箱，全員心情 +10' : '黎昂從冰箱搬出一箱冰飲打發你們，全員心情 +10';
            else { st.money += 800; if (low) low.vocal = clamp(low.vocal + 2, 0, 100); msg = '黎昂塞了 ℛ800 補貼和一箱冰飲，全員心情 +10' + (low ? `；他聽完練習的錄音，挑出${low.name}聲音的毛病，${low.name}唱 +2` : ''); }
        }
        else if (id === 'exam') {
            meet('liana', st.stage === 1 ? 10 : 6);
            if (st.stage === 1) { st.stage = 2; st.demo.unlocked = true; st.money += 2500; refreshJobBoard(); msg = '月考通過！獎金 ℛ2,500，錄音室開了：寫一首歌，排進課表錄'; }
            else { st.rep = clamp(st.rep + 8, 0, 100); msg = '莉安娜點頭認可進度，口碑 +8'; }
        } else if (id === 'dorm') { st.members.forEach(m => { m.sta = clamp(m.sta + 20, 0, 100); m.mood = clamp(m.mood + 18, 0, 100); }); msg = '全員體力 +20、心情 +18'; }
        else if (id === 'studio') return { studio: true };
        let meetUp = null;
        if (SPOTS[id]) { msg = SPOTS[id].perk(); meetUp = encounter(id); }
        st.sundayOutDone = true;
        save(); emit();
        return { msg, meet: meetUp };
    }

    // ── 聯絡簿（辦公室的軟木板）：熟度分四階，見一次面加一點
    const BOND_STAGES = ['陌生', '認識', '熟', '願意'];
    const bondStage = (v) => v >= 75 ? 3 : v >= 45 ? 2 : v >= 20 ? 1 : 0;
    function meet(id, dv) {
        const b = (st.bond && st.bond[id]) || personById(id);
        if (!b) return;
        b.v = clamp(b.v + dv, 0, 100);
        b.last = st.week;
    }
    function contacts() {
        const b = st.bond || newState().bond;
        const people = [
            { id: 'leon', name: '黎昂', role: LEON[leonStage()].role, place: 'E 區車廠',
              story: LEON[leonStage()].story,
              next: st.sundayOutDone ? '下個週日再去車廠找他。' : '這個週日可以去車廠找他（週日外出）。' },
            { id: 'liana', name: '莉安娜', role: 'VGB 高層', place: 'VGB 會議室',
              story: '母公司管這個練習生班的人。月考過不過、檔期給不給、要不要繼續投錢，都是她點頭。',
              next: st.stage === 1 ? `全團平均唱、跳、魅到 34 就能去會議室申請月考（現在 ${avg('vocal')}／${avg('dance')}／${avg('charm')}）。`
                  : st.stage === 2 ? 'Demo 錄完、定稿以後，向她回報進度。' : '週日去會議室回報，能拉高口碑。' },
            { id: 'tri', name: 'TRI', role: 'VGB 製作人', place: 'VGB 錄音室',
              story: 'TRI（緹莉亞），母公司的前輩製作人，帶過蜜露少女的新人時期。嘴很毒，耳朵很準。',
              next: demoCur() ? '課表排「錄 Demo」，她會來錄音室盯。' : st.fans >= 150 ? '粉絲過 150 以後，她的 MV 伴舞通告偶爾會掛上白板。' : '她偶爾會來探班，或在半夜丟一段旋律來。' },
        ];
        const ago = (w) => { const d = st.week - w; return !w ? '進公司那天' : d <= 0 ? '這週' : d === 1 ? '上週' : `${d} 週前`; };
        const company = people.filter(p => b[p.id] && (p.id !== 'tri' || b[p.id].last > 0)).map(p => {
            const x = b[p.id], k = bondStage(x.v);
            return Object.assign(p, { company: true, score: x.v, stage: BOND_STAGES[k], stageIdx: k, last: ago(x.last) });
        });
        const met = (st.people || []).filter(p => !p.signed).map(p => {
            const k = bondStage(p.v);
            const he = p.gender === 'female' ? '她' : '他';
            const next = p.helping ? `在幫忙：${HELP[p.help].desc}。` : k >= 3 ? (p.role === 'rival' ? `${he}在另一組，還是對手，但有話會跟你說。` : p.role === 'trainee' ? `${he}願意了：可以邀${he}簽約。` : `${he}願意幫忙：${HELP[p.help].desc}。`) : (p.next || `再去${p.place}可能碰到${he}，也可以約${he}見面。`);
            return { id: p.id, met: true, name: p.name, role: p.title || (p.role === 'rival' ? '另一組的主唱' : p.role === 'trainee' ? '可能的練習生' : HELP[p.help].name), place: p.place,
                story: p.found, next, score: p.v, stage: p.role === 'rival' && k >= 3 ? '很熟' : BOND_STAGES[k], stageIdx: k, last: ago(p.last), person: p };
        });
        return company.concat(met);
    }

    // ── 偶遇：週日去這幾個地方，那個地方本來就有好處；有機會碰到人，對方留一張名片（收進名片盒）。
    //   碰過的人再去同一個地方可能又碰到（熟度 +10）；熟到「願意」：練習生候選人能簽、幫手能請來幫忙。
    //   人一律叫模型寫（畫面那支的 Meet.write），這裡只決定在哪、什麼樣的人。地點都在奧瑞亞城裡（視差書咖在大廳那邊，不放這裡）。
    const SPOTS = {
        street: { title: '徒步區', sub: '發傳單', icon: 'fa-bullhorn', desc: '週末人潮多，發傳單順便看看街頭表演。粉絲 +20。',
                  perk: () => { st.fans += 20; return '在徒步區發了一下午傳單，粉絲 +20'; }, kinds: ['trainee', 'trainee', 'helper'] },
        dance:  { title: '舞蹈教室', sub: '借場地', icon: 'fa-person-running', desc: '借別人的教室練一場，裡面常有接案的老師和來上課的學生。全員跳 +1。',
                  perk: () => { st.members.forEach(m => m.dance = clamp(m.dance + 1, 0, 120)); return '借舞蹈教室練了一場，全員跳 +1'; }, kinds: ['trainee', 'helper'] },
        park:   { title: '河濱公園', sub: '散步', icon: 'fa-tree', desc: '什麼都不排，沿著河走走。全員體力 +12。',
                  perk: () => { st.members.forEach(m => m.sta = clamp(m.sta + 12, 0, 100)); return '沿著河走了一圈，全員體力 +12'; }, kinds: ['helper', 'trainee'] },
    };
    // 幫手能做什麼（請來以後一直有效）
    const HELP = {
        choreo: { name: '編舞', spots: ['dance', 'street'], desc: '舞蹈課每次多 +1' },
        vocal:  { name: '聲樂指導', spots: ['dance'], desc: '聲樂課每次多 +1，錄 Demo 品質多 +2' },
        stylist:{ name: '造型', spots: ['street'], desc: '表情管理課每次多 +1' },
        photo:  { name: '攝影', spots: ['street', 'park'], desc: '拍物料漲的粉絲多三成' },
        driver: { name: '接送', spots: ['park', 'street'], desc: '每週房租雜支少 ℛ120' },
        live:   { name: '直播指導', spots: [], desc: '開直播漲的粉絲多三成' },   // 只有固定人物會帶（許萊特）
    };
    // 奧瑞亞世界書裡現成的人，週日偶遇碰得到。這裡只放名字、常出沒的地方、小人長相；
    //   他是誰（身分、個性、外表、跟誰認識）不寫在程式裡，玩的時候從酒館的世界書讀（畫面那支 loadFixedLore → setFixedLore），
    //   讀不到（網頁版、沒掛那本書）就不會碰到他。男團：熟了能簽成練習生；女團：熟了來幫忙開直播
    const FIXED = {
        xu: { name: '許萊特', book: '【奧瑞亞-人物核心】', gender: 'male', spots: ['street', 'park'], chance: 0.4,
            app: { hair: 'short messy layered hair with a soft fringe', hairColor: 'silver blue', eyes: 'dark brown', skin: 'light', outfit: 'an oversized hoodie over a band tee, faded jeans and worn bright sneakers' } },
    };
    const fixedLore = {};   // 名冊 key → 從世界書讀到的那張卡（只放記憶體，不進存檔）
    function setFixedLore(key, text) { if (FIXED[key]) fixedLore[key] = String(text || ''); }
    const PEOPLE_CAP = 18;
    const helperOn = (k) => (st.people || []).some(p => p.helping && p.help === k);
    // 這次出門碰到誰：先看在這裡認識、還沒到「願意」的人（四成五又碰到），再看要不要碰到新的人（五成五）
    function encounter(spot) {
        const old = (st.people || []).filter(p => p.spot === spot && bondStage(p.v) < 3 && !p.signed);
        if (old.length && Math.random() < 0.45) {
            const p = pick(old);
            p.v = clamp(p.v + 10, 0, 100); p.last = st.week;
            const lines = (p.again || []).filter(Boolean);
            return { kind: 'again', id: p.id, name: p.name, text: lines.length ? lines[(p.seen = (p.seen || 0) + 1) % lines.length] : `又在${SPOTS[spot].title}碰到${p.name}，聊了幾句。`, dv: 10 };
        }
        // 世界書裡現成的人：還沒認識、這裡是他常出沒的地方，先問他
        const RL = rivalKnown() && st.week >= 3 && ['dance', 'street'].includes(spot) && !(st.people || []).some(p => p.fixed === 'rival') ? rivalLead() : null;
        if (RL && Math.random() < 0.35) {   // 另一組的主唱：不能簽、不能請來幫忙，只會越來越熟
            const q = RL.profile;
            return { kind: 'new', spot, place: SPOTS[spot].title, role: 'rival', help: null, gender: st.team === 'girl' ? 'male' : 'female', fixed: 'rival', name: RL.name,
                about: `${RL.age} 歲。公司另一組新人團的主唱，跟這個團是對手，兩邊以前在同一間排練室練過，跟經紀人本來就認識。那一組的團名、經理、其他成員還沒公布，不要取名。\n來歷：${q.found}\n平常：${q.life}\n個性：${q.personality}\n想要的：${q.why}\n說話：${q.voice}`, app: RL.app };
        }
        for (const [key, f] of Object.entries(FIXED)) {
            if (!fixedLore[key] || (st.people || []).some(p => p.fixed === key) || !f.spots.includes(spot) || Math.random() > f.chance) continue;
            const boy = st.team !== 'girl';
            return { kind: 'new', spot, place: SPOTS[spot].title, role: boy ? 'trainee' : 'helper', help: boy ? null : 'live', gender: f.gender,
                fixed: key, name: f.name, about: fixedLore[key], app: f.app };
        }
        if ((st.people || []).length >= PEOPLE_CAP || Math.random() > 0.55) return null;
        let kind = pick(SPOTS[spot].kinds);
        const freeHelp = Object.keys(HELP).filter(k => HELP[k].spots.includes(spot) && !(st.people || []).some(p => p.help === k));
        if (kind === 'helper' && !freeHelp.length) kind = 'trainee';
        const ask = { kind: 'new', spot, place: SPOTS[spot].title, role: kind, help: kind === 'helper' ? pick(freeHelp) : null,
            gender: kind === 'trainee' ? (st.team === 'girl' ? 'female' : 'male') : pick(['female', 'male']) };
        return ask;
    }
    // 模型寫好的人收進名片盒
    function addPerson(ask, w) {
        if (!ask || !w || !w.name) return null;
        const p = { id: uid('c_'), spot: ask.spot, place: ask.place, role: ask.role, help: ask.help || null, gender: ask.gender, fixed: ask.fixed || null,
            look: ask.look || null, name: ask.fixed ? ask.name : w.name, age: w.age || null, title: w.title || '', card: w.card || '', found: w.found || '', life: w.life || '',
            personality: w.personality || '', voice: w.voice || '', want: w.want || '', next: w.next || '', again: w.again || [], app: w.app || null,
            scene: w.scene || '', buddy: w.buddy || null,   // 認識那天演的那場戲（名片盒能重看）、那天跟著出門的練習生
            v: 8, last: st.week, met: st.week };
        st.people.push(p);
        save(); emit();
        return p;
    }
    function personById(id) { return (st.people || []).find(p => p.id === id); }
    // 熟到「願意」：練習生候選人＝簽約（認識久了，簽約金比星探便宜）；幫手＝請他來幫忙
    function signFeeOf(p) { return 600 + Math.max(0, 100 - p.v) * 10; }
    function signPerson(id) {
        const p = personById(id);
        if (!p || p.role !== 'trainee' || p.signed || bondStage(p.v) < 3 || st.members.length >= MAX_MEMBERS || st.money < signFeeOf(p)) return false;
        const m = makeMember(st.team, 'circle', null, st.members);
        Object.assign(m, { name: p.name, age: p.age, look: p.look, app: p.app || m.app, doing: '剛報到', signed: true, trust: 75, met: p.id,
            profile: { tagline: p.title, found: p.found, life: p.life, personality: p.personality, why: p.want, voice: p.voice } });
        m.note = `你在${p.place}認識的人。`;
        st.money -= signFeeOf(p);
        if (debuted()) m.bench = { w: st.week, n: 0, from: 'sign' };
        st.members.push(m);
        p.signed = true;
        save(); emit();
        return m;
    }
    function hireHelper(id) {
        const p = personById(id);
        if (!p || p.role !== 'helper' || p.helping || bondStage(p.v) < 3 || helperOn(p.help)) return false;
        p.helping = true;
        save(); emit();
        return true;
    }

    // ── 辦公室等級：練習生班＝儲藏室改的；出道後 VGB 分一間；出道又紅了（粉絲 5000）有自己一層
    const OFFICE = [null,
        { name: '儲藏室改的辦公室', next: '正式出道以後，VGB 會分一間像樣的辦公室。' },
        { name: 'VGB 分的小辦公室', next: '粉絲到 5,000，公司就給整層樓。' },
        { name: 'RAW 專屬樓層', next: '' }];
    function officeLevel() { return st.stage >= 3 ? (st.fans >= 5000 ? 3 : 2) : 1; }

    // ── 星探
    function scoutRoll(tierKey) {
        const t = SCOUT[tierKey];
        if (!t || st.money < t.cost) return false;
        st.money -= t.cost; st.scoutTier = tierKey;
        const pool = [];
        for (let i = 0; i < 4; i++) pool.push(makeMember(st.team, tierKey, null, pool));
        st.scoutPool = pool;
        save(); emit();
        return true;
    }
    function sign(candId) {
        const c = st.scoutPool.find(x => x.id === candId);
        if (!c || c.signed || st.members.length >= MAX_MEMBERS || st.money < c.signFee) return false;
        st.money -= c.signFee; c.signed = true;
        st.members.push(Object.assign({}, c, { doing: '剛報到' }, debuted() ? { bench: { w: st.week, n: 0, from: 'sign' } } : {}));   // 出道以後簽的人從練習生開始
        save(); emit();
        return true;
    }
    function release(memberId) {
        if (st.members.length <= 1) return false;
        st.members = st.members.filter(x => x.id !== memberId);
        st.money -= 400;
        save(); emit();
        return true;
    }

    // ── Demo 定稿、公演（原型 renderStage 三段檢定；定稿那版讓對應的選項 +10%）
    function finalizeDemo(ver) { if (!st.demo.finished) return; st.demo.final = ver === 'stage' ? 'stage' : 'clean'; save(); emit(); }
    // 公演鎖（12-14）：過了就不再開（封面那顆改看紀錄）；沒過要等 SHOW_WAIT 週再開
    const SHOW_WAIT = 3;
    function showLock() {
        const d = st.debut;
        if (!d) return null;
        if (d.passed) return { done: true };
        const left = d.week + SHOW_WAIT - st.week;
        return left > 0 ? { wait: left, at: d.week + SHOW_WAIT } : null;
    }
    function showReady() { return !showLock() && st.demo.finished && !!st.demo.final && st.fans >= 500; }
    function showScenes() {
        const by = (k) => showTeam().slice().sort((a, b) => b[k] - a[k])[0] || {};
        const nm = (k) => (showTeam().find(m => m.id === posOf(k)) || {}).name;
        const v = nm('mv') || by('vocal').name || '主唱', d = nm('md') || by('dance').name || v;
        return [
            { act: '開場', text: `燈光暗下，${v}的耳返突然爆音！`, a: { label: `${v}直接清唱壓場`, stat: 'vocal' }, b: { label: `${d}即興跳 15 秒撐住`, stat: 'dance' } },
            { act: '副歌', text: '乾冰噴太濃，地板上的走位標記看不見了。', a: { label: '靠練習的肌肉記憶卡點', stat: 'dance' }, b: { label: '順著煙霧跟鏡頭互動', stat: 'charm' } },
            { act: '定格', text: '評審問：「你們跟一般假笑偶像有什麼不同？」', a: { label: '再清唱兩句副歌回答', stat: 'vocal' }, b: { label: '大方素顏大笑回一句', stat: 'charm' } },
        ];
    }
    // 出道公演看出道作品（12-11）：主打品質、MV、實體 CD 首週各加三段狀況的成功率（add），也一起乘公演收入和新粉絲（mult）
    function showPrep() {
        const main = st.demo.song, mv = main ? mvOf(main.id) : null, rel = releaseOf(), cos = costume();
        const q = main && typeof main.score === 'number' ? main.score : null;
        const mvDone = !!(mv && mv.state === 'done');
        const song = { title: (main && main.title) || '', score: q, add: q == null ? 0 : clamp(Math.round((q - 50) / 5), -4, 8), mult: q == null ? 0 : clamp((q - 50) / 100, -0.2, 0.4) };
        const mvP = { done: mvDone, grade: mvDone ? mv.grade : '', add: mvDone ? (mv.grade === 'S' ? 8 : mv.grade === 'A' ? 5 : 3) : 0, mult: mvDone ? ({ S: 0.3, A: 0.2, B: 0.1 }[mv.grade] || 0.05) : 0 };   // 大家看過 MV，台下會跟著唱
        const cd = { done: !!rel, sales: rel ? rel.sales : 0, grade: rel ? rel.grade : '', add: rel ? (rel.grade === 'S' ? 6 : rel.grade === 'A' ? 4 : 2) : 0, mult: rel ? Math.min(0.4, rel.sales / 1500) : 0 };   // 買了 CD 的人會來
        return { song, mv: mvP, cd, cos: cos ? cos.name : '', add: song.add + mvP.add + cd.add, mult: +(1 + song.mult + mvP.mult + cd.mult).toFixed(2) };
    }
    function showRate(stat) {
        const on = showTeam();
        let r = 45 + avg(stat, on) * 0.9 + (on.some(m => sigOn(m, stat)) ? 5 : 0);
        if (st.demo.final === 'clean' && stat === 'vocal') r += 10;
        if (st.demo.final === 'stage' && stat === 'dance') r += 10;
        r += showPrep().add + posShow(stat);
        const fAvg = on.length ? on.reduce((s, m) => s + formOf(m), 0) / on.length : FORM_START;
        return clamp(Math.round(clamp(r, 25, 95) * formMul(fAvg)), 20, 95);   // 全團本週狀態平均（只算上台的）
    }
    // 下一步（12-14）：公演打完以後封面、週報那句；照正在做的這張走到哪
    function nextGoal() {
        const d = st.demo, lock = showLock(), n = workNo(), name = workName();
        if (lock && lock.wait) return { k: 'retry', text: `公演差一點。第 ${lock.at} 週可以再開，先把歌、MV 磨好、粉絲拉高。` };
        if (!st.debut || !st.debut.passed) return null;
        const pend = demoQueue(), rec = pend.find(x => x.state === 'rec'), done = pend.filter(x => x.state === 'done').length;
        if (!d.song) {
            if (done) return { k: 'drawer', text: `有 ${done} 首錄好了，去錄音室收進抽屜，挑${name}的主打。` };
            if (rec) return { k: 'rec', text: `${name}：《${rec.title}》錄製中（${rec.doneDays}/${rec.needDays} 天），課表排「錄 Demo」。` };
            return { k: 'write', text: n > 1 ? `準備回歸：去錄音室寫${name}的新歌。` : '去錄音室寫一首新歌。' };
        }
        const mv = mvOf(d.song.id);
        if (!mv || mv.state !== 'done') return { k: 'mv', text: `${name}《${d.song.title || ''}》：課表排「拍 MV」把 MV 拍完。` };
        if (!releaseOf()) return { k: 'cd', text: `${name}《${d.song.title || ''}》：去錄音室發行資料做實體 CD。` };
        return { k: 'next', text: `《${d.song.title || ''}》發完了。想回歸就去錄音室發行資料按「準備下一張」。` };
    }
    // 公演站中間的人：沒挑就是魅力最高的那位
    function showCenterDefault() { const c = posOf('center'); if (c && (debuted() ? team() : showTeam()).some(m => m.id === c)) return c; const m = (debuted() ? team() : showTeam()).slice().sort((a, b) => b.charm - a.charm)[0]; return m ? m.id : ''; }
    function showStart(centerId) {
        if (!showReady()) return false;
        const who = lineup(), c = who.includes(centerId) ? centerId : showCenterDefault();
        st.showcase = { step: 0, score: 0, react: '', center: c, who }; save(); emit(); return true;
    }
    function showChoose(i) {
        const ss = st.showcase;
        if (!ss || ss.step >= 3) return null;
        const sc = showScenes()[ss.step], ch = i === 0 ? sc.a : sc.b;
        const ok = rand(1, 100) <= showRate(ch.stat);
        if (ok) ss.score++;
        ss.react = ok ? '成功！全場氣氛沸騰。' : '有點小瑕疵，團員臨場硬撐過去了。';
        ss.step++;
        save(); emit();
        return ok;
    }
    function showResult() {
        const ss = st.showcase;
        if (!ss || ss.step < 3) return null;
        const passed = ss.score >= 2 || (avg('vocal', showTeam()) + avg('dance', showTeam()) + avg('charm', showTeam())) >= 120, k = showPrep().mult;
        return { passed, mult: k, money: Math.round((passed ? 6500 : 2200) * k), fans: Math.round((passed ? 680 : 180) * k) };
    }
    function showFinish() {
        const r = showResult();
        if (!r) return;
        st.money += r.money; st.fans += r.fans;
        circleNote({ kind: 'show', text: r.passed ? '公演成功' : '公演沒過關' });
        const cm = st.members.find(m => m.id === (st.showcase && st.showcase.center));
        const on = showTeam(), out = st.members.filter(m => !on.includes(m));
        on.forEach(m => { resOf(m.id).shows++; });
        if (cm && on.length > 1) {
            resOf(cm.id).center++; cm.mood = clamp(cm.mood + 6, 0, 100); addFans(cm, 'stage', Math.round(r.fans * 0.15));
            circleNote({ kind: 'center', who: cm.id, text: cm.name + '站公演的中間' });
        }
        if (r.passed) {
            st.stage = 3;
            on.forEach(m => { m.deb = st.week; });
            out.forEach(m => { m.bench = { w: st.week, n: 1, from: 'show' }; m.mood = clamp(m.mood - 15, 0, 100); circleNote({ kind: 'snub', who: m.id, text: `${m.name}這次沒有出道，留在公司繼續練習` }); });
        }
        const prev = st.debut;
        st.debut = { passed: r.passed, week: st.week, score: (st.showcase && st.showcase.score) | 0, center: (cm && cm.id) || '', money: r.money, fans: r.fans, tries: ((prev && prev.tries) | 0) + 1, who: on.map(m => m.id), out: r.passed ? out.map(m => m.id) : [] };
        st.demo.show = { passed: r.passed, week: st.week };
        st.showcase = null;
        refreshJobBoard();
        save(); emit();
    }

    win.OS_RAW = {
        REL_MAX_WEEK, relKey, relOf, rels, relCfg, setRelCfg, relApply, pairPick, pairBrief, lineBrief, leonStage, lineStarted, teamLine,
        DAYS, SLOTS, SCOUT, STAT_NAME, TYPE_ICON, MAX_MEMBERS, TRI, EVENTS, JOBS, refreshJobBoard, jobPersonalFans, LOOKS, TRAITS, ROLE_MUL, roleMul, roleText, FAN_KIND, fanKindOf, personalFans, routeOf, WANTS, circles, circleBrief, circleApply, flush, MEMO_MAX, MEMO_ASK, MEMO_AGAIN, memoGet, memoText, memoSet, memoPull, memoLines, circlePosts, circleFans,
        PART_KEYS, CAST_ROLES, defaultCast, castParts, autoParts, partLines, creditSong, resTable, resSince, resOf, showCenterDefault,
        load, get, save, reset, on, emit, currentId, saveKey, readSave, get owner() { return owner; }, assetId,
        startGame,
        LINEUP_MIN, LINEUP_MAX, debuted, team, trainees, lineup, lineupMin, lineupToggle, showTeam, joinOpen, joinTeam, STAY, wantsOut, stayOptions, stayDo, rivalLead, rivalKnown, rivalText, rivalAtShow, POS, TITLES, posStat, posTeam, posOf, posSet, posAuto, posHeld, roleOf, titleHog, posPerf, AGE_LINE, STAFF, staff, ageNear, ageText, toStaff, fromStaff,
        brushes, slotInfo, slotCost, paint, applyWeekdays, beginEdit, undo, canUndo,
        PROJ_KIND, projLabel, projEffect, makeProject, dropProject, forecast,
        weekPlan, stepDay, eventCtx, resolveEvent, newReport, endWeek, weeklyCost, weeklyPay, royalty,
        passRate, acceptJob, audition, pushIn,
        outings, goOut, avg,
        BOND_STAGES, contacts, OFFICE, officeLevel,
        SPOTS, HELP, FIXED, setFixedLore, addPerson, personById, signPerson, signFeeOf, hireHelper, helperOn,
        REQ_KIND, isBlock, trayBlocks, canPlace, placeBlock, unplace, requestRoll, answerRequest, addMeet,
        scoutRoll, sign, release,
        addSpark, sparks, useSpark,
        DEMO_NEED, demoGrade, demoQueue, demoCur, demoAdd, demoBonus, demoDrop,
        MV_NEED, MV_COST, BSIDE_MAX, mvOf, mvCur, mvSetStory, mvSetCam, mvSetBlock, mvSetDance, MV_STYLES, mvSetStyle, mvSetLife, bsides, setBside, single,
        COSTUMES, costume, setCostume, costumeOf, reshuffleCostume, cardsOf, setCards, CARD_MATS, cardMat, setCardMat, cdUnitCost, cdCardsPer, cardNotes, cardNotesMissing, setCardNotes, cardBrief, albumOf, setAlbum, setAlbumNotes, ALBUM_HYPE, dutyOf, dutyOrder, CARD_DOODLES, CD_PACKS, CD_PROMOS, CD_PRICE, CD_CHANNEL_CUT, releaseOf, cdForecast, releaseCd, costumeDesc, setFit, fitOf,
        FORM_DAY, FORM_WEEK, FORM_REST_WEEK, formOf, formMul, STAT_TOP, SIG_MAX, SIG_NEED, SIG_IDLE, SIG_BONUS, SIGS, sigsOf, sigList, sigOn,
        PROMO_WEEKS, PROMO_DAY, promoIdx, promoOn, promoStart, RED_LEFT, redMaybe, redOpen, refuseRed,
        WEEK_PLANS, PLAN_JOB_MAX, planJobMax, planJobs, planPreview, applyPlan, planNow, planBy, HINTS, planHints, planWorks, hintObey,
        workNo, workName, workOfSong, nextWork, SHOW_WAIT, showLock, nextGoal,
        finalizeDemo, showReady, showScenes, showRate, showPrep, showStart, showChoose, showResult, showFinish,
    };
    window.OS_RAW = win.OS_RAW;
})();
