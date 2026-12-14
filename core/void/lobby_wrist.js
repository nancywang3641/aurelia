// 城市 ID 手環：大廳走路模式左下（電腦）／底列正中間（手機）那一顆。
//   點開＝日常捷徑（素顏企劃，可自己挑）＋狀態檔案＋編輯日常（手機另有應用）＋地點（一點就移動過去，取代以前的快轉地圖）＋底下一條世界頻道。
//   畫法照 Daily/Compact.html 的小樣搬（手環圖、扇形展開、手機托盤），每一顆都只叫既有入口，不另做功能：
//     素顏企劃＝AureliaControlCenter.launchGameApp、狀態檔案＝showOsApp('avs')、地點＝LobbyPlaces.list()（同一份地點清單）、
//     應用＝底列那顆 #lb-dock-apps、頻道＝VoidTerminal 的世界頻道紀錄（lobby_feed_log）。
//   世界頻道那條像遊戲的世界頻道框：平常顯示最新一條，點了從那條本身往上長出最近幾條、那條變成發話框。
//   玩家發的話記 tag 'ME'，不另叫模型：下次跟管理員（瀅瀅／柴郡）聊天時帶給她，她回話時順便在頻道接話（void_terminal.js 的 _feedPending）。
//   跟人說話不在這裡：走到那個人旁邊點他頭上的泡泡（或 E 鍵）。
//   只在 .lobby-left.lstage-on 掛（lobby_stage.js 建舞台時叫 mount、拆舞台時叫 unmount）；立繪模式不動。
//   沒有計時器、沒有輪詢；有新頻道訊息由 VoidTerminal.addFeedEntry 叫 feed()。
(function () {
    'use strict';
    const win = window.parent || window;
    const DAILY_KEY = 'aurelia_wrist_daily';      // 挑了哪幾個日常（JSON 陣列）
    const SEEN_KEY = 'aurelia_wrist_feed_seen';    // 頻道看到哪一條（最後一條的 tag|text）
    const FEED_KEY = 'lobby_feed_log';             // VoidTerminal 的世界頻道紀錄（只讀）
    const ITEMS = [
        { id: 'raw',  name: '素顏企劃', icon: 'fa-star',     ink: '#a24d65', open: () => win.AureliaControlCenter?.launchGameApp?.('raw') },
    ];
    const in404 = () => !!win.VoidTerminal?.get404State?.().active;
    // 地點＝lobby_places.js 的地點清單（有場景能走進去的、或 chip 那種直接開面板的）；404 也是其中一個
    function places() {
        const L = win.LobbyPlaces?.list?.() || [];
        return L.filter(p => p.scene || p.chip);
    }
    const plSig = () => places().map(p => p.id).join(',');
    let _plSig = '';
    function hereScene() { return in404() ? 'room404' : (win.LobbyStage?._S?.scene || ''); }
    // 移動：進 404 走 enter404Room、從 404 出去走 restoreLobby（各自的轉場和換皮），其他照舞台換場；沒有場景的直接開它的面板
    function travel(p) {
        if (!p.scene) { p.open?.(); return; }
        const VT = win.VoidTerminal, cur = hereScene();
        if (p.scene === cur) return;
        if (p.scene === 'room404') { VT?.enter404Room?.({ intro: '' }); return; }
        if (cur === 'room404') { VT?.restoreLobby?.(p.scene); return; }
        win.LobbyStage?._b?.goScene?.(p.scene);
    }
    const plName = (p) => p.id === 'room404' ? '404號房' : p.name;
    // 展開時標「在這裡」、縮圖第一次展開才抓（LobbyPlaces.thumb 縮成小圖、抓過的留著）
    function paintPlaces() {
        if (!wrist) return;
        const cur = hereScene();
        wrist.querySelectorAll('[data-pl]').forEach(b => {
            const p = places().find(x => x.id === b.dataset.pl); if (!p) return;
            b.classList.toggle('is-here', !!p.scene && p.scene === cur);
            const ic = b.querySelector('i');
            if (p.bg && !ic.dataset.pic && win.LobbyPlaces?.thumb) {
                ic.dataset.pic = '1';
                win.LobbyPlaces.thumb(p.bg).then(u => { if (u) { ic.style.setProperty('--pic', 'url("' + u + '")'); ic.classList.add('has-pic'); } }).catch(() => {});
            }
        });
    }
    const ART = '<svg viewBox="0 0 100 94" aria-hidden="true"><defs><linearGradient id="lw-metal" x2=".9" y2=".5"><stop stop-color="#93816b"/><stop offset=".19" stop-color="#fff6dc"/><stop offset=".53" stop-color="#fefdfb"/><stop offset=".86" stop-color="#c7d6e0"/><stop offset="1" stop-color="#8591a1"/></linearGradient><radialGradient id="lw-glass" fx=".28" fy=".1"><stop stop-color="#5992a7"/><stop offset=".68" stop-color="#23364e"/><stop offset="1" stop-color="#0c223a"/></radialGradient><radialGradient id="lw-light"><stop stop-color="#8fffff"/><stop offset="1" stop-color="#98edff" stop-opacity="0"/></radialGradient><linearGradient id="lw-blk" x2=".9" y2=".5"><stop stop-color="#050807"/><stop offset=".22" stop-color="#3a423e"/><stop offset=".5" stop-color="#121614"/><stop offset=".8" stop-color="#2c3430"/><stop offset="1" stop-color="#040605"/></linearGradient><radialGradient id="lw-glass4" fx=".3" fy=".2"><stop stop-color="#0f4a1e"/><stop offset=".7" stop-color="#03160a"/><stop offset="1" stop-color="#010803"/></radialGradient><radialGradient id="lw-light4"><stop stop-color="#00ff41" stop-opacity=".55"/><stop offset="1" stop-color="#00ff41" stop-opacity="0"/></radialGradient><radialGradient id="lw-iris" fx=".5" fy=".45"><stop stop-color="#eaff6a"/><stop offset=".55" stop-color="#5dff5a"/><stop offset="1" stop-color="#0d9b33"/></radialGradient></defs><g class="lw-rain"><g class="lw-col"><text y="0">1</text><text y="9">ｱ</text><text y="18">0</text><text y="27">ﾈ</text></g><g class="lw-col"><text y="0">0</text><text y="9">ｺ</text><text y="18">1</text><text y="27">4</text></g><g class="lw-col"><text y="0">ﾈ</text><text y="9">0</text><text y="18">ｱ</text><text y="27">1</text></g><g class="lw-col"><text y="0">4</text><text y="9">ﾁ</text><text y="18">0</text><text y="27">ｦ</text></g><g class="lw-col"><text y="0">1</text><text y="9">ｦ</text><text y="18">0</text><text y="27">ﾂ</text></g><g class="lw-col"><text y="0">ｱ</text><text y="9">0</text><text y="18">4</text><text y="27">ﾈ</text></g></g><g transform="rotate(-24 50 46)"><ellipse class="lw-sh" cx="50" cy="42" rx="41" ry="27" fill="none" stroke="#53483f" stroke-width="10"/><ellipse class="lw-ms" cx="50" cy="37" rx="41" ry="25" fill="none" stroke="url(#lw-metal)" stroke-width="7"/><path class="lw-mf" d="M6 35Q10 58 50 58Q90 58 94 35V52C91 91 10 91 6 52Z" fill="url(#lw-metal)" stroke="#fcf1d7" stroke-width="1.5"/><path class="lw-c1" d="M8 49Q14 69 50 69T92 49" fill="none" stroke="#ad8549" stroke-width="3"/><path class="lw-c2" d="M10 48Q15 66 50 66T90 48" fill="none" stroke="#fffff3" stroke-width="2"/></g><circle class="lw-halo" cx="51" cy="57" r="55" fill="url(#lw-light)"/><circle class="lw-mf" cx="51" cy="57" r="25" fill="url(#lw-metal)" stroke="#fff5da" stroke-width="2"/><circle class="lw-gl" cx="51" cy="57" r="21" fill="url(#lw-glass)" stroke="#ba945c" stroke-width="2"/><circle class="lw-pulse" cx="51" cy="57" r="17" fill="none" stroke="#96efff" stroke-dasharray="36 6 4 8" stroke-width="1.6"/><g transform="rotate(-24 51 57)"><g class="lw-star"><path d="M51 44 Q53 55 62 57Q53 59 51 70Q49 59 40 57Q49 55 51 44" fill="#fff7d6"/><circle cx="60" cy="48" r="2" fill="white"/></g><g class="lw-cat"><path d="M37 57Q51 44 65 57Q51 70 37 57Z" fill="url(#lw-iris)"/><path d="M51 46.5Q54.6 57 51 67.5Q47.4 57 51 46.5Z" fill="#020a04"/><circle cx="55.5" cy="52.5" r="1.6" fill="#f4ffe9"/></g></g><g class="lw-frags"><path class="lw-frag" d="M0 0L5 1L2 5Z"/><path class="lw-frag" d="M0 0L4 0L4 4L0 4Z"/><path class="lw-frag" d="M0 0L6 2L1 4Z"/><path class="lw-frag" d="M0 0L3 0L3 3L0 3Z"/><path class="lw-frag" d="M0 0L5 3L0 5Z"/></g></svg>';
    const BEAM = '<svg class="lw-beam" viewBox="0 0 480 382" aria-hidden="true"><defs><radialGradient id="lw-sky" cx=".26" cy=".76" r=".68"><stop stop-color="#b0faff" stop-opacity=".7"/><stop offset="1" stop-color="#d9f8ff" stop-opacity="0"/></radialGradient></defs><path d="M118 293L115 13Q383 3 413 335Z" fill="url(#lw-sky)"/><g fill="none" stroke="#e2ffff" stroke-width="1.5" opacity=".88"><path d="M150 55A238 238 0 0 1 355 311" stroke-dasharray="2 6"/><path d="M142 123A171 171 0 0 1 288 310"/><path d="M137 152A142 142 0 0 1 259 306" opacity=".5"/></g></svg>';
    // 電腦版扇形：照小樣的 xy 表，狀態檔案第 4 格、編輯日常第 5 格，日常從第 3 格往前排；
    //   第 0 格是日常放滿四個才用到，小樣那格跟第 1 格同高會疊，往上拉開一排
    const FAN = [[-20, -272], [31, -215], [105, -166], [153, -108], [183, -45], [172, 18]];
    const PHONE = matchMedia('(max-width:760px)');
    let left = null, wrist = null, opened = false;

    const esc = (t) => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    function chosen() {
        try { const a = JSON.parse(localStorage.getItem(DAILY_KEY) || 'null'); if (Array.isArray(a)) return a.filter(k => ITEMS.some(i => i.id === k)); } catch (e) {}
        return ITEMS.map(i => i.id);
    }
    function feedLog() { try { const a = JSON.parse(localStorage.getItem(FEED_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
    const sig = (e) => e ? (e.tag || '') + '|' + (e.text || '') : '';
    function unread() { const log = feedLog(); return !!log.length && sig(log[log.length - 1]) !== (localStorage.getItem(SEEN_KEY) || ''); }
    function markRead() { const log = feedLog(); if (log.length) win.AUI.lsSet(SEEN_KEY, sig(log[log.length - 1]), '世界頻道看到哪一條'); feed(); }

    function ray(id, name, icon, ink, cls, act) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'lw-ray' + (cls ? ' ' + cls : ''); b.dataset.k = id;
        b.title = name; b.setAttribute('aria-label', name);
        b.style.setProperty('--ink', ink);
        b.innerHTML = '<i class="fa-solid ' + icon + '" aria-hidden="true"></i><span>' + esc(name) + '</span>';
        b.addEventListener('click', (e) => { e.stopPropagation(); act(); });
        return b;
    }
    function go(fn) { setOpen(false); try { fn(); } catch (e) { console.warn('[LobbyWrist] 開不了', e); } }

    function build() {
        if (!wrist) return;
        const phone = PHONE.matches, pick = chosen(), pls = places();
        wrist.innerHTML = BEAM + '<button type="button" class="lw-orb" aria-label="城市 ID 手環" title="城市 ID 手環">' + ART + '</button>';
        wrist.querySelector('.lw-orb').addEventListener('click', (e) => { e.stopPropagation(); setOpen(!opened); });
        const rays = [];
        ITEMS.filter(i => pick.includes(i.id)).forEach(i => rays.push(ray(i.id, i.name, i.icon, i.ink, '', () => go(i.open))));
        if (phone) {
            rays.push(ray('app', '應用', 'fa-mobile-screen', '#3b6aa8', '', () => go(() => document.getElementById('lb-dock-apps')?.click())));
        }
        rays.push(ray('state', '狀態檔案', 'fa-file-lines', '#23395b', 'lw-archive', () => go(() => win.AureliaControlCenter?.showOsApp?.('avs'))));
        rays.push(ray('pick', '編輯日常', 'fa-pen', '#775632', 'lw-custom', () => { setOpen(false); openPicker(); }));
        rays.forEach((b, n) => {
            if (phone) {
                const K = rays.length, W = (left?.clientWidth || 390) - 16, gap = Math.min(52, Math.floor(W / K));
                wrist.style.setProperty('--pw', Math.max(K * gap + 14, pls.length ? W : 0) + 'px');   // 有地點那排就撐滿寬，才滑得開
                b.style.setProperty('--x', (32 - K * gap / 2 + n * gap + (gap - 50) / 2) + 'px');
                b.style.setProperty('--y', '-152px');
                b.style.setProperty('--wait', n * 28 + 'ms');
            } else {
                const nDaily = rays.length - 2, slot = n < nDaily ? 4 - nDaily + n : 4 + (n - nDaily);   // FAN 第 4 格狀態檔案、第 5 格編輯日常，日常往前排（最多 4 個）
                const [x, y] = FAN[slot];
                b.style.setProperty('--x', x + 'px'); b.style.setProperty('--y', y + 'px');
                b.style.setProperty('--wait', Math.max(0, slot - 1) * 36 + 'ms');
            }
            wrist.appendChild(b);
        });
        // 地點：電腦＝跟著那串膠囊往旁邊排（每串五個，第二串、第三串…同一個斜度）；手機＝托盤上面多一排，左右滑
        _plSig = pls.map(p => p.id).join(',');
        let row = null;
        if (phone && pls.length) { row = document.createElement('div'); row.className = 'lw-places'; wrist.appendChild(row); }
        wrist.classList.toggle('has-pl', !!(phone && pls.length));
        pls.forEach((p, i) => {
            const b = document.createElement('button');
            b.type = 'button'; b.className = phone ? 'lw-pc' : 'lw-ray lw-pl'; b.dataset.pl = p.id;
            if (p.id === 'room404') b.classList.add('is-v404');
            b.title = plName(p); b.setAttribute('aria-label', '移動到' + plName(p));
            b.innerHTML = '<i class="fa-solid ' + (p.icon || 'fa-location-dot') + '" aria-hidden="true"></i><span>' + esc(plName(p)) + '</span>';
            b.addEventListener('click', (e) => { e.stopPropagation(); go(() => travel(p)); });
            if (row) { row.appendChild(b); return; }
            const [x, y] = FAN[1 + (i % 5)], col = 1 + Math.floor(i / 5);
            b.style.setProperty('--x', (x + col * 172) + 'px'); b.style.setProperty('--y', y + 'px');
            b.style.setProperty('--wait', (90 + i * 26) + 'ms');
            wrist.appendChild(b);
        });
        // 世界頻道那條：顯示最新一條，點了打開頻道（看最近幾條＋發話）
        const talk = document.createElement('button');
        talk.type = 'button'; talk.className = 'lw-talk'; talk.setAttribute('aria-label', '世界頻道');
        talk.innerHTML = '<i class="fa-solid fa-tower-broadcast lw-talk-ic" aria-hidden="true"></i><span></span><i class="fa-solid fa-paper-plane" aria-hidden="true"></i>';
        talk.addEventListener('click', (e) => { e.stopPropagation(); openChannel(true); });   // 從這條本身往上長出頻道，手環不收
        wrist.appendChild(talk);
        wrist.classList.toggle('is-open', opened);
        feed();
    }
    function setOpen(v) {
        opened = !!v;
        if (!wrist) return;
        if (opened && plSig() !== _plSig) build();   // 地點清單變了（買了房子、廣場鎖了）才重排
        wrist.classList.toggle('is-open', opened);
        wrist.querySelector('.lw-orb')?.setAttribute('aria-expanded', String(opened));
        if (opened) paintPlaces(); else closeChannel();
        left?.classList.toggle('lw-dial', opened);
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
        let p = left?.querySelector('.lw-chan');
        if (p) return p;
        p = document.createElement('div');
        p.className = 'lw-chan'; p.hidden = true;
        p.innerHTML = '<div class="lw-chan-head"><i class="fa-solid fa-tower-broadcast" aria-hidden="true"></i><b>世界頻道</b><button type="button" class="lw-chan-close" aria-label="關閉">×</button></div><div class="lw-chan-list"></div>'
            + '<form class="lw-chan-say"><input type="text" maxlength="80" enterkeyhint="send" placeholder="在世界頻道說點什麼…" aria-label="在世界頻道發話"><button type="submit" aria-label="送出"><i class="fa-solid fa-paper-plane" aria-hidden="true"></i></button></form>';
        p.querySelector('.lw-chan-close').addEventListener('click', (e) => { e.stopPropagation(); closeChannel(); });
        p.querySelector('.lw-chan-say').addEventListener('submit', (e) => {
            e.preventDefault(); e.stopPropagation();
            const inp = p.querySelector('.lw-chan-say input'), t = inp.value.trim();
            if (!t || !win.VoidTerminal?.addFeedEntry) return;
            if (in404()) { win.VoidTerminal.addFeedEntry('ME', garble(t), { raw: t }); puzzled(); }
            else win.VoidTerminal.addFeedEntry('ME', t);
            inp.value = '';
            markRead();
        });
        p.addEventListener('pointerdown', (e) => e.stopPropagation());
        left.appendChild(p);
        return p;
    }
    function paintChannel() {
        const p = left?.querySelector('.lw-chan');
        if (!p || p.hidden) return;
        const log = feedLog(), list = p.querySelector('.lw-chan-list');
        list.innerHTML = log.length ? log.map(e => {
            const tag = String(e.tag).toUpperCase(), echo = tag === 'ECHO';
            if (tag === 'ME') return '<div class="lw-chan-row is-me"><b>我</b><span>' + esc(e.text) + '</span></div>';
            return '<div class="lw-chan-row' + (echo ? ' is-echo' : '') + '"><i class="fa-solid ' + (echo ? 'fa-wave-square' : 'fa-tower-broadcast') + '" aria-hidden="true"></i><span>' + esc(e.text) + '</span></div>';
        }).join('') : '<div class="lw-chan-empty"><i class="fa-solid fa-tower-broadcast" aria-hidden="true"></i>世界頻道待機中<br>在底下說點什麼，管理員下次跟你聊天時會順便接話。</div>';
        list.scrollTop = list.scrollHeight;   // 跟遊戲的頻道框一樣：舊的在上、最新的在最下面
    }
    // 頻道從那條本身往上長：面板對齊那條的左右和底邊，最底下的發話框就落在那條原本的位置
    function openChannel(focus) {
        const p = chanPanel(), bar = wrist?.querySelector('.lw-talk');
        if (bar && left) {
            const L = left.getBoundingClientRect(), r = bar.getBoundingClientRect();
            p.style.setProperty('--cl', Math.round(r.left - L.left) + 'px');
            p.style.setProperty('--cw', Math.round(r.width) + 'px');
            p.style.setProperty('--cb', Math.round(L.bottom - r.bottom) + 'px');
        }
        p.hidden = false; left.classList.add('lw-reading'); wrist?.classList.add('is-chat'); paintChannel(); markRead();
        if (focus && !PHONE.matches) p.querySelector('.lw-chan-say input')?.focus({ preventScroll: true });   // 手機不自動跳鍵盤
    }
    function closeChannel() { const p = left?.querySelector('.lw-chan'); if (p) p.hidden = true; left?.classList.remove('lw-reading'); wrist?.classList.remove('is-chat'); }

    // ── 編輯日常：挑哪幾個日常放進手環（可以一個都不放；狀態檔案、編輯日常常駐）──
    function openPicker() {
        if (!left) return;
        left.querySelector('.lw-pick')?.remove();
        let draft = chosen();
        const ov = document.createElement('div');
        ov.className = 'lw-pick';
        ov.innerHTML = '<div class="lw-pick-card" role="dialog" aria-label="我的日常"><button type="button" class="lw-pick-close" aria-label="關閉">×</button><h3>我的日常</h3><p>想把哪些放進手環？可以複選，也可以一個都不放。</p><div class="lw-pick-list"></div><div class="lw-pick-foot"><button type="button" data-a="all">全選</button><button type="button" data-a="none">全不選</button><button type="button" class="lw-pick-ok" data-a="ok">完成</button></div></div>';
        const paint = () => {
            ov.querySelector('.lw-pick-list').innerHTML = ITEMS.map(i => '<button type="button" class="lw-pick-item" data-k="' + i.id + '" aria-pressed="' + draft.includes(i.id) + '"><i class="fa-solid ' + i.icon + '" aria-hidden="true"></i>' + esc(i.name) + '<em>' + (draft.includes(i.id) ? '<i class="fa-solid fa-check"></i>' : '') + '</em></button>').join('');
        };
        const close = () => ov.remove();
        ov.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target === ov) close(); });
        ov.addEventListener('click', (e) => {
            e.stopPropagation();
            const it = e.target.closest('.lw-pick-item'), a = e.target.closest('[data-a]')?.dataset.a;
            if (e.target.closest('.lw-pick-close')) return close();
            if (it) { const k = it.dataset.k; draft = draft.includes(k) ? draft.filter(x => x !== k) : draft.concat(k); paint(); return; }
            if (a === 'all') { draft = ITEMS.map(i => i.id); paint(); }
            else if (a === 'none') { draft = []; paint(); }
            else if (a === 'ok') {
                const keep = ITEMS.map(i => i.id).filter(k => draft.includes(k));
                if (win.AUI.lsSet(DAILY_KEY, JSON.stringify(keep), '手環的日常') !== false) { close(); build(); }
            }
        });
        paint();
        left.appendChild(ov);
    }

    // ── 新頻道訊息：手環亮紅點（電腦版頻道鈕、手機版頻道那顆也亮），頻道開著就直接刷新、算已讀 ──
    function feed() {
        if (!wrist) return;
        const p = left?.querySelector('.lw-chan');
        if (p && !p.hidden) { paintChannel(); const log = feedLog(); if (log.length && sig(log[log.length - 1]) !== (localStorage.getItem(SEEN_KEY) || '')) win.AUI.lsSet(SEEN_KEY, sig(log[log.length - 1]), '世界頻道看到哪一條'); }
        const on = unread(), log = feedLog(), last = log[log.length - 1];
        wrist.querySelector('.lw-orb')?.classList.toggle('is-new', on);
        const bar = wrist.querySelector('.lw-talk');
        if (bar) {
            bar.classList.toggle('is-new', on);
            bar.querySelector('span').textContent = last ? (String(last.tag).toUpperCase() === 'ME' ? '我：' : '') + last.text : '世界頻道：說點什麼…';
        }
    }

    function onOutside(e) {
        if (!left || !wrist) return;
        if (opened && !wrist.contains(e.target)) setOpen(false);
        const p = left.querySelector('.lw-chan');
        if (p && !p.hidden && !p.contains(e.target) && !wrist.contains(e.target)) { closeChannel(); setOpen(false); }
    }
    function mount(el) {
        el = el || document.querySelector('.lobby-left.lstage-on');
        if (!el) return;
        if (left && left !== el) unmount();
        left = el;
        if (!wrist || !wrist.isConnected) {
            wrist = document.createElement('div');
            wrist.className = 'lw-wrist';
            left.appendChild(wrist);
            left.addEventListener('pointerdown', onOutside);
        }
        left.classList.add('lw-on');
        opened = false;
        build();
    }
    function unmount() {
        if (left) {
            left.removeEventListener('pointerdown', onOutside);
            left.classList.remove('lw-on', 'lw-dial', 'lw-reading');
            left.querySelectorAll('.lw-chan, .lw-pick').forEach(n => n.remove());
        }
        wrist?.remove(); wrist = null; left = null; opened = false;
    }
    PHONE.addEventListener?.('change', () => { if (wrist) { opened = false; left?.classList.remove('lw-dial'); build(); } });
    // Esc：先關頻道和編輯日常（它們的鈕名帶 close，AUI 會按），手環展開時收起
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && opened && !left?.querySelector('.lw-pick')) { setOpen(false); e.preventDefault(); } });

    win.LobbyWrist = window.LobbyWrist = { mount, unmount, feed, open: () => setOpen(true), close: () => setOpen(false) };
    // 大廳可能比這支先建好（舞台早就掛了）→ 載入時補掛一次
    if (document.querySelector('.lobby-left.lstage-on')) mount();
})();
