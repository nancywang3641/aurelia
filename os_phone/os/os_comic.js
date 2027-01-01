// ----------------------------------------------------------------
// [檔案] os_comic.js — 劇情插圖的「漫畫頁」格式（設置 → 圖片 → 插圖設定 →「插圖格式」）
// 職責：rule()＝給副模型的漫畫規則；build()＝副模型回的分格資料 → 一條字串；parse()＝生圖前把字串拆回底詞、分開寫的人物、對白。
// 為什麼是一條字串：快取鍵、相簿、重生、回放、登記出場角色全部照「插圖那句提示詞」認，格式多一種就多好幾個地方要改。
//   字串長這樣：comic_page § 整頁和每格的描述 § @x,y 人物 § @x,y 人物 § Text: 對白 ¶ 對白
// 分工：副模型只寫「幾格、每格多寬、誰在做什麼、說什麼」；格子的位置、人物座標由這裡算（讓模型自己寫座標和版面很容易前後對不上）。
// 誰用：rpg/state_runtime.js（搭便車、獨立插圖兩條路都走 build）、os_image_manager.js（_genNovelAI 走 parse；別家接口走 flat）。
// 依據：NAI 官方——對白放 base 最後的 Text:、兩句之間空一行、no text 會讓短句不見；人物各一段、人數寫在 base。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const MARK = 'comic_page', SEP = ' § ', NL = ' ¶ ';
    const MAX_PANELS = 5, MAX_WHO = 2, MAX_LINES = 6, MAX_SAY = 24;
    const STYLE = 'comic, manga page, multiple panels, full color, clean lineart, speech bubble, text, chinese text';

    const str = v => String(v == null ? '' : v).replace(/[§¶]/g, ' ').replace(/\s+/g, ' ').trim();
    const arr = v => Array.isArray(v) ? v : (v == null || v === '' ? [] : [v]);
    const ORD = ['top', 'second', 'third', 'fourth', 'fifth'];

    function cfg() { try { return (JSON.parse(localStorage.getItem('os_image_config') || '{}').sceneGen) || {}; } catch (e) { return {}; } }
    const on = () => cfg().format === 'comic';
    const is = s => String(s || '').indexOf(MARK + SEP.trimEnd()) >= 0;

    // ── 給副模型的規則（取代單張插圖的規範；定位、角色代號那兩段照舊由呼叫端接在後面）──
    //   noCode＝這輪沒給角色代號（關了角色名佔位）：id 直接寫英文外觀
    function rule(noCode) {
        return `這一輪的插圖畫成「一頁漫畫」：只輸出 1 張，把本輪最有戲的一小段拆成 2～4 格。
- 挑連續、看得懂前因後果的一段（例：發現 → 反應 → 動作），不要把整章塞進一頁。
- 每張都要標 "rating"（放在 after_paragraph 旁邊）：整頁只要有一格露骨或裸露就寫 "nsfw"，其他寫 "sfw"。
- 每格只做一件事、最多 2 個人；有一格拉近拍臉或手，有一格拍出地點，不要每格都一樣遠。
- "width"：這格占整排寫 "wide"，占半排寫 "half"。half 要連著兩格才排得成一排。
- "shot"：英文，這格的鏡頭和地點、光線、重要物件（close-up, from above, wide shot…）。不要寫人物長相。
- "who"：這格畫到的人。${noCode ? '"id" 寫他的英文外觀（髮色、眼色、體型），同一個人每格照抄同一串，不要寫名字。' : '"id" 已登記角色寫 ##代號##；沒登記的人寫英文外觀。'}"sex" 寫 boy／girl／other。"act" 英文，只寫他在這格的動作、表情、這時的穿著。同一個人出現在幾格就寫幾次。
- "say"：這格說出口的話，照原文語言，挑最關鍵的短句，"id" 跟 who 裡那個人寫一樣，每句最多 ${MAX_SAY} 個字，整頁最多 ${MAX_LINES} 句；沒人說話就不寫。旁白和心聲不要放進來。
- "sfx"：這格的音效字，最多 1 個，沒有就不寫。`;
    }
    // 接在最後面：前面共用的角色說明叫模型「沒登記的人自己寫完整外觀」，主角是例外，要放後面才壓得過
    const LAST = '\n- 例外：主角（玩家自己）沒有登記外觀時，不要替他編長相，"id" 只寫 protagonist，只拍背影、手或剪影。';
    const FORMAT = '{ "scenes": [ { "after_paragraph": 6, "rating": "sfw", "comic": { "panels": [ { "width": "wide", "shot": "wide shot, rainy street at night, neon signs", "who": [ { "id": "##C1##", "sex": "boy", "act": "from behind, standing under the eaves" } ] }, { "width": "half", "shot": "close-up, warm light", "who": [ { "id": "##C2##", "sex": "girl", "act": "looking back over her shoulder, surprised" } ], "say": [ { "id": "##C2##", "text": "你怎麼在這？" } ] }, { "width": "half", "shot": "close-up of a hand holding out an umbrella", "who": [ { "id": "##C1##", "sex": "boy", "act": "holding out an umbrella" } ], "say": [ { "id": "##C1##", "text": "路過。" } ] } ] } } ] }';

    const format = noCode => noCode ? FORMAT.replace(/##C1##/g, 'short black hair, grey eyes, tall').replace(/##C2##/g, 'long brown hair, amber eyes, slender') : FORMAT;

    // ── 排版：wide 一排一格、half 兩格一排（落單的 half 當 wide）→ 每格的位置（0～1）──
    function layout(panels) {
        const rows = []; let half = null;
        panels.forEach((p, i) => {
            if (/half|半/i.test(String(p.width || ''))) { if (half) { half.push(i); half = null; } else { half = [i]; rows.push(half); } }
            else { half = null; rows.push([i]); }
        });
        const box = [];
        rows.forEach((r, y) => r.forEach((i, x) => { box[i] = { row: y, rows: rows.length, x0: x / r.length, x1: (x + 1) / r.length, y0: y / rows.length, y1: (y + 1) / rows.length, n: r.length }; }));
        return { rows: rows.length, box };
    }
    const where = b => { const v = b.rows === 1 ? '' : b.row === 0 ? 'top' : b.row === b.rows - 1 ? 'bottom' : b.rows === 3 ? 'middle' : ORD[b.row] + ' row'; return b.n === 1 ? 'a wide panel across the ' + (v || 'page') : 'the ' + (v ? v + ' ' : '') + (b.x0 === 0 ? 'left' : 'right') + ' panel'; };

    // 角色外觀多半是頭像詞：人數、取景、背景、品質詞對一格漫畫是雜訊，留長相和衣服
    const DROP = /^(\d+\+?\s*(boys?|girls?|others?|men|women)|solo(\s+focus)?|portrait|bust[\s_-]?shot|upper[\s_-]?body|lower[\s_-]?body|full[\s_-]?body|cowboy[\s_-]?shot|head\s?shot|close[\s_-]?up|looking at viewer|facing viewer|front view|standing|straight[\s_-]?on|(simple|white|plain|grey|gray|blurred?|indoor|outdoor|gradient|transparent|no)[\w\s_-]*background|masterpiece|best quality|amazing quality|very aesthetic|absurdres|highres|no text|[\w\s]*expression|smile|light smile|smirk|grin|blush)$/i;
    const bare = t => t.replace(/^[\s({\[]+|[\s)}\]]+$/g, '').replace(/^-?\d*\.?\d+::|::$/g, '').replace(/:\d*\.?\d+$/, '').replace(/_/g, ' ').trim();
    const look = s => str(s).split(',').map(t => t.trim()).filter(t => t && !DROP.test(bare(t))).join(', ');
    const sexOf = (w, raw) => { const s = String(w.sex || '').toLowerCase(); if (/^(girl|female|woman|f)/.test(s)) return 'girl'; if (/^(boy|male|man|m)/.test(s)) return 'boy'; if (/\b1?girl|\bwoman\b|\bfemale\b/i.test(raw)) return 'girl'; if (/\b1?boy|\bman\b|\bmale\b/i.test(raw)) return 'boy'; return 'other'; };

    // 代號認人：##C1##、## c1 ## 算同一個
    const key = v => String(v == null ? '' : v).replace(/#/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    // 副模型交來的格子先整理成一種樣子（who、say 可能是單一物件或字串）；沒有鏡頭、沒有人、沒有話的空格子丟掉
    function clean(comic) {
        return arr(comic && comic.panels).filter(p => p && typeof p === 'object').map(p => ({
            width: p.width, shot: str(p.shot), sfx: str(Array.isArray(p.sfx) ? p.sfx[0] : p.sfx).slice(0, 12),
            who: arr(p.who).map(w => typeof w === 'string' ? { id: w } : w).filter(w => w && (str(w.id) || str(w.act))).slice(0, MAX_WHO),
            say: arr(p.say).map(q => typeof q === 'string' ? { text: q } : q).filter(q => q && str(q.text)).map(q => ({ id: str(q.id), text: str(q.text).replace(/^[「『“"]+|[」』”"]+$/g, '').slice(0, MAX_SAY + 6) })),
        })).filter(p => p.shot || p.who.length || p.say.length).slice(0, MAX_PANELS);
    }
    const ids = comic => clean(comic).map(p => p.who.map(w => String(w.id || '')).join(' ')).join(' ');   // 這頁畫到誰（登記參考圖用）
    // 泡泡是誰的：同一格兩個人時要講左右，不然兩人的台詞對調也看不出來
    function owners(said, who, at) {
        const side = i => who.length < 2 ? 'the character' : i === 0 ? 'the character on the left' : 'the character on the right';
        const by = said.map(q => { const i = at(q); return i >= 0 ? side(i) : i === -2 ? 'someone outside the panel' : ''; });
        if (who.length < 2 && by.every(t => t === 'the character' || !t)) return '';
        return said.length === 1 ? (by[0] ? ' spoken by ' + by[0] : '') : by.every(Boolean) ? ', in reading order spoken by ' + by.join(', then ') : '';
    }

    // 副模型的分格資料 → 一條字串；expand(代號) 回外觀（每次都給完整的：每格的人是各自獨立的一段）。讀不出格子回 ''
    function build(comic, expand) {
        const panels = clean(comic); if (!panels.length) return '';
        const L = layout(panels), folk = [], lines = [], desc = [], ppl = {};
        panels.forEach((p, i) => {
            const b = L.box[i], who = p.who;
            const used = p.say.slice(0, Math.max(0, MAX_LINES - lines.length)); used.forEach(q => lines.push(q.text));
            const sfx = p.sfx, at = where(b), faces = who.map(w => key(expand ? expand(String(w.id || '')) : w.id));
            // 這句是這格第幾個人說的：代號、名字混著寫就比展開後的外觀；登記過、但不在這格的人＝-2（畫面外）；認不出來＝只有一個人就算他的
            const at2 = q => { const k = key(q.id), f = key(expand && q.id ? expand(q.id) : q.id); let i = who.findIndex(w => k && key(w.id) === k); if (i < 0) i = faces.findIndex(t => f && t === f); return i >= 0 ? i : (k && f !== k) ? -2 : who.length === 1 ? 0 : -1; };
            desc.push('Panel ' + (i + 1) + ' is ' + at + ': ' + (p.shot.replace(/[.\s]+$/, '') || 'the scene') + (who.length ? '' : ', no humans') + (used.length ? ', with ' + (used.length > 1 ? used.length + ' speech bubbles' : 'one speech bubble') + ' inside panel ' + (i + 1) + owners(used, who, at2) : ', no speech bubble') + '.' + (sfx ? ' Free-standing hand-drawn sound effect text "' + sfx + '" in panel ' + (i + 1) + '.' : ''));
            who.forEach((w, k) => {
                const raw = String(w.id || ''), full = expand ? String(expand(raw) || '') : raw, sex = sexOf(w, full); ppl[key(full) || 'anon' + k] = sex;   // 照展開後的外觀算人數：代號和名字混著寫還是同一個人；沒寫 id 的照同格第幾個算
                const mine = used.some(q => at2(q) === k);
                const x = b.x0 + (b.x1 - b.x0) * ((k + 1) / (who.length + 1)), y = (b.y0 + b.y1) / 2;
                folk.push('@' + x.toFixed(2) + ',' + y.toFixed(2) + ' ' + [sex, 'in panel ' + (i + 1), look(full), str(w.act), mine ? 'speech bubble' : ''].filter(Boolean).join(', '));
            });
        });
        const n = { boy: 0, girl: 0, other: 0 }; Object.keys(ppl).forEach(k => { n[ppl[k]]++; });
        const count = Object.keys(n).filter(k => n[k]).map(k => n[k] + k + (n[k] > 1 ? 's' : '')).join(', ');
        const base = [STYLE, count].filter(Boolean).join(', ') + '. A portrait comic page with ' + panels.length + ' panels in ' + L.rows + ' row' + (L.rows > 1 ? 's' : '') + ', clear panel borders and gutters, read left to right, then top to bottom. ' + desc.join(' ')
            + (lines.length ? ' Every speech bubble stays completely inside its own panel, next to the speaker, never crossing a panel border.' : '');   // 沒講清楚泡泡在第幾格，台詞常畫到隔壁格去
        return [MARK, base].concat(folk, lines.length ? ['Text: ' + lines.join(NL)] : []).join(SEP);
    }

    // 生圖前拆回來。標記前面可能已經被接上畫風底詞（_applyUse）→ 一起併回底詞最前面
    function parse(s) {
        s = String(s || ''); const i = s.indexOf(MARK + SEP.trimEnd()); if (i < 0) return null;
        const head = s.slice(0, i).replace(/[\s,]+$/, ''), seg = s.slice(i + MARK.length).split('§').map(t => t.trim()).filter(Boolean), chars = []; let base = '', text = [];
        seg.forEach(t => {
            const m = t.match(/^@\s*([\d.]+)\s*,\s*([\d.]+)\s+([\s\S]+)$/);
            if (m) chars.push({ p: m[3].trim(), n: '', x: Math.max(0.1, Math.min(0.9, +m[1])), y: Math.max(0.1, Math.min(0.9, +m[2])) });
            else if (/^Text:/i.test(t)) text = t.replace(/^Text:/i, '').split('¶').map(q => q.trim()).filter(Boolean);
            else base = base ? base + ' ' + t : t;
        });
        return { head, base, chars, text };
    }
    // 底詞、負詞裡會把分格和字擋掉的那些（4koma、multiple views、no text…）
    const KILL = /^(no text|text|english text|chinese text|(\d|multiple |yon)?-?koma|comic|manga|multiple panels|multiple views|(large )?variant set|speech bubble|dialogue( box)?|negative space|blank page|border|framed)$/i;
    const allow = s => String(s || '').split(/([,\n])/).filter((t, i) => i % 2 || !KILL.test(bare(t))).join('').replace(/([,\n]\s*){2,}/g, ', ').replace(/^[\s,]+|[\s,]+$/g, '');
    // 不會分開收人物的接口（GPT、Nano、ComfyUI）：攤成一段看得懂的描述
    //   wash＝拿掉 (詞:1.2) 權重的那支（只有讀句子的接口要）；只洗描述，台詞一個字都不動
    function flat(s, wash) { const q = parse(s), w = wash || (t => t); if (!q) return s; const h = w(allow(q.head)); return [h && h + ',', w(q.base), q.chars.map(c => 'Character ' + w(c.p).replace(/^(boy|girl|other),\s*/, (m, g) => '(' + g + ') ') + '.').join(' '), q.text.length ? 'Speech bubble text, in reading order: ' + q.text.map(t => '「' + t + '」').join(' ') : ''].filter(Boolean).join(' '); }

    const api = { on, is, rule, FORMAT, format, LAST, ids, build, parse, allow, flat, layout, SIZE: { width: 832, height: 1216 } };
    window.OS_COMIC = api;
    try { win.OS_COMIC = api; } catch (e) {}
})();
