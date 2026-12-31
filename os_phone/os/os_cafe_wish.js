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
    // 八種菜的小插圖（64×54 的 SVG，照書咖小樣原樣搬進來；餅乾那張照同一種線條補的）：票根左邊、後廚上面那條共用
    function dishSketch(k){
     const ink='#734127',ink2='#99603e';
     const p=(d,f,s=ink,w=1.6)=>'<path d="'+d+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'"/>',e=(x,y,a,b,f,s="none")=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="'+f+'" stroke="'+s+'" stroke-width="1.5"/>',ln=(d,s=ink,w=1.6)=>p(d,'none',s,w);
     const art={
     burger:p('M8 34H56Q57 47 49 47H16Q7 47 8 34Z','#eba354')+p('M8 31Q1 27 9 24L54 23Q64 28 54 32L15 34Z','#92bc4c')+p('M9 29Q27 26 53 29Q62 32 55 37L47 39L36 38L19 40Q1 39 9 29Z','#884224')+ln('M12 35L21 36M40 34L49 34','#c77745',2.4)+p('M9 27L53 24L55 29L45 36L38 30L24 34Z','#ffc041')+p('M9 20H54Q59 22 54 26L30 28L20 25L11 27Z','#eb6642')+p('M6 20Q8 4 31 4Q54 4 58 19Q57 24 49 22L33 21L17 23Q5 24 6 20Z','#f1ab51')+p('M10 17Q14 5 35 6Q47 7 51 13Q33 9 10 17','#ffd783','none')+ln('M17 15l3 -2M27 10l2 1M36 15l3 -1M43 11l2 2M27 18l3 -1M48 17l2 1','#fff2c0',2.3),
     coffee:e(31,42,27,6,'#eadac7',ink)+e(31,41,23,4,'#fff8e7')+p('M48 20C66 14 64 36 46 35L46 30Q61 26 52 23L47 25Z','#fff5d8')+p('M8 16Q8 45 29 43Q49 45 51 16Z','#a6cbbb')+p('M11 20Q14 43 31 41L21 23Z','#dceadc','none')+e(29.5,16,21.5,9,'#fff5db',ink)+e(30,17,18,6.7,'#ae5f31')+p('M31 22Q12 16 24 13Q29 12 31 16Q36 10 41 14Q46 18 31 22','#fff1cd','none')+ln('M21 9Q25 6 21 3M35 8Q39 5 36 2','#aa8a75',2),
     bento:p('M4 15L54 9L60 39Q60 43 54 44L12 49Q7 50 6 44Z','#ab5436')+p('M4 14Q4 10 8 10L50 5Q55 4 56 9L60 35Q60 39 56 39L11 45Q6 45 6 41Z','#d48449')+p('M8 14L30 11L34 38L10 41Z','#fff3d5')+p('M34 10L52 8L54 21L36 23ZM36 26L55 24L56 35L38 37Z','#ffdfa0')+e(19,22,6,5,'#d55542',ink)+e(17,20,2,1,'#ffc8a0')+ln('M15 15l3 1M25 28l-2 2M15 34l3 1M27 16l-2 2M29 35l-3 1','#d7b887',2)+e(41,16,6,5,'#994927',ink)+e(48,15,5,5,'#d5893c',ink)+e(42,30,6,6,'#6c9c36',ink)+e(50,29,6,6,'#fff8d7',ink)+e(50,29,3,3,'#efa732'),
     cup:p('M33 16L40 2L45 3L39 17','#ba7153')+p('M15 14H49L45 46Q30 51 19 46Z','#fff4d4')+p('M18 21Q27 24 46 19L43 45Q30 48 21 45Z','#e2a463','none')+p('M13 14Q13 10 17 10H47Q52 10 51 16Q32 20 13 16Z','#9ccab6')+ln('M21 21L23 34','#fff3c6',2.5)+[[25,41],[32,43],[39,41],[30,35],[38,32],[25,28]].map(([x,y])=>e(x,y,3,3,'#573629')+e(x-1,y-1,1,1,'#bc815b')).join(''),
     cake:p('M4 26L48 13L58 40L6 47Z','#efb061')+p('M5 33L56 26L57 32L6 40Z','#fff5d6',ink2,1)+ln('M15 35l4 -1M30 33l4 -1M44 31l4 -1','#df4a42',4)+p('M4 25L42 10Q53 11 57 20L58 26Q54 31 49 26Q46 34 40 28L6 32Z','#ffead4')+ln('M7 26L56 20','#cc9b6c')+p('M22 21Q17 16 27 13Q32 4 41 14Q53 18 45 21Z','#fff9e4')+p('M32 9Q41 3 46 9Q49 16 37 21Q25 17 32 9Z','#e85344')+p('M36 10L30 5L37 6L40 2L41 6L48 6L42 11Z','#7ca244')+ln('M34 13v1M39 16v1M43 12v1','#ffe293'),
     pizza:p('M6 41L42 5Q55 9 59 23L7 45Z','#f6c151')+ln('M40 7Q50 10 56 22','#a45829',7)+ln('M40 7Q50 10 56 22','#ec9941',4)+e(36,20,5,5,'#d35235',ink)+e(23,33,4,4,'#d35235',ink)+ln('M29 27l4 1M44 23l-3 3','#709546',3),
     bread:p('M6 34Q8 9 38 9Q57 8 58 24Q55 42 17 44Q7 44 6 34Z','#e5a04e')+ln('M16 21l8 10M27 15l9 11M39 12l7 9','#ffe59a',5),
     iron:p('M3 30Q3 48 32 48Q61 48 61 30Z','#d59650')+p('M1 27h6v8h-5ZM57 27h6v8h-5Z','#36312e')+e(32,29,27,14,'#3a3532',ink)+p('M12 27Q12 17 22 18Q31 17 36 23Q40 32 29 35Q13 37 12 27Z','#9a4820')+ln('M17 21l12 13M24 19l10 12M32 20L18 34M26 18L13 30','#4c1d10',1.6)+p('M21 24h6v4h-6Z','#ffe079','#b27c33',1)+e(46,30,9,6,'#ffdf85','#cf8a2c')+ln('M42 29l2 1M47 32l2 -1M48 27l2 1','#c4472d',2),
     ramen:p('M6 24Q8 47 32 48Q56 47 58 24Z','#fff3dd')+ln('M9 33Q20 41 32 41Q45 41 55 33','#305780',2)+e(32,24,27,11,'#fff9e9',ink)+e(32,24,23,8.4,'#d98a3a','#a5531f')+ln('M14 25q5 -4 10 0t10 0t10 0t7 0M17 29q5 -3 10 0t10 0t9 -1','#ffe08c',2)+p('M36 21L38 6L50 8L47 23Z','#2c4338')+e(22,22,6.4,4.4,'#f7be86','#81361c')+ln('M19 22q3 -3 5 0q-1 3 -3 1','#b35b3e',1.3)+e(33,27,5,3.6,'#fff6de','#c98a3c')+e(33,27,2.6,2,'#ff9b1e'),
     cookie:p('M13 21L12 6Q17 5 25 12Q32 10 39 12Q47 5 52 6L51 21Q57 34 47 42Q32 50 17 42Q7 34 13 21Z','#e9a245')+e(24,25,2.6,3.2,'#52281e')+e(40,25,2.6,3.2,'#52281e')+e(17,32,3.6,2,'#ff9098')+e(47,32,3.6,2,'#ff9098')+ln('M32 29V32Q28 37 25 33M32 32Q36 37 39 33','#52281e',2)
     };
     return '<svg viewBox="0 0 64 54" width="60" height="50" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">'+e(32,46,26,4,'#87542124')+(art[k]||art.coffee)+'</svg>';
    }
    function _md(day) { const d = new Date((day * 86400000) + new Date().getTimezoneOffset() * 60000); return (d.getMonth() + 1) + '/' + d.getDate(); }
    // 一張點單：左邊畫哪一種菜、中間他的原話和條件、右邊撕線票根（多少 PT、做這份）；完成後左邊換成做給他的那盤照片、票根蓋「已送達」
    function _ticket(w, i) {
        const done = w.done, parts = check(w, { st: '', names: [], top: [], all: [] }, null).parts;
        const need = parts.filter(p => p.k !== 'st').map(p => '<span class="is-' + p.k + '">' + esc(p.k === 'has' ? p.label.slice(1) : p.label) + '</span>').join('');
        return '<article class="ocw-row' + (done ? ' done' : '') + '" data-id="' + esc(w.id) + '" data-kind="' + esc(w.st) + '">' +
            '<div class="ocw-art"' + (done && done.photo ? ' data-wimg="' + esc(done.photo) + '"' : '') + '>' + dishSketch(w.st) + '<span>' + esc(parts[0].label) + '</span></div>' +
            '<div class="ocw-copy"><div class="ocw-guest"><b class="ocw-who">' + esc(w.who) + '</b><small>No. ' + String(i + 1).padStart(2, '0') + '</small></div>' +
                '<p class="ocw-line">' + esc(w.line) + '</p>' +
                (done ? '<div class="ocw-reply">' + esc(w.thanks || '端給他了。') + '</div>' : '<div class="ocw-needs">' + need + '</div>') + '</div>' +
            '<div class="ocw-stub">' + (done ? '<em>已送達</em>' : '<b>+' + (REWARD[w.tier] || 0) + ' PT</b><button type="button" class="ocw-make" data-make="' + esc(w.id) + '" aria-label="做給' + esc(w.who) + '">做這份</button>') + '</div></article>';
    }
    // 研發頁「願望」那一頁；make(w)＝按了「做這份」（開後廚、釘這張點單）
    async function renderInto(el, o) {
        if (!el) return;
        o = o || {};
        let s = await get();
        const paint = (body) => {
            if (!el.isConnected) return;
            const wk = thisWeek();
            const n = s.list.length, d = s.list.filter(w => w.done).length;
            const head = '<div class="ocw-head"><b>本週點單</b><small>' + (wk != null ? _md(wk) + '～' + _md(wk + 6) : '') + '</small>' +
                (s.week === wk && n ? '<span class="ocw-prog"><b>' + d + ' / ' + n + '</b>' + (d === n ? '全數送達' : '全送達 +' + WEEK_BONUS + ' PT') + '</span>' : '') + '</div>';
            el.innerHTML = '<div class="ocw-board">' + head + body + '</div>';
        };
        const showList = () => {   // 還沒做的在前、送達的往後排；編號照原本的順序，不會因為做完就換號
            paint('<div class="ocw-stack">' + s.list.map((w, i) => ({ w, i })).sort((a, b) => !!a.w.done - !!b.w.done).map(x => _ticket(x.w, x.i)).join('') + '</div>');
            el.querySelectorAll('[data-wimg]').forEach(async box => {   // 做給他的那盤照片：讀到才換掉插圖，讀不到就留著插圖
                let v = ''; try { v = await _B().get(box.dataset.wimg, ''); } catch (e) {}
                const pic = box.querySelector('svg');
                if (!v || !pic || !box.isConnected) return;
                const im = el.ownerDocument.createElement('img'); im.alt = ''; im.src = v; pic.replaceWith(im);
            });
            el.querySelectorAll('[data-make]').forEach(b => b.addEventListener('click', () => { const w = s.list.find(x => x.id === b.dataset.make); if (w && o.make) o.make(w); }));
        };
        if (!stale(s) && s.list.length) return showList();
        paint('<div class="ocw-empty">' + (_g('AureliaSeek') ? _g('AureliaSeek').html('mid') : '') + '客人們正在寫這週的願望…</div>');
        const r = await generate(!!o.retry);
        s = await get();
        if (r && r.none) { paint('<div class="ocw-empty">書咖還沒有從故事來的客人。玩過故事以後，故事裡的人會來店裡，每週在這裡留下想吃的東西。</div>'); return; }
        if (s.week === thisWeek() && s.list.length) return showList();
        if (r && r.why) console.warn('[CafeWish] 這週的願望沒收到：', r.why);   // 原因（連線、格式）只留在主控台，畫面上不放技術字
        paint('<div class="ocw-empty">這週的願望還沒收到。<br><button class="ocw-retry"><i class="fa-solid fa-rotate"></i> 再收一次</button></div>');
        el.querySelector('.ocw-retry')?.addEventListener('click', () => renderInto(el, Object.assign({}, o, { retry: true })));
    }
    // 後廚上方那條：正在做誰的點單，放對的料當場打勾；人在別的檯子時多一顆「回○○檯」，右邊「先不做」＝拿掉這張
    function barHtml(w, f) {
        const parts = check(w, f, null).parts, st = parts[0];
        const row = (p) => p.k === 'tier' ? '<span class="is-tier"><i class="fa-solid fa-star"></i>' + esc(p.label) + '</span>'
            : '<span class="' + (p.ok ? 'is-ok' : p.k === 'avoid' ? 'is-bad' : 'is-need') + '"><i class="' + (p.ok ? 'fa-solid fa-check' : p.k === 'avoid' ? 'fa-solid fa-xmark' : 'ocw-box') + '"></i>' + esc(p.label) + '</span>';
        return '<div class="ocw-mini">' + dishSketch(w.st) + '<b>' + esc(w.who) + '<small>' + esc(st.label) + '・+' + (REWARD[w.tier] || 0) + ' PT</small></b></div>' +
            '<div class="ocw-list">' + (st.ok ? '' : '<button type="button" class="ocw-go" data-ocw="go"><i class="fa-solid fa-reply"></i>回' + esc(st.label) + '檯</button>') + parts.slice(1).map(row).join('') + '</div>' +
            '<button type="button" class="ocw-bar-x" data-ocw="unpin" aria-label="先不做這張點單"><i class="fa-solid fa-xmark"></i><span>先不做</span></button>';
    }
    // 試吃結果卡：這一盤符合哪幾個還沒完成的願望，各一顆「端給他」
    async function resultInto(el, f, tier, photo, onGive) {   // onGive(願望)＝送達了，後廚把上面釘的那條收掉
        if (!el) return;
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
            if (onGive) onGive(r.w);
            box.innerHTML = '<div class="ocw-got"><em class="ocw-stamp">已送達</em><span><b>' + esc(r.w.who) + '</b>' + (r.w.thanks ? '：「' + esc(r.w.thanks) + '」' : '吃得很開心。') +
                '<br>+' + r.pt + ' PT' + (r.bonus ? '・這週的願望全部完成，再 +' + r.bonus + ' PT' : '') + '</span></div>';
        }));
    }

    const OS_CAFE_WISH = { get, generate, fulfill, check, renderInto, barHtml, resultInto, sketch: dishSketch, REWARD, WEEK_BONUS, TIER_NAME,
        _pure: { weekOf, sanitize, check, _prompt, PER_WEEK } };
    win.OS_CAFE_WISH = OS_CAFE_WISH;
    if (win !== window) { try { window.OS_CAFE_WISH = OS_CAFE_WISH; } catch (e) {} }
})();
