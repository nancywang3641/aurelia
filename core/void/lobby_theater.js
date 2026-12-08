// ----------------------------------------------------------------
// [檔案] lobby_theater.js — 大廳 NPC 環境小劇場（2026-07-16 自 lobby_stage.js 拆出）
// 職責：配對事件（純視覺零 API）→ 頭頂泡泡/右上「小劇場」窗口（正在對話/回顧）
//       → 查看=偷窺 Loading 遮罩（視覺分身演出，不動地圖 NPC）→ VoidTerminal.playDuoScene 生成接 VN。
// 依賴：window.LobbyStage._b 橋（S 狀態/placeActor/場景表/窗口互斥登記）；載入順序必須在 lobby_stage.js 之後。
// 呈現分流接口 _presentTheater(mode)：現只 'overlay'；未來 'world'（NPC 尋路集合）/'auto' 從這裡分流、失敗退 overlay。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const LS = window.LobbyStage;
    if (!LS || !LS._b) { console.warn('[LobbyTheater] LobbyStage 橋不存在，小劇場停用'); return; }
    const _b = LS._b;
    const S = _b.S;

    // ── 🎬 小劇場窗口（右上按鈕/頭頂泡泡進入；「正在對話」=當前配對、「回顧」=記事，含編輯/刪除/重壓縮/清空）──
    function _thl() { const vt = window.VoidTerminal || (window.parent || window).VoidTerminal; return vt && vt.theaterLog; }
    function _thlTime(ts) {
        if (!ts) return '';
        const s = Math.floor((Date.now() - ts) / 1000);
        if (s < 60) return '剛剛';
        const m = Math.floor(s / 60); if (m < 60) return m + ' 分前';
        const h = Math.floor(m / 60); if (h < 24) return h + ' 時前';
        return Math.floor(h / 24) + ' 天前';
    }
    function _closeTheaterWin() { S.twEl?.remove(); S.twEl = null; }
    // 票券上的絕對時間（回顧卡：2026/08/13 02:24）
    function _thlDate(ts) {
        if (!ts) return '';
        const d = new Date(ts), p = (n) => String(n).padStart(2, '0');
        return d.getFullYear() + '/' + p(d.getMonth() + 1) + '/' + p(d.getDate()) + '  ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }
    function _npcByKey(key) { return key ? (S.npcs || []).find(n => n && n.key === key) || null : null; }
    // 角色視覺分身（不掛地圖、不碰真 NPC）：走路圖取中幀、單張立姿整張。facing: 'front'|'left'|'right'
    function _actorCloneEl(n, h, facing) {
        if (n && n.sheet && n.el) {
            const ratio = (n.frameW && n.frameH) ? n.frameW / n.frameH : 0.8;
            const w = Math.round(h * ratio);
            const d = document.createElement('div');
            d.className = 'ltov-clone';
            d.style.width = w + 'px'; d.style.height = h + 'px';
            d.style.backgroundImage = n.el.style.backgroundImage;
            d.style.backgroundSize = (w * 3) + 'px ' + (h * 4) + 'px';
            const dir = facing === 'left' ? 1 : (facing === 'right' ? 2 : 0);   // 3×4 列序：0下 1左 2右 3上
            d.style.backgroundPosition = (-1 * w) + 'px ' + (-dir * h) + 'px';   // 中幀=立定
            return d;
        }
        const img = document.createElement('img');
        img.className = 'ltov-clone';
        img.style.height = h + 'px';
        img.src = (n && n.el && n.el.src) || (n && typeof n.defaultSrc === 'string' ? n.defaultSrc : '');
        if (facing === 'right') img.classList.add('flip');   // 單張立姿原圖朝左，朝右=鏡像（同 placeActor flip）
        return img;
    }
    // 圓形小頭像：圓框裁分身上半身（頭在框頂）；n 缺席（回顧的 NPC 不在場）→ 面具替身
    function _actorCircleEl(n) {
        const box = document.createElement('div');
        box.className = 'ltw2-ava';
        if (n && (n.el || n.defaultSrc)) {
            const inner = _actorCloneEl(n, 56, 'front');
            inner.classList.add('ltw2-ava-img');
            box.appendChild(inner);
        } else {
            box.innerHTML = '<i class="fa-solid fa-masks-theater"></i>';
        }
        return box;
    }
    // 票券卡：opt = { avatars:[nA,nB]|null, title, loc, time, quote, rec, merged, playTitle, onPlay, onOpen }
    function _ticketEl(opt) {
        const tk = document.createElement('div');
        tk.className = 'ltw2-ticket' + (opt.merged ? ' merged' : '');
        const main = document.createElement('button');
        main.className = 'ltw2-tk-main';
        const head = document.createElement('div'); head.className = 'ltw2-tk-head';
        const avaRow = document.createElement('div'); avaRow.className = 'ltw2-tk-avas';
        if (opt.merged) {
            const one = document.createElement('div'); one.className = 'ltw2-ava';
            one.innerHTML = '<i class="fa-solid fa-layer-group"></i>';
            avaRow.appendChild(one);
        } else {
            (opt.avatars || [null, null]).forEach(n => avaRow.appendChild(_actorCircleEl(n)));
        }
        const tt = document.createElement('div'); tt.className = 'ltw2-tk-name';
        tt.textContent = opt.title || '小劇場';   // textContent 防注入
        head.append(avaRow, tt);
        const meta = document.createElement('div'); meta.className = 'ltw2-tk-meta';
        if (opt.loc) {
            const lo = document.createElement('div'); lo.className = 'ltw2-tk-line';
            lo.innerHTML = '<i class="fa-solid fa-location-dot"></i> ';
            lo.append(document.createTextNode(opt.loc));
            meta.appendChild(lo);
        }
        if (opt.time) {
            const ti = document.createElement('div'); ti.className = 'ltw2-tk-line';
            ti.innerHTML = '<i class="fa-regular fa-clock"></i> ';
            ti.append(document.createTextNode(opt.time));
            meta.appendChild(ti);
        }
        main.append(head, meta);
        if (opt.quote) {
            const q = document.createElement('div'); q.className = 'ltw2-tk-quote';
            q.textContent = '「' + opt.quote + '」';
            main.appendChild(q);
        }
        if (opt.onOpen) main.addEventListener('click', opt.onOpen);
        tk.appendChild(main);
        if (opt.rec) {
            const rec = document.createElement('span'); rec.className = 'ltw2-tk-rec';
            rec.innerHTML = '<i class="fa-solid fa-circle"></i> REC';
            tk.appendChild(rec);
        }
        const play = document.createElement('button');
        play.className = 'ltw2-tk-play';
        play.title = opt.playTitle || '打開';
        play.addEventListener('click', (e) => { e.stopPropagation(); (opt.onPlay || opt.onOpen || (() => {}))(); });
        tk.appendChild(play);
        return tk;
    }
    function _twRender() {
        const box = S.twEl; if (!box) return;
        box.querySelectorAll('.ltw2-tab').forEach(b => { const on = b.dataset.tab === S.twTab; b.classList.toggle('on', on); b.classList.toggle('is-on', on); });
        const tabs = box.querySelector('.ltw2-tabs');
        try { const PX = window.PxBase || (window.parent || window).PxBase; if (PX && PX.tabsPlace) PX.tabsPlace(tabs, !!(tabs && tabs._slide)); } catch (e) {}
        if (tabs) tabs._slide = false;
        const fm = box.querySelector('.pxb-foot > span:not(.plus):not(.on):not(.end)');
        if (fm) fm.textContent = S.twTab === 'live' ? 'NOW PLAYING' : 'ARCHIVE';
        const body = box.querySelector('.ltw-body');
        body.innerHTML = '';
        if (S.twTab === 'live') _renderTwLive(body); else _renderTwReview(body);
    }
    function _renderTwLive(body) {
        const t = S.theater;
        if (!t || t.playing) {
            const d = document.createElement('div'); d.className = 'ltw2-empty';
            d.textContent = t ? '正在偷窺中……' : '現在沒有人湊在一起聊天';
            const hint = document.createElement('div'); hint.className = 'ltw-hint';
            hint.textContent = '兩位角色偶爾會湊在一起閒聊，出現時這裡會亮起。';
            body.append(d, hint);
            return;
        }
        body.appendChild(_ticketEl({
            avatars: [t.a, t.b],
            title: t.a.name + ' & ' + t.b.name,
            loc: (_b.SCENE_HEADER[S.scene] || {}).badge || '',
            quote: '似乎正在談論某件事……',
            rec: true,
            playTitle: '查看',
            onPlay: () => { _closeTheaterWin(); _presentTheater(); },
        }));
        const note = document.createElement('div'); note.className = 'ltw-note'; note.textContent = '查看後將移至回顧';
        body.appendChild(note);
    }
    function _renderTwReview(body) {
        let logs = [];
        try { const db = _thl(); logs = (db && db.getAll) ? db.getAll() : []; } catch (e) {}
        const sub = document.createElement('div'); sub.className = 'ltw-sub';
        sub.textContent = '回顧 · ' + logs.length + ' 條';
        const list = document.createElement('div'); list.className = 'ltw2-list';
        if (!logs.length) list.innerHTML = '<div class="ltw2-empty">── 還沒有看過的小劇場 ──</div>';
        logs.forEach(log => {
            list.appendChild(_ticketEl({
                avatars: log.merged ? null : [_npcByKey((log.npcKeys || [])[0]), _npcByKey((log.npcKeys || [])[1])],
                title: log.merged ? '往期綜述' : (log.pair || '小劇場'),
                loc: log.loc || '',
                time: _thlDate(log.ts),
                quote: log.brief || '',
                merged: !!log.merged,
                playTitle: '打開',
                onOpen: () => _renderTwEntry(log),
            }));
        });
        const acts = document.createElement('div'); acts.className = 'ltw2-acts';
        acts.innerHTML =
            '<button class="ltw2-act" data-act="recompress"><i class="fa-solid fa-compress"></i> 重壓縮</button>' +
            '<span class="ltw2-act-dot">·</span>' +
            '<button class="ltw2-act danger" data-act="clear"><i class="fa-solid fa-trash"></i> 清空全部</button>';
        acts.querySelector('[data-act="clear"]').addEventListener('click', async () => {
            if (!await AUI.confirm('清空全部小劇場記事？不可復原。')) return;
            try { _thl()?.clear?.(); } catch (e) {}
            _twRender();
        });
        acts.querySelector('[data-act="recompress"]').addEventListener('click', async (ev) => {
            const btn = ev.currentTarget;
            const vt = window.VoidTerminal || (window.parent || window).VoidTerminal;
            if (!vt || !vt.recompressTheaterLog) return;
            const old = btn.innerHTML; btn.disabled = true;
            btn.innerHTML = (window.AureliaSeek ? window.AureliaSeek.html('tiny', { px: 16 }) : '') + ' 整理中…';   // 等待中＝全站共用的準星（core/aurelia_seek.js）
            let res = { ok: false, msg: '整理失敗' };
            try { res = await vt.recompressTheaterLog(); } catch (e) {}
            btn.disabled = false; btn.innerHTML = old;
            _twRender();
            try { const T = AUI.toastr; T?.[res.ok ? 'success' : 'info']?.(res.msg); } catch (e) {}
        });
        const hint = document.createElement('div'); hint.className = 'ltw-hint';
        hint.textContent = '摘要會保留為歷史對話，之後的小劇場會記得。記事變多時「重壓縮」會把往期併成一段綜述。';
        body.append(sub, list, acts, hint);
    }
    // 回顧單條操作頁（兩層換頁：列表→這裡；可改字/刪除）
    function _renderTwEntry(log) {
        const box = S.twEl; if (!box) return;
        const body = box.querySelector('.ltw-body'); body.innerHTML = '';
        const head = document.createElement('div'); head.className = 'ltw-entry-head';
        const back = document.createElement('button'); back.className = 'ltw-back';
        back.innerHTML = '<i class="fa-solid fa-chevron-left"></i>';
        back.addEventListener('click', _twRender);
        const tt = document.createElement('span'); tt.className = 'ltw-entry-title';
        tt.textContent = log.merged ? '往期綜述' : (log.pair || '小劇場');
        const time = document.createElement('span'); time.className = 'ltl-time'; time.textContent = _thlTime(log.ts);
        head.append(back, tt, time);
        const label = document.createElement('div'); label.className = 'ltw-sub';
        label.innerHTML = '<i class="fa-solid fa-clock-rotate-left"></i> 摘要';
        const ta = document.createElement('textarea'); ta.className = 'ltl-text'; ta.rows = 6; ta.value = log.brief || '';
        ta.addEventListener('change', () => {   // blur 自動存
            try { _thl()?.save?.({ id: log.id, pair: log.pair, npcKeys: log.npcKeys, brief: ta.value.trim(), merged: log.merged, ts: log.ts }); log.brief = ta.value.trim(); } catch (e) {}
        });
        const hint = document.createElement('div'); hint.className = 'ltw-hint';
        hint.textContent = '可直接改字，離開輸入框自動保存。';
        const del = document.createElement('button'); del.className = 'lep-btn lep-danger';
        del.innerHTML = '<i class="fa-solid fa-trash"></i> 刪除這條';
        del.addEventListener('click', () => { try { _thl()?.remove?.(log.id); } catch (e) {} _twRender(); });
        body.append(head, label, ta, hint, del);
    }
    function _openTheaterWin(tab) {
        _b.closeWins();   // 互斥：關掉裝扮室/對話紀錄/設置等其他小窗（含自己的舊窗）
        const box = document.createElement('div');
        // 外框＝共用的視差底（css/aurelia_pxbase.css 的 .pxb-win.pxb-lobby）：標題左邊一根軸、分頁軸＋節點、窗底狀態列、很淡的網格
        //   （12-09 以前是 core/void/frames.js 畫的花框＋置中的「小 劇 場」）；票券和播放鈕照舊是圖
        const PX = window.PxBase || (window.parent || window).PxBase;
        box.className = 'lstage-theater-win2 pxb-win pxb-lobby';
        box.innerHTML =
            '<div class="ltw2-in">' +
              '<button class="ltw2-close pxb-btn is-ic" title="關閉"><i class="fa-solid fa-xmark"></i></button>' +
              '<div class="ltw2-head">' + (PX ? PX.title('小劇場', 'Memory Theater') : '<div class="ltw2-title">小劇場</div>') + '</div>' +
              '<div class="ltw2-tabs pxb-tabs" role="tablist"><i class="pxb-tink" aria-hidden="true"></i>' +
                '<button class="ltw2-tab pxb-tab" type="button" role="tab" data-tab="live">正在對話</button>' +
                '<button class="ltw2-tab pxb-tab" type="button" role="tab" data-tab="review">回顧</button>' +
              '</div>' +
              '<div class="ltw-body ltw2-body"></div>' +
              (PX ? PX.foot({ name: 'THEATER LOG', mid: 'NOW PLAYING', end: 'LUNA-VII' }) : '') +
            '</div>';
        S.root.appendChild(box);
        try { if (PX) PX.mountNet(box); } catch (e) {}
        S.twEl = box;
        S.twTab = (tab === 'review') ? 'review' : 'live';
        // 按 ✕（Esc 也是按它）：倒著播完才拆；別的窗把它擠掉（_closeTheaterWin）就直接拆
        box.querySelector('.ltw2-close').addEventListener('click', () => {
            if (S.twEl !== box) return;
            S.twEl = null;
            if (PX && PX.winFx) PX.winFx(box, 'out').then(() => box.remove()); else box.remove();
        });
        box.querySelectorAll('.ltw2-tab').forEach(b => b.addEventListener('click', () => { if (S.twTab === b.dataset.tab) return; S.twTab = b.dataset.tab; const tb = box.querySelector('.ltw2-tabs'); if (tb) tb._slide = true; _twRender(); }));
        _twRender();
        try { if (PX && PX.winFx) PX.winFx(box, 'in'); } catch (e) {}
    }

    // ── 🎭 配對事件（Phase A：純視覺零 API）──
    const THEATER_FREQ = { low: 0.08, mid: 0.18, high: 0.35 };
    function _theaterOn()   { try { return localStorage.getItem('lobby_theater_on') !== '0'; } catch (e) { return true; } }
    function _theaterFreq() { try { return THEATER_FREQ[localStorage.getItem('lobby_theater_freq')] || THEATER_FREQ.mid; } catch (e) { return THEATER_FREQ.mid; } }
    function _theaterEligible() { return S.npcs.filter(n => n && n !== S.player && n.name && !n.follow && !n.scriptOnly); }   // 跟隨玩家中的客人不抓來配對（免打斷跟隨、也免 follow 態被凍結卡住）；書咖常客照腳本跑、沒人設，不配對
    // 配對只凍結原地、不強迫轉向（面對面交給偷窺 overlay 的分身動畫演；地圖上的人保持原姿勢）
    function _theaterHold(a, b) {
        a._theaterFrozen = b._theaterFrozen = true;
    }
    function _startTheater() {
        const CFG = _b.CFG;
        if (!CFG || !CFG.points) return;
        const pool = _theaterEligible();
        if (pool.length < 2) return;
        // 配對去重：記最近幾對，從「當前所有可能配對」排掉最近用過的再抽 → 強制輪完其他組合(AC/BC/AD…)才回頭同一對。
        //   maxRecent 留至少一個新選擇(=possiblePairs-1，上限4)；純視覺、無 API。
        const _sig = (x, y) => [x.key || x.name, y.key || y.name].sort().join('|');
        const possible = pool.length * (pool.length - 1) / 2;
        const recent = S._recentPairs || (S._recentPairs = []);
        const maxRecent = Math.max(1, Math.min(possible - 1, 4));
        const cands = [];
        for (let x = 0; x < pool.length; x++) for (let y = x + 1; y < pool.length; y++) {
            const s = _sig(pool[x], pool[y]);
            if (!recent.includes(s)) cands.push([pool[x], pool[y], s]);
        }
        let a, b, sig;
        if (cands.length) { const c = cands[Math.floor(Math.random() * cands.length)]; a = c[0]; b = c[1]; sig = c[2]; }
        else {   // 全被排掉(人太少/組合用盡)→退隨機
            const i = Math.floor(Math.random() * pool.length);
            let j = Math.floor(Math.random() * (pool.length - 1)); if (j >= i) j++;
            a = pool[i]; b = pool[j]; sig = _sig(a, b);
        }
        recent.push(sig); while (recent.length > maxRecent) recent.shift();
        _pairUp(a, b, null);
    }
    // 🎁 指定兩個人湊一場（玩家點餐送人，送到時有機率觸發；lobby_cafe_regulars.js）：extra＝這一場的由來，查看時交給 playDuoScene
    //   配對本身不叫模型，玩家點泡泡「查看」才生成；已經有一場在等、或正在播就不湊
    function _startTheaterWith(a, b, extra) {
        if (!S.active || !S.world || !a || !b || a === b) return false;
        if (S.theater || S.talkTarget || S.transitioning || S._theaterPresenting) return false;
        if (S.npcs.indexOf(a) < 0 || S.npcs.indexOf(b) < 0) return false;
        _pairUp(a, b, extra || null);
        return true;
    }
    function _pairUp(a, b, extra) {
        // 🎬 呈現與內容分離：配對＝純資料事件＋兩人中間一顆「聊天中」泡泡，不動任何 NPC 座標與朝向。
        //   過場/播放交給 _presentTheater 的 overlay 分身演出；未來 world 模式（尋路集合）也從那裡分流。
        a.dest = null; b.dest = null;
        _theaterHold(a, b);
        [a, b].forEach(n => { n.walking = false; if (n.sheet) { n.frame = 1; n.animT = 0; } _b.placeActor(n); });
        // 單顆共用泡泡：掛在兩人頭頂中間（不再左一顆右一顆）；打字三點動畫，點了開小劇場窗
        const icon = document.createElement('button');
        icon.className = 'lstage-theater-pair lstage-float';
        icon.title = '小劇場';
        icon.innerHTML = '<span class="ltp-dots"><i></i><i></i><i></i></span>';
        const anc0 = _pairAnchor(a, b);   // 近=兩人中間,遠=發起人頭頂(同 _theaterFollow)
        icon.style.left = anc0.x + 'px';   // CSS translateX(-50%) 置中
        icon.style.top  = anc0.y + 'px';
        // 點泡泡＝在他頭上開那張「對話／偷聽」卡（同走近管理員那張，lobby_stage.js 的 _showTalkPick）；小劇場清單窗照舊在右上角那顆
        icon.addEventListener('click', (e) => { e.stopPropagation(); if (_b.startTalk) _b.startTalk(a); else _openTheaterWin('live'); });
        S.world.appendChild(icon);
        S.theater = { a, b, icon, playing: false, extra, at: Date.now() };
        _updateTheaterBadge();
        if (S.twEl) _twRender();   // 列表窗開著→「正在對話」即時亮起
    }
    // 🎬 呈現分流接口：mode 現只有 'overlay'（偷窺 Loading＋分身演出）；未來 'world'（NPC 真尋路集合）/'auto' 從這裡分流，world 失敗退 overlay。
    async function _presentTheater(mode) {
        const t = S.theater; if (!t || t.playing) return;
        t.playing = true;
        const a = t.a, b = t.b, extra = t.extra;
        _endTheater();   // 配對事件收場（清泡泡+解凍），地圖 NPC 照常過日子；演出全在 overlay 分身上
        const ov = _theaterOverlayShow(a, b);
        S._theaterPresenting = true;
        let ok = false;
        try { ok = !!(await (window.VoidTerminal && window.VoidTerminal.playDuoScene && window.VoidTerminal.playDuoScene(a, b, extra || undefined))); } catch (e) {}
        S._theaterPresenting = false;
        _theaterOverlayHide(ov);
        if (!ok) { try { AUI.toastr?.warning?.('偷聽失敗了，他們先散場，稍後再試'); } catch (e) {} }
    }
    // 偷窺 Loading 遮罩：全屏半透明黑；中央小舞台＝當前場景底圖裁一塊＋兩位視覺分身左右滑入面對面、頭頂表情圖示輕跳；底部白點循環。
    function _theaterOverlayShow(a, b) {
        const ov = document.createElement('div');
        ov.className = 'ltov';
        const stage = document.createElement('div'); stage.className = 'ltov-stage';
        const mapImg = S.root && S.root.querySelector('.lstage-map');
        let bgPos = null;
        if (mapImg && mapImg.src) {
            const bg = document.createElement('img'); bg.className = 'ltov-bg'; bg.src = mapImg.src;
            stage.appendChild(bg);
            bgPos = { img: bg, midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
        }
        const EMOTES = ['fa-heart', 'fa-droplet', 'fa-music', 'fa-bolt', 'fa-ellipsis', 'fa-fire'];
        const pick = () => EMOTES.splice(Math.floor(Math.random() * EMOTES.length), 1)[0];
        const mkSlot = (n, side) => {
            const slot = document.createElement('div'); slot.className = 'ltov-slot ltov-' + side;
            const bub = document.createElement('div'); bub.className = 'ltov-bub';
            bub.innerHTML = '<i class="fa-solid ' + pick() + '"></i>';
            slot.appendChild(bub);
            slot.appendChild(_actorCloneEl(n, 150, side === 'l' ? 'right' : 'left'));   // 左邊那位面朝右、右邊面朝左
            return slot;
        };
        stage.append(mkSlot(a, 'l'), mkSlot(b, 'r'));
        const load = document.createElement('div'); load.className = 'ltov-load';
        load.innerHTML = '<span class="ltov-dots"><i></i><i></i><i></i></span><span class="ltov-txt">正在偷窺中…請稍等</span>';
        ov.append(stage, load);
        document.body.appendChild(ov);
        // 底圖對準兩人位置：放大裁切、配對中點對到舞台中心偏下（貼齊邊界防露黑邊）
        if (bgPos) {
            const r = stage.getBoundingClientRect();
            const scale = (r.width / _b.MAP_W) * 2.4;
            const iw = _b.MAP_W * scale, ih = _b.MAP_H * scale;
            let left = r.width / 2 - bgPos.midX * scale, top = r.height * 0.72 - bgPos.midY * scale;
            left = Math.min(0, Math.max(r.width - iw, left));
            top  = Math.min(0, Math.max(r.height - ih, top));
            bgPos.img.style.width = iw + 'px';
            bgPos.img.style.left = left + 'px';
            bgPos.img.style.top = top + 'px';
        }
        return ov;
    }
    function _theaterOverlayHide(ov) {
        if (!ov) return;
        ov.classList.add('out');
        setTimeout(() => ov.remove(), 400);
    }
    function _updateTheaterBadge() {
        const bd = S.root && S.root.querySelector('.ltb-badge');
        if (!bd) return;
        const on = !!(S.theater && !S.theater.playing);
        bd.classList.toggle('on', on);
        bd.textContent = on ? '1' : '';
    }
    // 🎭 泡泡跟著當事人頭頂走（每幀由 lobby_stage 的主迴圈呼叫）
    //   🚨 建立當下只設一次座標是不夠的：瀅瀅這種會走動的 NPC 一旦離開（凍結被解、
    //      或配對早就結束只剩 DOM 沒清），泡泡就孤零零釘在空地上。
    // 泡泡錨點:兩人靠得近=頭頂中間;離得遠(書咖值班的釘在櫃檯、對象坐老遠)
    // 中點會落在水槽這種無人區看起來像亂飄 → 遠距時直接掛在 a(發起人)頭頂
    // 11-20：為了不擋聊天黃泡泡，小劇場泡泡以前都是歪的——掛在兩人中間時泡泡底下沒有人、看起來是歪的
    //   → 一律掛在發起人（送餐那種＝收到的人）頭頂正中；他的黃色聊天鈕在小劇場進行時收起來（lobby_stage.js 的 _npcNearCheck），兩個不疊
    function _pairAnchor(a, b) {
        return { x: Math.round(a.x), y: Math.round(a.y - a.h - 40) };
    }
    function _theaterFollow() {
        const t = S.theater;
        if (!t || !t.icon) { _sweepOrphanBubbles(); return; }
        // 當事人已經不在這個場景（換場景/重生）→ 收場，別留孤兒
        if (!S.npcs || S.npcs.indexOf(t.a) < 0 || S.npcs.indexOf(t.b) < 0) { _endTheater(); return; }
        const anc = _pairAnchor(t.a, t.b);
        const x = anc.x, y = anc.y;
        if (t._px === x && t._py === y) return;   // 沒動就不碰 DOM
        t._px = x; t._py = y;
        // 跟著兩個人走：寫 translate 屬性不寫 left/top（不弄髒版面；CSS 的 translateX(-50%) 置中照樣疊上去）
        if (!t._trBase) { t.icon.style.left = '0px'; t.icon.style.top = '0px'; t._trBase = true; }
        t.icon.style.translate = x + 'px ' + y + 'px';
    }
    // 沒有主人的泡泡一律清掉：狀態與 DOM 不同步時（重複 mount、狀態被重建）的兜底
    function _sweepOrphanBubbles() {
        const w = S.world; if (!w) return;
        const now = performance.now();
        // 每秒一次就夠，別每幀查 DOM；🚨 第一次一定要掃（用 null 判斷不是 ||0：
        // 進場頭一秒 performance.now() 本來就小於 1000，會被自己的節流擋掉）
        if (S._bubSweepT != null && now - S._bubSweepT < 1000) return;
        S._bubSweepT = now;
        const own = S.theater && S.theater.icon;
        w.querySelectorAll('.lstage-theater-pair').forEach(el => { if (el !== own) el.remove(); });
    }
    function _endTheater() {
        const t = S.theater; if (!t) { S._theaterCd = Date.now(); return; }
        if (t.icon) t.icon.remove();
        if (t.a) t.a._theaterFrozen = false;
        if (t.b) t.b._theaterFrozen = false;
        S.theater = null;
        S._theaterCd = Date.now();
        _updateTheaterBadge();
        if (S.twEl) _twRender();
    }
    // ⏳ 玩家沒點泡泡偷聽：聊一陣子就散場（解凍、收泡泡），不然兩個人一直凍在那裡，路過的、要找他們的人都卡在旁邊
    //   （11-20：以前不點就一直卡著不消失，很多人排在旁邊）。送餐觸發的那種是玩家點的，多等一下
    const THEATER_TTL = 60000, THEATER_TTL_GIFT = 120000;
    function _theaterTick() {
        if (!S.active || !_theaterOn()) return;
        const t = S.theater;
        if (t && !t.playing && !S._theaterPresenting && Date.now() - (t.at || 0) > (t.extra ? THEATER_TTL_GIFT : THEATER_TTL)) { _endTheater(); return; }
        if (S.theater || S.talkTarget || S.transitioning || S._theaterPresenting) return;
        if (Date.now() - (S._theaterCd || 0) < 90000) return;   // cooldown 90 秒
        if (_theaterEligible().length < 2) return;
        if (Math.random() < _theaterFreq()) _startTheater();
    }

    _b.regWin(_closeTheaterWin);   // 加入窗口互斥圈：別人開窗會順手關掉小劇場窗，反之亦然
    window.LobbyTheater = {
        tick: _theaterTick,          // lobby_stage 的 15s 輪詢呼叫
        follow: _theaterFollow,      // 每幀：泡泡跟人＋孤兒清理（lobby_stage 主迴圈呼叫）
        end: _endTheater,            // 收掉進行中配對（unmount/跟當事人開聊時核心呼叫）
        openWin: _openTheaterWin,    // 右上按鈕/頭頂泡泡入口
        closeWin: _closeTheaterWin,
        updateBadge: _updateTheaterBadge,
        present: _presentTheater,    // 呈現分流入口（未來 world 模式從這擴充）
        startWith: _startTheaterWith,   // 指定兩人湊一場（書咖點餐送人）
        eligible: _theaterEligible,     // 誰能被湊進小劇場
    };
})();
