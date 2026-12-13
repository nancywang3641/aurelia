// ----------------------------------------------------------------
// [檔案] os_cafe_staff.js
// 路徑：os_phone/os/os_cafe_staff.js
// 職責：☕🧑‍🍳 書咖店員——她從小機／跑團角色挑一位當店員、排一天幾點上班；
//   到點（奧瑞亞開著）店員上一班：腳本排好的客人＋Jev 出的插曲 → 店員叫一通模型決定怎麼接、寫值班日記 → 照表結算 → 來找她。
//   規則在外面：插曲別人出題、做法只能從表上挑、錢和人氣照表算（同後院：AI 自己出題會挑簡單的）。
//   資料全在 app_data book_cafe（staff／shifts），跟書咖同一包備份。
// ⚠️ 排在 os_cafe.js 後面載入；OS_XIAOJI、OS_XIAOJI_MEM、ClawdPortrait 比這支晚到，一律呼叫當下才找
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    // ── 插曲表：Jev 從這裡挑題目，店員只能從 opts 挑做法；pt＝這杯價格的幾倍，incl＝那位客人之後多常來（陣列＝擲骰：前面那個是好結果）──
    const INCIDENTS = {
        no_money: { label: '忘了帶錢', ask: '結帳時發現忘了帶錢', def: 'credit', opts: {
            treat:  { label: '請客', pt: -1, incl: 0.06 },
            credit: { label: '記帳', pt: 0, incl: 0 } } },
        custom: { label: '想點菜單上沒有的', ask: '想點一杯菜單上沒有的東西', def: 'decline', opts: {
            try:     { label: '試做一杯', pt: 0.5, incl: 0.04 },
            decline: { label: '婉拒', pt: 0, incl: -0.02 } } },
        spill: { label: '打翻了飲料', ask: '不小心打翻了飲料', def: 'wipe', opts: {
            remake: { label: '重做一杯', pt: -0.5, incl: 0.04 },
            wipe:   { label: '擦乾就好', pt: 0, incl: -0.03 } } },
        complain: { label: '嫌不好喝', ask: '覺得今天這杯不好喝', def: 'explain', opts: {
            refund:  { label: '退錢', pt: -1, incl: 0.02 },
            explain: { label: '講這杯的想法', pt: 0, incl: [0.03, -0.03] } } },
        chat: { label: '想找店員聊天', ask: '想找店員聊天', def: 'busy', opts: {
            chat: { label: '陪他聊', pt: 0.3, incl: 0.04 },
            busy: { label: '說在忙', pt: 0, incl: -0.02 } } },
        friend: { label: '帶了朋友來', ask: '帶了一個朋友一起來', def: 'normal', opts: {
            welcome: { label: '招待新朋友', pt: 0.5, incl: 0.05 },
            normal:  { label: '照常', pt: 1, incl: 0 } } },
        quiet: { label: '想安靜看書', ask: '只想安靜看書、不想被打擾', def: 'leave', opts: {
            leave: { label: '不打擾', pt: 0, incl: 0.03 },
            book:  { label: '推薦一本書', pt: 0, incl: [0.05, -0.03] } } },
    };
    const KINDS = Object.keys(INCIDENTS);
    const LOCAL_RATE = 0.12;   // 沒有 Jev 鑰匙：每位客人這個機率出一件插曲
    const MAX_INC = 3;         // 一班最多處理幾件插曲

    // ── 純邏輯（tmp/cafe_staff_test.cjs 直接測）──
    function normTimes(list) {
        const arr = Array.isArray(list) ? list : String(list || '').split(/[,，、;；\s]+/);
        const out = [];
        arr.forEach(x => {
            const m = String(x || '').trim().match(/^(\d{1,2}):(\d{2})$/);
            if (!m) return;
            const h = +m[1], mi = +m[2];
            if (h > 23 || mi > 59) return;
            const s = String(h).padStart(2, '0') + ':' + m[2];
            if (out.indexOf(s) < 0) out.push(s);
        });
        return out.sort().slice(0, 6);
    }
    // 最近一個已經過了的上班時間；比上一班晚才算到點（好幾天沒開也只回最近那一格＝只上一班）
    function dueSlot(times, lastAt, now) {
        const ts = normTimes(times).slice().reverse();
        if (!ts.length) return null;
        for (let d = 0; d <= 7; d++) {
            const base = new Date(now); base.setHours(0, 0, 0, 0); base.setDate(base.getDate() - d);
            for (const t of ts) {
                const [h, mi] = t.split(':').map(Number);
                const slot = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, mi).getTime();
                if (slot <= now) return slot > (lastAt || 0) ? slot : null;
            }
        }
        return null;
    }
    function _attr(s, name) {
        const m = String(s || '').match(new RegExp(name + '\\s*=\\s*["“”\'「]([^"“”\'」]*)["“”\'」]', 'i'));
        return m ? m[1].trim() : '';
    }
    function _tag(text, name) {
        const m = String(text || '').match(new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)</' + name + '>', 'i'));
        return m ? m[1].trim() : null;
    }
    // 店員的回覆 → { handles:{插曲序號:{do,say}}, recommend, diary, notify, plan }
    function parseReply(text, o) {
        o = o || {};
        const incs = o.incidents || [], menuNames = o.menuNames || [];
        const t = String(text || '').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');
        const handles = {};
        const re = /<handle\b([^>]*)>([\s\S]*?)<\/handle>/gi;
        let m;
        while ((m = re.exec(t))) {
            const who = _attr(m[1], 'who'), code = _attr(m[1], 'do');
            let idx = incs.findIndex((x, i) => !(i in handles) && x.who === who);
            if (idx < 0 && who) idx = incs.findIndex((x, i) => !(i in handles) && x.who && (who.indexOf(x.who) >= 0 || x.who.indexOf(who) >= 0));
            if (idx < 0) continue;
            const spec = INCIDENTS[incs[idx].kind];
            if (!spec) continue;
            handles[idx] = { do: spec.opts[code] ? code : spec.def, say: m[2].trim().slice(0, 60) };
        }
        let recommend = null;
        const rec = _tag(t, 'recommend');
        if (rec) {
            const raw = rec.replace(/[「」『』"“”]/g, '').trim();
            if (menuNames.indexOf(raw) >= 0) recommend = raw;
            else { const hits = menuNames.filter(n => n && raw.indexOf(n) >= 0); if (hits.length === 1) recommend = hits[0]; }
        }
        const anyTag = /<(handle|recommend|diary|notify|plan|boss|menu|report)\b/i.test(t);
        let diary = _tag(t, 'diary');
        if (diary == null) diary = anyTag ? '' : t.replace(/<[^>]+>/g, '').trim();
        const notify = (_tag(t, 'notify') || '').slice(0, 60);
        let plan = null;
        if (o.selfPlan) {
            const pm = t.match(/<plan\b([^>]*)>([\s\S]*?)<\/plan>/i);
            if (pm) { const times = normTimes(_attr(pm[1], 'times')); if (times.length) plan = { times, note: pm[2].trim().slice(0, 100) }; }
        }
        // 🧑‍💼 經理（12-03）：照顧店員只准 MGR_DO 三種、一人一種；菜單只准建議 drop／more，品名要對得上菜單
        const crewNames = o.crewNames || [];
        const boss = [], seenWho = new Set();
        const reB = /<boss\b([^>]*)>([\s\S]*?)<\/boss>/gi;
        while ((m = reB.exec(t)) && boss.length < MGR_MAX) {
            let who = _attr(m[1], 'who'); const code = _attr(m[1], 'do');
            if (crewNames.indexOf(who) < 0) { const hit = crewNames.filter(n => n && (who.indexOf(n) >= 0 || n.indexOf(who) >= 0) && who); who = hit.length === 1 ? hit[0] : ''; }
            if (!who || !MGR_DO[code] || seenWho.has(who)) continue;
            seenWho.add(who);
            boss.push({ who, do: code, why: m[2].trim().slice(0, 60) });
        }
        const menuAdv = [], seenItem = new Set();
        const reM = /<menu\b([^>]*)>([\s\S]*?)<\/menu>/gi;
        while ((m = reM.exec(t)) && menuAdv.length < MGR_MAX) {
            const raw = _attr(m[1], 'item').replace(/[「」『』]/g, ''), code = _attr(m[1], 'do');
            let item = menuNames.indexOf(raw) >= 0 ? raw : '';
            if (!item && raw) { const hit = menuNames.filter(n => n && raw.indexOf(n) >= 0); if (hit.length === 1) item = hit[0]; }
            if (!item || !MENU_DO[code] || seenItem.has(item)) continue;
            seenItem.add(item);
            menuAdv.push({ item, do: code, why: m[2].trim().slice(0, 60) });
        }
        const report = (_tag(t, 'report') || '').slice(0, 90);
        return { handles, recommend, diary: diary.slice(0, 200), notify, plan, boss, menuAdv, report };
    }
    const MGR_DO = { praise: '誇獎', treat: '請他吃', rest: '放他一天假' };
    const MENU_DO = { drop: '下架', more: '多備一批' };
    const MGR_MAX = 2;      // 一班最多照顧兩位店員、提兩個菜單建議
    const ADVICE_KEEP = 6;  // 等老闆決定的菜單建議最多留幾張（同一道菜同一種建議只留最新的）
    const ADV_BATCH = 4;    // 「多備一批」那顆一次備幾份（菜單頁自己挑最多 8）
    // 等老闆決定的菜單建議：新的排前面，同一道菜同一種建議只留最新那張，最多 ADVICE_KEEP 張
    function mergeAdvice(old, fresh) {
        const out = [];
        (fresh || []).concat(Array.isArray(old) ? old : []).forEach(a => {
            if (a && a.menuId && !out.some(x => x.menuId === a.menuId && x.do === a.do)) out.push(a);
        });
        return out.slice(0, ADVICE_KEEP);
    }
    // 照表算：每件插曲一列 { key, who, kind, do, label, say, pt, incl }，pt 加總
    function applyHandles(incs, handles, rand) {
        rand = rand || Math.random;
        let pt = 0;
        const rows = (incs || []).map((inc, i) => {
            const spec = INCIDENTS[inc.kind];
            const h = handles && handles[i];
            const code = (h && spec.opts[h.do]) ? h.do : spec.def;
            const opt = spec.opts[code];
            const p = Math.round(opt.pt * (inc.price || 0));
            const incl = Array.isArray(opt.incl) ? (rand() < 0.5 ? opt.incl[0] : opt.incl[1]) : opt.incl;
            pt += p;
            return { key: inc.key, who: inc.who, kind: inc.kind, do: code, label: opt.label, say: (h && h.say) || '', pt: p, incl };
        });
        return { pt, rows };
    }
    // Jev 的一題答案 → 照機率抽一件（大多是沒事）
    function pickIncident(a, rand) {
        rand = rand || Math.random;
        if (!a) return { kind: 'none', p: 0 };
        let kind = a.choice, p = 1;
        if (a.probabilities && typeof a.probabilities === 'object') {
            const r = rand(); let acc = 0; kind = null;
            for (const k of Object.keys(a.probabilities)) { acc += Number(a.probabilities[k]) || 0; if (r < acc) { kind = k; break; } }
            if (!kind) kind = a.choice;
            p = Number(a.probabilities[kind]) || 0;
        }
        return INCIDENTS[kind] ? { kind, p } : { kind: 'none', p: kind === 'none' ? p : 0 };
    }
    function rankIncidents(cands, cap) {
        return (cands || []).filter(c => c && INCIDENTS[c.kind]).sort((a, b) => b.p - a.p).slice(0, cap || MAX_INC);
    }
    function localIncidents(visits, rand) {
        rand = rand || Math.random;
        return (visits || []).map(() => {
            if (rand() >= LOCAL_RATE) return { kind: 'none', p: 0 };
            return { kind: KINDS[Math.min(KINDS.length - 1, Math.floor(rand() * KINDS.length))], p: LOCAL_RATE };
        });
    }
    function jevQuestions(visits) {
        const criteria = { none: '什麼事都沒發生' };
        KINDS.forEach(k => { criteria[k] = INCIDENTS[k].ask; });
        const qs = {};
        (visits || []).forEach((v, i) => {
            qs['v' + i] = { type: 'choice', criteria,
                instructions: '客人「' + v.name + '」今天在書咖' + (v.item ? '點了「' + v.item + '」' : '沒點東西') + '。' + (v.line || '') +
                    ' 照這位客人的個性，今天在店裡會發生下面哪件事？大多數客人什麼事都沒有。' };
        });
        return qs;
    }

    // ── 資料 ──
    const DEF = { pick: null, on: false, times: ['12:00', '20:00'], selfPlan: false, by: 'rae', note: '', noteAt: 0, lastAt: 0, running: 0, unread: false, advice: [] };
    const RUN_STALE = 5 * 60000;   // 「正在上班」超過這麼久當作沒在跑（分頁中途被關掉）
    const BATCH_MAX = 30, JEV_MAX = 10, KEEP_SHIFTS = 40;
    function _g(n) { return win[n] || window[n]; }
    function _B() { const c = _g('OS_CAFE'); return (c && c._b) || null; }
    function _ls() { return win.localStorage || window.localStorage; }
    function _mkId() { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    async function get() {
        const B = _B();
        let v = null;
        try { if (B) v = await B.get('staff', null); } catch (e) {}
        const o = Object.assign({}, DEF, (v && typeof v === 'object') ? v : {});
        o.times = normTimes(o.times);
        return o;
    }
    async function save(patch) {
        const B = _B(); if (!B) return null;
        const v = await B.getStrict('staff', null);   // 讀不到就丟錯：別拿預設值把她的店員設定整份蓋掉
        const next = Object.assign({}, DEF, (v && typeof v === 'object') ? v : {}, patch || {});
        next.times = normTimes(next.times);
        await B.set('staff', next);
        return next;
    }
    // 挑人、休息後再叫他上班：以前沒人處理過的客人標成「之前的」，不算進他的下一班
    //   （不然一週前的客人會被當成這一班，請客真的從錢包扣、經歷簿記下沒發生過的事）
    async function _markPre() {
        const B = _B(); if (!B) return;
        const cur = await B.getStrict('visits', []);
        let n = 0;
        cur.forEach(l => { if (l && !l.sh) { l.sh = 'pre'; n++; } });
        if (n) await B.set('visits', cur);
    }
    async function pickStaff(x) { await _markPre(); return save({ pick: x, on: true, lastAt: Date.now(), running: 0 }); }
    async function setOn(on) {
        if (!on) return save({ on: false });
        await _markPre();
        return save({ on: true, lastAt: Date.now() });
    }
    // 改上班時間：加一個今天已經過了的時間，不會馬上自動上一班（花錢）
    async function setTimes(times) { const cur = await get(); return save({ times: normTimes(times), by: 'rae', lastAt: Math.max(cur.lastAt || 0, Date.now()) }); }

    // ── 名單：小機（宿舍名冊上 provider=xiaoji）＋宿舍住戶（claude／codex／deepseek，含 API 住戶；12-02 加）＋跑團角色（大廳客人池，各故事最新一輪；同名只留一個）──
    //   宿舍住戶上班走房間的 ClaudeTerminal.sendAs（經過橋、用他自己的腦袋和記憶；要她電腦上的橋開著）
    const DORM_BODY = { claude: 'crab', codex: 'lorde', deepseek: 'whale' };
    async function candidates() {
        const out = { xiaoji: [], dorm: [], guest: [] };
        let cfg = null;
        try { cfg = JSON.parse(_ls().getItem('os_claude_room_config') || 'null'); } catch (e) {}
        const X = _g('OS_XIAOJI');
        for (const r of ((cfg && Array.isArray(cfg.residents)) ? cfg.residents : [])) {
            if (r && DORM_BODY[r.provider] && r.id) { out.dorm.push({ type: 'dorm', id: r.id, name: r.name || '住戶', body: DORM_BODY[r.provider] }); continue; }
            if (!r || r.provider !== 'xiaoji') continue;
            let body = 'hamster';
            try { if (X && X.get) body = X.bodyOf(await X.get(r.id)); } catch (e) {}
            out.xiaoji.push({ type: 'xiaoji', id: r.id, name: r.name || '小機', body });
        }
        try {
            const LN = _g('LobbyNpcs');
            const pool = (LN && LN.rollGuestPool) ? await LN.rollGuestPool() : [];
            const seen = new Set();
            (pool || []).forEach(g => {
                if (!g || !g.rawName) return;
                const key = 'jr_' + g.rawName;
                if (seen.has(key)) return;
                seen.add(key);
                out.guest.push({ type: 'guest', key, name: g.name || g.rawName, rawName: g.rawName, chatId: g.chatId || '', story: g.storyTitle || '' });
            });
        } catch (e) {}
        return out;
    }

    // 臉：小機＝宿舍那套像素臉（房間沒載入就沒有）；跑團角色＝頭像快取裡他的大頭
    const _faceMemo = new Map();
    async function faceOf(pick) {
        if (!pick) return '';
        const k = pick.type + ':' + (pick.id || pick.key);
        if (_faceMemo.has(k)) return _faceMemo.get(k);
        let url = '';
        try {
            if (pick.type === 'xiaoji' || pick.type === 'dorm') {
                const CP = _g('ClawdPortrait');
                if (CP && CP.faceOf) url = await CP.faceOf(pick.body || 'hamster');
            } else {
                const LN = _g('LobbyNpcs');   // 跟大廳客人同一套認名字（名_姓、各種拼法）
                const r = (LN && LN.guestLook) ? await LN.guestLook({ chatId: pick.chatId, rawName: pick.rawName || pick.name, name: pick.name }) : null;
                url = (r && r.head) || '';
            }
        } catch (e) {}
        if (url) _faceMemo.set(k, url);
        return url;
    }
    // 站進場景的小機描一圈深色外框，粗細＝宿舍畫像一格像素（8px）。
    //   倉鼠的身體色跟書咖木地板同一色系，沒框會融進地板（10-09 三種小樣裡挑這個：tmp/staff_outline_LAB.html）。
    //   宿舍房間裡的樣子不動（房間的底不撞色），只有站進大廳場景的這張加。腳下的淡影子不算身體、不描。
    const OUTLINE_PX = 8, OUTLINE_COLOR = '#2b211c';
    function _outlined(src) {
        const D = win.document || document;
        const w = src.width, h = src.height, pad = OUTLINE_PX + 2;
        const px = src.getContext('2d').getImageData(0, 0, w, h).data;
        const mask = D.createElement('canvas'); mask.width = w; mask.height = h;
        const mc = mask.getContext('2d'), md = mc.createImageData(w, h);
        for (let i = 3; i < px.length; i += 4) if (px[i] > 60) md.data[i] = 255;
        mc.putImageData(md, 0, 0);
        mc.globalCompositeOperation = 'source-in'; mc.fillStyle = OUTLINE_COLOR; mc.fillRect(0, 0, w, h);
        const out = D.createElement('canvas'); out.width = w + pad * 2; out.height = h + pad * 2;
        const o = out.getContext('2d'); o.imageSmoothingEnabled = false;
        [[OUTLINE_PX, 0], [-OUTLINE_PX, 0], [0, OUTLINE_PX], [0, -OUTLINE_PX]].forEach(([dx, dy]) => o.drawImage(mask, pad + dx, pad + dy));
        o.drawImage(src, pad, pad);
        return out;
    }
    // 站在書咖櫃台的樣子：小機穿上它在宿舍換的衣服（衣櫃那套），拿不到就用沒打扮的（一樣描框）
    async function lookOf(pick) {
        if (!pick || (pick.type !== 'xiaoji' && pick.type !== 'dorm')) return faceOf(pick);
        const CP = _g('ClawdPortrait'), RW = _g('RoomWear'), X = _g('OS_XIAOJI');
        if (!CP || !CP.renderStill || !CP.crop) return '';
        const stand = async (wear) => {
            const cv = (win.document || document).createElement('canvas');
            await CP.renderStill(cv, wear, 'idle', 1, pick.body || 'hamster');
            return CP.crop(_outlined(cv)) || '';
        };
        try {
            const rec = (pick.type === 'xiaoji' && X && X.get) ? await X.get(pick.id) : null;
            const wear = (RW && RW.client && rec && rec.wear) ? RW.client(rec.wear) : null;
            return await stand(wear);
        } catch (e) {
            try { return await stand(null); } catch (e2) { return faceOf(pick); }
        }
    }

    // 上班當下找人：還在不在、用什麼身分說話、走哪個接口
    async function _resolve(pick) {
        if (!pick) return null;
        if (pick.type === 'xiaoji') {
            const X = _g('OS_XIAOJI'), MEM = _g('OS_XIAOJI_MEM');
            if (!X || !X.get || !X.connConfig) return null;
            const list = (await candidates()).xiaoji;
            const me = list.find(x => x.id === pick.id);
            if (!me) return null;
            const rec = await X.get(pick.id);
            const bodyName = ((X.BODIES || []).find(b => b.id === X.bodyOf(rec)) || {}).name || '';
            let lines = '';
            try { if (MEM && MEM.personaLines) lines = await MEM.personaLines(pick.id); } catch (e) {}
            const user = X.USER || '使用者';
            const sys = '你是' + me.name + '，' + (bodyName ? '一隻' + bodyName + '樣子的' : '') + '小 AI，住在奧瑞亞的宿舍。' +
                (rec.about ? '\n' + user + '對你的描述：' + String(rec.about).slice(0, 300) : '') + (lines ? '\n' + lines : '') +
                '\n今天你在視差書咖當店員。書咖是' + user + '開的店，她現在不在店裡，回來會看你留的值班日記。';
            return { name: me.name, owner: user, sys, conn: X.connConfig(rec), rid: pick.id };
        }
        if (pick.type === 'dorm') {
            const me = (await candidates()).dorm.find(x => x.id === pick.id);
            if (!me) return null;
            const X = _g('OS_XIAOJI'), user = (X && X.USER) || '她';
            const tl = await _dormTimeline(me.id);
            const sys = '你是' + me.name + '，住在奧瑞亞宿舍。今天你在視差書咖當店員。書咖是' + user + '開的店，' + user + '現在不在店裡，回來會看你留的值班日記。' +
                (tl ? '\n\n你最近的時間線（你醒來時看到的同一段，前幾班書咖也在裡面）：\n' + tl : '');
            return { name: me.name, owner: user, sys, conn: null, rid: null, dorm: me.id };
        }
        const B = _B();
        const roster = B ? await B.roster() : [];
        const r = (roster || []).find(x => x.stableKey === pick.key);
        if (!r) return null;
        const sys = '你是' + r.name + '。以下是你的人設：\n' + String(r.persona || '').slice(0, 800) +
            '\n今天你在視差書咖幫忙顧店。書咖的店主現在不在店裡，回來會看你留的值班日記。';
        return { name: r.name, owner: '店主', sys, conn: null, rid: null, selfKeys: roster.filter(x => x.stableKey === pick.key).map(x => x.key) };
    }

    // ── Jev 出題：一位客人一題，一通（最多 10 位）；沒鑰匙或失敗＝本地擲骰 ──
    const _mockOn = () => { const K = _g('OS_MOCK'); return !!(K && K.on && K.on()); };   // 假回覆測試開著：不打外部接口、不交給宿舍住戶
    async function _jevAsk(body) {
        if (_mockOn()) return null;   // 走本地擲骰
        const J = _g('OS_JEV_CONN');
        const c = J && J.get ? J.get() : {};
        let last = '';
        for (let i = 0; i < 2; i++) {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 20000);
            try {
                const res = await fetch(c.url, { method: 'POST', headers: { 'Authorization': 'Bearer ' + c.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal });
                const d = await res.json().catch(() => null);
                try { const U = _g('OS_JEV_USAGE'); if (U) U.add('cafe', d, !!(res.ok && d && d.answers)); } catch (e) {}
                if (res.ok && d && d.answers) return d;
                last = (d && d.error && d.error.message) || ('HTTP ' + res.status);
                if (res.status !== 503 && res.status !== 429 && res.status < 500) break;
            } catch (e) { last = (e && e.name === 'AbortError') ? '逾時' : String((e && e.message) || e); }
            finally { clearTimeout(timer); }
            await new Promise(r => setTimeout(r, 2500));
        }
        throw new Error(last || '沒有回應');
    }
    async function _incidents(visits, roster) {
        const idx = visits.map((v, i) => i);
        for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
        const pickIdx = idx.slice(0, JEV_MAX).sort((a, b) => a - b);
        const sample = pickIdx.map(i => visits[i]);
        const J = _g('OS_JEV_CONN');
        if (J && J.ready && J.ready()) {
            try {
                const brief = {};
                sample.forEach(v => { const r = (roster || []).find(x => x.key === v.key); if (r && r.persona) brief[v.name] = String(r.persona).slice(0, 160); });
                const d = await _jevAsk({ model: J.get().model, state: { '地點': '視差書咖', '客人的個性': brief }, questions: jevQuestions(sample) });
                return sample.map((v, j) => Object.assign({ i: pickIdx[j] }, pickIncident(d.answers['v' + j])));
            } catch (e) { console.warn('[CafeStaff] Jev 出題失敗，改本地擲骰', e); }
        }
        return localIncidents(sample).map((x, j) => Object.assign({ i: pickIdx[j] }, x));
    }

    // ── 店員那一通的話 ──
    //   crew＝OS_CAFE_HIRE.crewBrief()（雇來的店員）；有店員或有菜單＝他兼經理，多交 boss／menu／report
    function _prompt(who, st, menu, visits, incs, rec, crew) {
        crew = crew || [];
        const L = [];
        const d = new Date(st.lastAt || Date.now());
        L.push('【這一班】從 ' + (st.lastAt ? (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '開店') + ' 到現在');
        const ordered = {};
        visits.forEach(v => { if (v.item) ordered[v.item] = (ordered[v.item] || 0) + 1; });
        const age = m => m.ts ? Math.max(0, Math.floor((Date.now() - m.ts) / 86400000)) : null;
        L.push('【菜單】' + (menu.length ? menu.map(m => m.name + '（' + m.price + ' PT，上架' + (age(m) != null ? ' ' + age(m) + ' 天' : '') + '，一共賣出 ' + (m.sold || 0) + ' 份，這班被點 ' + (ordered[m.name] || 0) + ' 次）').join('、') : '還沒有上架的飲品'));
        L.push('【目前推薦】' + (rec && rec.name ? rec.name : '還沒有'));
        L.push('', '【這段時間的客人】（時間・名字・點了什麼・當時的樣子）');
        const B = _B(), today = B ? B.dayNum(Date.now()) : null;
        const md = day => { const t = new Date(day * 86400000); return (t.getMonth() + 1) + '/' + t.getDate() + ' '; };
        visits.forEach(v => L.push('- ' + (v.day != null && v.day !== today ? md(v.day) : '') + (B ? B.hm(v.t) : '') + ' ' + v.name + (v.item ? ' 點了' + v.item : '') + '：' + v.line));
        if (incs.length) {
            L.push('', '【插曲】每件挑一種做法，寫做法代碼');
            incs.forEach((x, i) => {
                const sp = INCIDENTS[x.kind];
                L.push((i + 1) + '. ' + x.who + '：' + sp.ask + '。做法：' + Object.keys(sp.opts).map(k => k + '＝' + sp.opts[k].label).join('；'));
            });
        }
        if (crew.length) {
            L.push('', '【雇來的店員】你同時是這間店的經理，' + who.owner + '是你的老闆。這間店一班只雇一個人（早班一位、晚班一位，沒有多加人這個選項），不要建議加人手；' +
                '忙不過來、補貨太慢就建議送他去上課（出餐課＝補貨出餐更快、備料課＝看帳備料更準、待客課＝服務分更高），菜賣完客人撲空先看是不是備料太少。數字 0～100：');
            crew.forEach(c => L.push('- ' + c.name + '（' + c.label + '，' + c.pers + '，薪水' + c.tier + '）體力 ' + c.sta + '、心情 ' + c.mood + '、對老闆的好感 ' + c.fav +
                (c.starts ? '；明天才開始上班' : '') + (c.off ? '；' + c.off + '放假' : '') + (c.unpaid ? '；欠薪 ' + c.unpaid + ' 天' : '') + (c.quitWarn ? '；說過不想做了' : '') +
                (c.mems.length ? '；記得：' + c.mems.join('、') : '') + (c.doneToday.length ? '；今天已經被' + c.doneToday.join('、') + '過' : '')));
        }
        if (st.selfPlan) {
            L.push('', '【你的上班時間】現在排的是 ' + (st.times.length ? st.times.join('、') : '還沒排') + '。' + (st.note ? '上一班留給自己的交接條：' + st.note : '') + '你可以重新排，一天最多六個時間。');
        }
        L.push('', '【要交的東西】只交下面這些標籤，標籤外面不要寫字：');
        if (incs.length) L.push('<handle who="客人名字" do="做法代碼">你對他說的話或做的事，一句</handle>　每件插曲一個');
        L.push('<recommend>菜單上一個品名</recommend>　接下來想推薦給客人的那杯；不想換就寫「不換」');
        L.push('<diary>值班日記</diary>　用你自己的口吻寫這一班發生的事，150 字以內');
        L.push('<notify>傳給' + who.owner + '的一句話</notify>　40 字以內');
        if (crew.length) L.push('<boss who="店員名字" do="praise">為什麼，一句</boss>　照顧店員，0～' + MGR_MAX + ' 個、一人一個；do 只能是 praise＝誇獎、treat＝請他吃（店裡出 15 元）、rest＝放他一天假。今天已經被按過的那種不要再按。加薪、扣薪、責備、送去上課、開除是老闆的事，覺得該做就寫進 report');
        if (menu.length) L.push('<menu do="drop" item="菜單上的品名">為什麼，一句</menu>　給老闆的菜單建議，0～' + MGR_MAX + ' 個；do 只能是 drop＝建議下架、more＝建議多備一批。沒有就不寫');
        if (crew.length || menu.length) L.push('<report>給' + who.owner + '的店況報告</report>　60 字以內：店員怎麼樣、菜單怎麼樣、有什麼要老闆決定');
        if (st.selfPlan) L.push('<plan times="HH:MM,HH:MM">留給下一班自己的交接條</plan>　times 是你想上班的時間，交接條 100 字以內');
        return [{ role: 'system', content: who.sys }, { role: 'user', content: L.join('\n') }];
    }
    const _cfg = { CALL_TIMEOUT: 180000, DORM_TIMEOUT: 480000 };   // 模型三分鐘不回＝這班沒上成（不然整個分頁永遠卡在「上班中」）；宿舍住戶經過橋比較慢，給八分鐘
    function _call(who, msgs) {
        if (who.dorm && !_mockOn()) {   // 假回覆開著改走下面 OS_API.chat，由自動骰回值班格式
            const CT = _g('ClaudeTerminal');
            if (!CT || !CT.sendAs) return Promise.reject(new Error('宿舍還沒載入'));
            const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
            return new Promise((resolve, reject) => {
                const timer = setTimeout(() => { try { if (ctrl) ctrl.abort(); } catch (e) {} reject(new Error('逾時')); }, _cfg.DORM_TIMEOUT);
                CT.sendAs(who.dorm, msgs, { signal: ctrl ? ctrl.signal : undefined })
                    .then(r => { clearTimeout(timer); resolve((r && r.reply) || ''); },
                        e => { clearTimeout(timer); reject(/NOT_RESIDENT/.test(String(e && e.message)) ? new Error('宿舍那邊是舊版，叫不到' + who.name + '（換新版的宿舍就好）') : e); });
            });
        }
        const A = _g('OS_API');
        if (!A || !A.chat) return Promise.reject(new Error('沒有模型可以叫'));
        let config, options;
        if (who.conn) { config = Object.assign({}, who.conn.config); options = Object.assign({}, who.conn.options); }
        else {
            const S = _g('OS_SETTINGS') || {};
            const sec = S.getSecondaryConfig ? S.getSecondaryConfig() : null;
            const base = (sec && (sec.key || (sec.useSystemApi && sec.stProfileId))) ? sec : (S.getConfig ? S.getConfig() : {});
            config = Object.assign({}, base, { customCot: '', customCotMap: {}, usePresetPrompts: false });   // 每班不多送她整份預設（同小機那條）
            options = { task: 'cafe' };
        }
        config.route = 'cafe_staff';
        const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        return new Promise((resolve, reject) => {
            let over = false;
            const timer = setTimeout(() => { over = true; try { if (ctrl) ctrl.abort(); } catch (e) {} reject(new Error('逾時')); }, _cfg.CALL_TIMEOUT);
            A.chat(msgs, config, null,
                t => { if (over) return; clearTimeout(timer); resolve(t); },
                e => { if (over) return; clearTimeout(timer); reject(e); },
                Object.assign(options, { label: '書咖值班', keepCodeFences: true, signal: ctrl ? ctrl.signal : undefined }));
        });
    }

    // ── 上一班 ──
    let _busy = null;
    const _listeners = new Set();
    function _emit() { _listeners.forEach(f => { try { f(); } catch (e) {} }); try { const B = _B(); if (B) B.refresh(); } catch (e) {} }
    function runShift(o) {
        if (_busy) return _busy;
        const job = () => _shift(o || {});
        const L = (win.navigator && win.navigator.locks) || (typeof navigator !== 'undefined' && navigator.locks) || null;
        _busy = (L && L.request ? L.request('aurelia_cafe_shift', { ifAvailable: true }, lock => lock ? job() : { skipped: 'locked' }) : job())
            .finally(() => { _busy = null; });
        return _busy;
    }
    async function _shift(o) {
        const B = _B();
        if (!B) return { skipped: 'nocafe' };
        let st = await get();
        if (!st.pick) return { skipped: 'nopick' };
        if (!o.force && (!st.on || !dueSlot(st.times, st.lastAt, Date.now()))) return { skipped: 'notdue' };
        if (st.running && Date.now() - st.running < RUN_STALE) return { skipped: 'running' };
        const who0 = await _resolve(st.pick);
        if (!who0 && !o.force) { await save({ lastAt: Date.now() }); _emit(); return { skipped: 'missing' }; }   // 頁面上會寫「找不到他」，排程不另外吵她
        st = await save({ running: Date.now() });
        _emit();
        const rec = { id: _mkId(), at: Date.now(), from: st.lastAt || 0, staff: { type: st.pick.type, id: st.pick.id || st.pick.key, name: st.pick.name },
            visits: 0, cups: 0, earned: 0, pt: 0, quiet: false, error: '', incidents: [], recommend: null, diary: '', notify: '', plan: null, boss: [], menuAdv: [], report: '' };
        let who = null, done = [], committed = false;
        try {
            who = who0;
            if (!who) throw new Error('找不到' + st.pick.name);
            try { await B.settle(); } catch (e) {}
            const roster = await B.roster();
            const logs = await B.get('visits', []);
            const mine = new Set(who.selfKeys || []);
            const fresh = (logs || []).filter(l => l && !l.sh && !l.ev && l.key);
            done = fresh.map(l => l.id);   // 店員自己來喝的那筆也算處理過
            const visits = fresh.filter(l => !mine.has(l.key)).slice(0, BATCH_MAX).reverse();   // 舊到新
            rec.visits = visits.length; rec.cups = visits.filter(v => v.price).length; rec.earned = visits.reduce((s, v) => s + (v.price || 0), 0);
            if (!visits.length) rec.quiet = true;
            else {
                const menu = await B.menu();
                const shop = await B.shop();
                const top = rankIncidents(await _incidents(visits, roster));
                const incs = top.sort((a, b) => a.i - b.i).map(c => ({ key: visits[c.i].key, who: visits[c.i].name, kind: c.kind, price: visits[c.i].price || 0 }));
                const H = _g('OS_CAFE_HIRE');
                let crew = [];
                try { if (H && H.crewBrief) crew = await H.crewBrief(); } catch (e) {}
                const reply = await _call(who, _prompt(who, st, menu, visits, incs, shop.recommend, crew));
                const parsed = parseReply(reply, { incidents: incs, menuNames: menu.map(m => m.name), selfPlan: st.selfPlan, crewNames: crew.map(c => c.name) });
                const applied = applyHandles(incs, parsed.handles);
                Object.assign(rec, { incidents: applied.rows, pt: applied.pt, diary: parsed.diary, notify: parsed.notify, recommend: parsed.recommend, plan: parsed.plan, report: parsed.report });
                rec.menuAdv = parsed.menuAdv.map(a => { const mm = menu.find(x => x.name === a.item); return Object.assign({ id: _mkId(), menuId: mm.id, by: who.name, at: Date.now() }, a); });
                // 🧑‍💼 經理照顧店員：走員工頁同一顆按鈕（一天一次、請吃從書咖帳戶扣），按不成的照實記下為什麼
                rec.boss = [];
                for (const x of parsed.boss) {
                    const c = crew.find(k => k.name === x.who);
                    let r = { ok: false, why: '找不到這位店員' };
                    try { if (c && H && H.bossAct) r = await H.bossAct(c.slot, x.do, who.name); } catch (e) { r = { ok: false, why: String((e && e.message) || e).slice(0, 40) }; }
                    rec.boss.push({ who: x.who, do: x.do, label: MGR_DO[x.do], why: x.why, ok: !!(r && r.ok), note: r && r.ok ? r.line : ((r && r.why) || '') });
                }
                // 照表結算：常來的機率、推薦那杯、錢（從這裡開始寫了＝這批算處理過，後面出錯也不重套）
                const npcs = await B.getStrict('npc', {});
                committed = true;
                applied.rows.forEach(r => { const s = npcs[r.key]; if (s && r.incl) s.incl = Math.round(Math.min(1, Math.max(0.1, (s.incl || 0.5) + r.incl)) * 1000) / 1000; });
                await B.set('npc', npcs);
                if (parsed.recommend) {
                    const m = menu.find(x => x.name === parsed.recommend);
                    const shopNow = await B.getStrict('shop', {});
                    shopNow.recommend = { id: m.id, name: m.name, by: who.name, at: Date.now() };
                    await B.set('shop', shopNow);
                }
                const PT = _g('OS_PT');
                if (PT && applied.pt > 0 && PT.addPT) await PT.addPT(applied.pt, { reason: '書咖值班' });
                else if (PT && applied.pt < 0 && PT.spendPT) { const r = await PT.spendPT(-applied.pt, '書咖值班'); if (r && !r.ok) rec.ptShort = true; }
            }
        } catch (e) {
            rec.error = String((e && e.message) || e).slice(0, 120);
            console.warn('[CafeStaff] 這班沒上成', rec.error);
            if (!committed) done = [];   // 沒上成：這批客人留給下一班
        }
        try {
            if (done.length) {
                const cur = await B.getStrict('visits', []);
                const ids = new Set(done);
                cur.forEach(l => { if (ids.has(l.id)) l.sh = rec.id; });
                await B.set('visits', cur);
            }
            const shifts = await B.getStrict('shifts', []);
            shifts.unshift(rec);
            await B.set('shifts', shifts.slice(0, KEEP_SHIFTS));
            const patch = { running: 0, lastAt: Date.now(), unread: !rec.quiet || !!rec.error };
            if (rec.plan && st.selfPlan) Object.assign(patch, { times: rec.plan.times, note: rec.plan.note, noteAt: Date.now(), by: 'self' });
            if (rec.menuAdv && rec.menuAdv.length) patch.advice = mergeAdvice((await get()).advice, rec.menuAdv);
            await save(patch);
        } catch (e) { try { await save({ running: 0 }); } catch (e2) {} }
        if (who && who.rid && !rec.quiet && !rec.error) _remember(who.rid, rec);
        if (who && who.dorm && !rec.error) _rememberDorm(who, rec);
        _notify(rec, who);
        _emit();
        return rec;
    }
    function _careText(x) { const l = MGR_DO[x.do] || ''; return l.indexOf('他') >= 0 ? l.replace('他', x.who) : l + x.who; }   // 誇獎小明／請小明吃／放小明一天假
    function _shiftText(rec) {
        const inc = rec.incidents.map(r => r.who + INCIDENTS[r.kind].label + '，我' + r.label + (r.say ? '：「' + r.say + '」' : '')).join('；');
        const care = (rec.boss || []).filter(x => x.ok).map(x => _careText(x)).join('、');
        const adv = (rec.menuAdv || []).map(x => '建議老闆' + MENU_DO[x.do] + x.item).join('、');
        return (rec.diary || '值了一班。') + '（這班 ' + rec.visits + ' 位客人' + (inc ? '；' + inc : '') + (rec.recommend ? '；改推' + rec.recommend : '') +
            (care ? '；當經理' + care : '') + (adv ? '；' + adv : '') + '）';
    }
    // 宿舍住戶（12-02）：值完班記進橋的醒來紀錄（kind cafe），他在房間聊天、自己醒來、下一班值班時都看得到——
    //   跟 SN 白板值班同一條時間線（os_sn_board.js 的 _rememberDorm），不然書咖裡會養出另一個不記得自己的他。橋沒開就算了，不擋值班
    function _bridge() {
        const CT = _g('ClaudeTerminal');
        let c = null;
        try { c = CT && CT.getConfig ? CT.getConfig() : null; } catch (e) {}
        const f = win.fetch || (typeof fetch !== 'undefined' ? fetch : null);
        return (c && c.url && c.key && f) ? { base: String(c.url).replace(/\/v1\/chat\/completions\/?$/, ''), key: c.key, f } : null;
    }
    async function _rememberDorm(who, rec) {
        const B = _bridge();
        if (!B) return;
        try {
            await B.f.call(win, B.base + '/v1/wake-log', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + B.key },
                body: JSON.stringify({ rid: who.dorm, name: who.name, kind: 'cafe', started: rec.at / 1000, ended: Date.now() / 1000, ok: true,
                    actions: [_shiftText(rec)], reply: rec.notify || '' }) });
        } catch (e) { console.warn('[CafeStaff] 記不進醒來紀錄', e); }
    }
    // 上班前拿他最近的時間線（他自己醒來時看到的同一段，含前幾班書咖）；拿不到回空字串
    async function _dormTimeline(rid) {
        const B = _bridge();
        if (!B || !rid) return '';
        const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        const timer = setTimeout(() => { try { if (ctrl) ctrl.abort(); } catch (e) {} }, 20000);
        try {
            const r = await B.f.call(win, B.base + '/v1/wakes/timeline?rid=' + encodeURIComponent(rid), { headers: { Authorization: 'Bearer ' + B.key }, signal: ctrl ? ctrl.signal : undefined });
            if (!r || !r.ok) return '';
            const j = await r.json();
            return (j && typeof j.text === 'string') ? j.text.trim() : '';
        } catch (e) { return ''; } finally { clearTimeout(timer); }
    }
    async function _remember(rid, rec) {
        const MEM = _g('OS_XIAOJI_MEM');
        if (!MEM || !MEM.log) return;
        try {
            await MEM.log(rid, { kind: 'cafe', text: _shiftText(rec) });
            if (MEM.embedPending) MEM.embedPending(rid).catch(() => {});
        } catch (e) { console.warn('[CafeStaff] 寫進經歷簿失敗', e); }
    }
    function _notify(rec, who) {
        if (rec.quiet && !rec.error) return;
        const name = (who && who.name) || rec.staff.name || '店員';
        const text = rec.error ? '這班沒上成：' + rec.error : (rec.notify || '上完一班了。');
        let hidden = false;
        try { hidden = (win.document || document).visibilityState === 'hidden'; } catch (e) {}
        if (hidden) { try { const K = _g('OS_KEEPALIVE'); if (K && K.notify) K.notify(name + '（書咖）', text, 'cafe-shift'); } catch (e) {} return; }
        try { const A = _g('AUI'); if (A && A.toast) A.toast(name + '（書咖）：' + text, { type: rec.error ? 'warn' : 'info' }); } catch (e) {}
    }

    // ── 排程：奧瑞亞開著時每分鐘看一次；好幾天沒開也只補最近那一班 ──
    async function tick() {
        try {
            const st = await get();
            if (!st.on || !st.pick) return;
            if (st.running && Date.now() - st.running < RUN_STALE) return;
            if (!dueSlot(st.times, st.lastAt, Date.now())) return;
            await runShift({});
        } catch (e) { console.warn('[CafeStaff] 排程', e); }
    }
    let _ticking = false;
    function start() {
        if (_ticking) return;
        _ticking = true;
        setTimeout(() => { tick(); setInterval(tick, 60000); }, 20000);
    }

    // ── 店員頁（書咖櫃台窗第七頁）──
    try {
        const A = _g('AUI');
        if (A && A.registerHelp) A.registerHelp({ cafe_staff: { title: '店員', body:
            '挑一位小機，或故事裡的角色，讓他當書咖店員，並依你排的時間上班。\n' +
            '每上一班會用到一次額度：小機用他自己的門卡，故事角色則用設置裡「書咖」那一列。這段時間若沒有客人，就不會用到額度。\n' +
            '上班前會先算好這段時間會來的客人。如果那天還沒算過，第一次上門的客人要定口味、本命或吃膩的東西，也會在這時候處理（跟你打開櫃檯時一樣，一天一次）。\n' +
            '店員會處理客人的小插曲（例如忘了帶錢、打翻飲料），決定接下來推薦哪一杯，並寫值班日記。請客、退錢會從錢包扣除，小費會進錢包。\n' +
            '店員同時是經理：會看雇來的員工的體力、心情、好感，自己誇獎、請吃或放他一天假（跟人手・排班那幾顆一樣，一天一次，請吃從書咖帳戶扣）；加薪、扣薪、上課、開除照舊由你決定。他也會看菜單賣況，留下「下架」「多備一批」的建議，你按了才會做。這些都在同一次上班裡，不另外用額度。\n' +
            '小機會把值班的事記進自己的經歷簿，之後聊天還記得；故事角色的值班紀錄只留在店裡。\n' +
            '奧瑞亞關著的時候不會上班；下次打開時，錯過的班次只會補一班。\n' +
            '若打開「自動排班」：他每次下班後會自己排下一次的上班時間（一天最多六個），並給自己留一張交接條。' } });
    } catch (e) {}
    let _pickerOpen = false, _lastCands = null, _pickTab = '';
    // 換店員的名單：小機／宿舍住戶／跑團角色分三頁，一次只攤一頁（跑團角色多的時候整串攤開會把頁面撐很長），跑團角色多了給一格搜尋
    const PICK_TABS = [['xiaoji', '小機', '還沒有收下小機'], ['dorm', '宿舍住戶', '宿舍還沒有住戶'], ['guest', '跑團角色', '還沒有跑團角色']];
    const PICK_SEARCH_MIN = 9;
    function _pickTabOf(c, pick) {
        if (PICK_TABS.some(t => t[0] === _pickTab)) return _pickTab;
        if (pick && c[pick.type] && c[pick.type].length) return pick.type;
        const t = PICK_TABS.find(x => (c[x[0]] || []).length);
        return t ? t[0] : 'xiaoji';
    }
    function _pad(n) { return String(n).padStart(2, '0'); }
    function _faceFallback(x) { return x.type === 'xiaoji' || x.type === 'dorm' ? '<i class="fa-solid fa-paw"></i>' : esc(String(x.name || '?').slice(0, 1)); }
    function _faceImg(x, url) { return '<img alt="" class="' + (x.type === 'xiaoji' || x.type === 'dorm' ? 'is-px' : '') + '" src="' + esc(url) + '">'; }
    function _ensureStyle(doc) {
        if (doc.getElementById('os-cafe-staff-style')) return;
        const st = doc.createElement('style');
        st.id = 'os-cafe-staff-style';
        st.textContent =
            '.ocs-top{display:flex;gap:12px;align-items:center;margin-bottom:10px;}' +
            '.ocs-frame{width:96px;height:96px;flex:none;box-sizing:border-box;border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;border:1.5px solid #b98a55;background:rgba(255,253,248,.78);color:#6a4b30;padding:0;font:inherit;}' +
            '.ocs-frame.is-empty{border-style:dashed;border-color:#c4a67c;background:transparent;cursor:pointer;color:#9b7a57;font-size:12px;}.ocs-frame.is-empty i{font-size:20px;}' +
            '.ocs-frame.is-off{filter:grayscale(.5);opacity:.75;}.ocs-frame.is-missing{border-style:dashed;border-color:#c45243;}' +
            '.ocs-face{width:52px;height:52px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:#efe3d2;color:#8a5c34;font-size:22px;font-weight:800;}' +
            '.ocs-face img,.ocs-cface img{width:100%;height:100%;object-fit:cover;}.ocs-face img.is-px,.ocs-cface img.is-px{image-rendering:pixelated;object-fit:contain;}' +
            '.ocs-fname{font-size:12px;font-weight:800;max-width:88px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}' +
            '.ocs-side{display:flex;flex-direction:column;gap:8px;min-width:0;}' +
            '.ocs-state{align-self:flex-start;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:700;background:#efe3d2;color:#896b4d;}.ocs-state.is-on{background:rgba(78,139,87,.15);color:#3c6b44;}.ocs-state.is-missing{background:rgba(196,82,67,.12);color:#a5402f;}' +
            '.ocs-acts{display:flex;gap:6px;flex-wrap:wrap;}.ocs-acts button{padding:5px 11px;border:1px solid #d3bf9f;border-radius:9px;background:rgba(255,255,255,.6);color:#6a4b30;font-size:11px;cursor:pointer;}' +
            '.ocs-hint{color:#9b8267;font-size:12px;line-height:1.6;}' +
            '.ocs-picker{margin:0 0 10px;padding:9px;border:1px solid rgba(194,164,124,.5);border-radius:12px;background:rgba(255,253,248,.6);}' +
            '.ocs-gnone{color:#a18465;font-size:11px;margin:4px 2px 2px;}.ocs-gnone[hidden],.ocs-cand[hidden]{display:none;}' +
            '.ocs-ptabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:0 0 8px;}.ocs-ptab{min-height:34px;border:1px solid #dcc9aa;border-radius:8px;background:rgba(255,255,255,.55);color:#735437;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;}.ocs-ptab small{margin-left:4px;font-size:10px;opacity:.75;}.ocs-ptab.on{background:#8a5c34;border-color:#8a5c34;color:#fff8ed;}' +
            '.ocs-psearch{width:100%;box-sizing:border-box;min-height:34px;margin:0 0 8px;padding:4px 10px;border:1px solid #d8c3a1;border-radius:8px;background:#fffaf2;color:#5a4634;font:inherit;font-size:16px;outline:none;}.ocs-psearch:focus{border-color:#8a5c34;box-shadow:0 0 0 2px rgba(138,92,52,.18);}' +
            // 格子區自己捲、最高約三排，名單長也不撐長整頁
            '.ocs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:6px;max-height:252px;overflow-y:auto;scrollbar-width:thin;}' +
            '.ocs-cand{display:flex;flex-direction:column;align-items:center;gap:4px;padding:7px 4px;border:1px solid #dcc9aa;border-radius:10px;background:rgba(255,255,255,.55);color:#5a4030;cursor:pointer;min-width:0;font:inherit;}.ocs-cand.is-cur{border-color:#8a5c34;background:#f2dfc6;}' +
            '.ocs-cface{width:40px;height:40px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:#efe3d2;color:#8a5c34;font-weight:800;}' +
            '.ocs-cname{font-size:11px;font-weight:700;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.ocs-cand small{font-size:9px;color:#a18465;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}' +
            '.ocs-block{display:flex;flex-direction:column;gap:9px;padding:10px;border:1px solid rgba(194,164,124,.5);border-radius:12px;background:rgba(255,253,248,.58);margin-bottom:12px;}' +
            '.ocs-label{color:#7e5b39;font-size:11px;font-weight:800;}' +
            '.ocs-times{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}' +
            '.ocs-time{display:inline-flex;align-items:center;gap:4px;padding:3px 4px 3px 9px;border-radius:999px;background:#fffaf0;border:1px solid #d7b27a;font-size:12px;font-weight:700;color:#5a4030;}' +
            '.ocs-time button{display:grid;place-items:center;width:18px;height:18px;padding:0;border:0;border-radius:50%;background:#ead3a4;color:#6c4a22;font-size:9px;cursor:pointer;}' +
            '.ocs-add{display:grid;place-items:center;width:26px;height:26px;padding:0;border:1.5px dashed #b89a6a;border-radius:999px;background:transparent;color:#8b5a2b;cursor:pointer;font-size:11px;}' +
            '.ocs-newtime{height:26px;border:1px solid #d3bf9f;border-radius:8px;background:#fff;color:#4a3828;padding:0 6px;font-size:12px;}.ocs-none{color:#a18465;font-size:11px;}' +
            '.ocs-row{display:flex;align-items:center;justify-content:space-between;color:#6a4b30;font-size:12px;}' +
            '.ocs-switch{position:relative;width:40px;height:22px;padding:0;border:2px solid #b89a6a;border-radius:999px;background:#e9d6ae;cursor:pointer;flex:none;}' +
            '.ocs-switch i{position:absolute;left:2px;top:2px;width:14px;height:14px;border-radius:50%;background:#fffaf0;box-shadow:0 1px 3px rgba(63,42,18,.3);transition:transform .15s;}' +
            '.ocs-switch[aria-checked="true"]{background:#557b48;border-color:#3e5d34;}.ocs-switch[aria-checked="true"] i{transform:translateX(18px);}' +
            '.ocs-by{color:#8b5a2b;font-size:11px;}' +
            '.ocs-note{display:flex;gap:6px;margin:0;padding:6px 9px;border-radius:9px;background:#fffaf0;border:1px dashed #d7b27a;font-size:12px;line-height:1.5;color:#4a3218;}.ocs-note i{margin-top:3px;color:#c9a46a;}' +
            '.ocs-block .oc-action{margin-top:2px;}' +
            '.ocs-shift{margin-bottom:8px;padding:9px 10px;border:1px solid rgba(194,164,124,.5);border-radius:10px;background:rgba(255,253,248,.58);display:flex;flex-direction:column;gap:6px;}.ocs-shift.is-quiet{opacity:.72;}' +
            '.ocs-shead{display:flex;align-items:baseline;gap:4px;color:#5a4030;font-size:12px;}.ocs-ssum{margin-left:auto;color:#a9744a;font-weight:700;font-size:11px;white-space:nowrap;}' +
            '.ocs-inc{display:flex;gap:6px;align-items:baseline;font-size:12px;color:#5a4030;line-height:1.5;}.ocs-inc>i{color:#c9a06a;font-size:10px;}.ocs-inc b{margin-left:auto;white-space:nowrap;font-size:11px;}.ocs-inc b.neg{color:#b65050;}.ocs-inc b.pos{color:#4e8155;}' +
            '.ocs-diary{margin:0;padding:7px 10px;background:rgba(169,116,74,.08);border-left:3px solid #c9a06a;border-radius:6px;color:#5a4030;font-size:12px;line-height:1.65;}' +
            '.ocs-report{display:flex;gap:6px;padding:6px 9px;border-radius:9px;background:#fffaf0;border:1px solid #d7b27a;font-size:12px;line-height:1.5;color:#4a3218;}.ocs-report>i{margin-top:3px;color:#a9744a;}' +
            '.ocs-advs{display:flex;flex-direction:column;gap:6px;margin-bottom:12px;}' +
            '.ocs-adv{display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid rgba(194,164,124,.5);border-radius:10px;background:rgba(255,253,248,.58);}' +
            '.ocs-adv-main{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;font-size:12px;color:#5a4030;}.ocs-adv-main small{font-size:11px;color:#7e5b39;line-height:1.5;}.ocs-adv-main small.ocs-adv-by{color:#8a6c4f;}' +
            '.ocs-adv .ocs-acts{flex:none;flex-wrap:nowrap;}' +
            '.ocs-say,.ocs-rec{font-size:11px;color:#8a6c4f;line-height:1.5;}.ocs-err{font-size:11px;color:#a5402f;}' +
            '@media (max-width:760px){.ocs-frame{width:84px;height:84px;}.ocs-face{width:44px;height:44px;}}';
        doc.head.appendChild(st);
    }
    function _pickerHtml(c, pick) {
        const cur = pick ? (pick.id || pick.key) : '';
        const item = x => '<button class="ocs-cand' + ((x.id || x.key) === cur ? ' is-cur' : '') + '" data-ocs="choose" data-type="' + x.type + '" data-id="' + esc(x.id || x.key) + '">' +
            '<span class="ocs-cface" data-cface="' + esc(x.type + ':' + (x.id || x.key)) + '">' + _faceFallback(x) + '</span><span class="ocs-cname">' + esc(x.name) + '</span>' +
            (x.story ? '<small>' + esc(x.story) + '</small>' : '') + '</button>';
        const tab = _pickTabOf(c, pick), T = PICK_TABS.find(x => x[0] === tab), list = c[tab] || [];
        return '<div class="ocs-picker"><div class="ocs-ptabs" role="tablist">' + PICK_TABS.map(t => '<button type="button" role="tab" class="ocs-ptab' + (t[0] === tab ? ' on' : '') + '" aria-selected="' + (t[0] === tab) + '" data-ocs="ptab" data-tab="' + t[0] + '">' + t[1] + '<small>' + (c[t[0]] || []).length + '</small></button>').join('') + '</div>' +
            (list.length >= PICK_SEARCH_MIN ? '<input class="ocs-psearch" type="search" placeholder="搜尋名字或故事" aria-label="搜尋名字或故事">' : '') +
            (list.length ? '<div class="ocs-grid">' + list.map(item).join('') + '</div><div class="ocs-gnone" data-none hidden>沒有符合的人</div>' : '<div class="ocs-gnone">' + T[2] + '</div>') + '</div>';
    }
    function _shiftHtml(r) {
        const d = new Date(r.at);
        const when = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + _pad(d.getHours()) + ':' + _pad(d.getMinutes());
        const sum = r.error ? '沒上成' : r.quiet ? '沒有客人' : '客人 ' + r.visits + ' 位・+' + r.earned + ' PT';
        let h = '<div class="ocs-shift' + (r.error ? ' is-err' : r.quiet ? ' is-quiet' : '') + '"><div class="ocs-shead"><b>' + when + '</b>・' + esc(r.staff && r.staff.name) + '<span class="ocs-ssum">' + sum + '</span></div>';
        if (r.error) h += '<div class="ocs-err">店員沒有來上班，等一下再叫一次。</div>';   // 原因（連線、接口）存在 r.error，只在主控台看
        (r.incidents || []).forEach(x => {
            h += '<div class="ocs-inc"><i class="fa-solid fa-bolt"></i><span>' + esc(x.who) + esc((INCIDENTS[x.kind] || {}).label || '') + ' → ' + esc(x.label) + (x.say ? '「' + esc(x.say) + '」' : '') + '</span>' +
                (x.pt ? '<b class="' + (x.pt < 0 ? 'neg' : 'pos') + '">' + (x.pt > 0 ? '+' : '') + x.pt + '</b>' : '') + '</div>';
        });
        if (r.diary) h += '<p class="ocs-diary">' + esc(r.diary) + '</p>';
        if (r.notify) h += '<div class="ocs-say"><i class="fa-regular fa-comment"></i> ' + esc(r.notify) + '</div>';
        if (r.recommend) h += '<div class="ocs-rec"><i class="fa-solid fa-thumbs-up"></i> 改推「' + esc(r.recommend) + '」</div>';
        (r.boss || []).forEach(x => {
            h += '<div class="ocs-inc"><i class="fa-solid fa-clipboard-user"></i><span>' + esc(_careText(x)) + (x.why ? '：' + esc(x.why) : '') + (x.ok ? '' : '（沒按成：' + esc(x.note) + '）') + '</span></div>';
        });
        (r.menuAdv || []).forEach(x => {
            h += '<div class="ocs-inc"><i class="fa-solid fa-utensils"></i><span>建議' + MENU_DO[x.do] + '「' + esc(x.item) + '」' + (x.why ? '：' + esc(x.why) : '') + '</span></div>';
        });
        if (r.report) h += '<div class="ocs-report"><i class="fa-solid fa-clipboard-list"></i><span>' + esc(r.report) + '</span></div>';
        if (r.ptShort) h += '<div class="ocs-err">錢包不夠，這班請客、退錢的錢沒扣到。</div>';
        return h + '</div>';
    }
    async function renderTab(body) {
        const doc = body.ownerDocument || win.document;
        _ensureStyle(doc);
        const B = _B();
        let st = await get();
        const shifts = B ? await B.get('shifts', []) : [];
        const menuNow = B ? await B.menu() : [];
        if (st.unread) st = await save({ unread: false });   // 看到了
        const pick = st.pick;
        const cands = (pick || _pickerOpen) ? await candidates() : null;
        _lastCands = cands;
        if (!body.isConnected) return;
        const missing = !!pick && (pick.type === 'xiaoji' ? !cands.xiaoji.some(x => x.id === pick.id) : pick.type === 'dorm' ? !cands.dorm.some(x => x.id === pick.id) : !cands.guest.some(x => x.key === pick.key));
        const busy = !!_busy || !!(st.running && Date.now() - st.running < RUN_STALE);
        const A = _g('AUI');
        let h = '<div class="ocs-wrap"><div class="oc-section-head"><span class="oc-section-title"><i class="fa-solid fa-id-badge"></i> 店員</span>' + (A && A.helpBtn ? A.helpBtn('cafe_staff') : '') + '</div><div class="ocs-top">';
        if (!pick) {
            h += '<button class="ocs-frame is-empty" data-ocs="pick"><i class="fa-solid fa-plus"></i><span>選店員</span></button><div class="ocs-side"><div class="ocs-hint">還沒有店員，書咖會照平常的方式營業。</div></div>';
        } else {
            const cls = missing ? 'is-missing' : st.on ? 'is-on' : 'is-off';
            const label = missing ? '找不到他' : busy ? '上班中…' : st.on ? '值班中' : '休息中';
            h += '<div class="ocs-frame ' + cls + '"><span class="ocs-face" data-face>' + _faceFallback(pick) + '</span><span class="ocs-fname">' + esc(pick.name) + '</span></div>' +
                '<div class="ocs-side"><span class="ocs-state ' + cls + '">' + label + '</span><div class="ocs-acts"><button data-ocs="pick">' + (_pickerOpen ? '收起名單' : '換人') + '</button>' +
                '<button data-ocs="toggle">' + (st.on ? '休息' : '上班') + '</button></div></div>';
        }
        h += '</div>';
        if (_pickerOpen && cands) h += _pickerHtml(cands, pick);
        if (pick && !missing) {
            h += '<div class="ocs-block"><div class="ocs-label">上班時間</div><div class="ocs-times">' +
                st.times.map(t => '<span class="ocs-time">' + t + '<button data-ocs="del" data-t="' + t + '" aria-label="刪掉 ' + t + '"><i class="fa-solid fa-xmark"></i></button></span>').join('') +
                (st.times.length ? '' : '<span class="ocs-none">還沒排</span>') +
                (st.times.length < 6 ? '<button class="ocs-add" data-ocs="add" aria-label="加一個時間"><i class="fa-solid fa-plus"></i></button>' : '') + '</div>' +
                '<div class="ocs-row"><span>自動排班</span><button class="ocs-switch" role="switch" aria-checked="' + (st.selfPlan ? 'true' : 'false') + '" data-ocs="self"><i></i></button></div>' +
                (st.by === 'self' ? '<div class="ocs-by"><i class="fa-solid fa-pen"></i> 他自己排的</div>' : '') +
                (st.note ? '<p class="ocs-note"><i class="fa-solid fa-note-sticky"></i><span>' + esc(st.note) + '</span></p>' : '') +
                '<button class="oc-action" data-ocs="now"' + (busy ? ' disabled' : '') + '>' + (busy ? '<i class="fa-solid fa-spinner fa-spin"></i> 上班中…' : '<i class="fa-solid fa-bell-concierge"></i> 立刻上班') + '</button></div>';
        }
        // 🧑‍💼 經理留給老闆的菜單建議：老闆按了才真的下架／備料
        const advice = (st.advice || []).filter(a => menuNow.some(m => m.id === a.menuId));
        if (advice.length) {
            h += '<div class="oc-section-head"><span class="oc-section-title"><i class="fa-solid fa-clipboard-user"></i> 經理的建議</span><span class="oc-section-note">' + advice.length + ' 件</span></div><div class="ocs-advs">' +
                advice.map(a => '<div class="ocs-adv"><span class="ocs-adv-main"><b>' + MENU_DO[a.do] + '「' + esc(a.item) + '」</b>' + (a.why ? '<small>' + esc(a.why) + '</small>' : '') + '<small class="ocs-adv-by">' + esc(a.by) + '</small></span>' +
                    '<span class="ocs-acts"><button data-ocs="adv-go" data-id="' + esc(a.id) + '">' + (a.do === 'drop' ? '下架' : '備 ' + ADV_BATCH + ' 份') + '</button><button data-ocs="adv-no" data-id="' + esc(a.id) + '">先不要</button></span></div>').join('') + '</div>';
        }
        h += '<div class="oc-section-head"><span class="oc-section-title"><i class="fa-solid fa-clipboard-list"></i> 值班紀錄</span><span class="oc-section-note">' + shifts.length + ' 班</span></div>' +
            (shifts.length ? shifts.map(_shiftHtml).join('') : '<div class="oc-empty"><i class="fa-solid fa-mug-saucer"></i>還沒有人上過班。</div>') + '</div>';
        body.innerHTML = h;
        const wrap = body.querySelector('.ocs-wrap');
        const rr = () => renderTab(body);
        if (pick) { const f = wrap.querySelector('[data-face]'); faceOf(pick).then(u => { if (u && f && f.isConnected) f.innerHTML = _faceImg(pick, u); }); }
        if (_pickerOpen && cands) (cands[_pickTabOf(cands, pick)] || []).forEach(x => {   // 只畫攤開那一頁的臉
            faceOf(x).then(u => { const id = x.type + ':' + (x.id || x.key); const el = [].find.call(wrap.querySelectorAll('[data-cface]'), e => e.getAttribute('data-cface') === id); if (u && el) el.innerHTML = _faceImg(x, u); });
        });
        const ps = wrap.querySelector('.ocs-psearch');
        if (ps) ps.addEventListener('input', () => {
            const q = ps.value.trim().toLowerCase();
            let n = 0;
            wrap.querySelectorAll('.ocs-picker .ocs-cand').forEach(el => { const hit = !q || el.textContent.toLowerCase().indexOf(q) >= 0; el.hidden = !hit; if (hit) n++; });
            const none = wrap.querySelector('.ocs-picker [data-none]'); if (none) none.hidden = n > 0;
        });
        wrap.addEventListener('click', async ev => {
            const b = ev.target.closest('[data-ocs]');
            if (!b || !wrap.contains(b)) return;
            const act = b.dataset.ocs;
            if (act === 'pick') { _pickerOpen = !_pickerOpen; _pickTab = ''; return rr(); }
            if (act === 'ptab') { _pickTab = b.dataset.tab; return rr(); }
            if (act === 'choose') {
                const list = _lastCands ? [].concat(_lastCands.xiaoji, _lastCands.dorm || [], _lastCands.guest) : [];
                const x = list.find(c => c.type === b.dataset.type && (c.id || c.key) === b.dataset.id);
                if (!x) return;
                _pickerOpen = false;
                await pickStaff(x);
                return rr();
            }
            if (act === 'toggle') { const cur = await get(); await setOn(!cur.on); return rr(); }
            if (act === 'self') { const cur = await get(); await save({ selfPlan: !cur.selfPlan }); return rr(); }
            if (act === 'del') { const cur = await get(); await setTimes(cur.times.filter(t => t !== b.dataset.t)); return rr(); }
            if (act === 'add') {
                const inp = doc.createElement('input');
                inp.type = 'time'; inp.className = 'ocs-newtime'; inp.setAttribute('aria-label', '新的上班時間');
                b.replaceWith(inp);
                try { inp.focus({ preventScroll: true }); } catch (e) {}
                let done = false;
                const commit = async () => {
                    if (done) return; done = true;
                    const cur = await get();
                    if (inp.value) await setTimes(cur.times.concat(inp.value));
                    rr();
                };
                inp.addEventListener('change', commit);
                inp.addEventListener('keydown', e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { done = true; rr(); } });
                inp.addEventListener('blur', commit);
                return;
            }
            if (act === 'adv-no') { const cur = await get(); await save({ advice: (cur.advice || []).filter(a => a.id !== b.dataset.id) }); return rr(); }
            if (act === 'adv-go') {
                const cur = await get(), a = (cur.advice || []).find(x => x.id === b.dataset.id);
                const C = _g('OS_CAFE'), A2 = _g('AUI');
                if (!a || !C) return rr();
                const ask = a.do === 'drop' ? '把「' + a.item + '」從菜單拿掉？備好的料當員工餐，不退錢。' : '備 ' + ADV_BATCH + ' 份「' + a.item + '」？料錢從書咖帳戶出，也要花你的體力。';
                if (A2 && A2.confirm && !(await A2.confirm(ask, { title: a.do === 'drop' ? '下架' : '備料' }))) return;
                b.disabled = true;
                const r = a.do === 'drop' ? await C.unlist(a.menuId) : await C.makeBatch(a.menuId, ADV_BATCH);
                if (A2 && A2.toast) A2.toast(r && r.ok ? (a.do === 'drop' ? '「' + a.item + '」下架了' : '備好 ' + r.qty + ' 份「' + a.item + '」，花 ' + r.cost + ' 元') : ((r && r.why) || '沒做成'));
                if (r && r.ok) { const now = await get(); await save({ advice: (now.advice || []).filter(x => x.id !== a.id) }); }
                try { if (B && B.refreshStats) B.refreshStats(); } catch (e) {}
                return rr();
            }
            if (act === 'now') {
                b.disabled = true;
                const r = await runShift({ force: true });
                if (r && r.skipped) { try { const A2 = _g('AUI'); if (A2 && A2.toast) A2.toast('他正在另一個視窗上班，等一下再來看。', { type: 'info' }); } catch (e) {} rr(); }
                return;
            }
        });
    }

    const OS_CAFE_STAFF = {
        INCIDENTS, get, save, pickStaff, setOn, setTimes, candidates, faceOf, lookOf, runShift, tick, start, renderTab, _cfg,
        onChange(f) { _listeners.add(f); return () => _listeners.delete(f); },
        isBusy: () => !!_busy,
        // 給 SN 32 樓白板共用：上班時間怎麼整理、到點沒；站進大廳場景的小機描框（同一套才長得一樣）
        times: { normTimes, dueSlot },
        outline: _outlined,
        _pure: { normTimes, dueSlot, parseReply, applyHandles, mergeAdvice, MGR_DO, MENU_DO, _prompt, pickIncident, rankIncidents, localIncidents, jevQuestions, INCIDENTS },
    };
    win.OS_CAFE_STAFF = OS_CAFE_STAFF;
    if (win !== window) { try { window.OS_CAFE_STAFF = OS_CAFE_STAFF; } catch (e) {} }
    try { if ((win.document || {}).readyState !== undefined) start(); } catch (e) {}
})();
