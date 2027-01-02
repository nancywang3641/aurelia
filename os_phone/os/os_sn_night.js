// 29F 和 32F 共用樓層視窗，日班的背景刷新只更新原手記。
(function () {
    'use strict';
    const win = window.parent || window;
    const S = win.OS_SN_BOARD;
    const gate = () => win.OS_WORLDGATE;
    const topics = ['自由發想', '舊情重逢', '危險交易', '秘密邀約'];
    let root, body, books, current, page = 'order', seq = 0;
    let writerId = '', uid = '', running = false;
    const notices = new Map();
    const notes = new Map();

    function el(parent, tag, cls, text) {
        const node = parent.ownerDocument.createElement(tag);
        node.className = cls;
        if (text != null) node.textContent = text;
        parent.appendChild(node);
        return node;
    }
    function button(parent, label, fn, cls = 'snb-n-btn') {
        const b = el(parent, 'button', cls, label);
        b.type = 'button';
        b.onclick = fn;
        return b;
    }
    function field(label, tag) {
        const l = el(body, 'label', 'snb-n-field');
        el(l, 'span', '', label);
        return el(l, tag, '');
    }
    function select(label, pairs, value, change) {
        const s = field(label, 'select');
        pairs.forEach(([id, name]) => {
            const o = el(s, 'option', '', name);
            o.value = id;
            o.selected = String(id) === String(value);
        });
        s.onchange = () => change(s.value);
        return s;
    }
    function caption(text) { el(body, 'small', 'snb-n-caption', text); }
    function title(text) { el(body, 'h2', 'snb-h2', text); }
    function message(text) { el(body, 'div', 'snb-n-alert', text).setAttribute('role', 'status'); }

    function unmount() {
        seq++;
        root?.remove();
        root = body = null;
    }
    function mount(journal) {
        root = el(journal, 'div', 'snb-night');
        const bar = el(root, 'div', 'snb-btop');
        el(bar, 'span', 'snb-n-moon', '☾');
        const heading = el(bar, 'div', 'snb-bt');
        el(heading, 'strong', '', '夜間部');
        el(heading, 'small', '', '29F / 工作手記');
        button(bar, '回 32F', null, 'snb-staffbtn').dataset.snb = 'day';
        body = el(root, 'div', 'snb-body');
        const tabs = el(root, 'nav', 'snb-ftabs');
        for (const [id, name] of [['order', '企劃單'], ['world', '私人世界門'], ['books', '書架']]) {
            button(tabs, name, () => show(id), '').dataset.nightTab = id;
        }
        button(tabs, '隔離聊天', () => openChat(), '').dataset.nightChat = '';
        show(page);
    }
    async function show(next) {
        if (!root) return;
        const ticket = ++seq;
        page = next;
        const list = await gate().nightBooks();
        if (ticket !== seq) return;
        books = list;
        current = books.find(x => x.uid === uid) || books[0];
        uid = current?.uid || '';
        body.replaceChildren();
        body.scrollTop = 0;
        if (!current) page = 'books';
        root.querySelectorAll('[data-night-tab]').forEach(t => t.setAttribute('aria-current', String(t.dataset.nightTab === page)));
        if (page === 'books') return shelf(ticket);
        if (notices.has(uid)) {
            message(notices.get(uid));
            notices.delete(uid);
        }
        select('夜間書', books.map(x => [x.uid, x.name]), uid, value => { uid = value; show(page); });
        if (page === 'world') return events();
        order();
    }
    async function shelf(ticket) {
        title(books.length ? '夜間書架' : '選一本書開始');
        caption('取用既有世界的設定和地點，另外記錄夜間的事件與進度。也可以從空白開始。');
        for (const book of books) {
            button(body, book.name + '　·　' + book.cards.length + ' 件', () => {
                uid = book.uid; show('order');
            });
        }
        button(body, '＋　自己開新書', custom);
        const sources = (await S.bookList()).filter(x => x.places.length && !books.some(n => n.name === x.name));
        if (seq !== ticket || !sources.length) return;
        const source = select('從世界門取書底', sources.map(x => [x.uid, x.name]), null, () => {});
        button(body, '建立夜間副本', e => create(e.currentTarget, { source: source.value }), 'snb-n-primary');
    }
    async function create(btn, args) {
        const ticket = seq;
        btn.disabled = true;
        try {
            const id = await gate().newNightBook(args);
            if (ticket !== seq) return;
            uid = id;
            show('order');
        } catch (err) {
            if (ticket !== seq) return;
            btn.disabled = false;
            message(err.message);
        }
    }
    function custom() {
        seq++;
        body.replaceChildren();
        body.scrollTop = 0;
        title('新夜間書');
        const name = field('書名', 'input');
        name.maxLength = 24;
        const brief = field('世界設定', 'textarea');
        brief.rows = 5;
        brief.placeholder = '寫一段世界設定，或貼上含「## 地方」的完整視差世界種。';
        const places = field('地點（用頓號分隔，第一站是出發地）', 'input');
        places.placeholder = '每處最多 12 字';
        brief.oninput = () => {
            const full = /^##\s*地方/m.test(brief.value);
            places.parentElement.hidden = full;
            if (!name.value) name.value = (brief.value.match(/^#\s*視差世界種\s*[:：]\s*(.+)$/m)?.[1] || '').trim().slice(0, 24);
        };
        const error = el(body, 'small', 'snb-n-caption');
        button(body, '收進書架', e => {
            const title = name.value.trim(), setting = brief.value.trim();
            if (!title || !setting) {
                error.textContent = '請先填寫書名和世界設定。';
                return;
            }
            const header = '# 視差世界種：' + title + '\n';
            if (/^##\s*地方/m.test(setting)) {
                const text = header + setting.replace(/^#\s*視差世界種\s*[:：].*\n?/, '');
                return create(e.currentTarget, { name: title, text });
            }
            const names = [...new Set(places.value.split(/[、,，]/).map(s => s.trim()).filter(Boolean))];
            if (!names.length || names.some(n => n.length > 12 || /[：:()（）<>]|^(傳聞|謠言)/.test(n))) {
                error.textContent = '請填書名、設定和至少一處地點，地名限 12 字，勿用冒號、括號或以傳聞、謠言開頭。';
                return;
            }
            const text = header + '一句話：' + setting + '\n\n## 地方\n' +
                names.map((n, i) => '- ' + n + (i ? '' : '（降生）') + '：' + n).join('\n') +
                (names.length > 1 ? '\n\n## 路\n' + names.slice(1).map((n, i) => '- ' + names[i] + ' ↔ ' + n + '：可步行往返。').join('\n') : '');
            create(e.currentTarget, { name: title, text });
        }, 'snb-n-primary');
        button(body, '返回書架', () => show('books'));
    }

    function order() {
        if (running) { message('小機正在寫事件，可以先回研討室。'); return; }
        if (current.cards.length >= current.limit) { message('這本書的角色卡已滿，請換一本書。'); return; }
        const writers = S.nightWriters();
        if (!writers.length) { message('請先到宿舍領養小機，或登記一位 API 住戶。'); return; }
        if (!writers.some(w => w.id === writerId)) writerId = writers[0].id;
        const form = notes.get(uid) || { place: '', topic: topics[0], note: '' };
        notes.set(uid, form);
        select('值班小機', writers.map(w => [w.id, w.name + (w.type === 'dorm' ? ' · API 住戶' : ' · 小機')]), writerId, v => { writerId = v; });
        select('事件地點', [['', '隨機選一處'], ...current.places.map(p => [p, p])], form.place, v => { form.place = v; });
        select('方向', topics.map(t => [t, t]), form.topic, v => { form.topic = v; });
        const note = field('私密備註（選填）', 'textarea');
        note.rows = 3;
        note.maxLength = 1200;
        note.placeholder = '想遇見什麼人、哪些情節要避開？';
        note.value = form.note;
        note.oninput = () => { form.note = note.value; };
        const submit = button(body, '請小機寫一件事', () => {
            const who = writers.find(w => w.id === writerId);
            const place = form.place || current.places[Math.floor(Math.random() * current.places.length)];
            const topic = [form.topic, form.note.trim()].filter(Boolean).join('\n');
            const request = { uid, place, writer: who.id, topic };
            submit.disabled = true;
            confirmOrder(who, current.name, request);
        }, 'snb-n-primary');
        caption('成人向事件。送出前可確認這次的委託，未送出的備註只在本頁暫存。');
    }
    function confirmOrder(who, name, request) {
        body.replaceChildren();
        body.scrollTop = 0;
        title('確認派工');
        message(who.name + '　／　' + name + ' · ' + request.place);
        el(body, 'p', 'snb-n-copy', request.topic);
        caption('會把書底、既有人名、方向和備註送給' + (who.type === 'dorm' ? '這位 API 住戶的隔離通道和模型（只收文字，無工具）' : '這隻小機的模型') + '，消耗接口額度。事件只收進這本夜間書。');
        button(body, '確認送出', () => run(request), 'snb-n-primary');
        button(body, '回去修改', () => show('order'));
    }
    async function run(request) {
        if (running) return;
        running = true;
        show('order');
        const locks = win.navigator.locks;
        const work = () => S.writeNight(request);
        let done = false;
        try {
            if (locks) await locks.request('aurelia_sn_night', { ifAvailable: true }, lock => {
                if (!lock) throw new Error('另一個視窗正在寫事件。');
                return work();
            });
            else await work();
            notes.delete(request.uid);
            done = true;
            notices.set(request.uid, '新事件已收進夜間書。');
        } catch (err) {
            notices.set(request.uid, '未交件 · ' + (err.message || '請檢查小機接口或回覆格式。'));
        } finally {
            running = false;
            if (root && page !== 'books') show(done && uid === request.uid ? 'world' : page);
        }
    }
    function events() {
        title('夜間事件');
        caption('進門後沿用跑團接口、聊天和存檔。酒館會寫入世界書，備份也可能包含夜間資料。');
        if (!current.cards.length) {
            caption('還沒有夜間事件。可以先派工，或直接進入這本書的世界門。');
            button(body, '開企劃單', () => show('order'), 'snb-n-primary');
        }
        for (const c of current.cards.slice().reverse()) {
            const item = el(body, 'section', 'snb-n-event');
            el(item, 'small', '', c.place + '　·　' + (c.by || []).join('、') + (c.ended ? '　·　已落幕' : ''));
            el(item, 'h3', '', c.title);
            el(item, 'p', 'snb-n-copy', c.front);
            const detail = el(item, 'details', '');
            el(detail, 'summary', '', '查看底稿（含劇透）');
            el(detail, 'p', 'snb-n-copy', S.planText({ ...c, dest: 'card', book: { name: current.name } }));
            if (!c.ended) button(item, '接下事件，前往世界門', () => enter(c.id), 'snb-n-primary');
        }
        button(body, '打開這本書的世界門', () => enter());
    }
    async function enter(id) {
        try { await gate().openNightBook(uid, id); }
        catch (err) { if (body) message(err.message); else win.AUI?.toast(err.message, { type: 'warn' }); }
    }
    // 與宿舍名牌共用同一個純文字對話。關窗即清空，不接宿舍的聊天紀錄。
    function openChat(preferred) {
        const doc = win.document;
        if (doc.querySelector('.snb-n-chat')) return;
        const writers = S.nightWriters().filter(w => w.type === 'dorm' && (!preferred || w.id === preferred));
        const dialog = el(doc.body, 'dialog', 'snb-n-chat');
        dialog.setAttribute('aria-label', '夜間隔離聊天');
        const head = el(dialog, 'header', '');
        el(head, 'strong', '', '☾　夜間隔離聊天');
        button(head, '關閉', () => dialog.close(), 'snb-n-close');
        const controller = new win.AbortController();
        let pending, busy = false;
        dialog.onclose = () => {
            controller.abort();
            if (pending) S.nightRequest(pending.id, 'deny', { ticket: pending.ticket }).catch(() => {});
            dialog.remove();
        };
        const box = el(dialog, 'div', 'snb-n-pane');
        if (!writers.length) {
            el(box, 'p', '', '請先在宿舍新增一位「API 接口」住戶。');
            dialog.showModal();
            return;
        }
        const line = el(box, 'label', 'snb-n-field');
        el(line, 'span', '', '寫稿住戶');
        const pick = el(line, 'select', '');
        writers.forEach(w => {
            const opt = el(pick, 'option', '', w.name);
            opt.value = w.id;
            opt.selected = (preferred || writerId) === w.id;
        });
        el(box, 'small', 'snb-n-caption', '只送這個視窗的對話給所選接口，可能計費。無工具、不能執行程式。關窗清空對話，已存稿保留。');
        const log = el(box, 'div', 'snb-n-log');
        log.setAttribute('role', 'log');
        const panel = el(box, 'div', 'snb-n-review');
        panel.hidden = true;
        const path = el(panel, 'small', '');
        const actions = el(panel, 'div', 'snb-n-actions');
        const no = button(actions, '不存檔', () => decide(false));
        const yes = button(actions, '允許這一次', () => decide(true), 'snb-n-primary');
        const status = el(box, 'small', 'snb-n-status');
        status.setAttribute('role', 'status');
        const compose = el(box, 'div', 'snb-n-field');
        const input = el(compose, 'textarea', '');
        input.rows = 3;
        input.placeholder = '輸入想寫的內容或修改方向…';
        input.setAttribute('aria-label', '寫稿訊息');
        input.maxLength = 24000;
        const send = button(box, '送出訊息', submit, 'snb-n-primary');
        const history = [{ role: 'system', content: '你是隔離寫稿室的文字助手。只回覆稿件純文字。你不能讀寫檔案、執行程式、發訊息或呼叫工具。使用者可在畫面選擇是否把本次回覆另存新稿。' }];

        function refresh() {
            panel.hidden = !pending;
            no.disabled = yes.disabled = busy;
            send.disabled = input.disabled = busy || !!pending || history.length >= 43;
            pick.disabled = busy || history.length > 1;
            if (!busy && !pending && history.length >= 43) status.textContent += '　請重新開窗開始新對話。';
        }
        function say(name, text, mine) {
            const row = el(log, 'div', mine ? 'is-mine' : '');
            el(row, 'strong', '', name);
            el(row, 'p', '', text);
            log.scrollTop = row.offsetTop;
            return row;
        }
        async function submit() {
            const text = input.value.trim();
            if (!text || send.disabled) return;
            const id = pick.value;
            const msg = { role: 'user', content: text };
            busy = true;
            refresh();
            const mine = say('我', text, true);
            input.value = '';
            status.textContent = '等待回覆…';
            try {
                const data = await S.nightRequest(id, 'draft', { messages: [...history, msg] }, controller.signal);
                if (!data.ticket || !data.path || !data.reply) throw new Error('沒有收到完整稿件。');
                history.push(msg, { role: 'assistant', content: data.reply });
                pending = { id, ticket: data.ticket, path: data.path };
                path.textContent = '新增一份純文字稿（15 分鐘內有效）\n' + data.path;
                status.textContent = '';
                panel.hidden = false;
                say(pick.selectedOptions[0].textContent, data.reply, false);
            } catch (err) {
                mine.remove();
                input.value = text;
                status.textContent = err.message;
            } finally {
                busy = false;
                refresh();
            }
        }
        async function decide(allow) {
            if (!pending || busy) return;
            busy = true;
            refresh();
            try {
                const { saved } = await S.nightRequest(pending.id, allow ? 'allow' : 'deny', { ticket: pending.ticket }, controller.signal);
                status.textContent = saved ? '已另存 ' + pending.path : '未存檔，可繼續修改。';
            } catch (err) {
                status.textContent = err.message;
            } finally {
                pending = null;
                busy = false;
                refresh();
            }
        }
        dialog.showModal();
        input.focus();
    }

    S.nightUI = { mount, unmount, openChat };
})();
