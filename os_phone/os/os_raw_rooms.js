// ----------------------------------------------------------------
// [檔案] os_raw_rooms.js（素顏企劃的房間：辦公室三級、宿舍客廳／寢室／淋浴間）
//   房間、家具、人的姿勢、跟家具排前後：全部是小人專案那份正式碼在算（os_room_acts.js 的 OS_ROOM_ACTS.home＋os_room_live.js 的 scene），
//   這支不算姿勢、不擺手腳、不切遮擋，只做三件事：
//     ① 照畫面要看哪間，開一個 home（辦公室 office:1／2／3；宿舍 dorm:DORM_HOME，房型 dormCommon／dormRoomN／dormShower）、把那間的練習生放進去；
//     ② 過日子（12-10 換掉原本隨機挑家具的小導演）：誰在哪、做什麼照 NpcLife（os_npc_life.js：餓、睏、髒、無聊、想講話＋時間＋個性），
//        上班時間（遊戲裡 10～19 點）照課表那一天去該去的地方（schedPlace：上課、加練→排練室；通告、錄音、約見面→出門；休息、請假→宿舍；企劃→辦公室），
//        其他時間在宿舍，宿舍三間（客廳、自己那間寢室、淋浴間）一起交給規則挑，挑到哪間的家具人就在哪間；
//        這間只放人在這裡的，要去別間就走到那扇門口離開、從門口進來；接法照 tmp/npc_life_pack/room_life.js（房間工作台的「過日子」LAB）；
//     ③ 每格 H.frame() → scene.frame → scene.paint 畫到 canvas；宿舍的門做成可點的（換房間，交回畫面那支 onEntry）。
//   跟舊的 os_raw_office.js 同一個介面：create(host, { level, room, charOf, onEntry, entryOk, officeLevel, onMove }) → { setLevel(layout, keep, room), sync(members), tick(now), destroy, refit, level, where() }。
//   sync 要給全團（不是只給這間的人）：誰在這間由過日子決定；where() 回 { 練習生 id: 'office'|'dorm_common'|'dorm_bed_N'|'dorm_bath'|'out' }，onMove 在有人換地方時叫。
//   練習室（'reh'）還沒換：大家一起照走位跳舞那段 os_room_acts 還沒有，照舊走 os_raw_office.js。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const W = () => (win.OS_ROOM_ACTS ? win : window);
    // 不讓小導演挑來當「要做的事」的動作：開門、進出門、換鞋、開關燈、穿浴袍（會改到家具狀態、或要接下一段的；開門以前會被挑到＝開了又不出去）。
    //   只是挑事清單排掉：換房間時進出門照樣播隔壁的 doorOut／doorIn（leave、stage 叫）
    const SKIP = new Set(['blockDoor', 'doorOut', 'doorIn', 'shoes', 'lamp', 'robe', 'dress', 'remoteGet', 'remoteBack']);
    const rnd = (a, b) => a + Math.random() * (b - a);

    // ── 過日子：一個時鐘、每人一張卡（個性、體力心情、餓睏髒…），存本機，換房間、關掉再開都接著過
    const SPEED = 60;                 // 現實 1 秒＝遊戲裡 1 分鐘（一天 24 分鐘）
    const WORK = [10, 19];            // 遊戲裡幾點到幾點在辦公室
    const LKEY = 'aurelia_raw_life_v1';
    const PKS = ['diligent', 'lazy', 'quirky', 'foodie', 'chatty', 'timid', 'perfect', 'nightowl', 'honest', 'showoff'];
    const PK_OF_TRAIT = { perfectionist: 'perfect', stage: 'showoff', viral: 'chatty', stamina: 'diligent', budget: 'honest', moodmaker: 'chatty' };
    const NL = () => win.NpcLife || window.NpcLife;
    let LIFE = null, lifeSaved = 0;
    function lifeState() {
        if (LIFE) return LIFE;
        let s = null;
        try { s = JSON.parse(localStorage.getItem(LKEY) || 'null'); } catch (e) { s = null; }
        // 第一次從早上 9:30 起（快上班、辦公室正要熱鬧）；之後照自己的鐘走，跟裝置幾點無關（晚上打開不會只看到空辦公室）
        LIFE = Object.assign({ min: (NL() ? Math.floor(NL().clock() / 1440) * 1440 : 0) + 570, cards: {}, loc: {} }, s && typeof s === 'object' ? s : {});
        return LIFE;
    }
    function keepLife(force) {
        const now = performance.now();
        if (!LIFE || (!force && now - lifeSaved < 10000)) return;
        lifeSaved = now;
        const A = win.AUI || window.AUI, txt = JSON.stringify(LIFE);
        if (A && A.lsSet) A.lsSet(LKEY, txt, '素顏企劃小人的作息'); else try { localStorage.setItem(LKEY, txt); } catch (e) { }
    }
    function cardOf(m) {
        const S = lifeState();
        let c = S.cards[m.id];
        if (!c) {
            let h = 7; for (const ch of String(m.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
            c = S.cards[m.id] = { pk: PK_OF_TRAIT[m.traitKey] || PKS[h % PKS.length], sta: m.sta != null ? +m.sta : 70, mood: 60, fav: 50, mem: [], _msta: m.sta };
        }
        if (m.sta != null && c._msta !== m.sta) { c.sta = +m.sta; c._msta = m.sta; }   // 這週課表跑完體力變了：照遊戲那份
        c.who = m.name;
        return c;
    }
    // ── 小人專案家具目錄（os_room_acts.js 的 CAT）有、NpcLife 內建沒有的十個動作：什麼時候做（12-12 定的條件）
    //   動作本身、哪件家具做得到全照 CAT（房間帶 room.cat，NpcLife 照 kind 查家具）；這裡只寫「什麼時候」。
    //   只用 NpcLife 現有的需要；數字照內建最像的那件抄（括號裡）：基本分 base、做幾分鐘 dur、做完需要加減 fx、體力心情 card。
    //   事的 id 用 NpcLife 的 MBTI 表已經認得的名字（napSofa、brewDrink、tv、writeDesk），E/I、S/N、J/P 那些加乘照它現成的。
    function catPack() {
        const L = NL();
        if (!L || L.packs().some(p => p.id === 'raw_cat')) return;
        const READ = { cat: 'R', base: 6, dur: 40, fx: { bored: -60 }, card: { mood: 3 }, fixes: 'bored' };   // （看書 read）
        const off = [[WORK[1], WORK[0], 1]];   // 下班時間
        L.addPack({ id: 'raw_cat', name: '素顏企劃房間（隔壁家具目錄的動作）', kinds: ['bedtime','bedClothed','wakeBed','wakeLazy','nap', 'bench', 'benchPhone', 'snack', 'chop', 'chopLap', 'toiletLazy', 'face', 'showerBlow', 'showerLazy', 'waterCup', 'bottleSip', 'dispenser', 'brewLazy', 'brew', 'washDish', 'tv', 'bedPhone', 'write', 'phone'], acts: {
            // 由睡眠銜接，base 0 避免白天獨立抽到。
            bedtime: {name:'換睡衣就寢',kind:'bedtime',base:0,pers:{perfect:5,diligent:4,lazy:.2}},
            bedClothed: {name:'直接睡',kind:'bedClothed',base:0,pers:{perfect:.15,diligent:.2,lazy:5,nightowl:3}},
            wakeBed: {name:'起床摺被',kind:'wakeBed',base:0,dur:16,pers:{perfect:5,diligent:4,lazy:.2}},
            wakeLazy: {name:'賴床',kind:'wakeLazy',base:0,dur:12,pers:{perfect:.1,diligent:.2,lazy:5,nightowl:3}},
            // 1 沙發小睡：睏；只在下班時間或午休 12～13 點（躺一下 nap）
            napSofa: { name: '沙發小睡', furn: 'sofa', kind: 'nap', cat: 'R', base: 4, dur: 40, asleep: true, fx: { sleepy: -30 }, card: { sta: 8 }, fixes: 'sleepy',
                when: { need: 'sleepy', min: 25, hours: off.concat([[12, 13, 1]]), other: 0 } },
            // 2 辦公椅：上班時間在辦公室（排企劃的人）坐這張當工作，不吃需要（基本分同煮東西 cook、時間同坐著發呆 sit）
            deskWork: { name: '坐辦公桌做企劃', furn: ['office:office1:chair', 'office:office2:chair', 'office:office3:chair'], kind: 'bench', cat: 'W', base: 10, dur: 30,
                when: { hours: [[WORK[0], WORK[1], 1]], other: 0 } },
            // 3 冰箱偷吃點心：餓，只在有點餓（30～60，URGE 的「有點」那段；很餓走做飯、出門）（開冰箱找吃的 snack）；站冰箱前吃只在半夜（canOf 的 NIGHT）
            snackBite: { name: '偷吃點心', furn: 'fridge', kind: 'snack', base: 5, dur: 5, fx: { hunger: -15 },
                when: { need: 'hunger', min: 30, max: 60 } },
            // 4 做一整套菜（切菜→下鍋→煮→盛盤→端去餐桌吃，隔壁 chain 接好的）：餓就做（煮東西 cook＋坐下吃飯 eat 加起來）；
            //   內建「煮東西」只攪鍋、不給挑了（canOf），時段倍率照它的 _mealT：三餐 7～9、12～13、18～21 點 ×2，半夜 ×0.2，其他 ×0.5
            cookMeal: { name: '做一整套菜', furn: 'kitchenCounter', kind: 'chop', cat: 'W', base: 10, dur: 45, fx: { dirty: 2, bored: -25, hunger: -90 }, card: { sta: -3, mood: 1 }, fixes: 'hunger',
                when: { need: 'hunger', min: 50, hours: [[7, 9, 2], [12, 13, 2], [18, 21, 2], [23, 5, 0.2]], other: 0.5 } },
            // 4b 習慣差的做飯：同一串做菜，盛好端去沙發坐著吃（隔壁 chopLap；沙發沒空位就照舊去餐椅）。不歸家事類（W），照個性和 MBTI J／P 挑：
            //   基本分是上面那件的三成；懶鬼、夜貓多，完美主義、勤奮少；P 型 ×2.5、J 型 ×0.3（下面 mbti）
            cookMealLazy: { name: '做菜端去沙發吃', furn: 'kitchenCounter', kind: 'chopLap', base: 3, dur: 45, fx: { dirty: 2, bored: -25, hunger: -90 }, card: { sta: -3, mood: 1 }, fixes: 'hunger',
                pers: { lazy: 4, nightowl: 2, foodie: 1.5, chatty: 1.2, honest: 0.4, timid: 0.6, diligent: 0.2, perfect: 0.1 },
                when: { need: 'hunger', min: 50, hours: [[7, 9, 2], [12, 13, 2], [18, 21, 2], [23, 5, 0.2]], other: 0.5 } },
            drinkWater: { name:'倒水喝', furn:'kitchenCounter', kind:'waterCup', base:9, dur:7, fx:{thirst:-90},
                pers:{perfect:2,diligent:1.6,lazy:.5,nightowl:.7}, when:{need:'thirst',min:45} },
            fillWater: { name:'飲水機接水喝', furn:['office:office1:water','office:office2:water'], kind:'dispenser', base:9, dur:7, fx:{thirst:-90}, when:{need:'thirst',min:45} },
            drinkFridge: { name:'拿瓶子喝水', furn:'fridge', kind:'bottleSip', base:3, dur:8, fx:{thirst:-90},
                pers:{lazy:5,nightowl:3,diligent:.25,perfect:.1}, when:{need:'thirst',min:45} },
            brewLazy: { name:'喝咖啡留杯子', furn:'kitchenCounter', kind:'brewLazy', base:2, dur:16, fx:{sleepy:-15,thirst:-20},
                pers:{lazy:5,nightowl:3,diligent:.25,perfect:.1}, when:{need:'sleepy',min:30,hours:[[7,WORK[1],1]],other:0} },
            // 5 泡咖啡：睏，只在早上和上班時間（7～19 點）（開冰箱找吃的 snack 的分量）
            brewDrink: { name: '泡咖啡', furn: 'kitchenCounter', kind: 'brew', base: 5, dur: 22, fx: { sleepy: -15, thirst: -20 }, pers:{perfect:2,diligent:1.6},
                when: { need: 'sleepy', min: 30, hours: [[7, WORK[1], 1]], other: 0 } },
            // 6 洗碗：同一個人吃完飯接著做（家事 W，J 型照 MBTI 現成的 W 加乘）（洗手 wash 的基本分、開冰箱的時間）
            washDishes: { name: '洗碗收拾', furn: 'kitchenCounter', kind: 'washDish', cat: 'W', base: 3, dur: 5,
                when: { after: ['eat'] } },
            // 7 看電視：無聊；家具照 CAT＝要有電視櫃（看書 read）
            tv: Object.assign({ name: '看電視', furn: 'tvStand', kind: 'tv', when: { need: 'bored', min: 30 } }, READ),
            // 8 床上滑手機：無聊，只在睡前一小時（NpcLife 21 點後睡）或放假在宿舍（上班時間還在宿舍＝那天休息、請假）（看書 read）
            bedPhone: Object.assign({ name: '躺床滑手機', furn: 'singleBed', kind: 'bedPhone', when: { need: 'bored', min: 30, hours: [[20, 21, 1], [WORK[0], WORK[1], 1]], other: 0 } }, READ),
            // 9 寫手帳：無聊，I 型照 MBTI 現成的 writeDesk 加乘（看書 read）
            writeDesk: Object.assign({ name: '寫手帳', furn: 'deskChair', kind: 'write', when: { need: 'bored', min: 30 } }, READ),
            // 10 坐著滑手機：沙發、餐椅、書桌椅那件改由 NpcLife 內建的 phoneSit 挑（12-13，kind phone 照家具目錄，不再只有書桌椅）；
            //    辦公室的椅子、長凳是正面坐那套（benchPhone）：無聊、坐著休息時滑一下手機，分量同 phoneSit
            benchPhone: { name: '坐著滑手機', furn: ['office:office1:chair', 'office:office2:chair', 'office:office3:chair'], kind: 'benchPhone', cat: 'R', base: 4, dur: 15, fx: { bored: -40 }, card: { mood: 2 }, fixes: 'bored',
                when: { need: 'bored', min: 30 } },
            // 11 上完不沖水、不洗手就走（隔壁 toiletLazy：蓋子掀著、水黃的留在那，下一個好好上的人沖掉）：想上廁所；基本分是內建上廁所的四分之一，
            //   個性、MBTI 照 4b 那套。做完沒有「剛上完廁所」的記號＝不會接著去洗手
            toiletLazy: { name: '上完不沖不洗手', furn: 'toilet', kind: 'toiletLazy', base: 2.5, dur: 4, fx: { bladder: -100 }, fixes: 'bladder',
                pers: { lazy: 4, nightowl: 2, quirky: 1.5, chatty: 1.2, honest: 0.4, timid: 0.5, diligent: 0.2, perfect: 0.05 },
                when: { need: 'bladder', min: 45 } },
            // 12 洗臉（隔壁 face，跟洗手同一個站位，洗完照洗手那樣走去擦）：刷完牙接著洗（早上起床、睡前那兩次都是）；懶散、P 型常刷完就走
            washFace: { name: '洗臉', furn: 'bathSink', kind: 'face', cat: 'W', base: 8, dur: 3, fx: { dirty: -5 },
                pers: { lazy: 0.2, nightowl: 0.5, perfect: 1.5, diligent: 1.3 },
                when: { after: ['brush'] } },
            // 13 淋浴的兩種（隔壁 showerBlow／showerLazy＝同一個淋浴，洗完照種類接）：一般的 shower 洗完走去毛巾架擦頭髮；
            //   吹頭髮＝愛漂亮、做事仔細的比較常；濕著頭髮就走（頭髮滴水一陣子）＝懶散、夜貓、P 型比較常
            showerBlow: { name: '淋浴完吹頭髮', furn: ['showerStall', 'bathtub'], kind: 'showerBlow', cat: 'W', base: 3, dur: 14, fx: { dirty: -100 }, card: { mood: 1 }, fixes: 'dirty',
                pers: { showoff: 2.5, perfect: 2, diligent: 1.2, nightowl: 0.8, lazy: 0.3 },
                when: { need: 'dirty', min: 55 } },
            showerLazy: { name: '淋浴完頭髮濕著就走', furn: ['showerStall', 'bathtub'], kind: 'showerLazy', cat: 'W', base: 2.5, dur: 10, fx: { dirty: -100 }, fixes: 'dirty',
                pers: { lazy: 4, nightowl: 2, quirky: 1.5, showoff: 0.3, diligent: 0.2, perfect: 0.05 },
                when: { need: 'dirty', min: 55 } },
        }, mbti: { P: { wakeLazy:2.5, bedClothed:2.5, drinkFridge:2.5, brewLazy:2.5, cookMealLazy: 2.5, toiletLazy: 2.5, washFace: 0.5, showerLazy: 2.5 }, J: { wakeLazy:.3, bedClothed:.3, drinkWater:1.5, drinkFridge:.3, brewLazy:.3, brewDrink:1.5, cookMealLazy: 0.3, toiletLazy: 0.3, washFace: 1.3, showerLazy: 0.3, showerBlow: 1.3 } } });
    }
    const hourOf = (min) => (((min % 1440) + 1440) % 1440) / 60;
    const hhmm = (min) => { const d = ((Math.floor(min) % 1440) + 1440) % 1440; return String(Math.floor(d / 60)).padStart(2, '0') + ':' + String(d % 60).padStart(2, '0'); };
    const atWork = (min) => { const h = hourOf(min); return h >= WORK[0] && h < WORK[1]; };
    // ── 上班時間去哪：照課表那一天（過日子的鐘一天＝課表一格，0～5＝週一～六，6＝週日休整）
    //   上課（聲樂、舞蹈、表情管理）、加練 → 排練室；通告、錄 Demo、拍 MV、約見面 → 出門；休息、請假 → 留宿舍；企劃 → 辦公室（照 OS_RAW.slotInfo 的 kind）。
//   上班時段 WORK（10～19 點）是這支自己定的，課表本身沒有鐘點
    //   以前上班時間一律全團進辦公室、排練室一律全團都在＝不管點哪間都是全員集合
    const WD = ['一', '二', '三', '四', '五', '六', '日'];
    const weekdayOf = (min) => ((Math.floor(min / 1440) % 7) + 7) % 7;
    // 星期幾一律照遊戲現在是哪天（畫面那支 setDay 告訴這裡：跑一週時那天、沒在跑＝週日），頂列跟房間不會對不上；
    //   鐘點照舊自己走（看房間時現實 1 秒＝1 分鐘），過了半夜也還是遊戲那天。
    //   遊戲換天（跑到下一天、一週跑完）：鐘往前撥到下一個 9:30。只往前撥不倒回：NpcLife 正在做的事記著幾點結束，倒回去會卡在那件事上
    let DAY = null;
    const wdOf = (min) => DAY ? DAY.wd : weekdayOf(min);
    function setDay(key, wd) {
        DAY = { key: String(key), wd: ((Math.floor(wd) % 7) + 7) % 7 };
        const S = lifeState();
        if (S.gday === DAY.key) return;
        const tod = ((Math.floor(S.min) % 1440) + 1440) % 1440;
        S.min = Math.floor(S.min) + (tod <= 570 ? 570 - tod : 1440 - tod + 570);
        S.gday = DAY.key;
        keepLife(true);
    }
    const RAW = () => win.OS_RAW || window.OS_RAW;
    // ── 🧹 房間的亂（12-13）：一個家一份（宿舍三間共用一份、辦公室一份），存在作息那份（S.mess）；規則在 NpcLife（newMess／messTick／messAfter，誰會去收照 TIDY_PK）。
    //   這支只做：時間走就讓地上變髒（照那個家裡有幾個人）、誰做完一件事就記下多了什麼／收掉什麼、問 NpcLife 時把亂和今天值日的人放進 room。
    //   宿舍值日（只有素顏企劃宿舍開）：OS_RAW.dutyOf（一天一位照名單輪）；值日的人髒到門檻還沒收，室友唸一句（一天最多一次），心情、熟度小扣
    const homeOf = (loc) => /^dorm/.test(loc || '') ? 'dorm' : /^office/.test(loc || '') ? 'office' : null;
    function messOf(home) {
        const S = lifeState(), L = NL();
        if (!home || !L || !L.newMess) return null;
        S.mess = S.mess || {};
        return S.mess[home] || (S.mess[home] = L.newMess());
    }
    // 叫清潔來掃一趟：那個家的亂全部歸零、扣錢。回 { ok, why }
    const TIDY_COST = 300;
    function callCleaner(home) {
        const r = RAW(), st = r && r.get && r.get(), ms = messOf(home), L = NL();
        if (!st || !ms || !L || !L.newMess) return { ok: false, why: '還沒準備好' };
        if (st.money < TIDY_COST) return { ok: false, why: '錢不夠（要 ℛ' + TIDY_COST + '）' };
        st.money -= TIDY_COST;
        const pairs=ms.shoes;
        const fresh = L.newMess(); Object.keys(ms).forEach(k => { ms[k] = fresh[k] != null ? fresh[k] : 0; });
        if (pairs) {
            Object.values(pairs).forEach(pair=>{ pair.loose=false; if (pair.coat) pair.coat.sofa=false; });
            ms.shoes=pairs;
        }
        keepLife(true); if (r.save) r.save(); if (r.emit) r.emit();
        return { ok: true };
    }
    const dutyMember = (min) => { const r = RAW(); return home => home === 'dorm' && r && r.dutyOf ? r.dutyOf(wdOf(min)) : null; };
    // ── 週日（規則層 endWeek 把全團 doing 設成「週日休整」，沒有課表）：休息日不是關禁閉，照個性和能力各自過
    //   勤奮、完美主義、愛表現、能力落在全團平均後面的，挑一段時間去排練室自己練（kind extra）；
    //   剩下的人裡最多一位（五人以上兩位）偏愛坐桌子的，下午去辦公室坐一下（kind proj，辦公室那邊照 deskWork 坐辦公桌）；其他人留宿舍。
    //   誰去、幾點到幾點：照練習生 id＋遊戲那天（DAY.key）算雜湊，同一天重開畫面結果一樣、不會閃
    const PK_SELF = { diligent: 3, perfect: 3, showoff: 2, honest: 1, quirky: 0, timid: 0, chatty: -1, foodie: -1, nightowl: -2, lazy: -3 };
    const PK_DESK = { perfect: 2, quirky: 2, honest: 1, diligent: 1, timid: 1 };
    const hashOf = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
    let SUN = null;   // { key, plan: { 練習生 id: { kind, from, to } } }
    function sundayOf(m, min) {
        const key = DAY ? DAY.key : 'd' + Math.floor(min / 1440);
        if (!SUN || SUN.key !== key || !SUN.plan[m.id]) {
            const r = RAW(), st = r && r.get ? r.get() : null;
            const team = (st && st.members && st.members.length ? st.members : [m]).filter(Boolean);
            if (!team.some(x => x.id === m.id)) team.push(m);
            const sk = (x) => ((+x.vocal || 0) + (+x.dance || 0) + (+x.charm || 0)) / 3, avg = team.reduce((a, x) => a + sk(x), 0) / team.length;
            const plan = {}, desk = [];
            team.forEach(x => {
                const h = hashOf(x.id + '|' + key), pk = cardOf(x).pk, jit = (h % 1000) / 500 - 1;
                const self = (PK_SELF[pk] || 0) + Math.min(3, Math.max(0, (avg - sk(x)) / 5)) + (x.sta != null && +x.sta < 40 ? -3 : 0) + jit;
                if (self >= 1.5) { const from = 10 + (h >>> 10) % 4; plan[x.id] = { kind: 'extra', from, to: from + 2 + (h >>> 14) % 3 }; }
                else { plan[x.id] = { kind: 'rest' }; desk.push({ x, s: (PK_DESK[pk] || 0) + jit, h }); }
            });
            desk.sort((a, b) => b.s - a.s).slice(0, team.length >= 5 ? 2 : 1).filter(d => d.s >= 1.2).forEach(d => {
                const from = 13 + (d.h >>> 18) % 3; plan[d.x.id] = { kind: 'proj', from, to: from + 2 };
            });
            SUN = { key, plan };
        }
        const p = SUN.plan[m.id], hr = hourOf(min);
        if (p.kind !== 'rest' && hr >= p.from && hr < p.to) return { kind: p.kind, name: p.kind === 'extra' ? '週日自己練習' : '週日到辦公室' };
        return { kind: 'rest', name: '週日休整' };
    }
    function slotOf(m, min) {
        const wd = wdOf(min);
        if (wd === 6) return sundayOf(m, min);
        const sid = m.sched && m.sched[wd], r = RAW();
        const info = r && r.slotInfo ? r.slotInfo(sid) : { kind: 'rest', name: '休息' };
        // 請求照規則層 runReq 分：請假＝那天在宿舍休息、加練＝自己留下來練一項（REQ_KIND）
        const kind = info.kind === 'req' && info.req ? (info.req.kind === 'leave' ? 'leave' : 'extra') : info.kind;
        return { kind: kind || 'rest', name: info.name || '休息' };
    }
    // 約見面（runMeet）＝帶一位練習生去見聯絡簿上的人＝出門
    const SLOT_PLACE = { train: 'rehearsal', extra: 'rehearsal', job: 'job', demo: 'job', meet: 'job', rest: 'dorm', leave: 'dorm', proj: 'office' };
    function schedPlace(m, min) {
        if (!atWork(min)) return 'dorm';
        return SLOT_PLACE[slotOf(m, min).kind] || 'office';
    }
    // 地方的鑰匙 → 畫面那支用的房間 id
    function uiPlace(loc) {
        if (!loc) return null;
        if (/^office/.test(loc)) return 'office';
        if (loc === 'rehearsal') return 'rehearsal';
        if (loc === 'dormCommon') return 'dorm_common';
        if (loc === 'dormShower') return 'dorm_bath';
        const n = /^dormRoom(\d+)$/.exec(loc); if (n) return 'dorm_bed_' + n[1];
        return 'out';
    }
    const LOC_NAME = { dormCommon: '客廳', dormShower: '淋浴間', rehearsal: '排練室', job: '外出', out: '出門' };
    const locName = (loc) => { if (/^office/.test(loc)) return '辦公室'; const n = /^dormRoom(\d+)$/.exec(loc); return n ? n[1] + ' 號房' : LOC_NAME[loc] || ''; };
    // 遊戲時鐘：只在看著房間時走（一次最多補 1 秒，切出去回來不會暴衝）。排練室還是舊的那支在畫，畫面那支照樣每格叫 advance 讓鐘繼續走
    let lastClock = 0;
    function advance(ms) {
        const t = (ms != null ? ms : performance.now()) / 1000;
        if (lastClock) lifeState().min += Math.min(1, Math.max(0, t - lastClock)) * SPEED / 60;
        lastClock = t;
    }

    function supported(layout) { return /^[123]$/.test(String(layout)) || /^dorm_/.test(String(layout)); }
    function roomType(layout, room) {
        if (layout === 'dorm_common') return 'dormCommon';
        if (layout === 'dorm_bath') return 'dormShower';
        if (layout === 'dorm_bed') { const n = +(String(room || '').match(/(\d+)$/) || [0, 1])[1]; return 'dormRoom' + Math.max(1, Math.min(5, n)); }
        return null;
    }

    function create(host, opts) {
        opts = opts || {};
        const box = document.createElement('div');
        box.className = 'rawo rawr';
        box.innerHTML = '<div class="rawo-pan" tabindex="0" role="region" aria-label="房間，可以左右拖著看"><div class="rawo-scene"><canvas class="rawr-cv"></canvas><div class="rawr-hots"></div></div></div><div class="rawo-track" hidden><span></span></div>';
        host.appendChild(box);
        const pan = box.querySelector('.rawo-pan'), sceneEl = box.querySelector('.rawo-scene'), cv = box.querySelector('canvas'), hots = box.querySelector('.rawr-hots'), track = box.querySelector('.rawo-track');
        const ctx = cv.getContext('2d');
        let level = null, roomId = null, H = null, SCN = null, vb = null, alive = true, painting = false, gen = 0, panMode = false, firstFit = true;
        let members = [];
        const chars = {};      // 練習生 id → 衣櫥角色
        const seen = {};       // 練習生 id → { key: 這件事, loc: 在哪 }（這個畫面上次看到的）
        let viewKey = null;    // 這間的鑰匙：office1～3、dormCommon、dormShower、dormRoomN
        let messSig = '', messParts = {}, messCount = 0;
        const says = document.createElement('div'); says.className = 'rawr-says'; sceneEl.appendChild(says);
        const away = document.createElement('div'); away.className = 'rawr-away'; box.appendChild(away);
        const tidy = document.createElement('div'); tidy.className = 'rawr-tidy'; tidy.hidden = true; box.appendChild(tidy);
        tidy.addEventListener('click', (e) => {
            const b = e.target.closest && e.target.closest('[data-tidy]');
            if (!b) return;
            e.stopPropagation();
            const res = callCleaner(b.dataset.tidy), A = win.AUI || window.AUI;
            if (A && A.toast) A.toast(res.ok ? '清潔來掃過了，地上乾淨了' : res.why, res.ok ? 'success' : 'warn');
            messSig = ''; tidyTxt = null; paintTidy();   // null：剛清乾淨 html 是空字串，跟上次比也要重畫一次把那塊收起來
        });
        const bubbles = new Map();   // 練習生 id → { text, until, el }

        // 人從門出去走完：一間一個畫面、切哪間是這支管的，不讓隔壁換房（goThrough），直接從這間拿掉（opts.travel）
        const travel = (p) => { if (H) H.state.people = H.state.people.filter(q => q !== p); };
        // ── 換房間：開一個新的 home，把這間的人放進去
        function setLevel(layout, keep, room) {
            level = String(layout); roomId = room || roomId;
            const A = W().OS_ROOM_ACTS, DH = W().DORM_HOME;
            if (!A || !supported(level)) return;
            gen++; SCN = null; H = null; hots.innerHTML = '';
            const nowS = () => performance.now() / 1000;
            if (/^dorm_/.test(level)) {
                const type = roomType(level, roomId), sp = DH && DH.special[type];
                if (!sp) return;
                const state = { type, nid: 2000, parcels: [], items: sp.def(), people: [], dorm: { residents: members.map(m => m.id) } };
                H = A.home({ state, chars, now: nowS, dorm: DH, travel, nameOf: id => (members.find(m => m.id === id) || {}).name || '' });
            } else {
                H = A.home({ chars, now: nowS, office: +level, travel });
            }
            viewKey = /^dorm_/.test(level) ? roomType(level, roomId) : 'office' + level;
            Object.keys(seen).forEach(k => delete seen[k]);
            bubbles.clear(); says.innerHTML = '';
            messParts = {}; messSig = ''; messCount = 0;
            firstFit = true;
        }
        function camNear(R) {
            const D = R.dims, xc = (D.iL + D.iR) / 2, c = R.cam;
            const d = z => Math.hypot(xc - c[0], c[1], z - c[2]);
            return d(D.iF) < d(D.iB) ? { front: D.iF, back: D.iB, dir: D.iB > D.iF ? 1 : -1 } : { front: D.iB, back: D.iF, dir: D.iF > D.iB ? 1 : -1 };
        }
        // 要小人：衣櫥還沒好、正忙時 charOf 會回空。以前回空就丟著，要等下一次 sync（畫面重畫）才再要，停在房間不動時那幾位一直畫不出來；
        //   現在記下來，由 tick 照 1、2、4…最多 15 秒再要一次（不另開計時器）；同一位同時只要一通
        const loading = new Set(), retryAt = {};
        function loadChar(m) {
            if (!opts.charOf || chars[m.id] || loading.has(m.id)) return;
            loading.add(m.id);
            const miss = () => { const r = retryAt[m.id] || { n: 0 }; r.n++; r.at = performance.now() + Math.min(15000, 1000 * Math.pow(2, r.n - 1)); retryAt[m.id] = r; };
            Promise.resolve().then(() => opts.charOf(m)).then(c => { if (!alive) return; if (c) { chars[m.id] = c; delete retryAt[m.id]; } else miss(); }, miss).finally(() => loading.delete(m.id));
        }
        function retryChars() {
            const now = performance.now();
            members.forEach(m => { const r = retryAt[m.id]; if (r && now >= r.at && !chars[m.id]) loadChar(m); });
        }
        function sync(list) {
            members = (list || []).slice();
            members.forEach(loadChar);
            if (H) { const ids = new Set(members.map(m => m.id)); H.state.people = H.state.people.filter(p => ids.has(p.who)); }
        }

        // ── 過日子：每人這一刻在做什麼、在哪
        const ROOM_ITEMS = {};   // 別間的家具（只拿 type 和 id；這間用 H 那份）
        function itemsOf(key) {
            if (key === viewKey && H) return H.state.items;
            if (ROOM_ITEMS[key]) return ROOM_ITEMS[key];
            let items = [];
            try {
                if (/^office/.test(key)) items = W().OS_ROOM_ACTS.home({ chars: {}, now: () => performance.now() / 1000, office: +key.slice(6) }).state.items;
                else { const sp = W().DORM_HOME && W().DORM_HOME.special[key]; items = sp ? sp.def() : []; }
            } catch (e) { console.warn('[RAW 房間] 拿不到家具', key, e); }
            return (ROOM_ITEMS[key] = items.map(i => ({ id: i.id, type: i.type, opt:i.opt })));
        }
        // 住哪間：照隔壁 DORM_HOME 的住宿名單（st.dorm.residents＝全團照順序，PER_ROOM 人一間，最多 MAX_ROOMS 間）
        const bedroomOf = (i) => { const DH = W().DORM_HOME || {}; return 'dormRoom' + Math.min(DH.MAX_ROOMS || 5, Math.floor(i / (DH.PER_ROOM || 2)) + 1); };
        function placesFor(m, i, min) {
            const sp = schedPlace(m, min);
            if (sp === 'office') { const lv = opts.officeLevel ? opts.officeLevel() : (/^office/.test(viewKey || '') ? +viewKey.slice(6) : 1); return ['office' + lv]; }
            if (sp === 'rehearsal' || sp === 'job') return [sp];   // 不在這支畫的地方：沒家具，人只是不在這間
            return ['dormCommon', bedroomOf(i), 'dormShower'];
        }
        // 這幾間的家具能做什麼：照隔壁那一組房型（辦公室 N 級／宿舍）的家具目錄 CAT，交給 NpcLife.fromCat 翻成 { 動作: [家具] }
        const CATS = {};
        function catOf(key) {
            const fam = /^office/.test(key) ? key : /^dorm/.test(key) ? 'dorm' : null;
            if (!fam) return [];
            if (CATS[fam]) return CATS[fam];
            let cat = [];
            try {
                const A = W().OS_ROOM_ACTS, DH = W().DORM_HOME, now = () => performance.now() / 1000;
                if (H && (fam === viewKey || (fam === 'dorm' && /^dorm/.test(viewKey || '')))) cat = H.CAT || [];
                else if (fam === 'dorm') { const sp = DH.special.dormCommon; cat = A.home({ state: { type: 'dormCommon', nid: 2000, parcels: [], items: sp.def(), people: [], dorm: { residents: [] } }, chars: {}, now, dorm: DH }).CAT || []; }
                else cat = A.home({ chars: {}, now, office: +fam.slice(6) }).CAT || [];
            } catch (e) { console.warn('[RAW 房間] 拿不到家具目錄', key, e); }
            return (CATS[fam] = cat);
        }
        const CATMAP = {};   // 那幾間 → 翻好的 { 動作: [家具] }（每格每人都要，翻一次就好）
        // 做得出來的動作＝那幾間的家具目錄 CAT 有的動作（扣掉 SKIP）；看電視照隔壁的前提：電視櫃＋沙發都要有（tvSofa 找不到沙發＝noSofa）
        //   吃東西：站在冰箱前吃（fridge 開冰箱找吃的、snack 偷吃點心）只在半夜 NIGHT；
        //   kind cook 只有攪鍋那一段（內建「煮東西」煮完接空手坐餐椅），不給挑——煮飯一律走 cookMeal 那整串（chop→toPot→cook→plate→端盤去空餐椅 eat）
        const NIGHT = [23, 5], FRIDGE_KINDS = new Set(['fridge', 'snack']);
        const isNight = (min) => { const h = hourOf(min); return h >= NIGHT[0] || h < NIGHT[1]; };
        function canOf(room, min) {
            const ks = Object.keys(room.cat || {}).filter(k => !SKIP.has(k)), has = (t) => room.furniture.some(f => f.type === t), night = isNight(min);
            return ks.filter(k => (k !== 'tv' || has('sofa')) && k !== 'cook' && (night || !FRIDGE_KINDS.has(k)));
        }
        function roomFor(keys) {
            const furniture = [], ck = keys.join(',');
            keys.forEach(k => {
                const items=itemsOf(k);
                items.forEach(it=>{
                    const f={id:k+'|'+it.id,type:it.type};
                    if (it.type==='kitchenCounter') {
                        if (k===viewKey) f.kitchen=H.kitchenActs(it).map(x=>x[0]);
                        else {
                            const opt=it.opt || {}, mods=opt.modules || ['sink','stove','drawers'];
                            const seat=items.some(i=>i.type==='diningChair'||i.type==='sofa');
                            f.kitchen=mods.includes('sink') ? ['washDish'] : [];
                            if (seat && mods.includes('sink') && mods.includes('stove')) f.kitchen.push('chop','chopLap');
                            if (opt.appliances!==false && opt.mug!==false && (mods.includes('drawers') || opt.kettleShelf)) {
                                f.kitchen.push('waterCup');
                                if (seat) f.kitchen.push('brewLazy');
                                if (seat && mods.includes('sink')) f.kitchen.push('brew');
                            }
                        }
                    }
                    furniture.push(f);
                });
            });
            const L = NL();
            if (!CATMAP[ck] && L && L.fromCat) { const cat = []; keys.forEach(k => cat.push(...catOf(k))); CATMAP[ck] = L.fromCat(cat); }
            return CATMAP[ck] ? { furniture, cat: CATMAP[ck] } : { furniture };
        }
        // 只在宿舍開放等候。排隊者不持有 fid，隊首的保留名額也要擋住同一輪先挑的人。
        const queueTypes = new Set(['showerStall','bathtub','toilet','bathSink','diningChair','sofa']);
        const impatient = c => ['perfect','showoff'].includes(c.pk) || /J$/i.test(c.mbti);
        const patience = c => impatient(c) ? 8 : c.pk==='timid' || c.pk==='honest' ? 28 : 18;
        const waitingRoom = goal => goal.furn==='toilet' ? 'dormCommon' : goal.fid.split('|')[0];
        function waitStep(m,c,w,rank) {
            const S=lifeState(), now=S.min, goal=w.target, here=waitingRoom(goal)===viewKey;
            const p=here && H.state.people.find(q=>q.who===m.id);
            const a=p && p.act;
            if (here && (!a || a.kind!=='queueWait')) {
                if (w.ready==null && now-w.t0<WALK_MAX) w.until=Math.max(w.until,now+2);
                return;
            }
            if (w.ready==null) {
                w.ready=now;
                w.until=Math.ceil(now+patience(c));
            }
            if (rank || w.noted) return;
            const owner=members.find(x=>S.cards[x.id].life?.cur?.fid===goal.fid);
            if (!owner) return;
            const other=S.cards[owner.id], use=other.life.cur;
            const user=H.state.people.find(q=>q.who===owner.id), act=user && user.act;
            const closed=['showerStall','bathtub','toilet'].includes(goal.furn);
            const elapsed=now-use.t0-(use.walk || 0);
            if (viewKey===goal.fid.split('|')[0] && (!act || String(act.fid)!==goal.fid.split('|')[1])) return;
            if (now-w.ready<(closed?1.4:3) || elapsed<(closed?2:6)) return;
            const t=performance.now()/1000;
            if (closed && !w.knocked) {
                w.knocked=now;
                if (a) { a.cue='queueKnock'; a.cueAt=t; say(m.id,'好了沒？',owner.id); }
                const slow=other.pk==='lazy' || other.pk==='nightowl' || /P$/i.test(other.mbti);
                const left=use.until-now-(act?.kind==='shower' ? H.tailLen(use.kind) : 0);
                if (left>0 && !use.answered) {
                    use.answered=true;
                    const factor=slow?1.5:.72;
                    use.until+=left*(factor-1);
                    // 只縮放敲門後尚未播完的段落，沖水、出浴和擦頭髮仍走原本的路線。
                    if (act && viewKey===goal.fid.split('|')[0]) act.pace={at:t,rate:1/factor};
                }
                return;
            }
            if (!a || closed && now-w.knocked<5 || elapsed<7) return;
            a.cue='queueNag'; a.cueAt=t;
            say(m.id,closed?'用好了就換我啦。':goal.furn==='sofa'?'躺好久了，換我坐一下嘛。':'我也等好久了耶。',owner.id);
            w.noted=true;
            const log=S.queueNotes || (S.queueNotes=[]);
            let pair=log.find(r=>r.from===m.id && r.to===owner.id);
            if (!pair) { pair={from:m.id,to:owner.id,count:0}; log.push(pair); }
            pair.count++; pair.apart=false;
        }
        function meetAgain(S) {
            for (const pair of S.queueNotes || []) {
                if (pair.count<2) continue;
                if (S.loc[pair.from]!==S.loc[pair.to]) { pair.apart=true; continue; }
                if (S.loc[pair.from]!==viewKey || homeOf(viewKey)!=='dorm') continue;
                const a=H.state.people.find(p=>p.who===pair.from), b=H.state.people.find(p=>p.who===pair.to);
                if (!a || !b || a.out || b.out || a._leaving || b._leaving || a._entering || b._entering) continue;
                const t=performance.now()/1000;
                const pos=p=>p.walk?W().OS_ROOM_LIVE.walkAt(p.walk.path,t-p.walk.t0,.55):p;
                const x=pos(a),y=pos(b),d=Math.hypot(x.x-y.x,x.z-y.z);
                if (d>1.65) pair.apart=true;
                if (pair.apart && d<1.15 && ![a,b].some(q=>['nap','lie','shower','toilet'].includes(q.act?.kind)) && !S.cards[a.who].life.cur?.target && !S.cards[b.who].life.cur?.target) {
                    say(a.who,'下次別又讓我等那麼久喔。',b.who);
                    pair.count=0;
                }
            }
        }

        function lifeTick() {
            const L = NL();
            if (!L || !H) return;
            catPack();
            if (/^dormRoom/.test(viewKey)) H.state.bedMess=messOf('dorm');
            if (viewKey==='dormCommon') { H.state.rawKitchen=true; H.state.kitchenMess=messOf('dorm'); }
            const S = lifeState(), min = Math.floor(S.min), busy = {};
            const ms=messOf('dorm'), pairs=ms.shoes || (ms.shoes={});
            if (homeOf(viewKey)==='dorm') H.state.shoePairs=pairs;
            let moved = false;
            // 地上照時間和人數變髒（一個家一份）
            if (L.messTick) {
                const dt = S.messAt != null ? S.min - S.messAt : 0;
                // 一次超過 2 小時＝換天撥鐘（不是看著房間一分一分走）：那段大多是晚上，大家的位置還停在撥之前，辦公室照「沒人」算，不然一撥就髒到底
                if (dt > 0) ['dorm', 'office'].forEach(h => { const n = h === 'office' && dt > 120 ? 0 : members.filter(m => homeOf(S.loc[m.id]) === h).length; L.messTick(messOf(h), Math.min(dt, 1440), n); });
                // 辦公室沒有垃圾桶和掃具、團員不打掃：公司請的清潔人員每晚 22:00 後來一次（錢算在房租雜支裡），隔天早上是乾淨的；白天有人待著照樣慢慢變髒
                if (dt > 0 && S.messAt != null && Math.floor((S.messAt - 1320) / 1440) < Math.floor((S.min - 1320) / 1440)) {
                    const om = messOf('office'), fresh = L.newMess ? L.newMess() : null;
                    if (om && fresh) Object.keys(om).forEach(k => { om[k] = fresh[k] != null ? fresh[k] : 0; });
                }
                S.messAt = S.min;
            }
            const duty = dutyMember(min);
            // 誰正在用哪件：先把每個人手上那件都記上（以前是照名單順序邊挑邊記，排前面的人看不到排後面的人正在用的，兩個人會挑到同一個水槽疊在一起）
            members.forEach(m => { const cc = cardOf(m).life && cardOf(m).life.cur; if (cc && cc.fid != null) busy[cc.fid] = (busy[cc.fid] || 0) + 1; });
            const lines=new Map();
            const join=(id,w)=>{
                const key=w.target.fid;
                if (!lines.has(key)) {
                    lines.set(key,[]);
                    busy[key]=(busy[key] || 0)+1;
                }
                const line=lines.get(key);
                line.push(id);
                return line.length-1;
            };
            members.filter(m=>S.cards[m.id].life?.cur?.target)
                .sort((a,b)=>S.cards[a.id].life.cur.t0-S.cards[b.id].life.cur.t0)
                .forEach(m=>join(m.id,S.cards[m.id].life.cur));
            // 做一整套菜的人留一張餐椅：那串最後端盤走去「沒人坐的餐椅」坐下吃（隔壁 freeDiningChair，找不到就站在檯前收掉），
            //   做飯那段被坐著發呆的人坐走就沒地方吃。做飯的人每格先佔一張（已經端著盤子走去、坐下吃的那張優先），記進 busy，別人不會再挑去坐；
            //   一張空餐椅都沒有就不開始做（下面把檯面記成有人在用），等有人起來
            const holdSeat = (m, fid) => {
                const k = String(fid).split('|')[0], q = k === viewKey && H.state.people.find(z => z.who === m.id);
                const at = q && (q.act && ['eat','coffeeSeat','mealUp'].includes(q.act.kind) ? q.act.fid : q.walk && q.walk.then && ['eat','coffeeSeat','mealUp'].includes(q.walk.then.kind) ? q.walk.then.fid : null);
                const ch = at != null ? { id: at } : itemsOf(k).find(it => it.type === 'diningChair' && !busy[k + '|' + it.id]);
                if (ch) busy[k + '|' + ch.id] = (busy[k + '|' + ch.id] || 0) + 1;
            };
            members.forEach(m => { const cc = cardOf(m).life && cardOf(m).life.cur; if (cc && ['cookMeal','brewDrink','brewLazy'].includes(cc.id) && cc.fid != null) holdSeat(m, cc.fid); });
            members.forEach((m, i) => {
                const c = cardOf(m), keys = placesFor(m, i, min);
                arrived(m, c, S.min);
                if (c.life && c.life.cur && !L.act(c.life.cur.id)) c.life.cur = null;   // 存檔裡正在做的事已經沒有了（12-12 拿掉的那包）：丟掉重挑，不然 NpcLife 收尾那步每格丟錯
                const mine = c.life && c.life.cur && c.life.cur.fid;
                const b = Object.assign({}, busy); if (mine != null && !(--b[mine] > 0)) delete b[mine];   // 自己手上那件不算別人在用
                let cur;
                const room = roomFor(keys), cooking = c.life && c.life.cur && /^cookMeal/.test(c.life.cur.id), hm = homeOf(keys[0]), dm = duty(hm);
                let can = canOf(room, min);
                if (!cooking && !room.furniture.some(f => f.type === 'diningChair' && !b[f.id])) {   // 沒空餐椅：好好吃的那串先不做；有沙發的話習慣差的照樣端去沙發吃，沒沙發＝檯面當作有人在用（等，不是房間沒得吃、出門）
                    if (can.includes('chopLap') && room.furniture.some(f => f.type === 'sofa')) can = can.filter(k => k !== 'chop');
                    else can = can.filter(k => k !== 'chop' && k !== 'chopLap');
                }
                if (!room.furniture.some(f => (f.type==='sofa' || f.type==='diningChair') && !b[f.id])) can=can.filter(k=>k!=='brew' && k!=='brewLazy');
                if (hm) { room.mess = messOf(hm); room.resident = m.id; if (dm) room.duty = cardOf(dm).who; }
                const goal=c.life?.cur?.target, line=goal && lines.get(goal.fid);
                const turn=goal && line[0]===m.id && b[goal.fid]===1;
                const queues=hm==='dorm' && members.length>1 ? queueTypes : null;
                try { cur = L.at(c, room, min, { can, busy:b, queueTypes:queues, turn, patience:patience(c) }); } catch (e) { console.warn('[RAW 房間] 過日子算不出來', m.name, e); return; }
                if (!cur) return;
                if (cur.fid !== mine) {   // 換了一件：舊的那件少一個人、新的那件多一個
                    if (mine != null && !(--busy[mine] > 0)) delete busy[mine];
                    if (cur.fid != null) busy[cur.fid] = (busy[cur.fid] || 0) + 1;
                    if (['cookMeal','brewDrink','brewLazy'].includes(cur.id) && cur.fid != null) holdSeat(m, cur.fid);
                }
                tidyStep(m, c, cur, keys);
                const prev = S.loc[m.id];
                if (cur.target) {
                    const rank=goal ? line.indexOf(m.id) : join(m.id,cur);
                    cur.rank=rank;
                    cur.pose=impatient(c)?'queueTap':c.pk==='honest'||c.pk==='diligent'?'queueFold':'queuePhone';
                    waitStep(m,c,c.life.cur,rank);
                }
                const loc = cur.target ? waitingRoom(cur.target) : cur.away ? 'out' : cur.fid != null ? String(cur.fid).split('|')[0] : (prev && keys.includes(prev) ? prev : keys[0]);
                if (loc !== prev) { S.loc[m.id] = loc; moved = true; }
                // 存檔照作息先結算，畫面另持有這一趟的鞋。切房時直接讀終態，不依賴舊場景的回呼。
                const inside=homeOf(loc)==='dorm', crossing=prev && inside!==(homeOf(prev)==='dorm');
                const trip=crossing && L.shoeTrip(c,inside);
                let pair=pairs[m.id];
                if (crossing && !inside) delete pairs[m.id];
                if (crossing && inside) {
                    let slot=0;
                    while (Object.values(pairs).some(s=>s.slot===slot)) slot++;
                    const color=chars[m.id] && W().ROOM_FURNITURE.shoeColorOf(chars[m.id]);
                    pair=pairs[m.id]={slot,loose:trip==='kickHome',color:color || ['#8a6a52','#d8c3a0']};
                }
                // 非客廳視角也結算位置。小人晚一拍載入時，補上同一雙鞋的外套紀錄。
                if (inside && pair && pair.coat===undefined && chars[m.id]?.panel?.W) {
                    const coat=W().ROOM_FURNITURE.coatOf(chars[m.id],pair.loose && itemsOf('dormCommon').some(i=>i.type==='sofa'));
                    pair.coat=coat;
                }
                stage(m,cur,loc,viewKey==='dormCommon' && trip,pair);
            });
            if (moved && opts.onMove) { try { opts.onMove(); } catch (e) { } }
            if (/^dormRoom/.test(viewKey)) {
                const beds=H.state.bedMess.beds || {};
                for (const it of H.state.items) {
                    const b=beds[viewKey+'|'+it.id];
                    if (!b || b.noted) continue;
                    const ob=lastObjs && lastObjs[it.id];
                    if (!ob || !ob.svg.includes('rf-rumpled')) continue;
                    const spot=ob.spots.fold;
                    const passer=H.state.people.find(p=>{
                        if (p.who===b.by || !p.walk || p._leaving || L.tidyOf(S.cards[p.who])<1.6) return false;
                        const pos=W().OS_ROOM_LIVE.walkAt(p.walk.path,performance.now()/1000-p.walk.t0,.55);
                        return Math.hypot(pos.x-spot.x,pos.z-spot.z)<1.25;
                    });
                    if (passer) { say(passer.who,'被子也摺一下嘛。',b.by); b.noted=true; break; }
                }
            }
            if (viewKey==='dormCommon' && lastObjs) {
                const sofa=H.state.items.find(i=>i.type==='sofa');
                const seats=sofa && lastObjs[sofa.id]?.spots.seats;
                const door=doorFor('out'), spot=door && lastObjs[door.id]?.spots.use;
                // 有人坐到（或躺到）放著外套的那一格：外套掛回門口，不會蓋在他身上。外套佔哪一格＝pair.slot 對座位數取餘數，跟 os_room_acts.js 的 coatSpot 同一個算法
                if (seats) for (const [who,pair] of Object.entries(pairs)) {
                    if (!pair.coat?.sofa || H.state.people.some(p=>p.who===who && p.threshold)) continue;
                    const slot=(pair.slot || 0)%seats.length;
                    if (H.state.people.some(p=>{ const a=p.act; return a && !p.walk && (a.fid===sofa.id || a.seat===sofa.id) && !/Coat$/.test(a.kind) && a.kind!=='queueWait' && (a.kind==='nap' || (a.slot || 0)===slot); })) pair.coat.sofa=false;
                }
                for (const [who,pair] of Object.entries(pairs)) {
                    const coat=seats && pair.coat?.sofa && !pair.coat.noted;
                    const shoes=spot && pair.loose && !pair.noted;
                    if ((!coat && !shoes) || H.state.people.some(p=>p.who===who && p.threshold)) continue;
                    let bySofa=false;
                    const passer=H.state.people.find(p=>{
                        if (p.who===who || !p.walk || p._leaving || L.tidyOf(S.cards[p.who])<1.6) return false;
                        const w=W().OS_ROOM_LIVE.walkAt(p.walk.path,performance.now()/1000-p.walk.t0,.55);
                        const near=s=>Math.hypot(w.x-s.x,w.z-s.z)<1.25;
                        bySofa=coat && seats.some(s=>near(s.stand));
                        return bySofa || shoes && near(spot);
                    });
                    if (passer) {
                        if (bySofa) {
                            say(passer.who,'外套掛一下，沙發沒地方坐了。',who); pair.coat.noted=true;
                        } else { say(passer.who,'鞋子排好啦，差點踩到。',who); pair.noted=true; }
                        break;
                    }
                }
            }
            meetAgain(S);
            dutyNag(min);
            keepLife();
        }
        // 做完一件事：弄亂的記下來（誰弄的）、收拾的清掉（收的人心情小加）；開始收別人弄的＝邊收邊唸那個人（家事碎念那組台詞，一次）
        const CLEAN = new Set(['tidyDishes', 'washDishes', 'trashOut', 'sweepFloor', 'mopFloor']);
        function tidyStep(m, c, cur, keys) {
            const S = lifeState(), L = NL(), key = cur.id + '@' + cur.t0;
            S.prev = S.prev || {};
            const pv = S.prev[m.id];
            if (pv && pv.key === key) return;
            S.prev[m.id] = { key, id: cur.id, home: homeOf(keys[0]) };
            if (!L.messAfter) return;
            if (pv && pv.home && (pv.id==='brewLazy' || pv.id==='cookMealLazy')) {
                const q=H.state.people.find(z=>z.who===m.id), target=q && q.kitchenResult && q.kitchenResult.table;
                const table=itemsOf('dormCommon').find(i=>i.type==='diningTable');
                messOf(pv.home).cupTable=target || (table && table.id);
            }
            if (pv && pv.home && L.messAfter(messOf(pv.home), pv.id, m.id) === 'clean') c.mood = Math.min(100, (+c.mood || 0) + 2);
            const ms = messOf(homeOf(keys[0]));
            if (!CLEAN.has(cur.id) || !ms || !ms.by || ms.by === m.id) return;
            const who = members.find(x => x.id === ms.by);
            ms.by = '';
            if (!who) return;
            nag(m, who, 1, cur.id === 'trashOut' ? 'trash' : 'plates');
        }
        // 唸人：a 唸 b；兩邊心情小扣，值日沒收那種熟度也記一筆。
        //   台詞：「家事碎念與親密互動」那組混著碎念和親密（碰拳、抱一下），碎念只有兩句、照家事種類分（空盤＝完美主義唸懶鬼那句、零食垃圾＝勤奮唸吃貨那句），
        //   所以照這次是哪種亂借那一對的個性去挑、通用的親密句排掉；兩個人的個性不用剛好是那一對
        const NAG_AS = { plates: ['perfect', 'lazy'], trash: ['diligent', 'foodie'] }, NAG_TOPIC = '家事碎念與親密互動';
        function nagLine(kind, a) {
            const L = NL(), pr = NAG_AS[kind];
            if (!pr) return null;
            const generic = new Set();
            for (let i = 0; i < 8; i++) { const g = L.line({ pk: '_' }, NAG_TOPIC, { partner: { pk: '_' } }); if (g) generic.add(g.text); }
            for (let i = 0; i < 10; i++) { const ln = L.line({ pk: pr[0], who: cardOf(a).who }, NAG_TOPIC, { partner: { pk: pr[1] } }); if (ln && ln.text && !generic.has(ln.text)) return ln; }
            return null;
        }
        function nag(a, b, level, kind) {
            const ca = cardOf(a), cb = cardOf(b), ln = nagLine(kind, a);
            if (ln) { say(a.id, ln.text, b.id); if (ln.text2) setTimeout(() => { if (alive) say(b.id, ln.text2, a.id); }, 2200); }
            lifeState().lastNag = { a: a.id, b: b.id, text: ln ? ln.text : '', text2: ln ? ln.text2 || '' : '', kind, duty: level > 1 };   // 唸人的人不一定在看的這間（泡泡看不到）：最後一次記著
            ca.mood = Math.max(0, (+ca.mood || 0) - 1); cb.mood = Math.max(0, (+cb.mood || 0) - 2);
            const r = RAW();
            if (level > 1 && r && r.relApply) { try { r.relApply(a.id, b.id, { delta: -3, text: a.name + '唸' + b.name + '：值日沒收' }); } catch (e) { } }
        }
        // 值日的人偷懶：宿舍髒到門檻（碗盤 3、垃圾 3 包、地上 70）他還沒在收，挑一位在宿舍、最愛乾淨、不是懶鬼的室友唸他（遊戲裡一天最多一次）
        function dutyNag(min) {
            const S = lifeState(), L = NL(), dm = dutyMember(min)('dorm'), ms = messOf('dorm');
            if (!dm || !ms || !L.tidyOf) return;
            const dayKey = (DAY ? DAY.key : 'd' + Math.floor(min / 1440)) + '|' + dm.id;
            S.nagged = S.nagged || {};
            if (S.nagged[dayKey]) return;
            const dirty = (+ms.plates || 0) + (+ms.dishes || 0) + (+ms.cups || 0) >= 3 || (+ms.trash || 0) >= 3 || (+ms.dust || 0) >= 70;
            if (!dirty || !hourOf(min) || hourOf(min) < 8) return;
            const cd = cardOf(dm), cur = cd.life && cd.life.cur;
            if (cur && CLEAN.has(cur.id)) return;
            const pick = members.filter(x => x.id !== dm.id && homeOf(S.loc[x.id]) === 'dorm' && cardOf(x).pk !== 'lazy').sort((x, y) => L.tidyOf(cardOf(y), {}) - L.tidyOf(cardOf(x), {}))[0];
            if (!pick) return;
            S.nagged = { [dayKey]: true };   // 只留今天那筆
            nag(pick, dm, 2, (+ms.trash || 0) >= 3 && (+ms.plates || 0) + (+ms.dishes || 0) + (+ms.cups || 0) < 3 ? 'trash' : 'plates');
        }
        // 畫面上：這位要不要在這間、在的話照這件事做
        //   切過來看（這個畫面第一次看到他，或他本來就在這間）：他早就在做了＝直接擺在動作中（doAct 帶 since：不走路、開場那段算演完、串好的下一段接到現在那段），頭上那句用做事中的（phase ''）；
        //   真的從別間走過來：從那扇門開門進來（隔壁 doorIn），站定了才去做；要走去別間：走到門口開門出去（doorOut），沒有門（辦公室）才走到畫面前緣
        function stage(m, cur, loc, trip, pair) {
            const st = H.state, key = cur.target ? 'wait@'+cur.t0+'#'+cur.rank : cur.id + '@' + cur.t0, was = seen[m.id];
            let p = st.people.find(q => q.who === m.id);
            const here = loc === viewKey && !!chars[m.id];
            // 課表能從寢室直接跳到外面。在客廳看時補播通過兩個門的路程。
            if (trip && !here && !p && chars[m.id] && was) {
                const from=doorFor(was.loc);
                if (from) {
                    p={id:st.nid++,who:m.id,x:0,z:0,shoes:trip==='goOutside'?'slide':null};
                    st.people.push(p);
                    H.doAct(p,from,trip==='goOutside'?'doorIn':trip);
                    if (trip==='goOutside' && pair?.coat) p.coatOff=true;
                    p._passing={trip,pair};
                }
            }
            if (p && p._passing) {
                if (p.threshold || p.act || p.walk) return;
                const pass=p._passing; delete p._passing;
                if (!here) { leave(p,loc,pass.trip==='goOutside' && pass.trip,pass.pair); return; }
            }
            if (p && p._leaving) { if (p.out || (!p.walk && !p.act)) { st.people = st.people.filter(q => q !== p); p = null; } else return; }
            if (p && p._entering) {
                if (p.threshold || p.act && p.act.kind === 'doorIn') return;   // 還在開門進來
                p._entering = false;
                if (here) { seen[m.id] = { key, loc }; apply(p, cur); lineOf(m, cur, 'start'); return; }
            }
            if (was && was.key === key && was.loc === loc && (!!p === here)) { if (!cur.target) midLine(m, cur); return; }
            seen[m.id] = { key, loc };
            if (p && !here) { leave(p, loc, trip, pair); return; }
            if (!here) return;
            if (!p) {
                const from = was && was.loc !== loc ? was.loc : null;
                p = { id: st.nid++, who: m.id, x: 0, z: 0, act: null, shoes:homeOf(loc)==='dorm'?'slide':null };
                if (from || trip) {
                    const door = doorFor(from || "out");
                    if (door) {
                        p.out = { fid: door.id }; st.people.push(p);
                        try { H.doAct(p, door, trip || 'doorIn'); } catch (e) { console.warn('[RAW 房間] 開門進來沒接上', e); }
                        if (p.act && p.act.kind === 'doorIn') { p._entering = true; return; }
                        p.out = null;   // 門的路線算不出來：照舊從門口走過去
                    } else st.people.push(p);
                    const at = doorSpot(from); p.x = at.x; p.z = at.z;
                    apply(p, cur); lineOf(m, cur, 'start'); return;
                }
                const D = (H.R || H.room()).dims;
                p.x = rnd(D.iL + 0.5, D.iR - 0.5); p.z = (D.iF + D.iB) / 2 + rnd(-0.3, 0.3);
                st.people.push(p);
                { const lc = cardOf(m).life && cardOf(m).life.cur; if (lc) lc.arr = true; }   // 早就在做了：擺在動作中，不算走路（cur 是 at() 回的複本，記在卡片那份）
                apply(p, cur, Math.max(0, (lifeState().min - cur.t0 - (cur.walk || 0)) * 60 / SPEED));
                lineOf(m, cur, '');
                return;
            }
            apply(p, cur);
            lineOf(m, cur, 'start');
        }
        // 走到才起算：NpcLife 選到一件事就從那一分鐘算時間，畫面上的人還要先走過去（別間來的還要開門）；倒垃圾這種短的會被走路吃光、甚至還沒走到就結束（手機那頁慢、房間大更明顯）。
        //   畫面上的人還在路上：結束時間頂在現在之後（這件事不會先結束）；走到、動作開始播：結束＝現在＋這件事原本的長度。
        //   走路花的分鐘記在 cur.walk，NpcLife 結算時扣掉（睡覺吃飯的長度不變）；t0 不動（seen／tidyStep 的鑰匙用它）。
        //   切過來看時直接擺在動作中的（since）記成已經走到；走超過 WALK_MAX 分鐘（卡住）就不等了
        const WALK_KINDS = new Set(['doorIn', 'doorOut']), WALK_MAX = 20;
        function arrived(m, c, now) {
            const cur = c.life && c.life.cur;
            if (!cur || cur.fid == null || !cur.kind || !H) return;
            const p = H.state.people.find(q => q.who === m.id);
            if (!p || p._leaving) return;
            // 跨家具收尾時，保留原本的檯面直到放下道具。離開畫面的模擬仍用預排時間。
            if (['chop','chopLap','brew','brewLazy','waterCup','dispenser','bottleSip','washDish'].includes(cur.kind) && !p._entering) {
                if (p.kitchenResult) { cur.until=Math.min(cur.until,Math.max(cur.t0+1,Math.floor(now))); return; }
                if (p.act || p.walk || p.kitchenWait) cur.until=Math.max(cur.until,now+1);
            }
            if (cur.id==='wakeBed' || cur.id==='wakeLazy') {
                if (p.act || p.walk || p.bedWait) cur.until=Math.max(cur.until,now+1);
                else cur.until=Math.min(cur.until,Math.max(cur.t0+1,Math.floor(now)));
                return;
            }
            if (cur.arr) return;
            if (cur.dur0 == null) cur.dur0 = cur.until - cur.t0;
            const w = now - cur.t0;
            if (w > WALK_MAX) { cur.arr = true; return; }
            // 還在路上：開門進來、走路、還在收上一件（從沙發站起來）、先去拿遙控器
            if (p._entering || p.walk || !p.act || WALK_KINDS.has(p.act.kind) || String(p.act.fid) !== String(cur.fid).split('|')[1]) { cur.until = Math.max(cur.until, now + 0.5); return; }
            cur.arr = true;
            const need = H.minLen ? H.minLen(cur.kind) * SPEED / 60 : 0;   // 這件事的動作最短要播多久（開頭＋收尾）：短過它的話收尾（沖水、站起來）還沒播完就被下一件換掉
            if (w <= 0 && !(need > cur.dur0)) return;
            cur.walk = Math.max(0, w); cur.until = now + Math.max(cur.dur0, need);
            if (p.act.endAt != null) p.act.endAt = performance.now() / 1000 + (cur.until - now) * 60 / SPEED - (H.tailLen ? H.tailLen(cur.kind) : 0);   // 淋浴這種會一直繞的：留時間給洗完接著做的（擦頭髮）
        }
        // 台詞包沒有自己那組的事，借同一件事的台詞（坐著滑手機＝書桌滑手機那組）
        const LINE_AS = { phoneSit: 'phoneDesk', benchPhone: 'phoneDesk', tidyDishes: 'washDishes', sweepFloor: 'cleanFloor' };   // 拖地有自己那組台詞，不借掃地的
        const lineAt = (c, id, o) => NL().line(c, id, o) || (LINE_AS[id] ? NL().line(c, LINE_AS[id], o) : null);
        function lineOf(m, cur, phase) {
            if (cur.target) { say(m.id,null); return; }
            const c = cardOf(m), t = Math.floor(lifeState().min);
            const ln = (phase && lineAt(c, cur.id, { phase, t })) || lineAt(c, cur.id, { phase: '', t });
            say(m.id, ln ? ln.text : null);
            bubbles.get(m.id) && (bubbles.get(m.id).mid = performance.now() + 9000);
        }
        // since：這件事幾秒前就開始了（切過來看時直接擺在動作中）；沒給＝現在才開始、走過去
        function apply(p, cur, since) {
            if (cur.target) {
                const goal=cur.target;
                const it=goal.furn==='toilet' ? doorFor('dormShower') : H.state.items.find(i=>String(i.id)===goal.fid.split('|')[1]);
                H.waitBeside(p,it,cur.rank,cur.pose);
                return;
            }
            const fid = cur.fid != null ? String(cur.fid).split('|') : null;
            const it = fid && fid[0] === viewKey && H.state.items.find(i => String(i.id) === fid[1]);
            if (it && cur.kind) {
                try {
                    const waking=cur.id==='wakeBed'||cur.id==='wakeLazy';
                    if (waking || cur.id==='sleep' && cur.wake) {
                        const pajamas=cur.pajamas && H.state.items.some(i=>i.type==='wardrobe');
                        p.outfit=pajamas && (waking || since!=null) ? 'pajamas' : null;
                    }
                    H.doAct(p, it, cur.id==='sleep' && cur.wake && since!=null ? 'lie' : cur.kind, since != null ? { since } : undefined);
                    // 這件事做到遊戲裡幾點＝現實第幾秒結束：動作快結束才播收尾那段（關電視、跳下床）
                    const endAt = performance.now() / 1000 + (cur.until - lifeState().min) * 60 / SPEED - (H.tailLen ? H.tailLen(cur.kind) : 0), tgt = p.walk ? p.walk.then : p.act;
                    if (tgt) tgt.endAt = endAt;
                    return;
                } catch (e) {
                    // 衣櫥快取剛把這位收掉（跟 draw 那段同一種）：丟掉手上那份、重新要，下一輪再接這件事
                    if (/dispose/i.test(String(e && e.message))) { members.forEach(m => { delete chars[m.id]; }); sync(members); return; }
                    console.warn('[RAW 房間] 動作沒接上', cur.kind, e);
                }
            }
            // 站著發呆、沒椅子站著吃：在地上走走
            const D = (H.R || H.room()).dims;
            try { H.walk(p, { x: rnd(D.iL + 0.4, D.iR - 0.4), z: rnd(Math.min(D.iF, D.iB) + 0.4, Math.max(D.iF, D.iB) - 0.4) }); } catch (e) { }
        }
        // 要去的地方在哪扇門：淋浴間＝通淋浴間的門、寢室＝選寢室的門、客廳／外面／辦公室＝地墊那個出口；辦公室沒有門＝走到畫面前緣
        function doorFor(loc) {
            if (!H || !loc) return null;
            const items = H.state.items, to = (it) => it.opt && it.opt.to;
            if (loc === 'dormShower') return items.find(it => it.type === 'roomDoor' && to(it) === 'dormShower');
            if (/^dormRoom/.test(loc)) return items.find(it => it.type === 'roomDoor' && to(it) === 'dormPick');
            return items.find(it => it.type === 'dormExit') || items.find(it => it.type === 'roomDoor' && to(it) === 'dormCommon');
        }
        function doorSpot(loc) {
            const it = doorFor(loc), ob = it && lastObjs && lastObjs[it.id], u = ob && ob.spots && (ob.spots.use || ob.spots.S);
            if (u && u.x != null) return { x: u.x, z: u.z };
            const D = (H.R || H.room()).dims, cn = camNear(H.R || H.room());
            return { x: (D.iL + D.iR) / 2 + rnd(-0.6, 0.6), z: cn.front + cn.dir * 0.1 };
        }
        // 要走去別間：有門＝走到門口開門出去（隔壁 doorOut，出去走完 travel 把他從這間拿掉）；客廳通寢室那扇先記去哪間（p.dest）
        function leave(p, loc, trip, pair) {
            p._leaving = true; p._entering = false;
            const b = bubbles.get(p.who); if (b && b.el) b.el.remove();   // 只從表裡拿掉的話，畫好的那顆留在畫面上（paintSays 只收表裡有的）
            bubbles.delete(p.who);
            const door = doorFor(loc);
            if (door) {
                if (/^dormRoom/.test(loc)) p.dest = loc;
                if (trip) { delete p.coatOff; p.departPair=pair; }
                try { H.doAct(p, door, trip || 'doorOut'); } catch (e) { console.warn('[RAW 房間] 開門出去沒接上', e); }
                if (p.threshold || p.out || p.walk || (p.act && p.act.kind === 'doorOut')) return;
            }
            try { H.walk(p, doorSpot(loc)); } catch (e) { H.state.people = H.state.people.filter(q => q !== p); }
        }
        // ── 頭上冒一句（台詞包 os_npc_life_lines.js 照個性挑）
        // to：對誰講（有＝講話泡泡、帶尖尾巴；沒有＝自己做事時的想法泡泡、底下一串小圓點）
        function say(id, text, to) {
            const b = bubbles.get(id);
            if (!text) { if (b) b.until = 0; return; }
            const now = performance.now();
            bubbles.set(id, Object.assign(b || {}, { text, to: to || null, until: now + 5000, born: b && b.text === text ? b.born : now }));   // born：誰後冒出來（疊到時後來的那顆讓）
        }
        function midLine(m, cur) {
            const b = bubbles.get(m.id), now = performance.now();
            if (!b || !b.mid || now < b.mid) return;
            b.mid = now + 9000 + Math.random() * 6000;
            if (Math.random() < 0.5) { const ln = lineAt(cardOf(m), cur.id, { phase: '', t: Math.floor(lifeState().min) }); if (ln) say(m.id, ln.text); }
        }
        // 頭在哪：這個人這一格的 svg（房間座標）放進一張藏起來、有排版的 svg 量頭那塊的外框；跟腳底投影點的差記起來，
        //   換動作（坐下、躺下、走路）才重量，平常每格只是腳底投影＋這個差（不另開計時器、不每格量）
        let meas = null;
        function headOff(q, R) {
            try {
                if (!meas) { meas = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); meas.setAttribute('aria-hidden', 'true'); meas.style.cssText = 'position:fixed;left:-30000px;top:0;visibility:hidden;pointer-events:none'; document.body.appendChild(meas); }
                meas.setAttribute('viewBox', vb.join(' ')); meas.setAttribute('width', vb[2]); meas.setAttribute('height', vb[3]);
                meas.innerHTML = q.svg;
                const hd = meas.querySelector('[data-mochi="head"]') || meas.querySelector('[data-mochi="head-back"]') || meas.firstElementChild;
                const r = hd.getBoundingClientRect(), o = meas.getBoundingClientRect(), fp = R.project(q.x, 0, q.z);
                meas.innerHTML = '';
                if (!r.width) return null;
                return { dx: r.left - o.left + vb[0] + r.width / 2 - fp[0], dy: r.top - o.top + vb[1] - fp[1], hw: r.width };
            } catch (e) { return null; }
        }
        function paintSays(fr) {
            const now = performance.now(), list = H.state.people.filter(p => chars[p.who] && !p.out);
            const pos = {}, who = {};
            // 躺下或入浴的人併入家具，畫面人數減少時仍要找到旁邊說話的人。
            if (fr && fr.people) list.forEach((p,i)=>{
                const q=fr.people.length===list.length ? fr.people[i] : fr.people.find(v=>v.svg.startsWith('<g data-pid="'+p.id+'"'));
                if (q) { pos[p.who]=q; who[p.who]=p; }
            });
            const live = new Set(), place = [], bw = says.clientWidth, bh = says.clientHeight, PAD = 6;
            // 畫面看得到的那塊（手機上場景比框寬、會跟著人平移）：碰邊照這塊推，不是照整張場景
            const sr = bubbles.size ? says.getBoundingClientRect() : null, vr = sr ? box.getBoundingClientRect() : null;
            const minX = sr ? Math.max(0, vr.left - sr.left) + PAD : PAD, maxX = sr ? Math.min(bw, vr.right - sr.left) - PAD : bw - PAD;
            // 上緣：畫面頂，也不蓋到上面那排換房間的鈕（同一個鏡頭框裡、有顯示的那幾排）
            let minY = sr ? Math.max(0, vr.top - sr.top) + PAD : PAD;
            const cam = sr && box.closest('.rawa-cam'), keep = [];   // keep：鏡頭框上的字牌（房名、REC），泡泡當它們是已經放好的框、避開
            if (cam) { cam.querySelectorAll('.rawa-roomsw:not([hidden]), .rawa-dormsw:not([hidden])').forEach(e => { const r = e.getBoundingClientRect(); if (r.height) minY = Math.max(minY, r.bottom - sr.top + PAD); });
                cam.querySelectorAll('.rawa-place, .rawa-rec').forEach(e => { const r = e.getBoundingClientRect(); if (r.width) keep.push({ l: r.left - sr.left, t: r.top - sr.top, w: r.width, h: r.height }); }); }
            bubbles.forEach((b, id) => {
                const q = pos[id];
                if (!q || b.until < now || q.x == null || !bw) return;
                live.add(id);
                const kind = b.to ? 'is-talk' : 'is-think';
                if (!b.el) { b.el = document.createElement('div'); b.el.innerHTML = '<span class="rawr-say-t"></span><i class="rawr-say-tail" aria-hidden="true"></i>'; says.appendChild(b.el); b.w = 0; }
                if (b.kind !== kind) { b.el.className = 'rawr-say ' + kind; b.kind = kind; b.w = 0; }
                const t = b.el.firstChild; if (t.textContent !== b.text) { t.textContent = b.text; b.w = 0; if (b.one) { b.one = false; b.el.classList.remove('is-one'); } }
                // 動作換了（或還沒量過）才重量頭
                const p = who[id], sig = (p && p.act ? p.act.kind + '|' + (p.act.fid || '') : '') + (p && p.walk ? '|w' : '');
                if (b.sig !== sig || !b.off) { b.off = headOff(q, fr.R) || b.off || { dx: 0, dy: -1.1 * (fr.R.project(q.x, 0, q.z)[1] - fr.R.project(q.x, 1, q.z)[1]) }; b.sig = sig; }
                // 窄螢幕（手機，照看得到的那塊量，場景本身比框寬）：框最寬＝人寬（頭寬）1.6 倍，兩行放不下收成「…」
                const mw = maxX - minX < 600 && b.off && b.off.hw ? Math.max(96, Math.round(b.off.hw / vb[2] * bw * 1.6)) + 'px' : '';
                if (b.el.style.maxWidth !== mw) { b.el.style.maxWidth = mw; b.w = 0; }
                if (!b.w) { b.w = b.el.offsetWidth; b.h = b.el.offsetHeight; }
                const fp = fr.R.project(q.x, 0, q.z), ax = (fp[0] + b.off.dx - vb[0]) / vb[2] * bw, ay = (fp[1] + b.off.dy - vb[1]) / vb[3] * bh;
                place.push({ b, ax, ay, gap: kind === 'is-think' ? 26 : 16 });
            });
            // 頭頂正上方置中；靠牆、靠畫面邊整顆往內推。兩顆框疊到：先冒出來的不動，後來的往上推到不疊；推到畫面頂還疊就往旁邊挪。
            //   尾巴／小圓點跟著挪回去指著自己那個人的頭（--tx），往上推多少就拉長多少（--lift）
            place.sort((a, c) => (a.b.born || 0) - (c.b.born || 0));
            const done = keep.slice(), M = 4, hit = (l, t, w, h) => done.find(r => l < r.l + r.w + M && l + w + M > r.l && t < r.t + r.h + M && t + h + M > r.t);
            // 找一個不疊的位置：先往上（每 6px 一格），不行再往左右（照離頭多遠算代價，往旁邊比往上貴）
            const spot = (ax, top0, w, h) => {
                const left0 = Math.max(minX, Math.min(maxX - w, ax - w / 2));
                if (!hit(left0, top0, w, h)) return { l: left0, t: top0 };
                let best = null;
                for (let dx = 0; dx <= bw; dx += 12) for (const sg of dx ? [-1, 1] : [1]) {
                    const l = left0 + sg * dx; if (l < minX || l + w > maxX) continue;
                    for (let dy = 0; top0 - dy >= minY; dy += 6) { const c = dy + dx * 1.6; if (best && c >= best.c) break; if (!hit(l, top0 - dy, w, h)) { best = { l, t: top0 - dy, c }; break; } }
                }
                return best;
            };
            place.forEach(({ b, ax, ay, gap }) => {
                let w = b.w, h = b.h, top0 = Math.max(minY, ay - gap - h), at = spot(ax, top0, w, h);
                // 還是擠不下（手機上人站很近、上面沒空間）：這顆收成一行「…」再找一次；換一句話才放回兩行
                if (!at && !b.one) { b.one = true; b.el.classList.add('is-one'); w = b.w = b.el.offsetWidth; h = b.h = b.el.offsetHeight; top0 = Math.max(minY, ay - gap - h); at = spot(ax, top0, w, h); }
                // 連一行都擠不下：這顆先藏著排隊，前面那顆說完（5 秒）有位置再冒出來；排太久（冒出來算起 8 秒）就算了
                if (!at) { b.el.style.visibility = 'hidden'; if (now - (b.born || now) < 8000) b.until = Math.max(b.until, now + 400); return; }
                b.el.style.visibility = '';
                const left = at.l, top = at.t;
                done.push({ l: left, t: top, w, h });
                const tx = Math.max(-(w / 2 - 18), Math.min(w / 2 - 18, ax - (left + w / 2))), lift = Math.max(0, top0 - top);
                b.el.style.left = left.toFixed(1) + 'px'; b.el.style.top = top.toFixed(1) + 'px';
                b.el.style.setProperty('--tx', tx.toFixed(1) + 'px'); b.el.style.setProperty('--lift', lift.toFixed(1) + 'px');
            });
            bubbles.forEach((b, id) => { if (b.el && !live.has(id)) { b.el.remove(); b.el = null; b.kind = null; } });
        }
        // 🧹 房間的亂當成這一格的動態物件交給 os_room_live 排前後（跟家具、人一起排，有 key 會進快取）：
        //   地上＝書咖那套髒汙向量圖（LobbyCafePests.STAIN／stainPlan：髒度 30 起有碎屑腳印、60 起打翻的、80 起紙杯紙巾；位置照這間的編號固定、躲開家具），
        //     排在最遠（depth 1e4：在家具和人底下）；餐桌空盤排在桌子前一點、水槽那段髒碗排在餐檯前一點；
        //   垃圾（宿舍沒有垃圾桶）：綁好的袋子堆在客廳門口地墊旁、等人拿出去
        function messOfFrame(fr) {
            const home = homeOf(viewKey), ms = home && (lifeState().mess || {})[home], P = win.LobbyCafePests || window.LobbyCafePests;
            if (!ms) { messCount = 0; return {}; }
            const sig = [viewKey, Math.floor((+ms.dust || 0) / 10), Math.floor(+ms.plates || 0), Math.floor(+ms.dishes || 0), Math.floor(+ms.trash || 0)].join('|');
            if (sig === messSig) return messParts;
            messSig = sig;
            const R = fr.R, D = R.dims, k = (R.personH || 160) / 160, objs = fr.objs || {}, f = (x) => x.toFixed(1), cam = R.cam || [0, 0, 0];
            const dep = (x, y, z) => Math.hypot(x - cam[0], y - cam[1], z - cam[2]);
            const inFoot = (x, z) => Object.values(objs).some(o => !o.flat && o._foot && o._foot.length > 2 && (() => { let c = false; const P0 = o._foot; for (let i = 0, j = P0.length - 1; i < P0.length; j = i++) if ((P0[i].z > z) !== (P0[j].z > z) && x < (P0[j].x - P0[i].x) * (z - P0[i].z) / (P0[j].z - P0[i].z) + P0[i].x) c = !c; return c; })());
            const out = {}; let n = 0;
            if (P && P.stainPlan && P.STAIN) {
                let h = 7; for (const ch of String(viewKey)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
                const rng = P.rng(h), z0 = Math.min(D.iF, D.iB), z1 = Math.max(D.iF, D.iB);
                let g = '';
                P.stainPlan(+ms.dust || 0).forEach(kind => {
                    const st = P.STAIN[kind]; let x = 0, z = 0;
                    for (let t = 0; t < 6; t++) { x = D.iL + 0.25 + rng() * (D.iR - D.iL - 0.5); z = z0 + 0.25 + rng() * (z1 - z0 - 0.5); if (!inFoot(x, z)) break; }
                    const q = R.project(x, 0, z), w = st.w / 2.4 * k * 0.9, hh = st.h / 2.4 * k * 0.9;
                    g += '<svg x="' + f(q[0] - w / 2) + '" y="' + f(q[1] - hh / 2) + '" width="' + f(w) + '" height="' + f(hh) + '" ' + st.svg.slice(5).replace(/\swidth="100%"\sheight="100%"/, ''); n++;   // 原圖自帶 width／height：重複屬性在畫成圖（嚴格 XML）時會整段失敗
                });
                if (g) out['mess:floor'] = { svg: '<g class="rawr-mess-floor">' + g + '</g>', depth: 1e4, flat: true, key: 'mess:floor|' + sig };
            }
            const items = H ? H.state.items : [];
            const tbl = items.find(i => i.type === 'diningTable'), tob = tbl && objs[tbl.id], np = Math.min(3, Math.floor(+ms.plates || 0));
            if (tob && tob._c && np) {
                let g = '';
                for (let i = 0; i < np; i++) {
                    const a = (i / Math.max(1, np)) * Math.PI * 2 + 0.6, q = R.project(tob._c.x + Math.cos(a) * (tob._R || 0.25) * 0.45, tob._H || 0.4, tob._c.z + Math.sin(a) * (tob._R || 0.25) * 0.45), r = 7 * k;
                    g += '<ellipse cx="' + f(q[0]) + '" cy="' + f(q[1]) + '" rx="' + f(r) + '" ry="' + f(r * 0.45) + '" fill="#fbf7ef" stroke="#a89880" stroke-width="' + f(0.8 * k) + '"/><ellipse cx="' + f(q[0]) + '" cy="' + f(q[1]) + '" rx="' + f(r * 0.55) + '" ry="' + f(r * 0.24) + '" fill="#e9dfcf"/><path d="M' + f(q[0] - r * 0.3) + ' ' + f(q[1] - r * 0.05) + ' q' + f(r * 0.2) + ' ' + f(-r * 0.12) + ' ' + f(r * 0.45) + ' 0" stroke="#c48a4c" stroke-width="' + f(1.1 * k) + '" fill="none" stroke-linecap="round"/>'; n++;
                }
                out['mess:table'] = { svg: '<g class="rawr-mess-plates">' + g + '</g>', depth: (tob.depth || 0) - 0.002, key: 'mess:table|' + sig };
            }
            const kc = items.find(i => i.type === 'kitchenCounter'), kob = kc && objs[kc.id], wsp = kob && kob.spots && (kob.spots.wash || kob.spots.use), nd = Math.min(4, Math.floor(+ms.dishes || 0));
            if (wsp && nd) {
                const zz = wsp.z + (D.iB > D.iF ? 0.22 : -0.22), q = wsp.basin || R.project(wsp.x, 0.43, zz), r = 6 * k;
                let g = '';
                for (let i = 0; i < nd; i++) { g += '<ellipse cx="' + f(q[0] + (i % 2 ? 2 : -1) * k) + '" cy="' + f(q[1] - i * 3.2 * k) + '" rx="' + f(r) + '" ry="' + f(r * 0.4) + '" fill="' + (i % 2 ? '#f4efe6' : '#dfe8ee') + '" stroke="#8d8070" stroke-width="' + f(0.8 * k) + '"/>'; n++; }
                out['mess:sink'] = { svg: '<g class="rawr-mess-dishes">' + g + '</g>', depth: (kob.depth || 0) - 0.002, key: 'mess:sink|' + sig };
            }
            const ex = viewKey === 'dormCommon' && items.find(i => i.type === 'dormExit'), eob = ex && objs[ex.id], esp = eob && eob.spots && eob.spots.use, nt = Math.min(4, Math.floor(+ms.trash || 0));
            if (esp && nt) {
                let g = '';
                for (let i = 0; i < nt; i++) {
                    const bx = esp.x + 0.42 + (i % 2) * 0.1, bz = esp.z - 0.05 - Math.floor(i / 2) * 0.12, q = R.project(bx, 0, bz), r = 9 * k;
                    // 跟倒垃圾時手上拎的同一個袋子（os_room_kit.js 的 rf-trashbag）：白色鼓鼓的袋身＋兩道皺褶＋頂上兔耳結，底下一小片影子；縮小後放在地上
                    const sc = r / 30;
                    g += '<ellipse cx="' + f(q[0]) + '" cy="' + f(q[1]) + '" rx="' + f(r * 1.05) + '" ry="' + f(r * 0.32) + '" fill="rgba(40,30,20,.22)"/>'
                        + '<g transform="translate(' + f(q[0]) + ' ' + f(q[1] - 70 * sc) + ') scale(' + sc.toFixed(3) + ')">'
                        + '<path d="M -8 0 Q -34 18 -30 52 Q -26 70 0 70 Q 26 70 30 52 Q 34 18 8 0 Z" fill="#fbf9f3" stroke="#8f897f" stroke-width="3" stroke-linejoin="round"/>'
                        + '<path d="M -10 18 Q -14 38 -8 56" fill="none" stroke="#d4cec4" stroke-width="2.4" stroke-linecap="round"/><path d="M 10 18 Q 14 36 8 54" fill="none" stroke="#d4cec4" stroke-width="2.4" stroke-linecap="round"/>'
                        + '<path d="M -3 -4 Q -14 -20 -4 -22 Q 2 -14 0 -4 Q 6 -20 14 -16 Q 10 -6 3 -4 Z" fill="#fbf9f3" stroke="#8f897f" stroke-width="2.6" stroke-linejoin="round"/></g>'; n++;
                }
                out['mess:trash'] = { svg: '<g class="rawr-mess-trash">' + g + '</g>', depth: dep(esp.x + 0.45, 0, esp.z - 0.1), key: 'mess:trash|' + sig };
            }
            messParts = out; messCount = n;
            return out;
        }
        // 右下角：這間亂了就說一聲、給一顆「叫清潔」（辦公室平常晚上 10 點清潔會來；宿舍平常是值日的人收）
        let tidyTxt = '';
        function paintTidy() {
            const home = homeOf(viewKey), ms = home && (lifeState().mess || {})[home];
            let html = '';
            if (ms) {
                const dust = +ms.dust || 0, piles = (+ms.plates || 0) + (+ms.dishes || 0) + (+ms.cups || 0), trash = +ms.trash || 0;
                const rumpled = ms.beds && Object.keys(ms.beds).some(k=>k.startsWith(viewKey+'|'));
                const loose=viewKey==='dormCommon' && Object.values(ms.shoes || {}).some(s=>s.loose);
                const tossed=viewKey==='dormCommon' && Object.values(ms.shoes || {}).some(s=>s.coat?.sofa);
                const bad = dust >= 80 || piles >= 5 || trash >= 4, some = tossed || loose || rumpled || bad || dust >= 45 || piles >= 3 || trash >= 3;
                if (some) {
                    const what = [tossed ? '沙發的外套' : '', loose ? '門口的鞋' : '', rumpled ? '被子' : '', dust >= 45 ? '地上' : '', piles >= 3 ? '碗盤' : '', trash >= 3 ? '垃圾' : ''].filter(Boolean).join('、');
                    const dm = home === 'dorm' ? dutyMember(lifeState().min)('dorm') : null;
                    const note = home === 'office' ? '清潔晚上 10 點會來' : dm ? '今天值日：' + dm.name : '';
                    const r = RAW(), money = r && r.get ? r.get().money : 0;
                    html = '<span class="rawr-tidy-t"><b>' + (home === 'office' ? '辦公室' : '宿舍') + (bad ? '很髒' : '有點亂') + '</b>' + esc(what) + (note ? '・' + esc(note) : '') + '</span>'
                        + '<button type="button" data-tidy="' + home + '"' + (money < TIDY_COST ? ' disabled title="錢不夠"' : '') + '>現在叫清潔　ℛ' + TIDY_COST + '</button>';
                }
            }
            if (html === tidyTxt) return;
            tidyTxt = html; tidy.innerHTML = html; tidy.hidden = !html;
        }
        // 角落那一條：幾點、不在這間的人在哪做什麼
        let awayTxt = '';
        function paintAway() {
            const S = lifeState(), parts = [];
            members.forEach(m => {
                const loc = S.loc[m.id]; if (!loc || loc === viewKey) return;
                const c = S.cards[m.id], cur = c && c.life && c.life.cur, L = NL();
                const what = loc === 'rehearsal' || loc === 'job' ? slotOf(m, S.min).name.replace(/中$/, '')
                    : cur ? (cur.target ? '等空位' : cur.away ? '出門一下' : (L && L.act(cur.id) || {}).name || '') : '';
                parts.push('<span><b>' + esc(m.name) + '</b>' + esc(locName(loc) + (what ? '・' + what : '')) + '</span>');
            });
            const dm = /^dorm/.test(viewKey || '') ? dutyMember(S.min)('dorm') : null;
            const html = '<em>週' + WD[wdOf(S.min)] + ' ' + hhmm(S.min) + '</em>' + (dm ? '<em class="rawr-duty">今日值日・' + esc(dm.name) + '</em>' : '') + parts.join('');
            if (html !== awayTxt) { awayTxt = html; away.innerHTML = html; }
        }
        const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

        // ── 畫
        // 衣櫥的共用面板沒人畫時會睡（lobby_ember.js 的 _sleepLater）；睡著時 c.frame 會丟錯，先叫醒、醒來前這幾格跳過
        let rtNow = null, waking = null;
        const LE = win.LobbyEmber || window.LobbyEmber;
        if (LE && LE.runtime) LE.runtime().then(rt => { rtNow = rt; }).catch(() => {});
        async function draw() {
            if (!H || painting || !alive) return;
            if (rtNow && rtNow.asleep && rtNow.wake && H.state.people.some(p => chars[p.who])) {
                if (!waking) waking = rtNow.wake().catch(e => console.warn('[RAW 房間] 衣櫥叫不醒', e)).finally(() => { waking = null; });
                return;
            }
            painting = true;
            const g = gen;
            try {
                const LIVE = W().OS_ROOM_LIVE;
                const fr = H.frame();
                if (fr.reenter || !SCN) {
                    const vb0 = (/viewBox="([^"]+)"/.exec(fr.R.svg) || [0, '0 0 100 100'])[1].split(/\s+/).map(Number);
                    vb = fr.up > 0 ? [vb0[0], vb0[1] - fr.up, vb0[2], vb0[3] + fr.up] : vb0;
                    const s = LIVE.scene(fr.R, { light: fr.light, viewBox: vb, scale: Math.min(2, Math.max(1, 1600 / vb[2])) });
                    await s.enter(fr.statics || H.statics());
                    if (g !== gen) return;
                    SCN = s; cv.width = s.width; cv.height = s.height; fit(); doors(fr);
                } else if (fr.changed) SCN.update(fr.changed);
                lastObjs = fr.objs;
                Object.assign(fr.dyn, messOfFrame(fr));
                const f2 = SCN.frame(fr.dyn, fr.people);
                await SCN.paint(ctx, f2);
                if (g === gen) paintSays(fr);
            } catch (e) {
                // 小人被大廳的衣櫥快取收掉了（lobby_ember.js 的 _trim：別處叫了太多人，最久沒用的會 dispose）：丟掉手上那份、重新要，不要每格刷一次錯
                if (/dispose/i.test(String(e && e.message))) { members.forEach(m => { delete chars[m.id]; }); sync(members); }
                else if (!draw.warnT || performance.now() - draw.warnT > 5000) { draw.warnT = performance.now(); console.warn('[RAW 房間] 這一格沒畫成', e); }
            }
            finally { painting = false; }
        }
        let lastDraw = 0, lastLife = 0, lastAway = 0, lastObjs = null;
        function tick(now) {
            if (!alive || !H) return;
            const t = (now != null ? now : performance.now()) / 1000;
            advance(t * 1000);   // 過日子一秒算 4 次就夠
            if (!lastLife || t - lastLife >= 0.25) { lastLife = t; retryChars(); lifeTick(); }
            if (t - lastAway >= 1) { lastAway = t; paintAway(); paintTidy(); }
            if (t - lastDraw < 0.09) return;   // 一秒最多畫 10 格（一位約 50ms，五位一格也在 0.1 秒內）
            lastDraw = t;
            draw();
        }

        // ── 宿舍的門：可點、換房間（客廳左門淋浴間、右門寢室、門口地墊回辦公室；寢室和淋浴間的門回客廳）
        function entryOf(it) {
            if (it.type === 'dormExit') return H && H.state.type === 'dormCommon' ? 'place:office' : 'room:common';   // 客廳的地墊回辦公室；寢室、淋浴間的地墊回客廳
            if (it.type !== 'roomDoor') return null;
            const to = it.opt && it.opt.to;
            return to === 'dormShower' ? 'room:bath' : to === 'dormPick' ? 'room:pick' : to === 'dormCommon' ? 'room:common' : null;
        }
        function doors(fr) {
            hots.innerHTML = '';
            if (!H || !vb) return;
            const R = fr.R;
            H.state.items.forEach(it => {
                const k = entryOf(it);
                if (!k || (opts.entryOk && !opts.entryOk(k))) return;
                const ob = fr.objs && fr.objs[it.id];
                let x0, x1, y0, y1;
                const fp = ob && ob.footprint && ob.footprint.length ? ob.footprint : null;
                if (fp) { const xs = fp.map(q => q[0]), ys = fp.map(q => q[1]); x0 = Math.min(...xs); x1 = Math.max(...xs); y1 = Math.max(...ys); y0 = Math.min(...ys) - (x1 - x0) * (it.type === 'roomDoor' ? 1.8 : 0.3); }
                else if (ob && ob.spots && ob.spots.use) { const q = R.project(ob.spots.use.x, 0, ob.spots.use.z); x0 = q[0] - 40; x1 = q[0] + 40; y0 = q[1] - 26; y1 = q[1] + 14; }
                else return;
                const b = document.createElement('button');
                b.type = 'button'; b.className = 'rawo-hot rawr-door'; b.dataset.officeEntry = k;
                b.setAttribute('aria-label', k === 'place:office' ? '回辦公室' : k === 'room:bath' ? '淋浴間' : k === 'room:pick' ? '寢室' : '客廳');
                const pc = (v, o, L) => ((v - o) / L * 100) + '%';
                b.style.left = pc(x0, vb[0], vb[2]); b.style.top = pc(y0, vb[1], vb[3]);
                b.style.width = ((x1 - x0) / vb[2] * 100) + '%'; b.style.height = ((y1 - y0) / vb[3] * 100) + '%';
                b.addEventListener('click', () => { if (opts.onEntry) opts.onEntry(k); });
                hots.appendChild(b);
            });
        }

        // ── 大小：橫的整間放進來；直的（手機）照高度放大、左右拖著看（同舊的那支）
        function fit() {
            const w0 = box.clientWidth, h0 = box.clientHeight;
            if (!w0 || !h0 || !cv.width) return;
            const ar = cv.width / cv.height;
            let w, h;
            panMode = w0 / h0 < 1.05;
            if (w0 / h0 >= ar) { h = h0; w = h * ar; }
            else if (!panMode) { w = w0; h = w / ar; }
            else { h = h0; w = h * ar; if (w > w0 * 2.4) { w = w0 * 2.4; h = w / ar; } }
            sceneEl.style.width = Math.round(w) + 'px'; sceneEl.style.height = Math.round(h) + 'px';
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
        const ro = new ResizeObserver(() => fit());
        ro.observe(box);

        function destroy() {
            alive = false; gen++;
            keepLife(true);
            ro.disconnect();
            if (SCN) SCN.clear();
            SCN = null; H = null;
            if (meas) { meas.remove(); meas = null; }   // 量頭用的藏起來的 svg 掛在 body 上，關房間一起拆
            box.remove();
        }

        const ready = (W().ROOM_FURNITURE && W().ROOM_FURNITURE.ready) || Promise.resolve();
        ready.then(() => { if (alive) { setLevel(opts.level, false, opts.room); } });
        return { setLevel, sync, tick, destroy, refit: fit, where: () => { const S = lifeState(), o = {}; members.forEach(m => { o[m.id] = uiPlace(S.loc[m.id]); }); return o; }, get level() { return level; }, get _home() { return H; }, _canOf: canOf, _say: (id, text, to) => say(id, text, to), get _scn() { return SCN; }, get _dbg() { return { H: !!H, SCN: !!SCN, painting, asleep: !!(rtNow && rtNow.asleep), chars: members.map(m => !!chars[m.id]), mess: messCount }; }, _dropChars: () => { Object.keys(chars).forEach(k => delete chars[k]); } };   // _home、_dbg、_say、_dropChars：測試用
    }

    // 排練室（還是舊的 os_raw_office.js 在畫）：這一刻誰該在排練室，畫面那支照這個挑人放進去
    function placeNow(m) { return schedPlace(m, lifeState().min); }
    win.OS_RAW_ROOMS = { create, supported, advance, placeNow, setDay, callCleaner, TIDY_COST, _life: () => lifeState(), _sunday: (m, min) => sundayOf(m, min != null ? min : lifeState().min) };   // _life：測試撥時鐘用；_sunday：測試看週日計畫
    if (win !== window) window.OS_RAW_ROOMS = win.OS_RAW_ROOMS;
})();
