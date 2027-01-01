// 城市 ID 手環：兩種大廳共用，電腦在左下，手機在底部正中。
//   點開＝手環投影出一面螢幕：電腦是往兩邊翻開的雙頁平板、手機是一支直的手機螢幕（排法照 Daily/Arc.html 小樣，長相照視差底白藍皮）。
//   左頁日常捷徑（素顏企劃，可自己挑）＋狀態檔案（手機另有應用），右頁地點（一點就移動過去，取代以前的快轉地圖），最底下一條世界頻道。
//   手環圖照 Daily/Compact.html；每一顆都只叫既有入口，不另做功能：
//     素顏企劃＝AureliaControlCenter.launchGameApp、狀態檔案＝OS_AVS.launch、地點＝LobbyPlaces.list()（同一份地點清單）、
//     頻道＝VoidTerminal 的世界頻道紀錄（lobby_feed_log）。
//   手機收進手環：螢幕裡的畫面往左滑（或點邊上的「手機」拉環）＝換成手機主畫面，app 也在這片裡開（phone_shell.js 的 dock）。
//     手機版整片換；電腦版左頁日常不動，只有右頁「前往地點」換成手機。手機頁往回：左邊緣往右滑或點「手環／地點」拉環。
//   世界頻道那條像遊戲的世界頻道框：平常顯示最新一條，點了從那條本身往上長出最近幾條、那條變成發話框。
//   玩家發的話記 tag 'ME'，不另叫模型：下次跟管理員（瀅瀅／柴郡）聊天時帶給她，她回話時順便在頻道接話（void_terminal.js 的 _feedPending）。
//   跟人說話不在這裡：走到那個人旁邊點他頭上的泡泡（或 E 鍵）。
//   舞台和立繪視圖各自在建立／拆除時掛載／卸載同一個手環。
//   沒有計時器、沒有輪詢；有新頻道訊息由 VoidTerminal.addFeedEntry 叫 feed()。
(function () {
    'use strict';
    const win = window.parent || window;
    const DAILY_KEY = 'aurelia_wrist_daily';      // 挑了哪幾個日常（JSON 陣列）
    const SEEN_KEY = 'aurelia_wrist_feed_seen';    // 頻道看到哪一條（最後一條的 tag|text）
    const FEED_KEY = 'lobby_feed_log';             // VoidTerminal 的世界頻道紀錄（只讀）
    const ITEMS = [
        { id: 'raw',  name: '素顏企劃', icon: 'fa-star', card: 'linear-gradient(110deg,#4c3341f0 25%,#6f385461)', bg: 'url(https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/start_v1/shadows.webp) right 46% / 148% auto no-repeat, url(https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/start_v1/stage.webp) center / cover no-repeat', open: () => win.AureliaControlCenter?.launchGameApp?.('raw') },
        // 沒有走得進去的場景、點了直接開面板的（後院、研討白板、房產手帳）放日常，不放地點；開法照 LobbyPlaces 那一列，ready 沒過不給死鈕
        { id: 'garden', place: 'garden', name: 'LUNA 苗圃', icon: 'fa-seedling', card: 'linear-gradient(110deg,#2f4a2cf0 25%,#4f7a3a5c)', bg: 'url(https://raw.githubusercontent.com/nancywang3641/sound-files/main/farm/farm_base_v2_svg.svg) center / cover no-repeat' },
        { id: 'sn32', place: 'sn32', name: 'SN 32 樓', icon: 'fa-building', card: 'linear-gradient(110deg,#263a5cf0 25%,#3d5c8a5c)', bg: 'url(https://raw.githubusercontent.com/nancywang3641/sound-files/main/lobby_pv_bg_sn32_v1.jpg) center / cover no-repeat' },
        { id: 'estate', name: '房產', icon: 'fa-house-user', card: 'linear-gradient(110deg,#5a3f2cf0 25%,#8a62405c)', bg: 'url(https://raw.githubusercontent.com/nancywang3641/sound-files/main/lobby_pv_bg_myhome_v1.jpg) center / cover no-repeat', ready: () => !!win.OS_LANDLORD_BOOK?.open && win.OS_LANDLORD_ROOM?.homeBuilt?.() !== false, open: () => (win.OS_LANDLORD_ROOM?.goEstate ? win.OS_LANDLORD_ROOM.goEstate() : win.OS_LANDLORD_BOOK.open()) },   // 蓋了公寓＝傳到 1 樓順手開手帳（os_landlord_room.js 的 goEstate）
        { id: 'jobs', name: 'ID', icon: 'fa-id-card' },
    ];
    const in404 = () => !!win.VoidTerminal?.get404State?.().active;
    // 地點＝lobby_places.js 的地點清單（有場景能走進去的、或 chip 那種直接開面板的）；404 也是其中一個
    // 我的家：沒有 scene 也沒有 chip（開法是發 lstage-open-myhome：買了房進積木預設房、還沒買帶到城市那塊空地），照地點清單的順序補進來
    const DAILY_PL = () => ITEMS.map(i => i.place).filter(Boolean);
    function flatView() { return !!left?.querySelector(':scope > .lb-pv'); }
    function places() {
        const LP = win.LobbyPlaces;
        if (flatView()) {
            // 立繪沒有廣場的門。日常取消的面板仍可由原本的地點清單進入。
            const daily = chosen();
            return LP.flatPlaces().filter(p => !DAILY_PL().includes(p.id) || !daily.includes(p.id));
        }
        const L = LP?.list?.() || [], home = LP?.get?.('myhome'), daily = DAILY_PL();
        const ok = L.filter(p => (p.scene || p.chip) && !daily.includes(p.id));
        if (home && !ok.includes(home)) { const at = (LP.PLACES || []).indexOf(home), i = ok.findIndex(p => (LP.PLACES || []).indexOf(p) > at); ok.splice(i < 0 ? ok.length : i, 0, home); }
        return ok;
    }
    // 日常卡：place 那種照 LobbyPlaces 那一列開（ready 沒過＝模組沒載入，不出卡）
    const itemOpen = (i) => i.open || (() => win.LobbyPlaces?.get?.(i.place)?.open?.());
    const itemReady = (i) => { if (i.ready) { try { return !!i.ready(); } catch (e) { return false; } } if (!i.place) return true; try { const p = win.LobbyPlaces?.get?.(i.place); return !!p && (!p.ready || p.ready()); } catch (e) { return false; } };
    const plSig = () => places().map(p => p.id).join(',') + '|' + (win.OS_LANDLORD_ROOM?.homeBuilt?.() !== false);   // 買了房才有「房產」卡：有沒有家也算進去，下次展開重排
    let _plSig = '';
    function hereScene() { return in404() ? 'room404' : (win.LobbyStage?._S?.scene || ''); }
    // 移動：進 404 走 enter404Room、從 404 出去走 restoreLobby（各自的轉場和換皮），其他照舞台換場；沒有場景的直接開它的面板
    function travel(p) {
        if (win.LobbyIntro?.canTravel && !win.LobbyIntro.canTravel(p)) return;   // 新玩家序章演到一半：只能去那段要去的地方（lobby_intro.js）
        if (flatView()) {
            if (p.id !== win.LobbyPlaces.currentId()) win.LobbyPlaces.openView(p.id);
            return;
        }
        if (!p.scene) { p.open?.(); return; }
        const VT = win.VoidTerminal, cur = hereScene();
        if (p.scene === cur && win.LobbyIsle?.inside?.(p.scene) !== false) return;   // 場景還算那一間、人其實走到外面路上了：照樣送回去
        if (p.scene === 'room404') { VT?.enter404Room?.({ intro: '' }); return; }
        if (cur === 'room404') { VT?.restoreLobby?.(p.scene); return; }
        win.LobbyStage?._b?.goScene?.(p.scene, null, 'door');
    }
    const plName = (p) => p.id === 'room404' ? '404號房' : p.name;
    // 展開時標「在這裡」、縮圖第一次展開才抓（LobbyPlaces.thumb 縮成小圖、抓過的留著）
    function paintPlaces() {
        if (!wrist) return;
        const flat = flatView(), cur = flat ? win.LobbyPlaces.currentId() : hereScene();
        const list = places();
        wrist.querySelectorAll('[data-pl]').forEach(b => {
            const p = list.find(x => x.id === b.dataset.pl); if (!p) return;
            b.classList.toggle('is-here', flat ? p.id === cur : !!p.scene && p.scene === cur);
            const ic = b.querySelector('i');
            if (p.bg && !ic.dataset.pic && win.LobbyPlaces?.thumb) {
                ic.dataset.pic = '1';
                win.LobbyPlaces.thumb(p.bg).then(u => { if (u) { ic.style.setProperty('--pic', 'url("' + u + '")'); ic.classList.add('has-pic'); } }).catch(() => {});
            }
        });
    }
    const ART = '<svg viewBox="0 0 100 94" aria-hidden="true"><defs><linearGradient id="lw-metal" x2=".9" y2=".5"><stop stop-color="#93816b"/><stop offset=".19" stop-color="#fff6dc"/><stop offset=".53" stop-color="#fefdfb"/><stop offset=".86" stop-color="#c7d6e0"/><stop offset="1" stop-color="#8591a1"/></linearGradient><radialGradient id="lw-glass" fx=".28" fy=".1"><stop stop-color="#5992a7"/><stop offset=".68" stop-color="#23364e"/><stop offset="1" stop-color="#0c223a"/></radialGradient><radialGradient id="lw-light"><stop stop-color="#8fffff"/><stop offset="1" stop-color="#98edff" stop-opacity="0"/></radialGradient><linearGradient id="lw-blk" x2=".9" y2=".5"><stop stop-color="#050807"/><stop offset=".22" stop-color="#3a423e"/><stop offset=".5" stop-color="#121614"/><stop offset=".8" stop-color="#2c3430"/><stop offset="1" stop-color="#040605"/></linearGradient><radialGradient id="lw-glass4" fx=".3" fy=".2"><stop stop-color="#0f4a1e"/><stop offset=".7" stop-color="#03160a"/><stop offset="1" stop-color="#010803"/></radialGradient><radialGradient id="lw-light4"><stop stop-color="#00ff41" stop-opacity=".55"/><stop offset="1" stop-color="#00ff41" stop-opacity="0"/></radialGradient><radialGradient id="lw-iris" fx=".5" fy=".45"><stop stop-color="#eaff6a"/><stop offset=".55" stop-color="#5dff5a"/><stop offset="1" stop-color="#0d9b33"/></radialGradient></defs><g class="lw-rain"><g class="lw-col"><text y="0">1</text><text y="9">ｱ</text><text y="18">0</text><text y="27">ﾈ</text></g><g class="lw-col"><text y="0">0</text><text y="9">ｺ</text><text y="18">1</text><text y="27">4</text></g><g class="lw-col"><text y="0">ﾈ</text><text y="9">0</text><text y="18">ｱ</text><text y="27">1</text></g><g class="lw-col"><text y="0">4</text><text y="9">ﾁ</text><text y="18">0</text><text y="27">ｦ</text></g><g class="lw-col"><text y="0">1</text><text y="9">ｦ</text><text y="18">0</text><text y="27">ﾂ</text></g><g class="lw-col"><text y="0">ｱ</text><text y="9">0</text><text y="18">4</text><text y="27">ﾈ</text></g></g><g transform="rotate(-24 50 46)"><ellipse class="lw-sh" cx="50" cy="42" rx="41" ry="27" fill="none" stroke="#53483f" stroke-width="10"/><ellipse class="lw-ms" cx="50" cy="37" rx="41" ry="25" fill="none" stroke="url(#lw-metal)" stroke-width="7"/><path class="lw-mf" d="M6 35Q10 58 50 58Q90 58 94 35V52C91 91 10 91 6 52Z" fill="url(#lw-metal)" stroke="#fcf1d7" stroke-width="1.5"/><path class="lw-c1" d="M8 49Q14 69 50 69T92 49" fill="none" stroke="#ad8549" stroke-width="3"/><path class="lw-c2" d="M10 48Q15 66 50 66T90 48" fill="none" stroke="#fffff3" stroke-width="2"/></g><circle class="lw-halo" cx="51" cy="57" r="55" fill="url(#lw-light)"/><circle class="lw-mf" cx="51" cy="57" r="25" fill="url(#lw-metal)" stroke="#fff5da" stroke-width="2"/><circle class="lw-gl" cx="51" cy="57" r="21" fill="url(#lw-glass)" stroke="#ba945c" stroke-width="2"/><circle class="lw-pulse" cx="51" cy="57" r="17" fill="none" stroke="#96efff" stroke-dasharray="36 6 4 8" stroke-width="1.6"/><g transform="rotate(-24 51 57)"><g class="lw-star"><path d="M51 44 Q53 55 62 57Q53 59 51 70Q49 59 40 57Q49 55 51 44" fill="#fff7d6"/><circle cx="60" cy="48" r="2" fill="white"/></g><g class="lw-cat"><path d="M37 57Q51 44 65 57Q51 70 37 57Z" fill="url(#lw-iris)"/><path d="M51 46.5Q54.6 57 51 67.5Q47.4 57 51 46.5Z" fill="#020a04"/><circle cx="55.5" cy="52.5" r="1.6" fill="#f4ffe9"/></g></g><g class="lw-frags"><path class="lw-frag" d="M0 0L5 1L2 5Z"/><path class="lw-frag" d="M0 0L4 0L4 4L0 4Z"/><path class="lw-frag" d="M0 0L6 2L1 4Z"/><path class="lw-frag" d="M0 0L3 0L3 3L0 3Z"/><path class="lw-frag" d="M0 0L5 3L0 5Z"/></g></svg>';
    // 展開的螢幕（阿洛 Daily/Arc.html 小樣的排法）：電腦＝往兩邊翻開的雙頁平板（兩片直角圓邊＋中間轉軸），從手環投影出來；
    //   手機只能直拿＝一支直的手機螢幕從手環往上投出來。左頁（手機是上半）日常，右頁（下半）地點，最底下世界頻道那條。
    const fa = (ic) => '<i class="fa-solid ' + ic + '" aria-hidden="true"></i>';
    const PHONE = matchMedia('(max-width:760px)');
    let left = null, wrist = null, opened = false;

    const esc = (t) => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    // 挑過日常之後才新加的日常（例：後院、白板）照樣出現：KNOWN_KEY 記挑的那時候有哪幾個，沒記過的算新的、預設放上
    const KNOWN_KEY = 'aurelia_wrist_daily_known';
    function chosen() {
        try {
            const a = JSON.parse(localStorage.getItem(DAILY_KEY) || 'null');
            if (Array.isArray(a)) {
                let known; try { known = JSON.parse(localStorage.getItem(KNOWN_KEY) || 'null'); } catch (e) {}
                if (!Array.isArray(known)) known = ['raw'];
                return ITEMS.map(i => i.id).filter(k => a.includes(k) || !known.includes(k));
            }
        } catch (e) {}
        return ITEMS.map(i => i.id);
    }
    function feedLog() { try { const a = JSON.parse(localStorage.getItem(FEED_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
    const sig = (e) => e ? (e.tag || '') + '|' + (e.text || '') : '';
    function unread() { const log = feedLog(); return !!log.length && sig(log[log.length - 1]) !== (localStorage.getItem(SEEN_KEY) || ''); }
    function markRead() { const log = feedLog(); if (log.length) win.AUI.lsSet(SEEN_KEY, sig(log[log.length - 1]), '世界頻道看到哪一條'); feed(); }

    function btn(cls, html, label, act) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = cls; b.innerHTML = html;
        if (label) { b.title = label; b.setAttribute('aria-label', label); }
        b.addEventListener('click', (e) => { e.stopPropagation(); act(); });
        return b;
    }
    function go(fn) { setOpen(false); try { fn(); } catch (e) { console.warn('[LobbyWrist] 開不了', e); } }

    // 地點、成就和狀態共用第一頁；滑到手機時不卸載，保留子頁和捲動位置。
    let book = null, state = null, careers = null, activeSheet = null;
    function refreshAchievements() {
        dockSync();
        if (opened && book && activeSheet === book) book.refresh();
    }
    // 所有右頁共用同一個取消範圍，換分頁、換整頁都會接手上一段。
    function turn(direction, load) {
        const box = pageHost().querySelector('.lw-box');
        const visible = () => page === 2 ? box.querySelector('.lw-pg2') : box.querySelector('.lw-pg1 > .lw-in:not([hidden])');
        return win.PxBase.pageFx(box, {
            direction, load, source: visible, target: visible, omit: '.lw-hbs, .lw-x',
            surface: '.lw-av, .lw-detail', title: '.lw-hd .pxb-ttl',
            main: '.lw-id, .lw-identity, .ps-sync-info, .wbm-state, .lw-cats, .lw-ach-text, .avs-tabs, .avs-l2-bar, .lw-daily',
            rows: '.lw-books, .lw-board, .lw-opening, .lw-bio, .lw-look, .ps-card, .ps-message, .ps-add-btn, '
                + '.wbm-sec-t, .wbm-row, .wbm-empty, .wbm-search, .lw-tally, .lw-square, .lw-empty, .achv2-tk-foot, '
                + '.avs-st > *, .avs-mem > *, .avs-view.active:not(#avs-view-state,#avs-view-memory), .lw-row2, .lw-pb, .lw-talk'
        });
    }
    function stopTurn() {
        const box = pageHost()?.querySelector('.lw-box');
        if (box) win.PxBase.cancelPageFx(box);
    }
    function rightSheet(button, head, x, cls, en, zh, content) {
        const host = pageHost();
        const places = host.querySelector('.lw-pg1 > .lw-in');
        const pageEl = document.createElement('section');
        pageEl.className = 'lw-in lw-sheet ' + cls;
        pageEl.hidden = true;
        pageEl.innerHTML = head(en, zh, '<span class="lw-hbs"><button type="button" class="lw-hb lw-back ' + cls + '-back" aria-label="返回">←</button>' + x + '</span>') + content;
        places.after(pageEl);
        const back = pageEl.querySelector('.lw-back');
        pageEl.querySelector('.lw-x').onclick = () => setOpen(false);

        function select(on) {
            button.classList.toggle('is-main', on);
            button.setAttribute('aria-pressed', String(on));
            pageEl.hidden = !on;
            if (!on) sheet.leave?.();
        }
        function toggle() {
            closeChannel();
            const on = activeSheet !== sheet;
            return turn(on ? 'forward' : 'back', () => switchSheet(on));
        }
        function switchSheet(on) {
            activeSheet?.select(false);
            activeSheet = on ? sheet : null;
            places.hidden = on;
            if (page !== 1) setPage(1);
            const ear = host.querySelector('.lw-sw1');
            if (ear) {
                ear.title = on ? zh : (PHONE.matches ? '手環' : '地點');
                ear.textContent = ear.title.slice(0, 2);
                ear.setAttribute('aria-label', '換回' + ear.title);
            }
            if (on) select(true);
            const ready = on && sheet.refresh();
            (on ? back : button).focus({ preventScroll: true });
            return ready;
        }
        const sheet = { pageEl, back, select, toggle };
        return sheet;
    }

    function jobsPage(button, head, x, ttl) {
        const sheet = rightSheet(button, head, x, 'lw-jobs', 'Identity', 'ID', `
            <div class="lw-certificate">
                <article class="lw-id" aria-label="城市身分證">
                    <div class="lw-document">
                        <div class="lw-print" aria-hidden="true">
                            <svg viewBox="0 0 310 150" preserveAspectRatio="none"></svg>
                            <svg viewBox="-65 -65 130 130" class="lw-seal"></svg>
                        </div>
                        <div class="lw-identifier">${fa('fa-city')}<b>城市身分證</b><span>AUREALIS CORE</span>${fa('fa-wifi')}</div>
                        <div class="lw-photo"></div>
                        <div class="lw-details">
                            <strong></strong><span class="lw-grade">普通市民</span>
                            <span class="lw-number">ID <b></b></span><div class="lw-bars" aria-hidden="true"></div>
                        </div>
                    </div>
                    <footer class="lw-tools">
                        <button type="button" class="lw-choose"><span class="lw-avatar"></span>切換人設${fa('fa-chevron-down')}</button>
                        <button type="button" class="lw-edit">${fa('fa-pen')}編輯人設</button>
                    </footer>
                </article>
                <button type="button" class="lw-books" hidden>${fa('fa-book')}這段故事掛的世界書${fa('fa-chevron-right')}</button>
                <div class="lw-board"><b>招聘板</b><span></span><small></small></div>
                <div class="lw-openings" aria-label="招聘單">
                    <article class="lw-opening lw-cafe">
                        <div class="lw-badge-icon">${fa('fa-mug-hot')}</div>
                        <div class="lw-vacancy"><b>視差書咖</b><span>代理店長</span></div>
                        <button type="button" class="pxb-btn is-main lw-apply-cafe" disabled>應徵</button>
                    </article>
                    <article class="lw-opening">
                        <div class="lw-badge-icon">${fa('fa-star')}</div>
                        <div class="lw-vacancy"><b>VGB 素顏企劃</b><span>經紀人（正式員工）</span></div>
                        <button type="button" class="pxb-btn is-main lw-apply" data-job="raw" disabled>應徵</button>
                    </article>
                    <article class="lw-opening lw-police">
                        <div class="lw-badge-icon">${fa('fa-shield-halved')}</div>
                        <div class="lw-vacancy"><b>奧瑞亞市警 F 區分局</b><span>刑事調查科招募</span></div>
                        <button type="button" class="pxb-btn is-main lw-apply" data-job="inv" disabled>應徵</button>
                    </article>
                </div>
            </div>
            <div class="lw-persona" hidden></div>`);
        const root = sheet.pageEl, q = sel => root.querySelector(sel);
        const doc = root.ownerDocument, host = q('.lw-persona'), id = q('.lw-certificate');
        const P = win.OS_PERSONA;
        const openings = q('.lw-openings'), summary = q('.lw-board small');
        const apply = [...openings.querySelectorAll('.lw-apply')];
        // 書咖不開另一條線、不看角色卡：走去書咖找瀅瀅，接手那一幕在櫃檯窗裡（os_cafe_lease.js）
        const cafeBtn = openings.querySelector('.lw-apply-cafe');
        cafeBtn.onclick = () => go(() => { const at = hereScene(), menu = () => win.LobbyIsle.host.menu(); if (at === 'cafe') return menu(); travel({ scene: 'cafe' }); setTimeout(menu, at === 'room404' ? 2600 : 500); });   // 404 出來要先演完碎掉再出現
        async function paintCafe() {
            let by = null; try { by = win.OS_CAFE_LEASE && win.LobbyIsle?.on ? await win.OS_CAFE_LEASE.current() : undefined; } catch (e) { by = undefined; }
            cafeBtn.disabled = !by; cafeBtn.classList.toggle('is-main', !!by);
            cafeBtn.textContent = by === null ? '在職中' : by && by.why !== 'start' ? '回任' : '應徵';
            cafeBtn.setAttribute('aria-label', cafeBtn.textContent + ' 視差書咖');
        }
        const canApply = () => win.AURELIA_WORLDGATE?.status?.()?.ours === true;
        const [waves, seal] = root.querySelectorAll('.lw-print svg');
        for (let i = 0; i < 25; i++) {
            const wave = doc.createElementNS(waves.namespaceURI, 'path');
            wave.setAttribute('d', `M -5 ${123+i*2} C 112 ${35+i*6} 140 ${233-i*1.7} 319 ${43+i*3}`);
            waves.append(wave);
            const arc = doc.createElementNS(seal.namespaceURI, 'ellipse');
            arc.setAttribute('rx', 27);
            arc.setAttribute('ry', 61);
            arc.setAttribute('transform', 'rotate(' + (7.2*i) + ')');
            seal.append(arc);
        }

        root.addEventListener('ps-edit-turn', e => turn(e.detail.direction, e.detail.change));
        const editor = `<div class="ps-edit lw-editor" id="ps-modal">
            ${head('Edit persona', '編輯人設', `<span class="lw-hbs">
                <button class="lw-hb" id="ps-btn-cancel" type="button" aria-label="返回">${fa('fa-arrow-left')}</button>
                <button class="pxb-btn is-main" id="ps-btn-save" type="button">儲存</button>
            </span>`)}
            <div class="lw-fields">
                <div class="lw-identity">
                    <button type="button" class="lw-camera" id="ps-av-upload" aria-label="換頭像" title="換頭像">
                        ${fa('fa-user')}<img id="ps-av-preview" alt="" hidden>${fa('fa-camera')}
                    </button>
                    <label>名稱<input id="ps-f-name" type="text" autocomplete="off"></label>
                    <button class="lw-hb lw-link" type="button" aria-label="頭像網址與清除" title="頭像網址與清除" aria-expanded="false">${fa('fa-ellipsis')}</button>
                </div>
                <div class="lw-url" hidden>
                    <input id="ps-f-avatar" type="text" aria-label="頭像網址" placeholder="貼圖片網址">
                    <button class="pxb-btn" id="ps-av-clear" type="button">清除</button>
                </div>
                <label class="lw-bio">描述<textarea id="ps-f-desc" rows="2"></textarea></label>
                <div class="lw-look">
                    <div class="lw-figure"></div>
                    <div><b>大廳小人</b><p>只換這張身分證的小人。</p>
                        <button class="pxb-btn lw-shop" type="button">${fa('fa-shirt')}造型店</button>
                    </div>
                </div>
            </div>
        </div>`;
        // 手環與原手機共用編輯、取消和儲存流程。清單鉛筆可以指向非現用人設。
        root.addEventListener('ps-edit-open', ({ target, detail: eventData }) => {
            const { id, local } = eventData;
            const get = sel => target.querySelector(sel);
            const more = get('.lw-link'), url = get('.lw-url');
            more.hidden = !local;
            url.hidden = true;
            more.setAttribute('aria-expanded', 'false');
            more.onclick = () => {
                url.hidden = !url.hidden;
                more.setAttribute('aria-expanded', String(!url.hidden));
            };
            get('.pxb-ttl small').textContent = id ? 'Edit persona' : 'New persona';
            get('.lw-look').hidden = !id;
            if (!id) return;
            const figure = doc.createElement('div');
            figure.className = 'lw-figure';
            get('.lw-figure').replaceWith(figure);
            figure.innerHTML = win.AureliaSeek.html('tiny');
            const paint = async () => {
                const look = await win.LobbyStage.playerLook(id);
                if (!figure.isConnected) return;
                const img = doc.createElement('img');
                img.alt = '大廳小人';
                img.classList.toggle('lw-walk', !!look.sheet);
                win.LobbyStage._b.sfRetry(img);
                img.src = look.sheet || look.src;
                figure.replaceChildren(img);
            };
            const shop = () => win.LobbyStyleShop.open({ personaId: id, onWear: paint });
            get('.lw-shop').onclick = shop;
            eventData.ready = paint();
        });
        let photo = 0, check = 0, tab = '';
        async function paintID() {
            const ticket = ++photo, p = P.getCurrent();
            q('.lw-details strong').textContent = p.name;
            q('.lw-details').title = p.desc || p.name;
            q('.lw-number b').textContent = p.id;
            q('.lw-books').hidden = !P.hasWorldbooks();
            const face = q('.lw-avatar');
            face.innerHTML = fa('fa-user');
            if (p.avatar) {
                const avatar = doc.createElement('img');
                avatar.alt = '';
                avatar.src = p.avatar;
                face.append(avatar);
            }
            // 舞台同一份原圖。走路圖取第一列中央的正面靜止格。
            const look = await win.LobbyStage.playerLook();
            if (ticket !== photo) return;
            const img = doc.createElement('img');
            img.alt = p.name + '的小人證件照';
            img.classList.toggle('lw-walk', !!look.sheet);
            win.LobbyStage._b.sfRetry(img);
            img.src = look.sheet || look.src;
            q('.lw-photo').replaceChildren(img);
        }
        async function jobs() {
            const ticket = ++check;
            for (const b of apply) b.disabled = true;
            paintCafe();
            const can = canApply();
            for (const b of apply) b.closest('.lw-opening').hidden = !can;
            if (!can) {
                summary.innerHTML = fa('fa-lock') + ' 其他職缺需使用奧瑞亞角色卡';
                return refreshDaily();
            }
            summary.textContent = (apply.length + 1) + ' 份職缺';
            const line = await refreshDaily();
            if (ticket !== check) return;
            for (const b of apply) {
                const hired = line === b.dataset.job;
                b.disabled = !line || hired;
                b.classList.toggle('is-main', !hired);
                b.textContent = hired ? '在職中' : '應徵';
                b.setAttribute('aria-label', b.textContent + ' ' + b.previousElementSibling.textContent);
            }
        }
        function show(next) {
            return turn(next ? 'forward' : 'back', signal => paint(next, signal));
        }
        function paint(next, signal) {
            tab = next;
            id.hidden = !!tab;
            host.hidden = !tab;
            const title = tab === 'wb' ? ['世界書', 'Worldbooks'] : tab ? ['關於我', 'Persona'] : ['ID', 'Identity'];
            const header = q('.lw-hd'), controls = q('.lw-hbs');
            header.innerHTML = ttl(...title);
            header.append(controls);
            sheet.back.innerHTML = fa('fa-arrow-left');
            controls.querySelector('.lw-x').innerHTML = fa('fa-xmark');
            if (tab) return P.launch(host, tab, editor, signal);
            return Promise.all([paintID(), jobs()]);
        }
        q('.lw-choose').onclick = () => show('me');
        q('.lw-books').onclick = () => show('wb');
        q('.lw-edit').onclick = () => {
            P.launch(host, 'me', editor);
            P.openEditModal(P.getCurrent().id);
        };
        host.addEventListener('ps-selected', () => {
            if (activeSheet === sheet && tab === 'me') show('');
        });
        sheet.back.onclick = () => tab ? show('') : sheet.toggle();
        for (const b of apply) b.onclick = async () => {
            for (const a of apply) a.disabled = true;
            try {
                const line = await currentLine();
                if (!line || line === b.dataset.job || !canApply()) return;
                if (b.dataset.job === 'raw') await win.OS_LINES.rawEntry('raw');
                else await win.OS_LINES.invEntry();
            } finally {
                if (opened && activeSheet === sheet) jobs();
                else if (opened) refreshDaily();
            }
        };
        function onPersona({ detail }) {
            // 換人由舞台套用新造型後通知，只有原人設改名或換頭像要單獨重讀。
            if (detail.id === detail.previous) paintID();
        }
        sheet.refresh = () => {
            win.addEventListener('aurelia-persona-change', onPersona);
            win.addEventListener('lstage-player-skin', paintID);
            return paint('');
        };
        sheet.resume = () => {
            if (tab) return P.onShow();
            return Promise.all([paintID(), jobs()]);
        };
        sheet.leave = () => {
            win.removeEventListener('aurelia-persona-change', onPersona);
            win.removeEventListener('lstage-player-skin', paintID);
            photo++;
            check++;
        };
        return sheet;
    }


    function statePage(button, head, x) {
        const sheet = rightSheet(button, head, x, 'lw-file', 'STATUS FILE', '狀態檔案',
            '<div class="lw-av"></div>');
        const host = sheet.pageEl.querySelector('.lw-av');
        host.addEventListener('avs-turn', e => turn(e.detail.direction, e.detail.change));
        host.addEventListener('avs-replaced', () => {
            if (opened && page === 1) setOpen(false);
        });
        sheet.refresh = async () => {
            // 手機若也停在工坊，交還單例時順便退回桌面，避免再翻過去只剩空殼。
            if (pageHost().querySelector('.lw-pg2 #aps-app-body .avs-container')) win.VoidPhoneShell.home(true);
            try {
                await win.OS_AVS.launch(host, { embedded: true });
            } catch (e) {
                console.warn('[LobbyWrist] 讀取狀態失敗', e);
                host.textContent = '無法載入狀態檔案，請返回後重試。';
            }
        };
        sheet.leave = () => win.OS_AVS?.release(host);
        sheet.resume = () => {
            if (!host.querySelector('.avs-container')) return sheet.refresh();
        };
        sheet.back.onclick = () => {
            const back = host.querySelector('.avs-l2-full .avs-l2-back');
            if (back) back.click();
            else sheet.toggle();
        };
        return sheet;
    }

    function achievementPage(button, head, x) {
        const panel = (window.VoidPanels || win.VoidPanels).achievements;
        const records = () => win.OS_ACHIEVEMENT?.getAll() || [];
        const sheet = rightSheet(button, head, x, 'lw-book', 'ACHIEVEMENTS', '成就',
            '<div class="lw-collection"><div class="pxb-tabs lw-cats"></div>'
            + '<div class="lw-tally"><span></span><span></span></div>'
            + '<div class="lw-badges"></div></div><div class="lw-detail" hidden></div>');
        const { pageEl, back } = sheet;
        const collection = pageEl.querySelector('.lw-collection');
        const detail = pageEl.querySelector('.lw-detail');
        const tabs = pageEl.querySelector('.lw-cats');
        const grid = pageEl.querySelector('.lw-badges');
        const tally = pageEl.querySelector('.lw-tally');
        const labels = new Map();
        const tiles = new WeakMap();
        let category = 'all', selection = null, offset = 0;

        // 大窗的分頁提供分類鍵與顯示名稱，手環有自己的選取狀態。
        document.querySelectorAll('#achv2-tabs [data-cat]').forEach(original => {
            const tab = original.cloneNode(true);
            const key = tab.dataset.cat;
            labels.set(key, tab.textContent.trim());
            tab.className = 'pxb-tab';
            tab.removeAttribute('role');
            tab.onclick = () => {
                if (category === key) return;
                turn('forward', () => {
                    category = key;
                    refresh();
                    grid.scrollTop = 0;
                });
            };
            tabs.appendChild(tab);
        });

        // 每個名字固定同一組朝向、上下層轉角和俯角。
        function pose(name) {
            let h = 2166136261;
            for (const c of name) h = Math.imul(16777619, h ^ c.codePointAt(0));
            h >>>= 0;
            return [(h % 360) * Math.PI / 180, ((h >>> 5) % 100 / 100 + .23) * (h & 1 ? 1 : -1),
                -((h >>> 12) % 113 / 100 + .17) * (h & 2 ? 1 : -1), .25 + ((h >>> 20) % 69) / 100];
        }

        function cubeCanvas() {
            const cv = window.LobbyCube.makeCube({ h: 192 });
            // 序章以角色身高定尺寸；票面則由容器定尺寸。
            cv.removeAttribute('style');
            cv.className = 'lw-cube';
            cv.setAttribute('aria-hidden', 'true');
            return cv;
        }

        // 只畫進入視窗的卡片。共用一塊離屏畫布，快照跟著票券節點回收。
        let scratch, moving, stills, visible, frame = 0, target, angles;
        function paintStills(entries) {
            for (const { target: img, isIntersecting } of entries) {
                if (!isIntersecting || img.src || !grid.contains(img)) continue;
                stills.unobserve(img);
                scratch ||= cubeCanvas();
                const name = img.closest('.lw-square').querySelector('.lw-square-name').textContent;
                window.LobbyCube.drawCube(scratch, ...pose(name));
                img.src = scratch.toDataURL();
            }
        }

        // 動畫只借用一塊畫布；離開卡片便露出原來的快照。
        function animateVisible(entries) {
            for (const entry of entries) {
                if (entry.target !== target) continue;
                cancelAnimationFrame(frame);
                if (!entry.isIntersecting) continue;
                const [spin, top, bottom, pitch] = angles;
                const start = performance.now();
                let last = -Infinity;
                function turn(now) {
                    if (!target?.isConnected) return;
                    if (now - last >= 1000 / 30) {
                        const t = (now - start) / 1000;
                        window.LobbyCube.drawCube(moving, spin + t, top + .7 * t, bottom - .7 * t, pitch);
                        last = now;
                    }
                    frame = requestAnimationFrame(turn);
                }
                frame = requestAnimationFrame(turn);
            }
        }
        function stop() {
            if (!target) return;
            visible.disconnect();
            cancelAnimationFrame(frame);
            moving?.remove();
            target = null;
        }
        function spinAt(slot, a) {
            if (!slot || !opened || page !== 1 || pageEl.hidden || target === slot) return;
            stop();
            target = slot;
            angles = pose(a.name || '未命名成就');
            moving ||= cubeCanvas();
            slot.append(moving);
            visible ||= new IntersectionObserver(animateVisible);
            visible.observe(slot);
        }
        function pause() {
            stop();
            stills?.disconnect();
        }
        function resume() {
            if (!opened || page !== 1 || pageEl.hidden) return;
            if (selection) {
                const slot = detail.querySelector('.lw-detail-cube');
                if (!slot) return;
                const a = records().find(item => item.id === selection);
                if (a) spinAt(slot, a);
            } else {
                for (const img of grid.querySelectorAll('.lw-square-cube > img:not([src])')) {
                    stills ||= new IntersectionObserver(paintStills, { root: grid });
                    stills.observe(img);
                }
            }
        }

        function tile(a) {
            let el = tiles.get(a);
            if (!el || el.dataset.skin !== panel.skin(a) || el.classList.contains('redeemed') !== !!a.redeemed) {
                const oldImage = el?.querySelector('.lw-square-cube > img')?.src;
                el = panel.render(a, 'square');
                const slot = el.querySelector('.lw-square-cube');
                if (slot) {
                    if (oldImage) slot.querySelector('img').src = oldImage;
                    el.onpointerenter = e => {
                        if (e.pointerType !== 'touch' && !selection) spinAt(slot, a);
                    };
                    el.onpointerleave = () => { if (target === slot) stop(); };
                }
                el.onclick = () => {
                    offset = grid.scrollTop;
                    turn('forward', () => {
                        selection = a.id;
                        showDetail(a);
                        back.focus({ preventScroll: true });
                    });
                };
                tiles.set(a, el);
            }
            return el;
        }

        function showDetail(a) {
            pause();
            back.title = '返回成就清單';
            back.setAttribute('aria-label', back.title);
            collection.hidden = true;
            detail.hidden = false;
            detail.classList.toggle('redeemed', !!a.redeemed);
            detail.innerHTML = '<div class="lw-ach-text"><small></small><h3></h3><p></p><blockquote></blockquote></div>'
                + '<div class="lw-ach-result" role="status"></div>';
            const text = detail.querySelector('.lw-ach-text');
            const mark = panel.mark(panel.catOf(a), panel.skin(a), 'detail');
            text.prepend(mark);
            if (mark.classList.contains('lw-detail-cube')) spinAt(mark, a);
            text.querySelector('small').textContent = panel.sourceName(a) + ' · ' + labels.get(panel.catOf(a))
                + (win.OS_ACHIEVEMENT.isLocked(a) ? ' · 未解鎖' : ' · 已解鎖');
            text.querySelector('h3').textContent = a.name || '未命名成就';
            text.querySelector('p').textContent = a.desc || '';
            text.querySelector('blockquote').textContent = a.redeemed ? a.comment || '' : '';
            // 成功時原模組會刷新點數和評語；失敗時把原因留在同一枚徽章上。
            detail.append(panel.foot(a, (msg, ok) => {
                if (!ok && selection === a.id) detail.querySelector('.lw-ach-result').textContent = msg;
            }));
        }

        function refresh(animate = false) {
            const all = records();
            const current = selection && all.find(a => a.id === selection);
            if (current) { showDetail(current); return; }
            if (!detail.hidden) stop();
            selection = null;
            back.title = PHONE.matches ? '返回手環' : '返回前往地點';
            back.setAttribute('aria-label', back.title);
            detail.hidden = true;
            collection.hidden = false;
            for (const tab of tabs.querySelectorAll('[data-cat]')) {
                const active = category === tab.dataset.cat;
                tab.classList.toggle('is-on', active);
                tab.setAttribute('aria-pressed', String(active));
            }
            win.PxBase?.tabsPlace(tabs, animate);
            const rows = panel.rows(all, category);
            tally.firstElementChild.textContent = '收藏 ' + rows.length;
            tally.lastElementChild.textContent = '待兌換 ' + rows.filter(win.OS_ACHIEVEMENT.isPending).length;
            if (!rows.length) {
                pause();
                grid.innerHTML = '<p class="lw-empty">還沒有解鎖這一類的成就</p>';
                return;
            }
            // getAll 回傳同一批記錄的淺拷貝；領取後順序可能改變，只移動既有節點。
            const nodes = rows.map(tile);
            if (grid.childElementCount !== nodes.length || nodes.some((el, i) => grid.children[i] !== el)) {
                pause();
                grid.replaceChildren(...nodes);
            }
            resume();
        }

        sheet.refresh = refresh;
        sheet.pause = pause;
        sheet.resume = resume;
        sheet.leave = () => { pause(); selection = null; };
        back.onclick = () => {
            if (!selection) { sheet.toggle(); return; }
            const a = records().find(item => item.id === selection);
            turn('back', () => {
                selection = null;
                refresh();
                grid.scrollTop = offset;
                tiles.get(a)?.focus({ preventScroll: true });
            });
        };
        return sheet;
    }

    async function currentLine() {
        try { return await win.OS_LINES?.current?.(); } catch { return null; }
    }
    // 網頁版第一次通知可能在 os_persona.js 公開 API 之前，等這支腳本跑完再讀。
    const personaChanged = () => queueMicrotask(refreshIdLabel);
    function refreshIdLabel() {
        const card = wrist?.querySelector('.lw-daily [data-k="jobs"]');
        if (!card) return;
        // 酒館先建舞台、再載手機。只讓 ID 卡等人設，不阻斷家具和人物的掛載。
        card.disabled = !win.OS_PERSONA;
        if (card.disabled) return;
        const name = win.OS_PERSONA.getCurrent().name;
        card.querySelector('.lw-id-name').textContent = name;
        card.title = name + ' · ID';
        card.setAttribute('aria-label', card.title);
    }
    function dailyCard(i) {
        const b = btn('lw-act', fa(i.icon) + '<span>' + esc(i.name) + '</span>', i.name, () => go(itemOpen(i)));
        b.dataset.k = i.id; b.style.setProperty('--card', i.card); if (i.bg) b.style.setProperty('--pic', i.bg);   // 卡片底是那個地方的圖＋一層色（照 Arc 小樣；素顏企劃＝選團那頁的剪影疊舞台）
        return b;
    }
    function emptyDaily(daily) {
        daily.innerHTML = '<p class="lw-none">還沒放日常，按右上的筆挑</p>';
    }
    let dailyCheck = 0;
    async function refreshDaily(opening = false) {
        const daily = wrist.querySelector('.lw-daily'), ticket = ++dailyCheck;
        // 手環會沿用上一次展開的節點，讀完目前存檔前先移除舊卡。
        const raw = daily.querySelector('[data-k="raw"]');
        if (opening && raw) {
            raw.remove();
            if (!daily.childElementCount) emptyDaily(daily);
        }
        const line = await currentLine();
        if (opened && ticket === dailyCheck && wrist.contains(daily)) {
            const card = daily.querySelector('[data-k="raw"]');
            if (line === 'raw' && chosen().includes('raw')) {
                daily.querySelector('.lw-none')?.remove();
                if (!card) daily.prepend(dailyCard(ITEMS.find(i => i.id === 'raw')));
            } else if (card) {
                card.remove();
                if (!daily.childElementCount) emptyDaily(daily);
            }
        }
        return line;
    }

    function build() {
        if (!wrist) return;
        stopTurn();
        activeSheet?.leave?.();
        activeSheet = state = book = careers = null;
        const channel = wrist.querySelector('.lw-chan');
        if (channel) closeChannel();
        cancelAnimationFrame(raf); prog = 0; geo = null;
        const VP = win.VoidPhoneShell, dk = VP?.docked?.();
        if (dk && wrist.contains(dk)) VP.undock();   // 手機殼收在要重畫的那頁裡：先搬出去，不然跟著 innerHTML 一起被拆掉
        const phone = PHONE.matches, pick = chosen(), pls = places();
        const ttl = (zh, en) => win.PxBase?.title ? win.PxBase.title(zh, en) : '<span class="pxb-ttl"><b>' + zh + '</b><small>' + en + '</small></span>';
        const head = (en, zh, tail) => '<header class="lw-hd">' + ttl(zh, en) + (tail || '') + '</header>';
        const pen = '<button type="button" class="lw-hb lw-pen" aria-label="編輯日常" title="編輯日常">' + fa('fa-pen') + '</button>';
        const x = '<button type="button" class="lw-hb lw-x" aria-label="收起手環" title="收起">×</button>';
        // 邊上的拉環：右邊緣「手機」、手機頁時左邊緣「手環／地點」；點了也能換（滑鼠不好滑）。沒有手機殼就不給
        const sw = (back) => win.VoidPhoneShell?.dock ? '<button type="button" class="lw-sw lw-sw2" aria-label="換到手機" title="手機">手機</button><button type="button" class="lw-sw lw-sw1" aria-label="換回' + back + '" title="' + back + '">' + back + '</button><i class="lw-edge" aria-hidden="true"></i>' : '';
        wrist.innerHTML = '<canvas class="lw-rays" aria-hidden="true"></canvas>'
            + '<div class="lw-dev pxb-win pxb-lobby ' + (phone ? 'is-one' : 'is-duo') + '">'
            + (phone
                ? '<div class="lw-leaf lw-one"><div class="lw-box"><div class="lw-pg lw-pg1"><div class="lw-in">' + head('Daily', '我的日常', '<span class="lw-hbs">' + pen + x + '</span>') + '<div class="lw-daily"></div><div class="lw-row2"></div>'
                    + head('Parallax', '前往地點') + '<div class="lw-pgrid"></div></div></div><div class="lw-pg lw-pg2"></div></div>' + sw('手環') + '</div>'
                : '<div class="lw-leaf lw-l"><div class="lw-in">' + head('Daily', '我的日常', pen) + '<div class="lw-daily"></div><div class="lw-row2"></div></div></div>'
                    + '<div class="lw-hinge"></div>'
                    + '<div class="lw-leaf lw-r"><div class="lw-box"><div class="lw-pg lw-pg1"><div class="lw-in">' + head('Parallax', '前往地點', x) + '<div class="lw-pgrid"></div></div></div><div class="lw-pg lw-pg2"></div></div>' + sw('地點') + '</div>')
            + '</div><button type="button" class="lw-orb" aria-label="城市 ID 手環" title="城市 ID 手環" aria-expanded="false">' + ART + '</button>';
        wrist.querySelector('.lw-orb').addEventListener('click', (e) => { e.stopPropagation(); setOpen(!opened); });
        wrist.querySelector('.lw-pen').addEventListener('click', (e) => { e.stopPropagation(); setOpen(false); openPicker(); });
        wrist.querySelector('.lw-x').addEventListener('click', (e) => { e.stopPropagation(); setOpen(false); });
        // 日常：一個一張卡
        const daily = wrist.querySelector('.lw-daily');
        const items = ITEMS.filter(i => i.id !== 'raw' && pick.includes(i.id) && itemReady(i));
        items.forEach(i => {
            if (i.id === 'jobs') {
                const b = btn('lw-act', fa(i.icon) + '<span class="lw-id-label"><span class="lw-id-name"></span> · ID</span>' + fa('fa-chevron-right'), i.name, () => {
                    if (!careers) careers = jobsPage(b, head, x, ttl);
                    careers.toggle();
                });
                b.dataset.k = i.id;
                b.setAttribute('aria-pressed', 'false');
                daily.appendChild(b);
                refreshIdLabel();
                return;
            }
            daily.appendChild(dailyCard(i));
        });
        if (!items.length) emptyDaily(daily);
        const row2 = wrist.querySelector('.lw-row2');
        const st = btn('lw-state pxb-btn', fa('fa-file-lines') + '<span>狀態檔案</span>', '狀態檔案', () => {
            if (!state) state = statePage(st, head, x);
            state.toggle();
        });
        st.setAttribute('aria-pressed', 'false');
        st.dataset.k = 'state'; row2.appendChild(st);
        // 宿舍仍由原本的入口開窗；成就在手環內切頁。
        const dockBtn = (id) => (left?.ownerDocument || document).getElementById(id);
        const ach = btn('lw-state lw-ach pxb-btn', fa('fa-trophy') + '<span>成就</span>', '成就', () => {
            if (!book) book = achievementPage(ach, head, x);
            book.toggle();
        });
        ach.setAttribute('aria-pressed', 'false');
        ach.dataset.k = 'ach'; row2.appendChild(ach);
        const dorm = btn('lw-state lw-dorm pxb-btn', fa('fa-building-user') + '<span>宿舍</span>', '宿舍', () => go(() => dockBtn('lb-dock-ai')?.click()));
        dorm.dataset.k = 'dorm'; row2.appendChild(dorm);
        dockSync();
        // 地點：兩欄，放不下在格子裡自己捲（整個螢幕不捲）
        _plSig = plSig();   // 跟 setOpen 比的是同一支（含有沒有家），不然每次展開都重排
        const grid = wrist.querySelector('.lw-pgrid');
        pls.forEach(p => {
            const b = btn('lw-pb', '<i class="lw-pi">' + fa(p.icon || 'fa-location-dot') + '</i><span>' + esc(plName(p)) + '</span>', '移動到' + plName(p), () => go(() => travel(p)));
            b.dataset.pl = p.id;
            if (p.id === 'room404') b.classList.add('is-v404');
            grid.appendChild(b);
        });
        // 世界頻道那條：最底下，顯示最新一條；點了從那條本身往上長出頻道
        const talk = btn('lw-talk', '<i class="fa-solid fa-tower-broadcast lw-talk-ic" aria-hidden="true"></i><span></span><i class="fa-solid fa-paper-plane lw-talk-go" aria-hidden="true"></i>', '世界頻道', () => openChannel(true));
        wrist.querySelector(phone ? '.lw-one .lw-in' : '.lw-r .lw-in').appendChild(talk);
        if (channel) pageHost().querySelector('.lw-pg1').appendChild(channel);
        bindPages();
        wrist.classList.toggle('is-open', false);
        feed();
        if (opened) { prog = 0; setOpen(true); }
    }

    // ── 投影：螢幕從手環中心一圈圈擴出去（clip-path 圓），電腦另外畫一片扇形光（只在展開／收起那一秒畫，平常不跑）──
    let prog = 0, raf = 0, geo = null;
    const clamp = (t) => Math.min(1, Math.max(0, t)), ease = (t) => t * t * (3 - 2 * t);
    function fxOff() {
        try { if (localStorage.getItem('aurelia_reveal_fx') === '0') return true; } catch (e) {}
        return matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    // 量位置：電腦的平板太大放不下就整片縮（左下角不動）；手機的螢幕照畫面寬高定
    function measure() {
        const dev = wrist?.querySelector('.lw-dev'), orb = wrist?.querySelector('.lw-orb');
        if (!dev || !orb || !left) return null;
        const phone = dev.classList.contains('is-one');
        let s = 1;
        if (phone) {
            // 直螢幕鋪到頂（底邊在手環那排上面＝離底 92、上面留 14）：多的高度給地點那格，放不下時那格自己捲
            //   頂上那條（.void-top-bar）在 iPhone 會多墊狀態列那段（safe-area、layout-pad-ios 62px），比大廳那格高：照它的底邊量，螢幕從它底下 8px 開始
            let gap = 28;
            const bar = (left.closest('.void-tab') || document).querySelector('.void-top-bar');
            if (bar && bar.getClientRects().length) gap = Math.max(gap, Math.ceil(bar.getBoundingClientRect().bottom - left.getBoundingClientRect().top) + 8);
            // 下緣含手環本身的安全區與留白，不能只扣投影的 bottom。
            const W = Math.min(360, left.clientWidth - 20);
            const H = Math.max(300, Math.floor(dev.getBoundingClientRect().bottom - left.getBoundingClientRect().top - gap));
            dev.style.width = W + 'px'; dev.style.height = H + 'px'; dev.style.maxHeight = '';
            dev.style.left = Math.round(32 - W / 2) + 'px';
        } else {
            s = Math.min(1, (left.clientHeight - 74) / 510, (left.clientWidth - 95) / 573);   // 平板高 510（12-15 加高：右頁要放得下手機）
            dev.style.setProperty('--ds', s.toFixed(3));
        }
        const D = dev.getBoundingClientRect(), O = orb.getBoundingClientRect(), Wr = wrist.getBoundingClientRect();
        const cx = O.left + O.width * .51, cy = O.top + O.height * (phone ? .5 : .57);
        const ox = (cx - D.left) / s, oy = (cy - D.top) / s, w = D.width / s, h = D.height / s;
        const R = Math.max(Math.hypot(ox, oy), Math.hypot(w - ox, oy), Math.hypot(ox, h - oy), Math.hypot(w - ox, h - oy)) + 12;
        const G = { dev, s, ox, oy, R, phone };
        const cv = wrist.querySelector('.lw-rays');
        if (cv) {
            const bx = Math.min(D.left, O.left) - 24, by = Math.min(D.top, O.top) - 24, bw = Math.max(D.right, O.right) + 24 - bx, bh = Math.max(D.bottom, O.bottom) + 24 - by;
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            cv.width = Math.round(bw * dpr); cv.height = Math.round(bh * dpr);
            Object.assign(cv.style, { left: Math.round(bx - Wr.left) + 'px', top: Math.round(by - Wr.top) + 'px', width: Math.round(bw) + 'px', height: Math.round(bh) + 'px' });
            G.ctx = cv.getContext('2d'); G.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            G.cw = bw; G.ch = bh; G.cx = cx - bx; G.cy = cy - by;
            G.clip = [D.left - bx, D.top - by, D.width, D.height];
            // 扇形照螢幕四個角的方向張開：電腦手環在平板左下角＝往右上的四分之一圈，手機手環在螢幕正下方＝往上的半圈
            const ang = [[D.left, D.top], [D.right, D.top], [D.left, D.bottom], [D.right, D.bottom]].map(([x, y]) => Math.atan2(y - cy, x - cx));
            G.lo = Math.min(...ang) - .05; G.hi = Math.max(...ang) + .05;
        }
        return G;
    }
    // 射線的顏色跟視差底：大廳＝軸藍＋亮金帶頭（白底上用一般疊色），404＝綠（黑底上用加亮）
    // d＝環發光的顏色：白玻璃上淡藍看不見、深藍又不像光 → 用飽和的亮藍當光暈（shadowBlur），中間一條近白的芯；404 黑底照舊亮綠
    const RAY = { lobby: { a: '95,132,196', n: '127,166,230', d: '52,128,255', op: 'source-over' }, v404: { a: '31,191,85', n: '0,255,65', d: '0,255,65', op: 'lighter' } };
    const LIT = '#f4c06a';
    function render(p) {
        const G = geo; if (!G) return;
        const t = clamp((p - .105) / .895), v = t * t * (2.65 - 1.65 * t), r = G.R * v;
        const bright = ease(clamp(p / .17)) * ease(clamp((1 - p) / .22));
        wrist.style.setProperty('--glow', bright.toFixed(3));
        wrist.classList.toggle('is-shown', p > 0);
        G.dev.style.clipPath = p >= 1 ? 'none' : 'circle(' + r.toFixed(1) + 'px at ' + G.ox.toFixed(1) + 'px ' + G.oy.toFixed(1) + 'px)';
        const g = G.ctx; if (!g) return;
        g.clearRect(0, 0, G.cw, G.ch);
        const rr = r * G.s;
        if (!bright || rr < 8) return;
        const C = in404() ? RAY.v404 : RAY.lobby, A = (o) => 'rgba(' + C.a + ',' + o + ')', N = (o) => 'rgba(' + C.n + ',' + o + ')';
        g.save(); g.globalCompositeOperation = C.op; g.globalAlpha = bright;
        g.beginPath(); g.roundRect(G.clip[0], G.clip[1], G.clip[2], G.clip[3], 18); g.clip();
        g.translate(G.cx, G.cy);
        const lo = G.lo, hi = G.hi;
        const fan = g.createRadialGradient(0, 0, 0, 0, 0, rr);
        fan.addColorStop(0, A(.12)); fan.addColorStop(.62, A(.03)); fan.addColorStop(.9, A(.07)); fan.addColorStop(1, N(.28));
        g.fillStyle = fan; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, rr, lo, hi); g.fill();
        for (let i = 0; i < 22; i++) {
            const a = lo + (hi - lo) * (i / 21), len = rr * (.92 + .08 * Math.cos(i * 7 + p * 6));
            g.beginPath(); g.moveTo(0, 0); g.lineTo(len * Math.cos(a), len * Math.sin(a));
            g.lineWidth = i % 5 === 0 ? 1.4 : .6; g.strokeStyle = i % 5 === 0 ? A(.45) : A(.17); g.stroke();
        }
        // 環＝投影的前緣：一圈淡藍光帶（往內淡掉）＋發光的亮藍圈（白芯）＋金線，白底也看得到圈在往外推
        const D = (o) => 'rgba(' + C.d + ',' + o + ')';
        if (rr > 40) {
            const band = g.createRadialGradient(0, 0, rr - 40, 0, 0, rr + 8);
            band.addColorStop(0, A(0)); band.addColorStop(.62, N(.2)); band.addColorStop(.83, A(.42)); band.addColorStop(1, A(0));
            g.fillStyle = band; g.beginPath(); g.arc(0, 0, rr + 8, lo, hi); g.arc(0, 0, rr - 40, hi, lo, true); g.closePath(); g.fill();
        }
        // [往內幾 px, 粗細, 顏色, 光暈大小, 光暈顏色]：外圈亮藍光暈＋近白的芯＋金線，往內兩圈細的淡藍
        for (const [d, w, c, blur, sc] of [[0, 4, D(.5), 18, D(.95)], [0, 1.6, 'rgba(255,255,255,.95)', 8, D(1)], [-5, 2.2, LIT, 10, 'rgba(244,192,106,.9)'], [-14, 1.1, D(.32), 6, D(.5)], [-28, .8, D(.18), 0, '']]) {
            if (rr + d < 1) continue;
            g.shadowBlur = blur; g.shadowColor = sc || 'transparent';
            g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, rr + d, lo, hi); g.stroke();
        }
        g.shadowBlur = 0;
        g.fillStyle = A(.7);
        for (let i = 0; i < 50; i++) {
            const a = lo + (hi - lo) * ((i * .61803 + p * .06) % 1), rho = rr - 28 * ((i * .31 + t * 2) % 1), sz = i % 7 === 0 ? 2 : 1;
            g.fillRect(Math.cos(a) * rho, Math.sin(a) * rho, sz, sz);
        }
        g.restore();
    }
    function play(end) {
        cancelAnimationFrame(raf);
        if (!wrist) return;
        geo = measure();   // 每次開收都重量（開著時視窗可能變過大小）
        if (!geo) return;
        wrist.classList.remove('is-ready');
        const finish = () => { wrist?.classList.toggle('is-ready', !!end); if (end && geo?.ctx) geo.ctx.clearRect(0, 0, geo.cw, geo.ch); };   // 展開完射線收掉，不擋螢幕
        if (fxOff()) { prog = end; render(prog); finish(); return; }
        const from = prog, span = (end ? 550 : 350) * Math.abs(end - from), at = performance.now();
        const frame = (now) => {
            const k = span ? clamp((now - at) / span) : 1;
            prog = from + (end - from) * k; render(prog);
            if (k < 1) raf = requestAnimationFrame(frame); else finish();
        };
        render(prog); raf = requestAnimationFrame(frame);
    }
    function setOpen(v) {
        opened = !!v;
        if (!wrist) return;
        if (opened && plSig() !== _plSig) { build(); return; }   // 地點清單變了（買了房子、廣場鎖了）才重排；build 會再叫回來
        wrist.classList.toggle('is-open', opened);
        document.documentElement.classList.toggle('lw-noswipe', opened);   // 開著時左右滑不准變成瀏覽器的上一頁／下一頁
        wrist.querySelector('.lw-orb')?.setAttribute('aria-expanded', String(opened));
        if (opened) { refreshIdLabel(); refreshDaily(true); paintPlaces(); setPage(page); refreshAchievements(); }
        else { stopTurn(); activeSheet?.pause?.(); closeChannel(); const VP = win.VoidPhoneShell, dk = VP?.docked?.(); if (dk && wrist.contains(dk)) VP.home?.(true); }   // 收起手環＝手機回主畫面（app 清掉，跟關掉手機一樣）
        left?.classList.toggle('lw-dial', opened);
        play(opened ? 1 : 0);
        wrist.dispatchEvent(new CustomEvent('lw-toggle', { bubbles: true, detail: { open: opened } }));
    }

    // ── 手機頁：螢幕裡的畫面往左滑＝換成手機（框不動，只有裡面那層推過去）──
    //   第一頁整片可以往左滑；手機頁只認左邊緣那條（裡面的主畫面自己會左右翻頁），或點拉環。只認手指，滑鼠用拉環。
    let page = 1, phoneNew = false;
    const pageHost = () => wrist?.querySelector('.lw-one, .lw-r');
    function setPage(n) {
        const host = pageHost(), VP = win.VoidPhoneShell;
        if (!host) return;
        page = (n === 2 && VP?.dock && !left.classList.contains('li-band-only')) ? 2 : 1;
        if (page === 2) { activeSheet?.pause?.(); VP.dock(host.querySelector('.lw-pg2')); closeChannel(); }
        const ready = page === 1 && activeSheet && !activeSheet.pageEl.hidden && activeSheet.resume?.();
        host.classList.toggle('is-p2', page === 2);
        host.style.removeProperty('--lw-p');
        return ready;
    }
    function bindPages() {
        const host = pageHost();
        if (!host || !host.querySelector('.lw-sw')) return;
        host.querySelector('.lw-sw2').addEventListener('click', (e) => { e.stopPropagation(); turn('forward', () => setPage(2)); });
        host.querySelector('.lw-sw1').addEventListener('click', (e) => { e.stopPropagation(); turn('back', () => setPage(1)); });
        let s = null, eatClick = 0;
        const start = (e, fromEdge) => {
            if (e.pointerType === 'mouse' || !opened || s || left.classList.contains('li-band-only')) return;
            if ((page === 1) === !!fromEdge || e.target.closest('.avs-popup-open, .lw-jobs input, .lw-jobs textarea')) return;
            s = { x: e.clientX, y: e.clientY, id: e.pointerId, w: host.getBoundingClientRect().width, on: false, dx: 0, t: performance.now() };
        };
        host.querySelector('.lw-pg1').addEventListener('pointerdown', (e) => start(e, false));
        // 左邊緣那條和「手環／地點」拉環都能往右拖回去；往右滑在瀏覽器眼裡也是「上一頁」手勢，這兩個上面的觸控移動一律吃掉
        host.querySelectorAll('.lw-edge, .lw-sw1').forEach(el => {
            el.addEventListener('pointerdown', (e) => { start(e, true); try { el.setPointerCapture(e.pointerId); } catch (er) {} });
            el.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
        });
        host.addEventListener('pointermove', (e) => {
            if (!s || e.pointerId !== s.id) return;
            const dx = e.clientX - s.x, dy = e.clientY - s.y;
            if (!s.on) {
                if (Math.abs(dx) < 10) { if (Math.abs(dy) > 12) s = null; return; }
                if (Math.abs(dx) < Math.abs(dy) * 1.3 || (page === 1 ? dx > 0 : dx < 0)) { s = null; return; }
                stopTurn();
                s.on = true; host.classList.add('is-drag');
                if (page === 1) win.VoidPhoneShell?.dock?.(host.querySelector('.lw-pg2'));   // 手機那頁跟著手指推進來，要先放好
            }
            s.dx = dx;
            const k = Math.min(1, Math.abs(dx) / s.w);
            host.style.setProperty('--lw-p', (page === 1 ? k : 1 - k).toFixed(3));
        });
        const end = (e) => {
            if (!s || e.pointerId !== s.id) return;
            const was = s; s = null;
            if (!was.on) return;
            host.classList.remove('is-drag');
            const k = Math.abs(was.dx) / was.w, fast = Math.abs(was.dx) / Math.max(1, performance.now() - was.t) > .5;
            eatClick = performance.now();
            setPage((k > .3 || fast) ? (page === 1 ? 2 : 1) : page);
        };
        host.addEventListener('pointerup', end); host.addEventListener('pointercancel', end);
        host.addEventListener('click', (e) => { if (performance.now() - eatClick < 350) { e.stopPropagation(); e.preventDefault(); } }, true);   // 滑完那一下不算點到底下的地點
        host.querySelector('.lw-sw2').classList.toggle('is-new', phoneNew);
    }
    // 聊天 app 有人在等她回（void_terminal.js 的 markPhoneUnread）：「手機」拉環亮紅點
    function phoneBadge(on) { phoneNew = !!on; wrist?.querySelector('.lw-sw2')?.classList.toggle('is-new', phoneNew); orbDot(); }
    // 別處叫「打開手機」（大廳右邊那排的「應用」）：手環展開、直接停在手機頁
    function openPhone() {
        if (!wrist || !win.VoidPhoneShell?.dock) return false;
        if (opened && page !== 2) turn('forward', () => setPage(2));
        else if (!opened) { page = 2; setOpen(true); }
        return true;
    }

    // 404 裡發到世界頻道的話：頻道上存成亂碼（原句另存 raw，只交給管理員），接著頻道上有人冒問號（本機挑句子，不叫模型）
    const GLYPH = '鍙戦€佷簡锛屾槸鐨勯儴鍒嗗搱▓▒░▚▞◢◣¿§ΞΨ#%&@ｱﾈｺﾁｦ01�';
    function garble(t) {
        let o = '';
        for (let i = 0; i < t.length; i++) {
            const c = t.charCodeAt(i);
            if (c === 32) { o += ' '; continue; }
            o += GLYPH[(c * 7 + i * 13 + Math.floor(Math.random() * 3)) % GLYPH.length];
            if ((c + i) % 5 === 0) o += GLYPH[(c + i * 3) % GLYPH.length];   // 亂碼通常比原句長一點
        }
        return o.slice(0, 80);
    }
    const HUH = ['？？？', '？', '誰的手環壞了', '這串是什麼……密碼？', '訊號被吃掉了吧', '又是 404 那邊傳出來的', '管理員快來看一下頻道', '我的手環中毒了嗎', '看不懂，但好像很急', '截圖了，等人翻譯', '有人看得懂嗎', '……亂碼也要刷頻？'];
    let _huhT = [];
    function puzzled() {
        _huhT.forEach(clearTimeout); _huhT = [];
        const pool = HUH.slice(), n = 1 + Math.floor(Math.random() * 3);
        for (let k = 0; k < n; k++) {
            const line = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
            _huhT.push(setTimeout(() => win.VoidTerminal?.addFeedEntry?.('ECHO', line), 1200 + k * (900 + Math.random() * 900)));
        }
    }

    // ── 世界頻道：管理員回話時順便寫的 [FEED|…]，VoidTerminal 存在 lobby_feed_log（最近 7 條）──
    function chanPanel() {
        const screen = pageHost().querySelector('.lw-pg1');
        let p = screen.querySelector('.lw-chan');
        if (p) return p;
        p = document.createElement('div');
        p.className = 'lw-chan'; p.hidden = true;
        p.innerHTML = '<div class="lw-chan-body"><div class="lw-chan-head"><i class="fa-solid fa-tower-broadcast" aria-hidden="true"></i><b>世界頻道</b><button type="button" class="lw-chan-close" aria-label="關閉">×</button></div><div class="lw-chan-list"></div></div>'
            + '<div class="lw-chan-foot"><form class="lw-chan-say"><input type="text" maxlength="80" enterkeyhint="send" placeholder="在世界頻道說點什麼…" aria-label="在世界頻道發話"><button type="submit" aria-label="送出"><i class="fa-solid fa-paper-plane" aria-hidden="true"></i></button></form></div>';
        p.querySelector('.lw-chan-close').addEventListener('click', (e) => { e.stopPropagation(); closeChannel(); });
        p.querySelector('.lw-chan-say').addEventListener('submit', (e) => {
            e.preventDefault(); e.stopPropagation();
            const inp = p.querySelector('.lw-chan-say input'), t = inp.value.trim();
            if (!t) return;
            // 新玩家序章停下來等玩家時，這裡打的話是回給序章那一段的人（lobby_intro.js 收下就不發到頻道）
            if (win.LobbyIntro?.hear?.(t)) { inp.value = ''; closeChannel(); setOpen(false); return; }
            if (!win.VoidTerminal?.addFeedEntry) return;
            if (in404()) { win.VoidTerminal.addFeedEntry('ME', garble(t), { raw: t }); puzzled(); }
            else win.VoidTerminal.addFeedEntry('ME', t);
            inp.value = '';
            markRead();
        });
        p.addEventListener('pointerdown', (e) => e.stopPropagation());
        screen.appendChild(p);
        return p;
    }
    function paintChannel() {
        const p = wrist?.querySelector('.lw-chan');
        if (!p || p.hidden) return;
        const log = feedLog(), list = p.querySelector('.lw-chan-list');
        list.innerHTML = log.length ? log.map(e => {
            const tag = String(e.tag).toUpperCase(), echo = tag === 'ECHO';
            if (tag === 'ME') return '<div class="lw-chan-row is-me"><b>我</b><span>' + esc(e.text) + '</span></div>';
            return '<div class="lw-chan-row' + (echo ? ' is-echo' : '') + '"><i class="fa-solid ' + (echo ? 'fa-wave-square' : 'fa-tower-broadcast') + '" aria-hidden="true"></i><span>' + esc(e.text) + '</span></div>';
        }).join('') : '<div class="lw-chan-empty"><i class="fa-solid fa-tower-broadcast" aria-hidden="true"></i>世界頻道待機中<br>在底下說點什麼，管理員下次跟你聊天時會順便接話。</div>';
        list.scrollTop = list.scrollHeight;   // 跟遊戲的頻道框一樣：舊的在上、最新的在最下面
    }
    // 頻道跟第一頁一起縮放、滑動，由螢幕外框裁切。
    function openChannel(focus) {
        const p = chanPanel();
        // 直立的日常列數可變，抽屜上緣對齊日常與地點之間的空隙。
        if (PHONE.matches) p.style.setProperty('--lw-start', (wrist.querySelector('.lw-row2 + .lw-hd').offsetTop - 9) + 'px');
        const inp = p.querySelector('.lw-chan-say input'), ph = win.LobbyIntro?.placeholder?.();
        if (inp) inp.placeholder = ph || '在世界頻道說點什麼…';
        p.inert = false; p.hidden = false; left.classList.add('lw-reading'); wrist?.classList.add('is-chat'); paintChannel(); markRead();
        if (focus && !PHONE.matches) inp.focus({ preventScroll: true });   // 手機不自動跳鍵盤
    }
    function closeChannel() {
        const p = wrist?.querySelector('.lw-chan');
        // 收合動畫尚未結束時，輸入框也要立即停止接收按鍵。
        if (p) { p.inert = true; p.hidden = true; }
        left?.classList.remove('lw-reading');
        wrist?.classList.remove('is-chat');
    }

    // ── 編輯日常：挑哪幾個日常放進手環（可以一個都不放；狀態檔案、編輯日常常駐）──
    function openPicker() {
        if (!left) return;
        left.querySelector('.lw-pick')?.remove();
        let draft = chosen(), items = ITEMS.filter(i => i.id !== 'raw');
        const ov = document.createElement('div');
        ov.className = 'lw-pick';
        ov.innerHTML = '<div class="lw-pick-card" role="dialog" aria-label="我的日常"><button type="button" class="lw-pick-close" aria-label="關閉">×</button><h3>我的日常</h3><p>想把哪些放進手環？可以複選，也可以一個都不放。</p><div class="lw-pick-list"></div><div class="lw-pick-foot"><button type="button" data-a="all">全選</button><button type="button" data-a="none">全不選</button><button type="button" class="lw-pick-ok" data-a="ok">完成</button></div></div>';
        const paint = () => {
            ov.querySelector('.lw-pick-list').innerHTML = items.map(i => '<button type="button" class="lw-pick-item" data-k="' + i.id + '" aria-pressed="' + draft.includes(i.id) + '"><i class="fa-solid ' + i.icon + '" aria-hidden="true"></i>' + esc(i.name) + '<em>' + (draft.includes(i.id) ? '<i class="fa-solid fa-check"></i>' : '') + '</em></button>').join('');
        };
        const close = () => ov.remove();
        ov.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target === ov) close(); });
        ov.addEventListener('click', (e) => {
            e.stopPropagation();
            const it = e.target.closest('.lw-pick-item'), a = e.target.closest('[data-a]')?.dataset.a;
            if (e.target.closest('.lw-pick-close')) return close();
            if (it) { const k = it.dataset.k; draft = draft.includes(k) ? draft.filter(x => x !== k) : draft.concat(k); paint(); return; }
            if (a === 'all' || a === 'none') {
                // 全選和全不選只改目前列出的項目，保留其他線的勾選。
                draft = ITEMS.filter(i => items.includes(i) ? a === 'all' : draft.includes(i.id)).map(i => i.id);
                paint();
            } else if (a === 'ok') {
                const keep = ITEMS.map(i => i.id).filter(k => draft.includes(k));
                if (win.AUI.lsSet(DAILY_KEY, JSON.stringify(keep), '手環的日常') !== false) { win.AUI.lsSet(KNOWN_KEY, JSON.stringify(ITEMS.map(i => i.id)), '手環的日常'); close(); build(); }
            }
        });
        paint();
        left.appendChild(ov);
        currentLine().then(line => {
            if (line === 'raw' && ov.isConnected) { items = ITEMS; paint(); }
        });
    }

    // ── 新頻道訊息：手環亮紅點（電腦版頻道鈕、手機版頻道那顆也亮），頻道開著就直接刷新、算已讀 ──
    function feed() {
        if (!wrist) return;
        const p = wrist?.querySelector('.lw-chan');
        if (p && !p.hidden) { paintChannel(); const log = feedLog(); if (log.length && sig(log[log.length - 1]) !== (localStorage.getItem(SEEN_KEY) || '')) win.AUI.lsSet(SEEN_KEY, sig(log[log.length - 1]), '世界頻道看到哪一條'); }
        const on = unread(), log = feedLog(), last = log[log.length - 1];
        orbDot();
        const bar = wrist.querySelector('.lw-talk');
        if (bar) {
            bar.classList.toggle('is-new', on);
            bar.querySelector('span').textContent = last ? (String(last.tag).toUpperCase() === 'ME' ? '我：' : '') + last.text : '世界頻道：說點什麼…';
        }
    }

    // 成就可以領、宿舍有新留言：手環上那顆＋手環本體亮紅點（以前亮在右邊那排，收進來後收著的手環也要看得到）
    let dockMo = null, dockNew = false;
    function dockSync() {
        if (!wrist || !left) return;
        const d = left.ownerDocument || document, a = d.getElementById('lb-dock-ach'), r = d.getElementById('lb-dock-ai');
        const off = !r || r.classList.contains('lb-entry-off');
        const achNew = win.OS_ACHIEVEMENT ? win.OS_ACHIEVEMENT.getPending().length > 0 : !!a?.classList.contains('has-pending');
        const dormNew = !off && ['lb-ai-news', 'lb-ai-news-prop', 'lb-ai-news-msg'].some(c => r.classList.contains(c));
        const da = wrist.querySelector('.lw-ach'), dd = wrist.querySelector('.lw-dorm');
        da?.classList.toggle('is-new', achNew);
        if (dd) { dd.hidden = off; dd.classList.toggle('is-new', dormNew); }
        dockNew = achNew || dormNew;
        orbDot();
    }
    // 手環本體的紅點：頻道沒看、成就能領、宿舍有新留言、聊天有人在等（右邊那排的應用收進手環後，收著的手環也要看得出來）
    function orbDot() { wrist?.querySelector('.lw-orb')?.classList.toggle('is-new', !!(unread() || dockNew || phoneNew)); }
    function dockWatch() {
        dockMo?.disconnect(); dockMo = null;
        const d = left?.ownerDocument || document, els = [d.getElementById('lb-dock-ach'), d.getElementById('lb-dock-ai')].filter(Boolean);
        if (!els.length || typeof MutationObserver === 'undefined') return;
        dockMo = new MutationObserver(() => dockSync());
        els.forEach(el => dockMo.observe(el, { attributes: true, attributeFilter: ['class'] }));
    }

    function onOutside(e) {
        if (!left || !wrist) return;
        if (opened && !wrist.contains(e.target) && !e.target.closest('.ps-edit')) setOpen(false);
    }
    function mount(el) {
        el = el || document.querySelector('.lobby-left.lstage-on, .lobby-left:has(> .lb-pv)');
        if (!el) return;
        if (left && left !== el) unmount();
        left = el;
        if (!wrist || !wrist.isConnected) {
            wrist = document.createElement('div');
            wrist.className = 'lw-wrist';
            left.appendChild(wrist);
            left.addEventListener('pointerdown', onOutside);
            win.addEventListener('aurelia-persona-change', personaChanged);
        }
        left.classList.add('lw-on');
        opened = false; page = 1;
        build();
        dockWatch();
    }
    function unmount() {
        win.removeEventListener('aurelia-persona-change', personaChanged);
        cancelAnimationFrame(raf); prog = 0; geo = null;
        stopTurn();
        activeSheet?.leave?.();
        activeSheet = state = book = careers = null;
        dockMo?.disconnect(); dockMo = null; dockNew = false;
        const VP = win.VoidPhoneShell, dk = VP?.docked?.();
        if (dk && wrist?.contains(dk)) VP.undock();
        page = 1;
        if (left) {
            left.removeEventListener('pointerdown', onOutside);
            left.classList.remove('lw-on', 'lw-dial', 'lw-reading');
            document.documentElement.classList.remove('lw-noswipe');
            left.querySelectorAll('.lw-pick').forEach(n => n.remove());
        }
        wrist?.remove(); wrist = null; left = null; opened = false;
    }
    PHONE.addEventListener?.('change', () => { if (wrist) { opened = false; left?.classList.remove('lw-dial'); build(); } });
    // Esc：先關頻道和編輯日常（它們的鈕名帶 close，AUI 會按），手環展開時收起
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !opened || left?.querySelector('.lw-pick')) return;
        if (activeSheet === careers && careers && careers.pageEl.querySelector('.ps-edit.show')) {
            if (document.querySelector('.acg-root, .aud-mask.on, .lss')) return;
            careers.pageEl.querySelector('.ps-edit.show #ps-btn-cancel').click();
            e.preventDefault();
            return;
        }
        const close = wrist.querySelector('.lw-av .avs-popup-open :is(#avs-furnace-close, #avs-rules-modal-close, #avs-btn-cancel-pack)');
        if (close) close.click();
        else setOpen(false);
        e.preventDefault();
    });

    win.LobbyWrist = window.LobbyWrist = { mount, unmount, feed, refreshAchievements, open: () => setOpen(true), close: () => setOpen(false), openPhone, phoneBadge, page: () => page };
    // 大廳可能比這支先建好（舞台早就掛了）→ 載入時補掛一次
    if (document.querySelector('.lobby-left.lstage-on, .lobby-left:has(> .lb-pv)')) mount();
})();
