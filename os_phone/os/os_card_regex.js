/**
 * os_card_regex.js — 角色卡自帶正則（美化面板）庫  v1
 *
 * 為什麼要有這支：
 *   酒館角色卡把「美化面板」放在 extensions.regex_scripts：找一段標記（如 <标题栏>…</标题栏>）
 *   → 換成一整份 HTML。VN 早就有「抓正則 → 渲染卡片」那條路（VN_Core._grabRegexCardHtml），
 *   但它只問 TavernHelper —— PWA 沒有酒館 → 問不到 → 卡片自帶的美化面板全部變成裸文字。
 *   這支就是 PWA 這邊的正則來源：匯入角色卡時把 regex_scripts 收下來，播放／預覽時交回去。
 *
 * 存哪裡：IndexedDB 的 app_data（OS_DB.saveAppData，appId=aurelia_card_regex／scope=global／key=worldId）
 *   - 不動 OS_DB schema（升版加 store 會 deadlock 全站）
 *   - 不進 localStorage（一張卡的正則動輒 100KB 起跳，撞 5MB 之後所有寫入靜默失敗）
 *   - 不會被 deleteAllByChatId 掃掉（那支只清 '::chat:<id>::' 那些 scope）
 *
 * 形狀：一律轉成 TavernHelper 的 TavernRegex 形狀存放 —— VN 那條路吃的就是這個形狀，
 *       同形才能直接接上去，不必為了 PWA 再寫一套判斷。
 *
 * 暴露：window.OS_CARD_REGEX
 */
