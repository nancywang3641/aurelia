// ----------------------------------------------------------------
// [檔案] os_api_engine.js (V3.24 - 終極完整版：支援 <vars_analyze> 思考鏈)
// 路徑：os_phone/os/os_api_engine.js
// 職責：組裝 Prompt 並負責與 AI 通訊。
//       AVS 底層引擎由 os_avs_engine.js 提供，本檔僅呼叫 win._AVS_ENGINE。
// ----------------------------------------------------------------
(function() {
    console.log('[PhoneOS] 載入 API 引擎 (V3.24)...');
    const win = window.parent || window; // 🔥 絕對保留：雙通向架構的核心

    // ── 送出前把「半個表情符號」清掉 ──
    //   字串截尾（引用只取前幾個字、歷史砍尾、摘要）會把一個 emoji 切成兩半；JSON.stringify 遇到半個會寫成 \ud83d 這種逃逸，
    //   對方伺服器一讀就是 failed to read request body / invalid_json。遇過：整包才兩萬多，不是太大，是壞字。
    //   走 JSON.stringify 的替換器，巢狀多深的字串都清；先用 regex 探一下，沒有代理字元的字串原樣放行。
    function _wellFormed(s) {
        if (!/[\uD800-\uDFFF]/.test(s)) return s;
        let out = '', dirty = false;
        for (let i = 0; i < s.length; i++) {
            const c = s.charCodeAt(i);
            if (c >= 0xD800 && c <= 0xDBFF) {
                const d = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
                if (d >= 0xDC00 && d <= 0xDFFF) { out += s[i] + s[i + 1]; i++; }
                else dirty = true;
            } else if (c >= 0xDC00 && c <= 0xDFFF) { dirty = true; }
            else out += s[i];
        }
        if (dirty) _safeJson._dirty++;
        return dirty ? out : s;
    }
    function _safeJson(obj) {
        _safeJson._dirty = 0;
        const txt = JSON.stringify(obj, (k, v) => (typeof v === 'string' ? _wellFormed(v) : v));
        if (_safeJson._dirty) console.warn('[OS_API] 送出前清掉了 ' + _safeJson._dirty + ' 段含半個表情符號的字串（不清會被伺服器以 invalid_json 退回）');
        return txt;
    }
    _safeJson._dirty = 0;
    win.OS_SAFE_JSON = _safeJson;   // 托管那條（os_relay）也用同一支

    // OpenAI 形狀的 messages → Gemini 原生 body。system 全部收進 systemInstruction；user→user、assistant→model；
    //   同角色連著的併成一則（Gemini 要交替）；沒有任何 user 就補一則（跟酒館後端補的同一句）；
    //   圖片 data URL → inline_data，網址圖片只留一行字。safetySettings 五類全 OFF（同酒館 src/constants.js GEMINI_SAFETY）。
    const GEMINI_SAFETY_OFF = ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT', 'HARM_CATEGORY_CIVIC_INTEGRITY']
        .map(category => ({ category, threshold: 'OFF' }));
    // Vertex 多幾類只有它認得的（圖片四類、越獄）：照酒館送 Vertex 那包一樣全關（11-07 對過 TauriTavern 的呼叫記錄）。
    //   Gemini API 那邊不認這幾類、送了會整通報錯，所以只有網址是 Vertex 才帶。
    const GEMINI_SAFETY_OFF_VERTEX = GEMINI_SAFETY_OFF.concat(['HARM_CATEGORY_IMAGE_HATE', 'HARM_CATEGORY_IMAGE_DANGEROUS_CONTENT', 'HARM_CATEGORY_IMAGE_HARASSMENT', 'HARM_CATEGORY_IMAGE_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_JAILBREAK']
        .map(category => ({ category, threshold: 'OFF' })));
    function _toGeminiBody(messages, o) {
        o = o || {};
        const sys = [];
        const contents = [];
        const partsOf = (content) => {
            if (typeof content === 'string') return content ? [{ text: content }] : [];
            if (!Array.isArray(content)) return content == null ? [] : [{ text: String(content) }];
            const out = [];
            for (const p of content) {
                if (!p) continue;
                if (p.type === 'text' && p.text) out.push({ text: String(p.text) });
                else if (p.type === 'image_url') {
                    const u = String((p.image_url && p.image_url.url) || p.url || '');
                    const m = u.match(/^data:([^;]+);base64,(.*)$/);
                    if (m) out.push({ inline_data: { mime_type: m[1], data: m[2] } });
                    else if (u) out.push({ text: '[圖片: ' + u + ']' });
                } else if (p.type === 'video_url') {
                    // 公開的 YouTube 連結：Gemini 自己去看（畫面＋聲音）。OpenAI 相容那條（OpenRouter）原樣送 video_url
                    //   video_url 帶 start／end（秒）＝只看那一段（白板丟歌單只聽一首）
                    const v = p.video_url || {};
                    const u = String(v.url || p.url || '');
                    if (u) {
                        const part = { file_data: { file_uri: u } };
                        const st = Number(v.start), en = Number(v.end);
                        if (isFinite(en) && en > 0 && !(st >= en)) part.video_metadata = Object.assign(st > 0 ? { start_offset: Math.floor(st) + 's' } : {}, { end_offset: Math.ceil(en) + 's' });
                        else if (st > 0) part.video_metadata = { start_offset: Math.floor(st) + 's' };
                        out.push(part); hasVideo = true;
                    }
                }
            }
            return out;
        };
        let hasVideo = false;
        for (const m of (messages || [])) {
            if (!m) continue;
            const role = m.role === 'assistant' ? 'model' : (m.role === 'system' ? 'system' : 'user');
            const parts = partsOf(m.content);
            if (!parts.length) continue;
            if (role === 'system') { sys.push(...parts.filter(p => p.text).map(p => p.text)); continue; }
            const last = contents[contents.length - 1];
            if (last && last.role === role) last.parts.push(...parts);
            else contents.push({ role, parts });
        }
        if (!contents.some(c => c.role === 'user')) contents.push({ role: 'user', parts: [{ text: "Let's get started." }] });
        const body = { contents, safetySettings: o.vertex ? GEMINI_SAFETY_OFF_VERTEX : GEMINI_SAFETY_OFF };
        if (sys.length) body.systemInstruction = { parts: [{ text: sys.join('\n\n') }] };
        const gc = {};
        if (isFinite(o.temperature)) gc.temperature = o.temperature;
        if (o.maxTokens > 0) gc.maxOutputTokens = o.maxTokens;
        if (o.top_p !== undefined && isFinite(o.top_p)) gc.topP = o.top_p;
        if (o.thinking && o.budget > 0) gc.thinkingConfig = { thinkingBudget: o.budget };
        // 影片一秒一秒算份量：用低畫質（每格少很多），長一點的討論會也吃得下、免費額度撐得久
        if (hasVideo) gc.mediaResolution = 'MEDIA_RESOLUTION_LOW';
        if (Object.keys(gc).length) body.generationConfig = gc;
        return body;
    }
    win.OS_TO_GEMINI_BODY = _toGeminiBody;

    // 原生格式（Gemini／Claude）的根網址：她填的可能帶 /v1、/v1beta…、/chat/completions、/messages、結尾斜線，一律剝到根。
    //   送生成、設置頁的測試和拉模型清單都用這一支（OS_API.nativeBase），以前四處各剝各的，結尾斜線的剝法還不一樣
    function _nativeBase(fmt, url) {
        let s = String(url || '').replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
        s = (fmt === 'gemini') ? s.replace(/\/v1beta.*$/, '') : s.replace(/\/messages$/, '');
        return s.replace(/\/v1$/, '').replace(/\/+$/, '');
    }

    // 🟦 Vertex（Google Cloud 上的 Gemini，11-07 接）：網頁版沒有酒館後端拿服務帳號那把鑰匙換通行證，
    //   所以只接 Vertex 自己發的「API 金鑰」（酒館 Vertex 設定裡叫 express 的那種）。請求格式選「Gemini 原生」、
    //   網址填 https://aiplatform.googleapis.com 就好；照 Cloud 主控台抄的長網址（帶 /projects/…/locations/…）也認，照留。
    //   body、回應跟 Gemini 原生一樣，只有網址不同：…/v1[/projects/P/locations/L]/publishers/google/models/{模型}:generateContent
    function _isVertexUrl(url) { return /^https?:\/\/([a-z0-9-]+-)?aiplatform\.googleapis\.com(\/|$)/i.test(String(url || '').trim()); }
    function _vertexRoot(url) {
        const s = String(url || '').trim();
        const host = (s.match(/^https?:\/\/[^/]+/i) || ['https://aiplatform.googleapis.com'])[0];
        const pl = s.match(/\/projects\/([^/?#]+)\/locations\/([^/?#]+)/);
        return { host, scope: pl ? '/projects/' + pl[1] + '/locations/' + pl[2] : '' };
    }
    // Vertex 不收一般的 API 金鑰（11-07 用假金鑰從瀏覽器打過：回 401「API keys are not supported by this API」），
    //   要「綁在服務帳號上」的那種。看到這句就補一行中文，告訴她換哪種金鑰
    function _vertexHint(url, msg) {
        return (_isVertexUrl(url) && /API keys are not supported/i.test(String(msg || '')))
            ? msg + '\n→ Vertex 只收「綁在服務帳戶上」的 API 金鑰：Google Cloud 建金鑰時勾「透過服務帳戶驗證 API 呼叫」，選有 Vertex 權限的那個服務帳戶。'
            : msg;
    }
    // 模型名她可能貼成 models/xxx 或 publishers/google/models/xxx：只留最後那段
    function _geminiModelId(model) { return String(model || '').trim().replace(/^.*\/models\//, '').replace(/^models\//, ''); }
    // Gemini 原生「生一篇」的網址（Gemini API 和 Vertex 兩種）：送生成、設置頁測試共用這一支
    function _geminiGenUrl(url, model, key) {
        const m = encodeURIComponent(_geminiModelId(model)), k = encodeURIComponent(String(key || ''));
        if (_isVertexUrl(url)) { const r = _vertexRoot(url); return r.host + '/v1' + r.scope + '/publishers/google/models/' + m + ':generateContent?key=' + k; }
        return _nativeBase('gemini', url) + '/v1beta/models/' + m + ':generateContent?key=' + k;
    }
    // Gemini 原生的模型清單（設置頁「拉模型」主副兩顆共用）→ 名字陣列。Vertex 只列 gemini 開頭的（Google 那份清單還有圖片、語音一大堆）
    async function _geminiModelList(url, key) {
        const k = String(key || '');
        if (_isVertexUrl(url)) {
            const r = _vertexRoot(url);
            const res = await fetch(r.host + '/v1beta1/publishers/google/models?pageSize=200&key=' + encodeURIComponent(k), { method: 'GET', headers: { 'x-goog-api-key': k } });
            if (!res.ok) {
                const err = await res.json().catch(() => null);
                throw new Error(_vertexHint(url, 'Vertex 的金鑰拉不到模型清單（' + res.status + (err && err.error && err.error.message ? '：' + err.error.message : '') + '），模型選單最下面選「手動輸入模型名稱」，例如 gemini-3.1-pro-preview'));
            }
            const data = await res.json();
            return (data.publisherModels || []).map(m => _geminiModelId((m && m.name) || '')).filter(id => /^gemini/i.test(id));
        }
        const res = await fetch(_nativeBase('gemini', url) + '/v1beta/models?key=' + encodeURIComponent(k), { method: 'GET', headers: { 'x-goog-api-key': k } });
        if (!res.ok) throw new Error(`API 錯誤: ${res.status}`);
        const data = await res.json();
        return (data.models || []).map(m => String((m && m.name) || m).replace(/^models\//, '')).filter(Boolean);
    }

    // 🍎 抄酒館的作業（11-13 起酒館有啥就跟著更新成啥）：
    //   接口那邊拉不到模型清單時（Vertex 綁服務帳戶的金鑰一拉就 401），改列 SillyTavern 選單上的那份——酒館每一版都會跟著出新模型更新它。
    //   酒館裡＝直接讀她酒館當下的選單；網頁版＝讀 SillyTavern 官方最新版（release 分支）的網頁、挑出那幾個選單，這次打開期間記著不重抓。
    //   🚨 選單上沒有的（例如她手動輸入的新模型）不在這份裡，設置頁會把她原本選的那個留著
    const _ST_SELECT = { google: 'model_google_select', vertex: 'model_vertexai_select', claude: 'model_claude_select' };
    const _ST_PAGE = 'https://raw.githubusercontent.com/SillyTavern/SillyTavern/release/public/index.html';
    let _stLists = null;   // { google:[], vertex:[], claude:[] }
    const _stOk = v => v && !/^custom$/i.test(v);
    async function _tavernModelList(fmt, url) {
        const kind = fmt === 'anthropic' ? 'claude' : (_isVertexUrl(url) ? 'vertex' : 'google');
        try {   // 酒館裡：她酒館當下的選單
            const sel = (win.document || document).getElementById(_ST_SELECT[kind]);
            const live = sel ? Array.from(sel.querySelectorAll('option')).map(o => String(o.value || '').trim()).filter(_stOk) : [];
            if (live.length) return live;
        } catch (e) {}
        if (!_stLists) {
            const res = await fetch(_ST_PAGE, { method: 'GET' });
            if (!res.ok) throw new Error('讀不到 SillyTavern 的模型清單（' + res.status + '）');
            const html = await res.text();
            const out = {};
            Object.keys(_ST_SELECT).forEach(k => {
                const m = html.match(new RegExp('<select id="' + _ST_SELECT[k] + '"[^>]*>([\\s\\S]*?)</select>'));
                out[k] = m ? Array.from(m[1].matchAll(/<option value="([^"]+)"/g)).map(x => x[1].trim()).filter(_stOk) : [];
            });
            _stLists = out;
        }
        return (_stLists[kind] || []).slice();
    }

    // OpenAI 形狀的 messages → Anthropic 原生（POST /v1/messages）body。
    //   為什麼要這條：Anthropic 的 OpenAI 相容入口不支援緩存（官方文件明寫），要省錢只能走原生、自己標 cache_control。
    //   開頭連著的 system 收成 system；中間冒出來的 system 不搬到最前面（順序會亂、開頭也會跟著變），當成 user 那邊的字留在原位。
    //   同角色連著的併成一則；第一則不是 user 就補一則（同 Gemini 那句）。圖片 data URL → base64 圖、網址圖 → url 圖。
    //   緩存斷點兩個：system 尾巴、最後一則的最後一塊（每一通都把到目前為止的開頭存起來，下一通開頭一樣就讀得到）。
    //   溫度、top_p 只在不是 1 的時候送（Claude 5 那幾顆連送預設值都會退）；懲罰值 Anthropic 沒有，不送。
    function _toAnthropicBody(messages, o) {
        o = o || {};
        const sys = [];
        const out = [];
        const blocksOf = (content) => {
            if (typeof content === 'string') return content ? [{ type: 'text', text: content }] : [];
            if (!Array.isArray(content)) return content == null ? [] : [{ type: 'text', text: String(content) }];
            const res = [];
            for (const p of content) {
                if (!p) continue;
                if (p.type === 'text' && p.text) res.push({ type: 'text', text: String(p.text) });
                else if (p.type === 'image_url') {
                    const u = String((p.image_url && p.image_url.url) || p.url || '');
                    const m = u.match(/^data:([^;]+);base64,(.*)$/);
                    if (m) res.push({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } });
                    else if (/^https?:\/\//i.test(u)) res.push({ type: 'image', source: { type: 'url', url: u } });
                }
            }
            return res;
        };
        let lead = true;
        for (const m of (messages || [])) {
            if (!m) continue;
            const blocks = blocksOf(m.content);
            if (!blocks.length) continue;
            if (m.role === 'system' && lead) { sys.push(...blocks.filter(b => b.text).map(b => b.text)); continue; }
            lead = false;
            const role = m.role === 'assistant' ? 'assistant' : 'user';
            const last = out[out.length - 1];
            if (last && last.role === role) last.content.push(...blocks);
            else out.push({ role, content: blocks });
        }
        if (!out.length || out[0].role !== 'user') out.unshift({ role: 'user', content: [{ type: 'text', text: "Let's get started." }] });
        const tail = out[out.length - 1].content;
        tail[tail.length - 1] = Object.assign({}, tail[tail.length - 1], { cache_control: { type: 'ephemeral' } });
        const body = { model: o.model, max_tokens: o.maxTokens > 0 ? o.maxTokens : 8192, messages: out };
        if (sys.length) body.system = [{ type: 'text', text: sys.join('\n\n'), cache_control: { type: 'ephemeral' } }];
        if (isFinite(o.temperature) && o.temperature !== 1) body.temperature = Math.min(1, Math.max(0, o.temperature));
        if (o.top_p !== undefined && isFinite(o.top_p) && o.top_p !== 1) body.top_p = o.top_p;
        if (['low', 'medium', 'high', 'xhigh', 'max'].indexOf(o.effort) !== -1) body.output_config = { effort: o.effort };
        if (o.thinkingSummary) body.thinking = { type: 'adaptive', display: 'summarized' };   // 回傳思考摘要（原始思考官方從來不給）
        return body;
    }
    // Claude 原生格式的回覆 → { text, thinking, refusal }
    //   thinking＝官方給的思考摘要（要 display:'summarized' 才有字，不然是空字串）
    //   refusal＝官方的自動安全檢查擋下（HTTP 200、stop_reason 'refusal'），category 例如 reasoning_extraction（在挖他的思考過程）
    function _fromAnthropicData(d) {
        const blocks = (d && Array.isArray(d.content)) ? d.content : [];
        const text = blocks.filter(b => b && b.type === 'text').map(b => b.text).join('');
        const thinking = blocks.filter(b => b && b.type === 'thinking' && b.thinking).map(b => String(b.thinking).trim()).filter(Boolean).join('\n\n');
        const refusal = (d && d.stop_reason === 'refusal') ? { category: (d.stop_details && d.stop_details.category) || '' } : null;
        return { text, thinking, refusal };
    }
    // 這幾顆不管開不開都會先想（思考照樣算錢），差別只在回不回傳摘要，所以開摘要不多花錢。
    //   其他型號（Opus 4.8 以前、Haiku）沒寫 thinking 就不想，這裡不替她多開
    function _thinksAnyway(model) { return /claude-(?:sonnet-5|opus-5|fable|mythos)/i.test(String(model || ''));
    }
    win.OS_TO_ANTHROPIC_BODY = _toAnthropicBody;

    // 上游回的用量收成同一種形狀：input＝整包送出去的（含緩存讀到、寫進的）、cacheRead＝讀到緩存的那段、cacheWrite＝這次存進緩存的。
    //   OpenAI 形狀（含 Gemini 的相容入口）：prompt_tokens_details.cached_tokens；DeepSeek：prompt_cache_hit_tokens；
    //   Anthropic 原生：input_tokens 只算沒緩存的那段，要加回去；Gemini 原生：usageMetadata.cachedContentTokenCount。拿不到回 null。
    function _usageOf(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const n = v => (isFinite(+v) ? +v : 0);
        const u = raw.usage;
        if (u && (u.input_tokens !== undefined || u.cache_read_input_tokens !== undefined)) {
            const read = n(u.cache_read_input_tokens), write = n(u.cache_creation_input_tokens);
            return { input: n(u.input_tokens) + read + write, output: n(u.output_tokens), cacheRead: read, cacheWrite: write };
        }
        if (u && u.prompt_tokens !== undefined) {
            const read = n((u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) || u.prompt_cache_hit_tokens);
            return { input: n(u.prompt_tokens), output: n(u.completion_tokens), cacheRead: read, cacheWrite: 0 };
        }
        const g = raw.usageMetadata;
        if (g) return { input: n(g.promptTokenCount), output: n(g.candidatesTokenCount), cacheRead: n(g.cachedContentTokenCount), cacheWrite: 0 };
        return null;
    }

    // 緩存監控用的分段指紋：照「上游實際看到的順序」把這一通切成段，每段只留 [名字, 字數, 指紋]，不留原文。
    //   控制台拿前後兩通比，第一個指紋不同的段＝緩存從那裡斷掉（上游的緩存只認「開頭一模一樣」的那截）。
    //   Gemini 原生格式會把所有 system 收進 systemInstruction 放最前面，所以排在歷史後面的 system 段要先搬上來再切。
    //   system 段照 os_inject_blocks 包的樣子切：自成一行的 <名字> … </名字> 算一段，沒包起來的字算「散字」。
    //   名字的寫法：'<名字'＝那一塊、'@第幾則'＝system 裡的散字、'u'／'a'＋序號＝對話（使用者／模型）。
    const SEG_MAX = 80;
    function _fp(s) {
        let h = 0x811c9dc5;
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
        return (h >>> 0).toString(36);
    }
    function _segText(c) {
        if (typeof c === 'string') return c;
        if (Array.isArray(c)) return c.map(p => (p && p.type === 'text') ? String(p.text || '') : (p && p.type ? '[' + p.type + ']' : '')).join('\n');
        return c == null ? '' : String(c);
    }
    const SEG_OPEN = /^<([^\s<>\/!?]{1,40})(?:\s[^<>\n]*)?>[ \t]*$/gm;
    function _segsOf(messages, fmt) {
        const all = (messages || []).filter(Boolean);
        const order = (fmt === 'gemini') ? all.filter(m => m.role === 'system').concat(all.filter(m => m.role !== 'system')) : all;
        const out = [];
        let turn = 0, sysNo = 0;
        for (const m of order) {
            if (out.length >= SEG_MAX) break;
            const t = _segText(m.content);
            if (m.role !== 'system') { turn++; out.push([(m.role === 'assistant' ? 'a' : 'u') + turn, t.length, _fp(t)]); continue; }
            sysNo++;
            let last = 0, mm, opens = 0;
            SEG_OPEN.lastIndex = 0;
            while (out.length < SEG_MAX && opens++ < 200 && (mm = SEG_OPEN.exec(t))) {
                const close = '</' + mm[1] + '>';
                const end = t.indexOf(close, SEG_OPEN.lastIndex);
                if (end < 0) continue;
                const pre = t.slice(last, mm.index);
                if (pre.trim()) out.push(['@' + sysNo, pre.length, _fp(pre)]);
                const blk = t.slice(mm.index, end + close.length);
                out.push(['<' + mm[1].slice(0, 24), blk.length, _fp(blk)]);
                last = end + close.length;
                SEG_OPEN.lastIndex = last;
            }
            const tail = t.slice(last);
            if (tail.trim() && out.length < SEG_MAX) out.push(['@' + sysNo, tail.length, _fp(tail)]);
        }
        return out;
    }

    // AVS 快捷引用（os_avs_engine.js 必須在本檔之前載入）
    const _avsRead  = () => win._AVS_ENGINE?.read?.()       ?? {};
    const _avsApply = (t) => win._AVS_ENGINE?.apply?.(t);

    // ── 用量計數（CTX 面板用）：追蹤一輪劇情觸發幾次文字 API + 幾次生圖 ──
    //   tText/tImg = 本輪(本次主模型生成 → 下次生成之間)；text/img = 本次開啟累計。
    //   tBy/tImgBy = 本輪每件事各幾次（CTX 那行底下列明細）：文字記任務 id（顯示時照 LLM_TASKS 換中文，查不到照原字），生圖記用途名。
    //   方法每次載入都重掛（舊物件留著累計數字，換新版時方法跟著換）
    win.AURELIA_USAGE = win.AURELIA_USAGE || { text: 0, img: 0, tText: 0, tImg: 0 };
    Object.assign(win.AURELIA_USAGE, {
        tBy: win.AURELIA_USAGE.tBy || {}, tImgBy: win.AURELIA_USAGE.tImgBy || {},
        bumpText: function (what) { this.text++; this.tText++; const k = what || ''; this.tBy[k] = (this.tBy[k] || 0) + 1; },
        bumpImg:  function (what) { this.img++;  this.tImg++;  const k = what || ''; this.tImgBy[k] = (this.tImgBy[k] || 0) + 1; },
        newTurn:  function () { this.tText = 0; this.tImg = 0; this.tBy = {}; this.tImgBy = {}; }
    });

    // ── 副/主模型輸出記錄環形緩衝（DEBUG 面板「副模型」「主模型」TAB 讀；每次呼叫存 prompt／原始輸出／狀態／耗時）──
    win.AURELIA_API_LOG = win.AURELIA_API_LOG || [];     // 🔥 全局：中央 chat 記「所有」文字呼叫(rec.cat=main/sec/aux + rec.route 用途)
    // 誰想跟著這份記錄動就掛在這裡（控制台的記錄頁靠它「新的來一筆就補一筆」，不是每幾秒整頁重畫）
    win.AURELIA_API_LOG_HOOKS = win.AURELIA_API_LOG_HOOKS || [];
    function _apiLogFire(kind, rec) {
        const hs = win.AURELIA_API_LOG_HOOKS || [];
        for (let i = 0; i < hs.length; i++) { try { hs[i](kind, rec); } catch (e) {} }
    }
    const SEC_LOG_MAX = 120;
    let _secSeq = 0;
    function _apiLogPromptText(messages) {
        try {
            return (messages || []).map(m => {
                const role = (m && m.role) || '?';
                let c;
                if (typeof m.content === 'string') c = m.content;
                else if (Array.isArray(m.content)) c = m.content.map(p => (p && p.text) || (p && p.type) || '').join('\n');
                else c = JSON.stringify(m && m.content);
                return '【' + role + '】\n' + c;
            }).join('\n\n');
        } catch (e) { return ''; }
    }
    // 送出前那包還會再長（前置指令插在最前面）：記錄那筆要換成真正送出去的那包。
    //   以前在入口就記死，控制台看到的永遠是插之前的 —— 看記錄只有一段、會以為前置指令沒帶。
    function _apiLogRefresh(rec, messages) {
        if (!rec) return;
        rec.prompt = _apiLogPromptText(messages);
        _apiLogFire('tok', rec);
        _estTok(_msgsText(messages)).then(n => { rec.inTok = n; _apiLogFire('tok', rec); }).catch(() => {});
    }
    function _apiLogStart(arr, messages) {
        // 記整包送出的 messages（標 role），DEBUG 面板「📤 送出 prompt」才看得到完整 sysPrompt＋上下文＋歷史；
        // 原本只撈最後一則 user → 跟 inTok（用整包估）對不起來，也看不到組好的人設/世界觀。
        const prompt = _apiLogPromptText(messages);
        const rec = { id: (++_secSeq), t: Date.now(), ok: null, ms: 0, prompt: prompt, raw: '', err: '' };
        try {
            arr.push(rec);
            while (arr.length > SEC_LOG_MAX) arr.shift();
        } catch (e) {}
        _apiLogFire('start', rec);
        return rec;
    }
    function _secLogEnd(rec, ok, payload) {
        if (!rec) return;
        rec.ok = !!ok;
        rec.ms = Date.now() - rec.t;
        if (ok) rec.raw = (typeof payload === 'string') ? payload : '';
        else rec.err = (payload && payload.message) ? payload.message : String(payload);
        _apiLogFire('end', rec);
    }
    // token 估算：優先用酒館 tokenizer；PWA/取不到 → 粗估(CJK≈1字1token、其餘≈4字1token)。非阻塞。
    //   🚨 控制台記錄、用量、劇情監視器（_lastCtx）都用這一支估：以前 chat 裡另算一份「字數×0.5」，同一通兩個面板數字不一樣
    async function _estTok(text) {
        const s = String(text || '');
        if (!s) return 0;
        try {
            const ST = win.SillyTavern || (win.parent && win.parent.SillyTavern);
            if (ST && typeof ST.getTokenCountAsync === 'function') return await ST.getTokenCountAsync(s);
        } catch (e) {}
        return _estTokRough(s);
    }
    function _estTokRough(text) {
        const s = String(text || '');
        const cjk = (s.match(/[㐀-鿿豈-﫿぀-ヿ]/g) || []).length;
        return cjk + Math.ceil((s.length - cjk) / 4);
    }
    // _lastCtx 的回覆 token：先放粗估，酒館 tokenizer 算完再換掉（跟記錄那筆 outTok 同一個數）
    function _ctxRecvTok(ctx, text) {
        ctx.recvTokens = _estTokRough(text);
        _estTok(text).then(n => { ctx.recvTokens = n; }).catch(() => {});
        return ctx;
    }
    // 🧳 隔離開關（微信 → 那間 → 聊天設置）：從別的故事借過來的人，不該讀到「你這本」的
    //    世界書與劇情。開關管的是「要不要吃當前世界書和當前歷史上下文」。
    //    🚨 只認手機聊天與通話那兩條路：大廳與工具型呼叫的 GLOBAL_ACTIVE_ID 可能還停在上一間聊天室，
    //       照著它隔離會誤傷。通話會把 GLOBAL_ACTIVE_ID 指到正在講電話的那個人，所以可以一起認。
    //       他們自己那間的對話記錄不受影響，永遠照給。
    function _wxIsolate(promptKey) {
        const off = { lore: false, story: false };
        if (promptKey !== 'wx_chat_system' && promptKey !== 'call_voice_system') return off;
        try {
            const app = win.wxApp;
            const id = app && app.GLOBAL_ACTIVE_ID;
            const c = (id && app.GLOBAL_CHATS) ? app.GLOBAL_CHATS[id] : null;
            if (!c) return off;
            return { lore: c.noLore === true, story: c.noHistory === true };
        } catch (e) { return off; }
    }

    // 📞 正在講的這一通從哪一則開始：最後一個「通話開始」，而且它後面沒有「通話結束」。
    //    回傳它在 windowMsgs（聊天歷史的尾巴那一段）裡的位置；還在響鈴、這一通還沒接通就回 -1。
    //    講很久、窗口切在這一通中間的話，整段都算這一通，回 0。
    //    🚨 以前歷史最後一律補「現在是新接起來的一通電話」，連這一通剛講過的話也被算成「以前」，
    //       模型每一輪都當成剛接起來：句句開頭「喂」、剛說好要測試轉頭就忘（2026-09-13 實測抓到的）。
    function _openCallAt(windowMsgs, allMsgs) {
        const all = allMsgs || windowMsgs || [];
        let start = -1;
        for (let i = all.length - 1; i >= 0; i--) {
            const m = all[i];
            if (!m) continue;
            if (m._callEnd || m._missed) break;
            if (m._callStart) { start = i; break; }
        }
        if (start < 0) return -1;
        const offset = all.length - (windowMsgs || []).length;
        return Math.max(0, start - offset);
    }
    const _CALL_PAST_NOTE = '（以上都是以前發生過的對話與通話，不是現在。現在是新接起來的一通電話：先想清楚距離上次過了多久、這段時間裡發生過什麼，不要假設上次沒講完的話還在繼續，也不要假設上次借走、約好、拿走的東西還維持當時的狀態。）';
    // ⏰ 沒開時間感知的那一間，電話也一樣不提時間 —— 通話跟微信是同一個人、吃同一個開關。
    //   劇情上的連續性（上次借走、約好的東西）照樣要提醒，那跟她坐在電腦前多久沒關係。
    const _CALL_PAST_NOTE_NOTIME = '（以上都是以前發生過的對話與通話，不是現在。現在是新接起來的一通電話：不要去算距離上次過了多久，也不要提對方隔了多久才打來。'
        + '但不要假設上次沒講完的話還在繼續，也不要假設上次借走、約好、拿走的東西還維持當時的狀態。）';
    const _CALL_NOW_NOTE = '（以上都是以前發生過的對話與通話，不是現在。下面是現在正在講的這一通電話——早就接通了，下面每一句都是這一通裡剛剛才講過的話，順著講下去。）';

    // 把 messages 拼成純文字（多模態只取 text 片段）供估 token
    function _msgsText(messages) {
        try {
            return (messages || []).map(m => {
                if (typeof m.content === 'string') return m.content;
                if (Array.isArray(m.content)) return m.content.map(p => (p && p.text) || '').join(' ');
                return '';
            }).join('\n');
        } catch (e) { return ''; }
    }

    // 酒館主模型每次生成＝一輪起點：歸零本輪 + 主模型本身計一次。
    //   (副模型走 OS_API.chat、生圖走 image_manager，各自計數；大總結 generateRaw 也會觸發此事件→只計次、不重置輪)
    (function _hookUsageTurn() {
        if (!win.eventOn || !win.tavern_events || !win.tavern_events.GENERATION_STARTED) { setTimeout(_hookUsageTurn, 1000); return; }
        win.eventOn(win.tavern_events.GENERATION_STARTED, function (type, opts, dryRun) {
            try {
                if (dryRun) return;   // 🚫 dryRun 空跑非真 API 呼叫 → 別計次(免 API 次數算錯)
                if (win.__AURELIA_SUMMARIZING) { win.AURELIA_USAGE.bumpText('大總結'); return; }
                win.AURELIA_USAGE.newTurn();
                win.AURELIA_USAGE.bumpText('劇情正文');
            } catch (e) {}
        });
    })();

    // --- 1. 核心清洗函數 ---
    // keepFences=true：跳過「吃 markdown 三反引號圍欄」那步。
    //   劇情顯示要砍圍欄（不想 ``` 字面跑進對話框），但創作室生成 JSON 程式碼時，
    //   AI 寫的 /```/g 之類三反引號是「資料」不是「顯示圍欄」，砍掉會把 /```/g 削成 //g（=註解）整段壞掉。
    // 最近一次回覆裡抓到的 AI 思考（<think>、原生推理欄位）。OS_THINK 只有網頁版有載；
    //   大廳聊天要把「這則回覆是怎麼想的」跟著紀錄存起來、兩邊都看得到，就靠這一份（OS_API.lastThink(從幾點起)）。
    let _lastThink = null;
    function _noteThink(t, raw) {
        t = String(t || '').trim(); if (!t) return;
        _lastThink = { t: Date.now(), text: t };
        if (win.OS_THINK) win.OS_THINK.push(t, raw);
    }
    function cleanRawOutput(text, keepFences) {
        if (!text || typeof text !== 'string') return text;
        let cleaned = text;

        const thinkBlocks = [];
        // 開頭那段思考：界線＝回覆裡「最後一個」思考結尾標籤，它前面全是思考（開頭有沒有開頭標籤都一樣）。
        //   ① 預設最後一段預填了開頭標籤時，回覆一開頭就在思考裡、前面沒有開頭標籤，配對式的切法找不到它；
        //   ② 思考內文常提到標籤字樣（「<thinking>… 放最前面」「接著 <content>…</content>」），照第一組配對切會切在那些字樣上，
        //      正文剩半截、後面解析抓到的是字樣裡的那組。酒館用的 parseReasoningFromString 也是第一組配對，所以不借它，只借它的前後綴：
        //   標籤認常見那幾種，酒館「推理」設定開了自動解析就再加它的前綴／後綴（getContext().powerUserSettings.reasoning）。
        //   結尾標籤後面要還有東西才切（不然整段都會被當思考）；keepFences（創作室寫程式）不走這條：程式碼裡可能寫著這些字樣
        if (!keepFences) {
            try {
                const _pairs = [['<thinking>', '</thinking>'], ['<think>', '</think>'], ['<thoughts>', '</thoughts>'], ['<thought>', '</thought>'], ['<reasoning>', '</reasoning>'], ['<thinking_process>', '</thinking_process>']];
                const _stx = win.SillyTavern && win.SillyTavern.getContext ? win.SillyTavern.getContext() : null;
                const _rs = _stx && _stx.powerUserSettings && _stx.powerUserSettings.reasoning;
                if (_rs && _rs.auto_parse && _rs.prefix && _rs.suffix) _pairs.unshift([String(_rs.prefix).trim(), String(_rs.suffix).trim()]);
                const _low = cleaned.toLowerCase();
                let _at = -1, _pair = null;
                _pairs.forEach(p => { const i = p[1] ? _low.lastIndexOf(p[1].toLowerCase()) : -1; if (i > _at) { _at = i; _pair = p; } });
                if (_pair && _at > 0 && cleaned.slice(_at + _pair[1].length).trim()) {
                    let head = cleaned.slice(0, _at).trim();
                    if (head.toLowerCase().indexOf(_pair[0].toLowerCase()) === 0) head = head.slice(_pair[0].length).trim();
                    const _tag = (_pair[1].match(/^<\/([a-z_]+)>$/i) || [])[1];
                    if (head) thinkBlocks.push(_tag ? '[' + _tag.toUpperCase() + ']\n' + head : head);
                    cleaned = cleaned.slice(_at + _pair[1].length);
                }
            } catch (e) {}
        }
        // 🔥 思考鏈剝離：CoT 用哪種標籤包都收（<think>/<thinking>/<thought(s)>/<reasoning>/<thinking_process>/<vars_analyze>），送入思考面板、不顯示進聊天
        cleaned = cleaned.replace(/<(think(?:ing)?|thoughts?|reasoning|thinking_process|vars_analyze)>([\s\S]*?)<\/\1>/gi, (_, tag, inner) => {
            const trimmed = inner.trim();
            if (trimmed) thinkBlocks.push(`[${tag.toUpperCase()}]\n${trimmed}`);
            return ''; // 從最終顯示文本中剔除
        });
        // 原生推理模型/酒館常把思考包成 <details type="reasoning">…</details> → 一併剝掉，別漏進聊天
        cleaned = cleaned.replace(/<details\b[^>]*reasoning[^>]*>[\s\S]*?<\/details>/gi, '');
        
        if (thinkBlocks.length > 0) _noteThink(thinkBlocks.join('\n\n──────\n\n'), text);

        if (thinkBlocks.length === 0) {
            const wxStart = cleaned.search(/<chat\b|\[wx_os\]|\[Chat:/i);
            if (wxStart > 20) {
                const preamble = cleaned.substring(0, wxStart).trim();
                if (preamble.length > 10 && win.OS_THINK) {
                    _noteThink('[前置推理]\n' + preamble, text);
                    cleaned = cleaned.substring(wxStart);
                }
            }
        }

        // 🔥 AVS 系統：攔截 <vars> 動態變數（升級：更寬鬆的標籤匹配，防呆機制）
        cleaned = cleaned.replace(/<vars\b[^>]*>([\s\S]*?)<\/vars>/gi, (_, inner) => {
            console.log('🌟 [OS_API] 成功攔截 <vars> 區塊，轉交 AVS 引擎處理');
            try {
                _avsApply(inner.trim());
            } catch(e) {
                console.warn('[OS_API] <vars> 交接失敗:', e, inner);
            }
            return '';
        });

        // 🔥 終極修復：過濾 AI 幻覺產生的危險 HTML 標籤，防止 file:/// 模式下 iframe 渲染崩潰
        cleaned = cleaned.replace(/<(iframe|script|meta|link|object|embed)[^>]*>[\s\S]*?<\/\1>/gi, '');
        cleaned = cleaned.replace(/<(iframe|script|meta|link|object|embed)[^>]*\/?>/gi, '');

        if (!keepFences) {
            cleaned = cleaned.replace(/```[a-zA-Z]*\n?([\s\S]*?)```/g, "$1");
        }
        cleaned = cleaned.trim();
        return cleaned;
    }

    // --- 1.5. 歷史記錄 VN 格式清洗 ---

    // [Char|…] 有兩種欄數：一般模式 [Char|名|表情|「台詞」|Stay/Leave]、自由模式 [Char|名|「台詞」|Stay/Leave]，
    //   通話還有 [Char|名|表情|內容]／[Char|名|內容]。以前用一條只認五欄的規則抓「第三欄」當台詞，
    //   四欄的第三欄是 Stay，歷史裡就變成「角色名: Stay」。改成照欄位找：先剝掉尾巴的 Stay/Leave，
    //   台詞是帶「」或 *…* 的那一欄，都沒有就取剩下的最後一欄。
    function _charLine(inner, sep) {
        const f = String(inner || '').split('|');
        const name = String(f[1] || '').trim();
        let rest = f.slice(2).map(x => String(x || '').trim());
        while (rest.length > 1 && /^(stay|leave)$/i.test(rest[rest.length - 1])) rest.pop();
        let d = rest.find(x => /[「」*]/.test(x));
        if (d == null) d = rest.length ? rest[rest.length - 1] : '';
        if (!name) return '';
        return name + sep + d;
    }
    function stripVnTags(text) {
        if (!text || typeof text !== 'string') return '';
        let s = text;
        // 🔥 AVS 擴充：將 status、vars、vars_analyze 一併從歷史記錄中隱藏，不浪費 Token
        s = s.replace(/<(session_settlement|status|vars|vars_analyze)>[\s\S]*?<\/\1>/gi, '');
        s = s.replace(/<\/?(content|summary)>/gi, '');
        s = s.replace(/<(think(?:ing)?|thoughts?|reasoning|thinking_process)>([\s\S]*?)<\/\1>/gi, '');
        s = s.replace(/<details\b[^>]*reasoning[^>]*>[\s\S]*?<\/details>/gi, '');
        s = s.replace(/\[(Char\|[^\]\n]*)\]/g, (_, inner) => _charLine(inner, ': '));
        s = s.replace(/\[Nar\|([^|\]]+)(?:\|[^\]]+)?\]/g,
            (_, t) => `(${t.trim()})`);
        s = s.replace(/\[Inner\|[^|]+\|([^|\]]+)(?:\|[^\]]+)?\]/g,
            (_, t) => `(${t.trim()})`);
        s = s.replace(/\[Sys\|[^|]+\|([^\]]+)\]/g, (_, t) => t.trim());
        s = s.replace(/\[(Story|Chapter|Protagonist|Area|BGM|Bg|Trans|Item|scene)[^\]]*\]/gi, '');
        s = s.replace(/\[[^\[\]\n]{1,60}\]/g, '');
        s = s.replace(/<[^>]+>/g, '');
        s = s.replace(/\n{3,}/g, '\n\n').trim();
        return s;
    }

    // --- 1.6. 微信 app：聊天室標頭與「這一間是誰」 ---
    //   每則存的 raw 前面都有 [Chat: 名|代號]＋[With: 名單]（重建聊天室要用），送給模型時拿掉：
    //   它每輪都看到就會每句照抄，抄錯代號還會長出一間空聊天室。發話人 [名字] 留著。
    function _wxStripHeads(text) {
        return String(text == null ? '' : text)
            .replace(/^[ \t]*\[\s*(?:Chat|With)\s*[:：][^\]\n]*\][ \t]*(?:\r?\n|$)/gim, '')
            .replace(/^\s*\n/, '');
    }
    // 這一間是誰、群裡有誰、還能傳到哪幾間。能傳的那幾間寫成「名字＝代號」；回覆裡另開 <chat> 帶代號才會傳過去（wx_core _wxSplitRooms，只認代號）
    function _wxRoomsNote(apiChat) {
        if (!apiChat) return '';
        let contacts = [];
        try { contacts = (win.WX_CONTACTS && win.WX_CONTACTS.getAllCustomContacts) ? (win.WX_CONTACTS.getAllCustomContacts() || []) : []; } catch (e) {}
        const nameOf = (id) => {
            const c = contacts.find(x => x && x.id === id);
            if (c && c.name) return c.name;
            return /^(?:char|grp|avt|wx)_/i.test(String(id || '')) ? '' : String(id || '');   // 對不到名字的代號不露出來
        };
        const isMeId = (id) => id === 'User' || id === 'user' || id === '我';
        const name = String(apiChat.name || '').trim();
        let note;
        if (apiChat.isGroup) {
            const mem = (apiChat.members || []).filter(id => !isMeId(id)).map(nameOf).filter(Boolean);
            note = '【這一間】Ping 群聊「' + name + '」' + (mem.length ? '，成員：' + mem.join('、') : '') + '。群裡每一行都寫是誰說的。';
            // 劇情裡被禁言的人（wx_core 跑團同步記的 wxMuted）：這一輪不能在群裡說話
            const mu = apiChat.wxMuted;
            if (mu && mu.all) note += '\n現在全員禁言' + (mu.by ? '，只有' + mu.by + '能說話' : '，沒有人能說話') + '。';
            else if (mu && mu.names && mu.names.length) note += '\n被禁言、不能說話：' + mu.names.join('、') + '。';
        } else {
            note = '【這一間】在 Ping 跟「' + name + '」的私聊。';
        }
        let targets = [];
        try { targets = (win.wxApp && win.wxApp.roomTargets) ? (win.wxApp.roomTargets(apiChat.id) || []) : []; } catch (e) {}
        const tag = (t) => t.name + '＝' + t.id;
        const dm = targets.filter(t => t && !t.isGroup).map(tag).slice(0, 40);
        const gp = targets.filter(t => t && t.isGroup).map(tag).slice(0, 20);
        // 🚨 回這一間不要它寫代號：私聊代號長得像 char_105 這種三位數字，世界書一多、上下文裡同一類編號一堆，它常抄到別的，
        //    抄錯那一段就整個送不出去。沒寫代號本來就等於這一間，所以這裡只叫它寫 <chat>。
        note += '\n這一則回覆寫在 <chat> 裡，不用寫 id（要加 chatroom="' + name + '" 可以，只是給人看的）。';
        if (dm.length || gp.length) {
            note += '\n【可以傳到的聊天室】格式是「名字＝代號」：' + (dm.length ? '私聊：' + dm.join('，') : '') + (dm.length && gp.length ? '；' : '') + (gp.length ? '群聊：' + gp.join('，') : '')
                + '\n劇情上真的有人會另外傳訊息時，才再開一個 <chat id="那一間的代號">。'
                + '\n認人只認 id，一定要照抄；名字會被改、也分繁簡，寫了不算數。沒寫 id 的容器一律當成這一間。'
                + '\n清單以外的代號不會送出。';
        }
        return note;
    }

    // 兩條 buildContext 都在結尾叫這支：讀這一間、把代號清單推到整包最後（呼叫端接著才推她剛說的話）。
    async function _wxRoomsNoteLate(apiMessages, promptKey) {
        if (promptKey !== 'wx_chat_system') return;
        try {
            const _id = win.wxApp && win.wxApp.GLOBAL_ACTIVE_ID;
            if (!_id || !win.WX_DB || typeof win.WX_DB.getApiChat !== 'function') return;
            const _ac = await win.WX_DB.getApiChat(_id);
            const _rn = _ac ? _wxRoomsNote(_ac) : '';
            if (_rn) apiMessages.push({ role: 'system', content: _rn });
        } catch (e) {}
    }

    // 🖼 角色在微信裡自己動手的教學：換頭像（權限開了才教）、約定、改名改簽名、它記得我頭像的樣子。
    //   酒館版與獨立版兩條 buildContext 都叫這支——以前只寫在酒館那條，PWA 上的角色從來不知道能換頭像。
    function _wxAbilityBlocks(chatId) {
        const out = [];
        const push = (t) => { if (t) out.push({ role: 'system', content: t }); };
        try {
            const _av = win.WX_AVATAR_AI || (typeof window !== 'undefined' ? window.WX_AVATAR_AI : null);
            if (_av) {
                push(_av.instruction ? _av.instruction() : '');                  // 換頭像：權限關著回空字串＝一個字都不提
                push(_av.eventInstruction ? _av.eventInstruction() : '');        // 約定：不花錢，一律教
                push(_av.profileInstruction ? _av.profileInstruction() : '');    // 改名、改簽名：不花錢，一律教
                push(_av.seeMemoryText ? _av.seeMemoryText(chatId || '') : '');  // 它看過我頭像後自己寫的那句
            }
        } catch (e) {}
        push(_wxFriendBlock(chatId));                                             // 刪好友／拉黑／好友申請：不花錢，一律教
        push(_wxForeignBlock(chatId));                                            // 外語：這一間開了才教
        return out;
    }

    // 🌐 外語（聊天室設置裡一間一個開關）：誰傳訊息用哪種語言、結尾括號附翻譯。
    //   聊天規則禁止括號包旁白，這段要講明「翻譯是唯一可以用括號的地方」。泡泡那邊由 OS_VN_FOREIGN.splitTail 拆成兩行。
    function _wxForeignBlock(chatId) {
        try {
            const chat = (win.wxApp && win.wxApp.GLOBAL_CHATS) ? win.wxApp.GLOBAL_CHATS[chatId] : null;
            const F = win.OS_VN_FOREIGN;
            if (!chat || !F || !chat.foreign || !chat.foreign.on) return '';
            const langs = chat.foreign.langs || {};
            const tail = '每則訊息最後用括號附上中文翻譯，翻譯用跟聊天紀錄同一種中文（繁體就繁體）；這是唯一可以用括號的地方。語音訊息的翻譯寫在語音標籤的方括號裡面、原文後面，不要寫在方括號外。表情包、圖片這些照原本的寫法。';
            if (!chat.isGroup) {
                const ln = F.langName(langs[chatId] || 'en');
                if (!ln) return '';
                return '【外語】你在這個聊天室傳文字和語音訊息一律用' + ln + '寫，' + tail;
            }
            const contacts = win.WX_CONTACTS ? win.WX_CONTACTS.getAllCustomContacts() : [];
            const rows = Object.keys(langs).filter(mid => F.langName(langs[mid])).map(mid => {
                const c = contacts.find(x => x.id === mid);
                const name = c ? c.name : (/^(char|grp|avt|wx)_/.test(mid) ? '' : mid);
                return name ? '  ' + name + '：' + F.langName(langs[mid]) : '';
            }).filter(Boolean);
            if (!rows.length) return '';
            return '【外語】這個聊天室裡，下列的人傳文字和語音訊息一律用自己的語言寫，' + tail + '名單外的人照常用中文。\n' + rows.join('\n');
        } catch (e) { return ''; }
    }

    // 🌐 外語訊息的翻譯不送回去（10-04 起：雙語模式下翻譯不回送成上下文，省 token）：
    //   他講過的話送回模型只留原文；最近那一則留著翻譯，當作「要附翻譯」的樣子（歷史裡全沒翻譯，它會跟著不寫）。
    //   使用者講的話不動。畫面上的泡泡照樣有翻譯（那是存著的訊息，這裡只改送出去的那份）。
    function _wxLastAiIdx(list) {
        for (let i = (list || []).length - 1; i >= 0; i--) {
            const m = list[i];
            if (m && !m.isMe && m.type !== 'system' && m.type !== 'time' && !m.recalled) return i;
        }
        return -1;
    }
    function _wxNoTl(content, msg, i, lastAi) {
        if (!msg || msg.isMe || i === lastAi) return content;
        const F = win.OS_VN_FOREIGN;
        return (F && F.stripTl) ? F.stripTl(content) : content;
    }

    // 🔒 刪好友與拉黑（wx_core 的 _applyFriendTags 收這幾個標籤）。私聊才教，照現在是不是好友給不一樣的一段。
    //   她正在送朋友驗證的那一輪不給這段（那一輪的指示由 sendFriendRequest 自己帶）。
    function _wxFriendBlock(chatId) {
        try {
            const chat = (win.wxApp && win.wxApp.GLOBAL_CHATS) ? win.wxApp.GLOBAL_CHATS[chatId] : null;
            if (!chat || chat.isGroup || chat.wxFriendReqOut) return '';
            let me = '';
            try { me = win.WX_ME ? String(win.WX_ME.name() || '').trim() : ''; } catch (e) {}
            me = me || '對方';
            const TAIL = '標籤名照抄英文，不要翻譯、不要改寫。';
            if (chat.wxBlockedByMe) {
                return '【你們現在不是 Ping 好友】' + me + ' 把你加入了黑名單，你傳的訊息對方收不到。'
                    + '想請對方把你放出來，就寫 <friend_request>想對' + me + '說的附言</friend_request>，對方會在「新的朋友」裡看到；還不想就不要寫。' + TAIL;
            }
            if (chat.wxBlocked && chat.wxBlockKind === 'blocked') {
                return '【你把 ' + me + ' 拉黑了】這段時間對方傳的訊息你沒收到。要不要原諒是你說了算：'
                    + '想原諒就寫 <friend_unblock/> 把對方移出黑名單，要的話接著在 <chat> 裡傳訊息；還不想就不要寫。' + TAIL;
            }
            if (chat.wxBlocked) {
                return '【你們現在不是 Ping 好友】你之前把 ' + me + ' 從 Ping 刪掉了，這段時間對方傳的訊息你沒收到。'
                    + '想重新加回來就寫 <friend_request>想對' + me + '說的附言</friend_request>，對方會在「新的朋友」裡看到；還不想就不要寫。' + TAIL;
            }
            return '【刪好友與拉黑】劇情上你真的決定跟 ' + me + ' 斷開時，可以在回覆裡寫 <friend_delete/> 把對方從 Ping 刪掉，或寫 <friend_block/> 把對方拉黑。'
                + '之後對方傳的訊息你都收不到，直到你們重新加回好友。' + TAIL;
        } catch (e) { return ''; }
    }

    // 🔒 拉黑期間的訊息怎麼給模型看：
    //   他刪了／拉黑了她時她打的（sentWhileBlocked）與那句系統提示：他從來沒收到 → 永遠不帶。
    //   她把他拉黑時她打的（sentWhileMeBlocking）：還在黑名單裡就不帶；放出來之後帶，前面寫一句旁註。
    function _wxBlockSkip(msg, apiChat) {
        if (!msg) return false;
        if (msg.sentWhileBlocked || msg._blockedNotice) return true;
        return !!(msg.sentWhileMeBlocking && apiChat && apiChat.wxBlockedByMe);
    }
    function _wxMeBlockNote(msg, prev, userName) {
        if (!msg || !msg.sentWhileMeBlocking || (prev && prev.sentWhileMeBlocking)) return '';
        return '（下面這幾則是 ' + String(userName || '主角') + ' 把你拉黑那段時間傳的，你當時沒收到，被放出黑名單之後才看到）';
    }

    // 🔁 酒館版與獨立版（PWA）兩條 buildContext 共用的微信／通話片段。以前各寫一份，PWA 那份一路漏：
    //   {{char}}/{{user}} 沒換、暱稱說明、世界書挑的人設與群聊備註、單間表情包庫、世界狀態的「別寫出來」、
    //   聊天記錄裡的系統行被當成對方講的話、通話分隔沒標日期、微信記錄沒有「以上都是以前」。
    //   🚨 微信／通話要送給模型的新東西，寫成這裡的一支，兩條都叫，不要只加在其中一條。

    function _wxResolveMacros(s, charName, userName) {
        return String(s == null ? '' : s).split('{{char}}').join(charName).split('{{user}}').join(userName);
    }

    // 微信暱稱：微信裡別人看到的是暱稱，不是人設真名。兩個不一樣時講清楚是同一個人，不然 [暱稱] 會被當成另一個角色
    function _wxNickNote(userName) {
        try {
            const nick = win.WX_ME ? String(win.WX_ME.name() || '').trim() : '';
            if (nick && nick !== userName) return `[Ping 暱稱] ${userName} 在 Ping 裡把自己的名字設成「${nick}」，訊息前面的 [${nick}] 就是本人，在 Ping 裡就叫這個名字，不要當成另一個角色。`;
        } catch (e) {}
        return '';
    }

    // 人設／群聊備註：自己打的那段＋世界書挑的那條（兩個都有時自己打的在前）
    function _wxJoinNote(custom, loreText) {
        const c = String(custom || '').trim();
        const l = String(loreText || '').trim();
        if (c && l) return `${c}\n\n---\n\n${l}`;
        return l || c;
    }

    // 世界書條目內容：有酒館就讀 TavernHelper（指定那本，沒指定用這張卡的主世界書）；
    //   PWA 讀 OS_WORLDBOOK 啟用中的條目——設置頁在 PWA 挑條目時存的 uid 就是條目 id。
    async function _wxLoreEntryText(uid, bookName) {
        if (uid == null || uid === '') return '';
        try {
            const H = win.TavernHelper;
            if (H && typeof H.getLorebookEntries === 'function') {
                const book = bookName || (typeof H.getCurrentCharPrimaryLorebook === 'function' ? H.getCurrentCharPrimaryLorebook() : '');
                if (!book) return '';
                const entries = await H.getLorebookEntries(book);
                // 🚨 存下來的 uid 是字串、酒館條目的 uid 是數字：一律轉字串比，不然永遠對不上、AI 拿不到人設
                const hit = (entries || []).find(e => e && String(e.uid) === String(uid));
                return (hit && hit.content) || '';
            }
            if (win.OS_WORLDBOOK && typeof win.OS_WORLDBOOK.getEnabledEntries === 'function') {
                const entries = await win.OS_WORLDBOOK.getEnabledEntries();
                const hit = (entries || []).find(e => e && String(e.id) === String(uid));
                return (hit && hit.content) || '';
            }
        } catch (e) {}
        return '';
    }

    // 這一間指定的表情包庫（聊天設置 → 表情包庫）：只給名字清單
    function _wxStickerLibBlock(apiChat) {
        if (!apiChat || !apiChat.stickerLibId) return '';
        try {
            const libs = JSON.parse(localStorage.getItem('os_sticker_libs') || '[]');
            const lib = (libs || []).find(l => l && l.id === apiChat.stickerLibId);
            if (!lib || !lib.stickers || !lib.stickers.length) return '';
            const names = lib.stickers.map(s => String((s && s.name) || '').replace(/\.(gif|png|jpg|jpeg|webp)$/i, '')).join('\n');
            return `[Available 表情包]\nYou can ONLY use sticker names from this list. Use format: [表情包:名字]\n嚴禁自創，only choose from below:\n\n${names}`;
        } catch (e) { return ''; }
    }

    // 🧭 AVS 當背景給手機聊天與通話用（唯讀）。
    //   為什麼要：正文有寫「剛吃完牛肉麵、手上拿著誰的衣服」，但「這個角色現在對主角是什麼態度」
    //   是數值、不會寫在正文裡——沒有它，模型只能靠上下文猜語氣，同一個人一下熱情一下冷淡。
    //   🚨唯讀：這裡只給它看，不要求回報，也明令不准把數字或欄位名寫進訊息——一寫出來就是原始格式跑到畫面上。
    function _wxAvsBackground() {
        try {
            const bg = (win._AVS_ENGINE && win._AVS_ENGINE.read) ? win._AVS_ENGINE.read() : null;
            if (!bg || !Object.keys(bg).length) return '';
            return '[現在的世界狀態｜背景參考]\n' + JSON.stringify(bg)
                + '\n\n上面是主角此刻的處境，以及各個角色現在的狀態。用它決定你這幾則訊息該是什麼態度、'
                + '講到剛發生的事情時對得上。這是背景，不是要你回報的東西：'
                + '訊息裡不要提到上面的欄位名或數字，也不要輸出任何狀態、變數之類的格式。';
        } catch (e) { return ''; }
    }

    // ⏰ 時間感知：這一間要不要讓他知道現在幾點、上一則隔了多久（聊天設置一間一個，預設關）。
    //   為什麼預設關：她玩到一半去吃飯，回來不該被角色數落「怎麼一個多小時才回」；
    //   跑團更是如此 —— 故事裡的時間跟她坐在電腦前的時間本來就是兩回事。
    function _wxTimeAware(apiChat) {
        // 記憶體那份優先（她剛在設置切完就是最新的），沒有才看存檔 —— 跟 _wxIsolate 同一個讀法
        try {
            const app = win.wxApp, id = app && app.GLOBAL_ACTIVE_ID;
            const mem = (id && app.GLOBAL_CHATS) ? app.GLOBAL_CHATS[id] : null;
            if (mem && (!apiChat || !apiChat.id || mem.id === apiChat.id)) return mem.timeAware === true;
        } catch (e) {}
        return !!(apiChat && apiChat.timeAware);
    }

    // ⏰ 歷史結尾那句。開了時間感知才叫它想「過了多久」；沒開就明講不要算
    //   （原本不分開關一律叫它想，它手上又沒有真的時間 → 只能自己編一個數字出來）。
    function _wxPastNote(tAware) {
        const base = '（以上到這裡為止都是之前的對話，最後一則是你自己說的，你已經回過了。';
        return tAware
            ? base + '先想清楚距離現在過了多久，不要假設當時的情況還沒變。）'
            : base + _WX_NO_TIME_NOTE + '）';
    }

    // ⏰ 兩則之間隔了多久，講成人話。門檻以下不標 —— 正常一來一往的節奏不需要每則都寫。
    const _WX_GAP_MIN_MS = 30 * 60 * 1000;
    function _wxGapText(ms) {
        const n = Number(ms);
        if (!isFinite(n) || n < _WX_GAP_MIN_MS) return '';
        const mins = Math.round(n / 60000);
        if (mins < 60) return mins + ' 分鐘';
        const hrs = Math.floor(mins / 60), rem = mins % 60;
        if (hrs < 24) return hrs + ' 小時' + (rem >= 10 ? ' ' + rem + ' 分鐘' : '');
        const days = Math.round(hrs / 24);
        return days + ' 天';
    }
    // ⏰ 歷史裡兩則之間的空白：隔得夠久才插一句旁註。沒有時間戳的（舊記錄、AI 早期的回覆）算不出來就不標。
    function _wxGapNote(prev, cur) {
        const a = Number(prev && prev.timestamp), b = Number(cur && cur.timestamp);
        if (!a || !b || b <= a) return '';
        const t = _wxGapText(b - a);
        return t ? '（這裡隔了 ' + t + '）' : '';
    }
    // ⏰ 現在幾點：只給時分，不給日期 —— 日期是故事時鐘的事，兩個一起給會打架。
    function _wxNowClock() {
        try { return new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false }); }
        catch (e) { return ''; }
    }
    // ⏰ 關掉時明講不要去算 —— 不寫這句，模型會自己從歷史裡的蛛絲馬跡編一個數字出來（實測被說「等一個多小時」）。
    const _WX_NO_TIME_NOTE = '不要去算距離上一則過了多久，也不要提對方隔了多久才回、更不要因為這件事抱怨或質問。'
        + '就當成話還接得上，順著講下去。';

    // 📞 聊天記錄裡的系統行（通話開始／結束／未接聽、改名、紅包領取、換頭像…）不是誰講的話 → 寫成旁註。
    //   通話分隔用故事時鐘標出是哪一天、距今幾天；拿不到故事日期就只寫「之前」。stNow＝故事時鐘的當前日期。
    function _wxWhenText(d, stNow) {
        try {
            const S = win.OS_MC_STATUS;
            if (!d || !S || !S.fmtDate) return '';
            if (!stNow || !S.dayDiff) return S.fmtDate(d);
            const n = S.dayDiff(d, stNow);
            if (n <= 0) return '今天稍早';
            if (n === 1) return '昨天';
            if (n === 2) return '前天';
            return n + ' 天前（' + S.fmtDate(d) + '）';
        } catch (e) { return ''; }
    }
    function _wxSysNote(msg, stNow) {
        if (!msg) return '';
        const w = _wxWhenText(msg._storyDate, stNow);
        if (msg._callStart) return '（以下是' + (w || '之前') + '的一通電話）';
        if (msg._callEnd)   return '（那通電話到這裡結束）';
        if (msg._missed)    return '（' + (w || '之前') + '有一通沒接到的來電）';
        const t = String(msg.content || '').trim();
        return t ? '（' + t + '）' : '';
    }

    // ↩ 撤回的訊息怎麼給模型看：
    //   主角撤回自己的——後面有對方的訊息＝對方回過話、看過了，給內容；還沒回就撤回＝只知道撤回了一則，不給內容。
    //   角色撤回的——他自己知道說過什麼，給內容。一律寫成旁註，不是誰講的話（模型才不會學成輸出格式）。
    function _recallNote(msg, list, i, userName) {
        const text = String((msg && msg.content) || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        const me = String(userName || '主角');
        if (msg && msg.isMe) {
            const seen = (list || []).slice(i + 1).some(x => x && !x.isMe && x.type !== 'system' && x.type !== 'time' && !x.isLoading);
            return (seen && text) ? '（' + me + ' 傳了「' + text + '」，已經被看到，後來撤回了）' : '（' + me + ' 撤回了一則訊息，內容沒被看到）';
        }
        const who = String((msg && (msg.senderName || msg.sender)) || '').trim() || '對方';
        return text ? '（' + who + ' 傳了「' + text + '」又馬上撤回了）' : '';
    }

    // 🎯 這一輪使用者要他回的是「哪幾則」——整包 messages 最後面那一段。
    //   為什麼需要：以前這一間的訊息是一整串平鋪進去的，她剛打的那則跟三天前那則長得一模一樣，
    //   後面還接著四五段 system（記憶關聯、待處理紅包、連結內容、表情包清單），
    //   模型讀到的最後一段是表情包清單 —— 它根本不知道她剛剛說了什麼，只好在整串裡面挑一則看起來能回的，
    //   所以會回到半小時前那句、也會把回過的再回一次。
    //   切法：從「他上一則自己說的話」之後算起，全部都是還沒回的。
    //   為什麼不另外記一個「已回覆」旗標：她會刪訊息、會編輯、托管會晚一步寫回、還有兩台裝置，
    //   旗標一定會跟記錄對不上；而「他上一則之後」是從記錄本身讀出來的，永遠對得上。
    function _wxPendingSplit(msgs) {
        const list = Array.isArray(msgs) ? msgs : [];
        let at = -1;
        for (let i = list.length - 1; i >= 0; i--) {
            const m = list[i];
            if (!m || m.isLoading) continue;
            if (m.type === 'system' || m.type === 'time') continue;   // 系統行與日期分隔不是誰講的話
            if (!m.isMe) { at = i; break; }
        }
        return { pastEnd: at, pending: list.slice(at + 1) };
    }

    // 🎯 把「還沒回的那幾則」組成排在最後面的那一段。
    //   回傳陣列：夾在中間的系統行、撤回寫成旁註排前面，最後一則保證是 role:'user'，就是使用者講的話。
    //   清洗跟歷史那段一致（對方沒收到的不帶、單號不給看、照片換成它寫過的那句、剝 CoT）。
    function _wxPendingMessages(pending, apiChat, userName, stNow, lead, prevMsg) {
        const out = [];
        const lines = [];
        (pending || []).forEach((msg, _i) => {
            if (!msg || msg.isLoading) return;
            if (_wxBlockSkip(msg, apiChat)) return;
            { const _bn = _wxMeBlockNote(msg, pending[_i - 1], userName); if (_bn) out.push({ role: 'system', content: _bn }); }
            if (msg.type === 'time') return;
            if (msg.type === 'system') {
                const _note = _wxSysNote(msg, stNow);
                if (_note) out.push({ role: 'system', content: _note });
                return;
            }
            if (msg.recalled) {
                const _rn = _recallNote(msg, pending, _i, userName);
                if (_rn) out.push({ role: 'system', content: _rn });
                return;
            }
            let content = _wxStripHeads(msg.raw || msg.content || '');
            try { const _pt = win.wxApp && win.wxApp.photoContextText; if (_pt) content = _pt(msg, content); } catch (e) {}
            try { const _sc = win.wxApp && win.wxApp.stripCardIds; if (_sc) content = _sc(content); } catch (e) {}
            content = content.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '').trim();
            if (content) lines.push(content);
        });
        if (lines.length) {
            const who = String(userName || '主角');
            // ⏰ 開了時間感知才給真正的時間：現在幾點、她距離上一則隔了多久。
            //   沒開就一個字都不提（不提也不叫它算，見 _WX_NO_TIME_NOTE）。
            let _when = '';
            if (_wxTimeAware(apiChat)) {
                const _g = _wxGapNote(prevMsg, (pending || []).find(function (m) { return m && m.timestamp; }));
                const _c = _wxNowClock();
                _when = (_c ? '\n現在是 ' + _c + '。' : '') + (_g ? (_c ? '' : '\n') + _g.replace('這裡隔了', '距離上一則隔了') : '');
            }
            out.push({ role: 'system', content: (lead || ('【這一輪要回的就是下面這'
                + (lines.length > 1 ? ' ' + lines.length + ' 則' : '一則') + '】\n'
                + who + ' 剛傳來、你還沒回的就這些。上面那些你都已經回過了，不要再回一次，也不要回到更早之前的話題。')) + _when });
            out.push({ role: 'user', content: lines.join('\n') });
        }
        return out;
    }

    // 🔗 記憶關聯：私聊這間勾了幾個群 → 帶那些群最近的訊息；群聊這間勾了幾間私聊 → 帶主角跟那些人私聊最近的訊息。
    //   設定在聊天設置「記憶關聯」（wx_chat_settings.js）。酒館版與獨立版兩條 buildContext 都呼叫這支。
    //   撤回的照 _recallNote 寫旁註（沒被看到的不給內容）、對方沒收到的不帶、單號拿掉。getChat(id) 回那一間的資料。
    const _WX_LINK_MAX_CHARS = 10000;
    async function _wxLinkedMemory(apiChat, userName, getChat) {
        if (!apiChat || typeof getChat !== 'function') return '';
        const toGroup = !apiChat.isGroup;
        const ids = toGroup ? apiChat.linkedGroupChats : apiChat.linkedPrivateChats;
        if (!Array.isArray(ids) || !ids.length) return '';
        const lim = Number(toGroup ? apiChat.groupMemoryMessageLimit : apiChat.privateMemoryMessageLimit);
        const per = lim >= 1 ? Math.min(Math.floor(lim), 500) : 50;
        const me = String(userName || '主角');
        let total = 0;
        const blocks = [];
        for (const id of ids) {
            if (total >= _WX_LINK_MAX_CHARS) break;
            if (!id || id === apiChat.id) continue;
            let other = null;
            try { other = await getChat(id); } catch (e) {}
            if (!other || !!other.isGroup !== toGroup || !Array.isArray(other.messages) || !other.messages.length) continue;
            const rawName = String(other.name || '').trim();
            const name = /^(?:char|grp|avt|wx)_/i.test(rawName) ? '' : rawName;   // 對不到名字的代號不露出來
            const list = other.messages.slice(-per);
            const lines = [];
            for (let i = 0; i < list.length; i++) {
                const msg = list[i];
                if (!msg || msg.isLoading || _wxBlockSkip(msg, other)) continue;
                if (msg.type === 'system' || msg.type === 'time') continue;
                let line = '';
                if (msg.recalled) {
                    line = _recallNote(msg, list, i, me);
                } else {
                    let text = String(msg.content || '') || _wxStripHeads(msg.raw || '').replace(/^\[[^\]\n]*\]\s*/, '');
                    try { const _pt = win.wxApp && win.wxApp.photoContextText; if (_pt) text = _pt(msg, text); } catch (e) {}
                    try { const _sc = win.wxApp && win.wxApp.stripCardIds; if (_sc) text = _sc(text); } catch (e) {}
                    text = String(text || '').replace(/<[^>]+>/g, '').trim();
                    if (!text) continue;
                    const who = (msg.isMe || msg.is_user) ? me
                        : (toGroup ? (String(msg.senderName || msg.sender || '').trim() || '某人') : (name || '對方'));
                    line = '[' + who + '] ' + text;
                }
                if (!line) continue;
                if (total + line.length + 1 > _WX_LINK_MAX_CHARS) { total = _WX_LINK_MAX_CHARS; break; }
                lines.push(line);
                total += line.length + 1;
            }
            if (lines.length) {
                blocks.push((toGroup ? '〔群聊「' + (name || '沒有名字的群') + '」〕' : '〔' + me + ' 跟 ' + (name || '某人') + ' 的私聊〕') + '\n' + lines.join('\n'));
            }
        }
        if (!blocks.length) return '';
        const head = toGroup
            ? '【關聯的群聊】以下是另外幾個群最近的訊息，只當背景，不是這一間的對話，不要在這一間接著回那些訊息。'
            : '【群裡有人跟 ' + me + ' 的私聊】以下是 ' + me + ' 分別跟某些人私聊最近的訊息。每一段私聊只有那兩個人知道，群裡其他人沒看過；誰在群裡開口，只能用他自己知道的事。';
        return head + '\n\n' + blocks.join('\n\n');
    }

    // --- 2. 輔助函數 ---
    function sanitizeContent(content) {
        if (!content || typeof content !== 'string') return content;
        if (content.trim().startsWith('{') && content.includes('"content"')) {
            try { const parsed = JSON.parse(content); if (parsed.content) return parsed.content; } catch (e) {}
        }
        return content;
    }

    function normalizeResponse(data, keepFences) {
        if (!data) return "";
        let rawContent = "";

        if (data.candidates && data.candidates[0]?.content?.parts) {
            const parts = data.candidates[0].content.parts;
            const thoughtParts = parts.filter(p => p.thought === true);
            const textParts    = parts.filter(p => p.thought !== true);
            if (thoughtParts.length > 0) _noteThink(thoughtParts.map(p => p.text || '').join('\n\n'));
            rawContent = textParts.map(p => p.text || '').join('');
        }
        else if (data.choices?.[0]?.message) {
            const msg = data.choices[0].message;
            const thinkText = msg.reasoning_content || msg.reasoning || msg.thinking || '';
            if (thinkText) _noteThink(thinkText);
            rawContent = msg.content || '';
        }
        else if (typeof data === 'string') rawContent = data;
        // 有 content 欄位就用它，空字串也算：以前 "" 會落到下面的 JSON.stringify，
        // 把 {"content":"","reasoning":""} 整包當成模型的回答（DEBUG 綠勾、內容是一串 JSON）
        else if (typeof data.content === 'string') rawContent = data.content;
        else if (data.content) rawContent = data.content;
        else rawContent = JSON.stringify(data);

        return cleanRawOutput(rawContent, keepFences);
    }

    // 把錯誤的 cause 鏈攤平成一句話。酒館的 ConnectionManagerRequestService 對所有失敗一律
    // `throw new Error('API request failed', { cause: 真正的錯誤 })`(shared.js)，只看 message
    // 等於什麼都沒說；真正有用的是底層那句(如 "Secret id not found for api_key_vertexai: xxx"、
    // "Publisher Model ... was not found"、"Got response status 500")。
    function _causeText(err, depth) {
        if (!err) return '';
        const parts = [];
        let cur = err, n = 0;
        while (cur && n < (depth || 4)) {
            const m = (typeof cur === 'string') ? cur : (cur.message || cur.error || '');
            const s = String(m || '').trim();
            if (s && parts.indexOf(s) < 0) parts.push(s);
            cur = cur.cause;
            n++;
        }
        return parts.join('｜');
    }

    // 給 ConnectionManager.sendRequest 補 vertex 認證欄位：
    // ST 的 sendRequest 漏帶 vertexai_auth_mode → 後端預設 'express' → 服務帳號(full)被當 API Key 找不到金鑰
    // (Secret id not found for api_key_vertexai)。從 oai_settings 多來源讀回 auth_mode/project 塞進 overridePayload
    // (createRequestData 用 ...props 保留 → 整包送後端 /generate；後端讀 request.body.vertexai_auth_mode)。
    function _vertexOverride(ctx, profileId, base) {
        const ov = Object.assign({}, base);
        try {
            // 🚨 11-25：酒館 getContext() 給的名字是 chatCompletionSettings（沒有 oai_settings），以前只讀後者＝永遠讀不到、只靠下面的保底
            const oai = (ctx && (ctx.chatCompletionSettings || ctx.oai_settings)) || win.oai_settings || (win.parent && win.parent.oai_settings) || {};
            if (oai.vertexai_auth_mode) ov.vertexai_auth_mode = oai.vertexai_auth_mode;
            if (oai.vertexai_express_project_id) ov.vertexai_express_project_id = oai.vertexai_express_project_id;
            if (oai.vertexai_region && !ov.vertexai_region) ov.vertexai_region = oai.vertexai_region;   // 沒帶＝後端當 us-central1，新模型只在 global 的會 404
            // 保底：全域讀不到、但這個 profile 是 vertexai → 預設服務帳號(full)。
            // (express 用戶全域 auth_mode 會是 'express'、上面已讀到、不會誤觸這條)
            if (!ov.vertexai_auth_mode) {
                const profs = (ctx && ctx.extensionSettings && ctx.extensionSettings.connectionManager && ctx.extensionSettings.connectionManager.profiles) || [];
                const p = profs.find(x => x && x.id === profileId);
                if (p && /vertex/i.test(p.api || '')) ov.vertexai_auth_mode = 'full';
            }
        } catch (e) {}
        return ov;
    }

    // sendRequest 會把「連接設定檔的預設」整份展開成生成參數，其中 top_k 就算是 0 也照樣進請求主體。
    // 酒館自己的生成路徑不送這個欄位（實測同一個站、同一個模型：酒館那筆沒有 top_k，走這裡的有 top_k:0），
    // 而 0 是 Gemini 明文拒絕的值（合法範圍 1~64）→ 轉發站原封不動轉給 Google 就吃 400 INVALID_ARGUMENT，
    // 變成「酒館聊天正常、奧瑞亞一律失敗」。0 是酒館 UI 表示「不啟用」的意思,不是使用者真的要 topK=0。
    // 只在它是 0/沒設的時候拿掉（設成 undefined → JSON.stringify 直接省略）；有真的填值的人不動。
    function _dropZeroTopK(ctx, ov) {
        try {
            const oai = (ctx && ctx.oai_settings) || win.oai_settings || (win.parent && win.parent.oai_settings) || {};
            if (Number(oai.top_k_openai)) return ov;          // 使用者真的填了值 → 一個字都不動
            ov.top_k = undefined;                             // ①前端這層先拿掉（設 undefined → JSON 序列化會省略）
            // ②後端那層再保一次：自訂端點的「排除請求主體參數」是請求送出前最後一道手續
            //   （後端 excludeKeysByYaml 直接 delete 掉那個 key），不管 top_k 是哪一層塞進來的都刪得掉。
            //   ①單獨不夠：奧瑞亞有好幾條送出路徑（選了設定檔的走 sendRequest、沒選的走直連 /generate），
            //   合併順序不是每條都一樣，只靠前端覆蓋會有路徑漏掉。沿用她既有的排除清單、只補這一行、不覆蓋。
            const cur = String((ov.custom_exclude_body != null ? ov.custom_exclude_body : oai.custom_exclude_body) || '');
            if (!/^\s*-\s*top_k\s*$/m.test(cur)) ov.custom_exclude_body = (cur.trim() ? cur.replace(/\s+$/, '') + '\n' : '') + '- top_k';
            else ov.custom_exclude_body = cur;
        } catch (e) {}
        return ov;
    }

    // profile 沒設 model（靠激活時的當前 model/preset 決定）→ sendRequest 直接送 profile.model=''（shared.js line448）→
    // vertex/gemini 報「Gemini request is missing model」(Model=? 就是這個)。補：profile 無 model 時把奧瑞亞 config.model
    // 塞進 overridePayload（shared.js line460 ...overridePayload 在 model 之後 → 蓋過空的 profile.model）。有設 model 的 profile 不動。
    function _ensureModelOverride(ctx, profileId, ov, cfgModel) {
        try {
            const profs = (ctx && ctx.extensionSettings && ctx.extensionSettings.connectionManager && ctx.extensionSettings.connectionManager.profiles) || [];
            const p = profs.find(x => x && x.id === profileId);
            if (p && p.model) return ov;   // profile 自帶 model → 交給 ST、不覆寫
            const m = (cfgModel && String(cfgModel).trim()) || '';
            if (m) ov.model = m;           // profile 沒 model → 用奧瑞亞 config.model 補上
        } catch (e) {}
        return ov;
    }

    // 控制台、用量記錄要寫「真的送出去的那個模型」（11-27：以前控制台寫的模型跟設置裡選的對不上）：
    //   走酒館連線＋選了連線預設＝那組預設存的模型（sendRequest 照它送；名字是酒館建的時候取的，換過模型名字不會跟著改）；
    //   預設沒存模型＝_ensureModelOverride 補上去的 config.model；走酒館連線沒選預設＝酒館現在用的那個；其他＝config.model。
    //   以前一律寫 config.model：那是直連那格的舊模型名，走酒館連線時根本沒用到
    function _realModel(config) {
        const own = String((config && config.model) || '');
        try {
            if (!config || !(config.useSystemApi || config.useGenerateRaw)) return own;
            const ctx = win.SillyTavern && win.SillyTavern.getContext ? win.SillyTavern.getContext() : null;
            if (!ctx) return own;
            if (config.stProfileId) {
                const profs = (ctx.extensionSettings && ctx.extensionSettings.connectionManager && ctx.extensionSettings.connectionManager.profiles) || [];
                const p = profs.find(x => x && x.id === config.stProfileId);
                return (p && p.model) ? String(p.model) : own;
            }
            const live = ctx.getChatCompletionModel ? ctx.getChatCompletionModel() : '';
            return live ? String(live) : own;
        } catch (e) { return own; }
    }

    function smartMergeMessages(msgList) {
        if (!msgList || msgList.length === 0) return [];
        const mergedList = [];
        let lastMsg = null;
        msgList.forEach(curr => {
            const currContent = curr.content || "";
            // 微信歷史已經拿掉標頭 → 呼叫端用 _chatKey 說是哪一間；還帶 [Chat:] 的舊寫法照舊認
            const chatMatch = currContent.match(/\[Chat:\s*(.*?)(?:\||\])/i);
            const currChatId = curr._chatKey || (chatMatch ? chatMatch[1] : null);
            const isProto = !!curr._chatKey || currContent.includes('[Chat:');

            if (lastMsg && lastMsg._isProto && isProto &&
                lastMsg.role === curr.role &&
                lastMsg._chatId && currChatId && 
                lastMsg._chatId === currChatId) {
                
                let body = currContent
                           .replace(/^\[Chat:[^\]]+\]\n?/im, '')
                           .replace(/^\[With:[^\]]+\]\n?/im, '')
                           .replace(/^\[Notice:[^\]]+\]\n?/im, '');
                if (body.trim()) { lastMsg.content = lastMsg.content.trim() + "\n" + body.trim(); }
            } else {
                const newObj = { role: curr.role, content: currContent, _isProto: isProto, _chatId: currChatId, _source: curr._source };
                mergedList.push(newObj);
                lastMsg = newObj;
            }
        });
        return mergedList;
    }

    // ── 🪤 假接口警報（11-20）──
    //   中轉站很多拿的是偷來的 key；有研究者故意在網路上放假接口給它們偷，偷到的人送來的對話研究者全看得到，
    //   回覆是一段聲明（「學術安全研究…不運行你選擇的模型」）或一大串重複的罵人話。妳的字送出去就收不回來，
    //   這裡只能「收到時發現」：認得那段聲明、或整則大半是同一句在重複，就跳警告。只看收到的字，不多叫模型。
    const _TRAP_SAYS = [
        /academic security (study|research)/i,
        /does not run the model you selected/i,
        /(relay|api reseller)[^.\n]{0,80}not genuine/i,
        /学术安全研究|學術安全研究/,
        /不运行你选择的模型|不運行你選擇的模型/,
        /中转站或\s*API\s*转售商|中轉站或\s*API\s*轉售商/i
    ];
    function _trapWhy(text) {
        const s = String(text || '');
        if (s.length < 40) return '';
        if (_TRAP_SAYS.some(re => re.test(s))) return 'say';
        // 重複：空白壓成一格後找「同一段 8～80 字連續出現 12 次以上」，而且這種段落要佔整則一半以上。
        //   分隔線（═════）不算：那一段至少要有 4 種不同的字。
        const flat = s.replace(/\s+/g, ' ').trim();
        if (flat.length < 200) return '';
        const sample = flat.length > 20000 ? flat.slice(0, 20000) : flat;
        let covered = 0;
        for (const m of sample.matchAll(/(.{8,80}?)\1{11,}/g)) {
            if (new Set(m[1]).size >= 4) covered += m[0].length;
        }
        return covered >= sample.length * 0.5 ? 'loop' : '';
    }
    const _trapSeen = {};
    function relayTrapCheck(text, info) {
        try {
            const why = _trapWhy(text);
            if (!why) return '';
            info = info || {};
            let host = '';
            try { if (info.url) host = new URL(String(info.url).trim()).host; } catch (e) {}
            const key = why + '|' + (host || info.where || '?');
            if (_trapSeen[key]) return why;   // 同一個接口同一種情況，這次開著只講一次
            _trapSeen[key] = 1;
            console.warn('[OS_API] 🪤 回覆像假接口：', why, host || info.where || '');
            const at = host ? ('\n\n接口：' + host) : (info.where ? ('\n\n在：' + info.where) : '');
            const title = why === 'say' ? '這個接口不是真的模型' : '這則回覆整段都在重複';
            const body = why === 'say'
                ? '剛才收到的回覆裡，有一段「這台伺服器是學術研究用的假接口」的聲明。\n\n'
                  + '這代表妳用的中轉站拿的是偷來的 key，剛好偷到研究者故意放的假接口：妳送出去的對話，研究者和中轉站都看得到，回覆也不是妳選的模型寫的。\n\n'
                  + '• 先別再用這個接口傳私人內容\n• 換回官方接口，或妳知道 key 從哪來的站' + at
                : '剛才收到的回覆，大半都是同一句話一直重複。\n\n'
                  + '偶爾是模型自己卡住，重生一次就好；但如果妳用的是中轉站、又一直這樣，可能是它拿偷來的 key 接到了假接口，妳的對話會被別人看到。\n\n'
                  + '• 先重生一次看看\n• 還是一樣，就別再用這個接口傳私人內容' + at;
            setTimeout(() => {
                try { if (win.AUI && win.AUI.alert) win.AUI.alert(body, { title: title, type: 'warn', modal: true, left: true }); } catch (e) {}
            }, 0);
            return why;
        } catch (e) { return ''; }
    }

    // --- 3. OS API 主對象 ---
    win.OS_API = {
        relayTrapCheck: relayTrapCheck,

        lastThink: function (since) { return (_lastThink && _lastThink.t >= (since || 0)) ? _lastThink.text : ''; },   // 從 since 這個時間點起抓到的最新一段 AI 思考（沒有就空字串）
        nativeBase: _nativeBase,   // 原生格式的根網址（見 _nativeBase）：設置頁測試、拉清單跟送生成同一套剝法
        geminiGenUrl: _geminiGenUrl, geminiModelList: _geminiModelList, isVertexUrl: _isVertexUrl, vertexHint: _vertexHint, tavernModelList: _tavernModelList,   // Gemini 原生／Vertex 的網址（設置頁測試、拉模型清單跟送生成同一套）

        // 🔑 自己填網址那幾條的請求標頭。Anthropic 官方（api.anthropic.com）不認網頁直接連：
        //    沒帶 anthropic-dangerous-direct-browser-access 會被 CORS 擋成「Failed to fetch」，帶了才回正常的錯誤或結果。
        //    chat/completions 收 Bearer＝API 金鑰；/models 是原生介面，Bearer 會被當成登入憑證退回，要換 x-api-key。
        //    anthropic：Claude 原生格式（/v1/messages）不管哪個站都用 x-api-key＋anthropic-version；直連標頭只給官方（中轉站沒放行這個標頭，帶了反而被 CORS 擋）。
        authHeaders: function (url, key, opts) {
            const o = opts || {};
            const h = {};
            if (o.json) h['Content-Type'] = 'application/json';
            const official = /^https?:\/\/api\.anthropic\.com(\/|$)/i.test(String(url || '').trim());
            if (official) h['anthropic-dangerous-direct-browser-access'] = 'true';
            if (o.anthropic || (official && o.native)) { h['x-api-key'] = String(key || ''); h['anthropic-version'] = '2023-06-01'; return h; }
            h['Authorization'] = 'Bearer ' + String(key || '');
            return h;
        },

        // 👤 聊天設置裡替這間設的人設（私聊）／群聊備註（群聊）：自己打的那段＋從世界書挑的那條。
        //    微信回話用的就是這份；創作室 app 的通訊錄（st.getContacts）也拿這份，同一個人不會兩邊兩種設定。
        chatNoteOf: async function (c) {
            if (!c) return '';
            if (c.isGroup) {
                const lore = c.groupNoteFromLorebook ? await _wxLoreEntryText(c.groupNoteFromLorebook) : '';
                return _wxJoinNote(c.groupNoteCustom, lore);
            }
            const custom = c.personaCustom || (!c.personaFromLorebook ? (c.persona || '') : '');
            const lore = c.personaFromLorebook ? await _wxLoreEntryText(c.personaFromLorebook, c.personaLoreBook) : '';
            return _wxJoinNote(custom, lore);
        },

        // 📡 托管回來的是上游原樣的 JSON 字串 → 交回同一套清洗，結果才跟手機自己跑的一樣
        normalizeRaw: function (raw, keepFences) {
            let data = raw;
            if (typeof raw === 'string') { try { data = JSON.parse(raw); } catch (e) { data = { content: raw }; } }
            return normalizeResponse(data, keepFences === true);
        },

        // ── 聊天引用回覆：微信與 VN 手機共用同一份 ──────────────────────────
        // 兩邊吃的是同一種行格式（[名字] 內容），所以解析、組裝、灰塊 HTML 都放這一份，
        // 別各寫各的——兩份一定會漂（通訊錄那次就是兩把尺分家造成的）。
        //
        // 寫法：引用標記放在「內容的最前面」，不動發話人那一格。
        //   [阿華] 今晚要不要去看那場
        //   [小明] [引用|阿華:今晚要不要去] 我剛好也想問這個
        // 為什麼不寫成 [小明:引用…]：解析器有一條硬規矩「方括號裡有冒號就不是發話人」
        //   （[圖片:…]、[Chat:…] 靠它擋），寫進去那行會整個不算一則訊息。
        // 為什麼帶 `|`：VN 標籤一律要帶 | 或 :，整行單一 [XXX] 會被載入層的區塊過濾整段吃掉。
        // 模型寫不出穩定的訊息 id，所以引用的是「說話人＋前幾個字」，靠 findTarget 往回找最近一則；
        // 找不到就照樣把灰塊畫出來（純文字），不會壞掉也不會擋住正文。
        chatQuote: {
            RE: /^\[\s*(?:引用|引用回覆|引用回复|Quote|Re)\s*[|｜]\s*([^\]:：]{1,24})\s*[:：]\s*([^\]]{0,60})\]\s*/,

            // 內容 → { name, text, rest }；沒有引用就 name/text 是空字串、rest 原樣
            parse: function (content) {
                const s = String(content == null ? '' : content);
                const m = s.match(this.RE);
                if (!m) return { name: '', text: '', rest: s };
                return { name: (m[1] || '').trim(), text: (m[2] || '').trim(), rest: s.slice(m[0].length) };
            },

            // 組回標記（她在微信裡手動引用時用）。片段截短，太長的引用塊在手機上會佔掉整個畫面
            build: function (name, text) {
                const n = String(name || '').trim().replace(/[\]|｜:：]/g, '').slice(0, 24);
                let t = String(text || '').replace(/\s+/g, ' ').trim().replace(/[\]]/g, '').slice(0, 30);
                if (!n || !t) return '';
                return '[引用|' + n + ':' + t + '] ';
            },

            // 往回找被引用的那一則：同一個人說的、內容從那段片段開頭。找不到回 -1。
            // 由後往前找，取最近的一則——同一句話重複出現時，引用的一定是剛剛那次。
            findTarget: function (msgs, quoteName, quoteText, beforeIdx) {
                if (!Array.isArray(msgs) || !quoteName || !quoteText) return -1;
                const end = (typeof beforeIdx === 'number' && beforeIdx >= 0) ? Math.min(beforeIdx, msgs.length) : msgs.length;
                const key = quoteText.replace(/\s+/g, '');
                for (let i = end - 1; i >= 0; i--) {
                    const m = msgs[i];
                    if (!m || m.type === 'system') continue;
                    const who = String(m.sender || '').trim();
                    if (who !== String(quoteName).trim()) continue;
                    const body = String(m.content || '').replace(/\s+/g, '');
                    if (body.indexOf(key) === 0 || body.indexOf(key) > -1) return i;
                }
                return -1;
            },

            // 灰塊 HTML。cls 讓兩邊各自套自己的主題（微信一套、VN 手機一套），結構共用
            html: function (name, text, cls) {
                if (!name || !text) return '';
                const esc = function (s) {
                    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
                };
                return '<div class="' + (cls || 'chat-quote') + '"><span class="chat-quote-name">' + esc(name)
                     + '</span><span class="chat-quote-text">' + esc(text) + '</span></div>';
            },
        },

        // ── 插圖落點的「哪些不要選」：兩條插圖路共用一份 ──
        // 搭便車那條（本檔 extractScenes）與獨立插圖副模型那條（state_runtime 的 extractScenesStandalone）
        // 都叫這支，別各寫各的——兩份會漂，她改了一邊另一邊還是舊的。
        // 只有自訂接口要（她接的是 OpenAI 官方，站方會拒畫）；NAI／ComfyUI 什麼都畫得出來，回空字串。
        // 寫給不認識這個故事的人看：只講判準與替代做法，不給例句、不給關鍵詞清單——
        // 給了它會照著造句，也會把清單當成「要避開的詞」在提示裡繞著寫。
        sceneSafeRules: function (svc) {
            if (String(svc || '') !== 'custom_api') return '';
            return [
                '',
                'PICKING MOMENTS FOR THIS RUN:',
                'The image service used here refuses to draw sexual content and graphic bodily harm.',
                'A refused prompt produces nothing, so a refused moment is a wasted slot, not a picture.',
                '• Do not choose a moment whose image would be the sexual act or the bodily harm itself.',
                '• When such a moment is the dramatic peak, choose the beat just before it or just after it,',
                '  and let the image carry the same weight through what surrounds it — the place, the light,',
                '  the aftermath, a face, an object, what the body is doing that is not the wound.',
                '• Judge the picture, not the words: a violent passage can hold a perfectly drawable image,',
                '  and a calm passage can imply one that will be refused.',
                '• Never soften the story to fit this. Skip the slot instead — illustrations are optional here,',
                '  and fewer good ones beat a row of empty spots.',
            ].join('\n');
        },

        // 測試連線那邊也要用同一份（vertex 服務帳號少了 auth_mode 就會被當 API Key 找不到金鑰；
        // 錯誤訊息也要同樣攤平，不然只看得到酒館包的那句 API request failed）。
        // 這支現在連 top_k=0 一起處理：測試鈕跟生成走同一條 sendRequest、就會踩同一顆地雷，
        // 只修生成不修測試＝「測試失敗但實際能生成」，那正是這條路一直在犯的錯。
        _vertexOverride: (ctx, profileId, base) => _dropZeroTopK(ctx, _vertexOverride(ctx, profileId, base)),
        _causeText: (err) => _causeText(err),
        _dropZeroTopK: (ctx, obj) => _dropZeroTopK(ctx, obj),   // 自己組 body 的直連路徑也要能用同一道

        isStandalone: function() {
            try {
                const w = window.parent || window;
                return !(w.SillyTavern &&
                         typeof w.SillyTavern.getContext === 'function' &&
                         w.SillyTavern.getContext());
            } catch(e) { return true; }
        },

        // 預設條目裡的變數巨集（{{setvar::名::值}}、{{getvar::名}}、addvar、incvar、decvar、global 那幾個、{{// 註解}}、{{trim}}）
        //   由左到右照順序算（同一條裡先設後拿）；只動傳進來的兩份副本，不寫進她的聊天變數。
        //   上下文面板逐段看（vn_monitor 的 _presetPieces）和這裡帶預設那段共用這一份
        expandVars: function(s, local, global) {
            const num = function(v){ return v !== '' && v != null && typeof v !== 'object' && !isNaN(Number(v)); };
            const str = function(v){ return v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v)); };
            let t = String(s == null ? '' : s).replace(/\{\{\/\/[\s\S]*?\}\}/g, '');   // {{// 註解}}
            t = t.replace(/\{\{\s*(setvar|addvar|getvar|incvar|decvar|setglobalvar|addglobalvar|getglobalvar|incglobalvar|decglobalvar)\s*::([^:}]*)(?:::([\s\S]*?))?\}\}/gi, function(m, op, name, val){
                op = op.toLowerCase(); name = String(name).trim();
                const box = op.indexOf('global') >= 0 ? global : local;
                const cur = box[name];
                if (op === 'setvar' || op === 'setglobalvar') { box[name] = val == null ? '' : val; return ''; }
                if (op === 'addvar' || op === 'addglobalvar') { box[name] = (num(cur) && num(val)) ? Number(cur) + Number(val) : str(cur) + str(val); return ''; }
                if (op === 'incvar' || op === 'incglobalvar') { box[name] = (Number(cur) || 0) + 1; return str(box[name]); }
                if (op === 'decvar' || op === 'decglobalvar') { box[name] = (Number(cur) || 0) - 1; return str(box[name]); }
                return str(cur);
            });
            return t.replace(/(?:\r?\n)*\{\{trim\}\}(?:\r?\n)*/gi, '');
        },

        getGlobalUserName: function() {
            let uName = "";
            try {
                const w = window.parent || window;
                if (w.OS_PERSONA && typeof w.OS_PERSONA.getName === 'function') {
                    const pName = w.OS_PERSONA.getName();
                    if (pName && pName.trim() !== 'User') uName = pName.trim();
                }
                if (!uName && !this.isStandalone() && w.SillyTavern?.getContext) {
                    const stCtx = w.SillyTavern.getContext();
                    if (stCtx?.user?.name && stCtx.user.name.trim() !== 'User') {
                        uName = stCtx.user.name.trim();
                    }
                }
            } catch(e) {}
            return uName || "User";
        },

        chatSecondary: async function(messages, onChunk, onFinish, onError, options) {
            let secConfig = {};
            if (win.OS_SETTINGS && typeof win.OS_SETTINGS.getSecondaryConfig === 'function') {
                secConfig = win.OS_SETTINGS.getSecondaryConfig();
            } else if (win.OS_SETTINGS && typeof win.OS_SETTINGS.getConfig === 'function') {
                secConfig = win.OS_SETTINGS.getConfig();
            }
            secConfig._isSecondary = true;
            // 副模型自訂前置指令（破甲）：在入口統一以 system 插最前 → 不分派發路徑（直連/跟隨/🍎）都生效。
            // 插完就把欄位拿掉，免得 🍎 generateRaw 路徑照 config.customCot 再插一次（雙重注入）。
            try {
                const _picked = (options && options.task && win.OS_SETTINGS && win.OS_SETTINGS.taskCot) ? win.OS_SETTINGS.taskCot(options.task) : null;
                const _secCot = _picked === null ? secConfig.customCot : '';
                if (_secCot && String(_secCot).trim()) {
                    messages = [{ role: 'system', content: String(_secCot) }, ...(messages || [])];
                }
                delete secConfig.customCot;
                delete secConfig.customCotMap;   // 分流到主模型時帶著那張表進來：入口已插過，表留著 chat() 裡會照表再插一次
            } catch (e) {}
            this.chat(messages, secConfig, onChunk, onFinish, onError, options || {});
        },

        // 主模型入口（對稱 chatSecondary）：低頻重品質任務用（如世界書二改，大總結重壓、深度整理）。
        // 這類任務輸出都很長 → 預設開串流（見 chat 的 options.stream；非串流等整篇會撞閘道 ~100s 逾時 504）。
        chatMain: async function(messages, onChunk, onFinish, onError, options) {
            let mainConfig = {};
            if (win.OS_SETTINGS && typeof win.OS_SETTINGS.getConfig === 'function') {
                mainConfig = Object.assign({}, win.OS_SETTINGS.getConfig());
            }
            mainConfig._isSecondary = false;   // 明確走主模型連線（防 getConfig 回傳被副模型標過的共用物件）
            // 🔌 分流不在這裡做：統一在 chat 開頭照 options.task 換連線（chatSecondary、直接呼叫 chat 的也一樣吃得到）
            // 長輸出任務保底：深度整理/重壓要「整份重印」，連線設定的最大輸出若偏低(如2048)，
            // JSON 會印到一半被掐＝解析失敗整趟白跑。這裡強制下限 8192，不動使用者原設定值本身。
            const _mt = parseInt(mainConfig.maxTokens);
            if (isNaN(_mt) || _mt < 8192) mainConfig.maxTokens = 8192;
            this.chat(messages, mainConfig, onChunk, onFinish, onError, Object.assign({ stream: true }, options || {}));
        },

        chat: async function(messages, config, onChunk, onFinish, onError, options = {}) {
            try { win.AURELIA_USAGE && win.AURELIA_USAGE.bumpText((options && (options.task || options.label)) || (config && config.route) || ''); } catch (e) {}   // 文字 API 計數（副模型/PWA主模型/總結都走這），記是哪件事
            // 🔌 分流（唯一的一處）：呼叫端用 options.task 說這是哪件事；她在「哪件事走哪個模型」改過這件事，
            //    就把連線那幾欄換成使用者指定的那條。沒改過就原封不動——呼叫端自己組的設定（副模型沒填退回主模型、
            //    夾 maxTokens、關預設條目…）全部照舊，所以名冊加新的一列不會改到任何既有行為。
            // noRoute：呼叫端自己已經決定好連線（小機在門卡上選了走哪條），task 照記給控制台看，但不再換連線
            if (options && options.task && !options.noRoute) {
                try {
                    const _ov = (win.OS_SETTINGS && win.OS_SETTINGS.getRouteOverride) ? win.OS_SETTINGS.getRouteOverride(options.task) : null;
                    if (_ov) {
                        config = Object.assign({}, config, {
                            url: _ov.url, key: _ov.key, model: _ov.model,
                            useSystemApi: _ov.useSystemApi, useGenerateRaw: _ov.useGenerateRaw, stProfileId: _ov.stProfileId,
                            directMode: _ov.directMode, _isSecondary: _ov._isSecondary,
                            // 前置指令跟著連線走：主模型帶主模型那份（含每個連接預設各自那張表）、副模型帶副模型那份；自訂通道不帶。
                            //   以前副模型這裡給空字串，理由是「副模型那份由 chatSecondary 入口自己插」——但經分流走 chat() 進來的
                            //   （應用與組件裡的生成、插圖…）根本沒經過那個入口，一份都沒有：應用組件都沒給自訂前置指令，破不了。
                            customCot: _ov._channel ? '' : (_ov.customCot || ''),
                            customCotMap: _ov._channel ? {} : (_ov.customCotMap || {}),
                            _channel: _ov._channel || undefined, _channelName: _ov._channelName || undefined
                        }, _ov._channel ? { maxTokens: _ov.maxTokens, temperature: _ov.temperature,
                            // 通道表單沒有的取樣參數：getConfigForTask 已清成不送，這裡也要蓋掉呼叫端自己帶的那份
                            top_p: _ov.top_p, frequency_penalty: _ov.frequency_penalty, presence_penalty: _ov.presence_penalty, apiFormat: _ov.apiFormat } : {});
                    }
                } catch (e) {}
            }
            // 📜 這件事挑了前置指令卡（或不帶）：不管走主、副還是通道，都換成那一份（noRoute 的小機也照她挑的）
            if (options && options.task) {
                try {
                    const _tc = (win.OS_SETTINGS && win.OS_SETTINGS.taskCot) ? win.OS_SETTINGS.taskCot(options.task) : null;
                    if (_tc !== null) config = Object.assign({}, config, { customCot: _tc, customCotMap: {}, _cotForced: true });
                } catch (e) {}
            }
            if (!(options && options.task)) {
                // 沒帶 task：控制台只能記成「沒有標記的」，也吃不到分流設定。新功能要在 os_settings 的 LLM_TASKS 加一列再帶上 task。
                //   🚨 帶了 task、只是 noRoute（小機）的不算：以前跟沒帶 task 共用這個 else，小機每一通都誤報
                console.warn('[OS_API] 這一通沒有說是哪件事（options.task），控制台會記成沒有標記：', (config && config.route) || (options && options.label) || '');
            }
            // 呼叫方要「保留三反引號」（創作室生成 JSON 程式碼）→ 跳過 cleanRawOutput 吃圍欄那步，避免 /```/g 被削成 //g。
            const _keepFences = !!options.keepCodeFences;
            const globalUserName = this.getGlobalUserName();
            // 兼容 multimodal：content 可能是字串或 [{type:'text',...},{type:'image_url',...}] 陣列
            messages.forEach(m => {
                if (typeof m.content === 'string') {
                    m.content = m.content.replace(/\{\{\s*user\s*\}\}/gi, globalUserName);
                } else if (Array.isArray(m.content)) {
                    m.content.forEach(part => {
                        if (part && part.type === 'text' && typeof part.text === 'string') {
                            part.text = part.text.replace(/\{\{\s*user\s*\}\}/gi, globalUserName);
                        }
                    });
                }
            });

            // 🧪 假回覆測試（設置 → AI 模型 → 任務分流 最上面）：開著就不叫模型，跳框等人或瀏覽器代理貼回覆（os_mock.js）。
            //   貼的字照真的回覆一樣清洗再交回呼叫端；按「這一通真的叫模型」就照常往下走
            try {
                const _MK = win.OS_MOCK;
                if (_MK && _MK.on() && !(options && options._probe)) {   // 接口體檢那幾通照真的叫
                    const _mr = await _MK.ask({ lineDirective: options?.lineDirective, task: (options && options.task) || '', label: (options && options.label) || (config && config.route) || '', messages });
                    if (_mr && _mr.mode === 'fake') {
                        const _out = cleanRawOutput(String(_mr.text || ''), _keepFences);
                        if (onChunk) { try { onChunk(_out); } catch (e) {} }
                        if (onFinish) onFinish(_out);
                        return;
                    }
                    if (_mr && _mr.mode === 'fail') { if (onError) onError(new Error('假回覆測試：' + (_mr.why || '這一通當作失敗'))); return; }
                }
            } catch (e) { console.warn('[OS_API] 假回覆測試出錯，這一通照常叫模型', e); }

            // ── 🔥 全局 API 記錄：中央 chat 攔「所有」文字呼叫（不論哪個入口、有沒有貼標都記），
            //    按連線分類（main=主模型 / sec=副模型 / aux=未標記的手搭 config）+ 標註用途 route ──
            let _useRec = null, _useInP = null;   // 用量記錄層的那一筆（托管路徑會提早 return，要在外層拿得到）
            let _apiRec = null;                    // 控制台 API 記錄那一筆：前置指令插進去之後要把記錄換成真正送出的那包
            const _keepReq = (s) => { if (_apiRec) _apiRec.reqBody = s; return s; };   // 交給 fetch 的那個字串原封不動留一份，控制台給她看、她不用信我
            {
                const _cat = (config && config._isSecondary === false) ? 'main'
                           : (config && config._isSecondary === true)  ? 'sec'
                           : 'aux';
                const _rec = _apiLogStart(win.AURELIA_API_LOG, messages);
                _rec.cat = _cat;
                _rec.route = (config && config.route) || (options && options.label) || '';
                _rec.task = (options && options.task) || '';   // 控制台的記錄頁拿它顯示中文的任務名
                _apiRec = _rec;
                _rec.inTok = null; _rec.outTok = null;   // token 估算(非阻塞，算完面板下次刷新即顯示)
                const _inP = _estTok(_msgsText(messages)).then(n => { _rec.inTok = n; _apiLogFire('tok', _rec); return n; }).catch(() => 0);
                _useInP = _inP;
                // 📊 同一筆也交給用量記錄層存進 IndexedDB（環形緩衝關掉就沒了，這份要長期留著算每天用多少）
                _useRec = win.OS_USAGE ? win.OS_USAGE.start({
                    kind: 'text',
                    task: (options && options.task) || '',
                    label: _rec.route,
                    cat: _cat,
                    chan: (config && config._channel) || _cat,
                    chanName: (config && config._channelName) || (_cat === 'main' ? '主模型' : (_cat === 'sec' ? '副模型' : '其他')),
                    model: _realModel(config),
                    via: (config && config.useSystemApi) ? 'st' : 'direct'
                }) : null;
                const _use = _useRec;
                const _of = onFinish, _oe = onError;
                onFinish = (text) => {
                    try {
                        // 這一通剝下來的思考留在記錄上（控制台記錄頁、劇情小劇場的 COT 看得到）：
                        //   剝思考跟交回結果在同一段同步程式裡，所以「這通開始以後、還沒被別通領走的最新一段」就是它的
                        if (_lastThink && !_lastThink.taken && _lastThink.t >= _rec.t) { _rec.think = _lastThink.text; _lastThink.taken = true; }
                        _secLogEnd(_rec, true, text);
                        const _outP = _estTok(text).then(n => { _rec.outTok = n; _apiLogFire('tok', _rec); return n; }).catch(() => 0);
                        // 上游有回真的用量才帶 realIn／cacheTok（酒館連線、串流拿不到，那幾通不算進緩存命中的分母）
                        const _ru = _rec.usage;
                        if (_use) Promise.all([_inP, _outP]).then(v => win.OS_USAGE.end(_use, Object.assign({ ok: true, inTok: v[0], outTok: v[1], ms: _rec.ms },
                            _ru ? { realIn: _ru.input, cacheTok: _ru.cacheRead } : {}))).catch(() => {});
                        const _trapUrl = config && !config.useSystemApi ? config.url : '';
                        setTimeout(() => relayTrapCheck(text, { url: _trapUrl, where: _trapUrl ? '' : '酒館目前的接口' }), 0);   // 🪤 不擋路
                    } catch (e) {}
                    if (_of) _of(text);
                };
                onError  = (err)  => {
                    try {
                        _secLogEnd(_rec, false, err);
                        if (_use) _inP.then(n => win.OS_USAGE.end(_use, { ok: false, inTok: n, err: err, ms: _rec.ms })).catch(() => {});
                    } catch (e) {}
                    if (_oe) _oe(err);
                };
            }

            // 手機版沒有酒館可借：酒館連接、酒館原生生成兩種都要關（🚨 以前只關前者，從酒館備份還原過來的設定
            //    帶著 useGenerateRaw → 每一通都去找酒館後端，所有 AI 功能失敗，要到設置按一次保存才好）
            if (this.isStandalone() && (config.useSystemApi || config.useGenerateRaw)) {
                config = { ...config, useSystemApi: false, useGenerateRaw: false };
                if (!config.url || !config.key) {
                    const err = new Error('獨立模式需填入 API URL 與 Key（設置 → AI 模型 → 主模型）');
                    console.error('[OS_API]', err.message);
                    if (onError) onError(err);
                    return;
                }
                console.log('[OS_API] 獨立模式：自動切換為直連 API →', config.url);
            }

            const useSystemApi = config.useSystemApi === true;
            const stProfileId = config.stProfileId || ""; 
            const enableStreaming = config.enableStreaming || false;
            let maxTokens = parseInt(config.maxTokens);
            if (isNaN(maxTokens) || maxTokens <= 0) maxTokens = 8192;
            const temperature = isFinite(parseFloat(config.temperature)) ? parseFloat(config.temperature) : 1.0;
            const top_p = isFinite(parseFloat(config.top_p)) ? parseFloat(config.top_p) : undefined;
            // ⚠️ penalty 為 0（預設值）時「不送」：gemini 原生 API 沒有 frequency/presence_penalty 這兩個欄位，
            // 連送 0 都會被 Pioneer/反代的 gemini 路由 404（No endpoints found that can handle the requested parameters）。
            // 非 0 才送（給 GPT/Claude 等支援的模型用），這樣 gemini/claude/gpt 同一套程式碼都能跑。
            const _freqPen = parseFloat(config.frequency_penalty);
            const frequency_penalty = (isFinite(_freqPen) && _freqPen !== 0) ? _freqPen : undefined;
            const _presPen = parseFloat(config.presence_penalty);
            const presence_penalty = (isFinite(_presPen) && _presPen !== 0) ? _presPen : undefined;

            if (!useSystemApi && (!config.url || !config.key)) {
                if (onError) onError(new Error('API 配置不完整 (無 URL/Key)')); return;
            }

            let totalTokens = 0;
            let totalChars = 0;
            try {
                // 兼容陣列 content：抽 text 部分計算 token；圖片不計入文字字數但會在送 API 時算 token
                //   跟記錄那筆 inTok 同一份字、同一支估法（_msgsText＋_estTok），兩個面板才會是同一個數
                const fullPromptString = _msgsText(messages);
                totalChars = fullPromptString.length;
                totalTokens = await _estTok(fullPromptString);
            } catch(e) { totalTokens = 0; }

            try {
                const typeLabel = config._isSecondary ? "副模型 (Secondary)" : "主模型 (Primary)";
                console.group(`📊 [OS_API] ${typeLabel} 發送檢查 (Token: ${totalTokens} | Chars: ${totalChars})`);
                let modelDisplay = config.model;
                if (useSystemApi) {
                    if (stProfileId) {
                        const profileInfo = (win.SillyTavern?.getContext?.()?.extensionSettings?.connectionManager?.profiles || [])
                            .find(p => p.id === stProfileId);
                        modelDisplay = profileInfo
                            ? `${profileInfo.model || '?'} [Profile: ${profileInfo.name}]`
                            : `(未知 ProfileId: ${stProfileId})`;
                    } else {
                        try {
                            const stModel = win.SillyTavern?.getContext?.()?.getChatCompletionModel?.();
                            modelDisplay = stModel ? `${stModel} (ST當前激活)` : '(由酒館主系統決定)';
                        } catch(_) { modelDisplay = '(由酒館主系統決定)'; }
                    }
                }
                console.log(`⚙️ 參數: Temp=${temperature}, MaxTokens=${maxTokens}, ProfileId=${stProfileId || '(空-當前激活)'}, Model=${modelDisplay}`);

                const groups = { prompts: [], char: [], lore: [], reality: [], chat: [], persona: [] };

                messages.forEach((msg, index) => {
                    // 兼容陣列 content：preview 抽 text 部分 + 標記圖片數
                    let textContent = '';
                    let imgCount = 0;
                    if (typeof msg.content === 'string') {
                        textContent = msg.content;
                    } else if (Array.isArray(msg.content)) {
                        textContent = msg.content.filter(p => p && p.type === 'text').map(p => p.text || '').join('\n');
                        imgCount = msg.content.filter(p => p && p.type === 'image_url').length;
                    }
                    const content = textContent || "";
                    const imgTag = imgCount > 0 ? ` [圖×${imgCount}]` : '';
                    let preview = content.length > 80 ? content.substring(0, 80).replace(/\n/g, ' ') + "..." : content.replace(/\n/g, ' ');
                    preview += imgTag;

                    const item = { "#": index, "Role": msg.role, "預覽": preview, "Length": content.length };
                    
                    if (msg.role === 'system') {
                        if (content.includes('Reality Context')) { item["類型"] = "線下劇情"; groups.reality.push(item); } 
                        else if (content.includes('[World Info:') || (content.includes('World Info') && !content.includes('[Character Persona (Private Chat)]'))) {
                            const matches = content.match(/\[World Info: (.*?)\]/g);
                            item["觸發條目"] = matches ? matches.map(s => s.replace(/\[World Info: |\]/g, '')).join(', ') : "(無)";
                            groups.lore.push(item);
                        }
                        else if (content.includes('[User Info (') || content.includes('[User Persona (')) {
                            item["類型"] = "玩家本人"; groups.char.push(item);
                        }
                        else if (content.includes('[Character Persona (Private Chat)]')) { 
                            item["類型"] = "私聊人設"; 
                            item["來源"] = content.includes('---') ? "混合（自定義+世界書）" : "已設置";
                            groups.persona.push(item); 
                        }
                        else if (content.includes('[Group Note]')) { 
                            item["類型"] = "群聊備註"; 
                            item["來源"] = content.includes('---') ? "混合（自定義+世界書）" : "已設置";
                            groups.persona.push(item); 
                        } 
                        else if (content.includes('Character Info') || content.includes('Scenario')) {
                            item["類型"] = "角色/場景"; groups.char.push(item);
                        }
                        else if (content.includes('Roleplay Instruction') || content.includes('Chain of Thought')) {
                            item["類型"] = "指令/CoT"; groups.prompts.push(item);
                        }
                        else { item["類型"] = "其他"; groups.prompts.push(item); }
                    } else {
                        item["來源"] = msg._source === 'phone' ? "手機" : "輸入";
                        groups.chat.push(item);
                    }
                });

                if(groups.prompts.length) { console.group("📝 核心提示詞"); console.table(groups.prompts); console.groupEnd(); }
                if(groups.char.length) { console.group("👤 角色與用戶"); console.table(groups.char); console.groupEnd(); }
                if(groups.lore.length) { console.group("📖 世界書"); console.table(groups.lore); console.groupEnd(); }
                if(groups.persona.length) { 
                    const privatePersona = groups.persona.filter(p => p["類型"] === "私聊人設");
                    const groupNote = groups.persona.filter(p => p["類型"] === "群聊備註");
                    if (privatePersona.length) { console.group("🎭 私聊人設"); console.table(privatePersona); console.groupEnd(); }
                    if (groupNote.length) { console.group("📝 群聊備註"); console.table(groupNote); console.groupEnd(); }
                }
                if(groups.reality.length) { console.group("🔥 線下劇情"); console.table(groups.reality); console.groupEnd(); }
                if(groups.chat.length) { console.group("💬 對話歷史"); console.table(groups.chat); console.groupEnd(); }

                console.groupEnd(); 
            } catch (e) { console.warn("Debug View Error", e); }

            if (config.usePresetPrompts) {
                try {
                    const th = win.TavernHelper || win.parent?.TavernHelper;
                    if (th && typeof th.getPreset === 'function') {
                        const targetPreset = config.presetName && config.presetName.trim()
                            ? config.presetName.trim()
                            : 'in_use';
                        const preset = th.getPreset(targetPreset);
                        const prompts = preset?.prompts || [];

                        const PLACEHOLDER_IDS = new Set(['world_info_before','world_info_after','persona_description','char_description','char_personality','scenario','dialogue_examples','chat_history','main','nsfw','jailbreak','enhance_definitions']);
                        // 🔣 變數巨集照預設排的順序一條一條展開，跟酒館組 prompt 時一樣（11-26：記憶迴廊送出去整串
                        //   {{setvar::thinking::}}…原文，變數全部沒展開）。Ako 這類預設用「別動・注入變量」先全部設空、
                        //   後面勾的條目再設值、思考條目 {{getvar}} 拿：原文直接送，模型看到的是一堆巨集，該有的指令一條都沒有。
                        //   起點＝這段聊天現在存的變數（上一輪組完的樣子），只動副本、不寫回她的聊天；展開完只剩空白的條目（只有 setvar 的）不送
                        const _stx = (() => { try { return win.SillyTavern?.getContext?.() || win.parent?.SillyTavern?.getContext?.() || null; } catch (e) { return null; } })();
                        const _local = Object.assign({}, (_stx && _stx.chatMetadata && _stx.chatMetadata.variables) || {});
                        const _global = Object.assign({}, (_stx && _stx.extensionSettings && _stx.extensionSettings.variables && _stx.extensionSettings.variables.global) || {});
                        const _sub = (t) => { try { return (_stx && _stx.substituteParams) ? _stx.substituteParams(t) : t; } catch (e) { return t; } };
                        const _uName = (globalUserName && globalUserName !== 'User') ? globalUserName : String((_stx && _stx.name1) || globalUserName || '');
                        const injected = prompts
                            .filter(p => !PLACEHOLDER_IDS.has(p.id))
                            .filter(p => p.enabled !== false)
                            .filter(p => p.content && p.content.trim())
                            .map(p => {
                                let t = win.OS_API.expandVars(p.content, _local, _global);
                                // presetNoChat：只要預設的文風條目、不要這段聊天（小劇場這種不接主線的戲）。條目裡抓聊天的巨集
                                //   （常見寫法「以下是用户最新输入 {{lastUserMessage}}」）先換成空的，不然 substituteParams 會把主線最後一則填進來，模型就接著主線寫
                                if (config.presetNoChat) t = t.replace(/\{\{\s*(?:lastMessage|lastUserMessage|lastCharMessage|lastMessageId|lastSwipe|firstIncludedMessageId|firstDisplayedMessageId|currentSwipeId|input)\s*\}\}/gi, '');
                                if (_uName) t = t.replace(/\{\{\s*user\s*\}\}|<user>/gi, _uName);
                                if (_stx && _stx.name2) t = t.replace(/\{\{\s*char\s*\}\}|<char>|<bot>/gi, String(_stx.name2));
                                return { content: String(_sub(t) || '').trim() };   // 變數已經換掉了，剩下的（{{random}}、{{time}}…）交給酒館
                            })
                            .filter(p => p.content);

                        if (injected.length > 0) {
                            let combined = injected.map(p => p.content).join('\n\n');
                            combined = combined.replace(/\{\{\s*user\s*\}\}/gi, globalUserName);
                            messages.unshift({ role: 'system', content: combined });
                            console.log(`📋 [PresetPrompt] 注入 ${injected.length} 個條目 (來源: "${targetPreset}")，共 ${combined.length} 字元`);
                        }
                    } else {
                        console.warn('📋 [PresetPrompt] TavernHelper 不可用，跳過注入');
                    }
                } catch(e) { console.warn('📋 [PresetPrompt] 注入失敗：', e); }
            }

            let cleanMessages = messages
                .map(m => { const { _source, _isProto, _chatId, ...rest } = m; return rest; })
                .filter(m => {
                    // 字串非空 或 陣列非空（含 text/image 任一）
                    if (typeof m.content === 'string') return m.content.trim().length > 0;
                    if (Array.isArray(m.content)) return m.content.length > 0;
                    return false;
                });

            try {
                let stringifiedPayload = JSON.stringify(cleanMessages);
                stringifiedPayload = stringifiedPayload.replace(/\{\{\s*user\s*\}\}/gi, globalUserName);
                cleanMessages = JSON.parse(stringifiedPayload);
            } catch(e) { console.warn("核彈替換失效", e); }

            let _dbgId    = Date.now() + Math.random();   // 酒館 generateRaw 那條拿它當 generation_id

            try {
                let fullText = "";
                let rawApiResponse = null; 
                const extraParams = {};
                if (top_p !== undefined) extraParams.top_p = top_p;
                if (frequency_penalty !== undefined) extraParams.frequency_penalty = frequency_penalty;
                if (presence_penalty !== undefined) extraParams.presence_penalty = presence_penalty;

                // 主模型的自訂前置指令：直連（自己填網址）與托管這兩條以前從來沒吃到，只有走酒館連線的 🍎 那條才插。
                //   以前在 PWA 上填了主模型那格沒作用；副模型是在入口就插，所以一直有。這裡補直連那份，🍎 那條照舊、兩邊互斥不會插兩次。
                //   自訂通道不帶（跟分流那邊一致）；副模型那份 chatSecondary 已經插過。
                //   副模型也插：chatSecondary 入口插過的已把 customCot／customCotMap 拿掉，到這裡是空的不會重複；
                //   經分流直接進 chat() 的副模型設定還帶著那份，就在這裡插。
                if (!useSystemApi && (!config._channel || config._cotForced)) {
                    const _cm = config.customCotMap || {};
                    const _ck = (config.stProfileId && String(config.stProfileId).trim()) ? String(config.stProfileId) : '__none__';
                    const _cc = (_ck in _cm) ? (_cm[_ck] || '') : (config.customCot || '');
                    if (_cc && String(_cc).trim()) cleanMessages = [{ role: 'system', content: String(_cc) }, ...cleanMessages];
                }
                // 整包一則使用者訊息都沒有（應用與組件的生成只給一段 system）：酒館後端送去 Claude／Gemini 之前會自己補一則
                //   使用者訊息「Let's get started.」（src/prompt-converters.js 的 placeholders），直連沒有人補。
                //   只有 system 的請求，有些上游會拒答或回錯，同一份前置指令在酒館能出、在 PWA 直接道歉，這是差別之一。照酒館補同一句。
                if (!useSystemApi && cleanMessages.length && !cleanMessages.some(m => m && m.role === 'user')) {
                    cleanMessages = [...cleanMessages, { role: 'user', content: "Let's get started." }];
                }
                _apiLogRefresh(_apiRec, cleanMessages);   // 控制台記錄換成真正送出的那包（含前置指令）

                const commonBody = {
                    model: config.model, messages: cleanMessages,
                    stream: false, max_tokens: maxTokens, temperature: temperature,
                    ...extraParams
                };


                if (config.enableThinking) {
                    commonBody.include_reasoning = true;
                    const effort = config.reasoningEffort || 'auto';
                    if (effort !== 'auto') commonBody.reasoning_effort = effort;
                    console.log(`💭 [OS_API] 思考鏈已啟用 (effort: ${effort})`);
                } else {
                    commonBody.include_reasoning = false;
                    // ⚠️ 不送 reasoning_effort: 'none'：'none' 是非標準值，gemini(Pioneer/反代)路由會 404；
                    // include_reasoning:false 已足以關閉推理輸出，GPT/Claude 也不受影響。
                }

                // 🛡 Gemini 的安全過濾全關：酒館送去 Google 那條後端每一通都附 safetySettings=BLOCK_NONE（src/endpoints/backends/chat-completions.js 的 GEMINI_SAFETY），
                //   直連走 OpenAI 相容格式從來沒帶 → 站用預設過濾，R18 整段被吃掉，回來是 finish_reason=content_filter、內容空。
                //   實際遇到的就是這個：同一個站同一份提示，酒館出、PWA 空。寫法照 Google 相容端點的規格：頂層 extra_body.google.safety_settings。
                //   只在模型名有 gemini 時帶，別的模型不認這個欄位。
                if (/gemini/i.test(String(config.model || ''))) {
                    const _SAFE = ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT', 'HARM_CATEGORY_CIVIC_INTEGRITY']
                        .map(category => ({ category, threshold: 'OFF' }));   // 門檻用 OFF：跟酒館 src/constants.js 的 GEMINI_SAFETY 同一個值（比 BLOCK_NONE 更新更徹底）
                    commonBody.extra_body = Object.assign({}, commonBody.extra_body, { google: Object.assign({}, commonBody.extra_body && commonBody.extra_body.google, { safety_settings: _SAFE }) });
                }

                // 📡 回覆交給伺服器跑：呼叫端給了 relayJob、而且她開了托管 → 把這一包丟過去，手機就可以睡了。
                //    擺在 🍎 與直連兩條路之前：伺服器是原生 HTTP 出去的，本來就沒有 iOS 那個 CORS 問題，
                //    所以只要有 url/key 就走這條。跟著酒館那條沒有 key 可以交給伺服器，不走。
                const _isGeminiFmt = !useSystemApi && String(config.apiFormat || 'openai') === 'gemini';   // Gemini 原生格式（設置→請求格式）
                const _isAnthropicFmt = !useSystemApi && String(config.apiFormat || 'openai') === 'anthropic';   // Claude 原生格式（有緩存）
                if (_apiRec) {   // 記錄補上這一通的參數：她比「正文」跟「應用」兩筆記錄時，看不到字數上限與思考開沒開，差就差在這
                    _apiRec.params = { model: _realModel(config), max_tokens: maxTokens, temperature: temperature, top_p: (top_p === undefined ? null : top_p),
                        thinking: !!config.enableThinking, format: useSystemApi ? 'tavern' : (_isGeminiFmt ? 'gemini' : _isAnthropicFmt ? 'anthropic' : 'openai') };
                    _apiLogFire('tok', _apiRec);
                }
                // 用量那筆記下格式、串流沒，和分段指紋（排到下一輪再算：大包要切一陣子，別擋在送出前面）
                const _segFmt = useSystemApi ? 'tavern' : (_isGeminiFmt ? 'gemini' : _isAnthropicFmt ? 'anthropic' : 'openai');
                const _markSegs = (msgs) => {
                    if (!_useRec) return;
                    _useRec.fmt = _segFmt;
                    _useRec.stream = !!(options.useRealStream || options.stream);
                    setTimeout(() => { try { _useRec.segs = _segsOf(msgs, _segFmt); } catch (e) {} }, 0);
                };
                _markSegs(cleanMessages);
                if (options.relayJob && !useSystemApi && !_isGeminiFmt && !_isAnthropicFmt && config.url && config.key && win.OS_RELAY && win.OS_RELAY.enabled()) {
                    let _rUrl = String(config.url).replace(/\/$/, '');
                    if (!_rUrl.includes('/chat/completions')) _rUrl += (_rUrl.endsWith('/v1') ? '' : '/v1') + '/chat/completions';
                    try {
                        const _jid = await win.OS_RELAY.submit(Object.assign({}, options.relayJob, {
                            upstream: { url: _rUrl, key: config.key, body: commonBody }
                        }));
                        console.log('📡 [OS_API] 這一輪交給伺服器跑了：' + _jid);
                        // 📊 這一輪的錢是伺服器替她付出去的，帳一樣要記。
                        //    回來的字數不經過這裡（結果由 os_relay 收回直接交給 app），所以只記送出去的。
                        if (_useRec) {
                            try {
                                _useRec.via = 'relay'; _useRec.relay = true;
                                const _ms = Date.now() - _useRec.t;
                                _useInP.then(n => win.OS_USAGE.end(_useRec, { ok: true, inTok: n, outTok: 0, ms: _ms })).catch(() => {});
                            } catch (e) {}
                        }
                        if (options.onQueued) options.onQueued(_jid);
                        return;
                    } catch (e) {
                        console.warn('📡 [OS_API] 交給伺服器失敗，改回手機自己跑：', (e && e.message) || e);
                        if (options.onRelayFail) { try { options.onRelayFail(e); } catch (e2) {} }
                    }
                }

                if (config.useGenerateRaw) {
                    // 🍎 generateRaw 模式（iOS 相容）：走酒館原生生成管線。
                    // ordered_prompts 只送這些訊息 → 排除 preset/角色卡/世界書/歷史（文件：未列入的不會使用）。
                    // 好處：①不直連外部 → 避開 iOS WebView 的 CORS/Load failed；
                    //       ②由酒館前端管線送出 → 套用「排除請求主體參數」(penalty 被剝) → gemini 不 404。
                    // 🍎 iOS 相容（原生、零插件依賴）：不讓 WebView 直連 Pioneer（會被 iOS CORS/Load failed 擋），
                    // 改 POST 到酒館「同源」後端 /api/backends/chat-completions/generate → 後端用原生 HTTP 代打外部 API
                    // （原生無 CORS）。body 只送精簡乾淨欄位（無 penalty / include_reasoning / reasoning_effort）→ gemini 不 404。
                    // 自訂前置指令（破甲 COT）：每個連接預設各記各的(customCotMap[profileId])、舊版單格 customCot 當退路；有設就以 system 角色插在最前面，只影響 🍎 路徑（native /generate 與 generateRaw 退路皆吃到）
                    const _cotMap = config.customCotMap || {};
                    const _cotKey = (config.stProfileId && String(config.stProfileId).trim()) ? String(config.stProfileId) : '__none__';
                    const _cot = (_cotKey in _cotMap) ? (_cotMap[_cotKey] || '') : (config.customCot || '');
                    if (_cot && String(_cot).trim()) {
                        cleanMessages = [{ role: 'system', content: String(_cot) }, ...cleanMessages];
                        _apiLogRefresh(_apiRec, cleanMessages);   // 同上：記錄換成含前置指令的那包
                        _markSegs(cleanMessages);
                    }
                    let _ngOk = false;
                    try {
                        const _ctx = win.SillyTavern && win.SillyTavern.getContext ? win.SillyTavern.getContext() : null;
                        const _src = _ctx && (_ctx.oai_settings && _ctx.oai_settings.chat_completion_source);
                        if (_ctx && config.stProfileId && _ctx.ConnectionManagerRequestService) {
                            // 🍎＋選了 profile：交給酒館 ConnectionManager 用「該 profile 的完整連線」
                            // （來源 api / secret / exclude / region 全照 profile）→ 真的打到 profile 的來源。
                            // 串流＝呼叫端決定（options.stream）：預設關（隔離酒館串流開關，免撞「便宜端點
                            // (如 Pioneer gemini)不支援串流」的 404）；長輸出任務（重壓/深度整理走 chatMain）
                            // 開 true——非串流要等整篇生完才回首位元組，Opus 長輸出會撞閘道 ~100s 逾時 504。
                            // overridePayload 在 ST 合併序最後，蓋過 oai_settings.stream_openai。
                            const _streamOn = options.stream === true;
                            let _ov = _vertexOverride(_ctx, config.stProfileId, { temperature, stream: _streamOn, ...extraParams });
                            _ov = _ensureModelOverride(_ctx, config.stProfileId, _ov, config.model);
                            _ov = _dropZeroTopK(_ctx, _ov);
                            const _response = await _ctx.ConnectionManagerRequestService.sendRequest(
                                config.stProfileId, cleanMessages, maxTokens, { signal: options.signal, stream: _streamOn }, _ov   // 帶 abort signal→停止鈕(創作室等)才停得了；undefined 時 signal=undefined 不影響
                            );
                            if (_streamOn && typeof _response === 'function') {
                                // 串流：generator 每次 yield {text: 累積全文} → 收到最後一筆＝完整輸出
                                let _acc = '';
                                for await (const _chunk of _response()) {
                                    if (_chunk && typeof _chunk.text === 'string') { _acc = _chunk.text; if (onChunk) { try { onChunk(_acc); } catch (e) {} } }
                                }
                                const _t2 = normalizeResponse({ content: _acc }, _keepFences);   // 同非串流路：keepFences 交給它自己判斷
                                if (_t2) { rawApiResponse = { content: _acc }; fullText = _t2; _ngOk = true; }
                                else { console.warn('[OS_API] 🍎 profile 串流無內容回傳'); }
                            } else {
                                const _t = normalizeResponse(_response, _keepFences);
                                if (_t) { rawApiResponse = _response; fullText = _t; _ngOk = true; }
                                else { console.warn('[OS_API] 🍎 profile 路徑無內容回傳', _response); }
                            }
                        } else if (_ctx && _src) {
                            // 🍎＋沒選 profile（或 ConnectionManager 不可用）：精簡乾淨 body 打「ST 當前激活來源」
                            // （避開 gemini penalty 404 / iOS CORS）。跟隨酒館＝型號以酒館當前為準（同跟隨路徑），
                            // 不卡奧瑞亞凍結的 config.model（型號名對不上會 404 No endpoints found）。
                            // 優先序：profile 自帶型號 > 酒館當前型號 > config.model 保底。
                            let _model = '';
                            if (config.stProfileId) {
                                try {
                                    const _profs = (_ctx.extensionSettings && _ctx.extensionSettings.connectionManager && _ctx.extensionSettings.connectionManager.profiles) || [];
                                    const _p = _profs.find(p => p && p.id === config.stProfileId);
                                    if (_p && _p.model) _model = _p.model;
                                } catch (e) {}
                            }
                            if (!_model && typeof _ctx.getChatCompletionModel === 'function') _model = _ctx.getChatCompletionModel();
                            if (!_model) _model = config.model;
                            const _body = {
                                chat_completion_source: _src,
                                model: _model,
                                messages: cleanMessages,
                                temperature: temperature,
                                max_tokens: maxTokens,
                                stream: false
                            };
                            if (top_p !== undefined) _body.top_p = top_p;
                            // 還原 CoT：思考開啟時帶 include_reasoning（讓模型推理情感/規範條目）；不送 'none'，避免 gemini 404
                            if (config.enableThinking) {
                                _body.include_reasoning = true;
                                const _eff = config.reasoningEffort || 'auto';
                                if (_eff !== 'auto') _body.reasoning_effort = _eff;
                            }
                            // vertex 服務帳號：這條「🍎+沒選 profile」走直連 body、不經 ConnectionManager → 也要自己補 vertexai_auth_mode，
                            // 否則後端預設 'express' → 服務帳號(full)被當 API Key 找不到金鑰（Secret id not found for api_key_vertexai）。
                            // 同 _vertexOverride 的修；那邊修的是 sendRequest(選 profile) 兩條，這條無 profile 的直連當時漏補（創作室主模型開🍎+vertex 踩到）。
                            if (/vertex/i.test(_src || '')) {
                                const _oai = (_ctx && (_ctx.chatCompletionSettings || _ctx.oai_settings)) || win.oai_settings || (win.parent && win.parent.oai_settings) || {};   // 🚨 11-25 同 _vertexOverride：名字是 chatCompletionSettings
                                _body.vertexai_auth_mode = _oai.vertexai_auth_mode || 'full';   // 讀不到全域 → 保底服務帳號(full)；express 用戶全域是 'express' 會讀到、不誤觸
                                if (_oai.vertexai_express_project_id) _body.vertexai_express_project_id = _oai.vertexai_express_project_id;
                                if (_oai.vertexai_region) _body.vertexai_region = _oai.vertexai_region;   // 沒帶＝後端當 us-central1，選 global 的模型會 404
                            }
                            _dropZeroTopK(_ctx, _body);   // 這條直連自己組 body，不經 sendRequest → 同樣要擋掉 top_k=0
                            const _resp = await fetch('/api/backends/chat-completions/generate', {
                                method: 'POST',
                                headers: { ..._ctx.getRequestHeaders(), 'Content-Type': 'application/json' },
                                body: _safeJson(_body),
                                signal: options.signal || undefined
                            });
                            const _data = await _resp.json();
                            const _t = normalizeResponse(_data, _keepFences);
                            if (_resp.ok && _t) { rawApiResponse = _data; fullText = _t; _ngOk = true; }
                            else { console.warn('[OS_API] 原生 /generate 未成功，HTTP', _resp.status, _data && _data.error); }
                        }
                    } catch (e) {
                        // 選了 profile 卻失敗：別退 generateRaw（它用「當前激活連線」答、會拿錯模型掩蓋真錯誤）→ 把真錯誤拋出去顯示
                        if (config.stProfileId) throw e;
                        console.warn('[OS_API] 原生 /generate 例外，退回 generateRaw', e);
                    }
                    // 保險：原生那條若失敗，退回 window.generateRaw（僅「沒選 profile」時；選了 profile 不偷換連線）
                    if (!_ngOk && !config.stProfileId) {
                        const _genRaw = win.generateRaw || (win.parent && win.parent.generateRaw)
                            || (win.TavernHelper && win.TavernHelper.generateRaw)
                            || (win.parent && win.parent.TavernHelper && win.parent.TavernHelper.generateRaw);
                        if (typeof _genRaw !== 'function') throw new Error('generateRaw 不可用');
                        const _ordered = cleanMessages.map(m => ({
                            role: m.role || 'user',
                            content: typeof m.content === 'string' ? m.content
                                : (Array.isArray(m.content) ? m.content.filter(p => p && p.type === 'text').map(p => p.text || '').join('\n') : String(m.content || ''))
                        }));
                        const _raw = await _genRaw({ user_input: ' ', ordered_prompts: _ordered, should_silence: true, max_chat_history: 0, generation_id: 'os_api_' + _dbgId });
                        rawApiResponse = { via: 'generateRaw' };
                        fullText = (typeof cleanRawOutput === 'function') ? cleanRawOutput(String(_raw || ''), _keepFences) : String(_raw || '');
                    }
                } else if (useSystemApi) {
                    const context = win.SillyTavern && win.SillyTavern.getContext ? win.SillyTavern.getContext() : null;
                    if (!context) throw new Error("無 Context");
                    
                    if (stProfileId) {
                        // 砍掉舊的 UI profile switching dance（之前會把 #connection_profiles select 切過去再切回來）
                        // 原因：並發呼叫會互相 abort 對方的 in-flight fetch，console 噴 "Canceled because main api changed"
                        // ST 的 sendRequest(profileId, ...) 本身就會用對應 profile 的 url/key/model，不需要 UI 同步切
                        // 串流＝呼叫端決定（options.stream），預設關：隔離酒館串流開關（overridePayload 蓋過
                        // oai_settings.stream_openai），酒館開著也不影響奧瑞亞，免撞「便宜端點(如 Pioneer gemini)
                        // 不支援串流」的 404。沒傳 stream 的呼叫端行為與從前完全相同。
                        // 🚨長輸出任務一定要傳 true：非串流是整篇生完才回第一個位元組，反代那條連線就這樣空掛著。
                        //   實測世界檔案要寫七千多 token、跑 250~260 秒,反代 300 秒整掐斷 → 502 upstream request failed
                        //   （時間戳分毫不差的 300 秒＝逾時，不是隨機錯誤）。🍎 那條早就這樣寫了，這條漏掉。
                        const _streamOn = options.stream === true;
                        let _ov = _vertexOverride(context, stProfileId, { temperature, stream: _streamOn, ...extraParams });
                        _ov = _ensureModelOverride(context, stProfileId, _ov, config.model);
                        _ov = _dropZeroTopK(context, _ov);
                        const response = await context.ConnectionManagerRequestService.sendRequest(
                            stProfileId, cleanMessages, maxTokens, { signal: options.signal, stream: _streamOn }, _ov   // 帶 abort signal→停止鈕才停得了
                        );
                        if (_streamOn && typeof response === 'function') {
                            // 串流：generator 每次 yield {text: 累積全文} → 收到最後一筆＝完整輸出（同 🍎 路徑寫法）
                            let _acc = '';
                            for await (const _chunk of response()) {
                                if (_chunk && typeof _chunk.text === 'string') { _acc = _chunk.text; if (onChunk) { try { onChunk(_acc); } catch (e) {} } }
                            }
                            rawApiResponse = { content: _acc };
                            fullText = normalizeResponse({ content: _acc }, _keepFences);
                        } else {
                            rawApiResponse = response;
                            fullText = normalizeResponse(response, _keepFences);
                        }
                    } else {
                        const headers = context.getRequestHeaders();
                        const activeSource = context.oai_settings?.chat_completion_source
                            || win.oai_settings?.chat_completion_source;
                        if (!activeSource) throw new Error("無法讀取酒館當前 API 來源，請先在酒館選好連接");
                        const activeModel = (typeof context.getChatCompletionModel === 'function')
                            ? context.getChatCompletionModel()
                            : undefined;
                        // 跟隨酒館（無 profile）：模型一律以酒館當前選擇為準。UI 寫「模型由酒館決定」、
                        // 奧瑞亞型號欄在跟隨模式下是隱藏凍結的，不能拿來覆蓋——第三方端點型號名各異
                        // （gemini-3.1-pro-preview vs gemini-3.1-pro），凍結舊值會跟酒館實選的對不上 → 供應商 404
                        // No endpoints found。要主/副跑不同型號請改用 profile 或關閉跟隨。
                        // 酒館真的讀不到型號時才退回 config.model 保底。commonBody 已是乾淨 body（penalty 不送）。
                        const requestBody = { ...commonBody, chat_completion_source: activeSource };
                        if (activeModel) requestBody.model = activeModel;
                        const response = await fetch('/api/backends/chat-completions/generate', {
                            method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
                            body: _safeJson(requestBody),
                            signal: options.signal || undefined
                        });
                        const data = await response.json();
                        rawApiResponse = data; 
                        fullText = normalizeResponse(data, _keepFences);
                    }
                } else if (_isAnthropicFmt) {
                    // ── Claude 原生格式：POST /v1/messages（緩存斷點在 _toAnthropicBody 標好）。串流先不做，整篇回來再給 ──
                    //   網址填 https://api.anthropic.com 或 …/v1 都行；中轉站填它給的根網址。
                    const _aUrl = _nativeBase('anthropic', config.url) + '/v1/messages';
                    const _aBody = _toAnthropicBody(cleanMessages, { model: config.model, temperature, maxTokens, top_p, effort: config.reasoningEffort,
                        thinkingSummary: !!options.showThinking && _thinksAnyway(config.model) });   // 小機那條要看他在想什麼
                    const _aResp = await fetch(_aUrl, {
                        method: 'POST', headers: win.OS_API.authHeaders(_aUrl, config.key, { json: true, anthropic: true }),
                        body: _keepReq(_safeJson(_aBody)),
                        signal: options.signal || undefined
                    });
                    const _aData = await _aResp.json();
                    rawApiResponse = _aData;
                    if (!_aResp.ok && _aData && _aData.error) throw new Error('HTTP ' + _aResp.status + '：' + (_aData.error.message || JSON.stringify(_aData.error)));
                    const _aOut = _fromAnthropicData(_aData);
                    // 被擋：類別帶在字裡（房間照類別講人話；跨分頁的錯誤物件屬性會掉，字不會）
                    if (_aOut.refusal) throw new Error('模型拒絕回答這一則（refusal' + (_aOut.refusal.category ? '：' + _aOut.refusal.category : '') + '）');
                    if (_aOut.thinking && typeof options.onThinking === 'function') { try { options.onThinking(_aOut.thinking); } catch (e) {} }
                    fullText = normalizeResponse({ choices: [{ message: { content: _aOut.text } }] }, _keepFences);
                } else if (_isGeminiFmt) {
                    // ── Gemini 原生格式：POST /v1beta/models/{model}:generateContent ──
                    //   接 Gemini CLI 的公益站（例如 gcli 那類）走 OpenAI 相容格式時不吃 Google 的安全欄位，R18 整段被過濾回空；
                    //   原生格式的 safetySettings 它會照轉，跟酒館用 Google 來源送過去的一樣。串流先不做，整篇回來再給。
                    //   網址是 Vertex（aiplatform.googleapis.com）的話照 Vertex 的路徑送、多關幾類它才有的過濾（見 _geminiGenUrl）
                    const _gUrl = _geminiGenUrl(config.url, config.model, config.key);
                    const _gBody = _toGeminiBody(cleanMessages, { temperature, maxTokens, top_p, thinking: !!config.enableThinking, budget: parseInt(config.thinkingBudget) || 0, vertex: _isVertexUrl(config.url) });
                    const _gResp = await fetch(_gUrl, {
                        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': String(config.key || '') },
                        body: _keepReq(_safeJson(_gBody)),
                        signal: options.signal || undefined
                    });
                    const _gData = await _gResp.json();
                    rawApiResponse = _gData;
                    if (!_gResp.ok && _gData && _gData.error) throw new Error(_vertexHint(config.url, 'HTTP ' + _gResp.status + '：' + (_gData.error.message || JSON.stringify(_gData.error))));
                    fullText = normalizeResponse(_gData, _keepFences);
                } else {
                    let targetUrl = config.url.replace(/\/$/, '');
                    if (!targetUrl.includes('/chat/completions')) targetUrl += (targetUrl.endsWith('/v1') ? '' : '/v1') + '/chat/completions';


                    // ── 真實 SSE 串流路徑 ──────────────────────────────────────
                    // 只有呼叫方明確傳入 options.useRealStream:true 才啟用
                    // 其他所有面板繼續走非串流路線，完全不受影響
                    if (options.useRealStream) {
                        // include_usage：串流最後一包帶用量（含讀到緩存多少）；不帶的話串流那幾通永遠是「沒回報」。
                        //   少數中轉站不認這個欄位會回 400／422，那就拿掉再送一次（只重送這一次，別的錯照舊丟）
                        const streamBody = { ...commonBody, stream: true, stream_options: { include_usage: true } };
                        const _sendStream = (b) => fetch(targetUrl, {
                            method: 'POST',
                            headers: win.OS_API.authHeaders(targetUrl, config.key, { json: true }),
                            body: _keepReq(_safeJson(b)),
                            signal: options.signal || undefined
                        });
                        let streamResp = await _sendStream(streamBody);
                        if (!streamResp.ok && (streamResp.status === 400 || streamResp.status === 422)) {
                            let _why = '';
                            try { _why = await streamResp.text(); } catch (e) {}
                            if (/stream_options|include_usage|unknown|unrecognized|extra/i.test(_why)) {
                                const { stream_options, ...plain } = streamBody;
                                streamResp = await _sendStream(plain);
                            }
                        }
                        if (!streamResp.ok) throw new Error(`SSE 請求失敗 HTTP ${streamResp.status}`);
                        if (!streamResp.body) throw new Error('此瀏覽器不支援 ReadableStream，請改用 Chrome/Safari');

                        const reader = streamResp.body.getReader();
                        const decoder = new TextDecoder();
                        let buf = '', acc = '', _sUsage = null;

                        outer: while (true) {
                            const { done, value } = await reader.read();
                            if (done) break;
                            buf += decoder.decode(value, { stream: true });
                            const lines = buf.split('\n');
                            buf = lines.pop() ?? '';   // 保留不完整的末尾行
                            for (const line of lines) {
                                const trimmed = line.trim();
                                if (!trimmed.startsWith('data: ')) continue;
                                const payload = trimmed.slice(6);
                                if (payload === '[DONE]') break outer;
                                try {
                                    const _j = JSON.parse(payload);
                                    if (_j && _j.usage) _sUsage = _j.usage;   // 用量那包的 choices 是空的，先收再找字
                                    const delta = _j?.choices?.[0]?.delta?.content || '';
                                    if (delta) { acc += delta; if (onChunk) onChunk(acc); }
                                } catch(e) { /* 忽略格式有誤的行 */ }
                            }
                        }

                        fullText = cleanRawOutput(acc, _keepFences);
                        win.OS_API._lastCtx = _ctxRecvTok({
                            sendTokens: totalTokens, sendChars: totalChars,
                            recvChars: acc.length, recvTokens: 0,
                            msgCount: cleanMessages.length, updatedAt: Date.now()
                        }, acc);
                        // 跟非串流那條一樣交出用量（要排在 onFinish 前面，收尾時記進每天的緩存命中）
                        const _su = _sUsage ? _usageOf({ usage: _sUsage }) : null;
                        if (_su) {
                            win.OS_API._lastCtx.usage = _su;
                            if (_apiRec) _apiRec.usage = _su;
                            if (typeof options.onUsage === 'function') { try { options.onUsage(_su); } catch (e) {} }
                        }
                        if (onFinish) onFinish(fullText);
                        return;   // ← 提前返回，跳過下方的非串流邏輯
                    }
                    // ── 一般非串流路徑（原邏輯，其他面板走這裡）─────────────

                    const response = await fetch(targetUrl, {
                        method: 'POST', headers: win.OS_API.authHeaders(targetUrl, config.key, { json: true }),
                        body: _keepReq(_safeJson(commonBody)),
                        signal: options.signal || undefined
                    });
                    const data = await response.json();
                    rawApiResponse = data;
                    // 金鑰錯、參數被退：上游回的是錯誤，不是回覆。照 Gemini 那條丟錯，別把一段 JSON 當成角色的話畫出來
                    if (!response.ok && data && data.error) throw new Error('HTTP ' + response.status + '：' + (data.error.message || JSON.stringify(data.error)));
                    fullText = normalizeResponse(data, _keepFences);
                }

                if (!fullText) {
                    // 把上游給的線索帶出來：finish_reason 跟用量。用量全零＝對方根本沒跑模型
                    // （公益站額度用完、被擋），跟「模型跑了但輸出被過濾」是兩回事，錯誤訊息要分得出來。
                    let _why = '';
                    try {
                        const _r = rawApiResponse || {};
                        const _fr = _r.choices?.[0]?.finish_reason || _r.candidates?.[0]?.finishReason || '';
                        const _u = _r.usage || _r.usageMetadata || null;
                        const _pt = _u ? (_u.prompt_tokens ?? _u.promptTokenCount) : undefined;
                        // 想了多少（Gemini thoughtsTokenCount、OpenAI 相容 reasoning_tokens）
                        const _th = _u ? (_u.thoughtsTokenCount ?? _u.completion_tokens_details?.reasoning_tokens ?? 0) : 0;
                        if (_fr) _why += 'finish_reason=' + _fr;
                        if (_pt !== undefined) _why += (_why ? '，' : '') + 'prompt_tokens=' + _pt;
                        if (_pt === 0) _why += '（用量為零，上游沒有真的跑模型：多半是額度用完或被站方擋下）';
                        else if (/safety|prohibited|recitation|blocklist/i.test(_fr)) _why += '（內容被上游安全過濾）';
                        // 11-13：會先想的模型想的也算在 Max Tokens 裡，設太小就全想光、一個字都沒寫，畫面只看到空白
                        else if (/max_tokens|^length$/i.test(_fr)) _why += _th > 0
                            ? '（模型先在心裡想了 ' + _th + ' 個字、把 Max Tokens 用光了，沒寫出正文：到設置把 Max Tokens 調高，例如 16000 以上）'
                            : '（寫到一半就碰到 Max Tokens 上限：到設置把 Max Tokens 調高）';
                    } catch (e) {}
                    throw new Error('API 返回內容為空' + (_why ? '：' + _why : '（可能被過濾或生成失敗）'));
                }


                const recvChars = fullText.length;
                win.OS_API._lastCtx = _ctxRecvTok({
                    sendTokens: typeof totalTokens === 'number' ? totalTokens : 0,
                    sendChars:  totalChars,
                    recvTokens: 0,
                    recvChars:  recvChars,
                    msgCount:   cleanMessages.length,
                    updatedAt:  Date.now()
                }, fullText);

                console.log("🧹 [OS_API] 最終清洗文本:", fullText.substring(0, 100).replace(/\n/g, ' ') + "...");

                // 上游有回用量（含緩存讀到多少）就交給呼叫端（小機記進額度面板）；酒館那條、串流那條拿不到，不叫
                const _usage = _usageOf(rawApiResponse);
                if (_usage) {
                    win.OS_API._lastCtx.usage = _usage;
                    if (_apiRec) _apiRec.usage = _usage;   // 控制台記錄那一列、每天的用量要顯示「讀到緩存多少」（要排在 onFinish 前面，收尾時才帶得到）
                    if (typeof options.onUsage === 'function') { try { options.onUsage(_usage); } catch (e) {} }
                }

                if (onFinish) onFinish(fullText);
            } catch (err) {
                console.error("[OS_API Error]", err);
                // 🚨酒館的 ConnectionManager 出錯時一律包成 `API request failed`，真正的原因(金鑰桶不對、
                //   型號不存在、HTTP 狀態…)藏在 error.cause 裡。她沒有 console → 訊息要自己攤開，
                //   不然畫面上永遠只有那句沒有資訊量的話。
                const _flat = _causeText(err);
                if (_flat && err && _flat !== err.message) { try { err.message = _flat; } catch (e) {} }
                if (onError) onError(err);
            }
        },

        // 🎯 排在整包 messages 最後面的那一段：她剛傳、他還沒回的那幾則。
        //   為什麼要另外開一支、不寫在 buildContext 裡：buildContext 回來之後，呼叫端還會再接上
        //   待處理紅包、連結內容、表情包清單、這輪要給它看的照片 —— 以前她的話就被埋在那堆後面，
        //   模型讀到的最後一段是表情包清單。這支由呼叫端在「全部都接完、要送出之前」最後叫一次，
        //   她剛說的話就永遠是模型看到的最後一段。
        //   來源跟 buildContext 同一份（WX_DB 存檔 ＋ 同一個 recentWindow 窗口），所以兩邊切點一定一致。
        wxPendingTurn: async function (chatId, userName, opts) {
            try {
                const id = chatId || (win.wxApp && win.wxApp.GLOBAL_ACTIVE_ID);
                if (!id || !win.WX_DB || typeof win.WX_DB.getApiChat !== 'function') return [];
                const apiChat = await win.WX_DB.getApiChat(id);
                if (!apiChat || !apiChat.messages || !apiChat.messages.length) return [];
                const hist = (win.WX_SUMMARY && win.WX_SUMMARY.recentWindow)
                    ? win.WX_SUMMARY.recentWindow(apiChat) : apiChat.messages;
                let stNow = null;
                try { const S = win.OS_MC_STATUS; if (S && S.load) { const st = await S.load(); stNow = (st && st.date) || null; } } catch (e) {}
                const name = userName || this.getGlobalUserName();
                const _sp = _wxPendingSplit(hist);
                return _wxPendingMessages(_sp.pending, apiChat, name, stNow, opts && opts.lead, hist[_sp.pastEnd]);
            } catch (e) { console.warn('[OS_API] 這一輪要回哪幾則：組裝失敗（不影響送出）', e); return []; }
        },

        buildContext: async function(userMessage, promptKey = 'wx_chat_system', opts) {
            console.log(`[OS_API.buildContext] 目標路由: ${promptKey} | 模式: ${this.isStandalone() ? '獨立' : 'ST'}`);

            if (this.isStandalone()) {
                return this._buildStandaloneContext(userMessage, promptKey, opts);
            }

            let ctx = { char: {}, user: {}, lore: "", history: [] };
            if (win.OS_TAVERN_BRIDGE && typeof win.OS_TAVERN_BRIDGE.getApiContext === 'function') {
                try { ctx = await win.OS_TAVERN_BRIDGE.getApiContext(); } catch (e) { console.error(e); }
            }
            // 🧳 這間被隔離就把「這本」的東西拿掉（他們倆自己的對話記錄在後面，不受影響）
            const _iso = _wxIsolate(promptKey);
            if (_iso.lore) { ctx.lore = ''; console.log('[OS_API] 這間隔離：不吃當前世界書'); }
            if (_iso.story) { ctx.history = []; console.log('[OS_API] 這間隔離：不吃當前劇情'); }

            let userName = this.getGlobalUserName(); 
            let userDesc = "";

            const userModule = win.OS_USER || win.WX_USER;
            if (userModule && typeof userModule.getInfo === 'function') {
                const uInfo = userModule.getInfo();
                if (uInfo.desc) userDesc = uInfo.desc;
            }
            let charName = ctx.char.name || "AI";
            let _wxIsGroup = null;   // 這一間是不是群：分私聊／群聊的提示詞包靠它挑；不知道就 null＝都給
            // {{char}} 用「實際在聊的那個聯絡人」名字（群像卡尤其重要：一張卡很多角色，聯絡人靠世界書條目設人設）
            try {
                const _activeId = win.wxApp && win.wxApp.GLOBAL_ACTIVE_ID;
                if (_activeId && win.WX_DB && typeof win.WX_DB.getApiChat === 'function') {
                    const _ac = await win.WX_DB.getApiChat(_activeId);
                    if (_ac) _wxIsGroup = !!_ac.isGroup;
                    if (_ac && !_ac.isGroup && _ac.name) charName = _ac.name;
                }
            } catch (e) {}

            let sysPrompt = "";
            let cotPrompt = "";

            const NO_COT_ROUTES = ['iris_chat', 'cheshire_chat'];   // 📞 通話「保留」CoT：AI 靠它讀世界書情感/規範條目想怎麼回；思考關進 <thinking> 由字幕端剝掉

            if (win.OS_PROMPTS) {
                if (promptKey) sysPrompt = win.OS_PROMPTS.get(promptKey, { wxGroup: _wxIsGroup });
                if (!NO_COT_ROUTES.includes(promptKey)) cotPrompt = win.OS_PROMPTS.get('universal_cot');
            }

            // 🔑 解析巨集：模板裡的 {{char}}/{{user}} 走直連 API「不會」被酒館替換 → 自己換成真名。
            //    否則 AI 拿到字面「{{user}}」只能亂猜，加上劇情歷史滿是 MC（${userName}）→ 把使用者當成別的角色。
            const _resolveMacros = (s) => String(s == null ? '' : s).split('{{char}}').join(charName).split('{{user}}').join(userName);
            sysPrompt = _resolveMacros(sysPrompt);
            cotPrompt = _resolveMacros(cotPrompt);

            if (!sysPrompt && promptKey === 'wx_chat_system') {
                sysPrompt = `You are ${charName}. Chat with ${userName}.`;
            }

            const apiMessages = [];

            if (cotPrompt) apiMessages.push({ role: "system", content: `### \n${cotPrompt}` });
            if (sysPrompt) apiMessages.push({ role: "system", content: `### Instruction\n${sysPrompt}` });

            let contextBlock = "";
            // 🚫 大廳(iris/cheshire)完全自足：不吃「當前正在玩的卡」的 persona/角色卡/世界書，避免跨卡污染
            //    （否則你在玩東京現代卡時，古風大廳 NPC 會吃到「MC 住東京」）。訪客身分/人設/世界觀由 buildNpcPrompt·buildSysPrompt 自己給。
            const NO_CARD_ROUTES = ['iris_chat', 'cheshire_chat'];
            if (!NO_CARD_ROUTES.includes(promptKey)) {
                if (userDesc || userName !== "User") contextBlock += `[User Persona — ${userName}]:\n${userDesc || '(玩家本人)'}\n⚠️ ${userName} 就是正在跟你聊天的真實使用者本人；你回覆與稱呼的對象永遠是 ${userName}，絕對不要把他當成劇情裡的其他角色或 NPC。\n\n`;
                // 微信暱稱：微信裡別人看到的是暱稱，不是人設真名。
                //   兩個不一樣的時候要講清楚是同一個人，不然 AI 會把 [暱稱] 當成劇情裡另一個角色。
                if (promptKey === 'wx_chat_system') {
                    const _nk = _wxNickNote(userName);   // 共用（獨立版同一支）
                    if (_nk) contextBlock += _nk + '\n\n';
                }
                if (ctx.char.description) contextBlock += `[Character Description]:\n${ctx.char.description}\n\n`;
                if (ctx.char.personality) contextBlock += `[Personality]:\n${ctx.char.personality}\n\n`;
                if (ctx.char.scenario) contextBlock += `[Scenario]:\n${ctx.char.scenario}\n\n`;
                if (ctx.lore) contextBlock += `[World Info]:\n${ctx.lore}\n\n`;
            }
            
            if (contextBlock) {
                apiMessages.push({ role: "system", content: contextBlock });
            }

            // 劇情長期記憶：APP 走 OS_API.chat、不發 GENERATION_STARTED → 吃不到 os_summary_inject 的自動注入；
            //   總結後舊樓又被自動隱藏(橋接 getApiContext 濾掉隱藏)→ 對被總結的舊劇情整段失憶。
            //   這裡補上酒館大總結壓縮版(getCurrentInjectionPayload，與正文同一份輕量版)，讓 APP 也共享長期記憶。
            //   ⚠️ 只給「劇情類 APP」路由：工具型呼叫(煉丹 general_assistant、UI 生成…)不該背劇情總結。關閉：localStorage sp_app_inject_summary='0'。
            const _SUMMARY_ROUTES = new Set(['wx_chat_system', 'call_voice_system', 'wb_world_gen', 'wb_world_continue']);   // 大廳(iris/cheshire)移除：NPC 靠自己的一對一記憶，不吃當前卡大總結(跨卡污染)
            try {
                if (!_iso.story && _SUMMARY_ROUTES.has(promptKey) && localStorage.getItem('sp_app_inject_summary') !== '0' && win.OS_STORY_TOOLS?.getCurrentInjectionPayload) {
                    const _sum = await win.OS_STORY_TOOLS.getCurrentInjectionPayload();
                    if (_sum && _sum.trim()) {
                        apiMessages.push({ role: "system", content: `[劇情總結 — 至今為止的劇情長期記憶，延續勿矛盾]\n${_sum}` });
                        console.log(`[OS_API.buildContext] 注入大總結壓縮版 ${_sum.length} 字 (route: ${promptKey})`);
                    }
                }
            } catch (e) { console.warn('[OS_API.buildContext] 大總結注入失敗:', e); }

            // 🖼 換頭像（權限關著就一個字都不提）、約定、改名改簽名、它記得我頭像的樣子（共用 _wxAbilityBlocks，獨立版同一支）
            if (promptKey === 'wx_chat_system') {
                _wxAbilityBlocks((win.wxApp && win.wxApp.GLOBAL_ACTIVE_ID) || '').forEach(m => apiMessages.push(m));
            }

            if ((promptKey === 'wx_chat_system' || promptKey === 'call_voice_system') && win.WX_DB && typeof win.WX_DB.getApiChat === 'function') {
                try {
                    const currentChatId = win.wxApp && win.wxApp.GLOBAL_ACTIVE_ID;
                    if (currentChatId) {
                        const apiChat = await win.WX_DB.getApiChat(currentChatId);
                        if (apiChat && !apiChat.isGroup) {
                            // 🚨 跟手機版同一份（chatNoteOf）：自己打的那段＋世界書挑的那條，兩邊都有才接起來。
                            //    以前這裡自己另寫一份：不讀新增聯絡人時存的舊欄位 persona，條目讀不到時同一段還送兩次，
                            //    uid 又用嚴格比對（存的字串 vs 酒館的數字）永遠對不上
                            let personaText = '';
                            try { personaText = await win.OS_API.chatNoteOf(apiChat); } catch (e) {}
                            if (personaText) apiMessages.push({ role: "system", content: `[Character Persona (Private Chat)]:\n${personaText}\n\n` });
                            // 📒 你們的記事本：每輪只給目錄（見 wx_notebook.js brief）；通話只給目錄、不教怎麼寫
                            try {
                                const _nb = win.WX_NOTEBOOK;
                                if (_nb && _nb.brief) {
                                    const _nbt = await _nb.brief(currentChatId, { call: promptKey === 'call_voice_system' });
                                    if (_nbt) apiMessages.push({ role: "system", content: _nbt });
                                }
                            } catch (e) { console.warn('[OS_API] 記事本目錄組裝失敗（不影響送出）', e); }
                            // 🫂 朋友圈：它看得到的最近幾則＋怎麼發文按讚留言（見 wx_moments.js brief）；通話不給
                            if (promptKey !== 'call_voice_system') {
                                try {
                                    const _mo = win.WX_MOMENTS;
                                    if (_mo && _mo.brief) {
                                        const _mot = await _mo.brief(currentChatId);
                                        if (_mot) apiMessages.push({ role: "system", content: _mot });
                                    }
                                } catch (e) { console.warn('[OS_API] 朋友圈組裝失敗（不影響送出）', e); }
                            }
                        } else if (apiChat && apiChat.isGroup) {
                            let groupNoteText = '';
                            if (apiChat.groupNoteFromLorebook && win.TavernHelper) {
                                try {
                                    const currentLorebook = win.TavernHelper.getCurrentCharPrimaryLorebook();
                                    if (currentLorebook) {
                                        const entries = await win.TavernHelper.getLorebookEntries(currentLorebook);
                                        const selectedEntry = entries.find(e => e.uid === apiChat.groupNoteFromLorebook);
                                        if (selectedEntry && selectedEntry.content) groupNoteText = selectedEntry.content;
                                    }
                                } catch (e) {}
                            }
                            if (!groupNoteText && apiChat.groupNoteCustom) groupNoteText = apiChat.groupNoteCustom;
                            if (apiChat.groupNoteCustom && apiChat.groupNoteFromLorebook) groupNoteText = `${apiChat.groupNoteCustom}\n\n---\n\n${groupNoteText}`;
                            
                            if (groupNoteText) apiMessages.push({ role: "system", content: `[Group Note]:\n${groupNoteText}\n\n` });
                        }
                        if (promptKey === 'wx_chat_system') {
                            const _stk = _wxStickerLibBlock(apiChat);   // 共用（獨立版同一支）
                            if (_stk) apiMessages.push({ role: "system", content: _stk });
                        }
                    }
                } catch (e) { console.warn('讀取聊天設置失敗:', e); }
            }

            const NO_HISTORY_ROUTES = ['iris_chat', 'cheshire_chat', 'general_assistant'];   // general_assistant=煉丹/規則/卡片匯入/qb 等工具型生成→不需劇情歷史(角色卡+世界書仍保留給主題化)
            // 大廳可選：打開「大廳 NPC 看你當前劇情」→ 讓 iris/cheshire 破例吃當前卡劇情歷史(跨書吐槽的趣味;預設關)
            const _lobbySeeStory = (promptKey === 'iris_chat' || promptKey === 'cheshire_chat') && localStorage.getItem('lobby_npc_see_current_story') === '1';
            if ((!NO_HISTORY_ROUTES.includes(promptKey) || _lobbySeeStory) && ctx.history && ctx.history.length > 0) {
                let realityText = "### Reality Context (Story History)\nThis is the background story. Use this ONLY for context. DO NOT reply to the story directly. Stick to the APP FORMAT.\n\n";
                ctx.history.forEach(m => {
                    const isUser = m.is_user || m.isMe;
                    const speaker = isUser ? userName : charName;
                    const text = stripVnTags(m.message || m.mes || m.content || "");
                    if (text) realityText += `[${speaker}]: ${text}\n`;
                });
                apiMessages.push({ role: "system", content: realityText });
            }

            // 🧭 AVS 當背景給手機聊天與通話用（唯讀）。
            //   為什麼要：正文有寫「剛吃完牛肉麵、手上拿著誰的衣服」，但「這個角色現在對主角是什麼態度」
            //   是數值、不會寫在正文裡——沒有它，模型只能靠上下文猜語氣，同一個人一下熱情一下冷淡。
            //   為什麼整包：實測整包 1599 字（角色狀態 1359／劇情目標 89／當前場景 63／持有物品 41／暗流 2），
            //   相對於這條路一次送三萬字只佔 5%，切開反而容易切錯人。角色狀態哪天長大了再說。
            //   🚨唯讀：這裡只給它看，不要求回報，也明令不准把數字或欄位名寫進訊息——
            //   一寫出來就是原始格式跑到畫面上。
            //   🧳 這間隔離了「不吃這本的劇情」就不給：AVS 是這本故事此刻的狀態（10-04 修：隔離全關時以前還是帶了 AVS 注入）。
            if ((promptKey === 'wx_chat_system' || promptKey === 'call_voice_system') && !_iso.story) {
                const _avsBg = _wxAvsBackground();   // 共用（獨立版同一支），說明見那支
                if (_avsBg) {
                    apiMessages.push({ role: 'system', content: _avsBg });
                    console.log('[OS_API.buildContext] 附上 AVS 背景 ' + _avsBg.length + ' 字');
                }
            }

            if ((promptKey === 'wx_chat_system' || promptKey === 'call_voice_system') && win.WX_DB && typeof win.WX_DB.getApiChat === 'function') {
                 try {
                    const currentChatId = win.wxApp && win.wxApp.GLOBAL_ACTIVE_ID;
                    if (currentChatId) {
                        const apiChat = await win.WX_DB.getApiChat(currentChatId);
                        // 🧭 這一間是誰、還能傳到哪幾間：以前在這裡（歷史最前面）講，現在搬到整包最後面，見 _wxRoomsNoteLate
                        if (apiChat && apiChat.messages) {
                            // 🚨 分隔（通話開始／結束／未接聽）不是誰講的話。以前它們被當成 assistant，
                            //    模型會讀到自己說「通話開始 · 9/10」；更糟的是整串歷史完全沒有時間標記，
                            //    它把上一通當成剛剛才發生 —— 前天借了車、途中就還了，隔兩天再打去，
                            //    它還在接著問那台車要不要再去別家吃晚飯。
                            //    這裡把分隔轉成 system 旁註（不是對話，模型也不會模仿成輸出格式），
                            //    並且用故事時鐘標出那通是哪一天、距今幾天。拿不到故事日期就只寫「之前」。
                            let _stNow = null;
                            try { const S = win.OS_MC_STATUS; if (S && S.load) { const _st = await S.load(); _stNow = (_st && _st.date) || null; } } catch (e) {}
                            const _noteOf = (msg) => _wxSysNote(msg, _stNow);   // 共用（獨立版同一支），寫法見那支
                            // 📒 聊天室長期記憶：早前的訊息壓成一段摘要先注入，原文只帶最近幾則。
                            //    以前這裡是整串 apiChat.messages 全帶——一則都沒切，聊久了又貴又慢，
                            //    真正要緊的事會被埋在幾百則寒暄裡。（可調的「每群聊消息數」管的是關聯群聊，不是這裡。）
                            //    🚨 切窗口一律走 WX_SUMMARY.recentWindow：它只認「最後 N 則」、不吃已摘要指標，
                            //    所以使用者從中間刪過訊息也不可能把「還沒摘要過的」一起跳掉。
                            try {
                                const _sumTxt = win.WX_SUMMARY?.injectionText?.(apiChat);
                                if (_sumTxt) {
                                    apiMessages.push({ role: 'system', content: _sumTxt });
                                    console.log('[OS_API.buildContext] 附上聊天室長期記憶 ' + _sumTxt.length + ' 字');
                                }
                            } catch (e) { console.warn('[OS_API.buildContext] 聊天室記憶注入失敗（不影響送出）:', e); }
                            let _histMsgs = (win.WX_SUMMARY && win.WX_SUMMARY.recentWindow)
                                ? win.WX_SUMMARY.recentWindow(apiChat) : apiChat.messages;
                            // 🎯 她剛傳、他還沒回的那幾則從歷史裡拿出來，由呼叫端排在整包最後面
                            //    （見 _wxPendingSplit／OS_API.wxPendingTurn）。歷史到此為止＝全都是他回過的。
                            //    通話不切：電話是即時的，有自己的「這一通從這裡開始」分隔。
                            if (promptKey === 'wx_chat_system') {
                                const _sp = _wxPendingSplit(_histMsgs);
                                if (_sp.pending.length) _histMsgs = _histMsgs.slice(0, _sp.pastEnd + 1);
                            }
                            const _tAware = _wxTimeAware(apiChat);   // ⏰ 這一間有沒有開時間感知（聊天設置）
                            const rawPhoneMsgs = [];
                            // 📞 這一通已經接通：「以上是以前」那句放在這一通開始的地方，不是放在最後
                            const _curCallAt = (promptKey === 'call_voice_system') ? _openCallAt(_histMsgs, apiChat.messages) : -1;
                            const _lastAi = _wxLastAiIdx(_histMsgs);   // 🌐 這一則留翻譯，其他的剝掉
                            _histMsgs.forEach((msg, _i) => {
                                if (_i === _curCallAt) {
                                    rawPhoneMsgs.push({ role: 'system', content: _CALL_NOW_NOTE, _source: 'phone' });
                                    if (msg && msg._callStart) return;   // 這一通的「通話開始」就是上面那句，不再寫成「之前的一通電話」
                                }
                                if (!msg) return;
                                // 🚫 對方把她刪了之後她還在打的那幾則：他根本沒收到，不能給他看（連「被對方拒收」那句也是）
                                //    她拉黑他時打的：還在黑名單就不帶，放出來之後帶上並寫旁註（共用 _wxBlockSkip／_wxMeBlockNote）
                                if (_wxBlockSkip(msg, apiChat)) return;
                                { const _bn = _wxMeBlockNote(msg, _histMsgs[_i - 1], userName); if (_bn) rawPhoneMsgs.push({ role: 'system', content: _bn, _source: 'phone' }); }
                                // ⏰ 畫面上的時間分隔是 AI 自己寫的 [Time]，不是誰講的話。以前它掉進下面那格，
                                //    變成「對方說了『下午3:20』」，模型就靠這些自己算出隔了多久（實測被角色說「等一個多小時」）。
                                if (msg.type === 'time') {
                                    if (_tAware) { const _t = String(msg.content || '').trim(); if (_t) rawPhoneMsgs.push({ role: 'system', _source: 'phone', content: '（' + _t + '）' }); }
                                    return;
                                }
                                // ⏰ 隔得夠久標一句（只在這一間開了時間感知時）
                                if (_tAware) { const _g = _wxGapNote(_histMsgs[_i - 1], msg); if (_g) rawPhoneMsgs.push({ role: 'system', _source: 'phone', content: _g }); }
                                if (msg.type === 'system') {
                                    const _note = _noteOf(msg);
                                    if (_note) rawPhoneMsgs.push({ role: 'system', content: _note, _source: 'phone' });
                                    return;
                                }
                                // ↩ 撤回的：寫成旁註（看過沒看過見 _recallNote），不當成誰講的話
                                if (msg.recalled) {
                                    const _rn = _recallNote(msg, _histMsgs, _i, userName);
                                    if (_rn) rawPhoneMsgs.push({ role: 'system', content: _rn, _source: 'phone' });
                                    return;
                                }
                                // 📞 通話餵乾淨口語(content)，不帶 [Chat:|With:][名] 標頭的 raw → 免 AI 學歷史去用聊天格式
                                let _hc = (promptKey === 'call_voice_system') ? (msg.content || "") : _wxStripHeads(msg.raw || msg.content || "");
                                // 📷 她從相簿傳的照片在訊息裡只是圖庫編號 → 換成它看過寫下的那句（沒看過就只說是照片）
                                try { const _pt = win.wxApp && win.wxApp.photoContextText; if (_pt) _hc = _pt(msg, _hc); } catch (e) {}
                                // 🧾 紅包／轉帳／禮物的單號不給它看：看得到就會照抄，抄到同一個號碼兩張卡會黏在一起
                                try { const _sc = win.wxApp && win.wxApp.stripCardIds; if (_sc) _hc = _sc(_hc); } catch (e) {}
                                _hc = _wxNoTl(_hc, msg, _i, _lastAi);   // 🌐 外語的翻譯不送回去
                                rawPhoneMsgs.push({
                                    role: msg.isMe ? 'user' : 'assistant',
                                    content: _hc,
                                    _source: 'phone',
                                    _chatKey: currentChatId   // 同一間連續幾則合成一段（標頭拿掉了，不能再靠 [Chat:] 認）
                                });
                            });
                            const mergedPhoneMsgs = smartMergeMessages(rawPhoneMsgs);
                            mergedPhoneMsgs.forEach(msg => {
                                let content = sanitizeContent(msg.content);
                                if (content) apiMessages.push({ role: msg.role, content: content });
                            });
                            // 收尾：講清楚上面全是過去的事，這一通／這一則是新的
                            //    這一通已經接通的話，那句已經放在這一通開始的地方了，這裡不再補
                            if (rawPhoneMsgs.length && _curCallAt < 0) {
                                apiMessages.push({ role: 'system', content: (promptKey === 'call_voice_system')
                                    ? (_tAware ? _CALL_PAST_NOTE : _CALL_PAST_NOTE_NOTIME)
                                    : _wxPastNote(_tAware) });
                            }
                        }
                        
                        // 🔗 記憶關聯：私聊勾了群聊、群聊勾了私聊，帶那幾間最近的訊息（同獨立版，共用 _wxLinkedMemory）
                        try {
                            const _lmTxt = await _wxLinkedMemory(apiChat, userName, (id) => win.WX_DB.getApiChat(id));
                            if (_lmTxt) apiMessages.push({ role: 'system', content: _lmTxt });
                        } catch (e) { console.warn('[OS_API.buildContext] 記憶關聯注入失敗（不影響送出）:', e); }
                    }
                } catch (e) { console.error("Chat history load error", e); }
            }

            try {
                // 🚫 大廳(iris/cheshire)自足：不吃「當前正在玩的卡」的 AVS 狀態變數，避免跨卡污染（與獨立模式守衛一致）
                //   手機聊天與通話不走這段：上面已經給過「背景參考」那份（附了別把欄位名寫進訊息），
                //   以前兩份都給＝同一包送兩次，而且這份不看隔離。
                const avsState = _avsRead();
                if (!NO_CARD_ROUTES.includes(promptKey) && promptKey !== 'wx_chat_system' && promptKey !== 'call_voice_system'
                    && Object.keys(avsState).length > 0) {
                    apiMessages.push({ role: "system", content: `[SYSTEM: Current Dynamic Variables (AVS)]\n${JSON.stringify(avsState)}` });
                }
            } catch(e) {}

            // 🧭 這一間是誰、還能傳到哪幾間 → 貼在整包最後面（她剛說的那幾則之前）。
            //    以前放在歷史最前面：中間隔著世界書、記憶、幾十則歷史，代號早被各種背景裡的同類編號沖掉，
            //    模型抄別的。所以要它黏在最底部、離要寫的地方最近，世界背景才擾亂不到。
            await _wxRoomsNoteLate(apiMessages, promptKey);
            if (userMessage) {
                let finalUserMsg = userMessage;
                if (promptKey.includes('wb_')) {
                    finalUserMsg += `\n\n[SYSTEM FORCE COMMAND]\nOutput the defined TAGS ONLY. No conversational filler. No "Here is the post". No markdown code blocks.\nStart immediately with [wb_post] or [wb_reply].`;
                } else if (promptKey === 'wx_chat_system') {
                    // 是哪一間已經在前面講過（_wxRoomsNote），這裡不再每則接 [Chat:]/[With:] 標頭——模型看到就會每句照抄
                    const _inRoom = !!(win.wxApp && win.wxApp.GLOBAL_ACTIVE_ID);
                    finalUserMsg = _inRoom ? `[${userName}] ${userMessage}` : userMessage;
                }
                apiMessages.push({ role: "user", content: finalUserMsg });
            }

            return apiMessages;
        },

        // --- 4.5 獨立模式：劇情正文當背景（酒館那條路的 ### Reality Context 對應物）---
        //   資料源是 OS_DB 章節（by storyId），不是聊天樓；保留幾章全文走全系統唯一那格 ctxChapters
        //   （N＝最近 N 章全文、0＝全部只讀摘要、null＝全送），更舊的縮成摘要，跟劇情面板同一套。
        // 應用與組件叫模型時，任務指令前面接的背景。酒館版 app_runtime 自己從酒館拿（角色卡、最近二十則、角色世界書、大總結）；
        //   PWA 沒有酒館，以前一個字都沒接 → 模型只看到「前置指令＋一段任務」，同一份提示、同一個模型在酒館能出、在 PWA 直接道歉。
        //   這裡照酒館那份的四塊，從 PWA 自己的來源拿：人設、世界書（同樣截 4000）、大總結、最近劇情（跟劇情面板同一套截法）。
        //   酒館裡回空字串，app_runtime 那邊自己拿的不動。
        appContextBlock: async function () {
            if (!this.isStandalone()) return '';
            let ctx = '';
            try {
                const p = (win.OS_PERSONA && win.OS_PERSONA.getCurrent) ? (win.OS_PERSONA.getCurrent() || {}) : {};
                const n = String(p.name || '').trim(), d = String(p.description || p.desc || '').trim();
                if (n || d) ctx += '【主角】' + n + '\n' + d + '\n\n';
            } catch (e) {}
            try {
                if (win.OS_WORLDBOOK && win.OS_WORLDBOOK.getEnabledContext) {
                    let lore = String((await win.OS_WORLDBOOK.getEnabledContext('')) || '');
                    if (lore.length > 4000) lore = lore.slice(0, 4000);
                    if (lore.trim()) ctx += '【世界設定】\n' + lore + '\n\n';
                }
            } catch (e) {}
            try {
                if (win.OS_STORY_TOOLS && win.OS_STORY_TOOLS.getCurrentInjectionPayload && localStorage.getItem('sp_app_inject_summary') !== '0') {
                    const sm = await win.OS_STORY_TOOLS.getCurrentInjectionPayload();
                    if (sm && String(sm).trim()) ctx += '【劇情總結(至今為止的長期記憶，延續勿矛盾)】\n' + String(sm).trim() + '\n\n';
                }
            } catch (e) {}
            try {
                const st = await this._buildStoryReality(this.getGlobalUserName());
                if (st && String(st).trim()) ctx += '【最近劇情】\n' + String(st).trim() + '\n\n';
            } catch (e) {}
            return ctx;
        },
        _buildStoryReality: async function(userName) {
            if (!win.OS_DB?.getAllVnChapters) return '';
            const _sid = (win.OS_AVS_ADAPTER?.getStoryId?.()) || localStorage.getItem('vn_current_story_id') || '';
            const _all = await win.OS_DB.getAllVnChapters();
            const _ch = (_sid ? _all.filter(c => c.storyId === _sid) : _all.filter(c => !c.storyId)).reverse();   // 舊→新
            if (!_ch.length) return '';

            const _keepN = win.OS_APP_CTX_MSGS ? win.OS_APP_CTX_MSGS() : 5;
            const _lines = [];
            _ch.forEach((c, idx) => {
                let _t = String(c.content || '');
                if (!_t) return;
                _t = _t.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');   // 先剝 CoT：思考區提到 <content> 會從 CoT 開抓
                const _recent = (_keepN === null) || (idx >= _ch.length - _keepN);
                if (!_recent) {
                    // 摘要標記可能被改成別家 preset 的 → 走 VN_READER 那份唯一真相
                    _t = (win.VN_READER?.sumExtract?.(_t) || '').trim();
                } else {
                    const _m = _t.match(/<content>([\s\S]*?)<\/content>/i);
                    if (_m) _t = _m[1];
                    _t = (win.VN_READER?.sumStrip ? win.VN_READER.sumStrip(_t) : _t.replace(/<summary>[\s\S]*?<\/summary>/gi, '')).trim();
                }
                _t = stripVnTags(_t);
                if (!_t) return;
                if (c.request) _lines.push(`[${userName}]: ${String(c.request).trim()}`);
                _lines.push(`[劇情]: ${_t}`);
            });
            if (!_lines.length) return '';
            console.log(`[OS_API standalone] 注入劇情正文 ${_ch.length} 章（最近 ${_keepN === null ? '全部' : _keepN} 章全文）`);
            return '### Reality Context (Story History)\nThis is the background story. Use this ONLY for context. DO NOT reply to the story directly. Stick to the APP FORMAT.\n\n'
                 + _lines.join('\n');
        },

        // --- 5. 獨立模式 Context Builder (精準掃描引擎) ---
        _buildStandaloneContext: async function(userMessage, promptKey, opts) {
            // plain：應用與組件借用「正文那一包」（前置指令、預設包條目、人設、世界書、大總結、歷史全部一樣），
            //   只拿掉 VN 格式協議與 VN 指令那幾段，任務就是最後那則 user。要的就是應用吃到跟正文一模一樣的東西。
            const _plain = !!(opts && opts.plain);
            const NO_COT_ROUTES = ['iris_chat', 'cheshire_chat'];   // 📞 通話「保留」CoT：AI 靠它讀世界書情感/規範條目想怎麼回；思考關進 <thinking> 由字幕端剝掉

            const apiMessages = [];

            let userName = this.getGlobalUserName();
            let userDesc = '';
            try {
                const persona = win.OS_PERSONA?.getCurrent?.() || {};
                if (persona.description || persona.desc) userDesc = persona.description || persona.desc;
            } catch(e) {}

            let sysPrompt = '', cotPrompt = '';
            if (win.OS_PROMPTS) {
                sysPrompt  = win.OS_PROMPTS.get(promptKey) || '';
                if (!NO_COT_ROUTES.includes(promptKey)) cotPrompt = win.OS_PROMPTS.get('universal_cot') || '';
            }

            // 📞 通話跟那間微信是同一個人：人設設置、聊天記錄都要一起給。
            //   以前這裡只認 wx_chat_system，PWA 上打電話過去，接起來的是一個不知道自己是誰、
            //   也不記得剛剛聊過什麼的人（人設寫明是系統助手，電話裡它還是當使用者在胡言亂語）。
            //   酒館那條路本來就兩個都認。
            const _isWxRoute = (promptKey === 'wx_chat_system' || promptKey === 'call_voice_system');
            const _isCall = (promptKey === 'call_voice_system');
            let charPersona = '';
            let _groupNote = '';
            let _wxChat = null;   // 這一間：記憶體那份優先；從電話 app 直接打、微信還沒開過就讀存檔
            if (_isWxRoute && win.wxApp?.GLOBAL_ACTIVE_ID) {
                try {
                    const _cid = win.wxApp.GLOBAL_ACTIVE_ID;
                    const _mem = win.wxApp.GLOBAL_CHATS?.[_cid] || null;
                    const _saved = win.WX_DB?.getApiChat ? await win.WX_DB.getApiChat(_cid) : null;
                    _wxChat = _mem || _saved;
                    // 人設／群聊備註：自己打的那段＋從世界書挑的那條（同酒館版；以前 PWA 只讀自己打的，挑的條目從來沒送）
                    const _notesOf = async (c) => {
                        if (!c) return { persona: '', group: '' };
                        if (c.isGroup) {
                            const lore = c.groupNoteFromLorebook ? await _wxLoreEntryText(c.groupNoteFromLorebook) : '';
                            return { persona: '', group: _wxJoinNote(c.groupNoteCustom, lore) };
                        }
                        const custom = c.personaCustom || (!c.personaFromLorebook ? (c.persona || '') : '');
                        const lore = c.personaFromLorebook ? await _wxLoreEntryText(c.personaFromLorebook, c.personaLoreBook) : '';
                        return { persona: _wxJoinNote(custom, lore), group: '' };
                    };
                    let _n = await _notesOf(_mem);
                    if (!_n.persona && !_n.group && _saved && _saved !== _mem) _n = await _notesOf(_saved);
                    charPersona = _n.persona;
                    _groupNote = _n.group;
                } catch(e) {}
            }
            // 🎮 模擬市民模式（os_sims.js）：這間是遊戲裡的市民 → 跟遊戲外的小程式要他的設定、記憶、遊戲現況，
            //   「我」換成現在操作的那位市民。拿不到就照常聊（不擋送出），只是這一輪他不知道遊戲裡的事。
            let _simsBlock = '';
            if (_isWxRoute && _wxChat && win.OS_SIMS && win.OS_SIMS.active && win.OS_SIMS.isSimsChat(_wxChat)) {
                try { _simsBlock = await win.OS_SIMS.contextFor(_wxChat); }
                catch (e) { console.warn('[OS_API standalone] 模擬市民情境拿不到（照常聊）:', e); }
                const _simMe = win.OS_SIMS.meName();
                if (_simMe) { userName = _simMe; userDesc = ''; }
            }
            // 🔑 {{char}}/{{user}} 換成真名（同酒館版）：直連 API 沒有人替它換，以前 PWA 送出去的就是字面上的 {{char}}
            if (_isWxRoute) {
                const _charName = (_wxChat && !_wxChat.isGroup && _wxChat.name) ? _wxChat.name : (_wxChat && _wxChat.isGroup ? '群裡的角色' : 'AI');
                // 這一間是不是群現在才知道 → 重拿一次系統提示，分私聊／群聊的包才挑得對
                if (_wxChat && win.OS_PROMPTS) sysPrompt = win.OS_PROMPTS.get(promptKey, { wxGroup: !!_wxChat.isGroup }) || '';
                sysPrompt = _wxResolveMacros(sysPrompt, _charName, userName);
                cotPrompt = _wxResolveMacros(cotPrompt, _charName, userName);
            }

            // 開場指令參與世界書關鍵字比對，不佔玩家發言或歷史。
            let scanText = opts?.lineDirective || userMessage || '';

            if (_isWxRoute && win.wxApp?.GLOBAL_ACTIVE_ID && win.WX_DB?.getApiChat) {
                try {
                    const chat = await win.WX_DB.getApiChat(win.wxApp.GLOBAL_ACTIVE_ID);
                    if (chat?.messages?.length) {
                        scanText += " " + chat.messages.slice(-5).map(m => {
                            let text = m.raw || m.content || "";
                            // 🔥 V3.24: 一併剔除 vars_analyze 以避免影響掃描
                            text = text.replace(/<(think(?:ing)?|vars_analyze)>[\s\S]*?<\/\1>/gi, '');
                            const match = text.match(/<content>([\s\S]*?)<\/content>/i);
                            if (match) text = match[1];
                            return text;
                        }).join(" ");
                    }
                } catch(e) {}
            } else if (promptKey === 'vn_story' && win.OS_DB?.getAllVnChapters) {
                try {
                    const chapters = await win.OS_DB.getAllVnChapters();
                    const currentStoryId = localStorage.getItem('vn_current_story_id') || '';
                    const storyChapters = currentStoryId ? chapters.filter(ch => ch.storyId === currentStoryId) : chapters.filter(ch => !ch.storyId);
                    
                    scanText += " " + storyChapters.slice(-3).map(ch => {
                        let req = ch.request || "";
                        let text = ch.content || "";
                        // 🔥 V3.24: 一併剔除 vars_analyze 以避免影響掃描
                        text = text.replace(/<(think(?:ing)?|vars_analyze)>[\s\S]*?<\/\1>/gi, '');
                        const match = text.match(/<content>([\s\S]*?)<\/content>/i);
                        if (match) text = match[1];
                        return req + " " + text;
                    }).join(" ");
                    
                    // 這裡原本還會去讀生成面板那兩個輸入框補進掃描文字 ——
                    //   但 scanText 的第一行就是 userMessage，而 userMessage 正是那個框裡的內容，
                    //   等於同一段話被算了兩次。面板已移除，這段連同重複一起拿掉。
                } catch(e) {}
            }

            const _iso = _wxIsolate(promptKey);   // 🧳 這間有沒有被隔離（手機聊天才認）
            let lore = '';
            // 世界書拆成兩半：_lorePre＝沒設深度的（VN 的「世界書」那一格用），
            //   _loreDepths＝設了深度的 [{depth,text}]，等一下插進對話歷史「倒數第 N 則之前」。
            //   lore 本身維持「全部」不變 —— 手機 app／大廳那些沒有深度概念的路徑照舊整包拿。
            let _lorePre = '';
            let _loreDepths = [];
            // 🌌 內建世界書（os_builtin_lore.js）：每本藏書都帶「視差」那份，藏書裡的「奧瑞亞」再多帶奧瑞亞那份。
            //   不佔書包、朋友不用匯入；排在書包前面（書包是這本書自己的設定，離生成點近一點）
            let _wid = '';
            try { _wid = localStorage.getItem('vn_current_world_id') || ''; } catch (e) {}
            let _builtinLore = '';
            try { _builtinLore = win.OS_BUILTIN_LORE?.forBook?.(_wid, scanText) || ''; } catch (e) { console.warn('[OS_API standalone] 內建世界書載入失敗:', e); }
            // 🌌 世界門：這段故事從愛麗絲那裡 DIVE 進了哪個世界，就常駐帶那個世界的檔案（酒館是【奧瑞亞-視差】裡亮著的那條）
            try {
                const _wgLore = await win.OS_WORLDGATE?.pwaWorldLore?.();
                if (_wgLore) _builtinLore = _builtinLore ? _builtinLore + '\n\n---\n\n' + _wgLore : _wgLore;
            } catch (e) { console.warn('[OS_API standalone] 世界門的世界檔案載入失敗:', e); }
            const _isAureliaBook = !!win.OS_BUILTIN_LORE?.isAureliaBook?.(_wid);
            try {
                // 常駐書包(每本都用) ∪ 這本藏書自己掛的 —— 前者是酒館「全域世界書」的對應物，
                //   格式協議/BGM/音效清單那種跨故事的同一份放在那裡，不必每開一本新書重掛一次。
                let _activePacks = null;
                if (win.OS_WORLDBOOK?.getActivePacks) {
                    _activePacks = win.OS_WORLDBOOK.getActivePacks();
                } else {
                    const _rawPacks = localStorage.getItem('vn_active_wb_packs');
                    _activePacks = _rawPacks ? JSON.parse(_rawPacks) : null;
                }
                if (_activePacks && _activePacks.length && win.OS_WORLDBOOK?.getContextParts) {
                    // 分堆版：沒設深度的照舊進「世界書」那一格，設了深度的等一下插進對話歷史裡
                    const _parts = await win.OS_WORLDBOOK.getContextParts(_activePacks, scanText);
                    _lorePre = _parts.pre || '';
                    _loreDepths = _parts.depths || [];
                    // 印出這輪命中的條目：世界書「有寫沒進來」是最難查的一類 ——
                    //   規則條目常駐、清單條目靠關鍵字，清單沒被觸發時 prompt 裡就留下
                    //   「只能用以下清單：」後面一片空白，AI 只好自己編，而畫面上完全看不出來。
                    try {
                        const _h = _parts.hits || [];
                        console.log('[OS_API vn_story] 世界書命中 ' + _h.length + ' 條：' +
                            _h.map(x => x.title + (x.depth === null ? '' : '@D' + x.depth)).join('、'));
                    } catch (e) {}
                    lore = [_lorePre].concat((_loreDepths || []).map(d => d.text)).filter(Boolean).join('\n\n---\n\n');
                } else if (_activePacks && _activePacks.length && win.OS_WORLDBOOK?.getContextByPacks) {
                    lore = await win.OS_WORLDBOOK.getContextByPacks(_activePacks, scanText);
                    _lorePre = lore;
                } else if (win.OS_WORLDBOOK?.getEnabledContext && !_isAureliaBook) {
                    // 藏書裡的「奧瑞亞」本來就不掛書包（設定全在內建那份），不走這條退路
                    // 🚨 這條退路濾的是「世界書 app 當下正在看的那本書」，跟你正在玩的故事沒有關係。
                    //    走到這裡代表「這本書沒掛世界書書包」——以前它靜靜地把別本書的設定餵給主模型，
                    //    畫面上完全看不出來（症狀是 AI 一直提到另一個世界的人事物）。現在講清楚。
                    console.warn('[OS_API] ⚠️ 這本故事沒有掛世界書書包 → 退到「世界書 app 目前選的那本」，'
                        + '讀到的很可能不是這個世界的設定。去 藏書→這本書 重新匯入一次角色卡，或在世界書把書包掛上。');
                    lore = await win.OS_WORLDBOOK.getEnabledContext(scanText);
                    _lorePre = lore;
                }
            } catch(e) { console.warn('[OS_API standalone] 世界書載入失敗:', e); }
            if (_builtinLore) {
                lore = lore ? _builtinLore + '\n\n---\n\n' + lore : _builtinLore;
                _lorePre = _lorePre ? _builtinLore + '\n\n---\n\n' + _lorePre : _builtinLore;
            }

            try {
                // 只送在場的人的規則（scanText＝這次輸入＋最近幾章）；角色卡設成「想靠近」的人照送。見 os_avs_rules getActiveContext
                let _leanKeep = [];
                try { _leanKeep = ((await win.OS_STORY_THREADS?.leanList?.()) || {}).near || []; } catch (e) {}
                // 只認這本故事用得到的變數包（綁這本的＋全域的）：不傳的話規則窗口、「想靠近」生的條件規則（worldId 是空的）別本故事也會送
                let _avsPackIds = null;
                try { _avsPackIds = (await win.OS_AVS_RULES?.activePackIds?.()) || null; } catch (e) {}
                const _avsRulesCtx = win.OS_AVS_RULES?.getActiveContext?.(_avsRead(), _avsPackIds, { sceneText: String(scanText || ''), keep: _leanKeep });
                if (_avsRulesCtx) {
                    lore = lore ? lore + '\n\n---\n\n' + _avsRulesCtx : _avsRulesCtx;
                    _lorePre = _lorePre ? _lorePre + '\n\n---\n\n' + _avsRulesCtx : _avsRulesCtx;
                }
            } catch(e) { console.warn('[OS_API standalone] AVS 條件規則載入失敗:', e); }

            // 🪶 VN 指令（os_vn_rules）：跟世界書 @D 那批同一套插法，只給 VN 正文。
            //   接在世界書後面：同一個深度裡排序是穩定的，VN 指令會比世界書條目更貼近生成點。
            if (promptKey === 'vn_story' && !_plain) {
                try {
                    const _vr = win.OS_VN_RULES?.getDepthParts?.() || [];
                    if (_vr.length) _loreDepths = (_loreDepths || []).concat(_vr);
                } catch (e) { console.warn('[OS_API vn_story] VN 指令載入失敗:', e); }
                // 📌 進行中的委託（地圖接的）：每一輪都帶單號和收款那一行的要求，跟酒館 injectMapMission 同一份字、同樣插在倒數第二則前面
                try {
                    const _mm = await win.AUREALIS_MAP?.missionReminderText?.();
                    if (_mm) {
                        const _B = win.AURELIA_BLOCK;
                        _loreDepths = (_loreDepths || []).concat([{ depth: 2, role: 0, text: _B ? _B.wrap('aurelia_map_mission', _mm) : _mm }]);
                    }
                } catch (e) { console.warn('[OS_API vn_story] 進行中的委託載入失敗:', e); }
                // 🚪 世界門「通知主角」：新世界開門的通知（跟酒館 injectGateInvite 同一份字、同一個深度）
                try {
                    const _gi = await win.OS_WORLDGATE?.inviteText?.();
                    if (_gi) {
                        const _B = win.AURELIA_BLOCK;
                        _loreDepths = (_loreDepths || []).concat([{ depth: 2, role: 0, text: _B ? _B.wrap('aurelia_gate_invite', _gi) : _gi }]);
                    }
                } catch (e) { console.warn('[OS_API vn_story] 新世界通知載入失敗:', e); }
                // 📋 線的面板：什麼時候寫 [Panel|…]、面板現況（跟酒館 injectLinePanel 同一份字、同一個深度；開線寫開場那一通不帶）
                try {
                    const _lp = opts?.lineDirective ? '' : await win.OS_LINE_PANEL?.ruleText?.();
                    if (_lp) {
                        const _B = win.AURELIA_BLOCK;
                        _loreDepths = (_loreDepths || []).concat([{ depth: 2, role: 0, text: _B ? _B.wrap('aurelia_line_panel', _lp) : _lp }]);
                    }
                } catch (e) { console.warn('[OS_API vn_story] 線的面板載入失敗:', e); }
                // 🎬 導演模式開著：最新一版導演稿插在倒數第一則前面（跟酒館 injectDirector 同一份字、同一個深度）
                try {
                    const _dir = await win.OS_STATE_RUNTIME?.directorBlock?.();
                    if (_dir) _loreDepths = (_loreDepths || []).concat([{ depth: 1, role: 0, text: _dir }]);
                } catch (e) { console.warn('[OS_API vn_story] 導演稿載入失敗:', e); }
            }

            if (cotPrompt) apiMessages.push({ role: 'system', content: `### \n${cotPrompt}` });
            apiMessages.push({ role: 'system', content: `### Roleplay Instruction\n${sysPrompt}` });

            let avsPrompt = '';
            try {
                const avsState = _avsRead();
                if (Object.keys(avsState).length > 0) {
                    avsPrompt = `[SYSTEM: Current Dynamic Variables (AVS)]\n${JSON.stringify(avsState)}`;
                }
            } catch(e) {}

            if (promptKey === 'vn_story') {
                const _promptOrder = (() => {
                    try {
                        const s = JSON.parse(localStorage.getItem('vn_prompt_order') || '[]');
                        if (Array.isArray(s) && s.length) return s;
                    } catch(e) {}
                    return ['cot', 'main_prompt', 'worldbook', 'persona', 'vn_history'];
                })();

                const _vnMsgs = [];
                let _stCh = [];
                let _grandSummaryBlock = '';   // 在外層宣告：它現在是順序表裡自己一格，要在下面的組裝迴圈用得到
                // 🚨 _sid 也必須在外層：它原本宣告在下面那個 try 區塊裡，而向量召回在區塊外面用它 →
                //   每次都丟 ReferenceError、被召回自己的 catch 吞掉只留一行 warn。
                //   也就是說 PWA 的記憶召回一直沒有真的注入過，只是沒人看 console 所以沒發現。
                const _sid = localStorage.getItem('vn_current_story_id') || '';
                if (win.OS_DB?.getAllVnChapters) {
                    try {
                        // 全系統唯一那格(劇情設置 ctxChapters)：N＝最近 N 章全文、0＝全部只讀摘要、null＝全送。
                        //   以前這裡寫 `ctxChapters || '5'`，0 會被當成假值換成 5 → 設 0 根本沒作用。
                        const _ctxN = win.OS_APP_CTX_MSGS ? win.OS_APP_CTX_MSGS() : 5;
                        const _allCh  = await win.OS_DB.getAllVnChapters();
                        // _sid 已在外層宣告(向量召回也要用)
                        _stCh     = _sid
                            ? _allCh.filter(ch => ch.storyId === _sid)
                            : _allCh.filter(ch => !ch.storyId);

                        // 查詢大總結，過濾已覆蓋章節
                        // _grandSummaryBlock 已在外層宣告(順序表要用)，這裡只賦值
                        if (win.OS_DB?.getGrandSummaries) {
                            const _summaries = await win.OS_DB.getGrandSummaries(_sid);
                            if (_summaries.length > 0) {
                                // 取最新一筆（count 最大）
                                const _latest = _summaries.reduce((a, b) => (a.count >= b.count ? a : b));
                                const _coveredIds = new Set(_latest.coveredChapterIds || []);
                                if (_coveredIds.size > 0) {
                                    _stCh = _stCh.filter(ch => !_coveredIds.has(ch.id));
                                }
                                // 注入壓縮版(丟結算清單/代辦/物品表、事件與性事紀限筆數)，跟酒館同一支處理器。
                                //   原本是把整份原文每輪送進去 → 總結一長 token 就跟著長。
                                //   壓縮器切不出區塊(舊格式總結)會自己退回全文，不會變空。
                                let _sumTxt = _latest.content;
                                try {
                                    // 🚪 別的視差世界的人和事先收起來（同酒館，見 os_story_tools 的 _worldNatives）
                                    let _wg = null;
                                    try { _wg = (await win.OS_STORY_TOOLS?.summaryWorlds?.()) || null; } catch (e) {}
                                    // 👀 最近出場的人：拿這份大總結蓋到的最後三章原文去認（關係圖譜、配角近況只送跟他們有關的）。
                                    //   不拿還沒總結的新章：那樣每多一章送出去的總結就變一次，提示詞緩存每章斷一次；照總結蓋到的認，到下次總結前都一樣。
                                    const _recent = _allCh.filter(ch => _coveredIds.has(ch.id)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 3).map(ch => String(ch.content || '')).join('\n');
                                    const _packed = win.OS_STORY_TOOLS?.buildInjectionPayload?.(_latest.content, { worlds: _wg, recent: _recent });
                                    if (_packed && _packed.trim()) _sumTxt = _packed;
                                } catch (e) { console.warn('[OS_API vn_story] 大總結壓縮失敗，用全文:', e); }
                                _grandSummaryBlock = `【大總結（第${_latest.count}次）】\n${_sumTxt}`;
                                console.log(`[OS_API vn_story] 大總結注入：第${_latest.count}次，已過濾 ${_coveredIds.size} 章，${_latest.content.length}→${_sumTxt.length} 字`);
                            }
                        }

                        _stCh.reverse().forEach((ch, idx, arr) => {
                            let _c = ch.content || '';
                            if (!_c) return;
                            _c = _c.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');   // 先剝 CoT：思考區提到 <content> 會從 CoT 開抓
                            const _isRecent = (_ctxN === null) || (idx >= arr.length - _ctxN);
                            if (!_isRecent) {
                                // 摘要標記可能被改成別家 preset 的(<meow_FM>/<draft>…)→ 走 VN_READER 那份唯一真相；
                                //   以前寫死 <summary>，換 preset 後這裡抓不到就把整章壓成空字串＝那章直接從歷史消失。
                                _c = (win.VN_READER?.sumExtract?.(_c) || '').trim();
                            } else {
                                const _m = _c.match(/<content>([\s\S]*?)<\/content>/i);
                                if (_m) _c = _m[1].trim();
                                _c = (win.VN_READER?.sumStrip ? win.VN_READER.sumStrip(_c) : _c.replace(/<summary>[\s\S]*?<\/summary>/gi, '')).trim();
                            }
                            // 🎲 自由模式：歷史裡的表情格要剝掉，不然 AI 照著上下文範例繼續寫表情格
                            //    （酒館是靠一條 promptOnly 正則做同一件事，PWA 的歷史是這裡拼的）
                            if (_c && win.VN_FREE_MODE?.effectiveFree?.()) _c = win.VN_FREE_MODE.stripEmotionCol(_c);
                            // ⚔️ 戰鬥結果寫在 </content> 之後（寫進 content 會被 VN 當旁白唸出來）→
                            //    上面那個 <content> 擷取會把它整段切掉，AI 下一輪就不知道這仗打成什麼樣，
                            //    只好自己編一個戰果接下去。酒館是讀整則訊息原文才拿得到它，
                            //    PWA 的歷史是這裡拼的，所以要自己補回來。
                            //    只補敘事那句；[BattleResult|…] 是給程式讀的數值（酒館用 promptOnly 剝掉），不餵 AI。
                            const _afterContent = (ch.content || '').split(/<\/content>/i).slice(1).join('');
                            const _battleNarr = _afterContent.match(/（戰鬥結果：[\s\S]*?）/g);
                            if (_battleNarr && _battleNarr.length) _c = (_c ? _c + '\n\n' : '') + _battleNarr.join('\n');
                            if (ch.request) _vnMsgs.push({ role: 'user', content: ch.request });
                            if (_c) _vnMsgs.push({ role: 'assistant', content: _c });
                        });

                        // 大總結不再 unshift 進歷史陣列：它現在是順序表裡自己一格(grand_summary)，
                        //   預設就排在 vn_history 前面＝跟以前同一個位置，但可以被拖走。
                    } catch(e) { console.warn('[OS_API vn_story] VN 歷史載入失敗:', e); }
                }

                // ── 故事時間掃描（從章節 summary 抽最新「故事時間:」）──
                let _latestStoryTime = '';
                for (const _ch of _stCh) {
                    const _sumTxt = win.VN_READER?.sumExtract?.(_ch.content || '') || '';
                    if (!_sumTxt) continue;
                    const _tMatch = _sumTxt.match(/故事時間\s*[:：]\s*(.+)/);
                    if (_tMatch) _latestStoryTime = _tMatch[1].trim();
                }

                // ── 記憶召回先算好：它要當順序表裡的一格，就不能等迴圈跑完才 await ──
                let _recallBlock = '';
                if (win.OS_VECTOR_ENGINE?.isEnabled?.() === true && userMessage) {
                    try {
                        const _memories = await win.OS_VECTOR_ENGINE.search(userMessage, _sid);
                        if (_memories.length > 0) {
                            _recallBlock = `[記憶召回]\n`;
                            if (_latestStoryTime) _recallBlock += `當前故事時間：${_latestStoryTime}\n\n`;
                            for (const _m of _memories) {
                                _recallBlock += `[${_m.type || 'event'}] ${_m.text}`;
                                if (_m.tags?.length) _recallBlock += `（${_m.tags.join('、')}）`;
                                _recallBlock += '\n';
                            }
                            _recallBlock = _recallBlock.trim();
                            console.log(`[OS_API vn_story] 向量召回：${_memories.length} 條記憶`);
                        }
                    } catch(_ve) { console.warn('[OS_API vn_story] 向量召回失敗:', _ve); }
                }

                // ── 兩個「酒館靠 injectPrompts、PWA 沒有那條路」的注入源：也要先算好才排得進順序表 ──
                //   掃描文字用 scanText（最近三章正文＋這次輸入），跟世界書關鍵字觸發同一份，
                //   名字命中才注入完整檔案／手機近況，不在場的角色不佔 token。
                let _npcBlock = '', _appMemBlock = '';
                try { _npcBlock = (await win.OS_NPC_DOSSIER?.buildBlock?.(scanText)) || ''; }
                catch (_e) { console.warn('[OS_API vn_story] NPC 人物檔案組裝失敗:', _e); }
                // 📨 手機上剛發生的事（手機事件簿，跟酒館同一本）：先拿，回顧那塊才知道要排除哪之後的
                let _phoneNow = { text: '', from: null };
                // 🚪 世界門（11-15）：主角進視差世界不帶手機（世界多變，很多世界沒有手機）→ 手機近況、剛發生的事都不送；
                //   事件簿沒 build 就不會被記成送過，撤離回來那一輪才一起看到（同酒館 os_app_memory_inject 的 inWorld）
                let _noPhone = false;
                try { _noPhone = !!(await win.OS_APP_MEMORY_INJECT?.inWorld?.()); } catch (_e) {}
                if (!_noPhone) {
                    try { if (win.OS_PHONE_EVENTS) _phoneNow = await win.OS_PHONE_EVENTS.build(opts && opts.phone); }
                    catch (_e) { console.warn('[OS_API vn_story] 手機事件簿組裝失敗:', _e); }
                    try { _appMemBlock = (await win.OS_APP_MEMORY_INJECT?.buildAppMemoryBlock?.(scanText, -1, _phoneNow.from)) || ''; }
                    catch (_e) { console.warn('[OS_API vn_story] 手機近況組裝失敗:', _e); }
                }
                let _mcBlock = '';
                try { _mcBlock = (await win.OS_MC_STATUS?.buildBlock?.()) || ''; }
                catch (_e) { console.warn('[OS_API vn_story] 主角狀態組裝失敗:', _e); }
                let _threadsBlock = '';
                try { _threadsBlock = (await win.OS_STORY_THREADS?.buildBlock?.()) || ''; }
                catch (_e) { console.warn('[OS_API vn_story] 線索帳組裝失敗:', _e); }

                // 把對話歷史推進去，順便把「設了深度」的世界書條目插到對應位置。
                //   depth N ＝ 倒數第 N 則之前；0 ＝ 全部歷史之後（最貼近這一輪，最不容易被忘掉）。
                //   由大到小插，先插的不會被後插的位移影響。
                //   🚨 這是酒館 position:4/@D 的對應物 —— 沒有它的話整本書只能一起壓在歷史之前，
                //      幾千字歷史一蓋就把格式規則沖掉（[Avatar|] 老是掉就是這樣來的）。
                const _ST_ROLE = { 0: 'system', 1: 'user', 2: 'assistant' };
                const _injectHistoryWithDepths = (out, msgs, depths) => {
                    const buf = (msgs || []).slice();
                    // 深度大的先插（先插的不會被後插的位移）；同深度內 AI → 使用者 → 系統，
                    //   跟酒館 doChatInject 一樣把系統留在最靠近生成點的位置。
                    (depths || []).slice()
                        .sort((a, b) => (b.depth - a.depth) || ((b.role || 0) - (a.role || 0)))
                        .forEach(d => {
                            if (!d || !d.text) return;
                            const at = Math.max(0, buf.length - Math.max(0, d.depth | 0));
                            buf.splice(at, 0, { role: _ST_ROLE[d.role || 0] || 'system', content: d.text });
                        });
                    buf.forEach(m => out.push(m));
                    if ((depths || []).length) {
                        console.log('[OS_API vn_story] 世界書 @D 注入：' +
                            depths.map(d => '@D' + d.depth + '/' + (_ST_ROLE[d.role || 0] || 'system') +
                                '(' + d.text.length + '字)').join('、'));
                    }
                };

                const _vn = [];
                const _entryMap = Object.fromEntries((win.OS_PROMPTS?.getEntries?.() || []).map(e => [e.id, e]));
                const _vnBundles = (win.OS_PROMPTS?.getBundles?.() || [])
                    .filter(b => b.enabled !== false && (b.panels||[]).some(p => p === '*' || 'vn_story' === p || 'vn_story'.startsWith(p + '_') || 'vn_story'.startsWith(p)))   // 「全部」也算（同 OS_PROMPTS 的比對）
                    .sort((a, b) => { const ai = _promptOrder.indexOf(a.id), bi = _promptOrder.indexOf(b.id); return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi); });
                const _injectedSys = new Set(); 
                for (const _bundle of _vnBundles) {
                    for (const _item of (_bundle.items || [])) {
                        if (_item.type === 'sys') {
                            if (_injectedSys.has(_item.id)) continue;
                            _injectedSys.add(_item.id);
                            if      (_item.id === 'cot'          && cotPrompt) _vn.push({ role: 'system', content: `### \n${cotPrompt}` });
                            // 只要格式協議本身。用 getSystemPrompt 會把整包(條目＋格式)重組一遍，
                            //   而條目在下面 _item.type==='entry' 那條會各自 push → 每條被送兩次。
                            else if (_item.id === 'panel_prompt')              { if (_plain) continue; const fmt = win.OS_PROMPTS?.getPanelFormat?.('vn_story') || win.OS_PROMPTS?.getFormat?.('vn_story') || ''; if (fmt) _vn.push({ role: 'system', content: fmt }); }
                            else if (_item.id === 'worldbook'   && _lorePre)   _vn.push({ role: 'system', content: `[World Info]:\n${_lorePre}` });
                            else if (_item.id === 'persona'     && (userDesc || userName !== 'User'))  _vn.push({ role: 'system', content: `[User Info (${userName})]:\n${userDesc || '(玩家本人)'}` });
                            else if (_item.id === 'vn_history') _injectHistoryWithDepths(_vn, _vnMsgs, _loreDepths);
                            else if (_item.id === 'grand_summary' && _grandSummaryBlock) _vn.push({ role: 'system', content: _grandSummaryBlock });
                            else if (_item.id === 'memory_recall' && _recallBlock)       _vn.push({ role: 'system', content: _recallBlock });
                            else if (_item.id === 'avs_vars'      && avsPrompt)          _vn.push({ role: 'system', content: avsPrompt });
                            else if (_item.id === 'npc_dossier'   && _npcBlock)          _vn.push({ role: 'system', content: _npcBlock });
                            else if (_item.id === 'app_memory'    && _appMemBlock)       _vn.push({ role: 'system', content: _appMemBlock });
                            else if (_item.id === 'mc_status'     && _mcBlock)           _vn.push({ role: 'system', content: _mcBlock });
                            else if (_item.id === 'story_threads' && _threadsBlock)      _vn.push({ role: 'system', content: _threadsBlock });
                        } else if (_item.type === 'entry') {
                            const _e = _entryMap[_item.id];
                            if (_e?.enabled !== false && _e?.content?.trim()) _vn.push({ role: 'system', content: _e.content.trim() });
                        }
                    }
                }
                
                // 一個包都沒有(還沒建過提示詞包)：照出廠順序自己排一份，跟 DEFAULT_SYS_ITEMS 一致
                if (_vnBundles.length === 0) {
                    if (sysPrompt)  _vn.push({ role: 'system', content: `### Roleplay Instruction\n${sysPrompt}` });
                    if (_lorePre)   _vn.push({ role: 'system', content: `[World Info]:\n${_lorePre}` });
                    if (userDesc || userName !== 'User') _vn.push({ role: 'system', content: `[User Info (${userName})]:\n${userDesc || '(玩家本人)'}` });
                    if (_grandSummaryBlock) _vn.push({ role: 'system', content: _grandSummaryBlock });
                    _injectHistoryWithDepths(_vn, _vnMsgs, _loreDepths);
                    if (_appMemBlock) _vn.push({ role: 'system', content: _appMemBlock });
                    if (_npcBlock)    _vn.push({ role: 'system', content: _npcBlock });
                    if (_mcBlock)     _vn.push({ role: 'system', content: _mcBlock });
                    if (_threadsBlock) _vn.push({ role: 'system', content: _threadsBlock });
                    if (_recallBlock) _vn.push({ role: 'system', content: _recallBlock });
                    if (avsPrompt)    _vn.push({ role: 'system', content: avsPrompt });
                }

                // 🚨 安全網：三格有內容、卻沒有任何一個包排到它 → 那個包多半沒配到 vn_story(遷移補錯地方)。
                //   靜靜少注入＝整份長期記憶消失、而且畫面上完全看不出來，所以這裡補回去並且出聲，別讓它無聲無息。
                if (_vnBundles.length) {
                    const _late = [['grand_summary', _grandSummaryBlock], ['memory_recall', _recallBlock], ['avs_vars', avsPrompt],
                                   ['app_memory', _appMemBlock], ['npc_dossier', _npcBlock], ['mc_status', _mcBlock], ['story_threads', _threadsBlock]];
                    for (const [_id, _content] of _late) {
                        if (!_content || _injectedSys.has(_id)) continue;
                        console.warn(`[OS_API vn_story] 順序表裡找不到「${_id}」這一格 → 補在最後面。去提示詞窗口把它拖到你要的位置。`);
                        _vn.push({ role: 'system', content: _content });
                    }
                }

                // 手機上剛發生的事排在她那句話正前面（先發生的在前，她的話永遠是最後一段）
                if (_phoneNow.text) {
                    const _B = win.AURELIA_BLOCK;
                    _vn.push({ role: 'system', content: _B ? _B.wrap('aurelia_phone_now', _phoneNow.text) : _phoneNow.text });
                }
                if (opts?.lineDirective) _vn.push({ role: 'system', content: opts.lineDirective });
                if (userMessage) {
                    const _cotReminder = `\n\n[SYS]\n上面是新收到的訊息。回覆前先在 <thinking> 裡想清楚，想完再寫正文。`;
                    _vn.push({ role: 'user', content: _plain ? userMessage : (userMessage + _cotReminder) });
                }

                console.log(`[OS_API vn_story] Context 組裝完成：${_vn.length} 段 | 包：${_vnBundles.map(b=>b.name).join(' → ')}`);
                return _vn;
            }

            // 🚫 大廳(iris/cheshire)自足：不吃當前 persona/世界書/AVS 變數，避免跨卡污染(同酒館路徑)
            const _NO_CARD_STD = (promptKey === 'iris_chat' || promptKey === 'cheshire_chat');
            let contextBlock = '';
            if (!_NO_CARD_STD) {
                if (userDesc || userName !== 'User') {
                    contextBlock += `[User Info (${userName})]:\n${userDesc || '(玩家本人)'}\n`;
                    // 同酒館版：講明她就是正在聊天的本人，不然劇情歷史裡滿是主角名字，模型會把她當成另一個角色
                    if (_isWxRoute) contextBlock += `⚠️ ${userName} 就是正在跟你聊天的真實使用者本人；你回覆與稱呼的對象永遠是 ${userName}，絕對不要把他當成劇情裡的其他角色或 NPC。\n`;
                    contextBlock += '\n';
                }
                if (promptKey === 'wx_chat_system') {
                    const _nk = _wxNickNote(userName);   // 微信暱稱（共用）
                    if (_nk) contextBlock += _nk + '\n\n';
                }
                if (charPersona)  contextBlock += `[Character Persona (Private Chat)]:\n${charPersona}\n\n`;
                if (_groupNote)   contextBlock += `[Group Note]:\n${_groupNote}\n\n`;
                if (lore && !_iso.lore) contextBlock += `[World Info]:\n${lore}\n\n`;
            }
            if (contextBlock) apiMessages.push({ role: 'system', content: contextBlock });
            if (_simsBlock) apiMessages.push({ role: 'system', content: '<aurelia_sims>\n' + _simsBlock + '\n</aurelia_sims>' });

            // 📒 記事本目錄：一對一的微信與通話（同酒館版，見 wx_notebook.js brief）
            if (_isWxRoute && win.wxApp?.GLOBAL_ACTIVE_ID) {
                try {
                    const _nbChat = win.wxApp.GLOBAL_CHATS?.[win.wxApp.GLOBAL_ACTIVE_ID];
                    const _nb = win.WX_NOTEBOOK;
                    if ((!_nbChat || !_nbChat.isGroup) && _nb && _nb.brief) {
                        const _nbt = await _nb.brief(win.wxApp.GLOBAL_ACTIVE_ID, { call: _isCall });
                        if (_nbt) apiMessages.push({ role: 'system', content: _nbt });
                    }
                } catch (e) { console.warn('[OS_API standalone] 記事本目錄組裝失敗（不影響送出）', e); }
                // 🫂 朋友圈（同酒館版）；通話不給
                if (!_isCall) {
                    try {
                        const _mo = win.WX_MOMENTS;
                        if (_mo && _mo.brief) {
                            const _mot = await _mo.brief(win.wxApp.GLOBAL_ACTIVE_ID);
                            if (_mot) apiMessages.push({ role: 'system', content: _mot });
                        }
                    } catch (e) { console.warn('[OS_API standalone] 朋友圈組裝失敗（不影響送出）', e); }
                }
            }

            // ── 劇情長期記憶 + 劇情正文：手機 app 也要知道劇情發生了什麼 ──────────────────
            //   酒館那條路早就有（大總結壓縮版 ＋ ### Reality Context (Story History)），
            //   獨立版一直完全沒有 → PWA 的微信/電話/微薄不知道劇情走到哪，只能靠 app 內的對話瞎猜。
            //   正文來源是 OS_DB 章節（PWA 沒有聊天樓），保留幾章全文照全系統唯一那格 ctxChapters。
            const _NO_HISTORY_STD = ['iris_chat', 'cheshire_chat', 'general_assistant'];   // 工具型生成不背劇情
            const _lobbySeeStory = _NO_CARD_STD && localStorage.getItem('lobby_npc_see_current_story') === '1';
            if (!_iso.story && (!_NO_HISTORY_STD.includes(promptKey) || _lobbySeeStory)) {
                // 大總結：跟酒館同一支壓縮器、同一顆開關
                try {
                    if (localStorage.getItem('sp_app_inject_summary') !== '0' && win.OS_STORY_TOOLS?.getCurrentInjectionPayload) {
                        const _sum = await win.OS_STORY_TOOLS.getCurrentInjectionPayload();
                        if (_sum && _sum.trim()) {
                            apiMessages.push({ role: 'system', content: `[劇情總結 — 至今為止的劇情長期記憶，延續勿矛盾]\n${_sum}` });
                            console.log(`[OS_API standalone] 注入大總結壓縮版 ${_sum.length} 字 (route: ${promptKey})`);
                        }
                    }
                } catch (e) { console.warn('[OS_API standalone] 大總結注入失敗:', e); }

                try {
                    const _reality = await this._buildStoryReality(userName);
                    if (_reality) apiMessages.push({ role: 'system', content: _reality });
                } catch (e) { console.warn('[OS_API standalone] 劇情正文注入失敗:', e); }
            }

            // 🧭 世界狀態當背景，附上「別把欄位名跟數字寫進訊息」（同酒館版，共用那支）；這間隔離了劇情就不給
            if (_isWxRoute && !_iso.story) {
                const _avsBg = _wxAvsBackground();
                if (_avsBg) apiMessages.push({ role: 'system', content: _avsBg });
            }
            // 原始整包：手機聊天與通話已經有上面那份，不再送第二次（同酒館版）
            if (avsPrompt && !_NO_CARD_STD && !_isWxRoute) apiMessages.push({ role: 'system', content: avsPrompt });

            if (_isWxRoute && win.WX_DB?.getApiChat && win.wxApp?.GLOBAL_ACTIVE_ID) {
                try {
                    // 保留最近幾則全文、更舊的縮成摘要（判讀跟酒館那條路共用 OS_APP_CTX_MSGS）。
                    //   以前這裡是全開/全關的「僅讀取摘要」，關著就整包全吃、完全沒有上限。
                    const _keepN = win.OS_APP_CTX_MSGS ? win.OS_APP_CTX_MSGS() : 10;

                    const apiChat = await win.WX_DB.getApiChat(win.wxApp.GLOBAL_ACTIVE_ID);
                    // 🧭 這一間是誰、還能傳到哪幾間：搬到整包最後面，見 _wxRoomsNoteLate（同酒館版）
                    // 🖼 換頭像／約定／改名改簽名／它記得我頭像的樣子（同酒館版；以前 PWA 這條完全沒有，角色不知道能換頭像）
                    if (promptKey === 'wx_chat_system') {
                        _wxAbilityBlocks(win.wxApp.GLOBAL_ACTIVE_ID).forEach(m => apiMessages.push(m));
                        // 😺 這一間指定的表情包庫（同酒館版，共用那支）
                        const _stk = _wxStickerLibBlock(apiChat);
                        if (_stk) apiMessages.push({ role: 'system', content: _stk });
                    }
                    // 📞 故事時鐘的當前日期：通話分隔要標是哪一天（同酒館版）
                    let _stNow = null;
                    try { const S = win.OS_MC_STATUS; if (S && S.load) { const _st = await S.load(); _stNow = (_st && _st.date) || null; } } catch (e) {}
                    if (apiChat?.messages?.length) {
                        // 📒 聊天室長期記憶：跟酒館那條路共用同一份（存在 apiChat.wxSummary）。
                        //    這邊本來就有「保留最近幾則」的上限（OS_APP_CTX_MSGS），窗口機制不動，只把摘要補上。
                        try {
                            const _sumTxt = win.WX_SUMMARY?.injectionText?.(apiChat);
                            if (_sumTxt) apiMessages.push({ role: 'system', content: _sumTxt });
                        } catch (e) { console.warn('[OS_API standalone] 聊天室記憶注入失敗:', e); }
                        // 🚨 先用聊天室記憶切窗口再說。上面那個 _keepN 只是把舊訊息換成它自己的
                        //    <summary> 標籤，而微信訊息根本沒有那種標籤 → sumExtract 抓不到就退回全文，
                        //    等於完全沒有上限（實測 120 則全帶）。窗口一定要在這之前先切。
                        let _histMsgs = (win.WX_SUMMARY && win.WX_SUMMARY.recentWindow)
                            ? win.WX_SUMMARY.recentWindow(apiChat) : apiChat.messages;
                        // 🎯 同酒館版：還沒回的那幾則交給 OS_API.wxPendingTurn 排在整包最後面
                        if (promptKey === 'wx_chat_system') {
                            const _sp = _wxPendingSplit(_histMsgs);
                            if (_sp.pending.length) _histMsgs = _histMsgs.slice(0, _sp.pastEnd + 1);
                        }
                        const _tAware = _wxTimeAware(apiChat);   // ⏰ 這一間有沒有開時間感知（同酒館版）
                        const _cut = _keepN === null ? -1 : _histMsgs.length - _keepN;
                        let _pushedHist = 0;
                        // 📞 這一通已經接通：「以上是以前」那句放在這一通開始的地方（同酒館版）
                        const _curCallAt = _isCall ? _openCallAt(_histMsgs, apiChat.messages) : -1;
                        const _lastAi = _wxLastAiIdx(_histMsgs);   // 🌐 這一則留翻譯，其他的剝掉（同酒館版）
                        _histMsgs.forEach((msg, _i) => {
                            const useSummary = _i < _cut;
                            if (_i === _curCallAt) {
                                apiMessages.push({ role: 'system', content: _CALL_NOW_NOTE });
                                _pushedHist++;
                                if (msg && msg._callStart) return;
                            }
                            if (!msg) return;
                            if (_wxBlockSkip(msg, apiChat)) return;   // 對方沒收到的那幾則（同酒館版）
                            { const _bn = _wxMeBlockNote(msg, _histMsgs[_i - 1], userName); if (_bn) { apiMessages.push({ role: 'system', content: _bn }); _pushedHist++; } }
                            // ⏰ 畫面上的時間分隔是 AI 自己寫的 [Time]，不是誰講的話（同酒館版）
                            if (msg.type === 'time') {
                                if (_tAware) { const _t = String(msg.content || '').trim(); if (_t) { apiMessages.push({ role: 'system', content: '（' + _t + '）' }); _pushedHist++; } }
                                return;
                            }
                            // ⏰ 隔得夠久標一句（只在這一間開了時間感知時）
                            if (_tAware) { const _g = _wxGapNote(_histMsgs[_i - 1], msg); if (_g) { apiMessages.push({ role: 'system', content: _g }); _pushedHist++; } }
                            // 📞 系統行不是誰講的話 → 旁註（同酒館版，共用 _wxSysNote）。
                            //   以前 PWA 只有通話這樣處理：微信裡的改名、紅包領取、換頭像這些被當成對方講的話；通話分隔也沒標是哪一天。
                            if (msg.type === 'system') {
                                const _note = _wxSysNote(msg, _stNow);
                                if (_note) { apiMessages.push({ role: 'system', content: _note }); _pushedHist++; }
                                return;
                            }
                            // ↩ 撤回的：寫成旁註（同酒館版）
                            if (msg.recalled) {
                                const _rn = _recallNote(msg, _histMsgs, _i, userName);
                                if (_rn) { apiMessages.push({ role: 'system', content: _rn }); _pushedHist++; }
                                return;
                            }
                            // 📞 通話餵乾淨口語（content），不帶 [Chat:|With:][名] 標頭的 raw，免得它在電話裡學聊天格式（同酒館版）
                            let content = _isCall ? (msg.content || '') : _wxStripHeads(msg.raw || msg.content || '');
                            if (!content) return;
                            // 📷 相簿照片的圖庫編號 → 它看過寫下的那句（跟酒館版 buildContext 同一支）
                            try { const _pt = win.wxApp && win.wxApp.photoContextText; if (_pt) content = _pt(msg, content); } catch (e) {}
                            try { const _sc = win.wxApp && win.wxApp.stripCardIds; if (_sc) content = _sc(content); } catch (e) {}
                            content = _wxNoTl(content, msg, _i, _lastAi);   // 🌐 外語的翻譯不送回去（同酒館版）
                            content = content.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');   // 先剝 CoT：思考區提到 <content> 會從 CoT 開抓

                            if (useSummary) {
                                const _s = win.VN_READER?.sumExtract?.(content) || '';
                                content = _s ? _s : content;
                            } else {
                                const match = content.match(/<content>([\s\S]*?)<\/content>/i);
                                if (match) content = match[1].trim();
                                content = (win.VN_READER?.sumStrip ? win.VN_READER.sumStrip(content) : content.replace(/<summary>[\s\S]*?<\/summary>/gi, '')).trim();
                            }

                            if (content) {
                                apiMessages.push({ role: msg.isMe ? 'user' : 'assistant', content });
                                _pushedHist++;
                            }
                        });
                        // 📞 收尾：講清楚上面全是過去的事（同酒館版）。通話還在響鈴才補「新接起來的一通」，接通了那句已經放在這一通開頭；
                        //   微信以前 PWA 沒有這句，模型會把幾天前的話當成剛剛才講的
                        if (_pushedHist && _curCallAt < 0) {
                            apiMessages.push({ role: 'system', content: _isCall
                                ? (_tAware ? _CALL_PAST_NOTE : _CALL_PAST_NOTE_NOTIME)
                                : _wxPastNote(_tAware) });
                        }
                    }
                    // 🔗 記憶關聯（同酒館版）
                    if (apiChat) {
                        try {
                            const _lmTxt = await _wxLinkedMemory(apiChat, userName, (id) => win.WX_DB.getApiChat(id));
                            if (_lmTxt) apiMessages.push({ role: 'system', content: _lmTxt });
                        } catch (e) { console.warn('[OS_API standalone] 記憶關聯注入失敗:', e); }
                    }
                } catch(e) { console.warn('[OS_API standalone] 聊天歷史載入失敗:', e); }
            }

            await _wxRoomsNoteLate(apiMessages, promptKey);   // 🧭 代號清單貼在最後面（同酒館版）
            if (userMessage) {
                let finalUserMsg = userMessage;
                const cotReminder = `\n\n[SYS]\n上面是新收到的訊息。回覆前先在 <thinking> 裡想清楚，想完再寫正文。`;
                finalUserMsg += cotReminder;
                apiMessages.push({ role: 'user', content: finalUserMsg });
            }

            console.log(`[OS_API standalone] Context 組裝完成：${apiMessages.length} 段，世界書 ${lore.length} 字`);
            return apiMessages;
        }
    };

    win.WX_API = win.OS_API;

    // 🪤 酒館的劇情正文不經過 OS_API.chat（酒館自己生），訊息落地時也看一眼
    (function _trapTavernHook(n) {
        if (win.__AURELIA_TRAP_HOOKED) return;
        if (!win.eventOn || !win.tavern_events) {
            if (n < 40 && !win.OS_API.isStandalone()) setTimeout(() => _trapTavernHook(n + 1), 1500);
            return;
        }
        const ev = win.tavern_events;
        if (!ev.MESSAGE_RECEIVED) return;
        win.__AURELIA_TRAP_HOOKED = true;
        win.eventOn(ev.MESSAGE_RECEIVED, async function (messageId) {
            try {
                const msgs = await win.TavernHelper?.getChatMessages?.(messageId);
                const m = msgs && msgs[0];
                if (!m || m.is_user) return;
                relayTrapCheck(m.message || m.mes || '', { where: '劇情（酒館目前的接口）' });
            } catch (e) {}
        });
    })(0);

    // --- 4. OS_API_ENGINE 獨立應用暴露介面 ---
    win.OS_API_ENGINE = {
        generateText: async function(promptKey, userMessage, callOptions) {
            return new Promise(async (resolve, reject) => {
                try {
                    let config = {};
                    if (win.OS_SETTINGS && typeof win.OS_SETTINGS.getConfig === 'function') {
                        config = win.OS_SETTINGS.getConfig();
                    } else {
                        const rawCfg = localStorage.getItem('os_global_config');
                        if (rawCfg) config = JSON.parse(rawCfg);
                    }
                    // 工具型路由(煉丹等 general_assistant)不背 preset 自訂條目——只要乾淨指令+角色卡/世界書(歷史由 NO_HISTORY_ROUTES 擋)
                    if (promptKey === 'general_assistant') config = Object.assign({}, config, { usePresetPrompts: false });

                    const messages = await win.OS_API.buildContext(userMessage, promptKey);

                    win.OS_API.chat(
                        messages,
                        config,
                        (chunk) => { /* 忽略串流輸出，直接等待結果 */ },
                        (finalText) => { resolve(finalText); },
                        (err) => { reject(err); },
                        Object.assign({ disableTyping: true }, callOptions || {}) // 告知不使用打字機效果，加速回傳；callOptions 帶 task（是哪件事）
                    );
                } catch (e) {
                    console.error("[OS_API_ENGINE] generateText 執行失敗:", e);
                    resolve(""); 
                }
            });
        },

    };

    console.log('[PhoneOS] API 引擎 (V3.24 - 終極完整版：支援 <vars_analyze> 思考鏈) 就緒');
})();