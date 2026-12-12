// ----------------------------------------------------------------
// [檔案] os_wake.js — 自喚醒的共用排程＋設置「自喚醒」頁（12-12）
// 自喚醒＝沒人按、時間到或遊戲裡發生事情時，功能自己叫一次模型。
//   規則（手動／自動、每天上限、間隔、機率、擲骰）在 os_trigger.js（OS_TRIGGER）；這支只管「什麼時候來問」和一頁看全部。
//   叫模型那一通照舊由各功能自己寫、自己帶 options.task（os_settings.js 的 LLM_TASKS 加一列）。
//
// 什麼時候來問：
//   ・一個計時器，每 60 秒巡一輪登記的（整個奧瑞亞就這一個，功能不准各開一個）。
//       預設只在「奧瑞亞開著＋分頁看得到」時巡；登記帶 background:true 的（心跳、app 自己動）分頁看不到也照跑，跟搬來之前一樣。
//   ・遊戲裡的事：OS_WAKE.poke('raw:week') 這種，綁了那件事的順便問一次。
//
// 登記：OS_WAKE.register(id, spec)，同一個 id 再登記一次是合併（預留的先佔位，功能做好再把 run 接上來）。
//   spec.name／group／task       頁面上的名字、分組、走任務分流的哪一列（顯示模型、點了跳過去）
//   spec.tick(now)               自己管規則的那種（心跳、app）：每輪叫一次，要不要叫模型它自己決定
//   spec.status(now)／items(now) 自己管規則的那種給頁面看的現況（可以是 async）：
//                                 status → { mode:'auto'|'off', count, mins(-1＝各自不同), perDay, today, nextAt }；items → 一個東西一列
//   spec.trigger: { 預設 }       交給 OS_TRIGGER 管規則的那種（define(id, 預設)）：頁面上可以直接改手動／自動、上限、間隔、機率
//   spec.run(event, data)        上面那種到點了要做的事（叫那一通）；回 true／Promise<true>＝真的叫了，這裡替它記一筆 fired()
//                                 沒有 run＝還沒接上：不擲骰、不叫，頁面寫「未接上」
//   spec.driver                  規則在遊戲裡自己問的（素顏企劃星圈、團員小事件）：這裡只列出來、可以改設定，不替它問
//   spec.events                  綁哪些事（頁面顯示用；真正擋的是 OS_TRIGGER 設定裡的 events）
//   spec.background／when()      見上；when 回 false 這輪跳過
//   spec.where／note             頁面上「在哪裡改」「附註」
// 對外：OS_WAKE.register／poke(event, data)／list()／mount(box)（設置窗「自喚醒」那頁）／jumpRoute(task)
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const doc = win.document;
    const BEAT = 60 * 1000, FIRST = 8000;

    const regs = {}, order = [];
    function _T() { return win.OS_TRIGGER || window.OS_TRIGGER; }
    function register(id, spec) {
        if (!id || !spec) return null;
        if (!regs[id]) { regs[id] = { id: id, _last: 0, _busy: false }; order.push(id); }
        const r = Object.assign(regs[id], spec);
        if (r.trigger && _T() && !_T().get(id)) _T().define(id, r.trigger);
        return r;
    }
    function trigOf(r) {
        if (!r.trigger) return null;
        const T = _T();
        if (!T) return null;
        return T.get(r.id) || T.define(r.id, r.trigger);
    }

    function isStandalone() { try { const A = win.OS_API || window.OS_API; return !!(A && A.isStandalone && A.isStandalone()); } catch (e) { return false; } }
    // 奧瑞亞開著：網頁版一直算開著；酒館裡看主窗口開了沒
    function aureliaOpen() {
        if (isStandalone()) return true;
        try { const C = win.AureliaControlCenter || window.AureliaControlCenter; return !!(C && C.isVisible && C.isVisible()); } catch (e) { return false; }
    }
    function pageShown() { try { return doc.visibilityState !== 'hidden'; } catch (e) { return true; } }

    // 交給 OS_TRIGGER 管的那種：自動、擲中才叫 run，叫了記一筆
    function askTrig(r, event, data) {
        if (!r.run || r._busy) return;
        const T = trigOf(r);
        if (!T || T.cfg().mode !== 'auto') return;
        if (r.when && !r.when()) return;
        if (!T.check(event).ok) return;
        r._busy = true;
        let p;
        try { p = Promise.resolve(r.run(event, data)); } catch (e) { p = Promise.reject(e); }
        p.then(function (ok) { if (ok) T.fired(); }, function (e) { console.warn('[自喚醒] 「' + (r.name || r.id) + '」叫失敗:', (e && e.message) || e); })
         .then(function () { r._busy = false; });
    }

    function beat() {
        const now = Date.now(), open = aureliaOpen() && pageShown();
        order.forEach(function (id) {
            const r = regs[id];
            if (!r.background && !open) return;
            if (r.tick) {
                if (r.when && !r.when()) return;
                // 不等上一輪：跟以前各自 setInterval 一樣，上一輪在等模型也照排下一輪（各功能自己有防重複）
                try { Promise.resolve(r.tick(now)).catch(function () {}); } catch (e) {}
            } else if (r.trigger && !r.driver) askTrig(r, 'time');
        });
    }
    function poke(event, data) {
        order.forEach(function (id) {
            const r = regs[id];
            if (r.onEvent) { try { r.onEvent(event, data); } catch (e) {} }
            else if (r.trigger && !r.driver) askTrig(r, event, data);
        });
    }
    let _timer = null;
    setTimeout(function () { if (!_timer) _timer = setInterval(beat, BEAT); }, FIRST);

    // ── 預留、還沒自己登記的：規則在遊戲裡問的兩個（只列出來給她看和改），和台詞包（還沒接上那一通） ──
    //   預設值跟 os_raw_agency_ui.js 的 Circle.trig／Pair.trig 同一組；那邊之後改成自己 register 時這兩列拿掉
    register('raw_circle', { name: '星圈貼文', group: '素顏企劃', task: 'raw_circle', driver: '素顏企劃', events: ['week'],
        trigger: { mode: 'manual', events: ['week'], perDay: 3, mins: 60, chance: 50 }, where: '素顏企劃筆電「星圈」' });
    register('raw_pair', { name: '團員小事件', group: '素顏企劃', task: 'raw_pair', driver: '素顏企劃', events: ['day'],
        trigger: { mode: 'auto', events: ['day'], perDay: 0, mins: 0, chance: 45 }, where: '素顏企劃資料夾「他們之間」', note: '一週最多幾場在「他們之間」調。' });
    register('raw_linepack', { name: '小人台詞包', group: '素顏企劃', task: 'raw_linepack', events: [],
        trigger: { mode: 'manual', events: [], perDay: 1, mins: 7 * 1440, chance: 100 }, note: '叫模型那一通還沒接上，自動也不會叫。' });

    // ════════ 設置「自喚醒」頁 ════════
    const esc = function (t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    const EV = { week: '跑完一週', day: '跑完一天', time: '定時', open: '打開時' };
    const p2 = function (n) { return String(n).padStart(2, '0'); };
    function fmtAt(t, now) {
        const d = new Date(t), n = new Date(now);
        const hm = p2(d.getHours()) + ':' + p2(d.getMinutes());
        return (d.toDateString() === n.toDateString()) ? hm : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
    }
    function fmtGap(m) {
        if (m < 0) return '各自不同';
        if (!m) return '不限';
        if (m % 10080 === 0) return m / 10080 + ' 週';
        if (m % 1440 === 0) return m / 1440 + ' 天';
        if (m % 60 === 0) return m / 60 + ' 小時';
        return m + ' 分';
    }
    const GAPS = [0, 30, 60, 180, 360, 720, 1440, 4320, 10080];   // 間隔下拉的選項（分鐘）；現在的值不在裡面就多列一個
    // 分組照這個順序排（登記的先後不算：預留的那幾個比心跳先載）
    const GROUPS = ['手機', '素顏企劃'];
    function sorted() {
        const g = function (id) { const i = GROUPS.indexOf(regs[id].group); return i < 0 ? GROUPS.length : i; };
        return order.slice().sort(function (a, b) { return g(a) - g(b) || order.indexOf(a) - order.indexOf(b); });
    }
    function routeName(task) {
        try {
            const S = win.OS_SETTINGS || window.OS_SETTINGS;
            if (!S || !S.getRoutes) return '';
            const pick = S.getRoutes()[task];
            if (!pick) return '';
            if (pick === 'main') return '主模型';
            if (pick === 'sec') return '副模型';
            const ch = (S.getChannels ? S.getChannels() : []).find(function (c) { return c.id === pick; });
            return ch ? (ch.name || '未命名通道') : (((S.LLM_TASKS || []).find(function (t) { return t.id === task; }) || {}).def === 'sec' ? '副模型' : '主模型');
        } catch (e) { return ''; }
    }
    // 跳到 AI 模型 → 任務分流，捲到那一列、亮一下
    function jumpRoute(task) {
        const W = win.OS_SETTINGS_WINDOW || window.OS_SETTINGS_WINDOW;
        if (!W) return;
        W.go('ai');
        try { (win._switchApiTab || window._switchApiTab)('route'); } catch (e) {}
        setTimeout(function () {
            const sel = doc.querySelector('.asw-sys select[data-task="' + String(task).replace(/"/g, '') + '"]');
            const line = sel && sel.closest('.set-row-line');
            if (!line) return;
            try { line.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { line.scrollIntoView(); }
            line.classList.remove('awk-flash'); void line.offsetWidth; line.classList.add('awk-flash');
            setTimeout(function () { line.classList.remove('awk-flash'); }, 2200);
        }, 60);
    }

    // 一列的現況（兩種都整理成同一個樣子）
    async function stateOf(r, now) {
        if (r.trigger) {
            const T = trigOf(r);
            if (!T) return null;
            const c = T.cfg(), s = T.status(now);
            const auto = c.mode === 'auto';
            let next;
            if (!auto) next = '手動';
            else if (!r.run && !r.driver) next = '未接上';
            else if (s.max && s.today >= s.max) next = '明天';
            else if (s.nextAt > now) next = fmtAt(s.nextAt, now);
            else next = c.events.length ? c.events.map(function (e) { return EV[e] || e; }).join('、') : '下一輪';
            return { kind: 'trig', mode: auto ? 'auto' : 'manual', cfg: c, perDay: c.perDay, mins: c.mins, today: s.today, next: next, events: c.events };
        }
        let s = null;
        try { s = await r.status(now); } catch (e) { s = null; }
        if (!s) return null;
        let next = '—';
        if (s.mode === 'auto') next = s.nextAt > now ? fmtAt(s.nextAt, now) : '下一輪';
        return { kind: 'fam', mode: s.mode, count: s.count, perDay: s.perDay, mins: s.mins, today: s.today, next: next, raw: s };
    }
    function modeTag(st) {
        if (st.kind === 'fam') return st.mode === 'auto' ? '<span class="asw-tag is-ok">自動・' + st.count + '</span>' : '<span class="asw-tag">關</span>';
        return st.mode === 'auto' ? '<span class="asw-tag is-ok">自動</span>' : '<span class="asw-tag">手動</span>';
    }

    function _help() {
        try {
            const A = win.AUI || window.AUI;
            if (A && A.registerHelp) A.registerHelp({ ss_wake: { title: '自喚醒',
                body: '沒人按時，照時間或遊戲裡的事自己叫一次模型；每叫一次照「模型」那欄的接口計費。\n奧瑞亞沒開或分頁切走時，只有手機那兩項照跑。\n手動＝只在按那個功能的按鈕時才叫。' } });
            return (A && A.helpBtn) ? A.helpBtn('ss_wake') : '';
        } catch (e) { return ''; }
    }
    // 設置窗的 fresh 頁每次切到都會再叫一次：先拆上一次掛的監聽和計時器
    function mount(box) {
        if (box._awkOff) box._awkOff();
        let cur = null, alive = true, timer = 0;
        const help = _help();
        box.classList.add('awk');
        box.innerHTML = '<div class="awk-cols"><div class="awk-list" role="list"></div><div class="awk-detail" hidden></div></div>';
        const list = box.querySelector('.awk-list'), det = box.querySelector('.awk-detail');

        async function paintList() {
            const now = Date.now();
            let h = '', grp = '';
            for (const id of sorted()) {
                const r = regs[id], st = await stateOf(r, now);
                if (!alive) return;
                if (!st) continue;
                if (r.group !== grp) { h += '<div class="asw-group-title awk-gtitle">' + esc(r.group || '') + (grp === '' ? help : '') + '</div>'; grp = r.group; }
                const model = routeName(r.task);
                h += '<button type="button" class="awk-row' + (cur === id ? ' is-on' : '') + '" role="listitem" data-awk="' + esc(id) + '">'
                   +   '<span class="awk-name"><b>' + esc(r.name || id) + '</b>' + modeTag(st) + '</span>'
                   +   '<span class="awk-cells">'
                   +     '<span class="awk-cell"><i>每天上限</i>' + (st.perDay ? st.perDay + ' 次' : '不限') + '</span>'
                   +     '<span class="awk-cell"><i>間隔</i>' + fmtGap(st.mins) + '</span>'
                   +     '<span class="awk-cell"><i>今天</i>' + st.today + ' 次</span>'
                   +     '<span class="awk-cell"><i>下次最早</i>' + esc(st.next) + '</span>'
                   +     '<span class="awk-cell awk-model"><i>模型</i>' + esc(model || '—') + '</span>'
                   +   '</span>'
                   + '</button>';
            }
            list.innerHTML = h || '<div class="asw-hint">沒有登記的項目。</div>';
        }

        async function paintDetail() {
            const r = regs[cur];
            if (!r) { det.hidden = true; box.classList.remove('is-detail'); return; }
            const now = Date.now(), st = await stateOf(r, now);
            if (!alive || !st) return;
            det.hidden = false; box.classList.add('is-detail');
            let h = '<div class="awk-dhead"><button type="button" class="asw-btn awk-back" data-awk-back><i class="fa-solid fa-chevron-left"></i></button>'
                  + '<b class="awk-dname">' + esc(r.name) + '</b>' + modeTag(st) + '</div>'
                  + '<div class="asw-group">';
            if (st.kind === 'trig') {
                const c = st.cfg;
                h += '<label class="asw-row"><span class="asw-row-tx">自動</span><input type="checkbox" class="asw-check" data-awk-set="mode"' + (c.mode === 'auto' ? ' checked' : '') + '></label>'
                   + '<div class="asw-row"><span class="asw-row-tx">綁的事</span><span class="awk-val">' + (c.events.length ? c.events.map(function (e) { return esc(EV[e] || e); }).join('、') : '定時') + '</span></div>'
                   + '<label class="asw-row"><span class="asw-row-tx">每天上限</span><span class="asw-num-wrap"><input type="number" class="asw-num" min="0" max="999" data-awk-set="perDay" value="' + c.perDay + '">次</span></label>'
                   + '<label class="asw-row"><span class="asw-row-tx">間隔</span><select class="asw-num awk-sel" data-awk-set="mins">'
                   +     GAPS.concat(GAPS.indexOf(c.mins) < 0 ? [c.mins] : []).sort(function (a, b) { return a - b; })
                            .map(function (m) { return '<option value="' + m + '"' + (m === c.mins ? ' selected' : '') + '>' + fmtGap(m) + '</option>'; }).join('')
                   + '</select></label>'
                   + '<label class="asw-row asw-row-slide"><span class="asw-row-tx">機率</span><input type="range" class="asw-range" min="0" max="100" step="5" data-awk-set="chance" value="' + c.chance + '"><span class="asw-val">' + c.chance + '%</span></label>';
            } else {
                let its = [];
                try { its = (await r.items(now)) || []; } catch (e) {}
                if (!alive) return;
                h += its.length
                    ? '<div class="awk-items">' + its.map(function (x) {
                        return '<div class="awk-item' + (x.on ? '' : ' is-off') + '"><span class="awk-iname">' + esc(x.name) + '</span>'
                             + '<span class="awk-ival">' + fmtGap(x.mins) + '・' + x.chance + '%・' + (x.on ? (x.ahead ? '已預約 ' : '') + (x.nextAt > now ? fmtAt(x.nextAt, now) : '下一輪') : '暫停') + '</span></div>';
                    }).join('') + '</div>'
                    : '<div class="asw-hint awk-empty">' + (st.raw && st.raw.loaded === false ? '聊天 app 還沒載入。' : '沒有開著的。') + '</div>';
            }
            h += '<div class="asw-row"><span class="asw-row-tx">模型</span><button type="button" class="asw-btn" data-awk-route="' + esc(r.task) + '">' + esc(routeName(r.task) || '—') + '<i class="fa-solid fa-chevron-right awk-go"></i></button></div>'
               + '</div>';
            const notes = [];
            if (r.where) notes.push('設定位置：' + r.where + '。');
            if (r.note) notes.push(r.note);
            if (st.kind === 'fam' && st.raw && st.raw.needStory) notes.push('沒開故事時不叫。');
            if (notes.length) h += '<div class="asw-note">' + notes.map(esc).join('<br>') + '</div>';
            det.innerHTML = h;
        }

        function setCfg(key, el) {
            const r = regs[cur], T = r && trigOf(r);
            if (!T) return;
            const v = key === 'mode' ? (el.checked ? 'auto' : 'manual') : Number(el.value);
            const c = T.setCfg({ [key]: v }, '自喚醒設定');
            if (!c) return;
            if (key === 'chance') { const o = el.parentNode.querySelector('.asw-val'); if (o) o.textContent = c.chance + '%'; }
            else if (key !== 'mode' && String(c[key]) !== el.value) el.value = c[key];   // 夾回範圍
            paintList();
            if (key === 'mode') paintDetail();
        }

        const onClick = function (ev) {
            const t = ev.target;
            const rt = t.closest('[data-awk-route]');
            if (rt) { jumpRoute(rt.dataset.awkRoute); return; }
            if (t.closest('[data-awk-back]')) { cur = null; paintDetail(); paintList(); return; }
            const row = t.closest('[data-awk]');
            if (row) { cur = row.dataset.awk; paintList(); paintDetail(); }
        };
        const onChange = function (ev) { const k = ev.target.dataset && ev.target.dataset.awkSet; if (k && k !== 'chance') setCfg(k, ev.target); };
        const onInput = function (ev) { const k = ev.target.dataset && ev.target.dataset.awkSet; if (k === 'chance') setCfg(k, ev.target); };
        box.addEventListener('click', onClick);
        box.addEventListener('change', onChange);
        box.addEventListener('input', onInput);

        paintList();
        // 開著這頁時「今天幾次」「下次最早」每分鐘重看一次；關窗收掉
        timer = setInterval(function () { if (!box.isConnected) { clearInterval(timer); return; } paintList(); if (cur && regs[cur] && !regs[cur].trigger) paintDetail(); }, BEAT);
        box._awkOff = function () {
            alive = false; clearInterval(timer); box._awkOff = null;
            box.removeEventListener('click', onClick); box.removeEventListener('change', onChange); box.removeEventListener('input', onInput);
        };
        return function () { if (box._awkOff) box._awkOff(); };
    }

    const API = { register: register, poke: poke, mount: mount, jumpRoute: jumpRoute,
        list: function () { return sorted().map(function (id) { const r = regs[id]; return { id: id, name: r.name, group: r.group, task: r.task, background: !!r.background, wired: !!(r.tick || r.run || r.driver) }; }); },
        _beat: beat };
    win.OS_WAKE = API;
    if (win !== window) window.OS_WAKE = API;
})();
