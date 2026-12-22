// ============================================================
// os_cafe_guide.js — 書咖第一天導覽（瀅瀅聚光帶路）
// ------------------------------------------------------------
// 新開的店（菜單空、沒備過料、沒賣過）第一次打開書咖櫃檯窗時，瀅瀅陪著走一遍：
//   研發 → 進後廚做第一道（上架前試做不扣錢，規則在 os_cafe_kitchen.js 的 _freeNow）→ 菜單備料 → 選份數 → 備
//   → 人手（交給小機＝開「選店員」名單／我自己來）→ 等開賣 → 第一筆真的成交後翻「訪客」→ 完成。
// 走到哪一步照店裡真的資料判斷（菜單、備好的料、訪客紀錄、店員），不是照按鈕次數記：
//   中途關窗、重整、隔天再來都接得上；老店（已經有菜單或賣過）不會自己跳出來。
// 畫面：一塊聚光框框住要按的那顆（外面變暗、手指指著）＋窗底的瀅瀅和對話泡泡。
//   聚光和泡泡掛在櫃檯窗同一層的容器上（窗 3350、這層 3400、後廚 3450），進後廚時整層收起來。
//   收起導覽＝只剩一顆「找瀅瀅」；Esc 也是收起（先擋下，不讓 Esc 關掉櫃檯窗）。
// 台詞、四個表情、步驟順序照局外小樣原樣（交件資料夾的「瀅瀅開店_自由研發與人手」）；
//   正式店沒有小樣裡的示範客人，第七、九步改成等第一位真的客人。
// 不叫模型、不開計時器（只在櫃檯窗開著時觀察窗裡的畫面變化）、不寫書咖的存檔；自己的進度存 localStorage。
// 要排在 os_cafe.js、os_cafe_staff.js 後面。樣式在 css/os_cafe_guide.css（ocg-）。
// ============================================================
(function () {
    'use strict';
    const win = window.parent || window;

    const KEY = 'aurelia_cafe_guide_v1';   // { on, done, skip, fold, duty:'bot'|'self'|'', prepped }
    // 瀅瀅四個表情那張圖（sound-files cafe_guide_v1/yingying_guide_2x2.webp，鎖 commit）寫在 css/os_cafe_guide.css 的 .ocg-face
    const FACES = ['揮手', '提醒', '擔心', '開心'];   // 2×2：左上招呼、右上提示、左下擔心、右下開心
    const STEP_LABEL = ['開張', '研發', '備料', '份數', '備料', '人手', '值班', '開賣', '訪客'];

    const _A = () => win.AUI || window.AUI;
    const _C = () => win.OS_CAFE || window.OS_CAFE;
    const _B = () => { const C = _C(); return C && C._b; };
    const _S = () => win.OS_CAFE_STAFF || window.OS_CAFE_STAFF;

    function load() {
        try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return Object.assign({ on: false, done: false, skip: false, fold: false, duty: '', prepped: false }, v || {}); }
        catch (e) { return { on: false, done: false, skip: false, fold: false, duty: '', prepped: false }; }
    }
    function save(patch) {
        const st = Object.assign(load(), patch || {});
        const A = _A();
        const txt = JSON.stringify(st);
        if (A && A.lsSet) A.lsSet(KEY, txt, '書咖導覽走到哪');
        else { try { localStorage.setItem(KEY, txt); } catch (e) {} }
        return st;
    }

    // ── 店裡現在的樣子（每次重畫讀一次；只讀，不寫）──
    async function facts() {
        const B = _B(), S = _S();
        if (!B) return null;
        const now = Date.now(), today = B.dayNum(now), t = B.minOf(now);
        const [menu, stock, logs, staff] = await Promise.all([
            B.menu().catch(() => []), B.get('stock', {}), B.get('visits', []),
            S && S.get ? S.get().catch(() => null) : null,
        ]);
        let left = 0, next = 0, nextDay = null;
        (menu || []).forEach(m => {
            left += B.stockNow(stock || {}, m.id, today, t);
            next += B.stockNext(stock || {}, m.id, today, t);
            ((stock || {})[m.id] || []).forEach(b => { if (b.qty > 0 && (b.day > today || (b.day === today && b.t > t)) && (nextDay == null || b.day < nextDay)) nextDay = b.day; });
        });
        const sold = (logs || []).filter(l => l && !l.ev && l.price);
        sold.sort((a, b) => ((a.day || 0) - (b.day || 0)) || ((a.t || 0) - (b.t || 0)));   // 兩位一起來的同一分鐘：紀錄裡帶人來的那位寫在前面，第一位算他
        return { menu: menu || [], left, next, nextDay, today, sale: sold[0] || null, picked: !!(staff && staff.pick) };
    }

    // 店是不是新的：菜單空、沒備過料、沒賣過（老店不自己跳出來）
    const isNew = (f) => !f.menu.length && !f.left && !f.next && !f.sale;

    // ── 這一刻該做哪一步（照資料＋櫃檯窗現在開著哪一頁）──
    //   回 { i: 第幾步(0~9), sel: 要框的那顆, msg, face, extra: 泡泡裡多的按鈕 }
    function stepOf(f, st, box) {
        const tab = (box.querySelector('.oc-tab.on') || {}).dataset?.tab || 'menu';
        const tabSel = (k) => '.oc-tab[data-tab="' + k + '"]';
        if (!f.menu.length) {
            if (tab !== 'kitchen') return { i: 0, sel: tabSel('kitchen'), face: 0, msg: '歡迎來書咖！我是瀅瀅。<br>今天的第一道招牌，想請你來決定。先點<b>「研發」</b>吧！' };
            return { i: 1, sel: '.ock-enter', face: 1, msg: '<b>進後廚</b>隨你發揮！第一道上架前，試幾次都算我的。我在櫃檯等你。' };
        }
        const prepped = st.prepped || f.left > 0 || f.next > 0 || !!f.sale;
        if (!prepped) {
            if (tab !== 'menu') return { i: 2, sel: tabSel('menu'), face: 3, msg: '哇，你的第一道招牌！<br>試做我請客，接下來點<b>「備料」</b>，才有現貨能賣喔。' };
            const batch = box.querySelector('.oc-batch[data-kind="make"]');
            if (!batch && !box.querySelector('.ocsh-dlg .oc-make')) return { i: 2, sel: '.ocd-dish', face: 3, msg: '它就在這裡！<b>點開它</b>，我帶你備料，才有現貨能賣喔。' };
            if (!batch) return { i: 2, sel: '.ocsh-dlg .oc-make', face: 3, msg: '售價、一份料多少錢都寫在這。接下來點<b>「備料」</b>。' };
            const on = batch.querySelector('.oc-num.on');
            if (!on) {
                const cap = batch.querySelectorAll('.oc-num:not([disabled])').length;
                if (!cap) return { i: 3, sel: '.oc-batch[data-kind="make"]', face: 2, msg: '咦，這一道現在備不了……下面寫了原因，看一下喔。' };
                const n = Math.min(3, cap);
                return { i: 3, sel: '.oc-batch[data-kind="make"] .oc-num[data-n="' + n + '"]', allow: '.oc-batch[data-kind="make"] .oc-num', face: 1, msg: '先試著備 <b>' + n + ' 份</b>吧。也可以自己選，做太多會過期喔。' };
            }
            const txt = (batch.querySelector('.oc-batch-cost') || {}).textContent || '';
            const cost = (txt.match(/材料\s*(\d+)/) || [])[1], sta = (txt.match(/體力\s*(\d+)/) || [])[1];
            return { i: 4, sel: '.oc-batch[data-kind="make"] .oc-batch-go', allow: '.oc-batch[data-kind="make"] .oc-num', face: 1,
                msg: '這批要花 <b>' + (cost || '?') + ' 元</b>' + (sta ? '和 ' + sta + ' 點體力' : '') + '。按<b>「備」</b>確認。' };
        }
        const duty = st.duty || (f.picked ? 'bot' : '');
        if (!duty) {
            if (tab !== 'crew') return { i: 5, sel: tabSel('crew'), face: 2, msg: '等等，好像還少了什麼……啊，<b>誰來顧店</b>呀？點一下「人手」吧。' };
            if (box.querySelector('.ocs-picker')) return { i: 6, sel: '.ocs-picker', allowAll: true, face: 0, msg: '挑一位來顧店吧。他會照時間上班，缺料會提醒你。', extra: 'self' };
            return { i: 6, sel: '.ocs-frame.is-empty', face: 0, msg: '想去逛逛，就交給<b>小機</b>。想守著第一位客人，也能自己來。先不用急著請人。', extra: 'duty' };
        }
        if (!f.sale) {
            const when = f.left > 0 ? '現在就在' : f.nextDay === f.today ? '今天 09:00' : f.nextDay != null ? '明早 09:00' : '';
            return { i: 7, sel: '', face: 3, msg: (duty === 'bot' ? '小機接班了！' : '那我陪你等！') + (when ? '這批<b>' + when + '</b>開賣。' : '') + '第一位客人來了，我再叫你喔。' };
        }
        if (tab !== 'log') return { i: 8, sel: tabSel('log'), face: 0, msg: '叮鈴！第一位客人來了。翻開<b>「訪客」</b>，看看他留了什麼話。' };
        const who = f.sale && f.sale.name ? '「' + _esc(f.sale.name) + '」是你的第一位客人！' : '第一筆生意！';
        const row = f.sale && f.sale.id && box.querySelector('.oc-item[data-id="' + String(f.sale.id).replace(/["\\]/g, '') + '"]') ? '.oc-item[data-id="' + String(f.sale.id).replace(/["\\]/g, '') + '"]' : '.oc-item:not(.ev)';
        return { i: 9, sel: row, face: 3, msg: who + '<br>嗯……我的下一本小說，就從這裡開始吧。', last: true };
    }

    const _esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ── 畫面 ──
    let G = null;   // { box, host, layer, beam, finger, aside, obs, step, busy, again, kitchen }

    function _hostOf(box) { return box.parentElement || box.ownerDocument.body; }
    // 容器有可能被縮放：把畫面上的位置換回容器自己的座標
    function _local(host, r) {
        const h = host.getBoundingClientRect();
        const kx = host.offsetWidth && h.width ? host.offsetWidth / h.width : 1, ky = host.offsetHeight && h.height ? host.offsetHeight / h.height : 1;
        const fixed = host === host.ownerDocument.body;
        return { x: (r.left - (fixed ? 0 : h.left)) * kx, y: (r.top - (fixed ? 0 : h.top)) * ky, w: r.width * kx, h: r.height * ky };
    }

    function attach(box) {
        if (!box) return;
        const st = load();
        if (st.done || st.skip) return;
        detach();
        const doc = box.ownerDocument, host = _hostOf(box);
        const layer = doc.createElement('div');
        layer.className = 'ocg-layer' + (host === doc.body ? ' ocg-fixed' : '');
        layer.hidden = true;
        layer.innerHTML = '<div class="ocg-beam" hidden><i class="ocg-finger fa-solid fa-hand-pointer" aria-hidden="true"></i></div>' +
            '<div class="ocg-aside" aria-live="polite"></div>';
        host.appendChild(layer);
        G = { box, host, layer, beam: layer.querySelector('.ocg-beam'), finger: layer.querySelector('.ocg-finger'), aside: layer.querySelector('.ocg-aside'), obs: null, step: null, busy: false, again: false, kitchen: false, started: !!st.on };
        // 窗裡畫面一變（換頁、展開備料、挑份數、店員名單）就重看一次；窗被拆掉就收
        G.obs = new (doc.defaultView || win).MutationObserver(() => { if (!box.isConnected) return detach(); _soon(); });
        G.obs.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'disabled'] });
        box.addEventListener('click', _guard, true);
        G.aside.addEventListener('click', _onAside);
        G.onKey = (e) => {
            if (e.key !== 'Escape' || !G || G.layer.hidden || load().fold) return;
            e.preventDefault();   // 先收起導覽，這一下 Esc 不關櫃檯窗
            _fold(true);
        };
        doc.addEventListener('keydown', G.onKey);
        G.onResize = () => _place();
        (doc.defaultView || win).addEventListener('resize', G.onResize);
        G.ro = new ((doc.defaultView || win).ResizeObserver)(() => _place());
        G.ro.observe(box);
        G.onScroll = () => _place();   // 訪客簿、小窗是裡面那格在捲，捲動不會往上冒，用 capture 才聽得到
        box.addEventListener('scroll', G.onScroll, { passive: true, capture: true });
        _soon();
    }
    function detach() {
        if (!G) return;
        const g = G; G = null;
        try { g.obs && g.obs.disconnect(); } catch (e) {}
        try { g.ro && g.ro.disconnect(); } catch (e) {}
        try { g.box.removeEventListener('click', _guard, true); } catch (e) {}
        try { g.box.ownerDocument.removeEventListener('keydown', g.onKey); } catch (e) {}
        try { (g.box.ownerDocument.defaultView || win).removeEventListener('resize', g.onResize); } catch (e) {}
        try { g.box.removeEventListener('scroll', g.onScroll, { capture: true }); } catch (e) {}
        try { clearTimeout(g.t); } catch (e) {}
        g.layer.remove();
    }
    // 後廚蓋上來時整層收起來，回來再重看
    function kitchen(on) {
        if (!G) return;
        G.kitchen = !!on;
        if (on) { G.layer.hidden = true; return; }
        G.sig = '';   // 剛從後廚回來，上一步的答案不算數（可能已經上架了）
        _soon();
    }

    // 櫃檯窗現在走到哪：哪一頁、小窗／份數／店員名單開了沒。這幾樣沒變＝步驟也沒變
    const _sigOf = (box) => [(box.querySelector('.oc-tab.on') || {}).dataset?.tab].concat(['.ocsh-dlg', '.oc-batch', '.oc-num.on', '.ocs-picker', '.ocs-frame.is-empty'].map(q => +!!box.querySelector(q))).join();
    function _soon() {
        if (!G) return;
        G.stale = true;   // 畫面變了、步驟還沒重算
        clearTimeout(G.t);
        G.t = setTimeout(_sync, 60);
    }
    async function _sync() {
        if (!G) return;
        if (G.busy) { G.again = true; return; }
        G.busy = true;
        try {
            const g = G;
            g.stale = false;
            const st = load();
            if (st.done || st.skip) { detach(); return; }
            const f = await facts();
            if (G !== g || !f) return;
            if (!st.on) {
                if (!isNew(f)) { detach(); return; }   // 老店不自己跳出來
                save({ on: true });
            }
            if (!st.prepped && (f.left > 0 || f.next > 0)) save({ prepped: true });
            if (!st.duty && f.picked) save({ duty: 'bot' });
            const s = stepOf(f, load(), g.box);
            g.step = s; g.sig = _sigOf(g.box);
            if (g.kitchen || !g.box.isConnected) { g.layer.hidden = true; return; }
            _paint(s, load());
        } catch (e) {
            console.warn('[CafeGuide] 導覽沒畫成', e);
        } finally {
            if (G) { G.busy = false; if (G.again) { G.again = false; _soon(); } }
        }
    }

    // 🚨 不在櫃檯窗裡的元素上加 class：窗裡的變化會叫導覽重看，自己改自己會一直重畫。框起來的樣子全靠聚光框
    function _paint(s, st) {
        const g = G;
        g.layer.hidden = false;
        if (st.fold) {
            g.beam.hidden = true;
            g.aside.className = 'ocg-aside ocg-folded';
            g.aside.innerHTML = '<button type="button" class="ocg-resume" data-ocg="resume"><i class="fa-solid fa-comment-dots"></i> 找瀅瀅</button>';
            _place();
            return;
        }
        const n = Math.min(s.i + 1, 9);
        const pct = Math.round(n * 100 / 9);
        const foot = s.last ? '<span class="ocg-done"><i class="fa-solid fa-check"></i> 開店完成</span>' : STEP_LABEL[Math.min(s.i, 8)] + '<span class="ocg-num">' + n + ' / 9</span>';
        const extra = s.extra === 'duty'
            ? '<div class="ocg-pick"><button type="button" data-ocg="bot"><i class="fa-solid fa-robot"></i><span>交給小機<small>幫忙顧店，提醒你補貨</small></span><i class="fa-solid fa-chevron-right"></i></button>' +
              '<button type="button" data-ocg="self"><i class="fa-solid fa-user"></i><span>我自己來<small>自己留意庫存和來客</small></span><i class="fa-solid fa-chevron-right"></i></button></div>'
            : s.extra === 'self' ? '<div class="ocg-pick"><button type="button" data-ocg="self"><i class="fa-solid fa-user"></i><span>還是我自己來<small>先不排店員</small></span><i class="fa-solid fa-chevron-right"></i></button></div>' : '';
        g.aside.className = 'ocg-aside';
        g.aside.innerHTML =
            '<div class="ocg-face" data-face="' + s.face + '" role="img" aria-label="瀅瀅' + FACES[s.face] + '"></div>' +
            '<div class="ocg-bubble"><b class="ocg-name"><i class="fa-solid fa-star"></i> 瀅瀅</b>' +
              '<p>' + s.msg + '</p>' + extra +
              '<span class="ocg-meter" aria-hidden="true"><span></span></span>' +
              '<div class="ocg-foot"><small>' + foot + '</small>' +
                (s.last ? '<button type="button" class="ocg-next" data-ocg="finish">謝謝瀅瀅 ♡</button>'
                        : '<span class="ocg-acts"><button type="button" class="ocg-skip" data-ocg="skip">不用導覽了</button><button type="button" class="ocg-next" data-ocg="fold">收起導覽 ﹀</button></span>') +
              '</div></div>';
        g.aside.querySelector('.ocg-meter > span').style.width = pct + '%';   // 進度條長度跟著步驟算，只能在這裡給
        const goal = s.sel ? g.box.querySelector(s.sel) : null;
        g.goal = goal;
        if (goal) {
            // 被窗底的瀅瀅擋住、或捲出去了：把要按的那顆捲到看得到的地方
            const body = goal.closest('.ocsh-dlgbody, .ocb-list') || g.box.querySelector('.oc-body');   // 在小窗、訪客簿的清單裡就捲那一格
            if (body && body.contains(goal)) {
                const r = goal.getBoundingClientRect(), b = body.getBoundingClientRect(), a = g.aside.getBoundingClientRect();
                const bottom = Math.min(b.bottom, a.top || b.bottom) - 10;
                if (r.bottom > bottom) body.scrollTop += r.bottom - bottom;
                else if (r.top < b.top + 6) body.scrollTop -= (b.top + 6 - r.top);
            }
        }
        _place();
    }

    // 聚光框、手指、瀅瀅那一塊的位置：跟著櫃檯窗和要按的那顆
    function _place() {
        if (!G || G.layer.hidden) return;
        const g = G, br = g.box.getBoundingClientRect();
        const bx = _local(g.host, br);
        // 瀅瀅平常貼在櫃檯窗底下那一段，寬度跟窗一樣；要按的那顆在下半、捲不上來會被她擋住時，她改站到窗的上面
        Object.assign(g.aside.style, { left: bx.x + 'px', width: bx.w + 'px', top: '', bottom: '' });
        const goal = g.goal && g.goal.isConnected && !load().fold ? g.goal : null;
        const ah = g.aside.getBoundingClientRect().height || 0;
        const gr = goal ? goal.getBoundingClientRect() : null;
        const up = !!(gr && gr.height && gr.bottom > br.bottom - ah - 6 && gr.top > br.top + br.height * .45);
        g.aside.classList.toggle('ocg-up', up);
        if (up) {
            const body = g.box.querySelector('.oc-body');
            const top = body ? _local(g.host, body.getBoundingClientRect()).y : bx.y;
            g.aside.style.top = (top - 14) + 'px';
        } else g.aside.style.top = (bx.y + bx.h - g.aside.offsetHeight) + 'px';
        if (!goal) { g.beam.hidden = true; return; }
        const r = gr;
        if (!r.width || !r.height) { g.beam.hidden = true; return; }
        const p = _local(g.host, r), wide = p.w > 190, pad = wide ? 4 : 5;
        g.beam.hidden = false;
        Object.assign(g.beam.style, { left: (p.x - pad) + 'px', top: (p.y - pad) + 'px', width: (p.w + pad * 2) + 'px', height: (p.h + pad * 2) + 'px' });
        g.beam.style.setProperty('--ocg-round', (wide ? 16 : Math.min(22, p.h * .42)) + 'px');
        // 手指：下面有空就指在下面，不然在上面；寬的框（名單、整張卡）指在右邊
        const ar = g.aside.getBoundingClientRect();
        const vw = (g.box.ownerDocument.defaultView || win).innerWidth;
        const roomE = r.right + 50 < Math.min(br.right, vw), roomW = r.left - 50 > Math.max(br.left, 0);
        const dir = wide && roomE ? 'east' : wide && roomW ? 'west'
            : (!up && r.bottom + 51 > ar.top) ? 'above' : 'under';   // 兩邊都沒空（手機上整排寬的鈕）就指上下
        g.finger.className = 'ocg-finger fa-solid fa-hand-pointer ocg-' + dir;
    }

    // 導覽開著時，櫃檯窗裡只准按框起來那顆（和它允許的那幾顆）；關窗永遠可以
    function _guard(e) {
        if (!G || G.layer.hidden || load().fold) return;
        // 剛換頁、步驟還是上一步的：拿它來擋會把「換頁後馬上按進後廚」那一下吃掉。
        //   只是背景更新（人數、紅點）惹得重看、人還在同一處的，照舊擋，不然剛開窗那一兩秒框外都按得動
        if ((G.stale || G.busy) && G.sig !== _sigOf(G.box)) return;
        const t = e.target;
        if (!t.closest || t.closest('.oc-close')) return;
        if (t.closest('.ocsh-close')) return;   // 小窗的 ✕ 也永遠可以按：關掉就退回上一步
        const btn = t.closest('button, input, select, textarea, a, [data-ocs], .oc-item');
        if (!btn || !(btn.closest('.oc-tabs') || btn.closest('.oc-body') || btn.closest('.ocsh-dlg'))) return;
        const s = G.step || {};
        if (!s.sel) return;   // 這一步沒有要按的（等開賣）：隨她逛
        if (s.allowAll && G.goal && G.goal.contains(btn)) return;
        if (G.goal && (G.goal === btn || G.goal.contains(btn) || btn.contains(G.goal))) return;
        if (s.allow && btn.matches(s.allow)) return;
        e.preventDefault();
        e.stopPropagation();
        const bub = G.aside.querySelector('.ocg-bubble');
        if (bub) { bub.classList.remove('ocg-nudge'); void bub.offsetWidth; bub.classList.add('ocg-nudge'); }
    }

    function _fold(on) {
        save({ fold: !!on });
        _soon();
    }

    async function _onAside(e) {
        const b = e.target.closest('[data-ocg]');
        if (!b || !G) return;
        const act = b.dataset.ocg;
        if (act === 'fold') return _fold(true);
        if (act === 'resume') return _fold(false);
        if (act === 'finish') { save({ done: true, on: false }); detach(); return; }
        if (act === 'skip') {
            const A = _A();
            const yes = A && A.confirm ? await A.confirm('之後不會再自己跳出來。', { title: '不用導覽了', okText: '不用了' }) : true;
            if (!yes) return;
            save({ skip: true, on: false });
            detach();
            return;
        }
        if (act === 'self') { save({ duty: 'self' }); _soon(); return; }
        if (act === 'bot') {   // 交給小機＝打開「選店員」名單，選好了就算接班
            const pick = G.box.querySelector('.ocs-frame.is-empty[data-ocs="pick"]');   // 就是框起來那顆，替她按一下
            if (pick) pick.click();
            _soon();
        }
    }

    // 測試、設置用：從頭再走一次
    function reset() { save({ on: false, done: false, skip: false, fold: false, duty: '', prepped: false }); }

    const OS_CAFE_GUIDE = { attach, detach, kitchen, reset, state: load, _stepOf: stepOf, _isNew: isNew, KEY };
    win.OS_CAFE_GUIDE = OS_CAFE_GUIDE;
    if (win !== window) { try { window.OS_CAFE_GUIDE = OS_CAFE_GUIDE; } catch (e) {} }
})();
