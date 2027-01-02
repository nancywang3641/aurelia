// ----------------------------------------------------------------
// [檔案] os_phone/os/os_sn_board_ui.js — 🧑‍💼 SN 星聯創作樓層的畫面（掛回 OS_SN_BOARD）
// 職責：四層樓（32F 研討室、29F 夜間部能點）＋右邊（窄的時候在下面）的工作手記：
//   點子／素材／在做的／收進世界四個分頁、值班頁，第二層的點子頁、稿頁、收進世界那份，丟素材和收進世界的單子。
// 資料與規則全在 os_sn_board.js；這支只畫和接按鈕。🚨 要排在 os_sn_board.js 後面載入。
// 外框 .snb-win：大廳地點的「應用」窗格用 _mountFloating 認這個 class 搬進去。
// 樓層底圖是四張 SVG，各自當 <img> 載（內聯會撞漸層 id）；放在 core/assets/sn_rey/。
// 🚨 規矩：不准原地展開。長清單、要動手的東西一律換一頁（點子、稿、收進世界那份），頁首有返回鈕；整個窗不捲，只有手記內文那格捲。
// 🚨 31F、30F 和燈塔只是畫面：不派單、不叫模型、不存檔。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const S = win.OS_SN_BOARD || window.OS_SN_BOARD;
    if (!S) { console.warn('[SNBoardUI] 本體沒載入'); return; }
    const ASSET = (win.AURELIA_EXT_BASE || window.AURELIA_EXT_BASE || './scripts/extensions/third-party/my-tavern-extension') + '/core/assets/sn_rey/';
    const LS_MODE = 'aurelia_sn_board_mode';   // player｜author，每台機器自己記，預設玩家
    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const A = () => win.AUI || window.AUI;
    function _ls() { return win.localStorage || window.localStorage; }
    function _mode() { try { return _ls().getItem(LS_MODE) === 'author' ? 'author' : 'player'; } catch (e) { return 'player'; } }
    function _setMode(m) { try { _ls().setItem(LS_MODE, m); } catch (e) {} }
    function _ago(t) {
        const m = Math.round((Date.now() - (t || 0)) / 60000);
        if (m < 1) return '剛剛';
        if (m < 60) return m + ' 分鐘前';
        if (m < 1440) return Math.round(m / 60) + ' 小時前';
        return Math.round(m / 1440) + ' 天前';
    }
    function _when(t) { const d = new Date(t), p = n => String(n).padStart(2, '0'); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
    const _two = n => String(n).padStart(2, '0');

    try {
        const a = A();
        if (a && a.registerHelp) a.registerHelp({
            sn_board: { title: 'SN 32 樓研討室', body:
                '值班的人照時間來上班，一次只做一件事：先剪素材，攢到 10 張再湊成點子。\n' +
                '點子頁最上面「這個月的主題」可以挑一到兩個世界（世界門書架上的書，或開一個新世界）：值班的人只替這幾個世界剪素材、湊點子；沒挑就是不限。隨時能換。\n' +
                '孵化交給值班的人：他們自己挑點子、決定做成角色卡、新地方還是新書，輪流討論幾段（妳可以在點子頁插一句話），寫好再由另一位挑毛病。挑過毛病就直接交給世界門，不用等妳看。\n' +
                '妳自己按「孵化」也不用選去處：那個點子排到最前面，下一班的人決定它住哪本書的哪個地方，書裡沒有適合的地方才寫成新的一區。\n' +
                '「角色單」是另外下的：寫要什麼樣的角色、挑他住哪個世界，值班的人照單做成角色卡。\n' +
                '交出去的都在「收進世界」那頁，標「新」的是妳還沒翻過的；點進去可以看，不喜歡就按「收回來」，它會回到白板上，妳再回爐或放棄。\n' +
                '企劃書不是劇本：寫的是那個世界裡有誰、有哪幾個岔路、可能怎麼收（好的、壞的、出乎意料的都有），讓演故事的 AI 照妳的選擇走。\n' +
                '點開一份企劃書：上面是方向，下面封起來的是整份內容。「我要當玩家」不按偷看就看不到；「我要當作者」整份攤開。\n' +
                '「好，交給愛麗絲」會放進世界門「調出新世界」那頁；妳點了它，愛麗絲才照它展開成世界（會叫模型）。進到那個世界以後，每一輪都會把岔路和結局帶給演故事的 AI。\n' +
                '以前寫的稿照舊：「好，收進世界」寫進【奧瑞亞-白板】這本世界書。\n' +
                '「回爐」寫一句為什麼，他們會照著重寫；放棄的點子，他們之後不會再提類似的。\n' +
                '「丟素材」寫一句妳的感覺，可以再貼一個連結。貼 YouTube 的歌，會先讀歌詞（字幕）剪成素材卡：連結停在哪首（或一句話裡寫「第五首」）就剪那首，都沒有就整張歌單挑最有故事的一到三首，後面重播的不算。讀歌詞要宿舍的連線開著。\n' +
                '有的歌沒有字幕（例如英文歌單裡夾一首韓文歌），讀不到歌詞；設置「模型分配」的「白板看影片／讀歌詞」指到看得了影片的通道（例如 Gemini）的話，連結停在那首（或寫第幾首）再丟一次，會叫它只聽那首。一次丟只叫一次模型。\n' +
                '同時在做的最多 3 份，滿了就先不孵新的；兩週沒打開白板，白板會睡著、不排班，按「叫醒」再繼續。\n' +
                '31F 特效部、30F 小人部還在籌備，現在只是擺設；長桌上的積木燈塔點了會亮，樓下試片螢幕也跟著亮，只是好看。' },
            sn_board_staff: { title: '值班', body:
                '挑一位或兩位值班的人。小機用自己的門卡（會花錢）。宿舍住戶要開著宿舍連線，Claude 和 Codex 用會員額度，景明和 API 住戶走 API（會花錢）。\n' +
                '每個上班時間只叫一個人，兩位輪流。一班只叫一次；沒事做的那班不叫。\n' +
                '只排一位的話，沒人跟他討論、也沒人挑毛病，他寫好的直接交給世界門。\n' +
                '奧瑞亞關著的時候不上班；下次打開，錯過的只補一班。' },
        });
    } catch (e) {}

    // ── 畫面零件（樓牌、燈塔、試片螢幕上的小燈塔）：純畫面，沒有資料 ──
    const LOGO = '<svg viewBox="0 0 42 100" fill="#e6c593" aria-hidden="true"><path d="M20 0H21.5V38L20 39ZM20 46L21.5 45V100H20ZM22 13C51 47 7 45 6 61C-4 34 46 44 22 13M6 55C7 72 37 72 26 91C47 73 6 70 6 55"/></svg>';
    const BRICK = '<svg viewBox="0 0 104 114" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><path class="snb-light" d="M52 25L-95 -15V58Z" fill="#fff5bfaa"/><g fill="#233745"><path d="M7 113V101H29V91H77V101H94V113Z M30 46V37H37V15H66V37H73V46Z M43 8V2H59V8Z"/><path fill="#a34430" d="M31 20V13H41V7H61V13H71V20ZM36 46H68V59H36ZM33 72H71V84H33Z"/><path fill="#f6e9ca" d="M34 59H70V72H34ZM30 84H74V99H30Z"/><path fill="#54626a" d="M42 23H61V35H42Z"/><path class="snb-light" fill="#fff59d" d="M42 23H61V35H42Z"/><g stroke="#724638" stroke-width="1"><path d="M52 47V59M47 59V72M54 72V84M42 84V98M63 84V98"/></g><path d="M48 99V90H57V99Z"/><path d="M15 98H23V101H15ZM81 98H89V101H81Z"/></g></svg>';
    const LAMP = '<svg viewBox="0 0 100 70" aria-hidden="true"><path fill="#ffefaa88" d="M20 18L100 8V48Z"/><path fill="#fff4d2" d="M12 66L17 22H24L29 66Z"/><path fill="#a75c40" d="M16 31H25V39H15ZM14 48H27V55H13ZM12 14L20 7L29 14Z"/><path stroke="#091922" stroke-width="2" fill="#ffe489" d="M15 15H26V23H15Z"/></svg>';
    const TABS = [['idea', '點子'], ['mats', '素材'], ['doing', '在做的'], ['world', '收進世界']];

    function _towerHtml() {
        return '<section class="snb-fl snb-f32 is-on"><img class="snb-flbg" alt="" src="' + ASSET + 'SN-32.svg"><div class="snb-sign"><span>32F</span>研討室</div>' +
                '<button class="snb-floor-hit" data-snb="day" aria-label="32F 研討室" aria-pressed="true"></button>' +
                '<button class="snb-o snb-o-idea" data-snb="tab" data-t="idea">野生點子<span data-k="ideas"></span></button>' +
                '<button class="snb-o snb-o-mats" data-snb="tab" data-t="mats">素材 <span data-k="mats"></span></button>' +
                '<button class="snb-o snb-o-folder" data-snb="tab" data-t="world">收進世界<i data-k="new" hidden>新</i></button>' +
                '<button class="snb-brick" data-snb="lamp" title="點亮積木燈塔" aria-label="點亮積木燈塔" aria-pressed="false">' + BRICK + '</button>' +
                '<div class="snb-staffs"></div>' +
                '<button class="snb-o snb-o-talk" data-snb="open-idea" hidden>來插一句？</button>' +
                '<span class="snb-zz" hidden>z z</span></section>' +
            '<section class="snb-fl snb-f31" aria-hidden="true"><img class="snb-flbg" alt="" src="' + ASSET + 'SN-31.svg"><div class="snb-sign"><span>31F</span>特效部</div>' +
                '<div class="snb-monitor"><div class="snb-ray">' + LAMP + '</div><i class="snb-moon"></i><i class="snb-city"></i><span class="snb-lyric"></span></div></section>' +
            '<section class="snb-fl snb-f30" aria-hidden="true"><img class="snb-flbg" alt="" src="' + ASSET + 'SN-30.svg"><div class="snb-sign"><span>30F</span>小人部</div></section>' +
            '<section class="snb-fl snb-f29"><img class="snb-flbg" alt="" src="' + ASSET + 'SN-29.svg"><div class="snb-sign"><span>29F</span>夜間部</div>' +
                '<button class="snb-floor-hit" data-snb="night" aria-label="29F 夜間部" aria-pressed="false"><span>夜間企劃</span></button></section>';
    }

    // 暮色天際線：開窗、窗變大小時畫一次（不是動畫，不會一直跑）
    function _sky() {
        if (!_win) return;
        const cv = _win.querySelector('.snb-sky');
        if (!cv) return;
        const w = Math.max(1, Math.round(_win.clientWidth)), h = Math.max(1, Math.round(_win.clientHeight));
        if (cv.width === w && cv.height === h) return;
        cv.width = w; cv.height = h;
        const g = cv.getContext('2d');
        let s = 700;
        const rand = () => (s = s * 16807 % 2147483647) / 2147483647;
        for (let i = 0; i < 42; i++) { g.fillStyle = 'rgba(255,245,212,' + rand() + ')'; g.fillRect(w * rand(), h * 0.63 * rand(), 2, 2); }
        for (let l = 0; l < 3; l++) for (let x = -20; x < w;) {
            const bw = 32 + Math.floor(rand() * 77), y = Math.round(h * (0.32 + 0.17 * l + 0.29 * rand()));
            g.fillStyle = ['#5a647983', '#344357bd', '#142235ed'][l]; g.fillRect(x, y, bw, h - y); g.fillRect(x + 6, y - 8, bw * 0.6, 8);
            if (rand() < 0.4) { g.fillRect(x + 12, y - 49, 2, 43); g.fillStyle = '#ffbf99'; g.fillRect(x + 11, y - 50, 4, 3); }
            for (let j = x + 6; j < x + bw - 8; j += 11) for (let k = y + 7; k < h; k += 15) if (rand() < 0.34) { g.fillStyle = rand() > 0.53 ? '#ffe7ad80' : '#a7bac848'; g.fillRect(j, k, 5, 6); }
            x += bw + 3;
        }
    }

    let _win = null, _tab = null, _off = null, _view = null, _pickFor = -1, _ro = null, _lit = false;
    let _figKey = '', _lyric = null, _faceKey = '';
    const _looks = {};   // 值班的人在 32F 的小人圖：一次開窗只問一次

    function open() {
        close();
        const doc = win.document;
        const host = doc.querySelector('.lobby-left') || doc.body;
        host.classList.add('void-dock-open');
        const box = doc.createElement('div');
        box.className = 'snb-win snb-rey';
        box.innerHTML = '<canvas class="snb-sky" aria-hidden="true"></canvas>' +
            '<div class="snb-head"><span class="snb-logo">' + LOGO + '</span><b class="snb-brand">STELLAR NEXUS<span>星聯　創作樓層</span></b>' +
                '<button class="snb-x" title="關閉" aria-label="關閉"><i class="fa-solid fa-xmark"></i></button></div>' +
            '<div class="snb-main"><div class="snb-lay"><div class="snb-tower">' + _towerHtml() + '</div>' +
                '<aside class="snb-jr"><div class="snb-btop"><span class="snb-bava"><img alt="" src="' + ASSET + 'avatar.webp"></span>' +
                    '<div class="snb-bt"><strong></strong><small></small></div>' +
                    '<button class="snb-staffbtn" data-snb="tab" data-t="staff"><i class="fa-solid fa-id-badge"></i>值班<i class="snb-dot" hidden></i></button></div>' +
                '<div class="snb-body"></div>' +
                '<nav class="snb-ftabs">' + TABS.map(([k, n]) => '<button data-snb="tab" data-t="' + k + '">' + n + '</button>').join('') + '</nav></aside></div></div>';
        host.appendChild(box);
        _win = box;
        box.querySelector('.snb-x').addEventListener('click', close);
        box.addEventListener('click', _onClick);
        _off = S.onChange(() => { if (!_view) _render(); else _refreshTower(); });
        _tab = null; _view = null; _pickFor = -1; _lit = false; _figKey = ''; _lyric = null; _faceKey = '';
        try {
            _ro = new (win.ResizeObserver || window.ResizeObserver)(() => _sky());
            _ro.observe(box);
        } catch (e) { _sky(); }
        _render();
        // 🚨 「來過」只在打開時記一次：記的時候會 saveStaff → onChange → 重畫，放在 _render 裡會無限迴圈
        S.visit().catch(() => {});
    }
    function close() {
        S.nightUI.unmount();
        if (_off) { _off(); _off = null; }
        if (_ro) { try { _ro.disconnect(); } catch (e) {} _ro = null; }
        if (_win) _win.remove();
        _win = null;
        // 🚨 立繪模式時外框已經被搬進窗格，parentElement 不是 .lobby-left 了 → 一律回 .lobby-left 拿掉（同書咖、世界門、交易所）
        try { const host = win.document.querySelector('.lobby-left'); if (host) host.classList.remove('void-dock-open'); } catch (e) {}
    }
    function isOpen() { return !!(_win && _win.isConnected); }

    let _seq = 0;
    async function _render() {
        if (!_win) return;
        const my = ++_seq;   // 慢的那次畫完別蓋掉後來的
        const body = _win.querySelector('.snb-body');
        let html = '';
        try {
            const st = await S.getStaff(), b = await S.getBoard();
            if (my !== _seq || !_win) return;
            // 第一次打開：有新交出去的先看那頁，有在做的看在做的，不然看點子
            if (!_tab) _tab = b.world.some(w => w.auto && w.seen === false) ? 'world' : (b.drafts.length || b.ideas.some(i => i.state === 'hatching')) ? 'doing' : 'idea';
            _paintTower(st, b);
            _paintChrome(st);
            if (_view && _view.kind === 'draft') html = await _draftPage(_view.id);
            else if (_view && _view.kind === 'idea') html = await _ideaPage(_view.id);
            else if (_view && _view.kind === 'world') html = await _worldPage(_view.id);
            else if (_tab === 'staff') html = await _staffPage();
            else html = _tabPage(st, b);
        } catch (e) { html = '<div class="snb-quiet">讀不到白板：' + esc((e && e.message) || '') + '</div>'; }
        if (my !== _seq || !_win) return;
        if (html === null) { _view = null; return _render(); }   // 那一頁的東西不見了（被處理掉了）→ 回分頁
        // 換頁才捲回最上面；同一頁被背景重畫（有人在上班）就留在原地，不然使用者正在看的地方會一直跳走
        const pageKey = _tab + '|' + (_view ? _view.kind + ':' + (_view.id || '') : '');
        const keep = pageKey === _pageKey ? body.scrollTop : 0;
        _pageKey = pageKey;
        body.innerHTML = html;
        body.scrollTop = keep;
        _afterRender(body);
    }
    let _pageKey = '';
    let _after = null;
    function _afterRender(body) { const f = _after; _after = null; if (f) f(body); }
    async function _refreshTower() {
        if (!_win) return;
        try { const st = await S.getStaff(), b = await S.getBoard(); if (_win) { _paintTower(st, b); _paintChrome(st); } } catch (e) {}
    }

    // ── 樓層：32F 上的數字、值班的人、睡著；31F 螢幕上是最近交出去的那份的名字；燈塔亮不亮 ──
    function _bubble(st, p) {
        if (st.running && st.runningWho === p.id) return (S.JOBS[st.runningJob] || '上班') + '中…';
        const s = (st.says || {})[p.id];
        if (s && Date.now() - s.at < 12 * 3600000) return s.text;
        return '下班了';
    }
    function _paintTower(st, b) {
        const tw = _win && _win.querySelector('.snb-tower');
        if (!tw) return;
        const asleep = S.isAsleep(st, Date.now());
        const wild = b.ideas.filter(i => i.state === 'wild').length;
        const fresh = b.world.filter(w => w.auto && w.seen === false).length;
        const q = k => tw.querySelector('[data-k="' + k + '"]');
        q('ideas').textContent = _two(wild) + ' / ' + _two(S.CAPS.IDEAS);
        q('mats').textContent = b.materials.length;
        const nw = q('new'); nw.hidden = !fresh; nw.textContent = fresh > 1 ? '新 ' + fresh : '新';
        tw.classList.toggle('is-asleep', asleep);
        tw.querySelector('.snb-zz').hidden = !asleep;
        tw.classList.toggle('is-lit', _lit);
        // 有點子正在討論、還沒討論完 → 「來插一句？」直接開那個點子
        const talk = tw.querySelector('.snb-o-talk');
        const ti = asleep ? null : b.ideas.find(i => i.state === 'hatching' && i.dest && !i.talkDone);
        talk.hidden = !ti;
        if (ti) talk.dataset.id = ti.id;
        // 值班的人：名單或泡泡變了才重畫，不然小人圖會一直閃
        const key = st.slots.map(p => p ? p.id + '|' + p.name + '|' + _bubble(st, p) : '-').join('/');
        if (key !== _figKey) {
            _figKey = key;
            tw.querySelector('.snb-staffs').innerHTML = st.slots.map((p, i) => p ? '<div class="snb-who snb-at-' + i + '"><div class="snb-bub">' + esc(_bubble(st, p)) + '</div>' +
                '<span class="snb-fig" data-fig="' + i + '">' + (_looks[p.id] ? '<img alt="" src="' + esc(_looks[p.id]) + '">' : p.base === 'plug' ? _faceIcon(p) : '') + '</span><em>' + esc(p.name) + '</em></div>' : '').join('');
            st.slots.forEach((p, i) => {
                if (!p || _looks[p.id]) return;
                S.lookOf(p).then(u => {
                    if (!u) return;
                    _looks[p.id] = u;
                    const el = _win && _win.querySelector('[data-fig="' + i + '"]');
                    if (el && el.isConnected) el.innerHTML = '<img alt="" src="' + esc(u) + '">';
                }).catch(() => {});
            });
        }
        const title = String((b.world[0] && b.world[0].title) || '星聯').slice(0, 12);
        if (title !== _lyric) {
            _lyric = title;
            tw.querySelector('.snb-lyric').innerHTML = Array.from(title).map((c, i) => '<em style="--k:' + i + '">' + esc(c) + '</em>').join('');
        }
    }
    function _paintChrome(st) {
        if (!_win) return;
        const staff = !_view && _tab === 'staff';
        _win.querySelector('.snb-bt strong').textContent = staff ? '值班' : '研討室';
        _win.querySelector('.snb-bt small').textContent = staff ? '32F / 排班表' : '32F / 工作手記';
        _win.querySelectorAll('.snb-ftabs [data-t]').forEach(x => x.setAttribute('aria-current', !_view && x.dataset.t === _tab ? 'true' : 'false'));
        const sb = _win.querySelector('.snb-staffbtn');
        sb.setAttribute('aria-current', staff ? 'true' : 'false');
        sb.querySelector('.snb-dot').hidden = !st.unread;
        // 手記頭像＝第一位值班的人；沒人值班用預設員工
        const p = st.slots.find(Boolean);
        const fk = p ? p.type + ':' + p.id : '';
        if (fk !== _faceKey) {
            _faceKey = fk;
            const img = _win.querySelector('.snb-bava img');
            img.src = ASSET + 'avatar.webp';
            if (p) S.faceOf(p).then(u => { if (u && _faceKey === fk && img.isConnected) img.src = u; }).catch(() => {});
        }
    }
    function _lamp(t) {
        _lit = !_lit;
        const tw = _win && _win.querySelector('.snb-tower');
        if (tw) tw.classList.toggle('is-lit', _lit);
        t.setAttribute('aria-pressed', _lit ? 'true' : 'false');
        t.title = _lit ? '熄燈' : '點亮積木燈塔';
        t.setAttribute('aria-label', t.title);
    }

    function _pageHead(title, extra) {
        return '<div class="snb-oh"><button class="snb-back-btn" data-snb="back"><i class="fa-solid fa-chevron-left"></i>返回</button><h3>' + esc(title) + '</h3>' + (extra || '') + '</div>';
    }
    function _modeHtml() {
        const m = _mode();
        return '<span class="snb-mode" role="group"><button data-snb="mode" data-m="player" class="' + (m === 'player' ? 'on' : '') + '"><i class="fa-solid fa-gamepad"></i>我要當玩家</button>' +
            '<button data-snb="mode" data-m="author" class="' + (m === 'author' ? 'on' : '') + '"><i class="fa-solid fa-pen-nib"></i>我要當作者</button></span>';
    }
    // 手記每頁開頭：小字（在哪／幾份）＋大標題，右邊放說明鈕或動作
    function _kick(where, title, right) {
        return '<div class="snb-kick"><small>' + esc(where) + '</small>' + (right || '') + '</div><h2 class="snb-h2">' + esc(title) + '</h2>';
    }

    // ── 手記的四個分頁 ──
    // 交到哪：角色卡多寫住在哪本書的哪裡
    function _destText(x) {
        const n = S.DESTS[x.dest] || '';
        if (x.dest === 'book') return n + (x.title ? '・「' + x.title + '」' : '');
        if (x.dest === 'place' && x.book) return n + '・加進「' + (x.book.name || '') + '」' + (x.place ? '：' + x.place : '');
        return x.dest === 'card' && x.book ? n + '・' + (x.book.name || '') + '／' + (x.place || '') : n;
    }
    function _hatchingLabel(i) {
        if (i.prev) return '回爐重寫中';
        if (!i.dest) return '寫稿中';
        if (i.talkDone) return i.dest === 'card' ? '寫角色卡中' : i.dest === 'place' ? '寫新地方中' : i.dest === 'book' ? '寫新書中' : '寫企劃書中';
        return '討論中 ' + (i.talk || []).filter(t => t.role === 'talk').length + '／' + S.CAPS.TALK;
    }
    function _ideaCard(i, b) {
        const can = S.canHatch(b);
        const queued = i.state === 'wild' && !!i.picked;
        const tag = i.state === 'hatching' ? '<span class="snb-tag snb-t-run">' + _hatchingLabel(i) + '</span>'
            : queued ? '<span class="snb-tag snb-t-run">' + (i.order ? '角色單・等開工' : '等開工') + '</span>'
            : i.pickNote ? '<span class="snb-tag snb-t-hot">沒孵成</span>' : i.order ? '<span class="snb-tag snb-t-ok">角色單</span>' : '';
        return '<div class="snb-note ' + (i.state === 'hatching' ? 'snb-w is-pending' : 'snb-y') + '"><button class="snb-note-hit" data-snb="open-idea" data-id="' + esc(i.id) + '">' + tag + '<span class="snb-note-tx">' + esc(i.text) + '</span>' +
            '<span class="snb-meta">' + esc(i.byName || '') + (i.hatchBy ? '・' + esc(i.hatchBy.name) + ' 挑來孵' : '') + '・' + _ago(i.at) + '</span></button>' +
            (queued ? '<button class="snb-hatch is-queued" data-snb="unpick-idea" data-id="' + esc(i.id) + '"><i class="fa-solid fa-rotate-left"></i>取消</button>'
                : i.state === 'wild' ? '<button class="snb-hatch" data-snb="hatch" data-id="' + esc(i.id) + '"' + (can ? '' : ' disabled') + '><i class="fa-solid fa-egg"></i>' + (can ? '孵化' : '在做的滿了') + '</button>' : '') + '</div>';
    }
    function _draftCard(d) {
        const tag = d.state === 'check' ? '<span class="snb-tag snb-t-run">挑毛病中</span>' : d.state === 'finish' ? '<span class="snb-tag snb-t-run">收尾中</span>'
            : d.held ? '<span class="snb-tag snb-t-hot">妳收回來的</span>' : d.sendFail ? '<span class="snb-tag snb-t-hot">交不過去</span>'
            : d.unchecked ? '<span class="snb-tag snb-t-hot">沒人挑過</span>' : '<span class="snb-tag snb-t-hot">等妳看</span>';
        return '<div class="snb-note snb-w"><button class="snb-note-hit" data-snb="open-draft" data-id="' + esc(d.id) + '">' + tag + '<span class="snb-note-tx">' + esc(d.title) + '</span>' +
            '<span class="snb-meta">' + (d.dest ? esc(S.DESTS[d.dest] || '') + '企劃書・' : '') + esc(d.writer && d.writer.name) + ' 寫' + (d.checker ? '・' + esc(d.checker.name) + ' 挑過' : '') + '・' + _ago(d.at) + '</span></button></div>';
    }
    function _worldCard(w) {
        return '<div class="snb-note snb-g"><button class="snb-note-hit" data-snb="open-world" data-id="' + esc(w.id) + '"><span class="snb-tags">' + (w.auto && w.seen === false ? '<span class="snb-tag snb-t-hot">新</span>' : '') +
            '<span class="snb-tag snb-t-ok">' + (w.dest === 'card' ? '住進書裡' : w.dest === 'place' ? '加進書裡' : w.dest === 'book' ? '開了新書' : w.dest ? '交給愛麗絲' : '已進世界書') + '</span></span><span class="snb-note-tx">' + esc(w.title) + '</span>' +
            '<span class="snb-meta">' + esc(w.dest ? S.planCountText(w.plan || {}) : S.countText(w.count)) + '・' + _when(w.at) + '</span></button></div>';
    }
    function _tabPage(st, b) {
        const a = A();
        const help = a && a.helpBtn ? a.helpBtn('sn_board') : '';
        if (S.isAsleep(st, Date.now())) {
            return '<div class="snb-mini is-asleep"><span class="snb-zz">z z</span><p>白板睡著了</p><small>兩週沒人看，大家先停手不花額度</small>' +
                '<button class="snb-wake" data-snb="wake"><i class="fa-solid fa-sun"></i>叫醒</button></div>';
        }
        const empty = !b.materials.length && !b.ideas.length && !b.drafts.length && !b.world.length;
        const emptyHtml = '<div class="snb-mini"><i class="fa-solid fa-thumbtack"></i><p>白板還是空的</p><small>' +
            (st.slots.some(Boolean) ? '值班的人上班時會先剪素材；妳也可以到「素材」丟一句話' : '先按右上「值班」排人，他們上班時會先剪素材') + '</small></div>';
        if (_tab === 'mats') {
            return _kick('桌邊素材盒　／　' + b.materials.length + ' / ' + S.CAPS.MATS, '素材', help) +
                '<div class="snb-acts"><button class="snb-go" data-snb="add-mat"><i class="fa-solid fa-plus"></i>丟素材</button></div>' +
                (b.materials.length ? '<div class="snb-list">' + b.materials.map(m =>
                    '<div class="snb-row-item"><div class="snb-row-main"><span>' + esc(m.text) + '</span><small>' + esc([m.by === 'rae' ? '' : m.byName, m.why, m.source].filter(Boolean).join('・')) + '</small></div>' +
                    (m.link ? '<a class="snb-link" href="' + esc(m.link) + '" target="_blank" rel="noopener noreferrer" title="打開連結"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>' : '') +
                    (m.by === 'rae' ? '<button class="snb-mini-x" data-snb="drop-mat" data-id="' + esc(m.id) + '" title="拿掉"><i class="fa-solid fa-xmark"></i></button>' : '') + '</div>').join('') + '</div>'
                    : '<div class="snb-slot">還沒有素材：值班的人上班時會剪；妳也可以丟一句話</div>') +
                '<p class="snb-foot">攢到 10 張，值班的人會挑 2～3 張湊成點子；妳丟的先用。</p>';
        }
        if (_tab === 'doing') {
            const wc = S.waitCount(b);
            // 「在做的」：孵化中、回爐中的點子＋還在挑毛病、收尾的；停在白板等人看的（被收回來的、交不過去的、舊的稿）也排在這頁，不算進 3 份
            const hatching = b.ideas.filter(i => i.state === 'hatching');
            return _kick('研討桌　／　' + wc + ' / ' + S.CAPS.WAIT, '在做的', help) +
                (empty ? emptyHtml : (hatching.length || b.drafts.length) ? '<div class="snb-list">' + hatching.map(i => _ideaCard(i, b)).join('') + b.drafts.map(_draftCard).join('') + '</div>'
                    : '<div class="snb-slot">他們會挑一個點子孵化，寫好、挑過毛病就交給世界門</div>') +
                (wc >= S.CAPS.WAIT ? '<div class="snb-quiet"><i class="fa-solid fa-circle-pause"></i>滿了，做完一份再孵</div>' : '');
        }
        if (_tab === 'world') {
            return _kick('收進世界　／　' + b.world.length + ' 份', '收進世界', help) +
                (empty ? emptyHtml : b.world.length ? '<div class="snb-list">' + b.world.map(_worldCard).join('') + '</div>' : '<div class="snb-slot">還沒有交出去的</div>');
        }
        const wild = b.ideas.filter(i => i.state === 'wild');
        const th = S.normThemes(b.themes);
        // 這個月的主題（先挑世界，值班的人只替它們剪素材、湊點子）＋角色單（角色不當主題，另外下單）
        const themeHtml = '<div class="snb-theme"><button class="snb-theme-hit" data-snb="theme"><small>這個月的主題</small><span class="snb-theme-chips">' +
            (th.length ? th.map(t => t.fresh ? '<b class="is-fresh"><i class="fa-solid fa-seedling"></i>新世界</b>' : '<b><i class="fa-solid fa-book"></i>' + esc(t.book) + '</b>').join('') : '<b class="is-none">不限</b>') +
            '</span><i class="fa-solid fa-chevron-right"></i></button>' +
            '<button class="snb-theme-order" data-snb="order"><i class="fa-solid fa-id-card"></i>角色單</button></div>';
        return _kick('白板　／　' + _two(wild.length) + ' / ' + _two(S.CAPS.IDEAS), '野生點子', help) + themeHtml +
            (empty ? emptyHtml : wild.length ? '<div class="snb-list">' + wild.map(i => _ideaCard(i, b)).join('') + '</div>' : '<div class="snb-slot">素材攢到 10 張，他們會湊點子</div>');
    }

    // ── 第二層：一個點子（從哪幾張素材來、放棄）──
    function _talkHtml(talk) {
        return (talk || []).map(t => '<div class="snb-msg' + (t.role === 'rae' ? ' is-rae' : '') + '"><span class="snb-ava">' + esc(t.role === 'rae' ? '妳' : String(t.name || '?').slice(0, 1)) + '</span><div><u>' +
            (t.role === 'rae' ? '妳插一句' : t.role === 'guest' ? esc(t.name) + '・小助手插一段' : esc(t.name) + (t.ready ? '・可以開始寫了' : '')) + '</u>' + esc(t.text) + '</div></div>').join('');
    }
    async function _ideaPage(id) {
        const b = await S.getBoard();
        const i = b.ideas.find(x => x.id === id);
        if (!i) return null;
        const talking = i.state === 'hatching' && i.dest;
        if (talking) _after = body => {
            const inp = body.querySelector('[data-f="talk"]');
            if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); const go = body.querySelector('[data-snb="talk-send"]'); if (go) go.click(); } });
        };
        return '<div class="snb-page">' + _pageHead(i.state === 'hatching' ? (i.dest ? _hatchingLabel(i).replace(/ \d.*$/, '') : (i.prev ? '回爐重寫中' : '寫稿中的點子')) : i.order ? '角色單' : '野生點子') +
            '<div class="snb-front"><p>' + esc(i.text) + '</p>' + (i.keys && i.keys.length ? '<div class="snb-adds">' + i.keys.map(k => '<span>' + esc(k) + '</span>').join('') + '</div>' : '') +
                (i.dest ? '<p class="snb-dest-line"><i class="fa-solid fa-door-open"></i>交到：' + esc(_destText(i)) + '</p>' : '') +
                (!i.dest && i.order && i.orderBook ? '<p class="snb-dest-line"><i class="fa-solid fa-book"></i>住進「' + esc(i.orderBook.name) + '」</p>' : '') +
                (i.state === 'wild' && i.picked ? '<p class="snb-dest-line"><i class="fa-solid fa-hourglass-half"></i>等下一班開工</p>' : '') +
                (i.state === 'wild' && i.pickNote ? '<p class="snb-dest-line"><i class="fa-solid fa-circle-exclamation"></i>上次沒孵成：' + esc(i.pickNote) + '</p>' : '') +
                (i.hatchBy ? '<p class="snb-dest-line"><i class="fa-solid fa-egg"></i>' + esc(i.hatchBy.name) + ' 挑來孵的' + (i.hatchWhy ? '：' + esc(i.hatchWhy) : '') + '</p>' : '') + '</div>' +
            (i.redo ? '<div class="snb-msg"><span class="snb-ava">妳</span><div><u>回爐的理由</u>' + esc(i.redo) + '</div></div>' : '') +
            // 湊點子時挑出來的那個人（12-17 起才有；舊點子沒有就不畫）
            (i.core && i.core.name ? '<h4 class="snb-h4"><i class="fa-solid fa-user"></i>核心人物</h4><div class="snb-entry"><b>' + esc(i.core.name) + '</b>' +
                [['嘴上想要', i.core.want], ['真正缺的', i.core.need], ['怕', i.core.fear], ['平常', i.core.day]].filter(x => x[1]).map(x => '<p><small>' + x[0] + '・</small>' + esc(x[1]) + '</p>').join('') + '</div>' : '') +
            (talking ? '<h4 class="snb-h4"><i class="fa-solid fa-comments"></i>討論</h4>' +
                ((i.talk || []).length ? '<div class="snb-talk">' + _talkHtml(i.talk) + '</div>' : '<div class="snb-quiet">還沒開始，下一班的人會先講</div>') +
                '<div class="snb-talk-in"><input class="snb-in" data-f="talk" maxlength="200" aria-label="插一句"><button class="snb-pill" data-snb="talk-send" data-id="' + esc(i.id) + '"><i class="fa-solid fa-paper-plane"></i>插一句</button></div>' +
                '<p class="snb-foot">' + (i.talkDone ? '討論完了，下一班會寫企劃書；現在插的話，寫的人會照妳說的寫。' : '下一班討論的人會先回應妳這句。') + '</p>' : '') +
            (i.order ? '' : '<h4 class="snb-h4"><i class="fa-solid fa-layer-group"></i>用了這幾張素材</h4>' +
            (i.from && i.from.length ? '<div class="snb-list">' + i.from.map(m => '<div class="snb-row-item"><div class="snb-row-main"><span>' + esc(m.text) + '</span><small>' + esc([m.why, m.source].filter(Boolean).join('・')) + '</small></div></div>').join('') + '</div>' : '<div class="snb-quiet">沒有記到</div>')) +
            '<div class="snb-acts"><button class="snb-drop" data-snb="drop-idea" data-id="' + esc(i.id) + '"><i class="fa-solid fa-xmark"></i>放棄這個點子</button></div></div>';
    }

    // 企劃書整份（後台打開時、交出去那頁）
    function _planHtml(d) {
        if (d.dest === 'book') return '<div class="snb-entry"><b>一句話</b><p>' + esc(d.line || '') + '</p></div>' +
            '<h5>這本書</h5><div class="snb-entry"><p>' + esc(d.body || '') + '</p></div>';
        if (d.dest === 'place') return '<div class="snb-entry"><b>加進</b><p>' + esc((d.book && d.book.name) || '') + '</p></div>' +
            '<div class="snb-entry"><b>怎麼過去</b><small>' + esc('從' + (d.near || '')) + '</small><p>' + esc(d.way || '') + '</p></div>' +
            '<div class="snb-entry"><b>一句話</b><p>' + esc(d.line || '') + '</p></div>' +
            '<h5>這個地方</h5><div class="snb-entry"><p>' + esc(d.body || '') + '</p></div>';
        const ek = S.ENDING_KINDS || {};
        return (d.dest === 'card'
                ? '<div class="snb-entry"><b>住在</b><p>' + esc(((d.book && d.book.name) || '') + '／' + (d.place || '')) + '</p></div>'
                : '<div class="snb-entry"><b>世界種子</b><p>' + esc(S.seedText(d.seed || {}).split('｜').join('\n')) + '</p></div>') +
            (d.player ? '<h5>妳在裡面是誰</h5><div class="snb-entry"><p>' + esc(d.player) + '</p></div>' : '') +
            '<h5>人物</h5>' + (d.people || []).map(p => '<div class="snb-entry"><b>' + esc(p.name) + '</b><p>' + esc(p.content) + '</p></div>').join('') +
            ((d.travelers || []).length ? '<h5>同行旅人</h5>' + d.travelers.map(t => '<div class="snb-entry"><b>' + esc(t.name) + '</b><p>' + esc(t.content) + '</p></div>').join('') : '') +
            '<h5>岔路</h5>' + (d.nodes || []).map(n => {
                const sm = [n.after ? '接在：' + (n.after.length ? n.after.join('、') : '開頭') : '', n.when ? '什麼情況下會碰到：' + n.when : ''].filter(Boolean).join('｜');
                return '<div class="snb-entry"><b>' + esc(n.name) + '</b>' + (sm ? '<small>' + esc(sm) + '</small>' : '') + '<p>' + esc(n.content) + '</p></div>';
            }).join('') +
            '<h5>可能的結局</h5>' + (d.endings || []).map(e => {
                const sm = [ek[e.kind] ? ek[e.kind] + '的結局' : '', e.from && e.from.length ? '從：' + e.from.join('、') : ''].filter(Boolean).join('｜');
                return '<div class="snb-entry"><b>' + esc(e.name) + '</b>' + (sm ? '<small>' + esc(sm) + '</small>' : '') + '<p>' + esc(e.content) + '</p></div>';
            }).join('') +
            (d.secret ? '<h5>祕密與真相</h5><div class="snb-entry"><p>' + esc(d.secret) + '</p></div>' : '') +
            _builtHtml(d);
    }
    // 收尾做好的東西（後台打開時看）：狀態欄整份、旅人提示、成就、世界檔案；結束畫面和主題只說做好了沒（程式碼不攤開）
    function _builtHtml(d) {
        const B = d.built;
        if (!B) return '';
        const w = B.world && B.world.text ? B.world.text : '';
        return (B.vars && B.vars.length ? '<h5>狀態欄</h5>' + B.vars.map(v => '<div class="snb-entry"><b>' + esc(v.name) + '</b>' +
                    (v.defaultValue ? '<small>' + esc('一開始：' + String(v.defaultValue).split('\n').join('；')) + '</small>' : '') + '<p>' + esc(v.desc) + '</p></div>').join('') : '') +
            (B.travHint ? '<h5>旅人提示</h5><div class="snb-entry"><small>同行旅人是愛麗絲每次隨機召集的，她會照這個方向找</small><p>' + esc(B.travHint) + '</p></div>' : '') +
            (B.achv ? '<h5>成就</h5><div class="snb-entry"><p>' + esc(['normal', 'bond', 'hidden'].map(g => (B.achv[g] || []).map(x => x.name).join('、')).filter(Boolean).join('／')) + '</p></div>' : '') +
            // 🎞 宣傳片：旁白一句一行、配樂、畫了幾張（圖本身在劇情手機裡播的時候看）
            (B.pv && B.pv.shots ? '<h5>宣傳片</h5><div class="snb-entry"><small>' + esc((B.pv.bgm ? '配樂：' + B.pv.bgm : '配樂：沒挑（照放當時的歌）') +
                    (B.pvart ? '・畫面 ' + (B.pvart.n || 0) + '／' + (B.pvart.of || 0) + ' 張' + (B.pvart.by ? '（' + B.pvart.by + '畫的）' : '') : '・畫面還沒畫')) + '</small>' +
                B.pv.shots.map((s, i) => '<p>' + esc((i + 1) + '. ' + s.text) + '</p>').join('') + '</div>' : '') +
            (w ? '<h5>世界檔案（' + w.length + ' 字）</h5><div class="snb-entry"><p>' + esc(w) + '</p></div>' : '');
    }
    // 收尾做到哪：做好的打勾、正在等的那件框起來、沒做成跳過的劃掉
    function _finHtml(d) {
        if (!d.dest || !(d.state === 'finish' || d.built)) return '';
        const B = d.built || {}, sk = d.finSkip || {};
        const names = S.FIN_NAME || {};
        let now = true;
        return '<h4><i class="fa-solid fa-hammer"></i>收尾</h4><div class="snb-fin">' + (S.FIN || []).map(s => {
            const on = s === 'wcheck' ? !!d.finChecked : B[s] != null;
            const skip = !on && (sk[s] || (s === 'wcheck' && d.state !== 'finish'));
            const cls = on ? 'is-on' : skip ? 'is-skip' : (d.state === 'finish' && now ? (now = false, 'is-now') : '');
            const who = s === 'wcheck' && d.finChecker ? '・' + d.finChecker.name : s === 'world' && B.worldByName ? '・' + B.worldByName
                : s === 'pv' && B.pv && B.pv.byName ? '・' + B.pv.byName
                : s === 'pvart' && B.pvart ? '・' + (B.pvart.n || 0) + '／' + (B.pvart.of || 0) + ' 張' + (B.pvart.by ? '・' + B.pvart.by : '') : '';
            return '<span class="' + cls + '"><i class="fa-solid ' + (on ? 'fa-check' : skip ? 'fa-minus' : 'fa-circle') + '"></i>' + esc((names[s] || s) + who) + '</span>';
        }).join('') + '</div>';
    }
    const _whatName = d => d.dest === 'card' ? '角色卡' : d.dest === 'place' ? '新地方' : d.dest === 'book' ? '新書' : '企劃書';
    async function _planPage(d) {
        const opened = _mode() === 'author' || d.peeked;
        const back = opened
            ? '<div class="snb-back is-open"><h4><i class="fa-solid fa-lock-open"></i>整份' + _whatName(d) + '</h4>' + _planHtml(d) + '</div>'
            : '<div class="snb-back"><h4><i class="fa-solid fa-lock"></i>整份' + _whatName(d) + '（封起來）</h4><div class="snb-seal"><div class="snb-wax"><i class="fa-solid fa-feather"></i></div>' +
                '<button class="snb-peek" data-snb="peek" data-id="' + esc(d.id) + '"><i class="fa-solid fa-eye"></i>偷看</button>' +
                '<small>' + (d.checker ? esc(d.checker.name) + (d.dest === 'place' ? ' 挑過毛病：跟整本書對過了' : d.dest === 'book' ? ' 挑過毛病：地方、路、規矩都對過了' : ' 挑過毛病：岔路、結局走不走得到都看過了') : d.state === 'check' ? '還在等另一位挑毛病' : '沒人挑過毛病') +
                    (d.state === 'finish' ? '；正在收尾' : d.built ? '；收尾做完了' : '') + '</small></div></div>';
        const c = S.countPlan(d);
        const tags = [d.untalked ? '沒討論過' : '', d.unchecked ? '沒人挑過' : '', d.held ? '妳收回來的' : '', d.sendFail ? '上次交不過去：' + d.sendFail : ''].filter(Boolean);
        return '<div class="snb-page snb-open">' + _pageHead(d.title, _modeHtml()) +
            '<div class="snb-two"><div class="snb-front"><h4><i class="fa-solid fa-compass"></i>方向</h4><p>' + esc(d.front) + '</p>' +
                '<p class="snb-dest-line"><i class="fa-solid fa-door-open"></i>交到：' + esc(_destText(d)) + (tags.length ? '・' + tags.join('・') : '') + '</p>' +
                (d.dest === 'place' || d.dest === 'book' ? '' : '<h4><i class="fa-solid fa-diagram-project"></i>' + _whatName(d) + '裡有</h4><div class="snb-adds">' +
                '<span><b>' + c.people + '</b>位人物</span>' + (c.travelers ? '<span><b>' + c.travelers + '</b>位同行旅人</span>' : '') +
                '<span><b>' + c.nodes + '</b>個岔路</span><span><b>' + c.endings + '</b>種結局</span></div>') + _finHtml(d) + '</div>' + back + '</div>' +
            ((d.talk || []).length ? '<h4 class="snb-h4"><i class="fa-solid fa-comments"></i>討論過的</h4><div class="snb-talk">' + _talkHtml(d.talk) + '</div>' : '') +
            (d.notes.length ? '<div class="snb-talk">' + d.notes.map(n => '<div class="snb-msg"><span class="snb-ava">' + esc(String(n.name || '?').slice(0, 1)) + '</span><div><u>' + (n.role === 'check' ? '挑毛病的' : n.role === 'finish' ? '收尾的' : '寫的') + '・' + esc(n.name) + '</u>' + esc(n.text) + '</div></div>').join('') + '</div>' : '') +
            (d.state === 'wait'
                ? '<div class="snb-acts"><button class="snb-go" data-snb="approve" data-id="' + esc(d.id) + '"><i class="fa-solid fa-door-open"></i>' + (d.dest === 'card' ? '好，住進' + esc(d.place || '') : d.dest === 'place' ? '好，加進' + esc((d.book && d.book.name) || '') : d.dest === 'book' ? '好，開這本書' : '好，交給愛麗絲') + '</button>' +
                  '<button class="snb-redo" data-snb="redo" data-id="' + esc(d.id) + '"><i class="fa-solid fa-rotate"></i>回爐</button>' +
                  '<button class="snb-drop" data-snb="drop-draft" data-id="' + esc(d.id) + '"><i class="fa-solid fa-xmark"></i>放棄</button></div>'
                : '<div class="snb-quiet"><i class="fa-solid fa-hourglass-half"></i>' + (d.state === 'finish' ? '正在收尾：把這個世界做出來，做完才交得出去' : '還在等另一位挑毛病') + '</div>' +
                  '<div class="snb-acts"><button class="snb-drop" data-snb="drop-draft" data-id="' + esc(d.id) + '"><i class="fa-solid fa-xmark"></i>放棄</button></div>') + '</div>';
    }

    // ── 第二層：一份稿 ──
    async function _draftPage(id) {
        const b = await S.getBoard();
        const d = b.drafts.find(x => x.id === id);
        if (!d) return null;
        if (d.dest) return _planPage(d);
        const author = _mode() === 'author', opened = author || d.peeked;
        const back = opened
            ? '<div class="snb-back is-open"><h4><i class="fa-solid fa-lock-open"></i>後台</h4>' + d.entries.map(e =>
                '<div class="snb-entry"><b>' + esc(e.name) + '</b><small>' + esc(S.KINDS[e.kind]) + '・' + esc(e.keys.join('、')) + '</small><p>' + esc(e.content) + '</p></div>').join('') + '</div>'
            : '<div class="snb-back"><h4><i class="fa-solid fa-lock"></i>後台（封起來）</h4><div class="snb-seal"><div class="snb-wax"><i class="fa-solid fa-feather"></i></div>' +
                '<button class="snb-peek" data-snb="peek" data-id="' + esc(d.id) + '"><i class="fa-solid fa-eye"></i>偷看</button>' +
                '<small>' + (d.checker ? esc(d.checker.name) + ' 挑過毛病：跟現有世界書對過了' : d.state === 'check' ? '還在等另一位挑毛病' : '沒人挑過毛病') + '</small></div></div>';
        const counts = S._pure.countKinds(d.entries);
        return '<div class="snb-page snb-open">' + _pageHead(d.title, _modeHtml()) +
            '<div class="snb-two"><div class="snb-front"><h4><i class="fa-solid fa-compass"></i>方向</h4><p>' + esc(d.front) + '</p>' +
                '<h4><i class="fa-solid fa-box-open"></i>會加進世界的東西</h4><div class="snb-adds">' +
                Object.keys(S.KINDS).filter(k => counts[k]).map(k => '<span><b>' + counts[k] + '</b>個' + S.KINDS[k] + '</span>').join('') + '</div></div>' + back + '</div>' +
            (d.notes.length ? '<div class="snb-talk">' + d.notes.map(n => '<div class="snb-msg"><span class="snb-ava">' + esc(String(n.name || '?').slice(0, 1)) + '</span><div><u>' + (n.role === 'check' ? '挑毛病的' : '寫稿的') + '・' + esc(n.name) + '</u>' + esc(n.text) + '</div></div>').join('') + '</div>' : '') +
            (d.state === 'wait'
                ? '<div class="snb-acts"><button class="snb-go" data-snb="approve" data-id="' + esc(d.id) + '"><i class="fa-solid fa-stamp"></i>好，收進世界</button>' +
                  '<button class="snb-redo" data-snb="redo" data-id="' + esc(d.id) + '"><i class="fa-solid fa-rotate"></i>回爐</button>' +
                  '<button class="snb-drop" data-snb="drop-draft" data-id="' + esc(d.id) + '"><i class="fa-solid fa-xmark"></i>放棄</button></div>'
                : '<div class="snb-quiet"><i class="fa-solid fa-hourglass-half"></i>還在等另一位挑毛病</div>' +
                  '<div class="snb-acts"><button class="snb-drop" data-snb="drop-draft" data-id="' + esc(d.id) + '"><i class="fa-solid fa-xmark"></i>放棄</button></div>') + '</div>';
    }

    // ── 第二層：收進世界的一份（看寫了什麼、改回去）──
    async function _gatePage(w) {
        const d = w.draft || null;
        const card = w.dest === 'card' || w.dest === 'place' || w.dest === 'book', isPlace = w.dest === 'place', isBook = w.dest === 'book';
        const st = await S.gateStatus(w.id, w.dest);
        const showAll = _mode() === 'author' || !!(d && d.peeked);
        const where = !st ? '' : card
            ? (isBook ? (st.state === 'book' ? '「' + st.name + '」在世界門的書架上了：點子回到白板，下一次孵化就住進這本書。' : '書架上已經沒有這本了。')
                : isPlace ? (st.state === 'book' ? '「' + st.name + '」裡多了「' + st.place + '」：出發頁地圖上看得到，角色卡也能住進去。' : '書裡已經沒有這塊地方了。')
                : st.state === 'book' ? '住在「' + st.name + '」的' + st.place + '：走到那裡就碰得到。' : st.state === 'ended' ? '「' + st.name + '」' + st.place + '那件事已經收了。' : '書裡已經沒有這張了。')
            : st.state === 'inbox' ? '在愛麗絲那裡：到大廳找愛麗絲，「調出新世界」那頁點它，就會展開成世界。'
            : st.state === 'world' ? '愛麗絲已經把它展開成「' + st.name + '」，在世界門的檔案庫裡。' : '愛麗絲那邊已經沒有這份了。';
        const back = card ? (st && st.state === 'book') : (st && st.state === 'inbox');
        return '<div class="snb-page">' + _pageHead(w.title, _modeHtml()) +
            '<p class="snb-foot">' + _when(w.at) + (isBook ? ' 開了新書' : isPlace ? ' 加進書裡' : (card ? ' 住進書裡：' : ' 交給愛麗絲：') + esc(S.planCountText(w.plan || {}))) + '</p>' +
            (where ? '<p class="snb-dest-line"><i class="fa-solid fa-door-open"></i>' + esc(where) + '</p>' : '') +
            (d && showAll ? '<div class="snb-back is-open">' + _planHtml(d) + '</div>' : '<p class="snb-quiet">內容先不給妳看，免得劇透。</p>') +
            (back ? '<div class="snb-acts"><button class="snb-drop" data-snb="take-back" data-id="' + esc(w.id) + '"><i class="fa-solid fa-rotate-left"></i>收回來</button></div><p class="snb-foot">' +
                (isBook ? '還沒有角色卡、新地方掛上去，也沒人進去過才收得回來；收回來會從書架拿掉，回到白板上。' : isPlace ? '還沒有人住進去、也沒人站在那裡才收得回來；收回來會從書裡拿掉，回到白板上。' : card ? '還沒碰過他才收得回來；收回來會從書裡拿掉，角色卡回到白板上。' : '收回來會從愛麗絲那裡拿掉，企劃書回到白板上。') +
                (card ? '回到白板的不會再自動交出去，要回爐、放棄還是再交一次由妳。' : '') + '</p>' : '') + '</div>';
    }
    async function _worldPage(id) {
        const b = await S.getBoard();
        const w = b.world.find(x => x.id === id);
        if (!w) return null;
        if (w.dest) return _gatePage(w);
        const d = w.draft || null;
        const showAll = _mode() === 'author' || !!(d && d.peeked);
        return '<div class="snb-page">' + _pageHead(w.title, _modeHtml()) +
            '<p class="snb-foot">' + _when(w.at) + ' 寫進【' + esc(S.BOOK.replace(/[【】]/g, '')) + '】：' + esc(S.countText(w.count)) + '</p>' +
            (d && showAll ? '<div class="snb-back is-open">' + d.entries.map(e => '<div class="snb-entry"><b>' + esc(e.name) + '</b><small>' + esc(S.KINDS[e.kind]) + '・' + esc(e.keys.join('、')) + '</small><p>' + esc(e.content) + '</p></div>').join('') + '</div>'
                : '<p class="snb-quiet">內容先不給妳看，免得劇透。</p>') +
            ((w.props || []).length
                ? '<div class="snb-acts"><button class="snb-drop" data-snb="undo-world" data-id="' + esc(w.id) + '"><i class="fa-solid fa-rotate-left"></i>改回去</button></div><p class="snb-foot">改回去會把這幾條從那本世界書拿掉，稿回到「等妳看」。</p>'
                : '') + '</div>';
    }

    // ── 丟素材：一句話＋連結（YouTube 的會先看一遍，要等一下）──
    function _dropSheet() {
        if (!_win || _win.querySelector('.snb-sheet-wrap')) return;
        const a = A();
        const sheet = win.document.createElement('div');
        sheet.className = 'snb-sheet-wrap';
        sheet.innerHTML = '<div class="snb-sheet"><h3>丟素材</h3>' +
            '<label class="snb-field"><span>一句話</span><input class="snb-in" data-f="note" maxlength="80"></label>' +
            '<label class="snb-field"><span>連結</span><input class="snb-in" data-f="link" maxlength="300" inputmode="url"></label>' +
            '<div class="snb-drop-status"></div>' +
            '<div class="snb-acts"><button class="snb-go" data-snb="drop-ok"><i class="fa-solid fa-thumbtack"></i>丟上去</button><button class="snb-drop" data-snb="drop-no">先不要</button></div></div>';
        _win.appendChild(sheet);
        const note = sheet.querySelector('[data-f="note"]'), link = sheet.querySelector('[data-f="link"]'), st = sheet.querySelector('.snb-drop-status');
        try { note.focus({ preventScroll: true }); } catch (e) {}
        const lock = on => sheet.querySelectorAll('input,button').forEach(x => { x.disabled = on; });
        sheet.addEventListener('click', async ev => {
            const t = ev.target.closest('[data-snb]');
            if (!t) return;
            if (t.dataset.snb === 'drop-no') { sheet.remove(); return; }
            if (t.dataset.snb !== 'drop-ok') return;
            const yt = !!S._pure.youTubeUrl(link.value);
            lock(true);
            st.innerHTML = yt ? '<i class="fa-solid fa-spinner fa-spin"></i> 正在讀這支…（要用聽的會等一兩分鐘）' : '';
            const r = await S.act.dropMaterial({ note: note.value, link: link.value });
            if (!r || !r.ok) { st.textContent = (r && r.why) || '沒丟上去'; lock(false); return; }
            sheet.remove();
            const done = r.read ? '讀了歌詞，' + r.n + ' 張素材放上白板' : r.watched ? '看完了，素材放上白板' : '';
            if (a) a.toast(done ? done + (r.why ? '。' + r.why : '') : (r.why || '素材放上白板了'), { type: r.why ? 'warn' : 'success' });
            _render();
        });
    }

    // ── 這個月的主題：挑一到兩個世界（世界門書架上的書、或開一個新世界）。按了孵化不再問去處，去處由接手那班的人定 ──
    async function _themeSheet() {
        if (!_win || _win.querySelector('.snb-sheet-wrap')) return;
        const a = A();
        const books = await S.bookList();
        const cur = S.normThemes((await S.getBoard()).themes);
        let picks = cur.map(t => t.fresh ? '*' : t.book);   // '*'＝新世界；其餘是書名
        const sheet = win.document.createElement('div');
        sheet.className = 'snb-sheet-wrap';
        const on = k => picks.indexOf(k) >= 0;
        const paint = () => {
            sheet.innerHTML = '<div class="snb-sheet"><h3>這個月的主題</h3><div class="snb-dests">' +
                books.map((bk, i) => '<button class="snb-dest' + (on(bk.name) ? ' is-on' : '') + '" data-snb="th" data-b="' + i + '" aria-pressed="' + (on(bk.name) ? 'true' : 'false') + '"><b><i class="fa-solid fa-book"></i>' + esc(bk.name) + '</b>' +
                    (bk.concept ? '<small>' + esc(bk.concept) + '</small>' : '') + '</button>').join('') +
                '<button class="snb-dest' + (on('*') ? ' is-on' : '') + '" data-snb="th" data-b="new" aria-pressed="' + (on('*') ? 'true' : 'false') + '"><b><i class="fa-solid fa-seedling"></i>新世界</b><small>開一本新書，先寫世界的底</small></button>' +
                '<button class="snb-dest" disabled><b><i class="fa-solid fa-city"></i>奧瑞亞<em>之後</em></b><small>城裡的委託、刑偵事件</small></button>' +
                '</div><div class="snb-acts"><button class="snb-drop" data-snb="th-none">不限</button><button class="snb-go" data-snb="th-ok">好了</button></div></div>';
        };
        paint();
        _win.appendChild(sheet);
        const save = async list => {
            const r = await S.act.setThemes(list);
            sheet.remove();
            if (r && !r.ok && a) a.toast(r.why, { type: 'warn' });
            _render();
        };
        sheet.addEventListener('click', ev => {
            if (ev.target === sheet) { sheet.remove(); return; }
            const t = ev.target.closest('[data-snb]');
            if (!t || t.disabled) return;
            if (t.dataset.snb === 'th-none') return save([]);
            if (t.dataset.snb === 'th-ok') return save(picks.map(k => k === '*' ? { fresh: true } : { book: k }));
            if (t.dataset.snb !== 'th') return;
            const k = t.dataset.b === 'new' ? '*' : (books[+t.dataset.b] || {}).name;
            if (!k) return;
            if (on(k)) picks = picks.filter(x => x !== k);
            else if (picks.length >= S.THEME_MAX) { if (a) a.toast('最多 ' + S.THEME_MAX + ' 個，先拿掉一個', { type: 'warn' }); return; }
            else picks.push(k);
            const top = sheet.querySelector('.snb-sheet').scrollTop;
            paint();
            sheet.querySelector('.snb-sheet').scrollTop = top;
        });
    }
    // ── 角色單：寫要什麼樣的角色、挑他住哪個世界；住哪個地方由接單那班的人定 ──
    async function _orderSheet() {
        if (!_win || _win.querySelector('.snb-sheet-wrap')) return;
        const a = A();
        const books = (await S.bookList()).filter(x => x.places && x.places.length);
        if (!books.length) { if (a) a.toast('世界門還沒有書：先讓值班的人開一本新書，或到世界門加一本', { type: 'warn' }); return; }
        let pick = books.length === 1 ? 0 : -1;
        const sheet = win.document.createElement('div');
        sheet.className = 'snb-sheet-wrap';
        sheet.innerHTML = '<div class="snb-sheet"><h3>角色單</h3>' +
            '<textarea class="snb-in snb-order-tx" data-f="order" maxlength="' + S._pure.LEN.IDEA + '" aria-label="要什麼樣的角色" placeholder="要什麼樣的角色"></textarea>' +
            '<h4 class="snb-h4"><i class="fa-solid fa-earth-asia"></i>住哪個世界</h4><div class="snb-places snb-order-books">' +
            books.map((bk, i) => '<button class="snb-pill' + (i === pick ? ' is-on' : '') + '" data-snb="od-book" data-b="' + i + '" aria-pressed="' + (i === pick ? 'true' : 'false') + '"><i class="fa-solid fa-book"></i>' + esc(bk.name) + '</button>').join('') +
            '<button class="snb-pill" disabled><i class="fa-solid fa-city"></i>奧瑞亞（之後）</button></div>' +
            '<div class="snb-acts"><button class="snb-drop" data-snb="od-no">先不要</button><button class="snb-go" data-snb="od-ok"><i class="fa-solid fa-paper-plane"></i>下單</button></div></div>';
        _win.appendChild(sheet);
        sheet.addEventListener('click', async ev => {
            if (ev.target === sheet) { sheet.remove(); return; }
            const t = ev.target.closest('[data-snb]');
            if (!t || t.disabled) return;
            if (t.dataset.snb === 'od-no') { sheet.remove(); return; }
            if (t.dataset.snb === 'od-book') {
                pick = +t.dataset.b;
                sheet.querySelectorAll('[data-snb="od-book"]').forEach(x => { const o = +x.dataset.b === pick; x.classList.toggle('is-on', o); x.setAttribute('aria-pressed', o ? 'true' : 'false'); });
                return;
            }
            if (t.dataset.snb !== 'od-ok') return;
            const text = sheet.querySelector('[data-f="order"]').value.trim(), bk = books[pick];
            t.disabled = true;
            const r = await S.act.order({ text, book: bk ? { uid: bk.uid, name: bk.name } : null });
            if (r && !r.ok) { t.disabled = false; if (a) a.toast(r.why, { type: 'warn' }); return; }
            sheet.remove();
            if (a) a.toast('下單了，下一班的人接', { type: 'success' });
            _render();
        });
    }

    async function _approveGate(id) {
        const a = A();
        const d = (await S.getBoard()).drafts.find(x => x.id === id) || {};
        const card = d.dest === 'card', place = d.place || '', book = (d.book && d.book.name) || '', isPlace = d.dest === 'place', isBook = d.dest === 'book';
        if (a && !(await (isBook
            ? a.confirm('開「' + (d.title || '') + '」這本書？\n會放上世界門的書架；點子回到白板，下一次孵化就住進這本書。還沒人用到之前收得回來。', { okText: '開這本書' })
            : isPlace
            ? a.confirm('把「' + place + '」加進「' + book + '」？\n出發頁地圖上會多這塊地方，之後的角色卡也能住進去；還沒人住進去之前收得回來。', { okText: '加進去' })
            : card
            ? a.confirm('住進「' + book + '」的' + place + '？\n走到那裡就碰得到他；還沒碰過之前收得回來。', { okText: '住進去' })
            : a.confirm('交給愛麗絲？\n會放進世界門「調出新世界」那頁；妳去點它，愛麗絲才照它展開成世界（會叫模型）。', { okText: '交給愛麗絲' })))) return;
        const r = await S.deliverGate(id);
        if (!r || !r.ok) { if (a) a.alert((r && r.why) || '交不過去'); return; }
        if (a) a.toast(isBook ? '「' + (d.title || '') + '」放上書架了' : isPlace ? '「' + book + '」裡多了「' + place + '」' : card ? '住進「' + book + '」的' + place + '了' : '交給愛麗絲了：到大廳找愛麗絲，「調出新世界」那頁就看得到', { type: 'success' });
        _view = null; _render();
    }

    // ── 收進世界的單子 ──
    async function _approve(id) {
        const a = A();
        const p = await S.prepareWorld(id);
        if (!p.ok) { if (a) a.alert(p.why); return; }
        const b = await S.getBoard();
        const d = b.drafts.find(x => x.id === id);
        if (!d || !_win) return;
        const author = _mode() === 'author';
        const sheet = win.document.createElement('div');
        sheet.className = 'snb-sheet-wrap';
        sheet.innerHTML = '<div class="snb-sheet"><h3>收進世界：「' + esc(d.title) + '」</h3>' +
            '<p>寫進【' + esc(S.BOOK.replace(/[【】]/g, '')) + '】：' + esc(S.countText(p.count)) + '。</p>' +
            (author ? d.entries.map(e => '<div class="snb-entry"><b>' + esc(e.name) + '</b><small>' + esc(S.KINDS[e.kind]) + '・' + esc(e.keys.join('、')) + '</small><p>' + esc(e.content) + '</p></div>').join('')
                : '<p class="snb-quiet">內容先不給妳看，免得劇透。</p>') +
            (p.attached ? '' : '<div class="snb-attach"><span>' + (p.pwa ? '手機版還沒打開這本（打開後每個故事都讀得到）' : '這本還沒掛在現在的角色卡上') + '</span><button data-snb="attach"><i class="fa-solid fa-link"></i>掛上</button></div>') +
            '<div class="snb-acts"><button class="snb-go" data-snb="sheet-ok"><i class="fa-solid fa-check"></i>同意，寫進去</button><button class="snb-drop" data-snb="sheet-no">先不要</button></div></div>';
        _win.appendChild(sheet);
        sheet.addEventListener('click', async ev => {
            const t = ev.target.closest('[data-snb]');
            if (!t) return;
            if (t.dataset.snb === 'sheet-no') { sheet.remove(); return; }
            if (t.dataset.snb === 'attach') {
                const r = await S.attach();
                if (!r.ok) { if (a) a.alert(r.why); return; }
                const row = t.closest('.snb-attach'); if (row) row.remove();
                return;
            }
            if (t.dataset.snb === 'sheet-ok') {
                t.disabled = true;
                const r = await S.commitWorld(id);
                sheet.remove();
                if (!r.ok) { if (a) a.alert(r.why); return; }
                if (a) a.toast('收進世界了', { type: 'success' });
                _view = null; _render();
            }
        });
    }

    function _faceIcon(p) {
        const icon = p.base === 'plug' ? 'fa-plug' : p.base === 'whale' ? 'fa-fish' : 'fa-user';
        return '<i class="fa-solid ' + icon + '"></i>';
    }

    // ── 值班頁 ──
    async function _staffPage() {
        const st = await S.getStaff(), c = await S.candidates(), log = await S.shifts();
        if (st.unread) S.saveStaff({ unread: false }).catch(() => {});
        const a = A();
        const frame = (p, i) => p
            ? '<div class="snb-frame"><span class="snb-face" data-face="' + i + '">' + _faceIcon(p) + '</span><span class="snb-fname">' + esc(p.name) + '</span>' +
              '<span class="snb-frame-acts"><button data-snb="pick" data-i="' + i + '">換人</button><button data-snb="unpick" data-i="' + i + '">空出來</button></span></div>'
            : '<button class="snb-frame is-empty" data-snb="pick" data-i="' + i + '"><i class="fa-solid fa-plus"></i><span>排一位</span></button>';
        const busy = S.isBusy() || !!(st.running && Date.now() - st.running < 10 * 60000);
        const taken = st.slots.filter(Boolean).map(p => p.id);
        const cand = x => '<button class="snb-cand" data-snb="choose" data-i="' + _pickFor + '" data-type="' + x.type + '" data-id="' + esc(x.id) + '"' + (taken.indexOf(x.id) >= 0 ? ' disabled' : '') + '>' +
            '<span class="snb-cface" data-cface="' + esc(x.type + ':' + x.id) + '">' + _faceIcon(x) + '</span><span>' + esc(x.name) + '</span></button>';
        let h = '<div class="snb-staff"><div class="snb-sh"><b><i class="fa-solid fa-id-badge"></i>值班的人</b>' + (a && a.helpBtn ? a.helpBtn('sn_board_staff') : '') + '</div>' +
            '<div class="snb-frames">' + frame(st.slots[0], 0) + frame(st.slots[1], 1) + '</div>';
        if (_pickFor >= 0) {
            h += '<div class="snb-picker"><div class="snb-glabel">小機（用自己的門卡）</div>' + (c.xiaoji.length ? '<div class="snb-grid">' + c.xiaoji.map(cand).join('') + '</div>' : '<div class="snb-quiet">還沒有收下小機</div>') +
                '<div class="snb-glabel">宿舍住戶（會員額度或 API）</div>' + (!c.dormReady ? '<div class="snb-quiet">宿舍的連線還沒設定</div>' : c.dorm.length ? '<div class="snb-grid">' + c.dorm.map(cand).join('') + '</div>' : '<div class="snb-quiet">宿舍還沒有人</div>') + '</div>';
        }
        if (st.slots.some(Boolean)) {
            h += '<div class="snb-block"><div class="snb-row"><span>上班</span><button class="snb-switch" role="switch" aria-checked="' + (st.on ? 'true' : 'false') + '" data-snb="on"><i></i></button></div>' +
                '<div class="snb-glabel">上班時間</div><div class="snb-times">' +
                st.times.map(t => '<span class="snb-time">' + t + '<button data-snb="del-time" data-t="' + t + '" aria-label="刪掉 ' + t + '"><i class="fa-solid fa-xmark"></i></button></span>').join('') +
                (st.times.length ? '' : '<span class="snb-quiet">還沒排</span>') +
                (st.times.length < 6 ? '<button class="snb-add" data-snb="add-time" aria-label="加一個時間"><i class="fa-solid fa-plus"></i></button>' : '') + '</div>' +
                '<div class="snb-row"><span>點子讓值班的人自己挑來孵<small>交去哪也他們定；妳照樣能自己按孵化</small></span><button class="snb-switch" role="switch" aria-checked="' + (st.autoHatch ? 'true' : 'false') + '" data-snb="auto-hatch"><i></i></button></div>' +
                '<button class="snb-now" data-snb="now"' + (busy ? ' disabled' : '') + '>' + (busy ? '<i class="fa-solid fa-spinner fa-spin"></i>上班中…' : '<i class="fa-solid fa-bell"></i>現在叫下一位上班') + '</button></div>';
            // 🙋 小助手（白名單）：開放給沒排班的人，討論那幾班會問一位要不要插一段，他可以不接
            const gOn = x => st.guests.some(g => g.id === x.id && g.type === x.type);
            const gChip = x => '<button class="snb-cand' + (gOn(x) ? ' is-on' : '') + '" data-snb="guest" data-type="' + x.type + '" data-id="' + esc(x.id) + '" aria-pressed="' + (gOn(x) ? 'true' : 'false') + '">' +
                (gOn(x) ? '<i class="fa-solid fa-check snb-cand-ok" aria-hidden="true"></i>' : '') + '<span class="snb-cface" data-cface="' + esc(x.type + ':' + x.id) + '">' + _faceIcon(x) + '</span><span>' + esc(x.name) + '</span></button>';
            const others = [].concat(c.xiaoji, c.dormReady ? c.dorm : []).filter(x => taken.indexOf(x.id) < 0);
            h += '<div class="snb-sh"><b><i class="fa-solid fa-hand"></i>小助手</b><small>' + st.guests.length + ' 位</small></div>' +
                '<div class="snb-block"><p class="snb-foot">點了才開放。討論那幾班，值班的人講完，會問一位小助手要不要插一段；他可以不接（不管接不接，那班都多叫一次模型）。</p>' +
                (others.length ? '<div class="snb-grid">' + others.map(gChip).join('') + '</div>' : '<div class="snb-quiet">值班那兩格以外沒有別人了</div>') + '</div>';
        }
        h += '<div class="snb-sh"><b><i class="fa-solid fa-clipboard-list"></i>值班紀錄</b><small>' + log.length + ' 班</small></div>' +
            (log.length ? log.map(r => '<div class="snb-shift' + (r.error ? ' is-err' : r.did === 'idle' ? ' is-quiet' : '') + '"><b>' + _when(r.at) + '・' + esc(r.who.name) + '・' + esc(S.JOBS[r.did] || '') + '</b>' +
                '<span>' + esc(r.error ? '沒上成：' + r.error : r.text) + (!r.error && r.did !== 'idle' ? (r.api ? '（用的是 API）' : r.quota ? '（用的是會員額度）' : '') : '') + '</span>' + (r.say ? '<small>「' + esc(r.say) + '」</small>' : '') + '</div>').join('')
                : '<div class="snb-quiet">還沒有人上過班。</div>') + '</div>';
        _after = body => {
            st.slots.forEach((p, i) => { if (p) S.faceOf(p).then(u => { const el = body.querySelector('[data-face="' + i + '"]'); if (u && el) el.innerHTML = '<img alt="" src="' + esc(u) + '">'; }); });
            if (_pickFor >= 0 || st.slots.some(Boolean)) [].concat(c.xiaoji, c.dorm).forEach(x => S.faceOf(x).then(u => {
                if (u) [].forEach.call(body.querySelectorAll('[data-cface]'), e => { if (e.getAttribute('data-cface') === x.type + ':' + x.id) e.innerHTML = '<img alt="" src="' + esc(u) + '">'; });   // 挑人那排和小助手那排可能同一位
            }));
        };
        return h;
    }

    // ── 按鈕 ──
    function _floor(night) {
        if (night === _win.classList.contains('is-night')) return;
        _win.classList.toggle('is-night', night);
        _win.querySelectorAll('.snb-floor-hit').forEach(btn => {
            const selected = (btn.dataset.snb === 'night') === night;
            btn.setAttribute('aria-pressed', String(selected));
            btn.closest('.snb-fl').classList.toggle('is-on', selected);
        });
        if (night) S.nightUI.mount(_win.querySelector('.snb-jr'));
        else S.nightUI.unmount();
    }
    async function _onClick(ev) {
        const t = ev.target.closest('[data-snb]');
        if (!t || !_win || !_win.contains(t) || t.closest('.snb-sheet-wrap')) return;
        const k = t.dataset.snb, id = t.dataset.id, a = A();
        if (k === 'night' || k === 'day') return _floor(k === 'night');
        if (k === 'tab' || k === 'open-idea') _floor(false);
        const said = r => { if (r && !r.ok && a) a.toast(r.why, { type: 'warn' }); return r; };
        if (k === 'mode') { _setMode(t.dataset.m); return _render(); }
        if (k === 'back') { _view = null; return _render(); }
        if (k === 'tab') { _tab = t.dataset.t; _view = null; _pickFor = -1; return _render(); }
        if (k === 'lamp') return _lamp(t);   // 純畫面：不存、不叫模型
        if (k === 'open-idea') { _view = { kind: 'idea', id }; return _render(); }
        if (k === 'open-draft') { _view = { kind: 'draft', id }; return _render(); }
        if (k === 'open-world') { _view = { kind: 'world', id }; S.act.seen(id).catch(() => {}); return _render(); }
        if (k === 'undo-world') {
            if (a && !(await a.confirm('改回去？這幾條會從【' + S.BOOK.replace(/[【】]/g, '') + '】拿掉，稿回到「等妳看」。'))) return;
            t.disabled = true;
            const r = await S.undoWorld(id);
            if (!r.ok) { if (a) a.alert(r.why); return _render(); }
            if (a) a.toast('改回去了', { type: 'success' });
            _view = null; return _render();
        }
        if (k === 'add-mat') return _dropSheet();
        if (k === 'drop-mat') { said(await S.act.drop('material', id)); return _render(); }
        if (k === 'hatch') {   // 不問去處：排給下一班的人定（骰到新世界的直接開新書）
            t.disabled = true;
            const r = said(await S.act.pick(id));
            if (r && r.ok && a) a.toast(r.queued ? '交給值班的人了，下一班開工' : '開工了，先寫這個新世界', { type: 'success' });
            return _render();
        }
        if (k === 'unpick-idea') { said(await S.act.unpick(id)); return _render(); }
        if (k === 'theme') return _themeSheet();
        if (k === 'order') return _orderSheet();
        if (k === 'talk-send') {
            const inp = _win.querySelector('[data-f="talk"]');
            const text = inp ? inp.value.trim() : '';
            if (!text) return;
            t.disabled = true;
            if (said(await S.act.talk(id, text)).ok && inp) inp.value = '';
            return _render();
        }
        if (k === 'take-back') {
            if (a && !(await a.confirm('收回來？會回到白板上，不會再自動交出去；之後要回爐、放棄還是再交一次由妳。'))) return;
            t.disabled = true;
            const r = await S.takeBackGate(id);
            if (!r.ok) { if (a) a.alert(r.why); return _render(); }
            if (a) a.toast('收回來了', { type: 'success' });
            _view = null; return _render();
        }
        if (k === 'drop-idea') {
            if (a && !(await a.confirm('放棄這個點子？他們之後不會再提類似的。'))) return;
            said(await S.act.drop('idea', id)); _view = null; return _render();
        }
        if (k === 'peek') { said(await S.act.peek(id)); return _render(); }
        if (k === 'approve') {
            const d = (await S.getBoard()).drafts.find(x => x.id === id);
            return (d && d.dest) ? _approveGate(id) : _approve(id);
        }
        if (k === 'redo') {
            const why = a ? await a.prompt('哪裡不對？寫一句，他們會照著重寫', '') : '';
            if (!why) return;
            said(await S.act.redo(id, why)); _view = null; return _render();
        }
        if (k === 'drop-draft') {
            if (a && !(await a.confirm('放棄這份稿？他們之後不會再提類似的。'))) return;
            said(await S.act.drop('draft', id)); _view = null; return _render();
        }
        if (k === 'wake') { await S.wake(); return _render(); }
        if (k === 'pick') { const i = +t.dataset.i; _pickFor = _pickFor === i ? -1 : i; return _render(); }
        if (k === 'unpick') { said(await S.setSlot(+t.dataset.i, null)); return _render(); }
        if (k === 'choose') {
            const c = await S.candidates();
            const x = [].concat(c.xiaoji, c.dorm).find(y => y.type === t.dataset.type && y.id === id);
            if (!x) return;
            said(await S.setSlot(+t.dataset.i, x)); _pickFor = -1; return _render();
        }
        if (k === 'on') { const st = await S.getStaff(); await S.setOn(!st.on); return _render(); }
        if (k === 'auto-hatch') { const st = await S.getStaff(); await S.setAutoHatch(!st.autoHatch); return _render(); }
        if (k === 'guest') {
            const c = await S.candidates();
            const x = [].concat(c.xiaoji, c.dorm).find(y => y.type === t.dataset.type && y.id === id);
            if (!x) return;
            said(await S.toggleGuest(x)); return _render();
        }
        if (k === 'del-time') { const st = await S.getStaff(); await S.setTimes(st.times.filter(x => x !== t.dataset.t)); return _render(); }
        if (k === 'add-time') {
            const inp = win.document.createElement('input');
            inp.type = 'time'; inp.className = 'snb-newtime'; inp.setAttribute('aria-label', '新的上班時間');
            t.replaceWith(inp);
            try { inp.focus({ preventScroll: true }); } catch (e) {}
            let done = false;
            const commit = async () => { if (done) return; done = true; const st = await S.getStaff(); if (inp.value) await S.setTimes(st.times.concat(inp.value)); _render(); };
            inp.addEventListener('change', commit);
            inp.addEventListener('blur', commit);
            inp.addEventListener('keydown', e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { done = true; _render(); } });
            return;
        }
        if (k === 'now') {
            t.disabled = true;
            const p = S.runShift({ force: true });
            _render();   // 馬上換成「上班中…」
            const r = await p;
            if (r && r.skipped && a) a.toast(r.skipped === 'locked' ? '另一個視窗有人在上班，等一下再來看。' : r.skipped === 'nostaff' ? '先排一位值班的人。' : '現在還不能上班。', { type: 'info' });
            return _render();
        }
    }

    Object.assign(S, { open, close, isOpen });
})();
