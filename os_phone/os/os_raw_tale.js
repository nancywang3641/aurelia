// ============================================================
// 素顏企劃 RAW：這一週的戲送回劇情演（OS_RAW_TALE）
//   面板跑完一週（數值照規則算好）→ 記成一份劇本（課表、數值前後、發生的事、主線題目、要演到的場面、週日）→ 玩家按「開演」→
//   一則指令送進劇情（OS_LINE_PANEL.run；orderOf：怎麼分章演＋整份劇本，聊天裡直接看得到課表和結果），正文接著前面的章節一章一章寫，最多 MAX 章 → 走到終點寫 [Panel|排下一週|變化] →
//   面板自己打開、變化套進數值。面板不另外叫模型寫戲：短劇看不到前面的劇情，演完劇情那邊也不知道發生過。
//   存在 st.tale（跟著 OS_RAW 的存檔走）：{ week 哪一週, state ready 跑完還沒演｜playing 正在演｜done 演完, by 訓練誰排的, rows, facts, plot 題目, want 要演到的場面,
//     ev 題目原件（開演時記進歷史）, from 上一章叫主角去做的事（正文寫的 [Panel|…]）, show 這週開始前辦過公演, endAt 演完的那章是第幾章, applied 動了哪些數值, told 結果給玩家看過了 }
//   跳過的週（週報按「進入週日」、沒開演就跑下一週）收進 st.tale.past（每筆 { week, by, rows, facts, plot, ev, want, show }）：下次開演時一起送，
//     劇本＝每一週各做了什麼＋從這幾週裡挑一件特別的好好演（focus，開演那一刻定下來存著），其他場面一句帶過。沒挑中的題目不算演過，之後還會排到。
//   還沒跑完這週就先點的場面（直播、團員小事件）放 st.wantNext，跑完併進劇本。
//   純規則，不叫模型。劇本全文在開演那則訊息裡；演到後面那則被總結收掉的話，OS_LINE_PANEL.ruleText 才每輪補上。開演後才加的場面（want 沒有 s 的）那則沒有，每輪另外帶（lateText）。
// ============================================================
(function () {
    'use strict';
    const win = window.parent || window;
    const R = () => win.OS_RAW || window.OS_RAW;
    const PL = () => win.OS_RAW_PLOT || window.OS_RAW_PLOT;
    const LP = () => win.OS_LINE_PANEL || window.OS_LINE_PANEL;

    const MAX = 10;           // 一週最多演幾章
    const CATCH_MAX = 5;      // 好幾週一起交代：最多幾章（只演一件事，其他帶過）
    const PAST_MAX = 12;      // 最多記幾週沒演的，更早的不帶
    const WANT_MAX = 8;       // 要演到的場面最多幾場（多的最舊那場不留）
    const STATS = [['vocal', '唱'], ['dance', '跳'], ['charm', '魅力'], ['sta', '體力'], ['mood', '心情'], ['trust', '信任']];
    const pastOf = (t) => (t && t.past) || [];
    const spanOf = (t) => pastOf(t).length ? `第 ${pastOf(t)[0].week}～${t.week} 週` : `第 ${t.week} 週`;
    const idOf = spanOf;
    const markOf = (t) => `[System:開演${spanOf(t)}]`;
    const maxOf = (t) => pastOf(t).length ? CATCH_MAX : MAX;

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
        if (!by || by.unk) return '';
        if ((by.hand || []).includes(id)) return '課是經紀人直接改過的。';
        const h = (by.hints || {})[id];
        return h === 'rest' ? '目標是多休息。' : h ? `目標是加強${R().STAT_NAME[h]}。` : '沒有指定目標。';
    }
    const whoOf = (by) => by ? '訓練課是團員自己排的，經紀人只給每個人一個目標，要上哪堂、上幾堂由本人決定；通告、錄音、拍 MV 才是經紀人派的。' : '課表是經紀人排的。';
    // 舊存檔的劇本只有課名（當時叫「魅力」、沒寫誰排的）：再送一次開演時補上
    //   later＝已經跑到下一週才補：那一週的安排查不到了，目標不寫
    function upgrade(t, later) {
        if (t.by !== undefined) return;
        const s = R().get(), p = s.plan && s.plan.week === t.week && s.plan.k === 'self' ? s.plan : null;
        t.by = p ? { hints: Object.assign({}, p.hints), hand: [] } : later ? { unk: 1 } : null;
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
                plot = { id: ev.id, title: ev.title, premise: ev.premise, cast, more: ev.id === 'm2_rival' && r.rivalText ? r.rivalText(true) : '' };
            } else ev = null;
        }
        const was = s.tale && s.tale.state === 'ready' && s.tale.week < rep.week ? s.tale : null, past = [];   // 上一次跑完沒有開演：收進來，跟這一週一起等
        if (was) { upgrade(was, true); past.push(...pastOf(was), { week: was.week, by: was.by, rows: was.rows, facts: was.facts, plot: was.plot, ev: was.ev, want: was.want || [], show: !!was.show }); }
        s.tale = { past: past.slice(-PAST_MAX), week: rep.week, state: 'ready', by: rep.by || null, rows, facts, plot, ev, show: !!(db && !db.old && db.week === rep.week), want: (s.wantNext || []).slice(-WANT_MAX), endAt: 0, applied: [], told: false };
        s.wantNext = [];
        save();
        return s.tale;
    }
    // 玩家點了要看的場面：這週還沒演完就加進這一週，不然留給下一次跑完的那週。回 'now' 正在演、'ready' 這週開演時、'next' 還沒跑完
    function want(title, brief, sunday, mine) {   // mine＝玩家自己點了要看的（外出、直播是跑完自動記的）
        const s = R().get(), t = get();
        if (!s) return '';
        const it = { t: String(title || '').slice(0, 40), b: String(brief || '').slice(0, 900), sun: !!sunday, me: !!mine };
        const open = t && (t.state === 'ready' || t.state === 'playing');
        const list = open ? t.want : (Array.isArray(s.wantNext) ? s.wantNext : (s.wantNext = []));
        if (!list.some(x => x.t === it.t && x.b === it.b)) list.push(it);
        while (list.length > WANT_MAX) list.shift();
        save();
        return !open ? 'next' : t.state === 'playing' ? 'now' : 'ready';
    }
    // 好幾週一起交代時，好好演的那一件：出道公演 > 玩家自己點的 > 主線 > 個人線、兩人線 > 緋聞 > 狀況 > 外出和直播 > 日常；一樣重要就挑最近的那週
    const RANK = { main: 6, personal: 5, pair: 5, scandal: 4, state: 3, daily: 1 };
    function pickFocus(t) {
        let best = null;
        const put = (n, o) => { if (!best || n >= best.n) best = Object.assign({ n }, o); };
        pastOf(t).concat([t]).forEach(w => {
            if (w.plot) put(RANK[(w.ev || {}).kind] || 3, { w: w.week, id: w.plot.id || '', t: w.plot.title, b: w.plot.premise, cast: w.plot.cast || [], more: w.plot.more || '', plot: true });
            (w.want || []).forEach(x => put(x.me ? 7 : 2, { w: w.week, t: x.t, b: x.b, cast: [], sun: x.sun }));
            if (w.show) put(8, { w: w.week, t: '出道公演', b: (w.facts || [])[0] || '', cast: [] });
        });
        return best;
    }
    // 開演之後才加的場面：開演那則裡沒有
    const isLate = (t, x) => t.state === 'playing' && !x.s;
    const lateText = (t) => { const a = (t.want || []).filter(x => isLate(t, x)); return a.length ? '開演之後才加的場面，接下來的章節要演到：\n' + a.map(x => `- ${x.sun ? '週日，' : ''}${x.t}：${x.b}`).join('\n') : ''; };
    const focusOf = (t) => t.focus || pickFocus(t);
    const dot = (x) => /[。！？]$/.test(x) ? x : x + '。';
    function scriptSpan(t) {
        const ws = pastOf(t).concat([t]), f = focusOf(t), self = ws.some(w => w.by), num = {}, acts = {};
        // 每一列最後一段是數值（「唱 30→34、跳 25…」）：拆開，課表照週列，數值只寫從頭到尾
        ws.forEach(w => { acts[w.week] = (w.rows || []).map(row => {
            const m = row.match(/^(.*[：。])(唱 \d+.*)。$/);
            if (!m) return row;
            const name = row.split('：')[0], o = num[name] || (num[name] = {});
            STATS.forEach(([k, n]) => { const v = m[2].match(new RegExp('(?:^|、)' + n + ' (\\d+)(?:→(\\d+))?')); if (v) { if (!o[k]) o[k] = [v[1]]; o[k][1] = v[2] || v[1]; } });
            o.last = w.week;
            return m[1];
        }); });
        const nums = Object.keys(num).filter(n => num[n].last === t.week).map(n => `- ${n}：${STATS.filter(([k]) => num[n][k]).map(([k, l]) => num[n][k][0] === num[n][k][1] ? `${l} ${num[n][k][1]}` : `${l} ${num[n][k][0]}→${num[n][k][1]}`).join('、')}。`);
        const now = /^(團員之間的冷熱|在想要不要離開公司)/;   // 這兩樣是當下的狀態，只留最近那週的
        const others = [];
        ws.forEach(w => (w.want || []).forEach(x => { if (!(f && f.w === w.week && f.t === x.t)) { if (isLate(w, x)) return; others.push(`- 第 ${w.week} 週${x.sun ? '的週日' : ''}，${x.t}：${dot(x.b.length > 160 ? x.b.slice(0, 160) + '…' : x.b)}`); } }));
        return ['經紀人就是主角。', whoOf(self ? {} : null), '聲樂課練唱，舞蹈課練跳，表情管理課練魅力（對鏡頭的表情、眼神、小動作）。',
            ...ws.flatMap(w => [`第 ${w.week} 週${self && !w.by ? '（這一週的課表是經紀人排的）' : ''}：`, ...acts[w.week].map(x => '- ' + x), ...(w.facts || []).filter(x => w === t || !now.test(x)).map(x => '- ' + x)]),
            `每個人的數值（箭頭左邊是第 ${ws[0].week} 週開始前，右邊是第 ${t.week} 週週末；滿分 100，體力越低越累，信任是對經紀人的信任）：`, ...nums,
            f ? `特別的那件事，發生在第 ${f.w} 週${f.sun ? '的週日' : ''}：${f.t}。${dot(f.b)}${f.cast.length ? '主要的人：' + f.cast.join('、') + '。' : ''}${f.more ? '\n' + f.more : ''}` : '',
            others.length ? '其他有過的場面，一句話帶過：' : '', ...others].filter(Boolean).join('\n');
    }
    function script(t) {
        if (pastOf(t).length) return scriptSpan(t);
        const had = (t.want || []).filter(x => !isLate(t, x)), w = had.filter(x => !x.sun), sun = had.filter(x => x.sun);
        return ['經紀人就是主角。', whoOf(t.by), '聲樂課練唱，舞蹈課練跳，表情管理課練魅力（對鏡頭的表情、眼神、小動作）。', '每個人這一週的課表，和跑完之後的數值（箭頭左邊是週一開始前，右邊是週末；滿分 100，體力越低越累，信任是對經紀人的信任）：', ...t.rows.map(x => '- ' + x),
            '這一週的結果：', ...t.facts.map(x => '- ' + x),
            t.plot ? `這一週的主線：${t.plot.title}。${t.plot.premise}${/[。！？]$/.test(t.plot.premise) ? '' : '。'}${t.plot.cast.length ? '主要的人：' + t.plot.cast.join('、') + '。' : ''}${t.plot.more ? '\n' + t.plot.more : ''}` : '',
            w.length ? '這一週一定要演到的場面：' : '', ...w.map(x => `- ${x.t}：${x.b}`),
            sun.length ? '週日：' : '週日：全團休整，沒有外出。', ...sun.map(x => `- ${x.t}：${x.b}`)].filter(Boolean).join('\n');
    }

    const goalOf = (t) => pastOf(t).length ? `每一週做了什麼都交代過，${focusOf(t) ? '特別的那件事有了結果，' : ''}時間走到第 ${t.week} 週的週日晚上，主角準備排下一週` : `演到第 ${t.week} 週的週日晚上，${t.plot ? '這一週的主線有了結果，' : ''}${(t.want || []).length ? '要演到的場面都演過，' : ''}主角準備排下一週`;
    const endOf = (t) => `${goalOf(t)}。走到這裡的那一章，結尾單獨寫一行 [Panel|排第 ${t.week + 1} 週|變化]，這一章收在那裡，面板會自己打開`;
    // 開演那一則：格式是線的面板共用的（OS_LINE_PANEL.handoff），這裡只填這一週的內容
    function orderOf(t) {
        const id = idOf(t);
        if (pastOf(t).length) {
            const n = pastOf(t).length + 1, a = pastOf(t)[0].week, f = focusOf(t), M = maxOf(t);
            return LP().handoff({ mark: markOf(t),
                did: `${id}已經在面板裡排好、跑完，課表、數值和結果都定了，全部寫在下面。這 ${n} 週當時都沒有演，現在用劇情一起交代。`,
                from: t.from || '',
                start: `第 1 章從主角把第 ${a} 週的安排告訴在場的人寫起，大家各自的反應短短演過，然後日子往後走，交代第 ${a} 週大家做了什麼，再往下一週走。`,
                pace: [`${id}用 ${M} 章以內演完。照日子順序往後走，每一週各交代大家做了什麼、有什麼變化，用一小段帶過，不要漏掉哪一週。`,
                    f ? `只挑一件特別的事好好演：第 ${f.w} 週的「${f.t}」。時間走到那裡就停下來，把它當成這幾章的重點，用完整的場面演；演完再把剩下的日子帶到最後。其他的事都不展開。` : '挑下面寫的事裡最特別的一件好好演，其他的事都不展開。',
                    '一次回覆只寫一章，不要在一次回覆裡把這幾週演完。',
                    f ? '這次寫第 1 章：先照上面接好上一章，再讓日子往後走，走到特別的那件事開頭就可以停。' : '這次寫第 1 章：先照上面接好上一章，再讓日子往後走，演到一個段落就停。',
                    '數值用來判斷每個人累不累、進步多少、心情怎麼樣，不用念出數字。'],
                end: endOf(t), title: `${id}的內容`, body: script(t) });
        }
        return LP().handoff({ mark: markOf(t),
            did: `${id}已經在面板裡排好、跑完，課表、數值和結果都定了，全部寫在下面。接下來用劇情把這一週演出來。`,
            from: t.from || '',
            start: `${t.show ? '這一週開始前的出道公演先演，結果照下面寫的。公演之後，' : '第 1 章'}從主角把這週的安排告訴在場的人寫起：${t.by ? '每個人這週的目標、誰去跑工作，聽到之後各自的反應、打算怎麼練' : '每個人這週要做什麼、聽到之後各自的反應'}，然後才走進週一。這一段要演出來，但不用長。`,
            pace: [`${id}分成幾章慢慢演，${MAX} 章以內演完，實際用幾章看這一週事情多不多，事情少就早點收，不用湊滿。`,
                '一次回覆只寫一章，不要在一次回覆裡把整週演完。',
                '這次寫第 1 章：先照上面接好上一章，再往週一演，演到一個段落就停，剩下的日子留給後面的章節。',
                '之後每一章接著前一章往下演，照日子往後走。主線、一定要演到的場面和有事發生的日子演仔細，平常上課的日子可以帶過。',
                '數值用來判斷每個人這週累不累、進步多少、心情怎麼樣，不用念出數字。'],
            end: endOf(t), title: `${id}的內容`, body: script(t) });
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
        return { id: idOf(t), mark: markOf(t), script: script(t), late: lateText(t), max: maxOf(t), next: `排第 ${t.week + 1} 週`, back: BACK, endAt: t.state === 'done' ? (t.endAt || -1) : 0,
            goal: goalOf(t) };
    }
    // 玩法說明：正文是導演，要知道這是什麼遊戲、面板裡有什麼、為什麼每隔一陣子就收到一份數據。面板多了大的功能要回來補
    const lineHow = ['這條線的玩法：',
        '- 這是一個偶像經紀公司的養成遊戲。玩家在面板裡當經紀人做決定，正文是導演，把決定的結果演成劇情。',
        '- 一週一輪：玩家在面板裡安排這一週 → 面板把週一到週六跑完，算出每個人的數值和這週的結果 → 整份送回來 → 正文把這一週演成幾章 → 演完在結尾寫一行 [Panel|…]，面板再打開，安排下一週。所以玩家每隔一陣子就會送來一則很長的數據，那是下一段劇情的素材，不是閒聊，也不用回覆或分析它。',
        '- 玩家可以先連跑幾週再一起開演，那時候送來的就是好幾週的數據。',
        '- 每週在面板裡做的：給每個團員一個目標（唱、跳、魅力、休息），接通告、派誰去，請假和加練的要求答不答應，遇到突發的事怎麼選，週日去哪裡走走。',
        '- 隔一陣子才做的：找星探簽新人、去錄音室寫歌和錄 Demo、拍 MV、拍物料和開直播、挑出道名單和每個人的位置、辦出道公演、發實體 CD、上音樂節目打歌。',
        '- 目標的順序：練習生通過月考 → 錄出第一首 Demo → 湊滿人、粉絲夠了，辦出道公演 → 正式出道 → 發片、打歌、準備下一張。走到哪一步看面板現況，正文不提早演。',
        '- 數值的意思：唱、跳、魅力是實力，體力和心情是當下的狀態，信任是對經紀人的信任，冷熱是兩個團員之間的關係；粉絲、口碑、錢是整個團的。',
        '- 數據決定發生了什麼、結果如何，正文決定怎麼演：場面、對話、情緒、每個人的反應由正文寫。劇情裡主角的選擇也會讓信任、心情、關係變化，演完一段時照格式寫回面板。',
        '- 先有面板的結果，才有那一週的劇情。'].join('\n');
    // 沒有在演的時候：劇情時間停在哪。面板可能已經跑到後面幾週（跳過沒開演），正文看得到現況的數字，不講就會自己把那幾週寫掉
    async function linePace() {
        const s = await peek();
        if (!s || s.phase !== 'play') return '';
        const t = s.tale && s.tale.state === 'ready' ? s.tale : null;
        if (t) {
            const a = pastOf(t).length ? pastOf(t)[0].week : t.week;
            return `面板已經跑完${spanOf(t)}，但是還沒開演，那幾週的結果還沒交給正文。劇情時間停在第 ${a} 週開始之前：可以寫當下的對話和日常，不要寫${spanOf(t)}發生的事，也不要跳到後面的週。玩家按了開演，整份內容會送過來，那時候再寫。下面現況裡的數字是那幾週之後的，先不要提。`;
        }
        return `第 ${s.week} 週還沒在面板裡排好、跑完。劇情時間停在這一週開始之前：可以寫當下的對話和日常，不要自己把這一週過完，不要寫課表、練習成果和通告結果，也不要跳到後面的週。`;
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
        if (pastOf(t).length && !t.focus) t.focus = pickFocus(t);   // 開演這一刻定下來：每輪帶的劇本要跟送出去的是同一件
        (t.want || []).forEach(x => { x.s = 1; });
        t.state = 'playing';
        save(); await r.flush();
        const res = await LP().run(orderOf(t));
        if (res === 'sent' || res === 'stuck') {
            // 只有真的演到的題目記進歷史；沒挑中的留給以後
            const w = t.focus ? pastOf(t).concat([t]).find(x => t.focus.plot && x.week === t.focus.w) : t;
            if (w && w.ev && PL()) PL().commit(w.ev);
            t.ev = null; pastOf(t).forEach(x => { x.ev = null; });
        }   // stuck＝字留在輸入框，玩家回去按發送一樣算開演
        else { t.state = was; if (was === 'ready') delete t.focus; }
        save(); await r.flush();
        return res;
    }
    // 這一週（連同之前跳過的）不演（還沒開演）／這一週演到這裡就好（正在演）：直接排下一週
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

    win.OS_RAW_TALE = { MAX, maxOf, spanOf, pastOf, focusOf, get, make, want, script, orderOf, lineHow, linePlay, linePace, lineDone, start, drop, chapters, told, waiting, idOf, markOf };
    window.OS_RAW_TALE = win.OS_RAW_TALE;
})();
