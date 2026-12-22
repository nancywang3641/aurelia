// ----------------------------------------------------------------
// [檔案] map_core.js (V4.3 - World Runtime Container + 圖片地圖)
// 路徑：scripts/os_phone/map/map_core.js
// 職責：地圖導覽 + 隨機事件系統 + 酒館跑團接口
// 更新：地圖資料來源改走 WORLD_RUNTIME 容器（為動態世界鋪路）
//        AUREALIS_DATA 仍在背景作為「預設世界」，不破壞原行為
//        2026-09-09：奧瑞亞預設世界的首頁與區內改走 map_image.js 的斜俯視圖片地圖（圖釘＝入口／設施），
//        動態世界與圖載不到時仍是原本的字母格與設施格。
// ----------------------------------------------------------------
(function() {
    console.log('[PhoneOS] 載入奧瑞亞地圖系統 (V4.2 World Runtime)...');
    const win = window.parent || window;
    // 區域／設施／地標的圖示一律過 MAP_ICONS（圖示名、舊的 emoji 都吃，認不出來畫定位針）
    const _mi = (v) => (win.MAP_ICONS ? win.MAP_ICONS.html(v) : String(v || ''));
    // 區域／設施的名字和代號、情報委託、探索到的路人、排程的動作和對白，多半是模型寫的（生成世界、情報、探索、劇情抽取）：
    //   放進 HTML 前一律轉掉，夾帶的 <img onerror> 才不會跑。_h：放進字或屬性值；
    //   _js：塞進 onclick="…('這裡')" 的字串參數（先照 JS 字串轉 \ ' 換行，再照屬性轉，點下去拿到的還是原本那串）；
    //   _cu：style 裡 url('這裡') 的網址（CSS 字串的 \ ' 先轉，再照屬性轉）
    const _h = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const _js = (s) => _h(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'));
    const _cu = (s) => _h(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\r\n]/g, ''));

    // 統一從 WORLD_RUNTIME 取資料（容器內已包奧瑞亞當預設世界）
    const WORLD = () => win.WORLD_RUNTIME;
    // 拆掉、改名的地點（舊存檔裡的 sceneId）換成現在的（map_data 的 LEGACY）
    const _legacy = id => { const A = win.AUREALIS_DATA || window.AUREALIS_DATA; return id && A && A.legacyScene ? A.legacyScene(id) : id; };

    // === 1. 樣式定義 (新增紅點與任務卡) ===


    // === 2. 狀態管理 ===
    let STATE = {
        container: null,
        view: 'home',
        currentZoneId: null,
        activeFacility: null,
        generatedChars: [],
        introSegments: [],
        activeCharIndex: -1,
        // 🔥 事件系統狀態
        activeEvents: {}, // { "zoneId_facilityKey": EventObject }
        lastRefreshTime: 0,
        isGeneratingEvents: false, // 防止重複生成
        eventResponseProcessed: false, // 標記響應是否已處理（防止流式響應重複處理）
        selectedMode: 'vn', // 🔥 'vn' | 'novel' - 發送給酒館的故事模式
        pendingEventKey: null, // 待確認的事件 key
        animationTimers: [], // 冒泡 setTimeout 集中管理
        rafId: null // 走路逐幀動畫的 requestAnimationFrame id
    };

    // === 走路 + 冒泡動畫：清理 ===
    function _clearAnimationTimers() {
        if (STATE.rafId) {
            cancelAnimationFrame(STATE.rafId);
            STATE.rafId = null;
        }
        if (STATE.animationTimers && STATE.animationTimers.length) {
            STATE.animationTimers.forEach(id => clearTimeout(id));
            STATE.animationTimers = [];
        }
    }

    // 🗺️ 底板可站遮罩（本機「黑白遮罩批量工具」同款演算法搬進瀏覽器：亮度閾值 128→白=可站）：
    //    生成/載入底板圖後當場在 canvas 算，零安裝、手機同跑。白覆蓋 <30% 自動反轉（深色地板圖）；
    //    全白/全黑=退化遮罩→當沒有，小人回原本的走道帶隨機刷位，絕不變更糟。
    const _BDMASK_W = 192, _BDMASK_H = 108;   // 解析度夠細，630px 面積語意才對得上那支工具的刻度
    async function _buildBackdropMask(url) {
        try {
            const img = await new Promise((res, rej) => {
                const i = new Image();
                if (!/^data:/.test(String(url))) i.crossOrigin = 'anonymous';
                i.onload = () => res(i); i.onerror = rej; i.src = url;
            });
            const cv = document.createElement('canvas'); cv.width = _BDMASK_W; cv.height = _BDMASK_H;
            const cx = cv.getContext('2d', { willReadFrequently: true });
            cx.imageSmoothingEnabled = false;   // nearest 取樣：黑塊邊緣不暈灰，「刪小黑塊」面積判定才準
            cx.drawImage(img, 0, 0, _BDMASK_W, _BDMASK_H);
            const d = cx.getImageData(0, 0, _BDMASK_W, _BDMASK_H).data;
            const white = new Uint8Array(_BDMASK_W * _BDMASK_H);
            // 參數對齊「黑白遮罩批量工具」實測調好的那組：閾值 70、刪小黑塊 630px。
            // localStorage 可微調（console 改口味用，不進 UI）：aurelia_bdmask_threshold / aurelia_bdmask_minblack
            let TH = 70, MINBLACK = 630;
            try { const t = parseInt(localStorage.getItem('aurelia_bdmask_threshold'), 10); if (t >= 0 && t <= 255) TH = t; } catch (e) {}
            try { const m = parseInt(localStorage.getItem('aurelia_bdmask_minblack'), 10); if (m >= 0) MINBLACK = m; } catch (e) {}
            let n = 0;
            for (let i = 0; i < white.length; i++) {
                const lum = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;
                if (lum >= TH) { white[i] = 1; n++; }
            }
            let ratio = n / white.length;
            if (ratio < 0.3) { for (let i = 0; i < white.length; i++) white[i] ^= 1; ratio = 1 - ratio; }   // 深色地板自動反轉
            // 刪小黑塊（同那支工具的 cleanup）：面積換算到縮小後格數（630px @ 原圖 → 等比格）
            const natPx = (img.naturalWidth || 1024) * (img.naturalHeight || 512);
            const minCells = Math.max(2, Math.round(MINBLACK * (white.length / natPx)));
            const seen = new Int32Array(white.length).fill(0);
            const q = [];
            for (let p0 = 0; p0 < white.length; p0++) {
                if (white[p0] || seen[p0]) continue;
                const comp = []; seen[p0] = 1; q.length = 0; q.push(p0);
                while (q.length) {
                    const p = q.pop(); comp.push(p);
                    const x = p % _BDMASK_W, y = (p / _BDMASK_W) | 0;
                    if (x > 0 && !seen[p - 1] && !white[p - 1]) { seen[p - 1] = 1; q.push(p - 1); }
                    if (x < _BDMASK_W - 1 && !seen[p + 1] && !white[p + 1]) { seen[p + 1] = 1; q.push(p + 1); }
                    if (y > 0 && !seen[p - _BDMASK_W] && !white[p - _BDMASK_W]) { seen[p - _BDMASK_W] = 1; q.push(p - _BDMASK_W); }
                    if (y < _BDMASK_H - 1 && !seen[p + _BDMASK_W] && !white[p + _BDMASK_W]) { seen[p + _BDMASK_W] = 1; q.push(p + _BDMASK_W); }
                }
                if (comp.length < minCells) { comp.forEach(p => { white[p] = 1; n++; }); }
            }
            ratio = white.reduce((a, b) => a + b, 0) / white.length;
            if (ratio > 0.02 && ratio < 0.98) return { w: _BDMASK_W, h: _BDMASK_H, white };
        } catch (e) { /* 跨域/壞圖 → 無遮罩，走原行為 */ }
        return null;
    }
    async function _getBackdropMask() {
        const fac = STATE.activeFacility;
        const url = fac && fac.sceneMap && fac.sceneMap.backdropUrl;
        if (!url) return null;
        if (STATE._bdMask && STATE._bdMask.url === url) return STATE._bdMask.mask;
        const mask = await _buildBackdropMask(url);
        STATE._bdMask = { url, mask };
        return mask;
    }
    // 以 (x%,y%) 為中心、半徑 r% 的採樣圈白率（同書咖舞台 _whiteRatio 的打分思路）
    function _bdWhiteRatio(mask, xPct, yPct, rPct) {
        const cx = xPct / 100 * mask.w, cy = yPct / 100 * mask.h, r = Math.max(1, rPct / 100 * mask.w);
        let ok = 0, n = 0;
        for (let gy = Math.floor(cy - r); gy <= Math.ceil(cy + r); gy++) {
            for (let gx = Math.floor(cx - r); gx <= Math.ceil(cx + r); gx++) {
                const dx = gx - cx, dy = gy - cy;
                if (dx * dx + dy * dy > r * r) continue;
                n++;
                if (gx < 0 || gy < 0 || gx >= mask.w || gy >= mask.h) continue;
                if (mask.white[gy * mask.w + gx]) ok++;
            }
        }
        return n ? ok / n : 0;
    }

    function _startCharacterAnimations(charGrid) {
        if (!charGrid) return;
        const characters = charGrid.querySelectorAll('.walking-character');
        if (!characters.length) return;

        // 拿當前 facility 的 landmarks 做避撞（同 0-100 % 座標系）
        const landmarks = (STATE.activeFacility
            && STATE.activeFacility.sceneMap
            && Array.isArray(STATE.activeFacility.sceneMap.landmarks))
            ? STATE.activeFacility.sceneMap.landmarks : [];
        const COLLISION_R = 8; // 半徑 8% 視為擋路

        function isBlocked(x, y) {
            for (let i = 0; i < landmarks.length; i++) {
                const lm = landmarks[i];
                const dx = x - lm.x;
                const dy = y - lm.y;
                if (dx * dx + dy * dy < COLLISION_R * COLLISION_R) return true;
            }
            return false;
        }
        // 小人活動範圍：x 14-86 / y 62-85（下半部走道；考慮元素本身寬高，避免中心錨點貼邊時元素超出容器）
        function pickValidTarget() {
            for (let i = 0; i < 6; i++) {
                const x = 14 + Math.random() * 72;
                const y = 62 + Math.random() * 23;
                if (!isBlocked(x, y)) return { x, y };
            }
            // 6 次都撞 → 認了，至少有個目標
            return { x: 14 + Math.random() * 72, y: 62 + Math.random() * 23 };
        }

        // 🧍 小人站定不走動（定案，同書咖舞台客人）：進場擺一次位（撞到地標就重擲），
        //    之後不再逐幀移動——省掉 rAF 迴圈，小地圖只留冒泡是活的。
        characters.forEach((charEl) => {
            const startX = parseFloat(charEl.style.left) || 50;
            const startY = parseFloat(charEl.style.top) || 75;
            if (isBlocked(startX, startY)) {
                const p = pickValidTarget();
                charEl.style.left = p.x + '%';
                charEl.style.top = p.y + '%';
            }
        });
        // 🗺️ 底板遮罩站位：亮度遮罩算好後，把小人重擺到「最多%白」的開闊地板；
        //    有可信遮罩就不再侷限走道帶（全圖找地板站）；遮罩退化/分數太低=不動、維持上面的擺位。
        _getBackdropMask().then((mask) => {
            if (!mask) return;
            const taken = [];
            characters.forEach((charEl) => {
                if (!charEl.isConnected) return;
                let best = null, bestScore = -1;
                for (let t = 0; t < 40; t++) {
                    const x = 8 + Math.random() * 84, y = 22 + Math.random() * 68;   // 全圖留邊；頂部留給名牌/冒泡
                    if (isBlocked(x, y)) continue;
                    let s = _bdWhiteRatio(mask, x, y, 6);
                    if (taken.some(p => Math.hypot(p.x - x, p.y - y) < 14)) s -= 0.5;   // 別擠成一坨
                    if (s > bestScore) { bestScore = s; best = { x, y }; }
                }
                if (best && bestScore >= 0.55) {   // 分太低=遮罩對這張圖不可信 → 不動
                    taken.push(best);
                    charEl.style.left = best.x + '%';
                    charEl.style.top = best.y + '%';
                }
            });
        }).catch(() => {});

        // 冒泡：每 4-8 秒冒一次，停 2-3 秒 fade out
        characters.forEach((charEl) => {
            const bubble = charEl.querySelector('.character-dialogue-bubble');
            if (!bubble || bubble.textContent.trim() === '...') return;

            const scheduleBubble = () => {
                const delay = 4000 + Math.random() * 4000;
                const id = setTimeout(() => {
                    if (!bubble.isConnected) return;
                    bubble.classList.add('show');
                    const stayMs = 2000 + Math.random() * 1000;
                    const hideId = setTimeout(() => {
                        if (!bubble.isConnected) return;
                        bubble.classList.remove('show');
                        scheduleBubble();
                    }, stayMs);
                    STATE.animationTimers.push(hideId);
                }, delay);
                STATE.animationTimers.push(id);
            };
            scheduleBubble();
        });
    }

    // === 3. 核心邏輯 ===

    // 情報員開場那句（[Char|情報員|表情|「…」]）交給大廳的對話框播。
    //   以前叫的是不存在的 AureliaControlCenter.playIrisSequence（對外公開的是 VoidTerminal.playSequence），
    //   有先檢查所以一直靜靜跳過、從來沒播過。
    //   只播寫了 Char／Nar 標籤的：沒標籤的散字 playSequence 會整段算成瀅瀅說的
    function _playToLobby(text) {
        if (!text || !/\[(Char|Nar)\|/.test(text)) return;
        const VT = win.VoidTerminal || window.VoidTerminal;
        if (VT && typeof VT.playSequence === 'function') VT.playSequence(text);
    }

    // 🔥 生成全地圖隨機事件 - 使用 AI 生成
    async function generateWorldEvents(force = false) {
        // 🔒 防止重複執行
        if (STATE.isGeneratingEvents) {
            console.log('[Map] ⚠️ 事件生成已在進行中，跳過');
            return;
        }

        const now = Date.now();
        // 如果距離上次刷新不到 10 分鐘，且非強制，則不刷新
        if (!force && (now - STATE.lastRefreshTime < 600000) && Object.keys(STATE.activeEvents).length > 0) {
            return;
        }

        console.log('[Map] 🔍 正在聯繫情報網絡...');
        if (force && AUI.toastr) AUI.toastr.info('正在聯繫情報網絡...', 'System');

        STATE.isGeneratingEvents = true;
        STATE.eventResponseProcessed = false;
        STATE.activeEvents = {};
        STATE.lastRefreshTime = now;

        const zoneIds = WORLD() ? WORLD().getZoneIds() : [];

        // 構建設施列表給 AI 選擇
        const facilityList = [];
        zoneIds.forEach(zId => {
            const zone = WORLD().getZone(zId);
            Object.keys(zone.facilities).forEach(facKey => {
                const fac = zone.facilities[facKey];
                facilityList.push({ sceneId: fac.sceneId || `${zId}_${facKey}`, zone: `${zId}區`, name: fac.name });
            });
        });
        const facilityText = facilityList.map(f => `- ${f.sceneId} (${f.zone} ${f.name})`).join('\n');

        // 👤 人物情報的對象只從 NPC 檔案名冊挑（這段故事真的出場過、有檔案的人），正在打聽的人不再出
        let rosterText = '';
        try {
            const R = win.OS_NPC_DOSSIER;
            const roster = (R && typeof R.roster === 'function') ? await R.roster(12) : [];
            const busy = new Set((await _missionLoad()).filter(r => r.kind === 'person' && r.status === 'running').map(r => _zkM(r.who)));
            const pick = (roster || []).filter(p => p && p.name && !busy.has(_zkM(p.name)));
            if (pick.length) rosterText = pick.map(p => `- ${p.name}｜${p.hook || '（沒有簡介）'}`).join('\n');
        } catch (e) {}

        // 兩種卡共用的規矩：每張都要有藏著的事、牽扯到人；不出沒事發生的打雜；報酬照這個世界的物價給，不隨手給大數字
        const prompt = `[系統指令：情報網路掃描協議]
你是本世界的情報仲介（身分名稱依世界觀自定：現代=線人／武俠=茶館說書人／奇幻=公會職員…）。請為以下設施生成 3-5 張情報卡，每張放在不同設施。
🌏 內容與用詞一律貼合上文 [World Info] 的世界觀時代與文化，禁止預設賽博/科幻用語。

**可用設施列表：**
${facilityText}
${rosterText ? `
**人物名冊（本故事出場過的人）：**
${rosterText}
` : ''}
【兩種卡】
A. 人物情報：打聽名冊裡某一個人的事——他的過去、弱點、在找什麼、跟誰有過節、藏著什麼。${rosterText ? '至少出 1 張、最多 2 張，同一個人只出一張，對象一字不差照抄名冊上的名字。' : '名冊是空的，這次不出人物情報。'}
B. 委託：有人付錢請主角辦事（type 可以是 delivery, combat, investigate, negotiate, escort, rescue, theft, sabotage, surveillance 等，hack 之類只給科技世界用）。

【每一張都要】
1. 牽扯到誰：委託人、要對付的人或途中會撞見的人之一。名冊上有合適的就從名冊挑，沒有才寫一個新名字。
2. 藏著的事：表面底下真正在發生的事，玩家看不到、只給之後寫劇情的人看。它要能讓劇情轉向、逼主角做選擇。例：要守的貨其實是偷來的、原主今晚會找上門；委託人在說謊；被打聽的人早就知道有人在查他。
3. 不要出沒事發生的打雜：單純站崗、送東西、打掃、排隊、搬貨、跑腿，除非藏著的事會讓它出事。

【危險度和報酬】
難度那格寫危險度（D/C/B/A/S），看主角會付出什麼代價，不看路遠或累不累：
D 幾乎沒危險；C 可能被刁難、得罪人；B 可能受傷、被盯上；A 可能重傷、被抓或惹上大勢力；S 可能沒命。
報酬跟著危險度走，用這個世界的貨幣、照世界觀的物價算：D 普通人一天的工錢以內，C 幾天，B 一兩週，A 一兩個月，S 才給大錢。危險度低的不准給大數字。
人物情報打聽到的東西就是收穫，報酬寫 0；真的有人出錢請主角去查才寫數字，一樣跟著危險度。

【輸出規則：絕對禁止使用 JSON】
1. 開場一句：[Char|情報員|表情|「對話內容，為用戶介紹這些情報」]
2. 每張卡一行，格子裡不要再出現 | 或 ]：
   人物情報：[Intel|sceneId|對象名字|標題|危險度(D/C/B/A/S)|表面說明（主角要從哪裡下手打聽）|想打聽的事|報酬(整數)|藏著的事]
   委託：[Event|sceneId|type|標題|危險度(D/C/B/A/S)|表面說明|目標|報酬(整數)|牽扯到誰|藏著的事]

【標籤範例】
[Char|情報經紀人|smirk|「今天有兩件事值得你跑一趟，還有個人，最近有人在打聽他。」]
[Intel|B_Night_Market|林老闆|林老闆的舊帳|C|夜市收攤後，林老闆總會一個人去河堤，常跟他喝酒的攤販知道點什麼。|林老闆每晚去河堤做什麼|0|他在等一個二十年前欠他命的人，那人上週回城了。]
[Event|B_Night_Market|negotiate|攤位租約|C|夜市管理會要收回三個攤位，攤主想找人去談。|讓管理會撤回收回令|180|夜市管理會的副會長|副會長收了開發商的錢，攤主裡有一個人是他安插的。]`;

        try {
            const messages = await win.OS_API.buildContext(prompt, 'map_event_gen');

            const _evtCall = win.OS_API.chat(messages, win.OS_SETTINGS.getConfig(), null, (responseText) => {
                // 🔒 防止重複處理（流式響應會多次調用回調）
                if (STATE.eventResponseProcessed) return;
                console.log('[Map] 📡 收到 AI 響應:', String(responseText || '').substring(0, 100) + '...');

                const events = [];
                let cleanText = String(responseText || '');
                // [Intel|…]／[Event|…]：整段拆格子（舊格式的 [Event] 只有 7 格，後兩格缺就空著）
                const re = /\[\s*(Intel|Event)\s*\|([^\]]*)\]/gi;
                let m;
                while ((m = re.exec(String(responseText || ''))) !== null) {
                    const f = m[2].split('|').map(x => x.trim());
                    if (/^intel$/i.test(m[1])) {
                        if (f.length < 7 || !f[1]) continue;
                        events.push({ kind: 'person', sceneId: f[0], who: f[1], type: 'intel', title: f[2], difficulty: f[3], desc: f[4], objective: f[5], baseReward: parseInt(f[6], 10) || 0, secret: f[7] || '' });
                    } else {
                        if (f.length < 7) continue;
                        events.push({ kind: 'job', sceneId: f[0], type: f[1], title: f[2], difficulty: f[3], desc: f[4], objective: f[5], baseReward: parseInt(f[6], 10) || 0, who: f[7] || '', secret: f[8] || '' });
                    }
                    cleanText = cleanText.replace(m[0], '');
                }

                STATE.eventResponseProcessed = true;
                _playToLobby(cleanText.trim());

                // 沒解析到任何一張就照實說，不拿固定範本湊（範本全是沒事發生的打雜）
                if (!events.length) {
                    console.warn('[Map] ⚠️ 這次沒解析到情報卡');
                    if (force && AUI.toastr) AUI.toastr.info('情報員這次沒帶回能用的情報，晚點再問一次', 'System');
                }

                // 將事件根據 sceneId 精確分配到設施
                events.forEach((event, i) => {
                    const sceneId = _legacy(event.sceneId);
                    if (!sceneId) return;
                    let foundZone = null, foundFacKey = null, foundFac = null;
                    for (const zId of zoneIds) {
                        const zone = WORLD().getZone(zId);
                        for (const facKey of Object.keys(zone.facilities)) {
                            const fac = zone.facilities[facKey];
                            if (fac.sceneId === sceneId || `${zId}_${facKey}` === sceneId) { foundZone = zId; foundFacKey = facKey; foundFac = fac; break; }
                        }
                        if (foundFac) break;
                    }
                    if (!foundFac) return;
                    STATE.activeEvents[`${foundZone}_${foundFacKey}`] = {
                        id: `evt_${Date.now()}_${i}`,
                        kind: event.kind,
                        zoneId: foundZone,
                        facKey: foundFacKey,
                        facName: foundFac.name,
                        sceneId: sceneId,
                        type: event.type || (event.kind === 'person' ? 'intel' : 'delivery'),
                        title: event.title || '未命名情報',
                        difficulty: event.difficulty || 'C',
                        desc: event.desc || '',
                        objective: event.objective || '',
                        money: Math.max(0, event.baseReward || 0),
                        who: event.who || '',
                        secret: event.secret || ''
                    };
                });

                if (STATE.container) {
                    if (STATE.view === 'home') renderHome();
                    else if (STATE.view === 'zone') enterZone(STATE.currentZoneId);
                }
                if (force && AUI.toastr && Object.keys(STATE.activeEvents).length) AUI.toastr.success(`情報員帶回 ${Object.keys(STATE.activeEvents).length} 張情報`, 'System');
                console.log('[Map] ✅ 事件生成完成:', Object.keys(STATE.activeEvents).length, '張');
                STATE.isGeneratingEvents = false;
            }, (error) => {
                console.error('[Map] ❌ API 調用失敗:', error);
                if (force && AUI.toastr) AUI.toastr.error('情報網絡連接失敗', 'System');
                STATE.isGeneratingEvents = false;
                STATE.eventResponseProcessed = false;
                if (STATE.container) {
                    if (STATE.view === 'home') renderHome();
                    else if (STATE.view === 'zone') enterZone(STATE.currentZoneId);
                }
            }, { task: 'world_gen' });
            // 🚨 chat 是 async：第六格是 options。以前這裡多塞一個 null，task 被擠到第七格，
            //    chat 一開頭讀 options.keepCodeFences 就在送出前出錯——兩個回呼都不會被叫，只丟一個沒人接的錯，
            //    isGeneratingEvents 永遠放不下，之後按「情報」全被當成「生成中」跳過（10-09：情報按了沒反應）。
            //    之後若再在送出前出錯，至少把旗子放下、跳提示，不要卡死。
            if (_evtCall && typeof _evtCall.catch === 'function') {
                _evtCall.catch((e) => {
                    console.error('[Map] ❌ 情報呼叫在送出前就出錯:', e);
                    if (!STATE.isGeneratingEvents) return;
                    STATE.isGeneratingEvents = false;
                    STATE.eventResponseProcessed = false;
                    if (force && AUI.toastr) AUI.toastr.error('情報網絡連接失敗', 'System');
                });
            }
        } catch (e) {
            console.error('[Map] ❌ 事件生成錯誤:', e);
            if (force && AUI.toastr) AUI.toastr.error('事件生成失敗', 'System');
            STATE.isGeneratingEvents = false;
            STATE.eventResponseProcessed = false;
        }
    }

    function getHomeBackground() {
        // 跟著故事時鐘（沒有才真實時間），跟排程、圖片地圖同一個「現在」
        const SE = win.SCHEDULE_ENGINE;
        const hour = (SE && typeof SE.now === 'function' ? SE.now() : new Date()).getHours();
        // 夜晚＝19 點到隔天 4 點：跟全城圖（map_image 的夜晚＋凌晨）、排程（晚上＋午夜＋凌晨）同一條線。
        //   以前這裡 18～5 點算夜，18 點全城圖還是黃昏、5 點已經是早晨，底圖卻先換成夜景
        const isNight = hour >= 19 || hour < 5;
        // 10-20：以前指舊家 GitHub Pages 的 AURELIA-DAY／NIGHT.jpg，搬到 Netlify 後一直 404（底色只剩純色）。
        //   換成介面圖庫那張新的全城圖（map_image.js 的 imageUrl，跟全城圖同一套鎖點）
        const MI = win.AUREALIS_MAP_IMAGE;
        return (MI && MI.imageUrl) ? MI.imageUrl('CITY', isNight ? 'night' : 'day') : '';
    }

    function exitMap() {
        if (_guest) { const g = _guest; _guest = null; try { g.onClose && g.onClose(); } catch (e) {} }
        // 整格關窗會倒著播一段（control_center 的 _panelClosing 回 Promise）：播完才拆大圖，
        //   先拆的話關窗那 0.7 秒看到的是一片空底＋還飄著的圖釘。播的時候又打開了地圖（_openSeq 變了）＝新的那份自己會清，這裡不動
        const seq = _openSeq;
        const cleanup = () => {
            if (seq !== _openSeq) return;
            _clearAnimationTimers(); // 走路 / 冒泡定時器清掉，避免洩漏
            _imapUnmount();          // 圖片地圖的指標事件、ResizeObserver 一起拆
            _netOff();
        };
        if (window.PhoneSystem && typeof window.PhoneSystem.goHome === 'function') {
            Promise.resolve(window.PhoneSystem.goHome()).then(cleanup, cleanup);
        } else {
            cleanup();
            if (STATE.container) { STATE.container.innerHTML = ''; STATE.container.style.display = 'none'; }
        }
    }

    // ── 視差底（core/aurelia_pxbase.js）：標題左邊一根軸、頂列一排同款的鈕、窗底狀態列、底下很淡的網格 ──
    //   網格墊在整格最底下：大圖鋪滿時看不到，捏小、拖到邊時露出來接著圖（不再是一片純黑）。窗大小變了才用同一個 seed 重畫（一幀最多一次）。
    let _openSeq = 0, _netSeed = 0, _netRo = null, _netRaf = 0, _netWH = '';
    function _px() { return win.PxBase || window.PxBase || null; }
    function _netOff() {
        if (_netRo) { try { _netRo.disconnect(); } catch (e) {} _netRo = null; }
        if (_netRaf) { cancelAnimationFrame(_netRaf); _netRaf = 0; }
    }
    function _netOn(box) {
        _netOff();
        const PX = _px();
        if (!PX || !box) return;
        _netSeed = 0; _netWH = '';
        const draw = () => {
            _netRaf = 0;
            if (!box.isConnected) { _netOff(); return; }
            const wh = box.clientWidth + 'x' + box.clientHeight;
            if (wh === _netWH || !box.clientWidth) return;
            _netWH = wh;
            _netSeed = PX.mountNet(box, _netSeed);
        };
        draw();
        if (win.ResizeObserver) { _netRo = new win.ResizeObserver(() => { if (!_netRaf) _netRaf = requestAnimationFrame(draw); }); _netRo.observe(box); }
    }
    // 標題：中文（或世界名）大字＋英文小字；空字串＝不顯示（還沒建世界的導航頁）
    function _setTitle(main, sub) {
        const el = document.getElementById('am-main-title');
        if (!el) return;
        const PX = _px();
        el.innerHTML = !main ? '' : (PX ? PX.title(main, sub) : `<span class="am-title">${_h(main)}</span>`);
    }
    // 窗底狀態列：+ 世界名 ONLINE 時段 這一頁 +（時段跟大圖同一個「現在」：map_image 的 pickTime）
    function _footSet(name, end) {
        const f = STATE.container && STATE.container.querySelector('.am-container > .pxb-foot');
        if (!f) return;
        const b = f.querySelector('b'), e = f.querySelector('.end');
        if (b && name != null) b.textContent = name;
        if (e && end != null) e.textContent = end;
    }
    function _footTime() {
        const MI = _imap(), box = STATE.container;
        if (!MI || !MI.pickTime) return;
        MI.pickTime().then((t) => {
            if (STATE.container !== box) return;
            const f = box && box.querySelector('.am-container > .pxb-foot');
            const mid = f && f.querySelector('b + .on + span');
            if (mid) mid.textContent = (MI.TIME_LABELS && MI.TIME_LABELS[t]) || '';
        }).catch(() => {});
    }

    // === 4. UI 渲染 ===

    let _cityIntro = false;
    function launchMap(container) {
        // 借地圖出門的那份只給「設好之後打開的這一次」：之後從大廳出門、或沒走 exitMap 就被收掉再打開，都不殘留
        if (_guest) { if (_guest.__armed) _guest.__armed = false; else _guest = null; }
        STATE.container = container;
        STATE.view = 'home';
        STATE.currentZoneId = null;
        _openSeq++;
        _cityIntro = true;   // 這次打開第一次掛上全城圖時演入場（拉遠＋撥雲）；從區域退回來、重挑時段都不再演

        renderStructure();
        updatePreviewBanner();
        renderHome();
        // 打開時：先把故事時鐘讀進來（地圖的時段跟著劇情走，排程、底圖要同步拿得到，10-16），
        // 再重新認一次這段聊天該用哪張：同一段聊天從世界門進出異世界不會換聊天，回到奧瑞亞的奧瑞亞卡要換回預設地圖（10-16）。
        // switchTo 換好了 onChange 會重畫；不用換的（奧瑞亞預設、預覽中）這裡自己重畫一次，讓時段換成故事的
        try {
            const MC = win.OS_MC_STATUS, WR = win.WORLD_RUNTIME;
            Promise.resolve(MC && typeof MC.load === 'function' ? MC.load().catch(() => null) : null).then(() => {
                if (STATE.container !== container) return;
                if (WR && !WR.isPreview() && WR.getRealChatId() !== WR.AUREALIS_ID) WR.switchTo(WR.getRealChatId());
                else if (STATE.view === 'home') renderHome();
            });
        } catch (e) {}
        // 🗺 劇情→地圖（vn_map_link.js）：這個聊天的位置記錄讀進來，主角在這張地圖上就重畫一次（標出「你在這裡」）
        try {
            const L = win.VN_MAP_LINK;
            if (L && L.load) L.load().then(() => { const h = _here(); if (h && h.zoneId && STATE.container === container && STATE.view === 'home') renderHome(); }).catch(() => {});
        } catch (e) {}
    }

    // 主角現在在哪（劇情最新一章的最後一場）：{ zoneId, facKey, place }；沒接到就 null
    function _here() { try { const L = win.VN_MAP_LINK; return (L && L.getHere) ? L.getHere() : null; } catch (e) { return null; } }
    // ── 別的玩法借地圖出門（例：素顏企劃週日外出）：setGuest({ title, tip, spots:[{ id, zone, fac, label, sub }], extra:[{ id, label, icon }], go(id), onClose() })
    //   地圖上那幾個地點掛金色標記、左下一張小卡列出能去的地方；點了交回給那個玩法（go），地圖先關掉。關地圖時叫 onClose。
    //   只認奧瑞亞預設世界（spots 的 zone／fac 是 map_data 的代號）；換到別的世界就不畫。
    let _guest = null;
    function _guestOn() { const w = WORLD() && WORLD().getCurrentWorld(); return !!(_guest && w && w.isDefault); }
    function _guestSpot(zoneId, facKey) { return _guestOn() ? (_guest.spots || []).find(s => s.zone === zoneId && s.fac === facKey) || null : null; }
    function _guestZone(zoneId) { return _guestOn() && (_guest.spots || []).some(s => s.zone === zoneId); }
    function _guestGo(id) { const g = _guest; if (!g) return; _guest = null; exitMap(); try { g.go(id); } catch (e) { console.warn('[Map] guest go', e); } }
    function _guestPaint() {
        const box = document.querySelector('.am-container');
        if (!box) return;
        let card = box.querySelector('.am-guest');
        if (!_guestOn()) { if (card) card.remove(); return; }
        if (!card) {
            card = document.createElement('div'); card.className = 'am-guest';
            card.addEventListener('click', (e) => { const b = e.target.closest('[data-guest]'); if (b) _guestGo(b.dataset.guest); });
            box.appendChild(card);
        }
        const g = _guest, zn = (z) => { const d = WORLD().getZone(z); return d ? String(d.name || z).replace(/^[A-Za-z ]+\s/, '') : z; };
        // 進到區裡：小卡縮到左上、只列這一區的地點（不然會蓋住區裡下半部的圖釘）
        const inZone = STATE.view === 'zone' && STATE.currentZoneId;
        const spots = inZone ? (g.spots || []).filter(sp => sp.zone === STATE.currentZoneId) : (g.spots || []);
        card.classList.toggle('is-zone', !!inZone);
        if (inZone && !spots.length) { card.remove(); return; }
        card.innerHTML = `<div class="am-guest-head"><i class="fa-solid fa-star"></i>${_h(g.title || '')}</div>${g.tip && !inZone ? `<div class="am-guest-tip">${_h(g.tip)}</div>` : ''}`
            + `<div class="am-guest-list">${spots.map(sp => `<button type="button" class="am-guest-go" data-guest="${_h(sp.id)}"><b>${_h(sp.label)}</b><small>${_h(zn(sp.zone))}${sp.sub ? '・' + _h(sp.sub) : ''}</small></button>`).join('')}`
            + `${(inZone ? [] : g.extra || []).map(x => `<button type="button" class="am-guest-go is-extra" data-guest="${_h(x.id)}"><b><i class="fa-solid ${_h(x.icon || 'fa-house')}"></i>${_h(x.label)}</b>${x.sub ? `<small>${_h(x.sub)}</small>` : ''}</button>`).join('')}</div>`;
    }
    function setGuest(g) {   // 先設好再開地圖（showOsApp('map')）：打開時首頁照這份畫；地圖已經開著就當場重畫
        _guest = g || null;
        if (_guest) _guest.__armed = true;
        const box = document.querySelector('.am-container');
        if (!box || !box.isConnected || !box.offsetParent) return;
        if (STATE.view === 'home') renderHome(); else if (STATE.view === 'zone' && STATE.currentZoneId) enterZone(STATE.currentZoneId);
    }

    const HERE_BADGE = '<span class="am-here" title="你在這裡"><i class="fa-solid fa-location-crosshairs"></i></span>';
    function _hereZone(zid) { const h = _here(); return !!(h && h.zoneId && h.zoneId === zid); }
    function _hereFac(zid, key) { const h = _here(); return !!(h && h.zoneId === zid && h.facKey === key); }

    function renderStructure() {
        if (!STATE.container) return;
        
        const PX = _px();
        STATE.container.innerHTML = `
            <div class="am-container am-pxb pxb-win">
                <div class="am-backdrop" id="am-bg"></div>

                <div id="am-preview-banner" style="display:none; position:absolute; top:0; left:0; right:0; z-index:30; background:linear-gradient(90deg, rgba(255,140,0,0.85), rgba(220,80,0,0.85)); color:#fff; padding:6px 12px; font-size:11px; font-family:'Cinzel'; letter-spacing:2px; text-align:center; cursor:pointer;"
                     onclick="window.AUREALIS_MAP.exitPreview()">
                    <i class="fa-solid fa-eye"></i> PREVIEW MODE — <span id="am-preview-name"></span> · 點此返回當前世界
                </div>

                <div class="am-header">
                    <button type="button" class="am-hbtn am-hback pxb-btn is-ic" onclick="window.AUREALIS_MAP.handleBack()" title="返回" aria-label="返回"><i class="fa-solid fa-chevron-left"></i></button>
                    <div class="am-head-ttl" id="am-main-title"></div>
                    <div class="am-head-acts">
                        <button type="button" class="am-hbtn pxb-btn" onclick="window.AUREALIS_MAP.showMapSettings()" title="地圖設置" aria-label="地圖設置"><i class="fa-solid fa-gear"></i><span>設定</span></button>
                        <button type="button" class="am-hbtn pxb-btn" onclick="window.AUREALIS_MAP.showWorldManager()" title="多世界管理" aria-label="多世界管理"><i class="fa-solid fa-globe"></i><span>世界</span></button>
                        <button type="button" class="am-hbtn pxb-btn" onclick="window.AUREALIS_MAP.generateSchedules()" title="生成/重生角色排程" aria-label="排程"><i class="fa-solid fa-clipboard-list"></i><span>排程</span></button>
                        <button type="button" class="am-hbtn pxb-btn" onclick="window.AUREALIS_MAP.refreshEvents()" title="刷新情報" aria-label="情報"><i class="fa-solid fa-satellite-dish"></i><span>情報</span></button>
                        <button type="button" class="am-hbtn pxb-btn" onclick="window.AUREALIS_MAP.showIntelBook()" title="打聽到的人物情報" aria-label="情報簿"><i class="fa-solid fa-address-book"></i><span>情報簿</span></button>
                        <button type="button" class="am-hbtn pxb-btn is-danger" onclick="window.AUREALIS_MAP.clearAllData()" title="清除這個世界的地圖資料" aria-label="清除"><i class="fa-solid fa-trash-can"></i><span>清除</span></button>
                    </div>
                </div>

                <div id="am-home-layer" class="am-home-layer active">
                    <div class="am-zone-selector" id="am-zone-selector"></div>
                </div>

                <div id="am-inner-layer" class="am-inner-layer">
                    <div class="am-grid-view" id="am-grid"></div>
                </div>

                <div id="am-detail-view" class="am-detail-overlay"><div class="am-detail-in">
                    <div class="am-detail-header">
                        <button type="button" class="am-btn-icon am-detail-back" onclick="window.AUREALIS_MAP.closeDetail()" title="返回" aria-label="返回"><i class="fa-solid fa-chevron-left"></i></button>
                        <div class="am-detail-title-wrap">
                            <div class="am-detail-zone" id="am-detail-zone-text"></div>
                            <div class="am-detail-facility" id="am-detail-facility-text"></div>
                        </div>
                    </div>
                    <div class="am-center-stage">
                        <div id="am-mission-area" class="am-mission-card"></div>
                        
                        <div id="am-scan-results" class="am-scan-results">
                            <div id="am-intro-container" class="am-intro-box"></div>
                            <div id="am-char-grid" class="am-scene-stage"></div>
                        </div>
                    </div>
                    <div class="am-detail-footer">
                        <button id="am-scan-btn" class="am-scan-btn" onclick="window.AUREALIS_MAP.scanForCharacters()"><span><i class="fa-solid fa-magnifying-glass"></i></span> 探索此地</button>
                        <button id="am-theater-btn" class="am-scan-btn" onclick="window.AUREALIS_MAP.playFacilityTheater()"><span><i class="fa-solid fa-masks-theater"></i></span> 小劇場</button>
                    </div>
                </div></div>

                <div id="am-char-modal" class="am-modal-overlay"></div>
                <div id="am-mission-confirm-modal" class="am-modal-overlay"></div>
                ${PX ? PX.foot({ name: 'AUREALIS', mid: '', end: 'CITY MAP' }) : ''}
            </div>
        `;
        _netOn(STATE.container.querySelector('.am-container'));
    }

    function renderHome() {
        queueMicrotask(_guestPaint);
        // 首頁那張全城大圖不在這裡先拆：打開地圖時首頁會畫好幾次（剛開、讀完故事時鐘、讀完主角位置），
        //   同一張圖同一組圖釘每次拆掉重掛＝大圖重新處理，剛好落在切塊進場那一秒就卡住。
        //   改成走到不是圖片地圖的那幾條才拆（_imapUnmount），圖片地圖那條自己比對要不要重掛（_renderHomeImage）。
        if (!_imapHomeAlive()) _imapUnmount();
        const bg = document.getElementById('am-bg');
        const homeLayer = document.getElementById('am-home-layer');
        const innerLayer = document.getElementById('am-inner-layer');
        const title = document.getElementById('am-main-title');
        // 地圖畫面已經被別的 app 清掉（STATE.container 還留著舊的那格）→ 沒東西可畫，下次打開地圖會整份重建
        if (!bg || !homeLayer || !innerLayer || !title) return;
        _footTime();

        // 全頁底色維持奧瑞亞固定圖（就算 marker 模式也保留作氛圍底色）
        const _homeBg = getHomeBackground();
        bg.style.backgroundImage = _homeBg ? `url('${_homeBg}')` : '';
        bg.classList.remove('blur');

        // 預先準備 worldMap URL（marker 模式時貼到 selector 上，跟 marker 座標 100% 對齊）
        const _world = WORLD() ? WORLD().getCurrentWorld() : null;
        const worldMapUrl = (_world && _world.worldMap && _world.worldMap.backdropUrl) ? _world.worldMap.backdropUrl : null;

        homeLayer.classList.add('active');
        innerLayer.classList.remove('active');

        const selector = document.getElementById('am-zone-selector');

        // 🔥 V2.0：判斷是否需要初始化此世界
        if (win.WORLD_RUNTIME && win.WORLD_RUNTIME.needsInit && win.WORLD_RUNTIME.needsInit()) {
            _setTitle('');
            _imapUnmount();
            // 🚨 上一個世界是地圖模式的話，這兩個 class 跟背景還掛著：am-marker-mode 帶 pointer-events:none，
            //    下面兩顆按鈕會點不動，背景也還是上一個世界的地圖
            selector.classList.remove('am-marker-mode', 'am-imap-mode');
            selector.style.backgroundImage = '';
            selector.innerHTML = `
                <div class="am-navi-entry">
                    <div class="am-navi-left">
                        <div class="am-navi-block">
                            <div class="am-navi-section-label"><i class="fa-solid fa-caret-right"></i> NAVIGATION TERMINAL</div>
                            <h2 class="am-navi-cn-title">出門導航終端</h2>
                            <div class="am-navi-en-sub">AUREALIS NAVI SYS_01</div>
                            <p class="am-navi-desc">尚未建立當前世界地圖資料。<br>LUNA-VII 將根據當前角色卡、世界書與劇情上下文，生成可探索的區域、設施與角色排程。</p>
                        </div>
                        <div class="am-navi-letter">
                            <div class="am-navi-letter-head">
                                <span class="am-navi-letter-title">瀅瀅的話</span>
                                <span class="am-navi-letter-clip"><i class="fa-solid fa-paperclip"></i></span>
                            </div>
                            <p class="am-navi-letter-body">還沒決定去哪裡嗎？<br>沒關係，<br>我們先把世界的門牌<br>找出來。</p>
                            <div class="am-navi-letter-sign">— Yingying ♡</div>
                        </div>
                    </div>

                    <div class="am-navi-center">
                        <div class="am-navi-frame">
                            <span class="am-navi-corner tl"></span>
                            <span class="am-navi-corner tr"></span>
                            <span class="am-navi-corner bl"></span>
                            <span class="am-navi-corner br"></span>
                            <div class="am-navi-no-data">NO MAP DATA</div>
                            <div class="am-navi-no-data-sub">WAITING FOR WORLD INITIALIZATION</div>
                            <div class="am-navi-divider"></div>
                            <div class="am-navi-no-data-hint">尚未生成當前世界地圖</div>
                            <div class="am-navi-progress-row">
                                <span class="am-navi-progress-label">SYSTEM STATUS · STANDBY</span>
                                <div class="am-navi-progress-bar"><div class="am-navi-progress-fill"></div></div>
                                <span class="am-navi-progress-val">0%</span>
                            </div>
                        </div>
                    </div>

                    <div class="am-navi-right">
                        <div class="am-navi-block">
                            <div class="am-navi-section-label-r">INITIALIZATION INFO</div>
                            <div class="am-navi-info-card">
                                <div class="am-navi-info-icon"><i class="fa-solid fa-user"></i></div>
                                <div class="am-navi-info-body">
                                    <div class="am-navi-info-title">角色卡</div>
                                    <div class="am-navi-info-val" id="am-navi-info-chars">未連接</div>
                                </div>
                            </div>
                            <div class="am-navi-info-card">
                                <div class="am-navi-info-icon"><i class="fa-solid fa-book-open"></i></div>
                                <div class="am-navi-info-body">
                                    <div class="am-navi-info-title">世界書</div>
                                    <div class="am-navi-info-val" id="am-navi-info-wb">未綁定</div>
                                </div>
                            </div>
                            <div class="am-navi-info-card">
                                <div class="am-navi-info-icon"><i class="fa-solid fa-clipboard"></i></div>
                                <div class="am-navi-info-body">
                                    <div class="am-navi-info-title">劇情上下文</div>
                                    <div class="am-navi-info-val" id="am-navi-info-chapter">尚未開始</div>
                                </div>
                            </div>
                            <div class="am-navi-info-card">
                                <div class="am-navi-info-icon"><i class="fa-solid fa-diamond"></i></div>
                                <div class="am-navi-info-body">
                                    <div class="am-navi-info-title">系統模型</div>
                                    <div class="am-navi-info-val">LUNA-VII v3.2.7</div>
                                </div>
                            </div>
                        </div>
                        <div class="am-navi-tips">
                            <div class="am-navi-tips-label">TIPS</div>
                            <p class="am-navi-tips-body"><i class="fa-solid fa-lightbulb"></i> 地圖生成時間會依據世界複雜度約需 10-30 秒，請稍候片刻。</p>
                        </div>
                    </div>

                    <div class="am-navi-actions">
                        <button class="am-navi-btn primary" onclick="window.AUREALIS_MAP.initCurrentWorld()">
                            <span class="am-navi-btn-icon">⊕</span>
                            <div class="am-navi-btn-text">
                                <div class="am-navi-btn-title">生成此世界地圖</div>
                                <div class="am-navi-btn-sub">根據當前資料進行動態生成</div>
                            </div>
                            <span class="am-navi-btn-arrow">›</span>
                        </button>
                        <button class="am-navi-btn primary" onclick="window.AUREALIS_MAP.initCurrentWorld({ painted: true })">
                            <span class="am-navi-btn-icon"><i class="fa-solid fa-map"></i></span>
                            <div class="am-navi-btn-text">
                                <div class="am-navi-btn-title">直接畫地圖</div>
                                <div class="am-navi-btn-sub">不用生圖，幾秒就好</div>
                            </div>
                            <span class="am-navi-btn-arrow">›</span>
                        </button>
                        <button class="am-navi-btn secondary" onclick="window.AUREALIS_MAP.useAurealisFallback()">
                            <span class="am-navi-btn-icon"><i class="fa-solid fa-city"></i></span>
                            <div class="am-navi-btn-text">
                                <div class="am-navi-btn-title">使用奧瑞亞預設城市</div>
                                <div class="am-navi-btn-sub">載入 Aurelia Core 預設區域</div>
                            </div>
                            <span class="am-navi-btn-arrow">›</span>
                        </button>
                    </div>
                </div>
            `;

            // 動態填入 INITIALIZATION INFO（角色卡 / 世界書 / 劇情上下文）
            try {
                const ctx = (win.SillyTavern && win.SillyTavern.getContext) ? win.SillyTavern.getContext() : null;
                const charName = ctx && ctx.characters && ctx.characters[ctx.characterId] ? ctx.characters[ctx.characterId].name : null;
                const lbName = win.TavernHelper && win.TavernHelper.getCurrentCharPrimaryLorebook ? win.TavernHelper.getCurrentCharPrimaryLorebook() : null;
                const msgCount = ctx && ctx.chat ? ctx.chat.length : 0;

                const cE = document.getElementById('am-navi-info-chars');
                const wE = document.getElementById('am-navi-info-wb');
                const chE = document.getElementById('am-navi-info-chapter');
                if (cE && charName) cE.textContent = charName;
                if (wE && lbName) wE.textContent = lbName;
                if (chE) chE.textContent = msgCount > 0 ? `${msgCount} 則訊息` : '尚未開始';
            } catch(e) { console.warn('[Map] 動態資訊填入失敗', e); }

            return;
        }

        const world = WORLD() ? WORLD().getCurrentWorld() : null;
        const _wname = (world && world.name ? world.name : 'AUREALIS').toUpperCase();
        _setTitle(_wname, 'City Map');
        _footSet(_wname, 'CITY MAP');

        const zoneIds = WORLD() ? WORLD().getZoneIds() : [];
        const labels = { 'A': 'Central', 'B': 'Nocturne', 'C': 'Horizon', 'D': 'Ivory', 'E': 'Spire', 'F': 'Aetherdock', 'G': 'Mirage' };
        const dynamicId = win.WORLD_RUNTIME ? win.WORLD_RUNTIME.DYNAMIC_ZONE_ID : 'Z_DYNAMIC';

        // 動態區永遠排最後
        const sortedIds = zoneIds.slice().sort((a, b) => {
            if (a === dynamicId) return 1;
            if (b === dynamicId) return -1;
            return 0;
        });

        // marker 模式：所有非動態區都有 mapX/mapY 才啟用（動態區允許沒座標，後面用右下角 fallback）
        const realZoneIds = sortedIds.filter(id => id !== dynamicId);
        const useMarkerMode = realZoneIds.length > 0 && realZoneIds.every(id => {
            const z = WORLD().getZone(id);
            return z && typeof z.mapX === 'number' && typeof z.mapY === 'number';
        });

        if (useMarkerMode) {
            _imapUnmount();
            selector.classList.add('am-marker-mode');
            // 把 worldMap 直接貼到 selector 上：marker 用 % 浮在這層，座標 100% 對齊
            // 直接畫的世界：照這個容器現在的寬高現畫，圖釘才落在畫出來的區塊上（存的那張是 16:10 備用）
            const _rect = selector.getBoundingClientRect();
            const _paintedUrl = (win.WORLD_PAINTER && _world && _world.worldMap && _world.worldMap.painted)
                ? win.WORLD_PAINTER.homeUrl(_world, _rect.width, _rect.height) : '';
            if (_paintedUrl || worldMapUrl) {
                selector.style.backgroundImage = `url('${_paintedUrl || worldMapUrl}')`;
            } else {
                selector.style.backgroundImage = '';
            }
            selector.innerHTML = sortedIds.map(id => {
                const zone = WORLD().getZone(id);
                const isDynamic = (id === dynamicId) || (zone && zone.isDynamic);
                const hasEvent = Object.values(STATE.activeEvents).some(ev => ev.zoneId === id);
                const dotHtml = hasEvent ? `<div class="am-zone-dot"></div>` : '';
                const safeId = _js(id);   // 區代號是生成世界時模型取的 JSON 鍵

                // 沒座標的動態區放右下角，避免疊在主要 zone 上
                const mx = (zone && typeof zone.mapX === 'number') ? zone.mapX : (isDynamic ? 92 : 50);
                const my = (zone && typeof zone.mapY === 'number') ? zone.mapY : (isDynamic ? 88 : 50);
                const icon = (zone && zone.icon) ? _mi(zone.icon) : (isDynamic ? '<i class="fa-solid fa-hurricane"></i>' : '<i class="fa-solid fa-globe"></i>');   // 區域圖示是 AI 給的 emoji；沒給才用 FA
                const labelText = _h((zone && zone.name) ? zone.name : 'ZONE');

                return `
                <div class="am-zone-marker${_hereZone(id) ? ' is-here' : ''}" style="left:${mx}%; top:${my}%;" onclick="window.AUREALIS_MAP.enterZone('${safeId}')">
                    ${dotHtml}${_hereZone(id) ? HERE_BADGE : ''}
                    <div class="am-zone-marker-emoji">${icon}</div>
                    <div class="am-zone-marker-label">${labelText}</div>
                </div>
                `;
            }).join('');
            return;
        }

        // === 圖片地圖：奧瑞亞預設世界用全城斜俯視圖 + 七區入口圖釘（map_image.js）===
        if (_imapHomeReady(world)) {
            _renderHomeImage(selector, sortedIds, dynamicId, labels, () => _renderHomeCards(selector, sortedIds, dynamicId, labels));
            return;
        }
        _renderHomeCards(selector, sortedIds, dynamicId, labels);
    }

    // === 圖片地圖（map_image.js）：只給奧瑞亞預設世界；圖載不到就退回原本的格子 ===
    function _imap() { return win.AUREALIS_MAP_IMAGE || window.AUREALIS_MAP_IMAGE || null; }
    function _imapUnmount() { const m = _imap(); if (m) m.destroyActive(); _zpDrop(); }
    // 首頁的圖片地圖舞台還掛在畫面上（沒被別的畫面換掉）
    function _imapHomeAlive() {
        const m = _imap(), a = m && m.activeHandle ? m.activeHandle() : null;
        return !!(a && a.stage && a.stage.id === 'am-imap-home' && a.stage.isConnected);
    }
    function _imapHomeReady(world) { const m = _imap(); return !!(m && world && world.isDefault && m.has('CITY')); }

    // 程式畫的全城（city_painter.js）：時段照故事時鐘，同一個時段畫一次（存在 city_painter 的快取），圖釘位置跟著畫出來的圖
    const _cp = () => { const P = win.CITY_PAINTER || window.CITY_PAINTER; return P && P.cityFor ? P : null; };
    let _cityTok = 0;
    async function _renderHomeImage(selector, sortedIds, dynamicId, labels, onFail) {
        const m = _imap(), CP = _cp();
        const my = ++_cityTok;
        let vec = null;
        if (CP) {
            // 還沒掛過：先放一個空舞台（有 LOADING 字），畫好再掛
            if (!_imapHomeAlive()) { _imapUnmount(); selector.classList.remove('am-marker-mode'); selector.classList.add('am-imap-mode'); selector.style.backgroundImage = ''; selector.innerHTML = '<div class="am-imap-stage am-imap" id="am-imap-home"><div class="am-imap-loading">LOADING</div></div>'; }
            try { const time = await m.pickTime(); vec = await CP.cityFor(time); } catch (e) { console.warn('[Map] 全城圖畫不出來，改用舊圖', e); vec = null; }
            if (my !== _cityTok || !selector.isConnected) return;   // 等的時候又重畫了一次，或地圖關了
        }
        const coords = {};
        (vec ? vec.pins : m.pinsOf('CITY')).forEach(p => { coords[p.id] = p; });
        const pins = [], chips = [];
        sortedIds.forEach(id => {
            const zone = WORLD().getZone(id);
            const isDynamic = (id === dynamicId) || (zone && zone.isDynamic);
            const hasEvent = Object.values(STATE.activeEvents).some(ev => ev.zoneId === id);
            const safeId = _js(id);
            if (isDynamic || !coords[id]) {
                // 圖上沒座標的區（動態漂流區）→ 右下角一張原本的入口卡
                const facCount = zone && zone.facilities ? Object.keys(zone.facilities).length : 0;
                chips.push(`<div class="am-zone-entrance am-zone-entrance-dyn" onclick="window.AUREALIS_MAP.enterZone('${safeId}')">${hasEvent ? '<div class="am-zone-dot"></div>' : ''}${_hereZone(id) ? HERE_BADGE : ''}<div class="am-zone-emoji"><i class="fa-solid fa-hurricane"></i></div><div class="am-zone-label">DRIFT · ${facCount}</div></div>`);
                return;
            }
            const name = (zone && zone.name) ? zone.name : (labels[id] || id);
            pins.push({
                id, x: coords[id].x, y: coords[id].y,
                html: `${hasEvent ? '<span class="am-zone-dot"></span>' : ''}${_hereZone(id) ? HERE_BADGE : ''}${_guestZone(id) ? '<span class="am-guest-mark"><i class="fa-solid fa-star"></i></span>' : ''}<span class="am-imap-pin-letter">${_h(id)}</span><span class="am-imap-pin-label">${_h(name)}</span>`,
                onClick: (zid, cam) => enterZone(zid, { wipe: true, cam }),
            });
        });
        // 同一張圖、同一組圖釘和漂流卡、舞台還掛著：不拆掉重掛，只重挑時段（時段沒變就什麼都不做）
        const mapId = vec ? 'CITYSVG' : 'CITY';
        const sig = JSON.stringify([pins.map(p => [p.id, p.x, p.y, p.html]), chips, vec ? vec.time : '']);
        const a = m.activeHandle ? m.activeHandle() : null;
        if (a && a.mapId === mapId && a.sig === sig && a.stage && a.stage.id === 'am-imap-home' && a.stage.isConnected && selector.contains(a.stage)) {
            if (a.retime) a.retime();
            return;
        }
        _imapUnmount();
        selector.classList.remove('am-marker-mode');
        selector.classList.add('am-imap-mode');
        selector.style.backgroundImage = '';
        selector.innerHTML = '<div class="am-imap-stage" id="am-imap-home"></div>';
        chips.forEach(html => { const chip = document.createElement('div'); chip.className = 'am-imap-dyn'; chip.innerHTML = html; selector.appendChild(chip); });
        const stage = document.getElementById('am-imap-home');
        const intro = _cityIntro; _cityIntro = false;
        const fail = () => { selector.classList.remove('am-imap-mode'); selector.querySelectorAll('.am-imap-dyn').forEach(n => n.remove()); onFail(); };
        if (vec) {
            m.mount(stage, { mapId, city: true, raster: vec.raster, w: vec.w, h: vec.h, time: vec.time, live: vec.live, midAt: 1.8, maxK: 9, maxCover: 6, pins, sig, intro, onPress: (zid) => _zonePrep(zid), flyLead: 200, onFail: fail });
        } else m.mount(stage, { mapId: 'CITY', pins, sig, intro, onPress: (zid) => _zonePrep(zid), flyLead: 200, onFail: fail });
    }

    function _renderHomeCards(selector, sortedIds, dynamicId, labels) {
        // === fallback：卡片 grid 模式（動態世界 / 舊存檔沒 mapX/mapY / 圖片載不到 用這個）===
        _imapUnmount();
        selector.classList.remove('am-marker-mode', 'am-imap-mode');
        selector.style.backgroundImage = '';
        selector.innerHTML = sortedIds.map(id => {
            const hasEvent = Object.values(STATE.activeEvents).some(ev => ev.zoneId === id);
            const dotHtml = hasEvent ? `<div class="am-zone-dot"></div>` : '';
            const zone = WORLD().getZone(id);
            const isDynamic = (id === dynamicId) || (zone && zone.isDynamic);
            const facCount = zone && zone.facilities ? Object.keys(zone.facilities).length : 0;

            if (isDynamic) {
                return `
                <div class="am-zone-entrance" onclick="window.AUREALIS_MAP.enterZone('${_js(id)}')"
                     style="border-style:dashed; border-color:rgba(255,140,66,0.6); background:rgba(40,15,5,0.4);">${_hereZone(id) ? HERE_BADGE : ''}
                    <div style="font-size:32px;"><i class="fa-solid fa-hurricane"></i></div>
                    <div class="am-zone-label" style="color:#ffaa50;">DRIFT · ${facCount}</div>
                </div>`;
            }

            // 奧瑞亞 7 區用單字母（A-G 是設計感）；其他用 zone.icon；都沒有就用地球圖示
            const aurealisLetters = { A: true, B: true, C: true, D: true, E: true, F: true, G: true };
            const isAurealisLetter = aurealisLetters[id] === true && id.length === 1;
            const zoneIcon = (zone && zone.icon) ? _mi(zone.icon) : '';
            const zoneName = (zone && zone.name) ? zone.name : 'ZONE';
            const labelText = _h(labels[id] || zoneName);
            const safeId = _js(id);

            const topDisplay = zoneIcon
                ? `<div class="am-zone-emoji">${zoneIcon}</div>`
                : isAurealisLetter
                    ? `<div class="am-zone-letter">${id}</div>`
                    : `<div class="am-zone-emoji"><i class="fa-solid fa-globe"></i></div>`;

            return `
            <div class="am-zone-entrance" onclick="window.AUREALIS_MAP.enterZone('${safeId}')">
                ${dotHtml}${_hereZone(id) ? HERE_BADGE : ''}
                ${topDisplay}
                <div class="am-zone-label">${labelText}</div>
            </div>
        `}).join('');
    }

    // 🔥 V2.0：初始化當前 chatId 對應的動態世界
    // opts.painted：直接畫（模型只列清單、地圖由 world_painter 畫，不生圖）
    async function initCurrentWorld(opts) {
        const painted = !!(opts && opts.painted);
        if (blockIfPreview('初始化世界')) return;
        if (!win.WORLD_GENERATOR) {
            if (AUI.toastr) AUI.toastr.error('世界生成器未就緒', 'Map');
            return;
        }
        const selector = document.getElementById('am-zone-selector');
        if (selector) {
            selector.innerHTML = `
                <div class="am-navi-loading">
                    <div class="am-navi-loading-frame">
                        <span class="am-navi-corner tl"></span>
                        <span class="am-navi-corner tr"></span>
                        <span class="am-navi-corner bl"></span>
                        <span class="am-navi-corner br"></span>
                        <div class="am-navi-loading-spinner"></div>
                        <div class="am-navi-loading-title">GENERATING</div>
                        <div class="am-navi-loading-sub">${painted ? 'AI IS LISTING THE PLACES' : 'AI IS DRAFTING THE WORLD MAP'}</div>
                        <div class="am-navi-divider"></div>
                        <div class="am-navi-loading-status" id="am-gen-status">正在掃描世界書...</div>
                    </div>
                </div>
            `;
        }
        const statusEl = () => document.getElementById('am-gen-status');
        const ok = await win.WORLD_GENERATOR.generateForCurrentChat((stage, msg) => {
            const el = statusEl();
            if (el) el.innerText = msg || stage;
            console.log('[Map] 生成進度:', stage, msg);
        }, { painted });
        if (ok) {
            renderHome();
            if (AUI.toastr) AUI.toastr.success('世界已生成', 'Map');
        } else {
            renderHome();
            if (AUI.toastr) AUI.toastr.error('生成失敗，請看 console', 'Map');
        }
    }

    // 🔥 V2.0：用奧瑞亞當作這個聊天室的預設世界
    function useAurealisFallback() {
        if (win.WORLD_RUNTIME && win.WORLD_RUNTIME.useAurealisAsFallback) {
            win.WORLD_RUNTIME.useAurealisAsFallback();
            renderHome();
        }
    }

    // 🔥 V4.0：預覽模式守門 — 互動操作呼叫前先檢查
    function blockIfPreview(actionName) {
        if (win.WORLD_RUNTIME && win.WORLD_RUNTIME.isPreview && win.WORLD_RUNTIME.isPreview()) {
            const msg = `預覽模式：「${actionName || '此操作'}」需要你切到對應角色卡才能執行（不同角色卡是獨立世界書）`;
            if (AUI.toastr) AUI.toastr.warning(msg, 'Map');
            else AUI.alert(msg);
            return true;
        }
        return false;
    }

    // 🔥 V4.0：更新預覽橫幅顯示
    function updatePreviewBanner() {
        const banner = document.getElementById('am-preview-banner');
        if (!banner) return;
        const inPreview = win.WORLD_RUNTIME && win.WORLD_RUNTIME.isPreview && win.WORLD_RUNTIME.isPreview();
        if (inPreview) {
            const w = win.WORLD_RUNTIME.getCurrentWorld();
            const name = (w && w.name) || '???';
            const nameEl = document.getElementById('am-preview-name');
            if (nameEl) nameEl.textContent = name;
            banner.style.display = 'block';
        } else {
            banner.style.display = 'none';
        }
    }

    // 🔥 V4.0：退出預覽，回到當前 chatId 對應的世界
    async function exitPreviewMap() {
        if (win.WORLD_RUNTIME && win.WORLD_RUNTIME.exitPreview) {
            await win.WORLD_RUNTIME.exitPreview();
            updatePreviewBanner();
            renderHome();
            if (AUI.toastr) AUI.toastr.info('已返回當前世界', 'Map');
        }
    }

    // 地圖設置面板（精簡版）
    function showMapSettings() {
        const modal = document.getElementById('am-char-modal');
        modal.innerHTML = `
            <div class="am-modal-card" style="max-width:380px; max-height:85vh; display:flex; flex-direction:column;" onclick="event.stopPropagation()">
                <div style="padding:14px 16px 10px; border-bottom:1px solid #222;">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <h3 style="margin:0; color:#D4AF37; font-family:'Cinzel'; letter-spacing:2px;"><i class="fa-solid fa-gear"></i> 地圖設置</h3>
                        <span class="am-btn-icon" onclick="window.AUREALIS_MAP.closeModal()" style="font-size:18px;">×</span>
                    </div>
                </div>

                <div style="padding:14px 16px; overflow-y:auto; flex:1;">
                    <div style="color:#aaa; font-size:11px; margin:0 0 6px; letter-spacing:1px; font-family:'Cinzel';">SCENE MAP</div>
                    <div style="background:rgba(20,20,20,0.4); border:1px solid #333; border-radius:6px; padding:10px; margin-bottom:8px;">
                        <label style="display:flex; align-items:center; gap:10px; cursor:pointer;">
                            <input type="checkbox" id="scenemap-backdrop-auto"
                                ${(win.SCENE_MAP_ENGINE && win.SCENE_MAP_ENGINE.isBackdropAuto && win.SCENE_MAP_ENGINE.isBackdropAuto()) ? 'checked' : ''}
                                style="width:18px; height:18px; accent-color:#D4AF37;">
                            <div style="flex:1;">
                                <div style="color:#D4AF37; font-weight:bold; font-size:13px;">自動補底板圖</div>
                                <div style="color:#888; font-size:10px; margin-top:2px;">用「設置 → 圖片 → 生成分配」的「小地圖」生成底圖。關閉可省流量，仍顯示地標。</div>
                            </div>
                        </label>
                    </div>
                    <button class="amt-entry" onclick="window.AUREALIS_MAP.showMapTheaterLog()">
                        <span class="amt-entry-tx">
                            <span class="amt-entry-title"><i class="fa-solid fa-masks-theater"></i> 番外記事</span>
                            <span class="amt-entry-sub">設施小劇場的記事，會回饋給正文</span>
                        </span>
                        <span class="amt-entry-arrow">›</span>
                    </button>
                </div>

                <div style="padding:10px 16px; border-top:1px solid #222; display:flex; gap:6px;">
                    <button class="am-btn-full am-btn-main" style="padding:8px; border-radius:4px; cursor:pointer; font-size:11px;"
                            onclick="window.AUREALIS_MAP._mapSaveSettings()"><i class="fa-solid fa-floppy-disk"></i> 儲存並關閉</button>
                </div>
            </div>
        `;
        modal.classList.add('active');
        modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    }

    // 🎭 番外記事管理窗（地圖設置進入）：改字自動存 / 逐條刪 / 重壓縮 / 清空（清空=按兩次確認，Tauri 擋 window.confirm）
    function showMapTheaterLog() {
        const modal = document.getElementById('am-char-modal');
        const card = document.createElement('div');
        card.className = 'am-modal-card amt-card';
        card.onclick = (e) => e.stopPropagation();
        const render = () => {
            const list = _mapTheaterList();
            card.innerHTML = '';
            const head = document.createElement('div'); head.className = 'amt-head';
            const back = document.createElement('span'); back.className = 'am-btn-icon'; back.textContent = '‹';
            back.onclick = () => showMapSettings();
            const title = document.createElement('h3'); title.className = 'amt-title';
            title.innerHTML = '<i class="fa-solid fa-masks-theater"></i> 番外記事';
            const count = document.createElement('span'); count.className = 'amt-count'; count.textContent = list.length + ' 條';
            const close = document.createElement('span'); close.className = 'am-btn-icon'; close.textContent = '×';
            close.onclick = () => closeModal();
            head.append(back, title, count, close);
            const body = document.createElement('div'); body.className = 'amt-list';
            if (!list.length) {
                const empty = document.createElement('div'); empty.className = 'amt-empty';
                empty.textContent = '── 還沒有番外記事，去設施開一場小劇場吧 ──';
                body.appendChild(empty);
            }
            list.forEach((e, idx) => {
                const row = document.createElement('div'); row.className = 'amt-row' + (e.merged ? ' merged' : '');
                const rh = document.createElement('div'); rh.className = 'amt-row-head';
                const tt = document.createElement('span'); tt.className = 'amt-row-title';
                tt.textContent = (e.fac ? '〔' + e.fac + '〕' : '') + (e.pair || '');
                if (e.merged) tt.insertAdjacentHTML('afterbegin', '<i class="fa-solid fa-arrows-rotate"></i> ');
                const del = document.createElement('span'); del.className = 'amt-row-del'; del.textContent = '×'; del.title = '刪除這條';
                del.onclick = () => { const l = _mapTheaterList(); l.splice(idx, 1); _mapTheaterSaveList(l); render(); };
                rh.append(tt, del);
                const ta = document.createElement('textarea'); ta.className = 'amt-row-text'; ta.rows = 3; ta.value = e.brief || '';
                ta.addEventListener('change', () => { const l = _mapTheaterList(); if (l[idx]) { l[idx].brief = ta.value.trim(); _mapTheaterSaveList(l); } });
                row.append(rh, ta);
                body.appendChild(row);
            });
            const acts = document.createElement('div'); acts.className = 'amt-actions';
            const rec = document.createElement('button'); rec.className = 'am-btn-full am-btn-main';
            rec.textContent = '重壓縮';
            rec.onclick = async () => {
                rec.disabled = true; rec.textContent = '整理中…';
                const res = await _recompressMapTheaterLog();
                rec.disabled = false; rec.textContent = '重壓縮';
                if (AUI.toastr) AUI.toastr[res.ok ? 'success' : 'info'](res.msg, 'Map');
                render();
            };
            const clr = document.createElement('button'); clr.className = 'am-btn-full amt-danger';
            clr.textContent = '清空全部';
            clr.onclick = async () => {
                if (!(await AUI.confirm('清空全部小劇場？\n不可復原。', { okText: '清空' }))) return;
                _mapTheaterSaveList([]);
                render();
            };
            acts.append(rec, clr);
            card.append(head, body, acts);
        };
        render();
        modal.innerHTML = '';
        modal.appendChild(card);
        modal.classList.add('active');
        modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    }

    function _mapSaveSettings() {
        const scenemapBackdrop = document.getElementById('scenemap-backdrop-auto');
        if (scenemapBackdrop && win.SCENE_MAP_ENGINE && typeof win.SCENE_MAP_ENGINE.setBackdropAuto === 'function') {
            if (win.SCENE_MAP_ENGINE.setBackdropAuto(scenemapBackdrop.checked) === false) return;   // 沒存成：提示已跳，不報成功
        }
        if (AUI.toastr) AUI.toastr.success('設置已儲存', 'Map');
        closeModal();
    }

    // 🔥 V4.0：多世界管理器
    async function showWorldManager() {
        if (!win.OS_DB || typeof win.OS_DB.listWorlds !== 'function') {
            if (AUI.toastr) AUI.toastr.error('OS_DB 未就緒', 'Map');
            return;
        }
        let worlds = [];
        try { worlds = await win.OS_DB.listWorlds(); } catch (e) { console.error(e); }

        const realChatId = win.WORLD_RUNTIME.getRealChatId();
        const currentId = win.WORLD_RUNTIME.getCurrentWorldId();
        const inPreview = win.WORLD_RUNTIME.isPreview();

        // 預設世界（奧瑞亞）虛擬列為一張卡
        const cards = [];
        cards.push({
            worldId: win.WORLD_RUNTIME.AUREALIS_ID,
            name: '奧瑞亞（預設世界）',
            isDefault: true,
            zoneCount: win.AUREALIS_DATA ? win.AUREALIS_DATA.getZoneIds().length : 0,
            facilityCount: 0,
            scheduleCount: 0,
            timestamp: 0
        });

        worlds.forEach(w => {
            const zoneCount = w.zones ? Object.keys(w.zones).length : 0;
            let facilityCount = 0;
            if (w.zones) {
                Object.values(w.zones).forEach(z => {
                    facilityCount += Object.keys(z.facilities || {}).length;
                });
            }
            const scheduleCount = w.schedules ? Object.keys(w.schedules).length : 0;
            cards.push({
                worldId: w.worldId,
                name: w.name || '未命名世界',
                isDefault: false,
                zoneCount,
                facilityCount,
                scheduleCount,
                timestamp: w.timestamp || 0
            });
        });

        const overflow = cards.length > 11; // >10 個動態世界
        const fmtDate = (t) => {
            if (!t) return '—';
            try { return new Date(t).toLocaleString(); } catch (e) { return '—'; }
        };

        const cardsHtml = cards.map(c => {
            const isCurrent = c.worldId === currentId;
            const isReal = c.worldId === realChatId;
            const tag = isReal ? '目前這個故事所在的世界'
                              : (isCurrent && inPreview ? '預覽中' : '');
            const tagColor = isReal ? '#FFD700' : '#ff8c42';
            return `
                <div style="background:rgba(20,20,20,0.7); border:1px solid ${isReal?'#D4AF37':'#333'}; border-radius:8px; padding:10px 12px; margin-bottom:8px;">
                    <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:6px;">
                        <div style="flex:1; min-width:0;">
                            <div style="color:#D4AF37; font-weight:bold; font-size:15px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${_h(c.name)}">${_h(c.name)}</div>
                            ${tag ? `<div style="color:${tagColor}; font-size:12px; margin-top:2px;">${tag}</div>` : ''}
                        </div>
                    </div>
                    <div style="display:flex; gap:10px; font-size:12px; color:#aaa; margin-bottom:8px;">
                        <span><i class="fa-solid fa-map"></i> ${c.zoneCount} 區</span>
                        <span><i class="fa-solid fa-location-dot"></i> ${c.facilityCount} 設施</span>
                        <span><i class="fa-solid fa-clipboard"></i> ${c.scheduleCount} 排程</span>
                        ${c.isDefault ? '<span>（內建）</span>' : `<span><i class="fa-solid fa-clock"></i> ${fmtDate(c.timestamp)}</span>`}
                    </div>
                    <div style="display:flex; gap:6px;">
                        <button class="am-btn-full" style="padding:10px 12px; border-radius:6px; cursor:pointer; font-size:13px; background:${isCurrent?'#222':'#D4AF37'}; color:${isCurrent?'#666':'#000'}; border:none; ${isCurrent?'cursor:not-allowed;':''}"
                                ${isCurrent?'disabled':''}
                                onclick="window.AUREALIS_MAP._previewWorld('${_js(c.worldId)}')">
                            ${isCurrent?'（已顯示）':'切換顯示'}
                        </button>
                        ${c.isDefault ? '' : `
                            <button class="am-btn-full" style="padding:10px 12px; border-radius:6px; cursor:pointer; font-size:13px; background:#3a1010; color:#ff453a; border:1px solid #5a2020;"
                                    onclick="window.AUREALIS_MAP._deleteWorld('${_js(c.worldId)}')">
                                <i class="fa-solid fa-trash-can"></i> 刪除
                            </button>`}
                    </div>
                </div>
            `;
        }).join('');

        const modal = document.getElementById('am-char-modal');
        modal.innerHTML = `
            <div class="am-modal-card" style="max-width:420px; max-height:85vh; display:flex; flex-direction:column;" onclick="event.stopPropagation()">
                <div style="padding:14px 16px 10px; border-bottom:1px solid #222;">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <h3 style="margin:0; color:#D4AF37; font-family:'Cinzel'; letter-spacing:2px;"><i class="fa-solid fa-globe"></i> 多世界管理</h3>
                        <span class="am-btn-icon" onclick="window.AUREALIS_MAP.closeModal()" style="font-size:18px;">×</span>
                    </div>
                    ${overflow ? `<div style="margin-top:8px; padding:6px 8px; background:rgba(255,140,0,0.15); border:1px solid rgba(255,140,0,0.4); border-radius:4px; color:#ffaa50; font-size:13px;">
                        <i class="fa-solid fa-triangle-exclamation"></i> 已有 ${cards.length - 1} 個動態世界，建議清理舊資料
                    </div>` : ''}
                    <div style="font-size:12px; color:#666; margin-top:6px;"><i class="fa-solid fa-star"></i> 目前這個故事所在的世界。<i class="fa-solid fa-eye"></i> 下面可以預覽其他世界，但不能在裡面操作。</div>
                </div>
                <div style="padding:12px 14px; overflow-y:auto; flex:1;">${cardsHtml}</div>
                <div style="padding:10px 16px; border-top:1px solid #222; display:flex; gap:8px;">
                    <button class="am-btn-full" style="background:#3a1010; color:#ff7755; border:1px solid #5a2020; padding:11px; border-radius:6px; cursor:pointer; font-size:13px;"
                            onclick="window.AUREALIS_MAP._wipeAllDynamicWorlds()"><i class="fa-solid fa-broom"></i> 清空所有動態世界（保留奧瑞亞）</button>
                    <button class="am-btn-full am-btn-main" style="padding:11px; border-radius:6px; cursor:pointer; font-size:13px;"
                            onclick="window.AUREALIS_MAP.closeModal()">關閉</button>
                </div>
            </div>
        `;
        modal.classList.add('active');
        modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    }

    async function _previewWorld(worldId) {
        if (!win.WORLD_RUNTIME || !win.WORLD_RUNTIME.previewWorld) return;
        await win.WORLD_RUNTIME.previewWorld(worldId);
        updatePreviewBanner();
        renderHome();
        closeModal();
        if (AUI.toastr) {
            const inP = win.WORLD_RUNTIME.isPreview();
            AUI.toastr.info(inP ? '已切換到預覽模式' : '已切回當前世界', 'Map');
        }
    }

    async function _deleteWorld(worldId) {
        const ok = await AUI.confirm('確定刪除這個世界？所有區域、設施、排程都會永久消失。');
        if (!ok) return;
        try {
            await win.OS_DB.deleteWorldData(worldId);
            // 如果刪的是當前正在看的世界
            const currentId = win.WORLD_RUNTIME.getCurrentWorldId();
            if (worldId === currentId) {
                await win.WORLD_RUNTIME.exitPreview();
                await win.WORLD_RUNTIME.switchTo(win.WORLD_RUNTIME.getRealChatId());
                updatePreviewBanner();
                renderHome();
            }
            if (AUI.toastr) AUI.toastr.success('世界已刪除', 'Map');
            await showWorldManager(); // 重開 modal 刷新列表
        } catch (e) {
            console.error('[Map] 刪除世界失敗:', e);
            if (AUI.toastr) AUI.toastr.error('刪除失敗', 'Map');
        }
    }

    async function _wipeAllDynamicWorlds() {
        const ok = await AUI.confirm('確定清空「所有動態世界」？奧瑞亞會保留，但所有 AI 生成的世界都會消失。');
        if (!ok) return;
        try {
            const worlds = await win.OS_DB.listWorlds();
            for (const w of worlds) {
                await win.OS_DB.deleteWorldData(w.worldId);
            }
            await win.WORLD_RUNTIME.exitPreview();
            await win.WORLD_RUNTIME.switchTo(win.WORLD_RUNTIME.getRealChatId());
            updatePreviewBanner();
            renderHome();
            if (AUI.toastr) AUI.toastr.success(`已清空 ${worlds.length} 個世界`, 'Map');
            await showWorldManager();
        } catch (e) {
            console.error('[Map] 清空失敗:', e);
        }
    }

    // 🔥 V3.0：排程按鈕入口 — 有排程開時刻表，沒排程走生成流程
    async function generateSchedules() {
        if (!win.SCHEDULE_ENGINE) {
            if (AUI.toastr) AUI.toastr.error('排程引擎未就緒', 'Map');
            return;
        }
        if (!win.WORLD_RUNTIME || !win.WORLD_RUNTIME.getCurrentWorld()) {
            if (AUI.toastr) AUI.toastr.warning('請先初始化此世界', 'Map');
            return;
        }
        if (win.WORLD_RUNTIME.hasSchedules()) {
            showScheduleViewer();
            return;
        }
        if (blockIfPreview('生成排程')) return;
        await runScheduleGenerator();
    }

    async function runScheduleGenerator() {
        if (blockIfPreview('生成排程')) return;
        if (AUI.toastr) AUI.toastr.info('正在生成角色排程...', 'Map');
        const result = await win.SCHEDULE_ENGINE.generateSchedules((stage, msg) => {
            console.log('[Map] 排程進度:', stage, msg);
            if (stage === 'error' && AUI.toastr) AUI.toastr.error(msg, 'Map');
        });
        if (result && AUI.toastr) AUI.toastr.success('排程已生成', 'Map');
    }

    // === V3.0：時刻表查看器 ===
    let _scheduleViewerTab = null; // 當前選中時段，null = 用「現在」
    function showScheduleViewer() {
        const world = win.WORLD_RUNTIME.getCurrentWorld();
        const schedules = (world && world.schedules) || {};
        const charNames = Object.keys(schedules);
        if (charNames.length === 0) {
            if (AUI.toastr) AUI.toastr.warning('尚無排程資料', 'Map');
            return;
        }

        const periods = ['黎明','上午','下午','黃昏','晚上','午夜','凌晨'];
        const periodHours = { '黎明':'05-08', '上午':'08-12', '下午':'12-17', '黃昏':'17-19', '晚上':'19-23', '午夜':'23-02', '凌晨':'02-05' };
        const nowPeriod = win.SCHEDULE_ENGINE.getTimePeriod();
        if (!_scheduleViewerTab) _scheduleViewerTab = nowPeriod;

        const facMap = {}; // sceneId → "區/設施名（用 shortName 與地圖 icon 一致）"
        if (world.zones) {
            Object.keys(world.zones).forEach(zKey => {
                const z = world.zones[zKey];
                Object.keys(z.facilities || {}).forEach(fKey => {
                    const f = z.facilities[fKey];
                    const sid = f.sceneId || `${zKey}_${fKey}`;
                    const displayName = f.shortName || f.name || fKey;
                    facMap[sid] = `${z.name} / ${displayName}`;
                });
            });
        }
        const locName = (locId) => {
            if (!locId || locId === 'Home') return '家';
            return facMap[locId] || facMap[_legacy(locId)] || locId;
        };

        const tabsHtml = periods.map(p => {
            const isActive = p === _scheduleViewerTab;
            const isNow = p === nowPeriod;
            return `<div class="am-mode-opt ${isActive?'active':''}"
                onclick="window.AUREALIS_MAP._switchScheduleTab('${p}')"
                style="position:relative; ${isNow?'border-color:#FFD700; box-shadow:0 0 6px rgba(255,215,0,0.4);':''}">
                ${p}<div style="font-size:9px; opacity:0.6;">${periodHours[p]}</div>
                ${isNow?'<span style="position:absolute; top:-4px; right:-4px; font-size:10px;"><i class="fa-solid fa-clock"></i></span>':''}
            </div>`;
        }).join('');

        // 🔥 V5.0：即時狀態區（VN 抽取的 liveStates）
        const liveStates = (world.liveStates && Object.keys(world.liveStates).length > 0)
            ? world.liveStates : null;
        const liveHtml = liveStates ? `
            <div style="background:rgba(40,15,5,0.5); border:1px solid rgba(255,140,0,0.4); border-radius:6px; padding:10px; margin-bottom:10px;">
                <div style="color:#ffaa50; font-weight:bold; font-size:12px; margin-bottom:6px;"><i class="fa-solid fa-satellite-dish"></i> 即時狀態（VN 抽取，覆蓋排程）</div>
                ${Object.keys(liveStates).map(name => {
                    const s = liveStates[name];
                    const loc = s.location_id === 'Home' ? '家'
                        : (s.location_id && s.location_id.startsWith('DYNAMIC:'))
                            ? `<i class="fa-solid fa-hurricane"></i> ${_h(s.location_id.substring(8))}（地圖外）`
                            : _h(facMap[s.location_id] || facMap[_legacy(s.location_id)] || s.location_id);
                    const until = s.until_period ? `· 直到 ${_h(s.until_period)}` : '';
                    return `<div style="border-left:2px solid #ff8c42; padding:4px 0 4px 8px; margin-bottom:4px;">
                        <div style="font-size:11px;"><span style="color:#ffaa50; font-weight:bold;">${_h(name)}</span>
                            <span style="color:#aaa; margin-left:6px;"><i class="fa-solid fa-location-dot"></i> ${loc}</span>
                            <span style="color:#888; margin-left:6px; font-size:10px;">${until}</span></div>
                        ${s.action ? `<div style="color:#ddd; font-size:11px; margin-top:2px; font-style:italic;">${_h(s.action)}</div>` : ''}
                        ${s.dialogue ? `<div style="color:#fff; font-size:11px; margin-top:2px;">「${_h(s.dialogue)}」</div>` : ''}
                    </div>`;
                }).join('')}
            </div>
        ` : '';

        const charsHtml = liveHtml + charNames.map(name => {
            const periodData = schedules[name][_scheduleViewerTab];
            if (!Array.isArray(periodData) || periodData.length === 0) {
                return `<div style="background:rgba(20,20,20,0.6); border:1px solid #333; border-radius:6px; padding:10px; margin-bottom:8px;">
                    <div style="color:#D4AF37; font-weight:bold; margin-bottom:4px;"><i class="fa-solid fa-star"></i> ${_h(name)}</div>
                    <div style="color:#666; font-size:11px;">（此時段無排程）</div>
                </div>`;
            }
            const branches = periodData.map(b => {
                // 機率是模型寫的：只收數字，不然一個引號就從 style 屬性跑出去
                const prob = parseFloat(b.prob) || 0;
                const probBar = `<div style="background:#333; height:4px; border-radius:2px; overflow:hidden; margin-top:4px;">
                    <div style="background:#D4AF37; height:100%; width:${prob}%;"></div>
                </div>`;
                const catColor = { 'Work':'#6e45e2', 'Home':'#88d3ce', 'Outing':'#ff8c42' }[b.category] || '#aaa';
                return `<div style="border-left:2px solid ${catColor}; padding:6px 0 6px 8px; margin-bottom:6px;">
                    <div style="font-size:11px;">
                        <span style="color:${catColor}; font-weight:bold;">${_h(b.category)}</span>
                        <span style="color:#999; margin-left:6px;">${_h(b.prob)}%</span>
                        <span style="color:#aaa; margin-left:6px;"><i class="fa-solid fa-location-dot"></i> ${_h(locName(b.location_id))}</span>
                    </div>
                    <div style="color:#ddd; font-size:11px; margin-top:3px; font-style:italic;">${_h(b.action || '')}</div>
                    <div style="color:#fff; font-size:11px; margin-top:2px;">「${_h(b.dialogue || '...')}」</div>
                    ${probBar}
                </div>`;
            }).join('');
            return `<div style="background:rgba(20,20,20,0.6); border:1px solid #333; border-radius:6px; padding:10px; margin-bottom:8px;">
                <div style="color:#D4AF37; font-weight:bold; margin-bottom:6px;"><i class="fa-solid fa-star"></i> ${_h(name)}</div>
                ${branches}
            </div>`;
        }).join('');

        const modal = document.getElementById('am-char-modal');
        modal.innerHTML = `
            <div class="am-modal-card" style="max-width:380px; max-height:85vh; display:flex; flex-direction:column;" onclick="event.stopPropagation()">
                <div style="padding:14px 16px 8px; border-bottom:1px solid #222;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <h3 style="margin:0; color:#D4AF37; font-family:'Cinzel'; letter-spacing:2px;"><i class="fa-solid fa-calendar-days"></i> 角色時刻表</h3>
                        <span class="am-btn-icon" onclick="window.AUREALIS_MAP.closeModal()" style="font-size:18px;">×</span>
                    </div>
                    <div style="font-size:11px; color:#888;">當前時段：<span style="color:#FFD700;"><i class="fa-solid fa-clock"></i> ${nowPeriod}</span> · ${charNames.length} 個角色</div>
                    <div class="am-mode-selector" style="flex-wrap:wrap; gap:5px; margin-top:10px;">${tabsHtml}</div>
                </div>
                <div style="padding:12px 16px; overflow-y:auto; flex:1;">${charsHtml}</div>
                <div style="padding:10px 16px; border-top:1px solid #222; display:flex; gap:8px;">
                    <button class="am-btn-full" style="background:#444; color:#aaa; border:none; padding:8px; border-radius:4px; cursor:pointer; font-size:12px;"
                        onclick="window.AUREALIS_MAP._regenerateSchedules()"><i class="fa-solid fa-rotate"></i> 重新生成</button>
                    <button class="am-btn-full am-btn-main" style="padding:8px; border-radius:4px; cursor:pointer; font-size:12px;"
                        onclick="window.AUREALIS_MAP.closeModal()">關閉</button>
                </div>
            </div>
        `;
        modal.classList.add('active');
        modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    }

    function _switchScheduleTab(period) {
        _scheduleViewerTab = period;
        showScheduleViewer();
    }

    async function _regenerateSchedules() {
        const ok = await AUI.confirm('確定重新生成排程？舊資料會被覆蓋。');
        if (!ok) return;
        closeModal();
        await runScheduleGenerator();
    }

    // 全城 ⇄ 區圖換頁：鏡頭照舊先推近那一區，推到一半（flyLead）就交棒：舊畫面拍下來照同一條路線接著推，同時一片雲（map_image.js 的 cloudWipe）從左上一路掃到右下，掃過的地方就是區圖；回全城反過來。
    //   區圖趁按下去、推近那半秒就在背景畫（_zonePrep：_zonePaint＋點陣底圖），推完只剩掛上去
    let _wiping = false, _wipeP = null, _zpre = null;
    const _wipeNight = () => { const el = document.querySelector('#am-home-layer .am-imap, #am-inner-layer .am-imap'); const t = el && el.dataset && el.dataset.time; return t === 'night' || t === 'predawn'; };
    function _zonePrep(zoneId) {
        if (_zpre && _zpre.zoneId === zoneId) return _zpre;
        const zoneData = WORLD().getZone(zoneId), inner = document.getElementById('am-inner-layer');
        if (!zoneData || !_zp() || !_imap() || !inner) return null;
        const portrait = _zoneTall(inner);
        _zpre = { zoneId, portrait, p: _zonePaint(zoneId, zoneData, portrait) };
        _zpre.p.then(z => { if (z && z.ras && z.ras.base) z.ras.base(); }).catch(() => {});
        return _zpre;
    }
    function enterZone(zoneId, o) {
        const M = _imap(), home = document.getElementById('am-home-layer'), from = document.getElementById('am-imap-home');
        let pre = _zpre && _zpre.zoneId === zoneId ? _zpre : null; _zpre = null;
        if (o && o.wipe && M && M.cloudWipe && !M.fxOff() && home && from && !_wiping) {
            if (!pre) { pre = _zonePrep(zoneId); _zpre = null; }
            _wiping = true;
            _wipeP = M.cloudWipe(home.parentElement, () => { _enterZoneNow(zoneId, pre); return pre ? M.stageReady('am-imap-zone') : null; }, { dir: 'in', box: home, from, cam: o.cam, night: _wipeNight() }).finally(() => { _wiping = false; });
            return;
        }
        _enterZoneNow(zoneId, pre);
    }
    function _enterZoneNow(zoneId, pre) {
        queueMicrotask(_guestPaint);
        _imapUnmount();
        STATE.currentZoneId = zoneId;
        STATE.view = 'zone';

        const bg = document.getElementById('am-bg');
        const homeLayer = document.getElementById('am-home-layer');
        const innerLayer = document.getElementById('am-inner-layer');
        const title = document.getElementById('am-main-title');

        const zoneData = WORLD().getZone(zoneId);
        
        homeLayer.classList.remove('active');
        innerLayer.classList.add('active');

        // 區域舊底圖不用了（進區是現畫的街區、鋪滿整頁）：全頁底圖清掉，退回大地圖時才不會露出上一區的舊圖
        bg.style.backgroundImage = '';
        bg.classList.remove('blur');
        if (zoneData) {
            _setTitle(zoneData.name.toUpperCase(), 'Zone ' + zoneId);
            _footSet(null, 'ZONE ' + String(zoneId).toUpperCase());
        }

        const gridEl = document.getElementById('am-grid');
        if (gridEl && zoneData) {
            if (_zp() && _imap()) { _renderZonePainted(gridEl, innerLayer, zoneId, zoneData, pre && pre.zoneId === zoneId ? pre : null); return; }
            _renderZoneCards(gridEl, innerLayer, zoneId, zoneData);
        }
    }

    // 區內（12-07 起）：街道、街廓、設施由 zone_painter.js 現畫，新長出來的設施自動放進空的街廓，不用重新生圖。
    //   設施放在哪一格存 app_data map / zone_cells::<區>（一個世界一筆），舊的不動；沒存過的照設施名字挑街廓。
    //   顏色：奧瑞亞七區各有一套（照區代號），其他世界照畫世界時的風格挑一套。
    const _zp = () => win.ZONE_PAINTER || window.ZONE_PAINTER || null;
    const _ZP_STYLE = { modern: '_', scifi: 'B', wasteland: 'E', fantasy: 'C', historical: 'C', wuxia: 'C', japanese: 'C' };
    let _zpUrl = '';
    function _zpDrop() { if (_zpUrl) { try { URL.revokeObjectURL(_zpUrl); } catch (e) {} _zpUrl = ''; } }
    // 畫一區（還沒掛上畫面）：讀存檔的街廓、挑時段、現畫，回 { r, ras, time, slant, portrait, facs }。換頁雲牆掃過的時候先在背景跑這段
    async function _zonePaint(zoneId, zoneData, portrait) {
        const P = _zp(), m = _imap();
        const world = WORLD().getCurrentWorld() || {}, worldId = WORLD().getCurrentWorldId();
        const facs = zoneData.facilities || {};
        const list = Object.keys(facs).map(key => { const f = facs[key]; return { key, name: f.name, icon: f.icon, x: null, y: null }; });
        const saveKey = 'zone_cells::' + zoneId;
        let saved = null;
        try { saved = win.OS_DB ? await win.OS_DB.getAppData('map', saveKey, worldId) : null; } catch (e) {}
        const style = world.worldMap && world.worldMap.painted && world.worldMap.painted.style;
        const theme = world.isDefault ? zoneId : (_ZP_STYLE[style] || '_');
        // 七區的配色（A～G）用程式畫的斜角街區（city_painter.js，跟全城同一套）；其他世界的風格照舊平面
        const CP = _cp(), slant = !!(CP && CP.paintDistrict && CP.THEMES && CP.THEMES.indexOf(theme) >= 0);
        let time = 'day';
        if (slant) { try { time = await m.pickTime(); } catch (e) {} }
        const zone = { id: (world.isDefault ? 'AUREALIS' : worldId) + '|' + zoneId, theme, facilities: list };
        const r = slant ? CP.paintDistrict(zone, { saved, portrait, time }) : P.paintZone(zone, { saved, portrait });
        if (slant) r.svg = r.svgs.mid;
        if (JSON.stringify(r.cells) !== JSON.stringify(saved || {})) { try { if (win.OS_DB) win.OS_DB.saveAppData('map', saveKey, r.cells, worldId); } catch (e) {} }
        // 斜角街區走點陣模式（CITY_PAINTER.rasterFor：底圖＋放大切塊，有快取）；平面的照舊掛 SVG
        const ras = slant && CP.rasterFor ? CP.rasterFor(r) : null;
        return { r, ras, time, slant, portrait, facs };
    }
    async function _renderZonePainted(gridEl, innerLayer, zoneId, zoneData, pre) {
        const m = _imap();
        // 畫面直的（手機直拿）就畫直的那張：橫的街區塞進直的畫面只看得到中間一小段
        const portrait = pre ? pre.portrait : _zoneTall(innerLayer);
        STATE.zonePortrait = portrait;
        let z = null;
        try { z = pre ? await pre.p : await _zonePaint(zoneId, zoneData, portrait); } catch (e) { console.warn('[Map] 區圖畫不出來', e); }
        if (STATE.currentZoneId !== zoneId || STATE.view !== 'zone') return;   // 畫的時候已經換區或回首頁了
        if (!z) { _renderZoneCards(gridEl, innerLayer, zoneId, zoneData); return; }
        const { r, ras, time, slant, facs } = z;
        _zpDrop();
        if (!ras) _zpUrl = URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' }));
        innerLayer.classList.add('am-imap-full');
        gridEl.classList.add('am-imap-mode');
        gridEl.innerHTML = '<div class="am-imap-stage" id="am-imap-zone"></div>';
        const pins = r.pins.map(p => {
            const f = facs[p.key], gs = _guestSpot(zoneId, p.key);
            return {
                id: p.key, x: p.x, y: p.y,
                html: `${STATE.activeEvents[`${zoneId}_${p.key}`] ? '<span class="am-red-dot"></span>' : ''}${_hereFac(zoneId, p.key) ? HERE_BADGE : ''}${gs ? `<span class="am-guest-tag"><i class="fa-solid fa-star"></i>${_h(gs.label)}</span>` : ''}<span class="am-imap-pin-icon">${_mi(f.icon)}</span><span class="am-imap-pin-label">${_h(f.shortName || f.name)}</span>`,
                onClick: gs ? () => _guestGo(gs.id) : (k) => openFacilityDetail(k),
            };
        });
        const zfail = () => _renderZoneCards(gridEl, innerLayer, zoneId, zoneData);
        if (ras) m.mount(document.getElementById('am-imap-zone'), { mapId: zoneId + (portrait ? '|tall' : '') + '|svg', city: false, raster: ras, w: r.vw, h: r.vh, time, live: r.live, midAt: 99, maxK: 6, maxCover: 4, pins, onFail: zfail });
        else if (slant) m.mount(document.getElementById('am-imap-zone'), { mapId: zoneId + (portrait ? '|tall' : '') + '|svg', city: false, srcs: { far: _zpUrl, mid: _zpUrl }, w: r.vw, h: r.vh, time, live: r.live, midAt: 99, maxK: 6, maxCover: 4, pins, onFail: zfail });
        else m.mount(document.getElementById('am-imap-zone'), { mapId: zoneId + (portrait ? '|tall' : ''), src: _zpUrl, w: r.vw, h: r.vh, pins, onFail: zfail });
    }

    function _zoneTall(el) {
        const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
        const w = r && r.width > 40 ? r.width : (win.innerWidth || 0), h = r && r.height > 40 ? r.height : (win.innerHeight || 0);
        return h > w * 1.15;
    }
    // 轉了方向（手機橫過來、視窗拉窄）：在區裡就照新方向重畫一張。整頁一個監聽，不跟著開關地圖多掛
    let _zoneFlipT = 0;
    win.addEventListener('resize', () => {
        clearTimeout(_zoneFlipT);
        _zoneFlipT = setTimeout(() => {
            if (STATE.view !== 'zone' || !STATE.currentZoneId) return;
            const inner = document.getElementById('am-inner-layer'), gridEl = document.getElementById('am-grid');
            if (!inner || !gridEl || !inner.isConnected || !gridEl.classList.contains('am-imap-mode')) return;
            if (_zoneTall(inner) === !!STATE.zonePortrait) return;
            const zd = WORLD().getZone(STATE.currentZoneId);
            if (zd && _zp() && _imap()) { _imapUnmount(); _renderZonePainted(gridEl, inner, STATE.currentZoneId, zd); }
        }, 250);
    });

    function _renderZoneCards(gridEl, innerLayer, zoneId, zoneData) {
        innerLayer.classList.remove('am-imap-full');
        gridEl.classList.remove('am-imap-mode');
        const facs = zoneData.facilities || {};
        gridEl.innerHTML = Object.keys(facs).map(key => {
                const f = facs[key];
                const eventKey = `${zoneId}_${key}`;
                const hasEvent = STATE.activeEvents[eventKey];
                const dotHtml = hasEvent ? `<div class="am-red-dot"></div>` : '';

                // 🔥 V5.0：動態 facility 用虛線邊框 + 🌀 角落徽章
                const isDynamic = f.isDynamic;
                const cardStyle = isDynamic
                    ? 'border-style:dashed; border-color:rgba(255,140,66,0.6); background:rgba(20,10,5,0.6);'
                    : '';
                const dynBadge = isDynamic
                    ? '<div style="position:absolute; top:6px; left:6px; font-size:11px; opacity:0.8;"><i class="fa-solid fa-hurricane"></i></div>'
                    : '';

                return `
                    <div class="am-fac-card" style="${cardStyle}" onclick="window.AUREALIS_MAP.openFacilityDetail('${_js(key)}')">
                        ${dotHtml}
                        ${dynBadge}${_hereFac(zoneId, key) ? HERE_BADGE : ''}
                        <div class="am-fac-icon">${_mi(f.icon)}</div>
                        <div class="am-fac-name">${_h(f.shortName || f.name)}</div>
                    </div>
                `;
            }).join('');
    }

    function handleBack() {
        if (STATE.view === 'zone') {
            // 雲帶還在掃：先跳完那一段，換好再照常返回
            if (_wiping) { const M0 = _imap(); if (M0 && M0.wipeSkip) M0.wipeSkip(); if (_wipeP) _wipeP.then(() => { if (STATE.view === 'zone') handleBack(); }); return; }
            const back = () => {
                STATE.view = 'home';
                STATE.currentZoneId = null;
                // 區內那張街區圖和圖釘先清掉：區內那層要淡出 0.3 秒，不清的話會看到圖已經收掉、圖釘還飄在暗畫面上
                const _g = document.getElementById('am-grid'); if (_g) _g.innerHTML = '';
                renderHome();
            };
            // 區圖是現畫的街區（點陣舞台）才走雲帶：底下先換回全城、畫好後雲帶從右下掃回左上揭開
            const M = _imap(), inner = document.getElementById('am-inner-layer'), from = document.getElementById('am-imap-zone');
            if (M && M.cloudWipe && !M.fxOff() && inner && from) {
                _wiping = true;
                _wipeP = M.cloudWipe(inner.parentElement, () => { back(); return document.getElementById('am-imap-home') ? M.stageReady('am-imap-home') : null; }, { dir: 'out', box: inner, from, night: _wipeNight() }).finally(() => { _wiping = false; });
                return;
            }
            back();
        } else {
            exitMap();
        }
    }

    // === 5. 詳情與互動 ===

    async function openFacilityDetail(facKey) {
        const zoneData = WORLD().getZone(STATE.currentZoneId);
        const facility = zoneData.facilities[facKey];
        if (!facility) return;

        STATE.activeFacility = facility;
        STATE.activeFacilityKey = facKey; // 保存 Key 以便查詢事件

        // 標題列填上「區域名 / 設施名」
        const zoneText = document.getElementById('am-detail-zone-text');
        const facText = document.getElementById('am-detail-facility-text');
        if (zoneText) zoneText.textContent = zoneData.name || STATE.currentZoneId || '';
        if (facText) facText.innerHTML = _mi(facility.icon) + ' ' + String(facility.name || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');

        // 切換設施先把 stage 整個清乾淨:背景圖 + 內容(避免上一個設施的 landmark / 小人殘留到新設施)
        const charGridReset = document.getElementById('am-char-grid');
        if (charGridReset) {
            charGridReset.style.backgroundImage = '';
            charGridReset.innerHTML = '';
            charGridReset._amp = null;
        }
        // 上一輪的走路 / 冒泡定時器也要立刻收乾淨
        _clearAnimationTimers();

        // 讀取舊有數據（臨時掃描的路人）；小發現改住 facility.sceneMap.landmarks（isDiscovery），跟場景圖一起載入
        STATE.generatedChars = [];
        STATE.introSegments = [];
        if (win.OS_DB) {
            try {
                const saved = await win.OS_DB.getMapFacilityData(STATE.currentZoneId, facKey);
                if (saved && saved.characters) {
                    STATE.generatedChars = saved.characters;
                    STATE.introSegments = saved.intro || [];
                }
            } catch (e) {}
        }

        // 🔥 V3.0：把當下時段的常駐排程角色補到最前面（不覆蓋掃描的臨時路人）
        if (win.SCHEDULE_ENGINE && typeof win.SCHEDULE_ENGINE.getCharsAtFacility === 'function') {
            try {
                // 共同行程存在這段聊天的資料裡，剛換聊天時可能還沒讀進來，先等它（讀過就是立刻回）
                if (win.OS_JOINT_PLAN) { try { await win.OS_JOINT_PLAN.ready(); } catch (e) {} }
                const residents = win.SCHEDULE_ENGINE.getCharsAtFacility(STATE.currentZoneId, facKey);
                if (residents && residents.length > 0) {
                    // 標記 isResident，避免跟臨時路人撞名
                    const tagged = residents.map(r => ({ ...r, isResident: true }));
                    // 去重（如果掃描結果有同名）
                    const existingNames = new Set(STATE.generatedChars.map(c => c.name));
                    const fresh = tagged.filter(r => !existingNames.has(r.name));
                    STATE.generatedChars = [...fresh, ...STATE.generatedChars];
                    console.log('[Map] 📋 常駐角色出現:', fresh.map(c => c.name).join(', '));
                }
            } catch (e) {
                console.warn('[Map] 排程查詢失敗:', e);
            }
        }

        const detailView = document.getElementById('am-detail-view');
        detailView.classList.toggle('am-planned', !!_planOf(facility));
        // 地點自己的圖；沒有就等下面借劇情那一場的背景（區域舊底圖不用了）
        const _facBg = facility.imageUrl || '';
        detailView.style.backgroundImage = _facBg ? `url('${_facBg}')` : '';
        // 🗺 劇情在這裡演過：這個地點沒有自己的圖時，借 VN 那一場已經生好的背景圖（vn_map_link）；
        //   有自己的圖（奧瑞亞預設地點挑過的那張）一律用自己的，不被劇情生的圖蓋掉
        try {
            const L = win.VN_MAP_LINK, _sid = facility.sceneId;
            if (L && L.bgFor && _sid && !_facBg) L.bgFor(_sid, facility.name).then(u => {
                if (u && STATE.activeFacility === facility) detailView.style.backgroundImage = `url("${String(u).replace(/"/g, '%22')}")`;
            }).catch(() => {});
        } catch (e) {}

        // 🔥 檢查是否有事件
        const eventKey = `${STATE.currentZoneId}_${facKey}`;
        const event = STATE.activeEvents[eventKey];
        const missionCard = document.getElementById('am-mission-area');

        missionCard.classList.remove('am-mission-card-log');
        if (event) {
            missionCard.classList.add('active');
            const cb = _evBits(event);
            missionCard.innerHTML = `
                <div class="am-mission-header">
                    <div class="am-mission-tag${cb.person ? ' am-mission-tag-person' : ''}">${cb.tag}</div>
                    <div style="font-size:12px; color:#aaa;">危險度: ${_h(event.difficulty)}</div>
                </div>
                <div class="am-mission-title">${_h(event.title)}</div>
                ${cb.who}
                <div class="am-mission-body">${_h(event.desc)}<br><br><b>${cb.goal}：</b>${_h(event.objective)}</div>
                <div class="am-mission-reward">${cb.reward}</div>
                <button class="am-accept-btn" onclick="window.AUREALIS_MAP.acceptMission('${_js(eventKey)}')"><i class="fa-solid ${cb.person ? 'fa-user-secret' : 'fa-bolt'}"></i> ${cb.btn}</button>
            `;
        } else {
            missionCard.classList.remove('active');
            missionCard.innerHTML = '';   // 不清的話，下面補「辦過的委託」會把上一個設施的情報卡一起翻出來
        }
        _renderMissionLog(missionCard, STATE.currentZoneId, facKey, facility, !!event);

        detailView.classList.add('active');

        // 進設施「不再自動」生小地圖（省 API）→ 生成已併進「🔍 探索此地」按鈕（scanForCharacters 內一次做完）。
        // 這裡只 render 現有狀態：有 sceneMap 就顯示地標＋線框圖，沒有就等使用者按探索。
        renderScanResults();
    }

    // 復古線框小地圖：沒生底板圖時用它當背景，取代黑底。純 SVG（零生圖 API、秒出、風格統一）。
    //   暗底 + 發光外框 + 淡網格 + 地標間巡邏虛線 + 每個地標的柔光暈；地標 emoji/名字仍由上層 div 疊放。
    //   viewBox 0-100 配 background-size:100% 100% → 跟地標的 x/y 0-100% 座標系完全對齊。
    function _buildSceneMinimap(landmarks) {
        const lms = (Array.isArray(landmarks) ? landmarks : []).filter(l => l && typeof l.x === 'number' && typeof l.y === 'number');
        let grid = '';
        for (let i = 1; i < 8; i++) { const p = i * 12.5; grid += `<line x1='${p}' y1='0' x2='${p}' y2='100' stroke='#3a5a6a' stroke-width='0.15' opacity='0.22'/><line x1='0' y1='${p}' x2='100' y2='${p}' stroke='#3a5a6a' stroke-width='0.15' opacity='0.22'/>`; }
        const pathLine = lms.length > 1
            ? `<polyline points='${lms.map(l => `${l.x},${l.y}`).join(' ')}' fill='none' stroke='#d4af37' stroke-width='0.35' stroke-dasharray='1.5 1.6' opacity='0.32'/>`
            : '';
        const glows = lms.map(l => `<circle cx='${l.x}' cy='${l.y}' r='4.5' fill='#d4af37' opacity='0.10'/><circle cx='${l.x}' cy='${l.y}' r='1.1' fill='#ffe9a8' opacity='0.55'/>`).join('');
        const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'>`
            + `<defs><radialGradient id='g' cx='50%' cy='38%' r='78%'><stop offset='0%' stop-color='#13212f'/><stop offset='100%' stop-color='#060b12'/></radialGradient></defs>`
            + `<rect width='100' height='100' fill='url(#g)'/>${grid}`
            + `<rect x='2' y='2' width='96' height='96' fill='none' stroke='#d4af37' stroke-width='0.5' opacity='0.55'/>`
            + `<rect x='3.6' y='3.6' width='92.8' height='92.8' fill='none' stroke='#d4af37' stroke-width='0.18' opacity='0.3'/>`
            + `${pathLine}${glows}</svg>`;
        return 'data:image/svg+xml,' + encodeURIComponent(svg);
    }

    // 「直接畫」的世界（世界地圖是程式畫的）：小地圖也由 scene_painter 畫成俯視平面圖，取代線框。
    //   家具會貼牆、互相推開，畫出來的位置跟地標原本的 x/y 不完全一樣 → 回傳每個地標實際的名牌位置（家具正下方）。
    //   🔍 小發現（isDiscovery）不畫成家具，照舊用原座標當圖釘。不是這種世界就回 null，照走線框。
    function _paintSceneMinimap(sceneMap) {
        const SP = win.SCENE_PAINTER, SME = win.SCENE_MAP_ENGINE;
        if (!SP || !SME || typeof SME.isPaintedWorld !== 'function' || !SME.isPaintedWorld()) return null;
        const fac = STATE.activeFacility || {};
        const guess = SP.guessGround(fac.name, fac.desc);
        const g = sceneMap.ground || guess;
        const style = typeof SME.paintedStyle === 'function' ? SME.paintedStyle() : 'fantasy';
        // 零件庫還沒讀進來：先用內建零件畫，讀完再重畫一次（只重畫一次，讀不到就算了）
        if (typeof SP.libReady === 'function' && !SP.libReady() && !STATE._partsLibWaiting) {
            STATE._partsLibWaiting = true;
            SP.loadLibrary().then(() => { if (SP.libReady()) renderScanResults(); });
        }
        const fixed = sceneMap.landmarks.filter(l => l && !l.isDiscovery && typeof l.x === 'number' && typeof l.y === 'number');
        const res = SP.paint({
            name: fac.name || '', floor: g.floor, indoor: g.indoor, night: guess.night, style,
            items: fixed.map(l => ({ kind: l.kind || SP.guessKind(l.label, l.emoji), label: l.label, x: l.x, y: l.y, obj: SP.libGet ? SP.libGet(style, l.label) : null }))
                // 裝飾排在地標後面（地標的編號才對得上名牌）；庫裡沒零件、內建也猜不出來的就不畫
                .concat((Array.isArray(sceneMap.decor) ? sceneMap.decor : []).map(d => ({ decor: true, n: d.n, label: '', x: d.x, y: d.y, obj: SP.libGet ? SP.libGet(style, d.label) : null, kind: SP.guessKind(d.label) }))
                    .filter(d => d.obj || d.kind !== 'spot'))
        });
        const pos = new Map();
        res.items.forEach(it => {
            const lm = fixed[it.i]; if (!lm) return;
            const hh = (Math.abs(it.rot) === 90 ? it.w : it.h) / 2;
            pos.set(lm, { x: it.x / SP.VW * 100, y: Math.min(95, (it.y + hh + 3) / SP.VH * 100) });
        });
        return { url: SP.toDataUrl(res.svg), pos };
    }

    // 「探索此地」鈕的字與能不能按一起改：還在掃描（中途換到別的設施又回來）就維持「掃描中」不給按，
    //   其他時候一律放開。以前這裡只換字、沒解 disabled，掃描失敗一次後鈕就永遠按不動
    const SCAN_BUSY_HTML = '<span><i class="fa-solid fa-satellite-dish"></i></span> 掃描中...';
    function _setScanBtn(html) {
        const b = document.getElementById('am-scan-btn');
        if (!b) return;
        if (STATE._scanning) { b.innerHTML = SCAN_BUSY_HTML; b.disabled = true; return; }
        b.innerHTML = html;
        b.disabled = false;
    }

    // 奧瑞亞預設城市有平面圖的場所（place_view.js）：中間換成正俯視平面圖，人坐在圖上；其他城市、還沒有圖的場所照原本那套
    function _planOf(fac) {
        const PV = win.MAP_PLACE_VIEW, w = win.WORLD_RUNTIME && win.WORLD_RUNTIME.getCurrentWorld();
        return (PV && fac && w && w.id === '__AUREALIS_DEFAULT__' && PV.has(fac.sceneId)) ? fac.sceneId : '';
    }
    function _renderPlan(host, id) {
        const d = win.SCHEDULE_ENGINE && win.SCHEDULE_ENGINE.now ? win.SCHEDULE_ENGINE.now() : new Date();
        const sm = STATE.activeFacility.sceneMap;
        host.style.backgroundImage = '';
        win.MAP_PLACE_VIEW.mount(host, {
            id, minute: d.getHours() * 60 + d.getMinutes(),
            people: STATE.generatedChars.map((c, idx) => Object.assign({}, c, { idx })),
            finds: ((sm && sm.landmarks) || []).filter(l => l && l.isDiscovery),
            intro: STATE.introSegments, onTalk: interactChar
        });
        _setDetailBtns();
    }

    function renderScanResults() {
        const resultsDiv = document.getElementById('am-scan-results');
        const charGrid = document.getElementById('am-char-grid');
        const _plan = _planOf(STATE.activeFacility);
        if (_plan) { _clearAnimationTimers(); resultsDiv.classList.add('active'); _renderPlan(charGrid, _plan); return; }
        const introBox = document.getElementById('am-intro-container');

        // 有 sceneMap 也算「有內容」，這樣進設施一回來就能看到地標
        const hasSceneMap = !!(STATE.activeFacility && STATE.activeFacility.sceneMap);
        if (STATE.generatedChars.length > 0 || STATE.introSegments.length > 0 || hasSceneMap) {
            resultsDiv.classList.add('active');

            // 🔍 發現物件已併進小地圖當 pin（sceneMap.landmarks 的 isDiscovery），不再出獨立文字清單
            let introHtml = STATE.introSegments.map(text => `<div style="background:rgba(0,0,0,0.5); padding:10px; margin-bottom:10px; border-radius:4px;">${_h(text)}</div>`).join('');
            introBox.innerHTML = introHtml;

            // 重渲染前先把上一輪的走路 / 冒泡定時器清掉
            _clearAnimationTimers();

            // 替換為動態大頭娃娃渲染
            // sceneMap 底板圖（開了補圖、又接了生圖接口才有）
            const sceneMap = STATE.activeFacility && STATE.activeFacility.sceneMap;
            let _painted = null;   // 直接畫的小地圖：{ url, pos: 地標 → 名牌位置 }
            if (sceneMap && sceneMap.backdropUrl) {
                charGrid.style.backgroundImage = `url('${sceneMap.backdropUrl}')`;
                charGrid.style.backgroundSize = 'cover';
            } else if (sceneMap && Array.isArray(sceneMap.landmarks) && sceneMap.landmarks.length) {
                // 沒生底板圖 → 「直接畫」的世界用俯視平面圖；其他世界用復古線框小地圖當背景（不再黑）；地標 emoji 照舊疊上層
                _painted = _paintSceneMinimap(sceneMap);
                charGrid.style.backgroundImage = _painted
                    ? `url('${_painted.url}')`   // 畫家的 data URL 裡有雙引號、沒有單引號
                    : `url("${_buildSceneMinimap(sceneMap.landmarks)}")`;
                charGrid.style.backgroundSize = '100% 100%';
            } else {
                charGrid.style.backgroundImage = '';
                charGrid.style.backgroundSize = '';
            }

            // 場景地標層（純靜態裝飾，避撞由 _startCharacterAnimations 處理）
            // emoji + 短名常駐顯示，點擊（適配移動端）才彈出長描述 popup
            const escAttr = (s) => String(s || '').replace(/"/g, '&quot;');
            const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const landmarkHtml = (sceneMap && Array.isArray(sceneMap.landmarks) && sceneMap.landmarks.length > 0)
                ? sceneMap.landmarks.map(lm => {
                    const _p = _painted && _painted.pos.get(lm);   // 畫出來的家具：名牌放在它正下方，不另外疊圖示
                    const lx = _p ? Math.round(_p.x * 10) / 10 : lm.x, ly = _p ? Math.round(_p.y * 10) / 10 : lm.y;
                    const popupHtml = lm.description
                        ? `<div class="am-landmark-popup">${escHtml(lm.description)}</div>`
                        : '';
                    // 靠邊自動翻向：避免 popup 被 stage 的 overflow:hidden 切掉
                    // popup 估算 ~100px 高 ≈ stage 40-50%，所以 y<50 都該翻下方
                    const sideClasses = ['am-landmark'];
                    if (lm.isDiscovery) sideClasses.push('am-landmark-disc');   // 🔍 探索找到的發現物：金色強調區分固有地標
                    if (_p) sideClasses.push('am-landmark-painted');
                    if (ly < 50) sideClasses.push('popup-below');     // 上半 → popup 改下方
                    if (lx < 28) sideClasses.push('popup-left');      // 太靠左 → popup 對齊左邊
                    else if (lx > 72) sideClasses.push('popup-right'); // 太靠右 → popup 對齊右邊
                    return `
                    <div class="${sideClasses.join(' ')}" style="left:${lx}%; top:${ly}%;" title="${escAttr(lm.label)}" onclick="event.stopPropagation(); this.classList.toggle('am-landmark-open');">
                        ${popupHtml}
                        <div class="am-landmark-emoji">${_mi(lm.emoji)}</div>
                        <div class="am-landmark-label">${escHtml(lm.label) || ''}</div>
                    </div>
                    `;
                }).join('')
                : '';

            const charsHtml = STATE.generatedChars.map((char, idx) => {
                // 中心錨點座標：x 14-86 / y 62-85（跟 pickValidTarget 同範圍，避免初始位置貼邊）
                const randomLeft = Math.floor(Math.random() * 72) + 14;
                const randomTop = Math.floor(Math.random() * 23) + 62;
                const colors = ['#D4AF37', '#ff453a', '#6e45e2', '#88d3ce', '#ffffff'];
                const residentColor = '#FFD700'; // 常駐用金色
                const liveColor = '#ff8c42';     // VN 即時用橘紅
                const charColor = char.isLive ? liveColor : (char.isResident ? residentColor : colors[idx % colors.length]);
                const shortDialogue = char.dialogue ? char.dialogue.substring(0, 15) + (char.dialogue.length > 15 ? '...' : '') : '...';
                const residentBadge = char.isLive ? `<span style="margin-right:3px;"><i class="fa-solid fa-satellite-dish"></i></span>`
                                    : char.isResident ? `<span style="margin-right:3px;"><i class="fa-solid fa-star"></i></span>` : '';

                const avatarUrl = char.avatar || `https://api.dicebear.com/7.x/notionists/svg?seed=${encodeURIComponent(char.name)}&backgroundColor=000000`;

                const borderStyle = char.isLive
                    ? 'border: 2px solid #ff8c42; box-shadow: 0 0 14px rgba(255,140,66,0.7);'
                    : char.isResident
                        ? 'border: 2px solid #FFD700; box-shadow: 0 0 12px rgba(255,215,0,0.6);'
                        : '';

                return `
                <div class="walking-character" style="left: ${randomLeft}%; top: ${randomTop}%;" onclick="window.AUREALIS_MAP.openCharacterDetail(${idx})">
                    <div class="character-dialogue-bubble">${_h(shortDialogue)}</div>
                    <div class="character-avatar" style="background-image: url('${_cu(avatarUrl)}'); ${borderStyle}"></div>
                    <div class="character-chibi" style="background-color: ${charColor};"></div>
                    <div class="character-name">${residentBadge}${_h(char.name)}</div>
                </div>
                `;
            }).join('');

            charGrid.innerHTML = landmarkHtml + charsHtml;
            _setDetailBtns();

            // 啟動走路 + 冒泡動畫
            _startCharacterAnimations(charGrid);
        } else {
            _clearAnimationTimers(); // 沒角色就把舊定時器收乾淨
            resultsDiv.classList.remove('active');
            _setScanBtn('<span><i class="fa-solid fa-magnifying-glass"></i></span> 探索此地');
            const theaterBtn = document.getElementById('am-theater-btn');
            if (theaterBtn) theaterBtn.classList.remove('on');
        }
    }

    function _setDetailBtns() {
        // 按鈕文字：真的有掃描結果（路人 / intro / 發現）才改「重新掃描」
        // 只有常駐排程角色 / sceneMap 不算掃過（探索此地是去抽路人，跟 landmark 無關）
        const reallyScanned = (STATE.introSegments && STATE.introSegments.length > 0)
            || STATE.generatedChars.some(c => !c.isResident && !c.isLive);
        _setScanBtn(reallyScanned
            ? '<span>↻</span> 重新掃描'
            : '<span><i class="fa-solid fa-magnifying-glass"></i></span> 探索此地');
        // 🎭 小劇場鈕：在場 ≥2 位（VN 即時角色不算）才亮
        const theaterBtn = document.getElementById('am-theater-btn');
        if (theaterBtn) theaterBtn.classList.toggle('on', STATE.generatedChars.filter(c => c && c.name && !c.isLive).length >= 2);
    }

    // 🔥 接取任務：顯示確認對話框
    // 情報卡上看得到的字：人物情報和委託兩種。藏著的事（secret）只送劇情，畫面上不出現。
    function _evBits(ev) {
        const person = ev && ev.kind === 'person';
        const money = Number(ev && ev.money) || 0;
        return {
            person,
            tag: person ? '人物情報' : 'MISSION / ' + _h(String((ev && ev.type) || '').toUpperCase()),
            who: person && ev.who ? `<div class="am-mission-who"><i class="fa-solid fa-user"></i> 打聽對象：${_h(ev.who)}</div>` : '',
            goal: person ? '想打聽' : '目標',
            reward: money > 0 ? '報酬: $' + _h(money) : (person ? '收穫：打聽到的事會記在這個人身上' : '沒有報酬'),
            btn: person ? '去打聽' : '接取委託'
        };
    }

    function acceptMission(eventKey) {
        console.log('[Map] 🔍 acceptMission 被調用, eventKey =', eventKey);
        const event = STATE.activeEvents[eventKey];
        
        if (!event) {
            console.error('[Map] ❌ 找不到事件！eventKey =', eventKey);
            return;
        }

        STATE.pendingEventKey = eventKey;
        showMissionConfirmDialog(event);
    }

    // 🔥 顯示任務確認對話框
    function showMissionConfirmDialog(event) {
        const modal = document.getElementById('am-mission-confirm-modal');
        const currentMode = STATE.selectedMode || 'vn';
        const cb = _evBits(event);
        
        // 點擊外部關閉
        modal.onclick = (e) => {
            if (e.target === modal) {
                closeMissionConfirm();
            }
        };
        
        modal.innerHTML = `
            <div class="am-modal-card" onclick="event.stopPropagation()">
                <div class="am-modal-content">
                    <h3 style="margin: 0 0 10px 0; color: #D4AF37;">${cb.btn}</h3>
                    <div style="margin-bottom: 15px;">
                        <div style="font-size: 14px; color: #aaa; margin-bottom: 5px;">${cb.tag} / 危險度: ${_h(event.difficulty)}</div>
                        <div style="font-size: 18px; font-weight: bold; margin-bottom: 8px;">${_h(event.title)}</div>
                        ${cb.who}
                        <div style="font-size: 12px; color: #888; line-height: 1.5;">${_h(event.desc)}</div>
                        <div style="font-size: 12px; color: #D4AF37; margin-top: 10px;"><b>${cb.goal}：</b>${_h(event.objective)}</div>
                        <div style="font-size: 12px; color: #D4AF37; margin-top: 5px;">${cb.reward}</div>
                    </div>
                    
                    <div class="am-mode-selector">
                        <button class="am-mode-opt ${currentMode === 'vn' ? 'active' : ''}" 
                                onclick="window.AUREALIS_MAP.selectMissionMode('vn')">VN 模式</button>
                        <button class="am-mode-opt ${currentMode === 'novel' ? 'active' : ''}" 
                                onclick="window.AUREALIS_MAP.selectMissionMode('novel')">小說模式</button>
                    </div>
                    
                    <div class="am-btn-row">
                        <button class="am-btn-full" style="background:#333; border:none; color:#aaa;" 
                                onclick="window.AUREALIS_MAP.closeMissionConfirm()">取消</button>
                        <button class="am-btn-full am-btn-main" 
                                onclick="window.AUREALIS_MAP.confirmAcceptMission()">確認接取</button>
                    </div>
                </div>
            </div>
        `;
        modal.classList.add('active');
    }

    // 🔥 選擇任務模式
    function selectMissionMode(mode) {
        STATE.selectedMode = mode;
        const event = STATE.pendingEventKey ? STATE.activeEvents[STATE.pendingEventKey] : null;
        if (event) {
            showMissionConfirmDialog(event); // 重新渲染對話框以更新按鈕狀態
        }
    }

    // 🔥 關閉任務確認對話框
    function closeMissionConfirm() {
        document.getElementById('am-mission-confirm-modal').classList.remove('active');
        STATE.pendingEventKey = null;
    }

    // 接情報時送給劇情的那一段。開場交代、藏著的事晚一點翻出來、收尾寫哪一行，兩種卡共用前兩條。
    //   🚨 收尾格式只在這段和 missionReminderText 教；單號照抄 evt_…，播放器和掃描都靠它認是哪一張。
    function _missionStartText(ev, modeText, plansLine) {
        const person = ev.kind === 'person';
        const money = Number(ev.money) || 0;
        const head = [
            '[System Command: Start RPG Mission]',
            '**任務類型**: ' + (person ? '人物情報（打聽一個人的事）' : ev.type),
            '**任務名稱**: ' + ev.title,
            person ? '**打聽對象**: ' + ev.who + '（本故事出場過的人，照他既有的人設和往事寫，不要當成新角色）' : '',
            '**地點**: ' + ev.zoneId + '區 - ' + ev.facName,
            '**表面說明**: ' + ev.desc,
            '**' + (person ? '想打聽的事' : '主要目標') + '**: ' + ev.objective,
            '**危險度**: ' + ev.difficulty,
            (!person && ev.who) ? '**牽扯到的人**: ' + ev.who : '',
            ev.secret ? '**藏著的事（只給你看，開場不要說破）**: ' + ev.secret : '',
            money > 0 ? '**預期報酬**: $' + money : '',
            '**模式**: ' + modeText
        ].filter(Boolean).join('\n');
        const steps = [
            '1. 先執行開場白，並慢慢展開，最多十章內收尾(短篇)。\n   這是一份新接的' + (person ? '情報' : '委託') + '，跟主角前面辦過的事是分開的，不要寫成上一件事的下一段。開場先交代主角是怎麼接到它的（透過什麼管道、在哪裡、什麼時候）；時間從上一章往後接，主角如果剛連續奔波過，先讓他休息過再接到，不用硬接在上一章的同一刻。' + plansLine,
            '2. 前面照表面演；藏著的事至少隔一章才翻出來，翻出來以後劇情跟著它轉，讓主角做選擇。照危險度設障礙和代價，不要寫成什麼事都沒發生就' + (person ? '問到' : '領錢') + '。'
        ];
        if (person) {
            steps.push('3. 打聽要靠人和行動：找認識他的人、套話、跟蹤、翻舊紀錄……危險度越高越難問到、越容易被發現。' + ev.who + '之後還會在故事裡出現，他知不知道主角在查他照劇情走。');
            steps.push('4. 打聽到東西的那一章，正文裡獨立寫一行：[Intel|' + ev.id + '|' + ev.who + '|打聽到的事]\n   打聽到的事寫一兩句具體的事實（發生過什麼、他在做什麼、他怕什麼），不寫感想；單號照抄，不要改。沒打聽到或放棄就不寫這一行。');
            if (money > 0) steps.push('5. 有人為這份情報付錢的話，同一章再獨立寫一行：[QrPay|in|委託人|金額|委託報酬・' + ev.title + '|' + ev.id + ']，金額最多 ' + money + '。只在旁白說收到報酬，錢不會進錢包。');
            steps.push((money > 0 ? '6' : '5') + '. 寫完那一行這件事就結束了：那一章收在打聽到的那一刻，最後給的選項是主角接下來要去做什麼，不要再接著打聽同一件事。');
        } else {
            steps.push('3. 任務成功時，在收尾那一章的正文裡獨立寫一行：[QrPay|in|委託人|金額|委託報酬・' + ev.title + '|' + ev.id + ']\n   委託人＝付這筆錢的人或組織的名字（不要寫主角的名字）；金額只寫數字，照完成的程度給，最多 ' + money + '；最後一格單號照抄，不要改。\n   任務失敗或放棄就不寫這一行。只在旁白說收到報酬，錢不會進錢包。');
            steps.push('4. 寫完收款那一行（或任務失敗）這份委託就結束了：那一章收在委託辦完的那一刻，最後給的選項是主角接下來要去做什麼，不要再接著這份工作。');
        }
        return head + '\n\n**指令**:\n' + steps.join('\n');
    }

    // 🔥 確認接取任務並發送給酒館
    async function confirmAcceptMission() {
        if (blockIfPreview('接取委託')) { closeMissionConfirm(); return; }
        const eventKey = STATE.pendingEventKey;
        if (!eventKey) {
            console.error('[Map] ❌ 沒有待確認的事件');
            return;
        }

        const event = STATE.activeEvents[eventKey];
        if (!event) {
            console.error('[Map] ❌ 找不到事件！eventKey =', eventKey);
            closeMissionConfirm();
            return;
        }

        // 📋 複製事件數據（避免刪除後丟失引用）
        const eventData = {
            id: event.id || ('evt_' + Date.now()),
            type: event.type,
            title: event.title,
            zoneId: event.zoneId,
            facKey: event.facKey,
            sceneId: event.sceneId,
            facName: event.facName,
            desc: event.desc,
            objective: event.objective,
            difficulty: event.difficulty,
            money: event.money,
            kind: event.kind === 'person' ? 'person' : 'job',
            who: event.who || '',
            secret: event.secret || ''
        };

        // 關閉確認對話框
        closeMissionConfirm();

        // 1. 移除該事件（避免重複接取）
        delete STATE.activeEvents[eventKey];

        // 📅 主角今天還有哪些約（日曆）：委託開場才不會把晚上的約默默擠掉（10-10 補）
        let plans = '';
        try { const MC = win.OS_MC_STATUS; if (MC && MC.todayPlansText) plans = await MC.todayPlansText(); } catch (e) {}
        const plansLine = plans ? '\n   主角今天還有約：' + plans + '。委託的時間跟這些約撞到的話，正文裡要寫出主角怎麼處理，不要讓約定無聲無息地不見。' : '';

        // 2. 構建酒館跑團指令（人物情報、委託兩種；藏著的事只給寫劇情的模型）
        const modeText = STATE.selectedMode === 'vn' ? 'VN格式' : '小說模式';
        const systemPrompt = _missionStartText(eventData, modeText, plansLine);

        // 📒 記一筆「接了」：報酬入帳時才翻成辦完（見下面委託紀錄）
        // 3. 先收著不送（held）：使用者下一句從酒館輸入框送出時，才接在那則訊息前面一起送（missionMergeHeld）。
        //    以前這裡直接塞一則 System 訊息當最新一樓，資料中心只抓最新一樓 → 上一章的選項就拿不到了
        //    （10-14 改成等使用者在輸入框送出下一個行動時一起合併）。
        //    網頁版（10-20 補齊）一樣收著：使用者在劇情選項框送下一句時，VN_Core._sendChoiceAndContinue 叫 missionMergeHeld 接上。
        const canSend = !!win.TavernHelper || _isPwa();
        try { await _missionRecord(eventData, canSend ? systemPrompt : ''); } catch (e) {}
        if (canSend) AUI.toast('接下「' + eventData.title + '」了，下一句話送出時會一起帶給劇情');
        else console.error('[Map] ❌ TavernHelper 不存在');

        // 4. 關閉手機
        exitMap();
    }

    // 📒 委託紀錄：接了哪些、辦完沒、拿了多少。跟錢包一樣「一條聊天一本帳」，存 OS_DB 通用資料（備份會帶走）。
    //   接取時記一筆 running；報酬真的入帳時（錢包同步廣播 aurelia:story-paid，單號＝委託編號 evt_…）翻成 done。
    //   🚨 只認錢包真的動到錢的那一次：重讀、重新生成同一章不會再廣播。
    //   「委託完成」卡是播放器播到收款單那一刻才跳（missionDoneFromStory），每張只跳一次。
    //   🚨 'map_missions' 不是 app_ 開頭：創作室清孤兒資料不會掃到它（零件庫 map_parts 同理）。
    const MISSION_APP = 'map_missions', MISSION_KEY = 'log', MISSION_MAX = 40;
    const TALK_KEY = 'talk';   // 網頁版「搭話」收著的那句（同一個 app、同一段故事一筆）
    function _isPwa() { try { return !!(win.OS_API && win.OS_API.isStandalone && win.OS_API.isStandalone()); } catch (e) { return false; } }
    function _escM(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function _missionScope() {
        try { const d = win.OS_DB; if (d && d.currentChatId) { const c = d.currentChatId(); if (c != null && String(c)) return String(c); } } catch (e) {}
        return null;
    }
    async function _missionLoad() {
        try {
            const d = win.OS_DB;
            const v = (d && d.getAppData) ? await d.getAppData(MISSION_APP, MISSION_KEY, _missionScope()) : null;
            if (!Array.isArray(v)) return [];
            const A = win.AUREALIS_DATA || window.AUREALIS_DATA;
            v.forEach(r => { if (!r) return; if (r.sceneId) r.sceneId = _legacy(r.sceneId); if (r.facKey && r.zoneId && A && A.legacyKey) r.facKey = A.legacyKey(r.zoneId, r.facKey); });
            return v;
        } catch (e) { return []; }
    }
    async function _missionSave(list) {
        try {
            const d = win.OS_DB;
            if (d && d.saveAppData) await d.saveAppData(MISSION_APP, MISSION_KEY, list.slice(-MISSION_MAX), _missionScope());
        } catch (e) { console.warn('[Map] 委託紀錄存不進去', e); }
    }
    // 🚪 世界門（11-15）：委託記著在哪接的（世界名，''＝主角原本生活的地方）；提醒 AI 結算、選項框的「結算委託」只列這裡的。
    //   以前一條聊天一本帳，人在視差世界裡時照樣提醒「主角手上還有奧瑞亞那份委託，辦成寫收款那行」，AI 就在世界裡辦奧瑞亞的事。
    //   11-15 盤點後排的第五塊：「修委託」。舊紀錄沒記地方 → 看接的時間落在哪一趟（OS_WORLDGATE.tripsInfo），認不出的照送。
    const _zkM = s => { try { const Z = win.OS_ZH; if (Z && typeof Z.key === 'function') return Z.key(String(s == null ? '' : s)); } catch (e) {} return String(s == null ? '' : s).replace(/\s/g, ''); };
    async function _wgPlaceNow() {   // 有世界門才回地方（沒有回 null＝不記不篩）
        const G = win.OS_WORLDGATE || window.OS_WORLDGATE;
        if (!G || typeof G.worldNames !== 'function') return null;
        try {
            if (!((await G.worldNames()) || []).length) return null;
            const cur = (typeof G.getCurrentWorld === 'function') ? await G.getCurrentWorld() : null;
            return (cur && cur.name) || '';
        } catch (e) { return null; }
    }
    async function _missionHere() {   // r → 這份委託算不算這裡的；沒有世界門回 null＝全部都算
        const here = await _wgPlaceNow();
        if (here == null) return null;
        const G = win.OS_WORLDGATE || window.OS_WORLDGATE;
        let trips = null;
        try { trips = (G && typeof G.tripsInfo === 'function') ? await G.tripsInfo() : null; } catch (e) {}
        const hk = _zkM(here);
        return r => {
            let p = (r && r.place != null) ? r.place : null;
            if (p == null && trips && r && r.acceptedAt) { const t = trips.find(x => r.acceptedAt >= x.start && r.acceptedAt < x.end); p = t ? t.name : ''; }
            return p == null || _zkM(p) === hk;
        };
    }
    async function _missionRecord(ev, startText) {
        const list = await _missionLoad();
        if (list.some(r => r.id === ev.id)) return;
        const rec = { id: ev.id, title: ev.title, facName: ev.facName, zoneId: ev.zoneId, facKey: ev.facKey || '', sceneId: ev.sceneId || '',
            type: ev.type, difficulty: ev.difficulty, money: ev.money, desc: ev.desc || '', objective: ev.objective || '', acceptedAt: Date.now(), status: 'running',
            kind: ev.kind === 'person' ? 'person' : 'job', who: ev.who || '', secret: ev.secret || '',
            held: !!startText, startText: startText || '' };
        try { const p = await _wgPlaceNow(); if (p != null) rec.place = p; } catch (e) {}
        list.push(rec);
        await _missionSave(list);
        // 📅 日曆上佔一格（從主角現在的時間起、進行中）；收到報酬／不辦了時收掉（10-10 加：委託卡也佔時段）
        try { const MC = win.OS_MC_STATUS; if (MC && MC.missionStart) await MC.missionStart({ id: ev.id, title: ev.title }); } catch (e) {}
    }
    // 收款單號 evt_… 是不是真的委託：帳上有這張，或說明寫著「委託報酬・」（加紀錄以前接的）。
    //   🚨 AI 會照抄 evt_ 這個樣子替一般付款編單號（10-09 真檔：買咖啡寫成 evt_…），只看開頭會把普通收款當委託報酬。
    function _isMissionPay(rec, what) {
        return !!rec || String(what || '').indexOf('委託報酬・') === 0;
    }
    // 📌 進行中的委託，每一輪生成前另外帶給 AI（os_app_memory_inject 叫）。
    //   接委託那則訊息只發一次，大總結把舊樓藏起來、或預設把舊樓剝成摘要之後，AI 就再也看不到單號和收款那行的要求
    //   （10-09 真檔：某個故事第一章之後接取那則就被藏了，收尾那章送出去的整包裡沒有單號，報酬沒入帳）。
    //   只帶還在跑的（running）；入帳＝done、按「不辦了」＝dropped 就不再帶。
    //   還收著沒送的（held）也不帶：這一輪使用者那句會接上整段委託，前面先提醒「手上有一份」反而像已經在辦了。
    async function missionReminderText() {
        const here = await _missionHere();   // 🚪 只提醒這裡接的
        const run = (await _missionLoad()).filter(r => r.status === 'running' && !r.held && (!here || here(r))).slice(-3);
        if (!run.length) return '';
        const lines = [];
        lines.push('主角手上還有' + (run.length > 1 ? ' ' + run.length + ' 份' : '一份') + '沒結算的委託或情報：');
        run.forEach(r => {
            const goal = String(r.objective || r.desc || '').trim();
            const cap = Number(r.money) || 0;
            const hid = r.secret ? '  藏著的事（還沒翻出來就先別說破）：' + r.secret : '';
            if (r.kind === 'person') {
                lines.push('・打聽「' + r.who + '」：' + r.title + (goal ? '，想知道' + goal : '') + (cap ? '。有人付錢的話報酬最多 ' + cap : ''));
                if (hid) lines.push(hid);
                lines.push('  打聽到東西的那一章，正文裡獨立寫一行：[Intel|' + r.id + '|' + r.who + '|打聽到的事]（一兩句具體的事實；單號照抄）' + (cap ? '；有人付錢就同一章再寫 [QrPay|in|委託人|金額|委託報酬・' + r.title + '|' + r.id + ']' : ''));
                return;
            }
            lines.push('・「' + r.title + '」' + (r.facName ? '（' + r.facName + '）' : '') + (goal ? '：' + goal : '') + (cap ? '。報酬最多 ' + cap : ''));
            if (hid) lines.push(hid);
            lines.push('  辦成、拿到報酬的那一章，正文裡獨立寫一行：[QrPay|in|委託人|金額|委託報酬・' + r.title + '|' + r.id + ']');
        });
        lines.push('委託人＝付這筆錢的人或組織的名字（不要寫主角的名字）；金額只寫數字，照完成的程度給，不超過上面的報酬（前面劇情寫的數字比上限多，也寫上限）；最後一格單號照抄，不要改。只在旁白說收到報酬，錢不會進錢包。');
        lines.push('寫完收款那一行（人物情報是 [Intel] 那一行）這件事就結束了：那一章收在辦完的那一刻，最後給的選項是主角接下來要去做什麼。');
        lines.push('還沒辦完就照劇情演，不要為了結算提早收尾；任務失敗或放棄就不寫這一行。');
        lines.push('前面的章節已經寫到主角收到報酬或打聽到了、卻沒有寫過那一行的，這一章就補寫那一行，不用再演一次；這一章照使用者的行動演完就好，只是最後的選項不要再回到這件事。');
        lines.push('使用者那句話後面帶了「[結算委託] 名字」，是使用者要你在這一章把那件事收掉，這條比「不要提早收尾」優先：已經到手的直接補寫那一行；還沒到手的，讓它在這一章照目前做到的程度結束，寫那一行。');
        return lines.join('\n');
    }
    // 選項框上那顆「結算委託」要列哪幾張：這條聊天還沒結算的（最多 3 張，新的在後；還沒送出去的不算）
    async function missionsRunning() {
        const here = await _missionHere();   // 🚪 只列這裡接的
        return (await _missionLoad()).filter(r => r.status === 'running' && !r.held && (!here || here(r))).slice(-3).map(r => ({ id: r.id, title: r.title }));
    }
    // 📮 接了還收著的委託（held）：使用者下一句從酒館送出時（MESSAGE_SENT，os_app_memory_inject 叫），接在那則訊息裡一起送。
    //   委託排前面、使用者那句排最後（模型看最後一段決定在回什麼）；回傳併好的整則，沒有收著的回空字串。
    //   🚨 那則訊息裡已經有單號＝委託已經在裡面了（沒打字直接送出時，委託整段先填進輸入框），只翻旗標不再接一次。
    //   網頁版「搭話」收著的那句也在這裡接（排在委託前面；酒館是按搭話當下就插一則系統訊息，不經這裡）。
    async function missionMergeHeld(userText) {
        const list = await _missionLoad();
        const held = list.filter(r => r.status === 'running' && r.held && r.startText);
        const talk = await _talkTake(String(userText || ''));
        if (!held.length && !talk) return '';
        const text = String(userText || '');
        let todo = [];
        if (held.length) {
            held.forEach(r => { r.held = false; r.sentAt = Date.now(); });
            await _missionSave(list);
            todo = held.filter(r => text.indexOf(r.id) < 0);
        }
        if (!todo.length) return talk ? talk + '\n\n' + (text.trim() || '(現在，請開始演出這段搭話...)') : '';
        const blocks = (talk ? talk + '\n\n' : '') + todo.map(r => r.startText).join('\n\n');
        if (!text.trim()) return blocks + '\n\n(現在，請開始演出任務開頭...)';
        return blocks + '\n\n這一章先照下面這句演主角接下來做的事，再讓主角接到' + (todo.length > 1 ? '上面這幾份委託' : '這份委託') + '、演出任務開頭。\n\n' + text;
    }
    // 沒打字直接按送出時要填進輸入框的整段（只讀不改旗標；真的送出去由 missionMergeHeld 認單號翻旗標）
    async function missionHeldText() {
        const held = (await _missionLoad()).filter(r => r.status === 'running' && r.held && r.startText);
        const talk = await _talkPeek();
        if (!held.length) return talk ? talk + '\n\n(現在，請開始演出這段搭話...)' : '';
        return (talk ? talk + '\n\n' : '') + held.map(r => r.startText).join('\n\n') + '\n\n(現在，請開始演出任務開頭...)';
    }
    // 🗣 網頁版「搭話」：沒有酒館可以插系統訊息，先收著，使用者下一句送出時接在前面（同委託那套）
    async function _talkHold(text) {
        try { const d = win.OS_DB; if (d && d.saveAppData) await d.saveAppData(MISSION_APP, TALK_KEY, { text: text, at: Date.now() }, _missionScope()); return true; }
        catch (e) { console.warn('[Map] 搭話存不進去', e); return false; }
    }
    async function _talkPeek() {
        try { const d = win.OS_DB; const v = (d && d.getAppData) ? await d.getAppData(MISSION_APP, TALK_KEY, _missionScope()) : null; return (v && v.text) || ''; }
        catch (e) { return ''; }
    }
    // 拿走（送出那一下）；使用者那句裡已經有這段（空送出時整段先填進去了）就只清不接
    async function _talkTake(userText) {
        const t = await _talkPeek();
        if (!t) return '';
        try { const d = win.OS_DB; if (d && d.deleteAppData) await d.deleteAppData(MISSION_APP, TALK_KEY, _missionScope()); } catch (e) {}
        return String(userText || '').indexOf(t) >= 0 ? '' : t;
    }
    // 設施頁「還沒結算」那張按「不辦了」：之後不再提醒 AI 結算。真的入帳的話照樣翻成辦完。
    async function _missionDrop(id) {
        const list = await _missionLoad();
        const rec = list.find(r => r.id === id);
        if (!rec || rec.status !== 'running') return;
        const ask = rec.held ? '「' + rec.title + '」不接了？\n這份委託還沒送出去，之後也不會送給劇情。' : '「' + rec.title + '」不辦了？\n之後不會再提醒 AI 結算這張委託。';
        if (!(await AUI.confirm(ask, { okText: '不辦了' }))) return;
        rec.status = 'dropped';
        try { const MC = win.OS_MC_STATUS; if (MC && MC.missionEnd) MC.missionEnd(id, 'cancel'); } catch (e) {}
        rec.droppedAt = Date.now();
        await _missionSave(list);
        const card = document.getElementById('am-mission-area');
        const fac = STATE.activeFacility;
        if (card && fac) _renderMissionLog(card, STATE.currentZoneId, STATE.activeFacilityKey, fac, !!STATE.activeEvents[`${STATE.currentZoneId}_${STATE.activeFacilityKey}`]);
    }
    // 跑了幾章：從付款那一則往回找接委託那則（同時有委託編號和 Start RPG Mission），數中間 AI 回了幾則
    async function _missionChapters(id, floor) {
        try {
            const msgs = (win.VN_READER && win.VN_READER.fetchFullChat) ? await win.VN_READER.fetchFullChat() : null;
            if (!Array.isArray(msgs) || !msgs.length) return 0;
            const end = (typeof floor === 'number' && floor >= 0 && floor < msgs.length) ? floor : msgs.length - 1;
            let start = -1;
            for (let i = end; i >= 0; i--) {
                const t = String((msgs[i] && (msgs[i].mes || msgs[i].message)) || '');
                if (t.indexOf(id) >= 0 && t.indexOf('Start RPG Mission') >= 0) { start = i; break; }
            }
            if (start < 0) return 0;
            let n = 0;
            for (let i = start + 1; i <= end; i++) if (msgs[i] && !msgs[i].is_user) n++;
            return n;
        } catch (e) { return 0; }
    }
    // 錢包同步說「這筆入帳了」→ 是委託的報酬就記成辦完（卡不在這裡跳）
    //   🚨 錢包是 AI 那一章「一送到」就整章掃過入帳的，那時劇情才剛從第一句開始播；在這裡跳卡＝還沒讀到就先劇透。
    //   卡改由播放器播到那張收款單、按「完成」之後叫 missionDoneFromStory 跳。
    async function _onMissionPaid(d) {
        d = d || {};
        const id = String(d.txnId || '');
        if (!d.inbound || !/^evt_/.test(id)) return;
        const list = await _missionLoad();
        let rec = list.find(r => r.id === id);
        if (rec && rec.status === 'done') return;
        // 錢包那筆的說明長這樣：「掃碼收款 - 委託人 - 委託報酬・任務名」（沒寫委託人就少中間那段）
        const parts = String(d.why || '').split(' - ');
        const tail = parts[parts.length - 1] || '';
        if (!_isMissionPay(rec, tail)) return;
        if (!rec) {   // 加紀錄以前接的委託：從說明拆出任務名
            rec = { id, title: tail.indexOf('委託報酬・') === 0 ? tail.slice(5) : (tail || '委託'), facName: '', zoneId: '', facKey: '', sceneId: '', money: 0, acceptedAt: 0, status: 'running' };
            list.push(rec);
        }
        if (parts.length >= 3 && parts[1]) rec.client = parts[1];
        rec.status = 'done';
        try { const MC = win.OS_MC_STATUS; if (MC && MC.missionEnd) MC.missionEnd(id, 'done'); } catch (e) {}
        rec.paid = Number(d.amount) || 0;
        rec.doneAt = Date.now();
        rec.chapters = await _missionChapters(id, d.floor);
        await _missionSave(list);
    }
    // 播放器播到 [QrPay|in|…|evt_…] 那張收款單、按「完成」→ 跳「委託完成」卡（往上滑進來），點一下往下滑走才 onClose（播放器接著播）。
    //   每張委託只跳一次（cardShown）：重新生成、回放同一章都不再跳。回傳有沒有跳，沒跳的話播放器自己接著播。
    //   錢包那邊可能還沒掃到（剛送到就快轉到這裡）：先用收款單上的資料把這筆記成辦完，錢包晚到看到 done 就不再動它。
    async function missionDoneFromStory(info, onClose) {
        info = info || {};
        const id = String(info.txnId || '');
        if (!/^evt_/.test(id)) return false;
        const list = await _missionLoad();
        let rec = list.find(r => r.id === id);
        if (rec && rec.cardShown) return false;
        if (!_isMissionPay(rec, info.what)) return false;
        if (!rec) {
            const what = String(info.what || '');
            rec = { id, title: what.indexOf('委託報酬・') === 0 ? what.slice(5) : (what || '委託'), facName: '', zoneId: '', facKey: '', sceneId: '', money: 0, acceptedAt: 0, status: 'running' };
            list.push(rec);
        }
        if (info.who && !rec.client) rec.client = String(info.who);
        if (rec.status !== 'done') {
            rec.status = 'done';
            try { const MC = win.OS_MC_STATUS; if (MC && MC.missionEnd) MC.missionEnd(id, 'done'); } catch (e) {}
            rec.paid = Number(info.amount) || 0;
            rec.doneAt = Date.now();
            rec.chapters = await _missionChapters(id);
        }
        rec.cardShown = true;
        await _missionSave(list);
        _showMissionDone(rec, onClose);
        return true;
    }
    function _showMissionDone(rec, onClose) {
        const meta = [
            rec.client ? `<span><i class="fa-solid fa-user"></i>${_escM(rec.client)}</span>` : '',
            rec.facName ? `<span><i class="fa-solid fa-location-dot"></i>${_escM(rec.facName)}</span>` : '',
            rec.chapters ? `<span><i class="fa-solid fa-book-open"></i>跑了 ${rec.chapters} 章</span>` : ''
        ].filter(Boolean).join('');
        _popDoneCard(`<div class="am-mdone-card">`
            + `<div class="am-mdone-tag"><i class="fa-solid fa-stamp"></i> 委託完成</div>`
            + `<div class="am-mdone-title">${_escM(rec.title)}</div>`
            + (meta ? `<div class="am-mdone-meta">${meta}</div>` : '')
            + `<div class="am-mdone-pay"><span>報酬入帳</span><b>+$${(Number(rec.paid) || 0).toLocaleString()}</b></div></div>`, onClose);
    }
    // 完成卡共用的殼：往上滑進來，點一下（卡片或旁邊都行）往下滑出淡掉才 onClose
    function _popDoneCard(inner, onClose) {
        const D = win.document;
        const old = D.getElementById('am-mdone');
        if (old) old.remove();
        const el = D.createElement('div');
        el.id = 'am-mdone';
        el.className = 'am-mdone-mask';
        el.innerHTML = inner;
        let closing = false;
        el.addEventListener('click', () => {
            if (closing) return;
            closing = true;
            el.classList.add('out');
            setTimeout(() => {   // 等滑出的動畫跑完（不靠 animationend：動畫被關掉時它不會來）
                el.remove();
                if (typeof onClose === 'function') { try { onClose(); } catch (err) {} }
            }, 280);
        });
        D.body.appendChild(el);
    }
    // 👤 人物情報：打聽到的事。一段故事一本（同委託紀錄的 scope），另存一把鑰匙，不跟最多 40 筆的委託紀錄一起被擠掉。
    //   哪裡來：劇情正文寫 [Intel|單號|對象|打聽到的事]（單號＝接情報時的 evt_…，帳上要有那張人物情報才算）。
    //   章節一送到就記（酒館 GENERATION_ENDED 讀最新一則、網頁版 VN_CHAPTER_SAVED），播放器播到那行才跳卡；重生同一章會換成新的那句。
    //   誰用：NPC 檔案送 AI 時附在那個人的檔案後面（OS_NPC_DOSSIER.buildBlock 叫 intelOf）；地圖頂列「情報簿」給玩家看。
    const INTEL_KEY = 'intel', INTEL_MAX = 200;
    const INTEL_RE = /\[\s*Intel\s*\|\s*(evt_[^|\]\s]+)\s*\|([^|\]]*)\|([^\]]*)\]/gi;
    // 一段故事一本：跟 NPC 檔案同一把分艙鑰匙（酒館 chatId／網頁版 storyId），網頁版不同故事裡同名的人不會互相拿到
    function _intelScope() {
        try { const A = win.OS_AVS_ADAPTER; const id = A && A.getStoryId ? A.getStoryId() : ''; if (id) return String(id); } catch (e) {}
        return _missionScope();
    }
    async function _intelLoad() {
        try { const d = win.OS_DB; const v = (d && d.getAppData) ? await d.getAppData(MISSION_APP, INTEL_KEY, _intelScope()) : null; return Array.isArray(v) ? v : []; }
        catch (e) { return []; }
    }
    async function _intelSave(list) {
        try { const d = win.OS_DB; if (d && d.saveAppData) await d.saveAppData(MISSION_APP, INTEL_KEY, list.slice(-INTEL_MAX), _intelScope()); }
        catch (e) { console.warn('[Map] 人物情報存不進去', e); }
    }
    let _intelQ = Promise.resolve();
    function _intelRun(fn) { const p = _intelQ.then(fn, fn); _intelQ = p.catch(() => {}); return p; }
    // 記一句打聽到的事；回 { rec, entry }，帳上沒這張人物情報回 null
    function _intelFound(id, who, fact) {
        return _intelRun(async () => {
            id = String(id || '').trim();
            fact = String(fact || '').replace(/\s+/g, ' ').trim().slice(0, 240);
            if (!/^evt_/.test(id) || !fact || /^打聽到的事$/.test(fact)) return null;
            const list = await _missionLoad();
            const rec = list.find(r => r.id === id && r.kind === 'person');
            if (!rec) return null;
            const book = await _intelLoad();
            let entry = book.find(x => x.id === id);
            if (entry) { if (entry.fact === fact && rec.status === 'done') return { rec, entry }; entry.fact = fact; entry.at = Date.now(); }
            else {
                entry = { id, who: rec.who || String(who || '').trim(), fact, title: rec.title || '', facName: rec.facName || '', zoneId: rec.zoneId || '', facKey: rec.facKey || '', acceptedAt: rec.acceptedAt || 0, at: Date.now() };
                if (rec.place != null) entry.place = rec.place;
                book.push(entry);
            }
            await _intelSave(book);
            if (rec.status !== 'done') {
                rec.status = 'done';
                rec.doneAt = Date.now();
                try { const MC = win.OS_MC_STATUS; if (MC && MC.missionEnd) MC.missionEnd(id, 'done'); } catch (e) {}
            }
            rec.fact = fact;
            await _missionSave(list);
            return { rec, entry };
        });
    }
    async function _intelScanText(text) {
        const t = String(text || '');
        if (t.indexOf('Intel') < 0) return;
        INTEL_RE.lastIndex = 0;
        const hits = [];
        let m;
        while ((m = INTEL_RE.exec(t)) !== null) hits.push([m[1], m[2], m[3]]);
        for (const h of hits) { try { await _intelFound(h[0], h[1], h[2]); } catch (e) {} }
    }
    async function _intelScanLatest() {
        try {
            const th = win.TavernHelper;
            if (!th || !th.getChatMessages) return;
            const msgs = await th.getChatMessages(-1);
            const m = Array.isArray(msgs) ? msgs[msgs.length - 1] : null;
            if (m && !m.is_user) await _intelScanText(m.message || m.mes || '');
        } catch (e) {}
    }
    // 播放器播到 [Intel|…] 那一行：記下來（還沒記的話）、跳「情報到手」卡，點一下滑走才 onClose。每張只跳一次。
    async function intelFromStory(info, onClose) {
        info = info || {};
        const got = await _intelFound(info.txnId, info.who, info.fact);
        if (!got || got.rec.intelShown) return false;
        await _intelRun(async () => {
            const list = await _missionLoad();
            const r = list.find(x => x.id === got.rec.id);
            if (r) { r.intelShown = true; await _missionSave(list); }
        });
        const meta = [
            got.rec.facName ? `<span><i class="fa-solid fa-location-dot"></i>${_escM(got.rec.facName)}</span>` : '',
            got.rec.title ? `<span><i class="fa-solid fa-folder-open"></i>${_escM(got.rec.title)}</span>` : ''
        ].filter(Boolean).join('');
        _popDoneCard(`<div class="am-mdone-card am-intel-card">`
            + `<div class="am-mdone-tag"><i class="fa-solid fa-user-secret"></i> 情報到手</div>`
            + `<div class="am-mdone-title">${_escM(got.entry.who)}</div>`
            + `<div class="am-intel-fact">${_escM(got.entry.fact)}</div>`
            + (meta ? `<div class="am-mdone-meta">${meta}</div>` : '')
            + `<div class="am-intel-note">記在這個人身上了，地圖頂列「情報簿」看得到</div></div>`, onClose);
        return true;
    }
    // NPC 檔案問：這幾個人主角打聽到什麼（{ 名字: [一句, …] }，照名冊上的寫法回；世界門只算這裡打聽的）
    async function intelOf(names) {
        const out = {};
        try {
            const want = (names || []).map(n => [n, _zkM(n)]);
            if (!want.length) return out;
            const here = await _missionHere();
            (await _intelLoad()).forEach(x => {
                if (!x || !x.fact || (here && !here(x))) return;
                const k = _zkM(x.who);
                want.forEach(([n, nk]) => { if (nk === k) (out[n] = out[n] || []).push(x.fact); });
            });
        } catch (e) {}
        return out;
    }
    // 情報簿：照人分組，打聽到的事＋還在打聽的
    async function showIntelBook() {
        const modal = document.getElementById('am-char-modal');
        if (!modal) return;
        const card = document.createElement('div');
        card.className = 'am-modal-card amt-card am-ib-card';
        card.onclick = (e) => e.stopPropagation();
        const render = async () => {
            const here = await _missionHere();
            const book = (await _intelLoad()).filter(x => x && (!here || here(x)));
            const running = (await _missionLoad()).filter(r => r.kind === 'person' && r.status === 'running' && (!here || here(r)));
            const groups = new Map();
            const add = (who, row) => { const k = _zkM(who); if (!groups.has(k)) groups.set(k, { who, rows: [], last: 0 }); const g = groups.get(k); g.rows.push(row); g.last = Math.max(g.last, row.at || 0); };
            book.forEach(x => add(x.who, { at: x.at || 0, html: `<div class="am-ib-fact"><span>${_escM(x.fact)}</span><button type="button" class="am-ib-del" data-id="${_escM(x.id)}" title="刪掉這條" aria-label="刪掉這條">×</button></div>`
                + `<div class="am-ib-src">${_escM(x.title || '')}${x.facName ? '・' + _escM(x.facName) : ''}</div>` }));
            running.forEach(r => add(r.who, { at: r.acceptedAt || 0, html: `<div class="am-ib-fact am-ib-run"><span>還在打聽：${_escM(r.objective || r.title || '')}</span></div><div class="am-ib-src">${_escM(r.title || '')}${r.facName ? '・' + _escM(r.facName) : ''}</div>` }));
            const list = Array.from(groups.values()).sort((a, b) => b.last - a.last);
            card.innerHTML = `<div class="amt-head"><h3 class="amt-title"><i class="fa-solid fa-address-book"></i> 情報簿</h3><span class="amt-count">${list.length} 人</span><span class="am-btn-icon am-ib-close" title="關閉" aria-label="關閉">×</span></div>`
                + `<div class="amt-list am-ib-list">` + (list.length
                    ? list.map(g => `<div class="am-ib-who"><div class="am-ib-name"><i class="fa-solid fa-user"></i>${_escM(g.who)}</div>${g.rows.sort((a, b) => b.at - a.at).map(r => r.html).join('')}</div>`).join('')
                    : `<div class="amt-empty">── 還沒打聽過誰。按「情報」，挑一張「人物情報」去打聽 ──</div>`)
                + `</div>`;
            card.querySelector('.am-ib-close').onclick = () => closeModal();
            card.querySelectorAll('.am-ib-del').forEach(b => b.onclick = async () => {
                if (!(await AUI.confirm('刪掉這條打聽到的事？\n劇情之後不會再拿到它。', { okText: '刪掉' }))) return;
                const id = b.getAttribute('data-id');
                await _intelRun(async () => { await _intelSave((await _intelLoad()).filter(x => x.id !== id)); });
                render();
            });
        };
        await render();
        modal.innerHTML = '';
        modal.appendChild(card);
        modal.classList.add('active');
        modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    }

    // 設施頁：「在這裡辦過」的委託（最近 6 張）。有進行中的情報卡就排在它下面，沒有就單獨一塊。
    async function _renderMissionLog(card, zoneId, facKey, fac, hasEvent) {
        const list = (await _missionLoad()).filter(r => (r.sceneId && fac.sceneId && r.sceneId === fac.sceneId) || (r.zoneId === zoneId && r.facKey === facKey));
        if (STATE.activeFacility !== fac) return;   // 讀資料庫這段時間已經點去別的設施
        const old = card.querySelector('.am-mlog');
        if (old) old.remove();
        if (!list.length) return;
        const rows = list.slice().reverse().slice(0, 6).map(r => `<div class="am-mlog-row"><span class="am-mlog-title">${_escM(r.title)}</span>`
            + (r.status === 'done' ? (r.kind === 'person' ? `<span class="am-mlog-amt">打聽到了</span>` : `<span class="am-mlog-amt">+$${(Number(r.paid) || 0).toLocaleString()}</span>`)
                : r.status === 'dropped' ? '<span class="am-mlog-amt am-mlog-run">沒辦成</span>'
                : `<span class="am-mlog-amt am-mlog-run">${r.held ? '下一句送出時開始' : '還沒結算'}<button type="button" class="am-mlog-drop" onclick="window.AUREALIS_MAP._missionDrop('${_js(r.id)}')">不辦了</button></span>`)
            + `</div>`).join('');
        card.insertAdjacentHTML('beforeend', `<div class="am-mlog"><div class="am-mlog-head"><i class="fa-solid fa-clipboard-check"></i> 在這裡辦過</div>${rows}</div>`);
        if (!hasEvent) card.classList.add('am-mission-card-log');
        card.classList.add('active');
    }

    // 🎭 番外記事存檔：按 chatId 分卡（跨卡隔離），每卡上限 10 條；正文注入在 os_app_memory_inject.injectMapTheater
    const MAP_THEATER_LOG_KEY = 'aurelia_map_theater_log';
    function _mapTheaterChatId() {
        try { const ST = win.SillyTavern; if (ST && ST.getCurrentChatId) { const id = ST.getCurrentChatId(); if (id != null && id !== '') return String(id); } } catch (e) {}
        return '_global';
    }
    function _mapTheaterList() {
        try {
            const all = JSON.parse(localStorage.getItem(MAP_THEATER_LOG_KEY) || '{}');
            const list = all[_mapTheaterChatId()];
            return Array.isArray(list) ? list : [];
        } catch (e) { return []; }
    }
    // 回 true／false：空間滿了 lsSet 會跳提示，接著要報「整理好了」的地方拿這個擋
    function _mapTheaterSaveList(list) {
        let all = {};
        try { all = JSON.parse(localStorage.getItem(MAP_THEATER_LOG_KEY) || '{}'); } catch (e) {}
        all[_mapTheaterChatId()] = (list || []).slice(0, 10);
        return win.AUI.lsSet(MAP_THEATER_LOG_KEY, JSON.stringify(all), '地圖小劇場的記事');
    }
    function _saveMapTheaterBrief(entry) {
        const list = _mapTheaterList();
        list.unshift(entry);
        _mapTheaterSaveList(list);
    }
    // ♻️ 重壓縮：最近 3 條照留，更早的（含舊綜述）交副模型併成一段 150 字內綜述，用一筆 merged 記錄取代
    async function _recompressMapTheaterLog() {
        try {
            if (!win.OS_API || typeof win.OS_API.chat !== 'function') return { ok: false, msg: 'API 未就緒' };
            const list = _mapTheaterList();
            const KEEP = 3;
            if (list.length <= KEEP + 1) return { ok: false, msg: '記事還少，不用整理' };
            const keep = list.slice(0, KEEP);
            const olds = list.slice(KEEP);
            const blob = olds.map(e => '・〔' + (e.fac || '某處') + '〕' + (e.pair || '') + '：' + (e.brief || '')).join('\n');
            const prompt = '以下是多條 NPC 番外互動記事（由新到舊）。請濃縮成一段 150 字內的**第三人稱客觀綜述**：'
                + '保留仍可能影響後續劇情的資訊（人物、約定、伏筆、關係變化），去掉重複與瑣碎。只輸出綜述本身，不要條列、不要其他說明。\n\n' + blob;
            let config = {};
            if (win.OS_SETTINGS) {
                const sec = win.OS_SETTINGS.getSecondaryConfig ? win.OS_SETTINGS.getSecondaryConfig() : null;
                config = (sec && (sec.key || (sec.useSystemApi && sec.stProfileId))) ? sec : win.OS_SETTINGS.getConfig();
            }
            config.route = 'map_theater';
            const seg = await new Promise((resolve, reject) => {
                win.OS_API.chat([{ role: 'system', content: prompt }], config, null, resolve, reject, { task: 'theater_note', label: '地圖番外重壓縮' });
            });
            const clean = String(seg || '').replace(/<[^>]+>/g, ' ').replace(/\s{2,}/g, ' ').trim();
            if (!clean || clean.length < 10 || clean.startsWith('{"error') || clean.includes('請求失敗') || clean.includes('请求失败')) return { ok: false, msg: '整理失敗，記事未動' };
            keep.push({ fac: '', pair: '往期綜述', brief: clean, ts: olds[olds.length - 1].ts || Date.now(), merged: true });
            if (!_mapTheaterSaveList(keep)) return { ok: false, msg: '整理好了但存不下來，記事未動' };
            return { ok: true, msg: '已把 ' + olds.length + ' 條往期併成一段綜述' };
        } catch (e) { return { ok: false, msg: '整理失敗，記事未動' }; }
    }

    // ── 🎭 設施 NPC 小劇場：跑團當前狀態下的番外（點按才生成，主模型吐 VN 劇本 → VN 播放器 ephemeral 播）──
    //    復用大廳小劇場的鐵則：包 __AURELIA_SUMMARIZING 防 AVS/VecEngine 誤抽、只抽 <content> 沒有就丟棄、
    //    不 saveVnChapter（ephemeral 不落章節）、播放走 showVnPanel('autoload')（switchPage 揭頁+清 _pendingAutoScript 都在那條路上）。
    //    跟大廳版的差異：人設=掃描出的在場 NPC＋當前跑團上下文（buildContext），不注奧瑞亞世界觀、無劇場日誌。
    async function playFacilityTheater() {
        const btn = document.getElementById('am-theater-btn');
        const pool = (STATE.generatedChars || []).filter(c => c && c.name && !c.isLive);
        if (pool.length < 2) return;
        if (btn && btn.disabled) return;
        // 剛好兩位就是他們；多位隨機抽兩位
        const i = Math.floor(Math.random() * pool.length);
        let j = Math.floor(Math.random() * (pool.length - 1)); if (j >= i) j++;
        const a = pool[i], b = pool[j];
        const fac = STATE.activeFacility;
        if (btn) { btn.disabled = true; btn.innerHTML = '<span><i class="fa-solid fa-masks-theater"></i></span> 偷聽中...'; }
        STATE._scanBusyUntil = Date.now() + 120000;   // 生成期間擋過期清空（🍎模式下這次生成也會發 GENERATION_ENDED）
        const _prevSum = win.__AURELIA_SUMMARIZING;
        try {
            if (!win.OS_API || typeof win.OS_API.chat !== 'function') throw new Error('API 未就緒');
            const desc = (c) => `「${c.name}」${c.role ? '，身分/職業：' + c.role : ''}${c.action ? '，正在：' + c.action : ''}${c.dialogue ? '，說過：' + c.dialogue : ''}`;
            let prompt = `【NPC 番外小劇場】請為以下兩位在場人物，在「${(fac && fac.name) || '此地'}」寫一段番外閒聊短劇。\n`
                + `甲：${desc(a)}\n乙：${desc(b)}\n`
                + `要求：\n1. 一切以當前劇情上下文為準（時段、氛圍、事件進展都要一致）；這是主線之外的小插曲，不推進主線、主角不登場。\n`
                + `2. 兩人交替對話 4-8 句，符合各自身分口吻，可自然聊到此地環境或最近發生的事。\n`
                + `3. </content> 收束後，緊接輸出一段 <theater_summary>...</theater_summary>：第三人稱客觀記事 100～200 字（兩人聊了什麼、透露了什麼資訊或情緒、留下什麼約定或伏筆、關係有無變化）。這段只存檔不播出。\n`;
            // 劇本格式、插圖規則、寫作預設、擋主線抽取：跟其他小劇場同一份（os_side_play.js）
            const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
            if (!SP) throw new Error('小劇場共用那支沒載到');
            prompt += '\n' + await SP.rules() + '\n';
            prompt += '\n重要：只輸出 <content>…</content> 與其後的 <theater_summary>…</theater_summary> 兩個區塊，不要任何其他說明文字。';
            const messages = await win.OS_API.buildContext(prompt, 'map_theater');
            win.__AURELIA_SUMMARIZING = true;   // 生成期間擋 AVS/VecEngine/dossier 抽取（SP.ask 也會設，這裡先設住組上下文那段）
            const script = await SP.ask(messages, { task: 'theater', route: 'map_theater' });
            // 攔 <content>：完整→用；只有開標籤(被 maxtoken 截)→補收尾；全無→丟棄（不 wrap 垃圾→黑屏）
            const content = SP.content(script);
            if (!content) throw new Error('生成內容不完整');
            // 📝 摘要跟劇本同一次生成：抓 </content> 後的 <theater_summary> 存進番外記事（供正文注入橋接，見 os_app_memory_inject）
            try {
                const _sum = script.match(/<theater_summary>([\s\S]*?)<\/theater_summary>/i);
                const brief = _sum ? _sum[1].replace(/<[^>]+>/g, ' ').replace(/\s{2,}/g, ' ').trim() : '';
                if (brief && brief.length >= 20) _saveMapTheaterBrief({ fac: (fac && fac.name) || '', pair: a.name + ' × ' + b.name, brief: brief, ts: Date.now() });
                else console.warn('[MapTheater] 本次回覆沒附 <theater_summary>，這場番外不留記事');
            } catch (e) {}
            const ch = { title: ((fac && fac.name) || '') + '番外：' + a.name + ' & ' + b.name, storyId: 'map_theater', storyTitle: '地圖小劇場', content: content, createdAt: Date.now() };
            // 記下原本的故事再換（地圖番外常從故事中途的 VN 末尾開；回大廳時換回去，見 VN_Core._enterTheater）
            try { const V = win.VN_Core; if (V && V._enterTheater) V._enterTheater(ch.storyId, ch.storyTitle); else if (V && V._setStoryId) V._setStoryId(ch.storyId, ch.storyTitle); } catch (e) {}
            win._lobbyPendingChapter = ch;
            try { win.PhoneSystem?.goHome?.(); } catch (e) {}   // 先收掉地圖面板（從 VN 末尾開的話面板還蓋在 VN 上面）
            if (win.AureliaControlCenter && win.AureliaControlCenter.showVnPanel) win.AureliaControlCenter.showVnPanel('autoload');
            else if (win.VN_Core && win.VN_Core._startWithLoader) win.VN_Core._startWithLoader(content, null, { replay: true });   // 番外不是最新這輪：別把還沒插的插圖插進來
            if (btn) { btn.disabled = false; btn.innerHTML = '<span><i class="fa-solid fa-masks-theater"></i></span> 小劇場'; }
        } catch (e) {
            console.warn('[MapTheater] 小劇場生成失敗:', e);
            if (btn) { btn.disabled = false; btn.innerHTML = '<span><i class="fa-solid fa-masks-theater"></i></span> 失敗，再試一次'; }
        } finally {
            setTimeout(() => { win.__AURELIA_SUMMARIZING = _prevSum; }, 4000);   // 撐過 GENERATION_ENDED debounce 再還原
            STATE._scanBusyUntil = Date.now() + 8000;
        }
    }

    // 🔍 小發現 → 小地圖 pin：轉成地標同形狀（isDiscovery 標記）併進 sceneMap.landmarks，
    //    同名去重、最多留 6 個（超出裁最舊）——地標不裁，只裁發現物。
    function _mergeDiscoveriesIntoSceneMap(sceneMap, discoveries) {
        if (!sceneMap || !Array.isArray(discoveries) || !discoveries.length) return false;
        if (!Array.isArray(sceneMap.landmarks)) sceneMap.landmarks = [];
        let added = false;
        for (const d of discoveries) {
            if (!d || !d.title) continue;
            if (sceneMap.landmarks.some(l => l.isDiscovery && l.label === d.title)) continue;
            sceneMap.landmarks.push({
                label: d.title, emoji: d.icon || '🔍', description: d.desc || '',
                x: d.x, y: d.y, isDiscovery: true
            });
            added = true;
        }
        const discs = sceneMap.landmarks.filter(l => l.isDiscovery);
        if (discs.length > 6) {
            const drop = new Set(discs.slice(0, discs.length - 6));
            sceneMap.landmarks = sceneMap.landmarks.filter(l => !drop.has(l));
        }
        return added;
    }

    // 🔥 掃描角色 (Hybrid Tag 解析版)
    async function scanForCharacters() {
        if (blockIfPreview('探索此地')) return;
        const btn = document.getElementById('am-scan-btn');
        STATE._scanning = true;
        btn.innerHTML = SCAN_BUSY_HTML;
        btn.disabled = true;
        // 這一趟沒成功（模型回錯、組上下文失敗）：放開鈕、讓使用者看得到，不然鈕一直停在「掃描中」
        const _scanFailed = (err) => {
            console.error('[Map] 探索失敗:', err);
            STATE._scanning = false;
            STATE._scanBusyUntil = Date.now() + 8000;
            _setScanBtn('<span><i class="fa-solid fa-rotate-right"></i></span> 探索失敗，再試一次');
            if (AUI.toastr) AUI.toastr.error('探索沒有成功，再按一次試試', 'Map');
        };

        const fac = STATE.activeFacility;
        STATE._scanBusyUntil = Date.now() + 120000;   // 掃描忙碌窗：生成期間擋住過期清空（上限2分鐘防呆，收尾時縮短）
        const _SME = win.SCENE_MAP_ENGINE;
        // 沒生過小地圖 → 這次探索「同一份 AI 回覆」順便把小地圖也要了（不再另打第二次 API）
        //   discoveryOnly＝之前只存過發現物的空圖（場景圖本體沒生成過）→ 照樣要
        const _needScene = !!(fac && !_planOf(fac) && (!fac.sceneMap || fac.sceneMap.discoveryOnly) && _SME && typeof _SME.buildScenePrompt === 'function');
        const _zid = STATE.currentZoneId, _fk = STATE.activeFacilityKey;

        // 使用 OS_API
        try {
            let prompt = `請為地點「${fac.name}」生成 2-3 位路人角色與一段環境描寫。`;
            // 📍 地點自己的說明與常客（map_data 的 desc / regulars）：探索不再憑空造人。
            //   常客是「這裡的人本來就會出現的名單」，AI 依時段與劇情決定誰在場；不是要它每次全塞進來。
            if (fac.desc) prompt += `\n【這個地點】${fac.desc}`;
            if (Array.isArray(fac.regulars) && fac.regulars.length) {
                prompt += `\n【常客】${fac.regulars.join('、')}\n規則：在場人物優先從常客裡挑符合當下時段與劇情的，其餘才是新路人；常客是正文既有角色時直接用本名與既有人設，不要重新編造。`;
            }
            // 🕒 時間一致性：讓 AI 從跑團上下文自己判定當下時段，別生出不合時宜的活動
            prompt += '\n【時間一致性】從對話上下文判斷當前劇情的時段與情境，生成的人物與活動必須符合該時段。';
            // 🧑‍🤝‍🧑 跨設施名冊：同區其他地點已掃出的人物唸給 AI 聽，防撞名/行蹤矛盾（A在食堂吃飯就別在B教室出現）
            try {
                const _zone = WORLD().getZone(_zid);
                const _lines = [];
                if (_zone && _zone.facilities && win.OS_DB) {
                    for (const k of Object.keys(_zone.facilities)) {
                        if (k === _fk) continue;
                        const _saved = await win.OS_DB.getMapFacilityData(_zid, k);
                        if (_saved && Array.isArray(_saved.characters) && _saved.characters.length) {
                            const _list = _saved.characters
                                .filter(c => c && c.name && !c.isResident && !c.isLive)
                                .slice(0, 6)
                                .map(c => c.name + (c.role ? `(${c.role})` : ''))
                                .join('、');
                            if (_list) _lines.push(`${_zone.facilities[k].name || k}：${_list}`);
                        }
                    }
                }
                if (_lines.length) {
                    prompt += '\n【同區域其他地點已知在場人物】\n' + _lines.join('\n') +
                        '\n規則：新生成的角色不得與上述人物同名；若劇情需要提及他們，其行蹤必須與所在地點一致。';
                }
            } catch (e) {}
            if (_needScene) {
                // 直接畫的世界：先把零件庫讀進來，要求裡才列得出「已經畫好的東西」，模型不會重畫
                if (win.SCENE_PAINTER && typeof win.SCENE_PAINTER.loadLibrary === 'function' && typeof _SME.isPaintedWorld === 'function' && _SME.isPaintedWorld()) {
                    try { await win.SCENE_PAINTER.loadLibrary(); } catch (e) {}
                }
                const _sp = _SME.buildScenePrompt(_zid, _fk);   // 把 <scene-map> 生成規則拼進同一次呼叫
                // 小地圖規則單獨用時，最後一句是「只輸出 <scene-map> 包裹的內容」，跟探索要的 [NPC]／[📖]／[🔍] 打架：
                //   拼進來時拿掉那句，改說兩種寫在同一份回覆
                if (_sp) prompt += '\n\n' + _sp.replace(/\s*只輸出 <scene-map>[^\n]*\s*$/, '') +
                    '\n\n上面探索要的 [NPC]、[📖]、[🔍] 標籤照常寫，<scene-map>…</scene-map> 區塊接在它們後面，同一份回覆一起輸出。';
            }
            const messages = await win.OS_API.buildContext(prompt, 'map_scan');
            // 🔍 探索此地走副模型（主模型等太久）——工具型生成(路人/環境/小地圖)不需要主模型品質；
            //   舊環境沒 chatSecondary 才退回主模型
            const _dispatch = (typeof win.OS_API.chatSecondary === 'function')
                ? (onFin) => win.OS_API.chatSecondary(messages, null, onFin, _scanFailed, { task: 'map' })
                : (onFin) => win.OS_API.chat(messages, (win.OS_SETTINGS.getConfigFor ? win.OS_SETTINGS.getConfigFor('map') : win.OS_SETTINGS.getConfig()), null, onFin, _scanFailed, { task: 'map' });
            _dispatch(async (txt) => {
                txt = String(txt || '');
                if (!txt.trim()) { _scanFailed('模型回了空白'); return; }
                let chars = [];
                let intro = [];
                let discoveries = [];

                let cleanText = txt.replace(/<scene-map>[\s\S]*?<\/scene-map>/i, '')   // 剝掉小地圖區塊，免得被當對話播
                    .replace(/<draw[\s>][\s\S]*?(<\/draw>|$)/gi, '');                  // 零件圖若寫在小地圖區塊外面也一併剝掉

                // 1. 解析 NPC
                const npcRegex = /\[NPC\|([^|]+)\|([^|]+)\|([^|]+)\|([^\]]+)\]/g;
                let match;
                while ((match = npcRegex.exec(txt)) !== null) {
                    chars.push({
                        name: match[1].trim(),
                        role: match[2].trim(),
                        action: match[3].trim(),
                        dialogue: match[4].trim()
                    });
                    cleanText = cleanText.replace(match[0], '');
                }

                // 2. 解析 Intro [📖|#1|描述]
                const introRegex = /\[📖\|[^|]+\|([^\]]+)\]/g;
                while ((match = introRegex.exec(txt)) !== null) {
                    intro.push(match[1].trim());
                    cleanText = cleanText.replace(match[0], '');
                }

                // 3. 解析 Discoveries [🔍|#1|💊|標題|描述|x:12,y:38]
                //    欄位容錯歸位：AI 常省略#編號、或把 emoji+標題黏一起（跟地標格式看齊）——
                //    錯位會讓標題掉進 emoji 槽(22px大字常駐)、描述掉進短名槽 → 看起來像 popup 沒 toggle。
                const EMOJI_HEAD = /^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{2300}-\u{23FF}]/u;
                const discRegex = /\[🔍\|([^\]]+)\]/g;
                while ((match = discRegex.exec(txt)) !== null) {
                    cleanText = cleanText.replace(match[0], '');
                    const fields = match[1].split('|').map(s => s.trim()).filter(Boolean);
                    if (fields.length && /^[#＃]?\d+$/.test(fields[0])) fields.shift();   // 掉頭的 #編號 欄
                    // 座標欄可能在任何位置（通常最後）
                    let coords = '';
                    const ci = fields.findIndex(f => /x\s*[:：]\s*\d/i.test(f) && /y\s*[:：]\s*\d/i.test(f));
                    if (ci >= 0) coords = fields.splice(ci, 1)[0];
                    // emoji：獨立欄 or 黏在標題開頭
                    let icon = '🔍';
                    if (fields.length) {
                        const em = String(fields[0]).match(EMOJI_HEAD);
                        if (em) {
                            icon = em[0];
                            const rest = fields[0].slice(em[0].length).replace(/^[️‍]+/, '').trim();   // 🗝️ 這種帶變體符號的，剩下的看不見字元不能當標題
                            if (rest) fields[0] = rest; else fields.shift();
                        }
                    }
                    const title = (fields.shift() || '').trim();
                    if (!title) continue;
                    const desc = fields.join('，').trim();
                    const xm = coords.match(/x\s*[:：]\s*(\d+(?:\.\d+)?)/i);
                    const ym = coords.match(/y\s*[:：]\s*(\d+(?:\.\d+)?)/i);
                    discoveries.push({
                        icon, title, desc,
                        x: xm ? Math.max(0, Math.min(100, parseFloat(xm[1]))) : (Math.floor(Math.random() * 70) + 15),
                        y: ym ? Math.max(0, Math.min(100, parseFloat(ym[1]))) : (Math.floor(Math.random() * 40) + 18)
                    });
                }

                cleanText = cleanText.trim();
                
                // 🔥 將剩下純對話交給大廳播放
                _playToLobby(cleanText);

                STATE.generatedChars = chars;   // 可以為空：封閉場景（無限流副本之類）沒人就沒人，不硬塞路人
                STATE.introSegments = intro.length > 0 ? intro : ["四周靜悄悄的，暫時沒有值得注意的動靜。"];

                // 💾 掃描結果落地（治「開場語/路人離開設施就蒸發」——saveMapFacilityData 以前是沒人呼叫的死代碼）
                //    留到下一次掃描覆蓋＝狀態更新才換班；只存真解析結果，不存兜底填充
                if (chars.length || intro.length) {
                    try { await win.OS_DB?.saveMapFacilityData?.(_zid, _fk, { characters: chars, intro: intro }); } catch (e) {}
                }

                STATE._scanning = false;
                renderScanResults();   // 換字、放開鈕都在這裡

                // 🗺️ 同一份回覆裡的 <scene-map> → 解析＋補底板圖＋存檔；🔍 小發現轉成地標同形狀併進
                //    sceneMap.landmarks（isDiscovery 標記），跟場景圖走同一條持久化管道——
                //    治舊蟲：以前小發現只活在記憶體（saveMapFacilityData 從沒被呼叫），離開設施就蒸發。
                //    （放最後：背景生圖較慢，別擋路人先顯示）
                try {
                    let _sm = (fac && fac.sceneMap) || null;
                    let _fresh = false;
                    if (_needScene && _SME && typeof _SME.applySceneMapFromText === 'function') {
                        // 場景圖重生會換新物件 → 先撈舊圖上的小發現，等下併回來不弄丟
                        const _oldDiscs = (_sm && Array.isArray(_sm.landmarks))
                            ? _sm.landmarks
                                .filter(l => l.isDiscovery && !(l.emoji && [...String(l.emoji)].length > 3))   // 錯位壞資料不搬進新圖
                                .map(l => ({ icon: l.emoji, title: l.label, desc: l.description, x: l.x, y: l.y }))
                            : [];
                        const _gen = await _SME.applySceneMapFromText(_zid, _fk, txt);
                        if (_gen) { _sm = _gen; _fresh = true; discoveries = _oldDiscs.concat(discoveries); }
                    }
                    // 連場景圖都沒有：開一張只有發現物的空圖，標 discoveryOnly 讓下次探索照樣補正圖
                    if (!_sm && discoveries.length) _sm = { backdropPrompt: '', backdropUrl: '', landmarks: [], generatedAt: Date.now(), discoveryOnly: true };
                    if (_sm) {
                        // 🧹 舊壞資料：先前欄位錯位存進來的發現物（emoji 槽塞了整串標題文字）→ 移除，這輪重新收
                        let _cleaned = false;
                        if (Array.isArray(_sm.landmarks)) {
                            const _bad = l => l.isDiscovery && l.emoji && [...String(l.emoji)].length > 3;
                            if (_sm.landmarks.some(_bad)) { _sm.landmarks = _sm.landmarks.filter(l => !_bad(l)); _cleaned = true; }
                        }
                        const _merged = _mergeDiscoveriesIntoSceneMap(_sm, discoveries);
                        if (_merged && _sm.landmarks.some(l => !l.isDiscovery)) delete _sm.discoveryOnly;
                        if (_fresh || _merged || _cleaned) {
                            try { await win.WORLD_RUNTIME?.saveFacilitySceneMap?.(_zid, _fk, _sm); } catch (e) { console.warn('[Map] 小地圖存檔失敗:', e); }
                            renderScanResults();
                        }
                    }
                } catch (e) { console.error('[Map] sceneMap 解析失敗:', e); }
                STATE._scanBusyUntil = Date.now() + 8000;   // 收尾：留 8 秒尾巴蓋過事件 debounce，之後照常放行過期清空
            });
        } catch (e) {
            _scanFailed(e);
        }
    }

    function openCharacterDetail(idx) {
        const char = STATE.generatedChars[idx];
        const modal = document.getElementById('am-char-modal');
        
        // 替換彈窗內容，加入 char.action (動作描述)
        modal.innerHTML = `
            <div class="am-modal-card" onclick="event.stopPropagation()">
                <div style="padding:20px; text-align:center;">
                    <h3 style="color: #D4AF37; margin: 0 0 5px 0;">${_h(char.name)}</h3>
                    <p style="color: #888; font-size: 12px; margin: 0 0 15px 0;">${_h(char.role)}</p>
                    
                    <!-- 這裡是新加的動作描述區塊 -->
                    <div style="background: rgba(20,20,20,0.8); border-radius: 6px; padding: 10px; margin-bottom: 15px; border: 1px solid #333;">
                        <p style="color: #aaa; font-style: italic; font-size: 13px; margin: 0;">${_h(char.action || '靜靜地待在這裡')}</p>
                    </div>
                    
                    <!-- 對話區塊 -->
                    <p style="color: #fff; font-size: 14px; line-height: 1.5; margin: 0 0 20px 0;">" ${_h(char.dialogue || '...')} "</p>
                    
                    <div class="am-btn-row">
                        <button class="am-btn-full am-btn-main" onclick="window.AUREALIS_MAP.interactChar(${idx})">搭話</button>
                        <button class="am-btn-full" style="background:#333; color:#aaa;" onclick="window.AUREALIS_MAP.closeModal()">關閉</button>
                    </div>
                </div>
            </div>
        `;
        modal.classList.add('active');
    }

    function interactChar(idx) {
        if (blockIfPreview('搭話')) return;
        const char = STATE.generatedChars[idx];
        const prompt = `[System: Interaction]\n{{user}} 正在與 ${char.name} (${char.role}) 搭話。\n地點: ${STATE.activeFacility.name}`;
        // 欄位叫 message（酒館助手只認這個；傳 content 插進去的是空訊息）
        if (win.TavernHelper) win.TavernHelper.createChatMessages([{ role: 'system', message: prompt }]);
        else if (_isPwa()) {
            // 網頁版：{{user}} 先換成使用者的名字（網頁版送出去的字不會再展開巨集），收著等下一句
            let me = '';
            try { me = (win.OS_PERSONA && win.OS_PERSONA.getName && win.OS_PERSONA.getName()) || ''; } catch (e) {}
            const text = prompt.replace(/\{\{user\}\}/g, me || '主角');
            _talkHold(text).then(ok => { if (ok) AUI.toast('要跟' + char.name + '搭話了，下一句話送出時會一起帶給劇情'); });
        }
        exitMap();
    }

    function closeModal() {
        document.getElementById('am-char-modal').classList.remove('active');
    }

    function closeDetail() {
        document.getElementById('am-detail-view').classList.remove('active');
    }
    
    async function refreshEvents() {
        if (blockIfPreview('刷新情報')) return;
        await generateWorldEvents(true);
    }

    async function clearAllData() {
        STATE.activeEvents = {};
        STATE.generatedChars = [];
        STATE.introSegments = [];
        STATE.lastRefreshTime = 0;
        STATE.pendingEventKey = null;
        STATE.activeCharIndex = -1;
        if (win.OS_DB) {
            // 只清探索快照（非 __world__ key）——世界資料同住 map_data store，刪世界走多世界管理的 _deleteWorld/_wipeAllDynamicWorlds
            try { await win.OS_DB.clearMapScanSnapshots(); } catch (e) {}
        }
        AUI.alert('已清空地圖數據');
        renderHome();
    }

    // 🕒 跑團往前走一輪（正文生成完成）→ 全區探索快照過期：清空所有設施的路人/開場語
    //    （定案的清除時機：故事時間狀態變了；小地圖的地標/發現物是場景固有、不清。
    //     「重新掃描」鈕仍是當前橋段內的手動重抽，兩者不衝突。）
    //    dryRun 只發 STARTED 不發 ENDED → 這裡天然安全；大總結/小劇場等內部生成靠 __AURELIA_SUMMARIZING 擋。
    let _scanPurgeT = null;
    function _onStoryAdvanced() {
        if (win.__AURELIA_SUMMARIZING) return;
        // 🚨 地圖自己的掃描若走 🍎 generateRaw 派發（跟隨酒館模式）也會發 GENERATION_ENDED——
        //    沒這個守衛會「掃完 1.5 秒自己清掉自己剛存的快照」（NPC 關窗即蒸發的真兇）
        if (Date.now() < (STATE._scanBusyUntil || 0)) return;
        if (_scanPurgeT) clearTimeout(_scanPurgeT);
        _scanPurgeT = setTimeout(() => {
            _scanPurgeT = null;
            console.log('[Map] 🕒 跑團推進一輪 → 全區探索快照過期清空');
            try { win.OS_DB?.clearMapScanSnapshots?.(); } catch (e) {}
        }, 1500);   // debounce 跟 state_runtime 同款，避開連發事件
    }
    (function _wireScanPurge(tries) {
        if (win.eventOn && win.tavern_events && win.tavern_events.GENERATION_ENDED) {
            win.eventOn(win.tavern_events.GENERATION_ENDED, _onStoryAdvanced);
            win.eventOn(win.tavern_events.GENERATION_ENDED, () => { if (!win.__AURELIA_SUMMARIZING) setTimeout(_intelScanLatest, 800); });   // 👤 人物情報：新的一章裡有沒有 [Intel|…]
            if (win.tavern_events.CHAT_CHANGED) win.eventOn(win.tavern_events.CHAT_CHANGED, _onStoryAdvanced);   // 換卡＝故事換頁，快照跨卡不留
            return;
        }
        if ((tries || 0) < 20) setTimeout(() => _wireScanPurge((tries || 0) + 1), 500);   // 事件系統晚就緒→重試 10 秒放棄
    })();
    // 網頁版（10-20 補齊）：「跑團推進一輪」＝一章寫完存檔（VN_CHAPTER_SAVED）；只認現在這段故事的章
    win.addEventListener('VN_CHAPTER_SAVED', (e) => {
        if (!_isPwa()) return;
        const d = (e && e.detail) || {};
        let cur = '';
        try { cur = localStorage.getItem('vn_current_story_id') || ''; } catch (err) {}
        if (d.storyId && cur && d.storyId !== cur) return;
        _intelScanText(d.content);   // 👤 人物情報：這一章裡的 [Intel|…]
        _onStoryAdvanced();
    });

    // 訂閱世界容器變動 → 自動重渲染
    if (win.WORLD_RUNTIME && typeof win.WORLD_RUNTIME.onChange === 'function') {
        win.WORLD_RUNTIME.onChange(() => {
            if (STATE.container) {
                updatePreviewBanner();
                if (STATE.view === 'home') renderHome();
            }
        });
    }

    // 地點頁（探索此地那一層）沒有叫 close 的鈕：Esc 照返回鈕退回區域
    try { const _A = win.AUI || window.AUI; if (_A && _A.escLayer) _A.escLayer(() => document.querySelector('#am-detail-view.active .am-detail-back'), () => closeDetail()); } catch (e) {}

    // 掛載全域
    window.AUREALIS_MAP = {
        launch: launchMap,
        setGuest,
        enterZone,
        handleBack,
        refreshEvents,
        openFacilityDetail,
        closeDetail,
        scanForCharacters,
        playFacilityTheater,
        openCharacterDetail,
        interactChar,
        acceptMission,
        selectMissionMode,
        closeMissionConfirm,
        confirmAcceptMission,
        closeModal,
        initCurrentWorld,
        useAurealisFallback,
        generateSchedules,
        _switchScheduleTab,
        _regenerateSchedules,
        showWorldManager,
        showMapSettings,
        showMapTheaterLog,
        _mapSaveSettings,
        exitPreview: exitPreviewMap,
        _previewWorld,
        _deleteWorld,
        _wipeAllDynamicWorlds,
        clearAllData,
        // console 診斷用（無 F12 環境）：底板→可站遮罩 / 白率打分
        buildBackdropMask: _buildBackdropMask,
        bdWhiteRatio: _bdWhiteRatio,
        _onMissionPaid,
        missionDoneFromStory,
        intelFromStory,
        intelOf,
        showIntelBook,
        missionReminderText,
        missionsRunning,
        missionMergeHeld,
        missionHeldText,
        _missionDrop,
    };

    // 📒 錢包同步說「劇情裡這筆入帳了」→ 委託報酬就記成辦完（wx_core 的 _storySyncNow 發）。
    //   聽一次就好；透過 AUREALIS_MAP 轉，本支重載後叫到的是新的那份
    if (!win.__amMissionPaidHooked) {
        win.__amMissionPaidHooked = true;
        win.addEventListener('aurelia:story-paid', (ev) => {
            try { const M = window.AUREALIS_MAP || win.AUREALIS_MAP; if (M && M._onMissionPaid) M._onMissionPaid(ev && ev.detail); } catch (e) {}
        });
    }

    // 🔥 註冊到 OS 系統
    win.OS_MAP = { launchApp: launchMap };
})();