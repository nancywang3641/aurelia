// ============================================================
// os_cafe_shift.js — 書咖週班表（排班方針）
// ------------------------------------------------------------
// 書咖櫃檯窗「人手・排班」那一段：一週七天、早晚兩班誰上，日期下面整列換排班方針，點日子看那天、點班次排放假或上課。
//   誰上哪班照 os_cafe_hire.js 的 dayPlan 算（跟結算 crewSession 同一份）：本人、機動代班或支援、小機值班補位、沒人顧。
//   已經開始的班照實際出勤（staff2.duty）畫，還沒到的照排班預估。
//   點一位店員＝狀態、老闆按鈕、回看面試、辭退（以前班表那兩張卡，搬到第二層）。
// 版面、台詞照局外小樣「書咖週班表_方針版」（交件資料夾）；正式版沒有小樣裡的輪休，機動要另外請（早晚班都有人之後）。
// 不叫模型、不開計時器；寫入全走 OS_CAFE_HIRE（setRule／setLeave／train，排在書咖那條隊）。
// 要排在 os_cafe_hire.js 後面。樣式在 css/os_cafe_hire.css（ocsh-）。
// ============================================================
(function () {
    'use strict';
    const win = window.parent || window;
    const H = () => win.OS_CAFE_HIRE || window.OS_CAFE_HIRE;
    const _A = () => win.AUI || window.AUI;
    const WD = '一二三四五六日';
    let _focus = null;   // 看哪一天（日序號）；沒設＝今天
    let _botFace = '', _botKey = '';

    function _faceOfMinder() {
        const S = win.OS_CAFE_STAFF || window.OS_CAFE_STAFF;
        if (!S || !S.get || !S.faceOf) return Promise.resolve(_botFace);
        return S.get().then(st => {
            const k = st && st.pick ? st.pick.type + ':' + (st.pick.id || st.pick.key) : '';
            if (k === _botKey && _botFace) return _botFace;   // 同一位不重抓；換了人就換臉
            _botKey = k; _botFace = '';
            return k ? Promise.resolve(S.faceOf(st.pick)).then(u => { if (u && _botKey === k) _botFace = u; return _botFace; }) : '';
        }).catch(() => '');
    }
    function _homeOf(s2, sid) { return ['am', 'pm', 'fl'].find(k => s2.slots[k] && s2.slots[k].sid === sid) || null; }

    // 一格：{ who:'am'|'pm'|'fl'|'bot'|'ex'（已經離職的那位）|null, away, extra, passed, settled, main, ex, paid, xpaid }；開始了的班照實際出勤
    //   main＝本來該上這班、結果沒來的那位叫什麼；paid／xpaid＝那天真的付給上班的人、支援的人多少（出勤沒記到薪水的舊紀錄＝null，照現在的日薪估）
    function cellOf(s2, P, day, slot, cx, rule) {
        const U = H()._ui, SH = U.SHIFT[slot], key = day + ':' + slot;
        const started = day < cx.today || (day === cx.today && cx.min >= SH.start);
        const plan = P.dayPlan(s2.slots, rule ? Object.assign({}, s2.plan, { rule }) : s2.plan, day, !!cx.minder, s2.duty)[slot];
        const d = s2.duty[key], dx = s2.duty[key + '+'], end = s2.duty[key + ':e'];
        if (started && (d || end)) {
            const worked = !!(d && !d.off), home = worked ? _homeOf(s2, d.sid) : null, help = !!(dx && !dx.off);
            const who = worked ? (home || 'ex') : end === 'n' ? null : end === 'b' || cx.minder ? 'bot' : null;
            return { who, away: worked ? (d.cover || '') : d ? d.off : (plan.away || ''), extra: help, passed: true, settled: true, main: d && d.off ? d.n || '' : '',
                ex: who === 'ex' ? _exOf(s2, d) : null, paid: worked && d.pay != null ? d.pay : null,
                xm: help ? s2.slots[_homeOf(s2, dx.sid)] || _exOf(s2, dx) : null, xpaid: help && dx.pay != null ? dx.pay : null };
        }
        return Object.assign({ passed: started }, plan);
    }
    // 離職的人：出勤記的名字；沒記到名字的舊紀錄去員工日記找
    function _exOf(s2, d) { return { sid: d.sid, name: d.n || ((s2.diary || []).find(x => x && x.sid === d.sid) || {}).name || '前店員', gender: d.g || 'f', left: true }; }
    function weekCells(s2, P, w0, cx, rule) {
        const out = [];
        for (let i = 0; i < 7; i++) out.push({ day: w0 + i, am: cellOf(s2, P, w0 + i, 'am', cx, rule), pm: cellOf(s2, P, w0 + i, 'pm', cx, rule) });
        return out;
    }
    const _worker = (s2, x) => x.who === 'ex' ? x.ex : x.who && x.who !== 'bot' ? s2.slots[x.who] : null;
    const _helper = (s2, x) => x.extra ? x.xm || s2.slots.fl : null;
    // 這班付了（或會付）多少：上過的照真的付的，沒到的照現在的日薪
    const _payOf = (m, paid) => paid != null ? paid : m && !m.left ? H()._ui.tierPay(m) : 0;
    const _cellPay = (s2, x) => _payOf(_worker(s2, x), x.paid) + (x.extra ? _payOf(_helper(s2, x), x.xpaid) : 0);
    // 一週薪資：每個人上過幾班付了多少、還有幾班預估多少（小機不另計薪）
    function weekPay(s2, cells) {
        const by = new Map(), out = { pay: 0, paid: 0, est: 0, bot: 0, by };
        const add = (m, amt, done) => {
            if (!m) return;
            const x = by.get(m.sid) || by.set(m.sid, { m, n: 0, paid: 0, left: 0, est: 0 }).get(m.sid);
            if (done) { x.n++; x.paid += amt; out.paid += amt; } else { x.left++; x.est += amt; out.est += amt; }
            out.pay += amt;
        };
        cells.forEach(c => ['am', 'pm'].forEach(k => {
            const x = c[k];
            if (x.who === 'bot') out.bot++;
            else add(_worker(s2, x), _payOf(_worker(s2, x), x.paid), x.settled);
            if (x.extra) add(_helper(s2, x), _payOf(_helper(s2, x), x.xpaid), x.settled);
        }));
        return out;
    }
    const _nm = (s2, x, bot) => x.who === 'bot' ? (bot || '小機') : (_worker(s2, x) || {}).name || '';
    const _him = (m) => m && m.gender === 'f' ? '她' : '他';
    const _why = (a) => ({ class: '去上課', rest: '放一天假', rota: '輪休', absent: '請假沒來', nopay: '沒領到薪水沒來', quit: '辭職了' })[a] || '';
    // 小機店長的交班紙條：這一天為什麼這樣排（小樣 shExplain 的說法）
    function explain(s2, c, cx) {
        const U = H()._ui, L = U.SLOT_LABEL, fl = s2.slots.fl, fln = fl ? fl.name : '機動';
        const me = !!cx.minder;
        const miss = ['am', 'pm'].filter(k => c[k].away);
        const orig = (k) => c[k].main || (s2.slots[k] || {}).name || L[k];   // 本來該上這班的那位
        if (miss.length === 2) {
            const head = c.am.away === 'vacant' && c.pm.away === 'vacant' ? '兩班都還沒請人。' : miss.some(k => c[k].away === 'rota') ? '兩班的人都休息。' : '兩班都請假了。';
            if (c.am.who === 'fl') return head + fln + '代早班，晚班' + (me ? '我自己來，讓' + _him(fl) + '早點回家。' : '沒人顧。');
            if (c.pm.who === 'fl') return head + fln + '照原定計畫代晚班，早班' + (me ? '我來，讓' + _him(fl) + '不用連上兩班。' : '沒人顧。');
            return head + (me ? '早晚班都由我顧，這天不另計薪。' : '這天兩班都沒人顧，客人會少一半。');
        }
        if (miss.length) {
            const k = miss[0], s = c[k];
            const who = s.away === 'vacant' ? L[k] + '還沒請人' : orig(k) + _why(s.away);
            return who + '，' + (s.who === 'fl' ? fln + '代' + L[k] + '，工讀費 ' + _payOf(fl, s.paid) + ' 元。' : s.who === 'bot' ? L[k] + '我來顧，店裡照常營業。' : L[k] + '沒人顧，客人會少一半。');
        }
        const nm = (k) => _nm(s2, c[k], cx.minder) || L[k];
        const none = ['am', 'pm'].filter(k => !c[k].who);
        if (none.length) return none.map(k => L[k]).join('和') + '沒人顧，客人少一半。';
        if (c.pm.extra) return '週末晚餐客人多，' + (me ? '我' : '') + '請' + _helper(s2, c.pm).name + '留下來幫' + nm('pm') + '出餐。';
        if (c.am.extra) return (me ? '我' : '') + '讓' + _helper(s2, c.am).name + '跟' + nm('am') + '一起備料，學會了就能獨立顧早班。';
        return nm('am') + '早上備料，' + nm('pm') + '下午接手。兩班都有人' + (fl ? '，' + fln + '可以休息' : '') + '。';
    }
    function _fill(t, s2) { return String(t).replace(/\{fl\}/g, s2.slots.fl ? s2.slots.fl.name : '機動').replace(/\{am\}/g, s2.slots.am ? s2.slots.am.name : '早班'); }
    function _botFaceHtml(cls) { return _botFace ? '<img class="ocsh-bot ' + (cls || '') + '" src="' + H()._ui.esc(_botFace) + '" alt="">' : '<span class="ocsh-bot ' + (cls || '') + '"><i class="fa-solid fa-robot"></i></span>'; }
    // 格子裡的小臉：員工用制服靜態圖（一週十四格不叫衣櫥畫）；小機用值班那位的臉
    function _faceMini(s2, x) {
        if (x.who === 'bot') return _botFaceHtml('ocsh-mini');
        const m = _worker(s2, x);
        if (!m) return '<span class="ocsh-none"><i class="fa-solid fa-user-slash"></i></span>';
        return '<span class="och-pic och-uni-' + (m.gender === 'm' ? 'm' : 'f') + ' ocsh-mini"></span>';
    }
    function _when(day, today) { return day === today ? '今天' : day === today + 1 ? '明天' : H()._ui.md(day); }

    async function render(body, ctx) {
        const Hh = H(), U = Hh._ui, P = Hh._pure, b = ctx.b;
        const s2 = await Hh.get();
        const now = Date.now(), today = b.dayNum(now), min = b.minOf(now), w0Now = P.weekStart(today);
        if (_focus == null || _focus < w0Now || _focus > w0Now + 13) _focus = today;
        const minder = await U.minderName();
        await _faceOfMinder();
        if (!ctx.mine()) return;
        const cx = { today, min, minder };
        const w0 = P.weekStart(_focus), cells = weekCells(s2, P, w0, cx);
        const rule = P.PLAN_RULES[s2.plan.rule] || P.PLAN_RULES.balance;
        const fc = cells[_focus - w0];
        const { pay } = weekPay(s2, cells);
        const covered = cells.reduce((a, c) => a + (c.am.who ? 1 : 0) + (c.pm.who ? 1 : 0), 0);
        const subs = cells.reduce((a, c) => a + ['am', 'pm'].filter(k => c[k].away && c[k].who).length, 0);
        const helps = cells.some(c => c.am.extra || c.pm.extra);
        const fln = s2.slots.fl ? s2.slots.fl.name : '機動';
        const cell = (c, k) => {
            const x = c[k];
            const cls = (x.who === 'fl' && x.away ? ' sub' : x.who === 'bot' ? ' bot' : !x.who ? ' none' : '') + (c.day === _focus ? ' marked' : '') + (k === 'pm' ? ' end' : '') + (x.passed ? ' passed' : '');
            return '<button type="button" class="ocsh-cell' + cls + '" data-shday="' + c.day + '" aria-label="' + U.md(c.day) + U.SLOT_LABEL[k] + (U.esc(_nm(s2, x, minder)) || '沒人顧') + '">' + _faceMini(s2, x) + '<b>' + U.esc(_nm(s2, x, minder) || '沒人') + (x.extra ? '⁺' : '') + '</b></button>';
        };
        const row = (k) => {
            const x = fc[k], m = _worker(s2, x);
            const face = x.who === 'bot' ? _botFaceHtml('ocsh-face') : m ? U.picHtml(m, true, 'ocsh-face') : '<span class="ocsh-none ocsh-face"><i class="fa-solid fa-user-slash"></i></span>';
            const em = x.away && x.who ? '<em>' + (x.away === 'vacant' ? '補位 · ' + U.SLOT_LABEL[k] + '還沒請人' : '代班 · ' + U.esc(x.main || (s2.slots[k] || {}).name || U.SLOT_LABEL[k]) + _why(x.away)) + '</em>' : x.extra ? '<em>＋' + U.esc((_helper(s2, x) || {}).name || fln) + '支援</em>' : '';
            const money = x.who === 'bot' ? (minder ? U.esc(minder) + '顧店' : '小機顧店') : m ? (x.settled ? '已付 ' : '') + _cellPay(s2, x) + ' 元' : x.passed ? '客人少了一半' : '客人會少一半';
            return '<button type="button" class="ocsh-row" data-shift="' + k + '">' + face + '<div><b>' + U.SLOT_LABEL[k] + '　' + U.esc(_nm(s2, x, minder) || '沒人顧') + '</b>' + em + '<small>' + U.slotTime(k) + '　' + money + '</small></div>' +
                '<span>' + (x.passed ? '查看' : x.away && x.who ? '看代班' : '安排') + ' <i class="fa-solid fa-chevron-right"></i></span></button>';
        };
        body.innerHTML = '<div class="ocsh">' +
            '<div class="ocsh-head"><strong>一週班表</strong><div class="ocsh-weeknav"><button type="button" data-shweek="-1" aria-label="上一週"' + (w0 <= w0Now ? ' disabled' : '') + '><i class="fa-solid fa-chevron-left"></i></button>' +
              '<span>' + U.md(w0) + ' – ' + U.md(w0 + 6) + '</span><button type="button" data-shweek="1" aria-label="下一週"' + (w0 >= w0Now + 7 ? ' disabled' : '') + '><i class="fa-solid fa-chevron-right"></i></button></div></div>' +
            '<button type="button" class="ocsh-plan" data-shpol="open" aria-haspopup="dialog"><i class="fa-solid ' + rule.icon + '"></i><span class="ocsh-ruletext"><strong>' + rule.name + '</strong><small>' + U.esc(_fill(rule.sign, s2)) + '</small></span><span class="ocsh-choose">換方針</span></button>' +
            '<div class="ocsh-grid"><div class="ocsh-side"><b>班別</b></div>' +
              cells.map(c => '<button type="button" class="ocsh-date' + (c.day === today ? ' today' : '') + (c.day === _focus ? ' marked' : '') + '" data-shday="' + c.day + '">' + (c.day === today ? '今' : WD[P.weekday(c.day)]) + '<b>' + U.md(c.day).split('/')[1] + '</b></button>').join('') +
              ['am', 'pm'].map(k => '<div class="ocsh-side"><b><i class="fa-solid ' + (k === 'am' ? 'fa-sun' : 'fa-moon') + '"></i>' + U.SLOT_LABEL[k][0] + '</b><span>' + U.hm(U.SHIFT[k].start) + '</span></div>' + cells.map(c => cell(c, k)).join('')).join('') + '</div>' +
            '<div class="ocsh-legend">' + (covered === 14 ? '<strong><i class="fa-solid fa-check"></i> 14 班都有人</strong>' : '<strong class="warn"><i class="fa-solid fa-triangle-exclamation"></i> ' + (14 - covered) + ' 班沒人顧</strong>') +
              '<span>代班 ' + subs + ' 班' + (helps ? '　⁺ ' + U.esc(fln) + '支援' : '') + '</span><button type="button" data-shpay="1">週薪資 ' + pay + ' 元 <i class="fa-solid fa-chevron-right"></i></button></div>' +
            '<div class="ocsh-note">' + _botFaceHtml('ocsh-face') + '<div><b>' + (minder ? '小機店長的交班紙條' : '交班紙條') + '</b>' + U.esc(explain(s2, fc, cx)) + '</div></div>' +
            '<div class="ocsh-day">' + _when(_focus, today) + '・週' + WD[P.weekday(_focus)] + '<span>' + (fc.am.passed && fc.pm.passed ? '已結算' : '點班次安排放假或上課') + '</span></div>' +
            row('am') + row('pm') + '</div>';
        U.paintEmber(body);
        body.onclick = (e) => _onClick(e, body, ctx);
        _watchMinder(body, ctx, minder);
    }
    // 底下「店員」那塊（os_cafe_staff.js 自己重畫）換人、叫他休息：補位的小機變了，班表、紙條、薪資跟著重畫
    let _mo = null;
    function _watchMinder(body, ctx, minder) {
        if (_mo) { _mo.disconnect(); _mo = null; }
        const el = body.parentElement && body.parentElement.querySelector(':scope > .oc-crew-staff');
        if (!el) return;
        const mo = _mo = new ((body.ownerDocument.defaultView || win).MutationObserver)(async () => {
            if (!body.isConnected || !body.querySelector('.ocsh')) return mo.disconnect();
            const now = await H()._ui.minderName();
            if (now !== minder && _mo === mo && body.isConnected && body.querySelector('.ocsh')) { mo.disconnect(); ctx.rerender(); }
        });
        mo.observe(el, { childList: true });
    }

    async function _onClick(e, body, ctx) {
        const t = e.target.closest('button');
        if (!t || t.disabled) return;
        const P = H()._pure;
        if (t.dataset.shday) { _focus = Number(t.dataset.shday); return ctx.rerender(); }
        if (t.dataset.shweek) { const b = ctx.b, today = b.dayNum(Date.now()); _focus = P.weekStart(_focus) + 7 * Number(t.dataset.shweek); if (_focus < today && P.weekStart(_focus) === P.weekStart(today)) _focus = today; return ctx.rerender(); }
        if (t.dataset.shpay) return _payDlg(body, ctx);
        if (t.dataset.shpol === 'open') return _ruleDlg(body, ctx);
        if (t.dataset.shift) return _shiftDlg(body, ctx, t.dataset.shift);
    }

    // ── 浮在櫃檯窗上的小窗（跟打電話同一層 .och-call；換頁、換段會被收掉）──
    function _dlg(body, title, html, onClick) {
        const host = body.closest('.oc-win') || body;
        host.querySelector('.och-call')?.remove();
        host.insertAdjacentHTML('beforeend', '<div class="och-call ocsh-wrap"><div class="ocsh-dlg" role="dialog" aria-label="' + H()._ui.esc(title) + '"><div class="ocsh-dlghead"><h2>' + H()._ui.esc(title) + '</h2><button type="button" class="ocsh-close" aria-label="關閉"><i class="fa-solid fa-xmark"></i></button></div><div class="ocsh-dlgbody">' + html + '</div></div></div>');
        const ov = host.querySelector('.och-call');
        const close = () => ov.remove();
        ov.addEventListener('click', (e) => {
            if (e.target === ov || e.target.closest('.ocsh-close')) return close();
            onClick && onClick(e, ov, close);
        });
        H()._ui.paintEmber(ov);
        return { ov, close };
    }
    async function _ruleDlg(body, ctx) {
        const Hh = H(), U = Hh._ui, P = Hh._pure, b = ctx.b;
        const s2 = await Hh.get(), minder = await U.minderName();
        const now = Date.now(), cx = { today: b.dayNum(now), min: b.minOf(now), minder };
        const w0 = P.weekStart(_focus);
        const fln = s2.slots.fl ? s2.slots.fl.name : '機動';
        const html = '<div class="ocsh-price">我會先顧好請假的班，再安排支援。' + U.esc(fln) + '一天最多上一班。<br>下方預估為選定週的薪資，不含學費。' +
            (s2.slots.fl ? '' : '<br><b>還沒有機動：早晚班都請好之後，可以再請一位機動。</b>') + '</div>' +
            Object.keys(P.PLAN_RULES).map(k => {
                const r = P.PLAN_RULES[k], cur = k === s2.plan.rule;
                return '<button type="button" class="ocsh-choice' + (cur ? ' current' : '') + '" data-rule="' + k + '"><i>' + weekPay(s2, weekCells(s2, P, w0, cx, k)).pay + ' 元／週</i><b>' + (cur ? '<span class="fa-solid fa-check"></span> ' : '') + r.name + '</b><small>' + U.esc(_fill(r.desc, s2)) + '</small></button>';
            }).join('') + '<small class="ocsh-fine">點選後自動調整尚未結算的班次。</small>';
        _dlg(body, '選擇排班方針', html, async (e, ov, close) => {
            const t = e.target.closest('[data-rule]');
            if (!t) return;
            const r = await Hh.setRule(t.dataset.rule);
            if (!r.ok) { const A = _A(); if (A && A.toast) A.toast(r.why); return; }
            close();
            ctx.rerender();
        });
    }
    async function _payDlg(body, ctx) {
        const Hh = H(), U = Hh._ui, P = Hh._pure, b = ctx.b;
        const s2 = await Hh.get(), minder = await U.minderName();
        const now = Date.now(), cx = { today: b.dayNum(now), min: b.minOf(now), minder };
        const w0 = P.weekStart(_focus), cells = weekCells(s2, P, w0, cx);
        const w = weekPay(s2, cells);
        let fee = 0;
        for (let d = w0; d < w0 + 7; d++) for (const k of ['am', 'pm', 'fl']) { const x = s2.plan.leave[d + ':' + k]; if (x && x.k === 'class') fee += x.cost || 0; }
        const role = { am: '早班', pm: '晚班', fl: '機動工讀' };
        ['am', 'pm', 'fl'].forEach(k => { const m = s2.slots[k]; if (m && !w.by.has(m.sid)) w.by.set(m.sid, { m, n: 0, paid: 0, left: 0, est: 0 }); });
        const rows = Array.from(w.by.values()).map(x => [x, x.m.left ? 9 : ['am', 'pm', 'fl'].indexOf(_homeOf(s2, x.m.sid))]).sort((a, b) => a[1] - b[1]).map(([x]) => {
            const bits = [x.n ? '上過 ' + x.n + ' 班 ' + x.paid + ' 元' : '', x.left ? '還有 ' + x.left + ' 班 ' + x.est + ' 元' : ''].filter(Boolean).map(t => '<span class="och-nowrap">' + t + '</span>');
            return '<div class="ocsh-person">' + U.picHtml(x.m, true, 'ocsh-face') + '<div><b>' + U.esc(x.m.name) + '　' + (x.m.left ? '已離職' : role[_homeOf(s2, x.m.sid)]) + '</b><small>' + (bits.join(' · ') || '這週沒排班') + '</small></div><b>' + (x.paid + x.est) + ' 元</b></div>';
        }).join('') + (w.bot ? '<div class="ocsh-person">' + _botFaceHtml('ocsh-face') + '<div><b>' + U.esc(minder || '小機') + '　店長代班</b><small>' + w.bot + ' 班 · 不另計薪</small></div><b>0 元</b></div>' : '');
        const line = (t, n, cls) => '<div class="ocsh-line' + (cls || '') + '">' + t + '<b>' + n + ' 元</b></div>';
        _dlg(body, (w0 > P.weekStart(cx.today) ? '下週' : '這週') + '的人手開銷', '<small class="ocsh-fine">' + U.md(w0) + ' – ' + U.md(w0 + 6) + '　' + (P.PLAN_RULES[s2.plan.rule] || {}).name + '</small>' + rows +
            line('薪資', w.pay) + line('已付', w.paid, ' ocsh-subline') + line('預估', w.est, ' ocsh-subline') + line('上課學費（已付）', fee) + line('合計', w.pay + fee));
    }
    // 點一班：那天這班照常、放假、上課（誰代班、花多少先算給玩家看），再確認；「找他」＝人那頁
    async function _shiftDlg(body, ctx, slot, pick) {
        const Hh = H(), U = Hh._ui, P = Hh._pure, b = ctx.b;
        const s2 = await Hh.get(), minder = await U.minderName();
        const now = Date.now(), today = b.dayNum(now), cx = { today, min: b.minOf(now), minder };
        const day = _focus, L = U.SLOT_LABEL[slot], m = s2.slots[slot];
        const c = { am: cellOf(s2, P, day, 'am', cx), pm: cellOf(s2, P, day, 'pm', cx) };
        const title = _when(day, today) + '・週' + WD[P.weekday(day)] + ' ' + L;
        const cell = c[slot], done = cell.settled ? _worker(s2, cell) : null;
        if (cell.settled && (!m || (done && done.left))) {   // 上過的班、那位已經離職（或那天還沒請人）
            return _dlg(body, title, '<div class="ocsh-person">' + (done ? U.picHtml(done, true, 'ocsh-face') : cell.who === 'bot' ? _botFaceHtml('ocsh-face') : '<span class="ocsh-none ocsh-face"><i class="fa-solid fa-user-slash"></i></span>') +
                '<div><b>' + U.esc(_nm(s2, cell, minder) || '沒人顧') + '　' + L + '</b><small>' + U.slotTime(slot) + (done ? '　<span class="och-nowrap">已付 ' + _payOf(done, cell.paid) + ' 元</span>' + (done.left ? '　已離職' : '') : '') + '</small></div></div><div class="ocsh-price">' + U.esc(explain(s2, c, cx)) + '</div>');
        }
        if (!m) {
            return _dlg(body, title, '<div class="ocsh-price">' + U.esc(explain(s2, c, cx)) + '</div><div class="ocsh-person"><span class="ocsh-none ocsh-face"><i class="fa-solid fa-user-plus"></i></span><div><b>' + L + '還沒人</b><small>' + U.slotTime(slot) + '</small></div></div>' +
                '<button type="button" class="ocsh-act" data-go="hire">去徵人</button>', (e, ov, close) => { if (e.target.closest('[data-go="hire"]')) { close(); b.openTab && b.openTab('crew', 'hire'); } });
        }
        const info = '<div class="ocsh-person">' + U.picHtml(m, true, 'ocsh-face') + '<div><b>' + U.esc(m.name) + '　' + L + '</b><small>' + U.slotTime(slot) + '　<span class="och-nowrap">' + (!cell.settled ? '日薪 ' + U.tierPay(m) + ' 元' : cell.who === slot ? '已付 ' + _payOf(m, cell.paid) + ' 元' : (cell.away === 'vacant' ? '那天還沒到職' : _why(cell.away) || '這班換人顧')) + '</span></small></div>' +
            '<button type="button" class="ocsh-find" data-pp="person">找' + _him(m) + ' <i class="fa-solid fa-chevron-right"></i></button></div>';
        const started = c[slot].passed;
        const rota = U.rotaOn(s2, slot, day, true);   // 本來就輪休的日子：給「照常上班／輪休」，不另外排放假
        const cur = U.offKind(s2, slot, day) || (m.offDay === day ? 'rest' : '') || (cell.away === 'rota' ? 'rota' : '');
        const T = Hh.TRAIN, TC = Hh.TRAIN_COST;
        // 換個安排看看：誰代、花多少
        const trial = (kind) => {
            const p2 = _tryPlan(s2, slot, day, kind, rota);
            const sx = Object.assign({}, s2, { plan: p2 });
            if (!kind && m.offDay === day) sx.slots = Object.assign({}, s2.slots, { [slot]: Object.assign({}, m, { offDay: null }) });
            return { s: sx, c: { am: cellOf(sx, P, day, 'am', cx), pm: cellOf(sx, P, day, 'pm', cx) } };
        };
        const coverText = (x) => x.who === 'fl' ? U.esc(s2.slots.fl.name) + '代' + L + ' · 工讀費 ' + U.tierPay(s2.slots.fl) + ' 元' : x.who === 'bot' ? U.esc(minder || '小機') + '代' + L + ' · 不另計薪' : L + '沒人顧';
        const choice = (key, name, note, extra) => {
            const on = key === (cur === 'class' ? 'class:' + ((s2.plan.leave[day + ':' + slot] || {}).skill || '') : cur);
            const dis = on || (cur === 'class' && !on) || extra.dis;
            return '<button type="button" class="ocsh-choice' + (on ? ' current' : '') + '" data-shdo="' + key + '"' + (dis ? ' disabled' : '') + '><i>' + (on ? '已排好' : extra.tag || '') + '</i><b>' + name + '</b><small>' + note + '</small></button>';
        };
        const rest = trial(rota ? 'rota' : 'rest').c[slot];
        const classRows = Object.keys(T).map(k => {
            const n = (m.train && m.train[k]) || 0, full = n >= TC.length || (m.stats && m.stats[k] >= 5);
            return choice('class:' + k, '上' + T[k].name, coverText(rest) + '・回來' + T[k].note, { tag: full ? '上滿了' : '學費 ' + TC[n] + ' 元', dis: full });
        }).join('');
        const html = info + '<div class="ocsh-price">' + U.esc(explain(s2, c, cx)) + '</div>' +
            (started ? '<small class="ocsh-fine">這班' + (day < today || c[slot].passed && cx.min >= U.SHIFT[slot].end ? '已結算' : '已經開始了') + '。</small>'
                : choice('', '照常上班', U.esc(m.name) + '自己顧' + L, {}) + (rota ? choice('rota', '輪休', coverText(rest), {}) : choice('rest', '放一天假', coverText(rest), {})) + classRows +
                  (cur === 'class' ? '<small class="ocsh-fine">那天要上課，學費付了，改不了。</small>' : '<small class="ocsh-fine">上課當下付學費，那天' + _him(m) + '請假去上課。</small>'));
        _dlg(body, title, html, async (e, ov, close) => {
            const t = e.target.closest('button');
            if (!t || t.disabled) return;
            if (t.dataset.pp === 'person') { close(); return _personDlg(body, ctx, slot); }
            if (t.dataset.shdo != null) { close(); return _confirmDlg(body, ctx, slot, t.dataset.shdo); }
        });
    }
    // 那班改成 kind 之後的班表（還沒存）：本來輪休的日子要上班得記一格 'work'，改回輪休＝拿掉那格
    function _tryPlan(s2, slot, day, kind, rota) {
        const p2 = Object.assign({}, s2.plan, { leave: Object.assign({}, s2.plan.leave) }), key = day + ':' + slot;
        const k = kind === 'rota' ? '' : kind || (rota ? 'work' : '');
        if (k) p2.leave[key] = { k }; else delete p2.leave[key];
        return p2;
    }
    async function _confirmDlg(body, ctx, slot, key) {
        const Hh = H(), U = Hh._ui, P = Hh._pure, b = ctx.b;
        const s2 = await Hh.get(), minder = await U.minderName();
        const now = Date.now(), today = b.dayNum(now), cx = { today, min: b.minOf(now), minder };
        const day = _focus, L = U.SLOT_LABEL[slot], m = s2.slots[slot];
        if (!m) return;
        const [kind, skill] = key.split(':');
        const p2 = _tryPlan(s2, slot, day, kind, U.rotaOn(s2, slot, day, true));
        const sx = Object.assign({}, s2, { plan: p2, slots: !kind && m.offDay === day ? Object.assign({}, s2.slots, { [slot]: Object.assign({}, m, { offDay: null }) }) : s2.slots });
        const c = { am: cellOf(sx, P, day, 'am', cx), pm: cellOf(sx, P, day, 'pm', cx) };
        const x = c[slot];
        const n = skill ? ((m.train && m.train[skill]) || 0) : 0;
        const fee = skill ? Hh.TRAIN_COST[n] : 0;
        const wage = ['am', 'pm'].reduce((a, k) => a + _cellPay(sx, c[k]), 0);
        const who = x.who === 'bot' ? null : sx.slots[x.who];
        const face = x.who === 'bot' ? _botFaceHtml('ocsh-face') : who ? U.picHtml(who, true, 'ocsh-face') : '<span class="ocsh-none ocsh-face"><i class="fa-solid fa-user-slash"></i></span>';
        const what = kind === 'class' ? '上' + Hh.TRAIN[skill].name : kind === 'rest' ? '放一天假' : kind === 'rota' ? '輪休' : '照常上班';
        _dlg(body, '確認' + _when(day, today) + L + '安排', '<div class="ocsh-person">' + face + '<div><b>' + U.esc(m.name) + what + '</b><small>' + U.md(day) + '　' + U.slotTime(slot) + '</small></div></div>' +
            '<div class="ocsh-price">' + U.esc(explain(sx, c, cx)) + '</div><div class="ocsh-line">當天薪資和學費合計<b>' + (wage + fee) + ' 元</b></div>' +
            '<button type="button" class="ocsh-act" data-ok="1">讓小機排好</button><button type="button" class="ocsh-act ocsh-act2" data-back="1">再想想</button>', async (e, ov, close) => {
            const t = e.target.closest('button');
            if (!t || t.disabled) return;
            if (t.dataset.back) { close(); return _shiftDlg(body, ctx, slot); }
            if (!t.dataset.ok) return;
            t.disabled = true;
            const r = kind === 'class' ? await Hh.train(slot, skill, day) : await Hh.setLeave(slot, day, kind);
            const A = _A();
            if (!r || !r.ok) { if (A && A.toast) A.toast((r && r.why) || '沒排成'); t.disabled = false; return; }
            try { b.refreshStats && b.refreshStats(); } catch (er) {}
            close();
            ctx.rerender();
        });
    }
    // 人那頁：狀態、老闆按鈕、回看面試、辭退
    async function _personDlg(body, ctx, slot) {
        const Hh = H(), U = Hh._ui, b = ctx.b;
        const s2 = await Hh.get(), m = s2.slots[slot];
        if (!m) return ctx.rerender();
        const { ov, close } = _dlg(body, m.name, U.personHtml(s2, slot, b), (e, ov2, close2) => {
            const t = e.target.closest('[data-pp]');
            if (t && t.dataset.pp === 'review') { close2(); U.openReview(body, slot, m.sid, 'old'); }
        });
        U.bindPerson(ov, slot, (gone) => { close(); if (gone) return ctx.rerender(); ctx.rerender(); _personDlg(body, ctx, slot); });
    }

    const OS_CAFE_SHIFT = { render, dlg: _dlg, _cellOf: cellOf, _explain: explain, _weekPay: weekPay, focus: (d) => { _focus = d; } };
    win.OS_CAFE_SHIFT = OS_CAFE_SHIFT;
    if (win !== window) { try { window.OS_CAFE_SHIFT = OS_CAFE_SHIFT; } catch (e) {} }
})();
