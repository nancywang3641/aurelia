// ----------------------------------------------------------------
// [檔案] os_raw_studio.js（素顏企劃・錄音室：跟製作人 TRI 窩一晚做出一首真的 Demo）
//   OS_RAW_STUDIO.open({ root, R, member, team, toast, fa, esc, onClose })；close()；busy()
//   五幕：①抽靈感卡（先抽練習生的生活碎片 OS_RAW.sparks()，不夠才用 SPARKS） ②調音台（插卡帶、轉兩顆旋鈕）③TRI 寫三首詞挑一首（或自己的歌詞本）④進棚（玻璃後面唱、給指示的小遊戲，
//   真的歌這時在背景生）⑤試聽、定稿、CD 盒。畫面上只有東西和人：沒有輸入欄位（自己的歌詞本、在歌詞紙上寫記號那一格除外）、沒有數字、沒有模型名和價錢。
//   叫模型：第三幕一通文字（task raw_studio，走 OS_SIDE_PLAY.ask、不帶寫作預設）；紙上標完記號按「交給 TRI 改」再一通（同一個 task）；第四幕一首歌（fal 上的 Lyria 3 Pro，
//   金鑰讀 localStorage aurelia_demo_fal_config，跟本機 Demo 試錄面板同一把）。一個按鈕一通，失敗不自己重叫。
//   歌存在獨立的 IndexedDB raw_studio／songs（鍵＝歌的 id），存檔只記 st.demo.song 的文字資料。
//   畫面分三層視差（back 錄音間、singer 人、front 窗框＋控音台），跟封面同一套：指標移動才跑 rAF，停了就收，觸控不跑。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const SF = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/';
    const ART = SF + 'studio_v1/';
    const TRI_PIC = SF + 'tri_studio.webp';
    const COVER_ART = SF + 'cover_v1/';
    const FAL_KEY = 'aurelia_demo_fal_config';
    const FAL_QUEUE = 'https://queue.fal.run/';
    const FAL_APP = 'fal-ai/lyria3/pro', FAL_BASE = 'fal-ai/lyria3';

    // 第一幕：靈感卡（不叫模型，從這裡抽三張）
    const SPARKS = [
        { k: 'lasttrain', t: '末班車', fa: 'fa-train-subway', en: 'missing the last train home, empty platform at midnight' },
        { k: 'rooftop', t: '天台的雨', fa: 'fa-cloud-rain', en: 'rain on a rooftop, waiting for someone who is late' },
        { k: 'firststage', t: '第一次上台前', fa: 'fa-door-open', en: 'the minute before going on stage for the first time' },
        { k: 'mirror', t: '練習室的鏡子', fa: 'fa-person-rays', en: 'practicing alone in front of the practice room mirror at 3am' },
        { k: 'store', t: '凌晨的便利商店', fa: 'fa-store', en: 'a convenience store at dawn, the only lit place on the street' },
        { k: 'notenough', t: '被說不夠好的那天', fa: 'fa-heart-crack', en: 'the day someone said you were not good enough' },
        { k: 'lightsout', t: '宿舍熄燈後', fa: 'fa-moon', en: 'whispering in the dorm after lights out' },
        { k: 'firework', t: '夏天最後的煙火', fa: 'fa-wand-sparkles', en: 'the last fireworks of summer' },
        { k: 'wrongstop', t: '坐過頭的那一站', fa: 'fa-signs-post', en: 'missing your stop and walking back the long way' },
        { k: 'unsent', t: '沒送出的訊息', fa: 'fa-comment-slash', en: 'a message typed and never sent' },
        { k: 'fanletter', t: '第一封粉絲信', fa: 'fa-envelope-open-text', en: 'reading the first fan letter' },
        { k: 'busstop', t: '雨天的公車站', fa: 'fa-umbrella', en: 'sharing an umbrella at a bus stop' },
    ];
    // 第二幕：卡帶（曲風）。英文是給唱歌那邊的；畫面只看到中文、貼紙顏色和 ref（像哪首，讓沒聽過曲風名的人有個底）。
    //   ref 只放畫面、不送去唱歌那邊：Lyria 會擋寫了真實歌手的描述
    // 八卷照心情分四排（暗、都會、爽快、抒情）：曲風名本身帶著固定的情緒（City Pop＝夏天海邊的快樂歌），
    //   拿錯卷甜狠旋鈕也壓不住，所以卷上直接標像哪首、TRI 選卷時講這卷適合什麼
    const TAPES = [
        { k: 'darkrnb', t: '暗黑 R&B', c: 'plum', ref: 'The Weeknd〈The Hills〉', say: '冷的。慢、低音很沉，適合快撐不住但嘴很硬。', en: 'dark alternative R&B. Drums: sparse crisp snare with slow ticking hi-hats. Bass: deep muted sub-bass. Lead: dark retro analog synth pads', bpm: 80 },
        { k: 'trap', t: '狠歌 Trap', c: 'red', ref: 'Stray Kids〈God\'s Menu〉', say: '要炸場？重低音、很兇，嗆聲用的。', en: 'dark hip-hop and trap. Drums: booming 808 kicks with rattling hi-hats and hard claps. Bass: distorted sliding 808 bass. Lead: aggressive brass stabs and an ominous synth riff', bpm: 136 },
        { k: 'garage', t: 'UK Garage', c: 'teal', ref: 'Craig David〈7 Days〉', say: '鼓點碎碎的、輕又時髦。這種要唱得輕，別用力。', en: 'UK garage two-step pop. Drums: shuffled skippy two-step beat with crisp rimshots. Bass: warm rolling sub bass. Lead: airy chopped vocal samples and light piano chords', bpm: 130 },
        { k: 'chillrnb', t: '慵懶 R&B', c: 'blue', ref: 'Daniel Caesar〈Best Part〉', say: '暗暗的酒吧那種。主唱嗓子要夠好聽。', en: 'chill R&B and neo-soul. Drums: laid-back swung drums with soft rimshots. Bass: smooth round bass guitar. Lead: mellow Rhodes electric piano and clean jazzy guitar', bpm: 88 },
        { k: 'disco', t: '復古迪斯可', c: 'gold', ref: 'BTS〈Dynamite〉', say: '派對歌，聽了會想跳。笑要笑得出來喔。', en: 'nu-disco funk pop. Drums: four-on-the-floor disco kick with open hi-hats and handclaps. Bass: bouncing octave funk bass. Lead: bright brass section and funky rhythm guitar', bpm: 114 },
        { k: 'citypop', t: 'City Pop', c: 'pink', ref: '竹內瑪莉亞〈Plastic Love〉', say: '老派，我喜歡。但這是夏天開車去海邊的歌，別拿來哭。', en: 'city pop with a night-drive feel. Drums: tight funky live drums. Bass: slap-style funky bass guitar. Lead: warm electric piano chords and a bright brass stab hook', bpm: 108 },
        { k: 'rock', t: '熱血樂團', c: 'orange', ref: 'DAY6〈Welcome to the Show〉', say: '要真鼓，很吵喔。一起往前衝的那種。', en: 'pop-rock band sound. Drums: driving live rock drums. Bass: punchy bass guitar. Lead: crunchy electric guitars with a soaring lead riff', bpm: 140 },
        { k: 'ballad', t: '抒情慢歌', c: 'cream', ref: 'Paul Kim〈每天每個瞬間〉', say: '慢歌最難，一個音都藏不住。', en: 'emotional drama-soundtrack pop ballad. Drums: soft brushed drums entering in the second half. Bass: gentle low strings. Lead: grand piano with a lush string section', bpm: 72 },
    ];
    function customTape(text) {
        const v = String(text || '').trim();
        return { k: 'custom', t: v ? '自訂（' + v + '）' : '自訂', c: 'blank', custom: true, note: v, say: '自己寫的？行，寫清楚一點：什麼曲風、什麼樂器、什麼感覺。', en: v, bpm: 110 };
    }
    // 人聲：只鎖性別和年紀（只寫 young male 會混進女聲、兩種性別都提會唱成對唱；不寫 boy／boyish／teen，會唱成童聲）。
    //   誰唱哪段、什麼音色交給曲風描述：以前每首都寫死同一句「清亮男高音主唱＋和聲」，聽起來首首一個樣
    const VOICE_LOCK = {
        boy: 'Vocals: all male voices from a K-pop idol group of young adult men around 20 years old.',
        girl: 'Vocals: all female voices from a K-pop idol group of young adult women around 20 years old.',
    };
    // 歌詞用什麼語言（調音台那顆切換）。英文給聽不懂韓文的人挑毛病用；韓英摻＝主歌韓文、副歌英文為主，像現在的韓團歌
    //   line：一行多長；talk：口語要求；cliche：一首最多一個的爛梗；hook：副歌那句用什麼語言、多短
    const LANGS = {
        ko: { t: '韓文', name: '韓文', sing: 'Lyrics written and sung entirely in Korean, with only short English hook phrases in the chorus.',
            line: '韓文一行 10 個音以內，副歌可以夾一兩句短短的英文', talk: '韓文用口語，助詞和語尾要自然。',
            cliche: '네온, 빛나다, 별처럼, 운명, 영원히, 끝없는, 심장이 뛰어, 두근두근, 어둠 속에서, 불꽃처럼, 날개, 꿈을 향해', hook: '韓文（可以夾一兩個英文字）、短（10 個音以內）' },
        mix: { t: '韓英摻', name: '韓英摻', sing: 'Lyrics in a natural mix of Korean and English like modern K-pop: verses mostly Korean with a few English lines, the chorus and bridge mostly in English.',
            line: '主歌以韓文為主、每段夾一兩行英文，副歌和 Bridge 以英文為主；韓文一行 10 個音以內、英文一行 6～8 個字', talk: '換語言的地方放在句子之間或半句的地方，不要一個字一個字摻；韓文用口語、英文要像英語母語的流行歌。',
            cliche: 'neon, shadows, echoes, broken, fire/desire, heart/apart, night/light/tonight, dreams, forever, destiny, shine, set me free, lost in, 네온, 빛나다, 별처럼, 운명, 영원히, 끝없는, 심장이 뛰어, 두근두근, 어둠 속에서, 불꽃처럼, 날개, 꿈을 향해', hook: '英文（可以夾一個韓文字）、短（8 個字以內）' },
        en: { t: '英文', name: '英文', sing: 'Lyrics written and sung entirely in English.',
            line: '英文一行 6～8 個字', talk: '英文要像英語母語的流行歌，不像翻譯過來的。',
            cliche: 'neon, shadows, echoes, broken, fire/desire, heart/apart, night/light/tonight, dreams, forever, destiny, shine, set me free, lost in', hook: '英文、短（8 個字以內）' },
    };
    // 第四幕：TRI 看到什麼 → 要給哪個指示（right）
    const DIRS = [
        { k: 'loose', t: '再放鬆一點', fa: 'fa-feather' },
        { k: 'bite', t: '再狠一點', fa: 'fa-bolt' },
        { k: 'keep', t: '就是這條', fa: 'fa-circle-check' },
    ];
    const CUES = [
        { right: 'loose', tri: '肩膀都縮起來了，聽起來在發抖。' },
        { right: 'loose', tri: '他在拚命唱「對」，不是在唱歌。' },
        { right: 'loose', tri: '高音前面先憋氣，憋到聲音變扁。' },
        { right: 'bite', tri: '太乖了，聽起來像在念課文。' },
        { right: 'bite', tri: '副歌沒有牙齒。這首要咬人。' },
        { right: 'bite', tri: '安全牌。觀眾會在這裡滑走。' },
        { right: 'keep', tri: '……剛剛那句，有東西。' },
        { right: 'keep', tri: '尾音那個破掉的地方，留著。' },
        { right: 'keep', tri: '對。別再修了。' },
    ];
    const HIT = { loose: '「呼……好，再來。」第二條鬆多了。', bite: '他咬著牙把副歌砸下來，玻璃都在震。', keep: '你按下保存。TRI 沒說話，嘴角動了一下。' };
    const MISS = ['TRI 瞄了你一眼：「你聽的跟我聽的不是同一首？」', '這條沒救回來。再一條。', '他照你說的唱了，但 TRI 皺眉。'];
    const WAIT = ['混音台上的燈一格一格亮起來。', 'TRI 把耳機拉到脖子上，在等機器吐出來。', '機器還在轉。她叫你別盯著它，會不好意思。'];

    let S = null;   // 這一晚的狀態，關掉就丟
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const pick = (a, n) => a.slice().sort(() => Math.random() - 0.5).slice(0, n);

    // ── 歌存在自己的資料庫（不升奧瑞亞那個 DB 的版本）
    function songDb() {
        return new Promise((res, rej) => {
            const q = indexedDB.open('raw_studio', 1);
            q.onupgradeneeded = () => { q.result.createObjectStore('songs'); };
            q.onsuccess = () => res(q.result);
            q.onerror = () => rej(q.error);
        });
    }
    async function songPut(id, blob) { const db = await songDb(); return new Promise((res, rej) => { const t = db.transaction('songs', 'readwrite'); t.objectStore('songs').put(blob, id); t.oncomplete = () => { db.close(); res(true); }; t.onerror = () => { db.close(); rej(t.error); }; }); }
    async function songGet(id) { const db = await songDb(); return new Promise((res) => { const t = db.transaction('songs', 'readonly'); const g = t.objectStore('songs').get(id); g.onsuccess = () => { db.close(); res(g.result || null); }; g.onerror = () => { db.close(); res(null); }; }); }

    // ── 唱歌那邊（fal 排隊：送出 → 每 3 秒問 → 好了拿音檔）
    function falKey() { try { const v = JSON.parse(localStorage.getItem(FAL_KEY) || 'null'); return v && typeof v.apiKey === 'string' ? v.apiKey.trim() : ''; } catch (e) { return ''; } }
    function falSay(status, data) {
        const msg = String((data && (data.detail && (data.detail.message || data.detail[0] && data.detail[0].msg) || data.message || data.error)) || '');
        if (status === 401) return '機器的鑰匙不對。';
        if (status === 403 && /balance|locked/i.test(msg)) return '錄音室的預算花完了。';
        if (status === 403) return '這把鑰匙開不了這台機器。';
        return '機器卡住了。';
    }
    async function falFetch(url, key, init) {
        if (typeof url !== 'string' || url.indexOf(FAL_QUEUE) !== 0) throw new Error('機器回的東西看不懂。');
        let res;
        try { res = await fetch(url, Object.assign({ credentials: 'omit', redirect: 'error' }, init, { headers: Object.assign({ Authorization: 'Key ' + key, Accept: 'application/json' }, init && init.headers) })); }
        catch (e) { throw new Error('連不上錄音室的機器。'); }
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(falSay(res.status, data));
        return data;
    }
    async function sing(prompt, alive) {
        const key = falKey();
        if (!key) throw new Error('nokey');
        const sub = await falFetch(FAL_QUEUE + FAL_APP, key, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: prompt.slice(0, 5000) }) });
        const id = sub && /^[\w-]{1,80}$/.test(String(sub.request_id || '')) ? sub.request_id : '';
        if (!id) throw new Error('機器沒有接單。');
        const statusUrl = sub.status_url || (FAL_QUEUE + FAL_BASE + '/requests/' + id + '/status');
        const resultUrl = sub.response_url || (FAL_QUEUE + FAL_BASE + '/requests/' + id);
        const t0 = Date.now();
        for (;;) {
            if (!alive()) throw new Error('closed');
            if (Date.now() - t0 > 6 * 60 * 1000) throw new Error('等太久了，這次先放棄（錢可能已經扣了）。');
            await sleep(3000);
            const s = await falFetch(statusUrl, key, { method: 'GET' });
            if (s && s.status === 'COMPLETED') break;
        }
        const out = await falFetch(resultUrl, key, { method: 'GET' });
        const url = out && out.audio && out.audio.url;
        if (typeof url !== 'string' || !/^https:\/\//.test(url)) throw new Error('機器做完了，但沒有吐出歌。');
        const r = await fetch(url, { credentials: 'omit' });
        const blob = r.ok ? await r.blob() : null;
        if (!blob || !blob.size) throw new Error('歌抓不下來。');
        return blob;
    }

    // ── 第三幕：TRI 寫一首詞（一通，連這首的曲風描述）
    // 寫詞、改稿共用。舞曲聽的是順不順、好不好跟著唱，不是含意：
    //   寫成規格書（體現背景、潛台詞、一個比喻延伸到底）模型會照單全收，寫成押韻的說明書；文字模型又聽不到拍子，一行塞太多字，
    //   唱的那邊只好把旋律拉扯變形。所以只管：每行短、副歌重複的短句、意思簡單、每段剛好四行（短段唱的那邊會重複歌詞補小節）
    const FORM = '- 固定這個結構：[Verse 1] [Chorus] [Verse 2] [Chorus] [Bridge] [Chorus]，段落標籤自己一行，每一段剛好四行（唱歌的機器照四小節一句走，少於四行它會自己重複歌詞把空拍補滿）；三次副歌一字不改。';
    function WRITE_RULES(L) {
        return [
            '- 每行要短：' + L.line + '，一口氣唱得完；寧可短，不要塞。',
            '- 副歌用重複的短句，一句 hook 反覆唱。',
            '- 口語、簡單、有態度就好，不用比喻、不用解釋發生了什麼。' + L.talk,
            '- 押韻大概押到就好，近似音也算。',
            '- 不要陽光打氣、不要中二台詞；這些詞一首最多出現一個：' + L.cliche + '。',
        ].join('\n');
    }
    function feel() { return { mood: S.sweet < 0.4 ? '甜、溫柔' : S.sweet > 0.6 ? '狠、帶刺' : '甜裡帶一點倔', pace: S.fast < 0.4 ? '慢' : S.fast > 0.6 ? '快' : '中速' }; }
    // 唱的人：一行就好（名字、幾歲、位置、一句話的樣子）。給整份人物檔模型會想把背景都寫進歌裡
    function whoIs(m) {
        if (!m) return '';
        const P = m.profile || {};
        return m.name + (m.age ? '，' + m.age + ' 歲' : '') + '，' + (m.role || '主唱') + '。' + (P.tagline || (m.trait ? '個性：' + m.trait + '。' : ''));
    }
    function crew() {
        const ms = S.R.get().members || [];
        return ms.map(x => x.name + '（' + (x.role || '') + '）').join('、');
    }
    const many = () => !!(S.crew && S.crew.length > 1);
    function singers() {
        if (!many()) return '唱的人：' + whoIs(S.member);
        const c = S.crew;
        return '整團 ' + c.length + ' 個人一起唱：' + c.map(x => x.name + '（' + (x.role || '') + (x.age ? '，' + x.age + ' 歲' : '') + '）').join('、') + '。'
            + '曲風描述的人聲那段要寫明是 ' + c.length + ' 個不同的聲音：主歌換人唱、副歌全員合唱加和聲，誰的音色適合哪段照他們的位置分；不要寫成一個人在唱。';
    }
    const styleNote = () => { try { return String(S.R.get().demo.styleNote || ''); } catch (e) { return ''; } };
    // 調音台那格「想要什麼樣的歌」：她用中文自己講，寫詞、整理曲風都最優先照它
    const wishOf = () => String(S.wish || '').trim();
    // 寫詞那通：system 放作詞的規矩和格式，user 放這次要的（感覺、誰唱、大概在講什麼、聲音起點）
    function lyricAsk() {
        const st = S.R.get(), m = S.member, sp = S.spark, tape = S.tape;
        const { mood, pace } = feel(), L = LANGS[S.lang] || LANGS.ko, team = st.team === 'girl' ? '女團' : '男團';
        const sys = [
            '你是韓國流行音樂的作詞人。替新人' + team + '寫一首' + L.name + '歌的 Demo 歌詞。好唱、好記最重要，意思簡單就好，不用解釋背景。',
            '寫法：',
            FORM,
            WRITE_RULES(L),
            '先在 <thinking></thinking> 裡想（這段不給經紀人看）：',
            '1. 副歌第一句：先想三個候選，挑最順口、最想跟著唱的那句。',
            '2. 打一份草稿，自己唸一遍：太長的行砍短、拗口的換掉、像在說明的刪掉；數一次每段是不是剛好四行。',
            SOUND_RULES,
            '想完之後只輸出定稿的那一首，格式如下（thinking 以外不要別的字）：',
            '<song><title>中文歌名</title><hook>副歌第一句（' + L.name + '）</hook><hook_zh>那句的中文意思</hook_zh><lyrics>整首' + L.name + '歌詞</lyrics><zh>整首每一行的中文意思，行數跟上面一樣、段落標籤照抄</zh><sound>這首的曲風描述（英文）</sound><tri>製作人 TRI 看完這首的一句評語（中文、話少、帶點毒舌的幽默、十五字內）</tri></song>',
        ].join('\n');
        const user = [
            '這次要的：',
            wishOf() ? '- 經紀人自己說想要的（最優先照這個，跟下面衝突時聽這個）：' + wishOf() : '',
            '- 感覺：' + mood + '，速度' + pace + '，' + tape.t + '。',
            '- ' + singers(),
            !many() && crew() ? '- 團員：' + crew() : '',
            '- 大概在講：' + (sp.life ? '練習生最近的事——' + sp.t : sp.t) + '（當個方向就好，不用照著寫）',
            '- 曲風描述的起點：' + soundBase(),
        ].filter(Boolean).join('\n');
        return [{ role: 'system', content: sys }, { role: 'user', content: user }];
    }
    function lyricParse(raw) {
        const out = [];
        String(raw || '').replace(/<song>([\s\S]*?)<\/song>/gi, (_, b) => {
            const g = (t) => { const m = b.match(new RegExp('<' + t + '>([\\s\\S]*?)<\\/' + t + '>', 'i')); return m ? m[1].trim() : ''; };
            const s = { title: g('title'), hook: g('hook'), hookZh: g('hook_zh'), lyrics: g('lyrics'), zh: g('zh'), tri: g('tri'), sound: g('sound') };
            if (s.lyrics && s.title) { s.lang = S && S.lang || 'ko'; out.push(s); }
            return '';
        });
        return out.slice(-1);
    }
    // ── 第三幕的改稿：紙上的記號（劃掉改寫／圈起來的備註／整首一句）整張交給 TRI，一通改完
    const lineArr = (t) => String(t || '').split('\n');
    const isSec = (l) => /^\s*\[.+\]\s*$/.test(l);
    function reviseAsk(s, marks) {
        const st = S.R.get(), K = lineArr(s.lyrics), Z = lineArr(s.zh), { mood, pace } = feel(), L = LANGS[s.lang || S.lang] || LANGS.ko;
        const items = marks.map((m, k) => {
            const kr = (K[m.ln] || '').trim(), z = (Z[m.ln] || '').trim();
            return (k + 1) + '. 「' + kr + '」' + (z && !isSec(z) ? '（' + z + '）' : '') + (m.kind === 'edit'
                ? ' → 劃掉了，旁邊寫：改成這個意思「' + m.text + '」'
                : ' → 圈起來，旁邊寫：「' + m.text + '」（說不清楚哪裡怪，由你判斷怎麼改）');
        });
        if (s.memo) items.push((marks.length + 1) + '. 整首：「' + s.memo + '」');
        const sys = [
            '你是韓國流行音樂的作詞人。經紀人在你寫的歌詞紙上做了記號，照記號把這首改好。',
            '改法：',
            '- 每個記號都要回應。經紀人寫的是想要的意思，不是歌詞：照那個意思重寫成能唱的' + L.name + '，跟前後句押得上（近似音也算）、長度跟原句差不多，她用的字眼不必照搬。圈起來的，你判斷怎麼改，真的不該動就不動、在回覆裡說為什麼。',
            '- 沒做記號的行盡量不動，只有為了接上改過的句子才動。副歌改了的話，每一次重複的副歌一起改。',
            FORM,
            WRITE_RULES(L),
            '輸出格式（不要別的字）：',
            '<song><title>歌名（不用改就照抄）</title><hook>副歌第一句（' + L.name + '）</hook><hook_zh>那句的中文意思</hook_zh><lyrics>改好的整首' + L.name + '歌詞</lyrics><zh>每一行的中文意思，行數跟上面一樣、段落標籤照抄</zh><tri>製作人 TRI 對這次改稿的一句話（中文、話少、帶點毒舌的幽默、十五字內）</tri></song>',
            '先在 <thinking></thinking> 裡想清楚再改（這段不給經紀人看）：',
            '1. 每個記號：經紀人到底不滿意什麼、想要的是什麼感覺。',
            '2. 每一句先想兩種改法，挑跟前後句接得最順、唱起來最自然的。',
            '3. 改完把動到的那幾段從頭連起來唱一遍，押韻、長度、語氣有斷掉的再修。',
            '每個記號後面接一句 TRI 的回覆：<reply n="記號編號">中文、話少、帶點毒舌的幽默、十五字內</reply>',
        ].join('\n');
        const user = [
            '這首是新人' + (st.team === 'girl' ? '女團' : '男團') + '的首張 Demo，曲風' + S.tape.t + '，感覺' + mood + '，速度' + pace + '。',
            singers(),
            '現在的歌：',
            '<song><title>' + s.title + '</title><lyrics>' + s.lyrics + '</lyrics><zh>' + s.zh + '</zh></song>',
            '我做的記號：',
            items.join('\n'),
        ].join('\n');
        return [{ role: 'system', content: sys }, { role: 'user', content: user }];
    }
    function replyParse(raw) {
        const out = {};
        String(raw || '').replace(/<reply\s+n\s*=\s*["']?(\d+)["']?\s*>([\s\S]*?)<\/reply>/gi, (_, n, t) => { out[+n] = t.trim(); return ''; });
        return out;
    }

    // ── 第四幕要唱的那一段（給唱歌那邊的英文描述＋歌詞）
    // 卡帶＋兩顆旋鈕算出來的聲音起點。甜狠旋鈕＝心情詞（官方那張表裡的）＋大小調＋唱法：只寫形容詞壓不住曲風本身的情緒，調性要寫死
    function soundBase() {
        const tape = S.tape, f = S.fast;
        const bpm = Math.max(66, Math.min(150, Math.round(f <= 0.5 ? 76 + (tape.bpm - 76) * (f / 0.5) : tape.bpm + (f - 0.5) * 28)));
        const cut = tape.custom ? -1 : tape.en.indexOf('. '), genre = cut < 0 ? tape.en : tape.en.slice(0, cut), kit = cut < 0 ? '' : tape.en.slice(cut + 2);
        const K = S.sweet < 0.4 ? { mood: 'Bright, Emotional, warm and tender', key: ' in G major', sing: 'soft, breathy and intimate, opening up warmly in the chorus' }
            : S.sweet > 0.6 ? { mood: 'Dark, Ominous, tense and cold from start to finish, a darker take on the genre', key: ' in D minor', sing: 'dry, close-mic, restrained, cold and cynical, building intensity into the final chorus' }
            : null;
        const groove = f < 0.4 ? ', slow, unhurried half-time feel' : f > 0.6 ? ', driving, energetic beat' : '';
        return ['In the style of ' + genre + '.', K ? 'Mood: ' + K.mood + '.' : '', kit ? kit + '.' : '', bpm + ' BPM' + (K ? K.key : '') + groove + '.', K ? 'Delivery: ' + K.sing + '.' : ''].filter(Boolean).join(' ');
    }
    // 唱歌那邊的整段：開頭類型、這首的聲音（寫詞那通寫的 song.sound，沒有就用起點）、人聲性別年紀、語言、長度。
    //   性別、年紀、語言一律由這裡寫死，不交給模型（只寫 young male 會混女聲、兩種性別都提會唱成對唱）
    function singPrompt(song) {
        if (song.raw) return String(song.raw);
        const team = S.R.get().team === 'girl' ? 'girl' : 'boy';
        const lang = LANGS[song.lang || S.lang] || LANGS.ko;
        const style = [
            'Modern K-pop ' + team + ' group song.',
            String(song.sound || '').trim() || soundBase(),
            VOICE_LOCK[team].replace('a K-pop idol group of ', 'a K-pop idol group of ' + (S.crew.length > 1 ? S.crew.length + ' ' : '')) + ' ' + lang.sing,
            S.crew.length > 1 ? 'Sung by ' + S.crew.length + ' distinct ' + (team === 'girl' ? 'female' : 'male') + ' voices trading lines: each verse is sung by a different member, and the whole group sings the chorus together with layered harmonies.' : '',
            S.spark && S.spark.en && !song.brief && (song.auto || !song.sound) ? 'The song is about ' + S.spark.en + '.' : '',
            song.lyrics ? '' : 'Write original lyrics with a short hook repeated in the chorus.',
            !song.lyrics && song.hook ? 'Chorus hook, sung exactly as written and repeated in every chorus: "' + song.hook + '"' : '',
            !song.lyrics && song.images ? 'Work these concrete images into the verses: ' + song.images.replace(/\s+/g, ' ').trim() + '.' : '',
            'Balanced studio mix with clear instrument separation and controlled dynamics, leaving room for the vocal.',
            song.lyrics ? 'A complete song of about two and a half minutes. Sing the lyrics in order, each line once, following the section tags. Polished studio demo.'
                : 'Structure: intro, verse, chorus, verse, chorus, bridge, final chorus, about two and a half minutes. Polished studio demo.',
        ].filter(Boolean).join('\n');
        return song.lyrics ? style + '\n\nLyrics:\n' + song.lyrics : style;
    }
    // 曲風描述怎麼寫（寫詞那通、聽完說哪裡不對那通共用）。照 Lyria 官方提示指南的順序
    const SOUND_RULES = [
        '<sound> 是給唱歌那台機器的曲風描述：英文、60～110 個字、寫成幾句完整的句子，照這個順序：曲風和年代 → 心情（Dark、Ominous、Melancholic、Bright、Euphoric 這類詞）→ 主要樂器和它們怎麼搭（鼓、低音、主旋律）→ 速度（幾 BPM）和調性 → 人聲怎麼唱（唱法、力度從頭到尾怎麼走）。',
        '- 聲音要像這個人、這件事：他是什麼樣的人、正在什麼地方做什麼、這首要讓人感覺到什麼，就寫成那樣的聲音；卡帶和旋鈕給的是起點，可以照這首調整。',
        '- 可以寫誰唱哪一段、用什麼音色和唱法（tenor、baritone、rap 這類），但不寫男女、年紀、語言（另外會補上）；不寫真實的歌手、團名、歌名。',
        '- 想避開的東西改成正面寫出想要的樣子，不寫 no、not、without（機器看不懂否定，寫了反而會加進去）。',
        '- 不用把音量和規模往上堆的詞（explosive、massive、stadium、anthem、epic、huge、wall of sound、supersaw 這類）：機器會把每個頻段推到紅線，破音、糊成一團。要有力量就寫清楚是哪個樂器在哪一段推上去；合成器寫清脆的撥弦或乾淨的和弦。',
    ].join('\n');

    // ── 畫面
    const $ = (k) => S && S.el.querySelector('[data-s="' + k + '"]');
    function triSay(txt, opts) {
        const box = $('say');
        if (!box) return;
        box.querySelector('.rsd-say-txt').textContent = txt;
        box.classList.toggle('is-think', !!(opts && opts.think));
        box.hidden = false;
    }
    function stage(html) { const el = $('stage'); if (el) el.innerHTML = html; return el; }
    function setAct(n) { S.act = n; S.el.dataset.act = String(n); }

    async function singerArt(m) {
        if (m.lead && (m.lead === 'yan' || m.lead === 'kui')) return COVER_ART + m.lead + '.webp';
        const C = win.VN_Cache || window.VN_Cache;
        if (C && C.get) {
            for (const store of ['sprite_cache', 'avatar_cache']) {
                try { const c = await C.get(store, m.name); if (c && c.url) return c.url; } catch (e) {}
            }
        }
        return '';
    }

    // 第一幕先抽練習生的生活碎片（小劇場、每週事件留下的，st.sparks），不夠三張才用 SPARKS 補
    function act1() {
        S.markHint = false;
        setAct(1);
        const life = pick((S.R.sparks && S.R.sparks()) || [], 3).map(x => ({ k: x.id, life: true, t: x.moment, who: x.who, from: x.from, heart: x.heart }));
        S.cards = life.concat(pick(SPARKS, 3 - life.length));
        triSay(life.length ? '這幾張是他們最近留下來的。挑一張，歌就寫這個。' : '挑一張。寫歌不用想太多，先有畫面。');
        stage(`<div class="rsd-cards">${S.cards.map((c, i) => c.life
            ? `<button type="button" class="rsd-card is-life" data-spark="${i}"><span class="rsd-card-who">${S.esc(c.who)}・${S.esc(c.from)}</span><b>${S.esc(c.t)}</b>${c.heart ? `<q>${S.esc(c.heart)}</q>` : ''}</button>`
            : `<button type="button" class="rsd-card" data-spark="${i}"><span class="rsd-card-ico">${S.fa(c.fa)}</span><b>${S.esc(c.t)}</b></button>`).join('')}</div>`);
    }
    function act2() {
        setAct(2);
        S.tape = S.tape || TAPES[0];
        triSay('「' + S.spark.t + '」……好。挑一卷帶子，旋鈕自己轉。');
        const knob = (k, l, r) => `<div class="rsd-knob" data-knob="${k}"><button type="button" class="rsd-knob-side" data-turn="${k}:-1">${l}</button><span class="rsd-knob-dial" data-dial="${k}" role="slider" tabindex="0" aria-label="${l}到${r}" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${Math.round(S[k] * 4)}"><i></i></span><button type="button" class="rsd-knob-side" data-turn="${k}:1">${r}</button></div>`;
        stage(`<div class="rsd-desk">
  <div class="rsd-tapes">${TAPES.map(t => `<button type="button" class="rsd-tape is-${t.c}${S.tape.k === t.k ? ' is-in' : ''}" data-tape="${t.k}"><span class="rsd-tape-label">${S.esc(t.t)}<small>像 ${S.esc(t.ref.split('〈')[0])} <span>〈${S.esc(t.ref.split('〈')[1] || '')}</span></small></span><span class="rsd-tape-reels"><i></i><i></i></span></button>`).join('')}<button type="button" class="rsd-tape is-blank${S.tape.custom ? ' is-in' : ''}" data-tape="custom"><span class="rsd-tape-label">自訂<small>${S.fa('fa-pen')} 自己寫風格</small></span><span class="rsd-tape-reels"><i></i><i></i></span></button></div>
  <input class="rsd-style-in" data-style maxlength="300" spellcheck="false" placeholder="自己寫風格：什麼曲風、什麼樂器、什麼感覺" value="${S.esc(S.tape.custom ? S.tape.note : styleNote())}"${S.tape.custom ? '' : ' hidden'}>
  <div class="rsd-desk-mid">  <div class="rsd-knobs">${knob('sweet', '甜', '狠')}${knob('fast', '慢', '快')}</div><div class="rsd-lang" role="radiogroup" aria-label="歌詞語言">${Object.keys(LANGS).map(k => `<button type="button" class="rsd-lang-btn${S.lang === k ? ' is-on' : ''}" data-lang="${k}" role="radio" aria-checked="${S.lang === k}">${LANGS[k].t}</button>`).join('')}</div></div>
  <div class="rsd-wish-box">
    <textarea class="rsd-wish" data-wish rows="2" maxlength="2000" spellcheck="false" placeholder="想要什麼樣的歌？自己說也行：誰唱哪段、什麼聲音、這首寫給誰……">${S.esc(S.wish || '')}</textarea>
    <button type="button" class="rsd-paper-link rsd-wish-raw" data-go="raw-go">${S.fa('fa-paper-plane')}原話直接送給機器</button>
  </div>
  <div class="rsd-row"><button type="button" class="rsd-go is-ghost" data-go="auto">${S.fa('fa-wand-magic-sparkles')}讓機器連詞一起寫</button><button type="button" class="rsd-go" data-go="write">${S.fa('fa-pen-nib')}請 TRI 寫詞</button></div>
</div>`);
        paintKnobs();
    }
    function paintKnobs() {
        ['sweet', 'fast'].forEach(k => { const d = S.el.querySelector('[data-dial="' + k + '"]'); if (d) { d.style.setProperty('--a', (-120 + S[k] * 240) + 'deg'); d.setAttribute('aria-valuenow', String(Math.round(S[k] * 4))); } });
    }
    // 機器自己寫詞時它看不懂中文：她寫的要先變成英文的曲風描述（連歌在唱什麼、什麼語氣都交代進去）
    // 讓機器連詞一起寫：TRI 先整理一通（曲風描述＋副歌那句＋幾個具體畫面），詞還是讓唱歌那台配著旋律自己寫。
    //   只給方向它寫出來的詞很空；整首詞都給它又會塞死、節奏亂。所以只定一句 hook 和幾個畫面，其他行它自己斷、自己押
    function autoAsk() {
        const st = S.R.get(), { mood, pace } = feel(), sp = S.spark, L = LANGS[S.lang] || LANGS.ko;
        const sys = [
            '你是製作人 TRI。要替新人團錄一首 Demo，歌詞讓唱歌那台機器配著旋律自己寫。你先把要給它的東西整理好：曲風描述、副歌那一句、幾個要寫進歌裡的具體畫面。' + (wishOf() ? '經紀人用中文講了他想要的，照他說的整理。' : ''),
            SOUND_RULES,
            '- 曲風描述最後補一兩句英文交代歌詞在唱什麼、什麼語氣：簡單、好記、有態度；只給方向，不要照字面翻經紀人的話，也不要把題目直接當歌詞。',
            '<hook> 是副歌那一句，機器每次副歌都會照唱：' + L.hook + '、順口、有意思，一聽就記得；不要直接把題目或靈感的字照搬。',
            '<images> 是三、四個要寫進主歌的具體東西（地方、物品、動作），英文、逗號隔開；從這首的靈感和唱的人身上找，要看得到摸得到，不要抽象的詞。',
            '先在 <thinking></thinking> 裡想（這段不給經紀人看）：要的聲音、誰唱哪段、歌在唱什麼；副歌那句先想三個候選挑最順口的；哪些畫面最像這首。',
            '想完只輸出：<sound>整段曲風描述（英文）</sound><hook>副歌那一句</hook><images>三、四個具體畫面（英文，逗號隔開）</images><title>中文歌名</title><tri>TRI 對經紀人說的一句話（中文、話少、帶點毒舌的幽默、十五字內）</tri>',
        ].join('\n');
        const user = [
            wishOf() ? '經紀人說：' + wishOf() : '',
            '新人' + (st.team === 'girl' ? '女團' : '男團') + '的首張 Demo。' + singers() + (!many() && crew() ? '團員：' + crew() + '。' : ''),
            sp && sp.t ? '靈感：' + (sp.life ? '練習生最近的事——' : '') + sp.t + '（當個方向就好）' : '',
            '卡帶和旋鈕：' + S.tape.t + '，感覺' + mood + '，速度' + pace + '。' + L.name + '歌詞。起點：' + soundBase(),
        ].filter(Boolean).join('\n');
        return [{ role: 'system', content: sys }, { role: 'user', content: user }];
    }
    async function autoBrief() {
        if (S.briefing) return;
        const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
        S.briefing = true; S.autoSong = null;
        triSay(wishOf() ? '我把你說的翻成機器聽得懂的。' : '我先替機器把方向定好。', { think: true });
        stage('<div class="rsd-scribble"><span></span><span></span><span></span></div>');
        let raw = '';
        try {
            if (!SP) throw new Error('nospeak');
            raw = await SP.ask(autoAsk(), { task: 'raw_studio', preset: false, label: '錄音室整理要求' });
        } catch (e) { console.warn('[RAW 錄音室] 整理要求沒成功', e); }
        if (!S || S.act !== 2) return;
        S.briefing = false;
        const g = (t) => { const m = String(raw || '').match(new RegExp('<' + t + '>([\\s\\S]*?)<\\/' + t + '>', 'i')); return m ? m[1].trim() : ''; };
        const sound = g('sound');
        if (!sound) { act2(); triSay('……沒聽懂你要什麼。再說一次？'); return; }
        S.autoSong = { title: g('title') || S.tape.t + ' Demo', lyrics: '', zh: '', auto: true, brief: true, lang: S.lang, sound, hook: g('hook').replace(/["“”]/g, '').trim(), images: g('images') };
        triSay(g('tri') || '懂了。進去吧。');
        stage(`<div class="rsd-row"><button type="button" class="rsd-go is-ghost" data-go="desk">${S.fa('fa-arrow-left')}回調音台</button><button type="button" class="rsd-go" data-go="auto-go">${S.fa('fa-microphone')}進棚</button></div>`);
    }
    async function act3() {
        setAct(3);
        stage('<div class="rsd-scribble"><span></span><span></span><span></span></div>');
        triSay('給我一點時間。', { think: true });
        const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
        let songs = [];
        try {
            if (!SP) throw new Error('nospeak');
            const raw = await SP.ask(lyricAsk(), { task: 'raw_studio', preset: false, label: '錄音室寫歌' });
            songs = lyricParse(raw);
        } catch (e) { console.warn('[RAW 錄音室] 寫詞沒成功', e); }
        if (!S || S.act !== 3) return;
        if (!songs.length) {
            triSay('……寫不出來。今天腦袋打結，等一下再試。');
            stage(`<div class="rsd-row"><button type="button" class="rsd-go" data-go="write">${S.fa('fa-rotate-right')}再請她寫一次</button><button type="button" class="rsd-go is-ghost" data-go="own">${S.fa('fa-book-open')}用我自己的詞</button></div>`);
            return;
        }
        S.songs = songs;
        S.openSong = 0;
        S.pop = null; S.revising = false; S.dealt = false; S.markHint = true;
        triSay('寫好了。哪句不順眼就點它，劃掉、圈起來都行，標完推給我改。');
        paintSongs();
    }
    // 紙上的記號：一行最多一個（edit＝劃掉改寫、note＝圈起來寫一句）；s.memo＝整首一句。點一行先跳小單子（S.pop）
    const CIRCLE = '<svg class="rsd-circle" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M34 9C92-1 180 3 194 22C205 40 150 58 96 56C40 55 2 46 6 28C9 14 42 5 76 4"/></svg>';
    function popHtml(mode, marked) {
        if (mode === 'menu') return `<div class="rsd-pop">
  <button type="button" class="rsd-pop-btn" data-mk="edit">${S.fa('fa-pen')}劃掉改寫</button>
  <button type="button" class="rsd-pop-btn" data-mk="note">${S.fa('fa-circle-notch')}圈起來說一聲</button>
  ${marked ? `<button type="button" class="rsd-pop-btn" data-mk="erase">${S.fa('fa-eraser')}擦掉</button>` : ''}
  <button type="button" class="rsd-pop-x" data-mk="cancel" aria-label="不標了">${S.fa('fa-xmark')}</button>
</div>`;
        const ph = mode === 'edit' ? '想改成什麼意思？中文就好' : mode === 'memo' ? '整首聽起來怎麼樣？' : '哪裡怪怪的？說不清楚也沒關係';
        return `<div class="rsd-pop is-write"><input class="rsd-pop-in" data-pop-in maxlength="80" placeholder="${ph}" enterkeyhint="done"><button type="button" class="rsd-pop-btn is-ok" data-mk="ok">寫上去</button><button type="button" class="rsd-pop-x" data-mk="cancel" aria-label="算了">${S.fa('fa-xmark')}</button></div>`;
    }
    function zhLines(s) {
        const a = lineArr(s.lyrics), b = lineArr(s.zh), pop = S.pop;
        return a.map((l, i) => {
            if (isSec(l)) return `<p class="rsd-sec">${S.esc(l.replace(/[\[\]]/g, ''))}</p>`;
            if (!l.trim()) return '';
            const mk = (s.marks || []).find(m => m.ln === i), nw = S.fresh === i ? ' is-new' : '';
            const chg = s.changed && s.changed.indexOf(i) >= 0 ? ' is-changed' + (S.freshRev ? ' is-new' : '') : '';
            return `<div class="rsd-ln${mk ? ' is-' + mk.kind : ''}${chg}${pop && pop.ln === i ? ' is-pop' : ''}">
  <button type="button" class="rsd-ln-hit${nw}" data-ln="${i}"><span>${S.esc(l)}</span><small>${S.esc(b[i] && !isSec(b[i]) ? b[i] : '')}</small>${mk && mk.kind === 'note' ? CIRCLE : ''}</button>
  ${mk && mk.kind === 'edit' ? `<em class="rsd-pen${nw}">${S.esc(mk.text)}</em>` : ''}${mk && mk.kind === 'note' ? `<em class="rsd-sticky${nw}">${S.esc(mk.text)}</em>` : ''}
  ${s.replies && s.replies[i] ? `<p class="rsd-reply">TRI：${S.esc(s.replies[i])}</p>` : ''}
  ${pop && pop.ln === i ? popHtml(pop.mode, !!mk) : ''}
</div>`;
        }).join('');
    }
    function paperFoot(s) {
        const n = (s.marks || []).length + (s.memo ? 1 : 0), pop = S.pop;
        if (S.revising) return '<p class="rsd-paper-tri is-busy">TRI 拿著紅筆在改……</p>';
        return `${s.memo ? `<em class="rsd-sticky is-memo${S.fresh === 'all' ? ' is-new' : ''}">整首：${S.esc(s.memo)}</em>` : ''}${s.memoReply ? `<p class="rsd-reply">TRI：${S.esc(s.memoReply)}</p>` : ''}
  ${pop && pop.ln === 'all' ? popHtml('memo') : ''}
  <p class="rsd-paper-tri">TRI：${S.esc(s.tri || '……')}</p>
  <div class="rsd-paper-acts">
    ${n ? `<button type="button" class="rsd-go" data-go="revise">${S.fa('fa-pen-nib')}交給 TRI 改（${n} 處）</button>` : ''}
    <button type="button" class="rsd-go${n ? ' is-ghost' : ''}" data-go="sing">${S.fa('fa-microphone')}就唱這首</button>
    <span class="rsd-paper-small">
      ${s.memo || (pop && pop.ln === 'all') ? '' : `<button type="button" class="rsd-paper-link" data-go="memo">${S.fa('fa-note-sticky')}整首寫一句</button>`}
      ${s.prev ? `<button type="button" class="rsd-paper-link" data-go="undo-rev">${S.fa('fa-rotate-left')}退回上一版</button>` : ''}
      <button type="button" class="rsd-paper-link" data-go="rewrite">${S.fa('fa-rotate-right')}整首重寫</button>
    </span>
  </div>`;
    }
    function paintSongs() {
        const open = S.openSong, old = S.el.querySelector('.rsd-lyric'), top = old && S.painted === open ? old.scrollTop : 0;
        const still = S.dealt; S.dealt = true;
        stage(`<div class="rsd-papers${open >= 0 ? ' has-open' : ''}${still ? ' is-still' : ''}">${S.songs.map((s, i) => `<div class="rsd-paper${open === i ? ' is-open' : ''}${open === i && S.revising ? ' is-busy' : ''}">
  <button type="button" class="rsd-paper-top" data-song="${i}" aria-expanded="${open === i}"><b>${S.esc(s.title)}</b><span class="rsd-hook">${S.esc(s.hook)}</span><small>${S.esc(s.hookZh)}</small></button>
  ${open === i ? `<div class="rsd-lyric">${zhLines(s)}</div>${paperFoot(s)}` : ''}
</div>`).join('')}</div>
<button type="button" class="rsd-notebook" data-go="own">${S.fa('fa-book-open')}<span>我自己的歌詞本</span></button>`);
        S.painted = open;
        const ly = S.el.querySelector('.rsd-lyric');
        if (ly && top) ly.scrollTop = top;
        const pop = S.el.querySelector('.rsd-pop');
        if (ly && pop && ly.contains(pop)) {   // 小單子被紙的下緣切掉就把紙往上捲一點（不用 scrollIntoView：會連外層 overflow:hidden 的框一起捲）
            const d = pop.getBoundingClientRect().bottom - ly.getBoundingClientRect().bottom + 8;
            if (d > 0) ly.scrollTop += d;
        }
        const inp = S.el.querySelector('[data-pop-in]');
        if (inp) { const mk = S.pop && curSong() && (curSong().marks || []).find(m => m.ln === S.pop.ln && m.kind === S.pop.mode); inp.value = S.pop.ln === 'all' ? (curSong().memo || '') : mk ? mk.text : ''; inp.focus({ preventScroll: true }); }
    }
    const curSong = () => S.songs && S.songs[S.openSong];
    function markSet(text) {
        const s = curSong(), p = S.pop;
        if (!s || !p) return;
        text = String(text || '').trim();
        if (p.ln === 'all') { s.memo = text; S.fresh = text ? 'all' : null; }
        else {
            s.marks = (s.marks || []).filter(m => m.ln !== p.ln);
            if (text) { s.marks.push({ ln: p.ln, kind: p.mode, text }); s.marks.sort((a, b) => a.ln - b.ln); S.fresh = p.ln; }
        }
        S.pop = null;
        if (text) triSay(p.mode === 'edit' ? pick(['劃掉了？行，我看你要什麼。', '嗯，這句我也不太滿意。', '……你字好醜。我看得懂就好。'], 1)[0] : p.ln === 'all' ? '整首的感覺，收到。' : pick(['圈起來了。我等一下看。', '說不清楚沒關係，我聽得出來。'], 1)[0]);
        paintSongs();
        S.fresh = null;
    }
    async function revise() {
        const i = S.openSong, s = curSong();
        if (!s || S.revising) return;
        const marks = (s.marks || []).filter(m => m.text);
        if (!marks.length && !s.memo) return;
        const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
        S.revising = true; S.pop = null;
        paintSongs();
        triSay('紅筆給我。', { think: true });
        let out = null, rep = {};
        try {
            if (!SP) throw new Error('nospeak');
            const raw = await SP.ask(reviseAsk(s, marks), { task: 'raw_studio', preset: false, label: '錄音室改詞' });
            out = lyricParse(raw)[0] || null; rep = replyParse(raw);
        } catch (e) { console.warn('[RAW 錄音室] 改詞沒成功', e); }
        if (!S || S.act !== 3) return;
        S.revising = false;
        if (!out || S.songs[i] !== s) { if (!out) triSay('……改不動。紙先還你，記號都還在。'); if (S.songs) paintSongs(); return; }
        const oldK = lineArr(s.lyrics), newK = lineArr(out.lyrics), last = Math.max(0, newK.length - 1);
        const changed = newK.map((l, j) => l.trim() && !isSec(l) && l.trim() !== (oldK[j] || '').trim() ? j : -1).filter(j => j >= 0);
        const replies = {};
        marks.forEach((m, k) => { if (rep[k + 1]) replies[Math.min(m.ln, last)] = rep[k + 1]; });
        S.songs[i] = Object.assign(out, { lang: s.lang || out.lang, sound: s.sound || out.sound || '', marks: [], memo: '', changed, replies, memoReply: s.memo ? rep[marks.length + 1] || '' : '', prev: { title: s.title, hook: s.hook, hookZh: s.hookZh, lyrics: s.lyrics, zh: s.zh, tri: s.tri, sound: s.sound, lang: s.lang, marks: s.marks, memo: s.memo } });
        triSay(out.tri || '改好了。畫黃的是動過的。');
        S.freshRev = true; paintSongs(); S.freshRev = false;
    }
    function ownBook() {
        S.openSong = -1;
        const prev = S.own || { title: '', lyrics: '' };
        triSay('你自己寫的？……拿來我看。韓文或英文，中文它唱不了。');
        stage(`<div class="rsd-book">
  <input class="rsd-book-title" data-own="title" maxlength="30" placeholder="歌名" value="${S.esc(prev.title)}">
  <textarea class="rsd-book-body" data-own="lyrics" spellcheck="false" placeholder="[Verse 1]&#10;……&#10;[Chorus]&#10;……">${S.esc(prev.lyrics)}</textarea>
  <div class="rsd-row"><button type="button" class="rsd-go is-ghost" data-go="back-songs">${S.fa('fa-arrow-left')}還是看她寫的</button><button type="button" class="rsd-go" data-go="sing-own">${S.fa('fa-microphone')}就唱這首</button></div>
  <p class="rsd-err" data-s="err" hidden></p>
</div>`);
    }

    async function act4(song) {
        setAct(4);
        S.song = song;
        S.take = { round: 0, hits: 0, done: false, blob: null, err: '' };
        const m = S.member, many = S.crew.length > 1;
        triSay(many ? '全部進去。我叫到誰，誰就給我專心。' : m.name + '，進去吧。我說停你就停。');
        const art = await singerArt(m);
        if (!S || S.act !== 4) return;
        const sg = $('singer');
        sg.innerHTML = art ? `<img src="${S.esc(art)}" alt="" draggable="false">` : `<div class="rsd-ghost">${S.esc(m.name.slice(-1))}</div>`;
        sg.hidden = false;
        S.el.classList.add('is-booth');
        const myRun = ++S.run;
        sing(singPrompt(song), () => S && S.run === myRun).then(b => { if (S && S.run === myRun) { S.take.blob = b; S.take.done = true; nextRound(); } })
            .catch(e => { if (S && S.run === myRun && e.message !== 'closed') { S.take.err = e.message; S.take.done = true; nextRound(); } });
        await sleep(1400);
        if (S && S.run === myRun) nextRound();
    }
    function nextRound() {
        const t = S.take;
        if (S.act !== 4 || t.busy) return;
        if (t.done && t.round >= 3) { finishTake(); return; }
        if (t.round >= 7) { triSay(pick(WAIT, 1)[0], { think: true }); stage('<div class="rsd-wait"><span></span><span></span><span></span></div>'); return; }
        t.round++;
        t.cue = pick(CUES, 1)[0];
        t.who = S.crew.length > 1 ? pick(S.crew, 1)[0] : S.member;
        triSay((S.crew.length > 1 ? t.who.name + '，' : '') + t.cue.tri);
        stage(`${tracks(t.who)}<div class="rsd-dirs">${DIRS.map(d => `<button type="button" class="rsd-dir" data-dir="${d.k}">${S.fa(d.fa)}<b>${d.t}</b></button>`).join('')}</div>`);
    }
    // 控音台上一人一軌：只有一個人時不畫
    function tracks(on) {
        if (S.crew.length < 2) return '';
        return `<div class="rsd-tracks">${S.crew.map(x => `<span class="rsd-track${on && on.id === x.id ? ' is-on' : ''}"><i></i><b>${S.esc(x.name)}</b><small>${S.esc(x.role || '')}</small></span>`).join('')}</div>`;
    }
    function answer(k) {
        const t = S.take;
        if (!t.cue || t.busy) return;
        const ok = k === t.cue.right;
        if (ok) t.hits++;
        t.busy = true;
        S.el.classList.toggle('is-hit', ok);
        triSay(ok ? HIT[k] : pick(MISS, 1)[0]);
        stage(tracks(t.who));
        setTimeout(() => { if (!S) return; S.el.classList.remove('is-hit'); t.busy = false; t.cue = null; nextRound(); }, 1700);
    }
    function gradeOf() {
        const st = S.R.get(), t = S.take, c = S.crew.length ? S.crew : [S.member];
        const avg = (k, d) => c.reduce((a, x) => a + (x[k] == null ? d : x[k]), 0) / c.length;
        const base = (st.demo.quality || 50) * 0.5 + avg('vocal', 30) * 0.25 + (avg('mood', 60) + avg('sta', 60)) * 0.08;
        const score = Math.round(Math.max(0, Math.min(100, base + t.hits * 7 - (t.round - t.hits) * 2)));
        return { score, grade: score >= 85 ? 'S' : score >= 68 ? 'A' : 'B' };
    }
    async function finishTake() {
        const t = S.take;
        if (t.err) {
            setAct(5);
            S.el.classList.remove('is-booth'); $('singer').hidden = true;
            if (t.err === 'nokey') triSay('機器還沒插電。去設置的「語音 → 音樂」那格，把鑰匙接上再來。');
            else triSay(t.err + '今天先這樣，詞我幫你收著。');
            stage(`<div class="rsd-row"><button type="button" class="rsd-go" data-go="resing">${S.fa('fa-rotate-right')}再進棚一次</button><button type="button" class="rsd-go is-ghost" data-go="close">${S.fa('fa-door-open')}先回去</button></div>`);
            return;
        }
        const g = gradeOf();
        S.result = Object.assign({ id: 'raw_' + Date.now().toString(36), at: Date.now() }, g);
        try { await songPut(S.result.id, t.blob); } catch (e) { console.warn('[RAW 錄音室] 歌沒存進資料庫', e); }
        act5(t.blob);
    }
    function act5(blob, saved) {
        setAct(5);
        S.el.classList.remove('is-booth');
        const sg = $('singer'); if (sg) sg.hidden = true;
        if (S.url) URL.revokeObjectURL(S.url);
        S.url = blob ? URL.createObjectURL(blob) : '';
        const r = saved || S.result, song = saved || S.song;
        const say = saved ? '這首。要再聽一次？' : r.grade === 'S' ? '……好。這首我會拿去給前輩們聽。' : r.grade === 'A' ? '能用。有兩個地方我還是不爽，但能用。' : '粗。但粗得還算誠實。';
        triSay(say);
        stage(`<div class="rsd-out">
  <div class="rsd-cd${S.url ? '' : ' is-empty'}"><div class="rsd-cd-disc"></div><div class="rsd-cd-case"><b>${S.esc(song.title || '首張 Demo')}</b><span>${S.esc(S.crew.length > 1 ? S.crew.map(x => x.name).join('、') : S.member.name)}</span><em>${S.esc(r.grade || '')}</em></div></div>
  ${S.url ? `<audio data-s="audio" src="${S.url}" preload="auto"></audio>` : '<p class="rsd-note">這首的錄音檔不在這台裝置上。</p>'}
  <div class="rsd-row">
    ${S.url ? `<button type="button" class="rsd-go is-ghost" data-go="play">${S.fa('fa-play')}播放</button>` : ''}
    ${saved ? `<button type="button" class="rsd-go is-ghost" data-go="again">${S.fa('fa-rotate-left')}重新做一首</button>` : `<button type="button" class="rsd-go is-ghost" data-go="fix">${S.fa('fa-sliders')}聲音不對</button><button type="button" class="rsd-go is-ghost" data-go="resing">${S.fa('fa-rotate-right')}重錄</button><button type="button" class="rsd-go" data-go="final">${S.fa('fa-compact-disc')}定稿</button>`}
  </div>
</div>`);
    }
    const FIXES = [
        { k: 'noisy', t: '太吵' }, { k: 'chill', t: '太悠閒' }, { k: 'happy', t: '太開心' }, { k: 'flat', t: '太單調' },
        { k: 'slow', t: '太慢' }, { k: 'fast', t: '太快' }, { k: 'soft', t: '人聲太軟' }, { k: 'harsh', t: '人聲太兇' },
    ];
    function fixPanel() {
        S.fix = { picks: [] };
        triSay('哪裡不對？點幾個，或直接說。');
        stage(`<div class="rsd-fix">
  <div class="rsd-fix-chips">${FIXES.map(f => `<button type="button" class="rsd-chip" data-fix="${f.k}" aria-pressed="false">${f.t}</button>`).join('')}</div>
  <input class="rsd-pop-in rsd-fix-in" data-fix-in maxlength="120" placeholder="還有呢？想要什麼感覺，自己說也行" enterkeyhint="send">
  <div class="rsd-row"><button type="button" class="rsd-go is-ghost" data-go="fix-cancel">${S.fa('fa-arrow-left')}算了</button><button type="button" class="rsd-go" data-go="fix-send">${S.fa('fa-headphones')}交給 TRI</button></div>
</div>`);
    }
    function soundAsk(song, said) {
        const st = S.R.get();
        const sys = [
            '你是製作人 TRI。經紀人聽完這首 Demo，說聲音哪裡不對勁。照他說的把曲風描述改好，讓下一次錄出來對勁。',
            SOUND_RULES,
            '先在 <thinking></thinking> 裡想（這段不給經紀人看）：他說的不對勁，在聲音上是哪幾個東西造成的（哪個樂器、速度、混音的質感、唱法）；要拿掉什麼、換成什麼；其他對的地方留著。',
            '想完只輸出：<sound>改好的整段曲風描述</sound><tri>TRI 對經紀人說的一句話（中文、話少、帶點毒舌的幽默、十五字內）</tri>',
        ].join('\n');
        const user = [
            '這首：《' + (song.title || '首張 Demo') + '》，新人' + (st.team === 'girl' ? '女團' : '男團') + '的首張 Demo。' + (song.hookZh ? '副歌在唱：「' + song.hookZh + '」。' : ''),
            singers(),
            S.spark && S.spark.t ? '寫的事：' + S.spark.t : '',
            '現在的曲風描述：',
            String(song.sound || '').trim() || soundBase(),
            '經紀人聽完說：' + said,
        ].filter(Boolean).join('\n');
        return [{ role: 'system', content: sys }, { role: 'user', content: user }];
    }
    async function fixSend() {
        if (!S.fix || S.fix.busy) return;
        const picks = FIXES.filter(f => S.fix.picks.indexOf(f.k) >= 0).map(f => f.t);
        const own = ((S.el.querySelector('[data-fix-in]') || {}).value || '').trim();
        if (!picks.length && !own) { triSay('你得說點什麼，我又不會讀心。'); return; }
        const said = picks.concat(own ? [own] : []).join('；');
        const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
        S.fix.busy = true;
        triSay('……我再聽一次。', { think: true });
        stage('<div class="rsd-wait"><span></span><span></span><span></span></div>');
        let raw = '';
        try {
            if (!SP) throw new Error('nospeak');
            raw = await SP.ask(soundAsk(S.song, said), { task: 'raw_studio', preset: false, label: '錄音室改聲音' });
        } catch (e) { console.warn('[RAW 錄音室] 改聲音沒成功', e); }
        if (!S || S.act !== 5 || !S.fix) return;
        S.fix.busy = false;
        const m = String(raw || '').match(/<sound>([\s\S]*?)<\/sound>/i), t = String(raw || '').match(/<tri>([\s\S]*?)<\/tri>/i);
        if (!m || !m[1].trim()) { fixPanel(); triSay('……想不出來。等一下再問我。'); return; }
        S.song = Object.assign({}, S.song, { sound: m[1].trim(), raw: '' });   // 原話直接送的那首，改過聲音後改走整理好的描述
        S.fix = null;
        triSay((t && t[1].trim()) || '改好了。再進去一次。');
        stage(`<div class="rsd-row"><button type="button" class="rsd-go is-ghost" data-go="fix-cancel">${S.fa('fa-arrow-left')}先不錄</button><button type="button" class="rsd-go" data-go="resing">${S.fa('fa-microphone')}照這樣重錄</button></div>`);
    }
    function finalize() {
        const R = S.R, st = R.get(), r = S.result, song = S.song;
        st.demo.song = { id: r.id, at: r.at, title: song.title, hook: song.hook || '', lyrics: song.lyrics || '', zh: song.zh || '', tape: S.tape.k, styleNote: S.tape.custom ? S.tape.note : '', lang: song.lang || S.lang, sound: song.sound || '', spark: S.spark.k, sweet: S.sweet, fast: S.fast, singer: S.member.id, singers: S.crew.map(x => x.id), grade: r.grade, score: r.score };
        st.demo.quality = Math.max(st.demo.quality || 0, r.score);
        st.demo.grade = r.grade;
        if (S.spark.life && R.useSpark) R.useSpark(S.spark.k);   // 寫成歌的碎片收起來，下次不再抽到
        st.demo.song.sparkText = S.spark.t; st.demo.song.sparkWho = S.spark.who || '';
        R.finalizeDemo(S.sweet <= 0.5 && S.fast <= 0.5 ? 'clean' : 'stage');   // 慢又甜＝清唱版（唱的選項穩）；其他＝舞台版（跳的選項穩）
        S.el.classList.add('is-final');
        triSay('收好。這是你們的第一張。');
        const cd = S.el.querySelector('.rsd-cd'); if (cd) cd.classList.add('is-open');
        const row = S.el.querySelector('.rsd-out .rsd-row');
        if (row) row.innerHTML = `<button type="button" class="rsd-go is-ghost" data-go="play">${S.fa('fa-play')}播放</button><button type="button" class="rsd-go" data-go="close">${S.fa('fa-check')}收進抽屜</button>`;
        if (S.toast) S.toast('Demo 定稿：' + (song.title || '首張 Demo'), 'good');
    }

    function onClick(e) {
        const t = e.target;
        const c = t.closest('[data-spark]'); if (c && S.act === 1) { S.spark = S.cards[+c.dataset.spark]; c.classList.add('is-pick'); setTimeout(() => S && act2(), 450); return; }
        const tp = t.closest('[data-tape]'); if (tp) {
            S.tape = tp.dataset.tape === 'custom' ? customTape(styleNote()) : (TAPES.find(x => x.k === tp.dataset.tape) || S.tape);
            const si = S.el.querySelector('[data-style]'); if (si) { si.hidden = !S.tape.custom; if (S.tape.custom) si.focus({ preventScroll: true }); } S.el.querySelectorAll('.rsd-tape').forEach(b => b.classList.toggle('is-in', b === tp)); triSay(S.tape.say || S.tape.t + '。'); return; }
        const lg = t.closest('[data-lang]'); if (lg && LANGS[lg.dataset.lang]) { S.lang = lg.dataset.lang; S.el.querySelectorAll('[data-lang]').forEach(b => { b.classList.toggle('is-on', b === lg); b.setAttribute('aria-checked', String(b === lg)); }); triSay(S.lang === 'en' ? '英文？行。你聽得懂，比較好挑我毛病。' : S.lang === 'mix' ? '韓英摻。副歌你聽得懂，主歌就當氣氛。' : '韓文。聽起來最像真的，但你聽不懂別怪我。'); return; }
        const tn = t.closest('[data-turn]'); if (tn) { const [k, d] = tn.dataset.turn.split(':'); S[k] = Math.max(0, Math.min(1, S[k] + (+d) * 0.25)); paintKnobs(); return; }
        const sg = t.closest('[data-song]'); if (sg) {
            const i = +sg.dataset.song; S.openSong = S.openSong === i ? -1 : i; S.pop = null;
            if (S.openSong >= 0 && !S.markHint) { S.markHint = true; triSay('哪句不順眼就點它。劃掉、圈起來都行，標完整張推給我改。'); }
            paintSongs(); return;
        }
        const ln = t.closest('[data-ln]'); if (ln && S.act === 3 && !S.revising) { const i = +ln.dataset.ln; S.pop = S.pop && S.pop.ln === i ? null : { ln: i, mode: 'menu' }; paintSongs(); return; }
        const mk = t.closest('[data-mk]'); if (mk && S.pop) {
            const k = mk.dataset.mk;
            if (k === 'edit' || k === 'note') { S.pop.mode = k; paintSongs(); }
            else if (k === 'ok') markSet((S.el.querySelector('[data-pop-in]') || {}).value);
            else if (k === 'erase') { const s = curSong(); if (s) s.marks = (s.marks || []).filter(m => m.ln !== S.pop.ln); S.pop = null; paintSongs(); }
            else { S.pop = null; paintSongs(); }
            return;
        }
        const dr = t.closest('[data-dir]'); if (dr) { answer(dr.dataset.dir); return; }
        const fx = t.closest('[data-fix]'); if (fx && S.fix) {
            const k = fx.dataset.fix, i = S.fix.picks.indexOf(k);
            if (i >= 0) S.fix.picks.splice(i, 1); else S.fix.picks.push(k);
            fx.setAttribute('aria-pressed', String(i < 0)); fx.classList.toggle('is-on', i < 0);
            return;
        }
        const go = t.closest('[data-go]');
        if (!go) return;
        switch (go.dataset.go) {
            case 'write': if (S.tape.custom && !S.tape.note) { triSay('自訂那卷還是空白的。寫點什麼再來。'); break; } act3(); break;
            case 'auto': if (S.tape.custom && !S.tape.note) { triSay('自訂那卷還是空白的。寫點什麼再來。'); break; } S.songs = null; autoBrief(); break;
            case 'auto-go': if (S.autoSong) act4(S.autoSong); break;
            case 'raw-go': if (!wishOf()) { triSay('紙是空的。先寫點什麼。'); break; } S.songs = null; act4({ title: S.tape.t + ' Demo', lyrics: '', zh: '', auto: true, raw: wishOf(), lang: S.lang }); break;
            case 'desk': act2(); break;
            case 'own': ownBook(); break;
            case 'back-songs': if (S.songs && S.songs.length) { S.openSong = 0; triSay('回來了？紙在這。'); paintSongs(); } else act3(); break;
            case 'rewrite': act3(); break;
            case 'sing': S.pop = null; act4(S.songs[S.openSong]); break;
            case 'revise': revise(); break;
            case 'memo': S.pop = { ln: 'all', mode: 'memo' }; paintSongs(); break;
            case 'undo-rev': { const s = curSong(); if (s && s.prev) { S.songs[S.openSong] = Object.assign({}, s.prev); S.pop = null; triSay('退回去了。你確定？……隨你。'); paintSongs(); } break; }
            case 'sing-own': {
                const title = (S.el.querySelector('[data-own="title"]') || {}).value || '', lyrics = (S.el.querySelector('[data-own="lyrics"]') || {}).value || '';
                S.own = { title: title.trim(), lyrics: lyrics.trim() };
                const err = $('err');
                if (!S.own.lyrics) { if (err) { err.textContent = '本子還是空的。'; err.hidden = false; } return; }
                if (/[一-鿿]/.test(S.own.lyrics) && !/[가-힯]/.test(S.own.lyrics)) { if (err) { err.textContent = '全是中文，機器唱不了。換成韓文（或英文）再來。'; err.hidden = false; } return; }
                act4({ title: S.own.title || '無題', lyrics: S.own.lyrics, own: true, lang: !/[가-힯]/.test(S.own.lyrics) ? 'en' : (S.own.lyrics.match(/[A-Za-z]+/g) || []).length > 12 ? 'mix' : 'ko' });
                break;
            }
            case 'resing': act4(S.song); break;
            case 'fix': fixPanel(); break;
            case 'fix-send': fixSend(); break;
            case 'fix-cancel': S.fix = null; act5(S.take && S.take.blob); break;
            case 'play': { const a = $('audio'); if (a) { if (a.paused) { a.play().catch(() => {}); go.innerHTML = S.fa('fa-pause') + '暫停'; S.el.classList.add('is-playing'); } else { a.pause(); go.innerHTML = S.fa('fa-play') + '播放'; S.el.classList.remove('is-playing'); } } break; }
            case 'final': finalize(); break;
            case 'again': S.songs = null; S.song = null; act1(); break;
            case 'close': close(); break;
        }
    }
    function onKey(e) {
        if (S && e.target.matches && e.target.matches('[data-fix-in]')) {
            if (e.isComposing || e.keyCode === 229) return;
            if (e.key === 'Enter') { e.preventDefault(); fixSend(); }
            return;
        }
        if (S && e.target.matches && e.target.matches('[data-pop-in]')) {
            if (e.isComposing || e.keyCode === 229) return;   // 中文輸入法選字時的 Enter 不算送出
            if (e.key === 'Enter') { e.preventDefault(); markSet(e.target.value); }
            else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); S.pop = null; paintSongs(); }
            return;
        }
        const d = e.target.closest && e.target.closest('[data-dial]');
        if (!d || !S) return;
        const k = d.dataset.dial, step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        S[k] = Math.max(0, Math.min(1, S[k] + step * 0.25)); paintKnobs();
    }
    // 旋鈕可以直接拖：左右拖＝轉
    function onDown(e) {
        const d = e.target.closest && e.target.closest('[data-dial]');
        if (!d || !S) return;
        const k = d.dataset.dial, x0 = e.clientX, v0 = S[k];
        const mv = (ev) => { S[k] = Math.max(0, Math.min(1, Math.round((v0 + (ev.clientX - x0) / 160) * 4) / 4)); paintKnobs(); };
        const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); };
        document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
    }
    // 視差：三層跟著指標錯開（跟封面同一套做法）
    const PX = { raf: 0, tx: 0, ty: 0, cx: 0, cy: 0 };
    function onMove(e) {
        if (!S || e.pointerType === 'touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const b = S.el.getBoundingClientRect();
        PX.tx = Math.max(-1, Math.min(1, ((e.clientX - b.left) / (b.width || 1) - 0.5) * 2));
        PX.ty = Math.max(-1, Math.min(1, ((e.clientY - b.top) / (b.height || 1) - 0.5) * 2));
        if (!PX.raf) PX.raf = requestAnimationFrame(step);
    }
    function step() {
        PX.raf = 0;
        if (!S) return;
        PX.cx += (PX.tx - PX.cx) * 0.08; PX.cy += (PX.ty - PX.cy) * 0.08;
        S.el.style.setProperty('--px', PX.cx.toFixed(4)); S.el.style.setProperty('--py', PX.cy.toFixed(4));
        if (Math.abs(PX.tx - PX.cx) > 0.001 || Math.abs(PX.ty - PX.cy) > 0.001) PX.raf = requestAnimationFrame(step);
    }

    function open(o) {
        if (S) close();
        const st = o.R.get();
        const el = document.createElement('section');
        el.className = 'rsd';
        el.innerHTML = `<div class="rsd-back" aria-hidden="true"><img src="${ART}back.webp" alt="" draggable="false"></div>
<div class="rsd-singer" data-s="singer" hidden></div>
<div class="rsd-glass" aria-hidden="true"></div>
<div class="rsd-front" aria-hidden="true"><img src="${ART}front.webp" alt="" draggable="false"></div>
<div class="rsd-stage" data-s="stage"></div>
<div class="rsd-say" data-s="say" hidden><img class="rsd-say-pic" src="${TRI_PIC}" alt="" draggable="false"><div class="rsd-say-box"><b>TRI</b><p class="rsd-say-txt"></p></div></div>`;
        o.root.appendChild(el);
        S = { el, R: o.R, member: o.member || st.members[0], crew: (st.members || []).slice(), toast: o.toast, fa: o.fa, esc: o.esc, onClose: o.onClose, act: 0, run: 0, sweet: 0.5, fast: 0.5, lang: 'ko', tape: null, spark: null, songs: null, own: null, url: '' };
        el.addEventListener('click', onClick);
        el.addEventListener('keydown', onKey);
        el.addEventListener('input', (e) => {
            if (!S || !e.target.matches) return;
            if (e.target.matches('[data-wish]')) S.wish = e.target.value;
            if (e.target.matches('[data-style]')) { S.tape = customTape(e.target.value); try { S.R.get().demo.styleNote = S.tape.note; } catch (x) {} }
        });
        el.addEventListener('pointerdown', onDown);
        el.addEventListener('pointermove', onMove, { passive: true });
        const sv = st.demo.song;
        if (sv && sv.id) {
            S.song = sv; S.result = sv; S.lang = sv.lang || 'ko'; S.tape = sv.tape === 'custom' ? customTape(sv.styleNote || '') : (TAPES.find(x => x.k === sv.tape) || TAPES[0]); S.spark = SPARKS.find(x => x.k === sv.spark) || { k: sv.spark, life: true, t: sv.sparkText || '', who: sv.sparkWho || '' };
            S.member = st.members.find(x => x.id === sv.singer) || S.member;
            songGet(sv.id).then(b => { if (S && S.el === el) act5(b, sv); });
        } else act1();
        return true;
    }
    function busy() { return !!(S && S.act === 4 && S.take && !S.take.done); }
    function close() {
        if (!S) return;
        const s = S;
        S = null;
        if (PX.raf) { cancelAnimationFrame(PX.raf); PX.raf = 0; }
        const a = s.el.querySelector('audio'); if (a) { try { a.pause(); } catch (e) {} a.removeAttribute('src'); }
        if (s.url) URL.revokeObjectURL(s.url);
        s.el.remove();
        if (s.onClose) try { s.onClose(); } catch (e) {}
    }

    win.OS_RAW_STUDIO = { open, close, busy, songGet, SPARKS, TAPES };
    if (win !== window) window.OS_RAW_STUDIO = win.OS_RAW_STUDIO;
})();
