/**
 * core/void/panels.js — 成就面板 + 404 商店面板
 * 從 void_terminal.js 抽出。零橋接：只摸 DOM + window.OS_*。
 *
 * V1.4 (2026-05-16): 雙皮膚 + 情緒分流（資料共享，按大廳模式各看各的）
 *   - 預設模式 (瀅瀅票根)：顯示瀅瀅 emotion + 中性
 *   - .mode-404 (柴郡卡帶)：顯示柴郡 emotion + 中性
 *   - 中性 emotion 兩邊都看得到（避免成就懸空）
 *   - 無 emotion 的舊資料：兩邊都顯示
 *   - 商店之後另開分支
 */
(function (VoidPanels) {
    'use strict';

    // ────────────────────────────────────────────────
    // emotion → 角色分流表（情緒分配規則，與《規範》表情清單對齊）
    // 'cheshire' / 'yingying' / 'both'
    // ────────────────────────────────────────────────
    const EMOTION_TO_CHAR = {
        // 柴郡：異常觀察 → 黑市
        Smirk: 'cheshire', Annoyed: 'cheshire', Angry: 'cheshire', Teasing: 'cheshire',
        JumpScare: 'cheshire', Sex: 'cheshire', Dissatisfied: 'cheshire',
        // 瀅瀅：故事素材 → 菜單
        Happy: 'yingying', Excited: 'yingying', Sad: 'yingying', Embarrassed: 'yingying',
        Awkward: 'yingying', Sleepy: 'yingying', Amazed: 'yingying', Pout: 'yingying',
        // 中性：兩邊都收
        Neutral: 'both', Think: 'both', Surprised: 'both', Craving: 'both',
        Laughing: 'both', Tired: 'both', Confused: 'both', Distressed: 'both',
        Unhappy: 'both', Sighing: 'both'
    };

    /** 分類：異常(柴郡)/故事(瀅瀅)/日常(中性+舊資料)——收藏冊 tab 跟兌換分流都用這個 */
    function catOf(a) {
        const o = EMOTION_TO_CHAR[a.emotion];
        if (o === 'cheshire') return 'anomaly';
        if (o === 'yingying') return 'story';
        return 'daily';
    }

    // ===== 成就面板 =====
    function openAchievementPanel() {
        const overlay = document.getElementById('achievement-panel-overlay');
        if (!overlay) return;
        overlay.style.display = 'flex';
        // 外框＝共用的視差底（css/aurelia_pxbase.css 的 .pxb-win.pxb-lobby）：底下墊一層很淡的點線網格，每次打開換一組串接
        //   （12-09 以前是 core/void/frames.js 畫的花框，舊的那層還在就拿掉）
        try {
            overlay.querySelectorAll(':scope > .aurelia-vframe').forEach(x => x.remove());
            const PX = window.PxBase || (window.parent || window).PxBase;
            if (PX) PX.mountNet(overlay);
        } catch (e) { console.warn('[Panels] 成就窗網格沒畫上', e); }
        renderAchievementList();
        // 開窗：共用的串串開法（PxBase.winFx，播完自己收）
        try { const PX = window.PxBase || (window.parent || window).PxBase; if (PX && PX.winFx) PX.winFx(overlay, 'in'); } catch (e) {}
    }

    function closeAchievementPanel() {
        const overlay = document.getElementById('achievement-panel-overlay');
        if (!overlay || overlay.style.display === 'none') return;
        // 關窗倒著播完才藏；播到一半又被打開（winFx 回 false）就不藏
        const PX = window.PxBase || (window.parent || window).PxBase;
        if (PX && PX.winFx) PX.winFx(overlay, 'out').then(ok => { if (ok) overlay.style.display = 'none'; });
        else overlay.style.display = 'none';
    }

    function _escapeHtml(s) {
        return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    // ── 成就收藏冊（單本共用：tab 分類取代舊「雙皮膚各看各的」；兌換按票券類型分流）──
    let _achTab = 'all';

    function _achMsg(text, ok) {
        const el = document.getElementById('achv2-msg');
        if (!el) return;
        el.textContent = text || '';
        el.classList.toggle('ok', !!ok);
        clearTimeout(el._t);
        if (text) el._t = setTimeout(() => { el.textContent = ''; }, 6000);
    }

    function _achDate(ts) {
        const d = new Date(ts || 0);
        return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
    }

    // 兩個入口共用篩選、排序、徽章與領取流程，分類只由 catOf 決定。
    function achievementRows(all, tab) {
        return all.filter(a => tab === 'all' || catOf(a) === tab)
            .sort((x, y) => (x.redeemed - y.redeemed) || ((y.timestamp || 0) - (x.timestamp || 0)));
    }

    // 同一欄先比具體詞，再比容易出現在複合詞裡的單字。
    const BADGE_ICONS = [
        [/煙花|烟花|煙火|烟火|爆裂/, 'burst'],
        [/快遞|快递|包裹|配送/, 'box'],
        [/約定|约定|承諾|承诺|盟約|盟约/, 'handshake-simple'],
        [/相遇|初遇|邂逅|重逢|初見|初见/, 'handshake'],
        [/迷途|迷路|迷失|方向|指南針|指南针/, 'compass'],
        [/時刻|时刻|時間|时间|時鐘|时钟|午夜|倒數|倒数/, 'clock'],
        [/咖啡|拿鐵|拿铁|濃縮|浓缩|熱茶|热茶/, 'mug-hot'],
        [/樂章|乐章|音樂|音乐|旋律|樂曲|乐曲|歌|琴|演奏/, 'music'],
        [/渡輪|渡轮|船|航海|遠航|远航|出航|郵輪|邮轮/, 'ship'],
        [/燈塔|灯塔|燭光|烛光|燈光|灯光|靈感|灵感|燈火|灯火/, 'lightbulb'],
        [/月光|月亮|月色|星月|新月|深夜|晚安/, 'moon'],
        [/星光|星空|星辰|星星|流星|閃耀|闪耀/, 'star'],
        [/曙光|陽光|阳光|晨光|日出|日落|黎明|朝陽|朝阳|晴天/, 'sun'],
        [/來信|来信|信封|信紙|信纸|信件|情書|情书|郵件|邮件|回信|寄信|信箱/, 'envelope'],
        [/雨|傘|伞/, 'umbrella'],
        [/貓|猫|喵/, 'cat'],
        [/犬|狗|汪汪/, 'dog'],
        [/鳥|鸟|白鴿|白鸽|羽翼/, 'dove'],
        [/獵|猎|追蹤|追踪|瞄準|瞄准/, 'crosshairs'],
        [/刀|利刃|匕首/, 'knife'],
        [/聲|声|回音|聆聽|聆听/, 'volume-high'],
        [/信號|信号|電波|电波|通訊|通讯/, 'tower-broadcast'],
        [/信任|信賴|信赖|守護|守护|保護|保护|防線|防线/, 'shield-halved'],
        [/信/, 'envelope'],
        [/光/, 'sun'],
        [/車站|车站|列車|列车|火車|火车|地鐵|地铁|鐵路|铁路/, 'train'],
        [/車票|车票|門票|门票|票根|入場券|入场券/, 'ticket'],
        [/汽車|汽车|計程車|计程车|開車|开车|公路/, 'car'],
        [/飛機|飞机|機場|机场|起飛|起飞|航班/, 'plane'],
        [/海|浪潮|河流|湖水|潮汐|波濤|波涛/, 'water'],
        [/山|高峰|攀登|登頂|登顶/, 'mountain'],
        [/森林|樹|树|林間|林间/, 'tree'],
        [/花園|花园|種子|种子|發芽|发芽|花開|花开|花店|苗圃/, 'seedling'],
        [/雪|冰封|寒冬|霜/, 'snowflake'],
        [/雷|閃電|闪电|電力|电力/, 'bolt'],
        [/火|燃燒|燃烧|烈焰/, 'fire'],
        [/雲|云|霧|雾|陰天|阴天/, 'cloud'],
        [/風|风|微涼|微凉/, 'wind'],
        [/日記|日记|筆記|笔记|手帳|手帐|日誌|日志/, 'book-bookmark'],
        [/筆|笔|書寫|书写|簽名|签名|墨水|落款/, 'pen-nib'],
        [/書|书|閱讀|阅读|章節|章节|篇章|故事/, 'book-open'],
        [/照片|相片|合照|攝影|摄影|快門|快门|鏡頭|镜头/, 'camera'],
        [/畫|画|顏料|颜料|色彩|素描/, 'palette'],
        [/舞台|戲|戏|表演|面具|謝幕|谢幕/, 'masks-theater'],
        [/禮物|礼物|驚喜|惊喜|贈禮|赠礼/, 'gift'],
        [/生日|蛋糕|甜點|甜点/, 'cake-candles'],
        [/晚餐|午餐|早餐|料理|美食|餐桌|吃飯|吃饭/, 'utensils'],
        [/酒|乾杯|干杯|慶祝|庆祝/, 'champagne-glasses'],
        [/愛|爱|喜歡|喜欢|告白|心動|心动|擁抱|拥抱|親吻|亲吻/, 'heart'],
        [/淚|泪|哭|悲傷|悲伤|水滴/, 'droplet'],
        [/笑|開心|开心|快樂|快乐/, 'face-smile'],
        [/夢|梦|睡|休息|旅館|旅馆/, 'bed'],
        [/鑰匙|钥匙|解鎖|解锁|開鎖|开锁/, 'key'],
        [/秘密|密碼|密码|上鎖|上锁|封印/, 'lock'],
        [/謎|谜|線索|线索|真相|偵探|侦探|調查|调查|尋找|寻找/, 'magnifying-glass'],
        [/記憶|记忆|回憶|回忆|往事|遺忘|遗忘/, 'film'],
        [/地圖|地图|街道|街角|小巷|城市/, 'map-location-dot'],
        [/旅程|旅行|旅途|行李|啟程|启程|出發|出发/, 'suitcase'],
        [/足跡|足迹|腳印|脚印|散步|漫步|腳步|脚步/, 'shoe-prints'],
        [/回家|歸途|归途|故鄉|故乡|房子|住所|家園|家园/, 'house'],
        [/門|门|入口|出口|通道/, 'door-open'],
        [/電話|电话|來電|来电|通話|通话/, 'phone'],
        [/對話|对话|聊天|消息|留言|低語|低语|悄悄話|悄悄话/, 'comments'],
        [/冠軍|冠军|勝利|胜利|獲勝|获胜|獎盃|奖杯/, 'trophy']
    ];
    const NEUTRAL_ICONS = [
        'feather', 'leaf', 'gem', 'bookmark', 'cube', 'puzzle-piece', 'clover', 'flag', 'paper-plane', 'bell',
        'anchor', 'hourglass-half', 'chess-knight', 'infinity', 'dice', 'splotch', 'shapes', 'fingerprint', 'fan', 'scroll',
        'ribbon', 'rocket', 'crown', 'pencil', 'map-pin', 'wand-magic-sparkles', 'medal', 'mountain-sun', 'palette', 'award'
    ];

    function badgeIcon(a) {
        for (const text of [a.name, a.desc]) {
            if (!text) continue;
            const hit = BADGE_ICONS.find(([pattern]) => pattern.test(text));
            if (hit) return hit[1];
        }
        // 只雜湊名稱，跨故事、重新載入或兌換後不換圖。
        let hash = 2166136261;
        for (const ch of a.name || '') hash = Math.imul(hash ^ ch.codePointAt(0), 16777619);
        return NEUTRAL_ICONS[(hash >>> 0) % NEUTRAL_ICONS.length];
    }

    // 情緒只影響徽章色，原本的分類和兌換歸屬仍由 catOf 處理。
    const BADGE_TONES = {
        Happy: 'gold', Excited: 'gold', Laughing: 'gold', Amazed: 'gold',
        Sad: 'blue', Tired: 'blue', Sleepy: 'blue', Unhappy: 'blue', Sighing: 'blue', Distressed: 'blue',
        Angry: 'red', Annoyed: 'red', Dissatisfied: 'red', Pout: 'red', JumpScare: 'red',
        Teasing: 'purple', Smirk: 'purple', Sex: 'purple',
        Think: 'teal', Confused: 'teal', Surprised: 'teal',
        Embarrassed: 'pink', Awkward: 'pink', Craving: 'pink',
        Neutral: 'gray'
    };

    function achievementBadge(a) {
        const icon = badgeIcon(a);
        const badge = document.createElement('div');
        badge.className = 'achv2-tk-badge';
        badge.dataset.tone = BADGE_TONES[a.emotion] || 'gray';
        badge.setAttribute('aria-hidden', 'true');
        const glyph = document.createElement('i');
        glyph.className = 'fa-solid fa-' + icon;
        if (icon === 'knife') glyph.classList.add('fa-utensils');
        badge.appendChild(glyph);
        return badge;
    }


    function achievementFoot(a, message = _achMsg) {
        const anomaly = catOf(a) === 'anomaly';
        const foot = document.createElement('div');
        foot.className = 'achv2-tk-foot';
        const status = document.createElement('span');
        status.className = 'achv2-tk-status';
        if (a.redeemed) {
            status.innerHTML = a.currency === 'pt'
                ? '<i class="fa-solid fa-coins"></i> ' + (a.shards || 0) + ' PT'
                : '<i class="fa-solid fa-gem"></i> ' + (a.shards || 0);
        } else {
            status.innerHTML = '<i class="fa-regular fa-hourglass-half"></i> 待兌換';
        }
        const date = document.createElement('span');
        date.className = 'achv2-tk-date';
        date.textContent = _achDate(a.timestamp);
        foot.append(status, date);
        if (!a.redeemed) {
            const claim = document.createElement('button');
            claim.type = 'button';
            claim.className = 'achv2-tk-claim';
            claim.textContent = '領取';
            claim.addEventListener('click', async () => {
                if (claim.disabled) return;
                claim.disabled = true;
                claim.textContent = '估值中…';
                let r = { ok: false, msg: '兌換窗口沒開' };
                try {
                    r = anomaly
                        ? await window.OS_404_STORE.evaluateAchievements([a])
                        : await window.OS_PT.evaluateAchievementsPT([a]);
                } catch (e) { r = { ok: false, msg: '系統異常' }; }
                if (r.ok) {
                    const gain = anomaly ? (r.totalShards + ' 碎片') : (r.totalPT + ' PT');
                    const say = (r.results && r.results[0] && r.results[0].comment) ? '「' + r.results[0].comment + '」' : '';
                    message((anomaly ? '柴郡收下了，' : '白兔先生蓋章，') + '+' + gain + ' ' + say, true);
                    refreshAchievement();
                } else {
                    message(r.msg || '估值失敗，再試一次', false);
                    claim.disabled = false;
                    claim.textContent = '領取';
                }
            });
            foot.appendChild(claim);
        }
        return foot;
    }

    // 單張票券：異常=404 黑卡、其餘=白票券；待兌換給「領取」鈕（白票→白兔換PT、黑卡→柴郡換碎片）
    function _achTicketEl(a) {
        const cat = catOf(a);
        const anomaly = cat === 'anomaly';
        const tk = document.createElement('div');
        tk.className = 'achv2-tk ' + (anomaly ? 'anomaly' : 'std') + (a.redeemed ? ' redeemed' : '');
        tk.title = a.name + (a.desc ? ' — ' + a.desc : '');

        const stub = document.createElement('div');
        stub.className = 'achv2-tk-stub';
        stub.textContent = anomaly ? 'ANOMALY FILE' : (a.redeemed ? 'MEMORY SAVED' : 'UNCLAIMED');

        const main = document.createElement('div');
        main.className = 'achv2-tk-main';
        const head = document.createElement('div');
        head.className = 'achv2-tk-head';
        const badge = achievementBadge(a);
        const name = document.createElement('div');
        name.className = 'achv2-tk-name';
        name.textContent = a.name || '未命名成就';   // textContent 防注入
        head.append(badge, name);
        const desc = document.createElement('div');
        desc.className = 'achv2-tk-desc';
        desc.textContent = a.desc || '';
        // 估值當下的那句點評（白兔／柴郡）：兌換後蓋在票上，滑過看全文
        let note = null;
        if (a.redeemed && a.comment) {
            note = document.createElement('div');
            note.className = 'achv2-tk-note';
            note.title = a.comment;
            const nico = document.createElement('i');
            nico.className = 'fa-solid ' + (anomaly ? 'fa-cat' : 'fa-stamp');
            const ntxt = document.createElement('span');
            ntxt.textContent = a.comment;   // textContent 防注入
            note.append(nico, ntxt);
        }
        const foot = achievementFoot(a);
        // 高額紀念：兌換值 ≥100 貼稀有星星
        if (a.redeemed && (a.shards || 0) >= 100) {
            const star = document.createElement('div');
            star.className = 'achv2-tk-star';
            tk.appendChild(star);
        }
        main.append(head, desc);
        if (note) main.appendChild(note);
        main.appendChild(foot);
        tk.append(stub, main);
        return tk;
    }

    function renderAchievementList() {
        const listEl = document.getElementById('ach-list');
        if (!listEl) return;

        const all = (window.OS_ACHIEVEMENT && window.OS_ACHIEVEMENT.getAll)
            ? window.OS_ACHIEVEMENT.getAll() : [];
        const pendingAll = all.filter(a => !a.redeemed);

        const countEl = document.getElementById('achv2-count');
        const pendEl  = document.getElementById('achv2-pending');
        if (countEl) countEl.textContent = String(all.length);
        if (pendEl)  pendEl.textContent  = String(pendingAll.length);

        // 分類 tab（只綁一次）
        const tabsEl = document.getElementById('achv2-tabs');
        if (tabsEl && !tabsEl._bound) {
            tabsEl._bound = true;
            tabsEl.addEventListener('click', (e) => {
                const b = e.target.closest('.achv2-tab');
                if (!b) return;
                _achTab = b.dataset.cat || 'all';
                tabsEl._slide = true;   // 點的才滑，開窗、重畫直接放好
                renderAchievementList();
            });
        }
        if (tabsEl) {
            tabsEl.querySelectorAll('.achv2-tab').forEach(b => { const on = (b.dataset.cat || 'all') === _achTab; b.classList.toggle('on', on); b.classList.toggle('is-on', on); });
            try { const PX = window.PxBase || (window.parent || window).PxBase; if (PX && PX.tabsPlace) PX.tabsPlace(tabsEl, !!tabsEl._slide); } catch (e) {}
            tabsEl._slide = false;
        }
        const footMid = document.getElementById('achv2-foot-mid');
        if (footMid) footMid.textContent = 'COLLECTED ' + all.length + ' // PENDING ' + pendingAll.length;

        // 清空（只綁一次）
        const clearBtn = document.getElementById('ach-clear-btn');
        if (clearBtn) clearBtn.style.display = all.length > 0 ? '' : 'none';
        if (clearBtn && !clearBtn._bound) {
            clearBtn._bound = true;
            clearBtn.onclick = async () => {
                const n = (window.OS_ACHIEVEMENT?.getAll?.() || []).length;
                if (!await AUI.confirm(`確定要清空全部 ${n} 筆成就？此動作無法復原。`)) return;
                if (window.OS_DB && window.OS_DB.clearAchievements) await window.OS_DB.clearAchievements();
                if (window.OS_ACHIEVEMENT && window.OS_ACHIEVEMENT.load) await window.OS_ACHIEVEMENT.load();
                renderAchievementList();
            };
        }

        // 一鍵全兌：白兔跟柴郡各跑一輪（只綁一次）
        const redeemBtn = document.getElementById('ach-redeem-btn');
        if (redeemBtn) redeemBtn.style.display = pendingAll.length > 0 ? '' : 'none';
        if (redeemBtn && !redeemBtn._bound) {
            redeemBtn._bound = true;
            redeemBtn.onclick = async () => {
                if (redeemBtn.disabled) return;
                redeemBtn.disabled = true;
                const old = redeemBtn.innerHTML;
                redeemBtn.textContent = '估值中…';
                let pt = 0, shards = 0, fail = '';
                try {
                    const r1 = await window.OS_PT?.evaluateAchievementsPT?.();
                    if (r1?.ok) pt = r1.totalPT || 0; else if (r1 && !/沒有/.test(r1.msg || '')) fail = r1.msg || '';
                } catch (e) {}
                try {
                    const r2 = await window.OS_404_STORE?.evaluateAchievements?.();
                    if (r2?.ok) shards = r2.totalShards || 0; else if (r2 && !fail && !/沒有/.test(r2.msg || '')) fail = r2.msg || '';
                } catch (e) {}
                redeemBtn.disabled = false;
                redeemBtn.innerHTML = old;
                if (pt || shards) {
                    const parts = [];
                    if (pt) parts.push('+' + pt + ' PT');
                    if (shards) parts.push('+' + shards + ' 碎片');
                    _achMsg('兌換完成！' + parts.join('、'), true);
                    window.VoidUiSfx?.play('unlock');
                } else {
                    _achMsg(fail || '沒有成功兌換任何成就', false);
                    window.VoidUiSfx?.play('error');
                }
                refreshAchievement();
                renderAchievementList();
            };
        }

        // 入口紅點（全域 pending，不再按皮膚分）
        const dockAch = document.getElementById('lb-dock-ach');
        if (dockAch) dockAch.classList.toggle('has-pending', pendingAll.length > 0);

        // 過濾 + 排序：待兌換優先、新的在前
        const show = achievementRows(all, _achTab);

        listEl.innerHTML = '';
        if (!show.length) {
            const hint = _achTab === 'anomaly'
                ? '異常紀錄為零。把人玩崩了它們就會出現。'
                : '還沒有這一類的收藏。';
            listEl.innerHTML = `<div class="achv2-empty">── 這一頁還是空白 ──<br><span class="achv2-empty-hint">${_escapeHtml(hint)}</span></div>`;
            return;
        }
        show.forEach(a => listEl.appendChild(_achTicketEl(a)));
    }

    // ===== 404 商店面板 =====
    function openStorePanel() {
        const overlay = document.getElementById('store-panel-overlay');
        if (!overlay) return;
        overlay.style.display = 'flex';
        _renderStoreContent(overlay);
    }

    function closeStorePanel() {
        const overlay = document.getElementById('store-panel-overlay');
        if (overlay) overlay.style.display = 'none';
    }

    function _renderStoreContent(overlay) {
        // 更新碎片顯示
        const shardsDisplay = overlay.querySelector('#store-shards-display');
        if (shardsDisplay && window.OS_404_STORE) {
            shardsDisplay.innerHTML = `<i class="fa-solid fa-gem"></i> ${window.OS_404_STORE.getShards()} FRAGMENTS`;
        }
        // 渲染商品列表
        const body = overlay.querySelector('#store-panel-body') || overlay;
        if (window.OS_404_STORE && window.OS_404_STORE.renderStorePanel) {
            // renderStorePanel 在 store-header 下方寫入內容
            // 先找到或建立內容容器
            let contentArea = overlay.querySelector('.store-content-area');
            if (!contentArea) {
                contentArea = document.createElement('div');
                contentArea.className = 'store-content-area';
                contentArea.style.cssText = 'display:contents;';
                overlay.appendChild(contentArea);
            }
            window.OS_404_STORE.renderStorePanel(contentArea);
            // 同步碎片顯示（renderStorePanel 可能更新）
            if (shardsDisplay) {
                shardsDisplay.innerHTML = `<i class="fa-solid fa-gem"></i> ${window.OS_404_STORE.getShards()} FRAGMENTS`;
            }
        }
    }

    // refreshAchievement：原 VoidTerminal.refreshAchievementPanel 的函式體（render + 按鈕圓點）
    // 收藏冊制：紅點按全域 pending 算（分類靠冊內 tab，不再按皮膚分）
    function refreshAchievement() {
        const overlay = document.getElementById('achievement-panel-overlay');
        if (overlay && overlay.style.display !== 'none') renderAchievementList();
        const dockAch = document.getElementById('lb-dock-ach');
        if (dockAch && window.OS_ACHIEVEMENT) {
            const hasPending = window.OS_ACHIEVEMENT.getPending().length > 0;
            if (dockAch) dockAch.classList.toggle('has-pending', hasPending);
        }
        window.LobbyWrist?.refreshAchievements?.();
    }

    VoidPanels.achievements = { rows: achievementRows, badge: achievementBadge, foot: achievementFoot, catOf };
    VoidPanels.openAchievement       = openAchievementPanel;
    VoidPanels.closeAchievement      = closeAchievementPanel;
    VoidPanels.renderAchievementList = renderAchievementList;
    VoidPanels.refreshAchievement    = refreshAchievement;
    // 成就歸屬（兌換分流用）：'cheshire'=異常→404黑市換碎片；'yingying'=其餘(含中性/舊資料)→白兔交易所換PT
    VoidPanels.emotionOwner = (emotion) => (EMOTION_TO_CHAR[emotion] === 'cheshire' ? 'cheshire' : 'yingying');
    VoidPanels.openStore             = openStorePanel;
    VoidPanels.closeStore            = closeStorePanel;

    console.log('✅ VoidPanels（成就 + 商店面板）模組就緒');
})(window.VoidPanels = window.VoidPanels || {});
