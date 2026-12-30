// ----------------------------------------------------------------
// [檔案] os_music_api.js
// 路徑：os_phone/os/os_music_api.js
// 職責：音樂生成的接口（OS_MUSIC_API）。設置→AI 模型→音樂生成那頁存的「現在用的那組」＋節點清單，
//   和每一家服務商一個轉接器（送出 → 等它做完 → 拿回音檔網址）。呼叫端（素顏企劃錄音室）只問現在用哪一組，不寫死哪一家。
//   現在用的那組：localStorage aurelia_music_conn（{ provider, url, apiKey, model }）；節點清單：aurelia_music_nodes（[{ id, name, …同上 }]），
//   節點的下拉、存成節點、刪除跟生圖接口共用 os_settings.js 的 IMG_NODE_KINDS 那套。
//   舊存檔 aurelia_demo_fal_config（{ apiKey }）：第一次讀到時變成一組 fal，舊的那把留著不刪（本機 Demo 試錄面板還在用）。
// 新增一家＝PROVIDERS 加一個轉接器（label、預設網址、模型清單、sing、能聽寫的話加 hear）；設置頁的下拉照這張表畫，只列做好的。
//   現在用的那家不會聽寫（OpenRouter）時，聽寫改用節點清單裡第一組會的。借接口（os_keyrun.js 的 music）走 pick＋singWith，指定哪一組都行。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    if (win.OS_MUSIC_API) { if (win !== window) window.OS_MUSIC_API = win.OS_MUSIC_API; return; }

    const CONN_KEY = 'aurelia_music_conn';
    const NODES_KEY = 'aurelia_music_nodes';
    const OLD_FAL = 'aurelia_demo_fal_config';
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const lsSet = (k, v, name) => { const A = win.AUI || window.AUI; if (A && A.lsSet) return A.lsSet(k, v, name) !== false; try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
    const readJson = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };

    // ── fal：排隊式（POST 拿單號 → 每 3 秒問 status → COMPLETED 再拿結果）。原本寫在錄音室（os_raw_studio.js），12-12 整段搬來 ──
    //   錯誤訊息是錄音室 TRI 會直接說出來的字，所以照原樣用「機器」的口吻。
    function falSay(status, data) {
        const msg = String((data && (data.detail && (data.detail.message || data.detail[0] && data.detail[0].msg) || data.message || data.error)) || '');
        if (status === 401) return '機器的鑰匙不對。';
        if (status === 403 && /balance|locked/i.test(msg)) return '錄音室的預算花完了。';
        if (status === 403) return '這把鑰匙開不了這台機器。';
        return '機器卡住了。';
    }
    async function falFetch(base, url, key, init, say) {
        // 只打自己填的那個網址底下（輪詢網址是 fal 回的，不認識的網址不送金鑰）
        if (typeof url !== 'string' || url.indexOf(base) !== 0) throw new Error('機器回的東西看不懂。');
        let res;
        try { res = await fetch(url, Object.assign({ credentials: 'omit', redirect: 'error' }, init, { headers: Object.assign({ Authorization: 'Key ' + key, Accept: 'application/json' }, init && init.headers) })); }
        catch (e) { throw new Error('連不上錄音室的機器。'); }
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error((say || falSay)(res.status, data));
        return data;
    }
    // o（可不給）：ms＝最多等多久、say(status, data)＝錯誤怎麼講（借接口做影片要看原因，不用錄音室的口吻）
    async function falRun(conn, app, base, input, alive, o) {
        const root = conn.url, max = (o && o.ms) || 6 * 60 * 1000, say = o && o.say;
        const sub = await falFetch(root, root + app, conn.apiKey, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }, say);
        const id = sub && /^[\w-]{1,80}$/.test(String(sub.request_id || '')) ? sub.request_id : '';
        if (!id) throw new Error('機器沒有接單。');
        const statusUrl = sub.status_url || (root + base + '/requests/' + id + '/status');
        const resultUrl = sub.response_url || (root + base + '/requests/' + id);
        const t0 = Date.now();
        for (;;) {
            if (!alive()) throw new Error('closed');
            if (Date.now() - t0 > max) throw new Error('等太久了，這次先放棄（錢可能已經扣了）。');
            await sleep(3000);
            const s = await falFetch(root, statusUrl, conn.apiKey, { method: 'GET' }, say);
            if (s && s.status === 'COMPLETED') break;
        }
        return falFetch(root, resultUrl, conn.apiKey, { method: 'GET' }, say);
    }
    // prompt 是錄音室組好的一整段：曲風描述＋「\n\nLyrics:\n」＋歌詞（Lyria 只收這一格）。MiniMax 分兩格：曲風 prompt、歌詞 lyrics
    const splitLyrics = (prompt) => { const c = String(prompt || '').split('\n\nLyrics:\n'); return { style: c[0], lyrics: c.slice(1).join('\n\nLyrics:\n') }; };
    const FAL_MODELS = [
        { id: 'fal-ai/lyria3/pro', base: 'fal-ai/lyria3', name: 'Lyria 3 Pro', usd: 0.08, body: (p) => ({ prompt: String(p).slice(0, 5000) }) },
        { id: 'fal-ai/lyria3', base: 'fal-ai/lyria3', name: 'Lyria 3', usd: 0.04, body: (p) => ({ prompt: String(p).slice(0, 5000) }) },
        { id: 'google/lyria-3.5', base: 'google/lyria-3.5', name: 'Lyria 3.5', usd: 0.10, body: (p) => ({ prompt: String(p).slice(0, 5000) }) },
        { id: 'fal-ai/minimax-music/v2.6', base: 'fal-ai/minimax-music', name: 'MiniMax Music 2.6', usd: 0.15,
          body: (p) => { const s = splitLyrics(p); return { prompt: s.style.slice(0, 2000), lyrics: s.lyrics, audio_setting: { format: 'mp3', sample_rate: 44100, bitrate: 256000 } }; } },
    ];
    // 填了表上沒有的模型（別站的同款、fal 新出的）：照名字猜 base（最後一段拿掉），送 Lyria 那種單格 prompt
    const falModelOf = (id) => FAL_MODELS.find(m => m.id === id) || { id: id, base: String(id).split('/').slice(0, -1).join('/') || id, body: FAL_MODELS[0].body };

    // ── OpenRouter：跟聊天同一個網址，但一定要串流（不串流它直接退）；音檔拆成很多塊，每塊各自 base64，要先解開再接起來 ──
    const OR_MODELS = [
        { id: 'google/lyria-4', name: 'Lyria 4', usd: 0.10 },
        { id: 'google/lyria-3-pro-preview', name: 'Lyria 3 Pro', usd: 0.08 },
    ];
    function orSay(status, data) {
        const e = (data && data.error) || {}, msg = String(e.message || (typeof data === 'string' ? data : '') || '');
        if (status === 401) return '機器的鑰匙不對。';
        if (status === 402) return '錄音室的預算花完了。';
        if (status === 403) return '這把鑰匙開不了這台機器，或這段描述被擋下來了。';
        if (status === 404) return '找不到這台機器。';
        if (status === 429) return '機器現在太忙，等一下再試。';
        if (msg) console.warn('[音樂生成] OpenRouter', status, msg.slice(0, 300));
        return '機器卡住了。';
    }
    // 開頭幾個位元組認格式（它沒寫是哪種）
    function audioMime(u8) {
        const s = String.fromCharCode.apply(null, Array.from(u8.subarray(0, 4)));
        if (s === 'RIFF') return 'audio/wav';
        if (s === 'OggS') return 'audio/ogg';
        if (s === 'fLaC') return 'audio/flac';
        if (s.slice(0, 3) === 'ID3' || (u8[0] === 0xFF && (u8[1] & 0xE0) === 0xE0)) return 'audio/mpeg';
        return '';
    }
    // 認不出開頭＝沒有檔頭的原始聲音（它別的聲音模型串流時就是這種）：補一個 WAV 檔頭，照 Lyria 的規格 48kHz、雙聲道、16 位元
    function wavHead(n) {
        const v = new DataView(new ArrayBuffer(44)), w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
        w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
        v.setUint32(24, 48000, true); v.setUint32(28, 192000, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n, true);
        return new Uint8Array(v.buffer);
    }
    const b64Bytes = (b) => { const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
    async function orSing(conn, prompt, alive) {
        const ctrl = new AbortController(), t0 = Date.now();
        let why = '';
        const watch = setInterval(() => {
            if (!alive()) why = 'closed'; else if (Date.now() - t0 > 6 * 60 * 1000) why = '等太久了，這次先放棄（錢可能已經扣了）。';
            if (why) ctrl.abort();
        }, 1000);
        const parts = [];
        const take = (line) => {
            if (!/^data:/.test(line)) return;
            const t = line.slice(5).trim();
            if (!t || t === '[DONE]') return;
            let d; try { d = JSON.parse(t); } catch (e) { return; }
            const c = d.choices && d.choices[0];
            if (d.error || (c && c.finish_reason === 'error')) throw new Error(orSay((d.error && +d.error.code) || 0, d));
            const a = c && ((c.delta && c.delta.audio) || (c.message && c.message.audio));
            if (a && typeof a.data === 'string' && a.data) parts.push(a.data);
        };
        try {
            let res;
            try {
                res = await fetch(conn.url + 'chat/completions', {
                    method: 'POST', credentials: 'omit', redirect: 'error', signal: ctrl.signal,
                    headers: { Authorization: 'Bearer ' + conn.apiKey, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ model: conn.model, modalities: ['audio', 'text'], stream: true, messages: [{ role: 'user', content: String(prompt).slice(0, 5000) }] }),
                });
            } catch (e) { throw new Error('連不上錄音室的機器。'); }
            if (!res.ok) throw new Error(orSay(res.status, await res.json().catch(() => null)));
            const rd = res.body.getReader(), dec = new TextDecoder();
            let buf = '';
            for (;;) {
                const r = await rd.read();
                buf += r.done ? dec.decode() : dec.decode(r.value, { stream: true });
                const lines = buf.split(/\r?\n/);
                buf = r.done ? '' : lines.pop();
                lines.forEach(take);
                if (r.done) break;
            }
        } catch (e) { throw why ? new Error(why) : e; }
        finally { clearInterval(watch); ctrl.abort(); }
        if (!parts.length) throw new Error('機器做完了，但沒有吐出歌。');
        // 每塊都是完整的 base64 就各自解開；有一塊沒對齊四的倍數＝它把一整串切開送，要先接回去
        let body = parts.every(x => x.length % 4 === 0) ? parts.map(b64Bytes) : [b64Bytes(parts.join(''))], mime = audioMime(body[0]);
        if (!mime) { body = [wavHead(body.reduce((n, u) => n + u.length, 0))].concat(body); mime = 'audio/wav'; }
        const url = URL.createObjectURL(new Blob(body, { type: mime }));
        setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);   // 呼叫端拿到就會抓成自己的一份
        return { url };
    }

    const PROVIDERS = {
        fal: {
            label: 'fal',
            url: 'https://queue.fal.run/',
            models: FAL_MODELS.map(m => ({ id: m.id, name: m.name })),
            defModel: 'fal-ai/lyria3/pro',
            async sing(conn, prompt, alive) {
                const M = falModelOf(conn.model || this.defModel);
                const out = await falRun(conn, M.id, M.base, M.body(prompt), alive);
                const url = out && out.audio && out.audio.url;
                if (typeof url !== 'string' || !/^https:\/\//.test(url)) throw new Error('機器做完了，但沒有吐出歌。');
                return { url };
            },
            // 聽寫：把一首歌的音檔抄成字（錄音室「聽一遍」用）。input＝{ audio_url, task, chunk_level, language }，回 fal 的原樣
            hear(conn, input, alive) { return falRun(conn, 'fal-ai/whisper', 'fal-ai/whisper', input, alive); },
        },
        openrouter: {
            label: 'OpenRouter',
            url: 'https://openrouter.ai/api/v1/',
            models: OR_MODELS.map(m => ({ id: m.id, name: m.name })),
            defModel: 'google/lyria-4',
            sing: orSing,
        },
    };

    const providerOf = (id) => PROVIDERS[id] || null;
    // 網址一律補成斜線結尾（模型名接在後面）
    const normUrl = (u, P) => { u = String(u || '').trim() || (P ? P.url : ''); return u && !/\/$/.test(u) ? u + '/' : u; };
    function clean(c) {
        c = c || {};
        const P = providerOf(c.provider) ? c.provider : 'fal';
        return { provider: P, url: normUrl(c.url, PROVIDERS[P]), apiKey: String(c.apiKey || '').trim(), model: String(c.model || '').trim() || PROVIDERS[P].defModel };
    }

    // 舊存檔：只有 fal 那把金鑰。還沒有現在用的那組、也還沒有節點清單時，變成一組 fal（兩邊都寫）
    function migrate() {
        let hasConn = false, hasNodes = false;
        try { hasConn = localStorage.getItem(CONN_KEY) !== null; hasNodes = localStorage.getItem(NODES_KEY) !== null; } catch (e) { return; }
        if (hasConn && hasNodes) return;
        const old = readJson(OLD_FAL), key = old && typeof old.apiKey === 'string' ? old.apiKey.trim() : '';
        if (!key) return;
        const c = clean({ provider: 'fal', apiKey: key });
        if (!hasConn) lsSet(CONN_KEY, JSON.stringify(c), '音樂生成接口');
        if (!hasNodes) lsSet(NODES_KEY, JSON.stringify([Object.assign({ id: 'musn_fal', name: 'fal' }, c)]), '音樂生成節點');
    }

    function conn() { migrate(); const c = readJson(CONN_KEY); return c ? clean(c) : clean({}); }
    // 設置頁「保存所有設定」、換節點時寫；回 false＝沒存到
    function setConn(c) { return lsSet(CONN_KEY, JSON.stringify(clean(Object.assign({}, conn(), c))), '音樂生成接口'); }
    function nodes() { migrate(); const v = readJson(NODES_KEY); return Array.isArray(v) ? v.filter(n => n && n.id) : []; }
    function ready() { const c = conn(); return !!(c.apiKey && providerOf(c.provider)); }
    // 聽寫用哪一組：現在用的那家會就用它，不會就找節點清單裡第一組會的（都不會＝null）
    function hearConn() {
        const can = (c) => { const P = providerOf(c.provider); return !!(P && P.hear && c.apiKey); };
        const now = conn();
        return can(now) ? now : (nodes().map(clean).find(can) || null);
    }
    function canHear() { return !!hearConn(); }
    // 指定用哪一組：q 空＝現在用的那組；不然在節點清單裡照名字、編號、服務商、模型找。回 { conn, name }，對不到或對到好幾組回 { list }（只有名字、模型、編號）
    function pick(q) {
        const list = nodes();
        const lines = () => list.map(n => { const c = clean(n); return (n.name || c.provider) + '（' + c.model + '）[' + n.id + ']'; });
        if (!q) { const c = conn(); return { conn: c, name: PROVIDERS[c.provider].label }; }
        const low = String(q).toLowerCase(), hay = (n) => [n.name, n.provider, (PROVIDERS[clean(n).provider] || {}).label, clean(n).model].join(' ').toLowerCase();
        const exact = list.filter(n => n.id === q || String(n.name || '').toLowerCase() === low);
        const hit = exact.length ? exact : list.filter(n => hay(n).indexOf(low) >= 0);
        return hit.length === 1 ? { conn: clean(hit[0]), name: hit[0].name || clean(hit[0]).provider } : { list: lines(), many: hit.length > 1 };
    }
    // fal 的節點也能拿來做影片（同一把金鑰）：q 空＝現在用的那組是 fal 就用它，不是就用清單裡第一組 fal
    function falConn(q) {
        const isFal = (c) => c.provider === 'fal' && !!c.apiKey;
        if (q) { const got = pick(q); return got.conn && !isFal(got.conn) ? { list: nodes().filter(n => isFal(clean(n))).map(n => (n.name || 'fal') + '[' + n.id + ']') } : got; }
        const now = conn();
        if (isFal(now)) return { conn: now, name: PROVIDERS.fal.label };
        const n = nodes().find(x => isFal(clean(x)));
        return n ? { conn: clean(n), name: n.name || 'fal' } : { list: [] };
    }

    // 一首大概多少錢（官方價，只拿來估；表上沒有的模型回 0）
    function costOf(c) { const m = (c.provider === 'openrouter' ? OR_MODELS : FAL_MODELS).find(x => x.id === c.model); return (m && m.usd) || 0; }

    // 生一首：回 { url }（音檔網址，呼叫端自己抓下來存）。沒金鑰丟 'nokey'，呼叫端停了（alive() 變 false）丟 'closed'
    // 假回覆測試開著：不叫接口，生歌回一段假音、聽寫回幾行假字（照 fal whisper 的樣子）
    const _mock = () => { const K = win.OS_MOCK; return K && K.on && K.on() ? K : null; };
    async function sing(prompt, alive) {
        const K = _mock(); if (K) return { url: URL.createObjectURL(K.audioBlob(6)) };
        return singWith(conn(), prompt, alive);
    }
    async function singWith(c, prompt, alive) {
        const K = _mock(); if (K) return { url: URL.createObjectURL(K.audioBlob(6)) };
        const P = providerOf(c.provider);
        if (!P || !c.apiKey) throw new Error('nokey');
        return P.sing(c, prompt, alive || (() => true));
    }
    async function hear(input, alive) {
        if (_mock()) return { text: '（測試回覆）假歌詞第一句 假歌詞第二句', chunks: [{ text: '（測試回覆）假歌詞第一句', timestamp: [0, 2] }, { text: '假歌詞第二句', timestamp: [2, 4] }] };
        if (!conn().apiKey) throw new Error('nokey');
        const c = hearConn();
        if (!c) throw new Error('現在用的這家不支援聽寫。');
        return providerOf(c.provider).hear(c, input, alive || (() => true));
    }

    win.OS_MUSIC_API = {
        CONN_KEY, NODES_KEY,
        providers: () => Object.keys(PROVIDERS).map(id => ({ id, label: PROVIDERS[id].label, url: PROVIDERS[id].url, models: PROVIDERS[id].models.slice(), defModel: PROVIDERS[id].defModel })),
        conn, setConn, nodes, ready, canHear, sing, singWith, pick, costOf, hear, migrate, falConn, falRun,
    };
    if (win !== window) window.OS_MUSIC_API = win.OS_MUSIC_API;
})();
