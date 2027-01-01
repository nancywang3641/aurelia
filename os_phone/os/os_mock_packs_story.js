// ----------------------------------------------------------------
// [檔案] os_mock_packs_story.js（測試模式的內建假回覆包：劇情）
//   只有選「自動骰預設文本」才由 os_mock.js 的 ensurePacks 載進來，不登記進 index.js／index.html。
//   每件任務對到的呼叫端和解析：
//     story      → vn_story/vn_generator.js generateStory、vn_core.js _sendChoiceAndContinue（含「續寫截斷」那通，同一個呼叫）：
//                  先過 VN_Generator.checkReply（要 <content>…</content>），再 VN_Core.loadScript（<content> 正文、<branches> 選項、<os_status> 狀態欄）
//     summary    → vn_story/vn_summary.js（網頁版大總結，OS_STORY_TOOLS.validateSummary）、os_story_tools.js recompressSummary（_splitSummarySections 切【區塊】）
//     extract    → rpg/state_runtime.js callSecondary（extractJSON：updates／memories／scenes／recall_next／npc_files／npc_pasts／threads／plan_log／check／faces，
//                  帶導演便車時 JSON 後面接《導演稿開始》…《導演稿結束》）、os_vector_engine.js _extractMemories（陣列，或帶導演／線索時是物件）、
//                  rpg/npc_dossier.js _pwaAskFiles（{ npc_files, npc_pasts }）
//     mem_tidy   → rpg/state_runtime.js _compressRun（extractJSON → memories 陣列）
//     illust     → os_story_tools.js fillMissingAvatars（標籤「補頭像 tag」，[Avatar|名|tags] 名字要在那批角色表裡）、
//                  rpg/state_runtime.js 獨立插圖（extractJSON → scenes[].after_paragraph 對 [P編號]，有表情那段就多 faces）
//     director   → rpg/state_runtime.js extractDirector（要有【公共劇情】）、os_worldgate.js _askJSON 判結局（{code,after_paragraph,why}）和想下一步（{next,forbid,lean}）
//     avs_design → rpg/state_schema.js runWithRetry（fields ≥4 個）、state_runtime.js deepConsolidate（{current} 頂層分類要跟原狀態一樣）、
//                  os_avs_rules.js generateRulesForWorld（<plan> 後一行一條「名稱 | 路徑 | 運算子 | 值 | 說明」；帶年表那件時多 <life_plan>／<past>，lobby_memory.js _parseLife 要 ≥3 行）
//     npc_life   → os_story_tools.js refreshNpcLife（{ "名字": "近況" }）
//   只寫任務那把鑰匙一律看 system／user 長什麼樣自己分流。名字、段落編號、代號一律從 prompt 抓，抓不到才用測試名。
//   測 tmp/mock_cover/story_test.cjs。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    // ── 小工具
    const str = (x) => String(x == null ? '' : x);
    const sysOf = (c) => str(c && c.system);
    const userOf = (c) => str(c && c.user);
    const allOf = (c) => str(c && c.prompt) || (sysOf(c) + '\n\n' + userOf(c));
    const at = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];
    const uniq = (a) => a.filter((x, i) => x && a.indexOf(x) === i);
    const g1 = (text, re) => { const m = str(text).match(re); return m ? str(m[1]).trim() : ''; };
    const gAll = (text, re) => { const g = new RegExp(re.source, re.flags.indexOf('g') >= 0 ? re.flags : re.flags + 'g'); return Array.from(str(text).matchAll(g)).map(m => str(m[1]).trim()); };
    const TEST_CAST = ['測試路人甲', '測試路人乙', '測試店員丙'];
    // 主角名：網頁版問 OS_PERSONA，拿不到用測試名（假回覆不從提示詞裡的範例抄名字）
    function mcName() {
        try { const P = win.OS_PERSONA || window.OS_PERSONA; const n = P && P.getName && P.getName(); if (n && String(n).trim()) return String(n).trim(); } catch (e) {}
        try { const A = win.OS_API || window.OS_API; const n = A && A.getGlobalUserName && A.getGlobalUserName(); if (n && String(n).trim() && !/^\{\{/.test(n)) return String(n).trim(); } catch (e) {}
        return '測試主角';
    }
    // 送出去的內容裡出現過的劇情角色（[Char|名|…]），濾掉 VN 指令範例裡的那幾個示意名
    const EXAMPLE_NAMES = /^(测试甲|測試甲|小明|名|角色名|角色A名|角色B名)$/;
    function castIn(text, mc) {
        return uniq(gAll(text, /\[Char\|([^|\]\n]{1,20})\|/).filter(n => !EXAMPLE_NAMES.test(n) && n !== mc && !/[<>{}]/.test(n)));
    }
    function castOr(text, mc, n) {
        const found = castIn(text, mc);
        const out = found.slice(0, n);
        TEST_CAST.forEach(t => { if (out.length < n && out.indexOf(t) < 0) out.push(t); });
        return out;
    }

    // ── story：VN 劇本（<content> 正文＋<branches> 選項＋<os_status> 狀態欄）
    const BG = [['夜', '測試街角', 'night street corner, street lamps, quiet'], ['午後', '測試咖啡店', 'small cafe interior, warm light, wooden tables'], ['清晨', '測試公園', 'city park at dawn, mist, benches']];
    const NAR = [
        ['（測試回覆）風從街角吹過，招牌的燈閃了兩下。', '（測試回覆）有人推門進來，門上的鈴響了一聲。', '（測試回覆）遠處傳來電車進站的聲音。'],
        ['（測試回覆）桌上的咖啡還冒著熱氣。', '（測試回覆）窗外下起細雨，玻璃上慢慢起了霧。', '（測試回覆）店裡的音樂換了一首。'],
        ['（測試回覆）晨跑的人從身邊經過。', '（測試回覆）鴿子在長椅邊走來走去。', '（測試回覆）太陽從樓縫間露出一角。'],
    ];
    const LINES = [
        ['「這是測試台詞，等一下就好。」', '「你也在這裡？真巧。」', '「好，那就這麼說定了。」'],
        ['「這杯算我的，測試用的。」', '「剛剛那件事你聽說了嗎？」', '「下次再約吧。」'],
        ['「早，今天天氣不錯。」', '「我在等人，不過好像來早了。」', '「走吧，一起去看看。」'],
    ];
    const OPTS = [
        ['跟著對方走一段路，順便問剛剛那件事。', '留在原地，先把手上的東西整理好。', '打電話給熟人，問問有沒有聽到什麼消息。', '假裝沒看見，往另一個方向走。'],
        ['點一份甜點坐下來，聽聽隔壁桌在聊什麼。', '起身去櫃檯，跟店員打聽常客的事。', '看一下手機訊息，決定下一個去處。', '結帳離開，去附近的書店逛逛。'],
        ['在長椅坐下，等對方說的那個人出現。', '沿著步道繞一圈，看看有沒有別的線索。', '先去買早餐，回來再說。', '回家補眠，下午再出門。'],
    ];
    function story(c, v) {
        const u = userOf(c), all = allOf(c), mc = mcName();
        // 開場裡的章號是本章規格，不能當成已完成章節再加一。
        const opening = c?.lineDirective;
        if (opening) {
            const title = g1(opening, /\[Story\|([^\]]+)\]/) || '測試開場';
            const chapter = g1(opening, /\[Chapter\|1\|([^\]]+)\]/) || '開場';
            const tags = opening.match(/^\[(?:World|Bg|Avatar)\|[^\]\n]+\]/gm) || [];
            return ['<content>', '<ChapterCard>', '[Story|' + title + ']', '[Chapter|1|' + chapter + ']',
                '[Preface|（測試回覆）故事從這裡開始。]', ...tags, '</ChapterCard>',
                '[Nar|' + at(NAR, v)[0] + ']', '</content>', '', branches(v)].join('\n');
        }
        // 續寫截斷那一通：只要接下去的部分，最後補上 </content>（vn_generator 的 stitchContinuation 會把它接回半截正文）
        if (/【被截斷的正文尾段】/.test(u.slice(-2600))) {
            const cast = castOr(u.slice(-2000), mc, 2);
            return '[Nar|（測試回覆）接著剛才斷掉的地方往下寫完。]\n[Char|' + cast[0] + '|Neutral|「' + at(['剛才說到哪了？', '好，接著說。', '先這樣吧。'], v) + '」]\n[Nar|（測試回覆）這一段到這裡告一段落。]\n</content>\n\n'
                + branches(v) + '\n' + status(c, v, cast, mc);
        }
        const nums = gAll(u, /\[Chapter\|(\d+)\|/).map(n => parseInt(n, 10)).filter(n => n > 0 && n < 9999);
        const chap = nums.length ? Math.max.apply(null, nums) + 1 : 1;
        const cast = castOr(u, mc, 2);
        const bg = at(BG, v + chap), nar = at(NAR, v + chap), ln = at(LINES, v);
        const title = at(['測試故事・街角', '測試故事・午後', '測試故事・晨間'], v);
        const out = ['<content>', '<ChapterCard>', '[Story|' + title + ']', '[Chapter|' + chap + '|測試第' + chap + '章]',
            '[Preface|（測試回覆）第 ' + chap + ' 章，用來跑流程的假劇本。]', '[Protagonist|' + mc + ']', '[World|现代]',
            '[Bg|' + bg[0] + '|' + bg[1] + '|' + bg[2] + ']',
            '[Avatar|' + cast[0] + '|青男沉|young man, short black hair, brown eyes|casual jacket, calm expression, plain background]',
            '[Avatar|' + cast[1] + '|青女柔|young woman, long brown hair, dark eyes|white shirt, smiling, plain background]',
            '</ChapterCard>',
            '[Nar|' + nar[0] + ']',
            '[Char|' + cast[0] + '|Neutral|' + ln[0] + ']',
            '[Nar|' + nar[1] + ']',
            '[Char|' + cast[1] + '|Happy|' + ln[1] + ']',
            '[Char|' + mc + '|' + at(['「嗯，我知道了。」', '「等我一下。」', '「好啊。」'], v) + ']',
            '[Char|' + cast[0] + '|' + ln[2] + ']',
            '<voice name="街區聯絡" members="值班員,聯絡員">',
            '[Char|值班員|Neutral|「這邊聽得見，路口已經開放了。」]',
            '[Chip|聯絡員|Happy|收到！]',
            '[Voice|join|引導員]',
            '[Char|引導員|Smiling|「我在另一頭等你們。」]',
            '[Voice|leave|值班員]',
            '</voice>',
            '[Nar|' + nar[2] + ']'];
        // 線的面板（os_line_panel.js 的 ruleText）：序章和正在演的那一週，寫到第二章就走到終點，測試員不接接口也能把一條線走下去
        const wk = all.match(/現在要寫的是第 (\d+) 章/), wkEnd = all.match(/結尾單獨寫一行 \[Panel\|([^|\]]+)\|變化\]/);
        if (wk && wkEnd) { if (+wk[1] >= 2) out.push('[Nar|（測試回覆）這一週就這樣過完了。]', '[Panel|' + wkEnd[1] + '|' + at(['rep 團 +2', 'fans 團 +40；rep 團 -1', 'money 團 +300'], v) + ']'); }
        else if (/這條線還在序章，面板還沒對主角開放/.test(all) && chap >= 2) out.push('[Nar|（測試回覆）要做的事擺在桌上了。]', '[Panel|到面板做決定]');
        // 地圖情報：上下文裡有接取指令或「還沒結算」的提醒，這一章就把它收掉（人物情報寫 [Intel]、委託寫 [QrPay]），測試員不接接口也走得完
        const iq = all.match(/\[Intel\|(evt_[^|\]\s]+)\|([^|\]]+)\|打聽到的事\]/);
        if (iq) out.push('[Nar|（測試回覆）幾句話套下來，總算問到了。]', '[Intel|' + iq[1] + '|' + iq[2] + '|（測試回覆）' + iq[2] + '每週三晚上會去河堤，等一個欠他錢的人。]');
        const pq = all.match(/\[QrPay\|in\|委託人\|金額\|(委託報酬・[^|\]]+)\|(evt_[^\]\s]+)\]/);
        if (pq) out.push('[QrPay|in|' + cast[0] + '|' + at([60, 120, 200], v) + '|' + pq[1] + '|' + pq[2] + ']');
        out.push('</content>', '', branches(v), '', status(c, v, cast, mc));
        if (v === 2) out.unshift('<thinking>（測試回覆）這一章只是測流程：兩個人、三句話、四個選項。</thinking>');
        return out.join('\n');
    }
    function branches(v) {
        const o = at(OPTS, v);
        return '<branches>\n<details><summary>🍊剧情分支</summary>\n\n' + ['A', 'B', 'C', 'D'].map((k, i) => k + '.' + o[i]).join('\n') + '\n\n</details>\n</branches>';
    }
    function status(c, v, cast, mc) {
        return '<os_status>\n\n<details>\n<details><summary>❤️ 剧情状况</summary>\n日期|0' + (3 + v) + '/1' + v + ' ' + at(['19:30', '14:10', '07:45'], v) + '\n主角名|' + mc + '\nHP|100\nBUFF/DEBUFF|無\n日曆|未定|（測試回覆）跟' + cast[0] + '再見一次面\n</details>\n\n</os_status>';
    }

    // ── summary：大總結（新總結、重壓兩種都照【區塊】格式回）
    function summary(c, v) {
        const all = allOf(c), mc = mcName();
        const n = g1(all, /【大总结\(第(\d+)次\)】/) || g1(all, /第(\d+)次大总结/) || g1(all, /第(\d+)次大總結/) || '1';
        const cast = castOr(all, mc, 3);
        const wantTitle = /【故事標題】|【故事标题】/.test(all) && !/重新壓縮|重新压缩/.test(all);
        const ev = at(['在街角碰面，約好下次再見', '在咖啡店聊起最近的傳聞', '清晨在公園一起散步'], v);
        const hair = ['黑色短髮', '棕色長髮', '灰色捲髮'], eye = ['棕色', '黑色', '灰色'];
        const parts = [];
        if (!/重新壓縮|重新压缩/.test(all)) parts.push('【大总结(第' + n + '次)】');
        if (wantTitle) parts.push('【故事標題】\n測試故事（測試回覆）');
        parts.push('【事件表】\n| 時間 | 关键事件 | 不可逆结果/影响 | 关键角色 | 关键台词(选填) |\n| :--- | :--- | :--- | :--- | :--- |\n'
            + '| 第一天 傍晚 | （測試回覆）' + mc + '與' + cast[0] + ev + ' | 兩人認識了 | ' + mc + '、' + cast[0] + ' | - |\n'
            + '| 第一天 晚上 | （測試回覆）' + cast[1] + '提到一件還沒解決的事 | 留下一條線索 | ' + cast[1] + ' | - |');
        parts.push('【角色表】\n| 姓名 | 身份 | 性格核心(50字内) | 当前状态/位置 | 与MC关系+强度(1-10) | 髮色 | 髮型 | 眼色 | 伏笔/备注 |\n| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n'
            + '| ' + mc + ' | 主角 | 測試用主角 | 在街上 | MC/10 | 黑色 | 短髮 | 黑色 | - |\n'
            + cast.map((nm, i) => '| ' + nm + ' | 測試路人 | （測試回覆）個性溫和 | 在附近 | 熟人/' + (3 + i) + ' | ' + at(hair, i + v) + ' | ' + (i % 2 ? '長髮' : '短髮') + ' | ' + at(eye, i + v) + ' | - |').join('\n'));
        parts.push('【關係圖譜】\n| 角色A | 角色B | 關係 | 強度(1-10) | 當前描述 |\n| :--- | :--- | :--- | :--- | :--- |\n| ' + mc + ' | ' + cast[0] + ' | 剛認識 | 3 | （測試回覆）約好再見 |');
        parts.push('【結案表】\n| 結案事項 | 怎麼結束的 | 結束時間 |\n| :--- | :--- | :--- |' + (v === 1 ? '\n| （測試回覆）' + cast[2] + '借的傘 | 還回去了 | 第一天 晚上 |' : ''));
        parts.push('【注意規範】\n| 規範(人事物/地點) | 規範描述 |\n| :--- | :--- |\n| 測試街 | （測試回覆）晚上十點後店家都關門 |');
        parts.push('【性事紀】\n| 性事事件 | 事件描述 | 參與角色 |\n| :--- | :--- | :--- |');
        parts.push('【結語】\n（測試回覆）' + mc + '在這一段認識了' + cast[0] + '，' + cast[1] + '留下一件還沒說完的事，故事停在' + at(['夜晚的街角', '雨天的咖啡店', '清晨的公園'], v) + '。');
        return parts.join('\n\n');
    }

    // ── extract：記狀態那通（state_runtime）、向量記憶（vector_engine）、人物檔案（npc_dossier）
    function memEntries(names, v, n) {
        const nm = names.length ? names : TEST_CAST;
        const out = [
            { type: 'event', summary: '（測試）' + nm[0] + '約好下次再見', text: '（測試回覆）' + nm[0] + '在街角跟主角碰面，兩人約好下次再見。', tags: ['測試事件', nm[0]] },
            { type: 'dialogue', summary: '（測試）' + nm[0] + '的口頭禪', text: '（測試回覆）' + nm[0] + '說話很慢，常說「等一下就好」。', tags: [nm[0]] },
            { type: 'npc', summary: '（測試）' + at(nm, 1) + '是常客', text: '（測試回覆）' + at(nm, 1) + '常在附近出沒，認得主角。', tags: [at(nm, 1)] },
        ];
        return out.slice(0, n == null ? 1 + (v % 3) : n);
    }
    // 初始化模式／補初值：照 prompt 裡的 schema 把 init（物件型是 structure）原樣填回，之後的面板、深度整理才有狀態可用；一般更新模式不動
    function initUpdates(all) {
        const first = /【初始化模式 \/ FIRST RUN】/.test(all);
        const fillBlock = str(all.split('【補初值')[1] || '').split('\n\n')[0];
        const missing = gAll(fillBlock, /^- (.+)$/m);
        if (!first && !missing.length) return {};
        let schema = null;
        try { schema = JSON.parse(str(all.split('【schema 定義 / 每個欄位的 desc 就是必須嚴守的約束】\n')[1]).split('\n\n【上一輪後的當下狀態】')[0]); } catch (e) {}
        if (!schema || typeof schema !== 'object') return {};
        const u = {};
        Object.keys(schema).forEach(k => {
            if (!first && missing.indexOf(k) < 0) return;
            const d = schema[k] || {};
            if (d.init !== undefined && d.init !== '') u[k] = d.type === 'number' && !isNaN(parseFloat(d.init)) ? parseFloat(d.init) : d.init;
            else if (d.structure && typeof d.structure === 'object') u[k] = d.structure;
            else u[k] = d.type === 'number' ? 0 : (d.type === 'list' ? [] : '（測試）');
        });
        return u;
    }
    function extractObj(c, v) {
        const all = allOf(c), mc = mcName();
        const names = castOr(all, mc, 2);
        const o = {};
        const has = (k) => all.indexOf('"' + k + '"') >= 0;
        if (has('updates')) o.updates = initUpdates(all);
        if (has('memories')) o.memories = memEntries(names, v);
        if (has('recall_next')) { const codes = gAll(all, /^\s*(A\d+)\b/m); o.recall_next = v === 1 && codes.length ? [codes[0]] : []; }
        if (has('scenes')) o.scenes = scenesOf(c, v);
        if (has('npc_files')) {
            const who = uniq(gAll(all, /^・([^（(\n]{1,20})（第\d+次登場/m));
            o.npc_files = who.map(n => ({ name: n, hook: '（測試）常在附近的人', file: '（測試回覆）' + n + '是測試用的配角，跟主角在街角認識。初遇：第一天傍晚在測試街角碰面。至今：一起聊過最近的傳聞，約好下次再見。個性溫和、說話慢，常說「等一下就好」。最後一次見面在咖啡店門口道別。' }));
        }
        if (has('npc_pasts')) {
            const line = g1(all, /這輪在場的人：([^\n]+)/);
            const who = line.split('、').map(s => s.replace(/（[^）]*）/g, '').trim()).filter(Boolean);
            o.npc_pasts = v === 0 || !who.length ? [] : [{ name: who[0], hint: '（測試）左手背有一道舊疤' }];
        }
        if (has('threads')) {
            const kinds = gAll(all, /^\s{2}([^\s：:]{2,4})：/m);
            const open = gAll(all, /^【([^】]{2,16})】〔/m);
            const t = [];
            if (open.length && v !== 0) t.push({ line: open[0], act: v === 2 ? '收' : '續', fact: v === 2 ? '' : '（測試回覆）這條線往前推了一步。' });
            if (v !== 2) t.push({ line: '測試借傘線', act: '開', kind: kinds[v % Math.max(1, kinds.length)] || '一次性', fact: '（測試回覆）' + names[0] + '借了一把傘還沒還。' });
            o.threads = t;
        }
        if (has('plan_log')) o.plan_log = { near: [], done: [], endings: [], off: false };
        if (has('check')) o.check = { fixes: [], broken: false, broken_why: '', warn: v === 1 ? ['（測試）下一章注意時間別跳太快'] : [] };
        if (has('faces')) o.faces = facesOf(all);
        if (!Object.keys(o).length) o.updates = {};
        return o;
    }
    function extract(c, v) {
        const sys = sysOf(c), all = allOf(c), mc = mcName();
        // 人物檔案（網頁版自己那一通）：只要 JSON 物件
        if (/人物檔案管理員/.test(sys) && !/劇情狀態抽取器/.test(sys)) return JSON.stringify(extractObj(c, v));
        // 向量記憶：沒帶導演／線索＝純陣列；帶了＝物件
        if (/從以下視覺小說章節提取/.test(sys)) {
            const names = castOr(all, mc, 2);
            if (/【這一通的輸出格式】/.test(sys)) {
                const o = { memories: memEntries(names, v) };
                if (sys.indexOf('"recall_next"') >= 0) o.recall_next = [];
                if (sys.indexOf('"threads"') >= 0) o.threads = extractObj(c, v).threads || [];
                return JSON.stringify(o);
            }
            return JSON.stringify(memEntries(names, v));
        }
        // 記狀態那一通：短分析（不能有大括號，extractJSON 會從第一個 { 抓到最後一個 }）＋ json 區塊＋可能的導演便車稿
        const o = extractObj(c, v);
        const head = '（測試回覆）分析：出場角色照劇本；本輪沒有數值變化；沒有新角色要補；主角不記好感；沒有退場。';
        let out = (v === 1 ? '' : head + '\n\n') + '```json\n' + JSON.stringify(o, null, v === 2 ? 0 : 1) + '\n```';
        if (/《導演稿開始》/.test(all)) out += '\n《導演稿開始》\n' + directorDraft(c, v) + '\n《導演稿結束》';
        return out;
    }

    // ── 插圖：場景插圖 scenes、表情 faces、補頭像 [Avatar|名|tags]
    function scenesOf(c, v) {
        const all = allOf(c);
        const ps = gAll(all, /\[P(\d+)\]/).map(n => parseInt(n, 10)).filter(n => n > 0);
        const max = ps.length ? Math.max.apply(null, ps) : 1;
        const code = g1(all, /##(C\d+)##/);
        const who = code ? '##' + code + '##, ' : '1boy, young man, short black hair, brown eyes, casual jacket, ';
        const one = (n, i) => ({ after_paragraph: n, prompt: who + at(['standing under a street lamp at night, looking back', 'sitting at a cafe table, holding a cup, rain on window', 'walking in a park at dawn, soft mist'], v + i) + ', (test scene)' });
        // 插圖格式選漫畫頁（os_comic.js）：規則裡有 "panels" 就回分格
        if (/"panels"/.test(all)) { const id = code ? '##' + code + '##' : 'young man, short black hair, brown eyes, casual jacket'; return [{ after_paragraph: Math.min(max, v + 1), rating: 'sfw', comic: { panels: [
            { width: 'wide', shot: 'wide shot, quiet street at night, street lamps', who: [{ id, sex: 'boy', act: 'walking, from behind' }] },
            { width: 'half', shot: 'close-up', who: [{ id, sex: 'boy', act: 'looking back, surprised' }], say: [{ id, text: '（測試）誰在那裡？' }] },
            { width: 'half', shot: 'a cat sitting on a wall, moonlight', who: [], sfx: '喵' }] } }]; }
        if (v === 2 && max >= 3) return [one(1, 0), one(max, 1)];
        return [one(Math.min(max, v + 1), 0)];
    }
    function facesOf(all) {
        const f = {};
        gAll(all, /^(F\d+)\s/m).forEach(k => { f[k] = 'Neutral'; });
        return f;
    }
    function avatarTags(c, v) {
        const u = userOf(c);
        const tbl = u.split(/角色表：\n?/)[1] || u;
        const names = [];
        tbl.split('\n').forEach(l => {
            const t = l.trim();
            if (!t.includes('|') || /^[|\s:\-]+$/.test(t)) return;
            const n = t.split('|').map(s => s.trim()).filter(Boolean)[0];
            if (n && !/^姓名|^name$/i.test(n) && names.indexOf(n) < 0 && n.length <= 40) names.push(n);
        });
        const list = names.length ? names : [TEST_CAST[0]];
        const look = ['short black hair, brown eyes, young man, slim, casual jacket', 'long brown hair, dark eyes, young woman, white shirt', 'curly gray hair, gray eyes, mature male, apron'];
        return list.map((n, i) => '[Avatar|' + n + '|' + at(look, i + v) + ']').join('\n');
    }
    function illust(c, v) {
        const sys = sysOf(c);
        if (/頭像提示詞轉換|\[Avatar\|角色名\|/.test(sys + userOf(c))) return avatarTags(c, v);
        const o = { scenes: scenesOf(c, v) };
        if (allOf(c).indexOf('"faces"') >= 0) o.faces = facesOf(allOf(c));
        return (v === 1 ? '```json\n' : '') + JSON.stringify(o) + (v === 1 ? '\n```' : '');
    }

    // ── 導演：導演稿、世界門的判結局和想下一步
    function directorDraft(c, v) {
        const all = allOf(c), mc = mcName();
        const castLine = g1(all, /目前在場：([^）)\n]+)/);
        const cast = (castLine && !/依素材/.test(castLine) ? castLine.split('、').map(s => s.trim()).filter(Boolean) : castOr(all, mc, 2)).filter(n => n !== mc).slice(0, 2);
        const lines = ['【公共劇情】', '- （測試）主角在街角跟人碰面', '- （測試）約好下次再見'];
        cast.forEach(n => { lines.push('【' + n + '私人記憶】', '- （測試）' + n + '其實早就認得主角'); lines.push('【' + n + '行動摘要】', '- （測試）' + n + '說了要再見面'); });
        lines.push('【本輪可用張力】', v === 1 ? '- 留白：先過一段平常日子' : '- （測試）有人提起一件還沒解決的事');
        return lines.join('\n');
    }
    function director(c, v) {
        const sys = sysOf(c), u = userOf(c);
        if (/"code"/.test(sys)) {
            const claimed = g1(u, /【記帳的人覺得是】([^\n]*)/).split('、')[0].trim();
            const ps = gAll(u, /\[P(\d+)\]/).map(n => parseInt(n, 10));
            return JSON.stringify({ code: v === 1 && claimed ? claimed : '', after_paragraph: ps.length ? Math.max.apply(null, ps) : 1, why: '（測試回覆）' + (v === 1 ? '這一章已經走到這個結局' : '還不算定局') });
        }
        if (/"next"/.test(sys)) {
            return JSON.stringify({ next: at(['（測試回覆）跳過一段時間，直接寫到隔天早上。', '（測試回覆）讓眼前那件事自己收尾，有個結果就好。', '（測試回覆）照玩家正在做的事往下接，世界照常運轉。'], v), forbid: v === 2 ? [] : ['（測試）還不能說出真相'], lean: '' });
        }
        return directorDraft(c, v);
    }

    // ── 狀態欄位：設計 schema、深度整理、條件規則（＋年表）
    function schemaFields(v) {
        const f = {
            '角色狀態': { type: 'object', desc: '（測試）每個角色的即時狀態。固定錨點：髮色、眼色、體型、身分、好感度(0-100對主角)；題材通用：HP(0-100)；當前盤算：當前目標。主角好感度填 null。', init: { '測試路人甲': { '髮色': '黑', '眼色': '棕', '體型': '中等', '身分': '路人', '好感度': 10, 'HP': 100, '當前目標': '無' } } },
            '劇情目標': { type: 'object', desc: '（測試）長期目標與短期待辦', init: { '長期目標': '（測試）把流程跑完', '短期待辦': '無' } },
            '當前地點': { type: 'string', desc: '（測試）主角現在在哪', init: '測試街角' },
            '金錢': { type: 'number', desc: '（測試）主角的錢 (0-99999 上限)', init: 500 },
            '持有物品': { type: 'list', desc: '（測試）主角身上的東西', init: ['手機'] },
        };
        if (v === 2) f['天氣'] = { type: 'enum', desc: '（測試）可選值: 晴/雨/陰', init: '晴' };
        return { fields: f };
    }
    function consolidate(c, v) {
        const u = userOf(c);
        const raw = g1(u, /【當前狀態】\n([^\n]+)/);
        let cur = {};
        try { cur = JSON.parse(raw); } catch (e) {}
        return JSON.stringify({ current: cur, merged: [], removed: [], fixed: v === 1 ? ['（測試回覆）對過一次帳，沒有要改的'] : [] });
    }
    function rules(c, v) {
        const all = allOf(c);
        const only = g1(all, /變數路徑一律寫 ([^；;\n]+)/);
        const vars = gAll(all, /^·\s*([^：（\n]+)/m).map(s => s.trim());
        const paths = only ? [only, only, only] : (vars.length ? vars : ['測試變數']);
        const ops = [['<=', 30], ['>=', 50], ['>=', 85]];
        const lines = ['<plan>', '（測試回覆）測試角色：一般朋友那條線；在意一個人時會多看兩眼。', '</plan>'];
        for (let i = 0; i < 3; i++) lines.push('測試規則' + (i + 1) + ' | ' + at(paths, i) + ' | ' + ops[i][0] + ' | ' + ops[i][1] + ' | （測試回覆）第' + (i + 1) + '檔，說話語氣' + ['客氣', '自然', '親近'][i] + '，會主動打招呼。');
        if (/<life_plan>/.test(all) && /<past>/.test(all)) {
            lines.push('', '<life_plan>', '（測試回覆）設定沒寫，全部是補的。', '</life_plan>', '<past>',
                '8 | 小學生 | （測試）搬到測試街，第一次自己上學 | 認路很快 | 補的',
                '15 | 國中生 | （測試）在咖啡店打工，學會煮咖啡 | 手藝 | 補的',
                '19 | 大學生 | （測試）離家到外地念書 | 習慣一個人吃飯 | 補的',
                '22 | 社會新鮮人 | （測試）回到測試街工作 | 認得街上每家店 | 補的', '</past>');
        }
        return lines.join('\n');
    }
    const PANEL_STYLES = [
        ['用靛藍海圖紙配黃銅細線，分成安靜的左右兩欄，讓碼頭羅盤的外圈顯示進度。', '以霧白玻璃疊上海松綠刻度，像清晨的港務站看板，把潮尺排成直立數值條。', '用赭紅和米色的粗纖維船票做橫向分區，拿棧橋的繫纜繩當柔和的進度線。'],
        ['用墨綠布面和象牙白書頁做安靜的對開版，讓閱覽室的借書卡列出各項數值。', '以栗色木紋和黃銅名牌排成整齊的抽屜欄，仿圖書館索引櫃替每組資料分格。', '以灰藍格紙配磚紅印泥，做成疏朗的單欄筆記，讓窗邊的書籤標記目前進度。'],
        ['用深藍搪瓷配琥珀色光點，仿雨夜月台時刻表上下分列，以站牌圓燈標出狀態。', '用銀灰拉絲鋼和薄荷綠細線做俐落雙欄，地鐵路線圖化成橫向進度軌。', '用煙紫半透明玻璃和雨白字排成疏落的直欄，讓候車窗上的水滴充當刻度。']
    ];
    function avsDesign(c, v) {
        const sys = sysOf(c), u = userOf(c);
        const extra = u.includes('<風格建議>') ? '\n<風格建議>\n' + at(PANEL_STYLES, v).join('\n') + '\n</風格建議>' : '';
        if (/strict JSON schema designer/.test(sys) || (/"fields":\s*\{/.test(u) && !/條件規則/.test(u))) return JSON.stringify(schemaFields(v), null, v === 0 ? 1 : 0) + extra;
        if (/資料整理工具/.test(sys) || (/【當前狀態】/.test(u) && /"current"/.test(u))) return consolidate(c, v) + extra;
        return rules(c, v);
    }

    // ── 整理舊記憶：{ memories } 壓到原本三分之一上下
    function memTidy(c, v) {
        const list = str(userOf(c).split('【待合併記憶】')[1] || '');
        const n = (list.match(/^\d+\.\s/gm) || []).length || 3;
        const k = Math.max(1, Math.ceil(n / 3));
        const mems = [];
        for (let i = 0; i < k; i++) mems.push({ type: 'event', summary: '（測試）合併後第' + (i + 1) + '段', text: '（測試回覆）把較早的幾條零碎記憶併成一條：主角在測試街認識了幾個人，約好再見。', tags: ['測試合併'] });
        return '```json\n' + JSON.stringify({ memories: mems }, null, v === 2 ? 0 : 1) + '\n```';
    }

    // ── 配角近況：{ "名字": "近況" }
    function npcLife(c, v) {
        const u = userOf(c);
        const body = str(u.split(/只輸出 JSON/)[0]);
        const names = uniq(body.split('\n').filter(l => l.indexOf('｜') > 0).map(l => l.split('｜')[0].trim()).filter(n => n && n.length <= 20 && !/^名字|[（(]|^下面/.test(n)));
        const life = ['（測試）在學做新的料理', '（測試）找到一間新的書店', '（測試）家裡的貓生病了', '（測試）在存錢買腳踏車'];
        const o = {};
        (names.length ? names : [TEST_CAST[0]]).forEach((n, i) => { o[n] = at(life, i + v); });
        return (v === 1 ? '（測試回覆）\n' : '') + JSON.stringify(o);
    }

    const V3 = (fn) => [0, 1, 2].map(v => (ctx) => fn(ctx, v));
    const pack = {
        id: 'story',
        name: '劇情內建',
        replies: {
            'story': V3(story),
            'summary': V3(summary),
            'extract': V3(extract),
            'mem_tidy': V3(memTidy),
            'illust/補頭像 tag': V3(avatarTags),
            'illust': V3(illust),
            'director': V3(director),
            'avs_design': V3(avsDesign),
            'npc_life': V3(npcLife),
        },
    };
    (win.OS_MOCK_PACKS = win.OS_MOCK_PACKS || []).push(pack);
    if (win !== window) window.OS_MOCK_PACKS = win.OS_MOCK_PACKS;
})();