(function () {
    'use strict';
    const win = window.parent || window;
    const APP_ID = 'aurelia_card_regex';

    let _packs = null;          // worldId → pack；null＝還沒讀過
    let _loading = null;        // 讀取中的 promise（併發只讀一次）

    // ── 酒館原生正則欄位 → TavernHelper 形狀（同 core/aurelia_api.js 的 _st2thRegex）──
    //   那支掛在酒館橋上，PWA 根本不會載到；這裡自己留一份，PWA 不依賴酒館橋。
    function _st2th(r) {
        const p = Array.isArray(r.placement) ? r.placement : [];
        return {
            id: r.id, script_name: r.scriptName, enabled: !r.disabled,
            find_regex: r.findRegex, replace_string: r.replaceString, trim_strings: r.trimStrings,
            source: { user_input: p.indexOf(1) >= 0, ai_output: p.indexOf(2) >= 0, slash_command: p.indexOf(3) >= 0, world_info: p.indexOf(5) >= 0 },
            destination: { display: !r.promptOnly, prompt: !r.markdownOnly },
            run_on_edit: r.runOnEdit, min_depth: r.minDepth, max_depth: r.maxDepth
        };
    }

    // "/pattern/flags" → RegExp（酒館 find_regex 就是這個格式；不是這格式就整串當 pattern）
    //   g 旗標留著：批量替換那條路要靠它一次換完；單顆卡片比對前會自己重置 lastIndex。
    function _toRegExp(str, keepGlobal) {
        if (!str) return null;
        try {
            const m = String(str).match(/^\/([\s\S]*)\/([a-z]*)$/i);
            if (m) {
                let f = (m[2] || '');
                if (!keepGlobal) f = f.replace(/g/g, '');
                return new RegExp(m[1], f);
            }
            return new RegExp(str, keepGlobal ? 'gi' : 'i');
        } catch (e) { return null; }
    }

    // 「卡片型」＝取代內容裡有版面級標籤（整份文件／div／table／style…），也就是「要彈出來的一張面板」。
    //   不能只看有沒有 '<' —— 卡片常帶著像 </rednote>\n<rednote> 這種純粹整理文字的規則，
    //   那些長得也像標籤，但吐出來的是要繼續當正文讀的東西，被當成面板就會憑空彈一張空卡。
    const _LAYOUT_TAG = /<(?:!DOCTYPE|html|body|style|div|section|article|main|table|iframe|figure|ul|ol|h[1-6]|p)[\s>\/]/i;
    function _isCardType(rs) { return _LAYOUT_TAG.test(String(rs || '')); }

    // 展開取代字串裡的 $ 佔位：$1…$99 捕獲組、$& 與 $0 整段命中、$$ 錢字號本身。
    //   🚨 $0 一定要自己處理：JS 原生 replace 不認 $0（會原樣留字），但酒館認、卡片作者也照用 ——
    //      直接把 replace_string 丟給原生 replace，那些卡的面板裡就會出現一個裸的 "$0"。
    function _expand(replaceString, args) {
        const whole = args[0];
        const groups = args.length - 2;   // 扣掉 offset 與原字串
        return String(replaceString || '').replace(/\$(\$|&|\d{1,2})/g, function (m0, g) {
            if (g === '$') return '$';
            if (g === '&' || g === '0') return whole;
            const i = parseInt(g, 10);
            if (i >= 1 && i < groups) { const v = args[i]; return (v == null) ? '' : v; }
            return m0;
        });
    }

    function _cleanCard(html) {
        return String(html).replace(/^\s*```html\s*/i, '').replace(/```\s*$/, '').trim();
    }
    function _isFullDoc(html) { return /<!DOCTYPE|<html[\s>]|<body[\s>]/i.test(html); }

    // ── 🧩 酒館助手替身：卡片面板裡的「切換開場白」────────────────────
    //   卡片作者的面板腳本是寫給酒館助手的：在酒館裡，面板的 iframe 會被塞進 getChatMessages / setChatMessage /
    //   setChatMessages / triggerSlash / SillyTavern 這些東西。PWA 沒有酒館助手 → 一呼叫就 ReferenceError，
    //   按鈕整個死掉（2026-09-16 回報：開場白跳轉功能失效）。
    //   掃過酒館裡 63 張會呼叫它的卡，切換開場白只有三種寫法，在酒館裡都是「第 0 樓換成第 N 個版本」：
    //     ① getChatMessages("0",{include_swipe:true}) 拿 swipes → setChatMessage(內容, 0, {swipe_id:N})
    //     ② setChatMessages([{message_id:0, swipe_id:N}])（有的先找自己、再找 parent、再找 top）
    //     ③ 直接改 SillyTavern.chat[0].swipe_id 再 saveChat / reloadCurrentChat
    //   開場白順序＝匯入時的「first_mes 在第 0 個、alternate_greetings 接在後面」，跟酒館的 swipe 編號一致。
    //   替身把「第 0 樓換成第 N 版」交給目前登記的主人（開場白頁：翻到第 N 則）。
    //   「送出一句話」：卡片按鈕 365 個裡幾乎都是 triggerSlash('/send 那句|/trigger')＝那句當成玩家說的話送出、馬上叫 AI 接著寫。
    //     2026-09-16 定「直接送出」：劇情播放中＝跟選項框打字送出同一件事（VN_Core.sendPlayerLine）；
    //     開場白頁（故事還沒開始）＝把那句填進啟程頁的第一句。其他指令（/echo 之類）不接。
    //   母頁有真的酒館助手（酒館版）就不裝，照舊。
    let _host = null;
    function setHost(h) { _host = h || null; }
    // 開場白頁有登記就是它；沒有就交給劇情播放器（用到時才找，不管誰先載入）
    const _vnHost = { send: (t) => { const V = win.VN_Core || window.VN_Core; return !!(V && V.sendPlayerLine && V.sendPlayerLine(t)); } };
    function getHost() { return _host || _vnHost; }
    function _tavernStandIn() {
        var P;
        try { P = window.parent; if (!P || P === window || P.TavernHelper) return; } catch (e) { return; }
        function host() { try { return (P.OS_CARD_REGEX && P.OS_CARD_REGEX.getHost()) || null; } catch (e) { return null; } }
        function done(v) { return Promise.resolve(v); }
        function select(n) { var h = host(); n = Number(n); if (h && h.select && n >= 0) { try { h.select(n); } catch (e) { } } }
        // 酒館斜線指令用「|」串好幾個：/send 那句|/trigger。只有指令開頭的 | 才算分隔，那句話裡的 | 不切。
        function runSlash(cmd) {
            var lines = [];
            String(cmd || '').split(/\|(?=\s*\/[A-Za-z])/).forEach(function (seg) {
                var m = seg.match(/^\s*\/([\w-]+)\s*([\s\S]*)$/);
                if (m && m[1].toLowerCase() === 'send' && m[2].trim()) lines.push(m[2].trim());
            });
            if (!lines.length) return done('');
            var h = host();
            if (h && h.send) { try { h.send(lines.join('\n')); } catch (e) { } }
            return done('');
        }
        var chat0 = null;
        function getChat0() {
            var h = host(); if (!h || !h.greetings) return null;
            var g = h.greetings(), c = h.current();
            if (!chat0 || chat0.__base !== c) chat0 = { mes: g[c] || '', swipes: g.slice(), swipe_id: c, name: h.charName(), is_user: false, __base: c };
            return chat0;
        }
        function applyChat0() { if (chat0 && chat0.swipe_id !== chat0.__base) select(chat0.swipe_id); return done(); }
        function hasMsg0(range) {
            if (range == null || range === '') return true;
            var s = String(range).trim();
            if (s === '0' || s === '-1') return true;
            var m = s.match(/^(-?\d+)\s*-\s*(-?\d+)$/);
            return !!(m && Number(m[1]) <= 0 && Number(m[2]) >= 0);
        }
        var api = {
            getChatMessages: function (range, opt) {
                var c = getChat0(); if (!c || !hasMsg0(range)) return [];
                var msg = { message_id: 0, name: c.name, role: 'assistant', is_hidden: false, message: c.mes, data: {}, extra: {} };
                if (opt && opt.include_swipe) { msg.swipe_id = c.swipe_id; msg.swipes = c.swipes.slice(); msg.swipes_data = c.swipes.map(function () { return {}; }); msg.swipes_info = c.swipes.map(function () { return {}; }); }
                return [msg];
            },
            setChatMessage: function (val, id, opt) { if (Number(id) === 0 && opt && opt.swipe_id != null) select(opt.swipe_id); return done(); },
            setChatMessages: function (arr) { (Array.isArray(arr) ? arr : [arr]).forEach(function (m) { if (m && Number(m.message_id) === 0 && m.swipe_id != null) select(m.swipe_id); }); return done(); },
            triggerSlash: runSlash,
            eventOn: function () { return { stop: function () { } }; },
            eventEmit: function () { return done(); },
            getVariables: function () { return {}; }
        };
        Object.keys(api).forEach(function (k) { if (typeof window[k] === 'undefined') window[k] = api[k]; });
        if (typeof window.TavernHelper === 'undefined') window.TavernHelper = api;
        if (typeof window.SillyTavern === 'undefined') {
            window.SillyTavern = {
                get chat() { var c = getChat0(); return c ? [c] : []; },
                saveChat: applyChat0, reloadCurrentChat: applyChat0,
                triggerSlash: api.triggerSlash,
                get name2() { var h = host(); return h ? h.charName() : ''; }
            };
        }
    }
    const _STANDIN_TAG = '<script>(' + _tavernStandIn.toString() + ')();<\/script>' +
        '<style>video,img,iframe,canvas{max-width:100%!important}video,img,iframe[width][height],canvas[width][height]{height:auto!important}' +
        'iframe[width][height]{aspect-ratio:attr(width type(<number>))/attr(height type(<number>))}</style>';
    function _withStandIn(doc) {
        if (/<head[^>]*>/i.test(doc)) return doc.replace(/<head[^>]*>/i, function (m) { return m + _STANDIN_TAG; });
        if (/<html[^>]*>/i.test(doc)) return doc.replace(/<html[^>]*>/i, function (m) { return m + '<head>' + _STANDIN_TAG + '</head>'; });
        return doc.replace(/^(\s*<!DOCTYPE[^>]*>)?/i, function (m) { return (m || '') + _STANDIN_TAG; });
    }

    // 整份 HTML 文件 → iframe（內嵌 <script>／外部字體要在自己的文件裡才跑得動，同酒館做法）
    //   開頭先放酒館助手替身（見上），卡片自己的腳本才找得到那些函式。
    //   不是整份文件的（一段 <div>／<style>）會直接塞進畫面：卡片作者的版型＋正文抓進來的字，過 AUI.safeHtml
    //   （照格式顯示、<img onerror>／onclick／javascript: 拿掉；酒館本身顯示正則結果也是先消毒再放）。
    function _wrapCard(html) {
        const c = _cleanCard(html);
        if (!_isFullDoc(c)) {
            const A = win.AUI || window.AUI;
            return (A && A.safeHtml) ? A.safeHtml(c) : c.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        }
        return '<iframe class="vn-regex-card" scrolling="no" srcdoc="' +
            _withStandIn(c).replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"></iframe>';
    }

    // ── 讀寫 ────────────────────────────────────────────────────
    async function _load() {
        if (_packs) return _packs;
        if (_loading) return _loading;
        _loading = (async () => {
            const out = {};
            try {
                const rows = (win.OS_DB && win.OS_DB.getAppDataByApp)
                    ? await win.OS_DB.getAppDataByApp(APP_ID) : [];
                (rows || []).forEach(r => {
                    const v = r && r.value;
                    if (v && v.worldId) out[v.worldId] = v;
                });
            } catch (e) { console.warn('[卡片正則] 讀取正則庫失敗', e); }
            _packs = out;
            _loading = null;
            return _packs;
        })();
        return _loading;
    }

    function _cardScripts(rawCard) {
        const d = (rawCard && (rawCard.data || rawCard)) || {};
        const raw = (d.extensions && d.extensions.regex_scripts) || [];
        return Array.isArray(raw) ? raw.map(_st2th).filter(s => s && s.find_regex) : [];
    }
    // 匯入前先看一眼：這張卡帶幾條美化正則、換出來的東西裡有沒有會跑的程式（給匯入時那句提醒用）
    function inspectCard(rawCard) {
        const list = _cardScripts(rawCard);
        const code = list.some(s => /<script\b|\son[a-z]+\s*=|javascript:/i.test(String(s.replace_string || '')));
        return { count: list.length, hasCode: code };
    }

    // 從原始卡片 JSON 抽正則存成一包。回存下來的條數（0＝這張卡沒帶正則）。
    //   opts.enabled === false：她匯入時選了「不載入任何程式」→ 照樣收下（開場白頁的「美化／原文」之後還能打開），只是先關著
    async function saveFromCard(worldId, cardName, rawCard, opts) {
        if (!worldId || !rawCard) return 0;
        const scripts = _cardScripts(rawCard);
        if (!scripts.length) return 0;
        const pack = {
            worldId: worldId,
            cardName: cardName || '',
            enabled: !(opts && opts.enabled === false),
            importedAt: Date.now(),
            scripts: scripts
        };
        if (!pack.scripts.length) return 0;
        try {
            await win.OS_DB.saveAppData(APP_ID, worldId, pack);
        } catch (e) { console.warn('[卡片正則] 存不下來', e); return 0; }
        if (!_packs) _packs = {};
        _packs[worldId] = pack;
        console.log('[卡片正則] 《' + (cardName || worldId) + '》收下 ' + pack.scripts.length + ' 條自帶正則');
        return pack.scripts.length;
    }

    async function getPack(worldId) { const p = await _load(); return (worldId && p[worldId]) || null; }

    async function _savePack(pack) {
        try { await win.OS_DB.saveAppData(APP_ID, pack.worldId, pack); } catch (e) { return false; }
        _packs[pack.worldId] = pack;
        return true;
    }
    async function setEnabled(worldId, on) {
        const pack = await getPack(worldId);
        return pack ? _savePack({ ...pack, enabled: !!on }) : false;
    }

    // 同一段＝原文中相同起訖。播放器等獨立區塊也能命中這一頁，但不會一起被關掉。
    // 停用的版型也要列出來。匯入的 id 可能重複或空白，用包內次序辨認。
    function openingStyles(text, worldId) {
        const pack = _packs?.[worldId];
        if (!text || !pack) return [];
        const spans = new Map();
        let group = [], longest = 0;
        pack.scripts.forEach((s, index) => {
            if (!_isCardType(s.replace_string)) return;
            const re = _toRegExp(s.find_regex, true);
            if (!re) return;
            const hits = re.global ? text.matchAll(re) : [re.exec(text)];
            for (const m of hits) {
                if (!m?.[0]) continue;
                const key = m.index + ':' + m[0].length;
                if (!spans.has(key)) spans.set(key, []);
                const same = spans.get(key);
                same.push({ index, enabled: s.enabled !== false, title: _panelTitle(s.replace_string, s.script_name, '') });
                if (same.length >= 2 && m[0].length > longest) {
                    group = same;
                    longest = m[0].length;
                }
            }
        });
        return group.map((s, i) => ({ ...s, title: s.title || '樣式 ' + (i + 1) }));
    }
    async function setOpeningStyle(worldId, text, index) {
        const pack = await getPack(worldId);
        const group = openingStyles(text, worldId);
        if (!group.some(s => s.index === index)) return false;
        const scripts = pack.scripts.slice();
        for (const s of group) scripts[s.index] = { ...scripts[s.index], enabled: s.index === index };
        return _savePack({ ...pack, enabled: true, scripts });
    }
    async function removePack(worldId) {
        const p = await _load();
        if (!worldId) return false;
        try { await win.OS_DB.saveAppData(APP_ID, worldId, { worldId: worldId, cardName: '', enabled: false, scripts: [] }); }
        catch (e) { return false; }
        delete p[worldId];
        return true;
    }

    function currentWorldId() {
        try { return localStorage.getItem('vn_current_world_id') || ''; } catch (e) { return ''; }
    }

    // ── 取用（同步）─────────────────────────────────────────────
    // VN 播放中間不能 await（loadScript→next() 是同步契約），所以一律吃記憶體那份。
    //   還沒讀過就回空並補讀一次，下一顆卡片就有了 —— 開播前 refresh() 會先跑，正常路徑不會空手。
    function scriptsFor(worldId) {
        if (!_packs) { _load(); return []; }
        const pack = _packs[worldId || currentWorldId()];
        if (!pack || pack.enabled === false || !Array.isArray(pack.scripts)) return [];
        return pack.scripts.filter(s => s && s.enabled !== false && s.find_regex);
    }

    // 這段區塊有沒有對應的「卡片型」正則？有就回渲染好的 HTML（整份文件已包成 iframe），沒有回 ''。
    function cardHtmlFor(blockText, worldId) {
        const text = String(blockText || '');
        if (!text) return '';
        for (const r of scriptsFor(worldId)) {
            if (!_isCardType(r.replace_string)) continue;
            const re = _toRegExp(r.find_regex, false);
            if (!re || !re.test(text)) continue;
            re.lastIndex = 0;
            return _wrapCard(text.replace(re, function () { return _expand(r.replace_string, arguments); }));
        }
        return '';
    }

    // 純文字型的顯示用正則（氣泡加代碼塊、隱藏思維鏈那類）：整段文字加工後回傳。
    //   卡片型不走這裡 —— 那是要彈出來的面板，交給 cardHtmlFor / renderRichHtml。
    function applyText(text, worldId) {
        let out = String(text || '');
        if (!out) return out;
        for (const r of scriptsFor(worldId)) {
            if (_isCardType(r.replace_string)) continue;
            if (r.source && r.source.ai_output === false) continue;
            if (r.destination && r.destination.display === false) continue;
            const re = _toRegExp(r.find_regex, true);
            if (!re) continue;
            try { out = out.replace(re, function () { return _expand(r.replace_string, arguments); }); } catch (e) {}
        }
        return out;
    }

    // 一段原文 → 可以直接塞進 innerHTML 的美化結果（開場白預覽用）。
    //   worldId 一定要傳：預覽是在「還沒踏進去」的時候看的，vn_current_world_id 還停在上一本書。
    //   順序：卡片型先抽走換成佔位符（免得後面的純文字加工／轉義動到那份 HTML）
    //        → 純文字型加工 → 轉義 → 佔位符換回真正的卡片。
    function renderRichHtml(text, escFn, worldId) {
        const esc = escFn || ((s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
        let out = String(text || '');
        if (!out) return '';
        const cards = [];
        for (const r of scriptsFor(worldId)) {
            if (!_isCardType(r.replace_string)) continue;
            const re = _toRegExp(r.find_regex, true);
            if (!re) continue;
            try {
                out = out.replace(re, function () {
                    if (arguments[0].includes('\u0000CARD')) return arguments[0];
                    cards.push(_wrapCard(_expand(r.replace_string, arguments)));
                    return '\u0000CARD' + (cards.length - 1) + '\u0000';
                });
            } catch (e) {}
        }
        out = applyText(out, worldId);
        out = esc(out);
        // 佔位符用 U+0000 包起來：那個字元不會出現在正文，也不會被 HTML 轉義動到
        out = out.replace(/\u0000CARD(\d+)\u0000/g, (m0, i) => cards[+i] || '');
        return out;
    }

    // 分頁名：先問卡片自己的 <title>（跟酒館資訊中心同一條規則），沒有才退正則的名字。
    //   正則名常是作者的簽名／防盜聲明（「✦某某社·By某某，此卡禁止出售✦」），整串塞進分頁列會擠爆 →
    //   剝掉裝飾符號、取「·」後面那段（多半才是這張面板真正的名字），再限長。
    function _panelTitle(rawHtml, scriptName, fallback = '自定義面板') {
        const m = String(rawHtml || '').match(/<title>([\s\S]*?)<\/title>/i);
        let t = (m && m[1].trim()) || '';
        if (!t) {
            t = String(scriptName || '').replace(/[✦★☆◆■●※【】《》\[\]]/g, '').trim();
            if (t.indexOf('·') >= 0) t = t.split('·').pop().trim();
        }
        t = t.replace(/\s+/g, ' ').trim();
        if (!t) return fallback;
        return t.length > 12 ? t.slice(0, 11) + '…' : t;
    }

    // 一段原文 → 這段裡「所有卡片型面板」，一張一筆、各自帶名字（資料中心那種一個面板一個分頁的用法）。
    //   跟 renderRichHtml 的差別：那支是把面板嵌回正文裡連著讀；這支是把面板一張張拆出來單獨陳列。
    //   名字取卡片自己的 <title>（跟酒館資訊中心同一條規則），沒有就退正則的名字。
    function cardsIn(text, worldId) {
        let src = String(text || '');
        const cards = [];
        if (!src) return [];
        // 🚨 一定要「邊比對邊把命中的段落換成佔位符」（同 renderRichHtml），不能每條規則都拿原文重比：
        //    卡片常有兩條規則盯同一個區塊（例：<播放器> 一條出播放器、另一條把非最新樓折疊起來），
        //    在酒館是前一條先把那段吃掉、後一條就比不中；拿原文各比一次的話兩條都中＝同一個東西出兩張面板。
        for (const r of scriptsFor(worldId)) {
            if (!_isCardType(r.replace_string)) continue;
            const re = _toRegExp(r.find_regex, true);
            if (!re) continue;
            try {
                src = src.replace(re, function () {
                    const raw = _cleanCard(_expand(r.replace_string, arguments));
                    cards.push({ title: _panelTitle(raw, r.script_name), html: _wrapCard(raw) });
                    return '\u0000CARD' + (cards.length - 1) + '\u0000';
                });
            } catch (e) {}
        }
        // 佔位符在文中的位置＝面板在劇情裡的先後 → 分頁順序照劇情走，不是照正則清單的順序
        const order = [];
        src.replace(/\u0000CARD(\d+)\u0000/g, (m0, i, off) => { order.push({ i: +i, off: off }); return m0; });
        order.sort((a, b) => a.off - b.off);
        const out = order.map(o => cards[o.i]).filter(Boolean);
        // 同一條規則一章命中好幾次（播放器那類帶 /g 的）→ 分頁名會重複，補序號才分得出誰是誰
        const seen = Object.create(null);
        return out.map(c => {
            seen[c.title] = (seen[c.title] || 0) + 1;
            return { title: seen[c.title] > 1 ? c.title + ' ' + seen[c.title] : c.title, html: c.html };
        });
    }

    // ── 📐 卡片面板(iframe)照內容撐高 ──────────────────────────────
    //   iframe 沒有自然高度，不撐就是預設 150px。兩個一定要處理的坑：
    //   ① 卡片的面板常做成 <details>，預設是收起來的 → 量到的只有標題那一條(110px)，
    //      畫面上看起來就是「面板被切掉」。預覽是要給人看內容的，載入時先展開。
    //   ② 高度不是量一次就算了：切分頁、換配色、使用者自己收合，內容隨時在變 →
    //      掛 ResizeObserver 跟著改，不然一動就爆版或留一大塊空白。
    function fitCardFrames(root, opts) {
        opts = opts || {};
        if (!root || !root.querySelectorAll) return;
        // 片段不經 iframe。固定寬的那一層一起縮，背景、頁碼、按鈕保留同一座標系。
        const fragments = root.matches?.('.wgs-gtext, #vn-dom-block-body')
            ? Array.from(root.children).filter(el => el.matches('div,section,article,main,figure,table,details'))
            : [];
        const fitFragments = () => {
            const width = root.clientWidth;
            if (!width) return;
            for (const el of fragments) {
                el.style.zoom = '';
                const css = root.ownerDocument.defaultView.getComputedStyle(el);
                const margins = (parseFloat(css.marginLeft) || 0) + (parseFloat(css.marginRight) || 0);
                const need = Math.max(el.offsetWidth, el.scrollWidth) + margins;
                if (need > width + 0.5) el.style.zoom = width / need;
            }
        };
        root._crFragments?.disconnect();
        if (fragments.length) {
            fitFragments();
            root._crFragments = new ResizeObserver(fitFragments);
            root._crFragments.observe(root);
            fragments.forEach(el => root._crFragments.observe(el));
        }
        root.querySelectorAll('iframe.vn-regex-card').forEach(fr => {
            if (fr._crFitted) return;   // 同一個 frame 只掛一次
            fr._crFitted = true;
            // 以外層閱讀區當基準。不能用上次撐出的高度當下一次的 vh，否則會一直長或一直縮。
            // zoom 會一起改變排版佔位和點擊範圍，width:100% 的內頁也因此得到足夠的排版寬度。
            const fit = () => {
                const fd = fr.contentDocument, b = fd?.body;
                if (!b || !fr.isConnected || !fr.clientWidth) return;
                const css = fd.defaultView.getComputedStyle(b);
                const px = v => parseFloat(v) || 0;
                const outer = root.ownerDocument.defaultView;
                const frameCss = outer.getComputedStyle(fr);
                // 劇情容器是依內容縮短的 flex 子項。以上一層扣掉內距和提示列，避免拿收合後的高度反推。
                let room = outer.innerHeight;
                if (root.classList.contains('wgs-gtext')) room = root.clientHeight;
                if (root.id === 'vn-dom-block-body') {
                    const parentCss = outer.getComputedStyle(root.parentElement);
                    room = root.parentElement.clientHeight - px(parentCss.paddingTop) - px(parentCss.paddingBottom) - 60;
                }
                room -= px(frameCss.marginTop) + px(frameCss.marginBottom);
                if (room <= 0) return;
                fr.style.zoom = '';
                const width = fr.clientWidth;
                let need = Math.max(width, fd.documentElement.scrollWidth, b.scrollWidth);
                for (const el of b.children) need = Math.max(need, el.offsetWidth || 0);
                let scale = width / need;
                if (scale < 1) fr.style.zoom = scale;
                const viewport = Math.floor(room / scale);
                fr.style.height = viewport + 'px';
                let bottom = 0, flow = false, pinned = false;
                for (const child of b.children) {
                    const r = child.getBoundingClientRect();
                    if (!r.height) continue;
                    const pos = fd.defaultView.getComputedStyle(child).position;
                    if (pos === 'fixed' || pos === 'absolute') pinned = true;
                    else flow = true;
                    bottom = Math.max(bottom, r.bottom);
                }
                const full = (pinned && !flow) || (css.overflowY === 'hidden' && Math.abs(b.offsetHeight - viewport) <= 1);
                let h = Math.ceil(bottom + px(css.paddingBottom) + px(css.marginBottom)) || b.scrollHeight;
                if (full) {
                    h = Math.max(h, viewport);
                    scale = Math.min(scale, room / h);
                    if (scale < 1) fr.style.zoom = scale;
                }
                if (h > 0) fr.style.height = h + 'px';
            };
            const ready = () => {
                try {
                    const fd = fr.contentDocument;
                    if (!fd?.body || fd.URL === 'about:blank' || fr._crReady === fd) return;
                    fr._crReady = fd;
                    if (opts.openDetails !== false) {
                        fd.querySelectorAll('details:not([open])').forEach(d => d.setAttribute('open', 'true'));
                    }
                    const RO = fr.contentWindow && fr.contentWindow.ResizeObserver;
                    if (RO && fd && fd.body) {
                        const ro = new RO(fit);
                        const observe = () => {
                            ro.disconnect();
                            ro.observe(root);
                            ro.observe(fd.body);
                            for (const el of fd.body.children) ro.observe(el);
                        };
                        observe();
                        new fr.contentWindow.MutationObserver(observe).observe(fd.body, { childList: true });
                        fr.contentWindow.addEventListener('pagehide', () => ro.disconnect(), { once: true });
                    }
                    // <details> 的 toggle 不冒泡 → 用捕獲期接
                    if (fd) fd.addEventListener('toggle', fit, true);
                } catch (e) {}
                fit();
            };
            fr.addEventListener('load', ready);
            // srcdoc 有可能在掛 listener 之前就載完了
            try { if (fr.contentDocument && fr.contentDocument.readyState === 'complete') ready(); } catch (e) {}
        });
    }

    // ── 🔇 停掉一段畫面裡「卡片自帶的 BGM」──────────────────────────
    //   角色卡的音樂面板＝<audio autoplay loop> ＋ 一段自己會 .play() 的腳本，整份包在 srcdoc iframe 裡。
    //   soft（預設）：暫停＋倒帶＋靜音＋拔掉 autoplay。面板還要留在畫面上給人看，但不准出聲。
    //   hard：連 iframe 一起拆掉。腳本是「載完、抓完網址」才 .play() 的，暫停一次擋不住晚一步才響的那種；
    //         把 iframe 的 document 整個銷毀才是真的停 —— 離開那一頁時一律用 hard。
    //   🚨 移除播放中的 <audio> 不保證會停（detached 仍會續播）→ 一定先 pause 再移除。
    function stopMedia(root, hard) {
        if (!root || !root.querySelectorAll) return;
        if (hard) { root._crFragments?.disconnect(); root._crFragments = null; }
        const stop = (m) => { try { m.pause(); m.currentTime = 0; m.muted = true; m.removeAttribute('autoplay'); } catch (e) {} };
        try {
            root.querySelectorAll('audio, video').forEach(stop);
            root.querySelectorAll('iframe').forEach(f => {
                // srcdoc 的 iframe 跟母文件同源，進得去
                try {
                    const idoc = f.contentWindow && f.contentWindow.document;
                    if (idoc) idoc.querySelectorAll('audio, video').forEach(stop);
                } catch (e) {}
                if (hard) {
                    try { f.removeAttribute('srcdoc'); f.removeAttribute('src'); } catch (e) {}
                    try { f.remove(); } catch (e) {}
                }
            });
            if (hard) root.querySelectorAll('audio, video').forEach(m => { try { m.remove(); } catch (e) {} });
        } catch (e) { console.warn('[卡片正則] 停掉自帶 BGM 失敗', e); }
    }

    async function refresh() { _packs = null; _loading = null; return await _load(); }

    win.OS_CARD_REGEX = window.OS_CARD_REGEX = {
        saveFromCard, inspectCard, getPack, setEnabled, openingStyles, setOpeningStyle, removePack, refresh,
        currentWorldId, scriptsFor, cardHtmlFor, cardsIn, applyText, renderRichHtml, stopMedia, fitCardFrames,
        setHost, getHost
    };

    // 開機先把庫讀進記憶體：VN 播放中間是同步取用，臨時才讀就來不及。
    _load();
})();
