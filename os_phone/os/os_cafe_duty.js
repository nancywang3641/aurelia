// ============================================================
// os_cafe_duty.js — 書咖「人手」頁的兩段：店況、值班日記
// ------------------------------------------------------------
// 只管「畫」和「按了叫誰」：髒度、客訴、薪水、活動效果照舊由 os_cafe.js／os_cafe_hire.js 的結算算，這支不自己改存檔。
//   shop(body)   店況：現在店裡怎樣、誰在顧 → 最近的事 → 這週的活動（辦到現在賣多少）→ 設備 → 打掃
//                要花錢的先開小窗講清楚（做什麼、到哪天、付完剩多少），付完同一個小窗換成收據
//   diary(body)  值班日記：等你決定的建議 → 最近一班留的話 → 照天排的紀錄（小機值班、店員、後院送來的料），點一班看整份
//                小窗裡「處理好的事」跟「菜單建議」分開寫；建議後來有沒有照做看 os_cafe_staff.js 的 adviceDone
// 資料：shop／fund.book／shifts／staff／staff2.diary／pantry.log（收貨紀錄，os_cafe.js 的 _panLog）。
// 第二層小窗跟週班表同一個（OS_CAFE_SHIFT.dlg）。只是看的按鈕掛 ocd-nav（手機看電腦時照樣能按）。
// 不叫模型、不開計時器。要排在 os_cafe_hire.js、os_cafe_shift.js、os_cafe_staff.js 後面。樣式在 css/os_cafe_duty.css（ocy-），底子借 os_cafe_desk.css 的 .ocd。
// ============================================================
(function () {
    'use strict';
    const win = window.parent || window;

    const _g = (k) => win[k] || window[k];
    const _C = () => _g('OS_CAFE'), _H = () => _g('OS_CAFE_HIRE'), _S = () => _g('OS_CAFE_STAFF');
    const _B = () => { const C = _C(); return C && C._b; };
    const _A = () => _g('AUI');
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
    const sign = (n) => (n > 0 ? '+' : '') + fmt(n);
    const fa = (k) => '<i class="fa-solid fa-' + String(k).replace(/^fa-/, '') + '" aria-hidden="true"></i>';
    const DAY_MS = 86400000, LOG_MAX = 80, VISIT_CAP = 80, BOOK_KEEP = 14, DAILY_MAX = 90;
    const md = (d) => { const t = new Date(d * DAY_MS); return (t.getUTCMonth() + 1) + '/' + t.getUTCDate(); };   // dayNum 是本地日，換回來要用 UTC 讀
    const wd = (d) => '日一二三四五六'[new Date(d * DAY_MS).getUTCDay()];
    const mdw = (d) => md(d) + '（' + wd(d) + '）';
    const toast = (msg, type) => { const A = _A(); if (A && A.toast) A.toast(msg, { type: type || 'info' }); };
    const help = (k) => { const A = _A(); return A && A.helpBtn ? A.helpBtn(k) : ''; };
    const dlg = (body, title, html, onClick) => _g('OS_CAFE_SHIFT').dlg(body, title, html, onClick);
    const line = (k, v, cls) => '<div class="ocsh-line' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><b>' + v + '</b></div>';
    // 等存檔讀完時可能已經切頁或換段：晚到的那次不寫
    const alive = (body, sub) => body.isConnected && (body.closest('.oc-win')?.querySelector('.oc-sub.on')?.dataset.sub || sub) === sub;
    // 現在畫面上的那一頁：書咖每分鐘會整段重畫、換成新的元素，小窗開著的時候也會。按下去才拿，別留著打開小窗那時候的
    const live = (body, sub) => { const h = body.ownerDocument.querySelector('.oc-win .oc-crew-host'); return h && h.dataset.sub === sub ? h.querySelector(':scope > .oc-crew-part') : null; };
    const redraw = (body, sub) => { const el = live(body, sub); if (el) return OS_CAFE_DUTY[sub](el); };
    let _seqShop = 0, _seqDiary = 0;

    // ── 店況 ──────────────────────────────────────────────
    async function shopFacts() {
        const C = _C(), B = _B(), H = _H(), S = _S(), now = Date.now();
        const [shop, plan, fund, logs, s2, st] = await Promise.all([
            B.shop().catch(() => ({})), C.shopPlan(), C.getFund().catch(() => null), B.get('visits', []),
            H.get().catch(() => ({ slots: {}, duty: {} })), S && S.get ? S.get().catch(() => null) : null,
        ]);
        return { today: B.dayNum(now), min: B.minOf(now), shop: shop || {}, P: plan, fund, logs: logs || [], s2, hy: H._pure.hygNorm((shop || {}).hyg), bot: st && st.on && st.pick ? st.pick.name || '小機' : '' };
    }
    // 現在誰在顧店
    function onNow(f) {
        const P = _H()._pure, S = P.SHIFT;
        if (f.hy.closed === f.today) return '今天停業整頓，明天照常開店。';
        if (f.min < S.am.start) return '還沒開店，早班 ' + _B().hm(S.am.start) + ' 上班。';
        if (f.min >= S.pm.end) return '今天打烊了。';
        const slot = f.min < S.am.end ? 'am' : 'pm', L = S[slot].label, slots = f.s2.slots || {};
        const d = (f.s2.duty || {})[f.today + ':' + slot], plan = P.dayPlan(slots, f.s2.plan, f.today, !!f.bot)[slot];
        const m = d && !d.off ? ['am', 'pm', 'fl'].map(k => slots[k]).find(x => x && x.sid === d.sid) : null;
        if (m) return L + '：' + m.name + '在顧店。';
        if (!d && plan.who && plan.who !== 'bot' && slots[plan.who]) return L + '：' + slots[plan.who].name + '的班。';
        return f.bot ? L + '：' + f.bot + '在值班。' : L + '現在沒人顧，客人一半會走掉。';
    }
    // 一眼看到的那句：最要緊的先講
    function headOf(f) {
        const P = _H()._pure, h = f.hy, stale = new Set(h.stale.map(x => x.id)).size;
        if (h.closed === f.today) return { lv: 'bad', icon: 'ban', text: '今天停業整頓' };
        if (h.pest) return { lv: 'bad', icon: 'bug', text: '店裡有' + P.PEST[h.pest] };
        if (h.insp && h.insp.told) return { lv: 'bad', icon: 'clipboard-check', text: '衛生局這一兩天會來' };
        if (stale) return { lv: 'warn', icon: 'snowflake', text: '冰箱有 ' + stale + ' 樣過期的料' };
        if (h.dirt >= 40) return { lv: h.dirt >= 60 ? 'bad' : 'warn', icon: 'broom', text: '店裡' + P.hygLabel(h.dirt) };
        return { lv: 'ok', icon: 'bell-concierge', text: h.dirt < 20 ? '店裡乾乾淨淨' : '店裡還算乾淨' };
    }
    function newsOf(f) {
        const P = _H()._pure, h = f.hy, out = [], s = f.s2.slots || {};
        const last = (f.shop.shifts || [])[0];
        if (last) {
            const who = last.who === 'minder' ? '小機值班' : last.who ? esc(last.who) + '，服務分 ' + last.q : '沒人顧';
            out.push(['mug-hot', '上一班（' + (last.slot === 'am' ? '早班' : '晚班') + '）', who + '，人氣 ' + sign(last.pop) , last.pop < 0]);
        }
        if (!s.am && !s.pm && !s.fl) out.push(['user-slash', '還沒請店員', f.bot ? '靠' + esc(f.bot) + '一個人顧' : '沒人顧的班，客人一半會走、人氣 −3', !f.bot]);
        if (h.stale.length && h.pest) out.push(['snowflake', '冰箱', '有 ' + new Set(h.stale.map(x => x.id)).size + ' 樣過期的料還沒倒', true]);
        if (h.insp && h.insp.told && h.pest) out.push(['clipboard-check', '衛生局', '這一兩天會來檢查', true]);
        const nC = h.complaints.filter(c => c.day > f.today - P.HYG.keep).reduce((a, c) => a + (c.w || 1), 0);
        if (nC) out.push(['comment-dots', '這週客訴 ' + nC + ' 件', nC >= P.HYG.complainN ? '太多了，衛生局會來看' : '滿 ' + P.HYG.complainN + ' 件衛生局會來', nC >= P.HYG.complainN]);
        if (h.last) out.push(['clipboard-check', '上次衛生檢查 ' + md(h.last.day), P.INSP_RES[h.last.res] + (h.last.fine ? '，罰 ' + fmt(h.last.fine) + ' 元' : ''), h.last.res !== 'good']);
        return out;
    }
    // 辦過的那一次活動：從開辦到現在（或到那個週日）來了幾位、賣了多少
    function eventResult(ev, today, logs, fund) {
        if (!ev || ev.wk == null) return null;
        const from = ev.day != null ? ev.day : ev.wk * 7 - 3, to = ev.wk * 7 + 3, end = Math.min(to, today);
        const days = (fund && fund.book && fund.book.days) || {};
        let sale = 0;
        for (let d = from; d <= end; d++) sale += (days[d] && days[d].sale) || 0;
        const got = (logs || []).filter(l => l && !l.ev && l.price && l.day >= from && l.day <= end);
        const cut = (logs || []).length >= VISIT_CAP && logs.every(l => !l || l.day >= from);   // 訪客紀錄只留最近一批：更早的已經看不到了
        return { from, to, on: today <= to, sale, n: got.length, cut, old: from <= today - BOOK_KEEP };
    }
    function eventHtml(f) {
        const P = f.P, r = eventResult(P.last, f.today, f.logs, f.fund);
        const sum = r ? (r.n ? '來了 ' + r.n + (r.cut ? ' 位以上' : ' 位') + '，賣出 ' + fmt(r.sale) + ' 元' : '還沒有客人上門') : '';
        if (P.event) {
            const e = P.EVENTS[P.event];
            return '<div class="ocd-note ocy-ev"><div class="ocd-line"><b>' + fa(e.icon) + ' ' + esc(e.name) + '</b><button type="button" class="ocd-link ocd-nav" data-ocy="log">翻訪客簿 ›</button></div>' +
                '<p>' + esc(e.desc) + '。到 ' + mdw(P.weekEnd) + '。</p><p>開辦到現在' + sum + '。</p></div>';
        }
        const was = r && !r.on && !r.old && P.EVENTS[P.last.id] ? '<small class="ocy-was">上次辦的「' + esc(P.EVENTS[P.last.id].name) + '」（' + md(r.from) + ' – ' + md(r.to) + '）：' + (r.n || r.sale ? '賣出 ' + fmt(r.sale) + ' 元' : '沒有客人') + '</small>' : '';
        return '<button type="button" class="ocy-pick" data-ocy="events">' + fa('calendar-plus') + '<span><b>這週還沒辦活動</b><small>一週挑一個，辦到 ' + mdw(P.weekEnd) + '</small></span><em>去挑</em></button>' + was;
    }
    const pips = (lv, top) => '<span class="ocy-pips" aria-label="第 ' + lv + ' 級，最高 ' + top + ' 級">' + Array.from({ length: top }, (_, i) => '<i class="' + (i < lv ? 'on' : '') + '"></i>').join('') + '</span>';

    async function shop(body) {
        const my = ++_seqShop, f = await shopFacts();
        if (my !== _seqShop || !alive(body, 'shop')) return;
        const P = _H()._pure, h = f.hy, hd = headOf(f), G = f.P, news = newsOf(f);
        const cost = P.HYG.cleanCost + (h.pest ? P.HYG.pestCost : 0), dirty = h.dirt >= 30 || h.pest || h.stale.length;
        const gear = Object.keys(G.GEAR).map(k => {
            const g = G.GEAR[k], lv = G.gear[k] || 0, top = lv >= g.price.length;
            return '<div class="ocy-row">' + fa(g.icon) + '<span class="ocy-main"><b>' + esc(g.name) + pips(lv, g.price.length) + '</b><small>' + (lv ? esc(g.lv[lv - 1]) : '還沒買・' + esc(g.lv[0])) + '</small></span>' +
                (top ? '<em class="ocy-done">最好了</em>' : '<button type="button" class="ocy-btn" data-ocy="gear" data-k="' + k + '">' + (lv ? '升級' : '買') + '　' + fmt(g.price[lv]) + '</button>') + '</div>';
        }).join('');
        const on = G.cleanUntil >= f.today;
        body.innerHTML = '<div class="ocd ocy">' +
            '<div class="ocd-line"><h2>店裡的近況</h2>' + help('cafe_crew') + '</div>' +
            '<div class="ocy-now is-' + hd.lv + '"><span class="ocy-badge">' + fa(hd.icon) + '</span><span class="ocy-main"><strong>' + hd.text + '</strong><small>' + esc(onNow(f)) + '</small></span>' +
                (dirty ? '<button type="button" class="ocy-btn is-main" data-ocy="clean">叫清潔公司<small>' + fmt(cost) + ' 元</small></button>' : '') + '</div>' +
            '<div class="ocy-stats"><span>人氣<b>' + fmt(f.shop.popularity || 0) + '</b></span><span>服務分<b>' + (f.shop.qAvg != null ? Math.round(f.shop.qAvg) : '—') + '</b></span><span class="' + (h.dirt >= 40 ? 'is-bad' : '') + '">髒度<b>' + Math.round(h.dirt) + '</b></span></div>' +
            (news.length ? '<div class="ocy-news">' + news.map(x => '<div class="ocy-fact' + (x[3] ? ' is-bad' : '') + '">' + fa(x[0]) + '<span><b>' + x[1] + '</b>' + x[2] + '</span></div>').join('') + '</div>' : '') +
            '<h3>' + fa('calendar-week') + ' 這週的活動</h3>' + eventHtml(f) +
            '<h3>' + fa('store') + ' 設備</h3><div class="ocy-list">' + gear + '</div>' +
            '<h3>' + fa('spray-can-sparkles') + ' 打掃</h3><div class="ocy-list"><div class="ocy-row' + (on ? ' is-on' : '') + '">' + fa('file-signature') + '<span class="ocy-main"><b>清潔合約</b><small>' +
                (on ? '簽到 ' + mdw(G.cleanUntil) + '・每天打烊有人來掃' : '每天打烊有人來掃、清冰箱') + '</small></span><button type="button" class="ocy-btn" data-ocy="sign">' + (on ? '再簽一週' : '簽一週') + '　' + fmt(G.CLEAN_SUB.price) + '</button></div></div>' + (_g('OS_CAFE_LEASE') ? _g('OS_CAFE_LEASE').giveRow() : '') + '</div>';
        body.querySelector('.ocy').addEventListener('click', (e) => {
            const t = e.target.closest('[data-ocy]');
            if (!t || t.disabled) return;
            const k = t.dataset.ocy;
            if (k === 'give') return void _g('OS_CAFE_LEASE').ask('tired');
            if (k === 'log') return _B().openTab('log');
            if (k === 'clean') return payClean(body, f, cost);
            if (k === 'events') return pickEvent(body);
            if (k === 'gear') return payGear(body, f, t.dataset.k);
            if (k === 'sign') return paySign(body, f);
        });
    }

    // ── 付錢的小窗：付之前講清楚，付完換成收據 ──
    //   o：{ title, icon, lead, rows:[[左, 右]]（付之前就看得到的）, cost, run()→{ ok, why, left }, then:[[左, 右]]（收據上寫的期限、之後會怎樣） }
    async function pay(body, o) {
        const fund = await _C().getFund().catch(() => null);
        body = live(body, 'shop');
        if (!body) return;
        const coins = fund ? fund.coins : 0, short = o.cost - coins;
        const rows = (o.rows || []).map(r => line(r[0], r[1])).join('');
        const html = '<div class="ocy-pay"><div class="ocy-lead"><span class="ocy-badge">' + fa(o.icon) + '</span><p>' + o.lead + '</p></div>' + rows +
            line('費用', fmt(o.cost) + ' 元') + line('付完帳戶剩', short > 0 ? '<span class="ocd-out">不夠</span>' : fmt(coins - o.cost) + ' 元') +
            '<button type="button" class="ocsh-act" data-ocy-pay' + (short > 0 ? ' disabled' : '') + '>' + (short > 0 ? '帳戶還差 ' + fmt(short) + ' 元' : '付 ' + fmt(o.cost) + ' 元') + '</button></div>';
        dlg(body, o.title, html, async (e, ov, close) => {
            if (e.target.closest('[data-ocy-ok]')) return close();
            const btn = e.target.closest('[data-ocy-pay]');
            if (!btn || btn.disabled) return;
            btn.disabled = true;
            const r = await Promise.resolve(o.run()).catch(() => ({ ok: false }));
            if (!r || !r.ok) { btn.disabled = false; return toast((r && r.why) || '沒辦成，等一下再試', 'warn'); }
            const left = r.left != null ? r.left : coins - r.cost;
            const box = ov.querySelector('.ocsh-dlgbody');
            if (box) box.innerHTML = '<div class="ocy-pay is-paid"><div class="ocy-lead"><span class="ocy-badge">' + fa('check') + '</span><p><b>付好了</b><br>' + o.lead + '</p></div>' +
                line('扣掉', '−' + fmt(r.cost) + ' 元') + line('帳戶', fmt(left + r.cost) + ' → ' + fmt(left) + ' 元') + (o.then || []).map(x => line(x[0], x[1])).join('') +
                '<button type="button" class="ocsh-act" data-ocy-ok>好</button></div>';
            try { _B().refreshStats(); } catch (er) {}
            redraw(body, 'shop');
        });
    }
    function payGear(body, f, k) {
        const g = f.P.GEAR[k], lv = f.P.gear[k] || 0;
        if (!g || lv >= g.price.length) return;
        return pay(body, { title: (lv ? '升級' : '買') + g.name, icon: g.icon, lead: esc(g.lv[lv]) + '。買了就一直在。', rows: lv ? [['現在', esc(g.lv[lv - 1])]] : [], cost: g.price[lv],
            run: () => _C().buyGear(k), then: [['從現在起', esc(g.lv[lv])]] });
    }
    function paySign(body, f) {
        const to = Math.max(f.P.cleanUntil || 0, f.today - 1) + f.P.CLEAN_SUB.days;
        return pay(body, { title: '清潔合約', icon: 'spray-can-sparkles', lead: '每天打烊有人來掃地、把過期的料倒掉。老鼠蟑螂不包，那個要另外叫清潔公司。', rows: [['簽到', mdw(to)]], cost: f.P.CLEAN_SUB.price,
            run: () => _C().signClean(), then: [['簽到', mdw(to)], ['每天打烊', '髒度 −' + f.P.CLEAN_SUB.dirt]] });
    }
    function payClean(body, f, cost) {
        const h = f.hy, has = [h.dirt >= 30 ? '整間打掃' : '', h.pest ? '抓' + _H()._pure.PEST[h.pest] : '', h.stale.length ? '清冰箱' : ''].filter(Boolean).join('、');
        return pay(body, { title: '叫清潔公司', icon: 'broom', lead: '今天就來，' + has + '，一次弄好。', cost, run: () => _C().cleanShop(), then: [['髒度', Math.round(h.dirt) + ' → 0']] });
    }
    async function pickEvent(body) {
        const P = await _C().shopPlan();
        body = live(body, 'shop');
        if (!body) return;
        const html = '<small class="ocsh-fine">一週只能辦一個，今天就開始，到 ' + mdw(P.weekEnd) + '。</small>' + Object.keys(P.EVENTS).map(k => {
            const e = P.EVENTS[k];
            return '<button type="button" class="ocy-opt" data-ocy-ev="' + k + '">' + fa(e.icon) + '<span><b>' + esc(e.name) + '</b><small>' + esc(e.desc) + '</small></span><em>' + fmt(e.price) + ' 元</em></button>';
        }).join('');
        dlg(body, '這週辦什麼活動？', html, (e, ov, close) => {
            const t = e.target.closest('[data-ocy-ev]'), ev = t && P.EVENTS[t.dataset.ocyEv];
            if (!ev) return;
            close();
            const left = P.weekEnd - P.today + 1;
            pay(body, { title: ev.name, icon: ev.icon, lead: esc(ev.desc) + '。', rows: [['辦到', mdw(P.weekEnd) + (left > 1 ? '，還有 ' + left + ' 天' : '，只剩今天')]], cost: ev.price,
                run: () => _C().setEvent(t.dataset.ocyEv), then: [['辦到', mdw(P.weekEnd)], ['這幾天', esc(ev.desc)]] });
        });
    }

    // ── 值班日記 ──────────────────────────────────────────
    const TABS = [['all', '全部'], ['bot', '小機'], ['crew', '店員'], ['yard', '後院']];
    const NONE = { all: '還沒有紀錄。', bot: '還沒有人值過班。在「排班」最下面挑一位，下班後會寫日記。', crew: '店員還沒留下紀錄。', yard: '還沒收過後院的東西。' };
    const BAD = ['nopay', 'quit', 'absent', 'late', 'gone', 'declined', 'pest'];
    let _at = 'all';

    // 三份紀錄排成一條：新的在上面。回 [{ k, day, t, … }]
    function mergeLog(shifts, crew, yard, B) {
        const out = [];
        (shifts || []).forEach(r => { if (r && r.at) out.push({ k: 'bot', day: B.dayNum(r.at), t: B.minOf(r.at), r }); });
        (crew || []).forEach(x => { if (x) out.push({ k: 'crew', day: x.day, t: x.t || 0, x }); });
        (yard || []).forEach(x => { if (x) out.push({ k: 'yard', day: x.day, t: x.t || 0, x }); });
        return out.map((e, i) => [e, i]).sort((a, b) => (b[0].day - a[0].day) || (b[0].t - a[0].t) || (a[1] - b[1])).map(x => x[0]).slice(0, LOG_MAX);
    }
    // 一張建議後來怎樣了：等你決定／照做了／先不要／（同一道菜後來又提了一次，舊的就作廢）換成新的
    function adviceState(id, st) {
        if ((st.advice || []).some(a => a.id === id)) return ['wait', '等你決定'];
        const d = (st.adviceDone || []).find(x => x.id === id);
        return d ? (d.res === 'done' ? ['done', '照做了'] : ['no', '先不要']) : ['old', '沒處理'];
    }
    const kindIcon = (k) => String((_H().KIND_ICON || {})[k] || 'fa-circle');
    function rowHtml(e, B, topId) {   // topId＝已經寫在上面那張紙條的那一班，清單裡不重複寫一次
        const when = '<time>' + B.hm(e.t) + '</time>';
        if (e.k === 'bot') {
            const r = e.r, sum = r.error ? '沒有來上班' : r.quiet ? '這段時間沒有客人' : '客人 ' + r.visits + ' 位，賣出 ' + fmt(r.earned);
            const text = r.id === topId ? '' : r.report || r.diary || '';
            return '<button type="button" class="ocy-item ocd-nav' + (r.error ? ' is-bad' : '') + '" data-ocy-shift="' + esc(r.id) + '">' + when + fa('paw') + '<span class="ocy-main"><b>' + esc((r.staff && r.staff.name) || '店員') + '值班</b><small>' + sum + '</small>' +
                (text ? '<p>' + esc(text.length > DAILY_MAX ? text.slice(0, DAILY_MAX - 2) + '……' : text) + '</p>' : '') + '</span>' + fa('angle-right') + '</button>';
        }
        if (e.k === 'yard') {
            const x = e.x, what = (x.items || []).map(i => (i.good ? '上等' : '') + esc(i.name) + ' ×' + i.n).join('、');
            return '<div class="ocy-item">' + when + fa('seedling') + '<span class="ocy-main"><b>' + (x.who ? esc(x.who) + '送貨來了' : '後院送貨來了') + '</b><small>收下 ' + what + (x.paid ? '，付了 ' + fmt(x.paid) + ' 元' : '') + '</small></span></div>';
        }
        const x = e.x, bad = BAD.includes(x.kind) || (x.kind === 'insp' && /不合格|警告|客訴/.test(x.text || ''));
        const body = fa(kindIcon(x.kind)) + '<span class="ocy-main"><b>' + esc(x.name) + '</b><small>' + esc(x.text) + '</small></span>';
        return ['insp', 'pest', 'shop', 'fridge'].includes(x.kind)
            ? '<button type="button" class="ocy-item ocd-nav' + (bad ? ' is-bad' : '') + '" data-ocy="shop">' + when + body + fa('angle-right') + '</button>'
            : '<div class="ocy-item' + (bad ? ' is-bad' : '') + '">' + when + body + '</div>';
    }
    function listHtml(all, today, B, topId) {
        const list = all.filter(e => _at === 'all' || e.k === _at);
        if (!list.length) return '<p class="ocy-none">' + NONE[_at] + '</p>';
        let day = null;
        return list.map(e => {
            const head = e.day !== day ? '<h4>' + (e.day === today ? '今天　' : e.day === today - 1 ? '昨天　' : '') + mdw(e.day) + '</h4>' : '';
            day = e.day;
            return head + rowHtml(e, B, topId);
        }).join('');
    }

    async function diary(body) {
        const my = ++_seqDiary, B = _B(), H = _H(), S = _S();
        const ro = !!body.closest('.oc-win.pcs-ro');
        const [shifts, s2, st, menu, pan] = await Promise.all([B.get('shifts', []), H.get().catch(() => ({ diary: [] })), S.get(), B.menu().catch(() => []), B.get('pantry', null)]);
        if (my !== _seqDiary || !alive(body, 'diary')) return;
        if (!ro && (st.unread || s2.unread)) await Promise.all([S.markSeen(), H.markSeen()]).catch(() => {});   // 看到了：頁籤上的紅點收掉
        const adv = await S.pendingAdvice(menu);
        if (my !== _seqDiary || !alive(body, 'diary')) return;
        const today = B.dayNum(Date.now()), all = mergeLog(shifts, s2.diary, pan && pan.log, B);
        const last = (shifts || []).find(r => r && !r.error && (r.report || r.diary)), lt = last ? last.report || last.diary : '';
        body.innerHTML = '<div class="ocd ocy">' +
            '<div class="ocd-line"><h2>值班日記</h2>' + help('cafe_staff') + '</div>' +
            (adv.length ? '<h3>' + fa('hand') + ' 等你決定　<span class="ocy-n">' + adv.length + '</span></h3>' + adv.map(a =>
                '<div class="ocy-slip"><span class="ocy-main"><b>' + S.MENU_DO[a.do] + '「' + esc(a.item) + '」</b><small>' + (a.why ? esc(a.why) + '　' : '') + '—— ' + esc(a.by) + '</small></span>' +
                '<span class="ocy-two"><button type="button" class="ocy-btn is-main" data-ocy-adv="go" data-id="' + esc(a.id) + '">' + (a.do === 'drop' ? '下架' : '備 ' + S.ADV_BATCH + ' 份') + '</button><button type="button" class="ocy-btn" data-ocy-adv="no" data-id="' + esc(a.id) + '">先不要</button></span></div>').join('') : '') +
            (last ? '<div class="ocd-note"><div class="ocd-line"><b>' + fa('pen-nib') + ' ' + esc((last.staff && last.staff.name) || '店員') + '　' + md(B.dayNum(last.at)) + ' ' + B.hm(B.minOf(last.at)) + '</b><button type="button" class="ocd-link ocd-nav" data-ocy-shift="' + esc(last.id) + '">看這一班 ›</button></div><p>' + esc(lt) + '</p></div>' : '') +
            '<div class="ocy-tabs" role="tablist">' + TABS.map(t => '<button type="button" role="tab" class="ocd-nav" data-ocy-tab="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' +
            '<div class="ocy-log"></div></div>';
        const root = body.querySelector('.ocy');
        const paint = () => {
            root.querySelectorAll('[data-ocy-tab]').forEach(b => { const on = b.dataset.ocyTab === _at; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
            root.querySelector('.ocy-log').innerHTML = (_at === 'yard' ? '<button type="button" class="ocd-jump ocd-nav" data-ocy="nb">' + fa('truck') + ' 看進貨單</button>' : '') + listHtml(all, today, B, last && last.id);
        };
        paint();
        try { B.paintDots(); } catch (e) {}   // 看過了、處理掉一張：頁籤上的記號跟著變
        root.addEventListener('click', async (e) => {
            const t = e.target.closest('button');
            if (!t || t.disabled) return;
            const d = t.dataset;
            if (d.ocyTab) { _at = d.ocyTab; return paint(); }
            if (d.ocyShift) { const r = (shifts || []).find(x => x.id === d.ocyShift); return r && shiftDlg(body, r, st); }
            if (d.ocy === 'shop') return B.openTab('crew', 'shop');
            if (d.ocy === 'nb') { const D = _g('OS_CAFE_DESK'); if (D && D.labAt) D.labAt('nb'); return B.openTab('kitchen'); }
            if (d.ocyAdv) {
                t.disabled = true;
                if (d.ocyAdv === 'go') await S.adviceGo(d.id); else await S.adviceNo(d.id);
                redraw(body, 'diary');
            }
        });
    }

    // ── 一班的整份日記：寫了什麼 → 處理好的 → 沒辦成的 → 建議（後來怎樣）──
    function shiftDlg(body, r, st) {
        const S = _S(), B = _B(), sec = (icon, title, rows) => rows.length ? '<h3>' + fa(icon) + ' ' + title + '</h3>' + rows.join('') : '';
        const row = (text, tag) => '<div class="ocy-did"><span>' + text + '</span>' + (tag || '') + '</div>';
        const did = (r.incidents || []).map(x => row(esc(x.who) + esc((S.INCIDENTS[x.kind] || {}).label || '') + '：' + esc(x.label) + (x.say ? '，「' + esc(x.say) + '」' : ''), x.pt ? '<em class="' + (x.pt < 0 ? 'is-neg' : 'is-pos') + '">' + sign(x.pt) + ' PT</em>' : ''))
            .concat((r.boss || []).filter(x => x.ok).map(x => row(esc(S.careText(x)) + (x.why ? '：' + esc(x.why) : ''))))
            .concat(r.recommend ? [row('接下來先推「' + esc(r.recommend) + '」')] : []);
        const not = (r.boss || []).filter(x => !x.ok).map(x => row(esc(S.careText(x)) + '：' + esc(x.note || '沒按成')));
        const adv = (r.menuAdv || []).map(x => { const s = adviceState(x.id, st); return row(S.MENU_DO[x.do] + '「' + esc(x.item) + '」' + (x.why ? '：' + esc(x.why) : ''), '<em class="ocy-tag is-' + s[0] + '">' + s[1] + '</em>'); });
        const day = B.dayNum(r.at);
        const html = '<div class="ocd ocy ocy-shift"><small class="ocsh-fine">' + mdw(day) + ' ' + B.hm(B.minOf(r.at)) + (r.error ? '' : r.quiet ? '　這段時間沒有客人' : '　客人 ' + r.visits + ' 位，賣出 ' + fmt(r.earned)) + '</small>' +
            (r.error ? '<p class="ocd-out">這一班沒有來。可以到「排班」最下面按「立刻上班」再叫一次。</p>' : '') +
            (r.diary ? '<div class="ocd-note"><p>' + esc(r.diary) + '</p></div>' : '') +
            (r.report ? sec('clipboard-list', '給老闆的話', ['<p class="ocy-say">' + esc(r.report) + '</p>']) : '') +
            (r.notify ? sec('comment', '私下留的話', ['<p class="ocy-say">' + esc(r.notify) + '</p>']) : '') +
            sec('circle-check', '處理好的事', did) + sec('circle-xmark', '沒辦成的事', not) + sec('lightbulb', '菜單建議', adv) +
            (r.ptShort ? '<p class="ocd-out">錢包不夠，這班請客、退錢的錢沒扣到。</p>' : '') +
            (r.error || r.quiet ? '' : '<button type="button" class="ocsh-act ocsh-act2 ocd-nav" data-ocy="log">翻訪客簿</button>') + '</div>';
        dlg(body, ((r.staff && r.staff.name) || '店員') + '的這一班', html, (e, ov, close) => { if (e.target.closest('[data-ocy="log"]')) { close(); B.openTab('log'); } });
    }

    const OS_CAFE_DUTY = { shop, diary, _pure: { eventResult, mergeLog, adviceState } };
    win.OS_CAFE_DUTY = OS_CAFE_DUTY;
    if (win !== window) { try { window.OS_CAFE_DUTY = OS_CAFE_DUTY; } catch (e) {} }
})();
