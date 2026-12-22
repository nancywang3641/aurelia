// ----------------------------------------------------------------
// [檔案] os_cafe_hire.js
// 路徑：os_phone/os/os_cafe_hire.js
// 職責：☕🧑‍🍳 書咖員工（10-13 第二版）——貼徵人啟事、應徵者、面試、打電話錄取、早班／晚班店員。
//   玩家出錢，店員上班先看帳備料（10-13 定）；
//   每位店員有五個看不到的數字（看帳、手腳、勤快、嘴甜、誠實），好壞要上班後才看得出來。
//   規則全在這裡照表算、不叫模型；只有「履歷（一批三位一通）」和「面試每問一句一通」叫副模型（名冊 cafe_hire）。
//   店員上班、備料、補貨、薪水在 os_cafe.js 的結算裡跟客人照時間交錯跑（crewSession），這樣後面的客人買得到他剛備的料。
//   資料在 app_data book_cafe 的 staff2（舊的 staff 是小機值班，不碰）。設計書 docs/superpowers/specs/2026-10-13-cafe-staff-hiring-design.md（只在本機）。
// ⚠️ 排在 os_cafe.js 後面載入；寫 staff2、扣書咖帳戶一律走 OS_CAFE._b.locked（跟結算同一條排隊）
// 🧠 11-24 接共用大腦（os_npc_brain.js，要排在這支前面）：每位店員多一張性格卡 m.brain（個性、怪癖、體力、心情、好感、記憶、薪水三階）。
//   起因：店員好壞不影響經營，放著錢也會漲；愛偷懶、常請假的員工照樣讓帳戶慢慢累積到一萬多。
//   照小斐企劃 B.2：每班分 4 段，每段大腦挑一件事做（招呼、推薦、整理、滑手機…）；每班有服務分 Q，
//   Q 決定客人付多少（客單 ×0.85～1.15）、之後多常回來、書咖人氣漲跌；沒人在班＝客人一半直接走、留下的少付一成、人氣 −3、不能補貨。
//   小機值班開著（os_cafe_staff.js）＝有人顧店，不罰也不加。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    // ── 對照表（陣列索引＝分數 − 1）──
    const ERR = [0.6, 0.45, 0.3, 0.2, 0.1];     // 看帳：備料預估差多少（正負）
    const DELAY = [120, 90, 60, 45, 30];         // 手腳：賣完後幾分鐘補好
    const SWEET = [0, 0.05, 0.1, 0.18, 0.25];    // 嘴甜：賣完時客人改點的機率多加多少
    const ABSENT = [0.2, 0.12, 0.05, 0.02, 0];   // 勤快：這班請假或遲到的機率（一半一半）
    // 🎓 進修（12-02：書咖的錢要有地方花）：花錢送員工去上課，那天請假，回來那項本事 +1（最高 5）、日薪 +TRAIN_WAGE。
    //   同一門課上第 1、2、3 次的學費照 TRAIN_COST；上過課的人每週有機會被別家挖走（POACH），對老闆好感越高越不會走（≥70 不會走）
    const TRAIN = { hand: { name: '出餐課', note: '補貨、出餐更快' }, acct: { name: '備料課', note: '看帳備料更準' }, sweet: { name: '待客課', note: '客人改點、服務分更高' } };
    const TRAIN_COST = [300, 600, 1200], TRAIN_WAGE = 3, POACH_PER = 0.04, POACH_MAX = 0.3;
    // 🛠 設備（os_cafe.js 的 GEAR，交進 crewSession 的 o.gear）：咖啡機＝補貨、出餐等待乘 SPEED；裝潢＝變髒乘 DIRT
    const GEAR_SPEED = [1, 0.75, 0.5], GEAR_DIRT = [1, 0.8, 0.6];
    function _trainN(m) { return Object.values(m.train || {}).reduce((a, n) => a + (n || 0), 0); }
    const SHIFT = {
        am: { start: 510, end: 930, label: '早班', share: 1 },     // 08:30 上班先把當天的料備好；做到 15:30
        pm: { start: 930, end: 1320, label: '晚班', share: 0.5 },  // 15:30 上班看剩多少、補到打烊
    };
    const OPEN = 540, CLOSE = 1320;
    const BATCH_MAX = 8;
    const NO_DATA_GUESTS = 6;   // 前三天都沒紀錄：當一天來 6 位、平均分給菜單

    // 🔓 徵人解鎖（12-22 第二章）：新開的店一開始不能徵人；第一次「成交至少 sold 筆、書咖帳戶 ≥ coins」才開放，開了就一直開著。
    //   舊店（已經有員工、啟事、應徵者，或日記裡雇過人）直接算開放、不跳第二章。數字還沒定案，改這一行就好
    const HIRE_UNLOCK = { sold: 1, coins: 500 };
    // 🗓 排班方針（12-22 週班表）：機動那位（slots.fl）照方針代早晚班、支援；兩班都缺人時小機值班補另一班。
    //   每天最多上一班；省錢優先＝機動不來、缺班都交給小機；服務優先＝週五～週日沒缺班時晚班加人；培養新人＝週一三五沒缺班時早班帶他
    const PLAN_RULES = {
        balance: { name: '均衡排班', icon: 'fa-scale-balanced', sign: '缺班先找{fl}，再由小機補位', desc: '有人休假或上課就找{fl}，一天只代一班。兩班都缺人時，我顧另一班。' },
        save: { name: '省錢優先', icon: 'fa-wallet', sign: '小機直接代班，省下工讀費', desc: '缺班都由我先頂，不另外花工讀費。{fl}這週就不用來。' },
        service: { name: '服務優先', icon: 'fa-bell-concierge', sign: '週五到週日晚班優先加人', desc: '沒缺班的週五、六、日，讓{fl}加上晚班，一起顧晚餐客人。' },
        train: { name: '培養新人', icon: 'fa-graduation-cap', sign: '週一、三、五早班帶新人', desc: '沒缺班的週一、三、五，讓{fl}跟{am}學早班備料。' },
    };
    const RULE_IDS = Object.keys(PLAN_RULES);
    const SLOT_LABEL = { am: '早班', pm: '晚班', fl: '機動' };
    // 支援那班（機動跟正班一起上）：服務分加一點、客人等得短一點、早班備料估得準一點
    const HELP = { q: 4, wait: 0.7, err: 0.7 };
    const weekday = (day) => ((day + 3) % 7 + 7) % 7;   // 0＝週一（第 0 天 1970-01-01 是週四）
    const weekStart = (day) => day - weekday(day);
    function normPlan(p) {
        p = p && typeof p === 'object' ? p : {};
        return { rule: RULE_IDS.includes(p.rule) ? p.rule : 'balance', leave: Object.assign({}, p.leave || {}), pri: Object.assign({}, p.pri || {}) };
    }
    // 一天兩班誰上（排班方針＋請假／上課＋還沒請人）。
    //   回 { am:{ who, away, extra }, pm:{…}, fl：機動今天在哪一班（'' 沒上） }
    //   who：'am'／'pm'＝本人、'fl'＝機動代班、'bot'＝小機值班補位、null＝沒人顧；away：'rest'／'class'／'vacant'（還沒請人或還沒到職）
    //   duty＝實際出勤（staff2.duty）：當天已經開始的班不再改排；機動上過一班（代班或支援）那天就不再排第二班，
    //   不然早班帶過新人、下午才排晚班放假，或中途換方針，機動會一天上兩班、領兩次薪水
    function dayPlan(slots, plan, day, minder, duty) {
        slots = slots || {}; plan = normPlan(plan);
        const lv = (slot) => { const x = plan.leave[day + ':' + slot]; return x ? x.k : ''; };
        const here = (m) => !!m && !(m.startDay != null && m.startDay > day);
        const fl = slots.fl;
        const flOk = here(fl) && !lv('fl') && fl.offDay !== day;
        const dk = (slot) => (duty || {})[day + ':' + slot];
        const isFl = (d) => !!(d && fl && d.sid === fl.sid);
        const used = ['am', 'pm'].find(s => isFl(dk(s)) || isFl(dk(s + '+'))) || '';
        const out = { fl: '' };
        for (const slot of ['am', 'pm']) {
            const m = slots[slot];
            const away = !here(m) ? 'vacant' : (lv(slot) || (m.offDay === day ? 'rest' : ''));
            out[slot] = { who: away ? null : slot, away, extra: false };
        }
        const gaps = ['am', 'pm'].filter(s => out[s].away);
        const open = gaps.filter(s => !dk(s) && !dk(s + ':e'));
        if (used) {
            out.fl = used;
            if (!isFl(dk(used))) out[used].extra = true; else if (out[used].away) out[used].who = 'fl';
        } else if (open.length && flOk && plan.rule !== 'save') {
            const g = open.length === 2 ? (plan.pri[day] === 'pm' ? 'pm' : 'am') : open[0];
            out[g].who = 'fl'; out.fl = g;
        }
        for (const s of gaps) if (!out[s].who) out[s].who = minder ? 'bot' : null;
        if (!gaps.length && flOk && !used) {
            const wd = weekday(day);
            if (plan.rule === 'service' && wd >= 4) { out.pm.extra = true; out.fl = 'pm'; }
            if (plan.rule === 'train' && (wd === 0 || wd === 2 || wd === 4)) { out.am.extra = true; out.fl = 'am'; }
        }
        return out;
    }

    // ── 應徵者的長相、名字、字卡（一般名字，不是任何人的遊玩內容）──
    // 長相＝大廳常客還沒用到的 6 張便服三視圖（素材庫 cafe_guests_v1/）；錄取後換書咖制服
    const LOOKS = { f: ['street-woman', 'trades-woman', 'wealthy-woman'], m: ['fashion-man', 'trades-man', 'traveler-man'] };
    const NAMES = {
        f: ['欣怡', '宜蓁', '雅雯', '思穎', '佳慧', '筱婷', '怡萱', '品妤', '芷涵', '子晴', '郁潔', '靜宜', '沛珊', '映彤'],
        m: ['家瑋', '承恩', '冠廷', '柏翰', '彥廷', '俊傑', '宇軒', '志豪', '建宏', '育誠', '品睿', '紹齊', '士豪', '哲維'],
    };
    const PERS = ['開朗', '內向', '急性子', '慢條斯理', '愛講話', '完美主義', '隨和', '好勝', '迷糊', '冷靜', '害羞', '大方'];
    // 自稱經歷：照等級（0～4）挑一張；等級跟真本事有關但不等於（誠實低的人會往上灌）
    const EXPS = [
        ['第一次打工', '剛畢業，還沒正式工作過'],
        ['做過手搖飲', '在便利商店打過工'],
        ['做過餐廳外場', '在早餐店幫忙過兩年'],
        ['待過連鎖咖啡店', '做過咖啡廳吧台'],
        ['自己開過小店', '在咖啡店當過店長'],
    ];

    const _clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    function _brain() { return win.NpcBrain || window.NpcBrain || (typeof globalThis !== 'undefined' ? globalThis.NpcBrain : null); }
    // 每班分 4 段：第 1 段一定先看帳備料，後 3 段大腦挑
    const SEGS = 4;
    const NOBODY = { leave: 0.5, price: 0.9, pop: -3, q: 37.5 };   // 沒人在班（小斐 B.2：到店 ×0.5、客單 ×0.9、人氣 −3、回頭率 −5 個百分點＝當成 Q 37.5）
    const TREAT_COST = 15;    // 請店員吃東西：從書咖帳戶出
    // 🧹 店況（11-25 NPC 大腦第三步）：店裡會髒、冰箱過期的料要有人倒、太髒會跑出老鼠蟑螂、客訴多了衛生局會來。
    //   全照規則算，不叫模型；老闆不用自己打掃——雇人（店員會挑擦桌、整理、清冰箱）、開小機值班，或按「叫清潔公司」
    const HYG = {
        perGuest: 3, perDay: 4,              // 每位坐下來的客人、每天打烊 店裡變髒多少（0～100）
        wipe: 15, shelf: 8,                  // 擦桌、整理書櫃 各清掉多少
        minderClean: 25, minderFridge: 0.7,  // 小機值班：打烊順手清掉多少、開店前看冰箱的機率
        qFrom: 40, qPer: 0.2,                // 髒度超過 40：服務分每點 −0.2
        pestFrom: 60, pestP: 0.2, pestPer: 0.01, pestGone: 3,   // 打烊時髒度 ≥60：20%＋每多 1 點 1% 跑出老鼠或蟑螂；連 3 天打烊髒度 ≤25 才自己搬走
        pestSeen: 0.25, pestLeave: 0.7,      // 有蟲鼠時：客人看到的機率、看到了直接走的機率
        poison: 0.08,                        // 冰箱裡過期的那樣沒倒：每份用到它的機率（吃壞肚子）
        complainN: 4, keep: 7, routine: 0.03, // 7 天內客訴滿 4 件 → 衛生局一兩天內來；平常每天 3% 抽查
        fineWarn: 100, fineFail: 300,
        cleanCost: 80, pestCost: 100,        // 叫清潔公司：基本 80，有蟲鼠再加 100
        // 12-10：在班的店員客人一走就收桌（清掉那位弄髒的一部分）、下班前收拾一次（晚班＝打烊收拾）。
        //   以前只靠每段大腦挑擦桌（一班最多 3 段），一位客人 +3，兩位普通店員一天 8 位客人就壓不住，衛生局幾乎每次不合格
        bus: 0.5, busPer: 0.08,              // 收桌比例＝0.5＋勤快×0.08（勤快 3＝74%）；偷懶 −0.15、勤奮 +0.1
        closeBase: 10, closePer: 6,          // 打烊收拾清掉 10＋勤快×6（勤快 3＝28）；偷懶 ×0.6
    };
    const PEST = { rat: '老鼠', roach: '蟑螂' };
    const INSP_RES = { good: '衛生優良', warn: '警告', fail: '不合格' };
    const HOPEN = 500, INSP_T = 840;   // 08:20 開店前看冰箱；衛生局 14:00 來
    function hygNorm(h) {
        h = Object.assign({ dirt: 20, pest: null, cleanStreak: 0, stale: [], complaints: [], insp: null, last: null, closed: null, rev: 0 }, h || {});
        h.stale = (h.stale || []).slice(); h.complaints = (h.complaints || []).slice();
        return h;
    }
    function hygLabel(d) { return d < 20 ? '乾淨' : d < 40 ? '還可以' : d < 60 ? '有點髒' : d < 80 ? '很髒' : '髒亂'; }
    // 店員一段時間能做的事（小斐 B.1；prep、restock 照舊由時間線觸發，不進抽籤）
    function cafeActs(c, open, quirk, hy) {
        return [
            { id: 'greet', cat: 'S', base: 40, ok: open },
            { id: 'recommend', cat: 'S', base: 30, ok: open },
            { id: 'shelf', cat: 'W', base: 25, ok: hy ? hy.dirt > 8 : true },
            { id: 'wipe', cat: 'W', base: 20 + (hy ? hy.dirt * 0.6 : 0), ok: hy ? hy.dirt > 15 : open },   // 越髒越想擦
            { id: 'fridge', cat: 'W', base: 30 + (hy ? hy.stale.length * 15 : 0), ok: !!(hy && hy.stale.length) },   // 冰箱有過期的料才會去清
            { id: 'phone', cat: 'M', base: 10 },
            { id: 'chat_regular', cat: 'S', base: 25, ok: open },
            { id: 'rest', cat: 'R', base: 15, ok: c.sta < 80 },
            { id: 'sing', cat: 'S', base: 12, ok: quirk === 'sing' },
        ];
    }
    const _pickOne = (rand, list) => list[Math.floor(rand() * list.length) % list.length];
    function _hm(t) { return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
    function _md(day) { const x = new Date(day * 86400000 + new Date().getTimezoneOffset() * 60000); return (x.getMonth() + 1) + '/' + x.getDate(); }

    // 真本事（0～4）：看帳跟手腳的平均
    function skillOf(st) { return _clamp(Math.round((st.acct + st.hand) / 2) - 1, 0, 4); }
    // 面完拖太久才打電話：真本事越好越可能已經去別家（最多一半）
    function goneP(st) { const sum = st.acct + st.hand + st.dili + st.sweet + st.honest; return 0.5 * (sum - 5) / 20; }

    function rollApplicant(rand, taken, mkId) {
        const gender = rand() < 0.5 ? 'f' : 'm';
        const free = NAMES[gender].filter(n => !(taken || []).includes(n));
        const name = _pickOne(rand, free.length ? free : NAMES[gender]);
        const look = _pickOne(rand, LOOKS[gender]);
        const d = () => 1 + Math.floor(rand() * 5) % 5;
        const stats = { acct: d(), hand: d(), dili: d(), sweet: d(), honest: d() };
        // 🧠 個性跟數字要說得通：偷懶的勤快最多 3、勤奮的至少 3、老實的誠實至少 4、愛聊的嘴甜至少 3
        const NB = _brain();
        const brain = NB ? NB.newCard(rand, { role: 'cafe' }) : null;
        if (brain) {
            if (brain.pk === 'lazy') stats.dili = Math.min(stats.dili, 3);
            if (brain.pk === 'diligent') stats.dili = Math.max(stats.dili, 3);
            if (brain.pk === 'honest') stats.honest = Math.max(stats.honest, 4);
            if (brain.pk === 'chatty') stats.sweet = Math.max(stats.sweet, 3);
            if (brain.pk === 'perfect') stats.acct = Math.max(stats.acct, 3);
        }
        const skill = skillOf(stats);
        let claim = skill;
        if (stats.honest === 3) claim = skill + (rand() < 0.5 ? 1 : 0);
        else if (stats.honest <= 2) claim = skill + 1 + (rand() < 0.5 ? 1 : 0);
        claim = _clamp(claim, 0, 4);
        const pers = brain ? [NB.PERS[brain.pk].name] : [_pickOne(rand, PERS)];
        if (brain && brain.quirk) pers.push(NB.QUIRKS[brain.quirk].name);
        else if (rand() < 0.6) { const b = _pickOne(rand, PERS.filter(p => p !== pers[0])); pers.push(b); }
        const exp = _pickOne(rand, EXPS[claim]);
        const wage = 20 + claim * 5 + Math.floor(rand() * 6) % 6;
        const id = mkId ? mkId() : 'ap' + Math.floor(rand() * 1e9).toString(36);
        return { id, name, gender, look, cards: { pers, exp }, claim, stats, wage, brain };
    }

    // 前三天（day−3..day−1）每杯「賣出＋想點沒點到」的平均＝店員以為一天會有幾位要這杯
    function forecast(tally, menu, day) {
        const days = [day - 3, day - 2, day - 1].filter(d => tally && tally[d] && Object.keys(tally[d]).length);
        const out = {};
        if (!days.length) { for (const m of menu) out[m.id] = menu.length ? NO_DATA_GUESTS / menu.length : 0; return out; }
        const fresh = [];
        for (const m of menu) {
            let sum = 0, seen = false;
            for (const d of days) { const v = tally[d][m.id]; if (v) { seen = true; sum += (v[0] || 0) + (v[1] || 0); } }
            out[m.id] = sum / days.length;
            if (!seen && !(m.sold > 0)) fresh.push(m.id);
        }
        // 剛上架、一份都還沒賣過的菜：照前幾天估是 0，沒人備就永遠賣不出去（客人一直撲空）。先照其他菜平均一道的量備，至少 1 份；賣過之後就照帳
        if (fresh.length) {
            const old = menu.filter(m => !fresh.includes(m.id)), avg = old.length ? old.reduce((a, m) => a + out[m.id], 0) / old.length : NO_DATA_GUESTS / menu.length;
            fresh.forEach(id => { out[id] = Math.max(1, avg); });
        }
        return out;
    }

    // 🧑‍🍳 店員的時間線：結算照客人到店先後，每位客人之前先 until(那一刻)，讓店員先上班、備料、補貨
    //   o = { staff2, tally, menu, stock, used, coins, today, nowMin, from, unitCost(m), avail(stock,used,id,day,t), mkId(), rand(), minder（小機值班開著）, qAvg,
    //         pantry（書咖倉庫的複本，會被扣）, planMax(m, pantry)＝倉庫的後院料夠備幾份, plan(m, n, pantry)＝{ ok, use, cost }, panTake(pantry, use) }
    //   12-02：店員也會用倉庫裡的後院料備後院菜（以前整道菜被排除，收購來的料只能放到過期）；用掉的記在 batch.pan，結算寫回時從倉庫扣
    //   備的批直接放進 o.stock（同一次結算後面的客人買得到）；結果 result() 給結算寫回
    function crewSession(o) {
        const S2 = o.staff2 || {};
        const slots = Object.assign({ am: null, pm: null, fl: null }, S2.slots || {});
        const plan = normPlan(S2.plan);
        const planDay = {};
        const pOf = (day) => planDay[day] || (planDay[day] = dayPlan(slots, plan, day, !!o.minder, S2.duty));
        const duty = Object.assign({}, S2.duty || {});
        const dutyAdd = {};
        const diary = [], batches = [], quit = [];
        const unpaid = {};
        const came = {};   // 這次結算裡第一次（或又一次）來上班的那格 → 結算寫回 m.came
        const gone = {};   // 這次結算裡辭職的那格
        let coins = o.coins, spent = 0, seqN = 0;
        const costs = [];   // 📒 帳本用：{ day, why:'pay'|'stock'|'fine', n }
        const rand = o.rand || Math.random;
        const menuById = new Map((o.menu || []).map(m => [m.id, m]));
        const fcCache = {};
        const fc = (day) => fcCache[day] || (fcCache[day] = forecast(o.tally || {}, o.menu || [], day));
        const capOf = {};   // 一天備料總花費 ≤ 當天第一次花錢時帳戶的一半（記在 duty[day+':cap']，同一天打開好幾次也照同一個上限）
        const setDuty = (k, v) => { duty[k] = v; dutyAdd[k] = v; };
        const rec = (m, x) => Object.assign({ sid: m.sid, n: m.name, g: m.gender }, x);   // 出勤記名字：這位之後離職了，班表上過的班還認得出是誰
        // 這位是哪一格雇來的（早班、晚班、機動）：機動會去代早晚班，duty 那一班記的是他的 sid
        const homeOf = (sid) => ['am', 'pm', 'fl'].find(k => slots[k] && slots[k].sid === sid) || null;
        const memberOf = (slot, sid) => { const h = homeOf(sid); return h && !gone[h] ? slots[h] : null; };
        const note = (day, t, slot, m, kind, text) => diary.push({ id: (o.mkId ? o.mkId() : 'd' + (seqN++)), day, t, slot, sid: m.sid, name: m.name, kind, text });
        const nameOf = (id) => (menuById.get(id) || {}).name || '那杯';
        // 🧠 性格卡（每位一張，結算寫回 m.brain）＋每班的紀錄（服務分、招呼推薦幾次…）
        const NB = _brain();
        const cards = {};
        const cardOf = (m) => {
            if (!NB) return null;
            if (!cards[m.sid]) cards[m.sid] = NB.normCard(m.brain, m.stats, _hash(String(m.sid)));
            return cards[m.sid];
        };
        const sh = {};   // day:slot → { q0, adj, greet, rec, recOk, addOn, phone, seen, chores, chat, acts }
        const bf = S2.brainFrom || { day: o.today, min: o.nowMin };   // 大腦第一次接上的那一刻：之前的班不回頭算人氣
        const bossDay = S2.bossDay != null ? S2.bossDay : null;
        let popAdd = 0, qAvg = o.qAvg != null ? o.qAvg : 50;
        const shiftLog = [];
        // 🧹 店況：結算寫回 shop.hyg（她途中按了清潔公司＝rev 變了，寫回時照她那份）
        const hy = hygNorm(o.hyg);
        const hygRev0 = hy.rev || 0;
        const shopLog = [];   // 給訪客手札的（衛生局來過）
        const shelfDays = o.shelfDays || 2;
        const shopM = { sid: '_shop', name: '店裡' }, minderM = { sid: '_minder', name: '小機' };
        const recent = {};   // day → 這天客人到店的時間（算同一時間有幾位在等）
        const closedSeen = {};
        const mineDay = (day, t) => !(day < bf.day || (day === bf.day && t <= bf.min)) && !(day === o.today && t > o.nowMin);
        const dirtPen = () => Math.max(0, hy.dirt - HYG.qFrom) * HYG.qPer;
        const staleNames = () => Array.from(new Set(hy.stale.map(x => nameOf(x.id)))).join('、');

        const events = [];
        const push = (ev) => events.push(ev);
        // 上班：照那天的排班（本人、機動代班、機動支援）；排了放假／上課的那位記一筆（先記，代班的人才接得上）
        for (let day = o.from; day <= o.today; day++) for (const slot of ['am', 'pm']) {
            const t = SHIFT[slot].start;
            if (day === o.today && t > o.nowMin) continue;
            const p = pOf(day)[slot], m = slots[slot], key = day + ':' + slot;
            if (!duty[key] && m && p.away && p.away !== 'vacant' && !duty[key + ':L']) push({ kind: 'leave', day, t, slot, sid: m.sid, away: p.away, by: p.who });
            if (p.extra && slots.fl && !duty[key + '+']) push({ kind: 'start', day, t, slot, sid: slots.fl.sid, extra: true });   // 支援的先到，正班開工備料時就有人一起看帳
            if (!duty[key]) {
                if (p.who === slot) push({ kind: 'start', day, t, slot, sid: m.sid });
                else if (p.who === 'fl') push({ kind: 'start', day, t, slot, sid: slots.fl.sid, cover: p.away });
            }
        }
        // 每班下班那一刻：算這班的服務分 → 人氣、回頭率（沒人在班也算；大腦接上之前的班不算）
        for (let day = o.from; day <= o.today; day++) for (const slot of ['am', 'pm']) {
            const t = SHIFT[slot].end;
            if (duty[day + ':' + slot + ':e']) continue;
            if (day < bf.day || (day === bf.day && t <= bf.min)) continue;
            if (day === o.today && t > o.nowMin) continue;
            push({ kind: 'end', day, t, slot });
        }
        for (const q of (S2.crewQ || [])) push(Object.assign({}, q));
        for (let day = o.from; day <= o.today; day++) {
            if (!duty[day + ':open'] && mineDay(day, HOPEN)) push({ kind: 'open', day, t: HOPEN });
            if (!duty[day + ':close'] && mineDay(day, CLOSE)) push({ kind: 'close', day, t: CLOSE });
        }
        if (hy.insp && hy.insp.day < o.from) hy.insp.day = o.from;
        if (hy.insp && !duty[hy.insp.day + ':insp'] && mineDay(hy.insp.day, INSP_T)) push({ kind: 'insp', day: hy.insp.day, t: INSP_T });

        // 在班上的是誰（那班有記、有來、時間在班內、還是同一個人）
        function onDuty(day, t) {
            for (const slot of ['am', 'pm']) {
                const d = duty[day + ':' + slot];
                if (!d || d.off || t < d.from || t >= d.to) continue;
                const m = memberOf(slot, d.sid);
                if (m) return { slot, m };
            }
            return null;
        }
        function shOf(day, slot) { const k = day + ':' + slot; return sh[k] || (sh[k] = { q0: null, adj: 0, greet: 0, rec: 0, recOk: 0, addOn: 0, phone: 0, seen: 0, chores: 0, chat: 0, acts: {} }); }
        // 現在這班的服務分（開班算一次，班上發生的事再加減）
        function qNow(day, slot, m) {
            const x = shOf(day, slot), c = cardOf(m);
            if (x.q0 == null) x.q0 = c ? NB.serviceQ(c, m.stats.sweet) : 50;
            return _clamp(x.q0 + x.adj - dirtPen() + (helperOn(day, slot) ? HELP.q : 0), 0, 100);
        }
        // 大腦挑一件事做（每段一次）
        function segment(day, t, slot, m) {
            const c = cardOf(m);
            if (!c) return;
            const open = t >= OPEN && t < CLOSE;
            const a = NB.choose(c, cafeActs(c, open, c.quirk, hy), { shift: slot }, rand);
            const x = shOf(day, slot);
            const extra = c.pk === 'perfect' ? -1 : 0;
            x.acts[a.id] = (x.acts[a.id] || 0) + 1;
            if (a.id === 'greet') { NB.bump(c, { sta: -2 + extra, mood: 1 }); if (rand() >= 0.2) x.greet++; }
            else if (a.id === 'recommend') {
                NB.bump(c, { sta: -3 + extra, mood: 1 }); x.rec++;
                if (rand() < (_clamp(m.stats.sweet, 1, 5) * 10 + 20) / 100) { x.recOk++; x.addOn++; }
            }
            else if (a.id === 'shelf' || a.id === 'wipe') {
                NB.bump(c, { sta: (a.id === 'shelf' ? -4 : -3) + extra }); if (x.chores < 3) { x.chores++; x.adj += 2; }
                hy.dirt = Math.max(0, hy.dirt - (a.id === 'wipe' ? HYG.wipe : HYG.shelf));
            }
            else if (a.id === 'fridge') {
                NB.bump(c, { sta: -3 + extra });
                const names = staleNames();
                const miss = c.quirk === 'clumsy' && hy.stale.length > 1 && rand() < 0.3;   // 迷糊：漏一樣
                hy.stale = miss ? hy.stale.slice(-1) : [];
                x.fridge = names + (miss ? '，但漏了一樣' : '');
            }
            else if (a.id === 'phone') { NB.bump(c, { sta: 2, mood: 2 }); x.phone++; if (open && rand() < 0.3) { x.seen++; x.adj -= 5; } }
            else if (a.id === 'chat_regular') { NB.bump(c, { sta: -1 + extra, mood: c.pk === 'chatty' ? 5 : 3 }); x.chat++; if (rand() < 0.15) x.adj -= 2; }
            else if (a.id === 'rest') NB.bump(c, { sta: 8 });
            else if (a.id === 'sing') NB.bump(c, { sta: -1, mood: 5 });
        }
        // 下班：這班的人氣、回頭率；有上班的寫一行摘要
        function endShift(ev) {
            const key = ev.day + ':' + ev.slot;
            const d = duty[key];
            const m = d && !d.off ? memberOf(ev.slot, d.sid) : null;
            setDuty(key + ':e', m ? 1 : o.minder ? 'b' : 'n');   // 沒店員的班記下當時有沒有小機顧（之後小機休息，班表上過的班不跟著變）
            let q, pop;
            if (m) {
                const x = shOf(ev.day, ev.slot), c = cardOf(m);
                {   // 下班前收拾：掃地擦桌（晚班＝打烊收拾；停業整頓那天照樣有人來上班，照平常的量收，不是整間大掃除）
                    const d0 = hy.dirt;
                    hy.dirt = Math.max(0, hy.dirt - (HYG.closeBase + _clamp(m.stats.dili, 1, 5) * HYG.closePer) * (c && c.pk === 'lazy' ? 0.6 : 1));
                    if (d0 - hy.dirt >= 1) x.closeUp = [Math.round(d0), Math.round(hy.dirt)];
                    if (c) NB.bump(c, { sta: -3 });
                }
                const qEnd = c ? _clamp(NB.serviceQ(c, m.stats.sweet) + x.adj - dirtPen() + (helperOn(ev.day, ev.slot) ? HELP.q : 0), 0, 100) : 50;
                q = Math.round((qNow(ev.day, ev.slot, m) + qEnd) / 2);
                pop = Math.round((q - 50) / 10) + Math.round((x.greet + x.recOk) / 4) - x.seen;
                const bits = [];
                if (x.greet) bits.push('招呼了 ' + x.greet + ' 次客人');
                if (x.rec) bits.push('推薦 ' + x.rec + ' 次（' + x.recOk + ' 次多賣出一份）');
                if (x.chores) bits.push('整理了店裡');
                if (x.fridge) bits.push('清了冰箱（倒掉過期的' + x.fridge + '）');
                if (x.bus) bits.push('收了 ' + x.bus + ' 桌');
                if (x.closeUp) bits.push((ev.slot === 'pm' ? '打烊收拾' : '交班前收拾') + '（髒度 ' + x.closeUp[0] + ' → ' + x.closeUp[1] + '）');
                if (x.review) bits.push(x.review + ' 位客人說很喜歡這裡');
                if (x.rude) bits.push('被客人抱怨 ' + x.rude + ' 次');
                if (x.chat) bits.push('跟熟客聊天');
                if (x.phone) bits.push('滑手機 ' + x.phone + ' 次' + (x.seen ? '（被客人看到 ' + x.seen + ' 次）' : ''));
                if (x.acts.rest) bits.push('坐下來喘口氣');
                if (x.acts.sing) bits.push('邊做邊哼歌');
                if (helperOn(ev.day, ev.slot)) { const hm = memberOf(ev.slot, duty[key + '+'].sid); if (hm) bits.push(hm.name + '一起顧'); }
                if (d.cover && homeOf(m.sid) === 'fl') bits.unshift('代' + (slots[ev.slot] ? slots[ev.slot].name : '') + '的' + SHIFT[ev.slot].label);
                note(ev.day, ev.t, ev.slot, m, 'shift', SHIFT[ev.slot].label + '下班：' + (bits.length ? bits.join('、') : '沒做什麼特別的') + '。服務分 ' + q + '，人氣 ' + (pop >= 0 ? '+' : '') + pop);
            } else if (o.minder) { q = 50; pop = 0; }
            else { q = NOBODY.q; pop = NOBODY.pop; }
            if (hy.closed === ev.day) { q = 50; pop = 0; }   // 停業整頓那天沒客人，不算
            popAdd += pop;
            qAvg = qAvg * 0.7 + q * 0.3;
            shiftLog.push({ day: ev.day, slot: ev.slot, q, pop, who: m ? m.name : (o.minder ? 'minder' : '') });
        }
        // 照預估備料：share＝這次要備多少比例的一天；checkAt＝算「已經有多少」的那一刻
        function prep(day, t, slot, m, share, checkAt, onlyId) {
            const cb = cardOf(m);
            const err = Math.max(0.02, ERR[_clamp(m.stats.acct, 1, 5) - 1] * (cb && cb.pk === 'perfect' ? 0.5 : 1) + (cb && cb.quirk === 'clumsy' ? 0.1 : 0) + (cb && cb.sta < 20 ? 0.1 : 0)) * (helperOn(day, slot, t) ? HELP.err : 1);
            const f = fc(day);
            const ids = (onlyId ? [onlyId] : Object.keys(f)).filter(id => menuById.has(id)).sort((a, b) => (f[b] || 0) - (f[a] || 0));
            const want = [];
            for (const id of ids) {
                const noise = (rand() * 2 - 1) * err;
                const need = Math.round((f[id] || 0) * share * (1 + noise));
                const have = o.avail(o.stock, o.used, id, day, checkAt);
                const qty = _clamp(need - have, 0, BATCH_MAX);
                if (qty > 0) want.push({ id, qty });
            }
            if (!want.length) return { made: [], short: false, cost: 0 };
            const saved = duty[day + ':cap'];
            const cap = capOf[day] || (capOf[day] = saved ? { cap: saved.cap, used: saved.used } : { cap: Math.floor(Math.max(0, coins) / 2), used: 0 });
            const made = []; let short = false, cost = 0;
            for (const w of want) {
                const mi = menuById.get(w.id);
                const q0 = o.planMax ? Math.min(w.qty, o.planMax(mi, o.pantry)) : w.qty;   // 後院菜：倉庫的料夠備幾份
                if (q0 <= 0) continue;
                const p0 = o.plan ? o.plan(mi, q0, o.pantry) : null;
                const unit = Math.max(1, p0 && p0.ok ? Math.ceil(p0.cost / q0) : o.unitCost(mi));
                const q = Math.min(q0, Math.floor((cap.cap - cap.used) / unit), Math.floor(coins / unit));
                if (q < w.qty && q0 === w.qty) short = true;
                if (q <= 0) continue;
                const p1 = o.plan ? o.plan(mi, q, o.pantry) : null;
                const c1 = p1 && p1.ok ? p1.cost : q * unit;
                const batch = { id: o.mkId ? o.mkId() : 'cb' + (seqN++), qty: q, day, t, unit: Math.max(1, Math.round(c1 / q)), by: m.sid };
                if (p1 && p1.ok && Object.keys(p1.use).length) { o.panTake(o.pantry, p1.use); batch.pan = p1.use; }
                (o.stock[w.id] || (o.stock[w.id] = [])).push(batch);
                batches.push({ menuId: w.id, batch });
                cap.used += c1; coins -= c1; spent += c1; cost += c1; costs.push({ day, why: 'stock', n: c1 });
                made.push({ id: w.id, qty: q });
            }
            setDuty(day + ':cap', { cap: cap.cap, used: cap.used });
            return { made, short, cost };
        }
        function work(day, t, slot, m) {
            const r = prep(day, t, slot, m, SHIFT[slot].share, Math.max(t, OPEN));
            const cw = cardOf(m); if (cw) NB.bump(cw, { sta: -4 });
            const lab = SHIFT[slot].label;
            if (hy.stale.length && ((cw && cw.pk === 'perfect') || rand() < _clamp(m.stats.acct, 1, 5) * 0.15)) {
                note(day, t, slot, m, 'fridge', '備料時看到冰箱有過期的' + staleNames() + '，順手倒了');
                hy.stale = [];
            }
            if (r.made.length) note(day, t, slot, m, 'prep', lab + '備了 ' + r.made.map(x => nameOf(x.id) + ' ×' + x.qty).join('、') + '（花 ' + r.cost + '）' + (r.short ? '；錢不夠，少備了一些' : ''));
            else note(day, t, slot, m, 'prep', r.short ? lab + '想備料，但帳戶錢不夠，沒備' : lab + '看了看帳，料夠，這班不用備');
        }
        // 排了放假／上課（或舊存檔的 offDay）：記一筆；沒人代班就把那班記成「沒來」，跟以前放假一樣
        function leave(ev) {
            const key = ev.day + ':' + ev.slot;
            if (duty[key + ':L']) return;
            setDuty(key + ':L', 1);
            const m = memberOf(ev.slot, ev.sid);
            if (!m) return;
            const lab = SHIFT[ev.slot].label, fl = slots.fl;
            const why = ev.away === 'class' ? '去上課' : '放假';
            const by = ev.by === 'fl' && fl ? fl.name + '代班' : ev.by === 'bot' ? '小機值班顧店' : '今天這班沒人顧';
            if (ev.by !== 'fl' && !duty[key]) setDuty(key, rec(m, { off: ev.away === 'class' ? 'class' : 'rest' }));
            note(ev.day, ev.t, ev.slot, m, 'rest', lab + why + '，' + by);
        }
        // 機動那位跟正班一起上（服務優先的晚班、培養新人的早班）
        function helperOn(day, slot, t) {
            const h = duty[day + ':' + slot + '+'];
            return !!(h && !h.off && (t == null || (t >= h.from && t < h.to)) && memberOf(slot, h.sid));
        }
        function start(ev) {
            const m = memberOf(ev.slot, ev.sid);
            if (!m) return;
            const home = homeOf(m.sid);   // 欠薪、辭職、有來上班記在他自己那一格（機動代早班也記在機動）
            const key = ev.day + ':' + ev.slot + (ev.extra ? '+' : '');
            if (duty[key]) return;
            const lab = SHIFT[ev.slot].label;
            // 🧠 過清晨（體力回、心情往 50 靠、記憶少一天、薪水高低影響好感；好感太低又心情差會想走）
            const c = cardOf(m);
            if (c) {
                const r = NB.dawn(c, ev.day, { bossDay, rand });
                if (r.notes.includes('want_quit')) note(ev.day, ev.t, ev.slot, m, 'mood', '看起來不太想做了（好感 ' + c.fav + '、心情 ' + c.mood + '）；誇獎或加薪可以留住他');
                if (r.quit) { gone[home] = true; quit.push({ slot: home, sid: m.sid }); setDuty(key, rec(m, { off: 'quit' })); note(ev.day, ev.t, ev.slot, m, 'quit', '跟老闆說不做了，辭職走了'); return; }
                // 🎓 上過課的人：每週（到職那天的星期幾）有機會被別家挖走，對老闆好感越高越不會走
                const tn = _trainN(m), sd = m.startDay || 0;
                if (tn && ev.day > sd && (ev.day - sd) % 7 === 0) {
                    const p = Math.min(POACH_MAX, POACH_PER * tn * (c.fav >= 70 ? 0 : c.fav >= 40 ? 1 : 2));
                    if (p && rand() < p) { gone[home] = true; quit.push({ slot: home, sid: m.sid }); setDuty(key, rec(m, { off: 'quit' })); note(ev.day, ev.t, ev.slot, m, 'quit', '被別家用更高的薪水挖走了（上過 ' + tn + ' 堂課，對你的好感 ' + c.fav + '）'); return; }
                }
                if (m.offDay === ev.day) { setDuty(key, rec(m, { off: 'rest' })); note(ev.day, ev.t, ev.slot, m, 'rest', lab + '放假，今天這班沒人顧'); return; }
            }
            const pay = c ? Math.round(m.wage * ((NB.TIERS[c.tier] || NB.TIERS.mid).pay)) : m.wage;
            if (coins < pay) {
                const n = (m.unpaid || 0) + 1;
                m.unpaid = n;
                unpaid[home] = { sid: m.sid, n };
                setDuty(key, rec(m, { off: 'nopay' }));
                note(ev.day, ev.t, ev.slot, m, 'nopay', '帳戶不夠付' + lab + '的薪水（' + pay + '），今天沒來');
                if (c) NB.bump(c, { fav: -5, mood: -5 });
                if (n >= 3) { gone[home] = true; quit.push({ slot: home, sid: m.sid }); note(ev.day, ev.t, ev.slot, m, 'quit', '連 3 天沒領到薪水，辭職了'); }
                return;
            }
            // 第一次上班一定準時到（新人第一天就請假太怪），之後才照勤快抽
            const skip = !!m.came && rand() < ABSENT[_clamp(m.stats.dili, 1, 5) - 1];
            const late = skip && rand() >= 0.5;
            if (skip && !late) {
                setDuty(key, rec(m, { off: 'absent' }));
                note(ev.day, ev.t, ev.slot, m, 'absent', lab + (ev.extra ? '支援' : ev.cover ? '代班' : '') + '請假，沒來');
                return;
            }
            coins -= pay; spent += pay; costs.push({ day: ev.day, why: 'pay', n: pay });
            m.unpaid = 0; unpaid[home] = { sid: m.sid, n: 0 };
            m.came = true; came[home] = m.sid;
            const from = late ? ev.t + 60 : ev.t;
            setDuty(key, rec(m, Object.assign({ from, to: SHIFT[ev.slot].end, pay }, ev.cover ? { cover: ev.cover } : {})));   // pay＝那天真的付的（之後加薪不會改到）
            if (ev.extra) {   // 支援：不另外備料、不挑事做，在班上讓服務分、等待時間、早班備料好一點
                if (c) { NB.shiftStart(c); if (late) NB.bump(c, { fav: -1 }); }
                const main = (slots[ev.slot] || {}).name || '正班';
                note(ev.day, from, ev.slot, m, 'shift', ev.slot === 'am' ? '來早班跟' + main + '一起備料、學看帳' : '晚班留下來幫' + main + '一起顧客人' + (late ? '（遲到一小時）' : ''));
                return;
            }
            if (c) {
                NB.shiftStart(c);
                if (late) NB.bump(c, { fav: -1 });
                const len = (SHIFT[ev.slot].end - SHIFT[ev.slot].start) / SEGS;
                for (let k = 1; k < SEGS; k++) { const st = Math.round(SHIFT[ev.slot].start + len * k); if (st >= from) push({ kind: 'seg', day: ev.day, t: st, slot: ev.slot, sid: m.sid }); }
                qNow(ev.day, ev.slot, m);
            }
            if (late) { note(ev.day, from, ev.slot, m, 'late', lab + '遲到了一小時'); push({ kind: 'work', day: ev.day, t: from, slot: ev.slot, sid: m.sid }); return; }
            work(ev.day, ev.t, ev.slot, m);
        }
        function restock(ev) {
            const d = duty[ev.day + ':' + ev.slot];
            const m = memberOf(ev.slot, ev.sid);
            if (!m || !d || d.off || ev.t < d.from || ev.t >= d.to) return;
            const share = Math.max(0, (CLOSE - ev.t) / (CLOSE - OPEN));
            const r = prep(ev.day, ev.t, ev.slot, m, share, ev.t, ev.id);
            const cr = cardOf(m); if (cr && r.made.length) NB.bump(cr, { sta: -5 });
            if (r.made.length) note(ev.day, ev.t, ev.slot, m, 'restock', _hm(ev.soldAt != null ? ev.soldAt : ev.t) + ' ' + nameOf(ev.id) + '沒料了，' + _hm(ev.t) + ' 補了 ' + r.made[0].qty + ' 份（花 ' + r.cost + '）');
            else if (r.short) note(ev.day, ev.t, ev.slot, m, 'restock', nameOf(ev.id) + '沒料了，想補但帳戶錢不夠');
        }
        // 某杯賣完或有人撲空：在班上的店員過一陣子補（同一杯同一天只補一次）
        function trigger(id, day, t) {
            const on = onDuty(day, t);
            if (!on) return;
            const flag = day + ':r:' + id;
            if (duty[flag]) return;
            const at = t + Math.round(DELAY[_clamp(on.m.stats.hand, 1, 5) - 1] * GEAR_SPEED[_clamp((o.gear || {}).machine || 0, 0, 2)]);
            if (at >= duty[day + ':' + on.slot].to) return;
            setDuty(flag, 1);
            push({ kind: 'restock', day, t: at, slot: on.slot, sid: on.m.sid, id, soldAt: t });
        }
        // 🧹 開店前：小機值班多半會看一眼冰箱
        function hOpen(ev) {
            setDuty(ev.day + ':open', 1);
            if (o.minder && hy.stale.length && rand() < HYG.minderFridge) {
                note(ev.day, ev.t, null, minderM, 'fridge', '開店前看了冰箱，把過期的' + staleNames() + '倒掉了');
                hy.stale = [];
            }
        }
        function schedInsp() { if (hy.insp && !duty[hy.insp.day + ':insp'] && mineDay(hy.insp.day, INSP_T)) push({ kind: 'insp', day: hy.insp.day, t: INSP_T }); }
        // 🧹 打烊：一天的灰、小機順手掃、蟲鼠來去、客訴多了叫衛生局
        function hClose(ev) {
            const day = ev.day;
            setDuty(day + ':close', 1);
            hy.dirt = _clamp(hy.dirt + HYG.perDay * GEAR_DIRT[_clamp((o.gear || {}).decor || 0, 0, 2)], 0, 100);
            // 今天是最後一天能賣、還剩的料：明天就過期了，記成「還在冰箱」，要有人倒（結算寫回時那批會從庫存消失，但冰箱裡的還在）
            for (const id of Object.keys(o.stock || {})) for (const b of (o.stock[id] || [])) {
                if (b.day + shelfDays - 1 !== day) continue;
                const left = (b.qty || 0) - ((o.used || {})[b.id] || 0);
                if (left > 0 && !hy.stale.some(x => x.bid === b.id)) hy.stale.push({ bid: b.id, id, day: day + 1, qty: left });
            }
            if (hy.stale.length > 12) hy.stale = hy.stale.slice(-12);
            if (o.minder) hy.dirt = Math.max(0, hy.dirt - HYG.minderClean);
            // 🧽 清潔合約（os_cafe.js signClean）：簽著的那幾天打烊後有人來掃、把冰箱過期的倒掉（蟲鼠還是要叫清潔公司或靠一直乾淨）
            if ((o.cleanUntil || 0) >= day) {
                hy.dirt = Math.max(0, hy.dirt - 40); if (hy.stale.length) hy.stale = [];
                note(day, ev.t, null, shopM, 'shop', '清潔合約的人打烊後來掃過、清了冰箱');
            }
            // 停業整頓（12-02 改）：以前那天整間免費大掃除＝擺爛被罰一次就滿血；現在只是不營業，店裡照舊，要自己叫清潔公司或簽合約
            if (hy.closed === day) {
                note(day, ev.t, null, shopM, 'shop', '停業整頓一天，沒有營業；店裡還是要有人打掃才過得了下次檢查');
            } else if (hy.pest) {
                hy.cleanStreak = hy.dirt <= 25 ? (hy.cleanStreak || 0) + 1 : 0;
                if (hy.cleanStreak >= HYG.pestGone) { note(day, ev.t, null, shopM, 'shop', '店裡一直很乾淨，' + PEST[hy.pest] + '找不到吃的，搬走了'); hy.pest = null; hy.cleanStreak = 0; }
            } else if (hy.dirt >= HYG.pestFrom && rand() < HYG.pestP + (hy.dirt - HYG.pestFrom) * HYG.pestPer) {
                hy.pest = rand() < 0.5 ? 'rat' : 'roach'; hy.pestDay = day; hy.cleanStreak = 0;
                note(day, ev.t, null, shopM, 'pest', '打烊後發現有' + PEST[hy.pest] + '在角落跑（店裡太髒了，髒度 ' + Math.round(hy.dirt) + '）');
            }
            hy.complaints = hy.complaints.filter(c => c.day > day - HYG.keep);
            if (!hy.insp) {
                const n = hy.complaints.reduce((a, c) => a + (c.w || 1), 0);
                if (n >= HYG.complainN) {
                    hy.insp = { day: day + 1 + (rand() < 0.5 ? 0 : 1), why: 'complaints', told: true };
                    note(day, ev.t, null, shopM, 'insp', '這週客訴 ' + n + ' 件，衛生局打電話來說這一兩天會來檢查');
                } else if (rand() < HYG.routine) hy.insp = { day: day + 1 + Math.floor(rand() * 3), why: 'routine' };
                schedInsp();
            }
        }
        function hInsp(ev) {
            const day = ev.day;
            setDuty(day + ':insp', 1);
            if (!hy.insp || hy.insp.day !== day) return;
            if (hy.closed === day) { hy.insp.day = day + 1; schedInsp(); return; }   // 停業那天不來，隔天再來
            const why = hy.insp.why;
            hy.insp = null;
            const poisoned = hy.complaints.some(c => c.why === 'poison');
            const bits = ['店裡' + hygLabel(hy.dirt)];
            if (hy.pest) bits.push('有' + PEST[hy.pest]);
            if (hy.stale.length) bits.push('冰箱裡有過期的' + staleNames());
            if (poisoned) bits.push('這週有客人吃壞肚子');
            let res = 'good', fine = 0, pop = 5;
            if (hy.pest || hy.dirt >= 60 || poisoned) { res = 'fail'; fine = HYG.fineFail; pop = -15; }
            else if (hy.dirt >= 30 || hy.stale.length) { res = 'warn'; fine = HYG.fineWarn; pop = -5; }
            fine = Math.min(fine, Math.max(0, Math.floor(coins)));
            coins -= fine; spent += fine; costs.push({ day, why: 'fine', n: fine });
            popAdd += pop;
            if (res !== 'good') hy.stale = [];   // 過期的料當場叫我們倒掉
            if (res === 'fail') { hy.closed = day + 1; hy.complaints = []; }
            hy.last = { day, res, fine, why };
            const head = (why === 'routine' ? '衛生局突然來抽查：' : '衛生局來檢查：') + bits.join('、') + '。';
            const text = head + (res === 'good' ? '合格，門口貼了「衛生優良」，人氣 +5'
                : res === 'warn' ? '開了警告，罰 ' + fine + '，人氣 −5'
                : '不合格！罰 ' + fine + '，人氣 −15，明天停業整頓一天');
            note(day, ev.t, null, shopM, 'insp', text);
            shopLog.push({ day, t: ev.t, name: '衛生局', line: text.replace(/^衛生局(突然)?來/, '$1來'), insp: res });
        }
        const before = (a, day, t) => a.day < day || (a.day === day && a.t <= t);
        function until(day, t) {
            for (;;) {
                let best = -1;
                for (let i = 0; i < events.length; i++) {
                    const e = events[i];
                    if (!before(e, day, t)) continue;
                    if (best < 0 || e.day < events[best].day || (e.day === events[best].day && e.t < events[best].t)) best = i;
                }
                if (best < 0) return;
                const ev = events.splice(best, 1)[0];
                if (ev.kind === 'start') start(ev);
                else if (ev.kind === 'leave') leave(ev);
                else if (ev.kind === 'work') { const m = memberOf(ev.slot, ev.sid); if (m) work(ev.day, ev.t, ev.slot, m); }
                else if (ev.kind === 'restock') restock(ev);
                else if (ev.kind === 'seg') { const d = duty[ev.day + ':' + ev.slot], m = memberOf(ev.slot, ev.sid); if (m && d && !d.off && d.sid === ev.sid && ev.t >= d.from && ev.t < d.to) segment(ev.day, ev.t, ev.slot, m); }
                else if (ev.kind === 'end') endShift(ev);
                else if (ev.kind === 'open') hOpen(ev);
                else if (ev.kind === 'close') hClose(ev);
                else if (ev.kind === 'insp') hInsp(ev);
            }
        }
        return {
            until,
            sold(id, day, t) { if (o.avail(o.stock, o.used, id, day, t) <= 0) trigger(id, day, t); },
            missed(id, day, t) { trigger(id, day, t); },
            sweet(day, t) { const on = onDuty(day, t); return on ? SWEET[_clamp(on.m.stats.sweet, 1, 5) - 1] : 0; },
            // 🧠 客人到店那一刻：有沒有人顧、這位付多少（小斐 B.2）
            //   回 { nobody, leave（這位直接走的機率）, mul（客單乘數）, addOn（店員剛推薦成功＝多點一份） }
            //   11-25 多回店況：closed（停業整頓，第一位才 first）、pest、dirt、stale（冰箱有過期料的那幾樣）、wait（要等幾分鐘）、soothe（被抱怨時安撫得了的機率）、poisonMul
            serve(day, t) {
                if (t < OPEN || t >= CLOSE) return { nobody: false, leave: 0, mul: 1 };
                const base = { closed: hy.closed === day, pest: hy.pest, dirt: hy.dirt, stale: new Set(hy.stale.map(x => x.id)), poisonMul: 1 };
                if (base.closed) { const first = !closedSeen[day]; closedSeen[day] = true; return Object.assign(base, { nobody: false, leave: 0, mul: 1, first }); }
                const rc = recent[day] || (recent[day] = []);
                const crowd = rc.filter(x => x > t - 20).length;
                rc.push(t);
                const on = onDuty(day, t);
                if (!on) return Object.assign(base, o.minder ? { nobody: false, leave: 0, mul: 1, q: 50, wait: 8 + crowd * 2, soothe: 0.4, who: '小機' } : { nobody: true, leave: NOBODY.leave, mul: NOBODY.price, poisonMul: 1.5 });
                const q = qNow(day, on.slot, on.m);
                const cw = cardOf(on.m);
                base.wait = Math.round((4 + (5 - _clamp(on.m.stats.hand, 1, 5)) * 2.5 + crowd * 2 + (cw && cw.sta < 40 ? 4 : 0)) * GEAR_SPEED[_clamp((o.gear || {}).machine || 0, 0, 2)] * (helperOn(day, on.slot, t) ? HELP.wait : 1));
                base.soothe = (_clamp(on.m.stats.sweet, 1, 5) * 10 + 20) / 100;
                base.poisonMul = cw ? (cw.pk === 'perfect' ? 0.5 : 1) * (cw.quirk === 'clumsy' ? 1.5 : 1) : 1;
                let mul = 0.85 + q / 100 * 0.3;
                mul *= on.slot === 'am' ? 1 + (_clamp(on.m.stats.hand, 1, 5) - 3) * 0.02 : 1 + (_clamp(on.m.stats.sweet, 1, 5) - 3) * 0.03;
                const x = shOf(day, on.slot);
                let addOn = false;
                if (x.addOn > 0) { x.addOn--; addOn = true; }
                return Object.assign(base, { nobody: false, leave: 0, mul, addOn, q, who: on.m.name });
            },
            // 客人坐過＝變髒；帶 day、t 時看那一刻有沒有店員在班，有就收桌（清掉一部分）
            mess(n, day, t) {
                let add = (n == null ? HYG.perGuest : n) * GEAR_DIRT[_clamp((o.gear || {}).decor || 0, 0, 2)];
                const on = day != null ? onDuty(day, t) : null;
                if (on) {
                    const c = cardOf(on.m);
                    const bus = _clamp(HYG.bus + _clamp(on.m.stats.dili, 1, 5) * HYG.busPer + (c && c.pk === 'lazy' ? -0.15 : c && c.pk === 'diligent' ? 0.1 : 0), 0.3, 0.95);
                    add *= 1 - bus;
                    if (n == null) shOf(day, on.slot).bus = (shOf(day, on.slot).bus || 0) + 1;
                }
                hy.dirt = _clamp(hy.dirt + add, 0, 100);
            },
            complain(day, why, w) { hy.complaints.push({ day, why, w: w || 1 }); },             // 正式客訴（打電話給衛生局那種）
            popHit(n) { popAdd += n; },
            chatted(day, t) { const on = onDuty(day, t); if (!on) return; const c = cardOf(on.m); if (c) NB.bump(c, { mood: 2 }); },   // 客人跟店員聊兩句
            review(day, t) {   // 客人心情好，說很喜歡這裡＝店員記得「客人給好評」
                const on = onDuty(day, t); if (!on) return;
                const c = cardOf(on.m), x = shOf(day, on.slot);
                if (c) { NB.remember(c, 'great_review'); NB.bump(c, { mood: 5 }); }
                x.review = (x.review || 0) + 1;
            },
            rude(day, t) {     // 客人等太久、安撫不了＝店員記得「被客人罵」
                const on = onDuty(day, t); if (!on) return;
                const c = cardOf(on.m), x = shOf(day, on.slot);
                if (c) { NB.remember(c, 'rude_customer'); NB.bump(c, { mood: -8 }); }
                x.rude = (x.rude || 0) + 1;
            },
            earn(n) { coins += Number(n) || 0; },   // 客人付的錢：店員付薪水、算一半上限看的是「到這一刻」的帳
            result() {
                const later = events.filter(e => e.kind !== 'start').map(e => Object.assign({}, e));
                const brains = {};
                for (const slot of ['am', 'pm', 'fl']) { const m = slots[slot]; if (m && cards[m.sid]) brains[slot] = { sid: m.sid, brain: cards[m.sid], rev: m.brainRev || 0 }; }
                return { spent, costs: costs.slice(), coins, batches: batches.slice(), diary: diary.slice(), duty: Object.assign({}, duty), dutyAdd: Object.assign({}, dutyAdd), unpaid: Object.assign({}, unpaid), came: Object.assign({}, came), quit: quit.slice(), crewQ: later,
                    brains, popAdd, qAvg, shiftLog: shiftLog.slice(), brainFrom: S2.brainFrom ? null : bf, hyg: hy, hygRev0, shopLog: shopLog.slice() };
            },
        };
    }

    // 結算要不要為了店員跑一次：有該上的班還沒上、或排著的事（遲到開工、補貨）時間到了
    function hasDue(S2, from, today, nowMin) {
        if (!S2 || !S2.brainFrom) return true;   // 大腦還沒接上：跑一次記下起點
        const slots = S2.slots || {}, duty = S2.duty || {};
        const bf = S2.brainFrom;
        for (let day = Math.max(from, bf.day); day <= today; day++) for (const slot of ['am', 'pm']) {
            const t = SHIFT[slot].end;
            if (duty[day + ':' + slot + ':e'] || (day === bf.day && t <= bf.min) || (day === today && t > nowMin)) continue;
            return true;
        }
        for (let day = from; day <= today; day++) for (const slot of ['am', 'pm']) {
            if (day === today && SHIFT[slot].start > nowMin) continue;
            const p = dayPlan(slots, S2.plan, day, false, duty)[slot], key = day + ':' + slot;
            if (p.extra && !duty[key + '+']) return true;
            if (duty[key]) continue;
            if (p.who === slot || p.who === 'fl') return true;
            if (slots[slot] && p.away && p.away !== 'vacant' && !duty[key + ':L']) return true;
        }
        return (S2.crewQ || []).some(q => q.day < today || (q.day === today && q.t <= nowMin));
    }

    const _pure = { ERR, DELAY, SWEET, ABSENT, SHIFT, SEGS, NOBODY, LOOKS, NAMES, PERS, EXPS, skillOf, goneP, rollApplicant, forecast, crewSession, hasDue, cafeActs, HYG, PEST, INSP_RES, hygNorm, hygLabel,
        dayPlan, normPlan, weekday, weekStart, PLAN_RULES, HIRE_UNLOCK, unlockOf: (s2, f) => _unlockOf(s2, f) };

    // ── 📋 徵人、應徵者、面試、打電話、請走（寫 staff2 一律排進書咖那條隊）──
    const AD_COST = 15, AD_HOURS = 4, APPLY_N = 3, KEEP_DAYS = 3, ASK_MAX = 6, DAY_MS = 86400000;
    const ACCEPT = ['真的嗎？好，我{when} 就到！', '太好了，謝謝！那就{when} 見。', '好的，{when} 我會準時到。'];
    const DECLINE = ['啊……不好意思，我已經答應別家了。', '抱歉，我前天已經在別的地方上班了。'];
    const _fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] == null ? '' : o[k]));
    function _B() { const C = win.OS_CAFE || window.OS_CAFE; return C && C._b; }
    function _blank() { return { slots: { am: null, pm: null, fl: null }, ad: null, applicants: [], diary: [], duty: {}, crewQ: [] }; }
    function _norm(s) {
        const o = Object.assign(_blank(), s || {});
        o.slots = Object.assign({ am: null, pm: null, fl: null }, o.slots || {});
        o.applicants = o.applicants || []; o.diary = o.diary || [];
        o.plan = normPlan(o.plan);
        return o;
    }
    const _slotStart = (slot) => (SHIFT[slot] || SHIFT.am).start;
    // ── 🔓 徵人解鎖：舊店直接開；新店第一次達到 HIRE_UNLOCK 才開，之後一直開著 ──
    //   s2.unlock = { at, legacy, seen（第二章那張「解鎖・徵人」看過了）, fold（瀅瀅收起來）, done（第二章走完＝第一次錄取） }
    function _legacy(s2) { return !!(s2.slots.am || s2.slots.pm || s2.slots.fl || s2.ad || s2.applicants.length || (s2.diary || []).some(x => x && /^(hire|fire|declined|gone|quit)$/.test(x.kind))); }
    function _unlockOf(s2, f) {
        s2 = _norm(s2);
        if (s2.unlock) return { unlocked: true, fresh: false, st: s2.unlock };
        if (_legacy(s2)) return { unlocked: true, fresh: true, st: { at: 0, legacy: true, seen: true, done: true } };
        if (f && f.sold >= HIRE_UNLOCK.sold && f.coins >= HIRE_UNLOCK.coins) return { unlocked: true, fresh: true, st: { at: f.now || Date.now(), seen: false } };
        return { unlocked: false, fresh: false, st: null };
    }
    async function _unlockFacts() {
        const C = win.OS_CAFE || window.OS_CAFE, b = _B();
        const [shop, menu, fund] = await Promise.all([C && C.getShop ? C.getShop().catch(() => null) : null, b && b.menu ? b.menu().catch(() => []) : [], C && C.getFund ? C.getFund().catch(() => null) : null]);
        const sold = Math.max((shop && shop.cups) || 0, (menu || []).reduce((a, m) => a + (m.sold || 0), 0));
        return { sold, coins: fund ? fund.coins || 0 : 0, openDay: fund && fund.openDay, now: Date.now() };
    }
    // 看一次解不解鎖（大廳補算、開櫃檯窗、每分鐘的紅點都會叫）；第一次達標才寫一次
    async function unlockCheck() {
        const s2 = await get();
        if (s2.unlock) return { unlocked: true, st: s2.unlock, facts: null };
        const f = _legacy(s2) ? null : await _unlockFacts();
        const r = _unlockOf(s2, f);
        if (r.unlocked && r.fresh) {
            await _mut(async (x) => { if (!x.unlock) x.unlock = r.st; if (r.st.seen === false) x.unread = true; return [true, true]; });
        }
        return { unlocked: r.unlocked, st: r.st, facts: f };
    }
    function chapterSet(patch) { return _mut(async (s2) => { if (!s2.unlock) return [false, false]; Object.assign(s2.unlock, patch || {}); return [true, true]; }); }
    // 第二章還在走（瀅瀅陪著）：解鎖了、還沒第一次錄取、不是舊店
    const _inChapter = (u) => !!(u && !u.legacy && !u.done);
    async function get() { const b = _B(); return b ? _norm(await b.get('staff2', null)) : _blank(); }
    // fn(s2, b) → [回傳值, 要不要存]；讀不到存檔就丟錯（不拿空的頂了再寫回）
    function _mut(fn) {
        const b = _B();
        if (!b || !b.locked) return Promise.resolve({ ok: false, why: '書咖還沒準備好，等一下再試' });
        return b.locked(async () => {
            const s2 = _norm(await b.getStrict('staff2', null));
            const [ret, save] = await fn(s2, b);
            if (save) await b.set('staff2', s2);
            return ret;
        });
    }
    function _log(s2, b, kind, who, text, slot) {
        const now = Date.now();
        s2.diary = [{ id: b.mkId(), day: b.dayNum(now), t: b.minOf(now), slot: slot || null, sid: who.sid || who.id, name: who.name, kind, text }].concat(s2.diary || []).slice(0, 60);
        s2.unread = true;
    }
    function postAd() {
        return _mut(async (s2, b) => {
            if (!s2.unlock && !_legacy(s2)) return [{ ok: false, why: '徵人還沒開放：先成交一筆、帳戶存到 ' + HIRE_UNLOCK.coins + ' 元' }, false];
            if (s2.ad) return [{ ok: false, why: '已經貼了一張，等應徵者來' }, false];
            const fd = await b.fundLoad();
            if (fd.coins < AD_COST) return [{ ok: false, why: '錢不夠（貼啟事要 ' + AD_COST + ' 元，帳戶剩 ' + fd.coins + ' 元）' }, false];
            fd.coins -= AD_COST; fd._why = 'ad';
            await b.set('fund', fd);
            const now = Date.now();
            s2.ad = { postedAt: now, readyAt: now + AD_HOURS * 3600000 };
            return [{ ok: true, ad: s2.ad }, true];
        });
    }
    // 啟事時間到了＝來三位（她打開員工頁才叫；大廳悄悄補算不叫模型）；履歷一通寫三份，失敗就照字卡寫模板
    async function arrive() {
        const now = Date.now();
        const fresh = await _mut(async (s2, b) => {
            if (!s2.ad || s2.ad.readyAt > now) return [null, false];
            const taken = s2.applicants.map(a => a.name).concat(['am', 'pm', 'fl'].map(k => s2.slots[k] && s2.slots[k].name).filter(Boolean));
            const list = [];
            for (let i = 0; i < APPLY_N; i++) {
                const a = rollApplicant(Math.random, taken.concat(list.map(x => x.name)), b.mkId);
                Object.assign(a, { arrivedAt: s2.ad.readyAt, expireAt: s2.ad.readyAt + KEEP_DAYS * DAY_MS, state: 'new', interview: [] });
                a.resume = _tplResume(a); a.resumeTpl = true;   // 先放照字卡寫的，模型那通回來再換（中途關網頁也不會一直空白）
                list.push(a);
            }
            s2.applicants = s2.applicants.concat(list);
            s2.ad = null; s2.unread = true;
            return [list, true];
        });
        if (!fresh || !fresh.length) return false;
        const resumes = await _writeResumes(fresh);
        await _mut(async (s2) => {
            for (const a of s2.applicants) if (a.resumeTpl && fresh.some(f => f.id === a.id)) { if (resumes[a.id]) a.resume = resumes[a.id]; delete a.resumeTpl; }
            return [true, true];
        });
        return true;
    }
    function _tplResume(a) { return '我叫' + a.name + '，' + a.cards.exp + '。個性' + a.cards.pers.join('、') + '，想來書咖試試看。'; }
    function _endIv(x) { const now = Date.now(); x.state = 'waiting'; x.interviewedAt = now; x.expireAt = now + KEEP_DAYS * DAY_MS; }
    // 面試：k＝點的是哪一題建議問題（IV_QS 的序號，自己打字的沒有）；同一通回覆順便帶回一行筆記（<note topic kind>），不另外叫模型
    async function ask(appId, q, k) {
        q = String(q || '').trim().slice(0, 200);
        if (!q) return { ok: false, why: '先打一句要問的' };
        const a = (await get()).applicants.find(x => x.id === appId);
        if (!a) return { ok: false, why: '找不到這位應徵者' };
        if (a.state !== 'new' || (a.interview || []).length >= ASK_MAX) return { ok: false, why: '面試已經結束了' };
        k = Number.isInteger(k) && IV_QS[k] ? k : null;
        const hint = k != null ? TOPICS[Math.floor(k / 2)] : '';
        const r = await _interviewCall(a, q, hint);
        if (!r) return { ok: false, why: '他好像沒聽清楚，再問一次' };
        return _mut(async (s2) => {
            const x = s2.applicants.find(v => v.id === appId);
            if (!x || x.state !== 'new') return [{ ok: false, why: '面試已經結束了' }, false];
            const rec = { q, a: r.a };
            if (k != null) rec.k = k;
            const topic = r.topic || hint;
            if (topic) rec.topic = topic;
            if (r.note) { rec.note = r.note; rec.kind = r.kind || 'ask'; }
            x.interview = (x.interview || []).concat(rec);
            if (x.interview.length >= ASK_MAX) _endIv(x);
            return [{ ok: true, a: r.a, note: rec.note || '', topic: rec.topic || '', left: ASK_MAX - x.interview.length, ended: x.state === 'waiting' }, true];
        });
    }
    // 筆記本上玩家自己的東西：星號、一句評語（只存在應徵者身上，錄取時跟著他走）
    function setNote(appId, patch) {
        return _mut(async (s2) => {
            const x = s2.applicants.find(v => v.id === appId);
            if (!x) return [false, false];
            if (patch && 'star' in patch) x.star = !!patch.star;
            if (patch && 'memo' in patch) x.memo = String(patch.memo || '').slice(0, 60);
            return [true, true];
        });
    }
    function endInterview(appId) {
        return _mut(async (s2) => {
            const x = s2.applicants.find(v => v.id === appId);
            if (!x || x.state !== 'new') return [false, false];
            _endIv(x);
            return [true, true];
        });
    }
    // 打電話錄取：沒面試或面完一天內＝一定來；拖太久，真本事越好越可能已經去別家
    function call(appId, slot) {
        return _mut(async (s2, b) => {
            const a = s2.applicants.find(x => x.id === appId);
            if (!a) return [{ ok: false, why: '找不到這位應徵者' }, false];
            if (!slot) slot = !s2.slots.am ? 'am' : (!s2.slots.pm ? 'pm' : (!s2.slots.fl ? 'fl' : null));
            if (!slot) return [{ ok: false, why: '早班、晚班、機動都有人了，先請一位走' }, false];
            if (!SLOT_LABEL[slot]) return [{ ok: false, why: '沒有這一班' }, false];
            if (slot === 'fl' && (!s2.slots.am || !s2.slots.pm)) return [{ ok: false, why: '先請好早班和晚班，再請機動' }, false];
            if (s2.slots[slot]) return [{ ok: false, why: SLOT_LABEL[slot] + '已經有人了' }, false];
            const now = Date.now();
            s2.applicants = s2.applicants.filter(x => x.id !== appId);
            if (a.interviewedAt && now - a.interviewedAt > DAY_MS && Math.random() < goneP(a.stats)) {
                _log(s2, b, 'declined', a, '打電話過去，他已經去別家上班了', slot);
                return [{ ok: true, accepted: false, line: _pickOne(Math.random, DECLINE), name: a.name }, true];
            }
            const today = b.dayNum(now), startDay = b.minOf(now) < _slotStart(slot) ? today : today + 1;
            // 面試筆記跟著他走（問答、評語、星號、當時的履歷）：上班之後在班表點他可以回看
            const iv = { resume: a.resume || '', interview: (a.interview || []).slice(), memo: a.memo || '', star: !!a.star, at: now };
            const m = { sid: a.id, name: a.name, gender: a.gender, look: a.look, cards: a.cards, claim: a.claim, stats: a.stats, wage: a.wage, resume: a.resume, hiredAt: now, startDay, unpaid: 0, brain: a.brain || null, iv };
            s2.slots[slot] = m;
            // 這一格上一位排好的放假、上課不算在新來的人頭上（他到職之前的留著，班表看得到）
            s2.plan = normPlan(s2.plan);
            for (const k of Object.keys(s2.plan.leave)) { const [d, sl] = k.split(':'); if (sl === slot && Number(d) >= startDay) delete s2.plan.leave[k]; }
            if (s2.unlock && !s2.unlock.done) s2.unlock.done = true;   // 第二章走完：第一位夥伴
            const when = (startDay === today ? '今天' : '明天') + ' ' + _hm(_slotStart(slot));
            _log(s2, b, 'hire', m, '錄取了（' + SLOT_LABEL[slot] + '，日薪 ' + a.wage + '），' + when + ' 開始上班', slot);
            return [{ ok: true, accepted: true, line: _fill(_pickOne(Math.random, ACCEPT), { when }), slot, startDay, name: a.name, sid: a.id, wage: a.wage }, true];
        });
    }
    function fire(slot) {
        return _mut(async (s2, b) => {
            const m = s2.slots[slot];
            if (!m) return [false, false];
            s2.slots[slot] = null;
            _log(s2, b, 'fire', m, '被請走了（' + SLOT_LABEL[slot] + '空出來）', slot);
            // 🧠 其他班的人記得同事被請走（7 天內比較認真、心情掉）
            const NB = _brain();
            for (const k of ['am', 'pm', 'fl']) {
                const other = s2.slots[k];
                if (!NB || !other || k === slot) continue;
                const c = NB.normCard(other.brain, other.stats, _hash(String(other.sid))); NB.coworkerFired(c); other.brain = c; other.brainRev = (other.brainRev || 0) + 1;
            }
            return [true, true];
        });
    }
    // 🧠 老闆的按鈕（11-24，小斐企劃 2.4）：誇獎、請他吃、加薪、扣薪、責備、放假一天。每顆每人一天按一次
    //   by＝經理（值班的小機／住戶／角色）的名字：經理只准按不動薪水、不罵人的三顆（MGR_ACTS），日記記成 kind 'mgr'
    const MGR_ACTS = ['praise', 'treat', 'rest'];
    function bossAct(slot, act, by) {
        return _mut(async (s2, b) => {
            const NB = _brain(), m = s2.slots[slot];
            if (!NB || !m) return [{ ok: false, why: '這班沒人' }, false];
            if (by && MGR_ACTS.indexOf(act) < 0) return [{ ok: false, why: '這件要老闆決定' }, false];
            const now = Date.now(), today = b.dayNum(now);
            m.bossLog = m.bossLog || {};
            if (m.bossLog[act] === today) return [{ ok: false, why: '今天已經' + (NB.BOSS[act] || {}).name + '過了，明天再說' }, false];
            const c = NB.normCard(m.brain, m.stats, _hash(String(m.sid)));
            if (act === 'treat') {
                const fd = await b.fundLoad();
                if (fd.coins < TREAT_COST) return [{ ok: false, why: '帳戶不夠（請吃要 ' + TREAT_COST + ' 元）' }, false];
                fd.coins -= TREAT_COST; fd._why = 'treat'; await b.set('fund', fd);
            }
            let restDay = null;
            if (act === 'rest') {
                restDay = _firstDay(b, slot);
                if (_offKind(s2, slot, restDay) || (m.offDay != null && m.offDay >= restDay)) return [{ ok: false, why: '已經排了放假' }, false];
                _leaveSet(s2, slot, restDay, { k: 'rest' }, today);
            }
            const r = NB.boss(c, act);
            if (!r.ok) return [r, false];
            m.brain = c; m.brainRev = (m.brainRev || 0) + 1;
            m.bossLog[act] = today; s2.bossDay = today;
            const extra = act === 'rest' ? '（' + (restDay === today ? '今天' : '明天') + SLOT_LABEL[slot] + '）' : act === 'treat' ? '（花 ' + TREAT_COST + '）' : '';
            _log(s2, b, by ? 'mgr' : 'boss', m, r.line + extra + (by ? '（經理' + by + '）' : ''), slot);
            return [{ ok: true, line: r.line }, true];
        });
    }
    // 給值班經理看的店員近況（os_cafe_staff.js 的 _prompt）：有人、還沒離職的那幾班；doneToday＝今天老闆或經理已經按過的
    async function crewBrief() {
        const b = _B(), NB = _brain();
        if (!b || !NB) return [];
        const s2 = await get(), today = b.dayNum(Date.now());
        return ['am', 'pm', 'fl'].map(slot => {
            const m = s2.slots[slot];
            if (!m) return null;
            const v = NB.view(NB.normCard(m.brain, m.stats, _hash(String(m.sid))));
            const bl = m.bossLog || {};
            const offT = _offKind(s2, slot, today) || m.offDay === today, offN = _offKind(s2, slot, today + 1) || m.offDay === today + 1;
            return { slot, label: SLOT_LABEL[slot], name: m.name, pers: v.pers, sta: v.sta, mood: v.mood, fav: v.fav, tier: v.tier,
                mems: v.mem.map(x => x.name), quitWarn: !!v.quitWarn, unpaid: m.unpaid || 0, starts: m.startDay > today,
                off: offT ? '今天' : offN ? '明天' : '',
                doneToday: Object.keys(bl).filter(k => bl[k] === today).map(k => (NB.BOSS[k] || {}).name || k) };
        }).filter(Boolean);
    }
    // ── 🗓 排班：放假、上課記在 s2.plan.leave['日:班'] = { k:'rest' } 或 { k:'class', skill, cost }；方針 s2.plan.rule ──
    //   舊存檔的 m.offDay（以前的放假一天）照舊算數，新排的都寫進 plan
    function _offKind(s2, slot, day) { const x = normPlan(s2.plan).leave[day + ':' + slot]; return x ? x.k : ''; }
    function _firstDay(b, slot) { const now = Date.now(), today = b.dayNum(now); return b.minOf(now) < _slotStart(slot) ? today : today + 1; }
    function _leaveSet(s2, slot, day, val, today) {
        const p = normPlan(s2.plan);
        const before = dayPlan(s2.slots, p, day, true, s2.duty).fl;   // 兩班都缺人時，機動原本在哪一班就留在哪一班
        if (val) p.leave[day + ':' + slot] = val; else delete p.leave[day + ':' + slot];
        const after = dayPlan(s2.slots, p, day, true, s2.duty);
        if (after.am.away && after.pm.away && before) p.pri[day] = before;
        for (const k of Object.keys(p.leave)) if (Number(k.split(':')[0]) < today - 7) delete p.leave[k];
        for (const k of Object.keys(p.pri)) if (Number(k) < today - 7) delete p.pri[k];
        s2.plan = p;
    }
    // 排得到的日子：還沒開始的班，到下週日為止
    function _dayOk(b, slot, day) {
        const today = b.dayNum(Date.now());
        if (day < _firstDay(b, slot)) return '這班已經開始了，改不了';
        if (day > weekStart(today) + 13) return '只能排到下週';
        return '';
    }
    // 照常上班／放一天假（班表上排的；放假第一次排有好感，一天只算一次）
    function setLeave(slot, day, kind) {
        return _mut(async (s2, b) => {
            const m = s2.slots[slot];
            if (!m) return [{ ok: false, why: '這班沒人' }, false];
            const bad = _dayOk(b, slot, day);
            if (bad) return [{ ok: false, why: bad }, false];
            const cur = _offKind(s2, slot, day);
            if (cur === 'class') return [{ ok: false, why: m.name + '那天要上課，學費付了，改不了' }, false];
            const today = b.dayNum(Date.now());
            if (kind === 'rest') {
                if (cur === 'rest' || m.offDay === day) return [{ ok: false, why: '那天已經排了放假' }, false];
                _leaveSet(s2, slot, day, { k: 'rest' }, today);
                const NB = _brain();
                m.bossLog = m.bossLog || {};
                if (NB && m.bossLog.rest !== today) { const c = NB.normCard(m.brain, m.stats, _hash(String(m.sid))); const r = NB.boss(c, 'rest'); if (r.ok) { m.brain = c; m.brainRev = (m.brainRev || 0) + 1; m.bossLog.rest = today; s2.bossDay = today; } }
                _log(s2, b, 'boss', m, '排了 ' + _md(day) + SLOT_LABEL[slot] + '放假', slot);
                return [{ ok: true }, true];
            }
            if (!cur && m.offDay !== day) return [{ ok: true, same: true }, false];
            _leaveSet(s2, slot, day, null, today);
            if (m.offDay === day) m.offDay = null;
            _log(s2, b, 'boss', m, _md(day) + SLOT_LABEL[slot] + '改回照常上班', slot);
            return [{ ok: true }, true];
        });
    }
    function setRule(rule) {
        if (!PLAN_RULES[rule]) return Promise.resolve({ ok: false, why: '沒有這個方針' });
        return _mut(async (s2) => { const p = normPlan(s2.plan); if (p.rule === rule) return [{ ok: true, same: true }, false]; p.rule = rule; s2.plan = p; return [{ ok: true }, true]; });
    }
    // 🎓 送去上課：skill＝hand／acct／sweet；那班請假一天去上課，本事 +1、日薪 +TRAIN_WAGE。day 不給＝最近一班（今天還沒上班就今天）
    function train(slot, skill, day) {
        return _mut(async (s2, b) => {
            const m = s2.slots[slot], T = TRAIN[skill];
            if (!m || !T) return [{ ok: false, why: '這班沒人' }, false];
            const now = Date.now(), today = b.dayNum(now);
            if (day == null) day = _firstDay(b, slot);
            const bad = _dayOk(b, slot, day);
            if (bad) return [{ ok: false, why: bad }, false];
            if (_offKind(s2, slot, day) || m.offDay === day) return [{ ok: false, why: m.name + '那天已經排了放假或上課' }, false];
            const n = (m.train && m.train[skill]) || 0;
            if (n >= TRAIN_COST.length) return [{ ok: false, why: m.name + '這門課已經上滿了' }, false];
            if (_clamp(m.stats[skill], 1, 5) >= 5) return [{ ok: false, why: '老師說' + m.name + '這方面已經很厲害了，不用上' }, false];
            const cost = TRAIN_COST[n];
            const fd = await b.fundLoad();
            if (fd.coins < cost) return [{ ok: false, why: '帳戶不夠（學費 ' + cost + '）' }, false];
            fd.coins -= cost; fd._why = 'train'; await b.set('fund', fd);
            _leaveSet(s2, slot, day, { k: 'class', skill, cost }, today);
            m.stats = Object.assign({}, m.stats, { [skill]: _clamp(m.stats[skill], 1, 5) + 1 });
            m.train = Object.assign({}, m.train || {}, { [skill]: n + 1 });
            m.wage = (m.wage || 0) + TRAIN_WAGE;
            const when = day === today ? '今天' : day === today + 1 ? '明天' : _md(day);
            _log(s2, b, 'boss', m, when + '去上' + T.name + '（學費 ' + cost + '），回來' + T.note + '，日薪 +' + TRAIN_WAGE, slot);
            return [{ ok: true, line: when + '去上' + T.name + '，回來' + T.note }, true];
        });
    }
    // 過期的應徵者消失，每一位都寫一行（沒面過、面到一半的也算）；徵人頁照這幾行說誰走了（_goneHtml）
    function expire() {
        return _mut(async (s2, b) => {
            const now = Date.now();
            const keep = [];
            for (const a of s2.applicants) {
                if (a.expireAt > now) { keep.push(a); continue; }
                _log(s2, b, 'gone', a, '等不到通知，找到別的工作了');
            }
            const changed = keep.length !== s2.applicants.length;
            s2.applicants = keep;
            return [changed, changed];
        });
    }

    // ── 🗣 兩通模型（副模型，名冊 cafe_hire）：數字只拿來描述行為，不准講出來 ──
    const DESC = {
        acct: ['often guesses wrong when counting stock and money', 'a bit careless with counting', 'counts stock reasonably well', 'careful with numbers', 'very sharp with stock and accounts'],
        hand: ['slow and clumsy behind the counter', 'a little slow', 'works at an ordinary pace', 'quick', 'very quick and nimble'],
        dili: ['often late or skips shifts', 'sometimes late', 'usually on time', 'reliable', 'never misses a shift'],
        sweet: ['never tries to recommend anything', 'rarely recommends anything', 'sometimes suggests another drink', 'good at suggesting things customers end up liking', 'very persuasive with customers'],
        honest: ['makes up experience and lies smoothly', 'exaggerates a lot', 'exaggerates a little', 'mostly honest', 'completely straightforward and admits what they have not done'],
    };
    const _d = (k, v) => DESC[k][_clamp(v, 1, 5) - 1];
    function _truth(a) {
        return '- stock and accounts: ' + _d('acct', a.stats.acct) + '\n- speed: ' + _d('hand', a.stats.hand) + '\n- attendance: ' + _d('dili', a.stats.dili) +
            '\n- selling: ' + _d('sweet', a.stats.sweet) + '\n- honesty: ' + _d('honest', a.stats.honest);
    }
    function _cfg() {
        let config = {};
        const OS = win.OS_SETTINGS || window.OS_SETTINGS;
        if (OS) {
            const sec = OS.getSecondaryConfig ? OS.getSecondaryConfig() : null;
            config = (sec && (sec.key || (sec.useSystemApi && sec.stProfileId))) ? sec : (OS.getConfig ? OS.getConfig() : {});
        }
        config = Object.assign({}, config || {});
        config.route = 'cafe_hire';
        return config;
    }
    function _chat(msgs, label) {
        const api = win.OS_API || window.OS_API;
        if (!api || !api.chat) return Promise.resolve(null);
        return new Promise((res) => {
            try { api.chat(msgs, _cfg(), null, (r) => res(String(r == null ? '' : r)), () => res(null), { task: 'cafe_hire', label, keepCodeFences: true }); }
            catch (e) { res(null); }
        });
    }
    const RESUME_SYS =
        'You write short job applications for people applying to work at a small book café in a fictional city.\n' +
        'Each applicant has visible cards (personality, the experience they claim) and hidden true traits.\n' +
        'Write each application the way the applicant would write about themselves: first person, Traditional Chinese, plain everyday words, 2 to 3 sentences — who they are, what they say they have done, and why they want this job.\n' +
        'Rules:\n' +
        '- Never mention scores, numbers, or the names of the hidden traits.\n' +
        '- Honesty decides how they present themselves: an honest applicant describes the claimed experience modestly and accurately; a dishonest one exaggerates and sounds more capable than they really are.\n' +
        '- Let the personality cards set the tone.\n' +
        '- Do not invent names of other people or real brands.\n' +
        'Output one block per applicant and nothing else:\n' +
        '<applicant id="APPLICANT_ID"><resume>APPLICATION TEXT</resume></applicant>';
    async function _writeResumes(list) {
        const user = '<applicants>\n' + list.map(a =>
            '<applicant id="' + a.id + '">\nname: ' + a.name + '\ngender: ' + (a.gender === 'f' ? 'female' : 'male') +
            '\npersonality cards: ' + a.cards.pers.join('、') + '\nclaimed experience: ' + a.cards.exp + '\nhidden true traits:\n' + _truth(a) + '\n</applicant>').join('\n') + '\n</applicants>';
        const raw = await _chat([{ role: 'system', content: RESUME_SYS }, { role: 'user', content: user }], '書咖應徵者履歷');
        const out = {};
        if (!raw) return out;
        for (const m of raw.matchAll(/<applicant\s+id="([^"]+)"\s*>\s*<resume>([\s\S]*?)<\/resume>\s*<\/applicant>/g)) {
            const text = m[2].replace(/<[^>]+>/g, '').trim().slice(0, 160);
            if (text) out[m[1]] = text;
        }
        return out;
    }
    function _interviewSys(a, hint) {
        return 'You are role-playing ' + a.name + ', a job applicant being interviewed by the owner of a small book café. Stay in character the whole time.\n' +
            '<who>\nname: ' + a.name + '\ngender: ' + (a.gender === 'f' ? 'female' : 'male') + '\npersonality cards: ' + a.cards.pers.join('、') +
            '\nexperience written on the application: ' + a.cards.exp + '\napplication text: ' + (a.resume || _tplResume(a)) + '\n</who>\n' +
            '<truth>\nThese are hidden. Never say these words or any numbers; let them show only through how you answer.\n' + _truth(a) + '\n</truth>\n' +
            'How to answer:\n' +
            '- Answer only the owner\'s latest question, the way ' + a.name + ' would say it out loud: Traditional Chinese, plain everyday words, at most three sentences.\n' +
            '- Stay consistent with the application. If you are dishonest, keep claiming the written experience, but when asked for concrete details you do not really know (exact steps, amounts, how long, what happened at the last job), your answer turns vague, contradicts itself, or changes the subject.\n' +
            '- If you are honest, admit what you have not done.\n' +
            '- Your true traits leak through the details: careless with numbers gives fuzzy answers about counting; often late is vague about schedules; persuasive people naturally pitch themselves.\n' +
            '- No narration, no stage directions, no lists.\n' +
            'After the answer, add one line the café owner would jot in the interview notebook about this answer:\n' +
            '- topic: exactly one of ' + TOPICS.join('、') + ' (備料 = estimating and preparing stock, 出餐 = speed and order accuracy, 出勤 = showing up on time and schedules, 待客 = handling customers and recommending, 經歷 = what they really did at past jobs).' + (hint ? ' This question is about ' + hint + '.' : ' Pick the closest one.') + '\n' +
            '- kind: good = a concrete, believable answer; risk = it contradicts the application or is a clear warning sign; ask = vague, needs a follow-up question.\n' +
            '- The note is Traditional Chinese, at most 20 characters, written from the owner\'s side, based only on what was just said. Never mention scores, numbers from <truth>, or the trait names.\n' +
            'Output exactly:\n<answer>WHAT YOU SAY</answer>\n<note topic="TOPIC" kind="KIND">THE OWNER\'S NOTE</note>';
    }
    // 回 { a, topic, note, kind }；筆記那行沒寫好（主題、記號不在清單裡）就只留回答
    async function _interviewCall(a, q, hint) {
        const msgs = [{ role: 'system', content: _interviewSys(a, hint) }];
        for (const x of (a.interview || [])) { msgs.push({ role: 'user', content: x.q }); msgs.push({ role: 'assistant', content: '<answer>' + x.a + '</answer>' + (x.note && x.topic ? '\n<note topic="' + x.topic + '" kind="' + (x.kind || 'ask') + '">' + x.note + '</note>' : '') }); }
        msgs.push({ role: 'user', content: q });
        const raw = await _chat(msgs, '書咖面試');
        if (!raw) return null;
        return _parseIv(raw);
    }
    function _parseIv(raw) {
        raw = String(raw || '');
        const m = raw.match(/<answer>([\s\S]*?)<\/answer>/);
        const body = m ? m[1] : raw.replace(/<note\b[\s\S]*?<\/note>/gi, '');
        const text = body.replace(/<[^>]+>/g, '').trim().slice(0, 200);
        if (!text) return null;
        const out = { a: text, topic: '', note: '', kind: '' };
        const n = raw.match(/<note\b([^>]*)>([\s\S]*?)<\/note>/i);
        if (n) {
            const topic = (n[1].match(/topic\s*=\s*["“]?([^"”\s>]+)/) || [])[1] || '';
            const kind = (n[1].match(/kind\s*=\s*["“]?([a-z]+)/i) || [])[1] || '';
            const note = n[2].replace(/<[^>]+>/g, '').trim().slice(0, 30);
            if (TOPICS.includes(topic)) out.topic = topic;
            if (note && out.topic) { out.note = note; out.kind = NOTE_KINDS.includes(kind.toLowerCase()) ? kind.toLowerCase() : 'ask'; }
        }
        return out;
    }

    // ── 🖼 員工頁（櫃台窗第七頁）：上面兩班、中間徵人、下面員工日記；面試和打電話在同一個窗裡切換／蓋上來 ──
    // 🚨 素材庫鎖 commit 抓：sound-files 超過 jsDelivr 的 50MB，用 @main 抓「還沒人抓過的圖」會被擋 403（10-13 便服圖、制服圖都遇到），鎖 commit 的網址照常給
    const ASSET_REF = '4fcd96437e54c72dca64ca1cf86ff38428f044b9';
    const LOOK_BASE = 'https://cdn.jsdelivr.net/gh/nancywang3641/sound-files@' + ASSET_REF + '/cafe_guests_v1/';
    const UNI_BASE = 'https://cdn.jsdelivr.net/gh/nancywang3641/sound-files@' + ASSET_REF + '/cafe_staff_v1/';
    // 面試筆記的五個主題，跟看不到的五個本事一一對上（備料＝看帳、出餐＝手腳、出勤＝勤快、待客＝嘴甜、經歷＝誠實）
    const TOPICS = ['備料', '出餐', '出勤', '待客', '經歷'];
    // 建議問題：每個主題一題＋一題追問（序號 2i、2i+1，局外小樣「瀅瀅開店_面試筆記」那十題）；也可以自己打字問
    const IV_QS = [
        '開店前，你怎麼決定備多少料？', '剩半瓶和四分之一瓶牛奶，你怎麼記、誰叫貨？',
        '同時來了五張單，你先做什麼？', '客人突然改甜度，怎麼避免送錯？',
        '早上八點半開店，能固定到嗎？', '第一班車沒趕上，你怎麼辦？',
        '招牌賣完了，你會怎麼跟客人說？', '客人不想換別的，怎麼辦？',
        '上一份工作，哪些事是你親自負責的？', '有帶過新人嗎？排班和對帳誰做？',
    ];
    // 筆記那行前面的記號：勾＝具體說法、問號＝待追問、驚嘆號＝值得核對
    const KIND_IC = { good: 'fa-check', risk: 'fa-exclamation', ask: 'fa-question', unknown: 'fa-minus' };
    const NOTE_KINDS = ['good', 'risk', 'ask'];
    const KIND_ICON = { prep: 'fa-basket-shopping', restock: 'fa-rotate', absent: 'fa-bed', late: 'fa-clock', nopay: 'fa-coins', quit: 'fa-door-open', fire: 'fa-door-open', gone: 'fa-person-walking-arrow-right', declined: 'fa-phone-slash', hire: 'fa-handshake', shift: 'fa-mug-hot', boss: 'fa-user-tie', mgr: 'fa-clipboard-user', rest: 'fa-umbrella-beach', mood: 'fa-face-frown', fridge: 'fa-snowflake', shop: 'fa-broom', pest: 'fa-bug', insp: 'fa-clipboard-check' };
    const _esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function _hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0; return h; }
    function _ensureStyle(doc) {
        if (doc.getElementById('os-cafe-hire-style')) return;
        const st = doc.createElement('style');
        st.id = 'os-cafe-hire-style';
        const looks = LOOKS.f.concat(LOOKS.m).map(l => '.och-pic.och-look-' + l + '{background-image:url("' + LOOK_BASE + l + '.webp");background-size:300% auto;background-position:0 0;}').join('');
        st.textContent =
            '.och-wrap{display:flex;flex-direction:column;gap:2px;}.och-sec{margin-top:12px;}' +
            '.och-slot-main{display:flex;gap:8px;align-items:flex-start;min-width:0;}' +
            '.och-pic{display:block;flex:none;width:54px;height:80px;border-radius:10px;background-color:rgba(186,134,79,.12);background-repeat:no-repeat;}' +
            '.och-pic.och-sm{width:44px;height:64px;}' +
            '.och-pic.och-uni-f{background-image:url("' + UNI_BASE + 'female.webp");background-size:contain;background-position:center bottom;}' +
            '.och-pic.och-uni-m{background-image:url("' + UNI_BASE + 'male.webp");background-size:contain;background-position:center bottom;}' + looks +
            '.och-info{display:flex;flex-direction:column;gap:3px;min-width:0;}' +
            '.och-name{color:#573b26;font-weight:800;font-size:13px;}' +
            '.och-cards{display:flex;flex-wrap:wrap;gap:3px;}.och-card{padding:1px 6px;border-radius:9px;background:#efe3d2;color:#7d5f42;font-size:10px;font-style:normal;}.och-card.och-exp{background:rgba(122,79,45,.12);color:#6d4425;}' +
            '.och-wage{color:#9d6638;font-size:11px;font-weight:700;}' +
            '.och-status{align-self:flex-start;padding:1px 7px;border-radius:8px;font-size:10px;font-weight:700;background:#efe3d2;color:#7d5f42;}.och-status.on{background:rgba(78,139,87,.15);color:#3c6b44;}.och-status.bad{background:rgba(182,80,80,.13);color:#a14444;}.och-status.off{background:rgba(120,110,100,.12);color:#7a7068;}' +
            '.och-fire{align-self:flex-end;background:none;border:none;color:#a58b70;font-size:10px;cursor:pointer;padding:2px 4px;border-radius:6px;}.och-fire:hover{color:#a14444;background:rgba(182,80,80,.08);}' +
            '.och-btn{background:rgba(122,79,45,.08);border:1px solid #c9a476;color:#6d4425;border-radius:8px;padding:5px 10px;cursor:pointer;font-size:11px;font-weight:700;}.och-btn.och-main{background:#7a4f2d;border-color:#6d4425;color:#fff8ed;}.och-btn:disabled{opacity:.45;cursor:default;}' +
            '.och-log{display:flex;gap:7px;align-items:baseline;padding:6px 2px;border-bottom:1px dashed rgba(160,120,80,.2);color:#6a5440;font-size:11.5px;line-height:1.5;}.och-log i{color:#b08a62;width:14px;text-align:center;flex:none;}.och-log.bad i{color:#b65050;}' +
            '.och-log-time{color:#a58b70;font-size:10px;white-space:nowrap;flex:none;}.och-log-none{color:#a58b70;font-size:11px;padding:8px 2px;}' +
            /* 打電話 */
            '.och-call{position:absolute;inset:0;z-index:6;display:flex;align-items:center;justify-content:center;background:rgba(60,40,25,.32);}' +
            '.och-call-card{width:min(290px,86%);box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:9px;padding:16px 14px;background:#fffaf2;border:1px solid #d8c3a1;border-radius:14px;box-shadow:0 12px 30px rgba(69,46,27,.3);text-align:center;color:#4a3828;}' +
            '.och-call-icon{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:#7a4f2d;color:#fff8ed;font-size:18px;}' +
            '.och-call-line{font-size:13px;line-height:1.6;}.och-call-note{color:#8a6a4a;font-size:11px;line-height:1.5;}.och-call-ops{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;}' +
            '@media (prefers-reduced-motion:no-preference){.och-ringing .och-call-icon{animation:och-ring .9s ease-in-out infinite;}}' +
            '@keyframes och-ring{0%,100%{transform:rotate(0)}20%{transform:rotate(-14deg)}40%{transform:rotate(12deg)}60%{transform:rotate(-8deg)}80%{transform:rotate(5deg)}}' +
            /* 🧠 狀態條、老闆按鈕 */
            '.och-bars{display:flex;flex-direction:column;gap:3px;margin-top:2px;}' +
            '.och-bar{display:grid;grid-template-columns:28px minmax(0,1fr) 22px;align-items:center;gap:5px;color:#8a6a4a;font-size:10px;}' +
            '.och-bar-track{height:6px;border-radius:4px;background:rgba(160,120,80,.16);overflow:hidden;}.och-bar-fill{display:block;height:100%;border-radius:4px;background:#b08a62;}' +
            '.och-bar-fill.lo{background:#c46a5a;}.och-bar-fill.hi{background:#6f9a5c;}.och-bar-num{text-align:right;color:#7d5f42;}' +
            '.och-mems{display:flex;flex-wrap:wrap;gap:3px;}.och-mem{padding:1px 6px;border-radius:9px;background:rgba(122,79,45,.08);color:#8a6a4a;font-size:10px;}' +
            '.och-boss{display:flex;flex-wrap:wrap;gap:4px;padding-top:6px;border-top:1px dashed rgba(160,120,80,.25);}' +
            '.och-boss button{flex:1 1 auto;min-width:0;background:rgba(122,79,45,.06);border:1px solid #d8c3a1;color:#6d4425;border-radius:8px;padding:4px 6px;cursor:pointer;font-size:10.5px;font-weight:700;white-space:nowrap;}.och-boss button:hover{background:#f6ead8;}.och-boss button:disabled{opacity:.4;cursor:default;}' +
            '.och-plan{display:flex;flex-direction:column;gap:6px;padding:9px 10px;border:1px solid rgba(194,164,124,.56);border-radius:12px;background:rgba(255,253,248,.72);}' +
            '.och-plan-h{font-size:10.5px;font-weight:800;color:#8a6a4a;letter-spacing:.04em;margin-top:2px;}' +
            '.och-plan-row{display:flex;align-items:center;gap:8px;min-width:0;}.och-plan-row>i{width:18px;text-align:center;color:#a9744a;}.och-plan-row.on>i{color:#4e8155;}' +
            '.och-plan-main{display:flex;flex-direction:column;min-width:0;flex:1;}.och-plan-main b{font-size:12px;color:#5a4030;}.och-plan-main small{font-size:10.5px;color:#8a6a4a;line-height:1.4;}' +
            '.och-plan-btn{flex-shrink:0;background:#fff;border:1px solid #d8c3a1;color:#6d4425;border-radius:8px;padding:5px 9px;cursor:pointer;font-size:11px;font-weight:800;white-space:nowrap;}.och-plan-btn:hover{background:#f6ead8;}.och-plan-btn:disabled{opacity:.45;cursor:default;}' +
            '.och-shop{display:flex;flex-wrap:wrap;gap:6px 12px;padding:8px 10px;border-radius:10px;background:rgba(186,134,79,.08);color:#6d4425;font-size:11.5px;margin-bottom:8px;}.och-shop b{font-weight:800;}' +
            '.och-hyg{align-items:center;}.och-red{color:#a14444;font-weight:700;}.och-clean{margin-left:auto;background:#fff;border:1px solid #d8c3a1;color:#6d4425;border-radius:8px;padding:4px 10px;cursor:pointer;font-size:11px;font-weight:800;white-space:nowrap;}.och-clean:hover{background:#f6ead8;}.och-clean:disabled{opacity:.45;cursor:default;}' +
            '.och-pic.has-ember{background-image:none!important;display:grid;place-items:end center;overflow:hidden;}.och-pic.has-ember>svg{display:block;width:100%;height:100%;}' +
            '';
        doc.head.appendChild(st);
    }
    function _registerHelp() {
        const A = win.AUI || window.AUI;
        if (!A || !A.registerHelp || _registerHelp.done) return;
        _registerHelp.done = true;
        A.registerHelp({ cafe_crew: { title: '員工', body:
            '新開的店要先成交一筆、書咖帳戶存到 ' + HIRE_UNLOCK.coins + ' 元，才能開始徵人；開放之後就一直開著。\n' +
            '貼一張徵人啟事要花 ' + AD_COST + '，' + AD_HOURS + ' 小時後會來 ' + APPLY_N + ' 位應徵者，每位都會交一份履歷。\n' +
            '可以約面試：直接點建議問題，或自己打字，最多問 ' + ASK_MAX + ' 句。每問一句會用到一次額度（對應設置裡「書咖應聘」那一列）；履歷則是一批一起產生，只算一次。每句回答會順便在筆記本記一行（備料、出餐、出勤、待客、經歷），可以星號標記、寫自己的評語、攤開幾個人比較。\n' +
            '每個人都有一些當下看不到的本事：備料準不準、手腳快不快、會不會請假（第一班一定準時到）、會不會推銷、說話老不老實。履歷和面試只是他自己說的，要真正上班之後才看得出來。\n' +
            '想錄取就按「打電話錄取」，並選擇早班或晚班（早晚班都有人時可以再請一位機動）。面試結束後一天內打去，對方一定會來；拖太久，好的人可能已經去別家了。若一直不打，' + KEEP_DAYS + ' 天後他會自己去找別的工作。面試筆記會跟著錄取的人，之後在班表點他可以回看。\n' +
            '排班：班表一次看一週，點日子、點班次可以排放假或上課。排班方針決定缺班時怎麼補：均衡排班＝機動代班、兩班都缺時小機顧另一班；省錢優先＝機動不來、缺班交給小機；服務優先＝週五到週日晚班機動一起顧；培養新人＝週一三五早班機動跟著學備料。小機補位要先在下面「店員」挑一位值班，沒挑就是沒人顧。機動照上班的班數領薪水。\n' +
            '早班 08:30 上班，會先看前幾天賣得怎樣，再把當天的材料備好；晚班 15:30 上班，會先看還剩多少再補。哪一杯在他班上賣完了，過一陣子他就會再補一些。備料一天最多只用掉帳戶裡的一半。\n' +
            '薪水會在他上班時從書咖帳戶支付。若那天付不出薪水，他就不會來；連續 ' + 3 + ' 天沒領到，他就會辭職。\n' +
            '你自己在菜單頁備好的材料，一樣要等到下一次 9 點開店才會上架。\n\n' +
            '店員有個性和三個會變的狀態：體力（連上三天開始累，放假一天回滿）、心情、對妳的好感。每班他會自己挑事做：招呼客人、推薦、整理店裡、跟熟客聊天，偷懶的會滑手機、坐著喘氣。\n' +
            '每班有一個服務分：嘴甜、心情好、有精神就高。服務分高，客人付得多、比較常回來、書咖人氣往上；被客人看到滑手機，服務分和人氣會掉。早班看手腳快不快，晚班看嘴甜。\n' +
            '沒人在班（沒雇人、請假、放假）時，一半客人看沒人顧就走了，留下的也少付一成，人氣每班 −3，賣完也沒人補。「人手・排班」下面挑一位店員值班顧店，就不會被扣。\n' +
            '按鈕：誇獎、請他吃（花 ' + TREAT_COST + '）、加薪、扣薪、責備、放假一天，每顆每人一天按一次。薪水分低、平、高：給得低好感每天掉，給得高要多花錢。好感太低又心情差，他會說不想做，再不理他就辭職；誇獎或加薪可以留住他。\n\n' +
            '店況：客人坐過、每天打烊，店裡都會變髒；在班的店員客人一走就會收桌（越勤快收得越乾淨），下班前會收拾一次，也會自己挑時間擦桌、整理書櫃（越髒越會去擦）；小機值班每天打烊會順手掃一次。太髒服務分會掉、客人心情變差；髒度 60 以上，晚上可能跑出老鼠或蟑螂，客人看到多半直接走，要連幾天保持乾淨才會搬走。\n' +
            '備的料放滿兩天就過期，要有人倒掉：店員備料時會看一眼冰箱，也會挑時間清冰箱。沒倒掉的話，偶爾會被拿去用，客人回家吃壞肚子。\n' +
            '客人等太久會抱怨（嘴甜的店員安撫得了），再久就走掉，之後一陣子比較少來；心情好的會多點一份、說很喜歡這裡（店員會記得）。\n' +
            '一週內客訴（等太久走掉、看到蟲鼠、吃壞肚子、嫌髒）累積 4 件，衛生局一兩天內會來檢查；平常也偶爾突然抽查。乾淨＝人氣 +5；有點髒或冰箱有過期的料＝警告罰 ' + HYG.fineWarn + '；有蟲鼠、很髒或有人吃壞肚子＝不合格罰 ' + HYG.fineFail + '，隔天停業整頓一天（不營業，店裡照舊，要自己找人打掃）。\n' +
            '不想等店員慢慢清，可以按「叫清潔公司」：' + HYG.cleanCost + '，有蟲鼠多 ' + HYG.pestCost + '，店裡、冰箱、蟲鼠一次處理好。\n\n' +
            '上課：送店員去上出餐課、備料課或待客課，那天他請假去上課，回來那項本事變好、日薪 +' + TRAIN_WAGE + '。同一門課學費 ' + TRAIN_COST.join('、') + '，最多上三次；已經很厲害的老師會說不用上。上過課的人，每週有機會被別家挖走：對妳的好感 70 以上不會走，40 以下最容易走，上越多堂越搶手。\n' +
            '經營：設備（大冰箱讓料多放一天、咖啡機讓補貨和出餐更快、裝潢讓店裡比較不容易髒）買了就一直在；這週的店內活動三選一，每週一換；清潔合約一週一簽，簽著的天數每天打烊有人來掃、清冰箱（蟲鼠還是要叫清潔公司）。' } });
    }
    function _picCls(x, uniform) { return uniform ? 'och-uni-' + (x.gender === 'm' ? 'm' : 'f') : 'och-look-' + x.look; }
    // 🫧 跟大廳同一個小人：衣櫥拿得到（lobby_ember.js）就換成衣櫥畫的正面一格——上班的員工＝大廳櫃檯後面那兩位店員（staff-female／staff-male），
    //   應徵者＝他自己那套衣服（look 就是衣櫥的常客長相）。拿不到衣櫥（網頁版、朋友的酒館）留著底下那張舊的靜態圖，不會空白。
    //   畫好的 SVG 字串記住：每分鐘補算重畫時直接放回去，不先閃一下舊圖；同一個長相整個書咖只跟衣櫥要一次
    const _emberSvg = new Map(), _emberDone = new Map();
    function _emberIdOf(x, uniform) { return uniform ? (x.gender === 'm' ? 'staff-male' : 'staff-female') : (x.look || ''); }
    function _picHtml(x, uniform, extra) {
        const id = _emberIdOf(x, uniform), svg = id ? _emberDone.get(id) : '';
        return '<span class="och-pic' + (extra ? ' ' + extra : '') + ' ' + _picCls(x, uniform) + (svg ? ' has-ember' : '') + '"' + (id ? ' data-ember="' + _esc(id) + '"' : '') + '>' + (svg || '') + '</span>';
    }
    function _emberFace(id) {
        const E = win.LobbyEmber || window.LobbyEmber;
        if (!id || !E || !E.look) return Promise.resolve('');
        let p = _emberSvg.get(id);
        if (!p) {
            p = Promise.resolve(E.look(id)).then(v => {
                let svg = '';
                try { svg = v && v.c ? v.c.frame({ view: 'front', t: 0, motion: 'idle', expr: 'calm' }) : ''; } catch (e) { svg = ''; }
                if (svg) _emberDone.set(id, svg); else _emberSvg.delete(id);   // 沒做成（衣櫥正忙）不記，下次再要
                return svg;
            }, () => { _emberSvg.delete(id); return ''; });
            _emberSvg.set(id, p);
        }
        return p;
    }
    function _paintEmber(root) {
        if (!root || !root.querySelectorAll) return;
        root.querySelectorAll('.och-pic[data-ember]:not(.has-ember)').forEach(el => {
            const id = el.dataset.ember;
            _emberFace(id).then(svg => {
                if (!svg || !el.isConnected || el.classList.contains('has-ember')) return;
                el.innerHTML = _emberDone.get(id) || svg;
                el.classList.add('has-ember');
                // 衣櫥那格四周留很多空（給動作、桌椅的位置）：第一次放進畫面時量一下人在哪，框貼著人裁，記住裁好的那份
                const sv = el.querySelector('svg');
                if (!sv || sv.dataset.fit) return;
                try {
                    const bb = sv.getBBox();
                    if (bb.width > 0 && bb.height > 0) {
                        const pad = Math.max(bb.width, bb.height) * 0.04;
                        sv.setAttribute('viewBox', (bb.x - pad) + ' ' + (bb.y - pad) + ' ' + (bb.width + pad * 2) + ' ' + (bb.height + pad * 2));
                        sv.setAttribute('preserveAspectRatio', 'xMidYMax meet');
                        sv.dataset.fit = '1';
                        _emberDone.set(id, sv.outerHTML);
                    }
                } catch (e) {}
            });
        });
    }
    function _cardsHtml(x) { return '<span class="och-cards">' + (x.cards.pers || []).map(p => '<i class="och-card">' + _esc(p) + '</i>').join('') + '<i class="och-card och-exp">' + _esc(x.cards.exp) + '</i></span>'; }
    // 這位今天在哪（班表的人那頁用）：本人那班、機動代班／支援、放假、上課
    function _statusOf(s2, slot, m, b) {
        const now = Date.now(), today = b.dayNum(now), min = b.minOf(now);
        if (m.startDay > today) return { cls: '', text: '明天開始' };
        const off = _offKind(s2, slot, today) || (m.offDay === today ? 'rest' : '');
        if (off) return { cls: 'off', text: off === 'class' ? '今天去上課' : '今天放假' };
        const duty = s2.duty || {};
        for (const k of ['am', 'pm']) for (const key of [today + ':' + k, today + ':' + k + '+']) {
            const d = duty[key];
            if (!d || d.sid !== m.sid) continue;
            const what = slot === 'fl' ? (key.endsWith('+') ? '支援' : '代') + SHIFT[k].label : '';
            if (d.off === 'absent') return { cls: 'off', text: '今天請假' };
            if (d.off === 'nopay') return { cls: 'bad', text: '沒領到薪水，今天沒來' };
            if (d.off) continue;
            if (min >= d.from && min < d.to) return { cls: 'on', text: what ? what + '・上班中' : '上班中' };
            if (min < d.from) return { cls: 'bad', text: '遲到，' + _hm(d.from) + ' 才到' };
            if (min >= d.to) return { cls: 'off', text: what ? '今天' + what + '・下班了' : '下班了' };
        }
        if (slot === 'fl') {
            const p = dayPlan(s2.slots, s2.plan, today, false, s2.duty);
            return p.fl ? { cls: '', text: '今天' + (p[p.fl].extra ? '支援' : '代') + SHIFT[p.fl].label + ' ' + _hm(SHIFT[p.fl].start) } : { cls: 'off', text: '今天沒排班' };
        }
        if (min >= SHIFT[slot].end) return { cls: 'off', text: '下班了' };
        return { cls: '', text: _hm(SHIFT[slot].start) + ' 上班' };
    }
    const _tierPay = (m) => { const NB = _brain(); if (!NB) return m.wage; const c = NB.normCard(m.brain, m.stats, _hash(String(m.sid))); return Math.round(m.wage * ((NB.TIERS[c.tier] || NB.TIERS.mid).pay)); };
    const _slotTime = (slot) => SHIFT[slot] ? _hm(SHIFT[slot].start) + ' – ' + _hm(SHIFT[slot].end) : '照排班代班、支援';
    // 班表裡點一位店員：狀態、老闆按鈕、上課、回看面試、辭退（以前「班表」那兩張卡的內容，搬到第二層）
    function _personHtml(s2, slot, b) {
        const m = s2.slots[slot];
        if (!m) return '';
        const st = _statusOf(s2, slot, m, b);
        const NB = _brain();
        const c = NB ? NB.normCard(m.brain, m.stats, _hash(String(m.sid))) : null;
        const v = c ? NB.view(c) : null;
        const bar = (lab2, n) => '<span class="och-bar">' + lab2 + '<span class="och-bar-track"><span class="och-bar-fill och-w' + _clamp(Math.round(n / 10), 0, 10) + (n < 30 ? ' lo' : n >= 70 ? ' hi' : '') + '"></span></span><span class="och-bar-num">' + n + '</span></span>';
        const today = b.dayNum(Date.now()), bl = m.bossLog || {};
        const bossBtn = (act, icon, label) => '<button type="button" data-boss="' + act + '" data-slot="' + slot + '"' + (bl[act] === today ? ' disabled' : '') + '><i class="fa-solid ' + icon + '"></i> ' + label + '</button>';
        const persChip = v && !(m.cards.pers || []).includes(v.pers) ? '<i class="och-card">' + _esc(v.pers) + '</i>' : '';
        return '<div class="och-person"><div class="och-slot-main">' + _picHtml(m, true, 'och-sm') +
            '<div class="och-info"><b class="och-name">' + _esc(m.name) + '　' + SLOT_LABEL[slot] + '</b>' + (persChip ? '<span class="och-cards">' + persChip + '</span>' : '') + _cardsHtml(m) +
            '<span class="och-wage">' + _slotTime(slot) + '・日薪 ' + _tierPay(m) + (v ? '（薪水' + v.tier + '）' : '') + '</span>' +
            '<span class="och-chips"><span class="och-status ' + st.cls + '">' + st.text + '</span>' + (m.unpaid ? '<span class="och-status bad">欠薪 ' + m.unpaid + ' 天</span>' : '') +
            (v && v.quitWarn ? '<span class="och-status bad">說不想做了</span>' : '') + '</span></div></div>' +
            (v ? '<div class="och-bars">' + bar('體力', v.sta) + bar('心情', v.mood) + bar('好感', v.fav) + '</div>' +
                (v.mem.length ? '<span class="och-mems">' + v.mem.map(x => '<i class="och-mem">記得：' + _esc(x.name) + '（' + x.left + ' 天）</i>').join('') + '</span>' : '') +
                '<div class="och-boss">' + bossBtn('praise', 'fa-thumbs-up', '誇獎') + bossBtn('treat', 'fa-cookie-bite', '請吃') + bossBtn('raise', 'fa-arrow-up', '加薪') +
                bossBtn('cut', 'fa-arrow-down', '扣薪') + bossBtn('scold', 'fa-bullhorn', '責備') + '</div>' : '') +
            '<div class="och-person-ops">' + (m.iv ? '<button type="button" class="och-btn" data-pp="review"><i class="fa-solid fa-book-open"></i> 回看面試</button>' : '') +
            '<button type="button" class="och-fire" data-slot="' + slot + '"><i class="fa-solid fa-door-open"></i> 辭退</button></div></div>';
    }
    // 人那頁的按鈕（誇獎…辭退）：做完叫 done() 重畫
    function _bindPerson(root, slot, done) {
        const A = win.AUI || window.AUI, b = _B();
        root.querySelectorAll('[data-boss]').forEach(btn => btn.addEventListener('click', async () => {
            const act = btn.dataset.boss, s2 = await get(), m = s2.slots[slot];
            if (!m) return;
            if (act === 'cut' || act === 'scold') {
                const ok = A && A.confirm ? await A.confirm((act === 'cut' ? '要扣' + m.name + '的薪水嗎？他的好感會掉很多，可能會想走。' : '要罵' + m.name + '一頓嗎？心情和好感會掉。'), { title: act === 'cut' ? '扣薪' : '責備' }) : true;
                if (!ok) return;
            }
            btn.disabled = true;
            const r = await bossAct(slot, act);
            if (A && A.toast) A.toast(r && r.ok ? m.name + r.line : ((r && r.why) || '沒按成'));
            try { b && b.refreshStats && b.refreshStats(); } catch (er) {}
            done();
        }));
        root.querySelector('.och-fire')?.addEventListener('click', async () => {
            const s2 = await get(), m = s2.slots[slot];
            if (!m) return;
            const ok = A && A.confirm ? await A.confirm('辭退' + m.name + '？' + SLOT_LABEL[slot] + '會空出來。', { title: '辭退', okText: '辭退' }) : true;
            if (!ok) return;
            await fire(slot);
            done(true);
        });
    }
    function _daysLeft(t) { return Math.max(1, Math.ceil((t - Date.now()) / DAY_MS)); }
    function _logHtml(x, b) {
        const d = new Date((x.day * DAY_MS) + new Date().getTimezoneOffset() * 60000);
        const md = (d.getMonth() + 1) + '/' + d.getDate();
        const bad = ['nopay', 'quit', 'absent', 'late', 'gone', 'declined', 'pest'].includes(x.kind) || (x.kind === 'insp' && /不合格|警告|客訴/.test(x.text || ''));
        return '<div class="och-log' + (bad ? ' bad' : '') + '"><span class="och-log-time">' + md + ' ' + _hm(x.t || 0) + '</span><i class="fa-solid ' + (KIND_ICON[x.kind] || 'fa-circle') + '"></i>' +
            '<span><b>' + _esc(x.name) + '</b> ' + _esc(x.text) + '</span></div>';
    }

    // ── 📒 徵人頁＝第二章（解鎖、貼啟事、等履歷）＋面試筆記本 ──
    //   局外小樣「瀅瀅開店_第二章徵人」「瀅瀅開店_面試筆記」（交件資料夾）的台詞、步驟、版面照搬；
    //   正式版保留原本的 AI 自由問答（每問一通 cafe_hire、最多 ASK_MAX 句）和錄取期限（面完一天內一定來、KEEP_DAYS 天過期）。
    //   筆記只寫玩家看過的履歷和回答：同一通面試回覆順便帶回一行摘要（<note>），沒帶到就只留原話，不另外叫模型。
    let _nb = null;   // 筆記本開著哪一頁：{ scr, id（應徵者）, slot（錄取的那位）, focus（問答序號）, pick（打電話選的班）, pend（等回答的那句）, from（'team'＝從班表打開） }
    let _renderSeq = 0;   // 每次重畫一個號碼：等存檔／等模型回來時她可能已經切頁、開了面試、或又重畫了一次，舊的那次就別寫畫面
    let _listY = 0;       // 名單那格捲到哪
    function _crewTabOn(body) { const w = body.closest && body.closest('.oc-win'); const on = w && w.querySelector('.oc-tab.on'); return !on || on.dataset.tab === 'crew'; }
    const _zhCoins = (n) => (n % 100 === 0 && n / 100 >= 1 && n / 100 <= 9 ? ['', '一', '兩', '三', '四', '五', '六', '七', '八', '九'][n / 100] + '百元' : n + ' 元');
    const ZH_N = ['零', '一', '兩', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
    // 13:00 → 下午一點（瀅瀅講時間的說法）
    function _zhTime(min) {
        const h = Math.floor(min / 60) % 24, mi = min % 60;
        const per = h < 5 ? '凌晨' : h < 12 ? '上午' : h === 12 ? '中午' : h < 18 ? '下午' : '晚上';
        return per + ZH_N[h % 12 || 12] + '點' + (mi === 30 ? '半' : mi ? ' ' + mi + ' 分' : '');
    }
    const _him = (x) => x && x.gender === 'f' ? '她' : '他';
    const _kindIcon = (k) => KIND_IC[k] || KIND_IC.unknown;
    function _mark(kind, text) { return '<span class="och-mark ' + (kind || 'unknown') + '"><i class="fa-solid ' + _kindIcon(kind) + '"></i>' + _esc(text) + '</span>'; }
    function _dayLine(fund, b) { const now = Date.now(), day = b.dayNum(now); return '第 ' + Math.max(1, day - ((fund && fund.openDay) != null ? fund.openDay : day) + 1) + ' 天 · ' + _hm(b.minOf(now)); }
    function _phead(title, icon, right) { return '<div class="och-phead"><b><i class="fa-solid ' + icon + '"></i> ' + title + '</b><small>' + _esc(right) + '</small></div>'; }
    function _people(looks) { return '<div class="och-people">' + looks.map(l => _picHtml({ look: l }, false, 'och-ppl')).join('') + '</div>'; }
    function _poster(motto, title, desc, btns, people) {
        return '<div class="och-poster"><span class="och-motto">' + motto + '</span>' + (people || '') + '<h3>' + title + '</h3><p>' + desc + '</p>' + (btns ? '<div class="och-poster-ops">' + btns + '</div>' : '') + '</div>';
    }
    // 窗底的瀅瀅（第二章才在）：表情 0 招呼、1 提醒、2 擔心、3 開心；step 第幾步（共 6 步）
    function _ying(face, msg, step, label) {
        return '<div class="och-ying"><span class="och-ying-face och-face' + face + '" role="img" aria-label="瀅瀅"></span>' +
            '<div class="och-ying-bub"><b class="och-ying-name"><i class="fa-solid fa-star"></i> 瀅瀅</b><p>' + msg + '</p>' +
            '<span class="och-ying-meter"><span class="och-m' + step + '"></span></span>' +
            '<div class="och-ying-foot"><small>' + label + '<span class="och-ying-num">' + step + ' / 6</span></small><button type="button" class="och-ying-next" data-hg="fold">先收起 <i class="fa-solid fa-chevron-down"></i></button></div></div></div>';
    }
    const _yingResume = () => '<button type="button" class="och-ying-resume" data-hg="resume"><i class="fa-solid fa-comment-dots"></i> 找瀅瀅</button>';
    // 頂列：返回（左）、標題、右邊一顆（比較）；每一頁同一套
    function _nbTop(back, title, right) {
        return '<div class="och-nbtop">' + (back ? '<button type="button" class="och-nbback" data-nb="' + back[0] + '"><i class="fa-solid fa-chevron-left"></i> ' + back[1] + '</button>' : '<span class="och-nbback"></span>') +
            '<b>' + title + '</b>' + (right || '<span class="och-nbside"></span>') + '</div>';
    }
    const _acts = (...btns) => { const h = btns.filter(Boolean).join(''); return h ? '<div class="och-acts">' + h + '</div>' : ''; };
    const _B2 = (act, html, cls, extra) => '<button type="button" class="' + (cls || '') + '" data-nb="' + act + '"' + (extra || '') + '>' + html + '</button>';
    // 每個主題最新的那一筆
    function _clueOf(iv, topic) {
        let rec = null, idx = -1;
        (iv || []).forEach((r, i) => { if (r && r.topic === topic) { rec = r; idx = i; } });
        return rec ? { rec, idx } : null;
    }
    function _clueHtml(iv, topic, short, who) {
        const c = _clueOf(iv, topic);
        if (!c) return _mark('unknown', short ? '未問' : '還沒問到');
        return '<button type="button" class="och-evid" data-nb="read" data-i="' + c.idx + '"' + (who ? ' data-id="' + _esc(who) + '"' : '') + '>' +
            (c.rec.note ? _mark(c.rec.kind, c.rec.note) : _mark('ask', short ? '看原話' : '有問答，看原話')) + '</button>';
    }
    function _mastHtml(x, uniform, canPin) {
        return '<div class="och-mast">' + _picHtml(x, uniform, 'och-wk') + '<div><h3>' + _esc(x.name) + '</h3><small>' + _esc(x.cards.exp) + ' · <span class="och-nowrap">日薪 ' + x.wage + ' 元</span></small></div>' +
            (canPin ? '<button type="button" class="och-pin' + (x.star ? ' on' : '') + '" data-nb="pin" aria-label="標記候選人"><i class="fa-' + (x.star ? 'solid' : 'regular') + ' fa-star"></i></button>'
                : (x.star ? '<span class="och-pin on"><i class="fa-solid fa-star"></i></span>' : '')) + '</div>';
    }
    function _notesHtml(x, editable) {
        const iv = x.interview || [];
        return '<div class="och-noterows">' + TOPICS.map(t => '<div><b>' + t + '</b>' + _clueHtml(iv, t) + '</div>').join('') + '</div>' +
            (editable ? '<label class="och-memo">我的評語<input autocomplete="off" class="och-memo-in" maxlength="60" placeholder="留一句自己的判斷…" value="' + _esc(x.memo || '') + '"></label>'
                : (x.memo ? '<div class="och-memo">我的評語<p>' + _esc(x.memo) + '</p></div>' : ''));
    }
    function _recHtml(x, r, i, focus) {
        return '<article class="och-rec' + (focus === i ? ' och-hl' : '') + '" data-rec="' + i + '"><div class="och-qline">' + _esc(r.q) + '</div><p><b>' + _esc(x.name) + '：</b>' + _esc(r.a) + '</p>' +
            (r.note ? _mark(r.kind, r.note) : r.topic ? _mark('unknown', r.topic + '・沒有摘要') : '') + '</article>';
    }
    function _statusIv(a) {
        const n = (a.interview || []).length;
        return (a.state === 'waiting' ? '等通知' : n ? '面試中' : '未面試') + ' · ' + _daysLeft(a.expireAt) + ' 天';
    }
    function _lastLine(a) {
        const iv = a.interview || [];
        for (let i = iv.length - 1; i >= 0; i--) if (iv[i].note) return iv[i].note;
        return (a.cards.pers || []).join(' · ');
    }
    // 瀅瀅的小紙條：履歷寫得最厲害、還沒問過的那位
    function _tipFor(aps) {
        const cand = aps.filter(a => a.claim >= 3 && !(a.interview || []).length).sort((x, y) => y.claim - x.claim)[0];
        if (cand) return '履歷寫「' + _esc(cand.cards.exp) + '」呀……要不要問問，' + _him(cand) + '以前怎麼算每天的備料量？';
        return ZH_N[Math.min(aps.length, 12)] + '份履歷都到了。點一位看看，<b>看履歷不會直接錄取</b>喔。';
    }
    function _sugKs(x) {
        const iv = x.interview || [], asked = new Set(iv.filter(r => r.k != null).map(r => r.k));
        const lastK = iv.length ? iv[iv.length - 1].k : null;
        return TOPICS.map((_, i) => asked.has(2 * i) ? 2 * i + 1 : 2 * i).filter(k => !asked.has(k)).sort((a, b) => Number(b === lastK + 1) - Number(a === lastK + 1));
    }
    const _freeSlots = (s2) => ['am', 'pm'].filter(k => !s2.slots[k]).concat(s2.slots.am && s2.slots.pm && !s2.slots.fl ? ['fl'] : []);
    function _whenOf(slot, b) { const now = Date.now(), today = b.dayNum(now), d = b.minOf(now) < _slotStart(slot) ? today : today + 1; return (d === today ? '今天 ' : '明天 ') + _hm(_slotStart(slot)); }
    async function _minderName() {
        const S = win.OS_CAFE_STAFF || window.OS_CAFE_STAFF;
        try { const st = S && S.get ? await S.get() : null; return st && st.on && st.pick ? (st.pick.name || '小機') : ''; } catch (e) { return ''; }
    }
    // 第一班那天的值班日記（日記只留最近 60 筆：第一次看到就記在他的筆記上）
    function _firstShift(s2, m) {
        if (m.iv && m.iv.first) return m.iv.first;
        const mine = (s2.diary || []).filter(x => x && x.sid === m.sid && x.kind !== 'hire' && x.kind !== 'boss' && x.kind !== 'mgr');
        const worked = mine.filter(x => /^(prep|restock|shift|late|fridge)$/.test(x.kind));   // 真的有來上班的那幾天（放假、請假那天不算）
        if (!worked.length) return null;
        const day = Math.min(...worked.map(x => x.day));
        if (day >= _B().dayNum(Date.now()) && !mine.some(x => x.kind === 'shift')) return null;   // 第一班還沒下班
        return { day, lines: mine.filter(x => x.day === day).sort((p, q) => (p.t || 0) - (q.t || 0)).map(x => _hm(x.t || 0) + ' ' + x.text) };
    }

    async function renderTab(body, part) {
        const doc = body.ownerDocument || win.document;
        _ensureStyle(doc); _registerHelp();
        part = part || (body.dataset && body.dataset.crewPart) || '';
        if (part && body.dataset) body.dataset.crewPart = part;
        if (!part) part = 'hire';
        const my = ++_renderSeq;
        const mine = () => my === _renderSeq && body.isConnected && _crewTabOn(body);
        if (_nb && _nb.scr && ((part === 'hire' && _nb.from !== 'team') || (part === 'team' && _nb.from === 'team'))) return _nbRender(body, my);
        const keepY = body.scrollTop;
        try { await expire(); } catch (e) {}
        let s2 = await get();
        const b = _B();
        const A = win.AUI || window.AUI;
        if (part === 'hire') {
            const u = await unlockCheck().catch(() => ({ unlocked: false }));
            s2 = await get();
            if (u.unlocked && s2.ad && s2.ad.readyAt <= Date.now()) {
                if (mine() && !s2.applicants.length) body.innerHTML = '<div class="och-wait">' + _seek() + '應徵者來了，正在看履歷…</div>';
                let came = false;
                try { came = await arrive(); } catch (e) { console.warn('[CafeHire] 應徵者沒進來', e); }
                if (came && !mine() && body.isConnected && !_nb && _crewTabOn(body)) return renderTab(body, part);
                s2 = await get();
            }
            if (s2.unread) { try { await _mut(async (x) => { x.unread = false; return [true, true]; }); } catch (e) {} }
            if (!mine() || (_nb && _nb.scr)) return;
            const fund = await ((win.OS_CAFE || window.OS_CAFE)?.getFund?.() || Promise.resolve(null)).catch(() => null);
            if (!mine()) return;
            if (!u.unlocked) body.innerHTML = _lockedHtml(u.facts || {});
            else if (s2.applicants.length) {
                body.innerHTML = _listHtml(s2, b);
                // 名單每分鐘會跟著補算重畫一次：捲到哪記住，重畫後放回去
                const pg = body.querySelector('.och-nbpage');
                if (pg) { pg.scrollTop = _listY; pg.addEventListener('scroll', () => { _listY = pg.scrollTop; }, { passive: true }); }
            }
            else body.innerHTML = _chapterHtml(s2, b, fund);
            _paintEmber(body);
            body.scrollTop = keepY;
            body.onclick = (e) => _onHire(e, body);
            body.oninput = null;
            return;
        }
        if (s2.unread && part === 'log') { try { await _mut(async (x) => { x.unread = false; return [true, true]; }); } catch (e) {} }
        if (part === 'team') {
            const SH = win.OS_CAFE_SHIFT || window.OS_CAFE_SHIFT;
            if (!mine()) return;
            if (s2.slots.am || s2.slots.pm || s2.slots.fl) {
                if (SH && SH.render) return SH.render(body, { s2, b, mine, rerender: () => renderTab(body, part) });
                body.innerHTML = '<div class="oc-empty"><i class="fa-solid fa-calendar-week"></i>班表還沒準備好，等一下再來看。</div>';
                return;
            }
            // 還沒雇人：只有自己和小機（下面那塊「店員」）；解鎖了給一顆去徵人
            const un = !!(s2.unlock || _legacy(s2));
            body.innerHTML = un ? '<div class="och-noteam"><i class="fa-solid fa-calendar-week"></i><span>還沒有店員。請到第一位夥伴，這裡會排出一週班表。</span><button type="button" class="och-btn och-main" data-go="hire">去徵人</button></div>' : '';
            body.querySelector('[data-go="hire"]')?.addEventListener('click', () => { const bb = _B(); bb && bb.openTab && bb.openTab('crew', 'hire'); });
            return;
        }
        // 店況：人氣與服務分、衛生、經營、員工日記
        let shopHtml = '', hygHtml = '';
        try {
            const shop = b && b.get ? await b.get('shop', null) : null;
            if (shop) {
                const last = (shop.shifts || [])[0];
                const nobodyNow = !s2.slots.am && !s2.slots.pm && !s2.slots.fl;
                shopHtml = '<div class="och-shop"><span>書咖人氣 <b>' + (shop.popularity || 0) + '</b></span>' +
                    (shop.qAvg != null ? '<span>最近的服務分 <b>' + Math.round(shop.qAvg) + '</b></span>' : '') +
                    (last ? '<span>上一班 ' + (last.slot === 'am' ? '早班' : '晚班') + '：' + (last.who === 'minder' ? '小機值班' : last.who ? _esc(last.who) + ' 服務分 ' + last.q : '沒人顧') + '，人氣 ' + (last.pop >= 0 ? '+' : '') + last.pop + '</span>' : '') +
                    (nobodyNow ? '<span class="och-red">現在沒雇人：沒人顧的班客人一半會走、人氣每班 −3</span>' : '') + '</div>';
                const h = hygNorm(shop.hyg), today = b.dayNum(Date.now());
                const nC = h.complaints.filter(c => c.day > today - HYG.keep).reduce((a, c) => a + (c.w || 1), 0);
                const cost = HYG.cleanCost + (h.pest ? HYG.pestCost : 0);
                const red = (t) => '<span class="och-red">' + t + '</span>';
                hygHtml = '<div class="och-shop och-hyg"><span>店裡 <b>' + hygLabel(h.dirt) + '</b>（髒度 ' + Math.round(h.dirt) + '）</span>' +
                    (h.pest ? red('<i class="fa-solid fa-bug"></i> 有' + PEST[h.pest]) : '') +
                    (h.stale.length ? red('冰箱有 ' + new Set(h.stale.map(x => x.id)).size + ' 樣過期的料還沒倒') : '') +
                    (nC ? (nC >= HYG.complainN ? red('這週客訴 ' + nC + ' 件') : '<span>這週客訴 <b>' + nC + '</b> 件</span>') : '') +
                    (h.closed === today ? red('今天停業整頓') : '') +
                    (h.insp && h.insp.told ? red('衛生局這一兩天會來') : '') +
                    (h.last ? '<span>上次衛生檢查 ' + _md(h.last.day) + '：<b>' + INSP_RES[h.last.res] + '</b>' + (h.last.fine ? '（罰 ' + h.last.fine + '）' : '') + '</span>' : '') +
                    ((h.dirt >= 30 || h.pest || h.stale.length) ? '<button class="och-clean"><i class="fa-solid fa-broom"></i> 叫清潔公司（' + cost + '）</button>' : '') + '</div>';
            }
        } catch (e) {}
        // 🛠 經營：設備、這週的店內活動、清潔合約（os_cafe.js 的 shopPlan／buyGear／setEvent／signClean）
        let planHtml = '';
        try {
            const C = win.OS_CAFE || window.OS_CAFE;
            const P = C && C.shopPlan ? await C.shopPlan() : null;
            if (P) {
                const gear = Object.keys(P.GEAR).map(k => {
                    const g = P.GEAR[k], lv = P.gear[k] || 0, top = lv >= g.price.length;
                    return '<div class="och-plan-row"><i class="fa-solid ' + g.icon + '"></i><span class="och-plan-main"><b>' + g.name + '</b><small>' + (lv ? '第 ' + lv + ' 級：' + _esc(g.lv[lv - 1]) : '還沒買') + (top ? '' : '・下一級：' + _esc(g.lv[lv])) + '</small></span>' +
                        '<button class="och-plan-btn" data-gear="' + k + '"' + (top ? ' disabled' : '') + '>' + (top ? '最好了' : (lv ? '升級' : '買') + '（' + g.price[lv] + '）') + '</button></div>';
                }).join('');
                const ev = P.event ? P.EVENTS[P.event] : null;
                const evHtml = ev
                    ? '<div class="och-plan-row on"><i class="fa-solid ' + ev.icon + '"></i><span class="och-plan-main"><b>這週：' + ev.name + '</b><small>' + _esc(ev.desc) + '・到 ' + _md(P.weekEnd) + '（週日）</small></span></div>'
                    : Object.keys(P.EVENTS).map(k => { const e = P.EVENTS[k]; return '<div class="och-plan-row"><i class="fa-solid ' + e.icon + '"></i><span class="och-plan-main"><b>' + e.name + '</b><small>' + _esc(e.desc) + '</small></span><button class="och-plan-btn" data-event="' + k + '">辦（' + e.price + '）</button></div>'; }).join('');
                const on = P.cleanUntil >= P.today;
                const cleanHtml = '<div class="och-plan-row' + (on ? ' on' : '') + '"><i class="fa-solid fa-spray-can-sparkles"></i><span class="och-plan-main"><b>清潔合約</b><small>' + (on ? '簽到 ' + _md(P.cleanUntil) + '，每天打烊有人來掃、清冰箱' : '沒簽：簽了一週每天打烊有人來掃、清冰箱') + '</small></span><button class="och-plan-btn" data-clean-sub="1">' + (on ? '再簽一週' : '簽一週') + '（' + P.CLEAN_SUB.price + '）</button></div>';
                planHtml = '<div class="oc-section-head och-sec"><span class="oc-section-title"><i class="fa-solid fa-store"></i> 經營</span></div>' +
                    '<div class="och-plan"><span class="och-plan-h">設備</span>' + gear + '<span class="och-plan-h">這週的店內活動</span>' + evHtml + '<span class="och-plan-h">打掃</span>' + cleanHtml + '</div>';
            }
        } catch (e) { console.warn('[CafeHire] 經營那塊沒畫成', e); }
        if (!mine()) return;
        const diaryHtml = '<div class="oc-section-head och-sec"><span class="oc-section-title"><i class="fa-solid fa-book"></i> 員工日記</span></div>' +
            (s2.diary.length ? s2.diary.slice(0, 30).map(x => _logHtml(x, b)).join('') : '<div class="och-log-none">還沒有紀錄。</div>');
        body.innerHTML = '<div class="och-wrap"><div class="oc-section-head"><span class="oc-section-title"><i class="fa-solid fa-broom"></i> 店況</span>' + (A && A.helpBtn ? A.helpBtn('cafe_crew') : '') + '</div>' + shopHtml + hygHtml + planHtml + diaryHtml + '</div>';
        body.scrollTop = keepY;
        const rerender = () => renderTab(body, part);
        body.querySelector('.och-clean')?.addEventListener('click', async (e) => {
            const btn = e.currentTarget;   // await 之後 e.currentTarget 會變 null
            const C = win.OS_CAFE || window.OS_CAFE;
            if (!C || !C.cleanShop) return;
            const ok = A && A.confirm ? await A.confirm('叫清潔公司來整間打掃（連冰箱、蟲鼠一起處理）？錢從書咖帳戶出。', { title: '叫清潔公司' }) : true;
            if (!ok) return;
            btn.disabled = true;
            const r = await C.cleanShop();
            if (A && A.toast) A.toast(r && r.ok ? '清潔公司來過了，花了 ' + r.cost + '，店裡乾乾淨淨' : ((r && r.why) || '沒叫成'));
            try { b && b.refreshStats && b.refreshStats(); } catch (er) {}
            rerender();
        });
        const planAct = async (btn, run, ask) => {
            const C = win.OS_CAFE || window.OS_CAFE;
            if (!C) return;
            if (ask && A && A.confirm && !(await A.confirm(ask.text, { title: ask.title }))) return;
            btn.disabled = true;
            const r = await run(C);
            if (A && A.toast) A.toast(r && r.ok ? r.text + '（花 ' + r.cost + '）' : ((r && r.why) || '沒成'));
            try { b && b.refreshStats && b.refreshStats(); } catch (er) {}
            rerender();
        };
        body.querySelectorAll('[data-gear]').forEach(btn => btn.addEventListener('click', () => planAct(btn, C => C.buyGear(btn.dataset.gear), { title: '設備', text: '花書咖帳戶的錢' + btn.textContent.trim() + '？買了就一直在。' })));
        body.querySelectorAll('[data-event]').forEach(btn => btn.addEventListener('click', () => planAct(btn, C => C.setEvent(btn.dataset.event), { title: '這週的店內活動', text: '這週辦這個活動？一週只能選一個，到週日為止。' })));
        body.querySelector('[data-clean-sub]')?.addEventListener('click', (e) => planAct(e.currentTarget, C => C.signClean(), null));
    }
    const _seek = () => { const S = win.AureliaSeek || window.AureliaSeek; return S && S.html ? S.html('tiny') : '<i class="fa-solid fa-spinner fa-spin"></i>'; };

    // 還沒解鎖：只說差什麼
    function _lockedHtml(f) {
        const okSold = (f.sold || 0) >= HIRE_UNLOCK.sold, okCoins = (f.coins || 0) >= HIRE_UNLOCK.coins;
        const row = (ok, t) => '<li class="' + (ok ? 'on' : '') + '"><i class="fa-' + (ok ? 'solid fa-circle-check' : 'regular fa-circle') + '"></i>' + t + '</li>';
        return '<div class="och-hp"><div class="och-poster"><span class="och-motto">PARALLAX CAFE</span><h3><i class="fa-solid fa-lock"></i> 徵人</h3><p>店裡再穩一點，就能請第一位店員。</p>' +
            '<ul class="och-unlock">' + row(okSold, '第一筆生意') + row(okCoins, '店裡存到 ' + HIRE_UNLOCK.coins + ' 元（現在 ' + (f.coins || 0) + ' 元）') + '</ul></div></div>';
    }
    // 第二章：解鎖 → 貼啟事 → 等履歷（之後交給筆記本）；沒在走第二章（走完了、舊店）＝同一張海報、沒有瀅瀅
    function _chapterHtml(s2, b, fund) {
        const u = s2.unlock || { done: true }, inCh = _inChapter(u), fold = !!u.fold;
        const day = _dayLine(fund, b), coins = fund ? fund.coins : 0;
        const pair = (act, text, later, laterText) => '<button type="button" class="och-btn och-main" data-hg="' + act + '">' + text + '</button>' + (later ? '<button type="button" class="och-later" data-hg="' + later + '">' + laterText + '</button>' : '');
        let body, ying = '';
        if (inCh && !u.seen) {
            body = _phead('書咖小誌', 'fa-book-open', day) + _poster('<i class="fa-solid fa-star"></i>　NEW CHAPTER　<i class="fa-solid fa-star"></i>', '解鎖 · 徵人', '第一筆生意達成　<i class="fa-solid fa-check"></i>　店裡存到 ' + HIRE_UNLOCK.coins + ' 元',
                pair('look', '去看看 <i class="fa-solid fa-arrow-right"></i>', 'later', '晚點再說'), _people([LOOKS.f[0], LOOKS.m[2], LOOKS.f[1]]));
            ying = _ying(3, '有人來問我們缺不缺人耶！存到' + _zhCoins(HIRE_UNLOCK.coins) + '，能請<b>第一位店員</b>啦。', 1, '新篇章');
        } else if (!s2.ad) {
            const slotsFull = !_freeSlots(s2).length;
            body = _phead('人手', 'fa-id-card', day) + _poster('PARALLAX CAFE', '誠徵書咖夥伴', '一張啟事 ' + AD_COST + ' 元，' + ZH_N[AD_HOURS] + '小時後收' + ZH_N[APPLY_N] + '份履歷。' + (slotsFull ? '<br><small>早班、晚班、機動都有人了：要換人先到班表辭退一位。</small>' : ''),
                pair('post', '貼啟事 · ' + AD_COST + ' 元', inCh ? 'later' : '', '先不貼'), _people([LOOKS.f[0], LOOKS.m[2], LOOKS.f[1]]));
            if (inCh) ying = _ying(1, '先貼張啟事吧。<b>薪水等到上班才付</b>，看完履歷也可以先不雇。', 2, '徵人');
        } else {
            const ready = s2.ad.readyAt, today = b.dayNum(Date.now()), rd = b.dayNum(ready), rmin = b.minOf(ready);
            const mins = Math.max(1, Math.ceil((ready - Date.now()) / 60000)), h = Math.floor(mins / 60), mi = mins % 60;
            body = _phead('人手', 'fa-id-card', day) + _poster(_hm(b.minOf(s2.ad.postedAt)) + '　·　' + _hm(rmin), '徵人啟事已貼出', '已付 ' + AD_COST + ' 元，帳戶剩 ' + coins + ' 元。<br><small>還要 ' + (h ? h + ' 小時 ' : '') + (mi || !h ? mi + ' 分' : '') + '才有人來</small>',
                inCh ? pair('later', '先回去忙', '', '') : '', _people([LOOKS.m[1]]));
            if (inCh) ying = _ying(0, '啟事貼在門口啦！不用站在這裡等。' + (rd === today ? '今天' : '明天') + '<b>' + _zhTime(rmin) + '</b>再回來就好。', 3, '等履歷');
        }
        return '<div class="och-hp' + (ying && !fold ? ' och-hp-ying' : '') + '">' + body + _goneHtml(s2, b) + (ying ? (fold ? _yingResume() : ying) : '') + '</div>';
    }
    // 這三天走掉的應徵者：等太久自己走的、打去才知道已經去別家的（照員工日記，不另外存）
    function _goneHtml(s2, b) {
        const from = b.dayNum(Date.now()) - KEEP_DAYS, line = (kind, text) => {
            const who = Array.from(new Set((s2.diary || []).filter(x => x && x.kind === kind && x.day > from).map(x => x.name)));
            return who.length ? '<div class="och-adline"><i class="fa-solid fa-person-walking-arrow-right"></i> ' + _esc(who.slice(0, 4).join('、')) + (who.length > 4 ? '等 ' + who.length + ' 位' : '') + text + '</div>' : '';
        };
        return line('gone', '等不到通知，找到別的工作了') + line('declined', '接電話時已經去別家上班了');
    }
    // 攤開比較最多四位：正在看的那位、標星的、問過的先排，順序照名單
    const CMP_MAX = 4;
    function _cmpOf(aps, id) {
        const w = (a) => (a.id === id ? 4 : 0) + (a.star ? 2 : 0) + ((a.interview || []).length ? 1 : 0);
        const pick = new Set(aps.map((a, i) => [a, i]).sort((x, y) => w(y[0]) - w(x[0]) || x[1] - y[1]).slice(0, CMP_MAX).map(x => x[0]));
        return aps.filter(a => pick.has(a));
    }
    function _listHtml(s2, b) {
        const aps = s2.applicants, u = s2.unlock, inCh = _inChapter(u);
        const ad = s2.ad;
        let adLine = '';
        if (ad) { const mins = Math.max(1, Math.ceil((ad.readyAt - Date.now()) / 60000)), h = Math.floor(mins / 60), mi = mins % 60; adLine = '<div class="och-adline"><i class="fa-solid fa-hourglass-half"></i> 又貼了一張啟事，還要 ' + (h ? h + ' 小時 ' : '') + (mi || !h ? mi + ' 分' : '') + '才有人來</div>'; }
        return '<div class="och-nb">' + _nbTop(null, inCh ? '第二章 · 徵人' : '徵人', '') + '<div class="och-nbpage">' +
            '<div class="och-row"><h2><i class="fa-solid fa-folder-open"></i> 應徵履歷</h2><small>' + ZH_N[Math.min(aps.length, 12)] + '份來信 · 保留' + ZH_N[KEEP_DAYS] + '天</small></div>' +
            '<div class="och-letters">' + aps.map(a => '<button type="button" class="och-letter" data-nb="pick" data-id="' + _esc(a.id) + '">' + _picHtml(a, false, 'och-wk') +
                '<span class="och-lperson"><b>' + _esc(a.name) + (a.star ? ' <i class="fa-solid fa-star"></i>' : '') + '</b><em>' + _esc(a.cards.exp) + '</em><small>' + _esc(_lastLine(a)) + '</small></span>' +
                '<span class="och-lwage">' + a.wage + ' 元／日<small>' + _statusIv(a) + '</small></span></button>').join('') + '</div>' + adLine + _goneHtml(s2, b) +
            '<div class="och-tip"><span class="och-ying-mini" role="img" aria-label="瀅瀅"></span><div><b>瀅瀅的小紙條</b><p>' + _tipFor(aps) + '</p></div></div>' +
            _acts(ad ? '' : _B2('post', '再貼啟事 · ' + AD_COST + ' 元', ''), aps.length > 1 ? _B2('compare', '<i class="fa-solid fa-book-open"></i> 攤開' + ZH_N[Math.min(aps.length, CMP_MAX)] + '份筆記', 'primary') : '') +
            '</div></div>';
    }

    // 筆記本的一頁（list 以外）：整頁畫、不跟著每分鐘重畫（.och-iv＝櫃檯窗的「正在操作」）
    async function _nbRender(body, my) {
        const s2 = await get(), b = _B();
        if (!_nb || (my != null && my !== _renderSeq) || !body.isConnected || !_crewTabOn(body)) return;
        const st = _nb;
        let x = null, hired = false;
        if (st.slot) {
            x = s2.slots[st.slot]; hired = true;
            if (!x || (st.sid && x.sid !== st.sid)) { _nb = null; return renderTab(body); }
            // 第一班的值班日記第一次湊齊時記在他的筆記上（日記只留最近 60 筆，之後翻得到）
            const first = x.iv && !x.iv.first ? _firstShift(s2, x) : null;
            if (first) _mut(async (y) => { const m = y.slots[st.slot]; if (!m || m.sid !== x.sid || !m.iv || m.iv.first) return [false, false]; m.iv.first = first; return [true, true]; }).catch(() => {});
        }
        else if (st.scr !== 'compare') { x = s2.applicants.find(a => a.id === st.id); if (!x) { _nb = null; return renderTab(body); } }
        const A = win.AUI || window.AUI;
        const minder = await _minderName();
        if (!_nb || st !== _nb || !body.isConnected) return;
        const html = _nbPage(st, s2, x, b, minder, hired);
        body.innerHTML = '<div class="och-nb och-iv">' + html + '</div>';
        _paintEmber(body);
        const page = body.querySelector('.och-nbpage');
        const hl = body.querySelector('.och-hl');
        if (hl && page) { page.scrollTop = Math.max(0, hl.offsetTop - page.clientHeight / 3); }
        else if (st.scr === 'talk' && page) page.scrollTop = 0;
        body.onclick = (e) => _onNb(e, body);
        body.oninput = (e) => {
            if (!e.target.classList || !e.target.classList.contains('och-memo-in') || !_nb || !_nb.id) return;
            clearTimeout(_nbRender.memoT);
            const id = _nb.id, v = e.target.value;
            _nbRender.memoT = setTimeout(() => setNote(id, { memo: v }), 400);
        };
        const inp = body.querySelector('.och-ask-in');
        if (inp) inp.addEventListener('keydown', (e) => {
            const go = A && A.enterSends ? A.enterSends(e) : (e.key === 'Enter' && !e.isComposing);
            if (go) { e.preventDefault(); _send(body, inp.value, null); }
        });
        const ob = body.closest('.oc-body'); if (ob) ob.scrollTop = 0;
    }
    function _nbPage(st, s2, x, b, minder, hired) {
        const back = (dest, label) => [dest, label];
        const nAps = Math.min(s2.applicants.length, CMP_MAX), cmp = nAps > 1 ? _B2('compare', '比較', 'och-nbside') : '';
        const name = x ? _esc(x.name) : '';
        const iv = x ? (x.interview || (x.iv && x.iv.interview) || []) : [];
        if (hired) {
            const m = x, ivx = m.iv || { interview: [], memo: '', resume: m.resume || '' };
            const view = { name: m.name, gender: m.gender, cards: m.cards, wage: m.wage, look: m.look, star: ivx.star, memo: ivx.memo, interview: ivx.interview };
            const top = _nbTop(back('close', '收起'), st.scr === 'first' ? '第一班交接' : '面試筆記', '');
            const first = _firstShift(s2, m);
            if (st.scr === 'hired') {
                const other = st.slot === 'am' ? 'pm' : st.slot === 'pm' ? 'am' : '';
                const otherWho = other ? (s2.slots[other] ? s2.slots[other].name : minder ? minder + '值班' : '自己顧店') : '';
                const others = ['am', 'pm', 'fl'].some(k => k !== st.slot && s2.slots[k]) || (s2.diary || []).filter(d => d && d.kind === 'hire').length > 1;
                return _nbTop(back('close', '收起'), others ? '新夥伴' : '第一位夥伴', '') + '<div class="och-nbpage">' +
                    '<div class="och-row"><h2><i class="fa-solid fa-phone"></i> 錄取通知</h2><small>已接通</small></div>' +
                    '<div class="och-talk">' + _picHtml(m, false, 'och-wk') + '<p>' + _esc(st.line || '') + '</p></div>' +
                    '<div class="och-line"><span>' + SLOT_LABEL[st.slot] + '</span><b>' + name + ' · 日薪 ' + m.wage + ' 元</b></div>' +
                    (other ? '<div class="och-line"><span>另一班</span><b>' + _esc(otherWho) + '</b></div>' : '') +
                    '<div class="och-detail">今天留下的面試筆記會跟著' + name + '。之後可以在班表回看。</div>' +
                    _acts(_B2('old', '回看面試', ''), _B2('close', '收好班表', 'primary')) + '</div>';
            }
            if (st.scr === 'first' && first) {
                const kRec = (() => { let r = null, i = -1; ivx.interview.forEach((q, j) => { if (q.topic === '備料') { r = q; i = j; } }); if (!r && ivx.interview.length) { r = ivx.interview[0]; i = 0; } return r ? { r, i } : null; })();
                return top + '<div class="och-nbpage"><div class="och-row"><h2><i class="fa-solid fa-calendar-days"></i> 第一班交接</h2><small>' + _md(first.day) + '</small></div>' + _mastHtml(view, true, false) +
                    '<div class="och-box"><b>值班日記</b>' + first.lines.map(l => '<p>' + _esc(l) + '</p>').join('') + '</div>' +
                    '<div class="och-row"><b>面試時的說法</b></div>' + (kRec ? _recHtml(view, kRec.r, kRec.i, -1) : '<div class="och-detail">當時直接錄取，沒有問答紀錄。</div>') +
                    _acts(_B2('old', '翻面試筆記', ''), _B2('close', '收好班表', 'primary')) + '</div>';
            }
            // old：回看面試（履歷、筆記、評語、每一句原話）
            return top + '<div class="och-nbpage">' + _mastHtml(view, true, false) + '<p class="och-minicv">' + _esc(ivx.resume || m.resume || '') + '</p>' + _notesHtml(view, false) +
                (view.interview.length ? view.interview.map((r, i) => _recHtml(view, r, i, st.focus)).join('') : '<div class="och-detail">當時直接錄取，沒有問答紀錄。</div>') +
                _acts(first ? _B2('first', '第一班交接', '') : '', _B2('close', '收好班表', 'primary')) + '</div>';
        }
        const ended = x && x.state === 'waiting';
        const live = x && !ended && iv.length < ASK_MAX;
        const phoneBtn = _B2('phone', '<i class="fa-solid fa-phone"></i> 打電話錄取', '');
        const next = x ? _B2(ended ? 'path' : 'talk', ended ? '看面試紀錄' : iv.length ? '繼續面試' : '約面試', 'primary') : '';
        switch (st.scr) {
            case 'cv': {
                const within = ended && x.interviewedAt && Date.now() - x.interviewedAt <= DAY_MS;
                return _nbTop(back('list', '名單'), '應徵履歷', cmp) + '<div class="och-nbpage"><div class="och-cv">' + _mastHtml(x, false, true) +
                    '<div class="och-cvinfo">' + _esc((x.cards.pers || []).join(' · ')) + '</div><div class="och-lettert">給書咖店長</div><p>' + _esc(x.resume || '（履歷還在路上）') + '</p><div class="och-sign">—— ' + name + '</div></div>' +
                    '<div class="och-row och-foot">' + _B2('notes', '<i class="fa-solid fa-book"></i> 面試筆記 · ' + iv.length + ' 問', 'och-btn') + '<small>' + (ended ? (within ? '等通知 · 一天內保留' : '等通知 · 還剩 ' + _daysLeft(x.expireAt) + ' 天') : '面試可自由選擇 · 還剩 ' + _daysLeft(x.expireAt) + ' 天') + '</small></div>' +
                    _acts(phoneBtn, next) + '</div>';
            }
            case 'talk': {
                const last = iv.length ? iv[iv.length - 1] : null;
                const pend = st.pend && st.pend.id === x.id ? st.pend : null;
                const q = pend ? pend.q : last ? last.q : '';
                const said = pend ? '' : last ? last.a : '店長好，我是' + x.name + '。';
                const sugs = live && !pend ? _sugKs(x) : [];
                return _nbTop(back('cv', '履歷'), '面試筆記', cmp) + '<div class="och-nbpage">' +
                    '<div class="och-row"><b>' + name + ' 的面試</b><small>' + iv.length + ' / ' + ASK_MAX + ' 問</small></div>' +
                    (q ? '<div class="och-qline">' + _esc(q) + '</div>' : '') +
                    '<div class="och-talk">' + _picHtml(x, false, 'och-wk') + '<p' + (pend ? ' class="och-think"' : '') + '>' + (pend ? _seek() + _him(x) + '想了想…' : _esc(said)) + '</p></div>' +
                    (!pend && last && last.note ? '<div class="och-scrap"><i class="fa-solid fa-pencil"></i> ' + _esc(last.note) + '</div>' : '') +
                    (ended || !live ? '<div class="och-detail">面試已結束，正在等通知。</div>'
                        : '<div class="och-opts">' + sugs.map(k => _B2('q', '<b>' + (k % 2 ? '追問' : TOPICS[Math.floor(k / 2)]) + '</b><span>' + _esc(IV_QS[k]) + '</span><i class="fa-solid fa-chevron-right"></i>', 'och-ask' + (k % 2 ? ' follow' : ''), ' data-k="' + k + '"' + (pend ? ' disabled' : ''))).join('') + '</div>') +
                    _acts(!ended && live ? '<div class="och-askrow"><input class="och-ask-in" maxlength="120" placeholder="自己問一句"' + (pend ? ' disabled' : '') + '><button type="button" class="och-btn och-main" data-nb="send" aria-label="送出"' + (pend ? ' disabled' : '') + '><i class="fa-solid fa-paper-plane"></i></button></div>' : '',   // 自己問的那格固定在底下：問過之後上面變長，放在清單裡會被擠到看不見
                        _B2('notes', '<i class="fa-solid fa-book"></i> 筆記', ''), _B2('path', '問答紀錄', ''), ended ? _B2('phone', '打電話', 'primary') : _B2('end', '結束面試', 'primary', pend ? ' disabled' : '')) + '</div>';
            }
            case 'notes':
                return _nbTop(back('cv', '履歷'), '面試筆記', cmp) + '<div class="och-nbpage">' + _mastHtml(x, false, true) + _notesHtml(x, true) +
                    _acts(nAps > 1 ? _B2('compare', '比較' + ZH_N[nAps] + '人', '') : '', ended ? phoneBtn : _B2('path', '問答紀錄', ''), next) + '</div>';
            case 'path':
                return _nbTop(back('list', '名單'), '面試筆記', cmp) + '<div class="och-nbpage"><div class="och-row"><b>' + name + ' · 問答紀錄</b><small>' + iv.length + ' / ' + ASK_MAX + ' 問</small></div>' +
                    '<div class="och-recs">' + (iv.map((r, i) => _recHtml(x, r, i, st.focus)).join('') || '<div class="och-detail">還沒問過問題。</div>') + '</div>' +
                    _acts(_B2('notes', '回筆記', ''), ended ? phoneBtn : next) + '</div>';
            case 'end':
                return _nbTop(back('talk', '對話'), '面試筆記', cmp) + '<div class="och-nbpage">' + _mastHtml(x, false, true) +
                    '<div class="och-box"><b>先請' + name + '回去等通知？</b><p>結束後仍能翻閱紀錄，不能再追加問題。一天內打電話一定能約到，拖久了，對方可能已經找到其他工作。</p></div>' +
                    _acts(_B2('talk', '繼續問', ''), _B2('seal', '請對方等通知', 'primary')) + '</div>';
            case 'compare': {
                const aps = _cmpOf(s2.applicants, st.id), n = aps.length;
                return _nbTop(back('list', '名單'), '候選人比較', '') + '<div class="och-nbpage"><div class="och-row"><b>面試對照簿</b><small>點筆記看原話</small></div>' +
                    '<div class="och-cmp och-cmp-n' + n + '">' + aps.map(a => '<div>' + _B2('pick', _picHtml(a, false, 'och-wk') + '<b>' + _esc(a.name) + (a.star ? ' <i class="fa-solid fa-star"></i>' : '') + '</b><small>日薪 ' + a.wage + '</small>', 'och-who', ' data-id="' + _esc(a.id) + '"') + '</div>').join('') +
                    TOPICS.map(t => '<strong>' + t + '</strong>' + aps.map(a => '<div>' + _clueHtml(a.interview || [], t, true, a.id) + '</div>').join('')).join('') +
                    '<strong>我的評語</strong>' + aps.map(a => '<div>' + _esc(a.memo || '—') + '</div>').join('') + '</div>' +
                    '<small class="och-legend">點頭像回履歷。勾號是具體說法，問號待追問，驚嘆號值得核對。' + (s2.applicants.length > n ? '一次攤開' + ZH_N[n] + '位，標星和問過的先排。' : '') + '</small></div>';
            }
            case 'phone': {
                const free = _freeSlots(s2);
                const pick = free.includes(st.pick) ? st.pick : free[0];
                st.pick = pick;
                const coins = st.coins != null ? st.coins : 0;
                return _nbTop(back('cv', '履歷'), '電話錄取', cmp) + '<div class="och-nbpage">' + _mastHtml(x, false, true) +
                    (free.length ? '<div class="och-box"><b>打給' + name + '，邀請對方上哪一班？</b><div class="och-sched">' + free.map(k => _B2('slot', SLOT_LABEL[k] + '<small>' + _slotTime(k) + '</small>', k === pick ? 'on' : '', ' data-slot="' + k + '"')).join('') + '</div>' +
                        '<p>' + _whenOf(pick, b) + ' 到班，屆時支付 ' + x.wage + ' 元。<br>預留薪水後，還有 ' + (coins - x.wage) + ' 元。</p></div>' +
                        _acts(_B2('cv', '再想想', ''), _B2('accept', '<i class="fa-solid fa-phone"></i> 確認錄取', 'primary'))
                        : '<div class="och-box"><b>早班、晚班、機動都有人了</b><p>要換人，先到班表辭退一位。</p></div>' + _acts(_B2('cv', '回履歷', 'primary'))) + '</div>';
            }
        }
        return '';
    }
    // 第二章海報、名單上的按鈕
    async function _onHire(e, body) {
        const t = e.target.closest('[data-hg], [data-nb]');
        if (!t) return;
        const A = win.AUI || window.AUI, b = _B();
        const act = t.dataset.hg;
        if (act === 'look') { await chapterSet({ seen: true, fold: false }); return renderTab(body, 'hire'); }
        if (act === 'later') { await chapterSet({ seen: true, fold: true }); return renderTab(body, 'hire'); }
        if (act === 'fold') { await chapterSet({ fold: true }); return renderTab(body, 'hire'); }
        if (act === 'resume') { await chapterSet({ fold: false }); return renderTab(body, 'hire'); }
        if (act === 'post' || t.dataset.nb === 'post') {
            t.disabled = true;
            const r = await postAd();
            if (!r.ok && A && A.toast) A.toast(r.why);
            if (r.ok) await chapterSet({ seen: true });
            try { b && b.refreshStats && b.refreshStats(); } catch (er) {}
            return renderTab(body, 'hire');
        }
        if (t.dataset.nb) return _onNb(e, body);
    }
    // 筆記本裡的按鈕
    async function _onNb(e, body) {
        const t = e.target.closest('[data-nb]');
        if (!t || t.disabled) return;
        const act = t.dataset.nb, A = win.AUI || window.AUI;
        const go = (scr, patch) => { _nb = Object.assign({}, _nb || {}, { scr, focus: -1 }, patch || {}); return _nbRender(body); };
        if (act === 'post') return _onHire(e, body);
        if (act === 'list') { _nb = null; return renderTab(body); }
        if (act === 'close') { const from = _nb && _nb.from; _nb = null; return renderTab(body, from === 'team' ? 'team' : 'hire'); }
        if (act === 'pick') return go('cv', { id: t.dataset.id, slot: null });
        if (act === 'compare') return go('compare');
        if (act === 'read') return go(_nb && _nb.slot ? 'old' : 'path', Object.assign(t.dataset.id ? { id: t.dataset.id } : {}, { focus: Number(t.dataset.i) }));
        if (['cv', 'talk', 'notes', 'path', 'end', 'old', 'first'].includes(act)) return go(act);
        if (act === 'pin') { const s2 = await get(), x = s2.applicants.find(a => a.id === _nb.id); if (x) await setNote(x.id, { star: !x.star }); return _nbRender(body); }
        if (act === 'seal') { await endInterview(_nb.id); _nb = null; return renderTab(body); }
        if (act === 'q') return _send(body, IV_QS[Number(t.dataset.k)], Number(t.dataset.k));
        if (act === 'send') { const inp = body.querySelector('.och-ask-in'); return _send(body, inp ? inp.value : '', null); }
        if (act === 'phone') { const C = win.OS_CAFE || window.OS_CAFE; let coins = 0; try { coins = (await C.getFund()).coins || 0; } catch (er) {} return go('phone', { coins }); }
        if (act === 'slot') { _nb.pick = t.dataset.slot; return _nbRender(body); }
        if (act === 'accept') return _dial(body);
    }
    // 問一句：先把那句放上去、等他回（不能離開這頁也不擋，回來時接著畫）
    async function _send(body, q, k) {
        q = String(q || '').trim();
        if (!q || !_nb || !_nb.id) return;
        const id = _nb.id;
        _nb = Object.assign({}, _nb, { scr: 'talk', pend: { id, q } });
        _nbRender(body);
        const r = await ask(id, q, k);
        if (_nb && _nb.pend && _nb.pend.id === id) _nb = Object.assign({}, _nb, { pend: null });
        if (!r.ok) { const A = win.AUI || window.AUI; if (A && A.toast) A.toast(r.why); }
        if (_nb && _nb.id === id && body.isConnected) {
            await _nbRender(body);
            if (!r.ok) { const inp = body.querySelector('.och-ask-in'); if (inp && k == null) inp.value = q; }
        }
    }
    // 打電話：嘟嘟 → 他接起來說一句 → 錄取通知
    async function _dial(body) {
        const st = _nb, host = body.closest('.oc-win') || body;
        if (!st || !st.id) return;
        const ap = (await get()).applicants.find(a => a.id === st.id) || {};
        host.querySelector('.och-call')?.remove();
        host.insertAdjacentHTML('beforeend', '<div class="och-call och-ringing"><div class="och-call-card"><span class="och-call-icon"><i class="fa-solid fa-phone"></i></span><div class="och-call-line">撥號中……</div><div class="och-call-note">嘟——嘟——</div></div></div>');
        const ov = host.querySelector('.och-call');
        setTimeout(async () => {
            const r = await call(st.id, st.pick);
            try { _B().refresh(); } catch (e) {}   // 上面「徵人」的人數跟著少一位；電話那層還開著，這時候叫只更新頂列和數字、不重畫這頁
            if (!r || !r.ok || !r.accepted) {
                ov.classList.remove('och-ringing');
                ov.querySelector('.och-call-card').innerHTML = '<span class="och-call-icon"><i class="fa-solid ' + (r && r.ok ? 'fa-phone-slash' : 'fa-circle-exclamation') + '"></i></span><div class="och-call-line">' + (r && r.ok ? '「' + _esc(r.line) + '」' : _esc((r && r.why) || '沒打通')) + '</div>' +
                    (r && r.ok ? '<div class="och-call-note">沒錄到，' + _him(ap) + '已經在別的地方上班了。</div>' : '') + '<div class="och-call-ops"><button type="button" class="och-btn och-main och-ok">好</button></div>';
                ov.querySelector('.och-ok').addEventListener('click', () => { ov.remove(); if (r && r.ok) { _nb = null; renderTab(body); } else _nbRender(body); });
                return;
            }
            ov.remove();
            _nb = { scr: 'hired', slot: r.slot, sid: r.sid, line: r.line, from: _nb && _nb.from };
            _nbRender(body);
        }, 1200);
    }
    // 頁籤小紅點：有新日記、應徵者到了、剛解鎖徵人
    async function hasNews() {
        let u = null;
        try { u = await unlockCheck(); } catch (e) {}
        const s2 = await get();
        return !!(s2.unread || (s2.ad && s2.ad.readyAt <= Date.now()) || (u && u.st && _inChapter(u.st) && !u.st.seen));
    }
    function isBusy(root) { return !!(root && root.querySelector('.och-iv, .och-call')); }
    // 開櫃檯窗、結算完：剛解鎖徵人、第二章那張還沒看過＝自己翻到「人手・徵人」一次（瀅瀅第一天導覽還在走就先不搶）
    let _prompted = false;
    async function onOpen() {
        const b = _B();
        if (!b || !b.isOpen || !b.isOpen() || _prompted) return false;
        const G = win.OS_CAFE_GUIDE || window.OS_CAFE_GUIDE;
        try { const g = G && G.state ? G.state() : null; if (g && g.on && !g.done && !g.skip) return false; } catch (e) {}
        const u = await unlockCheck().catch(() => null);
        if (!u || !u.st || !_inChapter(u.st) || u.st.seen) return false;
        const doc = win.document, w = doc.querySelector('.oc-win');
        const on = w && w.querySelector('.oc-tab.on');
        if (!w || (on && on.dataset.tab !== 'menu') || w.querySelector('.oc-batch, .och-iv, .och-call')) return false;
        _prompted = true;
        b.openTab('crew', 'hire');
        return true;
    }
    // 🏠 大廳書咖：現在是誰的班、他有來 → 穿制服站櫃台旁；點他跳一行（今天最近做的事）。先悄悄補算一次（不叫模型）
    async function onDutyNow() {
        const b = _B();
        if (!b) return null;
        try { if (b.settleQuiet) await b.settleQuiet(); } catch (e) {}
        const s2 = await get();
        const now = Date.now(), today = b.dayNum(now), min = b.minOf(now);
        for (const slot of ['am', 'pm']) {
            const d = (s2.duty || {})[today + ':' + slot];
            const m = d && ['am', 'pm', 'fl'].map(k => s2.slots[k]).find(x => x && x.sid === d.sid);
            if (!m || !d || d.off || min < d.from || min >= d.to) continue;
            const last = (s2.diary || []).find(x => x.sid === m.sid && x.day === today && (x.kind === 'prep' || x.kind === 'restock'));
            const line = m.name + '（' + SHIFT[slot].label + '）：' + (last ? last.text.replace(/^(早班|晚班)/, '') : '歡迎光臨。');
            return { slot, label: SHIFT[slot].label, m, src: UNI_BASE + (m.gender === 'm' ? 'male' : 'female') + '.webp', line };
        }
        return null;
    }
    function leave() { _nb = null; _listY = 0; }
    // 班表那支（os_cafe_shift.js）打開某位錄取的人的面試筆記
    function openReview(body, slot, sid, scr) { _nb = { scr: scr || 'old', slot, sid, from: 'team', focus: -1 }; return _nbRender(body); }

    const OS_CAFE_HIRE = { _pure, get, postAd, arrive, ask, endInterview, call, fire, bossAct, MGR_ACTS, crewBrief, train, TRAIN, TRAIN_COST, expire, renderTab, hasNews, isBusy, leave, onDutyNow, ASK_MAX, AD_COST, AD_HOURS,
        HIRE_UNLOCK, unlockCheck, chapterSet, onOpen, setNote, setLeave, setRule, TOPICS, IV_QS,
        _ui: { picHtml: _picHtml, paintEmber: _paintEmber, personHtml: _personHtml, bindPerson: _bindPerson, openReview, tierPay: _tierPay, firstShift: _firstShift, offKind: _offKind, slotTime: _slotTime, md: _md, esc: _esc, hm: _hm, SLOT_LABEL, SHIFT, minderName: _minderName, statusOf: _statusOf },
        _lab: { writeResumes: _writeResumes, interviewSys: _interviewSys } };   // _lab＝提示詞實測用（tmp/cafe_hire_prompt_lab.cjs）
    win.OS_CAFE_HIRE = window.OS_CAFE_HIRE = OS_CAFE_HIRE;
})();
