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

    // 第一幕：靈感卡（不叫模型，從這裡抽三張）
    // 第一幕：靈感卡＝一種情緒（不是一個場面）。寫場面的話，TRI 會照著把那件事描述一遍，歌就變成在交代經過
    // 戀愛、自信、玩、分手、想念都要有：生活碎片多半是練習和努力，這副牌補別的情緒（12-08 起一次最多兩張生活碎片）
    const SPARKS = [
        { k: 'store', t: '說不出口的喜歡', fa: 'fa-heart', en: 'a crush you cannot say out loud' },
        { k: 'flushed', t: '心動到藏不住', fa: 'fa-face-flushed', en: 'a crush so strong it shows all over your face' },
        { k: 'wink', t: '曖昧的試探', fa: 'fa-face-smile-wink', en: 'flirting and testing the waters, neither side admitting anything' },
        { k: 'mine', t: '想把你佔為己有', fa: 'fa-lock', en: 'a possessive, slightly dangerous wish to keep you all to myself' },
        { k: 'jealous', t: '吃醋又不承認', fa: 'fa-face-grimace', en: 'jealousy you pretend you do not feel' },
        { k: 'trouble', t: '危險的吸引', fa: 'fa-skull', en: 'being pulled toward someone you know is trouble' },
        { k: 'sweet', t: '甜到想撒嬌', fa: 'fa-ice-cream', en: 'sweet, clingy, playful affection' },
        { k: 'date', t: '第一次約會', fa: 'fa-mug-hot', en: 'giddy first-date nerves' },
        { k: 'crown', t: '我就是最好的', fa: 'fa-crown', en: 'cocky confidence, knowing you are the best in the room' },
        { k: 'feather', t: '不在乎你怎麼看', fa: 'fa-feather', en: 'carefree defiance of whatever anyone thinks' },
        { k: 'tonight', t: '今晚我說了算', fa: 'fa-star', en: 'owning the night and calling every shot' },
        { k: 'party', t: '一起瘋一晚', fa: 'fa-champagne-glasses', en: 'reckless fun with friends on one wild night out' },
        { k: 'summer', t: '夏天的衝動', fa: 'fa-sun', en: 'impulsive summer excitement' },
        { k: 'runaway', t: '說走就走', fa: 'fa-car-side', en: 'the thrill of dropping everything and running off for a day' },
        { k: 'after', t: '分手後才懂', fa: 'fa-heart-crack', en: 'only understanding what you had after it ended' },
        { k: 'mask', t: '假裝沒事', fa: 'fa-masks-theater', en: 'pretending you are fine after being left behind' },
        { k: 'done', t: '不想再等了', fa: 'fa-hourglass-end', en: 'being done waiting for someone who never shows up' },
        { k: 'hatemiss', t: '討厭你又想你', fa: 'fa-bolt', en: 'hating someone and missing them at the same time' },
        { k: 'escape', t: '想逃離這一切', fa: 'fa-person-running', en: 'wanting to run away from everything for a while' },
        { k: 'rooftop', t: '想念一個人', fa: 'fa-cloud-rain', en: 'missing someone you are not supposed to call' },
        { k: 'oldsummer', t: '回不去的夏天', fa: 'fa-umbrella-beach', en: 'nostalgia for a summer that will never come back' },
        { k: 'unsent', t: '後悔沒說', fa: 'fa-comment-slash', en: 'regret for the words you never said' },
        { k: 'firework', t: '捨不得結束', fa: 'fa-wand-sparkles', en: 'not wanting a perfect night to end' },
        { k: 'busstop', t: '一起就不怕', fa: 'fa-umbrella', en: 'not being afraid as long as we are together' },
        { k: 'fanletter', t: '被需要的溫暖', fa: 'fa-envelope-open-text', en: 'the warmth of finally being needed by someone' },
        { k: 'lightsout', t: '偷偷的期待', fa: 'fa-moon', en: 'a secret hope you are scared to say out loud' },
        { k: 'firststage', t: '上台前的心跳', fa: 'fa-door-open', en: 'nervous excitement the second before stepping into the light' },
        { k: 'wrongstop', t: '迷路也沒關係', fa: 'fa-signs-post', en: 'being lost and deciding that is okay' },
        { k: 'lasttrain', t: '不甘心', fa: 'fa-fire', en: 'quiet, stubborn frustration that refuses to give up' },
    ];
    // 概念詞：一個詞當整首的主題和歌名的切入點（韓團歌名很多是這種），情緒和態度交給寫詞的人定；
    //   只收概念，不收地方和物品（給便利店、洗衣機，模型會照字面唱成在那裡做事）
    const CONCEPTS = [
        { k: 'c_read', t: '已讀不回', fa: 'fa-check-double', en: 'left on read', concept: true },
        { k: 'c_gaze', t: '對視', fa: 'fa-eye', en: 'a look held one second too long', concept: true },
        { k: 'c_night', t: '晚安', fa: 'fa-bed', en: 'the last goodnight of the day', concept: true },
        { k: 'c_gap', t: '距離', fa: 'fa-ruler-horizontal', en: 'the distance between two people', concept: true },
        { k: 'c_secret', t: '秘密', fa: 'fa-user-secret', en: 'a secret between two people', concept: true },
        { k: 'c_bias', t: '偏心', fa: 'fa-scale-unbalanced', en: 'playing favorites', concept: true },
        { k: 'c_nope', t: '不奉陪', fa: 'fa-hand', en: 'refusing to play along', concept: true },
        { k: 'c_lead', t: '主角', fa: 'fa-clapperboard', en: 'being the main character', concept: true },
        { k: 'c_rebel', t: '反骨', fa: 'fa-hand-fist', en: 'a rebellious streak', concept: true },
        { k: 'c_temper', t: '壞脾氣', fa: 'fa-face-angry', en: 'a bad temper', concept: true },
        { k: 'c_rules', t: '遊戲規則', fa: 'fa-chess', en: 'the rules of the game', concept: true },
        { k: 'c_wilful', t: '任性', fa: 'fa-face-grin-tongue', en: 'being willful and spoiled', concept: true },
        { k: 'c_redcard', t: '紅牌', fa: 'fa-ban', en: 'a red card, out of the game', concept: true },
        { k: 'c_float', t: '失重', fa: 'fa-person-falling', en: 'weightlessness', concept: true },
        { k: 'c_moon', t: '月球', fa: 'fa-moon', en: 'the moon', concept: true },
        { k: 'c_parallel', t: '平行線', fa: 'fa-grip-lines', en: 'parallel lines that never meet', concept: true },
        { k: 'c_kaleido', t: '萬花筒', fa: 'fa-shapes', en: 'a kaleidoscope', concept: true },
        { k: 'c_dopamine', t: '多巴胺', fa: 'fa-flask', en: 'a dopamine rush', concept: true },
        { k: 'c_magnet', t: '磁場', fa: 'fa-magnet', en: 'a magnetic pull', concept: true },
        { k: 'c_mirage', t: '幻覺', fa: 'fa-ghost', en: 'an illusion', concept: true },
        { k: 'c_butterfly', t: '蝴蝶效應', fa: 'fa-wand-magic-sparkles', en: 'the butterfly effect', concept: true },
        { k: 'c_offline', t: '掉線', fa: 'fa-wifi', en: 'dropping offline', concept: true },
        { k: 'c_payday', t: '發薪日', fa: 'fa-sack-dollar', en: 'payday', concept: true },
        { k: 'c_snooze', t: '賴床', fa: 'fa-clock', en: 'hitting snooze', concept: true },
        { k: 'c_wrongway', t: '走錯路', fa: 'fa-route', en: 'taking the wrong way', concept: true },
        { k: 'c_ambition', t: '野心', fa: 'fa-chess-king', en: 'ambition', concept: true },
        { k: 'c_free', t: '自由', fa: 'fa-dove', en: 'freedom', concept: true },
        { k: 'c_again', t: '重來', fa: 'fa-rotate-left', en: 'starting over', concept: true },
    ];
    // 第二幕：卡帶（曲風）。英文是給唱歌那邊的；畫面只看到中文、貼紙顏色和一行感覺（sub，聽起來像什麼場合）。
    //   不標真實歌手和歌名：認得的人太少，也不送去唱歌那邊（Lyria 會擋寫了真實歌手的描述）
    // 八卷照心情分四排（暗、都會、爽快、抒情）：曲風名本身帶著固定的情緒（City Pop＝夏天海邊的快樂歌），
    //   拿錯卷甜狠旋鈕也壓不住，所以卷上標感覺、TRI 選卷時講這卷適合什麼
    const TAPES = [
        { k: 'darkrnb', t: '暗黑 R&B', c: 'plum', sub: '深夜霓虹・低音曖昧', say: '冷的。慢、低音很沉，適合快撐不住但嘴很硬。', en: 'dark alternative R&B. Drums: sparse crisp snare with slow ticking hi-hats. Bass: deep muted sub-bass. Lead: dark retro analog synth pads', bpm: 80 },
        { k: 'trap', t: '狠歌 Trap', c: 'red', sub: '炸場重鼓・挑釁控場', say: '要炸場？重低音、很兇，嗆聲用的。', en: 'dark hip-hop and trap. Drums: booming 808 kicks with rattling hi-hats and hard claps. Bass: distorted sliding 808 bass. Lead: aggressive brass stabs and an ominous synth riff', bpm: 136 },
        { k: 'garage', t: 'UK Garage', c: 'teal', sub: '輕快跳拍・微涼千禧感', say: '鼓點碎碎的、輕又時髦。這種要唱得輕，別用力。', en: 'UK garage two-step pop. Drums: shuffled skippy two-step beat with crisp rimshots. Bass: warm rolling sub bass. Lead: airy chopped vocal samples and light piano chords', bpm: 130 },
        { k: 'chillrnb', t: '慵懶 R&B', c: 'blue', sub: '微醺午後・貼耳氣聲', say: '暗暗的酒吧那種。主唱嗓子要夠好聽。', en: 'chill R&B and neo-soul. Drums: laid-back swung drums with soft rimshots. Bass: smooth round bass guitar. Lead: mellow Rhodes electric piano and clean jazzy guitar', bpm: 88 },
        { k: 'disco', t: '復古迪斯可', c: 'gold', sub: '亮片舞池・歡快洗腦', say: '派對歌，聽了會想跳。笑要笑得出來喔。', en: 'nu-disco funk pop. Drums: four-on-the-floor disco kick with open hi-hats and handclaps. Bass: bouncing octave funk bass. Lead: bright brass section and funky rhythm guitar', bpm: 114 },
        { k: 'citypop', t: 'City Pop', c: 'pink', sub: '夏夜兜風・復古晚風', say: '老派，我喜歡。但這是夏天開車去海邊的歌，別拿來哭。', en: 'city pop with a night-drive feel. Drums: tight funky live drums. Bass: slap-style funky bass guitar. Lead: warm electric piano chords and a bright brass stab hook', bpm: 108 },
        { k: 'rock', t: '熱血樂團', c: 'orange', sub: '電吉他衝刺・青春合唱', say: '要真鼓，很吵喔。一起往前衝的那種。', en: 'pop-rock band sound. Drums: driving live rock drums. Bass: punchy bass guitar. Lead: crunchy electric guitars with a soaring lead riff', bpm: 140 },
        { k: 'ballad', t: '抒情慢歌', c: 'cream', sub: '鋼琴獨白・深夜走心', say: '慢歌最難，一個音都藏不住。', en: 'emotional drama-soundtrack pop ballad. Drums: soft brushed drums entering in the second half. Bass: gentle low strings. Lead: grand piano with a lush string section', bpm: 72 },
    ];
    function customTape(text) {
        const v = String(text || '').trim();
        return { k: 'custom', t: '自訂', c: 'blank', custom: true, note: v, say: '自己寫？寫在紙上。什麼曲風、什麼聲音、快還是慢，都寫進去。', en: v, bpm: 110 };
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
            line: '韓文主歌一行 7～10 個音、副歌一行 6～9 個音，副歌可以夾一兩句短短的英文', talk: '韓文用口語，助詞和語尾要自然。',
            cliche: '네온, 빛나다, 별처럼, 운명, 영원히, 끝없는, 심장이 뛰어, 두근두근, 어둠 속에서, 불꽃처럼, 날개, 꿈을 향해', hook: '韓文（可以夾一兩個英文字）、短（10 個音以內）' },
        mix: { t: '韓英摻', name: '韓英摻', sing: 'Lyrics mostly in Korean with English mixed in like modern K-pop: every section is mainly Korean, with a few short English lines or half-lines, and a short English hook phrase in the chorus.',
            line: '整首以韓文為主（大約七成以上是韓文），每段夾一兩行或半句英文，副歌可以用一句短短的英文當口號，Bridge 也是韓文為主；韓文主歌一行 7～10 個音、副歌一行 6～9 個音，英文一行 5～8 個字', talk: '換語言的地方放在句子之間或半句的地方，不要一個字一個字摻；韓文用口語、英文要像英語母語的流行歌。',
            cliche: 'neon, shadows, echoes, broken, fire/desire, heart/apart, night/light/tonight, dreams, forever, destiny, shine, set me free, lost in, 네온, 빛나다, 별처럼, 운명, 영원히, 끝없는, 심장이 뛰어, 두근두근, 어둠 속에서, 불꽃처럼, 날개, 꿈을 향해', hook: '英文（可以夾一個韓文字）、短（8 個字以內）' },
        en: { t: '英文', name: '英文', sing: 'Lyrics written and sung entirely in English.',
            line: '英文主歌一行 6～9 個字、副歌一行 5～8 個字', talk: '英文要像英語母語的流行歌，不像翻譯過來的。',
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

    // 進棚小遊戲：控音台抓拍子。TRI 點到誰那一軌亮，音符照這首的速度往下掉，碰到線按一下＝那一拍錄進去。
    //   每兩小節（8 個音符）一輪；每三輪換成 TRI 問一次指示（上面 CUES／DIRS 那套）。歌好了打完那一輪就收工。
    //   連兩輪一下都沒按＝人不在，停下來等（不在背景一直跑）
    const BEAT = { travel: 1.7, win: 0.17, good: 0.08, lead: 0.6 };   // 掉下來幾秒、按得到的範圍、算「準」的範圍、開頭多等多久
    const PATTERNS = [[0, 1, 2, 3, 4, 5, 6, 7], [0, 1, 2, 3, 4, 4.5, 5, 6], [0, 0.5, 1, 2, 4, 4.5, 5, 6], [0, 1, 1.5, 2, 4, 5, 5.5, 6], [0, 2, 3, 3.5, 4, 6, 7, 7.5]];
    const BEAT_CUE = ['這兩小節給你，燈亮就跟著拍子進來。', '別搶拍。音符碰到線再唱。', '穩住，一拍一拍來。', '這段要乾淨，別拖。', '進來。'];
    const BEAT_GOOD = ['……行。這兩小節能用。', '對，就是這個拍子。', '乾淨。下一個。'];
    const BEAT_OK = ['有兩拍飄掉，先留著。', '還行，但我聽得出你在猜。', '湊合。'];
    const BEAT_BAD = ['拍子全歪了。你們在跟同一首歌嗎？', '……這條當沒錄。', '節拍器是擺好看的？'];
    // 封面：寫詞那通順便寫一段畫面提示詞（不多叫文字模型），進棚時背景畫一張。接口照圖片設置的用途「Demo 封面」；沒接就不寫不畫
    const COVER_USE = 'raw_cover';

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
    async function songDel(ids) { const db = await songDb(); return new Promise((res) => { const t = db.transaction('songs', 'readwrite'); ids.filter(Boolean).forEach(k => t.objectStore('songs').delete(k)); t.oncomplete = () => { db.close(); res(true); }; t.onerror = () => { db.close(); res(false); }; }); }
    async function songGet(id) { const db = await songDb(); return new Promise((res) => { const t = db.transaction('songs', 'readonly'); const g = t.objectStore('songs').get(id); g.onsuccess = () => { db.close(); res(g.result || null); }; g.onerror = () => { db.close(); res(null); }; }); }

    // ── 唱歌那邊：送去設置→AI 模型→音樂生成「現在用的那組」（OS_MUSIC_API，哪一家由那邊的轉接器處理）
    const MUSIC = () => win.OS_MUSIC_API || window.OS_MUSIC_API || null;
    const MOCK = () => { const K = win.OS_MOCK || window.OS_MOCK; return K && K.on && K.on() ? K : null; };   // 假回覆測試開著：唱歌給假音檔、寫詞不交給住戶，一律不花錢
    function falKey() { if (MOCK()) return true; const M = MUSIC(); return !!(M && M.ready()); }
    // 唱歌走哪台（設置 → AI 模型 → 音樂生成「錄音室唱歌」）：'fal'＝fal 上的 Lyria；'suno:<住戶 id>'＝交給宿舍那位住戶用 Suno 的 MCP 錄
    const ENGINE_KEY = 'aurelia_demo_engine';
    function engine() { const v = String(localStorage.getItem(ENGINE_KEY) || 'fal'); const m = /^suno:([A-Za-z0-9_-]{1,64})$/.exec(v); return m ? { kind: 'suno', rid: m[1] } : { kind: 'fal' }; }
    // 假回覆測試開著：不叫 fal、不交給住戶（Suno），從圖庫兩首做好的歌挑一首當成生好的歌交回（錄音室、CD 盒、MV、編舞照真的歌放）；
    //   這首有自己的詞又還沒有時間軸的，照歌詞行把整首長度平均分，歌詞跟得上。圖庫拿不到才退回幾秒假音
    const MOCK_SONGS = ['flip_table.mp3', 'stay_lazy.mp3'].map(f => 'https://raw.githubusercontent.com/nancywang3641/sound-files/f4824e6ae59e48ab3cb532304da7dafede2cdc3d/aseets/mock_songs_v1/' + f);
    const blobSecs = (blob) => new Promise((res) => {
        const u = URL.createObjectURL(blob), a = new Audio(), done = (v) => { clearTimeout(t); URL.revokeObjectURL(u); res(v); };
        const t = setTimeout(() => done(0), 5000);
        a.preload = 'metadata'; a.onloadedmetadata = () => done(isFinite(a.duration) ? a.duration : 0); a.onerror = () => done(0); a.src = u;
    });
    const evenTimes = (n, secs) => { const d = (secs || 180) / Math.max(1, n); return Array.from({ length: n }, (_, i) => Math.round(i * d * 100) / 100); };
    async function mockSing(K, song) {
        const url = MOCK_SONGS[Math.floor(Math.random() * MOCK_SONGS.length)];
        let blob = null;
        try { const r = await fetch(url, { credentials: 'omit' }); blob = r.ok ? await r.blob() : null; } catch (e) { blob = null; }
        if (!blob || !blob.size) { blob = K.audioBlob(4); return { blob, url: URL.createObjectURL(blob) }; }
        if (song && song.lyrics && !song.times) song.times = evenTimes(lineArr(song.lyrics).length, await blobSecs(blob));
        return { blob, url };
    }
    async function sing(prompt, alive, song) {
        const K = MOCK();
        if (K) return mockSing(K, song);
        const E = engine();
        if (E.kind === 'suno') return sunoSing(E.rid, prompt, song, alive);
        const M = MUSIC();
        if (!M) throw new Error('nokey');
        const url = (await M.sing(prompt, alive)).url;
        const r = await fetch(url, { credentials: 'omit' });
        const blob = r.ok ? await r.blob() : null;
        if (!blob || !blob.size) throw new Error('歌抓不下來。');
        return { blob, url };
    }
    // ── 宿舍住戶用 Suno 錄：經過房間的 ClaudeTerminal.sendAs（橋叫他在自己家跑，他那邊掛了 Suno 的 MCP、登入的是她的 Suno 帳號，扣 Suno 的點數）。
    //   Suno 沒有開放一般程式叫的接口，只開給 AI 助手；網頁自己登入不了（換通行證那頁不給跨網域），所以交給住戶。
    //   錄好後音檔跟橋拿一份（/v1/mcp/suno/audio，橋用同一個登入叫 Suno 下載、一首只下載一次），用錄音室自己的播放器放，歌詞才跟得上時間（Suno 的分享播放器讀不到唱到哪）；
    //   拿不到音檔才退回 Suno 的分享播放器 suno.com/embed/<id>（私人的歌憑連結也播得到）。不改可見度、歌留在私人。沒給歌詞的，請他照副歌和畫面寫一份交回來。
    async function sunoSing(rid, prompt, song, alive) {
        const CT = win.ClaudeTerminal;
        if (!CT || !CT.sendAs) throw new Error('宿舍沒接上，叫不到住戶。');
        const who = ((CT.getResident && CT.getResident(rid)) || {}).name || rid;   // CD 盒上作曲（他寫的詞也記作詞）
        const cut = String(prompt).split('\n\nLyrics:\n'), style = cut[0], lyrics = cut[1] || '';
        const team = S.R.get().team === 'girl' ? 'female' : 'male', LG = LANGS[(song && song.lang) || S.lang] || LANGS.ko, lang = LG.name + '（' + LG.line + '；' + LG.talk + '）';   // 只寫「韓英摻」三個字，住戶會寫成大半英文
        const key = 'raw-' + Date.now().toString(36);
        const ask = [
            '奧瑞亞的素顏企劃錄音室請你用 Suno 錄一首 Demo。用 suno 的 MCP 工具，照順序做：',
            '1. audio-create，自訂模式：title 用「' + ((song && song.title) || '首張 Demo') + '」；style 把下面的曲風描述濃縮成 1000 字元以內的英文標籤和短句（保留曲風、速度、樂器、人聲分工、語言）；vocal_gender 用 ' + team + '；idempotency_key 用 ' + key + '。',
            lyrics ? '   lyrics 用下面的歌詞，一字不改。' : '   還沒有歌詞：' + (song && song.hook ? '副歌第一句用「' + song.hook + '」（副歌出現兩次就好，別整首重複這句），' : '') + '照曲風描述裡的畫面寫一首' + lang + '歌詞，照下面【寫詞規矩】寫，當 lyrics 送。',
            '2. audio-wait 等到整首做完（status 是 complete；streaming 還不算，私人的歌在 streaming 時外面的播放器拿不到音檔）。',
            '3. 不用改可見度，歌維持私人（奧瑞亞的播放器憑連結就播得到）。',
            '4. 只回下面這個格式，標籤外不要寫字：<suno id="第一首的 id"></suno>' + (lyrics ? '' : '，後面接 <lyrics>你寫的整首歌詞</lyrics><zh>每一行的中文意思，行數跟歌詞一樣、一行對一行，段落標籤照抄</zh>') + '。做不成就回 <suno error="原因，一句中文"></suno>。',
            '不要做別的事、不要存檔、不要寫筆記、不要回頭問。',
            '', '【曲風描述】', style,
        ].concat(lyrics ? ['', '【歌詞】', lyrics]
            // 沒歌詞＝他自己寫：帶跟「一起寫詞」那通同一套規矩（結構、每行長度、爛梗清單），只寫一句「不要口水詞」他會寫出閃耀、夢想那類
            : ['', '【寫詞規矩】', FORM, WRITE_RULES(LG)].concat(song && song.images ? ['- 主歌寫進這幾個畫面（可以換成你覺得更貼的同類東西）：' + song.images] : [])).join('\n');
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const watch = setInterval(() => { if (!alive() && ctrl) ctrl.abort(); }, 1000);
        let r;
        try {
            r = await Promise.race([
                CT.sendAs(rid, [{ role: 'user', content: ask }], { signal: ctrl ? ctrl.signal : undefined }),
                new Promise((_, no) => setTimeout(() => no(new Error('住戶錄了八分鐘還沒回。')), 480000)),
            ]);
        } catch (e) {
            if (!alive()) throw new Error('closed');
            throw new Error(/NOT_RESIDENT/.test(String(e && e.message)) ? '宿舍裡找不到這位住戶。' : /NOT_CONFIGURED/.test(String(e && e.message)) ? '宿舍還沒設定連線。' : (e && e.message) || '住戶那邊卡住了。');
        } finally { clearInterval(watch); }
        if (!alive()) throw new Error('closed');
        const reply = String((r && r.reply) || '');
        const bad = /<suno\s+error="([^"]*)"/.exec(reply);
        if (bad) throw new Error('Suno 沒錄成：' + bad[1] + '。');
        const id = (/<suno\s+id="([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"/i.exec(reply) || [])[1];
        if (!id) throw new Error('住戶沒交回歌。');
        const ly = (/<lyrics>([\s\S]*?)<\/lyrics>/.exec(reply) || [])[1];
        if (ly && song && !song.lyrics) {
            song.lyrics = ly.trim();
            song.lyricBy = who;
            const zh = (/<zh>([\s\S]*?)<\/zh>/.exec(reply) || [])[1];
            if (zh) song.zh = zh.trim();
        }
        let blob = null;
        try { blob = await sunoAudio(id); } catch (e) { console.warn('[RAW 錄音室] Suno 的音檔沒拿到，改用 Suno 的播放器', e); }
        if (!alive()) throw new Error('closed');
        return { blob, url: 'https://suno.com/song/' + id, suno: id, by: who, byId: rid };
    }
    // 宿舍裡登入過 Suno 的住戶（問橋 /v1/mcp/suno；名字照房間的住戶名冊，claude 住戶看 claude 那格、codex 看 codex 那格）。橋太舊或沒開＝null
    async function sunoList() {
        const CT = win.ClaudeTerminal;
        let c = null;
        try { c = CT && CT.getConfig ? CT.getConfig() : null; } catch (e) {}
        if (!c || !c.url || !c.key || !CT.listResidents) return null;
        const base = String(c.url).replace(/\/v1\/chat\/completions\/?$/, '');
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const t = setTimeout(() => { try { if (ctrl) ctrl.abort(); } catch (e) {} }, 8000);
        try {
            const r = await (win.fetch || fetch).call(win, base + '/v1/mcp/suno', { headers: { Authorization: 'Bearer ' + c.key }, signal: ctrl ? ctrl.signal : undefined });
            if (!r.ok) return null;
            const got = ((await r.json()) || {}).residents || [];
            return CT.listResidents().filter(p => { const g = got.find(x => x.id === p.id); return g && ((p.provider === 'claude' && g.claude) || (p.provider === 'codex' && g.codex)); }).map(p => ({ id: p.id, name: p.name, provider: p.provider }));
        } catch (e) { return null; } finally { clearTimeout(t); }
    }
    // Suno 的歌：音檔跟橋拿（橋一首只跟 Suno 下載一次，存在橋那邊）；歌詞時間也跟橋問（Suno 算好的每個字幾秒，剛錄好的要等 Suno 算約 10 分鐘）
    async function sunoGet(kind, id, ms) {
        const b = dormBase();
        if (!b) throw new Error('宿舍沒接上。');
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const t = setTimeout(() => { try { if (ctrl) ctrl.abort(); } catch (e) {} }, ms);
        try {
            const r = await (win.fetch || fetch).call(win, b.base + '/v1/mcp/suno/' + kind + '?id=' + encodeURIComponent(id), { headers: { Authorization: 'Bearer ' + b.key }, signal: ctrl ? ctrl.signal : undefined });
            if (!r.ok) { let m = ''; try { m = ((await r.json()).error || {}).message || ''; } catch (e) {} throw new Error(m || (r.status === 404 ? '宿舍的橋太舊。' : 'Suno 那邊沒給（' + r.status + '）。')); }
            return kind === 'audio' ? r.blob() : r.json();
        } finally { clearTimeout(t); }
    }
    async function sunoAudio(id) {
        const blob = await sunoGet('audio', id, 180000);
        if (!blob || blob.size < 10000) throw new Error('音檔是空的。');
        return blob;
    }
    // Suno 的字（新的一行開頭帶換行）→ 每行從幾秒開始，照順序對到這首的歌詞行（段落標籤、空行是 null）；同一句唱兩次照順序各對各的
    function alignTimes(lines, words) {
        const got = []; let cur = null;
        (words || []).forEach(w => {
            const t = String(w.word || '');
            if (!cur || /\n/.test(t)) { cur = { s: Number(w.start_s), txt: '' }; got.push(cur); }
            cur.txt += t;
        });
        const norm = (x) => String(x || '').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
        const al = got.map(x => ({ s: x.s, n: norm(x.txt) })).filter(x => x.n && isFinite(x.s));
        let k = 0, hit = 0;
        const times = lines.map(l => {
            if (isSec(l) || !l.trim()) return null;
            const n = norm(l), head = n.slice(0, 4);
            for (let j = k; j < Math.min(al.length, k + 4); j++) {
                if (al[j].n === n || (head && al[j].n.startsWith(head))) { k = j + 1; hit++; return al[j].s; }
            }
            return null;
        });
        return hit >= Math.max(2, Math.ceil(times.filter((x, i) => !isSec(lines[i]) && lines[i].trim()).length * 0.5)) ? times : null;   // 對上不到一半＝詞跟唱的不是同一份，不硬跟
    }
    // CD 盒開著、這首是 Suno 錄的、有自己的詞、有音檔但還沒有時間：跟橋問；Suno 還在算就 30 秒後再問，最多問 24 次（約 12 分鐘），CD 盒換了或關了就停
    function sunoTimes(song, r) {
        if (!song || !r || !r.suno || !song.lyrics || song.times || !S || !S.url) return;
        const mine = S.url;
        let n = 0;
        const go = () => {
            if (!S || S.url !== mine || song.times) return;
            sunoGet('align', r.suno, 30000).then(a => {
                if (!S || S.url !== mine) return;
                if (a.status === 'processing') { if (++n < 24) setTimeout(go, 30000); return; }
                const times = a.status === 'complete' ? alignTimes(lineArr(song.lyrics), a.words) : null;
                if (!times) return;
                song.times = times;
                if (shelf().includes(song)) { try { S.R.save(); } catch (e) {} }
                const old = S.el.querySelector('.rsd-lyr');
                if (old) { old.outerHTML = lyricsBox(lyricsOf(song), song); followLyrics(); }
            }).catch(e => console.warn('[RAW 錄音室] 歌詞時間沒問到', e));
        };
        go();
    }
    // ── 錄好的歌回給宿舍（12-10）：住戶用 Suno 錄的歌，收進抽屜／當主打／丟掉時寄一筆給橋（/v1/board/song），
    //   橋存成那位住戶的「錄過的歌」，每次附近況念給他聽（聊天壓縮完、隔天醒來都查得到）。不叫模型、寄不到也不擋。
    function dormBase() {
        const CT = win.ClaudeTerminal;
        let c = null;
        try { c = CT && CT.getConfig ? CT.getConfig() : null; } catch (e) {}
        return c && c.url && c.key ? { base: String(c.url).replace(/\/v1\/chat\/completions\/?$/, ''), key: c.key } : null;
    }
    async function dormPost(path, body) {
        if (MOCK()) return {};   // 測試模式不寄東西到宿舍的橋
        const b = dormBase();
        if (!b) throw new Error('宿舍沒接上。');
        const r = await (win.fetch || fetch).call(win, b.base + path, { method: 'POST', headers: { Authorization: 'Bearer ' + b.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!r.ok) throw new Error(r.status === 404 ? '宿舍的橋太舊，重開一次橋再試。' : '宿舍沒收到（' + r.status + '）。');
        return r.json().catch(() => ({}));
    }
    function partsText(sv) {
        const p = sv && sv.parts, ks = (S.R.PART_KEYS || []);
        if (!p) return '';
        return [p.center ? '站中間 ' + partName(p.center) : ''].concat(ks.map(x => p[x.k] ? x.short + ' ' + partName(p[x.k]) : '')).filter(Boolean).join('・');
    }
    function dormSong(op, sv) {
        if (!sv || !sv.suno || !sv.by) return;
        const st = S.R.get(), d = new Date(sv.at || Date.now()), main = st.demo && st.demo.song;
        const song = { id: sv.suno, title: sv.title || '首張 Demo', group: st.teamName || '素顏企劃 RAW', members: singersOf(sv), parts: partsText(sv),
            lyric: sv.lyricBy === sv.by, at: String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), main: !!(main && main.id === sv.id) };
        dormPost('/v1/board/song', { rid: sv.byId || '', name: sv.by, op, song }).catch(e => console.warn('[RAW 錄音室] 歌的紀錄沒寄到宿舍', e));
    }
    // CD 盒「貼到留言板」：她按了才貼，用她的名義發一則（歌名、團、誰作曲作詞、分段、連結）；貼過記在歌上，不重貼
    async function boardShare() {
        const sv = S.five && S.five.saved;
        if (!sv || !sv.suno || sv.boardPost) return;
        const st = S.R.get(), ly = sv.lyricBy || 'TRI';   // 跟 CD 盒那行 creditOf 同一個算法
        const text = [`《${sv.title || '首張 Demo'}》— ${st.teamName || '素顏企劃 RAW'}（${singersOf(sv)}）`,
            ly === sv.by ? '作詞・作曲 ' + sv.by : '作詞 ' + ly + '・作曲 ' + sv.by, partsText(sv), 'https://suno.com/song/' + sv.suno].filter(Boolean).join('\n');
        const btn = S.el.querySelector('[data-go="board"]'); if (btn) btn.disabled = true;
        try {
            const r = await dormPost('/v1/board/song', { rid: sv.byId || '', name: sv.by, op: 'share', content: text });   // 署名由橋代上（板子上她的名字在橋那邊）
            if (!S) return;
            sv.boardPost = r && r.id || true;
            try { S.R.save(); } catch (e) {}
            if (S.toast) S.toast('貼到宿舍留言板了', 'good');
            if (btn && btn.isConnected) btn.outerHTML = `<span class="rsd-go is-ghost is-done">${S.fa('fa-check')}貼過留言板</span>`;
        } catch (e) {
            if (btn && btn.isConnected) btn.disabled = false;
            if (S && S.toast) S.toast(e.message || '沒貼上去。', 'warn');
        }
    }
    // Suno 還剩幾點（問橋 /v1/mcp/suno/usage：橋用這台存的 Suno 登入直接問，不叫模型）。{ credits, limit, used, renews } 或 { error }；橋太舊或沒開＝null
    let _credit = { t: 0, v: null };
    async function sunoCredits(fresh) {
        if (!fresh && _credit.v && Date.now() - _credit.t < 60000) return _credit.v;
        const CT = win.ClaudeTerminal;
        let c = null;
        try { c = CT && CT.getConfig ? CT.getConfig() : null; } catch (e) {}
        if (!c || !c.url || !c.key) return null;
        const base = String(c.url).replace(/\/v1\/chat\/completions\/?$/, '');
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const t = setTimeout(() => { try { if (ctrl) ctrl.abort(); } catch (e) {} }, 30000);
        try {
            const r = await (win.fetch || fetch).call(win, base + '/v1/mcp/suno/usage', { headers: { Authorization: 'Bearer ' + c.key }, signal: ctrl ? ctrl.signal : undefined });
            if (!r.ok) return null;
            const v = (await r.json()) || {};
            if (v.credits != null) _credit = { t: Date.now(), v };
            return v;
        } catch (e) { return null; } finally { clearTimeout(t); }
    }
    // 給畫面的一句：「Suno 剩 2230 點・1/9 補滿」；問不到就空字串（不擋路）
    function creditText(v) {
        if (!v || v.credits == null) return v && v.error ? v.error : '';
        const d = v.renews ? new Date(v.renews) : null;
        return 'Suno 剩 ' + v.credits + ' 點' + (d && !isNaN(d) ? '・' + (d.getMonth() + 1) + '/' + d.getDate() + ' 補滿' : '');
    }
    // 換人當製作人：唱歌交給宿舍住戶時，錄音室裡 TRI 換成那位（頭像是宿舍那隻小寵物，claude＝螃蟹、codex＝洛德；照他現在穿的）
    function producerOf() {
        const E = engine();
        if (E.kind !== 'suno') return null;
        const CT = win.ClaudeTerminal, r = CT && CT.getResident ? CT.getResident(E.rid) : null;
        return { id: E.rid, name: (r && r.name) || E.rid, base: r && r.provider === 'codex' ? 'lorde' : 'crab', greeted: false };
    }
    // 詞誰寫（設置 → AI 模型 → 音樂生成「錄音室寫詞」）：唱歌交給宿舍住戶、他也當了製作人時，
    //   'resident'（預設）＝寫詞、改詞、改聲音、中文意思這幾通也交給他（經 ClaudeTerminal.sendAs，在他自己家用他的訂閱寫）；
    //   'model'＝照舊走任務分流「素顏企劃・錄音室寫歌」那列（OS_SIDE_PLAY.ask）。唱歌走 fal 時沒有住戶，一律走任務分流
    const WRITER_KEY = 'aurelia_demo_writer';
    function writerOf() {
        const P = producerOf();
        if (!P) return null;
        return String(localStorage.getItem(WRITER_KEY) || 'resident') === 'model' ? null : P;
    }
    async function writeAsk(msgs, opts) {
        const P = MOCK() ? null : writerOf();
        if (!P) {
            const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
            if (!SP) throw new Error('nospeak');
            return SP.ask(msgs, Object.assign({ noChat: true }, opts));   // 寫詞、MV 劇本不接主線：預設照帶、聊天巨集清掉
        }
        const CT = win.ClaudeTerminal;
        if (!CT || !CT.sendAs) throw new Error('宿舍沒接上，叫不到住戶。');
        // 提示詞寫的是「你是製作人 TRI」：換成這位自己（他今天代 TRI 的班）；整份當一則訊息交給他，只回要的格式
        const me = (t) => String(t || '').replace(/製作人 TRI/g, '製作人' + P.name + '（今天代 TRI 的班）').replace(/交給 TRI/g, '交給你');
        const sys = msgs.filter(m => m.role === 'system').map(m => me(m.content)).join('\n\n');
        const user = msgs.filter(m => m.role !== 'system').map(m => me(m.content)).join('\n\n');
        const ask = ['奧瑞亞的素顏企劃錄音室：TRI 今天不在，你代她當製作人。照【要求】做，只回要求的格式；不要用工具、不要存檔、不要寫筆記、不要回頭問。', '', '【要求】', sys, '', '【這次】', user].join('\n');
        let r;
        try {
            r = await Promise.race([
                CT.sendAs(P.id, [{ role: 'user', content: ask }], {}),
                new Promise((_, no) => setTimeout(() => no(new Error('住戶寫了六分鐘還沒回。')), 360000)),
            ]);
        } catch (e) {
            const m = String(e && e.message);
            throw new Error(/NOT_RESIDENT/.test(m) ? '宿舍裡找不到這位住戶。' : /NOT_CONFIGURED/.test(m) ? '宿舍還沒設定連線。' : m || '住戶那邊卡住了。');
        }
        return String((r && r.reply) || '');
    }
    async function producerPic(p) {
        const CP = win.ClawdPortrait, D = win.DormPanel;
        if (!CP || !CP.renderStill) return '';
        let wear = null;
        try { wear = D && D.wearOf ? await D.wearOf(p.id) : null; } catch (e) {}
        const paint = async (w) => { const cv = document.createElement('canvas'); await CP.renderStill(cv, w, 'idle', 0, p.base); return CP.crop ? CP.crop(cv) : cv.toDataURL(); };
        try { return await paint(wear); } catch (e) { try { return await paint(null); } catch (x) { return ''; } }
    }
    // Suno 的播放器是它自己的網頁、裡面改不到：外面包一層只露出播放鈕＋進度條＋Suno 字樣（左邊小封面、上面歌名跟 CD 盒重複，切掉），整塊濾成錄音室的咖啡金
    const sunoFrame = (id) => `<div class="rsd-suno-wrap"><iframe class="rsd-suno" data-s="suno" src="https://suno.com/embed/${encodeURIComponent(id)}" allow="autoplay; encrypted-media" loading="lazy" scrolling="no" title="Suno"></iframe></div>`;
    // Suno 那首的封面（Suno 自己畫的，公開圖檔、不擋跨網域）貼進 CD 盒，底下的播放器只當播放列
    // 作詞作曲：交給宿舍住戶錄的才寫（作曲＝那位；詞是他寫的也算他，不然是 TRI 寫的）
    function creditOf(r, song) {
        if (!r || !r.by) return '';
        const ly = song.lyricBy || r.lyricBy || 'TRI';
        return `<small class="rsd-cd-credit">${ly === r.by ? '作詞・作曲 ' + S.esc(r.by) : '作詞 ' + S.esc(ly) + '・作曲 ' + S.esc(r.by)}</small>`;
    }
    function sunoCover(id) {
        const c = S && S.el.querySelector('.rsd-cd-case');
        if (!c || c.querySelector('.rsd-cd-art')) return;
        c.insertAdjacentHTML('afterbegin', `<img class="rsd-cd-art" src="https://cdn2.suno.ai/image_large_${encodeURIComponent(id)}.jpeg" alt="" draggable="false">`);
        c.classList.add('has-art');
    }
    // ── 看歌詞：一起寫詞那條本來就有詞，直接攤開；讓機器自己寫的，按了才送去聽寫（音樂生成那組的聽寫：fal 是 whisper，跟唱歌同一把鑰匙），
    //   不是英文的再請 TRI 逐行給中文意思（一通）。聽過的記在這首身上，下次直接看、不再花錢
    const blobUrl = (b) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); });
    async function listen(r, blob, lang, alive) {
        const input = { task: 'transcribe', chunk_level: 'segment' };
        if (lang === 'ko' || lang === 'en') input.language = lang;   // 韓英摻讓它自己聽是哪種
        if (MOCK()) { const lines = ['[Verse 1]', '假歌詞第一句', '假歌詞第二句', '[Chorus]', '假副歌第一句', '假副歌第二句']; return { lines, times: blob ? evenTimes(lines.length, await blobSecs(blob)) : null }; }   // 測試模式不叫聽寫，給幾行假字讓後面「歌詞意思」那通接得下去
        const M = MUSIC();
        if (!M) throw new Error('nokey');
        const tryIt = (src) => M.hear(Object.assign({ audio_url: src }, input), alive);
        let out = null;
        try { if (r && r.audioUrl) out = await tryIt(r.audioUrl); } catch (e) { if (e.message === 'closed' || e.message === 'nokey') throw e; out = null; }   // fal 上那份過期了就改傳這台裝置上的
        if (!out) {
            if (!blob) throw new Error('這首的錄音檔不在這台裝置上。');
            if (blob.size > 20 * 1024 * 1024) throw new Error('錄音檔太大，機器收不下。');
            out = await tryIt(await blobUrl(blob));
        }
        // 每段留下幾秒開始（歌詞跟著歌走靠它）；沒給時間的就只有字
        const chunks = out && Array.isArray(out.chunks) ? out.chunks.map(c => ({ t: String((c && c.text) || '').trim(), at: c && Array.isArray(c.timestamp) && isFinite(c.timestamp[0]) ? +c.timestamp[0] : null })).filter(c => c.t).slice(0, 80) : [];
        const lines = chunks.length ? chunks.map(c => c.t) : String((out && out.text) || '').split(/(?<=[.!?。！？])\s+/).map(x => x.trim()).filter(Boolean).slice(0, 80);
        if (!lines.length) throw new Error('機器聽不出字。');
        const times = chunks.length && chunks.every(c => c.at !== null) ? chunks.map(c => Math.round(c.at * 100) / 100) : null;
        return { lines, times };
    }
    function meaningAsk(song, lines, own) {
        const sys = [
            own ? '你是製作人 TRI。下面是一首 Demo 的歌詞，一行一句，段落標籤（像 [Verse]）那行照抄。' : '你是製作人 TRI。下面是機器聽一首 Demo 抄下來的歌詞，一行一句，可能有聽錯的字。',
            '逐行寫出中文意思：照上下文把明顯聽錯的意思猜回來；真的聽不出意思的那行寫（聽不清）。',
            '只輸出 <zh></zh>，裡面的行數跟歌詞一樣、一行對一行，不要加別的字。',
        ].join('\n');
        const user = '歌名：' + (song.title || '首張 Demo') + (song.hook ? '\n副歌那句：' + song.hook : '') + '\n歌詞：\n' + lines.join('\n');
        return [{ role: 'system', content: sys }, { role: 'user', content: user }];
    }
    // 歌詞是現成的（一起寫、或住戶寫的）但沒有中文意思：請 TRI 逐行翻一次（一通），記在這首身上
    async function meaning() {
        const five = S.five || {}, song = five.saved || S.song;
        if (!song || !song.lyrics || S.hearing) return;
        const mine = S.hearing = { at: Date.now() };
        triSay('我逐行翻給你看。', { think: true });
        const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY, lines = lineArr(song.lyrics);
        let raw = '';
        try { raw = await writeAsk(meaningAsk(song, lines, true), { task: 'raw_studio', preset: false, label: '錄音室歌詞意思' }); } catch (e) { console.warn('[RAW 錄音室] 歌詞意思沒寫成', e); }
        if (!S || S.hearing !== mine) return;
        S.hearing = null;
        const m = String(raw || '').match(/<zh>([\s\S]*?)<\/zh>/i);
        if (!m) { triSay('翻不出來，等一下再試。'); return; }
        song.zh = m[1].trim();
        if (five.saved || shelf().includes(song)) { try { S.R.save(); } catch (e) {} }
        triSay('翻好了。');
        backToCd();
    }
    async function hear() {
        const five = S.five || {}, song = five.saved || S.song, r = five.saved || S.result;
        if (!song || S.hearing) return;
        if (song.lyrics) { backToCd(); return; }
        const old = song.heard && song.heard.lines && song.heard.lines.length ? song.heard : null;
        if (old && (old.times || !five.blob)) { backToCd(); return; }   // 舊的沒記時間：重聽一次補上（翻譯同一份就沿用）
        if (!falKey()) { triSay('機器還沒插電。去設置的「AI 模型 → 音樂生成」那格，把鑰匙接上再來。'); return; }
        const lang = song.lang || S.lang, mine = S.hearing = { at: Date.now() };
        const alive = () => !!S && S.hearing === mine;
        triSay('我把歌送去給機器聽一遍，把它唱的字抄下來。', { think: true });
        stage('<div class="rsd-wait"><span></span><span></span><span></span></div>');
        let lines = [], zh = [], times = null;
        try {
            ({ lines, times } = await listen(r, five.blob, lang, alive));
            if (old && old.zh && old.zh.length && old.lines.join('\n') === lines.join('\n')) zh = old.zh;
            else if (lang !== 'en') {
                triSay('抄下來了。我順便翻一下它在唱什麼。', { think: true });
                const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
                let raw = '';
                try { raw = await writeAsk(meaningAsk(song, lines), { task: 'raw_studio', preset: false, label: '錄音室歌詞意思' }); } catch (e) { console.warn('[RAW 錄音室] 歌詞意思沒寫成', e); }
                const m = String(raw || '').match(/<zh>([\s\S]*?)<\/zh>/i);
                zh = m ? m[1].replace(/^\n+|\n+$/g, '').split('\n').map(x => x.trim()) : [];
            }
        } catch (e) {
            if (!alive()) return;
            S.hearing = null;
            triSay(e.message === 'nokey' ? '機器還沒插電。去設置的「AI 模型 → 音樂生成」那格，把鑰匙接上再來。' : (e.message || '機器卡住了。') + '等一下再試。');
            backToCd();
            return;
        }
        if (!alive()) return;
        S.hearing = null;
        song.heard = { lines, zh, times };
        if (five.saved || shelf().includes(song)) { try { S.R.save(); } catch (e) {} }
        triSay(times && S.url ? '機器聽的，有幾個字可能聽錯。按播放，詞會跟著走。' : '機器聽的，有幾個字可能聽錯。');
        backToCd();
    }
    // CD 底下那格歌詞：自己寫的詞直接攤；機器寫的聽寫過才有。有每行的時間就跟著播放亮那一行、格子自己捲；點一行跳到那裡唱
    function lyricsOf(song) {
        if (song.lyrics) return { lines: lineArr(song.lyrics), zh: lineArr(song.zh), times: song.times || null, own: true };
        const h = song.heard;
        return h && h.lines && h.lines.length ? { lines: h.lines, zh: h.zh || [], times: h.times || null, own: false } : null;
    }
    function lyricsBox(ly, song) {
        const sync = !!(ly.times && ly.times.length && S.url), ctx = { verse: 0 };
        const body = ly.lines.map((l, i) => isSec(l) ? secHtml(l, song, ctx)
            : l.trim() ? `<p class="rsd-heard-ln"${sync && ly.times[i] != null ? ` data-at="${ly.times[i]}"` : ''}><span>${S.esc(l)}</span>${ly.zh[i] && !isSec(ly.zh[i]) ? `<small>${S.esc(ly.zh[i])}</small>` : ''}</p>` : '').join('');
        // 跟不到播放時間的（Suno 播放器在別人的網域裡，讀不到唱到哪）：一次走一行、那行亮起來——電腦滾輪一格／方向鍵一下、手機滑一下（bindLyrStep）
        return `<div class="rsd-lyr${sync ? ' is-sync' : ''}" data-s="lyr"><small class="rsd-heard-tip">${ly.own ? '這首的歌詞' : '機器聽寫的歌詞'}</small>${body}</div>`;
    }
    // 手動走歌詞：第一下亮第一行，之後一次一行，捲到那行置中；點某一行就從那行開始
    function lyrStep(d, at) {
        const paper = S && S.el.querySelector('.rsd-lyr:not(.is-sync)');
        if (!paper) return false;
        const lns = [...paper.querySelectorAll('.rsd-heard-ln')];
        if (!lns.length) return false;
        const cur = lns.findIndex(x => x.classList.contains('is-now'));
        const i = at != null ? at : cur < 0 ? (d > 0 ? 0 : lns.length - 1) : Math.max(0, Math.min(lns.length - 1, cur + d));
        if (cur >= 0) lns[cur].classList.remove('is-now');
        paper.classList.add('is-step');
        const el = lns[i]; el.classList.add('is-now');
        paper.scrollTo({ top: Math.max(0, el.offsetTop - paper.clientHeight / 2 + el.offsetHeight / 2), behavior: 'smooth' });
        polLight(el);
        return true;
    }
    // 滾輪一格走一行（連續滾的一串只算一下，間隔 160ms）；手機在歌詞上滑一下走一行，點一下照舊挑那行
    function bindLyrStep() {
        const paper = S && S.el.querySelector('.rsd-lyr:not(.is-sync)');
        if (!paper) return;
        let last = 0, y0 = null;
        paper.addEventListener('wheel', (e) => {
            if (!e.deltaY) return;
            e.preventDefault();
            const now = Date.now(); if (now - last < 160) { last = now; return; }
            last = now; lyrStep(e.deltaY > 0 ? 1 : -1);
        }, { passive: false });
        paper.addEventListener('touchstart', (e) => { y0 = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
        paper.addEventListener('touchmove', (e) => { if (y0 != null) e.preventDefault(); }, { passive: false });
        paper.addEventListener('touchend', (e) => {
            if (y0 == null) return;
            const dy = y0 - e.changedTouches[0].clientY; y0 = null;
            if (Math.abs(dy) > 24) { e.preventDefault(); lyrStep(dy > 0 ? 1 : -1); }
        });
    }
    // ── CD 盒旁的拍立得（12-10）：唱這首的人一人一張，電腦散在 CD 左右兩邊、窄的排在播放器底下；
    //   歌詞走到哪一行，照那段落分給誰（song.parts）：唱的那幾張亮、其他暗；副歌全員全亮；還沒走到任何一行全部照常
    function polsHtml(song) {
        if (!song || !S || S.crew.length < 2 || !S.faceOf) return ['', ''];
        const st = S.R.get(), ids = song.singers && song.singers.length ? song.singers : S.crew.map(x => x.id);
        const ms = ids.map(id => st.members.find(m => m.id === id)).filter(Boolean);
        if (ms.length < 2) return ['', ''];
        const p = partsOf(song, true), cen = p && p.center;
        const one = (m, i) => `<figure class="rsd-pol${m.id === cen ? ' is-center' : ''}" data-pol="${S.esc(m.id)}" style="--r:${[-5, 4, -2, 6, -4, 3][i % 6]}deg;--z:${10 - i}"><span class="rsd-pol-pic"><b>${S.esc(m.name.slice(-1))}</b></span><figcaption>${S.esc(m.name)}</figcaption></figure>`;
        const half = Math.ceil(ms.length / 2);
        const n3 = half >= 3 ? ' is-n3' : '';
        return [`<div class="rsd-pols is-l${n3}">${ms.slice(0, half).map(one).join('')}</div>`, `<div class="rsd-pols is-r${n3}">${ms.slice(half).map((m, i) => one(m, i + half)).join('')}</div>`];
    }
    function paintPols() {
        if (!S || !S.faceOf) return;
        const st = S.R.get();
        S.el.querySelectorAll('[data-pol]').forEach(f => {
            const m = st.members.find(x => x.id === f.dataset.pol); if (!m) return;
            Promise.resolve(S.faceOf(m)).then(html => { const pic = f.querySelector('.rsd-pol-pic'); if (html && pic && pic.isConnected) pic.innerHTML = html; }).catch(() => {});
        });
    }
    function polLight(ln) {
        const pols = S && [...S.el.querySelectorAll('[data-pol]')];
        if (!pols || !pols.length) return;
        let sec = ln; while (sec && !(sec.classList && sec.classList.contains('rsd-sec'))) sec = sec.previousElementSibling;
        const p = partsOf(S.polSong, true), v = sec && p ? p[sec.dataset.k] : null;
        const on = !v ? null : v === 'all' ? pols.map(f => f.dataset.pol) : [].concat(v);
        pols.forEach(f => { f.classList.toggle('is-on', !!on && on.includes(f.dataset.pol)); f.classList.toggle('is-off', !!on && !on.includes(f.dataset.pol)); });
    }
    // ── 誰唱哪段（12-09）：多人唱的歌，四段（主歌一、副歌、主歌二、橋段）各指定一個人或全員，再挑一位站中間。
    //   存在歌上（song.parts），歌詞紙和 CD 盒點那一格就換下一個人；收進抽屜那刻交給 OS_RAW.creditSong 記進資源帳。
    //   錄音那通（singPrompt）照這份寫誰唱哪段
    function partsOf(song, noMake) {
        if (!song || !S || S.crew.length < 2) return null;
        if (!song.parts && !noMake && S.R.autoParts) song.parts = S.castParts ? JSON.parse(JSON.stringify(S.castParts)) : S.R.castParts ? S.R.castParts(S.cast || null, S.crew.map(x => x.id)) : S.R.autoParts(S.crew.map(x => x.id));
        return song.parts || null;
    }
    const oneName = (id) => id === 'all' ? '全員' : ((S.crew.find(x => x.id === id) || {}).name || '—');
    const partName = (v) => Array.isArray(v) ? v.map(oneName).join('、') : oneName(v);
    const SEC_KEY = [[/verse\s*1|主歌\s*一/i, 'v1'], [/verse\s*2|主歌\s*二|rap/i, 'v2'], [/chorus|副歌/i, 'ch'], [/bridge|橋/i, 'br']];
    // ctx：同一首歌一路數下來。歌詞常只寫 [Verse] 不寫第幾段（住戶用 Suno 寫的、模型寫的都有）：
    //   照出現順序數，第一段＝主歌一、第二段＝主歌二，再往後單數雙數輪流；寫了第幾段的照數字單雙
    function secKey(l, ctx) {
        const m = /verse|主歌/i.test(l) && !/pre[\s-]*verse/i.test(l) ? String(l).match(/(?:verse|主歌)\s*([0-9一二三四五六])?/i) : null;
        if (m) {
            const n = m[1] ? ('一二三四五六'.indexOf(m[1]) + 1 || +m[1]) : ctx ? ++ctx.verse : 1;
            if (m[1] && ctx) ctx.verse = n;
            return n % 2 ? 'v1' : 'v2';
        }
        const f = SEC_KEY.find(([re]) => re.test(l)); return f ? f[1] : '';
    }
    function secHtml(l, song, ctx) {
        const p = partsOf(song, true), k = secKey(l, ctx);
        return `<p class="rsd-sec"${k ? ` data-k="${k}"` : ''}>${S.esc(l.replace(/[\[\]]/g, '').replace(/\s*[:：].*$/, ''))}${p && k && p[k] ? `<em data-sec-who="${k}">・${S.esc(partName(p[k]))}</em>` : ''}</p>`;
    }
    function partsHtml(song, locked) {
        const p = partsOf(song, locked);
        if (!p) return '';
        const R = S.R, ks = R.PART_KEYS || [];
        const one = (k, label) => locked
            ? `<span class="rsd-part"><small>${label}</small><b>${S.esc(partName(p[k]))}</b></span>`
            : `<button type="button" class="rsd-part" data-part="${k}"><small>${label}</small><b>${S.esc(partName(p[k]))}</b></button>`;
        return `<div class="rsd-parts${locked ? ' is-locked' : ''}">${locked ? '' : '<span class="rsd-parts-t">點一格換人</span>'}${one('center', '站中間')}${ks.map(x => one(x.k, x.short)).join('')}</div>`;
    }
    function cyclePart(song, k) {
        const p = partsOf(song);
        if (!p) return;
        const ids = S.crew.map(x => x.id).concat(k === 'center' ? [] : ['all']);
        const cur = Array.isArray(p[k]) ? p[k][0] : p[k];
        p[k] = ids[(ids.indexOf(cur) + 1) % ids.length];
    }
    // 只換那一排和段落標題上的名字，不重畫整個畫面（CD 盒重畫會把正在播的歌停掉）
    function paintParts(song) {
        const box = S.el.querySelector('.rsd-parts');
        if (box) box.outerHTML = partsHtml(song);
        const p = partsOf(song, true);
        if (p) S.el.querySelectorAll('[data-sec-who]').forEach(em => { em.textContent = '・' + partName(p[em.dataset.secWho]); });
    }
    function followLyrics() {
        const a = $('audio'), paper = $('lyr');
        if (!a || !paper || !paper.classList.contains('is-sync')) return;
        const lns = [...paper.querySelectorAll('[data-at]')], at = lns.map(x => +x.dataset.at);
        let cur = -1;
        const show = () => {
            const t = a.currentTime + 0.15;
            let i = -1; for (let k = 0; k < at.length; k++) { if (at[k] <= t) i = k; else break; }
            if (i === cur) return;
            if (cur >= 0) lns[cur].classList.remove('is-now');
            cur = i;
            if (i < 0) return;
            const el = lns[i]; el.classList.add('is-now');
            paper.scrollTo({ top: Math.max(0, el.offsetTop - paper.clientHeight / 2 + el.offsetHeight / 2), behavior: 'smooth' });   // 只捲紙，不帶動外層
            polLight(el);
        };
        a.addEventListener('timeupdate', show);
        a.addEventListener('seeked', show);
        a.addEventListener('ended', () => { if (!S) return; playIcon(S.el.querySelector('[data-go="play"]'), false); S.el.classList.remove('is-playing'); });
        paper.addEventListener('click', (e) => {
            const ln = e.target.closest('[data-at]'); if (!ln) return;
            a.currentTime = +ln.dataset.at;
            if (a.paused) { const b = S.el.querySelector('[data-go="play"]'); if (b) b.click(); }
        });
    }
    function backToCd() { if (S && S.five) act5(S.five.blob, S.five.saved, true); }

    // ── 第三幕：TRI 寫一首詞（一通，連這首的曲風描述）
    // 寫詞、改稿共用。舞曲聽的是順不順、好不好跟著唱，不是含意：
    //   寫成規格書（體現背景、潛台詞、一個比喻延伸到底）模型會照單全收，寫成押韻的說明書；文字模型又聽不到拍子，一行塞太多字，
    //   唱的那邊只好把旋律拉扯變形。所以只管：每行短、副歌重複的短句、意思簡單、每段剛好四行（短段唱的那邊會重複歌詞補小節）
    //   但只限字數、又不准比喻不准交代，模型沒東西可寫，會拿同一個詞反覆湊滿行。所以每段給一件工作（主歌寫此刻的小動作和身邊的東西），
    //   長度改成一個範圍＋對應行差不多長，重複只准在副歌
    const FORM = '- 固定這個結構：[Verse 1] [Chorus] [Verse 2] [Chorus] [Bridge] [Chorus]，段落標籤自己一行，每一段剛好四行（唱歌的機器照四小節一句走，少於四行它會自己重複歌詞把空拍補滿）；三次副歌一字不改。\n'
        + '- 每段做的事不一樣：Verse 1 用一兩個你自己挑的畫面讓情緒透出來，不說出情緒的名字；Chorus 只說這份情緒最想說出口的話，hook 放第一行；Verse 2 換一個時間點和新的小細節，不重複 Verse 1 用過的東西；Bridge 換一個角度（對自己說，或終於說出真話），比前面都安靜。';
    function WRITE_RULES(L) {
        return [
            '- 每行長度：' + L.line + '；一口氣唱得完。兩段主歌對應的那一行、副歌的每一行，長度差不多（差兩個音／兩個字以內），唱的那邊才好套同一段旋律。',
            '- 副歌四行：hook 那句出現兩次，另外兩行把 hook 的意思說得更清楚。重複只放在副歌，主歌和 Bridge 的每一行都是新的話，同一個詞一段裡不出現兩次。',
            '- 口語、簡單、有態度。整首最多一個比喻，有的話一路延伸到底；不交代前因後果，只寫此刻。' + L.talk,
            '- 押韻大概押到就好，近似音也算。',
            '- 不要陽光打氣、不要中二台詞；這些詞一首最多出現一個：' + L.cliche + '。',
            '- 每一行都要是有意思的字；只出聲不帶意思的字（噢、啊、啦、yeah、oh 這類）不拿來湊行數，整首最多一處' + (many() ? '（括號裡團員的回話和短喊不算）' : '') + '。',
            // 句尾括號回音每首都有＝過時的老套寫法，模型又愛挑虛字、單音節來喊，大寫口號變成一直喊麥：預設不用，團員靠換人接唱分出來；短喊最多一聲
            many() ? '- 整團唱：靠換人接唱分出每個人，不靠回音。句尾括號回音（別的團員重複最後幾個字）預設不用，只有這首的情境真的是兩個人在對話、對喊時才用，整首最多一處：只重複主唱那句裡有意思的關鍵詞，不挑虛字、語助詞、單個音節或句中隨便一個字；用唱的，不喊、不寫大寫和驚嘆號。短喊（Hey!、Come on! 這類）整首最多一聲，可以沒有；不寫全團一起喊的口號。' : '',
        ].filter(Boolean).join('\n');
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
    const partWho2 = (v) => Array.isArray(v) ? v : v ? [v] : [];
    // 唱歌的聲音：簽約時星探那通寫的（app.sing，英文）；舊存檔、開局那位沒有就照位置給一個
    const SING_OF_ROLE = { 主唱: 'a clear, strong high voice that carries the chorus', 主舞: 'a light, airy mid-range voice for short melodic lines', 門面: 'a soft, smooth mid-range voice with a gentle tone' };
    const voiceOf = (m) => String((m && m.app && m.app.sing) || SING_OF_ROLE[m && m.role] || 'a natural mid-range voice').trim();
    // 每個人的聲音寫法（曲風那段「誰是什麼聲音」用）；撞在一起的人補一個字拉開
    const VOICE_SPREAD = ['deeper', 'brighter', 'breathier', 'warmer', 'huskier', 'sharper'];
    function voiceTag(m, dup) {
        let w = voiceOf(m).replace(/^(a|an|the)\s+/i, '').replace(/[.;]+$/, '').split(/\s+(?:that|who|which|for|to)\s+/i)[0].split(/\s+/);
        if (w.length > 9) { const k = w.findIndex((x, i) => i > 1 && /^with$/i.test(x)); w = w.slice(0, k > 0 ? k : 9); }
        const v = w.join(' ').replace(/[,;]+$/, '');
        return dup ? VOICE_SPREAD[(dup - 1) % VOICE_SPREAD.length] + ' ' + v : v;
    }
    function voiceTags() {
        const raw = S.crew.map(m => voiceOf(m).toLowerCase()), tag = {};
        S.crew.forEach((m, i) => { tag[m.id] = voiceTag(m, raw.slice(0, i).filter(x => x === raw[i]).length); });   // 第幾個撞同一種寫法的
        return tag;
    }
    // 每個人整首固定一個唱法詞，不跟著段落換：Rap 的人 Rap、主唱 Powerful Vocal，其他人各拿一個不重複的
    const DELIV_RAP = ['Rhythmic Rap', 'Powerful Rap'];
    const DELIV_SING = ['Emotional Vocal', 'Melodic Hook', 'Soft Vocal', 'Breathy Vocal', 'Smooth Vocal', 'Airy Vocal'];
    function delivOf(pp) {
        const roles = (id) => { const w = S.cast && S.cast.who && S.cast.who[id]; return (w && w.roles) || []; };
        const isMain = (m) => S.cast && S.cast.who ? roles(m.id).indexOf('main') >= 0 : m.role === '主唱';
        const rap = (pp && pp.rap) || [], out = {}, used = {};
        const take = (list) => { const x = list.find(d => !used[d]) || list[0]; used[x] = 1; return x; };
        S.crew.forEach(m => { if (rap.indexOf(m.id) >= 0) out[m.id] = take(DELIV_RAP); });
        S.crew.forEach(m => { if (!out[m.id] && isMain(m)) out[m.id] = used['Powerful Vocal'] ? take(DELIV_SING) : take(['Powerful Vocal']); });
        S.crew.forEach(m => { if (!out[m.id]) out[m.id] = take(DELIV_SING); });
        return out;
    }
    // 寫詞那邊的標籤是 [Verse 1: 名字]（歌詞紙、CD 盒、MV 都照冒號拆），送去唱之前才換成下面的格式
    const secLabel = (l) => String(l).replace(/[\[\]]/g, '').replace(/\s*[:：].*$/, '').replace(/\s+[–—-]\s+.*$/, '').trim();
    // 副歌誰帶：經紀人把副歌排給某人就是他；排全員就給主唱（Powerful Vocal 那位），沒有主唱給橋段那位、再沒有給第一個人
    function leadOf(pp, dv) {
        const own = partWho2(pp && pp.ch).find(id => id !== 'all');
        if (own) return own;
        dv = dv || delivOf(pp);
        const main = S.crew.find(m => dv[m.id] === 'Powerful Vocal');
        if (main) return main.id;
        const br = partWho2(pp && pp.br).find(id => id !== 'all');
        return br || (S.crew[0] && S.crew[0].id);
    }
    // 最後一次副歌接後兩行的人：橋段那位、主歌一、主歌二裡第一個不是帶副歌的，都沒有就隨團員順序
    function secondOf(pp, lead) {
        const pool = ['br', 'v1', 'v2'].map(k => partWho2(pp && pp[k])).reduce((a, b) => a.concat(b), []).concat(S.crew.map(m => m.id));
        return pool.find(id => id && id !== 'all' && id !== lead) || null;
    }
    const isMainChorus = (label) => /chorus|副歌/i.test(label) && !/pre|post|前|後/i.test(label);
    // 送去唱的段落標籤：段落＋團員名字＋這個人整首固定的唱法，例 [Verse 1 – 名字 / Soft Vocal]。
    //   聽得出好幾個人的團歌都是這種寫法，換名字＝讓機器看出換人了；名字和音色的對照寫在曲風那段（singPrompt）。
    //   沒有「全員一起唱」：一起唱會唱成合唱團，一起喊又變成整首在喊麥。全員的段落一律給帶副歌的人唱旋律；
    //   副歌前幾次主唱自己帶，最後一次換人接唱：主唱唱前兩行、另一個團員接後兩行（不合唱、不喊、不回音），讓最後一段跟前面不一樣。
    //   誰唱哪段照 song.parts（不照寫詞那邊標籤上的名字，分段後來改過也對）；一段兩個人的，第三行前面插一個同段的新標籤換人
    function tagLyrics(lyrics, pp) {
        if (!pp || !many()) return lyrics;
        const dv = delivOf(pp), lead = leadOf(pp, dv);
        const who = (id) => { const m = S.crew.find(x => x.id === id); return m ? m.name + ' / ' + dv[id] : ''; };
        const lines = lineArr(lyrics);
        const chTotal = lines.filter(l => isSec(l) && isMainChorus(secLabel(l))).length;
        const out = [], ctx = { verse: 0 }; let split = null, n = 0, chN = 0;
        lines.forEach(l => {
            if (isSec(l)) {
                split = null; n = 0;
                const k = secKey(l, ctx), label = secLabel(l);
                const v = k ? pp[k] : null;
                if (!v) { out.push('[' + label + ']'); return; }
                if (k === 'ch' && isMainChorus(label)) {
                    chN++;
                    const id = v === 'all' ? lead : [].concat(v)[0];
                    out.push('[' + label + (who(id) ? ' – ' + who(id) : '') + ']');
                    const two = chN === chTotal && chTotal > 1 ? secondOf(pp, id) : null;
                    if (two && who(two)) split = '[' + label + ' – ' + who(two) + ']';
                    return;
                }
                if (v === 'all') { out.push('[' + label + (who(lead) ? ' – ' + who(lead) : '') + ']'); return; }
                const ids = [].concat(v);
                out.push('[' + label + (who(ids[0]) ? ' – ' + who(ids[0]) : '') + ']');
                if (ids[1] && ids[1] !== ids[0] && who(ids[1])) split = '[' + label + ' – ' + who(ids[1]) + ']';
                return;
            }
            if (l.trim()) { n++; if (split && n === 3) { out.push(split); split = null; } }
            out.push(l);
        });
        return out.join('\n');
    }
    // 經紀人排好的分段（進棚前那一頁），給寫詞那通照著寫；段落標籤寫成 [Verse 1: 名字]，一段兩個人寫 [Verse 1: 甲 / 乙]（前兩行甲、後兩行乙）
    function castNote() {
        const p = S.castParts;
        if (!many() || !p) return '';
        const W = (k) => { const v = p[k]; return Array.isArray(v) ? oneName(v[0]) + '（前兩行）、' + oneName(v[1]) + '（後兩行）' : oneName(v); };
        const rap = (p.rap || []).length && (Array.isArray(p.v2) ? p.v2 : [p.v2]).some(id => (p.rap || []).indexOf(id) >= 0);
        const role = (id) => { const w = (S.cast && S.cast.who && S.cast.who[id]) || {}; return (w.roles || []).map(r => ({ main: '主唱', sub: '副唱', rap: 'Rap' })[r]).filter(Boolean).join('、') || '副唱'; };
        return '分段是經紀人排好的，照這份寫，不要改人：Verse 1：' + W('v1') + '；Chorus：' + oneName(leadOf(p)) + ' 唱，最後一次副歌後兩行換 ' + oneName(secondOf(p, leadOf(p))) + ' 接（不要大家一起唱、不要喊、不要回音）；Verse 2' + (rap ? '（Rap）' : '') + '：' + W('v2') + '；Bridge：' + W('br') + '。'
            + '段落標籤寫上誰唱，例如 [Verse 1: ' + oneName(Array.isArray(p.v1) ? p.v1[0] : p.v1) + ']、一段兩個人寫 [Verse 1: 甲 / 乙]（前兩行甲、後兩行乙），每個人唱的那幾行照他的聲音和位置寫。\n'
            + '  位置：' + S.crew.map(x => x.name + ' ' + role(x.id)).join('、') + '；站中間：' + oneName(p.center) + '。';
    }
    function singers() {
        if (!many()) return '唱的人：' + whoIs(S.member) + '聲音：' + voiceOf(S.member) + '。';
        const c = S.crew;
        if (S.castParts) return '整團 ' + c.length + ' 個人一起唱：\n' + c.map(x => '  ・' + x.name + '（' + (x.role || '') + (x.age ? '，' + x.age + ' 歲' : '') + '）聲音：' + voiceOf(x)).join('\n') + '\n'
            + '曲風描述的人聲那段要寫明是 ' + c.length + ' 個不同的聲音，照上面每個人的聲音寫出各自的音色，誰唱哪段照下面的分段，要聽得出是一團人在互相接，不要寫成一個人在唱：\n'
            + '  ・換人接唱：一個人唱完自己那幾行，下一個人接下去唱新的詞（members trading lines），不寫回音、合唱、喊口號；\n'
            + (S.castParts.rap && S.castParts.rap.length ? '  ・Rap 那段進來前編曲先抽到只剩鼓和貝斯（beat strips back to punchy drums and bass for the rap verse）；\n' : '')
            + '  ・音色高低錯開：主唱扛副歌旋律，副歌一個人唱，最後一次副歌後半換另一個人接；不寫合唱、和聲、回音、喊口號。\n- ' + castNote();
        return '整團 ' + c.length + ' 個人一起唱：\n' + c.map(x => '  ・' + x.name + '（' + (x.role || '') + (x.age ? '，' + x.age + ' 歲' : '') + '）聲音：' + voiceOf(x)).join('\n') + '\n'
            + '曲風描述的人聲那段要寫明是 ' + c.length + ' 個不同的聲音，照上面每個人的聲音寫出各自的音色和誰唱哪一段，要聽得出是一團人在互相接，不要寫成一個人在唱：\n'
            + '  ・主歌不讓一個人唱滿，每兩到四小節換一個聲音接下去（vocal tag-team、trading verses）；\n'
            + '  ・換人接唱：一個人唱完自己那幾行，下一個人接下去唱新的詞（members trading lines），不寫回音、合唱、喊口號；\n'
            + '  ・第二段主歌給聲音最低、最有顆粒感的人 rap，進 rap 前編曲先抽到只剩鼓和貝斯（beat strips back to punchy drums and bass for the rap verse）；\n'
            + '  ・音色高低錯開：最清亮的高音扛副歌旋律，其他人在主歌 rap、接唱；副歌一個人唱，最後一次副歌後半換另一個人接；不寫合唱、和聲、回音、喊口號。';
    }
    const styleNote = () => { try { return String(S.R.get().demo.styleNote || ''); } catch (e) { return ''; } };
    // 自訂那卷的紙：用中文自己寫想要的歌（曲風、聲音、快慢、寫給誰），選了別卷就不算數
    const wishOf = () => S.tape && S.tape.custom ? String(S.wish || '').trim() : '';
    // 寫詞那通，兩顆鈕各一通：
    //   write＝一起寫詞，TRI 寫整首（意思講得清楚，但唱的那邊只能照字唱，字多節奏會卡），出歌詞紙可以改；
    //   auto＝全交給 TRI，她只定副歌那句和幾個畫面，其他行唱的那邊配著旋律自己寫（節奏最順、詞比較普通），直接進棚
    function coverSvc() {
        const IM = win.OS_IMAGE_MANAGER || window.OS_IMAGE_MANAGER;
        try { return (IM && IM.serviceForUse && IM.serviceForUse(COVER_USE)) || ''; } catch (e) { return ''; }
    }
    function coverRule() {
        const svc = coverSvc();
        if (!svc) return '';
        return '<cover> 是這首 Demo 的封面畫，給生圖模型的提示詞：' + (svc === 'novelai' ? '英文 Danbooru 標籤，逗號分隔' : '英文寫成一段畫面描述') + '。正方形的專輯封面，用一個場景或幾樣東西、光線和色調表現這首歌的感覺；畫面裡不要有人、不要有字。';
    }
    function triAsk(mode) {
        const A = mode !== 'auto', cv = coverRule();
        const st = S.R.get(), sp = S.spark, tape = S.tape;
        const { mood, pace } = feel(), L = LANGS[S.lang] || LANGS.ko, team = st.team === 'girl' ? '女團' : '男團';
        const sys = [
            A ? '你是製作人 TRI，替新人' + team + '錄一首 Demo，整首' + L.name + '歌詞由你寫。好唱、好記最重要，意思簡單就好，不用解釋背景。'
                : '你是製作人 TRI，替新人' + team + '錄一首 Demo，歌詞是' + L.name + '。詞讓唱歌的機器配著旋律自己寫，你只定副歌那一句和三、四個要寫進主歌的具體畫面，再寫這首的曲風描述。',
            // 模型會把「你是製作人替新人錄 Demo」這個工作情境當成歌的內容（唱出半夜在寫詞），所以明講歌的題目只有那份情緒
            '- 歌是唱的人在說自己心裡的話。寫歌、錄音、練習、舞台、出道、當偶像這些事本身不是歌的題目，這段要求和情緒卡上的字也不要搬進歌裡。',
            '- 一首只唱這一份情緒，不要轉成勵志歌（不唱堅持、努力、不放棄、夢想、加油）。',
            A ? FORM : '',
            A ? WRITE_RULES(L) : '',
            A ? '' : '<hook> 是副歌那一句，機器每次副歌都會照唱：' + L.hook + '、順口、有意思，一聽就記得；不要直接把題目或靈感的字照搬。<images> 是三、四個要寫進主歌的具體東西（地方、物品、動作），英文、逗號隔開，要看得到摸得到，是你自己挑來表達這份情緒的，不用是唱的人身邊真的有的東西，也跟寫歌錄音無關。曲風描述最後補一兩句英文交代歌詞的內容：唱的人想對誰說什麼心裡話、什麼語氣。',
            SOUND_RULES,
            cv,
            // 模型會把給它的每個東西都當成一定要寫進去的材料（給便利商店就唱購物、塑膠袋），所以照順序想、明講原本的場景可以整個丟掉
            '先在 <thinking></thinking> 裡照順序想（這段不給經紀人看）：一、這份情緒底下真正的心情是什麼；二、整首歌只想對誰說哪一句話；三、挑能表達這句話的畫面，畫面你自己挑，可以跟情緒卡、唱的人的生活完全無關，原本的地方、物品、事件整個丟掉也可以；四、照結構寫。再想要的聲音、誰唱哪段；副歌那句先想三個候選，挑最順口、最想跟著唱的' + (A ? '；打一份草稿自己唸一遍，太長的砍短、拗口的換掉、像在說明的刪掉、同一個詞拿來湊行的換成新的話，數一次每段是不是剛好四行、對應的行長度差不多。' : '；哪幾個畫面最像這首。'),
            '想完只輸出這個格式（thinking 以外不要別的字）：',
            A ? '<song><title>中文歌名</title><hook>副歌第一句（' + L.name + '）</hook><hook_zh>那句的中文意思</hook_zh><lyrics>整首' + L.name + '歌詞</lyrics><zh>整首每一行的中文意思，行數跟上面一樣、段落標籤照抄</zh><sound>這首的曲風描述（英文）</sound>' + (cv ? '<cover>封面畫的提示詞</cover>' : '') + '<tri>TRI 看完這首的一句評語（中文、話少、帶點毒舌的幽默、十五字內）</tri></song>'
                : '<brief><title>中文歌名</title><hook>副歌那一句</hook><hook_zh>那句的中文意思</hook_zh><images>三、四個具體畫面（英文，逗號隔開）</images><sound>這首的曲風描述（英文）</sound>' + (cv ? '<cover>封面畫的提示詞</cover>' : '') + '<tri>TRI 對經紀人說的一句話（中文、話少、帶點毒舌的幽默、十五字內）</tri></brief>',
        ].filter(Boolean).join('\n');
        const user = [
            '這次要的：',
            wishOf() ? '- 經紀人自己寫的（曲風和聲音全照這個）：' + wishOf() : '- 感覺：' + mood + '，速度' + pace + '，' + tape.t + '。',
            '- ' + singers(),
            !many() && crew() ? '- 團員：' + crew() : '',
            sp.concept ? '- 這首的概念詞：「' + sp.t + '」。拿它當整首的主題和歌名的切入點，用比喻去發揮它，不照字面寫成在講這個東西；情緒和態度由你定，要跟上面的感覺、卡帶合得來。'
            : '- 這首要唱的情緒：' + sp.t + (sp.heart && sp.heart !== sp.t ? '（' + (sp.who || '他') + '心裡那句：「' + sp.heart + '」，只是讓你抓到這份情緒有多重，不要引用、也不要改寫進歌裡）' : '') + '\n'
                + '  把這份情緒唱出來就好：用唱的人此刻的心情和他會講的話去寫，副歌是這份情緒最想說出口的那一句。這份情緒是怎麼來的、發生了什麼事、在什麼地方，都不用寫進歌裡（寫了歌就變成在交代經過）。',
            wishOf() ? '' : '- 曲風描述的起點：' + soundBase(),
        ].filter(Boolean).join('\n');
        return [{ role: 'system', content: sys }, { role: 'user', content: user }];
    }
    // 歌名是一行字：模型帶進來的標籤、粗體記號拿掉，空白併成一格，最長 30 字（跟自己填歌名那格一樣）
    const songTitle = (t) => Array.from(String(t || '').replace(/<[^>]*>/g, '').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim()).slice(0, 30).join('');
    function briefParse(raw) {
        const m = String(raw || '').match(/<brief>([\s\S]*?)<\/brief>/i);
        if (!m) return null;
        const g = (t) => { const x = m[1].match(new RegExp('<' + t + '>([\\s\\S]*?)<\\/' + t + '>', 'i')); return x ? x[1].trim() : ''; };
        const sound = g('sound');
        if (!sound) return null;
        return { title: songTitle(g('title')) || S.tape.t + ' Demo', lyrics: '', zh: '', auto: true, brief: true, lang: S.lang, sound, hook: g('hook').replace(/["“”]/g, '').trim(), hookZh: g('hook_zh'), images: g('images'), cover: g('cover'), tri: g('tri') };
    }
    function lyricParse(raw) {
        const out = [];
        String(raw || '').replace(/<song>([\s\S]*?)<\/song>/gi, (_, b) => {
            const g = (t) => { const m = b.match(new RegExp('<' + t + '>([\\s\\S]*?)<\\/' + t + '>', 'i')); return m ? m[1].trim() : ''; };
            const s = { title: songTitle(g('title')), hook: g('hook'), hookZh: g('hook_zh'), lyrics: g('lyrics'), zh: g('zh'), tri: g('tri'), sound: g('sound'), cover: g('cover') };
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
    function bpmNow() {
        const tape = S.tape, f = S.fast;
        return Math.max(66, Math.min(150, Math.round(f <= 0.5 ? 76 + (tape.bpm - 76) * (f / 0.5) : tape.bpm + (f - 0.5) * 28)));
    }
    function bpmOf(song) {
        const m = String((song && song.sound) || '').match(/(\d{2,3})\s*BPM/i);
        return Math.max(60, Math.min(180, m ? +m[1] : bpmNow()));
    }
    function soundBase() {
        const tape = S.tape;
        const bpm = bpmNow();
        const cut = tape.custom ? -1 : tape.en.indexOf('. '), genre = cut < 0 ? tape.en : tape.en.slice(0, cut), kit = cut < 0 ? '' : tape.en.slice(cut + 2);
        const K = S.sweet < 0.4 ? { mood: 'Bright, Emotional, warm and tender', key: ' in G major', sing: 'soft, breathy and intimate, opening up warmly in the chorus' }
            : S.sweet > 0.6 ? { mood: 'Dark, Ominous, tense and cold from start to finish, a darker take on the genre', key: ' in D minor', sing: 'dry, close-mic, restrained, cold and cynical, building intensity into the final chorus' }
            : null;
        const f = S.fast, groove = f < 0.4 ? ', slow, unhurried half-time feel' : f > 0.6 ? ', driving, energetic beat' : '';
        return ['In the style of ' + genre + '.', K ? 'Mood: ' + K.mood + '.' : '', kit ? kit + '.' : '', bpm + ' BPM' + (K ? K.key : '') + groove + '.', K ? 'Delivery: ' + K.sing + '.' : ''].filter(Boolean).join(' ');
    }
    // 唱歌那邊的整段：開頭類型、這首的聲音（寫詞那通寫的 song.sound，沒有就用起點）、人聲性別年紀、語言、長度。
    //   性別、年紀、語言一律由這裡寫死，不交給模型（只寫 young male 會混女聲、兩種性別都提會唱成對唱）
    const NUM_EN = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
    function singPrompt(song) {
        if (song.raw) return String(song.raw);
        const pp = many() ? partsOf(song) : null;
        const v2rap = pp && (pp.rap ? partWho2(pp.v2).some(id => pp.rap.indexOf(id) >= 0) : pp.v2 !== 'all');
        const team = S.R.get().team === 'girl' ? 'girl' : 'boy';
        const sex = team === 'girl' ? 'female' : 'male', Sex = team === 'girl' ? 'Female' : 'Male';
        const lang = LANGS[song.lang || S.lang] || LANGS.ko;
        const N = S.crew.length;
        const dv = pp ? delivOf(pp) : {}, vt = many() ? voiceTags() : {};
        const mains = S.cast && S.cast.who ? S.crew.filter(m => ((S.cast.who[m.id] || {}).roles || []).indexOf('main') >= 0).length : 0;
        const style = [
            // 團歌 Style 欄的寫法：開頭先講幾人團（不寫 boy／teen，會唱成小孩）
            many() ? (NUM_EN[N] || N) + '-member ' + sex + ' idol group, modern K-pop song.' : 'Modern K-pop ' + sex + ' idol song.',
            String(song.sound || '').trim() || soundBase(),
            VOICE_LOCK[team].replace('a K-pop idol group of ', 'a K-pop idol group of ' + (S.crew.length > 1 ? S.crew.length + ' ' : '')) + ' ' + lang.sing,
            // 聽得出好幾個人的團歌，Style 欄都有這組詞（讓機器換人）；範本裡的 Explosive 不收，唱的那邊會推爆（見 SOUND_RULES）。
            //   不寫 harmonies／choir／Full Group（會唱成合唱團）、shouts／chants（會一直喊麥）、Call And Response／echoes（每首都回音很老套）：團員靠輪流接唱分出來
            many() ? [
                'Powerful ' + Sex + ' Group Vocals', mains >= 2 ? 'Twin ' + Sex + ' Lead Vocals' : '', (pp ? (pp.rap || []).length : true) ? 'Dynamic Rap Exchanges' : '',
                'members trading lines', 'Catchy Rhythmic Vocal Hooks', 'contrasting solo vocal colors',
            ].filter(Boolean).join(', ') + '. Sung by ' + N + ' distinct ' + sex + ' voices. Every line is sung by a single solo voice and the members take turns, each singing their own lines; the last chorus is handed from the lead to a second member halfway through. Members and their voices: '
                + S.crew.map(m => m.name + (dv[m.id] ? ' (' + dv[m.id] + ')' : '') + ' – ' + vt[m.id]).join('; ') + '.'
                + (song.lyrics && /\([^)]+\)/.test(song.lyrics) ? ' Words in parentheses are sung by another member, once.' : '')
                + (pp ? (v2rap ? ' The beat strips back to punchy drums and bass for the rap verse.' : '')
                    // 沒給詞（全交給 TRI）就沒有段落標籤可以帶人，誰唱哪段寫在這裡
                    + (song.lyrics ? '' : ' Section assignment: ' + [['Verse 1', 'v1'], ['Verse 2', 'v2'], ['Bridge', 'br'], ['Chorus', 'ch']].map(([t, k]) => { const nm = (id) => (S.crew.find(x => x.id === (id === 'all' ? leadOf(pp, dv) : id)) || {}).name || ''; return t + ' – ' + partWho2(pp[k]).map(nm).join(' then ') + (k === 'ch' ? ', and in the last chorus ' + nm(secondOf(pp, leadOf(pp, dv))) + ' takes over the second half' : ''); }).join('; ') + '.')
                    : ' Verse 2 is a rap by the lowest, grittiest voice, and the beat strips back to punchy drums and bass for it. The brightest high voice carries the chorus melody while the others answer underneath.')
                : 'Lead voice: ' + voiceOf(S.member) + '.',
            S.spark && S.spark.en && !song.brief && (song.auto || !song.sound) ? (S.spark.concept ? 'The whole song is built around one concept: ' + S.spark.en + '.' : 'The whole song carries one feeling: ' + S.spark.en + '.') : '',
            // 只給副歌那句時 Lyria 會把那句當整首唱、一直重複，所以機器自己寫詞這條不送 hook，只給畫面
            song.lyrics ? '' : 'Write original lyrics in which every verse and the bridge bring fresh new lines. Every lyric line is made of meaningful words, spoken from the singer\'s own heart.',
            !song.lyrics && song.images ? 'Work these concrete images into the verses: ' + song.images.replace(/\s+/g, ' ').trim() + '.' : '',
            'Balanced studio mix with clear instrument separation and controlled dynamics, leaving room for the vocal.',
            song.lyrics ? 'A complete song of about two and a half minutes. Sing the lyrics in order, each line once, following the section tags. Polished studio demo.'
                : 'Structure: intro, verse, chorus, verse, chorus, bridge, final chorus, about two and a half minutes. Polished studio demo.',
        ].filter(Boolean).join('\n');
        return song.lyrics ? style + (pp ? '\nEach section tag names the member who sings it and how they sing; switch to that member\'s voice exactly at the tag, so every member is clearly heard as a different person.' : '') + '\n\nLyrics:\n' + tagLyrics(song.lyrics, pp) : style;
    }
    // 曲風描述怎麼寫（寫詞那通、聽完說哪裡不對那通共用）。照偶像團歌 Style 欄常見的骨架（男團、女團兩份範本抽出來的順序，不給整句範本，免得每首都抄同一串），
    //   BPM 和調性照 Lyria 官方指南留著；範本收尾常用的 anthem／explosive 那類詞不收，見最後一條
    const SOUND_RULES = [
        '<sound> 是給唱歌那台機器的曲風描述：英文、60～110 個字，用逗號隔開的短語照這個骨架接下去（照骨架自己填，不抄別首的整句）：主曲風＋融合的一兩種曲風 → 鼓和低音怎麼打 → 唱法（rap 段、主唱、副歌各一個形容，像 rhythmic rap verses、emotional yet strong vocals、catchy melodic chorus）→ 主旋律樂器或合成器 → 一句舞台感（像 energetic dance performance）→ 三個氣質詞（像 confident, playful, stylish）→ modern J-pop/K-pop inspired idol sound → 速度（幾 BPM）和調性 → 最後一句寫最後一段怎麼收（像 last chorus handed between two members）。幾人團、男女、年紀、語言另外會補上，不用寫。',
        '- 聲音要像這個人、這份情緒：他是什麼樣的人、這首要讓人感覺到什麼，就寫成那樣的聲音；卡帶和旋鈕給的是起點，可以照這首調整。',
        '- 可以寫誰唱哪一段、用什麼音色和唱法（tenor、baritone、rap 這類），但不寫男女、年紀、語言（另外會補上）；不寫真實的歌手、團名、歌名。',
        '- 想避開的東西改成正面寫出想要的樣子，不寫 no、not、without（機器看不懂否定，寫了反而會加進去）。',
        '- 不用把音量和規模往上堆的詞（explosive、massive、stadium、anthem、epic、huge、wall of sound、supersaw 這類）：機器會把每個頻段推到紅線，破音、糊成一團。要有力量就寫清楚是哪個樂器在哪一段推上去；合成器寫清脆的撥弦或乾淨的和弦。',
        '- 不寫 choir、gospel、harmonies、full group 這類合唱的詞（會唱成合唱團），也不寫 shouts、chant、hype（會一直喊麥）、echo、call and response（每首都回音很老套）；團員分工寫成輪流接唱（members trading lines）。',
    ].join('\n');

    // ── 畫面
    const $ = (k) => S && S.el.querySelector('[data-s="' + k + '"]');
    function triSay(txt, opts) {
        const box = $('say');
        if (!box) return;
        const P = S.producer;
        if (P && !P.greeted) { P.greeted = true; txt = 'TRI 今天不在。我是新來的製作人，' + P.name + '。' + txt; }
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

    // 第一幕先抽練習生的生活碎片（小劇場、每週事件留下的，st.sparks）最多兩張，剩下的從 SPARKS 補，至少一張是別種情緒
    // 靈感卡翻牌聲：卡出現、挑一張、換一批時放。走素顏企劃音效 OS_RAW_SFX 的 'flip'（同一個檔，跟其他音效共用音量和壓縮）
    function flipSfx() { const X = win.OS_RAW_SFX || window.OS_RAW_SFX; if (X) X.play('flip'); }
    // 同一批不准同一張：生活碎片照「卡面那句＋心裡那句」去重（同一個每週事件發給兩個人，會留下兩張一模一樣、只差名字的）；
    //   換一批不抽回剛剛那三張（key），不夠才放寬
    function drawCards(avoid) {
        const seen = new Set(), no = avoid || new Set();
        const lifeAll = ((S.R.sparks && S.R.sparks()) || []).map(x => ({ k: x.id, life: true, t: x.feel || x.heart || x.moment, who: x.who, from: x.from, heart: x.feel ? x.heart : '' }));
        const uniq = (list) => list.filter(c => { const sig = c.t + '|' + (c.heart || ''); if (seen.has(sig)) return false; seen.add(sig); return true; });
        const fresh = (list) => { const f = list.filter(c => !no.has(c.k) && !no.has(c.t + '|' + (c.heart || ''))); return f.length ? f : list; };   // 剛剛那批：同 id 或同內容（同事件給兩個人那種雙胞胎）都不再抽
        const life = uniq(pick(fresh(lifeAll), lifeAll.length)).slice(0, 2);
        const rest = 3 - life.length, nC = rest >= 2 ? 1 : (Math.random() < 0.5 ? 1 : 0);
        const fill = (pool, n) => uniq(pick(fresh(pool), pool.length)).slice(0, n);
        return life.concat(fill(CONCEPTS, nC), fill(SPARKS, rest - nC));
    }
    function act1(again) {
        S.markHint = false;
        setAct(1);
        // 卡面大字是情緒；偶遇寫的舊碎片沒有情緒，拿心裡那句頂上（場面不上卡、也不送 TRI）
        const life = (S.cards = drawCards(again && S.cards ? new Set(S.cards.flatMap(c => [c.k, c.t + '|' + (c.heart || '')])) : null)).filter(c => c.life);
        triSay(life.length ? '這幾張是他們最近心裡卡著的，還有幾張我塞的。挑一張。' : '挑一張。一個感覺，或一個詞，歌就從這裡開始。');
        stage(`<div class="rsd-cards-wrap"><div class="rsd-cards">${S.cards.map((c, i) => c.life
            ? `<button type="button" class="rsd-card is-life" data-spark="${i}"><span class="rsd-card-who">${S.esc(c.who)}・${S.esc(c.from)}</span><b>${S.esc(c.t)}</b>${c.heart ? `<q>${S.esc(c.heart)}</q>` : ''}</button>`
            : `<button type="button" class="rsd-card${c.concept ? ' is-concept' : ''}" data-spark="${i}"><span class="rsd-card-ico">${S.fa(c.fa)}</span><b>${S.esc(c.t)}</b></button>`).join('')}</div>
<div class="rsd-row rsd-cards-row"><button type="button" class="rsd-go is-ghost" data-go="reroll">${S.fa('fa-rotate')}換一批</button></div></div>`);
        flipSfx();
    }
    function act2() {
        setAct(2);
        S.tape = S.tape || TAPES[0];
        triSay('「' + S.spark.t + '」……好。挑一卷帶子，旋鈕自己轉，好了交給我。');
        const knob = (k, l, r) => `<div class="rsd-knob" data-knob="${k}"><button type="button" class="rsd-knob-side" data-turn="${k}:-1">${l}</button><span class="rsd-knob-dial" data-dial="${k}" role="slider" tabindex="0" aria-label="${l}到${r}" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${Math.round(S[k] * 4)}"><i></i></span><button type="button" class="rsd-knob-side" data-turn="${k}:1">${r}</button></div>`;
        // 第一幕挑的那張卡＝這首的情緒（旋鈕只管唱得甜還是狠）：放在調音台最上面看得到，點了回去重抽
        const sk = S.spark || {};
        stage(`<div class="rsd-desk">
  <button type="button" class="rsd-desk-spark" data-go="recard"><span class="rsd-desk-spark-ico">${S.fa(sk.fa || 'fa-heart')}</span><span class="rsd-desk-spark-t"><small>這首的情緒${sk.life && sk.who ? '・' + S.esc(sk.who) : ''}</small><b>${S.esc(sk.t || '')}</b></span><span class="rsd-desk-spark-go">${S.fa('fa-rotate')}換一張</span></button>
  <div class="rsd-tapes">${TAPES.map(t => `<button type="button" class="rsd-tape is-${t.c}${S.tape.k === t.k ? ' is-in' : ''}" data-tape="${t.k}"><span class="rsd-tape-label">${S.esc(t.t)}<small>${S.esc(t.sub)}</small></span><span class="rsd-tape-reels"><i></i><i></i></span></button>`).join('')}<button type="button" class="rsd-tape is-blank${S.tape.custom ? ' is-in' : ''}" data-tape="custom"><span class="rsd-tape-label">自訂<small>${S.fa('fa-pen')} 自己寫風格</small></span><span class="rsd-tape-reels"><i></i><i></i></span></button></div>
  <div class="rsd-desk-mid">  <div class="rsd-knobs"${S.tape.custom ? ' hidden' : ''}>${knob('sweet', '甜', '狠')}${knob('fast', '慢', '快')}</div>
<div class="rsd-lang" role="radiogroup" aria-label="歌詞語言">${Object.keys(LANGS).map(k => `<button type="button" class="rsd-lang-btn${S.lang === k ? ' is-on' : ''}" data-lang="${k}" role="radio" aria-checked="${S.lang === k}">${LANGS[k].t}</button>`).join('')}</div></div>
  <div class="rsd-wish-box"${S.tape.custom ? '' : ' hidden'}>
    <textarea class="rsd-wish" data-wish rows="3" maxlength="2000" spellcheck="false" placeholder="寫你要的歌：什麼曲風、什麼聲音、快還是慢、誰唱哪段、寫給誰……">${S.esc(S.wish || '')}</textarea>
    <button type="button" class="rsd-paper-link rsd-wish-raw" data-go="raw-go">${S.fa('fa-paper-plane')}不給 TRI 看，這張紙直接送去錄</button>
  </div>
  <div class="rsd-row"><button type="button" class="rsd-go is-ghost" data-go="auto">${S.fa('fa-wand-magic-sparkles')}全交給 TRI</button><button type="button" class="rsd-go" data-go="write">${S.fa('fa-pen-nib')}一起寫詞</button></div>
  ${engine().kind === 'suno' ? '<small class="rsd-credit" data-s="credit"></small>' : ''}
</div>`);
        paintKnobs();
        // 交給宿舍住戶用 Suno 錄：調音台底下一行剩幾點（問不到就不出字）
        if (engine().kind === 'suno') sunoCredits().then(v => { const el = $('credit'); if (el) el.textContent = creditText(v); });
    }
    function paintKnobs() {
        ['sweet', 'fast'].forEach(k => { const d = S.el.querySelector('[data-dial="' + k + '"]'); if (d) { d.style.setProperty('--a', (-120 + S[k] * 240) + 'deg'); d.setAttribute('aria-valuenow', String(Math.round(S[k] * 4))); } });
    }
    // ── 排位置（12-10）：多人唱的歌，進寫詞前先讓經紀人排每個人的位置（主唱／副唱／Rap 可複選、站中間一位）和比例；
    //   算法在 OS_RAW.castParts（比例照獨唱的 12 行分，拉到 0 才會沒段落）。排好的記在 demo.cast，下次進棚照上次的
    function castLoad() {
        const ids = S.crew.map(x => x.id), R = S.R;
        let c = null;
        try { c = JSON.parse(JSON.stringify(R.get().demo.cast || null)); } catch (e) {}
        const d = R.defaultCast(ids);
        if (!c || !c.who) return d;
        ids.forEach(id => { if (!c.who[id]) c.who[id] = d.who[id]; });
        Object.keys(c.who).forEach(id => { if (ids.indexOf(id) < 0) delete c.who[id]; });
        if (ids.indexOf(c.center) < 0) c.center = d.center;
        return c;
    }
    function castSave() { try { S.R.get().demo.cast = JSON.parse(JSON.stringify(S.cast)); if (S.R.save) S.R.save(); } catch (e) {} }
    function castHtml() {
        const c = S.cast, R = S.R, p = R.castParts(c, S.crew.map(x => x.id));
        const lines = (id) => R.partLines(p, id).lines;
        const row = (m) => {
            const w = c.who[m.id], n = lines(m.id);
            return `<div class="rsd-cast-row${(+w.pct || 0) > 0 ? '' : ' is-off'}" data-cast="${m.id}">
  <div class="rsd-cast-name"><b>${S.esc(m.name)}</b><small>${S.esc(m.role || '')}</small></div>
  <div class="rsd-cast-roles">${R.CAST_ROLES.map(r => `<button type="button" class="rsd-cast-chip${w.roles.indexOf(r.k) >= 0 ? ' is-on' : ''}" data-role="${m.id}:${r.k}" aria-pressed="${w.roles.indexOf(r.k) >= 0}">${r.t}</button>`).join('')}<button type="button" class="rsd-cast-chip is-star${c.center === m.id ? ' is-on' : ''}" data-center="${m.id}" aria-pressed="${c.center === m.id}">${S.fa('fa-star')}站中間</button></div>
  <div class="rsd-cast-pct"><input type="range" min="0" max="100" step="5" value="${+w.pct || 0}" data-pct="${m.id}" aria-label="${S.esc(m.name)}的比例"><span class="rsd-cast-n">${n ? n + ' 行' : '沒段落'}</span></div>
</div>`;
        };
        const sec = (k, t) => `<span><small>${t}</small>${S.esc(partName(p[k]))}</span>`;
        return `<div class="rsd-cast">
  <div class="rsd-cast-head">排位置<small>誰唱哪段照這份寫；比例是獨唱那 12 行怎麼分，副歌大家一起唱</small></div>
  ${S.crew.map(row).join('')}
  <div class="rsd-cast-foot"><div class="rsd-cast-plan">${sec('v1', '主歌一')}${sec('ch', '副歌')}${sec('v2', (p.rap || []).length && partWho2(p.v2).some(id => p.rap.indexOf(id) >= 0) ? '主歌二・Rap' : '主歌二')}${sec('br', '橋段')}</div>
  <div class="rsd-row"><button type="button" class="rsd-go is-ghost" data-go="cast-back">${S.fa('fa-arrow-left')}回調音台</button><button type="button" class="rsd-go is-ghost" data-go="cast-reset">${S.fa('fa-rotate-left')}照能力排</button><button type="button" class="rsd-go" data-go="cast-ok">${S.fa('fa-check')}好，交給${S.esc(S.producer ? S.producer.name : 'TRI')}</button></div></div>
</div>`;
    }
    function castBoard(mode) {
        S.castMode = mode;
        if (!S.cast) S.cast = castLoad();
        setAct(2);
        S.el.dataset.cast = '1';
        triSay('幾個人唱？誰主唱、誰 rap、誰站中間，你排。比例拉一拉，我照著分。');
        stage(castHtml());
    }
    function castLabels() {
        const box = S.el.querySelector('.rsd-cast'); if (!box) return;
        const R = S.R, p = R.castParts(S.cast, S.crew.map(x => x.id));
        box.querySelectorAll('[data-cast]').forEach(row => {
            const id = row.dataset.cast, n = R.partLines(p, id).lines;
            row.querySelector('.rsd-cast-n').textContent = n ? n + ' 行' : '沒段落';
            row.classList.toggle('is-off', !((+S.cast.who[id].pct || 0) > 0));
        });
        const spans = box.querySelectorAll('.rsd-cast-plan > span');   // 預覽那排在底下釘住的那塊裡
        ['v1', 'ch', 'v2', 'br'].forEach((k, i) => { const sp = spans[i]; if (sp) sp.lastChild.textContent = partName(p[k]); });
    }
    function castRepaint() {
        const box = S.el.querySelector('.rsd-cast');
        if (!box) return;
        const keep = box.scrollTop;
        box.outerHTML = castHtml();
        const nb = S.el.querySelector('.rsd-cast'); if (nb) nb.scrollTop = keep;
    }
    async function act3(mode) {
        mode = mode === 'auto' ? 'auto' : 'write';
        delete S.el.dataset.cast;
        if (S.cover && S.cover.url) URL.revokeObjectURL(S.cover.url);
        S.cover = null;
        setAct(3);
        stage('<div class="rsd-scribble"><span></span><span></span><span></span></div>');
        triSay('給我一點時間。', { think: true });
        const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
        let songs = [], brief = null;
        S.autoSong = null;
        S.castParts = many() && S.R.castParts ? S.R.castParts(S.cast || null, S.crew.map(x => x.id)) : null;
        try {
            const raw = await writeAsk(triAsk(mode), { task: 'raw_studio', preset: false, label: mode === 'auto' ? '錄音室全交給 TRI' : '錄音室一起寫詞' });
            if (mode === 'auto') brief = briefParse(raw); else songs = lyricParse(raw);
            const W = writerOf();
            if (W) songs.forEach(x => { x.lyricBy = W.name; });   // 住戶自己寫的詞：CD 盒寫作詞是他
        } catch (e) { console.warn('[RAW 錄音室] 寫詞沒成功', e); }
        if (!S || S.act !== 3) return;
        if (brief) {
            // 全交給 TRI：紙條亮一下副歌那句就直接進棚，不再多問一次
            S.autoSong = brief; S.songs = null;
            triSay(brief.tri || '副歌我定了，其他讓機器配。進去。');
            stage(`<div class="rsd-brief"><small>TRI 定了副歌，其他詞讓機器配著旋律寫</small><b>${S.esc(brief.hook || '')}</b>${brief.hookZh ? `<span>${S.esc(brief.hookZh)}</span>` : ''}</div>`);
            setTimeout(() => { if (S && S.act === 3 && S.autoSong === brief) sendSong(brief); }, 2200);
            return;
        }
        if (!songs.length) {
            triSay('……寫不出來。今天腦袋打結，等一下再試。');
            stage(`<div class="rsd-row"><button type="button" class="rsd-go" data-go="${mode}">${S.fa('fa-rotate-right')}再請她${mode === 'auto' ? '定一次' : '寫一次'}</button><button type="button" class="rsd-go is-ghost" data-go="own">${S.fa('fa-book-open')}用我自己的詞</button></div>`);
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
        const a = lineArr(s.lyrics), b = lineArr(s.zh), pop = S.pop, ctx = { verse: 0 };
        return a.map((l, i) => {
            if (isSec(l)) return secHtml(l, s, ctx);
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
    <button type="button" class="rsd-go${n ? ' is-ghost' : ''}" data-go="sing">${S.fa('fa-microphone')}送去錄這首</button>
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
  ${open === i ? `${partsHtml(s)}<div class="rsd-lyric">${zhLines(s)}</div>${paperFoot(s)}` : ''}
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
            const raw = await writeAsk(reviseAsk(s, marks), { task: 'raw_studio', preset: false, label: '錄音室改詞' });
            out = lyricParse(raw)[0] || null; rep = replyParse(raw);
        } catch (e) { console.warn('[RAW 錄音室] 改詞沒成功', e); }
        if (!S || S.act !== 3) return;
        S.revising = false;
        if (!out || S.songs[i] !== s) { if (!out) triSay('……改不動。紙先還你，記號都還在。'); if (S.songs) paintSongs(); return; }
        const oldK = lineArr(s.lyrics), newK = lineArr(out.lyrics), last = Math.max(0, newK.length - 1);
        const changed = newK.map((l, j) => l.trim() && !isSec(l) && l.trim() !== (oldK[j] || '').trim() ? j : -1).filter(j => j >= 0);
        const replies = {};
        marks.forEach((m, k) => { if (rep[k + 1]) replies[Math.min(m.ln, last)] = rep[k + 1]; });
        S.songs[i] = Object.assign(out, { lang: s.lang || out.lang, sound: s.sound || out.sound || '', cover: s.cover || out.cover || '', marks: [], memo: '', changed, replies, memoReply: s.memo ? rep[marks.length + 1] || '' : '', prev: { title: s.title, hook: s.hook, hookZh: s.hookZh, lyrics: s.lyrics, zh: s.zh, tri: s.tri, sound: s.sound, lang: s.lang, marks: s.marks, memo: s.memo } });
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
  <div class="rsd-row"><button type="button" class="rsd-go is-ghost" data-go="back-songs">${S.fa('fa-arrow-left')}還是看她寫的</button><button type="button" class="rsd-go" data-go="sing-own">${S.fa('fa-microphone')}送去錄這首</button></div>
  <p class="rsd-err" data-s="err" hidden></p>
</div>`);
    }

    // mini＝「進棚盯一下」（12-10）：歌已經在背景做、課表在錄，這裡只玩打拍子，MINI_ROUNDS 輪結束照準度加這首的品質（規則層 demoBonus），每首一次
    const MINI_ROUNDS = 6;
    async function act4(song, mini) {
        setAct(4);
        stopBooth();
        S.song = song;
        S.take = { round: 0, asks: 0, hits: 0, beatN: 0, beatHit: 0, idle: 0, done: false, blob: null, err: '', busy: true, paused: false, phase: '', notes: [], who: null, mini: !!mini };
        const m = S.member, many = S.crew.length > 1;
        triSay(mini ? (many ? '我來盯。燈亮到誰，誰就跟著拍子唱。' : m.name + '，我來盯。燈亮了就跟著拍子唱。') : many ? '全部進去。燈亮到誰，誰就跟著拍子唱。' : m.name + '，進去吧。燈亮了就跟著拍子唱。');
        stage('');
        await band(m);
        if (!S || S.act !== 4) return;
        S.el.classList.add('is-booth');
        const myRun = ++S.run;
        if (!mini && engine().kind !== 'suno') paintCover(song);   // Suno 錄的歌自己帶封面（CD 盒貼 Suno 那張），不另外叫生圖
        if (!mini) sing(singPrompt(song), () => S && S.run === myRun, song).then(o => { if (S && S.run === myRun) { S.take.blob = o.blob; S.take.audioUrl = o.url; S.take.suno = o.suno || ''; S.take.by = o.by || ''; S.take.byId = o.byId || ''; S.take.done = true; if (!S.take.busy) nextRound(); } })
            .catch(e => { if (S && S.run === myRun && e.message !== 'closed') { S.take.err = e.message; S.take.done = true; if (!S.take.busy) nextRound(); } });
        boothLoop();
        await sleep(1400);
        if (S && S.run === myRun && S.act === 4) { S.take.busy = false; nextRound(); }
    }
    // 玻璃後面：全團的衣櫥小人各站一支麥（輪到的那個拿麥克風唱）；拿不到衣櫥就照舊站主唱那張圖
    async function band(m) {
        const sg = $('singer');
        S.dolls = [];
        let cs = [];
        if (S.charOf) cs = await Promise.all(S.crew.map(x => Promise.resolve().then(() => S.charOf(x)).catch(() => null)));
        if (!S || S.act !== 4) return;
        if (cs.some(Boolean)) {
            sg.classList.add('is-band');
            sg.innerHTML = S.crew.map((x, i) => `<div class="rsd-doll" data-doll="${i}"><span class="rsd-doll-fb">${S.esc(x.name.slice(-1))}</span></div>`).join('');
            S.dolls = S.crew.map((x, i) => ({ m: x, c: cs[i], el: sg.children[i], expr: '', until: 0 }));
        } else {
            sg.classList.remove('is-band');
            const art = await singerArt(m);
            if (!S || S.act !== 4) return;
            sg.innerHTML = art ? `<img src="${S.esc(art)}" alt="" draggable="false">` : `<div class="rsd-ghost">${S.esc(m.name.slice(-1))}</div>`;
        }
        sg.hidden = false;
    }
    function drawDolls(now) {
        const t = S.take;
        S.dolls.forEach((d, i) => {
            if (!d.el.isConnected) return;
            const on = !!(t && t.who && t.who.id === d.m.id && (t.phase === 'beat' || t.phase === 'ask'));
            d.el.classList.toggle('is-on', on);
            if (!d.c) return;
            if (d.c.rt?.asleep) { (win.LobbyEmber || window.LobbyEmber).wakeForDraw(); return; }
            const singing = on && t.phase === 'beat';
            const expr = now < d.until ? d.expr : singing ? 'happy' : 'calm';
            let svg = '';
            try { svg = d.c.frame({ view: 'front', t: now + i * 0.37, motion: singing ? 'mic' : 'idle', expr }); } catch (e) { return; }
            const fb = d.el.querySelector('.rsd-doll-fb'); if (fb) fb.remove();
            const old = d.el.querySelector(':scope > svg');
            if (old) old.outerHTML = svg; else d.el.insertAdjacentHTML('afterbegin', svg);
        });
    }
    function react(id, expr, sec) {
        const d = (S.dolls || []).find(x => x.m.id === id);
        if (d) { d.expr = expr; d.until = performance.now() / 1000 + sec; }
    }
    // 只在第四幕跑：音符每格動、小人 0.1 秒換一格；停下來等人、離開第四幕就停
    function boothLoop() {
        if (S.loop) return;
        let lastDoll = 0;
        const step = () => {
            if (!S || S.act !== 4 || !S.take || S.take.paused) { if (S) S.loop = 0; return; }
            const now = performance.now() / 1000;
            if (S.take.phase === 'beat') beatStep(now);
            if (now - lastDoll > 0.1) { lastDoll = now; drawDolls(now); }
            S.loop = requestAnimationFrame(step);
        };
        S.loop = requestAnimationFrame(step);
    }
    function stopBooth() { if (S && S.loop) { cancelAnimationFrame(S.loop); S.loop = 0; } }
    function nextRound() {
        const t = S.take;
        if (S.act !== 4 || t.busy) return;
        if (t.mini && t.round >= MINI_ROUNDS) t.done = true;
        if (t.done) { finishTake(); return; }
        if (t.paused) return;
        t.round++;
        const pool = S.crew.length > 1 ? S.crew.filter(x => !t.who || x.id !== t.who.id) : [S.member];
        t.who = pick(pool, 1)[0];
        if (t.round % 3 === 0) askRound(); else beatRound();
    }
    function askRound() {
        const t = S.take;
        t.phase = 'ask';
        t.cue = pick(CUES, 1)[0];
        triSay((S.crew.length > 1 ? t.who.name + '，' : '') + t.cue.tri);
        stage(`${tracks(t.who)}<div class="rsd-dirs">${DIRS.map(d => `<button type="button" class="rsd-dir" data-dir="${d.k}">${S.fa(d.fa)}<b>${d.t}</b></button>`).join('')}</div>`);
    }
    function beatRound() {
        const t = S.take, spb = 60 / bpmOf(S.song), who = t.who;
        t.phase = 'beat'; t.busy = true; t.tapped = 0; t.rh = 0;
        triSay((S.crew.length > 1 ? who.name + '，' : '') + pick(BEAT_CUE, 1)[0]);
        const lanes = S.crew.length > 1 ? S.crew : [S.member];
        stage(`<div class="rsd-beat"><div class="rsd-lanes" data-lanes>${lanes.map(x => `<div class="rsd-lane${x.id === who.id ? ' is-on' : ''}" data-lane="${S.esc(x.id)}"><span class="rsd-lane-line"></span><b>${S.esc(x.name)}</b></div>`).join('')}</div><p class="rsd-beat-tip">音符碰到亮的那條線就按一下（空白鍵也行）</p></div>`);
        const lane = S.el.querySelector('.rsd-lane.is-on');
        const start = performance.now() / 1000 + BEAT.travel + BEAT.lead;
        t.hitY = Math.max(40, lane.clientHeight - 33.5);
        t.notes = pick(PATTERNS, 1)[0].map(b => {
            const el = document.createElement('i');
            el.className = 'rsd-note';
            el.dataset.at = String(start + b * spb);
            lane.appendChild(el);
            return { at: start + b * spb, el, done: false };
        });
        t.end = start + 8 * spb;
        metronome(start, spb);
        boothLoop();
    }
    function beatStep(now) {
        const t = S.take;
        t.notes.forEach(n => {
            if (n.done) return;
            if (now > n.at + BEAT.win) { n.done = true; n.el.classList.add('is-miss'); react(t.who.id, 'meh', 0.4); return; }
            n.el.style.setProperty('--y', ((1 - (n.at - now) / BEAT.travel) * t.hitY).toFixed(1) + 'px');
        });
        if (now > t.end + 0.3 && t.notes.every(n => n.done)) endBeat();
    }
    function judge(text, cls) {
        const lane = S.el.querySelector('.rsd-lane.is-on');
        if (!lane) return;
        const el = document.createElement('span');
        el.className = 'rsd-judge ' + cls;
        el.textContent = text;
        lane.appendChild(el);
        setTimeout(() => el.remove(), 550);
    }
    function tap() {
        const t = S && S.take;
        if (!t || S.act !== 4 || t.phase !== 'beat') return;
        const now = performance.now() / 1000;
        let best = null;
        t.notes.forEach(n => { if (!n.done && Math.abs(n.at - now) <= BEAT.win && (!best || Math.abs(n.at - now) < Math.abs(best.at - now))) best = n; });
        t.tapped++;
        if (!best) { t.rh = Math.max(0, t.rh - 0.3); judge('早了', 'is-off'); return; }   // 亂按扣一點，不然一直按就全中
        best.done = true;
        const good = Math.abs(best.at - now) <= BEAT.good;
        t.rh += good ? 1 : 0.6;
        best.el.classList.add('is-hit');
        judge(good ? '準' : '好', good ? 'is-good' : 'is-ok');
        react(t.who.id, 'beam', 0.45);
        blip(good);
    }
    function endBeat() {
        const t = S.take, n = t.notes.length || 1;
        t.notes.forEach(x => x.el.remove());
        t.notes = [];
        t.phase = '';
        const r = Math.max(0, Math.min(1, t.rh / n));
        if (!t.tapped) t.idle++;
        else { t.idle = 0; t.beatN += n; t.beatHit += r * n; }
        triSay(!t.tapped ? '……人呢？' : pick(r >= 0.85 ? BEAT_GOOD : r >= 0.5 ? BEAT_OK : BEAT_BAD, 1)[0]);
        if (t.tapped) react(t.who.id, r >= 0.85 ? 'beam' : r >= 0.5 ? 'calm' : 'meh', 1.2);
        setTimeout(() => {
            if (!S || S.act !== 4 || S.take !== t) return;
            t.busy = false;
            if (t.idle >= 2 && !t.done && t.mini) { miniEnd(); return; }   // 盯一下是可選的：人走開就照打到的算、回抽屜，不停在棚裡等
            if (t.idle >= 2 && !t.done) {
                t.paused = true;
                triSay('人不在？要錄就按一下，我等你。');
                stage(`<div class="rsd-row"><button type="button" class="rsd-go" data-go="beat-on">${S.fa('fa-play')}繼續錄</button></div>`);
                return;
            }
            nextRound();
        }, 1300);
    }
    // 節拍器：兩小節的每一拍響一聲（第一拍高一點），按準了另外一聲
    function audio() {
        if (S.ac) return S.ac;
        try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) S.ac = new AC(); } catch (e) { S.ac = null; }
        return S.ac;
    }
    function beep(at, freq, vol, len) {
        const ac = S.ac, o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(vol, at + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, at + len);
        o.connect(g); g.connect(ac.destination);
        o.start(at); o.stop(at + len + 0.02);
    }
    function metronome(start, spb) {
        const ac = audio();
        if (!ac) return;
        try {
            if (ac.state === 'suspended') ac.resume();
            const base = ac.currentTime - performance.now() / 1000;
            for (let i = 0; i < 8; i++) beep(base + start + i * spb, i % 4 ? 880 : 1320, 0.05, 0.05);
        } catch (e) {}
    }
    function blip(good) { const ac = audio(); if (!ac) return; try { beep(ac.currentTime, good ? 1760 : 1320, 0.04, 0.08); } catch (e) {} }
    // 控音台上一人一軌（問指示那輪用）：只有一個人時不畫
    function tracks(on) {
        if (S.crew.length < 2) return '';
        return `<div class="rsd-tracks">${S.crew.map(x => `<span class="rsd-track${on && on.id === x.id ? ' is-on' : ''}"><i></i><b>${S.esc(x.name)}</b><small>${S.esc(x.role || '')}</small></span>`).join('')}</div>`;
    }
    function answer(k) {
        const t = S.take;
        if (!t.cue || t.busy) return;
        const ok = k === t.cue.right;
        t.asks++;
        if (ok) t.hits++;
        t.busy = true;
        S.el.classList.toggle('is-hit', ok);
        react(t.who.id, ok ? 'beam' : 'meh', 1.4);
        triSay(ok ? HIT[k] : pick(MISS, 1)[0]);
        stage(tracks(t.who));
        setTimeout(() => { if (!S || S.take !== t) return; S.el.classList.remove('is-hit'); t.busy = false; t.cue = null; t.phase = ''; nextRound(); }, 1700);
    }
    // 封面：進棚時背景畫，畫好收進錄音室的資料庫（cover_<這次錄音的 id>），CD 盒換上
    async function paintCover(song) {
        const IM = win.OS_IMAGE_MANAGER || window.OS_IMAGE_MANAGER;
        let prompt = String((song && song.cover) || '').trim();
        const T = win.OS_RAW_TEAM || window.OS_RAW_TEAM, tc = T && T.color();
        if (prompt && tc) prompt += ', ' + tc.en + ' accent color';   // 選過代表色：封面帶一點
        if (!prompt || !IM || !IM.generate || !coverSvc()) return;
        if (S.cover && S.cover.p === prompt) return;   // 同一首重錄不再畫
        if (S.cover && S.cover.url) URL.revokeObjectURL(S.cover.url);
        const mine = S.cover = { p: prompt, blob: null, url: '' };
        let url = '';
        try { url = (await IM.generate(prompt, 'scene', { width: 1024, height: 1024, use: COVER_USE })) || ''; } catch (e) { console.warn('[RAW 錄音室] 封面沒畫出來', e); }
        if (!url || !S || S.cover !== mine) return;
        try { const b = await (await fetch(url)).blob(); if (b && b.size) { mine.blob = b; mine.url = URL.createObjectURL(b); } } catch (e) { console.warn('[RAW 錄音室] 封面抓不下來', e); }
        if (!mine.url || !S || S.cover !== mine) return;
        if (S.result && !S.result.cover && S.act === 5) await saveCover();
        coverShow();
    }
    async function saveCover() {
        if (!S || !S.cover || !S.cover.blob || !S.result) return;
        const k = 'cover_' + S.result.id;
        try { await songPut(k, S.cover.blob); S.result.cover = k; if (S.pend && S.result === S.pend) S.R.save(); } catch (e) { console.warn('[RAW 錄音室] 封面沒存進資料庫', e); }
    }
    function coverShow() {
        const c = S && S.el.querySelector('.rsd-cd-case');
        if (!c || !S.cover || !S.cover.url || c.querySelector('.rsd-cd-art')) return;
        c.insertAdjacentHTML('afterbegin', `<img class="rsd-cd-art" src="${S.esc(S.cover.url)}" alt="" draggable="false">`);
        c.classList.add('has-art');
    }
    function gradeOf() {
        const st = S.R.get(), t = S.take, c = S.crew.length ? S.crew : [S.member];
        const avg = (k, d) => c.reduce((a, x) => a + (x[k] == null ? d : x[k]), 0) / c.length;
        const base = (st.demo.quality || 50) * 0.5 + avg('vocal', 30) * 0.25 + (avg('mood', 60) + avg('sta', 60)) * 0.08;
        const acc = t.beatN ? t.beatHit / t.beatN : 0.6;   // 一輪都沒打＝當中間，不扣也不加
        const score = Math.round(Math.max(0, Math.min(100, base + (acc - 0.6) * 45 + t.hits * 6 - (t.asks - t.hits) * 2)));
        return { score, grade: score >= 85 ? 'S' : score >= 68 ? 'A' : 'B' };
    }
    async function finishTake() {
        const t = S.take;
        if (t.mini) { miniEnd(); return; }
        if (t.err) {
            setAct(5);
            S.el.classList.remove('is-booth'); $('singer').hidden = true;
            if (t.err === 'nokey') triSay('機器還沒插電。去設置的「AI 模型 → 音樂生成」那格，把鑰匙接上再來。');
            else triSay(t.err + '今天先這樣，詞我幫你收著。');
            stage(`<div class="rsd-row"><button type="button" class="rsd-go" data-go="resing">${S.fa('fa-rotate-right')}再進棚一次</button><button type="button" class="rsd-go is-ghost" data-go="close">${S.fa('fa-door-open')}先回去</button></div>`);
            return;
        }
        const g = gradeOf();
        S.result = Object.assign({ id: S.R.assetId('raw_'), at: Date.now(), audioUrl: t.audioUrl || '', suno: t.suno || '', by: t.by || '', byId: t.byId || '' }, g);
        if (S.song) delete S.song.heard;   // 重錄＝新的一條，聽過的字不算數
        if (t.blob) try { await songPut(S.result.id, t.blob); } catch (e) { console.warn('[RAW 錄音室] 歌沒存進資料庫', e); }
        if (S.cover && S.cover.blob) await saveCover();
        act5(t.blob);
    }
    // ── 送去錄（12-10）：寫好詞、排好位置按「送去錄」＝排進課表等錄（規則層 demoAdd），歌同時在背景生，不用在棚裡等。
    //   課表「錄 Demo」錄滿那首、歌也生好了，抽屜上面「等錄的歌」點開才聽得到（CD 盒照舊：聲音不對、重錄、收進抽屜）；
    //   歌沒生成給「重做這首歌」；進棚打拍子改成可選的「進棚盯一下」。生歌那通開始前就把唱歌描述組好，之後關掉錄音室照樣生完
    const GEN = new Set();   // 這次網頁開著時正在背景生的歌；重開網頁後還寫著 run 的＝那次沒生完
    const queue = () => (S && S.R.demoQueue ? S.R.demoQueue() : []);
    function sendSong(song) {
        if (!S.R.demoAdd) { act4(song); return; }   // 規則層太舊：照舊進棚
        partsOf(song);
        const meta = { tape: S.tape.k, styleNote: S.tape.custom ? S.tape.note : '', spark: S.spark.k, sparkText: S.spark.t, sparkWho: S.spark.who || '', sweet: S.sweet, fast: S.fast, singer: S.member.id, singers: S.crew.map(x => x.id), lang: song.lang || S.lang };
        if (S.spark.life && S.R.useSpark) S.R.useSpark(S.spark.k);   // 寫成歌的碎片收起來，下次不再抽到
        const p = S.R.demoAdd({ id: S.R.assetId('raw_'), title: song.title || '首張 Demo', song: JSON.parse(JSON.stringify(song)), meta, gen: 'run', err: '' });
        S.songs = null;
        genStart(p);
        drawer(`送進去了。課表排「錄 Demo」，錄 ${p.needDays} 天就好。歌我先在這邊做著。`);
    }
    function genStart(p) {
        if (GEN.has(p.id)) return;
        const R = S.R, song = p.song;
        let prompt = '';
        try { prompt = singPrompt(song); } catch (e) { p.gen = 'err'; p.err = '唱歌描述組不起來'; R.save(); return; }
        if (!song.raw) song.raw = '';
        GEN.add(p.id);
        p.gen = 'run'; p.err = ''; R.save();
        sing(prompt, () => true, song).then(async (o) => {
            if (o.blob) { try { await songPut(p.id, o.blob); } catch (e) { console.warn('[RAW 錄音室] 歌沒存進資料庫', e); } }
            Object.assign(p, { gen: 'ok', err: '', audioUrl: o.url || '', suno: o.suno || '', by: o.by || '', byId: o.byId || '' });
        }).catch((e) => {
            p.gen = 'err';
            p.err = e && e.message === 'nokey' ? '機器還沒插電（設置 → AI 模型 → 音樂生成接上鑰匙）' : String((e && e.message) || '機器卡住了').replace(/[。.]$/, '');
        }).finally(() => {
            GEN.delete(p.id);
            try { R.save(); } catch (x) {}
            if (S && S.act === 6) paintPend();
        });
    }
    function pendBtns(p) {
        const done = p.state === 'done', id = S.esc(p.id);
        return (done && p.gen === 'ok' ? `<button type="button" class="rsd-go" data-pend-open="${id}">${S.fa('fa-headphones')}聽</button>` : '')
            + (!done && !p.mini ? `<button type="button" class="rsd-go is-ghost" data-pend-mini="${id}">${S.fa('fa-microphone')}進棚盯一下</button>` : '')
            + (p.gen === 'err' ? `<button type="button" class="rsd-go is-ghost" data-pend-gen="${id}">${S.fa('fa-rotate-right')}重做這首歌</button>` : '')
            + `<button type="button" class="rsd-go is-ghost" data-pend-drop="${id}">${S.fa('fa-trash-can')}不錄了</button>`;
    }
    function pendHtml() {
        const q = queue();
        if (!q.length) return '';
        const card = (p) => {
            const done = p.state === 'done', id = S.esc(p.id);
            const state = done ? `錄好了・${S.esc(p.grade || '')}` : `錄製中 ${p.doneDays}/${p.needDays} 天`;
            const gen = p.gen === 'run' ? '歌還在做' : p.gen === 'err' ? '歌沒做成：' + S.esc(p.err || '') : done ? '可以聽了' : '歌做好了，錄完就能聽';
            const btns = pendBtns(p);
            return `<div class="rsd-pend-card${done ? ' is-done' : ''}" data-pend="${id}"><div class="rsd-pend-info"><b>${S.esc(p.title || '首張 Demo')}</b><small>${state}${!done && p.mini ? '・盯過了' : ''}</small><small class="rsd-pend-gen is-${S.esc(p.gen || '')}">${gen}</small></div><div class="rsd-pend-btns">${btns}</div></div>`;
        };
        const recording = q.some(p => p.state !== 'done');
        return `<section class="rsd-pend"><h3 class="rsd-pend-t">等錄的歌</h3>${recording ? '<p class="rsd-pend-tip">在課表排「錄 Demo」，排最前面那首先錄。</p>' : ''}${q.map(card).join('')}</section>`;
    }
    function paintPend() {
        if (S && S.act === 6 && S.el.querySelector('.rsd-dw')) { dwRedraw(); return; }   // 抽屜：歌做好了換便條，整個抽屜重畫（便宜，沒在播東西）
        const box = S && S.el.querySelector('.rsd-pend');
        if (box) box.outerHTML = pendHtml();
    }
    // 打開一首錄好的：照抽屜打開舊歌那樣把當時的卡帶、碎片、旋鈕接回來，CD 盒照新錄的那樣（聲音不對、重錄、收進抽屜）
    function restoreMeta(p) {
        const st = S.R.get(), m = p.meta || {};
        S.pend = p;
        S.song = p.song;
        S.lang = m.lang || 'ko';
        S.sweet = m.sweet == null ? 0.5 : m.sweet; S.fast = m.fast == null ? 0.5 : m.fast;
        S.tape = m.tape === 'custom' ? customTape(m.styleNote || '') : (TAPES.find(x => x.k === m.tape) || TAPES[0]);
        S.spark = Object.assign({}, SPARKS.concat(CONCEPTS).find(x => x.k === m.spark) || { k: m.spark, t: m.sparkText || '', who: m.sparkWho || '' }, { life: false });   // 送去錄時已經收起來了
        S.member = st.members.find(x => x.id === m.singer) || S.member;
    }
    function openPend(id) {
        const p = queue().find(x => x.id === id);
        if (!p || p.state !== 'done' || p.gen !== 'ok') return;
        restoreMeta(p);
        p.score = p.q;
        S.result = p;   // CD 盒讀 grade／suno／by／cover；收進抽屜讀 id／at／grade／score
        S.finalized = false;
        if (S.cover && S.cover.url) URL.revokeObjectURL(S.cover.url);
        S.cover = null;
        songGet(p.id).then(b => {
            if (!S || S.pend !== p) return;
            act5(b);
            if (p.suno) return;
            if (p.cover) songGet(p.cover).then(cb => { if (!cb || !S || S.pend !== p) return; S.cover = { p: (p.song && p.song.cover) || '', blob: cb, url: URL.createObjectURL(cb) }; coverShow(); });
            else paintCover(S.song);
        });
    }
    function miniStart(id) {
        const p = queue().find(x => x.id === id);
        if (!p || p.state === 'done' || p.mini) return;
        restoreMeta(p);
        act4(p.song, true);
    }
    function miniEnd() {
        const t = S.take, p = S.pend;
        stopBooth();
        S.el.classList.remove('is-booth');
        const sg = $('singer'); if (sg) sg.hidden = true;
        const acc = t.beatN ? t.beatHit / t.beatN : 0.5;
        const bonus = Math.max(0, Math.min(10, Math.round((acc - 0.4) * 14 + t.hits * 2 - (t.asks - t.hits))));
        if (p && S.R.demoBonus) S.R.demoBonus(p.id, bonus);
        S.pend = null;
        drawer(bonus >= 7 ? `……行。這首品質 +${bonus}。` : bonus > 0 ? `還可以。這首品質 +${bonus}。` : '今天狀態不好，這首沒有加分。');
    }
    async function pendDrop(id) {
        const p = queue().find(x => x.id === id), A = win.AUI || window.AUI;
        if (!p) return;
        const yes = A && A.confirm ? await A.confirm(`「${p.title || '首張 Demo'}」不錄了？錄過的天數、做好的歌都會丟掉。`, { title: '不錄這首？', okText: '不錄了', cancelText: '留著', danger: true }) : false;
        if (!yes || !S) return;
        S.R.demoDrop(id);
        songDel([p.id, p.cover]).catch(() => {});
        drawer('那就不錄。');
    }
    // CD 盒的播放列（12-11）：跟 Suno 那條長一樣（圓的播放鈕、時間、拉條），錄音室自己的音檔用這條；Suno 的歌照舊用它的嵌入播放器
    const mmss = (t) => { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
    function playerHtml() {
        return `<div class="rsd-player"><button type="button" class="rsd-pl-btn" data-go="play" aria-label="播放">${S.fa('fa-play')}</button><span class="rsd-pl-t" data-pl="cur">0:00</span><input type="range" class="rsd-pl-bar" data-pl="bar" min="0" max="1000" value="0" aria-label="播放位置"><span class="rsd-pl-t" data-pl="dur">0:00</span></div>`;
    }
    function bindPlayer() {
        const a = $('audio'), box = S.el.querySelector('.rsd-player');
        if (!a || !box) return;
        const cur = box.querySelector('[data-pl="cur"]'), dur = box.querySelector('[data-pl="dur"]'), bar = box.querySelector('[data-pl="bar"]');
        let drag = false;
        const paint = () => { cur.textContent = mmss(a.currentTime); if (isFinite(a.duration)) { dur.textContent = mmss(a.duration); if (!drag) bar.value = String(Math.round(a.currentTime / a.duration * 1000)); } bar.style.setProperty('--p', (bar.value / 10) + '%'); };
        a.addEventListener('timeupdate', paint); a.addEventListener('loadedmetadata', paint); a.addEventListener('durationchange', paint);
        bar.addEventListener('input', () => { drag = true; bar.style.setProperty('--p', (bar.value / 10) + '%'); if (isFinite(a.duration)) cur.textContent = mmss(bar.value / 1000 * a.duration); });
        bar.addEventListener('change', () => { drag = false; if (isFinite(a.duration)) a.currentTime = bar.value / 1000 * a.duration; });
    }
    // 播放鈕：播放列裡的那顆只換圖示；其他（舊版的字鈕）照舊寫「播放／暫停」
    function playIcon(btn, on) {
        if (!btn) return;
        if (btn.classList.contains('rsd-pl-btn')) { btn.innerHTML = S.fa(on ? 'fa-pause' : 'fa-play'); btn.setAttribute('aria-label', on ? '暫停' : '播放'); }
        else btn.innerHTML = S.fa(on ? 'fa-pause' : 'fa-play') + (on ? '暫停' : '播放');
    }
    // CD 盒右下那塊控制板（12-11）：一格一顆鈕、亮的那顆（不是 is-ghost）佔兩格；剩下的格子補暗掉的空鍵，排滿三欄、至少兩排，看起來才像一整塊打擊墊
    function padFill(html) {
        let n = 0;
        String(html).replace(/class="rsd-go([^"]*)"/g, (m, c) => { n += /is-ghost/.test(c) ? 1 : 2; return m; });
        const want = Math.max(6, Math.ceil(n / 3) * 3);
        return '<i class="rsd-pad-off" aria-hidden="true"></i>'.repeat(Math.max(0, want - n));
    }
    function act5(blob, saved, back) {
        setAct(5);
        S.five = { blob, saved };
        S.hearing = null;
        S.el.classList.remove('is-booth', 'is-playing');   // 從歌詞紙回來：那邊的播放器已經拆掉、歌停了
        const sg = $('singer'); if (sg) sg.hidden = true;
        if (S.url) URL.revokeObjectURL(S.url);
        S.url = blob ? URL.createObjectURL(blob) : '';
        const r = saved || S.result, song = saved || S.song;
        const say = saved ? '這首。要再聽一次？' : r.grade === 'S' ? '……好。這首我會拿去給前輩們聽。' : r.grade === 'A' ? '能用。有兩個地方我還是不爽，但能用。' : '粗。但粗得還算誠實。';
        if (!back) triSay(say);
        const ly = lyricsOf(song), needHear = !r.suno && (!ly || (!ly.own && !ly.times && blob));   // 沒詞、或聽過但沒記時間（重聽一次補）；Suno 的歌在人家那邊、聽寫不到
        const hearBtn = needHear ? `<button type="button" class="rsd-go is-ghost" data-go="hear">${S.fa('fa-align-left')}${ly ? '讓歌詞跟著歌' : '看歌詞'}</button>`
            : ly && ly.own && (song.lang || S.lang) !== 'zh' && !String(song.zh || '').trim() ? `<button type="button" class="rsd-go is-ghost" data-go="zh">${S.fa('fa-language')}中文意思</button>` : '';
        const shelfN = shelf().length, main = S.R.get().demo.song, isMain = !!(saved && main && main.id === saved.id);
        const pastW = saved && S.R.workOfSong ? S.R.workOfSong(saved.id) : null;   // 發過的那幾張裡的歌：只能聽、看 MV、丟掉，不再當主打或 B 面
        const pastBtns = pastW ? `<span class="rsd-go is-ghost is-done">${S.fa('fa-compact-disc')}第 ${pastW.no} 張的${pastW.song && pastW.song.id === saved.id ? '主打' : ' B 面'}</span>${S.R.mvOf && S.R.mvOf(saved.id) ? mvBtn(saved) : ''}<button type="button" class="rsd-go is-ghost" data-go="toss">${S.fa('fa-trash-can')}丟掉</button>` : '';
        const btns = saved
            ? `${saved.suno && saved.by && dormBase() ? (saved.boardPost ? `<span class="rsd-go is-ghost is-done">${S.fa('fa-check')}貼過留言板</span>` : `<button type="button" class="rsd-go is-ghost" data-go="board">${S.fa('fa-thumbtack')}貼到留言板</button>`) : ''}${pastW ? pastBtns : isMain ? mvBtn(saved) : `<button type="button" class="rsd-go is-ghost" data-go="main">${S.fa('fa-star')}當主打</button>${bsideBtn(saved)}<button type="button" class="rsd-go is-ghost" data-go="toss">${S.fa('fa-trash-can')}丟掉</button>`}`
            : S.finalized ? `<button type="button" class="rsd-go" data-go="drawer">${S.fa('fa-box-archive')}看抽屜</button>`
            : `<button type="button" class="rsd-go is-ghost" data-go="fix">${S.fa('fa-sliders')}聲音不對</button><button type="button" class="rsd-go is-ghost" data-go="resing">${S.fa('fa-rotate-right')}重錄</button><button type="button" class="rsd-go" data-go="final">${S.fa('fa-compact-disc')}${main ? '收進抽屜' : '定稿'}</button>`;
        const pols = polsHtml(song); S.polSong = song;
        stage(`<div class="rsd-out${ly ? ' has-lyr' : ''}${pols[0] ? ' has-pols' : ''}">
  <div class="rsd-top">${pols[0]}<div class="rsd-mid"><div class="rsd-cd${S.url ? '' : ' is-empty'}"><div class="rsd-cd-disc"></div><div class="rsd-cd-case"><b>${S.esc(song.title || '首張 Demo')}</b><span>${S.esc(singersOf(song))}</span>${creditOf(r, song)}<em>${S.esc(r.grade || '')}</em>${isMain ? '<i class="rsd-cd-main">主打</i>' : ''}</div></div>
  ${S.url ? `<audio data-s="audio" src="${S.url}" preload="auto"></audio>${playerHtml()}` : r.suno ? sunoFrame(r.suno) : '<p class="rsd-nofile">這首的錄音檔不在這台裝置上。</p>'}</div>${pols[1]}</div>
  ${ly ? lyricsBox(ly, song) : ''}
  ${saved ? '' : `<div class="rsd-row">${hearBtn}${btns}</div>`}
</div>${saved ? `<button type="button" class="rsd-backbtn" data-go="drawer">${S.fa('fa-arrow-left')}回抽屜</button><nav class="rsd-rail" aria-label="這張唱片">${hearBtn}${btns}${padFill(hearBtn + btns)}</nav>` : ''}`);
        bindPlayer();
        if (ly) { followLyrics(); bindLyrStep(); }
        paintPols();
        sunoTimes(song, r);
        if (!saved && !S.finalized && shelfN >= SHELF_MAX) triSay(`抽屜滿了（${SHELF_MAX} 張），這首要收進去得先丟一張。`);
        if (S.finalized && !saved) { const cd = S.el.querySelector('.rsd-cd'); if (cd) cd.classList.add('is-open'); }
        if (r.suno) sunoCover(r.suno);
        else if (!saved) coverShow();
        else if (saved.cover) songGet(saved.cover).then(b => { if (!b || !S || S.result !== saved) return; S.cover = { p: '', blob: b, url: URL.createObjectURL(b) }; coverShow(); });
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
            S.spark && S.spark.t ? (S.spark.concept ? '這首的概念詞：' : '這首的情緒：') + S.spark.t : '',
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
            raw = await writeAsk(soundAsk(S.song, said), { task: 'raw_studio', preset: false, label: '錄音室改聲音' });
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
    // ── 抽屜：存好幾張 Demo。第一張收進來的自動當主打（遊戲裡的定稿看主打那張），之後可以換主打、丟掉別張
    const SHELF_MAX = 12;
    function shelf() {
        const d = S.R.get().demo;
        if (!Array.isArray(d.songs)) d.songs = d.song && d.song.id ? [d.song] : [];
        if (d.song && d.song.id) { const m = d.songs.find(x => x.id === d.song.id); if (m) d.song = m; }   // 讀檔後兩份是不同物件：接回同一份，聽寫的字才不會只記到一邊
        return d.songs;
    }
    const singersOf = (sv) => { const st = S.R.get(), ids = sv && sv.singers && sv.singers.length ? sv.singers : null; const ns = ids ? ids.map(id => (st.members.find(m => m.id === id) || {}).name).filter(Boolean) : []; return ns.length ? ns.join('、') : S.crew.length > 1 ? S.crew.map(x => x.name).join('、') : S.member.name; };
    const mainVer = (sv) => sv.sweet <= 0.5 && sv.fast <= 0.5 ? 'clean' : 'stage';   // 慢又甜＝清唱版（唱的選項穩）；其他＝舞台版（跳的選項穩）
    function finalize() {
        const R = S.R, st = R.get(), r = S.result, song = S.song, list = shelf();
        if (list.length >= SHELF_MAX) { triSay(`抽屜滿了（${SHELF_MAX} 張）。回抽屜丟一張再收。`); return; }
        const pp = partsOf(song);
        const rec = { parts: pp ? Object.assign({}, pp) : null, id: r.id, at: r.at, title: song.title, hook: song.hook || '', lyrics: song.lyrics || '', zh: song.zh || '', tape: S.tape.k, styleNote: S.tape.custom ? S.tape.note : '', lang: song.lang || S.lang, sound: song.sound || '', spark: S.spark.k, sweet: S.sweet, fast: S.fast, singer: S.member.id, singers: S.crew.map(x => x.id), grade: r.grade, score: r.score, cover: r.cover || '', audioUrl: r.audioUrl || '', suno: r.suno || '', by: r.by || '', byId: r.byId || '', lyricBy: song.lyricBy || '', heard: song.heard || null, sparkText: S.spark.t, sparkWho: S.spark.who || '' };
        const first = !st.demo.song;
        list.unshift(rec);
        st.demo.quality = Math.max(st.demo.quality || 0, r.score);
        if (S.spark.life && R.useSpark) R.useSpark(S.spark.k);   // 寫成歌的碎片收起來，下次不再抽到
        if (first) { st.demo.song = rec; st.demo.grade = r.grade; R.finalizeDemo(mainVer(rec)); }
        else R.save();
        S.result = rec; S.song = rec;
        if (S.pend) { if (S.R.demoDrop) S.R.demoDrop(S.pend.id); S.pend = null; }
        dormSong('add', rec);
        S.el.classList.add('is-final');
        const cr = R.creditSong ? R.creditSong(rec) : null;
        const nth = R.workNo ? R.workNo() : 1;   // 發過幾張（st.works）：第二張以後收第一首不再說「第一張」
        triSay((first ? (nth > 1 ? `收好。這首先當${R.workName()}的主打。` : '收好。這是你們的第一張。') : `收進抽屜了。現在 ${list.length} 張，主打還是「${st.demo.song.title || '首張 Demo'}」。`)
            + (cr && cr.snub.length ? `${cr.snub.join('、')}這首沒有自己的段落。粉絲會數的。` : ''));
        S.finalized = true;
        act5(S.five && S.five.blob, null, true);
        const cd = S.el.querySelector('.rsd-cd'); if (cd) cd.classList.add('is-open');
        if (S.toast) S.toast((first ? 'Demo 定稿：' : '收進抽屜：') + (song.title || '首張 Demo'), 'good');
    }
    function drawer(say) {
        setAct(6);
        S.five = null; S.finalized = false; S.hearing = null;
        S.el.classList.remove('is-playing', 'is-final');
        const list = shelf(), main = S.R.get().demo.song, q = queue(), bs = S.R.single ? (S.R.single(), S.R.bsides()) : [];
        S.pend = null;
        if (!list.length && !q.length) { act1(); return; }
        (S.thumbs || []).forEach(u => URL.revokeObjectURL(u)); S.thumbs = [];
        const ready = q.filter(p => p.state === 'done' && p.gen === 'ok').length;
        triSay(say || (ready ? `有 ${ready} 首錄好了。去聽。` : q.length && !list.length ? '還在錄。排課表，錄完再來。' : list.length > 1 ? `抽屜裡 ${list.length} 張。要聽哪張？` : '抽屜裡這張。要聽，還是再做一首？'));
        S.dwPage = S.dwPage || 0;
        dwRedraw();
    }
    function dwRedraw() {
        const main = S.R.get().demo.song, bs = S.R.single ? (S.R.single(), S.R.bsides()) : [];
        stage(dwHtml(shelf(), queue(), main, bs));
        dwPaint();
    }
    // ── 抽屜（12-11 改成真的抽屜）：底圖是空抽屜（六格），歌一首一個 CD 透明盒插進格子；等錄的歌也插在裡面（貼一張便條寫錄到第幾天），
    //   最後一格是空白盒「錄新 Demo」。超過六個左右翻頁（抽屜外面兩顆箭頭）。首張單曲那行收進右下的「發行資料」夾子，點了攤開。
    //   格子位置照底圖量（drawer_plate：1470×1070），整張照圖的比例蓋滿窗（cover），所以格子跟著圖走；手機直的放大、左右滑
    const DW_X = [22.1, 34.0, 45.6, 57.3, 69.2, 81.3];
    function dwItems(list, q) { return q.map(p => ({ pend: p })).concat(list.map(sv => ({ sv })), [{ add: true }]); }
    function dwHtml(list, q, main, bs) {
        const items = dwItems(list, q), pages = Math.ceil(items.length / 6);
        S.dwPage = Math.min(S.dwPage, pages - 1);
        const pg = items.slice(S.dwPage * 6, S.dwPage * 6 + 6);
        const tag = (sv) => main && main.id === sv.id ? '<i>主打</i>' : bs.includes(sv.id) ? '<i class="is-b">B 面</i>' : '';
        const one = (it, k) => {
            const pos = ` style="--x:${DW_X[k]}%"`;
            if (it.add) return `<button type="button" class="rsd-dw-case is-add" data-go="new"${pos}><span class="rsd-dw-add">${S.fa('fa-plus')}錄新 Demo</span></button>`;
            if (it.sv) {
                const sv = it.sv;
                return `<button type="button" class="rsd-dw-case rsd-disc${main && main.id === sv.id ? ' is-main' : ''}" data-disc="${S.esc(sv.id)}"${pos}><span class="rsd-disc-art"${sv.cover ? ` data-cover="${S.esc(sv.cover)}"` : ''}>${!sv.cover && sv.suno ? `<img src="https://cdn2.suno.ai/image_large_${encodeURIComponent(sv.suno)}.jpeg" alt="" draggable="false" loading="lazy">` : ''}</span><b>${S.esc(sv.title || '首張 Demo')}</b><em>${S.esc(sv.grade || '')}</em>${tag(sv)}</button>`;
            }
            const p = it.pend, done = p.state === 'done', id = S.esc(p.id), ready = done && p.gen === 'ok';
            const note = ready ? '錄好了' : done ? (p.gen === 'err' ? '歌沒做成' : '歌還在做') : `錄製中 ${p.doneDays}/${p.needDays} 天`;
            return `<div class="rsd-dw-case rsd-pend-card is-pend${ready ? ' is-done' : ''}" data-pend="${id}"${pos}><button type="button" class="rsd-dw-hit"${ready ? ` data-pend-open="${id}"` : ` data-dw-pop="${id}"`} aria-label="${S.esc(p.title || '首張 Demo')}"></button><span class="rsd-disc-art is-blank"></span><b>${S.esc(p.title || '首張 Demo')}</b><span class="rsd-dw-note${p.gen === 'err' ? ' is-err' : ''}">${note}${!done && p.mini ? '・盯過了' : ''}</span>${ready ? '' : `<div class="rsd-dw-pop">${pendBtns(p)}</div>`}</div>`;
        };
        const sg = S.R.single ? S.R.single() : null;
        return `<div class="rsd-dw"><div class="rsd-dw-scene">
  <img class="rsd-dw-bg" src="${SF}studio_v1/drawer_plate.webp?v=2" alt="" draggable="false">
  ${pg.map(one).join('')}
  <img class="rsd-dw-lip" src="${SF}studio_v1/drawer_plate.webp?v=2" alt="" draggable="false">
  <span class="rsd-dw-name">Demo 抽屜</span>
  ${pages > 1 ? `<button type="button" class="rsd-dw-pg is-prev" data-dw-pg="-1"${S.dwPage ? '' : ' disabled'} aria-label="上一格">${S.fa('fa-chevron-left')}</button><button type="button" class="rsd-dw-pg is-next" data-dw-pg="1"${S.dwPage < pages - 1 ? '' : ' disabled'} aria-label="下一格">${S.fa('fa-chevron-right')}</button><span class="rsd-dw-pgn">${S.dwPage + 1} / ${pages}</span>` : ''}
  ${(sg && sg.main) || (S.R.get().works || []).length ? `<button type="button" class="rsd-dw-folder" data-go="folder" aria-label="發行資料"><img src="${SF}studio_v1/drawer_folder.webp" alt="" draggable="false"><span>發行資料</span></button>` : ''}
</div></div>
<div class="rsd-dw-file" hidden><div class="rsd-dw-paper"><button type="button" class="rsd-dw-x" data-go="folder-x" aria-label="關閉">${S.fa('fa-xmark')}</button><h3>發行資料</h3>${singleHtml()}</div></div>`;
    }
    function dwPaint() {
        S.el.querySelectorAll('.rsd-dw [data-cover]').forEach(el => songGet(el.dataset.cover).then(b => {
            if (!b || !S || !el.isConnected) return;
            const u = URL.createObjectURL(b); S.thumbs.push(u);
            el.innerHTML = `<img src="${u}" alt="" draggable="false">`;
        }));
        S.el.querySelectorAll('.rsd-dw [data-pend]').forEach(el => {   // 等錄的歌有封面就貼上去（還沒做好的留白紙）
            const p = queue().find(x => x.id === el.dataset.pend), art = el.querySelector('.rsd-disc-art');
            if (p && p.cover && art) songGet(p.cover).then(b => { if (!b || !S || !art.isConnected) return; const u = URL.createObjectURL(b); S.thumbs.push(u); art.classList.remove('is-blank'); art.innerHTML = `<img src="${u}" alt="" draggable="false">`; });
        });
        sceneScroll('.rsd-dw', 0.16);
    }
    // 手機直的：場景比窗寬、左右滑；一開始把 at（場景寬的幾成）放在畫面左邊附近（抽屜＝第一格；mid＝放畫面正中間，小卡桌對著那堆小卡）
    function sceneScroll(sel, at, mid) {
        requestAnimationFrame(() => {   // 剛換掉內容的那一刻量不到寬（還沒排版），等下一格
            const w = S && S.el.querySelector(sel); if (!w || w.scrollWidth <= w.clientWidth) return;
            w.scrollLeft = Math.max(0, w.scrollWidth * at - (mid ? w.clientWidth / 2 : 12));
        });
    }
    // 抽屜底下一行：首張單曲是哪幾首、MV 拍了沒
    function singleHtml() {
        const R = S.R;
        if (!R.single) return '';
        const sg = R.single(), works = R.get().works || [];
        const past = works.length ? `<div class="rsd-file-row"><dt>之前</dt><dd>${works.map(w => `<span>第 ${w.no} 張《${S.esc(w.title || '')}》${w.release ? `首週 ${w.release.sales} 張` : ''}</span>`).join('')}</dd></div>` : '';
        if (!sg.main) return past ? `<div class="rsd-single"><dl>${past}<div class="rsd-file-row"><dt>這張</dt><dd><small>${S.esc(R.workName())}還沒有主打：寫新歌、錄好收進抽屜就是了</small></dd></div></dl></div>` : '';
        const mv = sg.mv, mvTxt = mv && mv.state === 'done' ? `拍好了（${S.esc(mv.grade)}）` : `還沒拍：課表排「拍 MV」${mv ? ` ${mv.doneDays}/${mv.needDays} 天` : ''}`;
        const row = (k, v) => `<div class="rsd-file-row"><dt>${k}</dt><dd>${v}</dd></div>`;
        const nextBtn = R.nextWork && R.releaseOf && R.releaseOf() ? `<button type="button" class="rsd-single-cos" data-go="nextwork">${S.fa('fa-forward')}準備下一張</button>` : '';
        return `<div class="rsd-single"><dl>${past}${works.length ? row('這張', `<b>${S.esc(R.workName())}</b>`) : ''}${row('主打', `<b>《${S.esc(sg.main.title || '首張 Demo')}》</b>`)}${row('B 面', sg.b.length ? sg.b.map(x => `<span>《${S.esc(x.title || '')}》</span>`).join('') + (sg.b.length < (R.BSIDE_MAX || 2) ? '<small>打開別首還能再放一首</small>' : '') : '<small>還沒放：打開別首，按「放 B 面」</small>')}${row('MV', `<em>${mvTxt}</em>`)}</dl>
<div class="rsd-file-btns">${R.COSTUMES ? `<button type="button" class="rsd-single-cos" data-go="costume">${S.fa('fa-shirt')}${R.costume() ? '定裝：' + S.esc(R.costume().name) : '還沒定裝'}</button>` : ''}${R.cardsOf ? `<button type="button" class="rsd-single-cos" data-go="cards">${S.fa('fa-id-badge')}${R.cardsOf() ? '小卡' : '還沒做小卡'}</button>` : ''}${R.releaseOf && (win.OS_RAW_RELEASE || window.OS_RAW_RELEASE) ? `<button type="button" class="rsd-single-cos" data-go="press">${S.fa('fa-compact-disc')}${R.releaseOf() ? `實體 CD：${R.releaseOf().sales} 張` : '做 CD'}</button>` : ''}${nextBtn}</div></div>`;
    }
    function openDisc(id) {
        const st = S.R.get(), sv = shelf().find(x => x.id === id);
        if (!sv) return;
        S.song = sv; S.result = sv; S.lang = sv.lang || 'ko';
        S.tape = sv.tape === 'custom' ? customTape(sv.styleNote || '') : (TAPES.find(x => x.k === sv.tape) || TAPES[0]);
        S.spark = SPARKS.concat(CONCEPTS).find(x => x.k === sv.spark) || { k: sv.spark, life: true, t: sv.sparkText || '', who: sv.sparkWho || '' };
        S.member = st.members.find(x => x.id === sv.singer) || S.member;
        if (S.cover && S.cover.url) URL.revokeObjectURL(S.cover.url);
        S.cover = null;
        songGet(sv.id).then(b => {
            if (!S || S.result !== sv) return;
            act5(b, sv);
            // 以前收進抽屜、只有 Suno 播放器的歌：補拿一次音檔存起來，之後用錄音室自己的播放器（歌詞跟得上）
            if (!b && sv.suno && dormBase()) sunoAudio(sv.suno).then(blob => songPut(sv.id, blob).then(() => { if (S && S.result === sv && S.act === 5) act5(blob, sv); })).catch(e => console.warn('[RAW 錄音室] 補拿 Suno 音檔沒成', e));
        });
    }
    // ── 首張單曲（主打＋最多兩首 B 面）、MV（12-10）：規則在 OS_RAW（setBside／single／mvOf），課表排「拍 MV」拍完才看得到
    function bsideBtn(sv) {
        const R = S.R;
        if (!R.bsides) return '';
        const on = R.bsides().includes(sv.id);
        return `<button type="button" class="rsd-go is-ghost${on ? ' is-on' : ''}" data-go="bside">${S.fa(on ? 'fa-check' : 'fa-record-vinyl')}${on ? 'B 面（拿下）' : '放 B 面'}</button>`;
    }
    // 主打的 CD 盒：MV 拍好了＝看 MV；還沒拍＝進片場掌鏡（拍第一段副歌，拍完前第一次加品質）。兩種都有「MV 劇本」（一通模型，小劇場在 MV 裡演）
    function mvBtn(sv) {
        const R = S.R, P = win.OS_RAW_MV || window.OS_RAW_MV;
        if (!R.mvCur || !P) return '';
        const mv = (R.mvOf && R.mvOf(sv.id)) || R.mvCur();
        if (!mv) return '';
        const story = mv.story ? `<button type="button" class="rsd-go is-ghost" data-go="mvstory">${S.fa('fa-clapperboard')}MV 劇本《${S.esc(mv.story.title || '')}》</button>` : `<button type="button" class="rsd-go is-ghost" data-go="mvstory">${S.fa('fa-pen-nib')}寫 MV 劇本</button>`;
        const blk = (win.OS_RAW_MVBLOCK || window.OS_RAW_MVBLOCK) ? `<button type="button" class="rsd-go${mv.block ? ' is-ghost' : ''}" data-go="mvblock">${S.fa('fa-person-walking-arrow-right')}${mv.block ? '改走位' : '排走位'}</button>` : '';
        const dnc = (win.OS_RAW_DANCE || window.OS_RAW_DANCE) ? `<button type="button" class="rsd-go is-ghost" data-go="mvdance">${S.fa('fa-shoe-prints')}${mv.dance ? '改編舞' : '編舞'}</button>` : '';
        // MV 風格（12-11）：舞台跳舞／生活版（字卡＋角色生活互動）／立繪＋字卡。生活版、立繪版用不到走位、編舞、掌鏡、小劇場，那幾顆收起來
        const LF = win.OS_RAW_MVLIFE || window.OS_RAW_MVLIFE, style = mv.style || 'stage';
        if (LF && R.mvSetStyle && style !== 'stage') {
            const sty = `<button type="button" class="rsd-go is-ghost" data-go="mvstyle">${S.fa(MV_STYLE[style].icon)}風格：${MV_STYLE[style].name}</button>`;
            const lw = style === 'life' ? `<button type="button" class="rsd-go${mv.life ? ' is-ghost' : ''}" data-go="mvlife">${S.fa('fa-pen-nib')}${mv.life ? '重寫生活版劇本' : '寫生活版劇本'}</button>` : '';
            const see = mv.state === 'done' && (style === 'photo' || mv.life) ? `<button type="button" class="rsd-go" data-go="mv">${S.fa('fa-video')}看 MV</button>` : '';
            return see + lw + sty;
        }
        const sty = LF && R.mvSetStyle ? `<button type="button" class="rsd-go is-ghost" data-go="mvstyle">${S.fa(MV_STYLE.stage.icon)}風格：${MV_STYLE.stage.name}</button>` : '';
        if (mv.state === 'done') return `<button type="button" class="rsd-go" data-go="mv">${S.fa('fa-video')}看 MV</button>` + blk + dnc + story + `<button type="button" class="rsd-go is-ghost" data-go="mvshoot">${S.fa('fa-camera')}重拍鏡頭</button>` + sty;
        return blk + dnc + `<button type="button" class="rsd-go${mv.block ? '' : ' is-ghost'}" data-go="mvshoot">${S.fa('fa-camera')}${mv.cam ? '重拍鏡頭' : '進片場掌鏡'}</button>` + story + sty;
    }
    const MV_STYLE = { stage: { name: '舞台', icon: 'fa-people-group', next: 'life', say: '舞台版：全團在 MV 片場跳。' },
        life: { name: '生活', icon: 'fa-mug-hot', next: 'photo', say: '生活版：每段一個地方、一兩個人過日子，歌詞是字卡。' },
        photo: { name: '立繪', icon: 'fa-image-portrait', next: 'stage', say: '立繪版：照片配字卡，不用另外拍。' } };
    function mvStyle() {
        const sv = S.five && S.five.saved, R = S.R;
        const mv = sv && ((R.mvOf && R.mvOf(sv.id)) || R.mvCur());
        if (!sv || !mv || !R.mvSetStyle) return;
        const nx = MV_STYLE[mv.style || 'stage'].next;
        R.mvSetStyle(sv.id, nx);
        triSay(MV_STYLE[nx].say + (nx === 'life' && !mv.life ? '劇本還沒寫，按「寫生活版劇本」。' : ''));
        act5(S.five.blob, sv, true);
    }
    // 生活版劇本：一通模型（同 MV 劇本走 raw_studio），每段寫在哪、誰、做什麼動作（動作照動作工坊的格式，規矩用工坊那份 system）
    async function mvLife() {
        const sv = S.five && S.five.saved, R = S.R, LF = win.OS_RAW_MVLIFE || window.OS_RAW_MVLIFE;
        if (!sv || !LF || !R.mvSetLife || S.mvWriting) return;
        const mv = (R.mvOf && R.mvOf(sv.id)) || R.mvCur();
        if (!mv) return;
        const A = win.AUI || window.AUI;
        if (mv.life && (!A || !A.confirm || !(await A.confirm(`生活版劇本已經有了（${mv.life.scenes.length} 場）。\n\n重寫要再叫一次模型。要重寫嗎？`)))) return;
        const mine = S, crew = mvCrew(sv);
        S.mvWriting = true;
        triSay('我想一下每段要拍他們在做什麼……');
        let life = null;
        try {
            const MP = await LF.loadPlayer();
            try { const LE = win.LobbyEmber || window.LobbyEmber, rt = LE && LE.runtime ? await LE.runtime() : null; if (rt && rt.expressions) MP.setExprs(rt.expressions()); } catch (e) {}
            const b = LF.brief(lyricsOf(sv), secKey, sv.parts || null), pl = LF.pics ? await LF.pics() : [];
            const sys = MP.system() + '\n\n' + [
                '這次是素顏企劃一首歌的「生活版 MV」：不跳舞，每一段一個生活場景，一兩個團員在過日子、互動（喝東西、滑手機、打鬧、牽手、轉圈、坐著聊天、靠肩膀睡著…），畫面上配歌詞字卡。',
                '每一段寫一場：在哪（只能從清單挑 id）、誰（團員名字，一或兩個）、focus（鏡頭主要拍誰，寫名字）、what（一句中文講這場在演什麼，20 字內）、motion（一個動作，格式照上面的規矩；people 照 who 的人數；len 2～6 秒；一直重播的動作頭尾要接得起來）。',
                pl.length ? 'place 也可以寫劇情插圖的 id（p1、p2…）：那一段改用那張之前畫過的圖當背景，人照樣站在前面演。適合回憶、夢、心事、轉場這種段落；看描述挑跟這段歌詞氣氛對得上的，不用每段都用。' : '',
                '這一場不能用物件（objects）；可以用拳頭拿東西（item）。整支要有一條看得懂的小故事，跟歌詞在講的事對得上；副歌那幾場動作大一點、主歌安靜一點。',
                '只回一個 JSON：{"title":"片名","scenes":[{"key":"段落的 key","place":"地方 id","who":["名字"],"focus":"名字","what":"…","motion":{…}}]}，每個段落 key 一場，不要漏。',
            ].filter(Boolean).join('\n');
            const user = [`歌名：${sv.title || '主打'}`, `團員：${crew.map(whoIs).join('\n')}`, `能去的地方：${b.places}`, pl.length ? '劇情插圖（id：畫的是什麼）：\n' + pl.map(x => x.id + '：' + x.about).join('\n') : '',
                '段落：\n' + b.secs.map(x => `${x.key}（${x.name}）${x.lines.length ? '：' + x.lines.join(' / ') : '（沒有歌詞）'}`).join('\n')].filter(Boolean).join('\n\n');
            life = await LF.parse(await writeAsk([{ role: 'system', content: sys }, { role: 'user', content: user }], { task: 'raw_studio', preset: false, label: '素顏企劃・生活版 MV' }), crew, pl);
        } catch (e) { console.warn('[RAW 錄音室] 生活版劇本沒寫成', e); }
        if (S !== mine) return;
        S.mvWriting = false;
        if (!life) { triSay('這次沒寫出來，等等再試一次。'); return; }
        R.mvSetLife(sv.id, life);
        triSay(`${life.title ? '《' + life.title + '》' : '劇本好了'}：${life.scenes.length} 場。${mv.state === 'done' ? '按「看 MV」。' : '課表拍完 MV 就能看。'}`);
        act5(S.five.blob, sv, true);
    }
    // MV 劇本：一通模型（task raw_studio，交給代班的住戶或任務分流那列），寫這支 MV 的小劇場；有了再按＝看一眼、要重寫再叫一次
    const MV_ACTS = ['idle', 'phone', 'walk'], MV_MOODS = ['calm', 'happy', 'tense', 'sad'];
    function mvStoryAsk(sv) {
        const R = S.R, st = R.get(), ids = sv.singers && sv.singers.length ? sv.singers : st.members.map(m => m.id), ms = st.members.filter(m => ids.includes(m.id));
        const ly = lyricsOf(sv), lines = ly ? ly.lines.filter(l => l && !isSec(l)).slice(0, 16) : [], zh = ly && ly.zh ? ly.zh.filter(l => l && !isSec(l)).slice(0, 16) : [];
        const cos = R.costume ? R.costume() : null;
        const BLK = win.OS_RAW_MVBLOCK || window.OS_RAW_MVBLOCK, mvR = (R.mvOf && R.mvOf(sv.id)) || null, scn = BLK ? BLK.sceneOf(mvR && mvR.block) : null;
        const sys = [`你是製作人 TRI，幫素顏企劃的出道主打寫 MV 小劇場。MV 主要是全團在 MV 片場${scn && scn.id !== 'gen' ? `（${scn.name}）` : ''}跳舞，你寫的是插在中間的短戲：前奏 in、間奏 br、尾奏 out 各插幾個短鏡頭。`,
            '每個鏡頭只有一兩個人、一個動作、一句台詞或旁白（中文，20 字內，像真的 MV 字幕；不要口號、不要「夢想」「閃耀」「光芒」這類詞）。整支要有一條看得懂的小故事，跟歌在講的事對得上，結尾留一點餘韻。',
            '動作只能是 idle（站著）、phone（看手機）、walk（走過去）；表情只能是 calm、happy、tense、sad。who 寫團員名字，兩個人用逗號分開；旁白 who 留空。',
            '只回這個格式：', '<title>這支 MV 的片名（10 字內）</title>', '<logline>一句話講這支 MV 的故事</logline>',
            '<shot at="in" who="名字" act="idle" mood="calm">台詞</shot>', '……前奏 1～2 個、間奏 1～2 個、尾奏 1 個，總共 3～5 個。'].join('\n');
        const user = [`歌名：${sv.title || '主打'}`, `團員：${ms.map(whoIs).join('\n')}`, cos ? `舞台裝：${cos.name}` : '', sv.sparkText ? `這首的靈感：${sv.sparkText}` : '',
            lines.length ? `歌詞（節錄）：\n${lines.join('\n')}` : '', zh.length ? `中文意思：\n${zh.join('\n')}` : ''].filter(Boolean).join('\n\n');
        return [{ role: 'system', content: sys }, { role: 'user', content: user }];
    }
    function mvStoryParse(raw, ms) {
        const tag = (k) => { const m = String(raw || '').match(new RegExp('<' + k + '>([\\s\\S]*?)</' + k + '>', 'i')); return m ? m[1].replace(/<[^>]+>/g, '').trim() : ''; };
        const attr = (a, k) => { const m = a.match(new RegExp(k + '\\s*=\\s*"([^"]*)"')); return m ? m[1].trim() : ''; };
        const shots = [], cnt = { in: 0, br: 0, out: 0 }, MAX = { in: 2, br: 2, out: 1 };
        String(raw || '').replace(/<shot\b([^>]*)>([\s\S]*?)<\/shot>/gi, (_, a, b) => {
            const at = attr(a, 'at'), line = b.replace(/<[^>]+>/g, '').trim().slice(0, 40);
            if (!MAX[at] || cnt[at] >= MAX[at]) return '';
            const who = attr(a, 'who').split(/[,，、\s]+/).map(n => (ms.find(m => m.name === n) || {}).id).filter(Boolean).slice(0, 2);
            const act = MV_ACTS.includes(attr(a, 'act')) ? attr(a, 'act') : 'idle', mood = MV_MOODS.includes(attr(a, 'mood')) ? attr(a, 'mood') : 'calm';
            cnt[at]++; shots.push({ at, who, act, mood, line });
            return '';
        });
        if (!shots.length) return null;
        return { title: tag('title').slice(0, 20) || '無題', logline: tag('logline').slice(0, 80), shots, at: Date.now() };
    }
    async function mvStory() {
        const sv = S.five && S.five.saved, R = S.R;
        if (!sv || !R.mvSetStory || S.mvWriting) return;
        const mv = (R.mvOf && R.mvOf(sv.id)) || R.mvCur();
        if (!mv) return;
        const A = win.AUI || window.AUI;
        if (mv.story) {
            const txt = `《${mv.story.title}》${mv.story.logline ? '：' + mv.story.logline : ''}\n\n${mv.story.shots.length} 個鏡頭，看 MV 時在前奏、間奏、尾奏演。\n\n重寫要再叫一次模型。要重寫嗎？`;
            if (!A || !A.confirm || !(await A.confirm(txt))) return;
        }
        const mine = S, ms = R.get().members;
        S.mvWriting = true;
        triSay('我想一下這支 MV 要講什麼……');
        let story = null;
        try { story = mvStoryParse(await writeAsk(mvStoryAsk(sv), { task: 'raw_studio', preset: false, label: '素顏企劃・MV 劇本' }), ms); }
        catch (e) { console.warn('[RAW 錄音室] MV 劇本沒寫成', e); }
        if (S !== mine) return;
        S.mvWriting = false;
        if (!story) { triSay('這次沒寫出來，等等再試一次。'); return; }
        R.mvSetStory(sv.id, story);
        triSay(`《${story.title}》${story.logline ? '：' + story.logline : ''}`);
        act5(S.five.blob, sv, true);
    }
    // ── MV 走位編排（12-11）：os_raw_mvblock.js 的畫面；場景＝城裡的地標圖或照這首生成一張（存錄音室資料庫 mvset_<歌 id>_<時間>）
    function mvCrew(sv) { const st = S.R.get(), ids = sv.singers && sv.singers.length ? sv.singers : st.members.map(m => m.id); return st.members.filter(m => ids.includes(m.id)).slice(0, 5); }
    async function mvSceneUrl(scene) {
        const BLK = win.OS_RAW_MVBLOCK || window.OS_RAW_MVBLOCK;
        if (scene && scene.id === 'gen' && scene.key) {
            try { const b = await songGet(scene.key); if (b) { const u = URL.createObjectURL(b); (S.thumbs = S.thumbs || []).push(u); return u; } } catch (e) { console.warn('[RAW 錄音室] MV 場景讀不到', e); }
        }
        return BLK ? (BLK.SCENES.find(x => x.id === (scene && scene.id)) || BLK.SCENES[0]).url : '';
    }
    function mvSceneSvc() { const IM = win.OS_IMAGE_MANAGER || window.OS_IMAGE_MANAGER; try { return (IM && IM.serviceForUse && IM.serviceForUse('raw_mv_scene')) || ''; } catch (e) { return ''; } }
    async function mvSceneGen(sv) {
        const IM = win.OS_IMAGE_MANAGER || window.OS_IMAGE_MANAGER;
        if (!IM || !IM.generate || !mvSceneSvc()) throw new Error('設置 → 圖片裡「MV 場景」那一列還沒接畫圖的接口');
        const cos = S.R.costume ? S.R.costume() : null;
        const prompt = ['wide eye-level shot of an empty music video set, no people, no text', sv.cover ? 'mood and colors taken from this single cover: ' + String(sv.cover).slice(0, 400) : '',
            cos ? 'it should suit a stage outfit concept of ' + (cos.en || cos.name) : '', 'open flat ground in the lower half of the frame for a dance group to perform, real location with depth, cinematic lighting, detailed background illustration'].filter(Boolean).join(', ');
        const url = await IM.generate(prompt, 'bg', { width: 1536, height: 1024, use: 'raw_mv_scene' });
        if (!url) throw new Error('沒畫出來');
        const blob = await (await fetch(url)).blob();
        const key = 'mvset_' + sv.id + '_' + Date.now();
        await songPut(key, blob);
        const u = URL.createObjectURL(blob); (S.thumbs = S.thumbs || []).push(u);
        return { key, url: u };
    }
    function mvBlockOpen() {
        const sv = S.five && S.five.saved, R = S.R, BLK = win.OS_RAW_MVBLOCK || window.OS_RAW_MVBLOCK;
        const mv = sv && ((R.mvOf && R.mvOf(sv.id)) || R.mvCur());
        if (!sv || !mv || !BLK || S.mbOn) return;
        S.el.querySelectorAll('audio').forEach(a => { try { a.pause(); } catch (e) {} });
        const mine = S, faceId = mv.center || (sv.parts && sv.parts.center) || (R.showCenterDefault ? R.showCenterDefault() : '');
        triSay('一段一個隊形。誰站哪、怎麼走過去、鏡頭怎麼拍，你來排。');
        S.mbOn = BLK.open(S.el, { song: sv, lyrics: lyricsOf(sv), secKey, members: mvCrew(sv), faceId, block: mv.block || null, sceneUrl: mvSceneUrl, art: SF + 'studio_v1/',
            dollSvg: async (m) => { const ch = await costumeChar(m, faceId); try { return ch ? ch.frame({ view: 'front', t: 0, motion: 'idle', expr: 'calm' }) : ''; } catch (e) { return ''; } },
            genScene: () => mvSceneGen(sv), esc: S.esc, fa: S.fa, toast: S.toast, onClose: () => { if (S === mine) { S.mbOn = null; act5(S.five.blob, sv, true); } },
            onPreview: (block, key) => mvPlay(sv, { block, startKey: key, preview: true }),
            onShoot: () => { if (S === mine) mvShoot(); },   // 存好走位直接進掌鏡全畫面
            onSave: (block, sc) => {
                const r = R.mvSetBlock(sv.id, block, sc.pts);
                if (!r) return;
                triSay(r.added ? `走位分 ${sc.ok}／${sc.all}，MV 品質 +${r.added}。拍的時候照這份走。` : `走位存好了（${sc.ok}／${sc.all}）。MV 照這份走。`);
            } });
    }
    // 編舞（12-11）：主歌／副歌／橋段各編四拍，畫面上的小人是這首的中心；改一下就存（mv.dance），MV 照它跳
    function mvDanceOpen() {
        const sv = S.five && S.five.saved, R = S.R, DN = win.OS_RAW_DANCE || window.OS_RAW_DANCE;
        const mv = sv && ((R.mvOf && R.mvOf(sv.id)) || R.mvCur());
        if (!sv || !mv || !DN || !R.mvSetDance || S.dnOn) return;
        S.el.querySelectorAll('audio').forEach(a => { try { a.pause(); } catch (e) {} });
        const mine = S, faceId = mv.center || (sv.parts && sv.parts.center) || (R.showCenterDefault ? R.showCenterDefault() : '');
        const crew = mvCrew(sv), who = crew.find(m => m.id === faceId) || crew[0];
        triSay('一段四拍。一拍擺一個姿勢，拖拳頭和腳就好；懶得擺就從影片抓。');
        S.dnOn = DN.open(S.el, { song: sv, dance: mv.dance || null, charOf: () => who ? costumeChar(who, faceId) : null, esc: S.esc, fa: S.fa, toast: S.toast,
            onSave: (d) => { R.mvSetDance(sv.id, d); },
            onClose: () => { if (S === mine) { S.dnOn = null; act5(S.five.blob, sv, true); } } });
    }
    // 開 MV（看、掌鏡、走位編排的預覽）：場景照存的那張、走位照她排的（預覽帶的是還沒存的那份）
    async function mvPlay(sv, x) {
        const R = S.R, MVP = win.OS_RAW_MV || window.OS_RAW_MV, mv = (R.mvOf && R.mvOf(sv.id)) || R.mvCur();
        if (!MVP || !mv) return null;
        S.el.querySelectorAll('audio').forEach(a => { try { a.pause(); } catch (e) {} });
        const block = x.block || mv.block || null, bg = await mvSceneUrl(block && block.scene);
        const center = mv.center || (sv.parts && sv.parts.center) || '', mine = S;
        if (S !== mine) return null;
        if (S.mvOn) { try { S.mvOn.close(); } catch (e) {} }
        const LF = win.OS_RAW_MVLIFE || window.OS_RAW_MVLIFE;
        if (LF && (mv.style === 'life' || mv.style === 'photo') && !x.shoot && !x.block) {
            S.mvOn = LF.play(S.el, { song: sv, blob: S.five.blob || null, lyrics: lyricsOf(sv), members: mvCrew(sv), charOf: (m) => costumeChar(m, center), photoOf: (m) => m.photo && S.photoUrl ? S.photoUrl(m.photo) : '',
                secKey, partName, mv, esc: S.esc, fa: S.fa, onClose: () => { if (S === mine) S.mvOn = null; } });
            return S.mvOn;
        }
        S.mvOn = MVP.play(S.el, { song: sv, blob: S.five.blob || null, lyrics: lyricsOf(sv), members: mvCrew(sv), charOf: (m) => costumeChar(m, center), secKey, partName, mv: x.preview ? Object.assign({}, mv, { story: mv.story }) : mv,
            bg, block, startKey: x.startKey || '', esc: S.esc, fa: S.fa, shoot: x.shoot || null, onClose: () => { if (S === mine) S.mvOn = null; } });
        return S.mvOn;
    }
    // 進片場掌鏡：開 MV 的掌鏡模式，整首都能拍；拍完按「用這份」存鏡頭，拍好前第一次照框得準不準加品質（最多 +10）
    function mvShoot() {
        const sv = S.five && S.five.saved, R = S.R, MVP = win.OS_RAW_MV || window.OS_RAW_MV;
        const mv = sv && ((R.mvOf && R.mvOf(sv.id)) || R.mvCur());
        if (!sv || !mv || !MVP) return;
        S.el.querySelectorAll('audio').forEach(a => { try { a.pause(); } catch (e) {} });
        const mine = S;
        mvPlay(sv, { shoot: { onDone: (cam, pct) => {
                if (S !== mine) return;
                const first = !mv.camBonus && mv.state !== 'done', bonus = Math.round(Math.max(0, Math.min(100, pct)) / 10);
                R.mvSetCam(sv.id, cam, bonus);
                triSay(first && bonus > 0 ? `框住 ${pct}%。拍到的鏡頭用在成品，MV 品質 +${bonus}。` : `框住 ${pct}%。鏡頭換上去了。`);
                act5(S.five.blob, sv, true);
            } } });
    }
    function toggleBside() {
        const sv = S.five && S.five.saved, R = S.R;
        if (!sv || !R.setBside) return;
        const on = R.bsides().includes(sv.id);
        if (!R.setBside(sv.id, !on)) { triSay(`B 面最多 ${R.BSIDE_MAX || 2} 首。先拿下一首。`); return; }
        triSay(on ? '那這首先不放了。' : `「${sv.title || '這首'}」放 B 面。`);
        act5(S.five.blob, sv, true);
    }
    const rawFx = () => win.OS_RAW_FX || window.OS_RAW_FX || null;   // 轉場（os_raw_fx.js）
    function openMv() {
        const sv = S.five && S.five.saved, R = S.R, MVP = win.OS_RAW_MV || window.OS_RAW_MV;
        const mv = sv && R.mvOf ? R.mvOf(sv.id) : null;
        if (!sv || !mv || mv.state !== 'done' || !MVP) return;
        Promise.resolve(mvPlay(sv, {})).then(on => { const FXr = rawFx(); if (on && FXr && S && S.el) FXr.spot(S.el); });
    }
    // ── 定裝（12-10）：規則和六套在 OS_RAW（COSTUMES／setCostume／costumeOf）。穿上舞台裝的人＝拿他平常那個衣櫥角色的包另做一個（LobbyEmber.packChar，
    //   不動大廳那份），再 restyle 換衣服（約 0.1 秒）；關錄音室時拆掉。MV 看的時候現場畫，所以換定裝以後舊的 MV 也跟著換
    function costumeChar(m, centerId) {
        const R = S.R, cos = R.costumeOf ? R.costumeOf(m.id, centerId) : null;
        if (!S.charOf) return Promise.resolve(null);
        if (!cos) return Promise.resolve(S.charOf(m));
        const key = m.id + '|' + R.costume().k + '|' + JSON.stringify(cos);   // 同一張卡每人搭法不同、換個搭法會變：照實際那套當鑰匙
        S.cos = S.cos || new Map();
        const E = win.LobbyEmber || window.LobbyEmber, mine = S;
        if (S.cos.has(key)) return S.cos.get(key).then(async c => {
            if (!c?.rt?.asleep) return c;
            await E.wakeForDraw();
            return c.rt.asleep ? null : c;
        });
        const p = Promise.resolve(S.charOf(m)).then(async (base) => {
            if (!base || !base.pack || !E || !E.packChar || !E.queued) return base;
            const nc = await E.packChar(base.pack, (base.spec && base.spec.skin) || null);
            if (!nc) return base;
            const eye = (/~([0-9a-f]{6})$/i.exec(String(m.look || '').split('|')[5] || '') || [])[1];   // 眼睛顏色（長相 id 第六格）：另做的這份也要帶，款式在包裡已經是了
            await E.queued(() => nc.restyle(eye ? Object.assign({}, cos, { eyeColor: '#' + eye }) : cos));
            if (S !== mine) { try { nc.dispose(); } catch (e) {} return null; }
            (mine.cosMade = mine.cosMade || []).push(nc);
            return nc;
        }).catch(e => { console.warn('[RAW 錄音室] 舞台裝沒換成', e); if (S && S.cos) S.cos.delete(key); return S ? S.charOf(m) : null; });
        S.cos.set(key, p);
        return p;
    }
    const FIT_CLOTH = { prep: 'school' };   // 衣架上那件的圖檔名（其他跟 COSTUMES 的 k 一樣）
    function costumeSheet() {
        const R = S.R;
        if (!R.COSTUMES) return;
        setAct(7);
        const cur = R.costume(), st = R.get();
        triSay(cur ? `現在穿「${cur.name}」。要換就挑一張。` : '舞台總不能穿便服上去。挑一套，同一個色系、每個人穿的不一樣。');
        // 12-11 改成定裝間：底圖 studio_v1/fit_room.webp（2336×1752）照比例蓋滿窗。衣架上掛六套（點一套＝挑那套，挑中的往前拉出來）、
        //   左邊掛鉤上的毛衣＝穿平常的衣服、展示台上站全團小人、桌上紙卡＝換個搭法、夾板＝確認定裝（好了）、相機＝看定裝照
        const D = SF + 'studio_v1/', mix = st.members.length > 2;
        stage(`<div class="rsd-fo"><div class="rsd-fo-scene">
  <img class="rsd-fo-bg" src="${D}fit_room.webp" alt="" draggable="false">
  <div class="rsd-fo-rack">${R.COSTUMES.map((c, k) => `<button type="button" class="rsd-cos-card${cur && cur.k === c.k ? ' is-on' : ''}" data-cos="${c.k}" style="--k:${k}" aria-label="${S.esc(c.name)}"><img src="${D}fit_cl_${FIT_CLOTH[c.k] || c.k}.webp" alt="" draggable="false"><b>${S.esc(c.name)}</b></button>`).join('')}</div>
  <button type="button" class="rsd-fo-plain${cur ? '' : ' is-on'}" data-cos="" aria-label="穿平常的衣服"><img src="${D}fit_cl_plain.webp" alt="" draggable="false"><b>平常衣服</b></button>
  <div class="rsd-cos-pre" data-s="cospre"></div>
  <small class="rsd-cos-note rsd-fo-note" data-s="cosnote"></small>
  ${mix ? `<button type="button" class="rsd-fo-mix" data-go="cosmix"${cur ? '' : ' disabled'}><img src="${D}fit_cards.webp" alt="" draggable="false"><b>${S.fa('fa-shuffle')}換個搭法</b></button>` : ''}
  <button type="button" class="rsd-fo-ok" data-go="drawer"><img src="${D}fit_clip.webp" alt="" draggable="false"><b>${cur ? '確認定裝' : '先不換'}</b></button>
  <button type="button" class="rsd-fo-cam" data-cosv="fit"><img src="${D}fit_camera.webp" alt="" draggable="false"><b>定裝照</b></button>
  <button type="button" class="rsd-fo-back" data-cosv="doll">${S.fa('fa-arrow-left')}看小人</button>
</div></div>`);
        sceneScroll('.rsd-fo', 0.3, true);
        paintCosPre();
    }
    // 右邊那格兩頁：小人（衣櫥小人穿上，MV／公演用的）、定裝照（GPT 畫的，之後做小卡用）
    function cosView(v) {
        S.cosView = v === 'fit' ? 'fit' : 'doll';
        S.el.querySelectorAll('[data-cosv]').forEach(b => b.classList.toggle('is-on', b.dataset.cosv === S.cosView));
        paintCosPre();
    }
    const fitCalls = () => Math.max(1, Math.ceil(S.R.get().members.length / 4));
    async function paintFit(box) {
        const R = S.R, st = R.get(), cur = R.costume(), f = R.fitOf ? R.fitOf() : null, note = S.el.querySelector('[data-s="cosnote"]');
        box.classList.remove('is-wait');
        const btn = (label) => S.fitShoot ? `<button type="button" class="rsd-go is-ghost rsd-cos-shoot" data-go="cosfit"${cur && !S.fitBusy ? '' : ' disabled'}>${S.fa('fa-camera')}${label}（${fitCalls()} 通）</button>` : '';
        box.classList.remove('is-shoot');
        if (S.fitBusy) {
            if (!box.querySelector('.rsd-fit-wait')) {
                const FXr = rawFx();
                box.innerHTML = st.members.map(m => `<figure class="is-fit rsd-fit-wait"><span class="rsd-fit-pic"></span><span>${S.esc(m.name)}</span></figure>`).join('');
                box.querySelectorAll('.rsd-fit-pic').forEach(el => { if (FXr) FXr.milk(el, '拍照中…', true); });
            }
            if (note) note.textContent = S.fitStep || '正在拍定裝照…';
            return;
        }
        if (!f) {
            box.innerHTML = `<div class="rsd-cos-empty">${cur ? `還沒拍「${S.esc(cur.name)}」的定裝照。<br>照每個人的試鏡照畫，穿他自己那套，一通畫四個人。` : '先挑一張舞台裝。'}${btn('拍定裝照')}</div>`;
            if (note) note.textContent = '定裝照之後做小卡用';
            return;
        }
        const ms = st.members.filter(m => f.keys[m.id]);
        box.innerHTML = ms.map(m => `<figure class="is-fit" data-m="${S.esc(m.id)}"><button type="button" class="rsd-fit-pic" data-fitpic="${S.esc(m.id)}" aria-label="看大張：${S.esc(m.name)}"></button><span>${S.esc(m.name)}</span></figure>`).join('') + `<div class="rsd-cos-again">${btn('重拍')}</div>`;
        const fresh = S.fitFresh; S.fitFresh = false;   // 剛拍好那一輪：一張張顯影
        for (const [i, m] of ms.entries()) {
            const u = S.photoUrl ? await S.photoUrl(f.keys[m.id]) : '';
            const fg = box.querySelector(`[data-fitpic="${CSS.escape(m.id)}"]`);
            if (u && fg) { fg.insertAdjacentHTML('afterbegin', `<img src="${S.esc(u)}" alt="">`); if (fresh && rawFx()) rawFx().develop(fg.firstElementChild, i); }
        }
        if (note) note.textContent = f.stale ? '換過搭法了，照片還是之前那版' : '定裝照之後做小卡用';
    }
    // 點一張定裝照＝共用的看大圖（整張拍立得、左右滑換人）
    function fitView(id) {
        const V = win.OS_PHOTO_VIEWER || window.OS_PHOTO_VIEWER;
        const pics = [...S.el.querySelectorAll('[data-fitpic]')].filter(b => b.querySelector('img'));
        const i = pics.findIndex(b => b.dataset.fitpic === id);
        if (!V || i < 0) return;
        const st = S.R.get(), cos = S.R.costume();
        V.open(pics.map(b => { const m = st.members.find(x => x.id === b.dataset.fitpic) || {}; return { src: b.querySelector('img').src, who: m.name || '', when: cos ? cos.name + '・定裝照' : '定裝照' }; }), i,
            { fromEl: pics[i].querySelector('img'), thumbOf: (k) => pics[k] && pics[k].querySelector('img') });
    }
    async function cosFit() {
        const R = S.R, st = R.get(), cos = R.costume();
        if (!cos || S.fitBusy || !S.fitShoot) return;
        if (S.fitReady && !S.fitReady()) { S.toast && S.toast('拍不了：設置 → 圖片裡「星探試鏡照」那一列要選能帶圖的自訂接口', 'bad'); return; }
        const main = st.demo.song, cId = (main && main.parts && main.parts.center) || (R.showCenterDefault ? R.showCenterDefault() : '');
        const list = st.members.map(m => ({ id: m.id, name: m.name, desc: R.costumeDesc(m.id, cId), center: st.members.length > 1 && m.id === cId }));
        const mine = S;
        S.fitBusy = true; S.fitStep = ''; S.cosView = 'fit'; cosView('fit');
        triSay('攝影棚約好了，一個一個進去拍。');
        try {
            const keys = await S.fitShoot({ name: cos.name, en: cos.en || cos.name }, list, (t) => { if (S !== mine) return; S.fitStep = t; const n = S.el.querySelector('[data-s="cosnote"]'); if (n) n.textContent = t; });
            if (S !== mine) return;
            R.setFit(keys); S.fitFresh = true;
            triSay('拍好了。這幾張之後拿去做小卡。');
        } catch (e) {
            console.warn('[RAW 錄音室] 定裝照沒拍成', e);
            if (S === mine && S.toast) S.toast('定裝照沒拍成：' + String((e && e.message) || e).slice(0, 80), 'bad');
        } finally { if (S === mine) { S.fitBusy = false; if (S.act === 7) paintCosPre(); } }
    }
    // 預覽：全團站一排（中心位站中間），每人穿自己那套正面一格；一個一個換好就先畫上去
    async function paintCosPre() {
        const box = S && S.el.querySelector('[data-s="cospre"]');
        if (!box) return;
        const wrap = S.el.querySelector('.rsd-fo, .rsd-cos'); if (wrap) wrap.classList.toggle('is-fitv', S.cosView === 'fit');
        // 手機直的（場景比窗寬、左右滑）：定裝照那格對準現在看到的那一段，看照片時先不給滑
        if (wrap && wrap.classList.contains('rsd-fo')) {
            const narrow = S.cosView === 'fit' && wrap.scrollWidth > wrap.clientWidth + 2;
            wrap.classList.toggle('is-narrow', narrow);
            if (narrow) { wrap.style.setProperty('--vl', wrap.scrollLeft + 'px'); wrap.style.setProperty('--vw', wrap.clientWidth + 'px'); }
        }   // 看定裝照時右邊那格變寬、卡片縮成兩欄
        if (S.cosView === 'fit') return paintFit(box);
        const nt = S.el.querySelector('[data-s="cosnote"]'); if (nt) nt.textContent = S.R.get().members.length > 1 ? '同一個色系、每人不同件；中心位最亮' : '頭髮、臉不動，只換衣服';
        box.classList.remove('is-shoot');
        const R = S.R, st = R.get(), main = st.demo.song, centerId = (main && main.parts && main.parts.center) || (R.showCenterDefault ? R.showCenterDefault() : '') || (st.members[0] || {}).id;
        const ms = st.members.slice(0, 8);
        if (!ms.length) return;
        const ci = ms.findIndex(m => m.id === centerId), row = ms.filter((m, i) => i !== ci);
        if (ci >= 0) row.splice(Math.floor(row.length / 2), 0, ms[ci]);
        const want = ((R.costume() || {}).k || '') + '|' + (st.demo.cosSeed | 0), tok = (S.cosTok = (S.cosTok || 0) + 1);
        box.classList.add('is-wait');
        box.style.setProperty('--n', row.length);
        box.innerHTML = row.map(m => `<figure data-m="${S.esc(m.id)}"${m.id === centerId && ms.length > 1 ? ' class="is-c"' : ''}><span>${S.esc(m.name)}</span></figure>`).join('');
        await Promise.all(row.map(async (m) => {
            const c = await costumeChar(m, centerId);
            if (!S || !box.isConnected || S.cosTok !== tok || ((R.costume() || {}).k || '') + '|' + (R.get().demo.cosSeed | 0) !== want) return;
            let svg = '';
            try { svg = c ? c.frame({ view: 'front', t: 0, motion: 'idle', expr: 'calm' }) : ''; } catch (e) { svg = ''; }
            const f = box.querySelector(`figure[data-m="${CSS.escape(m.id)}"]`);
            if (f && svg) f.insertAdjacentHTML('afterbegin', svg);
            box.classList.remove('is-wait');
        }));
    }
    function cosMix() {
        const R = S.R;
        if (!R.costume() || !R.reshuffleCostume) return;
        R.reshuffleCostume();
        triSay('換一下誰穿哪件。中間那套不動。');
        paintCosPre();
    }
    function pickCostume(k) {
        const R = S.R, c = R.setCostume(k || null);
        S.el.querySelectorAll('.rsd-cos-card').forEach(b => b.classList.toggle('is-on', !!c && b.dataset.cos === c.k));
        const mx = S.el.querySelector('[data-go="cosmix"]'); if (mx) mx.disabled = !c;
        const pl = S.el.querySelector('.rsd-fo-plain'); if (pl) pl.classList.toggle('is-on', !c);
        const okb = S.el.querySelector('.rsd-fo-ok b'); if (okb) okb.textContent = c ? '確認定裝' : '先不換';
        triSay(c ? `「${c.name}」。${R.get().members.length > 1 ? '中間那個穿亮一點的。' : ''}` : '那就穿平常的。');
        paintCosPre();
    }
    // ── 小卡（12-10）：首張單曲每人一張，穿定裝。GPT 拍（照定裝照或試鏡照，一通四張）或用小人拍（不花錢、現場畫）；點一張翻到背面
    function cardSheet() {
        const R = S.R;
        if (!R.cardsOf) return;
        setAct(8); S.pcx = null;
        const st = R.get(), c = R.cardsOf(), sg = R.single ? R.single() : {}, cos = R.costume ? R.costume() : null;
        triSay(c ? '小卡印好了。點一張翻背面。要重拍就再按一次。' : cos ? `小卡一人一張，穿「${cos.name}」拍。` : '還沒定裝，拍出來會是平常的衣服。要先定裝就回抽屜。');
        const n = st.members.length, calls = Math.max(1, Math.ceil(n / 4)) + (S.cardWrite ? 1 : 0) + (S.albumShoot ? 1 : 0), al = R.albumOf ? R.albumOf() : null;
        const title = (sg.main && sg.main.title) || '首張單曲', notes = R.cardNotes ? R.cardNotes() : {}, miss = c && R.cardNotesMissing ? R.cardNotesMissing() : [];
        const noteBtn = c && S.cardWrite && miss.length ? `<button type="button" class="rsd-go is-ghost" data-go="pcnote">${S.fa('fa-pen-nib')}${miss.length < n ? '補寫背面' : '寫背面'}（1 通）</button>` : '';
        // 12-11 改成一張桌子：底圖 studio_v1/card_desk.webp（2336×1752）照比例蓋滿窗；左邊材質樣本夾（四個分頁耳＝材質）、
        //   相機＝拍小卡／重拍、壓克力立牌＝用小人拍、鋼筆＝寫背面、右邊卡盒＝好了（把一張卡拖進盒子也算）；小卡散在桌子中間
        const mat = c && R.cardMat ? R.cardMat() : null, D = SF + 'studio_v1/';
        const spots = pdSpots(n);
        const first = st.members[0];
        stage(`<div class="rsd-pd"><div class="rsd-pd-scene">
  <img class="rsd-pd-bg" src="${D}card_desk.webp" alt="" draggable="false">
  ${c && R.CARD_MATS ? `<div class="rsd-pd-binder"><img src="${D}card_binder.webp" alt="" draggable="false">${R.CARD_MATS.map((x, k) => `<button type="button" class="rsd-pd-tab rsd-pc-chip${mat.id === x.id ? ' is-on' : ''}" data-pcmat="${x.id}" style="--k:${k}">${S.esc(x.name)}</button>`).join('')}<span class="rsd-pd-page" data-mat="${mat.id}"><span class="rsd-pc-fx"></span></span><b class="rsd-pd-price" data-s="pdprice">${S.esc(mat.name)}・${mat.cost ? '每盒 +ℛ' + mat.cost : '不加錢'}</b></div>` : ''}
  ${S.cardShoot ? `<button type="button" class="rsd-pd-cam" data-go="pcgpt"><img src="${D}card_camera.webp" alt="" draggable="false"><span class="rsd-pd-tag">${c && c.mode === 'gpt' ? '重拍' : '拍小卡'}<small>${calls} 通</small></span></button>` : ''}
  <button type="button" class="rsd-pd-doll" data-go="pcdoll"><img src="${D}card_standee.webp" alt="" draggable="false"><span class="rsd-pd-face" data-pdface="${S.esc(first ? first.id : '')}"></span><span class="rsd-pd-lbl">用小人拍<small>不花錢</small></span></button>
  ${noteBtn ? `<button type="button" class="rsd-pd-pen" data-go="pcnote"><img src="${D}card_pen.webp" alt="" draggable="false"><span class="rsd-pd-lbl">${miss.length < n ? '補寫背面' : '寫背面'}<small>1 通</small></span></button>` : ''}
  <button type="button" class="rsd-pd-box" data-go="drawer"><img src="${D}card_box.webp" alt="" draggable="false"><svg class="rsd-pd-slot" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="6,73 29,52 79,54 57,87"/></svg><span class="rsd-pd-lbl">${c ? '收進卡盒' : '先不拍'}<small>${c ? '拖一張進來也行' : '回抽屜'}</small></span></button>
  <div class="rsd-pc-row" data-s="pcs" data-mat="${mat ? mat.id : 'gloss'}">${st.members.map((m, k) => `<button type="button" class="rsd-pc" data-pc="${S.esc(m.id)}" aria-label="${S.esc(m.name)}的小卡" style="--x:${spots[k][0]}%;--y:${spots[k][1]}%;--r:${spots[k][2]}deg"><span class="rsd-pc-f"><span class="rsd-pc-pic"></span><span class="rsd-pc-fx"></span><b>${S.esc(m.name)}</b></span>${pcBack(m, notes[m.id], title)}</button>`).join('')}${c && al ? AL_SPOTS.map(([k, x, y, r]) => `<button type="button" class="rsd-pc is-wide" data-al="${k}" aria-label="${k === 'group' ? '團體明信片' : '主題視覺照'}" style="--x:${x}%;--y:${y}%;--r:${r}deg"><span class="rsd-pc-f"><span class="rsd-pc-pic"></span><span class="rsd-pc-fx"></span><b>${k === 'group' ? 'GROUP POSTCARD' : 'THEME VISUAL'}</b></span>${alBack(k, al, st.members, notes, title)}</button>`).join('') : ''}</div>
  <small class="rsd-cos-note rsd-pd-note" data-s="pcnote"></small>
</div></div>`);
        pdBind();
        sceneScroll('.rsd-pd', 0.52, true);
        if (first && S.faceOf) Promise.resolve(S.faceOf(first)).then(h => { const f = S && S.el.querySelector('.rsd-pd-face'); if (h && f && f.isConnected) f.innerHTML = h; }).catch(() => {});
        paintCards();
    }
    // 小卡散在桌上的位置（場景的百分比：中心 x、中心 y、轉幾度）。四張以內一排高低錯開，五、六張兩排
    function pdSpots(n) {
        if (n <= 4) { const xs = n === 1 ? [52] : Array.from({ length: n }, (_, k) => 38 + k * (28 / (n - 1))); return xs.map((x, k) => [x, k % 2 ? 50 : 57, [-6, 4, -3, 5][k]]); }
        const top = Math.ceil(n / 2), row = (m, y, off) => Array.from({ length: m }, (_, k) => [37 + off + k * (m > 1 ? 26 / (m - 1) : 0), y + (k % 2 ? -2 : 2), [-5, 4, -3][k % 3]]);
        return row(top, 47, 0).concat(row(n - top, 64, n - top < top ? 6 : 3));
    }
    // 拖一張卡進卡盒＝好了；移不到 8px 算點一下（照舊推到前面看）
    function pdBind() {
        const row = S.el.querySelector('.rsd-pd .rsd-pc-row'), box = S.el.querySelector('.rsd-pd-box');
        if (!row || !box) return;
        row.addEventListener('pointerdown', (e) => {
            const card = e.target.closest('.rsd-pc'); if (!card || e.button > 0) return;
            const x0 = e.clientX, y0 = e.clientY; let moved = false;
            const mv = (ev) => {
                const dx = ev.clientX - x0, dy = ev.clientY - y0;
                if (!moved && Math.hypot(dx, dy) < 8) return;
                if (!moved) { moved = true; card.classList.add('is-drag'); try { card.setPointerCapture(e.pointerId); } catch (x) {} }
                card.style.setProperty('--dx', dx + 'px'); card.style.setProperty('--dy', dy + 'px');
                const b = box.getBoundingClientRect(); box.classList.toggle('is-hot', ev.clientX > b.left && ev.clientX < b.right && ev.clientY > b.top && ev.clientY < b.bottom);
            };
            const up = () => {
                card.removeEventListener('pointermove', mv); card.removeEventListener('pointerup', up); card.removeEventListener('pointercancel', up);
                if (!moved) return;
                S.pdSkip = true; setTimeout(() => { if (S) S.pdSkip = false; }, 0);   // 拖完那一下 click 不算點卡
                const hot = box.classList.contains('is-hot');
                box.classList.remove('is-hot'); card.classList.remove('is-drag');
                if (hot) { card.classList.add('is-in'); setTimeout(() => { if (S && S.act === 8) drawer('收好了。'); }, 380); return; }
                card.style.removeProperty('--dx'); card.style.removeProperty('--dy');
            };
            card.addEventListener('pointermove', mv); card.addEventListener('pointerup', up); card.addEventListener('pointercancel', up);
        });
    }
    // 專輯視覺照（12-13）：團體明信片、主題視覺照兩張橫的，比小卡大一號，立在桌子後緣、小卡後面（場景的百分比：中心 x、中心 y、轉幾度）。
    //   桌面前半有相機、立牌、鋼筆、卡盒和 TRI 的字幕，放前面會蓋到按鈕
    const AL_SPOTS = [['group', 45, 29.5, -3], ['theme', 63.5, 29.5, 3]];
    //   背面：團體明信片＝全員各簽一個名＋一句團體的話；主題照＝一句歌詞或概念短句。還沒寫＝RAW、歌名
    function alBack(k, al, members, notes, title) {
        const n = (al && al.notes && al.notes[k]) || null;
        if (k === 'group') {
            if (!n || !n.line) return `<span class="rsd-pc-b"><em>RAW</em><b>${S.esc(title)}</b><small>GROUP POSTCARD</small></span>`;
            const signs = members.map(m => (n.signs && n.signs[m.id]) || (notes[m.id] && notes[m.id].sign) || m.name);
            return `<span class="rsd-pc-b is-note is-al"><i class="rsd-pc-hd">RAW · ${S.esc(title)}</i><span class="rsd-pc-msg">${S.esc(n.line)}</span><span class="rsd-al-signs">${signs.map((x, i) => `<span style="--i:${i}">${S.esc(x)}</span>`).join('')}</span></span>`;
        }
        if (!n || !n.line) return `<span class="rsd-pc-b"><em>RAW</em><b>${S.esc(title)}</b><small>THEME VISUAL</small></span>`;
        return `<span class="rsd-pc-b is-note is-al is-theme"><i class="rsd-pc-hd">RAW · ${S.esc(title)}</i><span class="rsd-pc-msg">${S.esc(n.line)}</span></span>`;
    }
    // 背面：有寫好的話＝他手寫給粉絲的一段＋簽名＋小塗鴉；還沒寫＝RAW、歌名、名字
    const DOODLE_FA = { heart: 'fa-heart', star: 'fa-star', smile: 'fa-face-smile', note: 'fa-music', sun: 'fa-sun' };
    function pcBack(m, note, title) {
        if (!note || !note.text) return `<span class="rsd-pc-b"><em>RAW</em><b>${S.esc(title)}</b><small>${S.esc(m.name)}</small></span>`;
        const d = DOODLE_FA[note.doodle];
        return `<span class="rsd-pc-b is-note"><i class="rsd-pc-hd">RAW · ${S.esc(title)}</i><span class="rsd-pc-msg">${S.esc(note.text)}</span><span class="rsd-pc-sign">${S.esc(note.sign || m.name)}${d ? S.fa(d) : ''}</span></span>`;
    }
    // 點一張＝推到前面放大（從原本的位置飛過來）；摸它會跟著轉、材質的光跟著走；點大卡翻面，點外面或 ✕ 飛回去
    function pcShow(btn) {
        if (S.pcx && S.pcx.ov.isConnected) return;
        const host = S.el.querySelector('[data-s="stage"]'), row = btn.closest('.rsd-pc-row');
        if (!host) return;
        const ov = document.createElement('div');
        ov.className = 'rsd-pcx';
        ov.innerHTML = `<button type="button" class="rsd-pcx-close" aria-label="放回去">${S.fa('fa-xmark')}</button><div class="rsd-pcx-card rsd-pc${btn.classList.contains('is-wide') ? ' is-wide' : ''}" data-mat="${S.esc((row && row.dataset.mat) || 'gloss')}">${btn.innerHTML}</div><small class="rsd-pcx-tip">點卡片翻面</small>`;
        host.appendChild(ov);
        const card = ov.querySelector('.rsd-pcx-card');
        if (btn.classList.contains('is-flip')) card.classList.add('is-flip');
        S.pcx = { ov, card, from: btn };
        const a = btn.getBoundingClientRect(), z = card.getBoundingClientRect();
        if (a.width && z.width && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            card.style.setProperty('--fx', `${(a.left + a.width / 2) - (z.left + z.width / 2)}px`);
            card.style.setProperty('--fy', `${(a.top + a.height / 2) - (z.top + z.height / 2)}px`);
            card.style.setProperty('--fs', (a.width / z.width).toFixed(3));
            card.classList.add('is-from');
            void card.offsetWidth;
        }
        btn.classList.add('is-out');
        requestAnimationFrame(() => { ov.classList.add('is-on'); card.classList.remove('is-from'); });
    }
    function pcHide() {
        const x = S && S.pcx;
        if (!x) return;
        S.pcx = null;
        const done = () => { x.ov.remove(); x.from.classList.remove('is-out'); };
        if (!x.from.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return; }
        x.card.style.setProperty('--rx', '0deg'); x.card.style.setProperty('--ry', '0deg');
        x.ov.classList.remove('is-on'); x.card.classList.add('is-from');
        setTimeout(done, 420);
    }
    function pcTilt(el, e) {
        const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / (r.width || 1), y = (e.clientY - r.top) / (r.height || 1);
        if (x < 0 || x > 1 || y < 0 || y > 1) return;
        el.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); el.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        const k = el.classList.contains('rsd-pcx-card') ? 18 : 10;
        el.style.setProperty('--ry', ((x - 0.5) * k).toFixed(1) + 'deg'); el.style.setProperty('--rx', ((0.5 - y) * k).toFixed(1) + 'deg');
    }
    function pcMat(id) {
        const m = S.R.setCardMat && S.R.setCardMat(id);
        if (!m) return;
        const row = S.el.querySelector('.rsd-pc-row'); if (row) row.dataset.mat = m.id;
        S.el.querySelectorAll('[data-pcmat]').forEach(b => b.classList.toggle('is-on', b.dataset.pcmat === m.id));
        const pg = S.el.querySelector('.rsd-pd-page'); if (pg) pg.dataset.mat = m.id;
        const pr = S.el.querySelector('[data-s="pdprice"]'); if (pr) pr.textContent = m.name + '・' + (m.cost ? '每盒 +ℛ' + m.cost : '不加錢');
        triSay(m.id === 'holo' ? '雷射膜，粉絲最愛，壓片廠說每盒多 15。' : m.id === 'glitter' ? '閃粉，拿起來會亮一點。' : m.id === 'matte' ? '霧面，不反光，最省。' : '亮面相紙，最常見的那種。');
    }
    async function paintCards() {
        const box = S && S.el.querySelector('[data-s="pcs"]');
        if (!box) return;
        const R = S.R, st = R.get(), c = R.cardsOf(), note = S.el.querySelector('[data-s="pcnote"]');
        const main = st.demo.song, centerId = (main && main.parts && main.parts.center) || (R.showCenterDefault ? R.showCenterDefault() : '');
        box.classList.toggle('is-none', !c);
        const hasNote = c && R.cardNotesMissing && R.cardNotesMissing().length < st.members.length;
        if (note) note.textContent = S.pcBusy ? (S.pcStep || '正在拍小卡…') : !c ? '還沒拍：GPT 拍或用小人拍，拍好星圈的粉絲會知道' : hasNote ? '點一張翻到背面，看他寫給粉絲的話' : c.mode === 'gpt' ? '小卡照定裝照（沒有就照試鏡照）畫的' : '用小人拍的；想要畫的就按「拍小卡」';
        if (S.pcBusy && S.pcShooting) {   // GPT 正在畫：照片位換成乳白相紙
            const FXr = rawFx();
            box.querySelectorAll('.rsd-pc-pic').forEach(el => { if (FXr) FXr.milk(el, '沖洗中…', true); });
            return;
        }
        if (!c) return;
        const fresh = S.pcFresh; S.pcFresh = false;
        for (const [i, m] of st.members.entries()) {
            const pic = box.querySelector(`[data-pc="${CSS.escape(m.id)}"] .rsd-pc-pic`);
            if (!pic) continue;
            if (c.mode === 'gpt' && c.keys[m.id] && S.photoUrl) {
                const u = await S.photoUrl(c.keys[m.id]);
                if (u && pic.isConnected) { pic.innerHTML = `<img src="${S.esc(u)}" alt="">`; if (fresh && rawFx()) rawFx().develop(pic.firstElementChild, i); }
                continue;
            }
            const ch = await costumeChar(m, centerId);
            let svg = '';
            try { svg = ch ? ch.frame({ view: 'front', t: 0.6, motion: 'idle', expr: 'happy' }) : ''; } catch (e) { svg = ''; }
            if (svg && pic.isConnected) { pic.innerHTML = svg; pic.classList.add('is-doll'); }
        }
        await paintAlbum(box, centerId, fresh);
    }
    // 專輯視覺照：GPT 拍的照存的圖；小人拍＝主打 MV 的舞台場景（沒排過 MV 走位＝第一個場景）上擺全員、穿定裝。
    //   團體明信片全員正面站一排；主題照只有 MV 場景加構圖：中心位和下一位背對鏡頭站在左邊三分之一、場景壓暗留光
    async function paintAlbum(box, centerId, fresh) {
        const R = S.R, al = R.albumOf ? R.albumOf() : null;
        if (!al) return;
        for (const [i, k] of ['group', 'theme'].entries()) {
            const pic = box.querySelector(`[data-al="${k}"] .rsd-pc-pic`);
            if (!pic) continue;
            const a = await albumHtml(k, centerId);
            if (!a || !pic.isConnected) continue;
            pic.innerHTML = a.html;
            if (a.doll) pic.classList.add('is-doll', 'is-al-' + k);
            else if (fresh && rawFx()) rawFx().develop(pic.firstElementChild, S.R.get().members.length + i);
        }
    }
    // 一張專輯視覺照的畫面（小卡桌、實體 CD 驗貨共用）→ { html, doll }；沒拍過回 null
    async function albumHtml(k, centerId) {
        const R = S.R, al = R.albumOf ? R.albumOf() : null;
        if (!al) return null;
        if (al.mode === 'gpt' && al.keys[k] && S.photoUrl) { const u = await S.photoUrl(al.keys[k]); return u ? { html: `<img src="${S.esc(u)}" alt="" draggable="false">`, doll: false } : null; }
        const st = R.get(), main = st.demo.song, mv = main && R.mvOf ? R.mvOf(main.id) : null;
        let bg = '';
        try { bg = await mvSceneUrl(mv && mv.block && mv.block.scene); } catch (e) { bg = ''; }
        const ms = k === 'group' ? st.members.slice() : [st.members.find(m => m.id === centerId) || st.members[0], st.members.find(m => m.id !== centerId)].filter(Boolean).slice(0, st.members.length > 1 ? 2 : 1);
        let html = bg ? `<img class="rsd-al-bg" src="${S.esc(bg)}" alt="" draggable="false">` : '';
        for (const [j, m] of ms.entries()) {
            const ch = await costumeChar(m, centerId);
            let svg = '';
            try { svg = ch ? ch.frame({ view: k === 'group' ? 'front' : 'back', t: 0.6, motion: 'idle', expr: 'happy' }) : ''; } catch (e) { svg = ''; }
            if (svg) html += `<span class="rsd-al-doll" style="--i:${j};--n:${ms.length}">${svg}</span>`;
        }
        return { html, doll: true };
    }
    async function cardGpt() {
        const R = S.R, st = R.get();
        if (!S.cardShoot || S.pcBusy) return;
        if (S.fitReady && !S.fitReady()) { S.toast && S.toast('拍不了：設置 → 圖片裡「星探試鏡照」那一列要選能帶圖的自訂接口', 'bad'); return; }
        const main = st.demo.song, cId = (main && main.parts && main.parts.center) || (R.showCenterDefault ? R.showCenterDefault() : ''), cos = R.costume ? R.costume() : null;
        const list = st.members.map(m => ({ id: m.id, name: m.name, desc: R.costumeDesc ? R.costumeDesc(m.id, cId) : '' }));
        const mine = S;
        S.pcBusy = true; S.pcStep = '';
        S.el.querySelectorAll('[data-go^="pc"]').forEach(b => { b.disabled = true; });
        triSay('先問問他們這張想怎麼拍。');
        paintCards();
        let plan = null;
        try {
            if (S.cardWrite) {   // 第一通：照人設想每張怎麼拍＋背面的話（還不存）；沒想成就不畫，省一通圖
                S.pcStep = '正在想每張怎麼拍…'; paintCards();
                const w = await S.cardWrite(st.members.map(m => m.id), { shot: true, album: !!S.albumShoot });
                plan = w.got; S.alPlan = w.album || null;
                if (S !== mine) return;
                list.forEach(x => { const p = plan[x.id]; if (p) Object.assign(x, { shot: p.shot, wear: p.wear }); });
                triSay('拍法想好了，一個一個拍。');
            }
            S.pcShooting = true; paintCards();
            const keys = await S.cardShoot(cos ? { name: cos.name, en: cos.en || cos.name } : null, (main && main.title) || 'debut single', list, (t) => { if (S !== mine) return; S.pcStep = t; const n = S.el.querySelector('[data-s="pcnote"]'); if (n) n.textContent = t; });
            if (S !== mine) return;
            const r = R.setCards('gpt', keys); S.pcFresh = true;
            if (plan && R.setCardNotes) R.setCardNotes(plan);   // 背面的話跟這次的照片一起存
            if (S.albumShoot && R.setAlbum) {   // 團體明信片＋主題照：兩張一通；沒拍成小卡照樣留著
                try {
                    S.pcStep = '正在拍團體明信片和主題照…'; paintCards();
                    const ak = await S.albumShoot(cos ? { name: cos.name, en: cos.en || cos.name } : null, (main && main.title) || 'debut single', S.alPlan || {}, (t) => { if (S !== mine) return; S.pcStep = t; const n = S.el.querySelector('[data-s="pcnote"]'); if (n) n.textContent = t; });
                    if (S !== mine) return;
                    R.setAlbum('gpt', ak);
                    albumNotesSave(S.alPlan, plan);
                } catch (e) { console.warn('[RAW 錄音室] 團體明信片沒拍成', e); if (S === mine && S.toast) S.toast('小卡拍好了；團體明信片沒拍成：' + String((e && e.message) || e).slice(0, 60), 'bad'); }
            }
            triSay(r.first ? '小卡印好了，粉絲那邊已經在問了。點一張拿起來看。' : '重拍好了，背面也換了。');
        } catch (e) {
            console.warn('[RAW 錄音室] 小卡沒拍成', e);
            if (S === mine && S.toast) S.toast('小卡沒拍成：' + String((e && e.message) || e).slice(0, 80), 'bad');
        } finally { if (S === mine) { S.pcBusy = false; S.pcShooting = false; if (S.act === 8) cardSheet(); } }
    }
    // 團體明信片背面的簽名＝各人小卡背面那個簽法；那一句、主題照那一句是拍法那通寫的
    function albumNotesSave(ap, plan) {
        const R = S.R;
        if (!ap || !R.setAlbumNotes) return;
        const st = R.get(), notes = R.cardNotes ? R.cardNotes() : {}, signs = {};
        st.members.forEach(m => { signs[m.id] = (plan && plan[m.id] && plan[m.id].sign) || (notes[m.id] && notes[m.id].sign) || m.name; });
        R.setAlbumNotes({ group: ap.groupLine ? { line: ap.groupLine, signs } : null, theme: ap.themeLine ? { line: ap.themeLine } : null });
    }
    async function cardNote() {
        const R = S.R;
        if (!S.cardWrite || S.pcBusy || !R.cardsOf()) return;
        const al = R.albumOf ? R.albumOf() : null, alMiss = !!(al && !(al.notes && al.notes.group && al.notes.group.line && al.notes.theme && al.notes.theme.line));
        const miss = R.cardNotesMissing(), mine = S;
        if (!miss.length && !alMiss) return;
        S.pcBusy = true; S.pcStep = '正在請他們寫背面…';
        S.el.querySelectorAll('[data-go^="pc"]').forEach(b => { b.disabled = true; });
        triSay('拿筆給他們了，一人寫一張。');
        paintCards();
        try { const r = await S.cardWrite(miss.length ? miss : st0ids().slice(0, 1), { album: alMiss, keep: !miss.length }); if (alMiss && r.album) albumNotesSave(r.album, r.got); if (S === mine) triSay(r.n < miss.length ? `寫好 ${r.n} 張，還有人沒交。` : '寫好了，翻過來看看。'); }
        catch (e) { console.warn('[RAW 錄音室] 小卡背面沒寫成', e); if (S === mine && S.toast) S.toast('背面沒寫成：' + String((e && e.message) || e).slice(0, 80), 'bad'); }
        finally { if (S === mine) { S.pcBusy = false; if (S.act === 8) cardSheet(); } }
    }
    const st0ids = () => S.R.get().members.map(m => m.id);
    function cardDoll() {
        const R = S.R;
        if (S.pcBusy) return;
        const r = R.setCards('doll', {});
        if (R.setAlbum) R.setAlbum('doll', {});   // 團體明信片、主題照也用小人拍（主打 MV 的舞台場景）
        triSay(r.first ? '先用這個印一版，粉絲那邊已經在問了。' : '換成小人拍的這版。');
        cardSheet();
    }
    // ── 實體 CD（12-10）：Nova 錄音室控音台小樣的定價／驗貨／發行搬進 os_raw_release.js，蓋在錄音室上一層；封面用主打的封面、小卡用剛做的小卡
    async function coverUrlOf(sv) {
        if (!sv) return '';
        if (sv.cover) { try { const b = await songGet(sv.cover); if (b) { const u = URL.createObjectURL(b); (S.thumbs = S.thumbs || []).push(u); return u; } } catch (e) {} }
        return sv.suno ? `https://cdn2.suno.ai/image_large_${encodeURIComponent(sv.suno)}.jpeg` : '';
    }
    async function openCd() {
        const R = S.R, P = win.OS_RAW_RELEASE || window.OS_RAW_RELEASE, st = R.get(), main = st.demo.song;
        if (!P || !main || S.cdOn) return;
        const sv = shelf().find(x => x.id === main.id) || main, mine = S;
        const centerId = (main.parts && main.parts.center) || (R.showCenterDefault ? R.showCenterDefault() : '');
        const cover = await coverUrlOf(sv);
        if (S !== mine) return;
        const cards = R.cardsOf ? R.cardsOf() : null;
        const cardPic = async (m) => {
            if (!cards) return '';
            if (cards.mode === 'gpt' && cards.keys[m.id] && S.photoUrl) { const u = await S.photoUrl(cards.keys[m.id]); return u ? `<img src="${S.esc(u)}" alt="" draggable="false">` : ''; }
            const ch = await costumeChar(m, centerId);
            try { return ch ? ch.frame({ view: 'front', t: 0.6, motion: 'idle', expr: 'happy' }) : ''; } catch (e) { return ''; }
        };
        triSay(R.releaseOf() ? '首週戰報在這。' : '壓片廠在等規格。挑一種，定個價。');
        const albumPic = R.albumOf && R.albumOf() ? async (k) => { const a = await albumHtml(k, centerId); return a ? (a.doll ? `<div class="rsd-pc-pic is-doll is-al-${k}" style="inset:0">${a.html}</div>` : a.html) : ''; } : null;
        S.cdOn = P.open(S.el, { R, members: st.members, center: centerId, cover, cardPic, albumPic, noteOf: (m) => { const x = R.cardNotes ? R.cardNotes()[m.id] : null; return x && x.text ? x : null; }, esc: S.esc, fa: S.fa, toast: S.toast,
            onDone: (r) => { if (S === mine) triSay(`《${r.release.title}》首週 ${r.release.sales} 張。${r.release.grade === 'S' ? '小唱片行斷貨了。' : '還不錯。'}`); },
            onClose: () => { if (S === mine) { S.cdOn = null; if (S.el && S.el.isConnected && S.act === 6) drawer(); } } });
    }
    // 準備下一張（12-14）：這張（主打、B 面、定裝、小卡、CD）收成作品紀錄（OS_RAW.nextWork），抽屜裡的歌都留著、照樣聽得到
    async function nextWork() {
        const R = S.R, A = win.AUI || window.AUI, rel = R.releaseOf ? R.releaseOf() : null;
        if (!rel || !R.nextWork) return;
        const yes = A && A.confirm ? await A.confirm(`《${rel.title}》收成第 ${R.workNo()} 張的紀錄。接下來寫新歌、挑新主打、重新定裝做下一張；抽屜裡的歌都還在。`, { title: '準備下一張？', okText: '開始準備', cancelText: '再等等' }) : false;
        if (!yes || !S) return;
        const out = R.nextWork();
        if (!out.ok) { triSay(out.why); return; }
        drawer(`好，${R.workName()}。先寫歌。`);
    }
    function makeMain() {
        const R = S.R, st = R.get(), sv = S.five && S.five.saved;
        if (!sv) return;
        if (R.workOfSong && R.workOfSong(sv.id)) { triSay('這首發過了。新的一張要用新歌。'); return; }
        st.demo.song = sv; st.demo.grade = sv.grade;
        if (st.demo.finished) R.finalizeDemo(mainVer(sv)); else R.save();
        dormSong('main', sv);
        triSay(`好。主打換成「${sv.title || '首張 Demo'}」。`);
        if (S.toast) S.toast('主打換成：' + (sv.title || '首張 Demo'), 'good');
        act5(S.five.blob, sv, true);
    }
    async function toss() {
        const sv = S.five && S.five.saved, A = win.AUI || window.AUI;
        if (!sv) return;
        const yes = A && A.confirm ? await A.confirm(`「${sv.title || '首張 Demo'}」丟掉就找不回來了（錄音、封面、歌詞都會刪掉）。`, { title: '丟掉這張 Demo？', okText: '丟掉', cancelText: '留著', danger: true }) : false;
        if (!yes || !S) return;
        const list = shelf(), i = list.indexOf(sv);
        if (i >= 0) list.splice(i, 1);
        try { S.R.save(); } catch (e) {}
        songDel([sv.id, sv.cover]).catch(() => {});
        dormSong('drop', sv);
        drawer('丟了。');
    }

    function onClick(e) {
        const t = e.target;
        const dc = t.closest('[data-disc]'); if (dc && S.act === 6) { openDisc(dc.dataset.disc); return; }
        const cs = t.closest('[data-cos]'); if (cs && S.act === 7) { pickCostume(cs.dataset.cos); return; }
        const cv = t.closest('[data-cosv]'); if (cv && S.act === 7) { cosView(cv.dataset.cosv); return; }
        const fp = t.closest('[data-fitpic]'); if (fp && S.act === 7) { fitView(fp.dataset.fitpic); return; }
        if (S.act === 8) {
            if (t.closest('.rsd-pcx-card')) { S.pcx && S.pcx.card.classList.toggle('is-flip'); return; }
            if (t.closest('.rsd-pcx')) { pcHide(); return; }
            const mt = t.closest('[data-pcmat]'); if (mt) { pcMat(mt.dataset.pcmat); return; }
            const pc = t.closest('[data-pc], [data-al]'); if (pc) { if (!S.pdSkip) pcShow(pc); return; }
        }
        if (S.act === 6) {
            const po = t.closest('[data-pend-open]'); if (po) { openPend(po.dataset.pendOpen); return; }
            const pm = t.closest('[data-pend-mini]'); if (pm) { miniStart(pm.dataset.pendMini); return; }
            const pg = t.closest('[data-pend-gen]'); if (pg) { const p = queue().find(x => x.id === pg.dataset.pendGen); if (p) { restoreMeta(p); S.pend = null; genStart(p); paintPend(); } return; }
            const pd = t.closest('[data-pend-drop]'); if (pd) { pendDrop(pd.dataset.pendDrop); return; }
            const pp = t.closest('[data-dw-pop]');   // 等錄的歌：點盒子打開它那幾顆，再點一次或點別處收起來
            S.el.querySelectorAll('.rsd-dw-case.is-pop').forEach(x => { if (!pp || x !== pp.parentElement) x.classList.remove('is-pop'); });
            if (pp) { pp.parentElement.classList.toggle('is-pop'); return; }
            const pv = t.closest('[data-dw-pg]'); if (pv) { S.dwPage = Math.max(0, (S.dwPage || 0) + (+pv.dataset.dwPg)); dwRedraw(); return; }
            const fl = S.el.querySelector('.rsd-dw-file');
            if (fl && !fl.hidden && t === fl) { fl.hidden = true; return; }   // 點攤開的資料外面＝收起來
        }
        const c = t.closest('[data-spark]'); if (c && S.act === 1) { S.spark = S.cards[+c.dataset.spark]; c.classList.add('is-pick'); flipSfx(); setTimeout(() => S && act2(), 450); return; }
        const tp = t.closest('[data-tape]'); if (tp) {
            if (tp.dataset.tape === 'custom') { if (!String(S.wish || '').trim()) S.wish = styleNote(); S.tape = customTape(S.wish); }
            else S.tape = TAPES.find(x => x.k === tp.dataset.tape) || S.tape;
            const wb = S.el.querySelector('.rsd-wish-box'), kn = S.el.querySelector('.rsd-knobs'), wa = S.el.querySelector('[data-wish]');
            if (wb) wb.hidden = !S.tape.custom; if (kn) kn.hidden = !!S.tape.custom;
            if (wa && S.tape.custom) { wa.value = S.wish || ''; wa.focus({ preventScroll: true }); } S.el.querySelectorAll('.rsd-tape').forEach(b => b.classList.toggle('is-in', b === tp)); triSay(S.tape.say || S.tape.t + '。'); return; }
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
        const lp = t.closest('.rsd-lyr:not(.is-sync) .rsd-heard-ln'); if (lp && !(window.getSelection && String(window.getSelection()).trim())) {
            lyrStep(0, [...lp.parentNode.querySelectorAll('.rsd-heard-ln')].indexOf(lp)); return;
        }
        const pt = t.closest('[data-part]'); if (pt) {
            const song = S.act === 3 ? curSong() : S.act === 5 && !S.finalized && !(S.five && S.five.saved) ? S.song : null;
            if (!song) return;
            cyclePart(song, pt.dataset.part);
            if (!S.partHint) { S.partHint = true; triSay('段落你來分。分到沒段落的人，他的粉絲會數的。'); }
            if (S.act === 3) paintSongs(); else paintParts(song);
            return;
        }
        const ro = t.closest('[data-role]'); if (ro && S.cast) {
            const [id, k] = ro.dataset.role.split(':'), w = S.cast.who[id];
            if (w) { const i = w.roles.indexOf(k); if (i >= 0) w.roles.splice(i, 1); else w.roles.push(k); if (!w.roles.length) w.roles = ['sub']; castRepaint(); }
            return;
        }
        const ce = t.closest('[data-center]'); if (ce && S.cast) { S.cast.center = ce.dataset.center; castRepaint(); return; }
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
            case 'write': case 'auto': if (S.tape.custom && !S.tape.note) { triSay('自訂那卷還是空白的。在紙上寫你要的歌。'); break; } S.songs = null; if (many() && S.R.castParts) castBoard(go.dataset.go); else act3(go.dataset.go); break;
            case 'cast-ok': castSave(); act3(S.castMode); break;
            case 'cast-reset': S.cast = S.R.defaultCast(S.crew.map(x => x.id)); castRepaint(); triSay('照能力排了。唱最穩的主唱、聲音最低的 rap。'); break;
            case 'cast-back': delete S.el.dataset.cast; act2(); break;
            case 'auto-go': if (S.autoSong) sendSong(S.autoSong); break;
            case 'raw-go': if (!wishOf()) { triSay('紙是空的。先寫點什麼。'); break; } S.songs = null; sendSong({ title: S.tape.t + ' Demo', lyrics: '', zh: '', auto: true, raw: wishOf(), lang: S.lang }); break;
            case 'desk': act2(); break;
            case 'beat-on': if (S.act === 4 && S.take && S.take.paused) { S.take.paused = false; S.take.idle = 0; stage(''); boothLoop(); nextRound(); } break;
            case 'own': ownBook(); break;
            case 'back-songs': if (S.songs && S.songs.length) { S.openSong = 0; triSay('回來了？紙在這。'); paintSongs(); } else act3(); break;
            case 'rewrite': act3(); break;
            case 'sing': S.pop = null; sendSong(S.songs[S.openSong]); break;
            case 'revise': revise(); break;
            case 'memo': S.pop = { ln: 'all', mode: 'memo' }; paintSongs(); break;
            case 'undo-rev': { const s = curSong(); if (s && s.prev) { S.songs[S.openSong] = Object.assign({}, s.prev); S.pop = null; triSay('退回去了。你確定？……隨你。'); paintSongs(); } break; }
            case 'sing-own': {
                const title = (S.el.querySelector('[data-own="title"]') || {}).value || '', lyrics = (S.el.querySelector('[data-own="lyrics"]') || {}).value || '';
                S.own = { title: title.trim(), lyrics: lyrics.trim() };
                const err = $('err');
                if (!S.own.lyrics) { if (err) { err.textContent = '本子還是空的。'; err.hidden = false; } return; }
                if (/[一-鿿]/.test(S.own.lyrics) && !/[가-힯]/.test(S.own.lyrics)) { if (err) { err.textContent = '全是中文，機器唱不了。換成韓文（或英文）再來。'; err.hidden = false; } return; }
                sendSong({ title: S.own.title || '無題', lyrics: S.own.lyrics, own: true, lang: !/[가-힯]/.test(S.own.lyrics) ? 'en' : (S.own.lyrics.match(/[A-Za-z]+/g) || []).length > 12 ? 'mix' : 'ko' });
                break;
            }
            case 'resing': if (S.pend) { S.pend.song = S.song; genStart(S.pend); drawer('重做了。做好再來聽。'); } else act4(S.song); break;
            case 'fix': fixPanel(); break;
            case 'fix-send': fixSend(); break;
            case 'fix-cancel': S.fix = null; act5(S.five ? S.five.blob : S.take && S.take.blob); break;
            case 'play': { const a = $('audio'); if (a) { if (a.paused) { a.play().catch(() => {}); playIcon(go, true); S.el.classList.add('is-playing'); } else { a.pause(); playIcon(go, false); S.el.classList.remove('is-playing'); } } break; }
            case 'final': finalize(); break;
            case 'hear': hear(); break;
            case 'zh': meaning(); break;
            case 'cd': backToCd(); break;
            case 'again': case 'new':
                if (shelf().length >= SHELF_MAX) { triSay(`抽屜滿了（${SHELF_MAX} 張）。先丟一張再做。`); break; }
                S.songs = null; S.song = null; S.result = null; S.finalized = false; S.el.classList.remove('is-final'); act1(); break;
            case 'drawer': drawer(); break;
            case 'recard': act1(); break;
            case 'reroll': act1(true); break;   // 換一批：本機抽、不叫模型、不限次數
            case 'main': makeMain(); break;
            case 'bside': toggleBside(); break;
            case 'mv': openMv(); break;
            case 'mvstory': mvStory(); break;
            case 'mvshoot': mvShoot(); break;
            case 'mvblock': mvBlockOpen(); break;
            case 'mvdance': mvDanceOpen(); break;
            case 'mvstyle': mvStyle(); break;
            case 'mvlife': mvLife(); break;
            case 'folder': { const fl = S.el.querySelector('.rsd-dw-file'); if (fl) fl.hidden = false; break; }
            case 'folder-x': { const fl = S.el.querySelector('.rsd-dw-file'); if (fl) fl.hidden = true; break; }
            case 'costume': costumeSheet(); break;
            case 'cosmix': cosMix(); break;
            case 'cosfit': cosFit(); break;
            case 'cards': cardSheet(); break;
            case 'pcgpt': cardGpt(); break;
            case 'pcdoll': cardDoll(); break;
            case 'pcnote': cardNote(); break;
            case 'press': openCd(); break;
            case 'nextwork': nextWork(); break;
            case 'board': boardShare(); break;
            case 'toss': toss(); break;
            case 'close': close(); break;
        }
    }
    function onBeatKey(e) {
        if (S && S.act === 5 && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !(e.target && e.target.matches && e.target.matches('input, textarea, select'))) {
            if (lyrStep(e.key === 'ArrowUp' ? -1 : 1)) e.preventDefault();
            return;
        }
        if (!S || S.act !== 4 || !S.take || S.take.phase !== 'beat' || e.repeat) return;
        if (e.key !== ' ' && e.key !== 'Enter') return;
        if (e.target && e.target.matches && e.target.matches('input, textarea')) return;
        e.preventDefault();
        tap();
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
        if (S && S.act === 4 && e.target.closest && e.target.closest('[data-lanes]')) { e.preventDefault(); tap(); return; }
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
        if (S && S.act === 8 && e.target.closest) { const pc = e.target.closest('.rsd-pcx-card, .rsd-pc, .rsd-pd-page'); if (pc) pcTilt(pc, e); }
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
        const prod = producerOf();
        if (prod) {
            el.querySelector('.rsd-say-box b').textContent = prod.name;
            el.classList.add('has-producer');
            producerPic(prod).then(u => { const im = el.querySelector('.rsd-say-pic'); if (!im || !im.isConnected) return; if (u) { im.src = u; im.classList.add('is-pet'); } else im.classList.add('is-none'); }).catch(() => {});   // 畫不出他的樣子（網頁版沒有宿舍那套）就不放圖，別頂著 TRI 的臉
        }
        S = { el, R: o.R, member: o.member || st.members[0], crew: (st.members || []).slice(), charOf: o.charOf || null, faceOf: o.faceOf || null, fitShoot: o.fitShoot || null, albumShoot: o.albumShoot || null, cardShoot: o.cardShoot || null, cardWrite: o.cardWrite || null, fitReady: o.fitReady || null, photoUrl: o.photoUrl || null, dolls: [], loop: 0, ac: null, cover: null, toast: o.toast, fa: o.fa, esc: o.esc, onClose: o.onClose, act: 0, run: 0, sweet: 0.5, fast: 0.5, lang: 'ko', tape: null, spark: null, songs: null, own: null, url: '' };
        S.producer = prod;
        el.addEventListener('click', onClick);
        el.addEventListener('keydown', onKey);
        el.addEventListener('input', (e) => {
            if (!S || !e.target.matches) return;
            if (e.target.matches('[data-pct]') && S.cast && S.cast.who[e.target.dataset.pct]) { S.cast.who[e.target.dataset.pct].pct = +e.target.value; castLabels(); return; }
            if (e.target.matches('[data-wish]')) { S.wish = e.target.value; if (S.tape && S.tape.custom) { S.tape = customTape(S.wish); try { S.R.get().demo.styleNote = S.tape.note; } catch (x) {} } }
        });
        el.addEventListener('pointerdown', onDown);
        document.addEventListener('keydown', onBeatKey);
        el.addEventListener('pointermove', onMove, { passive: true });
        queue().forEach(p => { if (p.gen === 'run' && !GEN.has(p.id)) { p.gen = 'err'; p.err = '上次網頁關掉時歌還沒做完'; } });
        if (shelf().length || queue().length) drawer(); else act1();
        { const B = win.OS_RAW_BGM || window.OS_RAW_BGM; if (B) B.hold('studio', true); }   // 錄音室要放歌、MV、編舞：背景音樂先停
        return true;
    }
    function busy() { return !!(S && S.act === 4 && S.take && !S.take.done); }
    function close() {
        if (!S) return;
        const s = S;
        S = null;
        if (s.mvOn) try { s.mvOn.close(); } catch (e) {}
        if (s.cdOn) try { s.cdOn.close(); } catch (e) {}
        (s.cosMade || []).forEach(c => { try { c.dispose(); } catch (e) {} });
        if (s.loop) cancelAnimationFrame(s.loop);
        document.removeEventListener('keydown', onBeatKey);
        if (s.ac) try { s.ac.close(); } catch (e) {}
        if (s.cover && s.cover.url) URL.revokeObjectURL(s.cover.url);
        (s.thumbs || []).forEach(u => URL.revokeObjectURL(u));
        if (PX.raf) { cancelAnimationFrame(PX.raf); PX.raf = 0; }
        const a = s.el.querySelector('audio'); if (a) { try { a.pause(); } catch (e) {} a.removeAttribute('src'); }
        if (s.url) URL.revokeObjectURL(s.url);
        s.el.remove();
        { const B = win.OS_RAW_BGM || window.OS_RAW_BGM; if (B) B.hold('studio', false); }
        if (s.onClose) try { s.onClose(); } catch (e) {}
    }

    win.OS_RAW_STUDIO = { open, close, busy, songGet, sunoList, sunoCredits, creditText, SPARKS, CONCEPTS, TAPES };
    if (win !== window) window.OS_RAW_STUDIO = win.OS_RAW_STUDIO;
})();
