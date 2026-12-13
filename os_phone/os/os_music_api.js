// ----------------------------------------------------------------
// [檔案] os_music_api.js
// 路徑：os_phone/os/os_music_api.js
// 職責：音樂生成的接口（OS_MUSIC_API）。設置→AI 模型→音樂生成那頁存的「現在用的那組」＋節點清單，
//   和每一家服務商一個轉接器（送出 → 等它做完 → 拿回音檔網址）。呼叫端（素顏企劃錄音室）只問現在用哪一組，不寫死哪一家。
//   現在用的那組：localStorage aurelia_music_conn（{ provider, url, apiKey, model }）；節點清單：aurelia_music_nodes（[{ id, name, …同上 }]），
//   節點的下拉、存成節點、刪除跟生圖接口共用 os_settings.js 的 IMG_NODE_KINDS 那套。
//   舊存檔 aurelia_demo_fal_config（{ apiKey }）：第一次讀到時變成一組 fal，舊的那把留著不刪（本機 Demo 試錄面板還在用）。
// 新增一家＝PROVIDERS 加一個轉接器（label、預設網址、模型清單、sing、能聽寫的話加 hear）；設置頁的下拉照這張表畫，只列做好的。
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
    async function falFetch(base, url, key, init) {
        // 只打自己填的那個網址底下（輪詢網址是 fal 回的，不認識的網址不送金鑰）
        if (typeof url !== 'string' || url.indexOf(base) !== 0) throw new Error('機器回的東西看不懂。');
        let res;
        try { res = await fetch(url, Object.assign({ credentials: 'omit', redirect: 'error' }, init, { headers: Object.assign({ Authorization: 'Key ' + key, Accept: 'application/json' }, init && init.headers) })); }
        catch (e) { throw new Error('連不上錄音室的機器。'); }
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(falSay(res.status, data));
        return data;
    }
    async function falRun(conn, app, base, input, alive) {
        const root = conn.url;
        const sub = await falFetch(root, root + app, conn.apiKey, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
        const id = sub && /^[\w-]{1,80}$/.test(String(sub.request_id || '')) ? sub.request_id : '';
        if (!id) throw new Error('機器沒有接單。');
        const statusUrl = sub.status_url || (root + base + '/requests/' + id + '/status');
        const resultUrl = sub.response_url || (root + base + '/requests/' + id);
        const t0 = Date.now();
        for (;;) {
            if (!alive()) throw new Error('closed');
            if (Date.now() - t0 > 6 * 60 * 1000) throw new Error('等太久了，這次先放棄（錢可能已經扣了）。');
            await sleep(3000);
            const s = await falFetch(root, statusUrl, conn.apiKey, { method: 'GET' });
            if (s && s.status === 'COMPLETED') break;
        }
        return falFetch(root, resultUrl, conn.apiKey, { method: 'GET' });
    }
    // prompt 是錄音室組好的一整段：曲風描述＋「\n\nLyrics:\n」＋歌詞（Lyria 只收這一格）。MiniMax 分兩格：曲風 prompt、歌詞 lyrics
    const splitLyrics = (prompt) => { const c = String(prompt || '').split('\n\nLyrics:\n'); return { style: c[0], lyrics: c.slice(1).join('\n\nLyrics:\n') }; };
    const FAL_MODELS = [
        { id: 'fal-ai/lyria3/pro', base: 'fal-ai/lyria3', name: 'Lyria 3 Pro', body: (p) => ({ prompt: String(p).slice(0, 5000) }) },
        { id: 'fal-ai/lyria3', base: 'fal-ai/lyria3', name: 'Lyria 3', body: (p) => ({ prompt: String(p).slice(0, 5000) }) },
        { id: 'google/lyria-3.5', base: 'google/lyria-3.5', name: 'Lyria 3.5', body: (p) => ({ prompt: String(p).slice(0, 5000) }) },
        { id: 'fal-ai/minimax-music/v2.6', base: 'fal-ai/minimax-music', name: 'MiniMax Music 2.6',
          body: (p) => { const s = splitLyrics(p); return { prompt: s.style.slice(0, 2000), lyrics: s.lyrics, audio_setting: { format: 'mp3', sample_rate: 44100, bitrate: 256000 } }; } },
    ];
    // 填了表上沒有的模型（別站的同款、fal 新出的）：照名字猜 base（最後一段拿掉），送 Lyria 那種單格 prompt
    const falModelOf = (id) => FAL_MODELS.find(m => m.id === id) || { id: id, base: String(id).split('/').slice(0, -1).join('/') || id, body: FAL_MODELS[0].body };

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
    function canHear() { const c = conn(); const P = providerOf(c.provider); return !!(P && P.hear && c.apiKey); }

    // 生一首：回 { url }（音檔網址，呼叫端自己抓下來存）。沒金鑰丟 'nokey'，呼叫端停了（alive() 變 false）丟 'closed'
    // 假回覆測試開著：不叫接口，生歌回一段假音、聽寫回幾行假字（照 fal whisper 的樣子）
    const _mock = () => { const K = win.OS_MOCK; return K && K.on && K.on() ? K : null; };
    async function sing(prompt, alive) {
        const K = _mock(); if (K) return { url: URL.createObjectURL(K.audioBlob(6)) };
        const c = conn(), P = providerOf(c.provider);
        if (!P || !c.apiKey) throw new Error('nokey');
        return P.sing(c, prompt, alive || (() => true));
    }
    async function hear(input, alive) {
        if (_mock()) return { text: '（測試回覆）假歌詞第一句 假歌詞第二句', chunks: [{ text: '（測試回覆）假歌詞第一句', timestamp: [0, 2] }, { text: '假歌詞第二句', timestamp: [2, 4] }] };
        const c = conn(), P = providerOf(c.provider);
        if (!P || !c.apiKey) throw new Error('nokey');
        if (!P.hear) throw new Error('現在用的這家不支援聽寫。');
        return P.hear(c, input, alive || (() => true));
    }

    win.OS_MUSIC_API = {
        CONN_KEY, NODES_KEY,
        providers: () => Object.keys(PROVIDERS).map(id => ({ id, label: PROVIDERS[id].label, url: PROVIDERS[id].url, models: PROVIDERS[id].models.slice(), defModel: PROVIDERS[id].defModel })),
        conn, setConn, nodes, ready, canHear, sing, hear, migrate,
    };
    if (win !== window) window.OS_MUSIC_API = win.OS_MUSIC_API;
})();
