// 新玩家第一次進場的橋接劇本：開場落進 404 之後演一次，演完把操作交給玩家（之後不再演）。
//   誰叫：core/aurelia_gate.js 開場的完整版落地進 404（landed404）時叫 LobbyIntro.play()。
//   只在走路模式的舞台上演（.lobby-left.lstage-on）；立繪模式沒有手環、也沒有能點亮的家具，直接不演。
//   台詞寫死在 STEPS，不叫模型。字照大廳原本的對話框顯示（VoidTerminal.playSequence 打字、名牌、立繪），
//   上面蓋一層透明的點擊層 .li-catch：演的時候點哪裡都是「下一句」，大廳的走路、右邊那排、上面的鈕都點不到。
//   一段一段：
//     404 裡柴郡三句 → 手環出現（最後一句才出現，玩家點一下展開，再點一下收起）
//     → 404 雜訊轉場回純白大廳（VoidTerminal.restoreLobby('hall')）→ 世界門和主角之間的地上撕開裂縫、柴郡的大肥貓型態冒出來講一句
//       （LobbyCheshireCat：字在打時嘴一開一合、那句打完大笑一下；換下一個人講之前縮回去、裂縫合上；立繪那格空著）
//     → 愛麗絲兩句 → 瀅瀅兩句 → 世界門、手環上的書咖和 404 各亮一下 → 柴郡一句字幕 → 交給玩家。
//   右上「略過」隨時結束：還在 404 就送回大廳，手環照常露出來。
//   演完或略過都記 DONE_KEY；沒有計時器常駐，演完拆乾淨。
(function () {
    'use strict';
    const win = window.parent || window;
    const doc = win.document || document;
    const DONE_KEY = 'aurelia_intro_done_v1';

    // 一句一列；who＝名牌，pic＝立繪（lobby_stage 的 ASSET 鍵），沒 pic＝只剩聲音（立繪收起來）
    const STEPS = [
        { who: '柴郡', pic: 'cheshire', say: '……誰准你從這裡掉進來的。' },
        { who: '柴郡', pic: 'cheshire', say: '正常人登入是落在大廳，一片白的那個。你落在我的垃圾桶裡。' },
        { who: '柴郡', pic: 'cheshire', say: '系統不知道該把你送去哪。我也不知道。' },
        { who: '柴郡', pic: 'cheshire', say: '戴著。沒有這個，你在外面連杯咖啡都買不到。' },
        { who: '柴郡', pic: 'cheshire', say: 'ID 是新的，紀錄是空的。空得太乾淨會被人多看兩眼——找點事做，讓它看起來像有人在過日子。' },
        { who: '柴郡', pic: 'cheshire', say: '還有，別跟人說你是從這裡出去的。我很忙。' },
        { who: '柴郡', pic: 'cheshire', say: '點一下，會展開。要去哪、找誰，都在裡面。', band: true },
        { act: 'tapBand' },
        { act: 'toHall' },
        { who: '柴郡', say: '門在右邊，雖然你應該用不到。想回來，手環上點 404。', cat: true },   // cat＝在大廳地上撕開裂縫冒出大肥貓講（lobby_cheshire_cat.js）
        { who: '愛麗絲', pic: 'alice', say: '歡迎來到純白大廳。您的城市 ID 已同步，認知檔案無異常。' },
        { who: '愛麗絲', pic: 'alice', say: '這裡是世界門。想去哪個世界，告訴我就好。今天不去也可以。' },
        { who: '瀅瀅', pic: 'ying', say: '哇、新面孔！你是新來的委託人嗎？' },
        { who: '瀅瀅', pic: 'ying', say: '我是視差書咖的店長，也是駐店小說家——最近店裡忙到我一個字都寫不出來……啊，不管啦，有空來坐！' },
        { act: 'spots' },
        { who: '柴郡', say: '對了。你看得到哪裡不對勁，對吧？他們看不到。看到了，記下來。', sub: true },
    ];

    let R = null;   // 正在演的這一場：{ left, tab, catch, i, typing, wait, timers, done }

    const done = () => { try { return localStorage.getItem(DONE_KEY) === '1'; } catch (e) { return false; } };
    const LS = () => win.LobbyStage || window.LobbyStage;
    const VT = () => win.VoidTerminal || window.VoidTerminal;
    const later = (fn, ms) => { if (!R) return; const r = R; r.timers.push(setTimeout(() => { if (R === r) fn(); }, ms)); };
    const sleep = (ms) => new Promise(res => later(res, ms));
    function fxOff() { try { return localStorage.getItem('aurelia_reveal_fx') === '0' || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }

    // 等舞台掛好、站在指定場景（開場落地時舞台剛換進 404，可能還差幾格）
    async function waitScene(scene, ms) {
        const t0 = Date.now();
        while (Date.now() - t0 < ms) {
            const L = LS();
            if (L && L.isActive && L.isActive() && (!scene || (L._S && L._S.scene === scene))) return true;
            await new Promise(r => setTimeout(r, 120));
        }
        return false;
    }

    function build() {
        const left = doc.querySelector('.lobby-left.lstage-on');
        const tab = doc.getElementById('aurelia-home-tab') || (left && left.parentElement);
        if (!left || !tab) return null;
        const c = doc.createElement('div');
        c.className = 'li-catch';
        c.innerHTML = '<button type="button" class="li-skip" title="略過">略過</button>' +
            '<div class="li-rings"></div><div class="li-hint" hidden></div><div class="li-sub" hidden><b></b><span></span></div>';
        tab.appendChild(c);
        left.classList.add('li-on', 'li-noband');
        c.querySelector('.li-skip').addEventListener('click', (e) => { e.stopPropagation(); skip(); });
        c.addEventListener('click', onTap);
        return { left, tab, catch: c, i: -1, typing: false, wait: null, timers: [] };
    }

    // ── 對話框：大廳原本那個（名牌、打字、▼），立繪換成說話的人 ──
    function portrait() { return R && R.left.querySelector('.lstage-talk-portrait:not(.is-out)'); }
    function setPic(key) {
        const p = portrait(); if (!p) return;
        const A = LS()?._b?.ASSET;
        if (!key || !A || !A[key]) { p.classList.add('li-gone'); return; }
        p.classList.remove('li-gone', 'is-doll', 'is-px');
        p.classList.add('is-bust');
        if (p.getAttribute('src') !== A[key]) p.src = A[key];
    }
    function sayLine(st) {
        const L = LS(), V = VT();
        if (!L || !V || !V.playSequence) { next(); return; }
        R.left.classList.remove('lstage-dlg-hidden');
        L.showDialog();
        setPic(st.pic);
        const nx = doc.getElementById('iris-next'); if (nx) nx.style.display = 'none';
        const type = () => {
            if (!R) return;
            if (st.cat) R.cat?.talk(true);   // 大肥貓：打字時嘴一開一合
            R.typing = true; R.cur = st.say;
            V.playSequence('[Char|' + st.who + '|smirk|' + st.say + ']', () => {
                if (!R) return;
                R.typing = false;
                if (st.cat && R.cat) { R.cat.talk(false); R.cat.laugh(); }   // 這句講完才大笑一下
                const n = doc.getElementById('iris-next'); if (n) { n.textContent = '▼'; n.style.display = 'block'; }
            });
        };
        // 大肥貓第一次出來：先撕開、臉浮出來（約 1.3 秒），才開口；這段點擊不算
        if (st.cat && !R.cat) {
            catSay();
            if (R.cat && !fxOff()) {
                V.playSequence('[Char|' + st.who + '|smirk|\u00a0]');   // 停掉 restoreLobby 那段還在打的旁白，框裡先空著
                R.wait = 'busy'; later(() => { if (R) R.wait = null; type(); }, 1300);
                return;
            }
        }
        type();
    }
    // 大肥貓：站在世界門底座前、主角頭頂上面，橫的跟主角對齊；高度約主角 1.06 倍（頂到腳底，耳朵在團裡），不比底座寬；
    //   腳底不碰主角、不碰對話框。眼睛看主角那邊
    function catSay() {
        const CC = win.LobbyCheshireCat || window.LobbyCheshireCat;
        if (!CC || !R) return;
        if (R.cat) return;
        const L = LS(), S = L && L._S, box = R.catch.getBoundingClientRect();
        const pl = S && S.player && S.player.el, map = R.left.querySelector('img.lstage-map');
        if (!pl || !map) return;
        const ped = R.left.querySelector('img.lstage-obj[src*="pedestal"]');
        const p = pl.getBoundingClientRect(), e = ped ? ped.getBoundingClientRect() : null;
        const dl = doc.getElementById('iris-dialogue-box'), d = dl && dl.offsetParent ? dl.getBoundingClientRect() : null;
        const [CW, CH] = CC.TALK_SIZE, B = CC.TALK_BOX;
        let h = p.height * 1.06 * CH / (B.b - B.t);   // 1.06＝那一團（頂到腳底）約主角 1.06 倍高；耳朵在團裡，頂邊比以前低
        if (e && e.width) h = Math.min(h, e.width / ((B.r - B.l) / CW) * CH / CW);   // 那一團不比底座寬
        const w = h * CW / CH;
        const bottom = Math.min(p.top - 6, d && d.top > p.top - 200 ? d.top - 4 : Infinity);
        const top = bottom - h * B.b / CH;
        const cx = p.left + p.width / 2 - box.left, cy = top + h * 172 / CH - box.top;
        R.cat = CC.mount(R.catch, { cx, cy, w }, map, { mode: 'talk', look: [0, 1] });   // 掛在點擊層自己那層（亮圈那層會被 clearRings 清空）
    }
    function hideBox() {
        const p = portrait(); if (p) p.classList.remove('li-gone');
        LS()?.hideDialog?.();
    }

    // ── 手環：最後一句才出現；點一下展開，再點一下收起 ──
    const orb = () => R && R.left.querySelector('.lw-orb');
    function ring(el, label, cls) {
        if (!R || !el) return null;
        const box = R.catch.getBoundingClientRect(), r = el.getBoundingClientRect();
        if (!r.width) return null;
        const d = doc.createElement('div');
        d.className = 'li-ring' + (cls ? ' ' + cls : '');
        const pad = 8;
        d.style.left = (r.left - box.left - pad) + 'px'; d.style.top = (r.top - box.top - pad) + 'px';
        d.style.width = (r.width + pad * 2) + 'px'; d.style.height = (r.height + pad * 2) + 'px';
        if (label) { const t = doc.createElement('span'); t.textContent = label; d.appendChild(t); }
        R.catch.querySelector('.li-rings').appendChild(d);
        return d;
    }
    const clearRings = () => { if (R) R.catch.querySelector('.li-rings').innerHTML = ''; };
    function hint(text) { if (!R) return; const h = R.catch.querySelector('.li-hint'); h.textContent = text || ''; h.hidden = !text; }
    function showBand() {
        if (!R) return;
        R.left.classList.remove('li-noband');
        R.left.classList.add('li-bandin');
        later(() => R && R.left.classList.remove('li-bandin'), 1200);
    }
    function inside(el, e) { if (!el) return false; const r = el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }

    // 要亮的那顆在捲動的列表外面（手機的手環螢幕是直捲）：只捲那層列表自己，不動外層
    function bringIn(el) {
        let p = el && el.parentElement;
        while (p && R && p !== R.left) {
            const cs = getComputedStyle(p);
            const sx = (cs.overflowX === 'auto' || cs.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 2;
            const sy = (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && p.scrollHeight > p.clientHeight + 2;
            if (sx || sy) {
                const a = p.getBoundingClientRect(), b = el.getBoundingClientRect();
                if (sx && (b.left < a.left || b.right > a.right)) p.scrollLeft += (b.left + b.width / 2) - (a.left + a.width / 2);
                if (sy && (b.top < a.top || b.bottom > a.bottom)) p.scrollTop += (b.top + b.height / 2) - (a.top + a.height / 2);
                if (!(b.top < a.top || b.bottom > a.bottom || b.left < a.left || b.right > a.right)) { p = p.parentElement; continue; }
                return;
            }
            p = p.parentElement;
        }
    }

    // ── 一步一步走 ──
    async function next() {
        if (!R) return;
        R.i++;
        const st = STEPS[R.i];
        if (R.cat && !(st && st.cat)) {   // 大肥貓講完了：縮回去、裂縫合上，再換下一個
            const c = R.cat; R.cat = null; R.wait = 'busy';
            const r = R; await c.close(); if (R !== r) return;
            R.wait = null;
        }
        if (!st) { end(); return; }
        if (st.act === 'tapBand') {
            // 對話框收起來，免得蓋到手環；等玩家點手環
            hideBox();
            R.wait = 'orb';
            later(() => { if (R && R.wait === 'orb') ring(orb(), '', 'li-ring-orb'); }, 350);
            return;
        }
        if (st.act === 'toHall') {
            clearRings(); hint('');
            win.LobbyWrist?.close?.();
            hideBox();
            R.wait = 'busy';
            await sleep(450);
            const V = VT();
            if (V && V.get404State && V.get404State().active) V.restoreLobby('hall');
            else LS()?._b?.goScene?.('hall', null, 'arrive');
            await waitScene('hall', 4000);
            await sleep(900);   // restoreLobby 的雜訊轉場（580ms）和它自己那段旁白都過去了再開口
            R.wait = null;
            next();
            return;
        }
        if (st.act === 'spots') { spots(); return; }
        if (st.sub) { subtitle(st); return; }
        sayLine(st);
        if (st.band) showBand();
    }
    // 世界門、手環上的書咖、手環上的 404 各亮一下（家具那顆是舞台上的核心；另外兩顆在手環的地點那排）
    async function spots() {
        hideBox();
        R.wait = 'busy';
        await sleep(500);
        const core = R.left.querySelector('img.lstage-obj[src*="obj_core"]');
        ring(core, '世界門', 'li-ring-spot');
        await sleep(1300);
        clearRings();   // 手環展開會蓋到核心那一圈，先收掉
        win.LobbyWrist?.open?.();
        await sleep(fxOff() ? 150 : 700);
        const wr = R.left.querySelector('.lw-wrist');
        const cafe = wr && wr.querySelector('[data-pl="cafe"]'), r404 = wr && wr.querySelector('[data-pl="room404"]');
        bringIn(cafe); await sleep(60); ring(cafe, '書咖', 'li-ring-spot li-ring-in');
        await sleep(1200);
        clearRings();   // 一次亮一顆：列表捲過，上一圈就對不上了
        bringIn(r404); await sleep(60); ring(r404, '404', 'li-ring-spot li-ring-in li-ring-404');
        await sleep(1400);
        clearRings();
        win.LobbyWrist?.close?.();
        await sleep(400);
        R.wait = null;
        next();
    }
    function subtitle(st) {
        const s = R.catch.querySelector('.li-sub');
        s.querySelector('b').textContent = st.who;
        s.querySelector('span').textContent = st.say;
        s.hidden = false;
        R.catch.classList.add('li-last');
        requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('show')));
        R.wait = 'sub';
    }

    function onTap(e) {
        if (!R) return;
        e.stopPropagation();
        if (R.wait === 'busy') return;
        if (R.wait === 'orb') {
            if (!inside(orb(), e)) return;   // 這一步只認手環
            clearRings();
            orb().click();
            R.wait = 'opened';
            later(() => R && R.wait === 'opened' && hint('點一下別的地方繼續'), 700);
            return;
        }
        if (R.wait === 'opened') { R.wait = null; next(); return; }
        if (R.wait === 'sub') {
            R.wait = 'busy';
            const s = R.catch.querySelector('.li-sub'); s.classList.remove('show');
            later(end, fxOff() ? 0 : 500);
            return;
        }
        // 還在打字：先整句顯示（字已經打滿就算打完，免得剛好打完那一下的點擊被吃掉）
        if (R.typing && (doc.getElementById('iris-text') || {}).textContent !== R.cur) { doc.getElementById('iris-dialogue-box')?.click(); return; }
        next();
    }

    function teardown() {
        if (!R) return;
        const r = R; R = null;
        r.timers.forEach(clearTimeout);
        if (r.cat) { try { r.cat.destroy(); } catch (e) {} }
        r.catch.remove();
        r.left.classList.remove('li-on', 'li-noband', 'li-bandin');
        const p = r.left.querySelector('.lstage-talk-portrait'); if (p) p.classList.remove('li-gone');
        try { LS()?.hideDialog?.(); } catch (e) {}
        try { win.LobbyWrist?.close?.(); } catch (e) {}
    }
    let _resolve = null;
    function finish() {
        const A = win.AUI || window.AUI;
        if (A && A.lsSet) A.lsSet(DONE_KEY, '1', '新玩家開場演過了');
        teardown();
        const f = _resolve; _resolve = null; _running = null;
        if (f) f({ done: true });
    }
    function end() { finish(); }
    function skip() {
        if (!R) return;
        const V = VT();
        const in404 = !!(V && V.get404State && V.get404State().active);
        finish();
        if (in404 && V.restoreLobby) V.restoreLobby('hall');
    }

    // 演一次。回 Promise：演完或略過才 resolve。opts.force＝不管演過沒都演（測試用）
    let _running = null;
    function play(opts) {
        if (_running) return _running;
        if (done() && !(opts && opts.force)) return Promise.resolve({ skipped: true });
        _running = new Promise(async (res) => {
            _resolve = res;
            const ok = await waitScene('room404', 6000);
            if (!ok || !doc.querySelector('.lobby-left.lstage-on')) { _resolve = null; _running = null; res({ skipped: true, reason: 'no-stage' }); return; }
            R = build();
            if (!R) { _resolve = null; _running = null; res({ skipped: true, reason: 'no-stage' }); return; }
            try { VT()?.suspendIdle?.(); } catch (e) {}
            later(next, 500);
        });
        return _running;
    }

    const API = { play, skip, get busy() { return !!R; }, isDone: done, DONE_KEY };
    win.LobbyIntro = API; window.LobbyIntro = API;
})();
