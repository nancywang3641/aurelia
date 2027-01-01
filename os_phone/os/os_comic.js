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
    const MAX_PANELS = 5, MAX_LINES = 6, MAX_SAY = 24;
    const STYLE = 'comic, manga page, multiple panels, full color, clean lineart, speech bubble, text, chinese text';

    const str = v => String(v == null ? '' : v).replace(/[§¶]/g, ' ').replace(/\s+/g, ' ').trim();
    const arr = v => Array.isArray(v) ? v : (v == null || v === '' ? [] : [v]);
    const ORD = ['top', 'second', 'third', 'fourth', 'fifth'];

    function cfg() { try { return (JSON.parse(localStorage.getItem('os_image_config') || '{}').sceneGen) || {}; } catch (e) { return {}; } }
    const on = () => cfg().format === 'comic';
    const is = s => String(s || '').indexOf(MARK + SEP.trimEnd()) >= 0;

    // ── 給副模型的規則（取代單張插圖的規範；定位、角色代號那兩段照舊由呼叫端接在後面）──
    function rule() {
        return `這一輪的插圖畫成「一頁漫畫」：只輸出 1 張，把本輪最有戲的一小段拆成 2～4 格。
- 挑連續、看得懂前因後果的一段（例：發現 → 反應 → 動作），不要把整章塞進一頁。
- 每格只做一件事、最多 2 個人；有一格拉近拍臉或手，有一格拍出地點，不要每格都一樣遠。
- "width"：這格占整排寫 "wide"，占半排寫 "half"。half 要連著兩格才排得成一排。
- "shot"：英文，這格的鏡頭和地點、光線、重要物件（close-up, from above, wide shot…）。不要寫人物長相。
- "who"：這格畫到的人。"id" 已登記角色寫 ##代號##；沒登記的人寫英文外觀。"sex" 寫 boy／girl／other。"act" 英文，只寫他在這格的動作、表情、這時的穿著。同一個人出現在幾格就寫幾次。
- "say"：這格說出口的話，照原文語言，挑最關鍵的短句，每句最多 ${MAX_SAY} 個字，整頁最多 ${MAX_LINES} 句；沒人說話就不寫。旁白和心聲不要放進來。
- "sfx"：這格的音效字，最多 1 個，沒有就不寫。
- 主角沒有登記外觀時，只拍他的背影、手或剪影，不要自己編長相。`;
    }
    const FORMAT = '{ "scenes": [ { "after_paragraph": 6, "rating": "sfw", "comic": { "panels": [ { "width": "wide", "shot": "wide shot, rainy street at night, neon signs", "who": [ { "id": "##C1##", "sex": "boy", "act": "from behind, standing under the eaves" } ] }, { "width": "half", "shot": "close-up, warm light", "who": [ { "id": "##C2##", "sex": "girl", "act": "looking back over her shoulder, surprised" } ], "say": [ { "id": "##C2##", "text": "你怎麼在這？" } ] }, { "width": "half", "shot": "close-up of a hand holding out an umbrella", "who": [ { "id": "##C1##", "sex": "boy", "act": "holding out an umbrella" } ], "say": [ { "id": "##C1##", "text": "路過。" } ] } ] } } ] }';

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

    // 副模型的分格資料 → 一條字串；expand(代號) 回外觀（每次都給完整的：每格的人是各自獨立的一段）。讀不出格子回 ''
    function build(comic, expand) {
        const panels = arr(comic && comic.panels).filter(p => p && typeof p === 'object').slice(0, MAX_PANELS); if (!panels.length) return '';
        const L = layout(panels), folk = [], lines = [], desc = [], ids = {};
        panels.forEach((p, i) => {
            const b = L.box[i], who = arr(p.who).map(w => typeof w === 'string' ? { id: w } : w).filter(w => w && (w.id || w.act)).slice(0, 3);
            const say = arr(p.say).map(q => typeof q === 'string' ? { text: q } : q).filter(q => q && str(q.text)).map(q => ({ id: str(q.id), text: str(q.text).replace(/^[「『“"]+|[」』”"]+$/g, '').slice(0, MAX_SAY + 6) }));
            const used = say.slice(0, Math.max(0, MAX_LINES - lines.length)); used.forEach(q => lines.push(q.text));
            const sfx = str(Array.isArray(p.sfx) ? p.sfx[0] : p.sfx).slice(0, 12), at = where(b);
            desc.push('Panel ' + (i + 1) + ' is ' + at + ': ' + (str(p.shot).replace(/[.\s]+$/, '') || 'the scene') + (who.length ? '' : ', no humans') + (used.length ? ', with ' + (used.length > 1 ? used.length + ' speech bubbles' : 'a speech bubble') : ', no speech bubble') + '.' + (sfx ? ' Free-standing hand-drawn sound effect text "' + sfx + '" in panel ' + (i + 1) + '.' : ''));
            who.forEach((w, k) => {
                const raw = String(w.id || ''), full = expand ? String(expand(raw) || '') : raw, sex = sexOf(w, full); ids[raw.replace(/#/g, '').trim().toLowerCase() || full] = sex;
                const mine = used.filter(q => q.id && q.id === str(w.id)).length || (used.length && who.length === 1 ? used.length : 0);
                const x = b.x0 + (b.x1 - b.x0) * ((k + 1) / (who.length + 1)), y = (b.y0 + b.y1) / 2;
                folk.push('@' + x.toFixed(2) + ',' + y.toFixed(2) + ' ' + [sex, 'in panel ' + (i + 1), look(full), str(w.act), mine ? 'speech bubble' : ''].filter(Boolean).join(', '));
            });
        });
        const n = { boy: 0, girl: 0, other: 0 }; Object.keys(ids).forEach(k => { n[ids[k]]++; });
        const count = Object.keys(n).filter(k => n[k]).map(k => n[k] + k + (n[k] > 1 ? 's' : '')).join(', ');
        const base = [STYLE, count].filter(Boolean).join(', ') + '. A portrait comic page with ' + panels.length + ' panels in ' + L.rows + ' row' + (L.rows > 1 ? 's' : '') + ', clear panel borders and gutters, read left to right, then top to bottom. ' + desc.join(' ');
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
    function flat(s) { const q = parse(s); if (!q) return s; return [q.head, q.base, q.chars.map(c => 'Character ' + c.p.replace(/^(boy|girl|other),\s*/, (m, g) => '(' + g + ') ') + '.').join(' '), q.text.length ? 'Speech bubble text, in reading order: ' + q.text.map(t => '「' + t + '」').join(' ') : ''].filter(Boolean).join(' '); }

    const api = { on, is, rule, FORMAT, build, parse, allow, flat, layout, SIZE: { width: 832, height: 1216 } };
    window.OS_COMIC = api;
    try { win.OS_COMIC = api; } catch (e) {}
})();
