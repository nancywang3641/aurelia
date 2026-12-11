// ----------------------------------------------------------------
// [檔案] os_cafe_wish.js
// 路徑：os_phone/os/os_cafe_wish.js
// 職責：🎯 書咖「這週的願望」——每週一份，從故事來書咖的角色（大廳客人池 jr_*）各留一個想吃的東西：
//   哪一檯、要有什麼料、主味、不要什麼味道、至少幾分。她在後廚做出符合的那一盤 → 「端給他」→ 他的一句感謝、PT、戳章，收進願望簿。
//   一週只叫一次模型（task 'cafe'，研發頁打開時發現這週還沒有才叫；失敗不重叫、給她一顆「再收一次」）。
//   條件全部照後廚的規則量（OS_CAFE_KITCHEN.facts／judge），模型只出題、不判分。
//   資料在 app_data book_cafe：wishes（這週清單＋願望簿），照片 wimg_<願望id>（跟菜單照片 dimg_ 同一包備份）。
// ⚠️ 排在 os_cafe.js、os_cafe_kitchen.js 後面載入；LobbyNpcs、OS_PT 呼叫當下才找
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const K = 'wishes';
    const PER_WEEK = 5, MAX_CAST = 8, BOOK_KEEP = 80;
    const REWARD = { B: 10, A: 20, S: 40 }, WEEK_BONUS = 50;
    const RANK = { C: 0, B: 1, A: 2, S: 3 };
    const TIER_NAME = { B: '平庸', A: '優良', S: '靈感之作' };

    function _g(n) { return win[n] || window[n]; }
    function _B() { const c = _g('OS_CAFE'); return (c && c._b) || null; }
    function _K() { return _g('OS_CAFE_KITCHEN'); }
    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    function _mkId() { return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }

    // ── 純邏輯（tmp/cafe_wish/wish_test.cjs 直接測）──
    // 這週＝從星期一算起（dayNum 0＝1970-01-01 星期四）
    function weekOf(day) { return day - ((day + 3) % 7 + 7) % 7; }
    function _blank() { return { week: null, list: [], gen: null, book: [], weeks: 0 }; }
    function _norm(v) {
        const o = Object.assign(_blank(), v && typeof v === 'object' ? v : {});
        o.list = Array.isArray(o.list) ? o.list : [];
        o.book = Array.isArray(o.book) ? o.book : [];
        return o;
    }
    // 模型交回來的 → 對得上後廚的才收：檯子、料名（短名）、味道都要在目錄裡；不要的味道跟指定的料本身的味道撞了就拿掉
    function sanitize(raw, cast, cat) {
        const out = [], byName = new Map(cast.map(c => [c.name, c]));
        const stKeys = new Map(cat.stations.map(s => [s.k, s])), stNames = new Map(cat.stations.map(s => [s.name, s]));
        const names = new Set(cat.names), tags = new Set(cat.tags);
        (Array.isArray(raw) ? raw : []).forEach(w => {
            if (!w || out.length >= PER_WEEK) return;
            let who = byName.get(String(w.who || '').trim());
            if (!who) { const hit = cast.filter(c => String(w.who || '').indexOf(c.name) >= 0); if (hit.length === 1) who = hit[0]; }
            if (!who) return;
            const st = stKeys.get(w.st) || stNames.get(w.st);
            if (!st) return;
            const has = Array.from(new Set((Array.isArray(w.has) ? w.has : [w.has]).map(x => String(x || '').trim()).filter(x => names.has(x)))).slice(0, 2);
            const tag = tags.has(w.tag) ? w.tag : '';
            let avoid = tags.has(w.avoid) && w.avoid !== tag ? w.avoid : '';
            if (avoid && cat.tagOf && has.some(n => cat.tagOf[n] === avoid)) avoid = '';
            const tier = TIER_NAME[w.tier] ? w.tier : 'A';
            const line = String(w.line || '').replace(/\s+/g, ' ').trim().slice(0, 60);
            if (!line || (!has.length && !tag)) return;   // 只說「想吃蛋糕」不算願望，要有一點講究
            out.push({ id: _mkId(), key: who.key, who: who.name, story: who.story || '', line, st: st.k, has, tag, avoid, tier,
                thanks: String(w.thanks || '').replace(/\s+/g, ' ').trim().slice(0, 50), done: null });
        });
        return out;
    }
    // 這一盤（OS_CAFE_KITCHEN.facts）對這個願望：每個條件一列；tier 給了才看分數
    function check(w, f, tier) {
        const K0 = _K(), cat = K0 && K0.catalog ? K0.catalog() : { stations: [] };
        const stName = (cat.stations.find(s => s.k === w.st) || {}).name || w.st;
        const parts = [{ k: 'st', label: stName, ok: f.st === w.st }];
        const farm = new Set(cat.farm || []);   // 後院的作物只有倉庫有貨才拿得到，條件上寫清楚
        (w.has || []).forEach(n => parts.push({ k: 'has', label: '有' + n + (farm.has(n) ? '（後院的）' : ''), ok: f.names.indexOf(n) >= 0 }));
        if (w.tag) parts.push({ k: 'tag', label: '吃得出' + w.tag, ok: f.top.indexOf(w.tag) >= 0 });
        if (w.avoid) parts.push({ k: 'avoid', label: '不要' + w.avoid, ok: f.all.indexOf(w.avoid) < 0 });
        parts.push({ k: 'tier', label: '至少' + TIER_NAME[w.tier], ok: tier ? (RANK[tier] || 0) >= RANK[w.tier] : null });
        return { ok: parts.every(p => p.ok === true), parts };
    }

    // ── 資料 ──
    async function get() { const B = _B(); return _norm(B ? await B.get(K, null) : null); }
    function _mut(fn) {
        const B = _B();
        if (!B || !B.locked) return Promise.resolve({ ok: false, why: '書咖還沒準備好' });
        return B.locked(async () => {
            const s = _norm(await B.getStrict(K, null));
            const [ret, save] = await fn(s, B);
            if (save) await B.set(K, s);
            return ret;
        });
    }
    function thisWeek() { const B = _B(); return B ? weekOf(B.dayNum(Date.now())) : null; }
    function stale(s) { return s.week !== thisWeek(); }

    // 這週要寫願望的人：從故事來的客人（同一個角色好幾個故事只算一個），隨機挑幾位
    async function _cast() {
        const LN = _g('LobbyNpcs');
        let roster = [];
        try { roster = (LN && LN.cafeRoster) ? await LN.cafeRoster() : []; } catch (e) {}
        const seen = new Set(), out = [];
        (roster || []).forEach(r => {
            if (!r || !String(r.key || '').startsWith('jr_') || seen.has(r.stableKey || r.key)) return;
            seen.add(r.stableKey || r.key);
            out.push({ key: r.key, name: r.name, persona: String(r.persona || '').slice(0, 240) });
        });
        for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
        return out.slice(0, MAX_CAST);
    }
    function _prompt(cast, cat, oven) {
        const st = cat.stations.map(s => s.k + '＝' + s.name + (s.oven && !oven ? '（店裡還沒有烤箱，先別出這一檯）' : '')).join('、');
        return [
            { role: 'system', content: '你在替一間咖啡書店寫「這週的願望」。來店裡的熟客都是從各自故事裡走出來的角色；每週店長會看大家留下的願望，在後廚做出那道東西端給他。' },
            { role: 'user', content: [
                '【這週會留願望的客人】',
                cast.map(c => '- ' + c.name + '：' + (c.persona || '（沒有資料）')).join('\n'),
                '',
                '【後廚的檯子】' + st,
                '【後廚有的料】' + cat.names.join('、'),
                '【味道】' + cat.tags.join('、'),
                '',
                '挑 ' + PER_WEEK + ' 位客人（人不夠就有人寫兩個），照他的個性、最近的處境，各寫一個這週想吃或想喝的東西。',
                '願望要做得出來、但要讓店長動點腦筋：指定檯子，再從料裡挑一到兩樣他一定要吃到的，或指定吃得出哪種味道；可以加一個不想要的味道。',
                '其中一個難一點，要「靈感之作」（S），其他要「優良」（A）或「平庸」（B）以上。',
                'line 是他自己留在願望板上的話，用他的口吻，40 字以內，要看得出為什麼想吃這個；thanks 是吃到時對店長說的一句，30 字以內。',
                '',
                '只回 JSON，繁體中文：',
                '{"wishes":[{"who":"客人名字","line":"","st":"檯子代碼","has":["料名"],"tag":"味道或空字串","avoid":"不要的味道或空字串","tier":"S|A|B","thanks":""}]}',
                'who、料名、味道都要照上面清單一字不差。'
            ].join('\n') },
        ];
    }
    function _config() {
        const OS = _g('OS_SETTINGS');
        if (!OS) return {};
        const sec = OS.getSecondaryConfig ? OS.getSecondaryConfig() : null;
        return Object.assign({}, (sec && (sec.key || (sec.useSystemApi && sec.stProfileId))) ? sec : (OS.getConfig ? OS.getConfig() : {}));
    }
    let _genBusy = null;
    // 收這週的願望（一通）。force＝她按「再收一次」
    function generate(force) {
        if (_genBusy) return _genBusy;
        _genBusy = (async () => {
            const cur = await get();
            const wk = thisWeek();
            if (wk == null) return { ok: false, why: '書咖還沒準備好' };
            // 這週收過（成功或失敗都算）就不自己再叫，失敗要她按「再收一次」
            if (!force && ((cur.week === wk && cur.list.length) || (cur.gen && cur.gen.week === wk))) return cur.list.length ? { ok: true, skipped: true } : { ok: false, why: (cur.gen && cur.gen.err) || '' };
            const K0 = _K(), cast = await _cast();
            if (!cast.length) return { ok: false, none: true, why: '書咖還沒有從故事來的客人' };
            if (!K0 || !K0.catalog) return { ok: false, why: '後廚還沒準備好' };
            const cat = K0.catalog();
            let oven = false;
            try { const kit = await _B().get('kitchen', null); oven = !!(kit && kit.equip && kit.equip.oven); } catch (e) {}
            const api = _g('OS_API');
            if (!api || !api.chat) return { ok: false, why: '沒有模型可以叫' };
            let list = [], err = '';
            try {
                const raw = await new Promise((resolve, reject) => api.chat(_prompt(cast, cat, oven), _config(), null, resolve, reject, { task: 'cafe', label: '書咖這週的願望', keepCodeFences: true }));
                const mm = String(raw || '').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '').match(/\{[\s\S]*\}/);
                const j = mm ? JSON.parse(mm[0]) : null;
                list = sanitize(j && j.wishes, cast, cat).filter(w => oven || !(cat.stations.find(s => s.k === w.st) || {}).oven);
                if (!list.length) err = '這次寫回來的願望都對不上後廚的料';
            } catch (e) { err = String((e && e.message) || e).slice(0, 80) || '沒有回應'; }
            await _mut(async (s) => {
                if (list.length) { s.week = wk; s.list = list; s.gen = { week: wk, at: Date.now() }; }
                else s.gen = { week: wk, at: Date.now(), err };
                return [true, true];
            });
            return list.length ? { ok: true, n: list.length } : { ok: false, why: err };
        })().finally(() => { _genBusy = null; });
        return _genBusy;
    }

    // 端給他：這一盤要真的符合（再量一次）；PT 進她的錢包、他之後比較常來；整週都完成再加 WEEK_BONUS
    function fulfill(id, f, tier, photo) {
        return _mut(async (s, B) => {
            const w = s.list.find(x => x.id === id);
            if (!w) return [{ ok: false, why: '找不到這個願望' }, false];
            if (w.done) return [{ ok: false, why: '這個願望已經完成了' }, false];
            if (s.week !== thisWeek()) return [{ ok: false, why: '這週的願望板已經換了' }, false];
            if (!check(w, f, tier).ok) return [{ ok: false, why: '這一盤還不是他要的' }, false];
            const pt = REWARD[w.tier] || 0;
            if (photo) await B.set('wimg_' + w.id, photo);
            w.done = { at: Date.now(), tier, dish: f.dish || '', photo: photo ? 'wimg_' + w.id : '' };
            const all = s.list.every(x => x.done);
            s.book = [{ id: w.id, who: w.who, line: w.line, thanks: w.thanks, tier, dish: w.done.dish, photo: w.done.photo, at: w.done.at, week: s.week }].concat(s.book).slice(0, BOOK_KEEP);
            if (all) s.weeks = (s.weeks || 0) + 1;
            try { const npcs = await B.getStrict('npc', {}); const n = npcs[w.key]; if (n) { n.incl = Math.round(Math.min(1, (n.incl || 0.5) + 0.05) * 1000) / 1000; await B.set('npc', npcs); } } catch (e) {}
            return [{ ok: true, w, pt, bonus: all ? WEEK_BONUS : 0 }, true];
        }).then(async r => {
            if (r && r.ok) {
                const PT = _g('OS_PT');
                try { if (PT && PT.addPT) await PT.addPT(r.pt + r.bonus, { reason: '書咖願望：' + r.w.who }); } catch (e) {}
                try { const B = _B(); if (B && B.refreshStats) B.refreshStats(); } catch (e) {}
            }
            return r;
        });
    }

    // ── 畫面 ──
    function _ensureStyle(doc) {
        if (!doc || doc.getElementById('os-cafe-wish-style')) return;
        const st = doc.createElement('style');
        st.id = 'os-cafe-wish-style';
        st.textContent =
            /* 願望板：軟木板上釘便條，完成的蓋一個圓戳 */
            '.ocw-board{border:1px solid #c9a477;border-radius:16px;padding:10px 10px 12px;margin-bottom:12px;background:#d8b98d radial-gradient(circle at 20% 30%,rgba(255,255,255,.12) 0 1px,transparent 2px) 0 0/9px 9px;box-shadow:inset 0 0 0 3px rgba(255,248,235,.35);}' +
            '.ocw-head{display:flex;align-items:baseline;gap:8px;padding:0 2px 8px;color:#4b3424;}.ocw-head b{font-size:14px;}.ocw-head small{font-size:11px;color:#5e4028;}' +
            '.ocw-prog{margin-left:auto;font-size:11px;font-weight:800;color:#4b3424;background:rgba(255,250,242,.8);border-radius:999px;padding:2px 9px;white-space:nowrap;}' +
            '.ocw-notes{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;}' +
            '.ocw-note{position:relative;display:flex;flex-direction:column;gap:6px;padding:14px 11px 10px;background:#fffaf0;border-radius:3px;box-shadow:0 2px 5px rgba(70,45,20,.28);color:#4b3424;}' +
            '.ocw-note:nth-child(3n+1){transform:rotate(-.8deg);}.ocw-note:nth-child(3n+2){transform:rotate(.7deg);background:#fff6e2;}.ocw-note:nth-child(3n){transform:rotate(-.3deg);background:#fdf8ee;}' +
            '.ocw-note::before{content:"";position:absolute;left:50%;top:-6px;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#e88,#a33);box-shadow:0 1px 2px rgba(0,0,0,.35);}' +
            '.ocw-who{font-size:12.5px;font-weight:800;}.ocw-who small{font-weight:400;font-size:10.5px;color:#7a5a3c;margin-left:4px;}' +
            '.ocw-line{margin:0;font-size:12px;line-height:1.6;color:#4b3424;}' +
            '.ocw-chips{display:flex;flex-wrap:wrap;gap:4px;}.ocw-chip{font-size:10.5px;font-style:normal;padding:1px 7px;border-radius:999px;border:1px solid #d8c3a1;background:#fff;color:#5e4028;white-space:nowrap;}' +
            '.ocw-chip.no{border-color:#d9a3a3;color:#9a3d3d;}.ocw-chip.ok{border-color:#9cc79a;background:#eef7ec;color:#3f7448;}.ocw-chip.miss{border-style:dashed;color:#7a5a3c;}' +
            '.ocw-foot{display:flex;align-items:center;gap:6px;margin-top:2px;}.ocw-pt{font-size:11px;font-weight:800;color:#8a5a12;}' +
            '.ocw-make{margin-left:auto;border:1px solid #6d4425;background:#7a4f2d;color:#fff8ed;border-radius:9px;padding:4px 11px;font-size:11.5px;font-weight:700;cursor:pointer;font-family:inherit;}' +
            '.ocw-note.done{opacity:.95;}.ocw-note.done .ocw-line{color:#6a5040;}' +
            '.ocw-note.done{padding-bottom:12px;}.ocw-note.done .ocw-done{padding-right:52px;min-height:46px;}' +
            '.ocw-stamp{position:absolute;right:8px;bottom:8px;width:46px;height:46px;border-radius:50%;border:2.5px solid #b8433a;color:#b8433a;display:grid;place-items:center;font-size:11px;font-weight:900;transform:rotate(-14deg);opacity:.85;line-height:1.1;text-align:center;}' +
            '.ocw-done{display:flex;gap:7px;align-items:center;font-size:11.5px;color:#4b3424;line-height:1.5;}.ocw-done img{width:42px;height:42px;object-fit:contain;flex:none;background:#fff;border:1px solid #e4d3b6;border-radius:8px;}' +
            '.ocw-empty{padding:10px 6px 4px;font-size:12px;line-height:1.7;color:#4b3424;}' +
            '.ocw-retry{margin-top:6px;border:1px solid #6d4425;background:#7a4f2d;color:#fff8ed;border-radius:9px;padding:5px 12px;font-size:12px;cursor:pointer;font-family:inherit;}' +
            /* 後廚上方：正在做誰的願望（每 0.45 秒照盤子重量一次） */
            '.ocw-bar[hidden]{display:none;}.ocw-bar{display:flex;align-items:center;gap:8px;padding:7px 12px;background:#fff6e2;border-bottom:1px solid #d8c3a1;flex:none;font-size:12px;color:#4b3424;}' +
            '.ocw-bar b{white-space:nowrap;}.ocw-bar .ocw-chips{flex:1;min-width:0;}.ocw-bar-x{flex:none;border:0;background:none;color:#7a5a3c;font-size:14px;cursor:pointer;padding:2px 4px;}' +
            /* 試吃結果卡：符合的願望 */
            '.ocw-res{margin-top:10px;padding:9px 10px;border-radius:12px;border:1px dashed #c9a477;background:#fff6e2;display:flex;flex-direction:column;gap:6px;font-size:12.5px;color:#4b3424;}' +
            '.ocw-res button{align-self:flex-start;border:1px solid #6d4425;background:#7a4f2d;color:#fff8ed;border-radius:10px;padding:6px 12px;font-weight:800;font-size:12.5px;cursor:pointer;font-family:inherit;}' +
            '.ocw-res .ocw-got{display:flex;align-items:center;gap:8px;}.ocw-res .ocw-got .ocw-stamp{position:static;flex:none;transform:rotate(-10deg);}' +
            '@keyframes ocwStamp{from{transform:rotate(-30deg) scale(2.2);opacity:0;}}.ocw-res .ocw-stamp{animation:ocwStamp .35s cubic-bezier(.3,1.5,.5,1);}';
        doc.head.appendChild(st);
    }
    function _chips(w, parts) {
        const list = parts || check(w, { st: '', names: [], top: [], all: [] }, null).parts.map(p => Object.assign({}, p, { ok: null }));
        return '<span class="ocw-chips">' + list.map(p => '<i class="ocw-chip' + (p.k === 'avoid' ? ' no' : '') + (p.ok === true ? ' ok' : p.ok === false ? ' miss' : '') + '">' +
            (p.ok === true ? '<i class="fa-solid fa-check"></i> ' : '') + esc(p.label) + '</i>').join('') + '</span>';
    }
    function _md(day) { const d = new Date((day * 86400000) + new Date().getTimezoneOffset() * 60000); return (d.getMonth() + 1) + '/' + d.getDate(); }
    // 研發頁上面那塊願望板；make(w)＝她按「做這個」（開後廚、釘這個願望）
    async function renderInto(el, o) {
        if (!el) return;
        o = o || {};
        const doc = el.ownerDocument || win.document;
        _ensureStyle(doc);
        let s = await get();
        const paint = (body) => {
            if (!el.isConnected) return;
            const wk = thisWeek();
            const head = '<div class="ocw-head"><b><i class="fa-solid fa-thumbtack"></i> 這週的願望</b><small>' + (wk != null ? _md(wk) + '～' + _md(wk + 6) : '') + '</small>' +
                (s.week === wk && s.list.length ? '<span class="ocw-prog">' + s.list.filter(w => w.done).length + ' / ' + s.list.length + (s.list.every(w => w.done) ? '・全部完成' : '・全做完再 +' + WEEK_BONUS + ' PT') + '</span>' : '') + '</div>';
            el.innerHTML = '<div class="ocw-board">' + head + body + '</div>';
        };
        const showList = () => {
            paint('<div class="ocw-notes">' + s.list.map(w => {
                const done = w.done;
                return '<div class="ocw-note' + (done ? ' done' : '') + '" data-id="' + esc(w.id) + '">' +
                    (done ? '<span class="ocw-stamp">完成</span>' : '') +
                    '<span class="ocw-who">' + esc(w.who) + '</span><p class="ocw-line">「' + esc(w.line) + '」</p>' + _chips(w) +
                    (done ? '<div class="ocw-done">' + (done.photo ? '<img alt="" data-wimg="' + esc(done.photo) + '" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==">' : '') + '<span>' + (w.thanks ? '「' + esc(w.thanks) + '」' : '端給他了。') + '</span></div>'
                        : '<div class="ocw-foot"><span class="ocw-pt">+' + (REWARD[w.tier] || 0) + ' PT</span><button class="ocw-make" data-make="' + esc(w.id) + '">做這個</button></div>') +
                    '</div>';
            }).join('') + '</div>');
            el.querySelectorAll('img[data-wimg]').forEach(async im => { try { const v = await _B().get(im.dataset.wimg, ''); if (v && im.isConnected) im.src = v; } catch (e) {} });
            el.querySelectorAll('[data-make]').forEach(b => b.addEventListener('click', () => { const w = s.list.find(x => x.id === b.dataset.make); if (w && o.make) o.make(w); }));
        };
        if (!stale(s) && s.list.length) return showList();
        paint('<div class="ocw-empty"><i class="fa-solid fa-spinner fa-spin"></i> 客人們正在寫這週的願望…</div>');
        const r = await generate(!!o.retry);
        s = await get();
        if (r && r.none) { paint('<div class="ocw-empty">書咖還沒有從故事來的客人。玩過故事以後，故事裡的人會來店裡，每週在這裡留下想吃的東西。</div>'); return; }
        if (s.week === thisWeek() && s.list.length) return showList();
        if (r && r.why) console.warn('[CafeWish] 這週的願望沒收到：', r.why);   // 原因（連線、格式）只留在主控台，畫面上不放技術字
        paint('<div class="ocw-empty">這週的願望還沒收到。<br><button class="ocw-retry"><i class="fa-solid fa-rotate"></i> 再收一次</button></div>');
        el.querySelector('.ocw-retry')?.addEventListener('click', () => renderInto(el, Object.assign({}, o, { retry: true })));
    }
    // 後廚上方那條：正在做哪一個願望，哪些條件已經對了
    function barHtml(w, f) {
        _ensureStyle(win.document);
        const parts = check(w, f, null).parts.filter(p => p.k !== 'tier');
        return '<b>' + esc(w.who) + '想要</b>' + _chips(w, parts.concat([{ k: 'tier', label: '至少' + TIER_NAME[w.tier], ok: null }])) + '<button class="ocw-bar-x" data-ocw="unpin" aria-label="先不做這個願望"><i class="fa-solid fa-xmark"></i></button>';
    }
    // 試吃結果卡：這一盤符合哪幾個還沒完成的願望，各一顆「端給他」
    async function resultInto(el, f, tier, photo) {
        if (!el) return;
        _ensureStyle(el.ownerDocument || win.document);
        const s = await get();
        if (stale(s)) return;
        const hits = s.list.filter(w => !w.done && check(w, f, tier).ok);
        const near = !hits.length ? s.list.filter(w => !w.done && w.st === f.st && check(w, f, null).parts.filter(p => p.k !== 'tier').every(p => p.ok)) : [];
        if (!hits.length && !near.length) { el.innerHTML = ''; return; }
        el.innerHTML = '<div class="ocw-res">' + (hits.length
            ? hits.map(w => '<div data-w="' + esc(w.id) + '"><div>這一盤就是 <b>' + esc(w.who) + '</b> 想吃的！</div><button data-give="' + esc(w.id) + '"><i class="fa-solid fa-hand-holding-heart"></i> 端給' + esc(w.who) + '（+' + (REWARD[w.tier] || 0) + ' PT）</button></div>').join('')
            : near.map(w => '<div>料都對了，' + esc(w.who) + '要「' + TIER_NAME[w.tier] + '」以上，再調一調。</div>').join('')) + '</div>';
        el.querySelectorAll('[data-give]').forEach(b => b.addEventListener('click', async () => {
            b.disabled = true;
            const r = await fulfill(b.dataset.give, f, tier, photo);
            const box = b.closest('[data-w]');
            if (!r || !r.ok) { b.insertAdjacentHTML('afterend', '<div>' + esc((r && r.why) || '沒端成') + '</div>'); return; }
            box.innerHTML = '<div class="ocw-got"><span class="ocw-stamp">完成</span><span><b>' + esc(r.w.who) + '</b>' + (r.w.thanks ? '：「' + esc(r.w.thanks) + '」' : '吃得很開心。') +
                '<br>+' + r.pt + ' PT' + (r.bonus ? '・這週的願望全部完成，再 +' + r.bonus + ' PT' : '') + '</span></div>';
        }));
    }

    const OS_CAFE_WISH = { get, generate, fulfill, check, renderInto, barHtml, resultInto, REWARD, WEEK_BONUS, TIER_NAME,
        _pure: { weekOf, sanitize, check, _prompt, PER_WEEK } };
    win.OS_CAFE_WISH = OS_CAFE_WISH;
    if (win !== window) { try { window.OS_CAFE_WISH = OS_CAFE_WISH; } catch (e) {} }
})();
