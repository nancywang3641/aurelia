// ============================================================
// 素顏企劃 RAW：這一週的戲送回劇情演（OS_RAW_TALE）
//   面板跑完一週（數值照規則算好）→ 記成一份劇本（課表、數值前後、發生的事、主線題目、要演到的場面、週日）→ 玩家按「開演」→
//   一則指令送進劇情（OS_LINE_PANEL.run；orderOf：怎麼分章演＋整份劇本，聊天裡直接看得到課表和結果），正文接著前面的章節一章一章寫，最多 MAX 章 → 走到終點寫 [Panel|排下一週|變化] →
//   面板自己打開、變化套進數值。面板不另外叫模型寫戲：短劇看不到前面的劇情，演完劇情那邊也不知道發生過。
//   存在 st.tale（跟著 OS_RAW 的存檔走）：{ week 哪一週, state ready 跑完還沒演｜playing 正在演｜done 演完, by 訓練誰排的, rows, facts, plot 題目, want 要演到的場面,
//     ev 題目原件（開演時記進歷史）, from 上一章叫主角去做的事（正文寫的 [Panel|…]）, show 這週開始前辦過公演, endAt 演完的那章是第幾章, applied 動了哪些數值, told 結果給玩家看過了 }
//   還沒跑完這週就先點的場面（直播、團員小事件）放 st.wantNext，跑完併進劇本。
//   純規則，不叫模型；開演之後劇本另外每輪由 OS_LINE_PANEL.ruleText 帶給正文：演到後面幾章時開演那則可能已經被總結收掉，開演後才加的場面也只在那份裡。
// ============================================================
(function () {
    'use strict';
    const win = window.parent || window;
    const R = () => win.OS_RAW || window.OS_RAW;
    const PL = () => win.OS_RAW_PLOT || window.OS_RAW_PLOT;
    const LP = () => win.OS_LINE_PANEL || window.OS_LINE_PANEL;

    const MAX = 10;           // 一週最多演幾章
    const WANT_MAX = 8;       // 要演到的場面最多幾場（多的最舊那場不留）
    const STATS = [['vocal', '唱'], ['dance', '跳'], ['charm', '魅力'], ['sta', '體力'], ['mood', '心情'], ['trust', '信任']];
    const idOf = (t) => `第 ${t.week} 週`;
    const markOf = (t) => `[System:開演第 ${t.week} 週]`;

    const get = () => { const s = R() && R().get(); return (s && s.tale) || null; };
    const save = () => { R().save(); };

    // 訓練課帶上「課」字，跟同一行後面的數值分開
    const lesson = (what) => Object.values(R().SLOTS).some(b => b.kind === 'train' && b.name === what) ? what + '課' : what;
    // 週一到週六做的事：連著幾天一樣的併成一段
    function days(log) {
        const D = R().DAYS, out = [];
        (log || []).forEach((x, i) => {
            const what = lesson(String(x || '休息').replace(/中$/, '')), last = out[out.length - 1];
            if (last && last.what === what) last.to = i; else out.push({ what, from: i, to: i });
        });
        return out.map(o => `週${D[o.from]}${o.to > o.from ? (o.to === o.from + 1 ? '、週' : '到週') + D[o.to] : ''}${o.what}`).join('，');
    }
    // 這個人這週的課是誰定的：by＝OS_RAW.planBy() 那份，null＝整張由經紀人排
    function goal(by, id) {
        if (!by) return '';
        if ((by.hand || []).includes(id)) return '課是經紀人直接改過的。';
        const h = (by.hints || {})[id];
        return h === 'rest' ? '目標是多休息。' : h ? `目標是加強${R().STAT_NAME[h]}。` : '沒有指定目標。';
    }
    const whoOf = (by) => by ? '訓練課是團員自己排的，經紀人只給每個人一個目標，要上哪堂、上幾堂由本人決定；通告、錄音、拍 MV 才是經紀人派的。' : '課表是經紀人排的。';
    // 舊存檔的劇本只有課名（當時叫「魅力」、沒寫誰排的）：再送一次開演時補上
    function upgrade(t) {
        if (t.by !== undefined) return;
        const s = R().get(), p = s.plan && s.plan.week === t.week && s.plan.k === 'self' ? s.plan : null;
        t.by = p ? { hints: Object.assign({}, p.hints), hand: [] } : null;
        t.rows = (t.rows || []).map(row => {
            const m = s.members.find(x => row.startsWith(x.name + '：')), head = m ? m.name.length + 1 : 0;
            const rest = row.slice(head).replace(/(週[一二三四五六](?:(?:、|到)週[一二三四五六])?)(聲樂|舞蹈|魅力)(?=[，。])/g, (a, d, n) => d + (n === '魅力' ? R().SLOTS.charm.name : n) + '課');
            return row.slice(0, head) + (m ? goal(t.by, m.id) : '') + rest;
        });
        t.facts = (t.facts || []).map(byMgr);
    }
    const byMgr = (x) => String(x).replace(/照你的提醒/g, '照經紀人的提醒').replace(/加強(唱|跳|魅)(?=[（，])/g, (a, k) => '加強' + { 唱: '唱功', 跳: '舞技', 魅: '魅力' }[k]);   // 週報的句子是寫給玩家看的，劇本裡換成第三人稱
    // 這一週跑完：把週報記成劇本。left＝這週離開公司的人
    function make(rep, left) {
        const r = R(), s = r.get(), P = PL();
        if (!s || !rep) return null;
        const rows = s.members.map(m => {
            const a = (rep.m0 || {})[m.id];
            const ch = a ? STATS.map(([k, n]) => { const was = a[k] | 0, now = (m[k] == null ? 60 : m[k]) | 0; return was === now ? `${n} ${now}` : `${n} ${was}→${now}`; }).join('、') : '';
            return `${m.name}：${goal(rep.by, m.id)}${days((rep.log || {})[m.id])}。${ch ? ch + '。' : ''}`;
        });
        const sg = (n) => (n > 0 ? '+' : '') + n, facts = [], join = (a) => a.map(x => String(x).replace(/。$/, '')).join('；') + '。';
        const db = s.debut, nm = (ids) => (ids || []).map(i => (s.members.find(m => m.id === i) || {}).name).filter(Boolean).join('、');
        if (db && !db.old && db.week === rep.week) facts.push(`這一週開始前辦了出道公演，${db.passed ? `過了，正式出道的是${nm(db.who)}` : '沒有過關'}${nm(db.out) ? `，沒有上名單、留下來繼續練習的是${nm(db.out)}` : ''}。`);
        facts.push(`錢：收入 ${rep.earned | 0}，支出 ${rep.spent | 0}，公司現在有 ${Math.round(s.money)}。`);
        facts.push([['粉絲', rep.fansD, s.fans], ['口碑', rep.repD, s.rep]].map(([n, d, v]) => `${n}${d ? ' ' + sg(d) : '沒有變'}，現在 ${Math.round(v || 0)}`).join('；') + '。');
        if ((rep.jobs || []).length) facts.push('完成的通告：' + join(rep.jobs));
        if ((rep.notes || []).length) facts.push('發生的事和玩家當時的決定：' + join(rep.notes.map(byMgr)));
        if ((rep.forum || []).length) facts.push('網路上在講的：' + join(rep.forum));
        if ((rep.signs || []).length) facts.push('在想要不要離開公司的練習生：' + rep.signs.map(x => x.name).join('、') + '。');
        if (left && left.length) facts.push('這一週離開公司的練習生：' + left.map(m => m.name).join('、') + '（一直沒等到出道的位置，自己決定走；之後去哪裡還沒定）。');
        const rel = [];   // 兩兩的冷熱：劇情裡的選擇會動到它，下一週帶回去才接得上
        s.members.forEach((x, i) => s.members.slice(i + 1).forEach(y => { const v = r.relOf(x.id, y.id); if (v && (v.v || v.line)) rel.push(`${x.name}和${y.name} ${v.v | 0}${v.line ? `（${v.line}）` : ''}`); }));
        if (rel.length) facts.push('團員之間的冷熱（-100 到 100）：' + rel.join('、') + '。');
        // 題目：跟以前每週主戲同一份清單；序章已經演過第一次進排練室，那一節不再排
        let plot = null, ev = null;
        if (P) {
            const st = P.state();
            if (st) { if (st.done.m1_take == null) st.done.m1_take = 0; if (st.pend) st.pend = null; }
            ev = P.pick();
            if (ev && !ev.done) {
                const cast = (ev.cast || []).map(id => (s.members.find(m => m.id === id) || {}).name).filter(Boolean);
                plot = { title: ev.title, premise: ev.premise, cast, more: ev.id === 'm2_rival' && r.rivalText ? r.rivalText(true) : '' };
            } else ev = null;
        }
        s.tale = { week: rep.week, state: 'ready', by: rep.by || null, rows, facts, plot, ev, show: !!(db && !db.old && db.week === rep.week), want: (s.wantNext || []).slice(-WANT_MAX), endAt: 0, applied: [], told: false };
        s.wantNext = [];
        save();
        return s.tale;
    }
    // 玩家點了要看的場面：這週還沒演完就加進這一週，不然留給下一次跑完的那週。回 'now' 正在演、'ready' 這週開演時、'next' 還沒跑完
    function want(title, brief, sunday) {
        const s = R().get(), t = get();
        if (!s) return '';
        const it = { t: String(title || '').slice(0, 40), b: String(brief || '').slice(0, 900), sun: !!sunday };
        const open = t && (t.state === 'ready' || t.state === 'playing');
        const list = open ? t.want : (Array.isArray(s.wantNext) ? s.wantNext : (s.wantNext = []));
        if (!list.some(x => x.t === it.t && x.b === it.b)) list.push(it);
        while (list.length > WANT_MAX) list.shift();
        save();
        return !open ? 'next' : t.state === 'playing' ? 'now' : 'ready';
    }
    function script(t) {
        const w = (t.want || []).filter(x => !x.sun), sun = (t.want || []).filter(x => x.sun);
        return ['經紀人就是主角。', whoOf(t.by), '聲樂課練唱，舞蹈課練跳，表情管理課練魅力（對鏡頭的表情、眼神、小動作）。', '每個人這一週的課表，和跑完之後的數值（箭頭左邊是週一開始前，右邊是週末；滿分 100，體力越低越累，信任是對經紀人的信任）：', ...t.rows.map(x => '- ' + x),
            '這一週的結果：', ...t.facts.map(x => '- ' + x),
            t.plot ? `這一週的主線：${t.plot.title}。${t.plot.premise}${/[。！？]$/.test(t.plot.premise) ? '' : '。'}${t.plot.cast.length ? '主要的人：' + t.plot.cast.join('、') + '。' : ''}${t.plot.more ? '\n' + t.plot.more : ''}` : '',
            w.length ? '這一週一定要演到的場面：' : '', ...w.map(x => `- ${x.t}：${x.b}`),
            sun.length ? '週日：' : '週日：全團休整，沒有外出。', ...sun.map(x => `- ${x.t}：${x.b}`)].filter(Boolean).join('\n');
    }

    const goalOf = (t) => `演到第 ${t.week} 週的週日晚上，${t.plot ? '這一週的主線有了結果，' : ''}${(t.want || []).length ? '要演到的場面都演過，' : ''}主角準備排下一週`;
    // 開演那一則：格式是線的面板共用的（OS_LINE_PANEL.handoff），這裡只填這一週的內容
    function orderOf(t) {
        const id = idOf(t);
        return LP().handoff({ mark: markOf(t),
            did: `${id}已經在面板裡排好、跑完，課表、數值和結果都定了，全部寫在下面。接下來用劇情把這一週演出來。`,
            from: t.from || '',
            start: `${t.show ? '這一週開始前的出道公演先演，結果照下面寫的。公演之後，' : '第 1 章'}從主角把這週的安排告訴在場的人寫起：${t.by ? '每個人這週的目標、誰去跑工作，聽到之後各自的反應、打算怎麼練' : '每個人這週要做什麼、聽到之後各自的反應'}，然後才走進週一。這一段要演出來，但不用長。`,
            pace: [`${id}分成幾章慢慢演，${MAX} 章以內演完，實際用幾章看這一週事情多不多。`,
                '一次回覆只寫一章，不要在一次回覆裡把整週演完。',
                '這次寫第 1 章：先照上面接好上一章，再往週一演，演到一個段落就停，剩下的日子留給後面的章節。',
                '之後每一章接著前一章往下演，照日子往後走。主線、一定要演到的場面和有事發生的日子演仔細，平常上課的日子可以帶過。',
                '數值用來判斷每個人這週累不累、進步多少、心情怎麼樣，不用念出數字。'],
            end: goalOf(t), title: `${id}的內容`, body: script(t) });
    }

    // ── 給 OS_LINE_PANEL ──
    // 面板沒開著也要拿得到：讀這段故事自己的存檔
    async function peek() {
        const r = R(), id = r && await r.currentId();
        if (!id) return null;
        return r.owner === id && r.get() ? r.get() : r.readSave(id);
    }
    const BACK = '這一段戲裡玩家選的事，讓誰變了多少。一項一項寫，中間用；隔開，每項是「種類 對象 數字」。種類只有這幾種：trust 對經紀人的信任、mood 心情（對象寫一個團員的名字）；rel 兩個團員之間的冷熱（對象寫兩個名字，中間用 + 連）；rep 口碑、fans 粉絲、money 錢（對象寫「團」）。數字是帶正負號的整數：信任、心情、冷熱一項最多 10，口碑最多 5，粉絲最多 300，錢最多 3000。課表已經算過的不要再寫一次。沒有變化就寫「無」。';
    async function linePlay() {
        const s = await peek(), t = s && s.tale;
        if (!t || (t.state !== 'playing' && t.state !== 'done')) return null;
        return { id: idOf(t), mark: markOf(t), script: script(t), max: MAX, next: `排第 ${t.week + 1} 週`, back: BACK, endAt: t.state === 'done' ? (t.endAt || -1) : 0,
            goal: goalOf(t) };
    }
    // 劇情走到終點：變化套進數值，收成 done。只認正在演的那一週，叫幾次都只算一次
    async function lineDone(fx, ch) {
        const r = R(), id = await r.currentId();
        if (!id) return false;
        if (r.owner !== id || !r.get()) await r.load();
        const t = get();
        if (!t || t.state !== 'playing') return false;
        const P = PL(), text = String(fx || '').replace(/＋(?=\s*\d)/g, '+').replace(/[－–—](?=\s*\d)/g, '-');
        t.applied = P && P.applyFx ? P.applyFx(P.parseFx(r.get(), text)) : [];
        t.state = 'done'; t.endAt = ch || 1; t.told = false;
        save(); if (r.emit) r.emit();
        await r.flush();
        return true;
    }

    // ── 面板上的動作 ──
    // 開演。先記成正在演再送：送出去那一刻就開始組提示詞，晚一步這一章就拿不到劇本。沒送成的退回去
    async function start() {
        const r = R(), t = get();
        if (!t || t.state === 'done' || !LP() || !LP().run) return 'notasked';
        upgrade(t);
        const was = t.state, q = LP().asked && LP().asked();
        if (q) t.from = q;   // 重送一次開演時面板底下可能已經不是那一章，記過的留著
        t.state = 'playing';
        save(); await r.flush();
        const res = await LP().run(orderOf(t));
        if (res === 'sent' || res === 'stuck') { if (t.ev && PL()) { PL().commit(t.ev); t.ev = null; } }   // stuck＝字留在輸入框，玩家回去按發送一樣算開演
        else t.state = was;
        save(); await r.flush();
        return res;
    }
    // 這一週不演（還沒開演）／這一週演到這裡就好（正在演）：直接排下一週
    async function drop() {
        const t = get();
        if (!t) return;
        if (t.state === 'ready') R().get().tale = null;
        else { t.endAt = Math.max(1, LP() ? await LP().chaptersSince(markOf(t)) : 1); t.state = 'done'; t.told = true; }
        save(); if (R().emit) R().emit();
        await R().flush();
    }
    async function chapters() { const t = get(); return t && LP() ? Math.max(0, await LP().chaptersSince(markOf(t))) : 0; }
    function told() { const t = get(); if (t) { t.told = true; save(); } }
    const waiting = () => { const t = get(); return t && (t.state === 'ready' || t.state === 'playing') ? t.state : ''; };

    win.OS_RAW_TALE = { MAX, get, make, want, script, orderOf, linePlay, lineDone, start, drop, chapters, told, waiting, idOf, markOf };
    window.OS_RAW_TALE = win.OS_RAW_TALE;
})();
