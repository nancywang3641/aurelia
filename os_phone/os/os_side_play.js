// ----------------------------------------------------------------
// [檔案] os_side_play.js（小劇場共用：借劇情播放器演、不進主線的那幾種戲都走這一支）
//   大廳小劇場、地圖番外、記憶迴廊、素顏企劃偶遇、世界門偶遇……每種戲只管「這場要寫什麼」，下面這幾件一律在這裡：
//   ask(msgs, opt)：叫模型寫劇本。
//       預設帶上使用者的寫作預設：酒館＝OS_API 現成的 usePresetPrompts（正在用的那份，或設置裡指定的那份）；
//       網頁版＝提示詞頁 vn_story 那幾包開著的條目（entriesOnly，不帶面板格式那格）。opt.preset:false 不帶（抽牌、年表那種短的）。
//       生成期間設 __AURELIA_SUMMARIZING：狀態、記憶、人物檔案的抽取都查它，不擋的話會拿小劇場去抽、污染主線。
//       opt.noChat：預設照帶，但條目裡抓這段聊天的巨集（{{lastUserMessage}} 那類）換成空的——不接主線的戲用（素顏企劃）。
//         沒給＝照舊；記憶迴廊、地圖番外這種要接主線的別給。
//       回傳剝掉 <thinking>／<think> 的原文。opt：{ task, label, route, secondary, config, preset, noChat }
//   rules(opt)：劇本格式（VN 指令那一份）＋插圖規則；opt.scenes:false 不要插圖、opt.protocol 傳自己修過的那份指令。
//   sceneRule(opt)：插圖規則（接了「插圖」那列生圖接口、劇情插圖沒關才給；畫面寫法照設置 → 圖片 → 插圖那格的規範）。
//   content(raw)：抓 <content>…</content>；收尾被截掉就補上（尾端摘要那塊剝掉）；沒有回 ''（不包垃圾、免得黑屏）。
//   avatars(content, list)：玩法自己有確定長相的人（例：素顏企劃的練習生照試鏡照那組），在劇本最前面宣告
//       [Avatar|名|外觀]：劇情播放器照這份畫立繪、存進頭像快取。放在劇本最後：同名的 [Avatar|] 後面那行算數，模型自己寫的那行會被蓋過。
//   play({ id, title, content })：換成那種戲的故事編號（vn_core.js 的 SIDE_PLAYS）、丟給劇情播放器演（不存章節）。
//   新的一種小劇場：SIDE_PLAYS 加一列＋寫劇本那通走 ask、system 接上 rules()、播放走 play()。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;

    function isPwa() { try { const A = win.OS_API || window.OS_API; return !!(A && A.isStandalone && A.isStandalone()); } catch (e) { return false; } }
    function strip(raw) { return String(raw == null ? '' : raw).replace(/<thinking>[\s\S]*?<\/thinking>/gi, '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim(); }

    async function ask(msgs, opt) {
        opt = opt || {};
        const API = win.OS_API || window.OS_API;
        if (!API || typeof API.chat !== 'function') throw new Error('沒有接模型');
        let cfg = Object.assign({}, opt.config || ((win.OS_SETTINGS && win.OS_SETTINGS.getConfig) ? win.OS_SETTINGS.getConfig() : {}));
        if (opt.route) cfg.route = opt.route;
        // 不帶預設要明講關掉：主模型設定若勾了「使用預設條目」，cfg 照抄過來會照樣塞進去
        if (opt.preset === false) cfg.usePresetPrompts = false;
        else {
            if (isPwa()) {
                try {
                    const P = win.OS_PROMPTS || window.OS_PROMPTS;
                    const pre = P && P.getSystemPrompt ? String(P.getSystemPrompt('vn_story', { entriesOnly: true }) || '').trim() : '';
                    if (pre) msgs = [{ role: 'system', content: pre }].concat(msgs);
                } catch (e) { console.warn('[SidePlay] 網頁版預設沒帶上', e); }
            } else cfg.usePresetPrompts = true;
            if (opt.noChat) cfg.presetNoChat = true;
        }
        // 好幾通同時在寫（素顏企劃一週裡的小事件、背景寫的戲）：各自記「前一個值」的話，先寫完的那通 4 秒後把旗標放掉，
        //   還在寫的那通發 END 時就沒擋住，劇情播放器會把主線最新一樓當新劇本套上去。改成計數，最後一通收完才還原。
        if (!(win.__AURELIA_SIDE_ASKS > 0)) { win.__AURELIA_SIDE_ASKS = 0; win.__AURELIA_SIDE_PREV = win.__AURELIA_SUMMARIZING; }
        win.__AURELIA_SIDE_ASKS++;
        win.__AURELIA_SUMMARIZING = true;
        try {
            const raw = await new Promise((resolve, reject) => {
                const meta = Object.assign({}, opt.meta || {}, { task: opt.task || 'theater' });
                if (opt.label) meta.label = opt.label;
                if (opt.secondary && typeof API.chatSecondary === 'function') API.chatSecondary(msgs, null, resolve, reject, meta);
                else API.chat(msgs, cfg, null, resolve, reject, meta);
            });
            return strip(raw);
        } finally {
            // 撐過生成後才發的 GENERATION_ENDED（state_runtime debounce 1500ms）再放行
            setTimeout(() => { if (--win.__AURELIA_SIDE_ASKS <= 0) { win.__AURELIA_SIDE_ASKS = 0; win.__AURELIA_SUMMARIZING = win.__AURELIA_SIDE_PREV; } }, 4000);
        }
    }

    const FALLBACK_PROTOCOL = '每句一行 [Char|角色名|表情|「台詞」]，表情從 Neutral/Happy/Sad/Angry/Surprised/Think 擇一；旁白一行寫成 [Nar|旁白]；換場景寫 [Bg|季節|時段_地點|英文場景描述|]。';
    async function protocol() {
        try {
            const VR = win.OS_VN_RULES || window.OS_VN_RULES;
            if (VR && VR.getText) return String((await VR.getText()) || '');
        } catch (e) {}
        return '';
    }

    function sceneService() {
        try { if (localStorage.getItem('vn_scene_enabled') === '0') return ''; } catch (e) {}
        try { const IM = win.OS_IMAGE_MANAGER || window.OS_IMAGE_MANAGER; return (IM && IM.serviceForUse && IM.serviceForUse('scene')) || ''; } catch (e) { return ''; }
    }
    // opt.who＝畫面裡的人要照什麼樣子畫（記憶迴廊：那時候的年紀）；opt.count＝插幾張（預設一到兩張）
    function sceneRule(opt) {
        opt = opt || {};
        const svc = sceneService();
        if (!svc) return '';
        let spec = '';
        try { const S = win.OS_STATE_RUNTIME || window.OS_STATE_RUNTIME; spec = S && S.scenePrompt ? String(S.scenePrompt() || '').trim().slice(0, 3000) : ''; } catch (e) {}
        return [
            '【插圖】',
            '在劇本裡最有畫面的' + (opt.count || '一到兩') + '處插一張插圖：在那一行台詞或旁白的下一行，單獨一行寫 <scene>，下一行寫畫面提示詞，再下一行單獨寫 </scene>。插在 <content> 裡面。',
            svc === 'novelai' ? '- 提示詞用英文 Danbooru 標籤，逗號分隔。' : '- 提示詞用英文寫成一段畫面描述。',
            '- ' + (opt.who || '畫面裡的人照劇本 [Avatar|] 寫的外觀寫') + '：髮色、眼色、體型、穿著寫完整；不要用 ## 代號、不要寫名字；畫面裡不要有字。',
            '- 寫清楚誰在做什麼、表情、場景、光線、鏡頭。',
            spec ? '- 其他照使用者的插圖規範寫畫面（規範裡要 JSON、after_paragraph、summary 這些格式的部分不用管，只要那一段提示詞）：\n' + spec : '',
        ].filter(Boolean).join('\n');
    }
    async function rules(opt) {
        opt = opt || {};
        const p = opt.protocol != null ? String(opt.protocol) : await protocol();
        return ['【視覺小說劇本格式（<content> 裡照這個寫）】\n' + (p || FALLBACK_PROTOCOL), opt.scenes === false ? '' : sceneRule(opt)].filter(Boolean).join('\n\n');
    }

    function content(raw) {
        const s = String(raw || '');
        const full = s.match(/<content>[\s\S]*?<\/content>/i);
        if (full) return full[0].trim();
        const open = s.match(/<content>[\s\S]*/i);
        return open ? open[0].replace(/<theater_summary>[\s\S]*$/i, '').trim() + '\n</content>' : '';
    }

    // list：[{ name, look }]；look＝英文外觀（立繪提示詞那種），裡面的 | 換成逗號（格子用 | 分）
    function avatars(text, list) {
        const lines = (list || []).filter(x => x && x.name && x.look).map(x => '[Avatar|' + String(x.name).replace(/\|/g, '') + '|' + String(x.look).replace(/[|\n]/g, ', ') + ']');
        if (!lines.length || !text) return text;
        return /<\/content>/i.test(text) ? String(text).replace(/\s*<\/content>\s*$/i, '\n' + lines.join('\n') + '\n</content>') : String(text) + '\n' + lines.join('\n');
    }

    function play(o) {
        const V = win.VN_Core || window.VN_Core, CC = win.AureliaControlCenter || window.AureliaControlCenter;
        if (!o || !o.content || !V) return false;
        try { if (V._enterTheater) V._enterTheater(o.id, o.storyTitle || o.title); else if (V._setStoryId) V._setStoryId(o.id, o.storyTitle || o.title); } catch (e) {}
        const ch = { title: o.title || '小劇場', storyId: o.id, storyTitle: o.storyTitle || o.title || '小劇場', content: o.content, createdAt: Date.now() };
        win._lobbyPendingChapter = ch; window._lobbyPendingChapter = ch;
        if (CC && CC.showVnPanel) CC.showVnPanel('autoload');
        else if (V._startWithLoader) V._startWithLoader(o.content, null, { replay: true });   // 小劇場不是最新這輪：別把還沒插的插圖插進來
        return ch;
    }

    win.OS_SIDE_PLAY = { ask, rules, sceneRule, protocol, content, avatars, play, isPwa };
    if (win !== window) window.OS_SIDE_PLAY = win.OS_SIDE_PLAY;
})();
