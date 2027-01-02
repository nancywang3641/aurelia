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
        caption('會把書底、既有人名、方向和備註送給' + (who.type === 'dorm' ? '這位 API 住戶的橋和模型' : '這隻小機的模型') + '，消耗接口額度。事件只收進這本夜間書。');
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
    S.nightUI = { mount, unmount };
})();
