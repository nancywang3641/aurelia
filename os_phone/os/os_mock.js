// ----------------------------------------------------------------
// [檔案] os_mock.js
// 路徑：os_phone/os/os_mock.js
// 職責：假回覆測試。開著的時候，每一通文字模型（OS_API.chat，任務分流表上的每一件事都經過它）不叫模型，
//   改在畫面上跳一個框：上面是這一通要送出去的內容，下面一格貼回覆，按「送出假回覆」功能就照那段字往下跑。
//   生圖（OS_IMAGE_MANAGER 四個入口）一律回一張灰底「假圖」，不叫任何接口。
//   給人或瀏覽器代理一個一個面板測：一毛錢都不花。框和按鈕都有固定的 id，代理照 id 找得到。
//   開關在 設置 → AI 模型 → 任務分流 最上面（mountSetting），存 localStorage os_mock_replies，只存這台裝置、不進備份。
// 暴露：window.OS_MOCK = { on, set, ask, img, mountSetting }
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const KEY = 'os_mock_replies';
    const MAX_SHOW = 60000;   // 要送出的內容超過這麼多字只顯示頭尾（整包照樣可以按「複製」拿走）

    function on() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
    function set(v) {
        const A = win.AUI || window.AUI;
        if (v) return A && A.lsSet ? A.lsSet(KEY, '1', '假回覆測試開關') : (localStorage.setItem(KEY, '1'), true);
        try { localStorage.removeItem(KEY); } catch (e) {}
        return true;
    }
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function taskName(id) {
        try {
            const S = win.OS_SETTINGS || window.OS_SETTINGS;
            const list = (S && (S.LLM_TASKS || (S.getLlmTasks && S.getLlmTasks()))) || [];
            const t = list.find(x => x && x.id === id);
            if (t) return (t.group ? t.group + '・' : '') + t.name;
        } catch (e) {}
        return id || '沒標記的一通';
    }
    // messages → 給人看的一段字（system／user／assistant 分段標好）
    function msgText(messages) {
        return (messages || []).map(m => {
            let c = m && m.content;
            if (Array.isArray(c)) c = c.map(p => p && p.type === 'text' ? p.text : (p && p.type === 'image_url' ? '［附一張圖］' : '')).join('\n');
            return '━━ ' + String((m && m.role) || '').toUpperCase() + ' ━━\n' + String(c == null ? '' : c);
        }).join('\n\n');
    }

    // ── 一次只問一通：同時有好幾通就排隊，框上寫還有幾通 ──
    const queue = [];
    let busy = false;
    function ask(info) {
        return new Promise(resolve => { queue.push({ info: info || {}, resolve }); pump(); updQ(); });
    }
    // 框開著時又來一通：右上那行跟著改
    function updQ() {
        const doc = win.document || document;
        const box = doc.getElementById('os-mock-box');
        if (!box) return;
        let q = box.querySelector('#os-mock-queue');
        if (!queue.length) { if (q) q.remove(); return; }
        if (!q) { q = doc.createElement('em'); q.id = 'os-mock-queue'; box.querySelector('.os-mock-hd').appendChild(q); }
        q.textContent = '後面還有 ' + queue.length + ' 通';
    }
    function pump() {
        if (busy || !queue.length) return;
        busy = true;
        const job = queue.shift();
        show(job.info, (r) => { busy = false; job.resolve(r); setTimeout(pump, 0); });
    }
    function show(info, done) {
        const doc = win.document || document;
        let box = doc.getElementById('os-mock-box');
        if (box) box.remove();
        box = doc.createElement('div');
        box.id = 'os-mock-box';
        box.className = 'os-mock';
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-label', '假回覆測試');
        const full = msgText(info.messages);
        const shown = full.length > MAX_SHOW ? full.slice(0, MAX_SHOW / 2) + '\n\n……（中間省略 ' + (full.length - MAX_SHOW) + ' 字，按「複製」拿整包）……\n\n' + full.slice(-MAX_SHOW / 2) : full;
        box.innerHTML =
            '<div class="os-mock-hd"><b>假回覆測試</b><span id="os-mock-task" data-task="' + esc(info.task || '') + '">' + esc(taskName(info.task)) + '</span>' +
              '</div>' +
            '<details class="os-mock-fold"><summary>這一通要送出去的內容（' + full.length + ' 字）</summary>' +
              '<textarea id="os-mock-prompt" readonly></textarea>' +
              '<button type="button" id="os-mock-copy">複製</button></details>' +
            '<label class="os-mock-lab" for="os-mock-reply">貼上模型的回覆</label>' +
            '<textarea id="os-mock-reply" placeholder="照這件事該有的格式貼一段回覆"></textarea>' +
            '<div class="os-mock-acts">' +
              '<button type="button" id="os-mock-send" class="on">送出假回覆</button>' +
              '<button type="button" id="os-mock-real">這一通真的叫模型</button>' +
              '<button type="button" id="os-mock-fail">當作失敗</button>' +
            '</div>';
        (doc.body || doc.documentElement).appendChild(box);
        box.querySelector('#os-mock-prompt').value = shown;
        updQ();
        const end = (r) => { box.remove(); done(r); };
        box.querySelector('#os-mock-copy').onclick = async () => {
            try { await (win.navigator || navigator).clipboard.writeText(full); box.querySelector('#os-mock-copy').textContent = '已複製'; }
            catch (e) { const t = box.querySelector('#os-mock-prompt'); t.focus(); t.select(); }
        };
        box.querySelector('#os-mock-send').onclick = () => {
            const v = box.querySelector('#os-mock-reply').value;
            if (!String(v).trim()) { box.querySelector('#os-mock-reply').classList.add('need'); box.querySelector('#os-mock-reply').focus({ preventScroll: true }); return; }
            end({ mode: 'fake', text: v });
        };
        box.querySelector('#os-mock-real').onclick = () => end({ mode: 'real' });
        box.querySelector('#os-mock-fail').onclick = () => end({ mode: 'fail' });
        setTimeout(() => { try { box.querySelector('#os-mock-reply').focus({ preventScroll: true }); } catch (e) {} }, 0);
    }

    // ── 假圖：灰底寫著這是哪一種圖。用畫布出 PNG（有些地方會照 data:…;base64, 拆圖、拿去切去背），畫布不能用才退回 SVG ──
    function img(label) {
        const raw = String(label || '圖片').slice(0, 24);
        try {
            const doc = win.document || document;
            const c = doc.createElement('canvas'); c.width = 512; c.height = 512;
            const g = c.getContext('2d');
            g.fillStyle = '#5b5f66'; g.fillRect(0, 0, 512, 512);
            g.strokeStyle = '#9aa0a8'; g.lineWidth = 4; g.setLineDash([14, 10]); g.strokeRect(14, 14, 484, 484);
            g.fillStyle = '#e8eaee'; g.textAlign = 'center'; g.font = '48px sans-serif'; g.fillText('假圖', 256, 240);
            g.fillStyle = '#c9cdd3'; g.font = '24px sans-serif'; g.fillText(raw, 256, 296);
            const u = c.toDataURL('image/png');
            if (/^data:image\/png;base64,/.test(u)) return u;
        } catch (e) {}
        const t = esc(raw);
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">' +
            '<rect width="1024" height="1024" fill="#5b5f66"/><rect x="24" y="24" width="976" height="976" fill="none" stroke="#9aa0a8" stroke-width="6" stroke-dasharray="24 16"/>' +
            '<text x="512" y="470" text-anchor="middle" font-size="96" fill="#e8eaee" font-family="sans-serif">假圖</text>' +
            '<text x="512" y="580" text-anchor="middle" font-size="44" fill="#c9cdd3" font-family="sans-serif">' + t + '</text></svg>';
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

    // ── 設置 → AI 模型 → 任務分流 最上面那格 ──
    function mountSetting(boxEl) {
        if (!boxEl) return;
        const paint = () => {
            boxEl.innerHTML = '<select class="set-select" id="os-mock-mode">' +
                '<option value="0"' + (on() ? '' : ' selected') + '>關閉</option>' +
                '<option value="1"' + (on() ? ' selected' : '') + '>開啟：不叫模型，每一通改貼回覆、生圖給假圖</option></select>';
        };
        paint();
        if (!boxEl.dataset.bound) {
            boxEl.dataset.bound = '1';
            boxEl.addEventListener('change', (ev) => {
                const sel = ev.target && ev.target.closest ? ev.target.closest('#os-mock-mode') : null;
                if (!sel) return;
                set(sel.value === '1');
                paint();
                const A = win.AUI || window.AUI;
                try { A && A.toast && A.toast(on() ? '假回覆測試開了：之後每一通都不會叫模型' : '假回覆測試關了，照常叫模型'); } catch (e) {}
            });
        }
    }

    // ============================================================
    // 接口體檢：任務分流表上每一件事照「實際會走的那條」分組，同一個接口只叫一次、只請它回一個字。
    //   走的是真的那條路（chatMain／chatSecondary＋options.task，分流照常換連線），所以酒館那條、自訂通道、Vertex 都驗得到。
    //   假回覆開著也照真的叫（options._probe），不然驗不到東西。一個接口等 90 秒沒回就算失敗、換下一個。
    // ============================================================
    function _settings() { return win.OS_SETTINGS || window.OS_SETTINGS; }
    // 網頁版沒有酒館：設定裡就算留著「走酒館」的旗子也不算（送出時照樣直連），分組和名字都照網址、模型
    function _tavern() { try { const A = win.OS_API || window.OS_API; const pwa = A && (typeof A.isStandalone === 'function' ? A.isStandalone() : !!A.isStandalone); return !pwa && !!(win.SillyTavern && win.SillyTavern.getContext); } catch (e) { return false; } }
    function _viaTavern(c) { return _tavern() && !c._channel && !!(c.useSystemApi || c.useGenerateRaw); }
    function _sig(c) {
        c = c || {};
        if (_viaTavern(c)) return 'st|' + (c.stProfileId || '') + '|' + (c.useGenerateRaw ? 1 : 0) + '|' + (c._isSecondary ? 's' : 'm');
        return (c.apiFormat || 'openai') + '|' + String(c.url || '').trim() + '|' + String(c.model || '').trim();
    }
    function _connName(c, def) {
        c = c || {};
        const who = c._channelName ? '通道「' + c._channelName + '」' : (def === 'sec' ? '副模型' : '主模型');
        if (_viaTavern(c)) return who + '・酒館的連線';
        return who + '・' + (String(c.model || '').trim() || '沒填模型');
    }
    function groups() {
        const S = _settings();
        const list = ((S && S.LLM_TASKS) || []).filter(t => t && !t.only);
        const map = new Map();
        list.forEach(t => {
            let c = {};
            try { c = (S.getConfigFor && S.getConfigFor(t.id)) || {}; } catch (e) {}
            const k = _sig(c);
            if (!map.has(k)) map.set(k, { key: k, name: _connName(c, t.def), first: t, tasks: [] });
            map.get(k).tasks.push(t);
        });
        return Array.from(map.values());
    }
    function _plainErr(e) {
        const raw = String((e && (e.message || e)) || '');
        const st = (e && e.status) || ((raw.match(/HTTP (\d{3})/) || [])[1] | 0);
        if (st === 401 || st === 403 || /unauthorized|forbidden|invalid api key|permission/i.test(raw)) return '金鑰不對或過期，或這把金鑰沒有開這個模型。';
        if (st === 404 || /not found/i.test(raw)) return '網址後面那段不對，或這個站沒有這個模型名。';
        if (st === 429 || /too many requests|rate limit|quota|exhausted/i.test(raw)) return '太頻繁，或額度用完了。';
        if (st >= 500 && st < 600) return '站那邊出錯了，等一下再試。';
        if (/failed to fetch|networkerror|load failed/i.test(raw)) return '連不到：網址打錯、站關了，或被擋了跨網域。';
        return raw.replace(/\s+/g, ' ').trim().slice(0, 160) || '沒有說原因';
    }
    function _probe(task) {
        const API = win.OS_API || window.OS_API;
        return new Promise(resolve => {
            const t0 = Date.now();
            let over = false;
            const done = (r) => { if (over) return; over = true; clearTimeout(timer); r.ms = Date.now() - t0; resolve(r); };
            const timer = setTimeout(() => done({ ok: false, why: '等了 90 秒沒回' }), 90000);
            if (!API) { done({ ok: false, why: '叫模型的模組還沒載好' }); return; }
            const fn = task.def === 'sec' ? API.chatSecondary : API.chatMain;
            try {
                fn.call(API, [{ role: 'user', content: '這是連線測試。只回一個字：好' }], null,
                    (txt) => { const s = String(txt || '').trim(); done(s ? { ok: true, text: s.slice(0, 40) } : { ok: false, why: '回了空的（可能被安全過濾擋掉，或思考把字數用光）' }); },
                    (e) => done({ ok: false, why: _plainErr(e) }),
                    { task: task.id, label: '接口體檢', _probe: true });
            } catch (e) { done({ ok: false, why: _plainErr(e) }); }
        });
    }
    async function healthCheck(onStep) {
        const gs = groups();
        const out = [];
        for (let i = 0; i < gs.length; i++) {
            if (onStep) { try { onStep(i, gs.length, gs[i]); } catch (e) {} }
            const r = await _probe(gs[i].first);
            out.push(Object.assign({ name: gs[i].name, tasks: gs[i].tasks.map(t => (t.group ? t.group + '・' : '') + t.name) }, r));
        }
        return out;
    }
    function mountHealth(boxEl) {
        if (!boxEl) return;
        const A = win.AUI || window.AUI;
        boxEl.innerHTML = '<div class="btn-test" id="os-health-go"><i class="fa-solid fa-stethoscope"></i> 檢查所有接口</div><div class="os-chk" id="os-health-out"></div>';
        const go = boxEl.querySelector('#os-health-go'), out = boxEl.querySelector('#os-health-out');
        go.onclick = async () => {
            if (go.classList.contains('is-busy')) return;
            const gs = groups();
            if (!gs.length) { out.textContent = '任務分流表是空的'; return; }
            const ok = A && A.confirm ? await A.confirm('任務分流表上的事情一共走 ' + gs.length + ' 個接口。\n\n會叫 ' + gs.length + ' 次模型（每個接口一次，只請它回一個字），花的是那幾個接口的額度。', { title: '檢查所有接口', okText: '檢查' }) : true;
            if (!ok) return;
            go.classList.add('is-busy');
            out.innerHTML = '';
            const res = await healthCheck((i, n, g) => { out.textContent = '檢查第 ' + (i + 1) + '／' + n + ' 個：' + g.name + '…'; });
            go.classList.remove('is-busy');
            const bad = res.filter(r => !r.ok).length;
            out.innerHTML = '<div class="os-chk-sum ' + (bad ? 'bad' : 'good') + '">' + (bad ? bad + ' 個接口有問題' : '全部接口都通') + '</div>' +
                res.map(r => '<details class="os-chk-row ' + (r.ok ? 'good' : 'bad') + '"' + (r.ok ? '' : ' open') + '><summary>' +
                    '<i class="fa-solid ' + (r.ok ? 'fa-circle-check' : 'fa-circle-xmark') + '"></i><b>' + esc(r.name) + '</b><span>' + (r.ms / 1000).toFixed(1) + ' 秒</span></summary>' +
                    (r.ok ? '' : '<div class="os-chk-why">' + esc(r.why) + '</div>') +
                    '<div class="os-chk-tasks">走這個接口的 ' + r.tasks.length + ' 件事：' + esc(r.tasks.join('、')) + '</div></details>').join('');
        };
    }

    win.OS_MOCK = window.OS_MOCK = { on, set, ask, img, mountSetting, groups, healthCheck, mountHealth, KEY };
})();
