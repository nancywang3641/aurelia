// ============================================================
// 素顏企劃 RAW：每週那一場戲演什麼（OS_RAW_PLOT）＋還掛著的帳
//   純規則，不叫模型。照 OS_RAW 的存檔挑這週的題目：主線章節、狀態觸發、日常前提卡三種來源輪著來，
//   個人線（對經紀人的信任）、兩人線（團員之間的冷熱）解鎖後排進主線那一份。
//   存在 st.plot（跟著 OS_RAW 的存檔走）：done 演過的主線、daily 抽過的前提卡、hist 這幾週演了什麼（同類 3 週不重抽）、
//   pl／pair 個人線兩人線演到第幾章、debts 還掛著的帳、cur 這週挑好的那場。
//   模型那通（第 5 段 raw_week_plot）只拿 brief() 這一段去寫，選項的效果、帳的開結再交回來 commit。
// ============================================================
(function () {
    const win = window.parent || window;
    const R = () => win.OS_RAW || window.OS_RAW;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    const shuffle = (a) => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);

    const TAG_GAP = 3;          // 同一類標籤幾週內不再抽
    const SHARE = { main: 0.4, state: 0.4, daily: 0.2 };   // 三種來源大概的比例（沒得抽的那種自動分給其他）
    const DEBT_OPEN_MAX = 6;    // 還掛著的帳最多幾條，多的最舊那條淡掉
    const DEBT_FADE = 10;       // 幾週沒動的帳淡掉
    const DEBT_BRIEF = 300;     // 送模型的帳最多幾個字
    const TRUST_LV = [60, 75, 90], TRUST_BAD = 30, PAIR_GOOD = 50, PAIR_BAD = -40;
    const LINE_GAP = 3;         // 同一個人（同一對）的個人線／兩人線章節至少隔幾週
    const KEY_GAP = 6;          // 同一條狀態觸發、同一批人（同一對冷戰）至少隔幾週才再演
    const MAIN_WAIT = 2;        // 主線下一節排得上、等了幾週沒抽到就直接演
    const SCANDAL_SEASON = 12, SCANDAL_MAX = 2;   // 風波：一季（12 週）最多兩次

    // ── 主線章節：三幕照順序一節一節演；when＝條件到了才排得上，until＝過了這個時機就不演（記成跳過），milestone＝里程碑（條件到的那週優先演），
    //   free＝事情來了才有的那幾節（紅標通告、炎上、決戰夜），不必照順序。第三幕先只排位置（when 一律不成立）
    const ACT_NAME = { 1: '第一幕・活下來、出道', 2: '第二幕・站穩、回歸拿一位', 3: '第三幕' };
    const deb = (s) => s.debut && s.debut.passed;
    const MAIN = [
        { id: 'm1_take', act: 1, title: '接手邊緣班', premise: '第一次走進儲藏室改的辦公室，見到這群快被砍掉的練習生', when: () => true, until: (s) => s.week >= 4 },
        { id: 'm1_press', act: 1, title: '月考施壓', premise: '公司放話月考不過就解散，這一週大家都繃著', when: (s) => s.stage === 1 && s.week >= 2, until: (s) => s.stage >= 2 },
        { id: 'm1_exam', act: 1, title: '月考當天', premise: '月考結果已經照規則算好，演出過關那一刻（或差一點）', when: (s) => s.stage >= 2, until: (s) => !!s.debut },
        { id: 'm1_main', act: 1, title: '定主打', premise: 'Demo 定稿，誰唱副歌開始摩擦', when: (s) => !!(s.demo && (s.demo.song || (s.works || []).length)), until: (s) => !!s.debut },
        { id: 'm1_center', act: 1, title: '搶中心位', premise: '公演站位，兩個人都想要中間', when: (s, r) => !!(r.showReady && r.showReady()), until: (s) => !!s.debut },
        { id: 'm1_debut', act: 1, title: '出道公演', premise: '出道公演整場演出，分數已經照規則給了', milestone: true, when: (s) => !!s.debut },
        { id: 'm1_move', act: 1, title: '搬家', premise: 'VGB 分了一間真的辦公室給這個團', milestone: true, when: (s, r) => (r.officeLevel ? r.officeLevel() : 1) >= 2 },
        { id: 'm2_party', act: 2, title: '慶功宴餘波', premise: '出道慶功宴上有人說錯一句話', when: (s) => deb(s) && s.week > s.debut.week, until: (s) => deb(s) && s.week > s.debut.week + 4 },
        { id: 'm2_cd', act: 2, title: 'CD 首週', premise: '實體 CD 首週銷量出來的那一週', milestone: true, when: (s, r) => !!(r.releaseOf && r.releaseOf()) || (s.works || []).some(w => w.release) },
        { id: 'm2_red', act: 2, title: '公司紅標通告', premise: '公司丟來一張紅標通告，接了有錢、拒了顧到團員', free: true, when: (s) => !!(s.redTag && s.redTag.open) },
        { id: 'm2_rival', act: 2, title: '敵團撞期', premise: '別家公司的新團同一週出道，注意力被搶走', rival: '公司另一組的新人團同一週出道，主唱是{R}，注意力被搶走', when: (s) => deb(s) && s.week >= s.debut.week + 3 },
        { id: 'm2_concept', act: 2, title: '回歸定概念', premise: '第二張要換風格，團內意見分裂', when: (s) => (s.works || []).length >= 1 },
        { id: 'm2_music', act: 2, title: '第一次上音樂節目', premise: '第一次站上音樂節目的舞台', milestone: true, when: (s) => !!(s.promo && s.promo.shows > 0) },
        { id: 'm2_crisis', act: 2, title: '輿論危機', premise: '黑料或炎上，整團被推上風口', free: true, when: (s) => deb(s) && (s.rep < 45 || s.week >= s.debut.week + 8) },
        { id: 'm2_final', act: 2, title: '一位決戰夜', premise: '打歌最後一週，一位就看這一晚', free: true, when: (s) => !!(s.promo && s.promo.final), until: (s) => !!(s.promo && s.promo.result) },
        { id: 'm2_win', act: 2, title: '拿到一位', premise: '拿到一位（或差一名）、安可舞台', milestone: true, when: (s) => !!(s.promo && s.promo.result) },
        { id: 'm3_floor', act: 3, title: '自己的一層樓', premise: '', when: () => false },
        { id: 'm3_leon', act: 3, title: '黎昂與 VGB 的暗線', premise: '', when: () => false },
        { id: 'm3_renew', act: 3, title: '續約、單飛心結', premise: '', when: () => false },
        { id: 'm3_award', act: 3, title: '年末大賞', premise: '', when: () => false },
    ];

    // ── 狀態觸發：程式看數字挑題目，誰撞到門檻就演誰；回 null＝沒撞到，回 { cast: [團員 id], key }（key＝同一件事不連演，跟著標籤冷卻）
    const ms = (s) => s.members || [];
    const lowest = (s, k) => ms(s).slice().sort((a, b) => (a[k] || 0) - (b[k] || 0))[0];
    const formOf = (m) => R() && R().formOf ? R().formOf(m) : (typeof m.form === 'number' ? m.form : 80);
    const TRIGGERS = [
        { id: 't_rep', tag: 'rep', title: '黑料、炎上', premise: '口碑掉到谷底，論壇開始挖黑料', when: (s) => s.rep < 40 ? { cast: ms(s).slice(0, 2).map(m => m.id) } : null },
        { id: 't_sta', tag: 'sta', title: '片場硬撐', premise: '甲體力見底還在撐，在片場差點倒下', when: (s) => { const m = lowest(s, 'sta'); return m && m.sta <= 20 ? { cast: [m.id] } : null; } },
        { id: 't_form', tag: 'form', title: '排練破音', premise: '甲這週狀態很差，排練破音、大家互相怪罪', when: (s) => { const m = ms(s).slice().sort((a, b) => formOf(a) - formOf(b))[0]; return m && formOf(m) < 30 ? { cast: [m.id] } : null; } },
        { id: 't_route', tag: 'route', title: '路線大邀約', premise: '甲的個人粉剛成形，對應那條路的大邀約找上門', when: (s, r, P) => { const m = ms(s).find(x => r.routeOf && r.routeOf(x) && !(P.routeSeen || {})[x.id]); return m ? { cast: [m.id], key: m.id } : null; } },
        { id: 't_redtag', tag: 'red', title: '紅標通告快到期', premise: '公司的紅標通告快到期，莉安娜來施壓', when: (s) => s.redTag && s.redTag.open && s.redTag.leftW <= 1 ? { cast: [] } : null },
        { id: 't_money', tag: 'money', title: '公司透支', premise: '帳上透支要砍預算，有人想偷偷去打工', when: (s) => s.money < 0 ? { cast: [lowest(s, 'mood') && lowest(s, 'mood').id].filter(Boolean) } : null },
        { id: 't_feud', tag: 'feud', title: '內鬨', premise: '甲和乙冷到底，值日打掃累積的不滿爆開，要經紀人出面', when: (s, r) => { const p = pairs(s, r).filter(x => x.v <= PAIR_BAD).sort((a, b) => a.v - b.v)[0]; return p ? { cast: [p.a, p.b], key: p.k } : null; } },
        { id: 't_fanleave', tag: 'fan', title: '後援會鬧事', premise: '甲的大粉要爬牆，後援會開始鬧', when: (s) => { const c = s.circle && s.circle.fans; if (!c) return null; for (const k of Object.keys(c)) if ((c[k] || []).some(f => !f.gone && (f.love <= 30 || f.unmet >= 2 || f.stance === 'leaving'))) return { cast: ms(s).some(m => m.id === k) ? [k] : [], key: k }; return null; } },
        { id: 't_mood', tag: 'mood', title: '躲起來不練', premise: '甲心情連兩週很差，躲起來不練', when: (s, r, P) => { const m = ms(s).find(x => ((P.lowMood || {})[x.id] | 0) >= 2); return m ? { cast: [m.id], key: m.id } : null; } },
        { id: 't_snub', tag: 'snub', title: '沒分到段落', premise: '甲整首沒分到段落第二次了，當面來問經紀人', when: (s, r) => { const m = ms(s).find(x => r.resOf && (r.resOf(x.id).snub | 0) >= 2 && (r.resOf(x.id).snub | 0) > ((s.plot && s.plot.snubSeen || {})[x.id] | 0)); return m ? { cast: [m.id], key: m.id } : null; } },
        { id: 't_cp', tag: 'cp', title: '被說炒 CP', premise: '甲和乙的雙人直播被說刻意炒 CP，要不要澄清', when: (s) => s.cpRumor && s.week - s.cpRumor.week <= 2 && (s.cpRumor.who || []).length === 2 ? { cast: s.cpRumor.who.slice(), key: s.cpRumor.who.join('|') + s.cpRumor.week } : null },
        { id: 't_trust', tag: 'trust', title: '想退團', premise: '甲私下說想退團', when: () => null },   // 信任 30 以下走個人線的壞線（見 lineCands），這列只占位、標籤跟壞線同一類
    ];

    // ── 日常前提卡：一句衝突＋出場空位（甲、乙照當週狀態填），演過整局不重抽
    const DAILY = [
        { id: 'd_water', n: 2, premise: '宿舍停水，甲和乙搶最後一桶水' },
        { id: 'd_family', n: 1, premise: '甲的家人突然來宿舍探班' },
        { id: 'd_ac', n: 0, premise: '練習室冷氣壞了，大家擠在走廊練' },
        { id: 'd_bday', n: 1, premise: '甲生日，大家偷偷準備被他撞見' },
        { id: 'd_food', n: 0, premise: '外送送錯，整團吃到一份很怪的東西' },
        { id: 'd_fan', n: 1, premise: '甲在路上第一次被認出來要簽名' },
        { id: 'd_roof', n: 1, premise: '半夜在頂樓練歌被鄰居投訴' },
        { id: 'd_shoes', n: 2, premise: '甲和乙穿錯鞋，一整天沒發現' },
        { id: 'd_rooms', n: 0, premise: '宿舍抽籤換房間' },
        { id: 'd_review', n: 1, premise: '甲偷偷上網看自己的評論' },
        { id: 'd_dark', n: 0, premise: '停電夜，點蠟燭講鬼故事' },
        { id: 'd_tri', n: 0, premise: 'TRI 突然來練習室，沒人準備好' },
        { id: 'd_old', n: 1, premise: '甲被以前的同期約出去' },
        { id: 'd_rain', n: 0, premise: '拍物料那天下大雨，外景改室內' },
        { id: 'd_learn', n: 2, premise: '甲想學一樣新東西，拉乙一起' },
        { id: 'd_senior', n: 1, premise: '同公司的前輩順手指導甲一招' },
        { id: 'd_cat', n: 0, premise: '宿舍出現一隻流浪貓' },
        { id: 'd_chat', n: 1, premise: '團體群組裡甲傳錯了訊息' },
        { id: 'd_photo', n: 1, premise: '甲以前的照片被翻出來' },
        { id: 'd_boss', n: 0, premise: '經紀人自己累倒，團員反過來照顧' },
    ];

    // ── 個人線、兩人線：章節題目（照第幾章給），誰演照名字填
    const PERSONAL = {
        good: ['甲終於說出為什麼來當練習生', '甲把一直沒講的心事交給經紀人', '甲說要跟這個團走到最後'],
        bad: ['甲私下說想退團', '別家公司來挖甲', '甲要走還是留，這週得給答案'],
    };
    const PAIR = { good: ['甲和乙變成會一起熬夜的那種朋友', '甲和乙被粉絲發現私下的默契', '甲和乙約好一起扛下一個難關'] };

    // ── 風波（第二幕候選：團員失德、對手動手腳）：只留事件類型和接口，清單空著，要演哪幾個之後再填。
    //   def：{ id, title, premise, who(st, risk) → 團員 id 或 null }。誰比較會出事看 risk：信任低、狀態差、個性衝的高
    const SCANDALS = [];
    function addScandal(def) { if (def && def.id && def.premise && !SCANDALS.some(x => x.id === def.id)) SCANDALS.push(def); }
    function scandalRisk(m) {
        let r = 0;
        r += clamp((50 - (m.trust != null ? m.trust : 60)) / 50, 0, 1) * 0.5;
        r += clamp((50 - formOf(m)) / 50, 0, 1) * 0.3;
        if (['rebel', 'quirky', 'showoff'].includes(m.traitKey)) r += 0.2;
        return +r.toFixed(2);
    }

    // ── 存檔
    function relPairs(s, r) {
        const list = [], M = ms(s);
        M.forEach((a, i) => M.slice(i + 1).forEach(b => { const x = r.relOf ? r.relOf(a.id, b.id) : null; list.push({ a: a.id, b: b.id, k: [a.id, b.id].sort().join('|'), v: x ? x.v : 0 }); }));
        return list;
    }
    const pairs = relPairs;
    function state() {
        const r = R(), s = r && r.get();
        if (!s) return null;
        if (!s.plot || typeof s.plot !== 'object') {
            s.plot = { v: 1, done: {}, daily: {}, hist: [], pl: {}, pair: {}, debts: [], lowMood: {}, routeSeen: {}, snubSeen: {}, scandals: [], cur: null, tickWeek: 0 };
            // 舊存檔第一次進來：條件已經成立的主線章節當作演過了（不補演），路線已成的也不再當新的大邀約
            if (s.week > 1) {
                MAIN.forEach(n => { try { if (n.act < 3 && n.when(s, r)) s.plot.done[n.id] = 0; } catch (e) {} });
                ms(s).forEach(m => { if (r.routeOf && r.routeOf(m)) s.plot.routeSeen[m.id] = 0; });
            }
        }
        const P = s.plot;
        ['done', 'daily', 'pl', 'pair', 'lowMood', 'routeSeen', 'snubSeen', 'openNext'].forEach(k => { if (!P[k] || typeof P[k] !== 'object') P[k] = {}; });
        ['hist', 'debts', 'scandals'].forEach(k => { if (!Array.isArray(P[k])) P[k] = []; });
        return P;
    }
    // 新的一週第一次問：心情連兩週很差的人記一筆、太久沒動的帳淡掉
    function tick(s, P) {
        if (P.tickWeek === s.week) return;
        P.tickWeek = s.week;
        ms(s).forEach(m => { P.lowMood[m.id] = m.mood < 25 ? ((P.lowMood[m.id] | 0) + 1) : 0; });
        debtTidy(s, P);
    }

    const recentTags = (s, P) => new Set(P.hist.filter(h => s.week - h.w < TAG_GAP).map(h => h.tag));
    const nameOf = (s, id) => (ms(s).find(m => m.id === id) || {}).name || '';
    // 出場的人：照填空的空位數，挑最近比較少上戲的人
    function castFor(s, P, n, prefer) {
        const seen = {};
        P.hist.slice(-6).forEach(h => (h.cast || []).forEach(id => { seen[id] = (seen[id] | 0) + 1; }));
        const pool = shuffle(ms(s).filter(m => !(prefer || []).includes(m.id))).sort((a, b) => (seen[a.id] | 0) - (seen[b.id] | 0));
        return (prefer || []).concat(pool.map(m => m.id)).slice(0, n);
    }
    function fill(s, text, cast) { return String(text).replace(/甲/g, nameOf(s, cast[0]) || '甲').replace(/乙/g, nameOf(s, cast[1]) || '乙'); }

    // 主線：照順序第一個條件成立、還沒演的那節；過了時機（until）的記成跳過（-1）不擋後面；第三幕不排
    function mainNext(s, r, P) {
        for (const n of MAIN) {
            if (P.done[n.id] != null || n.milestone) continue;
            if (n.act >= 3) return null;
            let gone = false; try { gone = !!(n.until && n.until(s, r)); } catch (e) {}
            if (gone) { P.done[n.id] = -1; continue; }
            let ok = false; try { ok = !!n.when(s, r); } catch (e) {}
            if (ok) return n;
        }
        return null;
    }
    // 里程碑：條件到了就優先，不必照順序（舊的里程碑沒演到的也一起看）
    function milestoneNow(s, r, P) {
        return MAIN.find(n => n.milestone && P.done[n.id] == null && (() => { try { return n.when(s, r); } catch (e) { return false; } })()) || null;
    }
    // 個人線／兩人線：解鎖了還沒演的章節
    function lineCands(s, r, P) {
        const out = [];
        ms(s).forEach(m => {
            const pl = P.pl[m.id] || { good: 0, bad: 0 }, t = m.trust != null ? m.trust : 60;
            if (s.week - lastPlayed(P, 'personal', m.id) < LINE_GAP) return;   // 同一個人的章節隔開幾週
            if (t < TRUST_BAD && pl.bad < PERSONAL.bad.length) out.push({ kind: 'personal', line: 'bad', tag: 'trust', who: m.id, ch: pl.bad, title: '個人線・' + m.name, premise: PERSONAL.bad[pl.bad], cast: [m.id] });
            else if (pl.good < TRUST_LV.length && (t >= TRUST_LV[pl.good] || P.openNext[m.id])) out.push({ kind: 'personal', line: 'good', tag: 'pl:' + m.id, who: m.id, ch: pl.good, title: '個人線・' + m.name, premise: PERSONAL.good[pl.good], cast: [m.id] });
        });
        pairs(s, r).forEach(p => {
            const pr = P.pair[p.k] || { good: 0 };
            if (s.week - lastPlayed(P, 'pair', p.k) < LINE_GAP) return;
            if (p.v >= PAIR_GOOD && pr.good < PAIR.good.length) out.push({ kind: 'pair', line: 'good', tag: 'pair:' + p.k, who: p.k, ch: pr.good, title: '兩人線・' + nameOf(s, p.a) + '×' + nameOf(s, p.b), premise: PAIR.good[pr.good], cast: [p.a, p.b] });
        });
        return out;
    }
    function lastPlayed(P, kind, who) { const h = P.hist.slice().reverse().find(x => x.kind === kind && x.who === who); return h ? h.w : -99; }

    // 這週能演的全部（sim、除錯用）：{ main, lines, state, daily, milestone }
    function candidates() {
        const r = R(), s = r && r.get(), P = state();
        if (!P) return null;
        tick(s, P);
        const tags = recentTags(s, P);
        const ms_ = milestoneNow(s, r, P), mn = mainNext(s, r, P);
        const st_ = [];
        TRIGGERS.forEach(t => {
            if (tags.has(t.tag)) return;
            let hit = null; try { hit = t.when(s, r, P); } catch (e) { hit = null; }
            if (hit && hit.key && P.hist.some(h => h.id === t.id && h.key === hit.key && s.week - h.w < KEY_GAP)) hit = null;   // 同一件事（同一對冷戰、同一個人）隔久一點才再演
            if (hit) st_.push(Object.assign({ kind: 'state', id: t.id, tag: t.tag, title: t.title, premise: t.premise }, hit));
        });
        const lines = lineCands(s, r, P).filter(x => !tags.has(x.tag));
        const daily = DAILY.filter(d => P.daily[d.id] == null && !tags.has('daily:' + d.id));
        return { milestone: ms_, main: mn && !tags.has('main:' + mn.id) ? mn : null, lines, state: st_, daily };
    }
    // 把一個候選變成這週的戲：填好出場的人、題目一句
    function make(s, P, c, kind) {
        let ev;
        if (kind === 'main') ev = { kind: 'main', id: c.id, tag: 'main:' + c.id, act: c.act, actName: ACT_NAME[c.act], title: c.title, premise: c.rival && R().rivalKnown && R().rivalKnown() ? c.rival.replace('{R}', R().rivalLead().name) : c.premise, milestone: !!c.milestone, cast: castFor(s, P, Math.min(3, ms(s).length)) };
        else if (kind === 'daily') { const cast = castFor(s, P, c.n); ev = { kind: 'daily', id: c.id, tag: 'daily:' + c.id, title: '日常', premise: fill(s, c.premise, cast), cast }; }
        else if (kind === 'state') { const cast = (c.cast && c.cast.length) ? c.cast : castFor(s, P, 1); ev = { kind: 'state', id: c.id, tag: c.tag, key: c.key || '', title: c.title, premise: fill(s, c.premise, cast), cast }; }
        else ev = Object.assign({}, c, { id: c.kind + ':' + c.who + ':' + c.line + ':' + c.ch, premise: fill(s, c.premise, c.cast) });
        ev.week = s.week;
        return ev;
    }
    // 這週演哪一場：同一週問幾次都回同一場（存在 P.cur）；里程碑優先，其他照三種比例抽
    function pick(opt) {
        const r = R(), s = r && r.get(), P = state();
        if (!P) return null;
        if (P.cur && P.cur.week === s.week && !(opt && opt.again)) return P.cur;
        const c = candidates();
        let ev = null;
        // 主線下一節排得上卻一直抽到別的：等了 MAIN_WAIT 週就直接演它（主線不被日常、個人線擠掉）
        if (c.main) { if (!P.mainWait || P.mainWait.id !== c.main.id) P.mainWait = { id: c.main.id, w: s.week }; } else P.mainWait = null;
        if (c.milestone) ev = make(s, P, c.milestone, 'main');
        else if (c.main && (s.week - P.mainWait.w >= MAIN_WAIT || !P.hist.length)) ev = make(s, P, c.main, 'main');   // 第一場一定是主線開頭
        else {
            const mainPool = (c.main ? [{ src: 'main', c: c.main }] : []).concat(c.lines.map(x => ({ src: 'line', c: x })));
            const pools = [['main', mainPool], ['state', c.state], ['daily', c.daily]].filter(p => p[1].length);
            if (pools.length) {
                const tot = pools.reduce((a, p) => a + SHARE[p[0]], 0);
                let x = Math.random() * tot, cat = pools[pools.length - 1];
                for (const p of pools) { x -= SHARE[p[0]]; if (x <= 0) { cat = p; break; } }
                if (cat[0] === 'main') {
                    // 主線那份：主線下一節和解鎖的個人線、兩人線一次一次輪流（上一場是線就先主線）；線之間最久沒演的先
                    const lastM = P.hist.slice().reverse().find(h => ['main', 'personal', 'pair'].includes(h.kind));
                    const lines = mainPool.filter(x => x.src === 'line').sort((a, b) => lastPlayed(P, a.c.kind, a.c.who) - lastPlayed(P, b.c.kind, b.c.who));
                    const it = c.main && (!lastM || lastM.kind !== 'main' || !lines.length) ? mainPool[0] : lines[0];
                    ev = it.src === 'main' ? make(s, P, it.c, 'main') : make(s, P, it.c, 'line');
                } else if (cat[0] === 'state') ev = make(s, P, pick_(cat[1]), 'state');
                else ev = make(s, P, pick_(cat[1]), 'daily');
            }
        }
        P.cur = ev;
        r.save();
        return ev;
    }
    const pick_ = (a) => a[Math.floor(Math.random() * a.length)];
    // 演完了：記進歷史（標籤冷卻）、主線打勾、前提卡用掉、個人線兩人線往下一章
    function commit(ev) {
        const r = R(), s = r && r.get(), P = state();
        if (!P || !ev) return false;
        if (P.hist.some(h => h.w === ev.week && h.id === ev.id)) return false;
        P.hist.push({ w: ev.week, id: ev.id, tag: ev.tag, key: ev.key || '', kind: ev.kind, who: ev.kind === 'main' ? 'main' : ev.who || '', cast: (ev.cast || []).slice(0, 3) });
        if (P.hist.length > 60) P.hist = P.hist.slice(-60);
        if (ev.kind === 'main') P.done[ev.id] = ev.week;
        else if (ev.kind === 'daily') P.daily[ev.id] = ev.week;
        else if (ev.kind === 'personal') { const pl = P.pl[ev.who] || (P.pl[ev.who] = { good: 0, bad: 0 }); pl[ev.line]++; if (ev.line === 'good') delete P.openNext[ev.who]; }
        else if (ev.kind === 'pair') { const pr = P.pair[ev.who] || (P.pair[ev.who] = { good: 0 }); pr.good++; }
        else if (ev.kind === 'state') {
            if (ev.tag === 'route') (ev.cast || []).forEach(id => { P.routeSeen[id] = ev.week; });
            if (ev.tag === 'snub') (ev.cast || []).forEach(id => { P.snubSeen[id] = r.resOf ? (r.resOf(id).snub | 0) : 0; });
            if (ev.tag === 'mood') (ev.cast || []).forEach(id => { P.lowMood[id] = 0; });
        } else if (ev.kind === 'scandal') P.scandals.push(ev.week);
        if (P.cur && P.cur.id === ev.id) P.cur.done = true;
        r.save();
        return true;
    }

    // ── 還掛著的帳：每一場戲都要推進或結清一條。{ id, text, who:[團員 id], at 開的週, touch 上次動的週, closed, how }
    let _dn = 0;
    function debtOpen(text, who) {
        const r = R(), s = r && r.get(), P = state();
        const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!P || !t) return null;
        if (P.debts.some(d => !d.closed && d.text === t)) return null;
        const d = { id: 'db_' + Date.now().toString(36) + (_dn++), text: t, who: (who || []).filter(id => ms(s).some(m => m.id === id)).slice(0, 3), at: s.week, touch: s.week, closed: 0, how: '' };
        P.debts.push(d);
        debtTidy(s, P);
        r.save();
        return d;
    }
    function debtTouch(id) { const r = R(), s = r && r.get(), P = state(), d = P && P.debts.find(x => x.id === id && !x.closed); if (!d) return false; d.touch = s.week; r.save(); return true; }
    function debtClose(id, how) {
        const r = R(), s = r && r.get(), P = state(), d = P && P.debts.find(x => x.id === id && !x.closed);
        if (!d) return false;
        d.closed = s.week; d.how = String(how || '結清').slice(0, 30);
        r.save();
        return true;
    }
    // 太久沒動的淡掉、掛太多的把最舊那條淡掉；結掉的只留最近 20 條
    function debtTidy(s, P) {
        P.debts.forEach(d => { if (!d.closed && s.week - (d.touch || d.at) >= DEBT_FADE) { d.closed = s.week; d.how = '淡掉了'; } });
        let open = P.debts.filter(d => !d.closed).sort((a, b) => (a.touch || a.at) - (b.touch || b.at));
        while (open.length > DEBT_OPEN_MAX) { const d = open.shift(); d.closed = s.week; d.how = '淡掉了'; }
        const closed = P.debts.filter(d => d.closed).sort((a, b) => b.closed - a.closed).slice(0, 20);
        P.debts = P.debts.filter(d => !d.closed).concat(closed);
    }
    function debts(all) { const P = state(); return P ? P.debts.filter(d => all || !d.closed) : []; }
    // 送模型那段：只帶還沒結的，照最近動過的排，最多 DEBT_BRIEF 字
    function debtBrief() {
        const r = R(), s = r && r.get();
        const lines = debts().slice().sort((a, b) => (b.touch || b.at) - (a.touch || a.at)).map(d => `[${d.id}] ${d.text}${d.who.length ? '（' + d.who.map(id => nameOf(s, id)).filter(Boolean).join('、') + '）' : ''}`);
        let out = '';
        for (const l of lines) { if ((out + l).length + 1 > DEBT_BRIEF) break; out += (out ? '\n' : '') + l; }
        return out;
    }

    // ── 風波：一季最多 SCANDAL_MAX 次；清單空著就永遠不出
    function scandalPick() {
        const r = R(), s = r && r.get(), P = state();
        if (!P || !SCANDALS.length) return null;
        if (P.scandals.filter(w => s.week - w < SCANDAL_SEASON).length >= SCANDAL_MAX) return null;
        const risky = ms(s).map(m => ({ m, risk: scandalRisk(m) })).sort((a, b) => b.risk - a.risk);
        for (const def of shuffle(SCANDALS)) {
            let who = null; try { who = def.who ? def.who(s, risky) : (risky[0] && risky[0].risk >= 0.4 ? risky[0].m.id : null); } catch (e) { who = null; }
            if (who) return { kind: 'scandal', id: def.id, tag: 'scandal', title: def.title, premise: fill(s, def.premise, [who]), cast: [who], week: s.week };
        }
        return null;
    }

    // 這場戲給模型的那段（第 5 段那通用）：題目、出場的人、還掛著的帳
    function brief(ev) {
        const r = R(), s = r && r.get();
        if (!ev || !s) return '';
        const head = ev.kind === 'main' ? `主線・${ev.actName}：${ev.title}${ev.milestone ? '（里程碑）' : ''}` : ev.kind === 'state' ? `狀態：${ev.title}` : ev.kind === 'daily' ? '日常' : ev.title;
        const cast = (ev.cast || []).map(id => nameOf(s, id)).filter(Boolean);
        const db = debtBrief();
        return [head, `題目：${ev.premise}`, cast.length ? `出場：${cast.join('、')}` : '', db ? `還掛著的帳，方括號裡是代號：\n${db}` : '',
            r.rivalText && r.rivalText() ? (ev.id === 'm2_rival' ? '這場的對手：' + r.rivalText(true) : '公司裡的背景，題目用不到就不要提：' + r.rivalText()) : '',
            ...(r.memoLines ? r.memoLines('plot') : [])].filter(Boolean).join('\n');
    }

    // ── 推進這週那一通（task raw_week_plot）回來的東西：劇本、2～3 個選擇（各帶收尾和效果）、一條星圈熱搜、記事、帳的開結。
    //   效果只認固定幾種（FX），數字照上限夾；寫好先存 P.pend（演完回來才選），選了才套到存檔
    const FX = { trust: { lim: 10, who: 1 }, mood: { lim: 10, who: 1 }, form: { lim: 10, who: 1 }, rel: { lim: 10, who: 2 }, rep: { lim: 5, who: 0 }, fans: { lim: 300, who: 0 }, money: { lim: 3000, who: 0 }, open: { lim: 1, who: 1 } };
    const FX_NAME = { trust: '信任', mood: '心情', form: '本週狀態', rel: '關係', rep: '口碑', fans: '粉絲', money: '錢', open: '個人線提前開' };
    const tagIn = (t, name) => (String(t).match(new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)<\\/' + name + '>', 'i')) || [])[1] || '';
    function idByName(s, n) {
        n = String(n || '').trim();
        if (!n) return null;
        const m = ms(s).find(x => x.name === n) || ms(s).find(x => x.name.includes(n) || n.includes(x.name));
        return m ? m.id : null;
    }
    // 一行一項「種類 對象 數字」；認不得的行、對象對不上的丟掉，數字夾在上限內
    function parseFx(s, text) {
        return String(text || '').split(/\n|；|;/).map(l => l.trim()).filter(Boolean).map(l => {
            const m = l.match(/^(trust|mood|form|rel|rep|fans|money|open)\s+(.+?)\s+([+\-−]?\d+)\s*$/i);
            if (!m) return null;
            const k = m[1].toLowerCase(), def = FX[k];
            let v = parseInt(m[3].replace('−', '-'), 10);
            if (!isFinite(v) || !v) return null;
            v = k === 'open' ? 1 : clamp(v, -def.lim, def.lim);
            const who = def.who ? m[2].split(/[+＋、,，]/).map(x => idByName(s, x)).filter(Boolean) : [];
            if (def.who && who.length < def.who) return null;
            return { k, who: who.slice(0, def.who), v };
        }).filter(Boolean).slice(0, 8);
    }
    function parseWeek(raw) {
        const r = R(), s = r && r.get(), text = String(raw || '');
        const first = text.search(/<(choice|trend|memo|debt)\b/i);
        const script = (first >= 0 ? text.slice(0, first) : text).trim();
        const choices = [...text.matchAll(/<choice\b[^>]*>([\s\S]*?)<\/choice>/gi)]
            .map(m => ({ label: tagIn(m[1], 'label').trim().slice(0, 60), after: tagIn(m[1], 'after').trim().slice(0, 600), fx: parseFx(s, tagIn(m[1], 'fx')) }))
            .filter(c => c.label).slice(0, 3);
        const debts = { open: [], close: [] };
        for (const m of text.matchAll(/<debt\b([^>]*)>([\s\S]*?)<\/debt>/gi)) {
            const a = m[1], body = m[2].trim(), act = (a.match(/act\s*=\s*"([^"]*)"/) || [])[1];
            if (act === 'close') { const id = (a.match(/id\s*=\s*"([^"]*)"/) || [])[1]; if (id) debts.close.push({ id: id.trim(), how: body }); }
            else if (body) debts.open.push({ text: body, who: ((a.match(/who\s*=\s*"([^"]*)"/) || [])[1] || '').split(/[、,，+＋]/).map(x => idByName(s, x)).filter(Boolean) });
        }
        return { script, choices, trend: tagIn(text, 'trend').trim().slice(0, 60), memo: tagIn(text, 'memo').trim(), debts };
    }
    // 寫好了：存起來等演完回來選（換頁、關掉遊戲再開都還在）
    function setPend(ev, parsed) {
        const r = R(), P = state();
        if (!P || !ev || !parsed || !parsed.script || parsed.choices.length < 2) return null;
        P.pend = { ev, script: parsed.script, choices: parsed.choices, trend: parsed.trend, memo: parsed.memo, debts: parsed.debts, chosen: -1, played: false, applied: null };
        r.save();
        return P.pend;
    }
    function pend() { const P = state(); return P && P.pend ? P.pend : null; }
    function markPlayed() { const r = R(), p = pend(); if (!p) return false; p.played = true; r.save(); return true; }
    function dropPend() { const r = R(), P = state(); if (P) { P.pend = null; r.save(); } }
    // 套一個選擇：效果（夾過的數字）、帳的開結、熱搜進論壇、記事；演過記進歷史。回 { after, applied:[人看得懂的一行] }
    function choose(i) {
        const r = R(), s = r && r.get(), P = state(), p = P && P.pend;
        if (!p || p.chosen >= 0) return null;
        const c = p.choices[i];
        if (!c) return null;
        const applied = [];
        c.fx.forEach(f => {
            const who = f.who.map(id => ms(s).find(m => m.id === id)).filter(Boolean), names = who.map(m => m.name).join('×'), sign = (f.v > 0 ? '+' : '') + f.v;
            if (f.k === 'trust' || f.k === 'mood' || f.k === 'form') { const m = who[0]; if (!m) return; m[f.k] = clamp((f.k === 'form' ? formOf(m) : (m[f.k] || 0)) + f.v, 0, 100); applied.push(`${names} ${FX_NAME[f.k]} ${sign}`); }
            else if (f.k === 'rel') { if (who.length === 2 && r.relApply) { r.relApply(who[0].id, who[1].id, { delta: f.v }); applied.push(`${names} ${FX_NAME.rel} ${sign}`); } }
            else if (f.k === 'rep') { s.rep = clamp((s.rep || 0) + f.v, 0, 100); applied.push(`口碑 ${sign}`); }
            else if (f.k === 'fans') { s.fans = Math.max(0, s.fans + f.v); applied.push(`粉絲 ${sign}`); }
            else if (f.k === 'money') { s.money += f.v; applied.push(`錢 ${f.v > 0 ? '+' : '−'}ℛ${Math.abs(f.v).toLocaleString()}`); }
            else if (f.k === 'open' && who[0]) { P.openNext[who[0].id] = true; applied.push(`${names} 的個人線下一章提前開`); }
        });
        (p.debts.close || []).forEach(d => { if (debtClose(d.id, d.how)) applied.push('結掉一條帳'); });
        (p.debts.open || []).slice(0, 1).forEach(d => { if (debtOpen(d.text, d.who.length ? d.who : (p.ev.cast || []))) applied.push('多掛一條帳：' + d.text); });
        if (p.trend) s.forum.push('【星圈熱搜】' + p.trend);
        if (p.memo && r.memoSet) r.memoSet('plot', p.memo);
        p.chosen = i; p.applied = applied;
        commit(p.ev);
        r.save(); if (r.emit) r.emit();
        return { after: c.after, applied };
    }

    win.OS_RAW_PLOT = {
        TAG_GAP, SHARE, DEBT_OPEN_MAX, DEBT_FADE, DEBT_BRIEF, TRUST_LV, TRUST_BAD, PAIR_GOOD, PAIR_BAD, SCANDAL_SEASON, SCANDAL_MAX,
        MAIN, ACT_NAME, TRIGGERS, DAILY, PERSONAL, PAIR, SCANDALS,
        state, candidates, pick, commit, brief,
        FX, FX_NAME, parseFx, parseWeek, setPend, pend, markPlayed, dropPend, choose,
        debtOpen, debtTouch, debtClose, debts, debtBrief,
        addScandal, scandalRisk, scandalPick,
    };
    window.OS_RAW_PLOT = win.OS_RAW_PLOT;
})();
